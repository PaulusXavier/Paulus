// Dedução e valores lógicos no aparelho (v0.55.0): sem IA, sem rede, sem gastar cota. FONTE ÚNICA: navegador e testes.
//
//   lgdResponder(texto) -> { texto, analise, avisos } ou null (quando a mensagem não é um destes pedidos)
//
// 1) DEDUÇÃO PASSO A PASSO ("Deduza r a partir de p → q, q → r, p" / "p → q, q → r, p ⊢ r, mostre a dedução"):
//    monta a prova linha por linha com a regra de cada passo (modus ponens, modus tollens, silogismo hipotético e disjuntivo,
//    dilema construtivo, simplificação, conjunção, adição, De Morgan, contraposição, prova condicional, redução ao absurdo).
//    CADA LINHA é conferida por tabela-verdade (decorre das premissas e das hipóteses abertas); se alguma falhar, a prova é descartada.
//    Argumento inválido: mostra o contraexemplo em vez de inventar prova. Válido sem prova curta: diz isso.
// 2) VALORES LÓGICOS ("Sabendo que p → q é falsa e r ∨ q é verdadeira, determine p, q e r"): por enumeração.
// 3) "O QUE SE CONCLUI?" ("Se chove, então a rua molha. A rua não molhou. O que se conclui?").
// Reusa o leitor de fórmulas de logica.mjs. Nomes com prefixo "lgd".

import { LGC_AVISO, lgcSA, lgcLimpaFim, lgcNovoCtx, lgcReservar, lgcLer, lgcTenta, lgcPareceFormula, lgcAval, lgcStr, lgcVariaveis, lgcOrdenar, lgcLinhas, lgcMd, lgcLegenda } from './logica.mjs';

const LGD_VARS_MAX = 12;
const LGD_NOS_MAX = 400;
const LGD_RODADAS = 6;
const LGD_NIVEL_MAX = 3;
const LGD_SIM = { and: '∧', or: '∨', xor: '⊕', imp: '→', iff: '↔' };

function lgdK(a) {
  if (a.t === 'var') return a.n;
  if (a.t === 'not') return '¬' + lgdK(a.a);
  return '(' + lgdK(a.a) + LGD_SIM[a.t] + lgdK(a.b) + ')';
}
const lgdNeg = function (a) { return a.t === 'not' ? a.a : { t: 'not', a: a }; };
const lgdBin = function (t, a, b) { return { t: t, a: a, b: b }; };
function lgdSubs(a, acc) {
  acc[lgdK(a)] = 1; acc[lgdK(lgdNeg(a))] = 1;
  if (a.t !== 'var') { lgdSubs(a.a, acc); if (a.b) lgdSubs(a.b, acc); }
  return acc;
}

// ------------------------------------------------------------------ leitura das frases

// "Se chove, a rua molha" (sem "então") e "A rua não molhou" (negação no meio da frase simples) viram o que o leitor entende.
function lgdPrep(s) {
  let x = lgcLimpaFim(s);
  if (/^se\s/i.test(x) && !/\sent[ãa]o\s/i.test(x)) x = x.replace(/^(se\s+.+?),\s+(.+)$/i, '$1 então $2');
  if (!/[¬∧∨→↔⊕~!&|]|->|(?<![\p{L}])(?:se|ent[ãa]o|e|ou|mas|sse|nem|xor)(?![\p{L}])/iu.test(x)) x = x.replace(/^(.+?)\s+n[ãa]o\s+(.+)$/i, 'não $1 $2');
  return x;
}
function lgdDividir(s, sep) {
  const out = []; let p = 0, ini = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '(') p++; else if (c === ')') p--; else if (c === sep && p === 0) { out.push(s.slice(ini, i)); ini = i + 1; }
  }
  out.push(s.slice(ini));
  return out;
}
const lgdParece = function (x) { return lgcPareceFormula(x) || /^se\s/i.test(x) || /(?<![\p{L}])(?:ent[ãa]o|ou|sse)(?![\p{L}])/iu.test(x); };
function lgdPremissas(t) {
  let partes = String(t).split(/[;\n]|\.(?=\s|$)/).map(function (x) { return x.replace(/^\s*(?:\d+[.)]\s*|[-•*]\s*|premissas?\s*\d*\s*[:.)-]\s*)/i, ''); }).map(lgcLimpaFim).filter(Boolean);
  if (partes.length === 1 && /,/.test(partes[0])) {
    const p = lgdDividir(partes[0], ',').map(lgcLimpaFim).filter(Boolean);
    if (p.length > 1 && p.every(lgcPareceFormula)) partes = p;
  }
  // "p → q, q → r e p": o último "e" separa a última premissa, quando ela é uma letra só
  if (partes.length > 1) {
    const u = partes[partes.length - 1], m = /^(.+?[¬∧∨→↔⊕].*?)\s+e\s+(¬?[A-Za-z])$/.exec(u);
    if (m && /[→↔∧∨⊕]/.test(m[1])) partes.splice(partes.length - 1, 1, lgcLimpaFim(m[1]), m[2]);
  }
  return partes;
}
// "a rua molha" e "a rua molhou" (só muda o tempo do verbo) viram a mesma proposição; a resposta avisa quando isso acontece.
const LGD_FIM_VERBO = ['', 'a', 'e', 'o', 'u', 'ou', 'eu', 'iu', 'am', 'em', 'aram', 'eram', 'iram', 'ava', 'ia', 'ra', 'as', 'es'];
function lgdMesmoVerbo(x, y) {
  if (x === y) return true;
  let i = 0; while (i < x.length && i < y.length && x[i] === y[i]) i++;
  return i >= 4 && LGD_FIM_VERBO.indexOf(x.slice(i)) >= 0 && LGD_FIM_VERBO.indexOf(y.slice(i)) >= 0;
}
function lgdMesmaFrase(a, b) {
  const x = lgcSA(a).split(/\s+/), y = lgcSA(b).split(/\s+/);
  if (x.length !== y.length || x.length < 2) return false;
  let dif = 0;
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) { if (!lgdMesmoVerbo(x[i], y[i]) || ++dif > 1) return false; }
  return dif === 1;
}
function lgdSubst(a, de, para) {
  if (a.t === 'var') return a.n === de ? { t: 'var', n: para } : a;
  return a.b ? { t: a.t, a: lgdSubst(a.a, de, para), b: lgdSubst(a.b, de, para) } : { t: a.t, a: lgdSubst(a.a, de, para) };
}
// lê uma lista de textos com o mesmo contexto; devolve { fs, ctx, avisos }
function lgdLerLista(textos) {
  const ctx = lgcNovoCtx();
  lgcReservar(ctx, textos);
  let fs = textos.map(function (t) { return lgcLer(lgdPrep(t), ctx); });
  const avisos = [];
  const nomes = ctx.ordem.filter(function (n) { return !ctx.leg[n].simples; });
  for (let i = 0; i < nomes.length; i++) for (let j = i + 1; j < nomes.length; j++) {
    const a = nomes[i], b = nomes[j];
    if (!ctx.leg[a] || !ctx.leg[b]) continue;
    if (lgdMesmaFrase(ctx.leg[a].texto, ctx.leg[b].texto)) {
      fs = fs.map(function (f) { return lgdSubst(f, b, a); });
      avisos.push('"' + ctx.leg[a].texto + '" e "' + ctx.leg[b].texto + '" (só muda o tempo do verbo) foram lidas como a mesma proposição (' + a + '). Se não for isso que você quis dizer, reescreva as frases de forma diferente.');
      delete ctx.leg[b]; ctx.ordem = ctx.ordem.filter(function (n) { return n !== b; });
    }
  }
  return { fs: fs, ctx: ctx, avisos: avisos };
}
const lgdVarsDe = function (fs) { const o = {}; fs.forEach(function (f) { lgcVariaveis(f, o); }); return lgcOrdenar(o); };

// ------------------------------------------------------------------ regras (fecho dedutivo)

// candidatos novos a partir das linhas visíveis. vis: [{f, n}]; alvos: chaves permitidas para regras "criativas"
function lgdCandidatos(vis, alvos) {
  const out = [], idx = {};
  vis.forEach(function (l) { idx[lgdK(l.f)] = l.n; });
  const tem = function (f) { return idx[lgdK(f)]; };
  const dar = function (f, regra, refs) { out.push({ f: f, regra: regra, refs: refs }); };
  const quer = function (f) { return alvos[lgdK(f)]; };
  vis.forEach(function (l) {
    const f = l.f;
    if (f.t === 'not' && f.a.t === 'not') dar(f.a.a, 'Dupla negação', [l.n]);
    if (f.t === 'and') { dar(f.a, 'Simplificação', [l.n]); dar(f.b, 'Simplificação', [l.n]); }
    if (f.t === 'imp') {
      const na = tem(f.a); if (na) dar(f.b, 'Modus ponens', [l.n, na]);
      const nb = tem(lgdNeg(f.b)); if (nb) dar(lgdNeg(f.a), 'Modus tollens', [l.n, nb]);
      dar(lgdBin('imp', lgdNeg(f.b), lgdNeg(f.a)), 'Contraposição', [l.n]);
      const o = lgdBin('or', lgdNeg(f.a), f.b); if (quer(o)) dar(o, 'Condicional', [l.n]);
      vis.forEach(function (m) { if (m.f.t === 'imp' && lgdK(m.f.a) === lgdK(f.b)) dar(lgdBin('imp', f.a, m.f.b), 'Silogismo hipotético', [l.n, m.n]); });
    }
    if (f.t === 'or') {
      const nx = tem(lgdNeg(f.a)); if (nx) dar(f.b, 'Silogismo disjuntivo', [l.n, nx]);
      const ny = tem(lgdNeg(f.b)); if (ny) dar(f.a, 'Silogismo disjuntivo', [l.n, ny]);
      if (f.a.t === 'not') dar(lgdBin('imp', f.a.a, f.b), 'Condicional', [l.n]);
      else { const i2 = lgdBin('imp', lgdNeg(f.a), f.b); if (quer(i2)) dar(i2, 'Condicional', [l.n]); }
      vis.forEach(function (m1) { if (m1.f.t === 'imp' && lgdK(m1.f.a) === lgdK(f.a)) vis.forEach(function (m2) {
        if (m2.f.t === 'imp' && lgdK(m2.f.a) === lgdK(f.b)) {
          if (lgdK(m1.f.b) === lgdK(m2.f.b)) dar(m1.f.b, 'Dilema construtivo', [l.n, m1.n, m2.n]);
          else { const d = lgdBin('or', m1.f.b, m2.f.b); if (quer(d)) dar(d, 'Dilema construtivo', [l.n, m1.n, m2.n]); }
        } }); });
    }
    if (f.t === 'xor') {
      [[f.a, f.b], [f.b, f.a]].forEach(function (p) {
        const n1 = tem(p[0]); if (n1) dar(lgdNeg(p[1]), 'Ou exclusivo', [l.n, n1]);
        const n2 = tem(lgdNeg(p[0])); if (n2) dar(p[1], 'Ou exclusivo', [l.n, n2]);
      });
    }
    if (f.t === 'iff') {
      dar(lgdBin('imp', f.a, f.b), 'Bicondicional', [l.n]); dar(lgdBin('imp', f.b, f.a), 'Bicondicional', [l.n]);
      [[f.a, f.b], [f.b, f.a]].forEach(function (p) {
        const n1 = tem(p[0]); if (n1) dar(p[1], 'Bicondicional', [l.n, n1]);
        const n2 = tem(lgdNeg(p[0])); if (n2) dar(lgdNeg(p[1]), 'Bicondicional', [l.n, n2]);
      });
    }
    if (f.t === 'not') {
      const g = f.a;
      if (g.t === 'and') dar(lgdBin('or', lgdNeg(g.a), lgdNeg(g.b)), 'De Morgan', [l.n]);
      if (g.t === 'or') dar(lgdBin('and', lgdNeg(g.a), lgdNeg(g.b)), 'De Morgan', [l.n]);
      if (g.t === 'imp') dar(lgdBin('and', g.a, lgdNeg(g.b)), 'Negação da condicional', [l.n]);
    }
    if (f.t === 'or' && f.a.t === 'not' && f.b.t === 'not') { const c = lgdNeg(lgdBin('and', f.a.a, f.b.a)); if (quer(c)) dar(c, 'De Morgan', [l.n]); }
    if (f.t === 'and' && f.a.t === 'not' && f.b.t === 'not') { const c = lgdNeg(lgdBin('or', f.a.a, f.b.a)); if (quer(c)) dar(c, 'De Morgan', [l.n]); }
  });
  // regras que juntam duas linhas, só para fórmulas que interessam
  vis.forEach(function (x) { vis.forEach(function (y) {
    if (x.n === y.n) return;
    const c = lgdBin('and', x.f, y.f); if (quer(c)) dar(c, 'Conjunção', [x.n, y.n]);
    if (x.f.t === 'imp' && y.f.t === 'imp' && lgdK(x.f.a) === lgdK(y.f.b) && lgdK(x.f.b) === lgdK(y.f.a)) dar(lgdBin('iff', y.f.a, y.f.b), 'Bicondicional', [x.n, y.n]);
  }); });
  return out;
}
// "Adição": A ⊢ A ∨ B, só quando A ∨ B interessa
function lgdAdicoes(vis, alvos, jaTem) {
  const out = [];
  vis.forEach(function (l) {
    // procura em alvos disjunções que tenham l.f como lado: alvos guarda { k: fórmula }
    Object.keys(alvos).forEach(function (k) {
      const a = alvos[k];
      if (a && a.t === 'or' && (lgdK(a.a) === lgdK(l.f) || lgdK(a.b) === lgdK(l.f)) && !jaTem[k]) out.push({ f: a, regra: 'Adição', refs: [l.n] });
    });
  });
  return out;
}
function lgdAlvos(fs) {
  const m = {};
  const reg = function (a) {
    m[lgdK(a)] = a; const n = lgdNeg(a); m[lgdK(n)] = n;
    if (a.t !== 'var') { reg(a.a); if (a.b) reg(a.b); }
  };
  fs.forEach(reg);
  return m;
}

// ------------------------------------------------------------------ busca da prova

function lgdProva(prem, goal) {
  const out = [];
  const alvos = lgdAlvos(prem.concat([goal]));
  const add = function (f, regra, refs, prof) { out.push({ f: f, regra: regra, refs: refs, prof: prof }); return out.length; };
  prem.forEach(function (p) { add(p, 'Premissa', [], 0); });
  const base = prem.map(function (p, i) { return { f: p, n: i + 1 }; });

  function contra(vis) {
    const idx = {}; vis.forEach(function (l) { idx[lgdK(l.f)] = l.n; });
    for (let i = 0; i < vis.length; i++) { const o = idx[lgdK(lgdNeg(vis[i].f))]; if (o) return [vis[i].n, o]; }
    return null;
  }
  // fecha as linhas visíveis; para quando acha a meta (modo meta) ou uma contradição (modo absurdo)
  function fechar(vis, prof, meta) {
    const achar = function () {
      if (meta) { const k = lgdK(meta); for (let i = 0; i < vis.length; i++) if (lgdK(vis[i].f) === k) return vis[i].n; return 0; }
      return null;
    };
    let r = meta ? achar() : contra(vis);
    if (r) return r;
    for (let rod = 0; rod < LGD_RODADAS; rod++) {
      const jaTem = {}; vis.forEach(function (l) { jaTem[lgdK(l.f)] = 1; });
      const cands = lgdCandidatos(vis, alvos).concat(lgdAdicoes(vis, alvos, jaTem));
      let mudou = false;
      for (let i = 0; i < cands.length; i++) {
        const c = cands[i], k = lgdK(c.f);
        if (jaTem[k] || out.length > LGD_NOS_MAX) continue;
        jaTem[k] = 1; mudou = true;
        const n = add(c.f, c.regra, c.refs, prof); vis.push({ f: c.f, n: n });
        r = meta ? achar() : contra(vis);
        if (r) return r;
      }
      if (!mudou) break;
    }
    return meta ? 0 : null;
  }
  function tentar(vis0, meta, prof, nivel) {
    const vis = vis0.slice();
    const mark = out.length;
    let r = fechar(vis, prof, meta);
    if (r) return r;
    if (nivel >= LGD_NIVEL_MAX) { out.length = mark; return 0; }
    const mark2 = out.length;
    if (meta.t === 'imp') {
      const h = add(meta.a, 'Hipótese (prova condicional)', [], prof + 1);
      const s = tentar(vis.concat([{ f: meta.a, n: h }]), meta.b, prof + 1, nivel + 1);
      if (s) return add(meta, 'Prova condicional', [h, s], prof);
      out.length = mark2;
    } else if (meta.t === 'and') {
      const a = tentar(vis, meta.a, prof, nivel + 1);
      if (a) {
        const b = tentar(vis.concat([{ f: meta.a, n: a }]), meta.b, prof, nivel + 1);
        if (b) return add(meta, 'Conjunção', [a, b], prof);
      }
      out.length = mark2;
    } else if (meta.t === 'iff') {
      const a = tentar(vis, lgdBin('imp', meta.a, meta.b), prof, nivel + 1);
      if (a) {
        const b = tentar(vis.concat([{ f: lgdBin('imp', meta.a, meta.b), n: a }]), lgdBin('imp', meta.b, meta.a), prof, nivel + 1);
        if (b) return add(meta, 'Bicondicional', [a, b], prof);
      }
      out.length = mark2;
    }
    // redução ao absurdo: supõe o contrário da meta
    const hf = lgdNeg(meta);
    const h = add(hf, 'Hipótese (para o absurdo)', [], prof + 1);
    const v2 = vis.concat([{ f: hf, n: h }]);
    let c = fechar(v2, prof + 1, null);
    if (!c && nivel + 1 < LGD_NIVEL_MAX) {
      // tenta provar uma contradição em cima de alguma premissa negativa não usada: usa cada fórmula visível como meta
      c = null;
    }
    if (c) return add(meta, 'Redução ao absurdo', [h, c[0], c[1]], prof);
    out.length = mark;
    return 0;
  }
  const fim = tentar(base, goal, 0, 0);
  if (!fim) return null;
  return lgdPodar(out, fim, prem.length);
}
// tira as linhas que não servem à conclusão e renumera
function lgdPodar(linhas, fim, np) {
  const usa = {}; const pilha = [fim];
  while (pilha.length) { const n = pilha.pop(); if (usa[n]) continue; usa[n] = 1; linhas[n - 1].refs.forEach(function (r) { pilha.push(r); }); }
  for (let i = 1; i <= np; i++) usa[i] = 1;
  const novo = {}; let c = 0; const res = [];
  linhas.forEach(function (l, i) {
    if (!usa[i + 1]) return;
    novo[i + 1] = ++c;
    res.push({ f: l.f, regra: l.regra, refs: l.refs.map(function (r) { return novo[r]; }), prof: l.prof });
  });
  return res;
}
// confere cada linha: decorre das premissas e das hipóteses abertas, em todas as situações
function lgdConfere(prova, np, vs) {
  const linhas = lgcLinhas(vs), pilha = [];
  for (let i = 0; i < prova.length; i++) {
    const l = prova[i];
    if (/^Hipótese/.test(l.regra)) { pilha.length = l.prof - 1; pilha.push(l.f); } else pilha.length = Math.min(pilha.length, l.prof);
    const ctx = prova.slice(0, np).map(function (p) { return p.f; }).concat(pilha);
    for (let k = 0; k < linhas.length; k++) {
      if (ctx.every(function (g) { return lgcAval(g, linhas[k]); }) && !lgcAval(l.f, linhas[k])) return false;
    }
  }
  return true;
}
const LGD_EXPL = {
  'Modus ponens': 'de A → B e A, conclui-se B.',
  'Modus tollens': 'de A → B e ¬B, conclui-se ¬A.',
  'Silogismo hipotético': 'de A → B e B → C, conclui-se A → C.',
  'Silogismo disjuntivo': 'de A ∨ B e ¬A, conclui-se B (e de A ∨ B e ¬B, conclui-se A).',
  'Dilema construtivo': 'de A ∨ B, A → C e B → C, conclui-se C.',
  'Simplificação': 'de A ∧ B, conclui-se A (e também B).',
  'Conjunção': 'de A e de B, conclui-se A ∧ B.',
  'Adição': 'de A, conclui-se A ∨ B (qualquer B).',
  'De Morgan': '¬(A ∧ B) ≡ ¬A ∨ ¬B e ¬(A ∨ B) ≡ ¬A ∧ ¬B.',
  'Contraposição': 'A → B ≡ ¬B → ¬A.',
  'Condicional': 'A → B ≡ ¬A ∨ B.',
  'Bicondicional': 'A ↔ B ≡ (A → B) ∧ (B → A).',
  'Ou exclusivo': 'de A ⊕ B, saber A decide ¬B, e saber ¬A decide B.',
  'Dupla negação': '¬¬A ≡ A.',
  'Negação da condicional': '¬(A → B) ≡ A ∧ ¬B.',
  'Prova condicional': 'supõe-se A, chega-se a B e conclui-se A → B (a hipótese fecha aqui).',
  'Redução ao absurdo': 'supõe-se o contrário, chega-se a uma contradição (X e ¬X) e conclui-se o original.'
};
function lgdTabelaProva(prova) {
  const linhas = prova.map(function (l, i) {
    const n = i + 1; let j;
    if (l.regra === 'Premissa') j = 'Premissa';
    else if (l.regra === 'Prova condicional') j = 'Prova condicional — hipótese ' + l.refs[0] + ', chegou-se a ' + l.refs[1];
    else if (l.regra === 'Redução ao absurdo') j = 'Redução ao absurdo — hipótese ' + l.refs[0] + '; contradição entre ' + l.refs[1] + ' e ' + l.refs[2];
    else if (/^Hipótese/.test(l.regra)) j = l.regra;
    else j = l.regra + (l.refs.length ? ' — ' + l.refs.join(', ') : '');
    return [String(n), (l.prof ? '│ '.repeat(l.prof) : '') + lgcStr(l.f), j];
  });
  return lgcMd(['#', 'Fórmula', 'Justificativa'], linhas);
}
function lgdRegrasUsadas(prova) {
  const vistos = {}, ls = [];
  prova.forEach(function (l) { if (LGD_EXPL[l.regra] && !vistos[l.regra]) { vistos[l.regra] = 1; ls.push('- **' + l.regra + '**: ' + LGD_EXPL[l.regra]); } });
  return ls.join('\n');
}
const lgdFeito = function (t, a, avisos) { return { texto: t, analise: a, avisos: [LGC_AVISO].concat(avisos || []) }; };

// ------------------------------------------------------------------ pedido de dedução

const LGD_VERBO = '(?:deduz(?:a|ir|am)?|deriv(?:e|ar)|prov(?:e|ar)|demonstr(?:e|ar)|justifique)';
const LGD_CAUDA = /\s*[,.;]?\s*(?:e\s+)?(?:mostrando|mostre|mostrar|passo\s+a\s+passo|explicando|explique|deduza|derive|prove|demonstre|fa[çc]a|justifique|d[êe]\s+a|com\s+(?:a\s+)?(?:dedu[cç][ãa]o|prova))(?![\p{L}]).*$/iu;
function lgdLimpaMeta(s) {
  return lgcLimpaFim(String(s).replace(/^\s*que\s+/i, '').replace(LGD_CAUDA, '').replace(/\s*[,.]?\s*(?:a\s+)?dedu[cç][ãa]o\s*$/i, ''));
}
function lgdAnalisarPedido(orig) {
  let prem = null, meta = null, m;
  const ok = new RegExp(LGD_VERBO + '|dedu[cç][ãa]o|[⊢⊨∴]', 'iu');
  if (!ok.test(orig)) return null;
  if ((m = new RegExp('^(.*?)(?<![\\p{L}])' + LGD_VERBO + '(?![\\p{L}])\\s+(.+?)\\s+a\\s+partir\\s+(?:de|das?|dos?)\\s+(?:premissas?\\s*:?\\s*)?(.+)$', 'isu').exec(orig))) {
    meta = lgdLimpaMeta(m[2]); prem = lgdPremissas(m[3].replace(LGD_CAUDA, ''));
  } else if ((m = /(⊢|⊨|∴)/.exec(orig)) || (m = /(?<![\p{L}])(logo|portanto)\s*,?(?![\p{L}])/iu.exec(orig))) {
    const antes = orig.slice(0, m.index).replace(/^\s*(?:premissas?|argumento|dadas?\s+as\s+premissas)\s*[:\-]?\s*/i, '');
    prem = lgdPremissas(antes);
    meta = lgdLimpaMeta(orig.slice(m.index + m[0].length).split(/[\n;?!]|\.(?:\s|$)/)[0]);
  } else {
    const sents = orig.split(/[;\n]|\.(?=\s|$)|\?\s/).map(lgcLimpaFim).filter(Boolean);
    const re = new RegExp('(?<![\\p{L}])' + LGD_VERBO + '(?![\\p{L}])', 'iu');
    const i = sents.findIndex(function (s) { return re.test(s); });
    if (i < 1) return null;
    meta = lgdLimpaMeta(sents[i].replace(re, ''));
    prem = sents.slice(0, i).map(function (x) { return x.replace(/^\s*(?:dadas?\s+as\s+)?premissas?\s*:?\s*/i, ''); }).filter(Boolean);
    if (prem.length === 1) prem = lgdPremissas(prem[0]);
  }
  if (!meta || !prem || !prem.length || prem.length > 12) return null;
  if (!prem.some(lgdParece) && !lgdParece(meta)) return null;
  if (prem.concat([meta]).some(function (x) { return x.split(/\s+/).length > 14; })) return null;
  return { prem: prem, meta: meta };
}
function lgdRespostaDeducao(ped) {
  const lido = lgcTenta(function () { return lgdLerLista(ped.prem.concat([ped.meta])); });
  if (lido.erro) return null;
  const fs = lido.fs, goal = fs[fs.length - 1], prem = fs.slice(0, -1);
  const vs = lgdVarsDe(fs);
  if (vs.length > LGD_VARS_MAX) return lgdFeito('Esta dedução tem ' + vs.length + ' proposições; eu trabalho com até ' + LGD_VARS_MAX + '.', 'logica-deducao');
  const linhas = lgcLinhas(vs);
  const contra = linhas.filter(function (e) { return prem.every(function (p) { return lgcAval(p, e); }) && !lgcAval(goal, e); });
  const titulo = '### Dedução de ' + lgcStr(goal) + ' a partir de ' + prem.map(lgcStr).join('; ') + '\n\n' + lgcLegenda(lido.ctx);
  if (contra.length) {
    const e = contra[0];
    return lgdFeito(titulo + '**Não dá para deduzir: o argumento é inválido.** Existe uma situação em que todas as premissas são verdadeiras e a conclusão é falsa: ' +
      vs.map(function (v) { return v + ' = ' + (e[v] ? 'V' : 'F'); }).join(', ') + '. Um contraexemplo derruba qualquer tentativa de prova.', 'logica-deducao', lido.avisos);
  }
  if (!linhas.some(function (e) { return prem.every(function (p) { return lgcAval(p, e); }); })) {
    return lgdFeito(titulo + 'As premissas se contradizem (não existe situação em que todas sejam verdadeiras). Por isso o argumento é válido de forma vazia: de premissas contraditórias decorre qualquer conclusão. Vale revisar as premissas.', 'logica-deducao', lido.avisos);
  }
  const prova = lgcTenta(function () { return lgdProva(prem, goal); });
  if (!prova || prova.erro || !lgdConfere(prova, prem.length, vs)) {
    return lgdFeito(titulo + 'O argumento é **válido** (conferi por tabela-verdade: nunca há premissas V com conclusão F), mas as regras que eu uso não acharam uma dedução curta. Para provar, tente por redução ao absurdo (suponha a negação da conclusão) ou por casos.', 'logica-deducao', lido.avisos);
  }
  const passos = prova.length - prem.length;
  return lgdFeito(titulo + lgdTabelaProva(prova) + '\n\n**Conclusão:** ' + lgcStr(goal) + ' foi obtida em ' + passos + ' passo(s). Cada linha foi conferida por tabela-verdade (decorre das premissas e das hipóteses abertas).\n\n**Regras usadas**\n' + lgdRegrasUsadas(prova) +
    (prova.some(function (l) { return l.prof > 0; }) ? '\n\nAs linhas com "│" estão dentro de uma hipótese: valem só até a linha que fecha o bloco.' : ''), 'logica-deducao', lido.avisos);
}

// ------------------------------------------------------------------ valores lógicos a partir de premissas

function lgdModelos(fs, vs) { return lgcLinhas(vs).filter(function (e) { return fs.every(function (f) { return lgcAval(f, e); }); }); }
function lgdValores(orig) {
  const t = orig.replace(/\s+/g, ' ');
  const re = /([^.;?]*?)\s+(?:[ée]|s[ãa]o|seja|sendo)\s+(verdadeir[oa]s?|fals[oa]s?)(?![\p{L}])/giu;
  const dados = []; let m, fim = 0;
  while ((m = re.exec(t))) {
    let x = m[1].replace(/^\s*(?:(?:sabendo|supondo|suponha|considere|dado)\s+que|sabe-se\s+que|se)\s+/i, '').replace(/^[\s,;:]*(?:e\s+)?/i, '');
    x = lgcLimpaFim(x);
    if (!x) return null;
    dados.push({ texto: x, v: /^verd/i.test(m[2]) }); fim = re.lastIndex;
  }
  if (!dados.length) return null;
  const resto = t.slice(fim);
  const mq = /(?:determine|diga|qual(?:is)?|calcule|encontre|descubra)[^?]*?(?:valor(?:es)?(?:\s+l[óo]gicos?)?\s+(?:de|do|da|das|dos)?|de)\s+(.+?)\s*[?.]?\s*$/iu.exec(resto);
  if (!mq && !/(?:determine|valores?\s+l[óo]gicos?|qual)/i.test(resto)) return null;
  const alvo = mq ? lgcLimpaFim(mq[1].replace(/^(?:as\s+)?proposi[çc][õo]es\s+/i, '')) : '';
  const textos = dados.map(function (d) { return d.texto; });
  let lido, alvos = null;
  const letras = alvo ? alvo.split(/\s*(?:,|\se\s)\s*/).filter(Boolean) : [];
  if (letras.length > 1 && letras.every(function (x) { return /^[¬]?[A-Za-z]$/.test(x) && x[0] !== '¬'; })) { // lista de letras: "p, q e r"
    lido = lgcTenta(function () { return lgdLerLista(textos); }); alvos = letras.map(function (x) { return x.toLowerCase(); });
  } else lido = lgcTenta(function () { return lgdLerLista(textos.concat(alvo ? [alvo] : [])); });
  if (lido.erro) return null;
  const nd = dados.length;
  const fs = lido.fs.slice(0, nd).map(function (f, i) { return dados[i].v ? f : lgdNeg(f); });
  const q = alvos ? null : (alvo ? lido.fs[nd] : null);
  const vs = lgdVarsDe(fs.concat(q ? [q] : []).concat(alvos ? alvos.map(function (n) { return { t: 'var', n: n }; }) : []));
  if (vs.length > LGD_VARS_MAX || !vs.length) return null;
  const mod = lgdModelos(fs, vs);
  let t2 = '### Valores lógicos a partir do que foi dado\n\n' + lgcLegenda(lido.ctx) + '**Dados**\n' + dados.map(function (d, i) { return (i + 1) + '. "' + lgcStr(lido.fs[i]) + '" é **' + (d.v ? 'V' : 'F') + '**'; }).join('\n') + '\n\n';
  if (!mod.length) return lgdFeito(t2 + '**Os dados se contradizem:** não existe nenhuma situação que os torne todos verdadeiros. Confira se não houve engano em alguma frase.', 'logica-valores', lido.avisos);
  const decide = function (v) { const a = mod.every(function (e) { return e[v]; }), b = mod.every(function (e) { return !e[v]; }); return a ? 'V' : b ? 'F' : 'indeterminado'; };
  const pedidas = alvos || vs;
  t2 += '**Resultado**\n\n' + lgcMd(['Proposição', 'Valor'], pedidas.filter(function (v) { return vs.indexOf(v) >= 0; }).map(function (v) { return [v, decide(v)]; })) + '\n\n';
  const decididas = vs.filter(function (v) { return decide(v) !== 'indeterminado'; });
  if (!decididas.length && !q) {
    t2 += 'Esses dados não decidem nenhuma proposição sozinha: há ' + mod.length + ' situação(ões) possível(is) de ' + (1 << vs.length) + ' combinações.\n\n' + lgcMd(vs, mod.map(function (e) { return vs.map(function (v) { return e[v] ? 'V' : 'F'; }); }));
  } else if (decididas.length) t2 += 'Conferido por enumeração: ' + (mod.length === 1 ? 'só existe 1 situação em que todos os dados valem, e ela dá esses valores.' : 'nas ' + mod.length + ' situações em que todos os dados valem, os valores marcados nunca mudam.');
  if (q) {
    const v = mod.every(function (e) { return lgcAval(q, e); }) ? 'V' : mod.every(function (e) { return !lgcAval(q, e); }) ? 'F' : null;
    t2 += '\n\n**' + lgcStr(q) + ':** ' + (v ? '**' + v + '** em todas as situações possíveis.' : 'não dá para saber: depende da situação (há casos V e casos F entre as ' + mod.length + ' possíveis).');
  }
  return lgdFeito(t2, 'logica-valores', lido.avisos);
}

// ------------------------------------------------------------------ "o que se conclui?"

const LGD_CONCLUI = /(?:o\s+que\s+(?:se\s+)?(?:conclui|deduz|conclu[ií]mos|podemos\s+concluir|pode-se\s+concluir|podemos\s+deduzir|se\s+pode\s+concluir)|qual\s+(?:a|é\s+a)\s+conclus[ãa]o|conclua|o\s+que\s+decorre)/iu;
function lgdConclui(orig) {
  const m = LGD_CONCLUI.exec(orig); if (!m) return null;
  const antes = orig.slice(0, m.index).replace(/^\s*(?:dadas?\s+as\s+)?premissas?\s*:?\s*/i, '');
  let prem = lgdPremissas(antes);
  if (prem.length < 2 && !(prem.length === 1 && lgdParece(prem[0]))) return null;
  if (!prem.some(lgdParece) || prem.some(function (x) { return x.split(/\s+/).length > 14; })) return null;
  const lido = lgcTenta(function () { return lgdLerLista(prem); });
  if (lido.erro) return null;
  const fs = lido.fs, vs = lgdVarsDe(fs);
  if (vs.length > LGD_VARS_MAX) return null;
  const mod = lgdModelos(fs, vs);
  let t = '### O que se conclui das premissas\n\n' + lgcLegenda(lido.ctx) + '**Premissas (todas verdadeiras)**\n' + fs.map(function (f, i) { return (i + 1) + '. ' + lgcStr(f); }).join('\n') + '\n\n';
  if (!mod.length) return lgdFeito(t + '**As premissas se contradizem:** não existe situação em que todas sejam verdadeiras (delas se deduz qualquer coisa, e por isso nada útil).', 'logica-conclusao', lido.avisos);
  const dec = vs.filter(function (v) { return mod.every(function (e) { return e[v]; }) || mod.every(function (e) { return !e[v]; }); });
  const nome = function (v) { const l = lido.ctx.leg[v]; return l && !l.simples ? '"' + lgcLimpaFim(l.texto) + '" (' + v + ')' : v; };
  if (!dec.length) return lgdFeito(t + 'Nada fica decidido: das premissas dadas não decorre o valor de nenhuma proposição, e qualquer conclusão seria chute. Há ' + mod.length + ' situações possíveis.', 'logica-conclusao', lido.avisos);
  t += '**Decorre necessariamente**\n' + dec.map(function (v) { return '- ' + nome(v) + ' é **' + (mod[0][v] ? 'verdadeiro' : 'falso') + '**'; }).join('\n') + '\n\n';
  const lits = dec.map(function (v) { const f = { t: 'var', n: v }; return mod[0][v] ? f : lgdNeg(f); });
  const chaves = fs.map(lgdK);
  const provas = [];
  lits.forEach(function (l) {
    if (chaves.indexOf(lgdK(l)) >= 0) return;
    const p = lgcTenta(function () { return lgdProva(fs, l); });
    if (p && !p.erro && lgdConfere(p, fs.length, vs)) provas.push({ l: l, p: p });
  });
  // uma prova que já aparece dentro de outra não é repetida
  const mostrar = provas.filter(function (a) {
    return !provas.some(function (b) { return b !== a && b.p.some(function (x, i) { return x.prof === 0 && i < b.p.length - 1 && lgdK(x.f) === lgdK(a.l); }); });
  }).slice(0, 3);
  let todas = [];
  mostrar.forEach(function (x) { todas = todas.concat(x.p); t += '**Dedução de ' + lgcStr(x.l) + '**\n\n' + lgdTabelaProva(x.p) + '\n\n'; });
  if (mostrar.length) t += '**Regras usadas**\n' + lgdRegrasUsadas(todas) + '\n\n';
  t += 'Conferido por tabela-verdade: ' + (mod.length === 1 ? 'só existe 1 situação em que as premissas são todas V, e ela dá esses valores.' : 'nas ' + mod.length + ' situações em que as premissas são todas V, esses valores nunca mudam.');
  return lgdFeito(t, 'logica-conclusao', lido.avisos);
}

export function lgdResponder(texto) {
  const orig = String(texto == null ? '' : texto).trim();
  if (!orig || orig.length > 3000) return null;
  const norm = lgcSA(orig);
  try {
    if (/(?:verdadeir|fals)[oa]s?\b/.test(norm) && /(?:sabendo|supondo|suponha|considere|determine|valor(?:es)? logico|qual o valor)/.test(norm) && !/\bdeduz|\bprove\b|\bdemonstr/.test(norm)) {
      const r = lgdValores(orig); if (r) return r;
    }
    const ped = lgdAnalisarPedido(orig);
    if (ped) { const r = lgdRespostaDeducao(ped); if (r) return r; }
    if (LGD_CONCLUI.test(orig)) { const r = lgdConclui(orig); if (r) return r; }
  } catch (e) { return null; }
  return null;
}

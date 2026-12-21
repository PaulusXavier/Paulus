// Lógica no aparelho (v0.44.0): sem IA, sem rede, sem gastar cota. FONTE ÚNICA: navegador e testes.
//
//   lgcResponder(texto) -> { texto, analise, avisos } ou null (quando a mensagem não é um pedido de lógica)
//   lgcAjudaTexto()     -> o que o módulo faz, com exemplos
//
// Proposicional: tabela-verdade; tautologia, contradição, contingência; equivalência; validade de argumento (contraexemplo e forma:
// modus ponens, modus tollens, silogismo hipotético e disjuntivo, falácias); negação; contrapositiva, recíproca e inversa;
// simplificação (forma mais curta, FND e FNC canônicas, Quine-McCluskey). Aceita símbolos (p ∧ ¬q → r) e frases em português
// ("Se chove, então a rua molha"): cada oração vira uma proposição, e a legenda aparece na resposta.
// Categórica: silogismo "Todo/Nenhum/Algum" (válido ou não, modo, figura, contraexemplo por diagrama de Venn); negação de frases quantificadas.
// Puzzles: "A diz: B mente. B diz: ..." (cavaleiros e patifes), resolvidos por enumeração.
// Nomes com prefixo "lgc" (no navegador os módulos viram um arquivo só). Tudo é conferido por enumeração: nunca "de cabeça".

export const LGC_VARS_MAX = 6;
const LGC_LETRAS = 'pqrstuvwxyzabcdefghijklmno';
export const LGC_AVISO = 'Resposta feita neste aparelho, sem IA e sem gastar cota. Confira se as frases foram lidas do jeito que você quis dizer.';

export const lgcSA = function (s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); };
export const lgcW = function (x) { return new RegExp('(?<![\\p{L}\\p{N}])(?:' + x + ')(?![\\p{L}\\p{N}])', 'giu'); };
export const lgcVF = function (b) { return b ? 'V' : 'F'; };
export const lgcCap = function (s) { s = String(s); return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; };
export const lgcMin1 = function (s) { s = String(s); return s ? s.charAt(0).toLowerCase() + s.slice(1) : s; };
export const lgcLimpaFim = function (s) { return String(s == null ? '' : s).replace(/^[\s.,;:!?"“”]+|[\s.,;:!?"“”]+$/g, '').trim(); };

// ------------------------------------------------------------------ leitura (lexer e parser)

function lgcLexar(texto) {
  const s = String(texto).replace(/["“”‘’']/g, '')
    .replace(lgcW('n[ãa]o\\s+[ée]\\s+verdade\\s+que'), ' ¬ ').replace(lgcW('[ée]\\s+falso\\s+que'), ' ¬ ')
    .replace(lgcW('se\\s+e\\s+somente\\s+se'), ' ↔ ').replace(lgcW('sse'), ' ↔ ').replace(lgcW('xor'), ' ⊕ ')
    // v0.53: "p somente se q" (p → q); "p a menos que q" (¬q → p); "p desde que q" (q → p); "nem p nem q"; "ou p ou q"
    .replace(lgcW('(?:somente|s[óo]|apenas|unicamente)\\s+se'), ' → ')
    .replace(lgcW('(?:a\\s+menos\\s+que|exceto\\s+se|salvo\\s+se|a\\s+n[ãa]o\\s+ser\\s+que)'), ' __unless__ ')
    .replace(lgcW('(?:desde\\s+que|contanto\\s+que)'), ' __prov__ ')
    .replace(/^\s*nem\s+(.+?)\s+nem\s+/iu, 'não $1 e não ')
    .replace(/^\s*ou\s+(.+?)\s+ou\s+/iu, '$1 ⊕ ');
  const re = /<->|<=>|->|=>|&&|\|\||[\p{L}\p{N}_]+|[¬~!∧&∨|→↔⇒⇔⊕⊢⊨∴()]/gu;
  const toks = []; let m;
  const SIM = { '¬': 'not', '~': 'not', '!': 'not', '∧': 'and', '&': 'and', '&&': 'and', '∨': 'or', '|': 'or', '||': 'or', '→': 'imp', '->': 'imp', '=>': 'imp', '⇒': 'imp', '↔': 'iff', '<->': 'iff', '<=>': 'iff', '⇔': 'iff', '⊕': 'xor', '(': 'lp', ')': 'rp' };
  while ((m = re.exec(s))) {
    const v = m[0];
    if (v === '⊢' || v === '⊨' || v === '∴') throw new Error('Marcador de conclusão no meio da fórmula.');
    if (SIM[v]) { toks.push({ k: SIM[v] }); continue; }
    const w = v.toLowerCase();
    if (w === '__unless__') { toks.push({ k: 'unless' }); continue; }
    if (w === '__prov__') { toks.push({ k: 'prov' }); continue; }
    if (w === 'e' || w === 'mas') toks.push({ k: 'and' });
    else if (w === 'ou') toks.push({ k: 'or' });
    else if (w === 'se') toks.push({ k: 'if' });
    else if (w === 'então' || w === 'entao') toks.push({ k: 'then' });
    else if (w === 'não' || w === 'nao') {
      const ant = toks.length ? toks[toks.length - 1].k : null;
      if (!ant || ant === 'and' || ant === 'or' || ant === 'imp' || ant === 'iff' || ant === 'xor' || ant === 'if' || ant === 'then' || ant === 'not' || ant === 'lp') toks.push({ k: 'not' });
      else toks[toks.length - 1].t += ' ' + v;
    } else {
      const ant = toks.length ? toks[toks.length - 1] : null;
      if (ant && ant.k === 'atom') ant.t += ' ' + v; else toks.push({ k: 'atom', t: v });
    }
  }
  return toks;
}

export function lgcNovoCtx() { return { leg: {}, mapa: {}, ordem: [], usadas: {}, nl: false }; }
export function lgcReservar(ctx, textos) {
  textos.forEach(function (t) { lgcLexar(t).forEach(function (k) { if (k.k === 'atom' && /^[A-Za-z]$/.test(k.t)) ctx.usadas[k.t.toLowerCase()] = 1; }); });
}
function lgcNomear(ctx, texto) {
  if (/^[A-Za-z]$/.test(texto)) { const n = texto.toLowerCase(); if (!ctx.leg[n]) { ctx.leg[n] = { n: n, texto: texto, simples: true }; ctx.ordem.push(n); } return n; }
  const chave = lgcSA(texto).replace(/\s+/g, ' ').trim();
  if (ctx.mapa[chave]) return ctx.mapa[chave];
  let n = null;
  for (let i = 0; i < LGC_LETRAS.length; i++) { const c = LGC_LETRAS[i]; if (!ctx.usadas[c]) { n = c; break; } }
  if (!n) throw new Error('Frases demais para dar nome a cada uma.');
  ctx.usadas[n] = 1; ctx.mapa[chave] = n; ctx.leg[n] = { n: n, texto: texto.trim(), simples: false }; ctx.ordem.push(n); ctx.nl = true;
  return n;
}

function lgcParse(toks, ctx) {
  let i = 0;
  const peek = function () { return toks[i]; };
  const falta = function (x) { throw new Error('Não consegui ler a fórmula: ' + x); };
  function iff() { let a = imp(); while (peek() && peek().k === 'iff') { i++; a = { t: 'iff', a: a, b: imp() }; } return a; }
  function imp() {
    const a = orr();
    if (peek() && peek().k === 'imp') { i++; return { t: 'imp', a: a, b: imp() }; }
    if (peek() && peek().k === 'unless') { i++; return { t: 'imp', a: { t: 'not', a: orr() }, b: a }; }
    if (peek() && peek().k === 'prov') { i++; return { t: 'imp', a: orr(), b: a }; }
    return a;
  }
  function orr() { let a = andd(); while (peek() && (peek().k === 'or' || peek().k === 'xor')) { const k = toks[i++].k; a = { t: k, a: a, b: andd() }; } return a; }
  function andd() { let a = nao(); while (peek() && peek().k === 'and') { i++; a = { t: 'and', a: a, b: nao() }; } return a; }
  function nao() {
    const p = peek(); if (!p) falta('a fórmula termina antes da hora.');
    if (p.k === 'not') { i++; return { t: 'not', a: nao() }; }
    if (p.k === 'if') { i++; const a = iff(); if (!peek() || peek().k !== 'then') falta('faltou o "então" depois do "se".'); i++; return { t: 'imp', a: a, b: iff() }; }
    if (p.k === 'lp') { i++; const a = iff(); if (!peek() || peek().k !== 'rp') falta('faltou fechar um parêntese.'); i++; return a; }
    if (p.k === 'atom') { i++; return { t: 'var', n: lgcNomear(ctx, p.t) }; }
    return falta('esperava uma proposição.');
  }
  const r = iff();
  if (i < toks.length) falta('sobrou texto no fim da fórmula.');
  return r;
}
export function lgcLer(texto, ctx) {
  const toks = lgcLexar(String(texto).replace(/,/g, ' '));
  if (!toks.length) throw new Error('Não encontrei a fórmula.');
  return lgcParse(toks, ctx || lgcNovoCtx());
}
export function lgcTenta(f) { try { return f(); } catch (e) { return { erro: e && e.message ? e.message : String(e) }; } }

// A mensagem "parece fórmula": tem símbolo lógico ou só letras soltas ligadas por conectivos.
export function lgcPareceFormula(s) {
  s = String(s || '');
  if (/[¬∧∨→↔⊕⇒⇔]|->|<->|=>/.test(s)) return true;
  const w = s.toLowerCase().match(/[\p{L}\p{N}_]+/gu) || [];
  if (!w.length || w.length > 14) return false;
  return w.every(function (x) { return x.length === 1 || /^(?:e|ou|não|nao|se|então|entao|sse|xor)$/.test(x); }) && w.some(function (x) { return x.length === 1 && /[a-z]/.test(x); });
}

// ------------------------------------------------------------------ avaliação e impressão

export function lgcAval(a, e) {
  switch (a.t) {
    case 'var': return !!e[a.n];
    case 'not': return !lgcAval(a.a, e);
    case 'and': return lgcAval(a.a, e) && lgcAval(a.b, e);
    case 'or': return lgcAval(a.a, e) || lgcAval(a.b, e);
    case 'xor': return lgcAval(a.a, e) !== lgcAval(a.b, e);
    case 'imp': return !lgcAval(a.a, e) || lgcAval(a.b, e);
    default: return lgcAval(a.a, e) === lgcAval(a.b, e);
  }
}
const LGC_SIM = { and: '∧', or: '∨', xor: '⊕', imp: '→', iff: '↔' };
export function lgcStr(a) {
  if (a.t === 'var') return a.n;
  if (a.t === 'not') return '¬' + (a.a.t === 'var' || a.a.t === 'not' ? lgcStr(a.a) : '(' + lgcStr(a.a) + ')');
  const f = function (c) { return c.t === 'var' || c.t === 'not' || (c.t === a.t && (a.t === 'and' || a.t === 'or')) ? lgcStr(c) : '(' + lgcStr(c) + ')'; };
  return f(a.a) + ' ' + LGC_SIM[a.t] + ' ' + f(a.b);
}
export function lgcVariaveis(a, acc) {
  acc = acc || {};
  if (a.t === 'var') acc[a.n] = 1; else { lgcVariaveis(a.a, acc); if (a.b) lgcVariaveis(a.b, acc); }
  return acc;
}
export const lgcOrdenar = function (obj) {
  return Object.keys(obj).sort(function (x, y) { const i = LGC_LETRAS.indexOf(x), j = LGC_LETRAS.indexOf(y); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || (x < y ? -1 : 1); });
};
export function lgcLinhas(vs) {
  const n = vs.length, out = [];
  for (let i = 0; i < (1 << n); i++) { const e = {}; vs.forEach(function (v, k) { e[v] = !((i >> (n - 1 - k)) & 1); }); out.push(e); }
  return out;
}
function lgcSubs(a, acc, vistos) {
  if (a.t === 'var') return acc;
  lgcSubs(a.a, acc, vistos); if (a.b) lgcSubs(a.b, acc, vistos);
  const s = lgcStr(a); if (!vistos[s]) { vistos[s] = 1; acc.push(a); }
  return acc;
}
export function lgcMd(cols, linhas) {
  return '| ' + cols.join(' | ') + ' |\n|' + cols.map(function () { return ':-:'; }).join('|') + '|\n' + linhas.map(function (l) { return '| ' + l.join(' | ') + ' |'; }).join('\n');
}
function lgcClasse(a, linhas) {
  let v = 0; linhas.forEach(function (e) { if (lgcAval(a, e)) v++; });
  return { v: v, total: linhas.length, tipo: v === linhas.length ? 'tautologia' : v === 0 ? 'contradicao' : 'contingencia' };
}
function lgcExplicaClasse(c) {
  if (c.tipo === 'tautologia') return 'Tautologia: é verdadeira em todas as linhas, quaisquer que sejam os valores das proposições.';
  if (c.tipo === 'contradicao') return 'Contradição: é falsa em todas as linhas, quaisquer que sejam os valores das proposições.';
  return 'Contingência: às vezes verdadeira, às vezes falsa (V em ' + c.v + ' de ' + c.total + ' linhas); depende dos valores das proposições.';
}
export function lgcLegenda(ctx) {
  if (!ctx || !ctx.nl) return '';
  return '**Legenda** (cada oração virou uma proposição):\n' + ctx.ordem.filter(function (n) { return !ctx.leg[n].simples; }).map(function (n) { return '- ' + n + ': ' + ctx.leg[n].texto; }).join('\n') +
    '\n\n> Frases escritas de jeitos diferentes viram proposições diferentes: se "molha" e "molhou" querem dizer a mesma coisa, escreva igual e peça de novo.\n\n';
}
export function lgcLongo(vs) { return 'Esta fórmula tem ' + vs.length + ' proposições (' + (1 << vs.length) + ' linhas). Eu monto tabela de até ' + LGC_VARS_MAX + ' proposições; para mais, divida a fórmula ou use uma planilha.'; }

// ------------------------------------------------------------------ tabela-verdade, classificação, equivalência

function lgcTabelaMd(ast, vs, linhas) {
  let subs = lgcSubs(ast, [], {});
  if (subs.length > 8 || linhas.length > 32 || !subs.length) subs = [ast];
  return lgcMd(vs.concat(subs.map(lgcStr)), linhas.map(function (e) {
    return vs.map(function (v) { return lgcVF(e[v]); }).concat(subs.map(function (s, k) { const b = lgcVF(lgcAval(s, e)); return k === subs.length - 1 ? '**' + b + '**' : b; }));
  }));
}
export function lgcTabelaResp(ast, ctx, modo) {
  const vs = lgcOrdenar(lgcVariaveis(ast));
  if (!vs.length) return null;
  if (vs.length > LGC_VARS_MAX) return lgcLongo(vs);
  const linhas = lgcLinhas(vs), cl = lgcClasse(ast, linhas);
  let t = '### ' + (modo === 'classe' ? lgcStr(ast) + ': ' + { tautologia: 'tautologia', contradicao: 'contradição', contingencia: 'contingência' }[cl.tipo] : 'Tabela-verdade de ' + lgcStr(ast)) + '\n\n' + lgcLegenda(ctx);
  t += lgcTabelaMd(ast, vs, linhas) + '\n\n' + (modo === 'classe' ? '' : '**Resultado:** ') + lgcExplicaClasse(cl);
  const pt = lgcEmPortugues(ast, ctx); if (pt && ctx.nl) t += '\n\nLeitura: "' + pt + '"';
  return t;
}
function lgcEquivResp(a, b, ctx) {
  const vs = lgcOrdenar(Object.assign(lgcVariaveis(a), lgcVariaveis(b)));
  if (vs.length > LGC_VARS_MAX) return lgcLongo(vs);
  const linhas = lgcLinhas(vs);
  let igual = true, dif = null;
  linhas.forEach(function (e) { if (lgcAval(a, e) !== lgcAval(b, e)) { igual = false; if (!dif) dif = e; } });
  let t = '### ' + lgcStr(a) + '  ≡  ' + lgcStr(b) + ' ?\n\n' + lgcLegenda(ctx);
  t += lgcMd(vs.concat([lgcStr(a), lgcStr(b)]), linhas.map(function (e) { return vs.map(function (v) { return lgcVF(e[v]); }).concat([lgcVF(lgcAval(a, e)), lgcVF(lgcAval(b, e))]); })) + '\n\n';
  t += igual ? '**São equivalentes**: têm o mesmo valor em todas as ' + linhas.length + ' linhas (a bicondicional entre elas é uma tautologia).'
    : '**NÃO são equivalentes**: com ' + vs.map(function (v) { return v + ' = ' + lgcVF(dif[v]); }).join(', ') + ', a primeira é ' + lgcVF(lgcAval(a, dif)) + ' e a segunda é ' + lgcVF(lgcAval(b, dif)) + '.';
  t += '\n\nLeis conhecidas: p → q ≡ ¬p ∨ q ≡ ¬q → ¬p (contrapositiva). A recíproca (q → p) e a inversa (¬p → ¬q) NÃO são equivalentes à original. De Morgan: ¬(p ∧ q) ≡ ¬p ∨ ¬q e ¬(p ∨ q) ≡ ¬p ∧ ¬q.';
  return t;
}

// ------------------------------------------------------------------ negação, contrapositiva

function lgcNeg(a) {
  switch (a.t) {
    case 'var': return { t: 'not', a: a };
    case 'not': return a.a;
    case 'and': return { t: 'or', a: lgcNeg(a.a), b: lgcNeg(a.b) };
    case 'or': return { t: 'and', a: lgcNeg(a.a), b: lgcNeg(a.b) };
    case 'imp': return { t: 'and', a: a.a, b: lgcNeg(a.b) };
    case 'xor': return { t: 'or', a: { t: 'and', a: a.a, b: a.b }, b: { t: 'and', a: lgcNeg(a.a), b: lgcNeg(a.b) } };
    default: return { t: 'or', a: { t: 'and', a: a.a, b: lgcNeg(a.b) }, b: { t: 'and', a: lgcNeg(a.a), b: a.b } };
  }
}
const LGC_REGRA_NEG = {
  and: 'De Morgan: ¬(p ∧ q) ≡ ¬p ∨ ¬q (nega cada parte e troca "e" por "ou").',
  or: 'De Morgan: ¬(p ∨ q) ≡ ¬p ∧ ¬q (nega cada parte e troca "ou" por "e").',
  imp: 'Negação da condicional: ¬(p → q) ≡ p ∧ ¬q (a condicional só é falsa quando o antecedente é verdadeiro e o consequente é falso).',
  iff: 'Negação da bicondicional: ¬(p ↔ q) ≡ (p ∧ ¬q) ∨ (¬p ∧ q) (os dois têm valores diferentes).',
  xor: 'Negação do "ou exclusivo": ¬(p ⊕ q) ≡ (p ∧ q) ∨ (¬p ∧ ¬q) (os dois têm o mesmo valor).',
  not: 'Dupla negação: ¬¬p ≡ p.', var: 'Basta negar a proposição.'
};
export function lgcEmPortugues(a, ctx) {
  const L = function (n) { return ctx.leg[n] ? ctx.leg[n].texto : n; };
  const fold = function (x, neg) {
    if (x.t === 'var') return neg ? 'não é verdade que ' + lgcMin1(L(x.n)) : lgcMin1(L(x.n));
    if (x.t === 'not') return x.a.t === 'var' ? 'não é verdade que ' + lgcMin1(L(x.a.n)) : null;
    return null;
  };
  const f = function (x) { return fold(x, false); };
  if (a.t === 'var' || a.t === 'not') { const r = f(a); return r ? lgcCap(r) + '.' : null; }
  const x = f(a.a), y = f(a.b); if (!x || !y) return null;
  const m = { and: x + ', e ' + y, or: x + ' ou ' + y, imp: 'se ' + x + ', então ' + y, iff: x + ' se, e somente se, ' + y, xor: 'ou ' + x + ', ou ' + y + ' (não os dois)' };
  return lgcCap(m[a.t]) + '.';
}
function lgcNegacaoResp(ast, ctx) {
  const neg = lgcNeg(ast), vs = lgcOrdenar(Object.assign(lgcVariaveis(ast), lgcVariaveis(neg)));
  const linhas = lgcLinhas(vs);
  const ok = linhas.every(function (e) { return lgcAval(ast, e) !== lgcAval(neg, e); });
  let t = '### Negação de ' + lgcStr(ast) + '\n\n' + lgcLegenda(ctx) + '**Negação:** ' + lgcStr(neg) + '\n\nRegra: ' + LGC_REGRA_NEG[ast.t] + '\n\n';
  const pt = lgcEmPortugues(neg, ctx); if (pt && ctx.nl) t += 'Em português: "' + pt + '"\n\n';
  t += ok ? 'Conferi por tabela-verdade: a negação tem sempre o valor contrário ao da original.' : 'ATENÇÃO: a conferência falhou; não use este resultado.';
  t += '\n\nCuidado comum: a negação de "se p, então q" NÃO é "se p, então não q" nem "se não p, então não q"; é "p e não q".';
  return t;
}
function lgcContraResp(ast, ctx) {
  if (ast.t !== 'imp') return { erro: 'A contrapositiva é de uma condicional "se p, então q". Escreva assim, por exemplo: contrapositiva de p → q.' };
  const p = ast.a, q = ast.b, np = lgcNeg(p), nq = lgcNeg(q);
  const contra = { t: 'imp', a: nq, b: np }, rec = { t: 'imp', a: q, b: p }, inv = { t: 'imp', a: np, b: nq };
  const vs = lgcOrdenar(lgcVariaveis(ast)), linhas = lgcLinhas(vs);
  const eq = function (x, y) { return linhas.every(function (e) { return lgcAval(x, e) === lgcAval(y, e); }); };
  const pt = function (x) { const r = ctx.nl ? lgcEmPortugues(x, ctx) : null; return r ? ' ("' + r.replace(/\.$/, '') + '")' : ''; };
  let t = '### Contrapositiva, recíproca e inversa de ' + lgcStr(ast) + '\n\n' + lgcLegenda(ctx);
  t += '- **Original:** ' + lgcStr(ast) + pt(ast) + '\n- **Contrapositiva:** ' + lgcStr(contra) + pt(contra) + ' — ' + (eq(ast, contra) ? 'EQUIVALE' : 'não equivale') + ' à original: mesma informação, dita de trás para a frente\n';
  t += '- **Recíproca:** ' + lgcStr(rec) + pt(rec) + ' — ' + (eq(ast, rec) ? 'equivale' : 'NÃO equivale') + ' à original (é a falácia da afirmação do consequente)\n';
  t += '- **Inversa:** ' + lgcStr(inv) + pt(inv) + ' — ' + (eq(ast, inv) ? 'equivale' : 'NÃO equivale') + ' à original (é a falácia da negação do antecedente); equivale à recíproca';
  t += '\n\nConferido por tabela-verdade: contrapositiva ' + (eq(ast, contra) ? '≡' : '≢') + ' original; recíproca ' + (eq(ast, rec) ? '≡' : '≢') + ' original; inversa ' + (eq(ast, inv) ? '≡' : '≢') + ' original; recíproca ' + (eq(rec, inv) ? '≡' : '≢') + ' inversa.';
  return t;
}

// ------------------------------------------------------------------ simplificação (Quine-McCluskey por enumeração)

function lgcCubos(n, mins) {
  const total = 1 << n, set = {}; mins.forEach(function (m) { set[m] = 1; });
  const cubos = [];
  for (let d = 0; d < total; d++) for (let v = 0; v < total; v++) {
    if (v & d) continue;
    const cov = []; let ok = true;
    for (let m = 0; m < total; m++) if ((m & ~d) === v) { if (!set[m]) { ok = false; break; } cov.push(m); }
    if (ok) cubos.push({ v: v, d: d, cov: cov });
  }
  return cubos.filter(function (c) { return !cubos.some(function (o) { return o !== c && (o.d & c.d) === c.d && o.d !== c.d && (c.v & ~o.d) === o.v; }); });
}
const lgcBits = function (x) { let c = 0; while (x) { c += x & 1; x >>= 1; } return c; };
function lgcCobertura(n, mins) {
  if (!mins.length) return [];
  const primos = lgcCubos(n, mins);
  let melhor = null;
  const custo = function (sel) { return [sel.length, sel.reduce(function (s, c) { return s + n - lgcBits(c.d); }, 0)]; };
  (function busca(sel, resta) {
    if (melhor) { const c = custo(sel); if (c[0] > melhor.c[0] || (c[0] === melhor.c[0] && c[1] >= melhor.c[1])) return; }
    if (!resta.length) { melhor = { sel: sel.slice(), c: custo(sel) }; return; }
    const m = resta[0];
    primos.filter(function (p) { return p.cov.indexOf(m) >= 0; }).forEach(function (p) { sel.push(p); busca(sel, resta.filter(function (x) { return p.cov.indexOf(x) < 0; })); sel.pop(); });
  })([], mins.slice());
  return melhor ? melhor.sel : primos;
}
function lgcCuboTermo(c, vs, tipo) {
  const n = vs.length, lits = [];
  vs.forEach(function (nome, k) {
    const b = 1 << (n - 1 - k); if (c.d & b) return;
    const verd = (c.v & b) !== 0, pos = tipo === 'dnf' ? verd : !verd;
    lits.push(pos ? nome : '¬' + nome);
  });
  return lits;
}
const lgcJuntar = function (partes, op, tipoParte) {
  return partes.map(function (p) { return tipoParte && p.length > 1 ? '(' + p.join(op === ' ∨ ' ? ' ∧ ' : ' ∨ ') + ')' : p.join(op === ' ∨ ' ? ' ∧ ' : ' ∨ '); }).join(op);
};
function lgcSimplificarResp(ast, ctx) {
  const vs = lgcOrdenar(lgcVariaveis(ast)), n = vs.length;
  if (!n) return null;
  if (n > LGC_VARS_MAX) return lgcLongo(vs);
  const mins = [], zeros = [];
  lgcLinhas(vs).forEach(function (e) {
    let m = 0; vs.forEach(function (v, k) { if (e[v]) m |= 1 << (n - 1 - k); });
    (lgcAval(ast, e) ? mins : zeros).push(m);
  });
  const fmt = function (cubos, tipo, vazio) {
    if (!cubos.length) return vazio;
    const partes = cubos.map(function (c) { return lgcCuboTermo(c, vs, tipo); });
    if (partes.some(function (p) { return !p.length; })) return tipo === 'dnf' ? 'V' : 'F';
    const op = tipo === 'dnf' ? ' ∨ ' : ' ∧ ';
    return partes.map(function (p) { const j = p.join(tipo === 'dnf' ? ' ∧ ' : ' ∨ '); return partes.length > 1 && p.length > 1 ? '(' + j + ')' : j; }).join(op);
  };
  const cd = lgcCobertura(n, mins), cc = lgcCobertura(n, zeros);
  const dnf = fmt(cd, 'dnf', 'F'), cnf = fmt(cc, 'cnf', 'V');
  const lit = function (s) { return (s.match(/[a-z]/g) || []).length; };
  const melhor = lit(cnf) < lit(dnf) ? cnf : dnf;
  const full = function (lista, tipo) {
    if (!lista.length) return tipo === 'dnf' ? 'F' : 'V';
    return lista.map(function (m) { const p = lgcCuboTermo({ v: m, d: 0 }, vs, tipo); const j = p.join(tipo === 'dnf' ? ' ∧ ' : ' ∨ '); return lista.length > 1 && p.length > 1 ? '(' + j + ')' : j; }).join(tipo === 'dnf' ? ' ∨ ' : ' ∧ ');
  };
  const cobre = function (c, m) { return (m & ~c.d) === c.v; };
  let conf = true;
  for (let m = 0; m < (1 << n); m++) {
    const f = mins.indexOf(m) >= 0;
    if (cd.some(function (c) { return cobre(c, m); }) !== f) conf = false;
    if (!cc.some(function (c) { return cobre(c, m); }) !== f) conf = false;
  }
  let t = '### Simplificação de ' + lgcStr(ast) + '\n\n' + lgcLegenda(ctx) + '**Forma mais simples que achei:** ' + melhor + '\n\n';
  t += '- Soma de produtos mínima (FND): ' + dnf + '\n- Produto de somas mínimo (FNC): ' + cnf + '\n- FND canônica (uma parcela por linha V): ' + full(mins, 'dnf') + '\n- FNC canônica (uma parcela por linha F): ' + full(zeros, 'cnf');
  t += '\n\nMétodo: Quine-McCluskey (junta linhas que diferem em uma só proposição). ' + (conf ? 'Conferi, linha por linha, que as formas simplificadas têm a mesma tabela-verdade da original.' : 'ATENÇÃO: a conferência falhou; não use este resultado.');
  return t;
}

// ------------------------------------------------------------------ argumentos

function lgcPat(s) { return lgcLer(s, lgcNovoCtx()); }
const LGC_FORMAS = [
  { nome: 'Modus ponens (afirmação do antecedente)', ok: true, p: ['p → q', 'p'], c: 'q' },
  { nome: 'Modus tollens (negação do consequente)', ok: true, p: ['p → q', '¬q'], c: '¬p' },
  { nome: 'Silogismo hipotético', ok: true, p: ['p → q', 'q → r'], c: 'p → r' },
  { nome: 'Silogismo disjuntivo', ok: true, p: ['p ∨ q', '¬p'], c: 'q' },
  { nome: 'Silogismo disjuntivo', ok: true, p: ['p ∨ q', '¬q'], c: 'p' },
  { nome: 'Dilema construtivo', ok: true, p: ['p → q', 'r → s', 'p ∨ r'], c: 'q ∨ s' },
  { nome: 'Simplificação', ok: true, p: ['p ∧ q'], c: 'p' },
  { nome: 'Conjunção', ok: true, p: ['p', 'q'], c: 'p ∧ q' },
  { nome: 'Adição', ok: true, p: ['p'], c: 'p ∨ q' },
  { nome: 'Falácia da afirmação do consequente', ok: false, p: ['p → q', 'q'], c: 'p', nota: 'forma inválida, muito comum no dia a dia' },
  { nome: 'Falácia da negação do antecedente', ok: false, p: ['p → q', '¬p'], c: '¬q', nota: 'forma inválida, muito comum no dia a dia' },
  { nome: 'Falácia do "ou" inclusivo (afirmar um dos lados)', ok: false, p: ['p ∨ q', 'p'], c: '¬q', nota: 'o "ou" comum admite os dois verdadeiros' }
].map(function (f) { return { nome: f.nome, ok: f.ok, nota: f.nota, p: f.p.map(lgcPat), c: lgcPat(f.c) }; });
function lgcCasa(pat, a, m) {
  if (pat.t === 'var') { const k = lgcStr(a); if (m[pat.n] !== undefined) return m[pat.n] === k; m[pat.n] = k; return true; }
  if (pat.t !== a.t) return false;
  return lgcCasa(pat.a, a.a, m) && (!pat.b || lgcCasa(pat.b, a.b, m));
}
function lgcPerm(l) {
  if (l.length <= 1) return [l];
  const out = [];
  l.forEach(function (x, i) { lgcPerm(l.slice(0, i).concat(l.slice(i + 1))).forEach(function (r) { out.push([x].concat(r)); }); });
  return out;
}
function lgcReconhecer(prem, concl) {
  for (let k = 0; k < LGC_FORMAS.length; k++) {
    const f = LGC_FORMAS[k]; if (f.p.length !== prem.length) continue;
    const ps = lgcPerm(prem);
    for (let i = 0; i < ps.length; i++) {
      const m = {};
      if (f.p.every(function (pp, j) { return lgcCasa(pp, ps[i][j], m); }) && lgcCasa(f.c, concl, m)) return f;
    }
  }
  return null;
}
const LGC_MARCA = /(?:⊢|⊨|∴)|(?<![\p{L}])(?:logo|portanto|por\s+isso|conclus[ãa]o)(?![\p{L}])\s*[:,]?/iu;
function lgcSepararArgumento(orig) {
  const m = LGC_MARCA.exec(orig); if (!m) return null;
  let antes = orig.slice(0, m.index).replace(/^\s*(?:premissas?|argumento|dadas?\s+as\s+premissas)\s*[:\-]?\s*/i, '').replace(/(?:^|[\s.])(?:premissas?)\s*:\s*/gi, ' ');
  let depois = orig.slice(m.index + m[0].length);
  depois = lgcLimpaFim(depois.split(/[\n;?!]|\.(?:\s|$)/)[0]);
  depois = depois.replace(/\s*[,.]?\s*(?:o\s+argumento\s+)?(?:[ée]|seria|ser[áa])\s+(?:v[áa]lido|inv[áa]lido)\s*$/i, '');
  let prem = antes.split(/[;\n]|\.(?=\s|$)/).map(lgcLimpaFim).filter(function (x) {
    return x && !(/(?:^|[^\p{L}])(?:v[áa]lido|inv[áa]lido|verifique|analise|confira|argumento)(?![\p{L}])/iu.test(x) && !lgcPareceFormula(x));
  });
  if (prem.length === 1 && /,/.test(prem[0])) { const pe = prem[0].split(','); if (pe.every(lgcPareceFormula)) prem = pe.map(lgcLimpaFim); }
  const cm = /^(?:conclus[ãa]o\s*[:\-]?\s*)/i; depois = depois.replace(cm, '');
  if (!prem.length || !depois) return null;
  return { prem: prem, concl: depois };
}
function lgcArgumentoResp(sep) {
  const ctx = lgcNovoCtx(), partes = sep.prem.concat([sep.concl]);
  lgcReservar(ctx, partes);
  const asts = partes.map(function (p) { return lgcLer(p, ctx); });
  const concl = asts.pop(), prem = asts;
  let vs = {}; asts.concat([concl]).forEach(function (a) { lgcVariaveis(a, vs); });
  vs = lgcOrdenar(vs);
  if (vs.length > LGC_VARS_MAX) return lgcLongo(vs);
  const linhas = lgcLinhas(vs);
  const crit = linhas.filter(function (e) { return prem.every(function (p) { return lgcAval(p, e); }); });
  const contra = crit.filter(function (e) { return !lgcAval(concl, e); });
  const valido = contra.length === 0;
  const cols = vs.concat(prem.map(function (p, i) { return 'P' + (i + 1) + ': ' + lgcStr(p); })).concat(['Conclusão: ' + lgcStr(concl), 'premissas todas V?']);
  const mostrar = linhas.length <= 16 ? linhas : crit;
  let t = '### Argumento: ' + (valido ? 'VÁLIDO' : 'INVÁLIDO') + '\n\n' + lgcLegenda(ctx);
  t += prem.map(function (p, i) { return 'P' + (i + 1) + ': ' + lgcStr(p); }).join('\n') + '\n∴ ' + lgcStr(concl) + '\n\n';
  if (linhas.length > 16) t += 'São ' + linhas.length + ' linhas; mostro só as ' + crit.length + ' em que todas as premissas são verdadeiras.\n\n';
  if (mostrar.length) t += lgcMd(cols, mostrar.map(function (e) {
    const todas = prem.every(function (p) { return lgcAval(p, e); }), ruim = todas && !lgcAval(concl, e);
    return vs.map(function (v) { return lgcVF(e[v]); }).concat(prem.map(function (p) { return lgcVF(lgcAval(p, e)); })).concat([lgcVF(lgcAval(concl, e)), todas ? (ruim ? '**sim ✘**' : 'sim ✔') : 'não']);
  })) + '\n\n';
  if (valido) {
    t += !crit.length ? 'Válido, mas por um motivo estranho: as premissas nunca são todas verdadeiras ao mesmo tempo (são contraditórias entre si), então não há como a conclusão ser falsa. Esse argumento não prova nada de útil.'
      : 'Válido: não existe linha em que todas as premissas sejam verdadeiras e a conclusão falsa. ' + (crit.length === 1 ? 'Na única linha em que as premissas são todas verdadeiras' : 'Nas ' + crit.length + ' linhas em que as premissas são todas verdadeiras') + ', a conclusão também é.';
  } else {
    const c = contra[0];
    t += 'Inválido: com ' + vs.map(function (v) { return v + ' = ' + lgcVF(c[v]); }).join(', ') + ' as premissas são todas verdadeiras e a conclusão é falsa. Esse é o **contraexemplo**; basta um para derrubar o argumento.';
  }
  const forma = lgcReconhecer(prem, concl);
  if (forma) t += '\n\nForma reconhecida: **' + forma.nome + '** (' + (forma.ok ? 'forma válida' : forma.nota) + ').';
  t += '\n\nLembrete: validade é sobre a FORMA (se as premissas fossem verdadeiras, a conclusão teria de ser). Um argumento válido pode ter conclusão falsa se uma premissa for falsa; e um inválido pode ter conclusão verdadeira por acaso.';
  return t;
}

// ------------------------------------------------------------------ silogismo categórico ("Todo/Nenhum/Algum")

const LGC_EXC = { mais: 1, pais: 1, tres: 1, menos: 1, lapis: 1, onibus: 1, gas: 1, cras: 1, creas: 1, caps: 1, ubs: 1, bpc: 1, cadunico: 1 };
function lgcSing(w) {
  if (w.length <= 3 || LGC_EXC[w]) return w;
  if (/(oes|aes)$/.test(w)) return w.slice(0, -3) + 'ao';
  if (/(ais|eis|uis)$/.test(w) && w.length > 4) return w.slice(0, -2) + 'l';
  if (/ns$/.test(w)) return w.slice(0, -2) + 'm';
  if (/(res|zes)$/.test(w)) return w.slice(0, -2);
  if (/s$/.test(w) && !/(ss|is|us)$/.test(w)) return w.slice(0, -1);
  return w;
}
const lgcChaveTermo = function (s) { return lgcSA(s).replace(/^(?:um|uma|uns|umas|o|a|os|as)\s+/, '').split(/\s+/).map(lgcSing).join(' '); };
const lgcSemArt = function (s) { return String(s).replace(/^(?:um|uma|uns|umas|o|a|os|as)\s+/i, ''); };
const LGC_QA = '(?:todo|toda|todos|todas)(?:\\s+(?:os|as|o|a))?', LGC_QE = '(?:nenhum|nenhuma|nenhuns|nenhumas)(?:\\s+(?:dos|das|do|da))?', LGC_QI = '(?:algum|alguma|alguns|algumas)(?:\\s+(?:dos|das|do|da))?';
const LGC_CATS = [
  { q: 'E', re: new RegExp('^' + LGC_QA + '\\s+(.+?)\\s+nao\\s+(?:e|sao)\\s+(.+)$') },
  { q: 'A', re: new RegExp('^' + LGC_QA + '\\s+(.+?)\\s+(?:e|sao)\\s+(.+)$') },
  { q: 'E', re: new RegExp('^' + LGC_QE + '\\s+(.+?)\\s+(?:e|sao)\\s+(.+)$') },
  { q: 'O', re: new RegExp('^' + LGC_QI + '\\s+(.+?)\\s+nao\\s+(?:e|sao)\\s+(.+)$') },
  { q: 'I', re: new RegExp('^' + LGC_QI + '\\s+(.+?)\\s+(?:e|sao)\\s+(.+)$') }
];
function lgcCategorica(orig) {
  const o = lgcLimpaFim(orig).replace(/\s+/g, ' '), norm = lgcSA(o);
  for (let k = 0; k < LGC_CATS.length; k++) {
    const m = norm.match(LGC_CATS[k].re); if (!m) continue;
    const pn = o.slice(o.length - m[2].length);
    const ini = norm.indexOf(m[1]); const sNome = o.slice(ini, ini + m[1].length);
    return { q: LGC_CATS[k].q, s: lgcChaveTermo(m[1]), p: lgcChaveTermo(m[2]), sn: lgcSemArt(sNome), pn: lgcSemArt(pn), txt: o };
  }
  return null;
}
const LGC_MODOS = { AAA1: 'Barbara', EAE1: 'Celarent', AII1: 'Darii', EIO1: 'Ferio', EAE2: 'Cesare', AEE2: 'Camestres', EIO2: 'Festino', AOO2: 'Baroco', AII3: 'Datisi', IAI3: 'Disamis', OAO3: 'Bocardo', EIO3: 'Ferison', AEE4: 'Calemes', IAI4: 'Dimatis', EIO4: 'Fresison' };
const LGC_LETRA_TXT = { A: 'universal afirmativa', E: 'universal negativa', I: 'particular afirmativa', O: 'particular negativa' };
function lgcCatVerd(c, regioes, ti, nome) {
  const s = ti[c.s], p = ti[c.p];
  const tem = function (f) { return regioes.some(function (r) { return f(!!((r >> s) & 1), !!((r >> p) & 1)); }); };
  if (c.q === 'A') return !tem(function (a, b) { return a && !b; });
  if (c.q === 'E') return !tem(function (a, b) { return a && b; });
  if (c.q === 'I') return tem(function (a, b) { return a && b; });
  return tem(function (a, b) { return a && !b; });
}
function lgcSilogismoResp(cats) {
  const termos = [], nomes = {};
  cats.forEach(function (c) { [['s', 'sn'], ['p', 'pn']].forEach(function (par) { const k = c[par[0]]; if (termos.indexOf(k) < 0) { termos.push(k); nomes[k] = c[par[1]]; } }); });
  if (termos.length > 4) return 'Há ' + termos.length + ' grupos diferentes nas frases; eu analiso até 4. Confira se o mesmo grupo foi escrito igual nas frases (mesma palavra, singular ou plural).';
  const prem = cats.slice(0, -1), concl = cats[cats.length - 1], ti = {};
  termos.forEach(function (k, i) { ti[k] = i; });
  const nR = 1 << termos.length;
  let contra = null, contraImp = null;
  for (let mod = 0; mod < (1 << nR); mod++) {
    const reg = []; for (let r = 0; r < nR; r++) if ((mod >> r) & 1) reg.push(r);
    if (!prem.every(function (c) { return lgcCatVerd(c, reg, ti); }) || lgcCatVerd(concl, reg, ti)) continue;
    if (!contra || reg.length < contra.length) contra = reg;
    const todosTem = termos.every(function (k) { return reg.some(function (r) { return (r >> ti[k]) & 1; }); });
    if (todosTem && (!contraImp || reg.length < contraImp.length)) contraImp = reg;
  }
  const valido = !contra, soImport = !!contra && !contraImp;
  const desc = function (r) {
    return 'existe elemento' + ' que ' + termos.map(function (k) { return ((r >> ti[k]) & 1 ? 'pertence a' : 'não pertence a') + ' «' + nomes[k] + '»'; }).join(', ');
  };
  const frase = function (c) { return c.txt.replace(/^./, function (x) { return x.toUpperCase(); }); };
  let t = '### Silogismo: ' + (valido ? 'VÁLIDO' : soImport ? 'VÁLIDO só com pressuposto de existência' : 'INVÁLIDO') + '\n\n';
  t += prem.map(function (c, i) { return 'P' + (i + 1) + ': ' + frase(c) + '  (' + c.q + ')'; }).join('\n') + '\n∴ ' + frase(concl) + '  (' + concl.q + ')\n\n';
  let std = null;
  if (termos.length === 3 && prem.length === 2) {
    const S = concl.s, P = concl.p, M = termos.find(function (k) { return k !== S && k !== P; });
    const maior = prem.find(function (c) { return c.s === P || c.p === P; }), menor = prem.find(function (c) { return c.s === S || c.p === S; });
    if (M && maior && menor && maior !== menor && (maior.s === M || maior.p === M) && (menor.s === M || menor.p === M) && S !== P) {
      const fig = maior.s === M ? (menor.s === M ? 3 : 4) : (menor.s === M ? 1 : 2);
      const figura = maior.s === M ? (menor.p === M ? 1 : 3) : (menor.p === M ? 2 : 4);
      std = { S: S, P: P, M: M, maior: maior, menor: menor, figura: figura || fig };
      const modo = maior.q + menor.q + concl.q, nome = LGC_MODOS[modo + std.figura];
      t += 'Termo médio: **' + nomes[M] + '**. Modo **' + modo + '**, figura **' + std.figura + '**' + (nome ? ' = **' + nome + '**' : ' (não é um dos modos válidos clássicos)') + '.\n\n';
    }
  }
  if (valido) t += 'Válido: se as premissas forem verdadeiras, a conclusão tem de ser. Conferi todos os desenhos possíveis dos grupos (diagrama de Venn) e em nenhum as premissas valem sem a conclusão.';
  else if (soImport) t += 'Pela lógica moderna é inválido: a conclusão particular ("algum...") afirma que existe alguém, e as premissas universais ("todo...", "nenhum...") não garantem que o grupo tenha ao menos um elemento. Se aceitarmos que todos os grupos citados têm algum membro (visão de Aristóteles), passa a ser válido.\n\nContraexemplo (algum grupo vazio):\n' + (contra.length ? contra.map(function (r) { return '- ' + desc(r); }).join('\n') : '- todos os grupos ficam vazios (ninguém pertence a nenhum deles)');
  else t += 'Inválido: dá para desenhar os grupos de modo que as premissas sejam verdadeiras e a conclusão falsa.\n\nContraexemplo:\n' + contra.map(function (r) { return '- ' + desc(r); }).join('\n');
  if (!valido && std) {
    const dist = function (c, termo) { return (c.q === 'A' && c.s === termo) || c.q === 'E' || (c.q === 'O' && c.p === termo); };
    const quebras = [];
    if (!dist(std.maior, std.M) && !dist(std.menor, std.M)) quebras.push('o termo médio (' + nomes[std.M] + ') não é distribuído em nenhuma premissa (falácia do termo médio não distribuído)');
    if (dist(concl, std.P) && !dist(std.maior, std.P)) quebras.push('o termo «' + nomes[std.P] + '» é abrangido pela conclusão mas não pela premissa maior (maior ilícito)');
    if (dist(concl, std.S) && !dist(std.menor, std.S)) quebras.push('o termo «' + nomes[std.S] + '» é abrangido pela conclusão mas não pela premissa menor (menor ilícito)');
    const neg = function (c) { return c.q === 'E' || c.q === 'O'; }, part = function (c) { return c.q === 'I' || c.q === 'O'; };
    if (neg(std.maior) && neg(std.menor)) quebras.push('as duas premissas são negativas (de duas negativas nada se conclui)');
    if (part(std.maior) && part(std.menor)) quebras.push('as duas premissas são particulares (de duas particulares nada se conclui)');
    if ((neg(std.maior) || neg(std.menor)) !== neg(concl) && !(neg(std.maior) && neg(std.menor))) quebras.push('conclusão negativa só sai de premissa negativa, e premissa negativa exige conclusão negativa');
    if (quebras.length) t += '\n\nRegra(s) clássica(s) quebrada(s): ' + quebras.join('; ') + '.';
  }
  t += '\n\nNota: "Todo A é B" não diz que "todo B é A". Frases sobre uma pessoa só ("Sócrates é homem") este módulo não lê; escreva com "todo/nenhum/algum" e com "é/são".';
  return t;
}

// Negação de uma frase em português: "Todos os atendidos recebem o benefício" -> "Nem todos os atendidos recebem o benefício."
function lgcNegarFrase(orig) {
  const o = lgcLimpaFim(orig).replace(/\s+/g, ' '), norm = lgcSA(o);
  const m = norm.match(/^(todo|toda|todos|todas|nenhum|nenhuma|nenhuns|nenhumas|algum|alguma|alguns|algumas)\s+(.+)$/);
  if (!m) return null;
  const q = m[1], resto = o.slice(q.length + 1), fim = function (x) { return lgcCap(x.replace(/\.$/, '')) + '.'; };
  if (/^tod/.test(q)) return { neg: fim('Nem ' + lgcMin1(o)), regra: '"Todo A é B" é negada por "Nem todo A é B" (que quer dizer: existe pelo menos um A que não é B). Basta UM caso contrário.' };
  if (/^nenhum/.test(q)) return { neg: fim((/a$/.test(q) ? 'Alguma ' : q === 'nenhuns' ? 'Alguns ' : q === 'nenhumas' ? 'Algumas ' : 'Algum ') + resto), regra: '"Nenhum A é B" é negada por "Algum A é B" (existe pelo menos um A que é B).' };
  const plural = /s$/.test(q);
  if (/\snao\s/.test(' ' + norm + ' ')) {
    const sem = resto.replace(/\s[nN][ãa]o\s/, ' ');
    return { neg: fim((plural ? (/a/.test(q.slice(-2, -1)) ? 'Todas as ' : 'Todos os ') : (/a$/.test(q) ? 'Toda ' : 'Todo ')) + sem), regra: '"Algum A não é B" é negada por "Todo A é B".' };
  }
  if (!plural) return { neg: fim((/a$/.test(q) ? 'Nenhuma ' : 'Nenhum ') + resto), regra: '"Algum A é B" é negada por "Nenhum A é B".' };
  return { neg: fim('Não é verdade que ' + lgcMin1(o)), regra: '"Algum A é B" é negada por "Nenhum A é B" (nenhum, sem exceção).' };
}

// ------------------------------------------------------------------ puzzles (cavaleiros que dizem a verdade e patifes que mentem)

const LGC_NAO_NOME = { ele: 1, ela: 1, eles: 1, elas: 1, eu: 1, nos: 1, todos: 1, todas: 1, se: 1, ou: 1, nao: 1, um: 1, uma: 1, ninguem: 1, ambos: 1, quem: 1 };
function lgcPuzzle(orig) {
  const re = /(^|[\s.;:,!?])([A-ZÀ-Ý][A-Za-zÀ-ÿ]*)\s+(?:diz|afirma|declara|disse|afirmou|declarou)\s*[:,]?\s*(?:que\s+)?/g;
  const falas = []; let m;
  while ((m = re.exec(orig))) falas.push({ nome: m[2], ini: m.index + m[1].length, ate: re.lastIndex });
  const par = /[Oo] que (?:s[ãa]o|é) ([A-ZÀ-Ý][A-Za-zÀ-ÿ]*) e ([A-ZÀ-Ý][A-Za-zÀ-ÿ]*)\s*\?/.exec(orig);
  if (falas.length < (par ? 1 : 2)) return null;
  falas.forEach(function (f, i) {
    const fim = i + 1 < falas.length ? falas[i + 1].ini : orig.length;
    let txt = orig.slice(f.ate, fim); const p = txt.search(/[.?!;\n]/); if (p >= 0) txt = txt.slice(0, p);
    f.txt = lgcLimpaFim(txt).replace(/^["“]|["”]$/g, '');
  });
  const nomes = []; falas.forEach(function (f) { if (nomes.indexOf(f.nome) < 0) nomes.push(f.nome); });
  if (par) [par[1], par[2]].forEach(function (p) { if (nomes.indexOf(p) < 0) nomes.push(p); });
  if (nomes.length < 2 || nomes.length > 5) return null;
  const chaves = nomes.map(lgcSA);
  const idx = function (tok, falante) { tok = lgcSA(tok); if (tok === 'eu') return falante; const i = chaves.indexOf(tok); return i; };
  const MENTE = '(?:mente|minto|mentem|mentimos|e mentiros[oa]|sou mentiros[oa]|sao mentirosos|e patife|sou patife|sao patifes|nao diz a verdade|nao fala a verdade|nao falo a verdade|nao falamos a verdade|nao dizem a verdade|nao falam a verdade|esta mentindo|estao mentindo)';
  const VERD = '(?:diz a verdade|fala a verdade|falo a verdade|dizem a verdade|falam a verdade|falamos a verdade|e honest[oa]|sou honest[oa]|sao honestos|e cavaleiro|sou cavaleiro|sao cavaleiros|e sincer[oa]|sou sincer[oa]|nao mente|nao minto|nao mentem|nao mentimos|esta falando a verdade|estao falando a verdade)';
  const n = nomes.length;
  const preds = falas.map(function (f, i) {
    const falante = chaves.indexOf(lgcSA(f.nome)), s = lgcSA(f.txt).replace(/\s+/g, ' ').trim();
    const ref = function (t) { return idx(t, falante); };
    let mm;
    if ((mm = s.match(/^(?:pelo menos|ao menos) um (?:de nos|dos dois|de nos dois) (mente|e mentiroso|diz a verdade|fala a verdade|e honesto)$/))) { const l = /mente|mentiroso/.test(mm[1]); return function (a) { return a.some(function (x) { return x === !l; }); }; }
    if ((mm = s.match(/^(?:exatamente|somente|apenas) um (?:de nos|dos dois|de nos dois) (mente|e mentiroso|diz a verdade|fala a verdade|e honesto)$/))) { const l = /mente|mentiroso/.test(mm[1]); return function (a) { return a.filter(function (x) { return x === !l; }).length === 1; }; }
    if ((mm = s.match(/^(?:nos dois|ambos|todos nos|nos|os dois|todos) (?:somos|sao)? ?(mentimos|mentem|mentirosos|patifes|falamos a verdade|dizem a verdade|falam a verdade|honestos|cavaleiros|sinceros)$/))) { const l = /ment|patife/.test(mm[1]); return function (a) { return a.every(function (x) { return x === !l; }); }; }
    if ((mm = s.match(/^([a-z]+)((?: e [a-z]+)*) (.+)$/))) {
      const resto = mm[3], sujs = [mm[1]].concat(mm[2] ? mm[2].split(' e ').filter(Boolean) : []);
      const sujeitoEu = sujs.length === 1 && (mm[1] === 'eu');
      let l = null;
      if (new RegExp('^' + MENTE + '$').test(resto) || (sujeitoEu && new RegExp('^' + MENTE + '$').test(resto))) l = true;
      else if (new RegExp('^' + VERD + '$').test(resto)) l = false;
      if (l !== null) {
        const ids = sujs.map(ref); if (ids.some(function (x) { return x < 0; })) return null;
        return function (a) { return ids.every(function (x) { return a[x] === !l; }); };
      }
    }
    if ((mm = s.match(/^(?:eu )?(minto|menti)$/))) return function (a) { return a[falante] === false; };
    if ((mm = s.match(/^(?:eu )?(sou mentiroso|sou patife)$/))) return function (a) { return a[falante] === false; };
    return null;
  });
  if (preds.some(function (p) { return !p; })) return null;
  const falanteDe = falas.map(function (f) { return chaves.indexOf(lgcSA(f.nome)); });
  const sols = [];
  for (let mask = 0; mask < (1 << n); mask++) {
    const a = []; for (let i = 0; i < n; i++) a.push(!((mask >> i) & 1));
    if (preds.every(function (p, i) { return p(a) === a[falanteDe[i]]; })) sols.push(a);
  }
  let t = '### Quem diz a verdade e quem mente\n\nRegra do puzzle: quem fala a verdade (cavaleiro) só diz coisa verdadeira; quem mente (patife) só diz coisa falsa. Testei todas as ' + (1 << n) + ' combinações possíveis.\n\n**Falas lidas:**\n' + falas.map(function (f) { return '- ' + f.nome + ': ' + f.txt; }).join('\n') + '\n\n';
  if (!sols.length) t += '**Nenhuma combinação funciona**: as falas se contradizem, então o enunciado é impossível (ou alguma fala foi lida diferente do que você quis dizer).';
  else if (sols.length === 1) t += '**Única solução:** ' + nomes.map(function (nm, i) { return nm + ' ' + (sols[0][i] ? 'diz a verdade' : 'mente'); }).join('; ') + '.';
  else t += '**' + sols.length + ' soluções possíveis** (o enunciado não basta para decidir):\n' + sols.map(function (s, k) { return (k + 1) + '. ' + nomes.map(function (nm, i) { return nm + ' ' + (s[i] ? 'diz a verdade' : 'mente'); }).join('; '); }).join('\n');
  t += '\n\nMétodo: supor quem é quem e checar se cada fala é verdadeira exatamente quando o falante diz a verdade.';
  return t;
}

// ------------------------------------------------------------------ pedido

const LGC_ENFEITE = /^(?:[\s:;,\-–]*(?:por\s+favor|pode|poderia|consegue|monte|fa[çc]a|fazer|gere|gerar|calcule|mostre|d[êe]|diga\s+se|veja\s+se|verifique\s+se|confira\s+se|verifique|confira|analise|me|para|pra|de|da|do|das|dos|(?:a|esta|essa|esse|este|o)\s+(?:f[óo]rmula|express[ãa]o|proposi[çc][ãa]o|senten[çc]a|frase|seguinte)|f[óo]rmula|express[ãa]o|seguinte)(?![\p{L}]))+[\s:;,\-–]*/iu;
export const lgcTirarEnfeite = function (s) {
  let x = String(s || '').replace(/[?!]+\s*$/, ''), ant;
  do { ant = x; x = x.replace(LGC_ENFEITE, ''); x = x.replace(/^[\s:;,\-–]+/, ''); } while (x !== ant);
  return lgcLimpaFim(x);
};


// "A negação de "Nenhum psicólogo é cruel" é?": fica só o que está entre aspas; sem aspas, tira o "é/seria" solto no fim.
export const lgcDesaspar = function (s) {
  const x = String(s == null ? '' : s).trim();
  const m = /^["“'‘«]\s*(.+?)\s*["”'’»]/.exec(x);
  if (m) return lgcLimpaFim(m[1]);
  return lgcLimpaFim(x.replace(/\s+(?:[eé]|seria|ser[aá]|fica|ficaria)\s*$/i, ''));
};


// "Se todo A é B e algum B é C, então algum A é C?" -> { prem: [...], concl } (só quando as duas premissas começam com quantificador)
export const lgcSeEntao = function (orig) {
  const m = /^\s*(?:se|sabendo que|suponha que|admita que)\s+(.+?)\s+e\s+((?:todo|toda|todos|todas|nenhum|nenhuma|algum|alguma|alguns|algumas)\s.+?)\s*,?\s+ent[ãa]o\s+(.+?)\s*\??\s*$/i.exec(String(orig == null ? '' : orig));
  if (!m) return null;
  const p1 = lgcLimpaFim(m[1]), p2 = lgcLimpaFim(m[2]), c = lgcLimpaFim(m[3]);
  if (!/^(?:todo|toda|todos|todas|nenhum|nenhuma|algum|alguma|alguns|algumas)\s/i.test(p1) || !/^(?:todo|toda|todos|todas|nenhum|nenhuma|algum|alguma|alguns|algumas)\s/i.test(c)) return null;
  return { prem: [p1, p2], concl: c };
};

export function lgcAjudaTexto() {
  return 'Lógica no aparelho, sem IA e sem gastar cota. Exemplos:\n' +
    '- "tabela-verdade de (p → q) ∧ ¬q"\n- "p ∨ ¬p é tautologia?"\n- "p → q é equivalente a ¬p ∨ q?"\n' +
    '- "p → q, q ⊢ p" ou "Se chove, então a rua molha. A rua molhou. Logo, choveu. É válido?"\n' +
    '- "negação de p ∧ (q ∨ r)" ou "negue: Todos os atendidos recebem o benefício"\n- "contrapositiva de se chove então a rua molha"\n- "simplifique (p ∧ q) ∨ (p ∧ ¬q)"\n' +
    '- "Todo A é B. Todo B é C. Logo, todo A é C." (silogismo)\n- "Ana diz: Bia mente. Bia diz: Ana e eu falamos a verdade." (quem mente)\n' +
    '- "jarras de 5 e 3 litros, medir 4", "lobo, cabra e repolho", "Torre de Hanói com 4 discos", "12 moedas, uma falsa, balança", sudoku (81 números) e "andei 5 km ao norte e 3 a leste" (quebra-cabeças por busca)\n- "Ana: fui eu. Bia: foi a Ana. Apenas uma diz a verdade. Quem é a culpada?", lista de afirmações sobre a própria lista e "o filho do filho do meu avô é meu o quê?"\n' +
    '- raciocínio de concurso: "quantos anagramas tem ARARA?", "probabilidade de soma 7 em dois dados", "torneira enche em 6 h e outra em 3 h", "se ontem foi domingo, que dia é amanhã?", "resto de 2^100 por 7", "quantos quadrados num tabuleiro 8x8?"\n' +
    '- em linguagem corrente: "Se chove, a rua molha. A rua não molhou. Choveu?", "João é psicólogo. Todo psicólogo... Logo...", "todo cão é mamífero, todo mamífero é animal: o que se conclui?", "Se A > B e B > C, então A > C?", caixas com placas (só uma diz a verdade)\n' +
    '- clássicos: "SEND + MORE = MONEY" (criptoaritmética), "quadrado mágico 4x4", "8 rainhas no tabuleiro sem se atacarem", "quantas peças tem um dominó duplo-seis?"\n' +
    'Símbolos aceitos: ¬ ~ ! (não), ∧ & (e), ∨ | (ou), → -> (se...então), ↔ <-> (se e somente se), ⊕ (ou exclusivo).';
}

export function lgcResponder(texto) {
  const orig = String(texto == null ? '' : texto).trim();
  if (!orig || orig.length > 4000) return null;
  const norm = lgcSA(orig);
  const feito = function (t, analise) { return { texto: t, analise: analise, avisos: [LGC_AVISO] }; };
  const DICA = '\n\nEscreva com símbolos (p → q, ¬p, p ∧ q, p ∨ q, p ↔ q) ou com frases ligadas por "e", "ou", "não", "se... então". Veja os exemplos perguntando "o que você sabe de lógica?".';
  const erro = function (e) { return feito('Não consegui ler isso como lógica. ' + e.erro + DICA, 'logica-erro'); };
  const tem = function (re) { return re.test(norm); };

  if (tem(/\b(?:o que (?:voce )?sabe (?:de|sobre|fazer em) logica|ajuda (?:de|com|em) logica|logica proposicional\??$)/) && !/[¬∧∨→↔]/.test(orig)) return feito(lgcAjudaTexto(), 'logica-ajuda');

  // "Quantas linhas tem a tabela-verdade de 4 proposições?": 2^n (não é uma fórmula para montar)
  const ml = /(?:quant(?:as|os)\s+(?:linhas|valores(?:\s+l[oó]gicos)?|combina[cç][oõ]es|casos|possibilidades)[^?]{0,70}?(\d{1,3})\s+proposi[cç][oõ]es?|(\d{1,3})\s+proposi[cç][oõ]es?[^?]{0,70}?quant(?:as|os)\s+(?:linhas|combina[cç][oõ]es|casos|possibilidades))/i.exec(orig);
  if (ml && /tabela|verdade|linhas|valora/.test(norm)) {
    const k = Number(ml[1] || ml[2]);
    if (k >= 1 && k <= 60) return feito('### Linhas da tabela-verdade\n\nCada proposição pode ser V ou F, e as escolhas se multiplicam: 2 × 2 × … × 2 (' + k + ' vezes) = 2^' + k + ' = **' + (2n ** BigInt(k)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' linhas**' + (k > 1 ? ' (sem contar a linha do cabeçalho)' : '') + '.\n\nCom 1 proposição: 2 linhas; 2: 4; 3: 8; 4: 16; 5: 32.', 'logica-tabela-linhas');
  }

  // puzzle de verdade/mentira
  if (tem(/\b(?:mente|mentem|minto|mentirosos?|patifes?|cavaleiros?|diz a verdade|falam a verdade|fala a verdade)\b/) && /[A-ZÀ-Ý][A-Za-zà-ÿ]*\s+(?:diz|afirma|declara|disse)/.test(orig)) {
    const r = lgcTenta(function () { return lgcPuzzle(orig); });
    if (typeof r === 'string') return feito(r, 'logica-puzzle');
  }

  // silogismo categórico
  const quantif = tem(/(?<![a-z])(?:todo|toda|todos|todas|nenhum|nenhuma|algum|alguma|alguns|algumas)\s+[a-z]/);
  if (quantif && (LGC_MARCA.test(orig) || tem(/\bsilogismo\b/) || lgcSeEntao(orig))) {
    let sep = lgcSepararArgumento(orig), cats = null;
    if (!sep) sep = lgcSeEntao(orig);
    if (sep) cats = sep.prem.concat([sep.concl]).map(lgcCategorica);
    if ((!cats || cats.some(function (c) { return !c; })) && tem(/\bsilogismo\b/)) {
      const fr = orig.replace(/^.*?(?:silogismo)\s*[:\-]?/i, '').split(/\.(?:\s|$)|[;\n]/).map(lgcLimpaFim).filter(function (x) { return x && lgcCategorica(x); });
      if (fr.length >= 2) cats = fr.map(lgcCategorica);
    }
    if (cats && cats.length >= 2 && cats.every(Boolean)) {
      const r = lgcTenta(function () { return lgcSilogismoResp(cats); });
      if (typeof r === 'string') return feito(r, 'logica-silogismo');
    }
  }

  // negação
  const mn = norm.match(/\b(?:negacao|negue|negar|negando|contrario|oposto)\b/);
  if (mn && !tem(/\bcontrapositiv/)) {
    let resto = lgcTirarEnfeite(orig.slice(mn.index + mn[0].length).replace(/^\s*(?:de|da|do)\s+/i, ''));
    resto = lgcDesaspar(resto);
    if (resto && !/^(?:d?iss[oa]|d?ist[oa]|daquilo|del[ea]|(?:d?essa|d?esta) (?:frase|afirma[çc][ãa]o|proposi[çc][ãa]o))$/i.test(resto)) {
      const nf = /[¬∧∨→↔⊕]|->/.test(resto) ? null : lgcNegarFrase(resto);
      if (nf) return feito('### Negação de "' + lgcLimpaFim(resto) + '"\n\n**Negação:** ' + nf.neg + '\n\nRegra: ' + nf.regra + '\n\nErros comuns: negar "todos..." com "nenhum..." (isso é o CONTRÁRIO, não a negação: os dois podem ser falsos ao mesmo tempo) e negar "algum..." com "algum... não" (os dois podem ser verdadeiros juntos). Revise a concordância em português.', 'logica-negacao');
      const ctx = lgcNovoCtx(); lgcReservar(ctx, [resto]);
      const r = lgcTenta(function () { return lgcNegacaoResp(lgcLer(resto, ctx), ctx); });
      if (typeof r === 'string') return feito(r, 'logica-negacao');
      if (r && r.erro && lgcPareceFormula(resto)) return erro(r);
    }
  }

  // contrapositiva, recíproca, inversa
  const mc = norm.match(/\b(?:contrapositiv\w*|reciproc\w*|inversa)\b/);
  if (mc) {
    const resto = lgcDesaspar(lgcTirarEnfeite(orig.slice(mc.index + mc[0].length).replace(/^\s*(?:e\s+(?:a\s+)?(?:inversa|reciproca)|,\s*(?:a\s+)?(?:inversa|reciproca)|\s*e\s+inversa)?\s*(?:de|da|do)?\s*/i, '').replace(/^(?:e\s+)?(?:inversa|reciproca)\s+(?:de|da|do)\s+/i, '')));
    if (resto) {
      const ctx = lgcNovoCtx(); lgcReservar(ctx, [resto]);
      const r = lgcTenta(function () { return lgcContraResp(lgcLer(resto, ctx), ctx); });
      if (typeof r === 'string') return feito(r, 'logica-contrapositiva');
      if (r && r.erro && lgcPareceFormula(resto)) return erro(r);
    }
  }

  // argumento
  if ((!quantif || /[¬∧∨→↔⊕]|->/.test(orig)) && LGC_MARCA.test(orig)) {
    const sep = lgcSepararArgumento(orig);
    const sinal = sep && (/(?:⊢|⊨|∴)/.test(orig) || /\b(?:valido|invalido|valida|argumento|falacia|conclusao|premissas?)\b/.test(norm) || sep.prem.concat([sep.concl]).every(lgcPareceFormula));
    if (sep && sinal) {
      const r = lgcTenta(function () { return lgcArgumentoResp(sep); });
      if (typeof r === 'string') return feito(r, 'logica-argumento');
      if (r && r.erro && (/(?:⊢|⊨|∴)/.test(orig) || sep.prem.concat([sep.concl]).every(lgcPareceFormula))) return erro(r);
    }
  }

  // equivalência
  const me = /^(.+?)\s*(?:≡|(?<![\p{L}])(?:[ée]\s+equivalente\s+(?:a|à|ao)|equivale\s+(?:a|à|ao)|[ée]\s+logicamente\s+equivalente\s+(?:a|à|ao))(?![\p{L}]))\s*(.+)$/iu.exec(orig);
  const meSo = !me && /(?<![\p{L}])equival\w*(?![\p{L}])/iu.test(orig) ? /^(?:.*?(?:equival\w*|equivalentes)\s*[:?]?\s*)(.+?)\s+(?:e|com|vs\.?)\s+(.+)$/iu.exec(orig) : null;
  const mm = me || meSo;
  if (mm) {
    const a = lgcTirarEnfeite(mm[1]), b = lgcTirarEnfeite(mm[2].replace(/\s*(?:equivalentes?)?\s*\?*$/i, ''));
    if (a && b && (lgcPareceFormula(a) || lgcPareceFormula(b))) {
      const ctx = lgcNovoCtx(); lgcReservar(ctx, [a, b]);
      const r = lgcTenta(function () { return lgcEquivResp(lgcLer(a, ctx), lgcLer(b, ctx), ctx); });
      if (typeof r === 'string') return feito(r, 'logica-equivalencia');
      if (r && r.erro) return erro(r);
    }
  }

  // tautologia, contradição, contingência
  const mt = norm.match(/\b(?:tautologi\w*|contradica\w*|contingenc\w*|satisfativel|insatisfativel)\b/);
  if (mt) {
    const pos = mt.index;
    let antes = orig.slice(0, pos), ant2;
    do { ant2 = antes; antes = antes.replace(/(?:^|\s)(?:uma|um|seria|será|sera|e|é|eh|sempre)\s*$/i, ''); } while (antes !== ant2);
    let f = lgcTirarEnfeite(antes);
    if (!f) f = lgcTirarEnfeite(orig.slice(pos + mt[0].length));
    if (f) {
      const ctx = lgcNovoCtx(); lgcReservar(ctx, [f]);
      const r = lgcTenta(function () { return lgcTabelaResp(lgcLer(f, ctx), ctx, 'classe'); });
      if (typeof r === 'string') return feito(r, 'logica-classificar');
      if (r && r.erro && lgcPareceFormula(f)) return erro(r);
    }
  }

  // simplificação
  const ms = norm.match(/\b(?:simplif\w*|minimiz\w*|forma\s+normal|forma\s+canonica|fnc|fnd)\b/);
  if (ms) {
    const resto = lgcTirarEnfeite(orig.slice(ms.index + ms[0].length).replace(/^[\s:]*(?:conjuntiva|disjuntiva|canonica)?\s*(?:d[aeo]s?)?\s*/i, ''));
    if (resto) {
      const ctx = lgcNovoCtx(); lgcReservar(ctx, [resto]);
      const r = lgcTenta(function () { return lgcSimplificarResp(lgcLer(resto, ctx), ctx); });
      if (typeof r === 'string') return feito(r, 'logica-simplificar');
      if (r && r.erro && lgcPareceFormula(resto)) return erro(r);
    }
  }

  // tabela-verdade
  const mv = norm.match(/\btabelas?[\s-]*verdade\b/);
  if (mv) {
    const f = lgcTirarEnfeite(orig.slice(mv.index + mv[0].length));
    if (f) {
      const ctx = lgcNovoCtx(); lgcReservar(ctx, [f]);
      const r = lgcTenta(function () { return lgcTabelaResp(lgcLer(f, ctx), ctx, 'tabela'); });
      if (typeof r === 'string') return feito(r, 'logica-tabela');
      if (r && r.erro) return erro(r);
    }
  }
  return null;
}

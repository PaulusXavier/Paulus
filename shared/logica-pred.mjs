// Lógica de predicados no aparelho (v0.53.0): sem IA, sem rede, sem gastar cota. FONTE ÚNICA: navegador e testes.
//
//   lgpResponder(texto) -> { texto, analise, avisos } ou null (quando não é lógica com quantificadores)
//
// Lê ∀x, ∃x (ou "para todo x", "existe x"), predicados P(x), R(x,y), constantes (P(a)) e os conectivos ¬ ∧ ∨ → ↔.
// Faz: negação empurrada para dentro (conferida por modelos), validade/contingência de uma fórmula, validade de argumento e equivalência.
// Método: busca de modelos finitos (domínios de 1 a 4 elementos, dentro de um limite). Contramodelo achado PROVA a invalidade.
// Sem contramodelo, só é prova quando todos os predicados têm UM argumento (sem igualdade): então basta 2^k elementos (k predicados).
// Fora disso, "não achei" é só indício. Não há igualdade (=) nem funções. Nomes com prefixo "lgp".

import { LGC_AVISO, lgcSA, lgcLimpaFim, lgcTenta, lgcTirarEnfeite } from './logica.mjs';

const LGP_MAX_MODELOS = 300000;
const LGP_MAX_N = 4;

// ------------------------------------------------------------------ leitura

function lgpNormalizar(s) {
  return String(s)
    .replace(/(?<![\p{L}])para\s+todo(?:s)?\s+(?:o\s+|os\s+)?([a-z])(?![\p{L}])\s*[,:.]?/giu, '∀$1 ')
    .replace(/(?<![\p{L}])(?:para\s+algum|existe|existem|h[áa])\s+(?:um\s+|uma\s+|algum\s+)?([a-z])(?![\p{L}])(?:\s+tal\s+que)?\s*[,:.]?/giu, '∃$1 ')
    .replace(/(?<![\p{L}])forall\s+([a-z])\b\.?/gi, '∀$1 ').replace(/(?<![\p{L}])exists\s+([a-z])\b\.?/gi, '∃$1 ')
    .replace(/(?<![\p{L}])n[ãa]o\s+[ée]\s+verdade\s+que(?![\p{L}])/giu, ' ¬ ');
}
function lgpLexar(s) {
  const re = /[∀∃]\s*[a-z]|<->|<=>|->|=>|&&|\|\||[A-Z][A-Za-z0-9_]*|[a-z][a-z0-9_]*|[¬~!∧&∨|→↔⇒⇔(),]/gu;
  const out = []; let m;
  const SIM = { '¬': 'not', '~': 'not', '!': 'not', '∧': 'and', '&': 'and', '&&': 'and', '∨': 'or', '|': 'or', '||': 'or', '→': 'imp', '->': 'imp', '=>': 'imp', '⇒': 'imp', '↔': 'iff', '<->': 'iff', '<=>': 'iff', '⇔': 'iff', '(': 'lp', ')': 'rp', ',': 'vir' };
  const PAL = { e: 'and', ou: 'or', se: 'if', entao: 'then', nao: 'not' };
  while ((m = re.exec(s))) {
    const v = m[0];
    if (v[0] === '∀' || v[0] === '∃') { out.push({ k: 'q', q: v[0] === '∀' ? 'A' : 'E', v: v.replace(/[∀∃\s]/g, '') }); continue; }
    if (SIM[v]) { out.push({ k: SIM[v] }); continue; }
    const w = lgcSA(v);
    if (/^[a-z]/.test(v) && PAL[w]) { out.push({ k: PAL[w] }); continue; }
    out.push({ k: /^[A-Z]/.test(v) ? 'pred' : 'id', t: v });
  }
  return out;
}
function lgpParse(toks) {
  let i = 0; const lig = [];
  const peek = function () { return toks[i]; };
  const falta = function (x) { throw new Error('Não consegui ler a fórmula: ' + x); };
  function iff() { let a = imp(); while (peek() && peek().k === 'iff') { i++; a = { t: 'iff', a: a, b: imp() }; } return a; }
  function imp() { const a = orr(); if (peek() && peek().k === 'imp') { i++; return { t: 'imp', a: a, b: imp() }; } return a; }
  function orr() { let a = andd(); while (peek() && peek().k === 'or') { i++; a = { t: 'or', a: a, b: andd() }; } return a; }
  function andd() { let a = nao(); while (peek() && peek().k === 'and') { i++; a = { t: 'and', a: a, b: nao() }; } return a; }
  function nao() {
    const p = peek(); if (!p) falta('a fórmula termina antes da hora.');
    if (p.k === 'not') { i++; return { t: 'not', a: nao() }; }
    if (p.k === 'q') { i++; lig.push(p.v); const a = nao(); lig.pop(); return { t: 'q', q: p.q, v: p.v, a: a }; }
    if (p.k === 'if') { i++; const a = iff(); if (!peek() || peek().k !== 'then') falta('faltou o "então" depois do "se".'); i++; return { t: 'imp', a: a, b: iff() }; }
    if (p.k === 'lp') { i++; const a = iff(); if (!peek() || peek().k !== 'rp') falta('faltou fechar um parêntese.'); i++; return a; }
    if (p.k === 'pred') {
      i++; const args = [];
      if (peek() && peek().k === 'lp') {
        i++;
        for (;;) {
          const x = peek(); if (!x || x.k !== 'id') falta('esperava um nome (x, y, a...) dentro do parêntese de ' + p.t + '.');
          i++; args.push({ k: lig.indexOf(x.t) >= 0 ? 'v' : 'c', n: x.t });
          if (peek() && peek().k === 'vir') { i++; continue; }
          if (peek() && peek().k === 'rp') { i++; break; }
          falta('faltou fechar o parêntese de ' + p.t + '.');
        }
      }
      return { t: 'pred', n: p.t, args: args };
    }
    return falta('esperava um predicado como P(x).');
  }
  const r = iff();
  if (i < toks.length) falta('sobrou texto no fim da fórmula.');
  return r;
}
const lgpLer = function (s) { const t = lgpLexar(lgpNormalizar(s)); if (!t.length) throw new Error('Não encontrei a fórmula.'); return lgpParse(t); };

// ------------------------------------------------------------------ impressão e leitura em português

function lgpArg(a) { return a.n; }
function lgpStr(a) {
  switch (a.t) {
    case 'pred': return a.n + (a.args.length ? '(' + a.args.map(lgpArg).join(', ') + ')' : '');
    case 'not': return '¬' + (a.a.t === 'pred' || a.a.t === 'not' || a.a.t === 'q' ? lgpStr(a.a) : '(' + lgpStr(a.a) + ')');
    case 'q': return (a.q === 'A' ? '∀' : '∃') + a.v + ' ' + (a.a.t === 'pred' || a.a.t === 'not' || a.a.t === 'q' ? lgpStr(a.a) : '(' + lgpStr(a.a) + ')');
    default: {
      const S = { and: '∧', or: '∨', imp: '→', iff: '↔' };
      const f = function (c) { return c.t === 'pred' || c.t === 'not' || c.t === 'q' || (c.t === a.t && (a.t === 'and' || a.t === 'or')) ? lgpStr(c) : '(' + lgpStr(c) + ')'; };
      return f(a.a) + ' ' + S[a.t] + ' ' + f(a.b);
    }
  }
}
function lgpLeitura(a) {
  const f = function (c) { return c.t === 'pred' || (c.t === 'not' && c.a.t === 'pred') ? lgpLeitura(c) : '(' + lgpLeitura(c) + ')'; };
  switch (a.t) {
    case 'pred': return lgpStr(a);
    case 'not': return a.a.t === 'pred' ? 'não ' + lgpStr(a.a) : 'não é verdade que ' + f(a.a);
    case 'q': return (a.q === 'A' ? 'para todo ' + a.v + ', ' : 'existe ' + a.v + ' tal que ') + lgpLeitura(a.a);
    case 'and': return f(a.a) + ' e ' + f(a.b);
    case 'or': return f(a.a) + ' ou ' + f(a.b);
    case 'imp': return 'se ' + lgpLeitura(a.a) + ', então ' + lgpLeitura(a.b);
    default: return f(a.a) + ' se, e somente se, ' + f(a.b);
  }
}

// ------------------------------------------------------------------ modelos

function lgpAssinatura(asts) {
  const preds = {}, consts = {};
  (function ve(a) {
    if (a.t === 'pred') {
      if (preds[a.n] != null && preds[a.n] !== a.args.length) throw new Error('O predicado ' + a.n + ' aparece com números de argumentos diferentes.');
      preds[a.n] = a.args.length; a.args.forEach(function (x) { if (x.k === 'c') consts[x.n] = 1; });
    } else { ve(a.a); if (a.b) ve(a.b); }
  })(asts.length ? { t: 'and', a: asts[0], b: asts[asts.length - 1] } : null);
  asts.forEach(function (a) { (function ve(b) { if (b.t === 'pred') { preds[b.n] = b.args.length; b.args.forEach(function (x) { if (x.k === 'c') consts[x.n] = 1; }); } else { ve(b.a); if (b.b) ve(b.b); } })(a); });
  return { preds: preds, consts: Object.keys(consts).sort() };
}
function lgpAval(a, M, env) {
  switch (a.t) {
    case 'pred': return M.p[a.n].has(a.args.map(function (x) { return x.k === 'v' ? env[x.n] : M.c[x.n]; }).join(','));
    case 'not': return !lgpAval(a.a, M, env);
    case 'and': return lgpAval(a.a, M, env) && lgpAval(a.b, M, env);
    case 'or': return lgpAval(a.a, M, env) || lgpAval(a.b, M, env);
    case 'imp': return !lgpAval(a.a, M, env) || lgpAval(a.b, M, env);
    case 'iff': return lgpAval(a.a, M, env) === lgpAval(a.b, M, env);
    default: {
      for (let d = 0; d < M.n; d++) { const e2 = Object.assign({}, env); e2[a.v] = d; const r = lgpAval(a.a, M, e2); if (a.q === 'A' && !r) return false; if (a.q === 'E' && r) return true; }
      return a.q === 'A';
    }
  }
}
function lgpTuplas(n, ar) { let l = [[]]; for (let k = 0; k < ar; k++) { const nl = []; l.forEach(function (t) { for (let d = 0; d < n; d++) nl.push(t.concat([d])); }); l = nl; } return l.map(function (t) { return t.join(','); }); }
// Procura um modelo em que teste(M) seja verdadeiro. Devolve { achou: M|null, testados, ate, exato }.
function lgpProcurar(sig, teste) {
  const nomes = Object.keys(sig.preds).sort(), todosUn = nomes.every(function (p) { return sig.preds[p] === 1; });
  const limiteExato = todosUn ? Math.pow(2, nomes.length) : Infinity;
  let testados = 0, ate = 0;
  for (let n = 1; n <= LGP_MAX_N; n++) {
    let total = Math.pow(n, sig.consts.length);
    nomes.forEach(function (p) { total *= Math.pow(2, Math.pow(n, sig.preds[p])); });
    if (testados + total > LGP_MAX_MODELOS) break;
    const tup = nomes.map(function (p) { return lgpTuplas(n, sig.preds[p]); });
    const nb = tup.reduce(function (s, t) { return s + t.length; }, 0);
    const nc = Math.pow(n, sig.consts.length);
    for (let bits = 0; bits < Math.pow(2, nb); bits++) {
      const M = { n: n, p: {}, c: {} }; let off = 0;
      nomes.forEach(function (p, k) { const s = new Set(); tup[k].forEach(function (t, j) { if ((bits / Math.pow(2, off + j)) % 2 >= 1) s.add(t); }); M.p[p] = s; off += tup[k].length; });
      for (let ci = 0; ci < nc; ci++) {
        let x = ci; sig.consts.forEach(function (c) { M.c[c] = x % n; x = Math.floor(x / n); });
        testados++;
        if (teste(M)) return { achou: M, testados: testados, ate: n, exato: true };
      }
    }
    ate = n;
  }
  return { achou: null, testados: testados, ate: ate, exato: ate >= limiteExato };
}
function lgpMostrar(M, sig) {
  const un = function (i) { return String(i + 1); };
  let t = '- Domínio: {' + Array.from({ length: M.n }, function (_, i) { return un(i); }).join(', ') + '}\n';
  Object.keys(sig.preds).sort().forEach(function (p) {
    const l = Array.from(M.p[p]).sort().map(function (k) { const x = k.split(',').map(function (d) { return un(parseInt(d, 10)); }); return x.length > 1 ? '(' + x.join(', ') + ')' : x[0] || p; });
    t += '- ' + p + ' = {' + l.join(', ') + '}' + (l.length ? '' : ' (vazio)') + '\n';
  });
  sig.consts.forEach(function (c) { t += '- ' + c + ' = ' + un(M.c[c]) + '\n'; });
  return t.replace(/\n$/, '');
}
function lgpNota(r) {
  if (r.achou) return '';
  return r.exato ? '\n\nBusca exata: com predicados de um só argumento e sem igualdade, basta testar até 2^k elementos (k = número de predicados); todos foram testados (' + r.testados + ' modelos). Resultado de prova.'
    : '\n\nTestei domínios de 1 a ' + r.ate + ' elemento(s) (' + r.testados + ' modelos). Contramodelo achado prova invalidade; a falta dele é só INDÍCIO, porque na lógica de predicados completa não existe método que decida todos os casos.';
}

// ------------------------------------------------------------------ negação

function lgpNeg(a) {
  switch (a.t) {
    case 'not': return a.a;
    case 'q': return { t: 'q', q: a.q === 'A' ? 'E' : 'A', v: a.v, a: lgpNeg(a.a) };
    case 'and': return { t: 'or', a: lgpNeg(a.a), b: lgpNeg(a.b) };
    case 'or': return { t: 'and', a: lgpNeg(a.a), b: lgpNeg(a.b) };
    case 'imp': return { t: 'and', a: a.a, b: lgpNeg(a.b) };
    case 'iff': return { t: 'or', a: { t: 'and', a: a.a, b: lgpNeg(a.b) }, b: { t: 'and', a: lgpNeg(a.a), b: a.b } };
    default: return { t: 'not', a: a };
  }
}
const lgpErroTexto = 'Não consegui ler isso como lógica de predicados. Escreva assim: ∀x (P(x) → Q(x)), ∃x P(x), ∀x ∃y R(x, y), P(a); ou "para todo x, ...", "existe x tal que ...".';
const LGP_CUIDADO = '\n\nCuidado com a ordem dos quantificadores: ∀x ∃y R(x,y) ("todo x se relaciona com algum y") NÃO é o mesmo que ∃y ∀x R(x,y) ("existe um y com o qual todo x se relaciona"). Aqui o quantificador vale só para o que vem logo depois dele; use parênteses.';

function lgpNegacaoResp(f) {
  const neg = lgpNeg(f), sig = lgpAssinatura([f]);
  const r = lgpProcurar(sig, function (M) { return lgpAval({ t: 'not', a: f }, M, {}) !== lgpAval(neg, M, {}); });
  let t = '### Negação de ' + lgpStr(f) + '\n\n**Fórmula:** ' + lgpStr(f) + '\n**Leitura:** ' + lgpLeitura(f) + '\n\n**Negação:** ' + lgpStr(neg) + '\n**Leitura da negação:** ' + lgpLeitura(neg) + '\n\n';
  t += 'Regras: ¬∀x φ ≡ ∃x ¬φ ("nem todo": existe um que não); ¬∃x φ ≡ ∀x ¬φ ("não existe": todo não); De Morgan nos conectivos; ¬(p → q) ≡ p ∧ ¬q.\n\n';
  t += r.achou ? '**ATENÇÃO:** a conferência por modelos falhou; não use este resultado.' : 'Conferido: a negação acima tem sempre valor oposto ao da fórmula original em todos os modelos testados (' + r.testados + ').';
  return t + LGP_CUIDADO;
}
function lgpAnaliseResp(f) {
  const sig = lgpAssinatura([f]);
  const v = lgpProcurar(sig, function (M) { return lgpAval(f, M, {}); }), fa = lgpProcurar(sig, function (M) { return !lgpAval(f, M, {}); });
  let t = '### Análise de ' + lgpStr(f) + '\n\n**Leitura:** ' + lgpLeitura(f) + '\n\n';
  if (fa.achou && v.achou) t += '**Contingente:** verdadeira em alguns modelos e falsa em outros.\n\nModelo em que é FALSA:\n' + lgpMostrar(fa.achou, sig) + '\n\nModelo em que é VERDADEIRA:\n' + lgpMostrar(v.achou, sig);
  else if (fa.achou) t += '**Não é válida** e, até onde procurei, é insatisfazível (falsa em todos os modelos testados).\n\nExemplo (falsa):\n' + lgpMostrar(fa.achou, sig) + lgpNota(v);
  else if (v.achou) t += '**Válida** (verdadeira em todos os modelos testados).' + lgpNota(fa);
  else t += 'Não consegui classificar dentro do limite de modelos.';
  return t + LGP_CUIDADO;
}
function lgpArgumentoResp(prem, concl) {
  const sig = lgpAssinatura(prem.concat([concl]));
  const r = lgpProcurar(sig, function (M) { return prem.every(function (p) { return lgpAval(p, M, {}); }) && !lgpAval(concl, M, {}); });
  let t = '### Argumento com quantificadores: ' + (r.achou ? 'INVÁLIDO' : r.exato ? 'VÁLIDO' : 'sem contramodelo (provavelmente válido)') + '\n\n';
  prem.forEach(function (p, i) { t += 'P' + (i + 1) + ': ' + lgpStr(p) + '  — ' + lgpLeitura(p) + '\n'; });
  t += '∴ ' + lgpStr(concl) + '  — ' + lgpLeitura(concl) + '\n\n';
  t += r.achou ? 'Contramodelo: premissas todas verdadeiras e conclusão falsa.\n' + lgpMostrar(r.achou, sig) : lgpNota(r).replace(/^\n\n/, '');
  return t + LGP_CUIDADO;
}
function lgpEquivResp(a, b) {
  const sig = lgpAssinatura([a, b]);
  const r = lgpProcurar(sig, function (M) { return lgpAval(a, M, {}) !== lgpAval(b, M, {}); });
  let t = '### ' + lgpStr(a) + '  ≡  ' + lgpStr(b) + ' ?\n\n- Primeira: ' + lgpLeitura(a) + '\n- Segunda: ' + lgpLeitura(b) + '\n\n';
  t += r.achou ? '**NÃO são equivalentes.** Modelo em que diferem (a primeira é ' + (lgpAval(a, r.achou, {}) ? 'V' : 'F') + ' e a segunda é ' + (lgpAval(b, r.achou, {}) ? 'V' : 'F') + '):\n' + lgpMostrar(r.achou, sig) : '**São equivalentes** nos modelos testados.' + lgpNota(r);
  return t + LGP_CUIDADO;
}

// ------------------------------------------------------------------ roteador

const LGP_MARCA = /(?:⊢|⊨|∴)|(?<![\p{L}])(?:logo|portanto|conclus[ãa]o)(?![\p{L}])\s*[:,]?/iu;
export function lgpResponder(texto) {
  const bruto = String(texto == null ? '' : texto).trim();
  if (!bruto || bruto.length > 2000) return null;
  const orig = lgpNormalizar(bruto).replace(/\s+/g, ' ').trim();
  const temQ = /[∀∃]/.test(orig) || /(?<![\p{L}])(?:para\s+todo|para\s+algum|existe|existem|forall|exists)(?![\p{L}])/iu.test(orig);
  if (!temQ || !/[A-Z][A-Za-z0-9_]*\s*\(/.test(orig)) return null;
  const feito = function (t, a) { return { texto: t, analise: a, avisos: [LGC_AVISO] }; };
  const tenta = function (f) { const r = lgcTenta(f); return r && r.erro ? feito(lgpErroTexto + '\n\n' + r.erro, 'logica-predicados-erro') : feito(r, null); };
  const norm = lgcSA(orig);
  const limpa = function (s) { return lgcLimpaFim(lgcTirarEnfeite(s)); };
  const mn = norm.match(/\b(?:negacao|negue|negar|negando)\b/);
  if (mn) {
    const r = tenta(function () { return lgpNegacaoResp(lgpLer(limpa(orig.slice(mn.index + mn[0].length).replace(/^\s*(?:de|da|do)\s+/i, '')))); });
    if (typeof r.texto === 'string') { r.analise = r.analise || 'logica-predicados'; return r; }
    return r;
  }
  if (LGP_MARCA.test(orig)) {
    const partes = orig.split(LGP_MARCA);
    if (partes.length >= 2) {
      const r = tenta(function () {
        const prem = partes[0].split(/;|\n/).map(limpa).filter(Boolean).map(lgpLer), concl = lgpLer(limpa(partes.slice(1).join(' ')));
        return lgpArgumentoResp(prem, concl);
      });
      if (!r.analise) r.analise = 'logica-predicados-argumento';
      return r;
    }
  }
  const me = /^(.+?)\s*(?:≡|(?<![\p{L}])[ée]\s+equivalente\s+(?:a|à|ao)(?![\p{L}])|(?<![\p{L}])equivale\s+(?:a|à|ao)(?![\p{L}]))\s*(.+)$/iu.exec(orig);
  if (me) {
    const r = tenta(function () { return lgpEquivResp(lgpLer(limpa(me[1])), lgpLer(limpa(me[2].replace(/\?+\s*$/, '')))); });
    if (!r.analise) r.analise = 'logica-predicados-equivalencia';
    return r;
  }
  const r = tenta(function () { return lgpAnaliseResp(lgpLer(limpa(orig.replace(/(?:[ée]\s+)?(?:v[áa]lida|satisfaz[íi]vel|tautologia|contingente)\s*\??\s*$/i, '')))); });
  if (!r.analise) r.analise = 'logica-predicados-analise';
  return r;
}

// Cálculo SIMBÓLICO no aparelho, sem IA e sem rede: derivada, integral (indefinida e definida) e limite de funções com sen, cos, tg, ln, log, e^x, raiz, módulo...
// Complementa shared/matematica-local.mjs (que só faz polinômios). FONTE ÚNICA: navegador e testes. Nomes com prefixo "msb" (no navegador os módulos viram um arquivo só).
// Sem lookbehind e sem BigInt de propósito (Safari/iOS antigos).
//
//   resolverSimbolico(texto) -> { titulo, passos[], resposta, conferencia, aproximado } ou null
//
// Honestidade: toda resposta é conferida por conta numérica independente (derivada por diferença finita, primitiva derivada de volta, limite por
// extrapolação). Se a conferência falha, o programa não responde (devolve null) em vez de arriscar um resultado errado.

// ------------------------------------------------------------------ texto -> árvore

const MSB_FUNCS = { sen: 'sin', sin: 'sin', cos: 'cos', tg: 'tan', tan: 'tan', sec: 'sec', cossec: 'csc', csc: 'csc', cotg: 'cot', cot: 'cot', arcsen: 'asin', asin: 'asin', arccos: 'acos', acos: 'acos', arctg: 'atan', arctan: 'atan', atan: 'atan', ln: 'ln', log: 'log10', exp: 'exp', sqrt: 'sqrt', raiz: 'sqrt', abs: 'abs' };
const MSB_NOMES = Object.keys(MSB_FUNCS).sort(function (a, b) { return b.length - a.length; });
const MSB_SUPS = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };

export function msbNorm(t) {
  return String(t == null ? '' : t).slice(0, 2000).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, function (s) { return '^' + s.split('').map(function (c) { return MSB_SUPS[c]; }).join(''); })
    .replace(/[−–—]/g, '-').replace(/[×·∙]/g, '*').replace(/÷/g, '/').replace(/π/g, 'pi').replace(/√/g, 'sqrt').replace(/∞/g, 'inf')
    .replace(/→/g, '->').replace(/⁺/g, '+').replace(/\*\*/g, '^').replace(/∫/g, ' integral de ').replace(/\s+/g, ' ').trim();
}

function msbTokens(s) {
  const out = [];
  let i = 0, sp = false;
  while (i < s.length) {
    const c = s.charAt(i);
    if (c === ' ') { sp = true; i++; continue; }
    let m;
    const resto = s.slice(i);
    if ((m = /^\d+(?:[.,]\d+)?/.exec(resto))) { out.push({ k: 'n', v: parseFloat(m[0].replace(',', '.')), sp: sp }); i += m[0].length; }
    else if ((m = /^log_?(\d+)(?![a-z0-9])/.exec(resto))) { out.push({ k: 'f', n: 'logb', b: parseFloat(m[1]), sp: sp }); i += m[0].length; }
    else if ((m = /^[a-z]+/.exec(resto))) {
      let w = m[0];
      while (w.length) {
        let achou = null;
        if (w === 'pi' || w === 'e' || (w.length === 1)) achou = w;
        else if (w.indexOf('pi') === 0) achou = 'pi';
        else for (let q = 0; q < MSB_NOMES.length; q++) { if (w.indexOf(MSB_NOMES[q]) === 0) { achou = MSB_NOMES[q]; break; } }
        if (!achou) achou = w.charAt(0);
        if (MSB_FUNCS[achou]) out.push({ k: 'f', n: MSB_FUNCS[achou], sp: sp });
        else if (achou === 'pi' || achou === 'e') out.push({ k: 'c', n: achou, sp: sp });
        else out.push({ k: 'v', n: achou, sp: sp });
        w = w.slice(achou.length); sp = false;
      }
      i += m[0].length;
    }
    else if ('+-*/^(),|'.indexOf(c) >= 0) { out.push({ k: 'o', v: c, sp: sp }); i++; }
    else throw new Error('simbolo');
    sp = false;
  }
  return out;
}

function msbN(v) { return { t: 'n', v: v }; }
function msbOp(t, a, b) { return { t: t, a: a, b: b }; }

export function msbLer(str) {
  const tk = msbTokens(str);
  let p = 0;
  const falha = function () { throw new Error('sintaxe'); };
  const pk = function () { return tk[p]; };
  const ehOp = function (v) { return pk() && pk().k === 'o' && pk().v === v; };
  const comecaAtomo = function (x) { return x && (x.k === 'n' || x.k === 'v' || x.k === 'c' || x.k === 'f' || (x.k === 'o' && x.v === '(')); };
  function expr() {
    let v = termo();
    for (;;) {
      if (ehOp('+')) { p++; v = msbOp('+', v, termo()); }
      else if (ehOp('-')) { p++; v = msbOp('-', v, termo()); }
      else return v;
    }
  }
  function termo() {
    let v = unario();
    for (;;) {
      if (ehOp('*')) { p++; v = msbOp('*', v, unario()); }
      else if (ehOp('/')) { p++; v = msbOp('/', v, unario()); }
      else if (comecaAtomo(pk()) && !(pk().k === 'n' && tk[p - 1] && tk[p - 1].k === 'n')) v = msbOp('*', v, potencia());
      else return v;
    }
  }
  function unario() {
    if (ehOp('-')) { p++; return { t: 'neg', a: unario() }; }
    if (ehOp('+')) { p++; return unario(); }
    return potencia();
  }
  function potencia() {
    const base = atomo();
    if (ehOp('^')) { p++; return msbOp('^', base, unario()); }
    return base;
  }
  function atomo() {
    const x = pk();
    if (!x) falha();
    if (x.k === 'n') { p++; return msbN(x.v); }
    if (x.k === 'v') { p++; return { t: 'v', n: x.n }; }
    if (x.k === 'c') { p++; return { t: 'c', n: x.n }; }
    if (x.k === 'o' && x.v === '(') { p++; const e = expr(); if (!ehOp(')')) falha(); p++; return e; }
    if (x.k === 'o' && x.v === '|') { p++; const e = expr(); if (!ehOp('|')) falha(); p++; return { t: 'f', n: 'abs', a: e }; }
    if (x.k === 'f') {
      p++;
      let expo = null;
      if (ehOp('^') && tk[p + 1] && tk[p + 1].k === 'n') { p++; expo = msbN(pk().v); p++; }   // sen^2(x)
      let arg;
      if (ehOp('(')) { p++; arg = expr(); if (!ehOp(')')) falha(); p++; }
      else {
        arg = potencia();
        while (pk() && !pk().sp && comecaAtomo(pk()) && pk().k !== 'f') arg = msbOp('*', arg, potencia());
      }
      const no = { t: 'f', n: x.n, a: arg };
      if (x.b) no.b = x.b;
      return expo ? msbOp('^', no, expo) : no;
    }
    return falha();
  }
  const r = expr();
  if (p < tk.length) falha();
  return r;
}

// ------------------------------------------------------------------ avaliar, variáveis, imprimir

export function msbAval(n, env) {
  switch (n.t) {
    case 'n': return n.v;
    case 'v': { const q = env[n.n]; if (q === undefined) throw new Error('livre'); return q; }
    case 'c': return n.n === 'pi' ? Math.PI : Math.E;
    case '+': return msbAval(n.a, env) + msbAval(n.b, env);
    case '-': return msbAval(n.a, env) - msbAval(n.b, env);
    case '*': return msbAval(n.a, env) * msbAval(n.b, env);
    case '/': return msbAval(n.a, env) / msbAval(n.b, env);
    case '^': {
      const a = msbAval(n.a, env), b = msbAval(n.b, env);
      if (a < 0 && Math.abs(b - Math.round(b)) > 1e-12) {   // raiz ímpar de número negativo: x^(1/3)
        for (let k = 3; k <= 9; k += 2) if (Math.abs(b * k - Math.round(b * k)) < 1e-12 && Math.round(b * k) % 2 !== 0) return Math.pow(-a, b) * -1 * (Math.round(b * k) % 2 !== 0 ? -1 : 1) * -1;
        return NaN;
      }
      return Math.pow(a, b);
    }
    case 'neg': return -msbAval(n.a, env);
    case 'f': {
      const u = msbAval(n.a, env);
      switch (n.n) {
        case 'sin': return Math.sin(u);
        case 'cos': return Math.cos(u);
        case 'tan': return Math.tan(u);
        case 'sec': return 1 / Math.cos(u);
        case 'csc': return 1 / Math.sin(u);
        case 'cot': return 1 / Math.tan(u);
        case 'asin': return Math.asin(u);
        case 'acos': return Math.acos(u);
        case 'atan': return Math.atan(u);
        case 'ln': return Math.log(u);
        case 'log10': return Math.log(u) / Math.LN10;
        case 'logb': return Math.log(u) / Math.log(n.b);
        case 'exp': return Math.exp(u);
        case 'sqrt': return Math.sqrt(u);
        case 'abs': return Math.abs(u);
      }
    }
  }
  throw new Error('no');
}

export function msbVars(n, acc) {
  acc = acc || [];
  if (n.t === 'v') { if (acc.indexOf(n.n) < 0) acc.push(n.n); }
  else { if (n.a) msbVars(n.a, acc); if (n.b && typeof n.b === 'object') msbVars(n.b, acc); }
  return acc;
}
export function msbTem(n, v) { return msbVars(n).indexOf(v) >= 0; }

function msbSub(x) { return String(x).split('').map(function (c) { return '₀₁₂₃₄₅₆₇₈₉'.charAt(+c); }).join(''); }
export function msbFmt(v) {
  let s = String(+v.toPrecision(10));
  if (s.indexOf('e') >= 0) s = v.toExponential(6);
  return s.replace('.', ',');
}
const MSB_NOME_F = { sin: 'sen', cos: 'cos', tan: 'tg', sec: 'sec', csc: 'cossec', cot: 'cotg', asin: 'arcsen', acos: 'arccos', atan: 'arctg', ln: 'ln', log10: 'log' };

// precedência: + − = 1; * / = 2; ^ = 3; átomo = 4 (número negativo vale 2: leva parênteses como base de potência)
export function msbTxt(n, min) {
  min = min || 0;
  let s, pr = 4;
  switch (n.t) {
    case 'n': if (n.v < 0) { s = '−' + msbFmt(-n.v); pr = 2; } else s = msbFmt(n.v); break;
    case 'v': s = n.n; break;
    case 'c': s = n.n === 'pi' ? 'π' : 'e'; break;
    case '+': pr = 1; s = n.b.t === 'neg' ? msbTxt(n.a, 1) + ' − ' + msbTxt(n.b.a, 2) : (n.b.t === 'n' && n.b.v < 0 ? msbTxt(n.a, 1) + ' − ' + msbFmt(-n.b.v) : msbTxt(n.a, 1) + ' + ' + msbTxt(n.b, 2)); break;
    case '-': pr = 1; s = n.b.t === 'neg' ? msbTxt(n.a, 1) + ' + ' + msbTxt(n.b.a, 2) : msbTxt(n.a, 1) + ' − ' + msbTxt(n.b, 2); break;
    case '*': {
      pr = 2;
      const A = msbTxt(n.a, 2), B = msbTxt(n.b, 2);
      s = (n.a.t === 'n' && n.a.v >= 0 && n.b.t !== 'n' && /^(?:[a-zπ](?![a-zπ])|\()/.test(B)) ? A + B : A + '·' + B;
      break;
    }
    case '/': pr = 2; s = msbTxt(n.a, 2) + '/' + msbTxt(n.b, 3); break;
    case '^': pr = 3;
      if (n.a.t === 'c' && n.a.n === 'e') s = 'e^' + msbTxt(n.b, 4);
      else if (n.b.t === 'n' && n.b.v >= 2 && n.b.v <= 9 && n.b.v === Math.round(n.b.v)) s = msbTxt(n.a, 4) + '⁰¹²³⁴⁵⁶⁷⁸⁹'.charAt(n.b.v);
      else s = msbTxt(n.a, 4) + '^' + msbTxt(n.b, 4);
      break;
    case 'neg': pr = 2; s = '−' + msbTxt(n.a, 2); break;
    case 'f':
      if (n.n === 'exp') { s = 'e^' + msbTxt(n.a, 4); pr = 3; }
      else if (n.n === 'sqrt') s = '√' + (n.a.t === 'v' || (n.a.t === 'n' && n.a.v >= 0) ? msbTxt(n.a, 4) : '(' + msbTxt(n.a, 0) + ')');
      else if (n.n === 'abs') s = '|' + msbTxt(n.a, 0) + '|';
      else if (n.n === 'logb') s = 'log' + msbSub(n.b) + '(' + msbTxt(n.a, 0) + ')';
      else s = MSB_NOME_F[n.n] + '(' + msbTxt(n.a, 0) + ')';
      break;
  }
  return pr < min ? '(' + s + ')' : s;
}

// ------------------------------------------------------------------ simplificar e derivar

const msbEhNum = function (n, v) { return n.t === 'n' && (v === undefined || n.v === v); };

export function msbSimp(n) {
  if (n.t === 'n' || n.t === 'v' || n.t === 'c') return n;
  const a = n.a ? msbSimp(n.a) : null, b = n.b && typeof n.b === 'object' ? msbSimp(n.b) : null;
  switch (n.t) {
    case 'neg': if (a.t === 'n') return msbN(-a.v); if (a.t === 'neg') return a.a; return { t: 'neg', a: a };
    case '+':
      if (msbEhNum(a, 0)) return b; if (msbEhNum(b, 0)) return a;
      if (a.t === 'n' && b.t === 'n') return msbN(a.v + b.v);
      if (b.t === 'neg') return msbSimp(msbOp('-', a, b.a));
      return msbOp('+', a, b);
    case '-':
      if (msbEhNum(b, 0)) return a; if (msbEhNum(a, 0)) return msbSimp({ t: 'neg', a: b });
      if (a.t === 'n' && b.t === 'n') return msbN(a.v - b.v);
      if (b.t === 'neg') return msbSimp(msbOp('+', a, b.a));
      if (b.t === 'n' && b.v < 0) return msbOp('+', a, msbN(-b.v));
      return msbOp('-', a, b);
    case '*': {
      if (msbEhNum(a, 0) || msbEhNum(b, 0)) return msbN(0);
      if (msbEhNum(a, 1)) return b; if (msbEhNum(b, 1)) return a;
      if (a.t === 'n' && b.t === 'n') return msbN(a.v * b.v);
      if (a.t === 'neg') return msbSimp({ t: 'neg', a: msbOp('*', a.a, b) });
      if (b.t === 'neg') return msbSimp({ t: 'neg', a: msbOp('*', a, b.a) });
      if (a.t === 'n' && b.t === '*' && b.a.t === 'n') return msbOp('*', msbN(a.v * b.a.v), b.b);
      if (a.t === '/' && !(a.a.t === 'n' && a.b.t === 'n')) return msbSimp(msbOp('/', msbOp('*', a.a, b), a.b));
      if (b.t === '/' && !(b.a.t === 'n' && b.b.t === 'n')) return msbSimp(msbOp('/', msbOp('*', a, b.a), b.b));
      if (b.t === '*' && b.a.t === 'n' && a.t !== 'n') return msbSimp(msbOp('*', b.a, msbOp('*', a, b.b)));
      if (b.t === 'n' && a.t !== 'n') return msbSimp(msbOp('*', b, a));
      if (a.t === '/' && msbEhNum(a.a, 1) && msbEhNum(b, 1) === false && b.t === 'n') return msbOp('/', b, a.b);
      return msbOp('*', a, b);
    }
    case '/':
      if (msbEhNum(a, 0)) return msbN(0);
      if (msbEhNum(b, 1)) return a;
      if (msbTxt(a) === msbTxt(b)) return msbN(1);
      if (a.t === 'n' && b.t === 'n' && b.v !== 0 && Math.abs(a.v / b.v - Math.round(a.v / b.v)) < 1e-12) return msbN(a.v / b.v);
      if (a.t === 'neg') return msbSimp({ t: 'neg', a: msbOp('/', a.a, b) });
      if (b.t === 'neg') return msbSimp({ t: 'neg', a: msbOp('/', a, b.a) });
      return msbOp('/', a, b);
    case '^':
      if (msbEhNum(b, 0)) return msbN(1); if (msbEhNum(b, 1)) return a; if (msbEhNum(a, 1)) return msbN(1);
      if (a.t === 'n' && b.t === 'n' && a.v >= 0) { const r = Math.pow(a.v, b.v); if (isFinite(r) && Math.abs(r - Math.round(r)) < 1e-12) return msbN(Math.round(r)); }
      return msbOp('^', a, b);
    case 'f': {
      const r = { t: 'f', n: n.n, a: a };
      if (n.b) r.b = n.b;
      if (a.t === 'n') {
        if (a.v === 0 && (n.n === 'sin' || n.n === 'tan' || n.n === 'asin' || n.n === 'atan')) return msbN(0);
        if (a.v === 0 && (n.n === 'cos' || n.n === 'exp')) return msbN(1);
        if (a.v === 1 && (n.n === 'ln' || n.n === 'log10' || n.n === 'logb')) return msbN(0);
      }
      return r;
    }
  }
  return n;
}

const msbUm = msbN(1);
function msbPot(a, k) { return msbOp('^', a, msbN(k)); }
function msbF(nome, a, b) { const r = { t: 'f', n: nome, a: a }; if (b) r.b = b; return r; }
const msbE = { t: 'c', n: 'e' };

function msbDeriv(n, v) {
  const d = function (q) { return msbDeriv(q, v); };
  if (!msbTem(n, v)) return msbN(0);
  switch (n.t) {
    case 'v': return msbUm;
    case 'neg': return { t: 'neg', a: d(n.a) };
    case '+': return msbOp('+', d(n.a), d(n.b));
    case '-': return msbOp('-', d(n.a), d(n.b));
    case '*': return msbOp('+', msbOp('*', d(n.a), n.b), msbOp('*', n.a, d(n.b)));
    case '/': return msbOp('/', msbOp('-', msbOp('*', d(n.a), n.b), msbOp('*', n.a, d(n.b))), msbPot(n.b, 2));
    case '^': {
      if (!msbTem(n.b, v)) return msbOp('*', msbOp('*', n.b, msbOp('^', n.a, msbOp('-', n.b, msbUm))), d(n.a));
      if (!msbTem(n.a, v)) return msbOp('*', msbOp('*', n, n.a.t === 'c' && n.a.n === 'e' ? msbUm : msbF('ln', n.a)), d(n.b));
      return msbOp('*', n, msbOp('+', msbOp('*', d(n.b), msbF('ln', n.a)), msbOp('/', msbOp('*', n.b, d(n.a)), n.a)));
    }
    case 'f': {
      const u = n.a, du = d(u);
      let r;
      switch (n.n) {
        case 'sin': r = msbF('cos', u); break;
        case 'cos': r = { t: 'neg', a: msbF('sin', u) }; break;
        case 'tan': r = msbOp('/', msbUm, msbPot(msbF('cos', u), 2)); break;
        case 'sec': r = msbOp('*', msbF('sec', u), msbF('tan', u)); break;
        case 'csc': r = { t: 'neg', a: msbOp('*', msbF('csc', u), msbF('cot', u)) }; break;
        case 'cot': r = { t: 'neg', a: msbOp('/', msbUm, msbPot(msbF('sin', u), 2)) }; break;
        case 'asin': r = msbOp('/', msbUm, msbF('sqrt', msbOp('-', msbUm, msbPot(u, 2)))); break;
        case 'acos': r = { t: 'neg', a: msbOp('/', msbUm, msbF('sqrt', msbOp('-', msbUm, msbPot(u, 2)))) }; break;
        case 'atan': r = msbOp('/', msbUm, msbOp('+', msbUm, msbPot(u, 2))); break;
        case 'ln': r = msbOp('/', msbUm, u); break;
        case 'log10': r = msbOp('/', msbUm, msbOp('*', u, msbF('ln', msbN(10)))); break;
        case 'logb': r = msbOp('/', msbUm, msbOp('*', u, msbF('ln', msbN(n.b)))); break;
        case 'exp': r = n; break;
        case 'sqrt': r = msbOp('/', msbUm, msbOp('*', msbN(2), n)); break;
        case 'abs': r = msbOp('/', u, n); break;
        default: throw new Error('deriv');
      }
      return msbOp('*', r, du);
    }
  }
  throw new Error('deriv');
}

// ------------------------------------------------------------------ reconhecer números exatos

export function msbRacional(x, maxDen) {
  for (let q = 1; q <= maxDen; q++) {
    const p = x * q;
    if (Math.abs(p - Math.round(p)) < 1e-9 * Math.max(1, Math.abs(p))) return { p: Math.round(p), q: q };
  }
  return null;
}
function msbFrTxt(p, q) { const s = Math.abs(p) + (q === 1 ? '' : '/' + q); return p < 0 ? '−' + s : s; }
function msbRadTxt(m) {   // √m simplificado: k√r
  let k = 1, r = m;
  for (let f = Math.floor(Math.sqrt(m)); f > 1; f--) if (m % (f * f) === 0) { k = f; r = m / (f * f); break; }
  return (k === 1 ? '' : k) + (r === 1 ? '' : '√' + r) || '1';
}

// Texto exato do número, ou null quando não reconhece (aí o chamador usa o decimal).
export function msbExato(x) {
  if (!isFinite(x)) return null;
  if (Math.abs(x) < 1e-12) return '0';
  let r = msbRacional(x, 200);
  if (r) return msbFrTxt(r.p, r.q);
  r = msbRacional(x / Math.PI, 24);
  if (r) { const s = Math.abs(r.p) === 1 ? 'π' : Math.abs(r.p) + 'π'; return (r.p < 0 ? '−' : '') + (r.q === 1 ? s : s + '/' + r.q); }
  r = msbRacional(x * x, 400);
  if (r && r.p > 0 && r.q === 1) return (x < 0 ? '−' : '') + msbRadTxt(r.p);
  if (r && r.p > 0 && r.q > 1 && r.q <= 25) {
    const num = r.p * r.q, rd = msbRadTxt(num);
    return (x < 0 ? '−' : '') + rd + '/' + r.q;
  }
  const ex = Math.exp(x);
  r = msbRacional(ex, 50);
  if (r && ex > 0 && r.p > 1 && r.p <= 1000 && !(r.q === 1 && Math.abs(Math.log(r.p) - x) > 1e-9)) return 'ln ' + (r.q === 1 ? r.p : '(' + r.p + '/' + r.q + ')');
  if (r && ex > 0 && r.p >= 1 && r.q > 1 && r.q <= 50 && r.p <= 1000) return 'ln (' + r.p + '/' + r.q + ')';
  for (let k = 1; k <= 2; k++) {
    const ek = Math.exp(k), nome = k === 1 ? 'e' : 'e²';
    for (let b = -6; b <= 6; b++) {
      if (!b) continue;
      const a = x - b * ek;
      if (Math.abs(a - Math.round(a)) < 1e-9 && Math.abs(a) <= 12) {
        const A = Math.round(a);
        const termo = (Math.abs(b) === 1 ? '' : Math.abs(b)) + nome;
        return (b < 0 ? '−' : '') + termo + (A === 0 ? '' : (A < 0 ? ' − ' + (-A) : ' + ' + A)) ;
      }
    }
  }
  return null;
}
export function msbValorTxt(x) {
  const e = msbExato(x);
  if (e) return { txt: e, exato: true };
  return { txt: '≈ ' + msbFmt(x), exato: false };
}

// ------------------------------------------------------------------ integral

function msbConst(n, v) { return !msbTem(n, v); }

// polinômio em v? (só números, v, + − * neg, potência inteira não negativa, divisão por constante)
function msbEhPoli(n, v) {
  switch (n.t) {
    case 'n': return true;
    case 'v': return n.n === v;
    case 'neg': return msbEhPoli(n.a, v);
    case '+': case '-': case '*': return msbEhPoli(n.a, v) && msbEhPoli(n.b, v);
    case '/': return msbEhPoli(n.a, v) && msbConst(n.b, v);
    case '^': return n.b.t === 'n' && n.b.v >= 0 && Math.abs(n.b.v - Math.round(n.b.v)) < 1e-12 && msbEhPoli(n.a, v);
  }
  return false;
}

// coeficientes numéricos do polinômio (índice = grau), por interpolação exata em inteiros pequenos
function msbCoefs(n, v, grauMax) {
  const gr = grauMax || 6;
  const pts = [], ys = [];
  for (let i = 0; i <= gr; i++) { pts.push(i); ys.push(msbAval(n, objDe(v, i))); }
  // diferenças divididas -> Newton -> potências
  const dd = ys.slice();
  for (let j = 1; j <= gr; j++) for (let i = gr; i >= j; i--) dd[i] = (dd[i] - dd[i - 1]) / (pts[i] - pts[i - j]);
  let poly = [dd[gr]];
  for (let i = gr - 1; i >= 0; i--) {
    const novo = new Array(poly.length + 1).fill(0);
    for (let k = 0; k < poly.length; k++) { novo[k + 1] += poly[k]; novo[k] -= poly[k] * pts[i]; }
    novo[0] += dd[i];
    poly = novo;
  }
  while (poly.length > 1 && Math.abs(poly[poly.length - 1]) < 1e-9) poly.pop();
  return poly.map(function (c) { return Math.abs(c) < 1e-9 ? 0 : c; });
}
export function objDe(v, x) { const o = {}; o[v] = x; return o; }

export function msbLinear(u, v) {   // u = a·v + b ?
  if (!msbTem(u, v)) return null;
  let d;
  try { d = msbSimp(msbDeriv(u, v)); } catch (e) { return null; }
  if (d.t !== 'n' || d.v === 0) return null;
  const vars = msbVars(u);
  if (vars.length !== 1) return null;
  try {
    const f0 = msbAval(u, objDe(v, 0)), f1 = msbAval(u, objDe(v, 1)), f2 = msbAval(u, objDe(v, 2.5));
    if (Math.abs((f1 - f0) * 2.5 - (f2 - f0)) > 1e-9) return null;
  } catch (e) { return null; }
  return d.v;
}

function msbNumNode(x) {
  if (Math.abs(x - Math.round(x)) < 1e-12) return msbN(Math.round(x));
  const r = msbRacional(Math.abs(x), 60);
  if (r) { const f = msbOp('/', msbN(r.p), msbN(r.q)); return x < 0 ? { t: 'neg', a: f } : f; }
  return msbN(x);
}

// primitiva elementar de F(u) em relação ao argumento u (nó), ou null
function msbBasica(f, u) {
  switch (f) {
    case 'sin': return { t: 'neg', a: msbF('cos', u) };
    case 'cos': return msbF('sin', u);
    case 'tan': return { t: 'neg', a: msbF('ln', msbF('abs', msbF('cos', u))) };
    case 'cot': return msbF('ln', msbF('abs', msbF('sin', u)));
    case 'sec': return msbF('ln', msbF('abs', msbOp('+', msbF('sec', u), msbF('tan', u))));
    case 'csc': return msbF('ln', msbF('abs', msbOp('-', msbF('csc', u), msbF('cot', u))));
    case 'exp': return msbF('exp', u);
    case 'ln': return msbOp('-', msbOp('*', u, msbF('ln', u)), u);
    case 'sqrt': return msbOp('*', msbOp('/', msbN(2), msbN(3)), msbOp('^', u, msbOp('/', msbN(3), msbN(2))));
    case 'atan': return msbOp('-', msbOp('*', u, msbF('atan', u)), msbOp('*', msbOp('/', msbUm, msbN(2)), msbF('ln', msbOp('+', msbUm, msbPot(u, 2)))));
  }
  return null;
}

function msbIntegra(n, v, prof) {
  prof = prof || 0;
  if (prof > 12) return null;
  const I = function (q) { return msbIntegra(q, v, prof + 1); };
  if (msbConst(n, v)) return msbOp('*', n, { t: 'v', n: v });
  switch (n.t) {
    case 'neg': { const r = I(n.a); return r && { t: 'neg', a: r }; }
    case '+': case '-': { const a = I(n.a), b = a && I(n.b); return a && b ? msbOp(n.t, a, b) : null; }
    case '*':
      if (msbConst(n.a, v)) { const r = I(n.b); return r && msbOp('*', n.a, r); }
      if (msbConst(n.b, v)) { const r = I(n.a); return r && msbOp('*', n.b, r); }
      break;
    case '/':
      if (msbConst(n.b, v)) { const r = I(n.a); return r && msbOp('/', r, n.b); }
      break;
  }
  // F(a·v + b) com F básica
  if (n.t === 'v') return msbOp('/', msbPot(n, 2), msbN(2));
  if (n.t === 'f' && n.n !== 'abs' && n.n !== 'logb' && n.n !== 'log10') {
    const a = msbLinear(n.a, v);
    const H = a !== null ? msbBasica(n.n, n.a) : null;
    if (H) return a === 1 ? H : msbOp('/', H, msbNumNode(a));
  }
  if (n.t === 'f' && (n.n === 'logb' || n.n === 'log10')) {
    const r = I(msbF('ln', n.a));
    return r && msbOp('/', r, msbF('ln', msbN(n.n === 'logb' ? n.b : 10)));
  }
  if (n.t === '^') {
    if (msbConst(n.b, v) && n.b.t !== 'v') {
      const a = msbLinear(n.a, v);
      if (a !== null) {
        const k = msbAval(n.b, {});
        if (Math.abs(k + 1) < 1e-12) return msbOp('/', msbF('ln', msbF('abs', n.a)), msbNumNode(a));
        return msbOp('/', msbOp('^', n.a, msbNumNode(k + 1) ), msbOp('*', msbNumNode(a), msbNumNode(k + 1)));
      }
    } else if (msbConst(n.a, v)) {
      const a = msbLinear(n.b, v);
      if (a !== null) {
        if (n.a.t === 'c' && n.a.n === 'e') return a === 1 ? n : msbOp('/', n, msbNumNode(a));
        return msbOp('/', n, msbOp('*', msbNumNode(a), msbF('ln', n.a)));
      }
    }
  }
  if (n.t === '/' && msbConst(n.a, v)) {   // c / u^k  ou  c / u
    const den = n.b;
    if (den.t === '^' && msbConst(den.b, v)) { const r = I(msbOp('^', den.a, msbN(-msbAval(den.b, {})))); return r && msbOp('*', n.a, r); }
    const r = msbLinear(den, v) !== null ? msbOp('/', msbF('ln', msbF('abs', den)), msbNumNode(msbLinear(den, v))) : null;
    if (r) return msbOp('*', n.a, r);
  }
  const t1 = msbPartes(n, v, prof) || msbExpTrig(n, v) || msbRacionalPF(n, v);
  if (t1) return t1;
  return msbSubstituicao(n, v);
}

function msbFatores(n, acc) {
  if (n.t === '*') { msbFatores(n.a, acc); msbFatores(n.b, acc); }
  else if (n.t === 'neg') { acc.push(msbN(-1)); msbFatores(n.a, acc); }
  else acc.push(n);
  return acc;
}

// polinômio × (e^(ax+b) | sen | cos) por partes tabulares; x^n · ln x
function msbPartes(n, v, prof) {
  if (n.t !== '*' && n.t !== 'neg') return null;
  const fs = msbFatores(n, []);
  const poli = fs.filter(function (f) { return msbEhPoli(f, v); });
  const resto = fs.filter(function (f) { return !msbEhPoli(f, v); });
  if (resto.length !== 1 || !poli.length) return null;
  let P = poli[0];
  for (let i = 1; i < poli.length; i++) P = msbOp('*', P, poli[i]);
  const E = resto[0];
  const ehE = (E.t === 'f' && (E.n === 'sin' || E.n === 'cos' || E.n === 'exp') && msbLinear(E.a, v) !== null) ||
    (E.t === '^' && E.a.t === 'c' && E.a.n === 'e' && msbLinear(E.b, v) !== null);
  if (ehE) {
    let cur = P, Ek = E, soma = null, sinal = 1;
    for (let k = 0; k < 10; k++) {
      Ek = msbIntegra(Ek, v, prof + 1);
      if (!Ek) return null;
      const termo = msbOp('*', cur, Ek);
      soma = soma === null ? (sinal > 0 ? termo : { t: 'neg', a: termo }) : msbOp(sinal > 0 ? '+' : '-', soma, termo);
      cur = msbSimp(msbDeriv(cur, v));
      if (cur.t === 'n' && cur.v === 0) return soma;
      sinal = -sinal;
    }
    return null;
  }
  if (E.t === 'f' && E.n === 'ln' && E.a.t === 'v' && E.a.n === v) {
    const c = msbCoefs(P, v, 6);
    if (c.length < 1) return null;
    let soma = null;
    for (let k = 0; k < c.length; k++) {
      if (!c[k]) continue;
      const q = k + 1;   // ∫ c x^k ln x = c x^q/q ln x − c x^q/q²
      const termo = msbOp('-', msbOp('*', msbNumNode(c[k] / q), msbOp('*', msbPot({ t: 'v', n: v }, q), msbF('ln', E.a))), msbOp('*', msbNumNode(c[k] / (q * q)), msbPot({ t: 'v', n: v }, q)));
      soma = soma === null ? termo : msbOp('+', soma, termo);
    }
    return soma;
  }
  return null;
}

// e^(px+q)·sen(rx+s)  /  e^(px+q)·cos(rx+s)
function msbExpTrig(n, v) {
  if (n.t !== '*') return null;
  const fs = msbFatores(n, []);
  if (fs.length !== 2) return null;
  let ex = null, tr = null;
  fs.forEach(function (f) {
    if (f.t === '^' && f.a.t === 'c' && f.a.n === 'e') ex = f.b;
    else if (f.t === 'f' && f.n === 'exp') ex = f.a;
    else if (f.t === 'f' && (f.n === 'sin' || f.n === 'cos')) tr = f;
  });
  if (!ex || !tr) return null;
  const p = msbLinear(ex, v), r = msbLinear(tr.a, v);
  if (p === null || r === null) return null;
  const den = msbNumNode(p * p + r * r);
  const eu = msbF('exp', ex);
  const corpo = tr.n === 'sin'
    ? msbOp('-', msbOp('*', msbNumNode(p), msbF('sin', tr.a)), msbOp('*', msbNumNode(r), msbF('cos', tr.a)))
    : msbOp('+', msbOp('*', msbNumNode(p), msbF('cos', tr.a)), msbOp('*', msbNumNode(r), msbF('sin', tr.a)));
  return msbOp('/', msbOp('*', eu, corpo), den);
}

// (p x + q) / (a x² + b x + c)
function msbRacionalPF(n, v) {
  if (n.t !== '/' || !msbEhPoli(n.a, v) || !msbEhPoli(n.b, v)) return null;
  const N = msbCoefs(n.a, v, 6), D = msbCoefs(n.b, v, 6);
  if (D.length !== 3 || N.length > 2) return null;
  const a = D[2], b = D[1], c = D[0], q = N[0], p = N.length > 1 ? N[1] : 0;
  const x = { t: 'v', n: v }, den = n.b;
  const delta = b * b - 4 * a * c;
  if (delta > 1e-12) {
    const s = Math.sqrt(delta), r1 = (-b + s) / (2 * a), r2 = (-b - s) / (2 * a);
    const A = (p * r1 + q) / (a * (r1 - r2)), B = (p * r2 + q) / (a * (r2 - r1));
    const t1 = msbOp('*', msbNumNode(A), msbF('ln', msbF('abs', msbOp('-', x, msbNumNode(r1)))));
    const t2 = msbOp('*', msbNumNode(B), msbF('ln', msbF('abs', msbOp('-', x, msbNumNode(r2)))));
    if (Math.abs(r1 - Math.round(r1 * 60) / 60) > 1e-9 || Math.abs(r2 - Math.round(r2 * 60) / 60) > 1e-9) return null;
    return msbOp('+', t1, t2);
  }
  if (delta < -1e-12) {
    const s = Math.sqrt(-delta);
    const t1 = p ? msbOp('*', msbNumNode(p / (2 * a)), msbF('ln', den)) : null;
    const k = (q - p * b / (2 * a)) * 2 / s;
    const t2 = msbOp('*', msbN(k), msbF('atan', msbOp('/', msbOp('+', msbOp('*', msbNumNode(2 * a), x), msbNumNode(b)), msbN(s))));
    return t1 ? msbOp('+', t1, t2) : t2;
  }
  return null;
}

// substituição u: integrando = k · G(u) · u'  (conferida em vários pontos)
function msbSubexpr(n, v, acc) {
  if (n.t === 'n' || n.t === 'c' || !msbTem(n, v)) return acc;
  if (!(n.t === 'v')) acc.push(n);
  if (n.a) msbSubexpr(n.a, v, acc);
  if (n.b && typeof n.b === 'object') msbSubexpr(n.b, v, acc);
  return acc;
}
const MSB_G = [
  { g: function (u) { return Math.pow(u, -1); }, H: function (u) { return msbF('ln', msbF('abs', u)); }, tipo: 'u^-1' },
  { g: function (u) { return u; }, H: function (u) { return msbOp('/', msbPot(u, 2), msbN(2)); } },
  { g: function (u) { return u * u; }, H: function (u) { return msbOp('/', msbPot(u, 3), msbN(3)); } },
  { g: function (u) { return Math.pow(u, 3); }, H: function (u) { return msbOp('/', msbPot(u, 4), msbN(4)); } },
  { g: function (u) { return u === 0 ? NaN : 1 / (u * u); }, H: function (u) { return { t: 'neg', a: msbOp('/', msbUm, u) }; } },
  { g: function (u) { return u < 0 ? NaN : Math.sqrt(u); }, H: function (u) { return msbOp('*', msbOp('/', msbN(2), msbN(3)), msbOp('^', u, msbOp('/', msbN(3), msbN(2)))); } },
  { g: function (u) { return u <= 0 ? NaN : 1 / Math.sqrt(u); }, H: function (u) { return msbOp('*', msbN(2), msbF('sqrt', u)); } },
  { g: Math.sin, H: function (u) { return { t: 'neg', a: msbF('cos', u) }; } },
  { g: Math.cos, H: function (u) { return msbF('sin', u); } },
  { g: Math.exp, H: function (u) { return msbF('exp', u); } },
  { g: function (u) { return 1 / (Math.cos(u) * Math.cos(u)); }, H: function (u) { return msbF('tan', u); } },
  { g: function (u) { return 1 / (1 + u * u); }, H: function (u) { return msbF('atan', u); } },
  { g: function (u) { return 1 / Math.sqrt(1 - u * u); }, H: function (u) { return msbF('asin', u); } },
  { g: Math.tan, H: function (u) { return { t: 'neg', a: msbF('ln', msbF('abs', msbF('cos', u))) }; } },
  { g: function (u) { return Math.log(u); }, H: function (u) { return msbOp('-', msbOp('*', u, msbF('ln', u)), u); } }
];
const MSB_PONTOS = [0.37, 0.91, 1.43, 2.17, 0.58, 1.77, 3.1, -0.6, -1.3, 0.2];

function msbSubstituicao(n, v) {
  const cands = msbSubexpr(n, v, []);
  const vistos = {};
  for (let i = 0; i < cands.length; i++) {
    const u = cands[i], chave = msbTxt(u);
    if (vistos[chave]) continue;
    vistos[chave] = true;
    let du;
    try { du = msbSimp(msbDeriv(u, v)); } catch (e) { continue; }
    for (let j = 0; j < MSB_G.length; j++) {
      let k = null, ok = 0, bad = false;
      for (let q = 0; q < MSB_PONTOS.length && !bad; q++) {
        const env = objDe(v, MSB_PONTOS[q]);
        let fv, uv, dv, gv;
        try { fv = msbAval(n, env); uv = msbAval(u, env); dv = msbAval(du, env); gv = MSB_G[j].g(uv); } catch (e) { continue; }
        const den = gv * dv;
        if (!isFinite(fv) || !isFinite(den) || Math.abs(den) < 1e-9) continue;
        const r = fv / den;
        if (k === null) k = r; else if (Math.abs(r - k) > 1e-7 * Math.max(1, Math.abs(k))) bad = true;
        ok++;
      }
      if (!bad && ok >= 4 && k !== null && Math.abs(k) > 1e-9) {
        const res = MSB_G[j].H(u);
        return Math.abs(k - 1) < 1e-12 ? res : msbOp('*', msbNumNode(k), res);
      }
    }
  }
  return null;
}

// confere F' = f em vários pontos (diferença finita central)
function msbConfereDeriv(F, f, v) {
  let ok = 0;
  for (let q = 0; q < MSB_PONTOS.length; q++) {
    const x = MSB_PONTOS[q], h = 1e-5;
    try {
      const a = msbAval(F, objDe(v, x + h)), b = msbAval(F, objDe(v, x - h)), fx = msbAval(f, objDe(v, x));
      if (!isFinite(a) || !isFinite(b) || !isFinite(fx)) continue;
      if (Math.abs((a - b) / (2 * h) - fx) > 1e-5 * Math.max(1, Math.abs(fx))) return -1;
      ok++;
    } catch (e) { /* ponto fora do domínio */ }
  }
  return ok;
}

function msbSimpson(f, a, b, v) {
  const n = 4000, h = (b - a) / n;
  let s = msbAval(f, objDe(v, a)) + msbAval(f, objDe(v, b));
  for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * msbAval(f, objDe(v, a + i * h));
  return s * h / 3;
}

// ------------------------------------------------------------------ limite

// extrapolação de Neville para t -> 0 a partir de g(t)
function msbExtrapola(g) {
  const ts = [], ys = [];
  let t = 0.05;
  for (let k = 0; k < 8; k++, t /= 2) { const y = g(t); if (!isFinite(y)) { if (isNaN(y)) return { indef: true }; } ts.push(t); ys.push(y); }
  const n = ys.length;
  // infinito: |g| cresce sem parar
  if (ys.every(function (y) { return isFinite(y); }) === false || (Math.abs(ys[n - 1]) > 1e3 && Math.abs(ys[n - 1]) > 1.8 * Math.abs(ys[n - 2]) && Math.abs(ys[n - 2]) > 1.8 * Math.abs(ys[n - 3]))) {
    const s = ys[n - 1] > 0 ? 1 : -1;
    if (ys.slice(-3).every(function (y) { return y * s > 0; })) return { inf: s };
  }
  const tab = ys.slice();
  const aprox = [];
  for (let m = 1; m < n; m++) {
    for (let i = 0; i < n - m; i++) tab[i] = (ts[i + m] * tab[i] - ts[i] * tab[i + 1]) / (ts[i + m] - ts[i]);
    aprox.push(tab[0]);
  }
  const a = aprox[aprox.length - 1], b = aprox[aprox.length - 2];
  if (!isFinite(a) || Math.abs(a - b) > 1e-6 * Math.max(1, Math.abs(a))) return { falha: true };
  return { v: a };
}

function msbPontoLimite(s) {
  s = s.replace(/^\s+|\s+$/g, '').replace(/^(?:a|para|de)\s+/, '');
  let lado = 0;
  let m = /^(.*?)\s*\^?\s*([+-])$/.exec(s);
  if (m && m[1] && !/[+\-*/^]$/.test(m[1])) { s = m[1]; lado = m[2] === '+' ? 1 : -1; }
  if (/\b(?:direita|positivo|positivos|maior)\b/.test(s)) lado = 1;
  if (/\b(?:esquerda|negativo|negativos|menor)\b/.test(s)) lado = lado || -1;
  s = s.replace(/\bpela\b.*$|\bpor\b.*$/, '').replace(/\s+/g, '');
  if (/^(?:\+|mais)?inf(?:inito)?$/.test(s)) return { x: Infinity, lado: 1 };
  if (/^(?:-|menos)inf(?:inito)?$/.test(s)) return { x: -Infinity, lado: -1 };
  const ast = msbLer(s);
  return { x: msbAval(ast, {}), lado: lado, txt: msbTxt(msbSimp(ast)) };
}

function msbLimite(f, v, pt) {
  const passos = [];
  const x0 = pt.x;
  const inf = !isFinite(x0);
  const ptTxt = inf ? (x0 > 0 ? '+∞' : '−∞') : (pt.txt + (pt.lado > 0 ? '⁺' : pt.lado < 0 ? '⁻' : ''));
  const lados = inf ? [x0 > 0 ? 1 : -1] : (pt.lado ? [pt.lado] : [-1, 1]);
  const lat = lados.map(function (s) {
    const g = inf ? function (t) { return msbAval(f, objDe(v, s / t)); } : function (t) { return msbAval(f, objDe(v, x0 + s * t)); };
    return { lado: s, r: msbExtrapola(g) };
  });
  const rotulo = function (r) { return r.inf ? (r.inf > 0 ? '+∞' : '−∞') : (r.v !== undefined ? msbValorTxt(r.v).txt : '?'); };
  if (lat.some(function (l) { return l.r.falha; })) return null;
  const indef = lat.filter(function (l) { return l.r.indef; });
  if (indef.length === lat.length) return null;
  if (indef.length) {
    const bom = lat.filter(function (l) { return !l.r.indef; })[0];
    return { passos: ['A função não está definida de um dos lados de ' + pt.txt + ', então só existe o limite lateral.'], resposta: 'limite lateral (' + (bom.lado > 0 ? 'direita' : 'esquerda') + ') = ' + rotulo(bom.r), aproximado: bom.r.v !== undefined && !msbValorTxt(bom.r.v).exato, conferencia: 'extrapolação numérica de Richardson dos valores perto do ponto.' };
  }
  // passos simbólicos quando há substituição direta ou 0/0
  let cand = null;
  if (!inf) {
    let direto = NaN;
    try { direto = msbAval(f, objDe(v, x0)); } catch (e) { /* indefinido */ }
    if (isFinite(direto)) cand = direto;
    if (isFinite(direto)) passos.push('Substituindo ' + v + ' = ' + pt.txt + ' a função é definida e contínua ali: valor ' + msbValorTxt(direto).txt + '.');
    else if (f.t === '/') {
      let num = f.a, den = f.b;
      for (let k = 1; k <= 3; k++) {
        let n0, d0;
        try { n0 = msbAval(num, objDe(v, x0)); d0 = msbAval(den, objDe(v, x0)); } catch (e) { break; }
        if (Math.abs(n0) < 1e-9 && Math.abs(d0) < 1e-9) {
          passos.push('Substituindo ' + v + ' = ' + pt.txt + ' dá 0/0 (indeterminação). Regra de L\'Hôpital: derivar numerador e denominador.');
          num = msbSimp(msbDeriv(num, v)); den = msbSimp(msbDeriv(den, v));
          passos.push('Fica (' + msbTxt(num) + ') / (' + msbTxt(den) + ').');
        } else { if (k > 1) passos.push('Agora a substituição não é mais indeterminada: ' + msbValorTxt(n0 / d0).txt + '.'); if (Math.abs(d0) > 1e-9) cand = n0 / d0; break; }
      }
    }
  } else passos.push('Para ' + v + ' → ' + ptTxt + ' o limite é estudado pelo comportamento dos valores da função para ' + v + ' cada vez maior em módulo.');
  const a = lat[0].r, b = lat.length > 1 ? lat[1].r : null;
  if (b) {
    const igual = (a.inf && b.inf && a.inf === b.inf) || (a.v !== undefined && b.v !== undefined && Math.abs(a.v - b.v) < 1e-6 * Math.max(1, Math.abs(a.v)));
    if (!igual) {
      passos.push('Limite pela esquerda: ' + rotulo(lat[0].r) + '; pela direita: ' + rotulo(lat[1].r) + '.');
      return { passos: passos, resposta: 'o limite não existe (os limites laterais são diferentes: esquerda ' + rotulo(lat[0].r) + ', direita ' + rotulo(lat[1].r) + ')', aproximado: false, conferencia: 'laterais calculados à parte por extrapolação numérica.' };
    }
  }
  if (a.inf) return { passos: passos, resposta: 'lim = ' + (a.inf > 0 ? '+∞' : '−∞') + ' (a função cresce sem limite)', aproximado: false, conferencia: 'o módulo da função dobra a cada passo que se aproxima do ponto.' };
  let valor = b ? (a.v + b.v) / 2 : a.v;
  if (cand !== null && isFinite(cand) && Math.abs(cand - valor) < 1e-4 * Math.max(1, Math.abs(valor))) valor = cand;
  const vt = msbValorTxt(valor);
  return { passos: passos, resposta: 'lim = ' + vt.txt, aproximado: !vt.exato, conferencia: 'os dois lados dão o mesmo valor (extrapolação numérica de Richardson).' };
}

// ------------------------------------------------------------------ leitura do pedido

function msbLimpaExpr(s) {
  return s.replace(/^\s*(?:a\s+)?(?:funcao\s+)?/, '').replace(/^[a-z]\s*(?:\(\s*[a-z]\s*\))?\s*=\s*/, '').replace(/\s*(?:em relacao a|com relacao a|em funcao de)\s*[a-z]\b.*$/, '')
    .replace(/\s*[.?!]+\s*$/, '').replace(/^[\s:]+|[\s:,]+$/g, '');
}
function msbVarPrincipal(ast, pedida) {
  const vs = msbVars(ast);
  if (pedida && vs.indexOf(pedida) >= 0) return pedida;
  if (vs.indexOf('x') >= 0) return 'x';
  return vs.length === 1 ? vs[0] : (vs[0] || 'x');
}
function msbTemFuncao(n) { if (n.t === 'f') return true; return (n.a && msbTemFuncao(n.a)) || (n.b && typeof n.b === 'object' && msbTemFuncao(n.b)); }
function msbRespBase(t) { return t; }

function msbDerivada(n) {
  if (!/\b(derivad[ao]s?|deriv[ae]r?|d\/d[a-z])\b/.test(n)) return null;
  let ordem = 1;
  if (/\b(?:segunda|2a|2o)\b|\bduas vezes\b|\bordem 2\b/.test(n)) ordem = 2;
  else if (/\b(?:terceira|3a|3o)\b|\bordem 3\b/.test(n)) ordem = 3;
  let corpo = n.replace(/^.*?\b(?:derivada|derive|derivar|derivadas|d\/dx|d\/dt)\b\s*(?:(?:segunda|terceira|de ordem \d)\s*)?(?:da funcao|de|do|da)?\s*/, '');
  let ponto = null;
  const mp = /\b(?:no ponto|em|para|quando)\s*([a-z])\s*=\s*([-+]?[\w.,/^()]+)\s*[.?]?$/.exec(corpo);
  if (mp) { ponto = mp[2]; corpo = corpo.slice(0, mp.index); }
  corpo = msbLimpaExpr(corpo);
  const ast = msbLer(corpo);
  if (!msbTemFuncao(ast) && msbEhPoli(ast, msbVarPrincipal(ast))) return null;   // polinômio: quem resolve é matematica-local
  const v = msbVarPrincipal(ast);
  const passos = ['f(' + v + ') = ' + msbTxt(msbSimp(ast)) + '.'];
  let cur = msbSimp(ast);
  for (let k = 1; k <= ordem; k++) {
    cur = msbSimp(msbDeriv(cur, v));
    passos.push((k === 1 ? 'Derivando com as regras do produto, do quociente e da cadeia' : 'Derivando de novo') + ': ' + (ordem > 1 ? 'f' + "′′′".slice(0, k) + '(' + v + ')' : "f′(" + v + ')') + ' = ' + msbTxt(cur) + '.');
  }
  // conferência numérica da 1ª derivada (diferença finita)
  const d1 = msbSimp(msbDeriv(msbSimp(ast), v));
  let ok = 0;
  for (let q = 0; q < MSB_PONTOS.length; q++) {
    const x = MSB_PONTOS[q], h = 1e-5;
    try {
      const num = (msbAval(ast, objDe(v, x + h)) - msbAval(ast, objDe(v, x - h))) / (2 * h), ex = msbAval(d1, objDe(v, x));
      if (!isFinite(num) || !isFinite(ex)) continue;
      if (Math.abs(num - ex) > 1e-5 * Math.max(1, Math.abs(ex))) return null;
      ok++;
    } catch (e) { /* fora do domínio */ }
  }
  if (!ok) return null;
  let resposta = (ordem > 1 ? 'f' + "′′′".slice(0, ordem) : 'f′') + '(' + v + ') = ' + msbTxt(cur);
  if (ponto) {
    const pv = msbAval(msbLer(ponto), {});
    const vv = msbAval(cur, objDe(v, pv));
    if (isFinite(vv)) { const vt = msbValorTxt(vv); resposta += '; em ' + v + ' = ' + msbTxt(msbSimp(msbLer(ponto))) + ' vale ' + vt.txt; }
  }
  return { titulo: 'Derivada', passos: passos, resposta: resposta, conferencia: '1ª derivada conferida por diferença finita em ' + ok + ' pontos (erro < 10⁻⁵).', aproximado: false };
}

function msbIntegral(n) {
  if (!/\b(integral|integre|integrar|primitiva|antiderivada)\b/.test(n)) return null;
  let t = n.replace(/^.*?\b(?:integral definida|integral|integre|integrar|primitiva|antiderivada)\b\s*(?:definida\s*)?/, '').replace(/^(?:indefinida\s*)?/, '');
  let lim = null, m;
  // "de A a B de EXPR dx"  /  "EXPR dx de A a B"  /  "EXPR, x de A ate B"
  if ((m = /^(?:de\s+)?(-?[\w.,]+(?:\/[\w.,]+)?(?:\s*\*\s*[\w.,]+)?|\([^)]*\))\s+(?:a|ate)\s+(-?[\w.,]+(?:\/[\w.,]+)?|\([^)]*\)|sqrt\([^)]*\))\s+(?:de|da funcao|da)\s+(.+)$/.exec(t))) { lim = [m[1], m[2]]; t = m[3]; }
  else if ((m = /^(.+?)\s*(?:d[a-z])?\s*,?\s+(?:de|entre)\s+(-?[\w.,]+(?:\/[\w.,]+)?|\([^)]*\))\s+(?:a|ate|e)\s+(-?[\w.,]+(?:\/[\w.,]+)?|\([^)]*\)|sqrt\([^)]*\))\s*[.?]?$/.exec(t))) { lim = [m[2], m[3]]; t = m[1]; }
  else t = t.replace(/^de\s+/, '');
  let mv = /\bd([a-z])\s*[.?]?$/.exec(t);
  let vped = null;
  if (mv && /[\s)\]\d]d[a-z]\s*[.?]?$/.test(t) || (mv && /^[^a-z]*d[a-z]$/.test(t) === false && /\bd[a-z]\s*[.?]?$/.test(t))) { vped = mv[1]; t = t.slice(0, mv.index); }
  t = msbLimpaExpr(t.replace(/\s+d[a-z]\s*$/, ''));
  const ast = msbSimp(msbLer(t));
  const v = msbVarPrincipal(ast, vped);
  if (msbEhPoli(ast, v) && !lim) return null;    // polinômio indefinido: matematica-local
  if (msbEhPoli(ast, v) && lim) return null;
  const F = msbIntegra(ast, v);
  let a = null, b = null;
  if (lim) { a = msbAval(msbLer(lim[0].replace(',', '.')), {}); b = msbAval(msbLer(lim[1].replace(',', '.')), {}); }
  if (!F) {
    if (!lim) return null;
    let val;
    try { val = msbSimpson(ast, a, b, v); } catch (e) { return null; }
    if (!isFinite(val)) return null;
    return { titulo: 'Integral definida (numérica)', passos: ['Não achei primitiva elementar para ' + msbTxt(ast) + '; integrei numericamente (regra de Simpson, 4000 subintervalos).'], resposta: '≈ ' + msbFmt(val), conferencia: 'valor numérico; não é forma exata.', aproximado: true };
  }
  const Fs = msbSimp(F);
  const ok = msbConfereDeriv(Fs, ast, v);
  if (ok < 3) return null;
  const passos = ['Integrando ' + msbTxt(ast) + ' em relação a ' + v + ' (tabela, substituição, partes ou frações parciais, conforme a forma).', 'Uma primitiva é F(' + v + ') = ' + msbTxt(Fs) + '.'];
  if (!lim) return { titulo: 'Integral indefinida', passos: passos, resposta: '∫ ' + msbTxt(ast) + ' d' + v + ' = ' + msbTxt(Fs) + ' + C', conferencia: 'derivando o resultado volta ao integrando (conferido em ' + ok + ' pontos).', aproximado: false };
  let fb, fa;
  try { fb = msbAval(Fs, objDe(v, b)); fa = msbAval(Fs, objDe(v, a)); } catch (e) { return null; }
  const val = fb - fa;
  if (!isFinite(val)) return null;
  let sim = NaN;
  try { sim = msbSimpson(ast, a, b, v); } catch (e) { /* singularidade */ }
  if (!isFinite(sim) || Math.abs(sim - val) > 1e-5 * Math.max(1, Math.abs(val))) return null;
  const vt = msbValorTxt(val);
  passos.push('Teorema fundamental: F(' + msbFmt(b) + ') − F(' + msbFmt(a) + ') = ' + msbValorTxt(fb).txt + ' − (' + msbValorTxt(fa).txt + ').');
  return { titulo: 'Integral definida', passos: passos, resposta: '∫ de ' + msbValorTxt(a).txt + ' a ' + msbValorTxt(b).txt + ' de ' + msbTxt(ast) + ' d' + v + ' = ' + vt.txt, conferencia: 'o valor bate com a integração numérica (Simpson): ' + msbFmt(sim) + '.', aproximado: !vt.exato };
}

function msbLimiteDoTexto(n) {
  if (!/\blim\b|\blimite\b|->/.test(n) || !/->|\btende|\btendendo|\bquando\b/.test(n)) return null;
  let f, v, pt, m;
  if ((m = /^(?:calcule |determine |encontre |ache |qual (?:e )?o )?(?:o )?(?:limite|lim)\s*(?:de|da funcao)?\s*(.+?)\s*,?\s*(?:quando|com|para)\s+([a-z])\s*(?:tende|tendendo|->)\s*(?:a|para)?\s*(.+?)\s*[.?]?$/.exec(n))) { f = m[1]; v = m[2]; pt = m[3]; }
  else if ((m = /\blim\s*_?\{?\s*([a-z])\s*->\s*([^\s}]+)\}?\s*(.+?)\s*[.?]?$/.exec(n))) { v = m[1]; pt = m[2]; f = m[3]; }
  else if ((m = /\blim(?:ite)?\s*\(?\s*([a-z])\s*->\s*([^)]+?)\)?\s+(?:de\s+)?(.+?)\s*[.?]?$/.exec(n))) { v = m[1]; pt = m[2]; f = m[3]; }
  else return null;
  f = msbLimpaExpr(f);
  const ast = msbSimp(msbLer(f));
  const ponto = msbPontoLimite(pt);
  const r = msbLimite(ast, v, ponto);
  if (!r) return null;
  const titulo = 'Limite de ' + msbTxt(ast) + ' quando ' + v + ' → ' + (isFinite(ponto.x) ? ponto.txt + (ponto.lado > 0 ? '⁺' : ponto.lado < 0 ? '⁻' : '') : (ponto.x > 0 ? '+∞' : '−∞'));
  return { titulo: titulo, passos: r.passos, resposta: r.resposta, conferencia: r.conferencia, aproximado: r.aproximado };
}

export function resolverSimbolico(texto) {
  const n = msbNorm(texto);
  if (!n || n.length > 600) return null;
  const tentativas = [msbLimiteDoTexto, msbDerivada, msbIntegral];
  for (let i = 0; i < tentativas.length; i++) {
    let r = null;
    try { r = tentativas[i](n); } catch (e) { r = null; }
    if (r && r.resposta) return r;
  }
  return null;
}

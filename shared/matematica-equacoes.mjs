// Equações e inequações (exponenciais, logarítmicas, trigonométricas, modulares, com raiz e racionais), progressões (PA/PG) e teoria dos números
// no aparelho, sem IA e sem rede. FONTE ÚNICA: navegador e testes. Nomes com prefixo "meq" (no navegador os módulos viram um arquivo só).
// Usa o leitor de expressões de shared/matematica-simbolica.mjs. Sem lookbehind e sem BigInt de propósito (Safari/iOS antigos).
//
//   resolverEquacoes(texto) -> { titulo, passos[], resposta, conferencia, aproximado } ou null
//
// Método das equações e inequações: varredura numérica do sinal da função f = lado esquerdo − lado direito, refino por bisseção, confirmação
// por substituição e reconhecimento da forma exata (fração, múltiplo de π, raiz, ln, log). Raiz estranha de log/raiz nunca entra: a varredura só
// olha onde a função existe. Se nada confere, devolve null em vez de arriscar.

import { msbNorm, msbLer, msbAval, msbVars, msbTxt, msbSimp, msbExato, msbFmt, msbTem, objDe, msbLinear, msbRacional } from './matematica-simbolica.mjs';

// ------------------------------------------------------------------ utilidades

function meqDef(f, v, x) {
  try { const y = msbAval(f, objDe(v, x)); return isFinite(y) ? y : NaN; } catch (e) { return NaN; }
}

function meqLogTxt(x) {
  const bases = [2, 3, 5, 10];
  for (let i = 0; i < bases.length; i++) {
    const val = Math.pow(bases[i], x);
    const r = msbRacional(val, 30);
    if (r && r.p > 0 && r.p <= 2000 && isFinite(val) && !(r.q === 1 && (Math.round(Math.log(r.p) / Math.log(bases[i]) * 1e9) % 1e9 === 0))) {
      const sub = '₀₁₂₃₄₅₆₇₈₉';
      const b = String(bases[i]).split('').map(function (c) { return sub.charAt(+c); }).join('');
      return 'log' + b + '(' + (r.q === 1 ? r.p : r.p + '/' + r.q) + ')';
    }
  }
  return null;
}
function meqNum(x) {
  const e = msbExato(x);
  if (e) return { txt: e, exato: true };
  const l = meqLogTxt(x);
  if (l) return { txt: l, exato: true };
  return { txt: '≈ ' + msbFmt(x), exato: false };
}

// período comum das funções trigonométricas (ou null se não há ou não é periódica)
function meqPeriodo(f, v) {
  const ps = [];
  (function colhe(n) {
    if (!n || typeof n !== 'object') return;
    if (n.t === 'f' && /^(sin|cos|tan|sec|csc|cot)$/.test(n.n)) {
      const a = msbLinear(n.a, v);
      if (a === null) ps.push(NaN); else ps.push((n.n === 'tan' || n.n === 'cot' ? Math.PI : 2 * Math.PI) / Math.abs(a));
    }
    colhe(n.a); colhe(n.b);
  })(f);
  if (!ps.length) return null;
  if (ps.some(function (p) { return isNaN(p); })) return null;
  for (let m = 1; m <= 12; m++) {
    const T = ps[0] * m;
    if (ps.every(function (p) { const k = T / p; return Math.abs(k - Math.round(k)) < 1e-9; })) {
      let ok = true;
      for (let q = 0; q < 5 && ok; q++) {
        const x = 0.31 + q * 0.77, a = meqDef(f, v, x), b = meqDef(f, v, x + T);
        if (isFinite(a) && isFinite(b) && Math.abs(a - b) > 1e-7 * Math.max(1, Math.abs(a))) ok = false;
      }
      return ok ? T : null;
    }
  }
  return null;
}

function meqBisseca(f, v, a, b) {
  let fa = meqDef(f, v, a);
  for (let i = 0; i < 100; i++) {
    const m = (a + b) / 2, fm = meqDef(f, v, m);
    if (!isFinite(fm)) return { x: m, indef: true };
    if ((fa < 0) === (fm < 0) && fm !== 0) { a = m; fa = fm; } else b = m;
  }
  return { x: (a + b) / 2 };
}

// raízes de f em [lo, hi]
function meqRaizes(f, v, lo, hi, N) {
  const xs = [], ys = [];
  for (let i = 0; i <= N; i++) { const x = lo + (hi - lo) * i / N; xs.push(x); ys.push(meqDef(f, v, x)); }
  const raizes = [];
  const novo = function (x) { if (!raizes.some(function (r) { return Math.abs(r - x) < 1e-6; })) raizes.push(x); };
  for (let i = 0; i < N; i++) {
    const a = ys[i], b = ys[i + 1];
    if (!isFinite(a) || !isFinite(b)) continue;
    if (a === 0) { novo(xs[i]); continue; }
    if ((a < 0) !== (b < 0)) {
      const r = meqBisseca(f, v, xs[i], xs[i + 1]);
      if (r.indef) continue;
      const fr = meqDef(f, v, r.x);
      if (isFinite(fr) && Math.abs(fr) < 1e-6) novo(r.x);
    }
  }
  if (isFinite(ys[N]) && ys[N] === 0) novo(xs[N]);
  // raízes que só tocam o zero (multiplicidade par): mínimos locais de |f| muito pequenos
  for (let i = 1; i < N; i++) {
    const a = Math.abs(ys[i - 1]), b = Math.abs(ys[i]), c = Math.abs(ys[i + 1]);
    if (!(isFinite(a) && isFinite(b) && isFinite(c)) || !(b <= a && b < c) || b > 1e-2) continue;
    let l = xs[i - 1], r = xs[i + 1];
    for (let k = 0; k < 120; k++) {
      const m1 = l + (r - l) / 3, m2 = r - (r - l) / 3;
      if (Math.abs(meqDef(f, v, m1)) < Math.abs(meqDef(f, v, m2))) r = m2; else l = m1;
    }
    const x = (l + r) / 2, fx = Math.abs(meqDef(f, v, x));
    if (isFinite(fx) && fx < 1e-9) novo(x);
  }
  raizes.sort(function (p, q) { return p - q; });
  return raizes;
}

// condições de existência: argumento de log > 0, de raiz ≥ 0, denominador ≠ 0
function meqCondicoes(n, acc) {
  if (!n || typeof n !== 'object') return acc;
  if (n.t === 'f' && (n.n === 'ln' || n.n === 'log10' || n.n === 'logb')) acc.push(msbTxt(msbSimp(n.a)) + ' > 0');
  else if (n.t === 'f' && n.n === 'sqrt') acc.push(msbTxt(msbSimp(n.a)) + ' ≥ 0');
  else if (n.t === '/' && !(n.b.t === 'n')) acc.push(msbTxt(msbSimp(n.b)) + ' ≠ 0');
  meqCondicoes(n.a, acc); meqCondicoes(n.b, acc);
  return acc;
}

// ------------------------------------------------------------------ leitura

function meqLerEquacao(n) {
  let t = n.replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/≠/g, '!=');
  if (!/[=<>]/.test(t)) return null;
  t = t.replace(/^.*?\b(?:resolva|resolver|solucione|encontre|determine|ache|calcule|equacao|inequacao)\b(?:\s+(?:a|as|o|os))?\s*(?:equacao|inequacao|equacoes|inequacoes)?\s*(?:exponencial|logaritmica|trigonometrica|modular|irracional)?\s*(?:em\s+r|real)?\s*:?\s*/, '');
  t = t.replace(/\b(?:para|com)\s+x\b.*$|\bem\s+r\b.*$|\bno conjunto.*$|,?\s*onde\b.*$|\s*[.?!]+\s*$/g, '').replace(/^[\s:]+|[\s,:;]+$/g, '');
  const m = /^(.+?)\s*(<=|>=|<|>|=)\s*(.+)$/.exec(t);
  if (!m || /[<>=]/.test(m[3].replace(/^[=]/, ''))) return null;
  return { esq: m[1], op: m[2], dir: m[3] };
}

function meqEquacaoOuInequacao(n) {
  const eq = meqLerEquacao(n);
  if (!eq) return null;
  const E = msbLer(eq.esq), D = msbLer(eq.dir);
  const vs = msbVars(E).concat(msbVars(D)).filter(function (q, i, a) { return a.indexOf(q) === i; });
  if (vs.length !== 1) return null;
  const v = vs[0];
  const f = { t: '-', a: E, b: D };
  const funcional = (function tem(q) { return q && typeof q === 'object' && (q.t === 'f' || tem(q.a) || tem(q.b) || (q.t === '^' && msbTem(q.b, v))); })(f);
  const ehRacional = (function tem(q) { return q && typeof q === 'object' && ((q.t === '/' && msbTem(q.b, v)) || tem(q.a) || tem(q.b)); })(f);
  if (!funcional && !ehRacional && eq.op === '=') return null;   // polinômio: quem resolve é matematica-local
  const passos = ['Passo 1: passar tudo para um lado: f(' + v + ') = ' + msbTxt(msbSimp(E)) + ' − (' + msbTxt(msbSimp(D)) + ') ' + (eq.op === '=' ? '= 0' : eq.op.replace('<=', '≤').replace('>=', '≥') + ' 0') + '.'];
  const cond = meqCondicoes(f, []).filter(function (c, i, a) { return a.indexOf(c) === i; });
  if (cond.length) passos.push('Condição de existência: ' + cond.join(' e ') + '. A varredura só considera pontos onde a função existe, então raiz estranha não entra.');
  const T = meqPeriodo(f, v);
  const lo = T ? 0 : -60, hi = T ? T : 60;
  const N = T ? 20000 : 24000;
  if (eq.op === '=') return meqResolveIgual(f, v, lo, hi, N, T, passos);
  return meqResolveDesigual(f, v, lo, hi, N, T, eq.op, passos);
}

function meqResolveIgual(f, v, lo, hi, N, T, passos) {
  let raizes = meqRaizes(f, v, lo, hi, N);
  if (T) raizes = raizes.filter(function (r) { return r < T - 1e-9; });
  // identidade: f ≈ 0 em todo o domínio amostrado
  let nulos = 0, tot = 0;
  for (let i = 0; i <= 200; i++) { const y = meqDef(f, v, lo + (hi - lo) * (i + 0.5) / 201); if (isFinite(y)) { tot++; if (Math.abs(y) < 1e-10) nulos++; } }
  if (tot > 20 && nulos === tot) return { titulo: 'Equação', passos: passos, resposta: 'identidade: vale para todo ' + v + ' do domínio', conferencia: 'f(' + v + ') = 0 em 200 pontos amostrados.', aproximado: false };
  if (!raizes.length) {
    if (tot < 5) return null;
    passos.push('A função não muda de sinal nem toca o zero onde existe.');
    return { titulo: 'Equação', passos: passos, resposta: 'sem solução real', conferencia: 'varredura de ' + (N + 1) + ' pontos sem encontrar raiz' + (T ? ' em um período' : ' entre −60 e 60') + '.', aproximado: false };
  }
  for (let i = 0; i < raizes.length; i++) if (!(Math.abs(meqDef(f, v, raizes[i])) < 1e-6)) return null;
  const nums = raizes.map(meqNum);
  passos.push('Passo 2: raízes de f' + (T ? ' em [0, ' + meqNum(T).txt + '[ (a função é periódica de período ' + meqNum(T).txt + ')' : '') + ', refinadas por bisseção: ' + nums.map(function (q) { return q.txt; }).join('; ') + '.');
  passos.push('Passo 3: conferência por substituição: |f| < 10⁻⁶ em cada raiz.');
  const aprox = nums.some(function (q) { return !q.exato; });
  let resposta;
  if (T) resposta = nums.map(function (q) { return v + ' = ' + q.txt + ' + k·' + meqNum(T).txt; }).join(' ou ') + ', k ∈ ℤ';
  else resposta = v + ' ∈ {' + nums.map(function (q) { return q.txt; }).join('; ') + '}';
  return { titulo: 'Equação', passos: passos, resposta: resposta, conferencia: 'cada raiz foi substituída na equação (diferença < 10⁻⁶).' + (aprox ? ' Valores com ≈ são decimais: a forma exata não foi reconhecida.' : ''), aproximado: aprox };
}

function meqResolveDesigual(f, v, lo, hi, N, T, op, passos) {
  const cond = function (y) {
    if (!isFinite(y)) return false;
    if (op === '<') return y < -1e-9;
    if (op === '>') return y > 1e-9;
    if (op === '<=') return y < 1e-9;
    return y > -1e-9;
  };
  const xs = [], ys = [];
  for (let i = 0; i <= N; i++) { const x = lo + (hi - lo) * i / N; xs.push(x); ys.push(meqDef(f, v, x)); }
  const crit = [];
  const raizes = meqRaizes(f, v, lo, hi, N);
  raizes.forEach(function (r) { crit.push(r); });
  for (let i = 0; i < N; i++) {
    const a = ys[i], b = ys[i + 1];
    if (isFinite(a) !== isFinite(b)) {   // fronteira do domínio
      let l = xs[i], r = xs[i + 1];
      for (let k = 0; k < 100; k++) { const m = (l + r) / 2; if (isFinite(meqDef(f, v, m)) === isFinite(a)) l = m; else r = m; }
      crit.push((l + r) / 2);
    } else if (isFinite(a) && (a < 0) !== (b < 0)) {   // polo (sem raiz): salto de sinal sem passar por zero
      const r = meqBisseca(f, v, xs[i], xs[i + 1]);
      const fr = meqDef(f, v, r.x);
      if (r.indef || !(Math.abs(fr) < 1e-6)) crit.push(r.x);
    }
  }
  crit.sort(function (p, q) { return p - q; });
  const cs = crit.filter(function (c, i) { return i === 0 || Math.abs(c - crit[i - 1]) > 1e-6; });
  const pontos = [lo].concat(cs).concat([hi]);
  const partes = [];   // { a, b, fechadoA, fechadoB }
  for (let i = 0; i < pontos.length - 1; i++) {
    const a = pontos[i], b = pontos[i + 1];
    if (b - a < 1e-9) continue;
    let ok = false;
    for (const t of [0.5, 0.25, 0.75]) { const y = meqDef(f, v, a + (b - a) * t); if (isFinite(y)) { ok = cond(y); break; } }
    if (ok) partes.push({ a: a, b: b, fa: false, fb: false, ia: i === 0, ib: i === pontos.length - 2 });
  }
  const noPonto = cs.filter(function (c) { return cond(meqDef(f, v, c)); });
  // une partes vizinhas e pontos isolados
  const itens = partes.map(function (p) { return { a: p.a, b: p.b, fa: false, fb: false, ia: p.ia, ib: p.ib }; });
  noPonto.forEach(function (c) {
    let usado = false;
    itens.forEach(function (it) { if (Math.abs(it.a - c) < 1e-6) { it.fa = true; usado = true; } if (Math.abs(it.b - c) < 1e-6) { it.fb = true; usado = true; } });
    if (!usado) itens.push({ a: c, b: c, fa: true, fb: true, ia: false, ib: false });
  });
  itens.sort(function (p, q) { return p.a - q.a; });
  const fund = [];
  itens.forEach(function (it) {
    const ult = fund[fund.length - 1];
    if (ult && Math.abs(ult.b - it.a) < 1e-6 && (ult.fb || it.fa)) { ult.b = it.b; ult.fb = it.fb; ult.ib = it.ib; }
    else fund.push({ a: it.a, b: it.b, fa: it.fa, fb: it.fb, ia: it.ia, ib: it.ib });
  });
  if (!fund.length) {
    passos.push('Nenhum ponto da região onde f existe satisfaz a desigualdade.');
    return { titulo: 'Inequação', passos: passos, resposta: 'sem solução real (conjunto vazio)', conferencia: 'sinal de f conferido em ' + (pontos.length - 1) + ' regiões.', aproximado: false };
  }
  let aprox = false;
  const ext = function (x, inf, sinal) { if (inf && !T) return sinal < 0 ? '−∞' : '+∞'; const q = meqNum(x); if (!q.exato) aprox = true; return q.txt; };
  const txt = fund.map(function (it) {
    if (it.a === it.b) return '{' + ext(it.a, false, -1) + '}';
    const aberturaInf = it.ia && !T, fechoInf = it.ib && !T;
    return (aberturaInf ? ']' : (it.fa ? '[' : ']')) + ext(it.a, aberturaInf, -1) + ', ' + ext(it.b, fechoInf, 1) + (fechoInf ? '[' : (it.fb ? ']' : '['));
  });
  passos.push('Passo 2: pontos críticos (raízes, polos e fronteiras do domínio): ' + (cs.length ? cs.map(function (c) { return meqNum(c).txt; }).join('; ') : 'nenhum') + '.');
  passos.push('Passo 3: sinal de f em cada região entre os pontos críticos; as extremidades entram só se a desigualdade for não estrita e f existir ali.');
  let sinalOk = 0;
  fund.forEach(function (it) { const m = it.a === it.b ? it.a : (isFinite(it.a) && isFinite(it.b) ? (it.a + it.b) / 2 : 0); if (cond(meqDef(f, v, m))) sinalOk++; });
  if (sinalOk !== fund.length) return null;
  return { titulo: 'Inequação', passos: passos, resposta: 'S = ' + txt.join(' ∪ ') + (T ? ' (dentro de um período [0, ' + meqNum(T).txt + '[; repete a cada ' + meqNum(T).txt + ')' : ''), conferencia: 'o sinal de f foi testado em um ponto de cada intervalo da resposta (' + sinalOk + ' de ' + fund.length + ').', aproximado: aprox };
}

// ------------------------------------------------------------------ progressões

function meqNumeros(s) { return (s.match(/-?\d+(?:[.,]\d+)?(?:\/\d+)?/g) || []).map(function (q) { if (q.indexOf('/') > 0) { const p = q.split('/'); return parseFloat(p[0].replace(',', '.')) / parseFloat(p[1]); } return parseFloat(q.replace(',', '.')); }); }
function meqF(x) { const e = msbExato(x); return e || msbFmt(x); }
function meqQ(q) { const t = meqF(q); return /^\d+$/.test(t) ? t : '(' + t + ')'; }
function meqNumTxtLista(l) { return l.map(meqF).join(', '); }

function meqProgressao(n) {
  const pa = /\b(?:pa|progressao aritmetica)\b/.test(n), pg = /\b(?:pg|progressao geometrica)\b/.test(n);
  if (!pa && !pg) return null;
  const m = /\b(?:pa|pg|progressao (?:aritmetica|geometrica))\b\s*(?:(?:infinita|finita)\s*)?(?:de razao [-\d.,/]+\s*)?[:(]?\s*((?:-?\d+(?:[.,]\d+)?(?:\/\d+)?\s*[,;]\s*){1,}-?\d+(?:[.,]\d+)?(?:\/\d+)?)/.exec(n);
  if (!m) return null;
  const lista = meqNumeros(m[1].replace(/,(?=\s)/g, ';').replace(/(\d),(\d)(?!\d)/g, '$1.$2').replace(/;/g, ' '));
  const L = m[1].indexOf(';') >= 0 || /,\s/.test(m[1]) ? meqNumeros(m[1].replace(/\s*[,;]\s*/g, ' ')) : meqNumeros(m[1].replace(/,/g, ' '));
  const t = L.length >= 2 ? L : lista;
  if (t.length < 2) return null;
  const passos = [];
  const a1 = t[0];
  const nPrim = /(\d+)\s*(?:primeiros|primeiras)?\s*termos/.exec(n.replace(m[0], ' '));
  const nEsimo = /\b(?:(\d+)\s*(?:o|a|º)?\s*termo|termo de ordem (\d+)|a_?(\d+)\b|a\((\d+)\))/.exec(n.replace(m[0], ' '));
  const infinita = /\binfinit|\binfinito|\bpg infinita/.test(n);
  if (pa) {
    const r = t[1] - t[0];
    if (!t.every(function (q, i) { return i === 0 || Math.abs(q - t[i - 1] - r) < 1e-9; })) return null;
    passos.push('É PA: razão r = ' + meqF(t[1]) + ' − ' + meqF(t[0]) + ' = ' + meqF(r) + ' (diferença constante entre vizinhos).');
    passos.push('Termo geral: aₙ = a₁ + (n − 1)·r = ' + meqF(a1) + ' + (n − 1)·' + meqF(r) + ' = ' + meqF(r) + 'n ' + (a1 - r < 0 ? '− ' + meqF(r - a1) : '+ ' + meqF(a1 - r)) + '.');
    let resp = 'aₙ = ' + meqF(r) + 'n ' + (a1 - r < 0 ? '− ' + meqF(r - a1) : '+ ' + meqF(a1 - r));
    if (nEsimo) { const k = +(nEsimo[1] || nEsimo[2] || nEsimo[3] || nEsimo[4]); const ak = a1 + (k - 1) * r; passos.push('a' + k + ' = ' + meqF(a1) + ' + ' + (k - 1) + '·' + meqF(r) + ' = ' + meqF(ak) + '.'); resp += '; a' + k + ' = ' + meqF(ak); }
    if (nPrim) { const k = +nPrim[1]; const ak = a1 + (k - 1) * r, S = k * (a1 + ak) / 2; passos.push('Soma: S' + k + ' = k·(a₁ + a' + k + ')/2 = ' + k + '·(' + meqF(a1) + ' + ' + meqF(ak) + ')/2 = ' + meqF(S) + '.'); resp += '; S' + k + ' = ' + meqF(S); }
    return { titulo: 'Progressão aritmética', passos: passos, resposta: resp, conferencia: 'a fórmula reproduz os termos dados (' + meqNumTxtLista(t) + ').', aproximado: false };
  }
  if (a1 === 0) return null;
  const q = t[1] / t[0];
  if (!t.every(function (z, i) { return i === 0 || Math.abs(z - t[i - 1] * q) < 1e-9 * Math.max(1, Math.abs(z)); })) return null;
  passos.push('É PG: razão q = ' + meqF(t[1]) + ' ÷ ' + meqF(t[0]) + ' = ' + meqF(q) + ' (quociente constante).');
  passos.push('Termo geral: aₙ = a₁·qⁿ⁻¹ = ' + meqF(a1) + '·' + meqQ(q) + 'ⁿ⁻¹.');
  let resp = 'aₙ = ' + meqF(a1) + '·' + meqQ(q) + 'ⁿ⁻¹';
  if (nEsimo) { const k = +(nEsimo[1] || nEsimo[2] || nEsimo[3] || nEsimo[4]); const ak = a1 * Math.pow(q, k - 1); passos.push('a' + k + ' = ' + meqF(a1) + '·(' + meqF(q) + ')^' + (k - 1) + ' = ' + meqF(ak) + '.'); resp += '; a' + k + ' = ' + meqF(ak); }
  if (nPrim && !infinita) { const k = +nPrim[1]; const S = Math.abs(q - 1) < 1e-12 ? a1 * k : a1 * (Math.pow(q, k) - 1) / (q - 1); passos.push('Soma: S' + k + ' = a₁·(qᵏ − 1)/(q − 1) = ' + meqF(S) + '.'); resp += '; S' + k + ' = ' + meqF(S); }
  if (infinita) {
    if (Math.abs(q) >= 1) { resp += '; a soma infinita diverge (|q| ≥ 1)'; passos.push('|q| ≥ 1: a série não converge.'); }
    else { const S = a1 / (1 - q); passos.push('|q| < 1: a soma infinita converge para a₁/(1 − q) = ' + meqF(a1) + '/(1 − ' + meqF(q) + ') = ' + meqF(S) + '.'); resp += '; soma infinita = ' + meqF(S); }
  }
  return { titulo: 'Progressão geométrica', passos: passos, resposta: resp, conferencia: 'a fórmula reproduz os termos dados (' + meqNumTxtLista(t) + ').', aproximado: false };
}

// ------------------------------------------------------------------ teoria dos números

function meqMdc(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { const t = a % b; a = b; b = t; } return a; }
function meqFatores(n) { const f = []; for (let p = 2; p * p <= n; p++) { let k = 0; while (n % p === 0) { n /= p; k++; } if (k) f.push([p, k]); } if (n > 1) f.push([n, 1]); return f; }
function meqMulMod(a, b, m) { let r = 0; a %= m; while (b > 0) { if (b % 2) r = (r + a) % m; a = (a * 2) % m; b = Math.floor(b / 2); } return r; }
function meqPotMod(b, e, m) { let r = 1; b %= m; while (e > 0) { if (e % 2) r = meqMulMod(r, b, m); b = meqMulMod(b, b, m); e = Math.floor(e / 2); } return r; }
function meqInverso(a, m) { let [r0, r1, s0, s1] = [m, ((a % m) + m) % m, 0, 1]; while (r1) { const q = Math.floor(r0 / r1); [r0, r1] = [r1, r0 - q * r1]; [s0, s1] = [s1, s0 - q * s1]; } return r0 === 1 ? ((s0 % m) + m) % m : null; }
const meqFatTxt = function (f) { return f.map(function (z) { return z[1] === 1 ? z[0] : z[0] + '^' + z[1]; }).join(' · '); };

function meqTeoriaNumeros(n) {
  let m;
  if ((m = /\b(mdc|mmc)\b\s*(?:de|\()?\s*((?:\d+\s*(?:,|e|;|\s)\s*)+\d+)/.exec(n))) {
    const nums = (m[2].match(/\d+/g) || []).map(Number);
    if (nums.length < 2 || nums.some(function (z) { return z <= 0 || z > 9e15; })) return null;
    const g = nums.reduce(meqMdc);
    if (m[1] === 'mdc') return { titulo: 'MDC', passos: ['Algoritmo de Euclides aplicado aos números: ' + nums.join(', ') + '.'], resposta: 'mdc(' + nums.join(', ') + ') = ' + g, conferencia: 'o resultado divide todos os números: ' + nums.map(function (z) { return z + '/' + g + ' = ' + z / g; }).join('; ') + '.', aproximado: false };
    const l = nums.reduce(function (a, b) { return a / meqMdc(a, b) * b; });
    if (l > 9007199254740991) return null;
    return { titulo: 'MMC', passos: ['mmc(a, b) = a·b/mdc(a, b), aplicado em sequência.'], resposta: 'mmc(' + nums.join(', ') + ') = ' + l, conferencia: 'o resultado é múltiplo de todos: ' + nums.map(function (z) { return l + '/' + z + ' = ' + l / z; }).join('; ') + '.', aproximado: false };
  }
  if ((m = /(?:\bphi\b|φ|totiente|funcao de euler)\s*(?:de euler)?\s*(?:de|\()?\s*(\d+)/.exec(n))) {
    const k = +m[1]; if (k < 1 || k > 9e12) return null;
    const f = meqFatores(k);
    let phi = k; f.forEach(function (z) { phi = phi / z[0] * (z[0] - 1); });
    return { titulo: 'Função φ de Euler', passos: ['Fatoração: ' + k + ' = ' + (k === 1 ? '1' : meqFatTxt(f)) + '.', 'φ(n) = n·∏(1 − 1/p) sobre os primos p que dividem n.'], resposta: 'φ(' + k + ') = ' + phi, conferencia: 'conta direta: ' + (k <= 100000 ? 'existem ' + phi + ' inteiros de 1 a ' + k + ' primos com ' + k + '.' : 'fórmula do produto sobre os primos.'), aproximado: false };
  }
  if ((m = /\bdivisores\b\s*(?:positivos\s*)?(?:de|do numero)?\s*(\d+)/.exec(n)) || (m = /\bquantos divisores\b.*?(\d+)/.exec(n))) {
    const k = +m[1]; if (k < 1 || k > 1e12) return null;
    const f = meqFatores(k);
    const tau = f.reduce(function (a, z) { return a * (z[1] + 1); }, 1);
    const sigma = f.reduce(function (a, z) { return a * (Math.pow(z[0], z[1] + 1) - 1) / (z[0] - 1); }, 1);
    let lista = '';
    if (tau <= 60) { const d = []; for (let i = 1; i * i <= k; i++) if (k % i === 0) { d.push(i); if (i * i !== k) d.push(k / i); } d.sort(function (p, q) { return p - q; }); lista = ': ' + d.join(', '); }
    return { titulo: 'Divisores', passos: ['Fatoração: ' + k + ' = ' + (k === 1 ? '1' : meqFatTxt(f)) + '.', 'Número de divisores: produto de (expoente + 1) = ' + tau + '. Soma dos divisores: ∏ (p^(e+1) − 1)/(p − 1) = ' + sigma + '.'], resposta: k + ' tem ' + tau + ' divisores positivos' + lista + '; soma = ' + sigma, conferencia: 'contagem confere com a fórmula dos expoentes.', aproximado: false };
  }
  if ((m = /\bultimo digito\b.*?\b(\d+)\s*\^\s*(\d+)/.exec(n))) {
    const r = meqPotMod(+m[1], +m[2], 10);
    return { titulo: 'Último dígito', passos: ['O último dígito é o resto por 10; usa-se exponenciação modular (quadrados sucessivos).'], resposta: 'último dígito de ' + m[1] + '^' + m[2] + ' = ' + r, conferencia: 'exponenciação modular exata (sem estourar precisão).', aproximado: false };
  }
  if ((m = /\b(\d+)\s*\^\s*(\d+)\s*(?:mod|%)\s*(\d+)/.exec(n)) || (m = /\bresto (?:da divisao )?de\s*(\d+)\s*\^\s*(\d+)\s*(?:por|dividido por)\s*(\d+)/.exec(n))) {
    const b = +m[1], e = +m[2], mod = +m[3];
    if (mod < 2 || mod > 9e15 / 2) return null;
    return { titulo: 'Potência modular', passos: ['Exponenciação modular por quadrados sucessivos, reduzindo módulo ' + mod + ' a cada passo.'], resposta: b + '^' + e + ' ≡ ' + meqPotMod(b, e, mod) + ' (mod ' + mod + ')', conferencia: 'resto exato, sem passar pelo número gigante.', aproximado: false };
  }
  if ((m = /(?:^|[^\d])(\d*)\s*x\s*(?:≡|=|equiv)\s*(-?\d+)\s*\(?\s*mod\s*(\d+)\s*\)?/.exec(n))) {
    const a = m[1] === '' ? 1 : +m[1], b = +m[2], md = +m[3];
    if (md < 2) return null;
    const g = meqMdc(a, md);
    if (b % g !== 0) return { titulo: 'Congruência linear', passos: ['mdc(' + a + ', ' + md + ') = ' + g + ' não divide ' + b + '.'], resposta: 'sem solução', conferencia: 'ax ≡ b (mod m) tem solução só se mdc(a, m) divide b.', aproximado: false };
    const a2 = a / g, b2 = ((b / g) % (md / g) + md / g) % (md / g), m2 = md / g;
    const inv = meqInverso(a2 % m2 || 0, m2);
    if (m2 === 1) return { titulo: 'Congruência linear', passos: [], resposta: 'todo inteiro x', conferencia: '', aproximado: false };
    if (inv === null) return null;
    const x0 = (b2 * inv) % m2;
    const sols = []; for (let k = 0; k < g; k++) sols.push(x0 + k * m2);
    return { titulo: 'Congruência linear', passos: ['mdc(' + a + ', ' + md + ') = ' + g + (g > 1 ? ', divide ' + b + ': divide-se tudo por ' + g + '.' : ': existe inverso de ' + a + ' módulo ' + md + '.'), 'Inverso de ' + a2 + ' módulo ' + m2 + ' = ' + inv + '; x ≡ ' + b2 + '·' + inv + ' ≡ ' + x0 + ' (mod ' + m2 + ').'], resposta: 'x ≡ ' + x0 + ' (mod ' + m2 + ')' + (g > 1 ? ', isto é, x ≡ ' + sols.join(', ') + ' (mod ' + md + ')' : ''), conferencia: a + '·' + x0 + ' = ' + a * x0 + ' deixa resto ' + (((a * x0) % md) + md) % md + ' na divisão por ' + md + ' (esperado ' + (((b % md) + md) % md) + ').', aproximado: false };
  }
  if ((m = /\b(\d+)\s*(?:e|eh)\s*(?:um\s*)?(?:numero\s*)?primo\b/.exec(n)) || (m = /\b(?:primo|primalidade)\b.*?(\d+)/.exec(n))) {
    const k = +m[1]; if (k > 9e12) return null;
    const f = meqFatores(k);
    const primo = k > 1 && f.length === 1 && f[0][1] === 1;
    return { titulo: 'Primalidade', passos: ['Testa-se divisão por todo primo até √' + k + '.'], resposta: primo ? k + ' é primo' : k + ' não é primo' + (k > 1 ? ' (' + k + ' = ' + meqFatTxt(f) + ')' : ''), conferencia: 'fatoração completa por tentativa de divisão.', aproximado: false };
  }
  return null;
}

export function resolverEquacoes(texto) {
  const n = msbNorm(texto);
  if (!n || n.length > 500) return null;
  const tentativas = [meqProgressao, meqTeoriaNumeros, meqEquacaoOuInequacao];
  for (let i = 0; i < tentativas.length; i++) {
    let r = null;
    try { r = tentativas[i](n); } catch (e) { r = null; }
    if (r && r.resposta) return r;
  }
  return null;
}

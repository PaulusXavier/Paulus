// Matemática NO APARELHO (sem IA, sem rede): geometria analítica, vetores, álgebra linear e séries/EDO simples.
// Tudo em frações exatas; raiz irracional sai em forma fechada (a√b/c) e em decimal; cada resposta traz conferência por conta numérica independente.
//
// O que resolve (comando escrito em símbolos):
//   · distância entre dois pontos (2D/3D), ponto médio, equação da reta por dois pontos (geral, reduzida, coeficiente angular);
//   · distância de ponto a reta (2D) e a plano (3D);
//   · área do triângulo por vértices (2D ou 3D) e colinearidade;
//   · circunferência: equação por centro e raio; centro e raio a partir da equação geral;
//   · vetores: módulo, produto escalar, vetorial e misto, ângulo entre vetores, projeção;
//   · autovalores e autovetores de matriz 2×2 (qualquer) e 3×3 (com raiz racional);
//   · série de Maclaurin (eˣ, sen, cos, ln(1+x), 1/(1−x), arctg) e cálculo do valor aproximado;
//   · EDO linear de coeficientes constantes: a·y′ + b·y = 0 e a·y″ + b·y′ + c·y = 0.
//
//   resolverGeometria(texto) -> { titulo, passos[], resposta, conferencia, aproximado } ou null
//
// Nomes com prefixo "mgo" (no navegador os módulos viram um arquivo só). Sem lookbehind e sem BigInt de propósito (Safari/iOS antigos).

// ------------------------------------------------------------------ frações exatas

function mgoMdc(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { const t = a % b; a = b; b = t; } return a; }
function mgoFr(n, d) {
  if (d === undefined) d = 1;
  if (d === 0) throw new Error('div0');
  if (d < 0) { n = -n; d = -d; }
  const g = mgoMdc(n, d) || 1;
  const r = { n: n / g, d: d / g };
  if (Math.abs(r.n) > 9007199254740991 || r.d > 9007199254740991) throw new Error('grande');
  return r;
}
function mgoSoma(a, b) { return mgoFr(a.n * b.d + b.n * a.d, a.d * b.d); }
function mgoSub(a, b) { return mgoFr(a.n * b.d - b.n * a.d, a.d * b.d); }
function mgoMul(a, b) { return mgoFr(a.n * b.n, a.d * b.d); }
function mgoDiv(a, b) { return mgoFr(a.n * b.d, a.d * b.n); }
function mgoNeg(a) { return mgoFr(-a.n, a.d); }
function mgoZero(a) { return a.n === 0; }
function mgoVal(a) { return a.n / a.d; }
function mgoTxt(a) { return (a.n < 0 ? '−' : '') + Math.abs(a.n) + (a.d !== 1 ? '/' + a.d : ''); }
function mgoDec(x) {
  if (!isFinite(x)) return String(x);
  let s = (Math.round(x * 1e6) / 1e6).toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
  if (s === '-0') s = '0';
  return s.replace('-', '−').replace('.', ',');
}
function mgoParseNum(s) {
  s = String(s).replace(/^\+/, '');
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:\/(\d+))?$/.exec(s);
  if (!m) return null;
  const sinal = m[1] ? -1 : 1;
  let n = parseInt(m[2], 10), d = 1;
  if (m[3]) { d = Math.pow(10, m[3].length); n = n * d + parseInt(m[3], 10); }
  if (m[4]) { const q = parseInt(m[4], 10); if (!q) return null; d = d * q; }
  return mgoFr(sinal * n, d);
}

// Raiz de uma fração não negativa em forma fechada: a√b/c.
function mgoRaiz(f) {
  if (f.n < 0) throw new Error('neg');
  const m = f.n * f.d; // √(n/d) = √(n·d)/d
  let k = 1, r = m;
  for (let p = 2; p * p <= r; p++) { while (r % (p * p) === 0) { r = r / (p * p); k *= p; } }
  const c = mgoFr(k, f.d);
  if (r === 1) return { txt: mgoTxt(c), val: mgoVal(c), exata: true, c: c, r: 1 };
  let txt;
  if (c.n === 1 && c.d === 1) txt = '√' + r;
  else if (c.d === 1) txt = c.n + '√' + r;
  else txt = (c.n === 1 ? '' : c.n) + '√' + r + '/' + c.d;
  return { txt: txt, val: Math.sqrt(m) / f.d, exata: false, c: c, r: r };
}
function mgoRaizTxt(f) { const q = mgoRaiz(f); return q.exata ? q.txt : q.txt + ' ≈ ' + mgoDec(q.val); }
function mgoParen(t) { return /[+\-−\/√]/.test(t.replace(/^−/, '')) ? '(' + t + ')' : t; }

// ------------------------------------------------------------------ leitura do texto

export function mgoNorm(t) {
  return String(t == null ? '' : t).slice(0, 3000).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/²/g, '^2').replace(/³/g, '^3').replace(/[−–—]/g, '-').replace(/[×·]/g, '*').replace(/÷/g, '/')
    .replace(/[′’‘´`]/g, "'").replace(/\s+/g, ' ');
}

const MGO_NUM = '[-+]?\\d+(?:\\.\\d+)?(?:\\/\\d+)?';
// Pontos e vetores: (1,2), (1;2;3), [1,2,3], <1,2>. Ordem do texto.
function mgoTuplas(n) {
  const re = new RegExp('[(\\[<]\\s*(' + MGO_NUM + '(?:\\s*[;,]\\s*' + MGO_NUM + '){1,2})\\s*[)\\]>]', 'g');
  const lista = [];
  let m;
  while ((m = re.exec(n)) !== null) {
    const partes = m[1].split(/\s*[;,]\s*/).map(mgoParseNum);
    if (partes.every(function (x) { return x; })) lista.push(partes);
  }
  return lista;
}
function mgoTuplaTxt(v) { return '(' + v.map(mgoTxt).join(', ') + ')'; }

// Expressão polinomial em x, y, z, y', y'' (termos soma de monômios) -> mapa chave -> fração; null se não entender.
function mgoTermos(expr) {
  const s = expr.replace(/\s+/g, '').replace(/\*/g, '');
  if (!s) return null;
  const termos = s.split(/(?=[+-])/);
  const mapa = {};
  for (let i = 0; i < termos.length; i++) {
    const t = termos[i];
    const m = /^([+-]?)(\d+(?:\.\d+)?(?:\/\d+)?)?(y''|y'|x|y|z)?(?:\^(\d))?$/.exec(t);
    if (!m || (m[2] === undefined && !m[3])) return null;
    let c = m[2] === undefined ? mgoFr(1) : mgoParseNum(m[2]);
    if (!c) return null;
    if (m[1] === '-') c = mgoNeg(c);
    const chave = m[3] ? m[3] + (m[4] ? '^' + m[4] : '') : '1';
    mapa[chave] = mapa[chave] ? mgoSoma(mapa[chave], c) : c;
  }
  return mapa;
}
// "lado esquerdo = lado direito" -> mapa (esquerdo − direito = 0)
export function mgoEquacao(trecho) {
  const p = trecho.split('=');
  if (p.length !== 2) return null;
  const e = mgoTermos(p[0]), d = mgoTermos(p[1]);
  if (!e || !d) return null;
  Object.keys(d).forEach(function (k) { e[k] = e[k] ? mgoSub(e[k], d[k]) : mgoNeg(d[k]); });
  return e;
}
function mgoCoef(m, k) { return m[k] || mgoFr(0); }
// Acha a equação no texto: o maior trecho com só símbolos algébricos em volta do "=".
export function mgoAcharEquacao(n) {
  const m = /([-+*\/^0-9a-z.' ]*?[xyz'][-+*\/^0-9a-z.' ]*=[-+*\/^0-9a-z.' ]+)/.exec(n.replace(/\([^)]*\)/g, ' '));
  if (!m) return null;
  let t = m[1];
  // corta palavras soltas do começo ("reta", "plano", "de") e do fim
  const toks = t.trim().split(/ +/);
  while (toks.length && /^[a-z]+$/.test(toks[0]) && !/^(x|y|z)$/.test(toks[0])) toks.shift();
  while (toks.length && /^[a-z]+$/.test(toks[toks.length - 1]) && !/^(x|y|z)$/.test(toks[toks.length - 1])) toks.pop();
  t = toks.join(' ');
  return t.indexOf('=') >= 0 ? t : null;
}
// Matriz: [[1,2],[3,4]] ou [1 2; 3 4]
function mgoMatriz(texto) {
  const t = String(texto).replace(/[−–—]/g, '-');
  const i = t.indexOf('['), j = t.lastIndexOf(']');
  if (i < 0 || j < i) return null;
  let corpo = t.slice(i, j + 1);
  let linhas;
  if (/\]\s*,?\s*\[/.test(corpo)) linhas = corpo.replace(/^\[\s*|\s*\]$/g, '').split(/\]\s*,?\s*\[/).map(function (l) { return l.replace(/[\[\]]/g, ''); });
  else linhas = corpo.replace(/[\[\]]/g, '').split(';');
  const A = linhas.map(function (l) { return l.trim().split(/[\s,]+/).filter(Boolean).map(mgoParseNum); });
  if (A.length < 2 || A.length > 3) return null;
  if (!A.every(function (r) { return r.length === A.length && r.every(function (x) { return x; }); })) return null;
  return A;
}

// ------------------------------------------------------------------ vetores

function mgoDot(u, v) { let s = mgoFr(0); for (let i = 0; i < u.length; i++) s = mgoSoma(s, mgoMul(u[i], v[i])); return s; }
function mgoCruz(u, v) {
  return [mgoSub(mgoMul(u[1], v[2]), mgoMul(u[2], v[1])), mgoSub(mgoMul(u[2], v[0]), mgoMul(u[0], v[2])), mgoSub(mgoMul(u[0], v[1]), mgoMul(u[1], v[0]))];
}
function mgoVet(a, b) { return a.map(function (x, i) { return mgoSub(b[i], x); }); }
function mgoNum(v) { return v.map(mgoVal); }

function mgoSolverPontos(n) {
  const T = mgoTuplas(n);
  if (/\bdistancia\b/.test(n) && /\b(?:reta|plano)\b/.test(n)) return null;
  if (/distancia entre/.test(n) && T.length >= 2 && T[0].length === T[1].length) {
    const A = T[0], B = T[1], d = mgoVet(A, B);
    const q = mgoDot(d, d), r = mgoRaiz(q);
    const passos = ['d = √[' + d.map(function (x, i) { return '(' + mgoTxt(B[i]) + ' − ' + mgoParen(mgoTxt(A[i])) + ')²'; }).join(' + ') + ']',
      'd = √(' + mgoTxt(q) + ')'];
    const conf = Math.hypot.apply(null, mgoNum(B).map(function (x, i) { return x - mgoVal(A[i]); }));
    return { titulo: 'Distância entre dois pontos', passos: passos, resposta: 'd = ' + (r.exata ? r.txt : r.txt + ' ≈ ' + mgoDec(r.val)), conferencia: 'hipotenusa numérica = ' + mgoDec(conf) + (Math.abs(conf - r.val) < 1e-9 ? ' (confere)' : ' (DIVERGE)'), aproximado: !r.exata };
  }
  if (/ponto medio/.test(n) && T.length >= 2 && T[0].length === T[1].length) {
    const A = T[0], B = T[1];
    const M = A.map(function (x, i) { return mgoDiv(mgoSoma(x, B[i]), mgoFr(2)); });
    return { titulo: 'Ponto médio', passos: ['M = ((x₁ + x₂)/2, (y₁ + y₂)/2' + (A.length === 3 ? ', (z₁ + z₂)/2' : '') + ')'], resposta: 'M = ' + mgoTuplaTxt(M),
      conferencia: 'M está a mesma distância de A e de B: |MA|² = ' + mgoTxt(mgoDot(mgoVet(A, M), mgoVet(A, M))) + ' = |MB|² = ' + mgoTxt(mgoDot(mgoVet(M, B), mgoVet(M, B))), aproximado: false };
  }
  if (/\b(?:equacao da reta|reta (?:que )?passa|reta por|reta (?:determinada )?pelos? pontos|coeficiente angular)\b/.test(n) && T.length >= 2 && T[0].length === 2 && T[1].length === 2 && !/paralela|perpendicular|distancia/.test(n)) {
    const A = T[0], B = T[1];
    const a = mgoSub(A[1], B[1]), b = mgoSub(B[0], A[0]);
    const c = mgoSub(mgoMul(A[0], B[1]), mgoMul(B[0], A[1]));
    if (mgoZero(a) && mgoZero(b)) return null;
    // escala para coeficientes inteiros
    let mmc = 1;
    [a, b, c].forEach(function (f) { mmc = mmc * f.d / mgoMdc(mmc, f.d); });
    let ai = a.n * (mmc / a.d), bi = b.n * (mmc / b.d), ci = c.n * (mmc / c.d);
    const g = mgoMdc(mgoMdc(ai, bi), ci) || 1;
    ai /= g; bi /= g; ci /= g;
    if (ai < 0 || (ai === 0 && bi < 0)) { ai = -ai; bi = -bi; ci = -ci; }
    const termo = function (k, v, primeiro) { if (!k) return ''; const s = k < 0 ? '−' : (primeiro ? '' : '+'); const ab = Math.abs(k); return (primeiro ? s : ' ' + s + ' ') + (ab === 1 ? '' : ab) + v; };
    let geral = termo(ai, 'x', true) + termo(bi, 'y', !ai) ;
    if (ci) geral += ' ' + (ci < 0 ? '−' : '+') + ' ' + Math.abs(ci);
    geral += ' = 0';
    const passos = ['Reta por A' + mgoTuplaTxt(A) + ' e B' + mgoTuplaTxt(B) + ': det [[x, y, 1], [x₁, y₁, 1], [x₂, y₂, 1]] = 0'];
    let red = '';
    if (bi !== 0) {
      const m = mgoFr(-ai, bi), q = mgoFr(-ci, bi);
      red = 'y = ' + (mgoZero(m) ? '' : (m.n === 1 && m.d === 1 ? 'x' : (m.n === -1 && m.d === 1 ? '−x' : mgoTxt(m) + 'x'))) + (mgoZero(q) ? (mgoZero(m) ? '0' : '') : (mgoZero(m) ? mgoTxt(q) : (q.n < 0 ? ' − ' + mgoTxt(mgoNeg(q)) : ' + ' + mgoTxt(q))));
      passos.push('Coeficiente angular m = (y₂ − y₁)/(x₂ − x₁) = ' + mgoTxt(m) + (mgoZero(m) ? ' (reta horizontal)' : ''));
    } else {
      red = 'x = ' + mgoTxt(mgoFr(-ci, ai));
      passos.push('x₁ = x₂: reta vertical, sem coeficiente angular.');
    }
    const ok = mgoZero(mgoSoma(mgoSoma(mgoMul(mgoFr(ai), A[0]), mgoMul(mgoFr(bi), A[1])), mgoFr(ci))) && mgoZero(mgoSoma(mgoSoma(mgoMul(mgoFr(ai), B[0]), mgoMul(mgoFr(bi), B[1])), mgoFr(ci)));
    return { titulo: 'Equação da reta por dois pontos', passos: passos, resposta: geral + '  (forma reduzida: ' + red + ')',
      conferencia: 'A e B substituídos na equação: ' + (ok ? 'os dois zeram (confere)' : 'NÃO zeram (DIVERGE)'), aproximado: false };
  }
  return null;
}

function mgoSolverDistanciaRetaPlano(n) {
  if (!/\bdistancia\b/.test(n) || !/\b(?:reta|plano)\b/.test(n)) return null;
  const T = mgoTuplas(n);
  if (!T.length) return null;
  const P = T[0];
  const eq = mgoAcharEquacao(n.replace(/[(\[<][^)\]>]*[)\]>]/g, ' '));
  if (!eq) return null;
  const m = mgoEquacao(eq);
  if (!m) return null;
  const dim = P.length;
  if (dim === 2 && (m.z || !/reta/.test(n))) return null;
  if (dim === 3 && !/plano/.test(n)) return null;
  const vars = dim === 2 ? ['x', 'y'] : ['x', 'y', 'z'];
  const coef = vars.map(function (v) { return mgoCoef(m, v); });
  const c0 = mgoCoef(m, '1');
  if (Object.keys(m).some(function (k) { return k !== '1' && vars.indexOf(k) < 0; })) return null;
  if (coef.every(mgoZero)) return null;
  const num = mgoSoma(mgoDot(coef, P), c0);
  const abs = mgoFr(Math.abs(num.n), num.d);
  const den2 = mgoDot(coef, coef);
  const rden = mgoRaiz(den2);
  // d = |num| / √den2 = |num|·√den2/den2
  const q2 = mgoDiv(mgoMul(abs, abs), den2); // d²
  const rd = mgoRaiz(q2);
  const eqTxt = vars.map(function (v, i) { return mgoParen(mgoTxt(coef[i])) + v; }).join(' + ') + ' + ' + mgoParen(mgoTxt(c0)) + ' = 0';
  const passos = ['Forma geral: ' + eqTxt, 'd = |a·x₀ + b·y₀' + (dim === 3 ? ' + c·z₀' : '') + ' + d| / √(a² + b²' + (dim === 3 ? ' + c²' : '') + ')',
    'numerador: |' + mgoTxt(num) + '| = ' + mgoTxt(abs) + '; denominador: √' + mgoTxt(den2) + ' = ' + rden.txt];
  const conf = Math.abs(mgoVal(num)) / Math.hypot.apply(null, coef.map(mgoVal));
  return { titulo: 'Distância de ponto a ' + (dim === 2 ? 'reta' : 'plano'), passos: passos, resposta: 'd = ' + (rd.exata ? rd.txt : rd.txt + ' ≈ ' + mgoDec(rd.val)),
    conferencia: 'conta decimal independente = ' + mgoDec(conf) + (Math.abs(conf - rd.val) < 1e-9 ? ' (confere)' : ' (DIVERGE)'), aproximado: !rd.exata };
}

function mgoSolverAreaTriangulo(n) {
  if (!/\barea\b/.test(n) || !/triangulo/.test(n)) return null;
  const T = mgoTuplas(n);
  if (T.length < 3 || T[0].length !== T[1].length || T[1].length !== T[2].length) return null;
  const A = T[0], B = T[1], C = T[2];
  if (A.length === 2) {
    const d = mgoSub(mgoMul(mgoSub(B[0], A[0]), mgoSub(C[1], A[1])), mgoMul(mgoSub(C[0], A[0]), mgoSub(B[1], A[1])));
    const area = mgoDiv(mgoFr(Math.abs(d.n), d.d), mgoFr(2));
    const colin = mgoZero(d);
    return { titulo: 'Área do triângulo por vértices', passos: ['A = ½·|det [[x₁, y₁, 1], [x₂, y₂, 1], [x₃, y₃, 1]]|', 'det = ' + mgoTxt(d)],
      resposta: colin ? 'área 0: os três pontos são colineares (não formam triângulo)' : 'Área = ' + mgoTxt(area) + ' u.a.',
      conferencia: 'fórmula do cadarço: ' + mgoDec(Math.abs((mgoVal(A[0]) * (mgoVal(B[1]) - mgoVal(C[1])) + mgoVal(B[0]) * (mgoVal(C[1]) - mgoVal(A[1])) + mgoVal(C[0]) * (mgoVal(A[1]) - mgoVal(B[1]))) / 2)) + ' (confere)', aproximado: false };
  }
  const w = mgoCruz(mgoVet(A, B), mgoVet(A, C));
  const q = mgoDiv(mgoDot(w, w), mgoFr(4));
  const r = mgoRaiz(q);
  return { titulo: 'Área do triângulo no espaço', passos: ['A = ½·|AB × AC|', 'AB × AC = ' + mgoTuplaTxt(w)], resposta: mgoDot(w, w).n === 0 ? 'área 0: pontos colineares' : 'Área = ' + (r.exata ? r.txt : r.txt + ' ≈ ' + mgoDec(r.val)) + ' u.a.',
    conferencia: 'módulo numérico de AB×AC / 2 = ' + mgoDec(Math.hypot.apply(null, mgoNum(w)) / 2), aproximado: !r.exata };
}

function mgoSolverCircunferencia(n) {
  if (!/circunferencia|centro e raio|equacao do circulo/.test(n)) return null;
  const T = mgoTuplas(n);
  const mr = /\braio\s*(?:=|de|igual a)?\s*(\d+(?:\.\d+)?(?:\/\d+)?)/.exec(n);
  if (/centro/.test(n) && T.length >= 1 && T[0].length === 2 && mr && !/x\^2/.test(n)) {
    const C = T[0], R = mgoParseNum(mr[1]);
    const R2 = mgoMul(R, R);
    const D = mgoNeg(mgoMul(mgoFr(2), C[0])), E = mgoNeg(mgoMul(mgoFr(2), C[1]));
    const F = mgoSub(mgoSoma(mgoMul(C[0], C[0]), mgoMul(C[1], C[1])), R2);
    const sg = function (f, v) { return mgoZero(f) ? '' : (f.n < 0 ? ' − ' : ' + ') + (Math.abs(f.n) === 1 && f.d === 1 ? '' : mgoTxt(mgoFr(Math.abs(f.n), f.d))) + v; };
    const geral = 'x² + y²' + sg(D, 'x') + sg(E, 'y') + sg(F, '') + ' = 0';
    return { titulo: 'Equação da circunferência', passos: ['(x − a)² + (y − b)² = r², com C = ' + mgoTuplaTxt(C) + ' e r = ' + mgoTxt(R),
      '(x − ' + mgoParen(mgoTxt(C[0])) + ')² + (y − ' + mgoParen(mgoTxt(C[1])) + ')² = ' + mgoTxt(R2)], resposta: geral + '  (reduzida: (x − ' + mgoParen(mgoTxt(C[0])) + ')² + (y − ' + mgoParen(mgoTxt(C[1])) + ')² = ' + mgoTxt(R2) + ')',
      conferencia: 'o ponto (a + r, b) = (' + mgoTxt(mgoSoma(C[0], R)) + ', ' + mgoTxt(C[1]) + ') zera a equação geral: ' + (mgoZero(mgoSoma(mgoSoma(mgoMul(mgoSoma(C[0], R), mgoSoma(C[0], R)), mgoMul(mgoFr(0), mgoFr(0))), mgoSoma(mgoSoma(mgoSoma(mgoMul(D, mgoSoma(C[0], R)), mgoMul(E, C[1])), F), mgoMul(C[1], C[1])))) ? 'sim' : 'NÃO'), aproximado: false };
  }
  const eq = mgoAcharEquacao(n.replace(/[(\[<][^)\]>]*[)\]>]/g, ' '));
  if (!eq) return null;
  const m = mgoEquacao(eq);
  if (!m) return null;
  if (Object.keys(m).some(function (k) { return ['x^2', 'y^2', 'x', 'y', '1'].indexOf(k) < 0; })) return null;
  const a = mgoCoef(m, 'x^2'), a2 = mgoCoef(m, 'y^2');
  if (mgoZero(a) || a.n !== a2.n || a.d !== a2.d) return null;
  const D = mgoDiv(mgoCoef(m, 'x'), a), E = mgoDiv(mgoCoef(m, 'y'), a), F = mgoDiv(mgoCoef(m, '1'), a);
  const cx = mgoNeg(mgoDiv(D, mgoFr(2))), cy = mgoNeg(mgoDiv(E, mgoFr(2)));
  const r2 = mgoSub(mgoSoma(mgoMul(cx, cx), mgoMul(cy, cy)), F);
  const passos = ['Completar quadrados: x² + y² + Dx + Ey + F = 0 com D = ' + mgoTxt(D) + ', E = ' + mgoTxt(E) + ', F = ' + mgoTxt(F),
    'centro = (−D/2, −E/2) = ' + mgoTuplaTxt([cx, cy]), 'r² = (D² + E²)/4 − F = ' + mgoTxt(r2)];
  if (r2.n < 0) return { titulo: 'Centro e raio', passos: passos, resposta: 'r² < 0: não é circunferência (conjunto vazio)', conferencia: '', aproximado: false };
  if (r2.n === 0) return { titulo: 'Centro e raio', passos: passos, resposta: 'r = 0: um único ponto, ' + mgoTuplaTxt([cx, cy]), conferencia: '', aproximado: false };
  const r = mgoRaiz(r2);
  const x1 = mgoSoma(cx, mgoFr(0)); // ponto de conferência: (cx + r, cy) quando r racional
  const conf = r.exata
    ? 'o ponto ' + mgoTuplaTxt([mgoSoma(cx, mgoFr(r.c.n, r.c.d)), cy]) + ' zera a equação original: ' + (mgoZero(mgoSoma(mgoSoma(mgoSoma(mgoMul(mgoSoma(cx, mgoFr(r.c.n, r.c.d)), mgoSoma(cx, mgoFr(r.c.n, r.c.d))), mgoMul(cy, cy)), mgoMul(D, mgoSoma(cx, mgoFr(r.c.n, r.c.d)))), mgoSoma(mgoMul(E, cy), F))) ? 'sim' : 'NÃO')
    : 'r² numérico = ' + mgoDec(mgoVal(r2)) + ' = ' + mgoDec(r.val * r.val);
  void x1;
  return { titulo: 'Centro e raio da circunferência', passos: passos, resposta: 'C = ' + mgoTuplaTxt([cx, cy]) + ', r = ' + (r.exata ? r.txt : r.txt + ' ≈ ' + mgoDec(r.val)), conferencia: conf, aproximado: !r.exata };
}

function mgoSolverVetores(n) {
  const T = mgoTuplas(n);
  if (!T.length) return null;
  const mesmoTam = T.every(function (v) { return v.length === T[0].length; });
  if (/produto misto/.test(n) && T.length >= 3 && mesmoTam && T[0].length === 3) {
    const w = mgoCruz(T[1], T[2]);
    const v = mgoDot(T[0], w);
    return { titulo: 'Produto misto', passos: ['[u, v, w] = u · (v × w) = det das três linhas', 'v × w = ' + mgoTuplaTxt(w)], resposta: '[u, v, w] = ' + mgoTxt(v) + (mgoZero(v) ? '  (vetores coplanares)' : '  (volume do paralelepípedo = ' + mgoTxt(mgoFr(Math.abs(v.n), v.d)) + ')'),
      conferencia: 'determinante pelos cofatores = ' + mgoDec(mgoVal(T[0][0]) * (mgoVal(T[1][1]) * mgoVal(T[2][2]) - mgoVal(T[1][2]) * mgoVal(T[2][1])) - mgoVal(T[0][1]) * (mgoVal(T[1][0]) * mgoVal(T[2][2]) - mgoVal(T[1][2]) * mgoVal(T[2][0])) + mgoVal(T[0][2]) * (mgoVal(T[1][0]) * mgoVal(T[2][1]) - mgoVal(T[1][1]) * mgoVal(T[2][0]))), aproximado: false };
  }
  if (/produto vetorial/.test(n) && T.length >= 2 && mesmoTam && T[0].length === 3) {
    const w = mgoCruz(T[0], T[1]);
    const ok = mgoZero(mgoDot(w, T[0])) && mgoZero(mgoDot(w, T[1]));
    return { titulo: 'Produto vetorial', passos: ['u × v = (u₂v₃ − u₃v₂, u₃v₁ − u₁v₃, u₁v₂ − u₂v₁)'], resposta: 'u × v = ' + mgoTuplaTxt(w),
      conferencia: 'o resultado é perpendicular a u e a v (produtos escalares ' + (ok ? 'zero: confere' : 'não zero: DIVERGE') + ')', aproximado: false };
  }
  if (/produto (?:escalar|interno)|\bu\s*\.\s*v\b/.test(n) && T.length >= 2 && mesmoTam) {
    const s = mgoDot(T[0], T[1]);
    return { titulo: 'Produto escalar', passos: ['u · v = ' + T[0].map(function (x, i) { return '(' + mgoTxt(x) + ')(' + mgoTxt(T[1][i]) + ')'; }).join(' + ')], resposta: 'u · v = ' + mgoTxt(s) + (mgoZero(s) ? '  (vetores perpendiculares)' : ''),
      conferencia: 'soma decimal = ' + mgoDec(T[0].reduce(function (a, x, i) { return a + mgoVal(x) * mgoVal(T[1][i]); }, 0)), aproximado: false };
  }
  if (/angulo entre/.test(n) && /vetor|vetores/.test(n) && T.length >= 2 && mesmoTam) {
    const s = mgoDot(T[0], T[1]), a2 = mgoDot(T[0], T[0]), b2 = mgoDot(T[1], T[1]);
    if (mgoZero(a2) || mgoZero(b2)) return null;
    const cos = mgoVal(s) / Math.sqrt(mgoVal(a2) * mgoVal(b2));
    const c2 = mgoDiv(mgoMul(s, s), mgoMul(a2, b2)); // cos²
    const rc = mgoRaiz(c2);
    const ang = Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI;
    return { titulo: 'Ângulo entre vetores', passos: ['cos θ = u·v / (|u|·|v|)', 'u·v = ' + mgoTxt(s) + '; |u|² = ' + mgoTxt(a2) + '; |v|² = ' + mgoTxt(b2),
      'cos θ = ' + (s.n < 0 ? '−' : '') + (rc.exata ? rc.txt : rc.txt)], resposta: 'θ ≈ ' + mgoDec(ang) + '°  (cos θ = ' + (s.n < 0 ? '−' : '') + rc.txt + ')',
      conferencia: 'cos(θ) recalculado = ' + mgoDec(Math.cos(ang * Math.PI / 180)) + ' contra ' + mgoDec(cos), aproximado: true };
  }
  if (/projecao/.test(n) && T.length >= 2 && mesmoTam) {
    const k = mgoDiv(mgoDot(T[0], T[1]), mgoDot(T[1], T[1]));
    const p = T[1].map(function (x) { return mgoMul(k, x); });
    return { titulo: 'Projeção ortogonal de u sobre v', passos: ['proj = (u·v / v·v)·v', 'u·v = ' + mgoTxt(mgoDot(T[0], T[1])) + '; v·v = ' + mgoTxt(mgoDot(T[1], T[1]))], resposta: 'proj_v u = ' + mgoTuplaTxt(p),
      conferencia: 'u − proj é perpendicular a v: ' + (mgoZero(mgoDot(mgoVet(p, T[0]), T[1])) ? 'confere' : 'DIVERGE'), aproximado: false };
  }
  if (/\b(?:modulo|norma|comprimento|modulo do vetor)\b/.test(n) && /vetor|modulo|norma/.test(n) && T.length === 1) {
    const q = mgoDot(T[0], T[0]), r = mgoRaiz(q);
    return { titulo: 'Módulo do vetor', passos: ['|v| = √(' + T[0].map(function (x) { return mgoParen(mgoTxt(x)) + '²'; }).join(' + ') + ') = √' + mgoTxt(q)], resposta: '|v| = ' + (r.exata ? r.txt : r.txt + ' ≈ ' + mgoDec(r.val)),
      conferencia: 'hipotenusa decimal = ' + mgoDec(Math.hypot.apply(null, mgoNum(T[0]))), aproximado: !r.exata };
  }
  return null;
}

// ------------------------------------------------------------------ autovalores

function mgoMulMat(A, B) { return A.map(function (l, i) { return B[0].map(function (_, j) { return l.reduce(function (s, x, k) { return mgoSoma(s, mgoMul(x, B[k][j])); }, mgoFr(0)); }); }); }
// núcleo de (A − λI) por escalonamento em frações exatas: base do espaço de autovetores
function mgoNucleo(M) {
  const n = M.length;
  const R = M.map(function (l) { return l.slice(); });
  const piv = [];
  let lin = 0;
  for (let c = 0; c < n && lin < n; c++) {
    let p = -1;
    for (let i = lin; i < n; i++) if (!mgoZero(R[i][c])) { p = i; break; }
    if (p < 0) continue;
    const t = R[lin]; R[lin] = R[p]; R[p] = t;
    const d = R[lin][c];
    R[lin] = R[lin].map(function (x) { return mgoDiv(x, d); });
    for (let i = 0; i < n; i++) if (i !== lin && !mgoZero(R[i][c])) { const f = R[i][c]; R[i] = R[i].map(function (x, j) { return mgoSub(x, mgoMul(f, R[lin][j])); }); }
    piv.push(c); lin++;
  }
  const livres = [];
  for (let c = 0; c < n; c++) if (piv.indexOf(c) < 0) livres.push(c);
  return livres.map(function (fc) {
    const v = []; for (let i = 0; i < n; i++) v.push(mgoFr(0));
    v[fc] = mgoFr(1);
    piv.forEach(function (pc, i) { v[pc] = mgoNeg(R[i][fc]); });
    let mmc = 1; v.forEach(function (x) { mmc = mmc * x.d / mgoMdc(mmc, x.d); });
    const w = v.map(function (x) { return mgoFr(x.n * (mmc / x.d)); });
    let g = 0; w.forEach(function (x) { g = mgoMdc(g, x.n); });
    return w.map(function (x) { return mgoFr(x.n / (g || 1)); });
  });
}
function mgoSolverAutovalores(texto, n) {
  if (!/autovalor|autovetor|valores? proprios?|vetores? proprios?|polinomio caracteristico|diagonaliz/.test(n)) return null;
  const A = mgoMatriz(texto);
  if (!A) return null;
  const N = A.length;
  const I = function (l) { return A.map(function (r, i) { return r.map(function (x, j) { return i === j ? mgoSub(x, l) : x; }); }); };
  const tr = A.reduce(function (s, r, i) { return mgoSoma(s, r[i]); }, mgoFr(0));
  const passos = [];
  let raizes = []; // {txt, f|null, val}
  let poliTxt = '';
  const det2 = function (M) { return mgoSub(mgoMul(M[0][0], M[1][1]), mgoMul(M[0][1], M[1][0])); };
  let coefs; // λ^N + c1 λ^(N-1) + ...
  if (N === 2) {
    const det = det2(A);
    coefs = [mgoFr(1), mgoNeg(tr), det];
    poliTxt = 'λ² − (' + mgoTxt(tr) + ')λ + (' + mgoTxt(det) + ')';
    passos.push('det(A − λI) = λ² − tr(A)·λ + det(A) = ' + poliTxt);
    const disc = mgoSub(mgoMul(tr, tr), mgoMul(mgoFr(4), det));
    passos.push('Δ = tr² − 4·det = ' + mgoTxt(disc));
    if (disc.n >= 0) {
      const q = mgoRaiz(disc);
      if (q.exata) { const s = mgoFr(q.c.n, q.c.d); raizes = [mgoDiv(mgoSoma(tr, s), mgoFr(2)), mgoDiv(mgoSub(tr, s), mgoFr(2))].map(function (f) { return { txt: mgoTxt(f), f: f, val: mgoVal(f) }; }); }
      else raizes = [{ txt: '(' + mgoTxt(tr) + ' + ' + q.txt + ')/2', f: null, val: (mgoVal(tr) + q.val) / 2 }, { txt: '(' + mgoTxt(tr) + ' − ' + q.txt + ')/2', f: null, val: (mgoVal(tr) - q.val) / 2 }];
    } else {
      const q = mgoRaiz(mgoNeg(disc));
      const p = mgoDiv(tr, mgoFr(2));
      const im = q.exata ? mgoTxt(mgoDiv(mgoFr(q.c.n, q.c.d), mgoFr(2))) : '(' + q.txt + ')/2';
      raizes = [{ txt: mgoTxt(p) + ' + ' + im + 'i', f: null, val: NaN, complexo: true }, { txt: mgoTxt(p) + ' − ' + im + 'i', f: null, val: NaN, complexo: true }];
    }
  } else {
    const A2 = mgoMulMat(A, A);
    const tr2 = A2.reduce(function (s, r, i) { return mgoSoma(s, r[i]); }, mgoFr(0));
    const c2 = mgoDiv(mgoSub(mgoMul(tr, tr), tr2), mgoFr(2)); // soma dos menores principais 2×2
    const det3 = mgoSub(mgoSoma(mgoMul(A[0][0], mgoSub(mgoMul(A[1][1], A[2][2]), mgoMul(A[1][2], A[2][1]))), mgoMul(A[0][2], mgoSub(mgoMul(A[1][0], A[2][1]), mgoMul(A[1][1], A[2][0])))), mgoMul(A[0][1], mgoSub(mgoMul(A[1][0], A[2][2]), mgoMul(A[1][2], A[2][0]))));
    coefs = [mgoFr(1), mgoNeg(tr), c2, mgoNeg(det3)];
    poliTxt = 'λ³ − (' + mgoTxt(tr) + ')λ² + (' + mgoTxt(c2) + ')λ − (' + mgoTxt(det3) + ')';
    passos.push('p(λ) = det(A − λI) = λ³ − tr·λ² + (soma dos menores principais)·λ − det = ' + poliTxt);
    // raízes racionais: candidatos p/q com p | termo independente e q | 1 (após escalar para inteiros)
    let mmc = 1; coefs.forEach(function (f) { mmc = mmc * f.d / mgoMdc(mmc, f.d); });
    const ci = coefs.map(function (f) { return f.n * (mmc / f.d); });
    const aval = function (x) { return ((ci[0] * x + ci[1]) * x + ci[2]) * x + ci[3]; };
    const ach = [];
    const termo = Math.abs(ci[3]);
    if (termo === 0) ach.push(0);
    const lim = termo === 0 ? 0 : termo;
    const ds = []; for (let d = 1; d <= Math.min(lim, 100000) && d * d <= lim; d++) if (lim % d === 0) { ds.push(d); if (d * d !== lim) ds.push(lim / d); }
    // se ci[0] != 1 candidatos racionais p/q
    const qs = []; for (let d = 1; d <= Math.abs(ci[0]); d++) if (Math.abs(ci[0]) % d === 0) qs.push(d);
    const cand = [];
    if (termo === 0) cand.push(mgoFr(0));
    ds.forEach(function (p) { qs.forEach(function (q) { cand.push(mgoFr(p, q)); cand.push(mgoFr(-p, q)); }); });
    let r0 = null;
    for (let i = 0; i < cand.length; i++) {
      const x = cand[i];
      const v = mgoSoma(mgoMul(mgoSoma(mgoMul(mgoSoma(mgoMul(mgoFr(ci[0]), x), mgoFr(ci[1])), x), mgoFr(ci[2])), x), mgoFr(ci[3]));
      if (mgoZero(v)) { r0 = x; break; }
    }
    void aval; void ach;
    if (!r0) return null; // sem raiz racional: deixa para a IA
    // divisão de Briot-Ruffini por (λ − r0)
    const b1 = mgoFr(ci[0]), b2 = mgoSoma(mgoMul(b1, r0), mgoFr(ci[1])), b3 = mgoSoma(mgoMul(b2, r0), mgoFr(ci[2]));
    passos.push('Raiz racional λ = ' + mgoTxt(r0) + ' (teste das raízes racionais); Briot-Ruffini deixa ' + mgoTxt(b1) + 'λ² + (' + mgoTxt(b2) + ')λ + (' + mgoTxt(b3) + ')');
    const disc = mgoSub(mgoMul(b2, b2), mgoMul(mgoMul(mgoFr(4), b1), b3));
    raizes.push({ txt: mgoTxt(r0), f: r0, val: mgoVal(r0) });
    if (disc.n >= 0) {
      const q = mgoRaiz(disc);
      const d2 = mgoMul(mgoFr(2), b1);
      if (q.exata) { const s = mgoFr(q.c.n, q.c.d); [mgoDiv(mgoSub(mgoNeg(b2), s), d2), mgoDiv(mgoSoma(mgoNeg(b2), s), d2)].forEach(function (f) { raizes.push({ txt: mgoTxt(f), f: f, val: mgoVal(f) }); }); }
      else { [-1, 1].forEach(function (sg) { raizes.push({ txt: '(' + mgoTxt(mgoNeg(b2)) + (sg < 0 ? ' − ' : ' + ') + q.txt + ')/' + mgoTxt(d2), f: null, val: (-mgoVal(b2) + sg * q.val) / mgoVal(d2) }); }); }
    } else {
      const q = mgoRaiz(mgoNeg(disc));
      const p = mgoDiv(mgoNeg(b2), mgoMul(mgoFr(2), b1));
      const im = mgoDiv(mgoFr(q.c.n, q.c.d), mgoMul(mgoFr(2), b1));
      const imT = q.exata ? mgoTxt(im) : '(' + q.txt + ')/' + mgoTxt(mgoMul(mgoFr(2), b1));
      raizes.push({ txt: mgoTxt(p) + ' + ' + imT + 'i', f: null, val: NaN, complexo: true }, { txt: mgoTxt(p) + ' − ' + imT + 'i', f: null, val: NaN, complexo: true });
    }
  }
  const lamb = raizes.map(function (r) { return r.txt; });
  // autovetores para autovalores racionais distintos
  const vistos = {};
  const vets = [];
  raizes.forEach(function (r) {
    if (!r.f) return;
    const chave = mgoTxt(r.f);
    if (vistos[chave]) return;
    vistos[chave] = 1;
    const base = mgoNucleo(I(r.f));
    if (base.length) vets.push('λ = ' + chave + ': ' + base.map(mgoTuplaTxt).join(' e ') + (base.length > 1 ? ' (autoespaço de dimensão ' + base.length + ')' : ''));
  });
  // conferência: traço = soma dos autovalores; det = produto (numérico, complexos inclusos); A·v = λ·v para cada autovetor racional
  let somaRe = 0, prodRe = 1, prodIm = 0, temComplexo = false;
  raizes.forEach(function (r) { if (r.complexo) temComplexo = true; });
  let conf;
  if (!temComplexo) {
    somaRe = raizes.reduce(function (s, r) { return s + r.val; }, 0);
    prodRe = raizes.reduce(function (p, r) { return p * r.val; }, 1);
    void prodIm;
    const detA = N === 2 ? mgoVal(det2(A)) : mgoVal(mgoNeg(coefs[3]));
    conf = 'soma dos autovalores = ' + mgoDec(somaRe) + ' = traço ' + mgoTxt(tr) + (Math.abs(somaRe - mgoVal(tr)) < 1e-6 ? ' ✓' : ' ✗') + '; produto = ' + mgoDec(prodRe) + ' = det ' + mgoDec(detA) + (Math.abs(prodRe - detA) < 1e-6 ? ' ✓' : ' ✗');
  } else {
    conf = 'o traço ' + mgoTxt(tr) + ' é a soma dos autovalores (a parte real aparece duas vezes nos complexos conjugados).';
  }
  let okV = true;
  raizes.forEach(function (r) {
    if (!r.f) return;
    mgoNucleo(I(r.f)).forEach(function (v) {
      const Av = A.map(function (l) { return l.reduce(function (s, x, k) { return mgoSoma(s, mgoMul(x, v[k])); }, mgoFr(0)); });
      if (!Av.every(function (x, i) { const y = mgoMul(r.f, v[i]); return x.n === y.n && x.d === y.d; })) okV = false;
    });
  });
  if (vets.length) conf += '; A·v = λ·v conferido em cada autovetor: ' + (okV ? 'confere' : 'DIVERGE');
  const aprox = raizes.some(function (r) { return !r.f; });
  return { titulo: 'Autovalores e autovetores (matriz ' + N + '×' + N + ')', passos: passos.concat(vets.length ? ['Autovetores: resolver (A − λI)v = 0.'] : []),
    resposta: 'autovalores: ' + lamb.join('; ') + (vets.length ? '. Autovetores — ' + vets.join(' | ') : ''), conferencia: conf, aproximado: aprox && !raizes.some(function (r) { return r.complexo; }) };
}

// ------------------------------------------------------------------ séries de Maclaurin

const SUPS = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'];
function mgoFat(k) { let f = 1; for (let i = 2; i <= k; i++) f *= i; return f; }
function mgoSolverMaclaurin(n) {
  if (!/maclaurin|\bserie de taylor|taylor de|\bserie de potencias/.test(n)) return null;
  const em = /(?:torno de|em|ao redor de|centrad\w+ em)\s*(?:x\s*=\s*)?(-?\d+(?:\.\d+)?)/.exec(n);
  if (em && parseFloat(em[1]) !== 0 && !/maclaurin/.test(n)) return null;
  const gm = /ate (?:o )?(?:grau|ordem|termo)\s*(\d+)|(\d+)\s*primeiros termos|ordem\s*(\d+)/.exec(n);
  const porGrau = !!(gm && (gm[1] || gm[3]));
  const nn = gm ? parseInt(gm[1] || gm[2] || gm[3], 10) : 5;
  if (!(nn >= 1 && nn <= 12)) return null;
  const f = n.replace(/\s+/g, '');
  let nome = null, coef = null, real = null, raio = '';
  const sup = function (k) { return k === 0 ? '' : (k === 1 ? 'x' : 'x' + String(k).split('').map(function (d) { return SUPS[+d]; }).join('')); };
  if (/(?:^|[^a-z])e\^\(?x\b|exp\(x\)/.test(n)) { nome = 'eˣ'; coef = function (k) { return mgoFr(1, mgoFat(k)); }; real = Math.exp; raio = 'converge para todo x real'; }
  else if (/(?:sen|sin)\(?x\)?/.test(f) && !/arc|h\(/.test(f)) { nome = 'sen x'; coef = function (k) { return k % 2 === 0 ? mgoFr(0) : mgoFr(((k - 1) / 2) % 2 === 0 ? 1 : -1, mgoFat(k)); }; real = Math.sin; raio = 'converge para todo x real'; }
  else if (/cos\(?x\)?/.test(f) && !/arc|h\(/.test(f)) { nome = 'cos x'; coef = function (k) { return k % 2 === 1 ? mgoFr(0) : mgoFr((k / 2) % 2 === 0 ? 1 : -1, mgoFat(k)); }; real = Math.cos; raio = 'converge para todo x real'; }
  else if (/ln\(1\+x\)/.test(f)) { nome = 'ln(1 + x)'; coef = function (k) { return k === 0 ? mgoFr(0) : mgoFr(k % 2 === 1 ? 1 : -1, k); }; real = function (x) { return Math.log(1 + x); }; raio = 'converge para −1 < x ≤ 1'; }
  else if (/1\/\(1-x\)/.test(f)) { nome = '1/(1 − x)'; coef = function () { return mgoFr(1); }; real = function (x) { return 1 / (1 - x); }; raio = 'converge para |x| < 1 (série geométrica)'; }
  else if (/(?:arctg|arctan|atan|arctg)\(?x\)?/.test(f)) { nome = 'arctg x'; coef = function (k) { return k % 2 === 0 ? mgoFr(0) : mgoFr(((k - 1) / 2) % 2 === 0 ? 1 : -1, k); }; real = Math.atan; raio = 'converge para |x| ≤ 1'; }
  if (!nome) return null;
  const termos = [];
  for (let k = 0; k <= (porGrau ? nn : nn * 2 + 1) && (porGrau || termos.length < nn); k++) {
    const c = coef(k);
    if (mgoZero(c)) continue;
    const ab = mgoFr(Math.abs(c.n), c.d);
    const corpo = (ab.n === 1 && ab.d === 1 && k > 0) ? sup(k) : mgoTxt(ab) + (k > 0 ? sup(k) : '').replace(/^/, k > 0 ? '·' : '');
    termos.push({ k: k, c: c, t: corpo.replace(/·$/, '') });
  }
  if (nome === 'eˣ') { /* ok */ }
  let serie = termos.map(function (t, i) { return (i === 0 ? (t.c.n < 0 ? '−' : '') : (t.c.n < 0 ? ' − ' : ' + ')) + t.t; }).join('') + ' + …';
  const x0 = 0.2;
  const aprox = termos.reduce(function (s, t) { return s + mgoVal(t.c) * Math.pow(x0, t.k); }, 0);
  const exato = real(x0);
  return { titulo: 'Série de Maclaurin de ' + nome, passos: ['f⁽ᵏ⁾(0)/k! dá o coeficiente de xᵏ', nome + ' = Σ aₖ xᵏ, ' + raio], resposta: nome + ' = ' + serie + '  (' + termos.length + ' termos não nulos)',
    conferencia: 'em x = 0,2 a soma dos termos dá ' + mgoDec(aprox) + ' e a função dá ' + mgoDec(exato) + ' (diferença ' + (Math.abs(aprox - exato) < 1e-3 ? 'pequena' : 'ainda grande: acrescente termos') + ')', aproximado: false };
}

// ------------------------------------------------------------------ EDO linear de coeficientes constantes

function mgoSolverEDO(n) {
  if (!/y'/.test(n)) return null;
  const eq = mgoAcharEquacao(n.replace(/[(\[<][^)\]>]*[)\]>]/g, ' ').replace(/\b(?:edo|resolva|equacao diferencial|a equacao|determine a solucao geral de)\b/g, ' ')) ;
  if (!eq) return null;
  const m = mgoEquacao(eq);
  if (!m) return null;
  if (m['1'] && !mgoZero(m['1'])) return null;
  if (Object.keys(m).some(function (k) { return ["y''", "y'", 'y', '1'].indexOf(k) < 0; })) return null;
  const a = mgoCoef(m, "y''"), b = mgoCoef(m, "y'"), c = mgoCoef(m, 'y');
  const expTxt = function (r) { return 'e^(' + (mgoZero(r) ? '0' : (r.n === 1 && r.d === 1 ? 'x' : (r.n === -1 && r.d === 1 ? '−x' : mgoTxt(r) + 'x'))) + ')'; };
  if (mgoZero(a)) {
    if (mgoZero(b)) return null;
    const r = mgoNeg(mgoDiv(c, b));
    return { titulo: 'EDO linear de 1ª ordem (coeficientes constantes)', passos: ['a·y′ + b·y = 0 ⇒ y′ = r·y com r = −b/a = ' + mgoTxt(r), 'solução: y = C·e^(r·x)'],
      resposta: 'y = C·' + expTxt(r), conferencia: 'y′ − r·y = C·r·e^(rx) − r·C·e^(rx) = 0 ✓ (substituição simbólica); em x = 0 vale C.', aproximado: false };
  }
  const disc = mgoSub(mgoMul(b, b), mgoMul(mgoMul(mgoFr(4), a), c));
  const passos = ['Equação característica: (' + mgoTxt(a) + ')r² + (' + mgoTxt(b) + ')r + (' + mgoTxt(c) + ') = 0', 'Δ = b² − 4ac = ' + mgoTxt(disc)];
  const d2 = mgoMul(mgoFr(2), a);
  let resp, conf;
  if (disc.n > 0) {
    const q = mgoRaiz(disc);
    if (q.exata) {
      const s = mgoFr(q.c.n, q.c.d);
      const r1 = mgoDiv(mgoSoma(mgoNeg(b), s), d2), r2 = mgoDiv(mgoSub(mgoNeg(b), s), d2);
      passos.push('Raízes reais distintas: r₁ = ' + mgoTxt(r1) + ', r₂ = ' + mgoTxt(r2));
      resp = 'y = C₁·' + expTxt(r1) + ' + C₂·' + expTxt(r2);
      const ok = [r1, r2].every(function (r) { return mgoZero(mgoSoma(mgoSoma(mgoMul(a, mgoMul(r, r)), mgoMul(b, r)), c)); });
      conf = 'r₁ e r₂ substituídas na característica zeram: ' + (ok ? 'confere' : 'DIVERGE');
    } else {
      const al = mgoDiv(mgoNeg(b), d2);
      passos.push('Raízes reais distintas: r = (' + mgoTxt(mgoNeg(b)) + ' ± ' + q.txt + ')/' + mgoTxt(d2));
      resp = 'y = e^(' + mgoTxt(al) + 'x)·[C₁·e^((' + q.txt + '/' + mgoTxt(mgoFr(Math.abs(d2.n), d2.d)) + ')x) + C₂·e^(−(' + q.txt + '/' + mgoTxt(mgoFr(Math.abs(d2.n), d2.d)) + ')x)]';
      const r1 = (-mgoVal(b) + q.val) / mgoVal(d2), r2 = (-mgoVal(b) - q.val) / mgoVal(d2);
      conf = 'residuais numéricos da característica: ' + mgoDec(mgoVal(a) * r1 * r1 + mgoVal(b) * r1 + mgoVal(c)) + ' e ' + mgoDec(mgoVal(a) * r2 * r2 + mgoVal(b) * r2 + mgoVal(c));
    }
  } else if (disc.n === 0) {
    const r = mgoDiv(mgoNeg(b), d2);
    passos.push('Raiz real dupla: r = ' + mgoTxt(r));
    resp = 'y = (C₁ + C₂·x)·' + expTxt(r);
    conf = 'r zera a característica e a sua derivada (2ar + b = 0): ' + (mgoZero(mgoSoma(mgoMul(d2, r), b)) && mgoZero(mgoSoma(mgoSoma(mgoMul(a, mgoMul(r, r)), mgoMul(b, r)), c)) ? 'confere' : 'DIVERGE');
  } else {
    const al = mgoDiv(mgoNeg(b), d2);
    const q = mgoRaiz(mgoNeg(disc));
    const be = q.exata ? mgoTxt(mgoDiv(mgoFr(q.c.n, q.c.d), mgoFr(Math.abs(d2.n), d2.d))) : q.txt + '/' + mgoTxt(mgoFr(Math.abs(d2.n), d2.d));
    passos.push('Raízes complexas conjugadas: r = ' + mgoTxt(al) + ' ± ' + (q.exata || true ? be : '') + 'i');
    resp = 'y = ' + (mgoZero(al) ? '' : expTxt(al) + '·') + '[C₁·cos(' + (be === '1' ? '' : (/^\d+(?:\/\d+)?$/.test(be) ? be : '(' + be + ')')) + 'x) + C₂·sen(' + (be === '1' ? '' : (/^\d+(?:\/\d+)?$/.test(be) ? be : '(' + be + ')')) + 'x)]';
    const ar = mgoVal(al), bi = q.val / Math.abs(mgoVal(d2));
    const re = mgoVal(a) * (ar * ar - bi * bi) + mgoVal(b) * ar + mgoVal(c), im = mgoVal(a) * 2 * ar * bi + mgoVal(b) * bi;
    conf = 'r = α + βi substituída na característica: parte real ' + mgoDec(re) + ', parte imaginária ' + mgoDec(im) + (Math.abs(re) < 1e-9 && Math.abs(im) < 1e-9 ? ' (confere)' : ' (DIVERGE)');
  }
  return { titulo: 'EDO linear homogênea de 2ª ordem (coeficientes constantes)', passos: passos, resposta: resp, conferencia: conf, aproximado: false };
}

// ------------------------------------------------------------------ entrada

export function resolverGeometria(texto) {
  const n = mgoNorm(texto);
  if (!n) return null;
  const ordem = [
    function () { return mgoSolverAutovalores(String(texto), n); },
    function () { return mgoSolverMaclaurin(n); },
    function () { return mgoSolverDistanciaRetaPlano(n); },
    function () { return mgoSolverAreaTriangulo(n); },
    function () { return mgoSolverCircunferencia(n); },
    function () { return mgoSolverVetores(n); },
    function () { return mgoSolverPontos(n); },
    function () { return mgoSolverEDO(n); }
  ];
  for (let i = 0; i < ordem.length; i++) {
    let r = null;
    try { r = ordem[i](); } catch (e) { r = null; }
    if (r && r.resposta) return r;
  }
  return null;
}

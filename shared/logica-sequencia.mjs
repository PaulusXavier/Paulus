// Sequências lógicas no aparelho (v0.55.0): "Qual o próximo termo de 2, 6, 12, 20, 30?" Sem IA, sem rede, sem gastar cota.
// FONTE ÚNICA: navegador e testes.
//
//   lgsResponder(texto) -> { texto, analise, avisos } ou null (quando a mensagem não é um pedido de sequência)
//
// Números (inteiros, decimais com ponto, frações 1/2), com termo escondido ("2, 4, ?, 16") ou letras ("A, C, E, G"), dias da semana e meses.
// Procura o padrão mais simples que REPRODUZ todos os termos dados: constante, PA, PG, sequências conhecidas (quadrados, cubos, triangulares,
// primos, fatoriais, Fibonacci, potências), polinômio de grau 2 ou 3, Fibonacci generalizada, a(n) = k·a(n−1) + c, operações que se
// alternam e sequências intercaladas. Conta as outras regras que também encaixam e AVISA quando dão termos seguintes diferentes
// (toda sequência finita admite infinitas continuações: a regra mais simples é uma escolha, não uma prova).
// Nomes com prefixo "lgs".

import { LGC_AVISO, lgcSA, lgcMd } from './logica.mjs';

const LGS_TOL = 1e-7;
const LGS_MAX_TERMOS = 30;
const LGS_PRIMOS = (function () { const p = []; for (let n = 2; p.length < 60; n++) { if (p.every(function (q) { return n % q; })) p.push(n); } return p; })();

// ------------------------------------------------------------------ números

const lgsPerto = function (a, b) { return Math.abs(a - b) <= LGS_TOL * Math.max(1, Math.abs(a), Math.abs(b)); };
const lgsInt = function (x) { return lgsPerto(x, Math.round(x)); };
function lgsRacional(x) {
  if (lgsInt(x)) return [Math.round(x), 1];
  for (let q = 2; q <= 720; q++) { const p = Math.round(x * q); if (lgsPerto(p / q, x)) return [p, q]; }
  return null;
}
function lgsFmt(x) {
  if (!isFinite(x)) return '?';
  const r = lgsRacional(x);
  if (r && r[1] === 1) return String(r[0]).replace('-', '−');
  if (r) return (r[0] < 0 ? '−' : '') + Math.abs(r[0]) + '/' + r[1];
  return String(Math.round(x * 1e6) / 1e6).replace('.', ',').replace('-', '−');
}
const lgsFmtP = function (x) { const s = lgsFmt(x); return /^−|\//.test(s) ? '(' + s + ')' : s; };
const lgsGrande = function (x) { return !isFinite(x) || Math.abs(x) > 1e12; };

// ------------------------------------------------------------------ leitura

const LGS_NUM = '[-−]?\\d+(?:\\.\\d+)?(?:/\\d+)?';
const LGS_ITEM = '(?:' + LGS_NUM + '|\\?|_+|…|\\.{3}|\\*)';
const LGS_CORRIDA = new RegExp(LGS_ITEM + '(?:\\s*(?:,|;|→|->|–|—|-|\\s)\\s*' + LGS_ITEM + '){2,}', 'u');
function lgsLerNumeros(texto) {
  const t = String(texto).replace(/(\d)\s*[-–—]\s*(?=\d)/g, '$1, ').replace(/(\d),(?=\d)/g, '$1, ');
  const m = LGS_CORRIDA.exec(t);
  if (!m) return null;
  const itens = m[0].match(new RegExp(LGS_ITEM, 'gu')) || [];
  const termos = itens.map(function (s) {
    if (/^(?:\?|_+|…|\.{3}|\*)$/.test(s)) return null;
    const n = s.replace('−', '-');
    const f = /^(-?\d+)\/(\d+)$/.exec(n);
    return f ? Number(f[1]) / Number(f[2]) : Number(n);
  });
  return { termos: termos, resto: t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length) };
}

// ------------------------------------------------------------------ modelos
// cada modelo recebe conhecidos ([{i, v}], i a partir de 1) e devolve null ou { nome, regra, formula, gen(N) -> array com N termos }

function lgsGerar(f, N) { const a = []; for (let i = 1; i <= N; i++) a.push(f(i)); return a; }
function lgsConfere(gen, conhecidos) {
  const N = conhecidos[conhecidos.length - 1].i;
  const g = gen(N);
  return g.length >= N && conhecidos.every(function (c) { return isFinite(g[c.i - 1]) && lgsPerto(g[c.i - 1], c.v); });
}
const lgsCompleta = function (cs) { return cs.every(function (c, k) { return c.i === k + 1; }); };

function lgsConstante(cs) {
  if (cs.length < 3 || !cs.every(function (c) { return lgsPerto(c.v, cs[0].v); })) return null;
  const v = cs[0].v;
  return { nome: 'constante', regra: 'todos os termos são iguais a ' + lgsFmt(v), formula: 'aₙ = ' + lgsFmt(v), gen: function (N) { return lgsGerar(function () { return v; }, N); } };
}
function lgsPA(cs) {
  if (cs.length < 3) return null;
  const a = cs[0], b = cs[1], d = (b.v - a.v) / (b.i - a.i), a1 = a.v - (a.i - 1) * d;
  const gen = function (N) { return lgsGerar(function (i) { return a1 + (i - 1) * d; }, N); };
  if (!lgsConfere(gen, cs)) return null;
  return { nome: 'progressão aritmética', regra: 'progressão aritmética: cada termo é o anterior ' + (d < 0 ? 'menos ' + lgsFmt(-d) : 'mais ' + lgsFmt(d)) + ' (razão ' + lgsFmt(d) + ')',
    formula: 'aₙ = ' + lgsFmt(a1) + ' ' + (d < 0 ? '−' : '+') + ' (n − 1)·' + lgsFmt(Math.abs(d)), gen: gen };
}
function lgsPG(cs) {
  if (cs.length < 3) return null;
  const a = cs[0], b = cs[1];
  if (a.v === 0 || b.v === 0) return null;
  const k = b.i - a.i, rat = b.v / a.v;
  let r = k === 1 ? rat : (rat > 0 ? Math.pow(rat, 1 / k) : (k % 2 === 0 ? NaN : -Math.pow(-rat, 1 / k)));
  if (!isFinite(r) || !lgsRacional(r)) return null;
  const a1 = a.v / Math.pow(r, a.i - 1);
  const gen = function (N) { return lgsGerar(function (i) { return a1 * Math.pow(r, i - 1); }, N); };
  if (lgsPerto(r, 1) || lgsPerto(r, 0) || !lgsConfere(gen, cs)) return null;
  return { nome: 'progressão geométrica', regra: 'progressão geométrica: cada termo é o anterior multiplicado por ' + lgsFmt(r) + ' (razão ' + lgsFmt(r) + ')',
    formula: 'aₙ = ' + lgsFmt(a1) + ' · ' + lgsFmtP(r) + '^(n − 1)', gen: gen };
}
const LGS_CONHECIDAS = [
  { nome: 'quadrados perfeitos', f: function (k) { return k * k; }, formula: function (n) { return n + '²'; } },
  { nome: 'cubos perfeitos', f: function (k) { return k * k * k; }, formula: function (n) { return n + '³'; } },
  { nome: 'números triangulares', f: function (k) { return k * (k + 1) / 2; }, formula: function (n) { return n + '(' + n + ' + 1)/2'; } },
  { nome: 'números primos', f: function (k) { return LGS_PRIMOS[k - 1]; }, formula: function (n) { return 'o ' + n + '-ésimo número primo'; } },
  { nome: 'fatoriais', f: function (k) { let r = 1; for (let i = 2; i <= k; i++) r *= i; return r; }, formula: function (n) { return n + '!'; } },
  { nome: 'números de Fibonacci', f: function (k) { let a = 1, b = 1; for (let i = 2; i <= k; i++) { const c = a + b; a = b; b = c; } return a; }, formula: function () { return 'aₙ₋₁ + aₙ₋₂ (1, 1, 2, 3, 5, 8...)'; } },
  { nome: 'potências de 2', f: function (k) { return Math.pow(2, k); }, formula: function (n) { return '2^' + n; } },
  { nome: 'potências de 3', f: function (k) { return Math.pow(3, k); }, formula: function (n) { return '3^' + n; } }
];
function lgsConhecida(cs) {
  if (cs.length < 3) return null;
  for (const k of LGS_CONHECIDAS) {
    for (let off = -1; off <= 12; off++) {
      const ok = cs.every(function (c) { const v = k.f(c.i + off); return v !== undefined && lgsPerto(v, c.v); });
      if (!ok) continue;
      if ((k.nome === 'potências de 2' || k.nome === 'potências de 3') && off <= 0) continue;
      const n = off > 0 ? '(n + ' + off + ')' : off < 0 ? '(n − 1)' : 'n';
      return { nome: 'sequência conhecida', regra: 'sequência conhecida: são os ' + k.nome + (off > 0 ? ' (começando no ' + (off + 1) + 'º)' : off < 0 ? ' (começando em ' + k.f(0) + ')' : ''), formula: 'aₙ = ' + k.formula(n), gen: function (N) { return lgsGerar(function (i) { return k.f(i + off); }, N); } };
    }
  }
  return null;
}
// polinômio de grau 2 ou 3 por interpolação em pontos conhecidos; exige pontos de sobra para conferir
function lgsPoli(cs, grau) {
  if (cs.length < grau + 2) return null;
  const pts = cs.slice(0, grau + 1);
  const ev = function (x) {
    let s = 0;
    for (let a = 0; a < pts.length; a++) { let t = pts[a].v; for (let b = 0; b < pts.length; b++) if (a !== b) t *= (x - pts[b].i) / (pts[a].i - pts[b].i); s += t; }
    return s;
  };
  const gen = function (N) { return lgsGerar(ev, N); };
  if (!lgsConfere(gen, cs)) return null;
  // coeficientes: resolve por interpolação em n = 0..grau
  const c0 = ev(0), c1 = ev(1), c2 = ev(2), c3 = ev(3);
  let co;
  if (grau === 2) co = [(c2 - 2 * c1 + c0) / 2, c1 - c0 - (c2 - 2 * c1 + c0) / 2, c0];
  else { const d1 = c1 - c0, d2 = c2 - 2 * c1 + c0, d3 = c3 - 3 * c2 + 3 * c1 - c0; co = [d3 / 6, d2 / 2 - d3 / 2, d1 - d2 / 2 + d3 / 3, c0]; }
  if (co.some(function (x) { return !lgsRacional(x); })) return null;
  if (co[0] === 0 || lgsPerto(co[0], 0)) return null;
  const pot = grau === 2 ? ['n²', 'n', ''] : ['n³', 'n²', 'n', ''];
  let f = '';
  co.forEach(function (c, i) {
    if (lgsPerto(c, 0)) return;
    const ab = Math.abs(c), p = pot[i];
    const corpo = !p ? lgsFmt(ab) : (lgsPerto(ab, 1) ? p : lgsFmt(ab) + '·' + p);
    f += !f ? (c < 0 ? '−' : '') + corpo : (c < 0 ? ' − ' : ' + ') + corpo;
  });
  return { nome: 'polinômio de grau ' + grau, regra: 'polinômio de grau ' + grau + ': ' + (grau === 2 ? 'as diferenças entre termos seguidos formam uma progressão aritmética (a 2ª diferença é constante)' : 'a 3ª diferença é constante'), formula: 'aₙ = ' + f, gen: gen };
}
function lgsFibGen(cs) {
  if (cs.length < 5 || !lgsCompleta(cs)) return null;
  const v = cs.map(function (c) { return c.v; });
  const gen = function (N) { const a = v.slice(0, 2); for (let i = 2; i < N; i++) a.push(a[i - 1] + a[i - 2]); return a.slice(0, N); };
  if (!lgsConfere(gen, cs)) return null;
  return { nome: 'soma dos dois anteriores', regra: 'cada termo é a soma dos dois anteriores', formula: 'aₙ = aₙ₋₁ + aₙ₋₂', gen: gen };
}
function lgsTrib(cs) {
  if (cs.length < 6 || !lgsCompleta(cs)) return null;
  const v = cs.map(function (c) { return c.v; });
  const gen = function (N) { const a = v.slice(0, 3); for (let i = 3; i < N; i++) a.push(a[i - 1] + a[i - 2] + a[i - 3]); return a.slice(0, N); };
  if (!lgsConfere(gen, cs)) return null;
  return { nome: 'soma dos três anteriores', regra: 'cada termo é a soma dos três anteriores', formula: 'aₙ = aₙ₋₁ + aₙ₋₂ + aₙ₋₃', gen: gen };
}
function lgsLinRec(cs) {
  if (cs.length < 4 || !lgsCompleta(cs)) return null;
  const v = cs.map(function (c) { return c.v; });
  if (lgsPerto(v[1], v[0])) return null;
  const k = (v[2] - v[1]) / (v[1] - v[0]), c = v[1] - k * v[0];
  if (!lgsRacional(k) || !lgsRacional(c) || lgsPerto(k, 1) || lgsPerto(k, 0)) return null;
  const gen = function (N) { const a = [v[0]]; for (let i = 1; i < N; i++) a.push(k * a[i - 1] + c); return a; };
  if (!lgsConfere(gen, cs)) return null;
  const cs2 = lgsPerto(c, 0) ? '' : (c < 0 ? ' − ' + lgsFmt(-c) : ' + ' + lgsFmt(c));
  return { nome: 'multiplica e soma', regra: 'cada termo é o anterior × ' + lgsFmt(k) + (lgsPerto(c, 0) ? '' : (c < 0 ? ' − ' + lgsFmt(-c) : ' + ' + lgsFmt(c))), formula: 'aₙ = ' + lgsFmt(k) + '·aₙ₋₁' + cs2, gen: gen };
}
function lgsAlternada(cs) {
  if (cs.length < 5 || !lgsCompleta(cs)) return null;
  const v = cs.map(function (c) { return c.v; });
  const ops = function (j) {
    const r = [];
    r.push({ t: '+', x: v[j + 1] - v[j] });
    if (v[j] !== 0 && lgsRacional(v[j + 1] / v[j]) && !lgsPerto(v[j + 1] / v[j], 1)) r.push({ t: '×', x: v[j + 1] / v[j] });
    return r;
  };
  const nome = function (o) { return o.t === '+' ? (o.x < 0 ? '− ' + lgsFmt(-o.x) : '+ ' + lgsFmt(o.x)) : '× ' + lgsFmt(o.x); };
  for (const o1 of ops(0)) for (const o2 of ops(1)) {
    if (o1.t === o2.t) continue;
    const ap = function (o, y) { return o.t === '+' ? y + o.x : y * o.x; };
    const gen = function (N) { const a = [v[0]]; for (let i = 1; i < N; i++) a.push(ap(i % 2 === 1 ? o1 : o2, a[i - 1])); return a; };
    if (lgsConfere(gen, cs)) return { nome: 'operações alternadas', regra: 'primeiro ' + nome(o1) + ', depois ' + nome(o2) + ', e assim por diante (alternando)', formula: 'aₙ = aₙ₋₁ ' + nome(o1) + ' nos passos ímpares e ' + nome(o2) + ' nos pares', gen: gen };
  }
  return null;
}
function lgsIntercalada(cs) {
  if (cs.length < 6) return null;
  const imp = cs.filter(function (c) { return c.i % 2 === 1; }).map(function (c, k) { return { i: (c.i + 1) / 2, v: c.v }; });
  const par = cs.filter(function (c) { return c.i % 2 === 0; }).map(function (c) { return { i: c.i / 2, v: c.v }; });
  if (imp.length < 3 || par.length < 3) return null;
  for (const m1 of [lgsConstante, lgsPA, lgsPG, lgsConhecida]) for (const m2 of [lgsConstante, lgsPA, lgsPG, lgsConhecida]) {
    const a = m1(imp), b = m2(par);
    if (!a || !b) continue;
    const gen = function (N) { const x = a.gen(Math.ceil(N / 2) + 1), y = b.gen(Math.ceil(N / 2) + 1); return lgsGerar(function (i) { return i % 2 ? x[(i + 1) / 2 - 1] : y[i / 2 - 1]; }, N); };
    if (!lgsConfere(gen, cs)) continue;
    const dsc = function (m) { return m.regra.replace(/^progressão aritmética: cada termo é o anterior/, 'cada termo é o anterior').replace(/^progressão geométrica: /, '').replace(/^sequência conhecida: /, ''); };
    return { nome: 'intercaladas', regra: 'duas sequências intercaladas: nas posições ímpares, ' + dsc(a) + '; nas posições pares, ' + dsc(b), formula: 'ímpares: ' + a.formula + '; pares: ' + b.formula, gen: gen };
  }
  return null;
}
const LGS_MODELOS = [lgsConstante, lgsPA, lgsPG, lgsConhecida, function (c) { return lgsPoli(c, 2); }, lgsFibGen, lgsTrib, lgsLinRec, function (c) { return lgsPoli(c, 3); }, lgsAlternada, lgsIntercalada];

// ------------------------------------------------------------------ letras, dias da semana, meses (cíclicos)

const LGS_DIAS = ['segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado', 'domingo'];
const LGS_DIAS_BONITO = ['segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado', 'domingo'];
const LGS_MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const LGS_MESES_BONITO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
function lgsCiclica(texto, quant) {
  const toks = lgcSA(texto).match(/[a-z]+/g) || [];
  const tabelas = [{ n: LGS_DIAS, b: LGS_DIAS_BONITO, nome: 'dias da semana', pre: /-feira/ }, { n: LGS_MESES, b: LGS_MESES_BONITO, nome: 'meses', pre: null }];
  for (const tb of tabelas) {
    const idx = []; let i = 0;
    const lim = toks.filter(function (w) { return w !== 'feira'; });
    for (const w of lim) { const k = tb.n.indexOf(w); if (k >= 0) idx.push(k); }
    if (idx.length >= 3) return lgsCicloResp(idx, tb.n.length, function (k) { return tb.b[k]; }, 'Sequência de ' + tb.nome, quant);
  }
  const letras = (String(texto).match(/(?<![\p{L}])[A-Za-z](?![\p{L}])/g) || []);
  const corrida = /(?<![\p{L}])[A-Za-z](?:\s*[,;\-–→]\s*[A-Za-z](?![\p{L}])){2,}/.exec(String(texto));
  if (corrida) {
    const ls = corrida[0].match(/[A-Za-z]/g).map(function (x) { return x.toUpperCase().charCodeAt(0) - 65; });
    const maius = /[A-Z]/.test(corrida[0][0]);
    return lgsCicloResp(ls, 26, function (k) { const c = String.fromCharCode(65 + k); return maius ? c : c.toLowerCase(); }, 'Sequência de letras', quant);
  }
  return null;
}
function lgsCicloCresc(idx, mod, nome, titulo, quant) {
  // letras/dias/meses em que o PASSO muda de modo regular (A, C, F, J: passos 2, 3, 4): segunda diferença constante
  if (idx.length < 4) return null;
  const u = [idx[0]];
  for (let k = 1; k < idx.length; k++) { let v = idx[k]; while (v < u[k - 1]) v += mod; u.push(v); }
  const d = u.slice(1).map(function (x, k) { return x - u[k]; });
  const d2 = d.slice(1).map(function (x, k) { return x - d[k]; });
  if (d2.length < 2 || d2[0] === 0 || !d2.every(function (x) { return x === d2[0]; })) return null;
  let ult = u[u.length - 1], passo = d[d.length - 1]; const out = [];
  for (let k = 0; k < quant; k++) { passo += d2[0]; if (passo < 1) return null; ult += passo; out.push(nome(ult % mod)); }
  return { texto: '### ' + titulo + ': ' + idx.map(nome).join(', ') + '\n\n**Padrão:** o passo entre os termos ' + (d2[0] > 0 ? 'aumenta' : 'diminui') + ' ' + Math.abs(d2[0]) + ' a cada termo (passos: ' + d.join(', ') + ').\n\n**Próximos termos:** ' + out.join(', ') + '\n\n**Conferi:** a regra reproduz os ' + idx.length + ' termos que você deu.\n\n> Toda sequência finita admite infinitas continuações; esta é a regra mais simples que reproduz os termos dados.', analise: 'logica-sequencia', avisos: [LGC_AVISO] };
}
function lgsCicloResp(idx, mod, nome, titulo, quant) {
  const d = ((idx[1] - idx[0]) % mod + mod) % mod;
  const ok = idx.every(function (x, k) { return k === 0 || (((x - idx[k - 1]) % mod) + mod) % mod === d; });
  let regra, prox;
  if (ok && d !== 0) { regra = 'avança ' + d + ' posição(ões) a cada termo' + (mod === 26 ? ' no alfabeto' : ''); prox = function (n) { return (idx[idx.length - 1] + d * n) % mod; }; }
  else if (idx.length >= 6) { // duas intercaladas
    const a = idx.filter(function (x, k) { return k % 2 === 0; }), b = idx.filter(function (x, k) { return k % 2 === 1; });
    const da = ((a[1] - a[0]) % mod + mod) % mod, db = ((b[1] - b[0]) % mod + mod) % mod;
    const oka = a.every(function (x, k) { return k === 0 || (((x - a[k - 1]) % mod) + mod) % mod === da; }), okb = b.every(function (x, k) { return k === 0 || (((x - b[k - 1]) % mod) + mod) % mod === db; });
    if (!oka || !okb) return lgsCicloCresc(idx, mod, nome, titulo, quant);
    regra = 'duas sequências intercaladas: as posições ímpares avançam ' + da + ' e as pares avançam ' + db;
    const seq = idx.slice(); for (let k = idx.length; k < idx.length + quant; k++) seq.push((seq[k - 2] + (k % 2 === 0 ? da : db)) % mod);
    return { texto: '### ' + titulo + ': ' + idx.map(nome).join(', ') + '\n\n**Padrão:** ' + regra + '.\n\n**Próximos termos:** ' + seq.slice(idx.length).map(nome).join(', '), analise: 'logica-sequencia', avisos: [LGC_AVISO] };
  } else return lgsCicloCresc(idx, mod, nome, titulo, quant);
  const out = []; for (let n = 1; n <= quant; n++) out.push(nome(prox(n)));
  return { texto: '### ' + titulo + ': ' + idx.map(nome).join(', ') + '\n\n**Padrão:** ' + regra + '.\n\n**Próximos termos:** ' + out.join(', ') + '\n\n**Conferi:** a regra reproduz os ' + idx.length + ' termos que você deu.', analise: 'logica-sequencia', avisos: [LGC_AVISO] };
}

// ------------------------------------------------------------------ resposta

const LGS_GATILHO = /(?<![\p{L}])(?:pr[oó]xim[oa]s?|seguinte|vem\s+(?:a\s+)?(?:seguir|depois|em\s+seguida)|o\s+que\s+vem|qual\s+(?:[ée]\s+)?(?:o\s+)?n[uú]mero\s+que\s+falta|complet[ae]r?|que\s+falta|termo\s+geral|n[-\s]?[ée]simo|descubra|continue|continua[çc][ãa]o|padr[ãa]o|lei\s+de\s+forma[çc][ãa]o|\d+\s*[ºo°ª]\s*(?:termo|n[uú]mero|elemento|letra)|termo\s+(?:de\s+)?(?:posi[çc][ãa]o|n[ºo°]?)\s*\d+)(?![\p{L}])/iu;
const LGS_GATILHO2 = /[,;]\s*(?:\?|_+|…|\.{3})\s*$/; // lista que termina em "?" ou reticências

function lgsDiferencas(v) {
  const linhas = [{ rot: 'termos', v: v }]; let a = v;
  for (let g = 1; g <= 3 && a.length > 2; g++) { a = a.slice(1).map(function (x, i) { return x - a[i]; }); linhas.push({ rot: g + 'ª diferença', v: a }); if (a.every(function (x) { return lgsPerto(x, a[0]); })) break; }
  return linhas;
}
export function lgsResponder(texto) {
  const orig = String(texto == null ? '' : texto).trim();
  if (!orig || orig.length > 600 || !(LGS_GATILHO.test(orig) || LGS_GATILHO2.test(orig))) return null;
  const nQ = /(?:pr[oó]ximos|seguintes)\s+(\d{1,2})(?![\d,;/])|(?<![\d,;/]\s?)\b(\d{1,2})\s+(?:pr[oó]ximos|seguintes)/i.exec(orig);
  const quant = nQ ? Math.min(12, Math.max(1, Number(nQ[1] || nQ[2]))) : 3;
  const cic = lgsCiclica(orig.replace(/\d+/g, ' '), quant); // só letras/dias/meses quando não há corrida de números
  const lido = lgsLerNumeros(orig);
  if (!lido) return cic;
  const termos = lido.termos;
  if (termos.length < 3 || termos.length > LGS_MAX_TERMOS) return null;
  const cs = []; termos.forEach(function (v, k) { if (v !== null) cs.push({ i: k + 1, v: v }); });
  if (cs.length < 3) return null;
  const faltam = termos.map(function (v, k) { return v === null ? k + 1 : 0; }).filter(Boolean);
  const nReq = /(\d{1,3})\s*[ºo°ª]\s*(?:termo|n[uú]mero|elemento)|termo\s+(?:de\s+)?(?:posi[çc][ãa]o|n[ºo°]?)\s*(\d{1,3})/i.exec(lido.resto);
  const posReq = nReq ? Number(nReq[1] || nReq[2]) : 0;
  const achados = [];
  for (const mod of LGS_MODELOS) {
    let r = null; try { r = mod(cs); } catch (e) { r = null; }
    if (r) achados.push(r);
  }
  if (!achados.length) {
    return { texto: '### Sequência: ' + termos.map(function (v) { return v === null ? '?' : lgsFmt(v); }).join(', ') + '\n\nNão achei um padrão simples que reproduza todos esses termos (testei progressões, polinômios até grau 3, sequências conhecidas, recorrências e padrões intercalados). Confira se algum termo está certo ou me diga o que a sequência representa. Lembre: toda sequência finita admite infinitas continuações.', analise: 'logica-sequencia', avisos: [LGC_AVISO] };
  }
  const m = achados[0], N = Math.max(termos.length + quant, posReq || 0, 3);
  const g = m.gen(N + 1);
  if (g.slice(0, N).some(lgsGrande)) return null;
  const ult = termos.length;
  const prox = g.slice(ult, ult + quant);
  let t = '### Sequência: ' + termos.map(function (v) { return v === null ? '?' : lgsFmt(v); }).join(', ') + '\n\n**Padrão:** ' + m.regra + '.\n\n';
  if (faltam.length) t += '**Termo' + (faltam.length > 1 ? 's que faltavam' : ' que faltava') + ':** ' + faltam.map(function (i) { return lgsFmt(g[i - 1]) + ' (posição ' + i + ')'; }).join(', ') + '\n\n';
  t += '**Próximos termos:** ' + prox.map(lgsFmt).join(', ') + '\n\n';
  if (posReq) t += '**Termo ' + posReq + ':** ' + lgsFmt(g[posReq - 1]) + '\n\n';
  t += '**Termo geral:** ' + m.formula + '\n\n';
  if (!faltam.length && (m.nome === 'polinômio de grau 2' || m.nome === 'polinômio de grau 3')) {
    const dif = lgsDiferencas(termos.map(Number)); const w = termos.length;
    t += '**Diferenças**\n\n' + lgcMd([''].concat(termos.map(function () { return ''; })), dif.map(function (l) { const c = [l.rot]; for (let i = 0; i < w; i++) c.push(i < l.v.length ? lgsFmt(l.v[i]) : ''); return c; })) + '\n\n';
  }
  t += '**Conferi:** a regra reproduz os ' + cs.length + ' termos que você deu.';
  const outras = achados.slice(1).filter(function (o) {
    const h = o.gen(ult + quant + 1).slice(ult, ult + quant);
    return h.some(function (x, i) { return !lgsPerto(x, prox[i]); });
  });
  if (outras.length) {
    const o = outras[0];
    t += '\n\n> Atenção: outra regra também encaixa nos termos dados, mas dá outro resultado: ' + o.regra + ', que continuaria com ' + o.gen(ult + 3).slice(ult, ult + 3).map(lgsFmt).join(', ') + '. Escolhi a mais simples; se a sua sequência é de outro tipo, diga qual é a regra.';
  } else t += '\n\n> Toda sequência finita admite infinitas continuações; esta é a regra mais simples que reproduz os termos dados.';
  return { texto: t, analise: 'logica-sequencia', avisos: [LGC_AVISO] };
}

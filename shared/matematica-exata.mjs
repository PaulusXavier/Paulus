// Matemática exata (frações com BigInt): contas grandes, polinômios, sistemas lineares, estatística de listas e dízimas. Gatilhos estritos; na dúvida devolve null.
const mexAbs = (a) => (a < 0n ? -a : a);
const mexMdc = (a, b) => { while (b) [a, b] = [b, a % b]; return mexAbs(a); };
const mexQ = (n, d = 1n) => { if (!d) throw new Error('divisão por zero'); const g = mexMdc(n, d) * (d < 0n ? -1n : 1n); return [n / g, d / g]; };
const mexSoma = (a, b) => mexQ(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
const mexVezes = (a, b) => mexQ(a[0] * b[0], a[1] * b[1]);
const mexDiv = (a, b) => mexQ(a[0] * b[1], a[1] * b[0]);
const mexNeg = (a) => [-a[0], a[1]];
const mexNum = (s) => { const [i, f = ''] = s.replace(',', '.').split('.'); return mexQ(BigInt(i + f), 10n ** BigInt(f.length)); };
const mexTxt = (q) => (q[1] === 1n ? String(q[0]) : q[0] + '/' + q[1]);
const mexAprox = (q) => (q[1] === 1n ? '' : ' (≈ ' + (Number(q[0]) / Number(q[1])).toLocaleString('pt-BR', { maximumFractionDigits: 6 }) + ')');

// Polinômio em x: vetor de coeficientes, do grau 0 para cima.
const mexApara = (p) => { while (p.length > 1 && !p[p.length - 1][0]) p.pop(); return p; };
const mexPSoma = (a, b) => mexApara(Array.from({ length: Math.max(a.length, b.length) }, (_, i) => mexSoma(a[i] || [0n, 1n], b[i] || [0n, 1n])));
function mexPVezes(a, b) {
  if (a.length + b.length > 60 || String(a[0][0]).length + String(b[0][0]).length > 6000) throw new Error('grande demais');
  const r = Array.from({ length: a.length + b.length - 1 }, () => [0n, 1n]);
  a.forEach((x, i) => b.forEach((y, j) => { r[i + j] = mexSoma(r[i + j], mexVezes(x, y)); }));
  return mexApara(r);
}
function mexPDivide(a, b) {
  const resto = a.slice(), q = [[0n, 1n]];
  for (let i = a.length - b.length; i >= 0; i--) {
    const c = mexDiv(resto[i + b.length - 1], b[b.length - 1]);
    q[i] = c;
    b.forEach((y, j) => { resto[i + j] = mexSoma(resto[i + j], mexNeg(mexVezes(c, y))); });
  }
  return { q: mexApara(q), exata: resto.every((c) => !c[0]) };
}
function mexLer(str) {
  const s = str.replace(/\s+/g, '').replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/²/g, '^2').replace(/³/g, '^3').replace(/−/g, '-');
  const t = s.match(/\d+(?:[.,]\d+)?|[x()+\-*/^!]/g) || [];
  if (!s || t.join('') !== s) throw new Error('não é expressão');
  let i = 0;
  const soma = () => { let a = termo(); while (t[i] === '+' || t[i] === '-') { const op = t[i++], b = termo(); a = mexPSoma(a, op === '+' ? b : b.map(mexNeg)); } return a; };
  const termo = () => {
    let a = sinal();
    for (;;) {
      if (t[i] === '*') { i++; a = mexPVezes(a, sinal()); }
      else if (t[i] === '/') { i++; const b = sinal(); if (b.length === 1) a = a.map((c) => mexDiv(c, b[0])); else { const d = mexPDivide(a, b); if (!d.exata) throw new Error('divisão não exata'); a = d.q; } }
      else if (t[i] === 'x' || t[i] === '(') a = mexPVezes(a, sinal());
      else return a;
    }
  };
  const sinal = () => (t[i] === '-' ? (i++, sinal().map(mexNeg)) : potencia());
  const potencia = () => {
    let a = atomo();
    while (t[i] === '!') { i++; const n = a[0]; if (a.length > 1 || n[1] !== 1n || n[0] < 0n || n[0] > 1000n) throw new Error('fatorial'); let f = 1n; for (let k = 2n; k <= n[0]; k++) f *= k; a = [[f, 1n]]; }
    if (t[i] !== '^') return a;
    i++;
    const e = sinal();
    if (e.length > 1 || e[0][1] !== 1n || mexAbs(e[0][0]) > 10000n) throw new Error('expoente');
    const n = Number(e[0][0]), k = BigInt(Math.abs(n));
    if (a.length === 1) { if (String(mexAbs(a[0][0])).length * Math.abs(n) > 20000) throw new Error('grande demais'); const r = mexQ(a[0][0] ** k, a[0][1] ** k); return [n < 0 ? mexDiv([1n, 1n], r) : r]; }
    if (n < 0 || n > 30) throw new Error('expoente');
    let r = [[1n, 1n]]; for (let j = 0; j < n; j++) r = mexPVezes(r, a); return r;
  };
  const atomo = () => {
    const c = t[i++];
    if (c === '(') { const a = soma(); if (t[i++] !== ')') throw new Error('parêntese'); return a; }
    if (c === 'x') return [[0n, 1n], [1n, 1n]];
    if (/^\d/.test(c || '')) return [mexNum(c)];
    throw new Error('não é expressão');
  };
  const r = soma();
  if (i !== t.length) throw new Error('sobrou texto');
  return r;
}
function mexPTxt(p) {
  let s = '';
  for (let i = p.length - 1; i >= 0; i--) {
    const c = p[i]; if (!c[0]) continue;
    const m = [mexAbs(c[0]), c[1]], v = i ? 'x' + (i > 1 ? '^' + i : '') : '';
    s += (s ? (c[0] < 0n ? ' - ' : ' + ') : (c[0] < 0n ? '-' : '')) + (v && m[0] === 1n && m[1] === 1n ? '' : mexTxt(m)) + v;
  }
  return s || '0';
}
function mexFatorar(p) {
  const den = p.reduce((m, c) => m * c[1] / mexMdc(m, c[1]), 1n);
  let k = p.reduce((g, c) => mexMdc(g, c[0] * den / c[1]), 0n) || 1n;
  if (p[p.length - 1][0] < 0n) k = -k;
  let r = p.map((c) => mexQ(c[0] * den / c[1] / k));
  const fatores = [];
  const divisores = (n) => { const d = []; for (let i = 1n; i * i <= n; i++) if (n % i === 0n) d.push(i, n / i); return d; };
  busca: while (r.length > 2) {
    if (!r[0][0]) { fatores.push('x'); r = r.slice(1); continue; }
    if (mexAbs(r[0][0]) > 1000000n || mexAbs(r[r.length - 1][0]) > 1000000n) break;
    for (const a of divisores(mexAbs(r[r.length - 1][0]))) for (const b of divisores(mexAbs(r[0][0]))) for (const s of [1n, -1n]) {
      if (mexMdc(a, b) !== 1n) continue;
      const f = [mexQ(-s * b), mexQ(a)], d = mexPDivide(r, f);
      if (d.exata) { fatores.push('(' + mexPTxt(f) + ')'); r = d.q; continue busca; }
    }
    break;
  }
  if (r.length > 1) fatores.push(r.length === 2 && !r[0][0] ? 'x' : '(' + mexPTxt(r) + ')');
  const cont = mexQ(k, den), grupos = {};
  fatores.forEach((f) => { grupos[f] = (grupos[f] || 0) + 1; });
  const corpo = Object.entries(grupos).map(([f, n]) => f + (n > 1 ? '^' + n : '')).join('');
  return (mexTxt(cont) === '1' ? '' : mexTxt(cont) === '-1' ? '-' : mexTxt(cont)) + corpo;
}
function mexSistema(corpo) {
  const eqs = corpo.split(/\s*(?:;|,(?!\d)|\be\b|\n)\s*/).filter(Boolean);
  const vars = [];
  const linhas = eqs.map((eq) => {
    const lados = eq.replace(/\s+/g, '').split('=');
    if (lados.length !== 2) throw new Error('equação');
    const l = { k: [0n, 1n] };
    lados.forEach((lado, li) => {
      const termos = lado.match(/[+-]?[^+-]+/g) || [];
      if (termos.join('') !== lado) throw new Error('termo');
      termos.forEach((tm) => {
        const m = /^([+-])?(\d+(?:[.,]\d+)?)?(?:\/(\d+))?\*?([a-wyzx])?$/.exec(tm);
        if (!m || (!m[2] && !m[4])) throw new Error('não linear');
        let v = m[2] ? mexNum(m[2]) : [1n, 1n];
        if (m[3]) v = mexDiv(v, mexQ(BigInt(m[3])));
        if (m[1] === '-') v = mexNeg(v);
        if ((li === 1) !== !m[4]) v = mexNeg(v);   // variáveis à esquerda, constantes à direita
        const c = m[4] || 'k';
        if (m[4] && !vars.includes(c)) vars.push(c);
        l[c] = mexSoma(l[c] || [0n, 1n], v);
      });
    });
    return l;
  });
  if (vars.length < 2 || vars.includes('k') || linhas.length < 2 || vars.length > 8) throw new Error('fora do alcance');
  const A = linhas.map((l) => vars.map((v) => l[v] || [0n, 1n]).concat([l.k]));
  let p = 0;
  for (let c = 0; c < vars.length && p < A.length; c++) {
    const i = A.findIndex((l, j) => j >= p && l[c][0]);
    if (i < 0) continue;
    [A[p], A[i]] = [A[i], A[p]];
    const piv = A[p][c];
    A[p] = A[p].map((v) => mexDiv(v, piv));
    A.forEach((l, j) => { if (j !== p && l[c][0]) { const f = l[c]; A[j] = l.map((v, k) => mexSoma(v, mexNeg(mexVezes(f, A[p][k])))); } });
    p++;
  }
  if (A.slice(p).some((l) => l[vars.length][0])) return 'Sistema **impossível**: as equações se contradizem.';
  if (p < vars.length) return 'Sistema **possível e indeterminado**: há infinitas soluções (só ' + p + ' equação(ões) independente(s) para ' + vars.length + ' incógnitas).';
  return 'Por eliminação de Gauss, com frações exatas:\n' + vars.map((v, i) => '**' + v + ' = ' + mexTxt(A[i][vars.length]) + '**' + mexAprox(A[i][vars.length])).join('\n');
}
function mexEstatistica(pedido, lista) {
  // "2,4,4,5" (duas ou mais vírgulas coladas) é lista; "2,5" sozinho é decimal.
  const xs = lista.replace(/\d+(?:,\d+){2,}/g, (m) => m.replace(/,/g, ' ')).split(/\s*;\s*|,\s+|\s+e\s+|\s+/).filter(Boolean);
  if (xs.length < 3 || xs.length > 2000 || !xs.every((x) => /^-?\d+(?:[.,]\d+)?$/.test(x))) return null;
  const q = xs.map(mexNum), n = BigInt(q.length);
  const media = mexDiv(q.reduce(mexSoma), mexQ(n));
  const o = q.slice().sort((a, b) => (a[0] * b[1] < b[0] * a[1] ? -1 : 1)), h = o.length >> 1;
  const mediana = o.length % 2 ? o[h] : mexDiv(mexSoma(o[h - 1], o[h]), [2n, 1n]);
  const freq = new Map(); o.forEach((v) => freq.set(mexTxt(v), (freq.get(mexTxt(v)) || 0) + 1));
  const max = Math.max(...freq.values());
  const moda = max === 1 ? 'não há (nenhum valor se repete)' : [...freq].filter((e) => e[1] === max).map((e) => e[0]).join('; ');
  const sq = q.reduce((s, v) => { const d = mexSoma(v, mexNeg(media)); return mexSoma(s, mexVezes(d, d)); }, [0n, 1n]);
  const dp = (d) => Math.sqrt(Number(sq[0]) / Number(sq[1]) / d).toLocaleString('pt-BR', { maximumFractionDigits: 4 });
  const r = ['n = ' + n];
  if (/m[eé]dia/.test(pedido)) r.push('**Média:** ' + mexTxt(media) + mexAprox(media));
  if (/mediana/.test(pedido)) r.push('**Mediana:** ' + mexTxt(mediana) + mexAprox(mediana));
  if (/moda/.test(pedido)) r.push('**Moda:** ' + moda);
  if (/desvio|vari[aâ]ncia/.test(pedido)) r.push('**Desvio padrão populacional:** ' + dp(q.length), '**Desvio padrão amostral:** ' + dp(q.length - 1), '**Variância populacional:** ' + mexTxt(mexDiv(sq, mexQ(n))), '**Variância amostral:** ' + mexTxt(mexDiv(sq, mexQ(n - 1n))));
  return r.join('\n');
}
function mexResolver(t) {
  let m;
  if ((m = /^(?:resolva|resolver|calcule)?\s*(?:o )?sistema(?: linear)?\s*:?\s+(.+=.+)$/i.exec(t))) return mexSistema(m[1].toLowerCase());
  if ((m = /^(?:(?:qual|calcule)(?: é| são)?\s+)?(?:[ao]s? )?((?:(?:m[eé]dia(?! ponderada)|mediana|moda|desvio[ -]padr[aã]o|vari[aâ]ncia)(?:\s*,\s*|\s+e\s+|\s+))+)(?:de|da lista|dos (?:n[uú]meros|valores|dados))\s*:?\s*(-?\d.*)$/i.exec(t))) return mexEstatistica(m[1].toLowerCase(), m[2]);
  if ((m = /^(?:converta |transforme |qual a fra[cç][aã]o geratriz de |fra[cç][aã]o geratriz de )?(\d+)[,.](\d*?)(?:\((\d{1,12})\)|((\d{1,4}?)\5{2,})(?:\.{3}|…))(?: (?:em|para) fra[cç][aã]o)?$/i.exec(t))) {
    const [, i, ante, par, , rep] = m, per = par || rep, base = 10n ** BigInt(ante.length);
    const q = mexSoma(mexQ(BigInt(i + ante), base), mexQ(BigInt(per), (10n ** BigInt(per.length) - 1n) * base));
    return 'Fração geratriz (período ' + per + '): **' + mexTxt(q) + '**';
  }
  if ((m = /^(expanda|expandir|desenvolva|fatore|fatorar|simplifique|simplificar)\s+(?:a express[aã]o |o polin[oô]mio )?(.*x.*)$/i.exec(t))) {
    const p = mexLer(m[2]);
    return /^fator/i.test(m[1]) ? '**' + m[2] + ' = ' + mexFatorar(p) + '**' : '**' + m[2] + ' = ' + mexPTxt(p) + '**' + (m[2].includes('/') ? '\n(vale onde o denominador original não é zero)' : '');
  }
  if ((m = /^(?:quanto (?:é|e|dá|da)|calcule|some|soma de)?\s*([\d(][\d\s.,()+\-*/^!×÷·]*)$/i.exec(t))) {
    const e = m[1];
    if (/\d\.\d{3}/.test(e) || !/[+\-*/^!×÷·]/.test(e)) return null;
    const p = mexLer(e);
    const grande = mexAbs(p[0][0]) > 9007199254740991n;
    if (!grande && !/!|\^\s*-/.test(e) && (e.match(/\d\/\d/g) || []).length < 3) return null;   // o resto já é bem atendido pela calculadora
    return '**' + e.trim() + ' = ' + mexTxt(p[0]) + '**' + (grande ? '\n(valor exato, ' + mexTxt(p[0]).length + ' caracteres)' : mexAprox(p[0]));
  }
  return null;
}
export function mexResponder(texto) {
  const t = String(texto || '').trim().replace(/\s*[?!]+\s*$|(?<!\.\.)\.$/g, (s) => (/^!/.test(s) && /\d!$/.test(String(texto).trim()) ? s : ''));
  if (!t || t.length > 2000) return null;
  try {
    const r = mexResolver(t);
    return r ? { texto: r, analise: { tipo: 'matematica-exata' }, avisos: ['Calculado neste aparelho com frações exatas, sem IA.'] } : null;
  } catch (e) { return null; }
}

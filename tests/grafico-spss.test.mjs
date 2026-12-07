// Central de gráficos no estilo SPSS — lotes 1 a 11 (lote 1: P-P plot e resíduos da regressão (ZRESID × ZPRED). Números conferidos por cálculo independente.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { graficoDesenhar } from '../shared/grafico-cadeia.mjs';

const csv = readFileSync(new URL('./dados-spss.csv', import.meta.url), 'utf8');
const col = (nome) => { const [cab, ...ls] = csv.trim().split(/\r?\n/).map((l) => l.split(';')), i = cab.indexOf(nome); return ls.map((l) => Number(l[i].replace(',', '.'))); };
const media = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const dp = (a) => { const m = media(a); return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1)); };

test('resíduos da regressão: ZRESID e ZPRED conferem com o cálculo independente (mínimos quadrados)', () => {
  const r = graficoDesenhar('resíduos da regressão de nota em idade', csv);
  assert.equal(r.analise, 'residuos');
  assert.ok(r.svg && !/NaN|undefined|Infinity/.test(r.svg));
  const y = col('nota'), x = col('idade'), n = y.length, mx = media(x), my = media(y);
  const b = x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0) / x.reduce((s, v) => s + (v - mx) ** 2, 0), a = my - b * mx;
  const f = x.map((v) => a + b * v), e = y.map((v, i) => v - f[i]), se = Math.sqrt(e.reduce((s, v) => s + v * v, 0) / (n - 2)), mf = media(f), sf = dp(f);
  const linhas = r.csv.replace('﻿', '').trim().split(/\r?\n/).slice(1).map((l) => l.split(';').map((v) => Number(v.replace(',', '.'))));
  assert.equal(linhas.length, n);
  linhas.forEach((l, i) => { assert.ok(Math.abs(l[0] - (f[i] - mf) / sf) < 2e-3, 'ZPRED ' + i); assert.ok(Math.abs(l[1] - e[i] / se) < 2e-3, 'ZRESID ' + i); });
  assert.ok(Math.abs(media(linhas.map((l) => l[1]))) < 2e-3, 'resíduos têm média zero');
  assert.match(r.texto, /nota = /);
});

test('resíduos: pede as duas colunas quando falta uma; filtro vale; valor atípico (|Z| > 3) é contado', () => {
  assert.match(graficoDesenhar('resíduos da regressão de nota', csv).texto, /duas colunas numéricas/);
  const f = graficoDesenhar('resíduos da regressão de nota em idade onde idade >= 40', csv);
  assert.ok(f.svg); assert.match(f.texto, /Filtro/);
  const base = csv.trim().split(/\r?\n/); base.push('41;3,0;1;1;1;1;1;1;1;0;99,0');                       // um caso muito fora da reta
  const r = graficoDesenhar('resíduos da regressão de nota em idade', base.join('\n'));
  assert.match(r.texto, /1 caso\(s\) com \|resíduo padronizado\| > 3/);
  assert.match(r.svg, /#d44a4a/);
});

test('P-P plot: proporções esperadas conferem com a normal; a diagonal e os pontos são desenhados; por grupo', () => {
  const r = graficoDesenhar('pp plot de nota', csv);
  assert.equal(r.analise, 'pp');
  assert.ok(r.svg && !/NaN|undefined|Infinity/.test(r.svg));
  const y = col('nota').sort((p, q) => p - q), m = media(y), s = dp(y), cdf = (z) => { let t = 0.5 * Math.abs(z) , k = 1 / (1 + 0.2316419 * Math.abs(z)); const d = 0.3989423 * Math.exp(-z * z / 2), p = d * k * (0.3193815 + k * (-0.3565638 + k * (1.781478 + k * (-1.821256 + k * 1.330274)))); void t; return z > 0 ? 1 - p : p; };
  const linhas = r.csv.replace('﻿', '').trim().split(/\r?\n/).slice(1).map((l) => l.split(';').map((v) => Number(v.replace(',', '.'))));
  linhas.forEach((l, i) => { assert.ok(Math.abs(l[1] - (i + 0.5) / y.length) < 2e-4); assert.ok(Math.abs(l[2] - cdf((y[i] - m) / s)) < 6e-4, 'esperada ' + i); });
  const g = graficoDesenhar('p-p plot de nota por sexo', csv); assert.ok(g.svg);
  assert.match(graficoDesenhar('pp plot', csv).texto, /./);
});

test('estilo SPSS: não captura perguntas comuns e colunas que identificam pessoas ficam de fora', () => {
  assert.ok(!graficoDesenhar('quanto é a média de nota?', csv));
  const tab = 'nome;idade;nota\n' + Array.from({ length: 20 }, (_, i) => 'Pessoa' + i + ';' + (20 + i) + ';' + (5 + (i % 4) + i / 10)).join('\n');
  const r = graficoDesenhar('resíduos da regressão de nota em nome', tab);
  assert.ok(!r || !/nome/i.test(String(r.csv || '')), 'a coluna nome não pode entrar');
});

test('histograma com curva normal: legenda no estilo SPSS traz média, desvio padrão e N conferidos', () => {
  const y = col('nota'), r = graficoDesenhar('histograma de nota com curva normal', csv);
  assert.equal(r.analise, 'histnormal');
  const fmt = (v) => v.toFixed(2).replace('.', ',');
  assert.ok(r.svg.includes('Média = ' + fmt(media(y))), 'média');
  assert.ok(r.svg.includes('Desvio padrão = ' + fmt(dp(y))), 'desvio padrão');
  assert.ok(r.svg.includes('N = ' + y.length), 'N');
  assert.ok(!/NaN|undefined|Infinity/.test(r.svg));
});

// ---- gráfico de perfil (médias por dois fatores)
const tabPerfil = (() => {
  const L = ['nota;sexo;turma'];
  const base = { 'F|A': [6, 7, 8, 7], 'F|B': [5, 5, 6, 8], 'M|A': [4, 5, 5, 6], 'M|B': [9, 8, 9, 10] };
  Object.entries(base).forEach(([k, v]) => { const [s, t] = k.split('|'); v.forEach((n) => L.push(n + ';' + s + ';' + t)); });
  return L.join('\n');
})();

test('gráfico de perfil: médias, DP e IC 95% por célula conferidos à mão; sexo no eixo X, uma linha por turma', () => {
  const r = graficoDesenhar('gráfico de perfil de nota por sexo e turma', tabPerfil);
  assert.equal(r.analise, 'perfil');
  assert.ok(r.svg && !/NaN|undefined|Infinity/.test(r.svg));
  const lin = r.csv.replace('﻿', '').trim().split(/\r?\n/).slice(1).map((l) => l.split(';'));
  assert.equal(lin.length, 4);
  const num = (v) => Number(v.replace(',', '.')), cel = (s, t) => lin.find((l) => l[0] === s && l[1] === t);
  assert.equal(num(cel('F', 'A')[3]), 7);            // (6+7+8+7)/4
  assert.equal(num(cel('M', 'B')[3]), 9);            // (9+8+9+10)/4
  assert.ok(Math.abs(num(cel('F', 'B')[4]) - Math.sqrt(2)) < 1e-3, 'DP de 5,5,6,8 = raiz de 2');
  const tc = 3.1824, h = tc * Math.sqrt(2) / 2;     // t(0,975; 3 gl) × EP
  assert.ok(Math.abs(num(cel('F', 'B')[5]) - (6 - h)) < 2e-3 && Math.abs(num(cel('F', 'B')[6]) - (6 + h)) < 2e-3, 'IC 95%');
  assert.match(r.texto, /Maior média: 9/);
});

test('gráfico de perfil: sem os dois fatores pede como fazer; filtro vale; combinação vazia é avisada', () => {
  assert.match(graficoDesenhar('gráfico de perfil de nota por sexo', tabPerfil).texto, /dois fatores/);
  assert.match(graficoDesenhar('gráfico de perfil de nota por sexo e turma onde nota >= 6', tabPerfil).texto, /Filtro/);
  const sem = tabPerfil.split('\n').filter((l) => !/^9;M;B|^8;M;B|^10;M;B/.test(l) && !/^9;M;B/.test(l)).join('\n');
  assert.match(graficoDesenhar('gráfico de perfil de nota por sexo e turma', sem).texto, /sem nenhum caso/);
});

// ---- lote 4: dendrograma. Conferido contra uma versão ingênua (recalcula tudo dos membros, sem Lance-Williams) e, na construção, contra o scipy.
function ingenuo(Z, metodo) {
  let gr = Z.map((_, i) => [i]); const d2 = (a, b) => a.reduce((s, v, j) => s + (v - b[j]) ** 2, 0), out = [];
  const cent = (m) => Z[0].map((_, j) => media(m.map((i) => Z[i][j])));
  const ess = (m) => { const c = cent(m); return m.reduce((s, i) => s + d2(Z[i], c), 0); };
  while (gr.length > 1) {
    let melhor = null;
    for (let i = 0; i < gr.length; i++) for (let j = i + 1; j < gr.length; j++) {
      const ds = []; gr[i].forEach((p) => gr[j].forEach((q) => ds.push(d2(Z[p], Z[q])))); let h;
      if (metodo === 'ward') h = 2 * (ess(gr[i].concat(gr[j])) - ess(gr[i]) - ess(gr[j]));
      else if (metodo === 'completa') h = Math.max(...ds); else if (metodo === 'simples') h = Math.min(...ds); else h = media(ds);
      if (!melhor || h < melhor.h - 1e-12) melhor = { i: i, j: j, h: h };
    }
    out.push(melhor.h); const novo = gr[melhor.i].concat(gr[melhor.j]); gr = gr.filter((_, k) => k !== melhor.i && k !== melhor.j).concat([novo]);
  }
  return out;
}
test('dendrograma: coeficientes das junções conferem (média, Ward, completa, simples) e a escala vai de 0 a 25', () => {
  const linhas = csv.trim().split(/\r?\n/).slice(0, 31), base = linhas.join('\n');   // 30 casos: sem amostragem
  const cols = ['idade', 'renda', 'nota'], [cab, ...ls] = linhas.map((l) => l.split(';')), X = ls.map((l) => cols.map((c) => Number(l[cab.indexOf(c)].replace(',', '.'))));
  const mu = cols.map((_, j) => media(X.map((r) => r[j]))), sd = cols.map((_, j) => dp(X.map((r) => r[j]))), Z = X.map((r) => r.map((v, j) => (v - mu[j]) / sd[j]));
  const todos = {};
  for (const [m, txt] of [['media', ''], ['ward', ' método de ward'], ['completa', ' ligação completa'], ['simples', ' ligação simples']]) {
    const r = graficoDesenhar('dendrograma de idade, renda e nota' + txt, base);
    assert.equal(r.analise, 'dendro'); assert.ok(r.svg && !/NaN|undefined|Infinity/.test(r.svg));
    const lin = r.csv.replace('﻿', '').trim().split(/\r?\n/).slice(1).map((l) => l.split(';')), coef = lin.map((l) => Number(l[3].replace(',', '.'))), esc = lin.map((l) => Number(l[4].replace(',', '.')));
    const esp = ingenuo(Z, m); assert.equal(coef.length, 29); todos[m] = coef;
    coef.forEach((v, i) => assert.ok(Math.abs(v - esp[i]) < 2e-3, m + ' etapa ' + (i + 1) + ': ' + v + ' × ' + esp[i]));
    assert.ok(Math.abs(esc[28] - 25) < 1e-3, 'última junção = 25'); esc.forEach((v, i) => i && assert.ok(v >= esc[i - 1] - 1e-9, 'junções não decrescem'));
  }
  assert.notDeepEqual(todos.simples, todos.completa);
});

test('dendrograma: corte em k grupos, limite de 60 casos, mínimo de colunas e dados que identificam pessoas', () => {
  const r = graficoDesenhar('dendrograma de idade, renda e nota com 3 grupos', csv);
  assert.match(r.texto, /Cortei em 3 grupos/); assert.match(r.csv, /Caso;Grupo \(3\)/);
  const gr = r.csv.split(/\r?\n/).slice(-121).filter((l) => /^Caso \d+;\d$/.test(l)).map((l) => +l.split(';')[1]);
  assert.equal(new Set(gr).size, 3); assert.equal(gr.length, 60);
  assert.match(r.texto, /usei 60/);                                                       // 120 casos → amostra de 60, avisada
  assert.match(graficoDesenhar('dendrograma de nota', csv).texto, /ao menos duas colunas/);
  const tab = 'nome;idade;nota\n' + Array.from({ length: 20 }, (_, i) => 'Pessoa' + i + ';' + (20 + i) + ';' + (5 + (i % 4) + i / 10)).join('\n');
  const p = graficoDesenhar('dendrograma de idade e nota', tab); assert.ok(!/Pessoa/.test(p.svg + p.csv), 'nomes não entram');
  assert.ok(!graficoDesenhar('quanto é a média de nota?', csv));
});

// ---- lote 5: gráfico de componentes (cargas CP1 × CP2), conferido com numpy (eigh da matriz de correlação)
test('gráfico de componentes: cargas e % da variância conferem com o cálculo independente', () => {
  const r = graficoDesenhar('gráfico de componentes de t1, t2, t3, j1, j2', csv);
  assert.equal(r.analise, 'cargas'); assert.ok(r.svg && !/NaN|undefined|Infinity/.test(r.svg));
  const lin = r.csv.replace('﻿', '').trim().split(/\r?\n/), cargas = lin.slice(1, 6).map((l) => l.split(';').slice(1).map((v) => Number(v.replace(',', '.'))));
  const cols = ['t1', 't2', 't3', 'j1', 'j2'].map(col), k = cols.length, R = cols.map((a) => cols.map((b) => { const ma = media(a), mb = media(b); return a.reduce((s, v, i) => s + (v - ma) * (b[i] - mb), 0) / Math.sqrt(a.reduce((s, v) => s + (v - ma) ** 2, 0) * b.reduce((s, v) => s + (v - mb) ** 2, 0)); }));
  // potência com deflação: autovalores/vetores dominantes, independente da rotina do Paulus
  let M = R.map((l) => l.slice()); const comp = [];
  for (let c = 0; c < 2; c++) {
    let v = Array.from({ length: k }, (_, i) => 1 + i * 0.1), lam = 0;
    for (let it = 0; it < 5000; it++) { const w = M.map((l) => l.reduce((s, x, j) => s + x * v[j], 0)); lam = Math.sqrt(w.reduce((s, x) => s + x * x, 0)); v = w.map((x) => x / lam); }
    let m = 0; v.forEach((x, j) => { if (Math.abs(x) > Math.abs(v[m])) m = j; }); if (v[m] < 0) v = v.map((x) => -x);
    comp.push({ lam: lam, carga: v.map((x) => x * Math.sqrt(lam)) }); M = M.map((l, i) => l.map((x, j) => x - lam * v[i] * v[j]));
  }
  for (let j = 0; j < k; j++) { assert.ok(Math.abs(cargas[j][0] - comp[0].carga[j]) < 2e-3, 'CP1 ' + j); assert.ok(Math.abs(cargas[j][1] - comp[1].carga[j]) < 2e-3, 'CP2 ' + j); }
  assert.match(r.texto, new RegExp('CP1 explica ' + (comp[0].lam / k * 100).toFixed(1).replace('.', ',') + '%'));
  assert.match(graficoDesenhar('gráfico de componentes de t1 e t2', csv).texto, /ao menos 3 colunas/);
});

// ---- lote 6: curva de sobrevivência (Kaplan-Meier) e log-rank, conferidos com o lifelines 0.30.3 (3 grupos, empates e censura)
const KM_CSV = 'meses;desligou;turma\n8;1;A\n7;1;B\n6;0;C\n10;1;A\n2;0;B\n31;1;C\n1;0;A\n18;1;B\n6;1;C\n4;1;A\n4;0;B\n4;1;C\n10;1;A\n7;1;B\n18;1;C\n3;1;A\n20;1;B\n8;0;C\n4;1;A\n6;0;B\n2;1;C\n2;1;A\n8;1;B\n8;1;C\n23;1;A\n4;1;B\n6;1;C\n13;1;A\n4;1;B\n1;0;C\n4;1;A\n7;1;B\n7;1;C\n15;0;A\n1;1;B\n9;1;C';
test('curva de sobrevivência: S(t), medianas e log-rank conferem com o lifelines', () => {
  const r = graficoDesenhar('curva de sobrevivência de meses e desligou por turma', KM_CSV);
  assert.equal(r.analise, 'sobrevida'); assert.ok(r.svg && !/NaN|undefined|Infinity/.test(r.svg));
  const exp = { A: { med: 8, S: [0.818182, 0.545455, 0.272727] }, B: { med: 7, S: [0.916667, 0.733333, 0.244444] }, C: { med: 8, S: [0.909091, 0.636364, 0.282828] } };
  const lin = r.csv.replace('﻿', '').trim().split(/\r?\n/).slice(1).map((l) => l.split(';')), num = (v) => Number(v.replace(',', '.'));
  for (const k of ['A', 'B', 'C']) {
    const mine = lin.filter((l) => l[0] === k);
    [3, 6, 10].forEach((t, i) => { const ult = mine.filter((l) => num(l[1]) <= t).pop(); assert.ok(Math.abs(num(ult[5]) - exp[k].S[i]) < 2e-4, k + ' S(' + t + ')'); });
    assert.match(r.texto, new RegExp(k + ': \\d+ evento\\(s\\) em \\d+ casos; mediana de sobrevivência = ' + exp[k].med + '[,.;]'));
  }
  assert.match(r.texto, /χ²\(2\) = 0,343, p = 0,8423/);
  const um = graficoDesenhar('kaplan-meier de meses e desligou', KM_CSV); assert.ok(um.svg && !/Log-rank/.test(um.svg));
  assert.match(graficoDesenhar('curva de sobrevivência de meses', KM_CSV).texto, /duas colunas numéricas/);
});

// ---- lote 7: caule e folhas. Conferido por reconstrução: cada valor truncado na unidade da folha tem de cair no caule e na folha certos.
test('caule e folhas: cada caso aparece uma vez, no caule e na folha certos (inteiros e decimais), com o CSV e o desenho', () => {
  for (const [nome, unid] of [['idade', 1], ['renda', 0.1]]) {
    const r = graficoDesenhar('caule e folhas de ' + nome, csv);
    assert.equal(r.analise, 'caule'); assert.ok(r.svg && !/NaN|undefined|Infinity/.test(r.svg));
    const v = col(nome), lin = r.csv.replace('﻿', '').trim().split(/\r?\n/).slice(1).map((l) => l.split(';')), esp = new Map();
    v.forEach((x) => { const u = Math.floor(Math.round(x / unid * 1e6) / 1e6 + 1e-9), cau = Math.floor(u / 10), f = u % 10; esp.set(cau, (esp.get(cau) || []).concat([f])); });
    const obt = new Map(); let ext = 0;
    lin.forEach((l) => { if (/Extremos/.test(l[2])) { ext += Number(l[1]); return; } const c = Number(l[2]); obt.set(c, (obt.get(c) || []).concat(l[3].split('').map(Number))); assert.equal(l[3].length, Number(l[1]), 'frequência = nº de folhas'); });
    const q = (a) => a.slice().sort((p, s) => p - s), tot = Array.from(obt.values()).reduce((a, l) => a + l.length, 0);
    assert.equal(tot + ext, v.length, nome + ': todo caso aparece uma vez');
    if (!ext) for (const [c, fs] of esp) assert.deepEqual(q(obt.get(c) || []), q(fs), nome + ' caule ' + c);
    assert.match(r.svg, /Frequência/);
  }
  // valor muito fora vai para "Extremos"; inteiros não ganham folha decimal falsa; coluna constante é recusada
  const base = csv.trim().split(/\r?\n/); base.push('41;3,0;1;1;1;1;1;1;1;0;99,0');
  const e = graficoDesenhar('caule e folhas de nota', base.join('\n')); assert.match(e.csv, /Extremos \(cima\);99/); assert.ok(e.csv.split(/\r?\n/).filter((l) => /^nota;\d+;\d/.test(l)).every((l) => Number(l.split(';')[1]) < 40), 'o extremo não distorce a escala');
  assert.ok(!graficoDesenhar('quanto é a média de nota?', csv));
});

// ---- lote 8: casos influentes (D de Cook e alavancagem), conferidos com o statsmodels 0.14 (OLS nota ~ idade, 120 casos)
test('casos influentes: distância de Cook e alavancagem conferem com o statsmodels', () => {
  const r = graficoDesenhar('distância de Cook da regressão de nota em idade', csv);
  assert.equal(r.analise, 'cook'); assert.ok(r.svg && !/NaN|undefined|Infinity/.test(r.svg));
  const lin = r.csv.replace('﻿', '').trim().split(/\r?\n/).slice(1).map((l) => l.split(';').map((v) => Number(v.replace(',', '.'))));
  assert.equal(lin.length, 120);
  [0.002267746, 0.02171197832, 0.00000998525, 0.009143614, 0.002428797].forEach((d, i) => assert.ok(Math.abs(lin[i][5] - d) < 2e-4, 'Cook ' + i + ': ' + lin[i][5]));
  [0.008555564, 0.010510747, 0.008617188].forEach((h, i) => assert.ok(Math.abs(lin[i][3] - h) < 2e-4, 'alavancagem ' + i));
  const mx = lin.reduce((a, l) => (l[5] > a[5] ? l : a), lin[0]); assert.equal(mx[0], 23); assert.ok(Math.abs(mx[5] - 0.06955024) < 2e-4);
  assert.match(r.texto, /Caso 23/);
  assert.match(graficoDesenhar('distância de Cook de nota', csv).texto, /duas colunas numéricas/);
  const base = csv.trim().split(/\r?\n/); base.push('90;3,0;1;1;1;1;1;1;1;0;99,0');                // caso muito fora: aparece como influente
  assert.match(graficoDesenhar('casos influentes da regressão de nota em idade', base.join('\n')).texto, /Caso 121/);
});

// ------------------------------------------------------------------ lote 9: Q-Q destendenciado, histograma dos resíduos, histogramas em painéis
const linhasCsv = (r) => r.csv.replace(/^\uFEFF/, '').trim().split(/\r?\n/).slice(1).map((l) => l.split(';'));
const num = (t) => Number(String(t).replace(',', '.'));
// normal padrão independente: CDF por erf (Abramowitz-Stegun 7.1.26) e inversa por bisseção
const erf = (x) => { const t = 1 / (1 + 0.3275911 * Math.abs(x)), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
const cdfN = (z) => 0.5 * (1 + erf(z / Math.SQRT2));
const invN = (p) => { let a = -8, b = 8; for (let i = 0; i < 80; i++) { const m = (a + b) / 2; if (cdfN(m) < p) a = m; else b = m; } return (a + b) / 2; };
// tabela com uma coluna de categorias (turma A/B/C) por cima dos dados do SPSS
const csvTurma = (() => { const L = csv.trim().split(/\r?\n/); return [L[0] + ';turma'].concat(L.slice(1).map((l, i) => l + ';' + 'ABC'[i % 3])).join('\n'); })();

test('Q-Q destendenciado: desvio = observado − esperado na normal (posições de Blom) e a linha em zero é desenhada', () => {
  const r = graficoDesenhar('qq destendenciado de nota', csv);
  assert.equal(r.analise, 'qqd'); assert.ok(r.svg && !/NaN|undefined|Infinity/.test(r.svg));
  const y = col('nota').sort((p, q) => p - q), m = media(y), s = dp(y), n = y.length, L = linhasCsv(r);
  assert.equal(L.length, n);
  L.forEach((l, i) => { const esp = m + s * invN((i + 1 - 0.375) / (n + 0.25)); assert.ok(Math.abs(num(l[1]) - y[i]) < 1e-9, 'observado ' + i); assert.ok(Math.abs(num(l[2]) - (y[i] - esp)) < 5e-3, 'desvio ' + i); assert.ok(Math.abs(num(l[3]) - esp) < 5e-3, 'esperado ' + i); });
  assert.match(r.texto, /maior desvio/);
  assert.match(graficoDesenhar('q-q normal destendenciado de nota por turma', csvTurma).texto, /A: maior desvio/);
  assert.equal(graficoDesenhar('qq plot de nota', csv).analise, 'qq');            // o QQ comum continua o mesmo
});

test('histograma dos resíduos: contagens, média zero e DP conferem com os resíduos padronizados independentes', () => {
  const r = graficoDesenhar('histograma dos resíduos da regressão de nota em idade', csv);
  assert.equal(r.analise, 'reshist'); assert.ok(r.svg && !/NaN|undefined|Infinity/.test(r.svg));
  const y = col('nota'), x = col('idade'), n = y.length, mx = media(x), my = media(y);
  const b = x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0) / x.reduce((s, v) => s + (v - mx) ** 2, 0), a = my - b * mx;
  const e = y.map((v, i) => v - (a + b * x[i])), se = Math.sqrt(e.reduce((s, v) => s + v * v, 0) / (n - 2)), zr = e.map((v) => v / se);
  const L = linhasCsv(r); assert.equal(L.reduce((s, l) => s + num(l[2]), 0), n);
  L.forEach((l, i) => { const lo = num(l[0]), hi = num(l[1]), c = zr.filter((v) => v >= lo - 1e-9 && (i === L.length - 1 ? v <= hi + 1e-9 : v < hi - 1e-9)).length; assert.equal(num(l[2]), c, 'faixa ' + i); });
  assert.ok(Math.abs(media(zr)) < 1e-9); assert.match(r.texto, new RegExp('DP|desvio-padrão ' + String(Math.round(dp(zr) * 1000) / 1000).replace('.', ',')));
  assert.match(r.svg, /Média = /); assert.match(r.svg, /N = 120/);
  assert.match(graficoDesenhar('histograma dos resíduos da regressão de nota', csv).texto, /duas colunas numéricas/);
  assert.equal(graficoDesenhar('resíduos da regressão de nota em idade', csv).analise, 'residuos');   // o gráfico de dispersão dos resíduos continua o mesmo
});

test('histogramas em painéis: um painel por grupo, mesmas faixas, N, média e DP conferidos; "painéis" não vira pequenos múltiplos', () => {
  const nota = col('nota'), g = nota.map((_, i) => 'ABC'[i % 3]);
  ['histogramas de nota por turma', 'histogramas em painéis de nota por turma', 'histograma em painéis de nota por turma'].forEach((p) => assert.equal(graficoDesenhar(p, csvTurma).analise, 'histpaineis', p));
  const r = graficoDesenhar('histogramas de nota por turma', csvTurma);
  assert.ok(r.svg && !/NaN|undefined|Infinity/.test(r.svg)); assert.equal((r.svg.match(/Desvio padrão = /g) || []).length, 3);
  const L = linhasCsv(r), grupos = ['A', 'B', 'C'];
  grupos.forEach((k) => {
    const xs = nota.filter((_, i) => g[i] === k), lk = L.filter((l) => l[0] === k);
    assert.equal(lk.reduce((s, l) => s + num(l[3]), 0), xs.length, 'N de ' + k);
    assert.ok(new RegExp(k + ': média ' + String(Math.round(media(xs) * 100) / 100).replace('.', ',')).test(r.texto), 'média de ' + k);
    assert.ok(new RegExp('DP ' + String(Math.round(dp(xs) * 100) / 100).replace('.', ',')).test(r.texto), 'DP de ' + k);
    lk.forEach((l) => { const lo = num(l[1]), hi = num(l[2]), c = xs.filter((v) => v >= lo - 1e-9 && v < hi - 1e-9).length + (hi === num(lk[lk.length - 1][2]) ? xs.filter((v) => Math.abs(v - hi) < 1e-9).length : 0); assert.equal(num(l[3]), c, k + ' ' + lo); });
  });
  const faixas = (k) => L.filter((l) => l[0] === k).map((l) => l[1] + '|' + l[2]).join(); assert.equal(faixas('A'), faixas('B')); assert.equal(faixas('A'), faixas('C'));
  assert.equal(graficoDesenhar('histograma de nota por turma', csvTurma).analise, 'histograma');          // singular continua no histograma de sempre
});

// ------------------------------------------------------------------ lote 10: reta de regressão com IC 95% e intervalo de predição
test('reta com IC 95%: previsto, IC da média e intervalo de predição conferem com o cálculo independente (t de 118 gl = 1,980272)', () => {
  const r = graficoDesenhar('reta de regressão com IC de nota em idade', csv);
  assert.equal(r.analise, 'retaic'); assert.ok(r.svg && !/NaN|undefined|Infinity/.test(r.svg));
  const y = col('nota'), x = col('idade'), n = y.length, mx = media(x), my = media(y), sxx = x.reduce((s, v) => s + (v - mx) ** 2, 0);
  const b = x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0) / sxx, a = my - b * mx, s = Math.sqrt(y.reduce((q, v, i) => q + (v - a - b * x[i]) ** 2, 0) / (n - 2)), t = 1.980272;
  const L = linhasCsv(r).map((l) => l.map(num)); assert.equal(L.length, 41);
  L.forEach((l, i) => {
    const xi = l[0], f = a + b * xi, hm = t * s * Math.sqrt(1 / n + (xi - mx) ** 2 / sxx), hp = t * s * Math.sqrt(1 + 1 / n + (xi - mx) ** 2 / sxx);
    assert.ok(Math.abs(l[1] - f) < 2e-3 && Math.abs(l[2] - (f - hm)) < 2e-3 && Math.abs(l[3] - (f + hm)) < 2e-3 && Math.abs(l[4] - (f - hp)) < 2e-3 && Math.abs(l[5] - (f + hp)) < 2e-3, 'linha ' + i);
  });
  assert.ok(L[0][0] === Math.min(...x) && L[40][0] === Math.max(...x));
  assert.match(r.texto, /erro-padrão da estimativa/); assert.match(r.texto, /casos .* ficam dentro/);
  assert.match(graficoDesenhar('reta de regressão com IC de nota', csv).texto, /duas colunas numéricas/);
  assert.equal(graficoDesenhar('dispersão de nota e idade com tendência', csv).analise, 'dispersao');
  assert.ok(graficoDesenhar('intervalo de predição de nota em idade onde idade >= 30', csv).texto.includes('Filtro'));
});

// ------------------------------------------------------------------ lote 11: boxplot com testes de normalidade (Shapiro-Wilk e Kolmogorov-Smirnov com Lilliefors)
test('boxplot com testes de normalidade: W, D e p conferem com scipy/statsmodels; atípico extremo traz o número da linha', () => {
  const x = Array.from({ length: 30 }, (_, i) => (i + 1) ** 2).concat([2500]);
  const tab = 'valor;idade\n' + x.map((v, i) => v + ';' + (20 + i)).join('\n');
  const r = graficoDesenhar('boxplot com testes de normalidade de valor', tab);
  assert.equal(r.analise, 'boxnorm'); assert.ok(r.svg && !/NaN|undefined|Infinity/.test(r.svg));
  const l = linhasCsv(r)[0];
  assert.equal(num(l[1]), 31); assert.equal(num(l[2]), 72.5); assert.equal(num(l[4]), 552.5);           // quartis (numpy, interpolação linear)
  assert.ok(Math.abs(num(l[5]) - 0.211493) < 5e-4, 'D de Lilliefors'); assert.ok(Math.abs(num(l[6]) - 0.001107) < 3e-4, 'p de Lilliefors (statsmodels, aproximação)');
  assert.ok(Math.abs(num(l[7]) - 0.696017) < 5e-4, 'W de Shapiro-Wilk'); assert.ok(num(l[8]) < 1e-4, 'p de Shapiro-Wilk');
  assert.match(l[9], /^31: .*extremo/); assert.match(r.svg, /Caso 31/); assert.match(r.texto, /normalidade rejeitada/); assert.match(r.svg, /#d44a4a/);
});

test('boxplot com testes de normalidade: por grupo (valores de referência do scipy e do statsmodels), nomes ficam de fora e o boxplot simples continua o mesmo', () => {
  const r = graficoDesenhar('boxplot com testes de normalidade de nota por turma', csvTurma);
  assert.equal(r.analise, 'boxnorm');
  const ref = { A: [0.979327, 0.664551, 0.090283, 0.556446], B: [0.981852, 0.757734, 0.085862, 0.636657], C: [0.967599, 0.301280, 0.096487, 0.453274] };
  linhasCsv(r).forEach((l) => { const [W, pW, D, pD] = ref[l[0]]; assert.ok(Math.abs(num(l[7]) - W) < 5e-4 && Math.abs(num(l[8]) - pW) < 5e-4 && Math.abs(num(l[5]) - D) < 5e-4, l[0]); assert.ok(Math.abs(num(l[6]) - pD) < 0.015, 'p de Lilliefors (aproximado acima de 0,10) ' + l[0]); });
  assert.equal(graficoDesenhar('gráficos de normalidade com testes de nota', csv).analise, 'boxnorm');
  assert.equal(graficoDesenhar('boxplot de nota por turma', csvTurma).analise, 'boxplot');
  assert.match(graficoDesenhar('boxplot com testes de normalidade de turma', 'turma;grupo\n' + Array.from({ length: 12 }, (_, i) => 'ABC'[i % 3] + ';' + 'XY'[i % 2]).join('\n')).texto, /coluna numérica/);
  const tab = 'nome;nota\n' + Array.from({ length: 12 }, (_, i) => 'Pessoa' + i + ';' + (5 + (i % 5) + i / 10)).join('\n');
  assert.ok(!/Pessoa|nome/i.test(graficoDesenhar('boxplot com testes de normalidade de nota', tab).svg), 'nomes não entram');
});

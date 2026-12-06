// Central de gráficos no estilo SPSS — lotes 1 a 4 (lote 1: P-P plot e resíduos da regressão (ZRESID × ZPRED). Números conferidos por cálculo independente.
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

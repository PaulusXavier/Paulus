// Lote 2 das análises no estilo SPSS. Referências: scipy 1.18 (kendalltau, fisher_exact), statsmodels (OLS, Table2x2, TTestIndPower), sklearn (KMeans, silhouette).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { psiLerTabela } from '../shared/psicometria.mjs';
import { spss2RespostaDoPedido, s2Poder } from '../shared/est-spss2.mjs';
import { spssRoteiroTexto } from '../shared/est-spss.mjs';

const tb = psiLerTabela(readFileSync('tests/dados-spss.csv', 'utf8'));
const R = (q, t = tb) => spss2RespostaDoPedido(q, t);
const tem = (t, re) => assert.match(t, re);

test('Fisher com números digitados confere com scipy/statsmodels (OR 7,2; RR 2,82; p = 0,0253)', () => {
  const r = R('fisher 12 5 3 9', null);
  assert.equal(r.analise, 's2-fisher');
  tem(r.texto, /Fisher.*p = ,025/); tem(r.texto, /Razão de chances \(OR\) \| 7,20 \| 1,35 a 38,33/); tem(r.texto, /Risco relativo \(RR\) \| 2,82 \| 1,01 a 7,88/);
  tem(r.texto, /Yates: χ²\(1\) = 4,17, p = ,041/);
  assert.match(R('tabela 2x2 odds ratio 12 5 3 9', null).texto, /OR\) \| 7,20/);
});

test('Fisher entre duas colunas binárias da base', () => {
  const r = R('fisher entre sexo e y'); assert.equal(r.analise, 's2-fisher'); tem(r.texto, /Teste exato de Fisher/);
  assert.match(R('fisher entre idade e y').texto, /duas colunas com 2 valores/);
});

test('a regressão logística com "odds ratio" continua com o lote 1', () => {
  assert.equal(R('regressão logística de y em função de idade, odds ratio'), null);
});

test('tau-b de Kendall confere com scipy (t1×t2 = ,538; idade×nota = -,031, p = ,627)', () => {
  const r = R('kendall entre t1 e t2'); tem(r.texto, /τb \| z \| p/); tem(r.texto, /\| ,538 \|/); tem(r.texto, /< ,001/);
  const r2 = R('tau de kendall entre idade e nota'); tem(r2.texto, /-,031/); tem(r2.texto, /,627/);
  assert.equal(R('w de kendall do friedman'), null);
});

test('correlação parcial confere com resíduos OLS (r = ,109, p = ,239)', () => {
  const r = R('correlação parcial entre idade e escore controlando renda e nota');
  assert.equal(r.analise, 's2-parcial'); tem(r.texto, /Correlação parcial \| ,109 \| 116 \| ,239/);
  assert.match(R('correlação parcial entre idade e escore').texto, /controlando/);
});

test('regressão hierárquica confere com statsmodels (ΔR² = ,014; B de renda 0,166)', () => {
  const r = R('regressão hierárquica de nota: bloco 1 idade; bloco 2 renda e escore');
  assert.equal(r.analise, 's2-hier'); tem(r.texto, /Modelo 1 \| ,027 \| ,001/); tem(r.texto, /Modelo 2 \| ,121 \| ,015 \| -,011 \| ,014 \| 0,82 \(2, 116\) \| ,442/);
  tem(r.texto, /renda \(bloco 2\) \| 0,166 \| 0,145/); tem(r.texto, /\(Constante\) \| 6,154 \| 0,734/);
});

test('explorar traz quartis (SPSS: renda 2,2 a 3,5) e limites', () => {
  const r = R('explorar outliers de renda e idade'); assert.equal(r.analise, 's2-explorar'); tem(r.texto, /2,20 a 3,50/); tem(r.texto, /Limites \(1,5×AIQ\)/);
});

test('cluster: com k = 3 devolve três grupos e silhueta; sem k compara 2 a 6', () => {
  const a = R('cluster de idade, renda e escore em 3 grupos'); tem(a.texto, /Grupo 3/); tem(a.texto, /silhueta média = 0,241/); assert.ok(!/Escolha do número/.test(a.texto));
  const b = R('k-médias de idade, renda e escore'); tem(b.texto, /Escolha do número de grupos/); tem(b.texto, /\| 6 \|/);
});

test('cluster: soma de quadrados e silhueta coincidem com o sklearn (padronização com DP amostral: 264,2 × 119/120 = 262,0)', () => {
  const b = R('k-médias de idade, renda e escore'); tem(b.texto, /\| 2 \| 262,0 \| 0,247 \|/); tem(b.texto, /\| 3 \| 208,6 \| 0,241 \|/);
});

test('dados ausentes: relata padrão e casos completos', () => {
  const t = psiLerTabela('a;b;c\n1;2;3\n2;;4\n3;5;\n4;6;7\n5;7;8\n6;8;9\n');
  const r = R('padrão dos dados ausentes', t); tem(r.texto, /Casos completos.*: 4 de 6/); tem(r.texto, /b \| 1 \|/);
  const s = R('padrão dos dados ausentes'); tem(s.texto, /Não há dados ausentes/);
  assert.equal(R('o que é imputação?'), null);
});

test('poder e tamanho de amostra conferem com statsmodels', () => {
  tem(R('tamanho da amostra para teste t com d = 0,5 poder 80%', null).texto, /\| 64 por grupo \(128 no total\)/);
  tem(R('poder do teste t com n = 30 por grupo e d = 0,5', null).texto, /aproximadamente \*\*49%\*\*/);
  tem(R('tamanho de amostra para correlação r = 0,3', null).texto, /\| 85 \|/);
  tem(R('tamanho de amostra com margem de erro 5%', null).texto, /\| 385 \|/);
  tem(R('tamanho de amostra com margem de erro 5% e população 1200', null).texto, /\| 292 \|/);
  tem(R('tamanho de amostra comparar proporções p1 = 0,5 e p2 = 0,3', null).texto, /n por grupo \| 93 \|/);
  assert.equal(s2Poder('tamanho da amostra'), null);
});

test('o roteiro SPSS marca os novos itens como prontos', () => {
  const t = spssRoteiroTexto(); tem(t, /✅ Explorar/); tem(t, /✅ Tau-b de Kendall/); tem(t, /✅ Hierárquica/); tem(t, /✅ Análise de cluster/);
});

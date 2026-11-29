// Lote 1 das análises no estilo SPSS. Referências: scipy 1.18 (ttest_1samp, friedmanchisquare), sklearn (kappa, AUC) e BFGS direto para a logística.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { psiLerTabela } from '../shared/psicometria.mjs';
import { spssRespostaDoPedido, spssRoteiroTexto } from '../shared/est-spss.mjs';

const tb = psiLerTabela(readFileSync('tests/dados-spss.csv', 'utf8'));
const R = (q) => spssRespostaDoPedido(q, tb);
const tem = (t, re) => assert.match(t, re);

test('t de uma amostra confere com scipy (t = 3,4766, gl 119, p = 0,00071)', () => {
  const r = R('t de uma amostra de nota contra 6');
  assert.equal(r.analise, 'spss-uma'); tem(r.texto, /t\(119\) = 3,477, p < ,001/);
  assert.match(R('t de uma amostra de nota contra 6,5').texto, /contra 6,50/);
});

test('regressão logística confere: B, erro-padrão e -2LL', () => {
  const r = R('regressão logística de y em função de idade, renda e sexo');
  assert.equal(r.analise, 'spss-logistica');
  tem(r.texto, /\| idade \| 0,190 \| 0,038 /); tem(r.texto, /\| renda \| 0,130 \| 0,240 /); tem(r.texto, /\| sexo \| 0,422 \| 0,457 /);
  tem(r.texto, /\| \(Constante\) \| -8,552 \| 1,750 /); tem(r.texto, /modelo\) \| 118,22 /); tem(r.texto, /Nagelkerke \| ,409/);
  tem(r.texto, /Total \|  \|  \| 75,8/);
});

test('regressão logística recusa dependente com mais de 2 valores', () => {
  assert.match(R('regressão logística de j1 em função de idade').texto, /exatamente 2 valores.*j1 tem 3/);
});

test('Friedman confere com scipy (χ² = 76,063)', () => {
  const r = R('friedman entre t1, t2 e t3'); tem(r.texto, /χ²\(2\) = 76,06, p < ,001, N = 120/);
  assert.match(R('friedman entre t1 e t2').texto, /3 ou mais medidas/);
});

test('kappa de Cohen confere com sklearn (0,762)', () => {
  const r = R('kappa entre j1 e j2'); tem(r.texto, /κ = ,762/); tem(r.texto, /substancial/);
});

test('curva ROC: AUC confere com sklearn (0,645) e traz ponto de corte', () => {
  const r = R('curva ROC de escore para y'); tem(r.texto, /AUC\) \| ,645/); tem(r.texto, /Youden/);
});

test('McNemar em tabela 2x2 e pedido conceitual não dispara análise', () => {
  const csv = 'a;b\n' + Array.from({ length: 30 }, (_, i) => (i < 12 ? '1;1' : i < 20 ? '0;0' : i < 28 ? '1;0' : '0;1')).join('\n');
  const t2 = psiLerTabela(csv); const r = spssRespostaDoPedido('kappa entre a e b', t2);
  tem(r.texto, /McNemar/); tem(r.texto, /2 e 8 discordâncias/);
  assert.equal(R('o que é regressão logística?'), null);
});

test('roteiro do SPSS funciona com e sem base', () => {
  assert.match(spssRoteiroTexto(), /itens prontos/);
  assert.equal(spssRespostaDoPedido('quais as funções do spss', null).analise, 'spss-roteiro');
  assert.equal(spssRespostaDoPedido('regressão logística de y em x', null), null);
});

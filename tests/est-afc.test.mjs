// AFC por máxima verossimilhança e distância de Hellinger. Referência da AFC: otimização independente em scipy (BFGS) da mesma função de ajuste
// sobre tests/dados-psicometria.csv (n = 120): F = 0,68956, χ² = N·F = 82,747, gl = 26, φ = ,008; cargas ,623 ,628 ,717 ,603 −,004 ,811 ,610 ,736 ,690.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { psiLerTabela } from '../shared/psicometria.mjs';
import { afcRespostaDoPedido, afcSemBase, helDistancia } from '../shared/est-afc.mjs';

const tb = psiLerTabela(readFileSync('tests/dados-psicometria.csv', 'utf8'));
const R = (q, t = tb) => afcRespostaDoPedido(q, t);

test('AFC de dois fatores confere com o scipy (χ² 82,75, gl 26, cargas e correlação entre fatores)', () => {
  const r = R('AFC com f1 = q1 + q2 + q3 + q4; f2 = q5 + q6 + q7 + q8 + q9');
  assert.equal(r.analise, 'afc');
  const t = r.texto;
  assert.match(t, /χ² \(gl = 26\) \| 82,75/); assert.match(t, /Casos completos: 120/);
  assert.match(t, /\| F1 \| q1 \| ,623 \|/); assert.match(t, /\| F1 \| q3 \| ,717 \|/); assert.match(t, /\| F2 \| q6 \| ,811 \|/); assert.match(t, /\| F2 \| q5 \| -,004 \|/);
  assert.match(t, /F1 × F2 \| ,008/);
  assert.match(t, /RMSEA \[IC 90%\]/); assert.match(t, /Ômega total/);
});

test('"q1 a q4" e um fator só; fator com 1 item e item repetido dão erro claro', () => {
  assert.match(R('AFC com f1 = q1 a q4; f2 = q5 a q9').texto, /gl = 26/);
  assert.match(R('AFC com f1 = q1 + q2 + q3 + q4 + q5 + q6 + q7 + q8 + q9').texto, /Casos completos: 120/);
  assert.match(R('AFC com f1 = q1; f2 = q2 + q3 + q4').texto, /só 1 item/);
  assert.match(R('AFC com f1 = q1 + q2 + q3; f2 = q3 + q4 + q5').texto, /aparece nos fatores/);
});

test('só responde a pedido de AFC ou Hellinger; conceito fica para a IA', () => {
  assert.equal(R('média da coluna q1'), null);
  assert.equal(R('o que é análise fatorial confirmatória', null), null);
  assert.match(afcSemBase('faça a AFC dos meus dados'), /Anexe um arquivo/);
  assert.equal(afcSemBase('o que é AFC'), null);
});

test('Hellinger: valores digitados e entre colunas', () => {
  assert.ok(Math.abs(helDistancia([10, 20, 30], [12, 18, 30]) - 0.034613) < 1e-5);
  assert.equal(helDistancia([1, 0], [0, 1]), 1);
  assert.equal(helDistancia([5, 5], [50, 50]), 0);
  const r = R('hellinger entre 10 20 30 e 12 18 30', null);
  assert.equal(r.analise, 'hellinger'); assert.match(r.texto, /H = ,035/);
  assert.match(R('hellinger entre q1 e q2').texto, /Distância de Hellinger entre q1 e q2/);
  assert.match(R('hellinger entre 10 20 e 12 18 30', null).texto, /mesmo número de categorias/);
});

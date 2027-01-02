import test from 'node:test';
import assert from 'node:assert/strict';
import '../console/isso.js';
const S = globalThis.PaulusIsso;

test('entende o "isso" sem pegar outras frases', () => {
  for (const t of ['resume isso', 'Resuma esse PDF', 'faz um resumo disso']) assert.equal(S.pedido(t), 'resumo', t);
  assert.equal(S.pedido('faz um gráfico disso'), 'grafico');
  for (const t of ['resuma a tipificação', 'o que é isso?', 'gráfico de barras por bairro']) assert.equal(S.pedido(t), '', t);
});

test('resume tabela e texto no aparelho', () => {
  const t = S.resumir({ nome: 'a.csv', texto: 'bairro;atendimentos;nis\nCentro;10;123\nCaranã;25;456' });
  assert.match(t, /2 linhas/); assert.match(t, /total 35/); assert.doesNotMatch(t, /\*\*nis/);
  assert.match(S.resumir({ nome: 'x.pdf', texto: 'O serviço de convivência atende crianças e idosos do território. As famílias participam das atividades do serviço toda semana.' }), /Trechos principais/);
});

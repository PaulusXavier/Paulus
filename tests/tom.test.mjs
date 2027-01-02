import test from 'node:test';
import assert from 'node:assert/strict';
import '../console/tom.js';
const T = globalThis.PaulusTom;

test('humor só em tarefa pessoal sem notícia ruim, e sem repetir toda hora', () => {
  assert.equal(T.temperar('despesas', 'paguei a água em atraso', 'Anotado.'), 'Anotado.');
  assert.equal(T.temperar('despesas', 'quanto falta pagar?', 'R$ 10.'), 'R$ 10.');
  assert.equal(T.temperar('APARTAMENTO', 'e as parcelas?', 'Há 1 em atraso.'), 'Há 1 em atraso.');
  assert.notEqual(T.temperar('despesas', 'paguei a água', 'Anotado.'), 'Anotado.');
  assert.equal(T.temperar('despesas', 'paguei a luz', 'Anotado.'), 'Anotado.');
});

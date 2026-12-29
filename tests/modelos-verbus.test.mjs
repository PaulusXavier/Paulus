import { test } from 'node:test';
import assert from 'node:assert/strict';

await import('../console/modelos-verbus.js');
const MV = globalThis.PaulusModelosVerbus;

test('lista e pedido com nome e campos', () => {
  assert.deepEqual(MV.pedido('modelos'), { lista: true });
  const p = MV.pedido('estudo de caso de Maria da Silva, cpf: 000.000.000-00, bairro: Centenário');
  assert.equal(p.tipo, 'estudo');
  assert.deepEqual(p.campos, { cpf: '000.000.000-00', bairro: 'Centenário', nome: 'Maria da Silva' });
  assert.equal(MV.pedido('abrir ficha conviver').tipo, 'ficha');
  assert.equal(MV.pedido('faça uma declaração de entrega de cesta para João Souza').tipo, 'cesta');
  assert.equal(MV.pedido('encaminhamento de Ana Lima no Verbus').tipo, 'encaminhamento');
});

test('redação, dúvidas e o encaminhamento em PDF seguem como antes', () => {
  for (const t of ['estudo de caso', 'como fazer um estudo de caso?', 'faça um estudo de caso de um adolescente fora da escola',
    'faça um relatório informativo sobre a visita', 'encaminhamento de João Souza para o CREAS', 'modelos de ofício', 'desligamento do computador']) {
    assert.equal(MV.pedido(t), null, t);
  }
});

test('avisa o campo que o modelo não tem', () => {
  assert.deepEqual(MV.separar('estudo', { nome: 'A', cpf: '0' }), { vai: ['nome'], fora: ['cpf'] });
});

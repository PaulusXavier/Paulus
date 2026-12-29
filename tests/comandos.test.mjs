import test from 'node:test';
import assert from 'node:assert';
import { cmdListar, cmdMontar } from '../client/comandos.mjs';

function el() {
  const e = { children: [], on: {}, value: '', focus() {}, appendChild(x) { e.children.push(x); }, addEventListener(n, f) { e.on[n] = f; }, removeEventListener(n) { delete e.on[n]; } };
  Object.defineProperty(e, 'textContent', { set() { e.children = []; }, get() { return ''; } });
  e.ownerDocument = { createElement: el };
  return e;
}

test('cada app tem os seus comandos e o "/" filtra', () => {
  assert.equal(cmdListar('anona', '/vig')[0].comando, '/vigencia');
  assert.equal(cmdListar('verbus', '/ofí')[0].pedido, 'abrir novo ofício');
  assert.equal(cmdListar('anona', 'texto comum').length, 0);
  assert.equal(cmdListar('outro').length, 0);
});

test('botão envia; comando que pede texto só preenche a caixa', () => {
  const caixa = el(), botoes = el(), enviados = [];
  cmdMontar({ app: 'umbrella', caixa, botoes, menu: el(), enviar: (t) => enviados.push(t) });
  botoes.children[0].on.click();
  assert.match(caixa.value, /objetivo do PAF.*: $/);
  assert.equal(enviados.length, 0);
  botoes.children[1].on.click();
  assert.equal(enviados.length, 1);
});

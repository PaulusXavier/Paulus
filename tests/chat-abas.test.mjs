import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const win = {};
const ctx = { window: win, localStorage: { getItem: () => null, setItem() {} }, console };
for (const f of ['apartamento.js', 'chat-abas.js', 'despesas.js']) vm.runInNewContext(readFileSync(new URL('../console/' + f, import.meta.url), 'utf8'), ctx);
const ver = (q) => win.PaulusChatAbas.interpretar(q, win.PaulusApto.dados());

test('responde sobre o apartamento', () => {
  for (const q of ['qual a próxima parcela do apartamento?', 'quanto falta pagar do apartamento?', 'quando entregam as chaves?', 'qual o piso do apartamento?', 'quais abas tem no apartamento?', 'checklist da vistoria', 'telefone da construtora', 'quanto preciso guardar para o saldo das chaves?']) assert.ok(ver(q)?.texto, q);
});
test('não toma assunto que não é do apartamento', () => {
  for (const q of ['quanto falta pagar este mês?', 'paguei o apartamento', 'o que é INCC?', 'bom dia']) assert.equal(ver(q), null, q);
});
test('pergunta nunca registra pagamento', () => {
  const D = win.PaulusDespesas, e = D.semear(D.normalizar(null)), h = new Date(2026, 11, 25);
  for (const q of ['quanto paguei de água?', 'já paguei a energia?']) assert.equal(D.interpretarChat(e, q, h).acao, null, q);
  assert.equal(D.interpretarChat(e, 'paguei a água 92,40', h).acao.tipo, 'pagar');
});

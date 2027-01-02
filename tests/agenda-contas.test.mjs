// Despesas e parcela do apartamento aparecem no calendário da agenda, sem virar anotação.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const win = { PaulusAgendaDatas: { anos: {}, nomes: {} } };
const sandbox = { window: win, localStorage: { getItem() { return null; } }, crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa, atob, setInterval() {}, setTimeout() {}, console };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(new URL('../console/despesas.js', import.meta.url), 'utf8'), sandbox);
sandbox.document = {};
vm.runInContext(fs.readFileSync(new URL('../console/agenda.js', import.meta.url), 'utf8'), sandbox);
win.PaulusApto = { parcelas: () => ({ n: 24, valor: 900, dia: 10, inicio: '2027-01', pag: {} }), definirPagamento() {} };
const T = win.PaulusAgenda._teste;

test('agenda: contas fixas e parcela do apartamento no dia do vencimento', () => {
  assert.equal(T.contasDoDia('2027-01-14').map((c) => c.nome).join(), 'Água e esgoto');
  const apto = T.contasDoDia('2027-01-10').filter((c) => c.apto);
  assert.equal(apto.length, 1);
  assert.equal(apto[0].valor, 900);
  assert.match(T.caixaContas(apto), /Parcela do apartamento 1\/24/);
  assert.match(T.caixaContas(apto), /R\$ 900,00/);
  T.setView({ dots: false });
  assert.match(T.cellHtml(new Date(2027, 0, 10, 12), 0, '2027-01-01', '2027-01-01', false), /Apartamento 1\/24/);
  assert.deepEqual(Object.keys(T.days()), [], 'nada é gravado nas anotações');
});

test('agenda: sem a aba Despesas o calendário segue igual', () => {
  const guardado = win.PaulusDespesas; win.PaulusDespesas = null;
  assert.equal(T.contasDoDia('2029-01-14').length, 0);
  assert.equal(T.caixaContas([]), '');
  win.PaulusDespesas = guardado;
});

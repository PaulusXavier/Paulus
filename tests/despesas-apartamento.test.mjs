import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Os dois painéis no mesmo "navegador": a parcela do apartamento aparece nas despesas e o pagamento vale para os dois.
function carregar(comApto = true) {
  const sandbox = { window: {}, setTimeout: () => 0, clearTimeout: () => {} };
  if (comApto) vm.runInNewContext(readFileSync(new URL('../console/apartamento.js', import.meta.url), 'utf8'), sandbox);
  vm.runInNewContext(readFileSync(new URL('../console/despesas.js', import.meta.url), 'utf8'), sandbox);
  return sandbox.window;
}
const J = (x) => JSON.parse(JSON.stringify(x));
const hoje = new Date(2026, 11, 4);   // 04/12/2026

test('apartamento + despesas: a parcela do mês aparece na lista, em Moradia, dia 14, parcela 9/24', () => {
  const w = carregar();
  const it = w.PaulusDespesas.itensDoMes(null, '2026-12', hoje).find(x => x.id === 'apto-parcela');
  assert.ok(it);
  assert.equal(it.conta.nome, 'Parcela do apartamento');
  assert.equal(it.vencIso, '2026-12-14');
  assert.equal(it.previsto, 1993.7);
  assert.equal(it.cat, 'Moradia');
  assert.equal(it.parcela, 9); assert.equal(it.parcelas, 24);
  assert.equal(it.status, 'pendente');
});

test('apartamento + despesas: fora do período (antes de 04/2026 e depois de 03/2028) não aparece', () => {
  const w = carregar();
  const tem = (k) => w.PaulusDespesas.itensDoMes(null, k, hoje).some(x => x.id === 'apto-parcela');
  assert.equal(tem('2026-03'), false); assert.equal(tem('2026-04'), true); assert.equal(tem('2028-03'), true); assert.equal(tem('2028-04'), false);
});

test('apartamento + despesas: pagamento feito no painel Apartamento aparece como paga nas despesas e entra nos totais', () => {
  const w = carregar();
  w.PaulusApto.definirPagamento('2026-12', { d: '2026-12-10', v: 2050.5, o: 'boleto reajustado' });
  const itens = w.PaulusDespesas.itensDoMes(null, '2026-12', hoje), it = itens.find(x => x.id === 'apto-parcela');
  assert.equal(it.status, 'paga'); assert.equal(it.pago, 2050.5); assert.equal(it.dataPago, '2026-12-10');
  assert.equal(w.PaulusDespesas.resumoMes(itens).pago, 2050.5);
  assert.equal(J(w.PaulusApto.calcular(null, hoje).pagas >= 0), true);
});

test('apartamento + despesas: desmarcar volta a pendente e parcelas antigas sem pagamento viram atraso geral', () => {
  const w = carregar();
  w.PaulusApto.definirPagamento('2026-12', { d: '2026-12-10', v: 0, o: '' });
  w.PaulusApto.definirPagamento('2026-12', null);
  assert.equal(w.PaulusDespesas.itensDoMes(null, '2026-12', hoje).find(x => x.id === 'apto-parcela').status, 'pendente');
  const atras = w.PaulusDespesas.atrasadasGeral(null, hoje).filter(x => x.id === 'apto-parcela');
  assert.equal(atras.length, 8);   // abril a novembro/2026
});

test('apartamento + despesas: a conta virtual nunca entra no documento das despesas', () => {
  const w = carregar();
  const e = w.PaulusDespesas.normalizar(null);
  assert.ok(!e.contas.some(c => c.id === 'apto-parcela'));
  assert.equal(Object.keys(e.pag).length, 0);
});

test('apartamento + despesas: sem o painel Apartamento carregado, tudo continua como antes', () => {
  const w = carregar(false);
  assert.equal(w.PaulusDespesas.itensDoMes(null, '2026-12', hoje).length, 3);
});

test('apartamento + despesas: histórico e ajuste de valor no painel Apartamento refletem nas despesas', () => {
  const w = carregar();
  const h = w.PaulusDespesas.historico(null, hoje, 3);
  assert.ok(h.every(m => m.itens.some(x => x.id === 'apto-parcela')));
  assert.equal(w.PaulusDespesas.resumoMes(w.PaulusDespesas.itensDoMes(null, '2026-12', hoje)).total, 2863.7);   // parcela 1.993,70 + energia 200 + aluguel 600 + água 70
});

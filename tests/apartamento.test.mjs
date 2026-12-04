import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const sandbox = { window: {} };
vm.runInNewContext(readFileSync(new URL('../console/apartamento.js', import.meta.url), 'utf8'), sandbox);
const A = sandbox.window.PaulusApto;
const calc = (estado, hoje) => JSON.parse(JSON.stringify(A.calcular(estado, hoje), (k, v) => (k === 'estado' ? undefined : v)));

test('apartamento: 24 parcelas de abril/2026 a março/2028, dia 14', () => {
  const r = A.calcular(null, new Date(2026, 11, 3));
  assert.equal(r.lista.length, 24);
  assert.equal(r.lista[0].vencIso, '2026-04-14');
  assert.equal(r.lista[23].vencIso, '2028-03-14');
  assert.equal(r.totalPrevisto, 47848.8);               // 24 × 1.993,70
  assert.equal(A.contrato.entrada + r.totalPrevisto, A.contrato.auto);   // entrada + parcelas = 35% (R$ 147.848,80)
});

test('apartamento: situação conforme a data e os pagamentos', () => {
  const pag = { '2026-04': { d: '2026-04-14', v: 1993.7, o: '' }, '2026-05': { d: '2026-05-14', v: 2010.1, o: '' } };
  const r = A.calcular({ pag }, new Date(2026, 5, 20));   // 20/06/2026
  assert.equal(r.pagas, 2);
  assert.equal(r.atrasadas, 1);                           // junho venceu dia 14 e não foi paga
  assert.equal(r.proxima.chave, '2026-06');
  assert.equal(r.lista[2].status, 'atrasada');
  assert.equal(r.lista[3].status, 'pendente');
  assert.equal(r.totalPago, 4003.8);
  assert.equal(r.diferencaCorrecao, 16.4);
  assert.equal(r.aPagarNominal, 22 * 1993.7);
  assert.ok(r.encargosEstimados > 39.87);                 // 2% de 1.993,70 já são 39,87
  assert.equal(A.calcular({ pag }, new Date(2026, 5, 14)).lista[2].status, 'hoje');
});

test('apartamento: ajustes inválidos voltam ao padrão e a tolerância da obra fecha em 27/10/2028', () => {
  const e = A.normalizar({ n: 0, valor: -5, dia: 40, inicio: 'xx', pag: { '2026-04': { d: 'lixo', v: 'abc' }, ruim: {} } });
  assert.deepEqual([e.n, e.valor, e.dia, e.inicio], [24, 1993.7, 14, '2026-04']);
  assert.equal(e.pag['2026-04'].d, '');
  assert.equal(e.pag.ruim, undefined);
  const r = A.calcular(null, new Date(2026, 11, 3));
  assert.equal(`${r.limiteTolerancia.getFullYear()}-${r.limiteTolerancia.getMonth() + 1}-${r.limiteTolerancia.getDate()}`, '2028-10-27');
  assert.equal(A.calcular({ n: 25 }, new Date(2026, 11, 3)).ultima.vencIso, '2028-04-14');
});

test('apartamento: memorial tem os blocos e a unidade Tipo 01 de 64,25 m²', () => {
  const m = A.memorial;
  assert.deepEqual(Object.keys(m), ['geral', 'unidade', 'esquadrias', 'instalacoes', 'comum', 'construtora']);
  assert.match(m.unidade[0][1], /64,25 m²/);
  assert.match(m.geral[2][1], /11\.728,63/);
});

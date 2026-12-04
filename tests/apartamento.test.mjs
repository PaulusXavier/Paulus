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

const dh = (a, m, d, h = 0, mi = 0) => new Date(a, m - 1, d, h, mi);
const lim = (x) => JSON.parse(JSON.stringify(x, (k, v) => (k === 'x' ? { chave: v.chave, num: v.num } : v)));

test('apartamento: avisos de vencimento (3 dias, 1 dia, no dia, atraso) sem repetir', () => {
  const base = { av: { on: true, dias: [3, 1, 0], hora: '09:00' }, pag: {}, avisados: {} };
  assert.equal(A.avisosDevidos({ ...base, av: { on: false } }, dh(2026, 6, 14, 10)).length, 0);   // desligado
  const antes = A.avisosDevidos(base, dh(2026, 6, 11, 8, 59)).filter((a) => a.x.chave === '2026-06');
  assert.equal(antes.length, 0);                                                                    // ainda não deu a hora do aviso de 3 dias
  const a3 = A.avisosDevidos(base, dh(2026, 6, 11, 9, 0)).filter((a) => a.x.chave === '2026-06');
  assert.equal(a3.length, 1);
  assert.equal(a3[0].tipo, 'aviso');
  assert.deepEqual([...a3[0].chaves], ['2026-06|3']);
  assert.match(A.textoAviso(a3[0]), /3ª parcela .* em 3 dias · vencimento 14\/06\/2026/);
  // já avisado não repete
  const ja = { ...base, avisados: { '2026-06|3': 1 } };
  assert.equal(A.avisosDevidos(ja, dh(2026, 6, 11, 15)).filter((a) => a.x.chave === '2026-06').length, 0);
  // app ficou fechado: no dia 14 manda só um aviso (o do dia) e dá os anteriores como feitos
  const dia = A.avisosDevidos(base, dh(2026, 6, 14, 9, 30)).filter((a) => a.x.chave === '2026-06');
  assert.equal(dia.length, 1);
  assert.deepEqual([...dia[0].chaves], ['2026-06|3', '2026-06|1', '2026-06|0']);
  assert.match(A.textoAviso(dia[0]), /vence hoje/);
});

test('apartamento: atraso avisa uma vez por dia; paga não avisa; parcelas antigas não geram enxurrada', () => {
  const pag = { '2026-04': { d: '2026-04-14', v: 1993.7, o: '' }, '2026-05': { d: '2026-05-14', v: 1993.7, o: '' } };
  const base = { av: { on: true, dias: [1, 0], hora: '09:00' }, pag, avisados: {} };
  const r = A.avisosDevidos(base, dh(2026, 6, 16, 10)).filter((a) => a.x.chave === '2026-06');
  assert.equal(r[0].tipo, 'atraso');
  assert.match(A.textoAviso(r[0]), /atrasada há 2 dias/);
  assert.ok(r[0].chaves.includes('2026-06|a|2026-06-16'));
  const feito = { ...base, avisados: Object.fromEntries(r[0].chaves.map((k) => [k, 1])) };
  assert.equal(A.avisosDevidos(feito, dh(2026, 6, 16, 18)).filter((a) => a.x.chave === '2026-06').length, 0);
  assert.equal(A.avisosDevidos(feito, dh(2026, 6, 17, 9)).filter((a) => a.x.chave === '2026-06').length, 1);   // outro dia, avisa de novo
  const antes9 = A.avisosDevidos(base, dh(2026, 6, 16, 8)).filter((a) => a.x.chave === '2026-06');
  assert.ok(antes9.every((a) => a.tipo === 'silencio'));
  assert.equal(A.avisosDevidos(base, dh(2026, 6, 16, 10)).some((a) => a.x.chave === '2026-04'), false);    // parcela paga
});

test('apartamento: anotações são normalizadas e unidas por id (a mais recente vence; apagar vale)', () => {
  const a = [{ id: 'nAAAA', t: 'primeira', c: 1, m: 1 }, { id: 'nBBBB', t: 'do celular', c: 2, m: 5 }];
  const b = [{ id: 'nBBBB', t: 'do computador', c: 2, m: 9 }, { id: 'nCCCC', t: 'nova', c: 3, m: 3 }, { id: 'nAAAA', t: '', c: 1, m: 7, del: true }, { id: 'x', t: 'id curto' }];
  const u = A.mesclarNotas(a, b);
  assert.deepEqual([...u.map((n) => n.id)], ['nAAAA', 'nBBBB', 'nCCCC']);
  assert.equal(u[0].del, true);
  assert.equal(u[1].t, 'do computador');
  const e = A.normalizar({ notas: [{ id: 'nDDDD', t: 'a'.repeat(5000), c: 1, x: '2026-06' }], av: { on: 1, dias: [3, 3, 99, -1, 1], hora: '25:00' } });
  assert.equal(e.notas[0].t.length, 2000);
  assert.deepEqual(JSON.parse(JSON.stringify(e.av)), { on: true, dias: [3, 1], hora: '09:00' });
});

test('apartamento: números de pago, falta, reajuste e pontualidade', () => {
  const pag = { '2026-04': { d: '2026-04-12', v: 1993.7, o: '' }, '2026-05': { d: '2026-05-16', v: 2093.7, o: '' }, '2026-06': { d: '2026-06-14', v: 2000, o: '' } };
  const t = A.estatisticas({ pag }, dh(2026, 7, 1));
  assert.equal(t.pagoNominal, Math.round((100000 + 3 * 1993.7) * 100) / 100);
  assert.equal(t.faltaParcelas, Math.round(21 * 1993.7 * 100) / 100);
  assert.equal(Math.round(t.faltaTotal * 100) / 100, Math.round((422425.35 - t.pagoNominal) * 100) / 100);
  assert.equal(t.faltaTotal, Math.round((274576.55 + 21 * 1993.7) * 100) / 100);   // saldo das chaves + parcelas que faltam
  assert.equal(t.reajusteAcumulado, 106.3);
  assert.equal(t.maior, 2093.7); assert.equal(t.menor, 1993.7);
  assert.deepEqual([t.comData, t.emDia, t.comAtraso], [3, 2, 1]);
  assert.equal(t.mediaDias, 0);   // abr 12 (−2), mai 16 (+2), jun 14 (0)
  assert.equal(t.porAno['2026'].pagas, 3);
  assert.equal(t.porAno['2028'].aPagar, Math.round(3 * 1993.7 * 100) / 100);
  assert.ok(t.estimativaRestante > t.faltaParcelas);
  assert.equal(A.estatisticas(null, dh(2026, 7, 1)).estimativaRestante, null);
});

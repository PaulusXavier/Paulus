import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const sandbox = { window: {} };
vm.runInNewContext(readFileSync(new URL('../console/despesas.js', import.meta.url), 'utf8'), sandbox);
const D = sandbox.window.PaulusDespesas;
// Arrays criados dentro do vm têm outro protótipo: passa por JSON para o deepEqual comparar só o conteúdo.
const J = (x) => JSON.parse(JSON.stringify(x));

test('despesas: padrão tem água dia 1, internet dia 2, energia dia 3 e aluguel dia 5', () => {
  const e = D.normalizar(null);
  assert.deepEqual(J(e.contas.map(c => [c.nome, c.dia])), [['Água e esgoto', 1], ['Internet', 2], ['Energia', 3], ['Aluguel', 5]]);
  assert.equal(e.contas[2].link, 'https://agenciavirtual.ambarenergia-rr.com.br/');
  assert.equal(D.ambar, e.contas[2].link);
  assert.ok(e.contas.every(c => c.desde === '2026-12' && c.ate === ''));
});

test('despesas: vencem todo mês, em ordem de dia, e só a partir de "desde"', () => {
  const hoje = new Date(2026, 11, 4);   // 04/12/2026
  const dez = D.itensDoMes(null, '2026-12', hoje);
  assert.deepEqual(J(dez.map(x => x.vencIso)), ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05']);
  assert.deepEqual(J(dez.map(x => x.status)), ['atrasada', 'atrasada', 'atrasada', 'pendente']);
  assert.equal(D.itensDoMes(null, '2027-01', hoje)[0].vencIso, '2027-01-01');
  assert.equal(D.itensDoMes(null, '2027-02', hoje)[3].vencIso, '2027-02-05');
  assert.equal(D.itensDoMes(null, '2026-11', hoje).length, 0);   // antes de dezembro/2026 nada vale
});

test('despesas: situação conforme o dia (hoje, a vencer) e pagamentos', () => {
  const pag = { '2026-12': { agua: { d: '2026-12-01', v: 89.9, o: '' }, internet: { d: '2026-12-02', v: 0, o: '' } } };
  const it = D.itensDoMes({ pag }, '2026-12', new Date(2026, 11, 3));
  assert.deepEqual(J(it.map(x => x.status)), ['paga', 'paga', 'hoje', 'pendente']);
  const r = D.resumoMes(it);
  assert.equal(r.pagas, 2); assert.equal(r.abertas, 2); assert.equal(r.atrasadas, 0);
  assert.equal(r.pago, 89.9);
  assert.equal(r.proxima.id, 'energia');
  assert.equal(r.pct, 50);
  assert.equal(r.semValor, 2);
});

test('despesas: valor padrão entra em "a pagar" e a paga sem valor assume o padrão', () => {
  const contas = [{ id: 'a', nome: 'Aluguel', dia: 5, valor: 1500, desde: '2026-12' }, { id: 'b', nome: 'Luz', dia: 3, valor: 0, desde: '2026-12' }];
  const r1 = D.resumoMes(D.itensDoMes({ contas }, '2026-12', new Date(2026, 11, 4)));
  assert.equal(r1.aPagar, 1500); assert.equal(r1.semValor, 1);
  const pag = { '2026-12': { a: { d: '2026-12-05', v: 0, o: '' } } };
  const r2 = D.resumoMes(D.itensDoMes({ contas, pag }, '2026-12', new Date(2026, 11, 6)));
  assert.equal(r2.pago, 1500);
});

test('despesas: atrasadas de todos os meses e histórico de 12 meses', () => {
  const hoje = new Date(2027, 1, 10);   // 10/02/2027
  const atr = D.atrasadasGeral(null, hoje);
  assert.equal(atr.length, 4 + 4 + 4);   // dez, jan e fev: 4 cada
  assert.equal(atr[0].chave, '2026-12');
  const pag = {}; ['2026-12', '2027-01', '2027-02'].forEach(k => { pag[k] = { agua: { d: k + '-01', v: 100, o: '' }, internet: { d: k + '-02', v: 120, o: '' }, energia: { d: k + '-03', v: 300, o: '' }, aluguel: { d: k + '-05', v: 1500, o: '' } }; });
  assert.equal(D.atrasadasGeral({ pag }, hoje).length, 0);
  const hist = D.historico({ pag }, hoje, 12);
  assert.equal(hist.length, 12);
  assert.equal(hist[11].chave, '2027-02');
  assert.equal(hist[11].pago, 2020);
  assert.equal(hist[0].pago, 0);   // fev/2026: ainda sem despesas
  assert.equal(hist[10].porConta.energia, 300);
});

test('despesas: dados inválidos voltam ao padrão e nada perigoso entra', () => {
  const e = D.normalizar({ contas: [{ id: 'x', nome: ' Condomínio ', dia: 40, valor: -3, link: 'http://inseguro.com', desde: 'lixo', ate: '2020-01', icone: '' }, { nome: '' }, null, { id: 'x', nome: 'Repetida', dia: 9 }],
    pag: { '2026-12': { x: { d: 'lixo', v: 'abc', o: 'ok' }, 'id inválido': {} }, ruim: { x: {} } } });
  assert.equal(e.contas.length, 2);
  assert.deepEqual(J([e.contas[0].nome, e.contas[0].dia, e.contas[0].valor, e.contas[0].link, e.contas[0].desde, e.contas[0].ate, e.contas[0].icone]), ['Condomínio', 1, 0, '', '2026-12', '', '💳']);
  assert.notEqual(e.contas[0].id, e.contas[1].id);   // id repetido ganha outro
  assert.equal(e.pag['2026-12'].x.d, ''); assert.equal(e.pag['2026-12'].x.v, 0);
  assert.equal(e.pag.ruim, undefined);
  assert.equal(D.normalizar({ contas: [] }).contas.length, 0);   // lista vazia é escolha do usuário: não volta o padrão
});

test('despesas: calendário .ics repete todo mês, com alarme, e termina no "até"', () => {
  const bruto = D.montarIcs(D.normalizar({ contas: [{ id: 'a', nome: 'Aluguel', dia: 5, valor: 1500, desde: '2026-12', ate: '2027-11' }, { id: 'e', nome: 'Energia', dia: 3, link: D.ambar, desde: '2026-12' }] }), new Date(Date.UTC(2026, 11, 4, 12, 0, 0)));
  const ics = bruto.replace(/\r\n /g, '');   // desdobra as linhas longas (RFC 5545)
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/); assert.match(ics, /END:VCALENDAR\r\n$/);
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.match(ics, /DTSTART;VALUE=DATE:20261205/); assert.match(ics, /RRULE:FREQ=MONTHLY;BYMONTHDAY=5;UNTIL=20271105/);
  assert.match(ics, /RRULE:FREQ=MONTHLY;BYMONTHDAY=3\r\n/);
  assert.match(ics, /agenciavirtual\.ambarenergia-rr\.com\.br/);
  assert.equal((ics.match(/BEGIN:VALARM/g) || []).length, 4);
  assert.ok(bruto.split('\r\n').every(l => l.length <= 75));
});

test('despesas: planilha .csv com ; e vírgula decimal', () => {
  const pag = { '2026-12': { agua: { d: '2026-12-01', v: 89.9, o: 'PIX; 2ª via' } } };
  const csv = D.montarCsv(D.normalizar({ pag }), new Date(2026, 11, 4)).split('\r\n');
  assert.equal(csv[0], 'Mês;Despesa;Vencimento;Situação;Valor previsto;Valor pago;Pago em;Observação');
  assert.equal(csv[1], 'dezembro de 2026;Água e esgoto;01/12/2026;Paga;;89,90;01/12/2026;"PIX; 2ª via"');
  assert.equal(csv.length, 6);   // cabeçalho + 4 despesas + linha vazia final
});

test('despesas: botão, script, cache offline, build e atalho no chat estão ligados', () => {
  const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  assert.match(ler('console/index.html'), /<button id="dp" class="hb"/);
  assert.match(ler('console/index.html'), /<script src="despesas\.js"><\/script>/);
  assert.match(ler('sw.js'), /BASE = \[[^\]]*'despesas\.js'/);
  assert.equal((ler('scripts/build.mjs').match(/'despesas\.js'/g) || []).length, 2);
  const c = ler('console/console.js');
  assert.match(c, /ids: \['ap2', 'dp', 'sx', 'cq'\]/); assert.match(c, /dp: 'Minhas despesas'/);
  assert.match(c, /id: 'painel-despesas'/);
});

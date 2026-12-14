import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const sandbox = { window: {}, setTimeout: () => 0, clearTimeout: () => {} };
vm.runInNewContext(readFileSync(new URL('../console/despesas.js', import.meta.url), 'utf8'), sandbox);
const D = sandbox.window.PaulusDespesas;
const J = (x) => JSON.parse(JSON.stringify(x));
const HOJE = new Date(2026, 11, 4, 6, 0);   // 04/12/2026, 06:00
// Conjunto como era até 13/12/2026 (água dia 1, internet dia 2, energia dia 3, aluguel dia 5, TIM dia 1 R$ 83, academia dia 30):
// os testes de chat validam a lógica das respostas, não os valores do padrão novo (que têm teste próprio em despesas.test.mjs).
const ANTIGAS = () => D.normalizar({ semeados: ['tim', 'academia', 'ajuste-fixas-2026-12'], contas: [
  { id: 'agua', nome: 'Água e esgoto', dia: 1, valor: 0, desde: '2026-12', cat: 'Contas da casa' },
  { id: 'internet', nome: 'Internet', dia: 2, valor: 0, desde: '2026-12', cat: 'Contas da casa' },
  { id: 'energia', nome: 'Energia', dia: 3, valor: 0, desde: '2026-12', cat: 'Contas da casa' },
  { id: 'aluguel', nome: 'Aluguel', dia: 5, valor: 0, desde: '2026-12', cat: 'Moradia' },
  { id: 'tim', nome: 'Telefone TIM', dia: 1, valor: 83, desde: '2026-12', cat: 'Contas da casa' },
  { id: 'academia', nome: 'Academia', dia: 30, valor: 150, desde: '2026-12', cat: 'Saúde' }] });
const novo = () => { D._teste.definir(D.semear(ANTIGAS())); };
const dizer = (t, h) => D.chat(t, h || HOJE);

test('chat: quanto falta pagar lista o mês com atrasos e valores', () => {
  novo();
  const r = dizer('quanto falta pagar este mês?');
  assert.match(r, /^6 contas faltam/);
  assert.match(r, /Água e esgoto · 01\/12\/2026 · valor a informar · atrasada há 3 dias/);
  assert.match(r, /Academia · 30\/12\/2026 · R\$ 150,00/);
});

test('chat: atrasadas, semana e próxima conta', () => {
  novo();
  assert.match(dizer('contas em atraso'), /^4 contas em atraso/);
  const sem = dizer('o que vence esta semana?');
  assert.match(sem, /Vencem nos próximos 7 dias/); assert.match(sem, /Aluguel/);
  const prox = dizer('qual a próxima conta?');
  assert.match(prox, /4 contas já estão em atraso/); assert.match(prox, /A próxima: Aluguel/);
});

test('chat: pagamento registrado PERSISTE nas respostas seguintes', () => {
  novo();
  const r = dizer('paguei a água 92,40');
  assert.match(r, /Registrei: Água e esgoto de dezembro de 2026, R\$ 92,40, pago em 04\/12\/2026/);
  assert.match(r, /Ainda faltam 5 contas \(R\$ 233,00, 3 sem valor informado\)\./);
  assert.match(r, /desfazer pagamento da água e esgoto/);
  assert.equal(D.estado().pag['2026-12'].agua.v, 92.4);
  assert.match(dizer('quanto gastei este mês'), /R\$ 92,40 pagos/);
  assert.match(dizer('quanto falta pagar'), /^5 contas faltam/);
  assert.match(dizer('quanto gastei de água'), /R\$ 92,40 pagos em dezembro de 2026/);
});

test('chat: "ontem", "dia N" e data; luz = energia; valor com milhar', () => {
  novo();
  assert.match(dizer('paguei a luz 310 ontem'), /Energia de dezembro de 2026, R\$ 310,00, pago em 03\/12\/2026/);
  assert.match(dizer('paguei a internet 1.250,50 dia 2'), /Internet de dezembro de 2026, R\$ 1\.250,50, pago em 02\/12\/2026/);
  assert.match(dizer('paguei o aluguel 900 em 01/12'), /R\$ 900,00, pago em 01\/12\/2026/);
  assert.match(dizer('paguei a água 50 dia 20'), /Não entendi a data/);   // futuro
  assert.equal(D._teste.numeroDe('paguei a luz dia 3 de 310,50'), 310.5);
  assert.equal(D._teste.numeroDe('paguei 92.40 em 03/12'), 92.4);
});

test('chat: sem valor padrão pede o valor; com valor padrão usa o padrão; já paga avisa', () => {
  novo();
  assert.match(dizer('paguei o aluguel'), /não tem valor padrão. Diga o valor: "paguei aluguel 92,40"/);
  assert.equal(D.estado().pag['2026-12'], undefined);
  assert.match(dizer('paguei a tim'), /R\$ 83,00/);
  assert.match(dizer('paguei a tim'), /já está paga em dezembro de 2026/);
  assert.equal(D.estado().pag['2027-01'], undefined);
});

test('chat: sugere o último valor pago quando falta o valor', () => {
  D._teste.definir({ contas: [{ id: 'agua', nome: 'Água', dia: 1, desde: '2026-01' }], pag: { '2026-11': { agua: { d: '2026-11-02', v: 88 } } } });
  assert.match(dizer('paguei a agua'), /"paguei água 88,00".*último pago foi R\$ 88,00 \(nov\/26\)/);
});

test('chat: alerta de valor muito acima da média', () => {
  D._teste.definir({ contas: [{ id: 'agua', nome: 'Água', dia: 1, desde: '2026-01' }], pag: { '2026-09': { agua: { d: '2026-09-01', v: 80 } }, '2026-10': { agua: { d: '2026-10-01', v: 80 } }, '2026-11': { agua: { d: '2026-11-01', v: 80 } } } });
  assert.match(dizer('paguei a agua 160'), /100% acima da média/);
});

test('chat: desfazer pagamento', () => {
  novo();
  dizer('paguei a água 92,40');
  assert.match(dizer('desfazer pagamento da água'), /Desfiz o pagamento de Água e esgoto de dezembro de 2026 \(R\$ 92,40\)/);
  assert.equal(D.estado().pag['2026-12'], undefined);
  assert.match(dizer('desfazer pagamento da água'), /não tem pagamento registrado/);
});

test('chat: renda, sobra e meta (inclusive sem renda cadastrada)', () => {
  novo();
  assert.match(dizer('quanto sobra da renda'), /cadastre sua renda/);
  D._teste.definir(Object.assign(J(D.estado()), { renda: 1000, meta: 300 }));
  const r = dizer('quanto sobra da renda');
  assert.match(r, /Renda de dezembro de 2026: R\$ 1\.000,00/);
  assert.match(r, /Sobram R\$ 767,00/);
  assert.match(r, /Meta de guardar R\$ 300,00: dá para cumprir e ainda sobram R\$ 467,00/);
  assert.equal(D.normalizar({ meta: -5 }).meta, 0);
  assert.equal(D.normalizar({ meta: 250.555 }).meta, 250.56);
});

test('chat: não rouba frases que não são sobre despesas', () => {
  novo();
  for (const t of ['qual a capital da França', 'o que vence esta semana na agenda?', 'quais compromissos atrasados eu tenho', 'paguei a conta do carro', 'me lembre de pagar a luz amanhã às 9h?x', 'resuma este texto']) {
    const r = D.interpretarChat(D.estado(), t, HOJE);
    if (t.startsWith('me lembre')) continue;   // lembretes são tratados antes, em console.js
    assert.equal(r, null, t);
  }
});

test('análise: contas que subiram (último contra a média dos anteriores)', () => {
  const e = { contas: [{ id: 'agua', nome: 'Água', dia: 1, desde: '2026-01' }, { id: 'net', nome: 'Net', dia: 2, desde: '2026-01' }], pag: {
    '2026-08': { agua: { d: '2026-08-01', v: 80 }, net: { d: '2026-08-02', v: 100 } }, '2026-09': { agua: { d: '2026-09-01', v: 82 }, net: { d: '2026-09-02', v: 100 } },
    '2026-10': { agua: { d: '2026-10-01', v: 78 }, net: { d: '2026-10-02', v: 100 } }, '2026-11': { agua: { d: '2026-11-01', v: 120 }, net: { d: '2026-11-02', v: 101 } } } };
  const s = J(D.contasQueSubiram(e, HOJE));
  assert.equal(s.length, 1);
  assert.deepEqual(s[0], { id: 'agua', nome: 'Água', mes: '2026-11', ultimo: 120, media: 80, pct: 50, extra: 40 });
  D._teste.definir(e);
  assert.match(dizer('quais contas subiram?'), /Água · nov\/26 · R\$ 120,00 contra R\$ 80,00 \(▲ 50%, \+R\$ 40,00\)/);
  assert.match(dizer('a conta de água subiu?'), /Água · nov\/26/);
  assert.match(dizer('a net subiu?'), /não subiu de forma relevante/);
});

test('análise: ano contra ano usa só meses fechados dos dois anos', () => {
  const e = { contas: [{ id: 'agua', nome: 'Água', dia: 1, desde: '2025-01' }], pag: {
    '2025-01': { agua: { d: '2025-01-01', v: 100 } }, '2025-02': { agua: { d: '2025-02-01', v: 100 } }, '2025-03': { agua: { d: '2025-03-01', v: 100 } },
    '2026-01': { agua: { d: '2026-01-01', v: 120 } }, '2026-02': { agua: { d: '2026-02-01', v: 90 } } } };
  const r = J(D.anoAAno(e, HOJE));
  assert.deepEqual(r.meses.map(m => [m.mes, m.atual, m.anterior, m.pct]), [[1, 120, 100, 20], [2, 90, 100, -10]]);
  assert.equal(r.totalAtual, 210); assert.equal(r.totalAnterior, 200); assert.equal(r.pct, 5);
  D._teste.definir(e);
  assert.match(dizer('quanto gastei comparado ao ano passado?'), /210,00 contra R\$ 200,00 \(▲ 5%\)/);
});

test('push: vence amanhã, vence hoje e atrasadas, só o que não foi pago, sem valores', () => {
  novo();
  const a = J(D.avisosPush(D.estado(), HOJE, '08:00', 14)), por = Object.fromEntries(a.map(x => [x.id, x]));
  assert.equal(por.dpa20261204.titulo, 'Conta a vencer'); assert.equal(por.dpa20261204.corpo, 'Aluguel vence amanhã');
  assert.equal(por.dpx20261204.titulo, '4 contas em atraso');
  assert.match(por.dpx20261204.corpo, /Água e esgoto \(há 3 dias\)/);
  assert.equal(por.dpv20261205.titulo, 'Conta vence hoje'); assert.equal(por.dpv20261205.corpo, 'Aluguel');
  assert.ok(!/R\$/.test(a.map(x => x.corpo).join(' ')), 'sem valores no texto');
  assert.ok(a.every(x => x.at > HOJE.getTime()) && a.every(x => new Date(x.at).getHours() === 8));
  assert.ok(a.every(x => x.o && !/Aluguel|Água/.test(x.o)), 'texto genérico para quem esconde o conteúdo');
  // pagar tira o aviso
  dizer('paguei o aluguel 900');
  assert.ok(J(D.avisosPush(D.estado(), HOJE, '08:00', 30)).some(x => x.id === 'dpa20261229'), 'academia (dia 30) avisa em 29/12');
  const b = J(D.avisosPush(D.estado(), HOJE, '08:00', 14)), ids = b.map(x => x.id);
  assert.ok(!ids.includes('dpa20261204') && !ids.includes('dpv20261205'));
  assert.equal(b.find(x => x.id === 'dpx20261204').titulo, '4 contas em atraso');
});

test('push: hora inválida cai em 08:00; aviso 0 desliga o "amanhã"', () => {
  const e = D.semear(ANTIGAS()); e.contas.forEach(c => { c.aviso = 0; });
  const a = J(D.avisosPush(e, HOJE, 'xx', 3));
  assert.ok(!a.some(x => x.id.startsWith('dpa')));
  assert.ok(a.every(x => new Date(x.at).getHours() === 8));
});

test('atenção: atrasos, hoje/amanhã e contas sem valor, do mais urgente ao menos', () => {
  novo();
  const l = J(D.insights(D.estado(), HOJE));
  assert.equal(l[0].nivel, 'erro'); assert.match(l[0].texto, /^4 despesas em atraso \(R\$ 83,00, 3 sem valor informado\): /);
  assert.ok(l.some(x => x.nivel === 'aviso' && /^Vence amanhã: Aluguel\.$/.test(x.texto)));
  assert.ok(l.some(x => /vence nesta semana sem valor informado \(Aluguel\)/.test(x.texto)));
  const peso = { erro: 0, aviso: 1, info: 2, ok: 3 };
  assert.ok(l.every((x, i) => i === 0 || peso[l[i - 1].nivel] <= peso[x.nivel]), 'ordem por urgência');
});

test('atenção: orçamento, renda, meta e reserva', () => {
  novo();
  D._teste.definir(Object.assign(J(D.estado()), { orcamento: 200, renda: 300, meta: 100, reserva: 400 }));
  const t = J(D.insights(D.estado(), HOJE)).map(x => x.nivel + '|' + x.texto).join('\n');
  assert.match(t, /aviso\|O mês passa do orçamento em R\$ 33,00/);
  assert.match(t, /aviso\|78% da renda já está comprometido; sobram R\$ 67,00/);
  assert.match(t, /aviso\|Para guardar R\$ 100,00 faltam R\$ 33,00/);
  assert.match(t, /aviso\|A reserva cobre só 1,4 meses/);   // a média dos 12 meses inclui a anuidade do CRP (R$ 519,21 em jan/2027)
});

test('atenção: aumento, mesmo mês do ano passado e "tudo em ordem"', () => {
  const e = { contas: [{ id: 'agua', nome: 'Água', dia: 1, desde: '2025-12' }], pag: {
    '2025-12': { agua: { d: '2025-12-01', v: 70 } }, '2026-01': { agua: { d: '2026-01-01', v: 70 } }, '2026-02': { agua: { d: '2026-02-01', v: 70 } }, '2026-03': { agua: { d: '2026-03-01', v: 70 } }, '2026-04': { agua: { d: '2026-04-01', v: 70 } }, '2026-05': { agua: { d: '2026-05-01', v: 70 } }, '2026-06': { agua: { d: '2026-06-01', v: 70 } }, '2026-07': { agua: { d: '2026-07-01', v: 70 } }, '2026-08': { agua: { d: '2026-08-01', v: 70 } }, '2026-09': { agua: { d: '2026-09-01', v: 80 } }, '2026-10': { agua: { d: '2026-10-01', v: 80 } }, '2026-11': { agua: { d: '2026-11-01', v: 120 } } } };
  const t = J(D.insights(e, new Date(2026, 11, 20, 9))).map(x => x.texto).join('\n');
  assert.match(t, /Água subiu 57%/); assert.match(t, /Em dezembro de 2025, Água custou R\$ 70,00/);
  const quieto = { contas: [{ id: 'a', nome: 'A', dia: 1, valor: 10, desde: '2026-12' }], pag: { '2026-12': { a: { d: '2026-12-01', v: 10 } } } };
  assert.deepEqual(J(D.insights(quieto, HOJE)), [{ nivel: 'ok', texto: 'Tudo em ordem: nenhuma pendência nem alerta em dezembro de 2026.' }]);
});

test('atenção: eventos futuros (reajuste e término) aparecem como informação', () => {
  const e = { contas: [{ id: 'alu', nome: 'Aluguel', dia: 5, valor: 900, desde: '2026-01', reaj: [{ de: '2027-02', v: 1000 }] }, { id: 'car', nome: 'Carro', dia: 10, valor: 500, desde: '2026-01', ate: '2026-12' }],
    pag: { '2026-12': { alu: { d: '2026-12-05', v: 900 }, car: { d: '2026-12-10', v: 500 } } } };
  const t = J(D.insights(e, new Date(2026, 11, 20, 9))).map(x => x.nivel + '|' + x.texto).join('\n');
  assert.match(t, /info\|Carro termina: a partir de janeiro de 2027 você economiza R\$ 500,00 por mês/);
  assert.match(t, /info\|Aluguel reajusta em fevereiro de 2027: R\$ 900,00 → R\$ 1\.000,00/);
});

test('chat: "como estão minhas contas" resume a atenção e não rouba outras frases', () => {
  novo();
  const r = dizer('como estão minhas contas?');
  assert.match(r, /^Despesas de dezembro de 2026:\n• 🔴 4 despesas em atraso/);
  assert.match(dizer('quais alertas das despesas?'), /🔴/);
  assert.equal(D.interpretarChat(D.estado(), 'resumo da reunião de hoje', HOJE), null);
  assert.equal(D.interpretarChat(D.estado(), 'alertas da agenda de hoje', HOJE), null);
});

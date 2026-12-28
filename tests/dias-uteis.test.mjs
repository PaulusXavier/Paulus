import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.self = globalThis;
globalThis.window = globalThis;
await import('../console/agenda-datas.js');
await import('../console/dias-uteis.js');
await import('../console/agenda-busca.js');
await import('../console/busca-global.js');
await import('../console/hoje.js');
const D = globalThis.PaulusDiasUteis, BG = globalThis.PaulusBuscaGlobal, HJ = globalThis.PaulusHoje;
const H = '2026-12-09';

test('somar: pula fim de semana, feriado e ponto facultativo; o dia de início não conta', () => {
  const r = D.somar('2026-12-10', 10);
  assert.equal(r.fim, '2026-12-28');
  assert.deepEqual(r.ignorados.map((x) => x.k), ['2026-12-24', '2026-12-25']);
  assert.equal(r.fins, 6);
  assert.equal(D.somar('2026-12-12', 0).fim, '2026-12-14');
  assert.equal(D.somar('2026-12-10', -3).fim, '2026-12-03');
  assert.equal(D.somar('2026-13-40', 3), null);
  assert.equal(D.somar('2026-12-10', 99999), null);
});

test('contar, ehUtil e feriados', () => {
  assert.equal(D.contar('2026-12-01', '2026-12-31'), 17);
  assert.equal(D.contar('2026-12-31', '2026-12-01'), -17);
  assert.equal(D.ehUtil('2026-12-25'), false);
  assert.equal(D.ehUtil('2026-12-09'), true);
  assert.equal(D.ehUtil('2026-12-07', { facultativo: false }), true);
  assert.equal(D.proximoUtil('2026-12-24'), '2026-12-28');
  assert.ok(D.feriados(2026).some((f) => f.k === '2026-12-25' && f.esfera === 'nacional'));
});

test('2027 segue o Decreto nº 116/E (feriados e pontos facultativos)', () => {
  const f = D.feriados(2027);
  assert.equal(f.length, 30);
  assert.equal(f.filter((x) => x.tipo === 'feriado').length, 18);
  assert.equal(f.find((x) => x.k === '2027-02-09').tipo, 'feriado');
  assert.equal(f.find((x) => x.k === '2027-02-09').esfera, 'Boa Vista');
  assert.equal(D.ehUtil('2027-03-25'), false);
  assert.doesNotMatch(D.interpretar('feriados de boa vista 2027', H).texto, /não está no calendário cadastrado/);
  assert.match(D.interpretar('15 dias úteis a partir de 10 de março de 2027', H).texto, /sexta-feira, 02\/04\/2027/);
});

test('ano fora do calendário usa fixos e Páscoa, e avisa', () => {
  assert.equal(D._teste.pascoa(2028), D._teste.serie('2028-04-16'));
  const r = D.interpretar('feriados de boa vista 2028', H);
  assert.match(r.texto, /Sexta-feira da Paixão/);
  assert.match(r.texto, /não está no calendário cadastrado/);
  const s = D.interpretar('15 dias úteis a partir de 10 de março de 2028', H);
  assert.match(s.texto, /sexta-feira, 31\/03\/2028/);
});

test('interpretar: perguntas em português', () => {
  assert.match(D.interpretar('prazo de 10 dias úteis a partir de 10/12', H).texto, /28\/12\/2026/);
  assert.match(D.interpretar('quantos dias úteis faltam para 31/12', H).texto, /Faltam 13 dias úteis/);
  assert.match(D.interpretar('25/12 é dia útil?', H).texto, /não é dia útil: Natal/);
  assert.match(D.interpretar('dez dias úteis antes de 20/12', H).texto, /03\/12\/2026/);
  assert.match(D.interpretar('5 dias úteis', H).texto, /16\/12\/2026/);
  assert.equal(D.interpretar('ola tudo bem', H), null);
  assert.equal(D.interpretar('', H), null);
});

test('busca global: agrupa por origem, ignora agenda bloqueada e não quebra sem contexto', () => {
  const ctx = {
    hoje: H,
    dias: { '2026-12-15': [{ text: 'Recurso do Silva', cat: 'prazo' }] },
    notas: [{ texto: 'comprar café', lista: 'compras', feito: false }, { texto: 'recurso CRAS', lista: 'tarefas', feito: true }],
    lembretes: [{ texto: 'ligar recurso', quando: Date.UTC(2026, 11, 10, 15) }],
    contas: [{ nome: 'Energia', dia: 10 }],
    doc: { nome: 'oficio.txt', texto: 'Texto longo com o recurso administrativo no meio.' }
  };
  const r = BG.buscar('recurso', ctx);
  assert.deepEqual(r.grupos.map((g) => g.rot).sort(), ['Agenda', 'Anotações e compras', 'Documento em uso (oficio.txt)', 'Lembretes'].sort());
  assert.equal(r.total, 4);
  assert.equal(BG.buscar('natal', ctx).grupos[0].rot, 'Feriados');
  assert.match(BG.buscar('x', { dias: null }).avisos[0], /bloqueada/);
  assert.match(BG.texto(BG.buscar('zzzz', ctx)), /Não achei nada/);
  assert.equal(BG.buscar('', ctx).total, 0);
  assert.equal(BG.interpretar('buscar em tudo recurso').consulta, 'recurso');
  assert.equal(BG.interpretar('o que tenho sobre CRAS?').consulta, 'cras');
  assert.equal(BG.interpretar('bom dia'), null);
});

test('painel Hoje: resumo do dia', () => {
  const agora = Date.UTC(2026, 11, 9, 12);
  const r = HJ.resumir({
    hoje: H, agora,
    dias: {
      [H]: [{ text: 'Reunião', time: '14:00' }, { text: 'Visita', time: '08:00' }, { text: 'Feito', done: true }],
      '2026-12-04': [{ text: 'Prazo velho', cat: 'prazo' }],
      '2026-12-14': [{ text: 'Prazo novo', cat: 'prazo' }],
      '2027-03-01': [{ text: 'Longe', cat: 'prazo' }]
    },
    lembretes: [{ texto: 'amanhã', quando: agora + 3600000 }, { texto: 'longe', quando: agora + 90 * 3600000 }],
    contas: [{ nome: 'Água', falta: 2 }], clima: 'sol', doc: { nome: 'a.txt' }
  });
  assert.equal(r.util.ok, true);
  assert.equal(r.restantes, 13);
  assert.deepEqual(r.agenda.map((a) => a.texto), ['Visita', 'Reunião']);
  assert.deepEqual(r.prazos.map((p) => [p.texto, p.atrasado]), [['Prazo velho', true], ['Prazo novo', false]]);
  assert.equal(r.prazos[1].uteis, 3);
  assert.equal(r.lembretes.length, 1);
  assert.equal(r.doc, 'a.txt');
  assert.equal(HJ.resumir({ hoje: H, dias: null }).agenda, null);
});

test('busca global: fala do dia a dia vira consulta; conversa comum e datas ficam de fora', () => {
  const q = (t) => { const r = BG.interpretar(t); return r ? r.consulta : null; };
  assert.equal(q('tenho algo sobre o João?'), 'o joao');
  assert.equal(q('anotei alguma coisa de recurso'), 'recurso');
  assert.equal(q('onde anotei o CRAS'), 'cras');
  assert.equal(q('procure Silva nas minhas anotações'), 'silva');
  assert.equal(q('o que tenho sobre CRAS'), 'cras');
  for (const t of ['tenho direito ao bolsa família?', 'tenho dúvida sobre o BPC', 'o que marquei para amanhã', 'bom dia', 'quanto vale o BPC']) assert.equal(q(t), null, t);
});

test('agenda por período no chat: amanhã, dia da semana, semana, data e próximo compromisso', () => {
  const ctx = { hoje: '2026-12-09', dias: { '2026-12-10': [{ text: 'Visita no Caimbé', time: '14:00', done: false }, { text: 'Reunião de equipe', time: '08:30', done: true }], '2026-12-11': [{ text: 'Grupo PAIF' }], '2026-12-22': [{ text: 'Relatório', time: '' }] }, lembretes: [{ texto: 'ligar para o CRAS', quando: new Date(2026, 11, 10, 16, 0).getTime() }], contas: [{ nome: 'Telefone', dia: 10 }] };
  const a = BG.agenda('o que tenho amanhã?', ctx);
  assert.match(a, /Agenda: amanhã/); assert.match(a, /qui 10\/12/);
  assert.ok(a.indexOf('08:30') < a.indexOf('14:00') && a.indexOf('14:00') < a.indexOf('16:00'));
  assert.match(a, /✓ Reunião de equipe/); assert.match(a, /lembrete: ligar para o CRAS/); assert.match(a, /conta: Telefone vence/);
  assert.match(BG.agenda('tenho compromisso na sexta?', ctx), /Grupo PAIF/);
  assert.match(BG.agenda('meus compromissos dia 22', ctx), /Relatório/);
  assert.match(BG.agenda('qual meu próximo compromisso', ctx), /qui 10\/12/);
  assert.match(BG.agenda('o que tenho esta semana', ctx), /Grupo PAIF/);
  assert.match(BG.agenda('o que tenho no sabado', ctx), /Não há nada marcado/);
  assert.match(BG.agenda('o que tenho amanhã', Object.assign({}, ctx, { dias: null })), /agenda está bloqueada/);
  for (const t of ['o que é o PAIF amanhã', 'quanto vale o BPC', 'bom dia', 'o que tenho sobre CRAS', 'compromisso']) assert.equal(BG.agenda(t, ctx), null, t);
  assert.deepEqual(BG.periodo('o que tenho hoje', '2026-12-09'), { de: '2026-12-09', ate: '2026-12-09', rotulo: 'hoje' });
});

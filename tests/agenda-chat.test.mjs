import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = globalThis;
await import('../console/agenda-datas.js');
await import('../console/agenda-mds.js');
await import('../console/agenda-chat.js');
const AC = globalThis.PaulusAgendaChat;
const dias = {
  '2026-12-20': [{ text: 'Relatório do PAIF', cat: 'prazo' }],
  '2026-12-28': [{ text: 'Reunião com a escola', time: '09:00', cat: 'reuniao' }],
  '2027-01-05': [{ text: 'Visita ao território', cat: 'visita' }],
};
const ctx = { hoje: '2026-12-26', dias, oficiais: globalThis.PaulusAgendaDatas, mds: globalThis.ARGO_MDS.datas };
const r = (q, c = ctx) => AC.responder(q, c);
const tem = (q, re) => { const x = r(q); assert.ok(x, q); assert.match(x.texto, re, q); };

test('pagamento e 13º saem do calendário oficial', () => {
  tem('Quando é o pagamento?', /29\/12\/2026.*em 3 dias/);
  tem('que dia cai o salário', /29\/12\/2026/);
  tem('pagamento de novembro de 2026', /27\/11\/2026/);
  tem('quando sai o 13º?', /Não há 13º salário futuro/);
  tem('datas de pagamento', /30\/01\/2026[\s\S]*29\/12\/2026/);
  tem('pagamento de janeiro', /Ainda não há datas de pagamento de 2027/);
});

test('contas, Bolsa Família e registros continuam com quem já respondia', () => {
  for (const q of ['quando é o pagamento da água?', 'calendário de pagamento do bolsa família', 'paguei a energia 92,40', 'quando vence o aluguel', 'o que são condicionalidades?', 'quando nasceu Freud', 'o que tenho amanhã?', 'como funciona a revisão cadastral'])
    assert.equal(r(q), null, q);
});

test('datas do MDS', () => {
  tem('quando fecha o registro de saúde das condicionalidades?', /16\/01\/2027.*saúde/);
  tem('prazos do MDS', /2027/);
});

test('compromissos: tipo, atrasados, busca pelas palavras e mês', () => {
  tem('quando é a próxima reunião?', /28\/12\/2026 09:00 — Reunião com a escola/);
  tem('próxima visita', /05\/01\/2027/);
  tem('o que está atrasado na agenda?', /Relatório do PAIF/);
  tem('que dia é a reunião com a escola?', /28\/12\/2026/);
  tem('o que tenho na agenda em janeiro?', /Visita ao território/);
});

test('agenda bloqueada: avisa nos compromissos e ainda responde o calendário', () => {
  const b = { ...ctx, dias: null };
  assert.match(r('próxima reunião', b).texto, /bloqueada/);
  assert.match(r('quando é o pagamento', b).texto, /29\/12\/2026/);
});

test('o dia inclui pagamento e MDS', () => {
  assert.deepEqual(AC.doDia('2026-12-29', ctx), ['Pagamento']);
});

test('compromissos por data respondem aqui; anotar e agendar não são capturados', async () => {
  await import('../console/busca-global.js');
  assert.match(r('compromissos dia 28/12').texto, /Reunião com a escola/);
  for (const q of ['agende reunião sexta 14h', 'anota na agenda ligar para a escola']) assert.equal(r(q), null, q);
});

const completo = { ...ctx, tarefas: [{ lista: 'tarefas', texto: 'Ligar para a escola', data: '2026-12-28', hora: '16:00', feito: false }], contasDoMes: (ym) => ym === '2026-12' ? [{ conta: { nome: 'Academia' }, venc: new Date(2026, 11, 30), status: 'pendente' }] : [] };
const v = (q) => r(q, completo)?.texto || '';

test('dia e período: agenda, tarefas com data, contas, turno e horário livre', async () => {
  await import('../console/dias-uteis.js');
  await import('../console/busca-global.js');
  assert.match(v('o que tenho dia 28?'), /09:00 — Reunião com a escola[\s\S]*tarefa: Ligar para a escola/);
  assert.match(v('o que tenho dia 30/12?'), /conta: Academia vence/);
  assert.doesNotMatch(v('o que tenho segunda à tarde?'), /Reunião/);
  assert.match(v('estou livre segunda?'), /Você já tem 2 itens/);
  assert.match(v('estou livre amanhã?'), /Não há nada marcado/);
  assert.match(v('minha agenda da semana'), /Reunião com a escola/);
  assert.match(v('meu próximo compromisso'), /28\/12\/2026/);
  assert.match(v('próximos compromissos'), /Próximos 14 dias[\s\S]*1 item atrasado/);
  assert.match(v('tem prazo essa semana?'), /Prazos atrasados[\s\S]*PAIF/);
});

test('contagem, último registro e continuação da conversa', () => {
  assert.match(v('quantas reuniões tenho este mês?'), /Total: 1/);
  assert.match(v('qual foi meu último prazo?'), /Relatório do PAIF/);
  assert.match(v('o que tenho dia 28?'), /Reunião/);
  assert.match(v('e amanhã?'), /Não há nada marcado para amanhã/);
  assert.equal(r('qual a capital do Peru?', completo), null);
  assert.equal(r('e amanhã?', completo), null, 'sem pergunta de agenda antes, não é comigo');
});

test('feriados por nome e por mês; pagamento passado', () => {
  assert.match(v('quantos dias faltam para o carnaval?'), /08\/02\/2027/);
  assert.match(v('quando é o feriado de finados?'), /02\/11\/2027/);
  assert.match(v('tem feriado em janeiro?'), /São Sebastião/);
  assert.match(v('amanhã é feriado?'), /^Não/);
  assert.match(v('já saiu o pagamento?'), /Último pagamento: sex 27\/11\/2026/);
});

test('pergunta de trabalho que cita visita ou grupo continua indo para a IA', () => {
  for (const q of ['como conduzir um grupo de idosos amanhã?', 'me ajude a escrever o relatório da visita de hoje', 'roteiro para visita domiciliar na segunda', 'o que devo fazer se o usuário tem reunião segunda no CREAS e não pode ir?', 'marque reunião segunda às 10h', 'apague a reunião de segunda'])
    assert.equal(r(q, completo), null, q);
});

test('marcar pelo chat: entende data, hora, tipo e texto', () => {
  const p = (q) => AC.pedido(q, '2026-12-26');
  assert.deepEqual(p('marque reunião segunda às 10h com a escola'), { k: '2026-12-28', hora: '10:00', cat: 'reuniao', texto: 'Reunião com a escola' });
  assert.deepEqual(p('agende visita dia 30 14h'), { k: '2026-12-30', hora: '14:00', cat: 'visita', texto: 'Visita' });
  assert.deepEqual(p('coloque na agenda ligar para o CREAS amanhã às 9 horas'), { k: '2026-12-27', hora: '09:00', cat: '', texto: 'Ligar para o CREAS' });
  assert.deepEqual(p('Agende uma consulta para o dia 5 de janeiro às 3 e meia da tarde'), { k: '2027-01-05', hora: '15:30', cat: '', texto: 'Consulta' });
  assert.equal(p('marque atendimento 04/01 meio-dia').k, '2027-01-04');
  assert.equal(p('marque reunião dia 10').k, '2027-01-10', 'dia já passado no mês vai para o próximo');
});

test('marcar pelo chat: pede o que falta e não toma o lugar de outros comandos', () => {
  const p = (q) => AC.pedido(q, '2026-12-26');
  assert.match(p('marque reunião com a escola').erro, /Para quando/);
  assert.match(p('agende visita 31/02').erro, /não existe/);
  assert.equal(p('marque reunião toda sexta às 9h').rec.type, 'weekly');
  for (const q of ['marque a tarefa como concluída', 'agende um lembrete amanhã 8h', 'anote comprar café', 'marca de celular boa em 2027', 'como agendar visita amanhã?', 'quando marquei a reunião?', 'marque como feita a visita', 'paguei a água hoje'])
    assert.equal(p(q), null, q);
});

test('confirmação avisa o que já há no dia e o mesmo horário', () => {
  const t = AC.confirmacao({ k: '2026-12-28', hora: '09:00', cat: 'reuniao', texto: 'Reunião geral' }, ctx);
  assert.match(t, /Reunião geral[\s\S]*28\/12\/2026 às 09:00[\s\S]*mesmo horário[\s\S]*Reunião com a escola/);
});

test('escrever na agenda pelo chat: sem dia vai para hoje, e só com "na agenda"', () => {
  const p = (q) => AC.pedido(q, '2026-12-26');
  assert.deepEqual(p('escreva na agenda: ligar para a escola'), { k: '2026-12-26', hora: '', cat: '', texto: 'Ligar para a escola', semData: true });
  assert.deepEqual(p('quero escrever na agenda que a visita foi remarcada para sexta'), { k: '2027-01-01', hora: '', cat: 'visita', texto: 'A visita foi remarcada' });
  assert.equal(p('registre uma anotação na agenda amanhã: entregar lista de presença').texto, 'Entregar lista de presença');
  assert.match(p('escreva na agenda').erro, /O que devo escrever/);
  assert.match(p('escreva na agenda dia 31/02 teste').erro, /não existe/);
  for (const q of ['escreva um ofício sobre a agenda', 'como escrever na agenda?', 'anote comprar café']) assert.equal(p(q), null, q);
});

test('marcar pelo chat: repetição semanal, quinzenal e mensal', () => {
  const p = (q) => AC.pedido(q, '2026-12-26');
  assert.deepEqual(p('marque reunião toda sexta às 9h'), { k: '2027-01-01', hora: '09:00', cat: 'reuniao', texto: 'Reunião', rec: { type: 'weekly', step: 7 } });
  assert.deepEqual(p('escreva na agenda todo dia 10: enviar relatório').rec, { type: 'monthly', day: 10 });
  assert.equal(p('escreva na agenda todo dia 10: enviar relatório').k, '2027-01-10');
  assert.deepEqual(p('agende grupo a cada 15 dias amanhã 8h').rec, { type: 'weekly', step: 14 });
  assert.match(p('escreva na agenda todos os dias tomar nota').erro, /diária/);
});

test('marcar pelo chat: a resposta curta completa o pedido, outro assunto não', () => {
  const p = (q) => AC.pedido(q, '2026-12-26');
  const a = p('marque reunião com a escola');
  assert.equal(a.falta, 'data');
  assert.equal(p(AC.completar('marque reunião com a escola', a.falta, 'sexta às 9h')).k, '2027-01-01');
  const b = p('escreva na agenda amanhã');
  assert.equal(b.falta, 'texto');
  assert.deepEqual(p(AC.completar('escreva na agenda amanhã', b.falta, 'ligar para a escola')), { k: '2026-12-27', hora: '', cat: '', texto: 'Ligar para a escola' });
  for (const q of ['o que é o PAIF', 'qual o valor do benefício?', 'obrigado']) assert.equal(AC.completar('marque reunião', 'data', q), null, q);
  for (const q of ['abrir agenda', 'como preencher o PAF', 'cancela', 'obrigado']) assert.equal(AC.completar('escreva na agenda', 'texto', q), null, q);
});

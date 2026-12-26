import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const win = {};
const ctx = { window: win, localStorage: { getItem: () => null, setItem() {} }, console };
for (const f of ['apartamento.js', 'despesas.js', 'chat-abas.js', 'meus-dados.js']) vm.runInNewContext(readFileSync(new URL('../console/' + f, import.meta.url), 'utf8'), ctx);
const hoje = new Date(2026, 11, 25);
const D = win.PaulusDespesas, est = D.semear(D.normalizar(null));
const deps = {
  despesas: { chat: (q) => D.interpretarChat(est, q, hoje).texto, itensDoMes: D.itensDoMes, estado: () => est },
  notas: { executar: (c) => Promise.resolve('NOTAS ' + c.lista) },
  agenda: { dias: () => ({}), pendencias: (k) => (k === '2026-12-26' ? [{ texto: 'Reunião', hora: '09:00' }] : []) },
  lembretes: { lista: () => [] }
};
const ver = (q) => win.PaulusMeusDados.interpretar(q, deps, hoje);

test('reconhece as perguntas', () => {
  const casos = { DESPESAS: ['quais despesas ainda faltam pagar?', 'o que falta pagar este mês?', 'o que ainda tenho que pagar?', 'quais boletos faltam?', 'falta pagar alguma coisa?', 'quando vence a energia?', 'qual o valor do aluguel?'],
    TAREFAS: ['quais tarefas tenho?', 'quantas tarefas tenho?', 'tenho alguma tarefa pendente?', 'quais são minhas pendências?'], 'MEU DIA': ['o que tenho pra hoje?', 'o que tenho amanhã?', 'o que tenho que fazer hoje?'], COMPRAS: ['o que preciso comprar?'], RESUMO: ['resumo geral', 'como estou?'], LEMBRETES: ['quais lembretes tenho?', 'tenho algum lembrete?'] };
  for (const [rot, lista] of Object.entries(casos)) for (const q of lista) assert.equal(ver(q)?.rot, rot, q);
});
test('fala informal, semana e ajuda', () => {
  for (const q of ['paulus, quais contas faltam pagar?', 'me diz o que tenho que pagar', 'o q falta pagar', 'quanto devo este mês?', 'tô devendo alguma coisa?', 'tem algo pra pagar hoje?', 'o que tenho essa semana?', 'minha semana', 'tem tarefa pra mim?', 'o que você sabe responder?', 'por favor, me mostra meus lembretes', 'que dia vence o aluguel?', 'quanto tá a água?']) assert.ok(ver(q), q);
});
test('tarefas juntam anotações e agenda', async () => {
  const t = await ver('quais tarefas tenho?').texto;
  assert.match(t, /NOTAS tarefas/); assert.match(t, /Reunião/);
});
test('comando e outros assuntos passam adiante', () => {
  for (const q of ['paguei a água 92,40', 'anotar pagar o aluguel', 'apagar minhas tarefas', 'quanto é 2 + 2', 'o que é INCC?', 'quantas parcelas faltam?', 'quais contas estão atrasadas?']) assert.equal(ver(q), null, q);
});
test('quanto já paguei do apartamento', () => {
  assert.match(win.PaulusChatAbas.interpretar('quanto já paguei do apartamento?', win.PaulusApto.dados()).texto, /^Já pago: R\$/);
});

test('nome da conta vem de x.conta, como as Despesas entregam (antes saía "undefined")', async () => {
  const item = { conta: { nome: 'Água e esgoto' }, id: 'agua', venc: new Date(2026, 11, 14), previsto: 70, status: 'atrasada' };
  const despesas = { estado: () => ({}), itensDoMes: () => [item], chat: () => null };
  const r = win.PaulusMeusDados.interpretar('quando vence a água?', { despesas }, new Date(2026, 11, 26));
  assert.match(await r.texto, /^Água e esgoto: vence em 14\/12\/2026/);
});

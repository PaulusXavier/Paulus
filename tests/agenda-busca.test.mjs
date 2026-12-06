import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.self = globalThis;
globalThis.window = globalThis;
await import('../console/agenda-busca.js');
const B = globalThis.PaulusAgendaBusca;

const dias = {
  '2026-11-10': [
    { text: 'Visita ao bairro 13 de Setembro', time: '14:00', cat: 'visita', done: true },
    { text: 'Reunião de equipe do CRAS', time: '08:30', cat: 'reuniao' },
    { text: 'Ligar para a Defensoria', cat: 'atendimento' }
  ],
  '2026-12-01': [{ text: 'Prazo do relatório mensal', cat: 'prazo' }, { text: 'Visita domiciliar Pintolândia', time: '09:00', cat: 'visita' }],
  '2026-12-08': [{ text: 'Reunião sobre o relatório do PAIF', time: '10:00', cat: 'reuniao', done: true }],
  'lixo': [{ text: 'não entra' }],
  '2026-12-09': [null, { text: '   ' }, { time: '10:00' }]
};
const nomes = (r) => r.itens.map((x) => x.k + '#' + x.i);
const HOJE = '2026-12-05';

test('sem critério não devolve nada; chave inválida e entrada estranha são ignoradas', () => {
  assert.equal(B.buscar(dias, '', { hoje: HOJE }).itens.length, 0);
  assert.equal(B.buscar(dias, '   ', { hoje: HOJE }).itens.length, 0);
  assert.equal(B.buscar(dias, 'entra', { hoje: HOJE }).itens.length, 0);
  assert.equal(B.buscar(null, 'x').itens.length, 0);
});

test('sem acento, sem diferença de maiúscula, e todas as palavras precisam aparecer', () => {
  assert.deepEqual(nomes(B.buscar(dias, 'REUNIAO relatorio', { hoje: HOJE })), ['2026-12-08#0']);
  assert.deepEqual(nomes(B.buscar(dias, 'reunião', { hoje: HOJE })), ['2026-11-10#1', '2026-12-08#0']);
  assert.equal(B.buscar(dias, 'reunião xyzabc', { hoje: HOJE }).itens.length, 0);
});

test('erro de digitação pequeno acha; palavra curta não é tolerante', () => {
  assert.deepEqual(nomes(B.buscar(dias, 'relatorrio', { hoje: HOJE })), ['2026-12-01#0', '2026-12-08#0']);
  assert.deepEqual(nomes(B.buscar(dias, 'defensoira', { hoje: HOJE })), ['2026-11-10#2']);
  assert.equal(B.buscar(dias, 'cres', { hoje: HOJE }).itens.length, 0);
});

test('frase exata, exclusão e tipo', () => {
  assert.deepEqual(nomes(B.buscar(dias, '"reuniao de equipe"', { hoje: HOJE })), ['2026-11-10#1']);
  assert.equal(B.buscar(dias, '"equipe de reuniao"', { hoje: HOJE }).itens.length, 0);
  assert.deepEqual(nomes(B.buscar(dias, 'visita -domiciliar', { hoje: HOJE })), ['2026-11-10#0']);
  assert.deepEqual(nomes(B.buscar(dias, '#prazo', { hoje: HOJE })), ['2026-12-01#0']);
  assert.deepEqual(nomes(B.buscar(dias, '#reunião relatorio', { hoje: HOJE })), ['2026-12-08#0']);
  assert.ok(B.interpretar('#xis').avisos.length);
});

test('status, período, mês e hora', () => {
  assert.deepEqual(nomes(B.buscar(dias, 'visita status:pendente', { hoje: HOJE })), ['2026-12-01#1']);
  assert.deepEqual(nomes(B.buscar(dias, 'status:feita', { hoje: HOJE })), ['2026-11-10#0', '2026-12-08#0']);
  assert.deepEqual(nomes(B.buscar(dias, 'visita de:01/12 ate:31/12', { hoje: HOJE })), ['2026-12-01#1']);
  assert.deepEqual(nomes(B.buscar(dias, 'mes:2026-11', { hoje: HOJE })), ['2026-11-10#0', '2026-11-10#1', '2026-11-10#2']);
  assert.deepEqual(nomes(B.buscar(dias, 'mes:dezembro reuniao', { hoje: HOJE })), ['2026-12-08#0']);
  assert.deepEqual(nomes(B.buscar(dias, 'hora:09', { hoje: HOJE })), ['2026-12-01#1']);
  assert.deepEqual(nomes(B.buscar(dias, 'hora:sem #atendimento', { hoje: HOJE })), ['2026-11-10#2']);
  assert.ok(B.interpretar('de:31/02/2026').avisos.length);
  assert.ok(B.interpretar('status:talvez').avisos.length);
});

test('acha pela data escrita, dia da semana, mês e nome do tipo', () => {
  assert.deepEqual(nomes(B.buscar(dias, '10/11', { hoje: HOJE })), ['2026-11-10#0', '2026-11-10#1', '2026-11-10#2']);
  assert.deepEqual(nomes(B.buscar(dias, 'terca', { hoje: HOJE })).includes('2026-11-10#1'), true);
  assert.deepEqual(nomes(B.buscar(dias, 'dezembro prazo', { hoje: HOJE })), ['2026-12-01#0']);
  assert.deepEqual(nomes(B.buscar(dias, '08:30', { hoje: HOJE })), ['2026-11-10#1']);
});

test('filtros da tela valem junto; ordens de data, recentes e relevância', () => {
  assert.deepEqual(nomes(B.buscar(dias, 'visita', { hoje: HOJE, estado: 'pendente' })), ['2026-12-01#1']);
  assert.deepEqual(nomes(B.buscar(dias, 'reuniao', { hoje: HOJE, ordem: 'recentes' })), ['2026-12-08#0', '2026-11-10#1']);
  const r = B.buscar(dias, 'relatorio', { hoje: HOJE, ordem: 'relevancia' });
  assert.equal(r.total, 2);
  assert.equal(B.buscar(dias, 'reuniao', { hoje: HOJE, limite: 1 }).itens.length, 1);
  assert.equal(B.buscar(dias, 'reuniao', { hoje: HOJE, limite: 1 }).total, 2);
});

test('destacar: escapa HTML, ignora acento e marca palavra com erro de digitação', () => {
  assert.equal(B.destacar('Reunião <b>de</b> equipe', 'reuniao'), '<mark>Reunião</mark> &lt;b&gt;de&lt;/b&gt; equipe');
  assert.equal(B.destacar('Relatório mensal', 'relatorrio'), '<mark>Relatório</mark> mensal');
  assert.equal(B.destacar('Sem nada', 'xyz'), 'Sem nada');
  assert.equal(B.destacar('<img src=x onerror=1>', ''), '&lt;img src=x onerror=1&gt;');
  assert.equal(B.destacar('Ação de grupo', '"acao de"'), '<mark>Ação de</mark> grupo');
});

test('resumo explica o que a busca entendeu; entrada enorme é cortada', () => {
  assert.match(B.resumo(B.interpretar('visita #grupo status:feita mes:2026-11 -casa')), /tipo grupo.*concluídas.*novembro\/2026/);
  assert.equal(B.resumo(B.interpretar('')), '');
  assert.ok(B.interpretar('a '.repeat(1000)).termos.length <= 200);
});

test('o módulo não faz rede nem usa IA, e fica registrado no build, no service worker e no console', () => {
  const src = readFileSync(new URL('../console/agenda-busca.js', import.meta.url), 'utf8');
  assert.ok(!/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage/.test(src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')));
  for (const f of ['../scripts/build.mjs', '../sw.js', '../console/index.html']) assert.match(readFileSync(new URL(f, import.meta.url), 'utf8'), /agenda-busca\.js/, f);
});

test('a tela da agenda usa a busca: caixa, filtros, ordem, destaque e Esc para limpar', () => {
  const ag = readFileSync(new URL('../console/agenda.js', import.meta.url), 'utf8');
  for (const marca of ['data-sbar', 'data-sst', 'data-sord', 'data-sclear', 'renderSearch', 'PaulusAgendaBusca', 'hlText', "e.key === 'Escape' && this.value"]) assert.ok(ag.includes(marca), marca);
  const idx = readFileSync(new URL('../console/index.html', import.meta.url), 'utf8');
  assert.ok(idx.indexOf('agenda-busca.js') < idx.indexOf('src="agenda.js"'), 'o módulo carrega antes da agenda');
});

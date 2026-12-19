// Guia do app (shared/guia-app.mjs + client/paulus.mjs): o chat explica o console, lista as abas, ensina cada aba e diz o que dá para pedir,
// no aparelho, sem IA e sem rede. Pergunta de conceito continua indo para a base e para a IA. Os exemplos de chat do guia têm de ser reais.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { juntar } from '../scripts/build.mjs';
import { lerPedidoDoGuia, respostaDoGuia, guiaPaineis, guiaContextoDaIA } from '../shared/guia-app.mjs';

const fonte = readFileSync(new URL('../console/console.js', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('../console/ferramentas.js', import.meta.url), 'utf8');

function acoesDoConsole() {
  const lista = [];
  const re = /registrarAcao\(\{\s*id:\s*'((?:painel|tema)-[a-z-]+)'[^\n]*?rotulos:\s*\[([^\]]*)\]([^\n]*)/g;
  let m;
  while ((m = re.exec(fonte))) {
    const rotulos = m[2].split(',').map((x) => x.trim().replace(/^'|'$/g, '')).filter(Boolean);
    lista.push({ id: m[1], rotulos, nome: /nome:\s*true/.test(m[0]) || /nome:\s*true/.test(m[3]) });
  }
  return lista;
}

function montar() {
  const sandbox = { self: {}, fetch: async () => { throw new Error('sem rede'); }, TextDecoder, AbortController, setTimeout, clearTimeout, navigator: { onLine: true } };
  vm.runInNewContext(juntar(), sandbox);
  const P = sandbox.self.Paulus;
  P.init({ app: 'paulus' });
  const aberto = [];
  for (const a of acoesDoConsole()) P.registrarAcao({ id: a.id, titulo: a.id.replace(/^painel-/, ''), rotulos: a.rotulos, nome: a.nome, executar: () => { aberto.push(a.id); } });
  return { P, aberto };
}

test('o guia cobre as abas do console e cada uma abre uma ação que existe', () => {
  const ids = new Set(acoesDoConsole().map((a) => a.id));
  for (const p of guiaPaineis().filter((x) => !x.semAba)) assert.ok(ids.has(p.id), 'o console não registra ' + p.id);
  for (const id of ['painel-despesas', 'painel-agenda', 'painel-notas', 'painel-musica', 'painel-apartamento', 'painel-mapa', 'painel-graficos', 'painel-central-pdf']) {
    assert.ok(guiaPaineis().some((p) => p.id === id), 'o guia não fala de ' + id);
  }
});

test('visão geral: "o que você faz no aplicativo?" e parecidas', () => {
  for (const t of ['o que você faz no aplicativo?', 'O que você faz no app?', 'o que você sabe fazer neste aplicativo?', 'para que você serve?', 'o que o app tem?', 'o que dá pra fazer no aplicativo?', 'como eu uso o app?', 'me explica o aplicativo']) {
    const p = lerPedidoDoGuia(t);
    assert.equal(p && p.tipo, 'geral', t);
  }
  const r = respostaDoGuia('o que você faz no aplicativo?', []);
  assert.match(r.texto, /lista de compras/);
  assert.match(r.texto, /lembretes/);
  assert.ok(r.sugestoes.length >= 2);
});

test('lista de abas', () => {
  for (const t of ['quais abas o aplicativo tem?', 'quais telas tem no app?', 'lista de ferramentas do app', 'me mostra as abas', 'o que tem no app?']) {
    assert.equal((lerPedidoDoGuia(t) || {}).tipo, 'abas', t);
  }
  const r = respostaDoGuia('quais abas o aplicativo tem?', [{ id: 'painel-despesas' }, { id: 'painel-agenda' }]);
  assert.match(r.texto, /Despesas/);
  assert.match(r.texto, /Agenda/);
  assert.doesNotMatch(r.texto, /Central de PDF/, 'só as abas que o app registrou');
});

test('comandos que dá para pedir pelo chat', () => {
  for (const t of ['o que posso pedir pelo chat?', 'quais comandos tem?', 'lista de comandos', 'ajuda', 'o que eu posso pedir aqui?', 'o que dá pra eu fazer pelo chat?']) {
    assert.equal((lerPedidoDoGuia(t) || {}).tipo, 'comandos', t);
  }
  assert.match(respostaDoGuia('ajuda', []).texto, /tema escuro/);
});

test('como usar uma aba', () => {
  const casos = {
    'como uso a aba despesas?': 'painel-despesas',
    'o que dá pra fazer na aba apartamento?': 'painel-apartamento',
    'me explica a central de gráficos': 'painel-graficos',
    'como eu uso as anotações?': 'painel-notas',
    'para que serve a agenda?': 'painel-agenda',
    'como uso o player de música?': 'painel-musica',
    'o que dá para fazer com lembretes?': 'painel-lembretes',
    'como uso a central de pdf?': 'painel-central-pdf',
    'como funciona a aba mapa?': 'painel-mapa',
    'ajuda com despesas': 'painel-despesas'
  };
  for (const [t, id] of Object.entries(casos)) {
    const p = lerPedidoDoGuia(t);
    assert.ok(p && p.tipo === 'painel', t + ' -> ' + JSON.stringify(p));
    assert.equal(p.painel, id, t);
  }
  const r = respostaDoGuia('como uso a aba despesas?', [{ id: 'painel-despesas', titulo: 'Minhas despesas' }]);
  assert.match(r.texto, /quanto falta pagar/);
  assert.deepEqual(r.abrir, ['painel-despesas']);
  assert.deepEqual(respostaDoGuia('como uso a aba despesas?', []).abrir, [], 'sem a ação no app, não promete abrir');
});

test('pergunta de conceito, conteúdo e pedido de abrir NÃO são do guia', () => {
  for (const t of [
    'o que é um boxplot?', 'como funciona o mapa de Roraima?', 'o que é a agenda 2030?', 'como funciona o BPC?', 'o que você sabe sobre o BPC?',
    'escreva um texto sobre o aplicativo', 'abrir despesas', 'despesas', 'quanto gastei este mês?', 'paguei a água 92,40', 'como faço para pedir o auxílio?',
    'o que é um aplicativo de mensagens?', 'quais abas do navegador devo fechar?', 'como uso a hora extra no cálculo de renda?', 'tema escuro'
  ]) assert.equal(lerPedidoDoGuia(t), null, t);
});

test('o contexto da IA lista as abas e os comandos reais', () => {
  const c = guiaContextoDaIA();
  assert.match(c, /Despesas/);
  assert.match(c, /tema escuro/);
  assert.ok(c.length < 4500, 'cabe no prompt: ' + c.length);
});

test('fluxo do Paulus: sem IA, a pergunta sobre o app é respondida no aparelho e traz botão para abrir a aba', async () => {
  const { P, aberto } = montar();
  const g = await P.perguntar('o que você faz no aplicativo?', {});
  assert.equal(g.tipo, 'guia');
  assert.match(g.texto, /Sou o Paulus/);
  const a = await P.perguntar('quais abas o aplicativo tem?', {});
  assert.equal(a.tipo, 'guia');
  assert.match(a.texto, /Despesas/);
  const d = await P.perguntar('como uso a aba despesas?', {});
  assert.equal(d.tipo, 'guia');
  assert.equal(d.acoes.length, 1);
  assert.equal(aberto.length, 0, 'explicar não abre nada sozinho');
  d.acoes[0].executar();
  assert.deepEqual(aberto, ['painel-despesas']);
});

test('fluxo do Paulus: abrir a aba, tema pelo chat e conceito continuam como antes', async () => {
  const { P, aberto } = montar();
  const r = await P.perguntar('abrir despesas', {});
  assert.equal(r.tipo, 'acao');
  const t = await P.perguntar('tema escuro', {});
  assert.equal(t.tipo, 'acao');
  const t2 = await P.perguntar('quero o modo claro', {});
  assert.equal(t2.tipo, 'acao');
  assert.deepEqual(aberto, ['painel-despesas', 'tema-escuro', 'tema-claro']);
  const c = await P.perguntar('como funciona o mapa de Roraima?', {});
  assert.notEqual(c.tipo, 'guia');
  assert.notEqual(c.tipo, 'acao');
});

test('frases sobre outro assunto que citam o nome de uma aba NÃO são do guia', () => {
  for (const t of ['como usar o mapa e rotas do anona com paradas?', 'como usar o mapa no trabalho do CRAS?', 'para que serve o relatório de repercussão individual?', 'como usar fetch com tempo limite?', 'o que posso fazer com este pdf?']) {
    assert.equal(lerPedidoDoGuia(t), null, t);
  }
});

test('"o que você faz?" sem falar do app só é do guia quando a IA está fora do ar', () => {
  assert.equal(lerPedidoDoGuia('o que você sabe fazer?'), null);
  assert.equal(lerPedidoDoGuia('o que você sabe fazer?', { semIA: true }).tipo, 'geral');
  assert.equal(lerPedidoDoGuia('o que você faz no aplicativo?').tipo, 'geral');
});

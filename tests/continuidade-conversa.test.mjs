// Continuidade da conversa: pergunta nova NÃO herda o assunto da resposta anterior; pedaço de conversa herda.
// Antes (v0.58.0) qualquer pergunta de até 3 palavras de assunto virava "seguimento" e a busca misturava a pergunta antiga,
// então o Paulus respondia de novo o assunto anterior.
import test from 'node:test';
import assert from 'node:assert/strict';
import { classificarPedido, ehSeguimento, consultaDoPedido, pedidoDeDesenho } from '../shared/pedido.mjs';
import { historicoComoMensagens, montarMensagens, MAX_RESPOSTA_ANTIGA } from '../worker/prompt.mjs';
import { APPS } from '../worker/apps.mjs';

const H = [
  { papel: 'usuario', texto: 'Como funciona o acompanhamento do PAIF?' },
  { papel: 'paulus', texto: 'O PAIF acompanha famílias...' }
];

test('pergunta curta com assunto próprio é pergunta nova, não seguimento', () => {
  for (const q of ['quem é Freud', 'escala Beck', 'o que é luto', 'fale sobre Roraima', 'como emitir CPF', 'receita de bolo', 'tabela de preços', 'quero saber sobre Freud também', 'qual a diferença entre idoso e criança']) {
    assert.equal(classificarPedido(q, H), 'normal', q);
    assert.equal(consultaDoPedido(q, H, 'normal'), q, q);
  }
});

test('pedaço de conversa continua herdando o assunto', () => {
  for (const q of ['e o horário?', 'horário', 'qual o prazo?', 'para adolescente', 'idosos?', 'e para adolescente?', 'isso vale para indígenas?', 'vale para ele']) {
    assert.equal(classificarPedido(q, H), 'seguimento', q);
  }
  assert.match(consultaDoPedido('e o horário?', H, 'seguimento'), /PAIF/);
  assert.equal(ehSeguimento('como funciona o BPC?'), false);
});

test('pedido de texto sobre algo visual não vira desenho SVG', () => {
  for (const q of ['faça um convite para a reunião do grupo de idosos', 'faça um resumo da imagem que enviei', 'monte um relatório do gráfico de visitas', 'escreva um texto sobre a capa do prontuário']) {
    assert.equal(pedidoDeDesenho(q), false, q);
  }
  for (const q of ['desenhe um fluxograma do PAIF', 'faz um cartaz para a campanha', 'faça um gráfico com estes dados', 'crie uma imagem vetorial de uma casa', 'faça um genograma da família']) {
    assert.equal(pedidoDeDesenho(q), true, q);
  }
});

test('histórico: só a última resposta vai grande; as antigas vão curtas para o modelo não se ancorar nelas', () => {
  const longa = 'resposta velha. '.repeat(120);
  const hist = [
    { papel: 'usuario', texto: 'primeira pergunta' }, { papel: 'paulus', texto: longa },
    { papel: 'usuario', texto: 'segunda pergunta' }, { papel: 'paulus', texto: longa }
  ];
  const m = historicoComoMensagens(hist);
  const respostas = m.filter((x) => x.role === 'assistant');
  assert.equal(respostas.length, 2);
  assert.ok(respostas[0].content.length <= MAX_RESPOSTA_ANTIGA);
  assert.ok(respostas[1].content.length > MAX_RESPOSTA_ANTIGA);
});

test('prompt: a pergunta atual manda e a IA não inventa sentido', () => {
  const msgs = montarMensagens({ app: APPS.argo, pagina: '', historico: H, fichas: [], achados: [], pergunta: 'quem é Freud', suicidio: false });
  const sistema = msgs[0].content;
  assert.match(sistema, /A PERGUNTA ATUAL MANDA/);
  assert.match(sistema, /Não invente sentido/);
});

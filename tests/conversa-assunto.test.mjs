// A conversa não pode puxar resposta antiga para pergunta nova.
import test from 'node:test';
import assert from 'node:assert/strict';
import Paulus from '../client/paulus.mjs';
import { criarMemoria } from '../client/memoria.mjs';
import { temAssuntoProprio, soAtributo, ehSeguimento, expandirAbreviacoes, pedidoSobreResposta, pareceAjuste, consultaReescrita } from '../shared/pedido.mjs';
import { historicoComoMensagens, MAX_RESPOSTA_OUTRO_ASSUNTO } from '../worker/prompt.mjs';

test('abreviações de chat são entendidas', () => {
  const h = [{ papel: 'paulus', texto: 'x' }];
  assert.equal(pedidoSobreResposta('pq?', h), 'porque');
  assert.equal(pareceAjuste('explica dnv'), true);
  assert.equal(ehSeguimento('e qdo?'), true);
  assert.equal(expandirAbreviacoes('vc sabe oq é o CRAS?'), 'voce sabe o que é o CRAS?');
});

test('assunto próprio e atributo solto', () => {
  assert.equal(temAssuntoProprio('como emitir a segunda via do CPF?'), true);
  assert.equal(temAssuntoProprio('e para idoso?'), false);
  assert.equal(temAssuntoProprio('isso vale para o PAIF?'), false);
  assert.equal(soAtributo('quais os prazos?'), true);
  assert.equal(soAtributo('prazo do recurso do Bolsa Família'), false);
});

test('marca de outro assunto separa a conversa', () => {
  const h = [{ papel: 'usuario', texto: 'o que é o BPC?' }, { papel: 'paulus', texto: 'x' }, { papel: 'usuario', texto: '[outro assunto, respondido no aparelho]' }, { papel: 'paulus', texto: '[outro]' }];
  assert.equal(consultaReescrita('e a renda?', h), '');
});

test('pergunta de assunto novo leva pouco das respostas antigas para a IA', () => {
  const h = [];
  for (let i = 0; i < 5; i++) h.push({ papel: 'usuario', texto: 'pergunta ' + i }, { papel: 'paulus', texto: 'r'.repeat(1000) });
  const m = historicoComoMensagens(h, { assuntoNovo: true });
  assert.equal(m.length, 4);
  assert.ok(m.filter((x) => x.role === 'assistant').every((x) => x.content.length === MAX_RESPOSTA_OUTRO_ASSUNTO));
});

test('resposta guardada só volta para a mesma pergunta', () => {
  const dados = new Map();
  const mem = criarMemoria({ app: 'paulus', armazenamento: { getItem: (k) => dados.get(k) ?? null, setItem: (k, v) => dados.set(k, v), removeItem: (k) => dados.delete(k) } });
  mem.guardarResposta({ tipo: 'ia', pergunta: 'quem tem direito ao BPC?', texto: 'Idoso com 65 anos ou pessoa com deficiência, com renda per capita baixa, inscrita no CadÚnico.', fontes: [], docs: [] });
  mem.guardarResposta({ tipo: 'ia', pergunta: 'o que é o PAIF?', texto: 'Serviço de proteção e atendimento integral à família, ofertado no CRAS.', fontes: [], docs: [] });
  assert.ok(mem.recentePara('quem tem direito ao BPC'));
  assert.equal(mem.recentePara('como inscrever pessoa no CadÚnico?'), null);
  assert.equal(mem.recentePara('renda per capita da pessoa idosa'), null);
});

test('telefone de outra unidade não herda o CRAS anterior', async () => {
  Paulus.init({ app: 'paulus', conhecimento: [], memoria: false });
  await Paulus.perguntar('onde fica o CRAS São Francisco?');
  const r = await Paulus.perguntar('qual o telefone do HGR?');
  assert.doesNotMatch(r.texto, /CRAS Pintolândia/);
});

test('"quais os prazos?" sem assunto pergunta de quê', async () => {
  Paulus.init({ app: 'paulus', conhecimento: [], memoria: false });
  const r = await Paulus.perguntar('quais os prazos?');
  assert.equal(r.tipo, 'sem_resposta');
  assert.match(r.texto, /De qual assunto/);
});

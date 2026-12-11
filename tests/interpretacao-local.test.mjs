// Interpretação local: chat, fala do dia a dia, erro de digitação, tipo de pedido, sinais, ambiguidade e texto sem sentido.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { limparChat, interpretarLocal, semSentido, tipoDePedido, sinaisDoTexto, ambiguidadesDe, consultaLocal, termosLocais, dicaLocal, respostaSemSentido } from '../shared/interpretacao-local.mjs';

test('chat e ditado viram forma completa', () => {
  assert.equal(limparChat('vc pq n quer ir?'), 'voce porque nao quer ir?'.replace('?', ''));
  assert.match(limparChat('cad unico da bolça'), /cadunico da bolsa/);
  assert.equal(limparChat('oq faço'), 'o que faco');
  assert.equal(limparChat(''), '');
});

test('fala do dia a dia acrescenta termos da norma, sem trocar o que a pessoa disse', () => {
  const r = interpretarLocal('o bolsa caiu pra vizinha, oq faço?');
  for (const t of ['bloqueio', 'suspensao', 'cancelamento']) assert.ok(r.termos.includes(t), t);
  assert.equal(r.tipo, 'procedimento');
  assert.ok(r.sentidos.length >= 1);
  assert.ok(!r.termos.includes('bolsa'), 'não repete o que já foi dito');
  assert.match(interpretarLocal('tem uma familia passando fome').termos.join(' '), /beneficio eventual/);
});

test('exige a substância: "usa o CRAS" não é droga, "usa crack" é', () => {
  assert.equal(interpretarLocal('usa o CRAS').termos.length, 0);
  assert.match(interpretarLocal('meu filho usa crack').termos.join(' '), /caps ad/);
  assert.equal(interpretarLocal('o bebê bebe muito leite').termos.length, 0);
});

test('erro de digitação vira o termo técnico mais próximo', () => {
  const r = interpretarLocal('condicionalidadi do benefisio');
  assert.ok(/condicionalidade/.test(r.limpo) && /beneficio/.test(r.limpo));
  assert.match(consultaLocal('condicionalidadi do benefisio'), /condicionalidade/);
  assert.match(termosLocais('acolhimeto de adolescente'), /|/);
});

test('tipo de pedido: ordem das regras', () => {
  assert.equal(tipoDePedido('quanto tempo dura o beneficio').tipo, 'prazo');
  assert.equal(tipoDePedido('quem tem direito ao bpc').tipo, 'direito');
  assert.equal(tipoDePedido('qual o telefone do cras').tipo, 'localizacao');
  assert.equal(tipoDePedido('qual a diferenca entre cras e creas').tipo, 'comparacao');
  assert.equal(tipoDePedido('o que e o paif').tipo, 'definicao');
  assert.equal(tipoDePedido('bom dia').tipo, '');
});

test('sinais: negação, condição, urgência, sujeito', () => {
  const s = sinaisDoTexto(limparChat('se ela recusar o beneficio, o que faço? é urgente, ela é idosa'));
  assert.ok(s.negacoes.length >= 1 && s.condicionais.length >= 1 && s.urgencia);
  assert.ok(s.sujeitos.includes('idoso'));
});

test('palavra com dois sentidos só pede esclarecimento quando a conversa não resolve', () => {
  assert.equal(ambiguidadesDe('quanto tempo dura o beneficio', [], null)[0].palavra, 'benefício');
  assert.equal(ambiguidadesDe('quanto tempo dura o beneficio do bpc', [], null).length, 0);
  assert.equal(ambiguidadesDe('quanto tempo dura o beneficio', [{ papel: 'usuario', texto: 'falei do bolsa familia' }], null).length, 0);
});

test('texto sem significado', () => {
  for (const t of ['asdfgh', 'kkkkkkk', '???', '', 'qwerty']) assert.ok(semSentido(t), JSON.stringify(t));
  for (const t of ['rua', 'casa quase', 'CRAS', 'BPC', '123', '👍', 'como orientar uma família?']) assert.equal(semSentido(t), '', JSON.stringify(t));
  assert.equal(consultaLocal('asdfgh'), '');
  assert.equal(dicaLocal('asdfgh'), '');
  assert.match(respostaSemSentido(), /Não consegui entender/);
});

test('dica para a IA é curta e cita o que mudaria a resposta', () => {
  const d = dicaLocal('se ela recusar o beneficio, o que faço?');
  assert.ok(d.length <= 420);
  assert.match(d, /PASSO A PASSO/);
  assert.match(d, /condição/);
  assert.match(d, /benefício/);
});

test('ligações: cliente e Worker usam o módulo, e o filtro de sem sentido vem depois do de dados pessoais', () => {
  const c = readFileSync(new URL('../client/paulus.mjs', import.meta.url), 'utf8');
  const w = readFileSync(new URL('../worker/handler.mjs', import.meta.url), 'utf8');
  assert.match(c, /interpretacao-local\.mjs/);
  assert.match(w, /interpretacao-local\.mjs/);
  assert.ok(c.indexOf('semSentido(t)') > c.indexOf("tipo: 'bloqueio', texto: avisoPessoalNoIdioma"));
  assert.ok(w.indexOf('semSentido(pergunta)') > w.indexOf('detectarCrise(pergunta)'));
  assert.ok(w.indexOf('semSentido(pergunta)') > w.indexOf('temDadoPessoal(pergunta)'));
  assert.match(w, /temAnexo/);
});

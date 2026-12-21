import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ptCriarLexico, ptPedidoDePalavra, ptResponderPalavra } from '../shared/portugues.mjs';
import Paulus from '../client/paulus.mjs';

const ler = (n) => readFileSync(new URL('../vendor/spell/' + n, import.meta.url), 'utf8');
const dicionario = { aff: ler('pt.aff'), dic: ler('pt.dic') };
const lex = ptCriarLexico(dicionario.aff, dicionario.dic);
const lemas = (w) => lex.origens(w).map((o) => o.lema);

test('português: volta da forma flexionada à palavra de origem', () => {
  for (const [forma, lema] of [['fizeram', 'fazer'], ['perdi', 'perder'], ['cortaram', 'cortar'], ['trouxe', 'trazer'], ['cidadãos', 'cidadão'],
    ['refizeram', 'refazer'], ['encaminhá-lo', 'encaminhar'], ['mudou-se', 'mudar']]) assert.ok(lemas(forma).includes(lema), forma + ': ' + lemas(forma));
  assert.deepEqual(lemas('fui'), ['ser', 'ir']);
  assert.deepEqual(lemas('vou'), ['ir']);
  assert.deepEqual(lemas('xyzabc'), []);
});

test('português: correção de acento e de som, sem mexer no que está certo', () => {
  assert.ok(lex.corrigir('criansa').some((c) => c.palavra === 'criança'));
  assert.ok(lex.corrigir('asistencia').some((c) => c.palavra === 'assistência'));
  assert.ok(lex.corrigir('excessão').some((c) => c.palavra === 'exceção'));
  assert.deepEqual(lex.corrigir('conselho'), []);
  const e = lex.entender('as criansas perdi o beneficio');
  assert.deepEqual(e.correcoes, [{ de: 'criansas', para: 'crianças' }]);
  assert.ok(e.termos.includes('perder'));
  for (const [errada, certa] of [['compareseu', 'compareceu'], ['fasso', 'faço'], ['enserrar', 'encerrar'], ['acolhimeto', 'acolhimento'], ['institusional', 'institucional']])
    assert.deepEqual(lex.entender(errada).correcoes, [{ de: errada, para: certa }]);
  assert.deepEqual(lex.entender('o whatsapp da Kauane').correcoes, []);
});

test('português: perguntas sobre uma palavra', () => {
  assert.equal(ptPedidoDePalavra('De que verbo vem fizeram?').palavra, 'fizeram');
  assert.equal(ptPedidoDePalavra('Como se escreve excessão?').tipo, 'escrita');
  assert.equal(ptPedidoDePalavra('a palavra "acolhida" existe?').tipo, 'existe');
  for (const t of ['como se escreve um ofício?', 'como se escreve obrigado em inglês?', 'o que significa PAIF?', 'existe prazo para recurso?']) assert.equal(ptPedidoDePalavra(t), null, t);
  assert.match(ptResponderPalavra(ptPedidoDePalavra('qual o infinitivo de fizeram'), lex).texto, /verbo fazer/);
  assert.match(ptResponderPalavra(ptPedidoDePalavra('como se escreve excessão'), lex).texto, /exceção/);
});

test('português no chat: responde sem IA; desligado, não carrega o dicionário', async () => {
  let cargas = 0;
  Paulus.init({ app: 'paulus', memoria: false, lexico: () => { cargas++; return dicionario; } });
  const r = await Paulus.perguntar('de que verbo vem trouxeram?');
  assert.equal(r.tipo, 'portugues');
  assert.match(r.texto, /trazer/);
  await Paulus.perguntar('como se escreve criansa?');
  assert.equal(cargas, 1);
  Paulus.init({ app: 'paulus', memoria: false, portugues: false, lexico: () => { cargas++; return dicionario; } });
  assert.notEqual((await Paulus.perguntar('de que verbo vem trouxeram?')).tipo, 'portugues');
  assert.equal(cargas, 1);
});

test('português no chat sem IA: palavra errada é lida e a busca avisa como entendeu', async () => {
  const conhecimento = JSON.parse(readFileSync(new URL('../assets/conhecimento.json', import.meta.url), 'utf8'));
  Paulus.init({ app: 'paulus', memoria: false, conhecimento, lexico: () => dicionario, boaVistaLocal: false });
  const r = await Paulus.perguntar('eles perderam o beneficiu, podem recorer?');
  assert.equal(r.tipo, 'norma');
  assert.match(r.avisos[0], /“recorer” como “recorrer”/);
});

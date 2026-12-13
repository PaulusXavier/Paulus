// Ordens em português para o mapa 3D: o interpretador é puro (shared/mapa-ordens.mjs) e o mapa montado precisa trazê-lo embutido.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { interpretarOrdem, pareceOrdemDoMapa, EXEMPLOS_ORDENS } from '../shared/mapa-ordens.mjs';
import { instalarOrdensNoGabarito, ORDENS_MARCA } from '../scripts/montar-mapa-boa-vista.mjs';

const ctx = {
  bairros: [{ id: 'b1', nome: 'Centro' }, { id: 'b2', nome: 'São Francisco' }, { id: 'b3', nome: 'Pintolândia' }, { id: 'b4', nome: 'Trinta e Um de Março' }],
  camadas: [{ id: 'pop', nome: 'População', curto: 'moradores' }]
};
const acoes = (t) => interpretarOrdem(t, ctx).acoes;

test('camada, destaque e bairro', () => {
  assert.deepEqual(acoes('mostre a população'), [{ a: 'camada', id: 'pop' }]);
  assert.deepEqual(acoes('destaque as escolas'), [{ a: 'destaque', q: 'escolas' }]);
  assert.deepEqual(acoes('vá para o Centro'), [{ a: 'bairro', id: 'b1' }]);
  assert.deepEqual(acoes('vá para o 31 de março'), [{ a: 'bairro', id: 'b4' }]);
});
test('ranking', () => {
  const r = acoes('quais os 3 bairros com mais idosos');
  assert.deepEqual(r[0], { a: 'camada', id: 'i60' });
  assert.deepEqual(r[1], { a: 'ranking', n: 3, dir: 'maior' });
});
test('várias ordens na mesma frase', () => {
  assert.deepEqual(acoes('ligue os números e esconda os nomes'), [{ a: 'alternar', que: 'numeros', estado: true }, { a: 'alternar', que: 'rotulos', estado: false }]);
  assert.deepEqual(acoes('limpe o destaque e vista de cima'), [{ a: 'limpar_destaque' }, { a: 'vista', nome: 'de cima' }]);
  assert.deepEqual(acoes('remova o destaque dos CRAS e mostre a população'), [{ a: 'limpar_destaque' }, { a: 'camada', id: 'pop' }]);
});
test('câmera', () => {
  assert.deepEqual(acoes('gire 90 graus para a esquerda'), [{ a: 'giro', graus: -90 }]);
  assert.deepEqual(acoes('altura 40%'), [{ a: 'altura', pct: 40 }]);
  assert.equal(acoes('aproxime')[0].a, 'zoom');
});
test('bairro com grafia aproximada e bairro inexistente', () => {
  const r = acoes('vá para o Pintolandya');
  assert.equal(r[0].id, 'b3'); assert.equal(r[0].aprox, true);
  assert.equal(acoes('vá para o Xyzwvutsr')[0].a, 'erro');
});
test('o que não é ordem sobra, e perguntas de conhecimento não viram ordem', () => {
  const r = interpretarOrdem('blá blá', ctx);
  assert.equal(r.entendeu, false); assert.deepEqual(r.sobrou, ['bla bla']);
  assert.equal(interpretarOrdem('como funciona o CRAS?', ctx).entendeu, false);
  assert.equal(pareceOrdemDoMapa('como funciona o CRAS?'), false);
  assert.equal(pareceOrdemDoMapa('destaque as escolas'), true);
  assert.equal(pareceOrdemDoMapa('bom dia'), false);
});
test('a lista de exemplos é entendida', () => {
  EXEMPLOS_ORDENS.forEach((e) => assert.ok(interpretarOrdem(e, ctx).entendeu || /centro|tabela/i.test(e), e));
});
test('só devolve ações da lista fechada', () => {
  const OK = new Set(['camada', 'destaque', 'limpar_destaque', 'bairro', 'aba', 'alternar', 'vista', 'zoom', 'giro', 'panorama', 'altura', 'reiniciar', 'imagem', 'ranking', 'apresentar', 'cena', 'roteiro_auto', 'erro']);
  ['<script>alert(1)</script>', 'mostre a população; reinicie; salve a imagem', 'apresente', 'próxima cena'].forEach((t) => interpretarOrdem(t, ctx).acoes.forEach((x) => assert.ok(OK.has(x.a), t)));
});
test('ordens de cenas e apresentação', () => {
  assert.deepEqual(acoes('apresente'), [{ a: 'apresentar', estado: true }]);
  assert.deepEqual(acoes('saia da apresentação'), [{ a: 'apresentar', estado: false }]);
  assert.deepEqual(acoes('próxima cena'), [{ a: 'cena', passo: 1 }]);
  assert.deepEqual(acoes('cena anterior'), [{ a: 'cena', passo: -1 }]);
  assert.deepEqual(acoes('vá para a cena 3'), [{ a: 'cena', ir: 3 }]);
  assert.deepEqual(acoes('salve esta cena'), [{ a: 'cena_salvar' }]);
  assert.deepEqual(acoes('monte o roteiro automático'), [{ a: 'roteiro_auto' }]);
  ['salve esta cena', 'monte o roteiro automático', 'vá para a cena 2'].forEach((t) => assert.equal(pareceOrdemDoMapa(t), true, t));
});
test('o mapa montado traz as cenas, a apresentação e a aba Cenas', () => {
  const h = readFileSync(new URL('../modelos/mapa-boa-vista-3d-didatico-v1.html', import.meta.url), 'utf8');
  ['id="aba-cenas"', 'id="apres"', 'id="bApres"', 'id="apProx"', 'id="apAnt"', 'id="apSai"', 'window.cenasMapa', 'function htmlCenas', 'else if (aba === "cenas") htmlCenas(c);'].forEach((t) => assert.ok(h.includes(t), t));
  assert.ok(!h.includes('/*__CENAS__*/\n') && !/^\/\*__ORDENS__\*\/$/m.test(h), 'marcador sem trocar');
});
test('o mapa montado traz o interpretador e a caixa Ordem', () => {
  const h = readFileSync(new URL('../modelos/mapa-boa-vista-3d-didatico-v1.html', import.meta.url), 'utf8');
  assert.ok(h.includes('id="ordemQ"') && h.includes('function interpretarOrdem') && h.includes('window.ordemMapa'));
  assert.ok(!/\bexport (?:function|const)\b/.test(h), 'sobrou "export" no script do mapa');
});
test('instalar no gabarito é idempotente', () => {
  const g = '<style>a{}</style><button class="topbtn so-cel" id="bDestAbrir">x</button><script>\nrequestAnimationFrame(laco);\n</script>';
  const a = instalarOrdensNoGabarito(g);
  assert.ok(a.includes(ORDENS_MARCA) && a.includes('id="ordem"'));
  assert.equal(instalarOrdensNoGabarito(a), a);
});

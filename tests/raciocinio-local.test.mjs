import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { raciocinioLocalResponder as R } from '../shared/raciocinio-local.mjs';
import { juntar } from '../scripts/build.mjs';

const hoje = new Date(2026, 11, 20, 21, 30);
const txt = (q, o) => { const r = R(q, Object.assign({ hoje }, o || {})); return r ? r.texto : null; };

test('estatística de uma lista: desvio padrão populacional e amostral, conferidos à mão', () => {
  const t = txt('qual o desvio padrão de 2, 4, 4, 4, 5, 5, 7, 9');
  assert.match(t, /populacional\*\* = √\(32 ÷ 8\) = √4 = \*\*2\*\*/);
  assert.match(t, /amostral\*\* = √\(32 ÷ 7\)[^\n]*\*\*2,1381\*\*/);
  assert.match(txt('variância de 10, 12, 23 e 23'), /\*\*36,5\*\*/);
  assert.match(txt('moda de 1, 2, 2, 3'), /Moda: 2/);
  assert.match(txt('moda de 1, 2, 3'), /não há moda/);
  assert.match(txt('amplitude de 4, 9, 1'), /\*\*8\*\*/);
  assert.equal(txt('o que é desvio padrão'), null);
});

test('silogismo: válido, inversão que não se segue, figura 2 e o que não reconhece', () => {
  assert.match(txt('se todo A é B e todo B é C, todo A é C?'), /Barbara[\s\S]*é válida/);
  assert.match(txt('todo gato é mamífero, todo mamífero é animal. Então todo animal é gato?'), /NÃO se segue[\s\S]*Todo gato é animal/);
  assert.match(txt('nenhum peixe é mamífero e todo golfinho é mamífero, então nenhum golfinho é peixe?'), /Cesare[\s\S]*é válida/);
  assert.equal(txt('algum A é B e algum B é C, então algum A é C?'), null);   // duas particulares: nada se conclui, deixa para o fluxo normal
});

test('idades, encontro, etiquetas, hora e dia', () => {
  assert.match(txt('um pai tem 40 anos e o filho 10, em quantos anos o pai terá o dobro da idade do filho'), /x = 20 ÷ 1 = \*\*20\*\*[\s\S]*60 = 2 × 30/);
  assert.match(txt('a mãe tem 40 anos e a filha 12, em quantos anos a mãe terá o triplo'), /x = 4 ÷ 2 = \*\*2\*\*[\s\S]*46 = 3 × 14|42 = 3 × 14/);
  assert.match(txt('o pai tem 50 anos e o filho 40, em quantos anos terá o dobro'), /já passou/);
  assert.match(txt('dois trens partem de cidades a 300 km, a 60 e 90 km/h, quando se encontram'), /\*\*2 h\*\*[\s\S]*120 km[\s\S]*180 km/);
  assert.match(txt('um carro a 90 km/h alcança outro a 60 km/h que está 30 km à frente, quando o alcança'), /Alcance[\s\S]*\*\*1 h\*\*/);
  assert.match(txt('tenho 3 caixas com etiquetas trocadas, como acerto abrindo uma só'), /rotulada "A\+B"/);
  assert.equal(txt('que horas são?'), 'Agora são **21:30** (relógio deste aparelho), domingo, 20 de dezembro de 2026.');
  assert.match(txt('que dia é hoje'), /domingo, 20 de dezembro de 2026/);
  assert.match(txt('quem é você e o que você sabe fazer'), /sem internet e sem IA/);
});

test('seguimento de conta troca só a taxa e precisa da conta anterior', () => {
  const calcular = (s) => ({ ok: s });
  const r = R('e 20%?', { ultimaConta: 'quanto é 15% de 480', calcular });
  assert.equal(r.seguimento.reescrita, 'quanto é 20% de 480');
  assert.equal(R('e 20%?', { calcular }), null);
  assert.equal(R('e 20%?', { ultimaConta: 'qual a capital', calcular }), null);
});

// integração: o chat inteiro, sem rede e sem base
function cliente() {
  const sandbox = { self: {}, fetch: async () => { throw new Error('sem rede'); }, TextDecoder, AbortController, setTimeout, clearTimeout, navigator: { onLine: false } };
  vm.runInNewContext(juntar(), sandbox);
  const P = sandbox.self.Paulus; P.init({ app: 'argo', endpoint: 'https://x.workers.dev', minIntervaloMs: 0, conhecimento: [] });
  return P;
}
test('no chat: desvio padrão não vira "sequência"; "e 20%?" refaz a conta; ajuste de estilo não vira psicologia', async () => {
  const P = cliente();
  const a = await P.perguntar('qual o desvio padrão de 2, 4, 4, 4, 5, 5, 7, 9');
  assert.equal(a.tipo, 'logica'); assert.match(a.texto, /Desvio padrão/); assert.doesNotMatch(a.texto, /Sequência/);
  await P.perguntar('quanto é 15% de 480');
  const b = await P.perguntar('e 20%?');
  assert.match(b.texto, /20% de 480 = 96/);
  const c = await P.perguntar('explica de novo mais simples');
  assert.notEqual(c.tipo, 'psicologia');
});

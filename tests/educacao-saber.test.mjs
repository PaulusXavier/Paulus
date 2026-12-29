import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { montarBase } from '../scripts/build-knowledge.mjs';
import { juntar } from '../scripts/build.mjs';
import { respostaDeBoaVista } from '../shared/boa-vista-saber.mjs';

const base = montarBase();
function montar() {
  const sandbox = { self: {}, fetch: async () => { throw new Error('sem rede'); }, TextDecoder, AbortController, setTimeout, clearTimeout, navigator: { onLine: true } };
  vm.runInNewContext(juntar(), sandbox);
  sandbox.self.Paulus.init({ app: 'paulus', conhecimento: base });
  return sandbox.self.Paulus;
}

for (const [pergunta, esperado] of [
  ['qual o endereço da SMEC?', /Penha Brasil, 705/],
  ['onde fica a SEED?', /Centro Cívico, 550/],
  ['telefone central de matrícula municipal', /0800 280 3536/],
  ['quando é a matrícula na creche em Boa Vista?', /5 a 15\/01\/2027/],
  ['quais as prioridades para vaga em creche?', /deficiência ou autismo/],
  ['quando é a matrícula da pré-escola municipal?', /2 a 7\/01\/2027/],
  ['quando começa a matrícula na rede estadual 2027?', /4\/01\/2027/],
  ['documentos para matrícula na escola estadual', /comprovante de residência/],
  ['quando começam as aulas da rede estadual em 2027?', /1º de fevereiro/],
  ['onde fica o atendimento para aluno surdo?', /Santos Dumont, 439/]
]) {
  test('educação sem IA: ' + pergunta, async () => {
    const r = await montar().perguntar(pergunta);
    assert.match(String(r.texto), esperado);
  });
}

test('a palavra "central" sozinha não escolhe unidade, e o nome completo continua valendo', async () => {
  assert.doesNotMatch(String((await montar().perguntar('telefone central de matrícula municipal')).texto), /Flagrantes/);
  assert.match(String(respostaDeBoaVista('telefone da central de flagrantes', { base, extras: {} }).texto), /98400-2659/);
});

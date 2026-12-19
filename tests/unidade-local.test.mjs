// Unidades de Boa Vista no aparelho (v0.99.0): endereço pelo nome, categoria no bairro e o que o diretório NÃO sabe (telefone, horário, território).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { respostaDeUnidade, respostaDeContagem } from '../shared/resposta-local.mjs';

const r = (q) => respostaDeUnidade(q);

test('endereço pelo nome da unidade', () => {
  assert.match(r('onde fica o CRAS Cristiana').texto, /CRAS Cristiana Vicente Nunes.*Rua Santo Agostinho, 193/);
  assert.match(r('qual o endereço do abrigo feminino').texto, /Abrigo Feminino.*Rio Anauá, 78/);
  assert.match(r('como chegar no CRAS Nova Cidade').texto, /Rua Curitiba, 336/);
  assert.ok(r('onde fica o CRAS Cristiana').fontes.length);
});

test('categoria no bairro, com o que existe e só isso', () => {
  assert.match(r('tem alguma UBS no Asa Branca').texto, /No bairro \*\*Asa Branca\*\* há 1 UBS[\s\S]*UBS Asa Branca/);
  assert.match(r('qual CRAS no bairro Centenário').texto, /CRAS Cristiana Vicente Nunes/);
});

test('"onde ficam os CRAS" lista com endereço; telefone e horário: diz que o diretório não traz', () => {
  const t = r('onde ficam os CRAS').texto;
  assert.match(t, /8 CRAS/); assert.match(t, /CRAS Cauamé.*Carlos Pereira de Melo/);
  const c = r('telefone do CREAS').texto;
  assert.match(c, /CREAS Centenário/); assert.match(c, /não traz telefone nem horário/);
  assert.match(r('horário do CAPS').texto, /CAPS III/);
});

test('território não é inventado: "qual CRAS atende o bairro" avisa e não escolhe um', () => {
  const t = r('qual CRAS atende o bairro Caimbé').texto;
  assert.match(t, /não traz qual CRAS atende cada bairro/); assert.match(t, /Não estimei qual é o mais perto/);
  const c = r('qual CRAS atende o bairro Centenário').texto;
  assert.match(c, /Atenção: o diretório não traz o território/);
});

test('o que não é daqui segue o fluxo: nome que não existe, conselho tutelar, caso, contagem, outra cidade, conversa', () => {
  for (const q of ['onde fica o CRAS Fantasma', 'onde fica o conselho tutelar', 'posso encaminhar meu caso para o CREAS onde fica', 'quantos CRAS tem em Boa Vista', 'onde fica o CRAS em Pacaraima', 'bom dia', 'o que é o PAIF', 'telefone da vizinha']) assert.equal(r(q), null, q);
  assert.ok(respostaDeContagem('quantos CRAS tem em Boa Vista'));
});

test('ligação: o navegador (sem IA) chama respostaDeUnidade; o Worker segue com a consulta direta das fichas, que tem telefone', () => {
  const ler = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
  assert.doesNotMatch(ler('worker/handler.mjs'), /respostaDeUnidade/);
  assert.match(ler('client/paulus.mjs'), /respostaDeUnidade\(t\)/);
});

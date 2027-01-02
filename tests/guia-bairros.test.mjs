import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { respostaDeBalcao, continuacaoDeBalcao } from '../shared/guia-bairros.mjs';
import { bvFichasDaBase } from '../shared/boa-vista-saber.mjs';
const base = JSON.parse(readFileSync(new URL('../assets/conhecimento.json', import.meta.url), 'utf8'));
const r = (q) => respostaDeBalcao(q, bvFichasDaBase(base), base);
test('pedidos de balcão vão para a unidade certa', () => {
  assert.match(r('onde tiro o RG?').texto, /Identifica/);
  assert.match(r('defensoria pública').texto, /Defensoria Pública Estadual/);
  assert.match(r('delegacia da mulher').texto, /Mulher/);
  assert.match(r('creche no Nova Cidade').texto, /Nova Cidade/);
  assert.doesNotMatch(r('maternidade').texto, /9999-0000/);
  const j = r('qual o CRAS do Centenario e o conselho tutelar?').texto;
  assert.match(j, /Cristiana/); assert.match(j, /Conselho Tutelar II/);
});
test('assunto a mais não é capturado', () => {
  assert.equal(r('a defensoria pode representar o pai na guarda?'), null);
  assert.equal(r('como melhorar a frequência da escola no Buritis?'), null);
  assert.equal(r('mulher no Caimbé'), null);
});
test('continuação usa a pergunta anterior', () => {
  assert.equal(continuacaoDeBalcao('e no Buritis?', { pergunta: 'qual a UBS do Centenário?', texto: '' }).pergunta, 'qual a ubs do buritis');
  assert.match(continuacaoDeBalcao('e o telefone?', { pergunta: 'x', texto: '**UBS A**\n- Endereço: Rua B' }).resposta, /não há cadastro/);
});
test('jeitos diferentes de perguntar, grafias do bairro e rede completa', () => {
  assert.match(r('moro no Pricumã, qual é meu CRAS?').texto, /Cristiana/);
  assert.match(r('moro no Aparecida, qual é meu CRAS?').texto, /São Francisco/);
  assert.match(r('qual o CRAS do Nossa Senhora da Aparecida?').texto, /São Francisco/);
  const rede = r('para onde encaminho quem mora no Pricumã?').texto;
  for (const x of [/CRAS Cristiana/, /CREAS/, /UBS Pricumã/, /Conselho Tutelar/, /Distrito Policial/, /CAPS/]) assert.match(rede, x);
  assert.equal(r('como o CRAS do Buritis deve fazer a busca ativa?'), null);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../console/console.js', import.meta.url), 'utf8');
const pedidoWeb = new Function(src.split('// >>> pedido-web')[1].split('// <<< pedido-web')[0].replace(/^[^\n]*\n/, '') + 'return pedidoWeb;')();

test('pedido com "internet" vira pesquisa na web', () => {
  const casos = {
    'pesquise na internet sobre o calendário do Bolsa Família': 'o calendário do Bolsa Família',
    'Paulus, procura no google preço da passagem para Manaus': 'preço da passagem para Manaus',
    'você pode buscar na web editais do CFP?': 'editais do CFP',
    'faça uma pesquisa na internet sobre Operação Acolhida': 'Operação Acolhida',
    'pesquisa online concurso em Roraima, por favor': 'concurso em Roraima',
    'pesquise isso na internet': 'isso',
    'me pesquisa na internet o valor do BPC': 'o valor do BPC'
  };
  for (const [q, r] of Object.entries(casos)) assert.equal(pedidoWeb(q), r, q);
});
test('sem pedido explícito, nada vai para a web', () => {
  for (const q of ['buscar maria no cadastro', 'procure a norma do PAIF', 'como pesquisar na internet com segurança?', 'abrir google', 'o que é internet?'])
    assert.equal(pedidoWeb(q), null, q);
});

const pareceNome = new Function(src.split('// >>> parece-nome')[1].split('// <<< parece-nome')[0].replace(/^[^\n]*\n/, '') + 'return pareceNome;')();
test('nome de pessoa pede confirmação; lugar e programa não', () => {
  for (const q of ['Maria Aparecida Souza', 'Paulo Luã Olivera Xavier', 'endereço de João da Silva']) assert.ok(pareceNome(q), q);
  for (const q of ['CRAS em Boa Vista', 'calendário do Bolsa Família', 'Conselho Tutelar de Boa Vista Roraima', 'Operação Acolhida', 'editais do CFP']) assert.ok(!pareceNome(q), q);
});
test('sinal solto antes da frase não vai para a busca', () => {
  assert.equal(pedidoWeb('Procure ´por CRAS em Boa Vista na internet'), 'CRAS em Boa Vista');
});

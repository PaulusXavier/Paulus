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
    'pesquise isso na internet': 'isso'
  };
  for (const [q, r] of Object.entries(casos)) assert.equal(pedidoWeb(q), r, q);
});
test('sem pedido explícito, nada vai para a web', () => {
  for (const q of ['buscar maria no cadastro', 'procure a norma do PAIF', 'como pesquisar na internet com segurança?', 'abrir google', 'o que é internet?'])
    assert.equal(pedidoWeb(q), null, q);
});

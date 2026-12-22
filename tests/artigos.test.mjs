import test from 'node:test';
import assert from 'node:assert/strict';
import '../console/artigos.js';
const A = globalThis.PaulusArtigos;

test('artigos: entende o pedido e o assunto', () => {
  assert.deepEqual(A.interpretar('buscar artigos sobre ansiedade em adolescentes'), { assunto: 'ansiedade em adolescentes', scielo: false });
  assert.deepEqual(A.interpretar('procure artigos científicos de violência doméstica no SciELO'), { assunto: 'violência doméstica', scielo: true });
  assert.deepEqual(A.interpretar('pesquisar luto infantil no scielo'), { assunto: 'luto infantil', scielo: true });
  assert.deepEqual(A.interpretar('/artigos CRAS e PAIF'), { assunto: 'CRAS e PAIF', scielo: false });
});

test('artigos: não toma o lugar de perguntas sobre artigos de lei', () => {
  for (const t of ['o que diz o artigo 5 da LOAS?', 'buscar artigo 23 do ECA', 'quais artigos da LOAS falam de benefício', 'abrir scielo', 'como escrever um artigo científico']) assert.equal(A.interpretar(t), null, t);
});

test('artigos: monta o endereço e lê a resposta', async () => {
  assert.match(A.endereco('a b', true), /query\.bibliographic=a%20b&filter=type:journal-article,prefix:10\.1590&/);
  let pedido;
  const r = await A.buscar('x', false, async (u) => { pedido = u; return { ok: true, json: async () => ({ message: { items: [{ DOI: '10.1590/abc', title: ['Um <i>título</i> &amp; tal'], author: [{ given: 'Ana', family: 'Silva' }], 'container-title': ['Revista'], issued: { 'date-parts': [[2024]] } }, { title: ['sem doi'] }] } }) }; });
  assert.ok(pedido.startsWith('https://api.crossref.org/works?'));
  assert.deepEqual(r, [{ titulo: 'Um título & tal', autores: 'Ana Silva', revista: 'Revista', ano: '2024', url: 'https://doi.org/10.1590/abc' }]);
  await assert.rejects(A.buscar('x', false, async () => ({ ok: false, status: 429 })));
});

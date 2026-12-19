import test from 'node:test';
import assert from 'node:assert/strict';
import { pdfChatLer, pdfChatMenuTexto } from '../shared/pdf-chat.mjs';
import { montarPedidoCentral, CENTRAL_PDF_GRUPOS, CENTRAL_PDF_FERRAMENTAS } from '../shared/pdf-central-local.mjs';
const p = { temArquivo: true, nPdfs: 1, nWords: 0 }, w = { temArquivo: true, nPdfs: 0, nWords: 1 }, p2 = { temArquivo: true, nPdfs: 2, nWords: 0 };
const casos = [
  ['ferramentas de pdf', p, { menu: true }],
  ['o que posso fazer com este pdf?', p, { menu: true }],
  ['converter o pdf em word', p, { id: 'pdfWord' }],
  ['pdf para docx', p, { id: 'pdfWord' }],
  ['converter docx para pdf', w, { id: 'wordPdf' }],
  ['salvar este word como pdf', w, { id: 'wordPdf' }],
  ['mudar o título do pdf para Relatório Anual e o autor para Paulo Xavier', p, { id: 'metadados', valores: { titulo: 'Relatório Anual', autor: 'Paulo Xavier' } }],
  ['alterar o autor para Paulo', p, { id: 'metadados', valores: { autor: 'Paulo' } }],
  ['extrair as páginas que contêm contrato ou prazo', p, { id: 'paginasTermo', valores: { termos: 'contrato, prazo', modo: 'extrair' } }],
  ['remover as páginas que contêm CPF', p, { id: 'paginasTermo', valores: { termos: 'CPF', modo: 'remover' } }],
  ['destacar as palavras contrato e prazo', p, { id: 'destacar', valores: { termos: 'contrato, prazo' } }],
  ['o que o pdf diz sobre aluguel', p, { id: 'trechos', valores: { termo: 'aluguel' } }],
  ['em quais páginas aparece multa?', p, { id: 'buscar', valores: { termo: 'multa' } }],
  ['levar a página 5 para o fim', p, { id: 'mover', valores: { pagina: '5', destino: 'fim' } }],
  ['mover a página 2 para depois da página 7', p, { id: 'mover', valores: { pagina: '2', destino: 'depois', ref: '7' } }],
  ['o que mudou entre os dois pdfs', p2, { id: 'comparar' }],
  ['organizar as páginas com miniaturas', p, { id: 'organizar', abrir: true }],
  ['como converter pdf em word?', p, null],
  ['oi', p, null]
];
for (const [t, cx, esp] of casos) test(t, () => {
  const r = pdfChatLer(t, cx);
  if (!esp) return assert.equal(r, null);
  for (const k of Object.keys(esp)) assert.deepEqual(r[k], esp[k], t);
  if (r.id && !r.abrir) assert.ok(!montarPedidoCentral(r.id, r.valores, { total: 10, nArquivos: cx.nPdfs + cx.nWords, nPdfs: cx.nPdfs, nWords: cx.nWords }).erro);
});
test('menu lista grupos', () => assert.match(pdfChatMenuTexto(CENTRAL_PDF_GRUPOS, CENTRAL_PDF_FERRAMENTAS), /Organizar páginas:.*Unir PDFs/));

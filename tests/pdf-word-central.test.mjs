// Central de PDF do console: PDF → Word e Word → PDF (shared/pdf-word.mjs ligado por shared/pdf-mais.mjs e shared/pdf-central-local.mjs).
// Roda de verdade com pdf-lib, pdf.js e JSZip de vendor/.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { carregarPDFLib } from './pdflib-carregar.mjs';
import { CENTRAL_PDF_FERRAMENTAS, ferramentaDaCentral, montarPedidoCentral, sugestoesDaCentral } from '../shared/pdf-central-local.mjs';
import { executarPdfMais } from '../shared/pdf-mais.mjs';

const PDFLib = carregarPDFLib();
const VENDOR = join(dirname(fileURLToPath(import.meta.url)), '..', 'vendor');
globalThis.DOMMatrix = globalThis.DOMMatrix || class DOMMatrix {};
globalThis.Path2D = globalThis.Path2D || class Path2D {};
await import(pathToFileURL(join(VENDOR, 'jszip.min.js')).href);
const JSZip = globalThis.JSZip || (globalThis.window && globalThis.window.JSZip);
const pdfjs = await import(pathToFileURL(join(VENDOR, 'pdf.min.mjs')).href);
pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(join(VENDOR, 'pdf.worker.min.mjs')).href;
const deps = { PDFLib, pdfjs, JSZip };

async function pdfDeTexto(paginas) {
  const doc = await PDFLib.PDFDocument.create(), f = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  paginas.forEach(function (linhas) {
    const pg = doc.addPage([595, 842]);
    linhas.forEach(function (l, i) { pg.drawText(l, { x: 72, y: 760 - i * 20, size: 12, font: f }); });
  });
  return new Uint8Array(await doc.save());
}

test('catálogo: PDF → Word e Word → PDF estão no grupo Converter, via mais', () => {
  ['pdfWord', 'wordPdf'].forEach(function (id) {
    const f = ferramentaDaCentral(id);
    assert.ok(f, id);
    assert.equal(f.grupo, 'converter');
    assert.equal(f.via, 'mais');
    assert.ok(CENTRAL_PDF_FERRAMENTAS.indexOf(f) >= 0);
  });
  assert.equal(ferramentaDaCentral('pdfWord').rotulo, 'PDF → Word');
  assert.equal(ferramentaDaCentral('wordPdf').rotulo, 'Word → PDF');
});

test('montarPedidoCentral: pedidos certos e conferência dos arquivos anexados', () => {
  assert.deepEqual(montarPedidoCentral('pdfWord', {}, { nArquivos: 1, nPdfs: 1, total: 3 }).pedido, { op: 'pdfParaWord' });
  assert.ok(montarPedidoCentral('pdfWord', {}, { nArquivos: 1, nPdfs: 0, nWords: 1 }).erro);
  assert.deepEqual(montarPedidoCentral('wordPdf', {}, { nArquivos: 1, nPdfs: 0, nWords: 1 }).pedido, { op: 'wordParaPdf' });
  assert.match(montarPedidoCentral('wordPdf', {}, { nArquivos: 0, nPdfs: 0, nWords: 0 }).erro, /Word/);
  assert.match(montarPedidoCentral('wordPdf', {}, { nArquivos: 1, nPdfs: 1, nWords: 0 }).erro, /\.docx/);
});

test('sugestões: Word anexado sugere Word → PDF; PDF com texto sugere PDF → Word', () => {
  assert.ok(sugestoesDaCentral({ nArquivos: 1, nPdfs: 0, nWords: 1, paginas: 0, comTexto: 0 }).some(function (s) { return s.id === 'wordPdf'; }));
  assert.ok(sugestoesDaCentral({ nArquivos: 1, nPdfs: 1, paginas: 2, comTexto: 2 }).some(function (s) { return s.id === 'pdfWord'; }));
  assert.ok(!sugestoesDaCentral({ nArquivos: 1, nPdfs: 1, paginas: 2, comTexto: 0 }).some(function (s) { return s.id === 'pdfWord'; }));
});

test('PDF → Word gera um .docx válido com o texto; Word → PDF devolve um PDF com o mesmo texto', async () => {
  const orig = await pdfDeTexto([['Relatorio Mensal do CRAS', 'O atendimento acontece de segunda a sexta.'], ['Segunda pagina com mais texto de exemplo.']]);
  const r1 = await executarPdfMais({ op: 'pdfParaWord' }, [{ nome: 'relatorio.pdf', bytes: orig }], deps);
  assert.equal(r1.ok, true, r1.texto);
  assert.equal(r1.arquivos.length, 1);
  assert.equal(r1.arquivos[0].nome, 'relatorio.docx');
  assert.match(r1.arquivos[0].tipo, /wordprocessingml/);
  const zip = await JSZip.loadAsync(r1.arquivos[0].bytes);
  const xml = await zip.file('word/document.xml').async('string');
  assert.match(xml, /Relatorio Mensal do CRAS/);
  assert.match(xml, /Segunda pagina/);

  const r2 = await executarPdfMais({ op: 'wordParaPdf' }, [{ nome: 'relatorio.docx', bytes: r1.arquivos[0].bytes }], deps);
  assert.equal(r2.ok, true, r2.texto);
  assert.equal(r2.arquivos[0].nome, 'relatorio.pdf');
  assert.equal(r2.arquivos[0].tipo, 'application/pdf');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(r2.arquivos[0].bytes), isEvalSupported: false }).promise;
  let txt = '';
  for (let i = 1; i <= doc.numPages; i++) txt += (await (await doc.getPage(i)).getTextContent()).items.map(function (it) { return it.str; }).join(' ') + ' ';
  assert.match(txt, /Relatorio Mensal do CRAS/);
  assert.match(txt, /segunda a sexta/);
  assert.match(txt, /Segunda pagina/);
});

test('erros de uso viram resposta, não exceção', async () => {
  const semZip = await executarPdfMais({ op: 'pdfParaWord' }, [{ nome: 'a.pdf', bytes: await pdfDeTexto([['texto']]) }], { PDFLib, pdfjs });
  assert.equal(semZip.ok, false);
  const naoWord = await executarPdfMais({ op: 'wordParaPdf' }, [{ nome: 'x.docx', bytes: new Uint8Array([1, 2, 3, 4, 5, 6]) }], deps);
  assert.equal(naoWord.ok, false);
  assert.match(naoWord.texto, /Word/);
  const antigo = await executarPdfMais({ op: 'wordParaPdf' }, [{ nome: 'x.doc', bytes: new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1, 2]) }], deps);
  assert.equal(antigo.ok, false);
  assert.match(antigo.texto, /\.doc/);
  const vazio = await executarPdfMais({ op: 'wordParaPdf' }, [], deps);
  assert.equal(vazio.ok, false);
  const pdfVazio = await (async function () { const d = await PDFLib.PDFDocument.create(); d.addPage([300, 300]); return new Uint8Array(await d.save()); })();
  const semTexto = await executarPdfMais({ op: 'pdfParaWord' }, [{ nome: 'v.pdf', bytes: pdfVazio }], deps);
  assert.equal(semTexto.ok, false);
  assert.match(semTexto.texto, /texto selecion/);
});

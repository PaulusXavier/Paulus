// Ferramentas extras da Central de PDF (shared/pdf-extra.mjs): roda de verdade com pdf-lib e pdf.js de vendor/.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { carregarPDFLib } from './pdflib-carregar.mjs';
import { ordemLivreto, filtrarPixels } from '../shared/pdf-extra.mjs';
import { montarPedidoCentral, buscarNaCentral } from '../shared/pdf-central-local.mjs';
import { executarPdfMais } from '../shared/pdf-mais.mjs';
import { pdfChatLer } from '../shared/pdf-chat.mjs';

const PDFLib = carregarPDFLib();
const VENDOR = join(dirname(fileURLToPath(import.meta.url)), '..', 'vendor');
globalThis.DOMMatrix = globalThis.DOMMatrix || class DOMMatrix {};
globalThis.Path2D = globalThis.Path2D || class Path2D {};
const pdfjs = await import(pathToFileURL(join(VENDOR, 'pdf.min.mjs')).href);
pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(join(VENDOR, 'pdf.worker.min.mjs')).href;
const deps = { PDFLib, pdfjs };

async function fazer(n, giro) {
  const doc = await PDFLib.PDFDocument.create(), f = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  for (let i = 1; i <= n; i++) { const pg = doc.addPage([300, 400]); pg.drawText('Conteudo ' + i, { x: 60, y: 200, size: 12, font: f }); if (giro) pg.setRotation(PDFLib.degrees(giro)); }
  return new Uint8Array(await doc.save());
}
async function textos(bytes) {
  const d = await pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise, out = [];
  for (let i = 1; i <= d.numPages; i++) out.push((await (await d.getPage(i)).getTextContent()).items.map((x) => x.str).join(' '));
  return out;
}
async function roda(id, valores, arquivos) {
  const m = montarPedidoCentral(id, valores, { total: 4, nArquivos: arquivos.length, nPdfs: arquivos.length });
  assert.ok(!m.erro, m.erro);
  const r = await executarPdfMais(m.pedido, arquivos, deps);
  assert.ok(r.ok, r.texto);
  return r;
}

test('livreto: ordem para grampo no meio', () => {
  assert.deepEqual(ordemLivreto(8), [[7, 0], [1, 6], [5, 2], [3, 4]]);
  assert.deepEqual(ordemLivreto(2), [[null, 0], [1, null]]);
});

test('livreto: 6 páginas viram 2 folhas frente e verso', async () => {
  const r = await roda('livreto', {}, [{ nome: 'a.pdf', bytes: await fazer(6) }]);
  assert.equal((await textos(r.arquivos[0].bytes)).length, 4);
});

test('carimbo: escreve o texto nas páginas pedidas, também em página girada', async () => {
  for (const giro of [0, 90, 270]) {
    const r = await roda('carimbo', { modelo: 'SIGILOSO', onde: 'primeira', nome: 'Fulano', extras: ['data', 'assinatura'] }, [{ nome: 'a.pdf', bytes: await fazer(2, giro) }]);
    const t = await textos(r.arquivos[0].bytes);
    assert.match(t[0], /SIGILOSO/); assert.match(t[0], /Fulano/); assert.doesNotMatch(t[1], /SIGILOSO/);
  }
  assert.match(montarPedidoCentral('carimbo', { modelo: 'outro' }, { nArquivos: 1, nPdfs: 1 }).erro, /carimbo/);
});

test('cabeçalho e rodapé: troca {n} e {total} e mantém o conteúdo', async () => {
  for (const extras of [['espaco'], []]) {
    const r = await roda('cabecalho', { cabecalho: 'CRAS; Setor', rodape: 'Página {n} de {total}', extras }, [{ nome: 'a.pdf', bytes: await fazer(3) }]);
    const t = await textos(r.arquivos[0].bytes);
    assert.match(t[1], /Conteudo 2/); assert.match(t[1], /CRAS/); assert.match(t[1], /Página 2 de 3/);
  }
});

test('margem para furar: mesmo tamanho de página e conteúdo presente', async () => {
  const r = await roda('margem', { mm: '20', fv: 'fv' }, [{ nome: 'a.pdf', bytes: await fazer(2, 90) }]);
  const d = await PDFLib.PDFDocument.load(r.arquivos[0].bytes);
  assert.deepEqual(d.getPage(0).getSize(), { width: 400, height: 300 });
  assert.match((await textos(r.arquivos[0].bytes))[1], /Conteudo 2/);
  assert.match(montarPedidoCentral('margem', { mm: '90' }, { nArquivos: 1, nPdfs: 1 }).erro, /margem/);
});

test('unir com índice e depois dividir pelos marcadores', async () => {
  const arq = [{ nome: 'Oficio.pdf', bytes: await fazer(2) }, { nome: 'Relatorio.pdf', bytes: await fazer(3) }];
  const u = await roda('unirIndice', { titulo: 'Anexos' }, arq);
  const t = await textos(u.arquivos[0].bytes);
  assert.equal(t.length, 6); assert.match(t[0], /Anexos/); assert.match(t[0], /Oficio/); assert.match(t[0], /Relatorio/);
  const d = await roda('dividirMarcadores', {}, [{ nome: 'u.pdf', bytes: u.arquivos[0].bytes }]);
  assert.deepEqual(d.arquivos.map((a) => a.nome), ['01 - Índice.pdf', '02 - Oficio.pdf', '03 - Relatorio.pdf']);
});

test('limpar digitalização: fundo vira branco e tinta fica escura', () => {
  for (const modo of ['cinza', 'pb', 'clarear']) {
    const px = new Uint8ClampedArray(400);
    for (let i = 0; i < 100; i++) { const v = i < 10 ? 50 : 190; px.set([v, v, v, 255], i * 4); }
    filtrarPixels(px, modo);
    assert.equal(px[0], 0, modo); assert.equal(px[399 - 3], 255, modo);
  }
  const branca = new Uint8ClampedArray(400).fill(250); filtrarPixels(branca, 'pb');
  assert.equal(branca[0], 255);
});

test('preto e branco: margem branca ao lado de papel escuro não vira bloco preto', () => {
  const w = 200, h = 200, px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = x < 30 ? 255 : (x > 100 && x < 104 ? 50 : 182); px.set([v, v, v, 255], (y * w + x) * 4); }
  filtrarPixels(px, 'pb', w);
  const em = (x) => px[(100 * w + x) * 4];
  assert.deepEqual([em(10), em(32), em(60), em(102), em(180)], [255, 255, 255, 0, 255]);
});

test('busca de ferramenta por palavras do dia a dia', () => {
  assert.equal(buscarNaCentral('furar')[0], 'margem');
  assert.ok(buscarNaCentral('sigilo').includes('carimbo'));
  assert.ok(buscarNaCentral('cartilha').includes('livreto'));
  assert.equal(buscarNaCentral('unir pdf')[0], 'juntar');
  assert.deepEqual(buscarNaCentral('xyzw'), []);
});

test('chat entende os pedidos das ferramentas novas', () => {
  const ler = (t) => (pdfChatLer(t, { temArquivo: true, nPdfs: 1 }) || {}).id;
  assert.equal(ler('montar um livreto'), 'livreto');
  assert.equal(ler('limpar a digitalização'), 'limparScan');
  assert.equal(ler('dividir pelos marcadores'), 'dividirMarcadores');
  assert.equal(ler('unir os pdfs com índice'), 'unirIndice');
  assert.equal(ler('colocar um carimbo de sigiloso'), 'carimbo');
});

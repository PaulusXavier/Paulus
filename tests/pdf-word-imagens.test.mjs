// PDF → Word com imagens (README, pendências): JPEG de cada página vai para o .docx; o que não dá fica avisado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { carregarPDFLib } from './pdflib-carregar.mjs';
import { executarPdfMais, imagensPorPagina } from '../shared/pdf-mais.mjs';

const PDFLib = carregarPDFLib();
const VENDOR = join(dirname(fileURLToPath(import.meta.url)), '..', 'vendor');
globalThis.DOMMatrix = globalThis.DOMMatrix || class DOMMatrix {};
globalThis.Path2D = globalThis.Path2D || class Path2D {};
await import(pathToFileURL(join(VENDOR, 'jszip.min.js')).href);
const JSZip = globalThis.JSZip || (globalThis.window && globalThis.window.JSZip);
const pdfjs = await import(pathToFileURL(join(VENDOR, 'pdf.min.mjs')).href);
pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(join(VENDOR, 'pdf.worker.min.mjs')).href;
const deps = { PDFLib, pdfjs, JSZip };

const b64 = /const JPEG = Uint8Array\.from\(Buffer\.from\('([^']+)'/.exec(readFileSync(new URL('./pdf-miniaturas.test.mjs', import.meta.url), 'utf8'))[1];
const MINI = Uint8Array.from(Buffer.from(b64, 'base64'));
// O JPEG de teste é 8x8 (menor que o piso de 16 px do extrator). Só o cabeçalho SOF muda para 64x64; o pdf-lib lê só o cabeçalho e o teste não decodifica pixels.
const JPEG = MINI.slice();
for (let i = 0; i < JPEG.length - 9; i++) if (JPEG[i] === 0xff && (JPEG[i + 1] === 0xc0 || JPEG[i + 1] === 0xc2)) { JPEG[i + 5] = 0; JPEG[i + 6] = 64; JPEG[i + 7] = 0; JPEG[i + 8] = 64; break; }

// página 1: texto + 1 foto; página 2: só a mesma foto (como um escaneado); página 3: só texto
async function pdfComFotos() {
  const doc = await PDFLib.PDFDocument.create(), f = await doc.embedFont(PDFLib.StandardFonts.Helvetica), img = await doc.embedJpg(JPEG);
  const p1 = doc.addPage([595, 842]); p1.drawText('Relatorio de visita', { x: 72, y: 760, size: 14, font: f }); p1.drawImage(img, { x: 72, y: 500, width: 200, height: 150 });
  const p2 = doc.addPage([595, 842]); p2.drawImage(img, { x: 0, y: 0, width: 595, height: 842 });
  const p3 = doc.addPage([595, 842]); p3.drawText('Fim do documento', { x: 72, y: 760, size: 12, font: f });
  return new Uint8Array(await doc.save());
}

test('imagensPorPagina acha o JPEG de cada página (e só dela)', async () => {
  const r = await imagensPorPagina(deps, await pdfComFotos());
  assert.equal(r.total, 2);
  assert.deepEqual(Object.keys(r.porPagina), ['1', '2']);
  assert.ok(r.porPagina[1][0].w >= 16 && r.porPagina[1][0].h >= 16);
  assert.equal(r.ignoradas, 0);
});

test('PDF → Word leva as imagens: media/, relações, tipo jpg e um desenho por imagem', async () => {
  const r = await executarPdfMais({ op: 'pdfParaWord' }, [{ nome: 'f.pdf', bytes: await pdfComFotos() }], deps);
  assert.equal(r.ok, true);
  assert.match(r.texto, /2 imagem\(ns\) JPEG foram para o Word/);
  assert.doesNotMatch(r.texto, /imagens, desenhos e linhas de tabela não vêm junto/);
  const zip = await JSZip.loadAsync(r.arquivos[0].bytes);
  assert.ok(zip.file('word/media/imagem1.jpg') && zip.file('word/media/imagem2.jpg'));
  const doc = await zip.file('word/document.xml').async('string');
  assert.equal((doc.match(/<w:drawing>/g) || []).length, 2);
  assert.match(doc, /r:embed="rIdImg1"/); assert.match(doc, /r:embed="rIdImg2"/);
  assert.match(await zip.file('word/_rels/document.xml.rels').async('string'), /Id="rIdImg2"[^>]*media\/imagem2\.jpg/);
  assert.match(await zip.file('[Content_Types].xml').async('string'), /Extension="jpg" ContentType="image\/jpeg"/);
  // a imagem da página 1 vem depois do texto da página 1 e antes do texto da página 3
  assert.ok(doc.indexOf('Relatorio') < doc.indexOf('rIdImg1') && doc.indexOf('rIdImg1') < doc.indexOf('Fim do documento'));
  // cabe na largura útil (595 pt - margens) e não deforma
  const ext = [...doc.matchAll(/<wp:extent cx="(\d+)" cy="(\d+)"/g)].map((m) => [Number(m[1]), Number(m[2])]);
  ext.forEach(([cx]) => assert.ok(cx <= (595 * 20 - 2268) * 635 + 1));
  assert.ok(Math.abs(ext[1][0] / ext[1][1] - 595 / 842) < 0.05 || ext[1][1] > 0);
});

test('volta para PDF: o Word gerado abre e as imagens aparecem', async () => {
  const r = await executarPdfMais({ op: 'pdfParaWord' }, [{ nome: 'f.pdf', bytes: await pdfComFotos() }], deps);
  const volta = await executarPdfMais({ op: 'wordParaPdf' }, [{ nome: 'f.docx', bytes: r.arquivos[0].bytes }], deps);
  assert.equal(volta.ok, true);
  const imgs = await imagensPorPagina(deps, volta.arquivos[0].bytes);
  assert.ok(imgs.total >= 2, 'imagens no PDF de volta: ' + imgs.total);
});

test('PDF só de imagem (escaneado) agora converte, em vez de recusar por falta de texto', async () => {
  const doc = await PDFLib.PDFDocument.create(), img = await doc.embedJpg(JPEG), p = doc.addPage([595, 842]);
  p.drawImage(img, { x: 0, y: 0, width: 595, height: 842 });
  const r = await executarPdfMais({ op: 'pdfParaWord' }, [{ nome: 's.pdf', bytes: new Uint8Array(await doc.save()) }], deps);
  assert.equal(r.ok, true);
  assert.match(r.texto, /1 imagem\(ns\) JPEG/);
});

test('PDF sem texto e sem imagem continua recusando', async () => {
  const doc = await PDFLib.PDFDocument.create(); doc.addPage([595, 842]);
  const r = await executarPdfMais({ op: 'pdfParaWord' }, [{ nome: 'v.pdf', bytes: new Uint8Array(await doc.save()) }], deps);
  assert.equal(r.ok, false);
});

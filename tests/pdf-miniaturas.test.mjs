// v0.50.0: Organizar com miniaturas (ordem, giro, remover) e Tarjar desenhando. As operações rodam de verdade (pdf-lib);
// só o desenho da página (canvas) é trocado por um JPEG fixo, e o teste confere o que foi pedido ao desenhista.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { carregarPDFLib } from './pdflib-carregar.mjs';
import { montarPedidoCentral, ferramentaDaCentral } from '../shared/pdf-central-local.mjs';
import { editarPdf } from '../shared/pdf.mjs';
import { executarPdfMais, tarjarAreasPdf } from '../shared/pdf-mais.mjs';

const PDFLib = carregarPDFLib();
const VENDOR = join(dirname(fileURLToPath(import.meta.url)), '..', 'vendor');
globalThis.DOMMatrix = globalThis.DOMMatrix || class DOMMatrix {};
globalThis.Path2D = globalThis.Path2D || class Path2D {};
const pdfjs = await import(pathToFileURL(join(VENDOR, 'pdf.min.mjs')).href);
pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(join(VENDOR, 'pdf.worker.min.mjs')).href;
const JPEG = Uint8Array.from(Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAIAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iiigD//2Q==', 'base64'));

async function pdf(n) {
  const doc = await PDFLib.PDFDocument.create(), f = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  for (let i = 1; i <= n; i++) doc.addPage([300, 400]).drawText('Pagina numero ' + i, { x: 20, y: 360, size: 14, font: f });
  return new Uint8Array(await doc.save());
}
async function textos(bytes) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false }).promise, out = [], rot = [];
  for (let i = 1; i <= doc.numPages; i++) { const pg = await doc.getPage(i); out.push((await pg.getTextContent()).items.map(x => x.str).join(' ')); rot.push(pg.rotate); }
  return { out, rot };
}
const roda = async (valores, total, n) => {
  const m = montarPedidoCentral('organizar', valores, { total, nArquivos: 1, nPdfs: 1 });
  if (m.erro) return m;
  return { m, r: await editarPdf(m.operacoes, [{ nome: 'a.pdf', bytes: await pdf(n) }], { PDFLib }) };
};

test('organizar: ordem nova, página girada e página tirada, tudo de uma vez', async () => {
  // quer: 3, 1 (girada 90°), tirar 2 e 4
  const { m, r } = await roda({ organizar: { paginas: [{ orig: 3, graus: 0 }, { orig: 1, graus: 90 }] } }, 4, 4);
  assert.equal(m.via, 'editar'); assert.equal(m.apenasPrimeiro, true);
  assert.equal(r.ok, true, r.texto);
  const t = await textos(r.arquivos[0].bytes);
  assert.deepEqual(t.out.map(x => x.trim()), ['Pagina numero 3', 'Pagina numero 1']);
  assert.deepEqual(t.rot, [0, 90]);
});

test('organizar: só reordenar mantém todas as páginas', async () => {
  const { r } = await roda({ organizar: { paginas: [{ orig: 2, graus: 0 }, { orig: 3, graus: 0 }, { orig: 1, graus: 0 }] } }, 3, 3);
  assert.equal(r.ok, true, r.texto);
  assert.deepEqual((await textos(r.arquivos[0].bytes)).out.map(x => x.trim()), ['Pagina numero 2', 'Pagina numero 3', 'Pagina numero 1']);
});

test('organizar: só girar e só tirar também funcionam', async () => {
  let x = await roda({ organizar: { paginas: [{ orig: 1, graus: 270 }, { orig: 2, graus: 180 }] } }, 2, 2);
  assert.equal(x.r.ok, true, x.r.texto);
  assert.deepEqual((await textos(x.r.arquivos[0].bytes)).rot, [270, 180]);
  x = await roda({ organizar: { paginas: [{ orig: 1, graus: 0 }, { orig: 3, graus: 0 }] } }, 3, 3);
  assert.equal(x.r.ok, true, x.r.texto);
  assert.deepEqual((await textos(x.r.arquivos[0].bytes)).out.map(t => t.trim()), ['Pagina numero 1', 'Pagina numero 3']);
});

test('organizar: sem mudança, lista vazia, repetida ou fora do arquivo dão erro claro', () => {
  const c = (p, total = 3) => montarPedidoCentral('organizar', { organizar: { paginas: p } }, { total, nArquivos: 1, nPdfs: 1 });
  assert.match(c([{ orig: 1, graus: 0 }, { orig: 2, graus: 0 }, { orig: 3, graus: 0 }]).erro, /não mudou nada/);
  assert.match(c([]).erro, /pelo menos uma página/);
  assert.ok(c([{ orig: 1 }, { orig: 1 }]).erro);
  assert.ok(c([{ orig: 9 }]).erro);
  assert.ok(montarPedidoCentral('organizar', { organizar: { paginas: [{ orig: 1 }] } }, { total: 0, nArquivos: 1, nPdfs: 1 }).erro);
  assert.ok(montarPedidoCentral('organizar', {}, { total: 3, nArquivos: 0, nPdfs: 0 }).erro, 'sem arquivo');
});

test('tarja manual: monta o pedido com frações limitadas à página e ignora riscos minúsculos', () => {
  const f = ferramentaDaCentral('tarjarManual');
  assert.ok(f); assert.equal(f.grupo, 'privacidade'); assert.equal(f.dinamico, 'tarja');
  const m = montarPedidoCentral('tarjarManual', { tarja: { areas: [{ pagina: 1, x: 0.8, y: 0.5, w: 0.5, h: 0.2 }, { pagina: 2, x: 0, y: 0, w: 0, h: 0.1 }, { pagina: 2, x: 0.1, y: 0.1, w: 0.2, h: 0.1 }] } }, { total: 2, nArquivos: 1, nPdfs: 1 });
  assert.equal(m.via, 'mais'); assert.equal(m.pedido.op, 'tarjarAreas');
  assert.equal(m.pedido.areas.length, 2);
  assert.ok(Math.abs(m.pedido.areas[0].w - 0.2) < 1e-9, 'a largura é cortada na borda da página');
  assert.match(montarPedidoCentral('tarjarManual', { tarja: { areas: [] } }, { total: 2, nArquivos: 1, nPdfs: 1 }).erro, /Arraste/);
  assert.match(montarPedidoCentral('tarjarManual', { tarja: { areas: [{ pagina: 5, x: 0, y: 0, w: .1, h: .1 }] } }, { total: 2, nArquivos: 1, nPdfs: 1 }).erro, /página/);
});

test('tarja manual: só as páginas com área viram imagem; o texto delas some, o das outras fica', async () => {
  const chamadas = [];
  const renderizar = async (i, op) => { chamadas.push({ i, op }); return JPEG; };
  const bytes = await pdf(3);
  const r = await executarPdfMais({ op: 'tarjarAreas', areas: [{ pagina: 2, x: 0.1, y: 0.2, w: 0.3, h: 0.1 }, { pagina: 2, x: 0.5, y: 0.5, w: 0.2, h: 0.2 }] }, [{ nome: 'ficha.pdf', bytes }], { PDFLib, pdfjs, renderizar });
  assert.equal(r.ok, true, r.texto);
  assert.equal(r.arquivos[0].nome, 'ficha-tarjado.pdf');
  assert.equal(chamadas.length, 1); assert.equal(chamadas[0].i, 1);
  assert.equal(chamadas[0].op.tarjasFracao.length, 2); assert.deepEqual(chamadas[0].op.tarjas, []);
  const t = await textos(r.arquivos[0].bytes);
  assert.equal(t.out.length, 3);
  assert.match(t.out[0], /Pagina numero 1/); assert.equal(t.out[1].trim(), ''); assert.match(t.out[2], /Pagina numero 3/);
  assert.match(r.texto, /apagado de verdade/);
});

test('tarja manual: sem desenhista, sem áreas, página inexistente ou área minúscula não geram arquivo', async () => {
  const bytes = await pdf(2), rend = async () => JPEG;
  const um = (areas, deps) => tarjarAreasPdf(deps, bytes, { areas }, 'a');
  assert.equal((await um([{ pagina: 1, x: 0, y: 0, w: .2, h: .2 }], { PDFLib })).ok, false);
  assert.equal((await um([], { PDFLib, renderizar: rend })).ok, false);
  assert.equal((await um([{ pagina: 9, x: 0, y: 0, w: .2, h: .2 }], { PDFLib, renderizar: rend })).ok, false);
  const mini = await um([{ pagina: 1, x: 0, y: 0, w: 0.001, h: 0.001 }], { PDFLib, renderizar: rend });
  assert.equal(mini.ok, false); assert.equal(mini.arquivos, undefined);
});

test('interface: campos de páginas ganham miniaturas e as duas telas novas existem, sem innerHTML', () => {
  const js = readFileSync(new URL('../console/ferramentas.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../console/ferramentas.css', import.meta.url), 'utf8');
  const cli = readFileSync(new URL('../client/paulus.mjs', import.meta.url), 'utf8');
  assert.match(js, /function pdfSeletorPaginas\(/); assert.match(js, /function pdfOrganizar\(/); assert.match(js, /function pdfTarja\(/);
  assert.match(js, /t\.dinamico === 'organizar'/); assert.match(js, /t\.dinamico === 'tarja'/);
  assert.match(js, /pdfMiniFechar\(\);/, 'o leitor de miniaturas é fechado ao trocar de ferramenta');
  assert.doesNotMatch(js, /\.innerHTML\s*=/);
  assert.match(js, /touch-action|pointerdown/);
  assert.match(css, /\.ft-tj-camada\{[^}]*touch-action:none/);
  assert.match(cli, /async function pdfCentralMiniaturas\(/); assert.match(cli, /miniaturas: pdfCentralMiniaturas/);
  assert.match(cli, /tarjasFracao/);
});

test('organizar: várias páginas, tirando e embaralhando ao mesmo tempo', async () => {
  const { r } = await roda({ organizar: { paginas: [{ orig: 5, graus: 0 }, { orig: 6, graus: 90 }, { orig: 1, graus: 0 }, { orig: 3, graus: 180 }] } }, 6, 6);
  assert.equal(r.ok, true, r.texto);
  const t = await textos(r.arquivos[0].bytes);
  assert.deepEqual(t.out.map(x => x.trim()), ['Pagina numero 5', 'Pagina numero 6', 'Pagina numero 1', 'Pagina numero 3']);
  assert.deepEqual(t.rot, [0, 90, 0, 180]);
});

// Revisão da Central de PDF: regressões de páginas giradas/recortadas, "última" com vários PDFs e tarja.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { montarPedidoCentral } from '../shared/pdf-central-local.mjs';
import { papelTimbrado, recortarMargens, localizarSensiveis } from '../shared/pdf-mais.mjs';
import { pdfCaixa } from '../shared/pdf.mjs';

const require = createRequire(import.meta.url);
const m = { exports: {} };
new Function('module', 'exports', readFileSync(new URL('../vendor/pdf-lib.min.js', import.meta.url), 'utf8'))(m, m.exports);
const PDFLib = m.exports;

async function pdf(mexer) {
  const d = await PDFLib.PDFDocument.create(), p = d.addPage([600, 800]);
  p.drawText('x', { x: 50, y: 50 });
  if (mexer) mexer(p);
  return new Uint8Array(await d.save());
}

test('"última" com vários PDFs fica em aberto para cada arquivo usar o próprio total', () => {
  const r = montarPedidoCentral('remover', { paginas: 'última' }, { total: 5, nArquivos: 2, nPdfs: 2 });
  assert.deepEqual(r.operacoes[0].spec.itens, [{ de: 0, ate: 0 }]);
});

test('ferramenta de um PDF só, com vários anexados, age no primeiro', () => {
  const r = montarPedidoCentral('mover', { pagina: '2', destino: 'fim' }, { total: 5, nArquivos: 2, nPdfs: 2 });
  assert.equal(r.apenasPrimeiro, true);
  assert.equal(r.soUm, true);
});

test('dividir por faixas aceita "e" e página sozinha', () => {
  const r = montarPedidoCentral('dividir', { modo: 'faixas', valor: '1-2 e 5' }, { total: 5, nArquivos: 1, nPdfs: 1 });
  assert.deepEqual(r.operacoes[0].intervalos, [{ de: 1, ate: 2 }, { de: 5, ate: 5 }]);
});

test('recortar parte da origem da página, não do ponto 0,0', async () => {
  const b = await pdf((p) => p.setMediaBox(100, 100, 600, 800));
  const r = await recortarMargens({ PDFLib }, b, 10, 'a.pdf');
  const c = pdfCaixa((await PDFLib.PDFDocument.load(r.arquivos[0].bytes)).getPage(0));
  assert.ok(Math.abs(c.x0 - 128.35) < 0.1 && Math.abs(c.w - 543.3) < 0.1, JSON.stringify(c));
});

test('papel timbrado mantém o tamanho visível de página girada', async () => {
  const doc = await pdf((p) => p.setRotation(PDFLib.degrees(90)));
  const r = await papelTimbrado({ PDFLib }, await pdf(), doc, {}, 'a.pdf');
  const s = (await PDFLib.PDFDocument.load(r.arquivos[0].bytes)).getPage(0).getSize();
  assert.deepEqual([s.width, s.height], [800, 600]);
});

test('tarja: a área do CPF cobre até o último dígito (letras têm larguras diferentes)', async () => {
  const d = await PDFLib.PDFDocument.create(), f = await d.embedFont(PDFLib.StandardFonts.Helvetica);
  const str = 'Pagina numero 1 CPF 529.982.247-25 telefone informado em separado, sem outros dados.';
  const item = { str, transform: [10, 0, 0, 10, 40, 700], width: f.widthOfTextAtSize(str, 10), height: 10, fontName: 'f' };
  const pagina = { getViewport: () => ({ width: 600, height: 800 }), getTextContent: async () => ({ items: [item], styles: {} }), rotate: 0, view: [0, 0, 600, 800] };
  const pdfjs = { getDocument: () => ({ promise: Promise.resolve({ numPages: 1, getPage: async () => pagina }) }) };
  const { achados } = await localizarSensiveis({ PDFLib, pdfjs }, new Uint8Array([37, 80, 68, 70]), { padroes: ['cpf'] });
  const ini = 40 + f.widthOfTextAtSize(str.slice(0, str.indexOf('529')), 10);
  const fim = ini + f.widthOfTextAtSize('529.982.247-25', 10);
  const folga = 3;   // tarjarPdf soma 25% da altura de cada lado
  assert.ok(achados[0].x - folga <= ini, `começa em ${achados[0].x}, o CPF em ${ini}`);
  assert.ok(achados[0].x + achados[0].w + folga >= fim, `termina em ${achados[0].x + achados[0].w}, o CPF em ${fim}`);
});

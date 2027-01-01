import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import '../console/leitor-assinar.js';
const S = globalThis.PaulusLeitorAssinar;
const require = createRequire(import.meta.url);
const PDFLib = require('pdf-lib');
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test('leitor: texto fora do alfabeto latino não derruba a gravação', () => {
  assert.equal(S.textoSeguro('João  Ação 😀 ✓'), 'João Ação');
});
test('leitor: grava texto e imagem numa cópia, também em folha girada', async () => {
  const d = await PDFLib.PDFDocument.create();
  d.addPage([200, 300]); d.addPage([200, 300]).setRotation(PDFLib.degrees(90));
  const bytes = await d.save();
  const saida = await S.gravar(PDFLib, bytes, [{ pag: 1, texto: 'Maria', x: 10, y: 20, h: 16, rot: 0 }, { pag: 2, png: PNG, x: 50, y: 50, w: 40, h: 20, rot: 90 }]);
  assert.equal((await PDFLib.PDFDocument.load(saida)).getPageCount(), 2);
  assert.ok(saida.length > bytes.length);
});

// Central de PDF no chat: o PDF anexado fica na memória da conversa e o pedido seguinte ("agora gire o pdf") usa o mesmo arquivo, sem rede.
import test from 'node:test';
import assert from 'node:assert/strict';
import { carregarPDFLib } from './pdflib-carregar.mjs';
const PDFLib = carregarPDFLib();

async function pdfSimples(n) {
  const doc = await PDFLib.PDFDocument.create(), f = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  for (let i = 1; i <= n; i++) doc.addPage([300, 400]).drawText('pagina ' + i, { x: 20, y: 360, size: 12, font: f });
  return new Uint8Array(await doc.save());
}

test('pdf no chat: menu sem anexo, metadados com anexo e pedido seguinte reaproveita o arquivo', async () => {
  const { default: vm } = await import('node:vm');
  const { webcrypto } = await import('node:crypto');
  const { juntar } = await import('../scripts/build.mjs');
  const chamadas = [];
  const sandbox = { self: {}, fetch: async (...a) => { chamadas.push(a); throw new Error('sem rede'); }, TextDecoder, AbortController, setTimeout, clearTimeout, navigator: { onLine: true }, PDFLib, Uint8Array, ArrayBuffer, crypto: webcrypto };
  vm.runInNewContext(juntar(), sandbox);
  const P = sandbox.self.Paulus;
  P.init({ app: 'paulus', endpoint: 'https://x.exemplo.workers.dev', conhecimento: [], PDFLib, minIntervaloMs: 0 });
  const bytes = await pdfSimples(3);

  const menu = await P.perguntar('ferramentas de pdf', {});
  assert.equal(menu.tipo, 'pdf'); assert.match(menu.texto, /Organizar páginas/);

  const a = await P.perguntar('mudar o autor do pdf para Paulo', { arquivos: [{ nome: 'a.pdf', bytes }] });
  assert.equal(a.tipo, 'pdf'); assert.equal(a.ok, true, a.texto); assert.ok(a.arquivos.length >= 1);

  const b = await P.perguntar('mudar o título do pdf para "Relatório"', {});
  assert.equal(b.tipo, 'pdf'); assert.equal(b.ok, true, b.texto); assert.ok(b.arquivos.length >= 1);

  assert.equal(chamadas.length, 0);   // menu, a e b: tudo no aparelho
  P.limpar();
  const c = await P.perguntar('mudar o título do pdf para "Relatório"', {});
  assert.ok(!(c && c.arquivos && c.arquivos.length), 'depois de limpar não há mais arquivo na conversa');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import '../console/leitor-nucleo.js';
import '../console/leitor-anotar.js';
import { carregarPDFLib } from './pdflib-carregar.mjs';

const PDFLib = carregarPDFLib();
const A = globalThis.PaulusLeitorAnotar, N = globalThis.PaulusLeitorNucleo;

async function pdfDeTeste() {
  const doc = await PDFLib.PDFDocument.create();
  doc.addPage([600, 800]).drawText('Texto de teste', { x: 50, y: 700, size: 12 });
  doc.addPage([600, 800]).setRotation(PDFLib.degrees(90));
  return doc.save();
}
async function anotacoes(bytes) {
  const doc = await PDFLib.PDFDocument.load(bytes), saida = [];
  doc.getPages().forEach((pg, i) => {
    const l = pg.node.Annots();
    for (let k = 0; l && k < l.size(); k++) {
      const a = l.lookup(k), g = (n) => a.lookup(PDFLib.PDFName.of(n));
      saida.push({ pag: i + 1, tipo: String(g('Subtype')), nome: g('NM') && g('NM').decodeText(), nota: g('Contents') && g('Contents').decodeText(), ret: g('Rect').asArray().map((x) => x.asNumber()) });
    }
  });
  return saida;
}
const grifo = (id, extra) => Object.assign({ id, cor: 'amarelo', nota: '', texto: 'x', quando: 1, pag: 1, rects: [[0.1, 0.1, 0.5, 0.025]] }, extra);
const gravar = async (bytes, grifos, livro) => (await A.abrir(PDFLib, bytes)).gravar(grifos, livro);

test('grifo e nota entram no PDF, com acento e no lugar certo, inclusive em página girada', async () => {
  const r = await gravar(await pdfDeTeste(), [grifo('gaaaa1', { nota: 'atenção à família' }), grifo('gaaaa2', { pag: 2, cor: 'sublinhado' })], 'abc123');
  const a = await anotacoes(r.bytes);
  assert.deepEqual(a.map((x) => [x.pag, x.tipo, x.nome]), [[1, '/Highlight', 'paulus-gaaaa1'], [2, '/Underline', 'paulus-gaaaa2']]);
  assert.equal(a[0].nota, 'atenção à família');
  assert.deepEqual(a[0].ret, [60, 700, 360, 720]);
  assert.deepEqual(a[1].ret, [60, 80, 75, 480]);
});

test('gravar de novo não duplica, apagar tira do arquivo e anotação de outro programa fica', async () => {
  const doc = await PDFLib.PDFDocument.load(await pdfDeTeste());
  const alheia = doc.context.obj({ Type: 'Annot', Subtype: 'Highlight', Rect: [1, 1, 9, 9] });
  alheia.set(PDFLib.PDFName.of('NM'), PDFLib.PDFString.of('do-adobe'));
  doc.getPages()[0].node.addAnnot(doc.context.register(alheia));
  let bytes = (await gravar(await doc.save(), [grifo('gaaaa1'), grifo('gaaaa2')], 'abc123')).bytes;
  bytes = (await gravar(bytes, [grifo('gaaaa1'), grifo('gaaaa2')], 'abc123')).bytes;
  assert.deepEqual((await anotacoes(bytes)).map((x) => x.nome).sort(), ['do-adobe', 'paulus-gaaaa1', 'paulus-gaaaa2']);
  bytes = (await gravar(bytes, [grifo('gaaaa2')], 'abc123')).bytes;
  assert.deepEqual((await anotacoes(bytes)).map((x) => x.nome).sort(), ['do-adobe', 'paulus-gaaaa2']);
});

test('o arquivo anotado devolve os grifos e uma cópia sem eles', async () => {
  const feito = await gravar(await pdfDeTeste(), [grifo('gaaaa1', { nota: 'ver depois' })], 'abc123');
  const d = await A.abrir(PDFLib, feito.bytes);
  assert.equal(d.livro, 'abc123');
  assert.equal(d.paginas, 2);
  const limpos = N.livroSeguro({ id: d.livro, tipo: 'pdf', grifos: d.grifos }).grifos;
  assert.deepEqual([limpos[0].id, limpos[0].nota, limpos[0].rects], ['gaaaa1', 'ver depois', [[0.1, 0.1, 0.5, 0.025]]]);
  assert.equal((await anotacoes(await d.limpar())).length, 0);
});

test('grifo sem posição é avisado; PDF quebrado não é regravado', async () => {
  const r = await gravar(await pdfDeTeste(), [grifo('gaaaa1', { rects: [] }), grifo('gaaaa2', { pag: 9 })], 'abc123');
  assert.equal(r.semLugar.length, 2);
  await assert.rejects(A.abrir(PDFLib, new TextEncoder().encode('isto não é um PDF')), (e) => e.code === 'danificado');
});

test('grifo feito no texto ajustável ganha posição pelo trecho', () => {
  const vp = { width: 600, height: 800, convertToViewportPoint: (x, y) => [x, 800 - y] };
  const itens = [{ str: 'O acompanhamento ', transform: [10, 0, 0, 10, 50, 700], width: 170, hasEOL: true }, { str: 'familiar começa', transform: [10, 0, 0, 10, 50, 686], width: 150 }];
  const r = A.retsDoTexto(itens, 'acompanhamento familiar', vp, N.acharTrecho);
  assert.equal(r.length, 2);
  assert.ok(Math.abs(r[0][0] - 70 / 600) < 0.001);
  assert.ok(Math.abs(r[1][2] - 80 / 600) < 0.001);
});

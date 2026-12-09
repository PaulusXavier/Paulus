// v0.51.0: Reduzir tamanho com tamanho-alvo ("até 2 MB"). A escada de qualidades roda de verdade (pdf-lib); só o desenho da página é trocado
// por um JPEG cujo peso depende da escala e da qualidade pedidas, para o teste conferir a escolha da MELHOR qualidade que cabe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { carregarPDFLib } from './pdflib-carregar.mjs';
import { montarPedidoCentral } from '../shared/pdf-central-local.mjs';
import { comprimirPdf, executarPdfMais, lerPedidoPdfMais, MAIS_ESCADA_COMPRESSAO } from '../shared/pdf-mais.mjs';

const PDFLib = carregarPDFLib();
// mesmo JPEG mínimo que os outros testes de PDF usam
const b64 = /const JPEG = Uint8Array\.from\(Buffer\.from\('([^']+)'/.exec(readFileSync(new URL('./pdf-miniaturas.test.mjs', import.meta.url), 'utf8'))[1];
const BASE = Uint8Array.from(Buffer.from(b64, 'base64'));
const PAGINAS = 10, MB = 1048576;

// JPEG válido com `extra` bytes de comentário (segmentos COM) logo depois do SOI: peso controlado, imagem a mesma.
function jpegComPeso(extra) {
  const partes = [BASE.subarray(0, 2)];
  while (extra > 0) { const n = Math.min(extra, 60000), len = n + 2; partes.push(Uint8Array.from([0xff, 0xfe, len >> 8, len & 255]), new Uint8Array(n)); extra -= n; }
  partes.push(BASE.subarray(2));
  return Buffer.concat(partes);
}
const K = 20000;   // bytes por página por unidade de escala² × qualidade
const pesoDe = (op) => Math.round(op.escala * op.escala * op.qualidade * K);
function criarDesenhista() {
  const chamadas = [];
  const renderizar = async (i, op) => { chamadas.push(op); return new Uint8Array(jpegComPeso(pesoDe(op))); };
  return { renderizar, chamadas };
}
// PDF "escaneado": cada página é uma imagem de ~100 KB (maior que qualquer degrau da escada; a limpeza estrutural quase não reduz).
async function escaneado() {
  const doc = await PDFLib.PDFDocument.create();
  for (let i = 0; i < PAGINAS; i++) {
    const pg = doc.addPage([300, 400]), img = await doc.embedJpg(new Uint8Array(jpegComPeso(100000 + i)));
    pg.drawImage(img, { x: 0, y: 0, width: 300, height: 400 });
  }
  return new Uint8Array(await doc.save());
}
const ver = async (bytes) => PDFLib.PDFDocument.load(bytes);

test('a escada é decrescente em qualidade e em peso', () => {
  for (let i = 1; i < MAIS_ESCADA_COMPRESSAO.length; i++) {
    assert.ok(MAIS_ESCADA_COMPRESSAO[i].qualidade < MAIS_ESCADA_COMPRESSAO[i - 1].qualidade);
    assert.ok(MAIS_ESCADA_COMPRESSAO[i].escala <= MAIS_ESCADA_COMPRESSAO[i - 1].escala);
  }
  const pesos = MAIS_ESCADA_COMPRESSAO.map(pesoDe);
  for (let i = 1; i < pesos.length; i++) assert.ok(pesos[i] < pesos[i - 1]);
});

test('com meta e "páginas viram imagem": para na MELHOR qualidade que cabe', async () => {
  const orig = await escaneado(), d = criarDesenhista(), msgs = [];
  assert.ok(orig.length > 0.9 * MB, 'o original tem de ser grande: ' + orig.length);
  const alvoMB = 0.15;   // 10 páginas: degrau 1 ≈ 380 KB, 2 ≈ 200 KB, 3 ≈ 120 KB (cabe)
  const r = await comprimirPdf({ PDFLib, renderizar: d.renderizar, progresso: (t) => msgs.push(t) }, orig, { imagem: true, alvoMB }, 'scan.pdf');
  assert.equal(r.ok, true);
  assert.equal(r.coube, true);
  assert.equal(r.tentativas, 3, 'testou 3 degraus e parou');
  assert.equal(r.modo, 'imagem');
  assert.ok(r.arquivos[0].bytes.length <= alvoMB * MB, 'cabe na meta: ' + r.arquivos[0].bytes.length);
  assert.ok(r.arquivos[0].bytes.length > 0.5 * alvoMB * MB, 'não exagerou na compressão');
  assert.equal((await ver(r.arquivos[0].bytes)).getPageCount(), PAGINAS);
  assert.equal(d.chamadas.length, 3 * PAGINAS, 'cada degrau desenha todas as páginas, e só até caber');
  assert.deepEqual(d.chamadas.filter((c, i) => i % PAGINAS === 0).map((c) => [c.escala, c.qualidade]), MAIS_ESCADA_COMPRESSAO.slice(0, 3).map((x) => [x.escala, x.qualidade]));
  assert.match(r.texto, /Coube na meta de 0,15 MB/);
  assert.equal(msgs.length, 3);
  assert.match(msgs[0], /1 de 6/);
});

test('meta alta: o primeiro degrau já basta, sem perder mais qualidade que o necessário', async () => {
  const orig = await escaneado(), d = criarDesenhista();
  const r = await comprimirPdf({ PDFLib, renderizar: d.renderizar }, orig, { imagem: true, alvoMB: 0.5 }, 'scan.pdf');
  assert.equal(r.coube, true);
  assert.equal(r.tentativas, 1);
  assert.deepEqual([d.chamadas[0].escala, d.chamadas[0].qualidade], [MAIS_ESCADA_COMPRESSAO[0].escala, MAIS_ESCADA_COMPRESSAO[0].qualidade]);
});

test('meta impossível: entrega a menor versão e diz que não chegou', async () => {
  const orig = await escaneado(), d = criarDesenhista();
  const r = await comprimirPdf({ PDFLib, renderizar: d.renderizar }, orig, { imagem: true, alvoMB: 0.01 }, 'scan.pdf');
  assert.equal(r.ok, true);
  assert.equal(r.coube, false);
  assert.equal(r.tentativas, MAIS_ESCADA_COMPRESSAO.length);
  assert.ok(r.arquivos.length === 1 && r.arquivos[0].bytes.length < orig.length);
  assert.match(r.texto, /Não chegou à meta de 0,01 MB/);
  assert.match(r.texto, /dividir/);
});

test('meta no modo que mantém o texto: não vira imagem em silêncio', async () => {
  const orig = await escaneado(), d = criarDesenhista();
  const r = await comprimirPdf({ PDFLib, renderizar: d.renderizar }, orig, { imagem: false, alvoMB: 0.15 }, 'scan.pdf');
  assert.equal(d.chamadas.length, 0, 'nenhuma página foi desenhada');
  assert.equal(r.coube, false);
  assert.match(r.texto, /Mantendo o texto copiável não chegou à meta/);
  assert.match(r.texto, /páginas viram imagem/);
});

test('arquivo que já cabe na meta não é mexido', async () => {
  const orig = await escaneado(), d = criarDesenhista();
  const r = await comprimirPdf({ PDFLib, renderizar: d.renderizar }, orig, { imagem: true, alvoMB: 5 }, 'scan.pdf');
  assert.equal(r.ok, true); assert.equal(r.coube, true);
  assert.deepEqual(r.arquivos, []);
  assert.equal(d.chamadas.length, 0);
  assert.match(r.texto, /já tem .* dentro do limite de 5 MB/);
});

test('sem meta o comportamento antigo continua: um degrau só (1,3 / 0,6)', async () => {
  const orig = await escaneado(), d = criarDesenhista();
  const r = await comprimirPdf({ PDFLib, renderizar: d.renderizar }, orig, { imagem: true }, 'scan.pdf');
  assert.equal(r.modo, 'imagem');
  assert.equal(d.chamadas.length, PAGINAS);
  assert.deepEqual([d.chamadas[0].escala, d.chamadas[0].qualidade], [1.3, 0.6]);
  assert.ok(!/meta/.test(r.texto));
});

test('painel: o campo Tamanho-alvo monta o pedido e valida o valor', () => {
  const m = (v) => montarPedidoCentral('comprimir', v, { total: 4, nArquivos: 1, nPdfs: 1 });
  assert.deepEqual(m({ nivel: 'imagem', alvo: '2' }).pedido, { op: 'comprimir', imagem: true, alvoMB: 2 });
  assert.equal(m({ nivel: 'imagem', alvo: '1,5' }).pedido.alvoMB, 1.5);
  assert.deepEqual(m({ nivel: 'texto', alvo: '' }).pedido, { op: 'comprimir', imagem: false });
  assert.deepEqual(m({ nivel: 'texto' }).pedido, { op: 'comprimir', imagem: false });
  for (const ruim of ['abc', '0', '-1', '0,01', '999']) assert.match(m({ nivel: 'imagem', alvo: ruim }).erro, /tamanho-alvo/i, ruim);
});

test('pelo texto: "comprimir o pdf até 2 MB" e variações levam a meta ao pedido', () => {
  const c = { temArquivo: true };
  assert.deepEqual(lerPedidoPdfMais('comprimir o pdf até 2 MB', c), { op: 'comprimir', imagem: false, alvoMB: 2 });
  assert.equal(lerPedidoPdfMais('comprimir o pdf forte para no máximo 1,5 mb', c).alvoMB, 1.5);
  assert.equal(lerPedidoPdfMais('comprimir o pdf forte para no máximo 1,5 mb', c).imagem, true);
  assert.ok(Math.abs(lerPedidoPdfMais('reduzir o tamanho do pdf, até 500 kb', c).alvoMB - 0.49) < 0.01);
  assert.equal(lerPedidoPdfMais('comprimir o pdf', c).alvoMB, undefined);
});

test('executarPdfMais repassa a meta até a compressão', async () => {
  const orig = await escaneado(), d = criarDesenhista();
  const r = await executarPdfMais({ op: 'comprimir', imagem: true, alvoMB: 0.15 }, [{ nome: 'scan.pdf', bytes: orig }], { PDFLib, renderizar: d.renderizar });
  assert.equal(r.coube, true);
  assert.ok(r.arquivos[0].bytes.length <= 0.15 * MB);
});

test('progresso: o motor avisa (texto, feito, total) a cada degrau, para a barra da tela', async () => {
  const orig = await escaneado(), d = criarDesenhista(), passos = [];
  await comprimirPdf({ PDFLib, renderizar: d.renderizar, progresso: (t, feito, total) => passos.push([feito, total]) }, orig, { imagem: true, alvoMB: 0.15 }, 'scan.pdf');
  assert.deepEqual(passos, [[0, 6], [1, 6], [2, 6]], 'feito = degraus já terminados, total = tamanho da escada');
});

test('progresso: a tela liga a barra (o 5º argumento de executar chega ao motor)', () => {
  const tela = readFileSync(new URL('../console/ferramentas.js', import.meta.url), 'utf8');
  const cli = readFileSync(new URL('../client/paulus.mjs', import.meta.url), 'utf8');
  assert.match(tela, /api\.executar\(id, valores, arq, pdf\.info, andamento\)/);
  assert.match(tela, /h\('progress', \{ class: 'ft-progresso'/);
  assert.match(cli, /async function pdfCentralExecutar\(id, valores, arquivos, info, progresso\)/);
  assert.match(cli, /if \(typeof progresso === 'function'\) deps\.progresso = progresso;/);
});

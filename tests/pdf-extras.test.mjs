// v0.47: numeração Bates, papel timbrado, dividir página ao meio e criar marcadores (shared/pdf-mais.mjs + Central de PDF).
// Roda as operações de verdade (pdf-lib e pdf.js de vendor/).
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { carregarPDFLib } from './pdflib-carregar.mjs';
import { executarPdfMais, lerPedidoPdfMais, lerPaginasComTexto, listarMarcadores } from '../shared/pdf-mais.mjs';
import { montarPedidoCentral, ferramentaDaCentral, CENTRAL_PDF_FERRAMENTAS } from '../shared/pdf-central-local.mjs';
import { lerPedidoDePdf } from '../shared/pdf.mjs';

const PDFLib = carregarPDFLib();
const VENDOR = join(dirname(fileURLToPath(import.meta.url)), '..', 'vendor');
globalThis.DOMMatrix = globalThis.DOMMatrix || class DOMMatrix {};
globalThis.Path2D = globalThis.Path2D || class Path2D {};
const pdfjs = await import(pathToFileURL(join(VENDOR, 'pdf.min.mjs')).href);
pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(join(VENDOR, 'pdf.worker.min.mjs')).href;
const deps = { PDFLib, pdfjs };

// paginas: [{ tam:[l,a], rot, linhas:[[texto, tamanhoFonte]] }]
async function fazer(paginas) {
  const doc = await PDFLib.PDFDocument.create(), f = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  paginas.forEach(function (p) {
    const pg = doc.addPage(p.tam || [300, 400]);
    if (p.rot) pg.setRotation(PDFLib.degrees(p.rot));
    let y = pg.getHeight() - 60;
    (p.linhas || []).forEach(function (l) { pg.drawText(l[0], { x: 30, y: y, size: l[1] || 12, font: f }); y -= (l[1] || 12) + 14; });
  });
  return new Uint8Array(await doc.save());
}
const corpo = (t) => [t, 11];
async function textos(bytes) { return (await lerPaginasComTexto(deps, bytes, { ocr: false })).map((p) => p.texto); }
async function caixas(bytes) { const d = await PDFLib.PDFDocument.load(bytes); return d.getPages().map((p) => { const c = p.getCropBox(); return [c.x, c.y, c.width, c.height]; }); }

// ---------------------------------------------------------------- Bates
test('bates: prefixo, início e zeros em todas as páginas', async () => {
  const pdf = await fazer([{ linhas: [corpo('Primeira')] }, { linhas: [corpo('Segunda')] }, { linhas: [corpo('Terceira')] }]);
  const r = await executarPdfMais({ op: 'bates', prefixo: 'PROC-', inicio: 10, digitos: 4, pos: { v: 'inf', h: 'dir' } }, [{ nome: 'a.pdf', bytes: pdf }], deps);
  assert.equal(r.ok, true, r.texto);
  assert.match(r.texto, /PROC-0010 a PROC-0012/);
  const t = await textos(r.arquivos[0].bytes);
  assert.equal(t.length, 3);
  assert.match(t[0], /PROC-0010/); assert.match(t[1], /PROC-0011/); assert.match(t[2], /PROC-0012/);
  assert.match(t[0], /Primeira/);
  assert.equal(r.arquivos[0].nome, 'a-bates.pdf');
});
test('bates: padrão (sem prefixo, 6 dígitos, começa em 1) e entradas inválidas', async () => {
  const pdf = await fazer([{ linhas: [corpo('x')] }]);
  const r = await executarPdfMais({ op: 'bates' }, [{ nome: 'a.pdf', bytes: pdf }], deps);
  assert.equal(r.ok, true);
  assert.match((await textos(r.arquivos[0].bytes))[0], /000001/);
  assert.equal((await executarPdfMais({ op: 'bates', digitos: 0 }, [{ nome: 'a.pdf', bytes: pdf }], deps)).ok, false);
  assert.equal((await executarPdfMais({ op: 'bates', inicio: -3 }, [{ nome: 'a.pdf', bytes: pdf }], deps)).ok, false);
  // letra fora do alfabeto da fonte padrão não derruba o arquivo
  const r2 = await executarPdfMais({ op: 'bates', prefixo: 'Nº ✓ ', inicio: 1, digitos: 2 }, [{ nome: 'a.pdf', bytes: pdf }], deps);
  assert.equal(r2.ok, true);
});

// ---------------------------------------------------------------- papel timbrado
test('timbre: fundo em todas as páginas, ou só na primeira', async () => {
  const timbre = await fazer([{ linhas: [['TIMBRE-ORGAO', 14]] }]);
  const doc = await fazer([{ linhas: [corpo('Pagina um')] }, { linhas: [corpo('Pagina dois')] }]);
  const arq = [{ nome: 'timbre.pdf', bytes: timbre }, { nome: 'oficio.pdf', bytes: doc }];
  let r = await executarPdfMais({ op: 'timbre', sobre: false, soPrimeira: false }, arq, deps);
  assert.equal(r.ok, true, r.texto);
  let t = await textos(r.arquivos[0].bytes);
  assert.equal(t.length, 2);
  assert.match(t[0], /TIMBRE-ORGAO/); assert.match(t[1], /TIMBRE-ORGAO/);
  assert.match(t[0], /Pagina um/); assert.match(t[1], /Pagina dois/);
  assert.equal(r.arquivos[0].nome, 'oficio-timbrado.pdf');
  r = await executarPdfMais({ op: 'timbre', sobre: true, soPrimeira: true }, arq, deps);
  t = await textos(r.arquivos[0].bytes);
  assert.match(t[0], /TIMBRE-ORGAO/); assert.doesNotMatch(t[1], /TIMBRE-ORGAO/);
  assert.match(r.texto, /1 de 2 página/);
});
test('timbre: pede dois arquivos', async () => {
  const pdf = await fazer([{ linhas: [corpo('x')] }]);
  const r = await executarPdfMais({ op: 'timbre' }, [{ nome: 'a.pdf', bytes: pdf }], deps);
  assert.equal(r.ok, false); assert.match(r.texto, /dois PDFs/);
});

// ---------------------------------------------------------------- página ao meio
test('ao meio: folha deitada parte na vertical, em pé na horizontal; ordem de leitura', async () => {
  const pdf = await fazer([{ tam: [400, 300], linhas: [corpo('deitada')] }, { tam: [300, 400], linhas: [corpo('em pe')] }]);
  const r = await executarPdfMais({ op: 'meio', direcao: 'auto' }, [{ nome: 'livro.pdf', bytes: pdf }], deps);
  assert.equal(r.ok, true, r.texto);
  assert.deepEqual(await caixas(r.arquivos[0].bytes), [[0, 0, 200, 300], [200, 0, 200, 300], [0, 200, 300, 200], [0, 0, 300, 200]]);
  assert.match(r.texto, /4 \(1 na vertical e 1 na horizontal\)/);
});
test('ao meio: direção escolhida e página girada no arquivo', async () => {
  const pdf = await fazer([{ tam: [400, 300] }]);
  let r = await executarPdfMais({ op: 'meio', direcao: 'horizontal' }, [{ nome: 'a.pdf', bytes: pdf }], deps);
  assert.deepEqual(await caixas(r.arquivos[0].bytes), [[0, 150, 400, 150], [0, 0, 400, 150]]);
  // página girada 90°: o "lado esquerdo" que a pessoa vê é a parte de baixo da página sem giro
  const girada = await fazer([{ tam: [300, 400], rot: 90 }]);
  r = await executarPdfMais({ op: 'meio', direcao: 'vertical' }, [{ nome: 'a.pdf', bytes: girada }], deps);
  assert.deepEqual(await caixas(r.arquivos[0].bytes), [[0, 0, 300, 200], [0, 200, 300, 200]]);
  const d = await PDFLib.PDFDocument.load(r.arquivos[0].bytes);
  assert.equal(d.getPageCount(), 2); assert.equal(d.getPage(0).getRotation().angle, 90);
});

// ---------------------------------------------------------------- marcadores
test('marcadores: cria os escritos pela pessoa e o leitor os lê de volta', async () => {
  const pdf = await fazer([{ linhas: [corpo('a')] }, { linhas: [corpo('b')] }, { linhas: [corpo('c')] }, { linhas: [corpo('d')] }]);
  const r = await executarPdfMais({ op: 'marcadoresCriar', itens: [{ titulo: 'Introdução', pagina: 1 }, { titulo: 'Capítulo 1: Ação', pagina: 3 }, { titulo: 'Anexos', pagina: 4 }] }, [{ nome: 'rel.pdf', bytes: pdf }], deps);
  assert.equal(r.ok, true, r.texto);
  const lido = await listarMarcadores(deps, r.arquivos[0].bytes);
  assert.match(lido.conteudo, /Introdução \(pág\. 1\)/);
  assert.match(lido.conteudo, /Capítulo 1: Ação \(pág\. 3\)/);
  assert.match(lido.conteudo, /Anexos \(pág\. 4\)/);
  const d = await PDFLib.PDFDocument.load(r.arquivos[0].bytes);
  assert.equal(d.getPageCount(), 4);
  const bad = await executarPdfMais({ op: 'marcadoresCriar', itens: [{ titulo: 'Fim', pagina: 9 }] }, [{ nome: 'rel.pdf', bytes: pdf }], deps);
  assert.equal(bad.ok, false); assert.match(bad.texto, /4 página/);
  assert.equal((await executarPdfMais({ op: 'marcadoresCriar' }, [{ nome: 'rel.pdf', bytes: pdf }], deps)).ok, false);
});
test('marcadores: troca os que já existiam', async () => {
  const pdf = await fazer([{ linhas: [corpo('a')] }, { linhas: [corpo('b')] }]);
  const um = await executarPdfMais({ op: 'marcadoresCriar', itens: [{ titulo: 'Velho', pagina: 1 }] }, [{ nome: 'a.pdf', bytes: pdf }], deps);
  const dois = await executarPdfMais({ op: 'marcadoresCriar', itens: [{ titulo: 'Novo', pagina: 2 }] }, [{ nome: 'a.pdf', bytes: um.arquivos[0].bytes }], deps);
  const lido = await listarMarcadores(deps, dois.arquivos[0].bytes);
  assert.match(lido.conteudo, /Novo/); assert.doesNotMatch(lido.conteudo, /Velho/);
});
test('marcadores automáticos: títulos em letra maior, sem o cabeçalho que se repete', async () => {
  const pg = (tit, txt) => ({ linhas: [['Prefeitura de Boa Vista', 20], tit ? [tit, 20] : corpo(''), corpo(txt), corpo('mais texto corrente da pagina para ter corpo'), corpo('e outra linha de texto comum')] });
  const pdf = await fazer([pg('Introducao', 'a'), pg('', 'b'), pg('Metodo', 'c'), pg('', 'd'), pg('Resultados', 'e')]);
  const r = await executarPdfMais({ op: 'marcadoresCriar', auto: true }, [{ nome: 'rel.pdf', bytes: pdf }], deps);
  assert.equal(r.ok, true, r.texto);
  const lido = (await listarMarcadores(deps, r.arquivos[0].bytes)).conteudo;
  assert.match(lido, /Introducao \(pág\. 1\)/); assert.match(lido, /Metodo \(pág\. 3\)/); assert.match(lido, /Resultados \(pág\. 5\)/);
  assert.doesNotMatch(lido, /Prefeitura/);
  // PDF sem texto: avisa em vez de criar índice vazio
  const vazio = await fazer([{}, {}]);
  const v = await executarPdfMais({ op: 'marcadoresCriar', auto: true }, [{ nome: 'v.pdf', bytes: vazio }], deps);
  assert.equal(v.ok, false); assert.match(v.texto, /OCR/);
});

// ---------------------------------------------------------------- pedido em português
test('pedidos em português chegam à ferramenta certa', () => {
  const L = (t, o) => lerPedidoPdfMais(t, o || { temArquivo: true });
  assert.deepEqual(L('numerar com Bates, prefixo "PROC-2026-", a partir de 15, 5 dígitos'), { op: 'bates', prefixo: 'PROC-2026-', inicio: 15, digitos: 5, pos: { v: 'inf', h: 'dir' } });
  assert.equal(L('numeração bates no canto superior esquerdo').pos.v, 'sup');
  assert.deepEqual(L('aplicar o papel timbrado por cima só na primeira página'), { op: 'timbre', sobre: true, soPrimeira: true });
  assert.deepEqual(L('colocar o papel timbrado nas páginas'), { op: 'timbre', sobre: false, soPrimeira: false });
  assert.deepEqual(L('dividir cada página ao meio'), { op: 'meio', direcao: 'auto' });
  assert.deepEqual(L('cortar as folhas pela metade na vertical'), { op: 'meio', direcao: 'vertical' });
  assert.deepEqual(L('criar marcadores automáticos no pdf'), { op: 'marcadoresCriar', auto: true });
  assert.deepEqual(L('gerar um índice para o pdf'), { op: 'marcadoresCriar', auto: true });
  // não confunde com o que já existia
  assert.equal(L('listar os marcadores do pdf').op, 'marcadores');
  assert.notEqual((L('dividir o pdf em 2 partes') || {}).op, 'meio');
  assert.equal(L('dividir em arquivos de 5 MB').op, 'dividirTamanho');
  // e o editor por página deixa esses pedidos para a oficina
  assert.equal(lerPedidoDePdf('numerar as páginas com bates', { temArquivo: true }), null);
  assert.equal(lerPedidoDePdf('dividir cada página ao meio', { temArquivo: true }), null);
  assert.equal(lerPedidoDePdf('criar marcadores no pdf', { temArquivo: true }), null);
  assert.ok(lerPedidoDePdf('numerar as páginas no rodapé', { temArquivo: true }).operacoes.length);
});

// ---------------------------------------------------------------- Central de PDF
test('central: as quatro ferramentas estão no catálogo e montam o pedido', () => {
  const ids = CENTRAL_PDF_FERRAMENTAS.map((f) => f.id);
  ['bates', 'timbre', 'meio', 'marcadoresCriar'].forEach((id) => assert.ok(ids.includes(id), id));
  assert.equal(new Set(ids).size, ids.length);
  const um = { total: 10, nArquivos: 1, nPdfs: 1 }, dois = { total: 10, nArquivos: 2, nPdfs: 2 };
  assert.deepEqual(montarPedidoCentral('bates', { prefixo: 'P-', inicio: '5', digitos: '4', pos: 'sup-esq' }, um).pedido, { op: 'bates', prefixo: 'P-', inicio: 5, digitos: 4, pos: { v: 'sup', h: 'esq' } });
  assert.deepEqual(montarPedidoCentral('bates', {}, um).pedido, { op: 'bates', prefixo: '', inicio: 1, digitos: 6, pos: { v: 'inf', h: 'dir' } });
  assert.ok(montarPedidoCentral('bates', { digitos: '11' }, um).erro);
  assert.ok(montarPedidoCentral('bates', { inicio: 'abc' }, um).erro);
  assert.deepEqual(montarPedidoCentral('timbre', { lugar: 'cima', onde: 'primeira' }, dois).pedido, { op: 'timbre', sobre: true, soPrimeira: true });
  assert.match(montarPedidoCentral('timbre', {}, um).erro, /exatamente dois/);
  assert.deepEqual(montarPedidoCentral('meio', { direcao: 'horizontal' }, um).pedido, { op: 'meio', direcao: 'horizontal' });
  assert.deepEqual(montarPedidoCentral('meio', { direcao: 'xyz' }, um).pedido, { op: 'meio', direcao: 'auto' });
  assert.deepEqual(montarPedidoCentral('marcadoresCriar', { modo: 'auto' }, um).pedido, { op: 'marcadoresCriar', auto: true });
  assert.deepEqual(montarPedidoCentral('marcadoresCriar', { modo: 'manual', itens: 'Introdução 1; Capítulo 1: 3; Anexos - pág. 10' }, um).pedido.itens,
    [{ titulo: 'Introdução', pagina: 1 }, { titulo: 'Capítulo 1', pagina: 3 }, { titulo: 'Anexos', pagina: 10 }]);
  assert.ok(montarPedidoCentral('marcadoresCriar', { modo: 'manual', itens: '' }, um).erro);
  assert.match(montarPedidoCentral('marcadoresCriar', { modo: 'manual', itens: 'Fim 11' }, um).erro, /não existe/);
  assert.match(montarPedidoCentral('marcadoresCriar', { modo: 'manual', itens: 'sem numero' }, um).erro, /Não entendi/);
  assert.ok(ferramentaDaCentral('timbre').descricao.includes('primeiro'));
});

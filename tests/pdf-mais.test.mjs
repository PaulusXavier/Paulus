// Ferramentas "mais" de PDF (shared/pdf-mais.mjs): tudo no aparelho. pdf.js e pdf-lib vêm de vendor/ (sem instalar nada).
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { carregarPDFLib } from './pdflib-carregar.mjs';
import { lerPedidoPdfMais, executarPdfMais, extrairTexto, buscarNoPdf, localizarSensiveis, tarjarPdf, acharPaginasEmBranco,
  removerPaginasEmBranco, recortarMargens, ajustarParaA4, paginasPorFolha, compararPdfs, tabelaParaCsv, textoParaPdf, comprimirPdf, extrairLinks } from '../shared/pdf-mais.mjs';

const PDFLib = carregarPDFLib();
const VENDOR = join(dirname(fileURLToPath(import.meta.url)), '..', 'vendor');
// No Node não há canvas: pdf.js só precisa dos nomes para carregar (aqui só se lê texto; desenhar é do navegador).
globalThis.DOMMatrix = globalThis.DOMMatrix || class DOMMatrix {};
globalThis.Path2D = globalThis.Path2D || class Path2D {};
const pdfjs = await import(pathToFileURL(join(VENDOR, 'pdf.min.mjs')).href);
pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(join(VENDOR, 'pdf.worker.min.mjs')).href;
const deps = { PDFLib, pdfjs };

async function fazer(paginas) {
  const doc = await PDFLib.PDFDocument.create(), f = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  paginas.forEach(function (linhas) {
    const pg = doc.addPage([300, 400]);
    (linhas || []).forEach(function (l, i) { pg.drawText(l, { x: 20, y: 360 - i * 20, size: 12, font: f }); });
  });
  return new Uint8Array(await doc.save());
}

test('lerPedidoPdfMais entende os pedidos principais', () => {
  const c = { temArquivo: true };
  assert.equal(lerPedidoPdfMais('tarjar o CPF e o telefone', c).op, 'tarjar');
  assert.deepEqual(lerPedidoPdfMais('tarjar o CPF e o telefone', c).padroes.sort(), ['cpf', 'telefone']);
  assert.deepEqual(lerPedidoPdfMais('destacar "prazo" no pdf', c), { op: 'destacar', termos: ['prazo'] });
  assert.equal(lerPedidoPdfMais('buscar "prazo" no pdf', c).op, 'buscar');
  assert.equal(lerPedidoPdfMais('extrair o texto do pdf', c).op, 'texto');
  assert.equal(lerPedidoPdfMais('remover as margens de 15 mm', c).mm, 15);
  assert.equal(lerPedidoPdfMais('colocar 4 páginas por folha', c).quantas, 4);
  assert.equal(lerPedidoPdfMais('como faço para tarjar?', c), null);
  assert.equal(lerPedidoPdfMais('tarjar o CPF', {}), null);   // sem arquivo e sem a palavra pdf
});

test('extrair texto, buscar e inspecionar', async () => {
  const b = await fazer([['Ficha de Maria', 'Prazo: 10 dias'], ['Segunda pagina']]);
  const t = await extrairTexto(deps, b, 'f.pdf');
  assert.ok(t.ok && t.conteudo.includes('Prazo: 10 dias') && t.arquivos[0].nome === 'f-texto.txt');
  const bu = await buscarNoPdf(deps, b, 'PRAZO');
  assert.equal(bu.achados.length, 1);
  assert.equal(bu.achados[0].pagina, 1);
});

test('localizar sensíveis: CPF, telefone e NIS, sem casar telefone dentro de CPF solto', async () => {
  const b = await fazer([['CPF 123.456.789-09', 'Tel (95) 99123-4567', 'CPF solto 12345678909']]);
  const r = await localizarSensiveis(deps, b, { padroes: ['cpf', 'telefone'] });
  const tipos = r.achados.map(a => a.tipo);
  assert.equal(tipos.filter(x => x === 'CPF').length >= 2, true);
  assert.equal(tipos.filter(x => x === 'telefone').length, 1);
});

test('tarja real sem renderizador no Node avisa em vez de falhar', async () => {
  const b = await fazer([['CPF 123.456.789-09']]);
  const r = await tarjarPdf(deps, b, { padroes: ['cpf'] }, 'f.pdf');
  assert.equal(r.ok, false);
});

test('tarja real com renderizador falso: página afetada vira imagem, a outra continua com texto', async () => {
  const b = await fazer([['CPF 123.456.789-09'], ['nada aqui']]);
  // PNG 1x1 válido
  const png = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));
  let chamadas = [];
  const d = { PDFLib, pdfjs, renderizar: async (i, op) => { chamadas.push({ i, op }); return png; } };
  const r = await tarjarPdf(d, b, { padroes: ['cpf'] }, 'f.pdf');
  assert.ok(r.ok, r.texto);
  assert.equal(chamadas.length, 1);
  assert.equal(chamadas[0].i, 0);
  assert.ok(chamadas[0].op.tarjas.length >= 1);
  const t = await extrairTexto(deps, r.arquivos[0].bytes, 'x');
  assert.ok(!t.conteudo.includes('123.456'), 'o CPF não pode sobrar no arquivo');
  assert.ok(t.conteudo.includes('nada aqui'));
});

test('destacar mantém o texto', async () => {
  const b = await fazer([['O prazo vence hoje']]);
  const r = await executarPdfMais({ op: 'destacar', termos: ['prazo'] }, [{ nome: 'a.pdf', bytes: b }], deps);
  assert.ok(r.ok && r.arquivos.length === 1, r.texto);
  assert.ok((await extrairTexto(deps, r.arquivos[0].bytes, 'x')).conteudo.includes('prazo'));
});

test('páginas em branco: acha e remove, e recusa quando todas são brancas', async () => {
  const b = await fazer([['texto'], [], ['mais texto'], []]);
  assert.deepEqual(await acharPaginasEmBranco(deps, b), [1, 3]);
  const r = await removerPaginasEmBranco(deps, b, 'a.pdf');
  assert.equal((await PDFLib.PDFDocument.load(r.arquivos[0].bytes)).getPageCount(), 2);
  const t = await removerPaginasEmBranco(deps, await fazer([[], []]), 'a.pdf');
  assert.equal(t.ok, false);
});

test('recortar, A4 e várias por folha', async () => {
  const b = await fazer([['a'], ['b'], ['c'], ['d'], ['e']]);
  const rc = await recortarMargens(deps, b, 10, 'a.pdf');
  const p = (await PDFLib.PDFDocument.load(rc.arquivos[0].bytes)).getPage(0).getSize();
  assert.ok(Math.abs(p.width - (300 - 2 * 10 * 72 / 25.4)) < 0.5);
  assert.equal((await recortarMargens(deps, b, 500, 'a.pdf')).ok, false);
  const a4 = await ajustarParaA4(deps, b, 'a.pdf');
  const s = (await PDFLib.PDFDocument.load(a4.arquivos[0].bytes)).getPage(0).getSize();
  assert.ok(Math.abs(s.width - 595.28) < 0.01);
  const pf = await paginasPorFolha(deps, b, 4, 'a.pdf');
  assert.equal((await PDFLib.PDFDocument.load(pf.arquivos[0].bytes)).getPageCount(), 2);
  assert.equal((await paginasPorFolha(deps, b, 3, 'a.pdf')).ok, false);
});

test('comparar, texto→PDF, tabela→CSV, links e comprimir', async () => {
  const a = await fazer([['um dois tres']]), b = await fazer([['um dois quatro']]);
  const c = await compararPdfs(deps, a, b);
  assert.equal(c.iguais, false);
  assert.match(c.texto, /palavra 3/);
  assert.equal((await compararPdfs(deps, a, a)).iguais, true);
  const tp = await textoParaPdf(deps, 'Olá mundo\n\nsegundo parágrafo', 'nota');
  assert.ok((await extrairTexto(deps, tp.arquivos[0].bytes, 'x')).conteudo.includes('Ol'));
  const tab = await fazer([['Nome', 'Idade']]);
  assert.equal((await tabelaParaCsv(deps, tab, 'a.pdf')).ok, false);
  assert.equal((await extrairLinks(deps, a)).links.length, 0);
  const cm = await comprimirPdf(deps, a, {}, 'a.pdf');
  assert.equal(cm.ok, true);
});

test('executarPdfMais: erros de uso viram texto', async () => {
  assert.equal((await executarPdfMais({ op: 'comparar' }, [{ nome: 'a', bytes: new Uint8Array(1) }], deps)).ok, false);
  assert.equal((await executarPdfMais({ op: 'texto' }, [], deps)).ok, false);
  const r = await executarPdfMais({ op: 'texto' }, [{ nome: 'a.pdf', bytes: new Uint8Array([1, 2, 3]) }], deps);
  assert.equal(r.ok, false);
});

test('pelo Paulus.perguntar: com PDF anexado a ferramenta roda no aparelho; sem PDF segue a Central', async () => {
  const { juntar } = await import('../scripts/build.mjs');
  globalThis.PDFLib = PDFLib;
  const raiz = {};
  new Function('self', juntar()).call(raiz, raiz);
  const Paulus = raiz.Paulus;
  Paulus.init({ app: 'umbrella', endpoint: '', conhecimento: [] });
  const b = await fazer([['a'], ['b']]);
  const r = await Paulus.perguntar('recortar as margens de 10 mm do pdf', { arquivos: [{ nome: 'ficha.pdf', bytes: b }] });
  assert.equal(r.tipo, 'pdf');
  assert.ok(r.ok, r.texto);
  assert.equal(r.arquivos[0].nome, 'ficha-recortado.pdf');
  assert.equal(r.arquivos[0].tipo, 'application/pdf');
  assert.equal(r.pergunta, '');
  // arquivo que não é PDF não ativa as ferramentas
  const n = await Paulus.perguntar('recortar as margens de 10 mm do pdf', { arquivos: [{ nome: 'x.txt', bytes: new Uint8Array([104, 105, 104, 105, 104]) }] });
  assert.ok(!(n.arquivos && n.arquivos.length));
  assert.equal(typeof Paulus.pdf.mais.executar, 'function');
});

test('A4 e várias páginas por folha não quebram com página totalmente vazia (sem conteúdo no arquivo)', async () => {
  const b = await fazer([['Página com texto'], [], ['Outra com texto']]);
  const a4 = await ajustarParaA4(deps, b, 'x.pdf');
  assert.equal(a4.ok, true, a4.texto);
  assert.equal((await PDFLib.PDFDocument.load(a4.arquivos[0].bytes)).getPageCount(), 3, 'a página vazia continua no lugar (em branco)');
  const f2 = await paginasPorFolha(deps, b, 2, 'x.pdf');
  assert.equal(f2.ok, true, f2.texto);
  assert.equal((await PDFLib.PDFDocument.load(f2.arquivos[0].bytes)).getPageCount(), 2);
  const f4 = await paginasPorFolha(deps, b, 4, 'x.pdf');
  assert.equal(f4.ok, true, f4.texto);
  assert.equal((await PDFLib.PDFDocument.load(f4.arquivos[0].bytes)).getPageCount(), 1);
});

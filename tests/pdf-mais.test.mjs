// Ferramentas "mais" de PDF (shared/pdf-mais.mjs): tudo no aparelho. pdf.js e pdf-lib vêm de vendor/ (sem instalar nada).
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { carregarPDFLib } from './pdflib-carregar.mjs';
import { sugestoesDaCentral, montarPedidoCentral } from '../shared/pdf-central-local.mjs';
import { lerPedidoPdfMais, executarPdfMais, extrairTexto, buscarNoPdf, localizarSensiveis, tarjarPdf, acharPaginasEmBranco,
  removerPaginasEmBranco, recortarMargens, ajustarParaA4, paginasPorFolha, compararPdfs, tabelaParaCsv, textoParaPdf, comprimirPdf, extrairLinks, repararPdf } from '../shared/pdf-mais.mjs';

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

// ---------------------------------------------------------------- ferramentas novas (v2)
import { lerPaginasComTexto, paginasPorTermo, intercalarFrenteVerso, removerAnotacoes, listarMarcadores, extrairImagensDoPdf, contarPalavras, inserirPaginasEmBranco, dividirNasBrancas } from '../shared/pdf-mais.mjs';
import { lerPedidoDePdf } from '../shared/pdf.mjs';
const JPG_24 = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAYABgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDCooorzj7EKKKKACiiigAooooA/9k=';
const nPag = async (r, i = 0) => (await PDFLib.PDFDocument.load(r.arquivos[i].bytes)).getPageCount();

test('v2: páginas por palavra — extrair e remover (sem acento/maiúscula), avisa quando nada acha', async () => {
  const b = await fazer([['Relatório de visita'], ['Prazo de 10 dias'], ['Outra página'], ['PRAZO final']]);
  const e = await paginasPorTermo(deps, b, ['prazo'], 'extrair', 'x.pdf');
  assert.equal(e.ok, true); assert.equal(await nPag(e), 2);
  const r = await paginasPorTermo(deps, b, ['prazo'], 'remover', 'x.pdf');
  assert.equal(await nPag(r), 2);
  const nada = await paginasPorTermo(deps, b, ['inexistente'], 'extrair', 'x.pdf');
  assert.equal(nada.ok, true); assert.equal((nada.arquivos || []).length, 0);
  const todas = await paginasPorTermo(deps, await fazer([['prazo'], ['prazo']]), ['prazo'], 'remover', 'x.pdf');
  assert.equal(todas.ok, false);
  assert.equal((await paginasPorTermo(deps, await fazer([[], []]), ['a'], 'extrair', 'x.pdf')).ok, false);
});

test('v2: intercalar frente e verso (normal e verso invertido) e recusa contagens diferentes', async () => {
  const f = await fazer([['F1'], ['F2'], ['F3']]), v = await fazer([['V1'], ['V2'], ['V3']]);
  const r = await intercalarFrenteVerso(deps, f, v, {}, 'x.pdf');
  assert.equal(r.ok, true); assert.equal(await nPag(r), 6);
  const ordem = async (res) => (await lerPaginasComTexto(deps, res.arquivos[0].bytes)).map(p => p.texto);
  assert.deepEqual(await ordem(r), ['F1', 'V1', 'F2', 'V2', 'F3', 'V3']);
  const inv = await intercalarFrenteVerso(deps, f, await fazer([['V3'], ['V2'], ['V1']]), { versoInvertido: true }, 'x.pdf');
  assert.deepEqual(await ordem(inv), ['F1', 'V1', 'F2', 'V2', 'F3', 'V3']);
  assert.equal((await intercalarFrenteVerso(deps, f, await fazer([['V1']]), {}, 'x.pdf')).ok, false);
});

test('v2: remover anotações tira comentário/destaque e mantém link e campo de formulário', async () => {
  const d = await PDFLib.PDFDocument.create(), pg = d.addPage([300, 400]), ctx = d.context, N = PDFLib.PDFName, rect = ctx.obj([10, 10, 100, 40]);
  const mk = (sub, extra) => ctx.register(ctx.obj(Object.assign({ Type: 'Annot', Subtype: sub, Rect: rect }, extra || {})));
  pg.node.set(N.of('Annots'), ctx.obj([mk('Text', { Contents: PDFLib.PDFString.of('nota') }), mk('Highlight'), mk('Link'), mk('Widget')]));
  const b = new Uint8Array(await d.save());
  const r = await removerAnotacoes(deps, b, 'x.pdf');
  assert.equal(r.ok, true); assert.match(r.texto, /2 anotação/);
  const depois = (await PDFLib.PDFDocument.load(r.arquivos[0].bytes)).getPage(0).node.Annots();
  assert.equal(depois.size(), 2);
  const limpo = await removerAnotacoes(deps, await fazer([['a']]), 'x.pdf');
  assert.equal((limpo.arquivos || []).length, 0);
});

test('v2: listar marcadores com página, e aviso quando não há', async () => {
  const d = await PDFLib.PDFDocument.create(), ctx = d.context, N = PDFLib.PDFName;
  const p1 = d.addPage([300, 400]), p2 = d.addPage([300, 400]);
  const raiz = ctx.nextRef(), a = ctx.nextRef(), b = ctx.nextRef();
  ctx.assign(a, ctx.obj({ Title: PDFLib.PDFHexString.fromText('Capítulo 1'), Parent: raiz, Next: b, Dest: [p1.ref, N.of('Fit')] }));
  ctx.assign(b, ctx.obj({ Title: PDFLib.PDFHexString.fromText('Capítulo 2'), Parent: raiz, Prev: a, Dest: [p2.ref, N.of('Fit')] }));
  ctx.assign(raiz, ctx.obj({ Type: 'Outlines', First: a, Last: b, Count: 2 }));
  d.catalog.set(N.of('Outlines'), raiz);
  const r = await listarMarcadores(deps, new Uint8Array(await d.save()));
  assert.match(r.texto, /2 marcador/); assert.match(r.conteudo, /Capítulo 1 \(pág\. 1\)/); assert.match(r.conteudo, /Capítulo 2 \(pág\. 2\)/);
  assert.match((await listarMarcadores(deps, await fazer([['a']]))).texto, /não tem marcadores/);
});

test('v2: extrair imagens JPEG do PDF (sem perda) e avisa quando não há imagem', async () => {
  const d = await PDFLib.PDFDocument.create(), pg = d.addPage([300, 400]), jpg = Uint8Array.from(Buffer.from(JPG_24, 'base64'));
  pg.drawImage(await d.embedJpg(jpg), { x: 20, y: 20, width: 50, height: 50 });
  const r = await extrairImagensDoPdf(deps, new Uint8Array(await d.save()), 'x.pdf');
  assert.equal(r.ok, true); assert.equal(r.arquivos.length, 1);
  assert.equal(r.arquivos[0].tipo, 'image/jpeg'); assert.deepEqual(Array.from(r.arquivos[0].bytes), Array.from(jpg));
  assert.match((await extrairImagensDoPdf(deps, await fazer([['só texto']]), 'x.pdf')).texto, /Não achei imagens/);
});

test('v2: contar palavras e recusar PDF sem texto', async () => {
  const r = await contarPalavras(deps, await fazer([['um dois tres'], ['quatro cinco']]));
  assert.equal(r.ok, true); assert.equal(r.palavras, 5); assert.equal(r.paginas, 2);
  assert.equal((await contarPalavras(deps, await fazer([[]]))).ok, false);
});

test('v2: inserir página em branco (início, fim, antes, depois, várias) e página inexistente', async () => {
  const b = await fazer([['A'], ['B'], ['C']]);
  const txt = async (r) => (await lerPaginasComTexto(deps, r.arquivos[0].bytes)).map(p => p.texto);
  assert.deepEqual(await txt(await inserirPaginasEmBranco(deps, b, { onde: 'depois', pagina: 1 }, 'x.pdf')), ['A', '', 'B', 'C']);
  assert.deepEqual(await txt(await inserirPaginasEmBranco(deps, b, { onde: 'antes', pagina: 3 }, 'x.pdf')), ['A', 'B', '', 'C']);
  assert.deepEqual(await txt(await inserirPaginasEmBranco(deps, b, { onde: 'inicio' }, 'x.pdf')), ['', 'A', 'B', 'C']);
  assert.deepEqual(await txt(await inserirPaginasEmBranco(deps, b, { onde: 'fim', quantas: 2 }, 'x.pdf')), ['A', 'B', 'C', '', '']);
  assert.equal((await inserirPaginasEmBranco(deps, b, { onde: 'depois', pagina: 9 }, 'x.pdf')).ok, false);
});

test('v2: dividir nas páginas em branco (separadoras não entram) e avisa quando não há', async () => {
  const b = await fazer([['A1'], ['A2'], [], ['B1'], [], ['C1'], ['C2'], ['C3']]);
  const r = await dividirNasBrancas(deps, b, 'pilha.pdf');
  assert.equal(r.ok, true); assert.equal(r.arquivos.length, 3);
  assert.deepEqual([await nPag(r, 0), await nPag(r, 1), await nPag(r, 2)], [2, 1, 3]);
  assert.equal((await dividirNasBrancas(deps, await fazer([['a'], ['b']]), 'x.pdf')).arquivos.length, 0);
});

test('v2: leitor de pedidos entende os novos comandos e o pdf.mjs não os rouba', () => {
  const c = { temArquivo: true };
  const m = (t) => lerPedidoPdfMais(t, c);
  assert.deepEqual(m('extrair as páginas que contêm "prazo"'), { op: 'paginasTermo', termos: ['prazo'], modo: 'extrair' });
  assert.equal(m('remover as páginas que contêm "rascunho"').modo, 'remover');
  assert.equal(m('intercalar frente e verso, verso invertido').versoInvertido, true);
  assert.equal(m('remover os comentários do pdf').op, 'anotacoes');
  assert.equal(m('listar os marcadores do pdf').op, 'marcadores');
  assert.equal(m('extrair as imagens do pdf').op, 'imagensDentro');
  assert.equal(m('contar as palavras do pdf').op, 'contar');
  assert.equal(m('dividir o pdf nas páginas em branco').op, 'dividirBrancas');
  assert.equal(m('remover páginas em branco').op, 'brancas');
  assert.deepEqual(m('inserir 2 páginas em branco depois da página 3'), { op: 'inserirBranca', quantas: 2, onde: 'depois', pagina: 3 });
  assert.equal(m('adicionar página em branco no início').onde, 'inicio');
  for (const t of ['remover as páginas que contêm "rascunho"', 'dividir o pdf nas páginas em branco', 'extrair as imagens do pdf', 'inserir página em branco no fim']) {
    const p = lerPedidoDePdf(t, c); assert.equal(!!(p && (p.operacoes || []).length), false, 'pdf.mjs não pode pegar: ' + t);
  }
});

// ---------------------------------------------------------------- ferramentas novas (v3)
import { trechosDoPdf, resumirPdf, dadosDoPdf, dividirPorTamanho, removerPaginasDuplicadas } from '../shared/pdf-mais.mjs';

test('v3: trechos sobre uma palavra (com página, sem acento) e aviso quando não há', async () => {
  const b = await fazer([['O prazo para entrega e de 10 dias. Outra frase sem o assunto.'], ['Nada aqui.', 'O PRAZO final termina em marco.']]);
  const r = await trechosDoPdf(deps, b, 'prazo');
  assert.equal(r.ok, true); assert.match(r.texto, /2 frase/); assert.match(r.conteudo, /\(pág\. 1\)/); assert.match(r.conteudo, /\(pág\. 2\)/);
  assert.match((await trechosDoPdf(deps, b, 'inexistente')).texto, /Nenhuma frase/);
  assert.equal((await trechosDoPdf(deps, await fazer([[]]), 'x')).ok, false);
});

test('v3: resumo por seleção de frases devolve frases literais do documento, na ordem, e recusa PDF sem texto', async () => {
  const frases = ['O programa atende familias em situacao de vulnerabilidade social no territorio.', 'As familias do programa recebem acompanhamento mensal da equipe tecnica do CRAS.',
    'O acompanhamento das familias inclui visitas domiciliares e atendimentos individuais.', 'Hoje choveu bastante durante a tarde na cidade inteira de manha.', 'A equipe tecnica registra o acompanhamento das familias no prontuario do programa.',
    'Um cafe foi servido na reuniao de equipe antes do inicio dos trabalhos hoje.'];
  const dl = await PDFLib.PDFDocument.create(), fl = await dl.embedFont(PDFLib.StandardFonts.Helvetica);   // página larga: o pdf.js não devolve texto fora da página
  [frases.slice(0, 3), frases.slice(3)].forEach(ls => { const pg = dl.addPage([900, 400]); ls.forEach((l, i) => pg.drawText(l, { x: 20, y: 360 - i * 20, size: 10, font: fl })); });
  const b = new Uint8Array(await dl.save());
  const r = await resumirPdf(deps, b, 3, 'x.pdf');
  assert.equal(r.ok, true);
  const linhas = r.conteudo.split('\n'); assert.equal(linhas.length, 3);
  linhas.forEach(l => assert.ok(frases.some(f => l.includes(f)), 'frase tem de ser cópia literal: ' + l));
  assert.ok(!/choveu|cafe/.test(r.conteudo), 'frases fora do assunto principal não entram');
  assert.equal((await resumirPdf(deps, await fazer([[]]), 3, 'x.pdf')).ok, false);
});

test('v3: levantamento de dados (datas, valores, CPF, e-mail, telefone) sem confundir CPF com telefone', async () => {
  const b = await fazer([['Nascimento 12/03/1980, CPF 123.456.789-09', 'Contato maria@exemplo.com Tel (95) 99999-1234', 'Valor R$ 1.412,00 em 5 de maio de 2026']]);
  const r = await dadosDoPdf(deps, b, null, 'x.pdf');
  assert.equal(r.ok, true);
  assert.match(r.conteudo, /Data \(2\)/); assert.match(r.conteudo, /12\/03\/1980/); assert.match(r.conteudo, /5 de maio de 2026/);
  assert.match(r.conteudo, /CPF \(1\)/); assert.match(r.conteudo, /E-mail \(1\)/); assert.match(r.conteudo, /Telefone \(1\)/); assert.match(r.conteudo, /R\$ 1\.412,00/);
  const so = await dadosDoPdf(deps, b, ['email'], 'x.pdf');
  assert.ok(!/CPF|Telefone/.test(so.conteudo));
  assert.match((await dadosDoPdf(deps, await fazer([['sem dados aqui']]), null, 'x.pdf')).texto, /Não achei/);
});

test('v3: dividir por tamanho respeita o limite, mantém todas as páginas e não divide o que já cabe', async () => {
  const d = await PDFLib.PDFDocument.create(), f = await d.embedFont(PDFLib.StandardFonts.Helvetica);
  const rnd = () => Array.from({ length: 12 }, () => Math.random().toString(36).slice(2)).join('');   // texto pouco compressível
  for (let i = 1; i <= 200; i++) { const pg = d.addPage([595, 842]); for (let k = 0; k < 40; k++) pg.drawText('Pagina ' + i + ' linha ' + k + ' ' + rnd(), { x: 20, y: 800 - k * 18, size: 9, font: f }); }
  const b = new Uint8Array(await d.save()), limMb = b.length / 1048576 / 3;
  const r = await dividirPorTamanho(deps, b, limMb, 'g.pdf');
  assert.equal(r.ok, true); assert.ok(r.arquivos.length >= 3, 'partes: ' + r.arquivos.length);
  let soma = 0; for (let i = 0; i < r.arquivos.length; i++) { assert.ok(r.arquivos[i].bytes.length <= limMb * 1048576 * 1.001, 'parte ' + i + ' passou do limite'); soma += await nPag(r, i); }
  assert.equal(soma, 200);
  const cabe = await dividirPorTamanho(deps, b, 50, 'g.pdf'); assert.equal(cabe.arquivos.length, 0);
  assert.equal((await dividirPorTamanho(deps, b, 0.01, 'g.pdf')).ok, false);
});

test('v3: remover páginas duplicadas mantém a primeira e ignora páginas quase vazias', async () => {
  const t = ['Relatorio de visita domiciliar numero um da familia Silva'];
  const b = await fazer([t, ['Outra pagina com conteudo diferente bem longo aqui dentro'], t, ['x'], ['x'], t]);
  const r = await removerPaginasDuplicadas(deps, b, 'x.pdf');
  assert.equal(r.ok, true); assert.equal(await nPag(r), 4);
  assert.equal((await removerPaginasDuplicadas(deps, await fazer([t, ['Texto totalmente diferente e longo o bastante para valer']]), 'x.pdf')).arquivos.length, 0);
});

test('v3: leitor de pedidos entende os comandos novos e o pdf.mjs não os rouba', () => {
  const c = { temArquivo: true }, m = (t) => lerPedidoPdfMais(t, c);
  assert.deepEqual(m('o que o pdf diz sobre "prazo"'), { op: 'trechos', termo: 'prazo' });
  assert.equal(m('resuma o pdf em 8 frases').quantas, 8); assert.equal(m('resumir o pdf').op, 'resumo');
  assert.deepEqual(m('extrair os e-mails e telefones do pdf').quais.sort(), ['email', 'telefone']);
  assert.deepEqual(m('dividir o pdf em partes de até 2,5 MB'), { op: 'dividirTamanho', mb: 2.5 });
  assert.equal(m('remover as páginas repetidas').op, 'duplicadas');
  assert.equal(m('tarjar o CPF').op, 'tarjar'); assert.equal(m('buscar "prazo" no pdf').op, 'buscar'); assert.equal(m('como resumir um pdf?'), null);
  for (const t of ['dividir o pdf em partes de até 5 MB', 'remover as páginas duplicadas']) { const p = lerPedidoDePdf(t, c); assert.equal(!!(p && (p.operacoes || []).length), false, t); }
  const p3 = lerPedidoDePdf('dividir o pdf em 3 partes', c); assert.ok(p3.operacoes.length, 'dividir em N partes continua no pdf.mjs');
});

// ---------------------------------------------------------------- ferramentas novas (v4)
import { conferirAntesDeEnviar, camposParaCsv, verificarAcessibilidade, extrairAnexos, textoDoPedidoParaPdf } from '../shared/pdf-mais.mjs';

test('v4: conferir antes de enviar aponta dado pessoal, dados ocultos, comentário, página em branco e campo vazio', async () => {
  const d = await PDFLib.PDFDocument.create(), f = await d.embedFont(PDFLib.StandardFonts.Helvetica), N = PDFLib.PDFName, ctx = d.context;
  const p1 = d.addPage([400, 400]); p1.drawText('Maria CPF 123.456.789-09 tel (95) 99999-1234', { x: 10, y: 350, size: 8, font: f });
  d.addPage([400, 400]);   // em branco
  d.addPage([300, 300]).drawText('outro tamanho', { x: 10, y: 250, size: 10, font: f });
  d.getForm().createTextField('Nome').addToPage(p1, { x: 10, y: 300, width: 150, height: 20 });
  p1.node.set(N.of('Annots'), ctx.obj([...(p1.node.Annots() ? p1.node.Annots().asArray() : []), ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Highlight', Rect: [10, 10, 50, 30] }))]));
  d.setAuthor('Paulo'); d.setTitle('Ficha');
  const r = await conferirAntesDeEnviar(deps, new Uint8Array(await d.save()));
  assert.equal(r.ok, true);
  for (const re of [/Dados pessoais no texto/, /Página\(s\) em branco: 2/, /tamanhos diferentes/, /Dados ocultos.*Paulo/, /1 comentário/, /campo\(s\) de formulário vazio/]) assert.match(r.conteudo, re);
  const limpo = await conferirAntesDeEnviar(deps, await fazer([['Texto simples sem dado nenhum aqui dentro']]));
  assert.ok(limpo.conteudo.split('\n').filter(l => l.startsWith('⚠')).every(l => /Dados ocultos/.test(l)), limpo.conteudo);   // só sobra o aviso de "criado em pdf-lib" que o próprio pdf-lib grava
});

test('v4: campos de formulário de vários PDFs viram um CSV (uma linha por arquivo, colunas unidas)', async () => {
  const mk = async (nome, cidade, recebe) => { const d = await PDFLib.PDFDocument.create(), p = d.addPage([400, 400]), fm = d.getForm();
    const n = fm.createTextField('Nome'); n.setText(nome); n.addToPage(p, { x: 10, y: 300, width: 150, height: 20 });
    if (cidade) { const c = fm.createTextField('Cidade'); c.setText(cidade); c.addToPage(p, { x: 10, y: 250, width: 150, height: 20 }); }
    const k = fm.createCheckBox('Recebe'); if (recebe) k.check(); k.addToPage(p, { x: 10, y: 200, width: 14, height: 14 });
    return { nome, bytes: new Uint8Array(await d.save()) }; };
  const a = await mk('a.pdf', 'Boa Vista', true), b = await mk('b.pdf', '', false); b.nome = 'b.pdf'; a.nome = 'a.pdf';
  const r = await camposParaCsv(deps, [{ nome: 'a.pdf', bytes: a.bytes }, { nome: 'b.pdf', bytes: b.bytes }]);
  assert.equal(r.ok, true);
  const l = r.conteudo.split('\n'); assert.equal(l.length, 3);
  assert.match(l[0], /Arquivo;Nome;Cidade;Recebe/); assert.match(l[1], /a\.pdf;a\.pdf;Boa Vista;Sim/); assert.match(l[2], /b\.pdf;b\.pdf;;Não/);
  assert.equal((await camposParaCsv(deps, [{ nome: 'x.pdf', bytes: await fazer([['sem campos']]) }])).ok, false);
});

test('v4: acessibilidade aponta falta de título, idioma e estrutura, e reconhece o que existe', async () => {
  const r = await verificarAcessibilidade(deps, await fazer([['Texto da página um do documento']]));
  assert.equal(r.ok, true); assert.match(r.conteudo, /✔ Todas as páginas têm texto/); assert.match(r.conteudo, /⚠ Sem título/); assert.match(r.conteudo, /⚠ Idioma/); assert.match(r.conteudo, /⚠ Sem estrutura marcada/);
  const d = await PDFLib.PDFDocument.create(); d.addPage([300, 300]).drawText('texto', { x: 10, y: 10, size: 10 }); d.setTitle('Meu doc');
  d.catalog.set(PDFLib.PDFName.of('Lang'), PDFLib.PDFString.of('pt-BR')); d.catalog.set(PDFLib.PDFName.of('MarkInfo'), d.context.obj({ Marked: true }));
  const bom = await verificarAcessibilidade(deps, new Uint8Array(await d.save())); assert.equal(bom.falta, 0, bom.conteudo);
  assert.match((await verificarAcessibilidade(deps, await fazer([[]]))).conteudo, /Sem texto selecionável/);
});

test('v4: extrair anexos embutidos no PDF (e aviso quando não há)', async () => {
  const d = await PDFLib.PDFDocument.create(); d.addPage([300, 300]);
  await d.attach(new TextEncoder().encode('conteudo do anexo'), 'nota.txt', { mimeType: 'text/plain', description: 'x' });
  const r = await extrairAnexos(deps, new Uint8Array(await d.save()), 'x.pdf');
  assert.equal(r.ok, true); assert.equal(r.arquivos.length, 1); assert.equal(r.arquivos[0].nome, 'nota.txt');
  assert.equal(new TextDecoder().decode(r.arquivos[0].bytes), 'conteudo do anexo');
  assert.equal((await extrairAnexos(deps, await fazer([['a']]), 'x.pdf')).arquivos.length, 0);
});

test('v4: texto digitado na conversa vira PDF (sem anexo), com parágrafos e título; perguntas não disparam', async () => {
  const t = 'criar um pdf com o texto: Relatório de visita\n\nA família foi atendida hoje e recebeu orientações sobre o benefício.';
  const ped = lerPedidoPdfMais(t, { temArquivo: false });
  assert.equal(ped.op, 'textoPdf'); assert.match(ped.texto, /^Relatório de visita\n\nA família/);
  const r = await executarPdfMais(ped, [], { PDFLib });
  assert.equal(r.ok, true); assert.equal(await nPag(r), 1);
  assert.equal(textoDoPedidoParaPdf('gere um pdf com o título "Ata" e o texto: Aos trinta dias do mês de novembro, reuniu-se a equipe.').titulo, 'Ata');
  assert.equal(textoDoPedidoParaPdf('faça um pdf com o texto "Declaro para os devidos fins que compareceu ao CRAS."').texto.startsWith('Declaro'), true);
  for (const x of ['como criar um pdf com texto?', 'criar um pdf', 'criar um pdf com o texto: curto']) assert.equal(textoDoPedidoParaPdf(x), null, x);
});

test('v4: leitor de pedidos dos comandos novos, sem o pdf.mjs roubar', () => {
  const c = { temArquivo: true }, m = (t) => lerPedidoPdfMais(t, c);
  assert.equal(m('conferir o pdf antes de enviar').op, 'conferir'); assert.equal(m('está pronto para enviar este pdf?').op, 'conferir');
  assert.equal(m('checar a acessibilidade do pdf').op, 'acessibilidade');
  assert.equal(m('exportar os campos do formulário para planilha').op, 'camposCsv'); assert.equal(m('extrair os anexos do pdf').op, 'anexos');
  assert.equal(m('como conferir um pdf antes de enviar?'), null);
  const p = lerPedidoDePdf('juntar os formulários preenchidos em uma planilha csv', c); assert.equal(!!(p && (p.operacoes || []).length), false);
  assert.ok(lerPedidoDePdf('listar os campos do pdf', c).operacoes.length, 'listar campos continua no pdf.mjs');
});


// ---- Reparar PDF: amostras quebradas de jeitos diferentes
// Sem object streams: o texto do PDF fica legível byte a byte, como nos arquivos simples que a gente corrompe nos testes.
async function fazerSimples(paginas) {
  const doc = await PDFLib.PDFDocument.create(), f = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  paginas.forEach(function (linhas) {
    const pg = doc.addPage([300, 400]);
    (linhas || []).forEach(function (l, i) { pg.drawText(l, { x: 20, y: 360 - i * 20, size: 12, font: f }); });
  });
  return new Uint8Array(await doc.save({ useObjectStreams: false }));
}
async function amostrasQuebradas() {
  const bom = await fazerSimples([['Pagina 1 texto'], ['Pagina 2 texto'], ['Pagina 3 texto']]);
  const txt = Buffer.from(bom).toString('latin1'), mk = (t) => Uint8Array.from(Buffer.from(t, 'latin1'));
  return {
    bom,
    lixoAntes: mk('GARBAGE\r\n\r\n' + txt),
    truncado: bom.slice(0, bom.length - 250),
    xrefQuebrado: mk(txt.replace(/startxref\s+\d+/, 'startxref\n99999').replace(/xref\n0 \d+/, 'xref\n0 9')),
    semTrailer: mk(txt.slice(0, txt.indexOf('xref\n'))),
    semRoot: mk(txt.replace(/\/Root \d+ 0 R/, ''))
  };
}
async function textoDe(bytes) {
  const d = await pdfjs.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false }).promise;
  let t = '';
  for (let i = 1; i <= d.numPages; i++) t += (await (await d.getPage(i)).getTextContent()).items.map((x) => x.str).join('') + '|';
  return t;
}

test('lerPedidoPdfMais entende pedido de reparo e não rouba "extrair texto"', () => {
  const m = (t) => lerPedidoPdfMais(t, { temArquivo: true });
  assert.equal(m('reparar este pdf danificado').op, 'reparar');
  assert.equal(m('consertar o pdf corrompido').op, 'reparar');
  assert.equal(m('meu pdf não abre').op, 'reparar');
  assert.equal(m('extrair texto do pdf').op, 'texto');
  assert.equal(m('recuperar o texto do pdf').op, 'texto');
});

test('repararPdf recupera PDFs com tabela de endereços, trailer ou raiz quebrados', async () => {
  const a = await amostrasQuebradas();
  for (const k of ['bom', 'lixoAntes', 'truncado', 'xrefQuebrado', 'semTrailer', 'semRoot']) {
    const r = await repararPdf(deps, a[k], 'quebrado.pdf');
    assert.equal(r.ok, true, k + ': ' + r.texto);
    assert.equal(r.arquivos[0].nome, 'quebrado-reparado.pdf', k);
    assert.equal(await textoDe(r.arquivos[0].bytes), 'Pagina 1 texto|Pagina 2 texto|Pagina 3 texto|', k);
  }
});

test('repararPdf recupera só as páginas que sobraram num arquivo cortado', async () => {
  const bom = await fazerSimples([['Pagina 1 texto'], ['Pagina 2 texto'], ['Pagina 3 texto']]);
  const r = await repararPdf(deps, bom.slice(0, Math.floor(bom.length * 0.6)), 'metade.pdf');
  assert.equal(r.ok, true, r.texto);
  assert.ok(r.paginas >= 1 && r.paginas < 3);
  assert.equal((await PDFLib.PDFDocument.load(r.arquivos[0].bytes)).getPageCount(), r.paginas);
});

test('repararPdf explica o que houve com arquivo vazio, não-PDF e só cabeçalho', async () => {
  const mk = (t) => Uint8Array.from(Buffer.from(t, 'latin1'));
  const vazio = await repararPdf(deps, new Uint8Array(0), 'a.pdf');
  assert.equal(vazio.ok, false); assert.match(vazio.texto, /vazio/);
  const nao = await repararPdf(deps, mk('hello world, not a pdf'), 'a.pdf');
  assert.equal(nao.ok, false); assert.match(nao.texto, /não parece um PDF/);
  const cab = await repararPdf(deps, mk('%PDF-1.4\n'), 'a.pdf');
  assert.equal(cab.ok, false); assert.match(cab.texto, /danificada demais/); assert.deepEqual(cab.arquivos, []);
});

test('repararPdf não mexe no original e funciona pelo executarPdfMais', async () => {
  const a = await amostrasQuebradas(), antes = Buffer.from(a.truncado).toString('hex');
  const r = await executarPdfMais({ op: 'reparar' }, [{ nome: 'x.pdf', bytes: a.truncado }], deps);
  assert.equal(r.ok, true, r.texto);
  assert.equal(Buffer.from(a.truncado).toString('hex'), antes);
});

test('repararPdf diz a verdade quando o arquivo cortado perdeu objetos comprimidos', async () => {
  const comprimido = await fazer([['Pagina 1 texto'], ['Pagina 2 texto']]);
  const r = await repararPdf(deps, comprimido.slice(0, comprimido.length - 250), 'cortado.pdf');
  assert.equal(r.ok, false); assert.deepEqual(r.arquivos, []);
  assert.match(r.texto, /danificada demais|original não foi alterado/);
});

test('Central: PDF que não abre ganha a sugestão "Reparar", e a ferramenta monta o pedido', () => {
  const s = sugestoesDaCentral({ nArquivos: 1, nPdfs: 1, paginas: 0, comTexto: 0, danificado: true, bytes: 1000 });
  assert.equal(s[0].id, 'reparar');
  assert.ok(!sugestoesDaCentral({ nArquivos: 1, nPdfs: 1, paginas: 2, comTexto: 2, bytes: 1000 }).some((x) => x.id === 'reparar'));
  const m = montarPedidoCentral('reparar', {}, { nArquivos: 1, nPdfs: 1 });
  assert.equal(m.via, 'mais'); assert.equal(m.pedido.op, 'reparar');
  assert.ok(montarPedidoCentral('reparar', {}, { nArquivos: 0, nPdfs: 0 }).erro);
});

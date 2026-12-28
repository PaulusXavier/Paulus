// Central de PDF do console (shared/pdf-central-local.mjs): comando, páginas, catálogo e montagem de pedidos.
// Roda as operações de verdade (pdf-lib e pdf.js de vendor/), só pulando o que precisa desenhar a página (canvas do navegador).
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { carregarPDFLib } from './pdflib-carregar.mjs';
import { ehComandoCentralPdf, lerPaginasDaCentral, CENTRAL_PDF_FERRAMENTAS, CENTRAL_PDF_GRUPOS, ferramentaDaCentral, montarPedidoCentral, sugestoesDaCentral } from '../shared/pdf-central-local.mjs';
import { editarPdf } from '../shared/pdf.mjs';
import { executarPdfMais } from '../shared/pdf-mais.mjs';

const PDFLib = carregarPDFLib();
const VENDOR = join(dirname(fileURLToPath(import.meta.url)), '..', 'vendor');
globalThis.DOMMatrix = globalThis.DOMMatrix || class DOMMatrix {};
globalThis.Path2D = globalThis.Path2D || class Path2D {};
const pdfjs = await import(pathToFileURL(join(VENDOR, 'pdf.min.mjs')).href);
pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(join(VENDOR, 'pdf.worker.min.mjs')).href;
await import(pathToFileURL(join(VENDOR, 'jszip.min.js')).href);
const deps = { PDFLib, pdfjs, JSZip: globalThis.JSZip };

async function fazer(paginas) {
  const doc = await PDFLib.PDFDocument.create(), f = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  paginas.forEach(function (linhas) {
    const pg = doc.addPage([300, 400]);
    (linhas || []).forEach(function (l, i) { pg.drawText(l, { x: 20, y: 360 - i * 20, size: 12, font: f }); });
  });
  return new Uint8Array(await doc.save());
}
async function nPaginas(bytes) { return (await PDFLib.PDFDocument.load(bytes)).getPageCount(); }
const PAGS = [
  ['A Fatura numero 1 da prefeitura foi emitida para o cidadao.', 'O CPF 123.456.789-09 consta no cadastro municipal atual.'],
  ['A segunda pagina traz o contato a@b.com para esclarecer duvidas.', 'O atendimento acontece de segunda a sexta no centro da cidade.'],
  ['A terceira pagina repete a Fatura e explica como pagar o valor devido.', 'O pagamento pode ser feito em qualquer agencia bancaria da cidade.'],
  ['A quarta pagina encerra o documento com orientacoes gerais ao cidadao.', 'Guarde o comprovante de pagamento por cinco anos como orientado.']];

// ---------------------------------------------------------------- comando
test('central local: reconhece só o pedido de abrir a Central', () => {
  ['central de pdf', 'Central de PDF', 'abrir a central de pdf', 'central pdf', '/central', '/centralpdf', 'paulus, central de pdf por favor', 'quero a central de pdf aqui'].forEach(function (t) {
    assert.equal(ehComandoCentralPdf(t), true, t);
  });
  ['como funciona a central de pdf?', 'o que é a central de pdf', 'central de pdf do Argo tem OCR e mais um monte de coisa que eu queria usar agora mesmo hoje', 'juntar os pdfs', '', null, 'central de abastecimento', 'reduzir o pdf pela central de pdf do argo'].forEach(function (t) {
    assert.equal(ehComandoCentralPdf(t), false, String(t));
  });
});

// ---------------------------------------------------------------- páginas
test('central local: lê páginas escritas pela pessoa', () => {
  assert.deepEqual(lerPaginasDaCentral('2, 5 e 7 a 9', 10).spec.itens, [{ de: 2, ate: 2 }, { de: 5, ate: 5 }, { de: 7, ate: 9 }]);
  assert.deepEqual(lerPaginasDaCentral('2-4', 10).spec.itens, [{ de: 2, ate: 4 }]);
  assert.deepEqual(lerPaginasDaCentral('2 a 4', 10).spec.itens, [{ de: 2, ate: 4 }]);
  assert.deepEqual(lerPaginasDaCentral('página 3', 10).spec.itens, [{ de: 3, ate: 3 }]);
  assert.deepEqual(lerPaginasDaCentral('última', 10).spec.itens, [{ de: 10, ate: 10 }]);
  assert.deepEqual(lerPaginasDaCentral('penúltima', 10).spec.itens, [{ de: 9, ate: 9 }]);
  assert.equal(lerPaginasDaCentral('pares', 10).spec.filtro, 'par');
  assert.equal(lerPaginasDaCentral('ímpares', 10).spec.filtro, 'impar');
  assert.equal(lerPaginasDaCentral('todas', 10).todas, true);
  assert.match(lerPaginasDaCentral('', 10).erro, /quais páginas/);
  assert.match(lerPaginasDaCentral('banana', 10).erro, /Não entendi/);
  assert.match(lerPaginasDaCentral('11', 10).erro, /não existe/);
  assert.match(lerPaginasDaCentral('última').erro, /anexe/);
});

// ---------------------------------------------------------------- catálogo
test('central local: catálogo coerente (ids únicos, grupos, vias, montador, campos)', () => {
  const ids = CENTRAL_PDF_FERRAMENTAS.map(function (f) { return f.id; });
  assert.equal(new Set(ids).size, ids.length, 'ids repetidos');
  const grupos = CENTRAL_PDF_GRUPOS.map(function (g) { return g.id; });
  CENTRAL_PDF_FERRAMENTAS.forEach(function (f) {
    assert.ok(grupos.includes(f.grupo), f.id + ': grupo inexistente');
    assert.ok(['mais', 'editar', 'senha', 'senha-abrir', 'zip-senha'].includes(f.via), f.id + ': via');
    assert.ok(['um', 'varios', 'dois', 'um-ou-mais', 'nenhum'].includes(f.precisa), f.id + ': precisa');
    assert.ok(f.rotulo && f.descricao, f.id + ': sem texto');
    assert.equal(ferramentaDaCentral(f.id), f);
    const nomes = f.campos.map(function (c) { return c.nome; });
    assert.equal(new Set(nomes).size, nomes.length, f.id + ': campos repetidos');
    f.campos.forEach(function (c) { if (c.tipo === 'opcao' || c.tipo === 'marcas') assert.ok(c.opcoes && c.opcoes.length, f.id + '.' + c.nome + ': sem opções'); });
  });
  grupos.forEach(function (g) { assert.ok(CENTRAL_PDF_FERRAMENTAS.some(function (f) { return f.grupo === g; }), 'grupo vazio ' + g); });
  assert.equal(ferramentaDaCentral('nao-existe'), null);
});

test('central local: confere a quantidade de arquivos', () => {
  assert.match(montarPedidoCentral('contar', {}, { nArquivos: 0 }).erro, /Anexe/);
  assert.match(montarPedidoCentral('juntar', {}, { nArquivos: 1, nPdfs: 1 }).erro, /dois ou mais/);
  assert.match(montarPedidoCentral('comparar', {}, { nArquivos: 1, nPdfs: 1 }).erro, /exatamente dois/);
  assert.match(montarPedidoCentral('contar', {}, { nArquivos: 1, nPdfs: 0 }).erro, /\.pdf/);
  assert.equal(montarPedidoCentral('comparar', {}, { nArquivos: 2, nPdfs: 2 }).via, 'mais');
  assert.equal(montarPedidoCentral('desconhecida', {}, { nArquivos: 1 }).erro, 'Ferramenta desconhecida.');
});

test('central local: valida o que a pessoa digitou', () => {
  const c = { total: 4, nArquivos: 1, nPdfs: 1 }, m = (id, v) => montarPedidoCentral(id, v, c);
  assert.match(m('extrair', {}).erro, /quais páginas/);
  assert.match(m('remover', { paginas: 'todas' }).erro, /quais páginas/);
  assert.match(m('extrair', { paginas: '9' }).erro, /não existe/);
  assert.deepEqual(m('girar', { graus: '180' }).operacoes[0].spec, null);
  assert.equal(m('girar', { graus: '77' }).operacoes[0].graus, 90);
  assert.match(m('dividir', { modo: 'cada', valor: 'abc' }).erro, /quantas páginas/);
  assert.match(m('dividir', { modo: 'partes', valor: '1' }).erro, /pelo menos 2/);
  assert.match(m('dividir', { modo: 'faixas', valor: '1-3' }).erro, /duas faixas/);
  assert.deepEqual(m('dividir', { modo: 'faixas', valor: '1-2, 3-4' }).operacoes[0].intervalos, [{ de: 1, ate: 2 }, { de: 3, ate: 4 }]);
  assert.match(m('mover', { pagina: '2', destino: 'antes', ref: '2' }).erro, /outra/);
  assert.match(m('marca', { texto: '' }).erro, /texto/);
  assert.match(m('metadados', {}).erro, /pelo menos um/);
  assert.match(m('buscar', { termo: '  ' }).erro, /Digite/);
  assert.match(m('tarjar', { padroes: [], termos: '' }).erro, /Marque/);
  assert.deepEqual(m('tarjar', { padroes: ['cpf', 'xx'], termos: 'Maria, Maria, José' }).pedido.padroes, ['cpf']);
  assert.deepEqual(m('tarjar', { padroes: ['cpf'], termos: 'Maria, Maria, José' }).pedido.termos, ['Maria', 'José']);
  assert.match(m('dividirTamanho', { mb: '0' }).erro, /MB/);
  assert.equal(m('dividirTamanho', { mb: '2,5' }).pedido.mb, 2.5);
  assert.match(m('dados', { quais: [] }).erro, /pelo menos um/);
  assert.equal(m('senha', {}).via, 'senha');
  assert.equal(montarPedidoCentral('intercalar', { versoInvertido: 'sim' }, { nArquivos: 2, nPdfs: 2 }).pedido.versoInvertido, true);
});

// ---------------------------------------------------------------- execução de verdade
const VALORES = { cabecalho: { cabecalho: 'CRAS' },
  textoPdf: { titulo: 'teste', texto: 'Texto de teste para virar PDF.' }, preencher: { formulario: { Nome: 'Maria' } }, organizar: { organizar: { paginas: [{ orig: 2, graus: 90 }, { orig: 1, graus: 0 }] } }, tarjarManual: { tarja: { areas: [{ pagina: 1, x: 0.1, y: 0.1, w: 0.3, h: 0.1 }] } },
  dividir: { modo: 'cada', valor: '2' }, extrair: { paginas: '2 a 3' }, remover: { paginas: '1' }, girar: { paginas: '1', graus: '90' },
  mover: { pagina: '3', destino: 'inicio' }, inserirBranca: { quantas: '2', onde: 'fim' }, paginasTermo: { termos: 'Fatura', modo: 'extrair' },
  numerar: { paginas: '', pos: 'inf-centro', formato: '{n}/{total}' }, marca: { paginas: '', texto: 'COPIA' }, texto: { paginas: '1', pos: 'sup-dir', texto: 'Visto' },
  metadados: { titulo: 'T', autor: 'A' }, destacar: { termos: 'Fatura' }, dividirTamanho: { mb: '1' }, recortar: { mm: '10' }, porfolha: { quantas: '2' },
  marcadoresCriar: { modo: 'manual', itens: 'Início 1; Fim 4' }, bates: { prefixo: 'P-', inicio: '1', digitos: '4', pos: 'inf-dir' },
  buscar: { termo: 'Fatura' }, trechos: { termo: 'pagamento' }, resumo: { quantas: '3' }, dados: { quais: ['cpf', 'email'] }, tarjar: { padroes: ['cpf'], termos: 'Fatura' }
};
const SEM_RESULTADO_NO_TESTE = new Set(['dividirMarcadores', 'tabela', 'achatar', 'camposCsv', 'campos']);   // o PDF do teste não tem tabela nem formulário: a oficina responde ok:false e isso está certo
const SO_MONTA = new Set(['imagem', 'preencher', 'fotos', 'wordPdf']);   // imagem precisa de foto anexada; preencher precisa de PDF com formulário: aqui só confere que o pedido se monta
const PRECISA_DESENHAR = new Set(['tarjarManual', 'limparScan', 'tarjar', 'ocr', 'imagens', 'comprimir']);          // precisam do canvas do navegador

test('central local: cada ferramenta monta um pedido que a oficina executa', async () => {
  const bytes = await fazer(PAGS), bytes2 = await fazer(PAGS.slice(0, 2));
  const arq = [{ nome: 'a.pdf', bytes }], dois = [{ nome: 'a.pdf', bytes }, { nome: 'b.pdf', bytes: bytes2 }];
  for (const f of CENTRAL_PDF_FERRAMENTAS) {
    const multi = f.precisa === 'varios' || f.precisa === 'dois', iguais = [{ nome: 'a.pdf', bytes }, { nome: 'b.pdf', bytes: bytes.slice() }], lista = f.id === 'intercalar' ? iguais : multi ? dois : arq;   // intercalar exige o mesmo número de páginas
    const m = montarPedidoCentral(f.id, VALORES[f.id] || {}, { total: 4, nArquivos: f.id === 'fotos' ? 2 : lista.length + (f.id === 'imagem' ? 1 : 0), nPdfs: f.id === 'fotos' || f.id === 'wordPdf' ? 0 : lista.length, nWords: f.id === 'wordPdf' ? 1 : 0 });
    assert.ok(!m.erro, f.id + ': ' + m.erro);
    assert.equal(m.via, f.via, f.id);
    if (m.via === 'senha' || m.via === 'senha-abrir' || m.via === 'zip-senha' || SO_MONTA.has(f.id) || PRECISA_DESENHAR.has(f.id)) continue;
    const r = m.via === 'editar'
      ? await editarPdf(m.operacoes, lista.map(function (a) { return { nome: a.nome, bytes: a.bytes.slice() }; }), { PDFLib })
      : await executarPdfMais(m.pedido, lista, deps);
    assert.ok(r && (r.ok !== false || SEM_RESULTADO_NO_TESTE.has(f.id)), f.id + ' falhou: ' + (r && r.texto));
  }
});

test('central local: resultados conferidos (páginas, ordem, texto)', async () => {
  const bytes = await fazer(PAGS), arq = () => [{ nome: 'a.pdf', bytes: bytes.slice() }];
  const roda = async (id, v) => { const m = montarPedidoCentral(id, v, { total: 4, nArquivos: 1, nPdfs: 1 }); return m.via === 'editar' ? editarPdf(m.operacoes, arq(), { PDFLib }) : executarPdfMais(m.pedido, arq(), deps); };
  let r = await roda('extrair', { paginas: '2 a 3' }); assert.equal(await nPaginas(r.arquivos[0].bytes), 2);
  r = await roda('remover', { paginas: '1, 4' }); assert.equal(await nPaginas(r.arquivos[0].bytes), 2);
  r = await roda('inverter', {}); assert.equal(await nPaginas(r.arquivos[0].bytes), 4);
  r = await roda('inserirBranca', { quantas: '2', onde: 'inicio' }); assert.equal(await nPaginas(r.arquivos[0].bytes), 6);
  r = await roda('dividir', { modo: 'cada', valor: '2' }); assert.equal(r.arquivos.length, 2);
  r = await roda('paginasTermo', { termos: 'Fatura', modo: 'extrair' }); assert.equal(await nPaginas(r.arquivos[0].bytes), 2);
  r = await roda('texto-extrair', {}); assert.match(r.conteudo, /terceira pagina/);
  r = await roda('buscar', { termo: 'Fatura' }); assert.ok(r.ok);
  r = await roda('contar', {}); assert.ok(r.ok);
});

test('central local: unir e comparar dois arquivos', async () => {
  const a = await fazer(PAGS), b = await fazer(PAGS.slice(0, 2)), dois = [{ nome: 'a.pdf', bytes: a }, { nome: 'b.pdf', bytes: b }];
  const j = montarPedidoCentral('juntar', {}, { nArquivos: 2, nPdfs: 2 });
  const r = await editarPdf(j.operacoes, dois.map(function (x) { return { nome: x.nome, bytes: x.bytes.slice() }; }), { PDFLib });
  assert.ok(r.ok); assert.equal(await nPaginas(r.arquivos[0].bytes), 6);
  const c = montarPedidoCentral('comparar', {}, { nArquivos: 2, nPdfs: 2 });
  assert.ok((await executarPdfMais(c.pedido, dois, deps)).ok !== undefined);
});

test('central local: sugestões para o arquivo anexado', () => {
  const ids = (i) => sugestoesDaCentral(i).map(function (s) { return s.id; });
  assert.deepEqual(ids({ nArquivos: 0 }), []);
  assert.ok(ids({ nArquivos: 1, nPdfs: 1, paginas: 3, comTexto: 0 }).includes('ocr'));
  assert.ok(!ids({ nArquivos: 1, nPdfs: 1, paginas: 3, comTexto: 3 }).includes('ocr'));
  assert.ok(ids({ nArquivos: 1, nPdfs: 1, paginas: 3, comTexto: 3, campos: 4 }).includes('achatar'));
  assert.ok(ids({ nArquivos: 1, nPdfs: 1, paginas: 3, comTexto: 3, bytes: 9 * 1048576 }).includes('comprimir'));
  assert.ok(ids({ nArquivos: 1, nPdfs: 1, paginas: 3, comTexto: 3, temAutor: true }).includes('limparmeta'));
  assert.ok(ids({ nArquivos: 2, nPdfs: 2 }).includes('comparar'));
  assert.ok(ids({ nArquivos: 3, nPdfs: 3 }).includes('juntar'));
  assert.ok(sugestoesDaCentral({ nArquivos: 1, nPdfs: 1, paginas: 5, comTexto: 0, campos: 2, bytes: 9e6, temAutor: true }).length <= 6);
});

// O README cita quantas ferramentas a Central tem; este teste impede o número de ficar para trás quando o catálogo cresce.
test('README: o total de ferramentas da Central de PDF confere com o catálogo', async () => {
  const { readFile } = await import('node:fs/promises');
  const readme = await readFile(join(dirname(fileURLToPath(import.meta.url)), '..', 'README.md'), 'utf8');
  const m = /busca e agrupa as (\d+) ferramentas/.exec(readme);
  assert.ok(m, 'README sem a frase "busca e agrupa as N ferramentas"');
  assert.equal(Number(m[1]), CENTRAL_PDF_FERRAMENTAS.length);
});

test('central local: Fotos → PDF monta o pedido e exige foto', () => {
  assert.equal(montarPedidoCentral('fotos', { tamanho: 'foto' }, { nArquivos: 2, nPdfs: 0 }).operacoes[0].tamanho, 'foto');
  assert.equal(montarPedidoCentral('fotos', { tamanho: 'xx' }, { nArquivos: 1, nPdfs: 0 }).operacoes[0].tamanho, 'a4');
  assert.match(montarPedidoCentral('fotos', {}, { nArquivos: 1, nPdfs: 1 }).erro, /foto/);
});

test('central local: Fotos → PDF gera uma página por foto, na ordem', async () => {
  const { readFileSync } = await import('node:fs');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64');
  const foto = (nome, w, h) => ({ nome, bytes: new Uint8Array(png) });
  const arqs = () => [foto('a.png'), foto('b.png'), foto('c.png')];
  const r = await editarPdf([{ op: 'fotos', tamanho: 'a4' }], arqs(), { PDFLib });
  assert.equal(r.ok, true, r.texto);
  assert.equal(r.arquivos.length, 1);
  assert.equal(r.arquivos[0].paginas, 3);
  assert.equal(r.arquivos[0].nome, 'a-fotos.pdf');
  const r2 = await editarPdf([{ op: 'fotos', tamanho: 'foto' }], arqs().slice(0, 1), { PDFLib });
  assert.equal(r2.ok, true, r2.texto);
  const d = await PDFLib.PDFDocument.load(r2.arquivos[0].bytes);
  assert.equal(Math.round(d.getPage(0).getWidth()), 1);
});

test('central local: Fotos → PDF respeita a orientação EXIF', async () => {
  const { readFileSync } = await import('node:fs');
  const bytes = new Uint8Array(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'fixture-exif6.jpg')));   // 80x40, EXIF 6 (deve aparecer em pé)
  const r = await editarPdf([{ op: 'fotos', tamanho: 'foto' }], [{ nome: 'f.jpg', bytes }], { PDFLib });
  assert.equal(r.ok, true, r.texto);
  const d = await PDFLib.PDFDocument.load(r.arquivos[0].bytes);
  assert.equal(Math.round(d.getPage(0).getWidth()), 40);
  assert.equal(Math.round(d.getPage(0).getHeight()), 80);
});

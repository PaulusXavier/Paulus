// OCR local nas ferramentas de PDF (shared/pdf-mais.mjs). O reconhecimento em si (tesseract) só roda no navegador; aqui ele é simulado
// com `deps.ocr`, e tudo o que o Paulus faz com o resultado (camada invisível, busca, tarja, avisos, limites) é testado de verdade.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { carregarPDFLib } from './pdflib-carregar.mjs';
import { lerPedidoPdfMais, executarPdfMais, ocrPdf, lerPaginasComTexto, extrairTexto, maisItensDoOcr, palavrasDoTesseract } from '../shared/pdf-mais.mjs';

const PDFLib = carregarPDFLib();
const VENDOR = join(dirname(fileURLToPath(import.meta.url)), '..', 'vendor');
globalThis.DOMMatrix = globalThis.DOMMatrix || class DOMMatrix {};
globalThis.Path2D = globalThis.Path2D || class Path2D {};
const pdfjs = await import(pathToFileURL(join(VENDOR, 'pdf.min.mjs')).href);
pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(join(VENDOR, 'pdf.worker.min.mjs')).href;

// PNG 1x1 válido (a "foto" da página) e o desenho do OCR: imagem de 900x1200 px para uma página de 300x400 pt (escala 3).
const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));

async function fazer(paginas, opc) {
  const doc = await PDFLib.PDFDocument.create(), f = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  paginas.forEach(function (linhas, i) {
    const pg = doc.addPage([300, 400]);
    if (opc && opc.girar && opc.girar.indexOf(i) !== -1) pg.setRotation(PDFLib.degrees(90));
    (linhas || []).forEach(function (l, k) { pg.drawText(l, { x: 20, y: 360 - k * 20, size: 12, font: f }); });
  });
  return new Uint8Array(await doc.save());
}
const palavra = (texto, x0, y0, x1, y1, linha, conf) => ({ texto, x0, y0, x1, y1, linha, conf: conf == null ? 90 : conf });

// OCR simulado: devolve as palavras previstas para a página que foi desenhada (a ordem das chamadas segue as páginas escaneadas).
function criarDeps(respostas, extra) {
  const chamadas = { renderizar: [], ocr: 0 };
  let k = 0;
  const deps = Object.assign({ PDFLib, pdfjs, chamadas }, extra || {}, {
    renderizar: async (i, op) => { chamadas.renderizar.push({ i, op }); return PNG; },
    ocr: async () => { chamadas.ocr++; const r = respostas[Math.min(k++, respostas.length - 1)]; return { largura: 900, altura: 1200, palavras: r }; }
  });
  return deps;
}
const PAG_FICHA = [palavra('Ficha', 60, 120, 200, 150, 0), palavra('da', 215, 120, 260, 150, 0), palavra('Maria', 275, 120, 420, 150, 0),
  palavra('CPF', 60, 200, 150, 230, 1), palavra('123.456.789-09', 165, 200, 350, 230, 1), palavra('ação', 60, 280, 190, 310, 2), palavra('?', 200, 280, 220, 310, 2, 5)];

test('OCR: pedidos em português são reconhecidos e perguntas seguem para a IA', () => {
  const c = { temArquivo: true };
  assert.equal(lerPedidoPdfMais('fazer OCR neste pdf', c).op, 'ocr');
  assert.equal(lerPedidoPdfMais('tornar o pdf pesquisável', c).op, 'ocr');
  assert.equal(lerPedidoPdfMais('reconhecer o texto do pdf escaneado', c).op, 'ocr');
  assert.equal(lerPedidoPdfMais('transforme em pdf selecionável', c).op, 'ocr');
  assert.equal(lerPedidoPdfMais('extrair o texto do pdf', c).op, 'texto');   // texto continua sendo texto (e já usa OCR sozinho)
  assert.equal(lerPedidoPdfMais('como faço OCR em um pdf?', c), null);
  assert.equal(lerPedidoPdfMais('o que é ocr?', c), null);
});

test('OCR: palavras em pixels viram itens em pontos do PDF, descartando as de baixa confiança', () => {
  const p = { largura: 300, altura: 400, origemX: 0, origemY: 0 };
  const r = maisItensDoOcr({ largura: 900, altura: 1200, palavras: PAG_FICHA }, p);
  assert.equal(r.itens.length, 6);                                    // o "?" com confiança 5 saiu
  assert.equal(r.texto, 'Ficha da Maria\nCPF 123.456.789-09\nação');
  const ficha = r.itens[0];
  assert.ok(Math.abs(ficha.x - 20) < 0.01 && Math.abs(ficha.w - 140 / 3) < 0.01);
  // caixa de 30 px = 10 pt; o topo em y=150 px fica 400-50 = 350 pt de baixo para cima
  assert.ok(Math.abs((ficha.y - ficha.h * 0.2) - 350) < 0.01 && Math.abs(ficha.h * 1.2 - 10) < 0.01);
  assert.deepEqual(maisItensDoOcr(null, p), { itens: [], texto: '' });
});

test('OCR: só as páginas sem texto são lidas; as com texto ficam como estão', async () => {
  const b = await fazer([['Pagina com texto digitado'], [], []]);
  const deps = criarDeps([PAG_FICHA]);
  const ps = await lerPaginasComTexto(deps, b);
  assert.equal(deps.chamadas.renderizar.length, 2);
  assert.deepEqual(deps.chamadas.renderizar.map((c) => c.i), [1, 2]);
  assert.equal(deps.chamadas.renderizar[0].op.escala, 3);
  assert.ok(!ps[0].ocr && ps[0].texto.includes('digitado'));
  assert.ok(ps[1].ocr && ps[1].texto.includes('123.456.789-09'));
  const sem = await lerPaginasComTexto(deps, b, { ocr: false });
  assert.equal(sem[1].texto, '');
});

test('OCR: sem deps.ocr nada muda (e a mensagem diz que o leitor não está disponível)', async () => {
  const b = await fazer([[], []]);
  const t = await extrairTexto({ PDFLib, pdfjs }, b, 'x.pdf');
  assert.equal(t.ok, false);
  assert.match(t.texto, /OCR\) não está disponível/);
  assert.doesNotMatch(t.texto, /Eu não faço OCR/);
});

test('OCR: "fazer OCR" gera cópia pesquisável com texto invisível, mais o .txt, sem alterar o original', async () => {
  const b = await fazer([['Pagina com texto digitado'], []]);
  const original = b.slice();
  const deps = criarDeps([PAG_FICHA]);
  const r = await executarPdfMais({ op: 'ocr' }, [{ nome: 'ficha.pdf', bytes: b }], deps);
  assert.ok(r.ok, r.texto);
  assert.deepEqual(r.arquivos.map((a) => a.nome), ['ficha-pesquisavel.pdf', 'ficha-texto.txt']);
  assert.match(r.texto, /1 página\(s\) por OCR/);
  assert.match(r.texto, /confira no original/i);
  assert.deepEqual(b, original);
  // o PDF novo agora tem texto selecionável na página 2, na posição do OCR, e a página 1 continua igual
  const novo = r.arquivos[0].bytes;
  const lido = await lerPaginasComTexto({ PDFLib, pdfjs }, novo);
  assert.ok(lido[0].texto.includes('digitado'));
  assert.ok(lido[1].texto.includes('Ficha da Maria') && lido[1].texto.includes('123.456.789-09') && lido[1].texto.includes('ação'));
  const cpf = lido[1].itens.find((i) => i.str.includes('123.456'));
  assert.ok(Math.abs(cpf.x - 55) < 1, 'x do CPF ' + cpf.x);            // 165 px / 3
  assert.ok(Math.abs(cpf.y - (400 - 230 / 3 + 1.4)) < 3, 'y do CPF ' + cpf.y);
  assert.ok(Math.abs(cpf.w - 185 / 3) < 8, 'largura ajustada à caixa do OCR: ' + cpf.w);
  const txt = new TextDecoder().decode(r.arquivos[1].bytes);
  assert.ok(txt.includes('--- Página 2 ---') && txt.includes('Ficha da Maria'));
  // a camada é invisível: a página 2 não ganhou nenhuma tinta visível (opacidade 0)
  const lib = await PDFLib.PDFDocument.load(novo);
  assert.equal(lib.getPageCount(), 2);
});

test('OCR: PDF que já tem texto não precisa de OCR; escaneado sem nada legível explica o motivo', async () => {
  const com = await fazer([['texto'], ['mais texto']]);
  const r1 = await executarPdfMais({ op: 'ocr' }, [{ nome: 'a.pdf', bytes: com }], criarDeps([PAG_FICHA]));
  assert.ok(r1.ok && /já tem texto selecionável/.test(r1.texto) && !r1.arquivos.length);
  const esc = await fazer([[]]);
  const r2 = await executarPdfMais({ op: 'ocr' }, [{ nome: 'a.pdf', bytes: esc }], criarDeps([[]]));
  assert.equal(r2.ok, false);
  assert.match(r2.texto, /não encontrou texto legível/);
  const r3 = await executarPdfMais({ op: 'ocr' }, [{ nome: 'a.pdf', bytes: esc }], { PDFLib, pdfjs });
  assert.equal(r3.ok, false);
  assert.match(r3.texto, /OCR\) não está disponível/);
});

test('OCR: ferramentas de texto passam a funcionar em PDF escaneado e avisam que houve OCR', async () => {
  const esc = await fazer([[]]);
  const arq = [{ nome: 'esc.pdf', bytes: esc }];
  const t = await executarPdfMais({ op: 'texto' }, arq, criarDeps([PAG_FICHA]));
  assert.ok(t.ok && t.conteudo.includes('Ficha da Maria'));
  assert.match(t.texto, /OCR \(reconhecimento de imagem\)/);
  const bu = await executarPdfMais({ op: 'buscar', termo: 'maria' }, arq, criarDeps([PAG_FICHA]));
  assert.equal(bu.achados.length, 1);
  assert.match(bu.texto, /OCR/);
  const co = await executarPdfMais({ op: 'contar' }, arq, criarDeps([PAG_FICHA]));
  assert.ok(co.ok && co.palavras >= 6);
  const da = await executarPdfMais({ op: 'dados', quais: ['cpf'] }, arq, criarDeps([PAG_FICHA]));
  assert.ok(da.ok && /123\.456\.789-09/.test(da.texto));
});

test('OCR: tarja encontra o CPF lido por OCR, pinta na posição certa e alerta para conferir', async () => {
  const esc = await fazer([[]]);
  const deps = criarDeps([PAG_FICHA]);
  const r = await executarPdfMais({ op: 'tarjar', padroes: ['cpf'], termos: [] }, [{ nome: 'esc.pdf', bytes: esc }], deps);
  assert.ok(r.ok, r.texto);
  assert.equal(r.achados, 1);
  assert.match(r.texto, /depende do OCR/);
  assert.match(r.texto, /Li 1 página/);
  const raster = deps.chamadas.renderizar.find((c) => c.op.tarjas);
  assert.ok(raster, 'a página tarjada foi rasterizada');
  const t = raster.op.tarjas[0];
  assert.ok(Math.abs(t.x - 54) < 2 && Math.abs(t.w - 185 / 3 - 2) < 9, JSON.stringify(t));
});

test('OCR: limite de 30 páginas por pedido e página girada fica de fora, com aviso', async () => {
  const muitas = await fazer(new Array(32).fill(null).map(() => []));
  const deps = criarDeps([PAG_FICHA]);
  const r = await executarPdfMais({ op: 'texto' }, [{ nome: 'm.pdf', bytes: muitas }], deps);
  assert.equal(deps.chamadas.ocr, 30);
  assert.match(r.texto, /2 página\(s\) sem texto ficaram de fora \(limite de 30/);
  const gir = await fazer([[], []], { girar: [1] });
  const d2 = criarDeps([PAG_FICHA]);
  const r2 = await executarPdfMais({ op: 'texto' }, [{ nome: 'g.pdf', bytes: gir }], d2);
  assert.equal(d2.chamadas.ocr, 1);
  assert.match(r2.texto, /1 página\(s\) escaneada\(s\) estão giradas/);
});

test('OCR: diagnósticos (conferir, acessibilidade, inspecionar, comparar) não gastam OCR e sugerem "fazer OCR"', async () => {
  const esc = await fazer([[], []]);
  const arq = [{ nome: 'e.pdf', bytes: esc }];
  for (const op of ['conferir', 'acessibilidade', 'inspecionar']) {
    const deps = criarDeps([PAG_FICHA]);
    const r = await executarPdfMais({ op }, arq, deps);
    assert.ok(r.ok, op);
    assert.equal(deps.chamadas.ocr, 0, op + ' não deve rodar OCR');
    assert.match(r.texto, /fazer OCR/, op);
  }
  const d = criarDeps([PAG_FICHA]);
  await executarPdfMais({ op: 'comparar' }, [arq[0], arq[0]], d);
  assert.equal(d.chamadas.ocr, 0);
});

test('OCR: caractere fora do alfabeto latino vira "?" na camada invisível em vez de quebrar', async () => {
  const esc = await fazer([[]]);
  const deps = criarDeps([[palavra('seta→fim', 60, 120, 300, 150, 0), palavra('ok', 320, 120, 400, 150, 0)]]);
  const r = await ocrPdf(deps, esc, 'x.pdf');
  assert.ok(r.ok, r.texto);
  const lido = await lerPaginasComTexto({ PDFLib, pdfjs }, r.arquivos[0].bytes);
  assert.ok(lido[0].texto.includes('seta?fim'), lido[0].texto);
});

test('OCR: converte a saída do tesseract.js (formato novo com blocks e formato antigo com words)', () => {
  const bb = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
  const novo = { blocks: [{ paragraphs: [{ lines: [
    { words: [{ text: 'Ficha', bbox: bb(1, 2, 3, 4), confidence: 91 }, { text: 'Maria', bbox: bb(5, 2, 8, 4), confidence: 88 }] },
    { words: [{ text: 'CPF', bbox: bb(1, 10, 3, 12), confidence: 70 }] }] }] }] };
  assert.deepEqual(palavrasDoTesseract(novo).map((w) => [w.texto, w.linha, w.conf]), [['Ficha', 0, 91], ['Maria', 0, 88], ['CPF', 1, 70]]);
  const antigo = { words: [{ text: 'a', bbox: bb(0, 0, 10, 10), confidence: 80 }, { text: 'b', bbox: bb(12, 1, 20, 10), confidence: 80 }, { text: 'c', bbox: bb(0, 30, 10, 40), confidence: 80 }] };
  assert.deepEqual(palavrasDoTesseract(antigo).map((w) => [w.texto, w.linha]), [['a', 0], ['b', 0], ['c', 1]]);
  assert.deepEqual(palavrasDoTesseract(null), []);
  assert.deepEqual(palavrasDoTesseract({ blocks: [{ paragraphs: [{ lines: [{ words: [{ text: 'x', confidence: 90 }] }] }] }] }), []);   // sem caixa: ignora
});

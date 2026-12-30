// Central de PDF: ferramentas extras (carimbo, cabeçalho e rodapé, margem para furar, livreto, unir com índice,
// limpar digitalização, dividir pelos marcadores). Tudo NO APARELHO. Mesmas dependências de shared/pdf-mais.mjs ({ PDFLib, pdfjs, renderizar }).
import { pdfCaixa, pdfParaCru } from './pdf.mjs';

var PEX_A4 = [595.28, 841.89];
var PEX_MM = 72 / 25.4;
var PEX_MAX_IMAGEM = 80;

function pexNomeBase(nome) { return String(nome || 'documento').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[^\wÀ-ÿ.\- ]+/g, '_').slice(0, 80) || 'documento'; }
function pexSaida(nome, bytes) { return { nome: nome + '.pdf', bytes: bytes, tipo: 'application/pdf' }; }
function pexFalha(t) { return { ok: false, texto: t, arquivos: [] }; }
// A Helvetica do PDF só escreve o alfabeto latino (WinAnsi): o resto vira "?".
function pexLimpo(s, max) { return String(s == null ? '' : s).replace(/[\r\n\t]+/g, ' ').replace(/[^\x20-\x7e\u00a0-\u00ff\u2018\u2019\u201c\u201d\u2013\u2014\u2026\u2022\u20ac\u2122]/g, '?').trim().slice(0, max || 120); }
async function pexAbrir(deps, bytes) {
  try { return await deps.PDFLib.PDFDocument.load(new Uint8Array(bytes), { ignoreEncryption: false, updateMetadata: false }); }
  catch (e) { var er = new Error('Não consegui abrir este PDF para editar (com senha ou danificado).'); er.pdf = true; throw er; }
}
function pexCortar(texto, fonte, tam, larg) {
  var t = texto;
  if (fonte.widthOfTextAtSize(t, tam) <= larg) return t;
  while (t.length > 1 && fonte.widthOfTextAtSize(t + '…', tam) > larg) t = t.slice(0, -1);
  return t + '…';
}
// Copia a página (como a pessoa a vê) para o retângulo que começa em (x, y), na escala dada.
async function pexEmbutir(novo, pagina) {
  var tem = true;
  try { tem = !!(pagina.node.Contents && pagina.node.Contents()); } catch (e) { tem = false; }
  if (!tem) return null;
  var c = pdfCaixa(pagina);
  return (await novo.embedPages([pagina], [{ left: c.x0, bottom: c.y0, right: c.x0 + c.w, top: c.y0 + c.h }]))[0];
}
function pexDesenhar(L, destino, emb, pagina, x, y, esc) {
  var c = pdfCaixa(pagina), W = c.vw * esc, H = c.vh * esc, o = { x: x, y: y, width: c.w * esc, height: c.h * esc };
  if (c.rot) { o.rotate = L.degrees(-c.rot); if (c.rot === 90) o.y = y + H; else if (c.rot === 180) { o.x = x + W; o.y = y + H; } else o.x = x + W; }
  destino.drawPage(emb, o);
}
// Texto em coordenadas visuais (origem embaixo à esquerda da página como aparece).
function pexTexto(L, pagina, txt, vx, vy, tam, fonte, cor) {
  var c = pdfCaixa(pagina), p = pdfParaCru(c, vx, vy);
  pagina.drawText(txt, { x: p.x, y: p.y, size: tam, font: fonte, color: cor || L.rgb(0, 0, 0), rotate: L.degrees(c.rot) });
}
function pexAlvos(n, onde) { if (onde === 'primeira') return [0]; if (onde === 'ultima') return [n - 1]; var r = []; for (var i = 0; i < n; i++) r.push(i); return r; }

// ------------------------------------------------------------------ carimbo
export const PEX_CARIMBOS = ['CÓPIA', 'CONFIDENCIAL', 'SIGILOSO', 'URGENTE', 'RASCUNHO', 'RECEBIDO', 'CONFERE COM O ORIGINAL'];
export async function carimbarPdf(deps, bytes, opc, nome) {
  var L = deps.PDFLib, o = opc || {}, titulo = pexLimpo(o.titulo, 40);
  if (!titulo) return pexFalha('Escolha ou escreva o texto do carimbo.');
  var doc = await pexAbrir(deps, bytes), forte = await doc.embedFont(L.StandardFonts.HelveticaBold), fina = await doc.embedFont(L.StandardFonts.Helvetica);
  var linhas = [];
  if (pexLimpo(o.nome, 60)) linhas.push(pexLimpo(o.nome, 60));
  if (pexLimpo(o.cargo, 60)) linhas.push(pexLimpo(o.cargo, 60));
  if (o.data) linhas.push(pexLimpo(o.data, 30));
  if (o.assinatura) linhas.push('', 'Assinatura: ______________________');
  var cor = o.cor === 'azul' ? L.rgb(0.05, 0.2, 0.62) : o.cor === 'preto' ? L.rgb(0, 0, 0) : L.rgb(0.75, 0.06, 0.06);
  var tt = 13, tl = 9, pad = 8, larg = forte.widthOfTextAtSize(titulo, tt);
  linhas.forEach(function (l) { larg = Math.max(larg, fina.widthOfTextAtSize(l, tl)); });
  larg += pad * 2;
  var alt = pad * 2 + tt + linhas.length * (tl + 3), pos = o.pos && o.pos.v ? o.pos : { v: 'sup', h: 'dir' };
  var alvos = pexAlvos(doc.getPageCount(), o.onde);
  alvos.forEach(function (i) {
    var pg = doc.getPage(i), c = pdfCaixa(pg), m = 24, k = Math.min(1, (c.vw - m * 2) / larg);
    var w = larg * k, h = alt * k;
    var x = pos.h === 'esq' ? m : pos.h === 'centro' ? (c.vw - w) / 2 : c.vw - m - w;
    var y = pos.v === 'inf' ? m : pos.v === 'meio' ? (c.vh - h) / 2 : c.vh - m - h;
    var r = pdfParaCru(c, x, y);
    pg.drawRectangle({ x: r.x, y: r.y, width: w, height: h, rotate: L.degrees(c.rot), borderColor: cor, borderWidth: 1.6, color: L.rgb(1, 1, 1), opacity: 0.85, borderOpacity: 1 });
    var yy = y + h - (pad + tt - 2) * k;
    pexTexto(L, pg, titulo, x + (w - forte.widthOfTextAtSize(titulo, tt * k)) / 2, yy, tt * k, forte, cor);
    linhas.forEach(function (l) { yy -= (tl + 3) * k; if (l) pexTexto(L, pg, l, x + pad * k, yy, tl * k, fina, cor); });
  });
  return { ok: true, texto: 'Carimbei "' + titulo + '" em ' + alvos.length + ' página(s). Confira se o carimbo não cobriu texto. É um carimbo desenhado: não tem o valor de assinatura digital.',
    arquivos: [pexSaida(pexNomeBase(nome) + '-carimbado', new Uint8Array(await doc.save()))] };
}

// ------------------------------------------------------------------ cabeçalho e rodapé
export function pexModelo(texto, n, total, data) {
  return String(texto || '').replace(/\{n\}/gi, String(n)).replace(/\{total\}/gi, String(total)).replace(/\{data\}/gi, data || '');
}
export async function cabecalhoRodape(deps, bytes, opc, nome) {
  var L = deps.PDFLib, o = opc || {};
  function partes(s) { return String(s || '').split(';').map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 4); }
  var cab = partes(o.cabecalho), rod = partes(o.rodape);
  if (!cab.length && !rod.length) return pexFalha('Escreva o cabeçalho, o rodapé ou os dois.');
  var origem = await pexAbrir(deps, bytes), n = origem.getPageCount(), tam = 9, lh = 12, m = 22;
  var altCab = cab.length ? m + cab.length * lh : 0, altRod = rod.length ? m + rod.length * lh : 0;
  var doc = origem;
  if (o.abrirEspaco) {
    doc = await L.PDFDocument.create();
    for (var i = 0; i < n; i++) {
      var pg0 = origem.getPage(i), c0 = pdfCaixa(pg0), pg = doc.addPage([c0.vw, c0.vh]), emb = await pexEmbutir(doc, pg0);
      var esc = Math.min(1, (c0.vh - altCab - altRod) / c0.vh);
      if (emb) pexDesenhar(L, pg, emb, pg0, (c0.vw - c0.vw * esc) / 2, altRod + (c0.vh - altCab - altRod - c0.vh * esc) / 2, esc);
    }
  }
  var fonte = await doc.embedFont(L.StandardFonts.Helvetica);
  var primeira = o.pularPrimeira ? 1 : 0, feitas = 0;
  for (var k = primeira; k < n; k++) {
    var p = doc.getPage(k), c = pdfCaixa(p);
    var escrever = function (lista, yTopo) {
      lista.forEach(function (l, j) {
        var t = pexCortar(pexLimpo(pexModelo(l, k + 1, n, o.data), 160), fonte, tam, c.vw - 60);
        var w = fonte.widthOfTextAtSize(t, tam), x = o.alinhar === 'esq' ? 30 : o.alinhar === 'dir' ? c.vw - 30 - w : (c.vw - w) / 2;
        pexTexto(L, p, t, x, yTopo - j * lh, tam, fonte, L.rgb(0.2, 0.2, 0.2));
      });
    };
    escrever(cab, c.vh - m); escrever(rod, m + (rod.length - 1) * lh - 4); feitas++;
  }
  var partesTxt = cab.length && rod.length ? 'cabeçalho e rodapé' : cab.length ? 'cabeçalho' : 'rodapé';
  return { ok: true, texto: 'Coloquei ' + partesTxt + ' em ' + feitas + ' página(s).' + (o.abrirEspaco ? ' Encolhi um pouco cada página para o texto não ficar por cima; links e campos de formulário não são mantidos nesta cópia.' : ' Se ficou por cima do conteúdo, repita marcando "Encolher a página para abrir espaço".'),
    arquivos: [pexSaida(pexNomeBase(nome) + '-com-cabecalho', new Uint8Array(await doc.save()))] };
}

// ------------------------------------------------------------------ margem para furar / encadernar
export async function margemEncadernacao(deps, bytes, opc, nome) {
  var L = deps.PDFLib, o = opc || {}, mm = Number(o.mm);
  if (!(mm >= 5 && mm <= 40)) return pexFalha('Diga a margem em mm (de 5 a 40).');
  var origem = await pexAbrir(deps, bytes), novo = await L.PDFDocument.create(), n = origem.getPageCount(), extra = mm * PEX_MM;
  for (var i = 0; i < n; i++) {
    var pg0 = origem.getPage(i), c = pdfCaixa(pg0), pg = novo.addPage([c.vw, c.vh]), emb = await pexEmbutir(novo, pg0);
    if (!emb) continue;
    var topo = o.lado === 'topo';
    var esc = topo ? (c.vh - extra) / c.vh : (c.vw - extra) / c.vw;
    var verso = !!o.frenteVerso && i % 2 === 1;
    var x = topo ? (c.vw - c.vw * esc) / 2 : verso ? 0 : extra;
    var y = topo ? (verso ? extra : 0) : (c.vh - c.vh * esc) / 2;
    pexDesenhar(L, pg, emb, pg0, x, y, esc);
  }
  return { ok: true, texto: 'Abri ' + String(mm).replace('.', ',') + ' mm de margem ' + (o.lado === 'topo' ? 'no alto' : 'à esquerda') + (o.frenteVerso ? ' (alternando no verso, para imprimir frente e verso)' : '') + ' em ' + n + ' página(s). O conteúdo foi reduzido o suficiente para nada ser cortado; links e campos de formulário não são mantidos nesta cópia.',
    arquivos: [pexSaida(pexNomeBase(nome) + '-para-furar', new Uint8Array(await novo.save()))] };
}

// ------------------------------------------------------------------ livreto
// Ordem das páginas para grampo no meio. Devolve uma lista de faces [esquerda, direita]; null = face em branco.
export function ordemLivreto(n) {
  var t = Math.ceil(n / 4) * 4, faces = [];
  function v(k) { return k < n ? k : null; }
  for (var i = 0; i < t / 4; i++) {
    faces.push([v(t - 1 - 2 * i), v(2 * i)]);
    faces.push([v(2 * i + 1), v(t - 2 - 2 * i)]);
  }
  return faces;
}
export async function montarLivreto(deps, bytes, nome) {
  var L = deps.PDFLib, origem = await pexAbrir(deps, bytes), n = origem.getPageCount();
  if (n < 2) return pexFalha('Um livreto precisa de pelo menos 2 páginas.');
  if (n > 200) return pexFalha('Para livreto, use até 200 páginas.');
  var novo = await L.PDFDocument.create(), W = PEX_A4[1], H = PEX_A4[0], faces = ordemLivreto(n), meia = W / 2;
  for (var f = 0; f < faces.length; f++) {
    var pg = novo.addPage([W, H]);
    for (var lado = 0; lado < 2; lado++) {
      var idx = faces[f][lado];
      if (idx === null) continue;
      var pg0 = origem.getPage(idx), c = pdfCaixa(pg0), emb = await pexEmbutir(novo, pg0);
      var esc = Math.min((meia - 16) / c.vw, (H - 16) / c.vh);
      if (emb) pexDesenhar(L, pg, emb, pg0, lado * meia + (meia - c.vw * esc) / 2, (H - c.vh * esc) / 2, esc);
    }
  }
  return { ok: true, texto: 'Montei o livreto: ' + n + ' página(s) em ' + (faces.length / 2) + ' folha(s) A4. Imprima frente e verso escolhendo "virar na borda curta", em tamanho real, dobre ao meio e grampeie na dobra.',
    arquivos: [pexSaida(pexNomeBase(nome) + '-livreto', new Uint8Array(await novo.save()))] };
}

// ------------------------------------------------------------------ marcadores (um nível)
function pexMarcadores(L, doc, itens) {
  if (!itens.length) return;
  var ctx = doc.context, pages = doc.getPages(), raiz = ctx.nextRef(), refs = itens.map(function () { return ctx.nextRef(); });
  itens.forEach(function (it, i) {
    var d = { Title: L.PDFHexString.fromText(it.titulo), Parent: raiz, Dest: [pages[it.pagina - 1].ref, L.PDFName.of('XYZ'), L.PDFNull, L.PDFNull, L.PDFNull] };
    if (i > 0) d.Prev = refs[i - 1];
    if (i < itens.length - 1) d.Next = refs[i + 1];
    ctx.assign(refs[i], ctx.obj(d));
  });
  ctx.assign(raiz, ctx.obj({ Type: 'Outlines', First: refs[0], Last: refs[refs.length - 1], Count: itens.length }));
  doc.catalog.set(L.PDFName.of('Outlines'), raiz);
}

// ------------------------------------------------------------------ unir com índice
export async function unirComIndice(deps, arquivos, opc) {
  var L = deps.PDFLib, o = opc || {};
  if (!arquivos || arquivos.length < 2) return pexFalha('Para unir com índice, anexe dois ou mais PDFs.');
  var fontes = [];
  for (var i = 0; i < arquivos.length; i++) fontes.push({ doc: await pexAbrir(deps, arquivos[i].bytes), titulo: pexLimpo(String(arquivos[i].nome || 'arquivo').replace(/\.pdf$/i, ''), 110) });
  var doc = await L.PDFDocument.create(), fonte = await doc.embedFont(L.StandardFonts.Helvetica), forte = await doc.embedFont(L.StandardFonts.HelveticaBold);
  var W = PEX_A4[0], H = PEX_A4[1], M = 56, porPagina = 30, nIndice = Math.ceil(fontes.length / porPagina), indices = [];
  for (var k = 0; k < nIndice; k++) indices.push(doc.addPage([W, H]));
  var inicio = [];
  for (var f = 0; f < fontes.length; f++) {
    inicio.push(doc.getPageCount() + 1);
    (await doc.copyPages(fontes[f].doc, fontes[f].doc.getPageIndices())).forEach(function (p) { doc.addPage(p); });
  }
  indices.forEach(function (pg, k2) { pg.drawText(pexCortar(pexLimpo(o.titulo, 80) || 'Índice', forte, 16, W - M * 2), { x: M, y: H - M, size: 16, font: forte }); });
  fontes.forEach(function (fo, j) {
    var pg = indices[Math.floor(j / porPagina)], y = H - M - 34 - (j % porPagina) * 23, num = String(inicio[j]);
    var lw = fonte.widthOfTextAtSize(num, 11), t = pexCortar((j + 1) + '. ' + fo.titulo, fonte, 11, W - M * 2 - lw - 40);
    pg.drawText(t, { x: M, y: y, size: 11, font: fonte });
    var x = M + fonte.widthOfTextAtSize(t, 11) + 4, fim = W - M - lw - 6;
    var pontos = ''; while (fonte.widthOfTextAtSize(pontos + '. ', 11) < fim - x) pontos += '. ';
    pg.drawText(pontos, { x: x, y: y, size: 11, font: fonte, color: L.rgb(0.55, 0.55, 0.55) });
    pg.drawText(num, { x: W - M - lw, y: y, size: 11, font: fonte });
    var ref = doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [M, y - 4, W - M, y + 14], Border: [0, 0, 0], Dest: [doc.getPage(inicio[j] - 1).ref, L.PDFName.of('XYZ'), L.PDFNull, L.PDFNull, L.PDFNull] }));
    pg.node.addAnnot(ref);
  });
  pexMarcadores(L, doc, [{ titulo: 'Índice', pagina: 1 }].concat(fontes.map(function (fo, j) { return { titulo: fo.titulo, pagina: inicio[j] }; })));
  if (o.numerar) {
    var total = doc.getPageCount();
    doc.getPages().forEach(function (pg, j) { var t = (j + 1) + ' / ' + total; pexTexto(L, pg, t, pdfCaixa(pg).vw - 30 - fonte.widthOfTextAtSize(t, 9), 16, 9, fonte); });
  }
  return { ok: true, texto: 'Uni ' + fontes.length + ' arquivos com uma folha de índice (clicável) e marcadores: ' + doc.getPageCount() + ' página(s) no total. Os títulos do índice são os nomes dos arquivos.',
    arquivos: [pexSaida('unido-com-indice', new Uint8Array(await doc.save()))] };
}

// ------------------------------------------------------------------ dividir pelos marcadores
export async function dividirPorMarcadores(deps, bytes, nome) {
  if (!deps.pdfjs) return pexFalha('O leitor de PDF não está disponível neste aparelho.');
  var doc = await pexAbrir(deps, bytes), js = await deps.pdfjs.getDocument({ wasmUrl: String((deps.pdfjs.GlobalWorkerOptions || {}).workerSrc || '').replace(/[^\/]*$/, 'pdfjs-wasm/') || undefined, data: new Uint8Array(bytes), isEvalSupported: false }).promise;
  var itens = (await js.getOutline()) || [], cortes = [];
  for (var i = 0; i < itens.length; i++) {
    try {
      var d = itens[i].dest; if (typeof d === 'string') d = await js.getDestination(d);
      if (!Array.isArray(d)) continue;
      var p = typeof d[0] === 'number' ? d[0] : await js.getPageIndex(d[0]);
      cortes.push({ i: p, titulo: String(itens[i].title || '').trim() });
    } catch (e) { /* marcador sem página */ }
  }
  cortes.sort(function (a, b) { return a.i - b.i; });
  cortes = cortes.filter(function (c, k) { return !k || c.i !== cortes[k - 1].i; });
  if (cortes.length && cortes[0].i > 0) cortes.unshift({ i: 0, titulo: 'início' });
  if (cortes.length < 2) return pexFalha('Este PDF não tem marcadores suficientes para dividir. Use "Criar marcadores" antes, ou "Dividir" por faixas.');
  if (cortes.length > 100) return pexFalha('Há ' + cortes.length + ' marcadores; o limite é 100 partes. Use "Dividir" por faixas.');
  var L = deps.PDFLib, n = doc.getPageCount(), arquivos = [], linhas = [];
  for (var k = 0; k < cortes.length; k++) {
    var de = cortes[k].i, ate = k + 1 < cortes.length ? cortes[k + 1].i : n, idx = [];
    for (var q = de; q < ate; q++) idx.push(q);
    var novo = await L.PDFDocument.create();
    (await novo.copyPages(doc, idx)).forEach(function (pg) { novo.addPage(pg); });
    var rotulo = (cortes[k].titulo || 'parte').replace(/[^\wÀ-ÿ.\- ]+/g, '_').slice(0, 60);
    var nomeParte = ('0' + (k + 1)).slice(-2) + ' - ' + rotulo;
    arquivos.push(pexSaida(nomeParte, new Uint8Array(await novo.save())));
    linhas.push('- ' + nomeParte + ' (pág. ' + (de + 1) + (ate - de > 1 ? ' a ' + ate : '') + ')');
  }
  return { ok: true, texto: 'Dividi em ' + arquivos.length + ' arquivos, um por marcador principal:\n' + linhas.join('\n'), arquivos: arquivos };
}

// ------------------------------------------------------------------ limpar digitalização
// Trata os pixels RGBA no próprio vetor (largura em pixels, usada no preto e branco). modo: 'cinza' | 'pb' (preto e branco) | 'clarear' (mantém a cor).
// Preto e branco por comparação com a vizinhança (soma acumulada): sombra, papel amarelado e margem branca não viram bloco preto.
function pexPretoBranco(data, w, lum) {
  var h = Math.max(1, data.length / 4 / w | 0), L1 = w + 1, soma = new Float64Array(L1 * (h + 1)), cinza = new Uint8Array(w * h), x, y;
  for (y = 0; y < h; y++) {
    var linha = 0;
    for (x = 0; x < w; x++) { var v = lum((y * w + x) * 4); cinza[y * w + x] = v; linha += v; soma[(y + 1) * L1 + x + 1] = soma[y * L1 + x + 1] + linha; }
  }
  var r = Math.max(8, w / 16 | 0);
  for (y = 0; y < h; y++) {
    var y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (x = 0; x < w; x++) {
      var x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      var media = (soma[y1 * L1 + x1] - soma[y0 * L1 + x1] - soma[y1 * L1 + x0] + soma[y0 * L1 + x0]) / ((x1 - x0) * (y1 - y0));
      var g = cinza[y * w + x], b = g < 80 || g < media * 0.78 ? 0 : 255, k = (y * w + x) * 4;
      data[k] = data[k + 1] = data[k + 2] = b;
    }
  }
  return data;
}
export function filtrarPixels(data, modo, largura) {
  var hist = new Array(256), i, total = data.length / 4;
  for (i = 0; i < 256; i++) hist[i] = 0;
  function lum(k) { return (data[k] * 299 + data[k + 1] * 587 + data[k + 2] * 114) / 1000 | 0; }
  for (i = 0; i < data.length; i += 4) hist[lum(i)]++;
  function percentil(p) { var alvo = total * p, soma = 0; for (var v = 0; v < 256; v++) { soma += hist[v]; if (soma >= alvo) return v; } return 255; }
  var baixo = Math.min(percentil(0.01), 100), alto = Math.max(percentil(0.7), 160);
  if (modo === 'pb') return pexPretoBranco(data, largura || total, lum);
  var f = 255 / (alto - baixo);
  for (i = 0; i < data.length; i += 4) {
    if (modo === 'cinza') { var g = (lum(i) - baixo) * f; data[i] = data[i + 1] = data[i + 2] = g < 0 ? 0 : g > 255 ? 255 : g; continue; }
    for (var j = 0; j < 3; j++) { var x = (data[i + j] - baixo) * f; data[i + j] = x < 0 ? 0 : x > 255 ? 255 : x; }
  }
  return data;
}
export async function limparDigitalizacao(deps, bytes, opc, nome) {
  if (typeof deps.renderizar !== 'function') return pexFalha('Limpar digitalização só funciona no navegador do app.');
  var modo = opc && (opc.modo === 'pb' || opc.modo === 'clarear') ? opc.modo : 'cinza';
  var origem = await pexAbrir(deps, bytes), n = origem.getPageCount();
  if (n > PEX_MAX_IMAGEM) return pexFalha('Limpo até ' + PEX_MAX_IMAGEM + ' páginas por vez. Divida o arquivo antes.');
  var novo = await deps.PDFLib.PDFDocument.create(), png = modo === 'pb';
  for (var i = 0; i < n; i++) {
    if (typeof deps.progresso === 'function') deps.progresso('Limpando a página ' + (i + 1) + ' de ' + n + '…', i, n);
    var c = pdfCaixa(origem.getPage(i));
    var img = await deps.renderizar(i, { escala: 2, formato: png ? 'png' : 'jpeg', qualidade: 0.72, tarjas: [], filtro: modo });
    var emb = png ? await novo.embedPng(img) : await novo.embedJpg(img);
    novo.addPage([c.vw, c.vh]).drawImage(emb, { x: 0, y: 0, width: c.vw, height: c.vh });
  }
  var saida = new Uint8Array(await novo.save());
  var mb = function (b) { return (b / 1048576).toFixed(2).replace('.', ',') + ' MB'; };
  return { ok: true, texto: 'Limpei ' + n + ' página(s) (' + (modo === 'pb' ? 'preto e branco' : modo === 'clarear' ? 'fundo clareado, com cor' : 'tons de cinza') + '): de ' + mb(bytes.length) + ' para ' + mb(saida.length) + '. As páginas viraram imagem; para pesquisar o texto, passe o resultado no OCR. Confira se nada claro (carimbo, lápis) sumiu.',
    arquivos: [pexSaida(pexNomeBase(nome) + '-limpo', saida)] };
}

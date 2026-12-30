// Oficina de PDF do Paulus: ferramentas que o pdf.mjs não tinha (ler texto, buscar, tarja real, destacar, comprimir, PDF→imagens, páginas em branco,
// recorte, A4, várias páginas por folha, comparar, links, tabela→CSV, texto→PDF). Tudo NO APARELHO: o arquivo nunca vai ao Worker, à IA ou à rede.
//
// Dependências injetadas (para rodar no navegador e nos testes do Node):
//   deps = { PDFLib, pdfjs, renderizar }
//     PDFLib      biblioteca pdf-lib (vendor/pdf-lib.min.js)
//     pdfjs       biblioteca pdf.js (vendor/pdf.min.mjs), só para LER texto/posições/links
//     renderizar  async (indicePagina0, { escala, formato:'jpeg'|'png', qualidade, tarjas:[{x,y,w,h}] }) -> Uint8Array
//                 (só no navegador: desenha a página em canvas; as tarjas vêm em coordenadas do PDF, origem embaixo à esquerda, sem rotação;
//                  tarjasFracao [{x,y,w,h}] vêm em fração da imagem desenhada, origem em cima à esquerda, e valem para a tarja manual)
//
//     ocr         (opcional) async (imagemBytes) -> { largura, altura, palavras:[{ texto, x0, y0, x1, y1, linha, conf }] }  (pixels da imagem, origem em cima à esquerda)
//                 Com `ocr` e `renderizar`, as páginas SEM texto selecionável (escaneadas) são lidas por OCR no aparelho e todas as ferramentas de texto passam a funcionar nelas.
//     JSZip       (opcional; só PDF → Word) biblioteca JSZip (vendor/jszip.min.js): um .docx é um ZIP. Word → PDF também a usa para ler o .docx.
//     progresso   (opcional) (texto, feito?, total?) => void, para avisar "lendo a página 3 de 12 por OCR".
//
// Todas recebem bytes (Uint8Array) e devolvem { ok, texto, arquivos:[{nome,bytes,tipo}], ... }. Erros de uso viram { ok:false, texto }.
// Tarja REAL: a página tarjada é rasterizada (vira imagem com as caixas pretas já pintadas), então o texto de baixo deixa de existir no arquivo.
// Limite honesto: página tarjada perde o texto selecionável. Sem lookbehind e sem BigInt de propósito (Safari/iOS antigos).

import { montarDocx, docxParaPdf, DOCX_TIPO } from './pdf-word.mjs';
import { pdfCaixa, pdfParaCru } from './pdf.mjs';
import { carimbarPdf, cabecalhoRodape, margemEncadernacao, montarLivreto, unirComIndice, dividirPorMarcadores, limparDigitalizacao } from './pdf-extra.mjs';

var MAIS_MAX_PAGINAS = 3000;

function maisBytes(b) {
  if (b instanceof Uint8Array) return b;
  if (b && typeof b.byteLength === 'number') return new Uint8Array(b);
  throw maisErro('Não consegui ler o arquivo.');
}
function maisErro(m) { var e = new Error(m); e.pdf = true; return e; }
function maisSemAcento(s) {
  var o = '';
  s = String(s == null ? '' : s).toLowerCase();
  for (var i = 0; i < s.length; i++) {
    var c = s.charAt(i), d = c;
    try { d = c.normalize('NFD').charAt(0); } catch (e) { d = c; }
    o += d;
  }
  return o;
}
function maisNomeBase(nome, sufixo) {
  var b = String(nome || 'documento').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[^\wÀ-ÿ.\- ]+/g, '_').slice(0, 80) || 'documento';
  return b + (sufixo || '');
}
function maisCopia(b) { var u = maisBytes(b); return new Uint8Array(u); }
// embute JPG ou PNG conforme os bytes (o renderizador do app devolve JPG; os testes devolvem PNG)
async function maisEmbutirImagem(doc, bytes) {
  var b = maisBytes(bytes);
  return (b[0] === 0x89 && b[1] === 0x50) ? doc.embedPng(b) : doc.embedJpg(b);
}

async function maisAbrirJs(deps, bytes) {
  if (!deps || !deps.pdfjs) throw maisErro('O leitor de PDF não está disponível neste aparelho.');
  var doc;
  try { doc = await deps.pdfjs.getDocument({ wasmUrl: String((deps.pdfjs.GlobalWorkerOptions || {}).workerSrc || '').replace(/[^\/]*$/, 'pdfjs-wasm/') || undefined, data: maisCopia(bytes), isEvalSupported: false }).promise; }
  catch (e) { throw maisErro(e && e.name === 'PasswordException' ? 'Este PDF tem senha. Use "Remover senha" na Central de PDF (você precisa saber a senha) e envie de novo.' : 'Não consegui abrir este PDF (arquivo danificado?).'); }
  if (doc.numPages > MAIS_MAX_PAGINAS) throw maisErro('PDF com páginas demais (limite ' + MAIS_MAX_PAGINAS + ').');
  return doc;
}
async function maisAbrirLib(deps, bytes) {
  try { return await deps.PDFLib.PDFDocument.load(maisCopia(bytes), { ignoreEncryption: false, updateMetadata: false }); }
  catch (e) { throw maisErro('Não consegui abrir este PDF para editar (com senha ou danificado).'); }
}

// ------------------------------------------------------------------ leitura de texto com posição
var MAIS_MAX_PAGINAS_OCR = 30;
var MAIS_ESCALA_OCR = 3;
var MAIS_CONF_MIN = 25;

// opc.ocr === false: só o texto que já existe no arquivo (diagnóstico, conferência, comparação).
// Com deps.ocr + deps.renderizar, páginas sem texto são lidas por OCR (até 30 por pedido; página girada não entra). deps._ocr conta o que foi feito.
export async function lerPaginasComTexto(deps, bytes, opc) {
  var doc = await maisAbrirJs(deps, bytes), paginas = [], usar = !!(deps.ocr && deps.renderizar) && !(opc && opc.ocr === false);
  for (var i = 1; i <= doc.numPages; i++) {
    var pg = await doc.getPage(i), vp = pg.getViewport({ scale: 1 }), c = await pg.getTextContent(), itens = [], txt = '';
    c.items.forEach(function (it) {
      if (typeof it.str !== 'string') return;
      var fam = c.styles && c.styles[it.fontName] ? c.styles[it.fontName].fontFamily : '';
      if (it.str && it.str.trim()) itens.push({ mono: fam === 'monospace', str: it.str, x: it.transform[4], y: it.transform[5], w: it.width || 0, h: it.height || Math.abs(it.transform[3]) || 10 });
      txt += it.str + (it.hasEOL ? '\n' : (it.str ? ' ' : ''));
    });
    var v = pg.view || [0, 0];
    paginas.push({ pagina: i, largura: vp.width, altura: vp.height, itens: itens, texto: txt.replace(/[ \t]+\n/g, '\n').replace(/[ \t]{2,}/g, ' ').trim(), rotacao: pg.rotate || 0, origemX: v[0] || 0, origemY: v[1] || 0 });
  }
  if (usar) await maisAplicarOcr(deps, paginas);
  return paginas;
}

// Resultado do tesseract.js -> palavras no formato de deps.ocr. Aceita a saída nova (data.blocks > parágrafos > linhas > palavras, pedida com { blocks: true })
// e a antiga (data.words / data.lines). `linha` é o número da linha, para o texto manter as quebras.
export function palavrasDoTesseract(data) {
  var out = [], d = data || {}, linhas = [];
  if (Array.isArray(d.blocks)) {
    d.blocks.forEach(function (b) { (b.paragraphs || []).forEach(function (pa) { (pa.lines || []).forEach(function (l) { linhas.push(l.words || []); }); }); });
  } else if (Array.isArray(d.lines) && d.lines.length) {
    d.lines.forEach(function (l) { linhas.push(l.words || []); });
  } else if (Array.isArray(d.words)) {
    var ultimo = null, atual = null;
    d.words.forEach(function (w) {
      var cy = w.bbox ? (w.bbox.y0 + w.bbox.y1) / 2 : 0, h = w.bbox ? (w.bbox.y1 - w.bbox.y0) : 0;
      if (ultimo === null || Math.abs(cy - ultimo) > h * 0.6) { atual = []; linhas.push(atual); }
      atual.push(w); ultimo = cy;
    });
  }
  linhas.forEach(function (ws, i) {
    ws.forEach(function (w) {
      var bb = w.bbox || {};
      if (![bb.x0, bb.y0, bb.x1, bb.y1].every(function (n) { return typeof n === 'number' && isFinite(n); })) return;
      out.push({ texto: w.text, x0: bb.x0, y0: bb.y0, x1: bb.x1, y1: bb.y1, linha: i, conf: typeof w.confidence === 'number' ? w.confidence : undefined });
    });
  });
  return out;
}

// Converte as palavras do OCR (pixels) em itens de texto no mesmo formato do pdf.js (pontos do PDF, y = linha de base).
export function maisItensDoOcr(res, p) {
  var itens = [], txt = '', linhaAnt = null;
  if (!res || !res.largura || !res.altura || !Array.isArray(res.palavras)) return { itens: itens, texto: txt };
  var sx = p.largura / res.largura, sy = p.altura / res.altura;
  res.palavras.forEach(function (w) {
    var t = String(w.texto == null ? '' : w.texto).trim();
    if (!t || (typeof w.conf === 'number' && w.conf < MAIS_CONF_MIN)) return;
    var caixaH = (w.y1 - w.y0) * sy, h = caixaH / 1.2, base = p.altura - w.y1 * sy;
    itens.push({ str: t, x: p.origemX + w.x0 * sx, y: p.origemY + base + 0.2 * h, w: (w.x1 - w.x0) * sx, h: h });
    if (linhaAnt !== null && w.linha !== linhaAnt) txt += '\n'; else if (txt) txt += ' ';
    txt += t; linhaAnt = w.linha;
  });
  return { itens: itens, texto: txt.trim() };
}

async function maisAplicarOcr(deps, paginas) {
  var estado = deps._ocr || (deps._ocr = { paginas: 0, puladas: 0, giradas: 0, falhas: 0 });
  var alvo = paginas.filter(function (p) { return !p.texto; }), feitas = 0;
  for (var k = 0; k < alvo.length; k++) {
    var p = alvo[k];
    if (p.rotacao) { estado.giradas++; continue; }
    if (feitas >= MAIS_MAX_PAGINAS_OCR) { estado.puladas++; continue; }
    feitas++;
    if (typeof deps.progresso === 'function') { try { deps.progresso('Lendo a página ' + p.pagina + ' por OCR (' + feitas + ' de ' + Math.min(alvo.length, MAIS_MAX_PAGINAS_OCR) + ')…'); } catch (e) { /* ignora */ } }
    try {
      var img = await deps.renderizar(p.pagina - 1, { escala: MAIS_ESCALA_OCR, formato: 'png' });
      var r = maisItensDoOcr(await deps.ocr(img), p);
      if (r.texto) { p.itens = r.itens; p.texto = r.texto; p.ocr = true; estado.paginas++; }
    } catch (e) { estado.falhas++; }
  }
}

// Aviso padrão quando o OCR trabalhou (vai no fim da resposta de qualquer ferramenta de texto).
export function maisNotaOcr(estado) {
  if (!estado) return '';
  var n = [];
  if (estado.paginas) n.push('Li ' + estado.paginas + ' página(s) escaneada(s) por OCR (reconhecimento de imagem). O OCR pode errar letras, acentos e números: confira no original antes de usar.');
  if (estado.puladas) n.push(estado.puladas + ' página(s) sem texto ficaram de fora (limite de ' + MAIS_MAX_PAGINAS_OCR + ' páginas por OCR em cada pedido). Divida o PDF e peça de novo.');
  if (estado.giradas) n.push(estado.giradas + ' página(s) escaneada(s) estão giradas no arquivo e não foram lidas por OCR; peça "girar" para endireitar (salvando uma cópia) e tente de novo.');
  if (estado.falhas) n.push('O OCR falhou em ' + estado.falhas + ' página(s).');
  return n.join(' ');
}

// Mensagem quando não há texto para trabalhar: diz se é porque falta o OCR ou porque o OCR nada leu.
function maisSemTexto(deps, oQue) {
  if (deps && deps.ocr && deps.renderizar) return 'Este PDF não tem texto selecionável e o OCR (leitura de imagem) não encontrou texto legível nas páginas. Refaça a digitalização com boa luz, página reta e resolução de 200 a 300 dpi, ou use o arquivo de origem (Word, Verbus). ' + oQue;
  return 'Este PDF não tem texto selecionável (parece escaneado) e o leitor de imagem (OCR) não está disponível neste aparelho agora. Tente de novo com a internet ligada (o OCR baixa uma vez) ou use o arquivo de origem (Word, Verbus). ' + oQue;
}

export async function extrairTexto(deps, bytes, nome) {
  var ps = await lerPaginasComTexto(deps, bytes);
  var com = ps.filter(function (p) { return p.texto; });
  if (!com.length) return { ok: false, texto: maisSemTexto(deps, '') };
  var saida = ps.map(function (p) { return '--- Página ' + p.pagina + ' ---\n' + p.texto; }).join('\n\n');
  var enc = new TextEncoder().encode(saida);
  return { ok: true, texto: 'Extraí o texto de ' + com.length + ' de ' + ps.length + ' página(s).' + (com.length < ps.length ? ' As demais não têm texto selecionável.' : ''),
    arquivos: [{ nome: maisNomeBase(nome) + '-texto.txt', bytes: enc, tipo: 'text/plain' }], conteudo: saida };
}

// ------------------------------------------------------------------ PDF -> Word e Word -> PDF (lógica em shared/pdf-word.mjs)
// Fotos JPEG de cada página, para o Word. O vínculo página → imagem vem dos recursos da própria página (exato); a posição dentro da página não.
// Só entra JPEG em tons de cinza ou RGB (CMYK sai com cor trocada no Word) e imagem de pelo menos 16 px. Máscaras de transparência não contam.
// Devolve { porPagina: { 1: [{ bytes, w, h }] }, total, ignoradas, limite } (limite = true se passou de 60 imagens ou 40 MB).
export async function imagensPorPagina(deps, bytes) {
  var L = deps.PDFLib, doc = await maisAbrirLib(deps, bytes), ctx = doc.context, porPagina = {}, total = 0, ignoradas = 0, limite = false, peso = 0, mascaras = {};
  function nomeDe(v) { return v && v.decodeText ? v.decodeText() : ''; }
  ctx.enumerateIndirectObjects().forEach(function (par) {
    var o = par[1]; if (!(o instanceof L.PDFRawStream)) return;
    var sm = o.dict.get(L.PDFName.of('SMask')); if (sm && sm.tag) mascaras[sm.tag] = 1;
  });
  var paginas = doc.getPages();
  for (var i = 0; i < paginas.length; i++) {
    var res = paginas[i].node.Resources(), xo = res && res.lookup(L.PDFName.of('XObject'));
    if (!xo || !xo.entries) continue;
    var vistos = {};
    xo.entries().forEach(function (par) {
      var ref = par[1], o = ctx.lookup(ref);
      if (!(o instanceof L.PDFRawStream)) return;
      var d = o.dict; if (nomeDe(d.get(L.PDFName.of('Subtype'))) !== 'Image') return;
      if (ref && ref.tag) { if (mascaras[ref.tag] || vistos[ref.tag]) return; vistos[ref.tag] = 1; }
      var f = d.get(L.PDFName.of('Filter')), fn = [];
      if (f && f.decodeText) fn = [nomeDe(f)]; else if (f && f.asArray) fn = f.asArray().map(nomeDe);
      var w = d.get(L.PDFName.of('Width')), h = d.get(L.PDFName.of('Height')), cs = nomeDe(d.get(L.PDFName.of('ColorSpace')));
      if (!(w && h && w.asNumber && h.asNumber)) return;
      if (w.asNumber() < 16 || h.asNumber() < 16) return;
      if (fn.length !== 1 || fn[0] !== 'DCTDecode' || cs === 'DeviceCMYK') { ignoradas++; return; }
      if (total >= 60 || peso + o.contents.length > 40 * 1048576) { limite = true; return; }
      (porPagina[i + 1] = porPagina[i + 1] || []).push({ bytes: new Uint8Array(o.contents), w: w.asNumber(), h: h.asNumber() });
      total++; peso += o.contents.length;
    });
  }
  return { porPagina: porPagina, total: total, ignoradas: ignoradas, limite: limite };
}

export async function pdfParaWord(deps, bytes, nome) {
  if (!deps || !deps.JSZip) return { ok: false, texto: 'A biblioteca que monta arquivos Word (ZIP) não está disponível neste aparelho agora. Tente de novo com a internet ligada.' };
  var ps = await lerPaginasComTexto(deps, bytes), fig = { porPagina: {}, total: 0, ignoradas: 0, limite: false };
  try { fig = await imagensPorPagina(deps, bytes); } catch (e) { /* sem imagens: segue só com o texto */ }
  if (!ps.some(function (p) { return p.texto; }) && !fig.total) return { ok: false, texto: maisSemTexto(deps, '') };
  var r = await montarDocx(deps.JSZip, ps, maisNomeBase(nome), fig.porPagina);
  var nota = [];
  if (r.semTexto) nota.push(r.semTexto + ' página(s) sem texto ficaram em branco no Word.');
  if (r.imagens) nota.push(r.imagens + ' imagem(ns) JPEG foram para o Word, no fim do texto da página onde estavam (a posição exata não é mantida).');
  if (fig.ignoradas) nota.push(fig.ignoradas + ' imagem(ns) em outro formato (ou CMYK) ficaram de fora; \"converter o PDF em JPG\" traz as páginas inteiras.');
  if (fig.limite) nota.push('Passou de 60 imagens ou 40 MB: só as primeiras entraram.');
  if (r.giradas) nota.push(r.giradas + ' página(s) estão giradas no PDF; confira a ordem das linhas.');
  return { ok: true,
    texto: 'Converti ' + ps.length + ' página(s) em um Word editável (' + r.paragrafos + ' parágrafo(s)). O texto, os títulos, os recuos e as colunas foram reconstruídos pela posição; fonte vira Arial; desenhos e linhas de tabela não vêm junto. Abra o Word e confira o resultado.' + (nota.length ? ' ' + nota.join(' ') : ''),
    arquivos: [{ nome: maisNomeBase(nome) + '.docx', bytes: r.bytes, tipo: DOCX_TIPO, paginas: ps.length }] };
}

export async function wordParaPdf(deps, bytes, nome) {
  var r = await docxParaPdf(deps, maisBytes(bytes));
  var avisos = (r.avisos || []).filter(Boolean);
  return { ok: true,
    texto: 'Converti o Word em PDF (' + r.paginas + ' página(s)).' + (avisos.length ? ' ' + avisos.join(' ') : ''),
    arquivos: [{ nome: maisNomeBase(nome) + '.pdf', bytes: r.bytes, tipo: 'application/pdf', paginas: r.paginas }] };
}

// ------------------------------------------------------------------ OCR: cópia pesquisável
// Lê por OCR as páginas sem texto e devolve (1) uma cópia do PDF com o texto reconhecido numa camada invisível (dá para buscar, selecionar e copiar; a imagem
// continua igual) e (2) o texto em .txt. Páginas que já têm texto não são mexidas. O original não é alterado.
export async function ocrPdf(deps, bytes, nome) {
  if (!(deps.ocr && deps.renderizar)) return { ok: false, texto: 'O leitor de imagem (OCR) não está disponível neste aparelho agora. Ele baixa uma vez e depois funciona sem internet; confira a conexão e tente de novo. Enquanto isso, o arquivo de origem (Word, Verbus) dispensa OCR.' };
  deps._ocr = { paginas: 0, puladas: 0, giradas: 0, falhas: 0 };
  var ps = await lerPaginasComTexto(deps, bytes), L = deps.PDFLib;
  var escaneadas = ps.filter(function (p) { return p.ocr; });
  var semTexto = ps.filter(function (p) { return !p.texto; }).length;
  if (!ps.some(function (p) { return !p.texto || p.ocr; })) return { ok: true, texto: 'Este PDF já tem texto selecionável em todas as páginas; não precisa de OCR.', arquivos: [] };
  if (!escaneadas.length) return { ok: false, texto: maisSemTexto(deps, '') + (maisNotaOcr(deps._ocr) ? ' ' + maisNotaOcr(deps._ocr) : '') };
  var doc = await maisAbrirLib(deps, bytes), fonte = await doc.embedFont(L.StandardFonts.Helvetica), cache = {};
  function limpar(t) {
    return String(t).split('').map(function (ch) {
      if (cache[ch] === undefined) { try { fonte.widthOfTextAtSize(ch, 1); cache[ch] = ch; } catch (e) { cache[ch] = '?'; } }
      return cache[ch];
    }).join('');
  }
  var palavras = 0;
  escaneadas.forEach(function (p) {
    var pg = doc.getPage(p.pagina - 1);
    p.itens.forEach(function (it) {
      // o tamanho acompanha a largura da caixa do OCR (para a seleção, a busca e uma tarja futura cobrirem a palavra inteira), dentro de 0,6 a 1,6 vez a altura
      var t = limpar(it.str), tam = Math.max(3, it.h * 0.95), nat = fonte.widthOfTextAtSize(t, tam);
      if (nat > 0 && it.w > 0) tam = Math.max(2, Math.min(it.h * 1.6, Math.max(it.h * 0.6, tam * (it.w / nat))));
      pg.drawText(t, { x: it.x, y: it.y, size: tam, font: fonte, opacity: 0 });
      palavras++;
    });
  });
  doc.setProducer('Paulus (OCR no aparelho)');
  var saida = new Uint8Array(await doc.save());
  var txt = ps.map(function (p) { return '--- Página ' + p.pagina + ' ---\n' + p.texto; }).join('\n\n');
  var base = maisNomeBase(nome);
  var nota = maisNotaOcr(deps._ocr);
  return { ok: true, conteudo: txt, texto: 'Pronto: li ' + escaneadas.length + ' página(s) por OCR (' + palavras + ' palavras) e gerei uma cópia pesquisável. A aparência não muda; o texto está numa camada invisível, então dá para buscar e copiar.' +
    (semTexto - escaneadas.length > 0 ? ' ' + (semTexto - escaneadas.length) + ' página(s) sem texto ficaram como estavam (em branco, giradas ou acima do limite).' : '') + (nota ? ' ' + nota : ''),
    arquivos: [{ nome: base + '-pesquisavel.pdf', bytes: saida, tipo: 'application/pdf' }, { nome: base + '-texto.txt', bytes: new TextEncoder().encode(txt), tipo: 'text/plain' }] };
}

// ------------------------------------------------------------------ busca e achados
// Onde o trecho [k, k+tam) cai dentro do item: o PDF só dá a largura do item inteiro. Contar letras por igual erra muito (dígito é largo,
// espaço, ponto e "i" são estreitos) e a tarja deixava o fim do CPF à mostra; por isso cada letra pesa como na Helvetica (fonte de largura fixa pesa igual).
function maisPeso(c) {
  if (/[0-9]/.test(c)) return 556;
  if (/[ .,:;!|'/\\\[\]ftI]/.test(c)) return 278;
  if (/[ijl]/.test(c)) return 222;
  if (/[()\-r{}"`]/.test(c)) return 333;
  if (/[mMW]/.test(c)) return 860;
  if (/[@%]/.test(c)) return 960;
  if (/[A-ZÀ-Ý]/.test(c)) return 690;
  if (/[cksvxyzJ]/.test(c)) return 500;
  return 556;
}
function maisTrechoX(it, k, tam) {
  var s = String(it.str), ate = [0], i;
  for (i = 0; i < s.length; i++) ate.push(ate[i] + (it.mono ? 1 : maisPeso(s.charAt(i))));
  var total = ate[s.length] || 1, a = Math.max(0, Math.min(k, s.length)), b = Math.max(a, Math.min(k + tam, s.length));
  return { x: it.x + it.w * ate[a] / total, w: it.w * (ate[b] - ate[a]) / total };
}
function maisAchar(pagina, termo) {
  var alvo = maisSemAcento(termo).trim(), out = [];
  if (!alvo) return out;
  pagina.itens.forEach(function (it) {
    var s = maisSemAcento(it.str), ini = 0, k;
    while ((k = s.indexOf(alvo, ini)) !== -1) {
      var p = maisTrechoX(it, k, alvo.length);
      out.push({ pagina: pagina.pagina, x: p.x, y: it.y - it.h * 0.2, w: p.w, h: it.h * 1.2, trecho: it.str.slice(Math.max(0, k - 25), k + alvo.length + 25) });
      ini = k + Math.max(1, alvo.length);
    }
  });
  return out;
}
export async function buscarNoPdf(deps, bytes, termo) {
  var ps = await lerPaginasComTexto(deps, bytes), ach = [];
  ps.forEach(function (p) { ach = ach.concat(maisAchar(p, termo)); });
  if (!ach.length) return { ok: true, texto: 'Não encontrei "' + termo + '" neste PDF.', achados: [] };
  var porPag = {};
  ach.forEach(function (a) { porPag[a.pagina] = (porPag[a.pagina] || 0) + 1; });
  var lista = Object.keys(porPag).map(function (p) { return 'pág. ' + p + ' (' + porPag[p] + ')'; }).join(', ');
  return { ok: true, texto: 'Achei "' + termo + '" ' + ach.length + ' vez(es): ' + lista + '.', achados: ach };
}

// padrões de dado pessoal (sem lookbehind); cada um acha no TEXTO de um item
var MAIS_PADROES = {
  cpf: { rotulo: 'CPF', re: /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g },
  cnpj: { rotulo: 'CNPJ', re: /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g },
  email: { rotulo: 'e-mail', re: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g },
  telefone: { rotulo: 'telefone', re: /(?:\(\d{2}\)\s?|\b\d{2}\s?)?\b9?\d{4}-?\d{4}\b/g },
  nis: { rotulo: 'NIS/NIT', re: /\b\d{3}\.?\d{5}\.?\d{2}-?\d\b/g },
  nascimento: { rotulo: 'data', re: /\b\d{2}\/\d{2}\/\d{4}\b/g }
};
export const PADROES_TARJA = Object.keys(MAIS_PADROES);

function maisAcharPadroes(pagina, chaves) {
  var out = [];
  pagina.itens.forEach(function (it) {
    chaves.forEach(function (k) {
      var p = MAIS_PADROES[k]; if (!p) return;
      var re = new RegExp(p.re.source, 'g'), m;
      while ((m = re.exec(it.str))) {
        if (!m[0]) { re.lastIndex++; continue; }
        var t = maisTrechoX(it, m.index, m[0].length);
        out.push({ pagina: pagina.pagina, tipo: p.rotulo, x: t.x, y: it.y - it.h * 0.2, w: t.w, h: it.h * 1.2 });
      }
    });
  });
  return out;
}
export async function localizarSensiveis(deps, bytes, opcoes) {
  var o = opcoes || {}, ps = await lerPaginasComTexto(deps, bytes), ach = [];
  var chaves = (o.padroes && o.padroes.length ? o.padroes : []).filter(function (k) { return MAIS_PADROES[k]; });
  ps.forEach(function (p) {
    ach = ach.concat(maisAcharPadroes(p, chaves));
    (o.termos || []).forEach(function (t) { maisAchar(p, t).forEach(function (a) { a.tipo = 'termo'; delete a.trecho; ach.push(a); }); });
  });
  return { achados: ach, paginas: ps };
}

function maisResumoTipos(ach) {
  var c = {};
  ach.forEach(function (a) { c[a.tipo] = (c[a.tipo] || 0) + 1; });
  return Object.keys(c).map(function (k) { return c[k] + ' ' + k; }).join(', ');
}

// ------------------------------------------------------------------ tarja real (rasteriza as páginas afetadas)
// ------------------------------------------------------------------ tarja manual (áreas desenhadas pela pessoa sobre a miniatura)
// pedido.areas = [{ pagina (1..n), x, y, w, h }] com x,y,w,h em FRAÇÃO (0..1) da página como ela aparece (origem em cima à esquerda, já com a rotação).
// deps.renderizar recebe { tarjasFracao: [{x,y,w,h}] } e pinta de preto sobre a imagem; a página sai como imagem (o texto de baixo some de verdade).
export async function tarjarAreasPdf(deps, bytes, pedido, nome) {
  if (typeof deps.renderizar !== 'function') return { ok: false, texto: 'A tarja precisa desenhar a página; isso só funciona no navegador do app.' };
  var brutas = pedido && Array.isArray(pedido.areas) ? pedido.areas : [];
  if (!brutas.length) return { ok: false, texto: 'Desenhe pelo menos uma área sobre a página para tarjar.' };
  if (brutas.length > 500) return { ok: false, texto: 'São áreas demais (o limite é 500). Tarje em duas rodadas.' };
  var origem = await maisAbrirLib(deps, bytes), total = origem.getPageCount(), porPag = {}, n = 0;
  for (var k = 0; k < brutas.length; k++) {
    var a = brutas[k] || {}, pg = Math.floor(Number(a.pagina));
    if (!(pg >= 1 && pg <= total)) return { ok: false, texto: 'Uma área está na página ' + a.pagina + ', mas o arquivo tem ' + total + '.' };
    var x = Math.max(0, Math.min(1, Number(a.x))), y = Math.max(0, Math.min(1, Number(a.y)));
    var w = Math.min(1 - x, Number(a.w)), h = Math.min(1 - y, Number(a.h));
    if (!(x >= 0) || !(y >= 0) || !(w >= 0.003) || !(h >= 0.003)) continue;
    (porPag[pg] = porPag[pg] || []).push({ x: x, y: y, w: w, h: h }); n++;
  }
  if (!n) return { ok: false, texto: 'As áreas desenhadas ficaram pequenas demais. Arraste sobre o trecho que quer cobrir.' };
  var novo = await deps.PDFLib.PDFDocument.create();
  for (var i = 0; i < total; i++) {
    var tam = maisTamanhoVisivel(origem.getPage(i));   // como a pessoa vê (recortada e girada): a página nova não tem rotação
    if (porPag[i + 1]) {
      var img = await deps.renderizar(i, { escala: 2, formato: 'jpeg', qualidade: 0.9, tarjas: [], tarjasFracao: porPag[i + 1] });
      var emb = await maisEmbutirImagem(novo, img), np = novo.addPage([tam.width, tam.height]);
      np.drawImage(emb, { x: 0, y: 0, width: tam.width, height: tam.height });
    } else {
      var cp = await novo.copyPages(origem, [i]); novo.addPage(cp[0]);
    }
  }
  novo.setTitle(''); novo.setAuthor(''); novo.setSubject(''); novo.setKeywords([]); novo.setProducer('Paulus'); novo.setCreator('Paulus');
  var saida = new Uint8Array(await novo.save());
  var npag = Object.keys(porPag).length;
  return { ok: true, achados: n, texto: 'Tarjei ' + n + ' área(s) em ' + npag + ' página(s). Essas páginas viraram imagem: o texto por baixo foi apagado de verdade e não dá para copiar. Confira cada página tarjada antes de enviar; só some o que está sob as áreas que você desenhou.',
    arquivos: [{ nome: maisNomeBase(nome) + '-tarjado.pdf', bytes: saida, tipo: 'application/pdf' }] };
}

export async function tarjarPdf(deps, bytes, opcoes, nome) {
  var o = opcoes || {};
  if (typeof deps.renderizar !== 'function') return { ok: false, texto: 'A tarja real precisa desenhar a página; isso só funciona no navegador do app.' };
  if (!(o.padroes && o.padroes.length) && !(o.termos && o.termos.length)) return { ok: false, texto: 'Diga o que tarjar: CPF, telefone, e-mail, NIS, datas ou palavras entre aspas.' };
  var r = await localizarSensiveis(deps, bytes, o), ach = r.achados;
  var vistos = {};
  ach = ach.filter(function (a) { var k = a.pagina + '|' + Math.round(a.x) + '|' + Math.round(a.y) + '|' + Math.round(a.w); if (vistos[k]) return false; vistos[k] = 1; return true; });
  if (!ach.length) return { ok: true, texto: 'Não achei nada para tarjar.' + ((deps.ocr && deps.renderizar) ? ' Páginas escaneadas foram lidas por OCR, que pode não reconhecer tudo: abra o arquivo e confira se há dado sensível visível antes de enviar.' : ' Se o PDF é escaneado (foto), o texto dele não é lido sem OCR, e eu não consigo tarjar o que não leio: confira o arquivo.'), arquivos: [], achados: 0 };
  var porPag = {};
  ach.forEach(function (a) { var f = Math.max(1.5, a.h * 0.25); (porPag[a.pagina] = porPag[a.pagina] || []).push({ x: a.x - f, y: a.y - 1, w: a.w + 2 * f, h: a.h + 2 }); });
  var origem = await maisAbrirLib(deps, bytes), novo = await deps.PDFLib.PDFDocument.create();
  var total = origem.getPageCount();
  for (var i = 0; i < total; i++) {
    var tam = maisTamanhoVisivel(origem.getPage(i));   // como a pessoa vê (recortada e girada): a página nova não tem rotação
    if (porPag[i + 1]) {
      var img = await deps.renderizar(i, { escala: o.escala || 2, formato: 'jpeg', qualidade: 0.9, tarjas: porPag[i + 1] });
      var emb = await maisEmbutirImagem(novo, img), np = novo.addPage([tam.width, tam.height]);
      np.drawImage(emb, { x: 0, y: 0, width: tam.width, height: tam.height });
    } else {
      var cp = await novo.copyPages(origem, [i]); novo.addPage(cp[0]);
    }
  }
  novo.setTitle(''); novo.setAuthor(''); novo.setSubject(''); novo.setKeywords([]); novo.setProducer('Paulus'); novo.setCreator('Paulus');
  var saida = new Uint8Array(await novo.save());
  var paginasTarjadas = Object.keys(porPag).length;
  return { ok: true, achados: ach.length, texto: 'Tarjei ' + ach.length + ' trecho(s) (' + maisResumoTipos(ach) + ') em ' + paginasTarjadas + ' página(s). ' +
    'Essas páginas viraram imagem: o texto por baixo foi apagado de verdade e não dá para copiar. Confira o resultado antes de enviar. Tarjar só cobre o que consegue ler: em página escaneada depende do OCR, que pode deixar passar dado (letra manuscrita, foto torta ou borrada); olhe cada página tarjada.',
    arquivos: [{ nome: maisNomeBase(nome) + '-tarjado.pdf', bytes: saida, tipo: 'application/pdf' }] };
}

// ------------------------------------------------------------------ destacar
export async function destacarPdf(deps, bytes, termos, nome) {
  var lista = (termos || []).filter(Boolean);
  if (!lista.length) return { ok: false, texto: 'Diga o que destacar, por exemplo: destacar "prazo" no PDF.' };
  var ps = await lerPaginasComTexto(deps, bytes), doc = await maisAbrirLib(deps, bytes), L = deps.PDFLib, n = 0;
  ps.forEach(function (p) {
    var pg = doc.getPage(p.pagina - 1);
    lista.forEach(function (t) {
      maisAchar(p, t).forEach(function (a) { pg.drawRectangle({ x: a.x, y: a.y, width: a.w, height: a.h, color: L.rgb(1, 0.92, 0.1), opacity: 0.4 }); n++; });
    });
  });
  if (!n) return { ok: true, texto: 'Não encontrei esse texto para destacar.', arquivos: [] };
  return { ok: true, texto: 'Destaquei ' + n + ' trecho(s) em amarelo. Mantive o texto original (o destaque é uma camada transparente).',
    arquivos: [{ nome: maisNomeBase(nome) + '-destacado.pdf', bytes: new Uint8Array(await doc.save()), tipo: 'application/pdf' }] };
}

// ------------------------------------------------------------------ inspeção
export async function inspecionarPdf(deps, bytes) {
  deps = Object.assign({}, deps, { ocr: null });
  var js = await maisAbrirJs(deps, bytes), meta = {}, com = 0, ps = await lerPaginasComTexto(deps, bytes);
  try { var m = await js.getMetadata(); meta = (m && m.info) || {}; } catch (e) { meta = {}; }
  ps.forEach(function (p) { if (p.texto) com++; });
  var tam = ps.length ? Math.round(ps[0].largura) + ' × ' + Math.round(ps[0].altura) + ' pt' : '';
  var lib = await maisAbrirLib(deps, bytes), campos = 0;
  try { campos = lib.getForm().getFields().length; } catch (e) { campos = 0; }
  var linhas = ['Páginas: ' + ps.length, 'Com texto selecionável: ' + com + (com < ps.length ? ' (as outras parecem imagem/escaneadas: peça "fazer OCR" para torná-las pesquisáveis)' : ''), 'Tamanho da 1ª página: ' + tam,
    'Campos de formulário: ' + campos, 'Tamanho do arquivo: ' + (maisBytes(bytes).length / 1024).toFixed(0) + ' KB'];
  if (meta.Title) linhas.push('Título: ' + meta.Title);
  if (meta.Author) linhas.push('Autor: ' + meta.Author + ' (dado oculto no arquivo)');
  if (meta.Creator || meta.Producer) linhas.push('Gerado por: ' + [meta.Creator, meta.Producer].filter(Boolean).join(' / '));
  return { ok: true, texto: linhas.join('\n'), paginas: ps.length, comTexto: com };
}

// ------------------------------------------------------------------ páginas em branco
var MAIS_OPS_PINTURA = ['fill', 'stroke', 'eoFill', 'fillStroke', 'eoFillStroke', 'closeFillStroke', 'closeEOFillStroke', 'paintImageXObject', 'paintInlineImageXObject', 'paintImageMaskXObject', 'paintFormXObject', 'paintXObject', 'shadingFill', 'paintSolidColorImageMask'];
export async function acharPaginasEmBranco(deps, bytes) {
  var js = await maisAbrirJs(deps, bytes), OPS = deps.pdfjs.OPS || {}, pintura = {}, brancas = [];
  MAIS_OPS_PINTURA.forEach(function (k) { if (OPS[k] !== undefined) pintura[OPS[k]] = true; });
  for (var i = 1; i <= js.numPages; i++) {
    var pg = await js.getPage(i), c = await pg.getTextContent(), tem = c.items.some(function (it) { return typeof it.str === 'string' && it.str.trim(); });
    if (tem) continue;
    var lista = await pg.getOperatorList(), desenha = lista.fnArray.some(function (f) { return pintura[f]; });
    if (!desenha) brancas.push(i - 1);
  }
  return brancas;
}
export async function removerPaginasEmBranco(deps, bytes, nome) {
  var br = await acharPaginasEmBranco(deps, bytes), doc = await maisAbrirLib(deps, bytes);
  if (!br.length) return { ok: true, texto: 'Não achei páginas em branco.', arquivos: [] };
  if (br.length >= doc.getPageCount()) return { ok: false, texto: 'Todas as páginas parecem em branco; não removi nada.' };
  br.slice().reverse().forEach(function (i) { doc.removePage(i); });
  return { ok: true, texto: 'Removi ' + br.length + ' página(s) em branco: ' + br.map(function (i) { return i + 1; }).join(', ') + '. Folha com só um rabisco ou marca d\'água muito clara pode não ter sido considerada em branco.',
    arquivos: [{ nome: maisNomeBase(nome) + '-sem-brancas.pdf', bytes: new Uint8Array(await doc.save()), tipo: 'application/pdf' }] };
}

// ------------------------------------------------------------------ recorte, A4, várias páginas por folha
export async function recortarMargens(deps, bytes, mm, nome) {
  var m = Number(mm); if (!isFinite(m) || m <= 0 || m > 100) return { ok: false, texto: 'Informe uma margem entre 1 e 100 mm.' };
  var pt = m * 72 / 25.4, doc = await maisAbrirLib(deps, bytes), n = doc.getPageCount();
  for (var i = 0; i < n; i++) {
    var p = doc.getPage(i), t = pdfCaixa(p);   // corta a partir da borda visível, mesmo quando a página não começa em 0,0
    if (t.w <= pt * 2 + 20 || t.h <= pt * 2 + 20) return { ok: false, texto: 'A margem é grande demais para o tamanho da página.' };
    p.setCropBox(t.x0 + pt, t.y0 + pt, t.w - pt * 2, t.h - pt * 2); p.setMediaBox(t.x0 + pt, t.y0 + pt, t.w - pt * 2, t.h - pt * 2);
  }
  return { ok: true, texto: 'Cortei ' + m + ' mm de cada borda em ' + n + ' página(s). O conteúdo cortado continua dentro do arquivo, só fica escondido; para apagá-lo de verdade use a tarja.',
    arquivos: [{ nome: maisNomeBase(nome) + '-recortado.pdf', bytes: new Uint8Array(await doc.save()), tipo: 'application/pdf' }] };
}

// Página totalmente vazia (sem fluxo de conteúdo) não pode ser embutida pelo pdf-lib: o erro "missing Contents" só aparece na hora de salvar.
// Por isso confere antes e devolve null; quem chama deixa a folha em branco no lugar dela, em vez de derrubar o arquivo inteiro.
async function maisEmbutirPagina(doc, pagina) {
  var temConteudo = true;
  try { temConteudo = !!(pagina && pagina.node && pagina.node.Contents && pagina.node.Contents()); } catch (e) { temConteudo = false; }
  if (!temConteudo) return null;
  var c = pdfCaixa(pagina);
  return (await doc.embedPages([pagina], [{ left: c.x0, bottom: c.y0, right: c.x0 + c.w, top: c.y0 + c.h }]))[0];
}
function maisTamanhoVisivel(pagina) { var c = pdfCaixa(pagina); return { width: c.vw, height: c.vh }; }
// Desenha a página embutida no retângulo (x, y, largura visível × escala), respeitando o giro gravado nela (o embed não leva o /Rotate).
function maisDesenharPagina(L, destino, emb, pagina, x, y, esc) {
  var c = pdfCaixa(pagina), W = c.vw * esc, H = c.vh * esc, o = { x: x, y: y, width: c.w * esc, height: c.h * esc };
  if (c.rot) { o.rotate = L.degrees(-c.rot); if (c.rot === 90) o.y = y + H; else if (c.rot === 180) { o.x = x + W; o.y = y + H; } else o.x = x + W; }
  destino.drawPage(emb, o);
}
export async function ajustarParaA4(deps, bytes, nome) {
  var L = deps.PDFLib, origem = await maisAbrirLib(deps, bytes), novo = await L.PDFDocument.create(), W = 595.28, H = 841.89, n = origem.getPageCount();
  for (var i = 0; i < n; i++) {
    var emb = await maisEmbutirPagina(novo, origem.getPage(i)), t = maisTamanhoVisivel(origem.getPage(i)), paisagem = t.width > t.height;
    var pw = paisagem ? H : W, ph = paisagem ? W : H, esc = Math.min(pw / t.width, ph / t.height);
    var pg = novo.addPage([pw, ph]);
    if (emb) maisDesenharPagina(L, pg, emb, origem.getPage(i), (pw - t.width * esc) / 2, (ph - t.height * esc) / 2, esc);
  }
  return { ok: true, texto: 'Ajustei ' + n + ' página(s) para A4 (sem esticar, centralizadas).', arquivos: [{ nome: maisNomeBase(nome) + '-a4.pdf', bytes: new Uint8Array(await novo.save()), tipo: 'application/pdf' }] };
}

export async function paginasPorFolha(deps, bytes, quantas, nome) {
  var q = Number(quantas); if ([2, 4, 6, 9].indexOf(q) === -1) return { ok: false, texto: 'Posso colocar 2, 4, 6 ou 9 páginas por folha.' };
  var L = deps.PDFLib, origem = await maisAbrirLib(deps, bytes), novo = await L.PDFDocument.create(), W = 841.89, H = 595.28;
  var grade = { 2: [2, 1], 4: [2, 2], 6: [3, 2], 9: [3, 3] }[q], cols = grade[0], lin = grade[1], n = origem.getPageCount();
  if (q === 4 || q === 9) { W = 595.28; H = 841.89; }
  var cw = (W - 20) / cols, ch = (H - 20) / lin, pg = null;
  for (var i = 0; i < n; i++) {
    if (i % q === 0) pg = novo.addPage([W, H]);
    var k = i % q, c = k % cols, r = Math.floor(k / cols), emb = await maisEmbutirPagina(novo, origem.getPage(i)), t = maisTamanhoVisivel(origem.getPage(i));
    var esc = Math.min((cw - 8) / t.width, (ch - 8) / t.height);
    if (emb) maisDesenharPagina(L, pg, emb, origem.getPage(i), 10 + c * cw + (cw - t.width * esc) / 2, H - 10 - (r + 1) * ch + (ch - t.height * esc) / 2, esc);
  }
  return { ok: true, texto: 'Montei ' + q + ' páginas por folha: ' + n + ' página(s) viraram ' + novo.getPageCount() + ' folha(s).', arquivos: [{ nome: maisNomeBase(nome) + '-' + q + 'por-folha.pdf', bytes: new Uint8Array(await novo.save()), tipo: 'application/pdf' }] };
}

// ------------------------------------------------------------------ texto → PDF
function maisQuebrar(texto, fonte, tam, larg) {
  var out = [];
  String(texto).replace(/\r/g, '').split('\n').forEach(function (par) {
    if (!par.trim()) { out.push(''); return; }
    var atual = '';
    par.split(/\s+/).forEach(function (pal) {
      var teste = atual ? atual + ' ' + pal : pal;
      if (fonte.widthOfTextAtSize(teste, tam) <= larg) atual = teste;
      else { if (atual) out.push(atual); atual = pal; }
    });
    out.push(atual);
  });
  return out;
}
export async function textoParaPdf(deps, texto, titulo) {
  var t = String(texto || '').trim();
  if (!t) return { ok: false, texto: 'Não há texto para virar PDF.' };
  var L = deps.PDFLib, doc = await L.PDFDocument.create(), f = await doc.embedFont(L.StandardFonts.Helvetica), tam = 11, M = 56, W = 595.28, H = 841.89;
  var pg = doc.addPage([W, H]), y = H - M;
  // A Helvetica do PDF (WinAnsi) tamb\u00e9m tem aspas curvas, travess\u00f5es, retic\u00eancias, marcador e euro: texto colado do Word n\u00e3o deve virar "?".
  maisQuebrar(t.replace(/\r\n?/g, '\n').replace(/[^\x09\x0a\x20-\x7e\u00a0-\u00ff\u2018\u2019\u201c\u201d\u2013\u2014\u2026\u2022\u20ac\u2122]/g, '?'), f, tam, W - M * 2).forEach(function (l) {
    if (y < M) { pg = doc.addPage([W, H]); y = H - M; }
    if (l) pg.drawText(l, { x: M, y: y, size: tam, font: f });
    y -= tam * 1.45;
  });
  return { ok: true, texto: 'Criei um PDF com o texto (' + doc.getPageCount() + ' página(s)). Símbolos fora do alfabeto latino viram "?".',
    arquivos: [{ nome: maisNomeBase(titulo || 'texto') + '.pdf', bytes: new Uint8Array(await doc.save()), tipo: 'application/pdf' }] };
}

// ------------------------------------------------------------------ comparar
export async function compararPdfs(deps, bytesA, bytesB) {
  deps = Object.assign({}, deps, { ocr: null });   // o renderizador do app é do primeiro arquivo; comparar só o texto que já existe
  var a = await lerPaginasComTexto(deps, bytesA), b = await lerPaginasComTexto(deps, bytesB), dif = [], n = Math.max(a.length, b.length);
  function norm(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
  for (var i = 0; i < n; i++) {
    var ta = a[i] ? norm(a[i].texto) : null, tb = b[i] ? norm(b[i].texto) : null;
    if (ta === null) dif.push('Página ' + (i + 1) + ': só existe no segundo arquivo.');
    else if (tb === null) dif.push('Página ' + (i + 1) + ': só existe no primeiro arquivo.');
    else if (ta !== tb) {
      var pa = ta.split(' '), pb = tb.split(' '), k = 0;
      while (k < pa.length && k < pb.length && pa[k] === pb[k]) k++;
      dif.push('Página ' + (i + 1) + ': o texto muda a partir da palavra ' + (k + 1) + ' ("' + (pa[k] || '(fim)') + '" × "' + (pb[k] || '(fim)') + '").');
    }
  }
  if (!dif.length) return { ok: true, texto: 'Os dois PDFs têm o mesmo texto em todas as ' + a.length + ' página(s). Imagens e layout não foram comparados.', iguais: true };
  return { ok: true, texto: 'Diferenças no texto (' + dif.length + ' página(s)):\n' + dif.slice(0, 30).join('\n') + (dif.length > 30 ? '\n…' : '') + '\nImagens e layout não foram comparados.', iguais: false, diferencas: dif };
}

// ------------------------------------------------------------------ links
export async function extrairLinks(deps, bytes) {
  var js = await maisAbrirJs(deps, bytes), lista = [];
  for (var i = 1; i <= js.numPages; i++) {
    var an = await (await js.getPage(i)).getAnnotations();
    an.forEach(function (a) { if (a.subtype === 'Link' && a.url) lista.push({ pagina: i, url: a.url }); });
  }
  if (!lista.length) return { ok: true, texto: 'Este PDF não tem links clicáveis.', links: [] };
  return { ok: true, texto: lista.length + ' link(s):\n' + lista.map(function (l) { return 'pág. ' + l.pagina + ': ' + l.url; }).join('\n'), links: lista };
}

// ------------------------------------------------------------------ tabela → CSV
function maisCsvCelula(s) { s = String(s).replace(/\s+/g, ' ').trim(); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
export async function tabelaParaCsv(deps, bytes, nome) {
  var ps = await lerPaginasComTexto(deps, bytes), linhas = [];
  ps.forEach(function (p) {
    var ord = p.itens.slice().sort(function (u, v) { return Math.abs(u.y - v.y) > 2.5 ? v.y - u.y : u.x - v.x; }), atual = null;
    ord.forEach(function (it) {
      if (!atual || Math.abs(atual.y - it.y) > 2.5) { atual = { y: it.y, cel: [] }; linhas.push(atual); }
      var ult = atual.cel[atual.cel.length - 1];
      if (ult && it.x - (ult.x + ult.w) < it.h * 0.6) { ult.s += (it.x - (ult.x + ult.w) > 0.5 ? ' ' : '') + it.str; ult.w = it.x + it.w - ult.x; }
      else atual.cel.push({ s: it.str, x: it.x, w: it.w });
    });
  });
  var tab = linhas.filter(function (l) { return l.cel.length >= 2; });
  if (tab.length < 2) return { ok: false, texto: 'Não encontrei uma tabela com colunas neste PDF (ou ele é escaneado).' };
  var csv = tab.map(function (l) { return l.cel.map(function (c) { return maisCsvCelula(c.s); }).join(';'); }).join('\n');
  return { ok: true, texto: 'Montei um CSV com ' + tab.length + ' linha(s) (separador ponto e vírgula, abre no Excel). Confira as colunas: a detecção é por posição do texto.',
    arquivos: [{ nome: maisNomeBase(nome) + '-tabela.csv', bytes: new TextEncoder().encode('\ufeff' + csv), tipo: 'text/csv' }], conteudo: csv };
}

// ------------------------------------------------------------------ comprimir
// Escada de qualidades (da melhor para a mais agressiva) usada quando há tamanho-alvo: testa uma a uma e para na primeira que cabe,
// ou seja, entrega a MELHOR qualidade que respeita o limite. O 1º degrau é o mesmo do modo "imagem" sem alvo (escala 1,3, qualidade 0,6).
export const MAIS_ESCADA_COMPRESSAO = [
  { escala: 1.6, qualidade: 0.75 }, { escala: 1.3, qualidade: 0.6 }, { escala: 1.1, qualidade: 0.5 },
  { escala: 1.0, qualidade: 0.4 }, { escala: 0.85, qualidade: 0.35 }, { escala: 0.7, qualidade: 0.3 }
];

function maisMB(n) { return (Math.round(n * 100) / 100).toString().replace('.', ','); }
function maisTam(b) { return b >= 1048576 ? (b / 1048576).toFixed(2).replace('.', ',') + ' MB' : (b / 1024).toFixed(0) + ' KB'; }

async function maisPdfPorImagens(deps, doc, degrau) {
  var novo = await deps.PDFLib.PDFDocument.create(), n = doc.getPageCount();
  for (var i = 0; i < n; i++) {
    var t = maisTamanhoVisivel(doc.getPage(i));
    var img = await deps.renderizar(i, { escala: degrau.escala, formato: 'jpeg', qualidade: degrau.qualidade, tarjas: [] });
    var emb = await maisEmbutirImagem(novo, img), pg = novo.addPage([t.width, t.height]);
    pg.drawImage(emb, { x: 0, y: 0, width: t.width, height: t.height });
  }
  return new Uint8Array(await novo.save({ useObjectStreams: true }));
}

// opcoes: { imagem: bool, alvoMB: número (opcional), escala, qualidade }
// Com alvoMB: 1) limpeza estrutural (mantém o texto); se já cabe, para aí. 2) só se imagem=true, testa a escada de qualidades em sequência
// até caber. Sem imagem=true o texto nunca é sacrificado em silêncio: se não coube, o resultado diz isso e como prosseguir.
export async function comprimirPdf(deps, bytes, opcoes, nome) {
  var o = opcoes || {}, orig = maisBytes(bytes).length, doc = await maisAbrirLib(deps, bytes), melhor;
  var alvo = Number(o.alvoMB) > 0 ? Math.round(Number(o.alvoMB) * 1048576) : 0;
  var avisa = function (t, feito, total) { if (typeof deps.progresso === 'function') { try { deps.progresso(t, feito, total); } catch (e) { /* ignora */ } } };
  if (alvo && orig <= alvo) return { ok: true, texto: 'O arquivo já tem ' + maisTam(orig) + ', dentro do limite de ' + maisMB(o.alvoMB) + ' MB. Não precisei mexer nele.', arquivos: [], coube: true };
  doc.setTitle(''); doc.setAuthor(''); doc.setSubject(''); doc.setKeywords([]); doc.setCreator('Paulus'); doc.setProducer('Paulus');
  melhor = new Uint8Array(await doc.save({ useObjectStreams: true }));
  var modo = 'estrutural', testadas = 0;
  var precisaImagem = o.imagem && (!alvo || melhor.length > alvo);
  if (precisaImagem) {
    if (typeof deps.renderizar !== 'function') return { ok: false, texto: 'Comprimir por imagem só funciona no navegador do app.' };
    var passos = alvo ? MAIS_ESCADA_COMPRESSAO : [{ escala: o.escala || 1.3, qualidade: o.qualidade || 0.6 }];
    for (var k = 0; k < passos.length; k++) {
      if (alvo) avisa('Testando qualidade ' + (k + 1) + ' de ' + passos.length + ' (meta: até ' + maisMB(o.alvoMB) + ' MB)…', k, passos.length);
      var viaImg = await maisPdfPorImagens(deps, doc, passos[k]);
      testadas++;
      if (viaImg.length < melhor.length) { melhor = viaImg; modo = 'imagem'; }
      if (alvo && viaImg.length <= alvo) break;
    }
  }
  var coube = !alvo || melhor.length <= alvo;
  if (melhor.length >= orig) return { ok: true, texto: 'Não consegui reduzir este arquivo (já está compacto)' + (o.imagem ? '.' : '. Diga "comprimir forte" para converter as páginas em imagem (perde o texto selecionável).'), arquivos: [], coube: false };
  var pct = Math.round((1 - melhor.length / orig) * 100);
  var txt = 'De ' + maisTam(orig) + ' para ' + maisTam(melhor.length) + ' (−' + pct + '%).';
  if (alvo) {
    if (coube) txt += ' Coube na meta de ' + maisMB(o.alvoMB) + ' MB' + (modo === 'imagem' ? ' com a melhor qualidade que testei (' + testadas + ' tentativa' + (testadas > 1 ? 's' : '') + ').' : ' só limpando e reorganizando o arquivo, sem perder nada.');
    else if (o.imagem) txt += ' Não chegou à meta de ' + maisMB(o.alvoMB) + ' MB nem na qualidade mais baixa (' + testadas + ' tentativas). Esta é a menor versão possível; para ficar abaixo disso, divida o PDF em partes ("dividir em partes de até ' + maisMB(o.alvoMB) + ' MB").';
    else txt += ' Mantendo o texto copiável não chegou à meta de ' + maisMB(o.alvoMB) + ' MB. Para tentar, escolha o nível "páginas viram imagem" com a mesma meta (perde o texto selecionável), ou divida em partes.';
  }
  txt += modo === 'imagem' ? ' As páginas viraram imagem: o texto não é mais selecionável.' : (alvo ? '' : ' Limpei dados ocultos e reorganizei o arquivo; texto e imagens ficaram como eram.');
  return { ok: true, texto: txt, arquivos: [{ nome: maisNomeBase(nome) + '-menor.pdf', bytes: melhor, tipo: 'application/pdf' }], modo: modo, coube: coube, tentativas: testadas };
}

// ------------------------------------------------------------------ PDF → imagens
export async function pdfParaImagens(deps, bytes, opcoes, nome) {
  var o = opcoes || {};
  if (typeof deps.renderizar !== 'function') return { ok: false, texto: 'Converter em imagem só funciona no navegador do app.' };
  var doc = await maisAbrirLib(deps, bytes), n = doc.getPageCount(), idx = o.indices && o.indices.length ? o.indices : null, arq = [], fmt = o.formato === 'png' ? 'png' : 'jpeg';
  if (!idx) { idx = []; for (var i = 0; i < n; i++) idx.push(i); }
  if (idx.length > 60) return { ok: false, texto: 'Máximo de 60 páginas por vez. Diga quais páginas converter.' };
  for (var k = 0; k < idx.length; k++) {
    var b = await deps.renderizar(idx[k], { escala: o.escala || 2, formato: fmt, qualidade: 0.9, tarjas: [] });
    arq.push({ nome: maisNomeBase(nome) + '-pag' + (idx[k] + 1) + (fmt === 'png' ? '.png' : '.jpg'), bytes: maisBytes(b), tipo: fmt === 'png' ? 'image/png' : 'image/jpeg' });
  }
  return { ok: true, texto: 'Converti ' + arq.length + ' página(s) em ' + (fmt === 'png' ? 'PNG' : 'JPG') + '.', arquivos: arq };
}

// ------------------------------------------------------------------ ferramentas novas (v2): páginas por termo, frente+verso, anotações, marcadores,
// imagens do PDF, contagem de palavras, inserir página em branco, dividir nas páginas em branco.
function maisPdfSaida(nome, sufixo, bytes) { return { nome: maisNomeBase(nome) + sufixo + '.pdf', bytes: bytes, tipo: 'application/pdf' }; }
function maisListaPag(idx) {
  var n = idx.map(function (i) { return i + 1; }), partes = [], i = 0;
  while (i < n.length) { var j = i; while (j + 1 < n.length && n[j + 1] === n[j] + 1) j++; partes.push(j > i ? n[i] + ' a ' + n[j] : String(n[i])); i = j + 1; }
  return partes.join(', ');
}
async function maisCopiarPaginas(deps, origem, indices) {
  var novo = await deps.PDFLib.PDFDocument.create();
  (await novo.copyPages(origem, indices)).forEach(function (p) { novo.addPage(p); });
  return new Uint8Array(await novo.save());
}

// Extrair ou remover as páginas que contêm uma palavra (ou qualquer uma de várias).
export async function paginasPorTermo(deps, bytes, termos, modo, nome) {
  var alvos = (termos || []).map(function (t) { return maisSemAcento(t).trim(); }).filter(Boolean);
  if (!alvos.length) return { ok: false, texto: 'Diga a palavra entre aspas, por exemplo: extrair as páginas que contêm "prazo".' };
  var ps = await lerPaginasComTexto(deps, bytes);
  if (!ps.some(function (p) { return p.texto; })) return { ok: false, texto: maisSemTexto(deps, 'Sem texto não consigo achar páginas pela palavra.') };
  var achadas = [];
  ps.forEach(function (p, i) { var s = maisSemAcento(p.texto); if (alvos.some(function (a) { return s.indexOf(a) !== -1; })) achadas.push(i); });
  var rot = '"' + termos.join('" ou "') + '"';
  if (!achadas.length) return { ok: true, texto: 'Nenhuma página contém ' + rot + '. Não mudei nada.', arquivos: [] };
  var doc = await maisAbrirLib(deps, bytes), total = doc.getPageCount(), manter;
  if (modo === 'remover') {
    manter = []; for (var i = 0; i < total; i++) if (achadas.indexOf(i) === -1) manter.push(i);
    if (!manter.length) return { ok: false, texto: 'Todas as páginas contêm ' + rot + '; não removi nada para não esvaziar o arquivo.' };
  } else manter = achadas;
  var saida = await maisCopiarPaginas(deps, doc, manter);
  return { ok: true, texto: (modo === 'remover' ? 'Removi ' + achadas.length + ' página(s) que continham ' + rot + ' (' + maisListaPag(achadas) + '). Sobraram ' + manter.length + '.'
    : 'Extraí ' + achadas.length + ' página(s) que contêm ' + rot + ' (' + maisListaPag(achadas) + ').') + ' A busca ignora maiúsculas e acentos.',
    arquivos: [maisPdfSaida(nome, modo === 'remover' ? '-sem-termo' : '-com-termo', saida)] };
}

// Frente e verso digitalizados em dois arquivos (scanner simples): intercala F1, V1, F2, V2... Se o verso saiu de trás para frente, inverte antes.
export async function intercalarFrenteVerso(deps, bytesFrente, bytesVerso, opcoes, nome) {
  var a = await maisAbrirLib(deps, bytesFrente), b = await maisAbrirLib(deps, bytesVerso), na = a.getPageCount(), nb = b.getPageCount();
  if (na !== nb) return { ok: false, texto: 'A frente tem ' + na + ' página(s) e o verso tem ' + nb + '. Para intercalar, os dois precisam ter o mesmo número de páginas (se alguma face ficou em branco, digitalize-a também).' };
  var inv = !!(opcoes && opcoes.versoInvertido), novo = await deps.PDFLib.PDFDocument.create(), pa = await novo.copyPages(a, a.getPageIndices()), pb = await novo.copyPages(b, b.getPageIndices());
  if (inv) pb.reverse();
  for (var i = 0; i < na; i++) { novo.addPage(pa[i]); novo.addPage(pb[i]); }
  return { ok: true, texto: 'Intercalei frente e verso: ' + na + ' + ' + nb + ' viraram ' + (na + nb) + ' páginas' + (inv ? ' (verso lido de trás para frente)' : '') + '. Confira a ordem das primeiras folhas; se o verso estiver trocado, peça de novo dizendo "verso invertido".',
    arquivos: [maisPdfSaida(nome, '-frente-e-verso', new Uint8Array(await novo.save()))] };
}

// Remove comentários, destaques, rabiscos e carimbos. Mantém links e campos de formulário.
var MAIS_ANOT_MANTER = { Link: 1, Widget: 1 };
export async function removerAnotacoes(deps, bytes, nome) {
  var L = deps.PDFLib, doc = await maisAbrirLib(deps, bytes), ctx = doc.context, tirou = 0, mantidas = 0, tipos = {};
  doc.getPages().forEach(function (pg) {
    var arr = pg.node.Annots();
    if (!arr) return;
    for (var i = arr.size() - 1; i >= 0; i--) {
      var d = ctx.lookup(arr.get(i)), st = d && d.get ? d.get(L.PDFName.of('Subtype')) : null, nm = st && st.decodeText ? st.decodeText() : '';
      if (MAIS_ANOT_MANTER[nm]) { mantidas++; continue; }
      arr.remove(i); tirou++; tipos[nm || 'outra'] = (tipos[nm || 'outra'] || 0) + 1;
    }
  });
  if (!tirou) return { ok: true, texto: 'Não achei comentários, destaques ou rabiscos neste PDF.' + (mantidas ? ' (Links e campos de formulário não contam.)' : ''), arquivos: [] };
  var rot = { Text: 'comentário', Highlight: 'destaque', Underline: 'sublinhado', StrikeOut: 'tachado', Squiggly: 'ondulado', FreeText: 'texto livre', Ink: 'rabisco', Stamp: 'carimbo', Square: 'retângulo', Circle: 'círculo', Line: 'linha', Popup: 'balão', FileAttachment: 'anexo' };
  var lista = Object.keys(tipos).map(function (k) { return tipos[k] + ' ' + (rot[k] || k.toLowerCase()); }).join(', ');
  return { ok: true, texto: 'Removi ' + tirou + ' anotação(ões): ' + lista + '. Links e campos de formulário foram mantidos.', arquivos: [maisPdfSaida(nome, '-sem-anotacoes', new Uint8Array(await doc.save()))] };
}

// ------------------------------------------------------------------ Reparar PDF
// Degraus, do que mantém mais para o que mantém menos:
//   1) reconstruir: o pdf-lib lê o arquivo objeto por objeto (sem confiar na tabela de endereços, que é o que costuma quebrar) e copia cada página
//      para um arquivo novo e limpo. Mantém texto, imagens, links e comentários das páginas. Se a árvore de páginas estiver quebrada, acha as páginas soltas.
//   2) só quando o degrau 1 não dá certo e o leitor (pdf.js) ainda abre o arquivo: cada página vira imagem, com o texto invisível por cima.
// Nunca mexe no original e não tenta abrir arquivo com senha.
var MAIS_REPARO_MAX_IMAGEM = 120;

function maisAchaCabecalho(b) {
  var n = Math.min(b.length - 5, 1024);
  for (var i = 0; i <= n; i++) if (b[i] === 0x25 && b[i + 1] === 0x50 && b[i + 2] === 0x44 && b[i + 3] === 0x46 && b[i + 4] === 0x2d) return i;
  return -1;
}
function maisErroSenhaReparo() { return maisErro('Este PDF tem senha. Use "Remover senha" (você precisa saber a senha) e repare a cópia depois.'); }
function maisEhErroDeSenha(e) { return !!e && (e.name === 'EncryptedPDFError' || /encrypted/i.test(String(e.message || ''))); }
function maisSoCodificavel(fonte, t) {
  var o = '', s = String(t == null ? '' : t);
  for (var i = 0; i < s.length; i++) { var c = s.charAt(i); try { fonte.encodeText(c); o += c; } catch (e) { o += ' '; } }
  return o.replace(/\s+/g, ' ').trim();
}

// Quando a árvore de páginas está quebrada: junta todo objeto "Page" solto numa árvore nova e devolve os bytes dessa versão.
async function maisVarrerPaginas(L, src) {
  var ctx = src.context, refs = [];
  ctx.enumerateIndirectObjects().forEach(function (par) {
    var ref = par[0], o = par[1];
    if (!(o instanceof L.PDFDict)) return;
    var t = o.get(L.PDFName.of('Type'));
    if (t && t.toString() === '/Page') refs.push(ref);
  });
  if (!refs.length) return null;
  refs.sort(function (a, b) { return a.objectNumber - b.objectNumber; });
  var kids = ctx.obj(refs), arvore = ctx.obj({ Type: 'Pages', Kids: kids, Count: refs.length }), arvoreRef = ctx.register(arvore);
  refs.forEach(function (r) { ctx.lookup(r).set(L.PDFName.of('Parent'), arvoreRef); });
  var raiz = ctx.register(ctx.obj({ Type: 'Catalog', Pages: arvoreRef }));
  ctx.trailerInfo.Root = raiz;
  return await L.PDFWriter.forContext(ctx, 50).serializeToBuffer();
}

// Degrau 1. Devolve { bytes, total, copiadas, falhas:[n°], varredura }. Lança se o pdf-lib não abre de jeito nenhum.
async function maisReconstruir(deps, b) {
  var L = deps.PDFLib, opc = { throwOnInvalidObject: false, updateMetadata: false }, src, total = 0, varredura = false;
  try { src = await L.PDFDocument.load(maisCopia(b), opc); } catch (e) { if (maisEhErroDeSenha(e)) throw maisErroSenhaReparo(); throw e; }
  try { total = src.getPageCount(); } catch (e) { total = 0; }
  if (!(total > 0)) {
    var varrido = await maisVarrerPaginas(L, src);
    if (!varrido) throw new Error('sem-paginas');
    src = await L.PDFDocument.load(varrido, opc);
    total = src.getPageCount();
    varredura = true;
  }
  var novo = await L.PDFDocument.create(), copiadas = 0, falhas = [];
  for (var i = 0; i < total; i++) {
    try { var cp = await novo.copyPages(src, [i]); novo.addPage(cp[0]); copiadas++; } catch (e) { falhas.push(i + 1); }
  }
  if (!copiadas) throw new Error('nenhuma-pagina');
  novo.setCreator('Paulus'); novo.setProducer('Paulus');
  return { bytes: new Uint8Array(await novo.save({ useObjectStreams: false })), total: total, copiadas: copiadas, falhas: falhas, varredura: varredura };
}

// Degrau 2: cada página que o leitor consegue desenhar vira imagem, com o texto que existir por cima, invisível.
async function maisReconstruirPorImagem(deps, b) {
  var L = deps.PDFLib, paginas = await lerPaginasComTexto(deps, b, { ocr: false }), n = paginas.length;
  if (!n) throw new Error('sem-paginas');
  if (n > MAIS_REPARO_MAX_IMAGEM) throw maisErro('Este PDF danificado tem ' + n + ' páginas; o limite do reparo por imagem é ' + MAIS_REPARO_MAX_IMAGEM + '. Divida o arquivo de origem, se puder, e tente de novo.');
  var novo = await L.PDFDocument.create(), fonte = await novo.embedFont(L.StandardFonts.Helvetica), ok = 0, falhas = [];
  for (var i = 0; i < n; i++) {
    var p = paginas[i];
    try {
      var img = await deps.renderizar(i, { escala: 2, formato: 'jpeg', qualidade: 0.85, tarjas: [] });
      var emb = await maisEmbutirImagem(novo, img), pg = novo.addPage([p.largura, p.altura]);
      pg.drawImage(emb, { x: 0, y: 0, width: p.largura, height: p.altura });
      (p.itens || []).forEach(function (it) {
        var t = maisSoCodificavel(fonte, it.str);
        if (!t) return;
        try { pg.drawText(t, { x: it.x - (p.origemX || 0), y: it.y - (p.origemY || 0), size: Math.min(Math.max(it.h || 10, 1), 200), font: fonte, opacity: 0 }); } catch (e) { /* segue */ }
      });
      ok++;
    } catch (e) { falhas.push(i + 1); }
  }
  if (!ok) throw new Error('nenhuma-pagina');
  novo.setCreator('Paulus'); novo.setProducer('Paulus');
  return { bytes: new Uint8Array(await novo.save()), total: n, copiadas: ok, falhas: falhas, varredura: false, porImagem: true };
}

async function maisConfereSaida(deps, bytes) {
  if (!deps.pdfjs) return true;
  try { var d = await deps.pdfjs.getDocument({ wasmUrl: String((deps.pdfjs.GlobalWorkerOptions || {}).workerSrc || '').replace(/[^\/]*$/, 'pdfjs-wasm/') || undefined, data: maisCopia(bytes), isEvalSupported: false }).promise; var n = d.numPages; try { d.destroy(); } catch (e) { /* segue */ } return n > 0; } catch (e) { return false; }
}

export async function repararPdf(deps, bytes, nome) {
  var b = maisBytes(bytes), orig = b.length;
  if (!deps || !deps.PDFLib) return { ok: false, texto: 'O editor de PDF não carregou neste aparelho. Tente de novo com internet.', arquivos: [] };
  if (!orig) return { ok: false, texto: 'Este arquivo está vazio (0 KB). Não há o que reparar; peça o arquivo de novo a quem enviou.', arquivos: [] };
  if (maisAchaCabecalho(b) < 0) return { ok: false, texto: 'Isto não parece um PDF: não achei o começo do arquivo (%PDF). Confira se não é outro tipo de arquivo com a extensão trocada ou se o download terminou.', arquivos: [] };
  var abriaAntes = false;
  if (deps.pdfjs) {
    try { var d0 = await deps.pdfjs.getDocument({ wasmUrl: String((deps.pdfjs.GlobalWorkerOptions || {}).workerSrc || '').replace(/[^\/]*$/, 'pdfjs-wasm/') || undefined, data: maisCopia(b), isEvalSupported: false }).promise; abriaAntes = d0.numPages > 0; try { d0.destroy(); } catch (e) { /* segue */ } }
    catch (e) { if (e && e.name === 'PasswordException') throw maisErroSenhaReparo(); }
  }
  var r = null;
  try { r = await maisReconstruir(deps, b); } catch (e) { if (e && e.pdf) throw e; r = null; }
  if (r && !(await maisConfereSaida(deps, r.bytes))) r = null;
  if (!r && deps.pdfjs && typeof deps.renderizar === 'function') {
    try { r = await maisReconstruirPorImagem(deps, b); } catch (e) { if (e && e.pdf) throw e; r = null; }
    if (r && !(await maisConfereSaida(deps, r.bytes))) r = null;
  }
  if (!r) return { ok: false, texto: 'Não consegui recuperar este PDF: a estrutura está danificada demais para ler. O original não foi alterado. Se puder, peça o arquivo de novo a quem enviou ou use o documento de origem (Word, Verbus).', arquivos: [] };
  var txt = r.porImagem
    ? 'Recuperei ' + r.copiadas + ' de ' + r.total + ' página(s). A estrutura estava danificada demais para copiar direto, então cada página virou imagem (com o texto invisível por cima, quando havia). Perdeu formulários e links.'
    : 'Reconstruí o arquivo com ' + r.copiadas + ' de ' + r.total + ' página(s), mantendo texto, imagens e links.';
  if (r.varredura) txt += ' O índice de páginas estava quebrado; achei as páginas soltas dentro do arquivo e conferi a ordem (pode estar diferente do original).';
  if (r.falhas.length) txt += ' Não deu para recuperar a(s) página(s) ' + maisListaPag(r.falhas.map(function (n) { return n - 1; })) + '.';
  else if (abriaAntes && !r.porImagem) txt += ' Este arquivo já abria no leitor; a cópia saiu limpa, mas confira se o problema que você via sumiu.';
  txt += ' O original não foi alterado. Abra a cópia e confira se o conteúdo está completo.';
  return { ok: true, texto: txt, arquivos: [maisPdfSaida(nome, '-reparado', r.bytes)], paginas: r.copiadas, perdidas: r.falhas };
}

// Lista os marcadores (sumário) do PDF, com a página de cada um.
export async function listarMarcadores(deps, bytes) {
  var js = await maisAbrirJs(deps, bytes), out = await js.getOutline();
  if (!out || !out.length) return { ok: true, texto: 'Este PDF não tem marcadores (sumário).' };
  var linhas = [], total = 0;
  async function pagina(it) {
    try {
      var dest = it.dest; if (typeof dest === 'string') dest = await js.getDestination(dest);
      if (Array.isArray(dest) && dest[0] !== null && typeof dest[0] === 'object') return (await js.getPageIndex(dest[0])) + 1;
      if (Array.isArray(dest) && typeof dest[0] === 'number') return dest[0] + 1;
    } catch (e) { /* sem página */ }
    return null;
  }
  async function andar(lista, nivel) {
    for (var i = 0; i < lista.length && total < 500; i++) {
      var it = lista[i], p = await pagina(it); total++;
      linhas.push(new Array(nivel + 1).join('  ') + '• ' + String(it.title || '').trim() + (p ? ' (pág. ' + p + ')' : ''));
      if (it.items && it.items.length) await andar(it.items, nivel + 1);
    }
  }
  await andar(out, 0);
  var txt = linhas.join('\n');
  return { ok: true, texto: 'Este PDF tem ' + total + ' marcador(es):\n' + txt, conteudo: txt, arquivos: [{ nome: 'marcadores.txt', bytes: new TextEncoder().encode(txt), tipo: 'text/plain' }] };
}

// Extrai as fotos/imagens que estão dentro do PDF. Só as em JPEG saem inteiras e sem perda; as demais são contadas e avisadas.
export async function extrairImagensDoPdf(deps, bytes, nome) {
  var L = deps.PDFLib, doc = await maisAbrirLib(deps, bytes), ctx = doc.context, objs = ctx.enumerateIndirectObjects(), mascaras = {}, imgs = [];
  function nomeDe(v) { return v && v.decodeText ? v.decodeText() : ''; }
  objs.forEach(function (par) {
    var o = par[1]; if (!(o instanceof L.PDFRawStream)) return;
    var d = o.dict; if (nomeDe(d.get(L.PDFName.of('Subtype'))) !== 'Image') return;
    var sm = d.get(L.PDFName.of('SMask')); if (sm && sm.tag) mascaras[sm.tag] = 1;
    imgs.push({ ref: par[0], o: o, d: d });
  });
  var saidas = [], outras = 0, n = 0;
  imgs.forEach(function (im) {
    if (im.ref && im.ref.tag && mascaras[im.ref.tag]) return;
    var f = im.d.get(L.PDFName.of('Filter')), fn = [];
    if (f && f.decodeText) fn = [nomeDe(f)]; else if (f && f.asArray) fn = f.asArray().map(nomeDe);
    var w = im.d.get(L.PDFName.of('Width')), h = im.d.get(L.PDFName.of('Height'));
    if (w && h && w.asNumber && h.asNumber && (w.asNumber() < 16 || h.asNumber() < 16)) return;
    if (fn.length === 1 && fn[0] === 'DCTDecode' && saidas.length < 200) { n++; saidas.push({ nome: maisNomeBase(nome) + '-imagem-' + (n < 10 ? '0' : '') + n + '.jpg', bytes: new Uint8Array(im.o.contents), tipo: 'image/jpeg' }); }
    else outras++;
  });
  if (!saidas.length) return { ok: true, texto: outras ? 'Achei ' + outras + ' imagem(ns), mas em formato que eu não extraio sem perda. Use "converter o PDF em JPG" para ter as páginas como imagem.' : 'Não achei imagens dentro deste PDF (só texto e desenhos).', arquivos: [] };
  return { ok: true, texto: 'Extraí ' + saidas.length + ' imagem(ns) em JPG, sem perda de qualidade.' + (outras ? ' Mais ' + outras + ' imagem(ns) estão em outro formato e não saíram; "converter o PDF em JPG" pega as páginas inteiras.' : ''), arquivos: saidas };
}

// Conta palavras, caracteres e páginas com texto; estima o tempo de leitura.
export async function contarPalavras(deps, bytes) {
  var ps = await lerPaginasComTexto(deps, bytes), pal = 0, car = 0, sem = 0;
  ps.forEach(function (p) {
    if (!p.texto) { sem++; return; }
    pal += p.texto.split(/\s+/).filter(Boolean).length; car += p.texto.replace(/\s+/g, '').length;
  });
  if (!pal) return { ok: false, texto: maisSemTexto(deps, 'Sem texto não consigo contar palavras.') };
  var min = Math.max(1, Math.round(pal / 200));
  return { ok: true, texto: 'Palavras: ' + pal + '\nCaracteres (sem espaços): ' + car + '\nPáginas: ' + ps.length + (sem ? ' (' + sem + ' sem texto selecionável, não contadas)' : '') + '\nMédia: ' + Math.round(pal / (ps.length - sem)) + ' palavras por página\nLeitura estimada: cerca de ' + min + ' min (200 palavras por minuto)', palavras: pal, caracteres: car, paginas: ps.length };
}

// Insere páginas em branco (do tamanho da página vizinha). onde: 'inicio' | 'fim' | 'antes' | 'depois' (com pagina, 1-based)
export async function inserirPaginasEmBranco(deps, bytes, opcoes, nome) {
  var o = opcoes || {}, doc = await maisAbrirLib(deps, bytes), total = doc.getPageCount(), q = Math.max(1, Math.min(50, Number(o.quantas) || 1)), pos;
  if (o.onde === 'inicio') pos = 0; else if (o.onde === 'antes') pos = Number(o.pagina) - 1; else if (o.onde === 'depois') pos = Number(o.pagina); else pos = total;
  if (!(pos >= 0 && pos <= total)) return { ok: false, texto: 'O arquivo tem ' + total + ' página(s); essa página não existe.' };
  var ref = doc.getPage(Math.min(Math.max(pos === total ? total - 1 : pos, 0), total - 1)).getSize();
  for (var i = 0; i < q; i++) doc.insertPage(pos + i, [ref.width, ref.height]);
  var onde = o.onde === 'inicio' ? 'no início' : o.onde === 'antes' ? 'antes da página ' + o.pagina : o.onde === 'depois' ? 'depois da página ' + o.pagina : 'no fim';
  return { ok: true, texto: 'Inseri ' + q + ' página(s) em branco ' + onde + '. O arquivo agora tem ' + (total + q) + ' página(s).', arquivos: [maisPdfSaida(nome, '-com-brancas', new Uint8Array(await doc.save()))] };
}

// Divide o PDF nas páginas em branco (folha separadora de uma pilha digitalizada). As folhas separadoras não entram nas partes.
export async function dividirNasBrancas(deps, bytes, nome) {
  var br = await acharPaginasEmBranco(deps, bytes), doc = await maisAbrirLib(deps, bytes), total = doc.getPageCount(), partes = [], atual = [];
  if (!br.length) return { ok: true, texto: 'Não achei páginas em branco para usar como separador.', arquivos: [] };
  for (var i = 0; i < total; i++) { if (br.indexOf(i) !== -1) { if (atual.length) partes.push(atual); atual = []; } else atual.push(i); }
  if (atual.length) partes.push(atual);
  if (partes.length < 2) return { ok: true, texto: 'As páginas em branco não separam o arquivo em mais de uma parte. Não dividi.', arquivos: [] };
  if (partes.length > 200) return { ok: false, texto: 'Daria mais de 200 partes; confira se o arquivo não tem muitas páginas em branco por engano.' };
  var saidas = [];
  for (var k = 0; k < partes.length; k++) saidas.push({ nome: maisNomeBase(nome) + '-parte-' + (k + 1 < 10 ? '0' : '') + (k + 1) + '.pdf', bytes: await maisCopiarPaginas(deps, doc, partes[k]), tipo: 'application/pdf' });
  return { ok: true, texto: 'Dividi em ' + partes.length + ' parte(s) usando ' + br.length + ' página(s) em branco como separador (' + maisListaPag(br) + '). Partes: ' + partes.map(function (p) { return p.length + ' pág.'; }).join(', ') + '.', arquivos: saidas };
}

// ------------------------------------------------------------------ ferramentas novas (v3): trechos, resumo por frases, levantamento de dados, dividir por MB, páginas duplicadas.
function maisFrases(texto) {
  var t = String(texto || '').replace(/\s+/g, ' ').trim(), m = t.match(/[^.!?;]+[.!?;]?/g) || [];
  return m.map(function (x) { return x.trim(); }).filter(function (x) { return x.length > 0; });
}

// Mostra as frases do PDF que falam de uma palavra, com a página. Útil para "o que o documento diz sobre X" sem ler tudo.
export async function trechosDoPdf(deps, bytes, termo) {
  var alvo = maisSemAcento(termo).trim();
  if (!alvo) return { ok: false, texto: 'Diga a palavra entre aspas, por exemplo: o que o PDF diz sobre "prazo".' };
  var ps = await lerPaginasComTexto(deps, bytes);
  if (!ps.some(function (p) { return p.texto; })) return { ok: false, texto: maisSemTexto(deps, 'Sem texto não consigo achar trechos.') };
  var achados = [], total = 0;
  ps.forEach(function (p) {
    maisFrases(p.texto).forEach(function (f) {
      if (maisSemAcento(f).indexOf(alvo) === -1) return;
      total++;
      if (achados.length < 40) achados.push('• (pág. ' + p.pagina + ') ' + (f.length > 400 ? f.slice(0, 400) + '…' : f));
    });
  });
  if (!total) return { ok: true, texto: 'Nenhuma frase do PDF fala de "' + termo + '".' };
  var txt = achados.join('\n');
  return { ok: true, texto: 'Achei ' + total + ' frase(s) sobre "' + termo + '"' + (total > achados.length ? ' (mostro as ' + achados.length + ' primeiras)' : '') + ':\n' + txt + '\nSão cópias literais do documento; confira o contexto na página indicada.', conteudo: txt };
}

// Resumo por SELEÇÃO de frases (sem IA): pontua as frases pelas palavras mais repetidas no documento e devolve as melhores, na ordem original.
var MAIS_VAZIAS = ' para como qual quais quem onde quando sobre pode posso devo deve isso esse essa esta este ser tem uma uns das dos com que por nos nas mais muito fazer preciso sao foi era entre ate apos sem seu sua seus suas meu minha nao sim ainda cada pela pelo pelas pelos sera serao estao esta estao foram tambem entao assim ja ou e a o as os de do da em um na no se ao aos conforme segundo ';
export async function resumirPdf(deps, bytes, quantas, nome) {
  var ps = await lerPaginasComTexto(deps, bytes), k = Math.max(3, Math.min(20, Number(quantas) || 6)), todas = [], freq = {};
  ps.forEach(function (p) {
    maisFrases(p.texto).forEach(function (f, i) {
      if (f.length < 40 || f.length > 380) return;
      todas.push({ f: f, pag: p.pagina, i: todas.length, primeira: i === 0 });
    });
  });
  if (todas.length < 3) return { ok: false, texto: 'Este PDF tem pouco texto' + (deps && deps.ocr ? ' (mesmo com OCR nas páginas escaneadas)' : ' selecionável (ou é escaneado, e o OCR não está disponível agora)') + ', então não consigo resumir.' };
  function palavras(f) { return maisSemAcento(f).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(function (w) { return w.length > 3 && MAIS_VAZIAS.indexOf(' ' + w + ' ') === -1; }); }
  todas.forEach(function (x) { x.w = palavras(x.f); x.w.forEach(function (w) { freq[w] = (freq[w] || 0) + 1; }); });
  todas.forEach(function (x) {
    var s = 0, vistos = {};
    x.w.forEach(function (w) { if (!vistos[w] && freq[w] > 1) { s += freq[w]; vistos[w] = 1; } });
    x.nota = (s / Math.sqrt(x.w.length || 1)) * (x.primeira ? 1.15 : 1) * (/\d/.test(x.f) ? 1.05 : 1);
  });
  var escolhidas = todas.slice().sort(function (a, b) { return b.nota - a.nota; }).slice(0, k).sort(function (a, b) { return a.i - b.i; });
  var txt = escolhidas.map(function (x) { return '• (pág. ' + x.pag + ') ' + x.f; }).join('\n');
  return { ok: true, texto: 'Resumo por seleção de frases (' + escolhidas.length + ' de ' + todas.length + '). Não é IA: são as frases mais representativas, copiadas do documento, na ordem em que aparecem. Não substitui a leitura.\n' + txt, conteudo: txt,
    arquivos: [{ nome: maisNomeBase(nome) + '-resumo.txt', bytes: new TextEncoder().encode(txt), tipo: 'text/plain' }] };
}

// Levanta datas, valores em reais, CPF, CNPJ, NIS, e-mails e telefones que aparecem no texto, com a página.
var MAIS_MESES = 'janeiro|fevereiro|marco|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro';
var MAIS_DADOS = [
  { chave: 'cpf', rotulo: 'CPF', re: /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, consome: true },
  { chave: 'cnpj', rotulo: 'CNPJ', re: /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g, consome: true },
  { chave: 'nis', rotulo: 'NIS/NIT', re: /\b\d{3}\.?\d{5}\.?\d{2}-?\d\b/g, consome: true },
  { chave: 'email', rotulo: 'E-mail', re: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, consome: true },
  { chave: 'valor', rotulo: 'Valor em reais', re: /R\$\s?\d{1,3}(?:\.\d{3})*(?:,\d{2})?|R\$\s?\d+(?:,\d{2})?/g, consome: true },
  { chave: 'data', rotulo: 'Data', re: new RegExp('\\b\\d{1,2}/\\d{1,2}/\\d{2,4}\\b|\\b\\d{1,2}\\s+de\\s+(?:' + MAIS_MESES + ')(?:\\s+de\\s+\\d{4})?', 'gi'), consome: true },
  { chave: 'telefone', rotulo: 'Telefone', re: /(?:\(\d{2}\)\s?)\d{4,5}-?\d{4}\b|\b9\d{4}-?\d{4}\b/g, consome: true }
];
export async function dadosDoPdf(deps, bytes, quais, nome) {
  var ps = await lerPaginasComTexto(deps, bytes), sel = (quais && quais.length) ? quais : MAIS_DADOS.map(function (d) { return d.chave; }), porTipo = {};
  if (!ps.some(function (p) { return p.texto; })) return { ok: false, texto: maisSemTexto(deps, 'Sem texto não consigo levantar dados.') };
  ps.forEach(function (p) {
    var t = p.texto;
    MAIS_DADOS.forEach(function (d) {
      var m, re = new RegExp(d.re.source, d.re.flags), achou = [];
      while ((m = re.exec(t))) { achou.push(m[0].trim()); if (m[0].length === 0) re.lastIndex++; }
      if (achou.length) t = t.replace(new RegExp(d.re.source, d.re.flags), ' ');   // o que já foi lido não vira outro tipo (CPF não vira telefone)
      if (sel.indexOf(d.chave) === -1) return;
      achou.forEach(function (v) {
        var lista = porTipo[d.chave] = porTipo[d.chave] || {};
        (lista[v] = lista[v] || []).indexOf(p.pagina) === -1 && lista[v].push(p.pagina);
      });
    });
  });
  var linhas = [], total = 0;
  MAIS_DADOS.forEach(function (d) {
    var l = porTipo[d.chave]; if (!l) return;
    var chaves = Object.keys(l); total += chaves.length;
    linhas.push(d.rotulo + ' (' + chaves.length + '):'); chaves.slice(0, 60).forEach(function (v) { linhas.push('  • ' + v + ' (pág. ' + l[v].join(', ') + ')'); });
    if (chaves.length > 60) linhas.push('  … e mais ' + (chaves.length - 60));
  });
  if (!total) return { ok: true, texto: 'Não achei esse tipo de dado no texto do PDF.' };
  var txt = linhas.join('\n');
  return { ok: true, texto: 'Levantamento no texto do PDF (sem repetir o mesmo valor):\n' + txt + '\nÉ leitura por padrão de escrita: confira no documento. Dado pessoal fica só neste aparelho.', conteudo: txt,
    arquivos: [{ nome: maisNomeBase(nome) + '-dados.txt', bytes: new TextEncoder().encode(txt), tipo: 'text/plain' }] };
}

// Divide em partes de até N MB (para sistemas que limitam o envio). Confere o tamanho de cada parte salva e reparte de novo se passar.
export async function dividirPorTamanho(deps, bytes, mb, nome) {
  var lim = Number(mb) * 1048576;
  if (!(lim >= 100 * 1024) || lim > 200 * 1048576) return { ok: false, texto: 'Diga um tamanho entre 0,1 MB e 200 MB, por exemplo: dividir em partes de até 5 MB.' };
  var doc = await maisAbrirLib(deps, bytes), total = doc.getPageCount(), tamanho = maisBytes(bytes).length;
  if (tamanho <= lim) return { ok: true, texto: 'O arquivo já tem ' + (tamanho / 1048576).toFixed(1) + ' MB, dentro do limite de ' + mb + ' MB. Não dividi.', arquivos: [] };
  var partes = [], aviso = 0;
  async function fazer(ini, fim) {   // páginas ini..fim-1
    var idx = []; for (var i = ini; i < fim; i++) idx.push(i);
    var b = await maisCopiarPaginas(deps, doc, idx);
    if (b.length <= lim || idx.length === 1) { if (b.length > lim) aviso++; partes.push({ bytes: b, n: idx.length }); return; }
    var meio = ini + Math.ceil(idx.length / 2);
    await fazer(ini, meio); await fazer(meio, fim);
  }
  var passo = Math.max(1, Math.floor(total * lim / tamanho * 0.9));
  for (var s = 0; s < total; s += passo) await fazer(s, Math.min(total, s + passo));
  if (partes.length > 200) return { ok: false, texto: 'Daria mais de 200 partes; escolha um tamanho maior.' };
  var saidas = partes.map(function (p, i) { return { nome: maisNomeBase(nome) + '-parte-' + (i + 1 < 10 ? '0' : '') + (i + 1) + '.pdf', bytes: p.bytes, tipo: 'application/pdf' }; });
  return { ok: true, texto: 'Dividi em ' + partes.length + ' parte(s) de até ' + mb + ' MB: ' + partes.map(function (p) { return p.n + ' pág. (' + (p.bytes.length / 1048576).toFixed(1) + ' MB)'; }).join(', ') + '.' +
    (aviso ? ' ' + aviso + ' página(s) sozinha(s) passam do limite; para essas, use "comprimir o PDF".' : '') + ' Partes menores que o original podem somar mais que ele (recursos repetidos).', arquivos: saidas };
}

// Remove páginas com o mesmo texto de outra anterior (cópia digitalizada duas vezes, impressão repetida). Fica a primeira de cada.
export async function removerPaginasDuplicadas(deps, bytes, nome) {
  var ps = await lerPaginasComTexto(deps, bytes), vistos = {}, dup = [];
  ps.forEach(function (p, i) {
    var k = maisSemAcento(p.texto).replace(/[^a-z0-9]/g, '');
    if (k.length < 30) return;   // página quase vazia não conta como cópia
    if (vistos[k] !== undefined) dup.push(i); else vistos[k] = i;
  });
  if (!dup.length) return { ok: true, texto: 'Não achei páginas com texto repetido. Páginas escaneadas (imagem) eu não comparo.', arquivos: [] };
  var doc = await maisAbrirLib(deps, bytes), manter = [];
  for (var i = 0; i < ps.length; i++) if (dup.indexOf(i) === -1) manter.push(i);
  return { ok: true, texto: 'Removi ' + dup.length + ' página(s) com texto igual ao de outra anterior (' + maisListaPag(dup) + '). Ficou a primeira de cada. Sobraram ' + manter.length + '.', arquivos: [maisPdfSaida(nome, '-sem-duplicadas', await maisCopiarPaginas(deps, doc, manter))] };
}

// ------------------------------------------------------------------ ferramentas novas (v4): conferir antes de enviar, campos de formulário → CSV, acessibilidade, anexos embutidos.
// Conferência final antes de enviar o PDF a outro órgão: junta o que importa num só relatório (✔ ok, ⚠ atenção).
export async function conferirAntesDeEnviar(deps, bytes) {
  deps = Object.assign({}, deps, { ocr: null });
  var L = deps.PDFLib, tam = maisBytes(bytes).length, lib = await maisAbrirLib(deps, bytes), ps = await lerPaginasComTexto(deps, bytes), ok = [], atencao = [];
  var n = ps.length, comTexto = ps.filter(function (p) { return p.texto; }).length;
  ok.push('Páginas: ' + n + ' · Tamanho: ' + (tam / 1048576 >= 1 ? (tam / 1048576).toFixed(1) + ' MB' : Math.round(tam / 1024) + ' KB'));
  if (tam > 10 * 1048576) atencao.push('Arquivo grande (' + (tam / 1048576).toFixed(1) + ' MB): muitos sistemas e e-mails recusam mais de 10 MB. Peça "dividir em partes de até 5 MB" ou "comprimir o PDF".');
  if (comTexto === 0) atencao.push('Nenhuma página tem texto selecionável (escaneado): não dá para buscar nem copiar o texto, e leitores de tela não leem. Peça "fazer OCR" para gerar uma cópia pesquisável.');
  else if (comTexto < n) atencao.push((n - comTexto) + ' página(s) sem texto selecionável (imagem ou em branco). Se são escaneadas, peça "fazer OCR".');
  else ok.push('Todas as páginas têm texto selecionável.');
  var br = [];
  try { br = await acharPaginasEmBranco(deps, bytes); } catch (e) { br = []; }
  if (br.length) atencao.push('Página(s) em branco: ' + maisListaPag(br) + '. Peça "remover páginas em branco".');
  var tamanhos = {}; lib.getPages().forEach(function (p) { var s = p.getSize(); tamanhos[Math.round(s.width) + 'x' + Math.round(s.height)] = 1; });
  if (Object.keys(tamanhos).length > 1) atencao.push('As páginas têm tamanhos diferentes (' + Object.keys(tamanhos).length + '). Peça "ajustar para A4".');
  var meta = {}; try { var js = await maisAbrirJs(deps, bytes), m = await js.getMetadata(); meta = (m && m.info) || {}; } catch (e) { meta = {}; }
  var ocultos = [meta.Author && 'autor "' + meta.Author + '"', meta.Creator && 'criado em "' + meta.Creator + '"', meta.Title && 'título "' + meta.Title + '"'].filter(Boolean);
  if (ocultos.length) atencao.push('Dados ocultos no arquivo: ' + ocultos.join(', ') + '. Peça "limpar os dados ocultos" se não devem ir junto.'); else ok.push('Sem autor, título ou programa gravados no arquivo.');
  var anot = 0;
  lib.getPages().forEach(function (pg) { var a = pg.node.Annots(); if (!a) return; for (var i = 0; i < a.size(); i++) { var d = lib.context.lookup(a.get(i)), st = d && d.get ? d.get(L.PDFName.of('Subtype')) : null, nm = st && st.decodeText ? st.decodeText() : ''; if (!MAIS_ANOT_MANTER[nm]) anot++; } });
  if (anot) atencao.push(anot + ' comentário(s)/destaque(s)/rabisco(s) dentro do arquivo. Peça "remover os comentários".'); else ok.push('Sem comentários, destaques ou rabiscos.');
  var vazios = [], cheios = 0;
  try { lib.getForm().getFields().forEach(function (f) { var v = ''; try { v = f.getText ? (f.getText() || '') : (f.isChecked ? (f.isChecked() ? 'x' : '') : (f.getSelected ? [].concat(f.getSelected() || []).join('') : 'x')); } catch (e) { v = 'x'; } if (v) cheios++; else vazios.push(f.getName()); }); } catch (e) { /* sem formulário */ }
  if (vazios.length) atencao.push(vazios.length + ' campo(s) de formulário vazio(s): ' + vazios.slice(0, 6).join(', ') + (vazios.length > 6 ? '…' : '') + '.'); else if (cheios) ok.push('Formulário: todos os ' + cheios + ' campos preenchidos.');
  if (comTexto) {
    var sens = {}, rot = { cpf: 'CPF', telefone: 'telefone', email: 'e-mail', nis: 'NIS/NIT' };
    try { var r = await localizarSensiveis(deps, bytes, { padroes: ['cpf', 'telefone', 'email', 'nis'] }); (r.achados || []).forEach(function (a) { sens[a.tipo] = (sens[a.tipo] || 0) + 1; }); } catch (e) { /* segue */ }
    var ls = Object.keys(sens).map(function (k) { return sens[k] + ' ' + k; });
    if (ls.length) atencao.push('Dados pessoais no texto: ' + ls.join(', ') + '. Confirme que o destino pode receber; para encobrir use "tarjar CPF e telefone".'); else ok.push('Não vi CPF, telefone, e-mail ou NIS no texto.');
  }
  var txt = ok.map(function (x) { return '✔ ' + x; }).concat(atencao.map(function (x) { return '⚠ ' + x; })).join('\n');
  return { ok: true, texto: (atencao.length ? 'Conferi o PDF: ' + atencao.length + ' ponto(s) de atenção.' : 'Conferi o PDF: nada a corrigir.') + '\n' + txt + '\nA conferência é automática e não substitui a leitura do documento.', conteudo: txt, atencao: atencao.length };
}

// Campos preenchidos de um ou mais formulários PDF (mesmo modelo) numa planilha CSV: uma linha por arquivo.
export async function camposParaCsv(deps, arquivos) {
  var linhas = [], cols = [], vistos = {};
  for (var i = 0; i < arquivos.length; i++) {
    var lib = await maisAbrirLib(deps, arquivos[i].bytes), reg = { Arquivo: maisNomeBase(arquivos[i].nome) + '.pdf' };
    var fs = []; try { fs = lib.getForm().getFields(); } catch (e) { fs = []; }
    fs.forEach(function (f) {
      var v = '';
      try {
        if (f.getText) v = f.getText() || '';
        else if (f.isChecked) v = f.isChecked() ? 'Sim' : 'Não';
        else if (f.getSelected) v = [].concat(f.getSelected() || []).join(', ');
      } catch (e) { v = ''; }
      var nm = f.getName(); reg[nm] = v;
      if (!vistos[nm]) { vistos[nm] = 1; cols.push(nm); }
    });
    linhas.push(reg);
  }
  if (!cols.length) return { ok: false, texto: 'Não achei campos de formulário preenchíveis neste(s) PDF(s). Se o formulário é só desenhado (sem campos), não há o que exportar.' };
  var cab = ['Arquivo'].concat(cols), csv = [cab.map(maisCsvCelula).join(';')].concat(linhas.map(function (r) { return cab.map(function (c) { return maisCsvCelula(r[c] == null ? '' : r[c]); }).join(';'); })).join('\n');
  return { ok: true, texto: 'Montei uma planilha CSV com ' + linhas.length + ' formulário(s) e ' + cols.length + ' campo(s) (separador ponto e vírgula; abre no Excel).', conteudo: csv,
    arquivos: [{ nome: 'campos-formularios.csv', bytes: new TextEncoder().encode('﻿' + csv), tipo: 'text/csv' }] };
}

// Verificação simples de acessibilidade (o que dá para conferir sem ver a página): texto, título, idioma, estrutura marcada, marcadores.
export async function verificarAcessibilidade(deps, bytes) {
  deps = Object.assign({}, deps, { ocr: null });
  var L = deps.PDFLib, lib = await maisAbrirLib(deps, bytes), ps = await lerPaginasComTexto(deps, bytes), cat = lib.catalog, ok = [], falta = [];
  var com = ps.filter(function (p) { return p.texto; }).length;
  if (!com) falta.push('Sem texto selecionável (escaneado): leitor de tela não lê nada. Peça "fazer OCR" para gerar uma cópia com texto, ou gere o PDF de novo a partir do original (Word, Verbus).');
  else if (com < ps.length) falta.push((ps.length - com) + ' página(s) sem texto selecionável: o leitor de tela pula essas páginas ("fazer OCR" resolve nas escaneadas).'); else ok.push('Todas as páginas têm texto selecionável.');
  var titulo = ''; try { titulo = lib.getTitle() || ''; } catch (e) { titulo = ''; }
  if (titulo) ok.push('Título do documento: "' + titulo + '".'); else falta.push('Sem título gravado no arquivo (o leitor de tela lê o nome do arquivo). Peça: definir o título "..." .');
  var lang = cat.get(L.PDFName.of('Lang'));
  if (lang) ok.push('Idioma declarado.'); else falta.push('Idioma não declarado (leitores de tela podem ler em português com sotaque errado). Gerar o PDF pelo Word com "idioma: português" resolve; eu não edito esse campo.');
  var marc = cat.get(L.PDFName.of('StructTreeRoot')) || cat.get(L.PDFName.of('MarkInfo'));
  if (marc) ok.push('Tem estrutura marcada (títulos, listas, tabelas).'); else falta.push('Sem estrutura marcada (títulos e listas): leitores de tela leem tudo como texto corrido. No Word, "Salvar como PDF" com "marcas de acessibilidade" ligadas.');
  if (ps.length > 10) { var js = await maisAbrirJs(deps, bytes), out = await js.getOutline(); if (out && out.length) ok.push('Tem marcadores para navegar.'); else falta.push('Mais de 10 páginas e sem marcadores (sumário clicável).'); }
  var txt = ok.map(function (x) { return '✔ ' + x; }).concat(falta.map(function (x) { return '⚠ ' + x; })).join('\n');
  return { ok: true, texto: (falta.length ? 'Acessibilidade: ' + falta.length + ' ponto(s) a melhorar.' : 'Acessibilidade: os itens que consigo conferir estão ok.') + '\n' + txt + '\nNão consigo conferir texto alternativo de imagens nem contraste; isso é revisão humana.', conteudo: txt, falta: falta.length };
}

// Salva os arquivos anexados DENTRO do PDF (Word, planilha, foto que alguém anexou ao PDF).
export async function extrairAnexos(deps, bytes, nome) {
  var L = deps.PDFLib, lib = await maisAbrirLib(deps, bytes), ctx = lib.context, saidas = [], vistos = {};
  function dic(o) { return ctx.lookup(o); }
  function pegar(spec) {
    var d = dic(spec); if (!d || !d.get) return;
    var ef = dic(d.get(L.PDFName.of('EF'))), f = ef && ef.get ? dic(ef.get(L.PDFName.of('UF')) || ef.get(L.PDFName.of('F'))) : null;
    if (!f || !(f instanceof L.PDFRawStream)) return;
    var nm = d.get(L.PDFName.of('UF')) || d.get(L.PDFName.of('F')), nome1 = nm && nm.decodeText ? nm.decodeText() : 'anexo-' + (saidas.length + 1);
    nome1 = String(nome1).replace(/[\\/:*?"<>|]+/g, '_').slice(0, 120) || 'anexo';
    var dados; try { dados = L.decodePDFRawStream(f).decode(); } catch (e) { return; }
    if (vistos[nome1 + dados.length]) return; vistos[nome1 + dados.length] = 1;
    saidas.push({ nome: nome1, bytes: new Uint8Array(dados), tipo: 'application/octet-stream' });
  }
  function andar(no, prof) {
    var d = dic(no); if (!d || !d.get || prof > 8) return;
    var nomes = dic(d.get(L.PDFName.of('Names'))); if (nomes && nomes.size) for (var i = 1; i < nomes.size(); i += 2) pegar(nomes.get(i));
    var kids = dic(d.get(L.PDFName.of('Kids'))); if (kids && kids.size) for (var k = 0; k < kids.size(); k++) andar(kids.get(k), prof + 1);
  }
  var raiz = dic(lib.catalog.get(L.PDFName.of('Names'))), ef = raiz && raiz.get ? raiz.get(L.PDFName.of('EmbeddedFiles')) : null;
  if (ef) andar(ef, 0);
  lib.getPages().forEach(function (pg) {
    var a = pg.node.Annots(); if (!a) return;
    for (var i = 0; i < a.size(); i++) { var d = dic(a.get(i)), st = d && d.get ? d.get(L.PDFName.of('Subtype')) : null; if (st && st.decodeText && st.decodeText() === 'FileAttachment') pegar(d.get(L.PDFName.of('FS'))); }
  });
  if (!saidas.length) return { ok: true, texto: 'Este PDF não tem arquivos anexados dentro dele.', arquivos: [] };
  return { ok: true, texto: 'Salvei ' + saidas.length + ' arquivo(s) que estavam anexados dentro do PDF: ' + saidas.map(function (s) { return s.nome; }).join(', ') + '. Abra com cuidado: anexo de origem desconhecida pode ter vírus.', arquivos: saidas.slice(0, 100) };
}

// ------------------------------------------------------------------ v0.47: Bates, papel timbrado, páginas ao meio, marcadores
// só caracteres que a fonte padrão do PDF (WinAnsi) desenha; o resto vira "?"
function maisTextoSeguro(s, max) {
  var o = '', t = String(s == null ? '' : s).replace(/[\r\n\t]+/g, ' ');
  for (var i = 0; i < t.length && o.length < (max || 80); i++) { var c = t.charCodeAt(i); o += ((c >= 32 && c <= 126) || (c >= 160 && c <= 255)) ? t.charAt(i) : '?'; }
  return o;
}

// Numeração Bates (processos e protocolos): prefixo + número com zeros, em todas as páginas. Ex.: PROC-000001, PROC-000002...
export async function numerarBates(deps, bytes, opc, nome) {
  var L = deps.PDFLib, o = opc || {}, prefixo = maisTextoSeguro(o.prefixo, 40);
  var ini = o.inicio == null || o.inicio === '' ? 1 : Math.floor(Number(o.inicio));
  if (!isFinite(ini) || ini < 0 || ini > 99999999) return { ok: false, texto: 'O número inicial precisa estar entre 0 e 99999999.' };
  var dig = o.digitos == null || o.digitos === '' ? 6 : Math.floor(Number(o.digitos));
  if (!isFinite(dig) || dig < 1 || dig > 10) return { ok: false, texto: 'Use de 1 a 10 dígitos.' };
  var pos = o.pos && o.pos.v ? o.pos : { v: 'inf', h: 'dir' };
  var doc = await maisAbrirLib(deps, bytes), fonte = await doc.embedFont(L.StandardFonts.Helvetica), n = doc.getPageCount(), tam = 9, primeiro = '', ultimo = '';
  function rotulo(k) { var s = String(ini + k); while (s.length < dig) s = '0' + s; return prefixo + s; }
  for (var i = 0; i < n; i++) {
    var p = doc.getPage(i), c = pdfCaixa(p), t = { width: c.vw, height: c.vh };   // posição medida na página como a pessoa vê
    var txt = rotulo(i), w = fonte.widthOfTextAtSize(txt, tam), m = 28;
    var x = pos.h === 'esq' ? m : pos.h === 'dir' ? t.width - m - w : (t.width - w) / 2;
    var y = pos.v === 'sup' ? t.height - m - tam : pos.v === 'meio' ? (t.height - tam) / 2 : m - tam / 2;
    var cru = pdfParaCru(c, x, y);
    p.drawText(txt, { x: cru.x, y: cru.y, size: tam, font: fonte, color: L.rgb(0, 0, 0), rotate: L.degrees(c.rot) });
    if (i === 0) primeiro = txt; if (i === n - 1) ultimo = txt;
  }
  return { ok: true, texto: 'Numerei ' + n + ' página(s), de ' + primeiro + ' a ' + ultimo + ' (canto ' + (pos.v === 'sup' ? 'de cima' : pos.v === 'meio' ? 'do meio' : 'de baixo') + ', ' + (pos.h === 'esq' ? 'esquerdo' : pos.h === 'dir' ? 'direito' : 'central') + ').',
    arquivos: [maisPdfSaida(nome, '-bates', new Uint8Array(await doc.save()))] };
}

// Papel timbrado: a 1ª página do primeiro PDF vira fundo (ou carimbo por cima) das páginas do segundo.
export async function papelTimbrado(deps, bytesTimbre, bytesDoc, opc, nome) {
  var L = deps.PDFLib, o = opc || {}, timbre = await maisAbrirLib(deps, bytesTimbre), origem = await maisAbrirLib(deps, bytesDoc);
  if (!timbre.getPageCount()) return { ok: false, texto: 'O papel timbrado não tem páginas.' };
  var novo = await L.PDFDocument.create(), embT = await maisEmbutirPagina(novo, timbre.getPage(0));
  if (!embT) return { ok: false, texto: 'A primeira página do papel timbrado está vazia.' };
  var tt = maisTamanhoVisivel(timbre.getPage(0)), n = origem.getPageCount(), aplicadas = 0;
  for (var i = 0; i < n; i++) {
    var pg0 = origem.getPage(i), t = maisTamanhoVisivel(pg0), emb = await maisEmbutirPagina(novo, pg0), pg = novo.addPage([t.width, t.height]);
    var usa = !o.soPrimeira || i === 0, esc = Math.min(t.width / tt.width, t.height / tt.height);
    function timbrar() { maisDesenharPagina(L, pg, embT, timbre.getPage(0), (t.width - tt.width * esc) / 2, (t.height - tt.height * esc) / 2, esc); }
    if (usa && !o.sobre) timbrar();
    if (emb) maisDesenharPagina(L, pg, emb, pg0, 0, 0, 1);
    if (usa && o.sobre) timbrar();
    if (usa) aplicadas++;
  }
  return { ok: true, texto: 'Apliquei o papel timbrado em ' + aplicadas + ' de ' + n + ' página(s), ' + (o.sobre ? 'por cima do texto' : 'por baixo do texto') + '. O timbre foi ajustado ao tamanho de cada página sem esticar. Links e campos de formulário do documento não são mantidos nesta cópia' + (o.sobre ? '' : '; se o documento tem fundo branco opaco, o timbre pode ficar escondido (use "por cima")') + '.',
    arquivos: [maisPdfSaida(nome, '-timbrado', new Uint8Array(await novo.save()))] };
}

// Divide cada página em duas (digitalização de duas páginas por folha, livro aberto). Direção 'auto': folha deitada parte na vertical, em pé parte na horizontal.
export async function dividirPaginasAoMeio(deps, bytes, opc, nome) {
  var o = opc || {}, dir = o.direcao === 'vertical' || o.direcao === 'horizontal' ? o.direcao : 'auto';
  var origem = await maisAbrirLib(deps, bytes), novo = await deps.PDFLib.PDFDocument.create(), n = origem.getPageCount(), v = 0, h = 0;
  for (var i = 0; i < n; i++) {
    var p0 = origem.getPage(i), cb = p0.getCropBox(), r = ((p0.getRotation().angle % 360) + 360) % 360, gira = r === 90 || r === 270;
    var vw = gira ? cb.height : cb.width, vh = gira ? cb.width : cb.height;
    var d = dir === 'auto' ? (vw > vh ? 'vertical' : 'horizontal') : dir;
    if (d === 'vertical') v++; else h++;
    var x = cb.x, y = cb.y, w = cb.width, hh = cb.height, caixas;
    if (d === 'vertical') caixas = { 0: [[x, y, w / 2, hh], [x + w / 2, y, w / 2, hh]], 90: [[x, y, w, hh / 2], [x, y + hh / 2, w, hh / 2]], 180: [[x + w / 2, y, w / 2, hh], [x, y, w / 2, hh]], 270: [[x, y + hh / 2, w, hh / 2], [x, y, w, hh / 2]] }[r];
    else caixas = { 0: [[x, y + hh / 2, w, hh / 2], [x, y, w, hh / 2]], 90: [[x, y, w / 2, hh], [x + w / 2, y, w / 2, hh]], 180: [[x, y, w, hh / 2], [x, y + hh / 2, w, hh / 2]], 270: [[x + w / 2, y, w / 2, hh], [x, y, w / 2, hh]] }[r];
    for (var k = 0; k < 2; k++) {
      var c = (await novo.copyPages(origem, [i]))[0], b = caixas[k];
      c.setCropBox(b[0], b[1], b[2], b[3]); c.setMediaBox(b[0], b[1], b[2], b[3]);
      novo.addPage(c);
    }
  }
  var como = v && h ? v + ' na vertical e ' + h + ' na horizontal' : v ? 'ao meio na vertical (esquerda e direita)' : 'ao meio na horizontal (cima e baixo)';
  return { ok: true, texto: 'Dividi ' + n + ' página(s) em ' + (n * 2) + ' (' + como + '). A ordem é esquerda→direita ou cima→baixo. O arquivo pode ficar maior, porque cada metade guarda as imagens da página inteira.',
    arquivos: [maisPdfSaida(nome, '-ao-meio', new Uint8Array(await novo.save()))] };
}

// Títulos em letra maior que o texto corrente, no máximo 2 por página; o que se repete em muitas páginas (cabeçalho corrido) fica de fora.
export async function acharTitulosDoPdf(deps, bytes) {
  var pags = await lerPaginasComTexto(deps, bytes, { ocr: false }), hs = [];
  pags.forEach(function (p) { p.itens.forEach(function (it) { hs.push(Math.round(it.h * 10) / 10); }); });
  if (!hs.length) return [];
  hs.sort(function (a, b) { return a - b; });
  var med = hs[Math.floor(hs.length / 2)], achados = [];
  pags.forEach(function (p) {
    var linhas = [];
    p.itens.filter(function (it) { return it.h >= med * 1.25; }).forEach(function (it) {
      var l = linhas.filter(function (x) { return Math.abs(x.y - it.y) < 2; })[0];
      if (l) l.itens.push(it); else linhas.push({ y: it.y, itens: [it] });
    });
    linhas.sort(function (a, b) { return b.y - a.y; });
    linhas.slice(0, 2).forEach(function (l) {
      l.itens.sort(function (a, b) { return a.x - b.x; });
      var tit = l.itens.map(function (i) { return i.str.trim(); }).join(' ').replace(/\s+/g, ' ').trim();
      if (tit.length >= 2 && tit.length <= 90 && /[A-Za-zÀ-ÿ]/.test(tit)) achados.push({ titulo: tit, pagina: p.pagina });
    });
  });
  var cont = {};
  achados.forEach(function (a) { var k = maisSemAcento(a.titulo); cont[k] = (cont[k] || 0) + 1; });
  var limite = Math.max(3, Math.ceil(pags.length * 0.4));
  return achados.filter(function (a) { return cont[maisSemAcento(a.titulo)] < limite; }).slice(0, 300);
}

// Cria os marcadores (painel de índice do leitor de PDF). Troca os que já existiam. opc.itens = [{ titulo, pagina }] ou opc.auto = true.
export async function criarMarcadores(deps, bytes, opc, nome) {
  var L = deps.PDFLib, o = opc || {}, itens = [];
  var doc = await maisAbrirLib(deps, bytes), n = doc.getPageCount(), auto = false;
  if (o.itens && o.itens.length) {
    for (var i = 0; i < o.itens.length && i < 300; i++) {
      var it = o.itens[i], pg = Math.floor(Number(it.pagina)), ti = String(it.titulo == null ? '' : it.titulo).replace(/\s+/g, ' ').trim().slice(0, 120);
      if (!ti) return { ok: false, texto: 'Todo marcador precisa de um título.' };
      if (!(pg >= 1 && pg <= n)) return { ok: false, texto: 'O marcador "' + ti + '" aponta para a página ' + it.pagina + ', mas o arquivo tem ' + n + ' página(s).' };
      itens.push({ titulo: ti, pagina: pg });
    }
  } else if (o.auto) {
    auto = true; itens = await acharTitulosDoPdf(deps, bytes);
    if (!itens.length) return { ok: false, texto: 'Não achei títulos em letra maior que o texto (ou o PDF não tem texto selecionável; para escaneado, faça o OCR antes). Diga você os marcadores, por exemplo: Introdução 1; Capítulo 1: 3.' };
  } else return { ok: false, texto: 'Diga os marcadores (título e página) ou peça os automáticos.' };
  var ctx = doc.context, pages = doc.getPages(), raiz = ctx.nextRef(), refs = itens.map(function () { return ctx.nextRef(); });
  itens.forEach(function (it, i) {
    var d = { Title: L.PDFHexString.fromText(it.titulo), Parent: raiz, Dest: [pages[it.pagina - 1].ref, L.PDFName.of('XYZ'), L.PDFNull, L.PDFNull, L.PDFNull] };
    if (i > 0) d.Prev = refs[i - 1];
    if (i < itens.length - 1) d.Next = refs[i + 1];
    ctx.assign(refs[i], ctx.obj(d));
  });
  ctx.assign(raiz, ctx.obj({ Type: 'Outlines', First: refs[0], Last: refs[refs.length - 1], Count: itens.length }));
  doc.catalog.set(L.PDFName.of('Outlines'), raiz);
  doc.catalog.set(L.PDFName.of('PageMode'), L.PDFName.of('UseOutlines'));
  var lista = itens.slice(0, 25).map(function (i) { return '• ' + i.titulo + ' (pág. ' + i.pagina + ')'; }).join('\n') + (itens.length > 25 ? '\n… e mais ' + (itens.length - 25) + '.' : '');
  return { ok: true, texto: 'Criei ' + itens.length + ' marcador(es)' + (auto ? ' a partir dos títulos em letra maior' : '') + ', em um nível só. Os marcadores que o arquivo já tinha foram trocados nesta cópia.' + (auto ? ' Confira a lista: títulos detectados pelo tamanho da letra podem sobrar ou faltar.' : '') + '\n' + lista,
    arquivos: [maisPdfSaida(nome, '-marcadores', new Uint8Array(await doc.save()))] };
}

// Texto digitado na conversa vira PDF (sem arquivo anexado). O texto é o que vem depois dos dois-pontos, ou o trecho entre aspas.
export function textoDoPedidoParaPdf(textoOriginal) {
  var t = String(textoOriginal == null ? '' : textoOriginal).slice(0, 60000), n = maisNorm(t.slice(0, 300));
  if (/^(como|o que|oque|por que|porque|quando|onde|me explique|explique|ensine|existe|e possivel|tem como|qual a diferenca)\b/.test(n)) return null;
  var ix = t.search(/[:\n]/), temDoisPontos = ix !== -1 && ix < 300, cabTxt = temDoisPontos ? t.slice(0, ix) : t.split(/["\u201c]/)[0], cab = maisNorm(cabTxt);
  if (!/\bpdf\b/.test(cab) || !/\b(cri\w+|ger\w+|transform\w+|convert\w+|faca|fazer|monte|montar|salv\w+|export\w+|imprim\w+|passe|passar)\b/.test(cab) || !/\b(texto|abaixo|seguinte|isto|isso|conteudo|nota|ata|relatorio|oficio|declaracao)\b/.test(cab)) return null;
  var corpo = '';
  if (temDoisPontos) corpo = t.slice(ix + 1).replace(/^\s*["\u201c]/, '').replace(/["\u201d]\s*$/, '');
  else { var aspas = /["\u201c]([\s\S]{20,})["\u201d]/.exec(t); if (aspas) corpo = aspas[1]; }
  corpo = corpo.replace(/^\s+|\s+$/g, '');
  if (corpo.length < 20) return null;
  var ti = /\bt[i\u00ed]tulo\s+["\u201c]([^"\u201d]{1,80})["\u201d]/i.exec(cabTxt);
  return { op: 'textoPdf', texto: corpo, titulo: ti ? ti[1] : '' };
}

// ------------------------------------------------------------------ leitor de pedidos (português)
function maisNorm(s) {
  var t = String(s == null ? '' : s).toLowerCase();
  try { t = t.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) { /* sem normalize */ }
  return t.replace(/\s+/g, ' ').trim();
}
export function lerPedidoPdfMais(texto, opcoes) {
  var o = opcoes || {}, bruto = String(texto == null ? '' : texto).replace(/\s+/g, ' ').trim().slice(0, 800);
  if (!bruto) return null;
  var n = maisNorm(bruto);
  if (/^(como|o que|oque|por que|porque|quando|onde|me explique|explique|ensine|existe|e possivel|tem como|qual a diferenca)\b/.test(n) && !/^(o que|oque)\b(?=.*\b(pdf|arquivo|documento)\b)(?=.*\b(diz|fala|consta|traz|menciona)\b)(?=.*\bsobre\b)/.test(n)) return null;
  if (!o.temArquivo && !/\bpdfs?\b/.test(n)) return null;
  if (!o.temArquivo) { var tp = textoDoPedidoParaPdf(texto); if (tp) return tp; }   // texto digitado na conversa vira PDF (sem arquivo)
  var aspas = [], mm;
  var reA = /["\u201c\u201d]([^"\u201c\u201d]{1,120})["\u201c\u201d]/g;
  while ((mm = reA.exec(bruto))) aspas.push(mm[1].trim());
  function T(re) { return re.test(n); }
  // ---- OCR (v5): cópia pesquisável de PDF escaneado
  if (T(/\bocr\b|\breconhec\w+ (?:de |o |do )?(?:texto|caracteres|letras)\b|\bpdf pesquisavel\b|\b(torn\w+|faca|fazer|deix\w+|transform\w+|convert\w+|gere|gerar|crie|criar)\b.*\b(pesquisavel|pesquisaveis|selecionavel|selecionaveis|buscavel)\b|\bler (?:o )?(?:pdf |documento )?escaneado\b/) && !T(/\b(extra\w+|mostr\w+|exib\w+|copi\w+)\b.*\btexto\b/)) return { op: 'ocr' };
  // ---- ferramentas novas (v4)
  if (T(/\b(confer\w+|revis\w+|verific\w+|checar|cheque|analis\w+|examin\w+)\b.*\b(antes de (?:enviar|mandar|protocolar|entregar|anexar)|pronto para (?:enviar|envio)|para enviar)\b|\bpronto para (?:enviar|envio|mandar)\b|\bcheck-?list\b.*\bpdf\b|\bantes de (?:enviar|mandar|protocolar)\b.*\b(pdf|arquivo)\b/)) return { op: 'conferir' };
  if (T(/\bacessibilidade\b|\bleitor(?:es)? de tela\b/) && T(/\b(confer\w+|verific\w+|checar|cheque|analis\w+|revis\w+|testar|teste|esta|tem)\b/)) return { op: 'acessibilidade' };
  if (T(/\b(campos?|formularios?|fichas?)\b/) && T(/\b(csv|planilha|excel|tabela)\b/) && T(/\b(export\w+|extra\w+|pass\w+|convert\w+|transform\w+|jog\w+|junt\w+|mont\w+|list\w+|gere|gerar|salv\w+)\b/)) return { op: 'camposCsv' };
  if (T(/\b(anexos?|arquivos? anexad\w+|arquivos? embutid\w+|arquivos? dentro)\b/) && T(/\b(extra\w+|salv\w+|pegu\w+|list\w+|mostr\w+|baix\w+|tir\w+|ha|tem|existe\w*)\b/)) return { op: 'anexos' };
  // ---- ferramentas novas (v3)
  if (aspas.length && T(/\bo que\b.*\b(diz|fala|consta|traz|menciona)\b.*\bsobre\b|\b(trechos?|frases?|mostr\w+|list\w+|exib\w+)\b.*\b(sobre|com|que (?:falam?|mencion\w+|citam?)|a respeito)\b/) && !T(/\b(destac\w+|realc\w+|tarj\w+|remov\w+|extra\w+ (?:as )?paginas)\b/)) return { op: 'trechos', termo: aspas[0] };
  if (T(/\b(resum\w+|sintetiz\w+|ideias? principais|pontos principais|principais pontos|em poucas palavras)\b/)) { var qf = /\b(\d+)\s+(?:frases|topicos|pontos|linhas)\b/.exec(n); return { op: 'resumo', quantas: qf ? Number(qf[1]) : 6 }; }
  if (!aspas.length && T(/\b(list\w+|mostr\w+|exib\w+|extra\w+|quais|ach\w+|encontr\w+|levant\w+|mape\w+)\b/) && T(/\b(datas?|valor(?:es)?|cpfs?|cnpjs?|e-?mails?|telefones?|celulares|nis|nit|dados pessoais)\b/)) {
    var q = [];
    if (/\bdatas?\b/.test(n)) q.push('data'); if (/\bvalor(?:es)?\b/.test(n)) q.push('valor'); if (/\bcpfs?\b|dados pessoais/.test(n)) q.push('cpf'); if (/\bcnpjs?\b/.test(n)) q.push('cnpj');
    if (/e-?mails?|dados pessoais/.test(n)) q.push('email'); if (/telefones?|celulares|dados pessoais/.test(n)) q.push('telefone'); if (/\bnis\b|\bnit\b|dados pessoais/.test(n)) q.push('nis');
    return { op: 'dados', quais: q };
  }
  var tm = /\b(divid\w+|separ\w+|fatie|parta|quebr\w+|reparta|reparti\w+)\b.*?(\d+(?:[.,]\d+)?)\s*(?:mb|megas?|megabytes?)\b/.exec(n);
  if (tm) return { op: 'dividirTamanho', mb: Number(tm[2].replace(',', '.')) };
  if (T(/\bpaginas? (?:duplicadas?|repetidas?|iguais)\b|\bduplicadas?\b.*\bpaginas?\b/) && T(/\b(remov\w+|tir\w+|apag\w+|elimin\w+|retir\w+|limp\w+)\b/)) return { op: 'duplicadas' };
  // ---- ferramentas novas (antes das demais, para "apagar páginas com X" não virar tarja e "página em branco" não virar remoção)
  if (aspas.length && T(/\bpaginas? (?:que )?(?:contem|contenham|contendo|tem|tenham|com|mencion\w+|cite\w*)\b/) && T(/\b(extra\w+|separ\w+|mant\w+|so|apenas|remov\w+|exclu\w+|apag\w+|tire|tirar|retir\w+|elimin\w+)\b/))
    return { op: 'paginasTermo', termos: aspas, modo: /\b(remov\w+|exclu\w+|apag\w+|tire|tirar|retir\w+|elimin\w+)\b/.test(n) ? 'remover' : 'extrair' };
  if (T(/\bfrente\b/) && T(/\bverso\b/) && T(/\b(intercal\w+|alternad\w+|alterne|junt\w+|unir|unifi\w+|mescl\w+|combin\w+|monte|montar)\b/))
    return { op: 'intercalar', versoInvertido: /invertid|de tras para frente|ordem contraria|ao contrario|reversa|de tras pra frente/.test(n) };
  if (T(/\b(repar\w+|conserta\w*|consert\w+|recuper\w+|restaur\w+|arrum\w+|concert\w+|corrig\w+)\b.*\b(pdf|arquivo|documento)\b.*\b(corromp\w+|danific\w+|quebrad\w+|estragad\w+|defeito|nao abre|nao consigo abrir|nao abriu|com erro|truncad\w+|incompleto)\b|\b(pdf|arquivo|documento)\b.*\b(corromp\w+|danific\w+|quebrad\w+|estragad\w+|truncad\w+|nao abre|nao consigo abrir|nao abriu)\b|\b(repar\w+|conserta\w*|consert\w+)\b.*\bpdf\b/)) return { op: 'reparar' };
  if (T(/\b(remov\w+|tir\w+|apag\w+|limp\w+|elimin\w+|retir\w+)\b.*\b(anotac\w+|comentarios?|rabisc\w+|destaques?|grifos?|marcacoes)\b/)) return { op: 'anotacoes' };
  // ---- v0.47: Bates, papel timbrado, página ao meio, criar marcadores
  if (T(/\bbates\b/)) {
    var bi = /\b(?:a partir d[eo]|comecand\w+ (?:em|d[eo]|no)|inicio (?:em|d[eo]|no)|comece (?:em|d[eo]|no))\s+(\d{1,8})\b/.exec(n), bd = /\b(\d{1,2})\s+digitos\b/.exec(n);
    return { op: 'bates', prefixo: aspas[0] || '', inicio: bi ? Number(bi[1]) : 1, digitos: bd ? Number(bd[1]) : 6, pos: { v: /\b(topo|cima|superior)\b/.test(n) ? 'sup' : 'inf', h: /\besquerd/.test(n) ? 'esq' : /\bcentro\b|\bmeio\b/.test(n) ? 'centro' : 'dir' } };
  }
  if (T(/\bpapel timbrado\b|\btimbr(?:e|ar|ado)\b/) && T(/\b(aplic\w+|coloc\w+|ponha|poe|usar|use|inser\w+|junt\w+|adicion\w+|ponh\w+|fund\w+)\b/))
    return { op: 'timbre', sobre: /\bpor cima\b|\bsobre o texto\b/.test(n), soPrimeira: /\b(?:so|somente|apenas)\s+(?:na\s+)?primeira\b/.test(n) };
  if (T(/\b(divid\w+|separ\w+|cort\w+|parta|partir|racha\w*)\b/) && T(/\b(ao meio|pela metade|na metade|em duas|em dois)\b/) && T(/\b(pagina|paginas|folha|folhas|digitaliza\w+|scan)\b/) && !T(/\bem (?:duas|dois) (?:partes|arquivos|pdfs)\b/))
    return { op: 'meio', direcao: /\bvertical\w*|\bleft\b|esquerd\w+ (?:e|para) direit/.test(n) ? 'vertical' : /\bhorizontal\w*|cima (?:e|para) baixo|topo (?:e|para) base/.test(n) ? 'horizontal' : 'auto' };
  if (T(/\b(cri\w+|ger\w+|fac\w+|fazer|mont\w+|adicion\w+|inser\w+|acrescent\w+|coloc\w+)\b/) && T(/\b(marcadores|sumario|indice|bookmarks?)\b/) && !T(/\b(list\w+|mostr\w+|exib\w+|quais|ver)\b/))
    return { op: 'marcadoresCriar', auto: true };
  if (T(/\b(marcadores|sumario|indice|bookmarks?)\b/) && T(/\b(list\w+|mostr\w+|exib\w+|extra\w+|quais|ver|tem)\b/)) return { op: 'marcadores' };
  if (T(/\b(extra\w+|salv\w+|pegu\w+|exporte\w*|baix\w+|tir\w+)\b.*\b(imagens|fotos|figuras)\b/) && !T(/\b(em|para|como)\b.*\b(jpe?g|png)\b.*\bpagina/)) return { op: 'imagensDentro' };
  if (T(/\b(cont\w+|quantas?|total de)\b.*\b(palavras|caracteres|letras)\b/)) return { op: 'contar' };
  if (T(/\b(divid\w+|separ\w+|fatie|cort\w+|quebr\w+)\b.*\b(paginas?|folhas?) (?:em )?branco/)) return { op: 'dividirBrancas' };
  if (T(/\b(inser\w+|adicion\w+|acrescent\w+|coloc\w+|inclu\w+|ponha|crie|criar)\b.*\b(paginas?|folhas?) (?:em )?branco/) && !T(/\b(remov\w+|tir\w+|apag\w+|elimin\w+)\b/)) {
    var qn = { uma: 1, duas: 2, tres: 3, quatro: 4, cinco: 5 }, mq = /\b(\d+|uma|duas|tres|quatro|cinco)\s+(?:paginas?|folhas?)\s+(?:em )?branco/.exec(n);
    var ant = /\bantes d[aeo]s?\s+(?:a\s+)?(?:pagina\s+)?(\d+)/.exec(n), dep = /\b(?:depois|apos)\s+d[aeo]s?\s+(?:a\s+)?(?:pagina\s+)?(\d+)|\b(?:depois|apos)\s+(?:a\s+)?pagina\s+(\d+)/.exec(n);
    var ins = { op: 'inserirBranca', quantas: mq ? (qn[mq[1]] || Number(mq[1])) : 1, onde: 'fim' };
    if (ant) { ins.onde = 'antes'; ins.pagina = Number(ant[1]); } else if (dep) { ins.onde = 'depois'; ins.pagina = Number(dep[1] || dep[2]); } else if (/\b(no )?(inicio|comeco)\b|\bprimeira\b/.test(n)) ins.onde = 'inicio';
    return ins;
  }
  if (T(/\b(tarj\w+|censur\w+|ocult\w+|cobr\w+|apag\w+)\b.*\b(cpf|cnpj|telefone|celular|e-?mail|nis|nit|data|nascimento|dados? pessoais|dados? sensiveis|sensivel)\b|\btarj\w+/)) {
    var pad = [];
    if (/\bcpf\b|dados? pessoais|dados? sensiveis|sensivel/.test(n)) pad.push('cpf');
    if (/\bcnpj\b/.test(n)) pad.push('cnpj');
    if (/telefone|celular|dados? pessoais|dados? sensiveis/.test(n)) pad.push('telefone');
    if (/e-?mail|dados? pessoais|dados? sensiveis/.test(n)) pad.push('email');
    if (/\bnis\b|\bnit\b|dados? pessoais|dados? sensiveis/.test(n)) pad.push('nis');
    if (/nascimento|\bdatas?\b/.test(n)) pad.push('nascimento');
    return { op: 'tarjar', padroes: pad.filter(function (x, i, a) { return a.indexOf(x) === i; }), termos: aspas };
  }
  if (T(/\b(destac\w+|realc\w+|marc\w+ (?:em )?amarelo|grifar|grife)\b/) && aspas.length) return { op: 'destacar', termos: aspas };
  if (T(/\b(busc\w+|procur\w+|ach\w+|encontr\w+|localiz\w+)\b/) && aspas.length) return { op: 'buscar', termo: aspas[0] };
  if (T(/\b(extra\w+|copi\w+|tir\w+|pegu\w+|exib\w+|mostr\w+|le(?:r|ia)?)\b.*\btexto\b|\btexto d[eo] pdf\b|\bpdf (?:em|para) (?:txt|texto)\b/)) return { op: 'texto' };
  if (T(/\blinks?\b.*\b(pdf|extra\w+|list\w+|mostr\w+)|\b(extra\w+|list\w+|mostr\w+)\b.*\blinks?\b/)) return { op: 'links' };
  if (T(/\btabelas?\b.*\b(csv|excel|planilha)|\b(csv|excel|planilha)\b.*\btabelas?\b|\bpdf (?:em|para) (?:csv|excel|planilha)\b/)) return { op: 'tabela' };
  if (T(/\b(inspecion\w+|analis\w+|informac\w+|propriedades|metadados|detalhes)\b.*\b(pdf|arquivo)\b|\bdados ocultos\b|\bquantas paginas\b/)) return { op: 'inspecionar' };
  if (T(/\bcompar\w+\b.*\b(pdfs?|arquivos?|versoes|documentos)\b|\bdiferenca\w* entre\b/)) return { op: 'comparar' };
  if (T(/\b(comprim\w+|reduz\w+|dimin\w+|encolh\w+)\b.*\b(pdf|arquivo|tamanho)\b|\b(pdf|arquivo)\b.*\b(menor|leve)\b/)) { var al = /\b(?:ate|menos de|abaixo de|no maximo|maximo de|limite de|caber em|menor que)\s+(\d+(?:[.,]\d+)?)\s*(mb|megas?|megabytes?|kb|kbs)\b/.exec(n), ped = { op: 'comprimir', imagem: /\b(forte|muito|maximo|imagem)\b/.test(n) }; if (al) { var vv = Number(al[1].replace(',', '.')); if (vv > 0) ped.alvoMB = /^k/.test(al[2]) ? Math.max(0.01, Math.round(vv / 1024 * 100) / 100) : vv; } return ped; }
  if (T(/\b(pdf|paginas?)\b.*\b(em|para|como|viram?)\b.*\b(imagens?|jpe?g|png|fotos?)\b|\b(converta|transforme|exporte)\b.*\b(imagens?|jpe?g|png)\b/)) return { op: 'imagens', formato: /\bpng\b/.test(n) ? 'png' : 'jpeg' };
  if (T(/\bpaginas? em branco\b|\bfolhas? em branco\b|\bpaginas? vazias?\b/)) return { op: 'brancas' };
  if (T(/\b(recort\w+|cort\w+|apar\w+|tire|tirar|remov\w+)\b.*\bmargens?\b/)) { var mg = /(\d+(?:[.,]\d+)?)\s*mm/.exec(n); return { op: 'recortar', mm: mg ? Number(mg[1].replace(',', '.')) : 10 }; }
  if (T(/\ba4\b/) && T(/\b(ajust\w+|convert\w+|padroniz\w+|deix\w+|coloc\w+|transform\w+)\b/)) return { op: 'a4' };
  var nf = /\b(2|4|6|9|duas|quatro|seis|nove)\s+paginas?\s+(?:por|em cada|numa|em uma)\s+(?:folha|pagina)/.exec(n);
  if (nf) return { op: 'porfolha', quantas: { duas: 2, quatro: 4, seis: 6, nove: 9 }[nf[1]] || Number(nf[1]) };
  return null;
}

export async function executarPdfMais(pedido, arquivos, deps) {
  var nome = arquivos && arquivos[0] ? arquivos[0].nome : 'documento';
  deps = Object.assign({}, deps, { _ocr: { paginas: 0, puladas: 0, giradas: 0, falhas: 0 } });
  try {
    var r = await maisDespachar(pedido, arquivos, deps, nome);
    if (pedido.op !== 'ocr' && r && r.texto) { var nota = maisNotaOcr(deps._ocr); if (nota) r.texto += '\n' + nota; }
    return r;
  } catch (e) {
    return { ok: false, texto: e && e.pdf ? e.message : 'Não consegui concluir a operação neste PDF.' };
  }
}

async function maisDespachar(pedido, arquivos, deps, nome) {
  {
    if (pedido.op === 'comparar') {
      if (!arquivos || arquivos.length < 2) return { ok: false, texto: 'Para comparar, anexe dois PDFs.' };
      return await compararPdfs(deps, arquivos[0].bytes, arquivos[1].bytes);
    }
    if (pedido.op === 'timbre') {
      if (!arquivos || arquivos.length < 2) return { ok: false, texto: 'Para o papel timbrado, anexe dois PDFs: primeiro o papel timbrado (1 página) e depois o documento.' };
      return await papelTimbrado(deps, arquivos[0].bytes, arquivos[1].bytes, { sobre: pedido.sobre, soPrimeira: pedido.soPrimeira }, arquivos[1].nome || nome);
    }
    if (pedido.op === 'textoPdf') return await textoParaPdf(deps, pedido.texto, pedido.titulo);
    if (pedido.op === 'camposCsv') {
      if (!arquivos || !arquivos.length) return { ok: false, texto: 'Anexe o(s) PDF(s) do formulário preenchido.' };
      return await camposParaCsv(deps, arquivos);
    }
    if (pedido.op === 'intercalar') {
      if (!arquivos || arquivos.length < 2) return { ok: false, texto: 'Para intercalar, anexe dois PDFs: primeiro o da frente e depois o do verso.' };
      return await intercalarFrenteVerso(deps, arquivos[0].bytes, arquivos[1].bytes, { versoInvertido: pedido.versoInvertido }, nome);
    }
    if (pedido.op === 'wordParaPdf') {
      if (!arquivos || !arquivos.length) return { ok: false, texto: 'Anexe o arquivo Word (.docx) para converter.' };
      return await wordParaPdf(deps, arquivos[0].bytes, arquivos[0].nome || nome);
    }
    if (!arquivos || !arquivos.length) return { ok: false, texto: 'Anexe o PDF para eu trabalhar nele.' };
    if (pedido.op === 'unirIndice') return await unirComIndice(deps, arquivos, pedido);
    var b = arquivos[0].bytes;
    switch (pedido.op) {
      case 'carimbo': return await carimbarPdf(deps, b, pedido, nome);
      case 'cabecalho': return await cabecalhoRodape(deps, b, pedido, nome);
      case 'margem': return await margemEncadernacao(deps, b, pedido, nome);
      case 'livreto': return await montarLivreto(deps, b, nome);
      case 'dividirMarcadores': return await dividirPorMarcadores(deps, b, nome);
      case 'limparScan': return await limparDigitalizacao(deps, b, pedido, nome);
      case 'ocr': return await ocrPdf(deps, b, nome);
      case 'pdfParaWord': return await pdfParaWord(deps, b, nome);
      case 'conferir': return await conferirAntesDeEnviar(deps, b);
      case 'acessibilidade': return await verificarAcessibilidade(deps, b);
      case 'anexos': return await extrairAnexos(deps, b, nome);
      case 'trechos': return await trechosDoPdf(deps, b, pedido.termo);
      case 'resumo': return await resumirPdf(deps, b, pedido.quantas, nome);
      case 'dados': return await dadosDoPdf(deps, b, pedido.quais, nome);
      case 'dividirTamanho': return await dividirPorTamanho(deps, b, pedido.mb, nome);
      case 'duplicadas': return await removerPaginasDuplicadas(deps, b, nome);
      case 'paginasTermo': return await paginasPorTermo(deps, b, pedido.termos, pedido.modo, nome);
      case 'anotacoes': return await removerAnotacoes(deps, b, nome);
      case 'reparar': return await repararPdf(deps, b, nome);
      case 'marcadores': return await listarMarcadores(deps, b);
      case 'imagensDentro': return await extrairImagensDoPdf(deps, b, nome);
      case 'contar': return await contarPalavras(deps, b);
      case 'inserirBranca': return await inserirPaginasEmBranco(deps, b, pedido, nome);
      case 'dividirBrancas': return await dividirNasBrancas(deps, b, nome);
      case 'tarjar': return await tarjarPdf(deps, b, pedido, nome);
      case 'tarjarAreas': return await tarjarAreasPdf(deps, b, pedido, nome);
      case 'destacar': return await destacarPdf(deps, b, pedido.termos, nome);
      case 'buscar': return await buscarNoPdf(deps, b, pedido.termo);
      case 'texto': return await extrairTexto(deps, b, nome);
      case 'links': return await extrairLinks(deps, b);
      case 'tabela': return await tabelaParaCsv(deps, b, nome);
      case 'inspecionar': return await inspecionarPdf(deps, b);
      case 'comprimir': return await comprimirPdf(deps, b, { imagem: pedido.imagem, alvoMB: pedido.alvoMB }, nome);
      case 'imagens': return await pdfParaImagens(deps, b, { formato: pedido.formato }, nome);
      case 'brancas': return await removerPaginasEmBranco(deps, b, nome);
      case 'recortar': return await recortarMargens(deps, b, pedido.mm, nome);
      case 'a4': return await ajustarParaA4(deps, b, nome);
      case 'porfolha': return await paginasPorFolha(deps, b, pedido.quantas, nome);
      case 'bates': return await numerarBates(deps, b, pedido, nome);
      case 'meio': return await dividirPaginasAoMeio(deps, b, pedido, nome);
      case 'marcadoresCriar': return await criarMarcadores(deps, b, pedido, nome);
    }
    return { ok: false, texto: 'Não entendi essa operação de PDF.' };
  }
}
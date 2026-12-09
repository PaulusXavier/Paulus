// PDF → Word e Word → PDF da Central de PDF (ligado por shared/pdf-mais.mjs). Tudo NO APARELHO: nada vai ao Worker, à IA ou à rede.
//
// montarDocx(JSZip, paginas, nome)  -> { bytes, paragrafos, semTexto, giradas }
//   `paginas` vem de lerPaginasComTexto (pdf-mais.mjs): [{ pagina, largura, altura, itens:[{str,x,y,w,h}], texto, rotacao }].
//   Reconstrói linhas pela posição (y), junta linhas de um mesmo parágrafo, acha títulos (letra maior) e recuos, e vira um .docx (ZIP com XML).
// docxParaPdf(deps, bytes)          -> { bytes, paginas, avisos }
//   deps = { PDFLib, JSZip }. Lê parágrafos, negrito/itálico, listas, tabelas simples e imagens PNG/JPG; fonte vira Helvetica; a paginação pode mudar.
//
// Este arquivo entra no pacote do navegador (scripts/build.mjs junta tudo em um escopo só): imports em UMA linha, "export function/const",
// nomes de nível superior com prefixo "pw", sem lookbehind e sem BigInt (Safari/iOS antigos).

export const DOCX_TIPO = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

function pwErro(m) { var e = new Error(m); e.pdf = true; return e; }

// ------------------------------------------------------------------ PDF -> Word
function pwXml(s) {
  return String(s == null ? '' : s)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function pwMediana(v) {
  if (!v.length) return 11;
  var o = v.slice().sort(function (a, b) { return a - b; });
  return o[Math.floor(o.length / 2)];
}

// Agrupa os itens de uma página em linhas (de cima para baixo, da esquerda para a direita).
function pwLinhas(itens) {
  var ord = itens.slice().sort(function (a, b) { return (b.y - a.y) || (a.x - b.x); });
  var linhas = [];
  ord.forEach(function (it) {
    var h = it.h || 10, alvo = null;
    for (var i = linhas.length - 1; i >= 0 && i >= linhas.length - 3; i--) {
      if (Math.abs(linhas[i].y - it.y) <= Math.max(linhas[i].h, h) * 0.5) { alvo = linhas[i]; break; }
    }
    if (!alvo) { alvo = { y: it.y, h: h, itens: [] }; linhas.push(alvo); }
    alvo.itens.push(it);
    if (h > alvo.h) alvo.h = h;
  });
  linhas.sort(function (a, b) { return b.y - a.y; });
  linhas.forEach(function (l) {
    l.itens.sort(function (a, b) { return a.x - b.x; });
    var txt = '', fim = null;
    l.itens.forEach(function (it) {
      var s = String(it.str);
      if (fim !== null) {
        var gap = it.x - fim;
        if (gap > l.h * 3) txt = txt.replace(/ +$/, '') + '\t';
        else if (gap > l.h * 0.15 && !/\s$/.test(txt) && !/^\s/.test(s)) txt += ' ';
      }
      txt += s;
      fim = it.x + (it.w || s.length * l.h * 0.5);
    });
    l.texto = txt.replace(/[ ]{2,}/g, ' ').replace(/^[ ]+|[ ]+$/g, '');
    l.x = l.itens[0].x;
  });
  return linhas.filter(function (l) { return l.texto; });
}

function pwParagrafoXml(p, corpo) {
  var ppr = '';
  if (p.recuo > 0) ppr += '<w:ind w:left="' + p.recuo + '"/>';
  var partes = String(p.texto).split('\t'), runs = '';
  var rpr = '<w:rPr>' + (p.titulo ? '<w:b/>' : '') + '<w:sz w:val="' + p.tam + '"/><w:szCs w:val="' + p.tam + '"/></w:rPr>';
  partes.forEach(function (t, i) {
    if (i > 0) runs += '<w:r>' + rpr + '<w:tab/></w:r>';
    if (t) runs += '<w:r>' + rpr + '<w:t xml:space="preserve">' + pwXml(t) + '</w:t></w:r>';
  });
  return '<w:p>' + (ppr || p.quebra ? '<w:pPr>' + (p.quebra ? '<w:pageBreakBefore/>' : '') + (p.titulo ? '<w:keepNext/>' : '') + ppr + '</w:pPr>' : '') + runs + '</w:p>';
}

// Parágrafo com uma imagem JPEG (rId = relação em word/_rels/document.xml.rels). Cabe na largura útil da página, sem deformar.
function pwImagemXml(im, n, rId, larguraUtil, alturaUtil) {
  var w = Math.max(1, im.w) * 9525, h = Math.max(1, im.h) * 9525, k = Math.min(1, (larguraUtil * 635) / w, (alturaUtil * 635) / h);
  var cx = Math.max(9525, Math.round(w * k)), cy = Math.max(9525, Math.round(h * k));
  return '<w:p><w:pPr><w:keepNext/><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + cx + '" cy="' + cy + '"/><wp:docPr id="' + n + '" name="Imagem ' + n + '"/>'
    + '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">'
    + '<pic:nvPicPr><pic:cNvPr id="' + n + '" name="imagem' + n + '.jpg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="' + rId + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'
    + '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
}

// imagens (opcional): { [número da página]: [{ bytes, w, h }] }, só JPEG. Cada página leva suas imagens depois do texto, na ordem em que o PDF as guarda.
export async function montarDocx(JSZip, paginas, nome, imagens) {
  var tams = [], midias = [], imgPorPag = imagens || {};
  paginas.forEach(function (pg) { pg.itens.forEach(function (it) { tams.push(it.h || 10); }); });
  var corpoMed = pwMediana(tams), xml = '', paragrafos = 0, semTexto = 0, giradas = 0, primeira = true;
  paginas.forEach(function (pg) {
    if (pg.rotacao) giradas++;
    var linhas = pwLinhas(pg.itens), figuras = imgPorPag[pg.pagina] || [];
    var larguraUtil = Math.max(1000, Math.round((pg.largura || 595) * 20) - 2268), alturaUtil = Math.max(1000, Math.round((pg.altura || 842) * 20) - 2268);
    function figurasXml() {
      var o = '';
      figuras.forEach(function (im) { midias.push(im); o += pwImagemXml(im, midias.length, 'rIdImg' + midias.length, larguraUtil, alturaUtil); paragrafos++; });
      return o;
    }
    if (!linhas.length) {
      if (!figuras.length) semTexto++;
      xml += '<w:p>' + (primeira ? '' : '<w:pPr><w:pageBreakBefore/></w:pPr>') + '</w:p>' + figurasXml();
      primeira = false; paragrafos++;
      return;
    }
    var esq = Math.min.apply(null, linhas.map(function (l) { return l.x; }));
    var paras = [];
    linhas.forEach(function (l, i) {
      var recuoPt = l.x - esq, titulo = l.h > corpoMed * 1.25 && l.texto.length < 140;
      var ant = paras.length ? paras[paras.length - 1] : null, prev = i > 0 ? linhas[i - 1] : null;
      var junta = ant && prev && !ant.titulo && !titulo && ant.texto.indexOf('\t') < 0 && l.texto.indexOf('\t') < 0
        && Math.abs(recuoPt - ant.recuoPt) < 4 && Math.abs(l.h - prev.h) < 1.5
        && (prev.y - l.y) > l.h * 0.9 && (prev.y - l.y) < l.h * 1.7 && !/[.:;!?]$/.test(ant.texto);
      if (junta) { ant.texto += ' ' + l.texto; return; }
      paras.push({ texto: l.texto, titulo: titulo, recuoPt: recuoPt, recuo: recuoPt >= 10 ? Math.min(6000, Math.round(recuoPt * 20)) : 0,
        tam: Math.max(16, Math.min(72, Math.round(l.h * 2))), quebra: false });
    });
    paras[0].quebra = !primeira;
    primeira = false;
    paras.forEach(function (p) { xml += pwParagrafoXml(p); paragrafos++; });
    xml += figurasXml();
  });
  var pgW = paginas.length && paginas[0].largura ? Math.round(paginas[0].largura * 20) : 11906;
  var pgH = paginas.length && paginas[0].altura ? Math.round(paginas[0].altura * 20) : 16838;
  var doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>'
    + xml + '<w:sectPr><w:pgSz w:w="' + pgW + '" w:h="' + pgH + '"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>';
  var zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' + (midias.length ? '<Default Extension="jpg" ContentType="image/jpeg"/>' : '') + '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml', doc);
  zip.file('word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' + midias.map(function (m, i) { return '<Relationship Id="rIdImg' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/imagem' + (i + 1) + '.jpg"/>'; }).join('') + '</Relationships>');
  midias.forEach(function (m, i) { zip.file('word/media/imagem' + (i + 1) + '.jpg', m.bytes); });
  zip.file('word/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial" w:eastAsia="Arial"/><w:sz w:val="' + Math.max(16, Math.min(40, Math.round(corpoMed * 2))) + '"/><w:lang w:val="pt-BR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>');
  zip.file('docProps/core.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>' + pwXml(nome || 'documento') + '</dc:title></cp:coreProperties>');
  var bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  return { bytes: bytes, paragrafos: paragrafos, semTexto: semTexto, giradas: giradas, imagens: midias.length };
}

// ------------------------------------------------------------------ Word -> PDF
function pwDesxml(s) {
  return String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, function (m, h) { return String.fromCharCode(parseInt(h, 16)); })
    .replace(/&#(\d+);/g, function (m, d) { return String.fromCharCode(parseInt(d, 10)); })
    .replace(/&amp;/g, '&');
}

function pwAtrib(tag, nome) {
  var m = new RegExp('(?:^|[\\s:<])' + nome + '="([^"]*)"').exec(tag);
  return m ? pwDesxml(m[1]) : null;
}

// Lê um <w:p>: runs (texto + negrito/itálico + tamanho), imagens e quebras de página.
function pwLerParagrafo(xml, imagens) {
  var ppr = (/<w:pPr>([\s\S]*?)<\/w:pPr>/.exec(xml) || [0, ''])[1];
  var estilo = (/<w:pStyle\b[^>]*>/.exec(ppr) || [''])[0], est = pwAtrib(estilo, 'w:val') || '';
  var jc = pwAtrib((/<w:jc\b[^>]*>/.exec(ppr) || [''])[0], 'w:val') || '';
  var lista = /<w:numPr>/.test(ppr);
  var ind = (/<w:ind\b[^>]*>/.exec(ppr) || [''])[0], esq = Number(pwAtrib(ind, 'w:left') || pwAtrib(ind, 'w:start') || 0) || 0;
  var titulo = /^(heading|t[ií]tulo|title)/i.test(est);
  var p = { runs: [], alinhar: jc === 'center' ? 'c' : (jc === 'right' || jc === 'end' ? 'd' : 'e'), lista: lista, recuo: esq / 20, titulo: titulo, quebraAntes: /<w:pageBreakBefore\b/.test(ppr), imagens: [], quebraDepois: false };
  var corpo = xml.replace(/<w:pPr>[\s\S]*?<\/w:pPr>/, '');
  var re = /<w:r\b[^>]*>([\s\S]*?)<\/w:r>|<w:r\b[^>]*\/>/g, m;
  while ((m = re.exec(corpo))) {
    var r = m[1] || '', rpr = (/<w:rPr>([\s\S]*?)<\/w:rPr>/.exec(r) || [0, ''])[1];
    var neg = /<w:b\b(?![a-zA-Z])(?![^>]*w:val="(?:0|false)")[^>]*\/?>/.test(rpr), ita = /<w:i\b(?![a-zA-Z])(?![^>]*w:val="(?:0|false)")[^>]*\/?>/.test(rpr);
    var sz = Number(pwAtrib((/<w:sz\b[^>]*>/.exec(rpr) || [''])[0], 'w:val') || 0) / 2;
    var corte = r.replace(/<w:rPr>[\s\S]*?<\/w:rPr>/, ''), tok = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:tab\s*\/>|<w:br\b[^>]*\/?>|<a:blip\b[^>]*>|<wp:extent\b[^>]*>/g, t;
    var ext = null;
    while ((t = tok.exec(corte))) {
      var s = t[0];
      if (/^<w:t\b/.test(s)) p.runs.push({ t: pwDesxml(t[1]), b: neg || titulo, i: ita, sz: sz || 0 });
      else if (/^<w:tab/.test(s)) p.runs.push({ t: '    ', b: false, i: false, sz: sz || 0 });
      else if (/^<w:br/.test(s)) {
        if (/w:type="page"/.test(s)) { p.runs.push({ quebra: true }); } else p.runs.push({ t: '\n', b: false, i: false, sz: sz || 0 });
      } else if (/^<wp:extent/.test(s)) {
        ext = { w: Number(pwAtrib(s, 'cx') || 0) / 12700, h: Number(pwAtrib(s, 'cy') || 0) / 12700 };
      } else if (/^<a:blip/.test(s)) {
        var id = pwAtrib(s, 'r:embed');
        if (id && imagens[id]) p.runs.push({ img: imagens[id], ext: ext });
      }
    }
  }
  return p;
}

function pwLerTabela(xml, imagens) {
  var linhas = [], rr = /<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g, m;
  while ((m = rr.exec(xml))) {
    var cel = [], rc = /<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/g, c;
    while ((c = rc.exec(m[1]))) {
      var ps = [], rp = /<w:p\b[^>]*>[\s\S]*?<\/w:p>/g, q;
      while ((q = rp.exec(c[1]))) ps.push(pwLerParagrafo(q[0], imagens));
      cel.push(ps);
    }
    if (cel.length) linhas.push(cel);
  }
  return { tabela: linhas };
}

export async function docxParaPdf(deps, bytes) {
  var JSZip = deps && deps.JSZip, L = deps && deps.PDFLib;
  if (!JSZip || !L) throw pwErro('As bibliotecas que leem Word e montam PDF não estão disponíveis neste aparelho agora. Tente de novo com a internet ligada.');
  if (bytes.length > 4 && bytes[0] === 0xD0 && bytes[1] === 0xCF && bytes[2] === 0x11 && bytes[3] === 0xE0) {
    throw pwErro('Este é um .doc antigo. Abra no Word, use "Salvar como" .docx e anexe de novo.');
  }
  if (!(bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4B)) throw pwErro('Este arquivo não parece um Word (.docx). Anexe um documento do Word em .docx.');
  var zip;
  try { zip = await JSZip.loadAsync(bytes); } catch (e) { throw pwErro('Não consegui abrir este arquivo Word (.docx danificado?).'); }
  var entrada = zip.file('word/document.xml');
  if (!entrada) throw pwErro('Este arquivo não parece um Word (.docx): falta o texto do documento.');
  var xml = await entrada.async('string'), avisos = [];

  // imagens: rId -> bytes (só PNG e JPG)
  var imagens = {}, relArq = zip.file('word/_rels/document.xml.rels'), semImg = 0;
  if (relArq) {
    var rels = await relArq.async('string'), rm, rre = /<Relationship\b[^>]*>/g;
    while ((rm = rre.exec(rels))) {
      var id = pwAtrib(rm[0], 'Id'), alvo = pwAtrib(rm[0], 'Target') || '';
      if (!id || !/\/image$/.test(pwAtrib(rm[0], 'Type') || '')) continue;
      var caminho = alvo.charAt(0) === '/' ? alvo.slice(1) : 'word/' + alvo;
      var f = zip.file(caminho);
      if (!f || !/\.(png|jpe?g)$/i.test(caminho)) { semImg++; continue; }
      imagens[id] = { bytes: await f.async('uint8array'), png: /\.png$/i.test(caminho) };
    }
  }
  if (semImg) avisos.push(semImg + ' imagem(ns) em formato que não leio (só PNG e JPG) ficaram de fora.');

  var corpoXml = (/<w:body>([\s\S]*)<\/w:body>/.exec(xml) || [0, xml])[1];
  var blocos = [], re = /<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>|<w:p\b[^>]*>[\s\S]*?<\/w:p>|<w:p\b[^>]*\/>/g, b;
  while ((b = re.exec(corpoXml))) {
    if (/^<w:tbl/.test(b[0])) blocos.push(pwLerTabela(b[0], imagens));
    else blocos.push(pwLerParagrafo(b[0], imagens));
  }

  var doc = await L.PDFDocument.create();
  var F = {
    n: await doc.embedFont(L.StandardFonts.Helvetica), b: await doc.embedFont(L.StandardFonts.HelveticaBold),
    i: await doc.embedFont(L.StandardFonts.HelveticaOblique), bi: await doc.embedFont(L.StandardFonts.HelveticaBoldOblique)
  };
  var cache = {}, trocados = 0;
  function limpar(t) {
    return String(t).split('').map(function (ch) {
      if (cache[ch] === undefined) { try { F.n.widthOfTextAtSize(ch, 1); cache[ch] = ch; } catch (e) { cache[ch] = '?'; } }
      if (cache[ch] === '?' && ch !== '?') trocados++;
      return cache[ch];
    }).join('');
  }
  function fonte(r) { return r.b && r.i ? F.bi : (r.b ? F.b : (r.i ? F.i : F.n)); }

  var W = 595.28, H = 841.89, M = 56, LARG = W - 2 * M, pagina = null, y = 0;
  function novaPagina() { pagina = doc.addPage([W, H]); y = H - M; }
  novaPagina();
  var primeiroDaPagina = true;

  // quebra um parágrafo em linhas de palavras com a fonte de cada trecho
  function quebrar(runs, tamBase, largura) {
    var palavras = [];
    runs.forEach(function (r) {
      if (r.t === undefined) return;
      var tam = r.sz || tamBase, partes = limpar(r.t).split(/(\n|\s+)/);
      partes.forEach(function (s) {
        if (s === '') return;
        if (s === '\n') palavras.push({ nl: true });
        else if (/^\s+$/.test(s)) palavras.push({ esp: true, r: r, tam: tam });
        else palavras.push({ s: s, r: r, tam: tam });
      });
    });
    var linhas = [], atual = { seg: [], w: 0, tam: tamBase };
    function empurrar() { linhas.push(atual); atual = { seg: [], w: 0, tam: tamBase }; }
    palavras.forEach(function (p) {
      if (p.nl) { empurrar(); return; }
      var txt = p.esp ? ' ' : p.s, w = fonte(p.r).widthOfTextAtSize(txt, p.tam);
      if (p.esp) { if (!atual.seg.length) return; }
      else if (atual.w + w > largura && atual.seg.length) {
        while (atual.seg.length && atual.seg[atual.seg.length - 1].esp) { atual.w -= atual.seg.pop().w; }
        empurrar();
      }
      atual.seg.push({ s: txt, f: fonte(p.r), tam: p.tam, w: w, esp: !!p.esp });
      atual.w += w;
      if (p.tam > atual.tam) atual.tam = p.tam;
    });
    while (atual.seg.length && atual.seg[atual.seg.length - 1].esp) { atual.w -= atual.seg.pop().w; }
    linhas.push(atual);
    return linhas;
  }

  function desenharLinha(l, x0, largura, alinhar) {
    var x = x0;
    if (alinhar === 'c') x = x0 + (largura - l.w) / 2; else if (alinhar === 'd') x = x0 + largura - l.w;
    var i = 0;
    while (i < l.seg.length) {
      var f = l.seg[i].f, tam = l.seg[i].tam, s = '', w = 0;
      while (i < l.seg.length && l.seg[i].f === f && l.seg[i].tam === tam) { s += l.seg[i].s; w += l.seg[i].w; i++; }
      if (s.trim()) pagina.drawText(s, { x: x, y: y, size: tam, font: f });
      x += w;
    }
  }

  async function desenharImagem(img, ext) {
    var im;
    try { im = img.png ? await doc.embedPng(img.bytes) : await doc.embedJpg(img.bytes); } catch (e) { avisos.push('Uma imagem não pôde ser lida e ficou de fora.'); return; }
    var w = ext && ext.w > 0 ? ext.w : im.width * 0.75, h = ext && ext.h > 0 ? ext.h : im.height * 0.75;
    var esc = Math.min(1, LARG / w, (H - 2 * M) / h);
    w *= esc; h *= esc;
    if (y - h < M) novaPagina();
    pagina.drawImage(im, { x: M, y: y - h, width: w, height: h });
    y -= h + 8;
    primeiroDaPagina = false;
  }

  async function paragrafo(p, largura, x0, tamBase) {
    if (p.quebraAntes && !primeiroDaPagina) { novaPagina(); primeiroDaPagina = true; }
    var tam = p.titulo ? tamBase * 1.4 : tamBase;
    var runs = p.runs.filter(function (r) { return !r.quebra && !r.img; });
    var temTexto = runs.some(function (r) { return r.t && r.t.trim(); });
    if (p.lista && temTexto) runs = [{ t: '- ', b: false, i: false, sz: 0 }].concat(runs);
    var rec = Math.max(0, Math.min(p.recuo || 0, LARG / 2)) + (p.lista ? 12 : 0);
    var linhas = quebrar(runs, tam, largura - rec);
    if (!temTexto) { y -= tam * 0.6; if (y < M) { novaPagina(); } }
    else {
      for (var i = 0; i < linhas.length; i++) {
        var alt = (linhas[i].tam || tam) * 1.3;
        if (y - alt < M) { novaPagina(); }
        y -= alt * 0.85;
        desenharLinha(linhas[i], x0 + rec, largura - rec, p.alinhar);
        y -= alt * 0.15;
        primeiroDaPagina = false;
      }
      y -= tam * 0.35;
    }
    for (var k = 0; k < p.runs.length; k++) {
      var r = p.runs[k];
      if (r.img) await desenharImagem(r.img, r.ext);
      if (r.quebra) { novaPagina(); primeiroDaPagina = true; }
    }
  }

  var temTabela = false, tabelaGrande = false;
  for (var bi = 0; bi < blocos.length; bi++) {
    var bl = blocos[bi];
    if (!bl.tabela) { await paragrafo(bl, LARG, M, 11); continue; }
    temTabela = true;
    var cols = 0;
    bl.tabela.forEach(function (ln) { if (ln.length > cols) cols = ln.length; });
    if (!cols) continue;
    if (cols > 8) tabelaGrande = true;
    var cw = LARG / cols;
    for (var ri = 0; ri < bl.tabela.length; ri++) {
      var ln = bl.tabela[ri], conj = [], alt = 0;
      ln.forEach(function (celula) {
        var runs = [];
        celula.forEach(function (cp, ix) { if (ix > 0) runs.push({ t: '\n', b: false, i: false, sz: 0 }); cp.runs.forEach(function (r) { if (r.t !== undefined) runs.push(r); }); });
        var ls = quebrar(runs, 9.5, cw - 8), h = 0;
        ls.forEach(function (x) { h += (x.tam || 9.5) * 1.25; });
        conj.push(ls); if (h > alt) alt = h;
      });
      alt += 8;
      if (y - alt < M) novaPagina();
      for (var ci = 0; ci < cols; ci++) {
        pagina.drawRectangle({ x: M + ci * cw, y: y - alt, width: cw, height: alt, borderColor: L.rgb(0.55, 0.55, 0.55), borderWidth: 0.6 });
        var yy = y - 4;
        (conj[ci] || []).forEach(function (x) {
          var h2 = (x.tam || 9.5) * 1.25, guardar = y;
          yy -= h2 * 0.85; y = yy; desenharLinha(x, M + ci * cw + 4, cw - 8, 'e'); y = guardar; yy -= h2 * 0.15;
        });
      }
      y -= alt;
      primeiroDaPagina = false;
    }
    y -= 8;
  }
  if (temTabela) avisos.push('As tabelas ficaram com colunas de larguras iguais e sem mesclagem de células.' + (tabelaGrande ? ' Tabela com muitas colunas pode ficar apertada.' : ''));
  if (trocados) avisos.push('Alguns caracteres que a fonte Helvetica não tem foram trocados por "?".');

  doc.setCreator('Paulus');
  var saida = new Uint8Array(await doc.save());
  return { bytes: saida, paginas: doc.getPageCount(), avisos: avisos };
}

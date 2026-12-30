// Leitura de documentos anexados, NO APARELHO (o arquivo não sobe para lugar nenhum; só trechos escolhidos vão à IA, veja shared/documento.mjs).
// Lê localmente PDF, Office, OpenDocument, tabelas e texto; imagens comuns são reduzidas NO APARELHO (JPEG; o redesenho apaga EXIF/GPS).
// Só trechos de texto escolhidos, fotos reduzidas e páginas de PDF escaneadas seguem ao Worker/IA conforme avisos e confirmações da interface.
// A visão (worker/visao.mjs) só recebe imagens quando o console decide encaminhá-las; este arquivo prepara o conteúdo localmente.
(function () {
  'use strict';
  var MAX_BYTES = 25 * 1024 * 1024, MAX_PAGINAS = 80, MAX_PAGINAS_OCR = 5, MAX_CHARS = 600000,
      // Tabelas (CSV, TSV, XLSX, ODS) podem ser grandes: ficam inteiras no aparelho (as contas são locais). Só o trecho inicial vai à IA (shared/documento.mjs).
      MAX_CHARS_TAB = 26 * 1024 * 1024, MAX_LINHAS_TAB = 1048576, TABELA = { csv: 1, tsv: 1, xlsx: 1, xls: 1, ods: 1 };
  var TEXTO = { txt: 1, md: 1, csv: 1, tsv: 1, json: 1, xml: 1, html: 1, htm: 1, rtf: 1 };
  var PACOTE = { docx: 1, xlsx: 1, xls: 1, pptx: 1, odt: 1, ods: 1, odp: 1 };
  var AQUI = (document.currentScript && document.currentScript.src) || '', leitorXls = null;   // o leitor local de planilhas (xlsx.bundle.js) vem da mesma pasta deste arquivo
  var cortadoTab = false;   // a leitura de planilha parou no limite de linhas ou de tamanho
  var cache = typeof WeakMap === 'function' ? new WeakMap() : null, leitor = null;
  function ext(f) { var m = /\.([a-z0-9]+)$/i.exec((f && f.name) || ''); return m ? m[1].toLowerCase() : ''; }
  function ehImagem(f) { var e = ext(f), t = (f && f.type || '').toLowerCase(); return /^image\/(jpeg|png|webp|gif|bmp|avif|heic|heif)$/.test(t) || /^(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/.test(e); }
  function legivel(f) { var e = ext(f); return !!(TEXTO[e] || PACOTE[e] || e === 'pdf'); }
  function decodificarXml(s) {
    return String(s).replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/gi, function (m, e) {
      var n = e.toLowerCase(); if (n === 'amp') return '&'; if (n === 'lt') return '<'; if (n === 'gt') return '>'; if (n === 'quot') return '"'; if (n === 'apos') return "'";
      var c = n.slice(0, 2) === '#x' ? parseInt(n.slice(2), 16) : parseInt(n.slice(1), 10);
      return Number.isFinite(c) && c >= 0 && c <= 0x10ffff && !(c >= 0xd800 && c <= 0xdfff) ? String.fromCodePoint(c) : m;
    });
  }
  function limparXmlTexto(s) {
    return decodificarXml(String(s).replace(/<w:tab\s*\/?\s*>|<a:tab\s*\/?\s*>|<text:tab\s*\/?\s*>/gi, '\t')
      .replace(/<w:br\b[^>]*\/?\s*>|<a:br\b[^>]*\/?\s*>|<text:line-break\b[^>]*\/?\s*>/gi, '\n')
      .replace(/<text:s\b([^>]*)\/?\s*>/gi, function (_m, a) { var x = /text:c="(\d+)"/.exec(a); return ' '.repeat(Math.min(100, x ? Number(x[1]) : 1)); })
      .replace(/<\/w:p\s*>|<\/text:(?:p|h)\s*>|<\/a:p\s*>/gi, '\n').replace(/<[^>]*>/g, ''));
  }
  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }
  function inflar(bytes) {
    var ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter();
    w.write(bytes).catch(function () { /* o erro aparece na leitura */ }); w.close().catch(function () { /* idem */ });
    return new Response(ds.readable).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  function docx(buf) {
    var b = new Uint8Array(buf), fim = -1, i;
    for (i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { fim = i; break; }
    if (fim < 0) return Promise.reject(new Error('zip'));
    var n = u16(b, fim + 10), p = u32(b, fim + 16), ent = null, k;
    for (k = 0; k < n; k++) {
      if (u32(b, p) !== 0x02014b50) break;
      var nl = u16(b, p + 28), el = u16(b, p + 30), cl = u16(b, p + 32);
      if (new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl)) === 'word/document.xml') { ent = { met: u16(b, p + 10), tc: u32(b, p + 20), lo: u32(b, p + 42) }; break; }
      p += 46 + nl + el + cl;
    }
    if (!ent) return Promise.reject(new Error('sem texto'));
    var ini = ent.lo + 30 + u16(b, ent.lo + 26) + u16(b, ent.lo + 28), dados = b.subarray(ini, ini + ent.tc);
    return (ent.met === 8 ? inflar(dados) : Promise.resolve(dados)).then(function (x) { return limparXmlTexto(new TextDecoder().decode(x)); });
  }
  function abrirZip(buf) {
    var b = new Uint8Array(buf), fim = -1, i;
    for (i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { fim = i; break; }
    if (fim < 0) return Promise.reject(new Error('xlsx-zip'));
    var n = u16(b, fim + 10), p = u32(b, fim + 16), mapa = Object.create(null), k;
    for (k = 0; k < n; k++) {
      if (u32(b, p) !== 0x02014b50) break;
      var nl = u16(b, p + 28), el = u16(b, p + 30), cl = u16(b, p + 32), nome = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl));
      mapa[nome] = { met: u16(b, p + 10), tc: u32(b, p + 20), lo: u32(b, p + 42) };
      p += 46 + nl + el + cl;
    }
    var ler = function (nome) {
      var e = mapa[nome]; if (!e) return Promise.resolve('');
      var ini = e.lo + 30 + u16(b, e.lo + 26) + u16(b, e.lo + 28), dados = b.subarray(ini, ini + e.tc);
      return (e.met === 8 ? inflar(dados) : Promise.resolve(dados)).then(function (x) { return new TextDecoder().decode(x); });
    };
    ler.listar = function (prefixo) { return Object.keys(mapa).filter(function (nome) { return nome.indexOf(prefixo) === 0; }); };
    return ler;
  }
  function xlsx(buf) {
    var ler = abrirZip(buf), esc = function (s) { return String(s).replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/gi, function (m, e) { var n = e.toLowerCase(); if (n === 'amp') return '&'; if (n === 'lt') return '<'; if (n === 'gt') return '>'; if (n === 'quot') return '"'; if (n === 'apos') return "'"; var c = n.slice(0, 2) === '#x' ? parseInt(n.slice(2), 16) : parseInt(n.slice(1), 10); return Number.isFinite(c) && c >= 0 && c <= 0x10ffff && !(c >= 0xd800 && c <= 0xdfff) ? String.fromCodePoint(c) : m; }); };
    var attr = function (s, n) { var re = new RegExp('(?:^|\\s)' + n.replace(':', '\\:') + '="([^"]*)"'); var m = re.exec(s); return m ? m[1] : ''; };
    var limpar = function (s) { return esc(String(s || '').replace(/<[^>]*>/g, '')).replace(/\r?\n/g, ' ').trim(); };
    return Promise.all([ler('xl/workbook.xml'), ler('xl/_rels/workbook.xml.rels'), ler('xl/sharedStrings.xml')]).then(function (base) {
      var wb = base[0], rels = base[1], ss = base[2];
      var strings = [], sm = /<si\b[^>]*>([\s\S]*?)<\/si>/gi, si;
      while ((si = sm.exec(ss))) { var partes = [], tm = /<t\b[^>]*>([\s\S]*?)<\/t>/gi, tt; while ((tt = tm.exec(si[1]))) partes.push(esc(tt[1])); strings.push(partes.join('')); }
      function alvoDe(rid) {
        var destino = '';
        if (rid) { var rr = /<Relationship\b[^>]*\/?\s*>/gi, m; while ((m = rr.exec(rels))) if (attr(m[0], 'Id') === rid) { destino = attr(m[0], 'Target'); break; } }
        return destino;
      }
      function caminhoDe(destino) { return destino.charAt(0) === '/' ? destino.slice(1) : (destino.indexOf('xl/') === 0 ? destino : 'xl/' + destino.replace(/^\.\//, '')); }
      // abas visíveis (até 30), na ordem do arquivo; sem lista, cai na folha 1 como antes
      var abas = [], re = /<sheet\b([^>]*)\/?\s*>/gi, sh;
      while ((sh = re.exec(wb)) && abas.length < 30) {
        if (/^(hidden|veryHidden)$/i.test(attr(sh[1], 'state'))) continue;
        abas.push({ nome: esc(attr(sh[1], 'name')) || ('Aba ' + (abas.length + 1)), destino: alvoDe(attr(sh[1], 'r:id')) });
      }
      if (!abas.length) abas.push({ nome: 'Aba 1', destino: '' });
      function folhaTexto(xml) {
        var linhas = [], rm = /<row\b[^>]*>([\s\S]*?)<\/row>/gi, row;
        function indiceCol(ref) { var letras = (/^[A-Z]+/i.exec(ref) || ['A'])[0].toUpperCase(), n = 0; for (var z = 0; z < letras.length; z++) n = n * 26 + letras.charCodeAt(z) - 64; return n - 1; }
        function fuga(v) { v = String(v == null ? '' : v).replace(/[\r\n]+/g, ' '); return /[\t"]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
        var chars = 0;
        while ((row = rm.exec(xml)) && linhas.length < MAX_LINHAS_TAB) {
          var celulas = [], cm = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/gi, c;
          while ((c = cm.exec(row[1]))) {
            var ref = attr(c[1], 'r'), tipo = attr(c[1], 't'), mi = /<v\b[^>]*>([\s\S]*?)<\/v>/i.exec(c[2] || ''), valor = mi ? limpar(mi[1]) : '';
            if (tipo === 's') valor = strings[Number(valor)] || '';
            else if (tipo === 'inlineStr') { var its = [], im = /<t\b[^>]*>([\s\S]*?)<\/t>/gi, it; while ((it = im.exec(c[2] || ''))) its.push(esc(it[1])); valor = its.join(''); }
            else valor = esc(valor);
            celulas[indiceCol(ref)] = valor;
          }
          var lin = (celulas.length ? celulas : ['']).map(fuga).join('\t'); linhas.push(lin); chars += lin.length + 1;
          if (chars > MAX_CHARS_TAB) break;
        }
        if (row) cortadoTab = true;
        return linhas.join('\n');
      }
      return Promise.all(abas.map(function (ab, i) {
        return ler(caminhoDe(ab.destino || ('worksheets/sheet' + (i + 1) + '.xml'))).then(function (xml) { return { nome: ab.nome, texto: xml ? folhaTexto(xml) : '' }; });
      })).then(function (fs) {
        var cheias = fs.filter(function (f) { return f.texto.replace(/\s/g, '').length > 0; });
        if (!cheias.length) { if (!fs.some(function (f) { return f.texto !== ''; }) && abas.length === 1 && !fs[0].texto) throw new Error('xlsx-folha'); throw new Error('xlsx-vazio'); }
        // o texto padrão continua sendo o da primeira aba com conteúdo; as outras ficam em "folhas" para quem quiser escolher
        return cheias.length > 1 ? { texto: cheias[0].texto, folhas: cheias.slice(0, 30) } : cheias[0].texto;
      });
    });
  }
  // .xls antigo (BIFF): lido no aparelho pelo leitor local de planilhas (xlsx.bundle.js), carregado só quando aparece um .xls
  function carregarLeitorXls() {
    if (typeof window !== 'undefined' && window.XLSX) return Promise.resolve(window.XLSX);
    if (leitorXls) return leitorXls;
    leitorXls = new Promise(function (ok, falha) {
      var sc = document.createElement('script');
      sc.src = AQUI ? AQUI.replace(/[^\/]*(\?.*)?$/, 'xlsx.bundle.js') : 'xlsx.bundle.js';
      sc.onload = function () { window.XLSX ? ok(window.XLSX) : falha(new Error('xls-leitor')); };
      sc.onerror = function () { falha(new Error('xls-leitor')); };
      document.head.appendChild(sc);
    }).catch(function (er) { leitorXls = null; throw er; });
    return leitorXls;
  }
  function xls(buf) {
    return carregarLeitorXls().then(function (X) {
      var wb = X.read(buf, { type: 'array', cellDates: false, raw: true }), info = (wb.Workbook && wb.Workbook.Sheets) || [], fs = [], chars = 0;
      function fuga(v) { v = String(v == null ? '' : v).replace(/[\r\n]+/g, ' '); return /[\t"]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
      wb.SheetNames.forEach(function (nome, i) {
        if (fs.length >= 30 || (info[i] && info[i].Hidden)) return;
        var linhas = X.utils.sheet_to_json(wb.Sheets[nome], { header: 1, defval: '', raw: true, blankrows: true }), out = [];
        for (var k = 0; k < linhas.length && out.length < MAX_LINHAS_TAB; k++) {
          var lin = linhas[k].map(fuga).join('\t'); out.push(lin); chars += lin.length + 1;
          if (chars > MAX_CHARS_TAB) { cortadoTab = true; break; }
        }
        if (out.length < linhas.length) cortadoTab = true;
        fs.push({ nome: nome || ('Aba ' + (fs.length + 1)), texto: out.join('\n').replace(/^(\t*\n)+/, '').replace(/(\n\t*)+$/, '') });
      });
      var cheias = fs.filter(function (f) { return f.texto.replace(/\s/g, '').length > 0; });
      if (!cheias.length) throw new Error('xls-vazio');
      return cheias.length > 1 ? { texto: cheias[0].texto, folhas: cheias.slice(0, 30) } : cheias[0].texto;
    });
  }
  function pptx(buf) {
    var ler = abrirZip(buf), slides = ler.listar('ppt/slides/slide').filter(function (n) { return /\/slide\d+\.xml$/.test(n); });
    slides.sort(function (a, b) { return Number(/slide(\d+)/.exec(a)[1]) - Number(/slide(\d+)/.exec(b)[1]); });
    if (!slides.length) return Promise.reject(new Error('pptx-sem-slides'));
    return Promise.all(slides.map(function (nome, i) { return ler(nome).then(function (xml) { return 'Slide ' + (i + 1) + ':\n' + limparXmlTexto(xml); }); })).then(function (s) { return s.join('\n\n'); });
  }
  function odf(buf, formato) {
    var ler = abrirZip(buf);
    if (formato === 'ods') return ler('content.xml').then(function (xml) {
      var tabela = /<table:table\b[^>]*>([\s\S]*?)<\/table:table>/i.exec(xml), corpo = tabela && tabela[1];
      if (!corpo) throw new Error('ods-sem-folha');
      var linhas = [], rm = /<table:table-row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/table:table-row>)/gi, row;
      function attr(s, n) { var re = new RegExp('(?:^|\\s)' + n.replace(':', '\\:') + '="([^"]*)"'); var m = re.exec(s); return m ? m[1] : ''; }
      function fuga(v) { v = String(v == null ? '' : v).replace(/[\r\n]+/g, ' '); return /[\t"]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
      var chars = 0;
      while ((row = rm.exec(corpo)) && linhas.length < MAX_LINHAS_TAB) {
        var cells = [], cm = /<table:(?:table-cell|covered-table-cell)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/table:(?:table-cell|covered-table-cell)>)/gi, c, col = 0;
        while ((c = cm.exec(row[2] || '')) && col < 512) {
          var inn = c[2] || '', p = /<text:(?:p|h)\b[^>]*>([\s\S]*?)<\/text:(?:p|h)>/gi, m, pars = [];
          while ((m = p.exec(inn))) pars.push(limparXmlTexto(m[1]).trim());
          var valor = pars.filter(Boolean).join(' ');
          if (!valor) valor = attr(c[1], 'office:date-value') || attr(c[1], 'office:value') || attr(c[1], 'office:string-value');
          var rep = Math.min(512 - col, Math.max(1, Number(attr(c[1], 'table:number-columns-repeated')) || 1));
          for (var z = 0; z < rep; z++) cells[col++] = fuga(valor);
        }
        var linha = cells.join('\t'), repetir = Math.min(MAX_LINHAS_TAB - linhas.length, Math.max(1, Number(attr(row[1], 'table:number-rows-repeated')) || 1));
        for (var r = 0; r < repetir; r++) { linhas.push(linha); chars += linha.length + 1; }
        if (chars > MAX_CHARS_TAB) break;
      }
      if (row) cortadoTab = true;
      if (!linhas.length) throw new Error('ods-vazio');
      return linhas.join('\n');
    });
    return ler('content.xml').then(function (xml) {
      if (!xml) throw new Error('odf-sem-texto');
      if (formato === 'odp') {
        var paginas = [], dm = /<draw:page\b[^>]*>([\s\S]*?)<\/draw:page>/gi, d;
        while ((d = dm.exec(xml))) paginas.push(limparXmlTexto(d[1]).trim());
        return paginas.map(function (s, i) { return 'Slide ' + (i + 1) + ':\n' + s; }).join('\n\n');
      }
      var pm = /<text:(?:p|h)\b[^>]*>([\s\S]*?)<\/text:(?:p|h)>/gi, p, ps = [];
      while ((p = pm.exec(xml))) ps.push(limparXmlTexto(p[1]).trim());
      return ps.join('\n');
    });
  }
  function textoOutro(s, formato) {
    s = String(s || '');
    if (formato === 'csv' || formato === 'tsv') return s.replace(/^\uFEFF/, '').trim();   // tabela: nada de tirar "<...>" nem juntar tabs
    if (formato === 'json') { try { return JSON.stringify(JSON.parse(s), null, 2); } catch (e) { return s; } }
    if (formato === 'rtf') return s.replace(/\\'[0-9a-f]{2}/gi, function (m) { return String.fromCharCode(parseInt(m.slice(2), 16)); })
      .replace(/\\u(-?\d+)\??/g, function (_m, n) { var c = Number(n); return String.fromCharCode(c < 0 ? c + 65536 : c); })
      .replace(/\\(?:par|line|row|page)\b-?\d* ?/gi, '\n').replace(/\\tab\b ?/gi, '\t').replace(/\{\\\*[^{}]*\}/g, '')
      .replace(/\\[a-zA-Z]+-?\d* ?/g, '').replace(/\\([{}\\])/g, '$1').replace(/[{}]/g, '').trim();
    if (formato === 'html' || formato === 'htm') s = s.replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ').replace(/<(?:br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section|\/article)\b[^>]*>/gi, '\n');
    else if (formato === 'xml') s = s.replace(/></g, '>\n<');
    return decodificarXml(s.replace(/<[^>]*>/g, ' ')).replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();
  }
  function carregarLeitor() {
    if (!leitor) leitor = import('./pdf.min.mjs').then(function (m) { m.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', document.baseURI).href; return m; })
      .catch(function () { leitor = null; throw new Error('LEITOR'); });
    return leitor;
  }
  function pdf(buf) {
    return carregarLeitor().then(function (lib) { return lib.getDocument({ wasmUrl: String((lib.GlobalWorkerOptions || {}).workerSrc || '').replace(/[^\/]*$/, 'pdfjs-wasm/') || undefined, data: new Uint8Array(buf) }).promise; }).then(function (doc) {
      var n = Math.min(doc.numPages, MAX_PAGINAS), paginasComTexto = [], paginasSemTexto = [], i = 1;
      function paginasEscaneadas(lista) {
        var total = Math.min(lista.length, MAX_PAGINAS_OCR), imagens = [], atual = 0;
        function renderizar(pg, lado) {
          var base = pg.getViewport({ scale: 1 }), escala = Math.min(1, lado / Math.max(base.width, base.height));
          var viewport = pg.getViewport({ scale: escala }), cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.ceil(viewport.width)); cv.height = Math.max(1, Math.ceil(viewport.height));
          var ctx = cv.getContext('2d');
          return pg.render({ canvasContext: ctx, viewport: viewport }).promise.then(function () {
            var dados = cv.toDataURL('image/jpeg', 0.78); cv.width = 1; cv.height = 1;
            return dados.length <= 1000000 || lado <= 480 ? dados : renderizar(pg, Math.max(480, Math.floor(lado * 0.75)));
          });
        }
        function proxImagem() {
          if (atual >= total) return Promise.resolve({ pdfEscaneado: true, nome: 'PDF escaneado', paginasTotal: lista.length, paginasArquivo: doc.numPages, imagens: imagens, texto: paginasComTexto.join('\n\n') });
          var numero = lista[atual++];
          return doc.getPage(numero).then(function (pg) { return renderizar(pg, 1280).then(function (dados) {
            if (!/^data:image\/jpeg;base64,/.test(dados) || dados.length > 1000000) throw new Error('imagem');
            imagens.push({ nome: 'Página ' + numero, dados: dados });
          }); }).then(proxImagem);
        }
        return proxImagem();
      }
      function prox() {
        if (i > n) {
          var texto = paginasComTexto.join('\n\n').trim();
          if (!paginasSemTexto.length) return Promise.resolve(texto);
          return paginasEscaneadas(paginasSemTexto);
        }
        var numero = i++;
        return doc.getPage(numero).then(function (pg) { return pg.getTextContent(); }).then(function (c) {
          var pagina = c.items.map(function (x) { return x.str + (x.hasEOL ? '\n' : ' '); }).join('').trim();
          if (pagina.length < 20) paginasSemTexto.push(numero); else paginasComTexto.push('Página ' + numero + ':\n' + pagina);
          return prox();
        });
      }
      return prox();
    });
  }
  // ---- qualquer outro formato: identificado NO APARELHO (nome, tipo, tamanho); o conteúdo nunca sobe -----------------------------------
  var ASSINATURAS = [
    ['%PDF', 'PDF'], ['\x89PNG', 'imagem PNG'], ['GIF8', 'imagem GIF'], ['\xff\xd8\xff', 'imagem JPEG'], ['RIFF', 'RIFF (WAV, WebP ou AVI)'], ['OggS', 'áudio/vídeo Ogg'], ['fLaC', 'áudio FLAC'], ['ID3', 'áudio MP3'],
    ['\x1aE\xdf\xa3', 'vídeo Matroska/WebM'], ['\xd0\xcf\x11\xe0', 'Office antigo (DOC, XLS, PPT) ou instalador MSI'], ['7z\xbc\xaf', 'arquivo compactado 7-Zip'], ['Rar!', 'arquivo compactado RAR'], ['\x1f\x8b', 'arquivo compactado GZIP'],
    ['MZ', 'programa executável do Windows'], ['\x7fELF', 'programa executável Linux'], ['SQLite format 3', 'banco de dados SQLite'], ['wOFF', 'fonte WOFF'], ['wOF2', 'fonte WOFF2'], ['\x00\x01\x00\x00', 'fonte TrueType']
  ];
  function tipoPorAssinatura(b) {
    var cab = ''; for (var i = 0; i < Math.min(16, b.length); i++) cab += String.fromCharCode(b[i]);
    if (cab.slice(4, 8) === 'ftyp') return 'vídeo/áudio MP4 ou MOV';
    for (var k = 0; k < ASSINATURAS.length; k++) if (cab.indexOf(ASSINATURAS[k][0]) === 0) return ASSINATURAS[k][1];
    if (b.length > 1 && b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return 'áudio MP3';
    return '';
  }
  function tamanhoLegivel(n) { return n < 1024 ? n + ' bytes' : n < 1048576 ? (n / 1024).toFixed(1).replace('.', ',') + ' KB' : (n / 1048576).toFixed(1).replace('.', ',') + ' MB'; }
  // Parece texto? (UTF-8 válido, sem bytes de controle). Serve para .py, .log, .yml, .sql, .ini, código-fonte etc.
  function pareceTexto(b) {
    if (!b.length) return false;
    var n = Math.min(b.length, 65536), ruim = 0, i;
    for (i = 0; i < n; i++) { var c = b[i]; if (c === 0) return false; if (c < 9 || (c > 13 && c < 32 && c !== 27)) ruim++; }
    if (ruim / n > 0.02) return false;
    try { new TextDecoder('utf-8', { fatal: true }).decode(b.subarray(0, n > 3 ? n - 3 : n)); return true; } catch (e) { return false; }
  }
  function listaZip(buf) {
    var ler = abrirZip(buf), nomes = ler.listar('');
    return Promise.resolve(nomes);
  }
  function outro(f) {
    var e = ext(f), base = f.name + (e ? '' : ' (sem extensão)'), tipo = f.type || '';
    return (f.slice ? f.slice(0, 2097152) : f).arrayBuffer().then(function (buf) {
      var b = new Uint8Array(buf), ident = tipoPorAssinatura(b);
      if (b.length > 3 && b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 || b[2] === 5)) {
        if (f.size > MAX_BYTES) return 'Arquivo compactado ou pacote (ZIP): ' + base + ', ' + tamanhoLegivel(f.size) + '. É grande demais para listar o conteúdo.';
        return f.arrayBuffer().then(listaZip).then(function (nomes) {
          var lista = nomes.slice(0, 200).join('\n');
          return 'Arquivo compactado ou pacote (ZIP): ' + base + ', ' + tamanhoLegivel(f.size) + '. Contém ' + nomes.length + ' item(ns):\n' + lista + (nomes.length > 200 ? '\n… e mais ' + (nomes.length - 200) : '');
        }).catch(function () { return 'Arquivo compactado (ZIP): ' + base + ', ' + tamanhoLegivel(f.size) + '. Não consegui listar o conteúdo.'; });
      }
      if (!ident && pareceTexto(b)) {
        return (f.size > 2097152 && f.slice ? f.slice(0, 2097152) : f).text().then(function (t) {
          return textoOutro(t, 'txt').slice(0, MAX_CHARS) + (f.size > 2097152 ? '\n[… arquivo de texto cortado nos primeiros 2 MB]' : '');
        });
      }
      var m = /^(audio|video|image|font|application|text)\//.exec(tipo);
      var que = ident || (m ? { audio: 'áudio', video: 'vídeo', image: 'imagem', font: 'fonte', application: 'arquivo de aplicativo', text: 'texto' }[m[1]] : 'arquivo binário');
      return 'Arquivo anexado: ' + base + '. Tipo: ' + que + (tipo ? ' (' + tipo + ')' : '') + '. Tamanho: ' + tamanhoLegivel(f.size) + '. O conteúdo não é lido como texto; ele fica neste aparelho e só nome, tipo e tamanho estão disponíveis para a conversa.';
    });
  }
  function aceita(f) { return !!f && typeof f.name === 'string'; }
  function uma(f) {
    if (cache && cache.has(f)) return cache.get(f);
    var e = ext(f), p; cortadoTab = false;
    if (ehImagem(f)) p = Promise.resolve({ erro: f.name + ': imagem anexada; use uma pergunta visual. Imagens não são lidas como texto.' });
    else if (!legivel(f)) { p = outro(f).then(function (t) { return { nome: f.name, texto: String(t).replace(/\u0000/g, '').trim() || f.name }; }).catch(function () { return { erro: f.name + ': não consegui abrir este arquivo.' }; }); if (cache) cache.set(f, p); return p; }
    else if (f.size > MAX_BYTES) p = Promise.resolve({ erro: f.name + ': maior que 25 MB.' });
    else p = (TEXTO[e] ? f.text().then(function (s) { return textoOutro(s, e); }) : f.arrayBuffer().then(function (b) {
      if (e === 'docx') return docx(b); if (e === 'xlsx') return xlsx(b); if (e === 'xls') return xls(b); if (e === 'pptx') return pptx(b);
      if (e === 'odt' || e === 'ods' || e === 'odp') return odf(b, e); return pdf(b);
    })).then(function (t) {
      if (t && typeof t === 'object' && Array.isArray(t.imagens)) return t;
      var folhas = t && typeof t === 'object' && Array.isArray(t.folhas) ? t.folhas : null;
      if (t && typeof t === 'object' && typeof t.texto === 'string') t = t.texto;
      var limite = TABELA[e] ? MAX_CHARS_TAB : MAX_CHARS, cortado = (TABELA[e] && cortadoTab) || String(t).length > limite;
      t = String(t).replace(/\u0000/g, '').replace(/[ \t]+\n/g, '\n').trim().slice(0, limite);
      if (cortado && TABELA[e]) { var ult = t.lastIndexOf('\n'); if (ult > 0 && t.length >= limite - 1) t = t.slice(0, ult); }   // não deixa meia linha no fim
      if (t.length < 40) return { erro: f.name + ': não achei texto nem consegui preparar páginas escaneadas para ler.' };
      var res = folhas ? { nome: f.name, texto: t, folhas: folhas } : { nome: f.name, texto: t };
      if (cortado && TABELA[e]) res.cortado = t.split('\n').length;
      return res;
    }).catch(function (er) {
      var m = er && er.message, nome = er && er.name;
      return { erro: m === 'LEITOR' ? 'Falta instalar o leitor de PDF do Paulus (veja docs/DOCUMENTOS.md).' : nome === 'PasswordException' ? f.name + ': o PDF tem senha.' : f.name + ': não consegui ler este arquivo.' };
    });
    if (cache) cache.set(f, p);
    return p;
  }
  // Lê até 3 arquivos e junta o texto: devolve { nome, texto } ou { erro }
  function ler(files) {
    var lista = Array.prototype.slice.call(files || [], 0, 3);
    return Promise.all(lista.map(uma)).then(function (rs) {
      var escaneado = rs.filter(function (r) { return r && Array.isArray(r.imagens); });
      if (escaneado.length) return escaneado.length === 1 ? escaneado[0] : { erro: 'Leia um PDF escaneado por vez.' };
      var ok = rs.filter(function (r) { return r.texto; });
      if (!ok.length) return rs[0] || { erro: 'Não há arquivo para ler.' };
      return { nome: ok.map(function (r) { return r.nome; }).join(', '), cortado: ok.length === 1 ? ok[0].cortado : undefined, folhas: ok.length === 1 ? ok[0].folhas : undefined, texto: ok.length === 1 ? ok[0].texto : ok.map(function (r) { return '=== ' + r.nome + ' ===\n' + r.texto; }).join('\n\n'), arquivos: ok.length > 1 ? ok.map(function (r) { return { nome: r.nome, texto: r.texto, folhas: r.folhas }; }) : undefined };
    });
  }

  // ---- foto: reduz e converte para JPEG no aparelho --------------------------------------------------------------------------------
  var IMG_LADO = 1280, IMG_MAX_B64 = 1000000, IMG_MAX_BYTES = 40 * 1024 * 1024;
  function abrirImagem(f) {
    function viaImg() {
      return new Promise(function (ok, no) {
        var u = URL.createObjectURL(f), im = new Image();
        im.onload = function () { URL.revokeObjectURL(u); ok(im); };
        im.onerror = function () { URL.revokeObjectURL(u); no(new Error('abrir')); };
        im.src = u;
      });
    }
    if (typeof createImageBitmap === 'function') return createImageBitmap(f, { imageOrientation: 'from-image' }).catch(viaImg);
    return viaImg();
  }
  // Desenha em canvas (fundo branco, para PNG com transparência) e baixa a qualidade/o tamanho até caber no limite do envio.
  function codificar(img, lado, tentativa) {
    var w = img.width || img.naturalWidth, h = img.height || img.naturalHeight;
    var esc = Math.min(1, lado / Math.max(w, h)), cw = Math.max(1, Math.round(w * esc)), ch = Math.max(1, Math.round(h * esc));
    var cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    var cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cw, ch); cx.drawImage(img, 0, 0, cw, ch);
    var q = 0.85, dados = cv.toDataURL('image/jpeg', q);
    while (dados.length > IMG_MAX_B64 && q > 0.45) { q -= 0.1; dados = cv.toDataURL('image/jpeg', q); }
    if (dados.length > IMG_MAX_B64 && tentativa < 4) return codificar(img, Math.round(lado * 0.8), tentativa + 1);
    return dados;
  }
  function imagem(f) {
    if (!f || !ehImagem(f)) return Promise.resolve({ erro: ((f && f.name) || 'arquivo') + ': imagem não compatível. Use JPG, PNG, WebP, GIF, BMP, AVIF ou HEIC/HEIF se o navegador conseguir abrir.' });
    if (f.size > IMG_MAX_BYTES) return Promise.resolve({ erro: f.name + ': a imagem é grande demais (mais de 40 MB).' });
    return abrirImagem(f).then(function (im) {
      var dados = codificar(im, IMG_LADO, 0);
      if (im && typeof im.close === 'function') im.close();
      if (!/^data:image\/jpeg;base64,/.test(dados) || dados.length > IMG_MAX_B64) return { erro: f.name + ': não consegui reduzir a imagem o bastante. Tente uma foto menor.' };
      return { nome: f.name, dados: dados };
    }).catch(function () {
      return { erro: f.name + ': este formato de imagem não abriu no navegador. Tente converter para JPG, PNG ou WebP.' };
    });
  }
  window.PaulusDocs = { ler: ler, legivel: legivel, aceita: aceita, ehImagem: ehImagem, imagem: imagem };
})();

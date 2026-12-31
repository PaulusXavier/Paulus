// Grava os grifos e notas do leitor DENTRO do PDF, como anotações comuns (abrem no Adobe, no Chrome e em outros leitores).
// Sem tela e sem rede. Só mexe no que é do Paulus (nome "paulus-<id>"); as anotações feitas em outros programas ficam como estão.
// Testado em tests/leitor-anotar.test.mjs.
(function (raiz) {
  'use strict';
  var CORES = { amarelo: [1, 0.86, 0.2], verde: [0.55, 0.88, 0.45], azul: [0.55, 0.78, 1], rosa: [1, 0.66, 0.8], roxo: [0.79, 0.68, 1], sublinhado: [0.85, 0.2, 0.2] };
  var PREFIXO = 'paulus-';

  function falha(codigo, texto) { var e = new Error(texto); e.code = codigo; return e; }

  // ponto em frações da página como aparece na tela (u para a direita, v para baixo) -> coordenada do PDF
  function ponto(u, v, c, giro) {
    var x1 = c.x + c.width, y1 = c.y + c.height;
    if (giro === 90) return [c.x + v * c.width, c.y + u * c.height];
    if (giro === 180) return [x1 - u * c.width, c.y + v * c.height];
    if (giro === 270) return [x1 - v * c.width, y1 - u * c.height];
    return [c.x + u * c.width, y1 - v * c.height];
  }
  // cantos na ordem que os leitores esperam: alto-esquerda, alto-direita, baixo-esquerda, baixo-direita
  function quadDoRet(r, caixa, giro) {
    return [].concat(ponto(r[0], r[1], caixa, giro), ponto(r[0] + r[2], r[1], caixa, giro), ponto(r[0], r[1] + r[3], caixa, giro), ponto(r[0] + r[2], r[1] + r[3], caixa, giro));
  }
  // a parte visível da página: a área de corte dentro da folha, como o leitor desenha
  function caixaVisivel(pg) {
    var m = pg.getMediaBox(), c = pg.getCropBox();
    var x = Math.max(m.x, c.x), y = Math.max(m.y, c.y), x1 = Math.min(m.x + m.width, c.x + c.width), y1 = Math.min(m.y + m.height, c.y + c.height);
    return x1 > x && y1 > y ? { x: x, y: y, width: x1 - x, height: y1 - y } : m;
  }

  // grifo guardado só pelo texto (feito no texto ajustável): acha onde ele está na página.
  // itens = getTextContent().items do pdf.js; vp = page.getViewport({ scale: 1 }); achar = N.acharTrecho
  function retsDoTexto(itens, trecho, vp, achar) {
    var todo = '', partes = [];
    (itens || []).forEach(function (it) {
      if (it.str) { partes.push({ ini: todo.length, fim: todo.length + it.str.length, it: it }); todo += it.str; }
      todo += it.hasEOL ? '\n' : '';
    });
    var onde = achar(todo, trecho);
    if (!onde) return [];
    return partes.filter(function (p) { return p.fim > onde.ini && p.ini < onde.fim; }).map(function (p) {
      var t = p.it.transform, n = p.fim - p.ini, a = Math.max(0, onde.ini - p.ini) / n, b = Math.min(n, onde.fim - p.ini) / n;
      var comp = Math.hypot(t[0], t[1]) || 1, dx = t[0] / comp, dy = t[1] / comp, alt = Math.hypot(t[2], t[3]) || p.it.height || 10, larg = p.it.width || 0;
      var cantos = [[a, -0.2], [b, -0.2], [a, 0.85], [b, 0.85]].map(function (c) {
        return vp.convertToViewportPoint(t[4] + dx * larg * c[0] - dy * alt * c[1], t[5] + dy * larg * c[0] + dx * alt * c[1]);
      });
      var xs = cantos.map(function (c) { return c[0]; }), ys = cantos.map(function (c) { return c[1]; });
      var x = Math.min.apply(null, xs), y = Math.min.apply(null, ys);
      return [x / vp.width, y / vp.height, (Math.max.apply(null, xs) - x) / vp.width, (Math.max.apply(null, ys) - y) / vp.height];
    }).filter(function (r) { return r[2] > 0 && r[3] > 0; });
  }

  function carregar(PDFLib, bytes) {
    return PDFLib.PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: true }).catch(function (e) {
      if (/encrypt/i.test((e && e.message) || '')) throw falha('senha', 'Este PDF é protegido por senha: não dá para gravar dentro dele.');
      throw falha('danificado', 'Este PDF tem a estrutura quebrada: não gravei nada para não estragar o arquivo.');
    });
  }
  function assinado(PDFLib, doc) {
    var f = doc.catalog.lookup(PDFLib.PDFName.of('AcroForm'));
    var s = f && f.lookup && f.lookup(PDFLib.PDFName.of('SigFlags'));
    return !!(s && s.asNumber && (s.asNumber() & 1));
  }
  function textoDe(v) { return v && v.decodeText ? v.decodeText() : ''; }
  // percorre as anotações do Paulus em todas as páginas
  function nossas(PDFLib, doc, fn) {
    doc.getPages().forEach(function (pg) {
      var lista = pg.node.Annots();
      for (var k = lista ? lista.size() - 1 : -1; k >= 0; k--) {
        var a = lista.lookup(k);
        if (!a || !a.lookup) continue;
        var nome = textoDe(a.lookup(PDFLib.PDFName.of('NM')));
        if (nome.indexOf(PREFIXO) === 0) fn(a, lista, k);
      }
    });
  }
  function lerGrifos(PDFLib, doc) {
    var saida = [];
    nossas(PDFLib, doc, function (a) {
      try {
        var g = JSON.parse(textoDe(a.lookup(PDFLib.PDFName.of('PaulusDados'))));
        g.nota = textoDe(a.lookup(PDFLib.PDFName.of('Contents')));   // nota editada em outro programa vale
        saida.unshift(g);
      } catch (e) { /* anotação sem os dados: fica de fora */ }
    });
    return saida;
  }
  function tirarGrifos(PDFLib, doc) {
    nossas(PDFLib, doc, function (a, lista, k) {
      var ap = a.lookup(PDFLib.PDFName.of('AP'));
      var n = ap && ap.get && ap.get(PDFLib.PDFName.of('N'));
      var ref = lista.get(k);
      lista.remove(k);
      if (n instanceof PDFLib.PDFRef) doc.context.delete(n);
      if (ref instanceof PDFLib.PDFRef) doc.context.delete(ref);
    });
  }
  function info(PDFLib, doc) { return doc.getInfoDict(); }
  function idDoLivro(PDFLib, doc) { return textoDe(info(PDFLib, doc).lookup(PDFLib.PDFName.of('PaulusLivro'))); }

  function numero(v) { return Math.round(v * 1000) / 1000; }
  function anotar(PDFLib, doc, pg, g) {
    var N = PDFLib.PDFName, ctx = doc.context, caixa = caixaVisivel(pg), giro = ((pg.getRotation().angle % 360) + 360) % 360;
    var sub = g.cor === 'sublinhado', cor = CORES[g.cor] || CORES.amarelo;
    var quads = g.rects.map(function (r) { return quadDoRet(r, caixa, giro).map(numero); });
    var todos = [].concat.apply([], quads);
    var xs = todos.filter(function (v, i) { return i % 2 === 0; }), ys = todos.filter(function (v, i) { return i % 2 === 1; });
    var ret = [Math.min.apply(null, xs), Math.min.apply(null, ys), Math.max.apply(null, xs), Math.max.apply(null, ys)];
    var des = quads.map(function (q) {
      if (sub) return q[4] + ' ' + q[5] + ' m ' + q[6] + ' ' + q[7] + ' l S';
      return q[0] + ' ' + q[1] + ' m ' + q[2] + ' ' + q[3] + ' l ' + q[6] + ' ' + q[7] + ' l ' + q[4] + ' ' + q[5] + ' l h f';
    });
    var cabeca = sub ? cor.join(' ') + ' RG 1.2 w' : '/G gs ' + cor.join(' ') + ' rg';
    var forma = ctx.stream(cabeca + '\n' + des.join('\n'), { Type: 'XObject', Subtype: 'Form', BBox: ret, Resources: { ExtGState: { G: { Type: 'ExtGState', BM: 'Multiply' } } } });
    var dados = {};
    Object.keys(g).forEach(function (k) { if (k !== 'nota') dados[k] = g[k]; });
    var at = ctx.obj({ Type: 'Annot', Subtype: sub ? 'Underline' : 'Highlight', Rect: ret, QuadPoints: todos, C: cor, F: 4, AP: { N: ctx.register(forma) } });
    at.set(N.of('NM'), PDFLib.PDFHexString.fromText(PREFIXO + g.id));
    at.set(N.of('T'), PDFLib.PDFHexString.fromText('Paulus'));
    at.set(N.of('Contents'), PDFLib.PDFHexString.fromText(g.nota || ''));
    at.set(N.of('PaulusDados'), PDFLib.PDFHexString.fromText(JSON.stringify(dados)));
    at.set(N.of('M'), PDFLib.PDFString.fromDate(new Date(g.quando || Date.now())));
    at.set(N.of('P'), pg.ref);
    pg.node.addAnnot(ctx.register(at));
  }

  // abre o PDF para conferir de quem é e o que já tem do Paulus
  function abrir(PDFLib, bytes) {
    return carregar(PDFLib, bytes).then(function (doc) {
      return {
        livro: idDoLivro(PDFLib, doc), paginas: doc.getPageCount(), assinado: assinado(PDFLib, doc), grifos: lerGrifos(PDFLib, doc),
        // troca tudo que é do Paulus pelos grifos dados (cada um com pag e rects). Usar uma vez por abertura.
        gravar: function (grifos, livro) {
          var semLugar = [], feitos = [], paginas = doc.getPages();
          tirarGrifos(PDFLib, doc);
          (grifos || []).forEach(function (g) {
            var pg = paginas[g.pag - 1];
            if (!pg || !(g.rects && g.rects.length)) return semLugar.push(g);
            anotar(PDFLib, doc, pg, g); feitos.push(g.id);
          });
          if (livro) info(PDFLib, doc).set(PDFLib.PDFName.of('PaulusLivro'), PDFLib.PDFHexString.fromText(livro));
          return doc.save({ updateFieldAppearances: false }).then(function (saida) { return { bytes: saida, feitos: feitos, semLugar: semLugar }; });
        },
        // o mesmo arquivo sem as anotações do Paulus (a cópia que o leitor guarda, para o grifo não aparecer em dobro)
        limpar: function () { tirarGrifos(PDFLib, doc); return doc.save({ updateFieldAppearances: false }); }
      };
    });
  }

  var API = { abrir: abrir, retsDoTexto: retsDoTexto, quadDoRet: quadDoRet };
  raiz.PaulusLeitorAnotar = API;
  if (typeof module === 'object' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);

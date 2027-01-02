// Núcleo do Leitor (EPUB, PDF, TXT): contas e leitura do formato, sem tela. Testado em tests/leitor.test.mjs.
// Segurança: o livro é arquivo de fora. O texto do capítulo é REMONTADO nó a nó só com marcas e atributos permitidos.
(function (raiz) {
  'use strict';

  // ---------- caminhos dentro do EPUB ----------
  function decodificar(s) { try { return decodeURIComponent(s); } catch (e) { return s; } }
  function resolver(base, href) {
    var h = String(href || ''), i = h.indexOf('#'), frag = i >= 0 ? decodificar(h.slice(i + 1)) : '';
    if (i >= 0) h = h.slice(0, i);
    var partes = h ? String(base || '').split('/').slice(0, -1) : String(base || '').split('/');
    decodificar(h).split('/').forEach(function (p) {
      if (p === '..') partes.pop(); else if (p && p !== '.') partes.push(p);
    });
    return { caminho: partes.join('/'), frag: frag };
  }
  function externo(href) { return /^(https?:|mailto:|tel:)/i.test(String(href || '').trim()); }
  function temEsquema(href) { return /^[a-z][a-z0-9+.-]*:/i.test(String(href || '').trim()) || /^\/\//.test(String(href || '').trim()); }

  // ---------- XML do pacote ----------
  function todos(no, nome) { return Array.prototype.slice.call(no.getElementsByTagNameNS('*', nome)); }
  function um(no, nome) { return todos(no, nome)[0] || null; }
  function texto(el) { return el ? String(el.textContent || '').replace(/\s+/g, ' ').trim() : ''; }

  function lerContainer(doc) {
    var r = um(doc, 'rootfile');
    var c = r && r.getAttribute('full-path');
    if (!c) throw new Error('EPUB sem o arquivo principal (container.xml).');
    return c;
  }

  function lerPacote(doc, caminhoOpf) {
    var itens = {}, lista = [];
    todos(doc, 'item').forEach(function (it) {
      var o = { id: it.getAttribute('id'), caminho: resolver(caminhoOpf, it.getAttribute('href')).caminho, tipo: it.getAttribute('media-type') || '', props: it.getAttribute('properties') || '' };
      itens[o.id] = o; lista.push(o);
    });
    var espinha = todos(doc, 'itemref').map(function (r) {
      var it = itens[r.getAttribute('idref')];
      return it ? { caminho: it.caminho, linear: r.getAttribute('linear') !== 'no' } : null;
    }).filter(Boolean);
    if (!espinha.length) throw new Error('EPUB sem capítulos.');
    var meta = um(doc, 'metadata') || doc;
    var capa = lista.filter(function (i) { return /\bcover-image\b/.test(i.props); })[0];
    if (!capa) {
      var m = todos(doc, 'meta').filter(function (x) { return x.getAttribute('name') === 'cover'; })[0];
      if (m) capa = itens[m.getAttribute('content')];
    }
    if (!capa) capa = lista.filter(function (i) { return /^image\//.test(i.tipo) && /cover|capa/i.test(i.id + ' ' + i.caminho); })[0];
    var nav = lista.filter(function (i) { return /\bnav\b/.test(i.props); })[0];
    var sp = um(doc, 'spine'), ncx = (sp && itens[sp.getAttribute('toc')]) || lista.filter(function (i) { return i.tipo === 'application/x-dtbncx+xml'; })[0];
    return {
      titulo: texto(um(meta, 'title')), autor: todos(meta, 'creator').map(texto).filter(Boolean).join(', '),
      idioma: texto(um(meta, 'language')), espinha: espinha, itens: lista,
      capa: capa ? capa.caminho : '', nav: nav ? nav.caminho : '', ncx: ncx ? ncx.caminho : ''
    };
  }

  // ---------- margens do PDF: caixa do que difere do fundo (cor do canto), em frações [x, y, largura, altura] ----------
  function caixaDoConteudo(px, w, a) {
    var x0 = w, y0 = a, x1 = -1, y1 = -1;
    for (var y = 0; y < a; y++) for (var x = 0; x < w; x++) {
      var i = (y * w + x) * 4;
      if (Math.abs(px[i] - px[0]) + Math.abs(px[i + 1] - px[1]) + Math.abs(px[i + 2] - px[2]) <= 30) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 < 0) return [0, 0, 1, 1];
    var f = 0.015, e = Math.max(0, x0 / w - f), t = Math.max(0, y0 / a - f), l = Math.min(1, (x1 + 1) / w + f) - e, al = Math.min(1, (y1 + 1) / a + f) - t;
    // quase vazia (só um número de página): não amplia um detalhe para a tela toda
    return l < 0.3 || al < 0.3 ? [0, 0, 1, 1] : [e, t, l, al];
  }

  function sumarioDoNav(doc, caminho) {
    var navs = todos(doc, 'nav');
    var nav = navs.filter(function (n) { return /\btoc\b/.test(n.getAttribute('epub:type') || n.getAttributeNS('http://www.idpf.org/2007/ops', 'type') || ''); })[0] || navs[0];
    var saida = [];
    function andar(ol, nivel) {
      Array.prototype.forEach.call(ol.children, function (li) {
        var a = null, sub = null;
        Array.prototype.forEach.call(li.children, function (c) {
          var n = c.localName;
          if ((n === 'a' || n === 'span') && !a) a = c; else if (n === 'ol') sub = c;
        });
        if (a && texto(a)) {
          var r = a.getAttribute('href') ? resolver(caminho, a.getAttribute('href')) : null;
          saida.push({ titulo: texto(a), caminho: r ? r.caminho : '', frag: r ? r.frag : '', nivel: nivel });
        }
        if (sub) andar(sub, nivel + 1);
      });
    }
    var ol = nav && um(nav, 'ol');
    if (ol) andar(ol, 0);
    return saida;
  }

  function sumarioDoNcx(doc, caminho) {
    var saida = [];
    function andar(no, nivel) {
      Array.prototype.forEach.call(no.children, function (p) {
        if (p.localName !== 'navPoint') return;
        var rotulo = '', src = '';
        Array.prototype.forEach.call(p.children, function (c) {
          if (c.localName === 'navLabel') rotulo = texto(c);
          if (c.localName === 'content') src = c.getAttribute('src') || '';
        });
        var r = resolver(caminho, src);
        if (rotulo) saida.push({ titulo: rotulo, caminho: r.caminho, frag: r.frag, nivel: nivel });
        andar(p, nivel + 1);
      });
    }
    var mapa = um(doc, 'navMap');
    if (mapa) andar(mapa, 0);
    return saida;
  }

  // DRM: qualquer cifra que não seja o embaralhamento de fontes (IDPF/Adobe) torna o livro ilegível.
  function temDrm(doc) {
    return todos(doc, 'EncryptionMethod').some(function (m) {
      return !/idpf\.org\/2008\/embedding|ns\.adobe\.com\/pdf\/enc#RC/i.test(m.getAttribute('Algorithm') || '');
    });
  }

  // Do CSS do livro só se aproveita o que tem sentido: centralizado, à direita, itálico, negrito e versalete por classe.
  function estilosDoCss(css) {
    var mapa = {};
    String(css || '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/([^{}]+)\{([^{}]*)\}/g, function (_, sel, corpo) {
      var c = [];
      if (/text-align\s*:\s*center/i.test(corpo)) c.push('lv-centro');
      if (/text-align\s*:\s*right/i.test(corpo)) c.push('lv-direita');
      if (/font-style\s*:\s*italic/i.test(corpo)) c.push('lv-italico');
      if (/font-weight\s*:\s*(bold|[6-9]00)/i.test(corpo)) c.push('lv-negrito');
      if (/small-caps/i.test(corpo)) c.push('lv-versalete');
      if (c.length) sel.split(',').forEach(function (s) {
        var m = /\.([A-Za-z_][\w-]*)\s*$/.exec(s.trim());
        if (m) mapa[m[1]] = (mapa[m[1]] || []).concat(c);
      });
      return '';
    });
    return mapa;
  }

  // ---------- capítulo: remontado só com o permitido ----------
  var PERMITIDAS = /^(p|div|span|h[1-6]|em|i|strong|b|u|s|sub|sup|small|big|br|hr|blockquote|q|cite|pre|code|ul|ol|li|dl|dt|dd|table|thead|tbody|tfoot|tr|td|th|caption|figure|figcaption|img|a|section|article|aside|header|footer|abbr|mark|ruby|rt|rp|center)$/;
  var PROIBIDAS = /^(script|style|iframe|frame|object|embed|applet|audio|video|source|form|input|button|select|textarea|template|noscript|head|title|meta|link|base)$/;

  // op: { doc (document de destino), base (caminho do capítulo), imagem(caminho) -> url, classes {nome:[..]} }
  function montar(origem, destino, op) {
    var doc = op.doc;
    function imagem(href) {
      if (!href || temEsquema(href)) return null;      // nada de fora: livro não chama a internet
      var url = op.imagem(resolver(op.base, href).caminho);
      if (!url) return null;
      var img = doc.createElement('img'); img.setAttribute('src', url); img.setAttribute('alt', ''); return img;
    }
    function andar(no, alvo, prof) {
      if (prof > 200) return;
      Array.prototype.forEach.call(no.childNodes, function (f) {
        if (f.nodeType === 3 || f.nodeType === 4) { alvo.appendChild(doc.createTextNode(f.nodeValue)); return; }
        if (f.nodeType !== 1) return;
        var nome = String(f.localName || '').toLowerCase();
        if (PROIBIDAS.test(nome)) return;
        if (nome === 'image') {
          var im = imagem(f.getAttribute('xlink:href') || f.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || f.getAttribute('href'));
          if (im) alvo.appendChild(im);
          return;
        }
        if (nome === 'img') {
          var i2 = imagem(f.getAttribute('src'));
          if (i2) { i2.setAttribute('alt', f.getAttribute('alt') || ''); if (f.getAttribute('id')) i2.setAttribute('data-lv-id', f.getAttribute('id')); alvo.appendChild(i2); }
          return;
        }
        if (!PERMITIDAS.test(nome)) { andar(f, alvo, prof + 1); return; }   // desconhecida: fica só o conteúdo
        var el = doc.createElement(nome);
        var id = f.getAttribute('id') || (nome === 'a' && f.getAttribute('name'));
        if (id) el.setAttribute('data-lv-id', id);
        ['colspan', 'rowspan', 'lang', 'dir'].forEach(function (a) { var v = f.getAttribute(a); if (v && /^[\w-]{1,20}$/.test(v)) el.setAttribute(a, v); });
        var cls = [];
        String(f.getAttribute('class') || '').split(/\s+/).forEach(function (c) { if (op.classes && Object.prototype.hasOwnProperty.call(op.classes, c)) cls = cls.concat(op.classes[c]); });
        var est = f.getAttribute('style') || '';
        if (est) cls = cls.concat(estilosDoCss('.x{' + est.replace(/[{}]/g, '') + '}').x || []);
        if (cls.length) el.setAttribute('class', cls.join(' '));
        if (nome === 'a') {
          var h = f.getAttribute('href');
          if (h && externo(h)) { el.setAttribute('href', h.trim()); el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener noreferrer'); }
          else if (h && !temEsquema(h)) { var r = resolver(op.base, h); el.setAttribute('data-lv-ir', r.caminho + '#' + r.frag); el.setAttribute('href', '#'); }
        }
        andar(f, el, prof + 1);
        alvo.appendChild(el);
      });
    }
    andar(origem, destino, 0);
    return destino;
  }

  // Texto puro vira parágrafos (separados por linha em branco).
  function paragrafos(t) {
    return String(t || '').replace(/\r\n?/g, '\n').split(/\n\s*\n/).map(function (p) { return p.trim(); }).filter(Boolean);
  }

  // 'nome' (Introdução, Método…), 'caixa' (linha toda em maiúsculas) ou ''
  var DIVISAO = /^(resumo|abstract|resumen|introdu[çc][ãa]o|introduction|m[ée]todos?|metodologia|methods?|resultados( e discuss[ãa]o)?|results|discuss[ãa]o|discussion|conclus[ãa]o|conclus[õo]es|considera[çc][õo]es finais|conclusions?|refer[êe]ncias( bibliogr[áa]ficas)?|references|bibliografia)$/i;
  function tituloDeLinha(t) {
    var s = String(t || '').trim();
    if (s.length > 90 || /[.;,]$/.test(s)) return '';
    var sem = s.replace(/^(\d{1,2}(\.\d{1,2})*\.?|[IVX]{1,5}\.)\s+/, '');
    if (DIVISAO.test(sem)) return 'nome';
    if (/\p{Ll}/u.test(sem) || !/\p{Lu}{4}/u.test(sem) || /\d{3}/.test(sem)) return '';
    return sem === s ? 'caixa' : 'nome';
  }
  // ---------- palavra partida no fim da linha ----------
  // Palavras comuns que terminam como um pronome (ba-se, no-me, esti-lo) e compostos que levam hífen.
  var INTEIRAS = ' análise catálise diálise crise frase fase base tese síntese ênfase quase classe posse interesse nome sobrenome pronome regime volume filme firme uniforme enxame exame vexame perfume costume legume ciúme estame menos planos humanos urbanos meninos maranos fenômenos términos detalhe detalhes entalhe estilo estilos sigilo quilo quilos asilo tranquilo tranquila tranquilos tranquilas mochila mochilas apostila apostilas argila pupila axila fila filas vila vilas hipótese antítese prótese diocese neurose psicose simbiose dose anamnese diagnose hipnose osmose glicose metamorfose overdose cirrose esclerose trombose psicanálise catequese pose forme informe conforme crime time regime sublime ';
  var COMPOSTOS = ' bem-estar mal-estar bem-vindo bem-vinda bem-vindos auto-estima guarda-chuva decreto-lei matéria-prima médico-hospitalar ';
  // true quando o hífen de "antes-/depois" faz parte da palavra. vistas: texto do mesmo documento, para tirar a dúvida
  function mantemHifen(antes, depois, vistas) {
    var a = String(antes || '').toLowerCase(), d = String(depois || '').toLowerCase();
    if (!a || !d) return false;
    if (vistas) {
      if (vistas.indexOf(' ' + a + '-' + d + ' ') >= 0) return true;
      if (vistas.indexOf(' ' + a + d + ' ') >= 0) return false;
    }
    var junta = ' ' + a + d + ' ';
    if (COMPOSTOS.indexOf(' ' + a + '-' + d + ' ') >= 0) return true;
    if (/^(pré|pós|pró|recém|além|aquém|vice)$/.test(a)) return true;
    if (!/^(se|me|nos|lhes?|los?|las?)$/.test(d) || INTEIRAS.indexOf(junta) >= 0) return false;
    // -lo/-la só vêm depois de infinitivo sem o r: fazê-lo, amá-la, garanti-los
    if (/^las?$|^los?$/.test(d)) return /[áêéôó]$/.test(a) || (a.length > 3 && /i$/.test(a));
    if (a.length < 3) return /^(é|dá|dê|vê|lê|há|vá|ri|vi|deu|vê)$/.test(a);
    // "alu-nos" e "terre-nos" são muito mais comuns que o pronome: só depois de "informou", "deram"
    if (d === 'nos') return /(ou|iu|eu|m)$/.test(a);
    return /([aeiouáéêíóôúãõ]|[mrz]|pôs|quis)$/.test(a);
  }
  // as palavras do texto que não estão partidas, em minúsculas e separadas por um espaço
  function palavrasVistas(t) {
    var semPartidas = String(t || '').toLowerCase().replace(/[\p{L}-]+[-\u00ad][ \t]*\n\s*\p{L}+/gu, ' ');
    return ' ' + (semPartidas.match(/\p{L}+(-\p{L}+)*/gu) || []).join(' ') + ' ';
  }
  // junta o fim de uma linha (que termina em hífen) com o começo da outra
  function emendarHifen(cima, baixo, vistas) {
    if (/\u00ad$/.test(cima)) return cima.slice(0, -1) + baixo;
    var a = (cima.slice(0, -1).match(/[\p{L}-]+$/u) || [''])[0], d = (baixo.match(/^\p{L}+/u) || [''])[0];
    return (mantemHifen(a, d, vistas) ? cima : cima.slice(0, -1)) + baixo;
  }

  // ---------- texto ajustável do PDF: os pedaços que o pdf.js entrega viram linhas e as linhas, parágrafos ----------
  // A ordem do próprio PDF é mantida (é o que preserva as colunas). Devolve [{ t, titulo }].
  function paragrafosDoPdf(itens) {
    var linhas = [], l = null;
    (itens || []).forEach(function (i) {
      var s = i.str || '', m = i.transform;
      if (m && s.trim()) {
        var x = m[4], y = m[5], alt = Math.abs(i.height || m[3]) || 10;
        // mesma linha: quase a mesma altura (sobrescrito conta) e sem voltar para antes do começo
        if (l && Math.abs(y - l.y) <= Math.max(l.alt, alt) * 0.6 && x >= l.x - 1) {
          if (x - l.fim > Math.min(l.alt, alt) * 0.2 && !/\s$/.test(l.t) && !/^\s/.test(s)) l.t += ' ';
          l.t += s;
          if (alt > l.alt && s.trim().length > 2) { l.alt = alt; l.y = y; }
        } else { l = { t: s, x: x, y: y, alt: alt, fim: x }; linhas.push(l); }
        l.fim = Math.max(l.fim, x + (i.width || 0));
      } else if (l && s && !/\s$/.test(l.t)) l.t += ' ';
      if (i.hasEOL && l && !m) l = null;
    });
    linhas.forEach(function (x) { x.t = x.t.replace(/\s+/g, ' ').trim(); });
    // número de página sozinho no alto ou no pé. Vale o lugar na folha, não a ordem no arquivo: muitos PDFs escrevem o rodapé antes do texto
    var numeroSo = /^(\d{1,4}|[ivxl]{1,6})$/i;
    if (linhas.length > 1) {
      var ys = linhas.map(function (x) { return x.y; }), alto = Math.max.apply(null, ys), pe = Math.min.apply(null, ys);
      linhas = linhas.filter(function (x) { return !(numeroSo.test(x.t) && (x.y === alto || x.y === pe)); });
    }
    if (!linhas.length) return [];
    function mediana(v) { v = v.slice().sort(function (a, b) { return a - b; }); return v.length ? v[Math.floor(v.length / 2)] : 0; }
    var corpo = mediana(linhas.map(function (x) { return x.alt; }));
    var passos = []; for (var k = 1; k < linhas.length; k++) { var d = linhas[k - 1].y - linhas[k].y; if (d > 0 && d < corpo * 3) passos.push(d); }
    var passo = mediana(passos) || corpo * 1.2;
    var largura = mediana(linhas.map(function (x) { return x.fim - x.x; }));
    var vistas = palavrasVistas(linhas.map(function (x) { return x.t; }).join('\n'));
    var saida = [], p = null, ant = null;
    linhas.forEach(function (x) {
      var cab = tituloDeLinha(x.t), titulo = x.alt > corpo * 1.18 || !!cab, novo = !p;
      // título que continua na linha de baixo (maiúsculas, sem número novo) fica junto
      if (!novo && cab === 'caixa' && p.cab === 'caixa' && ant.y - x.y > 0 && ant.y - x.y <= passo * 1.45) { p.t += ' ' + x.t; ant = x; return; }
      // sigla sozinha na segunda linha de um título grande ("… um estudo no / CRAS") continua o título
      if (!novo && cab === 'caixa' && !p.cab && x.alt > corpo * 1.18 && Math.abs(x.alt - ant.alt) <= corpo * 0.18 && ant.y - x.y > 0 && ant.y - x.y <= x.alt * 1.5) { p.t += ' ' + x.t; ant = x; return; }
      if (!novo && (cab || p.cab)) novo = true;
      if (!novo) {
        var dy = ant.y - x.y, fechou = /[.!?…:]["'”»)\]]*$/.test(ant.t);
        novo = titulo !== p.titulo || Math.abs(x.alt - ant.alt) > corpo * 0.18 ||
          // título grande em duas linhas tem entrelinha maior que a do corpo
          dy > (titulo && p.titulo ? Math.max(passo, x.alt * 1.2) : passo) * 1.45 ||
          (dy < 0 && fechou) || /^([•▪‣●–—]|\d{1,2}[.)]\s|[a-z]\)\s)/.test(x.t) ||
          (fechou && (x.x - ant.x > corpo * 0.9 || ant.fim - ant.x < largura * 0.8));
      }
      if (novo) { p = { t: x.t, titulo: titulo }; if (cab) Object.defineProperty(p, 'cab', { value: cab }); saida.push(p); }
      else if (/\p{L}[-\u00ad]$/u.test(p.t) && /^\p{Ll}/u.test(x.t)) {
        // "torna-/se" mantém o hífen; "cuida-/dosa" e "vincu-/lo" voltam a ser uma palavra só
        p.t = emendarHifen(p.t, x.t, vistas);
      } else p.t += ' ' + x.t;
      ant = x;
    });
    return saida;
  }
  // texto reconhecido por OCR: linha em branco separa parágrafos
  function paragrafosDoOcr(t) {
    return paragrafos(t).map(function (p) { return { t: textoCorrido(p).replace(/\s+/g, ' ').trim(), titulo: false }; });
  }
  // o que está no PDF mas fora do texto da página: campos preenchidos e comentários
  function textoDasAnotacoes(anotacoes) {
    var vistos = {}, saida = [];
    (anotacoes || []).forEach(function (a) {
      var t = '';
      if (a.subtype === 'Widget') {
        var v = [].concat(a.fieldValue || []).join(', ').trim();
        if ((a.fieldType === 'Tx' || a.fieldType === 'Ch') && !a.password && v) t = 'Campo preenchido' + (a.alternativeText || a.fieldName ? ' (' + (a.alternativeText || a.fieldName) + ')' : '') + ': ' + v;
      } else {
        var c = String((a.contentsObj && a.contentsObj.str) || a.contents || '').trim();
        if (c) t = 'Comentário no PDF: ' + c;
      }
      t = t.replace(/\s+/g, ' ').slice(0, 2000);
      if (t && !vistos[t]) { vistos[t] = 1; saida.push({ t: t, titulo: false }); }
    });
    return saida;
  }
  // folha escaneada com cabeçalho ou carimbo digital: pouco texto e uma imagem do tamanho de uma página
  function letrasDe(blocos) { return (blocos || []).reduce(function (n, b) { return n + String(b.t || '').trim().length; }, 0); }
  function folhaEmImagem(lista, OPS) {
    var alvos = [OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject];
    return lista.fnArray.some(function (fn, k) {
      if (alvos.indexOf(fn) < 0) return false;
      var a = lista.argsArray[k] || [], o = a[0] && typeof a[0] === 'object' ? a[0] : { width: a[1], height: a[2] };
      return o.width * o.height >= 900000;
    });
  }
  // o texto reconhecido só toma o lugar do texto da página quando traz bem mais do que ela
  function ocrTrazMais(blocos, ocr) { var n = letrasDe(blocos); return !!ocr && (n < 60 || (n < 400 && String(ocr).length > n * 1.3)); }
  // ---------- tradução ----------
  var COMUNS = {
    en: ' the of and to in is that for with are as this be by from which ',
    es: ' el los las del y en que por con una para se es como al ',
    fr: ' le les des et est dans que pour une sur au par avec qui ',
    pt: ' o os da do das dos em um uma que não com para se é ao ',
    de: ' der die das und ist in den von mit nicht ein eine auf für ',
    it: ' il gli che di della nel per con una sono è dei alla '
  };
  // idioma provável do texto pelas palavras mais comuns; '' quando não dá para dizer
  function idiomaDoTexto(t) {
    var p = String(t || '').toLowerCase().match(/\p{L}+/gu) || [];
    if (p.length < 30) return '';
    var nota = Object.keys(COMUNS).map(function (k) {
      return { k: k, n: p.filter(function (x) { return COMUNS[k].indexOf(' ' + x + ' ') >= 0; }).length };
    }).sort(function (a, b) { return b.n - a.n; });
    return nota[0].n >= p.length * 0.12 && nota[0].n > nota[1].n * 1.2 ? nota[0].k : '';
  }
  // cabeçalho corrido (número da página + nome) e aviso de download não entram na tradução
  function semMoldura(ps) {
    return (ps || []).filter(function (p, i) {
      if (/^downloaded from\s+https?:/i.test(p.t)) return false;
      return !(i === 0 && !p.titulo && ps.length > 1 && p.t.length < 70 && /^\d{1,4}\s+\D+$|^\D+\s\d{1,4}$/.test(p.t) && !/^\d+\.\d/.test(p.t));
    });
  }
  // cabeçalho e rodapé corridos: a mesma linha curta, na mesma beira, em folha vizinha (os números podem mudar)
  function semCabecalho(ps, vizinhas) {
    function chave(p) { return p && p.t.length >= 8 && p.t.length < 120 ? p.t.toLowerCase().replace(/\d+/g, '#') : ''; }
    var saida = (ps || []).slice();
    [function (l) { return 0; }, function (l) { return l.length - 1; }].forEach(function (beira) {
      var c = saida.length > 1 ? chave(saida[beira(saida)]) : '';
      if (c && (vizinhas || []).some(function (v) { return v.length && chave(v[beira(v)]) === c; })) saida.splice(beira(saida), 1);
    });
    return saida;
  }
  // número de documento nunca sai do aparelho (mesma regra do Worker)
  function temDocumento(t) { return /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b|\b(?:cpf|nis|rg|cns)\b[^\d\n]{0,15}\d[\d.\-\/\s]{4,}\d/i.test(String(t || '')); }
  // só número, endereço, e-mail ou DOI não gasta tradução
  function ehTraduzivel(t) { return /\p{L}{2}/u.test(String(t || '').replace(/https?:\/\/\S+|www\.\S+|\S+@\S+|\bdoi:\s*\S+|\b10\.\d{4,}\/\S+/gi, '')); }
  function chaveTexto(de, t) {
    var x = 2166136261;
    for (var i = 0; i < t.length; i++) x = Math.imul(x ^ t.charCodeAt(i), 16777619);
    return de + (x >>> 0).toString(36) + '.' + t.length;
  }
  // divide em frases sem cortar em abreviação (\"et al.\", \"p. 5\", \"Dr. Silva\") nem em inicial de nome (\"J. Bowlby\")
  var FIM_DE_FRASE = /(?<=[.!?…]["'”»)\]]?)(?<!\b(?:al|e\.g|i\.e|cf|vs|Fig|figs?|Dr|Dra|Prof|Mr|Mrs|Ms|Sr|Sra|St|pp?|ed|eds|vol|No|no|art|approx|ca)\.)(?<!(?:^|[\s(])\p{Lu}\.)\s+(?=["'“«(\[]?[\p{Lu}\d])/u;
  function frasesInteiras(t) { return String(t || '').trim().split(FIM_DE_FRASE); }
  // frase que atravessa a virada da página é traduzida inteira: vai toda para a página onde começa.
  // anterior, atual e proxima são os parágrafos [{ t, titulo }] de três páginas seguidas; devolve os da atual
  function segueNaOutra(a, b) { return !!(a && b && !a.titulo && !b.titulo && !/[.!?…:]["'”»)\]]*$/.test(a.t) && /^\p{Ll}/u.test(b.t)); }
  function emendarPaginas(anterior, atual, proxima) {
    var ps = (atual || []).map(function (p) { return { t: p.t, titulo: p.titulo }; });
    if (segueNaOutra((anterior || [])[(anterior || []).length - 1], ps[0])) {
      ps[0].t = frasesInteiras(ps[0].t).slice(1).join(' ');
      if (!ps[0].t) ps.shift();
    }
    var fim = ps[ps.length - 1], depois = (proxima || [])[0];
    if (segueNaOutra(fim, depois)) {
      var resto = frasesInteiras(depois.t)[0];
      fim.t = /\p{L}[-\u00ad]$/u.test(fim.t) ? emendarHifen(fim.t, resto, palavrasVistas(fim.t + ' ' + depois.t)) : fim.t + ' ' + resto;
    }
    return ps;
  }
  // parágrafo longo vira pedaços de frases inteiras (o modelo do servidor corta textos grandes)
  function pedacos(t, max) {
    var teto = max || 450, saida = [], atual = '';
    frasesInteiras(t).forEach(function (f) {
      while (f.length > teto) {
        var c = f.lastIndexOf(' ', teto); if (c < teto * 0.4) c = teto;
        if (atual) { saida.push(atual); atual = ''; }
        saida.push(f.slice(0, c).trim()); f = f.slice(c).trim();
      }
      if (atual && atual.length + f.length + 1 > teto) { saida.push(atual); atual = ''; }
      atual = atual ? atual + ' ' + f : f;
    });
    if (atual) saida.push(atual);
    return saida;
  }
  // junta pedaços em pedidos: no máximo n pedaços e teto de caracteres cada um
  function lotes(fila, n, teto) {
    var saida = [], atual = [], soma = 0;
    fila.forEach(function (t) {
      if (atual.length && (atual.length >= n || soma + t.length > teto)) { saida.push(atual); atual = []; soma = 0; }
      atual.push(t); soma += t.length;
    });
    if (atual.length) saida.push(atual);
    return saida;
  }
  // números do original que não aparecem na tradução (separador decimal e de milhar podem mudar; ordinais ficam de fora)
  function numerosSumidos(original, traduzido) {
    function nums(t) { return (String(t).match(/\d+(?:[.,\u00a0\u202f]\d+)*(?![\d]|st\b|nd\b|rd\b|th\b)/g) || []).map(function (n) { return n.replace(/\D/g, ''); }); }
    var tem = nums(traduzido);
    return nums(original).filter(function (n) { return n.length > 1 && !tem.some(function (x) { return x.indexOf(n) >= 0; }); });
  }
  // onde um grifo (guardado pelo texto) está dentro de um texto; com repetição, vale o mais perto de onde foi feito
  function acharTrecho(textoTodo, trecho, perto) {
    var t = String(trecho || '').replace(/(\p{L})- (?=\p{Ll})/gu, '$1');
    var o = ocorrencias(textoTodo, t, 50);
    if (!o.length && t !== trecho) o = ocorrencias(textoTodo, trecho, 50);
    if (!o.length) return null;
    var alvo = perto || 0;
    return o.reduce(function (a, b) { return Math.abs(b.ini - alvo) < Math.abs(a.ini - alvo) ? b : a; });
  }

  // ---------- busca ----------
  function semAcento(s) {   // mantém o comprimento: cada caractere vira um caractere, para as posições baterem
    return Array.prototype.map.call(String(s).split(''), function (c) { return (c.normalize('NFD').charAt(0) || c).toLowerCase().charAt(0); }).join('');
  }
  // O termo aceita espaços repetidos, quebra de linha e palavra hifenizada no fim da linha (ou com hífen invisível).
  function ocorrencias(textoTodo, termo, max) {
    var t = semAcento(termo).replace(/\u00ad/g, '').replace(/\s+/g, ' ').trim(), saida = [], m, fonte = '';
    if (!t) return saida;
    var c = t.split('');
    c.forEach(function (x, i) {
      if (i && x !== ' ' && c[i - 1] !== ' ') fonte += '(?:\\u00ad(?:[ \\t\\r]*\\n\\s*)?|-[ \\t\\r]*\\n\\s*)?';
      fonte += x === ' ' ? '\\s+' : (x === '-' ? '-\\s*' : x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    });
    var re = new RegExp(fonte, 'g'), s = semAcento(textoTodo);
    while (saida.length < (max || 200) && (m = re.exec(s))) saida.push({ ini: m.index, fim: m.index + m[0].length });
    return saida;
  }
  // cortes: posições onde começa outro bloco (parágrafo, título) sem espaço no texto
  function buscar(textoTodo, termo, max, cortes) {
    if (semAcento(termo).trim().length < 2) return [];
    function pedaco(a, b) {
      var s = '', i = a;
      (cortes || []).forEach(function (c) { if (c > i && c < b) { s += textoTodo.slice(i, c) + ' '; i = c; } });
      return textoCorrido(s + textoTodo.slice(i, b)).replace(/\s+/g, ' ');
    }
    return ocorrencias(textoTodo, termo, max).map(function (o) {
      var a = Math.max(0, o.ini - 40), b = Math.min(textoTodo.length, o.fim + 60);
      return { ini: o.ini, fim: o.fim, antes: (a ? '…' : '') + pedaco(a, o.ini), achado: pedaco(o.ini, o.fim), depois: pedaco(o.fim, b) + (b < textoTodo.length ? '…' : '') };
    });
  }
  // texto do PDF para ler em voz alta: junta a palavra partida no fim da linha
  function textoCorrido(t) {
    var s = String(t || ''), vistas = null;
    return s.replace(/([\p{L}-]*\p{L})([-\u00ad])[ \t\r]*\n\s*(?=(\p{Ll}+))/gu, function (tudo, a, hifen, d) {
      if (hifen === '\u00ad') return a;
      if (vistas === null) vistas = palavrasVistas(s);
      return mantemHifen(a, d, vistas) ? a + '-' : a;
    }).replace(/\n/g, ' ');
  }
  // retângulo [x, y, largura, altura] em frações da página, girado no sentido horário
  function girarRet(r, graus) {
    var g = ((graus % 360) + 360) % 360;
    if (g === 90) return [1 - r[1] - r[3], r[0], r[3], r[2]];
    if (g === 180) return [1 - r[0] - r[2], 1 - r[1] - r[3], r[2], r[3]];
    if (g === 270) return [r[1], 1 - r[0] - r[2], r[3], r[2]];
    return r.slice();
  }

  // o navegador devolve a caixa do elemento e a do texto, quase iguais: unidas, o grifo não escurece em dobro
  function juntarRets(rets) {
    var saida = [];
    (rets || []).forEach(function (r) {
      var igual = saida.filter(function (s) {
        var alto = Math.min(s[1] + s[3], r[1] + r[3]) - Math.max(s[1], r[1]), largo = Math.min(s[0] + s[2], r[0] + r[2]) - Math.max(s[0], r[0]);
        return largo > 0 && alto > Math.min(s[3], r[3]) * 0.6;
      })[0];
      if (!igual) return saida.push(r.slice());
      var x = Math.min(igual[0], r[0]), y = Math.min(igual[1], r[1]);
      igual[2] = Math.max(igual[0] + igual[2], r[0] + r[2]) - x; igual[3] = Math.max(igual[1] + igual[3], r[1] + r[3]) - y; igual[0] = x; igual[1] = y;
    });
    return saida;
  }

  // ---------- andamento ----------
  function andamento(tamanhos, cap, fracao) {
    var total = 0, antes = 0;
    (tamanhos || []).forEach(function (n, i) { total += n; if (i < cap) antes += n; });
    if (!total) return 0;
    return Math.min(1, Math.max(0, (antes + (tamanhos[cap] || 0) * (fracao || 0)) / total));
  }
  function localizar(tamanhos, p) {
    var total = (tamanhos || []).reduce(function (a, b) { return a + b; }, 0), alvo = Math.min(1, Math.max(0, p)) * total, antes = 0;
    for (var i = 0; i < tamanhos.length; i++) {
      if (alvo < antes + tamanhos[i] || i === tamanhos.length - 1) return { cap: i, fracao: tamanhos[i] ? Math.min(1, (alvo - antes) / tamanhos[i]) : 0 };
      antes += tamanhos[i];
    }
    return { cap: 0, fracao: 0 };
  }

  function tipoDe(nome, mime) {
    var n = String(nome || '').toLowerCase(), m = String(mime || '').toLowerCase();
    if (/\.epub$/.test(n) || m === 'application/epub+zip') return 'epub';
    if (/\.pdf$/.test(n) || m === 'application/pdf') return 'pdf';
    if (/\.(txt|md)$/.test(n) || m === 'text/plain' || m === 'text/markdown') return 'txt';
    return '';
  }
  function tituloDoArquivo(nome) { return String(nome || 'Sem título').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_]+/g, ' ').trim() || 'Sem título'; }

  // Grifos e anotações em Markdown, para guardar ou colar num relatório.
  function notasEmTexto(livro, rotuloDe) {
    var l = ['# ' + livro.titulo + (livro.autor ? ' — ' + livro.autor : ''), ''];
    (livro.grifos || []).slice().sort(function (a, b) { return (a.cap || a.pag || 0) - (b.cap || b.pag || 0) || (a.ini || 0) - (b.ini || 0); }).forEach(function (g) {
      l.push('> ' + String(g.texto || '').replace(/\s+/g, ' ').trim());
      l.push('— ' + rotuloDe(g));
      if (g.nota) l.push('', 'Nota: ' + g.nota);
      l.push('');
    });
    return l.join('\n');
  }

  // ---------- voz: frases com a posição no texto ----------
  function frases(t, max) {
    var saida = [], re = /[^.!?…\n]*[.!?…]+["'”»)\]]*|[^.!?…\n]+/g, m, teto = max || 220;
    function por(ini, fim) {
      while (ini < fim && /\s/.test(t.charAt(ini))) ini++;
      while (fim > ini && /\s/.test(t.charAt(fim - 1))) fim--;
      if (fim > ini && /[\p{L}\p{N}]/u.test(t.slice(ini, fim))) saida.push({ ini: ini, fim: fim, texto: t.slice(ini, fim).replace(/\s+/g, ' ') });
    }
    while ((m = re.exec(t))) {
      var a = m.index, b = a + m[0].length;
      while (b - a > teto) {   // frase longa demais: corta na vírgula ou no espaço (o Chrome interrompe falas longas)
        var pedaco = t.slice(a, a + teto), c = Math.max(pedaco.lastIndexOf(', '), pedaco.lastIndexOf('; '));
        if (c < teto * 0.4) c = pedaco.lastIndexOf(' ');
        if (c <= 0) c = teto - 1;
        por(a, a + c + 1); a += c + 1;
      }
      por(a, b);
    }
    return saida;
  }
  // 200 palavras por minuto dão perto de 1.000 caracteres
  function minutos(caracteres) { return Math.max(0, Math.round((caracteres || 0) / 1000)); }

  // ---------- meta diária ----------
  function chaveDia(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  // dias seguidos com a meta cumprida; o de hoje ainda em aberto não quebra a sequência
  function sequencia(dias, meta, hoje) {
    var d = new Date(hoje.getTime()), n = 0;
    if ((dias[chaveDia(d)] || 0) < meta * 60) d.setDate(d.getDate() - 1);
    while ((dias[chaveDia(d)] || 0) >= meta * 60) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  // ---------- cópia de segurança: o arquivo vem de fora, então cada campo é conferido ----------
  var CORES = ['amarelo', 'verde', 'azul', 'rosa', 'roxo', 'sublinhado'];
  function numero(v, min) { return typeof v === 'number' && isFinite(v) && v >= (min || 0) ? v : 0; }
  function cadeia(v, max) { return typeof v === 'string' ? v.slice(0, max) : ''; }
  function lista(v) { return Array.isArray(v) ? v.filter(function (x) { return x && typeof x === 'object'; }) : []; }
  function livroSeguro(o) {
    if (!o || typeof o !== 'object' || !/^[a-z0-9]{6,64}$/i.test(o.id || '') || ['epub', 'pdf', 'txt'].indexOf(o.tipo) < 0) return null;
    var pos = o.pos && typeof o.pos === 'object' ? (o.pos.pag ? Object.assign({ pag: Math.floor(numero(o.pos.pag, 1)) || 1 }, +o.pos.f ? { f: Math.max(-1, Math.min(1, +o.pos.f)) } : {}, numero(o.pos.off) ? { off: Math.floor(o.pos.off) } : {}) : { cap: Math.floor(numero(o.pos.cap)), off: Math.floor(numero(o.pos.off)) }) : null;
    var saida = {
      id: o.id, tipo: o.tipo, arquivo: cadeia(o.arquivo, 200) || 'livro.' + o.tipo, titulo: cadeia(o.titulo, 300) || 'Sem título', autor: cadeia(o.autor, 300),
      capa: /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(o.capa || '') ? o.capa : '', adicionado: numero(o.adicionado), aberto: numero(o.aberto), prog: Math.min(1, numero(o.prog)),
      estado: ['quero', 'lendo', 'concluido'].indexOf(o.estado) >= 0 ? o.estado : '', pos: pos,
      marcas: lista(o.marcas).map(function (m) {
        return m.pag ? { pag: Math.floor(numero(m.pag, 1)), quando: numero(m.quando) } : { cap: Math.floor(numero(m.cap)), off: Math.floor(numero(m.off)), quando: numero(m.quando), titulo: cadeia(m.titulo, 300), trecho: cadeia(m.trecho, 200) };
      }),
      grifos: lista(o.grifos).filter(function (g) { return /^g[a-z0-9]{4,40}$/i.test(g.id || '') && CORES.indexOf(g.cor) >= 0; }).map(function (g) {
        var r = { id: g.id, cor: g.cor, nota: cadeia(g.nota, 20000), texto: cadeia(g.texto, 20000), quando: numero(g.quando) };
        if (g.pag || (g.pag === 0 && Array.isArray(g.rects))) { r.pag = Math.floor(numero(g.pag, 1)); r.rects = (Array.isArray(g.rects) ? g.rects : []).filter(function (c) { return Array.isArray(c) && c.length === 4 && c.every(function (v) { return typeof v === 'number' && v >= -0.05 && v <= 1.05; }); }); if (numero(g.ini)) r.ini = Math.floor(g.ini); if (g.impressa) r.impressa = cadeia(g.impressa, 20); if (/^g[a-z0-9]{4,40}$/i.test(g.grupo || '')) r.grupo = g.grupo; }
        else { r.cap = Math.floor(numero(g.cap)); r.ini = Math.floor(numero(g.ini)); r.fim = Math.floor(numero(g.fim)); r.cap_titulo = cadeia(g.cap_titulo, 300); }
        return r;
      })
    };
    if ([90, 180, 270].indexOf(o.giro) >= 0) saida.giro = o.giro;
    if (o.texto === true) saida.texto = true;
    if (o.ocr && typeof o.ocr === 'object') {
      Object.keys(o.ocr).slice(0, 2000).forEach(function (k) { if (/^\d{1,5}$/.test(k) && typeof o.ocr[k] === 'string') (saida.ocr = saida.ocr || {})[k] = o.ocr[k].slice(0, 20000); });
    }
    if (o.ocrPos && typeof o.ocrPos === 'object') {
      Object.keys(o.ocrPos).slice(0, 2000).forEach(function (k) {
        var p = o.ocrPos[k];
        if (/^\d{1,5}$/.test(k) && p && [0, 90, 180, 270].indexOf(p.g) >= 0 && Array.isArray(p.l)) (saida.ocrPos = saida.ocrPos || {})[k] = { g: p.g, l: linhasSeguras(p.l) };
      });
    }
    return saida;
  }
  // linhas reconhecidas por OCR: [x, y, largura, altura] em frações da página e o texto
  function linhasSeguras(l) {
    return l.filter(function (x) { return Array.isArray(x) && x.length === 5 && typeof x[4] === 'string' && x.slice(0, 4).every(function (v) { return typeof v === 'number' && v >= 0 && v <= 1; }); })
      .slice(0, 400).map(function (x) { return [x[0], x[1], x[2], x[3], x[4].slice(0, 500)]; });
  }
  // das linhas do tesseract (em pontos da imagem) para frações da página
  function linhasDoOcr(linhas, largura, altura) {
    function f(v, t) { return Math.round(Math.max(0, Math.min(1, v / t)) * 10000) / 10000; }
    return linhasSeguras((linhas || []).map(function (x) {
      var b = x.bbox || {}, t = String(x.text || '').replace(/\s+/g, ' ').trim();
      return t && b.x1 > b.x0 && b.y1 > b.y0 ? [f(b.x0, largura), f(b.y0, altura), f(b.x1 - b.x0, largura), f(b.y1 - b.y0, altura), t] : null;
    }));
  }
  // junta a cópia com o que já está no aparelho: nada se perde; posição vale a da leitura mais recente
  function juntar(atual, copia) {
    if (!atual) return copia;
    var r = Object.assign({}, atual);
    if ((copia.aberto || 0) > (atual.aberto || 0)) { r.pos = copia.pos; r.prog = copia.prog; r.aberto = copia.aberto; r.estado = copia.estado || atual.estado; }
    if (atual.ocr || copia.ocr) r.ocr = Object.assign({}, copia.ocr, atual.ocr);
    if (atual.ocrPos || copia.ocrPos) r.ocrPos = Object.assign({}, copia.ocrPos, atual.ocrPos);
    var ids = {}; (atual.grifos || []).forEach(function (g) { ids[g.id] = 1; });
    r.grifos = (atual.grifos || []).concat((copia.grifos || []).filter(function (g) { return !ids[g.id]; }));
    function onde(m) { return m.pag ? 'p' + m.pag : m.cap + ':' + m.off; }
    var tem = {}; (atual.marcas || []).forEach(function (m) { tem[onde(m)] = 1; });
    r.marcas = (atual.marcas || []).concat((copia.marcas || []).filter(function (m) { return !tem[onde(m)]; }));
    return r;
  }

  // ---------- ZIP lido por partes: só o índice e a entrada pedida saem do disco ----------
  var TETO_ENTRADA = 300 * 1024 * 1024;   // entrada maior que isso é arquivo estragado ou "bomba" de compressão
  function naoSuportado(m) { var e = new Error(m); e.code = 'zip-nao-suportado'; return e; }
  function bytesDe(blob) { return blob.arrayBuffer().then(function (b) { return new DataView(b); }); }
  function abrirZipBlob(blob) {
    var cauda = Math.max(0, blob.size - 65557);
    return bytesDe(blob.slice(cauda)).then(function (v) {
      var p = v.byteLength - 22;
      while (p >= 0 && v.getUint32(p, true) !== 0x06054b50) p--;
      if (p < 0) throw new Error('Arquivo ZIP danificado.');
      var total = v.getUint16(p + 10, true), tam = v.getUint32(p + 12, true), ini = v.getUint32(p + 16, true);
      if (total === 0xffff || tam === 0xffffffff || ini === 0xffffffff) throw naoSuportado('ZIP64');
      var real = cauda + p - tam, desvio = real - ini;
      if (real < 0 || desvio < 0) throw new Error('Arquivo ZIP danificado.');
      return bytesDe(blob.slice(real, real + tam)).then(function (c) {
        var itens = Object.create(null), o = 0, dec = new TextDecoder('utf-8');
        for (var i = 0; i < total && o + 46 <= c.byteLength; i++) {
          if (c.getUint32(o, true) !== 0x02014b50) throw new Error('Arquivo ZIP danificado.');
          var nl = c.getUint16(o + 28, true), el = c.getUint16(o + 30, true), cl = c.getUint16(o + 32, true);
          var nome = dec.decode(new Uint8Array(c.buffer, c.byteOffset + o + 46, nl));
          itens[nome] = { cifrado: c.getUint16(o + 8, true) & 1, metodo: c.getUint16(o + 10, true), comp: c.getUint32(o + 20, true), tam: c.getUint32(o + 24, true), pos: c.getUint32(o + 42, true) + desvio };
          o += 46 + nl + el + cl;
        }
        function entrada(nome, tipo) {
          var it = itens[nome];
          if (!it) return Promise.resolve(null);
          if (it.cifrado || (it.metodo !== 0 && it.metodo !== 8)) return Promise.reject(naoSuportado('compressão ' + it.metodo));
          if (it.tam > TETO_ENTRADA) return Promise.reject(new Error('Arquivo grande demais dentro do ZIP.'));
          return bytesDe(blob.slice(it.pos, it.pos + 30)).then(function (h) {
            if (h.byteLength < 30 || h.getUint32(0, true) !== 0x04034b50) throw new Error('Arquivo ZIP danificado.');
            var d = it.pos + 30 + h.getUint16(26, true) + h.getUint16(28, true);
            var pedaco = blob.slice(d, d + it.comp, tipo || '');
            if (it.metodo === 0) return pedaco;   // guardado sem compressão (imagens): fica no disco, nem passa pela memória
            if (typeof DecompressionStream !== 'function') throw naoSuportado('sem descompressor');
            var lidos = 0, limite = new TransformStream({ transform: function (p2, saida) { lidos += p2.byteLength; if (lidos > it.tam) throw new Error('Arquivo ZIP danificado.'); saida.enqueue(p2); } });
            return new Response(pedaco.stream().pipeThrough(new DecompressionStream('deflate-raw')).pipeThrough(limite)).blob()
              .then(function (b) { return b.slice(0, b.size, tipo || ''); });
          });
        }
        return {
          nomes: Object.keys(itens),
          tamanho: function (n) { return itens[n] ? itens[n].tam : 0; },
          blob: entrada,
          texto: function (n) { return entrada(n).then(function (b) { return b ? b.arrayBuffer().then(function (x) { return new TextDecoder('utf-8').decode(x); }) : ''; }); }
        };
      });
    });
  }

  // ---------- ZIP montado sem carregar os livros: o resultado só aponta para os arquivos do disco ----------
  var TABELA = null;
  function crc32(u, c) {
    if (!TABELA) {
      TABELA = new Uint32Array(256);
      for (var n = 0; n < 256; n++) { var k = n; for (var i = 0; i < 8; i++) k = k & 1 ? 0xedb88320 ^ (k >>> 1) : k >>> 1; TABELA[n] = k >>> 0; }
    }
    c = ~(c || 0) >>> 0;
    for (var j = 0; j < u.length; j++) c = TABELA[(c ^ u[j]) & 255] ^ (c >>> 8);
    return ~c >>> 0;
  }
  function crcDoBlob(blob) {
    var passo = 1024 * 1024, c = 0;
    function proximo(o) {
      if (o >= blob.size) return Promise.resolve(c);
      return blob.slice(o, o + passo).arrayBuffer().then(function (b) { c = crc32(new Uint8Array(b), c); return proximo(o + passo); });
    }
    return proximo(0);
  }
  function montarZip(arquivos) {
    var partes = [], indice = [], pos = 0, enc = new TextEncoder();
    function cabecalho(n, campos) { var v = new DataView(new ArrayBuffer(n)); campos.forEach(function (x) { if (x[2] === 2) v.setUint16(x[0], x[1], true); else v.setUint32(x[0], x[1], true); }); return new Uint8Array(v.buffer); }
    return arquivos.reduce(function (p, a) {
      return p.then(function () { return crcDoBlob(a.blob); }).then(function (crc) {
        var nome = enc.encode(a.nome), t = a.blob.size;
        if (pos + t > 0xfffffff0 || indice.length >= 0xfffe * 2) throw new Error('A estante passa de 4 GB: baixe os livros um a um.');
        var local = cabecalho(30, [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x800, 2], [14, crc, 4], [18, t, 4], [22, t, 4], [26, nome.length, 2]]);
        indice.push(cabecalho(46, [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x800, 2], [16, crc, 4], [20, t, 4], [24, t, 4], [28, nome.length, 2], [42, pos, 4]]), nome);
        partes.push(local, nome, a.blob);
        pos += 30 + nome.length + t;
      });
    }, Promise.resolve()).then(function () {
      var tam = indice.reduce(function (s, x) { return s + x.length; }, 0), n = indice.length / 2;
      var fim = cabecalho(22, [[0, 0x06054b50, 4], [8, n, 2], [10, n, 2], [12, tam, 4], [16, pos, 4]]);
      return new Blob(partes.concat(indice, [fim]), { type: 'application/zip' });
    });
  }
  function tamanhoLegivel(n) {
    if (!(n > 0)) return '0 MB';
    if (n >= 1e9) return (n / 1073741824).toFixed(1).replace('.', ',') + ' GB';
    return n < 104857 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(n < 10485760 ? 1 : 0).replace('.', ',') + ' MB';
  }

  var API = { letrasDe: letrasDe, folhaEmImagem: folhaEmImagem, ocrTrazMais: ocrTrazMais, textoDasAnotacoes: textoDasAnotacoes, semCabecalho: semCabecalho, emendarPaginas: emendarPaginas, lotes: lotes, numerosSumidos: numerosSumidos, linhasDoOcr: linhasDoOcr, temDocumento: temDocumento, ehTraduzivel: ehTraduzivel, chaveTexto: chaveTexto, idiomaDoTexto: idiomaDoTexto, semMoldura: semMoldura, pedacos: pedacos, paragrafosDoPdf: paragrafosDoPdf, paragrafosDoOcr: paragrafosDoOcr, acharTrecho: acharTrecho, abrirZipBlob: abrirZipBlob, montarZip: montarZip, crc32: crc32, tamanhoLegivel: tamanhoLegivel, frases: frases, minutos: minutos, chaveDia: chaveDia, sequencia: sequencia, livroSeguro: livroSeguro, juntar: juntar, caixaDoConteudo: caixaDoConteudo, resolver: resolver, externo: externo, temEsquema: temEsquema, lerContainer: lerContainer, lerPacote: lerPacote, sumarioDoNav: sumarioDoNav, sumarioDoNcx: sumarioDoNcx, temDrm: temDrm, estilosDoCss: estilosDoCss, montar: montar, paragrafos: paragrafos, semAcento: semAcento, ocorrencias: ocorrencias, textoCorrido: textoCorrido, mantemHifen: mantemHifen, girarRet: girarRet, juntarRets: juntarRets, buscar: buscar, andamento: andamento, localizar: localizar, tipoDe: tipoDe, tituloDoArquivo: tituloDoArquivo, notasEmTexto: notasEmTexto };
  raiz.PaulusLeitorNucleo = API;
  if (typeof module === 'object' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);

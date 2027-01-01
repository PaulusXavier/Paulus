// Leitor do Paulus: preencher e assinar na própria folha (assinatura desenhada, texto, data, ✓ e ✗) e imprimir.
// Nada sai do aparelho e o arquivo original não muda: o resultado é uma cópia.
// A assinatura é um desenho: não tem a validade de assinatura digital (ICP-Brasil ou gov.br).
// Testado em tests/leitor-assinar.test.mjs.
(function (raiz) {
  'use strict';
  var CHAVE = 'paulus-leitor-assinatura', TETO_IMPRESSAO = 60;

  // a fonte padrão do PDF só escreve o alfabeto latino
  function textoSeguro(t) { return String(t || '').replace(/\s+/g, ' ').replace(/[^\x20-\x7e\xa0-\xff–—‘’“”•…€]/g, '').trim(); }

  // grava os itens (em pontos do PDF; x,y = canto de baixo à esquerda como aparece na tela)
  function gravar(PDFLib, bytes, itens) {
    return PDFLib.PDFDocument.load(bytes).then(function (doc) {
      return doc.embedFont(PDFLib.StandardFonts.Helvetica).then(function (fonte) {
        return itens.reduce(function (antes, it) {
          return antes.then(function () {
            var pg = doc.getPage(it.pag - 1), giro = PDFLib.degrees(it.rot || 0);
            if (it.png) return doc.embedPng(it.png).then(function (img) { pg.drawImage(img, { x: it.x, y: it.y, width: it.w, height: it.h, rotate: giro }); });
            var r = (it.rot || 0) * Math.PI / 180, sobe = it.h * 0.22;   // linha de base um pouco acima da caixa
            pg.drawText(textoSeguro(it.texto), { x: it.x - Math.sin(r) * sobe, y: it.y + Math.cos(r) * sobe, size: it.h * 0.8, font: fonte, rotate: giro, color: PDFLib.rgb(0.05, 0.05, 0.2) });
            return null;
          });
        }, Promise.resolve()).then(function () { return doc.save(); });
      });
    });
  }

  function h(tag, at, filhos) {
    var e = document.createElement(tag);
    Object.keys(at || {}).forEach(function (k) {
      if (k === 'text') e.textContent = at[k]; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), at[k]); else e.setAttribute(k, at[k]);
    });
    (filhos || []).forEach(function (f) { if (f) e.appendChild(f); });
    return e;
  }
  function botao(rotulo, fn, cls) { return h('button', { type: 'button', class: 'as-bt ' + (cls || ''), text: rotulo, onclick: fn }); }
  function dialogo(rotulo, filhos, cls) {
    var d = h('dialog', { class: 'lv-as ' + (cls || ''), 'aria-label': rotulo }, filhos);
    ['keydown', 'drop', 'dragover', 'paste'].forEach(function (t) { d.addEventListener(t, function (e) { e.stopPropagation(); }); });
    document.body.appendChild(d); d.showModal();
    return d;
  }
  function tirar(d) { d.close(); d.remove(); }

  function guardada() { try { return JSON.parse(localStorage.getItem(CHAVE)); } catch (e) { return null; } }

  // quadro para desenhar a assinatura; devolve só o retângulo riscado, com fundo transparente
  function desenharAssinatura(usar) {
    var c = h('canvas', { width: '900', height: '300', class: 'as-quadro', 'aria-label': 'Desenhe a assinatura' }), x = c.getContext('2d');
    var lembrar = h('input', { type: 'checkbox' }), riscando = false, cx = null;
    x.lineWidth = 5; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#0d1033';
    function ponto(e) { var r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; }
    function alargar(p) { cx = cx ? [Math.min(cx[0], p[0]), Math.min(cx[1], p[1]), Math.max(cx[2], p[0]), Math.max(cx[3], p[1])] : [p[0], p[1], p[0], p[1]]; }
    c.addEventListener('pointerdown', function (e) { riscando = true; c.setPointerCapture(e.pointerId); var p = ponto(e); alargar(p); x.beginPath(); x.moveTo(p[0], p[1]); });
    c.addEventListener('pointermove', function (e) { if (!riscando) return; var p = ponto(e); alargar(p); x.lineTo(p[0], p[1]); x.stroke(); });
    c.addEventListener('pointerup', function () { riscando = false; });
    c.addEventListener('pointercancel', function () { riscando = false; });
    var d = dialogo('Desenhar assinatura', [
      h('p', { text: 'Assine dentro do quadro com o dedo ou o mouse.' }), c,
      h('label', {}, [lembrar, h('span', { text: ' Lembrar neste aparelho (não marque em aparelho compartilhado)' })]),
      h('div', { class: 'as-linha' }, [
        botao('Limpar', function () { x.clearRect(0, 0, c.width, c.height); cx = null; }),
        botao('Cancelar', function () { tirar(d); }),
        botao('Usar assinatura', function () {
          if (!cx || cx[2] - cx[0] < 20) return;
          var m = 8, ox = Math.max(0, cx[0] - m), oy = Math.max(0, cx[1] - m);
          var w = Math.min(c.width, cx[2] + m) - ox, a = Math.min(c.height, cx[3] + m) - oy, s = h('canvas', { width: Math.ceil(w), height: Math.ceil(a) });
          s.getContext('2d').drawImage(c, ox, oy, w, a, 0, 0, w, a);
          var ass = { png: s.toDataURL('image/png'), razao: w / a };
          if (lembrar.checked) { try { localStorage.setItem(CHAVE, JSON.stringify(ass)); } catch (e) { /* sem espaço */ } }
          tirar(d); usar(ass);
        }, 'as-forte')
      ])
    ], 'as-pequeno');
  }

  function marcaPng(simbolo) {
    var c = h('canvas', { width: '120', height: '120' }), x = c.getContext('2d');
    x.strokeStyle = '#0d1033'; x.lineWidth = 16; x.lineCap = 'round'; x.beginPath();
    if (simbolo === 'v') { x.moveTo(12, 66); x.lineTo(46, 102); x.lineTo(108, 18); } else { x.moveTo(18, 18); x.lineTo(102, 102); x.moveTo(102, 18); x.lineTo(18, 102); }
    x.stroke(); return c.toDataURL('image/png');
  }

  // o: { pj, blob, pagina, PDFLib, nome, pronto(arquivo), falha(mensagem) }
  function preencher(o) {
    var doc, tarefa, n = o.pagina || 1, itens = [], escolhido = null, base = null, vez = 0;
    var folha = h('div', { class: 'as-folha' }), tela = h('canvas'), onde = h('span', { role: 'status' }), dica = h('p', { class: 'as-dica', role: 'status' });
    folha.appendChild(tela);
    function avisar(t) { dica.textContent = t; }
    function posicionar(it) {
      var e = it.el, k = tela.clientWidth / base.width;
      e.style.left = it.x * k + 'px'; e.style.top = it.y * k + 'px'; e.style.height = it.h * k + 'px';
      if (it.png) e.style.width = it.w * k + 'px'; else { e.style.fontSize = it.h * k * 0.8 + 'px'; e.style.lineHeight = it.h * k + 'px'; }
    }
    function escolher(it) { escolhido = it; itens.forEach(function (i) { if (i.el) i.el.classList.toggle('as-sel', i === it); }); }
    function montar(it) {
      var e = h('div', { class: 'as-item', tabindex: '0' }, [it.png ? h('img', { src: it.png, alt: 'Marca ou assinatura', draggable: 'false' }) : h('span', { text: it.texto })]);
      it.el = e; folha.appendChild(e);
      var de = null;
      e.addEventListener('pointerdown', function (ev) { ev.preventDefault(); escolher(it); e.focus(); e.setPointerCapture(ev.pointerId); de = [ev.clientX, ev.clientY, it.x, it.y]; });
      e.addEventListener('pointermove', function (ev) {
        if (!de) return; var k = tela.clientWidth / base.width;
        it.x = Math.min(Math.max(0, de[2] + (ev.clientX - de[0]) / k), base.width - 8); it.y = Math.min(Math.max(0, de[3] + (ev.clientY - de[1]) / k), base.height - 8); posicionar(it);
      });
      e.addEventListener('pointerup', function () { de = null; });
      e.addEventListener('pointercancel', function () { de = null; });
      e.addEventListener('focus', function () { escolher(it); });
      e.addEventListener('keydown', function (ev) {
        var p = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[ev.key];
        if (p) { ev.preventDefault(); it.x += p[0]; it.y += p[1]; posicionar(it); } else if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); remover(); }
      });
      posicionar(it);
    }
    function remover() { if (!escolhido) return; escolhido.el.remove(); itens.splice(itens.indexOf(escolhido), 1); escolhido = null; }
    function tamanho(f) { if (!escolhido) return avisar('Toque num item para mudar o tamanho.'); escolhido.h *= f; if (escolhido.w) escolhido.w *= f; posicionar(escolhido); }
    function novo(dados) {
      if (!base) return;
      var it = { pag: n, x: base.width * 0.35, y: base.height * (0.4 + (itens.length % 6) * 0.05) };
      Object.keys(dados).forEach(function (k) { it[k] = dados[k]; });
      itens.push(it); montar(it); escolher(it); avisar('Arraste até o lugar certo.');
    }
    function assinatura(a) { var l = base.width * 0.3; novo({ png: a.png, w: l, h: l / a.razao }); }
    function mostrar(p) {
      var meu = ++vez; n = Math.min(Math.max(1, p), doc.numPages); base = null; escolhido = null;
      Array.prototype.slice.call(folha.querySelectorAll('.as-item')).forEach(function (e) { e.remove(); });
      onde.textContent = n + ' de ' + doc.numPages;
      return doc.getPage(n).then(function (pg) {
        if (meu !== vez) return null;
        var v = pg.getViewport({ scale: 1 }), largura = Math.min(900, folha.parentNode.clientWidth - 16), vp = pg.getViewport({ scale: largura / v.width * Math.min(2, window.devicePixelRatio || 1) });
        var c = h('canvas', { width: Math.floor(vp.width), height: Math.floor(vp.height) }); c.style.width = largura + 'px';
        return pg.render({ canvasContext: c.getContext('2d'), canvas: c, viewport: vp }).promise.then(function () {
          if (meu !== vez) return;
          folha.replaceChild(c, tela); tela = c; base = v;
          itens.forEach(function (i) { if (i.pag === n) montar(i); });
        });
      });
    }
    function fechar() { vez++; tirar(d); tarefa.destroy(); }
    function sair() { if (!itens.length || window.confirm('Sair sem salvar o que você colocou?')) fechar(); }
    function salvar() {
      if (!itens.length) return avisar('Coloque ao menos um item na folha.');
      avisar('Montando a cópia…');
      Promise.all(itens.map(function (it) {
        return doc.getPage(it.pag).then(function (pg) {
          var v = pg.getViewport({ scale: 1 }), p = v.convertToPdfPoint(it.x, it.y + it.h);
          return { pag: it.pag, png: it.png, texto: it.texto, x: p[0], y: p[1], w: it.w, h: it.h, rot: v.rotation };
        });
      })).then(function (prontos) {
        return o.blob.arrayBuffer().then(function (b) { return gravar(o.PDFLib, b, prontos); });
      }).then(function (bytes) {
        var nome = String(o.nome || 'documento.pdf').replace(/(\.pdf)?$/i, ' (preenchido).pdf');
        fechar(); o.pronto(new File([bytes], nome, { type: 'application/pdf' }));
      }).catch(function (e) { avisar(/encrypt/i.test(e && e.message) ? 'Este PDF é protegido. Use "Remover senha" nas ferramentas e tente na cópia.' : 'Não consegui salvar: ' + ((e && e.message) || 'erro desconhecido') + '.'); });
    }
    var d = dialogo('Preencher e assinar', [
      h('div', { class: 'as-linha as-topo' }, [botao('Fechar', sair), h('strong', { text: 'Preencher e assinar' }), botao('Salvar cópia', salvar, 'as-forte')]),
      h('div', { class: 'as-linha' }, [
        botao('Assinatura', function () { if (!base) return; var a = guardada(); if (a && window.confirm('Usar a assinatura guardada?\n\nCancelar desenha outra e apaga a guardada.')) return assinatura(a); try { localStorage.removeItem(CHAVE); } catch (e) { /* ok */ } desenharAssinatura(assinatura); }),
        botao('Texto', function () { var t = textoSeguro(window.prompt('Texto a escrever na folha:')); if (t) novo({ texto: t, h: 16 }); }),
        botao('Data', function () { novo({ texto: new Date().toLocaleDateString('pt-BR'), h: 16 }); }),
        botao('✓', function () { novo({ png: marcaPng('v'), w: 14, h: 14 }); }),
        botao('✗', function () { novo({ png: marcaPng('x'), w: 14, h: 14 }); }),
        botao('A−', function () { tamanho(1 / 1.15); }), botao('A+', function () { tamanho(1.15); }), botao('Apagar', remover)
      ]),
      dica,
      h('div', { class: 'as-rolo' }, [folha]),
      h('div', { class: 'as-linha' }, [botao('‹ Anterior', function () { if (doc) mostrar(n - 1); }), onde, botao('Próxima ›', function () { if (doc) mostrar(n + 1); })])
    ]);
    d.addEventListener('cancel', function (e) { e.preventDefault(); sair(); });
    avisar('A assinatura desenhada não tem validade de assinatura digital.');
    o.blob.arrayBuffer().then(function (b) { tarefa = o.pj.getDocument({ data: new Uint8Array(b) }); return tarefa.promise; })
      .then(function (x) { doc = x; return mostrar(n); })
      .catch(function (e) { fechar(); o.falha(e && e.name === 'PasswordException' ? 'Este PDF tem senha. Use "Remover senha" e tente na cópia.' : 'Não consegui abrir este PDF para preencher.'); });
  }

  // a CSP não deixa usar iframe: as páginas viram imagens e a própria tela é impressa
  function imprimir(pj, blob, avisar) {
    var area = h('div', { id: 'lv-impressao' }), urls = [], tarefa;
    function limpar() { document.body.classList.remove('lv-imprimindo'); area.remove(); urls.forEach(function (u) { URL.revokeObjectURL(u); }); if (tarefa) tarefa.destroy(); }
    avisar('Preparando a impressão…');
    return blob.arrayBuffer().then(function (b) { tarefa = pj.getDocument({ data: new Uint8Array(b) }); return tarefa.promise; }).then(function (doc) {
      if (doc.numPages > TETO_IMPRESSAO) throw new Error('São ' + doc.numPages + ' páginas; imprimo até ' + TETO_IMPRESSAO + ' por vez. Use "Extrair páginas" antes.');
      var fila = Promise.resolve();
      for (var i = 1; i <= doc.numPages; i++) (function (n) {
        fila = fila.then(function () { return doc.getPage(n); }).then(function (pg) {
          var vp = pg.getViewport({ scale: 2 }), c = h('canvas', { width: Math.floor(vp.width), height: Math.floor(vp.height) });
          return pg.render({ canvasContext: c.getContext('2d'), canvas: c, viewport: vp, intent: 'print' }).promise.then(function () {
            return new Promise(function (ok) { c.toBlob(ok, 'image/jpeg', 0.92); });
          }).then(function (j) {
            var img = h('img', { alt: 'Página ' + n }); urls.push(img.src = URL.createObjectURL(j)); area.appendChild(img); c.width = c.height = 0;
            return img.decode();
          });
        });
      })(i);
      return fila;
    }).then(function () {
      document.body.appendChild(area); document.body.classList.add('lv-imprimindo');
      window.addEventListener('afterprint', limpar, { once: true });
      avisar('Abrindo a impressão…'); window.print();
    }).catch(function (e) { limpar(); avisar(e && e.name === 'PasswordException' ? 'Este PDF tem senha: remova a senha para imprimir.' : (e && e.message) || 'Não consegui imprimir.'); });
  }

  raiz.PaulusLeitorAssinar = { textoSeguro: textoSeguro, gravar: gravar, preencher: preencher, imprimir: imprimir };
})(typeof window !== 'undefined' ? window : globalThis);

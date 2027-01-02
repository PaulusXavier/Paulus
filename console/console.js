// Console do Paulus: tela de conversa em tela cheia (carregada por login.js depois do login).
// Sem innerHTML: todo texto entra por textContent; Markdown é desenhado por nós, nó a nó.
(function () {
  'use strict';
  var P = window.Paulus;
  var $ = function (id) { return document.getElementById(id); };
  var st = $('st');
  if (!P) { if (st) st.textContent = 'ERRO: paulus.v1.js NÃO CARREGOU'; return; }

  var meta = document.querySelector('meta[name="paulus-endpoint"]');
  var ENDPOINT = (meta && meta.content || '').replace(/\/+$/, '');
  var reduzido = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Posição do aparelho para rotas ("saindo daqui", "como chegar ao X"). O Paulus nunca pede o GPS por conta própria:
  // quem pede é este console, só quando a pergunta fala da posição de quem pergunta, e o navegador ainda pergunta se pode.
  // A posição fica só na memória desta aba (2 min), não vai ao Worker nem à IA e não aparece na tela.
  var posicao = null, ultimoPedido = '';
  var QUER_POSICAO = /\b(daqui|aqui|onde (eu )?(estou|me encontro)|meu local|de mim|perto de mim|(minha|da minha|de minha) (posicao|localizacao)|localizacao atual|como (chegar|ir)|(rota|trajeto|caminho) (ate|para|pra))\b/;
  function semAcento(t) { return String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function posicaoDoAparelho() {
    return QUER_POSICAO.test(semAcento(ultimoPedido)) ? obterPosicao() : Promise.resolve(null);
  }
  function obterPosicao() {
    if (posicao && Date.now() - posicao.t < 120000) return Promise.resolve({ lat: posicao.lat, lng: posicao.lng });
    var kp = $('kp');
    var sai = function (txt, cls) { if (kp) { kp.textContent = txt; kp.className = cls || ''; } };
    if (!navigator.geolocation || !window.isSecureContext) { sai('INDISPONÍVEL', 'er'); return Promise.resolve(null); }
    sai('OBTENDO…', 'av');
    return new Promise(function (resolve) {
      navigator.geolocation.getCurrentPosition(function (p) {
        posicao = { lat: p.coords.latitude, lng: p.coords.longitude, t: Date.now() };
        sai('OBTIDA' + (p.coords.accuracy ? ' ±' + Math.round(p.coords.accuracy) + ' m' : ''), 'ok');
        resolve({ lat: posicao.lat, lng: posicao.lng });
      }, function (e) {
        sai(e && e.code === 1 ? 'NEGADA' : 'SEM SINAL', 'er'); resolve(null);
      }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
    });
  }

  P.init({
    app: 'paulus',
    endpoint: ENDPOINT || undefined,
    pdfProtegerLocal: true,
    conhecimentoUrl: 'conhecimento.json',
    aparelho: posicaoDoAparelho,
    lugaresUrl: 'lugares-boa-vista.json'
  });

  var log = $('log'), q = $('q'), go = $('go'), fl = $('fl'), pi = $('pi'), sl = $('sl'), tb = $('tb'), dn = $('dn');
  var anexos = [];            // File[]
  var ultimaTabelaCriada = null;   // última tabela montada no chat ({titulo, cab, linhas}), para "mais 5 linhas", "some a coluna Valor"...
  var docAtivo = null;        // documento lido ({nome, texto}) que segue valendo nas próximas perguntas até a pessoa tirar
  var ultimosArqs = null;      // anexos que ainda não viraram documento em uso (ex.: depois de uma edição de PDF): "resume isso" volta a eles
  var ultimoGrafico = null;   // última resposta com gráfico (um só ou panorama): "baixar em png", "adicionar ao relatório", "salvar receita X" e "agora em tons frios" valem para ela
  var ultimaBusca = null;    // última resposta de busca no cadastro (pessoa/curso/lista): "baixar em pdf" escrito no chat baixa o resultado dela
  var transcricao = [];       // [{papel, texto}] para exportar
  var ocupado = false, vozLigada = false, envioAtual = 0, atual = null;
  var lerLS = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var gravarLS = function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* segue */ } };

  // ------------------------------------------------------------ utilidades de DOM
  function h(tag, attrs, filhos) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') el.textContent = attrs[k];
      else if (k === 'class') el.className = attrs[k];
      else if (k === 'on') Object.keys(attrs.on).forEach(function (e) { el.addEventListener(e, attrs.on[e]); });
      else el.setAttribute(k, attrs[k]);
    });
    (filhos || []).forEach(function (f) { if (f) el.appendChild(typeof f === 'string' ? document.createTextNode(f) : f); });
    return el;
  }
  function btn(rotulo, fn, titulo) { return h('button', { type: 'button', text: rotulo, title: titulo || rotulo, on: { click: fn } }); }
  // Estado do núcleo: idle | busy | listen | speak | erro. Muda a cor do ponto de status, o núcleo animado e o painel lateral.
  var TEXTO_ESTADO = { idle: 'EM ESPERA', busy: 'PENSANDO…', listen: 'OUVINDO…', speak: 'FALANDO…', erro: 'FALHA' };
  var nucleo = null, reagirMascote = null, estadoAtual = 'idle';
  // Sons discretos de interface (WebAudio, sem arquivo). Desligados por padrão; /som liga e desliga.
  var somLigado = false, ctxSom = null;
  var bip = function (f1, f2, dur, vol) {
    if (!somLigado) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ctxSom = ctxSom || new AC(); if (ctxSom.state === 'suspended') ctxSom.resume();
      var t0 = ctxSom.currentTime, o = ctxSom.createOscillator(), g = ctxSom.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(f1, t0); o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.05, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(ctxSom.destination); o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) { /* sem áudio: segue */ }
  };
  // Texto que "se decifra" (efeito de HUD): letras embaralhadas que se resolvem da esquerda para a direita.
  var GLIFOS = '\u2588\u2593\u2592\u2591#0123456789/<>+';
  function decod(el, final, ms) {
    if (!el) return;
    el.textContent = final;
    if (reduzido) return;
    var n = final.length, t0 = 0, dur = ms || 520;
    function f(now) {
      if (!el.isConnected) return;
      if (!t0) t0 = now;
      var p = Math.min(1, (now - t0) / dur), k = Math.floor(p * n), s = '', i, c;
      for (i = 0; i < n; i++) { c = final.charAt(i); s += (i < k || /[\s.,:·\-–—]/.test(c)) ? c : GLIFOS.charAt(Math.floor(Math.random() * GLIFOS.length)); }
      el.textContent = p < 1 ? s : final;
      if (p < 1) requestAnimationFrame(f);
    }
    requestAnimationFrame(f);
  }
  // Legenda grande do que está sendo dito (ditado e modo voz).
  var cap = $('cap');
  function legenda(t, parcial) {
    if (!cap) return;
    cap.textContent = '';
    if (!t) return;
    cap.appendChild(document.createTextNode(t));
    if (parcial) cap.appendChild(h('span', { class: 'cur' }));
  }
  function status(t) { if (st) st.textContent = t; var kn = $('kn'); if (kn) kn.textContent = t.replace('…', ''); }
  function estadoUI(e) {
    var antes = estadoAtual; estadoAtual = e; document.body.setAttribute('data-estado', e);
    if (antes !== e) { try { if (navigator.vibrate) { if (e === 'listen') navigator.vibrate(18); else if (e === 'erro') navigator.vibrate([25, 50, 25]); } } catch (_) { /* ok */ } }   // celular: toque leve ao começar a ouvir e ao falhar
    status(TEXTO_ESTADO[e] || TEXTO_ESTADO.idle);
    var kn = $('kn'); if (kn) kn.className = e === 'idle' ? 'ok' : e === 'erro' ? 'er' : 'av';
    if (nucleo) nucleo.estado(e);
  }
  function hora2() { var d = new Date(); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function perto() { return log.scrollHeight - log.scrollTop - log.clientHeight < 80; }
  function rolar(forca) { if (forca || perto()) log.scrollTop = log.scrollHeight; }
  function ajustarBarra() { document.documentElement.style.setProperty('--bar', ($('bar').offsetHeight + 24) + 'px'); }

  // ------------------------------------------------------------ Markdown seguro (v2)
  // Entende: títulos, negrito, itálico, ~~riscado~~, `código`, links, citação (>), linha (---), listas aninhadas
  // (com número inicial e tarefas [ ]/[x]), tabelas com alinhamento e blocos de código com a linguagem.
  // Enquanto a resposta ainda chega (parcial), segura o que ainda está incompleto (linha de tabela cortada,
  // ** ou ` sem fechar) para o texto não "piscar" com símbolos soltos.
  var SVGNS = 'http://www.w3.org/2000/svg';
  function svgEl(tag, at) { var e = document.createElementNS(SVGNS, tag); Object.keys(at || {}).forEach(function (k) { e.setAttribute(k, at[k]); }); return e; }
  // ícones de traço (24×24); cada "|" separa um caminho
  var ICO = {
    copiar: 'M9 9h11v11H9z|M5 15V6a2 2 0 0 1 2-2h9',
    compartilhar: 'M12 15V4|M8 8l4-4 4 4|M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6',
    certo: 'M5 12.5l4.5 4.5L19 7.5',
    util: 'M7 11v9H4v-9z|M7 11l3.6-6.6A2 2 0 0 1 14 5.4V9h5.2a1.6 1.6 0 0 1 1.6 1.9l-1.2 6.4A2 2 0 0 1 17.7 19H7',
    naoutil: 'M17 13V4h3v9z|M17 13l-3.6 6.6A2 2 0 0 1 10 18.6V15H4.8a1.6 1.6 0 0 1-1.6-1.9l1.2-6.4A2 2 0 0 1 6.3 5H17',
    refazer: 'M20 11a8 8 0 1 0-2.4 5.7|M20 4.5V11h-6.5',
    curto: 'M5 8h14|M5 16h8',
    longo: 'M5 6h14|M5 12h14|M5 18h9',
    ouvir: 'M4 9v6h4l5 4V5L8 9z|M16.5 9a4 4 0 0 1 0 6',
    fonte: 'M6 3h9l4 4v14H6z|M14 3v5h5|M9 13h7M9 17h7',
    seta: 'M9 6l6 6-6 6',
    aviso: 'M12 4l9 16H3z|M12 10v4M12 17.5v.5',
    mais: 'M5 12h.01M12 12h.01M19 12h.01'
  };
  function ico(nome) {
    var s = svgEl('svg', { viewBox: '0 0 24 24', class: 'ic', 'aria-hidden': 'true', focusable: 'false' });
    String(ICO[nome] || '').split('|').forEach(function (d) { s.appendChild(svgEl('path', { d: d })); });
    return s;
  }
  function seguro(url) { return /^(https?:\/\/|mailto:)/i.test(url); }
  var RE_INLINE = /(`[^`\n]+`)|(\*\*[^\n]+?\*\*)|(~~[^~\n]+~~)|(\*[^*\s][^*\n]*\*)|(\[[^\]\n]+\]\([^)\s]+\))|(https?:\/\/[^\s<)]+)/g;
  function inline(pai, txt) {
    var re = new RegExp(RE_INLINE.source, 'g'), ult = 0, m;
    while ((m = re.exec(txt))) {
      if (m.index > ult) pai.appendChild(document.createTextNode(txt.slice(ult, m.index)));
      var s = m[0];
      if (m[1]) pai.appendChild(h('code', { text: s.slice(1, -1) }));
      else if (m[2]) { var st2 = h('strong'); inline(st2, s.slice(2, -2)); pai.appendChild(st2); }
      else if (m[3]) { var dl = h('del'); inline(dl, s.slice(2, -2)); pai.appendChild(dl); }
      else if (m[4]) { var em = h('em'); inline(em, s.slice(1, -1)); pai.appendChild(em); }
      else if (m[5]) {
        var mm = /\[([^\]]+)\]\(([^)\s]+)\)/.exec(s);
        if (seguro(mm[2])) pai.appendChild(h('a', { href: mm[2], target: '_blank', rel: 'noopener noreferrer', text: mm[1] }));
        else pai.appendChild(document.createTextNode(mm[1]));
      } else {
        var fim = /[.,;:!?]+$/.exec(s), url = fim ? s.slice(0, fim.index) : s;
        pai.appendChild(h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', text: url }));
        if (fim) pai.appendChild(document.createTextNode(fim[0]));
      }
      ult = m.index + s.length;
    }
    if (ult < txt.length) pai.appendChild(document.createTextNode(txt.slice(ult)));
  }
  function copiar(texto, botao) {
    var lb = botao && (botao.querySelector && botao.querySelector('.bl') || botao);
    var ok = function () { if (lb) { var o = lb.textContent; lb.textContent = 'Copiado'; if (botao.classList) botao.classList.add('feito'); setTimeout(function () { lb.textContent = o; if (botao.classList) botao.classList.remove('feito'); }, 1400); } };
    // Cópia antiga (sem permissão do clipboard ou fora de HTTPS): só diz "Copiado" se o navegador confirmou; senão avisa, para ninguém colar texto velho achando que copiou.
    function antiga() {
      var t = h('textarea'); t.value = texto; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0'; document.body.appendChild(t); t.select();
      var feito = false; try { feito = document.execCommand('copy'); } catch (e) { feito = false; }
      t.remove();
      if (feito) ok(); else aviso('Não consegui copiar. Selecione o texto e copie manualmente.');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(texto).then(ok, antiga);
    else antiga();
  }
  // ------------------------------------------------------------ desenhos (SVG feito pela IA)
  // A IA escreve o SVG num bloco ```svg. Nada dele vai para a página como está: o texto é lido como XML, só formas simples e atributos conhecidos
  // passam (sem script, style, link, imagem, foreignObject nem url() para fora), é reescrito e entra em <img> (que nunca executa script).
  var NS_SVG = 'http://www.w3.org/2000/svg';
  var SVG_TAGS = { svg: 1, g: 1, defs: 1, title: 1, desc: 1, path: 1, rect: 1, circle: 1, ellipse: 1, line: 1, polyline: 1, polygon: 1, text: 1, tspan: 1, lineargradient: 1, radialgradient: 1, stop: 1, marker: 1, clippath: 1, pattern: 1, symbol: 1, use: 1, filter: 1, fegaussianblur: 1, fedropshadow: 1, feoffset: 1, feflood: 1, fecomposite: 1, femerge: 1, femergenode: 1 };
  var SVG_ATTR = {};
  ('viewbox x y cx cy r rx ry x1 y1 x2 y2 width height d points transform fill stroke stroke-width stroke-dasharray stroke-linecap stroke-linejoin opacity fill-opacity stroke-opacity fill-rule id offset stop-color stop-opacity gradientunits gradienttransform fx fy text-anchor font-size font-family font-weight font-style dominant-baseline dx dy marker-start marker-mid marker-end markerwidth markerheight refx refy orient markerunits preserveaspectratio letter-spacing text-decoration stroke-miterlimit stroke-dashoffset clip-path filter patternunits patterntransform clippathunits filterunits href stddeviation in in2 result flood-color flood-opacity operator textlength lengthadjust paint-order baseline-shift xmlns').split(' ').forEach(function (a) { SVG_ATTR[a] = 1; });
  function valorSvgOk(nome, v) {
    if (v.length > 6000 || /[<>]|&#|javascript:|data:|expression\(|@import/i.test(v)) return false;
    if (/url\s*\(/i.test(v) && !/^url\(#[\w-]+\)$/.test(v.trim())) return false;     // url(#id) só para o próprio desenho
    if (nome === 'transform' || nome === 'gradienttransform') return /^[\d\s.,()+\-a-z]*$/i.test(v);
    if (nome === 'font-family') return /^[\w\s,'"-]*$/.test(v);
    if (nome === 'id') return /^[\w-]+$/.test(v);
    if (nome === 'href') return /^#[\w-]+$/.test(v);                          // <use> só aponta para dentro do próprio desenho
    if (nome === 'clip-path' || nome === 'filter') return /^url\(#[\w-]+\)$/.test(v.trim());
    return true;
  }
  function svgSeguro(src) {
    src = String(src || '').trim();
    if (src.length > 60000 || !/^<svg[\s>]/i.test(src)) return null;
    // antes de ler: tira <script>...</script> e atributos onXXX do TEXTO. A limpeza de verdade é a de baixo; isto só evita que o navegador
    // tente compilar um manipulador de evento (a política de segurança bloqueia, mas o erro polui o console).
    src = src.replace(/<script\b[\s\S]*?<\/script\s*>/gi, '').replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
    if (!/^<svg\b[^>]*\sxmlns\s*=/i.test(src)) src = src.replace(/^<svg\b/i, '<svg xmlns="' + NS_SVG + '"');
    var doc; try { doc = new DOMParser().parseFromString(src, 'image/svg+xml'); } catch (e) { return null; }
    var raiz = doc && doc.documentElement;
    if (!raiz || raiz.localName !== 'svg' || raiz.namespaceURI !== NS_SVG || doc.getElementsByTagName('parsererror').length) return null;
    var n = 0;
    function limpar(no) {
      Array.prototype.slice.call(no.childNodes).forEach(function (f) {
        if (f.nodeType === 3) return;
        if (f.nodeType !== 1) { no.removeChild(f); return; }                 // comentário, CDATA, instrução
        if (f.namespaceURI !== NS_SVG || !SVG_TAGS[f.localName.toLowerCase()] || ++n > 800) { no.removeChild(f); return; }
        Array.prototype.slice.call(f.attributes).forEach(function (a) {
          var nm = a.name.toLowerCase();
          if (nm === 'xmlns' || (a.namespaceURI && a.namespaceURI !== 'http://www.w3.org/2000/xmlns/')) { if (nm !== 'xmlns') f.removeAttributeNode(a); return; }
          if (!SVG_ATTR[nm] || !valorSvgOk(nm, a.value)) f.removeAttributeNode(a);
        });
        limpar(f);
      });
    }
    limpar(raiz);
    // <use>: só para um elemento do próprio desenho que não contenha outro <use> (sem laço nem explosão), no máximo 150
    var usos = Array.prototype.slice.call(raiz.getElementsByTagName('use')), nu = 0;
    usos.forEach(function (u) {
      var alvo = (u.getAttribute('href') || '').slice(1), ok = !!alvo && nu < 150 && !(u.parentNode && /^(defs|symbol|pattern|clippath|marker)$/i.test(u.parentNode.localName));
      if (ok) { var el = null; Array.prototype.forEach.call(raiz.getElementsByTagName('*'), function (e) { if (!el && e.getAttribute('id') === alvo) el = e; }); ok = !!el && el !== u && !el.getElementsByTagName('use').length && !el.contains(u); }
      if (ok) nu++; else if (u.parentNode) u.parentNode.removeChild(u);
    });
    var vb = (raiz.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
    if (vb.length !== 4 || vb.some(function (v) { return !isFinite(v); }) || vb[2] <= 0 || vb[3] <= 0) {
      var w0 = parseFloat(raiz.getAttribute('width')), h0 = parseFloat(raiz.getAttribute('height'));
      vb = [0, 0, w0 > 0 ? w0 : 800, h0 > 0 ? h0 : 600]; raiz.setAttribute('viewBox', vb.join(' '));
    }
    raiz.removeAttribute('width'); raiz.removeAttribute('height'); raiz.setAttribute('xmlns', NS_SVG);
    return { svg: new XMLSerializer().serializeToString(raiz), w: vb[2], h: vb[3] };
  }
  function baixarPng(d, uri) {
    var im = new Image();
    im.onload = function () {
      var esc = Math.min(4, Math.max(1, 2400 / d.w), 4096 / Math.max(d.w, d.h)), cv = document.createElement('canvas'); cv.width = Math.round(d.w * esc); cv.height = Math.round(d.h * esc);
      var c2 = cv.getContext('2d'); c2.fillStyle = '#fff'; c2.fillRect(0, 0, cv.width, cv.height); c2.drawImage(im, 0, 0, cv.width, cv.height);
      try {
        cv.toBlob(function (b) {
          if (!b) { aviso('Não consegui gerar o PNG.'); return; }
          var url = URL.createObjectURL(b), a = h('a', { href: url, download: 'desenho-paulus.png' }); document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        }, 'image/png');
      } catch (e) { aviso('Não consegui gerar o PNG.'); }
    };
    im.onerror = function () { aviso('Não consegui gerar o PNG.'); };
    im.src = uri;
  }
  // PDF do desenho: a biblioteca (jsPDF) é local e só carrega quando o botão é usado; o desenho vira imagem e cabe numa página A4, de pé ou deitada
  var jsPdfDes = null;
  function carregarJsPdfDes() {
    if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
    if (jsPdfDes) return jsPdfDes;
    jsPdfDes = new Promise(function (ok, falha) {
      var sc = document.createElement('script'); sc.src = new URL('./jspdf.umd.min.js', document.baseURI).href;
      sc.onload = function () { window.jspdf && window.jspdf.jsPDF ? ok(window.jspdf.jsPDF) : falha(new Error('pdf')); };
      sc.onerror = function () { falha(new Error('pdf')); };
      document.head.appendChild(sc);
    });
    jsPdfDes.catch(function () { jsPdfDes = null; });
    return jsPdfDes;
  }
  function baixarPdfDesenho(d, uri) {
    var im = new Image();
    im.onload = function () {
      carregarJsPdfDes().then(function (JsPDF) {
        var esc = Math.min(3, Math.max(1, 2000 / d.w), 4096 / Math.max(d.w, d.h)), cv = document.createElement('canvas'); cv.width = Math.round(d.w * esc); cv.height = Math.round(d.h * esc);
        var c2 = cv.getContext('2d'); c2.fillStyle = '#fff'; c2.fillRect(0, 0, cv.width, cv.height); c2.drawImage(im, 0, 0, cv.width, cv.height);
        var deitado = d.w > d.h * 1.1, doc = new JsPDF({ orientation: deitado ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
        var pw = doc.internal.pageSize.getWidth(), ph = doc.internal.pageSize.getHeight(), m = 28, k = Math.min((pw - 2 * m) / d.w, (ph - 2 * m) / d.h), w = d.w * k, h = d.h * k;
        doc.addImage(cv.toDataURL('image/png'), 'PNG', (pw - w) / 2, m, w, h);
        doc.save('desenho-paulus.pdf');
      }).catch(function () { aviso('Não consegui gerar o PDF.'); });
    };
    im.onerror = function () { aviso('Não consegui gerar o PDF.'); };
    im.src = uri;
  }
  function ampliarDesenho(uri, alt) {
    var fundo = h('div', { class: 'dwm', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Desenho ampliado' });
    function fechar() { document.removeEventListener('keydown', tecla); fundo.remove(); }
    function tecla(e) { if (e.key === 'Escape') fechar(); }
    var topo = h('div', { class: 'dwmt' }, [h('span', { class: 'cl', text: 'DESENHO' }), btn('Fechar', fechar, 'Fechar (Esc)')]);
    var im = h('img', { src: uri, alt: alt || 'Desenho' }); im.style.cssText = 'width:min(1600px,200%);max-width:none;background:#fff';
    var corpo = h('div', { class: 'dwmi' }, [im]);
    fundo.appendChild(topo); fundo.appendChild(corpo); document.body.appendChild(fundo); document.addEventListener('keydown', tecla);
  }
  function desenho(cod) {
    var d = svgSeguro(cod); if (!d) return null;
    var uri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(d.svg);
    var img = h('img', { src: uri, alt: 'Desenho feito pelo Paulus', title: 'Toque para ampliar' });
    img.addEventListener('click', function () { ampliarDesenho(uri, img.alt); });
    var barra = h('div', { class: 'ac' }, [
      btn('⤓ SVG', function () { baixarTexto('desenho-paulus.svg', d.svg, 'image/svg+xml;charset=utf-8'); }, 'Baixar o desenho (SVG, serve para editar)'),
      btn('⤓ PNG', function () { baixarPng(d, uri); }, 'Baixar o desenho como imagem PNG'),
      btn('⤓ PDF', function () { baixarPdfDesenho(d, uri); }, 'Baixar o desenho em PDF (uma página A4)'),
      btn('Copiar código', function (e) { copiar(cod, e.currentTarget); }, 'Copiar o código SVG')
    ]);
    return h('div', { class: 'dw', role: 'group', 'aria-label': 'Desenho' }, [h('div', { class: 'dwh' }, [h('span', { class: 'cl', text: 'DESENHO' })]), h('div', { class: 'dwi' }, [img]), barra]);
  }
  var emParcial = false;
  function bloco(cod, lang) {
    var pre = h('pre'); pre.textContent = cod;
    var b = h('button', { type: 'button', class: 'cp', title: 'Copiar o código' }, [ico('copiar'), h('span', { class: 'bl', text: 'Copiar' })]);
    b.addEventListener('click', function () { copiar(cod, b); });
    return h('div', { class: 'cb' }, [h('div', { class: 'cbh' }, [h('span', { class: 'cl', text: lang || 'código' }), b]), pre]);
  }
  function tabela(linhas) {
    var cel = function (l) { return l.trim().replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); }); };
    var t = h('table'), cab = cel(linhas[0]);
    var al = cel(linhas[1]).map(function (c) { return /^:-+:$/.test(c) ? 'center' : /-:$/.test(c) ? 'right' : ''; });
    var tr = h('tr'); cab.forEach(function (c, k) { var th = h('th'); if (al[k]) th.style.textAlign = al[k]; inline(th, c); tr.appendChild(th); }); t.appendChild(h('thead', {}, [tr]));
    var tbd = h('tbody');
    linhas.slice(2).forEach(function (l) { var r = h('tr'); cel(l).forEach(function (c, k) { var td = h('td'); td.setAttribute('data-r', String(cab[k] || '').replace(/\*\*|`/g, '')); if (al[k]) td.style.textAlign = al[k]; inline(td, c); r.appendChild(td); }); tbd.appendChild(r); });
    t.appendChild(tbd);
    return h('div', { class: cab.length > 2 ? 'tw empilha' : 'tw', tabindex: '0', role: 'region', 'aria-label': 'Tabela' }, [t]);
  }
  var RE_ITEM = /^(\s*)([-*•+]|\d+[.)])\s+(.*)$/;
  var RE_QUEBRA = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
  // Parágrafo que começa com "Atenção:", "Dica:", "Exemplo:", "Em resumo:"... vira um destaque (só o visual; o texto não muda).
  var RE_NOTA = /^\s*(?:\*\*)?(aten[cç][aã]o|importante|cuidado|prazo|dica|na pr[aá]tica|exemplo|em resumo|resumindo|resumo|em poucas palavras|conclus[aã]o)(?:\*\*)?(?:\s[^:\n.]{0,30})?:/i;
  function tipoNota(l) {
    var m = RE_NOTA.exec(l); if (!m) return '';
    var t = m[1].toLowerCase();
    return /^(aten|import|cuida|prazo)/.test(t) ? 'atencao' : /^exemplo/.test(t) ? 'exemplo' : /^(em |resum|conclus)/.test(t) ? 'resumo' : 'dica';
  }
  var RE_FONTES = /^[\s#>*_]*(fontes?|refer[eê]ncias?)\b[^\n]{0,40}$/i;
  function recuo(s) { return s.replace(/\t/g, '    ').length; }
  function lista(ls, i) {
    var m0 = RE_ITEM.exec(ls[i]), base = recuo(m0[1]), ord = /\d/.test(m0[2]);
    var el = h(ord ? 'ol' : 'ul'), ultimo = null;
    if (ord) { var n0 = parseInt(m0[2], 10); if (n0 > 1) el.setAttribute('start', String(n0)); }
    while (i < ls.length) {
      var m = RE_ITEM.exec(ls[i]);
      if (!m || RE_QUEBRA.test(ls[i])) break;
      var ind = recuo(m[1]);
      if (ind < base) break;
      if (ind > base + 1 && ultimo) { var sub = lista(ls, i); ultimo.appendChild(sub.el); i = sub.i; continue; }
      if (/\d/.test(m[2]) !== ord) break;
      var li = h('li'), txt = m[3], tk = /^\[( |x|X)\]\s+(.*)$/.exec(txt);
      if (tk) { li.className = 'tk'; li.appendChild(h('span', { class: 'cx' + (tk[1] !== ' ' ? ' ok' : ''), role: 'img', 'aria-label': tk[1] !== ' ' ? 'feito' : 'a fazer' })); txt = tk[2]; }
      inline(li, txt); el.appendChild(li); ultimo = li; i++;
      while (i < ls.length && ls[i].trim() && !RE_ITEM.test(ls[i]) && recuo(ls[i]) > base) { li.appendChild(h('br')); inline(li, ls[i].trim()); i++; }
      var j = i; while (j < ls.length && !ls[j].trim()) j++;
      if (j > i && j < ls.length && RE_ITEM.test(ls[j]) && !RE_QUEBRA.test(ls[j]) && recuo(RE_ITEM.exec(ls[j])[1]) >= base) i = j;
    }
    return { el: el, i: i };
  }
  function blocos(ls) {
    var raiz = document.createDocumentFragment(), i = 0;
    while (i < ls.length) {
      var l = ls[i], m;
      if ((m = /^\s{0,3}(```|~~~)\s*([\w+#.-]*)/.exec(l))) {
        var cod = [], cerca = m[1], lang = m[2]; i++;
        while (i < ls.length && ls[i].trim().indexOf(cerca) !== 0) cod.push(ls[i++]);
        var fechado = i < ls.length; i++;
        var texto = cod.join('\n'), lg = (lang || '').toLowerCase();
        if (lg === 'diagrama') {
          if (!fechado && emParcial) { raiz.appendChild(h('div', { class: 'dw dwp', role: 'status', text: 'Desenhando…' })); continue; }
          var dg = null; try { dg = P && P.desenho ? P.desenho.doBloco(texto) : null; } catch (e) { dg = null; }
          var dgw = dg ? desenho(dg.svg) : null;
          if (dgw) { raiz.appendChild(dgw); continue; }
        }
        if (lg === 'svg' || ((lg === '' || lg === 'xml' || lg === 'html') && /^\s*<svg[\s>]/i.test(texto))) {
          if (!fechado && emParcial) { raiz.appendChild(h('div', { class: 'dw dwp', role: 'status', text: 'Desenhando…' })); continue; }   // ainda chegando
          var dw = fechado || !emParcial ? desenho(texto) : null;
          if (dw) { raiz.appendChild(dw); continue; }
        }
        raiz.appendChild(bloco(texto, lang)); continue;
      }
      if (!l.trim()) { i++; continue; }
      if (RE_QUEBRA.test(l)) { raiz.appendChild(h('hr')); i++; continue; }
      if ((m = /^(#{1,4})\s+(.*)$/.exec(l))) { var hh = h(m[1].length <= 2 ? 'h3' : 'h4'); inline(hh, m[2].replace(/\s+#+\s*$/, '')); raiz.appendChild(hh); i++; continue; }
      if (/^\s{0,3}>/.test(l)) {
        var q2 = [];
        while (i < ls.length && /^\s{0,3}>/.test(ls[i])) q2.push(ls[i++].replace(/^\s{0,3}>\s?/, ''));
        var bq = h('blockquote'); bq.appendChild(blocos(q2)); raiz.appendChild(bq); continue;
      }
      if (/^\s*\|.*\|?\s*$/.test(l) && /^\s*\|/.test(l) && i + 1 < ls.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(ls[i + 1])) {
        var tl = [l, ls[i + 1]]; i += 2;
        while (i < ls.length && /^\s*\|/.test(ls[i])) tl.push(ls[i++]);
        raiz.appendChild(tabela(tl)); continue;
      }
      if (RE_ITEM.test(l)) {
        var ant = i - 1; while (ant >= 0 && !ls[ant].trim()) ant--;
        var r = lista(ls, i); if (ant >= 0 && RE_FONTES.test(ls[ant])) r.el.className = 'fontes'; raiz.appendChild(r.el); i = r.i; continue;
      }
      var par = [];
      while (i < ls.length && ls[i].trim() && !/^(\s{0,3}(```|~~~)|#{1,4}\s|\s*[-*•+]\s|\s*\d+[.)]\s|\s*\||\s{0,3}>)/.test(ls[i]) && !RE_QUEBRA.test(ls[i])) par.push(ls[i++]);
      if (!par.length) { par.push(ls[i++]); }
      // um destaque começa o próprio parágrafo, mesmo sem linha em branco antes
      for (var k2 = 1; k2 < par.length; k2++) if (tipoNota(par[k2])) { i -= par.length - k2; par.length = k2; break; }
      var p = h('p'), nota = tipoNota(par[0]);
      if (nota) p.className = 'nota n-' + nota;
      par.forEach(function (x, k) { if (k) p.appendChild(h('br')); inline(p, x); });
      raiz.appendChild(p);
    }
    return raiz;
  }
  // Texto ainda chegando: tira a linha de tabela cortada e fecha ** e ` abertos só na exibição.
  function segurarParcial(ls) {
    var f = ls.slice(), dentro = false, k;
    for (k = 0; k < f.length; k++) if (/^\s{0,3}(```|~~~)/.test(f[k])) dentro = !dentro;
    if (dentro) return f;                               // dentro de um bloco de código tudo vale
    var n = f.length;
    while (n && !f[n - 1].trim()) n--;
    f.length = n;
    if (!n) return f;
    var u = f[n - 1];
    if (/^\s*\|/.test(u)) {
      var ini = n - 1; while (ini > 0 && /^\s*\|/.test(f[ini - 1])) ini--;
      if (n - ini < 2) { f.length = ini; return f; }     // só o cabeçalho, sem a linha de traços
      if (!/\|\s*$/.test(u)) f.length = n - 1;            // última linha cortada
      return f;
    }
    if (((u.match(/\*\*/g) || []).length) % 2) f[n - 1] = u + '**';
    else if (((u.replace(/\*\*/g, '').match(/`/g) || []).length) % 2) f[n - 1] = u + '`';
    return f;
  }
  function markdown(texto, parcial) {
    emParcial = !!parcial;
    var ls = String(texto || '').replace(/\r\n?/g, '\n').split('\n');
    return blocos(parcial ? segurarParcial(ls) : ls);
  }
  function pintar(el, texto, parcial) { el.textContent = ''; el.appendChild(markdown(texto, parcial)); }

  // ------------------------------------------------------------ mensagens
  function limparBoasVindas() { var o = log.querySelector('.hi'); if (o) o.remove(); document.body.classList.remove('vazio'); }
  var KIND = { portugues: 'DICIONÁRIO', ia: 'IA', norma: 'NORMA', busca: 'BUSCA', acao: 'AÇÃO', acao_desconhecida: 'AÇÃO', calculo: 'CÁLCULO', matematica: 'MATEMÁTICA', logica: 'LÓGICA', psicometria: 'ANÁLISE DE DADOS', grafico: 'GRÁFICO', desenho: 'DESENHO', tabela: 'TABELA AGRUPADA', consulta: 'TABELA', rota: 'ROTA', geo: 'GEO', pdf: 'PDF', modelo: 'MODELO 3D', qr: 'QR CODE', miniapp: 'MINI-APP', psicologia: 'PSICOLOGIA', revisao: 'REVISÃO', espanhol: 'IDIOMA', ingles: 'IDIOMA', crise: 'SOCORRO', bloqueio: 'PRIVACIDADE', erro: 'ERRO', sem_resposta: 'SEM RESPOSTA', saudacao: 'CONVERSA', guia: 'GUIA DO APP', pens: 'PROCESSANDO' };
  var LOCAL = { portugues: 1, norma: 1, busca: 1, acao: 1, acao_desconhecida: 1, calculo: 1, matematica: 1, logica: 1, psicometria: 1, grafico: 1, desenho: 1, tabela: 1, consulta: 1, rota: 1, geo: 1, pdf: 1, modelo: 1, qr: 1, miniapp: 1, revisao: 1, espanhol: 1, ingles: 1, psicologia: 1, crise: 1, bloqueio: 1, sem_resposta: 1, saudacao: 1, guia: 1 };
  var nResp = 0, vozPendente = false;
  function cabeca(quem, kind, id) {
    var c = h('div', { class: 'mh' }, [h('span', { class: 'q', text: quem })]);
    if (id) c.appendChild(h('span', { class: 'id', text: id }));
    if (kind) c.appendChild(h('span', { class: 'k', text: kind }));
    c.appendChild(h('span', { class: 'o', text: hora2() }));
    return c;
  }
  function msgUsuario(texto, nomes) {
    limparBoasVindas();
    var corpo = h('div', { class: 'mc', text: texto });
    var daVoz = vozPendente; vozPendente = false;
    var m = h('div', { class: 'm u' }, [cabeca('VOCÊ', daVoz ? 'COMANDO DE VOZ' : 'COMANDO'), corpo]);
    if (daVoz) m.setAttribute('data-voz', '1');
    if (nomes && nomes.length) m.appendChild(h('div', { class: 'f', text: '📎 ' + nomes.join(', ') }));
    m.appendChild(h('button', { type: 'button', class: 'ue', text: 'Editar', title: 'Editar e reenviar', on: { click: function () { q.value = texto; autoAltura(); q.focus(); } } }));
    log.appendChild(m); transcricao.push({ papel: 'Você', texto: texto }); tele.msgs++; telemetria(); rolar(true); return m;
  }
  function msgPaulus() {
    limparBoasVindas();
    var corpo = h('div', { class: 'mc' });
    nResp++;
    var m = h('div', { class: 'm p', 'data-k': 'pens' }, [cabeca('PAULUS', KIND.pens, '#' + ('00' + nResp).slice(-3)), corpo, h('i', { class: 'sw', 'aria-hidden': 'true' })]);
    log.appendChild(m); rolar(true); return { m: m, corpo: corpo };
  }
  // indicador de "pensando": barras + varredura; a segunda fase aparece se a resposta demora
  function pensando(x) {
    var rot = h('span', { text: 'ANALISANDO' });
    x.corpo.textContent = '';
    x.corpo.appendChild(h('div', { class: 'pens', role: 'status' }, [h('span', { class: 'bars', 'aria-hidden': 'true' }, [h('i'), h('i'), h('i'), h('i'), h('i')]), rot, h('span', { class: 'sc', 'aria-hidden': 'true' })]));
    x.fase = setTimeout(function () { if (rot.isConnected) rot.textContent = 'CONSULTANDO A BASE'; }, 1600);
    x.fase2 = setTimeout(function () { if (rot.isConnected) rot.textContent = 'COMPONDO A RESPOSTA'; }, 4200);
    x.fase3 = setTimeout(function () { if (rot.isConnected) rot.textContent = 'DEMORANDO MAIS QUE O NORMAL · ESC PARA PARAR'; }, 12000);
  }
  function fimPensando(x) { clearTimeout(x.fase); clearTimeout(x.fase2); clearTimeout(x.fase3); }
  function dataHud() { var d = new Date(); return (d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }).replace(/[.,]/g, '').toUpperCase() + ' · ' + hora2() + ' · BOA VISTA'); }
  function saudacao() { var hr = new Date().getHours(); return hr < 5 ? 'Boa madrugada' : hr < 12 ? 'Bom dia' : hr < 18 ? 'Boa tarde' : 'Boa noite'; }
  function nomeDoUsuario() {
    var u = lerLS('paulus.usuario') || ''; u = String(u).split('@')[0];
    return /^[a-zA-ZÀ-ú]{2,20}$/.test(u.split(/[._-]/)[0]) && !/\d/.test(u) ? u.split(/[._-]/)[0].charAt(0).toUpperCase() + u.split(/[._-]/)[0].slice(1).toLowerCase() : '';
  }
  function boasVindas() {
    var sk = P.skin('paulus') || {};
    var sug = (P.sugestoesPessoais ? P.sugestoesPessoais(3) : []).concat(sk.sugestoes || []);
    var vistos = {}; sug = sug.filter(function (s) { if (!s || vistos[s]) return false; vistos[s] = 1; return true; }).slice(0, 4);
    var nome = nomeDoUsuario();
    var gSp = h('span'), nSp = nome ? h('b') : null;
    var titulo = h('h2', {}, [gSp, nSp]);
    var eySp = h('div', { class: 'ey' }), dtSp = h('div', { class: 'dt' });
    var hi = h('div', { class: 'hi' }, [
      eySp,
      dtSp,
      titulo,
      h('p', { text: sk.saudacao || 'Console do Paulus no ar. Pergunte por texto ou voz.' })
    ]);
    var grade = h('div', { class: 'sg' });
    sug.forEach(function (s, i) { grade.appendChild(h('button', { type: 'button', class: 'ch', on: { click: function () { enviar(s); } } }, [h('i', { text: '\u203A' }), h('span', { text: s })])); });
    hi.appendChild(grade);
    hi.appendChild(h('small', { text: 'Não digite nome nem documento de pessoas atendidas. Digite / para atalhos. Proteção por senha de PDF é sempre local; apenas pedidos de leitura de PDFs escaneados ou fotos podem enviar páginas/imagens à IA, após confirmação.' }));
    log.appendChild(hi); document.body.classList.add('vazio');
    decod(eySp, 'TODOS OS SISTEMAS OPERACIONAIS', 700); decod(dtSp, dataHud(), 600);
    decod(gSp, saudacao() + (nome ? ', ' : '.'), 520); if (nSp) decod(nSp, nome + '.', 700);
  }

  // ------------------------------------------------------------ atalhos
  var ATALHOS = [
    { c: '/nova', d: 'Nova conversa', f: function () { nova(); } },
    { c: '/copiar', d: 'Copiar a última resposta', f: function () { copiarUltima(); } },
    { c: '/atalhos', d: 'Ver os atalhos do teclado', f: function () { mostrarAtalhos(); } },
    { c: '/salvar', d: 'Salvar conversa em .md', f: function () { exportar(); } },
    { c: '/ajuda', d: 'O que o Paulus sabe fazer', t: 'o que você sabe fazer?' },
    { c: '/pdf', d: 'Editar PDF (anexe o arquivo)', t: 'juntar os PDFs anexados' },
    { c: '/pesquisar', d: 'Pesquisar na web com fontes', t: '/pesquisar ' },
    { c: '/artigos', d: 'Buscar artigos científicos', t: '/artigos ' },
    { c: '/mapa', d: 'Mapa de Boa Vista', t: 'mostrar o mapa de Boa Vista' },
    { c: '/daqui', d: 'Rota a partir da minha posição', t: 'traçar rota saindo daqui: ' },
    { c: '/rota', d: 'Traçar rota entre unidades', t: 'traçar rota saindo do CRAS: ' },
    { c: '/conta', d: 'Fazer uma conta', t: 'quanto é ' },
    { c: '/corrigir', d: 'Corrigir ortografia', t: 'corrija a ortografia e a gramática: ' },
    { c: '/espanhol', d: 'Vocabulário em espanhol', t: 'como se diz em espanhol: ' },
    { c: '/voz', d: 'Escolher a voz, a velocidade e o tom', f: function () { painelVoz(true); } },
    { c: '/som', d: 'Ligar ou desligar os sons da interface', f: function () { alternarSom(); } },
    { c: '/memoria', d: 'Ver o que o Paulus aprendeu', f: function () { memoria(); } },
    { c: '/instrucoes', d: 'Dizer como quero que o Paulus responda', f: function () { instrucoes(); } },
    { c: '/eu', d: 'O que o Paulus sabe sobre você', f: function () { enviar('o que você sabe sobre mim?'); } },
    { c: '/entrevista', d: 'Ensinar o Paulus a ser você', f: function () { enviar('me entreviste'); } },
    { c: '/meutexto', d: 'Colar um texto seu para ele aprender seu jeito', t: 'meu texto: ' },
    { c: '/lacunas', d: 'O que escrever a seguir (perguntas sem resposta ou com 👎)', f: function () { lacunas(); } },
    { c: '/faltou', d: 'Anotar um assunto que faltou na base', t: '/faltou ' },
    { c: '/esquecer', d: 'Apagar a memória do aparelho', f: function () { var C = window.PaulusConfirmar; (C ? C.pedir('Apagar tudo que o Paulus aprendeu neste aparelho?', { sim: 'Apagar memória' }) : Promise.resolve(false)).then(function (sim) { if (sim) { try { P.memoria.esquecer(); aviso('Memória apagada.'); } catch (e) { aviso('Não consegui apagar a memória.'); } } }); } }
  ];
  var selSl = 0, listaSl = [];
  function abrirSl() {
    var v = q.value;
    if (!/^\/\S*$/.test(v)) { sl.hidden = true; return; }
    var vb = semAcento(v), termo = vb.slice(1);
    listaSl = ATALHOS.filter(function (a) { return a.c.indexOf(vb) === 0; });
    if (!listaSl.length && termo.length > 1) listaSl = listaSl.concat(ATALHOS.filter(function (a) { return listaSl.indexOf(a) < 0 && (a.c.indexOf(termo) > 0 || semAcento(a.d).indexOf(termo) >= 0); }));
    if (!listaSl.length) { sl.hidden = true; return; }
    selSl = Math.min(selSl, listaSl.length - 1);
    sl.textContent = '';
    listaSl.forEach(function (a, i) {
      var d = h('div', { class: i === selSl ? 'sel' : '', role: 'option' }, [h('b', { text: a.c }), h('span', { text: a.d })]);
      d.addEventListener('mousedown', function (e) { e.preventDefault(); rodarAtalho(a); });
      sl.appendChild(d);
    });
    sl.hidden = false;
  }
  function rodarAtalho(a) {
    sl.hidden = true; q.value = '';
    if (a.f) a.f(); else { q.value = a.t; q.focus(); }
    autoAltura();
  }
  function copiarUltima() {
    var t = ''; for (var i = transcricao.length - 1; i >= 0; i--) if (transcricao[i].papel === 'Paulus') { t = transcricao[i].texto; break; }
    if (!t) { aviso('Ainda não há resposta para copiar.'); return; }
    try { navigator.clipboard.writeText(t).then(function () { aviso('Última resposta copiada.'); }, function () { aviso('Não consegui copiar.'); }); } catch (e) { aviso('Não consegui copiar.'); }
  }
  function mostrarAtalhos() {
    var x = msgPaulus(); x.m.setAttribute('data-k', 'acao');
    pintar(x.corpo, '**Atalhos do teclado**\n\n- **Enter** envia · **Shift+Enter** quebra a linha\n- **↑ / ↓** com o campo vazio: percorre as perguntas anteriores\n- **/** abre os comandos (aceita busca: `/cop`, `/voz`)\n- **Esc** para a resposta em andamento\n- Escreva enquanto o Paulus responde: a pergunta entra na fila e vai sozinha\n- **Ctrl+K** vai para a caixa de pergunta · **Ctrl+Shift+N** nova conversa · **Ctrl+Shift+F** modo foco');
  }
  function instrucoes() {
    var atual = P.instrucoes.ler('geral');
    var novo = window.prompt('Como quero que você responda? (deixe vazio para apagar; não escreva nomes nem documentos)', atual);
    if (novo === null) return;
    aviso(P.instrucoes.definir('geral', novo) ? (novo.trim() ? 'Instruções salvas.' : 'Instruções apagadas.') : 'Não salvei: tire nomes e documentos.');
  }

  function memoria() {
    var r = ''; try { r = P.memoria.resumo(); } catch (e) { /* segue */ }
    var corpo = typeof r === 'string' ? r : (r && r.linhas && r.linhas.length ? r.linhas.map(function (l) { return '- ' + l; }).join('\n') : '');
    var x = msgPaulus(); pintar(x.corpo, corpo ? '**O que o Paulus aprendeu neste aparelho**\n\n' + corpo : 'Ainda não aprendi nada neste aparelho.');
  }
  // Fila "o que escrever a seguir": assuntos de perguntas sem resposta ou com 👎. Só palavras do assunto, guardadas neste aparelho.
  function lacunas() {
    var t = ''; try { t = P.memoria.lacunasTexto(10); } catch (e) { /* segue */ }
    var x = msgPaulus(); x.m.setAttribute('data-k', 'acao');
    pintar(x.corpo, '**O que escrever a seguir**\n\nAssuntos que ficaram sem resposta ou levaram 👎 neste aparelho, do que mais faltou para o que menos faltou. O texto das perguntas não é guardado: só até 6 palavras do assunto.\n\n' + (t || 'Não consegui ler a fila agora.') + '\n\nPara preencher: peça ao Claude um roteiro (habilidades/) ou a norma (knowledge/documentos/) sobre o assunto e rode o build.');
  }
  // "/faltou tarifa social de energia": anota à mão um assunto que faltou.
  function faltouEnviar(texto) {
    var m = /^\/faltou(?:\s+([\s\S]*))?$/i.exec(texto.trim()); if (!m) return false;
    var x = msgPaulus(); x.m.setAttribute('data-k', 'acao');
    var ok = false; try { ok = !!(m[1] && P.memoria.anotarLacuna(m[1])); } catch (e) { /* segue */ }
    pintar(x.corpo, ok ? 'Anotei. Entra na fila com peso dobrado; veja em /lacunas. Só guardei as palavras do assunto.' : 'Não anotei. Escreva só o assunto, sem nome nem documento de pessoa e sem tema de crise: por exemplo, `/faltou tarifa social de energia`.');
    return true;
  }
  function alternarSom() {
    somLigado = !somLigado; gravarLS('paulus.som', somLigado ? '1' : '0');
    var ks = $('ksom'); if (ks) { ks.textContent = somLigado ? 'LIGADO' : 'DESLIGADO'; ks.className = somLigado ? 'ok' : ''; }
    bip(660, 990, 0.12, 0.05); aviso(somLigado ? 'Sons ligados.' : 'Sons desligados.');
  }
  function aviso(t) { pi.textContent = t; setTimeout(function () { if (pi.textContent === t) pi.textContent = ''; ajustarBarra(); }, 3500); ajustarBarra(); }

  // barra de tarefas rápidas
  [['PAIF × PAEFI', 'qual a diferença entre PAIF e PAEFI?'], ['Conta', '/conta'], ['Sistemas', '/sistemas'], ['Mapa', 'mostrar o mapa de Boa Vista'], ['Rota daqui', '/daqui'], ['Rota', '/rota'], ['PDF', '/pdf'], ['Corrigir', '/corrigir'], ['Espanhol', '/espanhol']].forEach(function (x) {
    tb.appendChild(btn(x[0], function () {
      if (x[1].charAt(0) === '/') { q.value = x[1]; var a = ATALHOS.filter(function (z) { return z.c === x[1]; })[0]; if (a) rodarAtalho(a); }
      else enviar(x[1]);
    }));
  });

  // ------------------------------------------------------------ respostas
  // Data de vigência da citação: "em vigor desde 01/10/2026". Norma sem data na base diz isso (não inventa); apoio e orientação técnica não têm vigência.
  function vigenciaDe(f) {
    var hoje = new Date(), iso = hoje.getFullYear() + '-' + ('0' + (hoje.getMonth() + 1)).slice(-2) + '-' + ('0' + hoje.getDate()).slice(-2);
    var t = ''; try { t = P.vigenciaTexto(f, iso); } catch (e) { /* segue */ }
    if (t) return { texto: 'Vigência: ' + t, enc: /encerrada/.test(t) };
    if (f.tipo === 'referencia' || f.tipo === 'apoio') return null;
    return { texto: 'Vigência: data não registrada na base; confira no texto oficial.', sem: true };
  }
  function rodape(r) {
    var ROTULO = { referencia: 'orientação técnica', apoio: 'material de apoio' }, fontes = [], avisos = (r.avisos || []).filter(Boolean);
    (r.fontes || []).forEach(function (f) {
      var titulo = f.documento || f.norma || '';
      if (!titulo) return;
      var sub = [f.documento ? f.norma : '', f.ano, f.referencia].filter(Boolean).join(' · ');
      fontes.push({ titulo: titulo, sub: sub, tipo: ROTULO[f.tipo] || '', aprox: f.aderencia === 'baixa', usada: f.usada !== false, revisao: f.revisao === 'conferido' || f.revisao === 'pendente' ? f.revisao : '', vig: vigenciaDe(f) });
    });
    if (!fontes.length && !avisos.length) return null;
    var caixa = h('div', { class: 'rd' });
    if (fontes.length) {
      var usadas = fontes.filter(function (x) { return x.usada; }), outras = fontes.filter(function (x) { return !x.usada; });
      var det = h('details', { class: 'src' });
      var resumo = (usadas.length || fontes.length) + (usadas.length === 1 ? ' fonte' : ' fontes') + (usadas.length && outras.length ? ' · +' + outras.length + ' consultada' + (outras.length > 1 ? 's' : '') : '');
      if (!usadas.length) resumo = outras.length + (outras.length === 1 ? ' fonte consultada' : ' fontes consultadas');
      det.appendChild(h('summary', {}, [ico('fonte'), h('span', { class: 'sn', text: resumo }), h('span', { class: 'sc2', 'aria-hidden': 'true' }, [ico('seta')])]));
      var ol = h('ol', { class: 'sl' });
      usadas.concat(outras).forEach(function (f) {
        var li = h('li', { class: f.usada ? '' : 'ap' }, [h('span', { class: 'st', text: f.titulo })]);
        var tags = h('span', { class: 'sg' });
        if (f.tipo) tags.appendChild(h('span', { class: 'tg', text: f.tipo }));
        if (f.aprox) tags.appendChild(h('span', { class: 'tg av', text: 'aproximada' }));
        if (f.revisao === 'conferido') tags.appendChild(h('span', { class: 'tg ok', text: 'conferida com o original' }));
        if (f.revisao === 'pendente') tags.appendChild(h('span', { class: 'tg av', title: 'Este documento ainda não foi conferido com o original: confirme artigo e número na fonte oficial.', text: 'não conferida' }));
        if (f.revisao === 'pendente' && window.PaulusConferencia) tags.appendChild(h('button', { type: 'button', class: 'tg', style: 'cursor:pointer;font:inherit', title: 'Abrir a fila de conferência desta norma', text: 'conferir', on: { click: function (ev) { ev.preventDefault(); ev.stopPropagation(); window.PaulusConferencia.abrir(f.documento); } } }));
        if (!f.usada) tags.appendChild(h('span', { class: 'tg', text: 'só consultada' }));
        if (tags.childNodes.length) li.appendChild(tags);
        if (f.sub) li.appendChild(h('span', { class: 'sr', text: f.sub }));
        if (f.vig) li.appendChild(h('span', { class: 'sv' + (f.vig.enc ? ' enc' : '') + (f.vig.sem ? ' sem' : ''), text: f.vig.texto }));
        ol.appendChild(li);
      });
      det.appendChild(ol); caixa.appendChild(det);
    }
    avisos.forEach(function (a) { caixa.appendChild(h('div', { class: 'av' }, [ico('aviso'), h('span', { text: a })])); });
    return caixa;
  }
  function bi(rotulo, icone, fn, titulo, soIcone) {
    var b = h('button', { type: 'button', class: 'bi' + (soIcone ? ' so' : ''), title: titulo || rotulo, 'aria-label': titulo || rotulo, on: { click: fn } }, [ico(icone), h('span', { class: 'bl', text: rotulo })]);
    return b;
  }
  function acoes(x, r) {
    var ac = h('div', { class: 'ac ar', role: 'group', 'aria-label': 'Ações da resposta' });
    ac.appendChild(bi('Copiar', 'copiar', function (e) { copiar(r.texto || '', e.currentTarget); try { P.avaliar(r, 'copiou'); } catch (er) { /* segue */ } }, 'Copiar a resposta'));
    if (typeof navigator.share === 'function' && r.tipo !== 'crise' && String(r.texto || '').trim()) {
      ac.appendChild(bi('Compartilhar', 'compartilhar', function () {
        // abre o menu do celular (WhatsApp, e-mail, Drive...). Só o texto da resposta, e só quando a pessoa toca.
        navigator.share({ title: 'Paulus', text: String(r.texto || '').slice(0, 8000) }).catch(function () { /* cancelou ou não deu */ });
      }, 'Compartilhar a resposta', true));
    }
    if (ENDPOINT && window.speechSynthesis) ac.appendChild(bi('Ouvir', 'ouvir', function () { falar(r.texto || '', 'tudo'); }, 'Ouvir a resposta', true));
    if (r.formatado || r.tipo === 'ia' || r.tipo === 'norma') {
      var bUtil, bNao, voto = function (v, esse, outro) { if (reagirMascote) { try { reagirMascote({ tipo: v === 'bom' ? 'voto-bom' : 'voto-ruim' }); } catch (e) { /* segue */ } }
        try { P.avaliar(r, v); } catch (e) { /* segue */ }
        esse.setAttribute('aria-pressed', 'true'); esse.classList.add('voto'); esse.disabled = true; outro.disabled = true; aviso('Anotado neste aparelho.');
      };
      bUtil = bi('Útil', 'util', function () { voto('bom', bUtil, bNao); }, 'Resposta útil', true); bUtil.setAttribute('aria-pressed', 'false');
      bNao = bi('Não útil', 'naoutil', function () { voto('ruim', bNao, bUtil); }, 'Resposta não útil', true); bNao.setAttribute('aria-pressed', 'false');
      ac.appendChild(bUtil); ac.appendChild(bNao);
      ac.appendChild(h('span', { class: 'sep', 'aria-hidden': 'true' }));
      if (ultimoPedido) { var perg = ultimoPedido; ac.appendChild(bi('Refazer', 'refazer', function () { enviar(perg); }, 'Perguntar de novo')); }
      ac.appendChild(bi('Mais simples', 'curto', function () { enviar('explique mais simples, com um exemplo'); }, 'Explicar em palavras mais fáceis, com exemplo'));
      ac.appendChild(bi('Mais curto', 'curto', function () { try { P.avaliar(r, 'mais_curto'); } catch (e) { /* segue */ } enviar('responda de forma mais curta'); }, 'Pedir uma resposta mais curta'));
      ac.appendChild(bi('Mais detalhe', 'longo', function () { try { P.avaliar(r, 'mais_detalhe'); } catch (e) { /* segue */ } enviar('explique com mais detalhe'); }, 'Pedir mais detalhe'));
    }
    x.m.appendChild(ac);
  }
  // Tabela montada no chat (shared/tabela-criar.mjs): baixar em CSV ou Excel, copiar para colar na planilha e usar nos gráficos. Tudo no aparelho.
  var xlsxPromessaTabela = null;
  function carregarXlsxTabela() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (xlsxPromessaTabela) return xlsxPromessaTabela;
    xlsxPromessaTabela = new Promise(function (ok, falha) {
      var sc = document.createElement('script');
      sc.src = new URL('xlsx.bundle.js', document.baseURI).href; sc.async = true;
      sc.onload = function () { window.XLSX ? ok(window.XLSX) : falha(new Error('xlsx')); };
      sc.onerror = function () { falha(new Error('xlsx')); };
      document.head.appendChild(sc);
    }).catch(function (e) { xlsxPromessaTabela = null; throw e; });
    return xlsxPromessaTabela;
  }
  function nomeSemExtensao(n) { return String(n || 'tabela.csv').replace(/\.csv$/i, ''); }
  function celulaParaPlanilha(v) {   // número vira número no Excel; o resto fica texto (código, data e "08:00" não mudam)
    var s = String(v == null ? '' : v).trim();
    return /^-?\d{1,3}(\.\d{3})*(,\d+)?$|^-?\d+(,\d+)?$/.test(s) && !/^0\d/.test(s) ? Number(s.replace(/\./g, '').replace(',', '.')) : v;
  }
  function baixarXlsxTabela(tab, nome) {
    return carregarXlsxTabela().then(function (X) {
      var aoa = [tab.cab].concat(tab.linhas.map(function (l) { return l.map(celulaParaPlanilha); }));
      var ws = X.utils.aoa_to_sheet(aoa);
      ws['!cols'] = tab.cab.map(function (c, i) { var m = String(c).length; tab.linhas.forEach(function (l) { m = Math.max(m, String(l[i] == null ? '' : l[i]).length); }); return { wch: Math.min(Math.max(m + 2, 6), 48) }; });
      var wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, String(tab.titulo || 'Tabela').replace(/[\\\/?*\[\]:]/g, ' ').slice(0, 31) || 'Tabela');
      var bytes = X.write(wb, { bookType: 'xlsx', type: 'array' });
      var url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      var a = h('a', { href: url, download: nome }); document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    });
  }
  function copiarTexto(txt, ok) {
    function fim(bom) { aviso(bom ? ok : 'Não consegui copiar; use Baixar CSV.'); }
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(txt).then(function () { fim(true); }, function () { fim(false); }); return; } } catch (e) { /* tenta o jeito antigo */ }
    try { var ta = h('textarea', { 'aria-hidden': 'true', style: 'position:fixed;left:-9999px' }); ta.value = txt; document.body.appendChild(ta); ta.select(); var bom = document.execCommand('copy'); ta.remove(); fim(bom); } catch (e2) { fim(false); }
  }
  function barraTabelaCriada(r) {
    var tab = r.tabela || r.tabelaCriada, nome = nomeSemExtensao(r.csvNome);
    var ac = h('div', { class: 'ac' }, [
      btn('Baixar CSV', function () { baixarTexto(r.csvNome || 'tabela.csv', r.csv, 'text/csv;charset=utf-8'); }, 'Abre no Excel, com acentos'),
      btn('Baixar Excel', function () { baixarXlsxTabela(tab, nome + '.xlsx').then(function () { aviso('Excel baixado.'); }, function () { aviso('Não consegui montar o Excel agora; use Baixar CSV.'); }); }, 'Arquivo .xlsx'),
      btn('Copiar', function () { copiarTexto(r.tsv || '', 'Tabela copiada: cole no Excel ou no Sheets.'); }, 'Copiar para colar numa planilha')
    ]);
    if (!/^Sem .*/.test(String(tab.titulo || '')) && tab.linhas && tab.linhas.some(function (l) { return l.some(function (c) { return String(c).trim() !== ''; }); })) {
      ac.appendChild(btn('Usar nos gráficos', function () {
        var linhas = [tab.cab].concat(tab.linhas).map(function (l) { return l.map(function (c) { var s = String(c == null ? '' : c); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(';'); });
        docAtivo = { nome: (tab.titulo || 'Tabela') + '.csv', texto: linhas.join('\n') }; ultimosArqs = null; renderAnexos();
        aviso('Tabela em uso: peça "gráficos" ou "contagem por ..." sobre ela.');
      }, 'Leva a tabela para a Central de Gráficos, no aparelho'));
    }
    return ac;
  }
  function baixarTexto(nome, conteudo, tipo) {
    var url = URL.createObjectURL(new Blob([conteudo], { type: tipo || 'text/plain;charset=utf-8' }));
    var a = h('a', { href: url, download: nome }); document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  function sanitizarPedidoComSenha(texto, temArquivo) {
    var p = P.pdf && P.pdf.ler && P.pdf.ler(texto, { temArquivo: !!temArquivo });
    var tiraSenha = !!(P.pdf && P.pdf.pedeRemoverSenha && P.pdf.pedeRemoverSenha(texto, { temArquivo: !!temArquivo }));
    if (!tiraSenha && (!p || !(p.operacoes || []).some(function (o) { return o.op === 'proteger'; }))) return texto;
    // Protege também contra alguém que digite a senha no campo errado: o texto cru não aparece, não é exportado nem chega ao Paulus.
    return String(texto).replace(/\b(senha)\b(?:\s*(?:[:=]|é|e|será|sera|de|para abrir|para acesso)\s*)?[^,;.!?\n]*/gi, '$1 [digitada somente no campo local]');
  }
  function formularioSenhaPdf(x, arquivos) {
    var form = h('form', { class: 'pdfpw', autocomplete: 'off', 'aria-label': 'Proteger PDF com senha' });
    var senha = h('input', { type: 'password', minlength: '8', required: 'required', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Senha de abertura, mínimo 8 caracteres' });
    var confirma = h('input', { type: 'password', minlength: '8', required: 'required', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Confirme a senha de abertura' });
    var avisoSenha = h('p', { class: 'pdfpw-warn', text: 'Digite aqui, não na conversa. A senha e o PDF ficam neste aparelho. Se esquecer a senha, não há recuperação. Guarde-a antes de continuar.' });
    var aceito = h('input', { type: 'checkbox', required: 'required', 'aria-label': 'Confirmo que guardei a senha e entendo que não pode ser recuperada' });
    var estadoPw = h('p', { role: 'status', 'aria-live': 'polite' });
    var enviarPw = h('button', { type: 'submit', text: 'Proteger e baixar cópia' });
    form.appendChild(h('label', {}, ['Senha (mínimo 8 caracteres)', senha]));
    form.appendChild(h('label', {}, ['Confirme a senha', confirma]));
    form.appendChild(avisoSenha);
    form.appendChild(h('label', { class: 'pdfpw-check' }, [aceito, 'Entendi e guardei a senha; ela não poderá ser recuperada.']));
    form.appendChild(enviarPw); form.appendChild(estadoPw);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!window.isSecureContext || !window.crypto || !window.crypto.subtle) { estadoPw.textContent = 'AES-256 precisa de HTTPS ou localhost. O arquivo original não foi alterado.'; return; }
      if (!aceito.checked) { estadoPw.textContent = 'Marque a confirmação depois de guardar a senha.'; return; }
      if (Array.from(senha.value).length < 8) { estadoPw.textContent = 'A senha precisa ter pelo menos 8 caracteres.'; senha.focus(); return; }
      if (senha.value !== confirma.value) { estadoPw.textContent = 'As senhas não coincidem. Digite novamente.'; confirma.focus(); return; }
      var segredo = senha.value;
      senha.value = ''; confirma.value = ''; enviarPw.disabled = true; estadoPw.textContent = 'Protegendo localmente…';
      P.pdf.proteger(arquivos, segredo).then(function (r) {
        segredo = '';
        if (!r || !r.ok) { estadoPw.textContent = r && r.texto || 'Não consegui proteger o arquivo. O original não foi alterado.'; return; }
        (r.arquivos || []).forEach(function (a) { P.pdf.baixar(a); });
        estadoPw.textContent = r.texto;
      }).catch(function () { segredo = ''; estadoPw.textContent = 'Não consegui proteger o arquivo neste aparelho. O original não foi alterado.'; })
        .then(function () { segredo = ''; senha.value = ''; confirma.value = ''; enviarPw.disabled = false; });
    });
    x.m.appendChild(form);
  }
  function formularioSenhaAbrirPdf(x, arquivos) {
    var form = h('form', { class: 'pdfpw', autocomplete: 'off', 'aria-label': 'Remover a senha do PDF' });
    var senha = h('input', { type: 'password', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Senha de abrir o PDF (deixe em branco se o PDF abre sem senha)' });
    var aviso1 = h('p', { class: 'pdfpw-warn', text: 'Digite aqui, não na conversa. A senha e o PDF ficam neste aparelho. Só funciona com a senha certa; em branco serve para PDF que abre mas trava copiar ou imprimir.' });
    var estadoPw = h('p', { role: 'status', 'aria-live': 'polite' });
    var enviarPw = h('button', { type: 'submit', text: 'Remover senha e baixar' });
    form.appendChild(h('label', {}, ['Senha de abrir o PDF', senha]));
    form.appendChild(aviso1); form.appendChild(enviarPw); form.appendChild(estadoPw);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var segredo = senha.value;
      senha.value = ''; enviarPw.disabled = true; estadoPw.textContent = 'Removendo a senha neste aparelho… (cada página é redesenhada, pode demorar)';
      P.pdf.removerSenha(arquivos, segredo).then(function (r) {
        segredo = '';
        if (!r || !r.ok) { estadoPw.textContent = r && r.texto || 'Não consegui remover a senha. O original não foi alterado.'; if (r && r.pedeSenha) senha.focus(); return; }
        (r.arquivos || []).forEach(function (a) { P.pdf.baixar(a); });
        estadoPw.textContent = r.texto + ((r.avisos || []).length ? ' ' + r.avisos.join(' ') : '');
      }).catch(function () { segredo = ''; estadoPw.textContent = 'Não consegui remover a senha neste aparelho. O original não foi alterado.'; })
        .then(function () { segredo = ''; senha.value = ''; enviarPw.disabled = false; });
    });
    x.m.appendChild(form);
  }
  var SEGUE_LOCAL = { calculo: ['explique essa conta passo a passo'], sem_resposta: ['o que você sabe fazer?'] };
  // Fichas de filtro (estilo abas do MSN) para os cartões de notícias e filmes: tocar numa ficha mostra só aquela fonte ou cinema.
  function fichasFiltro(nomes, aoEscolher) {
    var barra = h('div', { class: 'ntc-fichas', role: 'tablist' });
    nomes.forEach(function (nome, i) {
      var b = h('button', { type: 'button', class: 'ntc-ficha' + (i === 0 ? ' on' : ''), role: 'tab', 'aria-selected': i === 0 ? 'true' : 'false', text: nome });
      b.addEventListener('click', function () {
        Array.prototype.forEach.call(barra.children, function (x) { x.classList.remove('on'); x.setAttribute('aria-selected', 'false'); });
        b.classList.add('on'); b.setAttribute('aria-selected', 'true'); aoEscolher(nome);
      });
      barra.appendChild(b);
    });
    return barra;
  }
  // Botões de um toque: fazem o pedido no chat sem precisar digitar.
  function atalhos(lista) {
    return h('div', { class: 'ntc-fichas' }, lista.map(function (x) {
      var b = h('button', { type: 'button', class: 'ntc-ficha', text: x[0] });
      b.addEventListener('click', function () { enviar(x[1]); });
      return b;
    }));
  }
  // Guardados só neste aparelho (lidas, salvas, quero ver). Sem armazenamento, tudo segue funcionando.
  function guardado(k) { try { var v = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function guardar(k, v) { try { localStorage.setItem(k, JSON.stringify(v.slice(-200))); } catch (e) { /* sem espaço */ } }
  function alternar(k, id) { var v = guardado(k), i = v.indexOf(id); if (i === -1) v.push(id); else v.splice(i, 1); guardar(k, v); return i === -1; }
  function semAcento(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function campoBusca(rotulo, aoDigitar) {
    var c = h('input', { type: 'search', class: 'ntc-busca', placeholder: rotulo, 'aria-label': rotulo });
    c.addEventListener('input', function () { aoDigitar(semAcento(c.value).trim()); });
    return c;
  }
  // Ação dentro de um cartão que já é link: não deixa o toque abrir a matéria.
  function acaoCartao(texto, fazer) {
    var s = h('span', { class: 'flm-hora ntc-acao', role: 'button', tabindex: '0', text: texto });
    var agir = function (e) { if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); e.stopPropagation(); fazer(s); };
    s.addEventListener('click', agir); s.addEventListener('keydown', agir);
    return s;
  }
  function compartilhar(texto) {
    var zap = function () { window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank', 'noopener,noreferrer'); };
    if (navigator.share) navigator.share({ text: texto }).catch(function (e) { if (!e || e.name !== 'AbortError') zap(); }); else zap();
  }
  function haQuanto(n) {
    var m = n.ts ? Math.round((Date.now() - n.ts) / 60000) : -1;
    return m < 0 || m >= 1440 ? n.hora : m < 60 ? 'há ' + Math.max(1, m) + ' min' : 'há ' + Math.floor(m / 60) + ' h';
  }
  function mostrarMais(area, grade, itens, criar) {
    if (!itens.length) return;
    var resto = itens.slice(), b = h('button', { type: 'button', class: 'ntc-atualizar' });
    var rotulo = function () { b.textContent = 'Mostrar mais (' + resto.length + ')'; };
    b.addEventListener('click', function () { resto.splice(0, 8).forEach(function (x) { grade.appendChild(criar(x)); }); if (resto.length) rotulo(); else b.remove(); });
    rotulo(); area.appendChild(b);
  }
  function assuntos() {
    var v = null; try { v = localStorage.getItem('paulus-ntc-assuntos'); } catch (e) { /* usa o padrão */ }
    return v === null ? 'Bolsa Família, CRAS, assistência social, CadÚnico' : v;
  }
  // Arquivo de calendário (.ics) da próxima sessão de hoje. Boa Vista é UTC-4 o ano todo.
  function agendarSessao(f, cine, hora) {
    var dia = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Boa_Vista' });
    var utc = function (d) { return d.toISOString().replace(/[-:]|\.\d{3}/g, ''); };
    var ini = new Date(dia + 'T' + hora + ':00-04:00');
    var limpo = function (t) { return String(t).replace(/[\\;,]/g, '\\$&'); };
    var ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Paulus//Cinema//PT', 'BEGIN:VEVENT', 'UID:' + ini.getTime() + '-' + encodeURIComponent(f.titulo) + '@paulus', 'DTSTAMP:' + utc(new Date()), 'DTSTART:' + utc(ini), 'DTEND:' + utc(new Date(ini.getTime() + 2 * 3600e3)), 'SUMMARY:' + limpo('Cinema: ' + f.titulo), 'LOCATION:' + limpo(cine), 'BEGIN:VALARM', 'TRIGGER:-PT1H', 'ACTION:DISPLAY', 'DESCRIPTION:Sessão em 1 hora', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    baixarTexto('sessao.ics', ics, 'text/calendar;charset=utf-8');
  }
  // A primeira sessão de hoje que ainda não começou e tem lugar.
  function proximaSessao(f) {
    var agora = new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Boa_Vista', hour: '2-digit', minute: '2-digit' }), melhor = null;
    (f.cinemas || []).forEach(function (c) { (c.sessoes || []).forEach(function (x) {
      var m = /^(\d{2}:\d{2})/.exec(x);
      if (m && !/esgotado/.test(x) && m[1] >= agora && (!melhor || m[1] < melhor.hora)) melhor = { hora: m[1], cine: c.nome };
    }); });
    return melhor;
  }
  // Notícias do dia em cartões, no estilo do MSN: capa grande, grade com foto, veículo e hora, e lista curta. Sem foto, o cartão mostra a inicial do veículo.
  function cartoesNoticias(d) {
    var raiz = h('div', { class: 'ntc' });
    var cor = function (nome) { var n = 0; String(nome || '?').split('').forEach(function (c) { n = (n * 31 + c.charCodeAt(0)) % 360; }); return 'hsl(' + n + ',55%,28%)'; };
    function foto(n, cls) {
      var box = h('div', { class: 'ntc-foto ' + (cls || '') });
      var ini = h('span', { class: 'ntc-ini', text: String(n.fonte || '?').replace(/^g1\b.*/i, 'g1').trim().slice(0, 2).toUpperCase() });
      box.style.background = 'linear-gradient(135deg,' + cor(n.fonte) + ',#04151f)';
      box.appendChild(ini);
      if (n.imagem) {
        var im = h('img', { src: n.imagem, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', decoding: 'async' });
        im.addEventListener('error', function () { im.remove(); });
        box.appendChild(im);
      }
      return box;
    }
    function meta(n) { return h('div', { class: 'ntc-meta' }, [h('b', { text: n.fonte || '' }), n.hora ? h('span', { text: haQuanto(n), title: n.hora }) : null, n.cobertura > 1 ? h('span', { class: 'ntc-cob', text: n.cobertura + ' fontes' }) : null]); }
    function cartao(n, cls) {
      var a = h('a', { class: 'ntc-card ' + (cls || ''), href: n.url, target: '_blank', rel: 'noopener noreferrer' });
      a.appendChild(foto(n, cls));
      var t = h('div', { class: 'ntc-txt' }, [meta(n), h('div', { class: 'ntc-tit', text: n.titulo })]);
      if (n.resumo && cls === 'capa') t.appendChild(h('div', { class: 'ntc-res', text: n.resumo }));
      if (guardado('paulus-ntc-lidas').indexOf(n.url) !== -1) a.classList.add('lida');
      a.addEventListener('click', function () { var l = guardado('paulus-ntc-lidas'); if (l.indexOf(n.url) === -1) guardar('paulus-ntc-lidas', l.concat(n.url)); a.classList.add('lida'); });
      var salva = function () { return guardado('paulus-ntc-salvas').some(function (s) { return s.url === n.url; }); };
      t.appendChild(h('div', { class: 'ntc-acoes' }, [
        acaoCartao(salva() ? '★ Salva' : '☆ Salvar', function (s) {
          var tinha = salva(), v = guardado('paulus-ntc-salvas').filter(function (x) { return x.url !== n.url; });
          guardar('paulus-ntc-salvas', tinha ? v : v.concat(n)); s.textContent = tinha ? '☆ Salvar' : '★ Salva';
        }),
        acaoCartao('Compartilhar', function () { compartilhar(n.titulo + '\n' + n.url); })
      ]));
      a.appendChild(t);
      return a;
    }
    raiz.appendChild(h('div', { class: 'ntc-cab' }, [
      h('div', { class: 'ntc-h', text: 'Principais notícias' + (d.regiao === 'roraima' ? ' de Roraima' : ' do Brasil') }),
      h('div', { class: 'ntc-sub', text: [d.dia, d.atualizado ? 'atualizado às ' + d.atualizado : ''].filter(Boolean).join(' · ') })
    ]));
    var fim = d.regiao === 'roraima' ? ' em Roraima' : '';
    raiz.appendChild(atalhos([['Gerais', ''], ['Psicologia', ' de psicologia'], ['Política', ' de política'], ['Economia', ' de economia'], ['Saúde', ' de saúde'], ['Educação', ' de educação'], ['Segurança', ' de segurança'], ['Assistência social', ' de assistência social']].map(function (t) { return [t[0], 'notícias' + t[1] + fim]; })));
    var todas = d.itens || [];
    var area = h('div', { class: 'ntc-area' });
    var fonteAtual = '', termo = '', visiveis = [];
    function pintarArea(fonte) {
      fonteAtual = fonte;
      area.textContent = '';
      var it = fonte === 'Não lidas' || fonte === 'Meus assuntos' ? todas : fonte === 'Salvas' ? guardado('paulus-ntc-salvas').reverse() : fonte ? todas.filter(function (n) { return n.fonte === fonte; }) : todas;
      if (termo) it = it.filter(function (n) { return semAcento(n.titulo + ' ' + n.resumo + ' ' + n.fonte).indexOf(termo) !== -1; });
      if (fonte === 'Não lidas') { var lidas = guardado('paulus-ntc-lidas'); it = todas.filter(function (n) { return lidas.indexOf(n.url) === -1 && (!termo || semAcento(n.titulo + ' ' + n.resumo).indexOf(termo) !== -1); }); }
      if (fonte === 'Meus assuntos') {
        var meus = assuntos().split(',').map(function (x) { return semAcento(x).trim(); }).filter(Boolean);
        it = todas.filter(function (n) { var t = semAcento(n.titulo + ' ' + n.resumo); return meus.some(function (p) { return t.indexOf(p) !== -1; }) && (!termo || t.indexOf(termo) !== -1); });
        var campo = h('input', { type: 'text', class: 'ntc-busca', 'aria-label': 'Meus assuntos, separados por vírgula' });
        campo.value = assuntos();
        campo.addEventListener('change', function () { try { localStorage.setItem('paulus-ntc-assuntos', campo.value.slice(0, 300)); } catch (e) { /* sem espaço */ } pintarArea(fonteAtual); });
        area.appendChild(campo);
      }
      visiveis = it;
      if (!it.length) area.appendChild(h('div', { class: 'ntc-rod', text: fonte === 'Salvas' && !termo ? 'Nenhuma notícia salva neste aparelho.' : 'Nada encontrado.' }));
      var grade = h('div', { class: 'ntc-grade' });
      if (it[0]) grade.appendChild(cartao(it[0], 'capa'));
      it.slice(1, 7).forEach(function (n) { grade.appendChild(cartao(n, 'peq')); });
      area.appendChild(grade);
      mostrarMais(area, grade, it.slice(7), function (n) { return cartao(n, 'peq'); });
    }
    var nomes = []; todas.forEach(function (n) { if (n.fonte && nomes.indexOf(n.fonte) === -1) nomes.push(n.fonte); });
    raiz.appendChild(campoBusca('Buscar nas notícias', function (v) { termo = v; pintarArea(fonteAtual); }));
    raiz.appendChild(fichasFiltro(['Todas', 'Meus assuntos', 'Não lidas'].concat(nomes, 'Salvas'), function (v) { pintarArea(v === 'Todas' ? '' : v); }));
    if (window.speechSynthesis && window.SpeechSynthesisUtterance) {
      var ouvir = h('button', { type: 'button', class: 'ntc-atualizar', text: '▶ Ouvir manchetes' }), falando = false;
      var parar = function () { falando = false; ouvir.textContent = '▶ Ouvir manchetes'; };
      ouvir.addEventListener('click', function () {
        window.speechSynthesis.cancel();
        if (falando) { parar(); return; }
        var lote = visiveis.slice(0, 8);
        if (!lote.length) return;
        falando = true; ouvir.textContent = '■ Parar';
        lote.forEach(function (n, i) { var u = new window.SpeechSynthesisUtterance(n.titulo); u.lang = 'pt-BR'; if (i === lote.length - 1) u.onend = parar; window.speechSynthesis.speak(u); });
      });
      raiz.appendChild(ouvir);
    }
    pintarArea('');
    raiz.appendChild(area);
    var atualizarN = h('button', { type: 'button', class: 'ntc-atualizar', text: '↻ Atualizar' });
    atualizarN.addEventListener('click', function () { atualizarN.disabled = true; enviar('principais notícias do dia' + (d.regiao === 'roraima' ? ' de Roraima' : '')); });
    raiz.appendChild(atualizarN);
    raiz.appendChild(h('div', { class: 'ntc-rod', text: 'Fontes: ' + (d.fontes || []).join(', ') + '. Toque no cartão para ler a matéria.' + (d.falhas ? ' ' + d.falhas + (d.falhas === 1 ? ' fonte não respondeu agora.' : ' fontes não responderam agora.') : '') }));
    return raiz;
  }
  // Filmes em cartaz em cartões, no mesmo estilo das notícias: capa grande, grade com pôster, cinemas e horários, e lista de pré-venda.
  // Sem pôster, o cartão mostra as iniciais do filme sobre um fundo colorido.
  function cartoesFilmes(d) {
    var raiz = h('div', { class: 'ntc flm' });
    var cor = function (nome) { var n = 0; String(nome || '?').split('').forEach(function (c) { n = (n * 31 + c.charCodeAt(0)) % 360; }); return 'hsl(' + n + ',55%,28%)'; };
    function iniciais(t) { var p = String(t || '?').replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(function (w) { return w.length > 2; }); return (p.length ? p : [String(t || '?')]).slice(0, 2).map(function (w) { return w.charAt(0); }).join('').toUpperCase(); }
    function foto(f, cls) {
      var box = h('div', { class: 'ntc-foto flm-foto ' + (cls || '') });
      box.style.background = 'linear-gradient(135deg,' + cor(f.titulo) + ',#04151f)';
      box.appendChild(h('span', { class: 'ntc-ini', text: iniciais(f.titulo) }));
      if (f.imagem) {
        var im = h('img', { src: f.imagem, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', decoding: 'async' });
        im.addEventListener('error', function () { im.remove(); });
        box.appendChild(im);
      }
      var sel = [f.estreia ? 'Estreia' : '', f.preVenda ? 'Pré-venda' : ''].filter(Boolean).join(' · ');
      if (sel) box.appendChild(h('span', { class: 'flm-selo', text: sel }));
      if (f.classificacao) box.appendChild(h('span', { class: 'flm-cl', text: f.classificacao === 'livre' ? 'L' : String(f.classificacao).replace(/\s*anos/, '') }));
      return box;
    }
    function falta(hora, agora) {
      var min = function (x) { var p = x.split(':'); return p[0] * 60 + Number(p[1]); }, d2 = min(hora) - min(agora);
      return d2 <= 90 ? ' · em ' + d2 + ' min' : '';
    }
    // Horários em etiquetas; a próxima sessão (hora de Boa Vista) fica destacada.
    function horarios(lista, versoes) {
      var agora = new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Boa_Vista', hour: '2-digit', minute: '2-digit' });
      var achou = false;
      return h('span', { class: 'flm-horas' }, lista.map(function (s, i) {
        var m = /\d{1,2}[:h]\d{2}/.exec(s);
        var prox = !/amanh/i.test(d.diaSessoes || '') && !achou && !/esgotado/.test(s) && !!m && ('0' + m[0].replace('h', ':')).slice(-5) >= agora;
        if (prox) achou = true;
        return h('span', { class: 'flm-hora' + (prox ? ' prox' : ''), title: prox ? 'Próxima sessão' : '', text: s + (versoes[i] ? ' ' + versoes[i] : '') + (prox ? falta(m[0].replace('h', ':'), agora) : '') });
      }));
    }
    function cartao(f, cls) {
      var a = h('a', { class: 'ntc-card ' + (cls || ''), href: f.url, target: '_blank', rel: 'noopener noreferrer' });
      a.appendChild(foto(f, cls));
      var meta = [f.generos, f.duracao].filter(Boolean).join(' · ');
      var t = h('div', { class: 'ntc-txt' }, [h('div', { class: 'ntc-tit', text: f.titulo })]);
      if (meta) t.appendChild(h('div', { class: 'ntc-meta', text: meta }));
      var trailer = h('span', { class: 'flm-hora flm-trailer', role: 'link', tabindex: '0', text: 'Ver trailer' });
      var abrir = function (e) {
        if (e.type === 'keydown' && e.key !== 'Enter') return;
        e.preventDefault(); e.stopPropagation();
        window.open('https://www.youtube.com/results?search_query=' + encodeURIComponent(f.titulo + ' trailer oficial'), '_blank', 'noopener,noreferrer');
      };
      trailer.addEventListener('click', abrir); trailer.addEventListener('keydown', abrir);
      var quero = function () { return guardado('paulus-flm-quero').indexOf(f.titulo) !== -1; };
      t.appendChild(h('div', { class: 'ntc-acoes' }, [trailer,
        acaoCartao(quero() ? '★ Quero ver' : '☆ Quero ver', function (s) { s.textContent = alternar('paulus-flm-quero', f.titulo) ? '★ Quero ver' : '☆ Quero ver'; }),
        acaoCartao('Compartilhar', function () {
          compartilhar([f.titulo + ' (' + (/amanh/i.test(d.diaSessoes || '') ? 'amanhã' : d.dia) + ')'].concat((f.cinemas || []).map(function (c) { return c.nome + ': ' + ((c.sessoes || []).join(', ') || 'ver horários no site'); }), f.url).join('\n'));
        })
      ]));
      var px = !/amanh/i.test(d.diaSessoes || '') && proximaSessao(f);
      if (px) t.lastChild.appendChild(acaoCartao('+ Agenda ' + px.hora, function () { agendarSessao(f, px.cine, px.hora); }));
      (f.cinemas || []).forEach(function (c) {
        var linha = c.sessoes && c.sessoes.length ? horarios(c.sessoes, c.versoes || []) : (c.semMaisHoje ? h('span', { text: 'sem mais sessões hoje' }) : null);
        t.appendChild(h('div', { class: 'flm-cine' }, [h('b', { text: c.nome }), linha]));
      });
      a.appendChild(t);
      return a;
    }
    raiz.appendChild(h('div', { class: 'ntc-cab' }, [
      h('div', { class: 'ntc-h', text: 'Filmes em cartaz em Boa Vista' }),
      d.filtro ? h('div', { class: 'ntc-sub', text: 'Filtro: ' + d.filtro + '. ' + (d.avisoFiltro || '') }) : null,
      h('div', { class: 'ntc-sub', text: [d.dia, d.atualizado ? 'atualizado às ' + d.atualizado : ''].filter(Boolean).join(' · ') })
    ]));
    var area = h('div', { class: 'ntc-area' });
    raiz.appendChild(atalhos([['Hoje', 'filmes em cartaz hoje'], ['Amanhã', 'filmes em cartaz amanhã']]));
    var tipo = 'Tudo', cineAtual = '', termo = '';
    function pintarArea(cine) {
      area.textContent = '';
      var base = (d.filmes || []).map(function (f) {
        if (!cine) return f;
        var cs = (f.cinemas || []).filter(function (c) { return c.nome === cine; });
        return cs.length ? Object.assign({}, f, { cinemas: cs }) : null;
      }).filter(Boolean);
      if (termo) base = base.filter(function (f) { return semAcento(f.titulo + ' ' + f.generos).indexOf(termo) !== -1; });
      if (tipo === 'Quero ver') { var q = guardado('paulus-flm-quero'); base = base.filter(function (f) { return q.indexOf(f.titulo) !== -1; }); }
      if (tipo === 'Infantil') base = base.filter(function (f) { return /anima|infantil/i.test(f.generos || '') || /^(l|livre)$/i.test(f.classificacao || ''); });
      if (tipo === 'Estreias') base = base.filter(function (f) { return f.estreia; });
      var rx = tipo === 'Dublado' ? /dub/i : tipo === 'Legendado' ? /leg/i : null;
      if (rx) base = base.map(function (f) {
        var cs = (f.cinemas || []).map(function (c) { var v = c.versoes || [];
          var ok = function (_, i) { return rx.test(v[i] || ''); };
          return Object.assign({}, c, { sessoes: (c.sessoes || []).filter(ok), versoes: v.filter(ok), semMaisHoje: false }); })
          .filter(function (c) { return c.sessoes.length; });
        return cs.length ? Object.assign({}, f, { cinemas: cs }) : null;
      }).filter(Boolean);
      // "A seguir": só sessões que ainda não começaram (hora de Boa Vista) e com lugar, da mais próxima para a mais tarde.
      if (tipo === 'A seguir') {
        var jaSao = new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Boa_Vista', hour: '2-digit', minute: '2-digit' });
        var hm = function (s) { var m = /(\d{1,2})[:h](\d{2})/.exec(s); return m && !/esgotado/.test(s) ? ('0' + m[1]).slice(-2) + ':' + m[2] : ''; };
        var primeira = function (f) { return f.cinemas.reduce(function (min, c) { return c.sessoes.reduce(function (a, s) { return hm(s) < a ? hm(s) : a; }, min); }, '99'); };
        base = base.map(function (f) {
          var cs = (f.cinemas || []).map(function (c) {
            var v = c.versoes || [], ok = function (s) { return hm(s) >= jaSao; };
            return Object.assign({}, c, { sessoes: (c.sessoes || []).filter(ok), versoes: v.filter(function (_, i) { return ok((c.sessoes || [])[i] || ''); }) });
          }).filter(function (c) { return c.sessoes.length; });
          return cs.length ? Object.assign({}, f, { cinemas: cs, preVenda: false }) : null;
        }).filter(Boolean).sort(function (a, b) { return primeira(a).localeCompare(primeira(b)); });
      }
      if ((tipo !== 'Tudo' || termo) && !base.length) area.appendChild(h('div', { class: 'ntc-rod', text: 'Nenhum filme com esse filtro.' }));
      var fav = guardado('paulus-flm-quero'), emCartaz = base.filter(function (f) { return !f.preVenda; });
      if (tipo !== 'A seguir') emCartaz.sort(function (a, b) { return (fav.indexOf(b.titulo) !== -1) - (fav.indexOf(a.titulo) !== -1); });
      var pre = base.filter(function (f) { return f.preVenda; });
      var grade = h('div', { class: 'ntc-grade' });
      if (emCartaz[0]) grade.appendChild(cartao(emCartaz[0], 'capa'));
      emCartaz.slice(1, 9).forEach(function (f) { grade.appendChild(cartao(f, 'peq')); });
      area.appendChild(grade);
      // Aba de um cinema sem filmes: diz por quê e leva ao site, em vez de ficar vazia.
      var info = (d.cinemas || []).filter(function (c) { return c.nome === cine; })[0];
      if (info && !base.length) {
        var porque = info.status === 'falhou' ? 'Não consegui ler este cinema agora' + (info.motivo ? ' (' + info.motivo + ')' : '') + '.'
          : info.status === 'sem_filtro' ? 'Nenhum filme deste cinema atende ao filtro.' : 'Sem sessões publicadas neste site agora.';
        area.appendChild(h('div', { class: 'ntc-rod' }, [porque + ' ', info.url ? h('a', { href: info.url, target: '_blank', rel: 'noopener noreferrer', text: 'Abrir o site do cinema' }) : null]));
      }
      mostrarMais(area, grade, emCartaz.slice(9).concat(pre), function (f) { return cartao(f, 'peq'); });
    }
    // Uma aba geral e uma por cinema, mesmo o que não trouxe filme agora.
    var nomesCine = (d.cinemas || []).map(function (c) { return c.nome; });
    if (nomesCine.length > 1) raiz.appendChild(fichasFiltro(['Todos'].concat(nomesCine), function (v) { cineAtual = v === 'Todos' ? '' : v; pintarArea(cineAtual); }));
    raiz.appendChild(fichasFiltro(['Tudo', 'A seguir', 'Dublado', 'Legendado', 'Infantil', 'Estreias', 'Quero ver'].filter(function (n) {
      if (n === 'A seguir') return !/amanh/i.test(d.diaSessoes || '');
      var rv = n === 'Dublado' ? /dub/i : n === 'Legendado' ? /leg/i : null;
      return !rv || (d.filmes || []).some(function (f) { return (f.cinemas || []).some(function (c) { return (c.versoes || []).some(function (x) { return rv.test(x); }); }); });
    }), function (v) { tipo = v; pintarArea(cineAtual); }));
    raiz.appendChild(campoBusca('Buscar filme ou gênero', function (v) { termo = v; pintarArea(cineAtual); }));
    pintarArea('');
    raiz.appendChild(area);
    var cines = (d.cinemas || []).filter(function (c) { return c.url; }).map(function (c) { return h('a', { href: c.url, target: '_blank', rel: 'noopener noreferrer', text: c.nome }); });
    var rod = h('div', { class: 'ntc-rod' }, ['Cinemas: ']);
    cines.forEach(function (a, i) { if (i) rod.appendChild(document.createTextNode(', ')); rod.appendChild(a); });
    rod.appendChild(document.createTextNode('. Programação sujeita a alteração. Toque no cartão para ver horários e comprar.' + (d.falhas ? ' ' + d.falhas + (d.falhas === 1 ? ' site não trouxe sessões agora.' : ' sites não trouxeram sessões agora.') : '')));
    raiz.appendChild(rod);
    var atualizarF = h('button', { type: 'button', class: 'ntc-atualizar', text: '↻ Atualizar' });
    atualizarF.addEventListener('click', function () { atualizarF.disabled = true; enviar('filmes em cartaz'); });
    raiz.appendChild(atualizarF);
    return raiz;
  }
  // "2**3" é potência, não negrito: o ** de abertura não pode vir colado em número, letra ou parêntese.
  function temMarcacao(t) { return /(^|[^\w)*])\*\*(?=[^\s*])[^*\n]*[^\s*]\*\*(?!\w)|^#{1,4}\s|^\|.*\|\s*\n\|?\s*:?-{2,}/m.test(String(t || '')); }
  function desenhar(x, r) {
    var corpo = x.corpo;
    fimPensando(x);
    if (!x.streamed && !reduzido) { x.corpo.classList.add('rev'); setTimeout(function () { x.corpo.classList.remove('rev'); }, 700); }
    x.m.setAttribute('data-k', r.tipo || 'ia');
    if (!x.cotaContada) { x.cotaContada = true; try { if (window.PaulusCotaLocal && window.PaulusCotaLocal.registrar(r)) cota.pintar(); } catch (e) { /* a contagem nunca atrapalha a resposta */ } }
    if (reagirMascote) { try { reagirMascote(r); } catch (e) { /* o mascote nunca atrapalha a resposta */ } }
    var kk = x.m.querySelector('.mh .k'); if (kk) decod(kk, (r.boaVista ? 'BOA VISTA' : (KIND[r.tipo] || 'IA')) + (LOCAL[r.tipo] && r.tipo !== 'busca' && r.tipo !== 'acao' ? ' · NO APARELHO' : ''), 420);
    legenda('');
    if (r.tipo === 'crise') x.m.classList.add('alerta');
    if (r.tipo === 'ia' || r.tipo === 'norma' || r.tipo === 'revisao' || r.tipo === 'psicometria' || r.tipo === 'logica' || r.tipo === 'grafico' || r.tipo === 'tabela' || r.tipo === 'consulta' || r.tipo === 'espanhol' || r.tipo === 'ingles' || r.tipo === 'psicologia') pintar(corpo, r.texto);
    else if (r.tipo !== 'crise' && temMarcacao(r.texto)) pintar(corpo, r.texto);   // resposta do aparelho com **negrito**, título ou tabela: nada de asteriscos soltos
    else corpo.textContent = r.texto || '';
    if (r.noticias && r.noticias.itens && r.noticias.itens.length) { try { var cn = cartoesNoticias(r.noticias); corpo.textContent = ''; corpo.appendChild(cn); } catch (e) { /* fica o texto */ } }
    if (r.filmes && r.filmes.filmes && r.filmes.filmes.length) { try { var cf = cartoesFilmes(r.filmes); corpo.textContent = ''; corpo.appendChild(cf); } catch (e) { /* fica o texto */ } }
    if (r.tipo === 'desenho' && r.svg) { var dwl = desenho(r.svg); if (dwl) x.m.appendChild(dwl); }
    if (r.tipo === 'grafico' && r.svg) {
      var figura = h('img', { class: 'grafico-local', src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(r.svg), alt: r.grafico && r.grafico.titulo ? 'Gráfico: ' + r.grafico.titulo : 'Gráfico gerado localmente', loading: 'lazy' });
      figura.style.cssText = 'display:block;width:100%;height:auto;background:#fff;border-radius:8px;margin:12px 0;'; corpo.appendChild(figura);
      var nomeSvg = String(r.grafico && r.grafico.titulo || 'grafico').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'grafico';
      var FTg = window.PaulusFerramentas, barraG = null;
      // mesma barra da prévia do painel de Gráficos: SVG, PNG, PNG alta resolução, CSV, copiar, ampliar, relatório em PDF, receita e aparência
      if (FTg && FTg.graficoBarra) { try { barraG = FTg.graficoBarra(r); } catch (e) { barraG = null; } }
      if (barraG) x.m.appendChild(barraG);
      else {
        var acG = [btn('Baixar SVG', function () { baixarTexto(nomeSvg + '.svg', r.svg, 'image/svg+xml;charset=utf-8'); })];
        if (r.csv) acG.push(btn('Baixar CSV', function () { baixarTexto(r.csvNome || (nomeSvg + '.csv'), r.csv, 'text/csv;charset=utf-8'); }));
        x.m.appendChild(h('div', { class: 'ac' }, acG));
      }
    }
    // panorama da tabela: miniaturas de cada gráfico + a barra de ações do conjunto
    if (r.tipo === 'grafico' && r.galeria && r.galeria.length) {
      var FTp = window.PaulusFerramentas;
      try { var galP = FTp && FTp.graficoGaleria ? FTp.graficoGaleria(r) : null; if (galP) corpo.appendChild(galP); var barP = FTp && FTp.graficoBarra ? FTp.graficoBarra(r) : null; if (barP) x.m.appendChild(barP); } catch (e) { /* o texto do panorama continua valendo */ }
    }
    if (r.tipo === 'grafico' && (r.svg || (r.galeria && r.galeria.length)) && r.pedidoGrafico) ultimoGrafico = r;
    if (r.tipo === 'grafico' && r.opcoesGrafico && r.opcoesGrafico.length) {
      // menu de gráficos da tabela anexada: cada botão envia um pedido completo, que o Paulus desenha no aparelho (sem IA)
      var mg = h('div', { class: 'mg', role: 'group', 'aria-label': 'Gráficos possíveis para esta tabela' });
      r.opcoesGrafico.forEach(function (g) {
        var linha = h('div', { class: 'mgl' }, [h('span', { class: 'mgt', text: g.grupo })]);
        var bs = h('div', { class: 'ac' });
        g.itens.forEach(function (it) { bs.appendChild(h('button', { type: 'button', class: 'mgb', title: it.pedido, on: { click: function () { enviar(it.pedido); } } }, [h('span', { text: it.rotulo })])); });
        linha.appendChild(bs); mg.appendChild(linha);
      });
      x.m.appendChild(mg);
    }
    // busca no cadastro (pessoa, curso, lista): nomes clicáveis, PDF, planilha, .csv e abrir na aba — tudo no aparelho
    ultimaBusca = null;
    if (r.cadastro && window.PaulusFerramentas && window.PaulusFerramentas.buscaBarra) { try { var bbc = window.PaulusFerramentas.buscaBarra(r); if (bbc) { x.m.appendChild(bbc); ultimaBusca = r; } } catch (e) { /* a resposta em texto continua valendo */ } }
    if (r.tabelaCriada) ultimaTabelaCriada = r.tabelaCriada;
    if (r.tipo === 'tabela' && r.csv && r.tabelaCriada) x.m.appendChild(barraTabelaCriada(r));
    else if (r.tipo === 'tabela' && r.csv) x.m.appendChild(h('div', { class: 'ac' }, [btn('Baixar CSV', function () { baixarTexto(r.csvNome || 'tabela.csv', r.csv, 'text/csv;charset=utf-8'); })]));
    if (r.tipo === 'crise') {
      var ul = h('ul'); (r.telefones || []).forEach(function (t) { ul.appendChild(h('li', {}, [h('a', { href: 'tel:' + String(t.numero).replace(/\D/g, ''), text: t.numero }), ' ' + (t.nome || '')])); });
      corpo.appendChild(ul);
    }
    if (r.tipo === 'revisao' && r.original && window.PaulusOrtografia && window.PaulusOrtografia.disponivel()) {
      // dicionário de português (o do Verbus), conferido no aparelho sobre o texto já com as correções por regra
      x.m.appendChild(window.PaulusOrtografia.painel(r.corrigido || r.original));
    }
    if (r.tipo === 'busca') {
      var lb = h('ul');
      (r.itens || []).forEach(function (it) {
        var li = h('li'); li.appendChild(h('strong', { text: it.titulo || '' }));
        if (it.detalhe) li.appendChild(document.createTextNode(' — ' + it.detalhe));
        lb.appendChild(li);
      });
      if ((r.itens || []).length) corpo.appendChild(lb);
    }
    var calcRepete = r.tipo === 'calculo' && r.itens && r.itens.length === 1 && (function (c) { var v = String(c.texto || c.valor || '').trim(); return v && String(r.texto || r.resposta || corpo.textContent || '').indexOf(v) !== -1; })(r.itens[0]);
    if (r.tipo === 'calculo' && r.itens && r.itens.length && !calcRepete) {
      var lc = h('ul'); r.itens.forEach(function (c) { lc.appendChild(h('li', { text: c.texto || (c.expressao + ' = ' + c.valor) })); }); corpo.appendChild(lc);
    }
    if (r.tipo === 'rota') {
      var pm = pontosDoMapa(r);
      if (pm.pontos.length) mapaRota(x, { pontos: pm.pontos, linha: pm.linha, modo: r.modo || '', svg: r.svg });
      else esquemaSvg(x, r.svg);
      if (r.destino && r.destino.nome) x.m.appendChild(cartaoDestino(r));
      var ac2 = h('div', { class: 'ac' });
      (r.links || []).forEach(function (l, i) {
        var url = typeof l === 'string' ? l : l.url, rot = typeof l === 'string' ? 'Abrir no mapa ' + (i + 1) : (l.rotulo || 'Abrir no mapa');
        if (url && /^https:\/\//.test(url)) ac2.appendChild(h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', text: rot }));
      });
      if (r.gpx) ac2.appendChild(btn('GPX', function () { baixarTexto('rota.gpx', r.gpx, 'application/gpx+xml'); }));
      if (r.kml) ac2.appendChild(btn('KML', function () { baixarTexto('rota.kml', r.kml, 'application/vnd.google-earth.kml+xml'); }));
      if (ac2.childNodes.length) x.m.appendChild(ac2);
    }
    if (r.tipo === 'modelo') {
      var am = h('div', { class: 'ac' });
      (r.arquivos || []).forEach(function (a) {
        am.appendChild(btn('⤓ Baixar ' + (a.rotulo || a.nome), function () { P.modelos.baixar(r.modelo).then(function (ok) { aviso(ok ? 'Modelo baixado.' : 'Abri o modelo em outra aba.'); }); }));
        if (a.url && !/^[a-z]+:/i.test(a.url)) am.appendChild(h('a', { href: a.url, target: '_blank', rel: 'noopener noreferrer', text: 'Abrir agora' }));
      });
      if (am.childNodes.length) x.m.appendChild(am);
    }
    if (r.tipo === 'miniapp' && r.miniapp && r.miniapp.html) {
      // arquivo .html pronto (shared/miniapp.mjs): baixar e abrir no navegador; o console não o executa (a política de segurança da página bloquearia scripts de fora)
      var mi = r.miniapp, acM = h('div', { class: 'ac' });
      acM.appendChild(btn('⤓ Baixar ' + mi.nome, function () { baixarTexto(mi.nome, mi.html, 'text/html;charset=utf-8'); aviso('Arquivo baixado. Abra-o no navegador.'); }));
      acM.appendChild(btn('Copiar código', function () {
        try { navigator.clipboard.writeText(mi.html).then(function () { aviso('Código copiado.'); }, function () { aviso('Não consegui copiar. Use Baixar.'); }); } catch (e) { aviso('Não consegui copiar. Use Baixar.'); }
      }));
      x.m.appendChild(acM);
    }
    if (r.qrs && r.qrs.length) {
      r.qrs.forEach(function (q, i) {
        var box = h('div', { class: 'qrbox' });
        var img = h('img', { alt: 'QR Code de ' + q.alvo, src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(q.svg) });
        img.style.cssText = 'width:200px;max-width:100%;background:#fff;border-radius:8px;margin-top:6px;display:block'; box.appendChild(img);
        box.appendChild(h('div', { class: 'f', text: q.alvo.length > 90 ? q.alvo.slice(0,87)+'...' : q.alvo }));
        var acts = h('div', { class: 'ac' }), suffix = r.qrs.length > 1 ? '-' + (i+1) : '';
        acts.appendChild(btn('⤓ PNG', function () { var a=P.qr.arquivo(q.qr,'png'); baixarTexto(a.nome.replace('.png',suffix+'.png'),a.bytes,a.tipo); }));
        acts.appendChild(btn('⤓ SVG', function () { var a=P.qr.arquivo(q.qr,'svg',{alvo:q.alvo}); baixarTexto(a.nome.replace('.svg',suffix+'.svg'),a.texto,a.tipo); }));
        box.appendChild(acts); x.m.appendChild(box);
      });
    }
    if (r.tipo === 'pdf') {
      var ap = h('div', { class: 'ac' });
      (r.arquivos || []).forEach(function (a) { ap.appendChild(btn('⤓ ' + a.nome + (a.paginas ? ' (' + a.paginas + ' pág.)' : ''), function () { P.pdf.baixar(a); })); });
      if (r.precisaArquivo) ap.appendChild(btn('📎 Anexar PDF', function () { $('fi').click(); }));
      if (ap.childNodes.length) x.m.appendChild(ap);
      if (r.requerSenha && r.__pdfOrigem) formularioSenhaPdf(x, r.__pdfOrigem);
      if (r.requerSenhaAbrir && r.__pdfOrigem) formularioSenhaAbrirPdf(x, r.__pdfOrigem);
      delete r.__pdfOrigem;
    }
    if (r.tipo === 'acao' && r.pedeConfirmacao) {
      x.m.appendChild(h('div', { class: 'ac' }, [btn('Confirmar', function () { r.confirmar(); aviso('Feito.'); }), btn('Cancelar', function () { aviso('Cancelado.'); })]));
    }
    if (r.tipo === 'acao_desconhecida' && r.opcoesAcoes && r.opcoesAcoes.length) {
      var ao = h('div', { class: 'ac' }); r.opcoesAcoes.forEach(function (o) { ao.appendChild(btn(o.rotulo, function () { r.aprender(o.id); if (typeof o.executar === 'function') { o.executar(); aviso('Abri: ' + o.rotulo + '.'); } else aviso('Aprendi.'); })); }); x.m.appendChild(ao);
    }
    // Guia do app: "Abrir <aba>" como botão (quem toca é a pessoa); o texto já diz como pedir pelo chat.
    if (r.tipo === 'guia' && r.acoes && r.acoes.length) {
      var gb = h('div', { class: 'ac' });
      r.acoes.forEach(function (o) { gb.appendChild(btn(o.rotulo, function () { if (typeof o.executar === 'function') { o.executar(); aviso(o.rotulo + '.'); } })); });
      x.m.appendChild(gb);
    }
    if (r.tipo !== 'bloqueio' && r.tipo !== 'erro') acoes(x, r);
    var rp = rodape(r); if (rp) x.m.appendChild(rp);
    var cz = window.PaulusStatus ? window.PaulusStatus.certeza(r) : ''; if (cz) x.m.appendChild(h('div', { class: 'f', 'data-certeza': '1', text: cz }));
    if (r.habilidades && r.habilidades.length) x.m.appendChild(h('div', { class: 'f', text: 'Habilidades usadas: ' + r.habilidades.join(', ') }));
    if (r.tipo === 'grafico' && r.svg && docAtivo && !(r.sugestoes && r.sugestoes.length)) r.sugestoes = ['quais outros gráficos dá para fazer?'];   // volta ao menu da tabela em uso, no aparelho
    if (!(r.sugestoes && r.sugestoes.length) && SEGUE_LOCAL[r.tipo]) r.sugestoes = SEGUE_LOCAL[r.tipo];   // continuação sugerida no aparelho, sem IA
    if (r.sugestoes && r.sugestoes.length) {
      var sg = h('div', { class: 'sug', role: 'group', 'aria-label': 'Continuar a conversa' }, [h('span', { class: 'sgl', text: 'Continuar' })]);
      r.sugestoes.slice(0, 3).forEach(function (s) { sg.appendChild(h('button', { type: 'button', class: 'sgb', on: { click: function () { enviar(s); } } }, [ico('seta'), h('span', { text: s })])); }); x.m.appendChild(sg);
    }
  }

  // ------------------------------------------------------------ mapa (Leaflet + OpenStreetMap, carregado só quando há mapa)
  // Fundo: tiles do OpenStreetMap (a área vista é pedida ao servidor de tiles). A linha é reta (estimativa); "Pelas ruas" é opcional.
  var BV = [2.8235, -60.6758], ASK_RUAS = false;
  // Cartão de destino estilo HUD: "quero ir a X". Tudo montado com createElement (sem innerHTML); o link só abre se for https.
  function cartaoDestino(r) {
    var d = r.destino, NS = 'http://www.w3.org/2000/svg';
    var modos = { carro: 'CARRO', moto: 'MOTO', bicicleta: 'BICICLETA', pe: 'A PÉ' };
    var url = ''; (r.links || []).forEach(function (l) { var u = typeof l === 'string' ? l : l.url; if (!url && u && /^https:\/\//.test(u)) url = u; });
    var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 220 54'); svg.setAttribute('class', 'dsvg'); svg.setAttribute('aria-hidden', 'true');
    var mk = function (tag, at) { var e = document.createElementNS(NS, tag); Object.keys(at).forEach(function (k) { e.setAttribute(k, at[k]); }); svg.appendChild(e); return e; };
    mk('path', { d: 'M12 40 C 60 40, 70 12, 110 22 S 170 40, 198 18', class: 'dlinha' });
    mk('circle', { cx: 12, cy: 40, r: 4, class: 'dorig' });
    mk('circle', { cx: 198, cy: 18, r: 9, class: 'dret' }); mk('circle', { cx: 198, cy: 18, r: 3, class: 'dalvo' });
    mk('path', { d: 'M198 5v6M198 25v6M185 18h6M205 18h6', class: 'dret2' });
    var card = h('div', { class: 'destino' }, [
      h('div', { class: 'dtag', text: 'DESTINO' + (d.noDiretorio ? ' · NO DIRETÓRIO' : ' · PELO TEXTO') }),
      h('div', { class: 'dnome', text: d.nome }),
      d.endereco ? h('div', { class: 'dend', text: d.endereco }) : null,
      svg,
      h('div', { class: 'dchips' }, [h('span', { text: 'MODO ' + (modos[r.modo] || 'CARRO') }), h('span', { text: 'SAÍDA · SUA POSIÇÃO' }), h('span', { text: 'MAPA · PASSO A PASSO' })])
    ]);
    if (url) card.appendChild(h('a', { class: 'dgo', href: url, target: '_blank', rel: 'noopener noreferrer', text: '▶ INICIAR NAVEGAÇÃO' }));
    return card;
  }

  function esquemaSvg(x, svg) {
    if (!svg) return;
    var img = h('img', { alt: 'Desenho da rota', src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) });
    img.style.cssText = 'max-width:100%;background:#fff;border-radius:8px;margin-top:6px'; x.m.appendChild(img);
  }
  function pontosDoMapa(r) {
    var fs = (r.geojson && r.geojson.features) || [], pontos = [], linha = [];
    fs.forEach(function (f) {
      if (!f || !f.geometry) return;
      var c = f.geometry.coordinates;
      if (f.geometry.type === 'Point' && c && isFinite(c[0]) && isFinite(c[1])) pontos.push({ nome: String((f.properties && f.properties.nome) || ''), lat: c[1], lng: c[0] });
      else if (f.geometry.type === 'LineString' && c) c.forEach(function (p) { if (isFinite(p[0]) && isFinite(p[1])) linha.push([p[1], p[0]]); });
    });
    if (!linha.length) linha = pontos.map(function (p) { return [p.lat, p.lng]; });
    return { pontos: pontos, linha: linha };
  }
  var leafletPronto = null;
  function carregarLeaflet() {
    if (window.L && window.L.map) return Promise.resolve(window.L);
    if (!leafletPronto) leafletPronto = new Promise(function (ok, no) {
      var sc = document.createElement('script'); sc.src = 'leaflet.js';
      sc.onload = function () { if (window.L && window.L.map) ok(window.L); else { leafletPronto = null; no(new Error('leaflet')); } };
      sc.onerror = function () { leafletPronto = null; no(new Error('leaflet')); };
      document.head.appendChild(sc);
    });
    return leafletPronto;
  }
  function kmTxt(m) { return (m / 1000).toFixed(1).replace('.', ',') + ' km'; }
  function mapaRota(x, o) {
    var area = h('div', { class: 'mapa', role: 'region', 'aria-label': 'Mapa' }), leg = h('div', { class: 'mleg', role: 'status' });
    var ac = h('div', { class: 'ac' });
    x.m.appendChild(area); x.m.appendChild(leg); x.m.appendChild(ac);
    leg.textContent = 'CARREGANDO MAPA…';
    carregarLeaflet().then(function (L) {
      if (!area.isConnected) return;
      var temLinha = o.linha.length > 1, linhaL = null, euL = null;
      var map = L.map(area, { scrollWheelZoom: false, zoomSnap: 0.5, attributionControl: true }).setView(BV, 13);
      var tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>' });
      var semFundo = false;
      tiles.on('tileerror', function () { if (!semFundo) { semFundo = true; leg.textContent = 'MAPA DE FUNDO INDISPONÍVEL (SEM INTERNET): MOSTRANDO SÓ AS PARADAS.'; } });
      tiles.addTo(map);
      if (temLinha) linhaL = L.polyline(o.linha, { color: '#37e6ff', weight: 3, opacity: 0.9, dashArray: '6 8' }).addTo(map);
      o.pontos.forEach(function (p, i) {
        var ic = L.divIcon({ className: '', html: h('div', { class: 'pin' + (i === 0 ? ' s' : ''), text: String(i + 1) }), iconSize: [26, 26], iconAnchor: [13, 13] });
        L.marker([p.lat, p.lng], { icon: ic, keyboard: false }).addTo(map).bindTooltip(h('span', { text: p.nome + (i === 0 ? ' (saída)' : '') }), { direction: 'top', offset: [0, -12] });
      });
      function ajustar() {
        if (o.linha.length > 1) map.fitBounds(L.latLngBounds(o.linha).pad(0.2), { maxZoom: 16 });
        else if (o.pontos.length === 1) map.setView([o.pontos[0].lat, o.pontos[0].lng], 15);
        else map.setView(BV, 13);
      }
      ajustar();
      if (typeof ResizeObserver !== 'undefined') { try { new ResizeObserver(function () { map.invalidateSize(); }).observe(area); } catch (e) { /* segue */ } }
      leg.textContent = '';
      if (temLinha) leg.appendChild(document.createTextNode('Linha reta entre as paradas (estimativa). '));
      else leg.appendChild(document.createTextNode('Boa Vista (RR). '));
      var nota = h('span', { text: '' }); leg.appendChild(nota);
      if (temLinha) ac.appendChild(btn('Ajustar', ajustar, 'Enquadrar a rota inteira'));
      if (temLinha) ac.appendChild(btn('Pelas ruas', function (e) { pelasRuas(e.target); }, 'Traçar pelas ruas (usa um servidor externo do OpenStreetMap)'));
      ac.appendChild(btn('Onde estou', function () {
        aviso('Obtendo sua posição…');
        obterPosicao().then(function (p) {
          if (!p) { aviso('Não consegui a sua posição. Permita a localização no navegador.'); return; }
          if (euL) map.removeLayer(euL);
          euL = L.marker([p.lat, p.lng], { icon: L.divIcon({ className: '', html: h('div', { class: 'pin eu', text: 'EU' }), iconSize: [26, 26], iconAnchor: [13, 13] }), keyboard: false }).addTo(map);
          map.setView([p.lat, p.lng], Math.max(map.getZoom(), 15));
        });
      }, 'Mostrar a minha posição no mapa'));
      function pelasRuas(b) {
        if (!ASK_RUAS) {
          if (!confirm('Para traçar pelas ruas, as coordenadas das paradas (inclusive a sua posição, se for a saída) serão enviadas ao servidor de rotas do OpenStreetMap (routing.openstreetmap.de). Continuar?')) return;
          ASK_RUAS = true;
        }
        var perfil = o.modo === 'bicicleta' ? 'routed-bike' : o.modo === 'pe' ? 'routed-foot' : 'routed-car';
        if (o.linha.length > 25) { aviso('Rota longa demais para traçar pelas ruas.'); return; }
        var coords = o.linha.map(function (c) { return c[1].toFixed(5) + ',' + c[0].toFixed(5); }).join(';');
        b.disabled = true; nota.textContent = 'Traçando pelas ruas…';
        fetch('https://routing.openstreetmap.de/' + perfil + '/route/v1/driving/' + coords + '?overview=full&geometries=geojson', { credentials: 'omit' })
          .then(function (rs) { return rs.ok ? rs.json() : Promise.reject(new Error('http')); })
          .then(function (j) {
            var rt = j && j.code === 'Ok' && j.routes && j.routes[0];
            if (!rt || !rt.geometry || !rt.geometry.coordinates || !rt.geometry.coordinates.length) throw new Error('vazio');
            linhaL.setLatLngs(rt.geometry.coordinates.map(function (c) { return [c[1], c[0]]; })); linhaL.setStyle({ dashArray: null, weight: 4 });
            map.fitBounds(linhaL.getBounds().pad(0.15), { maxZoom: 17 });
            leg.textContent = ''; leg.appendChild(h('span', {}, ['Pelas ruas: ', h('b', { text: kmTxt(rt.distance) + ' · ' + Math.max(1, Math.round(rt.duration / 60)) + ' min' }), ' (rotas do OpenStreetMap, sem trânsito).']));
          })
          .catch(function () { b.disabled = false; nota.textContent = 'Não consegui traçar pelas ruas agora; mantive a linha reta.'; });
      }
    }).catch(function () {
      if (area.isConnected) { area.remove(); leg.remove(); ac.remove(); esquemaSvg(x, o.svg); }
    });
  }
  // ------------------------------------------------------------ ordens para o mapa 3D de Boa Vista
  // O texto nunca é executado aqui: vai ao mapa (aba aberta, pelo canal "paulus-mapa-bv") ou na URL (?ordem=), e o mapa só roda as ações da lista fechada dele.
  var MO = null, canalMapa = null, mapaAberto = false, esperaMapa = {}, idMapa = 0;
  try { import('./mapa-ordens.mjs').then(function (m) { MO = m; }).catch(function () { MO = null; }); } catch (e) { MO = null; }
  try {
    if (typeof BroadcastChannel === 'function') {
      canalMapa = new BroadcastChannel('paulus-mapa-bv');
      canalMapa.onmessage = function (e) {
        var d = e.data || {};
        if (d.t === 'oi') mapaAberto = true; else if (d.t === 'tchau') mapaAberto = false;
        else if ((d.t === 'resp' || d.t === 'estado') && esperaMapa[d.id]) { var f = esperaMapa[d.id]; delete esperaMapa[d.id]; f(d); }
      };
      canalMapa.postMessage({ t: 'ping' });
    }
  } catch (e) { canalMapa = null; }
  function mapaOrdemEnviar(texto) {
    if (!MO || !MO.pareceOrdemDoMapa) return false;
    var livre = !!(mapaAberto && canalMapa && MO.pareceConversaDoMapa && MO.pareceConversaDoMapa(texto));   // com o mapa aberto, conversa livre sobre ele também vale
    if (!livre && !MO.pareceOrdemDoMapa(texto)) return false;
    var falaMapa = /\b(mapa|3d)\b/i.test(texto);
    if (!falaMapa && /\b(roraima|brasil|amazonas|manaus|estado|pais|mundo|municipio|cidade de)\b/i.test(texto.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))) return false;   // pergunta sobre outro lugar não é ordem do mapa de Boa Vista
    if (!(mapaAberto && canalMapa) && !falaMapa) return false;   // sem o mapa aberto, só abre se a pessoa falou em "mapa"
    vozPendente = false;
    var x = msgPaulus(); fimPensando(x);
    x.m.setAttribute('data-k', 'geo'); var kk = x.m.querySelector('.mh .k'); if (kk) decod(kk, 'MAPA 3D · ORDEM', 420);
    var fim = function (t) { x.corpo.textContent = t; transcricao.push({ papel: 'Paulus', texto: t }); rolar(true); };
    if (mapaAberto && canalMapa) {
      var id = ++idMapa, tm = setTimeout(function () { delete esperaMapa[id]; mapaAberto = false; fim('O mapa 3D não respondeu (a aba foi fechada?). Abra o mapa e peça de novo.'); }, 2500);
      esperaMapa[id] = function (d) {
        clearTimeout(tm);
        // O mapa leu por regras. Se não entendeu tudo, a IA do Paulus interpreta o que sobrou (frase livre, pergunta sobre os dados, várias ações).
        var resto = d.entendeu ? (d.sobrou || []).join('; ') : texto;
        if (resto && P.mapa && P.mapa.consultar) mapaIA(resto, d, fim); else fim(d.texto || (d.entendeu ? 'Feito.' : 'O mapa não entendeu essa ordem.'));
      };
      canalMapa.postMessage({ t: 'ordem', id: id, texto: texto.slice(0, 600) });
      x.corpo.textContent = 'Mandando a ordem para o mapa 3D…';
      return true;
    }
    var cat = (P.modelos && P.modelos.catalogo) || [], mod = null;
    for (var i = 0; i < cat.length; i++) if (cat[i].id === 'mapa-boa-vista') mod = cat[i];
    if (!mod) { fim('O mapa 3D de Boa Vista não está nesta versão.'); return true; }
    var w = abrirAba(P.modelos.url(mod) + '?ordem=' + encodeURIComponent(texto.slice(0, 600)));
    fim(w ? 'Abri o mapa 3D de Boa Vista e mandei a ordem: ' + texto + '. Na próxima vez, com o mapa aberto, a ordem vai direto para ele.' : 'O navegador bloqueou a nova aba. Libere pop-ups para este site e peça de novo.');
    return true;
  }
  function mapaIA(resto, feito, fim) {
    var base = feito.entendeu ? (feito.texto || '').replace(/\s*Não entendi:.*$/, '') : '';
    var cai = function () { fim(feito.texto || 'O mapa não entendeu essa ordem.'); };
    var hist = transcricao.filter(function (h) { return !h.local; }).slice(-9, -1).map(function (h) { return { papel: h.papel === 'Você' ? 'usuario' : 'paulus', texto: h.texto }; });
    var id = ++idMapa, tm = setTimeout(function () { delete esperaMapa[id]; cai(); }, 2500);
    esperaMapa[id] = function (e) {
      clearTimeout(tm);
      P.mapa.consultar(resto, { bairros: e.bairros, camadas: e.camadas, estado: e.resumo && e.resumo.estado, resumo: e.resumo }, hist).then(function (r) {
        if (!r) { cai(); return; }
        var junta = function (feitoIA) {
          var sug = r.sugestoes && r.sugestoes.length ? ' Experimente: “' + r.sugestoes.join('”; “') + '”.' : '';
          fim([base, r.resposta, feitoIA].filter(Boolean).join(' ') + sug);
        };
        if (!r.acoes.length) { junta(''); return; }
        var id2 = ++idMapa, tm2 = setTimeout(function () { delete esperaMapa[id2]; junta(''); }, 2500);
        esperaMapa[id2] = function (d2) { clearTimeout(tm2); junta(d2.texto); };
        canalMapa.postMessage({ t: 'acoes', id: id2, acoes: r.acoes });
      }).catch(cai);
    };
    canalMapa.postMessage({ t: 'estado', id: id });
  }
  function mostrarMapaBV() {
    var x = msgPaulus(); fimPensando(x);
    x.m.setAttribute('data-k', 'geo'); var kk = x.m.querySelector('.mh .k'); if (kk) decod(kk, 'MAPA · NO APARELHO', 420);
    x.corpo.textContent = 'Mapa de Boa Vista (RR). Toque em “Onde estou” para ver a sua posição. Para uma rota, peça: traçar rota saindo daqui: CAPS II e CRAS Cauamé.';
    mapaRota(x, { pontos: [], linha: [], modo: '' });
    transcricao.push({ papel: 'Paulus', texto: '[mapa de Boa Vista]' }); rolar(true);
  }
  function pedidoDeMapa(t) {
    var a = semAcento(t);
    return /\bmapa\b/.test(a) && /boa vista/.test(a) && !/(rota|trajeto|como chegar|distancia|perto|coordenad|bairro|\bkm\b|endereco)/.test(a);
  }

  // ------------------------------------------------------------ envio
  function mudarBotao(enviando) {
    go.textContent = enviando ? 'Parar' : 'Enviar'; go.classList.toggle('stop', enviando);
    log.setAttribute('aria-busy', enviando ? 'true' : 'false');
    ocupado = enviando; estadoUI(enviando ? 'busy' : (gravando ? 'listen' : 'idle'));
  }
  // Respostas que não vieram em fluxo (norma, revisão, idioma, memória) também "são digitadas", em ~1 s.
  var TIPA = { ia: 1, norma: 1, revisao: 1, espanhol: 1, ingles: 1, psicologia: 1 };
  function digitar(x, texto, vivo) {
    return new Promise(function (resolve) {
      var i = 0, passo = Math.max(4, Math.ceil(texto.length / 50));
      x.corpo.classList.add('dig');
      (function f() {
        if (!vivo() || !x.m.isConnected) { resolve(); return; }
        i = Math.min(texto.length, i + passo);
        pintar(x.corpo, texto.slice(0, i), i < texto.length); rolar();
        if (i >= texto.length) { resolve(); return; }
        setTimeout(f, 22);
      })();
    });
  }
  // ------------------------------------------------------------ anotações (lista de compras no Firebase; não passa pela IA)
  var N = window.PaulusNotas, modoNota = false;
  function notasEnviar(texto) {
    var cmd = N && N.interpretar(texto, { modoNota: modoNota }); modoNota = false;
    if (!cmd) return false;
    var x = msgPaulus(); x.m.setAttribute('data-k', 'notas'); var kk = x.m.querySelector('.mh .k'); if (kk) kk.textContent = 'ANOTAÇÕES';
    x.corpo.textContent = '…'; estadoUI('busy');
    N.executar(cmd).then(function (t) { return t; }, function (e) { x.m.setAttribute('data-k', 'erro'); return (e && e.message) || 'Não consegui acessar as anotações.'; }).then(function (t) {
      estadoUI('idle'); pintar(x.corpo, t); transcricao.push({ papel: 'Paulus', texto: t }); if (vozLigada) falar(t, 'resumo'); rolar(true);
    });
    return true;
  }
  // Confirmação dentro da conversa: nunca executa ação destrutiva sem escolha explícita.
  if (window.PaulusConfirmar) window.PaulusConfirmar.init({ pergunta: function (texto, op) {
    return new Promise(function (resolve) { var x = msgPaulus(); x.m.setAttribute('data-k', 'acao'); x.corpo.textContent = texto; var box = h('div', { class: 'ac' });
      box.appendChild(btn(op.sim, function () { box.remove(); resolve(true); })); box.appendChild(btn(op.nao, function () { box.remove(); resolve(false); })); x.corpo.appendChild(box); });
  }});
  // Despesas pelo chat ("quanto falta pagar?", "paguei a água 92,40"): responde no aparelho, sem IA e sem cota.
  function despesasEnviar(texto) {
    var DPS = window.PaulusDespesas, r = null;
    try { r = DPS && DPS.chat ? DPS.chat(texto) : null; } catch (e) { r = null; }
    if (!r) return false;
    vozPendente = false;
    if (window.PaulusTom) r = window.PaulusTom.temperar('despesas', texto, r);
    var x = msgPaulus(); x.m.setAttribute('data-k', 'notas'); var kk = x.m.querySelector('.mh .k'); if (kk) kk.textContent = 'DESPESAS';
    pintar(x.corpo, r); transcricao.push({ papel: 'Paulus', texto: r }); estadoUI('idle'); if (vozLigada) falar(r, 'resumo'); rolar(true);
    return true;
  }
  // "e se…?": antes e depois, sem gravar (console/simulador.js)
  function simularEnviar(texto) {
    var SM = window.PaulusSimulador, A = window.PaulusApto, r = null, d = new Date();
    var hoje = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    try { r = SM ? SM.responder(texto, hoje, A && A.dados) : null; } catch (e) { r = null; }
    if (!r) return false;
    vozPendente = false;
    var x = msgPaulus(); x.m.setAttribute('data-k', 'notas'); var kk = x.m.querySelector('.mh .k'); if (kk) kk.textContent = 'SIMULAÇÃO';
    pintar(x.corpo, r); transcricao.push({ papel: 'Paulus', texto: r }); estadoUI('idle'); if (vozLigada) falar(r, 'resumo'); rolar(true);
    return true;
  }
  // "Paulus, status": autodiagnóstico do aparelho (console/status.js)
  function statusEnviar(texto) {
    var ST = window.PaulusStatus;
    if (!ST || !ST.pedido(texto)) return false;
    vozPendente = false;
    var x = msgPaulus(); x.m.setAttribute('data-k', 'notas'); var kk = x.m.querySelector('.mh .k'); if (kk) kk.textContent = 'STATUS';
    x.corpo.textContent = '…';
    ST.coletar().then(function (d) { var r = ST.montar(d); pintar(x.corpo, r); transcricao.push({ papel: 'Paulus', texto: r }); if (vozLigada) falar(r, 'resumo'); rolar(true); });
    return true;
  }
  // Perguntas sobre o apartamento e sobre o que está tocando: respondem no aparelho, com os dados das abas.
  function abasEnviar(texto) {
    var CA = window.PaulusChatAbas, A = window.PaulusApto, r = null;
    try { r = CA ? CA.interpretar(texto, A && A.dados ? A.dados() : null) : null; } catch (e) { r = null; }
    if (!r) return false;
    vozPendente = false;
    var x = msgPaulus(); x.m.setAttribute('data-k', 'notas'); var kk = x.m.querySelector('.mh .k'); if (kk) kk.textContent = r.aba ? 'APARTAMENTO' : 'TOCANDO';
    if (window.PaulusTom) r.texto = window.PaulusTom.temperar(r.aba ? 'APARTAMENTO' : 'TOCANDO', texto, r.texto);
    pintar(x.corpo, r.texto); transcricao.push({ papel: 'Paulus', texto: r.texto }); estadoUI('idle'); if (vozLigada) falar(r.texto, 'resumo'); rolar(true);
    if (r.abrir && A && A.abrir) A.abrir(r.aba);
    return true;
  }
  // Agenda pelo chat (pagamento e 13º, datas do MDS, mês inteiro, seus compromissos): responde no aparelho, sem IA.
  var agendaPendente = null;
  function agendaEnviar(texto) {
    var AC = window.PaulusAgendaChat, r = null, p = null;
    var pend = agendaPendente; agendaPendente = null;   // "Para quando?" / "O que devo escrever?" vale só para a mensagem seguinte
    try {
      if (AC && window.PaulusAgenda && window.PaulusAgenda.marcar) {
        p = AC.pedido(texto);
        if (!p && pend && Date.now() - pend.em < 180000) { var junto = AC.completar(pend.frase, pend.falta, texto); if (junto) { p = AC.pedido(junto); texto = junto; } }
      }
    } catch (e) { p = null; }
    if (p) { if (p.falta) agendaPendente = { frase: texto, falta: p.falta, em: Date.now() }; marcarPeloChat(p); return true; }
    try { r = AC ? AC.responder(texto) : null; } catch (e) { r = null; }
    if (!r) return false;
    vozPendente = false; modoNota = false;
    var x = msgPaulus(); x.m.setAttribute('data-k', 'notas'); var kk = x.m.querySelector('.mh .k'); if (kk) kk.textContent = r.rot;
    pintar(x.corpo, r.texto); transcricao.push({ papel: 'Paulus', texto: r.texto }); estadoUI('idle'); if (vozLigada) falar(r.texto, 'resumo'); rolar(true);
    return true;
  }
  // "marque reunião segunda às 10h": mostra o que vai gravar e só grava depois do toque em Marcar.
  function marcarPeloChat(p) {
    var AC = window.PaulusAgendaChat, A = window.PaulusAgenda;
    vozPendente = false; modoNota = false;
    var x = msgPaulus(); x.m.setAttribute('data-k', 'acao'); var kk = x.m.querySelector('.mh .k'); if (kk) kk.textContent = 'AGENDA';
    function dizer(t) { pintar(x.corpo, t); transcricao.push({ papel: 'Paulus', texto: t }); if (vozLigada) falar(t, 'resumo'); rolar(true); }
    estadoUI('idle');
    if (p.erro) { dizer(p.erro); return; }
    if (A.dias() === null) { dizer('A agenda está bloqueada: abra a Agenda, informe a senha e peça de novo.'); return; }
    if (p.rec) p.datas = A.datasRepeticao(p);
    dizer(AC.confirmacao(p));
    var box = h('div', { class: 'ac' });
    box.appendChild(btn('Marcar', function () {
      box.remove();
      A.marcar(p).then(function (r) {
        if (!r.ok) { dizer(r.msg); return; }
        dizer('Marcado na Agenda: **' + p.texto + '**, ' + p.k.split('-').reverse().join('/') + (p.hora ? ' às ' + p.hora : '') + (p.rec ? ', com ' + r.total + ' datas' : '') + '.');
        var des = h('div', { class: 'ac' }); des.appendChild(btn('Desfazer', function () { des.remove(); A.desmarcar(p.k, r.id).then(function (ok) { dizer(ok ? 'Desfeito: o compromisso saiu da Agenda.' : 'Não consegui desfazer. Apague pela Agenda.'); }); })); x.corpo.appendChild(des); rolar(true);
      }, function () { dizer('Não consegui salvar na Agenda.'); });
    }));
    box.appendChild(btn('Cancelar', function () { box.remove(); dizer('Nada foi marcado.'); }));
    x.corpo.appendChild(box); rolar(true);
  }
  // Perguntas sobre os meus dados (contas, tarefas, compras, o dia, resumo): no aparelho, sem IA.
  function dadosEnviar(texto) {
    var MD = window.PaulusMeusDados, r = null;
    try { r = MD ? MD.interpretar(texto, { despesas: window.PaulusDespesas, notas: N, agenda: window.PaulusAgenda, lembretes: window.PaulusLembretes }) : null; } catch (e) { r = null; }
    if (!r) return false;
    vozPendente = false; modoNota = false;
    var x = msgPaulus(); x.m.setAttribute('data-k', 'notas'); var kk = x.m.querySelector('.mh .k'); if (kk) kk.textContent = r.rot;
    x.corpo.textContent = '…'; estadoUI('busy');
    r.texto.then(null, function () { return 'Não consegui ler os dados agora.'; }).then(function (t) {
      estadoUI('idle'); pintar(x.corpo, t); transcricao.push({ papel: 'Paulus', texto: t }); if (vozLigada) falar(t, 'resumo'); rolar(true);
    });
    return true;
  }
  // Prazos em dias úteis e busca global: respondem no aparelho, sem IA e sem cota.
  function graficoLocal(promessa) {   // resposta de um comando de gráfico: bolha do Paulus no aparelho, sem IA
    var x = msgPaulus(); x.m.setAttribute('data-k', 'grafico'); var kk = x.m.querySelector('.mh .k'); if (kk) kk.textContent = 'GRÁFICO · NO APARELHO';
    x.corpo.textContent = 'Um instante…';
    Promise.resolve(promessa).then(function (tx) { return String(tx || ''); }, function (e) { return 'Não consegui: ' + (e && e.message ? e.message : e); }).then(function (tx) {
      pintar(x.corpo, tx); transcricao.push({ papel: 'Paulus', texto: tx }); estadoUI('idle'); if (vozLigada) falar(tx, 'resumo'); rolar(true);
    });
  }
  function localEnviar(texto) {
    var DU = window.PaulusDiasUteis, BG = window.PaulusBuscaGlobal, r = null, rot = 'DIAS ÚTEIS';
    if (BG) { var bq = BG.interpretar(texto); if (bq && bq.consulta) { r = BG.responder(bq.consulta); rot = 'BUSCA'; } }
    if (!r && BG && BG.agenda) { var ag = null; try { ag = BG.agenda(texto); } catch (e) { ag = null; } if (ag) { r = ag; rot = 'AGENDA'; } }
    if (!r && DU) { var d = DU.interpretar(texto); if (d) r = d.texto; }
    if (!r) return false;
    var x = msgPaulus(); x.m.setAttribute('data-k', 'notas'); var kk = x.m.querySelector('.mh .k'); if (kk) kk.textContent = rot;
    pintar(x.corpo, r); transcricao.push({ papel: 'Paulus', texto: r }); estadoUI('idle'); if (vozLigada) falar(r, 'resumo'); rolar(true);
    return true;
  }
  var L = window.PaulusLembretes;
  if (L) L.init({ avisar: function (l) { aviso('Lembrete: ' + l.texto); } });
  if (window.PaulusAgenda) window.PaulusAgenda.init();
  var agendaBtn = document.createElement('button'); agendaBtn.type='button'; agendaBtn.textContent='AGENDA'; agendaBtn.className='ch'; agendaBtn.setAttribute('aria-label','Abrir agenda Paulus'); agendaBtn.addEventListener('click',function(){window.PaulusAgenda.abrir(true);});
  var toolbar=document.getElementById('tb'); if(toolbar) toolbar.appendChild(agendaBtn);
  var hojeBtn=document.createElement('button'); hojeBtn.type='button'; hojeBtn.textContent='HOJE'; hojeBtn.className='ch'; hojeBtn.setAttribute('aria-label','Abrir o painel Hoje'); hojeBtn.addEventListener('click',function(){ if(window.PaulusHoje) window.PaulusHoje.abrir(); }); if(toolbar) toolbar.appendChild(hojeBtn);
  function enviarPesquisa(pergunta, confirmado) {
    if (!confirmado && pareceNome(pergunta)) {   // nome de pessoa só sai do aparelho com um toque de confirmação
      var c = msgPaulus(); c.m.setAttribute('data-k', 'acao'); var ck = c.m.querySelector('.mh .k'); if (ck) ck.textContent = 'CONFIRMAR PESQUISA';
      c.corpo.textContent = 'Isto parece ter o nome de uma pessoa: "' + pergunta + '". Se for de alguém atendido, não pesquise. Enviar para a internet?';
      var box = h('div', { class: 'ac' });
      box.appendChild(btn('Pesquisar', function () { box.remove(); enviarPesquisa(pergunta, true); }));
      box.appendChild(btn('Cancelar', function () { box.remove(); c.corpo.textContent = 'Pesquisa cancelada. Nada foi enviado.'; }));
      c.corpo.appendChild(box); estadoUI('idle'); rolar(true); return true;
    }
    var x = msgPaulus(); x.m.setAttribute('data-k', 'busca'); x.corpo.textContent = 'Iniciando pesquisa pública…'; var kk = x.m.querySelector('.mh .k'); if (kk) kk.textContent = 'PESQUISA NA WEB';
    estadoUI('busy');
    var salvo = lerPesquisaSalva();
    (salvo && salvo.q === pergunta ? Promise.resolve({ id: salvo.id }) : apiPesquisa('/investigacao', { method: 'POST', body: JSON.stringify({ query: pergunta }) }))
      .then(function (j) {
        if (!j.id) throw new Error('O Worker não devolveu um identificador.');
        try { localStorage.setItem(ID_PESQUISA, JSON.stringify({ id: j.id, q: pergunta, t: salvo && salvo.id === j.id ? salvo.t : Date.now() })); } catch (_) { /* segue sem guardar o id */ }
        acompanharPesquisa(j.id, pergunta, x);
      })
      .catch(function (e) { x.m.setAttribute('data-k', 'erro'); x.corpo.textContent = e.message || 'Não foi possível iniciar a pesquisa.'; estadoUI('idle'); });
    return true;
  }
  var ID_PESQUISA = 'paulus.investigacoes';
  function lerPesquisaSalva() {
    try { var g = JSON.parse(localStorage.getItem(ID_PESQUISA) || 'null'); return g && g.id && g.q && Date.now() - (g.t || 0) < 3600000 ? g : null; }
    catch (_) { return null; }
  }
  function esquecerPesquisa() { try { localStorage.removeItem(ID_PESQUISA); } catch (_) { /* sem armazenamento */ } }
  function apiPesquisa(url, opts) {
    var S = window.PaulusSessao, tk = Promise.resolve('');
    try { if (S && S.token) tk = Promise.resolve(typeof S.token === 'function' ? S.token() : S.token).then(function (t) { return t || ''; }, function () { return ''; }); } catch (_) { /* sem sessão */ }
    return tk.then(function (t) {
      opts = opts || {}; opts.headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {}); if (t) opts.headers.Authorization = 'Bearer ' + t; opts.credentials = 'omit';
      return fetch(ENDPOINT + url, opts).then(function (r) { return r.json().then(function (j) { if (!r.ok) { var e = new Error(j.erro || 'Falha na pesquisa.'); e.status = r.status; throw e; } return j; }); });
    });
  }
  function acompanharPesquisa(id, pergunta, x) {
    var inicio = Date.now(), falhas = 0;
    function falhar(msg) { x.m.setAttribute('data-k', 'erro'); x.corpo.textContent = msg; estadoUI('idle'); }
    function outra() {
      if (Date.now() - inicio > 180000) { falhar('A pesquisa está demorando demais. Recarregue o Paulus mais tarde para buscar o resultado.'); return; }
      var s = Math.round((Date.now() - inicio) / 1000);
      x.corpo.textContent = 'Buscando e lendo as fontes…' + (s >= 5 ? ' (' + s + ' s)' : '');
      setTimeout(consultar, s < 30 ? 2000 : 4000);
    }
    function consultar() {
      apiPesquisa('/investigacao/' + encodeURIComponent(id)).then(function (j) {
        falhas = 0;
        if (j.status === 'complete' && j.output) { esquecerPesquisa(); apresentarPesquisa(x, pergunta, j.output); estadoUI('idle'); return; }
        if (j.status === 'errored' || j.status === 'terminated' || j.erro) { esquecerPesquisa(); falhar(j.erro || 'A pesquisa falhou. Tente de novo.'); return; }
        outra();
      }).catch(function (e) {
        if (e.status === 404) { esquecerPesquisa(); falhar('Essa pesquisa já não está disponível. Faça de novo.'); return; }
        if (++falhas < 4) { outra(); return; }
        falhar('Sem conexão para buscar o resultado. Recarregue o Paulus para retomar. ' + e.message);
      });
    }
    consultar();
  }
  // Troca [1], [2] do texto pelo link da fonte correspondente.
  function ligarReferencias(el, fontes) {
    var nos = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) if (/\[\d{1,2}\]/.test(n.nodeValue)) nos.push(n);
    nos.forEach(function (no) {
      var frag = document.createDocumentFragment();
      no.nodeValue.split(/(\[\d{1,2}\])/).forEach(function (p) {
        var m = /^\[(\d{1,2})\]$/.exec(p), f = m && fontes[m[1] - 1];
        frag.appendChild(f ? h('a', { href: f.url, target: '_blank', rel: 'noopener noreferrer', title: f.title || f.url, text: p }) : document.createTextNode(p));
      });
      no.parentNode.replaceChild(frag, no);
    });
  }
  function apresentarPesquisa(x, pergunta, res) {
    var fontes = res.sources || [], v = res.verification || {}, texto = res.synthesis || 'Pesquisa concluída sem síntese.';
    x.corpo.textContent = '';
    var body = h('div'); pintar(body, texto); ligarReferencias(body, fontes); x.corpo.appendChild(body);
    x.corpo.appendChild(h('p', { class: 'verificacao', text: (v.reliable ? '✓ Citações e números conferidos com as fontes lidas.' : '⚠ Verificação limitada: ' + (v.summary || 'revise fontes e citações.')) + (res.method === 'ia-externa' ? ' Redigido pela IA de reserva.' : '') }));
    var rodape = '';
    if (fontes.length) {
      var list = h('ol');
      fontes.forEach(function (f, i) {
        var site = ''; try { site = new URL(f.url).hostname.replace(/^www\./, ''); } catch (_) { /* endereço sem site */ }
        var estado = f.kind === 'pdf' ? 'PDF não lido' : f.text ? 'lida' : 'só o resumo do buscador';
        var li = h('li'); li.appendChild(h('a', { href: f.url, target: '_blank', rel: 'noopener noreferrer', text: f.title || f.url }));
        li.appendChild(h('span', { text: ' — ' + site + (f.official ? ' · oficial' : '') + ' · ' + estado })); list.appendChild(li);
        rodape += '\n' + (i + 1) + '. ' + (f.title || f.url) + ' — ' + f.url;
      });
      x.corpo.appendChild(list);
    }
    var completo = texto + (rodape ? '\n\nFontes (pesquisa em ' + (res.today || '') + '):' + rodape : '');
    var ac = h('div', { class: 'ac' });
    ac.appendChild(btn('Copiar com fontes', function () { (navigator.clipboard ? navigator.clipboard.writeText(completo) : Promise.reject()).then(function () { aviso('Copiado.'); }, function () { aviso('Não consegui copiar.'); }); }));
    x.corpo.appendChild(ac);
    transcricao.push({ papel: 'Paulus', texto: completo });
    if (P.anotarTroca) P.anotarTroca(pergunta, texto);
    rolar(true);
  }
  // Pesquisa que ficou no meio (recarga ou queda de conexão): retoma sem enviar nada de novo.
  function retomarPesquisa() { var g = lerPesquisaSalva(); if (g) enviarPesquisa(g.q, true); }
  // Pedido em primeira pessoa sobre se ferir não vai para buscador: segue para o Paulus, que acolhe.
  function pesquisaEnviar(texto) {
    var m = /^\/pesquisar\s+([\s\S]+)$/i.exec(texto.trim()); if (!m) return false;
    if (/\b(me matar|me suicidar|tirar (a )?minha( própria)? vida|quero morrer|me cortar|me machucar|me ferir)\b/i.test(m[1]) || P.temDadoPessoal(m[1])) return false;
    enviarPesquisa(m[1].trim()); return true;
  }
  // >>> pedido-web: só quando o pedido cita a internet de forma clara ("pesquise na internet ...")
  function pedidoWeb(texto) {
    var t = String(texto || '').trim().replace(/^(?:(?:paulus|por favor|agora|então)[\s,!:]+)+/i, '').replace(/^(?:(?:você )?(?:pode|poderia|consegue)|quero que (?:você )?|preciso que (?:você )?)\s*/i, '').replace(/^me\s+/i, '');
    var verbo = /^(?:pesquis(?:a|e|ar)|busc(?:a|ar)|busque|procur(?:a|e|ar)|olh(?:a|e|ar)|v(?:eja|er|ê)|fa(?:ça|z|zer) uma (?:pesquisa|busca))(?![a-zà-ú])/i;
    var onde = /(?:^|\s)(?:(?:na|pela) (?:internet|web|rede)|no google|on-?line)(?=$|[\s,.:;?!])/i;
    var v = verbo.exec(t);
    if (!v || !onde.test(t)) return null;
    return t.slice(v[0].length).replace(onde, ' ').replace(/\s+/g, ' ').trim()
      .replace(/^[\s,:;´`'"-]*(?:(?:para mim|pra mim|por favor)\s+)?(?:(?:sobre|por|a respeito de)\s+)?/i, '').replace(/(?:[\s,]+(?:por favor|para mim|pra mim))?[\s?.!:;,]*$/i, '');
  }
  // <<< pedido-web
  // >>> parece-nome: duas ou mais palavras com inicial maiúscula que não são lugar, órgão ou programa conhecido
  function pareceNome(texto) {
    var publico = /^(Boa|Vista|Roraima|Brasil|Bolsa|Família|Cadastro|Único|Conselho|Tutelar|Federal|Estadual|Municipal|Regional|Ministério|Secretaria|Operação|Acolhida|Centro|Referência|Assistência|Social|Desenvolvimento|Universidade|Instituto|Tribunal|Defensoria|Prefeitura|Governo|Programa|Serviço|Sistema|Único|Saúde|Educação|Justiça|Lei|Norma|Portaria|Resolução|Diário|Oficial|São|Paulo|Rio|Janeiro|Grande|Norte|Sul|Minas|Gerais|Mato|Grosso|Santa|Catarina|Espírito|Santo|Previdência|Cidadania|Benefício|Censo|Suas|Pronto|Atendimento|Hospital|Escola|Psicologia)$/;
    var re = /[A-ZÀ-Ý][a-zà-ÿ]+(?:\s+(?:(?:de|da|do|dos|das|e)\s+)?[A-ZÀ-Ý][a-zà-ÿ]+)+/g, m;
    while ((m = re.exec(String(texto || '')))) {
      var livres = m[0].split(/\s+/).filter(function (p) { return /^[A-ZÀ-Ý]/.test(p) && !publico.test(p); });
      if (livres.length >= 2) return true;
    }
    return false;
  }
  // <<< parece-nome
  function webEnviar(texto) {
    var c = pedidoWeb(texto);
    if (c === null || P.temDadoPessoal(texto) || P.detectarCrise(texto)) return false;
    var A = window.PaulusArtigos; if (A && /\bartigos?\b/i.test(c) && A.interpretar(texto)) return false;
    if (!c || /^(?:isso|isto|essa (?:pergunta|dúvida)|esse assunto)$/i.test(c)) {   // "pesquise isso na internet": usa a pergunta anterior
      var meus = transcricao.filter(function (m) { return m.papel === 'Você'; });
      c = meus.length > 1 ? String(meus[meus.length - 2].texto || '') : '';
      if (!c || P.temDadoPessoal(c) || P.detectarCrise(c)) return false;
    }
    vozPendente = false; enviarPesquisa(c.slice(0, 400)); return true;
  }
  // Artigos científicos (console/artigos.js). Dado pessoal ou crise não são enviados a terceiros: o pedido segue para o Paulus, que trata.
  function artigosEnviar(texto) {
    var A = window.PaulusArtigos, p = A && A.interpretar(texto);
    if (!p || P.temDadoPessoal(texto) || P.detectarCrise(texto)) return false;
    vozPendente = false;
    var x = msgPaulus(); x.m.setAttribute('data-k', 'busca'); var kk = x.m.querySelector('.mh .k'); if (kk) kk.textContent = p.salvos ? 'ARTIGOS · SALVOS' : p.scielo ? 'ARTIGOS · SCIELO' : 'ARTIGOS';
    var registro = null;
    A.painel(x.corpo, p, {
      h: h, estado: estadoUI, pintar: pintar,
      aceita: function (t) { return !P.temDadoPessoal(t); },
      // síntese: os resumos vão como documento anexado (dado, não instrução; nunca à IA de reserva externa)
      resumir: function (pergunta, documento) {
        if (ocupado) return Promise.reject(new Error('ocupado'));
        return P.perguntar(pergunta, { documento: documento, historico: [] });
      },
      copiar: function (t) { return navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject(new Error('sem área de transferência')); },
      baixar: function (nome, t) { var u = URL.createObjectURL(new Blob([t], { type: 'application/x-research-info-systems' })); var a = h('a', { href: u, download: nome }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000); },
      // a conversa salva (.md) guarda a lista que está na tela, sem repetir a cada filtro
      aoMostrar: function (t) { if (!registro) { registro = { papel: 'Paulus', texto: t }; transcricao.push(registro); rolar(true); } else registro.texto = t; }
    });
    return true;
  }
  var hist = [], hiHist = -1, fila = null;   // histórico e fila ficam só na memória da aba (nada vai para o disco)
  function enfileirar() {
    var t = q.value.trim(); if (!t) return;
    fila = t; q.value = ''; autoAltura(); aviso('Na fila: envio assim que o Paulus terminar. Esc cancela a resposta atual.');
  }
  // Abre em outra aba e diz se abriu. Sem 'noopener' no window.open: com ele o navegador devolve sempre null e o app avisava "bloqueado" mesmo abrindo.
  // O vínculo com o Paulus é cortado logo em seguida (opener = null).
  function abrirAba(u) { var w = null; try { w = window.open(u, '_blank'); if (w) w.opener = null; } catch (e) { /* bloqueado */ } return !!w; }
  // "Sobre mim" (shared/sobre-mim.mjs): o Paulus como a versão em IA do Paulo. Responde no aparelho, sem IA.
  function sobreMimEnviar(texto) {
    var t = null; try { t = P.sobreMim(texto); } catch (e) { t = null; }
    if (t === null) return false;
    vozPendente = false;
    var x = msgPaulus(); x.m.setAttribute('data-k', 'acao'); pintar(x.corpo, t);
    return true;
  }
  // "faça uma lista de presença": PDF da unidade escolhida (unidades.js), montado no aparelho (lista-presenca.js)
  var ultimaLista = null;
  function listaPresencaEnviar(texto) {
    var LP = window.PaulusListaPresenca, p = LP && LP.pedido(texto, ultimaLista);
    if (!p) return false;
    var UN = window.PaulusUnidades; if (!p.unidade) p.unidade = UN.atual();
    ultimaLista = p; ultimoDocumento = null; vozPendente = false; modoNota = false;
    var x = msgPaulus(); x.m.setAttribute('data-k', 'acao'); var kk = x.m.querySelector('.mh .k'); if (kk) kk.textContent = 'LISTA DE PRESENÇA';
    var t = 'Lista de presença do ' + UN.dados(p.unidade).nome + ' com ' + p.linhas + ' linhas, em PDF.\nAtividade: ' + (p.atividade || 'em branco') + '\nData: ' + (p.data || 'em branco') + '\nPara mudar, digite "atividade: …" ou "data: …".';
    pintar(x.corpo, t); transcricao.push({ papel: 'Paulus', texto: t }); estadoUI('idle');
    function baixar() { LP.baixar(p).catch(function () { aviso('Não consegui gerar o PDF.'); }); }
    x.corpo.appendChild(h('div', { class: 'ac' }, [btn('⤓ PDF', baixar, 'Baixar a lista de presença')]));
    baixar(); rolar(true); return true;
  }
  // Declaração, encaminhamento e ofício (documentos-cas.js). Têm nome e dados de usuário: ficam no aparelho.
  var ultimoDocumento = null;
  function respostaLocal(rotulo, t, botoes) {
    vozPendente = false; modoNota = false;
    var eu = transcricao[transcricao.length - 1]; if (eu) eu.local = true;   // nem o pedido nem a resposta vão à IA
    var x = msgPaulus(); x.m.setAttribute('data-k', 'acao'); var kk = x.m.querySelector('.mh .k'); if (kk) kk.textContent = rotulo;
    pintar(x.corpo, t); transcricao.push({ papel: 'Paulus', texto: t, local: true }); estadoUI('idle');
    if (botoes) x.corpo.appendChild(h('div', { class: 'ac' }, botoes));
    rolar(true);
  }
  function documentoCasEnviar(texto) {
    var DC = window.PaulusDocumentosCas, p = DC && DC.pedido(texto, ultimoDocumento);
    if (!p) return false;
    if (!p.unidade) p.unidade = window.PaulusUnidades.atual();
    emitirDocumento(p);
    return true;
  }
  function emitirDocumento(p) {
    var DC = window.PaulusDocumentosCas, UN = window.PaulusUnidades;
    try { window.PaulusEmitidos.registrar(p); } catch (e) { respostaLocal(DC.titulo(p), e.message + ' Não gerei o documento para não repetir número.'); return; }
    ultimoDocumento = p; ultimaLista = null;
    function baixar() { DC.baixar(p).catch(function () { aviso('Não consegui gerar o PDF.'); }); }
    var outra = UN.outra(p.unidade);
    var botoes = [btn('⤓ PDF', baixar, 'Baixar o documento'),
      btn('Trocar para ' + UN.dados(outra).nome, function () {
        if (ultimoDocumento !== p) { aviso('Esse botão vale só para o último documento.'); return; }
        var q2 = {}; for (var k in p) q2[k] = p[k];
        try { window.PaulusEmitidos.liberar(q2); } catch (e) { aviso(e.message); return; }
        q2.unidade = outra; UN.escolher(outra); emitirDocumento(q2);
      }, 'Refaz o documento com o cabeçalho da outra unidade e passa a usá-la')];
    if (p.tipo === 'encaminhamento' && window.PaulusModelosVerbus) {
      var dados = {};
      ['nome', 'nascimento', 'cpf', 'nis', 'telefone', 'endereco'].forEach(function (c) { if (p[c]) dados[c] = p[c]; });
      if (p.motivo) dados.assunto = p.motivo;
      botoes.push(botaoVerbus('Modelo do CRAS no Verbus', 'encaminhamento', dados));
    }
    respostaLocal(DC.titulo(p), DC.resumo(p), botoes);
    baixar();
  }
  // "usar o CRAS Cristiana", "documentos emitidos", "próximo ofício: 47", "anular ofício 3"
  function unidadeEnviar(texto) {
    var UN = window.PaulusUnidades, EM = window.PaulusEmitidos; if (!UN || !EM) return false;
    var u = UN.comando(texto);
    if (u) {
      if (u.acao === 'escolher') { UN.escolher(u.id); ultimoDocumento = null; ultimaLista = null; }
      respostaLocal('UNIDADE', (u.acao === 'escolher' ? 'Pronto. Os documentos agora saem com o ' : 'Os documentos saem com o ') + UN.dados().nome + '.\nPara mudar, digite "alternar unidade".');
      return true;
    }
    var c = EM.comando(texto); if (!c) return false;
    var t, botoes = null;
    try { t = EM.executar(c, UN.atual()); } catch (e) { t = e.message; }
    if (c.acao === 'ver') botoes = [btn('⤓ Planilha (.csv)', function () {
      try {
        var url = URL.createObjectURL(new Blob([EM.csv()], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a');
        a.href = url; a.download = 'documentos-emitidos.csv'; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
      } catch (e) { aviso(e.message); }
    }, 'Baixar o registro completo')];
    respostaLocal('DOCUMENTOS EMITIDOS', t, botoes);
    return true;
  }
  // Modelos prontos do Verbus (modelos-verbus.js): abre o modelo original no Verbus, já identificado. Fica no aparelho.
  function botaoVerbus(rotulo, tipo, campos) {
    return btn(rotulo, function () {
      var levou = window.PaulusModelosVerbus.abrir(tipo, campos);
      if (!levou && Object.keys(campos).length) aviso('O Verbus abriu o modelo em branco: os dados só passam quando os dois estão em paulusxavier.github.io.');
    }, 'Abre o modelo no Verbus, em outra aba');
  }
  function modelosVerbusEnviar(texto) {
    var MV = window.PaulusModelosVerbus, p = MV && MV.pedido(texto);
    if (!p) return false;
    vozPendente = false; modoNota = false; ultimoDocumento = null; ultimaLista = null;
    var eu = transcricao[transcricao.length - 1]; if (eu) eu.local = true;
    var x = msgPaulus(); x.m.setAttribute('data-k', 'acao'); var kk = x.m.querySelector('.mh .k'); if (kk) kk.textContent = 'MODELOS DO VERBUS';
    var t, botoes;
    if (p.lista) {
      t = 'Modelos prontos do CRAS Cristiana no Verbus. Toque para abrir, ou peça já com os dados: "estudo de caso de Maria da Silva, cpf: …".';
      botoes = MV.lista.map(function (m) { return botaoVerbus(m.nome, m.id, {}); });
    } else {
      var s = MV.separar(p.tipo, p.campos);
      t = p.nome + ' no Verbus.' + (s.vai.length ? '\nVai preenchido: ' + s.vai.map(function (c) { return c + ': ' + p.campos[c]; }).join('; ') + '.' : '') +
        (s.fora.length ? '\nEste modelo não tem campo para: ' + s.fora.join(', ') + '.' : '') + '\nToque no botão para abrir e conferir.';
      botoes = [botaoVerbus('Abrir no Verbus', p.tipo, p.campos)];
    }
    pintar(x.corpo, t); transcricao.push({ papel: 'Paulus', texto: t, local: true }); estadoUI('idle');
    x.corpo.appendChild(h('div', { class: 'ac' }, botoes)); rolar(true);
    return true;
  }
  function enviar(texto) {
    texto = String(texto == null ? q.value : texto).trim();
    if (ocupado || (!texto && !anexos.length)) return;
    texto = sanitizarPedidoComSenha(texto, anexos.length > 0);
    if (texto && hist[hist.length - 1] !== texto) { hist.push(texto); if (hist.length > 50) hist.shift(); } hiHist = -1;
    var DI = window.PaulusDocs, soFoto = !!(DI && DI.ehImagem && anexos.length && anexos.every(DI.ehImagem));
    if (!texto) texto = soFoto ? 'Descreva esta imagem e diga o que nela é útil para o meu trabalho.' : 'o que posso fazer com este arquivo?';
    var arqs = anexos.slice();
    var IS = window.PaulusIsso, isso = IS ? IS.pedido(texto) : '';
    if (arqs.length) ultimosArqs = arqs; else if (isso && ultimosArqs) arqs = ultimosArqs;
    var nomes = arqs.map(function (a) { return a.name; });
    anexos = []; renderAnexos(); q.value = ''; autoAltura(); sl.hidden = true; if (pv) pv.textContent = '';
    if (vozPendente) legenda(texto, false); else legenda('');
    msgUsuario(texto, nomes);
    // "resume isso" sem nada aberto nem resposta anterior: pergunta o que é, em vez de adivinhar
    if (isso === 'resumo' && !arqs.length && !docAtivo && !transcricao.some(function (m) { return m.papel === 'Paulus'; })) { vozPendente = false; var xi = msgPaulus(); xi.corpo.textContent = 'Não há PDF nem tabela aberta. Anexe o arquivo e peça de novo.'; return; }
    if (!arqs.length && statusEnviar(texto)) return;
    if (!arqs.length && simularEnviar(texto)) return;
    if (!arqs.length && unidadeEnviar(texto)) return;
    if (!arqs.length && modelosVerbusEnviar(texto)) return;
    if (!arqs.length && documentoCasEnviar(texto)) return;
    if (!arqs.length && listaPresencaEnviar(texto)) return;
    if (!arqs.length && sobreMimEnviar(texto)) return;
    if (!arqs.length && webEnviar(texto)) return;
    if (!arqs.length && mapaOrdemEnviar(texto)) return;
    if (!arqs.length && pedidoDeMapa(texto)) { vozPendente = false; mostrarMapaBV(); return; }
    if (!arqs.length && /^(?:\/agenda|agenda|abrir agenda|mostrar agenda)$/i.test(texto)) { window.PaulusAgenda.abrir(true); return; }
    // "baixar em pdf" / "gerar planilha sem cpf" logo depois de uma busca no cadastro: baixa aquele resultado, neste aparelho
    var FTb = window.PaulusFerramentas;
    if (!arqs.length && ultimaBusca && FTb && FTb.buscaBaixarTexto) { var ub = ultimaBusca, tratou = false; try { tratou = FTb.buscaBaixarTexto(ub, texto); } catch (e) { tratou = false; } if (tratou) { vozPendente = false; aviso('Preparando o arquivo neste aparelho…'); return; } }
    ultimaBusca = null;   // qualquer outra mensagem encerra o "baixar o último resultado"
    // Gráficos no chat: "baixar em png", "adicionar ao relatório", "gerar relatório em pdf", "salvar receita X", "usar receita X" (shared/grafico-chat.mjs + console/ferramentas.js), no aparelho
    if (!arqs.length && FTb && FTb.graficoComando) { var pg = null; try { pg = FTb.graficoComando(ultimoGrafico, texto); } catch (e) { pg = null; } if (pg) { vozPendente = false; graficoLocal(pg); return; } }
    // Central de PDF e Gráficos: o mesmo que tocar nos botões do cabeçalho (com o arquivo anexado, já abre com ele)
    var FT = window.PaulusFerramentas, CPL = P.pdf && P.pdf.centralLocal;
    if (FT && CPL && CPL.ehComando && CPL.ehComando(texto)) { vozPendente = false; FT.abrirPdf(arqs); aviso('Central de PDF aberta.'); return; }
    if (FT && FT.ehPedidoGraficos && FT.ehPedidoGraficos(texto)) { vozPendente = false; FT.abrirGraficos(arqs); aviso('Gráficos abertos.'); return; }
    var qBusca = FT && FT.ehPedidoBusca ? FT.ehPedidoBusca(texto) : null;
    // Com planilha em uso (anexada ao chat ou lida na aba Buscar pessoa ou curso), "buscar no cadastro maria" é respondido AQUI, no chat, no aparelho (shared/busca-chat.mjs); só o pedido sem assunto abre a aba.
    var planilhaNoChat = (docAtivo && (docAtivo.folhas || docAtivo.arquivos)) || (FT && FT.buscaTemPlanilhas && FT.buscaTemPlanilhas()) || arqs.some(function (a) { return /\.(xlsx|xls|ods)$/i.test((a && a.name) || ''); });
    if (qBusca !== null && !(qBusca && planilhaNoChat)) { vozPendente = false; FT.abrirBusca(qBusca, arqs); aviso('Busca aberta (nas planilhas deste aparelho).'); return; }
    if (!arqs.length && agendaEnviar(texto)) return;
    if (!arqs.length && dadosEnviar(texto)) return;
    if (!arqs.length && notasEnviar(texto)) return;
    if (!arqs.length && L) { var lc = L.interpretar(texto); if (lc) { var lx=msgPaulus(); lx.m.setAttribute('data-k','notas'); L.executar(lc).then(function(t){ lx.corpo.textContent=t; transcricao.push({papel:'Paulus',texto:t}); },function(e){lx.corpo.textContent=e.message||'Falha nos lembretes.';}); return; } }
    if (!arqs.length && (abasEnviar(texto) || despesasEnviar(texto))) return;
    if (!arqs.length && localEnviar(texto)) return;
    if (!arqs.length && pesquisaEnviar(texto)) return;
    if (!arqs.length && artigosEnviar(texto)) return;
    if (!arqs.length && faltouEnviar(texto)) return;
    if (!arqs.length && cota.ehPergunta(texto)) { vozPendente = false; cota.responder(); return; }
    var x = msgPaulus(); pensando(x); x.t0 = performance.now(); if (nucleo) nucleo.impulso(); bip(520, 880, 0.12, 0.045);
    try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) { /* sem vibração */ }
    ultimoPedido = texto;
    var id = ++envioAtual; atual = x; mudarBotao(true);
    var vivo = function () { return id === envioAtual; };   // falso depois de Parar ou de um envio mais novo
    var D = window.PaulusDocs, fotos = (D && D.ehImagem) ? arqs.filter(D.ehImagem) : [];
    var pedidoPdf = P.pdf && P.pdf.ler && P.pdf.ler(texto, { temArquivo: arqs.length > 0 });
    // Pedido de leitura/OCR não é edição: PDF com texto é lido localmente; se for escaneado, páginas passam pelo fluxo de visão com consentimento.
    var soLeitura = !!pedidoPdf && !(pedidoPdf.operacoes || []).length && !pedidoPdf.saida && (pedidoPdf.naoSuporta || []).every(function (c) { return c === 'ocr'; });
    var querPdf = (!!pedidoPdf && !soLeitura) || !!(P.pdf && P.pdf.pedeRemoverSenha && arqs.length && P.pdf.pedeRemoverSenha(texto, { temArquivo: true }));
    var docArqs = fotos.length ? arqs.filter(function (a) { return fotos.indexOf(a) < 0; }) : arqs;
    if (!querPdf && fotos.length > 1) aviso('Leio uma foto por pergunta: usei só a primeira (' + fotos[0].name + ').');
    var leitura = (!querPdf && docArqs.length && D) ? D.ler(docArqs) : Promise.resolve(null);
    var leituraFoto = (!querPdf && fotos.length && D && D.imagem) ? D.imagem(fotos[0]) : Promise.resolve(null);
    Promise.all([leitura, leituraFoto]).then(function (par) {
      var d = par[0], foto = par[1];
      if (d && d.erro) return { tipo: 'erro', texto: d.erro, fontes: [], avisos: [] };
      if (foto && foto.erro) return { tipo: 'erro', texto: foto.erro, fontes: [], avisos: [] };
      if (d && d.pdfEscaneado && d.imagens) {
        if (arqs.length > 1) return { tipo: 'erro', texto: 'Para ler um PDF escaneado, envie apenas esse PDF por vez, sem fotos ou outros documentos.', fontes: [], avisos: [] };
        var avisoPrivacidade = 'Este PDF contém páginas sem texto selecionável. Vou enviar ' + d.imagens.length + ' página(s) como imagem para a IA de visão.' + (d.paginasTotal > d.imagens.length ? ' Há ' + d.paginasTotal + ' página(s) escaneada(s); as demais não serão lidas nesta pergunta.' : '') + ' A visão verá o conteúdo integral antes do filtro de dados pessoais. Não prossiga se houver nome, rosto, documento, telefone ou endereço de pessoa atendida. Continuar?';
        if (typeof window.confirm !== 'function' || !window.confirm(avisoPrivacidade)) return { tipo: 'erro', texto: 'Leitura cancelada. Anexe uma versão sem dados pessoais ou um PDF com texto selecionável.', fontes: [], avisos: [] };
        docAtivo = null; renderAnexos();
      }
      if (d && d.texto && d.texto.length > 2000000 && reagirMascote) { var nl = 0, pos = -1; while ((pos = d.texto.indexOf('\n', pos + 1)) >= 0) nl++; try { reagirMascote({ tipo: 'tabela-grande', linhas: nl }); } catch (e) { /* o mascote nunca atrapalha */ } }
      if (d && d.texto) { docAtivo = d; ultimosArqs = null; renderAnexos(); if (d.cortado) aviso(d.nome + ': tabela muito grande, li as primeiras ' + Number(d.cortado).toLocaleString('pt-BR') + ' linhas (limite do aparelho). As contas valem só para essas linhas; divida o arquivo para analisar o resto.'); }
      return P.perguntar(texto, {
      sobreMim: true,
      ultimoGraficoPedido: ultimoGrafico && ultimoGrafico.pedidoGrafico ? ultimoGrafico.pedidoGrafico : '',
      ultimaTabelaCriada: ultimaTabelaCriada || undefined,
      arquivos: querPdf ? arqs : docArqs, documento: querPdf ? null : docAtivo, cadastroIndice: (!querPdf && !docAtivo && FT && FT.buscaIndice) ? FT.buscaIndice() : null, imagem: foto && foto.dados ? foto : undefined,
      imagens: d && d.pdfEscaneado ? d.imagens : undefined, pdfEscaneado: !!(d && d.pdfEscaneado), paginasTotal: d && d.paginasTotal,
      onToken: function (_p, tudo) { if (!vivo()) return; fimPensando(x); legenda(''); x.streamed = true; x.corpo.classList.add('dig'); pintar(x.corpo, tudo, true); rolar(); if (!perto()) { dn.hidden = false; dn.textContent = '↓ Resposta chegando'; } }
      }); }).then(function (r) {
      if (!vivo()) return;
      if (isso === 'resumo' && r && r.tipo === 'sem_resposta' && docAtivo) r = { tipo: 'consulta', texto: IS.resumir(docAtivo), fontes: [], avisos: ['A IA não respondeu: este resumo foi feito neste aparelho.'] };
      if (r && (r.requerSenha || r.requerSenhaAbrir)) r.__pdfOrigem = arqs.slice();
      // Foto lida: o texto que o Paulus tirou dela fica "em uso" e as próximas perguntas seguem como documento anexado (a foto não sobe de novo).
      if (r && r.imagemLida && r.imagemLida.texto) { docAtivo = { nome: r.imagemLida.nome, texto: r.imagemLida.texto }; ultimosArqs = null; renderAnexos(); }
      var ms = performance.now() - x.t0, tipar = !x.streamed && !reduzido && TIPA[r.tipo] && String(r.texto || '').length > 60;
      if (tipar) { fimPensando(x); legenda(''); x.streamed = true; }
      return (tipar ? digitar(x, String(r.texto), vivo) : Promise.resolve()).then(function () {
        if (!vivo()) return;
        x.corpo.classList.remove('dig'); x.corpo.textContent = ''; desenhar(x, r);
        transcricao.push({ papel: 'Paulus', texto: r.texto || '' });
        registrar(r, ms);
        var ot = x.m.querySelector('.mh .o'); if (ot) ot.textContent = hora2() + ' · ' + tempoTxt(ms);
        if (r.tipo === 'erro') bip(320, 140, 0.26, 0.05); else { bip(880, 1320, 0.14, 0.04); setTimeout(function () { bip(1320, 1760, 0.1, 0.025); }, 110); }
        if (vozLigada) falar(r.texto || '', 'resumo');
        rolar(true);
        if (r.tipo === 'erro') { estadoUI('erro'); setTimeout(function () { if (estadoAtual === 'erro') estadoUI('idle'); }, 1400); }
      });
    }).catch(function () {
      if (vivo()) { fimPensando(x); x.corpo.classList.remove('dig'); x.m.setAttribute('data-k', 'erro'); var k2 = x.m.querySelector('.mh .k'); if (k2) k2.textContent = KIND.erro; x.corpo.textContent = 'Algo deu errado. Tente de novo.'; if (ultimoPedido) { var pe = ultimoPedido; x.m.appendChild(h('div', { class: 'ac' }, [btn('Tentar de novo', function () { enviar(pe); })])); } estadoUI('erro'); setTimeout(function () { if (estadoAtual === 'erro') estadoUI('idle'); }, 1400); }
    }).then(function () { if (vivo()) { atual = null; if (estadoAtual !== 'erro') mudarBotao(false); else { go.textContent = 'Enviar'; go.classList.remove('stop'); ocupado = false; } if (!vozLigada && document.activeElement === document.body) q.focus(); despacharFila(); } });
  }
  function despacharFila() { if (fila && !ocupado) { var t = fila; fila = null; setTimeout(function () { enviar(t); }, 250); } }
  function parar() {
    envioAtual++;                                   // a chamada em andamento passa a ser ignorada
    if (atual) {
      var xa = atual; fimPensando(xa); atual = null;
      if (xa.streamed && xa.corpo.textContent.trim()) {
        // mantém o que já chegou, marcado como interrompido, com saída para continuar ou refazer
        xa.corpo.classList.remove('dig'); xa.m.setAttribute('data-k', 'ia');
        var ki = xa.m.querySelector('.mh .k'); if (ki) ki.textContent = 'INTERROMPIDA';
        var pp = ultimoPedido;
        xa.m.appendChild(h('div', { class: 'ac' }, [btn('Continuar', function () { enviar('continue de onde parou'); }), pp ? btn('Refazer', function () { enviar(pp); }) : null].filter(Boolean)));
      } else {
        xa.m.remove(); if (ultimoPedido && !q.value) { q.value = ultimoPedido; autoAltura(); }   // devolve a pergunta para editar
      }
    }
    legenda(''); mudarBotao(false); aviso('Interrompido.'); despacharFila();
  }

  // ------------------------------------------------------------ anexos
  function renderAnexos() {
    fl.textContent = '';
    anexos.forEach(function (a, i) {
      var foto = window.PaulusDocs && window.PaulusDocs.ehImagem && window.PaulusDocs.ehImagem(a);
      fl.appendChild(h('div', foto ? { class: 'fc', title: 'A foto é reduzida neste aparelho e enviada à IA para ser lida; não é gravada.' } : { class: 'fc', title: /\.pdf$/i.test(a.name) ? 'Pedidos de proteção por senha nunca enviam páginas. Somente pedidos de leitura de PDF escaneado podem enviar páginas à IA após confirmação.' : '' }, [h('span', { text: foto ? '🖼 ' + a.name + ' · vai para a IA' : a.name }), h('button', { type: 'button', text: '✕', 'aria-label': 'Remover ' + a.name, on: { click: function () { anexos.splice(i, 1); renderAnexos(); } } })]));
    });
    if (docAtivo) fl.appendChild(h('div', { class: 'fc doc' }, [h('span', { text: 'Em uso: ' + docAtivo.nome }), h('button', { type: 'button', text: '✕', 'aria-label': 'Parar de usar o documento ' + docAtivo.nome, on: { click: function () { docAtivo = null; ultimosArqs = null; renderAnexos(); } } })]));
    ajustarBarra();
  }
  function adicionar(lista) {
    Array.prototype.forEach.call(lista || [], function (f) {
      var D = window.PaulusDocs, foto = !!(D && D.ehImagem && D.ehImagem(f)), documento = !!(D && D.legivel && D.legivel(f)), qualquer = !!(D && D.aceita && D.aceita(f));
      if (foto || documento || qualquer) {
        if (f.size > 30 * 1024 * 1024) { aviso(f.name + ': maior que 30 MB.'); return; }
        if (anexos.length < 10) anexos.push(f);
        if (foto) aviso('A imagem é reduzida neste aparelho e enviada à IA para leitura. Não anexe imagem com rosto, nome ou documento de pessoa atendida.');
        else if (/\.pdf$/i.test(f.name)) aviso('PDF fica no aparelho durante proteção por senha. Só pedidos de leitura de PDF escaneado podem enviar páginas à IA, após confirmação.');
        else if (!documento) aviso(f.name + ': anexado. Se não for um formato que o Paulus lê, só nome, tipo e tamanho vão para a conversa; o conteúdo fica neste aparelho.');
      }
    });
    renderAnexos();
  }

  // Ponte para ferramentas.js (botões "Central de PDF" e "Gráficos" do cabeçalho): leem os anexos, mandam pedidos e mostram resultados na conversa.
  window.PaulusConsole = {
    anexos: function () { return anexos.slice(); },
    adicionar: adicionar,
    tirarAnexos: function (quais) { anexos = anexos.filter(function (f) { return !quais(f); }); renderAnexos(); },
    enviar: enviar,
    aviso: aviso,
    ocupado: function () { return !!ocupado; },
    docAtivo: function () { return docAtivo; },
    // mostra na conversa o resultado de uma ferramenta que rodou no aparelho (mesmo desenho das respostas de PDF)
    resultado: function (pedido, r, origem, nomes) {
      msgUsuario(pedido, nomes || []);
      var x = msgPaulus();
      if (r && (r.requerSenha || r.requerSenhaAbrir) && origem) r.__pdfOrigem = origem;
      desenhar(x, r);
      transcricao.push({ papel: 'Paulus', texto: (r && r.texto) || '' });
      rolar(true);
    }
  };

  // ------------------------------------------------------------ voz
  var Rec = window.SpeechRecognition || window.webkitSpeechRecognition, rec = null, gravando = false;
  var mic = $('mic');
  if (!Rec) { mic.hidden = true; }
  var modoVoz = false, jv = $('jv');
  function ouvir() {
    if (!Rec || gravando || ocupado) return;
    rec = new Rec(); rec.lang = 'pt-BR'; rec.interimResults = true; rec.continuous = false;
    var base = q.value ? q.value + ' ' : '', negado = false;
    rec.onresult = function (e) { var tx = ''; for (var i = 0; i < e.results.length; i++) tx += e.results[i][0].transcript; q.value = base + tx; autoAltura(); legenda(q.value, true); if (nucleo) nucleo.impulso(); };
    rec.onend = function () {
      gravando = false; mic.classList.remove('on'); if (!ocupado) estadoUI('idle'); if (!modoVoz) legenda('');
      if (!modoVoz || negado) { if (negado && modoVoz) alternarModoVoz(false); return; }
      if (q.value.trim()) { vozPendente = true; enviar(); } else { legenda(''); setTimeout(function () { if (modoVoz && !ocupado && !gravando) ouvir(); }, 700); }   // não ouviu nada: escuta de novo
    };
    rec.onerror = function (e) {
      if (e && (e.error === 'not-allowed' || e.error === 'service-not-allowed')) { negado = true; aviso('Não consegui ouvir. Confira a permissão do microfone.'); }
      else if (!modoVoz) aviso('Não consegui ouvir. Confira a permissão do microfone.');
    };
    try { rec.start(); gravando = true; mic.classList.add('on'); estadoUI('listen'); } catch (e) { gravando = false; if (!modoVoz) aviso('Não consegui ligar o microfone agora. Tente de novo.'); }
  }
  mic.addEventListener('click', function () { if (!Rec) return; if (gravando && rec) { rec.stop(); return; } ouvir(); });
  // Modo voz: ouve, envia, fala a resposta e volta a ouvir, sem tocar na tela (conversa estilo Jarvis).
  function alternarModoVoz(ligar) {
    modoVoz = typeof ligar === 'boolean' ? ligar : !modoVoz;
    if (jv) { jv.classList.toggle('on', modoVoz); jv.setAttribute('aria-pressed', String(modoVoz)); }
    document.body.classList.toggle('modo-voz', modoVoz);
    if (modoVoz) {
      if (!vozLigada) vz.click();
      aviso('Modo voz ligado: fale, eu respondo.'); ouvir();
    } else {
      if (gravando && rec) { try { rec.stop(); } catch (e) { /* segue */ } }
      pararFala();
      if (vozLigada) vz.click();
      aviso('Modo voz desligado.');
    }
  }
  if (jv) { if (!Rec || !window.speechSynthesis) jv.hidden = true; else jv.addEventListener('click', function () { alternarModoVoz(); }); }
  // Fala: tenta a voz própria do Paulus (rota /voz do Worker, voz clonada); sem ela, usa a voz do navegador.
  var audioAtual = null, urlAudio = '', pulso = 0, abortaVoz = null, falaId = 0;
  function pararFala() {
    falaId++;
    if (abortaVoz) { try { abortaVoz.abort(); } catch (e) { /* segue */ } abortaVoz = null; }
    if (pulso) { clearInterval(pulso); pulso = 0; }
    if (audioAtual) { try { audioAtual.pause(); } catch (e) { /* segue */ } audioAtual = null; }
    if (urlAudio) { URL.revokeObjectURL(urlAudio); urlAudio = ''; }
    if (window.speechSynthesis) speechSynthesis.cancel();
  }
  function fimDaFala() {
    if (estadoAtual === 'speak') estadoUI(ocupado ? 'busy' : 'idle');
    if (modoVoz && !ocupado) setTimeout(function () { if (modoVoz && !ocupado && !gravando) ouvir(); }, 450);
  }
  // Fala em trechos curtos (a voz começa logo e o navegador não corta falas longas). Cada trecho só continua se a fala ainda for a mesma (id).
  function falarNoNavegador(trechos, id, desde) {
    var resto = trechos.slice(desde || 0);
    if (!window.speechSynthesis || !resto.length) { fimDaFala(); return; }
    // Um trecho por vez: cada um leva seu tom, seu ritmo e a pausa depois dele (pergunta sobe o tom, aviso vai mais devagar).
    (function proximo(k) {
      if (id !== falaId) return;
      if (k >= resto.length) { fimDaFala(); return; }
      var tr = resto[k], u = new SpeechSynthesisUtterance(tr.t); u.lang = 'pt-BR'; ajustarFala(u, tr);
      u.onboundary = function () { if (id === falaId && nucleo) nucleo.impulso(); };
      if (k === 0) u.onstart = function () { if (id === falaId && !ocupado && !gravando) estadoUI('speak'); };
      u.onend = function () { if (id !== falaId) return; if (tr.pausa && k + 1 < resto.length) setTimeout(function () { proximo(k + 1); }, tr.pausa); else proximo(k + 1); };
      u.onerror = function () { if (id === falaId) { pararFala(); fimDaFala(); } };
      speechSynthesis.speak(u);
    })(0);
  }
  // Voz própria (servidor): pede o trecho seguinte enquanto o atual toca, para não haver pausa entre eles.
  function falarDoServidor(trechos, id, i, pronto) {
    var sinal = abortaVoz ? abortaVoz.signal : undefined;
    var recuar = function () {                         // servidor ou áudio falhou: o resto sai com a voz do navegador
      if (pulso) { clearInterval(pulso); pulso = 0; }
      if (audioAtual) { try { audioAtual.pause(); } catch (e) { /* segue */ } audioAtual = null; }
      falarNoNavegador(trechos, id, i);
    };
    (pronto || P.voz(trechos[i].t, sinal)).then(function (blob) {
      if (id !== falaId) return;                       // outra fala começou (ou foi cancelada) enquanto o áudio vinha
      if (!blob) { recuar(); return; }
      var seguinte = i + 1 < trechos.length ? P.voz(trechos[i + 1].t, sinal) : null;
      if (urlAudio) URL.revokeObjectURL(urlAudio);
      urlAudio = URL.createObjectURL(blob);
      var a = new Audio(urlAudio); audioAtual = a;
      a.onplay = function () { if (id !== falaId) return; if (!ocupado && !gravando) estadoUI('speak'); if (!pulso) pulso = setInterval(function () { if (nucleo) nucleo.impulso(); }, 220); };
      a.onended = function () {
        if (id !== falaId) return;
        if (seguinte) setTimeout(function () { if (id === falaId) falarDoServidor(trechos, id, i + 1, seguinte); }, Math.min(trechos[i].pausa || 0, 250)); else { pararFala(); fimDaFala(); }
      };
      a.onerror = function () { if (id === falaId) recuar(); };
      a.play().catch(function () { if (id === falaId) recuar(); });
    });
  }
  // modo 'resumo' (leitura automática): respostas longas viram as primeiras frases + "O restante está na tela."; 'tudo' (botão Ouvir) lê inteira.
  function falar(t, modo) {
    pararFala();
    var id = falaId, F = P.fala, bruto = String(t == null ? '' : t), trechos;
    if (F && F.trechos) trechos = F.trechos(modo === 'resumo' ? F.resumir(bruto, { dicionario: vozDic }) : F.texto(bruto, { dicionario: vozDic }));
    else if (F) trechos = F.dividir(modo === 'resumo' ? F.resumir(bruto) : F.texto(bruto)).map(function (x) { return { t: x, tom: 1, taxa: 1, pausa: 0 }; });
    else { var limpo = bruto.replace(/[*_`#>|]/g, '').slice(0, 1500).trim(); trechos = limpo ? [{ t: limpo, tom: 1, taxa: 1, pausa: 0 }] : []; }
    if (!trechos.length) { fimDaFala(); return; }
    var sintetizador = 'server';
    try { sintetizador = JSON.parse(localStorage.getItem('paulus.voz.sintese') || '"server"'); } catch (e) { sintetizador = 'server'; }
    if (sintetizador !== 'server' || !ENDPOINT || typeof P.voz !== 'function') { falarNoNavegador(trechos, id); return; }
    abortaVoz = typeof AbortController === 'function' ? new AbortController() : null;
    falarDoServidor(trechos, id, 0);
  }
  // ---- Voz do navegador: escolhe sozinha a melhor voz masculina em português do Brasil e deixa trocar, com velocidade e tom.
  // O navegador não informa o gênero da voz; ele é deduzido pelo NOME (lista abaixo). Por isso há o seletor.
  var VOZ_M = /\b(antonio|ant[oô]nio|daniel|felipe|donato|jorge|ricardo|marcos|paulo|thiago|julio|j[uú]lio|eduardo|luiz|lucas|pedro|male|masculin\w*)\b/i;
  var VOZ_F = /\b(francisca|thalita|luciana|fernanda|maria|heloisa|helo[ií]sa|vit[oó]ria|camila|raquel|yara|leticia|let[ií]cia|brenda|giovanna|female|feminin\w*)\b/i;
  var vozPref = { nome: lerLS('paulus.voz.nome') || '', taxa: Number(lerLS('paulus.voz.taxa')) || 0.95, tom: Number(lerLS('paulus.voz.tom')) || 0.9 };
  function vozesPt() {
    if (!window.speechSynthesis) return [];
    var todas = speechSynthesis.getVoices() || [];
    var br = todas.filter(function (v) { return /^pt[-_]BR$/i.test(v.lang); });
    return br.length ? br : todas.filter(function (v) { return /^pt/i.test(v.lang); });
  }
  function notaDaVoz(v) {
    var n = (v.name || '') + ' ' + (v.voiceURI || ''), nota = 0;
    if (VOZ_M.test(n)) nota += 100;
    if (VOZ_F.test(n)) nota -= 100;
    if (/natural|neural|online/i.test(n)) nota += 30;
    if (/google/i.test(n)) nota += 5;
    if (/^pt[-_]BR$/i.test(v.lang)) nota += 3;
    return nota;
  }
  function melhorVoz() {
    var l = vozesPt().slice().sort(function (a, b) { return notaDaVoz(b) - notaDaVoz(a); });
    return l[0] || null;
  }
  function vozEscolhida() {
    var l = vozesPt();
    if (vozPref.nome) for (var i = 0; i < l.length; i++) if (l[i].name === vozPref.nome) return l[i];
    return melhorVoz();
  }
  function ajustarFala(u, aj) {
    var v = vozEscolhida();
    if (v) { u.voice = v; u.lang = v.lang; }
    u.rate = Math.max(0.5, Math.min(2, vozPref.taxa * (aj && aj.taxa || 1)));
    u.pitch = Math.max(0, Math.min(2, vozPref.tom * (aj && aj.tom || 1)));
  }
  // Pronúncias que o Paulus aprendeu (palavra -> como se fala), guardadas só neste aparelho.
  var vozDic = {};
  try { vozDic = P.fala && P.fala.dicionario ? P.fala.dicionario(JSON.parse(lerLS('paulus.voz.dic') || '{}')) : {}; } catch (e) { vozDic = {}; }
  function salvarDic() { try { localStorage.setItem('paulus.voz.dic', JSON.stringify(vozDic)); } catch (e) { /* vale só nesta sessão */ } }
  var vp = null;
  function montarPainelVoz() {
    vp = document.createElement('div'); vp.id = 'vp'; vp.hidden = true; vp.setAttribute('role', 'dialog'); vp.setAttribute('aria-label', 'Voz do Paulus');
    function el(tag, txt, pai) { var e = document.createElement(tag); if (txt) e.textContent = txt; if (pai) pai.appendChild(e); return e; }
    el('h2', 'Voz do Paulus', vp);
    el('label', 'Voz', vp).htmlFor = 'vsel';
    var sel = el('select', '', vp); sel.id = 'vsel';
    var l1 = el('label', '', vp), t1 = el('span', 'Velocidade', l1), v1 = el('span', '', l1); l1.className = 'vl';
    var rt = el('input', '', vp); rt.type = 'range'; rt.min = '0.7'; rt.max = '1.3'; rt.step = '0.05'; rt.setAttribute('aria-label', 'Velocidade da voz');
    var l2 = el('label', '', vp), t2 = el('span', 'Tom (mais grave ou mais agudo)', l2), v2 = el('span', '', l2); l2.className = 'vl';
    var tm = el('input', '', vp); tm.type = 'range'; tm.min = '0.6'; tm.max = '1.3'; tm.step = '0.05'; tm.setAttribute('aria-label', 'Tom da voz');
    var bs = el('div', '', vp); bs.className = 'vb';
    var bt = el('button', 'TESTAR', bs), br = el('button', 'PADRÃO', bs); bt.type = br.type = 'button';
    el('h3', 'Ensinar a pronúncia', vp);
    var li = el('div', '', vp); li.className = 'vb';
    var pw = el('input', '', li); pw.type = 'text'; pw.placeholder = 'Palavra (ex.: Pacaraima)'; pw.maxLength = 40; pw.setAttribute('aria-label', 'Palavra que a voz erra');
    var pf = el('input', '', li); pf.type = 'text'; pf.placeholder = 'Como se fala (ex.: pacaraíma)'; pf.maxLength = 60; pf.setAttribute('aria-label', 'Como se fala');
    var bs2 = el('div', '', vp); bs2.className = 'vb';
    var be = el('button', 'ENSINAR E OUVIR', bs2); be.type = 'button';
    var lista = el('p', '', vp); lista.className = 'vn';
    function mostrarDic() { var k = Object.keys(vozDic); lista.textContent = k.length ? 'Aprendidas: ' + k.map(function (x) { return x + ' → ' + vozDic[x]; }).join(' · ') + '. Para esquecer, ensine a mesma palavra com o campo de fala vazio.' : 'Nenhuma pronúncia aprendida ainda.'; }
    be.addEventListener('click', function () {
      if (!P.fala || !P.fala.aprender || !pw.value.trim()) return;
      vozDic = P.fala.aprender(vozDic, pw.value, pf.value); salvarDic(); mostrarDic();
      if (pf.value.trim()) falarNoNavegadorTeste('Agora eu falo assim: ' + pw.value.trim() + '.');
      pw.value = ''; pf.value = '';
    });
    mostrarDic();
    el('p', 'O gênero da voz é deduzido pelo nome. Se a automática não soar bem, escolha outra na lista. Vozes "Natural" (Edge/Windows) são as mais realistas.', vp).className = 'vn';
    document.body.appendChild(vp);
    function preencher() {
      var l = vozesPt(), auto = melhorVoz(); sel.textContent = '';
      var o0 = el('option', 'Automática' + (auto ? ' (' + auto.name + ')' : ''), sel); o0.value = '';
      l.slice().sort(function (a, b) { return notaDaVoz(b) - notaDaVoz(a); }).forEach(function (v) { var o = el('option', v.name + ' · ' + v.lang, sel); o.value = v.name; });
      sel.value = vozPref.nome; if (sel.value !== vozPref.nome) sel.value = '';
      if (!l.length) { sel.textContent = ''; el('option', 'Nenhuma voz em português neste aparelho', sel).value = ''; }
    }
    function mostrar() { rt.value = vozPref.taxa; tm.value = vozPref.tom; v1.textContent = Number(vozPref.taxa).toFixed(2) + '×'; v2.textContent = Number(vozPref.tom).toFixed(2); }
    function salvar() { gravarLS('paulus.voz.nome', vozPref.nome); gravarLS('paulus.voz.taxa', String(vozPref.taxa)); gravarLS('paulus.voz.tom', String(vozPref.tom)); }
    sel.addEventListener('change', function () { vozPref.nome = sel.value; salvar(); });
    rt.addEventListener('input', function () { vozPref.taxa = Number(rt.value); mostrar(); salvar(); });
    tm.addEventListener('input', function () { vozPref.tom = Number(tm.value); mostrar(); salvar(); });
    bt.addEventListener('click', function () { falarNoNavegadorTeste('Olá! Eu sou o Paulus. Assim vou falar com você nas respostas.'); });
    br.addEventListener('click', function () { vozPref = { nome: '', taxa: 0.95, tom: 0.9 }; salvar(); preencher(); mostrar(); });
    if (window.speechSynthesis) speechSynthesis.addEventListener('voiceschanged', preencher);
    vp.__preencher = function () { preencher(); mostrar(); };
    vp.__preencher();
  }
  function falarNoNavegadorTeste(txt) {
    if (!window.speechSynthesis) return;
    pararFala();
    var u = new SpeechSynthesisUtterance(P.fala ? P.fala.texto(txt, { dicionario: vozDic }) : txt); u.lang = 'pt-BR'; ajustarFala(u); speechSynthesis.speak(u);
  }
  function painelVoz(abrir) {
    if (!vp) montarPainelVoz();
    var mostrar = typeof abrir === 'boolean' ? abrir : vp.hidden;
    if (mostrar) vp.__preencher();
    vp.hidden = !mostrar; var b = $('vc'); if (b) { b.setAttribute('aria-expanded', String(mostrar)); b.classList.toggle('on', mostrar); }
  }
  var vcb = $('vc');
  if (vcb) { if (!window.speechSynthesis) vcb.hidden = true; else vcb.addEventListener('click', function (e) { e.stopPropagation(); painelVoz(); }); }
  document.addEventListener('click', function (e) { if (vp && !vp.hidden && !vp.contains(e.target) && e.target !== vcb && !(vcb && vcb.contains(e.target))) painelVoz(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && vp && !vp.hidden) { painelVoz(false); if (vcb) vcb.focus(); } });

  var vz = $('vz');
  if (!window.speechSynthesis) vz.hidden = true;
  vz.addEventListener('click', function () {
    vozLigada = !vozLigada; vz.setAttribute('aria-pressed', String(vozLigada)); vz.classList.toggle('on', vozLigada);
    if (!vozLigada) pararFala();
    var kv = $('kv'); if (kv) { kv.textContent = vozLigada ? 'LIGADA' : 'DESLIGADA'; kv.className = vozLigada ? 'ok' : ''; }
  });

  // ------------------------------------------------------------ cabeçalho
  function nova() { ultimaTabelaCriada = null; docAtivo = null; ultimosArqs = null; ultimaBusca = null; ultimoGrafico = null; renderAnexos();
    pararFala();
    P.limpar(); posicao = null; var kp0 = $('kp'); if (kp0) { kp0.textContent = 'NÃO USADA'; kp0.className = ''; } transcricao = []; anexos = []; nResp = 0; legenda(''); renderAnexos(); log.textContent = ''; boasVindas(); estadoUI('idle'); q.focus();
  }
  function exportar() {
    if (!transcricao.length) { aviso('Nada para salvar ainda.'); return; }
    var md = '# Conversa com o Paulus\n\n' + new Date().toLocaleString('pt-BR') + '\n\n' +
      transcricao.map(function (t) { return '**' + t.papel + ':**\n\n' + t.texto; }).join('\n\n---\n\n') + '\n';
    baixarTexto('conversa-paulus-' + new Date().toISOString().slice(0, 10) + '.md', md, 'text/markdown;charset=utf-8');
  }
  // ------------------------------------------------------------ ações do console (abrir apps, fechar, painéis)
  // "abrir o Argo", "abrir Anona e Toth", "fechar o aplicativo", "abrir as anotações" são resolvidos no aparelho, sem IA.
  (function () {
    if (!P.registrarAcao) return;
    var APPS = [
      { id: 'abrir-argo', t: 'Argo SUAS', r: ['argo', 'argo suas', 'app argo'], u: 'https://paulusxavier.github.io/Projeto-Argo-SUAS/index.html' },
      { id: 'abrir-anona', t: 'Anona', r: ['anona', 'bolsa familia app'], u: 'https://paulusxavier.github.io/Anona/index.html' },
      { id: 'abrir-toth', t: 'Caderno de Campo (Toth)', r: ['toth', 'caderno de campo', 'diario de campo'], u: 'https://paulusxavier.github.io/Toth/' },
      { id: 'abrir-umbrella', t: 'Umbrella (PAIF/PAF)', r: ['umbrella', 'umbrela', 'paif', 'paf'], u: 'https://paulusxavier.github.io/Projeto-Umbrela-PAIF/index.html' },
      { id: 'abrir-grafia', t: 'Grafia', r: ['grafia', 'bloco de notas'], u: 'https://paulusxavier.github.io/Grafia/index.html' },
      { id: 'abrir-verbus', t: 'Verbus', r: ['verbus', 'editor de texto'], u: 'https://paulusxavier.github.io/Verbus/' },
      { id: 'abrir-vita', t: 'Vita (site)', r: ['vita', 'site pessoal'], u: 'https://paulusxavier.github.io/Vita/' }
    ];
    APPS.forEach(function (a) {
      P.registrarAcao({ id: a.id, titulo: a.t, rotulos: a.r, executar: function () {
        var w = abrirAba(a.u);
        if (!w) aviso('O navegador bloqueou a nova aba. Libere pop-ups para este site e peça de novo.');
      } });
    });
    // Sistemas do trabalho: "abrir meus sistemas" abre todos de uma vez; "abrir sibec", "chama o sibec" ou "acessar cadunico e drive" abre só esses.
    // Só endereços de acesso (nenhum login ou senha passa pelo Paulus). O navegador pode bloquear várias abas de um comando: nesse caso avisa quantas.
    var SISTEMAS = [
      { id: 'sis-bvcidadao', t: 'BV Cidadão (Proton)', r: ['bv cidadao', 'bvcidadao', 'proton', 'bv'], u: 'https://bvcidadao.prefeitura.boavista.br/proton/login.asp' },
      { id: 'sis-portalcidadao', t: 'Portal do Cidadão', r: ['portal do cidadao', 'portal cidadao', 'portal da prefeitura'], u: 'https://portalcidadao.prefeitura.boavista.br/default.aspx' },
      { id: 'sis-cidadesocial', t: 'Cidade Social', r: ['cidade social', 'cidadesocial'], u: 'https://cidadesocial.pmbv.rr.gov.br/auth/login/' },
      { id: 'sis-sipweb', t: 'SIPWeb (trabalhador)', r: ['sipweb', 'sip web', 'sip'], u: 'http://sipweb.boavista.rr.gov.br:8080/sipweb/trabalhador/login/login.xhtml' },
      { id: 'sis-smt', t: 'SMT (chamados)', r: ['smt', 'chamados', 'chamado', 'suporte da prefeitura'], u: 'https://bt.pmbv.rr.gov.br/SMT73/open.do?sys=SMT' },
      { id: 'sis-cedulac', t: 'Cedulac', r: ['cedulac', 'cedula c'], u: 'http://servicos.boavista.rr.gov.br/cedulac/' },
      { id: 'sis-sibec', t: 'SIBEC (Caixa)', r: ['sibec', 'sibec caixa', 'beneficios sociais caixa', 'caixa'], u: 'https://login.caixa.gov.br/auth/realms/internet/protocol/openid-connect/auth?response_type=code&client_id=cli-web-bec&redirect_uri=https%3A%2F%2Fwww.beneficiossociais.caixa.gov.br%2Fsibec2%2FsisgrSibec&state=0d580600-cbe4-46a8-8839-bc3ff22e0628&login=true&scope=openid' },
      { id: 'sis-sigpbf', t: 'SIGPBF (MDS)', r: ['sigpbf', 'sigpbf mds', 'sistema do bolsa familia'], u: 'https://www.mds.gov.br/mds-sigpbf-web/carregarTelaLogin.jsf' },
      { id: 'sis-govbr', t: 'Acesso gov.br', r: ['gov br', 'acesso gov br', 'govbr', 'login gov'], u: 'https://sso.acesso.gov.br/login?client_id=portal-logado.estaleiro.serpro.gov.br&authorization_id=1a20df2fed9' },
      { id: 'sis-carteira-idosa', t: 'Carteira da Pessoa Idosa (Rede SUAS)', r: ['carteira da pessoa idosa', 'carteira do idoso', 'carteira idosa', 'carteira', 'rede suas', 'redesuas'], u: 'https://redesuas.mds.gov.br/carteiradapessoaidosa/' },
      { id: 'sis-cadunico', t: 'CadÚnico (Dataprev)', r: ['cadunico', 'cad unico', 'cadastro unico', 'cadunico dataprev', 'dataprev'], u: 'https://cadunico.dataprev.gov.br/portal/' },
      { id: 'sis-cas-dados', t: 'Dados CAS (planilha)', r: ['dados cas', 'dados do cas', 'planilha dados cas', 'planilha do cas'], u: 'https://docs.google.com/spreadsheets/d/1wJRiXA-jCIoT9lXsRYDNBi6M2vBrynz0TLxCxhBsdPY/edit?gid=106275944#gid=106275944' },
      { id: 'sis-cas-rma', t: 'RMA CAS (planilha)', r: ['rma cas', 'rma do cas', 'planilha rma cas', 'planilha rma'], u: 'https://docs.google.com/spreadsheets/d/1e90rJQms6E6mbOPWbtnEk76y101ntYKmn2mpC74R0Og/edit?gid=261916308#gid=261916308' },
      { id: 'sis-cas-registro', t: 'Registro diário CAS (formulário)', r: ['registro diario cas', 'registro diario do cas', 'registro cas', 'formulario cas', 'formulario do cas'], u: 'https://docs.google.com/forms/d/e/1FAIpQLScTIV1jwi-p1RpyNM-_4_IET4MQXVwkP0zFPodbvJkvF7uw8Q/viewform' },
      { id: 'sis-drive', t: 'Pasta no Google Drive', r: ['drive', 'google drive', 'minha pasta', 'pasta do drive'], u: 'https://drive.google.com/drive/folders/1nR7c8AsrhwWPyBYfmWkOmEIfyH349gXR' }
    ];
    // Sites comuns da internet: abrem digitando só o nome ("youtube", "gmail", "google e gmail") ou com verbo ("abrir o youtube").
    // Também abrem por endereço ("globo.com", "abrir uol.com.br": ver registrarSiteLivre abaixo) e, quando têm q:, por "pesquisar X no youtube".
    // nome: true = vale sem verbo, mas só quando a frase inteira é o nome (pergunta que cita o site segue para a IA). Só o endereço de entrada: nenhum login passa pelo Paulus.
    // n: 0 = só abre com verbo ("abrir o inss"): siglas e órgãos que a pessoa pode digitar sozinhos para perguntar o que são.
    // r = apelidos (sem acento, minúsculos; o mais longo vence: "google maps" não abre o "google"). q = endereço de pesquisa; o assunto vai codificado no fim.
    // Para incluir um site novo, copie uma linha, troque id, nome, apelidos e endereço (https completo). Evite apelido de uma palavra comum ("mapa", "tempo", "noticias"):
    // esse tipo de palavra sozinha é pergunta para a IA, não pedido de abrir site. Apelidos não podem repetir os de APPS e SISTEMAS (o teste confere).
    var SITES = [
      // Google
      { id: 'site-google', t: 'Google', r: ['google', 'pesquisar no google', 'buscador'], u: 'https://www.google.com/', q: 'https://www.google.com/search?q=' },
      { id: 'site-gmail', t: 'Gmail', r: ['gmail', 'g mail', 'email google', 'meu email'], u: 'https://mail.google.com/', q: 'https://mail.google.com/mail/u/0/#search/' },
      { id: 'site-youtube', t: 'YouTube', r: ['youtube', 'you tube', 'youtuber', 'yutube', 'yotube', 'youtub', 'iutube'], u: 'https://www.youtube.com/', q: 'https://www.youtube.com/results?search_query=' },
      { id: 'site-youtube-music', t: 'YouTube Music', r: ['youtube music', 'you tube music', 'yt music'], u: 'https://music.youtube.com/' },
      { id: 'site-youtube-studio', t: 'YouTube Studio', r: ['youtube studio', 'estudio do youtube'], u: 'https://studio.youtube.com/' },
      { id: 'site-maps', t: 'Google Maps', r: ['google maps', 'maps', 'google mapas'], u: 'https://www.google.com/maps', q: 'https://www.google.com/maps/search/?api=1&query=' },
      { id: 'site-earth', t: 'Google Earth', r: ['google earth'], u: 'https://earth.google.com/web/' },
      { id: 'site-tradutor', t: 'Google Tradutor', r: ['tradutor', 'google tradutor'], u: 'https://translate.google.com/', q: 'https://translate.google.com/?sl=auto&tl=pt&op=translate&text=' },
      { id: 'site-agenda', t: 'Google Agenda', r: ['google agenda', 'google calendar', 'agenda google'], u: 'https://calendar.google.com/calendar/' },
      { id: 'site-docs', t: 'Google Docs', r: ['google docs', 'docs google', 'google documentos'], u: 'https://docs.google.com/document/u/0/' },
      { id: 'site-planilhas', t: 'Google Planilhas', r: ['google planilhas', 'planilhas google', 'google sheets', 'google sheet'], u: 'https://docs.google.com/spreadsheets/u/0/' },
      { id: 'site-apresentacoes', t: 'Google Apresentações', r: ['google apresentacoes', 'google slides', 'google slide'], u: 'https://docs.google.com/presentation/u/0/' },
      { id: 'site-forms', t: 'Google Formulários', r: ['google forms', 'google formularios', 'google form'], u: 'https://docs.google.com/forms/u/0/' },
      { id: 'site-meet', t: 'Google Meet', r: ['google meet', 'meet'], u: 'https://meet.google.com/' },
      { id: 'site-fotos', t: 'Google Fotos', r: ['google fotos', 'fotos google'], u: 'https://photos.google.com/' },
      { id: 'site-keep', t: 'Google Keep', r: ['google keep'], u: 'https://keep.google.com/' },
      { id: 'site-classroom', t: 'Google Sala de Aula', r: ['google classroom', 'classroom', 'google sala de aula', 'sala de aula google'], u: 'https://classroom.google.com/' },
      { id: 'site-gnoticias', t: 'Google Notícias', r: ['google noticias'], u: 'https://news.google.com/?hl=pt-BR&gl=BR&ceid=BR:pt-419' },
      { id: 'site-imagens', t: 'Google Imagens', r: ['google imagens', 'imagens google'], u: 'https://images.google.com/' },
      { id: 'site-scholar', t: 'Google Acadêmico', r: ['google academico', 'google scholar', 'scholar'], u: 'https://scholar.google.com.br/', q: 'https://scholar.google.com.br/scholar?q=' },
      { id: 'site-gemini', t: 'Gemini', r: ['gemini', 'google gemini'], u: 'https://gemini.google.com/' },
      // Microsoft e Apple
      { id: 'site-outlook', t: 'Outlook', r: ['outlook', 'hotmail', 'email microsoft'], u: 'https://outlook.live.com/mail/' },
      { id: 'site-bing', t: 'Bing', r: ['bing'], u: 'https://www.bing.com/', q: 'https://www.bing.com/search?q=' },
      { id: 'site-onedrive', t: 'OneDrive', r: ['onedrive', 'one drive'], u: 'https://onedrive.live.com/' },
      { id: 'site-teams', t: 'Microsoft Teams', r: ['teams', 'microsoft teams', 'ms teams'], u: 'https://teams.microsoft.com/' },
      { id: 'site-office', t: 'Microsoft 365 (Office)', r: ['office 365', 'microsoft 365', 'office online', 'word online', 'excel online'], u: 'https://www.office.com/' },
      { id: 'site-copilot', t: 'Copilot', r: ['copilot', 'microsoft copilot'], u: 'https://copilot.microsoft.com/' },
      { id: 'site-icloud', t: 'iCloud', r: ['icloud', 'i cloud'], u: 'https://www.icloud.com/' },
      // IA e produtividade
      { id: 'site-chatgpt', t: 'ChatGPT', r: ['chatgpt', 'chat gpt', 'chat gepeto', 'gpt'], u: 'https://chatgpt.com/' },
      { id: 'site-claude', t: 'Claude', r: ['claude', 'claude ai'], u: 'https://claude.ai/' },
      { id: 'site-perplexity', t: 'Perplexity', r: ['perplexity'], u: 'https://www.perplexity.ai/' },
      { id: 'site-deepl', t: 'DeepL', r: ['deepl', 'deep l'], u: 'https://www.deepl.com/pt-BR/translator' },
      { id: 'site-canva', t: 'Canva', r: ['canva'], u: 'https://www.canva.com/' },
      { id: 'site-notion', t: 'Notion', r: ['notion'], u: 'https://www.notion.so/' },
      { id: 'site-trello', t: 'Trello', r: ['trello'], u: 'https://trello.com/' },
      { id: 'site-github', t: 'GitHub', r: ['github', 'git hub'], u: 'https://github.com/', q: 'https://github.com/search?q=' },
      { id: 'site-dropbox', t: 'Dropbox', r: ['dropbox', 'drop box'], u: 'https://www.dropbox.com/' },
      { id: 'site-wetransfer', t: 'WeTransfer', r: ['wetransfer', 'we transfer'], u: 'https://wetransfer.com/' },
      { id: 'site-zoom', t: 'Zoom', r: ['zoom'], u: 'https://zoom.us/' },
      { id: 'site-ilovepdf', t: 'iLovePDF', r: ['ilovepdf', 'i love pdf'], u: 'https://www.ilovepdf.com/pt' },
      { id: 'site-smallpdf', t: 'Smallpdf', r: ['smallpdf', 'small pdf'], u: 'https://smallpdf.com/pt' },
      { id: 'site-stackoverflow', t: 'Stack Overflow', r: ['stack overflow', 'stackoverflow'], u: 'https://stackoverflow.com/' },
      // Redes sociais e mensagens
      { id: 'site-whatsapp', t: 'WhatsApp Web', r: ['whatsapp', 'whats app', 'zap', 'whatsapp web', 'zap web'], u: 'https://web.whatsapp.com/' },
      { id: 'site-instagram', t: 'Instagram', r: ['instagram', 'insta'], u: 'https://www.instagram.com/' },
      { id: 'site-facebook', t: 'Facebook', r: ['facebook', 'face'], u: 'https://www.facebook.com/' },
      { id: 'site-messenger', t: 'Messenger', r: ['messenger'], u: 'https://www.messenger.com/' },
      { id: 'site-twitter', t: 'X (Twitter)', r: ['twitter', 'x twitter', 'tuiter'], u: 'https://x.com/' },
      { id: 'site-tiktok', t: 'TikTok', r: ['tiktok', 'tik tok'], u: 'https://www.tiktok.com/' },
      { id: 'site-linkedin', t: 'LinkedIn', r: ['linkedin', 'linked in'], u: 'https://www.linkedin.com/' },
      { id: 'site-pinterest', t: 'Pinterest', r: ['pinterest'], u: 'https://br.pinterest.com/', q: 'https://br.pinterest.com/search/pins/?q=' },
      { id: 'site-reddit', t: 'Reddit', r: ['reddit'], u: 'https://www.reddit.com/', q: 'https://www.reddit.com/search/?q=' },
      { id: 'site-telegram', t: 'Telegram Web', r: ['telegram', 'telegram web'], u: 'https://web.telegram.org/' },
      { id: 'site-discord', t: 'Discord', r: ['discord'], u: 'https://discord.com/app' },
      { id: 'site-threads', t: 'Threads', r: ['threads'], u: 'https://www.threads.net/' },
      { id: 'site-kwai', t: 'Kwai', r: ['kwai'], u: 'https://www.kwai.com/' },
      // Vídeo, música e jogos
      { id: 'site-netflix', t: 'Netflix', r: ['netflix'], u: 'https://www.netflix.com/', q: 'https://www.netflix.com/search?q=' },
      { id: 'site-primevideo', t: 'Prime Video', r: ['prime video', 'amazon prime video', 'primevideo'], u: 'https://www.primevideo.com/' },
      { id: 'site-disney', t: 'Disney+', r: ['disney plus', 'disney'], u: 'https://www.disneyplus.com/pt-br' },
      { id: 'site-globoplay', t: 'Globoplay', r: ['globoplay', 'globo play'], u: 'https://globoplay.globo.com/' },
      { id: 'site-max', t: 'Max', r: ['hbo max', 'max streaming'], u: 'https://www.max.com/br/pt' },
      { id: 'site-twitch', t: 'Twitch', r: ['twitch'], u: 'https://www.twitch.tv/' },
      { id: 'site-vimeo', t: 'Vimeo', r: ['vimeo'], u: 'https://vimeo.com/' },
      { id: 'site-spotify', t: 'Spotify', r: ['spotify'], u: 'https://open.spotify.com/', q: 'https://open.spotify.com/search/' },
      { id: 'site-deezer', t: 'Deezer', r: ['deezer'], u: 'https://www.deezer.com/br/' },
      { id: 'site-soundcloud', t: 'SoundCloud', r: ['soundcloud', 'sound cloud'], u: 'https://soundcloud.com/' },
      { id: 'site-steam', t: 'Steam', r: ['steam'], u: 'https://store.steampowered.com/' },
      // Notícias
      { id: 'site-g1', t: 'g1', r: ['g1', 'g um'], u: 'https://g1.globo.com/', q: 'https://g1.globo.com/busca/?q=' },
      { id: 'site-g1-roraima', t: 'g1 Roraima', r: ['g1 roraima', 'g1 rr'], u: 'https://g1.globo.com/rr/roraima/' },
      { id: 'site-globo', t: 'Globo.com', r: ['globo', 'globo com'], u: 'https://www.globo.com/' },
      { id: 'site-uol', t: 'UOL', r: ['uol'], u: 'https://www.uol.com.br/' },
      { id: 'site-folha', t: 'Folha de S.Paulo', r: ['folha', 'folha de sao paulo', 'folha uol'], u: 'https://www.folha.uol.com.br/' },
      { id: 'site-folhabv', t: 'Folha BV (Boa Vista)', r: ['folha bv', 'folha de boa vista', 'folhabv'], u: 'https://www.folhabv.com.br/' },
      { id: 'site-estadao', t: 'O Estado de S. Paulo', r: ['estadao', 'o estadao', 'estado de sao paulo'], u: 'https://www.estadao.com.br/' },
      { id: 'site-cnn', t: 'CNN Brasil', r: ['cnn', 'cnn brasil'], u: 'https://www.cnnbrasil.com.br/' },
      { id: 'site-bbc', t: 'BBC News Brasil', r: ['bbc', 'bbc brasil', 'bbc news'], u: 'https://www.bbc.com/portuguese' },
      { id: 'site-r7', t: 'R7', r: ['r7', 'r sete'], u: 'https://www.r7.com/' },
      { id: 'site-terra', t: 'Terra', r: ['portal terra'], u: 'https://www.terra.com.br/' },
      { id: 'site-metropoles', t: 'Metrópoles', r: ['metropoles'], u: 'https://www.metropoles.com/' },
      { id: 'site-agenciabrasil', t: 'Agência Brasil', r: ['agencia brasil'], u: 'https://agenciabrasil.ebc.com.br/' },
      // Compras e serviços do dia a dia
      { id: 'site-mercadolivre', t: 'Mercado Livre', r: ['mercado livre', 'mercadolivre'], u: 'https://www.mercadolivre.com.br/', q: 'https://lista.mercadolivre.com.br/' },
      { id: 'site-amazon', t: 'Amazon', r: ['amazon', 'amazon brasil'], u: 'https://www.amazon.com.br/', q: 'https://www.amazon.com.br/s?k=' },
      { id: 'site-shopee', t: 'Shopee', r: ['shopee'], u: 'https://shopee.com.br/', q: 'https://shopee.com.br/search?keyword=' },
      { id: 'site-magalu', t: 'Magazine Luiza', r: ['magalu', 'magazine luiza', 'magazineluiza'], u: 'https://www.magazineluiza.com.br/' },
      { id: 'site-americanas', t: 'Americanas', r: ['americanas'], u: 'https://www.americanas.com.br/' },
      { id: 'site-casasbahia', t: 'Casas Bahia', r: ['casas bahia', 'casasbahia'], u: 'https://www.casasbahia.com.br/' },
      { id: 'site-kabum', t: 'KaBuM!', r: ['kabum'], u: 'https://www.kabum.com.br/' },
      { id: 'site-shein', t: 'Shein', r: ['shein'], u: 'https://br.shein.com/' },
      { id: 'site-aliexpress', t: 'AliExpress', r: ['aliexpress', 'ali express'], u: 'https://pt.aliexpress.com/' },
      { id: 'site-olx', t: 'OLX', r: ['olx'], u: 'https://www.olx.com.br/' },
      { id: 'site-ifood', t: 'iFood', r: ['ifood', 'i food'], u: 'https://www.ifood.com.br/' },
      { id: 'site-uber', t: 'Uber', r: ['uber'], u: 'https://www.uber.com/br/pt-br/' },
      { id: 'site-airbnb', t: 'Airbnb', r: ['airbnb', 'air bnb'], u: 'https://www.airbnb.com.br/' },
      { id: 'site-booking', t: 'Booking.com', r: ['booking', 'booking com'], u: 'https://www.booking.com/' },
      { id: 'site-decolar', t: 'Decolar', r: ['decolar'], u: 'https://www.decolar.com/' },
      { id: 'site-latam', t: 'LATAM Airlines', r: ['latam'], u: 'https://www.latamairlines.com/br/pt' },
      { id: 'site-azul', t: 'Azul Linhas Aéreas', r: ['voeazul', 'azul linhas aereas'], u: 'https://www.voeazul.com.br/' },
      { id: 'site-gol', t: 'GOL Linhas Aéreas', r: ['voegol', 'gol linhas aereas'], u: 'https://www.voegol.com.br/' },
      { id: 'site-correios', t: 'Correios', r: ['correios', 'rastreio', 'rastrear encomenda'], u: 'https://www.correios.com.br/' },
      { id: 'site-climatempo', t: 'Climatempo', r: ['climatempo', 'site do climatempo'], u: 'https://www.climatempo.com.br/' },
      { id: 'site-dicio', t: 'Dicio', r: ['dicio', 'dicionario online'], u: 'https://www.dicio.com.br/', q: 'https://www.dicio.com.br/pesquisa.php?q=' },
      { id: 'site-priberam', t: 'Priberam (dicionário)', r: ['priberam'], u: 'https://dicionario.priberam.org/' },
      { id: 'site-wikipedia', t: 'Wikipédia', r: ['wikipedia'], u: 'https://pt.wikipedia.org/', q: 'https://pt.wikipedia.org/w/index.php?search=' },
      // Bancos e pagamentos (só a página inicial: o login é seu, no próprio site)
      { id: 'site-bb', n: 0, t: 'Banco do Brasil', r: ['banco do brasil'], u: 'https://www.bb.com.br/' },
      { id: 'site-caixa', n: 0, t: 'Caixa Econômica Federal', r: ['caixa economica', 'caixa economica federal', 'site da caixa'], u: 'https://www.caixa.gov.br/' },
      { id: 'site-obraprima', t: 'Obra Prima (boletos do apartamento)', r: ['obra prima', 'obraprima', 'obra prima web', 'obraprimaweb', 'portal obra prima', 'portal do cliente obra prima', 'boletos do apartamento', 'boleto do apartamento'], u: 'https://www.obraprimaweb.com.br/portalcliente/cnrinc' },
      { id: 'site-ambar', t: 'Âmbar Energia (agência virtual: conta de energia)', r: ['ambar', 'ambar energia', 'ambar energia rr', 'ambar roraima', 'agencia virtual ambar', 'agencia virtual da ambar', 'conta de energia', 'conta de luz', 'fatura de energia', 'segunda via da conta de luz'], u: 'https://agenciavirtual.ambarenergia-rr.com.br/' },
      { id: 'site-parque', t: 'Residencial Parque do Rio Branco (site)', r: ['parque do rio branco', 'parque rio branco', 'residencial parque do rio branco', 'site do apartamento', 'site do residencial'], u: 'https://parquedoriobranco.com.br/' },
      { id: 'site-parque-tour', t: 'Tour virtual do apartamento', r: ['tour virtual', 'tour do apartamento', 'tour do residencial', 'tour parque do rio branco'], u: 'https://tour.panoee.net/67335503a3d54890a3ccd8ef/67335557a3d5488a04ccd90a' },
      { id: 'site-nubank', t: 'Nubank', r: ['nubank', 'nu bank'], u: 'https://nubank.com.br/' },
      { id: 'site-itau', t: 'Itaú', r: ['itau'], u: 'https://www.itau.com.br/' },
      { id: 'site-bradesco', t: 'Bradesco', r: ['bradesco'], u: 'https://banco.bradesco/' },
      { id: 'site-santander', t: 'Santander', r: ['santander'], u: 'https://www.santander.com.br/' },
      { id: 'site-inter', t: 'Banco Inter', r: ['banco inter'], u: 'https://inter.co/' },
      { id: 'site-mercadopago', t: 'Mercado Pago', r: ['mercado pago', 'mercadopago'], u: 'https://www.mercadopago.com.br/' },
      { id: 'site-picpay', t: 'PicPay', r: ['picpay', 'pic pay'], u: 'https://picpay.com/' },
      // Governo, trabalho e estudo
      { id: 'site-inss', n: 0, t: 'Meu INSS', r: ['meu inss', 'inss'], u: 'https://meu.inss.gov.br/' },
      { id: 'site-receita', n: 0, t: 'Receita Federal', r: ['receita federal'], u: 'https://www.gov.br/receitafederal/pt-br' },
      { id: 'site-mds', n: 0, t: 'Ministério do Desenvolvimento e Assistência Social (MDS)', r: ['mds', 'ministerio do desenvolvimento social'], u: 'https://www.gov.br/mds/pt-br' },
      { id: 'site-planalto', n: 0, t: 'Planalto (legislação federal)', r: ['planalto', 'legislacao federal'], u: 'https://www.planalto.gov.br/ccivil_03/' },
      { id: 'site-dou', n: 0, t: 'Diário Oficial da União', r: ['diario oficial da uniao', 'dou', 'diario oficial'], u: 'https://www.in.gov.br/' },
      { id: 'site-ibge', n: 0, t: 'IBGE', r: ['ibge'], u: 'https://www.ibge.gov.br/' },
      { id: 'site-camara', n: 0, t: 'Câmara dos Deputados', r: ['camara dos deputados', 'camara federal'], u: 'https://www.camara.leg.br/' },
      { id: 'site-senado', n: 0, t: 'Senado Federal', r: ['senado', 'senado federal'], u: 'https://www.senado.leg.br/' },
      { id: 'site-tse', n: 0, t: 'TSE', r: ['tse'], u: 'https://www.tse.jus.br/' },
      { id: 'site-stf', n: 0, t: 'STF', r: ['stf', 'supremo tribunal federal'], u: 'https://portal.stf.jus.br/' },
      { id: 'site-governo-rr', n: 0, t: 'Governo de Roraima', r: ['governo de roraima', 'governo do estado', 'governo rr'], u: 'https://www.rr.gov.br/' },
      { id: 'site-prefeitura-bv', n: 0, t: 'Prefeitura de Boa Vista', r: ['prefeitura de boa vista', 'prefeitura bv'], u: 'https://boavista.rr.gov.br/' },
      { id: 'site-ufrr', n: 0, t: 'UFRR', r: ['ufrr', 'universidade federal de roraima'], u: 'https://ufrr.br/' },
      { id: 'site-uerr', n: 0, t: 'UERR', r: ['uerr', 'universidade estadual de roraima'], u: 'https://uerr.edu.br/' },
      // Universidades federais (n: 0 = só abre com verbo: "abrir ufmg", "abrir a universidade federal de minas gerais"). Endereço de entrada de cada uma.
      { id: 'site-ufac', n: 0, t: 'UFAC', r: ['ufac', 'universidade federal do acre'], u: 'https://ufac.br/' },
      { id: 'site-unifap', n: 0, t: 'UNIFAP', r: ['unifap', 'universidade federal do amapa'], u: 'https://unifap.br/' },
      { id: 'site-ufam', n: 0, t: 'UFAM', r: ['ufam', 'universidade federal do amazonas'], u: 'https://ufam.edu.br/' },
      { id: 'site-ufpa', n: 0, t: 'UFPA', r: ['ufpa', 'universidade federal do para'], u: 'https://portal.ufpa.br/' },
      { id: 'site-ufopa', n: 0, t: 'UFOPA', r: ['ufopa', 'universidade federal do oeste do para'], u: 'https://ufopa.edu.br/' },
      { id: 'site-unifesspa', n: 0, t: 'UNIFESSPA', r: ['unifesspa', 'universidade federal do sul e sudeste do para'], u: 'https://unifesspa.edu.br/' },
      { id: 'site-ufra', n: 0, t: 'UFRA', r: ['ufra', 'universidade federal rural da amazonia'], u: 'https://novo.ufra.edu.br/' },
      { id: 'site-unir', n: 0, t: 'UNIR', r: ['unir', 'universidade federal de rondonia'], u: 'https://unir.br/' },
      { id: 'site-uft', n: 0, t: 'UFT', r: ['uft', 'universidade federal do tocantins'], u: 'https://ww2.uft.edu.br/' },
      { id: 'site-ufnt', n: 0, t: 'UFNT', r: ['ufnt', 'universidade federal do norte do tocantins'], u: 'https://ufnt.edu.br/' },
      { id: 'site-ufal', n: 0, t: 'UFAL', r: ['ufal', 'universidade federal de alagoas'], u: 'https://ufal.br/' },
      { id: 'site-ufba', n: 0, t: 'UFBA', r: ['ufba', 'universidade federal da bahia'], u: 'https://ufba.br/' },
      { id: 'site-ufrb', n: 0, t: 'UFRB', r: ['ufrb', 'universidade federal do reconcavo da bahia'], u: 'https://ufrb.edu.br/' },
      { id: 'site-ufsb', n: 0, t: 'UFSB', r: ['ufsb', 'universidade federal do sul da bahia'], u: 'https://ufsb.edu.br/' },
      { id: 'site-ufob', n: 0, t: 'UFOB', r: ['ufob', 'universidade federal do oeste da bahia'], u: 'https://ufob.edu.br/' },
      { id: 'site-unilab', n: 0, t: 'UNILAB', r: ['unilab', 'universidade da integracao internacional da lusofonia afro brasileira'], u: 'https://unilab.edu.br/' },
      { id: 'site-ufc', n: 0, t: 'UFC', r: ['ufc', 'universidade federal do ceara'], u: 'https://ufc.br/' },
      { id: 'site-ufca', n: 0, t: 'UFCA', r: ['ufca', 'universidade federal do cariri'], u: 'https://ufca.edu.br/' },
      { id: 'site-ufma', n: 0, t: 'UFMA', r: ['ufma', 'universidade federal do maranhao'], u: 'https://portalpadrao.ufma.br/' },
      { id: 'site-ufpb', n: 0, t: 'UFPB', r: ['ufpb', 'universidade federal da paraiba'], u: 'https://ufpb.br/' },
      { id: 'site-ufcg', n: 0, t: 'UFCG', r: ['ufcg', 'universidade federal de campina grande'], u: 'https://ufcg.edu.br/' },
      { id: 'site-ufpe', n: 0, t: 'UFPE', r: ['ufpe', 'universidade federal de pernambuco'], u: 'https://ufpe.br/' },
      { id: 'site-ufrpe', n: 0, t: 'UFRPE', r: ['ufrpe', 'universidade federal rural de pernambuco'], u: 'https://ufrpe.br/' },
      { id: 'site-univasf', n: 0, t: 'UNIVASF', r: ['univasf', 'universidade federal do vale do sao francisco'], u: 'https://univasf.edu.br/' },
      { id: 'site-ufape', n: 0, t: 'UFAPE', r: ['ufape', 'universidade federal do agreste de pernambuco'], u: 'https://ufape.edu.br/' },
      { id: 'site-ufpi', n: 0, t: 'UFPI', r: ['ufpi', 'universidade federal do piaui'], u: 'https://ufpi.br/' },
      { id: 'site-ufdpar', n: 0, t: 'UFDPar', r: ['ufdpar', 'universidade federal do delta do parnaiba'], u: 'https://ufdpar.edu.br/' },
      { id: 'site-ufrn', n: 0, t: 'UFRN', r: ['ufrn', 'universidade federal do rio grande do norte'], u: 'https://ufrn.br/' },
      { id: 'site-ufersa', n: 0, t: 'UFERSA', r: ['ufersa', 'universidade federal rural do semi arido'], u: 'https://ufersa.edu.br/' },
      { id: 'site-ufs', n: 0, t: 'UFS', r: ['ufs', 'universidade federal de sergipe'], u: 'https://ufs.br/' },
      { id: 'site-unb', n: 0, t: 'UnB', r: ['unb', 'universidade de brasilia'], u: 'https://unb.br/' },
      { id: 'site-ufg', n: 0, t: 'UFG', r: ['ufg', 'universidade federal de goias'], u: 'https://ufg.br/' },
      { id: 'site-ufj', n: 0, t: 'UFJ', r: ['ufj', 'universidade federal de jatai'], u: 'https://ufj.edu.br/' },
      { id: 'site-ufcat', n: 0, t: 'UFCAT', r: ['ufcat', 'universidade federal de catalao'], u: 'https://ufcat.edu.br/' },
      { id: 'site-ufmt', n: 0, t: 'UFMT', r: ['ufmt', 'universidade federal de mato grosso'], u: 'https://ufmt.br/' },
      { id: 'site-ufr', n: 0, t: 'UFR', r: ['ufr', 'universidade federal de rondonopolis'], u: 'https://ufr.edu.br/' },
      { id: 'site-ufms', n: 0, t: 'UFMS', r: ['ufms', 'universidade federal de mato grosso do sul'], u: 'https://ufms.br/' },
      { id: 'site-ufgd', n: 0, t: 'UFGD', r: ['ufgd', 'universidade federal da grande dourados'], u: 'https://ufgd.edu.br/' },
      { id: 'site-ufes', n: 0, t: 'UFES', r: ['ufes', 'universidade federal do espirito santo'], u: 'https://ufes.br/' },
      { id: 'site-ufmg', n: 0, t: 'UFMG', r: ['ufmg', 'universidade federal de minas gerais'], u: 'https://ufmg.br/' },
      { id: 'site-ufjf', n: 0, t: 'UFJF', r: ['ufjf', 'universidade federal de juiz de fora'], u: 'https://ufjf.br/' },
      { id: 'site-ufla', n: 0, t: 'UFLA', r: ['ufla', 'universidade federal de lavras'], u: 'https://ufla.br/' },
      { id: 'site-ufop', n: 0, t: 'UFOP', r: ['ufop', 'universidade federal de ouro preto'], u: 'https://ufop.br/' },
      { id: 'site-ufsj', n: 0, t: 'UFSJ', r: ['ufsj', 'universidade federal de sao joao del rei'], u: 'https://ufsj.edu.br/' },
      { id: 'site-uftm', n: 0, t: 'UFTM', r: ['uftm', 'universidade federal do triangulo mineiro'], u: 'https://uftm.edu.br/' },
      { id: 'site-ufu', n: 0, t: 'UFU', r: ['ufu', 'universidade federal de uberlandia'], u: 'https://ufu.br/' },
      { id: 'site-ufv', n: 0, t: 'UFV', r: ['ufv', 'universidade federal de vicosa'], u: 'https://ufv.br/' },
      { id: 'site-ufvjm', n: 0, t: 'UFVJM', r: ['ufvjm', 'universidade federal dos vales do jequitinhonha e mucuri'], u: 'https://ufvjm.edu.br/' },
      { id: 'site-unifal', n: 0, t: 'UNIFAL', r: ['unifal', 'universidade federal de alfenas'], u: 'https://unifal-mg.edu.br/' },
      { id: 'site-unifei', n: 0, t: 'UNIFEI', r: ['unifei', 'universidade federal de itajuba'], u: 'https://unifei.edu.br/' },
      { id: 'site-ufrj', n: 0, t: 'UFRJ', r: ['ufrj', 'universidade federal do rio de janeiro'], u: 'https://ufrj.br/' },
      { id: 'site-uff', n: 0, t: 'UFF', r: ['uff', 'universidade federal fluminense'], u: 'https://uff.br/' },
      { id: 'site-ufrrj', n: 0, t: 'UFRRJ', r: ['ufrrj', 'universidade federal rural do rio de janeiro'], u: 'https://ufrrj.br/' },
      { id: 'site-unirio', n: 0, t: 'UNIRIO', r: ['unirio', 'universidade federal do estado do rio de janeiro'], u: 'https://unirio.br/' },
      { id: 'site-ufabc', n: 0, t: 'UFABC', r: ['ufabc', 'universidade federal do abc'], u: 'https://ufabc.edu.br/' },
      { id: 'site-ufscar', n: 0, t: 'UFSCar', r: ['ufscar', 'universidade federal de sao carlos'], u: 'https://ufscar.br/' },
      { id: 'site-unifesp', n: 0, t: 'UNIFESP', r: ['unifesp', 'universidade federal de sao paulo'], u: 'https://unifesp.br/' },
      { id: 'site-ufpr', n: 0, t: 'UFPR', r: ['ufpr', 'universidade federal do parana'], u: 'https://ufpr.br/' },
      { id: 'site-utfpr', n: 0, t: 'UTFPR', r: ['utfpr', 'universidade tecnologica federal do parana'], u: 'https://utfpr.edu.br/' },
      { id: 'site-uffs', n: 0, t: 'UFFS', r: ['uffs', 'universidade federal da fronteira sul'], u: 'https://uffs.edu.br/' },
      { id: 'site-unila', n: 0, t: 'UNILA', r: ['unila', 'universidade federal da integracao latino americana'], u: 'https://unila.edu.br/' },
      { id: 'site-ufsc', n: 0, t: 'UFSC', r: ['ufsc', 'universidade federal de santa catarina'], u: 'https://ufsc.br/' },
      { id: 'site-ufrgs', n: 0, t: 'UFRGS', r: ['ufrgs', 'universidade federal do rio grande do sul'], u: 'https://ufrgs.br/' },
      { id: 'site-ufsm', n: 0, t: 'UFSM', r: ['ufsm', 'universidade federal de santa maria'], u: 'https://ufsm.br/' },
      { id: 'site-ufpel', n: 0, t: 'UFPel', r: ['ufpel', 'universidade federal de pelotas'], u: 'https://ufpel.edu.br/' },
      { id: 'site-furg', n: 0, t: 'FURG', r: ['furg', 'universidade federal do rio grande'], u: 'https://furg.br/' },
      { id: 'site-ufcspa', n: 0, t: 'UFCSPA', r: ['ufcspa', 'universidade federal de ciencias da saude de porto alegre'], u: 'https://ufcspa.edu.br/' },
      { id: 'site-unipampa', n: 0, t: 'UNIPAMPA', r: ['unipampa', 'universidade federal do pampa'], u: 'https://unipampa.edu.br/' },
      // Institutos federais e escolas federais (n: 0 = só abre com verbo: "abrir ifrr").
      { id: 'site-ifac', n: 0, t: 'IFAC', r: ['ifac', 'instituto federal do acre'], u: 'https://ifac.edu.br/' },
      { id: 'site-ifal', n: 0, t: 'IFAL', r: ['ifal', 'instituto federal de alagoas'], u: 'https://ifal.edu.br/' },
      { id: 'site-ifap', n: 0, t: 'IFAP', r: ['ifap', 'instituto federal do amapa'], u: 'https://ifap.edu.br/' },
      { id: 'site-ifam', n: 0, t: 'IFAM', r: ['ifam', 'instituto federal do amazonas'], u: 'https://ifam.edu.br/' },
      { id: 'site-ifba', n: 0, t: 'IFBA', r: ['ifba', 'instituto federal da bahia'], u: 'https://ifba.edu.br/' },
      { id: 'site-ifbaiano', n: 0, t: 'IFBaiano', r: ['ifbaiano', 'instituto federal baiano', 'if baiano'], u: 'https://ifbaiano.edu.br/' },
      { id: 'site-ifce', n: 0, t: 'IFCE', r: ['ifce', 'instituto federal do ceara'], u: 'https://ifce.edu.br/' },
      { id: 'site-ifb', n: 0, t: 'IFB', r: ['ifb', 'instituto federal de brasilia'], u: 'https://ifb.edu.br/' },
      { id: 'site-ifes', n: 0, t: 'IFES', r: ['ifes', 'instituto federal do espirito santo'], u: 'https://ifes.edu.br/' },
      { id: 'site-ifg', n: 0, t: 'IFG', r: ['ifg', 'instituto federal de goias'], u: 'https://ifg.edu.br/' },
      { id: 'site-ifgoiano', n: 0, t: 'IFGoiano', r: ['ifgoiano', 'instituto federal goiano', 'if goiano'], u: 'https://ifgoiano.edu.br/' },
      { id: 'site-ifma', n: 0, t: 'IFMA', r: ['ifma', 'instituto federal do maranhao'], u: 'https://ifma.edu.br/' },
      { id: 'site-ifmt', n: 0, t: 'IFMT', r: ['ifmt', 'instituto federal de mato grosso'], u: 'https://ifmt.edu.br/' },
      { id: 'site-ifms', n: 0, t: 'IFMS', r: ['ifms', 'instituto federal de mato grosso do sul'], u: 'https://ifms.edu.br/' },
      { id: 'site-ifmg', n: 0, t: 'IFMG', r: ['ifmg', 'instituto federal de minas gerais'], u: 'https://ifmg.edu.br/' },
      { id: 'site-ifnmg', n: 0, t: 'IFNMG', r: ['ifnmg', 'instituto federal do norte de minas gerais'], u: 'https://ifnmg.edu.br/' },
      { id: 'site-ifsuldeminas', n: 0, t: 'IFSULDEMINAS', r: ['ifsuldeminas', 'instituto federal do sul de minas', 'if sul de minas'], u: 'https://ifsuldeminas.edu.br/' },
      { id: 'site-ifsudestemg', n: 0, t: 'IFSudesteMG', r: ['ifsudestemg', 'instituto federal do sudeste de minas gerais', 'ifsudeste mg'], u: 'https://ifsudestemg.edu.br/' },
      { id: 'site-iftm', n: 0, t: 'IFTM', r: ['iftm', 'instituto federal do triangulo mineiro'], u: 'https://iftm.edu.br/' },
      { id: 'site-ifpa', n: 0, t: 'IFPA', r: ['ifpa', 'instituto federal do para'], u: 'https://ifpa.edu.br/' },
      { id: 'site-ifpb', n: 0, t: 'IFPB', r: ['ifpb', 'instituto federal da paraiba'], u: 'https://ifpb.edu.br/' },
      { id: 'site-ifpe', n: 0, t: 'IFPE', r: ['ifpe', 'instituto federal de pernambuco'], u: 'https://ifpe.edu.br/' },
      { id: 'site-ifsertaope', n: 0, t: 'IFSertãoPE', r: ['ifsertaope', 'instituto federal do sertao pernambucano', 'ifsertao pe'], u: 'https://ifsertao-pe.edu.br/' },
      { id: 'site-ifpi', n: 0, t: 'IFPI', r: ['ifpi', 'instituto federal do piaui'], u: 'https://ifpi.edu.br/' },
      { id: 'site-ifpr', n: 0, t: 'IFPR', r: ['ifpr', 'instituto federal do parana'], u: 'https://ifpr.edu.br/' },
      { id: 'site-ifrj', n: 0, t: 'IFRJ', r: ['ifrj', 'instituto federal do rio de janeiro'], u: 'https://ifrj.edu.br/' },
      { id: 'site-iffluminense', n: 0, t: 'IFFluminense', r: ['iffluminense', 'instituto federal fluminense', 'iff'], u: 'https://iff.edu.br/' },
      { id: 'site-ifrn', n: 0, t: 'IFRN', r: ['ifrn', 'instituto federal do rio grande do norte'], u: 'https://ifrn.edu.br/' },
      { id: 'site-ifrs', n: 0, t: 'IFRS', r: ['ifrs', 'instituto federal do rio grande do sul'], u: 'https://ifrs.edu.br/' },
      { id: 'site-ifsul', n: 0, t: 'IFSul', r: ['ifsul', 'instituto federal sul rio grandense', 'if sul'], u: 'https://ifsul.edu.br/' },
      { id: 'site-iffarroupilha', n: 0, t: 'IFFarroupilha', r: ['iffarroupilha', 'instituto federal farroupilha', 'iffar'], u: 'https://iffarroupilha.edu.br/' },
      { id: 'site-ifro', n: 0, t: 'IFRO', r: ['ifro', 'instituto federal de rondonia'], u: 'https://ifro.edu.br/' },
      { id: 'site-ifrr', n: 0, t: 'IFRR', r: ['ifrr', 'instituto federal de roraima'], u: 'https://ifrr.edu.br/' },
      { id: 'site-ifsc', n: 0, t: 'IFSC', r: ['ifsc', 'instituto federal de santa catarina'], u: 'https://ifsc.edu.br/' },
      { id: 'site-ifc', n: 0, t: 'IFC', r: ['ifc', 'instituto federal catarinense'], u: 'https://ifc.edu.br/' },
      { id: 'site-ifsp', n: 0, t: 'IFSP', r: ['ifsp', 'instituto federal de sao paulo'], u: 'https://ifsp.edu.br/' },
      { id: 'site-ifs', n: 0, t: 'IFS', r: ['ifs', 'instituto federal de sergipe'], u: 'https://ifs.edu.br/' },
      { id: 'site-ifto', n: 0, t: 'IFTO', r: ['ifto', 'instituto federal do tocantins'], u: 'https://ifto.edu.br/' },
      { id: 'site-cefetmg', n: 0, t: 'CEFET-MG', r: ['cefetmg', 'centro federal de educacao tecnologica de minas gerais', 'cefet mg'], u: 'https://cefetmg.br/' },
      { id: 'site-cefetrj', n: 0, t: 'CEFET-RJ', r: ['cefetrj', 'centro federal de educacao tecnologica celso suckow da fonseca', 'cefet rj'], u: 'https://cefet-rj.br/' },
      { id: 'site-cp2', n: 0, t: 'Colégio Pedro II', r: ['colegio pedro ii', 'pedro ii', 'pedro 2'], u: 'https://cp2.g12.br/' },
      // Universidades estaduais e regionais (n: 0 = só abre com verbo: "abrir usp", "abrir a universidade estadual do amazonas"). A UERR está acima.
      { id: 'site-uea', n: 0, t: 'UEA', r: ['uea', 'universidade do estado do amazonas', 'universidade estadual do amazonas'], u: 'https://uea.edu.br/' },
      { id: 'site-ueap', n: 0, t: 'UEAP', r: ['ueap', 'universidade do estado do amapa', 'universidade estadual do amapa'], u: 'https://ueap.edu.br/' },
      { id: 'site-uepa', n: 0, t: 'UEPA', r: ['uepa', 'universidade do estado do para', 'universidade estadual do para'], u: 'https://uepa.br/' },
      { id: 'site-unitins', n: 0, t: 'Unitins', r: ['unitins', 'universidade estadual do tocantins'], u: 'https://unitins.br/' },
      { id: 'site-uema', n: 0, t: 'UEMA', r: ['uema', 'universidade estadual do maranhao'], u: 'https://uema.br/' },
      { id: 'site-uespi', n: 0, t: 'UESPI', r: ['uespi', 'universidade estadual do piaui'], u: 'https://uespi.br/' },
      { id: 'site-uece', n: 0, t: 'UECE', r: ['uece', 'universidade estadual do ceara'], u: 'https://uece.br/' },
      { id: 'site-urca', n: 0, t: 'URCA', r: ['urca', 'universidade regional do cariri'], u: 'https://urca.br/' },
      { id: 'site-uern', n: 0, t: 'UERN', r: ['uern', 'universidade do estado do rio grande do norte', 'universidade estadual do rio grande do norte'], u: 'https://uern.br/' },
      { id: 'site-uepb', n: 0, t: 'UEPB', r: ['uepb', 'universidade estadual da paraiba'], u: 'https://uepb.edu.br/' },
      { id: 'site-upe', n: 0, t: 'UPE', r: ['upe', 'universidade de pernambuco'], u: 'https://upe.br/' },
      { id: 'site-uneal', n: 0, t: 'Uneal', r: ['uneal', 'universidade estadual de alagoas'], u: 'https://uneal.edu.br/' },
      { id: 'site-uneb', n: 0, t: 'Uneb', r: ['uneb', 'universidade do estado da bahia', 'universidade estadual da bahia'], u: 'https://uneb.br/' },
      { id: 'site-uefs', n: 0, t: 'UEFS', r: ['uefs', 'universidade estadual de feira de santana'], u: 'https://uefs.br/' },
      { id: 'site-uesb', n: 0, t: 'UESB', r: ['uesb', 'universidade estadual do sudoeste da bahia'], u: 'https://uesb.br/' },
      { id: 'site-uesc', n: 0, t: 'UESC', r: ['uesc', 'universidade estadual de santa cruz'], u: 'https://uesc.br/' },
      { id: 'site-ueg', n: 0, t: 'UEG', r: ['ueg', 'universidade estadual de goias'], u: 'https://ueg.br/' },
      { id: 'site-unemat', n: 0, t: 'Unemat', r: ['unemat', 'universidade do estado de mato grosso', 'universidade estadual de mato grosso'], u: 'https://unemat.br/' },
      { id: 'site-uems', n: 0, t: 'UEMS', r: ['uems', 'universidade estadual de mato grosso do sul'], u: 'https://uems.br/' },
      { id: 'site-usp', n: 0, t: 'USP', r: ['usp', 'universidade de sao paulo'], u: 'https://usp.br/' },
      { id: 'site-unicamp', n: 0, t: 'Unicamp', r: ['unicamp', 'universidade estadual de campinas'], u: 'https://unicamp.br/' },
      { id: 'site-unesp', n: 0, t: 'Unesp', r: ['unesp', 'universidade estadual paulista'], u: 'https://unesp.br/' },
      { id: 'site-univesp', n: 0, t: 'Univesp', r: ['univesp', 'universidade virtual do estado de sao paulo'], u: 'https://univesp.br/' },
      { id: 'site-uerj', n: 0, t: 'UERJ', r: ['uerj', 'universidade do estado do rio de janeiro', 'universidade estadual do rio de janeiro'], u: 'https://uerj.br/' },
      { id: 'site-uenf', n: 0, t: 'UENF', r: ['uenf', 'universidade estadual do norte fluminense'], u: 'https://uenf.br/' },
      { id: 'site-uemg', n: 0, t: 'UEMG', r: ['uemg', 'universidade do estado de minas gerais', 'universidade estadual de minas gerais'], u: 'https://uemg.br/' },
      { id: 'site-unimontes', n: 0, t: 'Unimontes', r: ['unimontes', 'universidade estadual de montes claros'], u: 'https://unimontes.br/' },
      { id: 'site-uel', n: 0, t: 'UEL', r: ['uel', 'universidade estadual de londrina'], u: 'https://uel.br/' },
      { id: 'site-uem', n: 0, t: 'UEM', r: ['uem', 'universidade estadual de maringa'], u: 'https://uem.br/' },
      { id: 'site-uepg', n: 0, t: 'UEPG', r: ['uepg', 'universidade estadual de ponta grossa'], u: 'https://uepg.br/' },
      { id: 'site-unioeste', n: 0, t: 'Unioeste', r: ['unioeste', 'universidade estadual do oeste do parana'], u: 'https://unioeste.br/' },
      { id: 'site-unicentro', n: 0, t: 'Unicentro', r: ['unicentro', 'universidade estadual do centro oeste'], u: 'https://unicentro.br/' },
      { id: 'site-uenp', n: 0, t: 'UENP', r: ['uenp', 'universidade estadual do norte do parana'], u: 'https://uenp.edu.br/' },
      { id: 'site-unespar', n: 0, t: 'Unespar', r: ['unespar', 'universidade estadual do parana'], u: 'https://unespar.edu.br/' },
      { id: 'site-udesc', n: 0, t: 'UDESC', r: ['udesc', 'universidade do estado de santa catarina', 'universidade estadual de santa catarina'], u: 'https://udesc.br/' },
      { id: 'site-uergs', n: 0, t: 'UERGS', r: ['uergs', 'universidade estadual do rio grande do sul'], u: 'https://uergs.edu.br/' },
      { id: 'site-cfp', n: 0, t: 'Conselho Federal de Psicologia', r: ['cfp', 'conselho federal de psicologia'], u: 'https://site.cfp.org.br/' },
      { id: 'site-satepsi', n: 0, t: 'SATEPSI', r: ['satepsi'], u: 'https://satepsi.cfp.org.br/' },
      { id: 'site-crepop', n: 0, t: 'CREPOP', r: ['crepop'], u: 'https://crepop.cfp.org.br/' },
      { id: 'site-scielo', n: 0, t: 'SciELO', r: ['scielo', 'sci elo'], u: 'https://www.scielo.br/', q: 'https://search.scielo.org/?q=' },
      { id: 'site-pubmed', n: 0, t: 'PubMed', r: ['pubmed', 'pub med'], u: 'https://pubmed.ncbi.nlm.nih.gov/', q: 'https://pubmed.ncbi.nlm.nih.gov/?term=' },
      { id: 'site-capes', n: 0, t: 'Periódicos CAPES', r: ['periodicos capes', 'portal de periodicos', 'capes periodicos'], u: 'https://www.periodicos.capes.gov.br/' },
      { id: 'site-lattes', n: 0, t: 'Plataforma Lattes', r: ['lattes', 'curriculo lattes', 'plataforma lattes'], u: 'https://lattes.cnpq.br/' }
    ];
    SITES.forEach(function (a) {
      var acao = { id: a.id, titulo: a.t, rotulos: a.r, nome: a.n !== 0, executar: function () {
        if (!abrirAba(a.u)) aviso('O navegador bloqueou a nova aba. Libere pop-ups para este site e peça de novo.');
      } };
      if (a.q) acao.abrirBusca = function (assunto) {
        if (!abrirAba(a.q + encodeURIComponent(assunto))) aviso('O navegador bloqueou a nova aba. Libere pop-ups para este site e peça de novo.');
      };
      P.registrarAcao(acao);
    });
    // Endereço digitado ("globo.com", "abrir www.uol.com.br"): abre em outra aba, só https.
    if (P.registrarSiteLivre) P.registrarSiteLivre(function (u) {
      if (!abrirAba(u)) aviso('O navegador bloqueou a nova aba. Libere pop-ups para este site e peça de novo.');
    });
    SISTEMAS.forEach(function (a) {
      P.registrarAcao({ id: a.id, titulo: a.t, rotulos: a.r, nome: /^sis-cas-/.test(a.id), executar: function () {
        if (!abrirAba(a.u)) aviso('O navegador bloqueou a nova aba. Libere pop-ups para este site e peça de novo.');
      } });
    });
    P.registrarAcao({ id: 'sis-todos', titulo: 'Abrir todos os meus sistemas', rotulos: ['meus sistemas', 'todos os sistemas', 'todos os meus sistemas', 'sistemas', 'todos os sites', 'meus sites', 'sites do trabalho'], executar: function () {
      var barrados = 0;
      SISTEMAS.forEach(function (a) { if (!abrirAba(a.u)) barrados++; });
      if (barrados) aviso('O navegador bloqueou ' + barrados + ' de ' + SISTEMAS.length + ' abas. Libere pop-ups para este site (ícone na barra de endereço) e peça de novo.');
    } });
    // Painel "Meus sistemas": um botão por site (links comuns <a target=_blank>, que o navegador não bloqueia como pop-up),
    // mais "Abrir todos". Também por /sistemas, pelo botão do cabeçalho e por "lista de sistemas". Atalhos /sibec, /cadunico... abrem direto.
    var sxp = null;
    function painelSistemas(abrir) {
      var bx = $('sx');
      if (!sxp) {
        sxp = document.createElement('div'); sxp.id = 'sxp'; sxp.hidden = true; sxp.setAttribute('role', 'dialog'); sxp.setAttribute('aria-label', 'Meus sistemas');
        var t = document.createElement('h2'); t.textContent = 'Meus sistemas'; sxp.appendChild(t);
        var todos = document.createElement('button'); todos.type = 'button'; todos.className = 'sx-todos'; todos.textContent = 'Abrir todos (' + SISTEMAS.length + ')';
        todos.addEventListener('click', function () { var b = 0; SISTEMAS.forEach(function (a) { if (!abrirAba(a.u)) b++; }); if (b) aviso('O navegador bloqueou ' + b + ' de ' + SISTEMAS.length + ' abas. Libere pop-ups para este site ou use os botões um a um.'); });
        sxp.appendChild(todos);
        var lista = document.createElement('div'); lista.className = 'sx-lista'; sxp.appendChild(lista);
        SISTEMAS.forEach(function (a) {
          var l = document.createElement('a'); l.href = a.u; l.target = '_blank'; l.rel = 'noopener noreferrer'; l.textContent = a.t;
          var d = document.createElement('small'); d.textContent = 'ou diga: abrir ' + a.r[0]; l.appendChild(d);
          lista.appendChild(l);
        });
        var n = document.createElement('p'); n.className = 'vn'; n.textContent = 'Abre só a página de acesso. O login e a senha são digitados por você, no próprio site.'; sxp.appendChild(n);
        document.body.appendChild(sxp);
        document.addEventListener('click', function (e) { if (!sxp.hidden && !sxp.contains(e.target) && !(bx && bx.contains(e.target))) painelSistemas(false); });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sxp.hidden) { painelSistemas(false); if (bx && bx.offsetParent) bx.focus(); } });
      }
      var mostrar = typeof abrir === 'boolean' ? abrir : sxp.hidden;
      sxp.hidden = !mostrar;
      if (bx) { bx.setAttribute('aria-expanded', String(mostrar)); bx.classList.toggle('on', mostrar); }
      if (mostrar) { var p1 = sxp.querySelector('.sx-todos'); if (p1) p1.focus(); }
    }
    (function () {
      var bx = $('sx'); if (bx) bx.addEventListener('click', function (e) { e.stopPropagation(); painelSistemas(); });
      ATALHOS.push({ c: '/sistemas', d: 'Painel com os meus sistemas (um toque abre)', f: function () { painelSistemas(true); } });
      SISTEMAS.forEach(function (a) { ATALHOS.push({ c: '/' + a.id.replace(/^sis-/, ''), d: 'Abrir ' + a.t, f: function () { if (!abrirAba(a.u)) aviso('O navegador bloqueou a nova aba. Libere pop-ups para este site e peça de novo.'); } }); });
      P.registrarAcao({ id: 'painel-sistemas', titulo: 'Painel dos meus sistemas', rotulos: ['lista de sistemas', 'painel de sistemas', 'painel dos sistemas', 'meus links', 'lista de sites', 'atalhos dos sites'], executar: function () { painelSistemas(true); } });
    })();
    P.registrarAcao({ id: 'fechar-app', fechar: true, titulo: 'Fechar o aplicativo', rotulos: ['aplicativo', 'app', 'console', 'o paulus', 'paulus', 'tudo', 'esta aba', 'essa aba', 'janela'], executar: function () {
      try { if (typeof pararFala === 'function') pararFala(); } catch (e) { /* segue */ }
      try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) { /* segue */ }
      aviso('Fechando…');
      setTimeout(function () {
        try { window.close(); } catch (e) { /* o navegador decide */ }
        // Navegador e app instalado do celular quase sempre recusam window.close(). Então: sai da tela cheia, tenta voltar até o começo
        // do histórico (no Android isso sai do app) e, se nada disso fechar, mostra uma tela de encerramento com instrução clara.
        setTimeout(function () {
          if (document.hidden) return;
          try { var fx = document.exitFullscreen || document.webkitExitFullscreen; if ((document.fullscreenElement || document.webkitFullscreenElement) && fx) fx.call(document); } catch (e) { /* ok */ }
          try { if (history.length > 1) history.go(-(history.length - 1)); } catch (e) { /* ok */ }
          setTimeout(function () {
            if (document.hidden || document.getElementById('pa-encerrado')) return;
            var d = document.createElement('div'); d.id = 'pa-encerrado'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
            d.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center;background:#02090f;color:#d7f3fb;font:600 16px system-ui,sans-serif';
            d.innerHTML = '<div style="font-size:20px">Paulus encerrado</div><div style="max-width:320px;font-weight:400;font-size:14px;line-height:1.5;opacity:.85">O celular não deixa um aplicativo se fechar sozinho. Deslize para cima (ou use o botão de apps recentes) e feche o Paulus, ou toque em Reabrir para continuar.</div>';
            var b = document.createElement('button'); b.type = 'button'; b.textContent = 'Reabrir';
            b.style.cssText = 'min-height:48px;padding:0 28px;border-radius:12px;border:1px solid #37e6ff;background:#0b2d3d;color:#d7f3fb;font:600 16px system-ui,sans-serif';
            b.onclick = function () { d.remove(); };
            d.appendChild(b); document.body.appendChild(d); try { b.focus(); } catch (e) { /* ok */ }
          }, 500);
        }, 400);
      }, 350);
    } });
    function clicar(id) { return function () { var b = $(id); if (b) b.click(); }; }
    P.registrarAcao({ id: 'painel-notas', titulo: 'Anotações e compras', rotulos: ['anotacoes', 'anotações', 'notas', 'bloco de notas', 'lista de compras', 'compras'], nome: true, executar: clicar('nt') });
    P.registrarAcao({ id: 'painel-hoje', titulo: 'Painel Hoje', rotulos: ['painel hoje', 'meu dia', 'resumo do dia', 'hoje no trabalho', 'o dia de hoje'], nome: true, executar: function () { if (window.PaulusHoje) window.PaulusHoje.abrir(true); } });
    P.registrarAcao({ id: 'painel-despesas', titulo: 'Minhas despesas', rotulos: ['minhas despesas', 'despesas', 'despesas mensais', 'despesas do mes', 'contas do mes', 'contas mensais', 'contas fixas'], nome: true, executar: clicar('dp') });
    P.registrarAcao({ id: 'painel-leitor', titulo: 'Livros', rotulos: ['livros', 'meus livros', 'leitor', 'leitor de livros', 'leitor de epub', 'leitor de pdf', 'epub', 'estante', 'minha estante'], nome: true, executar: function () { if (window.PaulusLeitor) window.PaulusLeitor.abrir(); } });
    P.registrarAcao({ id: 'painel-videos', titulo: 'Vídeos', rotulos: ['video', 'videos', 'meus videos', 'player de video', 'reprodutor de video', 'reprodutor de videos', 'assistir video', 'assistir videos', 'filme', 'filmes'], nome: true, executar: clicar('vd') });
    P.registrarAcao({ id: 'painel-musica', titulo: 'Música', rotulos: ['musica', 'musicas', 'minhas musicas', 'player de musica', 'reprodutor de musica', 'reprodutor', 'player', 'itunes', 'biblioteca de musicas'], nome: true, executar: clicar('mu') });
    // Controles do player de música, por texto ou voz. Só rótulos específicos: "pausar" sozinho continua indo para o resto do Paulus.
    (function () {
      function M() { return window.PaulusMusica; }
      function ctl(id, titulo, rotulos, fn) { P.registrarAcao({ id: id, titulo: titulo, rotulos: rotulos, executar: function () { if (M()) fn(M()); else aviso('O player de música ainda não carregou. Tente de novo em instantes.'); } }); }
      ctl('musica-tocar', 'Tocar música', ['tocar musica', 'tocar musicas', 'ouvir musica', 'por uma musica', 'colocar musica', 'continuar musica', 'continuar a musica', 'retomar musica', 'retomar a musica'], function (m) { m.tocar(); });
      ctl('musica-aleatoria', 'Tocar em ordem aleatória', ['musica aleatoria', 'tocar aleatorio', 'tocar musicas aleatorias', 'tocar musica aleatoria', 'modo aleatorio'], function (m) { m.tocarAleatorio(); });
      ctl('musica-pausar', 'Pausar a música', ['pausar musica', 'pausar a musica', 'parar musica', 'parar a musica', 'pausa na musica', 'silenciar musica'], function (m) { m.pausar(); });
      ctl('musica-proxima', 'Próxima música', ['proxima musica', 'proxima faixa', 'pular musica', 'pular a musica', 'trocar de musica', 'trocar musica'], function (m) { m.proxima(); });
      ctl('musica-anterior', 'Música anterior', ['musica anterior', 'faixa anterior', 'voltar musica', 'voltar a musica'], function (m) { m.anterior(); });
    })();
    P.registrarAcao({ id: 'painel-conferencia', titulo: 'Conferir normas', rotulos: ['conferir normas', 'conferir as normas', 'conferir documentos', 'conferencia de normas', 'fila de conferencia', 'conferir a base', 'normas pendentes', 'normas nao conferidas'], nome: true, executar: function () { if (window.PaulusConferencia) window.PaulusConferencia.abrir(); else aviso('A tela de conferência ainda não carregou. Tente de novo em instantes.'); } });
    P.registrarAcao({ id: 'painel-clima', titulo: 'Previsão do tempo', rotulos: ['previsao do tempo', 'previsao', 'previsao do tempo agora', 'tempo agora', 'clima', 'clima agora', 'como esta o tempo', 'como esta o clima', 'vai chover', 'vai chover hoje', 'temperatura', 'temperatura agora', 'tempo de hoje'], nome: true, executar: function () { if (window.PaulusClima) window.PaulusClima.abrir(true); else aviso('A previsão do tempo ainda não carregou. Tente de novo em instantes.'); } });
    // Abas que abrem só digitando o nome (sem verbo): "apartamento", "gráficos", "despesas", "mapa"... Só vale se a frase inteira for o nome (nome: true);
    // "como funciona o mapa de Roraima?" continua indo para a IA. O botão é clicado, então o painel abre igual ao toque.
    P.registrarAcao({ id: 'painel-apartamento', titulo: 'Meu apartamento', rotulos: ['meu apartamento', 'apartamento', 'apto', 'parcelas do apartamento', 'parcelas', 'contrato do apartamento', 'financiamento do apartamento'], nome: true, executar: clicar('ap2') });
    P.registrarAcao({ id: 'painel-relatorios', titulo: 'Relatórios locais', rotulos: ['relatorios', 'relatorio', 'relatorios locais', 'gerar relatorios', 'tabelas e relatorios'], nome: true, executar: clicar('rb') });
    P.registrarAcao({ id: 'painel-mapa', titulo: 'Mapa e rotas', rotulos: ['mapa', 'mapa e rotas', 'mapas', 'rotas', 'rota', 'rota de visita', 'rotas de visita', 'gps'], nome: true, executar: clicar('mr') });
    P.registrarAcao({ id: 'painel-agenda', titulo: 'Agenda', rotulos: ['agenda', 'minha agenda', 'agenda do paulus', 'compromissos', 'meus compromissos', 'lembretes'], nome: true, executar: function () { if (window.PaulusAgenda && window.PaulusAgenda.abrir) window.PaulusAgenda.abrir(true); else clicar('nt')(); } });
    // Modelos 3D didáticos (Sistema Solar, Roraima, Boa Vista, moto FZ15): abrem a própria página do modelo em outra aba.
    (function () {
      var M3 = [
        { id: 'modelo-sistema-solar', k: 'sistema-solar', t: 'Sistema Solar 3D', r: ['sistema solar', 'sistema solar 3d', 'modelo do sistema solar', 'planetas 3d'] },
        { id: 'modelo-mapa-roraima', k: 'mapa-roraima', t: 'Mapa 3D de Roraima', r: ['mapa 3d de roraima', 'mapa de roraima 3d', 'roraima 3d', 'roraima em 3d', 'mapa 3d roraima'] },
        { id: 'modelo-mapa-boa-vista', k: 'mapa-boa-vista', t: 'Mapa 3D de Boa Vista', r: ['mapa 3d de boa vista', 'mapa de boa vista 3d', 'boa vista 3d', 'boa vista em 3d', 'mapa 3d boa vista', 'mapa 3d bv'] },
        { id: 'modelo-fz15', k: 'fz15', t: 'Moto FZ15 3D', r: ['modelo fz15 3d', 'modelo fz15', 'modelo da fz15', 'modelo fz 15 3d', 'modelo 3d fz15', 'fz15 modelo 3d', 'fz 15 3d', 'fz15 3d', 'fz15 em 3d', 'moto 3d', 'moto em 3d', 'modelo 3d da fz15', 'modelo 3d da moto', 'fz15 holografica', 'moto holografica'] }
      ];
      M3.forEach(function (m) {
        P.registrarAcao({ id: m.id, titulo: m.t, rotulos: m.r, nome: true, executar: function () {
          var cat = (P.modelos && P.modelos.catalogo) || [], mod = null;
          for (var i = 0; i < cat.length; i++) if (cat[i].id === m.k) mod = cat[i];
          if (!mod) { aviso('Esse modelo 3D não está nesta versão.'); return; }
          var w = abrirAba(P.modelos.url(mod));
          if (!w) aviso('O navegador bloqueou a nova aba. Libere pop-ups para este site e peça de novo.');
        } });
      });
    })();
    // Etapas (abas internas) dos Relatórios locais: abre o painel e já cai na etapa pedida.
    (function () {
      var ETAPAS = [
        { id: 'rel-comparar', i: 0, t: 'Relatórios: comparar meses', r: ['comparar meses', 'comparar planilhas', 'etapa 1 dos relatorios'] },
        { id: 'rel-dividir', i: 1, t: 'Relatórios: dividir por técnico', r: ['dividir por tecnico', 'divisao por tecnico', 'territorio volante', 'etapa 2 dos relatorios'] },
        { id: 'rel-pdf-individual', i: 2, t: 'Relatórios: PDF individual', r: ['pdf individual', 'relatorio individual em pdf', 'etapa 3 dos relatorios'] },
        { id: 'rel-abrigos', i: 3, t: 'Relatórios: abrigos', r: ['relatorio de abrigos', 'relatorios de abrigos', 'etapa 5 dos relatorios'] },
        { id: 'rel-rota-visita', i: 4, t: 'Relatórios: rota de visita', r: ['rota de visita', 'rota de visitas', 'folhas resumo', 'etapa 6 dos relatorios'] },
        { id: 'rel-planilhas-mds', i: 5, t: 'Relatórios: planilhas do MDS', r: ['planilhas mds', 'planilhas do mds', 'planilha mds', 'etapa 7 dos relatorios'] }
      ];
      ETAPAS.forEach(function (e) {
        P.registrarAcao({ id: e.id, titulo: e.t, rotulos: e.r, executar: function () {
          var b = $('rb'); if (b) b.click();
          setTimeout(function () { if (window.PaulusRelatoriosEtapa) window.PaulusRelatoriosEtapa(e.i); }, 60);
        } });
      });
    })();
    P.registrarAcao({ id: 'painel-voz', titulo: 'Escolher a voz', rotulos: ['escolher a voz', 'voz do paulus', 'vozes'], executar: clicar('vc') });
    P.registrarAcao({ id: 'modo-voz', titulo: 'Modo voz', rotulos: ['modo voz', 'conversa por voz', 'conversa falada'], executar: clicar('jv') });
    P.registrarAcao({ id: 'modo-foco', titulo: 'Modo foco', rotulos: ['modo foco', 'foco'], executar: clicar('fo') });
    P.registrarAcao({ id: 'nova-conversa', titulo: 'Nova conversa', rotulos: ['nova conversa', 'conversa nova'], executar: clicar('nv') });
    P.registrarAcao({ id: 'salvar-conversa', titulo: 'Salvar a conversa', rotulos: ['salvar a conversa', 'exportar a conversa', 'baixar a conversa'], executar: clicar('ex') });
  })();

  // ------------------------------------------------------------ cota da IA (painel, trilho lateral e /cota)
  // Pergunta ao Worker (rota /cota) quanto da franquia diária do Workers AI já foi usada. A franquia é de 10.000 neurons por dia,
  // somados entre todos os modelos, e renova às 00:00 UTC (20:00 em Boa Vista). Vem só número agregado: nada de conversa nem de família.
  // O consumo exato depende de dois segredos no Worker (veja docs/DEPLOY.md); sem eles o painel mostra só a hora da renovação.
  var cota = (function () {
    var cqp = null, dados = null, falha = '', carregando = false, relogio = 0, ticks = 0;
    var fmt = function (n) { return Number(n || 0).toLocaleString('pt-BR'); };
    var hhmm = function (d) { return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
    function diaDe(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }
    function duracao(ms) {
      var m = Math.max(0, Math.round(ms / 60000));
      if (m < 60) return m + ' min';
      var hr = Math.floor(m / 60), r = m % 60;
      return hr + ' h' + (r ? ' ' + r + ' min' : '');
    }
    // "hoje às 20:00", "amanhã às 20:00" ou "25/11 às 20:00", mais a contagem regressiva.
    function quando(iso) {
      var d = new Date(iso), agora = new Date(), dif = Math.round((diaDe(d) - diaDe(agora)) / 86400000);
      var rot = dif === 0 ? 'hoje' : dif === 1 ? 'amanhã' : ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2);
      return { txt: rot + ' às ' + hhmm(d), hora: hhmm(d), falta: 'em ' + duracao(d.getTime() - agora.getTime()) };
    }
    function classe(pct, esgotada) { return esgotada || pct >= 90 ? 'er' : pct >= 70 ? 'av' : 'ok'; }

    function token() {
      var S = window.PaulusSessao;
      if (!S || !S.token) return Promise.resolve('');
      try { return Promise.resolve(typeof S.token === 'function' ? S.token() : S.token).then(function (t) { return t || ''; }, function () { return ''; }); } catch (e) { return Promise.resolve(''); }
    }
    function buscar() {
      if (!ENDPOINT || !window.fetch) { falha = 'sem-ia'; pintarPainel(); trilho(); return Promise.resolve(); }
      if (carregando) return Promise.resolve();
      carregando = true; pintarPainel();
      return token().then(function (tk) {
        var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
        var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 15000) : 0;
        var cab = { 'Content-Type': 'application/json' }; if (tk) cab.Authorization = 'Bearer ' + tk;
        return fetch(ENDPOINT + '/cota', { method: 'POST', headers: cab, body: '{}', credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctrl ? ctrl.signal : undefined })
          .then(function (r) {
            clearTimeout(timer);
            if (r.status === 401) { falha = 'sessao'; return null; }
            if (!r.ok) { falha = 'rede'; return null; }
            return r.json();
          }, function () { clearTimeout(timer); falha = 'rede'; return null; });
      }).then(function (j) {
        if (j && j.ok) { dados = j; falha = ''; } else if (!falha) falha = 'rede';
      }).catch(function () { falha = 'rede'; }).then(function () { carregando = false; pintarPainel(); trilho(); alertar(); });
    }
    // Aviso de franquia (uma vez por dia e por nível: 70%, 90%, esgotada) e cor do botão do cabeçalho. Contas em console/cota-local.js.
    function alertar() {
      var L = window.PaulusCotaLocal, bx = $('cq'); if (!L) return;
      var n = L.nivel(dados);
      if (bx) { bx.classList.toggle('cq-n1', n === 1); bx.classList.toggle('cq-n2', n >= 2); }
      var x = L.avisarSeDevido(dados);
      if (x.avisar && reagirMascote) { try { reagirMascote({ tipo: 'cota', texto: x.texto, nivel: x.nivel }); } catch (e) { /* o aviso nunca atrapalha */ } }
    }

    // Linhas do trilho lateral (tela larga): COTA IA e RENOVA.
    function trilho() {
      if (!dados) { pr('kq', falha ? 'INDISPONÍVEL' : '--', falha ? 'av' : ''); pr('kqr', '--', ''); return; }
      pr('kqr', quando(dados.renova).hora, '');
      if (!dados.leitura) { pr('kq', 'NÃO LIGADA', 'av'); return; }
      pr('kq', dados.esgotada ? 'ESGOTADA' : fmt(dados.restam) + ' RESTAM', classe(dados.percentual, dados.esgotada));
    }

    function linha(rot, valor, cls, pequeno) {
      var dd = h('dd', { class: cls || '', text: valor });
      if (pequeno) dd.appendChild(h('small', { text: pequeno }));
      return h('div', {}, [h('dt', { text: rot }), dd]);
    }
    var MOTIVOS = {
      'nao-configurado': 'A leitura do consumo ainda não está ligada no Worker. Ela precisa de dois segredos da Cloudflare (ID da conta e um token só de leitura de análises). O passo a passo está em docs/DEPLOY.md. Enquanto isso, a hora da renovação abaixo vale.',
      'sem-permissao': 'A Cloudflare recusou a leitura. Confira se o token tem a permissão "Análises da conta: leitura" (Account Analytics: Read) e se o ID da conta está certo.',
      'muitas-consultas': 'A Cloudflare pediu para esperar um pouco antes de consultar de novo. Tente em alguns minutos.',
      'sem-resposta': 'Não consegui ler o consumo agora. Tente de novo em instantes.',
      'resposta-invalida': 'A Cloudflare respondeu algo que não entendi. Tente de novo em instantes.',
      'sem-rede': 'Este ambiente não consegue consultar a Cloudflare.'
    };
    function textoDeFalha() {
      if (falha === 'sem-ia') return 'O console está sem o endereço do Worker, então não há como consultar a cota. Só a IA remota gasta cota; o que roda no aparelho não.';
      if (falha === 'sessao') return 'Sua sessão venceu. Entre de novo para ver a cota.';
      return 'Sem conexão com o Paulus agora. Confira a internet e toque em Atualizar.';
    }

    // Contagem deste aparelho (console/cota-local.js): vale mesmo quando a leitura da Cloudflare não está ligada.
    function blocoLocal(c) {
      var L = window.PaulusCotaLocal; if (!L) return;
      var r = L.resumoAgora();
      c.appendChild(h('h3', { text: 'Neste aparelho' }));
      c.appendChild(h('dl', {}, [
        linha('RESPOSTAS DA IA HOJE', fmt(r.hoje.ia), '', 'gastam cota'),
        linha('RESPONDIDAS NO APARELHO', fmt(r.hoje.local), 'ok', 'contas, normas, gráficos, PDF, rotas... sem gastar cota')
      ].concat(r.hoje.pctLocal != null ? [linha('SEM GASTAR COTA', r.hoje.pctLocal + '%', r.hoje.pctLocal >= 50 ? 'ok' : '', 'das respostas de hoje')] : [])));
      if (r.ia7 + r.local7 > 0) {
        var topo = 1; r.dias.forEach(function (d) { if (d.ia + d.local > topo) topo = d.ia + d.local; });
        var g = h('div', { class: 'cq-h', 'aria-hidden': 'true' });
        r.dias.forEach(function (d, i) {
          var col = h('b', { class: 'cq-pc' + (i === r.dias.length - 1 ? ' agora' : ''), title: d.dia.slice(8, 10) + '/' + d.dia.slice(5, 7) + ' · ' + d.ia + ' da IA · ' + d.local + ' no aparelho' });
          var bi = h('b', { class: 'ia' }), bl = h('b', { class: 'lo' });
          bi.style.height = Math.round(d.ia / topo * 46) + 'px'; bl.style.height = Math.round(d.local / topo * 46) + 'px';
          col.appendChild(bi); col.appendChild(bl); g.appendChild(col);
        });
        c.appendChild(g);
        c.appendChild(h('div', { class: 'cq-lg' }, [h('span', { class: 'ia', text: 'IA (gasta cota)' }), h('span', { class: 'lo', text: 'no aparelho' }), h('span', { text: 'últimos 7 dias' })]));
      }
    }
    function blocoDicas(c) {
      var L = window.PaulusCotaLocal; if (!L) return;
      var dc = L.dicas(dados, L.resumoAgora()); if (!dc.length) return;
      c.appendChild(h('h3', { text: 'Dicas' }));
      var ul = h('ul', { class: 'cq-dc' }); dc.forEach(function (t) { ul.appendChild(h('li', { text: t })); }); c.appendChild(ul);
    }
    function copiar(btn) {
      var L = window.PaulusCotaLocal; if (!L) return;
      var t = L.textoResumo(dados, L.resumoAgora(), function (iso) { return quando(iso).txt; });
      var fim = function (ok) { btn.textContent = ok ? 'Copiado ✓' : 'Não consegui copiar'; setTimeout(function () { btn.textContent = 'Copiar resumo'; }, 2200); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { fim(true); }, function () { fim(false); }); else fim(false);
    }

    function pintarPainel() {
      if (!cqp) return;
      var c = cqp.querySelector('.cq-corpo'), at = cqp.querySelector('.cq-at');
      at.disabled = carregando; at.textContent = carregando ? 'Atualizando…' : 'Atualizar agora';
      c.textContent = '';
      if (!dados) { c.appendChild(h('p', { class: 'cq-av' + (falha ? ' er' : ''), text: falha ? textoDeFalha() : 'Consultando a cota…' })); blocoLocal(c); return; }
      var ren = quando(dados.renova);
      if (!dados.leitura) {
        c.appendChild(h('p', { class: 'cq-av', text: MOTIVOS[dados.motivo] || MOTIVOS['sem-resposta'] }));
        c.appendChild(h('dl', {}, [
          linha('FRANQUIA', fmt(dados.franquia) + ' neurons por dia'),
          linha('RENOVA', ren.txt, 'ok', ren.falta)
        ]));
        blocoLocal(c); blocoDicas(c);
        return;
      }
      var cls = classe(dados.percentual, dados.esgotada);
      c.appendChild(h('div', { class: 'cq-gr' }, [h('span', { class: 'cq-n ' + cls, text: fmt(dados.restam) }), h('span', { class: 'cq-de', text: 'neurons restantes de ' + fmt(dados.franquia) + ' hoje' })]));
      var barra = h('div', { class: 'cq-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(dados.percentual)), 'aria-label': 'Franquia diária usada' }, [h('i', { class: cls })]);
      barra.firstChild.style.width = Math.max(1, Math.min(100, dados.percentual)) + '%';
      c.appendChild(barra);
      if (dados.esgotada) {
        c.appendChild(h('p', { class: 'cq-av er', text: 'A franquia gratuita de hoje acabou. No plano gratuito, a IA remota fica parada até ' + ren.txt + '; no plano pago, o que passa da franquia é cobrado' + (dados.custoExcedenteUSD ? ' (cerca de US$ ' + String(dados.custoExcedenteUSD).replace('.', ',') + ' até agora)' : '') + '. O que roda no aparelho (contas, normas, PDF, rotas, socorro) segue funcionando.' }));
      }
      var acaba;
      if (dados.esgotada) acaba = linha('ACABA', 'já acabou', 'er');
      else if (dados.esgotaEm) { var q2 = quando(dados.esgotaEm); acaba = linha('ACABA', q2.txt, 'av', 'estimativa, no ritmo das últimas horas'); }
      else if (!dados.usados) acaba = linha('ACABA', 'sem uso hoje', 'ok');
      else acaba = linha('ACABA', 'não deve acabar', 'ok', 'no ritmo atual dura até a renovação');
      c.appendChild(h('dl', {}, [
        linha('USADOS', fmt(dados.usados) + ' (' + String(dados.percentual).replace('.', ',') + '%)', cls),
        acaba,
        linha('RENOVA', ren.txt, 'ok', ren.falta),
        linha('CHAMADAS À IA HOJE', fmt(dados.chamadas), '', dados.neuronsPorChamada ? 'média de ' + String(dados.neuronsPorChamada).replace('.', ',') + ' neurons por chamada' : '')
      ].concat(
        !dados.esgotada && dados.chamadasRestantes != null ? [linha('AINDA CABEM', '≈ ' + fmt(dados.chamadasRestantes) + ' chamadas', cls, 'no gasto médio de hoje; cada pergunta usa 1 a 3')] : [],
        !dados.esgotada && dados.projecaoDoDia != null ? [linha('FIM DO DIA', '≈ ' + fmt(dados.projecaoDoDia) + ' neurons', dados.projecaoDoDia > dados.franquia ? 'av' : 'ok', 'se o ritmo recente continuar (' + fmt(dados.ritmoPorHora) + ' por hora)')] : [],
        dados.horaDePico ? [linha('HORA DE PICO', hhmm(new Date(dados.horaDePico.hora)), '', fmt(dados.horaDePico.neurons) + ' neurons nessa hora')] : [],
        (dados.tokensEntrada || dados.tokensSaida) ? [linha('TEXTO PROCESSADO', fmt((dados.tokensEntrada || 0) + (dados.tokensSaida || 0)) + ' tokens', '', fmt(dados.tokensEntrada) + ' lidos · ' + fmt(dados.tokensSaida) + ' escritos')] : [],
        dados.dadosAte ? [linha('DADOS ATÉ', hhmm(new Date(dados.dadosAte)), '', 'a Cloudflare atrasa alguns minutos')] : []
      )));
      if (dados.usados > 0 && Array.isArray(dados.porHora)) {
        var inicio = new Date(dados.inicioDoDia), horaAgora = Math.floor((Date.now() - inicio.getTime()) / 3600000), max = 1;
        dados.porHora.forEach(function (n) { if (n > max) max = n; });
        c.appendChild(h('h3', { text: 'Uso por hora (horário do aparelho)' }));
        var grafico = h('div', { class: 'cq-h', 'aria-hidden': 'true' });
        dados.porHora.forEach(function (n, i) {
          var b = h('i', { class: i === horaAgora ? 'agora' : '', title: hhmm(new Date(inicio.getTime() + i * 3600000)) + ' · ' + fmt(n) + ' neurons' });
          b.style.height = Math.max(2, Math.round(n / max * 46)) + 'px';
          grafico.appendChild(b);
        });
        c.appendChild(grafico);
        var h0 = inicio.getHours();
        c.appendChild(h('div', { class: 'cq-hl' }, [h('span', { text: ('0' + h0).slice(-2) + 'h' }), h('span', { text: ('0' + ((h0 + 12) % 24)).slice(-2) + 'h' }), h('span', { text: ('0' + ((h0 + 23) % 24)).slice(-2) + 'h' })]));
      }
      var hs = dados.historico;
      if (hs && Array.isArray(hs.dias) && hs.dias.length) {
        c.appendChild(h('h3', { text: 'Últimos ' + hs.dias.length + ' dias (tracejado = franquia; cada dia renova às ' + quando(dados.renova).hora + ')' }));
        var topo = Math.max(dados.franquia, 1); hs.dias.forEach(function (d) { if (d.neurons > topo) topo = d.neurons; });
        var gd = h('div', { class: 'cq-h', 'aria-hidden': 'true' });
        hs.dias.forEach(function (d, i) {
          var rot = d.dia.slice(8, 10) + '/' + d.dia.slice(5, 7);
          var b = h('i', { class: i === hs.dias.length - 1 ? 'agora' : '', title: rot + ' · ' + fmt(d.neurons) + ' neurons' + (d.esgotou ? ' (franquia esgotada)' : '') });
          b.style.height = Math.max(2, Math.round(d.neurons / topo * 46)) + 'px';
          gd.appendChild(b);
        });
        var lf = h('s', { class: 'cq-lf', title: 'Franquia diária: ' + fmt(dados.franquia) + ' neurons' }); lf.style.bottom = Math.round(dados.franquia / topo * 46) + 'px'; gd.appendChild(lf);
        c.appendChild(gd);
        var pri = hs.dias[0].dia, ult = hs.dias[hs.dias.length - 1].dia;
        c.appendChild(h('div', { class: 'cq-hl' }, [h('span', { text: pri.slice(8, 10) + '/' + pri.slice(5, 7) }), h('span', { text: 'hoje ' + ult.slice(8, 10) + '/' + ult.slice(5, 7) })]));
        var pct = hs.hojeVsNormalPct;
        c.appendChild(h('dl', {}, [].concat(
          [linha('ONTEM', fmt(hs.ontem) + ' neurons')],
          [linha('MÉDIA DIÁRIA', fmt(hs.mediaDiaria) + ' neurons', '', 'em ' + hs.diasComDados + (hs.diasComDados === 1 ? ' dia anterior com uso' : ' dias anteriores com uso') + '; maior: ' + fmt(hs.maiorDia))],
          pct != null ? [linha('HOJE x NORMAL', (pct > 0 ? '+' : '') + pct + '%', pct >= 50 ? 'av' : 'ok', 'comparado ao mesmo ponto do dia, nas horas já fechadas')] : [],
          hs.diasEsgotados ? [linha('FRANQUIA ESGOTADA', hs.diasEsgotados + (hs.diasEsgotados === 1 ? ' dia' : ' dias'), 'av', 'nos dias anteriores desta janela')] : []
        )));
        if (dados.historicoParcial) c.appendChild(h('p', { class: 'vn', text: 'A Cloudflare cortou a lista de leituras; o histórico pode estar incompleto.' }));
      }
      if (dados.modelos && dados.modelos.length) {
        c.appendChild(h('h3', { text: 'O que mais gastou' }));
        var ul = h('ul', { class: 'cq-m' });
        dados.modelos.slice(0, 4).forEach(function (m) {
          var parte = dados.usados ? Math.round(m.neurons / dados.usados * 100) : 0;
          ul.appendChild(h('li', { title: m.modelo }, [h('span', { text: m.modelo }), h('span', { text: fmt(m.neurons) + ' · ' + parte + '%' + (m.neuronsPorChamada ? ' · ' + String(m.neuronsPorChamada).replace('.', ',') + '/chamada' : '') })]));
        });
        c.appendChild(ul);
      }
      blocoLocal(c); blocoDicas(c);
      if (falha) c.appendChild(h('p', { class: 'vn', text: 'Não consegui atualizar agora; estes números são da última leitura.' }));
      c.appendChild(h('p', { class: 'vn', text: 'Fonte: análises da Cloudflare, que podem atrasar alguns minutos. O painel oficial é o do Workers AI na Cloudflare. A hora em que acaba é só uma estimativa.' }));
    }

    function montar() {
      cqp = document.createElement('div'); cqp.id = 'cqp'; cqp.hidden = true; cqp.setAttribute('role', 'dialog'); cqp.setAttribute('aria-label', 'Cota da IA');
      cqp.appendChild(h('h2', { text: 'Cota da IA' }));
      cqp.appendChild(h('div', { class: 'cq-corpo', 'aria-live': 'polite' }));
      var btCopiar = h('button', { type: 'button', class: 'cq-at cq-cp', text: 'Copiar resumo', 'aria-label': 'Copiar o resumo da cota', on: { click: function () { copiar(btCopiar); } } });
      cqp.appendChild(h('div', { class: 'cq-bt' }, [h('button', { type: 'button', class: 'cq-at', text: 'Atualizar agora', on: { click: function () { buscar(); } } }), btCopiar]));
      document.body.appendChild(cqp);
      var bx = $('cq');
      document.addEventListener('click', function (e) { if (!cqp.hidden && !cqp.contains(e.target) && !(bx && bx.contains(e.target))) painel(false); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !cqp.hidden) { painel(false); if (bx && bx.offsetParent) bx.focus(); } });
    }
    // Aberto: redesenha a cada 30 s (a contagem regressiva anda) e consulta o Worker a cada 60 s (ele guarda 1 minuto em cache).
    function painel(abrir) {
      if (!cqp) montar();
      var mostrar = typeof abrir === 'boolean' ? abrir : cqp.hidden, bx = $('cq');
      if (mostrar) { var outros = ['sxp', 'apn', 'vp', 'nt-p']; outros.forEach(function (id) { var o = $(id); if (o && !o.hidden) { var b = $({ sxp: 'sx', apn: 'ap', vp: 'vc', 'nt-p': 'nt' }[id]); if (b) b.click(); } }); }
      cqp.hidden = !mostrar;
      if (bx) { bx.setAttribute('aria-expanded', String(mostrar)); bx.classList.toggle('on', mostrar); }
      clearInterval(relogio); relogio = 0; ticks = 0;
      if (mostrar) {
        pintarPainel(); buscar();
        relogio = setInterval(function () { ticks++; if (ticks % 2 === 0) buscar(); else pintarPainel(); }, 30000);
        var p1 = cqp.querySelector('.cq-at'); if (p1) p1.focus();
      }
    }

    // Pergunta digitada ("quanto tenho de cota?", "quando a cota renova?"): responde aqui, sem gastar IA. Só frases claramente sobre a cota da IA,
    // para "cota de vagas para PCD" ou "cotas na universidade" irem normalmente para a IA.
    var SOBRE_COTA_IA = /\b(minha cota|sua cota|cota (da|de|do) (ia|inteligencia( artificial)?|paulus)|cota gratuita|franquia (da ia|diaria|gratuita)|neurons?|consumo da ia|tenho de cota|cota que (eu )?tenho|quanto (de )?cota|quanto (eu )?(ainda )?(tenho|resta\w*|sobr\w*|usei|gastei) (de|da) cota)\b/;
    var CONTEXTO_OUTRO = /\b(pcd|deficiencia|vagas?|concurso|racia\w*|escola\w*|cotista\w*|universidade|faculdade|condominio|leite|carne)\b/;
    function ehPergunta(texto) {
      var t = semAcento(texto).replace(/[?!.,;:]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (t.length > 120 || CONTEXTO_OUTRO.test(t)) return false;
      if (SOBRE_COTA_IA.test(t)) return true;
      return /\bcota\b/.test(t) && /\b(renova\w*|acaba\w*|acabou|resta\w*|sobra\w*)\b/.test(t);
    }
    function responder() {
      var x = msgPaulus();
      var pronto = function () {
        var corpo;
        if (!dados) corpo = 'Não consegui consultar a cota agora. ' + textoDeFalha();
        else {
          var ren = quando(dados.renova);
          if (!dados.leitura) corpo = 'A franquia da IA é de ' + fmt(dados.franquia) + ' neurons por dia e renova **' + ren.txt + '** (' + ren.falta + '). Para eu mostrar quanto já foi usado, a leitura do consumo precisa ser ligada no Worker (docs/DEPLOY.md).';
          else if (dados.esgotada) corpo = 'A franquia de hoje **acabou** (' + fmt(dados.usados) + ' de ' + fmt(dados.franquia) + ' neurons). Renova **' + ren.txt + '** (' + ren.falta + '). Contas, normas, PDF, rotas e socorro seguem funcionando no aparelho.';
          else corpo = 'Restam **' + fmt(dados.restam) + '** de ' + fmt(dados.franquia) + ' neurons hoje (' + String(dados.percentual).replace('.', ',') + '% usado). ' +
            (dados.esgotaEm ? 'No ritmo das últimas horas, acaba por volta de **' + quando(dados.esgotaEm).txt + '**. ' : (dados.usados ? 'No ritmo atual dura até a renovação. ' : '')) +
            'Renova **' + ren.txt + '** (' + ren.falta + ').';
        }
        var LC = window.PaulusCotaLocal;
        if (LC) { var rs = LC.resumoAgora(); if (rs.hoje.total) corpo += '\n\nNeste aparelho hoje: ' + rs.hoje.ia + ' respostas da IA e ' + rs.hoje.local + ' no aparelho, sem gastar cota.'; }
        pintar(x.corpo, corpo + '\n\nO painel completo abre no botão de medidor do cabeçalho ou com /cota.');
        transcricao.push({ papel: 'Paulus', texto: corpo });
        rolar(true);
      };
      pintar(x.corpo, 'Consultando a cota…');
      buscar().then(pronto, pronto);
    }
    return { painel: painel, buscar: buscar, ehPergunta: ehPergunta, responder: responder, trilho: trilho, pintar: pintarPainel };
  })();
  // ------------------------------------------------------------ uso sem internet (aviso de estado e /refazer)
  // Quando a IA fica fora (sem internet ou sinal fraco), o Paulus responde pela base e guarda a pergunta como pendente (só nesta sessão).
  // Quando a IA volta, o console avisa e o /refazer pede de novo, com a IA, o que ficou só na base.
  (function () {
    if (!P.ia || !P.ia.aoMudar) return;
    var ofertado = false, antes = '';
    function refazer() {
      var n = P.ia.pendentes().length;
      if (!n) { aviso('Nenhuma pergunta esperando a IA.'); return; }
      var x = msgPaulus(); pintar(x.corpo, 'Refazendo ' + n + (n === 1 ? ' pergunta' : ' perguntas') + ' com a IA…'); rolar(true);
      P.ia.refazerPendentes().then(function (lista) {
        if (!lista.length) { pintar(x.corpo, 'A IA ainda não está disponível. Tente de novo quando a conexão voltar.'); return; }
        pintar(x.corpo, lista.length === 1 ? 'Aqui está a resposta com a IA:' : 'Aqui estão as ' + lista.length + ' respostas com a IA:');
        lista.forEach(function (it) {
          msgUsuario(it.pergunta);
          var y = msgPaulus(); pintar(y.corpo, it.resposta.texto);
          transcricao.push({ papel: 'Paulus', texto: it.resposta.texto });
        });
        rolar(true);
      }, function () { pintar(x.corpo, 'Não consegui refazer agora. Tente de novo em instantes.'); });
    }
    ATALHOS.push({ c: '/refazer', d: 'Refaz com a IA as perguntas que só a base respondeu enquanto ela estava fora', f: refazer });
    P.ia.aoMudar(function (e) {
      if (e.motivo === 'rede' && antes !== 'rede') aviso('Sem internet: respondo com a base de normas e com o que está no aparelho.');
      if (!e.motivo && antes === 'rede') aviso('Conexão de volta: a IA voltou a responder.');
      if (!e.motivo && e.pendentes > 0 && !ofertado) {
        ofertado = true;
        var x = msgPaulus();
        pintar(x.corpo, 'A IA voltou. ' + e.pendentes + (e.pendentes === 1 ? ' pergunta foi respondida' : ' perguntas foram respondidas') + ' só pela base enquanto eu estava sem ela. Digite **/refazer** para pedir de novo com a IA.');
        rolar(true);
      }
      if (!e.pendentes) ofertado = false;
      antes = e.motivo || '';
    });
  })();
  (function () {
    var bx = $('cq'); if (bx) bx.addEventListener('click', function (e) { e.stopPropagation(); cota.painel(); });
    ATALHOS.push({ c: '/cota', d: 'Cota da IA: quanto resta, quando acaba e quando renova', f: function () { cota.painel(true); } });
    P.registrarAcao({ id: 'painel-cota', titulo: 'Cota da IA', rotulos: ['cota', 'cota da ia', 'minha cota', 'cota do paulus', 'consumo da ia', 'franquia da ia'], nome: true, executar: function () { cota.painel(true); } });
    // Primeira leitura logo depois da abertura (alimenta o trilho lateral) e, depois, a cada 5 minutos com a aba à vista.
    setTimeout(function () { cota.buscar(); }, 2500);
    setInterval(function () { if (!document.hidden) cota.buscar(); }, 300000);
  })();

  // ------------------------------------------------------------ aparência (tema e tamanho do texto) e menu do cabeçalho no celular
  // Tudo fica só neste aparelho (localStorage). "Automático" segue o tema do sistema.
  var apn = null;
  function painelAparencia(abrir) {
    if (!apn) montarAparencia();
    var mostrar = typeof abrir === 'boolean' ? abrir : apn.hidden;
    if (mostrar && vp && !vp.hidden) painelVoz(false);
    apn.hidden = !mostrar;
    var b = $('ap'); if (b) { b.setAttribute('aria-expanded', String(mostrar)); b.classList.toggle('on', mostrar); }
    if (mostrar) { var s = apn.querySelector('[aria-checked="true"]'); if (s) s.focus(); }
  }
  var TEMAS = ['auto', 'escuro', 'claro'], TAMS = ['p', 'm', 'g', 'gg'];
  var mqClaro = window.matchMedia ? matchMedia('(prefers-color-scheme: light)') : null;
  var tema = lerLS('paulus.tema'); if (TEMAS.indexOf(tema) < 0) tema = 'auto';
  var tam = lerLS('paulus.tam'); if (TAMS.indexOf(tam) < 0) tam = 'm';
  function temaEfetivo() { return tema === 'auto' ? (mqClaro && mqClaro.matches ? 'claro' : 'escuro') : tema; }
  function aplicarAparencia() {
    var e = temaEfetivo();
    document.body.classList.toggle('claro', e === 'claro');
    document.documentElement.setAttribute('data-tam', tam);
    var mt = document.querySelector('meta[name="theme-color"]'); if (mt) mt.setAttribute('content', e === 'claro' ? '#f4f7f8' : '#0c1216');
    if (apn) Array.prototype.forEach.call(apn.querySelectorAll('[data-g]'), function (b) { var on = (b.getAttribute('data-g') === 'tema' ? tema : tam) === b.getAttribute('data-v'); b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
  }
  function montarAparencia() {
    apn = document.createElement('div'); apn.id = 'apn'; apn.hidden = true; apn.setAttribute('role', 'dialog'); apn.setAttribute('aria-label', 'Aparência');
    function el(tag, txt, pai, cls) { var e = document.createElement(tag); if (txt) e.textContent = txt; if (cls) e.className = cls; if (pai) pai.appendChild(e); return e; }
    el('h2', 'Aparência', apn);
    function grupo(titulo, id, itens, valorAtual, aoMudar) {
      el('p', titulo, apn, 'ag');
      var g = el('div', '', apn, 'seg'); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', titulo);
      itens.forEach(function (it) {
        var b = el('button', it[1], g); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('data-g', id); b.setAttribute('data-v', it[0]); if (it[2]) { b.setAttribute('aria-label', it[2]); b.title = it[2]; if (it[3]) b.style.fontSize = it[3]; }
        b.addEventListener('click', function () { aoMudar(it[0]); });
        b.addEventListener('keydown', function (ev) {
          var k = ev.key, ir = k === 'ArrowRight' || k === 'ArrowDown' ? 1 : k === 'ArrowLeft' || k === 'ArrowUp' ? -1 : 0; if (!ir) return;
          ev.preventDefault(); var bs = g.querySelectorAll('button'), i = Array.prototype.indexOf.call(bs, b), n = bs[(i + ir + bs.length) % bs.length]; n.focus(); n.click();
        });
      });
    }
    grupo('Tema', 'tema', [['auto', 'Automático', 'Seguir o tema do aparelho'], ['escuro', 'Escuro'], ['claro', 'Claro']], tema, function (v) { tema = v; gravarLS('paulus.tema', v); aplicarAparencia(); });
    grupo('Tamanho do texto', 'tam', [['p', 'A', 'Texto pequeno', '12px'], ['m', 'A', 'Texto médio', '15px'], ['g', 'A', 'Texto grande', '18px'], ['gg', 'A', 'Texto muito grande', '22px']], tam, function (v) { tam = v; gravarLS('paulus.tam', v); aplicarAparencia(); });
    el('p', 'Efeitos', apn, 'ag');
    var fx = el('button', '', apn, 'tg-fx'); fx.type = 'button'; fx.setAttribute('role', 'switch');
    var fxl = el('span', 'Modo foco (sem painéis nem animações de fundo)', fx), fxk = el('i', '', fx); fxk.setAttribute('aria-hidden', 'true');
    function marcarFx() { var on = document.body.classList.contains('foco'); fx.setAttribute('aria-checked', String(on)); }
    fx.addEventListener('click', function () { var b = $('fo'); if (b) b.click(); marcarFx(); });
    new MutationObserver(marcarFx).observe(document.body, { attributes: true, attributeFilter: ['class'] }); marcarFx();
    el('p', 'Fica só neste aparelho. Atalho do modo foco: Ctrl+Shift+F.', apn, 'vn');
    document.body.appendChild(apn);
    aplicarAparencia();
  }
  aplicarAparencia();
  if (mqClaro) { var mudouTema = function () { if (tema === 'auto') aplicarAparencia(); }; if (mqClaro.addEventListener) mqClaro.addEventListener('change', mudouTema); else if (mqClaro.addListener) mqClaro.addListener(mudouTema); }
  (function () {
    var bAp = $('ap'); if (bAp) bAp.addEventListener('click', function (e) { e.stopPropagation(); painelAparencia(); });
    document.addEventListener('click', function (e) { if (apn && !apn.hidden && !apn.contains(e.target) && !(bAp && bAp.contains(e.target))) painelAparencia(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && apn && !apn.hidden) { painelAparencia(false); if (bAp && bAp.offsetParent) bAp.focus(); } });
    // Tema pelo chat ("tema escuro", "modo claro", "tema automático"): muda e grava neste aparelho, igual ao toque no painel Aparência.
    function definirTema(v) { tema = v; gravarLS('paulus.tema', v); aplicarAparencia(); return 'Tema ' + (v === 'auto' ? 'automático' : v) + '.'; }
    if (P.registrarAcao) {
      P.registrarAcao({ id: 'tema-escuro', nome: true, titulo: 'Tema escuro', rotulos: ['tema escuro', 'modo escuro', 'ativar tema escuro', 'ativar modo escuro', 'colocar tema escuro', 'deixar escuro', 'fundo escuro'], executar: function () { return definirTema('escuro'); } });
      P.registrarAcao({ id: 'tema-claro', nome: true, titulo: 'Tema claro', rotulos: ['tema claro', 'modo claro', 'ativar tema claro', 'ativar modo claro', 'colocar tema claro', 'deixar claro', 'fundo claro'], executar: function () { return definirTema('claro'); } });
      P.registrarAcao({ id: 'tema-auto', nome: true, titulo: 'Tema automático', rotulos: ['tema automatico', 'tema do aparelho', 'modo automatico', 'tema auto', 'seguir o tema do aparelho'], executar: function () { return definirTema('auto'); } });
    }
    P.registrarAcao && P.registrarAcao({ id: 'painel-estado', titulo: 'Estado do Paulus', rotulos: ['estado do paulus', 'estado do app', 'diagnóstico', 'diagnostico', 'por que está lento', 'por que esta lento'], nome: true, executar: function () { if (window.PaulusEstado) window.PaulusEstado.abrir(); } });
    P.registrarAcao && P.registrarAcao({ id: 'autoavaliacao', titulo: 'Autoavaliação e autoconserto', rotulos: ['autoavaliacao', 'autoconserto', 'se avalie', 'se autoavalie', 'se conserte', 'se autoconserte', 'faca uma autoavaliacao', 'verifique voce mesmo', 'teste voce mesmo'], nome: true, executar: function () { if (window.PaulusEstado && window.PaulusSaude) { window.PaulusEstado.abrir(); window.PaulusSaude.executar(); } else aviso('A autoavaliação ainda não carregou. Tente de novo em instantes.'); } });
    P.registrarAcao && P.registrarAcao({ id: 'painel-aparencia', titulo: 'Aparência', rotulos: ['aparencia', 'aparência', 'tema', 'tamanho do texto'], nome: true, executar: function () { painelAparencia(true); } });
  })();

  // Celular: só "nova conversa", "modo voz" e "mais" ficam no cabeçalho; o resto vai para um menu (os mesmos botões, mudados de lugar).
  (function () {
    var MN = $('mn'), hrx = document.querySelector('.hr'); if (!MN || !hrx || !window.matchMedia) return;
    var menu = document.createElement('div'); menu.id = 'mnp'; menu.hidden = true; menu.setAttribute('role', 'group'); menu.setAttribute('aria-label', 'Mais opções'); document.body.appendChild(menu);
    // Grupos da barra (do mais "de sistema" ao mais "de tela"): desligar sempre primeiro. Cada botão é o mesmo de sempre, só muda de lugar.
    var GRUPOS = [
      { t: 'Conta', ids: ['sair', 'ins'] },
      { t: 'Conversa', ids: ['nv', 'ex', 'jv', 'vz', 'vc'] },
      { t: 'Ferramentas', ids: ['rb', 'pd', 'gf', 'mr', 'nt', 'lvb'] },
      { t: 'Meu dia a dia', ids: ['ap2', 'dp', 'mu', 'vd', 'sx', 'cq'] },
      { t: 'Tela', ids: ['fo', 'ap', 'es'] }
    ], FICA = { nv: 1, jv: 1 }, ROT = { ins: 'Instalar o app', sair: 'Sair da conta', ex: 'Salvar a conversa', rb: 'Relatórios locais (sem IA)', pd: 'Central de PDF', gf: 'Gráficos', mr: 'Mapa e rotas', fo: 'Modo foco', cq: 'Cota da IA', sx: 'Meus sistemas', lvb: 'Livros (EPUB e PDF)', ap2: 'Meu apartamento', dp: 'Minhas despesas', mu: 'Música', vd: 'Vídeos', nt: 'Anotações e compras', ap: 'Aparência', es: 'Estado do Paulus', vc: 'Escolher a voz', vz: 'Ler respostas em voz alta' };
    var mm = matchMedia('(max-width:640px)');
    // Um contêiner por grupo na barra (.hg) e um por grupo no menu do celular (.mg, com título). Grupo sem botão visível some por CSS.
    var noDock = {}, noMenu = {};
    GRUPOS.forEach(function (g) {
      var d = document.createElement('div'); d.className = 'hg'; d.setAttribute('role', 'group'); d.setAttribute('aria-label', g.t); hrx.insertBefore(d, MN); noDock[g.t] = d;
      var m = document.createElement('div'); m.className = 'mg'; m.setAttribute('role', 'group'); m.setAttribute('aria-label', g.t);
      var t = document.createElement('div'); t.className = 'mgt'; t.setAttribute('aria-hidden', 'true'); t.textContent = g.t; m.appendChild(t); menu.appendChild(m); noMenu[g.t] = m;
    });
    function fecharMenu() { menu.hidden = true; MN.setAttribute('aria-expanded', 'false'); MN.classList.remove('on'); }
    function ajustar() {
      var cel = mm.matches; MN.hidden = !cel;
      GRUPOS.forEach(function (g) {
        g.ids.forEach(function (id) {
          var b = $(id); if (!b) return;
          if (cel && !FICA[id]) { b.setAttribute('data-r', ROT[id]); noMenu[g.t].appendChild(b); } else { b.removeAttribute('data-r'); noDock[g.t].appendChild(b); }
        });
      });
      if (!cel) fecharMenu();
    }
    // Teclado (computador): setas, Home e End andam entre os botões da barra; Tab sai dela.
    hrx.setAttribute('role', 'toolbar'); hrx.setAttribute('aria-orientation', 'horizontal');
    hrx.addEventListener('keydown', function (e) {
      var k = e.key; if (k !== 'ArrowRight' && k !== 'ArrowLeft' && k !== 'Home' && k !== 'End') return;
      var l = Array.prototype.filter.call(hrx.querySelectorAll('button'), function (x) { return !x.hidden && x.offsetParent !== null; }); if (!l.length) return;
      var i = l.indexOf(document.activeElement); if (i < 0) return;
      var j = k === 'Home' ? 0 : k === 'End' ? l.length - 1 : (i + (k === 'ArrowRight' ? 1 : -1) + l.length) % l.length;
      e.preventDefault(); l[j].focus();
    });
    MN.addEventListener('click', function (e) {
      e.stopPropagation(); var abrir = menu.hidden; menu.hidden = !abrir; MN.setAttribute('aria-expanded', String(abrir)); MN.classList.toggle('on', abrir);
      if (abrir) { var p = menu.querySelector('button:not([hidden])'); if (p) p.focus(); }
    });
    menu.addEventListener('click', function () { setTimeout(fecharMenu, 0); }, true);
    document.addEventListener('click', function (e) { if (!menu.hidden && !menu.contains(e.target) && !MN.contains(e.target)) fecharMenu(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) { fecharMenu(); MN.focus(); } });
    if (mm.addEventListener) mm.addEventListener('change', ajustar); else if (mm.addListener) mm.addListener(ajustar);
    ajustar();
  })();

  // Celular: painéis viram folhas na parte de baixo. Toque no fundo escuro fecha; o botão "voltar" do Android fecha a folha em vez de sair do app.
  (function () {
    var scrim = $('scrim'); if (!scrim || !window.matchMedia) return;
    var IDS = ['mnp', 'apn', 'sxp', 'cqp', 'vp', 'nt-p'], CLS = ['.dp-pn', '.cl-pn'], mm = matchMedia('(max-width:700px)'), toque = matchMedia('(pointer:coarse)'), marcado = false, agenda = 0;
    // Despesas (.dp-pn) e Clima (.cl-pn) criam o painel depois, por isso são achados pela classe a cada checagem.
    function abertos() { return IDS.map($).concat(CLS.map(function (c) { return document.querySelector(c); })).filter(function (e) { return e && !e.hidden; }); }
    function fechar() { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); abertos().forEach(function (e) { if (!e.hidden) e.hidden = true; }); }
    function atualizar() {
      agenda = 0; var n = abertos().length, tem = (mm.matches || toque.matches) && n > 0; scrim.classList.toggle('on', mm.matches && n > 0);
      try {
        if (tem && !marcado) { history.pushState({ paulusFolha: 1 }, ''); marcado = true; }
        else if (!tem && marcado) { marcado = false; if (history.state && history.state.paulusFolha) history.back(); }
      } catch (_) { /* sem histórico: só perde o botão voltar */ }
    }
    new MutationObserver(function () { if (!agenda) agenda = requestAnimationFrame(atualizar); }).observe(document.body, { attributes: true, attributeFilter: ['hidden'], subtree: true, childList: true });
    scrim.addEventListener('click', fechar);
    window.addEventListener('popstate', function () { if (marcado) { marcado = false; fechar(); } });
  })();

  // modo foco: esconde painéis e efeitos de fundo; a escolha fica neste aparelho
  (function () {
    var bt = $('fo'); if (!bt) return;
    function aplicar(on) { document.body.classList.toggle('foco', on); bt.setAttribute('aria-pressed', on ? 'true' : 'false'); gravarLS('paulus.foco', on ? '1' : '0'); }
    bt.addEventListener('click', function () { aplicar(!document.body.classList.contains('foco')); });
    document.addEventListener('keydown', function (e) { if (e.ctrlKey && e.shiftKey && (e.key === 'F' || e.key === 'f')) { e.preventDefault(); bt.click(); } });
    if (lerLS('paulus.foco') === '1') aplicar(true);
  })();
  $('nv').addEventListener('click', nova);
  $('ex').addEventListener('click', exportar);

  var instalar = null, ins = $('ins');
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); instalar = e; ins.hidden = false; });
  ins.addEventListener('click', function () { if (!instalar) return; instalar.prompt(); instalar = null; ins.hidden = true; });
  window.addEventListener('appinstalled', function () { ins.hidden = true; });
  // iPhone/iPad (Safari) não oferece o botão de instalar: mostra o botão e explica o caminho do menu Compartilhar.
  (function () {
    var ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var instalado = navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
    if (!ios || instalado) return;
    ins.hidden = false;
    ins.addEventListener('click', function () { if (!instalar) aviso('No iPhone: toque em Compartilhar (o quadrado com a seta) e depois em Adicionar à Tela de Início.'); });
  })();
  // Texto compartilhado de outro app (Compartilhar → Paulus, com o app instalado no Android): vai para a caixa de pergunta, sem enviar.
  (function () {
    var u; try { u = new URL(location.href); } catch (e) { return; }
    var partes = ['title', 'text', 'url'].map(function (k) { return (u.searchParams.get(k) || '').trim(); }).filter(Boolean);
    if (!partes.length) return;
    ['title', 'text', 'url'].forEach(function (k) { u.searchParams.delete(k); });
    try { history.replaceState(null, '', u.pathname + (u.search || '') + u.hash); } catch (e) { /* segue */ }
    q.value = partes.filter(function (p, i) { return partes.indexOf(p) === i; }).join('\n').slice(0, 6000);
    q.dispatchEvent(new Event('input', { bubbles: true }));
    setTimeout(function () { q.focus(); try { q.setSelectionRange(0, 0); } catch (e) { /* segue */ } aviso('Texto recebido. Escreva o que quer fazer com ele, por exemplo "corrija a ortografia e a gramática:".'); }, 400);
  })();

  var rel = $('hr');
  function relogio() { var d = new Date(); rel.textContent = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); }
  relogio(); setInterval(relogio, 30000);

  // PWA: registra o service worker e mantém o app atualizado sozinho (mesmo comportamento do Anona).
  //  - ao voltar para o app (aba ou janela visível) e de tempos em tempos, confere se há versão nova;
  //  - versão nova que assume o controle recarrega a página, mas NUNCA por cima de texto que a pessoa está digitando
  //    (nesse caso espera e tenta de novo; o texto digitado não se perde).
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    try {
      var haviaControle = !!navigator.serviceWorker.controller;
      var recarregarPendente = false, recarregando = false;
      var textoEmEdicao = function () {
        var campos = document.querySelectorAll('textarea, input[type=text], input[type=password], input[type=email], input[type=search]');
        for (var i = 0; i < campos.length; i++) { if (campos[i].value && String(campos[i].value).trim()) return true; }
        return false;
      };
      var recarregarSePuder = function () {
        if (!recarregarPendente || recarregando) return;
        if (textoEmEdicao()) return; // tenta de novo na próxima volta ao app
        recarregando = true; location.reload();
      };
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (!haviaControle) { haviaControle = true; return; } // primeira instalação: nada a recarregar
        recarregarPendente = true; recarregarSePuder();
      });
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        if (reg.waiting) { try { reg.waiting.postMessage('SKIP_WAITING'); } catch (e) { /* segue */ } }
        var conferir = function () { try { reg.update().catch(function () {}); } catch (e) { /* sem rede */ } recarregarSePuder(); };
        document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') conferir(); });
        setInterval(conferir, 10 * 60 * 1000);
        // Arquivos pesados para uso sem internet (base de normas, corretor, OCR, mapa): guardados um a um, só depois que o app já está em uso
        // e fora da economia de dados; assim a abertura e o celular não competem com ~25 MB de download.
        setTimeout(function () {
          try {
            var cx = navigator.connection;
            if (document.hidden || (cx && cx.saveData)) return;
            var sw = reg.active || navigator.serviceWorker.controller;
            if (sw) sw.postMessage('PREAQUECER');
          } catch (e) { /* segue */ }
        }, 20000);
      }).catch(function () {});
    } catch (e) { /* segue */ }
  }

  // ------------------------------------------------------------ entrada
  function autoAltura() { q.style.height = 'auto'; q.style.height = Math.min(q.scrollHeight, 160) + 'px'; ajustarBarra(); }
  // Aviso enquanto digita: usa o mesmo detector que barra o envio à IA (nada sai do aparelho).
  var pv = $('pv'), tPii = 0;
  function dicaPessoal() {
    clearTimeout(tPii);
    tPii = setTimeout(function () {
      if (!pv) return;
      var tem = false, v = q.value;
      try { tem = v.length > 4 && !!(P.temDadoPessoal && P.temDadoPessoal(v)) && !(P.detectarCrise && P.detectarCrise(v)) && !(/(?:pistas|dicas)\s*:?\s*1\s*[.)]/i.test(v) && /\bcasas?\b/i.test(v)); } catch (e) { tem = false; }
      if (tem && !pv.firstChild) { pv.appendChild(ico('aviso')); pv.appendChild(h('span', { text: 'Parece haver nome, documento, telefone ou endereço de pessoa atendida. Para a IA, tire antes: pedidos com esses dados são barrados.' })); ajustarBarra(); }
      else if (!tem && pv.firstChild) { pv.textContent = ''; ajustarBarra(); }
    }, 220);
  }
  q.addEventListener('input', function () { autoAltura(); selSl = 0; abrirSl(); if (nucleo) nucleo.impulso(); dicaPessoal(); if (nucleo && nucleo.digitando) nucleo.digitando(); });
  q.addEventListener('keydown', function (e) {
    // seta para cima com o campo vazio: traz a última pergunta para editar
    if (sl.hidden && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && !e.shiftKey && hist.length && (!q.value || hiHist >= 0)) {
      if (e.key === 'ArrowUp') { if (hiHist < 0) hiHist = hist.length - 1; else if (hiHist > 0) hiHist--; }
      else { if (hiHist < 0) return; hiHist++; }
      e.preventDefault();
      if (hiHist >= hist.length) { hiHist = -1; q.value = ''; } else q.value = hist[hiHist];
      autoAltura(); return;
    }
    if (!sl.hidden) {
      if (e.key === 'ArrowDown') { e.preventDefault(); selSl = (selSl + 1) % listaSl.length; abrirSl(); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); selSl = (selSl - 1 + listaSl.length) % listaSl.length; abrirSl(); return; }
      if (e.key === 'Tab' || e.key === 'Enter') { e.preventDefault(); rodarAtalho(listaSl[selSl]); return; }
      if (e.key === 'Escape') { sl.hidden = true; return; }
    }
    if (e.key === 'ArrowUp' && !q.value && sl.hidden) {
      for (var i = transcricao.length - 1; i >= 0; i--) if (transcricao[i].papel === 'Você') { e.preventDefault(); q.value = transcricao[i].texto; autoAltura(); break; }
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!ocupado) enviar(); else enfileirar(); }
  });
  go.addEventListener('click', function () { if (ocupado) parar(); else enviar(); });
  $('at').addEventListener('click', function () { $('fi').click(); });
  $('fi').addEventListener('change', function (e) { adicionar(e.target.files); e.target.value = ''; });
  q.addEventListener('paste', function (e) { var f = e.clipboardData && e.clipboardData.files; if (f && f.length) { e.preventDefault(); adicionar(f); } });

  var drop = $('drop'), nivel = 0;
  window.addEventListener('dragenter', function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) { nivel++; drop.style.display = 'flex'; } });
  window.addEventListener('dragleave', function () { nivel = Math.max(0, nivel - 1); if (!nivel) drop.style.display = 'none'; });
  window.addEventListener('dragover', function (e) { e.preventDefault(); });
  window.addEventListener('drop', function (e) { e.preventDefault(); nivel = 0; drop.style.display = 'none'; if (e.dataTransfer) adicionar(e.dataTransfer.files); });

  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'N' || e.key === 'n')) { e.preventDefault(); nova(); }
    else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); q.focus(); }
    else if (e.key === 'Escape' && ocupado) parar();
    else if (e.key === '/' && document.activeElement !== q && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); q.focus(); q.value = '/'; abrirSl(); }
  });
  document.addEventListener('click', function (e) { if (!sl.contains(e.target) && e.target !== q) sl.hidden = true; });

  log.addEventListener('scroll', function () { dn.hidden = perto(); if (dn.hidden) dn.textContent = '↓ Ir para o fim'; });
  dn.addEventListener('click', function () { log.scrollTop = log.scrollHeight; dn.hidden = true; dn.textContent = '↓ Ir para o fim'; });
  // exemplos que giram no campo vazio: ensinam o que o Paulus faz sem ocupar a tela
  var EXEMPLOS = ['Pergunte ao Paulus ou digite /', 'quanto é 15% de 1200?', 'traçar rota saindo daqui: CAPS II', 'corrija a ortografia e a gramática: …', 'qual a diferença entre PAIF e PAEFI?', 'quando a cota da IA renova?'], iEx = 0;
  setInterval(function () { if (!q.value && !ocupado && document.activeElement !== q) { iEx = (iEx + 1) % EXEMPLOS.length; q.placeholder = EXEMPLOS[iEx]; } }, 7000);
  window.addEventListener('resize', function () { ajustarBarra(); if (document.activeElement && document.activeElement.id === 'q') rolar(true); });

  // ------------------------------------------------------------ telemetria (números reais da sessão, nada inventado)
  var tele = { msgs: 0, local: 0, ia: 0, lat: [], ini: Date.now(), ultima: '--' };
  function pr(id, txt, cls) { var e = $(id); if (!e) return; if (e.textContent !== String(txt)) e.textContent = txt; if (cls != null) e.className = cls; }
  function tempoTxt(ms) { return ms < 1000 ? Math.round(ms) + ' ms' : (ms / 1000).toFixed(1) + ' s'; }
  function telemetria() {
    var s = Math.floor((Date.now() - tele.ini) / 1000), z = function (n) { return ('0' + n).slice(-2); };
    pr('ts', s >= 3600 ? Math.floor(s / 3600) + ':' + z(Math.floor(s / 60) % 60) + ':' + z(s % 60) : z(Math.floor(s / 60)) + ':' + z(s % 60));
    pr('tm', tele.msgs); pr('tl', tele.local); pr('tia', tele.ia); pr('tu', tele.ultima);
  }
  function sparkline() {
    var sp = $('spk'); if (!sp) return;
    var dados = tele.lat.slice(-18), max = 1; dados.forEach(function (d) { if (d.ms > max) max = d.ms; });
    sp.textContent = '';
    for (var i = 0; i < 18 - dados.length; i++) sp.appendChild(h('i', { style: 'height:3px;opacity:.25' }));
    dados.forEach(function (d) { sp.appendChild(h('i', { class: d.local ? 'l' : '', style: 'height:' + Math.max(3, Math.round(d.ms / max * 40)) + 'px', title: tempoTxt(d.ms) })); });
    pr('tmax', dados.length ? 'MÁX ' + tempoTxt(max) : '--');
  }
  function ultimaResp(r, ms) {
    var viaIA = r.tipo === 'ia' && !r.deMemoria, fs = (r.fontes || []).filter(function (f) { return f && (f.documento || f.norma); });
    pr('ut', KIND[r.tipo] || 'IA', r.tipo === 'erro' || r.tipo === 'crise' ? 'er' : ''); pr('uo', r.tipo === 'erro' ? '--' : viaIA ? 'IA REMOTA' : 'NO APARELHO', r.tipo === 'erro' ? '' : viaIA ? 'av' : 'ok');
    pr('um', tempoTxt(ms)); pr('uf', fs.length); pr('uc', String((r.texto || '').length) + ' car.');
    var ul = $('fts'); if (!ul) return; ul.textContent = '';
    fs.slice(0, 4).forEach(function (f) { ul.appendChild(h('li', { text: [f.documento || f.norma, f.referencia].filter(Boolean).join(' · '), title: [f.documento, f.norma, f.ano, f.referencia].filter(Boolean).join(' · ') })); });
  }
  function registrar(r, ms) {
    ultimaResp(r, ms);
    tele.msgs++;
    if (r.tipo !== 'erro') {
      var viaIA = r.tipo === 'ia' && !r.deMemoria;
      if (viaIA) tele.ia++; else tele.local++;
      tele.lat.push({ ms: ms, local: !viaIA });
      tele.ultima = (KIND[r.tipo] || 'IA') + ' · ' + tempoTxt(ms);
    }
    telemetria(); sparkline();
  }
  function sistemas() {
    var on = navigator.onLine !== false;
    document.body.classList.toggle('off', !on);
    pr('kr', on ? 'ONLINE' : 'OFFLINE', on ? 'ok' : 'er');
    pr('ki', !ENDPOINT ? 'SÓ LOCAL' : on ? 'ONLINE' : 'OFFLINE', !ENDPOINT ? 'av' : on ? 'ok' : 'er');
  }
  sistemas(); window.addEventListener('online', sistemas); window.addEventListener('offline', sistemas);
  telemetria(); sparkline(); setInterval(function () { if (!document.hidden) telemetria(); }, 1000);
  if (location.protocol !== 'file:' && window.fetch) {
    try { fetch('versao.json', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) { if (j && j.versao) pr('kb', 'v' + j.versao + (j.build ? ' · ' + String(j.build).slice(0, 6) : '')); }).catch(function () { pr('kb', 'LOCAL'); }); } catch (e) { pr('kb', 'LOCAL'); }
  } else pr('kb', 'LOCAL');

  // ------------------------------------------------------------ núcleo (reator em arco no cabeçalho)
  // Estados: idle (respira), busy (âmbar, gira rápido, varredura), listen (verde, barras), speak (barras de voz), erro (vermelho, treme).
  function criarNucleo(cv) {
    var ctx = cv.getContext('2d'), W = 0, H = 0, est = 'idle', estT = 0, amp = 0.05, imp = 0, px = 0, py = 0, ax = 0, ay = 0, img = new Image(), imgOk = false, i, hov = 0, hovAlvo = 0, giro = 0, giroVel = 0, ondas = [], arrasta = false, ultX = 0, incl = 0, dig = 0, wink = 0, sono = 0, ultAtiv = 0, ultPonteiro = 0, ultQ = 0, custo = 0, baixa = false, dprMax = 2, capa = null;
    var COR = { idle: [55, 230, 255], busy: [255, 179, 71], listen: [110, 231, 168], speak: [143, 244, 255], erro: [255, 107, 94] };
    var AMP = { idle: 0.05, busy: 0.3, listen: 0.62, speak: 0.8, erro: 0.1 }, VEL = { idle: 1, busy: 3.4, listen: 1.7, speak: 2, erro: 0.4 };
    var cur = COR.idle.slice();
    img.onload = function () { imgOk = true; if (reduzido) quadro(performance.now()); };
    img.onerror = function () { if (img.src.indexOf('icon-1024') >= 0) img.src = 'icon-512.png'; };
    img.src = 'icon-1024.webp';
    // retrato em alta (1024 px) com redução em etapas: nítido em qualquer tamanho de tela, sem serrilhado (cai para 512 px se faltar)
    var mip = null, mipW = 0, dprQ = 1;
    function fonte(alvo) {
      var base = img.naturalWidth || 512, w = Math.max(96, Math.round(alvo));
      if (w >= base * 0.75) return img;
      if (mip && Math.abs(mipW - w) < w * 0.12) return mip;
      var src = img, sw = base, c, x;
      while (sw / 2 > w) { var h2 = Math.round(sw / 2); c = document.createElement('canvas'); c.width = c.height = h2; x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, h2, h2); src = c; sw = h2; }
      c = document.createElement('canvas'); c.width = c.height = w; x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, w, w);
      mip = c; mipW = w; return c;
    }
    function tam() { var r = cv.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, dprMax); W = r.width; H = r.height; dprQ = d; cv.width = Math.round(W * d); cv.height = Math.round(H * d); ctx.setTransform(d, 0, 0, d, 0, 0); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; }
    function rgb(a) { return Math.round(cur[0]) + ',' + Math.round(cur[1]) + ',' + Math.round(cur[2]) + ',' + a; }
    function arco(cx, cy, r, ini, tm, lw, al, dash, cap) {
      ctx.beginPath(); ctx.setLineDash(dash || []); ctx.lineCap = cap || 'butt'; ctx.lineWidth = lw; ctx.strokeStyle = 'rgba(' + rgb(al) + ')'; ctx.arc(cx, cy, r, ini, ini + tm); ctx.stroke(); ctx.setLineDash([]);
    }
    // ---- rosto animado: tudo é desenhado POR CIMA do retrato, em coordenadas da imagem (512 x 512) ----
    // Piscar natural (às vezes duplo), olhar que segue o ponteiro, boca que fala, olho ciborgue que muda com o estado e fone que acende.
    var humor = '', humorFim = 0, humorIni = 0, piscaIni = 0, piscaDur = 0, proxPisca = 0, piscaDupla = false, boca = 0, gazeX = 0, gazeY = 0, sacX = 0, sacY = 0, proxSac = 0, olho = [55, 230, 255];
    function circ(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); }
    function amendoa(c1, c2) { ctx.beginPath(); ctx.moveTo(175, 247); ctx.quadraticCurveTo(200, c1, 225, 246); ctx.quadraticCurveTo(200, c2, 175, 247); ctx.closePath(); }
    function piscar(now) {
      if (reduzido) return 0;
      if (!proxPisca) proxPisca = now + 1400 + Math.random() * 1800;
      if (!piscaDur && now >= proxPisca) { piscaIni = now; piscaDur = est === 'erro' ? 380 : 170 + Math.random() * 50; piscaDupla = Math.random() < 0.22; }
      if (!piscaDur) return 0;
      var p = (now - piscaIni) / piscaDur;
      if (p >= 1 || now - piscaIni > 1500) {
        if (piscaDupla && p < 3) { piscaDupla = false; piscaIni = now + 90; piscaDur = 150; return 0; }
        piscaDur = 0; proxPisca = now + (est === 'busy' ? 3800 : 2200) + Math.random() * 3800; return 0;
      }
      return p < 0 ? 0 : Math.sin(p * 3.1416);
    }
    function olhoNatural(pisca, ox, oy, dil) {
      ctx.save(); amendoa(227.5, 269.5); ctx.clip();
      var gs = ctx.createLinearGradient(0, 232, 0, 262); gs.addColorStop(0, '#c9bdb6'); gs.addColorStop(0.3, '#f3eeea'); gs.addColorStop(1, '#e6dcd6');
      ctx.fillStyle = gs; ctx.fillRect(170, 225, 62, 48);
      var ix = 202.5 + ox, iy = 248 + oy, gi = ctx.createRadialGradient(ix, iy + 1, 2, ix, iy, 15.8);
      gi.addColorStop(0, '#1b100a'); gi.addColorStop(0.5, '#3d2312'); gi.addColorStop(0.85, '#6e4524'); gi.addColorStop(1, '#2a160a');
      ctx.fillStyle = gi; circ(ix, iy, 15.8); ctx.fill();
      ctx.fillStyle = '#050303'; circ(ix + ox * 0.15, iy + 2 + oy * 0.15, 7.7 * dil); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.96)'; circ(ix + 8, iy - 4.2, 3.4); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.3)'; circ(ix - 8.4, iy - 4.6, 2.4); ctx.fill();
      var sh = ctx.createLinearGradient(0, 234, 0, 247); sh.addColorStop(0, 'rgba(25,8,4,.55)'); sh.addColorStop(1, 'rgba(25,8,4,0)');
      ctx.fillStyle = sh; ctx.fillRect(170, 232, 62, 16);
      ctx.restore();
      if (pisca > 0.03) {
        var yc = 227.5 + (272 - 227.5) * Math.min(1, pisca * 1.04);
        ctx.save(); amendoa(224.5, 272); ctx.clip();
        ctx.beginPath(); ctx.moveTo(170, 247); ctx.quadraticCurveTo(200, yc, 230, 247); ctx.lineTo(230, 215); ctx.lineTo(170, 215); ctx.closePath();
        var gl = ctx.createLinearGradient(0, 226, 0, 268); gl.addColorStop(0, '#d9855a'); gl.addColorStop(0.5, '#e8985f'); gl.addColorStop(1, '#eca064');
        ctx.fillStyle = gl; ctx.fill();
        ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(28,10,6,.92)'; ctx.beginPath(); ctx.moveTo(173, 247); ctx.quadraticCurveTo(200, yc, 227, 247); ctx.stroke();
        ctx.restore();
      }
    }
    // boca: a mandíbula desce (a parte de baixo do sorriso é redesenhada mais baixo) e o vão fica escuro, com a língua aparecendo
    function bocaFalando(d, img0) {
      if (d < 0.35) return;
      var S = (img0.naturalWidth || img0.width) / 512;
      ctx.save(); ctx.beginPath(); ctx.ellipse(254, 356, 54, 30, 0, 0, 6.2832); ctx.clip();
      ctx.drawImage(img0, 196 * S, 337 * S, 120 * S, 46 * S, 196, 337 + d, 120, 46);
      ctx.restore();
      ctx.save(); ctx.beginPath(); ctx.ellipse(254, 337 + d * 0.5, 40, Math.max(0.5, d * 0.62 + 0.8), 0, 0, 6.2832); ctx.clip();
      var gb = ctx.createLinearGradient(0, 336, 0, 337 + d); gb.addColorStop(0, '#3a0d12'); gb.addColorStop(1, '#6b1a22');
      ctx.fillStyle = gb; ctx.fillRect(210, 334, 90, d + 6);
      ctx.fillStyle = 'rgba(205,92,96,.9)'; ctx.beginPath(); ctx.ellipse(254, 338 + d, 20, Math.max(0.6, d * 0.42), 0, 0, 6.2832); ctx.fill();
      ctx.restore();
    }
    // olho ciborgue: recolore a lente conforme o estado e desenha anéis, retículo e brilho do núcleo
    function olhoCiborgue(t, now, gx0, gy0, cor, ativo) {
      var cx0 = 311, cy0 = 259, R0 = 29, dist = Math.abs(cor[0] - 55) + Math.abs(cor[1] - 230) + Math.abs(cor[2] - 255), mix = Math.min(1, dist / 160);
      var pulso = 0.5 + 0.5 * Math.sin(t * (est === 'busy' ? 9 : 2.2)), fl = est === 'erro' ? (Math.sin(now / 37) > 0.35 ? 0.35 : 1) : 1;
      ctx.save(); circ(cx0, cy0, R0 + 1.5); ctx.clip();
      if (mix > 0.02) { ctx.globalCompositeOperation = 'color'; ctx.fillStyle = 'rgba(' + rgb(0.9 * mix) + ')'; ctx.fillRect(cx0 - 34, cy0 - 34, 68, 68); }
      ctx.globalCompositeOperation = 'lighter';
      var ox = gx0 * 4, oy = gy0 * 3.2;
      var gl = ctx.createRadialGradient(cx0 + ox, cy0 + oy, 0, cx0 + ox, cy0 + oy, R0);
      gl.addColorStop(0, 'rgba(255,255,255,' + (0.5 * fl) + ')'); gl.addColorStop(0.18, 'rgba(' + rgb(0.55 * fl + pulso * 0.15) + ')'); gl.addColorStop(1, 'rgba(' + rgb(0) + ')');
      ctx.fillStyle = gl; ctx.fillRect(cx0 - R0, cy0 - R0, R0 * 2, R0 * 2);
      ctx.lineCap = 'round';
      // anéis segmentados girando em sentidos opostos
      var sp = est === 'busy' ? 3.2 : est === 'listen' ? 1.4 : est === 'speak' ? 1.8 : 0.6;
      for (var k = 0; k < 3; k++) {
        ctx.beginPath(); ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(' + rgb(0.85 * fl) + ')'; ctx.arc(cx0, cy0, 22, t * sp + k * 2.0944, t * sp + k * 2.0944 + 1.0); ctx.stroke();
      }
      ctx.beginPath(); ctx.lineWidth = 1; ctx.setLineDash([2, 3.4]); ctx.strokeStyle = 'rgba(' + rgb(0.6 * fl) + ')'; ctx.arc(cx0, cy0, 16.5, -t * sp * 1.3, -t * sp * 1.3 + 6.2832); ctx.stroke(); ctx.setLineDash([]);
      // retículo que acompanha o olhar
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(' + rgb(0.7 * fl) + ')';
      ctx.beginPath(); ctx.moveTo(cx0 + ox - 9, cy0 + oy); ctx.lineTo(cx0 + ox - 4, cy0 + oy); ctx.moveTo(cx0 + ox + 4, cy0 + oy); ctx.lineTo(cx0 + ox + 9, cy0 + oy);
      ctx.moveTo(cx0 + ox, cy0 + oy - 9); ctx.lineTo(cx0 + ox, cy0 + oy - 4); ctx.moveTo(cx0 + ox, cy0 + oy + 4); ctx.lineTo(cx0 + ox, cy0 + oy + 9); ctx.stroke();
      // núcleo brilhante: dilata ao falar/ouvir
      var rc = 3.4 + pulso * 1.2 + amp * 4.5 + imp * 3; ctx.fillStyle = 'rgba(255,255,255,' + (0.9 * fl) + ')'; circ(cx0 + ox, cy0 + oy, rc); ctx.fill();
      if (est === 'busy') { // varredura vertical
        var sy = cy0 - R0 + ((t * 1.2) % 1) * R0 * 2; var gs = ctx.createLinearGradient(0, sy - 8, 0, sy + 1); gs.addColorStop(0, 'rgba(' + rgb(0) + ')'); gs.addColorStop(1, 'rgba(' + rgb(0.7) + ')'); ctx.fillStyle = gs; ctx.fillRect(cx0 - R0, sy - 8, R0 * 2, 9);
      }
      if (est === 'listen' || est === 'speak') { // ondas saindo do núcleo
        for (k = 0; k < 2; k++) { var ph = ((t * (est === 'listen' ? 0.9 : 1.4)) + k * 0.5) % 1; ctx.beginPath(); ctx.lineWidth = 1.2 * (1 - ph); ctx.strokeStyle = 'rgba(' + rgb(0.8 * (1 - ph)) + ')'; ctx.arc(cx0 + ox, cy0 + oy, 4 + ph * 22, 0, 6.2832); ctx.stroke(); }
      }
      ctx.restore();
      // halo de luz sobre o rosto ao redor do olho
      var hl = ctx.createRadialGradient(cx0, cy0, R0, cx0, cy0, 56); hl.addColorStop(0, 'rgba(' + rgb(0.22 + 0.1 * pulso + amp * 0.18) + ')'); hl.addColorStop(1, 'rgba(' + rgb(0) + ')');
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = hl; ctx.fillRect(cx0 - 60, cy0 - 60, 120, 120); ctx.restore();
    }
    // fone de ouvido: faixa e concha acendem; o microfone pisca quando está ouvindo
    function fone(t) {
      var pulso = 0.5 + 0.5 * Math.sin(t * (est === 'busy' ? 7 : 2.6));
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var g1 = ctx.createRadialGradient(404, 275, 0, 404, 275, 22); g1.addColorStop(0, 'rgba(' + rgb(0.5 + 0.3 * pulso + amp * 0.3) + ')'); g1.addColorStop(1, 'rgba(' + rgb(0) + ')');
      ctx.fillStyle = g1; ctx.fillRect(380, 250, 50, 50);
      var g2 = ctx.createRadialGradient(379, 236, 0, 379, 236, 30); g2.addColorStop(0, 'rgba(' + rgb(0.22 + 0.14 * pulso) + ')'); g2.addColorStop(1, 'rgba(' + rgb(0) + ')');
      ctx.fillStyle = g2; ctx.fillRect(350, 205, 60, 64);
      var on = est === 'listen' ? 0.55 + 0.45 * Math.sin(t * 9) : est === 'idle' ? 0.35 + 0.25 * pulso : 0.7;
      var g3 = ctx.createRadialGradient(375, 303, 0, 375, 303, 10); g3.addColorStop(0, 'rgba(' + (est === 'listen' ? '160,255,200,' + on : rgb(on)) + ')'); g3.addColorStop(1, 'rgba(' + rgb(0) + ')');
      ctx.fillStyle = g3; ctx.fillRect(362, 290, 26, 26);
      ctx.restore();
    }
    function quadro(now) {
      if (!W) return;
      var t = reduzido ? 2 : now / 1000, R = Math.min(W, H) / 2 - 1, cx = W / 2, cy = H / 2, alvo = COR[est] || COR.idle, vel = VEL[est] || 1;
      for (i = 0; i < 3; i++) cur[i] += (alvo[i] - cur[i]) * 0.12;
      amp += ((AMP[est] || 0.05) - amp) * 0.1; imp *= 0.94;
      if (!ultAtiv) ultAtiv = now;
      sono += ((!reduzido && est === 'idle' && now - ultAtiv > 45000 ? 0.62 : 0) - sono) * 0.02;   // parado há 45 s: cochila (pálpebras pesadas); qualquer toque acorda
      var tr = est === 'erro' ? Math.sin((now - estT) / 28) * Math.max(0, 1 - (now - estT) / 600) * R * 0.05 : 0;
      cx += tr;
      var pulso = 0.5 + 0.5 * Math.sin(t * (est === 'busy' ? 8 : 2)), Ri = R * 0.56 * (1 + 0.02 * pulso + imp * 0.06 + hov * 0.07); px += (ax - px) * 0.12; py += (ay - py) * 0.12; hov += (hovAlvo - hov) * 0.12; giro += giroVel; giroVel *= 0.96;
      ctx.clearRect(0, 0, W, H);
      var g = ctx.createRadialGradient(cx, cy, Ri * 0.5, cx, cy, R * 1.02);
      g.addColorStop(0, 'rgba(' + rgb(0.42 + 0.2 * pulso + imp * 0.3) + ')'); g.addColorStop(0.55, 'rgba(' + rgb(0.1) + ')'); g.addColorStop(1, 'rgba(' + rgb(0) + ')');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // varredura de radar (pensando/ouvindo): cone que gira atrás dos anéis
      if (ctx.createConicGradient && (est === 'busy' || est === 'listen')) {
        var cg = ctx.createConicGradient(t * (est === 'busy' ? 5 : 2.4), cx, cy);
        cg.addColorStop(0, 'rgba(' + rgb(0) + ')'); cg.addColorStop(0.8, 'rgba(' + rgb(0) + ')'); cg.addColorStop(1, 'rgba(' + rgb(est === 'busy' ? 0.42 : 0.3) + ')');
        ctx.beginPath(); ctx.arc(cx, cy, R * 0.88, 0, 6.2832); ctx.fillStyle = cg; ctx.fill();
      }
      // régua de marcas
      var N = 60, a, r1 = R * 0.9, longa;
      for (i = 0; i < N; i++) {
        a = i / N * 6.2832 + t * 0.14 * vel + giro * 0.6; longa = i % 5 === 0;
        ctx.beginPath(); ctx.lineWidth = longa ? 1.5 : 0.9; ctx.strokeStyle = 'rgba(' + rgb(longa ? 0.8 : 0.32) + ')';
        ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.lineTo(cx + Math.cos(a) * (r1 + R * (longa ? 0.1 : 0.05)), cy + Math.sin(a) * (r1 + R * (longa ? 0.1 : 0.05))); ctx.stroke();
      }
      var lw = Math.max(1.4, R * 0.045);
      for (i = 0; i < 3; i++) arco(cx, cy, R * 0.8, -t * 0.8 * vel - giro + i * 2.0944, 1.2, lw, 0.85 + hov * 0.15);
      arco(cx, cy, R * 0.7, t * 0.5 * vel, 6.2832, 1, 0.4, [R * 0.12, R * 0.07]);
      if (est === 'busy') { for (i = 0; i < 6; i++) arco(cx, cy, R * 0.7, t * 4.2 - i * 0.09, 0.09, lw * 1.2, 0.9 - i * 0.14, null, 'round'); }
      // anéis finos em sentidos opostos e um satélite com rastro (o "reator" do filme)
      for (i = 0; i < 2; i++) arco(cx, cy, R * 0.95, t * 0.35 * vel + giro * 1.4 + i * 3.1416, 0.75, Math.max(1, lw * 0.5), 0.5 + hov * 0.3);
      arco(cx, cy, R * 0.65, -t * 0.9 * vel, 6.2832, 0.8, 0.3, [2, R * 0.05]);
      for (i = 0; i < 6; i++) arco(cx, cy, R * 0.86, t * 1.3 * vel - i * 0.1, 0.1, lw * 0.9, 0.95 - i * 0.15, null, 'round');
      // barras radiais (voz): amplitude do estado
      var NB = 40, barras = est === 'idle' ? 0.35 : 1;
      for (i = 0; i < NB; i++) {
        a = i / NB * 6.2832 - 1.5708;
        var ruido = 0.5 + 0.5 * Math.sin(t * (6 + vel) + i * 0.9 + Math.sin(t * 2.3 + i * 0.5) * 2), len = R * (0.025 + amp * 0.2 * ruido * barras), b0 = Ri + R * 0.05;
        ctx.beginPath(); ctx.lineWidth = Math.max(1.2, R * 0.032); ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(' + rgb(0.35 + 0.5 * ruido) + ')';
        ctx.moveTo(cx + Math.cos(a) * b0, cy + Math.sin(a) * b0); ctx.lineTo(cx + Math.cos(a) * (b0 + len), cy + Math.sin(a) * (b0 + len)); ctx.stroke();
      }
      ctx.lineCap = 'butt';
      // ondas de choque (toque/clique): anéis que se expandem e somem
      for (i = ondas.length - 1; i >= 0; i--) {
        var ag = (now - ondas[i]) / 900;
        if (ag >= 1) { ondas.splice(i, 1); continue; }
        ctx.beginPath(); ctx.arc(cx, cy, Ri + (R * 1.25 - Ri) * ag, 0, 6.2832); ctx.lineWidth = Math.max(1, 3 * (1 - ag)); ctx.strokeStyle = 'rgba(' + rgb(0.8 * (1 - ag)) + ')'; ctx.stroke();
      }
      // rosto (retrato do app) dentro do vidro, agora vivo: respira, inclina, pisca, olha, fala
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, Ri, 0, 6.2832); ctx.clip();
      if (imgOk) {
        var ts = Ri * 2.04 * (1 + hov * 0.07 + 0.008 * Math.sin(t * 1.6)), k = ts / 512, pisca = piscar(now), spk = est === 'speak' && !reduzido, lendo = !reduzido && now - dig < 1600, wk = wink ? (now - wink) / 650 : 2;
        if (wk >= 0 && wk < 1) pisca = Math.max(pisca, Math.sin(wk * 3.1416)); else if (wk >= 1) wink = 0;
        if (sono > 0.03) pisca = Math.max(pisca, sono + 0.04 * Math.sin(t * 0.9));
        // humor passageiro (reações às respostas): alegre = olhos meio fechados de sorriso, pupila maior e cabeça inclinada; curioso = olha para cima e para o lado, pupila grande
        var hm = humor && now < humorFim ? humor : '';
        if (hm === 'alegre') pisca = Math.max(pisca, 0.3 + 0.05 * Math.sin(t * 6));
        else if (hm === 'orgulhoso') pisca = Math.max(pisca, 0.26 + 0.03 * Math.sin(t * 4));   // olhos de sorriso, queixo para cima
        else if (hm === 'concentrado') pisca = Math.max(pisca, 0.16);   // olhar estreito de quem confere conta
        else if (hm === 'surpreso' && now - humorIni < 260) pisca = 0;   // olhos bem abertos de susto bom
        // olhar: segue o ponteiro; pensando, olha para cima e para o lado; pequenos movimentos rápidos (sacadas) dão vida
        if (!reduzido && now > proxSac) { sacX = (Math.random() - 0.5) * 0.5; sacY = (Math.random() - 0.5) * 0.35; proxSac = now + 700 + Math.random() * 1900; }
        // digitando: o olhar desce até a caixa de texto e vai e volta, como quem lê o que você escreve
        var alvoGx = sono > 0.1 ? 0 : hm === 'curioso' ? -0.55 : hm === 'concentrado' ? 0.3 : hm === 'surpreso' ? 0 : hm === 'orgulhoso' ? 0.15 : est === 'busy' ? 0.75 : est === 'erro' ? 0 : lendo ? Math.sin(t * 2.4) * 0.45 : Math.max(-1, Math.min(1, ax * 2.6)) + sacX * 0.4, alvoGy = sono > 0.1 ? 0.5 : hm === 'curioso' ? -0.45 : hm === 'concentrado' ? 0.4 : hm === 'surpreso' ? -0.15 : hm === 'orgulhoso' ? -0.1 : est === 'busy' ? -0.8 : est === 'erro' ? 0.3 : lendo ? 0.85 : Math.max(-1, Math.min(1, ay * 2.6)) + sacY * 0.4;
        gazeX += (Math.max(-1, Math.min(1, alvoGx)) - gazeX) * 0.2; gazeY += (Math.max(-1, Math.min(1, alvoGy)) - gazeY) * 0.2;
        // boca: ao falar a mandíbula acompanha a sílaba; cada fronteira de palavra da voz (impulso) abre um pouco mais
        var alvoBoca = spk ? (0.25 + 0.75 * Math.abs(Math.sin(t * 9.2) * (0.6 + 0.4 * Math.sin(t * 3.1 + 1)))) * 6.5 * (0.6 + amp * 0.5) : 0;
        boca += (alvoBoca + imp * 3.5 - boca) * 0.42;
        var alvoIncl = hm === 'curioso' ? 0.09 : hm === 'alegre' ? -0.045 : hm === 'orgulhoso' ? -0.07 : hm === 'concentrado' ? 0.035 : hm === 'surpreso' ? -0.02 : est === 'busy' ? 0.07 : est === 'listen' ? -0.035 : lendo ? 0.03 : 0, tre = est === 'erro' ? Math.sin((now - estT) / 45) * Math.max(0, 1 - (now - estT) / 700) * 0.09 : 0;
        incl += (alvoIncl - incl) * 0.07;
        var bob = reduzido ? 0 : Math.sin(t * 1.4) * Ri * 0.012 + (spk ? -Math.abs(Math.sin(t * 9.2)) * Ri * 0.012 * amp : 0);
        // o rosto acompanha o ponteiro: desloca, inclina um pouco (skew) e aproxima no hover
        ctx.save(); ctx.translate(cx + px * Ri * 0.2, cy + py * Ri * 0.17 + bob); ctx.rotate(px * 0.05 + incl + tre + (reduzido ? 0 : 0.012 * Math.sin(t * 0.8))); ctx.transform(1, py * 0.05, px * 0.05, 1, 0, 0);
        ctx.scale(k, k); ctx.translate(-256, -256);
        var fnt = fonte(R * 0.56 * 2.04 * 1.15 * dprQ);
        ctx.drawImage(fnt, 0, 0, 512, 512);
        if (boca > 0.35) bocaFalando(boca, fnt);
        olhoNatural(pisca, gazeX * 5.2, gazeY * 3, est === 'busy' ? 1.18 : est === 'erro' ? 0.8 : hm === 'curioso' ? 1.24 : hm === 'surpreso' ? 1.38 : hm === 'concentrado' ? 0.84 : hm === 'orgulhoso' ? 1.14 : hm === 'alegre' ? 1.12 : 1 + imp * 0.22 + hov * 0.1);
        for (i = 0; i < 3; i++) olho[i] = cur[i];
        olhoCiborgue(t, now, gazeX, gazeY, olho, est !== 'idle');
        fone(t);
        ctx.restore();
        if (est !== 'idle') { ctx.fillStyle = 'rgba(' + rgb(est === 'erro' ? 0.22 : 0.07) + ')'; ctx.fillRect(cx - Ri, cy - Ri, Ri * 2, Ri * 2); }
        var per = est === 'busy' ? 1.1 : 3.6, ph = ((t / per) % 1.3) - 0.15, sy = cy - Ri + ph * Ri * 2;
        ctx.globalCompositeOperation = 'lighter';
        var gs = ctx.createLinearGradient(0, sy - Ri * 0.5, 0, sy + 1); gs.addColorStop(0, 'rgba(' + rgb(0) + ')'); gs.addColorStop(1, 'rgba(' + rgb(est === 'busy' ? 0.4 : 0.16) + ')');
        ctx.fillStyle = gs; ctx.fillRect(cx - Ri, sy - Ri * 0.5, Ri * 2, Ri * 0.5 + 1);
        ctx.globalCompositeOperation = 'source-over';
        // reflexo de vidro por cima (brilho fixo no alto à esquerda)
        var rf = ctx.createLinearGradient(cx - Ri, cy - Ri, cx - Ri * 0.2, cy - Ri * 0.2); rf.addColorStop(0, 'rgba(255,255,255,.2)'); rf.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = rf; ctx.beginPath(); ctx.ellipse(cx - Ri * 0.42, cy - Ri * 0.62, Ri * 0.5, Ri * 0.2, -0.6, 0, 6.2832); ctx.fill();
      } else { ctx.fillStyle = 'rgba(' + rgb(0.9) + ')'; ctx.beginPath(); ctx.arc(cx, cy, Ri * 0.3 * (1 + 0.15 * pulso), 0, 6.2832); ctx.fill(); }
      ctx.restore();
      ctx.beginPath(); ctx.arc(cx, cy, Ri, 0, 6.2832); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(' + rgb(0.85) + ')'; ctx.stroke();
    }
    // Laço econômico (bateria do celular): não desenha com a aba escondida nem com o painel de anotações por cima;
    // parado (sem toque, sem fala) usa 30 quadros/s; se o aparelho for lento, baixa a nitidez e fica em 30 quadros/s.
    function laco(now) {
      requestAnimationFrame(laco);
      if (document.hidden) return;
      if (!capa) capa = document.getElementById('np');
      if (capa && !capa.hidden) return;
      var parado = est === 'idle' && hov < 0.02 && imp < 0.02 && !ondas.length && Math.abs(giroVel) < 0.002;
      if ((parado || baixa) && now - ultQ < 30) return;
      ultQ = now;
      var t0 = performance.now(); quadro(now); custo += (performance.now() - t0 - custo) * 0.05;
      if (!baixa && custo > 11 && now > 4000) { baixa = true; dprMax = 1; tam(); }   // quadro caro demais: nitidez 1x
    }
    tam(); window.addEventListener('resize', function () { tam(); if (reduzido) quadro(performance.now()); });
    if (typeof ResizeObserver !== 'undefined') { try { new ResizeObserver(function () { tam(); if (reduzido) quadro(performance.now()); }).observe(cv); } catch (e) { /* segue */ } }
    if (reduzido) quadro(performance.now()); else requestAnimationFrame(laco);
    return { estado: function (e) { est = e; estT = performance.now(); if (reduzido) quadro(estT); }, impulso: function () { imp = 1; ultAtiv = performance.now(); ondas.push(performance.now()); }, hover: function (v) { hovAlvo = v ? 1 : 0; }, girar: function (dv) { giroVel = Math.max(-0.5, Math.min(0.5, giroVel + dv)); }, digitando: function () { dig = ultAtiv = performance.now(); }, dormindo: function () { return sono > 0.25; },
      humor: function (h, ms) { if (reduzido) return; humor = h; humorIni = performance.now(); humorFim = performance.now() + (ms || 1500); ultAtiv = performance.now(); },
      festa: function () { var n = performance.now(); ultAtiv = n; imp = 1; ondas.push(n); if (reduzido) return; setTimeout(function () { ondas.push(performance.now()); }, 150); setTimeout(function () { ondas.push(performance.now()); }, 300); giroVel = Math.min(0.5, giroVel + 0.3); humor = 'alegre'; humorFim = n + 1700; },
      inclinar: function (x, y) { if (performance.now() - ultPonteiro > 3000) { ax = Math.max(-1, Math.min(1, x)); ay = Math.max(-1, Math.min(1, y)); } }, piscadela: function () { if (!reduzido) wink = performance.now(); }, olhar: function (x, y) { ultPonteiro = performance.now(); ax = Math.max(-1, Math.min(1, x)); ay = Math.max(-1, Math.min(1, y)); } };
  }
  var cvCore = $('core');
  if (cvCore && cvCore.getContext) {
    nucleo = criarNucleo(cvCore);
    var FALAS = ['Pois não.', 'Estou aqui.', 'Diga o destino ou a pergunta.', 'Todos os sistemas operacionais.', 'Quer traçar uma rota?', 'Pode falar.', 'Ouvindo.'], ifala = 0, tfala = 0, bolha = null, arrastando = false, ultX = 0;
    function falar(txt, ms) {
      if (!bolha) { bolha = document.createElement('div'); bolha.id = 'fala'; bolha.setAttribute('role', 'status'); document.body.appendChild(bolha); }
      var r = cvCore.getBoundingClientRect();
      bolha.textContent = txt; bolha.style.left = Math.round(r.left + r.width / 2) + 'px'; bolha.style.top = Math.round(r.bottom + 6) + 'px'; bolha.classList.add('on');
      clearTimeout(tfala); tfala = setTimeout(function () { bolha.classList.remove('on'); }, ms || Math.max(2400, Math.min(7000, 1200 + String(txt).length * 55)));
    }
    cvCore.setAttribute('role', 'button'); cvCore.setAttribute('tabindex', '0'); cvCore.setAttribute('aria-label', 'Paulus: toque para cumprimentar; segure para ligar ou desligar as dicas');
    function saudacao() {
      var dt = new Date(), md = (dt.getMonth() + 1) * 100 + dt.getDate();
      if (md === 1225) return 'Feliz Natal! Pois não?';
      if (md === 101) return 'Feliz Ano Novo! Pois não?';
      if (md === 827) return 'Feliz Dia do Psicólogo! Pois não?';
      if (md === 709) return 'Parabéns, Boa Vista! Pois não?';
      var h = dt.getHours(); return (h < 5 ? 'Boa madrugada' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite') + '. Pois não?'; }
    function vibra(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (_) { /* sem vibração */ } }
    var primeiraFala = true, tEspera = 0, nEspera = 0;
    // resposta demorando: depois de 8 s ocupado, o mascote avisa que segue trabalhando (uma vez por espera, e só com a tela visível)
    var estadoOrig = nucleo.estado;
    nucleo.estado = function (e) {
      estadoOrig(e); clearTimeout(tEspera);
      if (e === 'busy') tEspera = setTimeout(function () { if (estadoAtual === 'busy' && mascoteVisivel()) falar(['Ainda trabalhando nisso…', 'Quase lá. Conferindo os detalhes…', 'Tabelas grandes levam um instante.'][nEspera++ % 3], 3200); }, 8000);
    };
    function tocar() {
      var dormia = nucleo.dormindo && nucleo.dormindo();
      nucleo.impulso(); nucleo.piscadela(); bip(660, 990, 0.1, 0.04); vibra(10);
      falar(dormia ? 'Ah! Estava cochilando. Pois não?' : primeiraFala ? saudacao() : FALAS[ifala++ % FALAS.length]); primeiraFala = false;
    }
    // inclinar o celular move o olhar do mascote (Android; no iPhone exigiria permissão, então fica de fora). O ponteiro/dedo tem prioridade.
    if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission !== 'function' && !reduzido) {
      var ultTilt = 0;
      window.addEventListener('deviceorientation', function (e) {
        var n = performance.now(); if (n - ultTilt < 90 || e.gamma == null || e.beta == null) return; ultTilt = n;
        nucleo.inclinar(Math.max(-1, Math.min(1, e.gamma / 40)) * 0.45, Math.max(-1, Math.min(1, (e.beta - 55) / 40)) * 0.35);
      }, { passive: true });
    }
    cvCore.addEventListener('pointerenter', function () { nucleo.hover(true); });
    cvCore.addEventListener('pointerleave', function () { nucleo.hover(false); arrastando = false; });
    cvCore.addEventListener('focus', function () { nucleo.hover(true); }); cvCore.addEventListener('blur', function () { nucleo.hover(false); });
    cvCore.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tocar(); } });
    cvCore.addEventListener('pointerdown', function (e) { arrastando = true; ultX = e.clientX; try { cvCore.setPointerCapture(e.pointerId); } catch (x) { /* segue */ } tocar(); });
    cvCore.addEventListener('pointerup', function () { arrastando = false; });
    // arrastar de lado gira os anéis (com inércia)
    cvCore.addEventListener('pointermove', function (e) { if (arrastando) { nucleo.girar((e.clientX - ultX) * 0.004); ultX = e.clientX; } });
    cvCore.addEventListener('dblclick', function () { nucleo.girar(0.45); nucleo.impulso(); falar('Varredura completa.'); });
    // ---- personalidade: reações às respostas, dicas ocasionais, toques repetidos, pressão longa e boas-vindas de volta ----
    // Tudo é só visual e de texto: não lê a conversa, não guarda nada além do botão de dicas (paulus.dicas) e nunca fala em resposta de socorro.
    var tapsRec = [], ultReacao = 0, ultDica = 0, ultUso = Date.now(), pressTimer = 0, pressX = 0, pressY = 0, iDica = Math.floor(Math.random() * 6), saiuEm = 0;
    var DICAS = [
      'Sabia? Faço tabela-verdade sem IA e sem gastar cota. Peça: tabela-verdade de p → q.',
      'Quer testar um argumento? Escreva: p → q, q ⊢ p.',
      'Pergunte: quanto é 15% de 1.200? Eu calculo aqui mesmo.',
      'Posso contar prazos: 30 dias úteis a partir de 02/12/2026.',
      'Para revisar um texto, peça: corrija a ortografia e a gramática: e cole o texto.',
      'Posso gerar um QR Code: gerar qr code de um link.',
      'Toque no clima no topo ou digite: previsão do tempo. Eu mostro a previsão de onde você está.',
      'Digite dados cas, rma cas ou registro diário cas e eu abro o sistema do CAS.',
      'Anexe uma planilha e peça: gráfico de barras por bairro. Eu desenho aqui.',
      'Tabela grande? Anexe e pergunte: quantos por bairro. Eu conto aqui, sem enviar.'
    ];
    function escolher(l) { return l[Math.floor(Math.random() * l.length)]; }
    function dicasOn() { try { return localStorage.getItem('paulus.dicas') !== '0'; } catch (e) { return true; } }
    function mascoteVisivel() { var b = document.body.classList; return !document.hidden && !b.contains('foco') && !b.contains('boot'); }
    function dizer(txt) { var n = Date.now(); if (n - ultReacao < 15000 || !mascoteVisivel()) return; ultReacao = n; falar(txt); }
    reagirMascote = function (r) {
      if (!nucleo || !r) return;
      var tp = r.tipo;
      if (tp === 'crise' || tp === 'erro' || tp === 'sem_resposta' || tp === 'pens') return;
      // assuntos pesados (violência, suicídio, agressão, clínica): o mascote fica quieto e sério, sem humor nem fala
      if (tp === 'violencia' || tp === 'suicidio' || tp === 'agressao' || tp === 'clinica') return;
      if (tp === 'cota') { nucleo.humor('curioso', 2200); nucleo.impulso(); if (r.texto) dizer(r.texto); return; }
      if (tp === 'clima') { nucleo.humor('curioso', 1800); nucleo.impulso(); if (r.texto) dizer(r.texto); return; }
      if (tp === 'tabela-grande') { nucleo.humor('surpreso', 1800); nucleo.impulso(); dizer('Que tabela grande! ' + Number(r.linhas || 0).toLocaleString('pt-BR') + ' linhas. Conto tudo aqui, sem enviar nada.'); return; }
      if (tp === 'voto-bom') { nucleo.festa(); falar('Obrigado! Fico feliz que ajudou.'); return; }
      if (tp === 'voto-ruim') { nucleo.humor('curioso', 1800); falar('Entendi. Reformule a pergunta que eu tento de novo.'); return; }
      ultUso = Date.now();
      if (tp === 'logica') { nucleo.humor('curioso', 1700); dizer(escolher(['Conferi por tabela-verdade, linha por linha.', 'Lógica feita aqui, sem gastar cota.', 'Testei todas as combinações possíveis.'])); }
      else if (tp === 'calculo' || tp === 'matematica') { nucleo.humor('alegre', 1300); dizer('Conta feita aqui, sem gastar cota.'); }
      else if (tp === 'psicometria') { nucleo.humor('alegre', 1300); dizer('Análise feita neste aparelho: a base não sai daqui.'); }
      else if (tp === 'bloqueio') { nucleo.humor('curioso', 1500); dizer('Segurei o envio: tem dado pessoal no texto.'); }
      else if (tp === 'grafico') { nucleo.humor('orgulhoso', 1800); dizer(escolher(['Gráfico desenhado aqui, sem gastar cota.', 'Pronto! Dá para baixar em SVG ou PNG.'])); }
      else if (tp === 'tabela' || tp === 'consulta') { nucleo.humor('concentrado', 1600); dizer('Contei direto na tabela: nada saiu do aparelho.'); }
      else if (tp === 'pdf') { nucleo.humor('concentrado', 1400); dizer('PDF trabalhado neste aparelho.'); }
      else if (tp === 'rota') { nucleo.humor('orgulhoso', 1500); dizer('Rota traçada. Boa viagem!'); }
      else if (tp === 'acao') nucleo.humor('alegre', 1000);
      else if (tp === 'saudacao') nucleo.humor('alegre', 1200);
      else nucleo.humor('alegre', 900);
    };
    window.addEventListener('paulus:clima', function (e) { var d = e && e.detail; if (reagirMascote && d && d.aviso) reagirMascote({ tipo: 'clima', texto: d.aviso }); });
    ['pointerdown', 'keydown'].forEach(function (ev) { window.addEventListener(ev, function () { ultUso = Date.now(); }, { passive: true, capture: true }); });
    cvCore.addEventListener('pointerdown', function (e) {
      var n = Date.now(); tapsRec = tapsRec.filter(function (t0) { return n - t0 < 1800; }); tapsRec.push(n);
      if (tapsRec.length === 6) { nucleo.girar(0.5); falar('Calma, calma! Vou ficar tonto.'); }
      else if (tapsRec.length === 12) { nucleo.festa(); falar('Ok, ok, você venceu!'); tapsRec = []; }
      pressX = e.clientX; pressY = e.clientY; clearTimeout(pressTimer);
      pressTimer = setTimeout(function () { var liga = !dicasOn(); try { localStorage.setItem('paulus.dicas', liga ? '1' : '0'); } catch (x) { /* sem armazenamento */ } vibra(25); nucleo.impulso(); falar(liga ? 'Dicas ligadas.' : 'Dicas desligadas. Segure de novo para ligar.'); }, 700);
    });
    cvCore.addEventListener('pointermove', function (e) { if (Math.abs(e.clientX - pressX) > 8 || Math.abs(e.clientY - pressY) > 8) clearTimeout(pressTimer); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { cvCore.addEventListener(ev, function () { clearTimeout(pressTimer); }); });
    // dica de vez em quando, só com o app parado: sem texto digitado, sem painel aberto, no máximo uma a cada 7 minutos
    setInterval(function () {
      var n = Date.now(), np = document.getElementById('np');
      if (!dicasOn() || !mascoteVisivel() || estadoAtual !== 'idle' || q.value || (np && !np.hidden)) return;
      if (n - ultUso < 90000 || n - ultDica < 420000) return;
      ultDica = n; ultReacao = n; nucleo.impulso(); nucleo.humor('curioso', 1800); falar(DICAS[iDica++ % DICAS.length], 6500);
    }, 20000);
    // voltou depois de um tempo longe
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { saiuEm = Date.now(); return; }
      if (saiuEm && Date.now() - saiuEm > 600000) { nucleo.festa(); nucleo.piscadela(); dizer('Que bom te ver de volta.'); }
      saiuEm = 0; ultUso = Date.now();
    });
    window.addEventListener('pointermove', function (e) { var r = cvCore.getBoundingClientRect(); nucleo.olhar((e.clientX - (r.left + r.width / 2)) / (window.innerWidth * 0.5), (e.clientY - (r.top + r.height / 2)) / (window.innerHeight * 0.5)); }, { passive: true });
  }

  // ------------------------------------------------------------ fundo (grade, partículas e varredura; discreto)
  function criarFundo(cv) {
    var ctx = cv.getContext('2d'), W = 0, H = 0, parts = [], ult = 0, i, j;
    function tam() {
      var d = Math.min(window.devicePixelRatio || 1, 1.5); W = window.innerWidth; H = window.innerHeight; cv.width = Math.round(W * d); cv.height = Math.round(H * d); ctx.setTransform(d, 0, 0, d, 0, 0);
      var n = Math.max(22, Math.min(64, Math.round(W * H / 26000))); if (leve) n = Math.min(n, 24); parts = [];
      for (i = 0; i < n; i++) parts.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - 0.5) * 0.18, vy: (Math.random() - 0.5) * 0.18, s: 0.6 + Math.random() * 1.1 });
    }
    function quadro(now) {
      var busy = estadoAtual === 'busy', c = busy ? '255,179,71' : '55,230,255', t = now / 1000, vel = busy ? 3 : 1;
      ctx.clearRect(0, 0, W, H);
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(55,230,255,0.045)'; ctx.beginPath();
      for (i = 0; i < W; i += 56) { ctx.moveTo(i + 0.5, 0); ctx.lineTo(i + 0.5, H); }
      for (j = 0; j < H; j += 56) { ctx.moveTo(0, j + 0.5); ctx.lineTo(W, j + 0.5); }
      ctx.stroke();
      // anéis grandes e régua giratória ao centro da tela (mapa de HUD, bem discreto)
      var S = Math.min(W, H), bx = W / 2, by = H * 0.5, rot = t * 0.02 * vel, k, ang, tl;
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(' + c + ',0.06)';
      ctx.beginPath(); ctx.arc(bx, by, S * 0.34, 0, 6.2832); ctx.stroke();
      ctx.setLineDash([3, 9]); ctx.beginPath(); ctx.arc(bx, by, S * 0.46, rot * 6, rot * 6 + 6.2832); ctx.stroke(); ctx.setLineDash([]);
      for (k = 0; k < (leve ? 0 : 120); k++) {
        ang = k / 120 * 6.2832 - rot * 2; tl = k % 10 === 0 ? 11 : 4;
        ctx.beginPath(); ctx.strokeStyle = 'rgba(' + c + ',' + (k % 10 === 0 ? 0.16 : 0.07) + ')';
        ctx.moveTo(bx + Math.cos(ang) * S * 0.58, by + Math.sin(ang) * S * 0.58); ctx.lineTo(bx + Math.cos(ang) * (S * 0.58 + tl), by + Math.sin(ang) * (S * 0.58 + tl)); ctx.stroke();
      }
      for (i = 0; i < parts.length; i++) {
        var p = parts[i];
        if (!reduzido) { p.x += p.vx * vel; p.y += p.vy * vel; if (p.x < -10) p.x = W + 10; else if (p.x > W + 10) p.x = -10; if (p.y < -10) p.y = H + 10; else if (p.y > H + 10) p.y = -10; }
        for (j = i + 1; j < (leve ? 0 : parts.length); j++) {
          var o = parts[j], dx = p.x - o.x, dy = p.y - o.y, d2 = dx * dx + dy * dy;
          if (d2 < 14000) { ctx.beginPath(); ctx.lineWidth = 0.7; ctx.strokeStyle = 'rgba(' + c + ',' + (0.16 * (1 - d2 / 14000)) + ')'; ctx.moveTo(p.x, p.y); ctx.lineTo(o.x, o.y); ctx.stroke(); }
        }
        ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, 6.2832); ctx.fillStyle = 'rgba(' + c + ',0.45)'; ctx.fill();
      }
      var sy = ((t * 0.07 * vel) % 1.3 - 0.15) * H, gs = ctx.createLinearGradient(0, sy - 90, 0, sy + 1);
      gs.addColorStop(0, 'rgba(' + c + ',0)'); gs.addColorStop(1, 'rgba(' + c + ',0.07)'); ctx.fillStyle = gs; ctx.fillRect(0, sy - 90, W, 91);
      ctx.fillStyle = 'rgba(' + c + ',0.2)'; ctx.fillRect(0, sy, W, 1);
    }
    // Celular / aparelho modesto: menos partículas, sem a régua de 120 marcas e sem ligações entre partículas, ~20 quadros/s.
    // Aba escondida ou painel de tela cheia por cima (#np): não desenha nada.
    var leve = (window.matchMedia && matchMedia('(hover: none) and (pointer: coarse)').matches) || (navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
    var capaFundo = null;
    function laco(now) {
      requestAnimationFrame(laco);
      if (document.hidden) return;
      if (!capaFundo) capaFundo = document.getElementById('np');
      if (capaFundo && !capaFundo.hidden) return;
      if (now - ult > (leve ? 50 : 33)) { ult = now; quadro(now); }
    }
    tam(); window.addEventListener('resize', tam);
    if (reduzido) quadro(performance.now()); else requestAnimationFrame(laco);
  }
  var cvBg = $('bgc'); if (cvBg && cvBg.getContext && !reduzido) criarFundo(cvBg);

  // ------------------------------------------------------------ boot (uma vez por sessão do navegador)
  function iniciarBoot() {
    var el = $('boot'), visto = null;
    try { visto = sessionStorage.getItem('paulus.boot'); sessionStorage.setItem('paulus.boot', '1'); } catch (e) { /* sem armazenamento: roda de novo */ }
    if (!el || reduzido || visto) return;
    var on = navigator.onLine !== false, linhas = [
      ['NÚCLEO', 'OK'], ['FILTRO DE DADOS PESSOAIS', 'ATIVO'], ['DETECTOR DE SOCORRO', 'ATIVO'], ['IA REMOTA', !ENDPOINT ? 'SÓ LOCAL' : on ? 'ONLINE' : 'OFFLINE']
    ];
    el.textContent = '';
    var bx = h('div', { class: 'bx' }, [h('b', { text: 'PAULUS_IA' })]);
    linhas.forEach(function (l, i) { var s = h('span', { style: 'animation-delay:' + (0.15 + i * 0.22) + 's' }, [l[0] + ' ', h('i', { text: l[1] })]); bx.appendChild(s); });
    bx.appendChild(h('div', { class: 'bb', style: '--bt:1.2s' }));
    el.appendChild(bx); el.hidden = false; document.body.classList.add('boot');
    setTimeout(function () { el.classList.add('fim'); document.body.classList.remove('boot'); }, 1400);
    setTimeout(function () { el.hidden = true; el.textContent = ''; }, 2050);
  }
  if (window.innerWidth < 430) q.placeholder = 'Pergunte…';
  if (lerLS('paulus.som') === '1') { somLigado = true; var ks0 = $('ksom'); if (ks0) { ks0.textContent = 'LIGADO'; ks0.className = 'ok'; } }
  if (N) N.init({ confirmar: function (t) { return confirm(t); }, ditar: function () { modoNota = true; aviso('Fale os itens. Eu anoto.'); ouvir(); } });
  boasVindas(); retomarPesquisa(); ajustarBarra(); estadoUI('idle'); q.focus();
  iniciarBoot();
})();

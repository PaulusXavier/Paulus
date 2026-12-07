/* Paulus — Vídeos: reprodutor de vídeo para celular, tablet e computador (botão #vd no cabeçalho).
 *
 * Abre vários arquivos (lista de reprodução), toca o que o navegador do aparelho consegue decodificar (MP4, WebM, MOV, 3GP, muitos MKV...),
 * e quando o contêiner falha tenta de novo com outros tipos MIME antes de avisar. Gestos de toque (toque duplo avança/volta 10 s,
 * deslizar muda posição, brilho e volume), velocidade, ajuste de imagem, legendas (.srt, .vtt, .ass), faixa de áudio, picture-in-picture,
 * tela cheia com giro para paisagem, tela sempre ligada e continuar de onde parou. Tudo no aparelho: nada passa pelo Worker, pela IA nem pela rede.
 * Todo texto entra por textContent, nunca como HTML. ES5 de propósito. Veja docs/VIDEOS.md. */
(function () {
  'use strict';

  var CHAVE = 'paulus_video_v1';
  var EXT = /\.(mp4|m4v|mkv|webm|mov|3gp|3g2|avi|wmv|flv|ts|m2ts|mts|mpe?g|ogv|vob|divx|rmvb|asf)$/i;
  var MIMES = ['', 'video/mp4', 'video/webm', 'video/x-matroska', 'video/quicktime'];

  // ================================================================ puros (testados)
  function z(n) { return (n < 10 ? '0' : '') + n; }
  function tempo(s) {
    s = Math.floor(+s);
    if (!isFinite(s) || s < 0) return '0:00';
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return h ? h + ':' + z(m) + ':' + z(x) : m + ':' + z(x);
  }
  function ehVideo(f) {
    if (!f) return false;
    var t = String(f.type || '');
    return t.indexOf('video/') === 0 || EXT.test(String(f.name || ''));
  }
  function chave(f) { return String((f && f.name) || '') + '|' + ((f && f.size) || 0); }
  function srt2vtt(s) { return 'WEBVTT\n\n' + String(s || '').replace(/\r/g, '').replace(/^\uFEFF/, '').replace(/(\d+:\d+:\d+),(\d+)/g, '$1.$2'); }
  function ass2vtt(s) {
    var saida = ['WEBVTT', ''];
    function hora(x) {
      var m = /(\d+):(\d+):(\d+)[.,](\d+)/.exec(String(x).trim());
      if (!m) return '00:00:00.000';
      return z(+m[1]) + ':' + m[2] + ':' + m[3] + '.' + (m[4] + '00').slice(0, 3);
    }
    String(s || '').split(/\r?\n/).forEach(function (l) {
      if (l.indexOf('Dialogue:') !== 0) return;
      var p = l.slice(9).split(',');
      if (p.length < 10) return;
      var txt = p.slice(9).join(',').replace(/\{[^}]*\}/g, '').replace(/\\[Nn]/g, '\n');
      saida.push(hora(p[1]) + ' --> ' + hora(p[2]), txt, '');
    });
    return saida.join('\n');
  }
  function legendaParaVtt(nome, texto) {
    texto = String(texto || '');
    if (/\.(ass|ssa)$/i.test(nome || '')) return ass2vtt(texto);
    if (texto.replace(/^\uFEFF/, '').indexOf('WEBVTT') === 0) return texto;
    return srt2vtt(texto);
  }
  function limitar(x, a, b) { return Math.max(a, Math.min(b, x)); }

  // ================================================================ preferências e posição (localStorage, sempre protegido)
  var pref = { pos: {}, vel: 1, cue: 22 };
  function lerPref() {
    try {
      var o = JSON.parse(localStorage.getItem(CHAVE) || '{}');
      if (o && typeof o === 'object') { pref.pos = o.pos && typeof o.pos === 'object' ? o.pos : {}; pref.cue = limitar(+o.cue || 22, 14, 48); }
    } catch (e) { /* sem armazenamento */ }
  }
  function gravarPref() {
    try {
      var ks = Object.keys(pref.pos);
      if (ks.length > 300) ks.slice(0, ks.length - 300).forEach(function (k) { delete pref.pos[k]; });
      localStorage.setItem(CHAVE, JSON.stringify({ pos: pref.pos, cue: pref.cue }));
    } catch (e) { /* cheio ou bloqueado */ }
  }

  if (typeof document === 'undefined') { window.PaulusVideo = { tempo: tempo, ehVideo: ehVideo, chave: chave, srt2vtt: srt2vtt, ass2vtt: ass2vtt, legendaParaVtt: legendaParaVtt }; return; }

  // ================================================================ interface
  var CSS = [
    '#vd.tocando{color:var(--a,#ffb347);border-color:var(--a,#ffb347)}',
    '.vd-pn{position:fixed;z-index:9160;top:calc(var(--hh,78px) + var(--sat,0px) + 8px);left:0;right:0;margin:0 auto;width:min(1100px,calc(100vw - 20px));height:min(720px,calc(100vh - var(--hh,78px) - var(--sat,0px) - 22px));display:flex;flex-direction:column;border:1px solid rgba(255,255,255,.14);border-radius:18px;background:#000;color:#fff;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Helvetica Neue",system-ui,sans-serif;box-shadow:0 24px 70px rgba(0,0,0,.7);overflow:hidden;-webkit-font-smoothing:antialiased}',
    '.vd-pn[hidden]{display:none}.vd-pn *{box-sizing:border-box}.vd-pn button,.vd-pn input{font:inherit;color:inherit;-webkit-tap-highlight-color:transparent}',
    '.vd-corpo{flex:1;display:flex;min-height:0;position:relative}',
    '.vd-stage{position:relative;flex:1;min-width:0;background:#000;display:flex;align-items:center;justify-content:center;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none}',
    '.vd-stage video{width:100%;height:100%;object-fit:contain;background:#000}.vd-stage video::cue{font-size:var(--vdcue,22px);background:rgba(0,0,0,.6)}',
    '.vd-ic{width:24px;height:24px;display:block;pointer-events:none}',
    '.vd-vazio{position:absolute;inset:0;display:flex;flex-direction:column;gap:10px;align-items:center;justify-content:center;text-align:center;padding:24px}.vd-vazio b{font-size:22px;font-weight:600;letter-spacing:-.01em}.vd-vazio p{margin:0 0 10px;max-width:380px;font-size:14px;line-height:1.4;color:rgba(235,235,245,.6)}.vd-vazio[hidden]{display:none}',
    '.vd-vazio-ic{display:grid;place-items:center;width:84px;height:84px;border-radius:50%;background:rgba(120,120,128,.28);margin-bottom:6px}.vd-vazio-ic .vd-ic{width:38px;height:38px;margin-left:4px}',
    '.vd-azul{height:44px;padding:0 24px;border:0;border-radius:22px;background:#0a84ff;color:#fff;font-size:16px;font-weight:600;cursor:pointer}.vd-azul:active{filter:brightness(.85)}',
    '.vd-fade{transition:opacity .3s ease}.vd-stage.oculto .vd-fade{opacity:0;pointer-events:none}.vd-stage.oculto{cursor:none}.vd-stage.sem .vd-mid,.vd-stage.sem .vd-r{display:none}',
    '.vd-ov{position:absolute;left:0;right:0;display:flex;align-items:center;gap:10px;padding:12px 14px}',
    '.vd-ov.t{top:0;background:linear-gradient(rgba(0,0,0,.55),transparent);padding-bottom:28px}.vd-ov.r{bottom:0;padding:0 12px 12px}',
    '.vd-tit{flex:1;min-width:0;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:15px;font-weight:600;text-shadow:0 1px 6px rgba(0,0,0,.6)}',
    '.vd-c,.vd-t,.vd-grande,.vd-mid button{display:inline-grid;place-items:center;border:0;color:#fff;cursor:pointer;padding:0;transition:transform .12s ease,opacity .12s ease,background .12s ease}',
    '.vd-c{width:44px;height:44px;border-radius:50%;background:rgba(60,60,67,.5);-webkit-backdrop-filter:blur(24px) saturate(180%);backdrop-filter:blur(24px) saturate(180%)}',
    '.vd-t{min-width:44px;height:44px;border-radius:12px;background:transparent}.vd-t.txt{padding:0 10px;font-size:15px;font-weight:600;font-variant-numeric:tabular-nums}',
    '.vd-c:active,.vd-t:active{transform:scale(.9);opacity:.7}.vd-c:focus-visible,.vd-t:focus-visible,.vd-mid button:focus-visible,.vd-azul:focus-visible,.vd-chips button:focus-visible,.vd-it:focus-visible{outline:2px solid #0a84ff;outline-offset:2px}',
    '.vd-mid{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:clamp(20px,9vw,76px);pointer-events:none}',
    '.vd-mid button{pointer-events:auto;background:transparent;width:68px;height:68px;filter:drop-shadow(0 2px 10px rgba(0,0,0,.55))}.vd-mid button:active{transform:scale(.88);opacity:.7}',
    '.vd-mid .vd-skip{width:56px;height:56px}.vd-mid .vd-skip .vd-ic{width:48px;height:48px}.vd-mid .vd-grande{width:84px;height:84px}.vd-mid .vd-grande .vd-ic{width:58px;height:58px}',
    '.vd-glass{width:100%;padding:6px 14px 4px;border-radius:22px;background:rgba(44,44,48,.55);border:1px solid rgba(255,255,255,.08);-webkit-backdrop-filter:blur(28px) saturate(180%);backdrop-filter:blur(28px) saturate(180%)}',
    '.vd-esc{display:flex;align-items:center;gap:10px}.vd-tm{font-size:12px;font-weight:500;font-variant-numeric:tabular-nums;color:rgba(235,235,245,.7);min-width:42px}.vd-tm.d{text-align:right}',
    '.vd-lin{display:flex;align-items:center;justify-content:space-between;gap:4px}.vd-grp{display:flex;align-items:center;gap:2px}.vd-volw{display:flex;align-items:center;gap:4px}.vd-volw input[type=range]{width:96px}',
    '.vd-pn input[type=range]{-webkit-appearance:none;appearance:none;height:28px;margin:0;width:100%;background:transparent;cursor:pointer;--p:0%}.vd-pn input[type=range]:focus-visible{outline:2px solid #0a84ff;outline-offset:2px;border-radius:6px}',
    '.vd-pn input[type=range]::-webkit-slider-runnable-track{height:5px;border-radius:3px;background:linear-gradient(to right,#fff var(--p),rgba(255,255,255,.3) var(--p))}',
    '.vd-pn input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:15px;height:15px;margin-top:-5px;border-radius:50%;background:#fff;border:0;box-shadow:0 1px 5px rgba(0,0,0,.45)}',
    '.vd-pn input[type=range]::-moz-range-track{height:5px;border-radius:3px;background:rgba(255,255,255,.3)}.vd-pn input[type=range]::-moz-range-progress{height:5px;border-radius:3px;background:#fff}',
    '.vd-pn input[type=range]::-moz-range-thumb{width:15px;height:15px;border:0;border-radius:50%;background:#fff;box-shadow:0 1px 5px rgba(0,0,0,.45)}',
    '.vd-aviso{position:absolute;top:16%;left:50%;transform:translateX(-50%);background:rgba(44,44,48,.7);-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);color:#fff;padding:9px 18px;border-radius:20px;font-size:16px;font-weight:600;opacity:0;pointer-events:none;transition:opacity .2s;text-align:center;max-width:90%}.vd-aviso.on{opacity:1}',
    '.vd-erro{position:absolute;left:14px;right:14px;bottom:150px;background:rgba(80,24,24,.85);-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);color:#ffd9d9;border-radius:14px;padding:12px 14px;font-size:14px;line-height:1.4}.vd-erro[hidden]{display:none}',
    '.vd-lado{width:310px;max-width:88%;background:rgba(28,28,30,.94);-webkit-backdrop-filter:blur(30px) saturate(180%);backdrop-filter:blur(30px) saturate(180%);border-left:1px solid rgba(255,255,255,.1);display:flex;flex-direction:column;gap:18px;overflow:auto;padding:16px 14px}.vd-lado[hidden]{display:none}',
    '.vd-lado h4{margin:0 0 8px 4px;font-size:12px;font-weight:600;letter-spacing:.03em;text-transform:uppercase;color:rgba(235,235,245,.55)}',
    '.vd-chips{display:flex;flex-wrap:wrap;gap:6px}.vd-chips button{height:36px;padding:0 13px;border:0;border-radius:18px;background:rgba(120,120,128,.3);color:#fff;font-size:14px;font-weight:500;cursor:pointer}.vd-chips button.on{background:#0a84ff}.vd-chips button:active{filter:brightness(.8)}',
    '.vd-it{display:block;width:100%;padding:12px 14px;border:0;border-radius:12px;background:rgba(120,120,128,.22);color:#fff;font-size:14px;text-align:left;cursor:pointer;word-break:break-word}.vd-it.on{background:#0a84ff}',
    '.vd-solta{position:absolute;inset:0;z-index:3;display:flex;align-items:center;justify-content:center;border:3px dashed #0a84ff;border-radius:18px;background:rgba(0,0,0,.7);color:#fff;font-size:18px;font-weight:600}.vd-solta[hidden]{display:none}',
    '@media(max-width:760px){.vd-pn{top:calc(var(--hh,56px) + var(--sat,0px) + 4px);bottom:6px;left:6px;right:6px;width:auto;height:auto;border-radius:16px}.vd-lado{position:absolute;right:0;top:0;bottom:0;z-index:4}}',
    '@media(hover:none){.vd-volw{display:none}}',
    '.vd-pn.cheio{position:fixed;inset:0;top:0;width:auto;height:auto;border-radius:0;border:0;z-index:9999}.vd-pn.cheio .vd-ov.t{padding-top:calc(12px + env(safe-area-inset-top,0px))}.vd-pn.cheio .vd-ov.r{padding-bottom:calc(12px + env(safe-area-inset-bottom,0px))}'
  ].join('\n');

  var botao, painel, video, palco, U = {}, lista = [], idx = -1, tentativa = 0, aberto = false, loop = false, wake = null, ocultaT, avisoT, ultimoSalvo = 0, arrastando = false;

  function h(tag, attrs, filhos) {
    var e = document.createElement(tag), k;
    attrs = attrs || {};
    for (k in attrs) {
      if (k === 'text') e.textContent = attrs[k];
      else if (k === 'on') { var on = attrs[k], ev; for (ev in on) e.addEventListener(ev, on[ev]); }
      else if (k === 'hidden') { if (attrs[k]) e.hidden = true; }
      else e.setAttribute(k, attrs[k]);
    }
    (filhos || []).forEach(function (f) { if (f) e.appendChild(f); });
    return e;
  }
  function bt(texto, rotulo, fn, cls) { return h('button', { type: 'button', class: 'vd-b' + (cls ? ' ' + cls : ''), text: texto, 'aria-label': rotulo, title: rotulo, on: { click: fn } }); }
  var NS = 'http://www.w3.org/2000/svg';
  var ALTO = 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z';
  var IC = {
    play: [{ d: 'M8 5.4v13.2a1 1 0 0 0 1.5.86l10.6-6.6a1 1 0 0 0 0-1.72L9.5 4.54A1 1 0 0 0 8 5.4z' }],
    pause: [{ d: 'M7.2 4.6h3.1a.9.9 0 0 1 .9.9v13a.9.9 0 0 1-.9.9H7.2a.9.9 0 0 1-.9-.9v-13a.9.9 0 0 1 .9-.9zM13.7 4.6h3.1a.9.9 0 0 1 .9.9v13a.9.9 0 0 1-.9.9h-3.1a.9.9 0 0 1-.9-.9v-13a.9.9 0 0 1 .9-.9z' }],
    prev: [{ d: 'M6 5h2v14H6zM19 5.8v12.4a.5.5 0 0 1-.78.4L9.6 12.4a.5.5 0 0 1 0-.8l8.62-6.2a.5.5 0 0 1 .78.4z' }],
    next: [{ d: 'M16 5h2v14h-2zM5 5.8v12.4a.5.5 0 0 0 .78.4l8.62-6.2a.5.5 0 0 0 0-.8L5.78 5.4A.5.5 0 0 0 5 5.8z' }],
    vol: [{ d: ALTO }, { d: 'M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11', s: 1 }],
    mute: [{ d: ALTO }, { d: 'M16 9.5l5 5M21 9.5l-5 5', s: 1 }],
    pip: [{ d: 'M3.5 6.5a1.5 1.5 0 0 1 1.5-1.5h14a1.5 1.5 0 0 1 1.5 1.5v11a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5z', s: 1 }, { d: 'M12 11.5h6.5a.5.5 0 0 1 .5.5v3.5a.5.5 0 0 1-.5.5H12a.5.5 0 0 1-.5-.5V12a.5.5 0 0 1 .5-.5z' }],
    full: [{ d: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', s: 1, w: '2' }],
    sair: [{ d: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5', s: 1, w: '2' }],
    cc: [{ d: 'M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 17V7A1.5 1.5 0 0 1 5 5.5z', s: 1 }, { d: 'M10.4 10.3a2 2 0 1 0 0 3.4M16.4 10.3a2 2 0 1 0 0 3.4', s: 1 }],
    mais: [{ d: 'M6.5 12h.01M12 12h.01M17.5 12h.01', s: 1, w: '3.2' }],
    fechar: [{ d: 'M6.5 6.5l11 11M17.5 6.5l-11 11', s: 1, w: '2.2' }]
  };
  function svgEl(t, a) { var e = document.createElementNS(NS, t), k; for (k in a) e.setAttribute(k, a[k]); return e; }
  function ico(nome) {
    var s = svgEl('svg', { viewBox: '0 0 24 24', 'class': 'vd-ic', 'aria-hidden': 'true' });
    if (nome === 'back10' || nome === 'fwd10') {
      var f = nome === 'fwd10', tr = { fill: 'none', stroke: 'currentColor', 'stroke-width': '1.7', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, k, a1 = {}, a2 = {};
      for (k in tr) { a1[k] = tr[k]; a2[k] = tr[k]; }
      a1.d = f ? 'M19.1 9.6A7.5 7.5 0 1 1 12 4.5' : 'M4.9 9.6A7.5 7.5 0 1 0 12 4.5';
      a2.d = f ? 'M12 1.6l3.2 2.9L12 7.4' : 'M12 1.6L8.8 4.5L12 7.4';
      s.appendChild(svgEl('path', a1)); s.appendChild(svgEl('path', a2));
      var t = svgEl('text', { x: '12', y: '15.3', 'text-anchor': 'middle', 'font-size': '7.4', 'font-weight': '600', fill: 'currentColor' }); t.textContent = '10'; s.appendChild(t);
      return s;
    }
    (IC[nome] || []).forEach(function (p) {
      s.appendChild(svgEl('path', p.s ? { d: p.d, fill: 'none', stroke: 'currentColor', 'stroke-width': p.w || '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } : { d: p.d, fill: 'currentColor' }));
    });
    return s;
  }
  function ib(nome, rotulo, fn, cls) { return h('button', { type: 'button', class: cls || 'vd-t', 'aria-label': rotulo, title: rotulo, on: { click: fn } }, [ico(nome)]); }
  function trocar(b, nome) { b.textContent = ''; b.appendChild(ico(nome)); }
  function pintar(el) { var mn = +el.min || 0, mx = +el.max || 100; el.style.setProperty('--p', ((+el.value - mn) / (mx - mn) * 100) + '%'); }
  var VELS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
  function fmtVel(v) { return String(v).replace('.', ',') + '×'; }
  function setVel(v) {
    pref.vel = v; video.playbackRate = v; if (U.velB) U.velB.textContent = fmtVel(v);
    if (U.vel) Array.prototype.forEach.call(U.vel.children, function (c, i) { c.classList.toggle('on', VELS[i] === v); });
    aviso(fmtVel(v));
  }
  function proximaVel() { var i = VELS.indexOf(pref.vel); setVel(VELS[(i + 1 + VELS.length) % VELS.length]); }
  function aviso(m) {
    if (!U.aviso) return;
    U.aviso.textContent = m; U.aviso.classList.add('on');
    clearTimeout(avisoT); avisoT = setTimeout(function () { U.aviso.classList.remove('on'); }, 1100);
  }
  function mostrarControles() {
    palco.classList.remove('oculto'); clearTimeout(ocultaT);
    if (video && !video.paused) ocultaT = setTimeout(function () { palco.classList.add('oculto'); }, 3000);
  }

  // ---------------------------------------------------------------- arquivos e reprodução
  function adicionar(arquivos) {
    var novos = Array.prototype.filter.call(arquivos || [], ehVideo);
    if (!novos.length) { aviso('Nenhum vídeo encontrado'); return; }
    var primeiro = lista.length;
    novos.forEach(function (f) { lista.push({ nome: f.name, arq: f, chave: chave(f), url: '' }); });
    desenharLista(); carregar(primeiro);
  }
  function definirFonte(p, n) {
    if (p.url && p.url.indexOf('blob:') === 0) { try { URL.revokeObjectURL(p.url); } catch (e) { /* ok */ } }
    try { p.url = URL.createObjectURL(n === 0 ? p.arq : new Blob([p.arq], { type: MIMES[n] })); } catch (e) { p.url = ''; }
    video.src = p.url;
  }
  function carregar(i) {
    if (i < 0 || i >= lista.length) return;
    idx = i; tentativa = 0;
    var p = lista[i];
    U.erro.hidden = true; U.vazio.hidden = true;
    Array.prototype.slice.call(video.querySelectorAll('track')).forEach(function (t) { t.remove(); });
    definirFonte(p, 0);
    U.titulo.textContent = p.nome;
    var salvo = +pref.pos[p.chave] || 0;
    video.onloadedmetadata = function () {
      if (salvo > 5 && video.duration && salvo < video.duration - 10) { video.currentTime = salvo; aviso('Continuando de ' + tempo(salvo)); }
      montarAudio(); atualizarRestante();
    };
    video.playbackRate = pref.vel; palco.classList.remove('sem');
    var pr = video.play(); if (pr && pr.catch) pr.catch(function () { /* o usuário toca em play */ });
    desenharLista(); mediaSession(p); mostrarControles();
  }
  function atualizarRestante() { if (U.rem) U.rem.textContent = '−' + tempo(video && video.duration ? video.duration - video.currentTime : 0); }
  function alternar() { if (video.paused) { var pr = video.play(); if (pr && pr.catch) pr.catch(function () {}); } else video.pause(); }
  function buscar(d) {
    if (!video.duration) return;
    video.currentTime = limitar(video.currentTime + d, 0, video.duration);
    aviso((d > 0 ? '+' : '−') + Math.abs(d) + ' s');
  }
  function salvarPos(forcar) {
    var p = lista[idx]; if (!p || !video.duration) return;
    if (!forcar && Math.abs(video.currentTime - ultimoSalvo) < 4) return;
    ultimoSalvo = video.currentTime; pref.pos[p.chave] = Math.floor(video.currentTime); gravarPref();
  }
  function tela(on) {
    try {
      if (on && navigator.wakeLock) navigator.wakeLock.request('screen').then(function (w) { wake = w; }, function () {});
      else if (wake) { wake.release(); wake = null; }
    } catch (e) { /* sem wake lock */ }
  }
  function mediaSession(p) {
    if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: p.nome, artist: 'Paulus' });
      var a = { play: alternar, pause: alternar, seekbackward: function () { buscar(-10); }, seekforward: function () { buscar(10); }, previoustrack: function () { carregar(idx - 1); }, nexttrack: function () { carregar(idx + 1); } }, k;
      for (k in a) { try { navigator.mediaSession.setActionHandler(k, a[k]); } catch (e) { /* ação não suportada */ } }
    } catch (e) { /* ok */ }
  }

  // ---------------------------------------------------------------- painel lateral: velocidade, imagem, legenda, áudio, lista
  function chips(alvo, itens, atual, fn) {
    alvo.textContent = '';
    itens.forEach(function (it) {
      var b = h('button', { type: 'button', class: 'vd-b' + (it[1] === atual ? ' on' : ''), text: it[0], on: { click: function () { fn(it[1]); chips(alvo, itens, it[1], fn); } } });
      alvo.appendChild(b);
    });
  }
  function montarAudio() {
    var t = video.audioTracks; U.aud.textContent = '';
    if (!t || t.length < 2) { U.aud.appendChild(h('span', { text: 'Faixa única', style: 'font-size:13px;opacity:.7' })); return; }
    var i;
    for (i = 0; i < t.length; i++) {
      (function (n) {
        var b = h('button', { type: 'button', class: 'vd-b' + (t[n].enabled ? ' on' : ''), text: t[n].label || t[n].language || ('Faixa ' + (n + 1)), on: { click: function () {
          var j; for (j = 0; j < t.length; j++) t[j].enabled = j === n;
          Array.prototype.forEach.call(U.aud.children, function (c, q) { c.classList.toggle('on', q === n); });
        } } });
        U.aud.appendChild(b);
      })(i);
    }
  }
  function desenharLista() {
    if (!U.lista) return;
    U.lista.textContent = '';
    if (!lista.length) { U.lista.appendChild(h('span', { text: 'Nenhum vídeo aberto', style: 'font-size:13px;opacity:.7' })); return; }
    lista.forEach(function (p, i) { U.lista.appendChild(h('button', { type: 'button', class: 'vd-it' + (i === idx ? ' on' : ''), text: p.nome, on: { click: function () { carregar(i); } } })); });
  }
  function lerLegenda(f) {
    if (!f) return;
    f.arrayBuffer().then(function (buf) {
      var txt = new TextDecoder('utf-8').decode(buf);
      if (txt.indexOf('\uFFFD') >= 0) { try { txt = new TextDecoder('windows-1252').decode(buf); } catch (e) { /* mantém utf-8 */ } }
      var vtt = legendaParaVtt(f.name, txt);
      Array.prototype.slice.call(video.querySelectorAll('track')).forEach(function (t) { t.remove(); });
      var tr = document.createElement('track');
      tr.kind = 'subtitles'; tr.label = f.name; tr.default = true;
      tr.src = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }));
      video.appendChild(tr);
      setTimeout(function () { try { tr.track.mode = 'showing'; } catch (e) { /* ok */ } }, 200);
      aviso('Legenda carregada');
    }, function () { aviso('Não consegui ler a legenda'); });
  }
  function alternarLegenda() {
    var t = video.textTracks && video.textTracks[0];
    if (!t) { U.legArq.click(); return; }
    t.mode = t.mode === 'showing' ? 'hidden' : 'showing'; aviso('Legenda ' + (t.mode === 'showing' ? 'ligada' : 'desligada'));
  }

  // ---------------------------------------------------------------- tela cheia e picture-in-picture
  function emTelaCheia() { return document.fullscreenElement || document.webkitFullscreenElement; }
  function telaCheia() {
    try {
      if (emTelaCheia()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); try { screen.orientation.unlock(); } catch (e) { /* ok */ } }
      else {
        var r = (painel.requestFullscreen || painel.webkitRequestFullscreen).call(painel);
        if (r && r.then) r.then(function () { try { screen.orientation.lock('landscape').catch(function () {}); } catch (e) { /* ok */ } }, function () { aviso('Tela cheia indisponível'); });
      }
    } catch (e) { aviso('Tela cheia indisponível'); }
  }
  function pip() {
    try {
      if (document.pictureInPictureElement) document.exitPictureInPicture();
      else if (video.requestPictureInPicture) video.requestPictureInPicture().catch(function () { aviso('Picture-in-picture indisponível'); });
      else aviso('Picture-in-picture indisponível');
    } catch (e) { aviso('Picture-in-picture indisponível'); }
  }

  // ---------------------------------------------------------------- gestos
  function gestos() {
    var g = null, ultimoToque = 0, tapT = 0;
    palco.addEventListener('touchstart', function (e) {
      if (e.target.closest && e.target.closest('.vd-fade button, .vd-fade input, .vd-glass')) return;
      var t = e.touches[0];
      g = { x: t.clientX, y: t.clientY, t: Date.now(), modo: null, tempo: video.currentTime, vol: video.volume, br: +(palco.getAttribute('data-br') || 1), nt: null };
    }, { passive: true });
    palco.addEventListener('touchmove', function (e) {
      if (!g) return;
      var t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y, w = palco.clientWidth || 1, hh = palco.clientHeight || 1;
      if (!g.modo) {
        if (Math.abs(dx) > 16 && Math.abs(dx) > Math.abs(dy)) g.modo = 'pos';
        else if (Math.abs(dy) > 16) g.modo = g.x < w / 2 ? 'br' : 'vol';
      }
      if (g.modo === 'pos' && video.duration) { g.nt = limitar(g.tempo + dx / w * 120, 0, video.duration); aviso(tempo(g.nt) + ' (' + (g.nt >= g.tempo ? '+' : '−') + Math.round(Math.abs(g.nt - g.tempo)) + ' s)'); }
      if (g.modo === 'vol') { video.volume = limitar(g.vol - dy / hh * 1.4, 0, 1); aviso('Volume ' + Math.round(video.volume * 100) + '%'); }
      if (g.modo === 'br') { var b = limitar(g.br - dy / hh * 1.4, 0.3, 1.6); palco.setAttribute('data-br', b); video.style.filter = 'brightness(' + b + ')'; aviso('Brilho ' + Math.round(b * 100) + '%'); }
    }, { passive: true });
    palco.addEventListener('touchend', function () {
      if (!g) return;
      var m = g.modo, x = g.x, agora = Date.now();
      if (m === 'pos' && g.nt != null) video.currentTime = g.nt;
      if (!m && agora - g.t < 300) {
        if (agora - ultimoToque < 300) {
          clearTimeout(tapT); var w = palco.clientWidth;
          if (x < w / 3) buscar(-10); else if (x > w * 2 / 3) buscar(10); else alternar();
          ultimoToque = 0;
        } else {
          ultimoToque = agora;
          tapT = setTimeout(function () { if (palco.classList.contains('oculto')) mostrarControles(); else palco.classList.add('oculto'); }, 280);
        }
      }
      g = null;
    });
    palco.addEventListener('mousemove', mostrarControles);
    palco.addEventListener('click', function (e) { if (('ontouchstart' in window) || (e.target.closest && e.target.closest('.vd-fade button, .vd-fade input, .vd-glass'))) return; alternar(); });
  }

  // ---------------------------------------------------------------- montagem
  function criarPainel() {
    video = h('video', { playsinline: '', preload: 'auto' });
    U.vazio = h('div', { class: 'vd-vazio' }, [h('div', { class: 'vd-vazio-ic' }, [ico('play')]), h('b', { text: 'Vídeos' }),
      h('p', { text: 'MP4, WebM, MOV, 3GP, MKV e outros que o seu aparelho consegue decodificar. Arraste arquivos para cá ou toque no botão. Tudo é reproduzido no aparelho; nada é enviado.' }),
      h('button', { type: 'button', class: 'vd-azul', text: 'Abrir vídeos', on: { click: function () { U.arq.click(); } } })]);
    U.aviso = h('div', { class: 'vd-aviso', 'aria-live': 'polite' });
    U.erro = h('div', { class: 'vd-erro', hidden: true, role: 'alert', text: 'Não consegui reproduzir este arquivo. O navegador não tem o codec dele (comum em AVI, WMV, FLV e MKV com HEVC, DTS ou AC3). Converta para MP4 (H.264/AAC) ou abra no VLC ou MX Player.' });
    U.solta = h('div', { class: 'vd-solta', hidden: true, text: 'Solte aqui para abrir os vídeos' });
    U.titulo = h('span', { class: 'vd-tit' });
    U.play = h('button', { type: 'button', class: 'vd-grande', 'aria-label': 'Tocar ou pausar', title: 'Tocar ou pausar', on: { click: alternar } }, [ico('play')]);
    U.barra = h('input', { type: 'range', min: '0', max: '1000', value: '0', step: '1', 'aria-label': 'Posição do vídeo' });
    U.cur = h('span', { class: 'vd-tm', text: '0:00' }); U.rem = h('span', { class: 'vd-tm d', text: '−0:00' });
    U.barra.addEventListener('input', function () { arrastando = true; pintar(U.barra); if (video.duration) { var q = U.barra.value / 1000 * video.duration; U.cur.textContent = tempo(q); U.rem.textContent = '−' + tempo(video.duration - q); } });
    U.barra.addEventListener('change', function () { if (video.duration) video.currentTime = U.barra.value / 1000 * video.duration; arrastando = false; });
    ['touchstart', 'pointerdown'].forEach(function (n) { U.barra.addEventListener(n, function (e) { e.stopPropagation(); }); });

    U.arq = h('input', { type: 'file', accept: 'video/*,.mkv,.avi,.mov,.wmv,.flv,.3gp,.ts,.m2ts,.mts,.mpg,.mpeg,.ogv,.webm,.mp4,.m4v,.divx,.vob', multiple: true, hidden: true, on: { change: function (e) { adicionar(e.target.files); e.target.value = ''; } } });
    U.legArq = h('input', { type: 'file', accept: '.srt,.vtt,.ass,.ssa,.txt', hidden: true, on: { change: function (e) { lerLegenda(e.target.files[0]); e.target.value = ''; } } });

    U.vel = h('div', { class: 'vd-chips' }); U.fit = h('div', { class: 'vd-chips' }); U.aud = h('div', { class: 'vd-chips' }); U.lista = h('div', { style: 'display:flex;flex-direction:column;gap:6px' });
    U.cue = h('input', { type: 'range', min: '14', max: '48', value: String(pref.cue), 'aria-label': 'Tamanho da legenda', on: { input: function (e) { pref.cue = +e.target.value; painel.style.setProperty('--vdcue', pref.cue + 'px'); pintar(e.target); gravarPref(); } } });
    U.rep = h('button', { type: 'button', text: 'Repetir: não', on: { click: function () { loop = !loop; video.loop = loop; U.rep.textContent = 'Repetir: ' + (loop ? 'sim' : 'não'); U.rep.classList.toggle('on', loop); } } });
    VELS.forEach(function (v) { U.vel.appendChild(h('button', { type: 'button', class: v === pref.vel ? 'on' : '', text: fmtVel(v), on: { click: function () { setVel(v); } } })); });
    [['Ajustar', 'contain'], ['Preencher', 'cover'], ['Esticar', 'fill']].forEach(function (m, i) {
      U.fit.appendChild(h('button', { type: 'button', class: i ? '' : 'on', text: m[0], on: { click: function () { video.style.objectFit = m[1]; Array.prototype.forEach.call(U.fit.children, function (c, q) { c.classList.toggle('on', q === i); }); } } }));
    });
    var chipsRep = h('div', { class: 'vd-chips' }, [U.rep]);
    U.lado = h('div', { class: 'vd-lado', hidden: true }, [
      h('button', { type: 'button', class: 'vd-azul', text: 'Abrir vídeos', on: { click: function () { U.arq.click(); } } }),
      h('div', {}, [h('h4', { text: 'Velocidade' }), U.vel]), h('div', {}, [h('h4', { text: 'Imagem' }), U.fit]),
      h('div', {}, [h('h4', { text: 'Legenda' }), h('div', { class: 'vd-chips' }, [
        h('button', { type: 'button', text: 'Carregar arquivo', on: { click: function () { U.legArq.click(); } } }),
        h('button', { type: 'button', text: 'Desligar', on: { click: function () { Array.prototype.forEach.call(video.textTracks || [], function (t) { t.mode = 'hidden'; }); } } })]), h('div', { style: 'margin-top:8px' }, [U.cue])]),
      h('div', {}, [h('h4', { text: 'Áudio' }), U.aud]), h('div', {}, [h('h4', { text: 'Outros' }), chipsRep]),
      h('div', {}, [h('h4', { text: 'Lista' }), U.lista])
    ]);

    U.mudo = ib('vol', 'Mudo', function () { video.muted = !video.muted; });
    U.vol = h('input', { type: 'range', min: '0', max: '100', value: '100', 'aria-label': 'Volume', on: { input: function (e) { video.muted = false; video.volume = e.target.value / 100; pintar(e.target); } } });
    U.velB = h('button', { type: 'button', class: 'vd-t txt', text: fmtVel(pref.vel), 'aria-label': 'Velocidade de reprodução', title: 'Velocidade (toque para trocar)', on: { click: proximaVel } });
    U.fullB = ib('full', 'Tela cheia', telaCheia);
    var topo = h('div', { class: 'vd-ov t vd-fade' }, [ib('fechar', 'Fechar', function () { mostrar(false); }, 'vd-c'), U.titulo, ib('cc', 'Legenda', alternarLegenda, 'vd-c'), ib('mais', 'Ajustes e lista', function () { U.lado.hidden = !U.lado.hidden; }, 'vd-c')]);
    var meio = h('div', { class: 'vd-mid vd-fade' }, [ib('back10', 'Voltar 10 segundos', function () { buscar(-10); }, 'vd-skip'), U.play, ib('fwd10', 'Avançar 10 segundos', function () { buscar(10); }, 'vd-skip')]);
    var rodape = h('div', { class: 'vd-ov r vd-fade' }, [h('div', { class: 'vd-glass' }, [
      h('div', { class: 'vd-esc' }, [U.cur, U.barra, U.rem]),
      h('div', { class: 'vd-lin' }, [
        h('div', { class: 'vd-grp vd-volw' }, [U.mudo, U.vol]),
        h('div', { class: 'vd-grp' }, [ib('prev', 'Anterior', function () { if (video.currentTime > 3) video.currentTime = 0; else carregar(idx - 1); }), ib('next', 'Próximo', function () { carregar(idx + 1); })]),
        h('div', { class: 'vd-grp' }, [U.velB, ib('pip', 'Picture-in-picture', pip), U.fullB])
      ])
    ])]);
    palco = h('div', { class: 'vd-stage oculto sem' }, [video, U.vazio, U.aviso, U.erro, topo, meio, rodape, U.solta]);
    painel = h('div', { class: 'vd-pn', role: 'dialog', 'aria-label': 'Vídeos', hidden: true }, [h('div', { class: 'vd-corpo' }, [palco, U.lado]), U.arq, U.legArq]);
    pintar(U.vol); pintar(U.barra); pintar(U.cue);
    painel.style.setProperty('--vdcue', pref.cue + 'px');
    document.body.appendChild(painel);
    gestos();
    desenharLista();

    video.addEventListener('error', function () {
      var p = lista[idx]; if (!p) return;
      if (tentativa < MIMES.length - 1) { tentativa++; definirFonte(p, tentativa); var pr = video.play(); if (pr && pr.catch) pr.catch(function () {}); return; }
      U.erro.hidden = false;
    });
    video.addEventListener('timeupdate', function () {
      if (!arrastando && video.duration) U.barra.value = video.currentTime / video.duration * 1000;
      U.cur.textContent = tempo(video.currentTime); atualizarRestante(); if (!arrastando) pintar(U.barra); salvarPos(false);
    });
    video.addEventListener('durationchange', atualizarRestante);
    video.addEventListener('volumechange', function () { trocar(U.mudo, video.muted || video.volume === 0 ? 'mute' : 'vol'); U.vol.value = video.muted ? 0 : Math.round(video.volume * 100); pintar(U.vol); });
    video.addEventListener('play', function () { trocar(U.play, 'pause'); botao.classList.add('tocando'); mostrarControles(); tela(true); });
    video.addEventListener('pause', function () { trocar(U.play, 'play'); botao.classList.remove('tocando'); mostrarControles(); tela(false); salvarPos(true); });
    video.addEventListener('ended', function () { var p = lista[idx]; if (p) { pref.pos[p.chave] = 0; gravarPref(); } if (idx < lista.length - 1) carregar(idx + 1); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden && video && !video.paused) tela(true); });
    document.addEventListener('keydown', function (e) {
      if (!aberto) return;
      if (e.key === 'Escape') { if (emTelaCheia()) return; e.stopPropagation(); mostrar(false); try { botao.focus(); } catch (x) { /* ok */ } return; }
      var t = e.target, tag = t && t.tagName;
      if (!painel.contains(t) || tag === 'INPUT' || tag === 'TEXTAREA' || (tag === 'BUTTON' && e.key === ' ')) return;
      if (e.key === ' ' || e.key === 'k') { e.preventDefault(); alternar(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); buscar(10); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); buscar(-10); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); video.volume = limitar(video.volume + 0.1, 0, 1); aviso('Volume ' + Math.round(video.volume * 100) + '%'); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); video.volume = limitar(video.volume - 0.1, 0, 1); aviso('Volume ' + Math.round(video.volume * 100) + '%'); }
      else if (e.key === 'f') telaCheia();
      else if (e.key === 'm') { video.muted = !video.muted; aviso(video.muted ? 'Mudo' : 'Som'); }
    }, true);
    function estadoCheia() { painel.classList.toggle('cheio', !!emTelaCheia()); trocar(U.fullB, emTelaCheia() ? 'sair' : 'full'); }
    document.addEventListener('fullscreenchange', estadoCheia);
    document.addEventListener('webkitfullscreenchange', estadoCheia);
    var cont = 0;
    function arquivos(e) { var t = e.dataTransfer && e.dataTransfer.types; return !!t && Array.prototype.indexOf.call(t, 'Files') >= 0; }
    painel.addEventListener('dragenter', function (e) { if (arquivos(e)) { e.preventDefault(); cont++; U.solta.hidden = false; } });
    painel.addEventListener('dragover', function (e) { if (arquivos(e)) e.preventDefault(); });
    painel.addEventListener('dragleave', function (e) { if (arquivos(e) && --cont <= 0) { cont = 0; U.solta.hidden = true; } });
    painel.addEventListener('drop', function (e) { if (arquivos(e)) { e.preventDefault(); cont = 0; U.solta.hidden = true; adicionar(e.dataTransfer.files); } });
    U.vazio.hidden = false;
  }
  function mostrar(v) {
    if (!painel) criarPainel();
    aberto = typeof v === 'boolean' ? v : !aberto; painel.hidden = !aberto;
    botao.setAttribute('aria-expanded', String(aberto)); botao.classList.toggle('on', aberto);
    if (!aberto) { if (emTelaCheia()) { try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) { /* ok */ } } salvarPos(true); if (!video.paused) video.pause(); return; }
    mostrarControles();
  }
  function iniciar() {
    botao = document.getElementById('vd'); if (!botao) return;
    lerPref();
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    botao.addEventListener('click', function () { mostrar(); });
  }

  window.PaulusVideo = {
    tempo: tempo, ehVideo: ehVideo, chave: chave, srt2vtt: srt2vtt, ass2vtt: ass2vtt, legendaParaVtt: legendaParaVtt,
    abrir: mostrar, tocar: function () { if (video && video.paused) alternar(); }, pausar: function () { if (video && !video.paused) video.pause(); },
    estado: function () { var p = lista[idx]; return { aberto: aberto, tocando: !!video && !video.paused, arquivo: p ? p.nome : '', total: lista.length }; },
    adicionar: adicionar
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();

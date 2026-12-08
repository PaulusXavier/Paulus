/* Paulus — Vídeos: reprodutor de vídeo para celular, tablet e computador (botão #vd no cabeçalho).
 *
 * Abre vários arquivos (lista de reprodução), toca o que o navegador do aparelho consegue decodificar (MP4, WebM, MOV, 3GP, muitos MKV...),
 * e quando o contêiner falha tenta de novo com outros tipos MIME antes de avisar. Gestos de toque (toque duplo avança/volta 10 s,
 * deslizar muda posição, brilho e volume), velocidade, ajuste de imagem, legendas (.srt, .vtt, .ass), faixa de áudio, picture-in-picture,
 * tela cheia com giro para paisagem, tela sempre ligada e continuar de onde parou. Tudo no aparelho: nada passa pelo Worker, pela IA nem pela rede.
 * Celular e tablet: bloqueio de toque, giro de tela, pinça para preencher, toque duplo em série (+10, +20, +30 s), paisagem imersiva, tela cheia
 * também no iPhone, indicador de carregando, sincronia da legenda, soneca e miniatura na tela de bloqueio.
 * Todo texto entra por textContent, nunca como HTML. ES5 de propósito. Veja docs/VIDEOS.md. */
(function () {
  'use strict';

  // Botão Voltar do Android fecha o painel em vez de sair do app (pilha compartilhada entre música e vídeo).
  var pilha = window.__paulusPilha = window.__paulusPilha || [];
  if (!window.__paulusPilhaOk && typeof window.addEventListener === 'function') {
    window.__paulusPilhaOk = 1; window.__paulusIgn = 0;
    window.addEventListener('popstate', function () { if (window.__paulusIgn > 0) { window.__paulusIgn--; return; } var f = pilha.pop(); if (f) f(); });
  }
  function empilhar(fecha) { if (pilha.indexOf(fecha) >= 0) return; try { history.pushState({ paulusPlayer: 1 }, ''); pilha.push(fecha); } catch (e) { /* sem histórico */ } }
  function desempilhar(fecha) { var i = pilha.indexOf(fecha); if (i < 0) return; pilha.splice(i, 1); try { window.__paulusIgn++; history.back(); } catch (e) { window.__paulusIgn--; } }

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
  function srt2vtt(s) {
    var t = String(s || '').replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '');
    t = t.replace(/^(\s*\d{1,2}:\d{2}:\d{2}),(\d{1,3}\s*-->\s*\d{1,2}:\d{2}:\d{2}),(\d{1,3})/gm, '$1.$2.$3');   // vírgula do tempo vira ponto só nas linhas de tempo
    t = t.replace(/^(\s*\d{1,2}:\d{2}),(\d{1,3}\s*-->\s*\d{1,2}:\d{2}),(\d{1,3})/gm, '00:$1.$2.$3');
    t = t.replace(/\{\\an?\d\}/g, '');
    return 'WEBVTT\n\n' + t;
  }
  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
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
      var txt = esc(p.slice(9).join(',').replace(/\{[^}]*\}/g, '').replace(/\\h/g, ' ').replace(/\\[Nn]/g, '\n')).replace(/\n\s*\n/g, '\n').trim();
      if (!txt) return;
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
  // "Meu_Filme.2024.mp4" -> "Meu Filme 2024": o nome do arquivo sem extensão nem sublinhados, para o título e a tela de bloqueio
  function tituloDe(nome) {
    var t = String(nome || '').replace(/^.*[\\/]/, '').replace(/\.[A-Za-z0-9]{2,5}$/, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
    return t || String(nome || '');
  }
  // Desloca todos os tempos de um WebVTT (segundos, positivo = a legenda aparece mais tarde). Tempos negativos viram zero.
  function deslocarVtt(vtt, seg) {
    var d = Math.round((+seg || 0) * 1000), t = String(vtt || '');
    if (!d) return t;
    function ms(h, m, s, x) { return ((+(h || 0) * 60 + +m) * 60 + +s) * 1000 + +x; }
    function fmt(n) { n = Math.max(0, n); var h = Math.floor(n / 3600000), m = Math.floor(n % 3600000 / 60000), s = Math.floor(n % 60000 / 1000), x = n % 1000; return z(h) + ':' + z(m) + ':' + z(s) + '.' + (x < 10 ? '00' : x < 100 ? '0' : '') + x; }
    return t.replace(/(?:(\d{1,3}):)?(\d{2}):(\d{2})\.(\d{3})(\s+-->\s+)(?:(\d{1,3}):)?(\d{2}):(\d{2})\.(\d{3})/g, function (m0, h1, m1, s1, x1, sep, h2, m2, s2, x2) {
      return fmt(ms(h1, m1, s1, x1) + d) + sep + fmt(ms(h2, m2, s2, x2) + d);
    });
  }
  function ladoDoToque(x, largura) { return x < largura / 3 ? 'esq' : x > largura * 2 / 3 ? 'dir' : 'meio'; }
  function orientacaoIdeal(w, h) { return +w >= +h ? 'landscape' : 'portrait'; }
  // Pinça: afastar os dedos preenche a tela (cover), aproximar volta a ajustar (contain). null = ainda não decidiu.
  function ajusteDaPinca(escala) { return escala > 1.18 ? 'cover' : escala < 0.85 ? 'contain' : null; }
  function fmtAtraso(s) { var n = Math.round((+s || 0) * 10) / 10; return (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(1).replace('.', ',') + ' s'; }

  // ================================================================ preferências e posição (localStorage, sempre protegido)
  var VELS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
  var pref = { pos: {}, vel: 1, cue: 22 };
  function lerPref() {
    try {
      var o = JSON.parse(localStorage.getItem(CHAVE) || '{}');
      if (o && typeof o === 'object') { pref.pos = o.pos && typeof o.pos === 'object' ? o.pos : {}; pref.cue = limitar(+o.cue || 22, 14, 48); if (VELS.indexOf(+o.vel) >= 0) pref.vel = +o.vel; }
    } catch (e) { /* sem armazenamento */ }
  }
  function gravarPref() {
    try {
      var ks = Object.keys(pref.pos);
      if (ks.length > 300) ks.slice(0, ks.length - 300).forEach(function (k) { delete pref.pos[k]; });
      localStorage.setItem(CHAVE, JSON.stringify({ pos: pref.pos, cue: pref.cue, vel: pref.vel }));
    } catch (e) { /* cheio ou bloqueado */ }
  }

  if (typeof document === 'undefined') { window.PaulusVideo = { tempo: tempo, ehVideo: ehVideo, chave: chave, srt2vtt: srt2vtt, ass2vtt: ass2vtt, legendaParaVtt: legendaParaVtt, tituloDe: tituloDe, deslocarVtt: deslocarVtt, ladoDoToque: ladoDoToque, orientacaoIdeal: orientacaoIdeal, ajusteDaPinca: ajusteDaPinca, fmtAtraso: fmtAtraso }; return; }

  // ================================================================ interface
  var CSS = [
    '#vd.tocando{color:var(--a,#ffb347);border-color:var(--a,#ffb347)}',
    '.vd-pn{position:fixed;z-index:9160;top:calc(var(--hh,78px) + var(--sat,0px) + 8px);left:0;right:0;margin:0 auto;width:min(1100px,calc(100vw - 20px));height:min(720px,calc(100vh - var(--hh,78px) - var(--sat,0px) - 22px));height:min(720px,calc(100dvh - var(--hh,78px) - var(--sat,0px) - 22px));display:flex;flex-direction:column;border:1px solid rgba(255,255,255,.14);border-radius:18px;background:#000;color:#fff;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Helvetica Neue",system-ui,sans-serif;box-shadow:0 24px 70px rgba(0,0,0,.7);overflow:hidden;-webkit-font-smoothing:antialiased}',
    '.vd-pn[hidden]{display:none}.vd-pn *{box-sizing:border-box}.vd-pn button,.vd-pn input{font:inherit;color:inherit;-webkit-tap-highlight-color:transparent}',
    '.vd-corpo{flex:1;display:flex;min-height:0;position:relative}',
    '.vd-stage:focus{outline:0}.vd-stage{position:relative;flex:1;min-width:0;background:#000;display:flex;align-items:center;justify-content:center;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none}',
    '.vd-stage video{width:100%;height:100%;object-fit:contain;background:#000}.vd-stage video::cue{font-size:var(--vdcue,22px);background:rgba(0,0,0,.6)}',
    '.vd-ic{width:24px;height:24px;display:block;pointer-events:none}',
    '.vd-vazio{position:absolute;inset:0;display:flex;flex-direction:column;gap:10px;align-items:center;justify-content:center;text-align:center;padding:24px}.vd-vazio b{font-size:22px;font-weight:600;letter-spacing:-.01em}.vd-vazio p{margin:0 0 10px;max-width:380px;font-size:14px;line-height:1.4;color:rgba(235,235,245,.6)}.vd-vazio[hidden]{display:none}',
    '.vd-vazio-ic{display:grid;place-items:center;width:84px;height:84px;border-radius:50%;background:rgba(120,120,128,.28);margin-bottom:6px}.vd-vazio-ic .vd-ic{width:38px;height:38px;margin-left:4px}',
    '.vd-azul{height:44px;padding:0 24px;border:0;border-radius:22px;background:#0a84ff;color:#fff;font-size:16px;font-weight:600;cursor:pointer}.vd-azul:active{filter:brightness(.85)}',
    '.vd-fade{transition:opacity .3s ease}.vd-stage.oculto .vd-fade{opacity:0;pointer-events:none}.vd-stage.oculto{cursor:none}.vd-stage.sem .vd-mid,.vd-stage.sem .vd-r,.vd-stage.sem .vd-edge{display:none}',
    '.vd-ov{position:absolute;left:0;right:0;display:flex;align-items:center;gap:10px;padding:12px max(14px,env(safe-area-inset-right,0px)) 12px max(14px,env(safe-area-inset-left,0px))}',
    '.vd-ov.t{top:0;background:linear-gradient(rgba(0,0,0,.55),transparent);padding-bottom:28px}.vd-ov.r{bottom:0;padding:0 max(12px,env(safe-area-inset-right,0px)) calc(12px + env(safe-area-inset-bottom,0px)) max(12px,env(safe-area-inset-left,0px))}',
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
    '.vd-edge{position:absolute;top:50%;margin-top:-22px;width:44px;height:44px;z-index:2}.vd-edge.e{left:max(8px,env(safe-area-inset-left,0px))}.vd-edge.d{right:max(8px,env(safe-area-inset-right,0px));display:none}@media(pointer:coarse){.vd-edge.d{display:inline-grid}}',
    '.vd-stage.trancado .vd-ov,.vd-stage.trancado .vd-mid,.vd-stage.trancado .vd-edge{display:none}.vd-cad{position:absolute;left:max(14px,env(safe-area-inset-left,0px));top:50%;margin-top:-30px;z-index:3;width:60px;height:60px;display:none;place-items:center;border:0;border-radius:50%;color:#fff;background:rgba(60,60,67,.72);-webkit-backdrop-filter:blur(24px);backdrop-filter:blur(24px);cursor:pointer}.vd-cad .vd-ic{width:28px;height:28px}.vd-stage.trancado.cad .vd-cad{display:grid}',
    '.vd-spin{position:absolute;left:50%;top:50%;width:54px;height:54px;margin:-27px 0 0 -27px;border:4px solid rgba(255,255,255,.25);border-top-color:#fff;border-radius:50%;opacity:0;pointer-events:none;transition:opacity .2s;animation:vd-gira .8s linear infinite;animation-play-state:paused}.vd-spin.on{opacity:1;animation-play-state:running}@keyframes vd-gira{to{transform:rotate(360deg)}}',
    '.vd-hud{position:absolute;top:18%;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:12px;min-width:170px;padding:10px 16px;border-radius:20px;background:rgba(44,44,48,.72);-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);font-size:15px;font-weight:600;opacity:0;pointer-events:none;transition:opacity .2s}.vd-hud.on{opacity:1}.vd-hud i{display:block;flex:1;height:6px;border-radius:3px;background:rgba(255,255,255,.28);overflow:hidden}.vd-hud i b{display:block;height:100%;width:0;background:#fff;border-radius:3px}',
    '.vd-rip{position:absolute;top:0;bottom:0;width:34%;display:flex;align-items:center;justify-content:center;pointer-events:none;opacity:0;background:radial-gradient(circle at var(--rx,50%) 50%,rgba(255,255,255,.22),rgba(255,255,255,.08) 55%,transparent 75%);font-size:17px;font-weight:700;text-shadow:0 1px 8px rgba(0,0,0,.6)}.vd-rip.e{left:0;--rx:100%;border-radius:0 60% 60% 0}.vd-rip.d{right:0;--rx:0%;border-radius:60% 0 0 60%}.vd-rip.on{animation:vd-rip .65s ease-out}@keyframes vd-rip{0%{opacity:0}15%{opacity:1}75%{opacity:1}100%{opacity:0}}',
    '.vd-pn.cheio{touch-action:none}.vd-sinc{display:flex;align-items:center;gap:8px;margin-top:8px;font-size:13px;color:rgba(235,235,245,.7)}.vd-sinc span{flex:1;text-align:center;font-variant-numeric:tabular-nums}',
    '@media(max-width:760px){.vd-pn{top:calc(var(--hh,56px) + var(--sat,0px) + 4px);bottom:6px;left:6px;right:6px;width:auto;height:auto;border-radius:16px}.vd-lado{position:absolute;right:0;top:0;bottom:0;z-index:4}}',
    '@media(hover:none){.vd-volw{display:none}}',
    '@media(pointer:coarse){.vd-pn{top:calc(var(--hh,56px) + var(--sat,0px) + 4px);bottom:6px;left:6px;right:6px;width:auto;height:auto;border-radius:16px;overscroll-behavior:contain;touch-action:manipulation}.vd-c{width:48px;height:48px}.vd-t{min-width:48px;height:48px}.vd-chips button{height:44px}.vd-it{padding:15px 14px}.vd-pn input[type=range]{height:40px}.vd-pn input[type=range]::-webkit-slider-runnable-track{height:6px}.vd-pn input[type=range]::-webkit-slider-thumb{width:22px;height:22px;margin-top:-8px}.vd-pn input[type=range]::-moz-range-thumb{width:22px;height:22px}}',
    '@media(pointer:coarse) and (orientation:landscape) and (max-height:520px){.vd-pn{top:0;bottom:0;left:0;right:0;width:auto;height:auto;border:0;border-radius:0}.vd-lado{width:min(310px,46%)}.vd-mid button{width:60px;height:60px}.vd-mid .vd-grande{width:72px;height:72px}.vd-mid .vd-grande .vd-ic{width:48px;height:48px}}',
    '.vd-pn.cheio{position:fixed;inset:0;top:0;width:auto;height:auto;border-radius:0;border:0;z-index:9999}.vd-pn.cheio .vd-ov.t{padding-top:calc(12px + env(safe-area-inset-top,0px))}.vd-pn.cheio .vd-ov.r{padding-bottom:calc(12px + env(safe-area-inset-bottom,0px))}'
  ].join('\n');

  var ERRO_PADRAO = 'Não consegui reproduzir este arquivo. O navegador não tem o codec dele (comum em AVI, WMV, FLV e MKV com HEVC, DTS ou AC3). Converta para MP4 (H.264/AAC) ou abra no VLC ou MX Player.';
  var botao, painel, video, palco, U = {}, lista = [], idx = -1, tentativa = 0, aberto = false, loop = false, wake = null, wakeN = 0, ocultaT, avisoT, ultimoSalvo = 0, ultimoSeg = -1, ultimaSessao = 0, ultimaGravacao = 0, arrastando = false, pronto = false, ultimoToqueFim = 0, legUrl = '';
  var bloqueado = false, serie = null, pseudo = false, spinT = 0, hudT = 0, cadT = 0, miniUrl = '', legTexto = '', legAtraso = 0, sonecaT = 0, sonecaFimVideo = false, descartaMiniT = 0;
  var AJUSTES = [['Ajustar', 'contain'], ['Preencher', 'cover'], ['Esticar', 'fill']];
  var SONECAS = [['Desligada', 0], ['15 min', 15], ['30 min', 30], ['60 min', 60], ['Fim do vídeo', -1]];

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
    lock: [{ d: 'M7.5 11V8a4.5 4.5 0 0 1 9 0v3', s: 1 }, { d: 'M6 11h12a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1z', s: 1 }],
    girar: [{ d: 'M4 8h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z', s: 1 }, { d: 'M10 4.5h8a3 3 0 0 1 3 3V12M18.5 9.5L21 12l2.5-2.5', s: 1 }],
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
    function fmtVel(v) { return String(v).replace('.', ',') + '×'; }
  function setVel(v) {
    pref.vel = v; video.defaultPlaybackRate = v; video.playbackRate = v; gravarPref(); if (U.velB) U.velB.textContent = fmtVel(v);
    if (U.vel) Array.prototype.forEach.call(U.vel.children, function (c, i) { c.classList.toggle('on', VELS[i] === v); });
    aviso(fmtVel(v));
  }
  function proximaVel() { var i = VELS.indexOf(pref.vel); setVel(VELS[(i + 1 + VELS.length) % VELS.length]); }
  function aviso(m) {
    if (!U.aviso) return;
    U.aviso.textContent = m; U.aviso.classList.add('on');
    clearTimeout(avisoT); avisoT = setTimeout(function () { U.aviso.classList.remove('on'); }, 1100);
  }
  function hud(rot, v) {   // indicador com barra: volume e brilho
    if (!U.hud) return;
    U.hudRot.textContent = rot; U.hudBar.style.width = Math.round(limitar(v, 0, 1) * 100) + '%'; U.hud.classList.add('on');
    clearTimeout(hudT); hudT = setTimeout(function () { U.hud.classList.remove('on'); }, 900);
  }
  function ondinha(lado, texto) {   // retorno visual do toque duplo: metade da tela acende com o total avançado ou voltado
    var el = lado === 'esq' ? U.ripE : U.ripD; if (!el) return;
    el.textContent = texto; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  }
  function carregando(on) {   // só mostra a rodinha se demorar (não pisca a cada busca)
    clearTimeout(spinT);
    if (!U.spin) return;
    if (on) spinT = setTimeout(function () { U.spin.classList.add('on'); }, 400); else U.spin.classList.remove('on');
  }
  function bloquear(v) {
    bloqueado = typeof v === 'boolean' ? v : !bloqueado;
    palco.classList.toggle('trancado', bloqueado); palco.classList.remove('cad'); clearTimeout(cadT);
    if (bloqueado) { palco.classList.add('oculto'); aviso('Toques bloqueados'); } else { aviso('Toques liberados'); mostrarControles(); }
    try { navigator.vibrate(12); } catch (e) { /* ok */ }
  }
  function mostrarCadeado() {
    palco.classList.add('cad'); clearTimeout(cadT);
    cadT = setTimeout(function () { palco.classList.remove('cad'); }, 2600);
  }
  function mostrarControles() {
    palco.classList.remove('oculto'); clearTimeout(ocultaT);
    if (video && !video.paused) ocultaT = setTimeout(function () { palco.classList.add('oculto'); }, 3000);
  }

  // ---------------------------------------------------------------- arquivos e reprodução
  function adicionar(arquivos) {
    var novos = Array.prototype.filter.call(arquivos || [], ehVideo);
    if (!novos.length) { aviso('Nenhum vídeo encontrado'); return; }
    var primeiro = -1;
    novos.forEach(function (f) {
      var k = chave(f), j = -1;
      lista.forEach(function (p, q) { if (p.chave === k) j = q; });
      if (j < 0) { lista.push({ nome: f.name, arq: f, chave: k, url: '' }); j = lista.length - 1; }
      if (primeiro < 0) primeiro = j;
    });
    desenharLista(); carregar(primeiro);
  }
  function definirFonte(p, n) {
    if (p.url && p.url.indexOf('blob:') === 0) { try { URL.revokeObjectURL(p.url); } catch (e) { /* ok */ } }
    try { p.url = URL.createObjectURL(n === 0 ? p.arq : new Blob([p.arq], { type: MIMES[n] })); } catch (e) { p.url = ''; }
    video.src = p.url;
  }
  function carregar(i) {
    if (i < 0 || i >= lista.length) return;
    salvarPos(true); pronto = false; ultimoSalvo = 0;
    var ant = lista[idx];   // o vídeo anterior solta a memória do blob (volta a ser criado se for tocado de novo)
    if (ant && ant !== lista[i] && ant.url && ant.url.indexOf('blob:') === 0) { try { URL.revokeObjectURL(ant.url); } catch (e0) { /* ok */ } ant.url = ''; }
    idx = i; tentativa = 0;
    var p = lista[i];
    U.erro.hidden = true; U.erro.textContent = ERRO_PADRAO; U.vazio.hidden = true;
    limparLegenda();
    definirFonte(p, 0);
    U.titulo.textContent = tituloDe(p.nome); descartarMini();
    var salvo = +pref.pos[p.chave] || 0;
    video.onloadedmetadata = function () {
      if (!pronto && salvo > 5 && video.duration && salvo < video.duration - 10) { video.currentTime = salvo; aviso('Continuando de ' + tempo(salvo)); }
      pronto = true; ultimoSalvo = video.currentTime;
      montarAudio(); atualizarRestante(); clearTimeout(descartaMiniT); descartaMiniT = setTimeout(miniatura, 900);
      if (video.videoWidth === 0 && video.duration) { U.erro.textContent = 'Só o áudio deste arquivo foi reconhecido: o codec de vídeo (comum em HEVC/H.265) não é suportado por este navegador. Converta para MP4 (H.264/AAC) ou abra no VLC ou MX Player.'; U.erro.hidden = false; }
    };
    video.defaultPlaybackRate = pref.vel; video.playbackRate = pref.vel; palco.classList.remove('sem');
    var pr = video.play(); if (pr && pr.catch) pr.catch(function () { /* o usuário toca em play */ });
    desenharLista(true); mediaSession(p); mostrarControles();
  }
  function descartarMini() { clearTimeout(descartaMiniT); if (miniUrl) { try { URL.revokeObjectURL(miniUrl); } catch (e) { /* ok */ } miniUrl = ''; } }
  function miniatura() {   // um quadro do próprio vídeo vira a capa na tela de bloqueio e na notificação
    try {
      if (!video || !video.videoWidth || !('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
      var w = 256, hh = Math.max(1, Math.round(w * video.videoHeight / video.videoWidth)), cv = document.createElement('canvas'), idAtual = idx;
      cv.width = w; cv.height = hh; cv.getContext('2d').drawImage(video, 0, 0, w, hh);
      cv.toBlob(function (b) {
        if (!b || idAtual !== idx || !lista[idx]) return;
        var antiga = miniUrl; try { miniUrl = URL.createObjectURL(b); } catch (e) { return; }
        if (antiga) { try { URL.revokeObjectURL(antiga); } catch (e2) { /* ok */ } }
        mediaSession(lista[idx]);
      }, 'image/jpeg', 0.7);
    } catch (e) { /* quadro indisponível */ }
  }
  function atualizarRestante() { if (U.rem) U.rem.textContent = '−' + tempo(video && video.duration ? video.duration - video.currentTime : 0); }
  function alternar() { if (video.paused) { var pr = video.play(); if (pr && pr.catch) pr.catch(function () {}); } else video.pause(); }
  function buscar(d) {
    if (!video.duration) return;
    video.currentTime = limitar(video.currentTime + d, 0, video.duration);
    aviso((d > 0 ? '+' : '−') + Math.abs(d) + ' s');
  }
  function salvarPos(forcar) {
    var p = lista[idx]; if (!p || !pronto || !video.duration) return;
    if (!forcar && Math.abs(video.currentTime - ultimoSalvo) < 4) return;
    ultimoSalvo = video.currentTime; delete pref.pos[p.chave]; pref.pos[p.chave] = Math.floor(video.currentTime);
    var agora = Date.now();
    if (forcar || agora - ultimaGravacao > 20000) { ultimaGravacao = agora; gravarPref(); }   // gravar em disco é síncrono: não a cada 4 s
  }
  function tela(on) {
    try {
      if (wake) { var w0 = wake; wake = null; w0.release().catch(function () {}); }
      if (on && navigator.wakeLock) {
        var meu = ++wakeN;
        navigator.wakeLock.request('screen').then(function (w) { if (meu === wakeN && video && !video.paused) wake = w; else w.release().catch(function () {}); }, function () {});
      } else wakeN++;
    } catch (e) { /* sem wake lock */ }
  }
  function soltarSessao() {   // o vídeo fechado não deve continuar dono dos controles da tela de bloqueio
    if (!('mediaSession' in navigator)) return;
    ['play', 'pause', 'seekbackward', 'seekforward', 'seekto', 'enterpictureinpicture', 'previoustrack', 'nexttrack'].forEach(function (k) { try { navigator.mediaSession.setActionHandler(k, null); } catch (e) { /* ok */ } });
    try { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; } catch (e2) { /* ok */ }
    try { if (window.PaulusMusica && window.PaulusMusica.sessao) window.PaulusMusica.sessao(); } catch (e3) { /* ok */ }
  }
  function mediaSession(p) {
    if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: tituloDe(p.nome), artist: 'Paulus', artwork: miniUrl ? [{ src: miniUrl, sizes: '256x144', type: 'image/jpeg' }] : [] });
      var a = { play: function () { if (video.paused) alternar(); }, pause: function () { if (!video.paused) video.pause(); }, enterpictureinpicture: function () { pip(); }, seekto: function (d) { if (d && typeof d.seekTime === 'number' && video.duration) video.currentTime = limitar(d.seekTime, 0, video.duration); }, seekbackward: function () { buscar(-10); }, seekforward: function () { buscar(10); }, previoustrack: function () { carregar(idx - 1); }, nexttrack: function () { carregar(idx + 1); } }, k;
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
  function desenharLista(soDestaque) {
    if (!U.lista) return;
    if (soDestaque && lista.length && U.lista.children.length === lista.length) {
      var bs = U.lista.children, k;
      for (k = 0; k < bs.length; k++) bs[k].classList.toggle('on', k === idx);
      return;
    }
    U.lista.textContent = '';
    if (!lista.length) { U.lista.appendChild(h('span', { text: 'Nenhum vídeo aberto', style: 'font-size:13px;opacity:.7' })); return; }
    lista.forEach(function (p, i) { U.lista.appendChild(h('button', { type: 'button', class: 'vd-it' + (i === idx ? ' on' : ''), text: p.nome, on: { click: function () { carregar(i); } } })); });
  }
  function soltarTrack() {
    Array.prototype.slice.call(video.querySelectorAll('track')).forEach(function (t) { t.remove(); });
    if (legUrl) { try { URL.revokeObjectURL(legUrl); } catch (e) { /* ok */ } legUrl = ''; }
  }
  function limparLegenda() { soltarTrack(); legTexto = ''; legAtraso = 0; if (U.legAtr) U.legAtr.textContent = fmtAtraso(0); }
  function montarTrack(nome) {   // refaz a legenda com o atraso atual (o texto original fica guardado)
    soltarTrack();
    var tr = document.createElement('track');
    tr.kind = 'subtitles'; tr.label = nome || 'Legenda'; tr.default = true;
    legUrl = URL.createObjectURL(new Blob([deslocarVtt(legTexto, legAtraso)], { type: 'text/vtt' })); tr.src = legUrl;
    video.appendChild(tr);
    setTimeout(function () { try { tr.track.mode = 'showing'; } catch (e) { /* ok */ } }, 200);
  }
  function atrasarLegenda(d) {
    if (!legTexto) { aviso('Carregue uma legenda primeiro'); return; }
    legAtraso = d === 0 ? 0 : Math.round((legAtraso + d) * 10) / 10;
    montarTrack(); if (U.legAtr) U.legAtr.textContent = fmtAtraso(legAtraso); aviso('Legenda ' + fmtAtraso(legAtraso));
  }
  function lerLegenda(f) {
    if (!f) return;
    f.arrayBuffer().then(function (buf) {
      var txt = new TextDecoder('utf-8').decode(buf);
      if (txt.indexOf('\uFFFD') >= 0) { try { txt = new TextDecoder('windows-1252').decode(buf); } catch (e) { /* mantém utf-8 */ } }
      var vtt = legendaParaVtt(f.name, txt);
      limparLegenda(); legTexto = vtt; montarTrack(f.name);
      aviso('Legenda carregada');
    }, function () { aviso('Não consegui ler a legenda'); });
  }
  function alternarLegenda() {
    var t = video.textTracks && video.textTracks[0];
    if (!t) { U.legArq.click(); return; }
    t.mode = t.mode === 'showing' ? 'hidden' : 'showing'; aviso('Legenda ' + (t.mode === 'showing' ? 'ligada' : 'desligada'));
  }

  // ---------------------------------------------------------------- tela cheia e picture-in-picture
  function emTelaCheia() { return document.fullscreenElement || document.webkitFullscreenElement || pseudo; }
  function estadoCheia() {
    var c = !!emTelaCheia();
    painel.classList.toggle('cheio', c); trocar(U.fullB, c ? 'sair' : 'full');
    if (!c) { try { screen.orientation.unlock(); } catch (e) { /* ok */ } }
  }
  function travarGiro() {   // vídeo deitado trava em paisagem, vídeo em pé trava em retrato
    try {
      if (!screen.orientation || !screen.orientation.lock) return;
      var p = screen.orientation.lock(video && video.videoWidth ? orientacaoIdeal(video.videoWidth, video.videoHeight) : 'landscape'); if (p && p.catch) p.catch(function () { /* sem permissão para girar */ });
    } catch (e) { /* ok */ }
  }
  function entrarPseudo() { pseudo = true; estadoCheia(); travarGiro(); }   // iPhone e navegadores sem Fullscreen API em elemento: o painel ocupa a tela inteira
  function sairCheia() {
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      if (pseudo) { pseudo = false; estadoCheia(); }
    } catch (e) { pseudo = false; estadoCheia(); }
  }
  function telaCheia() {
    try {
      if (emTelaCheia()) { sairCheia(); return; }
      var fn = painel.requestFullscreen || painel.webkitRequestFullscreen;
      if (!fn) { entrarPseudo(); return; }
      var r = fn.call(painel);
      if (r && r.then) r.then(travarGiro, function () { entrarPseudo(); }); else travarGiro();
    } catch (e) { entrarPseudo(); }
  }
  function girar() {   // alterna paisagem e retrato (precisa estar em tela cheia)
    if (!emTelaCheia()) { telaCheia(); return; }
    try {
      var tipo = (screen.orientation && screen.orientation.type) || (window.innerWidth > window.innerHeight ? 'landscape-primary' : 'portrait-primary'), alvo = tipo.indexOf('landscape') === 0 ? 'portrait' : 'landscape';
      var p = screen.orientation.lock(alvo); if (p && p.catch) p.catch(function () { aviso('Gire o aparelho'); });
      aviso(alvo === 'landscape' ? 'Paisagem' : 'Retrato');
    } catch (e) { aviso('Gire o aparelho'); }
  }
  function ligarSoneca(min) {
    clearTimeout(sonecaT); sonecaFimVideo = false;
    if (min > 0) { sonecaT = setTimeout(function () { if (!video.paused) video.pause(); aviso('Soneca: vídeo pausado'); chips(U.sleep, SONECAS, 0, ligarSoneca); }, min * 60000); aviso('Pausa em ' + min + ' min'); }
    else if (min < 0) { sonecaFimVideo = true; aviso('Pausa ao fim deste vídeo'); }
    else aviso('Soneca desligada');
  }
  function pip() {
    try {
      if (document.pictureInPictureElement) document.exitPictureInPicture();
      else if (video.requestPictureInPicture) video.requestPictureInPicture().catch(function () { aviso('Picture-in-picture indisponível'); });
      else aviso('Picture-in-picture indisponível');
    } catch (e) { aviso('Picture-in-picture indisponível'); }
  }

  // ---------------------------------------------------------------- gestos
  function dedos(t) { var dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY; return Math.sqrt(dx * dx + dy * dy) || 1; }
  function setAjuste(i) {
    video.style.objectFit = AJUSTES[i][1];
    Array.prototype.forEach.call(U.fit.children, function (c, q) { c.classList.toggle('on', q === i); });
  }
  function gestos() {
    var g = null, ultimoToque = 0, tapT = 0, BORDA = 24;
    function pular(lado) {   // toque duplo e toques seguintes: cada um soma 10 s
      var d = lado === 'esq' ? -10 : 10;
      if (!video.duration) return;
      video.currentTime = limitar(video.currentTime + d, 0, video.duration);
      ondinha(lado, (d > 0 ? '+' : '−') + serie.soma + ' s');
    }
    palco.addEventListener('touchstart', function (e) {
      if (bloqueado) { mostrarCadeado(); return; }
      if (e.target.closest && e.target.closest('.vd-fade button, .vd-fade input, .vd-glass, .vd-cad')) return;
      if (e.touches.length >= 2) {   // pinça: afastar preenche a tela, aproximar ajusta
        if (g) clearTimeout(g.lp);
        g = { modo: 'pinca', d0: dedos(e.touches), ok: false, lp: 0 }; return;
      }
      var t = e.touches[0], larg = window.innerWidth || palco.clientWidth;
      g = { x: t.clientX, y: t.clientY, t: Date.now(), modo: null, tempo: video.currentTime, vol: video.volume, br: +(palco.getAttribute('data-br') || 1), nt: null, rapido: false, lp: 0, borda: t.clientX < BORDA || t.clientX > larg - BORDA };   // perto da borda o Android usa o deslize para voltar
      if (!video.paused) g.lp = setTimeout(function () { if (g && !g.modo) { g.rapido = true; video.playbackRate = Math.max(2, pref.vel); aviso('▶▶ ' + fmtVel(video.playbackRate)); try { navigator.vibrate(15); } catch (e) { /* ok */ } } }, 500);
    }, { passive: true });
    palco.addEventListener('touchmove', function (e) {
      if (!g || bloqueado) return;
      if (g.modo === 'pinca') {
        if (e.touches.length < 2 || g.ok) return;
        var a = ajusteDaPinca(dedos(e.touches) / g.d0);
        if (a) { g.ok = true; var i = a === 'cover' ? 1 : 0; setAjuste(i); aviso(AJUSTES[i][0]); try { navigator.vibrate(10); } catch (x) { /* ok */ } }
        return;
      }
      var t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y, w = palco.clientWidth || 1, hh = palco.clientHeight || 1;
      if (g.rapido || g.borda) return;
      if (!g.modo) {
        if (Math.abs(dx) > 16 && Math.abs(dx) > Math.abs(dy)) g.modo = 'pos';
        else if (Math.abs(dy) > 16) g.modo = g.x < w / 2 ? 'br' : 'vol';
        if (g.modo) clearTimeout(g.lp);
      }
      if (g.modo === 'pos' && video.duration) { g.nt = limitar(g.tempo + dx / w * 120, 0, video.duration); aviso(tempo(g.nt) + ' (' + (g.nt >= g.tempo ? '+' : '−') + Math.round(Math.abs(g.nt - g.tempo)) + ' s)'); }
      if (g.modo === 'vol') { video.volume = limitar(g.vol - dy / hh * 1.4, 0, 1); hud('Volume ' + Math.round(video.volume * 100) + '%', video.volume); }
      if (g.modo === 'br') { var b = limitar(g.br - dy / hh * 1.4, 0.3, 1.6); palco.setAttribute('data-br', b); video.style.filter = 'brightness(' + b + ')'; hud('Brilho ' + Math.round(b * 100) + '%', (b - 0.3) / 1.3); }
    }, { passive: true });
    palco.addEventListener('touchend', function (e) {
      if (!g) return;
      if (g.modo === 'pinca') { if (!e.touches || e.touches.length === 0) { g = null; ultimoToqueFim = Date.now(); } return; }
      var m = g.modo, x = g.x, agora = Date.now();
      clearTimeout(g.lp);
      if (g.rapido) { video.playbackRate = pref.vel; ultimoToqueFim = agora; g = null; return; }
      if (m === 'pos' && g.nt != null) video.currentTime = g.nt;
      if (!m && agora - g.t < 300) {
        var lado = ladoDoToque(x, palco.clientWidth || 1);
        if (serie && agora - serie.t < 650 && lado !== 'meio' && lado === serie.lado) {   // série: cada toque seguido soma mais 10 s
          clearTimeout(tapT); serie.soma += 10; serie.t = agora; pular(lado); ultimoToque = 0;
        } else if (agora - ultimoToque < 300) {
          clearTimeout(tapT);
          if (lado === 'meio') { alternar(); serie = null; } else { serie = { lado: lado, soma: 10, t: agora }; pular(lado); }
          ultimoToque = 0;
        } else {
          serie = null; ultimoToque = agora;
          tapT = setTimeout(function () { if (palco.classList.contains('oculto')) mostrarControles(); else palco.classList.add('oculto'); }, 280);
        }
      }
      ultimoToqueFim = Date.now(); g = null;
    });
    palco.addEventListener('touchcancel', function () { if (g) { clearTimeout(g.lp); if (g.rapido) video.playbackRate = pref.vel; } g = null; });
    palco.addEventListener('mousemove', mostrarControles);
    palco.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('.vd-cad')) return;
      if (bloqueado) { mostrarCadeado(); return; }
      if (Date.now() - ultimoToqueFim < 800 || (e.target.closest && e.target.closest('.vd-ov, .vd-erro, .vd-edge'))) return;   // o toque já foi tratado nos gestos
      try { palco.focus({ preventScroll: true }); } catch (x) { /* ok */ }
      alternar();
    });
    palco.addEventListener('dblclick', function (e) { if (bloqueado || Date.now() - ultimoToqueFim < 800 || (e.target.closest && e.target.closest('.vd-ov, .vd-edge'))) return; telaCheia(); });
  }

  // ---------------------------------------------------------------- montagem
  function criarPainel() {
    video = h('video', { playsinline: '', preload: 'auto' });
    try { video.autoPictureInPicture = true; } catch (e) { /* ok */ }
    U.vazio = h('div', { class: 'vd-vazio' }, [h('div', { class: 'vd-vazio-ic' }, [ico('play')]), h('b', { text: 'Vídeos' }),
      h('p', { text: 'MP4, WebM, MOV, 3GP, MKV e outros que o seu aparelho consegue decodificar. Arraste arquivos para cá ou toque no botão. Tudo é reproduzido no aparelho; nada é enviado.' }),
      h('button', { type: 'button', class: 'vd-azul', text: 'Abrir vídeos', on: { click: function () { U.arq.click(); } } })]);
    U.aviso = h('div', { class: 'vd-aviso', 'aria-live': 'polite' });
    U.erro = h('div', { class: 'vd-erro', hidden: true, role: 'alert', text: ERRO_PADRAO });
    U.solta = h('div', { class: 'vd-solta', hidden: true, text: 'Solte aqui para abrir os vídeos' });
    U.spin = h('div', { class: 'vd-spin', 'aria-hidden': 'true' });
    U.hudRot = h('span'); U.hudBar = h('b'); U.hud = h('div', { class: 'vd-hud', 'aria-hidden': 'true' }, [U.hudRot, h('i', {}, [U.hudBar])]);
    U.ripE = h('div', { class: 'vd-rip e', 'aria-hidden': 'true' }); U.ripD = h('div', { class: 'vd-rip d', 'aria-hidden': 'true' });
    U.cad = h('button', { type: 'button', class: 'vd-cad', 'aria-label': 'Liberar os toques', title: 'Toque para liberar', on: { click: function (e) { e.stopPropagation(); bloquear(false); } } }, [ico('lock')]);
    U.titulo = h('span', { class: 'vd-tit' });
    U.play = h('button', { type: 'button', class: 'vd-grande', 'aria-label': 'Tocar ou pausar', title: 'Tocar ou pausar', on: { click: alternar } }, [ico('play')]);
    U.barra = h('input', { type: 'range', min: '0', max: '1000', value: '0', step: '1', 'aria-label': 'Posição do vídeo' });
    U.cur = h('span', { class: 'vd-tm', text: '0:00' }); U.rem = h('span', { class: 'vd-tm d', text: '−0:00' });
    U.barra.addEventListener('input', function () { arrastando = true; pintar(U.barra); if (video.duration) { var q = U.barra.value / 1000 * video.duration; U.cur.textContent = tempo(q); U.rem.textContent = '−' + tempo(video.duration - q); aviso(tempo(q)); } });
    U.barra.addEventListener('change', function () { if (video.duration) video.currentTime = U.barra.value / 1000 * video.duration; arrastando = false; });
    ['touchstart', 'pointerdown'].forEach(function (n) { U.barra.addEventListener(n, function (e) { e.stopPropagation(); }); });

    U.arq = h('input', { type: 'file', accept: 'video/*,.mkv,.avi,.mov,.wmv,.flv,.3gp,.ts,.m2ts,.mts,.mpg,.mpeg,.ogv,.webm,.mp4,.m4v,.divx,.vob', multiple: true, hidden: true, on: { change: function (e) { adicionar(e.target.files); e.target.value = ''; } } });
    U.legArq = h('input', { type: 'file', accept: '.srt,.vtt,.ass,.ssa,.txt', hidden: true, on: { change: function (e) { lerLegenda(e.target.files[0]); e.target.value = ''; } } });

    U.vel = h('div', { class: 'vd-chips' }); U.fit = h('div', { class: 'vd-chips' }); U.aud = h('div', { class: 'vd-chips' }); U.lista = h('div', { style: 'display:flex;flex-direction:column;gap:6px' });
    U.cue = h('input', { type: 'range', min: '14', max: '48', value: String(pref.cue), 'aria-label': 'Tamanho da legenda', on: { input: function (e) { pref.cue = +e.target.value; painel.style.setProperty('--vdcue', pref.cue + 'px'); pintar(e.target); gravarPref(); } } });
    U.rep = h('button', { type: 'button', text: 'Repetir: não', on: { click: function () { loop = !loop; video.loop = loop; U.rep.textContent = 'Repetir: ' + (loop ? 'sim' : 'não'); U.rep.classList.toggle('on', loop); } } });
    VELS.forEach(function (v) { U.vel.appendChild(h('button', { type: 'button', class: v === pref.vel ? 'on' : '', text: fmtVel(v), on: { click: function () { setVel(v); } } })); });
    AJUSTES.forEach(function (m, i) {
      U.fit.appendChild(h('button', { type: 'button', class: i ? '' : 'on', text: m[0], on: { click: function () { setAjuste(i); } } }));
    });
    U.sleep = h('div', { class: 'vd-chips' }); chips(U.sleep, SONECAS, 0, ligarSoneca);
    U.legAtr = h('span', { text: fmtAtraso(0), 'aria-live': 'polite' });
    var sinc = h('div', { class: 'vd-sinc' }, [h('div', { class: 'vd-chips' }, [h('button', { type: 'button', text: '−0,5 s', 'aria-label': 'Legenda 0,5 segundo mais cedo', on: { click: function () { atrasarLegenda(-0.5); } } })]), U.legAtr, h('div', { class: 'vd-chips' }, [h('button', { type: 'button', text: '+0,5 s', 'aria-label': 'Legenda 0,5 segundo mais tarde', on: { click: function () { atrasarLegenda(0.5); } } }), h('button', { type: 'button', text: 'Zerar', on: { click: function () { atrasarLegenda(0); } } })])]);
    var chipsRep = h('div', { class: 'vd-chips' }, [U.rep]);
    U.lado = h('div', { class: 'vd-lado', hidden: true }, [
      h('button', { type: 'button', class: 'vd-azul', text: 'Abrir vídeos', on: { click: function () { U.arq.click(); } } }),
      h('div', {}, [h('h4', { text: 'Velocidade' }), U.vel]), h('div', {}, [h('h4', { text: 'Imagem' }), U.fit]),
      h('div', {}, [h('h4', { text: 'Legenda' }), h('div', { class: 'vd-chips' }, [
        h('button', { type: 'button', text: 'Carregar arquivo', on: { click: function () { U.legArq.click(); } } }),
        h('button', { type: 'button', text: 'Desligar', on: { click: function () { Array.prototype.forEach.call(video.textTracks || [], function (t) { t.mode = 'hidden'; }); } } })]), h('div', { style: 'margin-top:8px' }, [U.cue]), sinc]),
      h('div', {}, [h('h4', { text: 'Áudio' }), U.aud]), h('div', {}, [h('h4', { text: 'Dormir' }), U.sleep]), h('div', {}, [h('h4', { text: 'Outros' }), chipsRep]),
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
    var travaB = ib('lock', 'Bloquear os toques', function () { bloquear(true); }, 'vd-c vd-edge e vd-fade'), giraB = ib('girar', 'Girar a tela', girar, 'vd-c vd-edge d vd-fade');
    palco = h('div', { class: 'vd-stage oculto sem', tabindex: '-1' }, [video, U.vazio, U.ripE, U.ripD, U.spin, U.hud, U.aviso, U.erro, topo, meio, travaB, giraB, rodape, U.cad, U.solta]);
    painel = h('div', { class: 'vd-pn', role: 'dialog', 'aria-label': 'Vídeos', hidden: true }, [h('div', { class: 'vd-corpo' }, [palco, U.lado]), U.arq, U.legArq]);
    pintar(U.vol); pintar(U.barra); pintar(U.cue);
    painel.style.setProperty('--vdcue', pref.cue + 'px');
    document.body.appendChild(painel);
    gestos();
    desenharLista();

    video.addEventListener('error', function () {
      var p = lista[idx]; if (!p || !video.getAttribute('src')) return;
      var cod = video.error ? video.error.code : 0;
      if (cod === 3 && video.readyState > 0) { U.erro.textContent = 'Houve um erro ao decodificar este trecho do vídeo (arquivo danificado ou codec incompleto). Tente avançar alguns segundos ou converta para MP4 (H.264/AAC).'; U.erro.hidden = false; return; }
      if (video.readyState === 0 && tentativa < MIMES.length - 1) { tentativa++; definirFonte(p, tentativa); var pr = video.play(); if (pr && pr.catch) pr.catch(function () {}); return; }
      U.erro.textContent = ERRO_PADRAO; U.erro.hidden = false;
    });
    video.addEventListener('timeupdate', function () {
      var d = video.duration, t = video.currentTime;
      if (aberto && !document.hidden) {   // painel fechado ou aba em segundo plano: nada para pintar
        if (!arrastando && d) { U.barra.value = t / d * 1000; pintar(U.barra); }
        var seg = Math.floor(t);
        if (seg !== ultimoSeg) { ultimoSeg = seg; U.cur.textContent = tempo(t); atualizarRestante(); }
      }
      salvarPos(false);
      var agora = Date.now();
      if (agora - ultimaSessao > 1000) {   // a tela de bloqueio não precisa de mais de uma atualização por segundo
        ultimaSessao = agora;
        try { if (d && isFinite(d) && navigator.mediaSession.setPositionState) navigator.mediaSession.setPositionState({ duration: d, position: limitar(t, 0, d), playbackRate: video.playbackRate || 1 }); } catch (e) { /* ok */ }
      }
    });
    video.addEventListener('durationchange', atualizarRestante);
    ['waiting', 'seeking', 'stalled'].forEach(function (n) { video.addEventListener(n, function () { if (video.readyState < 3 || n !== 'stalled') carregando(true); }); });
    ['playing', 'canplay', 'seeked', 'loadeddata', 'pause', 'error', 'emptied'].forEach(function (n) { video.addEventListener(n, function () { carregando(false); }); });
    video.addEventListener('leavepictureinpicture', function () { if (!aberto) { if (!video.paused) video.pause(); soltarSessao(); } });
    video.addEventListener('volumechange', function () { trocar(U.mudo, video.muted || video.volume === 0 ? 'mute' : 'vol'); U.vol.value = video.muted ? 0 : Math.round(video.volume * 100); pintar(U.vol); });
    video.addEventListener('play', function () {
      trocar(U.play, 'pause'); botao.classList.add('tocando'); mostrarControles(); tela(true);
      try { if (window.PaulusMusica && window.PaulusMusica.estado().tocando) window.PaulusMusica.pausar(); } catch (e) { /* ok */ }   // dois sons ao mesmo tempo não
      if (lista[idx]) mediaSession(lista[idx]);
      try { navigator.mediaSession.playbackState = 'playing'; } catch (e2) { /* ok */ }
    });
    video.addEventListener('pause', function () { trocar(U.play, 'play'); botao.classList.remove('tocando'); mostrarControles(); tela(false); salvarPos(true); try { navigator.mediaSession.playbackState = 'paused'; } catch (e) { /* ok */ } });
    video.addEventListener('ended', function () { var p = lista[idx]; if (p) { pref.pos[p.chave] = 0; gravarPref(); } if (sonecaFimVideo) { sonecaFimVideo = false; chips(U.sleep, SONECAS, 0, ligarSoneca); aviso('Soneca: fim do vídeo'); return; } if (idx < lista.length - 1) carregar(idx + 1); });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { try { salvarPos(true); } catch (e) { /* ok */ } return; }   // indo para segundo plano: guarda onde parou
      if (video && !video.paused) tela(true);
      if (aberto && video) { ultimoSeg = -1; U.cur.textContent = tempo(video.currentTime); atualizarRestante(); if (video.duration) { U.barra.value = video.currentTime / video.duration * 1000; pintar(U.barra); } }
    });
    window.addEventListener('pagehide', function () { try { salvarPos(true); } catch (e) { /* ok */ } });
    document.addEventListener('keydown', function (e) {
      if (!aberto) return;
      if (e.key === 'Escape') { if (emTelaCheia()) return; e.stopPropagation(); mostrar(false); try { botao.focus(); } catch (x) { /* ok */ } return; }
      var t = e.target, tag = t && t.tagName;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!(painel.contains(t) || t === document.body) || tag === 'INPUT' || tag === 'TEXTAREA' || (tag === 'BUTTON' && e.key === ' ')) return;
      if (bloqueado) return;
      if (e.key === ' ' || e.key === 'k' || e.key === 'K') { e.preventDefault(); alternar(); }
      else if (e.key === 'j' || e.key === 'J') buscar(-10);
      else if (e.key === 'l' || e.key === 'L') buscar(10);
      else if (e.key === '>' || e.key === '.') { var iv = VELS.indexOf(pref.vel); if (iv < VELS.length - 1) setVel(VELS[iv + 1]); }
      else if (e.key === '<' || e.key === ',') { var iw = VELS.indexOf(pref.vel); if (iw > 0) setVel(VELS[iw - 1]); }
      else if (e.key >= '0' && e.key <= '9' && video.duration) { video.currentTime = video.duration * (+e.key) / 10; aviso(tempo(video.currentTime)); }
      else if (e.key === 'c' || e.key === 'C') alternarLegenda();
      else if (e.key === 'p' || e.key === 'P') pip();
      else if (e.key === 'ArrowRight') { e.preventDefault(); buscar(10); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); buscar(-10); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); video.volume = limitar(video.volume + 0.1, 0, 1); aviso('Volume ' + Math.round(video.volume * 100) + '%'); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); video.volume = limitar(video.volume - 0.1, 0, 1); aviso('Volume ' + Math.round(video.volume * 100) + '%'); }
      else if (e.key === 'f' || e.key === 'F') telaCheia();
      else if (e.key === 'm' || e.key === 'M') { video.muted = !video.muted; aviso(video.muted ? 'Mudo' : 'Som'); }
    }, true);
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
    var antes = aberto; aberto = typeof v === 'boolean' ? v : !aberto; painel.hidden = !aberto;
    botao.setAttribute('aria-expanded', String(aberto)); botao.classList.toggle('on', aberto);
    if (aberto && !antes) empilhar(fecharPeloVoltar);
    if (!aberto) { desempilhar(fecharPeloVoltar); if (emTelaCheia()) sairCheia(); salvarPos(true); if (bloqueado) bloquear(false); if (document.pictureInPictureElement) return; if (!video.paused) video.pause(); soltarSessao(); return; }   // em picture-in-picture o vídeo segue tocando na janelinha
    mostrarControles();
    if (video && video.duration) { ultimoSeg = -1; U.cur.textContent = tempo(video.currentTime); atualizarRestante(); U.barra.value = video.currentTime / video.duration * 1000; pintar(U.barra); }
  }
  function fecharPeloVoltar() { if (!U.lado.hidden) { U.lado.hidden = true; empilhar(fecharPeloVoltar); return; } if (pseudo) { sairCheia(); empilhar(fecharPeloVoltar); return; } mostrar(false); }
  function iniciar() {
    botao = document.getElementById('vd'); if (!botao) return;
    lerPref();
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    botao.addEventListener('click', function () { mostrar(); });
  }

  window.PaulusVideo = {
    tempo: tempo, ehVideo: ehVideo, chave: chave, srt2vtt: srt2vtt, ass2vtt: ass2vtt, legendaParaVtt: legendaParaVtt,
    tituloDe: tituloDe, deslocarVtt: deslocarVtt, ladoDoToque: ladoDoToque, orientacaoIdeal: orientacaoIdeal, ajusteDaPinca: ajusteDaPinca, fmtAtraso: fmtAtraso,
    abrir: mostrar, tocar: function () { if (video && video.paused) alternar(); }, pausar: function () { if (video && !video.paused) video.pause(); },
    estado: function () { var p = lista[idx]; return { aberto: aberto, tocando: !!video && !video.paused, arquivo: p ? p.nome : '', total: lista.length }; },
    adicionar: adicionar
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();

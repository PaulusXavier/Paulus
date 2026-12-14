// Câmera do console: abre a câmera do aparelho, tira UMA foto e entrega ao mesmo caminho do anexo de imagem (console/docs.js reduz e tira EXIF/GPS;
// worker/visao.mjs lê). Nada é gravado: o vídeo nunca sai do aparelho, só a foto reduzida segue, e só quando a pessoa envia a pergunta.
// Sem getUserMedia (navegador antigo, página sem HTTPS), cai no seletor nativo com capture="environment", que abre o app de câmera do celular.
// Não é "câmera ao vivo" contínua: é "aponte, toque, pergunte", que gasta uma leitura de visão por foto.
(function () {
  'use strict';
  var btn = document.getElementById('cam');
  if (!btn) return;
  var PC = function () { return window.PaulusConsole; };
  var ativo = null;   // { quadro, video, fluxo, face }

  function aviso(t) { var c = PC(); if (c && c.aviso) c.aviso(t); }
  function parar() {
    if (!ativo) return;
    try { ativo.fluxo.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { /* já parado */ }
    try { document.removeEventListener('keydown', ativo.tecla, true); } catch (e) { /* sem ouvinte */ }
    if (ativo.quadro && ativo.quadro.parentNode) ativo.quadro.parentNode.removeChild(ativo.quadro);
    var voltar = ativo.voltar; ativo = null;
    if (voltar && voltar.focus) voltar.focus();
  }
  function el(tag, estilo, texto) { var e = document.createElement(tag); if (estilo) e.style.cssText = estilo; if (texto) e.textContent = texto; return e; }
  function botao(rotulo, estilo, acao) { var b = el('button', estilo, rotulo); b.type = 'button'; b.addEventListener('click', acao); return b; }

  // Pede o fluxo; tenta a câmera traseira primeiro e cai para qualquer câmera.
  function abrirFluxo(face) {
    var md = navigator.mediaDevices;
    return md.getUserMedia({ video: { facingMode: { ideal: face }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .catch(function () { return md.getUserMedia({ video: true, audio: false }); });
  }
  function trocarFluxo(face) {
    if (!ativo) return;
    var antigo = ativo.fluxo;
    abrirFluxo(face).then(function (fl) {
      if (!ativo) { fl.getTracks().forEach(function (t) { t.stop(); }); return; }
      try { antigo.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { /* já parado */ }
      ativo.fluxo = fl; ativo.face = face; ativo.video.srcObject = fl;
    }).catch(function () { aviso('Não consegui trocar de câmera.'); });
  }
  // Congela o quadro atual num canvas e entrega como arquivo JPEG. Devolve null se o vídeo ainda não tem imagem.
  function tirar(depois) {
    if (!ativo) return;
    var v = ativo.video, w = v.videoWidth, hh = v.videoHeight;
    if (!w || !hh) { aviso('A câmera ainda está abrindo. Tente de novo em um instante.'); return; }
    var cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
    cv.getContext('2d').drawImage(v, 0, 0, w, hh);
    cv.toBlob(function (blob) {
      if (!blob) { aviso('Não consegui capturar a foto.'); return; }
      var arq = new File([blob], 'foto-camera.jpg', { type: 'image/jpeg', lastModified: Date.now() });
      parar();
      var c = PC(); if (!c) return;
      c.adicionar([arq]);
      if (depois) c.enviar(); else { var q = document.getElementById('q'); if (q) q.focus(); }
    }, 'image/jpeg', 0.92);
  }

  function abrir() {
    var c = PC();
    if (!c) return;
    if (c.ocupado && c.ocupado()) { aviso('Espere o Paulus terminar a resposta atual.'); return; }
    if (ativo) return;
    var md = navigator.mediaDevices;
    if (!md || !md.getUserMedia) { seletorNativo(); return; }
    var voltar = document.activeElement;
    var quadro = el('div', 'position:fixed;inset:0;z-index:9999;background:rgba(2,8,14,.94);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:16px;');
    quadro.setAttribute('role', 'dialog'); quadro.setAttribute('aria-modal', 'true'); quadro.setAttribute('aria-label', 'Câmera');
    var video = el('video', 'max-width:100%;max-height:62vh;border-radius:12px;background:#000;');
    video.setAttribute('playsinline', ''); video.muted = true; video.autoplay = true;
    var nota = el('p', 'color:#cfe;font:14px/1.4 system-ui,sans-serif;max-width:34em;text-align:center;margin:0;',
      'A foto é reduzida neste aparelho e enviada à IA só quando você enviar a pergunta; não é gravada. Não fotografe rosto, nome ou documento de pessoa atendida.');
    var fila = el('div', 'display:flex;gap:10px;flex-wrap:wrap;justify-content:center;');
    var est = 'min-height:44px;padding:10px 18px;border-radius:10px;border:1px solid #6cc;background:#0b2a33;color:#e8ffff;font:600 15px system-ui,sans-serif;cursor:pointer;';
    var bFoto = botao('📷 Tirar foto', est, function () { tirar(false); });
    var bPerg = botao('Tirar e enviar', est, function () { tirar(true); });
    var bTroca = botao('Trocar câmera', est, function () { trocarFluxo(ativo && ativo.face === 'environment' ? 'user' : 'environment'); });
    var bFecha = botao('Cancelar', est, parar);
    [bFoto, bPerg, bTroca, bFecha].forEach(function (b) { fila.appendChild(b); });
    quadro.appendChild(video); quadro.appendChild(nota); quadro.appendChild(fila);
    document.body.appendChild(quadro);
    var tecla = function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); parar(); } };
    document.addEventListener('keydown', tecla, true);
    ativo = { quadro: quadro, video: video, fluxo: { getTracks: function () { return []; } }, face: 'environment', tecla: tecla, voltar: voltar };
    bFoto.focus();
    abrirFluxo('environment').then(function (fl) {
      if (!ativo || ativo.quadro !== quadro) { fl.getTracks().forEach(function (t) { t.stop(); }); return; }
      ativo.fluxo = fl; video.srcObject = fl;
      var p = video.play(); if (p && p.catch) p.catch(function () { /* o autoplay já cobre */ });
    }).catch(function (e) {
      parar();
      var negado = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
      aviso(negado ? 'Não consegui abrir a câmera. Confira a permissão do navegador para este site.' : 'Não encontrei uma câmera neste aparelho.');
      if (!negado) seletorNativo();
    });
  }

  // Alternativa sem getUserMedia: o seletor do sistema, com a câmera como primeira opção em celulares.
  var seletor = null;
  function seletorNativo() {
    if (!seletor) {
      seletor = document.createElement('input'); seletor.type = 'file'; seletor.accept = 'image/*'; seletor.setAttribute('capture', 'environment');
      seletor.style.cssText = 'position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;'; seletor.tabIndex = -1; seletor.setAttribute('aria-hidden', 'true');
      seletor.addEventListener('change', function () {
        var c = PC(); if (c && seletor.files && seletor.files.length) c.adicionar([seletor.files[0]]);
        seletor.value = '';
      });
      document.body.appendChild(seletor);
    }
    seletor.click();
  }

  btn.addEventListener('click', abrir);
  window.PaulusCamera = { abrir: abrir, fechar: parar };
})();

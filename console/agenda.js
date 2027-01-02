/* Agenda do Paulus — mesma agenda do Argo SUAS (feriados, pagamentos, datas do MDS, anotações com hora, tipo,
   repetição e conclusão) num visual de painel tecnológico.

   SINCRONIZAÇÃO: usa o MESMO projeto Firebase do Argo ("agenda-boa-vista") e o MESMO caminho
   agendas/{código}/notes/{AAAA-MM-DD}, com o mesmo formato de documento ({ entries: [...] }) e a mesma cifragem das
   anotações (enc1 ou enc2, chave derivada da senha da equipe do Argo). Com o mesmo código e a mesma senha, o que se anota aqui
   aparece no Argo e vice-versa. A senha nunca é gravada em disco; só a chave fica na memória (e na sessão da aba). */
(function () {
  'use strict';

  /* ---------- configuração ---------- */
  // Config pública do app web do Firebase (a mesma que está no js/app.js do Argo). Não é segredo: quem protege os
  // dados são as regras do Firestore, o código de sincronização e a cifragem das anotações.
  var FIREBASE_CONFIG = {
    apiKey: 'AIzaSyDiqeeApAASF0GUPv940EpITwIPtkZ65jA',
    authDomain: 'agenda-boa-vista.firebaseapp.com',
    projectId: 'agenda-boa-vista',
    storageBucket: 'agenda-boa-vista.firebasestorage.app',
    messagingSenderId: '1008550278960',
    appId: '1:1008550278960:web:59f247b9dfe549f3babaf5'
  };
  var CDN = ['https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js', 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js'];
  var STORE = 'paulus.agenda.v1', CODE = 'paulus.agenda.codigo', VIEW = 'paulus.agenda.visao', DIRTY = 'paulus.agenda.pendentes', SKEY = 'paulus.agenda.chave';
  var KEY_TTL = 12 * 3600 * 1000;
  var MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  var WEEK = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  var CATS = {
    atendimento: { label: 'Atendimento', color: '#37e6ff' },
    visita: { label: 'Visita', color: '#ffb347' },
    grupo: { label: 'Grupo', color: '#b48cff' },
    reuniao: { label: 'Reunião', color: '#6ee7a8' },
    prazo: { label: 'Prazo', color: '#ff6b5e' }
  };
  var WD = { dom: 0, domingo: 0, seg: 1, segunda: 1, ter: 2, terca: 2, 'terça': 2, qua: 3, quarta: 3, qui: 4, quinta: 4, sex: 5, sexta: 5, sab: 6, sabado: 6, 'sábado': 6, 'sáb': 6 };

  /* ---------- estado ---------- */
  var state = { days: {}, locked: {}, dirty: {}, code: '', key: null, db: null, unsub: null, sync: 'off', lastSync: null, connecting: '' };
  var ui = null, month = new Date(), chosen = new Date(), tab = 'month', armed = null, armTimer = null, alerted = {};
  var bs = { estado: '', ordem: 'relevancia' }, hlQ = null;
  var view = { week: false, hideDone: false, dots: false, full: false, side: true, fs: true, cat: '' };

  /* ---------- utilidades ---------- */
  function pad(n) { return String(n).padStart(2, '0'); }
  function key(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function day(k) { var p = k.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2], 12); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function dlabel(d, o) { return d.toLocaleDateString('pt-BR', o || { day: '2-digit', month: '2-digit' }); }
  function rows(k) { return state.days[k] || []; }
  function q(s) { return ui.querySelector(s); }
  function cleanCat(c) { return typeof c === 'string' && Object.prototype.hasOwnProperty.call(CATS, c) ? c : ''; }
  function cleanTime(t) { return typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t) ? t : ''; }
  function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (_) { /* sem armazenamento */ } }
  /* ---------- celular: tela pequena, vibração, número no ícone ---------- */
  function isMobile() { try { return !!(window.matchMedia && window.matchMedia('(max-width:700px)').matches); } catch (_) { return false; } }
  function buzz(p) { try { if (navigator.vibrate && (typeof prefs === 'undefined' || prefs.vib !== false)) navigator.vibrate(p || 12); } catch (_) { /* sem vibração */ } }
  // Número de pendências no ícone do app instalado (Android e iPhone 16.4+). Só conta com a agenda destrancada.
  function updateBadge() {
    try {
      if (!state.key || !navigator.setAppBadge) return;
      var n = rows(key(new Date())).filter(function (e) { return !e.done; }).length + lateList().length;
      var r = n > 0 ? navigator.setAppBadge(n) : (navigator.clearAppBadge ? navigator.clearAppBadge() : null);
      if (r && r.catch) r.catch(function () { /* sem selo */ });
    } catch (_) { /* sem selo */ }
  }
  function monthDots(y, m, info) {
    var p = y + '-' + pad(m + 1), has = {};
    Object.keys(info.map).forEach(function (k) { if (k.indexOf(p) === 0) has[info.map[k][1]] = 1; });
    if (Object.keys(mds()).some(function (k) { return k.indexOf(p) === 0; })) has.mds = 1;
    if (Object.keys(state.days).some(function (k) { return k.indexOf(p) === 0 && state.days[k].length; })) has.nota = 1;
    return '<span class="ag-mdots" aria-hidden="true">' + Object.keys(has).map(function (t) { return '<i class="' + esc(t) + '"></i>'; }).join('') + '</span>';
  }
  function order(entries) {
    return entries.map(function (e, i) { return i; }).sort(function (a, b) {
      var ta = cleanTime(entries[a].time), tb = cleanTime(entries[b].time);
      if (ta && tb) return ta < tb ? -1 : ta > tb ? 1 : a - b;
      if (ta) return -1; if (tb) return 1; return a - b;
    });
  }

  /* ---------- visão: filtro por tipo, rótulos de dia, pontos ---------- */
  function catOk(e) { return !view.cat || cleanCat(e.cat) === view.cat; }
  function dayDiff(k) { var t = new Date(); return Math.round((day(k) - new Date(t.getFullYear(), t.getMonth(), t.getDate(), 12)) / 86400000); }
  function relDay(k) { var n = dayDiff(k); return n === 0 ? 'Hoje' : n === 1 ? 'Amanhã' : n === -1 ? 'Ontem' : n > 1 && n <= 7 ? 'Em ' + n + ' dias' : n < -1 && n >= -7 ? 'Há ' + (-n) + ' dias' : ''; }
  function addDays(k, n) { var d = day(k); d.setDate(d.getDate() + n); return key(d); }
  function dotsHtml(vis) {
    if (!vis.length) return '';
    var max = 8, ord = order(vis);
    return '<span class="ag-dots">' + ord.slice(0, max).map(function (i) { var e = vis[i], c = cleanCat(e.cat); return '<i class="' + (e.done ? 'dn' : '') + '" style="--cat:' + (c ? CATS[c].color : '#7fb7c4') + '"></i>'; }).join('') + (ord.length > max ? '<em>+' + (ord.length - max) + '</em>' : '') + '</span>';
  }
  function progressHtml(all) {
    if (!all.length) return '';
    var d = all.filter(function (e) { return e.done; }).length, pct = Math.round(d / all.length * 100);
    return '<div class="ag-prog" role="img" aria-label="' + d + ' de ' + all.length + ' concluídas"><i style="width:' + pct + '%"></i></div><p class="ag-small ag-progt">' + d + ' de ' + all.length + ' concluída' + (all.length === 1 ? '' : 's') + '</p>';
  }

  /* ---------- datas oficiais (feriados, pagamentos) e datas do MDS ---------- */
  function easter(y) {
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    var h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    var mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(y, mo - 1, da, 12);
  }
  // Ano sem cadastro oficial: só o que é previsível (feriados fixos e os que dependem da Páscoa). Pagamentos e pontes NÃO são inventados.
  function computeYear(y) {
    var out = {}, F = 'feriado', Q = 'facultativo';
    [[1, 1, 'CONF.'], [1, 20, 'S. SEB.'], [4, 21, 'TIR.'], [5, 1, 'TRAB.'], [6, 29, 'S. PED.'], [7, 9, 'B. VIST.'], [9, 7, 'IND.'], [10, 5, 'ROR.'], [10, 12, 'APAR.'], [10, 28, 'SERV.'],
      [11, 2, 'FIN.'], [11, 15, 'REP.'], [11, 20, 'C. NEG.'], [12, 8, 'CONC.'], [12, 25, 'NATAL']].forEach(function (r) { out[y + '-' + pad(r[0]) + '-' + pad(r[1])] = [r[2], F]; });
    var e = easter(y);
    function rel(n, l, t) { var d = new Date(e); d.setDate(d.getDate() + n); out[key(d)] = [l, t]; }
    rel(-48, 'CAR.', Q); rel(-47, 'CAR.', Q); rel(-46, 'CIN.', Q); rel(-2, 'PAIX.', F); rel(60, 'CORP.', F);
    return out;
  }
  var yearCache = {};
  function yearData(y) {
    if (!yearCache[y]) {
      var A = window.PaulusAgendaDatas || {}, reg = (A.anos || {})[y];
      yearCache[y] = { map: reg || computeYear(y), estimated: !reg };
    }
    return yearCache[y];
  }
  function official(k) { return yearData(+k.slice(0, 4)).map[k] || null; }
  function officialName(k) { var o = official(k), n = (window.PaulusAgendaDatas || {}).nomes || {}; return o ? (n[o[0]] || o[0]) : ''; }
  var mdsByDay = null;
  function mds() {
    if (mdsByDay) return mdsByDay;
    mdsByDay = {};
    var M = window.ARGO_MDS || {};
    (Array.isArray(M.datas) ? M.datas : []).forEach(function (it) {
      if (!it || typeof it.d !== 'string' || typeof it.t !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(it.d)) return;
      (mdsByDay[it.d] = mdsByDay[it.d] || []).push(it);
    });
    return mdsByDay;
  }
  function mdsCat(it) { var M = window.ARGO_MDS || {}; return (M.categorias && M.categorias[it.cat]) || 'MDS'; }
  function mdsSource(it) { var M = window.ARGO_MDS || {}; return it.f && M.fontes ? M.fontes[it.f] : null; }
  function mdsText(it) { return (it.prev ? '~ ' : '') + it.t; }

  /* ---------- cifragem (idêntica à do Argo: enc1 e enc2) ---------- */
  // Senha forte: cole aqui o MESMO bloco "strong" do js/auth-config.js do Argo ({ salt, iterations, hash }), no lugar de null.
  // Com null, grava enc1 como antes. Com o bloco, grava enc2 e continua lendo o enc1 antigo (mesma senha).
  var FORTE = window.PAULUS_AGENDA_FORTE || /* bloco strong */ null;
  // ChaCha20-Poly1305 (RFC 8439), copiado sem alterações do js/app.js do Argo.
  function argoChaChaBlock(key32, counter, nonce12) {
    const s = new Uint32Array(16);
    s[0] = 0x61707865; s[1] = 0x3320646e; s[2] = 0x79622d32; s[3] = 0x6b206574;
    const kv = new DataView(key32.buffer, key32.byteOffset, 32);
    for (let i = 0; i < 8; i++) s[4 + i] = kv.getUint32(i * 4, true);
    s[12] = counter >>> 0;
    const nv = new DataView(nonce12.buffer, nonce12.byteOffset, 12);
    s[13] = nv.getUint32(0, true); s[14] = nv.getUint32(4, true); s[15] = nv.getUint32(8, true);
    const x = new Uint32Array(s);
    const qr = (a, b, c, d) => {
      x[a] = (x[a] + x[b]) >>> 0; x[d] ^= x[a]; x[d] = (x[d] << 16) | (x[d] >>> 16);
      x[c] = (x[c] + x[d]) >>> 0; x[b] ^= x[c]; x[b] = (x[b] << 12) | (x[b] >>> 20);
      x[a] = (x[a] + x[b]) >>> 0; x[d] ^= x[a]; x[d] = (x[d] << 8) | (x[d] >>> 24);
      x[c] = (x[c] + x[d]) >>> 0; x[b] ^= x[c]; x[b] = (x[b] << 7) | (x[b] >>> 25);
    };
    for (let r = 0; r < 10; r++) {
      qr(0, 4, 8, 12); qr(1, 5, 9, 13); qr(2, 6, 10, 14); qr(3, 7, 11, 15);
      qr(0, 5, 10, 15); qr(1, 6, 11, 12); qr(2, 7, 8, 13); qr(3, 4, 9, 14);
    }
    const out = new Uint8Array(64), ov = new DataView(out.buffer);
    for (let i = 0; i < 16; i++) ov.setUint32(i * 4, (x[i] + s[i]) >>> 0, true);
    return out;
  }
  function argoChaChaXor(key32, counter, nonce12, data) {
    const out = new Uint8Array(data.length);
    for (let off = 0; off < data.length; off += 64, counter++) {
      const ks = argoChaChaBlock(key32, counter, nonce12);
      const n = Math.min(64, data.length - off);
      for (let i = 0; i < n; i++) out[off + i] = data[off + i] ^ ks[i];
    }
    return out;
  }
  function argoPoly1305(key32, msg) {
    const le = (b, o, n) => { let v = 0n; for (let i = n - 1; i >= 0; i--) v = (v << 8n) | BigInt(b[o + i]); return v; };
    const P = (1n << 130n) - 5n;
    const clamp = 0x0ffffffc0ffffffc0ffffffc0fffffffn;
    const r = le(key32, 0, 16) & clamp, sKey = le(key32, 16, 16);
    let acc = 0n;
    for (let off = 0; off < msg.length; off += 16) {
      const n = Math.min(16, msg.length - off);
      const blk = le(msg, off, n) | (1n << BigInt(8 * n));
      acc = ((acc + blk) * r) % P;
    }
    let tag = (acc + sKey) & ((1n << 128n) - 1n);
    const out = new Uint8Array(16);
    for (let i = 0; i < 16; i++) { out[i] = Number(tag & 0xffn); tag >>= 8n; }
    return out;
  }
  function argoAeadMacData(ct) {
    const pad = (16 - (ct.length % 16)) % 16;
    const m = new Uint8Array(ct.length + pad + 16);
    m.set(ct, 0);
    const dv = new DataView(m.buffer);
    dv.setUint32(ct.length + pad + 8, ct.length >>> 0, true); // aad=0 | len(ct) 64-bit LE
    dv.setUint32(ct.length + pad + 12, Math.floor(ct.length / 4294967296), true);
    return m;
  }
  function argoAeadSeal(key32, nonce12, plain) {
    const polyKey = argoChaChaBlock(key32, 0, nonce12).subarray(0, 32);
    const ct = argoChaChaXor(key32, 1, nonce12, plain);
    const tag = argoPoly1305(polyKey, argoAeadMacData(ct));
    const out = new Uint8Array(ct.length + 16);
    out.set(ct, 0); out.set(tag, ct.length);
    return out;
  }
  function argoAeadOpen(key32, nonce12, sealed) {
    if (sealed.length < 16) return null;
    const ct = sealed.subarray(0, sealed.length - 16), tag = sealed.subarray(sealed.length - 16);
    const polyKey = argoChaChaBlock(key32, 0, nonce12).subarray(0, 32);
    const exp = argoPoly1305(polyKey, argoAeadMacData(ct));
    let diff = 0; for (let i = 0; i < 16; i++) diff |= exp[i] ^ tag[i];
    if (diff !== 0) return null;
    return argoChaChaXor(key32, 1, nonce12, ct);
  }
  function toB64(b) { var s = ''; for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); }
  function fromB64(s) { var x = atob(s), b = new Uint8Array(x.length); for (var i = 0; i < x.length; i++) b[i] = x.charCodeAt(i); return b; }
  function stream(bytes, keyBytes, nonce) {
    var mix = new Uint8Array(keyBytes.length + nonce.length); mix.set(keyBytes); mix.set(nonce, keyBytes.length);
    var h = 2166136261 >>> 0, i;
    for (i = 0; i < mix.length; i++) { h ^= mix[i]; h = Math.imul(h, 16777619); }
    var a = h >>> 0, out = new Uint8Array(bytes.length);
    for (i = 0; i < bytes.length; i++) {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      out[i] = bytes[i] ^ ((t ^ (t >>> 14)) >>> 24);
    }
    return out;
  }
  function enc(text, k) {
    k = k || state.key; if (!k) throw new Error('trancada');
    var plain = new TextEncoder().encode(String(text));
    if (k.length === 64) {   // chave dupla: [32 bytes do enc1 | 32 bytes do enc2]
      var n12 = crypto.getRandomValues(new Uint8Array(12));
      return 'enc2:' + toB64(n12) + ':' + toB64(argoAeadSeal(k.subarray(32), n12, plain));
    }
    var nonce = crypto.getRandomValues(new Uint8Array(16));
    return 'enc1:' + toB64(nonce) + ':' + toB64(stream(plain, k, nonce));
  }
  // Devolve o texto, ou null quando não dá para ler (outra senha, enc2 sem senha forte configurada ou lixo). Texto sem prefixo é texto antigo em claro.
  function dec(text, k) {
    k = k || state.key;
    if (typeof text !== 'string') return null;
    if (text.indexOf('enc') !== 0) return text;
    if (!k) return null;
    var p = text.split(':');
    if (p.length !== 3) return null;
    try {
      if (p[0] === 'enc2') {
        var aberto = k.length === 64 ? argoAeadOpen(k.subarray(32), fromB64(p[1]), fromB64(p[2])) : null;
        return aberto ? new TextDecoder().decode(aberto) : null;   // autenticado: não precisa adivinhar se é lixo
      }
      if (p[0] !== 'enc1') return null;
      var s = new TextDecoder('utf-8', { fatal: true }).decode(stream(fromB64(p[2]), k.subarray(0, 32), fromB64(p[1])));
      return /[\u0000-\u0008\u000e-\u001f\ufffd]/.test(s) ? null : s;   // senha errada vira lixo: recusa em vez de mostrar
    } catch (_) { return null; }
  }
  function derive(pass) {
    var te = new TextEncoder();
    var antiga = crypto.subtle.digest('SHA-256', te.encode('argo-suas-enc-v1:' + pass)).then(function (x) { return new Uint8Array(x); });
    if (!FORTE) return antiga;
    // Igual ao strongDerive do Argo: PBKDF2 gera um mestre; dele saem, por HMAC, o verificador e a chave do enc2.
    if (!(FORTE.iterations >= 100000) || !/^([0-9a-f]{2}){16,}$/.test(FORTE.salt) || !FORTE.hash) return Promise.reject(new Error('Configuração da senha forte inválida.'));
    var salt = new Uint8Array(FORTE.salt.match(/../g).map(function (h) { return parseInt(h, 16); }));
    return crypto.subtle.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveBits'])
      .then(function (base) { return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt, iterations: FORTE.iterations }, base, 256); })
      .then(function (mestre) { return crypto.subtle.importKey('raw', mestre, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); })
      .then(function (hk) { return Promise.all([antiga, crypto.subtle.sign('HMAC', hk, te.encode('argo-suas-verify-v1')), crypto.subtle.sign('HMAC', hk, te.encode('argo-suas-enc-v2'))]); })
      .then(function (r) {
        var ver = Array.prototype.map.call(new Uint8Array(r[1]), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
        if (ver !== FORTE.hash) throw new Error('A senha não confere com a do Argo. Nada foi alterado.');
        var k = new Uint8Array(64); k.set(r[0]); k.set(new Uint8Array(r[2]), 32); return k;
      });
  }
  // A chave fica na sessão da aba (12 h). Se a pessoa escolher "manter destrancada neste aparelho", fica também no aparelho por 30 dias:
  // assim o app reaberto pelo ícone (o celular fecha o app sozinho) continua avisando sem pedir a senha de novo.
  var LKEY = 'paulus.agenda.chave.longa', LTTL = 30 * 86400000;
  function keyRemember() {
    try { sessionStorage.setItem(SKEY, JSON.stringify({ k: toB64(state.key), exp: Date.now() + KEY_TTL })); } catch (_) { /* sem sessionStorage */ }
    if (lsGet(LEMBRAR) === '1') lsSet(LKEY, JSON.stringify({ k: toB64(state.key), exp: Date.now() + LTTL })); else lsSet(LKEY, null);
  }
  function keyServe(b64) { try { return fromB64(b64).length === (FORTE ? 64 : 32); } catch (_) { return false; } }
  function keyRestore() {
    try {
      var r = JSON.parse(sessionStorage.getItem(SKEY) || 'null');
      if (r && r.k && Date.now() < r.exp && keyServe(r.k)) { state.key = fromB64(r.k); return true; }
      sessionStorage.removeItem(SKEY);
    } catch (_) { /* ignora */ }
    if (lsGet(LEMBRAR) === '1') {
      try {
        var l = JSON.parse(lsGet(LKEY) || 'null');
        if (l && l.k && Date.now() < l.exp && keyServe(l.k)) { state.key = fromB64(l.k); return true; }
      } catch (_) { /* ignora */ }
      lsSet(LKEY, null);
    }
    return false;
  }

  /* ---------- armazenamento local (cifrado) ---------- */
  function saveLocal() {
    if (!state.key) return;
    var out = {};
    Object.keys(state.days).forEach(function (k) { if (state.days[k].length) out[k] = state.days[k].map(function (e) { return Object.assign({}, e, { text: enc(e.text) }); }); });
    lsSet(STORE, JSON.stringify({ days: out }));
    lsSet(DIRTY, JSON.stringify(state.dirty));
  }
  function loadLocal() {
    try {
      var x = JSON.parse(lsGet(STORE) || '{}'), out = {}, bad = false;
      Object.keys(x.days || {}).forEach(function (k) {
        if (!/^\d{4}-\d\d-\d\d$/.test(k)) return;   // a chave entra em atributos HTML (ver onSnap)
        out[k] = (x.days[k] || []).map(function (e) { var t = dec(e.text); if (t === null) { bad = true; return null; } return Object.assign({}, e, { text: t }); }).filter(Boolean);
      });
      if (bad) return false;
      state.days = out;
      try { state.dirty = JSON.parse(lsGet(DIRTY) || '{}') || {}; } catch (_) { state.dirty = {}; }
      return true;
    } catch (_) { return false; }
  }
  var MAX_TEXTO = 2000; // caracteres por anotação (antes 500: o fim do texto era cortado sem aviso)
  function loadView() { try { var v = JSON.parse(lsGet(VIEW) || '{}'); view.week = !!v.week; view.hideDone = false; /* concluídas sempre aparecem ao abrir; o botão Concluídas só esconde nesta sessão */ view.dots = v.dots === undefined ? isMobile() : !!v.dots; view.full = v.full === undefined ? !isMobile() : !!v.full; if (view.full && view.dots) { if (v.full === undefined) view.full = false; else view.dots = false; } view.side = v.side !== false; view.fs = v.fs !== false; view.cat = cleanCat(v.cat); } catch (_) { /* padrão */ } }
  function saveView() { lsSet(VIEW, JSON.stringify(view)); }

  /* ---------- nuvem (Firestore do Argo) ---------- */
  var loading = null;
  function loadScript(u) {
    return new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = u; s.onload = ok;
      s.onerror = function () { no(new Error('Não foi possível carregar a sincronização (verifique a internet).')); };
      document.head.appendChild(s);
    });
  }
  function ensureFirebase() {
    if (window.firebase && window.firebase.firestore) return Promise.resolve(window.firebase);
    if (!loading) loading = loadScript(CDN[0]).then(function () { return loadScript(CDN[1]); }).then(function () { return window.firebase; }, function (e) { loading = null; throw e; });
    return loading;
  }
  function cloudCol() { return state.db.collection('agendas').doc(state.code).collection('notes'); }
  function errText(e) {
    var c = e && e.code ? String(e.code) : '';
    if (c === 'permission-denied') return 'o Firebase recusou o acesso (regras do Firestore)';
    if (c === 'unauthenticated') return 'o Firebase exige login (regras do Firestore)';
    if (c === 'resource-exhausted') return 'cota do Firebase esgotada hoje';
    if (c === 'unavailable') return 'sem conexão com o Firebase';
    if (e && e.message === 'trancada') return 'a agenda está trancada; informe a senha';
    if (e && e.message === 'outra-senha') return 'este dia tem notas feitas com outra senha; nada foi alterado';
    return c || (e && e.message) || 'erro desconhecido';
  }
  function setSync(s, msg) { state.sync = s; if (msg !== undefined) { state.msg = msg; status(msg, s === 'error'); } paintSync(); refreshGreeting(); }
  function connect(force) {
    var code = state.code;
    if (!code || !state.key) return Promise.resolve();
    if (!force && state.connecting === code && (state.unsub || state.sync === 'connecting')) return Promise.resolve();
    if (navigator.onLine === false) { state.connecting = ''; setSync('error', 'Sem internet: a agenda sincroniza quando a conexão voltar.'); return Promise.resolve(); }
    state.connecting = code;
    setSync('connecting', 'Conectando ao Firebase do Argo…');
    return ensureFirebase().then(function (fb) {
      var app = fb.apps.filter(function (a) { return a.name === 'agenda'; })[0] || fb.initializeApp(FIREBASE_CONFIG, 'agenda');
      state.db = app.firestore();
      if (state.unsub) { try { state.unsub(); } catch (_) { /* já encerrada */ } }
      state.server = false; state.cache = false;
      state.unsub = cloudCol().onSnapshot({ includeMetadataChanges: true }, onSnap, function (e) {
        try { if (state.unsub) state.unsub(); } catch (_) { /* já encerrada */ }
        state.unsub = null; state.connecting = '';
        setSync('error', 'Erro de sincronização: ' + errText(e));
      });
    }).catch(function (e) { state.connecting = ''; setSync('error', e.message); });
  }
  /* ---------- juntar mudanças locais pendentes com a nuvem (sem apagar o que veio do Argo) ---------- */
  // state.dirty[dia] guarda (cifrado) como o dia estava na nuvem antes da mudança local.
  function sig(e) { return JSON.stringify(Object.keys(e).sort().map(function (n) { return [n, e[n]]; })); }
  function baseOf(k) {
    try { var t = dec(state.dirty[k]); return t ? JSON.parse(t) : []; } catch (_) { return []; }
  }
  // Entradas de a que não têm par em b (conta repetidas).
  function minus(a, b) {
    var left = b.map(sig);
    return a.filter(function (e) { var i = left.indexOf(sig(e)); if (i < 0) return true; left.splice(i, 1); return false; });
  }
  // nuvem - (o que apaguei ou editei aqui) + (o que criei ou editei aqui)
  function merge(base, local, cloud) {
    var out = minus(cloud, minus(base, local));
    return out.concat(minus(minus(local, base), out));
  }
  function onSnap(snap) {
    if (!state.key) return;
    var meta = snap.metadata || {};
    // Antes de o servidor responder, o cache vem vazio: aplicar isso apagaria a cópia do aparelho.
    if (meta.fromCache && !state.server) { setSync('connecting', 'Aguardando o servidor…'); return; }
    if (!meta.fromCache) state.server = true;
    state.cache = !!meta.fromCache;
    var cloud = {}, locked = {}, docs = 0, unread = 0;
    snap.forEach(function (d) {
      // O id do documento vira chave de dia e entra em atributos HTML: só vale AAAA-MM-DD (id forjado na nuvem nunca chega ao innerHTML).
      if (!/^\d{4}-\d\d-\d\d$/.test(d.id)) return;
      var data = d.data() || {}, raw = [];
      if (Array.isArray(data.entries)) raw = data.entries.filter(function (e) { return e && e.text; });
      else if (data.text) raw = [{ text: data.text, createdAt: data.updatedAt && data.updatedAt.toMillis ? data.updatedAt.toMillis() : Date.now() }];
      var out = [];
      raw.forEach(function (e) { var t = dec(e.text); if (t) out.push(Object.assign({}, e, { text: t })); });
      docs++;
      if (out.length < raw.length) { locked[d.id] = 1; unread++; }
      if (out.length) cloud[d.id] = out;
    });
    if (docs && unread === docs) { setSync('error', 'A senha não confere com as notas do Argo. Nada foi substituído. Confira a senha.'); state.locked = locked; return; }
    // Dias alterados aqui e ainda não confirmados pela nuvem: a versão local vence e é reenviada.
    var resend = [];
    Object.keys(state.dirty).forEach(function (k) {
      if (locked[k]) { delete state.dirty[k]; return; }
      var seen = cloud[k] || [], l = merge(baseOf(k), state.days[k] || [], seen), firme = !meta.hasPendingWrites && !meta.fromCache;
      // Só o estado confirmado pelo servidor vira a nova referência.
      if (firme) state.dirty[k] = enc(JSON.stringify(seen));
      if (l.length) cloud[k] = l; else delete cloud[k];
      if (!firme) return;   // espera a confirmação do servidor antes de reenviar
      if (l.map(sig).sort().join() === seen.map(sig).sort().join()) delete state.dirty[k];   // a nuvem já tem
      else resend.push({ k: k, entries: l });
    });
    state.days = cloud; state.locked = locked; state.lastSync = new Date();
    saveLocal(); render();
    setSync('ok', !docs ? 'Conectado, mas não há anotações com o código "' + state.code + '". Confira o código no Argo (Agenda → sincronização).' : 'Conectado ao Firebase do Argo' + (unread ? ' · ' + unread + ' dia(s) de outra senha ignorado(s)' : ''));
    if (resend.length) cloudWrite(resend).catch(function () { /* continua pendente */ });
  }
  function forCloud(e) { var o = Object.assign({}, e, { text: enc(e.text) }); if (typeof o.createdAt !== 'number') o.createdAt = Date.now(); return o; }
  // Grava vários dias numa operação só (tudo ou nada). Lista vazia apaga o dia. Resolve 'ok', 'slow' (sem resposta a tempo) ou 'local'.
  function cloudWrite(updates) {
    // Antes da primeira leitura da nuvem não grava: onSnap junta os dois lados e reenvia.
    if (!state.db || !state.code || state.sync !== 'ok' || state.cache) return Promise.resolve('local');
    var bad = updates.filter(function (u) { return state.locked[u.k]; })[0];
    if (bad) return Promise.reject(new Error('outra-senha'));
    var b = state.db.batch(), col = cloudCol();
    updates.forEach(function (u) { var ref = col.doc(u.k); if (u.entries.length) b.set(ref, { entries: u.entries.map(forCloud) }); else b.delete(ref); });
    var op = b.commit();
    op.then(function () { updates.forEach(function (u) { delete state.dirty[u.k]; }); saveLocal(); }, function () { /* continua pendente */ });
    return Promise.race([op.then(function () { return 'ok'; }), new Promise(function (r) { setTimeout(function () { r('slow'); }, 8000); })]);
  }
  // Grava local na hora e depois na nuvem. updates: [{k, entries}]
  function commit(updates, okMsg) {
    for (var i = 0; i < updates.length; i++) if (state.locked[updates[i].k]) { status(errText(new Error('outra-senha')), true); return Promise.resolve(false); }
    updates.forEach(function (u) { if (!state.dirty[u.k]) state.dirty[u.k] = state.key ? enc(JSON.stringify(rows(u.k))) : 1; if (u.entries.length) state.days[u.k] = u.entries; else delete state.days[u.k]; });
    saveLocal(); render();
    return cloudWrite(updates).then(function (r) {
      status(okMsg + (r === 'local' ? ' (neste aparelho)' : r === 'slow' ? ' · sincronização pendente' : ''), false);
      return true;
    }, function (e) { status('Salvo neste aparelho; nuvem: ' + errText(e), true); return true; });
  }

  /* ---------- entrada rápida: "amanhã 14h #visita reunião CRAS" ---------- */
  function parseQuick(raw) {
    var text = String(raw || '').replace(/\s+/g, ' ').trim(), cat = '', m;
    text = text.replace(/(^|\s)#([\p{L}]+)(?=\s|$)/gu, function (all, sp, tag) {
      var t = norm(tag), k = t.length >= 2 ? Object.keys(CATS).filter(function (c) { return c.indexOf(t) === 0; })[0] : '';
      if (!k) return all; if (!cat) cat = k; return sp;
    }).replace(/\s+/g, ' ').trim();
    var now = new Date(), base = new Date(chosen.getFullYear(), chosen.getMonth(), chosen.getDate(), 12), today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
    var date = new Date(base), time = '', rec = null, bad = false, dateWord = false;
    function sinceBase(wd, allowSame) { var add = (wd - today.getDay() + 7) % 7; if (!add && !allowSame) add = 7; var d = new Date(today); d.setDate(today.getDate() + add); return d; }
    for (var g = 0; g < 4; g++) {
      if (!rec && (m = /^(?:toda|todas as|todo|todos os)\s+(segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado|domingo)s?(?:-feiras?)?(?=\s|$)/i.exec(text))) {
        date = sinceBase(WD[m[1].toLowerCase()], true); rec = { type: 'weekly', step: 7 }; dateWord = true; text = text.slice(m[0].length).trim(); continue;
      }
      if (!rec && (m = /^(?:toda semana|todas as semanas)(?=\s|$)/i.exec(text))) { rec = { type: 'weekly', step: 7 }; dateWord = true; date = new Date(base); text = text.slice(m[0].length).trim(); continue; }
      if (!rec && (m = /^(?:quinzenal(?:mente)?|a cada (?:2|duas) semanas|a cada quinze dias)(?=\s|$)/i.exec(text))) { rec = { type: 'weekly', step: 14 }; dateWord = true; date = new Date(base); text = text.slice(m[0].length).trim(); continue; }
      if (!rec && (m = /^todo m[eê]s(?=\s|$)/i.exec(text))) { rec = { type: 'monthly', day: 0 }; dateWord = true; date = new Date(base); text = text.slice(m[0].length).trim(); continue; }
      if (!rec && (m = /^todo dia (\d{1,2})(?=\s|$)/i.exec(text)) && +m[1] >= 1 && +m[1] <= 31) {
        var n = +m[1], c = new Date(today.getFullYear(), today.getMonth(), Math.min(n, new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()), 12);
        if (c < today) c = new Date(today.getFullYear(), today.getMonth() + 1, Math.min(n, new Date(today.getFullYear(), today.getMonth() + 2, 0).getDate()), 12);
        date = c; rec = { type: 'monthly', day: n }; dateWord = true; text = text.slice(m[0].length).trim(); continue;
      }
      if ((m = /^(depois de amanh[ãa]|amanh[ãa]|hoje)(?=\s|$)/i.exec(text))) {
        var w = m[1].toLowerCase(), add = /^depois/.test(w) ? 2 : /^amanh/.test(w) ? 1 : 0;
        date = new Date(today); date.setDate(today.getDate() + add); dateWord = true; text = text.slice(m[0].length).trim(); continue;
      }
      if ((m = /^(segunda|seg|ter[çc]a|ter|quarta|qua|quinta|qui|sexta|sex|s[áa]bado|s[áa]b|domingo|dom)(?:-feira)?(?=\s|$)/i.exec(text))) {
        date = sinceBase(WD[m[1].toLowerCase()], false); dateWord = true; text = text.slice(m[0].length).trim(); continue;
      }
      if ((m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?(?=\s|$)/.exec(text))) {
        var d1 = +m[1], mo = +m[2], yy = m[3] ? +m[3] : base.getFullYear(), cand = new Date(yy, mo - 1, d1, 12);
        if (mo >= 1 && mo <= 12 && cand.getMonth() === mo - 1 && cand.getDate() === d1) { date = cand; dateWord = true; text = text.slice(m[0].length).trim(); continue; }
        bad = true; break;
      }
      if (!time && (m = /^([01]?\d|2[0-3])(?::([0-5]\d)|h([0-5]\d)?)(?=\s|$)/i.exec(text))) { time = pad(+m[1]) + ':' + (m[2] || m[3] || '00'); text = text.slice(m[0].length).trim(); continue; }
      break;
    }
    var recOut = null;
    if (rec && !bad) {
      var dates = recurDates(rec, date);
      if (dates.length > 1) recOut = { type: rec.type, dates: dates };
    }
    return { text: text, cat: cat, time: cleanTime(time), date: bad ? null : date, dateWord: dateWord, rec: recOut, bad: bad };
  }
  // Datas de uma repetição: até 31/12 do ano da primeira data ou 3 meses, o que for maior (no máximo 60 semanais ou 12 mensais).
  function recurDates(rec, start) {
    var out = [], y = start.getFullYear(), s = new Date(start.getFullYear(), start.getMonth(), start.getDate(), 12);
    // No fim do ano a repetição segue pelo menos 3 meses, para não sobrar uma data só.
    var end = new Date(Math.max(new Date(y, 11, 31, 12).getTime(), new Date(y, start.getMonth() + 3, start.getDate(), 12).getTime()));
    if (rec.type === 'weekly') {
      for (var d = s; d <= end && out.length < 60; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + rec.step, 12)) out.push(d);
    } else {
      var dn = rec.day || s.getDate();
      for (var mo = s.getMonth(); new Date(y, mo, 1, 12) <= end && out.length < 12; mo++) {
        var d2 = new Date(y, mo, Math.min(dn, new Date(y, mo + 1, 0).getDate()), 12);
        if (d2 >= s && d2 <= end) out.push(d2);
      }
    }
    return out;
  }

  /* ---------- ações sobre anotações ---------- */
  function needKey() { if (state.key) return false; showSetup(); status('Informe a senha para abrir as anotações.', true); return true; }
  function addEntry() {
    if (needKey()) return;
    var input = q('[data-entry]'), p = parseQuick(input.value);
    if (!p.text) { status('Escreva o texto da anotação.', true); return; }
    if (p.bad || !p.date) { status('Não entendi a data. Use hoje, amanhã, sexta, 15/12…', true); return; }
    var createdAt = Date.now();
    var entry = { text: p.text.slice(0, MAX_TEXTO), time: p.time || '', cat: p.cat || '', done: false, createdAt: createdAt };
    var updates;
    if (p.rec) {
      var series = 's' + createdAt.toString(36);
      updates = p.rec.dates.map(function (d) { var k = key(d); return { k: k, entries: rows(k).concat([Object.assign({}, entry, { series: series, createdAt: createdAt })]) }; });
      updates = updates.filter(function (u) { return !state.locked[u.k]; });
    } else updates = [{ k: key(p.date), entries: rows(key(p.date)).concat([entry]) }];
    input.value = ''; hint();
    if (!p.rec) { chosen = p.date; month = new Date(chosen.getFullYear(), chosen.getMonth(), 1, 12); }
    if (isMobile()) { try { input.blur(); } catch (_) { /* ok */ } buzz(15); }
    commit(updates, p.rec ? updates.length + ' anotações criadas.' : 'Anotação salva para ' + dlabel(p.date) + '.');
  }
  /* ---------- janela do dia (como no Argo): ler e escrever anotações com calma ----------
     O texto é guardado como foi digitado, com as quebras de linha. A anotação em edição é reencontrada pela
     assinatura (e não pela posição), porque a sincronização pode reordenar o dia enquanto a pessoa escreve. */
  var note = { k: '', edit: null, cat: '', orig: '', discard: false, opener: null };
  function noteOpen() { return !!ui && !q('[data-note]').hidden; }
  function noteForm() { return [q('[data-ntext]').value.trim(), q('[data-ntime]').value, note.cat, note.edit ? q('[data-ndate]').value : '', note.edit ? '' : q('[data-nrep]').value].join('\u0001'); }
  function noteDirty() { return noteForm() !== note.orig; }
  function noteCat(c) { note.cat = cleanCat(c); ui.querySelectorAll('[data-ncat]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.ncat === note.cat)); }); }
  function noteMsg(t) { q('[data-nmsg]').textContent = t || ''; }
  function noteCount() { q('[data-ncount]').textContent = q('[data-ntext]').value.length + '/' + MAX_TEXTO; q('[data-ntime-clear]').hidden = !q('[data-ntime]').value; }
  // Zera o formulário (nova anotação) ou carrega a anotação que será editada.
  function noteFill(e) {
    note.edit = e ? { k: note.k, sig: sig(e) } : null; note.discard = false;
    q('[data-ntext]').value = e ? e.text : ''; q('[data-ntime]').value = e ? cleanTime(e.time) : '';
    q('[data-ndate]').value = note.k; q('[data-nrep]').value = ''; noteCat(e ? e.cat : '');
    q('[data-ndate-w]').hidden = !e; q('[data-nrep-w]').hidden = !!e;
    q('[data-nbanner]').hidden = !e; q('[data-nsave]').textContent = e ? 'Salvar alteração' : 'Adicionar';
    note.orig = noteForm(); noteCount(); noteMsg('');
  }
  // Lista do dia e cabeçalho. Não mexe no que está sendo digitado.
  function renderNote() {
    if (!noteOpen()) return;
    var k = note.k, o = official(k), all = rows(k), ord = order(all);
    q('[data-ntitle]').textContent = dlabel(day(k), { weekday: 'long', day: '2-digit', month: 'long' });
    q('[data-nsub]').innerHTML = esc([k.slice(0, 4), relDay(k)].filter(Boolean).join(' · ')) + (o ? ' <span class="ag-tag ag-' + esc(o[1]) + '">' + esc(kindText(k)) + '</span>' : '');
    var md = mds()[k] || [];
    q('[data-nmds]').innerHTML = md.map(function (it) { return '<div class="ag-mdsbox"><b>MDS · ' + esc(mdsCat(it)) + '</b> ' + esc(mdsText(it)) + '</div>'; }).join('');
    q('[data-nlist]').innerHTML = ord.length ? '<ul class="ag-list">' + ord.map(function (i) { return entryHtml(k, i, all[i], false, false); }).join('') + '</ul>' : '<p class="ag-small">Nenhuma anotação neste dia.</p>';
  }
  function openNote(k, i) {
    if (needKey()) return;
    if (!noteOpen()) note.opener = document.activeElement;
    note.k = k; chosen = day(k);
    if (chosen.getMonth() !== month.getMonth() || chosen.getFullYear() !== month.getFullYear()) month = new Date(chosen.getFullYear(), chosen.getMonth(), 1, 12);
    var e = i == null ? null : rows(k)[i];
    q('[data-note]').hidden = false; noteFill(e || null); render();
    // No celular, só abre o teclado quando a pessoa pediu para escrever (editar ou dia vazio).
    if (!isMobile() || e || !rows(k).length) q('[data-ntext]').focus({ preventScroll: true });
  }
  // Fechar, trocar de dia ou editar outra com texto não salvo pede um segundo toque.
  function noteGuard() {
    if (!noteDirty() || note.discard) return true;
    note.discard = true; noteMsg('Há texto não salvo. Repita a ação para descartar.'); return false;
  }
  function closeNote(force) {
    if (!noteOpen() || (!force && !noteGuard())) return;
    q('[data-note]').hidden = true; note.edit = null;
    var cell = q('[data-grid] [data-day="' + note.k + '"]'), t = note.opener && document.contains(note.opener) ? note.opener : cell;
    if (t && t.focus && !isMobile()) t.focus({ preventScroll: true });
  }
  function noteStep(n) { if (noteGuard()) openNote(addDays(note.k, n)); }
  function saveNote() {
    var text = q('[data-ntext]').value.replace(/\r\n?/g, '\n').trim(), time = cleanTime(q('[data-ntime]').value), cat = note.cat;
    if (!text) { noteMsg('Escreva o texto da anotação.'); q('[data-ntext]').focus(); return; }
    text = text.slice(0, MAX_TEXTO);
    var k = note.k, ups, msg;
    if (state.locked[k]) { noteMsg(errText(new Error('outra-senha'))); return; }
    if (note.edit) {
      var l = rows(k).slice(), i = l.map(sig).indexOf(note.edit.sig), dest = q('[data-ndate]').value || k;
      if (i < 0) { noteMsg('Esta anotação mudou em outro aparelho. Copie o texto e abra o dia de novo.'); return; }
      if (!/^\d{4}-\d\d-\d\d$/.test(dest)) { noteMsg('Data inválida.'); return; }
      if (state.locked[dest]) { noteMsg(errText(new Error('outra-senha'))); return; }
      var upd = Object.assign({}, l[i], { text: text, time: time, cat: cat });
      if (dest === k) { l[i] = upd; ups = [{ k: k, entries: l }]; msg = 'Anotação atualizada.'; }
      else { l.splice(i, 1); ups = [{ k: k, entries: l }, { k: dest, entries: rows(dest).concat([upd]) }]; msg = 'Movida para ' + dlabel(day(dest)) + '.'; note.k = dest; chosen = day(dest); month = new Date(chosen.getFullYear(), chosen.getMonth(), 1, 12); }
    } else {
      var createdAt = Date.now(), entry = { text: text, time: time, cat: cat, done: false, createdAt: createdAt }, rep = q('[data-nrep]').value;
      var dates = rep ? recurDates(rep === 'm' ? { type: 'monthly', day: day(k).getDate() } : { type: 'weekly', step: +rep }, day(k)) : [];
      if (dates.length > 1) {
        var series = 's' + createdAt.toString(36);
        ups = dates.map(function (d) { var dk = key(d); return { k: dk, entries: rows(dk).concat([Object.assign({}, entry, { series: series })]) }; }).filter(function (u) { return !state.locked[u.k]; });
        msg = ups.length + ' anotações criadas.';
      } else { ups = [{ k: k, entries: rows(k).concat([entry]) }]; msg = 'Anotação salva para ' + dlabel(day(k)) + '.'; }
    }
    noteFill(null); buzz(15);
    commit(ups, msg);
    noteMsg('✓ ' + msg);
    q('[data-ntext]').focus({ preventScroll: true });
  }
  function startEdit(k, i) { if (!rows(k)[i]) return; if (noteOpen() && !noteGuard()) return; openNote(k, i); }
  function toggleDone(k, i, v) { var l = rows(k).slice(); if (!l[i]) return; buzz(v ? 18 : 8); l[i] = Object.assign({}, l[i], { done: !!v }); commit([{ k: k, entries: l }], v ? 'Concluída.' : 'Reaberta.'); }
  // Mudar uma anotação de dia (botões +1d/+7d/Hoje e arrastar no calendário): devolve as atualizações ou null.
  function planMove(k, i, dest) {
    var l = rows(k), e = l[i];
    if (!e || typeof dest !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(dest) || dest === k) return null;
    return [{ k: k, entries: l.filter(function (x, j) { return j !== i; }) }, { k: dest, entries: rows(dest).concat([e]) }];
  }
  function moveEntry(k, i, dest) {
    var ups = planMove(k, i, dest); if (!ups) return;
    armed = null;
    commit(ups, 'Movida para ' + dlabel(day(dest), { weekday: 'short', day: '2-digit', month: '2-digit' }) + '.');
  }
  function removeEntry(k, i, scope) {
    var l = rows(k), e = l[i]; if (!e) return;
    var ups = [];
    if (scope === 'series' && e.series) {
      Object.keys(state.days).forEach(function (dk) {
        if (dk < k) return;
        var keep = state.days[dk].filter(function (x) { return x.series !== e.series; });
        if (keep.length !== state.days[dk].length) ups.push({ k: dk, entries: keep });
      });
    } else ups.push({ k: k, entries: l.filter(function (x, j) { return j !== i; }) });
    armed = null;
    commit(ups, ups.length > 1 ? ups.length + ' anotações apagadas.' : 'Anotação apagada.');
  }
  function lateList() {
    var t = key(new Date()), out = [];
    Object.keys(state.days).sort().forEach(function (k) { if (k < t) state.days[k].forEach(function (e, i) { if (!e.done) out.push({ k: k, i: i, e: e }); }); });
    return out;
  }
  function rescheduleLate() {
    var late = lateList(); if (!late.length) return;
    if (!window.confirm('Mover ' + late.length + ' anotação(ões) atrasada(s) para hoje?')) return;
    var today = key(new Date()), byDay = {}, moved = [];
    late.forEach(function (x) { (byDay[x.k] = byDay[x.k] || []).push(x.i); moved.push(x.e); });
    var ups = Object.keys(byDay).map(function (k) { return { k: k, entries: rows(k).filter(function (e, i) { return byDay[k].indexOf(i) < 0; }) }; });
    ups.push({ k: today, entries: rows(today).concat(moved) });
    commit(ups, late.length + ' anotação(ões) movida(s) para hoje.');
  }

  /* ---------- sincronização: janela ---------- */
  function showSetup() {
    q('[data-code]').value = state.code || lsGet('argo_agenda_sync_code') || '';   // mesmo endereço do Argo: aproveita o código dele
    q('[data-pass]').value = ''; setupMsg(''); q('[data-remember]').checked = lsGet(LEMBRAR) === '1';
    q('[data-setup]').hidden = false; paintSetup();
    (q('[data-code]').value ? q('[data-pass]') : q('[data-code]')).focus();
  }
  function hideSetup() { q('[data-setup]').hidden = true; }
  function validCode(v) { return v && !/[\/\\]/.test(v) && v !== '.' && v !== '..' && v.length <= 80; }
  function genCode() {
    var b = new Uint8Array(10); crypto.getRandomValues(b);
    return 'agenda-' + Array.prototype.map.call(b, function (x) { return 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]; }).join('');
  }
  function unlock() {
    var pass = q('[data-pass]').value.trim(), code = q('[data-code]').value.trim().toLowerCase().replace(/\s+/g, '-');
    if (code && !validCode(code)) { setupMsg('O código não pode ter barras nem ser só pontos.'); return; }
    if (!pass && !state.key) { setupMsg('Digite a senha da equipe (a mesma do Argo).'); return; }
    var go = pass ? derive(pass) : Promise.resolve(state.key);
    setupMsg('Abrindo…');
    go.then(function (k) {
      var prev = state.key; state.key = k;
      if (!loadLocal()) { state.key = prev; throw new Error('A senha não confere com as anotações guardadas neste aparelho. Nada foi alterado.'); }
      lsSet(LEMBRAR, q('[data-remember]').checked ? '1' : null);
      keyRemember();
      state.code = code; lsSet(CODE, code || null);
      if (state.unsub && code !== state.connecting) { try { state.unsub(); } catch (_) { /* ok */ } state.unsub = null; }
      render(); hideSetup(); drainActions();
      if (code) { status('Conectando…', false); return connect(true); }
      setSync('off', 'Agenda só neste aparelho'); status('Agenda desbloqueada neste aparelho.', false);
    }).catch(function (e) { setupMsg(e.message); });
  }
  function lock() {
    if (ui) closeNote(true);
    state.key = null; state.days = {}; state.locked = {};
    if (state.unsub) { try { state.unsub(); } catch (_) { /* ok */ } state.unsub = null; }
    state.connecting = ''; try { sessionStorage.removeItem(SKEY); } catch (_) { /* ok */ } lsSet(LKEY, null);
    try { if (navigator.clearAppBadge) navigator.clearAppBadge(); } catch (_) { /* ok */ }
    setSync('off', 'Agenda trancada'); render(); showSetup();
  }
  function disconnect() {
    if (state.unsub) { try { state.unsub(); } catch (_) { /* ok */ } state.unsub = null; }
    state.code = ''; state.connecting = ''; state.db = null; lsSet(CODE, null);
    q('[data-code]').value = ''; setSync('off', 'Agenda só neste aparelho'); paintSetup();
  }
  function setupMsg(t) { var e = q('[data-setup-msg]'); if (e) e.textContent = t; }
  function paintSetup() {
    var s = state.sync, el = q('[data-setup-state]'); if (!el) return;
    el.textContent = state.code ? ({ ok: '● conectado', connecting: '● conectando…', error: '● erro', off: '● desconectado' }[s]) + ' · código ' + state.code : '● sem código: só neste aparelho';
    el.className = 'ag-st ag-st-' + (state.code ? s : 'off');
    q('[data-copy]').hidden = !(q('[data-code]').value.trim());
  }
  function paintSync() {
    if (!ui) return;
    var led = q('[data-led]'), chip = q('[data-sync-chip]');
    led.className = 'ag-led ag-led-' + state.sync;
    var t = state.sync === 'ok' ? 'Sincronizado' + (state.lastSync ? ' · ' + state.lastSync.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '') : state.sync === 'connecting' ? 'Conectando…' : state.sync === 'error' ? 'Erro de sincronização' : state.code ? 'Desconectado' : 'Só neste aparelho';
    chip.textContent = t; led.title = state.msg || t;
    paintSetup();
  }
  function status(t, bad) { if (!ui) return; var e = q('[data-status]'); e.textContent = t; e.classList.toggle('ag-bad', !!bad); e.setAttribute('role', bad ? 'alert' : 'status'); }

  /* ---------- PDF das anotações (mês ou tudo): gerado no aparelho, com cabeçalho e aviso de LGPD ---------- */
  var pdfLib = null;
  function loadJsPdf() {
    if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
    if (pdfLib) return pdfLib;
    pdfLib = new Promise(function (ok, fail) {
      var sc = document.createElement('script'); sc.src = new URL('./jspdf.umd.min.js', document.baseURI).href;
      sc.onload = function () { window.jspdf && window.jspdf.jsPDF ? ok(window.jspdf.jsPDF) : fail(new Error('A biblioteca local de PDF não iniciou.')); };
      sc.onerror = function () { fail(new Error('Não consegui carregar a biblioteca local de PDF.')); };
      document.head.appendChild(sc);
    }).catch(function (e) { pdfLib = null; throw e; });
    return pdfLib;
  }
  function exportNotesPdf(onlyMonth) {
    if (needKey()) return;
    status('Preparando o PDF das anotações neste aparelho…', false);
    Promise.all([loadJsPdf(), import('./agenda-pdf.mjs')]).then(function (r) {
      var out = r[1].gerarPdfAnotacoes(state.days, { jsPDF: r[0], escopo: onlyMonth ? { mes: month.getMonth(), ano: month.getFullYear() } : {} });
      if (!out.ok) { status(out.texto, true); return; }
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([out.bytes], { type: 'application/pdf' })); a.download = out.nomeArquivo;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 30000);
      status('PDF com ' + out.totalAnotacoes + ' anotação(ões) gerado neste aparelho. Contém dados de pessoas atendidas: guarde com cuidado.', false);
    }).catch(function (e) { status(e && e.message ? e.message : 'Não consegui gerar o PDF das anotações.', true); });
  }

  /* ---------- exportar .ics (feriados, pagamentos e datas do MDS) ---------- */
  function exportIcs() {
    var y = month.getFullYear(), info = yearData(y), keys = Object.keys(info.map).sort(), md = Object.keys(mds()).filter(function (k) { return k.slice(0, 4) === String(y); }).sort();
    var ic = function (t) { return String(t).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n'); };
    var stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Paulus//Agenda//PT-BR', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Agenda ' + y + (info.estimated ? ' (feriados calculados)' : '')];
    function ev(uid, k, sum, desc) {
      var n = day(k); n.setDate(n.getDate() + 1);
      L.push('BEGIN:VEVENT', 'UID:' + uid + '@paulus', 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + k.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + key(n).replace(/-/g, ''), 'SUMMARY:' + ic(sum));
      if (desc) L.push('DESCRIPTION:' + ic(desc));
      L.push('TRANSP:TRANSPARENT', 'END:VEVENT');
    }
    keys.forEach(function (k) { ev(k, k, officialName(k)); });
    md.forEach(function (k) { mds()[k].forEach(function (it, i) { ev('mds-' + k + '-' + i, k, 'MDS: ' + mdsText(it), mdsCat(it) + (it.prev ? ' (data prevista, sujeita a alteração)' : '') + (it.obs ? '. ' + it.obs : '')); }); });
    L.push('END:VCALENDAR');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([L.join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' })); a.download = 'agenda-paulus-' + y + '.ics';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
    status((keys.length + md.length) + ' datas de ' + y + ' baixadas' + (info.estimated ? ' (só feriados calculados; pagamentos não cadastrados)' : '') + '.', false);
  }

  /* ---------- estatísticas ---------- */
  function stats(scope) {
    var y = month.getFullYear(), pre = scope === 'month' ? y + '-' + pad(month.getMonth() + 1) + '-' : y + '-', t = key(new Date());
    var st = { total: 0, done: 0, late: 0, pend: 0, byCat: { sem: 0 }, series: [] };
    Object.keys(CATS).forEach(function (c) { st.byCat[c] = 0; });
    var n = scope === 'month' ? new Date(y, month.getMonth() + 1, 0).getDate() : 12;
    for (var i = 0; i < n; i++) st.series.push({ done: 0, pend: 0, late: 0 });
    Object.keys(state.days).forEach(function (k) {
      if (k.indexOf(pre) !== 0) return;
      var b = st.series[scope === 'month' ? +k.slice(8) - 1 : +k.slice(5, 7) - 1];
      state.days[k].forEach(function (e) {
        st.total++; st.byCat[cleanCat(e.cat) || 'sem']++;
        if (e.done) { st.done++; if (b) b.done++; } else if (k < t) { st.late++; if (b) b.late++; } else { st.pend++; if (b) b.pend++; }
      });
    });
    return st;
  }
  var statScope = 'year';
  function renderStats() {
    var st = stats(statScope), max = Math.max(1, Math.max.apply(null, st.series.map(function (s) { return s.done + s.pend + s.late; }))), rate = st.total ? Math.round(st.done / st.total * 100) : 0;
    var labels = statScope === 'month' ? st.series.map(function (s, i) { return i + 1; }) : MONTHS.map(function (m) { return m.slice(0, 3); });
    var cmax = Math.max(1, Math.max.apply(null, Object.keys(st.byCat).map(function (c) { return st.byCat[c]; })));
    q('[data-stats-body]').innerHTML =
      '<div class="ag-kpis"><div><b>' + st.total + '</b><span>anotações</span></div><div><b>' + st.done + '</b><span>concluídas</span></div><div><b>' + st.pend + '</b><span>pendentes</span></div><div class="ag-kpi-late"><b>' + st.late + '</b><span>atrasadas</span></div><div><b>' + rate + '%</b><span>concluído</span></div></div>' +
      '<div class="ag-bars" role="img" aria-label="Anotações por período">' + st.series.map(function (s, i) {
        var tot = s.done + s.pend + s.late;
        return '<div class="ag-bar" title="' + esc(labels[i]) + ': ' + tot + '"><div class="ag-bar-col" style="height:' + Math.round(tot / max * 100) + '%"><i class="d" style="flex:' + s.done + '"></i><i class="p" style="flex:' + s.pend + '"></i><i class="l" style="flex:' + s.late + '"></i></div><span>' + esc(labels[i]) + '</span></div>';
      }).join('') + '</div><div class="ag-leg"><span><i class="d"></i>concluídas</span><span><i class="p"></i>pendentes</span><span><i class="l"></i>atrasadas</span></div>' +
      '<div class="ag-hb">' + Object.keys(st.byCat).map(function (c) {
        var meta = CATS[c] || { label: 'Sem tipo', color: '#7fb7c4' };
        return '<div><span>' + esc(meta.label) + '</span><div class="ag-hb-t"><i style="width:' + Math.round(st.byCat[c] / cmax * 100) + '%;background:' + meta.color + '"></i></div><b>' + st.byCat[c] + '</b></div>';
      }).join('') + '</div>';
    q('[data-stats-title]').textContent = 'Estatísticas · ' + (statScope === 'month' ? MONTHS[month.getMonth()] + ' ' + month.getFullYear() : month.getFullYear());
    q('[data-scope]').querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b.dataset.s === statScope); });
  }

  /* ---------- desenho ---------- */
  function catBadge(c) { c = cleanCat(c); return c ? '<span class="ag-cat" style="--cat:' + CATS[c].color + '">' + CATS[c].label + '</span>' : ''; }
  function kindText(k) { var o = official(k), n = officialName(k); return !o ? '' : norm(n) === norm(o[1]) ? n : n + ' · ' + o[1]; }
  function hint() {
    var el = q('[data-hint]'), v = q('[data-entry]').value.trim();
    if (!v) { el.textContent = isMobile() ? '' : 'Ex.: amanhã 14h #visita Família Silva · toda segunda 9h #grupo · 15/12 #prazo'; return; }
    var p = parseQuick(v);
    if (p.bad) { el.textContent = 'Data não reconhecida.'; return; }
    el.textContent = '→ ' + dlabel(p.date, { weekday: 'short', day: '2-digit', month: 'short' }) + (p.time ? ' às ' + p.time : '') + (p.cat ? ' · ' + CATS[p.cat].label : '') + (p.rec ? ' · repete (' + p.rec.dates.length + 'x)' : '') + (p.text ? '' : ' · falta o texto');
  }
  function weekDates(d) { var s = new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay(), 12); return Array.apply(null, Array(7)).map(function (_, i) { return new Date(s.getFullYear(), s.getMonth(), s.getDate() + i, 12); }); }
  // Despesas e parcela do apartamento no calendário: lidas na hora da aba Despesas (nada é copiado para as anotações,
  // então não duplica, não vai para a nuvem da agenda e "paga" aparece assim que for marcada lá).
  var contasMes = {};   // cache por desenho: { 'AAAA-MM': { 'AAAA-MM-DD': [itens] } }
  function contasDoDia(k) {
    var mk = k.slice(0, 7);
    if (!contasMes[mk]) {
      var por = contasMes[mk] = {};
      try {
        var DP = window.PaulusDespesas;
        if (DP && DP.itensDoMes && DP.estado) DP.itensDoMes(DP.estado(), mk, new Date()).forEach(function (x) {
          (por[x.vencIso] = por[x.vencIso] || []).push({ nome: x.conta.nome, icone: x.conta.icone || '💸', apto: x.id === 'apto-parcela', valor: x.status === 'paga' ? x.pago : (x.previsto > 0 ? x.previsto : x.estimado), estimado: x.status !== 'paga' && !(x.previsto > 0) && x.estimado > 0, status: x.status, parcela: x.parcela, parcelas: x.parcelas });
        });
      } catch (_) { /* sem despesas ou cofre trancado: o calendário segue sem elas */ }
    }
    return contasMes[mk][k] || [];
  }
  function moedaConta(v) { var p = (Math.round((+v || 0) * 100) / 100).toFixed(2).split('.'); return 'R$ ' + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + p[1]; }
  function classeConta(c) { return c.status === 'paga' ? 'paga' : c.status === 'atrasada' ? 'atrasada' : c.apto ? 'apto' : 'aberta'; }
  // na célula: a parcela do apartamento com nome próprio; as outras pelo nome (ou a quantidade, se forem várias)
  function tagsContas(l) {
    var outras = l.filter(function (c) { return !c.apto; }), out = '';
    function tag(c, texto) { return '<span class="ag-tag ag-conta ' + classeConta(c) + '">' + (c.status === 'paga' ? '✓ ' : c.icone + ' ') + esc(texto) + '</span>'; }
    l.filter(function (c) { return c.apto; }).forEach(function (c) { out += tag(c, 'Apartamento' + (c.parcelas ? ' ' + c.parcela + '/' + c.parcelas : '')); });
    if (outras.length <= 2) outras.forEach(function (c) { out += tag(c, c.nome); });
    else out += tag(outras.filter(function (c) { return c.status !== 'paga'; })[0] || outras[0], outras.length + ' contas');
    return out;
  }
  function caixaContas(l) {
    if (!l.length) return '';
    var nomes = { paga: 'paga', atrasada: 'em atraso', hoje: 'vence hoje', pendente: 'a vencer' };
    return '<div class="ag-contas"><b>Contas do dia</b>' + l.map(function (c) {
      return '<div class="ag-conta-l ' + classeConta(c) + '"><span>' + c.icone + ' ' + esc(c.nome) + (c.parcelas ? ' ' + c.parcela + '/' + c.parcelas : '') + '</span><span>' + (c.valor > 0 ? (c.estimado ? '≈ ' : '') + moedaConta(c.valor) + ' · ' : '') + nomes[c.status] + '</span></div>';
    }).join('') + (window.PaulusDespesas && window.PaulusDespesas.abrir ? '<button type="button" class="ag-btn" data-abrir-despesas>Abrir Despesas</button>' : '') + '</div>';
  }
  function cellHtml(d, m, today, sel, wide) {
    var k = key(d), o = official(k), md = mds()[k] || [], all = rows(k), visIdx = all.map(function (e, i) { return i; }).filter(function (i) { return !(view.hideDone && all[i].done) && catOk(all[i]); }), vis = visIdx.map(function (i) { return all[i]; }), ord = order(vis), lim = 999, late = k < today && all.some(function (e) { return !e.done; });
    var pend = all.filter(function (e) { return !e.done; }).length;
    var notes = ord.slice(0, lim).map(function (i) {
      var e = vis[i], c = cleanCat(e.cat);
      return '<span class="ag-note' + (e.done ? ' done' : '') + '" draggable="true" data-dragday="' + k + '" data-dragi="' + visIdx[i] + '"' + (c ? ' style="--cat:' + CATS[c].color + '"' : '') + '><button type="button" class="ag-ck" data-cdone="' + visIdx[i] + '" data-day="' + k + '" aria-pressed="' + (!!e.done) + '" aria-label="' + (e.done ? 'Reabrir' : 'Marcar como concluída') + ': ' + esc(e.text) + '" title="' + (e.done ? 'Concluída — clique para reabrir' : 'Marcar como concluída') + '">✓</button>' + (e.time ? '<b>' + esc(e.time) + '</b> ' : '') + esc(e.text) + '</span>';
    }).join('') + (ord.length > lim ? '<span class="ag-more">+' + (ord.length - lim) + '</span>' : '');
    var pendV = vis.filter(function (e) { return !e.done; }).length;
    var contas = contasDoDia(k);
    if (view.dots && !wide) notes = dotsHtml(vis);
    return '<div class="ag-cell' + (view.dots && !wide && pendV ? ' h' + (pendV > 3 ? 3 : pendV > 1 ? 2 : 1) : '') + (d.getMonth() !== m ? ' out' : '') + (d.getDay() % 6 === 0 ? ' weekend' : '') + (k === today ? ' today' : '') + (k === sel ? ' sel' : '') + (late ? ' late' : '') + '" data-day="' + k + '" role="gridcell" tabindex="' + (k === sel ? 0 : -1) + '" aria-selected="' + (k === sel) + '" aria-label="' +
      esc(dlabel(d, { weekday: 'long', day: 'numeric', month: 'long' }) + (o ? ', ' + officialName(k) : '') + (pend ? ', ' + pend + ' pendente(s)' : '') + (contas.length ? ', contas: ' + contas.map(function (c) { return c.nome + (c.status === 'paga' ? ' (paga)' : ''); }).join(', ') : '')) + '"><span class="ag-n" data-wd="' + WEEK[d.getDay()] + '">' + d.getDate() + '</span>' +
      (o ? '<span class="ag-tag ag-' + esc(o[1]) + '">' + esc(officialName(k)) + '</span>' : '') +
      (md.length ? '<span class="ag-tag ag-mds">MDS' + (md.length > 1 ? ' ×' + md.length : '') + '</span>' : '') + tagsContas(contas) + notes + '</div>';
  }
  function render() {
    if (!ui) return;
    contasMes = {};
    var y = month.getFullYear(), m = month.getMonth(), today = key(new Date()), sel = key(chosen), info = yearData(y);
    q('[data-label]').textContent = MONTHS[m]; q('[data-year]').textContent = y; q('[data-select]').value = m;
    q('[data-months]').innerHTML = MONTHS.map(function (n, i) { return '<button type="button" data-m="' + i + '" class="' + (i === m ? 'on' : '') + '" aria-pressed="' + (i === m) + '">' + n.slice(0, 3) + monthDots(y, i, info) + '</button>'; }).join('');
    var html = '', cells, nWeeks = 6;
    if (view.week) { cells = weekDates(chosen); cells.forEach(function (d) { html += cellHtml(d, d.getMonth(), today, sel, true); }); }
    else { var start = new Date(y, m, 1 - new Date(y, m, 1).getDay(), 12); nWeeks = Math.ceil((new Date(y, m, 1).getDay() + new Date(y, m + 1, 0).getDate()) / 7); for (var i = 0; i < nWeeks * 7; i++) html += cellHtml(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 12), m, today, sel, false); }
    var grid = q('[data-grid]'); grid.innerHTML = html; grid.style.setProperty('--rows', view.week ? 1 : nWeeks); grid.classList.toggle('wk', view.week); grid.classList.toggle('dots', !!view.dots && !view.week); grid.classList.toggle('full', !!view.full && !view.dots && !view.week);
    q('[data-dots-btn]').setAttribute('aria-pressed', !!view.dots); q('[data-full-btn]').setAttribute('aria-pressed', !!view.full && !view.dots);
    q('[data-dock-view-t]').textContent = view.week ? 'Mês' : 'Semana';
    ui.classList.toggle('noside', !view.side); q('[data-side-btn]').setAttribute('aria-pressed', !!view.side); q('[data-fs-btn]').setAttribute('aria-pressed', fsActive());
    q('[data-view-week]').setAttribute('aria-pressed', view.week); q('[data-view-month]').setAttribute('aria-pressed', !view.week);
    q('[data-done-btn]').setAttribute('aria-pressed', !view.hideDone);
    q('[data-locked]').hidden = !!state.key;
    // faixa de informações
    var o = official(sel), pend = rows(sel).filter(function (e) { return !e.done; }).length, late = lateList().length;
    q('[data-date-head]').textContent = dlabel(chosen, { weekday: 'long', day: '2-digit', month: 'long' });
    q('[data-date-kind]').textContent = o ? kindText(sel) : (chosen.getDay() % 6 === 0 ? 'Fim de semana' : 'Dia útil');
    q('[data-date-notes]').textContent = pend + ' pendente' + (pend === 1 ? '' : 's');
    var lateEl = q('[data-late]'); lateEl.hidden = !late; lateEl.textContent = late + ' atrasada' + (late === 1 ? '' : 's');
    var soon = nextMds(); q('[data-mds-next]').hidden = !soon; if (soon) q('[data-mds-next]').textContent = 'MDS ' + soon.when + ': ' + soon.text;
    // legenda e rodapé
    var cnt = { feriado: 0, facultativo: 0, pagamento: 0, extra: 0 }; Object.keys(info.map).forEach(function (k) { var t = info.map[k][1]; cnt[t] = (cnt[t] || 0) + 1; });
    var mk = y + '-' + pad(m + 1), notes = 0, mdsN = 0; Object.keys(state.days).forEach(function (k) { if (k.slice(0, 7) === mk) notes += state.days[k].length; }); Object.keys(mds()).forEach(function (k) { if (k.slice(0, 7) === mk) mdsN += mds()[k].length; });
    q('[data-legend]').innerHTML = ['feriado:Feriado', 'facultativo:Facultativo', 'pagamento:Pagamento', 'extra:13º salário'].map(function (s) { var p = s.split(':'); return cnt[p[0]] ? '<span class="ag-lg ag-' + p[0] + '">' + p[1] + ' ' + cnt[p[0]] + '</span>' : ''; }).join('') + '<span class="ag-lg ag-mds">MDS ' + mdsN + '</span>';
    q('[data-footer]').textContent = (info.estimated ? 'Atenção: ' + y + ' ainda não tem datas oficiais cadastradas — mostrando só feriados calculados (sem pagamentos nem pontos facultativos). ' : !Object.keys(info.map).some(function (k) { return info.map[k][1] === 'pagamento'; }) ? 'Pagamentos e 13º de ' + y + ' ainda não cadastrados. ' : '') + 'Anotações em ' + MONTHS[m].toLowerCase() + ': ' + notes + ' · dias úteis: ' + businessDays(y, m);
    renderFilter(); renderDay(); renderList(); renderNote(); paintSync();
    q('.ag-cal').classList.toggle('wk', !!view.week);
    var on = q('[data-months] .on'); if (on && isMobile()) { try { on.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (_) { /* sem rolagem */ } }
    updateBadge();
  }
  function businessDays(y, m) {
    var n = 0, last = new Date(y, m + 1, 0).getDate(), info = yearData(y).map;
    for (var d = 1; d <= last; d++) { var dt = new Date(y, m, d, 12), o = info[key(dt)]; if (dt.getDay() % 6 !== 0 && !(o && o[1] === 'feriado')) n++; }
    return n;
  }
  function nextMds() {
    var t = new Date(), t0 = new Date(t.getFullYear(), t.getMonth(), t.getDate(), 12), best = null;
    Object.keys(mds()).sort().forEach(function (k) {
      if (best) return; var n = Math.round((day(k) - t0) / 86400000);
      if (n >= 0 && n <= 30) best = { when: n === 0 ? 'hoje' : n === 1 ? 'amanhã' : 'em ' + n + ' dias', text: mdsText(mds()[k][0]) };
    });
    return best;
  }
  function hlText(t) { return hlQ && window.PaulusAgendaBusca ? window.PaulusAgendaBusca.destacar(t, hlQ) : esc(t); }
  function entryHtml(k, i, e, showDate, nxt) {
    var d = day(k), isArm = armed && armed.k === k && armed.i === i;
    return '<li class="ag-entry' + (e.done ? ' done' : '') + (nxt ? ' next' : '') + '"><label class="ag-chk"><input type="checkbox" data-done="' + i + '" data-day="' + k + '"' + (e.done ? ' checked' : '') + ' aria-label="Concluída"><span></span></label>' +
      '<div class="ag-etext" data-jump="' + k + '">' + (showDate ? '<em class="ag-ed">' + d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3) + (d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : '') + '</em>' : '') + (nxt ? '<span class="ag-next">próxima</span>' : '') + (e.time ? '<b class="ag-et">' + esc(e.time) + '</b>' : '') + catBadge(e.cat) + '<span class="ag-txt">' + hlText(e.text) + '</span></div>' +
      '<div class="ag-eact">' + (isArm
        ? (e.series ? '<button type="button" class="ag-danger" data-del="' + i + '" data-day="' + k + '" data-scope="one">Só esta</button><button type="button" class="ag-danger" data-del="' + i + '" data-day="' + k + '" data-scope="series">Esta e as próximas</button>' : '<button type="button" class="ag-danger" data-del="' + i + '" data-day="' + k + '" data-scope="one">Apagar mesmo?</button>')
        : '<button type="button" data-edit="' + i + '" data-day="' + k + '" aria-label="Editar anotação">✎</button>' + (e.done ? '' : (k < key(new Date()) ? '<button type="button" class="ag-mv" data-move="today" data-day="' + k + '" data-i="' + i + '" title="Mover para hoje" aria-label="Mover para hoje">Hoje</button>' : '<button type="button" class="ag-mv" data-move="1" data-day="' + k + '" data-i="' + i + '" title="Adiar para amanhã" aria-label="Adiar para o dia seguinte">+1d</button>') + '<button type="button" class="ag-mv" data-move="7" data-day="' + k + '" data-i="' + i + '" title="Adiar uma semana" aria-label="Adiar uma semana">+7d</button>') + '<button type="button" data-arm="' + i + '" data-day="' + k + '" aria-label="Apagar anotação">×</button>') + '</div></li>';
  }
  function renderDay() {
    var k = key(chosen), o = official(k), md = mds()[k] || [], all = rows(k), ord = order(all).filter(function (i) { return catOk(all[i]); }), nextI = -1;
    if (k === key(new Date())) { var nd = new Date(), hm = pad(nd.getHours()) + ':' + pad(nd.getMinutes()); ord.some(function (i) { var t = cleanTime(all[i].time); if (!all[i].done && t && t >= hm) { nextI = i; return true; } return false; }); }
    var src = md.map(function (it) {
      var s = mdsSource(it);
      return '<div class="ag-mdsbox"><b>MDS · ' + esc(mdsCat(it)) + '</b> ' + esc(mdsText(it)) + (it.obs ? '<small>' + esc(it.obs) + '</small>' : '') + (s && /^https:\/\//.test(s.url || '') ? '<small><a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.nome) + '</a></small>' : '') + '</div>';
    }).join('');
    q('[data-day-card]').innerHTML = '<h3>' + esc(dlabel(chosen, { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })) + (relDay(k) ? ' <small class="ag-rel">' + relDay(k) + '</small>' : '') + '</h3>' + (o ? '<span class="ag-tag ag-' + esc(o[1]) + '">' + esc(kindText(k)) + '</span>' : '') + src + caixaContas(contasDoDia(k)) +
      progressHtml(all) + (all.filter(function (e) { return !e.done; }).length > 1 ? '<button type="button" class="ag-btn ag-doneall" data-done-all>✓ Concluir todas do dia (' + all.filter(function (e) { return !e.done; }).length + ')</button>' : '') +
      (ord.length ? '<ul class="ag-list">' + ord.map(function (i) { return entryHtml(k, i, all[i], false, i === nextI); }).join('') + '</ul><p class="ag-small ag-swipehint">Deslize a anotação: → conclui · ← adia</p>' : '<p class="ag-small">' + (state.key ? 'Sem anotações neste dia.' : 'Agenda trancada.') + '</p>');
  }
  // Lista de anotações com um cabeçalho por dia ("Hoje · qui, 26 nov", "Amanhã · ...", com feriado/pagamento ao lado).
  function groupedHtml(list, flat) {
    var last = '', h = '';
    list.forEach(function (x) {
      if (flat) { h += entryHtml(x.k, x.i, x.e, true); return; }
      if (x.k !== last) {
        last = x.k;
        var rel = relDay(x.k), o = official(x.k);
        h += '<li class="ag-dayhead" data-jump="' + x.k + '"><b>' + (rel ? esc(rel) + ' · ' : '') + esc(dlabel(day(x.k), { weekday: 'short', day: '2-digit', month: 'short' })) + '</b>' + (o ? '<span class="ag-tag ag-' + esc(o[1]) + '">' + esc(officialName(x.k)) + '</span>' : '') + '</li>';
      }
      h += entryHtml(x.k, x.i, x.e, false);
    });
    return '<ul class="ag-list">' + h + '</ul>';
  }
  function renderFilter() {
    var mk = month.getFullYear() + '-' + pad(month.getMonth() + 1), cnt = { all: 0 };
    Object.keys(CATS).forEach(function (c) { cnt[c] = 0; });
    Object.keys(state.days).forEach(function (k) { if (k.slice(0, 7) !== mk) return; state.days[k].forEach(function (e) { cnt.all++; var c = cleanCat(e.cat); if (c) cnt[c]++; }); });
    q('[data-filter]').innerHTML = '<button type="button" data-f="" aria-pressed="' + !view.cat + '">Todos<span>' + cnt.all + '</span></button>' + Object.keys(CATS).map(function (c) {
      return '<button type="button" data-f="' + c + '" style="--cat:' + CATS[c].color + '" aria-pressed="' + (view.cat === c) + '">' + CATS[c].label + '<span>' + cnt[c] + '</span></button>';
    }).join('');
  }
  // Busca completa (PaulusAgendaBusca): várias palavras, "frase", -excluir, #tipo, status:, de:/ate:, mes:, hora:; destaca o que achou.
  function renderSearch(raw, B) {
    var r = B.buscar(state.days, raw, { hoje: key(new Date()), tipo: view.cat, estado: bs.estado, ordem: bs.ordem, limite: 1000 });
    var ro = B.resumo(r.consulta), av = r.avisos.length ? '⚠ ' + r.avisos.join(' · ') : '';
    if (view.cat && !r.consulta.tipo) ro += (ro ? ' · ' : '') + 'tipo ' + CATS[view.cat].label.toLowerCase();
    q('[data-sbar]').hidden = false;
    q('[data-sinfo]').textContent = (ro ? 'Busca: ' + ro : '') + (av ? (ro ? ' · ' : '') + av : '');
    q('[data-sbar]').querySelectorAll('[data-sst]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.sst === bs.estado)); });
    q('[data-sord]').textContent = bs.ordem === 'relevancia' ? 'Relevância' : bs.ordem === 'recentes' ? 'Data ↓' : 'Data ↑';
    q('[data-tabs]').querySelectorAll('[data-tab]').forEach(function (b) { b.classList.remove('on'); b.setAttribute('aria-selected', 'false'); });
    q('[data-summary]').textContent = r.total + ' resultado(s) para a busca' + (r.total > r.itens.length ? ' · mostrando os ' + r.itens.length + ' primeiros' : '');
    hlQ = r.consulta;
    try {
      q('[data-events]').innerHTML = r.itens.length ? groupedHtml(r.itens, bs.ordem === 'relevancia')
        : '<p class="ag-small">' + (B.temCriterio(r.consulta) ? 'Nada encontrado. Tente menos palavras, tire um filtro ou confira a grafia.' : 'Escreva uma palavra, uma data (14/11) ou um filtro como #visita.') + '</p>';
    } finally { hlQ = null; }
  }
  function renderList() {
    var rawSearch = q('[data-search]').value, B = window.PaulusAgendaBusca;
    if (rawSearch.trim() && B) { renderSearch(rawSearch, B); return; }
    q('[data-sbar]').hidden = true; bs.estado = '';
    var search = norm(q('[data-search]').value), mk = month.getFullYear() + '-' + pad(month.getMonth() + 1), t = key(new Date()), ev = [];
    Object.keys(state.days).sort().forEach(function (k) {
      state.days[k].forEach(function (e, i) {
        if (!catOk(e)) return;
        var dt = dlabel(day(k), { day: '2-digit', month: '2-digit', year: 'numeric' });
        if (search) { if (norm(e.text).indexOf(search) < 0 && dt.indexOf(search) < 0 && (!cleanCat(e.cat) || CATS[cleanCat(e.cat) || 'atendimento'].label.toLowerCase().indexOf(search) < 0)) return; }
        else if (tab === 'month' && k.slice(0, 7) !== mk) return;
        else if (tab === 'pending' && e.done) return;
        else if (tab === 'next' && k < t) return;
        ev.push({ k: k, i: i, e: e });
      });
    });
    if (tab === 'next') ev.sort(function (a, b) { return a.k < b.k ? -1 : a.k > b.k ? 1 : 0; });
    q('[data-tabs]').querySelectorAll('[data-tab]').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === tab && !search); b.setAttribute('aria-selected', b.dataset.tab === tab && !search); });
    q('[data-summary]').textContent = search ? ev.length + ' resultado(s) para a busca' : tab === 'month' ? ev.length + ' anotação(ões) · ' + MONTHS[month.getMonth()] + ' ' + month.getFullYear() : tab === 'pending' ? ev.length + ' pendência(s)' : tab === 'all' ? ev.length + ' anotação(ões) no total · ' + ev.filter(function (x) { return x.e.done; }).length + ' concluída(s)' : ev.length + ' compromisso(s) futuro(s)';
    q('[data-events]').innerHTML = ev.length ? groupedHtml(ev.slice(0, 1000)) : '<p class="ag-small">' + (search ? 'Nada encontrado.' : tab === 'pending' ? 'Nenhuma pendência.' : tab === 'month' ? 'Nenhuma anotação neste mês.' : tab === 'all' ? 'Nenhuma anotação ainda.' : 'Nenhum compromisso futuro.') + '</p>';
  }
  function goto(d) { chosen = d; if (d.getMonth() !== month.getMonth() || d.getFullYear() !== month.getFullYear()) month = new Date(d.getFullYear(), d.getMonth(), 1, 12); render(); }
  function moveMonth(n) { month = new Date(month.getFullYear(), month.getMonth() + n, 1, 12); var dim = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate(); chosen = new Date(month.getFullYear(), month.getMonth(), Math.min(chosen.getDate(), dim), 12); render(); }
  function today() { chosen = new Date(); month = new Date(chosen.getFullYear(), chosen.getMonth(), 1, 12); render(); }

  /* ---------- aparência (painel tecnológico) ---------- */
  var CSS = '\
#pa-agenda{--c:#37e6ff;--c2:#8ff4ff;--t:#d6f7ff;--mut:#7fb7c4;--bg:#030d14;--pn:#071a25;--pn2:#0a2431;--ln:#37e6ff33;--ln2:#37e6ff77;--fer:#ff6b5e;--fac:#ffb347;--pag:#6ee7a8;--ext:#6fb6ff;--mds:#b48cff;--mono:ui-monospace,"SF Mono",Menlo,Consolas,monospace;--hud:"Bahnschrift","DIN Alternate","Segoe UI",system-ui,sans-serif;\
position:fixed;inset:10px 14px 22px;z-index:80;display:flex;flex-direction:column;overflow:hidden;color:var(--t);font:13px/1.4 var(--hud);background:radial-gradient(ellipse 80% 50% at 50% -10%,#0d3550cc,transparent 70%),linear-gradient(180deg,#041722f2,#02090ff7);border:1px solid var(--ln2);clip-path:polygon(0 14px,14px 0,calc(100% - 14px) 0,100% 14px,100% calc(100% - 14px),calc(100% - 14px) 100%,14px 100%,0 calc(100% - 14px));box-shadow:0 0 0 1px #000,0 0 40px #37e6ff22 inset,0 18px 60px #000a;backdrop-filter:blur(6px)}\
#pa-agenda[hidden]{display:none!important}#pa-agenda *{box-sizing:border-box}#pa-agenda::before{content:"";position:absolute;inset:0;pointer-events:none;z-index:0;background:repeating-linear-gradient(0deg,#37e6ff08 0 1px,transparent 1px 3px)}\
#pa-agenda>*{position:relative;z-index:1}#pa-agenda>.ag-top{z-index:5}#pa-agenda>.ag-locked,#pa-agenda>.ag-modal{position:absolute}#pa-agenda button,#pa-agenda input,#pa-agenda select{font:inherit;color:inherit}#pa-agenda button{cursor:pointer}\
#pa-agenda button:focus-visible,#pa-agenda input:focus-visible,#pa-agenda select:focus-visible,#pa-agenda .ag-cell:focus-visible,#pa-agenda [data-jump]:focus-visible{outline:2px solid var(--c2);outline-offset:1px}\
.ag-top{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:9px 14px;border-bottom:1px solid var(--ln);background:linear-gradient(90deg,#37e6ff14,transparent 60%)}\
.ag-title{display:flex;align-items:center;gap:9px;margin-right:auto;font:700 14px var(--hud);letter-spacing:.22em;text-transform:uppercase;color:var(--c2);text-shadow:0 0 12px #37e6ff88}.ag-title small{font:500 10px var(--mono);letter-spacing:.1em;color:var(--mut);text-shadow:none}\
.ag-led{width:10px;height:10px;border-radius:50%;background:#51707a;box-shadow:0 0 0 2px #0006}.ag-led-ok{background:#6ee7a8;box-shadow:0 0 10px #6ee7a8,0 0 0 2px #0006;animation:agp 2.4s ease-in-out infinite}.ag-led-connecting{background:var(--fac);box-shadow:0 0 10px var(--fac);animation:agp .8s ease-in-out infinite}.ag-led-error{background:var(--fer);box-shadow:0 0 10px var(--fer)}@keyframes agp{50%{opacity:.35}}\
.ag-btn,.ag-top select{border:1px solid var(--ln2);background:#0a2634cc;color:var(--t);padding:6px 11px;min-height:34px;border-radius:3px;font:600 12px var(--hud);letter-spacing:.04em}.ag-btn:hover{background:#12425a;border-color:var(--c);box-shadow:0 0 12px #37e6ff44}.ag-btn[aria-pressed="true"],.ag-btn.on{background:#37e6ff26;border-color:var(--c);color:var(--c2)}.ag-top select option{background:#06202c}\
.ag-seg{display:inline-flex}.ag-seg .ag-btn:first-child{border-radius:3px 0 0 3px}.ag-seg .ag-btn:last-child{border-radius:0 3px 3px 0;border-left:0}\
.ag-strip{display:flex;align-items:center;gap:7px;overflow:auto;white-space:nowrap;padding:7px 14px;border-bottom:1px solid var(--ln);font:11px var(--mono);scrollbar-width:thin}.ag-chip{padding:4px 9px;border:1px solid var(--ln);background:#06222f99;color:var(--t);border-radius:2px}.ag-chip[hidden]{display:none}.ag-chip.warn{border-color:var(--fac);color:var(--fac)}.ag-chip.late{border-color:var(--fer);color:#ffb0a8;cursor:pointer}.ag-chip.mds{border-color:var(--mds);color:#d4bcff;text-transform:none}.ag-status{margin-left:auto;color:var(--mut);text-transform:none;border-color:transparent;background:none}.ag-status.ag-bad{color:#ffb0a8}\
.ag-months{display:grid;grid-template-columns:repeat(12,1fr);gap:3px;padding:7px 14px 5px}.ag-months button{border:1px solid var(--ln);background:#06222f88;color:var(--mut);padding:5px 0;border-radius:2px;font:600 10px var(--mono);letter-spacing:.08em;text-transform:uppercase}.ag-months button:hover{border-color:var(--c);color:var(--t)}.ag-months .on{background:#37e6ff2b;border-color:var(--c);color:var(--c2);box-shadow:0 0 10px #37e6ff55 inset}\
.ag-body{display:grid;grid-template-columns:minmax(0,1fr) 330px;gap:12px;flex:1;min-height:0;padding:6px 14px 8px}.ag-cal{display:flex;flex-direction:column;min-height:0}\
.ag-mlabel{display:flex;align-items:baseline;gap:10px;padding:2px 2px 6px;font:700 19px var(--hud);letter-spacing:.14em;text-transform:uppercase;color:var(--t)}.ag-mlabel span+span{font:600 13px var(--mono);color:var(--c);letter-spacing:.1em}\
.ag-week,.ag-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr))}.ag-week div{padding:5px 0;text-align:center;font:600 10px var(--mono);letter-spacing:.16em;text-transform:uppercase;color:var(--c);border-bottom:1px solid var(--ln2)}\
.ag-grid{flex:1;min-height:0;grid-template-rows:repeat(6,minmax(54px,1fr));border-left:1px solid var(--ln);overflow:auto}.ag-grid.wk{grid-template-rows:1fr}\
.ag-cell{position:relative;min-width:0;min-height:54px;padding:4px 5px;overflow:hidden;cursor:pointer;border-right:1px solid var(--ln);border-bottom:1px solid var(--ln);background:#06202c66;transition:background .15s}.ag-cell:hover{background:#0d3a4f99}.ag-cell.out{opacity:.38}.ag-cell.weekend{background:#04141d99}\
.ag-cell.sel{background:#37e6ff1f;box-shadow:inset 0 0 0 1px var(--c),0 0 14px #37e6ff55 inset}.ag-cell.today .ag-n{background:var(--c);color:#02202b;box-shadow:0 0 12px var(--c)}.ag-cell.late::after{content:"";position:absolute;top:5px;right:5px;width:6px;height:6px;border-radius:50%;background:var(--fer);box-shadow:0 0 6px var(--fer)}\
.ag-n{display:inline-block;min-width:21px;padding:1px 4px;border-radius:2px;text-align:center;font:600 12px var(--mono);color:var(--t)}\
.ag-tag{display:block;margin-top:2px;padding:1px 5px;border-radius:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:600 10px var(--hud);border-left:3px solid}.ag-feriado{background:#ff6b5e2b;border-color:var(--fer);color:#ffc2bb}.ag-facultativo{background:#ffb3472b;border-color:var(--fac);color:#ffd9a3}.ag-pagamento{background:#6ee7a82b;border-color:var(--pag);color:#b8f5d3}.ag-extra{background:#6fb6ff2b;border-color:var(--ext);color:#c3e0ff}.ag-mds{background:#b48cff2b;border-color:var(--mds);color:#dcc9ff}.ag-conta{background:#ffd16626;border-color:#ffd166;color:#ffe6a8}.ag-conta.apto{background:#37e6ff26;border-color:#37e6ff;color:#bff6ff}.ag-conta.atrasada{background:#ff6b5e38;border-color:#ff6b5e;color:#ffc2bb}.ag-conta.paga{background:#6ee7a81f;border-color:#6ee7a8;color:#b8f5d3;opacity:.75}.ag-contas{margin:8px 0;padding:8px;border-left:3px solid #ffd166;background:#ffd16614}.ag-conta-l{display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px 10px;padding:3px 0}.ag-conta-l.paga{opacity:.65}.ag-conta-l.atrasada{color:#ff9d93}\
.ag-note{display:block;margin-top:2px;padding:1px 5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10.5px;border-left:3px solid var(--cat,#7fb7c4);background:#0c3347;border-radius:0 2px 2px 0}.ag-grid.wk .ag-note{white-space:normal;font-size:12px;padding:3px 6px}.ag-note b{font:600 10px var(--mono);color:var(--c2)}.ag-note.done{opacity:.5;text-decoration:line-through}.ag-more{display:block;margin-top:2px;font:10px var(--mono);color:var(--mut)}\
.ag-grid.full{grid-template-rows:none;grid-auto-rows:minmax(min-content,max-content);align-content:start}.ag-grid.full .ag-cell{overflow:visible}.ag-grid.full .ag-note{white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:anywhere;line-height:1.3;font-size:11.5px;padding:2px 6px}.ag-grid.full .ag-tag{white-space:normal;overflow:visible;text-overflow:clip;max-height:none;overflow-wrap:anywhere}\
.ag-legend{display:flex;gap:6px;flex-wrap:wrap;padding:7px 0 0}.ag-lg{padding:2px 8px;border-radius:2px;font:600 10px var(--mono);border-left:3px solid;letter-spacing:.04em}\
.ag-side{display:flex;flex-direction:column;gap:10px;min-height:0;overflow:auto;padding:2px 2px 8px 10px;border-left:1px solid var(--ln);scrollbar-width:thin;scrollbar-color:var(--ln2) transparent}\
.ag-add{display:flex;gap:5px}.ag-add input,.ag-search{flex:1;min-width:0;padding:9px 11px;min-height:38px;border:1px solid var(--ln2);background:#04141dcc;border-radius:3px;color:var(--t);font:13px var(--mono)}.ag-add input::placeholder,.ag-search::placeholder{color:#5f8e9b}.ag-add input:focus,.ag-search:focus{border-color:var(--c);box-shadow:0 0 12px #37e6ff55}\
.ag-add button{width:40px;flex:none;border:1px solid var(--c);border-radius:3px;background:#37e6ff2e;color:var(--c2);font-size:18px}.ag-add button:hover{background:#37e6ff55}.ag-add button[hidden]{display:none}\
.ag-hint{margin:6px 2px 6px;font:10.5px var(--mono);color:var(--mut);min-height:15px}.ag-catbar{display:flex;gap:4px;flex-wrap:wrap}.ag-catbar button{border:1px solid var(--cat);background:transparent;color:var(--cat);padding:3px 8px;border-radius:2px;font:600 10px var(--hud);letter-spacing:.05em;text-transform:uppercase}.ag-catbar button:hover{background:color-mix(in srgb,var(--cat) 22%,transparent)}\
.ag-card{padding:10px 11px;border:1px solid var(--ln);background:linear-gradient(180deg,#0a2a3a99,#06202c66);border-radius:3px}.ag-card h3{margin:0 0 6px;font:700 12px var(--hud);letter-spacing:.12em;text-transform:uppercase;color:var(--c2)}\
.ag-mdsbox{margin:6px 0;padding:6px 8px;border-left:3px solid var(--mds);background:#b48cff1c;font-size:12px}.ag-mdsbox small{display:block;margin-top:3px;color:var(--mut);font-size:10.5px}.ag-mdsbox a{color:#cdb5ff}\
.ag-tabs{display:flex;gap:3px;border-bottom:1px solid var(--ln)}.ag-tabs button{flex:1;border:0;border-bottom:2px solid transparent;background:transparent;padding:7px 4px;color:var(--mut);font:600 11px var(--hud);letter-spacing:.07em;text-transform:uppercase}.ag-tabs button.on{color:var(--c2);border-color:var(--c);background:#37e6ff14}\
.ag-small{margin:6px 2px;font:11px var(--mono);color:var(--mut)}.ag-list{list-style:none;margin:0;padding:0}\
.ag-entry{display:grid;grid-template-columns:24px 1fr auto;gap:6px;align-items:start;padding:7px 2px;border-bottom:1px dashed var(--ln)}.ag-entry.done .ag-etext>span{text-decoration:line-through;opacity:.55}\
.ag-chk{position:relative;width:22px;height:22px;display:block;cursor:pointer}.ag-chk input{position:absolute;inset:0;opacity:0;margin:0;cursor:pointer}.ag-chk span{position:absolute;inset:2px;border:1px solid var(--c);border-radius:2px;background:#04141d}.ag-chk input:checked+span{background:var(--c);box-shadow:0 0 8px var(--c)}.ag-chk input:checked+span::after{content:"";position:absolute;left:4px;top:0;width:5px;height:10px;border:solid #02202b;border-width:0 2px 2px 0;transform:rotate(45deg)}.ag-chk input:focus-visible+span{outline:2px solid var(--c2)}\
.ag-etext{min-width:0;font-size:12.5px;line-height:1.35;overflow-wrap:anywhere;cursor:pointer}.ag-et{margin-right:6px;font:600 11px var(--mono);color:var(--c2)}.ag-ed{margin-right:6px;font:600 10px var(--mono);font-style:normal;color:var(--fac);text-transform:uppercase}\
.ag-cat{display:inline-block;margin-right:6px;padding:1px 6px;border-radius:2px;background:var(--cat);color:#021b24;font:700 9.5px var(--hud);letter-spacing:.06em;text-transform:uppercase;vertical-align:1px}\
.ag-eact{display:flex;gap:3px}.ag-eact button{min-width:28px;min-height:28px;border:1px solid transparent;background:transparent;color:var(--mut);border-radius:2px;font-size:14px}.ag-eact button:hover{border-color:var(--ln2);color:var(--t)}.ag-eact .ag-danger{padding:2px 7px;border-color:var(--fer);color:#ffb0a8;font:600 10.5px var(--hud);white-space:normal}\
.ag-foot{padding:5px 14px 9px;border-top:1px solid var(--ln);font:10.5px var(--mono);color:var(--mut)}\
.ag-locked,.ag-modal{position:absolute;inset:0;z-index:6;display:flex;align-items:center;justify-content:center;padding:16px;background:#020a10dd;backdrop-filter:blur(4px)}.ag-locked[hidden],.ag-modal[hidden]{display:none}.ag-locked{z-index:4;flex-direction:column;gap:10px;text-align:center;color:var(--mut)}.ag-locked b{font:700 15px var(--hud);letter-spacing:.2em;color:var(--c2)}\
.ag-box{position:relative;width:min(470px,100%);max-height:100%;overflow:auto;padding:18px 18px 16px;border:1px solid var(--c);background:linear-gradient(180deg,#0a2a3af2,#05161ff5);box-shadow:0 0 30px #37e6ff44,0 0 0 1px #000;clip-path:polygon(0 10px,10px 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%)}.ag-box h3{margin:0 0 6px;font:700 14px var(--hud);letter-spacing:.16em;text-transform:uppercase;color:var(--c2)}.ag-box p{margin:6px 0 10px;font-size:12px;color:var(--mut)}\
.ag-box label{display:block;margin:10px 0 3px;font:600 10px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--c)}.ag-box input[type=text],.ag-box input[type=password]{width:100%;padding:10px;min-height:40px;border:1px solid var(--ln2);background:#03111a;border-radius:3px;color:var(--t);font:13px var(--mono)}.ag-box input[data-pass]{-webkit-text-security:disc;text-security:disc}.ag-box input:focus{border-color:var(--c);box-shadow:0 0 12px #37e6ff55}\
.ag-row{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}.ag-btn.primary{background:#37e6ff33;border-color:var(--c);color:var(--c2)}.ag-st{margin:8px 0 0;font:11px var(--mono)}.ag-st-ok{color:var(--pag)}.ag-st-connecting{color:var(--fac)}.ag-st-error{color:#ffb0a8}.ag-st-off{color:var(--mut)}.ag-msg{min-height:16px;margin:8px 0 0;font:11px var(--mono);color:#ffb0a8}\
.ag-kpis{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin:8px 0}.ag-kpis div{padding:8px 4px;text-align:center;border:1px solid var(--ln);background:#06222f99}.ag-kpis b{display:block;font:700 20px var(--mono);color:var(--c2)}.ag-kpis span{font:600 9px var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--mut)}.ag-kpi-late b{color:var(--fer)}\
.ag-bars{display:flex;align-items:flex-end;gap:3px;height:120px;margin:12px 0 4px;padding:0 2px;border-bottom:1px solid var(--ln2)}.ag-bar{flex:1;min-width:0;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center}.ag-bar-col{width:100%;display:flex;flex-direction:column-reverse;min-height:1px}.ag-bar-col i{display:block;min-height:0}.ag-bar span{margin-top:3px;font:8px var(--mono);color:var(--mut)}\
.d{background:var(--c)}.p{background:var(--fac)}.l{background:var(--fer)}.ag-leg{display:flex;gap:12px;margin:16px 0 8px;font:10px var(--mono);color:var(--mut)}.ag-leg i{display:inline-block;width:9px;height:9px;margin-right:4px}\
.ag-hb>div{display:grid;grid-template-columns:90px 1fr 26px;gap:8px;align-items:center;margin:4px 0;font:11px var(--mono)}.ag-hb-t{height:7px;background:#04141d;border:1px solid var(--ln)}.ag-hb-t i{display:block;height:100%}.ag-hb b{text-align:right;color:var(--c2)}\
.ag-filter{display:flex;gap:4px;flex-wrap:wrap;padding:6px 0 0}#pa-agenda .ag-filter button{border:1px solid var(--cat,var(--ln2));background:transparent;color:var(--cat,var(--t));padding:3px 9px;border-radius:2px;font:600 10px var(--hud);letter-spacing:.05em;text-transform:uppercase}#pa-agenda .ag-filter button[aria-pressed="true"]{background:color-mix(in srgb,var(--cat,var(--c)) 26%,transparent);box-shadow:0 0 0 1px var(--cat,var(--c)) inset}.ag-filter button span{margin-left:5px;font:600 10px var(--mono);opacity:.8}\
.ag-dots{display:flex;flex-wrap:wrap;gap:3px;align-items:center;margin-top:5px}.ag-dots i{width:8px;height:8px;border-radius:50%;background:var(--cat);box-shadow:0 0 5px var(--cat)}.ag-dots i.dn{background:transparent;border:1.5px solid var(--cat);box-shadow:none;opacity:.7}.ag-dots em{font:600 9px var(--mono);font-style:normal;color:var(--mut)}\
.ag-cell.h1{background:color-mix(in srgb,var(--c) 8%,transparent)}.ag-cell.h2{background:color-mix(in srgb,var(--c) 16%,transparent)}.ag-cell.h3{background:color-mix(in srgb,var(--c) 26%,transparent)}.ag-cell.drop{outline:2px dashed var(--c2);outline-offset:-2px;background:#37e6ff33}.ag-note[draggable="true"]{cursor:grab}\
.ag-dayhead{position:sticky;top:0;z-index:1;display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0 0;padding:5px 2px 4px;border-bottom:1px solid var(--ln2);background:var(--bg);cursor:pointer;font:700 10.5px var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--c2)}.ag-dayhead .ag-tag{margin:0}\
.ag-prog{height:5px;margin:8px 0 3px;background:#04141d;border:1px solid var(--ln)}.ag-prog i{display:block;height:100%;background:var(--c);box-shadow:0 0 8px var(--c)}.ag-progt{margin:0 0 6px}.ag-rel{margin-left:6px;padding:1px 6px;border-radius:2px;background:#37e6ff26;color:var(--c2);font:600 10px var(--mono);letter-spacing:.06em;text-transform:uppercase;vertical-align:1px}\
.ag-entry.next{background:linear-gradient(90deg,#37e6ff1f,transparent);box-shadow:inset 3px 0 0 var(--c)}.ag-next{margin-right:6px;font:700 9px var(--mono);letter-spacing:.08em;color:var(--c2);text-transform:uppercase}#pa-agenda .ag-eact button.ag-mv{min-width:26px;padding:0 3px;font:600 10px var(--mono)}\
@media(max-width:700px){.ag-grid{flex:none}.ag-body{grid-auto-rows:max-content}.ag-cal{flex:none}}\
@media(max-width:860px){.ag-body{grid-template-columns:minmax(0,1fr) 270px}}\
@media(max-width:700px){#pa-agenda{inset:4px}.ag-body{grid-template-columns:1fr;overflow:auto;align-content:start}.ag-cal{min-height:420px}.ag-grid{min-height:330px}.ag-side{border-left:0;border-top:1px solid var(--ln);padding:10px 0 0}.ag-months{grid-template-columns:repeat(6,1fr)}.ag-status{margin-left:0}}\
@media(max-width:560px){#pa-agenda{inset:0;clip-path:none;border:0}.ag-top{gap:5px;padding:7px 8px}.ag-title small{display:none}.ag-btn,.ag-top select{padding:6px 8px}.ag-body{padding:4px 8px}.ag-cell{min-height:46px;padding:2px 3px}.ag-tag,.ag-note{font-size:8.5px}.ag-kpis{grid-template-columns:repeat(3,1fr)}}\
#pa-agenda mark{background:#ffd54a;color:#1a1400;border-radius:2px;padding:0 1px}.ag-sbar{display:flex;flex-direction:column;gap:5px;margin:6px 0}.ag-sbtns{display:flex;flex-wrap:wrap;gap:4px}.ag-sbtns button{padding:5px 9px;min-height:30px;border:1px solid var(--ln);background:#04141d99;border-radius:3px;color:var(--t);font-size:12px;cursor:pointer}.ag-sbtns button[aria-pressed=true]{border-color:var(--c);background:#37e6ff26;color:var(--c2)}.ag-sbtns button[data-sclear]{margin-left:auto}.ag-shelp{margin:4px 0;font-size:12px;color:var(--mut)}.ag-shelp summary{cursor:pointer}.ag-shelp p{margin:4px 0 0;line-height:1.5}body.claro .ag-sbtns button{background:#fff}body.claro #pa-agenda mark{background:#ffe27a}\
@media(prefers-reduced-motion:reduce){#pa-agenda *{animation:none!important;transition:none!important}}';

  /* ---------- celular: barra inferior, folha do dia, alvos de toque grandes ---------- */
  var MOBILE_CSS = [
    '.ag-dock,.ag-sheethead,.ag-quick,.ag-swipehint{display:none}',
    '#pa-agenda button,#pa-agenda .ag-cell,#pa-agenda select{touch-action:manipulation;-webkit-tap-highlight-color:transparent}',
    '.ag-entry{transition:transform .16s ease,background .16s}.ag-entry.sw-ok{background:#6ee7a82e}.ag-entry.sw-mv{background:#ffb3472e}',
    '@media(max-width:700px){',
    'html #pa-agenda{inset:0;clip-path:none;border:0;--dock:60px}',
    'html #pa-agenda::before{display:none}',
    '#pa-agenda>.ag-top{flex-wrap:nowrap;overflow-x:auto;gap:6px;padding:calc(8px + env(safe-area-inset-top)) 10px 8px;scrollbar-width:none;-webkit-overflow-scrolling:touch}',
    '#pa-agenda>.ag-top::-webkit-scrollbar,.ag-strip::-webkit-scrollbar,.ag-months::-webkit-scrollbar,.ag-quick::-webkit-scrollbar{display:none}',
    '.ag-top>*{flex:none}.ag-title{margin-right:6px;letter-spacing:.14em}.ag-title small,.ag-zoom,[data-keys],[data-print],[data-today]{display:none!important}',
    '.ag-btn,.ag-top select{min-height:42px;padding:8px 12px;font-size:13px}',
    '.ag-strip{padding:6px 10px;-webkit-overflow-scrolling:touch}',
    '.ag-months{display:flex;overflow-x:auto;gap:4px;padding:6px 10px 4px;scroll-snap-type:x proximity;-webkit-overflow-scrolling:touch}',
    '.ag-months button{flex:none;min-width:52px;min-height:38px;padding:8px 10px;scroll-snap-align:center;font-size:11px}',
    '#pa-agenda>.ag-body{position:static;z-index:auto;display:block;overflow:auto;padding:2px 8px 0;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}',
    '.ag-cal{flex:none;min-height:0}.ag-mlabel{font-size:17px;padding:2px 2px 4px}',
    'html .ag-grid{flex:none;overflow:visible;grid-template-rows:none;grid-auto-rows:minmax(50px,auto);min-height:0}.ag-cell{min-height:50px;padding:3px 3px 4px}.ag-n{font-size:13px;min-width:24px;padding:2px 4px}',
    '.ag-cell .ag-tag{font-size:8.5px;padding:0 3px}.ag-dots i{width:9px;height:9px}',
    '.ag-cal.wk .ag-week{display:none}.ag-cal.wk .ag-grid{grid-template-columns:1fr;grid-template-rows:none;border-left:0}',
    '.ag-cal.wk .ag-cell{min-height:64px;padding:8px 10px}.ag-cal.wk .ag-n{display:inline-flex;align-items:center;gap:8px;font-size:15px}.ag-cal.wk .ag-n::after{content:attr(data-wd);font:600 11px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--mut)}',
    '.ag-cal.wk .ag-note{font-size:12.5px;padding:4px 8px;white-space:normal}.ag-cal.wk .ag-cell.today .ag-n::after{color:#02202b}',
    '.ag-filter button{min-height:36px;padding:6px 11px}',
    '.ag-foot{padding:5px 12px calc(var(--dock) + env(safe-area-inset-bottom) + 30px)}',
    /* barra inferior */
    '#pa-agenda>.ag-dock{display:grid;grid-template-columns:repeat(5,1fr);position:absolute;left:0;right:0;bottom:0;z-index:6;padding-bottom:env(safe-area-inset-bottom);background:linear-gradient(180deg,#041722f6,#02090ffa);border-top:1px solid var(--ln2);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}',
    '.ag-dock button{position:relative;min-height:var(--dock);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;border:0;background:transparent;color:var(--mut);font:600 10px var(--hud);letter-spacing:.08em;text-transform:uppercase}',
    '.ag-dock button b{font-size:19px;line-height:1;font-weight:600;color:var(--c2)}.ag-dock button:active{background:#37e6ff22}',
    '.ag-dock .fab b{display:grid;place-items:center;width:48px;height:48px;margin-top:-22px;border-radius:50%;background:linear-gradient(180deg,#37e6ff,#1fb6d4);color:#02202b;font-size:26px;box-shadow:0 0 18px #37e6ffaa,0 0 0 4px #02090f}',
    '.ag-dock .fab{color:var(--c2)}',
    /* folha do dia (sobe de baixo) */
    '#pa-agenda .ag-side{position:absolute;left:0;right:0;bottom:calc(var(--dock) + env(safe-area-inset-bottom));z-index:5;max-height:60%;overflow-y:auto;overscroll-behavior:contain;padding:0 12px 14px;gap:8px;border:0;border-top:1px solid var(--c);border-radius:16px 16px 0 0;background:linear-gradient(180deg,#06222f,#030f17);box-shadow:0 -12px 40px #000c,0 -1px 0 #37e6ff55;transform:translateY(calc(100% + 90px));visibility:hidden;transition:transform .26s cubic-bezier(.2,.8,.2,1),visibility 0s linear .26s;-webkit-overflow-scrolling:touch}',
    '#pa-agenda.sheet .ag-side{transform:none;visibility:visible;transition:transform .26s cubic-bezier(.2,.8,.2,1)}',
    '#pa-agenda.sheet.tall .ag-side{max-height:calc(100% - 96px)}',
    '#pa-agenda.sheet-drag .ag-side{transition:none}',
    '.ag-sheethead{display:flex;align-items:center;gap:8px;position:sticky;top:0;z-index:2;margin:0 -12px;padding:4px 12px 4px;background:inherit;touch-action:none}',
    '.ag-grab{flex:1;display:grid;place-items:center;min-height:30px;border:0;background:transparent;padding:0}.ag-grab i{width:44px;height:5px;border-radius:3px;background:var(--ln2)}',
    '.ag-sheethead>span{position:absolute;left:14px;font:700 11px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--c2);pointer-events:none}',
    '.ag-sheetx{flex:none;width:40px;height:40px;border:1px solid var(--ln2);border-radius:50%;background:#03111a;color:var(--t);font-size:14px}',
    '.ag-add input,.ag-search,.ag-box input[type=text],.ag-box input[type=password]{font-size:16px;min-height:46px}',
    '.ag-add button{width:48px;min-height:46px}',
    '.ag-hint{font-size:11.5px}',
    '.ag-quick{display:flex;gap:6px;overflow-x:auto;margin:0 -12px 6px;padding:2px 12px;scrollbar-width:none;-webkit-overflow-scrolling:touch}',
    '.ag-quick button{flex:none;min-height:38px;padding:6px 13px;border:1px solid var(--ln2);border-radius:999px;background:#0a2634cc;color:var(--t);font:600 12px var(--hud)}.ag-quick button:active{background:#37e6ff33}.ag-quick .sep{flex:none;width:1px;background:var(--ln2);margin:4px 2px}',
    '.ag-catbar{flex-wrap:nowrap;overflow-x:auto;margin:0 -12px;padding:2px 12px;scrollbar-width:none;-webkit-overflow-scrolling:touch}.ag-catbar::-webkit-scrollbar{display:none}.ag-catbar button{flex:none;min-height:36px;padding:6px 11px;font-size:11px}.ag-hint{min-height:0;margin:2px 2px 4px}',
    '.ag-tabs button{min-height:42px}',
    '.ag-entry{grid-template-columns:30px 1fr auto;gap:8px;padding:10px 2px}.ag-chk{width:28px;height:28px}.ag-chk span{inset:3px}',
    '.ag-etext{font-size:14px}.ag-et{font-size:12px}',
    '.ag-eact{gap:2px}.ag-eact button{min-width:40px;min-height:40px;font-size:15px}#pa-agenda .ag-eact button.ag-mv{min-width:40px;font-size:11px}',
    '.ag-doneall{min-height:42px}',
    '.ag-note .ag-ck{width:20px;height:20px}',
    '.ag-swipehint{display:block}',
    '.ag-modal{align-items:flex-end;padding:0}.ag-modal .ag-box{width:100%;border-radius:16px 16px 0 0;clip-path:none;max-height:92%;padding-bottom:calc(16px + env(safe-area-inset-bottom))}',
    '.ag-kpis{grid-template-columns:repeat(3,1fr)}',
    /* Android: leitura e toque melhores */
    'html #pa-agenda{height:100vh;height:100dvh;overscroll-behavior:contain;-webkit-text-size-adjust:100%;text-size-adjust:100%}',
    '.ag-week{position:sticky;top:0;z-index:3;background:var(--bg)}.ag-week div{padding:7px 0;font-size:11px;letter-spacing:.08em}',
    /* mês: o texto das anotações vira barras coloridas (até 3 por dia); o texto completo está na folha do dia */
    '.ag-cal:not(.wk) .ag-grid:not(.dots):not(.full) .ag-cell{min-height:60px;padding:4px 3px 5px}',
    '.ag-cal:not(.wk) .ag-grid:not(.dots):not(.full) .ag-n{font-size:14px;min-width:26px;padding:3px 4px;font-weight:700}',
    '.ag-cal:not(.wk) .ag-grid:not(.dots):not(.full) .ag-note{height:5px;margin-top:3px;padding:0;font-size:0;line-height:0;overflow:hidden;border-left:0;border-radius:3px;background:var(--cat,#7fb7c4)}',
    '.ag-cal:not(.wk) .ag-grid:not(.dots):not(.full) .ag-note>*{display:none}',
    '.ag-cal:not(.wk) .ag-grid:not(.dots):not(.full) .ag-note~.ag-note~.ag-note~.ag-note{display:none}',
    '.ag-cal:not(.wk) .ag-grid:not(.dots):not(.full) .ag-note.done{opacity:.35;text-decoration:none}',
    '.ag-cal:not(.wk) .ag-grid.full .ag-cell{min-height:60px;padding:4px 3px 5px}.ag-cal:not(.wk) .ag-grid.full .ag-note{font-size:10px;line-height:1.25;padding:2px 3px;border-left-width:2px}.ag-cal:not(.wk) .ag-grid.full .ag-note .ag-ck{display:none}.ag-cal:not(.wk) .ag-grid.full .ag-n{font-size:14px;min-width:26px;padding:3px 4px;font-weight:700}.ag-cal:not(.wk) .ag-grid.full .ag-cell .ag-tag{max-height:none;overflow:visible}',
    '.ag-cal:not(.wk) .ag-cell .ag-tag{font-size:9.5px;line-height:1.25;padding:1px 3px;white-space:normal;max-height:2.5em;overflow:hidden;border-left-width:2px}',
    '.ag-cell.sel{box-shadow:inset 0 0 0 2px var(--c),0 0 14px #37e6ff55 inset}',
    '.ag-cell:active{background:#37e6ff33}',
    '.ag-dock button{font-size:11px;letter-spacing:.04em}',
    '.ag-chip{padding:7px 11px;font-size:12px}',
    '.ag-sheetx{width:44px;height:44px}',
    '.ag-foot{font-size:11.5px}',
    '}',
    /* toque não deixa "hover" preso depois de tocar */
    '@media(hover:none){.ag-cell:hover{background:#06202c66}.ag-cell.sel:hover{background:#37e6ff1f}.ag-btn:hover{background:#0a2634cc;border-color:var(--ln2);box-shadow:none}.ag-btn[aria-pressed="true"]:hover,.ag-btn.on:hover{background:#37e6ff26;border-color:var(--c)}.ag-btn.primary:hover{background:#37e6ff33;border-color:var(--c)}}',
    /* celular deitado: barra mais baixa e folha mais alta */
    '@media(max-width:960px) and (max-height:480px) and (orientation:landscape){html #pa-agenda{--dock:46px}.ag-dock button{flex-direction:row;gap:6px;font-size:11px}.ag-dock .fab b{width:38px;height:38px;margin-top:-14px;font-size:22px}#pa-agenda .ag-side{max-height:80%}.ag-cal:not(.wk) .ag-grid:not(.dots) .ag-cell{min-height:46px}}',
    '@media(max-width:700px) and (max-height:620px){.ag-months{display:none}}',
    'body.claro .ag-dock{background:linear-gradient(180deg,#ffffffee,#eef5f8f5)}body.claro .ag-dock button b{color:#075a6c}body.claro .ag-dock .fab b{color:#fff;background:#0b7a91;box-shadow:0 4px 14px #0b7a9188,0 0 0 4px #eef5f8}',
    'body.claro #pa-agenda .ag-side{background:linear-gradient(180deg,#fff,#eef5f8);box-shadow:0 -12px 40px #0b2a3544}body.claro .ag-sheetx{background:#fff}body.claro .ag-quick button{background:#fff}'
  ].join('\n');


  /* ---------- computador: tela cheia de verdade, calendário grande, anotações legíveis ---------- */
  var DESK_CSS = [
    '.ag-spacer{flex:1}.ag-menu{position:relative;display:inline-block}.ag-menu-btn[aria-expanded="true"]{background:#37e6ff26;border-color:var(--c);color:var(--c2)}',
    '@media(min-width:701px){',
    /* ocupa a tela inteira: sem margem, sem cantos cortados */
    'html #pa-agenda{inset:0;clip-path:none;border:0;border-radius:0;box-shadow:none;background:radial-gradient(ellipse 70% 40% at 50% -8%,#0d3550d9,transparent 70%),linear-gradient(180deg,#041722,#02090f);backdrop-filter:none}',
    'html #pa-agenda::before{opacity:.5}',
    /* barra do topo enxuta; o que é raro vai para "Mais" */
    '#pa-agenda>.ag-top{flex-wrap:nowrap;gap:7px;padding:8px 16px;overflow:visible}.ag-top>*{flex:none}.ag-title{margin-right:10px;font-size:15px}.ag-title small{display:none}',
    '.ag-top .ag-btn,.ag-top select{min-height:34px}',
    '.ag-menu-list{display:none;position:absolute;right:0;top:calc(100% + 6px);z-index:30;width:236px;padding:8px;flex-direction:column;gap:4px;border:1px solid var(--c);background:linear-gradient(180deg,#0a2a3afa,#05161ffa);box-shadow:0 14px 40px #000b,0 0 24px #37e6ff33;border-radius:4px}',
    '.ag-menu.open .ag-menu-list{display:flex}.ag-menu-list .ag-btn{width:100%;text-align:left;justify-content:flex-start}.ag-menu-list .ag-zoom{display:flex}.ag-menu-list .ag-zoom .ag-btn{flex:1;text-align:center}',
    /* faixa de informações e meses: mais baixas, para sobrar altura ao calendário */
    '.ag-strip{padding:5px 16px}.ag-months{padding:5px 16px 3px;gap:4px}.ag-months button{padding:4px 0}',
    /* corpo: calendário + painel (que pode ser escondido) */
    '#pa-agenda>.ag-body{grid-template-columns:minmax(0,1fr) clamp(300px,22vw,400px);gap:0;padding:0}',
    '#pa-agenda.noside>.ag-body{grid-template-columns:minmax(0,1fr)}#pa-agenda.noside .ag-side{display:none}',
    '.ag-cal{padding:6px 14px 4px 16px}',
    '.ag-mlabel{align-items:baseline;gap:14px;padding:0 2px 6px;font-size:clamp(22px,2.3vw,34px);letter-spacing:.12em;line-height:1.1}.ag-mlabel span+span{font-size:clamp(15px,1.4vw,20px)}',
    '.ag-week div{padding:6px 0;font-size:12px;letter-spacing:.2em}',
    /* grade: só as semanas do mês, ocupando todo o espaço; a linha cresce se o texto pedir */
    'html #pa-agenda .ag-grid{grid-template-rows:repeat(var(--rows,6),minmax(min-content,1fr));grid-auto-rows:auto;align-content:stretch;scrollbar-width:thin;scrollbar-color:var(--ln2) transparent}',
    'html #pa-agenda .ag-grid.wk{grid-template-rows:1fr}',
    '#pa-agenda .ag-cell{min-height:0;padding:6px 7px 7px;overflow:visible;background:#06202c80}#pa-agenda .ag-cell:hover{background:#0d3a4fb3}',
    '#pa-agenda .ag-cell.out{opacity:.3}#pa-agenda .ag-cell.out .ag-note{opacity:.8}',
    '#pa-agenda .ag-cell.today{box-shadow:inset 0 0 0 1px var(--c),0 0 22px #37e6ff33 inset;background:#0d3a4f80}',
    '#pa-agenda .ag-n{min-width:26px;padding:2px 6px;font:700 clamp(13px,1.1vw,16px) var(--mono)}',
    '#pa-agenda .ag-tag{margin-top:4px;padding:2px 6px;font-size:clamp(10.5px,.82vw,12px);white-space:normal;overflow-wrap:anywhere}',
    /* anotações: cartões legíveis, com a cor do tipo */
    'html #pa-agenda .ag-grid .ag-note{margin-top:4px;padding:3px 7px 4px;font-size:clamp(12px,.96vw,15px);line-height:1.38;white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:anywhere;border-left-width:3px;border-radius:0 3px 3px 0;background:color-mix(in srgb,var(--cat,#7fb7c4) 15%,#08232f)}',
    'html #pa-agenda .ag-grid .ag-note b{font-size:.92em;color:var(--c2)}',
    'html #pa-agenda .ag-grid.wk .ag-note{font-size:clamp(13.5px,1.1vw,17px);padding:6px 10px}',
    'html #pa-agenda .ag-grid.wk .ag-cell{padding:10px 12px}',
    '.ag-note .ag-ck{width:17px;height:17px}',
    '.ag-legend{padding:5px 0 0}.ag-filter{padding:5px 0 0}',
    /* painel do dia */
    '.ag-side{padding:10px 14px 10px 14px;background:#04141d66;gap:12px}',
    '.ag-etext{font-size:13.5px;line-height:1.42}.ag-et{font-size:12px}',
    '.ag-card h3{font-size:12.5px}',
    '.ag-foot{padding:4px 16px 6px}',
    '}',
    '@media(min-width:701px) and (max-width:900px){#pa-agenda>.ag-body{grid-template-columns:minmax(0,1fr) 260px}.ag-top .ag-btn{padding:6px 8px}}',
    /* celular: o menu "Mais" vira a mesma fila de antes; painel e tela cheia não se aplicam */
    '@media(max-width:700px){.ag-menu,.ag-menu-list{display:contents}.ag-menu-btn,[data-side-btn],[data-fs-btn],.ag-spacer{display:none!important}}',
    'body.claro .ag-menu-list{background:#fff;box-shadow:0 14px 40px #0b2a3544}',
    'body.claro #pa-agenda .ag-grid .ag-note{background:color-mix(in srgb,var(--cat,#46646e) 14%,#fff)}',
    'body.claro #pa-agenda .ag-cell{background:#ffffffc0}body.claro #pa-agenda .ag-cell:hover{background:#dff0f5}body.claro #pa-agenda .ag-cell.today{background:#0b7a9118;box-shadow:inset 0 0 0 2px var(--c)}',
    'body.claro html #pa-agenda,html body.claro #pa-agenda{background:linear-gradient(180deg,#f9fcfd,#e8f1f4)}',
    'body.claro .ag-side{background:#ffffff80}'
  ].join('\n');

  /* ---------- aparência "caderno do Argo" em versão J.A.R.V.I.S. ---------- */
  CSS += [
    '@font-face{font-family:"Lora";src:url(lora-400-normal.woff2) format("woff2");font-weight:400 500;font-style:normal;font-display:swap}',
    '@font-face{font-family:"Lora";src:url(lora-700-normal.woff2) format("woff2");font-weight:600 800;font-style:normal;font-display:swap}',
    '@font-face{font-family:"Lora";src:url(lora-700-italic.woff2) format("woff2");font-weight:600 800;font-style:italic;font-display:swap}',
    '@font-face{font-family:"Caveat";src:url(caveat-700.woff2) format("woff2");font-weight:400 800;font-display:swap}',
    '#pa-agenda{padding-left:30px;clip-path:none;border-radius:6px 18px 18px 6px}',
    /* lombada com argolas, como no Argo: aqui é um trilho de energia */
    '#pa-agenda>.ag-binding{position:absolute;left:0;top:0;bottom:0;width:30px;z-index:5;background:linear-gradient(90deg,#010609,#0a3346 60%,#06202c);border-right:1px solid var(--c);box-shadow:0 0 14px #37e6ff55}',
    '.ag-binding::before{content:"";position:absolute;left:8px;width:14px;top:12px;bottom:12px;background:radial-gradient(circle,#dffcff 0 2px,#37e6ff 2.5px 3px,transparent 3.5px 4.5px,#37e6ff99 5px 6px,transparent 6.5px) 0 0/14px 26px repeat-y;filter:drop-shadow(0 0 3px #37e6ff)}',
    /* capa: título em itálico serifado + reator */
    '.ag-title{font:italic 800 24px/1.05 Georgia,"Times New Roman",serif;letter-spacing:0;text-transform:none}',
    '.ag-title small{display:block;font:italic 12px Georgia,serif;color:var(--mut);letter-spacing:.02em;text-shadow:none}',
    '.ag-title .ag-led{width:30px;height:30px;flex:none;border:2px dashed var(--c);background:radial-gradient(circle,#dffcff 0 3px,#37e6ff66 4px 6px,transparent 7px);box-shadow:0 0 12px #37e6ff88,0 0 8px #37e6ff66 inset;animation:ag-reator 14s linear infinite}',
    '.ag-title .ag-led-ok{border-color:var(--pag)}.ag-title .ag-led-error{border-color:var(--fer)}',
    '@keyframes ag-reator{to{transform:rotate(360deg)}}',
    '.ag-top .ag-btn,.ag-top select{border-radius:20px}.ag-seg .ag-btn:first-child{border-radius:20px 0 0 20px}.ag-seg .ag-btn:last-child{border-radius:0 20px 20px 0}',
    /* faixa dos 12 meses com pontos do que há em cada um */
    '.ag-months button{display:flex;flex-direction:column;align-items:center;gap:3px;border-radius:10px;font-weight:800;text-transform:capitalize}',
    '.ag-months button.on{background:var(--c);border-color:var(--c);color:#02202b;box-shadow:0 0 14px #37e6ff77}',
    '.ag-mdots{display:flex;gap:3px;height:6px}.ag-mdots i{width:6px;height:6px;border-radius:50%}.ag-mdots .feriado{background:var(--fer)}.ag-mdots .facultativo{background:var(--fac)}.ag-mdots .pagamento{background:var(--pag)}.ag-mdots .extra{background:var(--ext)}.ag-mdots .mds{background:var(--mds)}.ag-mdots .nota{box-shadow:0 0 0 1.5px var(--c2) inset}',
    /* página do calendário e página das anotações */
    '.ag-body{grid-template-columns:minmax(0,1fr) 310px}.ag-side{border-left:1px dashed var(--c);box-shadow:inset 10px 0 12px -12px #37e6ff}',
    '.ag-week{border-bottom:2px solid var(--c)}.ag-week div{font:800 12px var(--hud)}.ag-week div:first-child{color:var(--fer)}',
    '.ag-cell{border-radius:4px}.ag-cell:hover{transform:translateY(-1px)}.ag-n{font:700 13px var(--hud)}',
    '.ag-cell:nth-child(7n+1) .ag-n{color:var(--fer)}.ag-cell.today .ag-n,.ag-cell.today:nth-child(7n+1) .ag-n{color:#02202b}',
    '.ag-cell.today{background:#37e6ff26;box-shadow:inset 0 0 0 3px var(--c),0 0 16px #37e6ff66;animation:ag-hoje 3s ease-in-out infinite}',
    '.ag-cell.today .ag-n::before{content:"HOJE ";font-size:9px;letter-spacing:.1em}',
    '@keyframes ag-hoje{50%{box-shadow:inset 0 0 0 3px var(--c),0 0 26px #37e6ffaa}}',
    '.ag-cell.late{box-shadow:inset 4px 0 0 var(--fer)}',
    '.ag-note{font:italic 700 13px/1.2 Georgia,"Times New Roman",serif;color:var(--c2);background:transparent;border-left-width:2px}.ag-note b{font-style:normal}',
    '.ag-side h3,.ag-card h3{font:italic 800 17px Georgia,serif;letter-spacing:0;text-transform:none}',
    '@media(min-width:701px){.ag-mlabel{display:none}.ag-grid{grid-template-rows:none;grid-auto-rows:minmax(76px,1fr)}.ag-grid .ag-note{white-space:normal;overflow-wrap:anywhere}.ag-grid.wk .ag-note{font-size:17px}.ag-grid.wk .ag-n{font-size:20px}}',
    '@media(max-width:700px){#pa-agenda{padding-left:16px}#pa-agenda>.ag-binding{width:16px}.ag-binding::before{left:1px}.ag-title{font-size:19px}.ag-title .ag-led{width:22px;height:22px}.ag-note{font-size:10.5px}.ag-cell.today .ag-n::before{content:none}}',
    '@media(prefers-reduced-motion:reduce){.ag-title .ag-led,.ag-cell.today{animation:none}.ag-cell:hover{transform:none}}',
    '#pa-agenda,#pa-agenda *{font-family:Lora,Georgia,"Times New Roman",serif}',
    '#pa-agenda .ag-note,#pa-agenda .ag-note span,#pa-agenda .ag-etext>span:not([class]){font-family:Caveat,cursive;font-style:normal;font-weight:700}',
    '#pa-agenda .ag-note{font-size:17px;line-height:1.12}#pa-agenda .ag-note b{font-size:11px}#pa-agenda .ag-grid.wk .ag-note{font-size:21px}#pa-agenda .ag-etext>span:not([class]){font-size:19px;line-height:1.1;color:var(--c2)}',
    '@media(max-width:700px){#pa-agenda .ag-note{font-size:13px}}',
    '@media print{#pa-agenda>.ag-binding{display:none}}'
  ].join('\n');

  /* ---------- leitura (vem por último): texto em fonte limpa, maior, e anotação usando a largura toda ---------- */
  CSS += [
    '#pa-agenda{--read:system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans",Arial,sans-serif}',
    '#pa-agenda .ag-note,#pa-agenda .ag-note span,#pa-agenda .ag-etext,#pa-agenda .ag-etext *,#pa-agenda .ag-nform textarea,#pa-agenda .ag-nform input,#pa-agenda .ag-nform select,#pa-agenda .ag-add input,#pa-agenda .ag-search{font-family:var(--read);font-style:normal}',
    '#pa-agenda .ag-note{font-size:13px;font-weight:500;line-height:1.3;color:var(--t)}#pa-agenda .ag-note b{font-size:12px;font-weight:700;color:var(--c2)}',
    /* no mês, até 3 linhas por anotação: o texto inteiro fica a um clique */
    '#pa-agenda .ag-grid:not(.wk):not(.full) .ag-note{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}',
    '#pa-agenda .ag-grid.wk .ag-note{font-size:15px;white-space:pre-wrap}',
    /* lista: caixa de marcar à esquerda, texto na largura toda, ações embaixo */
    '#pa-agenda .ag-entry{grid-template-columns:28px minmax(0,1fr);gap:2px 8px;padding:10px 2px;border-bottom:1px solid var(--ln)}',
    '#pa-agenda .ag-eact{grid-column:2;justify-content:flex-end}#pa-agenda .ag-eact button{min-width:36px;min-height:32px}',
    '#pa-agenda .ag-etext{font-size:15px;line-height:1.45}#pa-agenda .ag-etext>.ag-txt{display:block;margin-top:3px;font-size:15px;font-weight:450;color:var(--t);white-space:pre-wrap;overflow-wrap:anywhere}',
    '#pa-agenda .ag-etext .ag-et{font-size:14px;font-weight:700}#pa-agenda .ag-etext .ag-cat{font-size:11px}',
    '#pa-agenda .ag-small,#pa-agenda .ag-hint,#pa-agenda .ag-foot{font-size:12px}',
    '#pa-agenda .ag-sbar[hidden]{display:none}',
    '#pa-agenda .ag-tabs button{min-width:0;padding:8px 2px;letter-spacing:0;text-transform:none;font-size:12px}',
    '@media(min-width:861px){#pa-agenda>.ag-body{grid-template-columns:minmax(0,1fr) clamp(330px,26vw,430px)}#pa-agenda.noside>.ag-body{grid-template-columns:minmax(0,1fr)}}',
    /* janela do dia */
    '#pa-agenda>.ag-note-modal{z-index:8}#pa-agenda .ag-nbox{width:min(620px,100%)}',
    '.ag-nhead{display:flex;align-items:center;gap:8px;margin-bottom:8px}.ag-ndate{flex:1;min-width:0}#pa-agenda .ag-nbox h3{margin:0;font-size:19px;text-transform:none;letter-spacing:0}#pa-agenda .ag-ndate p{margin:2px 0 0;font-size:13px}.ag-ndate .ag-tag{display:inline-block;margin-left:6px}',
    '#pa-agenda [data-nlist] .ag-list{max-height:40vh;overflow:auto}',
    /* na janela larga, as ações ficam ao lado do texto para caber mais anotações */
    '@media(min-width:701px){#pa-agenda [data-nlist] .ag-entry{grid-template-columns:28px minmax(0,1fr) auto}#pa-agenda [data-nlist] .ag-eact{grid-column:3}}',
    '.ag-nform{margin-top:10px}.ag-nbanner{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;color:var(--fac);font-size:13px}.ag-nbanner[hidden]{display:none}',
    '#pa-agenda .ag-nform textarea{display:block;width:100%;min-height:104px;resize:vertical;padding:11px 12px;border:1px solid var(--ln2);border-radius:6px;background:#03111a;color:var(--t);font-size:16px;line-height:1.5}',
    '#pa-agenda .ag-nform textarea:focus{outline:2px solid var(--c);outline-offset:0}',
    '.ag-nrow{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;margin-top:8px}#pa-agenda .ag-nrow label{display:flex;align-items:center;gap:6px;margin:0;font:600 13px var(--read);letter-spacing:0;text-transform:none;color:var(--mut)}#pa-agenda .ag-nrow label[hidden]{display:none}',
    '#pa-agenda .ag-nrow input,#pa-agenda .ag-nrow select{min-height:38px;padding:6px 9px;border:1px solid var(--ln2);border-radius:6px;background:#03111a;color:var(--t);font-size:15px;color-scheme:dark}',
    '.ag-ncats{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}#pa-agenda .ag-ncats button{min-height:36px;padding:6px 13px;border:1px solid var(--cat);border-radius:999px;background:transparent;color:var(--cat);font:600 13px var(--read)}#pa-agenda .ag-ncats button[aria-pressed=true]{background:var(--cat);color:#021b24}',
    '.ag-nfoot{display:flex;align-items:center;gap:10px;margin-top:12px}.ag-nmsg{flex:1;font-size:13px;color:var(--c2)}.ag-ncount{font:12px var(--mono);color:var(--mut)}#pa-agenda .ag-nfoot .primary{min-height:42px;padding:8px 22px;font-size:15px}',
    '@media(max-width:700px){#pa-agenda .ag-nbox{width:100%}#pa-agenda [data-nlist] .ag-list{max-height:30vh}#pa-agenda .ag-note{font-size:11px}#pa-agenda .ag-etext>.ag-txt{font-size:16px}#pa-agenda .ag-eact button{min-width:44px;min-height:40px}}',
    'body.claro #pa-agenda .ag-nform textarea,body.claro #pa-agenda .ag-nrow input,body.claro #pa-agenda .ag-nrow select{background:#fff;color-scheme:light}body.claro #pa-agenda .ag-ncats button{color:var(--t)}body.claro #pa-agenda .ag-ncats button[aria-pressed=true]{background:color-mix(in srgb,var(--cat) 45%,#fff)}'
  ].join('\n');


  var HTML = '\
<div class="ag-binding" aria-hidden="true"></div><header class="ag-top"><strong class="ag-title"><i class="ag-led" data-led></i><span>Agenda <small>Paulus, sincronizada com o Argo</small></span></strong>\
<button type="button" class="ag-btn" data-prev aria-label="Mês anterior">‹</button><select data-select aria-label="Mês"></select><button type="button" class="ag-btn" data-next aria-label="Próximo mês">›</button>\
<button type="button" class="ag-btn" data-today>Hoje</button>\
<span class="ag-seg" role="group" aria-label="Visão"><button type="button" class="ag-btn" data-view-month aria-pressed="true">Mês</button><button type="button" class="ag-btn" data-view-week aria-pressed="false">Semana</button></span>\
<button type="button" class="ag-btn" data-done-btn aria-pressed="true" title="Mostrar ou ocultar concluídas no calendário">Concluídas</button><button type="button" class="ag-btn" data-dots-btn aria-pressed="false" title="Calendário só com pontos coloridos por tipo (V)">Pontos</button><button type="button" class="ag-btn" data-full-btn aria-pressed="false" title="Mostrar o texto inteiro de cada anotação dentro do dia, com quebra de linha (E)">Textos</button>\
<span class="ag-spacer"></span>\
<button type="button" class="ag-btn" data-side-btn aria-pressed="true" title="Mostrar ou esconder o painel de anotações — esconda para o calendário ocupar a tela toda (B)">Painel</button><button type="button" class="ag-btn" data-fs-btn aria-pressed="false" title="Tela cheia do navegador (F11)">⛶ Tela cheia</button>\
<div class="ag-menu" data-more><button type="button" class="ag-btn ag-menu-btn" data-more-btn aria-expanded="false" aria-haspopup="true">⋯ Mais</button><div class="ag-menu-list" data-more-list>\
<button type="button" class="ag-btn" data-stats>Estatísticas</button><button type="button" class="ag-btn" data-print title="Imprimir o mês (ou salvar em PDF)">Imprimir</button><button type="button" class="ag-btn" data-pdf-mes title="Baixar em PDF as anotações do mês (com aviso de LGPD)">PDF do mês</button><button type="button" class="ag-btn" data-pdf-tudo title="Baixar em PDF todas as anotações guardadas">PDF de tudo</button><button type="button" class="ag-btn" data-keys title="Atalhos do teclado" aria-label="Atalhos do teclado">⌨ Atalhos</button><button type="button" class="ag-btn" data-ics title="Baixar feriados, pagamentos e datas do MDS">.ics</button>\
<button type="button" class="ag-btn" data-notify>Avisos</button><button type="button" class="ag-btn" data-connect>⟳ Sincronizar</button><button type="button" class="ag-btn" data-lock>Trancar</button><span class="ag-zoom" role="group" aria-label="Tamanho"><button type="button" class="ag-btn" data-zoom-out aria-label="Diminuir o tamanho" title="Diminuir">A−</button><button type="button" class="ag-btn" data-zoom-val aria-label="Tamanho atual (clique para seguir o aplicativo)">100%</button><button type="button" class="ag-btn" data-zoom-in aria-label="Aumentar o tamanho" title="Aumentar">A+</button></span></div></div>\
<button type="button" class="ag-btn" data-close>✕ Fechar</button></header>\
<div class="ag-strip"><span class="ag-chip" data-date-head></span><span class="ag-chip" data-date-kind></span><span class="ag-chip" data-date-notes></span><button type="button" class="ag-chip late" data-late hidden></button><span class="ag-chip mds" data-mds-next hidden></span><span class="ag-chip" data-sync-chip></span><span class="ag-chip ag-status" data-status role="status" aria-live="polite"></span></div>\
<div class="ag-months" data-months></div>\
<div class="ag-body"><section class="ag-cal" aria-label="Calendário"><div class="ag-mlabel"><span data-label></span><span data-year></span></div><div class="ag-week" aria-hidden="true">' + WEEK.map(function (x) { return '<div>' + x + '</div>'; }).join('') + '</div><div class="ag-grid" data-grid role="grid" aria-label="Dias do mês"></div><div class="ag-legend" data-legend></div><div class="ag-filter" data-filter role="group" aria-label="Filtrar por tipo"></div></section>\
<aside class="ag-side" aria-label="Anotações">\
<div class="ag-sheethead" data-sheethead><button type="button" class="ag-grab" data-sheet-tall aria-label="Ampliar ou reduzir"><i></i></button><span data-sheet-title></span><button type="button" class="ag-sheetx" data-sheet-x aria-label="Fechar">✕</button></div>\
<div><div class="ag-add"><input data-entry placeholder="Anotar… ex.: amanhã 14h #visita Silva" aria-label="Nova anotação" maxlength="2060" autocomplete="off" enterkeyhint="done" autocapitalize="sentences"><button type="button" data-add aria-label="Salvar anotação">＋</button></div><div class="ag-hint" data-hint></div><div class="ag-quick" data-quick aria-label="Atalhos de data e hora"></div><div class="ag-catbar" data-catbar></div></div>\
<div class="ag-card" data-day-card></div>\
<div><input class="ag-search" data-search placeholder="Buscar anotações, datas, tipos…" aria-label="Buscar" type="search" autocomplete="off" spellcheck="false"><div class="ag-sbar" data-sbar hidden><span class="ag-small" data-sinfo></span><div class="ag-sbtns"><button type="button" data-sst="" aria-pressed="true">Todas</button><button type="button" data-sst="pendente" aria-pressed="false">Pendentes</button><button type="button" data-sst="feita" aria-pressed="false">Concluídas</button><button type="button" data-sord title="Mudar a ordem dos resultados">Relevância</button><button type="button" data-sclear>Limpar</button></div></div><details class="ag-shelp"><summary>Como buscar</summary><p>Todas as palavras precisam aparecer (sem acento; erro pequeno de digitação é aceito). <b>"frase exata"</b> · <b>-palavra</b> exclui · <b>#visita</b> tipo · <b>status:pendente</b> ou <b>status:feita</b> · <b>de:01/11 ate:30/11</b> período · <b>mes:novembro</b> · <b>hora:14</b> ou <b>hora:sem</b>. Também acha por data (14/11), dia da semana e mês. Atalhos: <b>/</b> abre a busca, <b>Esc</b> limpa.</p></details><div class="ag-tabs" data-tabs role="tablist"><button type="button" role="tab" data-tab="month">Neste mês</button><button type="button" role="tab" data-tab="pending">Pendências</button><button type="button" role="tab" data-tab="next">Próximos</button><button type="button" role="tab" data-tab="all">Todas</button></div><div class="ag-small" data-summary></div><div data-events></div></div>\
</aside></div>\
<footer class="ag-foot" data-footer></footer>\
<nav class="ag-dock" data-dock aria-label="Ações rápidas"><button type="button" data-dock-today><b>◉</b>Hoje</button><button type="button" data-dock-view><b>▦</b><span data-dock-view-t>Semana</span></button><button type="button" class="fab" data-dock-add aria-label="Nova anotação"><b>＋</b>Anotar</button><button type="button" data-dock-av><b>🔔</b>Avisos</button><button type="button" data-dock-list><b>☰</b>Lista</button></nav>\
<div class="ag-locked" data-locked hidden><b>AGENDA TRANCADA</b><span>As anotações ficam cifradas. Informe a senha da equipe para abrir.</span><button type="button" class="ag-btn primary" data-unlock-open>Desbloquear</button></div>\
<div class="ag-modal ag-note-modal" data-note hidden role="dialog" aria-modal="true" aria-labelledby="ag-ntitle"><div class="ag-box ag-nbox"><div class="ag-nhead"><button type="button" class="ag-btn" data-nprev aria-label="Dia anterior">‹</button><div class="ag-ndate"><h3 id="ag-ntitle" data-ntitle></h3><p data-nsub></p></div><button type="button" class="ag-btn" data-nnext aria-label="Próximo dia">›</button><button type="button" class="ag-btn" data-nclose aria-label="Fechar o dia">✕</button></div><div data-nmds></div><div data-nlist></div><div class="ag-nform"><div class="ag-nbanner" data-nbanner hidden><span>Editando uma anotação</span><button type="button" class="ag-btn" data-ncancel>Cancelar edição</button></div><textarea data-ntext rows="4" maxlength="2000" spellcheck="true" lang="pt-BR" autocapitalize="sentences" placeholder="Escrever nova anotação…" aria-label="Texto da anotação"></textarea><div class="ag-nrow"><label>Horário <input type="time" data-ntime></label><button type="button" class="ag-btn" data-ntime-clear hidden>Sem horário</button><label data-ndate-w hidden>Dia <input type="date" data-ndate></label><label data-nrep-w>Repetir <select data-nrep><option value="">Não repete</option><option value="7">Toda semana</option><option value="14">A cada 15 dias</option><option value="m">Todo mês</option></select></label></div><div class="ag-ncats" role="group" aria-label="Tipo (opcional)">' + Object.keys(CATS).map(function (c) { return '<button type="button" data-ncat="' + c + '" aria-pressed="false" style="--cat:' + CATS[c].color + '">' + CATS[c].label + '</button>'; }).join('') + '</div><div class="ag-nfoot"><span class="ag-nmsg" data-nmsg role="status" aria-live="polite"></span><span class="ag-ncount" data-ncount></span><button type="button" class="ag-btn primary" data-nsave>Adicionar</button></div></div></div></div>\
<div class="ag-modal" data-setup hidden role="dialog" aria-modal="true" aria-label="Sincronização da agenda"><div class="ag-box"><h3>Sincronizar com o Argo</h3><p>Usa o mesmo Firebase (<b>agenda-boa-vista</b>) e a mesma cifragem do Argo. Informe o <b>mesmo código</b> e a <b>mesma senha da equipe</b>: o que você anota aqui aparece no Argo e vice-versa. A senha não é salva em disco.</p>\
<label for="ag-code">Código de sincronização</label><input id="ag-code" type="text" data-code placeholder="agenda-xxxxxxxxxx (deixe vazio para só neste aparelho)" autocomplete="off" spellcheck="false">\
<div class="ag-row"><button type="button" class="ag-btn" data-gen>Gerar código novo</button><button type="button" class="ag-btn" data-copy hidden>Copiar código</button></div>\
<label for="ag-pass">Senha da equipe (a mesma do Argo)</label><input id="ag-pass" type="text" name="ag-chave" data-pass autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore data-form-type="other">\
<label class="ag-rem" style="display:flex;gap:9px;align-items:flex-start;margin:12px 0 0;font:12px/1.35 var(--hud);letter-spacing:0;text-transform:none;color:var(--t)"><input type="checkbox" data-remember style="flex:none;width:20px;height:20px;margin:1px 0 0"><span>Manter destrancada neste aparelho por 30 dias <small style="display:block;color:var(--mut)">Para os avisos funcionarem ao reabrir o app sem digitar a senha. Use só em aparelho seu, com bloqueio de tela.</small></span></label><div class="ag-st" data-setup-state></div><div class="ag-msg" data-setup-msg role="alert"></div>\
<div class="ag-row"><button type="button" class="ag-btn primary" data-unlock>Desbloquear e conectar</button><button type="button" class="ag-btn" data-disconnect>Desconectar da nuvem</button><button type="button" class="ag-btn" data-setup-close>Fechar</button></div></div></div>\
<div class="ag-modal" data-stats-modal hidden role="dialog" aria-modal="true" aria-label="Estatísticas da agenda"><div class="ag-box"><h3 data-stats-title>Estatísticas</h3><div class="ag-seg" data-scope><button type="button" class="ag-btn" data-s="year">Ano</button><button type="button" class="ag-btn" data-s="month">Mês</button></div><div data-stats-body></div><div class="ag-row"><button type="button" class="ag-btn" data-stats-close>Fechar</button></div></div></div>';


  /* ---------- tema claro (segue o aplicativo: body.claro) e tamanho (zoom) ---------- */
  var ZOOMS = [0.85, 1, 1.15, 1.3, 1.5, 1.75], ZKEY = 'paulus.agenda.zoom', TAM_Z = { p: 0.85, m: 1, g: 1.15, gg: 1.3 };
  var THEME_CSS = [
    ':root{--pa-z:1}',
    '@page{size:A4 landscape;margin:8mm}@media print{html,body{height:auto!important;overflow:visible!important;background:#fff!important}body>*:not(#pa-agenda){display:none!important}#pa-agenda{position:static!important;zoom:1!important;inset:auto!important;display:block!important;height:auto!important;clip-path:none!important;box-shadow:none!important;border:0!important;background:#fff!important;backdrop-filter:none!important}#pa-agenda::before{display:none!important}.ag-top,.ag-strip,.ag-months,.ag-side,.ag-locked,.ag-modal,.ag-hint{display:none!important}.ag-body{display:block!important;padding:0!important}.ag-grid{overflow:visible!important;grid-template-rows:repeat(6,minmax(70px,auto))!important}.ag-cell{break-inside:avoid;background:#fff!important}.ag-cell.sel{box-shadow:none!important;background:#fff!important}.ag-cell.today .ag-n{background:#075a6c!important;color:#fff!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}.ag-tag,.ag-note,.ag-lg{-webkit-print-color-adjust:exact;print-color-adjust:exact}.ag-ck{display:none!important}.ag-note.done{opacity:.7}.ag-cell.out{opacity:.4}}',
    '.ag-doneall{margin:4px 0 8px;padding:5px 10px;min-height:30px;font-size:11px}',
    '.ag-grid{grid-template-rows:repeat(6,minmax(min-content,1fr))}.ag-grid.wk{grid-template-rows:1fr}.ag-cell{overflow:visible}.ag-note{white-space:normal;overflow-wrap:anywhere}',
    '.ag-ck{display:inline-block;width:16px;height:16px;line-height:13px;padding:0;margin:0 4px 0 0;border:1px solid var(--c);border-radius:3px;background:transparent;color:transparent;font:700 11px var(--hud);vertical-align:-3px;cursor:pointer;text-decoration:none}#pa-agenda .ag-ck{color:transparent}.ag-ck:hover{background:#37e6ff33}#pa-agenda .ag-note.done .ag-ck{background:var(--pag);border-color:var(--pag);color:#fff}',
    '#pa-agenda{zoom:var(--pa-z);inset:calc(10px / var(--pa-z)) calc(14px / var(--pa-z)) calc(22px / var(--pa-z))}',
    '@media(max-width:700px){#pa-agenda{inset:calc(4px / var(--pa-z))}}@media(max-width:560px){#pa-agenda{inset:0}}',
    '.pa-ov .pa-box{zoom:var(--pa-z);max-height:calc((100dvh - 28px) / var(--pa-z))}',
    '.ag-zoom{display:inline-flex}.ag-zoom .ag-btn{min-width:34px}.ag-zoom .ag-btn:not(:first-child){border-left:0}.ag-zoom .ag-btn:first-child{border-radius:3px 0 0 3px}.ag-zoom .ag-btn:last-child{border-radius:0 3px 3px 0}.ag-zoom [data-zoom-val]{min-width:52px;font-family:var(--mono)}',
    'body.claro #pa-agenda,body.claro .pa-ov{--c:#0b7a91;--c2:#075a6c;--t:#0e2a33;--mut:#46646e;--bg:#eef5f8;--pn:#fff;--pn2:#e6f1f5;--ln:#0b7a9138;--ln2:#0b7a9180;--fer:#c0392b;--fac:#a85a00;--pag:#17794a;--ext:#1f5fa8;--mds:#6b3fc4}',
    'body.claro #pa-agenda{background:linear-gradient(180deg,#f9fcfd,#e8f1f4);box-shadow:0 0 0 1px #0b7a9155,0 18px 60px #0b2a3555;backdrop-filter:none}',
    'body.claro #pa-agenda::before{display:none}',
    'body.claro .ag-top{background:linear-gradient(90deg,#0b7a9114,transparent 60%)}',
    'body.claro .ag-title{text-shadow:none}',
    'body.claro .ag-led{background:#9bb0b8;box-shadow:0 0 0 2px #0002}body.claro .ag-led-ok{background:#17794a;box-shadow:0 0 8px #17794a88,0 0 0 2px #0002}body.claro .ag-led-connecting{background:var(--fac);box-shadow:0 0 8px var(--fac)}body.claro .ag-led-error{background:var(--fer);box-shadow:0 0 8px var(--fer)}',
    'body.claro .ag-btn,body.claro .ag-top select{background:#fff}body.claro .ag-btn:hover{background:#dff0f5;box-shadow:0 0 0 2px #0b7a9133}body.claro .ag-btn[aria-pressed="true"],body.claro .ag-btn.on,body.claro .ag-btn.primary{background:#0b7a9122;color:var(--c2)}body.claro .ag-top select option{background:#fff;color:#0e2a33}',
    'body.claro .ag-chip{background:#ffffffd0}body.claro .ag-chip.late{color:#a32d20}body.claro .ag-chip.mds{color:#5a2fb0}body.claro .ag-status{background:none}body.claro .ag-status.ag-bad{color:#b3261e}',
    'body.claro .ag-months button{background:#ffffffa8}body.claro .ag-months .on{background:#0b7a9124;box-shadow:none}',
    'body.claro .ag-cell{background:#ffffffb8}body.claro .ag-cell:hover{background:#dff0f5}body.claro .ag-cell.weekend{background:#e4eef2}body.claro .ag-cell.sel{background:#0b7a9126;box-shadow:inset 0 0 0 2px var(--c)}body.claro .ag-cell.today .ag-n{color:#fff;box-shadow:none}body.claro .ag-cell.late::after{box-shadow:none}',
    'body.claro .ag-feriado{background:#c0392b22;color:#8a241a}body.claro .ag-facultativo{background:#a85a0022;color:#7a4200}body.claro .ag-pagamento{background:#17794a22;color:#0f5c37}body.claro .ag-extra{background:#1f5fa822;color:#174a85}body.claro .ag-mds{background:#6b3fc422;color:#4f2c99}body.claro .ag-conta{background:#a8780022;color:#6b4c00}body.claro .ag-conta.apto{background:#0b7a9122;color:#075a6b}body.claro .ag-conta.atrasada{background:#c0392b22;color:#8a241a}body.claro .ag-conta.paga{background:#17794a1f;color:#0f5c37}body.claro .ag-conta-l.atrasada{color:#8a241a}',
    'body.claro .ag-note{background:#e1eff3}body.claro .ag-card{background:#fff}body.claro .ag-mdsbox{background:#6b3fc414}body.claro .ag-mdsbox a{color:#4f2c99}body.claro .ag-tabs button.on{background:#0b7a9114}',
    'body.claro .ag-add input,body.claro .ag-search{background:#fff}body.claro .ag-add input::placeholder,body.claro .ag-search::placeholder{color:#7a98a2}body.claro .ag-add input:focus,body.claro .ag-search:focus,body.claro .ag-box input:focus{box-shadow:0 0 0 2px #0b7a9133}',
    'body.claro .ag-add button{background:#0b7a9120}body.claro .ag-add button:hover{background:#0b7a9140}',
    'body.claro .ag-chk span{background:#fff}body.claro .ag-chk input:checked+span{box-shadow:none}body.claro .ag-chk input:checked+span::after{border-color:#fff}body.claro .ag-cat{color:#fff}body.claro .ag-eact .ag-danger{color:#a32d20}',
    'body.claro .ag-locked,body.claro .ag-modal{background:#eef5f8e8}body.claro .ag-box{background:#fff;box-shadow:0 10px 40px #0b2a3533,0 0 0 1px #0b7a9155}body.claro .ag-box input[type=text],body.claro .ag-box input[type=password]{background:#fff}',
    'body.claro .ag-prog{background:#e3eef2}body.claro .ag-dots i{box-shadow:none}body.claro .ag-cell.drop{background:#0b7a9133}body.claro .ag-rel{background:#0b7a9120}body.claro .ag-entry.next{background:linear-gradient(90deg,#0b7a911f,transparent)}',
    'body.claro .ag-st-error,body.claro .ag-msg{color:#b3261e}body.claro .ag-kpis div{background:#ffffffb8}body.claro .ag-hb-t{background:#e3eef2}',
    'body.claro .pa-ov{background:#0e2a3366}body.claro .pa-box{background:#fff;box-shadow:0 18px 60px #0b2a3555,0 0 0 1px #0b7a9155}body.claro .pa-pill{background:#0b7a9114}body.claro .pa-x,body.claro .pa-day,body.claro .pa-today,body.claro .pa-sync,body.claro .pa-btn,body.claro .pa-box select,body.claro .pa-box input[type=time]{background:#fff}',
    'body.claro .pa-day.is-today{background:#e0f0f5;box-shadow:none}body.claro .pa-n,body.claro .pa-tag{color:#fff}body.claro .pa-n.ok{color:var(--pag)}body.claro .pa-late{color:#a32d20;background:#c0392b14;border-color:#c0392b88}',
    'body.claro .pa-btn.primary{background:#0b7a91;color:#fff;border-color:#0b7a91}body.claro .pa-prog span{background:#0b7a9122}body.claro .pa-box h3,body.claro .pa-title{color:var(--c2)}',
    'body.claro .pa-clock circle:first-of-type{fill:#fff;stroke:#0b7a91}body.claro .pa-clock line:not([data-h]):not([data-m]):not([data-s]){stroke:#0b7a91}body.claro .pa-clock text{fill:#46646e}body.claro .pa-clock [data-h]{stroke:#0e2a33}body.claro .pa-clock [data-m]{stroke:#075a6c}body.claro .pa-clock circle:last-of-type{fill:#0b7a91}',
    'body.claro #pa-toast{background:#fffffff5;color:#0e2a33;border-color:#0b7a91;box-shadow:0 6px 24px #0b2a3544}body.claro #pa-toast b{color:#075a6c}body.claro #pa-toast span{color:#46646e}'
  ].join('\n');
  function injectTheme() {
    if (document.getElementById('pa-theme-css')) return;
    var st = document.createElement('style'); st.id = 'pa-theme-css'; st.textContent = THEME_CSS; document.head.appendChild(st);
  }
  // Tamanho: se a pessoa escolheu A−/A+, vale a escolha; senão acompanha o "tamanho do texto" do aplicativo (html[data-tam]).
  function zoomSaved() { var v = parseFloat(lsGet(ZKEY)); return ZOOMS.indexOf(v) >= 0 ? v : null; }
  function zoomNow() { var s = zoomSaved(); return s != null ? s : (TAM_Z[document.documentElement.getAttribute('data-tam')] || 1); }
  function applyZoom() {
    var z = zoomNow();
    document.documentElement.style.setProperty('--pa-z', String(z));
    if (ui) { var b = q('[data-zoom-val]'); if (b) { b.textContent = Math.round(z * 100) + '%'; b.title = zoomSaved() != null ? 'Voltar ao tamanho do aplicativo' : 'Acompanhando o tamanho do aplicativo'; } }
  }
  function stepZoom(dir) {
    var z = zoomNow(), i = 0, best = 1e9;
    ZOOMS.forEach(function (v, k) { if (Math.abs(v - z) < best) { best = Math.abs(v - z); i = k; } });
    i = Math.max(0, Math.min(ZOOMS.length - 1, i + dir));
    lsSet(ZKEY, String(ZOOMS[i])); applyZoom();
  }


  /* ---------- celular: atalhos de data/hora, folha do dia, deslizar anotação ---------- */
  var QDAYS = [['hoje', 'Hoje'], ['amanhã', 'Amanhã'], ['seg', 'Seg'], ['ter', 'Ter'], ['qua', 'Qua'], ['qui', 'Qui'], ['sex', 'Sex']];
  var QTIMES = ['08:00', '09:00', '10:00', '14:00', '15:00', '16:00'];
  var RE_QDAY = /^(?:depois de amanh[ãa]|amanh[ãa]|hoje|segunda|seg|ter[çc]a|ter|quarta|qua|quinta|qui|sexta|sex|s[áa]bado|s[áa]b|domingo|dom)(?:-feira)?(?=\s|$)\s*|^\d{1,2}\/\d{1,2}(?:\/\d{4})?(?=\s|$)\s*/i;
  var RE_QTIME = /^(?:[01]?\d|2[0-3])(?::[0-5]\d|h(?:[0-5]\d)?)(?=\s|$)\s*/i;
  // Troca (ou põe) a data ou a hora no começo do texto digitado, sem mexer no resto. kind: 'day' | 'time'.
  function quickSet(text, kind, val) {
    var rest = String(text || '').replace(/\s+/g, ' ').trim(), day0 = '', time0 = '', m, g = 0;
    while (g++ < 3) {
      if (!day0 && (m = RE_QDAY.exec(rest))) { day0 = m[0].trim(); rest = rest.slice(m[0].length); continue; }
      if (!time0 && (m = RE_QTIME.exec(rest))) { time0 = m[0].trim(); rest = rest.slice(m[0].length); continue; }
      break;
    }
    if (kind === 'day') day0 = val; else time0 = val;
    return [day0, time0, rest].filter(Boolean).join(' ') + ' ';
  }
  function setupMobile() {
    var quick = q('[data-quick]');
    quick.innerHTML = QDAYS.map(function (d) { return '<button type="button" data-q-day="' + d[0] + '">' + d[1] + '</button>'; }).join('') + '<span class="sep"></span>' + QTIMES.map(function (t) { return '<button type="button" data-q-time="' + t + '">' + t.replace(':00', 'h') + '</button>'; }).join('');
    quick.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return; var inp = q('[data-entry]');
      inp.value = quickSet(inp.value, b.dataset.qDay ? 'day' : 'time', b.dataset.qDay || b.dataset.qTime); hint(); buzz(8);
      try { inp.focus({ preventScroll: true }); } catch (_) { inp.focus(); }
    };
    q('[data-dock-today]').onclick = function () { today(); buzz(8); if (sheetOpen) openSheet(false); };
    q('[data-dock-view]').onclick = function () { view.week = !view.week; saveView(); render(); };
    q('[data-dock-add]').onclick = function () { if (sheetOpen) closeSheet(); openNote(key(chosen)); };
    q('[data-dock-av]').onclick = openAvisos;
    q('[data-dock-list]').onclick = function () { if (!state.key) { showSetup(); return; } openSheet(false); ui.classList.add('tall'); };
    q('[data-sheet-x]').onclick = closeSheet;
    q('[data-sheet-tall]').onclick = function () { ui.classList.toggle('tall'); };
    // Arrastar a alça para baixo fecha a folha.
    var head = q('[data-sheethead]'), side = q('.ag-side'), y0 = null, dy = 0;
    head.addEventListener('touchstart', function (e) { y0 = e.touches[0].clientY; dy = 0; ui.classList.add('sheet-drag'); }, { passive: true });
    head.addEventListener('touchmove', function (e) { if (y0 == null) return; dy = e.touches[0].clientY - y0; side.style.transform = 'translateY(' + Math.max(-40, dy) + 'px)'; }, { passive: true });
    head.addEventListener('touchend', function () {
      if (y0 == null) return; var d = dy; y0 = null; ui.classList.remove('sheet-drag'); side.style.transform = '';
      if (d > 90) closeSheet(); else if (d < -60) ui.classList.add('tall');
    });
    // Deslizar uma anotação: → conclui, ← adia (um dia, ou para hoje se estiver atrasada).
    [q('[data-day-card]'), q('[data-events]')].forEach(function (el) {
      var x0 = 0, y1 = 0, li = null, dx = 0, lock = false;
      el.addEventListener('touchstart', function (e) { var t = e.target.closest && e.target.closest('.ag-entry'); if (!t || e.target.closest('button,input,a,label')) { li = null; return; } li = t; x0 = e.touches[0].clientX; y1 = e.touches[0].clientY; dx = 0; lock = false; }, { passive: true });
      el.addEventListener('touchmove', function (e) {
        if (!li) return; var ax = e.touches[0].clientX - x0, ay = e.touches[0].clientY - y1;
        if (!lock) { if (Math.abs(ay) > 12 && Math.abs(ay) > Math.abs(ax)) { li = null; return; } if (Math.abs(ax) > 14) lock = true; else return; }
        dx = Math.max(-120, Math.min(120, ax)); li.style.transform = 'translateX(' + dx + 'px)'; li.classList.toggle('sw-ok', dx > 70); li.classList.toggle('sw-mv', dx < -70);
      }, { passive: true });
      el.addEventListener('touchend', function () {
        if (!li) return; var n = li, d = dx; li = null; n.style.transform = ''; n.classList.remove('sw-ok', 'sw-mv'); if (!lock) return;
        var chk = n.querySelector('[data-done]'); if (!chk) return;
        if (d > 70) toggleDone(chk.dataset.day, +chk.dataset.done, !chk.checked);
        else if (d < -70) { var mv = n.querySelector('[data-move]'); if (mv) mv.click(); }
      });
    });
  }

  /* ---------- montagem e eventos ---------- */
  function create() {
    if (ui) return;
    var css = document.createElement('style'); css.textContent = CSS + '\n' + MOBILE_CSS + '\n' + DESK_CSS; document.head.appendChild(css); injectTheme();
    ui = document.createElement('section'); ui.id = 'pa-agenda'; ui.hidden = true; ui.setAttribute('aria-label', 'Agenda Paulus'); ui.innerHTML = HTML;
    document.body.appendChild(ui);
    var sel = q('[data-select]'); MONTHS.forEach(function (n, i) { var o = document.createElement('option'); o.value = i; o.textContent = n; sel.appendChild(o); });
    q('[data-catbar]').innerHTML = Object.keys(CATS).map(function (c) { return '<button type="button" data-cat="' + c + '" style="--cat:' + CATS[c].color + '">#' + CATS[c].label + '</button>'; }).join('');
    q('[data-prev]').onclick = function () { moveMonth(-1); }; q('[data-next]').onclick = function () { moveMonth(1); }; q('[data-today]').onclick = today;
    sel.onchange = function () { month = new Date(month.getFullYear(), +this.value, 1, 12); chosen = new Date(month.getFullYear(), month.getMonth(), Math.min(chosen.getDate(), new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()), 12); render(); };
    q('[data-months]').onclick = function (e) { var b = e.target.closest('[data-m]'); if (b) { month = new Date(month.getFullYear(), +b.dataset.m, 1, 12); chosen = new Date(month.getFullYear(), month.getMonth(), 1, 12); render(); } };
    q('[data-view-month]').onclick = function () { view.week = false; saveView(); render(); }; q('[data-view-week]').onclick = function () { view.week = true; saveView(); render(); };
    q('[data-done-btn]').onclick = function () { view.hideDone = !view.hideDone; saveView(); render(); };
    q('[data-dots-btn]').onclick = function () { view.dots = !view.dots; if (view.dots) view.full = false; saveView(); render(); };
    q('[data-full-btn]').onclick = function () { view.full = !(view.full && !view.dots); if (view.full) view.dots = false; saveView(); render(); };
    q('[data-filter]').onclick = function (e) { var b = e.target.closest('[data-f]'); if (!b) return; view.cat = cleanCat(b.dataset.f); saveView(); render(); };
    var grid = q('[data-grid]');
    // Arrastar uma anotação para outro dia (computador).
    function soltar() { grid.querySelectorAll('.drop').forEach(function (n) { n.classList.remove('drop'); }); }
    grid.addEventListener('dragstart', function (e) { var n = e.target.closest && e.target.closest('[data-dragday]'); if (!n || !e.dataTransfer) return; e.dataTransfer.setData('text/plain', n.dataset.dragday + '|' + n.dataset.dragi); e.dataTransfer.effectAllowed = 'move'; });
    grid.addEventListener('dragover', function (e) { var c = e.target.closest('.ag-cell'); if (!c) return; e.preventDefault(); if (!c.classList.contains('drop')) { soltar(); c.classList.add('drop'); } });
    grid.addEventListener('dragend', soltar);
    grid.addEventListener('drop', function (e) {
      var c = e.target.closest('.ag-cell'); if (!c) return; e.preventDefault(); soltar();
      var p = String(e.dataTransfer.getData('text/plain') || '').split('|');
      if (p.length === 2 && /^\d{4}-\d\d-\d\d$/.test(p[0])) moveEntry(p[0], +p[1], c.dataset.day);
    });
    grid.onclick = function (e) { var cd = e.target.closest('[data-cdone]'); if (cd) { e.stopPropagation(); var ck = cd.dataset.day, ci = +cd.dataset.cdone; if (rows(ck)[ci]) toggleDone(ck, ci, !rows(ck)[ci].done); return; } var c = e.target.closest('[data-day]'); if (!c) return; chosen = day(c.dataset.day); render(); buzz(8); if (state.key) openNote(c.dataset.day); };
    grid.onkeydown = function (e) {
      if (e.target.closest('[data-cdone]')) return;
      var c = e.target.closest('[data-day]'); if (!c) return;
      var step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
      if (step) { e.preventDefault(); var d = day(c.dataset.day); d.setDate(d.getDate() + step); goto(d); var n = q('[data-day="' + key(d) + '"]'); if (n) n.focus(); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openNote(c.dataset.day); }
    };
    q('[data-close]').onclick = function () { open(false); };
    q('[data-side-btn]').onclick = function () { view.side = !view.side; saveView(); render(); };
    q('[data-fs-btn]').onclick = function () { if (fsActive()) { view.fs = false; fsExit(); } else { view.fs = true; fsEnter(); } saveView(); };
    document.addEventListener('fullscreenchange', function () { if (!fsActive()) fsOwn = false; if (ui) q('[data-fs-btn]').setAttribute('aria-pressed', fsActive()); });
    document.addEventListener('webkitfullscreenchange', function () { if (!fsActive()) fsOwn = false; if (ui) q('[data-fs-btn]').setAttribute('aria-pressed', fsActive()); });
    var more = q('[data-more]'), moreBtn = q('[data-more-btn]');
    function moreSet(on) { more.classList.toggle('open', on); moreBtn.setAttribute('aria-expanded', on); }
    moreBtn.onclick = function (e) { e.stopPropagation(); moreSet(!more.classList.contains('open')); };
    q('[data-more-list]').addEventListener('click', function (e) { if (e.target.closest('button')) setTimeout(function () { moreSet(false); }, 0); });
    document.addEventListener('click', function (e) { if (more.classList.contains('open') && !more.contains(e.target)) moreSet(false); });
    setupMobile();
    q('[data-zoom-out]').onclick = function () { stepZoom(-1); }; q('[data-zoom-in]').onclick = function () { stepZoom(1); };
    q('[data-zoom-val]').onclick = function () { lsSet(ZKEY, null); applyZoom(); };
    applyZoom();
    q('[data-connect]').onclick = showSetup; q('[data-unlock-open]').onclick = showSetup; q('[data-lock]').onclick = lock;
    q('[data-ics]').onclick = exportIcs;
    q('[data-print]').onclick = function () { window.print(); };
    q('[data-pdf-mes]').onclick = function () { exportNotesPdf(true); }; q('[data-pdf-tudo]').onclick = function () { exportNotesPdf(false); };
    q('[data-keys]').onclick = function () { status('Atalhos: T hoje · N anotar · / buscar · [ ] mês anterior/próximo · W mês/semana · D ocultar concluídas · V pontos · F filtrar por tipo · + − tamanho · P imprimir · setas movem o dia · arraste uma anotação para outro dia', false); };
    q('[data-day-card]').addEventListener('click', function (e) {
      if (e.target.closest('[data-abrir-despesas]')) { open(false); window.PaulusDespesas.abrir(true); return; }
      if (!e.target.closest('[data-done-all]')) return;
      var k = key(chosen), l = rows(k).map(function (x) { return Object.assign({}, x, { done: true }); });
      if (l.length) commit([{ k: k, entries: l }], 'Todas as anotações do dia concluídas.');
    });
    // Arrastar para o lado no calendário (celular): muda o mês, ou a semana na visão Semana.
    (function () {
      var g = q('[data-grid]'), x0 = null, y0 = null;
      g.addEventListener('touchstart', function (e) { var t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; }, { passive: true });
      g.addEventListener('touchend', function (e) {
        if (x0 == null) return; var t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
        if (Math.abs(dx) < 70 || Math.abs(dy) > 45) return;
        var n = dx < 0 ? 1 : -1;
        if (view.week) { var d = new Date(chosen); d.setDate(d.getDate() + 7 * n); goto(d); } else moveMonth(n);
      }, { passive: true });
    })();
    // Imprimir sempre em tema claro (economiza tinta) e restaura depois.
    var hadClaro = false;
    window.addEventListener('beforeprint', function () { hadClaro = document.body.classList.contains('claro'); document.body.classList.add('claro'); });
    window.addEventListener('afterprint', function () { if (!hadClaro) document.body.classList.remove('claro'); });
    q('[data-notify]').onclick = openAvisos;
    q('[data-late]').onclick = function () { tab = 'pending'; q('[data-search]').value = ''; render(); if (window.confirm('Mover as atrasadas para hoje? (Cancelar só mostra a lista)')) rescheduleLate(); };
    q('[data-add]').onclick = addEntry;
    var inp = q('[data-entry]'); inp.oninput = hint; inp.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); addEntry(); } };
    q('[data-catbar]').onclick = function (e) { var b = e.target.closest('[data-cat]'); if (!b) return; var v = inp.value.replace(/(^|\s)#\p{L}+(?=\s|$)/gu, '$1').trim(); inp.value = (v ? v + ' ' : '') + '#' + b.dataset.cat + ' '; inp.focus(); hint(); };
    q('[data-search]').oninput = renderList;
    q('[data-search]').onkeydown = function (e) { if (e.key === 'Escape' && this.value) { e.stopPropagation(); this.value = ''; renderList(); } };
    q('[data-sbar]').onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-sst')) bs.estado = b.dataset.sst;
      else if (b.hasAttribute('data-sord')) bs.ordem = { relevancia: 'data', data: 'recentes', recentes: 'relevancia' }[bs.ordem] || 'relevancia';
      else if (b.hasAttribute('data-sclear')) { var si = q('[data-search]'); si.value = ''; si.focus(); }
      renderList();
    };
    q('[data-tabs]').onclick = function (e) { var b = e.target.closest('[data-tab]'); if (b) { tab = b.dataset.tab; q('[data-search]').value = ''; renderList(); } };
    function listClick(e) {
      var t;
      if ((t = e.target.closest('[data-arm]'))) { armed = { k: t.dataset.day, i: +t.dataset.arm }; clearTimeout(armTimer); armTimer = setTimeout(function () { armed = null; render(); }, 5000); render(); return; }
      if ((t = e.target.closest('[data-move]'))) { var mk0 = t.dataset.day, mv = t.dataset.move; moveEntry(mk0, +t.dataset.i, mv === 'today' ? key(new Date()) : addDays(mk0, +mv)); return; }
      if ((t = e.target.closest('[data-del]'))) { clearTimeout(armTimer); removeEntry(t.dataset.day, +t.dataset.del, t.dataset.scope); return; }
      if ((t = e.target.closest('[data-edit]'))) { startEdit(t.dataset.day, +t.dataset.edit); return; }
      if ((t = e.target.closest('[data-jump]'))) { if (this === q('[data-nlist]')) return; goto(day(t.dataset.jump)); }
    }
    function listChange(e) { var t = e.target.closest('[data-done]'); if (t) toggleDone(t.dataset.day, +t.dataset.done, t.checked); }
    [q('[data-day-card]'), q('[data-events]'), q('[data-nlist]')].forEach(function (el) { el.addEventListener('click', listClick); el.addEventListener('change', listChange); });
    q('[data-nprev]').onclick = function () { noteStep(-1); }; q('[data-nnext]').onclick = function () { noteStep(1); };
    q('[data-nclose]').onclick = function () { closeNote(); }; q('[data-nsave]').onclick = saveNote;
    q('[data-ncancel]').onclick = function () { noteFill(null); q('[data-ntext]').focus(); };
    q('[data-ntime-clear]').onclick = function () { q('[data-ntime]').value = ''; noteCount(); };
    q('[data-ntext]').oninput = q('[data-ntime]').oninput = function () { note.discard = false; noteMsg(''); noteCount(); };
    q('.ag-ncats').onclick = function (e) { var b = e.target.closest('[data-ncat]'); if (b) { noteCat(note.cat === b.dataset.ncat ? '' : b.dataset.ncat); note.discard = false; } };
    q('[data-note]').onkeydown = function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveNote(); } };
    // Tocar fora só fecha se não houver nada escrito.
    q('[data-note]').onclick = function (e) { if (e.target === this && !noteDirty()) closeNote(); };
    q('[data-unlock]').onclick = unlock; q('[data-setup-close]').onclick = hideSetup; q('[data-disconnect]').onclick = disconnect;
    q('[data-gen]').onclick = function () { q('[data-code]').value = genCode(); paintSetup(); q('[data-pass]').focus(); };
    q('[data-code]').oninput = paintSetup;
    q('[data-copy]').onclick = function () { var v = q('[data-code]').value.trim(); (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(function () { setupMsg('Código copiado.'); }, function () { q('[data-code]').select(); setupMsg('Selecionei o código: copie manualmente.'); }); };
    q('[data-pass]').onkeydown = q('[data-code]').onkeydown = function (e) { if (e.key === 'Enter') unlock(); };
    q('[data-stats]').onclick = function () { q('[data-stats-modal]').hidden = false; renderStats(); q('[data-stats-close]').focus(); };
    q('[data-stats-close]').onclick = function () { q('[data-stats-modal]').hidden = true; };
    q('[data-scope]').onclick = function (e) { var b = e.target.closest('[data-s]'); if (b) { statScope = b.dataset.s; renderStats(); } };
    document.addEventListener('keydown', function (e) {
      if (!ui || ui.hidden || e.ctrlKey || e.metaKey || e.altKey || e.key === 'Escape') return;
      var tg = e.target, tag = tg && tg.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (tg && tg.isContentEditable)) return;
      if (noteOpen() || !q('[data-setup]').hidden || !q('[data-stats-modal]').hidden || !state.key) return;
      var kk = e.key.toLowerCase(), done = true;
      if (kk === 't') today();
      else if (kk === 'n') { openNote(key(chosen)); }
      else if (kk === '/') { q('[data-search]').focus(); }
      else if (kk === '[') moveMonth(-1);
      else if (kk === ']') moveMonth(1);
      else if (kk === 'w') { view.week = !view.week; saveView(); render(); }
      else if (kk === 'd') { view.hideDone = !view.hideDone; saveView(); render(); }
      else if (kk === 'v') { view.dots = !view.dots; if (view.dots) view.full = false; saveView(); render(); }
      else if (kk === 'e') { view.full = !(view.full && !view.dots); if (view.full) view.dots = false; saveView(); render(); }
      else if (kk === 'b') { view.side = !view.side; saveView(); render(); }
      else if (kk === 'f') { var cs = [''].concat(Object.keys(CATS)); view.cat = cs[(cs.indexOf(view.cat) + 1) % cs.length]; saveView(); render(); }
      else if (kk === '+' || kk === '=') stepZoom(1);
      else if (kk === '-') stepZoom(-1);
      else if (kk === 'p') window.print();
      else done = false;
      if (done) { e.preventDefault(); e.stopPropagation(); }   // captura: o '/' do chat do Paulus não dispara junto
    }, true);
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || !ui || ui.hidden) return;
      if (q('[data-more]').classList.contains('open')) { q('[data-more-btn]').click(); return; }
      if (!q('[data-stats-modal]').hidden) q('[data-stats-modal]').hidden = true;
      else if (!q('[data-setup]').hidden) hideSetup();
      else if (noteOpen()) closeNote();
      else if (sheetOpen) closeSheet();
      else open(false);
    });
    hint(); paintSync();
  }
  /* Botão Voltar do Android / gesto de voltar do iPhone: fecha primeiro a folha do dia, depois a agenda (sem sair do Paulus). */
  var hist = [], sheetOpen = false, histBound = false;
  function layerPush(name) { try { hist.push(name); history.pushState({ paPaulus: hist.length }, ''); } catch (_) { hist.pop(); } }
  function layerClose(name, hideNow) {
    var i = hist.indexOf(name);
    if (i < 0) { hideNow(); return; }
    try { history.go(-(hist.length - i)); } catch (_) { hist.length = i; hideNow(); }
  }
  function bindHistory() {
    if (histBound) return; histBound = true;
    window.addEventListener('popstate', function (e) {
      var d = e.state && typeof e.state.paPaulus === 'number' ? e.state.paPaulus : 0;
      while (hist.length > d) { var n = hist.pop(); if (n === 'sheet') hideSheetNow(); else if (n === 'agenda') hideAgendaNow(); }
    });
  }
  function hideSheetNow() { sheetOpen = false; if (ui) { ui.classList.remove('sheet', 'tall', 'sheet-drag'); var sd = q('.ag-side'); if (sd) sd.style.transform = ''; } }
  /* Tela cheia do navegador (no elemento raiz, para os avisos e janelas continuarem visíveis). Só no computador; o app instalado já é tela cheia. */
  var fsOwn = false;
  function fsActive() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  function fsEnter() {
    try { var el = document.documentElement, f = el.requestFullscreen || el.webkitRequestFullscreen; if (f) { fsOwn = true; var r = f.call(el); if (r && r.catch) r.catch(function () { fsOwn = false; }); } } catch (_) { fsOwn = false; }
  }
  function fsExit() {
    try { if (fsActive()) { var f = document.exitFullscreen || document.webkitExitFullscreen, r = f && f.call(document); if (r && r.catch) r.catch(function () { /* ok */ }); } } catch (_) { /* ok */ }
    fsOwn = false;
  }
  function appInstalada() { try { return !!(window.matchMedia && (window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches)); } catch (_) { return false; } }
  function hideAgendaNow() { hideSheetNow(); if (ui) ui.hidden = true; if (fsOwn) fsExit(); }
  function openSheet(focusInput) {
    if (!ui) return;
    if (!isMobile()) { if (focusInput) q('[data-entry]').focus(); return; }
    if (!sheetOpen) { sheetOpen = true; ui.classList.add('sheet'); layerPush('sheet'); }
    q('[data-sheet-title]').textContent = dlabel(chosen, { weekday: 'short', day: '2-digit', month: 'short' }).replace('.', '');
    if (focusInput) setTimeout(function () { var i = q('[data-entry]'); if (i) i.focus(); }, 300);
  }
  function closeSheet() { if (sheetOpen) layerClose('sheet', hideSheetNow); }
  function open(v) {
    if (!ui) create();
    if (!v) { if (ui.hidden) return; layerClose('agenda', hideAgendaNow); return; }
    var was = !ui.hidden; ui.hidden = false;
    if (!was && !isMobile() && view.fs !== false && !fsActive() && !appInstalada()) fsEnter();
    if (!was && isMobile()) { bindHistory(); layerPush('agenda'); }
    chosen = new Date(); month = new Date(chosen.getFullYear(), chosen.getMonth(), 1, 12);
    render();
    if (!state.key) showSetup();
    else if (state.code && !state.unsub && state.sync !== 'connecting') connect(true);
  }
  /* ---------- avisos (notificações do sistema) ---------- */
  var AVISOS = 'paulus.agenda.avisos', ENVIADOS = 'paulus.agenda.enviados', MUDO = 'paulus.agenda.saudacao-mudo', VISTO = 'paulus.agenda.saudacao-visto';
  var prefs = { lead: 0, daily: '', mute: '', hide: false, vib: true, atTime: true, push: false, eve: '', quiet: false, qFrom: '22:00', qTo: '07:00', extras: true, manha: false, contas: '08:00' }, sent = { d: '', ids: {} }, ADIADOS = 'paulus.agenda.adiados', LEMBRAR = 'paulus.agenda.lembrar';
  function loadPrefs() {
    try { var p = JSON.parse(lsGet(AVISOS) || '{}'); prefs.lead = [0, 5, 15, 30, 60, 120].indexOf(+p.lead) >= 0 ? +p.lead : 0; prefs.daily = /^\d\d:\d\d$/.test(p.daily || '') ? p.daily : ''; prefs.mute = typeof p.mute === 'string' ? p.mute : ''; prefs.hide = !!p.hide; prefs.vib = p.vib !== false; prefs.atTime = p.atTime !== false; prefs.push = p.push === true; prefs.eve = /^\d\d:\d\d$/.test(p.eve || '') ? p.eve : ''; prefs.quiet = !!p.quiet; prefs.qFrom = /^\d\d:\d\d$/.test(p.qFrom || '') ? p.qFrom : '22:00'; prefs.qTo = /^\d\d:\d\d$/.test(p.qTo || '') ? p.qTo : '07:00'; prefs.extras = p.extras !== false; prefs.manha = p.manha === true; prefs.contas = p.contas === '' ? '' : (/^\d\d:\d\d$/.test(p.contas || '') ? p.contas : '08:00'); } catch (_) { /* padrão */ }
    try { var e = JSON.parse(lsGet(ENVIADOS) || '{}'); sent = e && e.d === key(new Date()) ? { d: e.d, ids: e.ids || {} } : { d: key(new Date()), ids: {} }; } catch (_) { sent = { d: key(new Date()), ids: {} }; }
  }
  function savePrefs() { lsSet(AVISOS, JSON.stringify(prefs)); }
  function markSent(id) { var t = key(new Date()); if (sent.d !== t) sent = { d: t, ids: {} }; sent.ids[id] = 1; lsSet(ENVIADOS, JSON.stringify(sent)); }
  function wasSent(id) { return sent.d === key(new Date()) && !!sent.ids[id]; }
  function permState() { return typeof Notification === 'undefined' ? 'sem-suporte' : Notification.permission; }
  function mutedAlerts() { return prefs.mute === key(new Date()); }

  /* ---------- estilo comum das janelas extras ---------- */
  function injectCss() {
    injectTheme(); applyZoom();
    if (document.getElementById('pa-extra-css')) return;
    var c = [
      '.pa-ov{--c:#37e6ff;--c2:#8ff4ff;--t:#d6f7ff;--mut:#7fb7c4;--bg:#030d14;--pn:#071a25;--ln:#37e6ff33;--ln2:#37e6ff77;--fer:#ff6b5e;--fac:#ffb347;--pag:#6ee7a8;--mds:#b48cff;--mono:ui-monospace,"SF Mono",Menlo,Consolas,monospace;--hud:"Bahnschrift","DIN Alternate","Segoe UI",system-ui,sans-serif;position:fixed;inset:0;z-index:120;display:none;align-items:center;justify-content:center;padding:14px;background:#02090fcc;-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);font:13px/1.4 var(--hud);color:var(--t)}',
      '.pa-ov.on{display:flex}.pa-ov *{box-sizing:border-box}',
      '.pa-box{position:relative;width:100%;max-width:440px;max-height:calc(100dvh - 28px);overflow-y:auto;overscroll-behavior:contain;background:linear-gradient(180deg,#05202e,#02090f);border:1px solid var(--ln2);box-shadow:0 0 40px #37e6ff22 inset,0 18px 60px #000a;animation:paPop .28s ease-out;clip-path:polygon(0 12px,12px 0,calc(100% - 12px) 0,100% 12px,100% calc(100% - 12px),calc(100% - 12px) 100%,12px 100%,0 calc(100% - 12px))}',
      '@keyframes paPop{from{transform:translateY(14px) scale(.97);opacity:0}to{transform:none;opacity:1}}@media (prefers-reduced-motion:reduce){.pa-box{animation:none}}',
      '.pa-head{display:flex;align-items:center;justify-content:space-between;padding:12px 14px 0}',
      '.pa-pill{font:700 10px var(--mono);letter-spacing:.16em;text-transform:uppercase;color:var(--c);border:1px solid var(--ln2);padding:4px 10px;border-radius:999px;background:#37e6ff14}',
      '.pa-x{width:32px;height:32px;border-radius:50%;border:1px solid var(--ln2);background:#03111a;color:var(--t);cursor:pointer;font-size:13px;touch-action:manipulation}',
      '.pa-in{padding:6px 18px 18px}',
      '.pa-clock{width:min(100%,190px);margin:4px auto 4px;display:block}',
      '.pa-date{margin:0;text-align:center;font:600 11px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--mut)}',
      '.pa-title{margin:6px 0 4px;text-align:center;font-size:19px;font-weight:700;color:var(--c2);letter-spacing:.02em}',
      '.pa-intro{margin:0 0 12px;text-align:center;color:var(--mut);font-size:12.5px}',
      '.pa-wk-head{display:flex;justify-content:space-between;align-items:center;font:700 10px var(--mono);letter-spacing:.16em;text-transform:uppercase;color:var(--c);margin:4px 0 6px}',
      '.pa-count{color:var(--mut)}',
      '.pa-strip{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin-bottom:8px}',
      '.pa-day{position:relative;display:flex;flex-direction:column;align-items:center;gap:1px;padding:5px 0 6px;min-height:52px;background:#03111a;border:1px solid var(--ln);color:var(--t);cursor:pointer;border-radius:3px}',
      '.pa-day small{font:600 9px var(--mono);color:var(--mut);text-transform:uppercase}.pa-day b{font-size:15px}',
      '.pa-day.is-today{border-color:var(--c);box-shadow:0 0 10px #37e6ff55;background:#0a2431}.pa-day.is-past{opacity:.6}.pa-day.is-wknd small{color:var(--fac)}',
      '.pa-n{font:700 10px var(--mono);min-width:16px;text-align:center;color:#03111a;background:var(--c);border-radius:8px;padding:0 4px}.pa-n.late{background:var(--fer)}.pa-n.ok{background:transparent;color:var(--pag)}.pa-n.none{background:transparent;color:transparent}',
      '.pa-k{position:absolute;top:3px;right:4px;width:6px;height:6px;border-radius:50%;background:var(--fac)}.pa-k.md{background:var(--mds)}',
      '.pa-today{border:1px solid var(--ln);background:#03111a;padding:8px 10px;margin-bottom:8px;border-radius:3px}',
      '.pa-tag{display:inline-block;font:700 10px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:#03111a;background:var(--c);padding:1px 7px;border-radius:2px;margin-bottom:5px}',
      '.pa-line{display:flex;gap:7px;align-items:baseline;margin:2px 0}.pa-line i{width:7px;height:7px;border-radius:50%;background:var(--cat,var(--c));flex:none;transform:translateY(-1px)}.pa-line time{font:600 11px var(--mono);color:var(--c2);flex:none}.pa-line span{overflow-wrap:anywhere}',
      '.pa-mv{width:100%;margin:2px 0 8px;font-size:12px}.pa-atr span{color:#ffb3ab}.pa-line:has(.pa-ck){align-items:center}.pa-line{position:relative}.pa-ck{margin-left:auto;flex:none;min-width:34px;min-height:34px;border:1px solid var(--ln2);background:transparent;color:var(--fac);border-radius:50%;font:700 14px var(--mono);cursor:pointer}.pa-ck:hover,.pa-ck:focus-visible{background:#37e6ff22;outline:2px solid #37e6ff88}',
      '.pa-extra{display:flex;gap:8px;align-items:flex-start}.pa-extra .pa-tag{margin-top:1px}.pa-chip.late{border-color:#ff6b5e88;color:#ffb3ab}',
      '.pa-chip{display:inline-block;font:600 10px var(--mono);padding:1px 7px;border:1px solid var(--ln2);border-radius:999px;color:var(--fac);margin:0 4px 4px 0}.pa-chip.md{color:var(--mds)}',
      '.pa-muted{color:var(--mut);font-size:12px}',
      '.pa-prog{display:flex;align-items:center;gap:8px;margin-top:6px;font:600 10px var(--mono);color:var(--mut)}.pa-prog span{flex:1;height:4px;background:#37e6ff22;border-radius:2px;overflow:hidden}.pa-prog i{display:block;height:100%;background:var(--pag)}',
      '.pa-late{display:flex;justify-content:space-between;width:100%;margin:0 0 8px;padding:8px 10px;border:1px solid #ff6b5e88;background:#ff6b5e14;color:#ffb3ab;cursor:pointer;font:inherit;border-radius:3px;text-align:left}',
      '.pa-lbl{font:700 10px var(--mono);letter-spacing:.16em;text-transform:uppercase;color:var(--mut);margin:8px 0 4px}',
      '.pa-list{list-style:none;margin:0 0 8px;padding:0}.pa-list li{display:flex;gap:8px;padding:5px 0;border-top:1px solid var(--ln)}.pa-list li:first-child{border-top:0}.pa-wd{flex:none;width:76px;font:600 11px var(--mono);color:var(--c2)}',
      '.pa-sync{display:flex;align-items:center;gap:8px;margin:10px 0;padding:8px 10px;border:1px solid var(--ln);background:#03111a;border-radius:3px;font-size:12px}',
      '.pa-sync .d{flex:none;width:9px;height:9px;border-radius:50%;background:var(--mut)}.pa-sync[data-s=ok] .d{background:var(--pag);box-shadow:0 0 8px var(--pag)}.pa-sync[data-s=error] .d,.pa-sync[data-s=slow] .d{background:var(--fer)}.pa-sync[data-s=connecting] .d{background:var(--fac);animation:paPulse 1s infinite}.pa-sync[data-s=locked] .d{background:var(--fac)}',
      '@keyframes paPulse{50%{opacity:.3}}@media (prefers-reduced-motion:reduce){.pa-sync[data-s=connecting] .d{animation:none}}',
      '.pa-sync .tx{flex:1}.pa-retry{display:none;flex:none}.pa-sync[data-s=error] .pa-retry,.pa-sync[data-s=slow] .pa-retry{display:inline-block}',
      '.pa-btn{padding:9px 12px;min-height:40px;border:1px solid var(--ln2);background:#03111a;color:var(--t);font:600 12px var(--hud);cursor:pointer;border-radius:3px;touch-action:manipulation}.pa-btn:hover{border-color:var(--c)}.pa-btn.primary{background:linear-gradient(180deg,#37e6ff,#1fb6d4);color:#03111a;border-color:var(--c);font-weight:700}',
      '.pa-btns{display:grid;gap:8px;margin-top:6px}.pa-pair{display:grid;grid-template-columns:1fr 1fr;gap:8px}',
      '.pa-mute{display:flex;align-items:center;gap:8px;margin-top:12px;color:var(--mut);font-size:12px;cursor:pointer}.pa-mute input{width:16px;height:16px;accent-color:#37e6ff}',
      '.pa-box label.pa-f{display:block;margin:12px 0 4px;font:700 10px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--c)}',
      '.pa-box select,.pa-box input[type=time]{width:100%;padding:9px;min-height:40px;border:1px solid var(--ln2);background:#03111a;border-radius:3px;color:var(--t);font:13px var(--mono)}',
      '.pa-row{display:flex;gap:8px;align-items:center;margin-top:12px}.pa-row input[type=checkbox]{width:16px;height:16px;accent-color:#37e6ff}',
      '.pa-box h3{margin:0;padding:6px 18px 0;font-size:17px;color:var(--c2)}.pa-box p.pa-note{margin:8px 18px 0;color:var(--mut);font-size:12px}',
      '.pa-ov button:focus-visible,.pa-ov select:focus-visible,.pa-ov input:focus-visible{outline:2px solid var(--c2);outline-offset:1px}',
      '.pa-grab{display:none}',
      '@media(max-width:560px){',
      '.pa-ov{align-items:flex-end;padding:0}',
      'html .pa-ov .pa-box{max-width:none;max-height:92dvh;border-radius:18px 18px 0 0;clip-path:none;border-left:0;border-right:0;border-bottom:0;animation:paUp .3s cubic-bezier(.2,.8,.2,1);transition:transform .2s ease;padding-bottom:env(safe-area-inset-bottom)}',
      '@keyframes paUp{from{transform:translateY(60px);opacity:0}to{transform:none;opacity:1}}@media (prefers-reduced-motion:reduce){html .pa-ov .pa-box{animation:none}}',
      '.pa-top{position:sticky;top:0;z-index:3;background:#05202e;touch-action:none}',
      '.pa-grab{display:grid;place-items:center;height:20px}.pa-grab i{width:44px;height:5px;border-radius:3px;background:var(--ln2)}',
      '.pa-x{width:40px;height:40px}.pa-btn{min-height:48px;font-size:14px}',
      '.pa-box select,.pa-box input[type=time]{font-size:16px;min-height:46px}.pa-row input[type=checkbox],.pa-mute input{width:22px;height:22px}.pa-row{margin-top:14px}',
      '.pa-clock{width:min(46vw,150px)}.pa-in{padding:6px 16px 8px}',
      '.pa-in .pa-btns{position:sticky;bottom:0;margin:10px -16px 0;padding:10px 16px calc(8px + env(safe-area-inset-bottom));background:linear-gradient(180deg,#02090f00,#02090f 14%)}',
      '.pa-day{min-height:58px}.pa-late{min-height:48px;align-items:center}',
      'body.claro .pa-top{background:#fff}',
      '}',
      /* ---- acabamento do cartão de abertura (v0.94.0): cantos suaves, brilho, entrada em sequência, estados de toque ---- */
      '#pa-saudacao .pa-box{background:radial-gradient(120% 60% at 50% 0,#0b3548 0,#05202e 38%,#02090f 100%);border-color:#37e6ff66;box-shadow:0 0 0 1px #37e6ff14 inset,0 0 46px #37e6ff1f inset,0 22px 70px #000b}',
      '#pa-saudacao .pa-pill{display:inline-flex;align-items:center;gap:7px}#pa-saudacao .pa-pill::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--pag);box-shadow:0 0 8px var(--pag);animation:paPulse 2.2s infinite}',
      '#pa-saudacao .pa-x{transition:background .15s,transform .15s}#pa-saudacao .pa-x:hover{background:#37e6ff22}#pa-saudacao .pa-x:active{transform:scale(.92)}',
      '#pa-saudacao .pa-clock{filter:drop-shadow(0 0 14px #37e6ff40)}',
      '#pa-saudacao .pa-title{font-size:21px;line-height:1.2;background:linear-gradient(90deg,#8ff4ff,#d6f7ff 50%,#8ff4ff);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;text-wrap:balance}',
      '#pa-saudacao .pa-intro{max-width:34ch;margin-left:auto;margin-right:auto;line-height:1.5;text-wrap:pretty}',
      '#pa-saudacao .pa-strip{gap:5px}#pa-saudacao .pa-day{border-radius:10px;transition:transform .12s,border-color .15s,background .15s}#pa-saudacao .pa-day:hover{border-color:var(--ln2);background:#0a2431}#pa-saudacao .pa-day:active{transform:scale(.95)}',
      '#pa-saudacao .pa-day.is-today{background:linear-gradient(180deg,#0f3a4d,#0a2431);box-shadow:0 0 0 1px var(--c) inset,0 0 14px #37e6ff55}',
      '#pa-saudacao .pa-today,#pa-saudacao .pa-sync{border-radius:10px;background:linear-gradient(180deg,#041722,#03111a)}',
      '#pa-saudacao .pa-today{position:relative;padding-left:13px}#pa-saudacao .pa-today::before{content:"";position:absolute;left:0;top:8px;bottom:8px;width:3px;border-radius:0 3px 3px 0;background:var(--c);box-shadow:0 0 8px var(--c)}',
      '#pa-saudacao .pa-extra::before{background:var(--mds);box-shadow:0 0 8px var(--mds)}',
      '#pa-saudacao .pa-tag{border-radius:999px;padding:1px 9px}',
      '#pa-saudacao .pa-line{padding:3px 0;border-radius:6px}#pa-saudacao .pa-line+.pa-line{border-top:1px dashed #37e6ff1f}',
      '#pa-saudacao .pa-atr{padding:4px 6px;margin:3px 0;border:1px solid #ff6b5e33;background:#ff6b5e0d;border-radius:8px}#pa-saudacao .pa-atr+.pa-atr{border-top:1px solid #ff6b5e33}',
      '#pa-saudacao .pa-ck{color:var(--c);transition:background .15s,color .15s,border-color .15s,transform .12s}#pa-saudacao .pa-ck:hover,#pa-saudacao .pa-ck:focus-visible{background:#6ee7a822;border-color:var(--pag);color:var(--pag);outline:0}#pa-saudacao .pa-ck:active{transform:scale(.88);background:var(--pag);color:#03111a}',
      '#pa-saudacao .pa-late{border-radius:10px;transition:background .15s}#pa-saudacao .pa-late:hover{background:#ff6b5e24}#pa-saudacao .pa-late span:first-child{font-weight:700}',
      '#pa-saudacao .pa-prog span{height:6px;border-radius:3px}#pa-saudacao .pa-prog i{background:linear-gradient(90deg,#3fcf8e,var(--pag));transition:width .4s ease}',
      '#pa-saudacao .pa-btn{border-radius:10px;transition:transform .12s,border-color .15s,box-shadow .15s}#pa-saudacao .pa-btn:active{transform:scale(.97)}',
      '#pa-saudacao .pa-btn.primary{box-shadow:0 6px 18px #37e6ff33}#pa-saudacao .pa-btn.primary:hover{box-shadow:0 8px 24px #37e6ff55}',
      '#pa-saudacao .pa-sync{transition:border-color .2s}#pa-saudacao .pa-sync[data-s=ok]{border-color:#6ee7a855}#pa-saudacao .pa-sync[data-s=error],#pa-saudacao .pa-sync[data-s=slow]{border-color:#ff6b5e66}',
      '#pa-saudacao.on .pa-in>*{animation:paIn .42s cubic-bezier(.2,.8,.2,1) backwards}#pa-saudacao.on .pa-in>:nth-child(2){animation-delay:.05s}#pa-saudacao.on .pa-in>:nth-child(3){animation-delay:.09s}#pa-saudacao.on .pa-in>:nth-child(4){animation-delay:.13s}#pa-saudacao.on .pa-in>:nth-child(5){animation-delay:.18s}#pa-saudacao.on .pa-in>:nth-child(6){animation-delay:.23s}#pa-saudacao.on .pa-in>:nth-child(7){animation-delay:.28s}#pa-saudacao.on .pa-in>:nth-child(8){animation-delay:.33s}',
      '@keyframes paIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}@media (prefers-reduced-motion:reduce){#pa-saudacao.on .pa-in>*,#pa-saudacao .pa-pill::before{animation:none}#pa-saudacao *{transition:none!important}}',
      'body.claro #pa-saudacao .pa-box{background:linear-gradient(180deg,#f4fbfd,#fff);box-shadow:0 22px 60px #0b2a3555,0 0 0 1px #0b7a9155}body.claro #pa-saudacao .pa-title{background:none;-webkit-text-fill-color:currentColor;color:#0b5f75}body.claro #pa-saudacao .pa-today,body.claro #pa-saudacao .pa-sync{background:#f1f8fb}body.claro #pa-saudacao .pa-atr{background:#fff1ef}body.claro #pa-saudacao .pa-clock{filter:none}',
      '@media(max-width:560px) and (max-height:640px){.pa-clock{display:none}}',
      '@media(max-width:700px){html #pa-toast{top:calc(10px + env(safe-area-inset-top));bottom:auto;left:10px;right:10px;transform:none;max-width:none;padding:13px 15px;font-size:14px;border-radius:12px;animation:paDrop .25s ease-out}@keyframes paDrop{from{transform:translateY(-18px);opacity:0}to{transform:none;opacity:1}}}',
      '#pa-toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:130;max-width:min(92vw,420px);display:flex;flex-direction:column;gap:2px;text-align:left;padding:10px 14px;border:1px solid #37e6ff;background:#031722f5;color:#d6f7ff;font:13px/1.35 "Bahnschrift","Segoe UI",system-ui,sans-serif;cursor:pointer;box-shadow:0 0 24px #37e6ff55;border-radius:4px}#pa-toast[hidden]{display:none}#pa-toast b{color:#8ff4ff}#pa-toast span{white-space:pre-line;color:#9fd3df}'
    ].join('\n');
    var st = document.createElement('style'); st.id = 'pa-extra-css'; st.textContent = c; document.head.appendChild(st);
  }
  function overlay(id, inner, label) {
    injectCss();
    var o = document.getElementById(id);
    if (!o) { o = document.createElement('div'); o.id = id; o.className = 'pa-ov'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); document.body.appendChild(o); }
    o.setAttribute('aria-label', label); o.innerHTML = inner; return o;
  }

  /* ---------- aviso dentro do app (quando o sistema não está liberado) ---------- */
  function toast(title, body) {
    injectCss();
    var t = document.getElementById('pa-toast');
    if (!t) { t = document.createElement('button'); t.type = 'button'; t.id = 'pa-toast'; t.onclick = function () { t.hidden = true; open(true); }; document.body.appendChild(t); }
    t.innerHTML = '<b></b><span></span>'; t.firstChild.textContent = title; t.lastChild.textContent = body; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(function () { t.hidden = true; }, 9000);
  }
  // Aviso do sistema (pelo service worker, que também funciona no celular). Sem permissão, ou com o Paulus aberto na tela, aparece o cartão dentro do Paulus.
  // extra: { actions: true (botões Concluir / +10 min), hidden: texto sem detalhes (tela bloqueada), data: {...}, forceSystem: true (teste) }
  function notify(title, body, tag, extra) {
    extra = extra || {};
    var visible = typeof document !== 'undefined' && document.visibilityState === 'visible';
    var inApp = function () { toast(title, body); buzz([120, 60, 120]); return 'app'; };
    if (permState() !== 'granted' || (visible && !extra.forceSystem)) return Promise.resolve(inApp());
    var sysTitle = title, sysBody = body;
    if (prefs.hide && !extra.forceSystem) { sysTitle = 'Agenda Paulus'; sysBody = extra.hidden || 'Você tem um aviso na agenda.'; }
    var opts = { body: sysBody, icon: 'icon-192.png', badge: 'icon-192.png', tag: tag || 'paulus-agenda', renotify: true, lang: 'pt-BR', timestamp: extra.when || Date.now(), data: Object.assign({ abrir: 'agenda' }, extra.data || {}) };
    if (prefs.vib) opts.vibrate = extra.stay ? [250, 100, 250, 100, 400] : [180, 90, 180];
    if (extra.stay) opts.requireInteraction = true;   // computador: o aviso fica até alguém dispensar (o Android decide sozinho)
    var simples = function () { try { var o2 = Object.assign({}, opts); delete o2.actions; delete o2.vibrate; var n = new Notification(sysTitle, o2); n.onclick = function () { window.focus(); open(true); }; return 'sistema'; } catch (_) { return inApp(); } };
    if (!('serviceWorker' in navigator) || !navigator.serviceWorker.ready) return Promise.resolve(simples());
    if (extra.actions) {
      var max = typeof Notification.maxActions === 'number' ? Notification.maxActions : 2;
      var acts = [{ action: 'concluir', title: '✓ Concluir' }, { action: 'adiar', title: '⏰ +10 min' }].slice(0, max);
      if (acts.length) opts.actions = acts;
    }
    return Promise.race([
      navigator.serviceWorker.ready.then(function (reg) { return reg.showNotification(sysTitle, opts).then(function () { return 'sistema'; }); }),
      new Promise(function (r) { setTimeout(function () { r('lento'); }, 2500); })
    ]).then(function (r) { return r === 'lento' ? simples() : r; }, function () { return simples(); });
  }

  /* ---------- verificação periódica: anotações com hora e resumo diário ---------- */
  function minutes(hm) { var p = hm.split(':'); return +p[0] * 60 + +p[1]; }
  // Texto curto de uma anotação para o aviso: o servidor de push só aceita blocos pequenos (2000 caracteres cifrados).
  function curto(t, n) { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
  // Resumo do dia k (padrão: hoje): agenda, atrasos, próximos dias e, com "extras", contas, parcela do apartamento e tempo (PaulusHoje.extrasManha).
  // cl = { lat, lng, k, f }: o service worker busca o tempo na hora de entregar o aviso (f é a frase salva, de reserva).
  function dailyText(k0) {
    var tk = key(new Date()), k = /^\d{4}-\d\d-\d\d$/.test(k0 || '') ? k0 : tk, pp = k.split('-'), dia = new Date(+pp[0], +pp[1] - 1, +pp[2], 12);
    var open = rows(k).filter(function (e) { return !e.done; }), lines = [], parts = [];
    var ord = order(open);
    ord.slice(0, 5).forEach(function (i) { var e = open[i]; parts.push((cleanTime(e.time) ? e.time + ' ' : '') + curto(e.text, 90)); });
    if (open.length > 5) parts.push('+' + (open.length - 5));
    var off = officialName(k), md = mds()[k] || [], late = lateCount();
    if (off) lines.push(off);
    if (md.length) lines.push('MDS: ' + curto(mdsText(md[0]), 90));
    if (parts.length) lines.push((k === tk ? 'HOJE' : WEEK[dia.getDay()].toUpperCase()) + ': ' + parts.join(' · '));
    if (late) lines.push('⚠ ' + late + (late === 1 ? ' anotação atrasada' : ' anotações atrasadas'));
    var next = [];
    for (var i = 1; i <= 7 && next.length < 3; i++) {
      var d2 = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate() + i, 12), k2 = key(d2), o2 = rows(k2).filter(function (e) { return !e.done; }), m2 = mds()[k2] || [];
      if (o2.length || official(k2) || m2.length) next.push(WEEK[d2.getDay()] + ' ' + dlabel(d2) + ' — ' + curto(o2[0] ? o2[0].text : official(k2) ? officialName(k2) : mdsText(m2[0]), 60));
    }
    if (next.length) lines.push('Próximos: ' + next.join(' · '));
    var X = { linhas: [], clima: '', cl: null };
    try { if (prefs.extras !== false && window.PaulusHoje && window.PaulusHoje.extrasManha) X = window.PaulusHoje.extrasManha(k); } catch (_) { /* sem contas nem tempo */ }
    X.linhas.forEach(function (l) { lines.push(l); });
    var titulo = 'Agenda Paulus — ' + (k === tk ? 'Hoje' : WEEK[dia.getDay()] + ' ' + dlabel(dia)) + ': ' + (open.length ? open.length + (open.length === 1 ? ' anotação' : ' anotações') : off || 'nada marcado');
    return { title: titulo, body: lines.join('\n').slice(0, 800), empty: !open.length && !off && !md.length && !late && !next.length && !X.linhas.length && !X.clima && !X.cl, clima: X.clima, cl: X.cl };
  }
  /* Adiar: guarda quando o aviso deve voltar (neste aparelho; só o código do aviso, sem o texto). */
  function snoozed() { try { var j = JSON.parse(lsGet(ADIADOS) || '{}'); return j && typeof j === 'object' ? j : {}; } catch (_) { return {}; } }
  function snoozeSet(id, at) { var j = snoozed(); if (at == null) delete j[id]; else j[id] = at; var now = Date.now(); Object.keys(j).forEach(function (x) { if (j[x] < now - 86400000) delete j[x]; }); lsSet(ADIADOS, JSON.stringify(j)); }
  function alertId(k, e, t, i) { return 'n|' + k + '|' + (e.createdAt || i) + '|' + t; }
  // O que já passou da hora de avisar. fresh: dentro de 10 min do horário (aviso normal). missed: passou mais que isso (o app estava fechado ou o celular dormindo).
  function dueAlerts(now) {
    var k = key(now), nowMin = now.getHours() * 60 + now.getMinutes(), lead = prefs.lead, out = { fresh: [], missed: [] }, sn = snoozed();
    rows(k).forEach(function (e, i) {
      var t = cleanTime(e.time); if (!t || e.done) return;
      var id = alertId(k, e, t, i), at = minutes(t);
      if (sn[id]) { if (now.getTime() >= sn[id]) out.fresh.push({ id: id, e: e, t: t, k: k, falta: 0, snoozed: true }); return; }
      if (wasSent(id) || alerted[id]) return;
      if (nowMin >= at - lead) (nowMin <= at + 10 ? out.fresh : out.missed).push({ id: id, e: e, t: t, k: k, falta: at - nowMin, base: id });
      // Com antecedência, o aviso volta na hora certa (só depois que o primeiro saiu; o mesmo cartão é trocado, sem empilhar).
    });
    if (lead > 0 && prefs.atTime) rows(k).forEach(function (e, i) {
      var t = cleanTime(e.time); if (!t || e.done) return;
      var id = alertId(k, e, t, i), id2 = id + '|h', at = minutes(t);
      if (sn[id] || wasSent(id2) || alerted[id2]) return;
      if ((wasSent(id) || alerted[id]) && nowMin >= at && nowMin <= at + 10) out.fresh.push({ id: id2, e: e, t: t, k: k, falta: 0, base: id, naHora: true });
    });
    return out;
  }
  function fireAlert(a) {
    alerted[a.id] = 1; markSent(a.id); if (a.snoozed) snoozeSet(a.id, null);
    var cat = cleanCat(a.e.cat) ? ' (' + CATS[a.e.cat].label + ')' : '';
    var ttl = (a.snoozed ? 'Adiado · ' : a.falta > 0 ? 'Em ' + a.falta + ' min · ' : 'Agora · ') + a.t;
    var hm = a.t.split(':'), quando = new Date(); quando.setHours(+hm[0], +hm[1], 0, 0);
    notify(ttl, a.e.text + cat, a.base || a.id, { actions: true, stay: a.falta <= 0, when: quando.getTime(), hidden: 'Compromisso às ' + a.t, data: { id: a.base || a.id } });
    if (ui) status((a.falta > 0 ? 'Em ' + a.falta + ' min: ' : 'Agora: ') + a.e.text, false);
  }

  /* ---------- avisos com o app fechado (Web Push; docs/PUSH.md) ----------
     O app entrega ao Worker só: a hora, um código (hash) e um bloco CIFRADO com uma chave que fica neste aparelho (IndexedDB "paulus-push").
     O Worker manda o bloco na hora certa; o sw.js decifra e mostra. O texto das anotações nunca sai daqui em claro. */
  var PUSH_ID = 'paulus.agenda.push.id', pushTimer = 0, pushSig = '', pushOcupado = false;
  function pushEndpoint() { var m = document.querySelector('meta[name="paulus-endpoint"]'); return ((m && m.content) || '').replace(/\/+$/, ''); }
  function pushSuporte() { try { return !!(pushEndpoint() && 'serviceWorker' in navigator && 'PushManager' in window && typeof Notification !== 'undefined' && window.indexedDB && window.crypto && crypto.subtle); } catch (_) { return false; } }
  function pushToken() { var S = window.PaulusSessao; if (!S || !S.token) return Promise.resolve(''); try { return Promise.resolve(typeof S.token === 'function' ? S.token() : S.token).then(function (t) { return t || ''; }, function () { return ''; }); } catch (_) { return Promise.resolve(''); } }
  function pushApi(rota, corpo) {
    return pushToken().then(function (tk) {
      var h = { 'Content-Type': 'application/json' }; if (tk) h.Authorization = 'Bearer ' + tk;
      return fetch(pushEndpoint() + rota, { method: 'POST', headers: h, body: JSON.stringify(corpo || {}), credentials: 'omit' }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.erro || 'Falha ' + r.status + '.'); e.status = r.status; e.codigo = j.erro; throw e; } return j; });
      });
    });
  }
  function pushB64(bytes) { var u = new Uint8Array(bytes), t = ''; for (var i = 0; i < u.length; i++) t += String.fromCharCode(u[i]); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function pushDeB64(t) { var s = String(t).replace(/-/g, '+').replace(/_/g, '/'), b = atob(s + '='.repeat((4 - (s.length % 4)) % 4)), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function pushIdb() { return new Promise(function (ok, no) { var r = indexedDB.open('paulus-push', 1); r.onupgradeneeded = function () { r.result.createObjectStore('kv'); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); }; }); }
  function pushLer(k) { return pushIdb().then(function (db) { return new Promise(function (ok, no) { var q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = function () { ok(q.result); }; q.onerror = function () { no(q.error); }; }); }); }
  function pushGravar(k, v) { return pushIdb().then(function (db) { return new Promise(function (ok, no) { var t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = function () { ok(); }; t.onerror = function () { no(t.error); }; }); }); }
  function pushChaveAes() {
    return pushLer('aes').then(function (c) {
      if (c) return c;
      return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']).then(function (nova) { return pushGravar('aes', nova).then(function () { return nova; }); });
    });
  }
  function pushCifrar(chave, obj) {
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, chave, new TextEncoder().encode(JSON.stringify(obj))).then(function (ct) { var u = new Uint8Array(12 + ct.byteLength); u.set(iv, 0); u.set(new Uint8Array(ct), 12); return pushB64(u); });
  }
  function pushHash(t) { return crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)).then(function (h) { return pushB64(h).slice(0, 20); }); }
  // O que deve avisar nos próximos dias (mesmas regras de dueAlerts: antecedência, "de novo na hora", silêncio, dia silenciado).
  // O Worker descarta (em silêncio) bloco acima de 2000 caracteres cifrados; com emoji e acento isso é ~1400 bytes de JSON. Encurta o corpo até caber.
  function pushAjusta(c) {
    var n = function () { return new TextEncoder().encode(JSON.stringify(c)).length; }, g = 0;
    while (n() > 1400 && c.b && g++ < 30) c.b = c.b.slice(0, Math.floor(c.b.length * 0.85)).replace(/\s+\S*$/, '') + '…';
    return c;
  }
  function pushItens() {
    var now = Date.now(), out = [], hoje = key(new Date()), lead = prefs.lead;
    var okTempo = function (ms) { var dt = new Date(ms); if (ms <= now + 5000 || inQuiet(dt)) return false; if (prefs.mute && prefs.mute === hoje && key(dt) === hoje) return false; return true; };
    var texto = function (t, b, hidden) { return prefs.hide ? { t: 'Agenda Paulus', b: hidden } : { t: t, b: b }; };
    for (var d = 0; d < 14; d++) {
      var dia = new Date(); dia.setHours(12, 0, 0, 0); dia.setDate(dia.getDate() + d); var k = key(dia);
      rows(k).forEach(function (e, i) {
        var t = cleanTime(e.time); if (!t || e.done) return;
        var hm = t.split(':'), quando = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), +hm[0], +hm[1], 0, 0).getTime();
        var id = alertId(k, e, t, i), cat = cleanCat(e.cat) ? ' (' + CATS[e.cat].label + ')' : '', corpo = e.text + cat;
        if (lead > 0 && okTempo(quando - lead * 60000)) out.push(Object.assign({ id: id, at: quando - lead * 60000, i: id, a: 1, w: quando }, texto('Em ' + lead + ' min · ' + t, corpo, 'Compromisso às ' + t)));
        if ((lead === 0 || prefs.atTime) && okTempo(quando)) out.push(Object.assign({ id: lead > 0 ? id + '|h' : id, at: quando, i: lead > 0 ? id + '|h' : id, a: 1, s: 1, w: quando }, texto('Agora · ' + t, corpo, 'Compromisso às ' + t)));
      });
    }
    // Resumos de hoje e de amanhã noite (só o que ainda vem hoje; o texto reflete o que está marcado agora)
    var hm2 = function (hhmm, dia0) { var p = hhmm.split(':'); return new Date(dia0.getFullYear(), dia0.getMonth(), dia0.getDate(), +p[0], +p[1], 0, 0).getTime(); };
    // Resumo do dia (ex.: 07:00) e resumo de amanhã (ex.: 20:00) para CADA um dos próximos 14 dias: com o app fechado por vários dias o aviso continua chegando.
    // O texto reflete o que estava marcado na última vez que o app sincronizou; o tempo é buscado pelo service worker na hora de entregar.
    for (var dd = 0; dd < 14; dd++) {
      var dia2 = new Date(); dia2.setHours(12, 0, 0, 0); dia2.setDate(dia2.getDate() + dd); var k2 = key(dia2);
      if (prefs.daily && !(dd === 0 && wasSent('resumo|' + k2)) && okTempo(hm2(prefs.daily, dia2))) {
        var dt = dailyText(k2);
        if (!dt.empty) { var r1 = Object.assign({ id: 'resumo' + k2, at: hm2(prefs.daily, dia2), i: 'resumo|' + k2 }, texto(dt.title, dt.body, 'Seu resumo do dia está pronto')); if (dt.cl && !prefs.hide) r1.cl = dt.cl; out.push(r1); }
      }
      if (prefs.eve && !(dd === 0 && wasSent('noite|' + k2)) && okTempo(hm2(prefs.eve, dia2))) {
        var et = eveText(dia2);
        if (!et.empty) out.push(Object.assign({ id: 'noite' + k2, at: hm2(prefs.eve, dia2), i: 'noite|' + k2 }, texto(et.title, et.body, 'Seu resumo de amanhã está pronto')));
      }
    }
    // Vencimento das despesas (aba Despesas): vence amanhã, vence hoje e em atraso, só o que ainda não foi pago. Sem valores no texto.
    try {
      var DP = window.PaulusDespesas;
      if (prefs.contas && DP && DP.avisosPush) DP.avisosPush(DP.estado(), new Date(), prefs.contas, 14).forEach(function (a) {
        if (!okTempo(a.at)) return;
        out.push(Object.assign({ id: a.id, at: a.at, i: a.id, w: a.at }, texto(a.titulo, a.corpo, a.o)));
      });
    } catch (_) { /* sem despesas */ }
    // Lembretes do chat ("me lembre às 15h de ...")
    try { var L = window.PaulusLembretes; if (L && L.pendentes) L.pendentes().forEach(function (l) { if (l.quando > now + 5000 && l.quando < now + 14 * 86400000) out.push({ id: 'l' + l.id, at: l.quando, i: l.id, l: l.id, w: l.quando, t: prefs.hide ? 'Paulus · lembrete' : 'Paulus · lembrete', b: prefs.hide ? 'Você tem um lembrete.' : l.texto }); }); } catch (_) { /* sem lembretes */ }
    out.sort(function (a, b) { return a.at - b.at; });
    return out.slice(0, 300);
  }
  function pushAssinatura(j) { return navigator.serviceWorker.ready.then(function (reg) {
    return reg.pushManager.getSubscription().then(function (sub) { return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: pushDeB64(j.chave) }); });
  }); }
  // Liga: pede a chave pública ao Worker, assina o push do navegador e registra a assinatura (idempotente).
  function pushLigar() {
    if (!pushSuporte()) return Promise.reject(new Error('Este navegador não oferece avisos com o app fechado.'));
    var permissao = Notification.permission === 'granted' ? Promise.resolve('granted') : Notification.requestPermission();
    return permissao.then(function (p) {
      if (p !== 'granted') throw new Error('Libere as notificações do site para ativar.');
      return pushApi('/push/chave');
    }).then(function (j) {
      if (!j.chave) throw new Error(j.erro || 'O Worker ainda não está configurado para isso (docs/PUSH.md).');
      return pushAssinatura(j).catch(function () { return navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription().then(function (x) { return x ? x.unsubscribe() : 0; }).then(function () { return pushAssinatura(j); }); }); });
    }).then(function (sub) {
      var o = sub.toJSON(); if (!o.keys) throw new Error('O navegador não devolveu as chaves do aviso.');
      return pushChaveAes().then(function () { return pushApi('/push/assinar', { endpoint: o.endpoint, p256dh: o.keys.p256dh, auth: o.keys.auth }); });
    }).then(function (j) { lsSet(PUSH_ID, j.id); pushSig = ''; return pushSyncAgora(); });
  }
  function pushDesligar() {
    var id = lsGet(PUSH_ID) || '';
    var fim = function () { lsSet(PUSH_ID, ''); pushSig = ''; };
    return (id ? pushApi('/push/cancelar', { id: id }).catch(function () { /* sem rede: o Worker limpa sozinho quando a assinatura morrer */ }) : Promise.resolve()).then(function () {
      return navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (x) { return x ? x.unsubscribe() : 0; }).catch(function () { /* ok */ });
    }).then(fim, fim);
  }
  // Manda a lista de avisos ao Worker (só quando mudou).
  function pushSyncAgora() {
    pushTimer = 0;
    var id = lsGet(PUSH_ID) || '';
    if (!prefs.push || !id || !state.key || !pushSuporte() || Notification.permission !== 'granted' || pushOcupado) return Promise.resolve(false);
    var itens = pushItens(), sig = JSON.stringify([id, prefs.hide, prefs.lead, itens.map(function (x) { return x.id + '@' + x.at + '#' + (x.b || '') + (x.cl ? '~' + x.cl.lat + ',' + x.cl.lng + (x.cl.f || '') : ''); })]);
    if (sig === pushSig) return Promise.resolve(false);
    pushOcupado = true;
    return pushChaveAes().then(function (chave) {
      return Promise.all(itens.map(function (x) { var c = { t: x.t, b: x.b, i: x.i, a: x.a, l: x.l, w: x.w, s: x.s, cl: x.cl, v: prefs.vib ? 1 : 0 }; return Promise.all([pushHash(x.id), pushCifrar(chave, pushAjusta(c))]).then(function (r) { return { id: r[0], at: x.at, blob: r[1] }; }); }));
    }).then(function (lista) { return pushApi('/push/agendar', { id: id, itens: lista }); }).then(function () { pushSig = sig; pushOcupado = false; return true; }, function (e) {
      pushOcupado = false;
      if (e && e.status === 404 && e.codigo === 'sem-assinatura') { return pushLigar().then(function () { return true; }, function () { return false; }); }   // o Worker perdeu a assinatura: assina de novo
      return false;
    });
  }
  function pushSync() { if (pushTimer || !prefs.push) return; pushTimer = setTimeout(function () { pushSyncAgora(); }, 2500); }
  // Avisos que o aparelho já mostrou com o app fechado: não repetir como "perdidos" ao abrir.
  function pushEntregues() {
    if (!prefs.push || !window.indexedDB) return Promise.resolve();
    return pushLer('entregues').then(function (ids) {
      if (!ids || !ids.length) return;
      ids.forEach(function (id) { alerted[id] = 1; markSent(id); if (/^[a-z0-9]{6,20}$/.test(id)) { try { if (window.PaulusLembretes && window.PaulusLembretes.marcarAvisado) window.PaulusLembretes.marcarAvisado(id); } catch (_) { /* ok */ } } });
      return pushGravar('entregues', []);
    }).catch(function () { /* sem IndexedDB */ });
  }
  function retomar() { pushEntregues().then(function () { checkAlerts(); }, function () { checkAlerts(); }); }
  // Teste ponta a ponta: um aviso em 10 s pelo servidor (feche o app e espere).
  function pushTeste() {
    var id = lsGet(PUSH_ID) || ''; if (!id) return Promise.reject(new Error('Ative primeiro os avisos com o app fechado.'));
    return pushChaveAes().then(function (chave) { return pushCifrar(chave, { t: 'Agenda Paulus', b: 'Teste pelo servidor: funciona com o app fechado.', i: 'teste' + Date.now(), v: prefs.vib ? 1 : 0 }); }).then(function (blob) {
      return pushApi('/push/agendar', { id: id, somar: true, itens: [{ id: 'teste' + (Date.now() % 100000), at: Date.now() + 10000, blob: blob }] });
    });
  }

  function inQuiet(now) {
    if (!prefs.quiet) return false;
    var n = now.getHours() * 60 + now.getMinutes(), a = minutes(prefs.qFrom), b = minutes(prefs.qTo);
    return a === b ? false : a < b ? (n >= a && n < b) : (n >= a || n < b);
  }
  // Resumo da noite: o que está marcado para amanhã.
  function eveText(d0) {
    var t = d0 || new Date(), n = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1, 12), k = key(n), open = rows(k).filter(function (e) { return !e.done; }), lines = [], parts = [];
    var ord = order(open); ord.slice(0, 5).forEach(function (i) { var e = open[i]; parts.push((cleanTime(e.time) ? e.time + ' ' : '') + e.text); });
    if (open.length > 5) parts.push('+' + (open.length - 5));
    var off = officialName(k), md = mds()[k] || [];
    if (off) lines.push(off);
    if (md.length) lines.push('MDS: ' + mdsText(md[0]));
    if (parts.length) lines.push('AMANHÃ: ' + parts.join(' · '));
    var late = lateCount(); if (late) lines.push('⚠ ' + late + (late === 1 ? ' anotação atrasada' : ' anotações atrasadas'));
    return { title: 'Agenda Paulus — Amanhã: ' + (open.length ? open.length + (open.length === 1 ? ' anotação' : ' anotações') : off || 'nada marcado'), body: lines.join('\n'), empty: !open.length && !off && !md.length };
  }
  function checkAlerts() {
    if (!state.key) return;
    updateBadge();
    pushSync();
    if (mutedAlerts()) return;
    if (inQuiet(new Date())) return;               // horário de silêncio: nada toca; ao terminar, o que passou vira um aviso só
    var now = new Date(), k = key(now), nowMin = now.getHours() * 60 + now.getMinutes(), d = dueAlerts(now);
    d.fresh.forEach(fireAlert);
    if (d.missed.length) {
      d.missed.forEach(function (a) { alerted[a.id] = 1; markSent(a.id); });
      if (d.missed.length === 1) { var a1 = d.missed[0]; notify('Perdido · ' + a1.t, a1.e.text, a1.id, { actions: true, hidden: 'Compromisso das ' + a1.t + ' passou', data: { id: a1.id } }); }
      else notify('Você tem ' + d.missed.length + ' compromissos que passaram hoje', d.missed.slice(0, 5).map(function (a) { return a.t + ' ' + a.e.text; }).join('\n') + (d.missed.length > 5 ? '\n+' + (d.missed.length - 5) : ''), 'paulus-perdidos|' + k, { hidden: d.missed.length + ' compromissos passaram hoje' });
    }
    if (prefs.daily && !wasSent('resumo|' + k) && nowMin >= minutes(prefs.daily) && nowMin <= minutes(prefs.daily) + 360) {
      markSent('resumo|' + k);
      var dt = dailyText(); if (!dt.empty) notify(dt.title, dt.body + (dt.clima ? '\n' + dt.clima : ''), 'paulus-resumo', { hidden: 'Seu resumo do dia está pronto' });
    }
    if (prefs.eve && !wasSent('noite|' + k) && nowMin >= minutes(prefs.eve) && nowMin <= minutes(prefs.eve) + 180) {
      markSent('noite|' + k);
      var et = eveText(); if (!et.empty) notify(et.title, et.body, 'paulus-noite', { hidden: 'Seu resumo de amanhã está pronto' });
    }
  }

  /* Toque nos botões do aviso (Concluir / +10 min) ou no aviso: o service worker manda para cá. id = "n|AAAA-MM-DD|criada|HH:MM". */
  var pendingAct = null;
  function applyAction(acao, id) {
    var p = String(id || '').split('|');
    id = p.slice(0, 4).join('|');                   // tira o sufixo do aviso extra da hora
    if (p[0] !== 'n' || !/^\d{4}-\d\d-\d\d$/.test(p[1] || '') || !cleanTime(p[3])) return false;
    var k = p[1], list = rows(k), idx = -1;
    list.forEach(function (e, i) { if (idx < 0 && cleanTime(e.time) === p[3] && String(e.createdAt || i) === p[2]) idx = i; });
    if (idx < 0) return true;                       // apagada ou alterada depois do aviso: nada a fazer
    if (acao === 'concluir') toggleDone(k, idx, true);
    else if (acao === 'adiar') { snoozeSet(id, Date.now() + 10 * 60000); status('Aviso adiado por 10 min: ' + list[idx].text, false); }
    return true;
  }
  function drainActions() { if (!pendingAct || !state.key) return; var a = pendingAct; pendingAct = null; applyAction(a.acao, a.id); }
  function receiveAction(acao, id) { pendingAct = { acao: acao, id: id }; if (!state.key) { open(true); return; } drainActions(); }

  /* ---------- janela de configuração dos avisos ---------- */
  var installEvt = null;
  function standalone() { try { return navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches); } catch (_) { return false; } }
  function installHint() {
    var ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
    if (/iPhone|iPad|iPod/.test(ua) && !standalone()) return 'No iPhone/iPad os avisos só funcionam com o Paulus instalado: toque em Compartilhar → "Adicionar à Tela de Início" e abra o Paulus por esse ícone.';
    if (/Android/.test(ua) && !standalone()) return 'No Android, instale o Paulus (menu ⋮ do navegador → "Instalar app") para os avisos e o número no ícone funcionarem melhor.';
    return '';
  }
  function openAvisos() {
    var st = permState();
    var stTxt = { granted: 'Avisos do sistema: ativados neste aparelho.', denied: 'Avisos do sistema: bloqueados pelo navegador. Libere nas configurações do site (cadeado ao lado do endereço); até lá, os avisos aparecem aqui dentro.', 'default': 'Avisos do sistema: ainda não ativados. Sem isso, os avisos aparecem só dentro do Paulus.', 'sem-suporte': 'Este navegador não oferece avisos do sistema; os avisos aparecem dentro do Paulus.' }[st];
    var opts = [[0, 'No horário'], [5, '5 minutos antes'], [15, '15 minutos antes'], [30, '30 minutos antes'], [60, '1 hora antes'], [120, '2 horas antes']].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === prefs.lead ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('');
    var hint = installHint();
    var o = overlay('pa-avisos', '<div class="pa-box"><div class="pa-top" data-grab><div class="pa-grab" aria-hidden="true"><i></i></div><div class="pa-head"><span class="pa-pill">Avisos</span><button type="button" class="pa-x" data-av-x aria-label="Fechar">✕</button></div></div>' +
      '<h3>Avisos da agenda</h3><p class="pa-note" data-av-perm>' + esc(stTxt) + '</p>' + (hint ? '<p class="pa-note pa-hint" data-av-hint>' + esc(hint) + '</p>' : '') +
      '<div class="pa-in"><div class="pa-btns"><button type="button" class="pa-btn primary" data-av-perm-btn' + (st === 'granted' || st === 'sem-suporte' || st === 'denied' ? ' hidden' : '') + '>Ativar avisos do sistema</button>' +
      '<button type="button" class="pa-btn" data-av-install' + (installEvt && !standalone() ? '' : ' hidden') + '>Instalar o Paulus neste aparelho</button></div>' +
      '<label class="pa-f" for="pa-av-lead">Anotações com horário</label><select id="pa-av-lead" data-av-lead>' + opts + '</select>' +
      '<div class="pa-row"><input type="checkbox" id="pa-av-t" data-av-attime' + (prefs.atTime ? ' checked' : '') + '><label for="pa-av-t">Avisar de novo na hora <span class="pa-muted">(quando há antecedência)</span></label></div>' +
      '<div class="pa-row"><input type="checkbox" id="pa-av-e" data-av-eve-on' + (prefs.eve ? ' checked' : '') + '><label for="pa-av-e">Resumo de amanhã, às</label><input type="time" data-av-eve value="' + esc(prefs.eve || '20:00') + '" style="width:auto"></div>' +
      '<div class="pa-row"><input type="checkbox" id="pa-av-q" data-av-quiet-on' + (prefs.quiet ? ' checked' : '') + '><label for="pa-av-q">Silêncio das</label><input type="time" data-av-qfrom value="' + esc(prefs.qFrom) + '" style="width:auto"><span>às</span><input type="time" data-av-qto value="' + esc(prefs.qTo) + '" style="width:auto"></div>' +
      '<div class="pa-row"><input type="checkbox" id="pa-av-d" data-av-daily-on' + (prefs.daily ? ' checked' : '') + '><label for="pa-av-d">Resumo do dia, às</label><input type="time" data-av-daily value="' + esc(prefs.daily || '07:00') + '" style="width:auto"></div>' +
      '<div class="pa-row"><input type="checkbox" id="pa-av-x" data-av-extras' + (prefs.extras !== false ? ' checked' : '') + '><label for="pa-av-x">No resumo do dia, incluir contas, parcela do apartamento e tempo</label></div>' +
      '<div class="pa-row"><input type="checkbox" id="pa-av-c" data-av-contas-on' + (prefs.contas ? ' checked' : '') + '><label for="pa-av-c">Vencimento das despesas, às</label><input type="time" data-av-contas value="' + esc(prefs.contas || '08:00') + '" style="width:auto"></div>' +
      '<div class="pa-row"><input type="checkbox" id="pa-av-m" data-av-mute' + (mutedAlerts() ? ' checked' : '') + '><label for="pa-av-m">Silenciar os avisos hoje</label></div>' +
      '<div class="pa-row"><input type="checkbox" id="pa-av-p" data-av-push' + (prefs.push ? ' checked' : '') + (pushSuporte() ? '' : ' disabled') + '><label for="pa-av-p">Avisar mesmo com o app fechado <span class="pa-muted">(o texto vai cifrado; o servidor só vê a hora)</span></label></div>' +
      '<p class="pa-note" data-av-push-st>' + esc(pushSuporte() ? (prefs.push ? 'Avisos com o app fechado: ligados neste aparelho.' : 'Desligado. Ative para receber avisos até com o app fechado.') : 'Indisponível aqui (precisa do Worker configurado e de um navegador com push).') + '</p>' +
      '<div class="pa-btns"><button type="button" class="pa-btn" data-av-push-teste' + (prefs.push ? '' : ' hidden') + '>Testar com o app fechado (aviso em 10 s)</button></div>' +
      '<div class="pa-row"><input type="checkbox" id="pa-av-h" data-av-hide' + (prefs.hide ? ' checked' : '') + '><label for="pa-av-h">Esconder o texto na tela bloqueada <span class="pa-muted">(mostra só "Compromisso às 14:00")</span></label></div>' +
      '<div class="pa-row"><input type="checkbox" id="pa-av-v" data-av-vib' + (prefs.vib ? ' checked' : '') + '><label for="pa-av-v">Vibrar ao avisar</label></div>' +
      '<p class="pa-muted" style="margin:12px 0 0">Os avisos saem com o Paulus aberto ou em segundo plano, enquanto o celular o mantiver ativo. No Android, para não perder avisos: Configurações → Apps → Paulus → Bateria → "Sem restrições". Com o app fechado, só saem avisos se você ligar "Avisar mesmo com o app fechado"; senão, ao abrir, o Paulus avisa o que passou. No aviso, use <b>Concluir</b> ou <b>+10 min</b> sem abrir o app.</p>' +
      '<div class="pa-pair" style="margin-top:12px"><button type="button" class="pa-btn" data-av-test>Enviar aviso de teste</button><button type="button" class="pa-btn" data-av-close>Fechar</button></div></div></div>', 'Avisos da agenda');
    var g = function (s) { return o.querySelector(s); };
    var fechar = function () { o.classList.remove('on'); };
    var salvar = function () {
      prefs.lead = +g('[data-av-lead]').value; prefs.daily = g('[data-av-daily-on]').checked && /^\d\d:\d\d$/.test(g('[data-av-daily]').value) ? g('[data-av-daily]').value : '';
      prefs.mute = g('[data-av-mute]').checked ? key(new Date()) : ''; prefs.hide = g('[data-av-hide]').checked; prefs.vib = g('[data-av-vib]').checked; prefs.atTime = g('[data-av-attime]').checked; prefs.extras = g('[data-av-extras]').checked;
      prefs.contas = g('[data-av-contas-on]').checked && /^\d\d:\d\d$/.test(g('[data-av-contas]').value) ? g('[data-av-contas]').value : '';
      prefs.eve = g('[data-av-eve-on]').checked && /^\d\d:\d\d$/.test(g('[data-av-eve]').value) ? g('[data-av-eve]').value : '';
      prefs.quiet = g('[data-av-quiet-on]').checked && /^\d\d:\d\d$/.test(g('[data-av-qfrom]').value) && /^\d\d:\d\d$/.test(g('[data-av-qto]').value); if (/^\d\d:\d\d$/.test(g('[data-av-qfrom]').value)) prefs.qFrom = g('[data-av-qfrom]').value; if (/^\d\d:\d\d$/.test(g('[data-av-qto]').value)) prefs.qTo = g('[data-av-qto]').value;
      savePrefs(); pushSync();
    };
    g('[data-av-x]').onclick = g('[data-av-close]').onclick = function () { salvar(); fechar(); };
    o.onclick = function (e) { if (e.target === o) { salvar(); fechar(); } };
    o.onkeydown = function (e) { if (e.key === 'Escape') { salvar(); fechar(); } };
    ['[data-av-lead]', '[data-av-daily-on]', '[data-av-daily]', '[data-av-extras]', '[data-av-mute]', '[data-av-hide]', '[data-av-vib]', '[data-av-attime]', '[data-av-eve-on]', '[data-av-eve]', '[data-av-contas-on]', '[data-av-contas]', '[data-av-quiet-on]', '[data-av-qfrom]', '[data-av-qto]'].forEach(function (s) { g(s).onchange = salvar; });
    swipeDown(o.querySelector('.pa-box'), o.querySelector('[data-grab]'), function () { salvar(); fechar(); });
    var pst = g('[data-av-push-st]'), ptb = g('[data-av-push-teste]'), pck = g('[data-av-push]');
    pck.onchange = function () {
      pck.disabled = true;
      if (pck.checked) {
        pst.textContent = 'Ativando…';
        pushLigar().then(function () { prefs.push = true; var novoResumo = !prefs.daily && !prefs.manha; if (novoResumo) { prefs.daily = '07:00'; g('[data-av-daily-on]').checked = true; g('[data-av-daily]').value = '07:00'; } prefs.manha = true; savePrefs(); pst.textContent = 'Avisos com o app fechado: ligados neste aparelho.' + (novoResumo ? ' O resumo da manhã (agenda, contas, parcela e tempo) chega às 07:00; mude o horário em "Resumo do dia".' : ''); ptb.hidden = false; pushSync(); }, function (e) { pck.checked = false; prefs.push = false; savePrefs(); pst.textContent = (e && e.message) || 'Não consegui ativar.'; }).then(function () { pck.disabled = false; });
      } else {
        prefs.push = false; savePrefs(); ptb.hidden = true;
        pushDesligar().then(function () { pst.textContent = 'Desligado.'; pck.disabled = false; });
      }
    };
    ptb.onclick = function () { pst.textContent = 'Enviando… feche o Paulus agora: o aviso chega em 10 s.'; pushTeste().then(function () { /* aguardando */ }, function (e) { pst.textContent = (e && e.message) || 'Falhou.'; }); };
    var pb = g('[data-av-perm-btn]');
    pb.onclick = function () {
      Notification.requestPermission().then(function (p) {
        g('[data-av-perm]').textContent = p === 'granted' ? 'Avisos do sistema: ativados neste aparelho.' : 'Permissão não concedida; os avisos aparecem dentro do Paulus.';
        pb.hidden = true;
      });
    };
    var ib = g('[data-av-install]');
    ib.onclick = function () { if (!installEvt) return; var ev = installEvt; installEvt = null; ib.hidden = true; try { ev.prompt(); } catch (_) { /* sem instalação */ } };
    g('[data-av-test]').onclick = function () { salvar(); notify('Agenda Paulus', 'Aviso de teste: está funcionando. Veja os botões Concluir e +10 min.', 'paulus-teste', { forceSystem: true, actions: true, hidden: 'Aviso de teste' }).then(function (r) { g('[data-av-perm]').textContent = r === 'sistema' ? 'Aviso de teste enviado pelo sistema. Se não apareceu, confira as notificações do aparelho.' : 'Aviso de teste mostrado dentro do Paulus (o sistema não está liberado).'; }); };
    o.classList.add('on'); g('[data-av-x]').focus();
  }
  // Arrastar a alça (ou o topo) de uma janela para baixo fecha — gesto comum nas janelas de baixo do celular.
  function swipeDown(box, grab, close) {
    if (!box || !grab) return;
    var y0 = null, dy = 0;
    grab.addEventListener('touchstart', function (e) { y0 = e.touches[0].clientY; dy = 0; box.style.transition = 'none'; }, { passive: true });
    grab.addEventListener('touchmove', function (e) { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); box.style.transform = 'translateY(' + dy + 'px)'; }, { passive: true });
    grab.addEventListener('touchend', function () { if (y0 == null) return; var d = dy; y0 = null; box.style.transition = ''; box.style.transform = ''; if (d > 90) close(); });
  }

  /* ---------- cartão de abertura (igual ao do Argo: relógio, resumo da semana, estado da sincronização) ---------- */
  var gShownAt = 0, gSlow = 0, gClock = 0, gFocus = null, gFirst = false;
  function mutedToday() { return lsGet(MUDO) === key(new Date()); }
  function lateCount() { return lateList().length; }
  function weekSummary() {
    var now = new Date(), tk = key(now);
    var days = weekDates(now).map(function (d) {
      var k = key(d), all = rows(k);
      return { k: k, d: d, o: official(k), md: mds()[k] || [], open: all.filter(function (e) { return !e.done; }), done: all.filter(function (e) { return e.done; }).length, isToday: k === tk, past: k < tk };
    });
    return { tk: tk, days: days, late: lateCount() };
  }
  function nextMilestone(from) {
    for (var i = 1; i <= 120; i++) {
      var d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i, 12), k = key(d);
      if (official(k)) return { d: d, days: i, text: officialName(k) };
      var m = mds()[k]; if (m && m.length) return { d: d, days: i, text: 'MDS: ' + mdsText(m[0]) };
    }
    return null;
  }
  function whenWord(n) { return n === 1 ? 'amanhã' : 'em ' + n + ' dias'; }
  function greetWord() { var h = new Date().getHours(); return h < 5 ? 'Boa madrugada' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; }
  function introSeen() { return lsGet(VISTO) === '1'; }
  function headline() {
    var w = greetWord();
    if (!introSeen()) return w + '! Eu sou o Paulus';
    var s = weekSummary(), td = s.days.filter(function (d) { return d.isToday; })[0], off = officialName(td.k);
    if (off) return w + '! Hoje: ' + off;
    if (td.open.length) return w + '! Hoje: ' + td.open.length + (td.open.length === 1 ? ' anotação' : ' anotações');
    if (s.late) return w + '! ' + s.late + (s.late === 1 ? ' pendência atrasada' : ' pendências atrasadas');
    return w + '! Eu sou o Paulus';
  }
  function syncInfo() {
    if (!state.code) return { k: 'none', t: 'Sincronização ainda não configurada neste aparelho.' };
    if (!state.key) return { k: 'locked', t: 'Agenda trancada — desbloqueie com a senha da equipe para ler e sincronizar as anotações.' };
    if (navigator.onLine === false) return { k: 'error', t: 'Você está offline — a sincronização volta assim que a internet voltar.' };
    if (state.sync === 'error') return { k: 'error', t: state.msg || 'Sem conexão com a sincronização. Confira a internet.' };
    if (state.sync === 'ok' && state.lastSync) return { k: 'ok', t: 'Sincronizado às ' + pad(state.lastSync.getHours()) + ':' + pad(state.lastSync.getMinutes()) + ' · anotações em dia' };
    if (Date.now() - gShownAt > 8000) return { k: 'slow', t: 'A sincronização está demorando — verifique a internet.' };
    return { k: 'connecting', t: 'Sincronizando anotações…' };
  }
  function clockSvg() {
    var t = '';
    for (var i = 0; i < 60; i++) { var big = i % 5 === 0, a = i * 6 * Math.PI / 180, r1 = big ? 84 : 89, r2 = 94; t += '<line x1="' + (100 + Math.sin(a) * r1).toFixed(1) + '" y1="' + (100 - Math.cos(a) * r1).toFixed(1) + '" x2="' + (100 + Math.sin(a) * r2).toFixed(1) + '" y2="' + (100 - Math.cos(a) * r2).toFixed(1) + '" stroke="#37e6ff" stroke-opacity="' + (big ? '.9' : '.35') + '" stroke-width="' + (big ? 2 : 1) + '"/>'; }
    return '<svg class="pa-clock" viewBox="0 0 200 200" role="img" aria-label="Relógio"><circle cx="100" cy="100" r="97" fill="#03111a" stroke="#37e6ff" stroke-opacity=".5"/>' + t +
      '<text x="100" y="140" text-anchor="middle" fill="#7fb7c4" font-family="ui-monospace,Menlo,Consolas,monospace" font-size="10" letter-spacing="2">PAULUS</text>' +
      '<line data-h x1="100" y1="100" x2="100" y2="58" stroke="#d6f7ff" stroke-width="5" stroke-linecap="round"/><line data-m x1="100" y1="100" x2="100" y2="38" stroke="#8ff4ff" stroke-width="3.5" stroke-linecap="round"/><line data-s x1="100" y1="112" x2="100" y2="30" stroke="#ff6b5e" stroke-width="1.5" stroke-linecap="round"/><circle cx="100" cy="100" r="4.5" fill="#37e6ff"/></svg>';
  }
  function tickClock(box) {
    var h = box.querySelector('[data-h]'), m = box.querySelector('[data-m]'), s = box.querySelector('[data-s]'); if (!h) return;
    var n = new Date(), sec = n.getSeconds(), min = n.getMinutes() + sec / 60, hr = (n.getHours() % 12) + min / 60;
    h.setAttribute('transform', 'rotate(' + (hr * 30).toFixed(1) + ' 100 100)'); m.setAttribute('transform', 'rotate(' + (min * 6).toFixed(1) + ' 100 100)'); s.setAttribute('transform', 'rotate(' + (sec * 6) + ' 100 100)');
  }
  function weekHtml() {
    var s = weekSummary(), tk = s.tk, total = 0;
    var strip = s.days.map(function (d) {
      var n = d.open.length; total += n;
      var badge = n ? '<span class="pa-n' + (d.past ? ' late' : '') + '">' + n + '</span>' : d.done ? '<span class="pa-n ok" aria-hidden="true">✓</span>' : '<span class="pa-n none" aria-hidden="true">0</span>';
      var lbl = WEEK[d.d.getDay()] + ' ' + d.d.getDate() + (d.o ? ', ' + officialName(d.k) : '') + (n ? ', ' + n + (n === 1 ? ' pendente' : ' pendentes') : d.done ? ', tudo concluído' : ', nada marcado');
      return '<button type="button" class="pa-day' + (d.isToday ? ' is-today' : '') + (d.past ? ' is-past' : '') + (d.d.getDay() === 0 || d.d.getDay() === 6 ? ' is-wknd' : '') + '" data-d="' + d.k + '" aria-label="' + esc(lbl) + '"><small>' + WEEK[d.d.getDay()] + '</small><b>' + d.d.getDate() + '</b>' + badge + (d.o ? '<i class="pa-k"></i>' : d.md.length ? '<i class="pa-k md"></i>' : '') + '</button>';
    }).join('');
    var td = s.days.filter(function (d) { return d.isToday; })[0];
    var h = '<div class="pa-wk-head"><span>Resumo da semana</span>' + (total ? '<span class="pa-count">' + total + (total === 1 ? ' item' : ' itens') + '</span>' : '') + '</div><div class="pa-strip" role="group" aria-label="Dias desta semana">' + strip + '</div>';
    var lines = '';
    if (td.o) lines += '<span class="pa-chip">' + esc(officialName(td.k)) + '</span>';
    td.md.slice(0, 2).forEach(function (it) { lines += '<span class="pa-chip md">' + esc(mdsCat(it) + ': ' + mdsText(it)) + '</span>'; });
    order(td.open).slice(0, 4).forEach(function (i) { var e = td.open[i], c = cleanCat(e.cat); var ri = rows(td.k).indexOf(e); lines += '<div class="pa-line"' + (c ? ' style="--cat:' + CATS[c].color + '"' : '') + '><i></i>' + (cleanTime(e.time) ? '<time>' + esc(e.time) + '</time>' : '') + '<span>' + esc(e.text) + '</span>' + (ri >= 0 && state.key ? '<button type="button" class="pa-ck" data-ck="' + ri + '" aria-label="Concluir: ' + esc(e.text) + '" title="Concluir">✓</button>' : '') + '</div>'; });
    if (td.open.length > 4) lines += '<div class="pa-muted">+ ' + (td.open.length - 4) + ' na agenda</div>';
    var all = td.open.length + td.done;
    if (all) lines += '<div class="pa-prog" role="img" aria-label="' + td.done + ' de ' + all + ' concluídas"><span><i style="width:' + Math.round(td.done / all * 100) + '%"></i></span>' + td.done + ' de ' + all + '</div>';
    if (!state.key) lines += '<div class="pa-muted">As anotações estão trancadas; só as datas oficiais aparecem.</div>';
    h += '<div class="pa-today"><span class="pa-tag">Hoje</span>' + (lines || '<div class="pa-muted">nada marcado</div>') + '</div>';
    if (s.late) h += '<button type="button" class="pa-late" data-late><span>⚠ ' + s.late + (s.late === 1 ? ' anotação atrasada' : ' anotações atrasadas') + '</span><span>Ver pendências ›</span></button>';
    if (s.late && state.key) {
      var ll = lateList().slice(0, 3);
      h += ll.map(function (o) { return '<div class="pa-line pa-atr"><i style="background:#ff6b5e"></i><time>' + esc(dlabel(day(o.k))) + '</time><span>' + esc(o.e.text) + '</span><button type="button" class="pa-ck" data-ckl="' + o.k + '|' + o.i + '" aria-label="Concluir atrasada: ' + esc(o.e.text) + '" title="Concluir">✓</button></div>'; }).join('');
      h += '<button type="button" class="pa-btn pa-mv" data-late-move>' + (s.late > 3 ? '+ ' + (s.late - 3) + ' atrasadas · ' : '') + 'Mover atrasadas para hoje</button>';
    }
    var rest = s.days.filter(function (d) { return d.k > tk && (d.open.length || d.o || d.md.length); });
    if (rest.length) {
      h += '<div class="pa-lbl">Próximos dias</div><ul class="pa-list">' + rest.slice(0, 4).map(function (d) {
        var n = Math.round((d.d - day(tk)) / 86400000), c = '';
        if (d.o) c += '<span class="pa-chip">' + esc(officialName(d.k)) + '</span>';
        if (d.md[0]) c += '<span class="pa-chip md">' + esc('MDS: ' + mdsText(d.md[0])) + '</span>';
        if (d.open[0]) c += '<div>' + esc(d.open[0].text) + (d.open.length > 1 ? ' <span class="pa-muted">+' + (d.open.length - 1) + '</span>' : '') + '</div>';
        return '<li><span class="pa-wd">' + (n === 1 ? 'Amanhã' : WEEK[d.d.getDay()] + ' ' + dlabel(d.d)) + '</span><div>' + c + '</div></li>';
      }).join('') + '</ul>';
    } else {
      var nx = nextMilestone(new Date());
      if (nx) h += '<div class="pa-lbl">Próximo marco</div><ul class="pa-list"><li><span class="pa-wd">' + WEEK[nx.d.getDay()] + ' ' + dlabel(nx.d) + '</span><div><span class="pa-chip">' + esc(nx.text) + '</span> <span class="pa-muted">' + whenWord(nx.days) + '</span></div></li></ul>';
      else if (!total) h += '<div class="pa-muted">Nada marcado para esta semana.</div>';
    }
    return h;
  }
  // Contas (aba Despesas) que vencem hoje/amanhã ou já passaram e o tempo do dia, para o cartão de abertura. Sem valores; tudo opcional (sem Despesas ou sem previsão, some).
  function contasCartao() {
    try {
      var DP = window.PaulusDespesas; if (!DP || !DP.proximosDias || !DP.estado) return null;
      var hoje = new Date(), e = DP.estado(), breve = DP.proximosDias(e, hoje, 2).itens, atras = DP.atrasadasGeral ? DP.atrasadasGeral(e, hoje).length : 0;
      if (!breve.length && !atras) return null;
      return { breve: breve.map(function (x) { return { nome: x.conta.nome, falta: x.falta }; }), atras: atras };
    } catch (_) { return null; }
  }
  function tempoCartao() {
    try { var C = window.PaulusClima; if (!C || !C.atual) return ''; var a = C.atual(); return a && a.dados && C.resumo ? C.resumo(a.dados, a.nome) : ''; } catch (_) { return ''; }
  }
  function lembretesHoje() {                                                                                   // lembretes do chat ("me lembre às 15h de ...") ainda por vir hoje
    try {
      var L = window.PaulusLembretes; if (!L || !L.pendentes) return [];
      var n = new Date(), fim = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1).getTime();
      return L.pendentes().filter(function (l) { return l.quando > n.getTime() && l.quando < fim; }).sort(function (a, b) { return a.quando - b.quando; }).slice(0, 3)
        .map(function (l) { var d = new Date(l.quando); return { hora: pad(d.getHours()) + ':' + pad(d.getMinutes()), texto: String(l.texto || '') }; });
    } catch (_) { return []; }
  }
  function extrasHtml() {
    var h = '', c = contasCartao(), t = tempoCartao();
    if (c) {
      var l = c.breve.map(function (x) { return '<span class="pa-chip md">' + esc(x.nome) + ' · ' + (x.falta === 0 ? 'vence hoje' : 'vence amanhã') + '</span>'; }).join(' ');
      if (c.atras) l += (l ? ' ' : '') + '<span class="pa-chip late">' + c.atras + (c.atras === 1 ? ' conta em atraso' : ' contas em atraso') + '</span>';
      h += '<div class="pa-today pa-extra"><span class="pa-tag">Contas</span><div>' + l + '</div></div>';
    }
    var lb = lembretesHoje();
    if (lb.length) h += '<div class="pa-today pa-extra"><span class="pa-tag">Lembretes</span><div>' + lb.map(function (l) { return '<span class="pa-chip md">' + esc(l.hora + ' · ' + (l.texto.length > 40 ? l.texto.slice(0, 39) + '…' : l.texto)) + '</span>'; }).join(' ') + '</div></div>';
    if (t) h += '<div class="pa-today pa-extra"><span class="pa-tag">Tempo</span><div class="pa-muted">' + esc(t) + '</div></div>';
    return h;
  }
  // Frase de abertura: na primeira vez apresenta o painel; depois diz o que pede atenção agora.
  function introTexto(first) {
    if (first) return 'Sou seu painel de apoio: a agenda da semana, as anotações sincronizadas com o Argo e os avisos nos horários que você marcar — tudo cifrado no aparelho.';
    if (!state.key) return 'A agenda está trancada: desbloqueie para ver suas anotações.';
    var s = weekSummary(), td = s.days.filter(function (d) { return d.isToday; })[0], c = contasCartao(), p = [];
    var agora = pad(new Date().getHours()) + ':' + pad(new Date().getMinutes());
    var prox = td.open.filter(function (e) { return cleanTime(e.time) && e.time >= agora; }).sort(function (a, b) { return a.time < b.time ? -1 : 1; })[0];
    if (prox) p.push('próxima às ' + prox.time + ': ' + (prox.text.length > 30 ? prox.text.slice(0, 29) + '…' : prox.text));
    if (td.open.length) p.push(td.open.length + (td.open.length === 1 ? ' anotação aberta hoje' : ' anotações abertas hoje'));
    if (s.late) p.push(s.late + (s.late === 1 ? ' atrasada' : ' atrasadas'));
    if (c && c.breve.length) p.push(c.breve.length + (c.breve.length === 1 ? ' conta vence' : ' contas vencem') + ' até amanhã');
    if (!p.length) return 'Nada pendente para hoje. Bom trabalho!';
    return p.join(' · ') + '.';
  }
  function refreshGreeting() {
    var o = document.getElementById('pa-saudacao'); if (!o || !o.classList.contains('on')) return;
    var w = o.querySelector('[data-g-week]'); if (w) w.innerHTML = weekHtml();
    var ex = o.querySelector('[data-g-extra]'); if (ex) ex.innerHTML = extrasHtml();
    var it = o.querySelector('[data-g-intro]'); if (it && !gFirst) it.textContent = introTexto(false);
    var si = syncInfo(), row = o.querySelector('[data-g-sync]'); row.dataset.s = si.k; row.querySelector('.tx').textContent = si.t;
    o.querySelector('[data-g-yes]').textContent = !state.key ? 'Desbloquear agenda' : state.code ? 'Ver agenda e sincronização' : 'Configurar sincronização';
  }
  function dismissGreeting() {
    var o = document.getElementById('pa-saudacao'); if (!o) return;
    var c = o.querySelector('[data-g-mute]');
    if (c) lsSet(MUDO, c.checked ? key(new Date()) : null);
    clearTimeout(gSlow); clearInterval(gClock); o.classList.remove('on');
    if (gFocus && gFocus.focus) { try { gFocus.focus(); } catch (_) { /* sem foco */ } }
  }
  function greeting() {
    var first = !introSeen(); gFirst = first;
    var o = overlay('pa-saudacao', '<div class="pa-box" tabindex="-1"><div class="pa-top" data-grab><div class="pa-grab" aria-hidden="true"><i></i></div><div class="pa-head"><span class="pa-pill">🔔 Notificação</span><button type="button" class="pa-x" data-g-x aria-label="Fechar notificação">✕</button></div></div>' +
      '<div class="pa-in">' + clockSvg() + '<p class="pa-date" data-g-date></p><h2 class="pa-title" data-g-title></h2><p class="pa-intro" data-g-intro></p>' +
      '<div data-g-week></div><div data-g-extra></div>' +
      '<div class="pa-sync" data-g-sync data-s="none" role="status" aria-live="polite"><span class="d" aria-hidden="true"></span><span class="tx"></span><button type="button" class="pa-btn pa-retry" data-g-retry>Tentar de novo</button></div>' +
      '<div class="pa-btns"><button type="button" class="pa-btn primary" data-g-yes>Ver agenda e sincronização</button>' +
      '<div class="pa-pair"><button type="button" class="pa-btn" data-g-note>＋ Anotar para hoje</button><button type="button" class="pa-btn" data-g-av>Avisos…</button></div>' +
      '<button type="button" class="pa-btn" data-g-no>Agora não</button></div>' +
      '<label class="pa-mute"><input type="checkbox" data-g-mute><span>Não mostrar de novo hoje</span></label></div></div>', 'Notificação de abertura da agenda');
    var g = function (s) { return o.querySelector(s); };
    var d = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    g('[data-g-date]').textContent = d.charAt(0).toUpperCase() + d.slice(1);
    g('[data-g-title]').textContent = headline();
    g('[data-g-intro]').textContent = introTexto(first);
    if (first) lsSet(VISTO, '1');
    gFocus = document.activeElement;
    gShownAt = Date.now(); o.classList.add('on'); refreshGreeting();
    tickClock(o); clearInterval(gClock); gClock = setInterval(function () { tickClock(o); }, 1000);
    // Código salvo e agenda aberta: conecta agora, em segundo plano, para o resumo já sair com as anotações dos outros aparelhos.
    if (state.code && state.key && !state.unsub && state.sync !== 'connecting') connect(false);
    clearTimeout(gSlow); gSlow = setTimeout(refreshGreeting, 8100);
    g('[data-g-x]').onclick = g('[data-g-no]').onclick = dismissGreeting;
    o.onclick = function (e) {
      if (e.target === o) { dismissGreeting(); return; }
      var ckl = e.target.closest('[data-ckl]'), mv = e.target.closest('[data-late-move]');
      if (ckl) { var pp = ckl.dataset.ckl.split('|'); toggleDone(pp[0], parseInt(pp[1], 10), true); setTimeout(refreshGreeting, 60); return; }
      if (mv) { rescheduleLate(); setTimeout(refreshGreeting, 120); return; }
      var ck = e.target.closest('[data-ck]');
      if (ck) { toggleDone(key(new Date()), parseInt(ck.dataset.ck, 10), true); setTimeout(refreshGreeting, 60); return; }
      var late = e.target.closest('[data-late]'), dia = e.target.closest('[data-d]');
      if (late) { dismissGreeting(); tab = 'pending'; open(true); }
      else if (dia) { var k = dia.dataset.d; dismissGreeting(); open(true); if (state.key) goto(day(k)); }
    };
    o.onkeydown = function (e) { if (e.key === 'Escape') dismissGreeting(); };
    g('[data-g-yes]').onclick = function () { dismissGreeting(); open(true); if (state.key && !state.code) showSetup(); };
    g('[data-g-note]').onclick = function () { dismissGreeting(); open(true); if (state.key) { var i = q('[data-entry]'); if (i) i.focus(); } };
    g('[data-g-av]').onclick = function () { dismissGreeting(); openAvisos(); };
    g('[data-g-retry]').onclick = function () {
      var b = g('[data-g-retry]'); if (!state.code || !state.key) { dismissGreeting(); open(true); return; }
      b.disabled = true; b.textContent = 'Tentando…'; gShownAt = Date.now(); connect(true); refreshGreeting();
      clearTimeout(gSlow); gSlow = setTimeout(refreshGreeting, 8100);
      setTimeout(function () { b.disabled = false; b.textContent = 'Tentar de novo'; }, 2500);
    };
    swipeDown(g('.pa-box'), g('[data-grab]'), dismissGreeting);
    g('.pa-box').focus({ preventScroll: true });
  }

  function init() {
    state.code = lsGet(CODE) || ''; loadView(); loadPrefs();
    applyZoom(); try { new MutationObserver(applyZoom).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tam'] }); } catch (_) { /* sem observador */ }
    // Toque num botão do aviso com o app fechado: o service worker abre o Paulus com #agenda!acao=concluir&id=...
    var ma = /^#agenda!acao=(concluir|adiar)&id=(.+)$/.exec(location.hash || '');
    if (ma) { try { pendingAct = { acao: ma[1], id: decodeURIComponent(ma[2]) }; } catch (_) { pendingAct = null; } }
    if (keyRestore()) {
      if (loadLocal()) { if (state.code) connect(false); drainActions(); } else { state.key = null; }
    }
    setInterval(retomar, 15000);
    // Renova a assinatura do push se o navegador a trocou (sem pedir permissão de novo).
    if (prefs.push) setTimeout(function () { try { if (pushSuporte() && Notification.permission === 'granted') pushLigar().catch(function () { /* tenta na próxima abertura */ }); } catch (_) { /* ok */ } }, 6000);
    // O celular congela o app em segundo plano: ao voltar à tela (ou ao ligar a tela), confere na hora o que venceu.
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') { retomar(); updateBadge(); } });
    window.addEventListener('pageshow', retomar); window.addEventListener('focus', retomar);
    window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvt = e; });
    window.addEventListener('appinstalled', function () { installEvt = null; });
    // Internet de volta: reconecta sozinho se a sincronização tinha caído; o cartão de abertura acompanha.
    window.addEventListener('online', function () { if (state.code && state.key && state.sync === 'error') connect(true); refreshGreeting(); });
    window.addEventListener('offline', refreshGreeting);
    // Toque num aviso do sistema: o service worker pede para abrir a agenda ou aplicar o botão (Concluir / +10 min).
    if ('serviceWorker' in navigator) {
      try {
        navigator.serviceWorker.addEventListener('message', function (e) {
          var d = e.data || {};
          if (d.paulusAgenda === 'abrir') open(true);
          else if (d.paulusAgenda === 'acao' && /^(concluir|adiar)$/.test(d.acao)) receiveAction(d.acao, String(d.id || ''));
        });
      } catch (_) { /* sem service worker */ }
    }
    if (ma) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (_) { /* ok */ }
      if (!state.key) setTimeout(function () { open(true); }, 400);
      checkAlerts(); return;
    }
    if (/^#agenda(-nova)?$/.test(location.hash)) { var nova = location.hash === '#agenda-nova'; setTimeout(function () { open(true); if (nova && state.key) openSheet(true); }, 400); checkAlerts(); return; }
    // Cartão de abertura (como no Argo), a menos que a pessoa tenha pedido para não mostrar hoje.
    if (!mutedToday()) setTimeout(greeting, 900);
    checkAlerts();
  }
  // Para o painel Hoje e a busca global: cópia rasa das anotações abertas (null com a agenda bloqueada) e atalho para um dia.
  function allDays() { if (!state.key) return null; var o = {}; Object.keys(state.days).forEach(function (k) { o[k] = state.days[k]; }); return o; }
  function goTo(k) {
    if (typeof k !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(k)) return;
    open(true); chosen = day(k); month = new Date(chosen.getFullYear(), chosen.getMonth(), 1, 12); if (ui) render();
  }
  // Gravação pedida pelo chat (já confirmada na conversa). Passa pelo mesmo caminho da caixa da agenda: local na hora, depois nuvem.
  function marcar(p) {
    if (!state.key) return Promise.resolve({ ok: false, msg: 'A agenda está bloqueada: abra a Agenda, informe a senha e peça de novo.' });
    if (!p || !/^\d{4}-\d{2}-\d{2}$/.test(p.k) || !String(p.texto || '').trim()) return Promise.resolve({ ok: false, msg: 'Faltou a data ou o texto do compromisso.' });
    if (state.sync === 'connecting') return Promise.resolve({ ok: false, msg: 'A agenda ainda está sincronizando. Tente de novo em alguns segundos.' });
    var id = Date.now(), e = { text: String(p.texto).trim().slice(0, MAX_TEXTO), time: cleanTime(p.hora || ''), cat: cleanCat(p.cat || ''), done: false, createdAt: id };
    if (p.rec) e.series = 's' + id.toString(36);
    var dias = p.rec ? datasRepeticao(p) : [p.k];
    var ups = dias.filter(function (k) { return !state.locked[k]; }).map(function (k) { return { k: k, entries: rows(k).concat([Object.assign({}, e)]) }; });
    if (!ups.length) return Promise.resolve({ ok: false, msg: 'Não consegui salvar: esse dia tem anotações cifradas com outra senha.' });
    return commit(ups, 'Anotação salva.').then(function (ok) {
      updateBadge();
      return ok ? { ok: true, id: id, total: ups.length } : { ok: false, msg: 'Não consegui salvar: esse dia tem anotações cifradas com outra senha.' };
    });
  }
  function datasRepeticao(p) { return recurDates(p.rec, day(p.k)).map(key); }
  // Desfaz o que o chat gravou: todas as anotações com o mesmo identificador (uma, ou a repetição inteira).
  function desmarcar(k, id) {
    var ups = Object.keys(state.days).map(function (d) { return { k: d, entries: rows(d).filter(function (e) { return e.createdAt !== id; }) }; })
      .filter(function (u) { return u.entries.length !== rows(u.k).length; });
    if (!state.key || !ups.length) return Promise.resolve(false);
    return commit(ups, 'Anotação removida.').then(function (ok) { updateBadge(); return ok; });
  }
  window.PaulusAgenda = {
    marcar: marcar, desmarcar: desmarcar, datasRepeticao: datasRepeticao,
    sync: function () { var ok = state.sync === 'ok'; return { estado: state.sync, quando: state.lastSync, texto: ok ? 'sincronizada' + (state.lastSync ? ' às ' + pad(state.lastSync.getHours()) + ':' + pad(state.lastSync.getMinutes()) : '') : state.sync === 'connecting' ? 'conectando' : state.sync === 'error' ? 'com erro' : state.code ? 'desconectada' : 'só neste aparelho' }; },
    abrir: open, init: init, avisosMudaram: function () { contasMes = {}; if (ui) render(); return pushSync(); }, saudacao: greeting, avisos: openAvisos, dias: allDays, irPara: goTo,
    // Ganchos para teste e para o resto do Paulus (somente leitura).
    _teste: { introTexto: introTexto, extrasHtml: extrasHtml, MAX_TEXTO: MAX_TEXTO, checkAlerts: checkAlerts, dueAlerts: dueAlerts, applyAction: applyAction, quickSet: quickSet, snoozed: snoozed, snoozeSet: snoozeSet, alertId: alertId, weekSummary: weekSummary, dailyText: dailyText, eveText: eveText, inQuiet: inQuiet, pushItens: pushItens, pushAjusta: pushAjusta, notify: notify, prefs: function () { return prefs; }, derive: derive, enc: enc, dec: dec, parseQuick: parseQuick, relDay: relDay, addDays: addDays, dotsHtml: dotsHtml, caixaContas: caixaContas, contasDoDia: contasDoDia, progressHtml: progressHtml, groupedHtml: groupedHtml, planMove: planMove, cellHtml: cellHtml, setView: function (v) { Object.assign(view, v); }, setDays: function (d) { state.days = d; }, days: function () { return state.days; }, computeYear: computeYear, easter: easter, setKey: function (k) { state.key = k; } },
    pendencias: function (k) { return rows(k || key(new Date())).filter(function (e) { return !e.done; }).map(function (e) { return { texto: e.text, hora: e.time || '', tipo: e.cat || '' }; }); }
  };
})();

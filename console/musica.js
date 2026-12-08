/* Paulus — Música: reprodutor de MP3 no estilo iTunes (botão #mu no cabeçalho).
 *
 * Biblioteca com busca e ordenação por coluna, Artistas e Álbuns com capa, playlists (arraste uma música para a playlist),
 * fila ("Tocando agora"), aleatório e repetir, visualizador opcional e controles na tela de bloqueio (Media Session).
 * Tudo no aparelho e SEM copiar as músicas: o navegador guarda só as tags (título, artista, álbum, capa pequena) e uma referência ao arquivo;
 * o áudio é lido direto do celular na hora de tocar. Onde o navegador permite (Chrome/Edge: showOpenFilePicker e showDirectoryPicker) a referência
 * sobrevive ao fechar o app (pede só uma permissão); nos demais, toque em "Reconectar" e escolha os arquivos de novo (casa por nome e tamanho).
 * As tags são lidas do ID3 do próprio MP3. Nada passa pelo Worker, pela IA nem pela rede. Sem innerHTML: todo texto entra por textContent. ES5 de propósito. Celular e tablet: tela "Tocando agora" em tela cheia (capa grande, gestos de deslizar), mini-barra flutuante com o painel fechado, velocidade 0,75× a 2×,
 * fila editável, continua de onde parou ao reabrir o app e layout próprio para celular (retrato e paisagem). Veja docs/MUSICA.md. */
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

  var CHAVE = 'paulus_musica_v1';
  var CHAVE_SESSAO = 'paulus_musica_sessao_v1';   // fila, faixa e posição: o app reabre no ponto onde parou
  var BD = 'paulus_musica';
  var MAX_TAG = 24 * 1024 * 1024;   // tag ID3 maior que isso é ignorada (capa gigante ou arquivo estranho)

  // ================================================================ texto e tempo (puros)
  var COM_MOUSE = true; try { COM_MOUSE = typeof matchMedia === 'undefined' || matchMedia('(hover:hover) and (pointer:fine)').matches; } catch (e) { /* ok */ }
  function z(n) { return (n < 10 ? '0' : '') + n; }
  function simples(t) {
    t = String(t == null ? '' : t).toLowerCase();
    try { t = t.normalize('NFD').replace(/[̀-ͯ]/g, ''); } catch (e) { /* sem normalize */ }
    return t.replace(/\s+/g, ' ').trim();
  }
  function tempo(s) {
    s = Math.round(+s);
    if (!isFinite(s) || s < 0) return '--:--';
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return h ? h + ':' + z(m) + ':' + z(x) : m + ':' + z(x);
  }
  function tempoLongo(s) {
    s = Math.round(+s) || 0;
    var h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
    if (m === 60) { h++; m = 0; }
    if (!h) return Math.max(m, s > 0 ? 1 : 0) + ' min';
    return h + ' h' + (m ? ' ' + m + ' min' : '');
  }
  function tamanho(b) {
    b = +b || 0;
    if (b < 1024 * 1024) return Math.max(1, Math.round(b / 1024)) + ' KB';
    if (b < 1024 * 1024 * 1024) return (b / 1048576).toFixed(b < 10485760 ? 1 : 0).replace('.', ',') + ' MB';
    return (b / 1073741824).toFixed(1).replace('.', ',') + ' GB';
  }
  function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }

  // "01 - Artista - Título.mp3" -> { n: 1, artista: 'Artista', titulo: 'Título' }. Só entra quando o MP3 não traz tag.
  function nomeDoArquivo(nome) {
    var t = String(nome || '').replace(/^.*[\\/]/, '').replace(/\.[A-Za-z0-9]{2,5}$/, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
    var n = 0, m = /^(\d{1,3})\s*[-.)]\s*(?=\S)/.exec(t);
    if (m) { n = +m[1]; t = t.slice(m[0].length); }
    var partes = t.split(/\s+-\s+/), artista = '';
    if (partes.length >= 2) { artista = partes[0].trim(); t = partes.slice(1).join(' - ').trim(); }
    return { n: n, artista: artista, titulo: t || String(nome || '').slice(0, 120) };
  }

  // ================================================================ ID3 (v2.2, v2.3, v2.4 e v1), puro
  function u32(b, i) { return b[i] * 16777216 + b[i + 1] * 65536 + b[i + 2] * 256 + b[i + 3]; }
  function u32s(b, i) { return (b[i] & 127) * 2097152 + (b[i + 1] & 127) * 16384 + (b[i + 2] & 127) * 128 + (b[i + 3] & 127); }
  function desproteger(b) {      // desfaz a "dessincronização": 0xFF 0x00 volta a ser 0xFF
    var o = new Uint8Array(b.length), j = 0, i;
    for (i = 0; i < b.length; i++) { o[j++] = b[i]; if (b[i] === 0xFF && b[i + 1] === 0) i++; }
    return o.subarray(0, j);
  }
  function deUtf8(b) {
    var s = '', i = 0, c, c2, c3, c4, cp;
    while (i < b.length) {
      c = b[i++];
      if (c < 0x80) s += String.fromCharCode(c);
      else if (c >= 0xC2 && c < 0xE0 && i < b.length) { c2 = b[i++]; s += String.fromCharCode(((c & 31) << 6) | (c2 & 63)); }
      else if (c >= 0xE0 && c < 0xF0 && i + 1 < b.length) { c2 = b[i++]; c3 = b[i++]; s += String.fromCharCode(((c & 15) << 12) | ((c2 & 63) << 6) | (c3 & 63)); }
      else if (c >= 0xF0 && c < 0xF5 && i + 2 < b.length) { c2 = b[i++]; c3 = b[i++]; c4 = b[i++]; cp = (((c & 7) << 18) | ((c2 & 63) << 12) | ((c3 & 63) << 6) | (c4 & 63)) - 0x10000; s += String.fromCharCode(0xD800 + (cp >> 10), 0xDC00 + (cp & 1023)); }
      else s += '�';
    }
    return s;
  }
  function deUtf16(b, grande) {
    var s = '', i = 0;
    if (b.length >= 2) {
      if (b[0] === 0xFF && b[1] === 0xFE) { grande = false; i = 2; } else if (b[0] === 0xFE && b[1] === 0xFF) { grande = true; i = 2; }
    }
    for (; i + 1 < b.length; i += 2) s += String.fromCharCode(grande ? (b[i] << 8) | b[i + 1] : (b[i + 1] << 8) | b[i]);
    return s;
  }
  function deLatin1(b) { var s = '', i; for (i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return s; }
  function decodificar(b, enc) {
    var s = enc === 3 ? deUtf8(b) : enc === 1 ? deUtf16(b, false) : enc === 2 ? deUtf16(b, true) : deLatin1(b);
    return s.replace(/\u0000[\s\S]*$/, '').replace(/^﻿/, '').trim();   // só o 1º valor (o resto vem depois de um NUL)
  }
  function fimDoTexto(b, ini, enc) {   // posição do terminador do texto que começa em ini
    var i;
    if (enc === 1 || enc === 2) { for (i = ini; i + 1 < b.length; i += 2) if (b[i] === 0 && b[i + 1] === 0) return i; return b.length; }
    for (i = ini; i < b.length; i++) if (b[i] === 0) return i;
    return b.length;
  }
  function textoDoQuadro(d) { return d.length > 1 ? decodificar(d.subarray(1), d[0]) : ''; }
  function imagemDoQuadro(d, v22) {
    if (d.length < 8) return null;
    var enc = d[0], p = 1, mime, tipo;
    if (v22) { mime = deLatin1(d.subarray(1, 4)).toUpperCase(); mime = mime === 'PNG' ? 'image/png' : 'image/jpeg'; p = 4; }
    else { var f = fimDoTexto(d, 1, 0); mime = deLatin1(d.subarray(1, f)).toLowerCase(); p = f + 1; if (mime === 'image/jpg' || mime === 'jpg') mime = 'image/jpeg'; if (!/^image\//.test(mime)) mime = ''; }
    tipo = d[p]; p++;
    p = fimDoTexto(d, p, enc); p += (enc === 1 || enc === 2) ? 2 : 1;      // pula a descrição
    if (p >= d.length) return null;
    var dados = d.subarray(p);
    if (!mime) mime = dados[0] === 0x89 ? 'image/png' : 'image/jpeg';
    if (dados.length < 16) return null;
    return { mime: mime, tipo: tipo, dados: dados };
  }

  // Bytes do início do arquivo -> { titulo, artista, album, albArtista, ano, n, disco, capa:{mime,dados} } ou null (não é ID3v2).
  function lerID3(b) {
    if (!b || b.length < 10 || b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33) return null;
    var ver = b[3], flags = b[5];
    if (ver < 2 || ver > 4) return null;
    var tam = u32s(b, 6), dados = b.subarray(10, Math.min(10 + tam, b.length));
    if ((flags & 0x80) && ver < 4) dados = desproteger(dados);
    var p = 0, cab = ver === 2 ? 6 : 10, r = { titulo: '', artista: '', album: '', albArtista: '', ano: '', n: 0, disco: 0, capa: null }, melhorTipo = 99;
    if ((flags & 0x40) && ver === 3 && dados.length >= 4) p = 4 + u32(dados, 0);
    else if ((flags & 0x40) && ver === 4 && dados.length >= 4) p = u32s(dados, 0);
    while (p + cab <= dados.length) {
      if (dados[p] === 0) break;
      var id, size, fl1 = 0, fl2 = 0;
      if (ver === 2) { id = deLatin1(dados.subarray(p, p + 3)); size = dados[p + 3] * 65536 + dados[p + 4] * 256 + dados[p + 5]; }
      else { id = deLatin1(dados.subarray(p, p + 4)); size = ver === 4 ? u32s(dados, p + 4) : u32(dados, p + 4); fl1 = dados[p + 8]; fl2 = dados[p + 9]; }
      var ini = p + cab, fim = ini + size;
      if (!/^[A-Z0-9]{3,4}$/.test(id) || size < 0 || fim > dados.length) break;
      p = fim;
      var corpo = dados.subarray(ini, fim), pular = false;
      if (ver === 3 && (fl2 & 0xC0)) pular = true;                        // comprimido ou criptografado
      if (ver === 4) { if (fl2 & 0x0C) pular = true; if (!pular && (fl2 & 0x01) && corpo.length > 4) corpo = corpo.subarray(4); if (!pular && ((fl2 & 0x02) || (flags & 0x80))) corpo = desproteger(corpo); }
      if (pular || !corpo.length) continue;
      if (id === 'TIT2' || id === 'TT2') r.titulo = textoDoQuadro(corpo) || r.titulo;
      else if (id === 'TPE1' || id === 'TP1') r.artista = textoDoQuadro(corpo) || r.artista;
      else if (id === 'TPE2' || id === 'TP2') r.albArtista = textoDoQuadro(corpo) || r.albArtista;
      else if (id === 'TALB' || id === 'TAL') r.album = textoDoQuadro(corpo) || r.album;
      else if (id === 'TYER' || id === 'TYE' || id === 'TDRC') { var a = /\d{4}/.exec(textoDoQuadro(corpo)); if (a && !r.ano) r.ano = a[0]; }
      else if (id === 'TRCK' || id === 'TRK') r.n = parseInt(textoDoQuadro(corpo), 10) || r.n;
      else if (id === 'TPOS' || id === 'TPA') r.disco = parseInt(textoDoQuadro(corpo), 10) || r.disco;
      else if (id === 'APIC' || id === 'PIC') {
        var im = imagemDoQuadro(corpo, ver === 2);
        if (im) { var rank = im.tipo === 3 ? 0 : im.tipo === 0 ? 1 : 2; if (rank < melhorTipo) { melhorTipo = rank; r.capa = { mime: im.mime, dados: im.dados }; } }
      }
    }
    return r;
  }
  function lerID3v1(b) {   // últimos 128 bytes do arquivo
    if (!b || b.length < 128) return null;
    var o = b.length - 128;
    if (b[o] !== 0x54 || b[o + 1] !== 0x41 || b[o + 2] !== 0x47) return null;
    function campo(a, c) { return deLatin1(b.subarray(o + a, o + c)).replace(/\u0000[\s\S]*$/, '').trim(); }
    var n = b[o + 125] === 0 && b[o + 126] ? b[o + 126] : 0;
    return { titulo: campo(3, 33), artista: campo(33, 63), album: campo(63, 93), albArtista: '', ano: /^\d{4}$/.test(campo(93, 97)) ? campo(93, 97) : '', n: n, disco: 0, capa: null };
  }

  // ================================================================ biblioteca: chaves, filtro, ordem (puros)
  function indexar(f) {
    f._t = simples(f.titulo); f._a = simples(f.artista); f._b = simples(f.album);
    f._x = f._t + ' ' + f._a + ' ' + f._b;
    f._k = f._b + '|' + simples(f.albArtista || '');       // identidade do álbum
    return f;
  }
  function filtrar(lista, texto) {
    var termos = simples(texto).split(' ').filter(Boolean);
    if (!termos.length) return lista.slice();
    return lista.filter(function (f) { var x = f._x || indexar(f)._x; return termos.every(function (t) { return x.indexOf(t) >= 0; }); });
  }
  var CADEIAS = {
    titulo: ['_t', '_a'], artista: ['_a', '_b', 'disco', 'n', '_t'], album: ['_b', 'disco', 'n', '_t'], dur: ['dur', '_t'], add: ['add', '_a', '_b', 'n']
  };
  function ordenar(lista, chave, dir) {
    var cad = CADEIAS[chave] || CADEIAS.artista, d = dir < 0 ? -1 : 1, copia = lista.slice();
    function vazio(v) { return v === '' || v === 0 || v == null; }
    copia.sort(function (a, b) {
      var i, x, y;
      for (i = 0; i < cad.length; i++) {
        x = a[cad[i]]; y = b[cad[i]];
        if (x === y) continue;
        if (i === 0 && (vazio(x) !== vazio(y))) return vazio(x) ? 1 : -1;       // sem artista/álbum vai para o fim, em qualquer direção
        return (x < y ? -1 : 1) * (i === 0 ? d : 1);
      }
      return 0;
    });
    return copia;
  }
  function embaralhar(arr, rand) {
    var a = arr.slice(), i, j, t; rand = rand || Math.random;
    for (i = a.length - 1; i > 0; i--) { j = Math.floor(rand() * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  // ---- fila: fila = ordem de execução; origem = ordem "natural" (para desligar o aleatório sem perder o lugar)
  function montarFila(ids, ini, aleatorio, rand) {
    ids = ids.slice(); ini = Math.max(0, Math.min(ids.length - 1, ini | 0));
    if (!ids.length) return { fila: [], origem: [], pos: -1 };
    if (!aleatorio) return { fila: ids.slice(), origem: ids, pos: ini };
    var atual = ids[ini], resto = ids.slice(0, ini).concat(ids.slice(ini + 1));
    return { fila: [atual].concat(embaralhar(resto, rand)), origem: ids, pos: 0 };
  }
  // Próxima posição ao terminar (auto) ou ao tocar em "próxima". -1 = acabou.
  function proximaPos(tam, pos, repetir, auto) {
    if (!tam) return -1;
    if (auto && repetir === 'one') return pos;
    if (pos + 1 < tam) return pos + 1;
    return repetir === 'all' ? 0 : -1;
  }
  function posAnterior(tam, pos, repetir) {
    if (pos > 0) return pos - 1;
    return repetir === 'all' && tam > 0 ? tam - 1 : 0;
  }
  // Liga/desliga o aleatório sem mexer no que já passou nem na faixa atual.
  function reordenarFila(fila, origem, pos, aleatorio, rand) {
    var cabeca = fila.slice(0, pos + 1), resto = fila.slice(pos + 1);
    if (aleatorio) return cabeca.concat(embaralhar(resto, rand));
    var no = {}; resto.forEach(function (id) { no[id] = 1; });
    return cabeca.concat(origem.filter(function (id) { return no[id]; }));
  }
  function agrupar(lista, chaveDe) {
    var mapa = {}, ordem = [];
    lista.forEach(function (f) { var k = chaveDe(f); if (!mapa[k]) { mapa[k] = []; ordem.push(k); } mapa[k].push(f); });
    return ordem.map(function (k) { return { chave: k, faixas: mapa[k] }; });
  }
  // ---- fila: mover, tirar e restaurar (puros, testados). pos acompanha sempre a faixa atual.
  function moverNaFilaPos(fila, pos, i, d) {
    var f = fila.slice(), j = i + d, t;
    if (i < 0 || i >= f.length || j < 0 || j >= f.length) return { fila: f, pos: pos, moveu: false };
    t = f[i]; f[i] = f[j]; f[j] = t;
    if (pos === i) pos = j; else if (pos === j) pos = i;
    return { fila: f, pos: pos, moveu: true };
  }
  function tirarDaFilaPos(fila, pos, i) {
    var f = fila.slice();
    if (i < 0 || i >= f.length) return { fila: f, pos: pos, removeuAtual: false };
    f.splice(i, 1);
    var atual = i === pos;
    if (i < pos) pos--;
    return { fila: f, pos: pos, removeuAtual: atual };
  }
  // Sessão guardada -> { fila, pos, t } só com as faixas que ainda existem (ou null).
  function sessaoRestaurada(s, existe) {
    if (!s || typeof s !== 'object' || !Array.isArray(s.fila)) return null;
    var atualId = s.fila[s.pos | 0], f = s.fila.filter(function (id) { return typeof id === 'string' && existe(id); });
    if (!f.length) return null;
    var p = atualId && f.indexOf(atualId) >= 0 ? f.indexOf(atualId) : 0, t = +s.t;
    if (!isFinite(t) || t < 0 || f[p] !== atualId) t = 0;
    return { fila: f, pos: p, t: t };
  }
  function proximaVel(v, lista) { var i = lista.indexOf(v); return lista[(i + 1) % lista.length]; }
  function fmtVel(v) { return String(v).replace('.', ',') + '×'; }
  function ehAudio(arq) { return !!arq && (/^audio\//.test(arq.type || '') || /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac)$/i.test(arq.name || '')); }

  // ================================================================ armazenamento (IndexedDB, com reserva em memória)
  var bd = null, mem = { faixas: {}, arquivos: {}, capas: {}, listas: {} }, semBD = false;
  function abrirBD() {
    return new Promise(function (res, rej) {
      var idb = typeof indexedDB !== 'undefined' ? indexedDB : null;
      if (!idb) { rej(new Error('sem IndexedDB')); return; }
      var r;
      try { r = idb.open(BD, 1); } catch (e) { rej(e); return; }
      r.onupgradeneeded = function () { var d = r.result; ['faixas', 'arquivos', 'capas', 'listas'].forEach(function (n) { if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, { keyPath: 'id' }); }); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error || new Error('erro no IndexedDB')); };
      r.onblocked = function () { rej(new Error('IndexedDB bloqueado')); };
    });
  }
  function pedido(rq) { return new Promise(function (res, rej) { rq.onsuccess = function () { res(rq.result); }; rq.onerror = function () { rej(rq.error); }; }); }
  function todos(loja) {
    if (!bd) return Promise.resolve(Object.keys(mem[loja]).map(function (k) { return mem[loja][k]; }));
    return pedido(bd.transaction(loja, 'readonly').objectStore(loja).getAll());
  }
  function pegar(loja, id) {
    if (!bd) return Promise.resolve(mem[loja][id] || null);
    return pedido(bd.transaction(loja, 'readonly').objectStore(loja).get(id)).then(function (v) { return v || null; });
  }
  // gravacoes: [[loja, valor] ...] numa transação só (ou tudo ou nada)
  function gravar(gravacoes, apagamentos) {
    gravacoes = gravacoes || []; apagamentos = apagamentos || [];
    if (!bd) { gravacoes.forEach(function (g) { mem[g[0]][g[1].id] = g[1]; }); apagamentos.forEach(function (a) { delete mem[a[0]][a[1]]; }); return Promise.resolve(); }
    var lojas = {}; gravacoes.concat(apagamentos).forEach(function (x) { lojas[x[0]] = 1; });
    var nomes = Object.keys(lojas); if (!nomes.length) return Promise.resolve();
    return new Promise(function (res, rej) {
      var t = bd.transaction(nomes, 'readwrite');
      gravacoes.forEach(function (g) { t.objectStore(g[0]).put(g[1]); });
      apagamentos.forEach(function (a) { t.objectStore(a[0]).delete(a[1]); });
      t.oncomplete = function () { res(); };
      t.onerror = function () { rej(t.error); };
      t.onabort = function () { rej(t.error || new Error('gravação cancelada')); };
    });
  }
  function limpo(f) { var o = {}; Object.keys(f).forEach(function (k) { if (k.charAt(0) !== '_') o[k] = f[k]; }); return o; }

  // ================================================================ estado
  var lib = [], porId = {}, capas = {}, capaUrls = {}, listas = [];
  // Onde está o áudio de cada faixa (nunca copiado): {arq:File} só nesta sessão | {handle} arquivo do aparelho | {pasta,caminho} dentro de uma pasta liberada | {legado:true} cópia antiga no navegador
  var fontes = {}, pastas = {}, permissao = {}, avaliando = 0, quebrada = {};   // quebrada[id]: o arquivo guardado não abre mais (apagado ou movido)
  var vista = { tipo: 'musicas', alvo: '' };             // musicas | artistas | albuns | fila | lista(alvo=id) | artista(alvo) | album(alvo)
  var busca = '', ordem = { chave: 'artista', dir: 1 }, ordemLista = { chave: '', dir: 1 }, sel = '';
  var fila = [], origem = [], pos = -1, repetir = 'off', aleatorio = false, volume = 0.8, mudo = false, visualizador = false;
  var audio = null, urlAtual = '', fichaToque = 0, errosSeguidos = 0, arrastando = false, carregado = false, status = '', importando = false;
  var painel = null, botao = null, aberto = false, mini = false, U = {}, linhas = {}, lidos = null;
  var soneca = { fim: 0, id: 0, rotulo: '' };
  var VELS = [0.75, 1, 1.25, 1.5, 2];
  var npAberto = false, vel = 1, pilulaFechada = false, retomar = null, ultimaSessaoGrav = 0;
  var ultimoTocando = false, ctxAudio = null, analisador = null, srcNo = null, corEspectro = '', rafId = 0, menuAberto = false, modalAberto = false, ultimaPos = 0;

  function lerPref() {
    try {
      var p = JSON.parse(localStorage.getItem(CHAVE) || 'null'); if (!p || typeof p !== 'object') return;
      if (typeof p.volume === 'number' && p.volume >= 0 && p.volume <= 1) volume = p.volume;
      if (VELS.indexOf(+p.vel) >= 0) vel = +p.vel;
      aleatorio = !!p.aleatorio; repetir = p.repetir === 'all' || p.repetir === 'one' ? p.repetir : 'off';
      if (p.ordem && CADEIAS[p.ordem.chave]) ordem = { chave: p.ordem.chave, dir: p.ordem.dir < 0 ? -1 : 1 };
    } catch (e) { /* sem armazenamento */ }
  }
  function gravarPref() {
    try { localStorage.setItem(CHAVE, JSON.stringify({ volume: volume, aleatorio: aleatorio, repetir: repetir, ordem: ordem, vel: vel })); } catch (e) { /* ok */ }
  }

  // ================================================================ importação
  function lerBuffer(blob) {
    if (blob.arrayBuffer) return blob.arrayBuffer();
    return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; r.readAsArrayBuffer(blob); });
  }
  function lerTags(arq) {
    return lerBuffer(arq.slice(0, 10)).then(function (ab) {
      var b = new Uint8Array(ab), total = 0;
      if (b.length >= 10 && b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) total = Math.min(10 + u32s(b, 6), MAX_TAG, arq.size);
      return total ? lerBuffer(arq.slice(0, total)).then(function (x) { return lerID3(new Uint8Array(x)); }) : null;
    }).then(function (t) {
      if (t && t.titulo) return t;
      if (arq.size < 200) return t;
      return lerBuffer(arq.slice(arq.size - 128)).then(function (x) {
        var v1 = lerID3v1(new Uint8Array(x));
        if (!v1) return t; if (!t) return v1;
        ['titulo', 'artista', 'album', 'ano'].forEach(function (k) { if (!t[k]) t[k] = v1[k]; }); if (!t.n) t.n = v1.n;
        return t;
      });
    }).catch(function () { return null; });
  }
  function duracaoDe(arq) {
    return new Promise(function (res) {
      var a, u, fim = false, t;
      try { a = new Audio(); a.preload = 'metadata'; u = URL.createObjectURL(arq); } catch (e) { res(0); return; }
      function ok(d) { if (fim) return; fim = true; clearTimeout(t); try { a.removeAttribute('src'); a.load(); } catch (e) { /* ok */ } URL.revokeObjectURL(u); res(d > 0 && isFinite(d) ? d : 0); }
      a.onloadedmetadata = function () { ok(a.duration); }; a.onerror = function () { ok(0); };
      t = setTimeout(function () { ok(0); }, 8000);
      a.src = u;
    });
  }
  function reduzirCapa(c) {   // capa embutida pode ter vários MB: guarda no máximo 480 px, em JPEG
    var blob = new Blob([c.dados], { type: c.mime || 'image/jpeg' });
    if (blob.size < 100 * 1024 || typeof document === 'undefined') return Promise.resolve(blob);
    return new Promise(function (res) {
      var img = new Image(), u = URL.createObjectURL(blob);
      img.onload = function () {
        try {
          var m = Math.max(img.naturalWidth, img.naturalHeight), k = m > 480 ? 480 / m : 1, cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.round(img.naturalWidth * k)); cv.height = Math.max(1, Math.round(img.naturalHeight * k));
          cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(u);
          cv.toBlob(function (b) { res(b && b.size < blob.size ? b : blob); }, 'image/jpeg', 0.86);
        } catch (e) { URL.revokeObjectURL(u); res(blob); }
      };
      img.onerror = function () { URL.revokeObjectURL(u); res(blob); };
      img.src = u;
    });
  }
  function novoId() { return 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  function processar(item) {
    var arq = item.arq;
    return Promise.all([lerTags(arq), duracaoDe(arq)]).then(function (r) {
      var t = r[0] || {}, nome = nomeDoArquivo(arq.name), id = novoId();
      var f = indexar({ id: id, nome: arq.name, tam: arq.size, tipo: arq.type || '', titulo: t.titulo || nome.titulo, artista: t.artista || nome.artista, album: t.album || '', albArtista: t.albArtista || '', ano: t.ano || '', n: t.n || nome.n || 0, disco: t.disco || 0, dur: r[1], capa: '', add: Date.now() });
      var gravacoes = [], reg = ligarFonte(id, item);   // só a referência é guardada; o áudio fica onde está
      if (reg) gravacoes.push(['arquivos', reg]);
      var temCapa = t.capa ? (f.album ? f._k : 'f:' + id) : '';
      if (!temCapa) { var irma = f.album ? lib.filter(function (x) { return x._k === f._k && x.capa; })[0] : null; if (irma) f.capa = irma.capa; return gravarFaixa(f, gravacoes); }
      f.capa = temCapa;
      if (capas[temCapa]) return gravarFaixa(f, gravacoes);   // outra faixa do álbum já trouxe a capa
      return reduzirCapa(t.capa).then(function (blob) { capas[temCapa] = blob; gravacoes.push(['capas', { id: temCapa, blob: blob }]); return gravarFaixa(f, gravacoes); });
    });
  }
  function gravarFaixa(f, gravacoes) {
    gravacoes.push(['faixas', limpo(f)]);
    return gravar(gravacoes).then(function () { lib.push(f); porId[f.id] = f; return f; });
  }
  // ---------------------------------------------------------------- fontes do áudio (referências, sem cópia)
  function ligarFonte(id, item) {   // registra a fonte na memória e devolve o que deve ser persistido (ou null)
    delete quebrada[id];
    if (item.pasta && item.caminho) { fontes[id] = { pasta: item.pasta, caminho: item.caminho }; return { id: id, pasta: item.pasta, caminho: item.caminho }; }
    if (item.handle) { fontes[id] = { handle: item.handle }; return { id: id, handle: item.handle }; }
    fontes[id] = { arq: item.arq }; return null;
  }
  function persistente(id) { var s = fontes[id]; return !!s && !!(s.handle || s.pasta || s.legado); }
  function permitir(h, chave) {   // permissão de leitura do arquivo/pasta guardado
    // requestPermission é chamado direto, ainda dentro do toque do usuário (sem esperar queryPermission antes):
    // no Chrome do celular, depois de uma espera o toque deixa de valer e o "Permitir" não tinha efeito.
    if (!h) return Promise.resolve(true);
    if (typeof h.requestPermission !== 'function' && typeof h.queryPermission !== 'function') return Promise.resolve(true);
    var pedido;
    try { pedido = typeof h.requestPermission === 'function' ? h.requestPermission({ mode: 'read' }) : h.queryPermission({ mode: 'read' }); }
    catch (e) { return Promise.resolve(false); }
    return Promise.resolve(pedido).then(function (q) {
      var ok = q === 'granted';
      if (chave) permissao[chave] = ok ? 'granted' : q;
      return ok;
    }).catch(function () { return false; });
  }
  function arquivoDaPasta(pid, caminho) {
    var d = pastas[pid]; if (!d || !caminho || !caminho.length) return Promise.resolve(null);
    return permitir(d, pid).then(function (ok) {
      if (!ok) return null;
      var p = Promise.resolve(d);
      caminho.slice(0, -1).forEach(function (n) { p = p.then(function (x) { return x.getDirectoryHandle(n); }); });
      return p.then(function (x) { return x.getFileHandle(caminho[caminho.length - 1]); }).then(function (fh) { return fh.getFile(); });
    }).catch(function () { return null; });
  }
  function obterArquivo(id) {   // File/Blob da faixa, lido do aparelho agora (ou null)
    var s = fontes[id]; if (!s) return Promise.resolve(null);
    if (s.arq) return Promise.resolve(s.arq);
    if (s.legado) return pegar('arquivos', id).then(function (r) { return r && r.blob ? r.blob : null; }, function () { return null; });
    if (s.handle) return permitir(s.handle, id).then(function (ok) { return ok ? s.handle.getFile() : null; }).catch(function () { return null; });
    if (s.pasta) return arquivoDaPasta(s.pasta, s.caminho);
    return Promise.resolve(null);
  }
  // 'ok' (pronta), 'perm' (falta permitir o acesso) ou 'off' (sem arquivo: reconectar)
  function estadoDe(id) {
    var s = fontes[id]; if (!s) return 'off';
    if (s.arq || s.legado) return 'ok';
    if (quebrada[id]) return 'off';
    var h = s.handle || pastas[s.pasta]; if (!h) return 'off';
    var q = permissao[s.handle ? id : s.pasta]; return q === undefined || q === 'granted' || !h.queryPermission ? 'ok' : 'perm';
  }
  function avaliar() {   // consulta (sem perguntar nada ao usuário) quais referências ainda têm permissão
    var minha = ++avaliando, tarefas = [], vistos = {};
    Object.keys(fontes).forEach(function (id) {
      var s = fontes[id], h = s.handle ? s.handle : s.pasta ? pastas[s.pasta] : null, chave = s.handle ? id : s.pasta;
      if (!h || !h.queryPermission || vistos[chave]) return;
      vistos[chave] = 1;
      tarefas.push(h.queryPermission({ mode: 'read' }).then(function (p) { permissao[chave] = p; }, function () { permissao[chave] = 'denied'; }));
    });
    return Promise.all(tarefas).then(function () { if (minha === avaliando) desenharTudo(); });
  }
  function contagens() {
    var c = { ok: 0, perm: 0, off: 0, legado: 0 };
    lib.forEach(function (f) { c[estadoDe(f.id)]++; if (fontes[f.id] && fontes[f.id].legado) c.legado++; });
    return c;
  }
  // Pede as permissões pendentes (uma por pasta liberada; uma por arquivo avulso). Para na primeira recusa.
  function permitirTudo() {
    var pend = [], vistos = {};
    lib.forEach(function (f) {
      var s = fontes[f.id]; if (!s || estadoDe(f.id) !== 'perm') return;
      var chave = s.handle ? f.id : s.pasta; if (vistos[chave]) return; vistos[chave] = 1; pend.push({ chave: chave, h: s.handle || pastas[s.pasta] });
    });
    var i = 0, negou = false;
    function passo() {
      if (i >= pend.length || negou) return Promise.resolve();
      var x = pend[i++];
      return permitir(x.h, x.chave).then(function (ok) { permissao[x.chave] = ok ? 'granted' : 'denied'; if (!ok) negou = true; return passo(); });
    }
    return passo().then(function () { desenharTudo(); dizer(negou ? 'Acesso negado. Toque em Reconectar para tentar de novo.' : 'Pronto: músicas liberadas.'); });
  }
  var TIPOS_AUDIO = { description: 'Músicas', accept: { 'audio/*': ['.mp3', '.m4a', '.aac', '.ogg', '.oga', '.opus', '.wav', '.flac'] } };
  function abrirSeletor() {   // Chrome/Edge: guarda referência permanente; demais navegadores: seletor comum (vale nesta sessão)
    if (typeof window !== 'undefined' && typeof window.showOpenFilePicker === 'function') {
      window.showOpenFilePicker({ multiple: true, types: [TIPOS_AUDIO] }).then(function (hs) {
        return Promise.all(hs.map(function (hd) { return hd.getFile().then(function (a) { return { arq: a, handle: hd }; }); })).then(importar);
      }, function (e) { if (e && e.name === 'AbortError') return; try { U.arq.click(); } catch (x) { /* ok */ } });
    } else U.arq.click();
  }
  function varrerPasta(dir, pid, caminho, saida, prof) {
    var it = dir.values();
    function passo() {
      return it.next().then(function (r) {
        if (r.done) return null;
        var e = r.value, p = null;
        if (e.kind === 'file') { if (/\.(mp3|m4a|aac|ogg|oga|opus|wav|flac)$/i.test(e.name)) p = e.getFile().then(function (a) { saida.push({ arq: a, pasta: pid, caminho: caminho.concat(e.name) }); }, function () { /* ignora */ }); }
        else if (e.kind === 'directory' && prof < 8) p = varrerPasta(e, pid, caminho.concat(e.name), saida, prof + 1);
        return Promise.resolve(p).then(passo);
      });
    }
    return passo();
  }
  function abrirPasta() {
    if (typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function') {
      window.showDirectoryPicker({ mode: 'read' }).then(function (dir) {
        var pid = 'd' + novoId(), itens = [];
        pastas[pid] = dir; permissao[pid] = 'granted';
        dizer('Lendo a pasta…', true);
        return varrerPasta(dir, pid, [], itens, 0).then(function () {
          if (!itens.length) { delete pastas[pid]; dizer('Nenhum arquivo de áudio nesta pasta.'); return 0; }
          return gravar([['arquivos', { id: pid, dir: dir }]]).then(function () { return importar(itens); });
        });
      }, function (e) { if (e && e.name === 'AbortError') return; try { if (U.pasta) U.pasta.click(); } catch (x) { /* ok */ } });
    } else if (U.pasta) U.pasta.click();
  }
  function reconectar() {   // um toque: libera o que só precisa de permissão; se faltar arquivo, abre o seletor para escolhê-los de novo
    var c = contagens();
    if (c.perm) return permitirTudo();
    abrirSeletor();
  }
  function liberarEspaco() {   // apaga as cópias antigas guardadas no navegador; as músicas continuam na lista para reconectar
    var ids = lib.filter(function (f) { return fontes[f.id] && fontes[f.id].legado; }).map(function (f) { return f.id; });
    if (!ids.length) return Promise.resolve();
    return gravar([], ids.map(function (id) { return ['arquivos', id]; })).then(function () {
      ids.forEach(function (id) { delete fontes[id]; });
      desenharTudo(); dizer('Espaço liberado: ' + plural(ids.length, 'cópia apagada', 'cópias apagadas') + ' do navegador.');
    });
  }

  function importar(entrada) {
    var todosArq = Array.prototype.slice.call(entrada || []).map(function (x) { return x && x.arq ? x : { arq: x }; });
    var validos = todosArq.filter(function (x) { return ehAudio(x.arq); }), ignorados = todosArq.length - validos.length;
    if (!validos.length) { if (todosArq.length) dizer('Nenhum arquivo de áudio nesta seleção. Escolha MP3 (ou M4A, OGG, WAV, FLAC).'); return Promise.resolve(0); }
    if (importando) { dizer('Já estou importando. Espere terminar.'); return Promise.resolve(0); }
    importando = true;
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* ok */ }
    var feitos = 0, religados = 0, repetidos = 0, falhas = 0, i = 0, ultimoDesenho = 0, existe = {}, lote = {};
    lib.forEach(function (f) { existe[f.nome + '|' + f.tam] = f.id; });
    function proximo() {
      if (i >= validos.length) return Promise.resolve();
      var it = validos[i++], k = it.arq.name + '|' + it.arq.size;
      dizer('Lendo ' + i + ' de ' + validos.length + '…', true);
      if (lote[k]) { repetidos++; return proximo(); }
      lote[k] = 1;
      if (existe[k]) {   // já está na biblioteca: se faltava o arquivo (ou só havia cópia temporária), religa ao arquivo escolhido agora
        var fid = existe[k], precisa = !fontes[fid] || estadoDe(fid) !== 'ok' || (!persistente(fid) && (it.handle || it.pasta));
        if (!precisa) { repetidos++; return proximo(); }
        var reg = ligarFonte(fid, it);
        return (reg ? gravar([['arquivos', reg]]) : Promise.resolve()).then(function () { religados++; }, function () { falhas++; }).then(proximo);
      }
      return processar(it).then(function () { feitos++; }, function () { falhas++; }).then(function () {
        if (Date.now() - ultimoDesenho > 700) { ultimoDesenho = Date.now(); desenharTudo(); }
        return proximo();
      });
    }
    return Promise.all([proximo(), proximo(), proximo()]).catch(function () { falhas++; }).then(function () {
      importando = false; desenharTudo(); avaliar();
      var p = [feitos ? plural(feitos, 'música adicionada', 'músicas adicionadas') : religados ? '' : 'Nada novo adicionado'];
      if (religados) p.push(plural(religados, 'música reconectada', 'músicas reconectadas'));
      if (repetidos) p.push(plural(repetidos, 'já estava na biblioteca', 'já estavam na biblioteca'));
      if (falhas) p.push(plural(falhas, 'não pôde ser lida', 'não puderam ser lidas'));
      if (ignorados) p.push(plural(ignorados, 'arquivo ignorado', 'arquivos ignorados') + ' (não é áudio)');
      dizer(p.filter(Boolean).join(' · ') + '.');
      return feitos + religados;
    });
  }

  // ================================================================ biblioteca: editar e remover
  function capaUrl(id) {
    if (!id || !capas[id]) return '';
    if (!capaUrls[id]) { try { capaUrls[id] = URL.createObjectURL(capas[id]); } catch (e) { return ''; } }
    return capaUrls[id];
  }
  function removerFaixa(id) {
    var f = porId[id]; if (!f) return Promise.resolve();
    var eraAtual = fila[pos] === id, apagar = [['faixas', id], ['arquivos', id]], salvar = [];   // o arquivo original no aparelho nunca é tocado
    if (f.capa && !lib.some(function (x) { return x.id !== id && x.capa === f.capa; })) { apagar.push(['capas', f.capa]); if (capaUrls[f.capa]) { try { URL.revokeObjectURL(capaUrls[f.capa]); } catch (e) { /* ok */ } delete capaUrls[f.capa]; } delete capas[f.capa]; }
    listas.forEach(function (l) { if (l.ids.indexOf(id) >= 0) { l.ids = l.ids.filter(function (x) { return x !== id; }); salvar.push(['listas', l]); } });
    return gravar(salvar, apagar).then(function () {
      lib = lib.filter(function (x) { return x.id !== id; }); delete porId[id]; delete fontes[id]; delete permissao[id];
      var iFila = fila.indexOf(id);
      if (iFila >= 0) { fila.splice(iFila, 1); if (iFila < pos) pos--; }
      origem = origem.filter(function (x) { return x !== id; });
      if (sel === id) sel = '';
      if (eraAtual) { if (fila.length) { pos = Math.min(pos, fila.length - 1); tocarPos(pos, !audio.paused); } else parar(); }
      desenharTudo();
    });
  }
  function atualizarFaixa(f, campos) {
    ['titulo', 'artista', 'album', 'ano'].forEach(function (k) { if (campos[k] != null) f[k] = String(campos[k]).trim().slice(0, 200); });
    if (campos.n != null) f.n = Math.max(0, parseInt(campos.n, 10) || 0);
    indexar(f);
    return gravar([['faixas', limpo(f)]]).then(function () { desenharTudo(); if (fila[pos] === f.id) mostrarFaixa(); });
  }

  // ================================================================ playlists
  function listaPorId(id) { return listas.filter(function (l) { return l.id === id; })[0] || null; }
  function criarLista(nome, ids) {
    nome = String(nome || '').trim().slice(0, 60); if (!nome) return Promise.resolve(null);
    var l = { id: 'p' + novoId(), nome: nome, ids: (ids || []).slice(), criada: Date.now() };
    listas.push(l);
    return gravar([['listas', l]]).then(function () { desenharTudo(); return l; });
  }
  function adicionarNaLista(l, ids) {
    var antes = l.ids.length;
    ids.forEach(function (id) { if (porId[id] && l.ids.indexOf(id) < 0) l.ids.push(id); });
    var n = l.ids.length - antes;
    return gravar([['listas', l]]).then(function () { desenharTudo(); dizer(n ? plural(n, 'música adicionada', 'músicas adicionadas') + ' a "' + l.nome + '".' : 'Já estava em "' + l.nome + '".'); });
  }
  function removerDaLista(l, id) { l.ids = l.ids.filter(function (x) { return x !== id; }); return gravar([['listas', l]]).then(desenharTudo); }
  function apagarLista(l) {
    listas = listas.filter(function (x) { return x !== l; });
    if (vista.tipo === 'lista' && vista.alvo === l.id) vista = { tipo: 'musicas', alvo: '' };
    return gravar([], [['listas', l.id]]).then(desenharTudo);
  }

  // ================================================================ reprodução
  function criarAudio() {
    audio = document.createElement('audio'); audio.preload = 'auto'; audio.setAttribute('playsinline', ''); audio.style.display = 'none';
    audio.volume = mudo ? 0 : volume; audio.loop = repetir === 'one'; aplicarVel();
    document.body.appendChild(audio);
    audio.addEventListener('timeupdate', atualizarProgresso);
    audio.addEventListener('durationchange', function () { atualizarProgresso(); corrigirDuracao(); });
    audio.addEventListener('play', function () { errosSeguidos = 0; sessaoMidia(true); estadoToque(); });
    audio.addEventListener('pause', function () { gravarSessao(true); estadoToque(); });
    audio.addEventListener('seeked', function () { gravarSessao(true); });
    audio.addEventListener('ended', terminou);
    audio.addEventListener('error', function () {
      if (!audio.getAttribute('src')) return;
      var f = porId[fila[pos]]; errosSeguidos++;
      dizer('Não consegui tocar "' + (f ? f.titulo : 'a faixa') + '" (arquivo com problema ou formato sem suporte).');
      if (errosSeguidos < Math.min(fila.length, 5) && proximaPos(fila.length, pos, repetir, false) >= 0 && fila.length > 1) setTimeout(function () { proximaFaixa(true); }, 600);
      else estadoToque();
    });
  }
  function aplicarVel() {   // a voz não muda de tom quando a velocidade muda
    if (!audio) return;
    try { audio.defaultPlaybackRate = vel; audio.playbackRate = vel; audio.preservesPitch = true; audio.webkitPreservesPitch = true; audio.mozPreservesPitch = true; } catch (e) { /* ok */ }
  }
  function mudarVel(v) { vel = v; aplicarVel(); gravarPref(); atualizarNPControles(); dizer('Velocidade ' + fmtVel(v) + '.'); }
  function gravarSessao(forcar) {   // fila, faixa e posição ficam guardadas: ao reabrir o app, o Tocar retoma de onde parou
    if (!audio || pos < 0 || !fila.length || !audio.getAttribute('src')) return;
    var agora = Date.now(); if (!forcar && agora - ultimaSessaoGrav < 10000) return;
    ultimaSessaoGrav = agora;
    try { localStorage.setItem(CHAVE_SESSAO, JSON.stringify({ fila: fila.length > 1500 ? [fila[pos]] : fila, pos: fila.length > 1500 ? 0 : pos, t: Math.floor(audio.currentTime || 0) })); } catch (e) { /* ok */ }
  }
  function corrigirDuracao() {   // MP3 sem cabeçalho VBR informa duração errada na importação: corrige quando o player sabe a certa
    var f = porId[fila[pos]], d = audio.duration;
    if (f && isFinite(d) && d > 0 && Math.abs((f.dur || 0) - d) > 1.5) { f.dur = d; gravar([['faixas', limpo(f)]]).catch(function () { /* ok */ }); atualizarLinha(f); }
  }
  function terminou() {
    var p = proximaPos(fila.length, pos, repetir, true);
    if (p < 0) { try { audio.currentTime = 0; } catch (e) { /* ok */ } estadoToque(); return; }
    if (p === 0 && pos === fila.length - 1 && aleatorio && repetir === 'all' && fila.length > 2) { var ultima = fila[fila.length - 1]; fila = embaralhar(fila); if (fila[0] === ultima) { fila.push(fila.shift()); } }
    tocarPos(p, true);
  }
  function tocarPos(p, comecar) {
    if (p < 0 || p >= fila.length) return;
    var id = fila[p], f = porId[id], meu = ++fichaToque;
    if (!f) { fila.splice(p, 1); origem = origem.filter(function (x) { return x !== id; }); if (fila.length) tocarPos(Math.min(p, fila.length - 1), comecar); else parar(); return; }
    pos = p; sel = id; mostrarFaixa(); marcarTocando();
    var alvoT = retomar && retomar.id === id ? retomar.t : 0; retomar = null;
    var estado = estadoDe(id);
    obterArquivo(id).then(function (blob) {
      if (meu !== fichaToque) return;
      if (!blob) {
        if (estado === 'ok' && fontes[id] && !fontes[id].arq && !fontes[id].legado) { quebrada[id] = true; desenharTudo(); estado = 'off'; }
        dizer(estado === 'off' ? '"' + f.titulo + '" está sem arquivo. Toque em Reconectar e escolha as músicas do celular.' : estado === 'perm' ? 'Falta permitir o acesso a "' + f.titulo + '". Toque em Reconectar.' : 'Não consegui ler "' + f.titulo + '" no aparelho (apagada ou movida?).');
        estadoToque();
        if (comecar !== false && fila.length > 1 && errosSeguidos < Math.min(fila.length, 5) && proximaPos(fila.length, pos, repetir, false) >= 0) { errosSeguidos++; setTimeout(function () { if (meu === fichaToque) proximaFaixa(true); }, 400); }
        return;
      }
      if (estado === 'perm') { estado = 'ok'; desenharTudo(); }
      var antiga = urlAtual;
      urlAtual = URL.createObjectURL(blob); audio.src = urlAtual; aplicarVel();
      if (alvoT > 1) audio.addEventListener('loadedmetadata', function ir() { audio.removeEventListener('loadedmetadata', ir); try { if (audio.duration && alvoT < audio.duration - 3) audio.currentTime = alvoT; } catch (e) { /* ok */ } });
      if (antiga) { try { URL.revokeObjectURL(antiga); } catch (e) { /* ok */ } }
      if (comecar !== false) tocar();
    });
  }
  function tocar() {
    if (ctxAudio && ctxAudio.state === 'suspended') { try { ctxAudio.resume(); } catch (e) { /* ok */ } }
    var p; try { p = audio.play(); } catch (e) { p = null; }
    if (p && p.catch) p.catch(function () { estadoToque(); });
  }
  function parar() {
    fichaToque++; try { audio.pause(); } catch (e) { /* ok */ }
    audio.removeAttribute('src'); try { audio.load(); } catch (e2) { /* ok */ }
    if (urlAtual) { try { URL.revokeObjectURL(urlAtual); } catch (e3) { /* ok */ } urlAtual = ''; }
    pos = -1; mostrarFaixa(); marcarTocando(); estadoToque();
  }
  function alternar() {
    if (pos >= 0 && fila.length && !audio.getAttribute('src')) { pilulaFechada = false; tocarPos(pos, true); return; }   // sessão restaurada: retoma de onde parou
    if (!audio.getAttribute('src') || pos < 0) { tocarVista(false); return; }
    if (audio.paused) tocar(); else audio.pause();
  }
  function pausar() { if (audio && !audio.paused) audio.pause(); }
  function continuar() { if (audio && audio.getAttribute('src') && pos >= 0) { if (audio.paused) tocar(); } else if (audio && pos >= 0 && fila.length) tocarPos(pos, true); else tocarVista(false); }
  function proximaFaixa(porErro) {
    if (!fila.length) return;
    var p = proximaPos(fila.length, pos, repetir === 'one' ? 'all' : repetir, false);
    if (p < 0) { if (porErro) parar(); return; }
    tocarPos(p, true);
  }
  function faixaAnterior() {
    if (!fila.length) return;
    if (audio.currentTime > 3) { audio.currentTime = 0; return; }
    tocarPos(posAnterior(fila.length, pos, repetir), true);
  }
  function tocarIds(ids, ini) {
    if (!ids.length) return;
    var m = montarFila(ids, ini, aleatorio, Math.random); pilulaFechada = false; retomar = null;
    fila = m.fila; origem = m.origem; tocarPos(m.pos, true); desenharFilaSeVisivel();
  }
  function tocarVista(aleat) {
    var ids = (vista.tipo === 'artistas' || vista.tipo === 'albuns' ? ordenar(filtrar(lib, busca), ordem.chave, ordem.dir) : listaDaVista()).map(function (f) { return f.id; });
    if (!ids.length) { dizer('A biblioteca está vazia. Adicione alguns MP3 primeiro.'); if (!aberto) mostrar(true); return; }
    if (aleat && !aleatorio) { aleatorio = true; gravarPref(); desenharControles(); }
    tocarIds(ids, aleatorio ? Math.floor(Math.random() * ids.length) : Math.max(0, ids.indexOf(sel)));
  }
  function tocarASeguir(id) {
    if (!porId[id]) return;
    if (pos < 0 || !fila.length) { tocarIds([id], 0); return; }
    fila.splice(pos + 1, 0, id);
    var o = origem.indexOf(fila[pos]); origem.splice(o >= 0 ? o + 1 : origem.length, 0, id);
    dizer('"' + porId[id].titulo + '" toca a seguir.'); desenharFilaSeVisivel();
  }
  function naFila(id) {
    if (!porId[id]) return;
    if (pos < 0 || !fila.length) { tocarIds([id], 0); return; }
    fila.push(id); origem.push(id); dizer('"' + porId[id].titulo + '" entrou na fila.'); desenharFilaSeVisivel();
  }
  function moverNaFila(id, d) {
    var r = moverNaFilaPos(fila, pos, fila.indexOf(id), d);
    if (!r.moveu) return;
    fila = r.fila; pos = r.pos; desenharFilaSeVisivel(); gravarSessao(true);
  }
  function tirarDaFila(id) {
    var i = fila.indexOf(id); if (i < 0) return;
    var r = tirarDaFilaPos(fila, pos, i); fila = r.fila; pos = r.pos;
    var ainda = {}; fila.forEach(function (x) { ainda[x] = 1; }); origem = origem.filter(function (x) { return ainda[x]; });
    if (r.removeuAtual) { if (fila.length) { pos = Math.min(pos, fila.length - 1); tocarPos(pos, !audio.paused); } else parar(); }
    desenharTudo(); gravarSessao(true);
  }
  function limparASeguir() {
    if (pos < 0 || pos >= fila.length - 1) return;
    var n = fila.length - pos - 1; fila = fila.slice(0, pos + 1);
    var ainda = {}; fila.forEach(function (x) { ainda[x] = 1; }); origem = origem.filter(function (x) { return ainda[x]; });
    desenharTudo(); dizer(plural(n, 'música saiu', 'músicas saíram') + ' da fila.'); gravarSessao(true);
  }
  function mudarAleatorio(v) {
    aleatorio = typeof v === 'boolean' ? v : !aleatorio;
    if (pos >= 0 && fila.length) fila = reordenarFila(fila, origem, pos, aleatorio, Math.random);
    gravarPref(); desenharControles(); desenharFilaSeVisivel();
  }
  function mudarRepetir() { repetir = repetir === 'off' ? 'all' : repetir === 'all' ? 'one' : 'off'; if (audio) audio.loop = repetir === 'one'; gravarPref(); desenharControles(); }
  // ---- temporizador de soneca (dormir ouvindo): pausa no fim, com o volume descendo nos últimos 15 s
  function sonecaTick() {
    if (!soneca.fim) return;
    var falta = soneca.fim - Date.now();
    if (falta <= 0) { desligarSoneca(true); return; }
    if (audio && falta < 15000) audio.volume = (mudo ? 0 : volume) * (falta / 15000);
    marcarSoneca(true, 'Soneca: faltam ' + Math.ceil(falta / 60000) + ' min');
  }
  function ligarSoneca(min) {
    desligarSoneca(false); soneca.fim = Date.now() + min * 60000; soneca.id = setInterval(sonecaTick, 1000);
    marcarSoneca(true); dizer('Soneca ligada: a música pausa em ' + min + ' min.');
  }
  function desligarSoneca(pausar) {
    clearInterval(soneca.id); var tinha = !!soneca.fim; soneca.fim = 0; soneca.id = 0;
    if (audio) audio.volume = mudo ? 0 : volume;
    marcarSoneca(false);
    if (pausar && tinha) { pausar_(); dizer('Soneca: música pausada.'); }
  }
  function marcarSoneca(on, titulo) {
    [U.soneca, U.npSoneca].forEach(function (b) { if (!b) return; b.classList.toggle('on', on); b.title = titulo || (on ? 'Soneca ligada' : 'Soneca (dormir ouvindo)'); });
  }
  function pausar_() { if (audio && !audio.paused) audio.pause(); }
  function menuSoneca(alvo) {
    var r = alvo.getBoundingClientRect(), it = [{ titulo: 'Pausar a música em' }];
    [15, 30, 45, 60, 90].forEach(function (m) { it.push({ rot: m + ' minutos', fn: function () { ligarSoneca(m); } }); });
    if (soneca.fim) { it.push('-'); it.push({ rot: 'Desligar a soneca', fn: function () { desligarSoneca(false); dizer('Soneca desligada.'); } }); }
    abrirMenu(it, r.left, r.bottom);
  }
  function mudarVolume(v, soDisplay) {
    volume = Math.max(0, Math.min(1, v)); if (volume > 0) mudo = false; else mudo = true;
    if (audio) audio.volume = mudo ? 0 : volume;
    if (!soDisplay) gravarPref(); desenharControles();
  }
  function alternarMudo() { mudo = !mudo; if (!mudo && volume === 0) volume = 0.5; if (audio) audio.volume = mudo ? 0 : volume; desenharControles(); }
  function buscarTempo(s) { if (!audio || !isFinite(audio.duration)) return; audio.currentTime = Math.max(0, Math.min(audio.duration, s)); }

  // ---- Media Session: controles do sistema (tela de bloqueio, fones, teclas de mídia)
  function sessaoMidia(reassumir) {
    if (!('mediaSession' in navigator)) return;
    var ms = navigator.mediaSession, f = porId[fila[pos]];
    function acao(n, fn) { try { ms.setActionHandler(n, fn); } catch (e) { /* ação sem suporte */ } }
    if (reassumir || !ms._paulus) {
      ms._paulus = true;
      acao('play', continuar); acao('pause', pausar); acao('previoustrack', faixaAnterior); acao('nexttrack', function () { proximaFaixa(false); });
      acao('seekbackward', function () { buscarTempo(audio.currentTime - 10); }); acao('seekforward', function () { buscarTempo(audio.currentTime + 10); });
      acao('seekto', function (d) { if (d && typeof d.seekTime === 'number') buscarTempo(d.seekTime); });
    }
    if (!f) { try { ms.metadata = null; } catch (e) { /* ok */ } return; }
    try {
      var cu = capaUrl(f.capa), tipo = capas[f.capa] && capas[f.capa].type || 'image/jpeg';
      ms.metadata = new MediaMetadata({ title: f.titulo, artist: f.artista, album: f.album, artwork: cu ? [{ src: cu, sizes: '96x96', type: tipo }, { src: cu, sizes: '256x256', type: tipo }, { src: cu, sizes: '480x480', type: tipo }] : [] });
    } catch (e2) { /* sem MediaMetadata */ }
  }

  // ================================================================ visualizador (opcional: só liga o WebAudio se a pessoa pedir)
  function ligarAnalisador() {
    if (analisador) return true;
    try {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
      ctxAudio = new AC(); var src = ctxAudio.createMediaElementSource(audio);
      analisador = ctxAudio.createAnalyser(); analisador.fftSize = 128; analisador.smoothingTimeConstant = 0.78;
      srcNo = src; src.connect(analisador); analisador.connect(ctxAudio.destination);
      return true;
    } catch (e) { analisador = null; return false; }
  }
  var bufEspectro = null, ultimoQuadro = 0;
  function desenharEspectro() {
    rafId = 0;
    var cv = U.espectro; if (!cv || !aberto || mini || vista.tipo !== 'fila' || !visualizador || !analisador) return;
    var w = cv.clientWidth, hgt = cv.clientHeight; if (!w || !hgt) { rafId = requestAnimationFrame(desenharEspectro); return; }
    if (cv.width !== w) cv.width = w; if (cv.height !== hgt) cv.height = hgt;
    var g = cv.getContext('2d'), n = 40, i, largura = w / n;
    var agoraF = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (document.hidden) return;   // segundo plano: volta sozinho pelo evento de visibilidade
    if (agoraF - ultimoQuadro < 30) { rafId = requestAnimationFrame(desenharEspectro); return; }   // ~30 quadros/s bastam e poupam bateria
    ultimoQuadro = agoraF;
    if (!bufEspectro || bufEspectro.length !== analisador.frequencyBinCount) bufEspectro = new Uint8Array(analisador.frequencyBinCount);
    var dados = bufEspectro;
    analisador.getByteFrequencyData(dados);
    g.clearRect(0, 0, w, hgt);
    if (!corEspectro) corEspectro = getComputedStyle(painel).getPropertyValue('--c').trim() || '#37e6ff';
    g.fillStyle = corEspectro;
    for (i = 0; i < n; i++) {
      var v = dados[Math.floor(i * dados.length * 0.75 / n)] / 255, bh = Math.max(2, v * hgt);
      g.globalAlpha = 0.35 + v * 0.65; g.fillRect(i * largura + 1, hgt - bh, Math.max(1, largura - 2), bh);
    }
    g.globalAlpha = 1;
    if (!audio.paused) rafId = requestAnimationFrame(desenharEspectro);
  }
  function iniciarEspectro() { if (!rafId && visualizador && analisador && !audio.paused) { corEspectro = ''; rafId = requestAnimationFrame(desenharEspectro); } }
  if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('pagehide', function () { gravarSessao(true); });
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', function () { if (document.hidden) gravarSessao(true); if (!document.hidden) { ultimoSeg = -1; if (audio) atualizarProgresso(); iniciarEspectro(); } });
  function alternarVisualizador() {
    if (!visualizador && !ligarAnalisador()) { dizer('Este navegador não deixou ligar o visualizador.'); return; }
    visualizador = !visualizador; gravarPref();
    if (srcNo && ctxAudio) { try { srcNo.disconnect(); if (visualizador) { srcNo.connect(analisador); } else { srcNo.connect(ctxAudio.destination); } } catch (e) { /* ok */ } }
    desenharCorpo(); iniciarEspectro();
  }

  // ================================================================ interface: construção
  function h(tag, at, filhos) {
    var el = document.createElement(tag);
    Object.keys(at || {}).forEach(function (k) {
      if (k === 'text') el.textContent = at[k];
      else if (k === 'class') el.className = at[k];
      else if (k === 'on') Object.keys(at.on).forEach(function (v) { el.addEventListener(v, at.on[v]); });
      else if (at[k] === false || at[k] == null) { /* desligado */ }
      else el.setAttribute(k, at[k] === true ? '' : at[k]);
    });
    (filhos || []).forEach(function (f) { if (f) el.appendChild(typeof f === 'string' ? document.createTextNode(f) : f); });
    return el;
  }
  function icone(d, extra) {   // ícone SVG de traço (mesmo estilo dos botões do cabeçalho)
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'mu-ic' + (extra ? ' ' + extra : ''));
    d.split('|').forEach(function (x) { var p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', x); s.appendChild(p); });
    return s;
  }
  var IC = {
    play: 'M7 4.5v15l12-7.5z', pausa: 'M7 4.5h3.5v15H7z|M13.5 4.5H17v15h-3.5z', prox: 'M5 5l10 7-10 7z|M18 5v14', ant: 'M19 5L9 12l10 7z|M6 5v14',
    aleat: 'M3 7h3.5c5 0 5 10 10 10H21|M3 17h3.5c1.8 0 3-1 4-2.4|M13.5 9.4C14.4 8 15.6 7 17.5 7H21|M18.5 4.5L21 7l-2.5 2.5|M18.5 14.5L21 17l-2.5 2.5',
    rep: 'M4 11V9a3 3 0 0 1 3-3h13|M17 3l3 3-3 3|M20 13v2a3 3 0 0 1-3 3H4|M7 21l-3-3 3-3',
    vol: 'M4 9v6h4l5 4V5L8 9H4z|M16.5 8.5a5 5 0 0 1 0 7|M19 6a8.5 8.5 0 0 1 0 12', mudo: 'M4 9v6h4l5 4V5L8 9H4z|M17 9l5 6|M22 9l-5 6',
    x: 'M6 6l12 12|M18 6L6 18', mini: 'M6 14l6-6 6 6', maxi: 'M6 10l6 6 6-6', mais: 'M5 12h.01|M12 12h.01|M19 12h.01',
    nota: 'M9 18V5l11-2v13|M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z|M20 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
    pessoa: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M4 21a8 8 0 0 1 16 0', disco: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z|M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
    fila: 'M4 6h16|M4 12h10|M4 18h7|M17 14l4 3-4 3z', lista: 'M4 6h12|M4 12h12|M4 18h8|M19 14v6|M16 17h6', busca: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z|M20 20l-4-4',
    relogio: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z|M12 7v5l3 2',
    barras: 'M5 20V10|M10 20V4|M15 20v-7|M20 20V8', tela: 'M4 9V4h5|M20 9V4h-5|M4 15v5h5|M20 15v5h-5', baixo: 'M6 9l6 6 6-6', volta15: 'M12 5a7 7 0 1 1-6.6 4.7|M5 4v5.5h5.5', frente15: 'M12 5a7 7 0 1 0 6.6 4.7|M19 4v5.5h-5.5', mais2: 'M12 5v14|M5 12h14', pasta: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'
  };
  function bt(cls, rotulo, d, fn, extra) {
    var b = h('button', { type: 'button', class: 'mu-b ' + cls, 'aria-label': rotulo, title: rotulo, on: { click: fn } });
    b.appendChild(icone(d)); if (extra) b.appendChild(h('span', { class: 'mu-b-t', text: extra })); return b;
  }
  function capaEl(id, cls) {
    var c = h('span', { class: 'mu-capa ' + (cls || ''), 'aria-hidden': 'true' }, [icone(IC.nota)]), u = capaUrl(id);
    if (u) { var im = h('img', { src: u, alt: '', loading: 'lazy', decoding: 'async' }); im.addEventListener('error', function () { im.remove(); }); c.appendChild(im); }
    return c;
  }
  function dizer(t, continuo) {
    status = t; if (U.status) U.status.textContent = t;
    if (!continuo) setTimeout(function () { if (status === t) { status = ''; resumoRodape(); } }, 5000);
  }

  var CSS = [
    '#mu.tocando{color:var(--a,#ffb347);border-color:var(--a,#ffb347)}#mu.tocando svg{animation:mu-pulsa 1.1s ease-in-out infinite alternate}@keyframes mu-pulsa{to{transform:scale(1.18)}}',
    '.mu-pn{position:fixed;z-index:9150;top:calc(var(--hh,78px) + var(--sat,0px) + 8px);left:0;right:0;margin:0 auto;width:min(1000px,calc(100vw - 20px));height:min(680px,calc(100vh - var(--hh,78px) - var(--sat,0px) - 22px));height:min(680px,calc(100dvh - var(--hh,78px) - var(--sat,0px) - 22px));display:flex;flex-direction:column;border:1px solid var(--c,#37e6ff);border-radius:14px;background:var(--bg,#02070c);color:var(--t,#d6f7ff);font-family:var(--hud,system-ui,sans-serif);box-shadow:0 18px 60px #000b;overflow:hidden}',
    '.mu-pn[hidden]{display:none}.mu-pn *{box-sizing:border-box}.mu-pn button,.mu-pn input{font:inherit;color:inherit}',
    '.mu-pn.mini{left:auto;right:10px;width:min(460px,calc(100vw - 20px));height:auto}.mu-pn.mini .mu-corpo,.mu-pn.mini .mu-rod{display:none}',
    '.mu-top{display:flex;align-items:center;gap:12px;padding:10px 12px;border-bottom:1px solid var(--bd,#37e6ff33);background:var(--panel,#081c26);flex-wrap:wrap}',
    '.mu-ctl,.mu-dir,.mu-vol{display:flex;align-items:center;gap:6px;flex:none}.mu-disp{flex:1 1 280px;min-width:0;display:flex;align-items:center;gap:10px;padding:6px 10px;border:1px solid var(--bd,#37e6ff33);border-radius:10px;background:var(--bg,#02070c)}',
    '.mu-b{display:inline-grid;place-items:center;grid-auto-flow:column;gap:6px;min-width:40px;height:40px;padding:0 8px;border:1px solid transparent;border-radius:10px;background:transparent;cursor:pointer;color:var(--c,#37e6ff)}',
    '.mu-b:hover{border-color:var(--bd2,#37e6ff66);background:var(--panel2,#0e2938)}.mu-b:focus-visible,.mu-l:focus-visible,.mu-lado button:focus-visible,.mu-card:focus-visible{outline:2px solid var(--c,#37e6ff);outline-offset:1px}',
    '.mu-b.on{background:var(--c,#37e6ff);color:#02121a}.mu-b.grande{width:48px;height:48px;border-radius:50%;border:1px solid var(--c,#37e6ff)}.mu-b-t{font-size:12px;font-weight:700}',
    '.mu-ic{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}.mu-b.grande .mu-ic,.mu-b.cheio .mu-ic{fill:currentColor}.mu-b.cheio .mu-ic{width:18px;height:18px}',
    '.mu-vol input[type=range]{width:84px}.mu-pn input[type=range]{accent-color:var(--c,#37e6ff);height:22px;margin:0;cursor:pointer}',
    '.mu-capa{display:grid;place-items:center;flex:none;width:44px;height:44px;border-radius:6px;overflow:hidden;position:relative;background:linear-gradient(135deg,var(--panel2,#0e2938),var(--bg,#02070c));border:1px solid var(--bd,#37e6ff33);color:var(--mut,#7fb7c4)}',
    '.mu-capa img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.mu-capa.g{width:150px;height:150px;border-radius:10px}.mu-capa.g .mu-ic{width:44px;height:44px}.mu-capa.m{width:34px;height:34px}.mu-capa.card{width:100%;height:auto;aspect-ratio:1;border-radius:8px}.mu-capa.card .mu-ic{width:38%;height:38%}',
    '.mu-info{flex:1;min-width:0}.mu-info b{display:block;font-size:14px;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mu-info small{display:block;font-size:12px;color:var(--mut,#7fb7c4);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.mu-prog{display:flex;align-items:center;gap:8px;margin-top:2px;font:600 11px var(--mono,monospace);color:var(--mut,#7fb7c4)}.mu-prog input{flex:1;min-width:60px}.mu-prog span{min-width:38px;text-align:center}',
    '.mu-busca{display:flex;align-items:center;gap:6px;height:36px;padding:0 10px;border:1px solid var(--bd2,#37e6ff55);border-radius:18px;background:var(--bg,#02070c);width:170px}.mu-busca input{flex:1;min-width:0;border:0;background:transparent;outline:0;font-size:14px}.mu-busca .mu-ic{width:16px;height:16px;color:var(--mut,#7fb7c4)}',
    '.mu-corpo{flex:1;min-height:0;display:flex}.mu-lado{flex:none;width:200px;padding:10px 8px;overflow:auto;border-right:1px solid var(--bd,#37e6ff33);background:var(--panel,#081c26);display:flex;flex-direction:column;gap:2px}',
    '.mu-lado h3{margin:10px 8px 4px;font:700 11px var(--mono,monospace);letter-spacing:.12em;text-transform:uppercase;color:var(--mut,#7fb7c4)}.mu-lado h3:first-child{margin-top:2px}',
    '.mu-lado .it{display:flex;align-items:center;gap:9px;width:100%;min-height:38px;padding:0 10px;border:0;border-radius:8px;background:transparent;cursor:pointer;text-align:left;font-size:14px}.mu-lado .it span.n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.mu-lado .it:hover{background:var(--panel2,#0e2938)}.mu-lado .it.on{background:var(--c,#37e6ff);color:#02121a;font-weight:700}.mu-lado .it small{font-size:11px;opacity:.7}.mu-lado .it.alvo{outline:2px dashed var(--a,#ffb347)}',
    '.mu-lado .it .mu-ic{width:18px;height:18px;flex:none}.mu-pl{display:flex;align-items:center}.mu-pl .it{flex:1;min-width:0}.mu-pl .ed{flex:none;width:32px;height:32px;border:0;border-radius:6px;background:transparent;cursor:pointer;opacity:.0;color:var(--mut,#7fb7c4)}.mu-pl:hover .ed,.mu-pl .ed:focus-visible{opacity:1}.mu-pl .ed .mu-ic{width:16px;height:16px}',
    '.mu-main{flex:1;min-width:0;display:flex;flex-direction:column}.mu-cab{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 14px 8px}.mu-cab>div:first-child{flex:1 1 200px;min-width:0}.mu-cab h2{margin:0;font-size:19px;letter-spacing:.02em;overflow-wrap:anywhere}.mu-cab small{display:block;font-size:12px;color:var(--mut,#7fb7c4);margin-top:2px}',
    '.mu-cab-ac{display:flex;gap:6px;flex-wrap:wrap}.mu-cab-ac .mu-b{height:36px;border-color:var(--bd2,#37e6ff55)}.mu-cab-ac .mu-b.on{border-color:var(--c,#37e6ff)}',
    '.mu-vazio{margin:auto;max-width:420px;padding:30px 20px;text-align:center;color:var(--mut,#7fb7c4);line-height:1.55}.mu-vazio .mu-ic{width:54px;height:54px;margin-bottom:8px}.mu-vazio .mu-b{margin-top:12px;border-color:var(--c,#37e6ff);height:44px}',
    '.mu-scroll{flex:1;min-height:0;overflow:auto;padding:0 8px 8px}.mu-hd,.mu-l{display:grid;grid-template-columns:38px minmax(0,2.2fr) minmax(0,1.3fr) minmax(0,1.3fr) 58px 38px;align-items:center;column-gap:8px}',
    '.mu-hd{position:sticky;top:0;z-index:2;background:var(--bg,#02070c);border-bottom:1px solid var(--bd2,#37e6ff55);font:700 11px var(--mono,monospace);letter-spacing:.08em;text-transform:uppercase;color:var(--mut,#7fb7c4)}',
    '.mu-hd button{height:32px;padding:0 6px;border:0;background:transparent;text-align:left;cursor:pointer;text-transform:inherit;letter-spacing:inherit;font:inherit;color:inherit;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mu-hd button:hover,.mu-hd button[aria-sort]{color:var(--c,#37e6ff)}.mu-hd .d{text-align:right}',
    '.mu-l{min-height:44px;padding:2px 0;border-radius:6px;font-size:14px;cursor:default;content-visibility:auto;contain-intrinsic-size:auto 44px;-webkit-user-select:none;user-select:none}.mu-l:nth-child(even){background:#ffffff08}.mu-l:hover{background:var(--panel2,#0e2938)}',
    '.mu-l.sel{outline:1px solid var(--bd2,#37e6ff88);background:var(--panel2,#0e2938)}.mu-l.tocando{color:var(--c,#37e6ff);font-weight:700}.mu-l>span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:0 6px}',
    '.mu-l .num{text-align:center;color:var(--mut,#7fb7c4);font-size:12px;padding:0}.mu-l .t b{font-weight:inherit}.mu-l .t small{display:none;font-size:12px;font-weight:400;color:var(--mut,#7fb7c4);overflow:hidden;text-overflow:ellipsis}.mu-l .d{text-align:right;font-variant-numeric:tabular-nums;color:var(--mut,#7fb7c4)}',
    '.mu-l .mx{width:34px;height:34px;padding:0;border:0;border-radius:6px;background:transparent;cursor:pointer;color:var(--mut,#7fb7c4)}.mu-l .mx:hover{background:var(--bd,#37e6ff33);color:var(--t,#d6f7ff)}.mu-l .mx .mu-ic{width:18px;height:18px}',
    '.mu-l.off{opacity:.55}.mu-l.off .t small{display:block;color:var(--c,#37e6ff)}',
    '.mu-aviso{display:flex;align-items:center;gap:8px 12px;flex-wrap:wrap;margin:0 14px 8px;padding:8px 12px;border:1px solid var(--bd2,#37e6ff55);border-radius:8px;background:var(--panel2,#0e2938);font-size:13px;line-height:1.45}.mu-aviso p{margin:0;flex:1 1 220px;min-width:0}.mu-aviso .mu-b{height:34px}',
    '.mu-eq{display:inline-flex;align-items:flex-end;gap:2px;height:14px}.mu-eq i{display:block;width:3px;background:var(--c,#37e6ff);height:30%;animation:mu-eq .8s ease-in-out infinite alternate}.mu-eq i:nth-child(2){animation-delay:.25s}.mu-eq i:nth-child(3){animation-delay:.5s}.mu-eq.pausa i{animation-play-state:paused}@keyframes mu-eq{to{height:100%}}',
    '.mu-grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:14px;padding:6px 8px 10px}.mu-card{display:flex;flex-direction:column;gap:6px;padding:8px;border:1px solid transparent;border-radius:10px;background:transparent;cursor:pointer;text-align:left}.mu-card:hover{background:var(--panel2,#0e2938);border-color:var(--bd,#37e6ff33)}.mu-card b{font-size:13px;line-height:1.25;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.mu-card small{font-size:12px;color:var(--mut,#7fb7c4);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.mu-art{display:flex;align-items:center;gap:12px;width:100%;min-height:52px;padding:4px 10px;border:0;border-bottom:1px solid var(--bd,#37e6ff22);background:transparent;cursor:pointer;text-align:left;font-size:15px}.mu-art:hover{background:var(--panel2,#0e2938)}.mu-art span.n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mu-art small{color:var(--mut,#7fb7c4);font-size:12px}',
    '.mu-agora{display:flex;gap:16px;align-items:stretch;padding:4px 8px 12px;flex-wrap:wrap}.mu-agora .esp{flex:1 1 200px;min-height:110px;display:flex;flex-direction:column;justify-content:flex-end;gap:6px;min-width:0}.mu-agora canvas{width:100%;height:100px;display:block;border-radius:8px;background:var(--panel,#081c26)}.mu-agora .esp p{margin:0;font-size:12px;color:var(--mut,#7fb7c4)}.mu-agora .esp h3{margin:0;font-size:17px;overflow-wrap:anywhere}',
    '.mu-rod{display:flex;align-items:center;gap:10px;padding:7px 14px;border-top:1px solid var(--bd,#37e6ff33);background:var(--panel,#081c26);font:600 11px var(--mono,monospace);color:var(--mut,#7fb7c4)}.mu-rod span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.mu-menu{position:absolute;z-index:10;min-width:210px;max-width:290px;max-height:70%;overflow:auto;padding:5px;border:1px solid var(--bd2,#37e6ff88);border-radius:10px;background:var(--panel,#081c26);box-shadow:0 12px 36px #000b}.mu-menu button{display:block;width:100%;min-height:38px;padding:0 12px;border:0;border-radius:6px;background:transparent;text-align:left;cursor:pointer;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mu-menu button:hover,.mu-menu button:focus-visible{background:var(--c,#37e6ff);color:#02121a;outline:0}.mu-menu h4{margin:6px 12px 2px;font:700 10px var(--mono,monospace);letter-spacing:.1em;text-transform:uppercase;color:var(--mut,#7fb7c4)}.mu-menu hr{border:0;border-top:1px solid var(--bd,#37e6ff33);margin:4px 0}.mu-menu button.perigo{color:var(--red,#ff6b5e)}',
    '.mu-solta{position:absolute;inset:0;z-index:8;display:grid;place-items:center;background:var(--bg,#02070cdd);opacity:.94;border:3px dashed var(--c,#37e6ff);border-radius:14px;font-size:20px;font-weight:700;color:var(--c,#37e6ff);pointer-events:none}.mu-solta[hidden]{display:none}',
    '.mu-mod{position:absolute;inset:0;z-index:9;display:grid;place-items:center;padding:14px;background:#000a}.mu-mod form{width:min(400px,100%);padding:16px;border:1px solid var(--c,#37e6ff);border-radius:12px;background:var(--bg,#02070c)}.mu-mod h3{margin:0 0 8px;font-size:17px}.mu-mod p{margin:0 0 10px;font-size:14px;line-height:1.5;overflow-wrap:anywhere}.mu-mod label{display:block;margin:8px 0 2px;font-size:12px;color:var(--mut,#7fb7c4)}.mu-mod input{width:100%;height:40px;padding:0 10px;border:1px solid var(--bd2,#37e6ff66);border-radius:8px;background:var(--panel,#081c26)}.mu-mod .bs{display:flex;gap:8px;justify-content:flex-end;margin-top:14px}.mu-mod .bs button{min-height:42px;padding:0 16px;border-radius:8px;border:1px solid var(--bd2,#37e6ff66);background:transparent;cursor:pointer}.mu-mod .bs button.sim{background:var(--c,#37e6ff);color:#02121a;font-weight:700;border-color:var(--c,#37e6ff)}',
    '.mu-np{position:absolute;inset:0;z-index:7;display:flex;flex-direction:column;background:var(--bg,#02070c);overflow:hidden}.mu-np[hidden]{display:none}',
    '.mu-np-fundo{position:absolute;inset:-40px;background-size:cover;background-position:center;filter:blur(40px) saturate(1.3);opacity:.34;transform:translateZ(0);pointer-events:none}',
    '.mu-np-in{position:relative;flex:1;min-height:0;display:flex;flex-direction:column;gap:10px;overflow-y:auto;overscroll-behavior:contain;padding:6px 20px calc(18px + env(safe-area-inset-bottom,0px))}',
    '.mu-np-top{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:52px;touch-action:none}.mu-np-top .tit{flex:1;text-align:center;font:700 12px var(--mono,monospace);letter-spacing:.14em;text-transform:uppercase;color:var(--mut,#7fb7c4)}',
    '.mu-np-corpo{flex:1;min-height:0;display:flex;flex-direction:column;gap:16px;justify-content:center}.mu-np-cena{flex:0 1 auto;display:flex;align-items:center;justify-content:center;touch-action:pan-y;cursor:pointer;will-change:transform}',
    '.mu-capa.np{flex:none;width:min(78vw,420px);height:min(78vw,420px);width:min(78vw,44dvh,420px);height:min(78vw,44dvh,420px);border-radius:18px;border:0;box-shadow:0 22px 56px #000b}.mu-capa.np .mu-ic{width:32%;height:32%}',
    '.mu-np-dir{display:flex;flex-direction:column;gap:12px;width:100%;max-width:460px;margin:0 auto;min-width:0}',
    '.mu-np-info{text-align:center;min-width:0}.mu-np-info b{display:block;font-size:21px;line-height:1.25;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.mu-np-info span{display:block;margin-top:3px;font-size:14px;color:var(--mut,#7fb7c4);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.mu-np-prog .tm{display:flex;justify-content:space-between;margin-top:-4px;font:600 12px var(--mono,monospace);color:var(--mut,#7fb7c4);font-variant-numeric:tabular-nums}',
    '.mu-np input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:40px;margin:0;background:transparent;cursor:pointer;--p:0%}',
    '.mu-np input[type=range]::-webkit-slider-runnable-track{height:6px;border-radius:3px;background:linear-gradient(to right,var(--c,#37e6ff) var(--p),rgba(255,255,255,.2) var(--p))}.mu-np input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:20px;height:20px;margin-top:-7px;border-radius:50%;border:0;background:#fff;box-shadow:0 1px 6px #0009}',
    '.mu-np input[type=range]::-moz-range-track{height:6px;border-radius:3px;background:rgba(255,255,255,.2)}.mu-np input[type=range]::-moz-range-progress{height:6px;border-radius:3px;background:var(--c,#37e6ff)}.mu-np input[type=range]::-moz-range-thumb{width:20px;height:20px;border:0;border-radius:50%;background:#fff}',
    '.mu-np-trans{display:flex;align-items:center;justify-content:space-between;gap:4px}.mu-np-trans .mu-b{width:54px;height:54px;border-radius:50%}.mu-np-trans .mu-b .mu-ic{width:24px;height:24px}.mu-np-trans .mu-b.grande{width:76px;height:76px;background:var(--c,#37e6ff);color:#02121a;border-color:var(--c,#37e6ff)}.mu-np-trans .mu-b.grande .mu-ic{width:32px;height:32px}',
    '.mu-np-sec{display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap}.mu-np-sec .mu-b{height:46px;min-width:50px;border-color:var(--bd2,#37e6ff55);border-radius:23px;padding:0 14px}.mu-np-sec .mu-vel{font:700 14px var(--mono,monospace);min-width:64px}.mu-np-sec .mu-b.on,.mu-np-sec .mu-vel.on{border-color:var(--c,#37e6ff)}',
    '.mu-np-vol{display:flex;align-items:center;gap:10px;color:var(--mut,#7fb7c4)}.mu-np-vol .mu-ic{flex:none}',
    '.mu-pilula{position:fixed;z-index:5;right:10px;top:calc(var(--hh,78px) + var(--sat,0px) + 6px);width:min(350px,calc(100vw - 20px));height:56px;display:flex;align-items:center;gap:2px;padding:4px 6px 4px 5px;border:1px solid var(--bd2,#37e6ff66);border-radius:28px;background:var(--panel,#081c26);box-shadow:0 10px 30px #000b;color:var(--t,#d6f7ff);font-family:var(--hud,system-ui,sans-serif);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}',
    '.mu-pilula[hidden]{display:none}.mu-pilula *{box-sizing:border-box}.mu-pilula .pl-abrir{flex:1;min-width:0;display:flex;align-items:center;gap:10px;height:48px;padding:0;border:0;border-radius:24px;background:transparent;color:inherit;text-align:left;cursor:pointer;font:inherit}',
    '.mu-pilula .mu-capa{width:44px;height:44px;border-radius:50%}.mu-pilula .pl-info{flex:1;min-width:0}.mu-pilula .pl-info b{display:block;font-size:14px;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mu-pilula .pl-info small{display:block;font-size:12px;color:var(--mut,#7fb7c4);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.mu-pilula .mu-b{flex:none;min-width:44px;height:44px;border-radius:50%;padding:0;border:0;background:transparent;color:var(--c,#37e6ff);cursor:pointer}.mu-pilula .mu-b.cheio .mu-ic{width:22px;height:22px}',
    '@media(hover:hover) and (pointer:fine){.mu-pilula{display:none!important}}',
    '@media(max-width:760px){.mu-pn{top:calc(var(--hh,56px) + var(--sat,0px) + 4px);bottom:6px;left:6px;right:6px;width:auto;height:auto}.mu-pn.mini{bottom:auto;left:6px;right:6px;width:auto}',
    '.mu-top{gap:6px 8px;padding:8px;flex-wrap:wrap;overflow:hidden}.mu-disp{order:1;flex:1 1 0;min-width:0;padding:5px 8px}.mu-ctl{order:2}.mu-ctl .mu-b:first-child{display:none}.mu-vol{display:none}.mu-dir{order:3;flex:1 1 100%;min-width:0;gap:6px}.mu-dir .sec{display:none}.mu-busca{flex:1 1 auto;width:auto;min-width:0}.mu-dir .mu-b{flex:none}',
    '.mu-pn.mini .mu-busca{display:none}.mu-pn.mini .mu-dir{flex:0 0 auto;order:3}.mu-pn.mini .mu-top{flex-wrap:nowrap}',
    '.mu-corpo{flex-direction:column}.mu-lado{flex-direction:row;width:auto;overflow-x:auto;overflow-y:hidden;border-right:0;border-bottom:1px solid var(--bd,#37e6ff33);padding:6px;gap:4px;align-items:center}.mu-lado h3{display:none}.mu-lado .it{width:auto;white-space:nowrap;flex:none}.mu-lado .it small{display:none}.mu-pl{flex:none}.mu-pl .ed{opacity:1;width:28px}',
    '.mu-hd,.mu-l{grid-template-columns:30px minmax(0,1fr) 50px 36px}.mu-hd .a,.mu-hd .b,.mu-l .a,.mu-l .b{display:none}.mu-l .t small{display:block}.mu-l{min-height:52px}.mu-cab h2{font-size:17px}.mu-capa.g{width:110px;height:110px}.mu-grade{grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px}}',
    '@media(hover:none){.mu-vol input{display:none}}',
    '@media(pointer:coarse){.mu-pn{top:calc(var(--hh,56px) + var(--sat,0px) + 4px);bottom:6px;left:6px;right:6px;width:auto;height:auto;touch-action:manipulation;overscroll-behavior:contain}.mu-pn.mini{bottom:auto}.mu-b{min-width:46px;height:46px}.mu-b.grande{width:52px;height:52px}.mu-pn input[type=range]{height:34px}.mu-lado .it{min-height:46px}.mu-l{min-height:54px}.mu-l .mx{width:44px;height:44px}.mu-pl .ed{opacity:1;width:40px;height:40px}.mu-menu button{min-height:46px}.mu-cab-ac .mu-b{height:44px}}',
    '@media(orientation:landscape) and (min-width:700px) and (max-height:620px),(orientation:landscape) and (min-width:1000px){.mu-np-in{padding-left:max(20px,env(safe-area-inset-left,0px));padding-right:max(20px,env(safe-area-inset-right,0px))}.mu-np-corpo{flex-direction:row;align-items:center;gap:32px}.mu-np-cena{flex:0 0 auto}.mu-capa.np{width:min(52vh,360px);height:min(52vh,360px);width:min(52dvh,360px);height:min(52dvh,360px)}.mu-np-dir{flex:1;max-width:520px;margin:0}.mu-np-trans .mu-b.grande{width:68px;height:68px}}',
    '@media(pointer:coarse) and (orientation:landscape) and (max-height:520px){.mu-pn:not(.mini){top:0;bottom:0;left:0;right:0;width:auto;height:auto;border-width:0;border-radius:0;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)}.mu-top{flex-wrap:nowrap;gap:8px;padding:6px 10px}.mu-disp{flex:1 1 0}.mu-vol{display:none}.mu-dir .sec{display:none}.mu-busca{width:150px}.mu-rod{display:none}.mu-lado{width:150px}.mu-np-top{min-height:44px}.mu-np-in{gap:4px}.mu-np-info b{font-size:17px;-webkit-line-clamp:1}}',
    '@media(hover:none){.mu-np-vol{display:none}}',
    '@media(max-height:520px){.mu-agora{display:none}.mu-cab{padding:6px 12px 4px}}',
    '@media(prefers-reduced-motion:reduce){#mu.tocando svg,.mu-eq i{animation:none}}'
  ].join('');

  // ================================================================ interface: desenho
  function listaDaVista() {
    var base;
    switch (vista.tipo) {
      case 'fila': return fila.map(function (id) { return porId[id]; }).filter(Boolean);
      case 'lista': var l = listaPorId(vista.alvo); base = l ? l.ids.map(function (id) { return porId[id]; }).filter(Boolean) : []; break;
      case 'artista': base = lib.filter(function (f) { return (f._a || '') === vista.alvo; }); break;
      case 'album': base = lib.filter(function (f) { return f._k === vista.alvo; }); break;
      default: base = lib;
    }
    base = filtrar(base, busca);
    if (vista.tipo === 'lista') return ordemLista.chave ? ordenar(base, ordemLista.chave, ordemLista.dir) : base;
    if (vista.tipo === 'album') return ordenar(base, 'album', 1);
    return ordenar(base, ordem.chave, ordem.dir);
  }
  function tituloDaVista() {
    switch (vista.tipo) {
      case 'musicas': return 'Músicas'; case 'artistas': return 'Artistas'; case 'albuns': return 'Álbuns'; case 'fila': return 'Tocando agora';
      case 'lista': var l = listaPorId(vista.alvo); return l ? l.nome : 'Playlist';
      case 'artista': var a = lib.filter(function (f) { return f._a === vista.alvo; })[0]; return a ? a.artista || 'Sem artista' : 'Artista';
      case 'album': var b = lib.filter(function (f) { return f._k === vista.alvo; })[0]; return b ? b.album || 'Sem álbum' : 'Álbum';
    }
    return '';
  }
  function irPara(tipo, alvo) { vista = { tipo: tipo, alvo: alvo || '' }; ordemLista = { chave: '', dir: 1 }; if (tipo !== 'musicas' && tipo !== 'artistas' && tipo !== 'albuns') { /* mantém a busca */ } desenharTudo(); if (U.scroll) U.scroll.scrollTop = 0; }
  function desenharTudo() { if (!painel || !aberto) { atualizarBotao(); return; } desenharLado(); desenharCorpo(); resumoRodape(); atualizarBotao(); }

  function desenharLado() {
    if (!U.lado) return;
    var n = U.lado; n.textContent = '';
    function item(tipo, alvo, rot, ic, extra) {
      var on = vista.tipo === tipo && vista.alvo === (alvo || '') || (tipo === 'artistas' && vista.tipo === 'artista') || (tipo === 'albuns' && vista.tipo === 'album');
      var b = h('button', { type: 'button', class: 'it' + (on ? ' on' : ''), 'aria-current': on ? 'page' : false, on: { click: function () { irPara(tipo, alvo); } } }, [icone(IC[ic]), h('span', { class: 'n', text: rot }), extra ? h('small', { text: extra }) : null]);
      return b;
    }
    n.appendChild(h('h3', { text: 'Biblioteca' }));
    n.appendChild(item('musicas', '', 'Músicas', 'nota', String(lib.length)));
    n.appendChild(item('artistas', '', 'Artistas', 'pessoa'));
    n.appendChild(item('albuns', '', 'Álbuns', 'disco'));
    n.appendChild(item('fila', '', 'Tocando agora', 'fila', fila.length ? String(fila.length) : ''));
    n.appendChild(h('h3', { text: 'Playlists' }));
    listas.slice().sort(function (a, b) { return simples(a.nome) < simples(b.nome) ? -1 : 1; }).forEach(function (l) {
      var it = item('lista', l.id, l.nome, 'lista', String(l.ids.length));
      var ed = h('button', { type: 'button', class: 'ed', 'aria-label': 'Opções da playlist ' + l.nome, title: 'Renomear ou apagar', on: { click: function (e) { e.stopPropagation(); menuLista(l, e.currentTarget); } } }, [icone(IC.mais)]);
      var cx = h('div', { class: 'mu-pl' }, [it, ed]);
      it.addEventListener('dragover', function (e) { if (temArrasto(e)) { e.preventDefault(); it.classList.add('alvo'); } });
      it.addEventListener('dragleave', function () { it.classList.remove('alvo'); });
      it.addEventListener('drop', function (e) { it.classList.remove('alvo'); var id = e.dataTransfer && e.dataTransfer.getData('text/x-paulus-musica'); if (id) { e.preventDefault(); e.stopPropagation(); adicionarNaLista(l, [id]); } });
      n.appendChild(cx);
    });
    n.appendChild(h('button', { type: 'button', class: 'it', on: { click: novaLista } }, [icone(IC.mais2), h('span', { class: 'n', text: 'Nova playlist' })]));
  }
  function temArrasto(e) { var t = e.dataTransfer && e.dataTransfer.types; return !!t && Array.prototype.indexOf.call(t, 'text/x-paulus-musica') >= 0; }

  function resumoRodape() {
    if (!U.status || status) return;
    var total = lib.reduce(function (s, f) { return s + (f.dur || 0); }, 0), bytes = lib.reduce(function (s, f) { return s + (f.tam || 0); }, 0);
    U.status.textContent = lib.length ? plural(lib.length, 'música', 'músicas') + ' · ' + tempoLongo(total) + ' · ' + tamanho(bytes) + (semBD ? ' · lista não será guardada ao fechar' : ' · lidas direto do aparelho, sem cópia') : 'Biblioteca vazia';
  }

  function cabecalho(titulo, sub, acoes) {
    return h('div', { class: 'mu-cab' }, [h('div', {}, [h('h2', { text: titulo }), sub ? h('small', { text: sub }) : null]), h('div', { class: 'mu-cab-ac' }, acoes || [])]);
  }
  function acoesImportar() {
    var a = [bt('', 'Adicionar músicas do aparelho', IC.mais2, abrirSeletor, 'Adicionar músicas')];
    if (U.pasta || (typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function')) a.push(bt('', 'Adicionar uma pasta inteira', IC.pasta, abrirPasta, 'Pasta'));
    return a;
  }
  function aviso() {   // faixas que precisam de permissão/arquivo, e cópias antigas que ainda ocupam o navegador
    var c = contagens(); if (!c.perm && !c.off && !c.legado) return null;
    var caixa = h('div', { class: 'mu-aviso', role: 'status' });
    if (c.perm || c.off) {
      var t = [];
      if (c.perm) t.push(plural(c.perm, 'música precisa', 'músicas precisam') + ' de permissão para ser lida do celular.');
      if (c.off) t.push(plural(c.off, 'música está sem arquivo', 'músicas estão sem arquivo') + ': escolha-as de novo no celular para tocar (o Paulus reconhece pelo nome e tamanho).');
      caixa.appendChild(h('p', { text: t.join(' ') }));
      caixa.appendChild(bt('', c.perm ? 'Permitir acesso' : 'Reconectar', IC.mais2, reconectar, c.perm ? 'Permitir acesso' : 'Reconectar'));
    }
    if (c.legado) {
      var bytes = lib.reduce(function (n, f) { return n + (fontes[f.id] && fontes[f.id].legado ? f.tam || 0 : 0); }, 0);
      caixa.appendChild(h('p', { text: plural(c.legado, 'música ainda está copiada', 'músicas ainda estão copiadas') + ' no navegador (' + tamanho(bytes) + '). Libere esse espaço: o áudio passa a ser lido direto do celular.' }));
      caixa.appendChild(bt('', 'Liberar espaço', IC.x, function () {
        modal({ titulo: 'Liberar espaço', texto: 'Apagar as ' + tamanho(bytes) + ' de cópias guardadas no navegador? As músicas continuam na lista (com capa e playlists). Para tocar, toque em Reconectar e escolha os arquivos do celular de novo. Os arquivos originais não são alterados.', sim: 'Apagar cópias' }).then(function (ok) { if (ok) liberarEspaco(); });
      }, 'Liberar espaço'));
    }
    return caixa;
  }
  function vazio() {
    var m = h('div', { class: 'mu-vazio' }, [icone(IC.nota), h('p', { text: 'Sua biblioteca está vazia. Toque em Adicionar músicas e escolha os arquivos do celular. As músicas continuam onde estão: o Paulus não copia nada e só guarda título, artista e capa pequena, lidos do próprio arquivo. Nada é enviado pela internet.' })]);
    m.appendChild(bt('', 'Adicionar músicas do aparelho', IC.mais2, abrirSeletor, 'Adicionar músicas'));
    return m;
  }

  var pintura = 0;
  function desenharCorpo() {
    if (!U.main) return;
    var c = U.main; c.textContent = ''; linhas = {}; U.espectro = null; U.scroll = null; pintura++;
    var t = vista.tipo, q = busca;
    if (!lib.length && !listas.length && t !== 'fila') { c.appendChild(cabecalho('Músicas', '', acoesImportar())); c.appendChild(vazio()); return; }
    if (t === 'artistas') {
      var gA = agrupar(filtrar(lib, q), function (f) { return f._a; }).sort(function (a, b) { return a.chave === '' ? 1 : b.chave === '' ? -1 : a.chave < b.chave ? -1 : 1; });
      c.appendChild(cabecalho('Artistas', plural(gA.length, 'artista', 'artistas'), acoesImportar()));
      var sc = h('div', { class: 'mu-scroll' }); U.scroll = sc;
      gA.forEach(function (g) {
        var f0 = g.faixas.filter(function (f) { return f.capa; })[0] || g.faixas[0];
        sc.appendChild(h('button', { type: 'button', class: 'mu-art', on: { click: function () { irPara('artista', g.chave); } } }, [capaEl(f0.capa, 'm'), h('span', { class: 'n', text: f0.artista || 'Sem artista' }), h('small', { text: plural(g.faixas.length, 'música', 'músicas') })]));
      });
      if (!gA.length) sc.appendChild(h('p', { class: 'mu-vazio', text: 'Nenhum artista encontrado.' }));
      c.appendChild(sc); return;
    }
    if (t === 'albuns') {
      var gB = agrupar(filtrar(lib, q), function (f) { return f._k; }).sort(function (a, b) { var x = a.faixas[0]._b, y = b.faixas[0]._b; return x === '' ? 1 : y === '' ? -1 : x < y ? -1 : 1; });
      c.appendChild(cabecalho('Álbuns', plural(gB.length, 'álbum', 'álbuns'), acoesImportar()));
      var sc2 = h('div', { class: 'mu-scroll' }), gr = h('div', { class: 'mu-grade' }); U.scroll = sc2;
      gB.forEach(function (g) {
        var f0 = g.faixas.filter(function (f) { return f.capa; })[0] || g.faixas[0];
        var artistas = {}; g.faixas.forEach(function (f) { artistas[f._a] = 1; });
        var nome = f0.albArtista || (Object.keys(artistas).length > 1 ? 'Vários artistas' : f0.artista || 'Sem artista');
        gr.appendChild(h('button', { type: 'button', class: 'mu-card', on: { click: function () { irPara('album', g.chave); } } }, [capaEl(f0.capa, 'card'), h('b', { text: f0.album || 'Sem álbum' }), h('small', { text: nome })]));
      });
      sc2.appendChild(gr); if (!gB.length) sc2.appendChild(h('p', { class: 'mu-vazio', text: 'Nenhum álbum encontrado.' }));
      c.appendChild(sc2); return;
    }
    // ---- visões com tabela de músicas
    var itens = listaDaVista(), total = itens.reduce(function (s, f) { return s + (f.dur || 0); }, 0);
    var sub = plural(itens.length, 'música', 'músicas') + (itens.length ? ' · ' + tempoLongo(total) : '') + (q ? ' · filtro: "' + q + '"' : '');
    var ac = [];
    if (itens.length && t !== 'fila') { ac.push(bt('', 'Tocar', IC.play, function () { tocarVista(false); }, 'Tocar')); ac.push(bt('', 'Tocar em ordem aleatória', IC.aleat, function () { tocarVista(true); }, 'Aleatório')); }
    if (t === 'musicas') ac = ac.concat(acoesImportar());
    if (t === 'fila') { ac.push(bt(visualizador ? 'on' : '', 'Visualizador de áudio', IC.barras, alternarVisualizador, 'Visualizador')); if (pos >= 0 && pos < fila.length - 1) ac.push(bt('', 'Tirar da fila tudo o que vem depois da música atual', IC.x, limparASeguir, 'Limpar a seguir')); }
    var titulo = tituloDaVista();
    if (t === 'artista' || t === 'album') { ac.unshift(bt('', 'Voltar', 'M15 6l-6 6 6 6', function () { irPara(t === 'artista' ? 'artistas' : 'albuns'); }, 'Voltar')); }
    c.appendChild(cabecalho(titulo, sub, ac));
    var av = aviso(); if (av) c.appendChild(av);
    if (t === 'fila') {
      var f = porId[fila[pos]];
      if (f) {
        var esp = h('div', { class: 'esp' }, [h('h3', { text: f.titulo }), h('p', { text: [f.artista, f.album].filter(Boolean).join(' — ') })]);
        if (visualizador) { U.espectro = h('canvas', { 'aria-hidden': 'true' }); esp.appendChild(U.espectro); }
        c.appendChild(h('div', { class: 'mu-agora' }, [capaEl(f.capa, 'g'), esp]));
      }
    }
    var sc3 = h('div', { class: 'mu-scroll', role: 'grid', 'aria-label': titulo }); U.scroll = sc3;
    if (!itens.length) {
      sc3.appendChild(h('p', { class: 'mu-vazio', text: q ? 'Nenhuma música encontrada para "' + q + '".' : t === 'fila' ? 'Nada tocando. Dê dois toques em uma música para começar.' : t === 'lista' ? 'Playlist vazia. Arraste músicas para ela ou use o menu ⋯ de cada música.' : 'Sem músicas aqui.' }));
      c.appendChild(sc3); return;
    }
    function cab(chave, rot, cls) {
      var ativo = t === 'lista' ? ordemLista.chave === chave : (t !== 'fila' && ordem.chave === chave), dir = t === 'lista' ? ordemLista.dir : ordem.dir;
      var b = h('button', { type: 'button', class: cls, 'aria-sort': ativo ? (dir > 0 ? 'ascending' : 'descending') : false, text: rot + (ativo ? (dir > 0 ? ' ▲' : ' ▼') : ''), disabled: t === 'fila', on: { click: function () { ordenarPor(chave); } } });
      return b;
    }
    var hd = h('div', { class: 'mu-hd', role: 'row' }, [
      h('button', { type: 'button', text: '#', title: t === 'lista' ? 'Ordem da playlist' : '', disabled: t !== 'lista', on: { click: function () { ordemLista = { chave: '', dir: 1 }; desenharCorpo(); } } }),
      cab('titulo', 'Título', 't'), cab('artista', 'Artista', 'a'), cab('album', 'Álbum', 'b'), cab('dur', 'Tempo', 'd'), h('span')
    ]);
    sc3.appendChild(hd);
    var PRIMEIRAS = 100, LOTE = 250, minha = pintura;
    var frag = document.createDocumentFragment();
    itens.slice(0, PRIMEIRAS).forEach(function (f, i) { frag.appendChild(linha(f, i + 1)); });
    sc3.appendChild(frag); c.appendChild(sc3);
    var proxima = PRIMEIRAS;
    (function resto() {
      if (minha !== pintura || proxima >= itens.length || !sc3.parentNode) return;
      var fr = document.createDocumentFragment(), ate = Math.min(itens.length, proxima + LOTE);
      for (; proxima < ate; proxima++) fr.appendChild(linha(itens[proxima], proxima + 1));
      sc3.appendChild(fr);
      setTimeout(resto, 16);
    })();
    iniciarEspectro();
  }
  function ordenarPor(chave) {
    if (vista.tipo === 'lista') ordemLista = { chave: chave, dir: ordemLista.chave === chave ? -ordemLista.dir : 1 };
    else { ordem = { chave: chave, dir: ordem.chave === chave ? -ordem.dir : (chave === 'dur' || chave === 'add' ? -1 : 1) }; gravarPref(); }
    desenharCorpo();
  }
  function linha(f, i) {
    var atual = fila[pos] === f.id, est = estadoDe(f.id);
    var num = h('span', { class: 'num', role: 'gridcell' });
    if (atual) num.appendChild(h('span', { class: 'mu-eq' + (audio && audio.paused ? ' pausa' : ''), 'aria-label': 'Tocando' }, [h('i'), h('i'), h('i')])); else num.textContent = String(i);
    var el = h('div', { class: 'mu-l' + (atual ? ' tocando' : '') + (est !== 'ok' ? ' off' : '') + (sel === f.id ? ' sel' : ''), role: 'row', 'data-id': f.id, tabindex: '-1', draggable: COM_MOUSE ? 'true' : false, 'aria-selected': sel === f.id ? 'true' : 'false' }, [
      num,
      h('span', { class: 't', role: 'gridcell' }, [h('b', { text: f.titulo }), h('small', { text: est === 'off' ? 'sem arquivo — toque em Reconectar' : est === 'perm' ? 'falta permitir o acesso' : [f.artista, f.album].filter(Boolean).join(' — ') })]),
      h('span', { class: 'a', role: 'gridcell', text: f.artista }), h('span', { class: 'b', role: 'gridcell', text: f.album }),
      h('span', { class: 'd', role: 'gridcell', text: tempo(f.dur) }),
      h('button', { type: 'button', class: 'mx', 'aria-label': 'Mais opções de ' + f.titulo, 'data-mx': '1' }, [icone(IC.mais)])
    ]);
    linhas[f.id] = el; return el;
  }
  function atualizarLinha(f) {
    var el = linhas[f.id]; if (!el || !el.parentNode) return;
    var n = linha(f, Array.prototype.indexOf.call(el.parentNode.children, el)); el.parentNode.replaceChild(n, el);
  }
  function marcarTocando() {
    if (!U.main) return;
    var novo = fila[pos] || '';
    function marca(el, atual) {
      var num = el.querySelector('.num'); el.classList.toggle('tocando', atual);
      if (atual && num && !num.querySelector('.mu-eq')) { num.textContent = ''; num.appendChild(h('span', { class: 'mu-eq' + (audio.paused ? ' pausa' : '') }, [h('i'), h('i'), h('i')])); }
      else if (!atual && num && num.querySelector('.mu-eq')) { var k = Array.prototype.indexOf.call(el.parentNode.children, el); num.textContent = String(k); }
    }
    var antes = U.main.querySelectorAll('.mu-l.tocando'), j;
    for (j = 0; j < antes.length; j++) if (antes[j].getAttribute('data-id') !== novo) marca(antes[j], false);
    if (novo && linhas[novo]) marca(linhas[novo], true);
    if (vista.tipo === 'fila') desenharCorpo();
  }
  function desenharFilaSeVisivel() { desenharLado(); if (vista.tipo === 'fila') desenharCorpo(); }

  // ---- controles do topo
  function mostrarFaixa() {
    sessaoMidia();
    if (!U.titulo) return;
    var f = porId[fila[pos]];
    U.titulo.textContent = f ? f.titulo : 'Nada tocando';
    U.sub.textContent = f ? [f.artista, f.album].filter(Boolean).join(' — ') || 'Artista desconhecido' : lib.length ? 'Escolha uma música ou toque em Tocar' : 'Adicione MP3 para começar';
    var nova = capaEl(f && f.capa, ''); U.capa.parentNode.replaceChild(nova, U.capa); U.capa = nova;
    ultimoSeg = -1; ultimoMilesimo = -1; atualizarProgresso(); atualizarNP(); atualizarPilula();
  }
  var ultimoSeg = -1, ultimoMilesimo = -1;
  function atualizarProgresso() {
    if (!U.barra) return;
    var d = audio && isFinite(audio.duration) ? audio.duration : 0, t = audio ? audio.currentTime : 0;
    if (!d) { var f = porId[fila[pos]]; d = f ? f.dur || 0 : 0; }
    var agora = Date.now();
    if (aberto && !document.hidden) {   // fechado ou em segundo plano: nada para pintar
      var seg = Math.floor(t), mil = d ? Math.round(t / d * 1000) : 0;
      if (seg !== ultimoSeg) {
        ultimoSeg = seg;
        if (npAberto && !arrastando) { U.npT0.textContent = tempo(t); U.npT1.textContent = d ? '-' + tempo(Math.max(0, d - t)) : '--:--'; U.npBarra.setAttribute('aria-valuetext', tempo(t) + ' de ' + (d ? tempo(d) : 'tempo desconhecido')); }
        U.t0.textContent = tempo(t); U.t1.textContent = d ? '-' + tempo(Math.max(0, d - t)) : '--:--';
        U.barra.setAttribute('aria-valuetext', tempo(t) + ' de ' + (d ? tempo(d) : 'tempo desconhecido'));
      }
      if (!arrastando && mil !== ultimoMilesimo) { ultimoMilesimo = mil; U.barra.value = String(mil); if (U.npBarra) { U.npBarra.value = String(mil); pintarBarra(U.npBarra); } }
    }
    gravarSessao(false);
    if (agora - ultimaPos > 1000 && d && 'mediaSession' in navigator && navigator.mediaSession.setPositionState) {
      ultimaPos = agora; try { navigator.mediaSession.setPositionState({ duration: d, position: Math.min(t, d), playbackRate: audio.playbackRate || 1 }); } catch (e) { /* ok */ }
    }
  }
  function estadoToque() {
    var tocando = !!audio && !audio.paused && !audio.ended && !!audio.getAttribute('src');
    if (U.play) { U.play.replaceChild(icone(tocando ? IC.pausa : IC.play), U.play.firstChild); U.play.setAttribute('aria-label', tocando ? 'Pausar' : 'Tocar'); U.play.title = tocando ? 'Pausar (espaço)' : 'Tocar (espaço)'; }
    if (botao) { botao.classList.toggle('tocando', tocando); botao.setAttribute('aria-label', tocando && porId[fila[pos]] ? 'Música: tocando ' + porId[fila[pos]].titulo : 'Música'); }
    if ('mediaSession' in navigator) { try { navigator.mediaSession.playbackState = tocando ? 'playing' : (pos >= 0 ? 'paused' : 'none'); } catch (e) { /* ok */ } }
    if (U.main) { var eqs = U.main.querySelectorAll('.mu-eq'), q; for (q = 0; q < eqs.length; q++) eqs[q].classList.toggle('pausa', !tocando); }
    if (tocando) iniciarEspectro();
    atualizarNPControles(); atualizarPilula();
    if (tocando !== ultimoTocando) { ultimoTocando = tocando; try { window.dispatchEvent(new CustomEvent('paulus:musica', { detail: { tocando: tocando, faixa: tocando && porId[fila[pos]] ? porId[fila[pos]].titulo : '' } })); } catch (e2) { /* ok */ } }
  }
  function desenharControles() {
    if (!U.aleat) return;
    U.aleat.classList.toggle('on', aleatorio); U.aleat.setAttribute('aria-pressed', String(aleatorio)); U.aleat.title = 'Aleatório: ' + (aleatorio ? 'ligado' : 'desligado');
    U.rep.classList.toggle('on', repetir !== 'off'); U.rep.setAttribute('aria-pressed', String(repetir !== 'off'));
    var r = U.rep; r.title = 'Repetir: ' + (repetir === 'off' ? 'desligado' : repetir === 'all' ? 'toda a fila' : 'esta música'); r.setAttribute('aria-label', r.title);
    var badge = r.querySelector('.mu-b-t'); if (badge) badge.textContent = repetir === 'one' ? '1' : '';
    U.vol.value = String(Math.round((mudo ? 0 : volume) * 100));
    U.mudo.replaceChild(icone(mudo || volume === 0 ? IC.mudo : IC.vol), U.mudo.firstChild); U.mudo.setAttribute('aria-label', mudo ? 'Ativar o som' : 'Silenciar');
    U.mini.replaceChild(icone(mini ? IC.maxi : IC.mini), U.mini.firstChild); U.mini.setAttribute('aria-label', mini ? 'Expandir a biblioteca' : 'Reduzir para o mini player'); U.mini.title = U.mini.getAttribute('aria-label');
    painel.classList.toggle('mini', mini);
    atualizarNPControles();
  }
  function atualizarBotao() { if (botao) estadoToque(); }

  // ---- tela "Tocando agora" (celular e tablet): capa grande, barra grande, botões grandes e gestos
  function pintarBarra(el) { var mx = +el.max || 1000; el.style.setProperty('--p', (+el.value / mx * 100) + '%'); }
  function abrirNP() {
    if (!painel) return;
    if (mini) { mini = false; gravarPref(); desenharControles(); desenharTudo(); }
    npAberto = true; U.np.hidden = false; ultimoSeg = -1; ultimoMilesimo = -1; atualizarNP(); atualizarProgresso();
    try { U.npFechar.focus({ preventScroll: true }); } catch (e) { /* ok */ }
  }
  function fecharNP() { npAberto = false; if (U.np) U.np.hidden = true; }
  function montarNP() {
    U.npFundo = h('div', { class: 'mu-np-fundo', 'aria-hidden': 'true' });
    U.npCapa = capaEl('', 'np'); U.npCena = h('div', { class: 'mu-np-cena' }, [U.npCapa]);
    U.npTitulo = h('b'); U.npSub = h('span'); U.npT0 = h('span', { text: '0:00' }); U.npT1 = h('span', { text: '--:--' });
    U.npBarra = h('input', { type: 'range', min: '0', max: '1000', value: '0', step: '1', 'aria-label': 'Posição da música' });
    U.npBarra.addEventListener('input', function () { arrastando = true; pintarBarra(U.npBarra); var d = isFinite(audio.duration) ? audio.duration : 0; U.npT0.textContent = tempo(d * U.npBarra.value / 1000); });
    U.npBarra.addEventListener('change', function () { arrastando = false; var d = isFinite(audio.duration) ? audio.duration : 0; if (d) buscarTempo(d * U.npBarra.value / 1000); });
    U.npBarra.addEventListener('pointerup', function () { arrastando = false; });
    U.npPlay = bt('grande', 'Tocar', IC.play, alternar);
    U.npAleat = bt('', 'Aleatório', IC.aleat, function () { mudarAleatorio(); });
    U.npRep = bt('', 'Repetir', IC.rep, mudarRepetir, ' ');
    U.npVel = h('button', { type: 'button', class: 'mu-b mu-vel', text: fmtVel(vel), 'aria-label': 'Velocidade de reprodução', title: 'Velocidade (toque para trocar)', on: { click: function () { mudarVel(proximaVel(vel, VELS)); } } });
    U.npSoneca = bt('', 'Soneca (dormir ouvindo)', IC.relogio, function () { menuSoneca(U.npSoneca); });
    U.npVol = h('input', { type: 'range', min: '0', max: '100', value: '80', step: '1', 'aria-label': 'Volume', on: { input: function (e) { mudarVolume(e.target.value / 100, true); }, change: function (e) { mudarVolume(e.target.value / 100); } } });
    U.npFechar = bt('', 'Fechar a tela Tocando agora', IC.baixo, fecharNP);
    var topo = h('div', { class: 'mu-np-top' }, [U.npFechar, h('span', { class: 'tit', text: 'Tocando agora' }), bt('', 'Ver a fila', IC.fila, function () { fecharNP(); irPara('fila'); })]);
    var info = h('div', { class: 'mu-np-info' }, [U.npTitulo, U.npSub]);
    var prog = h('div', { class: 'mu-np-prog' }, [U.npBarra, h('div', { class: 'tm' }, [U.npT0, U.npT1])]);
    var trans = h('div', { class: 'mu-np-trans' }, [U.npAleat, bt('', 'Música anterior', IC.ant, faixaAnterior), U.npPlay, bt('', 'Próxima música', IC.prox, function () { proximaFaixa(false); }), U.npRep]);
    var pulos = h('div', { class: 'mu-np-sec' }, [bt('', 'Voltar 15 segundos', IC.volta15, function () { if (audio) buscarTempo(audio.currentTime - 15); }, '15'), U.npVel, U.npSoneca, bt('', 'Avançar 15 segundos', IC.frente15, function () { if (audio) buscarTempo(audio.currentTime + 15); }, '15')]);
    var volw = h('div', { class: 'mu-np-vol' }, [icone(IC.vol), U.npVol]);
    U.np = h('div', { class: 'mu-np', hidden: true, role: 'region', 'aria-label': 'Tocando agora' }, [U.npFundo, h('div', { class: 'mu-np-in' }, [topo, h('div', { class: 'mu-np-corpo' }, [U.npCena, h('div', { class: 'mu-np-dir' }, [info, prog, trans, pulos, volw])])])]);
    // deslizar a capa: esquerda = próxima, direita = anterior, toque = tocar/pausar
    var x0 = 0, dx = 0, ativo = false, mexeu = false;
    U.npCena.addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse' && e.button !== 0) return; ativo = true; mexeu = false; x0 = e.clientX; dx = 0; U.npCena.style.transition = 'none'; try { U.npCena.setPointerCapture(e.pointerId); } catch (x) { /* ok */ } });
    U.npCena.addEventListener('pointermove', function (e) { if (!ativo) return; dx = e.clientX - x0; if (Math.abs(dx) > 10) mexeu = true; if (mexeu) U.npCena.style.transform = 'translateX(' + Math.max(-140, Math.min(140, dx * 0.7)) + 'px)'; });
    function fimCapa(cancelou) {
      if (!ativo) return; ativo = false; U.npCena.style.transition = 'transform .2s ease'; U.npCena.style.transform = '';
      if (cancelou) return;
      if (dx < -60) { proximaFaixa(false); try { navigator.vibrate(8); } catch (e) { /* ok */ } }
      else if (dx > 60) { if (fila.length) tocarPos(posAnterior(fila.length, pos, repetir), true); try { navigator.vibrate(8); } catch (e2) { /* ok */ } }
      else if (!mexeu) alternar();
    }
    U.npCena.addEventListener('pointerup', function () { fimCapa(false); });
    U.npCena.addEventListener('pointercancel', function () { fimCapa(true); });
    // puxar o topo para baixo fecha a tela
    var y0 = 0, puxa = false;
    topo.addEventListener('pointerdown', function (e) { if (e.target.closest && e.target.closest('button')) return; puxa = true; y0 = e.clientY; });
    topo.addEventListener('pointerup', function (e) { if (puxa && e.clientY - y0 > 50) fecharNP(); puxa = false; });
    topo.addEventListener('pointercancel', function () { puxa = false; });
    return U.np;
  }
  function atualizarNP() {
    if (!U.np) return;
    var f = porId[fila[pos]], cid = f && f.capa || '';
    U.npTitulo.textContent = f ? f.titulo : 'Nada tocando';
    U.npSub.textContent = f ? ([f.artista, f.album].filter(Boolean).join(' — ') || 'Artista desconhecido') : lib.length ? 'Escolha uma música' : 'Adicione músicas para começar';
    if (U.npCapaId !== cid) {
      var n = capaEl(cid, 'np'); U.npCena.replaceChild(n, U.npCapa); U.npCapa = n; U.npCapaId = cid;
      var u = capaUrl(cid); U.npFundo.style.backgroundImage = u ? 'url("' + u + '")' : 'none';
    }
    atualizarNPControles();
  }
  function atualizarNPControles() {
    if (!U.np) return;
    var tocando = !!audio && !audio.paused && !audio.ended && !!audio.getAttribute('src');
    U.npPlay.replaceChild(icone(tocando ? IC.pausa : IC.play), U.npPlay.firstChild); U.npPlay.setAttribute('aria-label', tocando ? 'Pausar' : 'Tocar');
    U.npAleat.classList.toggle('on', aleatorio); U.npAleat.setAttribute('aria-pressed', String(aleatorio));
    U.npRep.classList.toggle('on', repetir !== 'off'); U.npRep.setAttribute('aria-pressed', String(repetir !== 'off'));
    var rt = 'Repetir: ' + (repetir === 'off' ? 'desligado' : repetir === 'all' ? 'toda a fila' : 'esta música'); U.npRep.title = rt; U.npRep.setAttribute('aria-label', rt);
    var bd = U.npRep.querySelector('.mu-b-t'); if (bd) bd.textContent = repetir === 'one' ? '1' : '';
    U.npVel.textContent = fmtVel(vel); U.npVel.classList.toggle('on', vel !== 1);
    U.npVol.value = String(Math.round((mudo ? 0 : volume) * 100));
  }
  // ---- mini-barra flutuante: com o painel fechado e música tocando, controla sem abrir nada
  function montarPilula() {
    U.plCapa = capaEl('', 'm'); U.plTit = h('b'); U.plSub = h('small');
    U.plPlay = bt('cheio', 'Tocar', IC.play, alternar);
    var abrir = h('button', { type: 'button', class: 'pl-abrir', 'aria-label': 'Abrir o reprodutor de música', on: { click: function () { mostrar(true); abrirNP(); } } }, [U.plCapa, h('span', { class: 'pl-info' }, [U.plTit, U.plSub])]);
    U.pilula = h('div', { class: 'mu-pilula', hidden: true, role: 'group', 'aria-label': 'Música tocando' }, [abrir, U.plPlay, bt('', 'Próxima música', IC.prox, function () { proximaFaixa(false); }), bt('', 'Esconder a mini-barra', IC.x, function () { pilulaFechada = true; atualizarPilula(); })]);
    document.body.appendChild(U.pilula);
  }
  function atualizarPilula() {
    var f = porId[fila[pos]], deve = !aberto && !!audio && !!audio.getAttribute('src') && !!f && !pilulaFechada;
    if (!deve) { if (U.pilula) U.pilula.hidden = true; return; }
    if (!U.pilula) montarPilula();
    var tocando = !audio.paused && !audio.ended, cid = f.capa || '';
    U.pilula.hidden = false;
    U.plTit.textContent = f.titulo; U.plSub.textContent = [f.artista, f.album].filter(Boolean).join(' — ') || 'Artista desconhecido';
    if (U.plCapaId !== cid) { var n = capaEl(cid, 'm'); U.plCapa.parentNode.replaceChild(n, U.plCapa); U.plCapa = n; U.plCapaId = cid; }
    U.plPlay.replaceChild(icone(tocando ? IC.pausa : IC.play), U.plPlay.firstChild); U.plPlay.setAttribute('aria-label', tocando ? 'Pausar' : 'Tocar');
  }

  // ---- menus e janelas
  function fecharMenu() { if (U.menu) { U.menu.remove(); U.menu = null; } menuAberto = false; }
  function abrirMenu(itens, x, y) {
    fecharMenu();
    var m = h('div', { class: 'mu-menu', role: 'menu' }); menuAberto = true;
    itens.forEach(function (it) {
      if (it === '-') { m.appendChild(h('hr')); return; }
      if (it.titulo) { m.appendChild(h('h4', { text: it.titulo })); return; }
      m.appendChild(h('button', { type: 'button', role: 'menuitem', class: it.perigo ? 'perigo' : '', text: it.rot, on: { click: function () { fecharMenu(); it.fn(); } } }));
    });
    painel.appendChild(m); U.menu = m;
    var r = painel.getBoundingClientRect(), w = m.offsetWidth, hh = m.offsetHeight;
    m.style.left = Math.max(4, Math.min(x - r.left, r.width - w - 4)) + 'px';
    m.style.top = Math.max(4, Math.min(y - r.top, r.height - hh - 4)) + 'px';
    var p = m.querySelector('button'); if (p) p.focus();
  }
  function menuFaixa(f, x, y) {
    var itens = [];
    if (vista.tipo === 'fila' && fila.indexOf(f.id) >= 0) {
      itens.push({ titulo: 'Fila' });
      if (fila.indexOf(f.id) > 0) itens.push({ rot: 'Mover para cima', fn: function () { moverNaFila(f.id, -1); } });
      if (fila.indexOf(f.id) < fila.length - 1) itens.push({ rot: 'Mover para baixo', fn: function () { moverNaFila(f.id, 1); } });
      itens.push({ rot: 'Tirar da fila', fn: function () { tirarDaFila(f.id); } }); itens.push('-');
    }
    itens = itens.concat([
      { rot: 'Tocar', fn: function () { tocarEm(f.id); } }, { rot: 'Tocar a seguir', fn: function () { tocarASeguir(f.id); } }, { rot: 'Adicionar à fila', fn: function () { naFila(f.id); } }, '-',
      { rot: 'Obter informações…', fn: function () { editarInfo(f); } }
    ]);
    itens.push('-'); itens.push({ titulo: 'Adicionar à playlist' });
    listas.forEach(function (l) { itens.push({ rot: l.nome, fn: function () { adicionarNaLista(l, [f.id]); } }); });
    itens.push({ rot: 'Nova playlist…', fn: function () { novaLista([f.id]); } });
    itens.push('-');
    if (vista.tipo === 'lista') { var l = listaPorId(vista.alvo); if (l) itens.push({ rot: 'Remover desta playlist', fn: function () { removerDaLista(l, f.id); } }); }
    itens.push({ rot: 'Remover da biblioteca…', perigo: true, fn: function () { modal({ titulo: 'Remover da biblioteca', texto: 'Remover "' + f.titulo + '" da biblioteca? Só sai da lista do Paulus: o arquivo no seu aparelho continua onde está.', sim: 'Remover' }).then(function (ok) { if (ok) removerFaixa(f.id); }); } });
    abrirMenu(itens, x, y);
  }
  function menuLista(l, alvo) {
    var r = alvo.getBoundingClientRect();
    abrirMenu([
      { rot: 'Tocar', fn: function () { var ids = l.ids.filter(function (id) { return porId[id]; }); if (ids.length) tocarIds(ids, aleatorio ? Math.floor(Math.random() * ids.length) : 0); else dizer('Playlist vazia.'); } },
      { rot: 'Renomear…', fn: function () { modal({ titulo: 'Renomear playlist', campos: [{ k: 'nome', rot: 'Nome', valor: l.nome }], sim: 'Salvar' }).then(function (v) { if (v && v.nome.trim()) { l.nome = v.nome.trim().slice(0, 60); gravar([['listas', l]]).then(desenharTudo); } }); } },
      '-', { rot: 'Apagar playlist…', perigo: true, fn: function () { modal({ titulo: 'Apagar playlist', texto: 'Apagar a playlist "' + l.nome + '"? As músicas continuam na biblioteca.', sim: 'Apagar' }).then(function (ok) { if (ok) apagarLista(l); }); } }
    ], r.left, r.bottom);
  }
  function tocarEm(id) {
    if (vista.tipo === 'fila' && fila.indexOf(id) >= 0) { tocarPos(fila.indexOf(id), true); return; }
    var ids = listaDaVista().map(function (f) { return f.id; }), i = ids.indexOf(id);
    if (i < 0) { ids = [id]; i = 0; }
    tocarIds(ids, i);
  }
  function novaLista(ids) {
    var lista = Array.isArray(ids) ? ids : [];
    return modal({ titulo: 'Nova playlist', campos: [{ k: 'nome', rot: 'Nome da playlist', valor: '' }], sim: 'Criar' }).then(function (v) {
      if (!v || !v.nome.trim()) return null;
      return criarLista(v.nome, lista).then(function (l) { if (l && !lista.length) irPara('lista', l.id); else if (l) dizer('Playlist "' + l.nome + '" criada com ' + plural(lista.length, 'música', 'músicas') + '.'); return l; });
    });
  }
  function editarInfo(f) {
    modal({ titulo: 'Informações da música', campos: [{ k: 'titulo', rot: 'Título', valor: f.titulo }, { k: 'artista', rot: 'Artista', valor: f.artista }, { k: 'album', rot: 'Álbum', valor: f.album }, { k: 'ano', rot: 'Ano', valor: f.ano }, { k: 'n', rot: 'Número da faixa', valor: f.n ? String(f.n) : '' }], sim: 'Salvar' })
      .then(function (v) { if (v) atualizarFaixa(f, { titulo: v.titulo.trim() || f.titulo, artista: v.artista, album: v.album, ano: v.ano, n: v.n }); });
  }
  // Janela de confirmação/formulário dentro do painel. Resolve true/false (sem campos) ou { campo: valor } / null.
  function modal(o) {
    return new Promise(function (resolve) {
      modalAberto = true;
      var campos = (o.campos || []).map(function (c) { return { c: c, el: h('input', { type: 'text', value: c.valor || '', maxlength: '200', id: 'mu-c-' + c.k, autocomplete: 'off' }) }; });
      var foco = document.activeElement;
      function fim(v) { modalAberto = false; cx.remove(); try { if (foco && foco.focus) foco.focus(); } catch (e) { /* ok */ } resolve(v); }
      var form = h('form', { novalidate: true }, [h('h3', { text: o.titulo }), o.texto ? h('p', { text: o.texto }) : null]);
      campos.forEach(function (x) { form.appendChild(h('label', { for: 'mu-c-' + x.c.k, text: x.c.rot })); form.appendChild(x.el); });
      form.appendChild(h('div', { class: 'bs' }, [h('button', { type: 'button', text: 'Cancelar', on: { click: function () { fim(campos.length ? null : false); } } }), h('button', { type: 'submit', class: 'sim', text: o.sim || 'OK' })]));
      form.addEventListener('submit', function (e) { e.preventDefault(); if (!campos.length) { fim(true); return; } var v = {}; campos.forEach(function (x) { v[x.c.k] = x.el.value; }); fim(v); });
      var cx = h('div', { class: 'mu-mod', role: 'dialog', 'aria-modal': 'true', 'aria-label': o.titulo }, [form]);
      cx.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fim(campos.length ? null : false); } });
      painel.appendChild(cx);
      (campos.length ? campos[0].el : form.querySelector('.sim')).focus();
      if (campos.length) campos[0].el.select();
    });
  }

  // ---- janela
  function criarPainel() {
    U.titulo = h('b', { text: 'Nada tocando' }); U.sub = h('small', { text: '' });
    U.capa = capaEl(''); U.t0 = h('span', { text: '0:00' }); U.t1 = h('span', { text: '--:--' });
    U.barra = h('input', { type: 'range', min: '0', max: '1000', value: '0', step: '1', 'aria-label': 'Posição da música' });
    U.barra.addEventListener('input', function () { arrastando = true; var d = isFinite(audio.duration) ? audio.duration : 0; U.t0.textContent = tempo(d * U.barra.value / 1000); });
    U.barra.addEventListener('change', function () { arrastando = false; var d = isFinite(audio.duration) ? audio.duration : 0; if (d) buscarTempo(d * U.barra.value / 1000); });
    U.barra.addEventListener('pointerup', function () { arrastando = false; });
    U.play = bt('grande', 'Tocar', IC.play, alternar);
    U.aleat = bt('sec', 'Aleatório', IC.aleat, function () { mudarAleatorio(); });
    U.rep = bt('sec', 'Repetir', IC.rep, mudarRepetir, ' ');
    U.vol = h('input', { type: 'range', min: '0', max: '100', value: '80', step: '1', 'aria-label': 'Volume', on: { input: function (e) { mudarVolume(e.target.value / 100, true); }, change: function (e) { mudarVolume(e.target.value / 100); } } });
    U.mudo = bt('', 'Silenciar', IC.vol, alternarMudo);
    U.soneca = bt('sec', 'Soneca (dormir ouvindo)', IC.relogio, function () { menuSoneca(U.soneca); });
    U.expandir = bt('', 'Abrir a tela Tocando agora', IC.tela, abrirNP);
    U.mini = bt('', 'Mini player', IC.mini, function () { mini = !mini; gravarPref(); desenharControles(); if (!mini) desenharTudo(); });
    var busc = h('input', { type: 'search', placeholder: 'Buscar', 'aria-label': 'Buscar na biblioteca', autocomplete: 'off', spellcheck: 'false' });
    var tBusca = 0; busc.addEventListener('input', function () { clearTimeout(tBusca); tBusca = setTimeout(function () { busca = busc.value; desenharCorpo(); }, 140); });
    U.busca = busc;
    U.lado = h('nav', { class: 'mu-lado', 'aria-label': 'Biblioteca' }); U.main = h('main', { class: 'mu-main' }); U.status = h('span', { role: 'status', 'aria-live': 'polite' });
    U.arq = h('input', { type: 'file', accept: '.mp3,audio/*', multiple: true, hidden: true, on: { change: function (e) { var l = e.target.files; importar(l).then(function () { e.target.value = ''; }); } } });   // plano B: vale nesta sessão
    var tdir = document.createElement('input'); U.pasta = ('webkitdirectory' in tdir) && !/Android|iPhone|iPad/i.test(navigator.userAgent) ? h('input', { type: 'file', webkitdirectory: '', multiple: true, hidden: true, on: { change: function (e) { var l = e.target.files; importar(l).then(function () { e.target.value = ''; }); } } }) : null;
    U.solta = h('div', { class: 'mu-solta', hidden: true, text: 'Solte aqui para adicionar à biblioteca' });
    painel = h('div', { class: 'mu-pn', role: 'dialog', 'aria-label': 'Música', hidden: true }, [
      h('div', { class: 'mu-top' }, [
        h('div', { class: 'mu-ctl' }, [bt('', 'Música anterior', IC.ant, faixaAnterior), U.play, bt('', 'Próxima música', IC.prox, function () { proximaFaixa(false); })]),
        U.disp = h('div', { class: 'mu-disp' }, [U.capa, h('div', { class: 'mu-info' }, [U.titulo, U.sub, h('div', { class: 'mu-prog' }, [U.t0, U.barra, U.t1])])]),
        h('div', { class: 'mu-vol' }, [U.mudo, U.vol]),
        h('div', { class: 'mu-dir' }, [U.aleat, U.rep, h('label', { class: 'mu-busca' }, [icone(IC.busca), busc]), U.soneca, U.expandir, U.mini, bt('', 'Fechar (a música continua tocando)', IC.x, function () { mostrar(false); })])
      ]),
      h('div', { class: 'mu-corpo' }, [U.lado, U.main]),
      h('div', { class: 'mu-rod' }, [U.status]),
      montarNP(), U.arq, U.pasta, U.solta
    ]);
    document.body.appendChild(painel);
    // no celular e no tablet, tocar na capa ou no título abre a tela Tocando agora
    U.disp.addEventListener('click', function (e) { if (COM_MOUSE || (e.target.closest && e.target.closest('input'))) return; abrirNP(); });
    // arrastar arquivos de fora para dentro da janela
    var contaArrasto = 0;
    function arquivos(e) { var t = e.dataTransfer && e.dataTransfer.types; return !!t && Array.prototype.indexOf.call(t, 'Files') >= 0; }
    painel.addEventListener('dragenter', function (e) { if (arquivos(e)) { e.preventDefault(); contaArrasto++; U.solta.hidden = false; } });
    painel.addEventListener('dragover', function (e) { if (arquivos(e)) e.preventDefault(); });
    painel.addEventListener('dragleave', function (e) { if (arquivos(e) && --contaArrasto <= 0) { contaArrasto = 0; U.solta.hidden = true; } });
    painel.addEventListener('drop', function (e) { if (arquivos(e)) { e.preventDefault(); contaArrasto = 0; U.solta.hidden = true; importar(e.dataTransfer.files); } });
    // linhas da tabela (delegação: um só ouvinte para a lista inteira)
    var toque = false;
    U.main.addEventListener('pointerdown', function (e) { toque = e.pointerType === 'touch'; });
    function linhaDe(e) { var n = e.target; while (n && n !== U.main) { if (n.classList && n.classList.contains('mu-l')) return n; n = n.parentNode; } return null; }
    U.main.addEventListener('click', function (e) {
      var l = linhaDe(e); if (!l) return; var f = porId[l.getAttribute('data-id')]; if (!f) return;
      if (e.target.closest && e.target.closest('[data-mx]')) { var r = e.target.closest('[data-mx]').getBoundingClientRect(); e.stopPropagation(); menuFaixa(f, r.left, r.bottom); return; }
      selecionar(f.id); if (toque) tocarEm(f.id);
    });
    U.main.addEventListener('dblclick', function (e) { var l = linhaDe(e); if (l) { var f = porId[l.getAttribute('data-id')]; if (f) tocarEm(f.id); } });
    U.main.addEventListener('contextmenu', function (e) { var l = linhaDe(e); if (!l) return; e.preventDefault(); var f = porId[l.getAttribute('data-id')]; if (f) { selecionar(f.id); menuFaixa(f, e.clientX, e.clientY); } });
    U.main.addEventListener('dragstart', function (e) { var l = linhaDe(e); if (!l || !e.dataTransfer) return; e.dataTransfer.setData('text/x-paulus-musica', l.getAttribute('data-id')); e.dataTransfer.setData('text/plain', porId[l.getAttribute('data-id')].titulo); e.dataTransfer.effectAllowed = 'copy'; });
    U.main.addEventListener('keydown', function (e) {
      var l = linhaDe(e), t = e.target; if (!l || (t.tagName === 'BUTTON' && t !== l)) return;
      var id = l.getAttribute('data-id');
      if (e.key === 'Enter') { e.preventDefault(); tocarEm(id); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); var o = e.key === 'ArrowDown' ? l.nextElementSibling : l.previousElementSibling; if (o && o.classList.contains('mu-l')) { selecionar(o.getAttribute('data-id')); o.focus(); } }
      else if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) { e.preventDefault(); var r = l.getBoundingClientRect(); if (porId[id]) menuFaixa(porId[id], r.left + 40, r.bottom); }
    });
    // teclado global da janela
    document.addEventListener('keydown', function (e) {
      if (!aberto || modalAberto) return;
      if (e.key === 'Escape') { e.stopPropagation(); if (menuAberto) { fecharMenu(); return; } if (npAberto) { fecharNP(); return; } mostrar(false); try { botao.focus(); } catch (x) { /* ok */ } return; }
      var t = e.target, tag = t && t.tagName;
      if (!painel.contains(t) || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'BUTTON' && !t.classList.contains('mu-l'))) return;
      if (e.key === ' ') { e.preventDefault(); alternar(); }
      else if (e.key === 'ArrowRight' && audio) { e.preventDefault(); buscarTempo(audio.currentTime + 5); }
      else if (e.key === 'ArrowLeft' && audio) { e.preventDefault(); buscarTempo(audio.currentTime - 5); }
    }, true);
    document.addEventListener('pointerdown', function (e) { if (menuAberto && U.menu && !U.menu.contains(e.target)) fecharMenu(); }, true);
    window.addEventListener('resize', fecharMenu);
    desenharControles(); mostrarFaixa(); estadoToque();
  }
  function fecharPeloVoltar() { if (modalAberto) { /* o Voltar fecha só a janela de confirmação */ var m = painel && painel.querySelector('.mu-mod'); if (m) { m.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); empilhar(fecharPeloVoltar); return; } } if (menuAberto) { fecharMenu(); empilhar(fecharPeloVoltar); return; } if (npAberto) { fecharNP(); empilhar(fecharPeloVoltar); return; } mostrar(false); }
  function selecionar(id) {
    if (sel === id) return;
    if (linhas[sel]) { linhas[sel].classList.remove('sel'); linhas[sel].setAttribute('aria-selected', 'false'); }
    sel = id; if (linhas[id]) { linhas[id].classList.add('sel'); linhas[id].setAttribute('aria-selected', 'true'); }
  }
  function mostrar(v) {
    if (!painel) criarPainel();
    var antes = aberto; aberto = typeof v === 'boolean' ? v : !aberto; painel.hidden = !aberto;
    if (botao) { botao.setAttribute('aria-expanded', String(aberto)); botao.classList.toggle('on', aberto); }
    if (!aberto) { fecharMenu(); fecharNP(); desempilhar(fecharPeloVoltar); atualizarPilula(); return; }
    atualizarPilula();
    if (!antes) empilhar(fecharPeloVoltar);
    desenharControles(); desenharTudo(); mostrarFaixa();
    if (!mini && lib.length === 0 && carregado === false) { /* biblioteca ainda carregando: desenha de novo quando terminar */ }
    var comMouse = true; try { comMouse = !window.matchMedia || window.matchMedia('(hover:hover)').matches; } catch (e0) { /* ok */ }
    if (comMouse) setTimeout(function () { try { if (!mini) U.busca.focus({ preventScroll: true }); } catch (e) { /* ok */ } }, 30);
  }

  // ================================================================ início
  function carregar() {
    return abrirBD().then(function (b) { bd = b; }, function () { bd = null; semBD = true; }).then(function () {
      return Promise.all([todos('faixas'), todos('capas'), todos('listas'), todos('arquivos')]);
    }).then(function (r) {
      lib = r[0].map(indexar); lib.forEach(function (f) { porId[f.id] = f; });
      r[1].forEach(function (c) { capas[c.id] = c.blob; });
      listas = r[2].map(function (l) { l.ids = Array.isArray(l.ids) ? l.ids : []; return l; });
      r[3].forEach(function (a) {   // referências guardadas; cópias antigas (blob) só são marcadas, não ficam na memória
        if (a.dir) pastas[a.id] = a.dir;
        else if (a.handle) fontes[a.id] = { handle: a.handle };
        else if (a.pasta) fontes[a.id] = { pasta: a.pasta, caminho: a.caminho || [] };
        else if (a.blob) fontes[a.id] = { legado: true };
      });
      try {   // retoma de onde parou: a fila volta, mas só toca quando a pessoa tocar em Tocar (o navegador não deixa começar sozinho)
        var ss = sessaoRestaurada(JSON.parse(localStorage.getItem(CHAVE_SESSAO) || 'null'), function (id) { return !!porId[id]; });
        if (ss && pos < 0) { fila = ss.fila; origem = ss.fila.slice(); pos = ss.pos; sel = fila[pos]; retomar = { id: fila[pos], t: ss.t }; mostrarFaixa(); }
      } catch (e0) { /* sem sessão */ }
      carregado = true; desenharTudo(); avaliar();
    }).catch(function () { carregado = true; semBD = true; desenharTudo(); });
  }
  function iniciar() {
    botao = document.getElementById('mu'); if (!botao) return;
    lerPref();
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    criarAudio();
    botao.addEventListener('click', function () { mostrar(); });
    lidos = carregar();
  }

  // Controles para a voz e para o resto do console (ações "pausar música", "próxima música"...).
  function com(fn) { return function () { var a = arguments; return (lidos || Promise.resolve()).then(function () { return fn.apply(null, a); }); }; }
  window.PaulusMusica = {
    // puros (testados)
    lerID3: lerID3, lerID3v1: lerID3v1, nomeDoArquivo: nomeDoArquivo, tempo: tempo, tempoLongo: tempoLongo, tamanho: tamanho, simples: simples,
    moverNaFilaPos: moverNaFilaPos, tirarDaFilaPos: tirarDaFilaPos, sessaoRestaurada: sessaoRestaurada, proximaVel: proximaVel, fmtVel: fmtVel,
    indexar: indexar, filtrar: filtrar, ordenar: ordenar, embaralhar: embaralhar, montarFila: montarFila, proximaPos: proximaPos, posAnterior: posAnterior, reordenarFila: reordenarFila, agrupar: agrupar, ehAudio: ehAudio,
    // controles
    abrir: mostrar, sessao: function () { sessaoMidia(true); }, tocar: com(continuar), pausar: pausar, proxima: function () { proximaFaixa(false); }, anterior: faixaAnterior, aleatorio: function (v) { mudarAleatorio(v); },
    tocarTudo: com(function () { tocarVista(false); }), tocarAleatorio: com(function () { tocarVista(true); }), velocidade: function (v) { if (VELS.indexOf(+v) >= 0) mudarVel(+v); return vel; }, telaCheia: function () { mostrar(true); abrirNP(); },
    estado: function () { var f = porId[fila[pos]]; return { tocando: !!audio && !audio.paused, faixa: f ? f.titulo : '', artista: f ? f.artista : '', total: lib.length }; },
    importar: importar
  };
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  }
})();

// Service worker do Console do Paulus: guarda a tela para abrir sem internet. Rede primeiro (atualiza sozinho), cache como reserva.
// Só arquivos do próprio site; as perguntas à IA (Worker, outro domínio) nunca passam pelo cache.
var V = 'paulus-console-v132';
var BASE = ['./', 'index.html', 'paulus.v1.js', 'login.js', 'seguranca.js', 'console.js', 'advanced.js', 'ortografia.js', 'confirmar.js', 'lembretes.js', 'notas.js', 'apartamento.js', 'apartamento3d-mob.js', 'apartamento3d.js', 'apartamento3d-gl.js', 'despesas.js', 'chat-abas.js', 'status.js', 'simulador.js', 'isso.js', 'tom.js', 'meus-dados.js', 'clima.js', 'esfera.js', 'estado.js', 'saude.js', 'cofre.js', 'musica.js', 'videos.js', 'agenda.js', 'lora-400-normal.woff2', 'lora-700-normal.woff2', 'lora-700-italic.woff2', 'caveat-700.woff2', 'agenda-datas.js', 'agenda-busca.js', 'agenda-chat.js', 'unidades.js', 'emitidos.js', 'lista-presenca.js', 'documentos-cas.js', 'modelos-verbus.js', 'dias-uteis.js', 'busca-global.js', 'hoje.js', 'agenda-mds.js', 'docs.js', 'camera.js', 'leitor.css', 'leitor-nucleo.js', 'leitor-estudo.js', 'leitor-anotar.js', 'leitor-assinar.js', 'leitor-cerebro.js', 'leitor-mascote.js', 'leitor.js', 'artigos.js', 'cota-local.js', 'ferramentas.js', 'ferramentas.css', 'jarvis.css', 'polimento.css', 'leitura.css', 'relatorios-ui.mjs', 'relatorios-bf.mjs', 'relatorios-abrigos.mjs', 'abrigos-ui.mjs', 'conferencia-nucleo.mjs', 'conferencia-ui.mjs', 'rota-folhas.mjs', 'rota-visita-ui.mjs', 'planilhas-mds.mjs', 'planilhas-mds-ui.mjs', 'agenda-pdf.mjs', 'relatorio-individual-pdf.mjs', 'visitas.mjs', 'mapa-rotas.css', 'tema-v5.css', 'mapa-util.js', 'mapa-foco.js', 'mapa-offline.js', 'mapa-folhas.js', 'mapa-nuvem.js', 'mapa-rotas.js', 'mapa-ui.js', 'relatorios-nav.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-1024.webp', 'icon-maskable-512.png'];
// Para funcionar sem internet logo na primeira vez: a base de normas, o editor de PDF e o mapa também ficam guardados na instalação.
// Um a um e sem derrubar a instalação se algum falhar (arquivo pesado, rede lenta, ainda não publicado): o que faltar entra no cache quando for usado.
// A base entra UMA vez, inteira (é o que o console carrega). Os pacotes geral/psicologia são as duas metades dela e só servem aos apps que os copiam.
var EXTRAS = ['habilidades.json', 'spell/pt.aff', 'spell/pt.dic', 'spell/spell-worker.js', 'conhecimento.json', 'pdf-lib.min.js', 'pdf-encrypt.umd.js', 'jspdf.umd.min.js', 'jszip.min.js', 'three.module.min.js', 'pdf.min.mjs', 'pdf.worker.min.mjs', 'pdfjs-wasm/jbig2.wasm', 'pdfjs-wasm/openjpeg.wasm', 'pdfjs-wasm/qcms_bg.wasm', 'pdfjs-wasm/jbig2_nowasm_fallback.js', 'pdfjs-wasm/openjpeg_nowasm_fallback.js', 'leaflet.js', 'lugares-boa-vista.json', 'xlsx.bundle.js',
  // OCR da Rota de Visita (folha escaneada): leitor, idioma e núcleo moderno ficam guardados para funcionar em campo sem internet; o núcleo antigo entra se for usado
  'tesseract/tesseract.min.js', 'tesseract/worker.min.js', 'tesseract/lang/por.traineddata.gz', 'tesseract/lang/eng.traineddata.gz', 'tesseract/core/tesseract-core-simd-lstm.wasm.js'];
// Rede ruim (sinal que "existe" mas não anda): depois deste tempo, se já há cópia guardada, ela é usada em vez de esperar a rede. Sem cópia, espera a rede.
var ESPERA_REDE_MS = 4000;
// Instalação leve: só a tela e os scripts (BASE) seguram a instalação. Os arquivos pesados (EXTRAS, ~25 MB: base de normas, corretor, OCR, PDF, mapa)
// NÃO são baixados aqui: antes, cada versão nova baixava tudo de uma vez, junto com a abertura do app, e o celular travava.
// Em vez disso, entram (1) por reaproveitamento da cópia da versão anterior, que é local e rápida, e (2) um a um, quando o app pede (mensagem PREAQUECER) com o aparelho ocioso.
function reaproveitarExtras(c) {
  return caches.keys().then(function (ks) {
    return ks.filter(function (k) { return k !== V && k.indexOf('paulus-console-') === 0; });
  }).then(function (antigas) {
    return antigas.reduce(function (p, k) {
      return p.then(function () {
        return caches.open(k).then(function (oc) {
          return EXTRAS.reduce(function (q, u) {
            return q.then(function () {
              return c.match(u).then(function (ja) { return ja ? null : oc.match(u).then(function (m) { return m ? c.put(u, m) : null; }); });
            });
          }, Promise.resolve());
        });
      });
    }, Promise.resolve());
  }).catch(function () { /* sem cópia antiga: baixa depois */ });
}
function preaquecerExtras() {
  return caches.open(V).then(function (c) {
    return EXTRAS.reduce(function (p, u) {
      return p.then(function () { return c.match(u).then(function (ja) { return ja ? null : c.add(u).catch(function () { /* fica para quando for usado */ }); }); });
    }, Promise.resolve());
  }).catch(function () { /* segue */ });
}
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(V).then(function (c) {
    return c.addAll(BASE).then(function () { return reaproveitarExtras(c); });
  }).then(function () { return self.skipWaiting(); }));
});
// O app pode pedir para a versão nova assumir já (ver o registro em console.js) e, com o aparelho ocioso, para guardar os arquivos pesados.
self.addEventListener('message', function (e) {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
  else if (e.data === 'PREAQUECER') e.waitUntil(preaquecerExtras());
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { // só as versões antigas DESTE app: o endereço do GitHub Pages é dividido com os outros apps, e os arquivos recebidos ainda não abertos ficam
    return Promise.all(ks.filter(function (k) { return k !== V && k.indexOf('paulus-console-') === 0; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
// Compartilhar → Paulus (manifest.share_target). O arquivo fica só no aparelho até o leitor o pôr na estante; texto segue como antes, no endereço.
function receberCompartilhado(r) {
  var ir = function (q) { return Response.redirect(new URL('./' + q, self.registration.scope).href, 303); };
  return r.formData().then(function (fd) {
    var arquivos = fd.getAll('arquivos').filter(function (f) { return f && typeof f !== 'string' && f.size; });
    if (!arquivos.length) {
      var p = new URLSearchParams();
      ['title', 'text', 'url'].forEach(function (k) { var v = fd.get(k); if (v) p.set(k, String(v).slice(0, 6000)); });
      return ir(String(p) ? '?' + p : '');
    }
    return caches.open('paulus-recebidos').then(function (c) {
      return Promise.all(arquivos.map(function (f, i) {
        return c.put(new URL('recebido/' + Date.now() + '-' + i, self.registration.scope).href, new Response(f, { headers: { 'content-type': f.type || 'application/pdf', 'x-nome': encodeURIComponent(f.name || 'documento.pdf') } }));
      })).then(function () { return ir('?recebido=1'); });
    });
  }).catch(function () { return ir('?recebido=erro'); });
}
self.addEventListener('fetch', function (e) {
  var r = e.request;
  if (r.method === 'POST' && new URL(r.url).origin === location.origin && new URL(r.url).pathname === new URL('./', self.registration.scope).pathname) { e.respondWith(receberCompartilhado(r)); return; }
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  // Cópia guardada: ignora o que vem depois do "?" (ex.: ?v=123), para o endereço com versão achar o arquivo guardado sem ela.
  var guardada = function () {
    return caches.match(r).then(function (m) { return m || caches.match(r, { ignoreSearch: true }); });
  };
  // Só regrava a cópia quando o arquivo mudou (mesmo ETag, ou mesmo Last-Modified se não houver ETag): antes, toda abertura regravava os 13 MB da base
  // mesmo com o servidor respondendo 304. Sem ETag nem Last-Modified, grava como antes.
  var igualAGuardada = function (res, antiga) {
    if (!antiga || !res.headers || !antiga.headers || typeof res.headers.get !== 'function' || typeof antiga.headers.get !== 'function') return false;
    var et = res.headers.get('etag');
    if (et) return et === antiga.headers.get('etag');
    var lm = res.headers.get('last-modified');
    return !!lm && lm === antiga.headers.get('last-modified');
  };
  var daRede = fetch(r).then(function (res) {
    if (res && res.ok && res.type === 'basic') {
      var cp = res.clone();
      guardada().then(function (antiga) {
        if (igualAGuardada(res, antiga)) { try { if (cp.body) cp.body.cancel(); } catch (e) { /* já lido */ } return; }
        return caches.open(V).then(function (c) { return c.put(r, cp); });
      }).catch(function () { /* sem espaço: segue sem guardar */ });
    }
    return res;
  });
  // Rede primeiro (atualiza sozinho). Se a rede falhar OU demorar demais e houver cópia, usa a cópia.
  var comLimite = new Promise(function (resolve, reject) {
    var feito = false;
    var terminar = function (fn, v) { if (!feito) { feito = true; fn(v); } };
    var tempo = setTimeout(function () {
      guardada().then(function (m) { if (m) terminar(resolve, m); }, function () { /* sem cópia: segue esperando a rede */ });
    }, ESPERA_REDE_MS);
    daRede.then(function (res) { clearTimeout(tempo); terminar(resolve, res); }, function (err) { clearTimeout(tempo); terminar(reject, err); });
  });
  e.respondWith(comLimite.catch(function () {
    return guardada().then(function (m) {
      if (m) return m;
      if (r.mode === 'navigate') return caches.match('index.html').then(function (i) { return i || caches.match('./'); }).then(function (i) { return i || Response.error(); });
      return Response.error();
    });
  }));
});

// Toque num aviso da agenda: foca o Paulus aberto (e pede para abrir a agenda) ou abre uma janela nova já na agenda.
// Botões do aviso (Concluir / +10 min): com o Paulus aberto, só avisa a página e NÃO tira a pessoa do que estava fazendo;
// com o Paulus fechado, abre uma janela com #agenda!acao=...&id=... e a página aplica a ação.
self.addEventListener('notificationclick', function (e) {
  var acao = e.action === 'concluir' || e.action === 'adiar' ? e.action : '';
  var id = e.notification && e.notification.data && e.notification.data.id ? String(e.notification.data.id) : '';
  var lemb = e.notification && e.notification.data && e.notification.data.lembrete ? String(e.notification.data.lembrete) : '';
  var minLemb = e.action === 'adiar10' ? 10 : e.action === 'adiar60' ? 60 : 0;
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (lista) {
    // Lembrete adiado pelo botão do aviso: sem abrir a tela quando o app já está aberto.
    if (lemb && minLemb) {
      if (lista.length) { lista.forEach(function (c) { c.postMessage({ paulusLembrete: 'adiar', id: lemb, min: minLemb }); }); return; }
      return self.clients.openWindow('./#lembrete!adiar=' + minLemb + '&id=' + encodeURIComponent(lemb));
    }
    if (acao && id) {
      if (lista.length) { lista.forEach(function (c) { c.postMessage({ paulusAgenda: 'acao', acao: acao, id: id }); }); return; }
      return self.clients.openWindow('./#agenda!acao=' + acao + '&id=' + encodeURIComponent(id));
    }
    for (var i = 0; i < lista.length; i++) {
      if ('focus' in lista[i]) { lista[i].postMessage({ paulusAgenda: 'abrir' }); return lista[i].focus(); }
    }
    return self.clients.openWindow('./#agenda');
  }));
});

// ---------------------------------------------------------------- avisos com o app fechado (Web Push; docs/PUSH.md)
// O Worker manda um bloco CIFRADO com a chave que só existe neste aparelho (IndexedDB "paulus-push"); aqui ele é decifrado e mostrado.
function pushIdb() {
  return new Promise(function (ok, no) {
    var r = indexedDB.open('paulus-push', 1);
    r.onupgradeneeded = function () { r.result.createObjectStore('kv'); };
    r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); };
  });
}
function pushLer(k) { return pushIdb().then(function (db) { return new Promise(function (ok, no) { var q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = function () { ok(q.result); }; q.onerror = function () { no(q.error); }; }); }); }
function pushGravar(k, v) { return pushIdb().then(function (db) { return new Promise(function (ok, no) { var t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = function () { ok(); }; t.onerror = function () { no(t.error); }; }); }); }
function pushDeB64u(t) { var s = String(t).replace(/-/g, '+').replace(/_/g, '/'); var b = atob(s + '='.repeat((4 - (s.length % 4)) % 4)), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
function pushDecifrar(chave, blob) {
  var u = pushDeB64u(blob);
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, chave, u.slice(12)).then(function (claro) { return JSON.parse(new TextDecoder().decode(claro)); });
}
// Resumo da manhã: o tempo é buscado AQUI, na hora de entregar o aviso (o texto cifrado só traz onde e qual dia). A frase é a mesma do painel Hoje
// (o trecho entre os marcadores clima-linha é igual ao de console/hoje.js; tests/resumo-manha.test.mjs confere). Sem rede em 4 s: usa a frase salva, se houver.
/* clima-linha:inicio */
function climaLinha(d) {
  if (!d || d.max == null || d.min == null) return '';
  var cod = d.cod, prob = d.prob == null ? null : d.prob, p0 = prob == null ? 0 : prob;
  var chuva = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99].indexOf(cod) >= 0;
  var desc = cod === 0 ? 'céu limpo' : cod === 1 ? 'quase limpo' : cod === 2 ? 'parcialmente nublado' : cod === 3 ? 'nublado' : (cod === 45 || cod === 48) ? 'neblina' : cod >= 95 ? 'trovoada' : chuva ? 'chuva' : 'tempo variável';
  var s = (chuva ? '🌧️ ' : cod <= 1 ? '☀️ ' : cod <= 3 ? '⛅ ' : '🌡️ ') + desc.charAt(0).toUpperCase() + desc.slice(1) + ', ' + d.max + '°/' + d.min + '°';
  if (prob != null && (prob >= 30 || chuva)) s += ', chuva ' + prob + '%';
  if (p0 >= 60 || (chuva && p0 >= 40)) s += '. Leve o guarda-chuva';
  else if (d.max >= 36) s += '. Calor forte, beba água';
  return s;
}
/* clima-linha:fim */
function climaAoVivo(cl) {
  var reserva = typeof cl.f === 'string' ? cl.f : '';
  if (typeof fetch !== 'function' || typeof cl.lat !== 'number' || typeof cl.lng !== 'number' || Math.abs(cl.lat) > 90 || Math.abs(cl.lng) > 180) return Promise.resolve(reserva);
  var ctl = typeof AbortController === 'function' ? new AbortController() : null, t = ctl ? setTimeout(function () { ctl.abort(); }, 4000) : 0;
  var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + cl.lat + '&longitude=' + cl.lng + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=4';
  return fetch(url, ctl ? { signal: ctl.signal } : {}).then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); }).then(function (j) {
    if (t) clearTimeout(t);
    var dl = j && j.daily, i = dl && Array.isArray(dl.time) ? dl.time.indexOf(cl.k) : -1;
    if (i < 0) return reserva;
    var n = function (v) { return typeof v === 'number' && isFinite(v) ? Math.round(v) : null; };
    return climaLinha({ cod: dl.weather_code && dl.weather_code[i], max: n(dl.temperature_2m_max && dl.temperature_2m_max[i]), min: n(dl.temperature_2m_min && dl.temperature_2m_min[i]), prob: n(dl.precipitation_probability_max && dl.precipitation_probability_max[i]) }) || reserva;
  }).catch(function () { if (t) clearTimeout(t); return reserva; });
}
self.addEventListener('push', function (e) {
  e.waitUntil((async function () {
    var blob = ''; try { blob = e.data ? e.data.text() : ''; } catch (_) { /* sem corpo */ }
    var d = null;
    try { d = await pushDecifrar(await pushLer('aes'), blob); } catch (_) { d = null; }
    var janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    // Com o Paulus visível, ele mesmo avisa dentro da tela (e o navegador dispensa o aviso do sistema nesse caso).
    if (d && janelas.some(function (c) { return c.visibilityState === 'visible'; })) return;
    if (!d) d = { t: 'Agenda Paulus', b: 'Você tem um aviso na agenda.' };
    if (d && d.cl && typeof d.cl === 'object') { try { var linhaTempo = await climaAoVivo(d.cl); if (linhaTempo) d.b = (d.b ? d.b + '\n' : '') + linhaTempo; } catch (_) { /* segue sem o tempo */ } }
    var o = { body: d.b || '', icon: 'icon-192.png', badge: 'icon-192.png', tag: d.i || 'paulus-push', renotify: true, lang: 'pt-BR', timestamp: d.w || Date.now(), data: { abrir: 'agenda' } };
    if (d.v !== 0) o.vibrate = d.s ? [250, 100, 250, 100, 400] : [180, 90, 180];
    if (d.s) o.requireInteraction = true;
    if (d.a && d.i) { o.data.id = d.i; o.actions = [{ action: 'concluir', title: '✓ Concluir' }, { action: 'adiar', title: '⏰ +10 min' }]; }
    if (d.l) { o.data.lembrete = d.l; o.actions = [{ action: 'adiar10', title: '⏰ +10 min' }, { action: 'adiar60', title: '⏰ +1 h' }]; }
    if (d.i) { try { var lista = (await pushLer('entregues')) || []; lista.push(d.i); await pushGravar('entregues', lista.slice(-200)); } catch (_) { /* segue */ } }
    await self.registration.showNotification(d.t || 'Agenda Paulus', o);
  })());
});

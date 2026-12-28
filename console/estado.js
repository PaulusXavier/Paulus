/* Paulus — tela "Estado do Paulus" (pós v0.102.0).
 * Mostra, num só lugar, o que ajuda a achar a causa de lentidão ou de falha: versão, service worker, cache e armazenamento,
 * arquivos mais pesados, tempo de abertura, travamentos (tarefas longas), rede e aparelho, sincronização da agenda, cota da IA
 * e os últimos erros do console. Tudo lido neste aparelho; só sai daqui se você tocar em "Copiar relatório".
 * Privacidade: os erros guardam só mensagem curta, nome do arquivo e linha (sem endereço, e-mail nem número longo) e nunca
 * texto de conversa. Parte pura e sem DOM em window.PaulusEstado._teste. O captador de erros começa assim que este arquivo
 * carrega (ele é o primeiro script do console), para pegar também as falhas da abertura. */
(function () {
  'use strict';
  var CHAVE = 'paulus_erros_v1', MAX_ERROS = 20, MAX_MSG = 160, MB = 1048576;

  // ---------------------------------------------------------------- parte pura
  function bytes(n) {
    n = Number(n);
    if (!isFinite(n) || n < 0) return '--';
    var c = function (x, d) { return x.toFixed(d).replace(/\.0$/, '').replace('.', ','); };
    if (n < 1024) return Math.round(n) + ' B';
    if (n < MB) return c(n / 1024, n < 10240 ? 1 : 0) + ' KB';
    if (n < 1024 * MB) return c(n / MB, n < 10 * MB ? 1 : 0) + ' MB';
    return c(n / (1024 * MB), 1) + ' GB';
  }
  function ms(n) { n = Number(n); return isFinite(n) && n >= 0 ? (n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '').replace('.', ',') + ' s' : Math.round(n) + ' ms') : '--'; }
  function nomeArquivo(u) {
    u = String(u == null ? '' : u).split('#')[0].split('?')[0];
    var p = u.split('/'); return (p[p.length - 1] || '').slice(0, 60);
  }
  // Tira o que identificaria alguém: endereços, e-mails e números longos (CPF, telefone). Corta o tamanho.
  function limparMsg(s) {
    s = String(s == null ? '' : s).replace(/\s+/g, ' ');
    s = s.replace(/https?:\/\/\S+/gi, '[endereço]').replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[e-mail]').replace(/\d[\d.\-\s()]{7,}\d/g, '[número]');
    return s.trim().slice(0, MAX_MSG);
  }
  function lerErros(texto) {
    var v; try { v = JSON.parse(texto || '[]'); } catch (e) { v = []; }
    if (!Array.isArray(v)) return [];
    return v.filter(function (x) { return x && typeof x.msg === 'string' && isFinite(Number(x.t)); })
      .map(function (x) { return { msg: limparMsg(x.msg), onde: String(x.onde || '').slice(0, 80), t: Number(x.t), n: Math.max(1, Math.floor(Number(x.n) || 1)) }; }).slice(-MAX_ERROS);
  }
  // Mesmo erro no mesmo lugar só aumenta a contagem (e sobe para o fim da lista). Pura: devolve a lista nova.
  function juntarErro(lista, msg, onde, agora) {
    msg = limparMsg(msg); onde = String(onde || '').slice(0, 80);
    if (!msg) return lista;
    var out = lista.filter(function (x) { return !(x.msg === msg && x.onde === onde); });
    var antes = lista.filter(function (x) { return x.msg === msg && x.onde === onde; })[0];
    out.push({ msg: msg, onde: onde, t: agora == null ? Date.now() : agora, n: antes ? antes.n + 1 : 1 });
    return out.slice(-MAX_ERROS);
  }
  function resumirTravadas(tarefas) {
    var n = 0, max = 0, soma = 0;
    (tarefas || []).forEach(function (d) { d = Number(d); if (isFinite(d) && d > 0) { n++; soma += d; if (d > max) max = d; } });
    return { n: n, max: max, soma: soma };
  }
  // Leitura de uma resposta "abrir o cache": [{ nome, tam, cache }] -> total, quantidade e os maiores.
  function resumirCache(itens, topo) {
    var total = 0, por = {};
    (itens || []).forEach(function (i) { var t = Number(i.tam) || 0; total += t; por[i.nome] = (por[i.nome] || 0) + t; });
    var lista = Object.keys(por).map(function (k) { return { nome: k, tam: por[k] }; }).sort(function (a, b) { return b.tam - a.tam; });
    return { total: total, arquivos: lista.length, maiores: lista.slice(0, topo || 5) };
  }
  // Dicas em linguagem simples, só do que foi medido. Cada dica: { nivel: 'ruim' | 'aviso' | 'ok', texto }.
  function diagnosticar(d) {
    var r = [];
    d = d || {};
    if (d.online === false) r.push({ nivel: 'aviso', texto: 'Sem internet agora. O que roda no aparelho continua; IA, clima e sincronização esperam a conexão.' });
    if (d.esperando) r.push({ nivel: 'aviso', texto: 'Há uma versão nova do Paulus baixada e esperando. Toque em "Buscar atualização" para usar.' });
    if (d.semServiceWorker) r.push({ nivel: 'aviso', texto: 'O guardador offline (service worker) não está ativo: o app abre mais devagar e não funciona sem internet.' });
    if (d.baseGuardada === false) r.push({ nivel: 'aviso', texto: 'A base de normas ainda não está guardada no aparelho; ela baixa na primeira vez que é usada (é o maior arquivo). Com Wi-Fi e o app aberto parado, ela entra sozinha.' });
    if (d.travadas && d.travadas.n >= 5 || d.travadas && d.travadas.max >= 500) r.push({ nivel: 'ruim', texto: 'O aparelho travou ' + d.travadas.n + ' vez(es) desde a abertura (a maior durou ' + ms(d.travadas.max) + '). Costuma ser carga pesada de arquivo grande; feche outras abas e, se repetir, copie o relatório para eu olhar.' });
    else if (d.travadas && d.travadas.n > 0) r.push({ nivel: 'ok', texto: 'Poucos travamentos na abertura (' + d.travadas.n + ', o maior de ' + ms(d.travadas.max) + ').' });
    if (d.abertura != null && d.abertura > 8000) r.push({ nivel: 'ruim', texto: 'A abertura levou ' + ms(d.abertura) + '. Acima de 8 s costuma ser rede lenta ou cache vazio.' });
    if (d.armazenamento && d.armazenamento.cota > 0 && d.armazenamento.uso / d.armazenamento.cota > 0.8) r.push({ nivel: 'ruim', texto: 'O armazenamento do navegador está acima de 80%. O sistema pode apagar o cache sem avisar.' });
    if (d.memoria && d.memoria <= 2) r.push({ nivel: 'aviso', texto: 'Aparelho com ' + d.memoria + ' GB de memória: use o modo foco (Ctrl+Shift+F ou botão do cabeçalho) para poupar.' });
    if (d.economia) r.push({ nivel: 'aviso', texto: 'O navegador está no modo de economia de dados; alguns arquivos grandes podem demorar.' });
    if (d.erros && d.erros.length) r.push({ nivel: 'aviso', texto: d.erros.length + ' erro(s) guardado(s) no console; veja a lista abaixo.' });
    if (!r.length) r.push({ nivel: 'ok', texto: 'Nada fora do normal no que foi medido.' });
    return r;
  }
  function data(t) { var d = new Date(t); return isFinite(d) ? d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '--'; }
  function relatorio(d) {
    d = d || {};
    var L = ['ESTADO DO PAULUS · ' + data(d.agora == null ? Date.now() : d.agora)];
    L.push('Versão: ' + (d.versao || '--') + (d.build ? ' · build ' + d.build : ''));
    L.push('Service worker: ' + (d.sw || '--') + (d.cacheNome ? ' · cache ' + d.cacheNome : ''));
    if (d.cache) L.push('Cache: ' + bytes(d.cache.total) + ' em ' + d.cache.arquivos + ' arquivo(s). Maiores: ' + d.cache.maiores.map(function (m) { return m.nome + ' ' + bytes(m.tam); }).join(', '));
    if (d.armazenamento) L.push('Armazenamento do navegador: ' + bytes(d.armazenamento.uso) + ' de ' + bytes(d.armazenamento.cota));
    if (d.abertura != null) L.push('Abertura: ' + ms(d.abertura) + (d.dcl != null ? ' (tela pronta em ' + ms(d.dcl) + ')' : ''));
    if (d.travadas) L.push('Travamentos (tarefas > 50 ms): ' + d.travadas.n + ', maior ' + ms(d.travadas.max));
    if (d.pesados && d.pesados.length) L.push('Arquivos grandes carregados: ' + d.pesados.map(function (p) { return p.nome + ' ' + bytes(p.tam) + ' em ' + ms(p.dur); }).join('; '));
    L.push('Rede: ' + (d.online === false ? 'sem internet' : 'online') + (d.rede ? ' · ' + d.rede : '') + ' · memória ' + (d.memoria ? d.memoria + ' GB' : '--') + ' · núcleos ' + (d.nucleos || '--'));
    L.push('Sincronização da agenda: ' + (d.sync || '--'));
    if (d.cota) L.push('Cota neste aparelho hoje: IA ' + d.cota.ia + ', no aparelho ' + d.cota.local);
    L.push('Erros recentes: ' + ((d.erros && d.erros.length) ? '' : 'nenhum'));
    (d.erros || []).slice(-10).forEach(function (e) { L.push('- ' + data(e.t) + (e.n > 1 ? ' (x' + e.n + ')' : '') + ' ' + e.msg + (e.onde ? ' [' + e.onde + ']' : '')); });
    return L.join('\n');
  }

  // ---------------------------------------------------------------- captador de erros (começa já)
  var erros = [], tarefas = [];
  function guardar() { try { window.localStorage.setItem(CHAVE, JSON.stringify(erros)); } catch (e) { /* sem armazenamento */ } }
  try { erros = lerErros(window.localStorage.getItem(CHAVE)); } catch (e) { erros = []; }
  function registrar(msg, onde) { erros = juntarErro(erros, msg, onde); guardar(); }
  try {
    window.addEventListener('error', function (ev) {
      var alvo = ev && ev.target;
      if (alvo && alvo !== window && alvo.tagName) {   // arquivo que não carregou
        if (alvo.tagName === 'SCRIPT' || alvo.tagName === 'LINK') registrar('Falha ao carregar ' + nomeArquivo(alvo.src || alvo.href), '');
        return;
      }
      registrar((ev && ev.message) || 'Erro', nomeArquivo(ev && ev.filename) + (ev && ev.lineno ? ':' + ev.lineno : ''));
    }, true);
    window.addEventListener('unhandledrejection', function (ev) {
      var r = ev && ev.reason; registrar('Promessa sem tratamento: ' + (r && r.message ? r.message : r), '');
    });
  } catch (e) { /* navegador sem eventos */ }
  try {
    if (window.PerformanceObserver) new PerformanceObserver(function (l) { l.getEntries().forEach(function (x) { tarefas.push(x.duration); }); if (tarefas.length > 500) tarefas = tarefas.slice(-500); }).observe({ type: 'longtask', buffered: true });
  } catch (e) { /* sem longtask */ }

  // ---------------------------------------------------------------- medição (assíncrona)
  function medirCache() {
    if (!window.caches || !caches.keys) return Promise.resolve(null);
    return caches.keys().then(function (ks) {
      var nome = ks.filter(function (k) { return k.indexOf('paulus-console-') === 0; }).sort().pop();
      if (!nome) return { nome: '', itens: [] };
      return caches.open(nome).then(function (c) {
        return c.keys().then(function (reqs) {
          return Promise.all(reqs.map(function (rq) {
            return c.match(rq).then(function (rs) {
              if (!rs) return { nome: nomeArquivo(rq.url), tam: 0 };
              var cl = Number(rs.headers.get('content-length'));
              if (isFinite(cl) && cl > 0) return { nome: nomeArquivo(rq.url), tam: cl };
              return rs.clone().blob().then(function (b) { return { nome: nomeArquivo(rq.url), tam: b.size }; }, function () { return { nome: nomeArquivo(rq.url), tam: 0 }; });
            });
          })).then(function (itens) { return { nome: nome, itens: itens }; });
        });
      });
    }).catch(function () { return null; });
  }
  function medirSw() {
    if (!('serviceWorker' in navigator)) return Promise.resolve({ texto: 'não suportado', ativo: false });
    return navigator.serviceWorker.getRegistration().then(function (reg) {
      if (!reg) return { texto: 'não registrado', ativo: false };
      var est = reg.active ? reg.active.state : reg.installing ? 'instalando' : '--';
      return { texto: (est === 'activated' ? 'ativo' : est) + (navigator.serviceWorker.controller ? ' · controlando esta página' : ' · ainda não controla esta página') + (reg.waiting ? ' · versão nova esperando' : ''), ativo: !!reg.active, esperando: !!reg.waiting, reg: reg };
    }).catch(function () { return { texto: 'sem leitura', ativo: false }; });
  }
  function medirVersao() {
    var v = window.Paulus && window.Paulus.versao ? window.Paulus.versao : '';
    return fetch('versao.json', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) { return { versao: (j && j.versao) || v, build: j && j.build ? String(j.build).slice(0, 7) : '' }; }).catch(function () { return { versao: v, build: '' }; });
  }
  function medirCarga() {
    var out = { abertura: null, dcl: null, pesados: [] };
    try {
      var nav = performance.getEntriesByType('navigation')[0];
      if (nav) { out.abertura = nav.loadEventEnd > 0 ? nav.loadEventEnd : null; out.dcl = nav.domContentLoadedEventEnd > 0 ? nav.domContentLoadedEventEnd : null; }
      out.pesados = performance.getEntriesByType('resource').map(function (r) { return { nome: nomeArquivo(r.name), tam: r.transferSize || r.encodedBodySize || 0, dur: r.duration }; })
        .filter(function (r) { return r.tam >= 300 * 1024; }).sort(function (a, b) { return b.tam - a.tam; }).slice(0, 5);
    } catch (e) { /* sem timing */ }
    return out;
  }
  function juntar() {
    return Promise.all([medirVersao(), medirSw(), medirCache(), (navigator.storage && navigator.storage.estimate ? navigator.storage.estimate().catch(function () { return null; }) : Promise.resolve(null))]).then(function (v) {
      var c = v[2], rs = c ? resumirCache(c.itens, 5) : null, cx = navigator.connection || {}, A = window.PaulusAgenda, L = window.PaulusCotaLocal, sync = '--', cota = null, aberturas = medirCarga();
      try { if (A && A.sync) { var s = A.sync(); sync = s.texto; } } catch (e) { /* sem agenda */ }
      try { if (L) { var h = L.resumoAgora().hoje; cota = { ia: h.ia, local: h.local }; } } catch (e) { /* sem cota */ }
      var d = {
        agora: Date.now(), versao: v[0].versao, build: v[0].build, sw: v[1].texto, esperando: v[1].esperando, semServiceWorker: !v[1].ativo && location.protocol !== 'file:', reg: v[1].reg,
        cacheNome: c ? c.nome : '', cache: rs, baseGuardada: c ? c.itens.some(function (i) { return i.nome === 'conhecimento.json' && i.tam > 0; }) : undefined,
        armazenamento: v[3] && v[3].quota ? { uso: v[3].usage || 0, cota: v[3].quota } : null,
        abertura: aberturas.abertura, dcl: aberturas.dcl, pesados: aberturas.pesados, travadas: resumirTravadas(tarefas),
        online: navigator.onLine, rede: [cx.effectiveType, cx.saveData ? 'economia de dados' : ''].filter(Boolean).join(', '), economia: !!cx.saveData, memoria: navigator.deviceMemory || 0, nucleos: navigator.hardwareConcurrency || 0,
        sync: sync, cota: cota, erros: erros.slice()
      };
      d.dicas = diagnosticar(d);
      return d;
    });
  }

  // ---------------------------------------------------------------- tela
  var painel = null, botao = null, aberto = false, U = {}, ultimo = null, medindo = false;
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
  var CSS = '' +
    '.es-pn{position:fixed;top:56px;right:10px;z-index:9200;width:min(420px,calc(100vw - 20px));max-height:calc(100vh - 70px);max-height:calc(100dvh - 70px);overflow:auto;padding:14px;border-radius:14px;border:1px solid var(--bd2,#37e6ff55);background:var(--panel,#081c26);color:var(--c,#d9f6ff);box-shadow:0 10px 40px #000a}' +
    '.es-pn[hidden]{display:none}.es-top{display:flex;align-items:flex-start;gap:10px}.es-top>div{flex:1;min-width:0}.es-top h2{margin:0;font-size:15px;letter-spacing:.05em}.es-top small{color:var(--mut,#7fb7c4)}' +
    '.es-x{flex:none;min-width:40px;min-height:40px;border:1px solid var(--bd2,#37e6ff55);border-radius:10px;background:transparent;color:inherit;font-size:18px;cursor:pointer}' +
    '.es-pn h3{margin:14px 0 6px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--mut,#7fb7c4)}' +
    '.es-dica{margin:0 0 6px;padding:8px 10px;border-radius:10px;border:1px solid var(--bd,#37e6ff33);font-size:14px;line-height:1.4}.es-dica.ruim{border-color:#ff6b6b}.es-dica.aviso{border-color:var(--a,#ffb347)}.es-dica.ok{border-color:#4ade80}' +
    '.es-l{display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-top:1px solid var(--bd,#37e6ff33);font-size:14px}.es-l span:first-child{color:var(--mut,#7fb7c4);flex:none}.es-l span:last-child{text-align:right;overflow-wrap:anywhere}' +
    '.es-er{margin:0 0 6px;padding:7px 9px;border-radius:8px;border:1px solid var(--bd,#37e6ff33);font-size:13px;overflow-wrap:anywhere}.es-er small{display:block;color:var(--mut,#7fb7c4)}' +
    '.es-acoes{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}.es-acoes button{flex:1 1 auto;min-height:44px;padding:0 12px;border-radius:10px;border:1px solid var(--bd2,#37e6ff55);background:transparent;color:inherit;font:inherit;cursor:pointer}' +
    '.es-rod{margin:10px 0 0;font-size:11px;color:var(--mut,#7fb7c4);line-height:1.5}';
  function linha(r, v) { return h('div', { class: 'es-l' }, [h('span', { text: r }), h('span', { text: v })]); }
  function desenhar() {
    if (!painel || !aberto) return;
    var d = ultimo; U.corpo.textContent = '';
    if (!d) { U.corpo.appendChild(h('p', { text: medindo ? 'Medindo…' : 'Sem medição ainda.' })); return; }
    U.quando.textContent = 'Medido às ' + data(d.agora);
    U.corpo.appendChild(h('h3', { text: 'O que isso mostra' }));
    d.dicas.forEach(function (x) { U.corpo.appendChild(h('p', { class: 'es-dica ' + x.nivel, text: x.texto })); });
    U.corpo.appendChild(h('h3', { text: 'App' }));
    U.corpo.appendChild(linha('Versão', (d.versao ? 'v' + d.versao : '--') + (d.build ? ' · ' + d.build : '')));
    U.corpo.appendChild(linha('Service worker', d.sw));
    U.corpo.appendChild(linha('Abertura', d.abertura != null ? ms(d.abertura) + (d.dcl != null ? ' (tela em ' + ms(d.dcl) + ')' : '') : '--'));
    U.corpo.appendChild(linha('Travamentos', d.travadas.n ? d.travadas.n + ' · maior ' + ms(d.travadas.max) : 'nenhum'));
    U.corpo.appendChild(h('h3', { text: 'Cache e armazenamento' }));
    U.corpo.appendChild(linha('Guardado para offline', d.cache ? bytes(d.cache.total) + ' em ' + d.cache.arquivos + ' arquivo(s)' : '--'));
    if (d.armazenamento) U.corpo.appendChild(linha('Navegador (total)', bytes(d.armazenamento.uso) + ' de ' + bytes(d.armazenamento.cota)));
    if (d.baseGuardada !== undefined) U.corpo.appendChild(linha('Base de normas offline', d.baseGuardada ? 'guardada' : 'ainda não'));
    if (d.cache) d.cache.maiores.forEach(function (m, i) { U.corpo.appendChild(linha(i ? '' : 'Maiores arquivos', m.nome + ' · ' + bytes(m.tam))); });
    if (d.pesados.length) {
      U.corpo.appendChild(h('h3', { text: 'Baixados nesta abertura' }));
      d.pesados.forEach(function (p) { U.corpo.appendChild(linha(p.nome, bytes(p.tam) + ' em ' + ms(p.dur))); });
    }
    U.corpo.appendChild(h('h3', { text: 'Aparelho, rede, nuvem' }));
    U.corpo.appendChild(linha('Rede', (d.online === false ? 'sem internet' : 'online') + (d.rede ? ' · ' + d.rede : '')));
    U.corpo.appendChild(linha('Memória e núcleos', (d.memoria ? d.memoria + ' GB' : '--') + ' · ' + (d.nucleos || '--')));
    U.corpo.appendChild(linha('Agenda (sincronização)', d.sync));
    U.corpo.appendChild(linha('Cota hoje (aparelho)', d.cota ? 'IA ' + d.cota.ia + ' · local ' + d.cota.local : '--'));
    U.corpo.appendChild(h('h3', { text: 'Últimos erros' }));
    if (!d.erros.length) U.corpo.appendChild(h('p', { class: 'es-er', text: 'Nenhum erro guardado.' }));
    d.erros.slice(-8).reverse().forEach(function (e) { U.corpo.appendChild(h('p', { class: 'es-er' }, [e.msg, h('small', { text: data(e.t) + (e.n > 1 ? ' · ' + e.n + ' vezes' : '') + (e.onde ? ' · ' + e.onde : '') })])); });
  }
  function medir() {
    if (medindo) return Promise.resolve();
    medindo = true; desenhar();
    return juntar().then(function (d) { ultimo = d; }, function () { /* mantém a anterior */ }).then(function () { medindo = false; desenhar(); });
  }
  function aviso(t) { U.aviso.textContent = t; clearTimeout(aviso.id); aviso.id = setTimeout(function () { U.aviso.textContent = ''; }, 5000); }
  function copiar() {
    if (!ultimo) return;
    var t = relatorio(ultimo);
    (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { aviso('Relatório copiado.'); }, function () {
      try { var ta = h('textarea', { 'aria-hidden': 'true' }); ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); aviso('Relatório copiado.'); } catch (e) { aviso('Não consegui copiar neste navegador.'); }
    });
  }
  function atualizarApp() {
    if (!('serviceWorker' in navigator)) { aviso('Este navegador não tem service worker.'); return; }
    navigator.serviceWorker.getRegistration().then(function (reg) {
      if (!reg) { aviso('O guardador offline não está registrado.'); return; }
      return reg.update().then(function () {
        if (reg.waiting) { aviso('Versão nova achada. Atualizando…'); reg.waiting.postMessage('SKIP_WAITING'); setTimeout(function () { location.reload(); }, 800); }
        else if (reg.installing) { aviso('Baixando versão nova…'); setTimeout(medir, 4000); }
        else { aviso('Você já está na versão mais recente.'); medir(); }
      });
    }).catch(function () { aviso('Sem internet para buscar atualização.'); });
  }
  function criarPainel() {
    U.quando = h('small'); U.corpo = h('div', { 'aria-live': 'polite' }); U.aviso = h('p', { class: 'es-rod', role: 'status' });
    U.saude = h('div', { 'aria-live': 'polite' });
    U.seg = h('div', {});
    painel = h('div', { class: 'es-pn', role: 'dialog', 'aria-label': 'Estado do Paulus', hidden: true }, [
      h('div', { class: 'es-top' }, [h('div', {}, [h('h2', { text: 'Estado do Paulus' }), U.quando]), h('button', { type: 'button', class: 'es-x', 'aria-label': 'Fechar', text: '✕', on: { click: function () { mostrar(false); try { botao.focus(); } catch (e) { /* ok */ } } } })]),
      U.saude,
      U.seg,
      U.corpo,
      h('div', { class: 'es-acoes' }, [
        h('button', { type: 'button', text: '↻ Medir de novo', on: { click: medir } }),
        h('button', { type: 'button', text: '⬆ Buscar atualização', on: { click: atualizarApp } }),
        h('button', { type: 'button', text: '⧉ Copiar relatório', on: { click: copiar } }),
        h('button', { type: 'button', text: '🗑 Limpar erros', on: { click: function () { erros = []; guardar(); if (ultimo) ultimo.erros = []; ultimo && (ultimo.dicas = diagnosticar(ultimo)); desenhar(); } } })
      ]),
      U.aviso,
      h('p', { class: 'es-rod', text: 'Tudo é lido neste aparelho. O relatório copiado não leva conversa, nome nem endereço.' })
    ]);
    document.body.appendChild(painel);
    document.addEventListener('keydown', function (e) { if (aberto && e.key === 'Escape') { e.stopPropagation(); mostrar(false); } }, true);
    document.addEventListener('pointerdown', function (e) { if (aberto && !painel.contains(e.target) && !(botao && botao.contains(e.target))) mostrar(false); }, true);
  }
  function mostrar(v) {
    if (!painel) criarPainel();
    aberto = typeof v === 'boolean' ? v : !aberto; painel.hidden = !aberto;
    if (botao) { botao.setAttribute('aria-expanded', String(aberto)); botao.classList.toggle('on', aberto); }
    if (aberto) { if (window.PaulusSaude) window.PaulusSaude.montar(U.saude); if (window.PaulusSeguranca) window.PaulusSeguranca.montar(U.seg); desenhar(); medir(); }
  }
  function iniciar() {
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    botao = document.getElementById('es');
    if (botao) botao.addEventListener('click', function () { mostrar(); });
  }

  window.PaulusEstado = {
    abrir: function () { mostrar(true); }, fechar: function () { mostrar(false); }, medir: juntar, relatorio: relatorio, erros: function () { return erros.slice(); }, registrarErro: registrar,
    _teste: { bytes: bytes, ms: ms, nomeArquivo: nomeArquivo, limparMsg: limparMsg, lerErros: lerErros, juntarErro: juntarErro, resumirTravadas: resumirTravadas, resumirCache: resumirCache, diagnosticar: diagnosticar, relatorio: relatorio, CHAVE: CHAVE, MAX_ERROS: MAX_ERROS }
  };
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  }
})();

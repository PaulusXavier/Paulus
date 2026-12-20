/* Paulus — tempo e previsão no cabeçalho (botão #cl) e painel com data, hora e os próximos dias.
 *
 * Onde você está: pede a localização do aparelho UMA vez (o navegador pergunta); se negar ou faltar sinal, usa Boa Vista, RR.
 * A posição é arredondada (2 casas, cerca de 1 km), guardada só neste aparelho e enviada apenas ao Open-Meteo (previsão) e,
 * para descobrir o nome da cidade, ao Nominatim/OpenStreetMap. Nada passa pelo Worker nem pela IA.
 * Guarda a última previsão por 30 min (abre na hora e funciona sem internet, marcada como "salva").
 * Sem innerHTML: todo texto entra por textContent. ES5 de propósito (Safari/Android antigos). Veja docs/CLIMA.md. */
(function () {
  'use strict';

  var CHAVE = 'paulus_clima_v1';
  var API = 'https://api.open-meteo.com/v1/forecast';
  var REV = 'https://nominatim.openstreetmap.org/reverse';
  var BOA_VISTA = { lat: 2.82, lng: -60.67, nome: 'Boa Vista, RR' };
  var VALIDADE = 30 * 60 * 1000;

  // ---------------------------------------------------------------- utilidades (puras)
  var CODIGOS = {
    0: ['Céu limpo', '☀️', '🌙'], 1: ['Quase limpo', '🌤️', '🌙'], 2: ['Parcialmente nublado', '⛅', '☁️'], 3: ['Nublado', '☁️', '☁️'],
    45: ['Neblina', '🌫️', '🌫️'], 48: ['Neblina com geada', '🌫️', '🌫️'],
    51: ['Garoa fraca', '🌦️', '🌧️'], 53: ['Garoa', '🌦️', '🌧️'], 55: ['Garoa forte', '🌧️', '🌧️'], 56: ['Garoa gelada', '🌧️', '🌧️'], 57: ['Garoa gelada forte', '🌧️', '🌧️'],
    61: ['Chuva fraca', '🌦️', '🌧️'], 63: ['Chuva', '🌧️', '🌧️'], 65: ['Chuva forte', '🌧️', '🌧️'], 66: ['Chuva gelada', '🌧️', '🌧️'], 67: ['Chuva gelada forte', '🌧️', '🌧️'],
    71: ['Neve fraca', '🌨️', '🌨️'], 73: ['Neve', '🌨️', '🌨️'], 75: ['Neve forte', '❄️', '❄️'], 77: ['Grãos de neve', '🌨️', '🌨️'],
    80: ['Pancadas de chuva fracas', '🌦️', '🌧️'], 81: ['Pancadas de chuva', '🌧️', '🌧️'], 82: ['Pancadas de chuva fortes', '⛈️', '⛈️'],
    85: ['Pancadas de neve', '🌨️', '🌨️'], 86: ['Pancadas de neve fortes', '🌨️', '🌨️'],
    95: ['Trovoada', '⛈️', '⛈️'], 96: ['Trovoada com granizo', '⛈️', '⛈️'], 99: ['Trovoada com granizo forte', '⛈️', '⛈️']
  };
  var CHUVA = { 51: 1, 53: 1, 55: 1, 56: 1, 57: 1, 61: 1, 63: 1, 65: 1, 66: 1, 67: 1, 80: 1, 81: 1, 82: 1, 95: 1, 96: 1, 99: 1 };
  var SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  var SEMANA_LONGA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

  function z(n) { return (n < 10 ? '0' : '') + n; }
  function num(v) { v = +v; return isFinite(v) ? v : null; }
  function arred(v) { return v == null ? null : Math.round(v); }
  function coord(v) { return Math.round(v * 100) / 100; }
  function descricao(cod, dia) {
    var c = CODIGOS[cod] || ['Tempo indefinido', '🌡️', '🌡️'];
    return { texto: c[0], icone: dia === false ? c[2] : c[1] };
  }
  function ehChuva(cod) { return !!CHUVA[cod]; }
  function urlPrevisao(lat, lng) {
    return API + '?latitude=' + coord(lat) + '&longitude=' + coord(lng) +
      '&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,is_day' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum' +
      '&timezone=auto&forecast_days=4&wind_speed_unit=kmh';
  }
  // Resposta do Open-Meteo -> { agora, dias[], em } ou null se vier fora do formato.
  function ler(j) {
    if (!j || typeof j !== 'object' || !j.current || !j.daily || !Array.isArray(j.daily.time)) return null;
    var c = j.current, d = j.daily, temp = num(c.temperature_2m);
    if (temp == null) return null;
    var dias = [], i;
    for (i = 0; i < d.time.length && i < 4; i++) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d.time[i]))) continue;
      dias.push({ data: d.time[i], cod: num(d.weather_code && d.weather_code[i]), max: arred(num(d.temperature_2m_max && d.temperature_2m_max[i])), min: arred(num(d.temperature_2m_min && d.temperature_2m_min[i])), prob: arred(num(d.precipitation_probability_max && d.precipitation_probability_max[i])), mm: num(d.precipitation_sum && d.precipitation_sum[i]) });
    }
    if (!dias.length) return null;
    return {
      agora: { temp: arred(temp), sens: arred(num(c.apparent_temperature)), umid: arred(num(c.relative_humidity_2m)), vento: arred(num(c.wind_speed_10m)), chuva: num(c.precipitation), cod: num(c.weather_code), dia: c.is_day !== 0 },
      dias: dias, em: String(c.time || '')
    };
  }
  function nomeDia(iso, i) {
    if (i === 0) return 'Hoje'; if (i === 1) return 'Amanhã';
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso); if (!m) return iso;
    var d = new Date(+m[1], +m[2] - 1, +m[3]); return SEMANA[d.getDay()] + ' ' + z(d.getDate()) + '/' + z(d.getMonth() + 1);
  }
  // Frase curta para o mascote e para o painel; vazia quando não há nada de especial hoje.
  function aviso(dados) {
    if (!dados || !dados.dias || !dados.dias.length) return '';
    var hoje = dados.dias[0], prob = hoje.prob || 0;
    if (prob >= 60 || (ehChuva(hoje.cod) && prob >= 40)) return 'Previsão de chuva hoje (' + prob + '%). Leve o guarda-chuva.';
    if (hoje.max != null && hoje.max >= 36) return 'Calor forte hoje, máxima de ' + hoje.max + '°. Beba bastante água.';
    if (dados.agora && dados.agora.sens != null && dados.agora.sens >= 40) return 'Sensação de ' + dados.agora.sens + '° agora. Procure sombra e beba água.';
    return '';
  }
  function resumo(dados, lugar) {
    if (!dados) return 'Previsão do tempo indisponível.';
    var a = dados.agora, d = descricao(a.cod, a.dia), h = dados.dias[0];
    return (lugar ? lugar + ': ' : '') + a.temp + '°, ' + d.texto.toLowerCase() + (h && h.max != null ? '. Hoje: máx. ' + h.max + '°, mín. ' + h.min + '°' + (h.prob != null ? ', chuva ' + h.prob + '%' : '') : '') + '.';
  }
  function dataLonga(d) { return SEMANA_LONGA[d.getDay()] + ', ' + d.getDate() + ' de ' + MESES[d.getMonth()] + ' de ' + d.getFullYear(); }
  function hhmm(d) { return z(d.getHours()) + ':' + z(d.getMinutes()); }

  // ---------------------------------------------------------------- estado e armazenamento
  var estado = { lat: BOA_VISTA.lat, lng: BOA_VISTA.lng, nome: BOA_VISTA.nome, origem: 'padrao', dados: null, quando: 0, negou: false, avisoDia: '' };
  var carregando = false, erro = '', painel = null, botao = null, aberto = false, U = {}, relogioId = 0;

  function lerLocal() {
    try {
      var s = JSON.parse(localStorage.getItem(CHAVE) || 'null');
      if (!s || typeof s !== 'object') return;
      if (num(s.lat) != null && num(s.lng) != null && Math.abs(s.lat) <= 90 && Math.abs(s.lng) <= 180) { estado.lat = s.lat; estado.lng = s.lng; }
      if (typeof s.nome === 'string') estado.nome = s.nome.slice(0, 80);
      estado.origem = s.origem === 'gps' ? 'gps' : 'padrao';
      estado.negou = !!s.negou; estado.quando = num(s.quando) || 0; estado.avisoDia = String(s.avisoDia || '');
      estado.dados = s.dados && ler({ current: s.dados.cur, daily: s.dados.dia }) ? s.dados : null;
    } catch (e) { /* sem armazenamento: segue em memória */ }
  }
  function gravarLocal() {
    try { localStorage.setItem(CHAVE, JSON.stringify({ lat: estado.lat, lng: estado.lng, nome: estado.nome, origem: estado.origem, negou: estado.negou, quando: estado.quando, avisoDia: estado.avisoDia, dados: estado.dados })); } catch (e) { /* ok */ }
  }

  // ---------------------------------------------------------------- rede
  function buscarJson(url, ms) {
    var ctl = typeof AbortController === 'function' ? new AbortController() : null, t = ctl ? setTimeout(function () { ctl.abort(); }, ms || 10000) : 0;
    return fetch(url, ctl ? { signal: ctl.signal, headers: { Accept: 'application/json' } } : { headers: { Accept: 'application/json' } })
      .then(function (r) { if (t) clearTimeout(t); if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .catch(function (e) { if (t) clearTimeout(t); throw e; });
  }
  // O Open-Meteo devolve a resposta bruta; guardamos só o que o painel usa (cur = current, dia = daily).
  function atualizar(forcar) {
    if (carregando) return Promise.resolve();
    if (!forcar && estado.dados && Date.now() - estado.quando < VALIDADE) { desenhar(); return Promise.resolve(); }
    if (typeof fetch !== 'function') { erro = 'Este navegador não consegue buscar a previsão.'; desenhar(); return Promise.resolve(); }
    carregando = true; erro = ''; desenhar();
    return buscarJson(urlPrevisao(estado.lat, estado.lng)).then(function (j) {
      var d = ler(j); if (!d) throw new Error('formato');
      estado.dados = { cur: j.current, dia: j.daily }; estado.quando = Date.now();
      gravarLocal(); avisarMascote();
    }).catch(function () {
      erro = estado.dados ? 'Sem conexão: mostrando a última previsão salva.' : 'Não consegui buscar a previsão agora. Confira a internet e toque em Atualizar.';
    }).then(function () { carregando = false; desenhar(); });
  }
  function dadosAtuais() { return estado.dados ? ler({ current: estado.dados.cur, daily: estado.dados.dia }) : null; }
  function nomeDoLugar(lat, lng) {
    return buscarJson(REV + '?format=jsonv2&zoom=10&addressdetails=1&accept-language=pt-BR&lat=' + coord(lat) + '&lon=' + coord(lng), 8000).then(function (j) {
      var a = (j && j.address) || {}, cidade = a.city || a.town || a.village || a.municipality || a.county || '', uf = String(a['ISO3166-2-lvl4'] || '').replace(/^BR-/, '');
      if (!cidade) return '';
      return (cidade + (uf ? ', ' + uf : '')).slice(0, 80);
    }).catch(function () { return ''; });
  }

  // ---------------------------------------------------------------- localização
  function usarPosicao(lat, lng, origem) {
    var mudou = Math.abs(lat - estado.lat) > 0.02 || Math.abs(lng - estado.lng) > 0.02 || origem !== estado.origem;
    estado.lat = coord(lat); estado.lng = coord(lng); estado.origem = origem; estado.negou = false;
    if (mudou) { estado.dados = null; estado.quando = 0; estado.nome = 'Sua localização'; }
    gravarLocal();
    var p = atualizar(true);
    if (mudou) nomeDoLugar(estado.lat, estado.lng).then(function (n) { if (n) { estado.nome = n; gravarLocal(); desenhar(); } });
    return p;
  }
  function usarBoaVista() {
    estado.lat = BOA_VISTA.lat; estado.lng = BOA_VISTA.lng; estado.nome = BOA_VISTA.nome; estado.origem = 'padrao'; estado.dados = null; estado.quando = 0;
    gravarLocal(); return atualizar(true);
  }
  function pedirPosicao(manual) {
    if (!navigator.geolocation || (typeof window.isSecureContext === 'boolean' && !window.isSecureContext)) {
      if (manual) erro = 'Este aparelho ou navegador não informa a localização.';
      return usarPosicaoPadraoSeVazio();
    }
    carregando = true; erro = ''; desenhar();
    return new Promise(function (resolve) {
      navigator.geolocation.getCurrentPosition(function (p) { carregando = false; resolve(usarPosicao(p.coords.latitude, p.coords.longitude, 'gps')); }, function (e) {
        carregando = false; estado.negou = !!(e && e.code === 1); gravarLocal();
        var msg = e && e.code === 1 ? 'Localização negada. Libere nas permissões do site para usar a sua posição.' : 'Não consegui obter a localização agora.';
        resolve(usarPosicaoPadraoSeVazio().then(function () { if (manual) { erro = msg; desenhar(); } }));
      }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 600000 });
    });
  }
  function usarPosicaoPadraoSeVazio() { return atualizar(false); }

  // ---------------------------------------------------------------- mascote
  function avisarMascote() {
    var d = dadosAtuais(), a = aviso(d), hoje = new Date().toISOString().slice(0, 10);
    if (!a || estado.avisoDia === hoje) return;
    estado.avisoDia = hoje; gravarLocal();
    try { window.dispatchEvent(new CustomEvent('paulus:clima', { detail: { aviso: a } })); } catch (e) { /* sem CustomEvent */ }
  }

  // ---------------------------------------------------------------- tela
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
    '.cl-chip{display:inline-flex;align-items:center;gap:5px;flex:none;height:36px;padding:0 9px;border-radius:8px;border:1px solid var(--bd2,#37e6ff55);background:var(--panel,#081c26);color:var(--c,#37e6ff);font:600 12px var(--mono,monospace);letter-spacing:.04em;cursor:pointer;white-space:nowrap}' +
    '.cl-chip:hover,.cl-chip.on{border-color:var(--c,#37e6ff);background:var(--panel2,#0e2938)}.cl-chip span.i{font-size:16px;line-height:1}' +
    '@media(max-width:430px){.cl-chip{height:32px;padding:0 6px;gap:3px}}' +
    '.cl-pn{position:fixed;top:56px;right:10px;z-index:9200;width:min(360px,calc(100vw - 20px));max-height:calc(100vh - 70px);max-height:calc(100dvh - 70px);overflow:auto;padding:14px;border-radius:14px;border:1px solid var(--c,#37e6ff);background:var(--bg,#02070c);color:var(--t,#d6f7ff);font-family:var(--hud,system-ui,sans-serif);box-shadow:0 12px 40px #000a}' +
    '.cl-pn[hidden]{display:none}.cl-top{display:flex;align-items:flex-start;gap:10px}.cl-top>div{flex:1;min-width:0}.cl-top h2{margin:0;font-size:15px;letter-spacing:.05em;overflow-wrap:anywhere}.cl-top small{display:block;margin-top:3px;font-size:12px;color:var(--mut,#7fb7c4)}' +
    '.cl-x{flex:none;min-width:40px;min-height:40px;border:1px solid var(--bd2,#37e6ff55);border-radius:10px;background:transparent;color:inherit;font-size:18px;cursor:pointer}' +
    '.cl-agora{display:flex;align-items:center;gap:12px;margin:12px 0;padding:12px;border:1px solid var(--bd,#37e6ff33);border-radius:12px;background:var(--panel,#081c26)}.cl-agora .g{font-size:44px;line-height:1}.cl-agora b{font-size:34px;line-height:1}.cl-agora small{display:block;font-size:13px;color:var(--mut,#9cc3cd);margin-top:3px}' +
    '.cl-det{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:12px}.cl-det div{padding:8px;border:1px solid var(--bd,#37e6ff33);border-radius:10px;text-align:center}.cl-det small{display:block;font-size:11px;color:var(--mut,#7fb7c4);text-transform:uppercase;letter-spacing:.05em}.cl-det b{font-size:15px}' +
    '.cl-dia{display:grid;grid-template-columns:76px 28px 1fr auto;align-items:center;gap:8px;padding:8px 4px;border-top:1px solid var(--bd,#37e6ff33);font-size:14px}.cl-dia .i{font-size:20px}.cl-dia small{color:var(--mut,#9cc3cd)}.cl-dia b{white-space:nowrap}' +
    '.cl-aviso{margin:0 0 12px;padding:9px 12px;border:1px solid var(--a,#ffb347);border-radius:10px;font-size:14px}.cl-erro{margin:0 0 10px;font-size:13px;color:var(--a,#ffb347)}' +
    '.cl-acoes{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}.cl-acoes button{flex:1 1 auto;min-height:44px;padding:0 12px;border-radius:10px;border:1px solid var(--bd2,#37e6ff55);background:transparent;color:inherit;font:inherit;font-size:14px;cursor:pointer}.cl-acoes button:hover{border-color:var(--c,#37e6ff)}' +
    '.cl-rod{margin:10px 0 0;font-size:11px;color:var(--mut,#7fb7c4);line-height:1.5}';

  function desenhar() {
    var d = dadosAtuais();
    if (botao) {
      var ic = botao.querySelector('.i'), tx = botao.querySelector('.t');
      if (d) { var ds = descricao(d.agora.cod, d.agora.dia); ic.textContent = ds.icone; tx.textContent = d.agora.temp + '°'; botao.setAttribute('aria-label', 'Previsão do tempo. ' + resumo(d, estado.nome)); botao.title = resumo(d, estado.nome); }
      else { ic.textContent = carregando ? '⏳' : '🌡️'; tx.textContent = '--'; botao.setAttribute('aria-label', 'Previsão do tempo'); botao.title = erro || 'Previsão do tempo'; }
    }
    if (!painel || !aberto) return;
    U.lugar.textContent = estado.nome + (estado.origem === 'gps' ? ' · sua localização' : ' · local padrão');
    renderRelogio();
    U.corpo.textContent = '';
    if (erro) U.corpo.appendChild(h('p', { class: 'cl-erro', role: 'status', text: erro }));
    if (!d) { U.corpo.appendChild(h('p', { class: 'cl-erro', text: carregando ? 'Buscando a previsão…' : 'Sem previsão ainda.' })); return; }
    var a = d.agora, av = aviso(d);
    ds = descricao(a.cod, a.dia);
    if (av) U.corpo.appendChild(h('p', { class: 'cl-aviso', text: av }));
    U.corpo.appendChild(h('div', { class: 'cl-agora' }, [h('span', { class: 'g', 'aria-hidden': 'true', text: ds.icone }), h('div', {}, [h('b', { text: a.temp + '°C' }), h('small', { text: ds.texto + (a.sens != null ? ' · sensação ' + a.sens + '°' : '') })])]));
    U.corpo.appendChild(h('div', { class: 'cl-det' }, [
      h('div', {}, [h('small', { text: 'Umidade' }), h('b', { text: a.umid != null ? a.umid + '%' : '--' })]),
      h('div', {}, [h('small', { text: 'Vento' }), h('b', { text: a.vento != null ? a.vento + ' km/h' : '--' })]),
      h('div', {}, [h('small', { text: 'Chuva agora' }), h('b', { text: a.chuva != null ? String(a.chuva).replace('.', ',') + ' mm' : '--' })])
    ]));
    d.dias.forEach(function (x, i) {
      var dd = descricao(x.cod, true);
      U.corpo.appendChild(h('div', { class: 'cl-dia' }, [h('b', { text: nomeDia(x.data, i) }), h('span', { class: 'i', 'aria-hidden': 'true', text: dd.icone }), h('small', { text: dd.texto + (x.prob != null ? ' · chuva ' + x.prob + '%' : '') }), h('b', { text: (x.max != null ? x.max : '--') + '° / ' + (x.min != null ? x.min : '--') + '°' })]));
    });
    var salvo = estado.quando ? new Date(estado.quando) : null;
    U.corpo.appendChild(h('p', { class: 'cl-rod', text: 'Atualizado às ' + (salvo ? hhmm(salvo) : '--:--') + '. Fonte: Open-Meteo. A posição fica só neste aparelho.' }));
  }
  function renderRelogio() { if (!U.data) return; var n = new Date(); U.data.textContent = dataLonga(n) + ' · ' + hhmm(n); }

  function criarPainel() {
    U.lugar = h('small'); U.data = h('small'); U.corpo = h('div', { 'aria-live': 'polite' });
    painel = h('div', { class: 'cl-pn', role: 'dialog', 'aria-label': 'Previsão do tempo', hidden: true }, [
      h('div', { class: 'cl-top' }, [h('div', {}, [h('h2', { text: 'Previsão do tempo' }), U.lugar, U.data]), h('button', { type: 'button', class: 'cl-x', 'aria-label': 'Fechar', text: '✕', on: { click: function () { mostrar(false); } } })]),
      U.corpo,
      h('div', { class: 'cl-acoes' }, [
        h('button', { type: 'button', text: '📍 Usar minha localização', on: { click: function () { pedirPosicao(true); } } }),
        h('button', { type: 'button', text: 'Boa Vista', on: { click: function () { usarBoaVista(); } } }),
        h('button', { type: 'button', text: '↻ Atualizar', on: { click: function () { atualizar(true); } } })
      ])
    ]);
    document.body.appendChild(painel);
    document.addEventListener('keydown', function (e) { if (aberto && e.key === 'Escape') { e.stopPropagation(); mostrar(false); try { botao.focus(); } catch (x) { /* ok */ } } }, true);
    document.addEventListener('pointerdown', function (e) { if (aberto && !painel.contains(e.target) && !(botao && botao.contains(e.target))) mostrar(false); }, true);
  }
  function mostrar(v) {
    if (!painel) criarPainel();
    aberto = typeof v === 'boolean' ? v : !aberto; painel.hidden = !aberto;
    if (botao) { botao.setAttribute('aria-expanded', String(aberto)); botao.classList.toggle('on', aberto); }
    clearInterval(relogioId);
    if (aberto) { desenhar(); relogioId = setInterval(renderRelogio, 15000); atualizar(false); }
  }

  // ---------------------------------------------------------------- início
  function iniciar() {
    var rel = document.getElementById('hr'); if (!rel || !rel.parentNode) return;
    lerLocal();
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    botao = h('button', { type: 'button', id: 'cl', class: 'cl-chip', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-label': 'Previsão do tempo', title: 'Previsão do tempo', on: { click: function () { mostrar(); } } }, [h('span', { class: 'i', 'aria-hidden': 'true', text: '🌡️' }), h('span', { class: 't', text: '--' })]);
    rel.parentNode.insertBefore(botao, rel);
    desenhar();
    // Primeira vez: pergunta a localização (o navegador pede permissão). Já liberada: usa em silêncio. Negada ou sem GPS: Boa Vista.
    var jaTem = estado.origem === 'gps' || estado.negou;
    function comecar(permitido) {
      if (permitido === 'granted' || (!jaTem && permitido !== 'denied')) pedirPosicao(false); else atualizar(false);
    }
    try {
      if (navigator.permissions && navigator.permissions.query) navigator.permissions.query({ name: 'geolocation' }).then(function (p) { comecar(p.state); }, function () { comecar(''); });
      else comecar('');
    } catch (e) { comecar(''); }
    setInterval(function () { if (!document.hidden) atualizar(false); }, VALIDADE);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) atualizar(false); });
    window.addEventListener('online', function () { atualizar(true); });
  }

  // Estado de agora (para o painel Hoje e o resumo da manhã): onde, quando foi buscado e a previsão já lida (ou null).
  function atual() { return { lat: estado.lat, lng: estado.lng, nome: estado.nome, origem: estado.origem, quando: estado.quando, dados: dadosAtuais() }; }
  window.PaulusClima = { atual: atual, ler: ler, descricao: descricao, aviso: aviso, resumo: resumo, nomeDia: nomeDia, urlPrevisao: urlPrevisao, ehChuva: ehChuva, dataLonga: dataLonga, coord: coord, abrir: mostrar, atualizar: atualizar, padrao: BOA_VISTA };
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  }
})();

/* Paulus — painel Hoje: o dia de trabalho numa tela só (agenda, prazos, lembretes, contas da semana, clima e documento em uso).
   Só lê o que os outros módulos já guardam no aparelho; não grava nada. resumir(ctx) é puro (testável); o painel desenha o resultado.
   ctx = { hoje:'AAAA-MM-DD', agora:ms, dias (agenda; null = bloqueada), lembretes:[{texto,quando}], contas:[{nome,falta,venc}], clima:'', doc:{nome} } */
(function (root) {
  'use strict';
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function chaveDe(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function br(k) { var p = k.split('-'); return p[2] + '/' + p[1]; }
  function sr(k) { var p = k.split('-'); return Math.round(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000); }
  var JANELA_PRAZO = 30, MAX_PRAZOS = 8;

  function resumir(c) {
    c = c || {};
    var DU = root.PaulusDiasUteis, hoje = c.hoje || chaveDe(new Date()), agora = c.agora || Date.now();
    var out = { hoje: hoje, util: null, restantes: null, agenda: null, prazos: [], lembretes: [], contas: [], clima: c.clima || '', doc: (c.doc && c.doc.nome) || '' };
    if (DU) {
      var ano = +hoje.slice(0, 4), w = new Date(Date.UTC(ano, +hoje.slice(5, 7) - 1, +hoje.slice(8))).getUTCDay(), f = DU.feriados(ano).filter(function (x) { return x.k === hoje; })[0];
      out.util = { ok: DU.ehUtil(hoje), motivo: f ? f.nome : (w === 0 || w === 6 ? 'fim de semana' : '') };
      var fim = hoje.slice(0, 8) + pad(new Date(ano, +hoje.slice(5, 7), 0).getDate());
      out.restantes = DU.contar(hoje, fim);
    }
    if (c.dias) {
      out.agenda = (c.dias[hoje] || []).filter(function (e) { return e && !e.done; }).map(function (e) { return { texto: e.text, hora: e.time || '', cat: e.cat || '' }; })
        .sort(function (a, b) { return (a.hora || '99:99') < (b.hora || '99:99') ? -1 : (a.hora || '99:99') > (b.hora || '99:99') ? 1 : 0; });
      Object.keys(c.dias).sort().forEach(function (k) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) return;
        if (k > hoje && sr(k) - sr(hoje) > JANELA_PRAZO) return;
        c.dias[k].forEach(function (e) {
          if (e && e.cat === 'prazo' && !e.done) out.prazos.push({ k: k, texto: e.text, atrasado: k < hoje, uteis: DU && k >= hoje ? DU.contar(hoje, k) : null });
        });
      });
      out.prazos.sort(function (a, b) { return a.atrasado !== b.atrasado ? (a.atrasado ? -1 : 1) : (a.k < b.k ? -1 : a.k > b.k ? 1 : 0); });
      out.prazos = out.prazos.slice(0, MAX_PRAZOS);
    }
    out.lembretes = (c.lembretes || []).filter(function (l) { return l && l.quando >= agora && l.quando <= agora + 36 * 3600000; })
      .sort(function (a, b) { return a.quando - b.quando; }).slice(0, 4).map(function (l) { var d = new Date(l.quando); return { texto: l.texto, hora: pad(d.getHours()) + ':' + pad(d.getMinutes()), hoje: chaveDe(d) === hoje }; });
    out.contas = (c.contas || []).slice(0, 5);
    return out;
  }

  // ---------------------------------------------------------------- resumo da manhã (aviso das 7h, também com o app fechado)
  // A agenda monta o texto do dia e chama extrasManha(k) para juntar contas, parcela do apartamento e tempo. Tudo puro, exceto extrasManha (lê os painéis).
  function moeda(v) { v = Math.round((+v || 0) * 100) / 100; var p = v.toFixed(2).split('.'); return 'R$ ' + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + p[1]; }
  function quandoFalta(n) { return n <= 0 ? 'hoje' : n === 1 ? 'amanhã' : 'em ' + n + ' dias'; }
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
  // c = { contas:[{nome,falta,valor,apto}], atrasadas:[nomes] } -> linhas de texto (parcela do apartamento até 10 dias antes; as outras contas até 7)
  function linhasManha(c) {
    c = c || {}; var out = [], apto = null, outras = [];
    (c.contas || []).forEach(function (x) {
      if (!x || !(x.falta >= 0)) return;
      if (x.apto) { if (x.falta <= 10) apto = x; } else if (x.falta <= 7) outras.push(x);
    });
    if (apto) out.push('🏠 Parcela do apartamento vence ' + quandoFalta(apto.falta) + (apto.valor > 0 ? ' (' + moeda(apto.valor) + ')' : ''));
    if (outras.length) {
      var m = outras.slice(0, 4).map(function (x) { return x.nome + ' ' + quandoFalta(x.falta) + (x.valor > 0 ? ' (' + moeda(x.valor) + ')' : ''); });
      if (outras.length > 4) m.push('+' + (outras.length - 4));
      out.push('💸 Contas: ' + m.join(' · '));
    }
    var at = (c.atrasadas || []).filter(function (n, i, l) { return n && l.indexOf(n) === i; });
    if (at.length) out.push('⚠ Em atraso: ' + at.slice(0, 3).join(', ') + (at.length > 3 ? ' +' + (at.length - 3) : ''));
    return out;
  }
  // Para o dia k ('AAAA-MM-DD'): { linhas (contas, parcela, atraso), clima (frase salva, só hoje e amanhã), cl ({lat,lng,k,f} para o service worker buscar o tempo na hora do aviso) }
  function extrasManha(k) {
    var r = { linhas: [], clima: '', cl: null }, p = /^(\d{4})-(\d\d)-(\d\d)$/.exec(k || '');
    if (!p) return r;
    var D = root.PaulusDespesas, C = root.PaulusClima, dia = new Date(+p[1], +p[2] - 1, +p[3], 12), contas = [], atras = [];
    try {
      var est = D && D.estado && D.estado();
      if (est && D.proximosDias) {
        contas = D.proximosDias(est, dia, 10).itens.map(function (x) { return { nome: x.conta.nome, falta: x.falta, valor: x.previsto > 0 ? x.previsto : x.estimado, apto: x.conta.id === 'apto-parcela' }; });
        if (D.atrasadasGeral) atras = D.atrasadasGeral(est, dia).map(function (x) { return x.conta.nome; });
      }
    } catch (e) { /* sem despesas */ }
    r.linhas = linhasManha({ contas: contas, atrasadas: atras });
    try {
      var a = C && C.atual && C.atual();
      if (a && isFinite(a.lat) && isFinite(a.lng)) {
        r.cl = { lat: Math.round(a.lat * 100) / 100, lng: Math.round(a.lng * 100) / 100, k: k };
        var dif = Math.round((Date.UTC(+p[1], +p[2] - 1, +p[3]) - Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())) / 86400000);
        var dd = a.dados && a.dados.dias, alvo = null;
        if (dd && dif >= 0 && dif <= 1 && a.quando && Date.now() - a.quando <= 36 * 3600000) dd.forEach(function (x) { if (x.data === k) alvo = x; });
        r.clima = alvo ? climaLinha(alvo) : '';
        if (r.clima) r.cl.f = r.clima;
      }
    } catch (e) { /* sem clima */ }
    return r;
  }

  // ---------------------------------------------------------------- ao vivo
  function coletar() {
    var A = root.PaulusAgenda, L = root.PaulusLembretes, D = root.PaulusDespesas, C = root.PaulusClima, K = root.PaulusConsole, hoje = chaveDe(new Date()), ctx = { hoje: hoje, agora: Date.now(), dias: null, lembretes: [], contas: [], clima: '', doc: null };
    try { if (A && A.dias) ctx.dias = A.dias(); } catch (e) { /* sem agenda */ }
    try { if (L && L.lista) ctx.lembretes = L.lista(); } catch (e) { /* sem lembretes */ }
    try {
      var est = D && D.estado && D.estado();
      if (est && D.proximosDias) ctx.contas = D.proximosDias(est, new Date(), 7).itens.slice(0, 5).map(function (x) { return { nome: x.conta.nome, falta: x.falta, venc: chaveDe(x.venc) }; });
    } catch (e) { /* sem despesas */ }
    try {
      var cl = C && C.atual && C.atual(), dados = cl && cl.dados;   // C.ler é o leitor da resposta da API (sem argumento devolve nulo): o estado vem de C.atual
      if (dados && dados.agora) ctx.clima = ((C.aviso ? C.aviso(dados) + ' ' : '') + C.resumo(dados, cl && cl.nome || '')).replace(/^\s+/, '');
    } catch (e) { /* sem clima */ }
    try { if (K && K.docAtivo) ctx.doc = K.docAtivo(); } catch (e) { /* sem documento */ }
    return ctx;
  }

  var CSS = '.hj-pn{position:fixed;top:56px;right:10px;z-index:9200;width:min(400px,calc(100vw - 20px));max-height:calc(100vh - 70px);max-height:calc(100dvh - 70px);overflow:auto;padding:14px;border-radius:14px;border:1px solid var(--c,#37e6ff);background:var(--bg,#02070c);color:var(--t,#d6f7ff);font:14px/1.45 system-ui,sans-serif;box-shadow:0 0 24px #37e6ff33}' +
    '.hj-pn[hidden]{display:none}.hj-top{display:flex;justify-content:space-between;gap:8px;align-items:flex-start}.hj-top h2{margin:0;font:700 15px var(--hud,system-ui);letter-spacing:.14em;color:var(--c,#37e6ff)}' +
    '.hj-x{background:none;border:1px solid var(--bd,#37e6ff44);color:inherit;border-radius:8px;min-width:32px;min-height:32px;cursor:pointer}' +
    '.hj-s{margin-top:12px}.hj-s h3{margin:0 0 4px;font:600 11px var(--mono,monospace);letter-spacing:.12em;text-transform:uppercase;color:var(--mut,#7fb7c4)}' +
    '.hj-s ul{margin:0;padding:0;list-style:none}.hj-s li{padding:4px 0;border-bottom:1px solid #37e6ff1a}.hj-s li button{all:unset;cursor:pointer;display:block;width:100%}.hj-s small{color:var(--mut,#7fb7c4)}' +
    '.hj-late{color:var(--red,#ff6b5e)}.hj-ok{color:var(--ok,#6ee7a8)}.hj-vazio{color:var(--mut,#7fb7c4);font-size:13px}' +
    '.hj-q{display:flex;gap:6px;margin-top:10px}.hj-q input{flex:1;min-width:0;padding:7px 9px;border-radius:8px;border:1px solid var(--bd,#37e6ff44);background:#04151f;color:inherit;font:inherit}.hj-q button{border-radius:8px;border:1px solid var(--bd2,#37e6ff88);background:none;color:var(--c,#37e6ff);padding:0 12px;cursor:pointer}' +
    '.hj-res{white-space:pre-wrap;font-size:13px;margin-top:8px}';

  var painel = null, aberto = false, U = {};
  function h(tag, attrs, kids) {
    var e = document.createElement(tag); attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) { if (k === 'text') e.textContent = attrs[k]; else if (k === 'class') e.className = attrs[k]; else if (k === 'on') Object.keys(attrs.on).forEach(function (ev) { e.addEventListener(ev, attrs.on[ev]); }); else e.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (x) { if (x) e.appendChild(typeof x === 'string' ? document.createTextNode(x) : x); });
    return e;
  }
  function secao(titulo, itens, vazio) {
    var ul = h('ul'), s = h('section', { class: 'hj-s' }, [h('h3', { text: titulo })]);
    if (!itens.length) s.appendChild(h('p', { class: 'hj-vazio', text: vazio })); else { itens.forEach(function (i) { ul.appendChild(i); }); s.appendChild(ul); }
    return s;
  }
  function irAgenda(k) { return function () { if (root.PaulusAgenda && root.PaulusAgenda.irPara) { mostrar(false); root.PaulusAgenda.irPara(k); } }; }
  function desenhar() {
    var r = resumir(coletar()), c = U.corpo, d = new Date(), CL = root.PaulusClima;
    c.textContent = '';
    U.data.textContent = CL && CL.dataLonga ? CL.dataLonga(d) : d.toLocaleDateString('pt-BR');
    if (r.util) c.appendChild(h('p', {}, [h('b', { class: r.util.ok ? 'hj-ok' : 'hj-late', text: r.util.ok ? 'Hoje é dia útil.' : 'Hoje não é dia útil' + (r.util.motivo ? ': ' + r.util.motivo : '') + '.' }), ' Restam ' + r.restantes + ' dias úteis neste mês.']));
    if (r.agenda === null) c.appendChild(h('p', { class: 'hj-vazio', text: 'Agenda bloqueada: abra a Agenda e informe a senha para ver o dia.' }));
    else c.appendChild(secao('Agenda de hoje', r.agenda.map(function (a) { return h('li', {}, [a.hora ? h('b', { text: a.hora + ' ' }) : '', a.texto]); }), 'Nada pendente para hoje.'));
    if (r.agenda !== null) c.appendChild(secao('Prazos (próximos 30 dias)', r.prazos.map(function (p) {
      return h('li', {}, [h('button', { type: 'button', on: { click: irAgenda(p.k) } }, [h('span', { class: p.atrasado ? 'hj-late' : '', text: br(p.k) + ' — ' + p.texto }), h('small', { text: p.atrasado ? ' · atrasado' : p.uteis != null ? ' · ' + (p.uteis === 0 ? 'hoje' : p.uteis + (p.uteis === 1 ? ' dia útil' : ' dias úteis')) : '' })])]);
    }), 'Nenhum prazo pendente.'));
    c.appendChild(secao('Lembretes', r.lembretes.map(function (l) { return h('li', {}, [h('b', { text: (l.hoje ? 'hoje ' : 'amanhã ') + l.hora + ' ' }), l.texto]); }), 'Nenhum lembrete nas próximas 36 horas.'));
    c.appendChild(secao('Contas da semana', r.contas.map(function (x) { return h('li', {}, [x.nome, h('small', { text: ' · ' + (x.falta === 0 ? 'vence hoje' : x.falta < 0 ? 'atrasada' : 'em ' + x.falta + ' d') })]); }), 'Nenhuma conta vence nos próximos 7 dias.'));
    if (r.clima) c.appendChild(h('section', { class: 'hj-s' }, [h('h3', { text: 'Tempo' }), h('p', { text: r.clima })]));
    if (r.doc) c.appendChild(h('section', { class: 'hj-s' }, [h('h3', { text: 'Documento em uso' }), h('p', { text: r.doc })]));
  }
  function buscarAqui() {
    var BG = root.PaulusBuscaGlobal, q = U.q.value.trim();
    U.res.textContent = BG && q ? BG.responder(q).replace(/\*\*/g, '') : '';
  }
  function criar() {
    U.data = h('small'); U.corpo = h('div', { 'aria-live': 'polite' }); U.res = h('div', { class: 'hj-res' });
    U.q = h('input', { type: 'text', placeholder: 'Buscar em tudo…', 'aria-label': 'Buscar em tudo', on: { keydown: function (e) { if (e.key === 'Enter') { e.preventDefault(); buscarAqui(); } } } });
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    painel = h('div', { class: 'hj-pn', role: 'dialog', 'aria-label': 'Hoje', hidden: '' }, [
      h('div', { class: 'hj-top' }, [h('div', {}, [h('h2', { text: 'HOJE' }), U.data]), h('button', { type: 'button', class: 'hj-x', 'aria-label': 'Fechar', text: '✕', on: { click: function () { mostrar(false); } } })]),
      U.corpo,
      h('div', { class: 'hj-q' }, [U.q, h('button', { type: 'button', text: 'Buscar', on: { click: buscarAqui } })]), U.res
    ]);
    document.body.appendChild(painel);
    document.addEventListener('keydown', function (e) { if (aberto && e.key === 'Escape') { e.stopPropagation(); mostrar(false); } }, true);
  }
  function mostrar(v) {
    if (!painel) criar();
    aberto = typeof v === 'boolean' ? v : !aberto; painel.hidden = !aberto;
    if (aberto) { U.res.textContent = ''; desenhar(); }
  }

  root.PaulusHoje = { abrir: mostrar, resumir: resumir, coletar: coletar, extrasManha: extrasManha, linhasManha: linhasManha, climaLinha: climaLinha };
})(typeof window !== 'undefined' ? window : globalThis);

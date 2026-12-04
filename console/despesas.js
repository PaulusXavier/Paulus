/* Paulus — botão "Despesas" (#dp) do cabeçalho: contas fixas que se repetem todo mês.
 *
 * Padrão: Água e esgoto (dia 1), Internet (dia 2), Energia (dia 3, paga na agência virtual da Âmbar) e Aluguel (dia 5).
 * Mostra o mês (próxima conta, pagas, faltam, em atraso), deixa marcar como paga com data/valor/observação, cadastrar outras
 * despesas, ver o resumo dos últimos 12 meses e baixar um calendário (.ics) com lembretes que se repetem todo mês.
 * Guarda no aparelho (localStorage) e, com o login do Firebase, sincroniza entre aparelhos em
 * paulus_despesas/{uid}/dados/contas (veja docs/DESPESAS.md). Nada passa pelo Worker nem pela IA.
 * Sem innerHTML: todo texto entra por textContent. ES5 de propósito (Safari/Android antigos). */
(function () {
  'use strict';

  var CHAVE = 'paulus_despesas_v1';
  var FS = 'https://firestore.googleapis.com/v1/projects/';
  var AMBAR = 'https://agenciavirtual.ambarenergia-rr.com.br/';
  var DESDE = '2026-12';   // a partir de quando as quatro contas do padrão passam a valer (dezembro/2026)

  var PADRAO = [
    { id: 'agua', nome: 'Água e esgoto', dia: 1, valor: 0, link: '', desde: DESDE, ate: '', icone: '💧' },
    { id: 'internet', nome: 'Internet', dia: 2, valor: 0, link: '', desde: DESDE, ate: '', icone: '🌐' },
    { id: 'energia', nome: 'Energia', dia: 3, valor: 0, link: AMBAR, desde: DESDE, ate: '', icone: '⚡' },
    { id: 'aluguel', nome: 'Aluguel', dia: 5, valor: 0, link: '', desde: DESDE, ate: '', icone: '🏠' }
  ];

  // ---------------------------------------------------------------- utilidades (puras)
  function z(n) { return (n < 10 ? '0' : '') + n; }
  function chaveMes(ano, mes) { return ano + '-' + z(mes); }
  function dataIso(d) { return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); }
  function deIso(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
  function br(d) { if (typeof d === 'string') d = deIso(d); return d ? z(d.getDate()) + '/' + z(d.getMonth() + 1) + '/' + d.getFullYear() : ''; }
  function moeda(v) { return 'R$ ' + (Math.round((+v || 0) * 100) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function arred(v) { return Math.round(v * 100) / 100; }
  function dias(a, b) { return Math.round((b.getTime() - a.getTime()) / 86400000); }
  function limpa(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var CURTO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  function ehMes(s) { return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(s || '')); }
  function mesNome(k) { return ehMes(k) ? MESES[+k.slice(5, 7) - 1] + ' de ' + k.slice(0, 4) : String(k); }
  function mesCurto(k) { return ehMes(k) ? CURTO[+k.slice(5, 7) - 1] + '/' + k.slice(2, 4) : String(k); }
  function deslocar(k, n) { var t = (+k.slice(0, 4)) * 12 + (+k.slice(5, 7) - 1) + n; return chaveMes(Math.floor(t / 12), (t % 12) + 1); }
  function mesDe(d) { return chaveMes(d.getFullYear(), d.getMonth() + 1); }
  function dataVenc(k, dia) { return new Date(+k.slice(0, 4), +k.slice(5, 7) - 1, dia); }
  function textoPrazo(f) { return f === 0 ? 'vence hoje' : f > 0 ? 'em ' + f + (f === 1 ? ' dia' : ' dias') : 'atrasada há ' + (-f) + (f === -1 ? ' dia' : ' dias'); }
  function novoId() { return 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); }

  function normalizarConta(c, usados) {
    if (!c || typeof c !== 'object') return null;
    var nome = String(c.nome || '').trim().slice(0, 60); if (!nome) return null;
    var dia = Math.floor(+c.dia); if (!(dia >= 1 && dia <= 28)) dia = 1;
    var valor = +c.valor > 0 ? arred(Math.min(+c.valor, 1e7)) : 0;
    var link = String(c.link || '').trim(); if (!/^https:\/\/[^\s]+$/.test(link) || link.length > 300) link = '';
    var desde = ehMes(c.desde) ? c.desde : DESDE;
    var ate = ehMes(c.ate) && c.ate >= desde ? c.ate : '';
    var icone = String(c.icone || '').trim().slice(0, 4) || '💳';
    var id = /^[a-z0-9_-]{1,40}$/i.test(String(c.id || '')) ? String(c.id) : novoId();
    while (usados[id]) id = novoId();
    usados[id] = 1;
    return { id: id, nome: nome, dia: dia, valor: valor, link: link, desde: desde, ate: ate, icone: icone };
  }

  function normalizar(e) {
    e = e && typeof e === 'object' ? e : {};
    var usados = {}, contas = [];
    (Array.isArray(e.contas) ? e.contas : JSON.parse(JSON.stringify(PADRAO))).slice(0, 40).forEach(function (c) { var n = normalizarConta(c, usados); if (n) contas.push(n); });
    var pag = {};
    Object.keys(e.pag || {}).forEach(function (k) {
      var mes = e.pag[k]; if (!ehMes(k) || !mes || typeof mes !== 'object') return;
      Object.keys(mes).forEach(function (id) {
        var p = mes[id]; if (!/^[a-z0-9_-]{1,40}$/i.test(id) || !p || typeof p !== 'object') return;
        (pag[k] = pag[k] || {})[id] = { d: deIso(p.d) ? p.d : '', v: +p.v > 0 ? arred(+p.v) : 0, o: String(p.o || '').slice(0, 300) };
      });
    });
    return { contas: contas, pag: pag, atualizado: +e.atualizado || 0 };
  }

  // As despesas de um mês, em ordem de dia, com a situação em relação a "hoje".
  function itensDoMes(estado, chave, hoje) {
    var e = normalizar(estado), h = limpa(hoje), out = [];
    e.contas.forEach(function (c) {
      if (chave < c.desde || (c.ate && chave > c.ate)) return;
      var venc = dataVenc(chave, c.dia), p = (e.pag[chave] || {})[c.id], f = dias(h, venc);
      out.push({
        conta: c, id: c.id, chave: chave, venc: venc, vencIso: dataIso(venc), previsto: c.valor, pago: p ? (p.v > 0 ? p.v : c.valor) : 0,
        dataPago: p ? p.d : '', obs: p ? p.o : '', status: p ? 'paga' : (f < 0 ? 'atrasada' : (f === 0 ? 'hoje' : 'pendente')), falta: f
      });
    });
    out.sort(function (a, b) { return (a.conta.dia - b.conta.dia) || (a.conta.nome < b.conta.nome ? -1 : a.conta.nome > b.conta.nome ? 1 : 0); });
    return out;
  }

  function resumoMes(itens) {
    var abertas = itens.filter(function (x) { return x.status !== 'paga'; }), pagas = itens.filter(function (x) { return x.status === 'paga'; });
    var atrasadas = itens.filter(function (x) { return x.status === 'atrasada'; });
    var soma = function (l, f) { return arred(l.reduce(function (s, x) { return s + f(x); }, 0)); };
    return {
      n: itens.length, pagas: pagas.length, abertas: abertas.length, atrasadas: atrasadas.length,
      pago: soma(pagas, function (x) { return x.pago; }), aPagar: soma(abertas, function (x) { return x.previsto; }),
      semValor: abertas.filter(function (x) { return !(x.previsto > 0); }).length,
      proxima: abertas.length ? abertas[0] : null, pct: itens.length ? Math.round(pagas.length / itens.length * 100) : 0
    };
  }

  // Tudo o que venceu e não foi marcado como pago, de todos os meses (do mais antigo ao mais novo).
  function atrasadasGeral(estado, hoje) {
    var e = normalizar(estado), lista = [], fim = mesDe(hoje), k, i = 0;
    if (!e.contas.length) return lista;
    k = e.contas.map(function (c) { return c.desde; }).sort()[0];
    while (k <= fim && i < 240) { itensDoMes(e, k, hoje).forEach(function (x) { if (x.status === 'atrasada') lista.push(x); }); k = deslocar(k, 1); i++; }
    return lista;
  }

  // Últimos n meses (terminando no mês de "hoje"): quanto foi pago e quanto ainda se espera pagar.
  function historico(estado, hoje, n) {
    var e = normalizar(estado), fim = mesDe(hoje), out = [], i;
    for (i = n - 1; i >= 0; i--) {
      var k = deslocar(fim, -i), itens = itensDoMes(e, k, hoje), r = resumoMes(itens), por = {};
      itens.forEach(function (x) { if (x.status === 'paga') por[x.id] = x.pago; });
      out.push({ chave: k, itens: itens, n: r.n, pagas: r.pagas, pago: r.pago, aPagar: r.aPagar, porConta: por });
    }
    return out;
  }

  // ---------------------------------------------------------------- estado + armazenamento
  var estado = normalizar(null), aberto = false, painel = null, aba = 'mes', mes = mesDe(new Date()), editando = null, contaEd = null, confirmaExcluir = null, erroForm = '', U = {};
  var sync = { ligado: false, texto: 'Só neste aparelho', sujo: false, temporizador: null, carregando: false };

  function lerLocal() { try { var s = localStorage.getItem(CHAVE); return s ? normalizar(JSON.parse(s)) : null; } catch (e) { return null; } }
  function gravarLocal() { try { localStorage.setItem(CHAVE, JSON.stringify(estado)); } catch (e) { /* sem armazenamento: continua na memória */ } }

  function jwt(token) { try { var p = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'); return JSON.parse(decodeURIComponent(escape(atob(p + '==='.slice((p.length + 3) % 4))))); } catch (e) { return null; } }
  function sessao() {
    var S = window.PaulusSessao;
    if (!S || !S.firebase || typeof S.token !== 'function') return Promise.reject(new Error('sem-login'));
    return Promise.resolve(S.token()).then(function (t) {
      var c = t && jwt(t);
      if (!c || !c.aud || !(c.user_id || c.sub)) throw new Error('sem-login');
      return { t: t, url: FS + encodeURIComponent(c.aud) + '/databases/(default)/documents/paulus_despesas/' + encodeURIComponent(c.user_id || c.sub) + '/dados/contas' };
    });
  }
  function chamar(metodo, corpo) {
    return sessao().then(function (s) {
      return fetch(s.url, { method: metodo, headers: { Authorization: 'Bearer ' + s.t, 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined }).then(function (r) {
        if (r.status === 404 && metodo === 'GET') return null;
        if (r.status === 403) throw new Error('regra');
        if (!r.ok) throw new Error('http-' + r.status);
        return r.json();
      });
    });
  }
  function dizer(texto, tipo) { sync.texto = texto; if (U.sync) { U.sync.textContent = texto; U.sync.className = 'dp-sync' + (tipo ? ' ' + tipo : ''); } }
  function erroSync(e) {
    var m = e && e.message;
    if (m === 'sem-login') dizer('Só neste aparelho (entre com o login do Firebase para sincronizar)', 'aviso');
    else if (m === 'regra') dizer('O Firebase recusou: falta publicar a regra (docs/DESPESAS.md). Salvo só neste aparelho.', 'erro');
    else dizer('Sem conexão com o Firebase. Salvo neste aparelho; tento de novo ao próximo ajuste.', 'aviso');
  }
  function enviar() {
    sync.temporizador = null; var copia = JSON.stringify(estado), marca = estado.atualizado;
    dizer('Sincronizando…');
    chamar('PATCH', { fields: { json: { stringValue: copia }, atualizado: { integerValue: String(marca) } } }).then(function () { sync.ligado = true; sync.sujo = false; dizer('Sincronizado ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), 'ok'); }, erroSync);
  }
  function salvar() {
    estado.atualizado = Date.now(); gravarLocal(); sync.sujo = true;
    if (sync.temporizador) clearTimeout(sync.temporizador);
    sync.temporizador = setTimeout(enviar, 700);
    marcarBotao();
  }
  function carregarNuvem(silencioso) {
    if (sync.carregando || sync.temporizador) return; sync.carregando = true;
    chamar('GET').then(function (d) {
      sync.carregando = false; sync.ligado = true;
      var f = d && d.fields, remoto = null;
      try { remoto = f && f.json ? normalizar(JSON.parse(f.json.stringValue)) : null; } catch (e) { remoto = null; }
      if (remoto && remoto.atualizado > estado.atualizado) {
        if (silencioso === true && (editando || contaEd)) return;   // em segundo plano, não apaga o que está sendo digitado
        estado = remoto; gravarLocal(); desenhar(); marcarBotao(); dizer('Sincronizado (dados mais novos de outro aparelho)', 'ok'); }
      else if (!remoto || remoto.atualizado < estado.atualizado) { estado.atualizado = estado.atualizado || Date.now(); enviar(); }
      else dizer('Sincronizado', 'ok');
    }, function (e) { sync.carregando = false; if (silencioso !== true) erroSync(e); });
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
  function hojeData() { return new Date(); }
  function fmtNum(v) { return v > 0 ? String(v.toFixed(2)).replace('.', ',') : ''; }
  function lerNum(t) {
    t = String(t || '').trim().replace(/[^\d.,-]/g, ''); if (!t) return 0;
    if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.');
    else if (!/^\d+\.\d{1,2}$/.test(t)) t = t.replace(/\./g, '');
    var v = parseFloat(t); return v > 0 ? v : 0;
  }
  function rotuloLink(c) { return c.link === AMBAR ? '⚡ Abrir a Âmbar' : '🔗 Abrir o site'; }
  function contaPorId(id) { var r = null; estado.contas.forEach(function (c) { if (c.id === id) r = c; }); return r; }
  function marcarBotao() {
    var b = document.getElementById('dp'); if (!b) return;
    try { b.classList.toggle('has-alert', atrasadasGeral(estado, hojeData()).length > 0); } catch (e) { /* ok */ }
  }
  function baixarArquivo(nome, tipo, texto) {
    try {
      var b = new Blob([texto], { type: tipo }), a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = nome; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    } catch (e) { dizer('Este navegador não deixou baixar o arquivo.', 'aviso'); }
  }

  var ROTULO = { paga: 'Paga', atrasada: 'Em atraso', hoje: 'Vence hoje', pendente: 'A vencer' };
  function ico(c, grande) { return h('span', { class: 'dp-ico' + (grande ? ' g' : ''), 'aria-hidden': 'true', text: c.icone }); }
  function anel(pct, centro, sub) {
    var NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), a = document.createElementNS(NS, 'circle'), b = document.createElementNS(NS, 'circle');
    svg.setAttribute('viewBox', '0 0 42 42'); svg.setAttribute('aria-hidden', 'true');
    [a, b].forEach(function (c) { c.setAttribute('cx', 21); c.setAttribute('cy', 21); c.setAttribute('r', 15.9155); c.setAttribute('fill', 'none'); c.setAttribute('stroke-width', 4.6); svg.appendChild(c); });
    a.setAttribute('stroke', 'rgba(127,183,196,.22)'); b.setAttribute('stroke', 'currentColor'); b.setAttribute('stroke-linecap', 'round'); b.setAttribute('stroke-dasharray', pct + ' ' + (100 - pct)); b.setAttribute('stroke-dashoffset', 25);
    return h('div', { class: 'dp-anel', role: 'img', 'aria-label': sub + ': ' + centro }, [svg, h('div', { class: 'ctr' }, [h('b', { text: centro })])]);
  }
  function mini(rotulo, valor, nota, cls) { return h('div', { class: 'dp-mini' + (cls ? ' ' + cls : '') }, [h('small', { text: rotulo }), h('b', { text: valor }), nota ? h('span', { text: nota }) : null]); }

  // ---- aba Mês
  function navMes() {
    var atual = mesDe(hojeData());
    function ir(k) { mes = k; editando = null; desenhar(); }
    return h('div', { class: 'dp-nav' }, [
      h('button', { type: 'button', class: 'dp-btn', 'aria-label': 'Mês anterior', text: '‹', on: { click: function () { ir(deslocar(mes, -1)); } } }),
      h('div', { class: 'dp-nav-t' }, [h('b', { text: mesNome(mes).charAt(0).toUpperCase() + mesNome(mes).slice(1) }), mes === atual ? h('small', { text: 'mês atual' }) : null]),
      h('button', { type: 'button', class: 'dp-btn', 'aria-label': 'Próximo mês', text: '›', on: { click: function () { ir(deslocar(mes, 1)); } } }),
      mes !== atual ? h('button', { type: 'button', class: 'dp-btn pri dp-hoje', text: 'Hoje', on: { click: function () { ir(atual); } } }) : null
    ]);
  }
  function hero(itens, r) {
    var p = r.proxima;
    if (!itens.length) return h('div', { class: 'dp-hero' }, [h('small', { text: mesNome(mes) }), h('b', { text: 'Sem despesas' }), h('span', { class: 'dp-hero-s', text: 'Nenhuma despesa vale para este mês. Veja a aba Contas.' })]);
    if (!p) return h('div', { class: 'dp-hero ok' }, [h('div', { class: 'dp-hero-top' }, [h('span', { class: 'dp-ico g', 'aria-hidden': 'true', text: '✅' }), h('div', { class: 'dp-hero-t' }, [h('small', { text: mesNome(mes) }), h('b', { text: 'Tudo pago' }), h('span', { class: 'dp-hero-s', text: r.n + (r.n === 1 ? ' despesa paga' : ' despesas pagas') + (r.pago > 0 ? ' · ' + moeda(r.pago) : '') })])])]);
    var cls = p.status === 'atrasada' ? 'erro' : (p.falta <= 2 ? 'aviso' : 'ok');
    var extra = r.atrasadas > 1 ? ' · mais ' + (r.atrasadas - 1) + ' em atraso' : '';
    var botoes = [];
    if (p.conta.link) botoes.push(h('a', { class: 'dp-btn pri', href: p.conta.link, target: '_blank', rel: 'noopener noreferrer', text: rotuloLink(p.conta) }));
    botoes.push(h('button', { type: 'button', class: 'dp-btn', text: '✓ Registrar pagamento', on: { click: function () {
      editando = p.id; desenhar();
      try { var e = U.corpo.querySelector('.dp-edit'); if (e && e.scrollIntoView) e.scrollIntoView({ block: 'center' }); } catch (x) { /* ok */ }
    } } }));
    return h('div', { class: 'dp-hero ' + cls }, [
      h('div', { class: 'dp-hero-top' }, [ico(p.conta, true), h('div', { class: 'dp-hero-t' }, [
        h('small', { text: (p.status === 'atrasada' ? 'Em atraso' : 'Próxima despesa') }),
        h('b', { text: p.conta.nome }),
        h('span', { class: 'dp-pill ' + cls, text: textoPrazo(p.falta) + extra })
      ])]),
      h('div', { class: 'dp-hero-v' }, [h('span', { text: 'dia ' + br(p.venc) }), h('b', { text: p.previsto > 0 ? moeda(p.previsto) : 'valor a informar' })]),
      h('div', { class: 'dp-hero-a' }, botoes)
    ]);
  }
  function editor(x) {
    var p = (estado.pag[x.chave] || {})[x.id] || {};
    var data = h('input', { type: 'date', value: p.d || dataIso(hojeData()), 'aria-label': 'Data do pagamento' });
    var valor = h('input', { type: 'text', inputmode: 'decimal', value: fmtNum(p.v || x.previsto), placeholder: 'ex.: 189,90', 'aria-label': 'Valor pago em reais' });
    var obs = h('input', { type: 'text', maxlength: '300', value: p.o || '', placeholder: 'Observação (ex.: pago no PIX, 2ª via)', 'aria-label': 'Observação' });
    function ler() { var v = lerNum(valor.value); return { d: data.value, v: v > 0 ? arred(v) : x.previsto, o: obs.value.trim() }; }
    function gravar(v) { (estado.pag[x.chave] = estado.pag[x.chave] || {})[x.id] = v; }
    return h('div', { class: 'dp-edit' }, [
      h('label', {}, [h('span', { text: 'Pago em' }), data]), h('label', {}, [h('span', { text: 'Valor pago (R$)' }), valor]), h('label', { class: 'larga' }, [h('span', { text: 'Observação' }), obs]),
      h('div', { class: 'dp-edit-b' }, [
        h('button', { type: 'button', class: 'pri', text: x.status === 'paga' ? 'Salvar' : 'Marcar como paga', on: { click: function () { gravar(ler()); editando = null; salvar(); desenhar(); } } }),
        x.conta.link ? h('a', { class: 'dp-edit-link', href: x.conta.link, target: '_blank', rel: 'noopener noreferrer', text: rotuloLink(x.conta) }) : null,
        x.status === 'paga' ? h('button', { type: 'button', text: 'Desmarcar pagamento', on: { click: function () { if (estado.pag[x.chave]) { delete estado.pag[x.chave][x.id]; if (!Object.keys(estado.pag[x.chave]).length) delete estado.pag[x.chave]; } editando = null; salvar(); desenhar(); } } }) : null,
        h('button', { type: 'button', text: 'Cancelar', on: { click: function () { editando = null; desenhar(); } } })
      ])
    ]);
  }
  function listaMes(itens) {
    var corpo = h('div', { class: 'dp-lista', role: 'list' });
    if (!itens.length) corpo.appendChild(h('p', { class: 'dp-nota', text: 'Nenhuma despesa cadastrada para este mês.' }));
    itens.forEach(function (x) {
      var marcado = x.status === 'paga';
      var cx = h('input', { type: 'checkbox', class: 'dp-ck', checked: marcado, 'aria-label': x.conta.nome + ' (' + br(x.venc) + ') paga', on: { change: function () {
        if (cx.checked) { (estado.pag[x.chave] = estado.pag[x.chave] || {})[x.id] = { d: dataIso(hojeData()), v: x.previsto, o: '' }; editando = x.previsto > 0 ? null : x.id; }
        else if (estado.pag[x.chave]) { delete estado.pag[x.chave][x.id]; if (!Object.keys(estado.pag[x.chave]).length) delete estado.pag[x.chave]; }
        salvar(); desenhar();
      } } });
      if (marcado) cx.setAttribute('checked', '');
      var info = h('div', { class: 'dp-l-info' }, [
        h('b', { text: x.conta.nome }),
        h('small', { text: 'dia ' + z(x.conta.dia) + '/' + x.chave.slice(5, 7) + (marcado ? ' · paga em ' + (x.dataPago ? br(x.dataPago) : '—') : ' · ' + textoPrazo(x.falta)) + (x.obs ? ' · ' + x.obs : '') })
      ]);
      var valorTxt = h('div', { class: 'dp-l-val' }, [h('b', { text: marcado ? (x.pago > 0 ? moeda(x.pago) : '—') : (x.previsto > 0 ? moeda(x.previsto) : 'a informar') })]);
      var acoes = h('div', { class: 'dp-l-a' }, [
        x.conta.link ? h('a', { class: 'dp-det', href: x.conta.link, target: '_blank', rel: 'noopener noreferrer', title: rotuloLink(x.conta), 'aria-label': rotuloLink(x.conta) + ' (' + x.conta.nome + ')', text: '↗' }) : null,
        h('button', { type: 'button', class: 'dp-det', 'aria-expanded': String(editando === x.id), 'aria-label': 'Detalhes de ' + x.conta.nome, text: '✎', on: { click: function () { editando = editando === x.id ? null : x.id; desenhar(); } } })
      ]);
      corpo.appendChild(h('div', { class: 'dp-l ' + x.status + (x.status === 'pendente' && x.falta <= 2 ? ' perto' : ''), role: 'listitem' }, [cx, h('div', { class: 'dp-l-main' }, [ico(x.conta), info]), h('span', { class: 'dp-tag', text: ROTULO[x.status] }), valorTxt, acoes]));
      if (editando === x.id) corpo.appendChild(editor(x));
    });
    return corpo;
  }
  function abaMes() {
    var hoje = hojeData(), itens = itensDoMes(estado, mes, hoje), r = resumoMes(itens), geral = atrasadasGeral(estado, hoje), fora = geral.filter(function (x) { return x.chave !== mes; });
    var minis = [mini('Pago', r.pago > 0 ? moeda(r.pago) : '—', r.pagas + (r.pagas === 1 ? ' despesa' : ' despesas')), mini('A pagar', r.aPagar > 0 ? moeda(r.aPagar) : (r.abertas ? 'a informar' : '—'), r.abertas + (r.abertas === 1 ? ' despesa' : ' despesas') + (r.aPagar > 0 && r.semValor ? ' (+ valor a informar)' : ''))];
    if (r.atrasadas) minis.push(mini('Em atraso', String(r.atrasadas), r.atrasadas === 1 ? 'despesa' : 'despesas', 'erro'));
    var prog = h('div', { class: 'dp-prog' }, [anel(r.pct, r.pct + '%', 'Despesas pagas no mês'), h('div', {}, [h('b', { text: r.pagas + ' de ' + r.n + ' pagas' }), h('small', { text: mesNome(mes) })])]);
    var cal = h('button', { type: 'button', class: 'dp-chip', title: 'Baixar um arquivo .ics com o lembrete de cada despesa, repetindo todo mês (1 dia antes e no dia). Abre no Google Agenda e no calendário do celular.', text: '📅 Calendário', on: { click: baixarIcs } });
    var aviso = fora.length ? h('div', { class: 'dp-aviso', role: 'status' }, [
      h('span', { text: fora.length + (fora.length === 1 ? ' despesa em atraso' : ' despesas em atraso') + ' em outros meses (a mais antiga: ' + mesNome(fora[0].chave) + ').' }),
      h('button', { type: 'button', class: 'dp-btn', text: 'Ver', on: { click: function () { mes = fora[0].chave; editando = null; desenhar(); } } })
    ]) : null;
    return h('div', { class: 'dp-2col' }, [
      h('div', { class: 'dp-col-e' }, [navMes(), hero(itens, r), prog, h('div', { class: 'dp-minis' }, minis), cal]),
      h('div', { class: 'dp-col-d' }, [aviso, listaMes(itens)])
    ]);
  }

  // ---- calendário (.ics): um evento por despesa, repetindo todo mês, com alarme 1 dia antes e no dia
  function icsTexto(t) { return String(t).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n'); }
  function icsDobrar(l) { var o = []; while (l.length > 73) { o.push(l.slice(0, 73)); l = ' ' + l.slice(73); } o.push(l); return o.join('\r\n'); }
  function montarIcs(e, agora) {
    var carimbo = agora.getUTCFullYear() + z(agora.getUTCMonth() + 1) + z(agora.getUTCDate()) + 'T' + z(agora.getUTCHours()) + z(agora.getUTCMinutes()) + z(agora.getUTCSeconds()) + 'Z';
    var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Paulus//Despesas//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Despesas mensais'];
    e.contas.forEach(function (c) {
      var d0 = dataVenc(c.desde, c.dia), fim = new Date(d0.getTime()); fim.setDate(fim.getDate() + 1);
      var rr = 'RRULE:FREQ=MONTHLY;BYMONTHDAY=' + c.dia + (c.ate ? ';UNTIL=' + dataIso(dataVenc(c.ate, c.dia)).replace(/-/g, '') : '');
      L.push('BEGIN:VEVENT', 'UID:despesa-' + c.id + '@paulus', 'DTSTAMP:' + carimbo, 'DTSTART;VALUE=DATE:' + dataIso(d0).replace(/-/g, ''), 'DTEND;VALUE=DATE:' + dataIso(fim).replace(/-/g, ''), rr,
        'SUMMARY:' + icsTexto(c.nome + ' vence hoje' + (c.valor > 0 ? ' · ' + moeda(c.valor) : '')),
        'DESCRIPTION:' + icsTexto('Despesa mensal: ' + c.nome + ', todo dia ' + c.dia + '.' + (c.link ? ' Pagar em: ' + c.link : '')), 'TRANSP:TRANSPARENT',
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsTexto(c.nome + ' vence amanha'), 'TRIGGER:-PT15H', 'END:VALARM',
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsTexto(c.nome + ' vence hoje'), 'TRIGGER:PT8H', 'END:VALARM', 'END:VEVENT');
    });
    L.push('END:VCALENDAR');
    return L.map(icsDobrar).join('\r\n') + '\r\n';
  }
  function baixarIcs() {
    if (!estado.contas.length) { dizer('Não há despesas cadastradas para pôr no calendário.', 'aviso'); return; }
    baixarArquivo('despesas-mensais.ics', 'text/calendar;charset=utf-8', montarIcs(estado, new Date()));
    dizer('Calendário baixado (' + estado.contas.length + (estado.contas.length === 1 ? ' despesa' : ' despesas') + ', repetindo todo mês). Abra o arquivo para importar na sua agenda.', 'ok');
  }

  // ---- planilha (.csv) de todos os meses cadastrados, com vírgula decimal e ; como separador (abre direto no Excel em português)
  function montarCsv(e, hoje) {
    var fim = mesDe(hoje), k = e.contas.length ? e.contas.map(function (c) { return c.desde; }).sort()[0] : fim, i = 0;
    var L = [['Mês', 'Despesa', 'Vencimento', 'Situação', 'Valor previsto', 'Valor pago', 'Pago em', 'Observação'].join(';')];
    function cel(t) { t = String(t); return /[;"\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; }
    function n2(v) { return v > 0 ? v.toFixed(2).replace('.', ',') : ''; }
    while (k <= fim && i < 240) {
      itensDoMes(e, k, hoje).forEach(function (x) { L.push([mesNome(k), x.conta.nome, br(x.venc), ROTULO[x.status], n2(x.previsto), x.status === 'paga' ? n2(x.pago) : '', x.dataPago ? br(x.dataPago) : '', x.obs].map(cel).join(';')); });
      k = deslocar(k, 1); i++;
    }
    return L.join('\r\n') + '\r\n';
  }

  // ---- aba Contas (cadastro)
  function formConta(c, nova) {
    var nome = h('input', { type: 'text', maxlength: '60', value: c.nome, placeholder: 'ex.: Condomínio', 'aria-label': 'Nome da despesa' });
    var icone = h('input', { type: 'text', maxlength: '4', value: c.icone, 'aria-label': 'Ícone (emoji)' });
    var dia = h('input', { type: 'number', min: '1', max: '28', inputmode: 'numeric', value: String(c.dia), 'aria-label': 'Dia do vencimento' });
    var valor = h('input', { type: 'text', inputmode: 'decimal', value: fmtNum(c.valor), placeholder: 'opcional', 'aria-label': 'Valor padrão em reais' });
    var link = h('input', { type: 'url', maxlength: '300', value: c.link, placeholder: 'https://… (site onde se paga)', 'aria-label': 'Site para pagar' });
    var desde = h('input', { type: 'month', value: c.desde, 'aria-label': 'Vale desde o mês' });
    var ate = h('input', { type: 'month', value: c.ate, 'aria-label': 'Vale até o mês (opcional)' });
    var msg = h('p', { class: 'dp-erro', role: 'alert', text: erroForm });
    function ler() {
      var l = link.value.trim(); if (l && !/^https?:\/\//i.test(l)) l = 'https://' + l; l = l.replace(/^http:\/\//i, 'https://');
      return { id: c.id, nome: nome.value.trim(), dia: Math.floor(+dia.value), valor: lerNum(valor.value), link: l, desde: desde.value || c.desde, ate: ate.value || '', icone: icone.value.trim() };
    }
    return h('div', { class: 'dp-form' }, [
      h('label', { class: 'larga' }, [h('span', { text: 'Nome' }), nome]),
      h('label', {}, [h('span', { text: 'Dia (1 a 28)' }), dia]), h('label', {}, [h('span', { text: 'Valor padrão (R$)' }), valor]),
      h('label', { class: 'larga' }, [h('span', { text: 'Site para pagar (opcional)' }), link]),
      h('label', {}, [h('span', { text: 'Vale desde' }), desde]), h('label', {}, [h('span', { text: 'Vale até (opcional)' }), ate]),
      h('label', {}, [h('span', { text: 'Ícone' }), icone]),
      msg,
      h('div', { class: 'dp-edit-b' }, [
        h('button', { type: 'button', class: 'pri', text: nova ? 'Adicionar' : 'Salvar', on: { click: function () {
          var d = ler();
          if (!d.nome) { erroForm = 'Escreva o nome da despesa.'; msg.textContent = erroForm; nome.focus(); return; }
          if (!(d.dia >= 1 && d.dia <= 28)) { erroForm = 'O dia do vencimento vai de 1 a 28.'; msg.textContent = erroForm; dia.focus(); return; }
          if (d.ate && d.ate < d.desde) { erroForm = '“Vale até” não pode ser antes de “Vale desde”.'; msg.textContent = erroForm; ate.focus(); return; }
          var usados = {}; estado.contas.forEach(function (x) { if (x.id !== c.id) usados[x.id] = 1; });
          var n = normalizarConta(d, usados);
          if (!n) { erroForm = 'Não consegui salvar essa despesa.'; msg.textContent = erroForm; return; }
          if (nova) estado.contas.push(n); else estado.contas = estado.contas.map(function (x) { return x.id === c.id ? n : x; });
          contaEd = null; erroForm = ''; salvar(); desenhar();
        } } }),
        h('button', { type: 'button', text: 'Cancelar', on: { click: function () { contaEd = null; erroForm = ''; confirmaExcluir = null; desenhar(); } } }),
        nova ? null : h('button', { type: 'button', class: 'perigo', text: confirmaExcluir === c.id ? 'Confirmar: excluir e apagar os pagamentos' : 'Excluir', on: { click: function () {
          if (confirmaExcluir !== c.id) { confirmaExcluir = c.id; desenhar(); return; }
          estado.contas = estado.contas.filter(function (x) { return x.id !== c.id; });
          Object.keys(estado.pag).forEach(function (k) { delete estado.pag[k][c.id]; if (!Object.keys(estado.pag[k]).length) delete estado.pag[k]; });
          contaEd = null; confirmaExcluir = null; salvar(); desenhar();
        } } })
      ])
    ]);
  }
  function abaContas() {
    var f = h('div', { class: 'dp-sec' }), ordem = estado.contas.slice().sort(function (a, b) { return (a.dia - b.dia) || (a.nome < b.nome ? -1 : 1); });
    var bloco = h('section', { class: 'dp-bloco' }, [h('h3', { text: 'Despesas que se repetem todo mês' })]);
    if (!ordem.length) bloco.appendChild(h('p', { class: 'dp-nota', text: 'Nenhuma despesa cadastrada. Use o botão abaixo.' }));
    ordem.forEach(function (c) {
      bloco.appendChild(h('div', { class: 'dp-conta' }, [
        ico(c), h('div', { class: 'dp-conta-i' }, [h('b', { text: c.nome }), h('small', { text: 'dia ' + c.dia + ' · ' + (c.valor > 0 ? moeda(c.valor) : 'valor varia') + ' · desde ' + mesCurto(c.desde) + (c.ate ? ' até ' + mesCurto(c.ate) : '') })]),
        c.link ? h('a', { class: 'dp-det', href: c.link, target: '_blank', rel: 'noopener noreferrer', title: rotuloLink(c), 'aria-label': rotuloLink(c) + ' (' + c.nome + ')', text: '↗' }) : null,
        h('button', { type: 'button', class: 'dp-det', 'aria-expanded': String(contaEd === c.id), 'aria-label': 'Editar ' + c.nome, text: '✎', on: { click: function () { contaEd = contaEd === c.id ? null : c.id; erroForm = ''; confirmaExcluir = null; desenhar(); } } })
      ]));
      if (contaEd === c.id) bloco.appendChild(formConta(c, false));
    });
    if (contaEd === '__nova') bloco.appendChild(formConta({ id: novoId(), nome: '', dia: 10, valor: 0, link: '', desde: mesDe(hojeData()), ate: '', icone: '💳' }, true));
    else bloco.appendChild(h('button', { type: 'button', class: 'dp-btn pri dp-add', text: '＋ Nova despesa', on: { click: function () { contaEd = '__nova'; erroForm = ''; desenhar(); } } }));
    f.appendChild(bloco);
    f.appendChild(h('p', { class: 'dp-nota', text: 'Cada despesa vale de “desde” até “até” (em branco = sem fim) e aparece em todos os meses desse intervalo. Se o valor muda a cada mês (água, energia), deixe o valor padrão em branco e informe o valor ao marcar como paga.' }));
    return f;
  }

  // ---- aba Resumo
  function abaResumo() {
    var hoje = hojeData(), hist = historico(estado, hoje, 12), f = h('div', { class: 'dp-sec' });
    var max = hist.reduce(function (m, x) { return Math.max(m, x.pago + x.aPagar); }, 0) || 1;
    var totalPago = arred(hist.reduce(function (s, x) { return s + x.pago; }, 0)), comDado = hist.filter(function (x) { return x.pago > 0; }).length;
    var cols = h('div', { class: 'dp-cols', role: 'img', 'aria-label': 'Gasto pago por mês nos últimos 12 meses' }), eixo = h('div', { class: 'dp-eixo' });
    hist.forEach(function (x) {
      var hp = Math.round(x.pago / max * 100), hf = Math.round(x.aPagar / max * 100);
      cols.appendChild(h('div', { class: 'dp-col' + (x.chave === mesDe(hoje) ? ' atual' : ''), title: mesNome(x.chave) + ': pago ' + moeda(x.pago) + (x.aPagar > 0 ? ' · a pagar ≈ ' + moeda(x.aPagar) : '') }, [h('i', { class: 'f', style: 'height:' + hf + '%' }), h('i', { class: 'p', style: 'height:' + hp + '%' })]));
      eixo.appendChild(h('span', { text: CURTO[+x.chave.slice(5, 7) - 1] }));
    });
    f.appendChild(h('section', { class: 'dp-bloco' }, [
      h('h3', { text: 'Últimos 12 meses' }),
      h('div', { class: 'dp-minis' }, [mini('Total pago', moeda(totalPago), 'em 12 meses'), mini('Média por mês', comDado ? moeda(totalPago / comDado) : '—', comDado ? 'meses com pagamento: ' + comDado : 'sem valores informados')]),
      (totalPago > 0 || hist.some(function (x) { return x.aPagar > 0; })) ? cols : h('div', { class: 'dp-vazio' }, [h('i', { 'aria-hidden': 'true', text: '📊' }), h('p', { text: 'O gráfico aparece quando houver valores. Informe o valor ao marcar uma despesa como paga (ou defina um valor padrão em Contas).' })]),
      (totalPago > 0 || hist.some(function (x) { return x.aPagar > 0; })) ? eixo : null,
      h('p', { class: 'dp-nota', text: 'Parte cheia: já pago. Parte tracejada: ainda a pagar (pelo valor padrão). Só conta o que tem valor informado.' })
    ]));
    var tab = h('table', { class: 'dp-tab' }), cab = h('tr', {}, [h('th', { text: 'Despesa' }), h('th', { text: '12 meses' }), h('th', { text: 'Média/mês' })]);
    tab.appendChild(h('thead', {}, [cab]));
    var tb = h('tbody');
    estado.contas.slice().sort(function (a, b) { return (a.dia - b.dia) || (a.nome < b.nome ? -1 : 1); }).forEach(function (c) {
      var soma = 0, n = 0; hist.forEach(function (x) { if (x.porConta[c.id] > 0) { soma += x.porConta[c.id]; n++; } });
      tb.appendChild(h('tr', {}, [h('td', {}, [ico(c), ' ' + c.nome]), h('td', { text: soma > 0 ? moeda(soma) : '—' }), h('td', { text: n ? moeda(soma / n) : '—' })]));
    });
    tab.appendChild(tb);
    f.appendChild(h('section', { class: 'dp-bloco' }, [h('h3', { text: 'Por despesa' }), h('div', { class: 'dp-rolar' }, [tab])]));
    f.appendChild(h('section', { class: 'dp-bloco' }, [h('h3', { text: 'Levar com você' }), h('div', { class: 'dp-links' }, [
      h('button', { type: 'button', class: 'dp-btn', text: '📊 Planilha (.csv)', on: { click: function () { baixarArquivo('despesas-mensais.csv', 'text/csv;charset=utf-8', '\ufeff' + montarCsv(estado, hojeData())); } } }),
      h('button', { type: 'button', class: 'dp-btn', text: '💾 Cópia (.json)', on: { click: function () { baixarArquivo('despesas-mensais.json', 'application/json', JSON.stringify(estado, null, 2)); } } }),
      h('button', { type: 'button', class: 'dp-btn', text: '📅 Calendário (.ics)', on: { click: baixarIcs } })
    ])]));
    return f;
  }

  function desenhar() {
    if (!painel) return;
    U.corpo.textContent = '';
    U.abas.forEach(function (b) { var on = b.getAttribute('data-aba') === aba; b.setAttribute('aria-selected', String(on)); b.setAttribute('tabindex', on ? '0' : '-1'); b.classList.toggle('on', on); });
    U.corpo.classList.toggle('larga', aba === 'mes'); U.corpo.setAttribute('aria-labelledby', 'dp-tab-' + aba);
    if (aba === 'mes') U.corpo.appendChild(abaMes());
    else if (aba === 'contas') U.corpo.appendChild(abaContas());
    else U.corpo.appendChild(abaResumo());
    U.sub.textContent = estado.contas.length + (estado.contas.length === 1 ? ' despesa fixa por mês' : ' despesas fixas por mês');
  }

  var CSS = '' +
    '.dp-pn{position:fixed;inset:0;z-index:9300;display:flex;flex-direction:column;background:var(--bg,#02070c);color:var(--t,#d6f7ff);font-family:var(--hud,system-ui,sans-serif);padding-top:env(safe-area-inset-top,0px)}' +
    '.dp-pn[hidden]{display:none}' +
    '.dp-top{display:flex;align-items:center;gap:12px;padding:12px 16px;border-bottom:1px solid var(--bd2,#37e6ff55);background:var(--panel,#081c26)}' +
    '.dp-top h2{margin:0;font-size:17px;letter-spacing:.06em;text-transform:uppercase}.dp-top small{display:block;color:var(--mut,#7fb7c4);font-size:12px;margin-top:2px}' +
    '.dp-top .dp-x{min-width:44px;min-height:44px;border:1px solid var(--bd2,#37e6ff55);background:transparent;color:inherit;border-radius:10px;font-size:20px;cursor:pointer}' +
    '.dp-top .dp-ico{flex:none}' +
    '.dp-amb{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;margin-left:auto;border:1px solid var(--c,#37e6ff);border-radius:10px;background:var(--panel2,#0e2938);color:var(--t,#d6f7ff);font-size:14px;font-weight:600;text-decoration:none;white-space:nowrap}.dp-amb:hover,.dp-amb:focus-visible{background:var(--c,#37e6ff);color:var(--bg,#02070c)}' +
    '.dp-abas{display:flex;gap:6px;padding:8px 16px;border-bottom:1px solid var(--bd,#37e6ff33);overflow-x:auto;scrollbar-width:none}.dp-abas::-webkit-scrollbar{display:none}' +
    '.dp-abas button{flex:1 1 auto;min-height:44px;padding:0 16px;border-radius:10px;border:1px solid var(--bd,#37e6ff33);background:transparent;color:var(--mut,#7fb7c4);font:inherit;font-size:15px;cursor:pointer;white-space:nowrap}' +
    '.dp-abas button.on{color:var(--t,#d6f7ff);border-color:var(--c,#37e6ff);background:var(--panel2,#0e2938);font-weight:700}' +
    '.dp-corpo{flex:1;overflow:auto;padding:14px 16px calc(24px + env(safe-area-inset-bottom,0px));max-width:980px;width:100%;margin:0 auto;box-sizing:border-box}.dp-corpo.larga{max-width:1240px}' +
    '.dp-sync{font-size:12px;color:var(--mut,#7fb7c4);padding:6px 16px;border-top:1px solid var(--bd,#37e6ff33)}.dp-sync.ok{color:var(--ok,#6ee7a8)}.dp-sync.aviso{color:var(--a,#ffb347)}.dp-sync.erro{color:var(--red,#ff6b5e)}' +
    '.dp-2col{display:block}.dp-col-e>*+*{margin-top:12px}.dp-col-d{margin-top:12px}' +
    '@media (min-width:1000px){.dp-2col{display:grid;grid-template-columns:minmax(320px,380px) 1fr;gap:24px;align-items:start}.dp-col-e{position:sticky;top:0}.dp-col-d{margin-top:0}}' +
    '.dp-btn{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;min-height:46px;min-width:46px;padding:0 16px;border-radius:12px;border:1px solid var(--bd2,#37e6ff55);background:transparent;color:inherit;font:inherit;font-size:15px;font-weight:600;text-decoration:none;cursor:pointer}' +
    '.dp-btn.pri{background:var(--c,#37e6ff);border-color:var(--c,#37e6ff);color:#02141b}.dp-btn:not(.pri):hover{border-color:var(--c,#37e6ff)}' +
    '.dp-nav{display:flex;align-items:center;gap:8px}.dp-nav-t{flex:1;text-align:center;display:flex;flex-direction:column}.dp-nav-t b{font-size:18px}.dp-nav-t small{font-size:11px;color:var(--mut,#7fb7c4);text-transform:uppercase;letter-spacing:.06em}.dp-hoje{min-width:0}' +
    '.dp-hero{display:flex;flex-direction:column;gap:4px;padding:16px;border:1px solid var(--bd,#37e6ff33);border-radius:16px;background:var(--panel,#081c26)}' +
    '.dp-hero small{color:var(--mut,#7fb7c4);font-size:12px;text-transform:uppercase;letter-spacing:.06em}.dp-hero b{font-size:28px;line-height:1.15}.dp-hero-s{font-size:14px;color:var(--mut,#9cc3cd)}' +
    '.dp-hero.erro{border-color:var(--red,#ff6b5e)}.dp-hero.aviso{border-color:var(--a,#ffb347)}.dp-hero.ok{border-color:var(--ok,#6ee7a8)}.dp-hero-a{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}.dp-hero-a .dp-btn{flex:1 1 auto}' +
    '.dp-minis{display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr));gap:8px}.dp-mini{display:flex;flex-direction:column;gap:2px;min-width:0;padding:10px 12px;border:1px solid var(--bd,#37e6ff33);border-radius:12px;background:var(--panel,#081c26)}' +
    '.dp-mini small{color:var(--mut,#7fb7c4);font-size:11px;text-transform:uppercase;letter-spacing:.05em}.dp-mini b{font-size:19px}.dp-mini span{font-size:12px;color:var(--mut,#9cc3cd);overflow-wrap:anywhere}.dp-mini.erro{border-color:var(--red,#ff6b5e)}' +
    '.dp-prog-t{display:flex;justify-content:space-between;gap:10px;font-size:13px;color:var(--mut,#9cc3cd);margin-bottom:5px}.dp-prog-t b{color:var(--t,#d6f7ff)}' +
    '.dp-barra{height:10px;border-radius:6px;background:var(--panel2,#0e2938);overflow:hidden}.dp-barra i{display:block;height:100%;background:var(--ok,#6ee7a8);border-radius:6px;transition:width .3s}' +
    '.dp-chip{display:inline-flex;align-items:center;justify-content:center;gap:6px;width:100%;min-height:46px;padding:0 13px;border-radius:99px;border:1px solid var(--bd2,#37e6ff55);background:transparent;color:var(--t,#d6f7ff);font:inherit;font-size:14px;cursor:pointer}.dp-chip:hover{border-color:var(--c,#37e6ff)}' +
    '.dp-aviso{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-bottom:10px;padding:8px 12px;border:1px solid var(--red,#ff6b5e);border-radius:12px;font-size:14px}.dp-aviso .dp-btn{min-height:40px;margin-left:auto}' +
    '.dp-nota{font-size:13px;line-height:1.5;color:var(--mut,#9cc3cd);margin:8px 0}.dp-erro{grid-column:1/-1;margin:0;font-size:13px;color:var(--red,#ff6b5e);font-weight:600}.dp-erro:empty{display:none}' +
    '.dp-lista{display:flex;flex-direction:column;gap:6px}' +
    '.dp-l{display:grid;grid-template-columns:auto 1fr auto auto auto;align-items:center;gap:10px;min-height:56px;padding:6px 10px;border:1px solid var(--bd,#37e6ff33);border-radius:12px;background:var(--panel,#081c26)}' +
    '.dp-l.paga{opacity:.82}.dp-l.paga .dp-l-info b{text-decoration:line-through;text-decoration-color:var(--ok,#6ee7a8)}.dp-l.atrasada{border-color:var(--red,#ff6b5e)}.dp-l.hoje{border-color:var(--a,#ffb347)}' +
    '.dp-ck{width:26px;height:26px;accent-color:var(--ok,#6ee7a8);cursor:pointer}' +
    '.dp-l-info{display:flex;flex-direction:column;min-width:0}.dp-l-info small{color:var(--mut,#9cc3cd);font-size:12px;overflow-wrap:anywhere}.dp-l-val{text-align:right}.dp-l-a{display:flex;gap:6px}' +
    '.dp-tag{font-size:11px;padding:3px 8px;border-radius:99px;border:1px solid var(--bd2,#37e6ff55);white-space:nowrap}' +
    '.dp-l.paga .dp-tag{color:var(--ok,#6ee7a8);border-color:var(--ok,#6ee7a8)}.dp-l.atrasada .dp-tag{color:var(--red,#ff6b5e);border-color:var(--red,#ff6b5e)}.dp-l.hoje .dp-tag{color:var(--a,#ffb347);border-color:var(--a,#ffb347)}' +
    '.dp-det{display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;border:1px solid var(--bd,#37e6ff33);background:transparent;color:inherit;border-radius:10px;font-size:17px;text-decoration:none;cursor:pointer}' +
    '.dp-edit,.dp-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;padding:10px 12px;border:1px dashed var(--bd2,#37e6ff55);border-radius:12px}' +
    '.dp-edit label,.dp-form label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--mut,#9cc3cd)}.dp-edit .larga,.dp-form .larga{grid-column:1/-1}' +
    '.dp-edit input,.dp-form input{min-height:44px;box-sizing:border-box;padding:0 10px;font-size:16px;border-radius:10px;border:1px solid var(--bd2,#37e6ff55);background:var(--panel2,#0e2938);color:var(--t,#d6f7ff);width:100%}' +
    '.dp-edit-b{display:flex;flex-wrap:wrap;gap:8px;grid-column:1/-1;margin-top:6px}' +
    '.dp-edit-b button,.dp-edit-link{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:10px;border:1px solid var(--bd2,#37e6ff55);background:transparent;color:inherit;font:inherit;font-size:15px;text-decoration:none;cursor:pointer}' +
    '.dp-edit-b .pri{background:var(--c,#37e6ff);color:#02141b;border-color:var(--c,#37e6ff);font-weight:700}.dp-edit-b .perigo{color:var(--red,#ff6b5e);border-color:var(--red,#ff6b5e)}' +
    '.dp-sec{display:flex;flex-direction:column;gap:12px}.dp-bloco{border:1px solid var(--bd,#37e6ff33);background:var(--panel,#081c26);border-radius:12px;padding:12px 14px}' +
    '.dp-bloco h3{margin:0 0 10px;font-size:14px;letter-spacing:.06em;text-transform:uppercase;color:var(--c,#37e6ff)}' +
    '.dp-conta{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--bd,#37e6ff22)}.dp-conta-i{flex:1;min-width:0;display:flex;flex-direction:column}.dp-conta-i small{color:var(--mut,#9cc3cd);font-size:12px}' +
    '.dp-add{margin-top:12px;width:100%}.dp-links{display:flex;flex-wrap:wrap;gap:8px}.dp-links .dp-btn{flex:1 1 200px}' +
    '.dp-cols{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:5px;align-items:end;height:140px;margin-top:12px}.dp-col{display:flex;flex-direction:column;justify-content:flex-end;height:100%}' +
    '.dp-col i{display:block;width:100%}.dp-col i.f{background:#38bdf822;border:1px dashed #38bdf8;border-bottom:0;border-radius:4px 4px 0 0}.dp-col i.p{background:#6ee7a8aa;border:1px solid #6ee7a8;border-radius:4px 4px 0 0}.dp-col.atual i.p{background:var(--c,#37e6ff);border-color:var(--c,#37e6ff)}' +
    '.dp-eixo{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:5px;margin:4px 0 8px;font-size:10px;color:var(--mut,#9cc3cd);text-align:center}' +
    '.dp-rolar{overflow-x:auto}.dp-tab{width:100%;border-collapse:collapse;font-size:13px}.dp-tab th,.dp-tab td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--bd,#37e6ff22);white-space:nowrap}.dp-tab th{color:var(--mut,#9cc3cd);font-weight:600}' +
    '.dp-pn a,.dp-pn button,.dp-pn summary{-webkit-tap-highlight-color:transparent;touch-action:manipulation}' +
    '#dp.has-alert{box-shadow:0 0 0 2px var(--red,#ff6b5e) inset}' +
    '@media (max-width:560px){.dp-l{grid-template-columns:auto 1fr auto;grid-template-areas:"a b e" "a c d"}.dp-l .dp-ck{grid-area:a}.dp-l .dp-l-info{grid-area:b}.dp-l .dp-tag{grid-area:e;justify-self:end}.dp-l .dp-l-val{grid-area:c;text-align:left}.dp-l .dp-l-a{grid-area:d;justify-self:end}.dp-l .dp-det{min-height:40px}}' +
    '@media (max-width:520px){.dp-abas{gap:4px;padding:8px}.dp-abas button{padding:0 9px;font-size:13.5px}.dp-top{padding:10px 12px;gap:8px}.dp-amb{padding:0 11px}.dp-corpo{padding-left:12px;padding-right:12px}.dp-hero b{font-size:25px}}' +
    '.dp-ico{display:inline-flex;align-items:center;justify-content:center;flex:none;width:38px;height:38px;border-radius:12px;background:linear-gradient(145deg,var(--panel2,#0e2938),var(--panel,#081c26));border:1px solid var(--bd2,#37e6ff55);font-size:19px;line-height:1}.dp-ico.g{width:52px;height:52px;border-radius:16px;font-size:26px}' +
    '.dp-l-main{display:flex;align-items:center;gap:10px;min-width:0}' +
    '.dp-l{position:relative;overflow:hidden;transition:transform .12s,border-color .2s}.dp-l:active{transform:scale(.99)}' +
    '.dp-l::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--bd2,#37e6ff55)}.dp-l.paga::before{background:var(--ok,#6ee7a8)}.dp-l.atrasada::before{background:var(--red,#ff6b5e)}.dp-l.hoje::before,.dp-l.pendente.perto::before{background:var(--a,#ffb347)}.dp-l{padding-left:16px}' +
    '.dp-l-val b{font-size:17px;font-variant-numeric:tabular-nums}' +
    '.dp-hero{position:relative;overflow:hidden;background:radial-gradient(120% 140% at 0 0,color-mix(in srgb,var(--c,#37e6ff) 16%,transparent),transparent 60%),var(--panel,#081c26)}' +
    '.dp-hero.erro{background:radial-gradient(120% 140% at 0 0,color-mix(in srgb,var(--red,#ff6b5e) 20%,transparent),transparent 60%),var(--panel,#081c26)}.dp-hero.aviso{background:radial-gradient(120% 140% at 0 0,color-mix(in srgb,var(--a,#ffb347) 20%,transparent),transparent 60%),var(--panel,#081c26)}.dp-hero.ok{background:radial-gradient(120% 140% at 0 0,color-mix(in srgb,var(--ok,#6ee7a8) 16%,transparent),transparent 60%),var(--panel,#081c26)}' +
    '.dp-hero-top{display:flex;align-items:center;gap:14px}.dp-hero-t{display:flex;flex-direction:column;gap:4px;min-width:0;align-items:flex-start}.dp-hero-t b{font-size:24px}' +
    '.dp-pill{display:inline-flex;align-items:center;padding:3px 10px;border-radius:99px;font-size:12px;font-weight:700;border:1px solid var(--ok,#6ee7a8);color:var(--ok,#6ee7a8)}.dp-pill.erro{border-color:var(--red,#ff6b5e);color:var(--red,#ff6b5e)}.dp-pill.aviso{border-color:var(--a,#ffb347);color:var(--a,#ffb347)}' +
    '.dp-hero-v{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin-top:10px;padding-top:10px;border-top:1px solid var(--bd,#37e6ff33)}.dp-hero-v span{font-size:14px;color:var(--mut,#9cc3cd)}.dp-hero-v b{font-size:22px;font-variant-numeric:tabular-nums}' +
    '.dp-nav{padding:6px;border:1px solid var(--bd,#37e6ff33);border-radius:16px;background:var(--panel,#081c26)}.dp-nav .dp-btn{border-color:transparent;font-size:22px;padding:0 14px}' +
    '.dp-prog{display:flex;align-items:center;gap:16px;padding:12px 14px;border:1px solid var(--bd,#37e6ff33);border-radius:16px;background:var(--panel,#081c26)}.dp-prog div:last-child{display:flex;flex-direction:column;gap:2px}.dp-prog b{font-size:16px}.dp-prog small{color:var(--mut,#9cc3cd);font-size:13px}' +
    '.dp-anel{position:relative;width:76px;height:76px;flex:none;color:var(--ok,#6ee7a8)}.dp-anel svg{width:100%;height:100%}.dp-anel circle:last-child{transition:stroke-dasharray .5s ease}.dp-anel .ctr{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}.dp-anel .ctr b{font-size:17px;color:var(--t,#d6f7ff)}' +
    '.dp-conta{padding:10px 0}.dp-conta .dp-ico{width:42px;height:42px}.dp-conta-i b{font-size:15px}' +
    '.dp-vazio{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;padding:22px 12px;border:1px dashed var(--bd2,#37e6ff55);border-radius:12px}.dp-vazio i{font-style:normal;font-size:32px}.dp-vazio p{margin:0;font-size:14px;line-height:1.5;color:var(--mut,#9cc3cd);max-width:36ch}' +
    '.dp-tab td .dp-ico{width:28px;height:28px;border-radius:9px;font-size:15px;margin-right:2px}.dp-tab td:first-child{display:flex;align-items:center}' +
    '.dp-amb{border-color:var(--a,#ffb347);color:var(--a,#ffb347);background:transparent}.dp-amb:hover,.dp-amb:focus-visible{background:var(--a,#ffb347);color:#1b1000}' +
    '.dp-edit,.dp-form{grid-template-columns:repeat(auto-fit,minmax(140px,1fr));background:color-mix(in srgb,var(--panel2,#0e2938) 55%,transparent)}.dp-edit input:focus,.dp-form input:focus{outline:2px solid var(--c,#37e6ff);outline-offset:1px}' +
    '.dp-corpo>*{animation:dp-in .24s ease both}@keyframes dp-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}' +
    '@media (max-width:520px){.dp-top>.dp-ico{display:none}.dp-top h2{font-size:16px;white-space:nowrap}}' +
    '@media (max-width:560px){.dp-l-main{gap:8px}.dp-l-info b{font-size:15px}}' +
    '@media (prefers-reduced-motion:reduce){.dp-barra i,.dp-anel circle{transition:none}.dp-corpo>*{animation:none}.dp-l{transition:none}}';

  function criarPainel() {
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    var abas = [['mes', 'Mês'], ['contas', 'Contas'], ['resumo', 'Resumo']];
    U.abas = abas.map(function (a) { return h('button', { type: 'button', role: 'tab', id: 'dp-tab-' + a[0], 'aria-controls': 'dp-painel', 'data-aba': a[0], text: a[1], on: { click: function () { aba = a[0]; editando = null; contaEd = null; confirmaExcluir = null; erroForm = ''; desenhar(); U.corpo.scrollTop = 0; } } }); });
    U.sub = h('small'); U.corpo = h('div', { class: 'dp-corpo', id: 'dp-painel', role: 'tabpanel' }); U.sync = h('div', { class: 'dp-sync', role: 'status', 'aria-live': 'polite', text: sync.texto });
    painel = h('div', { class: 'dp-pn', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Despesas mensais', hidden: true }, [
      h('div', { class: 'dp-top' }, [h('span', { class: 'dp-ico g', 'aria-hidden': 'true', text: '🧾' }), h('div', {}, [h('h2', { text: 'Minhas despesas' }), U.sub]),
        h('a', { class: 'dp-amb', href: AMBAR, target: '_blank', rel: 'noopener noreferrer', title: 'Abrir a agência virtual da Âmbar Energia (conta de energia)', text: '⚡ Âmbar' }),
        h('button', { type: 'button', class: 'dp-x', 'aria-label': 'Fechar', text: '✕', on: { click: function () { mostrar(false); } } })]),
      h('div', { class: 'dp-abas', role: 'tablist' }, U.abas), U.corpo, U.sync
    ]);
    document.body.appendChild(painel);
    painel.querySelector('.dp-abas').addEventListener('keydown', function (e) {
      var k = e.key; if (k !== 'ArrowRight' && k !== 'ArrowLeft' && k !== 'Home' && k !== 'End') return;
      var i = U.abas.indexOf(document.activeElement); if (i < 0) return;
      var j = k === 'Home' ? 0 : k === 'End' ? U.abas.length - 1 : (i + (k === 'ArrowRight' ? 1 : -1) + U.abas.length) % U.abas.length;
      e.preventDefault(); U.abas[j].focus(); U.abas[j].click();
    });
    document.addEventListener('keydown', function (e) { if (aberto && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); mostrar(false); } }, true);
  }
  function mostrar(v) {
    if (!painel) criarPainel();
    var abrir = typeof v === 'boolean' ? v : !aberto;
    if (abrir && !aberto) { mes = mesDe(hojeData()); aba = 'mes'; editando = null; contaEd = null; confirmaExcluir = null; erroForm = ''; }
    aberto = abrir; painel.hidden = !aberto;
    var b = document.getElementById('dp'); if (b) { b.setAttribute('aria-expanded', String(aberto)); b.classList.toggle('on', aberto); }
    if (aberto) { desenhar(); carregarNuvem(); } else marcarBotao();
  }

  function iniciar() {
    var local = lerLocal(); if (local) estado = local;
    var b = document.getElementById('dp'); if (b) b.addEventListener('click', function () { mostrar(); });
    marcarBotao();   // marca no botão se há despesa em atraso, sem abrir o painel
    // Mantém os aparelhos em dia sozinho: ao abrir o app, ao voltar para ele e a cada minuto com o painel aberto.
    setTimeout(function () { carregarNuvem(true); }, 2500);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) carregarNuvem(true); });
    setInterval(function () { if (aberto && !document.hidden) carregarNuvem(true); }, 60000);
  }

  window.PaulusDespesas = {
    normalizar: normalizar, itensDoMes: itensDoMes, resumoMes: resumoMes, atrasadasGeral: atrasadasGeral, historico: historico,
    montarIcs: montarIcs, montarCsv: montarCsv, abrir: mostrar, padrao: PADRAO, ambar: AMBAR, deslocar: deslocar
  };
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  }
})();

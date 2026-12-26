/* Paulus — busca global: acha uma palavra em tudo o que já está no aparelho (agenda, anotações e compras, lembretes, contas, documento em uso, feriados).
   Só lê; não grava nada, não usa rede nem IA. Pelo chat: "buscar em tudo recurso", "busca global Silva", "o que tenho sobre CRAS".
   buscar(q, ctx) é puro (ctx = { hoje, dias, notas, lembretes, contas, doc }) e serve aos testes; responder(q) coleta o ctx ao vivo. */
(function (root) {
  'use strict';
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function hojeChave() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function norm(s) { return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function toks(q) { return norm(q).split(/[^a-z0-9]+/).filter(Boolean); }
  function casa(texto, t) { var n = norm(texto); return t.length > 0 && t.every(function (w) { return n.indexOf(w) >= 0; }); }
  function br(k) { var p = k.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function hhmm(ms) { var d = new Date(ms); return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  var MAX = 8;

  function buscar(q, ctx) {
    ctx = ctx || {}; q = String(q || '').trim();
    var t = toks(q), hoje = ctx.hoje || hojeChave(), grupos = [], avisos = [], AB = root.PaulusAgendaBusca, DU = root.PaulusDiasUteis;
    function grupo(rot, itens, total) { if (itens.length) grupos.push({ rot: rot, itens: itens, total: total == null ? itens.length : total }); }
    if (!t.length) return { consulta: q, grupos: [], total: 0, avisos: ['Escreva o que procurar.'] };

    // agenda
    if (ctx.dias === null) avisos.push('A agenda está bloqueada: abra a Agenda e informe a senha para eu procurar nela.');
    else if (ctx.dias && AB) {
      var r = AB.buscar(ctx.dias, q, { hoje: hoje, ordem: 'relevancia' });
      grupo('Agenda', r.itens.slice(0, MAX).map(function (x) { return { texto: x.e.text, sub: br(x.k) + (x.e.time ? ' ' + x.e.time : '') + (x.e.done ? ' · concluída' : ''), k: x.k }; }), r.total);
    }
    // anotações e compras
    var nt = (ctx.notas || []).filter(function (n) { return casa(n.texto, t); });
    grupo('Anotações e compras', nt.slice(0, MAX).map(function (n) { return { texto: n.texto, sub: (n.lista === 'tarefas' ? 'tarefas' : 'compras') + (n.feito ? ' · feito' : '') }; }), nt.length);
    // lembretes
    var lb = (ctx.lembretes || []).filter(function (l) { return casa(l.texto, t); });
    grupo('Lembretes', lb.slice(0, MAX).map(function (l) { return { texto: l.texto, sub: hhmm(l.quando) }; }), lb.length);
    // contas
    var ct = (ctx.contas || []).filter(function (c) { return casa(c.nome, t); });
    grupo('Contas e despesas', ct.slice(0, MAX).map(function (c) { return { texto: c.nome, sub: c.dia ? 'vence todo dia ' + c.dia : '' }; }), ct.length);
    // feriados
    if (DU) {
      var a0 = +hoje.slice(0, 4), fl = DU.feriados(a0).concat(DU.feriados(a0 + 1)).filter(function (f) { return casa(f.nome, t); });
      grupo('Feriados', fl.slice(0, MAX).map(function (f) { return { texto: f.nome, sub: br(f.k) + ' · ' + f.esfera }; }), fl.length);
    }
    // documento em uso: mostra o trecho em volta da primeira palavra
    if (ctx.doc && ctx.doc.texto && casa(ctx.doc.texto, t)) {
      var tx = String(ctx.doc.texto), i = norm(tx).indexOf(t[0]);
      var ini = Math.max(0, i - 60), trecho = tx.slice(ini, ini + 180).replace(/\s+/g, ' ').trim();
      grupo('Documento em uso (' + (ctx.doc.nome || 'sem nome') + ')', [{ texto: (ini > 0 ? '… ' : '') + trecho + ' …', sub: '' }]);
    }
    var total = grupos.reduce(function (s, g) { return s + g.total; }, 0);
    return { consulta: q, grupos: grupos, total: total, avisos: avisos };
  }

  function texto(res) {
    var p = [];
    if (!res.total) p.push('Não achei nada com “' + res.consulta + '” na agenda, nas anotações, nos lembretes, nas contas, nos feriados nem no documento em uso.');
    else {
      p.push('**Busca em tudo: “' + res.consulta + '” — ' + res.total + (res.total === 1 ? ' resultado' : ' resultados') + '**');
      res.grupos.forEach(function (g) {
        p.push('**' + g.rot + ' (' + g.total + ')**\n' + g.itens.map(function (i) { return '- ' + (i.sub ? i.sub + ' — ' : '') + i.texto; }).join('\n') + (g.total > g.itens.length ? '\n- … e mais ' + (g.total - g.itens.length) : ''));
      });
    }
    return p.concat(res.avisos || []).join('\n\n');
  }

  function coletar() {
    var A = root.PaulusAgenda, N = root.PaulusNotas, L = root.PaulusLembretes, D = root.PaulusDespesas, C = root.PaulusConsole, c = { hoje: hojeChave(), dias: null, notas: [], lembretes: [], contas: [], doc: null };
    try { if (A && A.dias) c.dias = A.dias(); } catch (e) { /* sem agenda */ }
    try { if (N && N.itens) c.notas = N.itens(); } catch (e) { /* sem notas */ }
    try { if (L && L.lista) c.lembretes = L.lista(); } catch (e) { /* sem lembretes */ }
    try { var est = D && D.estado && D.estado(); if (est && est.contas) c.contas = est.contas.map(function (x) { return { nome: x.nome, dia: x.dia }; }); } catch (e) { /* sem despesas */ }
    try { if (C && C.docAtivo) c.doc = C.docAtivo(); } catch (e) { /* sem documento */ }
    return c;
  }
  function responder(q) { return texto(buscar(q, coletar())); }

  // "buscar em tudo X", "busca global X", "procurar nas minhas anotações X", "o que tenho sobre X"
  function interpretar(frase) {
    var s = norm(frase).replace(/\s+/g, ' ').trim(), m;
    if (!s || s.length > 200) return null;
    if ((m = /^(?:busca|buscar|procurar?|pesquisar?|achar?|ache)\s+(?:em tudo|tudo|no paulus|nas minhas coisas|geral|global)\s*[:\-]?\s*(.+)$/.exec(s))) return { consulta: m[1].replace(/\?+$/, '').trim() };
    if ((m = /^(?:busca|pesquisa)\s+(?:global|geral)\s*[:\-]?\s*(.+)$/.exec(s))) return { consulta: m[1].replace(/\?+$/, '').trim() };
    if ((m = /^o que (?:eu )?(?:tenho|anotei|escrevi|guardei) (?:sobre|de|com) (.+?)\??$/.exec(s))) return { consulta: m[1].trim() };
    // fala do dia a dia: "tenho algo sobre o João?", "anotei alguma coisa de recurso", "onde anotei o CRAS", "procure Silva nas minhas anotações", "o que marquei sobre visita"
    if ((m = /^(?:eu )?(?:tenho|tem|anotei|escrevi|guardei|marquei|agendei)\s+(?:algo|alguma coisa|alguma anotacao|alguma nota|anotado|anotacao|nota)?\s*(?:anotad[oa]\s+)?(?:sobre|de|com|do|da)\s+(.+?)\??$/.exec(s)) && !/^(?:direito|problema|duvida|caso)\b/.test(m[1])) return { consulta: m[1].trim() };
    if ((m = /^onde (?:eu )?(?:anotei|escrevi|guardei|marquei)\s+(?:o |a |os |as |sobre |de )?(.+?)\??$/.exec(s))) return { consulta: m[1].trim() };
    if ((m = /^(?:procure|procurar|busque|ache|achar|encontre)\s+(.+?)\s+(?:nas? minh[ao]s?|em minh[ao]s?|nos? meus?|no paulus|na agenda|nas notas|nas anotacoes)(?:\s+\w+){0,2}$/.exec(s))) return { consulta: m[1].trim() };
    if ((m = /^o que (?:eu )?(?:marquei|agendei|anotei|escrevi|guardei|tenho)\s+(?:para|pra|em|no dia)\s+(.+?)\??$/.exec(s)) && /\d|segunda|terca|quarta|quinta|sexta|sabado|domingo|amanha|hoje/.test(m[1])) return null;   // datas são da Agenda e do painel Hoje
    return null;
  }

  // ---- "o que tenho amanhã?", "meus compromissos de sexta", "o que tenho esta semana", "dia 22", "meu próximo compromisso": a agenda por período, no aparelho
  function dtK(k) { var p = k.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function chaveD(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function somaK(k, n) { var d = dtK(k); d.setDate(d.getDate() + n); return chaveD(d); }
  function brCurto(k) { var d = dtK(k); return ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][d.getDay()] + ' ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1); }
  var SEMANA = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 };
  var GATILHO = /\b(?:o que (?:eu )?(?:tenho|tem|ha|esta marcado|marquei|agendei)|tenho (?:algo|alguma coisa|algum compromisso|compromissos?|reuniao|reunioes|visitas?|atendimentos?)|compromissos?|minha agenda|agenda d[eoa]|proximo compromisso|esta agendado|esta marcado)\b/;
  function periodo(frase, hoje) {
    var s = norm(frase).replace(/\s+/g, ' ').trim(), m, k;
    hoje = hoje || hojeChave();
    if (!s || s.length > 140 || !GATILHO.test(s)) return null;
    if (/\bproximo compromisso\b/.test(s)) return { de: hoje, ate: somaK(hoje, 120), rotulo: 'o próximo compromisso', proximo: true };
    if (/\bdepois de amanha\b/.test(s)) return { de: somaK(hoje, 2), ate: somaK(hoje, 2), rotulo: 'depois de amanhã' };
    if (/\bamanha\b/.test(s)) return { de: somaK(hoje, 1), ate: somaK(hoje, 1), rotulo: 'amanhã' };
    if (/\bhoje\b/.test(s)) return { de: hoje, ate: hoje, rotulo: 'hoje' };
    if (/\bontem\b/.test(s)) return { de: somaK(hoje, -1), ate: somaK(hoje, -1), rotulo: 'ontem' };
    if ((m = /\bproximos? (\d{1,2}) dias\b/.exec(s)) && +m[1] >= 1) return { de: hoje, ate: somaK(hoje, +m[1] - 1), rotulo: 'os próximos ' + m[1] + ' dias' };
    if (/\bproximos dias\b/.test(s)) return { de: hoje, ate: somaK(hoje, 6), rotulo: 'os próximos 7 dias' };
    var dow = dtK(hoje).getDay();
    if (/\b(?:semana que vem|proxima semana)\b/.test(s)) { var seg = somaK(hoje, (8 - dow) % 7 || 7); return { de: seg, ate: somaK(seg, 6), rotulo: 'a semana que vem' }; }
    if (/\b(?:esta|essa|nesta|nessa|na) semana\b/.test(s)) return { de: hoje, ate: somaK(hoje, (7 - dow) % 7), rotulo: 'o resto desta semana' };
    var d0 = dtK(hoje);
    if (/\b(?:mes que vem|proximo mes)\b/.test(s)) { var pm = new Date(d0.getFullYear(), d0.getMonth() + 1, 1); return { de: chaveD(pm), ate: chaveD(new Date(pm.getFullYear(), pm.getMonth() + 1, 0)), rotulo: 'o mês que vem' }; }
    if (/\b(?:este|esse|neste|nesse|no) mes\b/.test(s)) return { de: hoje, ate: chaveD(new Date(d0.getFullYear(), d0.getMonth() + 1, 0)), rotulo: 'o resto deste mês' };
    if ((m = /\b(segunda|terca|quarta|quinta|sexta|sabado|domingo)(?: feira)?\b/.exec(s))) { k = somaK(hoje, (SEMANA[m[1]] - dow + 7) % 7); return { de: k, ate: k, rotulo: m[1] === 'sabado' || m[1] === 'domingo' ? (m[1] === 'sabado' ? 'sábado' : 'domingo') : m[1] + '-feira' }; }
    if ((m = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/.exec(s)) || (m = /\bdia (\d{1,2})(?:\/(\d{1,2}))?(?:\/(\d{2,4}))?\b/.exec(s))) {
      var dd = +m[1], mm = m[2] ? +m[2] : 0, aa = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : 0;
      if (dd < 1 || dd > 31 || mm > 12) return null;
      if (!mm) { mm = d0.getMonth() + 1; aa = d0.getFullYear(); if (dd < d0.getDate()) { mm++; if (mm > 12) { mm = 1; aa++; } } }
      else if (!aa) { aa = d0.getFullYear(); if (mm < d0.getMonth() + 1 || (mm === d0.getMonth() + 1 && dd < d0.getDate())) aa++; }
      var t = new Date(aa, mm - 1, dd); if (t.getMonth() !== mm - 1) return null;
      return { de: chaveD(t), ate: chaveD(t), rotulo: 'o dia ' + pad(dd) + '/' + pad(mm) + '/' + aa };
    }
    return null;
  }
  function agendaDoPeriodo(per, ctx) {
    ctx = ctx || {};
    var DU = root.PaulusDiasUteis, hoje = ctx.hoje || hojeChave(), blocos = {}, avisos = [], n = 0;
    function add(k, hora, txt) { (blocos[k] = blocos[k] || []).push({ hora: hora || '', txt: txt }); n++; }
    var k, fim = per.ate;
    if (ctx.dias === null) avisos.push('A agenda está bloqueada: abra a Agenda e informe a senha para eu ler os compromissos. Abaixo, só o que não depende dela.');
    for (k = per.de; k <= fim; k = somaK(k, 1)) {
      if (ctx.dias && ctx.dias[k]) ctx.dias[k].forEach(function (e) { add(k, typeof e.time === 'string' ? e.time : '', (e.done ? '✓ ' : '') + e.text); });
      if (root.PaulusAgendaChat) root.PaulusAgendaChat.doDia(k).forEach(function (t) { add(k, '', 'calendário: ' + t); });
      var dnum = +k.slice(8, 10);
      (ctx.contas || []).forEach(function (c) { if (c.dia && +c.dia === dnum) add(k, '', 'conta: ' + c.nome + ' vence'); });
      if (per.proximo && n) break;
    }
    (ctx.lembretes || []).forEach(function (l) { var d = new Date(l.quando); if (isNaN(d)) return; var lk = chaveD(d); if (lk >= per.de && lk <= fim) add(lk, pad(d.getHours()) + ':' + pad(d.getMinutes()), 'lembrete: ' + l.texto); });
    if (DU && !per.proximo) { var a0 = +per.de.slice(0, 4); DU.feriados(a0).concat(DU.feriados(a0 + 1)).forEach(function (f) { if (f.k >= per.de && f.k <= fim) add(f.k, '', 'feriado: ' + f.nome + ' (' + f.esfera + ')'); }); }
    var ks = Object.keys(blocos).sort();
    if (per.proximo && ks.length) ks = ks.slice(0, 1);
    var out = [];
    if (!ks.length) out.push('Não há nada marcado para ' + per.rotulo + ' na agenda, nos lembretes, nas contas nem nos feriados.');
    else {
      out.push('**Agenda: ' + per.rotulo + '**');
      var linhas = 0;
      ks.forEach(function (kk) {
        if (linhas >= 40) return;
        var itens = blocos[kk].sort(function (a, b) { return (a.hora || '99').localeCompare(b.hora || '99'); });
        out.push('**' + brCurto(kk) + (kk === hoje ? ' (hoje)' : '') + '**\n' + itens.slice(0, 12).map(function (i) { return '- ' + (i.hora ? i.hora + ' — ' : '') + i.txt; }).join('\n'));
        linhas += itens.length;
      });
      if (ks.length > 12 || linhas > 40) out.push('Lista cortada: abra a Agenda para ver tudo.');
    }
    return out.concat(avisos).join('\n\n');
  }
  function agenda(frase, ctx) {
    var c = ctx || coletar(), per = periodo(frase, c.hoje);
    return per ? agendaDoPeriodo(per, c) : null;
  }

  root.PaulusBuscaGlobal = { periodo: periodo, agenda: agenda, agendaDoPeriodo: agendaDoPeriodo, buscar: buscar, texto: texto, responder: responder, interpretar: interpretar, coletar: coletar };
})(typeof window !== 'undefined' ? window : globalThis);

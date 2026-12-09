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
    return null;
  }

  root.PaulusBuscaGlobal = { buscar: buscar, texto: texto, responder: responder, interpretar: interpretar, coletar: coletar };
})(typeof window !== 'undefined' ? window : globalThis);

/* Paulus — a agenda respondendo pelo chat: pagamento e 13º, feriado de um mês, datas do MDS e busca nos seus compromissos.
   Só lê (calendário oficial, datas do MDS e anotações já abertas); não grava nada, não usa rede nem IA: os compromissos não saem do aparelho.
   responder(frase, ctx) devolve { rot, texto } ou null (não é comigo). ctx = { hoje, dias (null = agenda bloqueada), oficiais, mds } serve aos testes. */
(function (root) {
  'use strict';
  var MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var NOMES_MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  var MAX = 10;

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function norm(s) { return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function chave(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function data(k) { var p = k.split('-'); return new Date(+p[0], +p[1] - 1, +p[2], 12); }
  function br(k) { var d = data(k); return SEM[d.getDay()] + ' ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear(); }
  function falta(k, hoje) {
    var n = Math.round((data(k) - data(hoje)) / 86400000);
    return n === 0 ? 'hoje' : n === 1 ? 'amanhã' : n === -1 ? 'ontem' : n > 1 ? 'em ' + n + ' dias' : 'há ' + (-n) + ' dias';
  }

  // Calendário oficial da agenda (agenda-datas.js): [{ k, sigla, tipo, nome }] em ordem de data.
  function calendario(c) {
    var A = c.oficiais || {}, nomes = A.nomes || {}, out = [];
    Object.keys(A.anos || {}).forEach(function (ano) {
      var m = A.anos[ano];
      Object.keys(m).forEach(function (k) { out.push({ k: k, sigla: m[k][0], tipo: m[k][1], nome: nomes[m[k][0]] || m[k][0] }); });
    });
    return out.sort(function (a, b) { return a.k < b.k ? -1 : a.k > b.k ? 1 : 0; });
  }
  function datasMds(c) {
    return (Array.isArray(c.mds) ? c.mds : []).filter(function (x) { return x && /^\d{4}-\d{2}-\d{2}$/.test(x.d) && typeof x.t === 'string'; })
      .slice().sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; });
  }
  function linhaMds(x, hoje) { return '- ' + br(x.d) + (x.prev ? ' (previsto)' : '') + ' — ' + x.t + ' · ' + falta(x.d, hoje); }

  // O que o calendário oficial e o MDS marcam num dia (para "o que tenho hoje/amanhã"). Feriados ficam de fora: já vêm de outro lugar.
  function doDia(k, ctx) {
    var c = ctx || coletar(), out = [];
    calendario(c).forEach(function (o) { if (o.k === k && o.tipo !== 'feriado') out.push(o.nome + (o.tipo === 'facultativo' && o.sigla !== 'FAC.' ? ' (ponto facultativo)' : '')); });
    datasMds(c).forEach(function (x) { if (x.d === k) out.push('MDS: ' + (x.prev ? '(previsto) ' : '') + x.t); });
    return out;
  }

  // "janeiro", "mês 12", "este mês", "mês que vem" -> { m: 0-11, ano } (o mês já passado no ano vai para o ano seguinte)
  function mesDe(s, hoje) {
    var h = data(hoje), m = /\b(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b(?:(?: de)? (\d{4}))?/.exec(s), i;
    if (/\b(?:mes que vem|proximo mes)\b/.test(s)) { var p = new Date(h.getFullYear(), h.getMonth() + 1, 1); return { m: p.getMonth(), ano: p.getFullYear() }; }
    if (/\b(?:este|esse|neste|nesse) mes\b/.test(s)) return { m: h.getMonth(), ano: h.getFullYear() };
    if (!m) return null;
    i = MESES.indexOf(m[1]);
    return { m: i, ano: m[2] ? +m[2] : h.getFullYear() + (i < h.getMonth() ? 1 : 0) };
  }
  function prefixo(x) { return x.ano + '-' + pad(x.m + 1); }
  function nomeMes(x) { return NOMES_MES[x.m] + ' de ' + x.ano; }

  // ---------------------------------------------------------------- pagamento e 13º (calendário oficial)
  var CONTA = /\b(?:agua|luz|energia|internet|aluguel|apartamento|apto|parcela|prestacao|boleto|fatura|cartao|academia|tim|telefone|ambar|conta|contas|despesas?|bolsa familia|pbf|beneficio|bpc|gas)\b/;
  function pagamento(s, c) {
    var decimo = /\b(?:13|decimo terceiro|13o)\b(?:o)?(?: salario)?/.test(s) && /\b(?:salario|pagamento|decimo|quando|cai|sai|recebo|paga)\b/.test(s);
    var salario = /\b(?:pagamento|pagamentos|salario|contracheque)\b|\bquando (?:eu )?recebo\b|\bque dia (?:eu )?recebo\b/.test(s);
    if (!decimo && !salario) return null;
    if (CONTA.test(s) || /\b(?:paguei|pagar|registrar|marcar|anota|anote|lembre|agende)\b/.test(s)) return null;
    var pergunta = /\b(?:quantos|falta|faltam|ultimo|saiu|caiu|quando|que dia|qual|quais|proximo|data|datas|calendario|dia do|sai|cai|recebo|falta|ja|este|esse|mes)\b/.test(s) || /^(?:o )?(?:pagamento|salario|13)/.test(s);
    if (!pergunta) return null;
    var sigla = decimo ? '13º SAL.' : 'PAG.', rot = decimo ? '13º salário' : 'Pagamento';
    var todos = calendario(c).filter(function (o) { return o.sigla === sigla; });
    var mes = mesDe(s, c.hoje), ultimo = todos.length ? todos[todos.length - 1].k : '';
    if (mes) {
      var noMes = todos.filter(function (o) { return o.k.indexOf(prefixo(mes)) === 0; });
      if (noMes.length) return '**' + rot + ' em ' + nomeMes(mes) + '**\n\n' + noMes.map(function (o) { return '- ' + br(o.k) + ' · ' + falta(o.k, c.hoje); }).join('\n');
      var temAno = todos.some(function (o) { return o.k.slice(0, 4) === String(mes.ano); });
      return temAno ? 'O calendário da agenda não marca ' + rot.toLowerCase() + ' em ' + nomeMes(mes) + '.' : semDatas(rot, mes.ano);
    }
    if (/\b(?:ultimo|saiu|caiu|foi)\b/.test(s)) {
      var passados = todos.filter(function (o) { return o.k <= c.hoje; }), u = passados[passados.length - 1], seg = todos.filter(function (o) { return o.k > c.hoje; })[0];
      if (!u) return 'Não há ' + rot.toLowerCase() + ' anterior no calendário da agenda.';
      return '**Último ' + rot.toLowerCase() + ': ' + br(u.k) + '** (' + falta(u.k, c.hoje) + ').' + (seg ? '\nPróximo: ' + br(seg.k) + ' (' + falta(seg.k, c.hoje) + ').' : '') + '\nÉ a data do calendário; confira no extrato se o valor entrou.';
    }
    if (/\b(?:datas|calendario|todos|quais)\b/.test(s)) {
      var ano = c.hoje.slice(0, 4), doAno = todos.filter(function (o) { return o.k.slice(0, 4) === ano; });
      return doAno.length ? '**' + rot + ': datas de ' + ano + '**\n\n' + doAno.map(function (o) { return '- ' + br(o.k) + (o.k < c.hoje ? '' : ' · ' + falta(o.k, c.hoje)); }).join('\n') : semDatas(rot, ano);
    }
    var prox = todos.filter(function (o) { return o.k >= c.hoje; }), ant = todos.filter(function (o) { return o.k < c.hoje; }).pop();
    if (!prox.length) return 'Não há ' + rot.toLowerCase() + ' futuro no calendário da agenda' + (ultimo ? ' (o último marcado foi ' + br(ultimo) + ')' : '') + '. As datas do ano novo ainda não foram cadastradas.';
    var t = '**Próximo ' + rot.toLowerCase() + ': ' + br(prox[0].k) + '** (' + falta(prox[0].k, c.hoje) + ').';
    if (prox[1]) t += '\nDepois: ' + br(prox[1].k) + '.';
    else if (ant && !decimo) t += '\nÉ a última data cadastrada: as do ano seguinte ainda não estão na agenda.';
    return t;
  }
  function semDatas(rot, ano) { return 'Ainda não há datas de ' + rot.toLowerCase() + ' de ' + ano + ' cadastradas na agenda.'; }

  // ---------------------------------------------------------------- datas do MDS
  var TEMAS = [
    { re: /\b(?:condicionalidades?|sicon|sistema presenca)\b/, cat: 'cond', rot: 'condicionalidades' },
    { re: /\b(?:revisao cadastral|rev26)\b/, cat: 'rev', rot: 'revisão cadastral' },
    { re: /\b(?:averiguacao|ave26)\b/, cat: 'ave', rot: 'averiguação cadastral' },
    { re: /\b(?:base do cad|base do cadastro|base mensal)\b/, cat: 'base', rot: 'base do Cadastro Único' },
    { re: /\bcenso suas\b/, cat: 'censo', rot: 'Censo SUAS' },
    { re: /\b(?:mds|cadunico|cadastro unico)\b/, cat: '', rot: 'MDS' }
  ];
  function mds(s, c) {
    var tema = null, i;
    for (i = 0; i < TEMAS.length; i++) if (TEMAS[i].re.test(s)) { tema = TEMAS[i]; break; }
    if (!tema || !/\b(?:quando|que dia|prazo|prazos|datas?|calendario|ate quando|proxim[oa]s?|fecha|abre|encerra|termina|vence)\b/.test(s)) return null;
    var l = datasMds(c).filter(function (x) { return !tema.cat || x.cat === tema.cat; });
    var saude = /\bsaude\b/.test(s), educ = /\b(?:educacao|escolar|frequencia)\b/.test(s);
    if (saude || educ) l = l.filter(function (x) { return norm(x.t).indexOf(saude ? 'saude' : 'educa') >= 0; });
    var mes = mesDe(s, c.hoje);
    if (mes) l = l.filter(function (x) { return x.d.indexOf(prefixo(mes)) === 0; });
    else l = l.filter(function (x) { return x.d >= c.hoje; });
    var titulo = 'Datas: ' + tema.rot + (saude ? ' (saúde)' : educ ? ' (educação)' : '');
    if (!l.length) return 'Não há datas de ' + tema.rot + (mes ? ' em ' + nomeMes(mes) : ' daqui para frente') + ' no calendário da agenda.';
    return '**' + titulo + (mes ? ' em ' + nomeMes(mes) : ', as próximas') + '**\n\n' + l.slice(0, MAX).map(function (x) { return linhaMds(x, c.hoje); }).join('\n') +
      (l.length > MAX ? '\n- … e mais ' + (l.length - MAX) : '') + '\n\nConfira no informe oficial do MDS antes de agir: a lista é a cadastrada na agenda.';
  }

  // ---------------------------------------------------------------- um mês inteiro
  function mesInteiro(s, c) {
    if (!/\b(?:agenda|compromissos?|o que (?:eu )?(?:tenho|tem|ha|marquei)|programacao)\b/.test(s)) return null;
    var mes = mesDe(s, c.hoje);
    if (!mes || !/\b(?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/.test(s)) return null;
    var p = prefixo(mes), linhas = [];
    Object.keys(c.dias || {}).forEach(function (k) {
      if (k.indexOf(p) === 0) c.dias[k].forEach(function (e) { linhas.push({ k: k, o: 2, t: (e.time ? e.time + ' — ' : '') + (e.done ? '✓ ' : '') + e.text }); });
    });
    calendario(c).forEach(function (o) { if (o.k.indexOf(p) === 0) linhas.push({ k: o.k, o: 0, t: o.nome + (o.tipo === 'facultativo' && o.sigla !== 'FAC.' ? ' (ponto facultativo)' : '') }); });
    datasMds(c).forEach(function (x) { if (x.d.indexOf(p) === 0) linhas.push({ k: x.d, o: 1, t: 'MDS: ' + x.t }); });
    linhas.sort(function (a, b) { return a.k < b.k ? -1 : a.k > b.k ? 1 : a.o - b.o; });
    var out = linhas.length ? '**Agenda de ' + nomeMes(mes) + '**\n\n' + linhas.slice(0, 40).map(function (x) { return '- ' + br(x.k) + ' — ' + x.t; }).join('\n') + (linhas.length > 40 ? '\n- … e mais ' + (linhas.length - 40) : '')
      : 'Não há nada marcado em ' + nomeMes(mes) + '.';
    return out + (c.dias === null ? '\n\n' + BLOQUEADA : '');
  }

  // ---------------------------------------------------------------- os seus compromissos
  var BLOQUEADA = 'A sua agenda está bloqueada: abra a Agenda e informe a senha para eu ver as suas anotações.';
  var TIPOS = { visita: 'visita', visitas: 'visita', reuniao: 'reuniao', reunioes: 'reuniao', atendimento: 'atendimento', atendimentos: 'atendimento', grupo: 'grupo', grupos: 'grupo', prazo: 'prazo', prazos: 'prazo' };
  var NOME_TIPO = { visita: 'visita', reuniao: 'reunião', atendimento: 'atendimento', grupo: 'grupo', prazo: 'prazo' };
  var VAZIAS = /^(?:a|o|as|os|um|uma|de|da|do|das|dos|com|no|na|nos|nas|em|para|pra|meu|minha|meus|minhas|que|e|eh|sera|vai|ser|esta|estao|marcad[oa]s?|agendad[oa]s?|proxim[oa]s?|tenho|temos|tem|dia|data|hora|horas)$/;
  function lista(dias) {
    var out = [];
    Object.keys(dias).sort().forEach(function (k) { (dias[k] || []).forEach(function (e) { if (e && e.text) out.push({ k: k, e: e }); }); });
    return out;
  }
  function linha(x, hoje) { return '- ' + br(x.k) + (x.e.time ? ' ' + x.e.time : '') + ' — ' + x.e.text + (x.e.done ? ' (concluído)' : ' · ' + falta(x.k, hoje)); }
  function bloco(titulo, l, hoje) { return '**' + titulo + ' (' + l.length + ')**\n\n' + l.slice(0, MAX).map(function (x) { return linha(x, hoje); }).join('\n') + (l.length > MAX ? '\n- … e mais ' + (l.length - MAX) : ''); }

  function compromissos(s, c) {
    var m, l;
    // atrasados e pendentes
    if (/^(?:(?:o que|quais|tem|tenho|ha)\b.*\b)?(?:atrasad[oa]s?|vencid[oa]s?)\b.*$/.test(s) && /\b(?:agenda|compromissos?|anotac\w+|atrasad\w+|prazos?)\b/.test(s) && !CONTA.test(s) || s === 'o que esta atrasado') {
      if (c.dias === null) return BLOQUEADA;
      l = lista(c.dias).filter(function (x) { return x.k < c.hoje && !x.e.done; });
      return l.length ? bloco('Atrasados na agenda', l, c.hoje) : 'Nada atrasado na agenda.';
    }
    // "quais meus prazos", "próxima visita", "quando é a próxima reunião"
    m = /^(?:(?:quando|que dia) (?:e |sera |vai ser )?|quais (?:sao )?|qual (?:e )?|tenho |tem |ha )?(?:(?:a|o|as|os) )?(?:(?:meu|minha|meus|minhas) )?(proxim[oa]s? )?(visitas?|reuniao|reunioes|atendimentos?|grupos?|prazos?)(?: (?:marcad|agendad)[oa]s?)?(?: (?:que )?(?:eu )?tenho)?$/.exec(s);
    if (m) {
      if (c.dias === null) return BLOQUEADA;
      var tipo = TIPOS[m[2]];
      l = lista(c.dias).filter(function (x) { return x.k >= c.hoje && !x.e.done && (x.e.cat === tipo || norm(x.e.text).indexOf(tipo) >= 0); });
      if (!l.length) return 'Não achei ' + NOME_TIPO[tipo] + ' pendente daqui para frente na agenda.';
      var um = !/s$|oes$/.test(m[2]) && (m[1] || /^(?:quando|que dia)/.test(s));
      return um ? '**Próximo compromisso de ' + NOME_TIPO[tipo] + '**\n\n' + linha(l[0], c.hoje) : bloco('Na agenda: ' + NOME_TIPO[tipo], l, c.hoje);
    }
    // "quando é a reunião com a escola", "que dia marquei o dentista": procura as palavras nas anotações; sem achar, deixa a pergunta seguir
    m = /^(?:quando|que dia|que horas?|a que horas?) (?:e |eh |sera |vai ser |esta |ficou |eu )?(?:(?:que )?(?:marquei|agendei|anotei|tenho) )?(.+)$/.exec(s);
    if (m) {
      var pal = m[1].split(/[^a-z0-9]+/).filter(function (p) { return p && !VAZIAS.test(p); });
      var pessoal = /\b(?:marquei|agendei|anotei|tenho|meu|minha|na agenda|reuniao|visita|atendimento|consulta|grupo|audiencia|aniversario)\b/.test(s);
      if (!pal.length || (CONTA.test(s) && !/\b(?:marquei|agendei|na agenda)\b/.test(s))) return null;
      pal = pal.filter(function (p) { return !/^(?:agenda|marquei|agendei|anotei)$/.test(p); });
      if (c.dias === null) return pessoal ? BLOQUEADA : null;
      l = lista(c.dias).filter(function (x) { var t = norm(x.e.text); return pal.length && pal.every(function (p) { return t.indexOf(p) >= 0; }); });
      if (!l.length) return null;
      var futuros = l.filter(function (x) { return x.k >= c.hoje && !x.e.done; });
      return bloco('Na agenda', futuros.length ? futuros : l.reverse(), c.hoje);
    }
    return null;
  }

  // ---------------------------------------------------------------- feriados: por nome ("quando é o Natal?"), o próximo facultativo e os de um mês
  function folgas(c) {
    var DU = root.PaulusDiasUteis, a = +c.hoje.slice(0, 4);
    return DU ? DU.feriados(a).concat(DU.feriados(a + 1)) : [];
  }
  function linhaFolga(f, hoje) { return '- ' + br(f.k) + ' — ' + f.nome + (f.tipo === 'facultativo' && f.nome !== 'Ponto facultativo' ? ' (ponto facultativo)' : '') + ' · ' + falta(f.k, hoje); }
  function feriado(s, c) {
    var todas = folgas(c), l, mes;
    if (!todas.length) return null;
    var pn = /\bferiado (?:de|do|da) (.+)$/.exec(s);
    if (pn && pn[1].length >= 4) {
      l = todas.filter(function (f) { return f.k >= c.hoje && (' ' + norm(f.nome) + ' ').indexOf(' ' + pn[1]) >= 0; });
      if (l.length) return '**' + l[0].nome + ': ' + br(l[0].k) + '** (' + falta(l[0].k, c.hoje) + ').';
    }
    if (/\b(?:feriados?|pontos? facultativos?|folgas?)\b/.test(s)) {
      var soFac = /facultativo/.test(s) && !/feriado/.test(s);
      if (soFac) todas = todas.filter(function (f) { return f.tipo === 'facultativo'; });
      mes = mesDe(s, c.hoje);
      if (mes) {
        l = todas.filter(function (f) { return f.k.indexOf(prefixo(mes)) === 0; });
        return l.length ? '**' + (soFac ? 'Pontos facultativos' : 'Feriados e pontos facultativos') + ' de ' + nomeMes(mes) + '**\n\n' + l.map(function (f) { return linhaFolga(f, c.hoje); }).join('\n') : 'Nenhum ' + (soFac ? 'ponto facultativo' : 'feriado nem ponto facultativo') + ' em ' + nomeMes(mes) + '.';
      }
      if (soFac && /\bproxim/.test(s)) {
        l = todas.filter(function (f) { return f.k >= c.hoje; });
        return l.length ? '**Próximo ponto facultativo**\n\n' + linhaFolga(l[0], c.hoje) : null;
      }
      return null;   // o resto ("próximos feriados", "feriados de 2027") é dos Dias úteis
    }
    var m = /^(?:(?:quando|que dia) (?:e |sera |cai |vai ser )?(?:o |a )?|(?:quantos dias )?(?:faltam?|falta quanto) (?:para|pra|ate) (?:o |a )?|quanto (?:tempo )?falta (?:para|pra|ate) (?:o |a )?)(.+?)(?: e quando| cai quando)?$/.exec(s) || /^(.+?) (?:e|cai) quando$/.exec(s);
    if (!m) return null;
    var nome = m[1].replace(/^(?:o|a) /, '').replace(/ (?:este|esse) ano$/, '').trim();
    if (nome.length < 4) return null;
    l = todas.filter(function (f) { return f.k >= c.hoje && (' ' + norm(f.nome) + ' ').indexOf(' ' + nome) >= 0 && f.nome !== 'Ponto facultativo'; });
    return l.length ? '**' + l[0].nome + ': ' + br(l[0].k) + '** (' + falta(l[0].k, c.hoje) + ').' : null;
  }

  // ---------------------------------------------------------------- um dia ou período: agenda, tarefas com data, contas, lembretes e calendário
  function somaDias(k, n) { var d = data(k); d.setDate(d.getDate() + n); return chave(d); }
  function periodoDe(s, c) {
    var B = root.PaulusBuscaGlobal, d = data(c.hoje).getDay(), h = data(c.hoje);
    if (/\b(?:fim de semana|final de semana|fds)\b/.test(s)) { var sab = d === 0 ? c.hoje : somaDias(c.hoje, 6 - d); return { de: sab, ate: d === 0 ? c.hoje : somaDias(sab, 1), rotulo: 'o fim de semana' }; }
    if (/\bda semana\b/.test(s) && !/\bfim de semana\b/.test(s)) return { de: c.hoje, ate: somaDias(c.hoje, 6), rotulo: 'os próximos 7 dias' };
    var per = B ? B.periodo('compromissos ' + s, c.hoje) : null;
    // contando ("quantas visitas este mês"), o mês e a semana valem inteiros, com o que já passou
    if (/\bquant[oa]s\b/.test(s) && /\b(?:este|esse|neste|nesse|no) mes\b/.test(s)) return { de: c.hoje.slice(0, 8) + '01', ate: chave(new Date(h.getFullYear(), h.getMonth() + 1, 0, 12)), rotulo: 'este mês' };
    if (/\bquant[oa]s\b/.test(s) && /\b(?:esta|essa|nesta|nessa|na) semana\b/.test(s)) { var seg = somaDias(c.hoje, -((d + 6) % 7)); return { de: seg, ate: somaDias(seg, 6), rotulo: 'esta semana' }; }
    return per;
  }
  function turnoDe(s) {
    if (/\b(?:de|pela|na|a) manha\b|\bmanha cedo\b/.test(s)) return { nome: 'de manhã', de: '00:00', ate: '11:59' };
    if (/\b(?:a|de|pela|na) tarde\b/.test(s)) return { nome: 'à tarde', de: '12:00', ate: '17:59' };
    if (/\b(?:a|de|pela|na) noite\b/.test(s)) return { nome: 'à noite', de: '18:00', ate: '23:59' };
    return null;
  }
  function itensDoPeriodo(per, c) {
    var out = [], k, meses = {};
    function add(k2, hora, txt, extra) { out.push({ k: k2, hora: hora || '', txt: txt, cat: (extra && extra.cat) || '', tipo: (extra && extra.tipo) || 'agenda', feito: !!(extra && extra.feito) }); }
    for (k = per.de; k <= per.ate; k = somaDias(k, 1)) {
      ((c.dias && c.dias[k]) || []).forEach(function (e) { add(k, e.time, e.text, { cat: e.cat, feito: e.done }); });
      var cal = doDia(k, c);
      cal.forEach(function (t) { if (!/facultativo/i.test(t) || !root.PaulusDiasUteis) add(k, '', t, { tipo: 'calendario' }); });
      folgas(c).forEach(function (f) { if (f.k === k) add(k, '', (f.tipo === 'facultativo' ? 'Ponto facultativo' + (f.nome !== 'Ponto facultativo' ? ': ' + f.nome : '') : 'Feriado: ' + f.nome), { tipo: 'calendario' }); });
      meses[k.slice(0, 7)] = 1;
    }
    function dentro(x) { return x >= per.de && x <= per.ate; }
    (c.tarefas || []).forEach(function (t) { if (t.lista === 'tarefas' && t.data && dentro(t.data)) add(t.data, t.hora, t.texto, { tipo: 'tarefa', feito: t.feito }); });
    (c.lembretes || []).forEach(function (l) { var d = new Date(l.quando); if (!isNaN(d) && dentro(chave(d))) add(chave(d), pad(d.getHours()) + ':' + pad(d.getMinutes()), l.texto, { tipo: 'lembrete' }); });
    if (c.contasDoMes) Object.keys(meses).forEach(function (ym) {
      (c.contasDoMes(ym) || []).forEach(function (x) { var v = chave(x.venc); if (dentro(v) && x.status !== 'paga') add(v, '', ((x.conta && x.conta.nome) || x.nome) + ' vence', { tipo: 'conta' }); });
    });
    return out.sort(function (a, b) { return a.k < b.k ? -1 : a.k > b.k ? 1 : (a.hora || '99') < (b.hora || '99') ? -1 : (a.hora || '99') > (b.hora || '99') ? 1 : 0; });
  }
  var PREFIXO = { tarefa: 'tarefa: ', lembrete: 'lembrete: ', conta: 'conta: ' };
  function montar(titulo, itens, hoje) {
    var out = ['**' + titulo + '**'], ult = '', bloco2 = [], n = 0;
    function fecha() { if (bloco2.length) out.push('**' + br(ult) + (ult === hoje ? ' (hoje)' : '') + '**\n' + bloco2.join('\n')); bloco2 = []; }
    itens.some(function (i) {
      if (n >= 30) return true;
      if (i.k !== ult) { fecha(); ult = i.k; }
      bloco2.push('- ' + (i.hora ? i.hora + ' — ' : '') + (i.feito ? '✓ ' : '') + (PREFIXO[i.tipo] || '') + i.txt); n++;
      return false;
    });
    fecha();
    if (itens.length > n) out.push('… e mais ' + (itens.length - n) + '. Abra a Agenda para ver tudo.');
    return out.join('\n\n');
  }
  var SOBRE = /\b(?:agenda|compromissos?|programacao|visitas?|reuniao|reunioes|atendimentos?|grupos?|prazos?|o que (?:eu )?(?:tenho|tem|ha|marquei|agendei|vou fazer)|(?:tenho|tem) (?:alguma coisa|algo|algum|alguma|nada)|(?:estou|to|fico|sou) (?:livre|disponivel|ocupado)|(?:tenho|ha|tem) (?:horario|vaga|tempo)|feriado|facultativo)\b/;
  // Só pergunta sobre a própria agenda: "como conduzir um grupo amanhã?" ou "roteiro para a visita de segunda" são para a IA.
  var FORMA = /^(?:(?:quais|que|qual) (?:(?:sao|e) )?(?:(?:os|as|a|o) )?(?:(?:meus?|minhas?) )?(?:compromissos?|agenda|programacao|visitas?|reuniao|reunioes|atendimentos?|grupos?|prazos?)\b|(?:(?:meus?|minhas?) )?(?:compromissos?|agenda|programacao|visitas?|reuniao|reunioes|atendimentos?|grupos?|prazos?)\b|o que (?:eu )?(?:tenho|tem|ha|marquei|agendei|vou fazer)\b|(?:eu )?(?:tenho|tem|ha|estou|to|fico|sou)\b|quant[oa]s\b|dia \d)|\b(?:e|eh|sera) (?:um )?(?:feriado|ponto facultativo)$/;
  var OUTRO_ASSUNTO = /\b(?:como|devo|deve|se o|se a|caso|ajud\w*|escrev\w*|redig\w*|roteiro|modelo|ideias?|sugest\w*|orient\w*|encaminh\w*|relatorio)\b/;
  function porData(s, c) {
    if (!SOBRE.test(s) || !FORMA.test(s) || OUTRO_ASSUNTO.test(s) || s.split(' ').length > 10 || /\b(?:dias? uteis|conta|contas|boletos?|despesas?|pagar)\b/.test(s)) return null;
    // "o que tenho hoje/amanhã/esta semana" já tem resposta própria (Meu dia), com as anotações e compras
    if (/^o que (?:eu )?(?:tenho|tem|preciso fazer|falta fazer) (?:(?:para|pra|que) )?(?:fazer )?(?:hoje|amanha|(?:esta|essa|nesta|nessa|na) semana)$/.test(s)) return null;
    var per = periodoDe(s, c);
    if (!per || per.proximo) return null;
    var livre = /\b(?:livre|disponivel|ocupado|horario|vaga)\b/.test(s), turno = turnoDe(s), tipo = '', m = /\b(visitas?|reuniao|reunioes|atendimentos?|grupos?|prazos?)\b/.exec(s);
    var ehFolga = /\b(?:feriado|facultativo)\b/.test(s);
    var itens = itensDoPeriodo(per, c);
    if (ehFolga) {
      var f = itens.filter(function (i) { return i.tipo === 'calendario' && /^(?:Feriado|Ponto facultativo)/.test(i.txt); });
      return f.length ? montar('Sim: ' + per.rotulo, f, c.hoje) : 'Não: ' + per.rotulo + ' não tem feriado nem ponto facultativo no calendário.';
    }
    if (m) { tipo = TIPOS[m[1]]; itens = itens.filter(function (i) { return (i.tipo === 'agenda' || i.tipo === 'tarefa') && (i.cat === tipo || norm(i.txt).indexOf(tipo) >= 0); }); }
    if (turno) itens = itens.filter(function (i) { return i.tipo !== 'calendario' && i.tipo !== 'conta' && (!i.hora || (i.hora >= turno.de && i.hora <= turno.ate)); });
    var quando = per.rotulo + (turno ? ', ' + turno.nome : ''), aviso = c.dias === null ? '\n\n' + BLOQUEADA : '';
    if (livre) {
      var ocupa = itens.filter(function (i) { return (i.tipo === 'agenda' || i.tipo === 'tarefa' || i.tipo === 'lembrete') && !i.feito; });
      var folga = itens.filter(function (i) { return i.tipo === 'calendario' && /^(?:Feriado|Ponto facultativo)/.test(i.txt); });
      var obs = folga.length ? '\n\nObs.: ' + folga.map(function (i) { return br(i.k) + ', ' + i.txt; }).join('; ') + '.' : '';
      if (c.dias === null) return BLOQUEADA;
      return ocupa.length ? montar('Você já tem ' + ocupa.length + (ocupa.length === 1 ? ' item' : ' itens') + ' para ' + quando, ocupa, c.hoje) + obs : 'Não há nada marcado para ' + quando + '.' + obs;
    }
    if (/\bquant[oa]s\b/.test(s)) {
      var cont = itens.filter(function (i) { return i.tipo === 'agenda' || i.tipo === 'tarefa'; }), feitos = cont.filter(function (i) { return i.feito; }).length;
      var nome = tipo ? NOME_TIPO[tipo] : 'compromisso';
      if (c.dias === null) return BLOQUEADA;
      var total = cont.length + ' (' + nome + ', ' + quando + ')' + (feitos ? ', ' + (feitos === 1 ? feitos + ' concluído' : feitos + ' concluídos') : '');
      return cont.length ? montar('Total: ' + total, cont, c.hoje) : 'Nenhum registro de ' + nome + ' para ' + quando + '.';
    }
    var vencidos = tipo === 'prazo' && c.dias ? lista(c.dias).filter(function (x) { return x.k < c.hoje && x.k < per.de && !x.e.done && x.e.cat === 'prazo'; }) : [];
    return (itens.length ? montar('Agenda: ' + quando, itens, c.hoje) : 'Não há ' + (tipo ? NOME_TIPO[tipo] + (tipo === 'visita' || tipo === 'reuniao' ? ' marcada' : ' marcado') : 'nada marcado') + ' para ' + quando + '.') + (vencidos.length ? '\n\n⚠ ' + bloco('Prazos atrasados', vencidos, c.hoje) : '') + aviso;
  }

  // ---------------------------------------------------------------- próximos, resumo e o último
  function panorama(s, c) {
    var m = /^(?:quando (?:foi|fiz|tive) (?:a |o )?(?:minha |meu )?ultim[oa]|qual (?:foi )?(?:a |o )?(?:minha |meu )?ultim[oa]) (visita|reuniao|atendimento|grupo|prazo|compromisso)$/.exec(s);
    if (m) {
      if (c.dias === null) return BLOQUEADA;
      var tipo = TIPOS[m[1]], ant = lista(c.dias).filter(function (x) { return x.k < c.hoje && (!tipo || x.e.cat === tipo || norm(x.e.text).indexOf(tipo) >= 0); });
      return ant.length ? '**Último registro de ' + (tipo ? NOME_TIPO[tipo] : 'compromisso') + '**\n\n' + linha(ant[ant.length - 1], c.hoje) : 'Não achei registro anterior na agenda.';
    }
    if (/^(?:qual (?:e )?(?:o )?)?(?:meu )?proximo compromisso$/.test(s)) {
      if (c.dias === null) return BLOQUEADA;
      var seus = itensDoPeriodo({ de: c.hoje, ate: somaDias(c.hoje, 120) }, c).filter(function (i) { return (i.tipo === 'agenda' || i.tipo === 'tarefa') && !i.feito; });
      return seus.length ? montar('Próximo compromisso', seus.filter(function (i) { return i.k === seus[0].k; }), c.hoje) : 'Não há compromisso pendente nos próximos 120 dias.';
    }
    if (!/^(?:(?:quais (?:sao )?)?(?:(?:os|meus) )*proximos compromissos|(?:o )?resumo (?:da |de )?(?:minha )?agenda|qual (?:e )?(?:a )?minha agenda|como (?:esta|anda) (?:a )?minha agenda|(?:o que )?(?:tenho|tem) (?:pela|na) frente|minha agenda|meus compromissos)$/.test(s)) return null;
    if (c.dias === null) return BLOQUEADA;
    var prox = itensDoPeriodo({ de: c.hoje, ate: somaDias(c.hoje, 13) }, c), atras = lista(c.dias).filter(function (x) { return x.k < c.hoje && !x.e.done; }).length;
    return (prox.length ? montar('Próximos 14 dias', prox, c.hoje) : 'Nada marcado nos próximos 14 dias.') + (atras ? '\n\n⚠ ' + atras + (atras === 1 ? ' item atrasado' : ' itens atrasados') + ' na agenda (pergunte "o que está atrasado na agenda?").' : '');
  }

  function limpar(frase) {
    return norm(frase).replace(/[?!.,;:]+(?=\s|$)/g, ' ').replace(/º/g, 'o').replace(/\s+/g, ' ').trim()
      .replace(/^(?:(?:oi|ola|ei|paulus|entao|por favor|me (?:diz|diga|fala|fale|informa|informe|mostra|mostre)) )+/, '').replace(/ por favor$/, '');
  }
  function coletar() {
    var A = root.PaulusAgenda, c = { hoje: chave(new Date()), dias: null, oficiais: root.PaulusAgendaDatas, mds: root.ARGO_MDS && root.ARGO_MDS.datas };
    try { if (A && A.dias) c.dias = A.dias(); } catch (e) { /* sem agenda */ }
    try { if (root.PaulusNotas && root.PaulusNotas.itens) c.tarefas = root.PaulusNotas.itens(); } catch (e) { /* sem anotações */ }
    try { if (root.PaulusLembretes && root.PaulusLembretes.lista) c.lembretes = root.PaulusLembretes.lista(); } catch (e) { /* sem lembretes */ }
    var D = root.PaulusDespesas;
    if (D && D.estado && D.itensDoMes) c.contasDoMes = function (ym) { try { return D.itensDoMes(D.estado(), ym, new Date()); } catch (e) { return []; } };
    return c;
  }
  // ---------------------------------------------------------------- pedido para marcar ("marque reunião segunda às 10h com a escola")
  // Só entende e devolve o plano; quem grava é a agenda, depois da confirmação na conversa.
  var DIAS_SEM = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 };
  function dataValida(a, m, d) { var x = new Date(a, m, d, 12); return x.getMonth() === m && x.getDate() === d ? chave(x) : ''; }
  function proximoDia(hoje, d, m, a) {   // dia (e mês, ano) ditos: sem eles, vale a próxima vez que a data acontece
    var h = data(hoje), k, i;
    if (a) return dataValida(a, m, d);
    if (m >= 0) { k = dataValida(h.getFullYear(), m, d); return k && k >= hoje ? k : dataValida(h.getFullYear() + 1, m, d); }
    for (i = 0; i < 12; i++) { k = dataValida(h.getFullYear(), h.getMonth() + i, d); if (i + h.getMonth() > 11) k = dataValida(h.getFullYear() + 1, (h.getMonth() + i) % 12, d); if (k && k >= hoje) return k; }
    return '';
  }
  function diaDoMes(hoje, n) {   // próximo "dia n" do mês (mês curto: o último dia)
    var h = data(hoje), i, k;
    for (i = 0; i < 2; i++) { k = chave(new Date(h.getFullYear(), h.getMonth() + i, Math.min(n, new Date(h.getFullYear(), h.getMonth() + i + 1, 0).getDate()), 12)); if (k >= hoje) return k; }
    return k;
  }
  // Resposta curta a "Para quando?" ou "O que devo escrever?": devolve a frase completa, ou null se a mensagem é outro assunto.
  var SO_DATA = /^(?:(?:para|pra|no|na|em|as|a|o|e|de|da|que vem|proxim[oa]|dia|hoje|amanha|depois|segunda|terca|quarta|quinta|sexta|sabado|domingo|feira|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|meio|meia|manha|tarde|noite|horas?|toda|todo|todas|todos|os|semana|semanas|mes|cada|quinzenal|\d{1,2}(?:h\d{0,2}|:\d{2})?|\d{4}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)(?:[ ,\-]+|[.!]*$))+$/;
  function completar(anterior, falta, resposta) {
    var r = String(resposta || '').trim(), s = norm(r);
    if (!r || /\?\s*$/.test(r)) return null;
    if (falta === 'data') return SO_DATA.test(s) ? anterior + ' ' + r : null;
    if (/^(?:\/|abr|fech|mostr|list|ver |o que|quais|qual|quando|como|quem|onde|quanto|por que|pesquis|busc|apag|remov|cancel|deixa|nao\b|sim\b|ok\b|obrigad|oi\b|ola\b|bom dia|boa (?:tarde|noite)|marqu|marca|agend|anot|escrev|registr|lembr|paguei)/.test(s)) return null;
    return anterior.replace(/[\s:,.\-]+$/, '') + ': ' + r;
  }
  function textoRepeticao(p) {
    var r = p.rec, q = r.type === 'monthly' ? 'todo mês' + (r.day ? ', no dia ' + r.day : '') : r.step === 14 ? 'a cada 15 dias' : 'toda semana (' + SEM[data(p.k).getDay()] + ')';
    var d = p.datas || [];
    return 'Repete ' + q + (d.length ? ': ' + d.length + ' datas, até ' + br(d[d.length - 1]).slice(4) : '') + '.';
  }
  function pedido(frase, hoje) {
    var orig = String(frase || '').normalize('NFC').replace(/\s+/g, ' ').trim(), s = '', i, m;
    for (i = 0; i < orig.length; i++) s += norm(orig.charAt(i)).charAt(0) || ' ';   // mesmo tamanho do original: os recortes valem nos dois
    if (!s || s.length > 2200 || /\?\s*$/.test(s)) return null;
    var pre = '^(?:(?:paulus|por favor|eu|quero|queria|preciso|gostaria de|pode|voce pode)[ ,]+)*';
    // "escreva/anote/registre … na agenda" (ou "na agenda, escreva …"): é anotação, então qualquer texto vale e, sem dia, vai para hoje
    var escrever = new RegExp(pre + '(?:na (?:minha )?agenda[ ,:]+)?(?:escrev(?:a|er|e)|anot(?:a|e|ar)|registr(?:a|e|ar)|coloqu?(?:a|e|ar)|adicion(?:a|e|ar)|inclu(?:a|i|ir)|bot(?:a|e))\\b').exec(s);
    var naAgenda = /\bna (?:minha )?agenda\b/.test(s);
    if (escrever && !naAgenda) escrever = null;
    var ini = escrever || new RegExp(pre + '(agende|agendar|marque|marcar|marca)\\b').exec(s);
    if (!ini || (!escrever && s.length > 200)) return null;
    if (/\blista de compras\b|\bcomo (?:agendar|marcar|anotar|escrever|registrar)\b/.test(s)) return null;
    if (!escrever && /^\S+ (?:como |o |a )?(?:concluid|feit|pag)|\b(?:tarefa|lembrete|compras?|lista)\b/.test(s)) return null;
    hoje = hoje || chave(new Date());
    var cortes = [[0, ini[0].length]], k = '', hora = '';
    function achar(re) { var x = re.exec(s); if (x) cortes.push([x.index, x.index + x[0].length]); return x; }
    achar(/\b(?:na|a) (?:minha )?agenda\b/);
    // repetição (mesmas formas da caixa da Agenda): semanal, a cada 15 dias ou mensal
    var rec = null;
    if ((m = achar(/\b(?:toda|todas as|todo|todos os) (segunda|terca|quarta|quinta|sexta|sabado|domingo)s?(?:[- ]feiras?)?\b/))) { rec = { type: 'weekly', step: 7 }; k = somaDias(hoje, (DIAS_SEM[m[1]] - data(hoje).getDay() + 7) % 7); }
    else if (achar(/\b(?:quinzenal(?:mente)?|a cada (?:2|duas) semanas|a cada (?:15|quinze) dias)\b/)) rec = { type: 'weekly', step: 14 };
    else if (achar(/\b(?:toda semana|todas as semanas|semanalmente)\b/)) rec = { type: 'weekly', step: 7 };
    else if ((m = achar(/\b(?:(?:todo|cada) mes(?: no)? dia|todo dia|todos os dias) (\d{1,2})\b/))) {
      if (+m[1] < 1 || +m[1] > 31) return { erro: 'Essa data não existe. Confira o dia do mês.' };
      rec = { type: 'monthly', day: +m[1] }; k = diaDoMes(hoje, +m[1]);
    } else if (achar(/\b(?:todo mes|todos os meses|mensalmente)\b/)) rec = { type: 'monthly', day: 0 };
    else if (/\b(?:todo dia|todos os dias|diariamente)\b/.test(s)) return { erro: 'Repetição diária não existe na Agenda. Dá para marcar toda semana, a cada 15 dias ou todo mês.' };
    // data (se a repetição já fixou o dia, não procura outro)
    if (k) { /* já definido */ }
    else
    if ((m = achar(/\b(?:(?:para|pra|no|em) )?(?:o )?(?:dia )?(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/))) k = proximoDia(hoje, +m[1], +m[2] - 1, m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : 0);
    else if ((m = achar(/\b(?:(?:para|pra|no|em) )?(?:o )?(?:dia )?(\d{1,2}) de (janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?: de (\d{4}))?\b/))) k = proximoDia(hoje, +m[1], MESES.indexOf(m[2]), m[3] ? +m[3] : 0);
    else if ((m = achar(/\b(?:(?:para|pra|no|em) )?(?:o )?dia (\d{1,2})\b/))) k = proximoDia(hoje, +m[1], -1, 0);
    else if ((m = achar(/\b(?:(?:para|pra) )?(depois de amanha|amanha|hoje)\b/))) k = somaDias(hoje, m[1] === 'hoje' ? 0 : m[1] === 'amanha' ? 1 : 2);
    else if ((m = achar(/\b(?:(?:para|pra|na|no|em) )?(?:a |o )?(?:proxim[oa] )?(segunda|terca|quarta|quinta|sexta|sabado|domingo)(?:[- ]feira)?(?: que vem)?\b/))) k = somaDias(hoje, (DIAS_SEM[m[1]] - data(hoje).getDay() + 7) % 7 || 7);
    // hora
    if ((m = achar(/\b(?:(?:ao|a) )?meio[- ]dia(?: e meia)?\b/))) hora = /meia/.test(m[0]) ? '12:30' : '12:00';
    else if ((m = achar(/\b(?:(?:as|a partir das|para as) )(\d{1,2})(?:(?:h|:)(\d{2})?| horas?)?(?: e meia)?(?: da (manha|tarde|noite))?(?![\w\/])/)) || (m = achar(/\b(\d{1,2})(?:h(\d{2})?|:(\d{2})| horas?)(?: e meia)?(?: da (manha|tarde|noite))?(?![\w\/])/))) {
      var temMin = m.length === 5, h = +m[1], mi = +(m[2] || (temMin ? m[3] : 0) || 0), turno = m[temMin ? 4 : 3];
      if (/ e meia/.test(m[0])) mi = 30;
      if ((turno === 'tarde' || turno === 'noite') && h < 12) h += 12; else if (!turno && h >= 1 && h <= 6) h += 12;   // "às 2" é de tarde; a confirmação mostra a hora
      if (h > 23 || mi > 59) return { erro: 'Não entendi o horário. Escreva, por exemplo, "às 14h30".' };
      hora = pad(h) + ':' + pad(mi);
    }
    var cat = (/\b(visita|reuniao|atendimento|grupo|prazo)\b/.exec(s) || [])[1] || '';
    // sem dizer "agenda", "marca" e "marque" só valem com cara de compromisso
    if (!naAgenda && !rec && !/^agend/.test(ini[1] || '') && !(cat || hora || /\b(?:consulta|audiencia|entrevista|palestra|capacitacao|encontro|visitar)\b/.test(s))) return null;
    var semData = false;
    if (!k && escrever && !/\bdia \d|\d\/\d/.test(s)) { k = hoje; semData = true; }
    if (!k) return /\bdia \d|\d\/\d/.test(s) ? { erro: 'Essa data não existe. Confira o dia e o mês.' } : { erro: 'Para quando? Responda só com o dia, por exemplo: "sexta às 9h".', falta: 'data' };
    var usado = new Array(orig.length), texto = '';
    cortes.forEach(function (c) { for (var j = c[0]; j < c[1]; j++) usado[j] = 1; });
    for (i = 0; i < orig.length; i++) texto += usado[i] ? ' ' : orig.charAt(i);
    texto = texto.replace(/\s+/g, ' ').replace(/^[\s,;:.\-]+|[\s,;:.\-!]+$/g, '')
      .replace(escrever ? /^que\s+/i : /^(?:(?:um|uma|o|a|para|pra|que|de)\s+)+/i, '').replace(/(?:\s+(?:no|na|em|para|pra|às|as|a|de|e))+$/i, '').replace(/^[\s,;:.\-]+|[\s,;:.\-]+$/g, '');
    if (escrever) texto = texto.replace(/^(?:(?:uma|a)\s+)?(?:seguintes?\s+)?(?:anota(?:ção|ções|cao|coes)|notas?)(?![\p{L}])(?:\s*[:,\-]\s*|\s+que\s+|\s+)?/iu, '').replace(/^que\s+/i, '');
    if (!texto && escrever) return { erro: 'O que devo escrever? Responda só com o texto.', falta: 'texto' };
    if (!texto) return { erro: 'O que devo marcar? Responda só com o texto.', falta: 'texto' };
    var p = { k: k, hora: hora, cat: cat, texto: texto.charAt(0).toUpperCase() + texto.slice(1) };
    if (semData) p.semData = true;
    if (rec) p.rec = rec;
    return p;
  }
  // Texto da confirmação, com o que já existe no dia e os avisos (feriado, data passada, mesmo horário).
  function confirmacao(p, ctx) {
    var c = ctx || coletar(), l = ['Marcar na Agenda?', '', '**' + p.texto + '**', br(p.k) + (p.hora ? ' às ' + p.hora : ' (sem hora)') + (p.cat ? ' · ' + NOME_TIPO[p.cat] : '')];
    if (p.rec) l.push(textoRepeticao(p));
    var doDiaDele = ((c.dias && c.dias[p.k]) || []).filter(function (e) { return !e.done; });
    if (p.semData) l.push('', 'Você não disse o dia, então vai para hoje. Para outro dia, toque em Cancelar e repita com a data.');
    if (p.k < c.hoje) l.push('', '⚠ Essa data já passou.');
    folgas(c).forEach(function (f) { if (f.k === p.k) l.push('', '⚠ Nesse dia: ' + (f.tipo === 'facultativo' ? 'ponto facultativo' : 'feriado (' + f.nome + ')') + '.'); });
    if (data(p.k).getDay() % 6 === 0) l.push('', '⚠ É fim de semana.');
    if (p.hora && doDiaDele.some(function (e) { return e.time === p.hora; })) l.push('', '⚠ Já há compromisso nesse mesmo horário.');
    if (doDiaDele.length) l.push('', 'Já marcado nesse dia:', doDiaDele.slice(0, 6).map(function (e) { return '- ' + (e.time ? e.time + ' — ' : '') + e.text; }).join('\n'));
    return l.join('\n');
  }

  // Pedido para anotar, marcar, apagar ou pagar não é pergunta: segue para quem grava.
  var COMANDO = /^(?:escrev[ae]|registr[ae]|anot[ae]|agende|marque|marca|lembre|me lembr[ae]|adicion[ae]|coloqu?[ae]|inclu[ai]|cri[ae]|apagu?[ea]|remov[ae]|exclu[ai]|conclu[ai]|adi[ae]|reagende|risqu?[ae]|paguei|desfaz\w*)\b/;
  var seguindo = 0;   // hora da última resposta daqui: "e amanhã?" só vale logo depois dela
  function decidir(s, c) {
    var t;
    t = mds(s, c); if (t) return { rot: 'AGENDA · MDS', texto: t };
    t = pagamento(s, c); if (t) return { rot: 'AGENDA · PAGAMENTO', texto: t };
    t = feriado(s, c); if (t) return { rot: 'AGENDA · FERIADOS', texto: t };
    t = mesInteiro(s, c) || panorama(s, c) || porData(s, c) || compromissos(s, c);
    return t ? { rot: 'AGENDA', texto: t } : null;
  }
  function responder(frase, ctx) {
    var s = limpar(frase), r = null, m, agora = Date.now();
    if (s && s.length <= 140 && !COMANDO.test(s) && !/\b(?:o que e|o que sao|como funciona|explique|como fazer|como preencher)\b/.test(s)) {
      m = /^e (?:(?:na|no|para|pra|de) )?((?:hoje|amanha|depois de amanha|segunda|terca|quarta|quinta|sexta|sabado|domingo|(?:a )?semana que vem|(?:a )?proxima semana|no fim de semana|fim de semana|(?:o )?mes que vem|dia \d{1,2}(?:\/\d{1,2})?)(?: feira)?(?: (?:de|a) (?:manha|tarde|noite))?)$/.exec(s);
      if (m) s = agora - seguindo < 180000 ? 'compromissos ' + (/semana|mes/.test(m[1]) ? 'na ' : '') + m[1] : '';
      if (s) r = decidir(s, ctx || coletar());
    }
    seguindo = r ? agora : 0;
    return r;
  }

  root.PaulusAgendaChat = { responder: responder, doDia: doDia, pedido: pedido, completar: completar, confirmacao: confirmacao };
})(typeof window !== 'undefined' ? window : globalThis);

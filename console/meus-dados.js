/* Paulus — perguntas sobre os meus dados em fala do dia a dia: contas a pagar, valor e vencimento, tarefas, compras, o dia e resumo geral.
 * Só lê; não grava, não usa IA nem o Worker. Roda antes das anotações no chat, por isso só aceita perguntas, nunca comandos.
 * interpretar(texto, deps, agora) devolve null (não é comigo) ou { rot, texto: Promise }. ES5 de propósito. */
(function (raiz) {
  'use strict';
  function limpo(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[?!.,;:]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function z(n) { return (n < 10 ? '0' : '') + n; }
  function chave(d) { return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); }
  function br(d) { return z(d.getDate()) + '/' + z(d.getMonth() + 1) + '/' + d.getFullYear(); }
  function rs(v) { return 'R$ ' + (+v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }

  // tira chamamento e cortesia do começo e desfaz abreviações: "paulus, por favor me diz o q falta pagar" vira "o que falta pagar"
  function simplificar(s) {
    s = s.replace(/\bq\b/g, 'que').replace(/\bta\b/g, 'esta').replace(/\bto\b/g, 'estou').replace(/\bqts\b/g, 'quantas').replace(/ por favor$/, '');
    return s.replace(/^(?:(?:oi|ola|ei|paulus|entao|ai|por favor|me (?:diz|diga|fala|fale|mostra|mostre)|mostra|mostre) )+/, '');
  }

  var CONTAS = [
    /^quanto (?:eu )?(?:ainda )?(?:devo|estou devendo)(?: (?:este|esse|neste|nesse|no) mes| no total| ao todo)?$/,
    /^(?:eu )?(?:estou devendo|devo) (?:alguma coisa|algo)$/,
    /^(?:o que|quais|quantas|quanto)(?: (?:as |os )?(?:contas|despesas|boletos|pagamentos))?(?: eu)?(?: ainda)? (?:me )?(?:faltam?|restam?|tenho|preciso|devo)(?: que| para| pra| de| a)?(?: ainda)? pagar(?: (?:este|esse|neste|nesse|no) mes| ainda)?$/,
    /^(?:o que|quais|quantas)(?: (?:contas|despesas|boletos))(?: ainda)? (?:faltam?|restam?|estao (?:pendentes|em aberto))(?: (?:este|esse|neste) mes)?$/,
    /^(?:ainda )?(?:falta|tem|tenho) (?:pagar )?(?:alguma |algum )?(?:coisa|conta|despesa|boleto)(?: (?:para |pra |a )?(?:pagar|pendente|em aberto))?$/
  ];
  var PAGAR_HOJE = /^(?:(?:tem|tenho|ha) (?:algo|alguma coisa|alguma conta|conta) (?:para |pra |a )?(?:pagar |vencendo )?|o que (?:eu )?(?:tenho (?:que |para |pra )?pagar|vence) )(hoje|amanha)$/;
  var SEMANA = /^(?:o que (?:eu )?(?:tenho|tem|preciso fazer)(?: (?:para|pra) fazer)? (?:essa|esta|nessa|nesta|na) semana|(?:como (?:esta|e) )?(?:a )?minha semana)$/;
  var AJUDA = /^(?:o que (?:voce )?(?:sabe|consegue|pode) (?:responder|me dizer)|o que (?:eu )?posso (?:te )?perguntar)(?: sobre (?:mim|os meus dados|o app))?$/;
  var TEXTO_AJUDA = 'Pergunte sobre os seus dados, por exemplo:\n• quantas parcelas faltam pagar do apartamento?\n• o que ainda tenho que pagar?\n• quando vence o aluguel?\n• quais tarefas tenho?\n• quais lembretes tenho?\n• o que tenho hoje, amanhã ou esta semana?\n• o que preciso comprar?\n• resumo geral';
  var TAREFAS = /^(?:(?:tem (?:alguma )?tarefa (?:para|pra) mim)|(?:quais|que|quantas)(?: sao)?(?: (?:as )?(?:minhas )?)? ?(?:tarefas|pendencias)(?: (?:eu )?(?:tenho|estao pendentes|faltam))?(?: pendentes| para fazer)?|(?:eu )?tenho (?:alguma )?(?:tarefa|pendencia)s?(?: pendente| para fazer)?|(?:quais sao )?(?:as )?minhas (?:tarefas|pendencias)|o que (?:eu )?(?:tenho|preciso|falta) (?:para |pra |que )?fazer)$/;
  var DIA = /^o que (?:eu )?(?:tenho|tem|falta fazer|preciso fazer) (?:(?:para |pra |que )?(?:fazer )?)?(hoje|amanha)$/;
  var LEMBRETES = /^(?:(?:quais|que|quantos)(?: sao)?(?: os)?(?: meus)? lembretes(?: (?:eu )?tenho)?|(?:eu )?tenho (?:algum )?lembretes?|(?:quais sao )?(?:os )?meus lembretes)$/;
  var COMPRAS = /^(?:o que (?:eu )?(?:tenho|tem|esta) na (?:minha )?lista(?: de compras)?|o que (?:eu )?(?:preciso|falta) comprar)$/;
  var RESUMO = /^(?:(?:me )?(?:da|de|faca|mostra|mostre) )?(?:um )?resumo(?: geral| de tudo| do app)$|^como (?:eu )?estou(?: hoje)?$/;
  var UMA = /^(?:(?:quando|que dia) (?:que )?vence|qual (?:e )?(?:o )?(?:valor|vencimento)|quanto (?:e|esta|custa|ficou)) (?:(?:a|o|da|do|de) )?(?:(?:conta|despesa) (?:de |da |do )?)?(.+)$/;
  var SINONIMOS = { luz: 'energia', wifi: 'internet', celular: 'tim', telefone: 'tim' };

  function contas(d) { return (d.despesas && d.despesas.chat && d.despesas.chat('quais contas faltam pagar?')) || 'Não consegui ler as Despesas.'; }
  function anotadas(d, lista, filtro) {
    if (!d.notas) return Promise.resolve('Não consegui ler as Anotações.');
    var c = { acao: 'ver', lista: lista }; if (filtro) c.filtro = filtro;
    return d.notas.executar(c).then(null, function () { return 'Não consegui ler as Anotações.'; });
  }
  function nomeConta(x) { return (x.conta && x.conta.nome) || x.nome || ''; }   // os itens das Despesas trazem o nome em x.conta
  function agenda(d, hoje, dias) {
    var A = d.agenda, L = [], i, dt;
    if (!A || !A.pendencias || (A.dias && A.dias() === null)) return 'Agenda: está bloqueada. Abra a Agenda e informe a senha para eu ver os compromissos.';
    for (i = 0; i < dias.n; i++) {
      dt = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + dias.de + i);
      A.pendencias(chave(dt)).forEach(function (e) { L.push('• ' + br(dt) + (e.hora ? ' ' + e.hora : '') + ' · ' + e.texto); });
    }
    return L.length ? 'Agenda, em aberto (' + L.length + '):\n' + L.slice(0, 20).join('\n') + (L.length > 20 ? '\n… e mais ' + (L.length - 20) + '.' : '') : 'Agenda: nada em aberto ' + dias.rotulo + '.';
  }
  function lembretes(d) {
    var l = d.lembretes && d.lembretes.lista();
    if (!l) return 'Não consegui ler os Lembretes.';
    if (!l.length) return 'Não há lembretes marcados.';
    return 'Lembretes (' + l.length + '):\n' + l.slice().sort(function (a, b) { return a.quando - b.quando; }).map(function (x) { var q = new Date(x.quando); return '• ' + br(q) + ' ' + z(q.getHours()) + ':' + z(q.getMinutes()) + ' · ' + x.texto; }).join('\n');
  }
  function juntar(partes) { return Promise.all(partes).then(function (p) { return p.filter(Boolean).join('\n\n'); }); }

  function doDia(d, hoje, soma) {
    var dt = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + soma), k = chave(dt), rot = soma ? 'amanhã' : 'hoje', D = d.despesas, extra = [];
    try {
      D.itensDoMes(D.estado(), k.slice(0, 7), hoje).forEach(function (x) { if (x.status !== 'paga' && chave(x.venc) === k) extra.push('• Conta que vence ' + rot + ': ' + nomeConta(x) + (x.previsto > 0 ? ' (' + rs(x.previsto) + ')' : '')); });
    } catch (e) { extra.push('Não consegui ler as Despesas.'); }
    if (raiz.PaulusAgendaChat) raiz.PaulusAgendaChat.doDia(k).forEach(function (t) { extra.push('• Calendário: ' + t); });
    if (d.lembretes) d.lembretes.lista().forEach(function (l) { if (chave(new Date(l.quando)) === k) extra.push('• Lembrete: ' + l.texto); });
    return juntar([agenda(d, hoje, { de: soma, n: 1, rotulo: rot }), extra.join('\n'), anotadas(d, 'tarefas', { tipo: soma ? 'data' : 'hoje', data: k })]);
  }

  function umaConta(d, nome, hoje) {
    var D = d.despesas, itens;
    nome = nome.replace(/^(?:a|o) /, ''); nome = SINONIMOS[nome] || nome;
    try { itens = D.itensDoMes(D.estado(), chave(hoje).slice(0, 7), hoje); } catch (e) { return null; }
    // nome inteiro, uma palavra dele ("Conta de energia") ou o identificador da conta; duas candidatas = não adivinha
    var achadas = itens.filter(function (i) { return limpo(nomeConta(i)) === nome; });
    if (!achadas.length) achadas = itens.filter(function (i) { return (' ' + limpo(nomeConta(i)) + ' ').indexOf(' ' + nome + ' ') >= 0 || i.id === nome || (nome === 'energia' && i.id === 'ambar'); });
    if (achadas.length !== 1) return null;
    var x = achadas[0];
    return nomeConta(x) + ': vence em ' + br(x.venc) + (x.previsto > 0 ? ', ' + rs(x.previsto) : ', valor ainda não informado') + (x.status === 'paga' ? ' (paga).' : x.status === 'atrasada' ? ' (atrasada).' : ' (a pagar).');
  }

  function interpretar(texto, d, agora) {
    var s = simplificar(limpo(texto)), m, t, hoje = agora || new Date();
    if (!s || s.length > 120) return null;
    d = d || {};
    function r(rot, v) { return { rot: rot, texto: Promise.resolve(v) }; }
    if (CONTAS.some(function (re) { return re.test(s); })) return r('DESPESAS', contas(d));
    if (AJUDA.test(s)) return r('AJUDA', TEXTO_AJUDA);
    if ((m = PAGAR_HOJE.exec(s))) return r('MEU DIA', doDia(d, hoje, m[1] === 'amanha' ? 1 : 0));
    if (SEMANA.test(s)) return r('MINHA SEMANA', juntar([agenda(d, hoje, { de: 0, n: 7, rotulo: 'nos próximos 7 dias' }), d.despesas && d.despesas.chat('o que vence esta semana?'), anotadas(d, 'tarefas'), lembretes(d)]));
    if ((m = DIA.exec(s))) return r('MEU DIA', doDia(d, hoje, m[1] === 'amanha' ? 1 : 0));
    if (TAREFAS.test(s)) return r('TAREFAS', juntar([anotadas(d, 'tarefas'), agenda(d, hoje, { de: 0, n: 30, rotulo: 'nos próximos 30 dias' })]));
    if (/^(?:meus )?lembretes$/.test(s)) return r('LEMBRETES', lembretes(d));
    if (LEMBRETES.test(s)) return r('LEMBRETES', lembretes(d));
    if (COMPRAS.test(s)) return r('COMPRAS', anotadas(d, 'compras'));
    if (RESUMO.test(s)) return r('RESUMO', juntar([contas(d), anotadas(d, 'tarefas'), agenda(d, hoje, { de: 0, n: 7, rotulo: 'nos próximos 7 dias' }), lembretes(d)]));
    if ((m = UMA.exec(s)) && (t = umaConta(d, m[1], hoje))) return r('DESPESAS', t);
    return null;
  }
  raiz.PaulusMeusDados = { interpretar: interpretar };
})(typeof window !== 'undefined' ? window : globalThis);

// Anotações do Paulus (lista de compras e lembretes), salvas no Firestore da própria pessoa.
// O navegador fala DIRETO com o Firebase (API REST) usando o token do login; nada passa pelo Worker nem pela IA.
// Caminho: paulus_notas/{uid}/itens/{id}. Regra de segurança: veja docs/NOTAS.md.
(function () {
  'use strict';
  var FS = 'https://firestore.googleapis.com/v1/projects/';
  var cfg = {}, itens = [], carregado = false, carregando = null, ultimaCarga = 0, emVoo = 0, painel = null, P = {}, aberto = false, lista = 'tarefas', filtro = 'todas', busca = '', linhas = new Map(), agendado = false, ultimoNovo = null, focoAntes = null, avisoPendencias = null, avisoDispensado = false, assinaturaAviso = '', listaAvisoDestino = 'tarefas', histMarcado = false, ultimoDeslize = 0, cabecas = new Map(), tic = 0, dia = '', etq = '', concAberto = false;

  // ---------------------------------------------------------------- texto
  // troca letras acentuadas por letras simples SEM mudar o tamanho do texto (os índices continuam valendo)
  function simples(t) { return String(t).toLowerCase().replace(/[áàâãä]/g, 'a').replace(/[éèêë]/g, 'e').replace(/[íìîï]/g, 'i').replace(/[óòôõö]/g, 'o').replace(/[úùûü]/g, 'u').replace(/ç/g, 'c'); }
  function maiuscula(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function separar(t, soPontoVirgula) {   // soPontoVirgula: tarefas do painel não se partem em "," nem em " e "
    return String(t).split(soPontoVirgula ? /\s*(?:;|\n)\s*/ : /\s*(?:,|;|\n|\s+e\s+)\s*/i).map(function (s) { return s.replace(/^[\s.\-–•]+|[\s.]+$/g, ''); }).filter(function (s) { return s && s.length <= 120; }).slice(0, 30).map(maiuscula);
  }
  var FIM_LISTA = /\s+(?:n[ao]|em|para a|pra|para|a|da)\s+(?:minha\s+|nossa\s+)?(?:lista(?:\s+de\s+compras)?|anotacoes|compras|agenda|tarefas)\s*$/;
  var CONTEXTO = /\b(lista|anotac|compras|mercado|supermercado|agenda|tarefas?)\b/;

  // etiquetas: "#cras #anona" → 'cras anona' (até 3, minúsculas, com acento, sem repetir)
  function normalizarTags(t) {
    var vistos = Object.create(null), out = [];
    String(t || '').toLowerCase().split(/[\s,;#]+/).forEach(function (x) { if (/^[a-zà-ú][a-zà-ú0-9_-]{1,19}$/.test(x) && !vistos[x] && out.length < 3) { vistos[x] = 1; out.push(x); } });
    return out.join(' ');
  }
  function temTag(it, t) { return !!t && (' ' + simples(it.etiquetas || '') + ' ').indexOf(' ' + simples(t) + ' ') >= 0; }
  function limparDetalhes(t) { return String(t || '').replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').trim().slice(0, 300); }

  // ---------------------------------------------------------------- datas, prazos e repetição (tudo no aparelho, sem IA)
  var relogio = null;   // os testes trocam o relógio
  function agora() { return relogio ? relogio() : new Date(); }
  function dia0(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function somar(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function ds(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function hm(d) { return p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function pd(t) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
  function ultimoDia(a, m) { return new Date(a, m + 1, 0).getDate(); }
  function difDias(a, b) { return Math.round((dia0(a) - dia0(b)) / 86400000); }
  var DIA_ROT = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'], DIA_CURTO = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  var NOME_DIA = 'domingo|segunda|terca|quarta|quinta|sexta|sabado', DIA_NUM = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 };
  var NOME_MES = 'janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro';
  var DIAW = '(?:' + NOME_DIA + ')(?:-feira)?s?';
  function proxDiaSemana(hoje, dow, incluirHoje) { var n = (dow - hoje.getDay() + 7) % 7; return somar(hoje, n === 0 && !incluirHoje ? 7 : n); }
  function proxDiaMes(hoje, dia) {   // próxima data (hoje inclusive) em que cai o dia N; pula meses sem esse dia
    for (var k = 0; k < 14; k++) {
      var m = hoje.getMonth() + k, a = hoje.getFullYear() + Math.floor(m / 12); m = m % 12;
      if (dia > ultimoDia(a, m)) continue;
      var d = new Date(a, m, dia); if (d >= hoje) return d;
    }
    return null;
  }
  function numDia(nome) { return DIA_NUM[(nome.match(new RegExp(NOME_DIA)) || ['domingo'])[0]]; }

  function repeteValido(r) { return /^(?:diaria|semanal|mensal|anual|uteis|cada:\d{1,3}|sem:[0-6](?:,[0-6])*)$/.test(r || ''); }
  function rotuloRepete(r) {
    if (r === 'diaria') return 'todo dia'; if (r === 'semanal') return 'toda semana'; if (r === 'mensal') return 'todo mês'; if (r === 'anual') return 'todo ano'; if (r === 'uteis') return 'dias úteis';
    var m = /^cada:(\d+)$/.exec(r || '');
    if (m) { var n = +m[1]; return n === 1 ? 'todo dia' : n === 7 ? 'toda semana' : n % 7 === 0 ? 'a cada ' + n / 7 + ' semanas' : 'a cada ' + n + ' dias'; }
    if ((m = /^sem:([\d,]+)$/.exec(r || ''))) {
      var ds2 = m[1].split(',').map(Number), nn = ds2.map(function (x) { return DIA_ROT[x]; });
      return nn.length === 1 ? (ds2[0] === 0 || ds2[0] === 6 ? 'todo ' : 'toda ') + nn[0] : 'toda ' + nn.slice(0, -1).join(', ') + ' e ' + nn[nn.length - 1];
    }
    return '';
  }
  // próxima data de uma tarefa que se repete: sempre depois de "hoje" (tarefa atrasada não gera uma fila de datas passadas)
  function proximaData(repete, de, hoje) {
    var diaFixo = (de || hoje).getDate();   // mensal/anual mantêm o dia original (31/jan → 28/fev → 31/mar)
    function mesesFixo(d, n) { var m = d.getMonth() + n, a = d.getFullYear() + Math.floor(m / 12); m = ((m % 12) + 12) % 12; return new Date(a, m, Math.min(diaFixo, ultimoDia(a, m))); }
    function passo(d) {
      if (repete === 'diaria') return somar(d, 1);
      if (repete === 'semanal') return somar(d, 7);
      if (repete === 'mensal') return mesesFixo(d, 1);
      if (repete === 'anual') return mesesFixo(d, 12);
      if (repete === 'uteis') { var x = somar(d, 1); while (x.getDay() === 0 || x.getDay() === 6) x = somar(x, 1); return x; }
      var m = /^cada:(\d+)$/.exec(repete || ''); if (m) return somar(d, Math.max(1, +m[1]));
      if ((m = /^sem:([\d,]+)$/.exec(repete || ''))) { var dias = m[1].split(',').map(Number), y = somar(d, 1); for (var k = 0; k < 7 && dias.indexOf(y.getDay()) < 0; k++) y = somar(y, 1); return y; }
      return somar(d, 1);
    }
    var d = dia0(de || hoje), n = 0;
    do { d = passo(d); n++; } while (d <= hoje && n < 5000);
    return d;
  }
  function primeiraData(rep, hoje, passou) {   // primeira ocorrência de "todo dia às 8h" etc. (se a hora de hoje já passou, começa amanhã)
    for (var i = 0; i < 400; i++) {
      var c = somar(hoje, i);
      if (i === 0 && passou) continue;
      if (rep.indexOf('sem:') === 0 && rep.slice(4).split(',').indexOf(String(c.getDay())) < 0) continue;
      if (rep === 'uteis' && (c.getDay() === 0 || c.getDay() === 6)) continue;
      return c;
    }
    return hoje;
  }
  function prazoTexto(i, hoje) {
    var d = i.data && pd(i.data), t = '';
    if (d) { var n = difDias(d, hoje); t = n === 0 ? 'hoje' : n === 1 ? 'amanhã' : n === -1 ? 'ontem' : DIA_CURTO[d.getDay()] + ' ' + p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + (d.getFullYear() !== hoje.getFullYear() ? '/' + d.getFullYear() : ''); }
    return i.hora ? (t ? t + ' às ' + i.hora : 'às ' + i.hora) : t;
  }
  function atrasada(it, ref) { var h = ds(dia0(ref)); return !it.feito && !!it.data && (it.data < h || (it.data === h && !!it.hora && it.hora < hm(ref))); }
  function cmpTarefa(a, b) {
    var da = a.data || '9999', db = b.data || '9999';
    if (da !== db) return da < db ? -1 : 1;
    var ha = a.hora || '99:99', hb = b.hora || '99:99';
    if (ha !== hb) return ha < hb ? -1 : 1;
    if ((a.prioridade || '') !== (b.prioridade || '')) return a.prioridade === 'alta' ? -1 : 1;
    return a.criado - b.criado;
  }
  var GRUPOS = [['atrasadas', 'Atrasadas'], ['hoje', 'Hoje'], ['amanha', 'Amanhã'], ['semana', 'Esta semana'], ['depois', 'Mais adiante'], ['semdata', 'Sem data']];
  function grupoDe(it, ref) {
    if (!it.data) return 'semdata';
    if (atrasada(it, ref)) return 'atrasadas';
    var n = difDias(pd(it.data), ref);
    return n <= 0 ? 'hoje' : n === 1 ? 'amanha' : n <= 7 ? 'semana' : 'depois';
  }

  // "ligar para a escola amanhã às 14h" → { texto: 'Ligar para a escola', data, hora, repete, prioridade }
  function extrairPrazo(texto, ref) {
    ref = ref || agora();
    var orig = String(texto), s = simples(orig), hoje = dia0(ref), cortes = [], d = null, hr = '', rep = '', alta = '', diaRep = 0, m;
    function usar(re, ok) {   // acha o trecho, anota o corte e apaga o trecho de "s" para os próximos padrões não o reaproveitarem
      var x = re.exec(s); if (!x || (ok && !ok(x))) return null;
      cortes.push([x.index, x.index + x[0].length]);
      s = s.slice(0, x.index) + new Array(x[0].length + 1).join(' ') + s.slice(x.index + x[0].length);
      return x;
    }
    function horaOk(x) { return +x[1] <= 23 && (x[2] === undefined || +x[2] <= 59); }
    // etiquetas (#cras): saem do texto antes de tudo, assim "!" no fim e as datas continuam valendo
    var tags = [], reTag = /(^|\s)#([a-zà-ú][a-zà-ú0-9_-]{1,19})(?![a-zà-ú0-9_-])/gi, xt;
    while ((xt = reTag.exec(orig))) {
      var ini = xt.index, fim = xt.index + xt[0].length;
      tags.push(xt[2]); cortes.push([ini, fim]);
      s = s.slice(0, ini) + new Array(fim - ini + 1).join(' ') + s.slice(fim);
    }
    // prioridade
    if (usar(/\s*!+\s*$/)) alta = 'alta';
    if (usar(/\s*\b(?:prioridade alta|alta prioridade)\b/)) alta = 'alta';
    if (/\burgente\b/.test(s)) alta = 'alta';   // "urgente" fica no texto
    // repetição
    if (usar(/\s*\b(?:tod[ao]s? (?:os )?dias? (?:uteis|util)|de segunda a sexta|nos dias uteis)\b/)) rep = 'uteis';
    else if ((m = usar(/\s*\btod[ao]s? (?:os )?dias?\s+(\d{1,2})(?![\d:]|\s*h\b)/))) { rep = 'mensal'; diaRep = Math.min(31, Math.max(1, +m[1])); }
    else if (usar(/\s*\b(?:tod[ao]s? (?:os )?dias|todo dia|diariamente)\b/)) rep = 'diaria';
    else if ((m = usar(new RegExp('\\s*\\btod[ao]s?\\s+(?:(?:as|os)\\s+)?(' + DIAW + '(?:\\s*(?:,|e)\\s*' + DIAW + ')*)\\b')))) {
      var set = []; m[1].match(new RegExp(NOME_DIA, 'g')).forEach(function (n) { var k = DIA_NUM[n]; if (set.indexOf(k) < 0) set.push(k); });
      set.sort(function (a, b) { return a - b; }); rep = 'sem:' + set.join(',');
    }
    else if ((m = usar(/\s*\ba cada\s+(\d{1,3})\s+(dias?|semanas?)\b/))) { var nn = Math.max(1, +m[1] * (m[2].charAt(0) === 's' ? 7 : 1)); rep = nn === 1 ? 'diaria' : nn === 7 ? 'semanal' : 'cada:' + nn; }
    else if ((m = usar(/\s*\b(?:(?:a cada|tod[ao])\s+(semana|mes|ano)|(semanalmente|mensalmente|anualmente))\b/))) { var w = m[1] || m[2]; rep = /^sem/.test(w) ? 'semanal' : /^mes|^mens/.test(w) ? 'mensal' : 'anual'; }
    // data
    if (usar(/\s*\bdepois de amanha\b/)) d = somar(hoje, 2);
    else if (usar(/\s*\bamanha\b/)) d = somar(hoje, 1);
    else if (usar(/\s*\bhoje\b/)) d = hoje;
    else if (usar(/\s*\b(?:fim|final) do mes\b/)) d = new Date(hoje.getFullYear(), hoje.getMonth(), ultimoDia(hoje.getFullYear(), hoje.getMonth()));
    else if ((m = usar(/\s*\b(?:daqui a|em)\s+(\d{1,3})\s+(dias?|semanas?)\b/))) d = somar(hoje, +m[1] * (m[2].charAt(0) === 's' ? 7 : 1));
    else if (usar(/\s*\b(?:(?:daqui a|em)\s+(?:uma|1)\s+semana|semana que vem|proxima semana)\b/)) d = somar(hoje, 7);
    else if ((m = usar(/\s*\b(?:dia\s+)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/, function (x) { return +x[1] >= 1 && +x[1] <= ultimoDia(2024, +x[2] - 1 < 0 || +x[2] > 12 ? 0 : +x[2] - 1) && +x[2] >= 1 && +x[2] <= 12; }))) {
      var a1 = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : hoje.getFullYear(); d = new Date(a1, +m[2] - 1, +m[1]);
      if (!m[3] && d < hoje) d = new Date(a1 + 1, +m[2] - 1, +m[1]);
    }
    else if ((m = usar(new RegExp('\\s*\\b(?:(?:no\\s+)?dia\\s+)?(\\d{1,2})\\s+de\\s+(' + NOME_MES + ')(?:\\s+de\\s+(\\d{4}))?\\b'), function (x) { return +x[1] >= 1 && +x[1] <= 31; }))) {
      var mes = NOME_MES.split('|').indexOf(m[2]), a2 = m[3] ? +m[3] : hoje.getFullYear(); d = new Date(a2, mes, Math.min(+m[1], ultimoDia(a2, mes)));
      if (!m[3] && d < hoje) d = new Date(a2 + 1, mes, Math.min(+m[1], ultimoDia(a2 + 1, mes)));
    }
    else if ((m = usar(/\s*\b(?:no\s+)?dia\s+(\d{1,2})\b(?![h:\d])/, function (x) { return +x[1] >= 1 && +x[1] <= 31; }))) d = proxDiaMes(hoje, +m[1]);
    else if ((m = usar(new RegExp('\\s*\\b(?:(?:na|no|de|ate|para|pra)\\s+)?(?:proxim[ao]\\s+)?(' + DIAW + ')\\b')))) d = proxDiaSemana(hoje, numDia(m[1]), false);
    // hora
    var PER = '(manha|tarde|noite)';
    function h12(n, per) { return p2(per === 'manha' ? n : n < 12 ? n + 12 : (per === 'noite' && n === 12 ? 0 : n)); }
    if ((m = usar(new RegExp('\\s*\\b(?:as\\s+|a\\s+)?(\\d{1,2})\\s*(?:horas?\\s+)?(?:da|de|pela)\\s+' + PER + '\\b'), function (x) { return +x[1] >= 1 && +x[1] <= 12; }))) hr = h12(+m[1], m[2]) + ':00';
    else if ((m = usar(/\s*\b(?:as\s+|a\s+)?(\d{1,2}):(\d{2})\b/, horaOk))) hr = p2(+m[1]) + ':' + m[2];
    else if ((m = usar(/\s*\b(?:as\s+|a\s+)?(\d{1,2})\s?h(?:\s?(\d{2}))?(?![a-z\d])/, horaOk))) hr = p2(+m[1]) + ':' + (m[2] || '00');
    else if (usar(/\s*\bmeio[- ]dia\b/)) hr = '12:00';
    else if (usar(/\s*\bmeia[- ]noite\b/)) hr = '00:00';
    else if ((m = usar(new RegExp('\\s*\\b(?:(?:de|pela|na|da|a)\\s+)?' + PER + '\\b')))) hr = m[1] === 'manha' ? '08:00' : m[1] === 'tarde' ? '14:00' : '20:00';
    else if ((m = usar(/\s*\bas\s+(\d{1,2})(?=\s*(?:$|[,;.]))/, horaOk))) hr = p2(+m[1]) + ':00';
    // data implícita
    var passou = !!hr && hr < hm(ref);
    if (rep && !d) {
      if (diaRep) { d = proxDiaMes(hoje, diaRep); if (d && passou && difDias(d, hoje) === 0) d = proxDiaMes(somar(hoje, 1), diaRep); }
      else d = primeiraData(rep, hoje, passou);
    }
    if (!d && hr) d = passou ? somar(hoje, 1) : hoje;
    // texto sem o trecho do prazo
    var t = orig.trim();
    if (cortes.length) {
      t = orig; cortes.sort(function (a, b) { return b[0] - a[0]; }).forEach(function (c) { t = t.slice(0, c[0]) + ' ' + t.slice(c[1]); });
      t = t.replace(/\s+/g, ' ').trim().replace(/(?:\s+(?:para|pra|em|na|no|a|as|às|de|do|da|ate|até|dia|todo|toda|todos|todas|e))+[\s,;:.]*$/, '').replace(/^[\s,;:.\-–]+|[\s,;:.\-–]+$/g, '');
    }
    var saida = { texto: maiuscula(t), data: d ? ds(d) : '', hora: hr, repete: rep, prioridade: alta }, et = normalizarTags(tags.join(' '));
    if (et) saida.etiquetas = et;
    return saida;
  }

  // consultas por voz: "tarefas de amanhã", "agenda de segunda", "o que tenho esta semana", "tarefas atrasadas"…
  function filtroDeFala(q, hoje) {
    q = simples(q); var m;
    if (/\b(?:atrasad\w+|vencid\w+)/.test(q)) return { tipo: 'atrasadas' };
    if (/\b(?:urgent\w*|prioridade)\b/.test(q)) return { tipo: 'urgentes' };
    if (/\bdepois de amanha\b/.test(q)) return { tipo: 'data', data: ds(somar(hoje, 2)) };
    if (/\bamanha\b/.test(q)) return { tipo: 'data', data: ds(somar(hoje, 1)) };
    if (/\bhoje\b/.test(q)) return { tipo: 'hoje' };
    if ((m = /\b(?:dia\s+)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/.exec(q)) && +m[2] >= 1 && +m[2] <= 12 && +m[1] >= 1 && +m[1] <= 31) {
      var a = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : hoje.getFullYear(), dd = new Date(a, +m[2] - 1, +m[1]);
      if (!m[3] && dd < hoje) dd = new Date(a + 1, +m[2] - 1, +m[1]);
      return { tipo: 'data', data: ds(dd) };
    }
    if ((m = /\b(?:no\s+)?dia\s+(\d{1,2})\b/.exec(q)) && +m[1] >= 1 && +m[1] <= 31) { var dm = proxDiaMes(hoje, +m[1]); if (dm) return { tipo: 'data', data: ds(dm) }; }
    if ((m = new RegExp('\\b(' + DIAW + ')\\b').exec(q))) return { tipo: 'data', data: ds(proxDiaSemana(hoje, numDia(m[1]), true)) };
    if (/\bsemana\b|\bproximos 7 dias\b/.test(q)) return { tipo: 'intervalo', de: ds(hoje), ate: ds(somar(hoje, 7)), rotulo: 'nos próximos 7 dias' };
    if (/\b(?:este|esse|neste|nesse)\s+mes\b/.test(q)) return { tipo: 'intervalo', de: ds(hoje), ate: ds(new Date(hoje.getFullYear(), hoje.getMonth(), ultimoDia(hoje.getFullYear(), hoje.getMonth()))), rotulo: 'neste mês' };
    return null;
  }

  // devolve null (não é comigo: segue para a IA) ou { acao, itens?, alvo?, todos? }
  function interpretar(texto, o) {
    var orig = String(texto || '').trim(), s = simples(orig).replace(/^(?:paulus[,:]?\s+|por favor[,:]?\s+|pode\s+|poderia\s+)+/, '');
    var base = orig.slice(orig.length - s.length);
    if (!s || s.length > 400) return null;
    var m;
    var QUER_VER = /^(?:(?:o que|quais coisas|que coisas) (?:eu )?(?:tenho|tem|ha|temos|preciso|devo)\b|o que esta (?:pendente|atrasad\w+|agendad\w+|marcad\w+)|pendencias?\b|(?:minhas?|meus|as|os|a)\s+(?:tarefas?|agenda|compromissos?|pendencias?)\b|(?:qual|como esta)\s+(?:a\s+)?(?:minha\s+)?agenda|(?:minhas? )?anotacoes? da agenda|(?:ver|mostr\w+|abr\w+|ler|leia|le)\s+(?:(?:a|as|o|os|minha|minhas|meus)\s+)*(?:anotacoes? da agenda|agenda|tarefas?|compromissos?|pendencias?)|(?:quais|que)\s+(?:sao\s+)?(?:as\s+|os\s+)?(?:minhas\s+)?(?:tarefas?|compromissos?)|(?:agenda|tarefas?|compromissos?)\b)/;
    if (QUER_VER.test(s) && s.length < 90 && (!/\b(?:lista|compra\w*|mercado|supermercado)\b/.test(s) || /agenda|tarefa/.test(s))) {
      var fv = filtroDeFala(s, dia0(agora()));
      return fv ? { acao: 'ver', lista: 'tarefas', filtro: fv } : { acao: 'ver', lista: 'tarefas' };
    }
    if (o && o.modoNota) return { acao: 'add', lista: lista, itens: separar(base.replace(/^(?:adicion\w+|anot\w+|coloc\w+|inclu\w+)\s+/i, '').replace(FIM_LISTA, '')) };
    if ((m = /^(?:adiar|adie|adia|adiei|remarc\w+|reagend\w+|posterg\w+)\s+(.+)$/.exec(s))) {
      var rest = base.slice(s.length - m[1].length), px = extrairPrazo(rest.replace(FIM_LISTA, '')), amanha = ds(somar(dia0(agora()), 1));
      if (px.texto) return { acao: 'adiar', lista: 'tarefas', alvo: px.texto, prazo: { data: px.data || amanha, hora: px.hora } };
    }
    if ((m = /^(?:apag\w+|limp\w+|remov\w+|exclu\w+|tir\w+)\s+(?:todas?\s+)?(?:as\s+|os\s+|todos\s+os\s+|todas\s+as\s+)?(?:\w+\s+)?(?:conclui\w+|comprad\w+|feit\w+|marcad\w+|riscad\w+)(?:\s+d[ao]\s+(?:minha\s+)?(?:lista|compras|tarefas|agenda))?\s*$/.exec(s))) return { acao: 'apagar_feitos', lista: /taref|agenda/.test(s) ? 'tarefas' : 'compras' };
    if (/^(?:limp\w+|esvazi\w+|apag\w+)\s+(?:toda\s+|tudo\s+d[ao]\s+|tudo\s*$)?(?:a\s+|minha\s+)*(?:lista|tudo|anotacoes|compras)?\s*(?:de compras)?\s*$/.test(s) && CONTEXTO.test(s + ' lista') && /lista|tudo|anotac|compras/.test(s)) return { acao: 'apagar_tudo' };
    if ((m = /^(?:apag\w+|remov\w+|exclu\w+|tir\w+)\s+(.+?)\s+d[ao]\s+(?:minha\s+)?(?:lista|compras|anotacoes|agenda|tarefas)\s*$/.exec(s))) return { acao: 'apagar', lista: /agenda|taref/.test(s) ? 'tarefas' : 'compras', alvo: base.slice(s.indexOf(m[1]), s.indexOf(m[1]) + m[1].length) };
    if ((m = /^(?:ja\s+)?(?:comprei|peguei|risquei|risca\w*)\s+(.+)$/.exec(s))) return { acao: 'feito', lista: 'compras', alvo: base.slice(s.length - m[1].length), todos: /^(?:tudo|todos|tudo isso)$/.test(m[1]) };
    if ((m = /^marc\w+\s+(.+?)\s+como\s+(?:comprad|conclui|pego)\w*\s*$/.exec(s))) return { acao: 'feito', lista: /conclui/.test(s) || /taref|agenda/.test(m[1]) ? 'tarefas' : 'compras', alvo: base.slice(s.indexOf(m[1]), s.indexOf(m[1]) + m[1].length), todos: /^(?:tudo|todos|todas)$/.test(m[1]) };
    if ((m = /^(?:conclui\w*|finaliz\w*|terminei|fiz)\s+(.+?)(?:\s+(?:na|da)\s+(?:minha\s+)?(?:agenda|lista de tarefas|tarefas))?\s*$/.exec(s))) return { acao: 'feito', lista: 'tarefas', alvo: base.slice(s.indexOf(m[1]), s.indexOf(m[1]) + m[1].length), todos: /^(?:tudo|todas? as tarefas)$/.test(m[1]) };
    if ((m = /^(?:adicion\w+|anot\w+|lembra\w*|lembrar|agend\w+|marc\w+|coloc\w+|poe|por|inclu\w+|acrescent\w+|bot\w+)\s+(.+?)(?:\s+(?:na|em|para a|pra)\s+(?:minha )?(?:agenda|lista de tarefas|tarefas))\s*$/.exec(s))) {
      var inicioTarefa = s.indexOf(m[1]);
      var tarefa = separar(base.slice(inicioTarefa, inicioTarefa + m[1].length));
      return tarefa.length ? { acao: 'add', lista: 'tarefas', itens: tarefa } : null;
    }
    if ((m = /^(?:adicion\w+|anot\w+|cria\w*|registra\w*|lembra\w*|lembrar)\s+(?:uma?\s+)?(?:tarefa|lembrete)\s*[:,\-]?\s*(.+)$/.exec(s))) {
      var inicioLembrete = s.indexOf(m[1]);
      var lembrete = separar(base.slice(inicioLembrete, inicioLembrete + m[1].length));
      return lembrete.length ? { acao: 'add', lista: 'tarefas', itens: lembrete } : null;
    }
    if ((m = /^agend\w+\s+(.+)$/.exec(s))) {
      var ag = separar(base.slice(s.length - m[1].length));
      return ag.length ? { acao: 'add', lista: 'tarefas', itens: ag } : null;
    }
    if ((m = /^(?:adicion\w+|anot\w+|coloc\w+|poe|por|inclu\w+|acrescent\w+|bot\w+)\s+(.+)$/.exec(s)) && CONTEXTO.test(s)) {
      var inicioItem = s.indexOf(m[1]), fimLista = FIM_LISTA.exec(s.slice(inicioItem));
      var fimItem = fimLista ? inicioItem + fimLista.index : s.length;
      var trecho = base.slice(inicioItem, fimItem);
      var it = separar(trecho.replace(/^(?:na|a|em)\s+(?:minha\s+)?lista\s*(?:de compras)?\s*[:,]?\s*/i, ''));
      return it.length ? { acao: 'add', lista: 'compras', itens: it } : null;
    }
    if ((m = /^(?:nao esquecer de|não esquecer de|lembrar de|lembra de|preciso|tenho que|devo)\s+(.+)$/.exec(s)) && !/\bcomprar\b/.test(m[1])) {
      var afazer = separar(base.slice(s.length - m[1].length));
      return afazer.length ? { acao: 'add', lista: 'tarefas', itens: afazer } : null;
    }
    if ((m = /^(?:preciso comprar|tenho que comprar|nao esquecer de comprar|nao esquecer|lembrar de comprar|lembra de comprar|comprar)\s+(.+)$/.exec(s))) {
      var it2 = separar(base.slice(s.length - m[1].length).replace(FIM_LISTA, ''));
      return it2.length ? { acao: 'add', lista: 'compras', itens: it2 } : null;
    }
    if (s.length < 100 && /^(?:o que (?:ainda )?(?:falta|preciso comprar|tenho que comprar|tem na lista)|(?:ver|mostr\w+|le|ler|leia|abr\w+)\s+(?:a\s+)?(?:minha\s+)?(?:lista|anotacoes)|(?:minha\s+)?lista(?: de compras)?\s*\??$|quais (?:itens|coisas) (?:faltam|tem na lista))/.test(s)) return { acao: 'ver', lista: 'compras' };
    return null;
  }

  // ---------------------------------------------------------------- Firebase (REST)
  function jwt(token) { try { var p = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'); return JSON.parse(decodeURIComponent(escape(atob(p + '==='.slice((p.length + 3) % 4))))); } catch (e) { return null; } }
  var sessaoMemo = null;
  function sessao() {
    var S = window.PaulusSessao;
    if (!S || !S.firebase || typeof S.token !== 'function') return Promise.reject(new Error('Precisa entrar com o login do Firebase para usar as anotações.'));
    return Promise.resolve(S.token()).then(function (t) {
      if (sessaoMemo && sessaoMemo.t === t) return sessaoMemo;   // o mesmo token não é decodificado de novo
      var c = t && jwt(t);
      if (!c || !c.aud || !(c.user_id || c.sub)) throw new Error('Sessão sem identificação do Firebase. Saia e entre de novo.');
      var uid = c.user_id || c.sub, docs = FS + encodeURIComponent(c.aud) + '/databases/(default)/documents';
      sessaoMemo = { t: t, docs: docs, base: docs + '/paulus_notas/' + encodeURIComponent(uid) + '/itens', nome: 'projects/' + c.aud + '/databases/(default)/documents/paulus_notas/' + uid + '/itens/' };
      return sessaoMemo;
    });
  }
  function cofre() { return (typeof window !== 'undefined' && window.PaulusCofre) || null; }
  function textos(j, achados) { if (j && typeof j === 'object') Object.keys(j).forEach(function (k) { if (k === 'texto' && j[k] && j[k].stringValue) achados.push(j); else textos(j[k], achados); }); return achados; }
  function chamar(metodo, sufixo, corpo, raiz) {
    var C = cofre();
    if (!C) return chamarRede(metodo, sufixo, corpo, raiz);
    return C.pronto.then(function () {
      if (corpo) { corpo = JSON.parse(JSON.stringify(corpo)); textos(corpo, []).forEach(function (f) { if (!C.cifrado(f.texto.stringValue)) f.texto.stringValue = C.selar(f.texto.stringValue); }); }
      return chamarRede(metodo, sufixo, corpo, raiz);
    }).then(function (j) {
      // itens antigos em claro são regravados cifrados na primeira leitura
      if (metodo === 'GET') ((j && j.documents) || []).forEach(function (d) { var t = d.fields && d.fields.texto; if (t && t.stringValue && !C.cifrado(t.stringValue)) chamar('PATCH', '/' + d.name.split('/').pop() + '?updateMask.fieldPaths=texto&currentDocument.exists=true', { fields: { texto: { stringValue: t.stringValue } } }).catch(function () { }); });
      return Promise.all(textos(j, []).map(function (f) { return C.abrirAsync(f.texto.stringValue).then(function (t) { f.texto.stringValue = t; }, function () { f.texto.stringValue = '🔒 cifrado com outra senha'; }); })).then(function () { return j; });
    });
  }
  function chamarRede(metodo, sufixo, corpo, raiz) {
    return sessao().then(function (s) {
      return fetch((raiz ? s.docs : s.base) + (sufixo || ''), { method: metodo, headers: { Authorization: 'Bearer ' + s.t, 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined }).then(function (r) {
        if (r.status === 403) throw new Error('O Firebase recusou o acesso. Falta publicar a regra das anotações (veja docs/NOTAS.md).');
        if (r.status === 404 && metodo !== 'GET') throw new Error('Esse item não existe mais. Atualize a lista.');
        if (!r.ok) throw new Error('Não consegui falar com o Firebase agora (' + r.status + ').');
        return r.status === 204 ? {} : r.json();
      });
    }).catch(function (e) { throw e && e.message && !/Failed to fetch|NetworkError|Load failed/i.test(e.message) ? e : new Error('Sem conexão com o Firebase. Confira a internet.'); });
  }
  function sv(f, k) { return (f[k] || {}).stringValue || ''; }
  // itens antigos (sem data, hora, repete e prioridade) continuam valendo: os campos novos vêm vazios
  function doc(d) { var f = d.fields || {}; return { id: d.name.split('/').pop(), texto: sv(f, 'texto'), lista: sv(f, 'lista') || 'compras', feito: !!(f.feito || {}).booleanValue, criado: Number((f.criado || {}).integerValue || 0), data: /^\d{4}-\d{2}-\d{2}$/.test(sv(f, 'data')) ? sv(f, 'data') : '', hora: /^\d{2}:\d{2}$/.test(sv(f, 'hora')) ? sv(f, 'hora') : '', repete: repeteValido(sv(f, 'repete')) ? sv(f, 'repete') : '', prioridade: sv(f, 'prioridade') === 'alta' ? 'alta' : '', etiquetas: normalizarTags(sv(f, 'etiquetas')), detalhes: limparDetalhes(sv(f, 'detalhes')) }; }
  var CAMPOS_ED = ['texto', 'data', 'hora', 'repete', 'prioridade', 'etiquetas', 'detalhes'];
  function camposEdicao(it) { return { texto: { stringValue: it.texto }, data: { stringValue: it.data || '' }, hora: { stringValue: it.hora || '' }, repete: { stringValue: it.repete || '' }, prioridade: { stringValue: it.prioridade || '' }, etiquetas: { stringValue: it.etiquetas || '' }, detalhes: { stringValue: it.detalhes || '' } }; }
  function campos(it) { var c = camposEdicao(it); c.lista = { stringValue: it.lista }; c.feito = { booleanValue: !!it.feito }; c.criado = { integerValue: String(it.criado || Date.now()) }; return c; }
  function porCriado(a, b) { return a.criado - b.criado; }

  // Lê tudo (a API entrega em páginas de 300; antes, de 301 em diante os itens sumiam).
  function buscar() {
    var acum = [];
    function pagina(tok) {
      return chamar('GET', '?pageSize=300' + (tok ? '&pageToken=' + encodeURIComponent(tok) : '')).then(function (j) {
        (j.documents || []).forEach(function (d) { acum.push(doc(d)); });
        return j.nextPageToken ? pagina(j.nextPageToken) : acum.sort(porCriado);
      });
    }
    return pagina('');
  }
  function carregar() {
    if (carregado) return Promise.resolve(itens);
    if (carregando) return carregando;
    carregando = buscar().then(function (lst) { itens = lst; carregado = true; ultimaCarga = Date.now(); carregando = null; agendar(); return itens; }, function (e) { carregando = null; throw e; });
    return carregando;
  }
  // Atualização silenciosa (outro aparelho pode ter mexido). Não pisa em gravação em andamento.
  function recarregar() {
    if (carregando || !carregado || emVoo) return Promise.resolve();
    carregando = buscar().then(function (lst) { carregando = null; ultimaCarga = Date.now(); if (!emVoo) { itens = lst; agendar(); } }, function () { carregando = null; });
    return carregando;
  }

  // Gravações: várias de uma vez viram UMA chamada (batchWrite, até 400). Se o lote falhar, cai para uma chamada por item.
  function individual(op, it) {
    var f = '/' + it.id;
    if (op === 'apagar') return chamar('DELETE', f);
    if (op === 'criar') return chamar('PATCH', f, { fields: campos(it) });   // PATCH sem máscara = grava/recria o documento (idempotente)
    if (op === 'editar') return chamar('PATCH', f + '?' + CAMPOS_ED.map(function (c) { return 'updateMask.fieldPaths=' + c; }).join('&') + '&currentDocument.exists=true', { fields: camposEdicao(it) });
    return chamar('PATCH', f + '?updateMask.fieldPaths=feito&currentDocument.exists=true', { fields: { feito: { booleanValue: !!it.feito } } });
  }
  function loteUm(op, parte) {
    return sessao().then(function (s) {
      var escritas = parte.map(function (it) {
        var nome = s.nome + it.id;
        if (op === 'apagar') return { delete: nome };
        if (op === 'criar') return { update: { name: nome, fields: campos(it) } };
        if (op === 'editar') return { update: { name: nome, fields: camposEdicao(it) }, updateMask: { fieldPaths: CAMPOS_ED }, currentDocument: { exists: true } };
        return { update: { name: nome, fields: { feito: { booleanValue: !!it.feito } } }, updateMask: { fieldPaths: ['feito'] }, currentDocument: { exists: true } };
      });
      return chamar('POST', ':batchWrite', { writes: escritas }, true).then(function (r) {
        var falhas = [];
        (r.status || []).forEach(function (st, i) { if (st && st.code) falhas.push(parte[i]); });
        return Promise.all(falhas.map(function (it) { return individual(op, it); }));
      }, function () { return Promise.all(parte.map(function (it) { return individual(op, it); })); });
    });
  }
  function lote(op, lst) {
    if (!lst.length) return Promise.resolve();
    emVoo++;
    var partes = [];
    for (var i = 0; i < lst.length; i += 400) partes.push(lst.slice(i, i + 400));
    return Promise.all(partes.map(function (p) { return p.length === 1 ? individual(op, p[0]) : loteUm(op, p); })).then(function () { emVoo--; }, function (e) { emVoo--; ultimaCarga = 0; throw e; });
  }

  // ---------------------------------------------------------------- operações: a tela muda na hora e o Firebase confirma depois (se falhar, desfaz)
  function chave(it) { if (it._st !== it.texto) { it._st = it.texto; it._s = simples(it.texto); } return it._s; }
  function situacao(it) { return it._segura > Date.now() ? !it.feito : it.feito; }   // por ~0,5 s a linha concluída fica no lugar, para o clique dar retorno visual
  function pendentesDe(destino) { var n = 0; for (var i = 0; i < itens.length; i++) if (itens[i].lista === destino && !itens[i].feito) n++; return n; }
  function novoId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function copiaDe(i) { return { id: i.id, texto: i.texto, lista: i.lista, feito: i.feito, criado: i.criado, data: i.data || '', hora: i.hora || '', repete: i.repete || '', prioridade: i.prioridade || '', etiquetas: i.etiquetas || '', detalhes: i.detalhes || '' }; }
  // textos → { texto, data, hora, repete, prioridade }. Só tarefas têm prazo: "ligar para a escola amanhã às 14h" vira texto + data + hora.
  function defsDe(textos, destino) {
    return textos.map(function (t) {
      if (destino !== 'tarefas') return { texto: t };
      var x = extrairPrazo(t);
      return !x.texto || x.texto.length > 120 ? { texto: t } : x;
    });
  }
  function ineditos(defs, destino) {   // a mesma tarefa em datas diferentes não conta como repetida
    var vistos = Object.create(null);
    itens.forEach(function (i) { if (i.lista === destino && !i.feito) vistos[chave(i) + '|' + (i.data || '')] = 1; });
    return defs.filter(function (d) { var k = simples(d.texto) + '|' + (d.data || ''); if (vistos[k]) return false; vistos[k] = 1; return true; });
  }
  function extras(i, hoje) { return [prazoTexto(i, hoje), i.repete ? rotuloRepete(i.repete) : '', i.prioridade === 'alta' ? 'urgente' : '', i.etiquetas ? i.etiquetas.split(' ').map(function (t) { return '#' + t; }).join(' ') : ''].filter(Boolean); }
  function descrever(d, hoje) { var e = extras(d, hoje); return d.texto + (e.length ? ' (' + e.join(', ') + ')' : ''); }
  function juntar(lst, hoje) { var com = lst.some(function (i) { return extras(i, hoje).length; }); return lst.map(function (i) { return descrever(i, hoje); }).join(com ? '; ' : ', '); }
  function adicionarItens(defs, destino) {
    var base = Date.now(), novos = defs.map(function (d, i) { return { id: novoId(), texto: d.texto, lista: destino, feito: false, criado: base + i, data: d.data || '', hora: d.hora || '', repete: d.repete || '', prioridade: d.prioridade || '', etiquetas: d.etiquetas || '', detalhes: d.detalhes || '' }; });
    itens.push.apply(itens, novos); ultimoNovo = novos[novos.length - 1].id; agendar();
    return lote('criar', novos).then(function () { return novos; }, function (e) { var s = new Set(novos); itens = itens.filter(function (x) { return !s.has(x); }); agendar(); throw e; });
  }
  // muda campos de vários itens de uma vez; devolve uma função que desfaz (e, se o Firebase recusar, volta tudo sozinho)
  function mudar(lst, aplicar) {
    lst = lst.filter(Boolean);
    if (!lst.length) return Promise.resolve(null);
    var antes = lst.map(copiaDe);
    function volta() { lst.forEach(function (i, k) { CAMPOS_ED.forEach(function (c) { i[c] = antes[k][c]; }); }); }
    lst.forEach(aplicar); agendar();
    return lote('editar', lst).then(function () { return function () { volta(); agendar(); return lote('editar', lst); }; }, function (e) { volta(); agendar(); throw e; });
  }
  function avancar(i) { i._ant = { data: i.data }; i.data = ds(proximaData(i.repete, pd(i.data), dia0(agora()))); }
  function repetindo(i) { return !!(i.repete && i.data && !i.feito); }   // concluir leva para a próxima data
  function alternar(it, feito) {
    if (feito && repetindo(it)) return mudar([it], avancar).then(function () { return 'Próxima: ' + prazoTexto(it, dia0(agora())) + '.'; });
    if (!feito && !it.feito && it._ant) { var ant = it._ant; return mudar([it], function (i) { i.data = ant.data; i._ant = null; }); }
    if (it.feito === feito) return Promise.resolve();
    it.feito = feito; it._segura = Date.now() + 500; setTimeout(agendar, 520); agendar();
    return lote('marcar', [it]).then(null, function (e) { it.feito = !feito; it._segura = 0; agendar(); throw e; });
  }
  function marcarVarios(lst, feito) {
    var rec = [], norm = [];
    lst.forEach(function (i) { if (feito ? repetindo(i) : (!i.feito && i._ant)) rec.push(i); else if (i.feito !== feito) norm.push(i); });
    if (!rec.length && !norm.length) return Promise.resolve([]);
    var p1 = rec.length ? mudar(rec, function (i) { if (feito) avancar(i); else { i.data = i._ant.data; i._ant = null; } }) : Promise.resolve();
    norm.forEach(function (i) { i.feito = feito; i._segura = 0; }); agendar();
    var p2x = norm.length ? lote('marcar', norm).then(null, function (e) { norm.forEach(function (i) { i.feito = !feito; }); agendar(); throw e; }) : Promise.resolve();
    return Promise.all([p1, p2x]).then(function () { return rec.concat(norm); });
  }
  // campos: { texto?, data?, hora?, repete?, prioridade? } (a edição completa do painel e o "adiar" passam por aqui)
  function editarCampos(it, c) {
    var novo = {};
    if (c.texto !== undefined) { var t = maiuscula(String(c.texto).replace(/\s+/g, ' ').trim()); if (!t || t.length > 120) return Promise.resolve(false); novo.texto = t; }
    if (c.data !== undefined) novo.data = pd(c.data) ? c.data : '';
    if (c.hora !== undefined) novo.hora = /^\d{2}:\d{2}$/.test(c.hora) ? c.hora : '';
    if (c.repete !== undefined) novo.repete = repeteValido(c.repete) ? c.repete : '';
    if (c.prioridade !== undefined) novo.prioridade = c.prioridade === 'alta' ? 'alta' : '';
    if (c.etiquetas !== undefined) novo.etiquetas = normalizarTags(c.etiquetas);
    if (c.detalhes !== undefined) novo.detalhes = limparDetalhes(c.detalhes);
    var mudou = Object.keys(novo).some(function (k) { return (it[k] || '') !== novo[k]; });
    if (!mudou) return Promise.resolve(false);
    return mudar([it], function (i) { Object.keys(novo).forEach(function (k) { i[k] = novo[k]; }); i._ant = null; }).then(function () { return true; });
  }
  function editarTexto(it, novo) { return editarCampos(it, { texto: novo }); }
  var reciboAtual = null;
  function restaurar(copia) {
    var tem = new Set(itens.map(function (x) { return x.id; })), novos = copia.filter(function (c) { return !tem.has(c.id); });
    itens = itens.concat(novos).sort(porCriado); agendar();
    return lote('criar', novos);
  }
  function apagarComRecibo(lst, rotulo) {
    var copia = lst.map(copiaDe), fora = new Set(lst);
    itens = itens.filter(function (x) { return !fora.has(x); }); agendar();
    return lote('apagar', lst).then(function () {
      var C = window.PaulusConfirmar;
      reciboAtual = C ? C.registrar(rotulo, function () { return restaurar(copia); }) : null;
      return reciboAtual;
    }, function (e) { itens = itens.concat(lst).sort(porCriado); agendar(); throw e; });
  }
  function achar(alvo, destino) { var termos = separar(alvo).map(simples); return itens.filter(function (it) { if (destino && it.lista !== destino) return false; var t = chave(it); return termos.some(function (x) { return x && (t.indexOf(x) >= 0 || x.indexOf(t) >= 0); }); }); }
  function txtGrupos(lst, ref) {
    var hoje = dia0(ref), por = {};
    lst.forEach(function (i) { var g = grupoDe(i, ref); (por[g] = por[g] || []).push(i); });
    return GRUPOS.filter(function (g) { return por[g[0]]; }).map(function (g) { return g[1] + ' (' + por[g[0]].length + '):\n' + por[g[0]].map(function (i) { return '- ' + descrever(i, hoje); }).join('\n'); }).join('\n\n');
  }
  function passaFiltro(it, f, ref) {
    var h = ds(dia0(ref));
    if (f.tipo === 'atrasadas') return atrasada(it, ref);
    if (f.tipo === 'hoje') return !!it.data && it.data <= h;
    if (f.tipo === 'data') return it.data === f.data;
    if (f.tipo === 'urgentes') return it.prioridade === 'alta';
    if (f.tipo === 'intervalo') return !!it.data && it.data >= f.de && it.data <= f.ate;
    return true;
  }
  function txtLista(destino, filtroVoz) {
    destino = destino || lista;
    var ref = agora(), hoje = dia0(ref);
    var grupo = itens.filter(function (i) { return i.lista === destino; });
    var p = grupo.filter(function (i) { return !i.feito; }), f = grupo.filter(function (i) { return i.feito; });
    if (!grupo.length) return destino === 'tarefas' ? 'Não há tarefas anotadas. Pode dizer, por exemplo: "anotar ligar para a escola amanhã às 14h".' : 'Sua lista de compras está vazia. Diga: "adicionar leite e pão à lista".';
    if (destino === 'tarefas' && filtroVoz) {
      var sel = p.filter(function (i) { return passaFiltro(i, filtroVoz, ref); }).sort(cmpTarefa);
      var desc = filtroVoz.tipo === 'atrasadas' ? 'atrasadas' : filtroVoz.tipo === 'hoje' ? 'de hoje' : filtroVoz.tipo === 'urgentes' ? 'urgentes' : filtroVoz.tipo === 'data' ? 'para ' + prazoTexto({ data: filtroVoz.data }, hoje) : filtroVoz.rotulo;
      if (!sel.length) return 'Não há tarefas ' + desc + '.';
      var corpo = filtroVoz.tipo === 'hoje' || filtroVoz.tipo === 'intervalo' ? txtGrupos(sel, ref) : sel.map(function (i) { return '- ' + descrever(i, hoje); }).join('\n');
      return 'Tarefas ' + desc + ' (' + sel.length + '):\n' + (corpo.charAt(0) === '-' ? '' : '\n') + corpo;
    }
    var t = destino === 'tarefas'
      ? (p.length ? 'Tarefas por fazer (' + p.length + '):\n\n' + txtGrupos(p.sort(cmpTarefa), ref) : 'Não há tarefas pendentes.')
      : (p.length ? 'Falta comprar (' + p.length + '):\n' + p.map(function (i) { return '- ' + i.texto; }).join('\n') : 'Tudo comprado.');
    return f.length ? t + '\n\nConcluídas (' + f.length + '): ' + f.map(function (i) { return i.texto; }).join(', ') + '.' : t;
  }

  // ---------------------------------------------------------------- executar (usado por texto, por voz e pelo painel)
  function executar(c) {
    return executarInterno(c).then(function (t) { if (aberto && t && c.origem !== 'painel') status(t); return t; });   // ditado com o painel aberto: a resposta aparece no painel
  }
  function executarInterno(c) {
    reciboAtual = null;
    return carregar().then(function () {
      if (c.acao === 'ver') return txtLista(c.lista || lista, c.filtro);
      if (c.acao === 'add') {
        var destino = c.lista || lista, defs = defsDe(c.itens, destino), novos = ineditos(defs, destino);
        if (!novos.length) return 'Já está na lista: ' + defs.map(function (d) { return d.texto; }).join(', ') + '.';
        return adicionarItens(novos, destino).then(function (criados) { return (destino === 'tarefas' ? 'Anotei na agenda: ' : 'Anotei na lista: ') + juntar(criados, dia0(agora())) + '. ' + pendentesDe(destino) + (destino === 'tarefas' ? ' tarefas pendentes.' : ' itens por comprar.'); });
      }
      if (c.acao === 'feito') {
        var a = c.todos ? itens.filter(function (i) { return (!c.lista || i.lista === c.lista) && !i.feito; }) : achar(c.alvo, c.lista).filter(function (i) { return !i.feito; });
        if (!a.length) return 'Não achei "' + c.alvo + '" entre os itens pendentes.';
        return marcarVarios(a, true).then(function () { var tarefas = a.some(function (i) { return i.lista === 'tarefas'; }); var restantes = pendentesDe(tarefas ? 'tarefas' : 'compras'); return (tarefas ? 'Marquei como concluída: ' : 'Marquei como comprada: ') + a.map(function (i) { return i._ant && !i.feito ? i.texto + ' (próxima: ' + prazoTexto(i, dia0(agora())) + ')' : i.texto; }).join(', ') + '. ' + (restantes ? (tarefas ? 'Restam ' + restantes + ' tarefas pendentes.' : 'Faltam ' + restantes + ' itens por comprar.') : (tarefas ? 'Não há mais tarefas pendentes.' : 'Não falta mais nada na lista de compras.')); });
      }
      if (c.acao === 'adiar') {
        var q = achar(c.alvo, 'tarefas').filter(function (i) { return !i.feito; });
        if (!q.length) return 'Não achei "' + c.alvo + '" entre as tarefas pendentes.';
        return mudar(q, function (i) { i.data = c.prazo.data; if (c.prazo.hora) i.hora = c.prazo.hora; }).then(function () { return 'Adiei: ' + juntar(q, dia0(agora())) + '.'; });
      }
      if (c.acao === 'apagar') {
        var b = achar(c.alvo, c.lista);
        if (!b.length) return 'Não achei "' + c.alvo + '" na lista.';
        return apagarComRecibo(b, 'Itens apagados (' + b.length + ')').then(function () { return 'Apaguei: ' + b.map(function (i) { return i.texto; }).join(', ') + '.'; });
      }
      if (c.acao === 'apagar_feitos') {
        var d = itens.filter(function (i) { return i.feito && (!c.lista || i.lista === c.lista); });
        if (!d.length) return 'Não há itens concluídos para apagar.';
        return apagarComRecibo(d, 'Itens concluídos apagados (' + d.length + ')').then(function () { return 'Apaguei ' + d.length + ' item(ns) concluído(s).'; });
      }
      if (c.acao === 'apagar_tudo') {
        var tudo = itens.filter(function (i) { return !c.lista || i.lista === c.lista; });
        if (!tudo.length) return 'A lista já está vazia.';
        if (aberto) mostrar(false);   // a pergunta de confirmação aparece na conversa, que fica atrás do painel
        var C = window.PaulusConfirmar, pergunta = C ? C.pedir('Apagar TODAS as ' + tudo.length + ' anotações? Dá para desfazer logo depois.', { sim: 'Apagar tudo' }) : Promise.resolve(cfg.confirmar ? !!cfg.confirmar('Apagar TODAS as ' + tudo.length + ' anotações?') : false);
        return pergunta.then(function (sim) { if (!sim) return 'Certo, não apaguei nada.'; return apagarComRecibo(tudo, 'Lista apagada (' + tudo.length + ' itens)').then(function () { return 'Lista apagada (' + tudo.length + ' itens).'; }); });
      }
      return '';
    });
  }

  // ---------------------------------------------------------------- redesenho: agrupa várias mudanças num único quadro
  function agendar() {
    if (agendado) return;
    agendado = true;
    if (typeof window.requestAnimationFrame === 'function') window.requestAnimationFrame(descarregar); else setTimeout(descarregar, 0);
  }
  function descarregar() { agendado = false; desenhar(); notificarPendencias(); }

  // ---------------------------------------------------------------- painel (tela cheia)
  function el(tag, at, filhos) { var e = document.createElement(tag); Object.keys(at || {}).forEach(function (k) { if (k === 'text') e.textContent = at[k]; else if (k === 'on') Object.keys(at.on).forEach(function (v) { e.addEventListener(v, at.on[v]); }); else e.setAttribute(k, at[k]); }); (filhos || []).forEach(function (f) { if (f) e.appendChild(f); }); return e; }
  var ICONES = {
    expandir: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', reduzir: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5',
    fechar: 'M6 6l12 12M18 6L6 18', lapis: 'M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4', lixo: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4M8 21h8', todos: 'M3 12l4 4 8-9M12 16l1.5 1.5L21 8', relogio: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z'
  };
  function icone(n) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICONES[n] + '"/></svg>'; }
  function txt(e, v) { if (e.textContent !== v) e.textContent = v; }
  function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }
  var statusTimer = 0;
  function status(msg, ehErro, acao) {
    if (!painel) return;
    var s = P.ns; s.textContent = ''; s.className = 'ns' + (ehErro ? ' erro' : '');
    if (msg) s.appendChild(document.createTextNode(msg));
    if (acao) { var b = el('button', { type: 'button', class: 'nd', text: acao.rotulo }); b.addEventListener('click', function () { acao.fazer().then(function (t) { status(t || 'Pronto.'); }, erro); }); s.appendChild(b); }
    clearTimeout(statusTimer);
    if (msg && !ehErro) statusTimer = setTimeout(function () { s.textContent = ''; s.className = 'ns'; }, 10000);
  }
  function erro(e) { status((e && e.message) || String(e), true); }
  function ok() { status(''); }
  function okDesfazer(rec, msg) {
    if (!rec) { status(msg || ''); return; }
    status(msg || 'Apagado.', false, { rotulo: 'Desfazer', fazer: function () { return window.PaulusConfirmar.desfazer(rec.id).then(function (r) { if (!r.ok) throw new Error(r.texto); return r.texto; }); } });
  }

  function notificarPendencias() {
    if (typeof document === 'undefined') return;
    var ref = agora(), pendentesTarefas = itens.filter(function (i) { return i.lista === 'tarefas' && !i.feito; }).sort(cmpTarefa), nAtrasAviso = pendentesTarefas.filter(function (i) { return atrasada(i, ref); }).length;
    var pendentesCompras = itens.filter(function (i) { return i.lista === 'compras' && !i.feito; });
    var assinatura = ds(dia0(ref)) + '|' + nAtrasAviso + '|' + pendentesTarefas.length + '|' + pendentesCompras.length + '|' + pendentesTarefas.slice(0, 3).map(function (i) { return i.texto + i.data + i.hora; }).concat(pendentesCompras.slice(0, 3).map(function (i) { return i.texto; })).join('\u0001');
    if (assinatura === assinaturaAviso) return;   // nada mudou no resumo: não mexe no DOM
    assinaturaAviso = assinatura;
    if (!pendentesTarefas.length && !pendentesCompras.length) { if (avisoPendencias) avisoPendencias.hidden = true; return; }
    if (!avisoPendencias) {
      var gruposAviso = el('div', { class: 'nt-grupos' });
      var abrir = el('button', { type: 'button', class: 'nt-abrir', text: 'Abrir pendências' });
      abrir.addEventListener('click', function () { avisoDispensado = true; lista = listaAvisoDestino; mostrar(true); avisoPendencias.hidden = true; });
      var fechar = el('button', { type: 'button', class: 'nt-fechar', text: 'Dispensar', 'aria-label': 'Dispensar aviso de pendências' });
      fechar.addEventListener('click', function () { avisoDispensado = true; avisoPendencias.hidden = true; });
      avisoPendencias = el('section', { id: 'nt-aviso', role: 'region', 'aria-label': 'Resumo das pendências nas anotações' }, [
        el('div', { class: 'nt-topo' }, [el('strong', { class: 'nt-titulo', text: 'Pendências nas anotações' }), fechar]),
        el('p', { class: 'nt-resumo', role: 'status', 'aria-live': 'polite' }), gruposAviso,
        abrir
      ]);
      document.body.appendChild(avisoPendencias);
    }
    var resumo = [];
    if (pendentesTarefas.length) resumo.push(pendentesTarefas.length + (pendentesTarefas.length === 1 ? ' tarefa na agenda' : ' tarefas na agenda') + (nAtrasAviso ? ' (' + nAtrasAviso + ' atrasada' + (nAtrasAviso === 1 ? '' : 's') + ')' : ''));
    if (pendentesCompras.length) resumo.push(pendentesCompras.length + (pendentesCompras.length === 1 ? ' item na lista de compras' : ' itens na lista de compras'));
    listaAvisoDestino = pendentesTarefas.length ? 'tarefas' : 'compras';
    avisoPendencias.querySelector('.nt-resumo').textContent = resumo.join(' · ');
    var grupos = avisoPendencias.querySelector('.nt-grupos'); grupos.textContent = '';
    [[ 'Agenda e tarefas', pendentesTarefas ], [ 'Lista de compras', pendentesCompras ]].forEach(function (grupo) {
      if (!grupo[1].length) return;
      var ul = el('ul', { class: 'nt-itens' });
      grupo[1].slice(0, 3).forEach(function (i) { var pz = i.lista === 'tarefas' ? prazoTexto(i, dia0(ref)) : ''; ul.appendChild(el('li', { text: i.texto + (pz ? ' — ' + pz : '') })); });
      if (grupo[1].length > 3) ul.appendChild(el('li', { class: 'nt-mais', text: 'E mais ' + (grupo[1].length - 3) + '…' }));
      grupos.appendChild(el('div', { class: 'nt-grupo' }, [el('h3', { class: 'nt-grupo-titulo', text: grupo[0] }), ul]));
    });
    avisoPendencias.querySelector('.nt-abrir').textContent = pendentesTarefas.length ? 'Abrir agenda e tarefas' : 'Abrir lista de compras';
    avisoPendencias.hidden = avisoDispensado || aberto;
  }

  // tela cheia do navegador (a camada já cobre a janela toda; isto tira também a barra do navegador)
  var fsProprio = false;
  function fsAtivo() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  function fsEntrar() { try { var e = document.documentElement, f = e.requestFullscreen || e.webkitRequestFullscreen; if (f) { fsProprio = true; var r = f.call(e); if (r && r.catch) r.catch(function () { fsProprio = false; }); } } catch (_) { fsProprio = false; } }
  function fsSair() { try { if (fsAtivo()) { var f = document.exitFullscreen || document.webkitExitFullscreen, r = f && f.call(document); if (r && r.catch) r.catch(function () { /* ok */ }); } } catch (_) { /* ok */ } fsProprio = false; }
  function instalado() { try { return !!(window.matchMedia && (window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches)); } catch (_) { return false; } }
  function celular() { try { return window.matchMedia('(pointer:coarse)').matches || window.innerWidth < 700; } catch (_) { return false; } }
  function vibrar(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (_) { /* sem vibração: tudo bem */ } }
  // dica de gestos: aparece uma única vez no celular, quando já há algo para deslizar
  function dicaToque() {
    if (!celular() || !itens.length) return;
    try { if (localStorage.getItem('paulus.notas.dica')) return; localStorage.setItem('paulus.notas.dica', '1'); } catch (_) { return; }
    status('Dica: deslize um item para a direita para concluir ou para a esquerda para apagar.');
  }
  function prefFs() { try { return localStorage.getItem('paulus.notas.fs') !== '0'; } catch (_) { return true; } }
  function salvarPrefFs(v) { try { localStorage.setItem('paulus.notas.fs', v ? '1' : '0'); } catch (_) { /* sem armazenamento: tudo bem */ } }
  function marcarFs() { if (!P.fs) return; var a = fsAtivo(); if (!a) fsProprio = false; P.fs.setAttribute('aria-pressed', String(a)); P.fs.innerHTML = icone(a ? 'reduzir' : 'expandir'); P.fs.title = a ? 'Sair da tela cheia do navegador' : 'Tela cheia do navegador'; }

  function marcarLinha(r, feito) {   // checkbox, toque no texto e deslize passam por aqui
    var it = r._it;
    r._f = feito; r._c.checked = feito; r.classList.toggle('feito', feito); vibrar(8);
    return alternar(it, feito).then(function (m) {
      if (feito && it.lista === 'tarefas') status(m || 'Concluída: ' + it.texto + '.', false, { rotulo: 'Desfazer', fazer: function () { return alternar(it, false).then(function () { return 'Desfeito.'; }); } });
      else status(m || '');
    }, erro);
  }
  // Deslizar a linha: para a direita conclui (ou reabre), para a esquerda apaga (com Desfazer). Só dedo; a rolagem vertical segue normal.
  function ligarDeslize() {
    var L = P.nl, r0 = null, x0 = 0, y0 = 0, dx = 0, ativo = false, id = null, larg = 0, passou = 0;
    function limite() { return Math.min(112, Math.max(76, larg * 0.3)); }
    function limpar(r) { r.classList.remove('arrastando', 'sw-ok', 'sw-del', 'sw-pronto'); r.style.transform = ''; }
    L.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'touch' || !e.isPrimary) return;
      var r = e.target.closest && e.target.closest('.ni-l');
      if (!r || r.classList.contains('editando') || e.target.closest('.ne-in')) return;
      r0 = r; x0 = e.clientX; y0 = e.clientY; dx = 0; ativo = false; id = e.pointerId; larg = r.offsetWidth || 320; passou = 0;
    });
    L.addEventListener('pointermove', function (e) {
      if (!r0 || e.pointerId !== id) return;
      var mx = e.clientX - x0, my = e.clientY - y0;
      if (!ativo) {
        if (Math.abs(my) > 12 && Math.abs(my) > Math.abs(mx)) { r0 = null; return; }   // era rolagem vertical
        if (Math.abs(mx) < 14 || Math.abs(mx) < Math.abs(my) * 1.5) return;
        ativo = true; r0.classList.add('arrastando'); try { r0.setPointerCapture(id); } catch (_) { /* ok */ }
      }
      dx = Math.max(-larg * 0.7, Math.min(larg * 0.7, mx));
      r0.style.transform = 'translateX(' + Math.round(dx) + 'px)';
      var lim = limite(), pass = dx >= lim ? 1 : dx <= -lim ? -1 : 0;
      r0.classList.toggle('sw-ok', dx > 6); r0.classList.toggle('sw-del', dx < -6); r0.classList.toggle('sw-pronto', !!pass);
      if (pass !== passou) { passou = pass; if (pass) vibrar(12); }
    });
    function fim(e) {
      if (!r0 || e.pointerId !== id) return;
      var r = r0, d = dx, era = ativo, lim = limite(), cancelado = e.type === 'pointercancel';
      r0 = null; ativo = false;
      if (!era) return;
      ultimoDeslize = Date.now(); limpar(r);
      if (cancelado || !r._it || !r.parentNode) return;
      if (d >= lim) marcarLinha(r, !r._it.feito);
      else if (d <= -lim) { vibrar(15); apagarComRecibo([r._it], 'Item apagado').then(function (rec) { okDesfazer(rec, 'Apagado.'); }, erro); }
    }
    L.addEventListener('pointerup', fim); L.addEventListener('pointercancel', fim);
    L.addEventListener('click', function (e) { if (Date.now() - ultimoDeslize < 400) { e.preventDefault(); e.stopPropagation(); } }, true);   // o dedo que desliza não "clica" no texto
  }

  function criarLinha(it) {
    var r = el('div', { class: 'ni-l', role: 'listitem' });
    r.innerHTML = '<input type="checkbox" class="nk"><label class="np-box"></label><label class="nt"><span class="nt-t"></span><span class="nt-d"></span><span class="nm"></span></label><button type="button" class="na" data-a="adiar" hidden>' + icone('relogio') + '</button><button type="button" class="ne" data-a="editar">' + icone('lapis') + '</button><button type="button" class="nx" data-a="apagar">' + icone('lixo') + '</button>';
    var cx = r.firstChild, id = 'nk-' + it.id;
    cx.id = id; r.children[1].htmlFor = id; r.children[2].htmlFor = id;
    r._c = cx; r._n = r.children[2].firstChild; r._d = r.children[2].children[1]; r._m = r.children[2].lastChild; r._a = r.children[3]; r._e = r.children[4]; r._x = r.children[5];
    return r;
  }
  function chipsDe(it, ref) {
    var out = [], hoje = dia0(ref), pz = prazoTexto(it, hoje);
    if (pz) out.push([atrasada(it, ref) ? 'nm-d atr' : (it.data === ds(hoje) ? 'nm-d hj' : 'nm-d'), pz]);
    if (it.repete) out.push(['nm-r', '↻ ' + rotuloRepete(it.repete)]);
    if (it.prioridade === 'alta') out.push(['nm-p', 'urgente']);
    if (it.etiquetas) it.etiquetas.split(' ').forEach(function (t) { out.push(['nm-t', '#' + t]); });
    return out;
  }
  function atualizarLinha(r, it) {
    r._it = it;
    if (r._f !== it.feito) { r._f = it.feito; r.classList.toggle('feito', it.feito); r._c.checked = it.feito; }
    if (r._t !== it.texto) {
      r._t = it.texto; r._n.textContent = it.texto;
      r._e.setAttribute('aria-label', 'Editar ' + it.texto); r._x.setAttribute('aria-label', 'Apagar ' + it.texto); r._a.setAttribute('aria-label', 'Adiar ' + it.texto);
      r._e.title = 'Editar'; r._x.title = 'Apagar'; r._a.title = 'Adiar';
    }
    var det = it.lista === 'tarefas' ? (it.detalhes || '') : '';
    if (r._dt !== det) { r._dt = det; r._d.textContent = det; }
    var ch = it.lista === 'tarefas' ? chipsDe(it, agora()) : [], sig = ch.map(function (c) { return c[0] + c[1]; }).join('|');
    if (r._ms !== sig) { r._ms = sig; r._m.textContent = ''; ch.forEach(function (c) { r._m.appendChild(el('span', { class: c[0], text: c[1] })); }); }
    var podeAdiar = it.lista === 'tarefas' && !it.feito; if (r._a.hidden === podeAdiar) r._a.hidden = !podeAdiar;
  }
  function cabeca(chave, titulo, n, aberta) {
    var h = cabecas.get(chave);
    if (!h) {
      h = chave === 'concluidas' ? el('button', { type: 'button', class: 'ng ok ng-bt', 'data-a': 'conc', 'aria-expanded': 'false' }) : el('div', { class: 'ng' + (chave === 'atrasadas' ? ' atr' : ''), role: 'presentation' });
      cabecas.set(chave, h);
    }
    if (chave === 'concluidas') { var ex = String(!!aberta); if (h.getAttribute('aria-expanded') !== ex) h.setAttribute('aria-expanded', ex); }
    txt(h, titulo + ' · ' + n); return h;
  }
  var ROT_FILTRO = { todas: 'Todas', hoje: 'Hoje', atrasadas: 'Atrasadas', urgentes: 'Urgentes', pendentes: 'Pendentes', concluidas: 'Concluídas' };
  function desenhar() {
    if (!painel || !aberto) return;
    var ehTarefa = lista === 'tarefas', cont = { tarefas: 0, compras: 0 }, total = 0, feitos = 0, pend = [], conc = [], i, it, s, ref = agora(), hojeS = ds(dia0(ref)), nAtras = 0, nUrg = 0, nHoje = 0, faixa = [], tags = Object.create(null), k;
    for (k = 0; k < 7; k++) faixa.push({ d: ds(somar(dia0(ref), k)), n: 0 });
    for (i = 0; i < itens.length; i++) {
      it = itens[i];
      if (!it.feito && cont[it.lista] !== undefined) cont[it.lista]++;
      if (it.lista !== lista) continue;
      total++; if (it.feito) feitos++;
      s = situacao(it);
      if (ehTarefa && !it.feito) {
        if (atrasada(it, ref)) nAtras++;
        if (it.prioridade === 'alta') nUrg++;
        if (it.data && it.data <= hojeS) nHoje++;
        if (it.data) { k = difDias(pd(it.data), ref); if (k >= 0 && k < 7) faixa[k].n++; }
        if (it.etiquetas) it.etiquetas.split(' ').forEach(function (t) { tags[t] = (tags[t] || 0) + 1; });
      }
      if (filtro === 'pendentes' && s) continue;
      if (filtro === 'hoje' && (s || !it.data || it.data > hojeS)) continue;
      if (filtro === 'atrasadas' && (s || !atrasada(it, ref))) continue;
      if (filtro === 'urgentes' && (s || it.prioridade !== 'alta')) continue;
      if (filtro === 'concluidas' && !s) continue;
      if (ehTarefa && dia && it.data !== dia) continue;
      if (ehTarefa && etq && !temTag(it, etq)) continue;
      if (busca && (chave(it) + ' ' + simples(it.detalhes || '') + ' ' + simples(it.etiquetas || '')).indexOf(busca) < 0) continue;
      (s ? conc : pend).push(it);
    }
    if (ehTarefa) pend.sort(cmpTarefa);
    var visiveis = pend.concat(conc), pendTotal = total - feitos, pct = total ? feitos / total : 0;
    P.visiveis = visiveis;
    if (P.busca) { var vb = !celular() || total >= 8 || !!busca; if (P.busca.hidden === vb) P.busca.hidden = !vb; }   // no celular a busca só ocupa espaço quando a lista é longa
    txt(P.h, ehTarefa ? 'Agenda e tarefas' : 'Lista de compras');
    txt(P.sub, plural(pendTotal, 'pendente', 'pendentes') + ' · ' + plural(feitos, 'concluída', 'concluídas'));
    P.tabs.forEach(function (t) { var sel = t.getAttribute('data-lista') === lista; if (t.getAttribute('aria-pressed') !== String(sel)) t.setAttribute('aria-pressed', String(sel)); txt(t.lastChild, String(cont[t.getAttribute('data-lista')])); });
    P.barra.firstChild.style.transform = 'scaleX(' + pct.toFixed(3) + ')'; P.barra.setAttribute('aria-valuenow', String(Math.round(pct * 100)));
    txt(P.pt, total ? feitos + ' de ' + total + ' concluídas (' + Math.round(pct * 100) + '%)' : 'Nada anotado ainda');
    var ph = celular() ? (ehTarefa ? 'Nova tarefa…' : 'Novo item…') : ehTarefa ? 'Nova tarefa — ex.: ligar para a escola amanhã às 14h #cras' : 'Novo item — ex.: leite, pão e ovos';
    if (P.ni.placeholder !== ph) P.ni.placeholder = ph;
    // filtros com contagem (Hoje, Atrasadas e Urgentes só existem nas tarefas)
    var contFiltro = { hoje: nHoje, atrasadas: nAtras, urgentes: nUrg };
    P.chips.forEach(function (c) {
      var f = c.getAttribute('data-f'), soTarefa = f === 'hoje' || f === 'atrasadas' || f === 'urgentes';
      if (soTarefa && c.hidden === ehTarefa) c.hidden = !ehTarefa;
      txt(c, ROT_FILTRO[f] + (soTarefa && contFiltro[f] ? ' · ' + contFiltro[f] : ''));
      var on = f === filtro; if (c.getAttribute('aria-pressed') !== String(on)) c.setAttribute('aria-pressed', String(on));
    });
    // faixa dos próximos 7 dias e etiquetas
    P.faixa.hidden = !ehTarefa; P.atal.hidden = !ehTarefa;
    if (ehTarefa) {
      P.dias.forEach(function (b, n) {
        var x = faixa[n], d = pd(x.d), rot = n === 0 ? 'hoje' : n === 1 ? 'amanhã' : DIA_CURTO[d.getDay()];
        b.setAttribute('data-dia', x.d); txt(b.children[0], n === 0 ? 'hoje' : DIA_CURTO[d.getDay()]); txt(b.children[1], String(d.getDate())); txt(b.children[2], x.n ? String(x.n) : '');
        b.classList.toggle('hj', n === 0); b.classList.toggle('tem', !!x.n);
        var al = rot + ' ' + p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + ': ' + plural(x.n, 'tarefa', 'tarefas'); if (b.getAttribute('aria-label') !== al) b.setAttribute('aria-label', al);
        var on = dia === x.d; if (b.getAttribute('aria-pressed') !== String(on)) b.setAttribute('aria-pressed', String(on));
      });
      if (etq && !tags[etq]) tags[etq] = 0;
      var nomes = Object.keys(tags).sort(function (a, b2) { return tags[b2] - tags[a] || (a < b2 ? -1 : 1); }), cu = P.etqs.firstElementChild;
      nomes.forEach(function (t) {
        var b = P.tagBt.get(t); if (!b) { b = el('button', { type: 'button', class: 'np-et', 'data-et': t }); P.tagBt.set(t, b); }
        txt(b, '#' + t + ' · ' + tags[t]); var on = etq === t; if (b.getAttribute('aria-pressed') !== String(on)) b.setAttribute('aria-pressed', String(on));
        if (b === cu) cu = cu.nextElementSibling; else P.etqs.insertBefore(b, cu);
      });
      while (cu) { var nx = cu.nextElementSibling; P.tagBt.delete(cu.getAttribute('data-et')); cu.remove(); cu = nx; }
      P.etqs.hidden = !nomes.length;
    }
    var pv = 0; pend.forEach(function (x) { if (!x.feito) pv++; });
    txt(P.todas, 'Concluir todas' + (pv ? ' (' + pv + ')' : '')); P.todas.disabled = !pv; P.limpar.disabled = !feitos;
    // reconcilia as linhas: reaproveita, move só o que mudou de lugar e remove o que sobrou (nada é recriado à toa)
    var seq = [], mostraConc = !ehTarefa || concAberto || filtro === 'concluidas' || !!busca;
    if (ehTarefa) {
      var cg = {}; pend.forEach(function (x) { var g = grupoDe(x, ref); cg[g] = (cg[g] || 0) + 1; });
      var ult = ''; pend.forEach(function (x) { var g = grupoDe(x, ref); if (g !== ult) { ult = g; seq.push(cabeca(g, GRUPOS.filter(function (q) { return q[0] === g; })[0][1], cg[g])); } seq.push(x); });
      if (conc.length) {
        if (filtro !== 'concluidas') seq.push(cabeca('concluidas', 'Concluídas', conc.length, mostraConc));
        if (mostraConc) conc.forEach(function (x) { seq.push(x); });
      }
    } else seq = visiveis;
    var atrasoN = ehTarefa ? nAtras : 0;
    if (P.atraso.hidden === !!atrasoN) P.atraso.hidden = !atrasoN;
    txt(P.atrasoT, atrasoN === 1 ? '1 tarefa atrasada' : atrasoN + ' tarefas atrasadas');
    var L = P.nl, cur = L.firstElementChild, r, temLinha = false;
    seq.forEach(function (x) {
      if (x.nodeType) r = x;
      else {
        temLinha = true;
        r = linhas.get(x.id);
        if (!r) { r = criarLinha(x); linhas.set(x.id, r); }
        if (!r.classList.contains('editando')) atualizarLinha(r, x); else r._it = x;
      }
      if (r === cur) cur = cur.nextElementSibling; else L.insertBefore(r, cur);
    });
    while (cur) { var prox = cur.nextElementSibling; if (cur._it) linhas.delete(cur._it.id); cur.remove(); cur = prox; }
    if (ultimoNovo) { var nr = linhas.get(ultimoNovo); ultimoNovo = null; if (nr && nr.parentNode === L) { nr.classList.add('novo'); nr.scrollIntoView({ block: 'nearest' }); setTimeout(function () { nr.classList.remove('novo'); }, 1000); } }
    var vazio = '';
    if (!temLinha) {
      if (!total) vazio = ehTarefa ? 'Ainda não há tarefas. Escreva uma acima ou diga: "anotar preparar a reunião na agenda".' : 'Nada na lista. Escreva um item acima ou diga: "adicionar leite e pão à lista".';
      else if (busca) vazio = 'Nada encontrado para essa busca.';
      else if (filtro === 'concluidas') vazio = 'Nenhuma concluída ainda.';
      else if (filtro === 'atrasadas') vazio = 'Nenhuma tarefa atrasada. 🎉';
      else if (filtro === 'urgentes') vazio = 'Nenhuma tarefa urgente.';
      else if (dia || etq) vazio = 'Nenhuma tarefa com esse filtro.';
      else if (filtro === 'hoje') vazio = 'Nada para hoje. 🎉';
      else vazio = 'Tudo concluído. 🎉';
    }
    P.nv.hidden = !vazio; txt(P.nv, vazio);
  }

  // prévia ao vivo do que será anotado + atalhos de prazo (tudo no aparelho)
  function atualizarPrevia() {
    if (!P.prev) return;
    var v = P.ni.value, t = '';
    if (lista === 'tarefas' && v.trim()) {
      var defs = defsDe(separar(v, true), 'tarefas'), hoje = dia0(agora());
      if (defs.some(function (d) { return extras(d, hoje).length; })) t = 'Vai anotar: ' + juntar(defs, hoje);
    }
    P.prev.hidden = !t; txt(P.prev, t);
  }
  var FIM_DATA = /\s+(?:hoje|amanh[ãa]|na segunda)\s*$/i;
  function atalho(k) {
    var v = P.ni.value, urg = /\s*!+\s*$/.test(v), tira = '';
    v = v.replace(/\s*!+\s*$/, '');
    if (k === 'urg') urg = !urg;
    else {
      var tok = k === 'hoje' ? 'hoje' : k === 'amanha' ? 'amanhã' : 'na segunda', m = FIM_DATA.exec(v);
      if (m) { tira = simples(m[0].trim()); v = v.slice(0, m.index); }
      if (tira !== simples(tok)) v = v.replace(/\s+$/, '') + ' ' + tok;   // tocar no mesmo atalho de novo tira o prazo
    }
    if (urg) v = v.replace(/\s+$/, '') + ' !';
    P.ni.value = v; P.ni.focus();
    var vazioAntes = !v.replace(/\s*(?:hoje|amanh[ãa]|na segunda|!)\s*/gi, '').trim();
    try { var pos = vazioAntes ? 0 : v.length; P.ni.setSelectionRange(pos, pos); } catch (_) { /* ok */ }   // sem texto ainda: o cursor fica antes do prazo
    atualizarPrevia();
  }

  function trocarLista(l) { if (l === lista) return; lista = l; filtro = 'todas'; busca = ''; dia = ''; etq = ''; if (P.busca) P.busca.value = ''; linhasLimpar(); agendar(); atualizarPrevia(); if (P.ni) P.ni.focus(); }
  function linhasLimpar() { linhas.clear(); cabecas.clear(); if (P.nl) P.nl.textContent = ''; }
  function adicionarDoPainel() {
    var t = separar(P.ni.value, lista === 'tarefas'); if (!t.length) return;
    P.ni.value = ''; atualizarPrevia();
    if (celular() && (document.activeElement === P.ni || (document.activeElement && document.activeElement.classList.contains('nb')))) P.ni.focus();   // adicionar vários seguidos sem fechar o teclado
    carregar().then(function () {
      var defs = defsDe(t, lista), novos = ineditos(defs, lista);
      if (!novos.length) { status('Já está na lista: ' + defs.map(function (d) { return d.texto; }).join(', ') + '.'); return; }
      return adicionarItens(novos, lista).then(function (criados) { status('Adicionado: ' + juntar(criados, dia0(agora())) + '.'); });
    }).then(null, function (e) { P.ni.value = t.join('; '); atualizarPrevia(); erro(e); });
  }
  function desfazerCom(des, msg) { status(msg, false, des ? { rotulo: 'Desfazer', fazer: function () { return des().then(function () { return 'Desfeito.'; }); } } : null); }
  function moverAtrasadas(n) {
    var ref = agora(), alvo = ds(somar(dia0(ref), n)), lst = itens.filter(function (i) { return i.lista === 'tarefas' && atrasada(i, ref); });
    mudar(lst, function (i) { i.data = alvo; if (n === 0 && i.hora && i.hora < hm(ref)) i.hora = ''; }).then(function (des) { desfazerCom(des, plural(lst.length, 'tarefa movida', 'tarefas movidas') + ' para ' + (n ? 'amanhã' : 'hoje') + '.'); }, erro);
  }
  function fecharMenuAdiar() { [].forEach.call(painel.querySelectorAll('.na-menu'), function (m) { var r = m.parentNode; r.classList.remove('adiando'); m.remove(); }); }
  function menuAdiar(r) {
    var abriu = r.classList.contains('adiando'); fecharMenuAdiar(); if (abriu) return;
    var m = el('div', { class: 'na-menu', role: 'group', 'aria-label': 'Adiar para' });
    [['h', 'Hoje'], ['a', 'Amanhã'], ['3', 'Em 3 dias'], ['seg', 'Próxima segunda'], ['7', 'Em 1 semana']].forEach(function (o) { m.appendChild(el('button', { type: 'button', class: 'na-op', 'data-d': o[0], text: o[1] })); });
    var di = el('input', { type: 'date', class: 'na-data', 'aria-label': 'Outra data', min: ds(dia0(agora())) });
    di.addEventListener('change', function () { if (di.value) adiarPara(r._it, di.value, r); });
    m.appendChild(di); r.classList.add('adiando'); r.appendChild(m);
  }
  function adiarPara(it, d, r) {
    var ref = agora(), hoje = dia0(ref), alvo = pd(d) ? d : d === 'h' ? ds(hoje) : d === 'a' ? ds(somar(hoje, 1)) : d === 'seg' ? ds(proxDiaSemana(hoje, 1, false)) : ds(somar(hoje, +d || 1));
    fecharMenuAdiar();
    mudar([it], function (i) { i.data = alvo; i._ant = null; if (alvo === ds(hoje) && i.hora && i.hora < hm(ref)) i.hora = ''; }).then(function (des) { desfazerCom(des, 'Adiada para ' + prazoTexto({ data: alvo }, hoje) + '.'); }, erro);
  }
  function fecharEdicaoCompleta(r) { var f = r.querySelector('.ne-form'); if (f) f.remove(); r.classList.remove('editando', 'ed-full'); if (r._e) r._e.focus(); }
  function iniciarEdicaoCompleta(r) {
    if (r.classList.contains('editando')) return;
    fecharMenuAdiar();
    var it = r._it, opcoes = [['', 'Não repete'], ['diaria', 'Todo dia'], ['uteis', 'Dias úteis'], ['semanal', 'Toda semana'], ['mensal', 'Todo mês'], ['anual', 'Todo ano']];
    if (it.repete && !opcoes.some(function (o) { return o[0] === it.repete; })) opcoes.push([it.repete, rotuloRepete(it.repete)]);
    var f = el('form', { class: 'ne-form', autocomplete: 'off' });
    f.innerHTML = '<input type="text" class="ne-in ne-t" maxlength="120" aria-label="Texto da tarefa"><div class="ne-linha"><label>Data<input type="date" class="e-data"></label><label>Hora<input type="time" class="e-hora"></label><label>Repete<select class="e-rep"></select></label></div><label class="ne-campo">Etiquetas<input type="text" class="e-etq" maxlength="70" placeholder="#cras #anona" autocapitalize="none"></label><label class="ne-campo">Detalhes<textarea class="e-det" maxlength="300" rows="3" placeholder="Telefone, endereço, o que levar…"></textarea></label><label class="ne-urg"><input type="checkbox" class="e-urg"> Urgente</label><div class="ne-acoes"><button type="submit" class="nb">Salvar</button><button type="button" class="nd" data-a="ed-cancelar">Cancelar</button></div>';
    var q = function (x) { return f.querySelector(x); };
    opcoes.forEach(function (o) { var op = el('option', { value: o[0], text: o[1] }); q('.e-rep').appendChild(op); });
    q('.ne-t').value = it.texto; q('.e-data').value = it.data || ''; q('.e-hora').value = it.hora || ''; q('.e-rep').value = it.repete || ''; q('.e-urg').checked = it.prioridade === 'alta';
    q('.e-etq').value = it.etiquetas ? it.etiquetas.split(' ').map(function (t) { return '#' + t; }).join(' ') : ''; q('.e-det').value = it.detalhes || '';
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var c = { texto: q('.ne-t').value, data: q('.e-data').value, hora: q('.e-hora').value, repete: q('.e-rep').value, prioridade: q('.e-urg').checked ? 'alta' : '', etiquetas: q('.e-etq').value, detalhes: q('.e-det').value };
      fecharEdicaoCompleta(r); editarCampos(it, c).then(null, erro);
    });
    f.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fecharEdicaoCompleta(r); } });
    r.classList.add('editando', 'ed-full'); r.appendChild(f); q('.ne-t').focus(); q('.ne-t').select();
  }
  function iniciarEdicao(r) {
    if (r.classList.contains('editando')) return;
    var inp = el('input', { type: 'text', class: 'ne-in', maxlength: '120', 'aria-label': 'Editar: ' + r._it.texto }), pronto = false;
    inp.value = r._it.texto; r.classList.add('editando'); r.insertBefore(inp, r._e); inp.focus(); inp.select();
    function fechar(salvar, voltarFoco) {
      if (pronto) return; pronto = true;
      var novo = inp.value; r.classList.remove('editando'); inp.remove();
      if (salvar) editarTexto(r._it, novo).then(null, erro);
      if (voltarFoco) r._e.focus();
    }
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); fechar(true, true); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(false, true); } });
    inp.addEventListener('blur', function () { fechar(true, false); });
  }
  function criarPainel() {
    painel = el('div', { id: 'np', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Agenda e anotações', hidden: '' });
    painel.innerHTML =
      '<div class="np-top"><div class="np-id"><h2 class="np-h"></h2><p class="np-sub" aria-live="polite"></p></div><div class="np-bt">' +
      '<button type="button" class="np-ic" data-a="fs" aria-pressed="false"></button>' +
      '<button type="button" class="np-ic" data-a="fechar" aria-label="Fechar (Esc)" title="Fechar (Esc)">' + icone('fechar') + '</button></div></div>' +
      '<div class="np-corpo"><div class="np-lado">' +
      '<div class="np-tabs" role="group" aria-label="Tipo de anotação"><button type="button" class="np-tab" data-lista="tarefas" aria-pressed="true"><span>Agenda e tarefas</span><b>0</b></button><button type="button" class="np-tab" data-lista="compras" aria-pressed="false"><span>Lista de compras</span><b>0</b></button></div>' +
      '<div class="np-prog"><div class="np-barra" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-label="Progresso das concluídas"><i></i></div><p class="np-pt"></p></div>' +
      '<p class="np-dica">Enter adiciona · em tarefas, escreva o prazo junto (ex.: "ligar para a escola amanhã às 14h #cras", "pagar a luz todo dia 10"), use ! no fim para urgente e separe várias com ponto e vírgula (;) · clique no texto para concluir · o relógio adia · Esc fecha</p></div>' +
      '<div class="np-main"><form class="np-add" autocomplete="off"><input type="text" class="ni" maxlength="400" enterkeyhint="send" autocapitalize="sentences" autocomplete="off" aria-label="Nova tarefa ou item de compras"><button type="submit" class="nb">Adicionar</button>' +
      '<button type="button" class="nd" data-a="ditar" title="Dite uma tarefa ou um item da categoria selecionada">' + icone('mic') + '<span>Ditar</span></button></form>' +
      '<p class="np-prev" aria-live="polite" hidden></p>' +
      '<div class="np-atal" role="group" aria-label="Atalhos de prazo"><button type="button" class="np-at" data-at="hoje">Hoje</button><button type="button" class="np-at" data-at="amanha">Amanhã</button><button type="button" class="np-at" data-at="seg">Segunda</button><button type="button" class="np-at" data-at="urg">Urgente</button></div>' +
      '<div class="np-filtros"><div class="np-chips" role="group" aria-label="Filtrar"><button type="button" class="np-chip" data-f="todas" aria-pressed="true">Todas</button><button type="button" class="np-chip" data-f="hoje" aria-pressed="false">Hoje</button><button type="button" class="np-chip" data-f="atrasadas" aria-pressed="false">Atrasadas</button><button type="button" class="np-chip" data-f="urgentes" aria-pressed="false">Urgentes</button><button type="button" class="np-chip" data-f="pendentes" aria-pressed="false">Pendentes</button><button type="button" class="np-chip" data-f="concluidas" aria-pressed="false">Concluídas</button></div>' +
      '<input type="search" class="np-busca" maxlength="60" placeholder="Buscar…" aria-label="Buscar nas anotações" enterkeyhint="search"></div>' +
      '<div class="np-faixa"><div class="np-dias" role="group" aria-label="Próximos 7 dias"><button type=\"button\" class=\"np-dia\" aria-pressed=\"false\"><span class=\"d1\"></span><span class=\"d2\"></span><b class=\"d3\"></b></button><button type=\"button\" class=\"np-dia\" aria-pressed=\"false\"><span class=\"d1\"></span><span class=\"d2\"></span><b class=\"d3\"></b></button><button type=\"button\" class=\"np-dia\" aria-pressed=\"false\"><span class=\"d1\"></span><span class=\"d2\"></span><b class=\"d3\"></b></button><button type=\"button\" class=\"np-dia\" aria-pressed=\"false\"><span class=\"d1\"></span><span class=\"d2\"></span><b class=\"d3\"></b></button><button type=\"button\" class=\"np-dia\" aria-pressed=\"false\"><span class=\"d1\"></span><span class=\"d2\"></span><b class=\"d3\"></b></button><button type=\"button\" class=\"np-dia\" aria-pressed=\"false\"><span class=\"d1\"></span><span class=\"d2\"></span><b class=\"d3\"></b></button><button type=\"button\" class=\"np-dia\" aria-pressed=\"false\"><span class=\"d1\"></span><span class=\"d2\"></span><b class=\"d3\"></b></button></div><div class="np-etqs" role="group" aria-label="Etiquetas" hidden></div></div>' +
      '<div class="np-atraso" role="status" hidden><span class="np-atraso-t"></span><span class="np-atraso-b"><button type="button" class="nd" data-a="atraso-hoje">Para hoje</button><button type="button" class="nd" data-a="atraso-amanha">Para amanhã</button></span></div>' +
      '<div class="nl" role="list"></div><p class="nv" hidden></p>' +
      '<div class="np-rodape"><button type="button" class="nd" data-a="todas">' + '</button><button type="button" class="nd" data-a="limpar">Apagar concluídas</button><p class="ns" role="status" aria-live="polite"></p></div></div></div>';
    var q = function (s) { return painel.querySelector(s); };
    P = { h: q('.np-h'), sub: q('.np-sub'), fs: q('[data-a=fs]'), tabs: [].slice.call(painel.querySelectorAll('.np-tab')), barra: q('.np-barra'), pt: q('.np-pt'), ni: q('.ni'), chips: [].slice.call(painel.querySelectorAll('.np-chip')), busca: q('.np-busca'), faixa: q('.np-faixa'), dias: [].slice.call(painel.querySelectorAll('.np-dia')), etqs: q('.np-etqs'), tagBt: new Map(), prev: q('.np-prev'), atal: q('.np-atal'), atraso: q('.np-atraso'), atrasoT: q('.np-atraso-t'), nl: q('.nl'), nv: q('.nv'), todas: q('[data-a=todas]'), limpar: q('[data-a=limpar]'), ns: q('.ns'), visiveis: [] };
    marcarFs();
    painel.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-a],[data-lista],[data-f],[data-d],[data-at],[data-dia],[data-et]'); if (!b || !painel.contains(b)) return;
      var a = b.getAttribute('data-a');
      if (b.hasAttribute('data-lista')) return trocarLista(b.getAttribute('data-lista'));
      if (b.hasAttribute('data-f')) { filtro = b.getAttribute('data-f'); dia = ''; return agendar(); }
      if (b.hasAttribute('data-dia')) { var dd = b.getAttribute('data-dia'); dia = dia === dd ? '' : dd; if (dia && filtro !== 'todas' && filtro !== 'pendentes') filtro = 'todas'; return agendar(); }
      if (b.hasAttribute('data-et')) { var te = b.getAttribute('data-et'); etq = etq === te ? '' : te; return agendar(); }
      if (b.hasAttribute('data-at')) return atalho(b.getAttribute('data-at'));
      if (a === 'conc') { concAberto = !concAberto; return agendar(); }
      var r = b.closest('.ni-l');
      if (b.hasAttribute('data-d') && r) return adiarPara(r._it, b.getAttribute('data-d'), r);
      if (a === 'adiar' && r) return menuAdiar(r);
      if (a === 'ed-cancelar' && r) return fecharEdicaoCompleta(r);
      if (a === 'atraso-hoje' || a === 'atraso-amanha') return moverAtrasadas(a === 'atraso-hoje' ? 0 : 1);
      if (a === 'fechar') mostrar(false);
      else if (a === 'fs') { if (fsAtivo()) { salvarPrefFs(false); fsSair(); } else { salvarPrefFs(true); fsEntrar(); } }
      else if (a === 'ditar') { if (cfg.ditar) { status('Fale agora: eu anoto na categoria selecionada.'); cfg.ditar(); } }
      else if (a === 'editar' && r) { if (r._it.lista === 'tarefas') iniciarEdicaoCompleta(r); else iniciarEdicao(r); }
      else if (a === 'apagar' && r) apagarComRecibo([r._it], 'Item apagado').then(function (rec) { okDesfazer(rec, 'Apagado.'); }, erro);
      else if (a === 'limpar') executar({ acao: 'apagar_feitos', lista: lista, origem: 'painel' }).then(function (t) { okDesfazer(reciboAtual, t); }, erro);
      else if (a === 'todas') {
        var alvo = P.visiveis.filter(function (x) { return !x.feito; });
        marcarVarios(alvo, true).then(function (m) { if (m.length) status(plural(m.length, 'item concluído.', 'itens concluídos.'), false, { rotulo: 'Desfazer', fazer: function () { return marcarVarios(m, false).then(function () { return 'Reabertos.'; }); } }); }, erro);
      }
    });
    painel.addEventListener('change', function (e) { var c = e.target; if (!c.classList || !c.classList.contains('nk')) return; var r = c.closest('.ni-l'); if (!r) return; marcarLinha(r, c.checked); });   // o risco no texto aparece no mesmo instante do clique
    ligarDeslize();
    // tocar num filtro/aba não tira o foco do campo: sem isso o teclado fecha, o layout muda e o primeiro toque se perde
    painel.addEventListener('mousedown', function (e) { if (e.target.closest && e.target.closest('.np-chip,.np-tab,.np-at,.np-dia,.np-et') && document.activeElement === P.ni) e.preventDefault(); });
    P.ni.addEventListener('input', atualizarPrevia);
    P.busca.addEventListener('input', function () { busca = simples(P.busca.value.trim()); agendar(); });
    painel.querySelector('.np-add').addEventListener('submit', function (e) { e.preventDefault(); adicionarDoPainel(); });
    document.body.appendChild(painel);
    window.addEventListener('popstate', function () { if (aberto && histMarcado) { histMarcado = false; mostrar(false); } });   // botão/gesto Voltar do Android fecha o painel em vez de sair do app
    document.addEventListener('fullscreenchange', marcarFs); document.addEventListener('webkitfullscreenchange', marcarFs);
    document.addEventListener('keydown', function (e) {
      if (!aberto) return;
      var alvo = e.target;
      if (e.key === 'Escape') {
        if (alvo && alvo.closest && alvo.closest('.ne-in,.ne-form')) return;   // a edição trata o próprio Esc
        e.preventDefault(); e.stopPropagation();
        if (alvo === P.busca && P.busca.value) { P.busca.value = ''; busca = ''; agendar(); return; }
        mostrar(false); return;
      }
      if (e.key === 'Tab') {   // o foco fica preso no painel
        var f = [].filter.call(painel.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]'), function (x) { return x.offsetParent !== null; });
        if (!f.length) return;
        var p = f.indexOf(document.activeElement);
        if (e.shiftKey && p <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && (p < 0 || p === f.length - 1)) { e.preventDefault(); f[0].focus(); }
      }
    }, true);
  }
  function mostrar(v) {
    if (!painel) criarPainel();
    var abrir = typeof v === 'boolean' ? v : !aberto;
    if (abrir === aberto) { if (abrir && P.ni && !celular()) P.ni.focus(); return; }
    aberto = abrir; painel.hidden = !aberto;
    if (aberto && celular() && !histMarcado) { try { history.pushState({ paulusNotas: 1 }, ''); histMarcado = true; } catch (_) { /* sem histórico: o X fecha */ } }
    else if (!aberto && histMarcado) { histMarcado = false; try { if (history.state && history.state.paulusNotas) history.back(); } catch (_) { /* ok */ } }
    var b = document.getElementById('nt'); if (b) { b.setAttribute('aria-expanded', String(aberto)); b.classList.toggle('on', aberto); }
    if (aberto) {
      focoAntes = document.activeElement;
      if (avisoPendencias) avisoPendencias.hidden = true;
      if (!celular() && prefFs() && !fsAtivo() && !instalado()) fsEntrar();
      desenhar(); clearInterval(tic); tic = setInterval(agendar, 60000);
      if (!carregado) carregar().then(function () { ok(); dicaToque(); }, erro); else { if (Date.now() - ultimaCarga > 45000) recarregar(); dicaToque(); }
      if (!celular()) P.ni.focus();   // no celular, não abre o teclado sozinho
    } else {
      clearInterval(tic);
      if (fsProprio) fsSair();
      if (avisoPendencias) { assinaturaAviso = ''; notificarPendencias(); }
      if (focoAntes && focoAntes.focus) { try { focoAntes.focus(); } catch (_) { /* ok */ } } focoAntes = null;
    }
  }
  function init(o) {
    cfg = o || {};
    var b = document.getElementById('nt'); if (b) b.addEventListener('click', function () { mostrar(); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden && aberto && Date.now() - ultimaCarga > 45000) recarregar(); });
    // O script só é carregado depois da autenticação; o aviso é do próprio app, não é uma notificação do sistema.
    carregar().then(null, function () { /* a consola continua utilizável; o painel pode tentar carregar novamente */ });
  }

  window.PaulusNotas = { itens: function () { return itens.map(function (i) { return { texto: i.texto, lista: i.lista, feito: !!i.feito, data: i.data || '', hora: i.hora || '', repete: i.repete || '', prioridade: i.prioridade || '', etiquetas: i.etiquetas || '', detalhes: i.detalhes || '' }; }); }, recibo: function () { return reciboAtual; }, init: init, interpretar: interpretar, executar: executar, abrir: mostrar, _simples: simples, _relogio: function (f) { relogio = f; }, _editar: function (id, c) { var it = itens.filter(function (x) { return x.id === id; })[0]; return it ? editarCampos(it, c) : Promise.resolve(false); }, _x: { extrairPrazo: extrairPrazo, proximaData: proximaData, rotuloRepete: rotuloRepete, filtroDeFala: filtroDeFala, pd: pd, ds: ds, dia0: dia0, normalizarTags: normalizarTags } };
})();

/* Paulus — prazos em dias úteis, com os feriados de Boa Vista e de Roraima. Módulo puro: sem rede, sem IA, sem gravar nada.
 *
 * Para que serve: recurso, condicionalidades do Bolsa Família, retorno de ofício e qualquer prazo contado em "dias úteis".
 *   somar('2026-12-10', 10)          -> { fim, ignorados:[{k,nome,tipo,esfera}], fins, corridos, ... }   (o dia de início não conta)
 *   contar('2026-12-01', '2026-12-31') -> nº de dias úteis depois do início, até o fim (inclusive)
 *   ehUtil('2026-12-25')             -> false
 *   interpretar('prazo de 10 dias úteis a partir de 10/12')  -> { texto, ... } ou null (para o chat)
 *
 * Dia útil = segunda a sexta que não seja feriado nem ponto facultativo. Os feriados vêm do calendário da agenda
 * (PaulusAgendaDatas, o mesmo do Argo) quando o ano está cadastrado; nos outros anos entram só os previsíveis (fixos + Páscoa).
 * Decreto do ano (ponte, ponto facultativo novo) pode mudar: a resposta sempre avisa para conferir. ES5 de propósito. */
(function (root) {
  'use strict';

  // Nome e esfera de cada rótulo do calendário da agenda. Esfera = quem decreta: nacional, estadual (Roraima) ou municipal (Boa Vista).
  var NOMES = {
    'CONF.': 'Confraternização Universal', 'FAC.': 'Ponto facultativo', 'S. SEB.': 'São Sebastião', 'CAR.': 'Carnaval', 'CIN.': 'Quarta-feira de Cinzas',
    'PAIX.': 'Sexta-feira da Paixão', 'TIR.': 'Tiradentes', 'TRAB.': 'Dia do Trabalho', 'CORP.': 'Corpus Christi', 'S. PED.': 'São Pedro',
    'B. VIST.': 'Aniversário de Boa Vista', 'IND.': 'Independência', 'ROR.': 'Dia de Roraima', 'APAR.': 'N. Sra. Aparecida', 'SERV.': 'Dia do Servidor',
    'FIN.': 'Finados', 'REP.': 'Proclamação da República', 'C. NEG.': 'Consciência Negra', 'CONC.': 'Imaculada Conceição', 'NATAL': 'Natal'
  };
  var ESFERA = {
    'CONF.': 'nacional', 'PAIX.': 'nacional', 'TIR.': 'nacional', 'TRAB.': 'nacional', 'IND.': 'nacional', 'APAR.': 'nacional', 'FIN.': 'nacional', 'REP.': 'nacional', 'C. NEG.': 'nacional', 'NATAL': 'nacional',
    'ROR.': 'estadual',
    'S. SEB.': 'Boa Vista', 'CORP.': 'Boa Vista', 'S. PED.': 'Boa Vista', 'B. VIST.': 'Boa Vista', 'SERV.': 'Boa Vista', 'CONC.': 'Boa Vista',
    'CAR.': 'facultativo', 'CIN.': 'facultativo', 'FAC.': 'facultativo'
  };
  var SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  var MAX_DIAS = 2000, MAX_VARREDURA = 6000;
  var AVISO = 'Conta segunda a sexta, sem feriado nacional, de Roraima e de Boa Vista nem ponto facultativo. Confira o decreto do ano (pontes e feriados novos) e a regra do serviço.';
  var AVISO_ANO = 'Este ano não está no calendário cadastrado: só entram os fixos e os da Páscoa.';

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ehChave(k) { return typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k); }
  function serie(k) { var p = k.split('-'); return Math.round(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000); }
  function chave(s) { var d = new Date(s * 86400000); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  function valida(k) {
    if (!ehChave(k)) return false;
    var p = k.split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
    return d.getUTCFullYear() === +p[0] && d.getUTCMonth() === +p[1] - 1 && d.getUTCDate() === +p[2];
  }
  function diaSemana(k) { return new Date(serie(k) * 86400000).getUTCDay(); }
  function br(k) { var p = k.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function curto(k) { var p = k.split('-'); return SEMANA[diaSemana(k)].replace('-feira', '') + ' ' + p[2] + '/' + p[1]; }
  function longo(k) { return SEMANA[diaSemana(k)] + ', ' + br(k); }
  function hojeChave() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function norm(s) { return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function plural(n, um, varios) { return n + ' ' + (Math.abs(n) === 1 ? um : varios); }

  // Páscoa (algoritmo de Meeus/Jones/Butcher) -> nº de dia (serie)
  function pascoa(ano) {
    var a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    var h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    var mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
    return serie(ano + '-' + pad(mes) + '-' + pad(dia));
  }
  // Ano sem cadastro oficial: só o previsível (fixos + Páscoa). Pagamentos e pontes NÃO são inventados.
  function calculado(ano) {
    var out = {}, F = 'feriado', Q = 'facultativo';
    [[1, 1, 'CONF.'], [1, 20, 'S. SEB.'], [4, 21, 'TIR.'], [5, 1, 'TRAB.'], [6, 29, 'S. PED.'], [7, 9, 'B. VIST.'], [9, 7, 'IND.'], [10, 5, 'ROR.'], [10, 12, 'APAR.'], [10, 28, 'SERV.'],
      [11, 2, 'FIN.'], [11, 15, 'REP.'], [11, 20, 'C. NEG.'], [12, 8, 'CONC.'], [12, 25, 'NATAL']].forEach(function (r) { out[ano + '-' + pad(r[0]) + '-' + pad(r[1])] = [r[2], F]; });
    var e = pascoa(ano);
    function rel(n, r, t) { out[chave(e + n)] = [r, t]; }
    rel(-48, 'CAR.', Q); rel(-47, 'CAR.', Q); rel(-46, 'CIN.', Q); rel(-2, 'PAIX.', F); rel(60, 'CORP.', F);
    return out;
  }
  var cacheAno = {};
  // { mapa: {AAAA-MM-DD: [rótulo, tipo]}, estimado }  — "extra" ({ano: mapa}) existe para teste.
  function tabela(ano, extra) {
    if (extra && extra[ano]) return { mapa: extra[ano], estimado: false };
    var A = root.PaulusAgendaDatas || {}, reg = A.anos && A.anos[ano];
    if (reg) return { mapa: reg, estimado: false };
    if (!cacheAno[ano]) cacheAno[ano] = calculado(ano);
    return { mapa: cacheAno[ano], estimado: true };
  }
  // Feriado ou ponto facultativo do dia (ou null). Pagamento e "extra" da agenda não são folga.
  function folga(k, opc) {
    var t = tabela(+k.slice(0, 4), opc && opc.tabela), r = t.mapa[k];
    if (!r || (r[1] !== 'feriado' && r[1] !== 'facultativo')) return null;
    if (r[1] === 'facultativo' && opc && opc.facultativo === false) return null;
    return { k: k, nome: NOMES[r[0]] || r[0], tipo: r[1], esfera: r[0] === 'CAR.' && r[1] === 'feriado' ? 'Boa Vista' : ESFERA[r[0]] || (r[1] === 'facultativo' ? 'facultativo' : 'nacional'), estimado: t.estimado };
  }
  function ehUtil(k, opc) {
    if (!valida(k)) return false;
    var w = diaSemana(k);
    return w !== 0 && w !== 6 && !folga(k, opc);
  }
  function estimadoEm(a, b, opc) { return tabela(+a.slice(0, 4), opc && opc.tabela).estimado || tabela(+b.slice(0, 4), opc && opc.tabela).estimado; }

  // Soma n dias úteis ao início (o dia de início não conta). n negativo volta no tempo. n = 0 devolve o próprio dia, ou o próximo útil.
  function somar(inicio, n, opc) {
    if (!valida(inicio)) return null;
    n = +n; if (!isFinite(n)) return null;
    n = n < 0 ? Math.ceil(n) : Math.floor(n);
    if (Math.abs(n) > MAX_DIAS) return null;
    var passo = n < 0 ? -1 : 1, falta = Math.abs(n), s = serie(inicio), i = s, pul = [], fins = 0, lim = 0, k, w, f;
    if (n === 0) {
      while (lim++ < MAX_VARREDURA && !ehUtil(chave(i), opc)) {
        k = chave(i); w = diaSemana(k); f = folga(k, opc);
        if (f && w !== 0 && w !== 6) pul.push(f);
        i++;
      }
      return { inicio: inicio, n: 0, fim: chave(i), ignorados: pul, fins: 0, corridos: i - s, estimado: estimadoEm(inicio, chave(i), opc) };
    }
    while (falta > 0 && lim++ < MAX_VARREDURA) {
      i += passo; k = chave(i); w = diaSemana(k);
      if (w === 0 || w === 6) { fins++; continue; }
      f = folga(k, opc);
      if (f) pul.push(f); else falta--;
    }
    if (passo < 0) pul.reverse();
    return { inicio: inicio, n: n, fim: chave(i), ignorados: pul, fins: fins, corridos: Math.abs(i - s), estimado: estimadoEm(inicio, chave(i), opc) };
  }
  // Dias úteis depois de "a" até "b" (b conta, a não). Se b < a, o resultado é negativo.
  function contar(a, b, opc) {
    if (!valida(a) || !valida(b)) return null;
    var sa = serie(a), sb = serie(b), sinal = 1, t;
    if (sb < sa) { t = sa; sa = sb; sb = t; sinal = -1; }
    if (sb - sa > MAX_VARREDURA) return null;
    var n = 0, i;
    for (i = sa + 1; i <= sb; i++) if (ehUtil(chave(i), opc)) n++;
    return n * sinal;
  }
  function proximoUtil(k, opc) { var r = somar(k, 1, opc); return r ? r.fim : null; }

  // Lista de feriados e pontos facultativos de um ano, em ordem de data.
  function feriados(ano, opc) {
    var t = tabela(ano, opc && opc.tabela), out = [];
    Object.keys(t.mapa).sort().forEach(function (k) { var f = folga(k, opc); if (f) out.push(f); });
    return out;
  }

  // ---------------------------------------------------------------- texto
  function nomeFolga(f) { return f.nome + (f.tipo === 'facultativo' && f.nome !== 'Ponto facultativo' ? ' (ponto facultativo)' : ''); }
  function linhaFolga(f) { return '- ' + curto(f.k) + ' — ' + nomeFolga(f) + ' · ' + f.esfera; }
  function naoContei(lista) {
    if (!lista.length) return '';
    return 'Não contei: ' + lista.map(function (f) {
      var p = f.k.split('-'), t = f.nome === 'Ponto facultativo' ? f.nome : nomeFolga(f);
      return t + ', ' + p[2] + '/' + p[1];
    }).join('; ') + '.';
  }
  function fecho(partes, estimado) { if (estimado) partes.push(AVISO_ANO); partes.push(AVISO); return partes.join('\n\n'); }

  function textoSoma(r, ate) {
    var depois = r.n >= 0, qtd = Math.abs(r.n), partes = [];
    if (r.n === 0) {
      partes.push('**' + (r.fim === r.inicio ? br(r.inicio) + ' já é dia útil' : 'O próximo dia útil a partir de ' + br(r.inicio) + ' é ' + longo(r.fim)) + '.**');
    } else {
      partes.push('**' + plural(qtd, 'dia útil', 'dias úteis') + (depois ? ' depois de ' : ' antes de ') + br(r.inicio) + ': ' + longo(r.fim) + '.**');
    }
    var nc = naoContei(r.ignorados); if (nc) partes.push(nc);
    if (r.corridos) partes.push(plural(r.corridos, 'dia corrido', 'dias corridos') + ' no total' + (r.fins ? ', ' + plural(r.fins, 'dia', 'dias') + ' de fim de semana fora' : '') + '.');
    return fecho(partes, r.estimado);
  }

  // ---------------------------------------------------------------- perguntas em português
  var MES = { janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12 };
  var NUM = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15,
    dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, noventa: 90, cem: 100 };
  function monta(a, m, d) { var k = a + '-' + pad(m) + '-' + pad(d); return valida(k) ? k : ''; }
  // Datas escritas no texto, na ordem em que aparecem: [{k, i, fim}]
  function achar(t, hoje) {
    var ano = +hoje.slice(0, 4), out = [], m, k;
    var re = /(\d{4})-(\d{1,2})-(\d{1,2})|(\d{1,2})[\/.](\d{1,2})(?:[\/.](\d{4}|\d{2}))?(?!\d)|(\d{1,2}) de (janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?: de (\d{4}))?|\b(depois de amanha|amanha|hoje)\b/g;
    while ((m = re.exec(t))) {
      k = '';
      if (m[1]) k = monta(+m[1], +m[2], +m[3]);
      else if (m[4]) k = monta(m[6] ? (m[6].length === 2 ? 2000 + +m[6] : +m[6]) : ano, +m[5], +m[4]);
      else if (m[7]) k = monta(m[9] ? +m[9] : ano, MES[m[8]], +m[7]);
      else if (m[10]) k = chave(serie(hoje) + (m[10] === 'hoje' ? 0 : m[10] === 'amanha' ? 1 : 2));
      if (k) out.push({ k: k, i: m.index, fim: re.lastIndex });
    }
    return out;
  }
  function quantidade(t) {
    var m = /(\d{1,4}|[a-z]+)\s+dias?\s+uteis?\b/.exec(t), n;
    if (!m) return null;
    if (/^\d+$/.test(m[1])) return +m[1];
    n = NUM[m[1]];
    return n == null ? null : n;
  }

  function respFeriados(t, hoje) {
    var ma = /\b(20\d\d)\b/.exec(t), partes, lista, ano;
    if (ma) {
      ano = +ma[1]; lista = feriados(ano);
      partes = ['**Feriados e pontos facultativos de ' + ano + ' (Boa Vista e Roraima)**\n\n' + lista.map(linhaFolga).join('\n')];
      return { tipo: 'feriados', ano: ano, itens: lista, texto: fecho(partes, tabela(ano).estimado) };
    }
    var a0 = +hoje.slice(0, 4);
    lista = feriados(a0).concat(feriados(a0 + 1)).filter(function (f) { return f.k >= hoje; }).slice(0, 6);
    partes = ['**Próximos feriados (Boa Vista e Roraima)**\n\n' + lista.map(linhaFolga).join('\n')];
    return { tipo: 'feriados', itens: lista, texto: fecho(partes, false) };
  }

  function interpretar(texto, hoje) {
    hoje = valida(hoje) ? hoje : hojeChave();
    var t = norm(texto).replace(/\s+/g, ' ').trim();
    if (!t || t.length > 300) return null;
    var datas = achar(t, hoje), n = quantidade(t), r, a, b, qtd, partes;
    if (/\bferiados?\b/.test(t) && n == null) return respFeriados(t, hoje);
    if (/\bentre\b/.test(t) && /\bdias? uteis?\b/.test(t) && datas.length >= 2) {
      a = datas[0].k; b = datas[1].k; qtd = contar(a, b);
      if (qtd == null) return null;
      if (qtd < 0) { var x = a; a = b; b = x; qtd = -qtd; }
      partes = ['**' + plural(qtd, 'dia útil', 'dias úteis') + '** depois de ' + br(a) + ' até ' + br(b) + ' (o primeiro dia não conta, o último conta).'];
      return { tipo: 'contar', de: a, ate: b, n: qtd, texto: fecho(partes, estimadoEm(a, b)) };
    }
    if (/quantos dias? uteis?/.test(t) && datas.length >= 1) {
      b = datas[0].k; qtd = contar(hoje, b);
      if (qtd == null) return null;
      var verbo = qtd < 0 ? '' : '';
      partes = [qtd < 0
        ? '**' + longo(b) + '** já passou: foram ' + plural(-qtd, 'dia útil', 'dias úteis') + ' desde então até hoje (' + br(hoje) + ').'
        : '**' + (qtd === 1 ? 'Falta 1 dia útil' : 'Faltam ' + qtd + ' dias úteis') + '** de hoje (' + br(hoje) + ') até ' + longo(b) + '.'];
      if (!ehUtil(b)) { var fb = folga(b), wb = diaSemana(b); partes.push(br(b) + ' não é dia útil' + (fb ? ': ' + (fb.nome) : (wb === 0 || wb === 6 ? ': fim de semana' : '')) + '.'); }
      return { tipo: 'faltam', de: hoje, ate: b, n: qtd, texto: fecho(partes, estimadoEm(hoje, b)) };
    }
    if (n != null) {
      var antes = /\b(antes de|antes do|anteriores? a|atras de)\b/.test(t), base = hoje;
      if (datas.length) base = datas[0].k;
      r = somar(base, antes ? -n : n);
      if (!r) return null;
      return { tipo: 'somar', resultado: r, texto: textoSoma(r) };
    }
    if (/\b(e|eh|sera|seria|vai ser)\s+(um\s+)?dia\s+util\b/.test(t) || /\bdia\s+util\s+(hoje|amanha)\b/.test(t)) {
      var k = datas.length ? datas[0].k : hoje, u = ehUtil(k), f = folga(k), w = diaSemana(k);
      var motivo = f ? f.nome : (w === 0 || w === 6 ? 'fim de semana' : '');
      partes = ['**' + br(k) + ' (' + SEMANA[w] + ') ' + (u ? 'é dia útil' : 'não é dia útil' + (motivo ? ': ' + motivo : '')) + '.**'];
      if (!u) partes.push('Próximo dia útil: ' + br(proximoUtil(k)) + '.');
      return { tipo: 'ehutil', k: k, util: u, texto: fecho(partes, tabela(+k.slice(0, 4)).estimado) };
    }
    return null;
  }

  root.PaulusDiasUteis = {
    somar: somar, contar: contar, ehUtil: ehUtil, proximoUtil: proximoUtil, feriados: feriados, interpretar: interpretar, aviso: AVISO,
    _teste: { pascoa: pascoa, serie: serie, chave: chave, tabela: tabela, achar: achar }
  };
})(typeof window !== 'undefined' ? window : this);

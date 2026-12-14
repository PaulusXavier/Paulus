/* Paulus — contador local da cota da IA (v0.81.0).
 * O Worker só mostra o consumo se os segredos da Cloudflare estiverem ligados (docs/DEPLOY.md). Este módulo conta, neste aparelho,
 * quantas respostas vieram da IA (gastam cota) e quantas saíram no aparelho (não gastam), alerta quando a franquia aperta,
 * monta dicas e o resumo para copiar. Só números por dia (UTC, o mesmo dia da franquia): nunca guarda pergunta, resposta nem nome.
 * Pura e sem DOM, para testar: window.PaulusCotaLocal. */
(function () {
  'use strict';
  var CHAVE = 'paulus_cota_local_v1', DIAS_GUARDADOS = 14, DIA = 86400000;

  function diaUTC(t) { return new Date(t == null ? Date.now() : t).toISOString().slice(0, 10); }
  function num(n) { n = Number(n); return isFinite(n) && n > 0 ? Math.floor(n) : 0; }
  function fmt(n) { return Number(n || 0).toLocaleString('pt-BR'); }

  function limpar(est, agora) {   // pura: formato conhecido, só os últimos 14 dias
    est = est && typeof est === 'object' ? est : {};
    var dias = {}, avisos = {}, corte = diaUTC((agora == null ? Date.now() : agora) - (DIAS_GUARDADOS - 1) * DIA);
    Object.keys(est.dias && typeof est.dias === 'object' ? est.dias : {}).forEach(function (d) {
      var v = est.dias[d];
      if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d >= corte && v && typeof v === 'object') dias[d] = { ia: num(v.ia), local: num(v.local) };
    });
    Object.keys(est.avisos && typeof est.avisos === 'object' ? est.avisos : {}).forEach(function (d) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d >= corte) avisos[d] = Math.min(3, num(est.avisos[d]));
    });
    return { dias: dias, avisos: avisos };
  }
  function ler(agora) {
    try { return limpar(JSON.parse(window.localStorage.getItem(CHAVE) || '{}'), agora); } catch (e) { return limpar({}, agora); }
  }
  function gravar(est) { try { window.localStorage.setItem(CHAVE, JSON.stringify(est)); return true; } catch (e) { return false; } }

  // 'ia' = chamada que gastou cota; 'local' = saiu no aparelho (conta, norma, gráfico, PDF, rota, memória de uma resposta recente...); null = não conta (erro, "pensando", sem resposta)
  function classificar(r) {
    if (!r || typeof r !== 'object') return null;
    var t = r.tipo;
    if (!t || t === 'pens' || t === 'erro' || t === 'sem_resposta' || t === 'crise') return null;
    if (t === 'ia') return r.deMemoria || !r.geradoPorIA ? 'local' : 'ia';
    return 'local';
  }
  function registrarEm(est, classe, agora) {   // pura: devolve o estado novo
    if (classe !== 'ia' && classe !== 'local') return est;
    var n = limpar(est, agora), d = diaUTC(agora);
    var atual = n.dias[d] || { ia: 0, local: 0 };
    atual[classe] += 1; n.dias[d] = atual;
    return n;
  }
  function registrar(r, agora) {
    var classe = classificar(r); if (!classe) return null;
    var t = agora == null ? Date.now() : agora;
    gravar(registrarEm(ler(t), classe, t));
    return classe;
  }

  // Hoje e os últimos 7 dias (o mais antigo primeiro).
  function resumo(est, agora) {
    var t = agora == null ? Date.now() : agora, e = limpar(est, t), dias = [], tIa = 0, tLocal = 0;
    for (var k = 6; k >= 0; k--) {
      var d = diaUTC(t - k * DIA), v = e.dias[d] || { ia: 0, local: 0 };
      dias.push({ dia: d, ia: v.ia, local: v.local }); tIa += v.ia; tLocal += v.local;
    }
    var hoje = dias[dias.length - 1], total = hoje.ia + hoje.local;
    return {
      hoje: { ia: hoje.ia, local: hoje.local, total: total, pctLocal: total ? Math.round(hoje.local / total * 100) : null },
      dias: dias, ia7: tIa, local7: tLocal, pctLocal7: tIa + tLocal ? Math.round(tLocal / (tIa + tLocal) * 100) : null
    };
  }

  // Nível de alerta pelo que o Worker leu: 3 = esgotada, 2 = 90% ou mais, 1 = 70% ou mais, 0 = tranquilo / sem leitura.
  function nivel(dados) {
    if (!dados || !dados.leitura) return 0;
    if (dados.esgotada) return 3;
    var p = Number(dados.percentual) || 0;
    return p >= 90 ? 2 : p >= 70 ? 1 : 0;
  }
  var TEXTO_NIVEL = {
    1: 'A cota da IA passou de 70% hoje. Contas, normas, gráficos, tabelas e PDF seguem no aparelho sem gastar nada.',
    2: 'A cota da IA passou de 90% hoje. Guarde a IA para o que precisa dela; o resto eu resolvo no aparelho.',
    3: 'A cota da IA de hoje acabou. Continuo respondendo pelo aparelho e pela base de normas até renovar.'
  };
  // Avisa uma vez por dia e por nível (sobe de nível = avisa de novo). Devolve { avisar, texto, estado }.
  function decidirAviso(est, dados, agora) {
    var t = agora == null ? Date.now() : agora, e = limpar(est, t), n = nivel(dados), d = diaUTC(t), antes = e.avisos[d] || 0;
    if (n > antes) { e.avisos[d] = n; return { avisar: true, nivel: n, texto: TEXTO_NIVEL[n], estado: e }; }
    return { avisar: false, nivel: n, texto: '', estado: e };
  }
  function avisarSeDevido(dados, agora) {
    var t = agora == null ? Date.now() : agora, x = decidirAviso(ler(t), dados, t);
    if (x.avisar) gravar(x.estado);
    return x;
  }

  // Dicas curtas e verdadeiras para o que o painel mostra (no máximo 4).
  function dicas(dados, res) {
    var l = [], n = nivel(dados);
    if (dados && dados.leitura && dados.esgotada) l.push('A franquia acabou. Seguem no aparelho: contas, normas e base, PDF, gráficos, tabelas, rotas, mapa, agenda e socorro.');
    else if (n >= 1 || (dados && dados.leitura && dados.projecaoDoDia != null && dados.franquia && dados.projecaoDoDia > dados.franquia)) {
      l.push('No ritmo de hoje a franquia aperta. Prefira o que roda no aparelho (contas, gráficos, tabelas, PDF, normas) e junte várias dúvidas numa pergunta só.');
    }
    if (dados && dados.leitura && dados.modelos && dados.modelos.length && dados.usados > 0) {
      var m = dados.modelos[0], parte = Math.round(m.neurons / dados.usados * 100);
      if (dados.modelos.length > 1 && parte >= 70) l.push('O modelo ' + m.modelo + ' respondeu por ' + parte + '% do gasto de hoje.');
    }
    if (res && res.hoje.total >= 5 && res.hoje.pctLocal != null && res.hoje.pctLocal < 40) l.push('Hoje só ' + res.hoje.pctLocal + '% das respostas saíram no aparelho. Contas, gráficos, tabelas e normas não gastam cota: peça por eles quando servir.');
    if (res && res.hoje.pctLocal != null && res.hoje.pctLocal >= 70 && res.hoje.total >= 5) l.push('Boa economia: ' + res.hoje.pctLocal + '% das respostas de hoje saíram no aparelho, sem gastar cota.');
    return l.slice(0, 4);
  }

  // Resumo em texto puro para copiar (WhatsApp, relatório). hora(iso) formata no aparelho; sem ela, usa o ISO.
  function textoResumo(dados, res, hora) {
    var f = typeof hora === 'function' ? hora : function (s) { return String(s); }, l = ['Cota da IA do Paulus'];
    if (dados && dados.leitura) {
      l.push('Usados hoje: ' + fmt(dados.usados) + ' de ' + fmt(dados.franquia) + ' neurons (' + String(dados.percentual).replace('.', ',') + '%).');
      l.push(dados.esgotada ? 'A franquia de hoje acabou.' : 'Restam ' + fmt(dados.restam) + ' neurons.');
      if (dados.chamadas != null) l.push('Chamadas à IA hoje (Cloudflare): ' + fmt(dados.chamadas) + '.');
      if (dados.esgotaEm && !dados.esgotada) l.push('No ritmo atual acaba por volta de ' + f(dados.esgotaEm) + ' (estimativa).');
    } else if (dados) l.push('A leitura do consumo na Cloudflare não está ligada; a franquia é de ' + fmt(dados.franquia) + ' neurons por dia.');
    if (dados && dados.renova) l.push('Renova: ' + f(dados.renova) + '.');
    if (res) {
      l.push('Neste aparelho, hoje: ' + res.hoje.ia + ' respostas da IA e ' + res.hoje.local + ' no aparelho' + (res.hoje.pctLocal != null ? ' (' + res.hoje.pctLocal + '% sem gastar cota)' : '') + '.');
      if (res.ia7 + res.local7 > 0) l.push('Últimos 7 dias neste aparelho: ' + res.ia7 + ' da IA e ' + res.local7 + ' no aparelho.');
    }
    return l.join('\n');
  }

  window.PaulusCotaLocal = {
    registrar: registrar, resumoAgora: function (agora) { return resumo(ler(agora), agora); }, avisarSeDevido: avisarSeDevido, nivel: nivel, dicas: dicas, textoResumo: textoResumo,
    _teste: { classificar: classificar, registrarEm: registrarEm, resumo: resumo, limpar: limpar, decidirAviso: decidirAviso, diaUTC: diaUTC, CHAVE: CHAVE }
  };
})();

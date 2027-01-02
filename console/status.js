/* Paulus — "Paulus, status": autodiagnóstico no próprio aparelho, sem IA e sem cota. ES5 de propósito. */
(function (raiz) {
  'use strict';
  function limpo(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[?!.,;:]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function pedido(t) { return /^(?:\/status|(?:paulus )?(?:status(?: do (?:app|aplicativo|paulus|sistema))?|autodiagnostico|diagnostico do (?:app|aplicativo|paulus|sistema)))(?: paulus)?$/.test(limpo(t)); }

  // d: { versao, online, offline, agenda, normas: {total, pendentes}, usado } — o que não se soube fica de fora ou null
  function montar(d) {
    var v = d.versao, n = d.normas, L = ['**Status do Paulus**', ''];
    L.push('- **Versão:** ' + (v ? v : 'não consegui ler (versao.json)'));
    L.push('- **Internet:** ' + (d.online ? 'o aparelho diz que está conectado' : 'sem conexão'));
    L.push('- **Uso offline:** ' + (d.offline === true ? 'ativo neste aparelho' : d.offline === false ? 'ainda não ativo (abra uma vez com internet e recarregue)' : 'este navegador não informa'));
    L.push('- **Agenda:** ' + (d.agenda || 'não carregada'));
    L.push('- **Normas:** ' + (n && typeof n.total === 'number' ? (n.pendentes ? n.pendentes + ' de ' + n.total + ' documentos ainda sem conferência com o original' : 'todos os ' + n.total + ' documentos conferidos') : 'não sei (a versão publicada não informa)'));
    if (typeof d.usado === 'number') L.push('- **Espaço usado pelo app:** ' + (d.usado / 1048576).toFixed(1).replace('.', ',') + ' MB');
    return L.join('\n');
  }

  function coletar() {
    var nav = raiz.navigator || {}, d = { online: nav.onLine !== false, offline: null, versao: '', normas: null, agenda: '', usado: null };
    try { d.offline = nav.serviceWorker ? !!nav.serviceWorker.controller : null; } catch (e) { d.offline = null; }
    try { var A = raiz.PaulusAgenda; d.agenda = A && A.sync ? A.sync().texto : ''; } catch (e) { d.agenda = ''; }
    var ver = raiz.fetch ? raiz.fetch('versao.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (j) { d.versao = j.versao ? 'v' + j.versao + (j.build ? ' · ' + String(j.build).slice(0, 6) : '') : ''; d.normas = j.normas || null; }
    }).catch(function () {}) : Promise.resolve();
    var esp = nav.storage && nav.storage.estimate ? nav.storage.estimate().then(function (e) { d.usado = e.usage; }).catch(function () {}) : Promise.resolve();
    return Promise.all([ver, esp]).then(function () { return d; });
  }

  // Selo de certeza de cada resposta: diz de onde ela veio. '' = conversa, ação ou aviso (nada a certificar).
  var SEM_SELO = { crise: 1, saudacao: 1, bloqueio: 1, erro: 1, pens: 1, guia: 1, acao: 1, acao_desconhecida: 1 };
  var CONTA = { calculo: 1, matematica: 1, logica: 1, psicometria: 1, grafico: 1, tabela: 1 };
  function certeza(r) {
    if (!r || SEM_SELO[r.tipo]) return '';
    if (r.tipo === 'sem_resposta') return 'Não sei: não achei base para responder.';
    var usadas = (r.fontes || []).filter(function (f) { return f && f.usada !== false && (f.documento || f.norma); });
    var ia = r.tipo === 'ia' ? 'texto redigido pela IA sobre ' : '';
    if (r.boaVista) return 'Certeza: dado de diretório, pode estar desatualizado. Confirme antes de usar.';
    if (usadas.length) {
      var normas = usadas.filter(function (f) { return f.tipo !== 'apoio' && f.tipo !== 'referencia'; });
      var base = normas.length ? normas : usadas;
      var ok = base.every(function (f) { return f.revisao === 'conferido'; });
      var nome = normas.length ? (ok ? 'norma conferida com o original' : 'norma não conferida') : 'material de apoio ou orientação, não é norma' + (ok ? '' : ' (não conferido)');
      return 'Certeza: ' + ia + nome + (ok && !ia ? '.' : '. Confirme artigo e número antes de citar.');
    }
    if (r.tipo === 'ia') return 'Certeza: dedução da IA, sem fonte. Confirme antes de usar.';
    if (CONTA[r.tipo]) return 'Certeza: calculado no aparelho a partir dos dados informados, sem norma.';
    return 'Certeza: resposta do próprio app, sem norma citada.';
  }

  var api = { pedido: pedido, montar: montar, coletar: coletar, certeza: certeza };
  raiz.PaulusStatus = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

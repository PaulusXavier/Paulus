/* Paulus — numeração de ofícios e encaminhamentos e o registro do que foi emitido.
   Uma sequência por tipo, unidade e ano (001/2026). Fica só neste aparelho; guarda iniciais em vez do nome. */
(function (root) {
  'use strict';
  var CHAVE = 'paulus_emitidos', memoria = null;
  var NOMES = { oficio: 'Ofício', encaminhamento: 'Encaminhamento' };

  function ler() {
    try {
      var t = root.localStorage.getItem(CHAVE);
      if (t) { var d = JSON.parse(t); if (d && Array.isArray(d.itens) && d.prox) return d; throw new Error('ilegivel'); }
    } catch (e) {
      // registro ilegível: não sobrescreve (senão a numeração voltaria a 001 sem aviso)
      if (e.message === 'ilegivel' || e instanceof SyntaxError) throw new Error('O registro de emitidos está ilegível neste aparelho.');
    }
    return memoria || { itens: [], prox: {} };
  }
  function gravar(d) {
    memoria = d;
    try { root.localStorage.setItem(CHAVE, JSON.stringify(d)); } catch (e) { if (root.localStorage) throw new Error('Não consegui gravar o registro (armazenamento cheio ou bloqueado).'); }
  }
  function iniciais(nome) {
    return String(nome || '').split(/\s+/).filter(function (w) { return w && !/^(?:de|da|do|das|dos|e)$/i.test(w); }).map(function (w) { return w.charAt(0).toUpperCase() + '.'; }).join(' ');
  }
  function num(n, ano) { return (n < 10 ? '00' : n < 100 ? '0' : '') + n + '/' + ano; }
  function sequencia(tipo, unidade, ano) { return tipo + '|' + unidade + '|' + ano; }
  function anoDe(p, hoje) { var m = /\/(\d{4})$/.exec(p.data || ''); return m ? +m[1] : (hoje || new Date()).getFullYear(); }
  function maior(d, tipo, unidade, ano) {
    return d.itens.reduce(function (a, i) { return i.tipo === tipo && i.unidade === unidade && i.ano === ano && i.n > a ? i.n : a; }, 0);
  }
  function achar(d, tipo, unidade, numero) {
    return d.itens.filter(function (i) { return i.tipo === tipo && i.unidade === unidade && num(i.n, i.ano) === numero; })[0];
  }
  function preencher(i, p) { i.data = p.data || ''; i.para = p.destino || ''; i.iniciais = iniciais(p.nome); i.assunto = p.assunto || ''; }

  // Dá número ao documento (p.numero) e anota. Correção do mesmo documento mantém o número; troca de unidade ou de ano gera outro e anula o anterior.
  function registrar(p, hoje) {
    if (!NOMES[p.tipo]) return p;
    var d = ler(), ano = anoDe(p, hoje), antigo = p.numero && achar(d, p.tipo, p.numeroUnidade, p.numero);
    if (antigo && antigo.unidade === p.unidade && antigo.ano === ano) preencher(antigo, p);
    else {
      if (antigo) antigo.anulado = true;
      var k = sequencia(p.tipo, p.unidade, ano), n = Math.max(d.prox[k] || 1, maior(d, p.tipo, p.unidade, ano) + 1);
      var item = { tipo: p.tipo, unidade: p.unidade, ano: ano, n: n };
      preencher(item, p); d.itens.push(item); d.prox[k] = n + 1;
      p.numero = num(n, ano); p.numeroUnidade = p.unidade;
    }
    gravar(d);
    return p;
  }
  // troca de unidade logo após gerar: se era o último da sequência, o número volta a ficar livre; senão fica anulado
  function liberar(p) {
    if (!p.numero) return;
    var d = ler(), i = achar(d, p.tipo, p.numeroUnidade, p.numero);
    if (i) {
      var k = sequencia(i.tipo, i.unidade, i.ano);
      if (d.prox[k] === i.n + 1 && maior(d, i.tipo, i.unidade, i.ano) === i.n) { d.itens.splice(d.itens.indexOf(i), 1); d.prox[k] = i.n; }
      else i.anulado = true;
      gravar(d);
    }
    delete p.numero; delete p.numeroUnidade;
  }

  function norm(x) { return String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  // "documentos emitidos", "ofícios emitidos", "próximo ofício: 47", "anular encaminhamento 3" -> { acao, tipo, n, ano } | null
  function comando(texto) {
    var s = norm(texto).replace(/[?!.]+$/g, '').replace(/\s+/g, ' ').trim(), m;
    if ((m = /^(?:(?:ver|mostrar|mostre|listar|liste) )?(?:(?:os )?(?:documentos|oficios|encaminhamentos) emitidos|registro de (?:emitidos|documentos|oficios|encaminhamentos))$/.exec(s)))
      return { acao: 'ver', tipo: /oficio/.test(s) ? 'oficio' : /encaminhamento/.test(s) ? 'encaminhamento' : '' };
    if ((m = /^(?:o )?proximo (?:numero (?:de|do) )?(oficio|encaminhamento) ?(?::|=|e|sera)? ?(?:o )?(?:numero |n[ºo°.]* ?)?(\d{1,4})$/.exec(s)))
      return { acao: 'proximo', tipo: m[1], n: +m[2] };
    if ((m = /^anular (?:o )?(oficio|encaminhamento) ?(?:numero |n[ºo°.]* ?)?(\d{1,4})(?:\/(\d{4}))?$/.exec(s)))
      return { acao: 'anular', tipo: m[1], n: +m[2], ano: m[3] ? +m[3] : 0 };
    return null;
  }

  function nomeUnidade(id) { var U = root.PaulusUnidades; return U && U.lista[id] ? U.lista[id].nome : id; }
  // executa o comando na unidade atual e devolve o texto da resposta
  function executar(c, unidade, hoje) {
    var d = ler(), ano = (hoje || new Date()).getFullYear();
    if (c.acao === 'proximo') {
      var usado = maior(d, c.tipo, unidade, ano);
      if (c.n <= usado) return 'Não mudei: já há ' + NOMES[c.tipo].toLowerCase() + ' nº ' + num(usado, ano) + ' registrado em ' + nomeUnidade(unidade) + '. O próximo precisa ser maior.';
      d.prox[sequencia(c.tipo, unidade, ano)] = Math.max(1, c.n); gravar(d);
      return 'Próximo ' + NOMES[c.tipo].toLowerCase() + ' de ' + nomeUnidade(unidade) + ': nº ' + num(Math.max(1, c.n), ano) + '.';
    }
    if (c.acao === 'anular') {
      var i = achar(d, c.tipo, unidade, num(c.n, c.ano || ano));
      if (!i) return 'Não achei ' + NOMES[c.tipo].toLowerCase() + ' nº ' + num(c.n, c.ano || ano) + ' em ' + nomeUnidade(unidade) + '.';
      i.anulado = true; gravar(d);
      return NOMES[c.tipo] + ' nº ' + num(i.n, i.ano) + ' anulado. O número não será reutilizado.';
    }
    var l = d.itens.filter(function (i) { return !c.tipo || i.tipo === c.tipo; });
    if (!l.length) return 'Nada emitido ainda neste aparelho.\nPara continuar uma numeração que já existe, digite "próximo ofício: 47" (ou "próximo encaminhamento: …").';
    return 'Emitidos neste aparelho (' + l.length + '), mais recentes primeiro:\n' + l.slice().reverse().slice(0, 30).map(function (i) {
      return '• ' + NOMES[i.tipo] + ' ' + num(i.n, i.ano) + ' · ' + (i.unidade === 'cras' ? 'CRAS' : 'CAS') + ' · ' + i.data + (i.para ? ' · para ' + i.para : '') +
        (i.iniciais ? ' · ' + i.iniciais : '') + (i.assunto ? ' · ' + i.assunto : '') + (i.anulado ? ' · ANULADO' : '');
    }).join('\n') + (l.length > 30 ? '\n… os demais estão na planilha.' : '');
  }
  function csv() {
    function c(v) { v = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }
    return '\ufeff' + [['Tipo', 'Número', 'Unidade', 'Data', 'Destino', 'Iniciais', 'Assunto', 'Situação']].concat(ler().itens.map(function (i) {
      return [NOMES[i.tipo], num(i.n, i.ano), nomeUnidade(i.unidade), i.data, i.para, i.iniciais, i.assunto, i.anulado ? 'Anulado' : 'Emitido'];
    })).map(function (l) { return l.map(c).join(';'); }).join('\r\n');
  }

  root.PaulusEmitidos = { registrar: registrar, liberar: liberar, comando: comando, executar: executar, csv: csv, ler: ler };
})(typeof window !== 'undefined' ? window : globalThis);

// Busca de artigos científicos pelas palavras digitadas no chat. Uso individual, sem fins comerciais.
// A lista vem da API pública do Crossref (api.crossref.org), que aceita pedidos direto do navegador. O buscador da SciELO
// (search.scielo.org) bloqueia acesso automático, então ele NÃO é raspado: o Paulus só oferece o link para abrir a busca lá.
// Sai do aparelho apenas o assunto digitado; pedido com dado pessoal ou sinal de crise não passa por aqui (segue o fluxo normal do chat).
(function (root) {
  'use strict';
  var API = 'https://api.crossref.org/works';
  var PREFIXO_SCIELO = '10.1590'; // DOIs da SciELO Brasil

  var VERBO = '(?:busc(?:ar|a|que)|pesquis(?:ar|a|e)|procur(?:ar|a|e)|encontr(?:ar|a|e)|ach(?:ar|a|e))';
  var ARTIGOS = '(?:artigos cient[íi]ficos?|artigo cient[íi]fico|artigos acad[êe]micos|artigos)';

  // Devolve { assunto, scielo } ou null. "artigo 5 da LOAS" não entra: exige "artigos ... sobre", "artigos científicos" ou o nome da SciELO.
  function interpretar(texto) {
    var t = String(texto || '').replace(/\s+/g, ' ').trim().replace(/[?.!]+$/, '');
    var scielo = /\b(?:no|na|do|da)\s+sci ?elo\b/i.test(t);
    var semSite = t.replace(/\s*\b(?:no|na|do|da)\s+(?:sci ?elo|revistas cient[íi]ficas)\b/i, '').trim();
    var m = /^\/artigos\s+(.+)$/i.exec(semSite)
      || new RegExp('^(?:' + VERBO + '\\s+)?(?:por\\s+)?(?:artigos cient[íi]ficos|artigo cient[íi]fico|artigos acad[êe]micos)\\s+(?:(?:sobre|a respeito de|de|com)\\s+)?(.+)$', 'i').exec(semSite)
      || new RegExp('^(?:' + VERBO + '\\s+)?(?:por\\s+)?' + ARTIGOS + '\\s+(?:sobre|a respeito de)\\s+(.+)$', 'i').exec(semSite)
      || (scielo ? new RegExp('^' + VERBO + '\\s+(?:(?:por|sobre)\\s+)?(.+)$', 'i').exec(semSite) : null);
    if (!m) return null;
    var assunto = m[1].trim().slice(0, 200);
    return assunto.length < 3 ? null : { assunto: assunto, scielo: scielo };
  }

  function endereco(assunto, scielo) {
    return API + '?query.bibliographic=' + encodeURIComponent(assunto) +
      '&filter=type:journal-article' + (scielo ? ',prefix:' + PREFIXO_SCIELO : '') +
      '&rows=8&select=DOI,title,author,container-title,issued';
  }

  // Os títulos vêm às vezes com marcação (<i>, <sub>) e entidades: sai como texto simples.
  function limpar(s) {
    return String(s == null ? '' : s).replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  }

  function lerItens(json) {
    var itens = json && json.message && json.message.items;
    if (!Array.isArray(itens)) return [];
    return itens.map(function (i) {
      var autores = (i.author || []).map(function (a) { return limpar([a.given, a.family].filter(Boolean).join(' ') || a.name); }).filter(Boolean);
      var ano = i.issued && i.issued['date-parts'] && i.issued['date-parts'][0] && i.issued['date-parts'][0][0];
      return {
        titulo: limpar(i.title && i.title[0]),
        autores: autores.slice(0, 3).join('; ') + (autores.length > 3 ? ' et al.' : ''),
        revista: limpar(i['container-title'] && i['container-title'][0]),
        ano: ano ? String(ano) : '',
        url: i.DOI ? 'https://doi.org/' + encodeURI(i.DOI) : ''
      };
    }).filter(function (a) { return a.titulo && a.url; });
  }

  // Buscas que a pessoa abre no próprio navegador (nada é pedido por aqui).
  function links(assunto) {
    var q = encodeURIComponent(assunto);
    return [
      { nome: 'SciELO', url: 'https://search.scielo.org/?lang=pt&q=' + q },
      { nome: 'PePSIC', url: 'https://www.google.com/search?q=' + encodeURIComponent('site:pepsic.bvsalud.org ' + assunto) },
      { nome: 'BVS / LILACS', url: 'https://pesquisa.bvsalud.org/portal/?q=' + q },
      { nome: 'PubMed', url: 'https://pubmed.ncbi.nlm.nih.gov/?term=' + q },
      { nome: 'Google Acadêmico', url: 'https://scholar.google.com.br/scholar?q=' + q }
    ];
  }

  function buscar(assunto, scielo, fetchFn) {
    var f = fetchFn || function (u, o) { return fetch(u, o); };
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var tempo = ctl ? setTimeout(function () { ctl.abort(); }, 20000) : 0;
    return f(endereco(assunto, scielo), { credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctl ? ctl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (j) { clearTimeout(tempo); return lerItens(j); }, function (e) { clearTimeout(tempo); throw e; });
  }

  var api = { interpretar: interpretar, endereco: endereco, lerItens: lerItens, links: links, buscar: buscar };
  root.PaulusArtigos = api;
})(typeof self !== 'undefined' ? self : globalThis);

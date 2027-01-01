// Busca de artigos científicos pelas palavras digitadas no chat. Uso individual, sem fins comerciais.
// Consulta várias bases abertas ao mesmo tempo, direto do navegador: Crossref, Europe PMC, DOAJ e (só com chave própria) OpenAlex.
// Junta os resultados, tira repetidos, ordena por aderência ao assunto e mostra resumo, texto completo aberto, citações e referência.
// O buscador da SciELO (search.scielo.org) bloqueia acesso automático, então ele NÃO é raspado: o Paulus só oferece o link.
// Sai do aparelho apenas o assunto digitado; pedido com dado pessoal ou sinal de crise não passa por aqui (segue o fluxo normal do chat).
(function (root) {
  'use strict';
  var PREFIXO_SCIELO = '10.1590'; // DOIs da SciELO Brasil
  var LOTE = 30;                  // quantos cada base devolve por vez
  var POR_TELA = 10;
  var CHAVE_OA = 'paulus.artigos.openalex';
  var NOMES = { crossref: 'Crossref', europepmc: 'Europe PMC', doaj: 'DOAJ', openalex: 'OpenAlex' };

  // ------------------------------------------------------------ entender o pedido
  var VERBO = '(?:busc(?:ar|a|que)|pesquis(?:ar|a|e)|procur(?:ar|a|e)|encontr(?:ar|a|e)|ach(?:ar|a|e)|list(?:ar|a|e)|mostr(?:ar|a|e)|tra(?:z|zer|ga))';
  var PEDIDO = '(?:(?:por favor,? )?(?:(?:me )?(?:ajud(?:a|e|ar) a )?(?:me )?' + VERBO + '(?: para mim| pra mim)?|(?:eu )?(?:quero|preciso de|gostaria de)|tem|existem?|h[áa])\\s+)?(?:(?:por|uns|alguns|os|mais)\\s+)*';
  var CIENTIFICOS = '(?:artigos? cient[íi]ficos?|artigos? acad[êe]micos?|estudos cient[íi]ficos)';
  var FINALIDADE = '(?:\\s+(?:para|pra|pro)\\s+(?:o\\s+|a\\s+)?(?:meu|minha)\\s+(?:trabalho|tcc|pesquisa|artigo|relat[óo]rio|estudo|monografia))?';
  var LIGACAO = '(?:sobre|a respeito de|acerca de)';

  // Filtros escritos na própria frase. Cada um é retirado do assunto depois de lido.
  function extrairFiltros(t, anoAtual) {
    var f = {};
    function tira(re, fn) { var m = re.exec(t); if (!m) return; fn(m); t = (t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim(); }
    var fim = '(?![\\wÀ-ÿ])';
    tira(new RegExp(',?\\s*\\b(?:publicados?\\s+)?(?:(?:de|entre)\\s+)((?:19|20)\\d\\d)\\s+(?:a|até|e)\\s+((?:19|20)\\d\\d)' + fim, 'i'), function (m) { f.de = Math.min(+m[1], +m[2]); f.ate = Math.max(+m[1], +m[2]); });
    tira(new RegExp(',?\\s*\\b(?:publicados?\\s+)?(?:dos|nos)\\s+[úu]ltimos\\s+(\\d{1,2})\\s+anos' + fim, 'i'), function (m) { f.de = anoAtual - (+m[1]); });
    tira(new RegExp(',?\\s*\\b(?:publicados?\\s+)?(?:desde|a partir de)\\s+((?:19|20)\\d\\d)' + fim, 'i'), function (m) { f.de = +m[1]; });
    // idioma, gratuito e "recentes" também são palavras de assunto ("serviços gratuitos", "filhos mais novos"):
    // só viram filtro logo depois de "artigos"/"estudos", depois de vírgula ou fechando a frase.
    var SEGUE = '(?=\\s*(?:$|,|\\/|sobre\\b|a respeito|acerca|de acesso|com (?:acesso|pdf|texto)|mais (?:citad|recente)|s[óo] |apenas |somente |no sci|desde |dos [úu]ltimos))';
    var APOS = '(?<=(?:artigos?|estudos)(?:\\s+cient[íi]ficos|\\s+acad[êe]micos)?)';
    tira(new RegExp(',?\\s*\\b(?:em|no idioma)\\s+(portugu[êe]s|ingl[êe]s|espanhol)' + SEGUE, 'i'), function (m) { f.idioma = /^port/i.test(m[1]) ? 'pt' : /^ing/i.test(m[1]) ? 'en' : 'es'; });
    tira(new RegExp(',?\\s*\\b(?:(?:de|em|com)\\s+acesso\\s+(?:aberto|livre|gratuito)|com\\s+(?:o\\s+)?(?:pdf|texto completo)(?:\\s+(?:gr[áa]tis|gratuito|aberto))?|open access)' + fim, 'i'), function () { f.aberto = true; });
    tira(new RegExp('(?:' + APOS + '\\s+|,\\s*)(?:gratuitos|gr[áa]tis)' + SEGUE, 'i'), function () { f.aberto = true; });
    tira(new RegExp('(?:' + APOS + '\\s+|,\\s*(?:(?:os|as)\\s+)?)(?:(?:mais\\s+)?(?:recentes|atuais)|mais\\s+novos)' + SEGUE, 'i'), function () { f.ordem = 'recentes'; });
    tira(/\s+(?:(?:os|as)\s+)?mais\s+recentes$/i, function () { f.ordem = 'recentes'; });
    tira(new RegExp(',?\\s*\\b(?:(?:os|as)\\s+)?mais\\s+citad[oa]s' + fim, 'i'), function () { f.ordem = 'citados'; });
    tira(new RegExp(',?\\s*\\b(?:s[óo]|apenas|somente)\\s+(?:revis[õo]es(?:\\s+sistem[áa]ticas)?|meta-?an[áa]lises?)' + fim, 'i'), function () { f.revisao = true; });
    return { texto: t.replace(/[\s,;:-]+$/, '').trim(), filtros: f };
  }

  // Devolve { assunto, scielo, filtros? } ou null. "artigo 5 da LOAS" não entra: exige "artigos ... sobre", "artigos científicos" ou o nome da SciELO.
  function interpretar(texto, agora) {
    var t = String(texto || '').replace(/\s+/g, ' ').trim().replace(/[?.!]+$/, '');
    if (/^(?:\/artigos salvos|(?:(?:ver|abrir|mostrar|mostre)\s+)?(?:os\s+)?(?:meus artigos(?:\s+salvos)?|artigos salvos))$/i.test(t)) return { assunto: '', scielo: false, salvos: true };
    var scielo = /\b(?:no|na|do|da)\s+sci ?elo\b/i.test(t);
    var semSite = t.replace(/\s*\b(?:no|na|do|da)\s+(?:sci ?elo|revistas cient[íi]ficas)\b/i, '').trim();
    var x = extrairFiltros(semSite, (agora || new Date()).getFullYear());
    var s = x.texto;
    var m = /^\/artigos\s+(.+)$/i.exec(s)
      || new RegExp('^' + PEDIDO + CIENTIFICOS + '\\s+(?:(?:' + LIGACAO + '|de|com)\\s+)?(.+)$', 'i').exec(s)
      || new RegExp('^' + PEDIDO + '(?:um\\s+)?(?:artigos?|estudos)' + FINALIDADE + '\\s+' + LIGACAO + '\\s+(.+)$', 'i').exec(s)
      || new RegExp('^(?:o que (?:dizem|falam|mostram) (?:os )?(?:estudos|artigos)|o que (?:a literatura (?:cient[íi]fica )?|a ci[êe]ncia )(?:diz|fala|mostra)|quais (?:artigos|estudos) (?:falam|tratam|existem))\\s+(?:' + LIGACAO + '|de)\\s+(.+)$', 'i').exec(s)
      || (scielo ? new RegExp('^' + VERBO + '\\s+(?:(?:por|sobre)\\s+)?(.+)$', 'i').exec(s) : null);
    if (!m) return null;
    var assunto = m[1].trim().slice(0, 200);
    if (assunto.length < 3) return null;
    var r = { assunto: assunto, scielo: scielo };
    if (Object.keys(x.filtros).length) r.filtros = x.filtros;
    return r;
  }

  // ------------------------------------------------------------ texto
  function semAcento(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  // Títulos e resumos vêm com marcação (<i>, <jats:p>) e entidades: saem como texto simples.
  function limpar(s) {
    return String(s == null ? '' : s).replace(/<\/?[a-zA-Z][^>]*>/g, ' ')
      .replace(/&#(x?)([0-9a-f]+);/gi, function (m, x, n) { var c = parseInt(n, x ? 16 : 10); return c > 0 && c <= 0x10FFFF ? String.fromCodePoint(c) : ''; })
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ').replace(/ ([,.;:])/g, '$1').trim();
  }
  var VAZIAS = {};
  ('a o as os um uma uns umas de da do das dos em na no nas nos e ou para por com sem sobre entre que se ao aos à às como mais '
    + 'the of in on and or for to with a an from by at its their '
    + 'quais qual afeta afetam influencia influenciam pode podem').split(' ').forEach(function (p) { VAZIAS[semAcento(p)] = 1; });
  function palavras(s) { return semAcento(s).split(/[^a-z0-9]+/).filter(function (p) { return p.length > 1 && !VAZIAS[p]; }); }

  function termosDeBusca(s) { // como palavras(), mas sem tirar os acentos
    return String(s || '').toLowerCase().normalize('NFC').split(/[^a-z0-9à-öø-ÿ]+/).filter(function (p) { return p.length > 1 && !VAZIAS[semAcento(p)]; });
  }

  // Glossário do trabalho (psicologia e assistência social): a maior parte da literatura só aparece com os termos em inglês.
  var GLOSSARIO = [
    ['violencia contra a mulher', 'violence against women'], ['violencia contra mulheres', 'violence against women'], ['violencia domestica', 'domestic violence'],
    ['violencia sexual', 'sexual violence'], ['violencia', 'violence'], ['abuso sexual', 'sexual abuse'], ['maus tratos', 'maltreatment'], ['negligencia', 'neglect'],
    ['transtorno do espectro autista', 'autism spectrum disorder'], ['autismo', 'autism'], ['tdah', 'ADHD'], ['deficit de atencao', 'attention deficit'],
    ['saude mental', 'mental health'], ['atencao primaria', 'primary care'], ['atencao basica', 'primary care'], ['atencao psicossocial', 'psychosocial care'],
    ['assistencia social', 'social assistance'], ['protecao social', 'social protection'], ['vulnerabilidade social', 'social vulnerability'], ['vulnerabilidade', 'vulnerability'],
    ['transferencia de renda', 'cash transfer'], ['bolsa familia', 'Bolsa Familia'], ['inseguranca alimentar', 'food insecurity'], ['pobreza', 'poverty'], ['trabalho infantil', 'child labor'],
    ['situacao de rua', 'homelessness'], ['populacao de rua', 'homeless people'], ['refugiados', 'refugees'], ['migrantes', 'migrants'], ['migracao', 'migration'],
    ['povos indigenas', 'indigenous peoples'], ['indigenas', 'indigenous'], ['quilombolas', 'quilombola'], ['racismo', 'racism'],
    ['pessoas idosas', 'older adults'], ['idosos', 'older adults'], ['idoso', 'older adults'], ['envelhecimento', 'aging'], ['criancas', 'children'], ['crianca', 'child'],
    ['infancia', 'childhood'], ['infantil', 'child'], ['adolescentes', 'adolescents'], ['adolescencia', 'adolescence'], ['juventude', 'youth'], ['mulheres', 'women'], ['mulher', 'women'],
    ['maes', 'mothers'], ['familias', 'families'], ['familia', 'family'], ['escola', 'school'], ['deficiencia', 'disability'], ['gravidez', 'pregnancy'],
    ['ansiedade', 'anxiety'], ['depressao', 'depression'], ['suicidio', 'suicide'], ['autolesao', 'self-harm'], ['luto', 'grief'], ['estresse', 'stress'], ['trauma', 'trauma'],
    ['esgotamento profissional', 'burnout'], ['alcool e outras drogas', 'alcohol and drug use'], ['alcool', 'alcohol'], ['drogas', 'drug use'],
    ['avaliacao psicologica', 'psychological assessment'], ['psicologia social', 'social psychology'], ['psicologia', 'psychology'], ['psicologo', 'psychologist'],
    ['psicoterapia', 'psychotherapy'], ['terapia cognitivo comportamental', 'cognitive behavioral therapy'], ['intervencao', 'intervention'], ['prevencao', 'prevention'],
    ['acolhimento institucional', 'residential care'], ['adocao', 'adoption'], ['medidas socioeducativas', 'juvenile justice'], ['prisional', 'prison'],
    ['politicas publicas', 'public policy'], ['ideacao suicida', 'suicidal ideation'], ['transtorno de estresse pos traumatico', 'post-traumatic stress disorder'], ['transtornos mentais', 'mental disorders'], ['transtorno mental', 'mental disorder'],
    ['qualidade de vida', 'quality of life'], ['apoio social', 'social support'], ['rede de apoio', 'support network'], ['vinculos familiares', 'family bonds'], ['guarda compartilhada', 'shared custody'], ['alienacao parental', 'parental alienation'],
    ['violencia de genero', 'gender violence'], ['feminicidio', 'femicide'], ['exploracao sexual', 'sexual exploitation'], ['bullying', 'bullying'], ['evasao escolar', 'school dropout'], ['desemprego', 'unemployment'], ['habitacao', 'housing'],
    ['deficiencia intelectual', 'intellectual disability'], ['dependencia quimica', 'substance dependence'], ['demencia', 'dementia'], ['cuidadores', 'caregivers'], ['profissionais de saude', 'health professionals'], ['assistentes sociais', 'social workers'], ['servico social', 'social work'],
    ['parentalidade', 'parenting'], ['desenvolvimento infantil', 'child development'], ['primeira infancia', 'early childhood'], ['gravidez na adolescencia', 'teenage pregnancy'], ['redes sociais', 'social media'], ['pandemia', 'pandemic'], ['saude', 'health'], ['trabalhadores', 'workers'], ['brasil', 'Brazil'], ['amazonia', 'Amazon']
  ];
  var SIGLAS = { cras: 1, creas: 1, paif: 1, paefi: 1, suas: 1, sus: 1, caps: 1, roraima: 1, bpc: 1, loas: 1, eca: 1 };
  // Devolve o assunto em inglês só quando TODAS as palavras foram entendidas (consulta meio traduzida piora o resultado).
  function emIngles(assunto) {
    var t = ' ' + semAcento(assunto).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
    var achou = [], resto = t;
    GLOSSARIO.forEach(function (par) {
      var i = resto.indexOf(' ' + par[0] + ' ');
      if (i < 0) return;
      achou.push({ i: i, en: par[1], adj: par[0] === 'infantil' });
      resto = resto.slice(0, i + 1) + new Array(par[0].length + 1).join('_') + resto.slice(i + 1 + par[0].length);
    });
    if (!achou.length) return '';
    var sobras = resto.split(' ').filter(function (p) { return p && !/^_+$/.test(p) && !VAZIAS[p]; });
    if (sobras.some(function (p) { return !SIGLAS[p]; })) return '';
    var re = /[a-z0-9]+/g, m;
    while ((m = re.exec(resto))) if (SIGLAS[m[0]]) achou.push({ i: m.index - 1, en: m[0].toUpperCase() });
    achou.sort(function (a, b) { return a.i - b.i; });
    // "luto infantil" -> "child grief": em inglês o adjetivo vem antes
    achou.forEach(function (a, k) { if (a.adj && k) { achou[k] = achou[k - 1]; achou[k - 1] = a; } });
    return achou.map(function (a) { return a.en; }).join(' ');
  }

  // ------------------------------------------------------------ bases
  var q = encodeURIComponent;
  function http(u) { u = String(u || '').trim(); return /^https?:\/\/[^\s"'<>]+$/i.test(u) ? u : ''; }
  function doiLimpo(d) { return String(d || '').trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, '').toLowerCase(); }
  function primeiro(v) { return Array.isArray(v) ? v[0] : v; }
  var IDIOMAS = { por: 'pt', pt: 'pt', eng: 'en', en: 'en', spa: 'es', es: 'es', fre: 'fr', fr: 'fr', ger: 'de', de: 'de' };
  function idiomaDe(v) { return IDIOMAS[String(primeiro(v) || '').toLowerCase()] || ''; }
  function nomeSeparado(nome) { // "Ana Maria Silva" -> { nome, sobrenome }
    var n = limpar(nome), virg = n.split(',');
    if (virg.length > 1) return { sobrenome: virg[0].trim(), nome: virg.slice(1).join(' ').trim() };
    var p = n.split(' '), s = p.pop() || '';
    if (p.length && /^(?:filho|filha|j[úu]nior|jr\.?|neto|neta|sobrinho)$/i.test(s)) s = p.pop() + ' ' + s;
    return { sobrenome: s, nome: p.join(' ') };
  }
  function artigo(c) {
    var doi = doiLimpo(c.doi);
    var titulo = limpar(c.titulo).replace(/\.$/, '');
    var pessoas = (c.pessoas || []).filter(function (p) { return p && p.sobrenome; });
    var nomes = pessoas.map(function (p) { return [p.nome, p.sobrenome].filter(Boolean).join(' '); });
    var url = doi ? 'https://doi.org/' + encodeURI(doi) : http(c.url);
    return {
      titulo: titulo, doi: doi, url: url, pessoas: pessoas,
      autores: nomes.slice(0, 3).join('; ') + (nomes.length > 3 ? ' et al.' : ''),
      revista: limpar(c.revista), ano: c.ano ? String(c.ano) : '', volume: limpar(c.volume), numero: limpar(c.numero), paginas: limpar(c.paginas),
      resumo: limpar(c.resumo).replace(/^(?:abstract|resumo|resumen)\s*:\s*/i, ''),
      citacoes: c.citacoes > 0 ? +c.citacoes : 0, idioma: c.idioma || '', aberto: !!c.aberto, pdf: http(c.pdf), texto: http(c.texto),
      revisao: !!c.revisao || /\b(?:revis[ãa]o (?:sistem[áa]tica|integrativa|de escopo|da literatura|narrativa)|meta-?an[áa]lise|meta-?analysis|systematic review|scoping review|revisi[óo]n sistem[áa]tica)\b/i.test(titulo),
      retratado: !!c.retratado || /^(?:retracted|retraction)\b|^\[retracted/i.test(titulo),
      bases: [c.base]
    };
  }
  function lista(v) { return Array.isArray(v) ? v : []; }

  function lerCrossref(j) {
    return lista(j && j.message && j.message.items).map(function (i) {
      var ano = i.issued && i.issued['date-parts'] && i.issued['date-parts'][0] && i.issued['date-parts'][0][0];
      var lic = lista(i.license).some(function (l) { return /creativecommons\.org/i.test(l.URL || ''); });
      return artigo({ base: 'crossref', doi: i.DOI, titulo: primeiro(i.title), revista: primeiro(i['container-title']), ano: ano,
        pessoas: lista(i.author).map(function (a) { return a.family ? { nome: limpar(a.given), sobrenome: limpar(a.family) } : nomeSeparado(a.name); }),
        volume: i.volume, numero: i.issue, paginas: i.page, resumo: String(i.abstract || '').replace(/<jats:title>\s*(?:abstract|resumo|resumen)\s*<\/jats:title>/gi, ''), citacoes: i['is-referenced-by-count'], idioma: idiomaDe(i.language), aberto: lic,
        retratado: lista(i['updated-by']).some(function (u) { return /retract|withdraw/i.test(u.type || ''); }) });
    });
  }
  function lerEuropePmc(j) {
    return lista(j && j.resultList && j.resultList.result).map(function (i) {
      var urls = lista(i.fullTextUrlList && i.fullTextUrlList.fullTextUrl).filter(function (u) { return /^(?:OA|F)$/.test(u.availabilityCode || ''); });
      var de = function (estilo) { var u = urls.filter(function (x) { return x.documentStyle === estilo; })[0]; return u ? u.url : ''; };
      var info = i.journalInfo || {}, autores = lista(i.authorList && i.authorList.author);
      var tipos = lista(i.pubTypeList && i.pubTypeList.pubType).join(' ');
      return artigo({ base: 'europepmc', doi: i.doi, url: i.source && i.id ? 'https://europepmc.org/article/' + q(i.source) + '/' + q(i.id) : '',
        titulo: i.title, revista: info.journal && info.journal.title, ano: i.pubYear, volume: info.volume, numero: info.issue, paginas: i.pageInfo,
        pessoas: autores.length ? autores.map(function (a) { return a.lastName ? { nome: a.firstName || a.initials || '', sobrenome: a.lastName } : nomeSeparado(a.fullName || a.collectiveName); })
          : String(i.authorString || '').replace(/\.$/, '').split(',').map(function (n) { var p = n.trim().split(' '); var ini = p.length > 1 ? p.pop() : ''; return { nome: ini, sobrenome: p.join(' ') }; }),
        resumo: i.abstractText, citacoes: i.citedByCount, idioma: idiomaDe(i.language), aberto: i.isOpenAccess === 'Y' || urls.length > 0, pdf: de('pdf'), texto: de('html'),
        revisao: /review|meta-analysis/i.test(tipos), retratado: /retracted publication/i.test(tipos) });
    });
  }
  function lerDoaj(j) {
    return lista(j && j.results).map(function (r) {
      var b = r.bibjson || {}, rev = b.journal || {};
      var doi = lista(b.identifier).filter(function (i) { return /^doi$/i.test(i.type || ''); })[0];
      var link = lista(b.link).filter(function (l) { return l.type === 'fulltext'; })[0];
      var u = link ? link.url : '', ehPdf = /\.pdf(?:$|\?)|\/pdf\//i.test(u || '');
      var linguas = lista(rev.language);
      return artigo({ base: 'doaj', doi: doi && doi.id, url: u, titulo: b.title, revista: rev.title, ano: b.year, volume: rev.volume, numero: rev.number,
        paginas: [b.start_page, b.end_page].filter(Boolean).join('-'), pessoas: lista(b.author).map(function (a) { return nomeSeparado(a.name); }),
        resumo: b.abstract, idioma: linguas.length === 1 ? idiomaDe(linguas) : '', aberto: true, pdf: ehPdf ? u : '', texto: ehPdf ? '' : u });
    });
  }
  function resumoInvertido(ind) { // o OpenAlex entrega o resumo como { palavra: [posições] }
    var p = [];
    Object.keys(ind || {}).forEach(function (w) { lista(ind[w]).forEach(function (n) { if (n >= 0 && n < 2000) p[n] = w; }); });
    return p.filter(Boolean).join(' ');
  }
  function lerOpenAlex(j) {
    return lista(j && j.results).map(function (i) {
      var loc = i.primary_location || {}, oa = i.best_oa_location || {}, b = i.biblio || {};
      return artigo({ base: 'openalex', doi: i.doi, url: loc.landing_page_url, titulo: i.title || i.display_name, revista: loc.source && loc.source.display_name,
        ano: i.publication_year, volume: b.volume, numero: b.issue, paginas: [b.first_page, b.last_page].filter(Boolean).join('-'),
        pessoas: lista(i.authorships).map(function (a) { return nomeSeparado(a.author && a.author.display_name); }),
        resumo: resumoInvertido(i.abstract_inverted_index), citacoes: i.cited_by_count, idioma: idiomaDe(i.language),
        aberto: i.open_access && i.open_access.is_oa, pdf: oa.pdf_url, texto: i.open_access && i.open_access.oa_url, revisao: i.type === 'review', retratado: i.is_retracted });
    });
  }

  // Endereço de cada base. `p` é o número da página, começando em 0.
  function endereco(base, assunto, o, p) {
    o = o || {}; p = p || 0;
    var f = o.filtros || {};
    if (base === 'crossref') {
      var fc = ['type:journal-article'];
      if (o.scielo) fc.push('prefix:' + PREFIXO_SCIELO);
      if (f.de) fc.push('from-pub-date:' + f.de);
      if (f.ate) fc.push('until-pub-date:' + f.ate);
      return 'https://api.crossref.org/works?query.bibliographic=' + q(assunto) + '&filter=' + fc.join(',') + '&rows=' + LOTE + (p ? '&offset=' + p * LOTE : '');
    }
    if (base === 'europepmc') {
      var termos = termosDeBusca(assunto);
      var c = ['(' + (termos.length ? termos.join(o.amplo ? ' OR ' : ' AND ') : assunto.replace(/[^\wÀ-ÿ ]+/g, ' ')) + ')'];
      if (f.de || f.ate) c.push('PUB_YEAR:[' + (f.de || 1900) + ' TO ' + (f.ate || 2100) + ']');
      if (f.idioma) c.push('LANG:' + { pt: 'por', en: 'eng', es: 'spa' }[f.idioma]);
      if (f.aberto) c.push('OPEN_ACCESS:y');
      if (f.revisao) c.push('PUB_TYPE:review');
      return 'https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=' + q(c.join(' AND ')) + '&format=json&resultType=core&pageSize=' + LOTE * (p + 1);
    }
    if (base === 'doaj') {
      var t = termosDeBusca(assunto), busca = t.length ? t.join(o.amplo ? ' OR ' : ' AND ') : assunto.replace(/[^\wÀ-ÿ ]+/g, ' ');
      if (o.amplo && !(f.de || f.ate)) busca = '(' + busca + ')';
      if (f.de || f.ate) busca = '(' + busca + ') AND bibjson.year:[' + (f.de || 1900) + ' TO ' + (f.ate || 2100) + ']';
      return 'https://doaj.org/api/search/articles/' + q(busca) + '?pageSize=' + LOTE + '&page=' + (p + 1);
    }
    var fo = ['type:article|review'];
    if (f.de || f.ate) fo.push('publication_year:' + (f.de || 1900) + '-' + (f.ate || 2100));
    if (f.idioma) fo.push('language:' + f.idioma);
    if (f.aberto) fo.push('is_oa:true');
    return 'https://api.openalex.org/works?search=' + q(assunto) + '&filter=' + fo.join(',') + '&per_page=' + LOTE + '&page=' + (p + 1) + '&api_key=' + q(o.chave || '');
  }
  var LEITORES = { crossref: lerCrossref, europepmc: lerEuropePmc, doaj: lerDoaj, openalex: lerOpenAlex };

  // Respostas guardadas na memória por 10 minutos: ligar e desligar filtro não pede tudo de novo.
  var memoria = {}, VALIDADE = 600000;
  function pedir(url, base, fetchFn, prazo) {
    var guarda = !fetchFn, m = guarda && memoria[url];
    if (m && Date.now() - m.quando < VALIDADE) return Promise.resolve(m.itens);
    var f = fetchFn || function (u, o) { return fetch(u, o); };
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var tempo = ctl ? setTimeout(function () { ctl.abort(); }, prazo || 15000) : 0;
    return Promise.resolve().then(function () { return f(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctl ? ctl.signal : undefined }); })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (j) { clearTimeout(tempo); var itens = LEITORES[base](j).filter(function (a) { return a.titulo && a.url; }); if (guarda) memoria[url] = { quando: Date.now(), itens: itens }; return itens; },
        function (e) { clearTimeout(tempo); throw e; });
  }

  // ------------------------------------------------------------ juntar, filtrar, ordenar
  function chaveTitulo(a) { return semAcento(a.titulo).replace(/[^a-z0-9]+/g, ''); }
  function fundir(a, b) {
    ['doi', 'revista', 'ano', 'volume', 'numero', 'paginas', 'idioma', 'pdf', 'texto', 'autores'].forEach(function (k) { if (!a[k]) a[k] = b[k]; });
    if (b.resumo.length > a.resumo.length) a.resumo = b.resumo;
    if (b.pessoas.length > a.pessoas.length) { a.pessoas = b.pessoas; a.autores = b.autores; }
    if (a.doi) a.url = 'https://doi.org/' + encodeURI(a.doi);
    a.citacoes = Math.max(a.citacoes, b.citacoes);
    a.aberto = a.aberto || b.aberto; a.revisao = a.revisao || b.revisao; a.retratado = a.retratado || b.retratado;
    b.bases.forEach(function (x) { if (a.bases.indexOf(x) < 0) a.bases.push(x); });
    a.pontosBase += b.pontosBase;
  }
  // `listas`: uma por consulta, cada uma na ordem de relevância da própria base. A posição vira pontos (fusão recíproca).
  function juntar(listas) {
    var porDoi = {}, porTitulo = {}, todos = [];
    listas.forEach(function (l) {
      l.forEach(function (orig, pos) {
        var a = {}; Object.keys(orig).forEach(function (k) { a[k] = orig[k]; });
        a.bases = orig.bases.slice(); a.pontosBase = 20 / (20 + pos);
        var t = chaveTitulo(a), ja = a.doi && porDoi[a.doi];
        if (!ja && t.length > 25) { var c = porTitulo[t]; if (c && (!a.doi || !c.doi || c.ano === a.ano)) ja = c; }
        if (ja) fundir(ja, a); else { todos.push(a); ja = a; }
        if (ja.doi) porDoi[ja.doi] = ja;
        if (t) porTitulo[t] = ja;
      });
    });
    return todos;
  }
  function raiz(p) { return p.length > 5 ? p.slice(0, Math.max(5, p.length - 2)) : p; }
  function cobertura(termos, texto) {
    if (!termos.length) return 0;
    var t = ' ' + palavras(texto).join(' ');
    return termos.filter(function (w) { return t.indexOf(' ' + raiz(w)) >= 0; }).length / termos.length;
  }
  function filtrar(itens, o) {
    var f = o.filtros || {};
    return itens.filter(function (a) {
      if (o.scielo && a.doi.indexOf(PREFIXO_SCIELO + '/') !== 0) return false;
      if ((f.de || f.ate) && (!a.ano || (f.de && +a.ano < f.de) || (f.ate && +a.ano > f.ate))) return false;
      if (f.idioma && a.idioma !== f.idioma && !(a.idioma === '' && idiomaDoTexto(a.titulo + ' ' + a.resumo) === f.idioma)) return false;
      if (f.aberto && !a.aberto) return false;
      if (f.revisao && !a.revisao) return false;
      return true;
    });
  }
  function idiomaDoTexto(s) {
    var t = ' ' + String(s).toLowerCase().replace(/[^a-zà-ÿ]+/g, ' ') + ' ';
    var conta = function (l) { return l.split(' ').reduce(function (n, w) { return n + t.split(' ' + w + ' ').length - 1; }, 0); };
    var pt = conta('de da do em uma não com os das dos na no'), en = conta('the of and in with for on from'), es = conta('el la los las del una con y en');
    var max = Math.max(pt, en, es);
    if (!max) return /[ãõç]/.test(t) ? 'pt' : '';
    return (/[ãõ]/.test(t) && pt >= es) || pt === max ? 'pt' : en === max ? 'en' : 'es';
  }
  function ordenar(itens, assunto, o, anoAtual) {
    var pt = palavras(assunto), en = palavras(o.ingles || '');
    var ano = anoAtual || new Date().getFullYear();
    var exatas = [pt, en].filter(function (l) { return l.length > 1; }).map(function (l) { return ' ' + l.join(' ') + ' '; });
    var temExata = function (texto) { var t = ' ' + palavras(texto).join(' ') + ' '; return exatas.some(function (e) { return t.indexOf(e) >= 0; }); };
    itens.forEach(function (a) {
      var tit = Math.max(cobertura(pt, a.titulo), cobertura(en, a.titulo));
      var tudo = a.titulo + ' ' + a.resumo;
      a.aderencia = Math.max(cobertura(pt, tudo), cobertura(en, tudo));
      a.nota = 4 * tit + 2 * a.aderencia + (temExata(a.titulo) ? 1.5 : temExata(a.resumo) ? 0.7 : 0) + Math.min(a.pontosBase, 2.5) + 0.5 * Math.log(1 + a.citacoes) / Math.LN10
        + (a.ano ? Math.max(0, 1 - (ano - a.ano) / 15) * 0.6 : 0) + (a.aberto ? 0.3 : 0) + (a.resumo ? 0.3 : 0) - (a.retratado ? 10 : 0);
    });
    var bons = itens.filter(function (a) { return a.aderencia >= 0.5; });
    var usar = bons.length >= 3 ? bons : itens.slice();
    var ordem = (o.filtros || {}).ordem;
    return usar.sort(function (a, b) {
      if (ordem === 'citados') return b.citacoes - a.citacoes || b.nota - a.nota;
      if (ordem === 'recentes') return (+b.ano || 0) - (+a.ano || 0) || b.nota - a.nota;
      return b.nota - a.nota;
    });
  }

  // Consulta as bases em paralelo. Uma base fora do ar não derruba as outras.
  // Devolve { itens, ok: [bases], falhas: [bases], ingles, pagina, listas }. `anterior` acrescenta a página seguinte.
  function buscar(assunto, o, fetchFn, anterior) {
    o = o || {};
    var f = o.filtros || {};
    var ingles = f.idioma === 'pt' || f.idioma === 'es' ? '' : emIngles(assunto);
    if (semAcento(ingles) === semAcento(assunto)) ingles = '';
    var op = { scielo: o.scielo, filtros: f, chave: o.chave, ingles: ingles };
    var pagina = anterior ? anterior.pagina + 1 : 0;
    var bases = ['crossref', 'europepmc', 'doaj'].concat(o.chave ? ['openalex'] : []);
    var consultas = ingles ? [assunto, ingles] : [assunto];
    var ok = {}, falhas = {};
    // dentro de uma base as consultas vão uma de cada vez (o Crossref público só aceita uma por vez)
    var porBase = bases.map(function (base) {
      return consultas.reduce(function (antes, c) {
        return antes.then(function (acum) {
          return pedir(endereco(base, c, op, pagina), base, fetchFn).then(function (l) {
            ok[base] = 1;
            // nada com todas as palavras juntas: pede de novo aceitando parte delas (a ordem por aderência segura o que foge do assunto)
            if (l.length || pagina || (base !== 'europepmc' && base !== 'doaj') || termosDeBusca(c).length < 3) return acum.concat([l]);
            var largo = { scielo: op.scielo, filtros: f, amplo: true };
            return pedir(endereco(base, c, largo, 0), base, fetchFn).then(function (l2) { return acum.concat([l2]); }, function () { return acum; });
          }, function () { falhas[base] = 1; return acum; });
        });
      }, Promise.resolve([]));
    });
    return Promise.all(porBase).then(function (r) {
      var novas = r.reduce(function (a, l) { return a.concat(l); }, []);
      if (!Object.keys(ok).length) throw new Error('nenhuma base respondeu');
      var listas = (anterior ? anterior.listas : []).concat(novas);
      var itens = ordenar(filtrar(juntar(listas), op), assunto, op);
      if (anterior) { // o que já está na tela não muda de lugar
        var chave = function (a) { return a.doi || chaveTitulo(a); }, visto = {};
        anterior.itens.forEach(function (a) { visto[chave(a)] = 1; });
        itens = anterior.itens.concat(itens.filter(function (a) { return !visto[chave(a)]; }));
      }
      return { itens: itens, ok: bases.filter(function (b) { return ok[b]; }), falhas: bases.filter(function (b) { return !ok[b] && falhas[b]; }), ingles: ingles, pagina: pagina, listas: listas };
    });
  }

  // ------------------------------------------------------------ referência e exportação
  function iniciais(nome) { return String(nome || '').split(/[\s.]+/).filter(Boolean).map(function (p) { return p.split('-').map(function (x) { return x.charAt(0).toUpperCase() + '.'; }).join('-'); }).join(' '); }
  function apa(a) { // APA 7, gerada dos metadados da base: conferir antes de usar
    var au = a.pessoas.map(function (p) { var i = iniciais(p.nome); return p.sobrenome + (i ? ', ' + i : ''); });
    if (au.length > 20) au = au.slice(0, 19).concat(['. . . ' + au[au.length - 1]]);
    var autores = au.length > 1 ? au.slice(0, -1).join(', ') + (/^\. \. \./.test(au[au.length - 1]) ? ', ' : ', & ') + au[au.length - 1] : (au[0] || '');
    var data = '(' + (a.ano || 's.d.') + ').';
    var titulo = a.titulo + (/[?!.]$/.test(a.titulo) ? '' : '.');
    var fonte = [a.revista, a.volume ? a.volume + (a.numero ? '(' + a.numero + ')' : '') : '', a.paginas.replace('-', '–')].filter(Boolean).join(', ');
    var cabeca = autores ? autores + (/\.$/.test(autores) ? '' : '.') + ' ' + data + ' ' + titulo : titulo + ' ' + data;
    return cabeca + (fonte ? ' ' + fonte + '.' : '') + ' ' + a.url;
  }
  var MESES = ['jan.', 'fev.', 'mar.', 'abr.', 'maio', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
  function abnt(a, hoje) { // NBR 6023, texto simples (o destaque do nome da revista é feito no editor)
    var au = a.pessoas.map(function (p) { return p.sobrenome.toLocaleUpperCase('pt-BR') + (p.nome ? ', ' + p.nome : ''); });
    var autores = au.length > 3 ? au[0] + ' et al.' : au.join('; ');
    var d = hoje || new Date();
    var fonte = [a.revista, a.volume ? 'v. ' + a.volume : '', a.numero ? 'n. ' + a.numero : '', a.paginas ? 'p. ' + a.paginas : '', a.ano || '[s. d.]'].filter(Boolean).join(', ');
    return (autores ? autores + (/\.$/.test(autores) ? ' ' : '. ') : '') + a.titulo + (/[?!.]$/.test(a.titulo) ? ' ' : '. ') + fonte + '.'
      + (a.doi ? ' DOI: ' + a.doi + '.' : '') + ' Disponível em: ' + a.url + '. Acesso em: ' + d.getDate() + ' ' + MESES[d.getMonth()] + ' ' + d.getFullYear() + '.';
  }
  var CHAVE_SALVOS = 'paulus.artigos.salvos', CHAVE_FORMATO = 'paulus.artigos.formato', MAX_SALVOS = 200;
  function mesmo(a, b) { return a.doi ? a.doi === b.doi : chaveTitulo(a) === chaveTitulo(b); }
  function lerSalvos() {
    try { return lista(JSON.parse(root.localStorage.getItem(CHAVE_SALVOS))).filter(function (a) { return a && typeof a.titulo === 'string' && http(a.url) && Array.isArray(a.pessoas); }); } catch (e) { return []; }
  }
  // Salva ou tira da lista. Devolve false se o aparelho não deixou gravar (modo privado, sem espaço ou lista cheia).
  function alternarSalvo(a) {
    var l = lerSalvos(), sem = l.filter(function (s) { return !mesmo(s, a); });
    if (sem.length === l.length) { if (l.length >= MAX_SALVOS) return false; sem = [a].concat(l); }
    try { root.localStorage.setItem(CHAVE_SALVOS, JSON.stringify(sem)); return true; } catch (e) { return false; }
  }

  function ris(itens) { // importa no Zotero, Mendeley e EndNote
    return itens.map(function (a) {
      var l = ['TY  - JOUR', 'TI  - ' + a.titulo].concat(a.pessoas.map(function (p) { return 'AU  - ' + p.sobrenome + (p.nome ? ', ' + p.nome : ''); }));
      var pg = a.paginas.split('-');
      [['JO', a.revista], ['PY', a.ano], ['VL', a.volume], ['IS', a.numero], ['SP', pg[0]], ['EP', pg[1]], ['DO', a.doi], ['UR', a.url], ['AB', a.resumo]]
        .forEach(function (c) { if (c[1]) l.push(c[0] + '  - ' + c[1]); });
      return l.concat(['ER  - ']).join('\r\n');
    }).join('\r\n\r\n') + '\r\n';
  }

  // Buscas que a pessoa abre no próprio navegador (nada é pedido por aqui).
  function links(assunto) {
    var e = q(assunto);
    return [
      { nome: 'SciELO', url: 'https://search.scielo.org/?lang=pt&q=' + e },
      { nome: 'PePSIC', url: 'https://www.google.com/search?q=' + q('site:pepsic.bvsalud.org ' + assunto) },
      { nome: 'BVS / LILACS', url: 'https://pesquisa.bvsalud.org/portal/?q=' + e },
      { nome: 'PubMed', url: 'https://pubmed.ncbi.nlm.nih.gov/?term=' + q(emIngles(assunto) || assunto) },
      { nome: 'CAPES Periódicos', url: 'https://www.periodicos.capes.gov.br/index.php/acervo/buscador.html?q=' + e },
      { nome: 'Google Acadêmico', url: 'https://scholar.google.com.br/scholar?q=' + e }
    ];
  }

  // ------------------------------------------------------------ síntese pela IA, só com os resumos
  var MAX_SINTESE = 8, MAX_BLOCO = 880; // um bloco por artigo, menor que o trecho do Worker: código e resumo não se separam
  // Monta o "documento" que vai à IA. Entram só artigos com resumo e não retratados; `aceita` descarta bloco que o filtro de dados pessoais barraria.
  function dossie(itens, aceita) {
    var usados = [], blocos = [];
    itens.forEach(function (a) {
      if (usados.length >= MAX_SINTESE || a.retratado || a.resumo.length < 80) return;
      var codigo = 'A' + (usados.length + 1);
      var cab = '[' + codigo + '] ' + (a.pessoas[0] ? a.pessoas[0].sobrenome + (a.pessoas.length > 1 ? ' et al.' : '') : 'Sem autor') + ' (' + (a.ano || 's.d.') + '). ' + a.titulo.slice(0, 220) + '. Resumo: ';
      var sobra = MAX_BLOCO - cab.length, r = a.resumo.length > sobra ? a.resumo.slice(0, sobra - 4).replace(/\s+\S*$/, '') + ' ...' : a.resumo;
      if (aceita && !aceita(cab + r)) return;
      usados.push({ codigo: codigo, artigo: a }); blocos.push(cab + r);
    });
    return { usados: usados, documento: { nome: 'resumos de artigos científicos', texto: blocos.join('\n\n') } };
  }
  function perguntaSintese(assunto) {
    return 'Usando só os resumos do documento anexado, sintetize o que esses artigos dizem sobre "' + assunto + '": pontos em comum, divergências e lacunas. '
      + 'Depois de cada afirmação, indique o código do artigo entre colchetes, como [A1]. Não use outra fonte nem conhecimento de fora, e não invente número.';
  }
  // Códigos citados na resposta: quantos existem e quais foram inventados.
  function conferirCodigos(texto, usados) {
    var ha = {}, certos = {}, falsos = {}, re = /\bA(\d{1,2})\b/g, m;
    usados.forEach(function (u) { ha[u.codigo] = 1; });
    while ((m = re.exec(String(texto)))) (ha['A' + m[1]] ? certos : falsos)['A' + m[1]] = 1;
    return { certos: Object.keys(certos), falsos: Object.keys(falsos) };
  }

  // ------------------------------------------------------------ síntese no aparelho (não gasta cota de IA)
  // Não interpreta nem reescreve: separa frases que já estão nos resumos, então não há como inventar achado.
  var MAX_LOCAL = 20;
  var PISTAS_CONCLUSAO = [[/\b(?:conclui(?:-se|mos)?|conclus[ãa]o|conclus[õo]es|considera[çc][õo]es finais|conclu(?:de|ded|sion|sions)|se concluye|conclusi[óo]n)\b/i, 5],
    [/\b(?:resultados?|achados|findings|results)\b/i, 3], [/\b(?:indica\w*|evidencia\w*|evidenciou|mostra\w*|revela\w*|apontam|apontaram|sugere\w*|demonstra\w*|identificou-se|verificou-se|observou-se|suggests?|shows?|showed|revealed|indicates?|found)\b/i, 2]];
  var PISTA_LACUNA = /\b(?:lacunas?|escassez|escass[oa]s|poucos estudos|novos estudos|novas pesquisas|(?:estudos|pesquisas) futur[oa]s|limita[çc][õãa]\w*|further (?:research|studies)|future (?:research|studies)|limitations?|gaps?|little is known|scarc\w+)\b/i;
  var METODOS = [['revisão da literatura ou meta-análise', /revis[ãa]o (?:sistem[áa]tica|integrativa|de escopo|da literatura|narrativa|bibliogr[áa]fica)|meta-?an[áa]lise|meta-?analysis|(?:systematic|scoping|literature|integrative|narrative) review/i],
    ['abordagem qualitativa', /qualitativ|entrevistas?|grupos? foca(?:l|is)|interviews?|focus groups?/i], ['abordagem quantitativa', /quantitativ|transversal|cross-sectional|question[áa]rios?|questionnaires?|regress[ãa]o|regression|survey/i],
    ['estudo longitudinal ou de intervenção', /longitudinal|coorte|cohort|ensaio cl[íi]nico|randomi[sz]|quase-experiment/i], ['estudo de caso ou relato de experiência', /estudo de caso|relato de (?:caso|experi[êe]ncia)|case (?:study|report)/i],
    ['pesquisa documental ou ensaio teórico', /documental|ensaio te[óo]rico|estudo te[óo]rico|theoretical/i]];
  // palavras de qualquer resumo: não servem como tema
  var GENERICAS = {};
  ('estudo estudos pesquisa pesquisas artigo artigos trabalho objetivo objetivos metodo metodos metodologia resultado resultados conclusao conclusoes analise analises analisar analisou foram foi ser sao estao esta este esta estes estas esse essa isso '
    + 'partir bem tambem apresenta apresentam apresentar apresentados sendo entre sobre forma formas meio qual quais quando onde pode podem deve devem tem ter sua suas seu seus pelo pela pelos pelas nao mais menos muito apos ainda alem assim como '
    + 'realizado realizada realizados realizadas realizou utilizado utilizada utilizou atraves relacao relacionados relacionadas diferentes importante importancia necessidade discute discutir investigar compreender identificar identificou verificar descrever presente revisao literatura '
    + 'discussao discutidos qualitativo qualitativa quantitativo quantitativa descritivo descritiva exploratorio exploratoria amostra participantes dados contexto processo '
    + 'study studies research paper article aim aims objective objectives method methods results conclusion conclusions analysis were was are been being has have had this that these those which who whom their there then than also may can could would should more most such used using use among between through however within '
    + 'los las del una con este esta estos fue fueron son sus como mas pero entre sobre objetivo resultados metodo conclusiones estudio investigacion').split(' ').forEach(function (p) { GENERICAS[p] = 1; });

  function frases(texto) {
    var t = String(texto).replace(/\b(et al|p\.ex|ex|dr|dra|prof|fig|vs|i\.e|e\.g|cf|n)\./gi, '$1\u0001').replace(/(\d)\.(\d)/g, '$1\u0001$2');
    return (t.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || []).map(function (f) { return f.replace(/\u0001/g, '.').trim(); }).filter(function (f) { return f.length > 30; });
  }
  function destaque(resumo) { // a frase que mais parece conclusão; sem pista nenhuma, a última (é onde os resumos costumam concluir)
    var fs = frases(resumo), melhor = '', nota = 0;
    fs.forEach(function (f, i) {
      var n = PISTAS_CONCLUSAO.reduce(function (s, p) { return s + (p[0].test(f) ? p[1] : 0); }, 0);
      if (!n) return;
      n += i / fs.length - (/\b(?:objetiv|objective|aim(?:ed|s)?\b)/i.test(f) ? 3 : 0);
      if (n > nota) { nota = n; melhor = f; }
    });
    var f = melhor || fs[fs.length - 1] || String(resumo);
    return { frase: f.length > 420 ? f.slice(0, 420).replace(/\s+\S*$/, '') + ' ...' : f, comPista: !!melhor };
  }
  // Expressões (1 ou 2 palavras) que aparecem em mais de um resumo, fora as do próprio assunto.
  function temas(usados, assunto) {
    var doAssunto = {}; palavras(assunto + ' ' + emIngles(assunto)).forEach(function (p) { doAssunto[raiz(p)] = 1; });
    var mapa = {};
    usados.forEach(function (u) {
      var visto = {};
      (u.artigo.titulo + '. ' + u.artigo.resumo).split(/[.,;:!?()\[\]"“”]+/).forEach(function (trecho) {
        var ant = null;
        trecho.split(/\s+/).forEach(function (bruta) {
          var forma = bruta.toLowerCase().replace(/^[^a-zà-ÿ]+|[^a-zà-ÿ]+$/g, ''), p = semAcento(forma);
          if (p.length < 4 || VAZIAS[p] || GENERICAS[p] || doAssunto[raiz(p)]) { ant = null; return; }
          var k = p.replace(/s$/, ''), atual = { k: k, forma: forma };
          [atual].concat(ant ? [{ k: ant.k + ' ' + k, forma: ant.forma + ' ' + forma }] : []).forEach(function (x) {
            if (visto[x.k]) return; visto[x.k] = 1;
            (mapa[x.k] = mapa[x.k] || { tema: x.forma, codigos: [] }).codigos.push(u.codigo);
          });
          ant = atual;
        });
      });
    });
    var todos = Object.keys(mapa).map(function (k) { return { k: k, tema: mapa[k].tema, codigos: mapa[k].codigos }; })
      .filter(function (t) { return t.codigos.length >= 2; })
      // mais artigos primeiro; no empate, a expressão de duas palavras informa mais
      .sort(function (a, b) { return b.codigos.length - a.codigos.length || b.k.split(' ').length - a.k.split(' ').length || a.k.localeCompare(b.k); });
    var escolhidos = [];
    todos.forEach(function (t) {
      var repetido = escolhidos.some(function (e) { return t.k.split(' ').some(function (p) { return e.k.split(' ').indexOf(p) >= 0; }); });
      if (!repetido && escolhidos.length < 6) escolhidos.push(t);
    });
    return escolhidos.map(function (t) { return { tema: t.tema, codigos: t.codigos }; });
  }
  function sinteseLocal(itens, assunto) {
    var usados = [];
    itens.forEach(function (a) { if (usados.length < MAX_LOCAL && !a.retratado && a.resumo.length >= 80) usados.push({ codigo: 'A' + (usados.length + 1), artigo: a }); });
    var achados = [], lacunas = [];
    usados.forEach(function (u) {
      var d = destaque(u.artigo.resumo);
      achados.push({ codigo: u.codigo, frase: d.frase, comPista: d.comPista });
      var l = frases(u.artigo.resumo).filter(function (f) { return PISTA_LACUNA.test(f) && f !== d.frase; })[0];
      if (l) lacunas.push({ codigo: u.codigo, frase: l.slice(0, 420) });
    });
    var metodos = METODOS.map(function (m) { return { nome: m[0], codigos: usados.filter(function (u) { return m[1].test(u.artigo.titulo + ' ' + u.artigo.resumo); }).map(function (u) { return u.codigo; }) }; })
      .filter(function (m) { return m.codigos.length; });
    return { usados: usados, temas: temas(usados, assunto), metodos: metodos, achados: achados, lacunas: lacunas };
  }
  // A mesma síntese em texto, para a tela, copiar e salvar a conversa.
  function secoesLocais(s) {
    var cods = function (c) { return '[' + c.join(', ') + ']'; };
    return [
      { nome: 'Temas que se repetem', linhas: s.temas.map(function (t) { return t.tema + ' ' + cods(t.codigos); }) },
      { nome: 'Tipos de estudo citados nos resumos', linhas: s.metodos.map(function (m) { return m.nome + ': ' + m.codigos.length + ' ' + cods(m.codigos); }) },
      { nome: 'O que cada um conclui (frases dos próprios resumos)', linhas: s.achados.map(function (a) { return '[' + a.codigo + '] ' + (a.comPista ? '' : '(última frase do resumo) ') + '“' + a.frase + '”'; }) },
      { nome: 'Lacunas e limites citados pelos autores', linhas: s.lacunas.map(function (a) { return '[' + a.codigo + '] “' + a.frase + '”'; }) }
    ].filter(function (x) { return x.linhas.length; });
  }

  // ------------------------------------------------------------ tela
  // `corpo` é o elemento da mensagem; `amb` = { h, copiar(texto), baixar(nome, texto), aoMostrar(textoDaConversa), estado(e) }
  // Para o resumo dos achados (opcional): amb.resumir(pergunta, documento) -> Promise da resposta do Paulus; amb.pintar(el, texto); amb.aceita(trecho)
  function painel(corpo, pedido, amb) {
    var h = amb.h, res = null, visiveis = POR_TELA, ocupado = false, falhou = false, sintese = null, local = null, guardadas = {};
    var op = { scielo: !!pedido.scielo, filtros: {} };
    Object.keys(pedido.filtros || {}).forEach(function (k) { op.filtros[k] = pedido.filtros[k]; });
    var anoAtual = new Date().getFullYear();
    var verSalvos = !!pedido.salvos;

    function formato() { try { return root.localStorage.getItem(CHAVE_FORMATO) === 'apa' ? 'apa' : 'abnt'; } catch (e) { return formatoNaMemoria; } }
    var formatoNaMemoria = 'abnt';
    function ref(a) { return formato() === 'apa' ? apa(a) : abnt(a); }
    function trocarFormato() {
      formatoNaMemoria = formato() === 'apa' ? 'abnt' : 'apa';
      try { root.localStorage.setItem(CHAVE_FORMATO, formatoNaMemoria); } catch (e) { /* vale só enquanto a tela estiver aberta */ }
      desenhar(); anunciar();
    }
    function chaveOA() { try { return root.localStorage.getItem(CHAVE_OA) || ''; } catch (e) { return ''; } }
    function bt(rotulo, fn, titulo) { return h('button', { type: 'button', text: rotulo, title: titulo || rotulo, on: { click: fn } }); }
    function copiou(botao, texto) {
      var antes = botao.textContent;
      amb.copiar(texto).then(function () { botao.textContent = 'Copiado'; }, function () { botao.textContent = 'Não copiou'; })
        .then(function () { setTimeout(function () { botao.textContent = antes; }, 1800); });
    }
    function filtro(rotulo, ativo, alterna) {
      var b = bt(rotulo, function () { if (ocupado) return; alterna(); rodar(); });
      b.setAttribute('aria-pressed', ativo ? 'true' : 'false'); if (ativo) b.className = 'on';
      return b;
    }
    function barraFiltros() {
      var f = op.filtros;
      return h('div', { class: 'ac' }, [
        filtro('Últimos 5 anos', f.de === anoAtual - 5 && !f.ate, function () { if (f.de === anoAtual - 5 && !f.ate) delete f.de; else { f.de = anoAtual - 5; delete f.ate; } }),
        filtro('Em português', f.idioma === 'pt', function () { if (f.idioma === 'pt') delete f.idioma; else f.idioma = 'pt'; }),
        filtro('Acesso aberto', f.aberto, function () { f.aberto = !f.aberto; }),
        filtro('Revisões', f.revisao, function () { f.revisao = !f.revisao; }),
        filtro('Mais citados', f.ordem === 'citados', function () { f.ordem = f.ordem === 'citados' ? '' : 'citados'; }),
        filtro('Mais recentes', f.ordem === 'recentes', function () { f.ordem = f.ordem === 'recentes' ? '' : 'recentes'; }),
        filtro('SciELO Brasil', op.scielo, function () { op.scielo = !op.scielo; })
      ]);
    }
    function item(a) {
      var marcas = [a.citacoes ? a.citacoes + (a.citacoes > 1 ? ' citações' : ' citação') : '', a.revisao ? 'revisão' : '', a.aberto ? 'acesso aberto' : ''].filter(Boolean);
      var acoes = [];
      if (a.pdf) acoes.push(h('a', { href: a.pdf, target: '_blank', rel: 'noopener noreferrer', text: 'PDF' }));
      else if (a.texto) acoes.push(h('a', { href: a.texto, target: '_blank', rel: 'noopener noreferrer', text: 'Texto completo' }));
      var c = bt('Copiar referência', function () { copiou(c, ref(a)); }, 'Referência em ' + formato().toUpperCase() + ', gerada dos metadados');
      acoes.push(c);
      var salvo = lerSalvos().some(function (s) { return mesmo(s, a); });
      var sv = bt(salvo ? 'Tirar dos salvos' : 'Salvar', function () {
        if (!alternarSalvo(a)) { sv.textContent = 'Não consegui salvar'; return; }
        if (verSalvos) { carregarSalvos(); local = null; sintese = null; }
        desenhar(); anunciar();
      }, 'Guarda neste aparelho');
      acoes.push(sv);
      return h('li', {}, [
        a.retratado ? h('strong', { text: 'ARTIGO RETRATADO, não cite. ' }) : null,
        h('a', { href: a.url, target: '_blank', rel: 'noopener noreferrer', text: a.titulo }),
        h('div', { text: [a.autores, a.revista, a.ano].filter(Boolean).join(' · ') }),
        marcas.length ? h('div', { text: marcas.join(' · ') }) : null,
        a.resumo ? h('details', {}, [h('summary', { text: 'Resumo' }), h('p', { text: a.resumo })]) : null,
        h('div', { class: 'ac' }, acoes)
      ]);
    }
    function blocoSintese() {
      if (!sintese) return null;
      if (sintese.erro) return h('p', { class: 'verificacao', text: sintese.erro });
      var caixa = h('div');
      if (!sintese.texto) { caixa.textContent = 'Lendo os resumos…'; return caixa; }
      var c = conferirCodigos(sintese.texto, sintese.usados), corpoTexto = h('div');
      amb.pintar(corpoTexto, sintese.texto);
      var aviso = c.falsos.length ? 'ATENÇÃO: o texto cita ' + c.falsos.join(', ') + ', que não está na lista. Não use sem conferir.'
        : !c.certos.length ? 'ATENÇÃO: o texto não indica de qual artigo vem cada afirmação. Não use sem conferir.' : '';
      var cp = bt('Copiar síntese', function () { copiou(cp, sintese.texto + '\n\n' + sintese.usados.map(function (u) { return '[' + u.codigo + '] ' + ref(u.artigo); }).join('\n')); });
      caixa.appendChild(h('p', { class: 'verificacao', text: 'Síntese feita por IA lendo só os resumos (não os textos completos) de ' + sintese.usados.length + ' artigos. Confira no original antes de citar. ' + aviso }));
      caixa.appendChild(corpoTexto);
      caixa.appendChild(h('ul', {}, sintese.usados.map(function (u) { return h('li', {}, [h('a', { href: u.artigo.url, target: '_blank', rel: 'noopener noreferrer', text: '[' + u.codigo + '] ' + u.artigo.titulo })]); })));
      caixa.appendChild(h('div', { class: 'ac' }, [cp]));
      return caixa;
    }
    function referencias(usados) { return usados.map(function (u) { return '[' + u.codigo + '] ' + ref(u.artigo); }).join('\n'); }
    function textoLocal() { return secoesLocais(local).map(function (x) { return x.nome + '\n' + x.linhas.map(function (l) { return '- ' + l; }).join('\n'); }).join('\n\n'); }
    function blocoLocal() {
      if (!local) return null;
      if (local.erro) return h('p', { class: 'verificacao', text: local.erro });
      var cp = bt('Copiar resumo', function () { copiou(cp, textoLocal() + '\n\n' + referencias(local.usados)); });
      return h('div', {}, [h('p', { class: 'verificacao', text: 'Feito neste aparelho, sem IA e sem gastar cota: ' + local.usados.length + ' resumos. São trechos copiados, sem interpretação; frases em outra língua ficam como no original.' })]
        .concat(secoesLocais(local).reduce(function (tudo, x) { return tudo.concat([h('p', {}, [h('strong', { text: x.nome })]), h('ul', {}, x.linhas.map(function (l) { return h('li', { text: l }); }))]); }, []))
        .concat([h('p', {}, [h('strong', { text: 'Artigos' })]), h('ul', {}, local.usados.map(function (u) { return h('li', {}, [h('a', { href: u.artigo.url, target: '_blank', rel: 'noopener noreferrer', text: '[' + u.codigo + '] ' + u.artigo.titulo })]); })), h('div', { class: 'ac' }, [cp])]));
    }
    function resumirAqui() {
      if (ocupado || !res) return;
      var s = sinteseLocal(res.itens.slice(0, visiveis), pedido.assunto);
      local = s.usados.length < 2 ? { erro: 'Preciso de pelo menos 2 artigos com resumo. Toque em "Mostrar mais" ou mude os filtros.' } : s;
      desenhar(); anunciar();
    }
    function resumir() {
      if (ocupado || !res) return;
      var d = dossie(res.itens.slice(0, visiveis), amb.aceita);
      if (d.usados.length < 2) { sintese = { erro: 'Preciso de pelo menos 2 artigos com resumo para sintetizar. Toque em "Mostrar mais" ou mude os filtros.' }; desenhar(); return; }
      var chave = d.documento.texto;
      if (guardadas[chave]) { sintese = { texto: guardadas[chave], usados: d.usados }; desenhar(); anunciar(); return; }
      var falha = 'A IA não respondeu agora (sem internet, sem login ou cota do dia esgotada). Os artigos continuam na lista.';
      ocupado = true; sintese = { texto: '', usados: d.usados }; desenhar(); amb.estado('busy');
      return Promise.resolve().then(function () { return amb.resumir(perguntaSintese(pedido.assunto), d.documento); })
        .then(function (r) {
          // só vale resposta escrita pela IA a partir destes resumos; resposta feita no aparelho não é síntese
          if (r && r.tipo === 'ia' && !r.deMemoria && r.texto) sintese.texto = String(r.texto).split(/\n\s*(?:SUGEST[ÕO]ES|A[ÇC][ÕO]ES NO APP)\s*:/)[0].trim(), guardadas[chave] = sintese.texto;
          else sintese = { erro: falha };
        }, function () { sintese = { erro: falha }; })
        .then(function () { ocupado = false; desenhar(); anunciar(); amb.estado('idle'); });
    }
    function titulo() {
      if (verSalvos) return 'Artigos salvos neste aparelho';
      var f = op.filtros, det = [];
      if (f.de && f.ate) det.push(f.de + ' a ' + f.ate); else if (f.de) det.push('desde ' + f.de); else if (f.ate) det.push('até ' + f.ate);
      if (f.idioma) det.push({ pt: 'em português', en: 'em inglês', es: 'em espanhol' }[f.idioma]);
      if (f.aberto) det.push('acesso aberto');
      if (f.revisao) det.push('só revisões');
      if (op.scielo) det.push('DOI da SciELO Brasil');
      return 'Artigos sobre "' + pedido.assunto + '"' + (det.length ? ' (' + det.join(', ') + ')' : '');
    }
    function desenhar() {
      corpo.textContent = '';
      var mostrados = res ? res.itens.slice(0, visiveis) : [];
      if (verSalvos) corpo.appendChild(h('p', { text: mostrados.length ? titulo() + ' (' + res.itens.length + ').' : 'Nenhum artigo salvo ainda. Busque um assunto e toque em "Salvar".' }));
      else if (falhou) corpo.appendChild(h('p', { text: 'Não consegui buscar agora (sem internet ou serviços fora do ar). Tente de novo ou abra a busca direto nos sites.' }));
      else {
        corpo.appendChild(h('p', { text: mostrados.length ? titulo() + '. Confira cada um antes de citar.' : 'Não achei: ' + titulo() + '. Tire algum filtro, use outras palavras ou abra a busca abaixo.' }));
        corpo.appendChild(h('p', { class: 'verificacao', text: 'Bases consultadas: ' + res.ok.map(function (b) { return NOMES[b]; }).join(', ')
          + (res.falhas.length ? '. Não responderam: ' + res.falhas.map(function (b) { return NOMES[b]; }).join(', ') : '')
          + (res.ingles ? '. Busquei também em inglês: "' + res.ingles + '"' : '') + '.' }));
      }
      if (!verSalvos) corpo.appendChild(barraFiltros());
      if (mostrados.length) {
        var botoes = [bt('Resumir achados', resumirAqui, 'Feito no aparelho, não gasta cota de IA')];
        if (amb.resumir && !verSalvos) botoes.push(bt('Síntese com IA (gasta cota)', resumir, 'Envia os títulos e resumos públicos de até ' + MAX_SINTESE + ' artigos ao Paulus'));
        corpo.appendChild(h('div', { class: 'ac' }, botoes));
        [blocoLocal(), blocoSintese()].forEach(function (b) { if (b) corpo.appendChild(b); });
        corpo.appendChild(h('ol', {}, mostrados.map(item)));
        var refs = bt('Copiar referências', function () { copiou(refs, mostrados.filter(function (a) { return !a.retratado; }).map(ref).sort(function (a, b) { return a.localeCompare(b, 'pt'); }).join('\n\n')); });
        corpo.appendChild(h('div', { class: 'ac' }, [
          verSalvos && visiveis >= res.itens.length ? null : bt('Mostrar mais', mais), refs,
          bt('Formato: ' + formato().toUpperCase(), trocarFormato, 'Trocar entre ABNT e APA'),
          bt('Baixar .ris (Zotero)', function () { amb.baixar('artigos.ris', ris(mostrados.filter(function (a) { return !a.retratado; }))); })
        ]));
      } else if (falhou) corpo.appendChild(h('div', { class: 'ac' }, [bt('Tentar de novo', rodar)]));
      if (verSalvos) return;
      var n = lerSalvos().length;
      if (n) corpo.appendChild(h('div', { class: 'ac' }, [bt('Meus artigos salvos (' + n + ')', function () { verSalvos = true; carregarSalvos(); local = null; sintese = null; visiveis = POR_TELA; desenhar(); anunciar(); })]));
      corpo.appendChild(h('p', { text: 'Abrir esta busca em:' }));
      corpo.appendChild(h('div', { class: 'ac' }, links(pedido.assunto).map(function (l) { return h('a', { href: l.url, target: '_blank', rel: 'noopener noreferrer', text: l.nome }); })));
      var temChave = !!chaveOA();
      corpo.appendChild(h('div', { class: 'ac' }, [bt(temChave ? 'Remover chave OpenAlex' : 'Adicionar OpenAlex (chave gratuita)', function () {
        var v = temChave ? '' : String(root.prompt('Cole a sua chave gratuita do OpenAlex (openalex.org). Ela fica só neste aparelho.') || '').trim();
        if (!temChave && !v) return;
        try { if (v) root.localStorage.setItem(CHAVE_OA, v); else root.localStorage.removeItem(CHAVE_OA); } catch (e) { return; }
        rodar();
      })]));
    }
    function anunciar() {
      var itens = res ? res.itens.slice(0, visiveis) : [];
      var linhas = [titulo()].concat(itens.map(function (a) { return '- ' + (a.retratado ? '[RETRATADO] ' : '') + ref(a); }));
      if (local && !local.erro) linhas.push('', 'Resumo feito no aparelho (trechos dos resumos):', textoLocal(), referencias(local.usados));
      if (sintese && sintese.texto) linhas.push('', 'Síntese por IA (só os resumos):', sintese.texto, sintese.usados.map(function (u) { return '[' + u.codigo + '] ' + u.artigo.titulo; }).join('\n'));
      amb.aoMostrar(linhas.join('\n'));
    }
    function opcoes() { return { scielo: op.scielo, filtros: op.filtros, chave: chaveOA() }; }
    function carregarSalvos() { res = { itens: lerSalvos() }; }
    function rodar() {
      if (verSalvos) { carregarSalvos(); desenhar(); anunciar(); return Promise.resolve(); }
      ocupado = true; falhou = false; res = null; sintese = null; local = null; visiveis = POR_TELA;
      corpo.textContent = 'Buscando artigos em várias bases…'; amb.estado('busy');
      return buscar(pedido.assunto, opcoes(), amb.fetch).then(function (r) { res = r; }, function () { falhou = true; })
        .then(function () { ocupado = false; desenhar(); anunciar(); amb.estado('idle'); });
    }
    function mais() {
      if (ocupado || !res) return;
      if (visiveis < res.itens.length) { visiveis += POR_TELA; desenhar(); anunciar(); return; }
      ocupado = true; amb.estado('busy');
      var antes = res.itens.length;
      buscar(pedido.assunto, opcoes(), amb.fetch, res).then(function (r) { res = r; if (r.itens.length > antes) visiveis += POR_TELA; }, function () {})
        .then(function () { ocupado = false; desenhar(); anunciar(); amb.estado('idle'); });
    }
    return rodar();
  }

  root.PaulusArtigos = { NOMES: NOMES, interpretar: interpretar, emIngles: emIngles, endereco: endereco, pedir: pedir, juntar: juntar, filtrar: filtrar, ordenar: ordenar,
    buscar: buscar, abnt: abnt, lerSalvos: lerSalvos, alternarSalvo: alternarSalvo, dossie: dossie, conferirCodigos: conferirCodigos, perguntaSintese: perguntaSintese, sinteseLocal: sinteseLocal, secoesLocais: secoesLocais, apa: apa, ris: ris, links: links, painel: painel };
})(typeof self !== 'undefined' ? self : globalThis);

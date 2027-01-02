// Raciocínio do mascote do leitor: entende o pedido (frases soltas, erro de digitação, vários passos, continuação da
// conversa), acha o arquivo certo e sugere o que ler dizendo o porquê. Só contas, no aparelho: sem IA e sem rede.
// Aqui não há tela: quem desenha é o leitor-mascote.js. Testado em tests/leitor-cerebro.test.mjs.
(function (raiz) {
  'use strict';

  function simples(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' '); }
  // uma letra trocada, sobrando, faltando ou duas invertidas
  function quase(a, b) {
    if (a === b) return true;
    if (Math.abs(a.length - b.length) > 1) return false;
    var i = 0; while (i < a.length && a[i] === b[i]) i++;
    return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) ||
      (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  }

  // palavras que abrem um pedido; "excluir" e parentes ficam de fora da correção: apagar só com a palavra certa
  var VERBOS = 'abrir abra resumir resuma resumo ouvir leia baixar baixe buscar busque procurar procure traduzir traduza marcar continuar adicionar importar perguntar'.split(' ');
  var APAGAR = /^(excluir|exclua|apagar|apague|remover|remova)$/;
  var SOLTAS = 'proxima anterior pagina capitulo sumario biblioteca grifos notas noite claro voltar parar marcar traduzir continuar ajuda'.split(' ');
  function corrigirVerbo(p, unica) {
    if (p.length < 4) return p;
    var lista = unica ? VERBOS.concat(SOLTAS) : VERBOS;
    if (lista.indexOf(p) >= 0 || APAGAR.test(p)) return p;
    var c = lista.filter(function (v) { return v.length >= 4 && quase(p, v); });
    return c.length ? c[0] : p;
  }

  // tira a cortesia do começo e do fim: "você pode abrir o relatório, por favor?" -> "abrir o relatório"
  var ANTES = /^(?:(?:oi|ola|ei|paulus|bom dia|boa tarde|boa noite|por favor|por gentileza|entao|agora|ai),? |(?:voce )?(?:pode|poderia|consegue|da para|da pra) (?:me )?|(?:eu )?(?:quero|queria|preciso|gostaria)(?: de| que voce)? |me (?=(?:abr|resum|mostr|dig|cont|expli))|vamos )/;
  var DEPOIS = /(?:,? (?:por favor|por gentileza|pra mim|para mim|obrigad[oa]|ai))$/;
  var FORMAS = { abre: 'abrir', resume: 'resumir', resuma: 'resumir', baixa: 'baixar', busca: 'buscar', procura: 'procurar', traduz: 'traduzir', continua: 'continuar', marca: 'marcar', para: 'parar', le: 'ler', exclui: 'excluir', apaga: 'apagar', abrisse: 'abrir', resumisse: 'resumir' };
  // devolve o texto limpo (com acentos) e o mesmo sem acento, palavra por palavra
  function limpar(texto) {
    var orig = String(texto || '').trim().replace(/[.!?…]+$/, '').split(/\s+/).filter(Boolean);
    var t = orig.map(simples).join(' '), m;
    while ((m = ANTES.exec(t)) && m[0].length < t.length) { var n = m[0].trim().split(' ').length; orig.splice(0, n); t = t.slice(m[0].length); }
    while ((m = DEPOIS.exec(t)) && m.index > 0) { var k = m[0].replace(/^,/, '').trim().split(' ').length; orig.splice(orig.length - k, k); t = t.slice(0, m.index).replace(/,$/, ''); orig[orig.length - 1] = orig[orig.length - 1].replace(/,$/, ''); }
    var ps = t ? t.split(' ') : [];
    if (ps.length) {
      var p0 = ps[0].replace(/,$/, '');
      // "para" sozinho é "parar"; no começo de uma frase é preposição
      if (FORMAS.hasOwnProperty(p0) && (p0 !== 'para' || ps.length === 1)) p0 = FORMAS[p0];
      else p0 = corrigirVerbo(p0, ps.length === 1);
      if (p0 !== ps[0]) { ps[0] = p0; orig[0] = p0; }
    }
    return { t: ps.join(' '), orig: orig.join(' ') };
  }

  // "abrir relatório e depois resumir o capítulo 2" -> dois passos. Só separa quando o que vem depois é mesmo um pedido.
  var COMECA = /^(investig\w*|abr[ae]|abrir|resum\w*|ouvir|ouca|ler|leia|baix\w*|busc\w*|pesquis\w*|procur\w*|traduz\w*|marc\w*|ir para|va para|vai para|pagina \d|proxima|grifos|sumario|noite|modo)\b/;
  function passos(texto) {
    var c = limpar(texto);
    if (/^(perguntar|o que|quem|como|por que|porque|qual|quais|onde|quando)\b/.test(c.t)) return [c.orig];
    var pedacos = c.orig.split(/(?:,? e depois |,? depois |,? e entao |,? então |; | e (?=\S)|, )/i), saida = [];
    pedacos.forEach(function (p) {
      var l = limpar(p);
      if (saida.length && !COMECA.test(l.t)) { saida = null; return; }
      if (saida) saida.push(l.orig);
    });
    // "resumir e traduzir" é um pedido só
    if (!saida || saida.length < 2 || /^resum\w*( \S+)*? e traduz/.test(c.t) || /^traduz\w* e resum/.test(c.t)) return [c.orig];
    return saida;
  }

  var NUMEROS = { um: 1, uma: 1, primeiro: 1, primeira: 1, dois: 2, duas: 2, segundo: 2, segunda: 2, tres: 3, terceiro: 3, terceira: 3, quatro: 4, quarto: 4, quarta: 4, cinco: 5, quinto: 5, quinta: 5, seis: 6, sexto: 6, sexta: 6 };

  // "resumir capítulo 3", "resumir este capítulo", "resumir páginas 3 a 10", "resumir esta página"
  function parteDoPedido(t) {
    var m = /^resum\w*(?: e traduz\w*)? (?:o |a |as )?(.*?)(?: em portugues| traduzid[oa]s?)?$/.exec(t);
    if (!m) return null;
    var r = m[1];
    if (/^(este |esse )?capitulo( atual)?$/.test(r)) return { capitulo: '' };
    if ((m = /^capitulo (\d{1,3}|[ivxl]{1,6}|[a-z]+)$/.exec(r))) {
      if (NUMEROS.hasOwnProperty(m[1])) return { capitulo: String(NUMEROS[m[1]]) };
      return /^(\d+|[ivxl]+)$/.test(m[1]) ? { capitulo: m[1] } : null;
    }
    if (/^(esta|essa|a)? ?pagina( atual)?$/.test(r)) return { paginas: [0, 0] };
    if ((m = /^(?:das? )?(?:paginas?|pags?\.?) (\d+)(?: (?:a|ate|e|-) (\d+))?$/.exec(r))) return { paginas: [+m[1], +(m[2] || m[1])] };
    return null;
  }

  // ---------- achar o arquivo ----------
  var VAZIAS = /^(o|a|os|as|um|uma|de|da|do|das|dos|e|em|no|na|sobre|que|fala|trata|meu|minha|arquivo|livro|pdf|artigo|texto|documento|aquele|aquela)$/;
  // Devolve { livros, motivo, certeza }. certeza false: foi por aproximação e a pessoa confirma antes.
  function acharLivros(livros, consulta) {
    var q = simples(consulta).replace(/^(o |a )?(arquivo|livro|pdf)( |$)/, '');
    function r(lista, motivo, certeza) { return { livros: lista, motivo: motivo || '', certeza: certeza !== false }; }
    if (!q) return r(livros.slice());
    function ficha(b) { return simples([b.titulo, b.autor, b.arquivo].join(' ')); }
    var direto = livros.filter(function (b) { return ficha(b).indexOf(q) >= 0; });
    if (direto.length) return r(direto);
    // "o mais recente", "o último que adicionei", "o que parei", "o que estou quase terminando"
    var s = q.replace(/^(o|a) (que )?/, '');
    function por(f, filtro, motivo) { var l = livros.filter(filtro || function () { return true; }).sort(function (a, b) { return f(b) - f(a); }); return r(l.slice(0, 1), motivo); }
    if (/^(mais novo|mais recente|ultimo( adicionado| que (eu )?(adicionei|coloquei|baixei))?)$/.test(s)) return por(function (b) { return b.adicionado || 0; }, null, 'o que entrou por último na estante');
    if (/^(mais antigo|primeiro adicionado)$/.test(s)) return por(function (b) { return -(b.adicionado || 0); }, null, 'o que está há mais tempo na estante');
    if (/^((eu )?(estava lendo|estou lendo|parei)|ultimo (que )?(eu )?(li|abri))$/.test(s)) return por(function (b) { return b.aberto || 0; }, function (b) { return b.aberto; }, 'o último que você abriu');
    if (/^((estou )?quase (acabando|terminando)|mais adiantado)$/.test(s)) return por(function (b) { return b.prog || 0; }, function (b) { return b.prog > 0 && b.estado !== 'concluido'; }, 'o mais adiantado sem terminar');
    var termos = q.split(' ').filter(function (p) { return !VAZIAS.test(p); });
    if (!termos.length) return r([]);
    var notas = livros.map(function (b) {
      var ps = ficha(b).split(/[^a-z0-9]+/), exatos = 0, aprox = 0;
      termos.forEach(function (x) {
        if (ps.some(function (p) { return p === x || (x.length >= 3 && p.indexOf(x) === 0); })) exatos++;
        else if (x.length >= 4 && ps.some(function (p) { return p.length >= 4 && (quase(x, p) || (x.length >= 5 && quase(x, p.slice(0, x.length)))); })) aprox++;
      });
      return { b: b, nota: (exatos + aprox * 0.8) / termos.length, aprox: aprox };
    }).filter(function (x) { return x.nota >= 0.5; }).sort(function (a, b) { return b.nota - a.nota; });
    if (!notas.length) return r([]);
    var topo = notas.filter(function (x) { return x.nota === notas[0].nota; });
    return r(topo.map(function (x) { return x.b; }), '', topo[0].aprox === 0 && topo[0].nota === 1);
  }

  // ---------- o que ler agora, com o motivo ----------
  function recomendar(livros, agora) {
    var dia = 86400000, hoje = agora || Date.now();
    function ha(t) { var d = Math.floor((hoje - t) / dia); return d <= 0 ? 'hoje' : d === 1 ? 'ontem' : 'há ' + d + ' dias'; }
    return livros.filter(function (b) { return b.estado !== 'concluido'; }).map(function (b) {
      var pct = Math.round((b.prog || 0) * 100), nota, porque;
      if (b.aberto && pct >= 70) { nota = 400 + pct; porque = 'falta pouco: você está em ' + pct + '%'; }
      else if (b.aberto && hoje - b.aberto < 7 * dia) { nota = 300 + pct; porque = 'está fresco na memória: ' + pct + '%, aberto ' + ha(b.aberto); }
      else if (b.estado === 'quero') { nota = 250; porque = 'você marcou como “Quero ler”'; }
      else if (b.aberto) { nota = 200 + pct; porque = 'ficou parado em ' + pct + '%, aberto ' + ha(b.aberto); }
      else { nota = 100 + (b.adicionado || 0) / 1e14; porque = 'ainda não foi aberto'; }
      return { b: b, nota: nota, porque: porque };
    }).sort(function (a, b) { return b.nota - a.nota; }).slice(0, 3);
  }
  function panorama(livros) {
    var n = { total: livros.length, concluidos: 0, lendo: 0, novos: 0 };
    livros.forEach(function (b) { if (b.estado === 'concluido') n.concluidos++; else if (b.aberto) n.lendo++; else n.novos++; });
    function pl(x, um, mais) { return x + ' ' + (x === 1 ? um : mais); }
    return 'Na estante: ' + pl(n.total, 'arquivo', 'arquivos') + ' (' + n.lendo + ' em leitura, ' + pl(n.concluidos, 'concluído', 'concluídos') + ', ' + n.novos + ' sem abrir).';
  }

  // o termo dentro do pedido: "o significado de apego" ou "o que é apego?" -> "apego"
  var MOLDURA = /^(?:(?:sobre|o que (?:e|sao|significa)|quem (?:e|foi|sao)|(?:o )?(?:significado|definicao|conceito) (?:de|do|da)|(?:o |a )?(?:termo|palavra|expressao))(?: |$)(?:(?:o|a|os|as|um|uma) )?)+/;
  function termo(frase) {
    var orig = String(frase || '').replace(/(?:\.(?!\d)|[!?…"“”])+/g, ' ').split(/\s+/).filter(Boolean), t = orig.map(simples).join(' '), m = MOLDURA.exec(t);
    if (m) orig.splice(0, m[0].trim().split(' ').length);
    var q = orig.join(' ').slice(0, 200);
    return /^(isso|isto|este termo|esse termo|essa palavra|esta palavra)?$/.test(simples(q)) ? '' : q;
  }

  // um termo (até 6 palavras), e não uma pergunta inteira sobre o texto
  function ehTermo(q) { var t = termo(q); return !!t && t.split(' ').length <= 6 && !/\b(autor|autora|texto|livro|artigo|capitulo|pagina)\b/.test(simples(t)); }

  // pergunta que pede raciocínio (motivo, relação, interpretação), e não só achar um trecho
  function pedeRaciocinio(q) {
    return /^(por ?que|como|expli|compare|de que (forma|modo|maneira)|qual (e )?a (relacao|diferenca|importancia|ideia|tese|conclusao)|o que (o autor|o texto|isso) quer|o que (significa|implica) (isso|dizer))\b/.test(simples(q));
  }

  // habilidades (roteiros de habilidades/*.md): acha pelo nome, pelos gatilhos e pelo conteúdo, sem IA
  var SEM_PESO = /^(a|o|as|os|um|uma|de|da|do|das|dos|e|em|no|na|para|pra|com|que|como|sobre|fazer|faco|se|ao)$/;
  function palavrasDe(t) { return simples(t).split(/[^a-z0-9]+/).filter(Boolean); }
  var fichasHab = typeof WeakMap === 'function' ? new WeakMap() : null;   // cada roteiro é separado em palavras uma vez só
  function fichaHab(h) {
    var f = fichasHab && fichasHab.get(h);
    if (!f) { f = { nome: palavrasDe(h.nome), gat: [].concat.apply([], h.gatilhos || []), corpo: palavrasDe(h.instrucoes) }; if (fichasHab) fichasHab.set(h, f); }
    return f;
  }
  function acharHabilidades(lista, q, max) {
    var termos = palavrasDe(q).filter(function (p) { return !SEM_PESO.test(p); }).map(function (p) {
      // palavra curta (CRAS, SUS, R) vale inteira; a longa vale pelo começo, para achar plural e derivada
      return p.length > 4 ? { x: p.replace(/s$/, '').slice(0, 7), comeco: true } : { x: p, comeco: false };
    });
    if (!termos.length) return [];
    function tem(ps, t) { return ps.some(function (p) { return t.comeco ? p.indexOf(t.x) === 0 : p === t.x || p === t.x + 's'; }); }
    var frase = ' ' + palavrasDe(q).join(' ') + ' ';
    var notas = (lista || []).map(function (h) {
      var f = fichaHab(h), nota = 0, achou = 0;
      var nome = ' ' + f.nome.join(' ') + ' ';
      termos.forEach(function (t) {
        var n = (tem(f.nome, t) ? 5 : 0) + (f.gat.some(function (g) { return g === t.x || (g.length >= 4 && (t.x.indexOf(g) === 0 || g.indexOf(t.x) === 0)); }) ? 3 : 0) + (tem(f.corpo, t) ? 1 : 0);
        if (n) achou++;
        nota += n;
      });
      // o roteiro com o próprio nome pedido vem primeiro; depois os que trazem a expressão inteira no nome
      if (nome === frase) nota += 100; else if (nome.indexOf(frase) >= 0) nota += 20;
      return { h: h, achou: achou, nota: nota, tam: f.nome.length };
    }).filter(function (x) { return x.achou === termos.length; }).sort(function (a, b) { return b.nota - a.nota || a.tam - b.tam; });
    return notas.slice(0, max || 6).map(function (x) { return x.h; });
  }

  // ---------- pesquisa na internet (tudo aqui roda no aparelho) ----------
  // trecho marcado no PDF vem com hífen de fim de linha: "vulnera-\nbilidade" -> "vulnerabilidade"
  function limparSelecao(t) { return String(t || '').replace(/\u00ad/g, '').replace(/([a-zà-ÿ])-\s*\n\s*([a-zà-ÿ])/g, '$1$2').replace(/\s+/g, ' ').trim(); }
  var FILTROS_WEB = [['Tudo', ''], ['Definição', 'conceito definição'], ['Fonte oficial', 'gov.br'], ['Lei ou norma', 'lei decreto resolução'], ['PDF', 'pdf']];
  function fonte(url) {
    var m = /^https?:\/\/([^\/?#:]+)/i.exec(String(url || '')), site = m ? m[1].toLowerCase().replace(/^www\./, '') : '';
    return { site: site, oficial: /(^|\.)(gov|jus|leg|mp|def|edu)\.br$|(^|\.)(cfp\.org\.br|who\.int|paho\.org|un\.org|unicef\.org|scielo\.br)$/.test(site), pdf: /\.pdf($|[?#])/i.test(url) };
  }
  // a palavra é uma das procuradas? (palavra longa vale pelo começo: plural e derivada)
  function casaTermo(palavra, q) {
    var p = simples(palavra);
    return palavrasDe(q).some(function (t) { return !SEM_PESO.test(t) && (t.length > 4 ? p.indexOf(t.replace(/s$/, '').slice(0, 7)) === 0 : p === t || p === t + 's'); });
  }
  // as frases da página que mais juntam as palavras procuradas, na ordem em que aparecem
  function trechosDaPagina(texto, q, max) {
    return String(texto || '').split(/\n+|[.!?]\s+(?=[A-ZÀ-Ú"“])/).map(function (f, i) {
      var achou = {};
      f.split(/[^0-9A-Za-zÀ-ÿ]+/).forEach(function (p) { if (p && casaTermo(p, q)) achou[simples(p).slice(0, 7)] = 1; });
      return { f: f.trim(), i: i, n: Object.keys(achou).length };
    }).filter(function (x) { return x.n && x.f.length > 30 && x.f.length < 600; })
      .sort(function (a, b) { return b.n - a.n || a.i - b.i; }).slice(0, max || 4)
      .sort(function (a, b) { return a.i - b.i; }).map(function (x) { return x.f.replace(/[.!?]?$/, '.'); });
  }

  // sem repetidos e com as fontes oficiais primeiro
  function arrumarResultados(lista) {
    var visto = {};
    return (lista || []).filter(function (x) {
      var u = String(x && x.url || ''), k = u.replace(/^https?:\/\/(www\.)?/i, '').replace(/#.*$|\/$/g, '');
      if (!/^https?:\/\//i.test(u) || visto[k]) return false;
      return (visto[k] = true);
    }).sort(function (a, b) { return fonte(b.url).oficial - fonte(a.url).oficial; });
  }
  // a frase que melhor responde, tirada dos resumos (a lista já vem com as oficiais na frente)
  function respostaRapida(lista, q) {
    for (var i = 0; i < lista.length; i++) {
      var f = trechosDaPagina(lista[i].snippet, q, 1)[0];
      if (f && !/(\.\.\.|…)\.?$/.test(f)) return { frase: f, url: lista[i].url };
    }
    return null;
  }

  // ---------- pesquisa a fundo: várias buscas, leitura das páginas e cruzamento das fontes, sem IA ----------
  function variacoesDaBusca(q) {
    var base = String(q || '').trim();
    return base ? [base, base + ' gov.br', base + ' conceito definição'] : [];
  }
  // junta o que as buscas trouxeram: vale aparecer em várias, estar no alto, ser oficial e citar o assunto
  function juntarBuscas(listas, q) {
    var mapa = {}, ordem = [], pedidas = palavrasDe(q).filter(function (p) { return !SEM_PESO.test(p); });
    (listas || []).forEach(function (lista) {
      (lista || []).forEach(function (x, pos) {
        var u = String(x && x.url || ''), k = u.replace(/^https?:\/\/(www\.)?/i, '').replace(/#.*$|\/$/g, '');
        if (!/^https?:\/\//i.test(u)) return;
        if (!mapa[k]) { mapa[k] = { x: x, nota: 0 }; ordem.push(mapa[k]); }
        mapa[k].nota += 1 / (2 + pos);
      });
    });
    ordem.forEach(function (o) {
      var ficha = simples((o.x.title || '') + ' ' + (o.x.snippet || ''));
      var achou = pedidas.filter(function (p) { return ficha.indexOf(p.replace(/s$/, '').slice(0, 7)) >= 0; }).length;
      o.nota *= (1 + (pedidas.length ? achou / pedidas.length : 0)) * (fonte(o.x.url).oficial ? 1.5 : 1);
    });
    return ordem.sort(function (a, b) { return b.nota - a.nota; }).map(function (o) { return o.x; });
  }
  function numerosDe(t) { return (String(t).match(/\d+(?:[.,]\d+)*/g) || []).filter(function (n) { return n.length > 1 || +n > 1; }); }
  function conteudo(t) {
    var v = {};
    palavrasDe(t).forEach(function (p) { if (p.length > 3 && !/^\d/.test(p)) v[p.slice(0, 6)] = 1; });
    return Object.keys(v);
  }
  function parecidas(a, b) {
    var em = {}, n = 0;
    b.forEach(function (p) { em[p] = 1; });
    a.forEach(function (p) { if (em[p]) n++; });
    var menor = Math.min(a.length, b.length);
    return menor >= 4 && n >= 4 && n / menor >= 0.5;
  }
  // fontes: [{ url, title, text }]. Devolve as frases que respondem, quantos sites dizem o mesmo e onde os números não batem.
  function cruzarFontes(fontes, q, max) {
    var frases = [];
    (fontes || []).forEach(function (f, ordem) {
      trechosDaPagina(f.text, q, 6).forEach(function (frase) {
        var c = conteudo(frase), achou = {};
        frase.split(/[^0-9A-Za-zÀ-ÿ]+/).forEach(function (p) { if (p && casaTermo(p, q)) achou[simples(p).slice(0, 7)] = 1; });
        frases.push({ frase: frase, url: f.url, site: fonte(f.url).site, oficial: fonte(f.url).oficial, palavras: c, numeros: numerosDe(frase), cobre: Object.keys(achou).length, ordem: ordem });
      });
    });
    var divergencias = [], vistas = {};
    frases.forEach(function (a) {
      var iguais = {};
      frases.forEach(function (b) {
        if (a.site === b.site || !parecidas(a.palavras, b.palavras)) return;
        var difere = a.numeros.length && b.numeros.length && !a.numeros.some(function (n) { return b.numeros.indexOf(n) >= 0; });
        if (!difere) { iguais[b.site] = 1; return; }
        var chave = [a.numeros.join(' '), b.numeros.join(' ')].sort().join('|');   // uma vez para cada par de valores
        if (!vistas[chave] && divergencias.length < 3) { vistas[chave] = 1; divergencias.push({ a: { frase: a.frase, url: a.url, site: a.site }, b: { frase: b.frase, url: b.url, site: b.site } }); }
      });
      a.sites = Object.keys(iguais);
    });
    frases.sort(function (a, b) { return b.cobre - a.cobre || b.sites.length - a.sites.length || b.oficial - a.oficial || a.ordem - b.ordem; });
    var pontos = [];
    frases.forEach(function (f) {
      if (pontos.length >= (max || 4) || pontos.some(function (p) { return p.frase === f.frase || parecidas(p.palavras, f.palavras); })) return;
      pontos.push(f);
    });
    return { pontos: pontos.map(function (p) { return { frase: p.frase, url: p.url, site: p.site, oficial: p.oficial, apoio: 1 + p.sites.length }; }), divergencias: divergencias };
  }

  // ---------- revistas científicas ----------
  // A é o PaulusArtigos (artigos.js). Devolve { assunto, scielo, filtros?, salvos? } ou null.
  // "quais artigos falam de apego" continua sendo procura na estante da pessoa.
  function pedidoArtigos(texto, A, ctx) {
    if (!A) return null;
    var t = String(texto || '').replace(/\s+/g, ' ').trim().replace(/[?.!]+$/, '').replace(/ (?:na|no) (?:internet|web|google)$/i, '');
    if (interpretar(t, ctx).tipo === 'estante') return null;
    var p = A.interpretar(t);
    if (p) return p;
    var m = /^(?:(?:pesquisar|pesquise|pesquisa|buscar|busque|procurar|procure) (?:(?:em|nas|nos) )?)?(?:revistas(?: cient[íi]ficas)?|artigos)(?: (?:sobre|por))? (.{3,})$/i.exec(t);
    if (m) return { assunto: m[1].slice(0, 200), scielo: false };
    // depois de uma busca de artigos, "e resiliência?" busca o próximo assunto
    if (ctx && ctx.ultima === 'artigos' && !ajusteArtigos(t) && (m = /^e (?:sobre |o |a )?(.{3,})$/i.exec(t))) return { assunto: m[1].slice(0, 200), scielo: false };
    return null;
  }

  // ---------- ajustar a busca de artigos já feita ----------
  // Só vale logo depois dos resultados. A frase inteira precisa ser o ajuste: "em português" filtra, não vira assunto.
  // Devolve { acao: 'filtros'|'limpar'|'refs'|'ris', filtros?, scielo? } ou null.
  var AJUSTES = [
    [/^(?:em )?portugu[êe]s$/, { idioma: 'pt' }], [/^(?:em )?ingl[êe]s$/, { idioma: 'en' }], [/^(?:em )?espanhol$/, { idioma: 'es' }],
    [/^(?:(?:com|de) )?acesso aberto$|^(?:os )?(?:abertos|gratuitos|gr[áa]tis)$/, { aberto: true }],
    [/^(?:as |de )?revis(?:[õo]es|[ãa]o)(?: sistem[áa]ticas?)?$/, { revisao: true }],
    [/^(?:os )?mais citados$/, { ordem: 'citados' }], [/^(?:os )?mais (?:recentes|novos)$/, { ordem: 'recentes' }]
  ];
  function ajusteArtigos(texto, ano) {
    var t = String(texto || '').toLowerCase().replace(/\s+/g, ' ').trim().replace(/[?.!]+$/, ''), m;
    if (/^(?:copi(?:ar|a|e) )(?:(?:todas )?as )?refer[êe]ncias$/.test(t)) return { acao: 'refs' };
    if (/^(?:baix(?:ar|a|e) |export(?:ar|a|e) )?(?:o )?(?:arquivo )?(?:\.?ris|(?:para o |pro )?zotero)$/.test(t)) return { acao: 'ris' };
    if (/^(?:sem filtros?|(?:tir(?:ar|a|e)|limp(?:ar|a|e)) (?:(?:todos )?os )?filtros?)$/.test(t)) return { acao: 'limpar' };
    t = t.replace(/^(?:e )?(?:agora )?(?:(?:s[óo]|somente|apenas) )?(?:(?:os|as) )?(?:(?:s[óo]|somente|apenas) )?/, '').replace(/^artigos /, '');
    for (var i = 0; i < AJUSTES.length; i++) if (AJUSTES[i][0].test(t)) return { acao: 'filtros', filtros: AJUSTES[i][1] };
    if ((m = /^(?:d?os )?(?:[úu]ltimos (\d{1,2}) anos)$/.exec(t))) return { acao: 'filtros', filtros: { de: (ano || new Date().getFullYear()) - +m[1] } };
    if ((m = /^(?:desde|a partir de) ((?:19|20)\d\d)$/.exec(t))) return { acao: 'filtros', filtros: { de: +m[1] } };
    if (/^(?:(?:da|na|do) )?scielo(?: brasil)?$/.test(t)) return { acao: 'filtros', scielo: true };
    return null;
  }

  // ---------- entender o pedido ----------
  // ctx: { aberto: há arquivo aberto, opcoes: quantas opções numeradas estão na tela, ultima: última intenção }
  // Devolve { tipo, ... }. tipo 'nada' quando não entendeu.
  function interpretar(texto, ctx) {
    ctx = ctx || {};
    var c = limpar(texto), t = c.t, m;
    function r(tipo, o) { o = o || {}; o.tipo = tipo; return o; }
    function fim(n) { return c.orig.split(' ').slice(-n).join(' '); }
    if (!t) return r('nada');
    // "investigar …" usa a IA do Worker (várias páginas e citações conferidas); "pesquisar a fundo …" cruza as fontes no aparelho
    if (/^(?:investig(?:ar|ue|a)|(?:fazer|faca) uma investigacao)(?: (?:a fundo )?(?:sobre )?.*)?$/.test(t) && !/ (?:no texto|no arquivo|no livro|no pdf|na estante)$/.test(t)) return r('investigar', { q: termo(c.orig.replace(/^(?:investig\S+|(?:fazer|fa[çc]a) uma investiga[çc][ãa]o)(?: a fundo)?(?: sobre)?/i, '').replace(/ (?:na|no) (?:internet|web|google)$/i, '')) });
    if ((m = /^(?:(?:pesquisar|pesquise|pesquisa|buscar|busque) (?:mais )?a fundo|(?:fazer |faca )?(?:uma )?pesquisa (?:profunda|a fundo|completa|aprofundada))(?: (?:sobre )?(.+))?$/.exec(t) || /^(?:pesquisar|pesquise|buscar|busque) (.+) a fundo$/.exec(t))) {
      var ini = t.indexOf(m[1] || ''), pre = t.slice(0, ini).split(' ').filter(Boolean).length;
      return r('fundo', { q: m[1] ? termo(c.orig.split(' ').slice(pre, pre + m[1].split(' ').length).join(' ').replace(/ (?:na|no) (?:internet|web|google)$/i, '')) : '' });
    }
    // pesquisa na internet ("pesquisar apego"); "… no texto" e "… na estante" continuam procurando nos arquivos
    if ((m = /^(?:(?:pesquisar|pesquise|googlar|googla)(?: (?:na|no) (?:internet|web|google))?|pesquisa (?:na|no) (?:internet|web|google)|pesquisa(?= (?:sobre|o termo|a palavra|o que|o significado) )|(?:buscar|busque|procurar|procure)(?=(?: .*)? (?:na|no) (?:internet|web|google)$)|(?:buscar|busque|procurar|procure) (?:na|no) (?:internet|web|google))(?: (.*))?$/.exec(t))) {
      var resto = m[1] || '', alvo = resto ? fim(resto.split(' ').length) : '', corte;
      if ((corte = /(?:^| )(?:no texto|no arquivo|no livro|no pdf|aqui)$/.exec(resto))) return r('buscar', { q: termo(alvo.split(' ').slice(0, -corte[0].trim().split(' ').length).join(' ')) });
      if ((corte = /(?:^| )(?:na estante|em tudo)$/.exec(resto))) return r('estante', { q: termo(alvo.split(' ').slice(0, -corte[0].trim().split(' ').length).join(' ')) });
      corte = /(?:^| )(?:na|no) (?:internet|web|google)$/.exec(resto);
      if (corte) alvo = alvo.split(' ').slice(0, -corte[0].trim().split(' ').length).join(' ');
      return r('web', { q: termo(alvo) });
    }
    // "pense: …" manda a pergunta para a IA; depois de uma resposta dela, "e …" continua o raciocínio
    if (ctx.aberto && (m = /^(?:pense|raciocine|pergunte (?:a|pra|para a) ia|com a ia)[,:]? (?:sobre )?(.+)$/.exec(t))) return r('ia', { q: c.orig.split(' ').slice(-m[1].split(' ').length).join(' ') });
    if (ctx.aberto && ctx.ultima === 'ia' && /^e /.test(t)) return r('ia', { q: c.orig });
    // as habilidades do aplicativo: "habilidade visita domiciliar", "me ensine sobre crase", "o que você sabe sobre PAIF"
    if (/^(?:(?:quais |ver |minhas |as )?(?:habilidades|roteiros)|o que (?:voce )?aprendeu)$/.test(t)) return r('habilidade', { q: '' });
    if ((m = /^(?:(?:habilidades?|roteiros?)(?: (?:sobre|de|do|da|para))?|(?:me ensin[ae]|ensine-me)(?: (?:sobre|a|como))?|o que (?:voce )?(?:sabe|aprendeu) sobre) (.+)$/.exec(t))) return r('habilidade', { q: c.orig.split(' ').slice(-m[1].split(' ').length).join(' ') });
    if (/^((meus|ver( os)? meus) termos|meu glossario|termos (que )?(eu )?(ja )?(pesquisei|procurei))$/.test(t)) return r('termos');
    // continuação da conversa
    if (ctx.opcoes && (m = /^(?:o |a )?(?:numero )?(\d|um|uma|primeir[oa]|dois|duas|segund[oa]|tres|terceir[oa]|quatro|quart[oa]|cinco|quint[oa]|seis|sext[oa]|ultim[oa])$/.exec(t))) {
      var i = /^ultim/.test(m[1]) ? ctx.opcoes : /^\d$/.test(m[1]) ? +m[1] : NUMEROS[m[1]];
      if (i >= 1 && i <= ctx.opcoes) return r('opcao', { i: i - 1 });
    }
    if (ctx.ultima === 'consulta' && /^(mais|outros?( trechos?)?|tem mais|continue)$/.test(t)) return r('mais');
    if (/^(de novo|repete|repetir|outra vez)$/.test(t)) return r('repetir');
    if (ctx.aberto && (m = /^e (?:o |a )?(capitulo (?:\d+|[ivxl]+|[a-z]+)|paginas? \d+(?: (?:a|ate) \d+)?)$/.exec(t)) && parteDoPedido('resumir ' + m[1])) return r('resumirParte', { alvo: parteDoPedido('resumir ' + m[1]), portugues: false });
    // depois de uma pesquisa, "e resiliência?" pesquisa o próximo termo
    if (ctx.ultima === 'web' && (m = /^e (?:sobre |o |a )?(.+)$/.exec(t))) {
      // "e o prazo?" e "e em Roraima?" continuam o assunto; "e resiliência?" é um assunto novo
      var novo = termo(fim(m[1].split(' ').length));
      if (ctx.assuntoWeb && /^(?:(?:qual|quais) (?:e |sao )?)?(?:os? |as? )?(?:prazos?|valor(?:es)?|idade|requisitos?|documentos|regras?|lei|norma|exemplos?|historia|origem|calendario|datas?|em |no |na |para |quem|quando|onde|como|quanto)/.test(m[1])) return r('web', { q: ctx.assuntoWeb + ' ' + novo, assunto: ctx.assuntoWeb });
      return r('web', { q: novo });
    }
    if (ctx.aberto && ctx.ultima === 'consulta' && (m = /^e (?:sobre |quanto a |o |a )?(.+)$/.exec(t))) return r('consulta', { q: fim(m[1].split(' ').length) });

    // ajuda com o que está na tela; "ajuda" sozinho continua mostrando os exemplos
    if (ctx.aberto && /^(?:(?:me (?:ajud[ae]|ajudar)|ajudar)(?: (?:a )?(?:ler|entender)| na leitura| com (?:a leitura|o texto|isso|isto))?(?: (?:nesta|nessa|esta|essa) (?:pagina|parte)| aqui)?|ajuda (?:aqui|na leitura|(?:nesta|nessa) (?:pagina|parte))|nao (?:entendi|estou entendendo)(?: (?:nada|isso|isto|(?:nesta|nessa|esta|essa) (?:pagina|parte)))?|expli(?:que|ca|car)(?:-me)? (?:esta|essa) (?:pagina|parte))$/.test(t)) return r('aqui');
    if (/^(ajuda|comandos|o que (voce )?(faz|sabe fazer)|como (voce )?funciona)$/.test(t)) return r('ajuda');
    if (/^continuar( (a )?(ler|lendo|leitura))?$/.test(t) || /^(onde (eu )?parei|voltar (a|para a) leitura)$/.test(t)) return r('continuar');
    // perguntas sobre a estante e sobre o ritmo
    if (/^((o que|qual)( livro| arquivo| pdf)?( eu)? (devo|posso) ler( agora| hoje)?|o que (eu )?leio( agora| hoje)?|(me )?(sugir[ae]|recomend[ae]|sugestao|recomendacao)\b.*)$/.test(t)) return r('recomendar');
    if (/^(quant[oa]s (livros|arquivos|pdfs)( eu)? (tenho|ha|tem)|como (esta|vai) (a )?(minha )?(estante|biblioteca))$/.test(t)) return r('panorama');
    if (/^(quanto (eu )?(ja )?li hoje|minha (meta|sequencia)|como (esta|vai) (a )?minha (meta|leitura))$/.test(t)) return r('meta');
    if (ctx.aberto && (m = /^(?:em )?quantos dias (?:eu )?(?:termino|acabo)(?: (?:se )?(?:eu )?(?:ler|lendo) (\d{1,3}) ?(?:min|minutos?)(?: por dia)?)?$|^(?:se )?(?:eu )?(?:ler|lendo) (\d{1,3}) ?(?:min|minutos?)(?: por dia)?(?:,? (?:quando|em quanto tempo) (?:eu )?(?:termino|acabo))?$/.exec(t))) return r('prazo', { min: +(m[1] || m[2] || 0) });
    if (ctx.aberto && /^(quanto falta|quanto tempo falta|falta muito)/.test(t)) return r('falta');
    if (ctx.aberto && /^(do que|sobre o que)( (este|esse|o) (texto|livro|artigo|arquivo|pdf))? (se )?(trata|fala)$|^(qual (e )?o (assunto|tema)|(quais )?(os )?(temas|assuntos|palavras[- ]chaves?))( principais)?( (deste|desse|do) (texto|livro|artigo|arquivo|pdf))?$/.test(t)) return r('assunto');

    // "e as consequências?" continua no assunto da pergunta anterior
    if (ctx.aberto && ctx.ultima === 'raciocinio' && (m = /^e (?:as |os |a |o |quais (?:as |os )?)?(causas?|consequencias?|efeitos?|exemplos?)\??$/.exec(t))) return r('raciocinio', { modo: /^caus/.test(m[1]) ? 'causa' : /^exem/.test(m[1]) ? 'exemplo' : 'efeito', q: '', herdar: true });
    if (ctx.aberto && /^(?:(?:quais (?:sao )?)?(?:os )?(?:pontos|ideias) principais|mapa do texto|(?:faca |monte )?(?:um )?(?:mapa|roteiro) (?:do texto|de leitura|de estudo))(?: (?:do|deste|desse) (?:texto|artigo|livro))?\??$/.test(t)) return r('mapa');
    if (ctx.aberto && (m = /^o que (?:o |a |os |as )?(.+?) (?:causa|provoca|gera)m?\??$/.exec(t))) return r('raciocinio', { modo: 'efeito', q: c.orig.replace(/\?+$/, '').split(' ').slice(-m[1].split(' ').length - 1, -1).join(' '), frase: c.orig });
    if (ctx.aberto) {
      var de = '(?: (?:do|da|deste|desse|desta|dessa) (?:texto|autor|autora|estudo|artigo|livro|pesquisa))?\\??$';
      var fixos = [['conclusao', '^(?:(?:qual (?:e |foi )?)?(?:a |as )?(?:conclusao|conclusoes)|o que (?:o autor |o texto )?conclui)'], ['objetivo', '^(?:qual (?:e )?)?(?:o )?objetivo'],
        ['ressalva', '^(?:quais (?:sao )?)?(?:as |os )?(?:ressalvas|limitacoes|criticas|contrapontos)'], ['exemplo', '^(?:(?:quais (?:sao )?|me de |tem )(?:os |um |uns |algum )?)?exemplos?']];
      for (var f = 0; f < fixos.length; f++) if (new RegExp(fixos[f][1] + de).test(t)) return r('raciocinio', { modo: fixos[f][0], q: '' });
      var comAlvo = [['causa', /^(?:por que|porque|(?:qual (?:e )?|quais (?:sao )?)?(?:a |as )?causas? d[eoa]s?|o que causa) (.+?)\??$/],
        ['efeito', /^(?:(?:qual (?:e )?|quais (?:sao )?)?(?:a |as )?consequencias? d[eoa]s?) (.+?)\??$/],
        ['exemplo', /^exemplos? (?:de|do|da|sobre) (.+?)\??$/]];
      for (var g = 0; g < comAlvo.length; g++) if ((m = comAlvo[g][1].exec(t))) return r('raciocinio', { modo: comAlvo[g][0], q: fim(m[1].split(' ').length).replace(/\?+$/, ''), frase: c.orig });
    }

    // pergunta para a estante inteira
    if ((m = /^(?:(?:em )?(?:qual|quais|que)(?: dos (?:meus )?)? (?:livros?|arquivos?|pdfs?|artigos?|textos?) (?:que )?(?:fala[m]?|trata[m]?|tem|cita[m]?|menciona[m]?)(?: (?:de|sobre|do|da|a|o))?|(?:buscar|busque|procurar|procure) (?:na estante|em tudo|em todos(?: os (?:livros|arquivos|pdfs))?)(?: (?:por|sobre))?) (.+)$/.exec(t))) return r('estante', { q: fim(m[1].split(' ').length) });
    if ((m = /^(?:buscar|busque|procurar|procure) (.+) (?:na estante|em tudo|em todos(?: os (?:livros|arquivos|pdfs))?)$/.exec(t))) return r('estante', { q: c.orig.split(' ').slice(1, 1 + m[1].split(' ').length).join(' ') });
    if (ctx.aberto) {
      if (/^(resumo rapido|resum\w* (rapidinho|em poucas palavras|em (3|tres) frases)|em poucas palavras|(me )?(explic\w+|conta) (o texto|este texto|o artigo|o livro)( rapido| em poucas palavras)?)$/.test(t)) return r('rapido');
      if (/^((me )?(teste|testar|interrogue)( me)?|(me )?fa(ca|z) (umas )?perguntas|perguntas de revisao|revisar|revisao|quiz)$/.test(t)) return r('revisar');
      if ((m = /^(?:(?:qual (?:e )?)?(?:a )?(?:diferenca|relacao) entre|compar[ae]r?) (?:o |a |os |as )?(.+?) (?:e|com|x|versus) (?:o |a |os |as )?(.+)$/.exec(t))) {
        var ps = c.orig.split(' '), n2 = m[2].split(' ').length, b2 = ps.slice(-n2).join(' ');
        var ini = t.lastIndexOf(m[1], t.length - m[2].length - 1), a0 = t.slice(0, ini).split(' ').filter(Boolean).length;
        return r('comparar', { a: ps.slice(a0, a0 + m[1].split(' ').length).join(' '), b: b2 });
      }
      if ((m = /^(?:quantas vezes (?:(?:o texto |o autor )?(?:aparece|fala|cita|menciona)(?: (?:a palavra|o termo))?|(?:a palavra|o termo))|(?:em )?(?:que|quais) paginas? (?:aparece|fala(?: de| sobre)?|cita|tem)|onde aparece(?: a palavra)?) (.+?)(?: aparece)?$/.exec(t))) {
        var alvo0 = m[1].replace(/^(o|a|os|as) /, ''), k0 = alvo0.split(' ').length, resto = / aparece$/.test(t) ? c.orig.split(' ').slice(0, -1) : c.orig.split(' ');
        return r('contar', { q: resto.slice(-k0).join(' ') });
      }
      var alvo = parteDoPedido(t);
      if (alvo) return r('resumirParte', { alvo: alvo, portugues: /portugues|traduz/.test(t) });
    }
    // "resumir em português", "resumo traduzido", "traduzir o resumo", "resumir e traduzir o artigo X"
    var pt = /^(?:resum\w*(?: e traduz\w*)?|traduz\w* (?:o )?resumo|traduz\w* e resum\w*)(.*)$/.exec(t);
    if (pt && /traduz|portugues/.test(t)) return r('livro', { acao: 'resumir', nome: pt[1].replace(/\b(em|para o|pro) portugues\b|\btraduzid[oa]\b|\bem portugues\b/g, '').trim(), portugues: true });
    if (ctx.aberto && (m = /^(?:perguntar(?: sobre)?|o que (?:o (?:texto|autor|livro|artigo) )?(?:diz|fala) sobre|onde (?:o (?:texto|autor|livro|artigo) )?(?:fala|diz)(?: sobre| de)?)\s+(.+)$/.exec(t))) return r('consulta', { q: fim(m[1].split(' ').length) });
    if ((m = /^(?:buscar|busque|procurar|procure)(?: (.*))?$/.exec(t))) return r('buscar', { q: m[1] ? fim(m[1].split(' ').length) : '' });
    if (/^(modo |tema )?(noite|noturno|escuro)$/.test(t)) return r('tema', { t: 'noite' });
    if (/^(modo |tema )?(claro|dia|original)$/.test(t)) return r('tema', { t: 'original' });
    if (/^(adicionar|importar)( (um )?(arquivo|pdf|livro))?$/.test(t)) return r('adicionar');
    if ((m = /^(abrir|abra|resumir|resuma|resumo|ouvir|ler|leia|baixar|baixe|excluir|exclua|apagar|apague|remover|remova)(?: (.*))?$/.exec(t))) {
      var v = m[1], acao = /^abr/.test(v) ? 'abrir' : /^resu/.test(v) ? 'resumir' : /^(ouv|ler|leia)/.test(v) ? 'ouvir' : /^baix/.test(v) ? 'baixar' : 'excluir';
      return r('livro', { acao: acao, nome: m[2] ? fim(m[2].split(' ').length) : '' });
    }
    if (ctx.aberto) {
      if ((m = /^(?:(?:ir|va|vai|pular?) (?:para |pra )?)?(?:a )?(?:pagina|pag\.?|p\.) (\d+)$/.exec(t))) return r('pagina', { n: +m[1] });
      var diretas = { 'proxima': 'proxima', 'proxima pagina': 'proxima', 'avancar': 'proxima', 'anterior': 'anterior', 'pagina anterior': 'anterior', 'parar': 'parar', 'pare': 'parar', 'marcar': 'marcar', 'marcar pagina': 'marcar', 'traduzir': 'traduzir', 'grifos': 'grifos', 'notas': 'grifos', 'sumario': 'sumario', 'indice': 'sumario', 'biblioteca': 'biblioteca', 'estante': 'biblioteca', 'voltar': 'biblioteca', 'fechar': 'biblioteca' };
      if (diretas.hasOwnProperty(t)) return r('direta', { acao: diretas[t] });
      // com o arquivo aberto, qualquer outra pergunta é sobre o texto
      var bruto = String(texto).trim();
      if ((m = /^(?:o que quer dizer|(?:qual (?:e )?)?(?:o )?significado d[eao]|nao sei o que (?:e|significa))(?: (?:o|a|os|as|um|uma))? (.+)$/.exec(t))) return r('consulta', { q: fim(m[1].split(' ').length), definir: true });
      if ((m = /^(?:o que (?:e|sao|significa)|quem (?:e|foi|sao)|explique(?:-me)?|explica|defina|definicao de|conceito de)(?: (?:o|a|os|as|um|uma))? (.+)$/.exec(t))) return r('consulta', { q: fim(m[1].split(' ').length), definir: true });
      if (/^(como|por que|porque|qual|quais|quando|onde|quem|o que|para que|existe|ha )/.test(t) || /\?$/.test(bruto)) return r('consulta', { q: c.orig });
    }
    // termo desconhecido, mesmo sem arquivo aberto
    if ((m = /^(?:o que (?:e|significa|quer dizer)|(?:qual (?:e )?)?(?:o )?significado d[eao]|nao sei o que (?:e|significa))(?: (?:o|a|os|as|um|uma))? (.+)$/.exec(t))) return r(ctx.aberto ? 'consulta' : 'significado', ctx.aberto ? { q: fim(m[1].split(' ').length), definir: true } : { q: fim(m[1].split(' ').length) });
    return r('nada', { q: c.orig });
  }

  // a frase do trecho que mais responde: a que junta mais termos da pergunta
  function melhorFrase(E, trecho, termos) {
    var fs = E.dividirFrases(trecho), melhor = fs[0] || trecho, nota = -1;
    fs.forEach(function (f) {
      var ts = E.termos(f), n = termos.filter(function (w) { return ts.indexOf(w) >= 0; }).length;
      if (n > nota) { nota = n; melhor = f; }
    });
    return melhor.length > 320 ? melhor.slice(0, 317).replace(/\s\S*$/, '') + '…' : melhor;
  }

  // contas que valem para o documento inteiro são feitas uma vez só
  var guardado = typeof WeakMap === 'function' ? new WeakMap() : null;
  function indice(E, unidades) {
    var x = guardado && guardado.get(unidades);
    if (x) return x;
    var vocab = Object.create(null), escrita = Object.create(null);
    unidades.forEach(function (u) { u.blocos.forEach(function (b) {
      (b.t.match(/\p{L}+/gu) || []).forEach(function (p) { var w = E.termos(p)[0]; if (w) { vocab[w] = (vocab[w] || 0) + 1; if (!escrita[w]) escrita[w] = p.toLowerCase(); } });
    }); });
    x = { vocab: vocab, escrita: escrita, conceitos: E.conceitos(unidades, 200), frases: null };
    if (guardado) guardado.set(unidades, x);
    return x;
  }
  function frasesDoTexto(E, unidades) {
    var x = indice(E, unidades);
    return x.frases || (x.frases = E.frasesDe(E.marcarPartes(E.semRepeticoes(unidades))).filter(function (f) { return f.parte !== 'referencias'; }));
  }

  // palavras que costumam dizer a mesma coisa: só entram quando a da pergunta não está no texto, e a resposta avisa
  var PARECIDAS = ['crianca infancia infantil menino', 'adolescente adolescencia jovem juventude', 'idoso velhice envelhecimento', 'familia familiar parente',
    'vinculo laco ligacao afeto', 'violencia agressao abuso maustratos', 'beneficio auxilio transferencia', 'escola escolar educacao ensino',
    'trabalho emprego ocupacao renda', 'pobreza vulnerabilidade miseria carencia', 'atendimento acolhimento acompanhamento', 'deficiencia deficiente incapacidade',
    'sofrimento adoecimento angustia', 'cuidado protecao amparo', 'territorio comunidade bairro', 'mulher feminino genero', 'moradia habitacao casa', 'conclusao consideracao resultado']
    .map(function (g) { return g.split(' '); });

  // Acha no texto cada palavra da pergunta: como está, corrigida ou por uma parecida. Conta o que fez.
  function reconhecer(E, unidades, pergunta) {
    // palavras da própria pergunta não são o assunto
    var moldura = /^(autor|autora|texto|livro|artigo|diz|dizem|fala|falam|explica|explique|define|significa|existe|sobre|trata|aparece)$/;
    var palavras = String(pergunta).split(/[^\p{L}\p{N}-]+/u).filter(function (p) { return p && !moldura.test(simples(p)) && E.termos(p).length; });
    var ix = indice(E, unidades), vocab = ix.vocab, r = { usados: [], ausentes: [], corrigidos: [], trocados: [] };
    palavras.forEach(function (p) {
      var w = E.termos(p)[0];
      if (vocab[w]) return r.usados.push(p);
      var grupo = PARECIDAS.filter(function (g) { return g.some(function (x) { return E.termos(x)[0] === w; }); })[0];
      var par = (grupo || []).filter(function (x) { return vocab[E.termos(x)[0]]; })[0];
      if (par) { par = ix.escrita[E.termos(par)[0]]; r.trocados.push([p, par]); return r.usados.push(par); }
      var cand = w.length >= 4 ? Object.keys(vocab).filter(function (v) { return v.length >= 4 && quase(w, v); }).sort(function (a, b) { return vocab[b] - vocab[a]; }) : [];
      if (cand.length) { var certa = ix.escrita[cand[0]]; r.corrigidos.push([p, certa]); r.usados.push(certa); } else r.ausentes.push(p);
    });
    return r;
  }

  // Responde com o que está no texto e conta como chegou lá: o que procurou, o que não apareceu, o que corrigiu.
  function consultar(E, unidades, pergunta) {
    var r = reconhecer(E, unidades, pergunta), junto = r.usados.join(' ');
    var termos = E.termos(junto).filter(function (w, i, v) { return v.indexOf(w) === i; });
    var achados = termos.length ? E.perguntar(unidades, junto, 12) : [];
    var definicao = null, alvo = E.termos(junto).join(' ');
    indice(E, unidades).conceitos.some(function (d) { if (alvo && E.termos(d.termo).join(' ') === alvo) definicao = d; return !!definicao; });
    return {
      termos: r.usados, ausentes: r.ausentes, corrigidos: r.corrigidos, trocados: r.trocados, definicao: definicao,
      achados: achados.map(function (a) { return { u: a.u, frase: melhorFrase(E, a.t, termos), completo: a.achou >= termos.length }; })
    };
  }
  // o que foi lido no lugar do que a pessoa escreveu
  function avisos(r) {
    var p = r.trocados.map(function (c) { return '“' + c[0] + '” não aparece; procurei por “' + c[1] + '”.'; });
    if (r.corrigidos.length) p.unshift('Li “' + r.corrigidos.map(function (c) { return c[0]; }).join('”, “') + '” como “' + r.corrigidos.map(function (c) { return c[1]; }).join('”, “') + '”.');
    return p;
  }
  // a explicação em uma frase, para a pessoa saber o quanto confiar
  function explicar(r) {
    var partes = avisos(r);
    if (!r.achados.length) partes.push(r.ausentes.length ? 'Não apareceu no texto: ' + r.ausentes.join(', ') + '. Tente as palavras que o autor usaria.' : 'Não achei um trecho que junte essas palavras. Pergunte sobre uma de cada vez.');
    else {
      var juntos = r.achados.filter(function (a) { return a.completo; }).length;
      partes.push('Procurei por ' + r.termos.join(', ') + ': ' + (r.termos.length < 2 ? r.achados.length + (r.achados.length === 1 ? ' trecho.' : ' trechos.') : juntos ? juntos + (juntos === 1 ? ' trecho junta' : ' trechos juntam') + ' todas as palavras.' : 'nenhum trecho junta todas; mostro os que chegam mais perto.'));
      if (r.ausentes.length) partes.push('Não apareceu: ' + r.ausentes.join(', ') + '.');
    }
    return partes.join(' ');
  }

  // fontes: [{ b, unidades }] -> os arquivos que respondem, do que mais responde para o que menos
  function naEstante(E, fontes, pergunta) {
    return fontes.map(function (f) {
      var r = consultar(E, f.unidades, pergunta), juntos = r.achados.filter(function (a) { return a.completo; });
      var melhor = r.definicao ? { u: r.definicao.u, frase: r.definicao.frase } : juntos[0] || r.achados[0];
      var vezes = r.termos.length ? r.termos.reduce(function (n, p) { return n + contar(E, f.unidades, p).total; }, 0) : 0;
      // palavra que falta ou que foi trocada pesa contra: o arquivo que tem a palavra pedida vem antes
      return { b: f.b, melhor: melhor, trechos: r.achados.length, falta: r.ausentes, avisos: avisos(r), nota: (juntos.length ? 1000 : 0) - r.ausentes.length * 2000 - (r.trocados.length + r.corrigidos.length) * 1500 + (r.definicao ? 500 : 0) + vezes };
    }).filter(function (x) { return x.melhor && !x.falta.length; }).sort(function (a, b) { return b.nota - a.nota; });
  }
  function temTodos(ts, quer) { return quer.length > 0 && quer.every(function (w) { return ts.indexOf(w) >= 0; }); }
  // quantas vezes e em que páginas; expressão de várias palavras conta quando elas vêm em sequência
  function contar(E, unidades, alvo) {
    var r = reconhecer(E, unidades, alvo), quer = E.termos(r.usados.join(' ')), total = 0, onde = [];
    if (quer.length && !r.ausentes.length) unidades.forEach(function (u) {
      var n = 0;
      u.blocos.forEach(function (b) {
        var ts = E.termos(b.t);
        for (var i = 0; i + quer.length <= ts.length; i++) if (quer.every(function (w, k) { return ts[i + k] === w; })) n++;
      });
      if (n) { total += n; onde.push({ u: u.i, n: n }); }
    });
    return { termo: r.usados.join(' ') || alvo, total: total, onde: onde, avisos: avisos(r) };
  }
  // duas ideias: as frases em que aparecem juntas; se não houver, a melhor de cada uma
  function comparar(E, unidades, a, b) {
    var ra = reconhecer(E, unidades, a), rb = reconhecer(E, unidades, b);
    var qa = E.termos(ra.usados.join(' ')), qb = E.termos(rb.usados.join(' ')), falta = ra.ausentes.concat(rb.ausentes);
    var juntas = falta.length ? [] : frasesDoTexto(E, unidades).filter(function (f) { var ts = E.termos(f.t); return temTodos(ts, qa) && temTodos(ts, qb); });
    var saida = juntas.slice(0, 4).map(function (f) { return { u: f.u, frase: f.t }; });
    if (!saida.length) [ra, rb].forEach(function (x) {
      var c = x.usados.length && consultar(E, unidades, x.usados.join(' '));
      var d = c && (c.definicao ? { u: c.definicao.u, frase: c.definicao.frase } : c.achados[0]);
      if (d && !saida.some(function (s) { return s.frase === d.frase; })) saida.push({ u: d.u, frase: d.frase });
    });
    var texto = avisos(ra).concat(avisos(rb));
    if (falta.length) texto.push('Não apareceu no texto: ' + falta.join(', ') + '.');
    if (juntas.length) texto.push('“' + a + '” e “' + b + '” aparecem juntos em ' + juntas.length + (juntas.length === 1 ? ' frase.' : ' frases.'));
    else if (saida.length) texto.push('Não há frase que junte os dois; mostro o que o texto diz de cada um. A comparação fica com você.');
    return { texto: texto.join(' '), trechos: saida };
  }
  // temas sem repetir palavra: "acompanhamento contínuo" e "contínuo favorece" contam como um
  function temas(E, frases, n) {
    var vistas = {};
    return E.palavrasChave(frases, 30).map(function (k) { return k.termo; }).filter(function (t) {
      var ps = E.termos(t);
      if (!ps.length || ps.some(function (p) { return vistas[p]; })) return false;
      ps.forEach(function (p) { vistas[p] = 1; });
      return true;
    }).slice(0, n || 6);
  }
  function rapido(E, unidades) {
    return E.escolher(frasesDoTexto(E, unidades), 3).map(function (f) { return { u: f.u, frase: f.t }; });
  }
  // perguntas de lacuna: uma frase importante sem um dos termos principais, e três opções
  function revisao(E, unidades, n, sorte) {
    sorte = sorte || Math.random;
    var frases = frasesDoTexto(E, unidades), chaves = [];
    E.palavrasChave(frases, 20).forEach(function (k) {
      k.termo.split(' ').forEach(function (p) { if (p.length >= 4 && !/^(diante|junto|atrav[eé]s|dentro|fora|ainda|quando|sendo|meio)$/.test(p) && !/(ndo|am|ou|mente|[^v]idos?)$/.test(p) && E.termos(p).length && chaves.indexOf(p) < 0) chaves.push(p); });
    });
    if (chaves.length < 3) return [];
    function embaralhar(l) { for (var i = l.length - 1; i > 0; i--) { var j = Math.floor(sorte() * (i + 1)), x = l[i]; l[i] = l[j]; l[j] = x; } return l; }
    var usadas = {}, saida = [];
    // as frases mais representativas primeiro; se não bastarem, o resto do texto, espalhado
    var salto = Math.max(1, Math.floor(frases.length / 200));
    E.escolher(frases, 20).concat(frases.filter(function (f, i) { return i % salto === 0; })).forEach(function (f) {
      if (saida.length >= (n || 5) || f.t.length > 260 || E.termos(f.t).length < 4 || saida.some(function (s) { return s.frase === f.t; })) return;
      var certo = chaves.filter(function (k) { return !usadas[k] && new RegExp('(^|[^\\p{L}])' + k + '(?![\\p{L}])', 'iu').test(f.t); })[0];
      if (!certo) return;
      // mesmo número e mesma terminação: a alternativa errada não se entrega pelo formato
      function feitio(k) { return (/s$/.test(k) === /s$/.test(certo) ? 2 : 0) + (k.slice(-2) === certo.slice(-2) ? 1 : 0); }
      var erradas = embaralhar(chaves.filter(function (k) { return k !== certo && f.t.toLowerCase().indexOf(k) < 0; })).sort(function (a, b) { return feitio(b) - feitio(a); }).slice(0, 2);
      if (erradas.length < 2) return;
      usadas[certo] = 1;
      saida.push({ u: f.u, frase: f.t, lacuna: f.t.replace(new RegExp('(^|[^\\p{L}])' + certo + '(?![\\p{L}])', 'giu'), '$1_____'), certo: certo, opcoes: embaralhar([certo].concat(erradas)) });
    });
    return saida;
  }

  // Raciocínio por marcadores: acha as frases em que o autor sinaliza causa, conclusão, ressalva etc.
  // Não interpreta: mostra a frase e a pista que levou a ela.
  var PISTAS = {
    causa: ['causas', /\b(porque|pois|devido a[os]?|em razao d[eao]|por causa d[eao]|decorre(m)? d[eao]|em virtude d[eao]|uma vez que|ja que|provocad[oa]s? por)\b/],
    efeito: ['consequências', /\b(por isso|portanto|consequentemente|como consequencia|resulta(m)? em|leva(m)? a|gera(m)?|provoca(m)?|acarreta(m)?|de modo que)\b/],
    conclusao: ['conclusões', /\b(conclui-se|concluimos|em conclusao|conclusao|portanto|em suma|em sintese|por fim|dessa forma|desse modo|assim sendo)\b/],
    objetivo: ['objetivos', /\b(objetivo|objetiva|tem por finalidade|pretende|busca analisar|visa)\b/],
    exemplo: ['exemplos', /\b(por exemplo|como exemplo|a exemplo d[eao]|exemplifica|tais como|ilustra)\b/],
    ressalva: ['ressalvas', /\b(porem|contudo|entretanto|no entanto|todavia|apesar d[eao]|embora|limitac\w+|ressalva)\b/]
  };
  function raciocinar(E, unidades, tipo, q) {
    var r = q ? reconhecer(E, unidades, q) : null, quer = r ? E.termos(r.usados.join(' ')) : [];
    var nome = PISTAS[tipo][0], lista = [];
    if (!(r && (r.ausentes.length || !quer.length))) frasesDoTexto(E, unidades).forEach(function (f, k) {
      var m = PISTAS[tipo][1].exec(simples(f.t));
      if (!m) return;
      var ts = E.termos(f.t), n = quer.filter(function (w) { return ts.indexOf(w) >= 0; }).length;
      if (quer.length && !n) return;
      lista.push({ u: f.u, frase: f.t, pista: m[0], n: n, k: k });
    });
    // mais termos da pergunta primeiro; conclusões costumam estar no fim do texto
    lista.sort(function (a, b) { return b.n - a.n || (tipo === 'conclusao' ? b.k - a.k : a.k - b.k); });
    var pistas = lista.map(function (x) { return x.pista; }).filter(function (p, i, v) { return v.indexOf(p) === i; }).slice(0, 3);
    var texto = (r ? avisos(r) : []).concat(lista.length
      ? ['Procurei ' + nome + (quer.length ? ' ligadas a ' + r.usados.join(', ') : '') + ' pelas pistas “' + pistas.join('”, “') + '”: ' + lista.length + (lista.length === 1 ? ' frase.' : ' frases.') + ' Confira no texto se a relação é essa.']
      : ['Não achei ' + nome + ' sinalizadas no texto.']).join(' ');
    return { texto: texto, trechos: lista };
  }

  // o esqueleto do texto: objetivo, conclusão e ressalva, uma frase de cada, sem repetir
  function mapa(E, unidades) {
    var usadas = {};
    return [['objetivo', 'Objetivo'], ['conclusao', 'Conclusão'], ['ressalva', 'Ressalva']].map(function (x) {
      var a = raciocinar(E, unidades, x[0], '').trechos.filter(function (f) { return !usadas[f.frase]; })[0];
      if (a) usadas[a.frase] = 1;
      return { nome: x[1], achado: a || null };
    });
  }

  // ---------- o que vai à IA: escolhido entre TODAS as páginas do arquivo, não só o começo ----------
  var TETO_IA = 11500;   // cabe inteiro no limite de documento do cliente (12 mil caracteres)
  var GERAL = /\b(resum[aeio]\w*|do que (se )?trata|sobre o que|assunto|pontos? principa(l|is)|ideias? principa(l|is)|visao geral|(arquivo|documento|livro|texto|pdf) (todo|inteiro|completo)|(todo|inteiro) (o )?(arquivo|documento|livro|texto|pdf))\b/;
  // palavras do pedido que não dizem o assunto: sozinhas, o pedido vale para o arquivo inteiro
  var DE_PEDIDO = /^(resum\w*|explique|explica|diga|mostre|faca|fale|quais|qual|ponto|pontos|principal|principais|ideia|ideias|arquivo|documento|livro|texto|pdf|todo|toda|inteiro|completo|trata|assunto|visao|geral|autor|pagina|paginas)$/;
  function raiz5(w) { return w.length > 5 ? w.replace(/(oes|ao|ais|al|es|s)$/, '') : w; }
  function passagens(E, unidades, lugar) {
    var saida = [];
    unidades.forEach(function (u) {
      var marca = '(' + lugar(u.i) + ') ', atual = '';
      function fechar() { if (atual) { saida.push({ u: u.i, t: marca + atual, k: saida.length }); atual = ''; } }
      u.blocos.forEach(function (b) {
        var t = String(b.t || '').replace(/\s+/g, ' ').trim();
        if (!t) return;
        (t.length > 700 ? E.dividirFrases(t) : [t]).forEach(function (f) {
          while (f.length > 700) { fechar(); atual = f.slice(0, 700); fechar(); f = f.slice(700); }
          if (atual && atual.length + f.length > 700) fechar();
          atual += (atual ? ' ' : '') + f;
        });
      });
      fechar();
    });
    return saida;
  }
  // “página 12”, “páginas 3 a 8”: devolve os índices pedidos (a partir de 0) ou null
  function paginasPedidas(q) {
    var m = /\b(?:paginas?|pags?\.?|p\.) ?(\d{1,4})(?: ?(?:a|ate|-|e) ?(\d{1,4}))?\b/.exec(simples(q));
    if (!m) return null;
    var a = +m[1], b = +(m[2] || m[1]);
    return [Math.min(a, b) - 1, Math.max(a, b) - 1];
  }
  function contextoIA(E, unidades, pergunta, lugar, opcoes) {
    var o = opcoes || {}, teto = o.teto || TETO_IA;
    var faixa = o.folha ? paginasPedidas(pergunta) : null;
    var base = faixa ? unidades.filter(function (u) { return u.i >= faixa[0] && u.i <= faixa[1]; }) : unidades;
    if (!base.length) { base = unidades; faixa = null; }
    var todas = passagens(E, base, lugar);
    var soma = function (l) { return l.reduce(function (s, x) { return s + x.t.length + 2; }, 0); };
    var lidas = base.filter(function (u) { return u.blocos.length; }).length;
    function entregar(lista, modo) {
      var us = [];
      lista.sort(function (a, b) { return a.k - b.k; }).forEach(function (x) { if (us.indexOf(x.u) < 0) us.push(x.u); });
      return { texto: lista.map(function (x) { return x.t; }).join('\n\n'), modo: modo, paginas: us, lidas: lidas };
    }
    if (soma(todas) <= teto) return entregar(todas, 'inteiro');
    var termos = E.termos(pergunta + ' ' + (o.anterior || '')).filter(function (w) { return !DE_PEDIDO.test(w); }).map(raiz5).filter(function (w, i, v) { return v.indexOf(w) === i; });
    var ts = todas.map(function (x) { return E.termos(x.t).map(raiz5); });
    var media = ts.reduce(function (s, t) { return s + t.length; }, 0) / ts.length || 1, df = {};
    termos.forEach(function (w) { df[w] = ts.filter(function (t) { return t.indexOf(w) >= 0; }).length; });
    var notas = todas.map(function (x, k) {
      var nota = 0, achou = 0;
      termos.forEach(function (w) {
        var f = ts[k].filter(function (y) { return y === w; }).length;
        if (!f) return;
        achou++;
        nota += Math.log(1 + (todas.length - df[w] + 0.5) / (df[w] + 0.5)) * f * 2.2 / (f + 1.2 * (0.25 + 0.75 * ts[k].length / media));
      });
      return { x: x, nota: termos.length ? nota * achou / termos.length : 0 };
    }).filter(function (n) { return n.nota > 0; }).sort(function (a, b) { return b.nota - a.nota || a.x.k - b.x.k; });
    var escolhidas = [], usado = 0;
    function por(x) {
      if (!x || escolhidas.indexOf(x) >= 0 || usado + x.t.length + 2 > teto) return;
      escolhidas.push(x); usado += x.t.length + 2;
    }
    // uma amostra de cada parte, do começo ao fim
    function espalhar(ate) {
      var n = Math.max(2, Math.min(todas.length, Math.floor((ate - usado) / 700)));
      for (var i = 0; i < n; i++) {
        var ini = Math.floor(i * todas.length / n), fim = Math.floor((i + 1) * todas.length / n), grupo = todas.slice(ini, fim);
        var melhor = E.escolher(grupo.map(function (x) { return { t: x.t, u: x.u }; }), 1)[0];
        por(melhor ? grupo.filter(function (x) { return x.t === melhor.t; })[0] : grupo[0]);
      }
    }
    // pedido sobre o todo, ou nenhuma palavra encontrada: amostra de todas as partes
    if (GERAL.test(simples(pergunta)) && !(notas.length && termos.length > 1) || !notas.length) {
      por(todas[0]); por(todas[todas.length - 1]); espalhar(teto);
      return entregar(escolhidas, 'panorama');
    }
    por(todas[0]);
    notas.slice(0, 3).forEach(function (n) { por(n.x); por(todas[n.x.k + 1]); por(todas[n.x.k - 1]); });
    notas.forEach(function (n) { por(n.x); });
    if (usado < teto * 0.6) espalhar(teto);
    return entregar(escolhidas, 'busca');
  }
  // frase que conta à pessoa quanto do arquivo foi junto
  function contaEnvio(c, lugar) {
    if (c.modo === 'inteiro') return 'Enviei à IA o texto inteiro que consegui ler.';
    var nomes = c.paginas.slice(0, 10).map(lugar).join(', ') + (c.paginas.length > 10 ? ' e outras ' + (c.paginas.length - 10) : '');
    return (c.modo === 'panorama' ? 'Li o arquivo todo e enviei à IA amostras de cada parte: ' : 'Procurei no arquivo todo e enviei à IA os trechos mais ligados à pergunta: ') + nomes + '.';
  }

  // ---------- prazos, datas e valores do arquivo inteiro, cada um com a sua página ----------
  var NUM = '(\\d{1,4}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|quinze|vinte|trinta|quarenta e cinco|sessenta|noventa|cento e vinte|cento e oitenta)( \\([^)]*\\))?';
  var MES = '(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)';
  var FATOS = {
    prazos: new RegExp('\\bprazos?\\b|\\bdata limite\\b|\\bate o (ultimo )?dia\\b|\\b(em ate|dentro de|no maximo|no periodo de) ' + NUM + ' (dias?|horas?|mes|meses|anos?)\\b|\\bate ' + NUM + ' (dias?|horas?|mes|meses)\\b|\\b' + NUM + ' dias? (uteis|corridos)\\b'),
    datas: new RegExp('\\b\\d{1,2}[/.]\\d{1,2}[/.](19|20)\\d{2}\\b|\\b\\d{1,2}[º°o]? de ' + MES + '\\b|\\b' + MES + '( de |/)(19|20)\\d{2}\\b'),
    valores: /r\$ ?\d|\d ?%|\bsalarios? minimos?\b/
  };
  function fatos(E, unidades) {
    var saida = { prazos: [], datas: [], valores: [] }, vistas = {};
    E.marcarPartes(E.semRepeticoes(unidades)).forEach(function (b) {
      if (b.parte === 'referencias') return;
      E.dividirFrases(b.t).forEach(function (f) {
        var s = simples(f);
        Object.keys(FATOS).forEach(function (k) {
          var m = FATOS[k].exec(s);
          if (!m || vistas[k + s]) return;
          vistas[k + s] = 1;
          // frase comprida: fica o pedaço em volta do achado
          var ini = Math.max(0, m.index - 140), frase = f.length <= 320 ? f : (ini ? '…' : '') + f.slice(ini, ini + 300).trim() + '…';
          saida[k].push({ u: b.u, frase: frase });
        });
      });
    });
    return saida;
  }
  // “quais os prazos?”, “datas e valores do documento”; pergunta sobre UM prazo continua sendo pergunta ao texto
  function pedidoFatos(texto) {
    var t = simples(texto).replace(/[?.!]+$/, '');
    var m = /^(?:quais (?:sao )?|liste |listar |mostre |ver )?(?:todos |todas )?(?:os |as )?(prazos|datas|valores)(?:(?:,| e) (?:as |os )?(?:prazos|datas|valores))*(?: (?:do|deste|desse|neste|nesse|no) (?:arquivo|documento|texto|pdf))?$/.exec(t);
    return m ? m[1] : '';
  }

  var API = { fatos: fatos, pedidoFatos: pedidoFatos, contextoIA: contextoIA, contaEnvio: contaEnvio, paginasPedidas: paginasPedidas, mapa: mapa, raciocinar: raciocinar, simples: simples, quase: quase, limpar: limpar, passos: passos, parteDoPedido: parteDoPedido, acharLivros: acharLivros, recomendar: recomendar, panorama: panorama, interpretar: interpretar, termo: termo, ehTermo: ehTermo, acharHabilidades: acharHabilidades, pedeRaciocinio: pedeRaciocinio, consultar: consultar, explicar: explicar, contar: contar, naEstante: naEstante, comparar: comparar, rapido: rapido, temas: temas, revisao: revisao, limparSelecao: limparSelecao, FILTROS_WEB: FILTROS_WEB, fonte: fonte, casaTermo: casaTermo, trechosDaPagina: trechosDaPagina, arrumarResultados: arrumarResultados, respostaRapida: respostaRapida, pedidoArtigos: pedidoArtigos, ajusteArtigos: ajusteArtigos, variacoesDaBusca: variacoesDaBusca, juntarBuscas: juntarBuscas, cruzarFontes: cruzarFontes };
  raiz.PaulusLeitorCerebro = API;
  if (typeof module === 'object' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);

// Ferramentas de estudo do Leitor: resumo de artigo, livro e capítulo, ir para página ou título, perguntas ao texto,
// índice de nomes, conceitos e referência. Tudo por contas no próprio aparelho, sem IA e sem internet.
// O resumo é EXTRATIVO: escolhe frases que estão no texto, cada uma com o lugar de onde saiu. Testado em tests/leitor-estudo.test.mjs.
//
// Formato de entrada: unidades = [{ i, blocos: [{ t, titulo, id }] }]  (i = página do PDF ou capítulo do EPUB, a partir de 0)
(function (raiz) {
  'use strict';

  function semAcento(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function limpo(s) { return String(s || '').replace(/\u00ad/g, '').replace(/\s+/g, ' ').trim(); }

  var VAZIAS = {};
  ('a o as os um uma uns umas de do da dos das em no na nos nas por pelo pela pelos pelas para pra com sem sob sobre entre e ou mas que se como quando onde ' +
   'qual quais quem cujo cuja mais menos muito muita muitos muitas pouco tambem ja ainda assim entao pois porque porem contudo todavia apenas so sao ser foi ' +
   'era sendo sido estar esta estao estava ter tem tinha teve ha havia haver pode podem poder deve devem seu sua seus suas dele dela deles delas ele ela eles ' +
   'elas este estes essa esse essas esses isso isto aquele aquela aquilo lhe lhes nos me te eu tu voce nao sim nem ate apos antes depois durante contra desde ' +
   'cada todo toda todos todas outro outra outros outras mesmo mesma proprio tal tais tanto segundo conforme forma parte vez vezes ' +
   'the of and to in is are was were be been being that this these those for with as by on at from or an it its their his her they them we our you your he she ' +
   'not but if than then so such can could may might will would should have has had do does did into over between also which who whom whose what when where how ' +
   'el la los las del y en que por con una uno para se es son fue al lo su sus como pero mas este esta estos estas ese esa ' +
   'alem disso atraves dentre partir ademais outrossim entanto portanto')
    .split(' ').forEach(function (p) { VAZIAS[p] = 1; });

  // plural simples, para "famílias" e "família" contarem juntas
  function raizDe(p) {
    if (p.length > 4 && /oes$|aes$/.test(p)) return p.slice(0, -3) + 'ao';
    if (p.length > 4 && /ais$/.test(p)) return p.slice(0, -2) + 'l';
    if (p.length > 4 && /ns$/.test(p)) return p.slice(0, -2) + 'm';
    if (p.length > 3 && /s$/.test(p) && !/ss$|is$/.test(p)) return p.slice(0, -1);
    return p;
  }
  function termos(t) {
    return (semAcento(t).match(/[a-z]{3,}/g) || []).filter(function (p) { return !VAZIAS[p]; }).map(raizDe);
  }
  function palavras(t) { return (String(t || '').match(/[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu) || []).length; }

  // ---------- frases ----------
  var ABREVIADAS = /(?:^|[\s(])(?:al|p|pp|pag|pág|fig|figs|tab|cap|art|arts|inc|vol|ed|org|orgs|coord|dr|dra|sr|sra|prof|profa|cf|vs|ex|e\.g|i\.e|n|no|nº|séc|sec|st|mr|mrs|\p{Lu})\.$/iu;
  function dividirFrases(t) {
    var s = limpo(t), saida = [], ini = 0, m, re = /[.!?…]+["'”’»)\]]*(?=\s+["'“‘«(\[—–-]?\s*[\p{Lu}\d]|\s*$)/gu;
    while ((m = re.exec(s))) {
      var fim = m.index + m[0].length, pedaco = s.slice(ini, fim);
      if (m[0].charAt(0) === '.' && m[0].charAt(1) !== '.' && ABREVIADAS.test(s.slice(ini, m.index + 1))) continue;
      if (pedaco.trim()) saida.push(pedaco.trim());
      ini = fim;
    }
    if (s.slice(ini).trim()) saida.push(s.slice(ini).trim());
    return saida;
  }

  // cabeçalho e rodapé corridos: bloco curto, no começo ou no fim, que se repete em muitas páginas
  function semRepeticoes(unidades) {
    if (unidades.length < 2) return unidades;
    var vezes = Object.create(null);
    function chave(t) { return semAcento(limpo(t)).replace(/\d+/g, '#'); }
    function beiras(u) { var n = u.blocos.length; return u.blocos.filter(function (b, k) { return (k < 2 || k >= n - 2) && b.t.length < 120; }); }
    unidades.forEach(function (u) {
      var vistos = {};
      beiras(u).forEach(function (b) { var c = chave(b.t); if (!vistos[c]) { vistos[c] = 1; vezes[c] = (vezes[c] || 0) + 1; } });
    });
    var minimo = unidades.length < 4 ? unidades.length : Math.max(3, Math.ceil(unidades.length * 0.3));
    return unidades.map(function (u) {
      var fora = beiras(u).filter(function (b) { return vezes[chave(b.t)] >= minimo && !ehTituloDeParte(b.t); });
      return { i: u.i, blocos: u.blocos.filter(function (b) { return fora.indexOf(b) < 0; }) };
    });
  }

  // ---------- folha escaneada ----------
  function semTexto(blocos) { return blocos.reduce(function (n, b) { return n + limpo(b.t).length; }, 0) < 60; }
  // O OCR devolve linhas. Linha em branco separa parágrafos; título de parte ou de capítulo fica sozinho, para o resumo achar as divisões.
  function blocosDoOcr(texto) {
    var saida = [], atual = '';
    function fechar() { var t = limpo(atual); atual = ''; if (t) saida.push({ t: t, titulo: false }); }
    String(texto || '').split(/\r?\n/).forEach(function (linha) {
      var l = linha.trim();
      if (!l) return fechar();
      if (ehTituloDeParte(l) || (l.length <= 90 && RE_CAP.test(l) && !/[.;,]$/.test(l))) { fechar(); saida.push({ t: limpo(l), titulo: true }); return; }
      if (/\p{L}-$/u.test(atual) && /^\p{Ll}/u.test(l)) atual = atual.slice(0, -1) + l; else atual += (atual ? ' ' : '') + l;
    });
    fechar();
    return saida;
  }

  // ---------- partes de um artigo ----------
  var PARTES = [
    ['resumo', /^(resumo|abstract|resumen|r[ée]sum[ée]|summary)\b/],
    ['palavras', /^(palavras[- ]chaves?|keywords?|key words|palabras clave|descritores)\b/],
    ['introducao', /^(introducao|introduction|introduccion|apresentacao)\b/],
    ['metodo', /^(metodo|metodos|metodologia|methods?|methodology|materiais e metodos|materials and methods|percurso metodologico)\b/],
    ['resultados', /^(resultados?( e discussao)?|results?( and discussion)?|achados|findings)\b/],
    ['discussao', /^(discussao|discussion)\b/],
    ['conclusao', /^(conclusao|conclusoes|consideracoes finais|conclusions?|concluding remarks|consideraciones finales)\b/],
    ['referencias', /^(referencias( bibliograficas)?|references|bibliografia|bibliography)\b/]
  ];
  function nomeDaParte(t) {
    var s = semAcento(limpo(t)).replace(/^(\d{1,2}(\.\d{1,2})*\.?|[ivx]{1,5}\.)\s+/, '');
    for (var i = 0; i < PARTES.length; i++) if (PARTES[i][1].test(s)) return PARTES[i][0];
    return '';
  }
  function ehTituloDeParte(t) { var s = limpo(t); return s.length <= 60 && !/[.;,]$/.test(s) && !!nomeDaParte(s); }

  // Separa o documento em blocos marcados com a parte a que pertencem. "Resumo: texto..." na mesma linha também vale.
  function marcarPartes(unidades) {
    var parte = '', saida = [];
    unidades.forEach(function (u) {
      u.blocos.forEach(function (b) {
        var ant = saida[saida.length - 1], ini = limpo(b.t);
        if (ant && ant.parte !== 'palavras' && !ant.titulo && !b.titulo && /[\p{Ll},-]$/u.test(ant.t) && /^\p{Ll}/u.test(ini)) {
          ant.t = /\p{L}-$/u.test(ant.t) ? ant.t.slice(0, -1) + ini : ant.t + ' ' + ini; return;
        }
        var t = limpo(b.t);
        if (!t) return;
        if (ehTituloDeParte(t)) { parte = nomeDaParte(t); saida.push({ u: u.i, t: t, titulo: true, parte: parte }); return; }
        var junto = /^\s*(resumo|abstract|resumen|palavras[- ]chaves?|keywords?|key words|palabras clave|descritores|introdu[çc][ãa]o|introduction|refer[êe]ncias|references)\s*[:.—–-]\s*(.+)$/i.exec(t)
          || /^\s*(RESUMO|ABSTRACT|RESUMEN)\s+(\p{Lu}.+)$/u.exec(t);
        if (junto) { parte = nomeDaParte(junto[1]); saida.push({ u: u.i, t: junto[2], titulo: false, parte: parte }); return; }
        // depois das palavras-chave vem o texto: elas ocupam um bloco só
        if (parte === 'palavras' && saida.length && saida[saida.length - 1].parte === 'palavras' && !saida[saida.length - 1].titulo) parte = '';
        saida.push({ u: u.i, t: t, titulo: !!b.titulo, parte: parte });
      });
    });
    return saida;
  }

  // frases aproveitáveis, com o lugar de onde saíram
  function frasesDe(blocos) {
    var saida = [];
    blocos.forEach(function (b) {
      if (b.titulo || b.parte === 'referencias' || b.parte === 'palavras') return;
      dividirFrases(b.t).forEach(function (f, k) { saida.push({ t: f, u: b.u, parte: b.parte, primeira: k === 0, n: saida.length }); });
    });
    return saida;
  }

  var DICAS = /\b(objetivo|objetiva|conclui|conclusao|resultados? (mostr|indic|apont|suger|revel)|portanto|em sintese|em suma|conclui-se|este (artigo|estudo|trabalho|capitulo|livro)|defende|argumenta|propoe|principal|fundamental|in conclusion|we (found|show|conclude|argue|propose)|this (study|paper|article|chapter|book)|aim|results? (show|suggest|indicat))/;
  function serve(f) {
    var n = palavras(f.t);
    if (n < 8 || n > 70) return false;
    if (!/^["'“‘«(\[—–-]?\s*[\p{Lu}\d]/u.test(f.t)) return false;                       // pedaço que começa no meio da frase
    if (/^(figura|fig\.|tabela|table|figure|quadro|gr[áa]fico|fonte:|nota:|source:)/i.test(f.t)) return false;
    if (/https?:\/\/|www\.|\bdoi\b|©|issn|isbn/i.test(f.t)) return false;
    return (f.t.match(/\d/g) || []).length < f.t.length * 0.2;
  }
  function pesos(frases) {
    var freq = Object.create(null);
    frases.forEach(function (f) { termos(f.t).forEach(function (w) { freq[w] = (freq[w] || 0) + 1; }); });
    return freq;
  }
  function parecido(a, b) {
    var n = 0, total = Object.create(null);
    a.forEach(function (w) { total[w] = 1; });
    b.forEach(function (w) { if (total[w] === 1) { n++; total[w] = 2; } else if (!total[w]) total[w] = 2; });
    var u = Object.keys(total).length;
    return u ? n / u : 0;
  }
  // As n frases mais representativas, sem repetir ideia, devolvidas na ordem do texto.
  function escolher(frases, n, op) {
    op = op || {};
    var freq = op.freq || pesos(frases), titulo = {};
    termos(op.titulo || '').forEach(function (w) { titulo[w] = 1; });
    var cand = frases.filter(serve).map(function (f) {
      var ts = termos(f.t), unicos = ts.filter(function (w, k) { return ts.indexOf(w) === k; });
      var nota = unicos.reduce(function (s, w) { return s + Math.log(1 + (freq[w] || 0)) + (titulo[w] ? 1.5 : 0); }, 0) / Math.sqrt(unicos.length + 4);
      if (DICAS.test(semAcento(f.t))) nota *= 1.35;
      if (f.primeira) nota *= 1.1;
      if (/^(isso|isto|esse|essa|este|esta|ele|ela|eles|elas|alem disso|por outro lado|assim|it|they|this)\b/.test(semAcento(f.t)) && !DICAS.test(semAcento(f.t))) nota *= 0.75;
      return { f: f, ts: unicos, nota: nota };
    }).sort(function (a, b) { return b.nota - a.nota || a.f.n - b.f.n; });
    var fora = op.fora || [], escolhidas = [];
    for (var i = 0; i < cand.length && escolhidas.length < n; i++) {
      var c = cand[i];
      if (escolhidas.concat(fora).every(function (e) { return parecido(c.ts, e.ts || termos(e.t)) < 0.5; })) escolhidas.push(c);
    }
    return escolhidas.map(function (c) { return c.f; }).sort(function (a, b) { return a.n - b.n; });
  }

  // ---------- palavras-chave ----------
  function palavrasChave(frases, k) {
    var um = Object.create(null), dois = Object.create(null), forma = Object.create(null);
    frases.forEach(function (f) {
      var ps = f.t.match(/\p{L}+(?:-\p{L}+)*/gu) || [], ant = '', antOrig = '';
      ps.forEach(function (p) {
        var s = semAcento(p);
        if (s.length < 3 || VAZIAS[s] || /-se$/.test(s)) { if (!/^(de|da|do|das|dos|e|of)$/.test(s)) ant = ''; else if (ant && antOrig.indexOf(' ') < 0) antOrig += ' ' + p.toLowerCase(); return; }
        var r = raizDe(s);
        um[r] = (um[r] || 0) + 1;
        if (!forma[r]) forma[r] = p.toLowerCase();
        if (ant) { var par = ant + ' ' + r; dois[par] = (dois[par] || 0) + 1; if (!forma[par]) forma[par] = antOrig + ' ' + p.toLowerCase(); }
        ant = r; antOrig = p.toLowerCase();
      });
    });
    var lista = Object.keys(dois).filter(function (x) { return dois[x] >= 3; }).map(function (x) { return { k: x, n: dois[x], nota: dois[x] * 2.5 }; });
    Object.keys(um).forEach(function (x) {
      if (um[x] < 2) return;
      // palavra que só aparece dentro de uma expressão já escolhida não entra sozinha
      var dentro = lista.some(function (p) { return (' ' + p.k + ' ').indexOf(' ' + x + ' ') >= 0 && p.n >= um[x] * 0.6; });
      if (!dentro) lista.push({ k: x, n: um[x], nota: um[x] });
    });
    return lista.sort(function (a, b) { return b.nota - a.nota || a.k.localeCompare(b.k); }).slice(0, k || 10).map(function (x) { return { termo: forma[x.k], vezes: x.n }; });
  }

  // ---------- resumo de artigo ----------
  function resumoArtigo(unidades, meta) {
    meta = meta || {};
    var blocos = marcarPartes(semRepeticoes(unidades)), todas = frasesDe(blocos), freq = pesos(todas);
    var doAutor = [];
    for (var r = 0; r < blocos.length; r++) {
      var bl = blocos[r];
      if (doAutor.length && (bl.parte !== 'resumo' || bl.titulo || /^abstract\b/i.test(bl.t))) break;
      if (bl.parte === 'resumo' && !bl.titulo) doAutor.push(bl);
    }
    var autor = '', tamanho = 0, lugar = doAutor.length ? doAutor[0].u : 0;
    doAutor.some(function (b) { if (tamanho > 2500) return true; autor += (autor ? ' ' : '') + b.t; tamanho = autor.length; return false; });
    // sem título de Introdução, o "resumo" engoliria o artigo: fica só o começo dele
    if (autor.length > 3000) autor = dividirFrases(autor).reduce(function (s, f) { return s.length < 1800 ? s + (s ? ' ' : '') + f : s; }, '');
    var chaves = blocos.filter(function (b) { return b.parte === 'palavras' && !b.titulo; })[0];
    var corpo = todas.filter(function (f) { return f.parte !== 'resumo'; });
    if (!corpo.length) corpo = todas;
    var usadas = [];
    function parte(nome, rotulo, n, filtro) {
      var f = escolher(corpo.filter(filtro), n, { freq: freq, titulo: meta.titulo, fora: usadas });
      usadas = usadas.concat(f);
      return f.length ? { id: nome, nome: rotulo, frases: f } : null;
    }
    function naParte(p) { return function (f) { return f.parte === p; }; }
    function com(re) { return function (f) { return re.test(semAcento(f.t)); }; }
    var partes = [
      parte('objetivo', 'Objetivo', 2, com(/\b(objetivo|objetiva|este (artigo|estudo|trabalho) (busca|pretende|analisa|investiga|discute|apresenta)|pretende[- ]se|buscou[- ]se|aim(s|ed)? (of|to|at)|purpose of|we (investigat|examin)|this (study|paper|article) (examines|investigates|explores|presents))/))
    ];
    var temMetodo = corpo.some(naParte('metodo'));
    partes.push(parte('metodo', 'Método', 3, temMetodo ? naParte('metodo') : com(/\b(participantes|amostra|entrevista|questionario|pesquisa qualitativa|revisao (da literatura|sistematica|narrativa)|estudo de caso|metodologia|participants|sample|survey|interview)/)));
    var temRes = corpo.some(function (f) { return f.parte === 'resultados' || f.parte === 'discussao'; });
    partes.push(parte('resultados', 'Resultados e discussão', 4, temRes ? function (f) { return f.parte === 'resultados' || f.parte === 'discussao'; } : com(/\b(resultados|observou[- ]se|verificou[- ]se|constatou[- ]se|encontrou[- ]se|we found|results)/)));
    var temConc = corpo.some(naParte('conclusao'));
    partes.push(parte('conclusao', 'Conclusão', 3, temConc ? naParte('conclusao') : com(/\b(conclui|conclusao|portanto|em sintese|em suma|in conclusion|we conclude)/)));
    partes = partes.filter(Boolean);
    // artigo sem as divisões de costume (ensaio): as frases centrais do texto todo
    if (partes.length < 3) {
      var mais = parte('centrais', 'Ideias centrais', 6, function () { return true; });
      if (mais) partes.push(mais);
    }
    return {
      autor: autor, autorEm: lugar,
      chavesDoAutor: chaves ? chaves.t.replace(/\.$/, '') : '',
      chaves: palavrasChave(corpo, 8),
      partes: partes,
      estat: estatisticas(blocos)
    };
  }

  function estatisticas(blocos) {
    var n = 0;
    blocos.forEach(function (b) { if (b.parte !== 'referencias') n += palavras(b.t); });
    return { palavras: n, minutos: Math.max(1, Math.round(n / 220)) };
  }

  // ---------- capítulos ----------
  // entradas: [{ titulo, nivel, u, b }] (do sumário). Devolve [{ titulo, nivel, ini:{u,b}, fim:{u,b} }], fim exclusivo.
  var RE_CAP = /^\s*(cap[íi]tulo|chapter|cap\.|parte|unidade|se[çc][ãa]o)\s+(\d{1,3}|[ivxlc]{1,7}|um|dois|tr[êe]s|one|two|three)\b/i;
  function capitulos(unidades, entradas) {
    var total = unidades.length, lista = (entradas || []).filter(function (e) { return e.titulo && e.u >= 0 && e.u < total; }).map(function (e) { return { titulo: limpo(e.titulo), nivel: e.nivel || 0, u: e.u, b: e.b || 0 }; });
    if (!lista.length) {
      var achados = [];
      unidades.forEach(function (u) {
        u.blocos.forEach(function (b, k) {
          var t = limpo(b.t);
          if (t.length <= 90 && (RE_CAP.test(t) || (b.titulo && !/[.;,:]$/.test(t) && palavras(t) >= 1 && palavras(t) <= 12 && /\p{L}{3}/u.test(t)))) achados.push({ titulo: t, nivel: 0, u: u.i, b: k, forte: RE_CAP.test(t) });
        });
      });
      var fortes = achados.filter(function (a) { return a.forte; });
      lista = fortes.length >= 2 ? fortes : achados.length <= Math.max(60, total) ? achados : [];
    }
    if (!lista.length) for (var p = 0; p < total; p += 10) lista.push({ titulo: 'Páginas ' + (p + 1) + ' a ' + Math.min(total, p + 10), nivel: 0, u: p, b: 0 });
    lista.sort(function (a, b) { return a.u - b.u || a.b - b.b; });
    return lista.map(function (c, k) {
      var j = k + 1;
      while (j < lista.length && lista[j].nivel > c.nivel) j++;
      var fim = j < lista.length ? { u: lista[j].u, b: lista[j].b } : { u: total, b: 0 };
      if (fim.u === c.u && fim.b <= c.b) fim = { u: c.u + 1, b: 0 };
      return { titulo: c.titulo, nivel: c.nivel, ini: { u: c.u, b: c.b }, fim: fim };
    });
  }
  function trecho(unidades, cap) {
    return unidades.filter(function (u) { return u.i >= cap.ini.u && (u.i < cap.fim.u || (u.i === cap.fim.u && cap.fim.b > 0)); }).map(function (u) {
      return { i: u.i, blocos: u.blocos.filter(function (b, k) { return !(u.i === cap.ini.u && k < cap.ini.b) && !(u.i === cap.fim.u && k >= cap.fim.b); }) };
    });
  }
  function resumoCapitulo(unidades, cap, n) {
    var limpas = trecho(unidades, cap), blocos = marcarPartes(limpas);
    // a parte "referências" de um capítulo não pode apagar o capítulo seguinte: a marcação vale só dentro do trecho
    var frases = frasesDe(blocos), e = estatisticas(blocos);
    return { titulo: cap.titulo, frases: escolher(frases, n || Math.min(10, Math.max(4, Math.round(e.palavras / 700))), { titulo: cap.titulo }), chaves: palavrasChave(frases, 8), estat: e };
  }

  var PRE_TEXTO = /^(capa|folha de rosto|rosto|copyright|direitos|creditos|ficha catalografica|sumario|indice|contents|dedicatoria|agradecimentos|epigrafe|cover|title page|table of contents|referencias|references|bibliografia|sobre o autor|about the author|notas?|notes|index|colofao|lista de)/;
  function principais(caps) {
    var uteis = caps.filter(function (c) { return !PRE_TEXTO.test(semAcento(c.titulo)); });
    if (!uteis.length) uteis = caps;
    var nivel = Math.min.apply(null, uteis.map(function (c) { return c.nivel; }));
    var topo = uteis.filter(function (c) { return c.nivel === nivel; });
    // sumário com um só item no alto (o nome do livro, ou "Parte I"): desce um nível
    if (topo.length < 3) { var baixo = uteis.filter(function (c) { return c.nivel <= nivel + 1; }); if (baixo.length > topo.length) topo = baixo; }
    return topo;
  }
  function resumoLivro(unidades, caps, meta) {
    var limpas = semRepeticoes(unidades), topo = principais(caps).slice(0, 60);
    var itens = topo.map(function (c) {
      var r = resumoCapitulo(limpas, c, topo.length > 20 ? 2 : 3);
      return { titulo: c.titulo, u: c.ini.u, frases: r.frases, estat: r.estat };
    }).filter(function (c) { return c.frases.length; });
    var frases = frasesDe(marcarPartes(limpas)).filter(function (f) { return f.parte !== 'referencias'; });
    return { visao: escolher(frases, 6, { titulo: meta && meta.titulo }), chaves: palavrasChave(frases, 12), capitulos: itens, estat: estatisticas(marcarPartes(limpas)) };
  }

  // ---------- ir para uma página ou título ----------
  function romano(s) {
    var v = { i: 1, v: 5, x: 10, l: 50, c: 100 }, n = 0, t = String(s).toLowerCase();
    if (!/^[ivxlc]+$/.test(t)) return 0;
    for (var i = 0; i < t.length; i++) n += v[t[i]] < (v[t[i + 1]] || 0) ? -v[t[i]] : v[t[i]];
    return n;
  }
  var EXTENSO = { um: 1, dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, one: 1, two: 2, three: 3 };
  function numeroDe(s) { return /^\d+$/.test(s) ? +s : EXTENSO[s] || romano(s); }
  // op: { total, rotulos: ['i','ii','1',...] (numeração impressa do PDF), titulos: [{titulo}] }
  // Devolve [{ tipo:'pagina', pag, motivo } | { tipo:'titulo', k }]
  function irPara(consulta, op) {
    var q = semAcento(limpo(consulta)), saida = [], m;
    if (!q) return saida;
    var total = op.total || 0, rotulos = op.rotulos || [], titulos = op.titulos || [];
    m = /^(?:(?:ir )?(?:para |pra )?(?:a )?(?:pagina|pag\.?|pg\.?|p\.?|folha|page)\s*)?(\d{1,5}|[ivxl]{1,7})$/.exec(q);
    if (m && total) {
      var impressa = rotulos.map(function (r) { return semAcento(r); }).indexOf(m[1]);
      if (impressa >= 0) saida.push({ tipo: 'pagina', pag: impressa + 1, motivo: 'numeração impressa ' + rotulos[impressa] });
      var n = /^\d+$/.test(m[1]) ? +m[1] : 0;
      if (n >= 1 && n <= total && impressa !== n - 1) saida.push({ tipo: 'pagina', pag: n, motivo: 'página ' + n + ' do arquivo' });
      if (saida.length) return saida;
    }
    m = /^(?:capitulo|cap\.?|chapter)\s*(\d{1,3}|[ivxlc]{1,7}|[a-z]+)$/.exec(q);
    var num = m ? numeroDe(m[1]) : 0;
    if (num) {
      titulos.forEach(function (t, k) {
        var s = semAcento(t.titulo), a = /^(?:(?:capitulo|cap\.?|chapter)\s*)?(\d{1,3}|[ivxlc]{1,7})(?=$|[\s.:)\-–—])/.exec(s);
        if (a && numeroDe(a[1]) === num) saida.push({ tipo: 'titulo', k: k, nota: /^(capitulo|cap|chapter)/.test(s) ? 2 : 1 });
      });
      var melhor = Math.max.apply(null, saida.map(function (x) { return x.nota; }).concat(0));
      if (saida.length) return saida.filter(function (x) { return x.nota === melhor; }).map(function (x) { return { tipo: 'titulo', k: x.k }; });
    }
    var qs = q.split(' ').filter(function (p) { return !VAZIAS[p] || /^\d+$/.test(p); });
    if (!qs.length) qs = q.split(' ');
    titulos.forEach(function (t, k) {
      var s = semAcento(t.titulo), ps = s.split(/[^a-z0-9]+/);
      var acertos = qs.filter(function (p) { return ps.some(function (x) { return x === p || (p.length >= 3 && x.indexOf(p) === 0) || (p.length >= 5 && distancia1(p, x)); }); }).length;
      var nota = s.indexOf(q) >= 0 ? 2 : acertos / qs.length;
      if (nota >= 0.6) saida.push({ tipo: 'titulo', k: k, nota: nota });
    });
    return saida.sort(function (a, b) { return b.nota - a.nota || a.k - b.k; }).slice(0, 30).map(function (x) { return { tipo: 'titulo', k: x.k }; });
  }
  // uma letra trocada, sobrando ou faltando (erro de digitação)
  function distancia1(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    var i = 0; while (i < a.length && a[i] === b[i]) i++;
    return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
  }

  // ---------- perguntar ao texto (BM25 sobre os parágrafos) ----------
  function perguntar(unidades, pergunta, k) {
    var q = termos(pergunta).filter(function (w, i, v) { return v.indexOf(w) === i; });
    if (!q.length) return [];
    var docs = [];
    marcarPartes(semRepeticoes(unidades)).forEach(function (b) {
      if (b.titulo || b.parte === 'referencias') return;
      var fs = dividirFrases(b.t);
      for (var i = 0; i < fs.length; i += 4) { var t = fs.slice(i, i + 4).join(' '); docs.push({ t: t, u: b.u, ts: termos(t) }); }
    });
    var media = docs.reduce(function (s, d) { return s + d.ts.length; }, 0) / (docs.length || 1), df = {};
    q.forEach(function (w) { df[w] = docs.filter(function (d) { return d.ts.indexOf(w) >= 0; }).length; });
    return docs.map(function (d) {
      var nota = 0, achou = 0;
      q.forEach(function (w) {
        var f = d.ts.filter(function (x) { return x === w; }).length;
        if (!f) return;
        achou++;
        nota += Math.log(1 + (docs.length - df[w] + 0.5) / (df[w] + 0.5)) * f * 2.2 / (f + 1.2 * (0.25 + 0.75 * d.ts.length / (media || 1)));
      });
      return { t: d.t, u: d.u, nota: nota * (achou / q.length), achou: achou };
    }).filter(function (d) { return d.achou >= Math.ceil(q.length * 0.4); }).sort(function (a, b) { return b.nota - a.nota || a.u - b.u; }).slice(0, k || 6);
  }

  // ---------- nomes próprios e conceitos ----------
  var NAO_NOME = {};
  ('o a os as um uma de da do em no na para por com sem que se e ou mas como quando onde este esta esse essa isso ele ela nao sim assim entao portanto porem ' +
   'alem apos antes durante entre sobre segundo conforme figura tabela quadro capitulo parte secao pagina resumo abstract introducao metodo resultados conclusao ' +
   'discussao referencias janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro the in on this that these it we they however ' +
   'for with from by as at an if when where chapter table figure there here then thus').split(' ').forEach(function (p) { NAO_NOME[p] = 1; });
  function nomes(unidades, k) {
    var mapa = Object.create(null), minusculas = Object.create(null);
    var blocos = marcarPartes(semRepeticoes(unidades)).filter(function (b) { return !b.titulo && b.parte !== 'referencias'; });
    blocos.forEach(function (b) { (b.t.match(/(?<![\p{L}])\p{Ll}{3,}/gu) || []).forEach(function (w) { minusculas[semAcento(w)] = 1; }); });
    var re = /\p{Lu}[\p{L}'’]+(?![\p{L}'’]|-(?:se|lhe|lhes|o|a|os|as)(?![\p{L}]))(?:(?: (?:de|da|do|das|dos|e|van|von|del))? \p{Lu}[\p{L}'’.]*[\p{L}])*/gu;
    blocos.forEach(function (b) {
      dividirFrases(b.t).forEach(function (f) {
        var m; re.lastIndex = 0;
        while ((m = re.exec(f))) {
          var ps = m[0].split(' ');
          while (ps.length && NAO_NOME[semAcento(ps[0])]) ps.shift();
          while (ps.length && /^(de|da|do|das|dos|e)$/.test(ps[0])) ps.shift();
          if (!ps.length) continue;
          var nome = ps.join(' '), so = ps.length === 1;
          // palavra sozinha que também aparece em minúscula é só começo de frase, não nome
          if (so && (nome.length < 3 || minusculas[semAcento(nome)])) continue;
          var x = mapa[nome] || (mapa[nome] = { nome: nome, vezes: 0, onde: [], meio: !so });
          if (m.index > 1) x.meio = true;
          x.vezes++;
          if (x.onde.indexOf(b.u) < 0) x.onde.push(b.u);
        }
      });
    });
    return Object.keys(mapa).map(function (n) { return mapa[n]; }).filter(function (x) { return x.vezes >= 2 && x.meio; })
      .sort(function (a, b) { return b.vezes - a.vezes || a.nome.localeCompare(b.nome, 'pt-BR'); }).slice(0, k || 120);
  }
  function conceitos(unidades, k) {
    var saida = [], vistos = Object.create(null);
    frasesDe(marcarPartes(semRepeticoes(unidades))).forEach(function (f) {
      if (saida.length >= (k || 40) || !serve(f)) return;
      var m = /^(?:(?:o|a|os|as|um|uma|the|an?)\s+)?([\p{L}][\p{L}\s\-]{2,50}?)\s*(?:\([^)]{2,40}\)\s*)?,?\s+(?:é|são|refere-se a|referem-se a|consiste em|consistem em|pode ser definid[oa] como|é definid[oa] como|define-se como|entende-se por|significa|constitui|constituem|is defined as|refers to|consists of)\s+(?:um|uma|o|a|os|as|a[n]?\s|the\s|o conjunto|todo|toda|qualquer|[\p{Ll}])/iu.exec(f.t);
      if (!m) return;
      var termo = limpo(m[1]), c = semAcento(termo);
      if (termo.split(' ').length > 5 || VAZIAS[c] || /^(isso|isto|este|esta|esse|essa|ele|ela|que|nao|it|this|there|o que)\b/.test(c) || /\b(que|nao|tambem|which|that)$/.test(c) || /^objetivo|\b(deste|desta|desse|dessa|nosso|nossa)\b/.test(c) || vistos[c]) return;
      vistos[c] = 1; saida.push({ termo: termo, frase: f.t, u: f.u });
    });
    return saida;
  }

  // ---------- referências ----------
  function referencias(unidades) {
    var saida = [];
    marcarPartes(semRepeticoes(unidades)).forEach(function (b) {
      if (b.parte !== 'referencias' || b.titulo) return;
      // várias referências grudadas num parágrafo: separa antes de cada "SOBRENOME, Nome"
      b.t.split(/(?<=\.)\s+(?=\p{Lu}{2,}(?:[ '’-]\p{Lu}{2,})*,\s)/u).forEach(function (r) {
        r = limpo(r);
        if (r.length > 25 && /(19|20)\d\d|s\.\s?d\./.test(r)) saida.push({ t: r, u: b.u });
      });
    });
    return saida;
  }
  // referência ABNT do próprio documento; o que não se sabe fica entre colchetes para conferir
  function citacaoAbnt(meta, agora) {
    function autorAbnt(a) {
      var p = limpo(a).split(' ');
      if (p.length < 2) return p[0] ? p[0].toUpperCase() : '';
      var sobre = p.pop();
      if (/^(j[uú]nior|filho|neto|sobrinho)$/i.test(sobre) && p.length > 1) sobre = p.pop() + ' ' + sobre;
      return sobre.toUpperCase() + ', ' + p.join(' ');
    }
    var lista = String(meta.autor || '').split(/\s*(?:;|,| e | and | & )\s*/).filter(Boolean);
    var aut = lista.length ? (lista.length > 3 ? autorAbnt(lista[0]) + ' et al.' : lista.map(autorAbnt).join('; ')) : '[AUTOR]';
    var d = agora || new Date();
    return aut.replace(/\.$/, '') + '. ' + limpo(meta.titulo || '[Título]').replace(/\.$/, '') + '. ' + (meta.cidade || '[Local]') + ': ' + (meta.editora || '[Editora ou periódico]') + ', ' + (meta.ano || '[ano]') + '. Arquivo digital consultado em ' + d.toLocaleDateString('pt-BR') + '.';
  }
  // chamada autor-data: (SILVA, 2020, p. 12)
  function chamada(meta, pagina) {
    var lista = String(meta.autor || '').split(/\s*(?:;|,| e | and | & )\s*/).filter(Boolean);
    function sobre(a) { var p = limpo(a).split(' '), s = p.pop() || ''; if (/^(j[uú]nior|filho|neto|sobrinho)$/i.test(s) && p.length > 1) s = p.pop() + ' ' + s; return s.toUpperCase(); }
    var quem = !lista.length ? '[AUTOR]' : lista.length > 3 ? sobre(lista[0]) + ' et al.' : lista.map(sobre).join('; ');
    return '(' + [quem, meta.ano || '[ano]', pagina ? 'p. ' + pagina : ''].filter(Boolean).join(', ') + ')';
  }
  function fichamento(meta, referencia, grifos) {
    var l = ['# Fichamento — ' + limpo(meta.titulo), '', '**Referência:** ' + limpo(referencia), ''], parte = null;
    grifos.slice().sort(function (a, b) { return a.ordem - b.ordem; }).forEach(function (g) {
      if (g.parte && g.parte !== parte) { parte = g.parte; l.push('## ' + parte, ''); }
      l.push('“' + limpo(g.texto) + '” ' + chamada(meta, g.pagina), '');
      if (g.nota) l.push('Minha nota: ' + limpo(g.nota), '');
    });
    l.push('_Confira autor, ano e número de página no original antes de citar._', '');
    return l.join('\n');
  }
  function anoNoTexto(unidades) {
    for (var i = 0; i < Math.min(5, unidades.length); i++) {
      var t = unidades[i].blocos.map(function (b) { return b.t; }).join(' ');
      var m = /(?:©|copyright|publicad[oa] em|published|edi[çc][ãa]o,?)\D{0,30}((?:19|20)\d\d)/i.exec(t);
      if (m) return m[1];
    }
    return '';
  }

  // palpite do tipo, só para escolher qual botão vem em destaque
  function tipoDeDocumento(unidades, paginas) {
    var inicio = marcarPartes(unidades.slice(0, 3));
    var temResumo = inicio.some(function (b) { return b.parte === 'resumo' || b.parte === 'palavras'; });
    return (paginas && paginas <= 60 && (temResumo || paginas <= 30)) ? 'artigo' : 'livro';
  }

  // ---------- blocos de um capítulo em HTML (já remontado pelo leitor) ----------
  var BLOCO = /^(p|div|h[1-6]|li|ul|ol|dl|dt|dd|table|thead|tbody|tfoot|tr|td|th|caption|figure|figcaption|blockquote|pre|section|article|aside|header|footer|center|hr)$/;
  function blocosDoNo(no) {
    var saida = [], atual = '', ids = [];
    function fechar(titulo) { var t = limpo(atual); atual = ''; if (t) { saida.push({ t: t, titulo: !!titulo, ids: ids }); ids = []; } }
    (function andar(n, titulo) {
      var f = n.childNodes || [];
      for (var i = 0; i < f.length; i++) {
        var c = f[i];
        if (c.nodeType === 3) { atual += c.nodeValue; continue; }
        if (c.nodeType !== 1) continue;
        var nome = String(c.localName || '').toLowerCase(), id = c.getAttribute && c.getAttribute('data-lv-id');
        if (nome === 'br') { atual += ' '; continue; }
        var bloco = BLOCO.test(nome), tit = /^h[1-6]$/.test(nome);
        if (bloco) fechar(titulo);
        if (id) ids.push(id);
        andar(c, titulo || tit);
        if (bloco) fechar(titulo || tit);
      }
    })(no, false);
    fechar(false);
    return saida;
  }

  // ---------- saída em Markdown ----------
  function markdown(titulo, secoes, lugar) {
    var l = ['# ' + titulo, ''];
    secoes.forEach(function (s) {
      if (s.nome) l.push('## ' + s.nome, '');
      if (s.texto) l.push(s.texto, '');
      (s.frases || []).forEach(function (f) { l.push('- ' + f.t + ' (' + lugar(f.u) + ')'); });
      if (s.itens) s.itens.forEach(function (x) { l.push('- ' + x); });
      if ((s.frases && s.frases.length) || s.itens) l.push('');
    });
    l.push('_Resumo automático feito no aparelho: são frases retiradas do próprio texto. Confira no original antes de citar._', '');
    return l.join('\n');
  }

  var API = { chamada: chamada, fichamento: fichamento, semTexto: semTexto, blocosDoOcr: blocosDoOcr, semAcento: semAcento, dividirFrases: dividirFrases, termos: termos, semRepeticoes: semRepeticoes, marcarPartes: marcarPartes, frasesDe: frasesDe, escolher: escolher, palavrasChave: palavrasChave, resumoArtigo: resumoArtigo, capitulos: capitulos, principais: principais, resumoCapitulo: resumoCapitulo, resumoLivro: resumoLivro, irPara: irPara, perguntar: perguntar, nomes: nomes, conceitos: conceitos, referencias: referencias, citacaoAbnt: citacaoAbnt, anoNoTexto: anoNoTexto, tipoDeDocumento: tipoDeDocumento, blocosDoNo: blocosDoNo, markdown: markdown };
  raiz.PaulusLeitorEstudo = API;
  if (typeof module === 'object' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);

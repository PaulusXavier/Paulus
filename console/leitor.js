// Leitor do Paulus: estante e leitura de EPUB, PDF e TXT, no estilo do Apple Books.
// Tudo fica no aparelho (IndexedDB). Sem innerHTML: o conteúdo do livro é remontado por leitor-nucleo.js.
// O arquivo nunca é carregado inteiro: PDF e EPUB são lidos por partes, direto do disco (ver docs/NOVIDADES.md).
(function () {
  'use strict';
  var N = window.PaulusLeitorNucleo, E = window.PaulusLeitorEstudo, A = window.PaulusLeitorAnotar;
  if (!N || typeof document === 'undefined') return;

  // ---------- utilidades ----------
  function h(tag, at, filhos) {
    var e = document.createElement(tag);
    Object.keys(at || {}).forEach(function (k) {
      var v = at[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v;
      else if (k.indexOf('on') === 0) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    });
    (filhos || []).forEach(function (f) { if (f !== null && f !== undefined && f !== false) e.appendChild(typeof f === 'string' ? document.createTextNode(f) : f); });
    return e;
  }
  function limpar(e) { while (e.firstChild) e.removeChild(e.firstChild); return e; }
  var ICONES = {
    voltar: 'M15 5l-7 7 7 7', fechar: 'M6 6l12 12M18 6L6 18', lista: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
    busca: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16.5 16.5L21 21', marca: 'M6 3h12v18l-6-4-6 4z', mais: 'M5 12h.01M12 12h.01M19 12h.01',
    ferramentas: 'M14.5 6a4 4 0 0 0-5 5L3 17.5 6.5 21l6.5-6.5a4 4 0 0 0 5-5L15 12.500l-3.500-3.500z',
    disco: 'M5 3h11l3 3v15H5zM8 3v6h7V3M8 21v-7h8v7',
    estudo: 'M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2zM4 20a1 1 0 0 0 1 1h14v-3M8 7h7M8 11h5',
    ant: 'M15 5l-7 7 7 7', prox: 'M9 5l7 7-7 7',
    tocar: 'M8 5l11 7-11 7z', pausar: 'M8 5v14M16 5v14', voz: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11'
  };
  function icone(n) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICONES[n]); s.appendChild(p); return s;
  }
  function botIcone(n, rotulo, fn, cls) { return h('button', { type: 'button', class: 'lv-ib ' + (cls || ''), title: rotulo, 'aria-label': rotulo, onclick: fn }, [icone(n)]); }
  function bot(rotulo, fn, cls) { return h('button', { type: 'button', class: 'lv-bt ' + (cls || ''), onclick: fn, text: rotulo }); }
  function esperar(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // ---------- banco no aparelho ----------
  var bancoP = null, memoria = { livros: {}, arquivos: {} }, semBanco = false;
  function banco() {
    if (bancoP) return bancoP;
    bancoP = new Promise(function (ok) {
      try {
        var r = indexedDB.open('paulus-leitor', 1);
        r.onupgradeneeded = function () { r.result.createObjectStore('livros', { keyPath: 'id' }); r.result.createObjectStore('arquivos', { keyPath: 'id' }); };
        r.onsuccess = function () { ok(r.result); };
        r.onerror = function () { semBanco = true; ok(null); };
      } catch (e) { semBanco = true; ok(null); }
    });
    return bancoP;
  }
  function op(loja, modo, fn) {
    return banco().then(function (db) {
      if (!db) return fn(null);
      return new Promise(function (ok, falha) {
        var tx = db.transaction(loja, modo), r = fn(tx.objectStore(loja));
        tx.oncomplete = function () { ok(r && r.result); };
        tx.onerror = tx.onabort = function () { falha(tx.error || new Error('Falha ao guardar.')); };
      });
    });
  }
  function ler(loja, id) { return op(loja, 'readonly', function (s) { return s ? s.get(id) : { result: memoria[loja][id] }; }).then(function (v) { return v && v.result !== undefined && !v.id ? v.result : v; }); }
  function listar() { return op('livros', 'readonly', function (s) { return s ? s.getAll() : { result: Object.keys(memoria.livros).map(function (k) { return memoria.livros[k]; }) }; }).then(function (v) { return Array.isArray(v) ? v : (v && v.result) || []; }); }
  function gravar(loja, o) { return op(loja, 'readwrite', function (s) { if (s) return s.put(o); memoria[loja][o.id] = o; return null; }); }
  function apagar(loja, id) { return op(loja, 'readwrite', function (s) { if (s) return s.delete(id); delete memoria[loja][id]; return null; }); }

  // ---------- preferências ----------
  var PADRAO = { voz: '', dormir: 0, tema: 'original', fonte: 'serifa', tam: 19, linha: 1.55, margem: 1, modo: 'paginas', justificar: true, pdfModo: 'paginas', ordem: 'recentes', pdfAjuste: 'pagina', pdfCores: false, pdfCortar: false, pdfMargens: 'auto', pdfEncaixe: 'auto', acesa: true, brilho: 1, traduzirSempre: false, traduzirNuvem: false, bilingue: false, tradQualidade: 'alta', resumoOriginal: false };
  var pref = (function () { var p = {}; try { p = JSON.parse(localStorage.getItem('paulus-leitor-pref') || '{}') || {}; } catch (e) { /* ok */ } // quem já tinha escolhido Cortar ou Largura da tela mantém a escolha
    if (!p.pdfMargens && p.pdfCortar) p.pdfMargens = true; if (!p.pdfEncaixe && p.pdfAjuste === 'largura') p.pdfEncaixe = 'largura';
    return Object.assign({}, PADRAO, p); })();
  function guardarPref() { try { localStorage.setItem('paulus-leitor-pref', JSON.stringify(pref)); } catch (e) { /* ok */ } }
  // no automático a tela decide: pequena corta as margens brancas; deitada e baixa usa a largura
  function cortaMargens() { return pref.pdfMargens === 'auto' ? U.palco.clientWidth < 600 || U.palco.clientHeight < 500 : !!pref.pdfMargens; }
  function encaixeDoPdf() { var p = U.palco; return pref.pdfEncaixe === 'auto' ? (p.clientHeight < 500 && p.clientWidth > p.clientHeight ? 'largura' : 'pagina') : pref.pdfEncaixe; }
  var FONTES = { serifa: 'Charter,"Iowan Old Style","Palatino Linotype",Georgia,serif', georgia: 'Georgia,"Times New Roman",serif', sem: 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif', legivel: 'Verdana,"Atkinson Hyperlegible",Tahoma,sans-serif', mono: 'ui-monospace,Menlo,Consolas,monospace' };
  var NOMES_FONTE = { serifa: 'Charter', georgia: 'Georgia', sem: 'Sem serifa', legivel: 'Verdana', mono: 'Máquina' };
  var TEMAS = { auto: 'Automático', original: 'Original', quieto: 'Quieto', papel: 'Papel', negrito: 'Negrito', calmo: 'Calmo', noite: 'Noite' };
  var CORES = ['amarelo', 'verde', 'azul', 'rosa', 'roxo', 'sublinhado'];

  // ---------- voltar do celular (mesma pilha dos players) ----------
  var pilha = window.__paulusPilha = window.__paulusPilha || [];
  if (!window.__paulusPilhaOk) {
    window.__paulusPilhaOk = 1; window.__paulusIgn = 0;
    window.addEventListener('popstate', function () { if (window.__paulusIgn > 0) { window.__paulusIgn--; return; } var f = pilha.pop(); if (f) f(); });
  }
  function empilhar(f) { if (pilha.indexOf(f) >= 0) return; try { history.pushState({ paulusLeitor: 1 }, ''); pilha.push(f); } catch (e) { /* ok */ } }
  function desempilhar(f) { var i = pilha.indexOf(f); if (i < 0) return; pilha.splice(i, 1); try { window.__paulusIgn++; history.back(); } catch (e) { window.__paulusIgn--; } }

  // ---------- estado ----------
  var U = {}, raiz = null, botao = null, aberto = false, filtro = 'todos', consulta = '', livros = [];
  var L = null;   // livro aberto
  var avisoT = 0, gravaT = 0, redesenhoT = 0;

  // PDF mostrado como página desenhada (o "texto ajustável" usa o mesmo caminho do EPUB)
  function ehPdf() { return !!L && L.b.tipo === 'pdf' && !L.texto; }
  function posCap() { var p = L.b.pos || {}; return L.texto ? (p.pag || 1) - 1 : p.cap || 0; }
  function aviso(t, ms) { U.aviso.textContent = t; U.aviso.hidden = false; clearTimeout(avisoT); avisoT = setTimeout(function () { U.aviso.hidden = true; }, ms || 3500); }

  function criar() {
    U.entrada = h('input', { type: 'file', multiple: true, accept: '.epub,.pdf,.txt,.md,application/epub+zip,application/pdf,text/plain', hidden: true, onchange: function () { importar(U.entrada.files); U.entrada.value = ''; } });
    U.estante = h('div', { class: 'lv-estante' });
    U.filtros = h('div', { class: 'lv-filtros', role: 'group', 'aria-label': 'Coleções' });
    U.procura = h('input', { type: 'search', class: 'lv-campo', placeholder: 'Procurar na estante', 'aria-label': 'Procurar na estante', oninput: function () { consulta = U.procura.value; desenharEstante(); } });
    U.ordem = h('select', { class: 'lv-campo', 'aria-label': 'Ordenar', onchange: function () { pref.ordem = U.ordem.value; guardarPref(); desenharEstante(); } }, [h('option', { value: 'recentes', text: 'Recentes' }), h('option', { value: 'titulo', text: 'Título' }), h('option', { value: 'autor', text: 'Autor' })]);
    U.ordem.value = pref.ordem;
    U.espaco = h('div', { class: 'lv-espaco', role: 'status' });
    U.meta = h('button', { type: 'button', class: 'lv-meta', onclick: painelMeta });
    U.copia = h('input', { type: 'file', accept: '.zip,application/zip', hidden: true, onchange: function () { if (U.copia.files[0]) restaurar(U.copia.files[0]); U.copia.value = ''; } });
    U.bib = h('div', { class: 'lv-bib' }, [
      h('div', { class: 'lv-cab' }, [botIcone('fechar', 'Fechar o leitor', function () { mostrar(false); }), h('h2', { text: 'Biblioteca' }), h('button', { type: 'button', class: 'lv-bt lv-bt-fer', title: 'Ferramentas de PDF', 'aria-label': 'Ferramentas de PDF', onclick: function () { painelFerramentas(); } }, [icone('ferramentas'), h('span', { text: 'PDF' })]), bot('Adicionar', function () { U.entrada.click(); }, 'lv-forte')]),
      h('div', { class: 'lv-barra-bib' }, [U.procura, U.ordem]), U.filtros, U.meta, U.estante, U.espaco, U.copia
    ]);

    // leitura
    U.titulo = h('div', { class: 'lv-tit' });
    U.btMarca = botIcone('marca', 'Marcar esta página', alternarMarca, 'lv-marcar');
    U.btAa = h('button', { type: 'button', class: 'lv-ib lv-aa', title: 'Temas e ajustes', 'aria-label': 'Temas e ajustes', onclick: painelAjustes, text: 'Aa' });
    U.btPdf = botIcone('disco', 'Salvar grifos e notas no PDF', function () { if (L) painelSalvarPdf(L.b); }, 'lv-bt-pdf'); U.btPdf.hidden = true;
    U.btTexto = h('button', { type: 'button', class: 'lv-ib lv-txt', onclick: alternarTexto, text: 'Txt', hidden: true });
    U.btTrad = h('button', { type: 'button', class: 'lv-ib lv-txt', onclick: alternarTraducao, text: 'PT', title: 'Traduzir para português', 'aria-label': 'Traduzir para português', 'aria-pressed': 'false', hidden: true });
    U.ofertaTexto = h('span');
    U.oferta = h('div', { class: 'lv-achados lv-oferta', hidden: true, role: 'status' }, [U.ofertaTexto, bot('Traduzir', alternarTraducao, 'lv-forte'), bot('Sempre', function () { pref.traduzirSempre = true; guardarPref(); alternarTraducao(); }), botIcone('fechar', 'Agora não', function () { U.oferta.hidden = true; })]);
    U.topo = h('div', { class: 'lv-topo' }, [
      botIcone('voltar', 'Voltar à biblioteca', fecharLivro), botIcone('lista', 'Sumário, marcadores e grifos', function () { painelIndice(); }),
      U.titulo, E ? botIcone('estudo', 'Resumo e ferramentas de estudo', function () { painelEstudo(); }, 'lv-bt-estudo') : null, botIcone('voz', 'Ler em voz alta', iniciarVoz), botIcone('busca', 'Procurar no livro', painelBusca), U.btTrad, U.btTexto, U.btAa, U.btPdf, U.btMarca
    ]);
    U.palco = h('div', { class: 'lv-palco' });
    U.barra = h('input', { type: 'range', min: '0', max: '1000', value: '0', class: 'lv-range', 'aria-label': 'Posição no livro', oninput: function () { previaBarra(); }, onchange: function () { irFracao(U.barra.value / 1000); } });
    U.rotulo = h('div', { class: 'lv-rotulo', 'aria-live': 'polite', tabindex: '0', title: 'Ir para…', onclick: irPara, onkeydown: function (e) { if (e.key === 'Enter') { e.stopPropagation(); irPara(); } } });
    U.retorno = bot('', voltarDeSalto, 'lv-retorno'); U.retorno.hidden = true;
    // ampliação à vista para quem usa mouse; no toque continua a pinça (o CSS esconde)
    U.zoomPct = h('button', { type: 'button', class: 'lv-zpct', title: 'Voltar a 100%', 'aria-label': 'Voltar a 100%', onclick: function () { if (ehPdf() && L.doc) zoomPdf(1 / L.zoom); } });
    U.zoom = h('div', { class: 'lv-zoom', hidden: true, role: 'group', 'aria-label': 'Ampliação da página' }, [
      h('button', { type: 'button', title: 'Reduzir', 'aria-label': 'Reduzir', text: '−', onclick: function () { if (ehPdf() && L.doc) zoomPdf(1 / 1.25); } }), U.zoomPct,
      h('button', { type: 'button', title: 'Ampliar', 'aria-label': 'Ampliar', text: '+', onclick: function () { if (ehPdf() && L.doc) zoomPdf(1.25); } })
    ]);
    U.rodape = h('div', { class: 'lv-rodape' }, [botIcone('ant', 'Página anterior', function () { virar(-1); }), h('div', { class: 'lv-meio' }, [U.barra, U.rotulo]), botIcone('prox', 'Próxima página', function () { virar(1); })]);
    U.vozTocar = botIcone('pausar', 'Pausar a leitura', alternarVoz);
    U.vozVel = h('select', { class: 'lv-campo lv-vel', 'aria-label': 'Velocidade da voz', onchange: function () { pref.vel = +U.vozVel.value; guardarPref(); if (V && V.tocando) falar(); } }, [0.75, 1, 1.25, 1.5, 1.75].map(function (v) { return h('option', { value: String(v), text: String(v).replace('.', ',') + '×' }); }));
    U.vozBarra = h('div', { class: 'lv-voz', hidden: true, role: 'group', 'aria-label': 'Leitura em voz alta' }, [botIcone('ant', 'Frase anterior', function () { pularFrase(-1); }), U.vozTocar, botIcone('prox', 'Próxima frase', function () { pularFrase(1); }), U.vozVel, botIcone('fechar', 'Parar a leitura', pararVoz)]);
    U.achTexto = h('span', { role: 'status' });
    U.ach = h('div', { class: 'lv-achados', hidden: true }, [botIcone('ant', 'Resultado anterior', function () { passarAchado(-1); }), U.achTexto, botIcone('prox', 'Próximo resultado', function () { passarAchado(1); }), botIcone('fechar', 'Encerrar a busca', fecharAchados)]);
    U.lei = h('div', { class: 'lv-lei', hidden: true }, [U.topo, U.oferta, U.palco, U.zoom, U.retorno, U.ach, U.rodape]);
    U.rodape.appendChild(U.vozBarra);   // a voz ocupa o lugar da barra de posição: a página não muda de tamanho

    U.painelCorpo = h('div', { class: 'lv-pcorpo' });
    U.painelTit = h('h3');
    U.painel = h('div', { class: 'lv-painel', hidden: true, role: 'dialog', 'aria-label': 'Painel do livro' }, [h('div', { class: 'lv-pcab' }, [U.painelTit, botIcone('fechar', 'Fechar', fecharPainel)]), U.painelCorpo]);
    U.sel = h('div', { class: 'lv-sel', hidden: true, role: 'toolbar', 'aria-label': 'Grifar' });
    U.aviso = h('div', { class: 'lv-aviso', hidden: true, role: 'status' });
    raiz = h('div', { id: 'lv', hidden: true, role: 'dialog', 'aria-label': 'Leitor de livros', tabindex: '-1' }, [U.bib, U.lei, U.painel, U.sel, U.aviso, U.entrada]);
    raiz.addEventListener('dragover', function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') >= 0) e.preventDefault(); });
    raiz.addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); importar(e.dataTransfer.files); } });
    raiz.addEventListener('keydown', teclas);
    raiz.addEventListener('pointerdown', function (e) { if (!U.sel.hidden && !U.sel.contains(e.target)) U.sel.hidden = true; }, true);
    // o resto do console tem arrastar-e-soltar e atalhos próprios: o leitor não deixa vazar
    ['keydown', 'drop', 'dragover', 'dragenter', 'paste'].forEach(function (t) { raiz.addEventListener(t, function (e) { e.stopPropagation(); }); });
    document.body.appendChild(raiz);
    if (window.PaulusLeitorMascote) U.mascote = window.PaulusLeitorMascote.montar(raiz, {
      atual: function () { return L && L.b; }, livros: function () { return livros; },
      abrir: abrirLivro, biblioteca: fecharLivro, adicionar: function () { U.entrada.click(); },
      detalhes: function (b) { if (L) fecharLivro(); painelLivro(b); }, // fecha antes: senão o livro aberto seria regravado depois de apagado
      baixar: function (b) { ler('arquivos', b.id).then(function (a) { if (a) baixar(a.blob, b.arquivo); else aviso('O arquivo não está mais no aparelho.'); }); },
      web: function (q) { var P = window.Paulus; return P && P.web ? P.web.pesquisar(q) : Promise.reject(new Error('sem pesquisa')); },
      lerPagina: function (u, q) { var P = window.Paulus; return P && P.web ? P.web.lerPagina(u, undefined, q) : Promise.reject(new Error('sem leitura')); },
      abrirPdfWeb: function (u, titulo, vale) {
        var P = window.Paulus;
        if (!P || !P.web) return Promise.reject(new Error('sem download'));
        return P.web.baixarPdf(u).then(function (bytes) {
          if (!vale()) return;
          var nome = String(titulo || 'documento').replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'documento';
          if (L) fecharLivro();
          return importar([new File([bytes], nome + '.pdf', { type: 'application/pdf' })]);
        });
      },
      investigacaoDisponivel: function () { var P = window.Paulus; return !!(P && P.investigacao && P.iaLigada && P.iaLigada()); },
      aceitarInvestigacao: function (q) { return window.confirm('Investigar com a IA?\n\nSó esta pergunta vai ao seu Worker do Paulus, que pesquisa e lê páginas públicas (gasta a cota diária):\n\n“' + q + '”\n\nNão use nome de pessoa atendida.'); },
      investigar: function (q) { return window.Paulus.investigacao.iniciar(q); },
      estadoInvestigacao: function (id) { return window.Paulus.investigacao.estado(id); },
      aqui: function () { return L ? (L.b.tipo === 'pdf' ? L.pag - 1 : L.cap) : -1; }, folha: function () { return !!(L && L.b.tipo === 'pdf'); },
      iaDisponivel: function () { var P = window.Paulus; return !!(P && P.perguntarSobreTexto && P.iaLigada()); },
      iaAceita: function () { return !!pref.raciocinioNuvem; },
      aceitarIA: function () {
        if (pref.raciocinioNuvem) return true;
        if (!window.confirm('Para raciocinar sobre o texto, sua pergunta e trechos deste arquivo serão enviados ao seu Worker do Paulus (IA), gastando a cota diária.\n\nNão use em documentos com dados de famílias.\n\nContinuar?')) return false;
        pref.raciocinioNuvem = true; guardarPref(); return true;
      },
      perguntarIA: function (q, texto, historico) { return window.Paulus.perguntarSobreTexto(q, { nome: L.b.titulo, texto: texto }, { historico: historico }); },
      habilidades: function () {
        if (!U.habilidades) U.habilidades = fetch('habilidades.json').then(function (r) { if (!r.ok) throw new Error('sem habilidades'); return r.json(); })
          .catch(function (e) { U.habilidades = null; throw e; });
        return U.habilidades;
      },
      base: function (q) { var P = window.Paulus; return P && P.consultarBase ? P.consultarBase(q) : Promise.reject(new Error('sem base')); },
      sensivel: function (q) { var P = window.Paulus; return !!(P && P.temDadoPessoal && P.temDadoPessoal(q)); },
      crise: function (q) { var P = window.Paulus; return !!(P && P.detectarCrise && P.detectarCrise(q)); },
      estrangeiro: function () { return !!(L && L.de && L.de !== 'pt'); },
      traduzirTrecho: function (q) { if (L) traduzirTrecho(q); },
      traduzirLinhas: traduzirDoMascote,
      podeFalar: function () { return !!window.speechSynthesis; },
      falarPalavra: function (q, idioma) {
        // não interrompe a leitura em voz alta do arquivo
        if (V && V.tocando) return aviso('Pare a leitura em voz alta para ouvir só a palavra.');
        var fala = new window.SpeechSynthesisUtterance(q);
        fala.lang = idioma || (!L || !L.de || L.de === 'pt' || L.trad ? 'pt-BR' : L.de);
        window.speechSynthesis.cancel(); window.speechSynthesis.speak(fala);
      },
      // resposta do mascote em voz alta, frase a frase (fala longa de uma vez é cortada em alguns navegadores)
      falarTexto: function (texto, idioma, fim) {
        if (V && V.tocando) { aviso('Pare a leitura do arquivo para ouvir a resposta.'); return false; }
        window.speechSynthesis.cancel();
        var partes = N.pedacos(texto, 200);
        partes.forEach(function (t, i) {
          var fala = new window.SpeechSynthesisUtterance(t);
          fala.lang = idioma;
          if (i === partes.length - 1) fala.onend = fim;
          window.speechSynthesis.speak(fala);
        });
        return true;
      },
      calar: function () { if (window.speechSynthesis && !(V && V.tocando)) window.speechSynthesis.cancel(); },
      perguntar: function (q) { if (L) painelEstudo('perguntar', q); },
      escaneadas: function () { return L && !L.ocrLote ? (L.semTextoEm || []).filter(function (n) { return !L.b.ocr || L.b.ocr[n] === undefined; }).length : 0; },
      lerEscaneadas: function (andou) {
        var meu = L;
        if (!meu) return Promise.resolve({ erro: false, parou: true, fracas: [] });
        return new Promise(function (ok) {
          var faltam = (meu.semTextoEm || []).filter(function (n) { return !meu.b.ocr || meu.b.ocr[n] === undefined; });
          if (!meu.ocrLote) reconhecerTudo(faltam);
          var lote = meu.ocrLote;
          if (!lote) return ok({ erro: false, parou: false, fracas: [] });
          lote.andou = function () { andou(lote.feitas + 1, lote.total); };
          lote.andou();
          lote.aoFim.push(function () { ok({ erro: lote.erro, parou: lote.parar, fracas: lote.fracas }); });
        });
      },
      pararEscaneadas: function () { if (L && L.ocrLote) L.ocrLote.parar = true; },
      texto: function (andou) {
        return textoParaMascote(andou).then(function (x) {
          if (!x) return null;
          return { unidades: x.unidades, aviso: x.aviso, estrangeiro: !!(x.meu.de && x.meu.de !== 'pt'), lugar: lugarDe };
        });
      },
      textoFechado: textoFechado,
      abrirNoTrecho: function (b, u, frase) {
        var pronto = L && L.b.id === b.id ? Promise.resolve() : abrirLivro(b.id);
        return pronto.then(function () { if (L && L.b.id === b.id) irParaTrecho(u, frase); });
      },
      irTrecho: function (u, frase) { if (L) irParaTrecho(u, frase); }, conversar: perguntar,
      meta: function () { var hoje = new Date(); return { hoje: Math.floor((dias[N.chaveDia(hoje)] || 0) / 60), meta: pref.meta || 10, sequencia: N.sequencia(dias, pref.meta || 10, hoje) }; },
      minutos: minutosQueFaltam,
      resumir: function (portugues, alvo) {
        if (!L) return;
        if (portugues) { pref.resumoOriginal = false; guardarPref(); }
        L.semEnvio = false;
        prepararResumoPt(L);
        painelEstudo('resumo', alvo || {});
      }, ouvir: iniciarVoz, parar: pararVoz, marcar: alternarMarca, sumario: function () { painelIndice(); },
      buscar: painelBusca, traduzir: alternarTraducao, grifos: function () { painelIndice('grifos'); }, falta: tempoQueFalta,
      tema: function (t) { pref.tema = t; guardarPref(); aplicarTema(); },
      proxima: function () { virar(1); }, anterior: function () { virar(-1); },
      pagina: function (n) { if (!ehPdf() || !L.doc) return false; guardarSalto(); irPdf(Math.min(L.doc.numPages, Math.max(1, n))); return true; }
    });
    ['pointerdown', 'keydown', 'wheel', 'scroll'].forEach(function (t) { raiz.addEventListener(t, function () { ultimoGesto = Date.now(); }, { capture: true, passive: true }); });
    setInterval(contarLeitura, 5000);
    setInterval(telaDeLeitura, 5000);
    document.addEventListener('visibilitychange', telaDeLeitura);
    // se o foco caiu no corpo da página (o botão tocado sumiu), as setas continuam valendo
    document.addEventListener('keydown', function (e) { if (aberto && L && e.target === document.body) teclas(e); });
    ['pointerup', 'pointercancel'].forEach(function (t) { document.addEventListener(t, function () { Array.prototype.forEach.call(raiz.querySelectorAll('.textLayer.selecionando'), function (c) { c.classList.remove('selecionando'); }); }); });
    document.addEventListener('selectionchange', function () { if (L && aberto) { clearTimeout(U.selT); U.selT = setTimeout(menuDaSelecao, 350); } });
    window.addEventListener('resize', function () {
      if (!L || !aberto) return;
      clearTimeout(redesenhoT); redesenhoT = setTimeout(function () {
        if (!L) return;
        if (ehPdf()) {
          var larg = String(U.palco.clientWidth), f = document.activeElement;
          if (L.medida === larg + 'x' + U.palco.clientHeight) return;
          // o teclado do celular só encolhe a altura: não vale redesenhar enquanto se digita
          if (toque() && f && f.tagName === 'INPUT' && f.type !== 'range' && raiz.contains(f) && String(L.medida).indexOf(larg + 'x') === 0) return;
          if (L.zoom > 1 && !L.ancora) L.ancora = ancorar();
        }
        redesenhar();
      }, 200);
    });
    // o gesto ou o botão voltar do Android tira a tela cheia: os controles voltam junto
    document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && cheia) { cheia = false; raiz.classList.remove('imerso'); } });
    document.addEventListener('visibilitychange', function () { if (document.hidden && L) salvarJa(); else if (L && V && V.tocando) manterAcesa(true); });
  }

  // ---------- estante ----------
  function carregarEstante() {
    return listar().then(function (l) {
      // livros guardados antes desta versão ainda não tinham o tamanho anotado
      return l.reduce(function (p, b) {
        return p.then(function () {
          if (b.bytes) return null;
          return ler('arquivos', b.id).then(function (a) { if (a) { b.bytes = a.blob.size; return gravar('livros', b); } return null; }).catch(function () { /* fica sem */ });
        });
      }, Promise.resolve()).then(function () { livros = l; desenharEstante(); desenharEspaco(); });
    });
  }
  function desenharEspaco() {
    var s = navigator.storage, usado = livros.reduce(function (t, b) { return t + (b.bytes || 0); }, 0);
    limpar(U.espaco); U.espaco.hidden = !livros.length;
    if (!livros.length) return;
    var linha = h('span', { text: livros.length + (livros.length === 1 ? ' livro · ' : ' livros · ') + N.tamanhoLegivel(usado) + (semBanco ? ' só nesta aba' : ' neste aparelho') });
    U.espaco.appendChild(linha);
    if (!s || semBanco) return;
    var vez = desenharEspaco.vez = (desenharEspaco.vez || 0) + 1;
    Promise.all([s.estimate ? s.estimate() : null, s.persisted ? s.persisted() : null]).then(function (r) {
      if (vez !== desenharEspaco.vez) return;
      if (r[0] && r[0].quota) linha.textContent += ' · cabem mais ' + N.tamanhoLegivel(r[0].quota - (r[0].usage || 0));
      if (r[1] === true) linha.textContent += ' · protegidos contra limpeza automática';
      else if (r[1] === false && s.persist) U.espaco.appendChild(bot('Proteger', function () {
        s.persist().then(function (ok) { if (ok) desenharEspaco(); else aviso('O navegador não garantiu a proteção. Instale o Paulus na tela inicial e tente de novo; guarde também uma cópia.', 8000); });
      }));
    }, function () { /* sem a informação */ });
  }
  function capaDe(b) {
    if (b.capa) return h('img', { src: b.capa, alt: '', class: 'lv-capa', loading: 'lazy' });
    var n = 0; for (var i = 0; i < b.id.length; i++) n = (n + b.id.charCodeAt(i)) % 6;
    return h('div', { class: 'lv-capa lv-semcapa c' + n }, [h('strong', { text: b.titulo }), h('span', { text: b.autor || b.tipo.toUpperCase() })]);
  }
  function andamentoTexto(b) {
    if (b.estado === 'concluido') return 'Concluído';
    if (!b.aberto) return 'Novo';
    return Math.max(1, Math.round((b.prog || 0) * 100)) + '%';
  }
  function cartao(b, grande) {
    return h('div', { class: 'lv-livro' + (grande ? ' lv-atual' : '') }, [
      h('button', { type: 'button', class: 'lv-abrir', style: '--lido:' + (b.estado === 'concluido' ? 1 : Math.min(1, Math.max(0, b.prog || 0))), 'aria-label': 'Abrir ' + b.titulo, onclick: function () { abrirLivro(b.id); } }, [capaDe(b), grande ? h('span', { class: 'lv-info' }, [h('small', { text: 'Continuar lendo' }), h('strong', { text: b.titulo }), h('span', { text: b.autor || '' }), h('span', { text: andamentoTexto(b) }), h('progress', { max: '1', value: String(b.prog || 0) })]) : null]),
      grande ? null : h('div', { class: 'lv-pe' }, [h('span', { class: 'lv-pct', text: andamentoTexto(b) }), botIcone('mais', 'Opções de ' + b.titulo, function () { painelLivro(b); })]),
      grande ? null : h('div', { class: 'lv-nome', text: b.titulo })
    ]);
  }
  function desenharEstante() {
    desenharMeta();
    limpar(U.filtros);
    [['todos', 'Todos'], ['lendo', 'Lendo'], ['quero', 'Quero ler'], ['concluido', 'Concluídos'], ['pdf', 'PDFs'], ['epub', 'EPUBs']].forEach(function (f) {
      U.filtros.appendChild(h('button', { type: 'button', class: 'lv-chip', 'aria-pressed': String(filtro === f[0]), onclick: function () { filtro = f[0]; desenharEstante(); }, text: f[1] }));
    });
    limpar(U.estante);
    var q = N.semAcento(consulta.trim());
    var l = livros.filter(function (b) {
      if (q && N.semAcento(b.titulo + ' ' + (b.autor || '')).indexOf(q) < 0) return false;
      if (filtro === 'pdf' || filtro === 'epub') return b.tipo === filtro;
      return filtro === 'todos' || b.estado === filtro;
    });
    var ord = pref.ordem;
    l.sort(function (a, b) { return ord === 'recentes' ? (b.aberto || b.adicionado) - (a.aberto || a.adicionado) : String(a[ord] || '').localeCompare(String(b[ord] || ''), 'pt-BR'); });
    if (!livros.length) {
      U.estante.appendChild(h('div', { class: 'lv-vazio' }, [h('strong', { text: 'Sua estante está vazia' }), h('p', { text: 'Toque em Adicionar ou arraste arquivos EPUB, PDF ou TXT para cá. Os livros ficam só neste aparelho.' }), bot('Escolher arquivos', function () { U.entrada.click(); }, 'lv-forte')]));
      return;
    }
    if (filtro === 'todos' && !q) {
      var atual = livros.filter(function (b) { return b.aberto && b.estado !== 'concluido'; }).sort(function (a, b) { return b.aberto - a.aberto; })[0];
      if (atual) U.estante.appendChild(cartao(atual, true));
    }
    if (!l.length) { U.estante.appendChild(h('p', { class: 'lv-nada', text: 'Nenhum livro aqui.' })); return; }
    U.estante.appendChild(h('div', { class: 'lv-grade' }, l.map(function (b) { return cartao(b); })));
  }

  function abrirPainel(titulo, filhos, cls) {
    U.sel.hidden = true; U.painelTit.textContent = titulo; limpar(U.painelCorpo);
    filhos.forEach(function (f) { if (f) U.painelCorpo.appendChild(f); });
    U.painel.className = 'lv-painel ' + (cls || ''); U.painel.hidden = false;
  }
  function fecharPainel() {
    U.painel.hidden = true;
    var cancelar = L && L.aoFecharPainel;
    if (cancelar) { L.aoFecharPainel = null; cancelar(); }
    Array.prototype.forEach.call(U.painelCorpo.querySelectorAll('.lv-mini canvas'), function (c) { c.width = c.height = 0; c.remove(); });
  }

  function painelLivro(b) {
    var nome = h('input', { class: 'lv-campo', value: b.titulo, 'aria-label': 'Título' }), autor = h('input', { class: 'lv-campo', value: b.autor || '', 'aria-label': 'Autor' });
    function salvar() { b.titulo = nome.value.trim() || b.titulo; b.autor = autor.value.trim(); gravar('livros', b).then(function () { desenharEstante(); }); fecharPainel(); }
    var confirmou = false;
    var excluir = bot('Excluir do aparelho', function () {
      if (!confirmou) { confirmou = true; excluir.textContent = 'Confirmar: apagar livro, grifos e notas'; return; }
      Promise.all([apagar('livros', b.id), apagar('arquivos', b.id)]).then(function () { fecharPainel(); carregarEstante(); });
    }, 'lv-perigo');
    abrirPainel(b.titulo, [
      h('p', { class: 'lv-grot', text: b.tipo.toUpperCase() + (b.bytes ? ' · ' + N.tamanhoLegivel(b.bytes) : '') + ' · guardado neste aparelho' }),
      h('label', { class: 'lv-lab' }, ['Título', nome]), h('label', { class: 'lv-lab' }, ['Autor', autor]), bot('Salvar', salvar, 'lv-forte'),
      h('div', { class: 'lv-linha' }, [['quero', 'Quero ler'], ['lendo', 'Lendo'], ['concluido', 'Concluído']].map(function (e) {
        return h('button', { type: 'button', class: 'lv-chip', 'aria-pressed': String(b.estado === e[0]), text: e[1], onclick: function () { b.estado = b.estado === e[0] ? '' : e[0]; gravar('livros', b).then(desenharEstante); painelLivro(b); } });
      })),
      (b.grifos || []).length ? bot('Baixar grifos e notas (' + b.grifos.length + ')', function () { exportarNotas(b); }) : null,
      A && b.tipo === 'pdf' ? bot('Salvar grifos e notas no PDF', function () { painelSalvarPdf(b); }) : null,
      b.tipo === 'pdf' ? bot('Ferramentas deste PDF', function () { painelFerramentas(b); }) : null,
      bot('Baixar o arquivo', function () { ler('arquivos', b.id).then(function (a) { if (a) baixar(a.blob, b.arquivo); }); }),
      excluir
    ]);
  }
  function baixar(blob, nome) { var u = URL.createObjectURL(blob), a = h('a', { href: u, download: nome }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000); }
  function rotuloGrifo(b, g) { return g.pag ? 'página ' + (g.impressa || g.pag) : (g.cap_titulo || 'capítulo ' + (g.cap + 1)); }
  function exportarNotas(b) { baixar(new Blob([N.notasEmTexto(b, function (g) { return rotuloGrifo(b, g); })], { type: 'text/markdown;charset=utf-8' }), 'Notas de ' + b.titulo.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').slice(0, 60).trim() + '.md'); }

  // ---------- grifos e notas dentro do PDF do computador ----------
  var GRAVA_ARQUIVO = typeof window.showOpenFilePicker === 'function', TETO_PDF = 200 * 1048576;
  var filaPdf = Promise.resolve(), esperaPdf = {};
  function pdfLib() { return carregarScript('pdf-lib.min.js', 'PDFLib'); }
  function livroAtual(id) { return L && L.b.id === id ? Promise.resolve(L.b) : ler('livros', id); }
  // grifo feito no texto ajustável não tem posição na folha: procura o trecho na página
  function comPosicao(blob, grifos) {
    var soltos = grifos.filter(function (g) { return g.pag > 0 && !(g.rects && g.rects.length) && g.texto; });
    if (!soltos.length) return Promise.resolve(grifos);
    var achados = {};
    return pdfjs().then(function (pj) {
      var t = tarefaPdf(pj, blob);
      return t.promise.then(function (doc) {
        return soltos.reduce(function (p, g) {
          return p.then(function () {
            if (g.pag > doc.numPages) return null;
            return doc.getPage(g.pag).then(function (pg) {
              return pg.getTextContent().then(function (c) { achados[g.id] = A.retsDoTexto(c.items, g.texto, pg.getViewport({ scale: 1 }), N.acharTrecho); });
            });
          });
        }, Promise.resolve());
      }).then(function () { t.destroy(); }, function (e) { t.destroy(); throw e; });
    }).then(function () { return grifos.map(function (g) { return achados[g.id] ? Object.assign({}, g, { rects: achados[g.id] }) : g; }); });
  }
  // o que está no arquivo e ainda não está no aparelho veio de outro computador; o que foi apagado aqui não volta
  function trazerDoArquivo(b, doArquivo) {
    var aqui = {}, jaGravados = {};
    (b.grifos || []).forEach(function (g) { aqui[g.id] = 1; });
    (b.noPdf || []).forEach(function (id) { jaGravados[id] = 1; });
    var novos = doArquivo.filter(function (g) { return g && !aqui[g.id] && !jaGravados[g.id]; });
    var limpos = N.livroSeguro({ id: b.id, tipo: 'pdf', grifos: novos });
    if (limpos && limpos.grifos.length) b.grifos = (b.grifos || []).concat(limpos.grifos);
    return limpos ? limpos.grifos.length : 0;
  }
  function montarAnotado(b, blob, conferir) {
    if (blob.size > TETO_PDF) return Promise.reject(new Error('PDF grande demais para gravar dentro dele (mais de 200 MB). Use "Baixar grifos e notas".'));
    return Promise.all([pdfLib(), blob.arrayBuffer()]).then(function (r) { return A.abrir(r[0], new Uint8Array(r[1])); }).then(function (doc) {
      if (conferir) conferir(doc);
      var trazidos = trazerDoArquivo(b, doc.grifos);
      return comPosicao(blob, b.grifos || []).then(function (gs) { return doc.gravar(gs, b.id); }).then(function (r) { r.trazidos = trazidos; r.assinado = doc.assinado; return r; });
    });
  }
  function resultadoDoPdf(r, onde) {
    var n = r.semLugar.length;
    return 'Gravado ' + onde + ': ' + r.feitos.length + (r.feitos.length === 1 ? ' grifo.' : ' grifos.') +
      (n ? ' ' + n + (n === 1 ? ' não foi localizado' : ' não foram localizados') + ' na página e ficou só no Paulus.' : '') +
      (r.trazidos ? ' Trouxe ' + r.trazidos + ' que já estava no arquivo.' : '');
  }
  function gravarNoArquivo(id, destino) {
    var passo = filaPdf.then(function () {
      return livroAtual(id).then(function (b) {
        if (!b) return null;
        var feito = b.pdfMudou || 0;
        return destino.getFile().then(function (f) {
          return identificar(f).then(function (hash) {
            return montarAnotado(b, f, function (doc) {
              if (doc.livro ? doc.livro !== id : hash !== id && b.paginas && doc.paginas !== b.paginas) throw new Error('O arquivo "' + f.name + '" não é mais este livro. Ligue o arquivo certo.');
              if (doc.assinado) throw new Error('Este PDF tem assinatura digital, que seria invalidada. Use "Baixar cópia anotada".');
            });
          });
        }).then(function (r) {
          // createWritable só troca o arquivo quando fecha: se algo falhar, o original fica inteiro
          return destino.createWritable().then(function (w) { return w.write(r.bytes).then(function () { return w.close(); }, function (e) { w.abort(); throw e; }); }).then(function () {
            return livroAtual(id).then(function (agora) {
              agora = agora || b;
              if (agora !== b && r.trazidos) trazerDoArquivo(agora, b.grifos);
              agora.noPdf = r.feitos;
              if ((agora.pdfMudou || 0) === feito) agora.pdfMudou = 0;
              return gravar('livros', agora).then(function () {
                aviso(resultadoDoPdf(r, 'em "' + destino.name + '"'), 6000);
                if (r.trazidos && L && L.b.id === id) repintarGrifos();
              });
            });
          });
        });
      });
    });
    filaPdf = passo.catch(function (e) {
      aviso(e && e.name === 'NotFoundError' ? 'O arquivo mudou de lugar. Ligue de novo em "Grifos e notas".'
        : e && (e.name === 'NoModificationAllowedError' || e.name === 'NotReadableError') ? 'Não consegui gravar: feche o PDF no outro programa e tente de novo.'
        : 'Não gravei no PDF: ' + ((e && e.message) || 'erro desconhecido.'), 10000);
    });
    return filaPdf;
  }
  function permitir(destino) {
    var modo = { mode: 'readwrite' };
    return destino.queryPermission(modo).then(function (s) { return s === 'granted' ? s : destino.requestPermission(modo); }).then(function (s) { return s === 'granted'; });
  }
  // chamado no próprio toque de grifar/anotar/remover: é quando o navegador aceita pedir a permissão
  function notasMudaram() {
    if (!L || L.b.tipo !== 'pdf') return;
    var id = L.b.id, destino = L.destino;
    L.b.pdfMudou = (L.b.pdfMudou || 0) + 1; salvarJa();
    if (!destino) return;
    permitir(destino).then(function (ok) {
      if (!ok) return aviso('Sem permissão para gravar no arquivo. O grifo ficou guardado no Paulus.', 6000);
      clearTimeout(esperaPdf[id]); esperaPdf[id] = setTimeout(function () { gravarNoArquivo(id, destino); }, 1200);
    }).catch(function () { aviso('O grifo ficou guardado no Paulus. Toque no disquete, no alto, para gravar no arquivo.', 7000); });
  }
  function guardarDestino(id, destino) {
    return ler('arquivos', id).then(function (a) {
      if (!a) return null;
      // a cópia guardada não pode depender do arquivo que vai ser regravado: passa a ser feita dos próprios bytes
      return (destino && a.blob.size <= TETO_PDF ? a.blob.arrayBuffer().then(function (x) { return new Blob([x], { type: 'application/pdf' }); }) : Promise.resolve(a.blob)).then(function (blob) {
        var o = { id: id, blob: blob };
        if (destino) o.destino = destino;
        if (L && L.b.id === id) { L.destino = destino; L.blob = blob; }
        return gravar('arquivos', o);
      });
    });
  }
  function ligarArquivo(b) {
    return window.showOpenFilePicker({ types: [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }], multiple: false }).then(function (escolhidos) {
      var destino = escolhidos[0];
      return permitir(destino).then(function (ok) {
        if (!ok) return aviso('Sem permissão para gravar neste arquivo.', 6000);
        aviso('Conferindo o arquivo…', 60000);
        return destino.getFile().then(function (f) {
          return Promise.all([identificar(f), pdfLib(), f.arrayBuffer()]).then(function (r) {
            return A.abrir(r[1], new Uint8Array(r[2])).then(function (doc) {
              if (r[0] !== b.id && doc.livro !== b.id) return aviso('"' + f.name + '" não é o mesmo arquivo deste livro. Escolha o PDF que você abriu aqui.', 9000);
              return guardarDestino(b.id, destino).then(function () { return gravarNoArquivo(b.id, destino); });
            });
          });
        });
      });
    }).catch(function (e) { if (!e || e.name !== 'AbortError') aviso('Não consegui ligar o arquivo: ' + ((e && e.message) || 'erro desconhecido.'), 9000); });
  }
  function baixarAnotado(b) {
    aviso('Montando o PDF…', 60000);
    return Promise.all([livroAtual(b.id), ler('arquivos', b.id)]).then(function (x) {
      var atual = x[0] || b;
      if (!x[1]) throw new Error('o arquivo não está mais no aparelho.');
      return montarAnotado(atual, x[1].blob).then(function (r) {
        baixar(new Blob([r.bytes], { type: 'application/pdf' }), String(atual.arquivo || 'livro.pdf').replace(/(\.pdf)?$/i, ' (anotado).pdf'));
        atual.pdfMudou = 0;
        return gravar('livros', atual).then(function () { aviso(resultadoDoPdf(r, 'numa cópia, na pasta de downloads') + (r.assinado ? ' A assinatura digital não vale na cópia.' : ''), 9000); });
      });
    }).catch(function (e) { aviso('Não consegui montar o PDF: ' + ((e && e.message) || 'erro desconhecido.'), 9000); });
  }
  function painelSalvarPdf(b) {
    return ler('arquivos', b.id).then(function (a) {
      var destino = a && a.destino, filhos = [];
      if (destino) {
        filhos.push(h('p', { class: 'lv-grot', text: 'Ligado a "' + destino.name + '". Cada grifo ou nota é gravado nele.' }),
          bot('Gravar agora', function () { fecharPainel(); permitir(destino).then(function (ok) { if (ok) return gravarNoArquivo(b.id, destino); aviso('Sem permissão para gravar.', 5000); }); }, 'lv-forte'),
          bot('Ligar outro arquivo', function () { fecharPainel(); ligarArquivo(b); }),
          bot('Desligar do arquivo', function () { guardarDestino(b.id, null).then(function () { fecharPainel(); aviso('Desligado. O que já foi gravado continua no arquivo.', 5000); }); }));
      } else if (GRAVA_ARQUIVO) {
        filhos.push(h('p', { class: 'lv-grot', text: 'Escolha no computador o mesmo PDF. Os grifos e notas são gravados dentro dele, agora e nas próximas vezes.' }),
          bot('Escolher o arquivo e gravar', function () { fecharPainel(); ligarArquivo(b); }, 'lv-forte'));
      } else {
        filhos.push(h('p', { class: 'lv-grot', text: 'Este navegador não deixa alterar o arquivo original (use Chrome ou Edge no computador). Você pode baixar uma cópia com os grifos e notas dentro.' }));
      }
      filhos.push(bot('Baixar cópia anotada', function () { fecharPainel(); baixarAnotado(b); }, GRAVA_ARQUIVO ? '' : 'lv-forte'));
      abrirPainel('Salvar no PDF', filhos);
    });
  }
  // ---------- ferramentas do PDF: preencher, assinar, imprimir e a Central de PDF ----------
  function arquivoDoLivro(b) {
    return ler('arquivos', b.id).then(function (a) {
      if (!a) throw new Error('o arquivo não está mais no aparelho.');
      return new File([a.blob], /\.pdf$/i.test(b.arquivo || '') ? b.arquivo : (b.titulo || 'documento') + '.pdf', { type: 'application/pdf' });
    });
  }
  function comArquivo(b, fazer) { arquivoDoLivro(b).then(fazer).catch(function (e) { aviso('Não consegui: ' + ((e && e.message) || 'erro desconhecido.'), 7000); }); }
  function preencherEAssinar(b) {
    var S = window.PaulusLeitorAssinar;
    comArquivo(b, function (f) {
      return Promise.all([pdfjs(), pdfLib()]).then(function (r) {
        S.preencher({ pj: r[0], PDFLib: r[1], blob: f, nome: f.name, pagina: (b.pos && b.pos.pag) || 1,
          falha: function (m) { aviso(m, 8000); },
          pronto: function (novo) { baixar(novo, novo.name); window.PaulusLeitor.importar([novo]); } });
      });
    });
  }
  function compartilhar(b) {
    comArquivo(b, function (f) {
      if (navigator.canShare && navigator.canShare({ files: [f] })) return navigator.share({ files: [f], title: b.titulo }).catch(function (e) { if (e.name !== 'AbortError') baixar(f, f.name); });
      baixar(f, f.name); aviso('Este navegador não compartilha arquivos: baixei uma cópia.', 6000);
    });
  }
  // aberto pela Biblioteca: age sobre um PDF da estante (o último lido, se nenhum for indicado)
  function painelFerramentas(b) {
    var pdfs = livros.filter(function (x) { return x.tipo === 'pdf'; }).sort(function (a, c) { return (c.aberto || c.adicionado) - (a.aberto || a.adicionado); });
    b = b || pdfs[0];
    var P = window.Paulus, C = P && P.pdf && P.pdf.centralLocal, FT = window.PaulusFerramentas;
    function grupoDe(rotulo, botoes) { return h('div', { class: 'lv-grupo' }, [h('span', { class: 'lv-grot', text: rotulo }), h('div', { class: 'lv-linha' }, botoes)]); }
    var escolha = h('select', { class: 'lv-campo', onchange: function () { painelFerramentas(pdfs.filter(function (x) { return x.id === escolha.value; })[0]); } },
      pdfs.map(function (x) { return h('option', { value: x.id, text: x.titulo }); }));
    if (b) escolha.value = b.id;
    var filhos = b ? [h('label', { class: 'lv-lab' }, ['Arquivo', escolha]), grupoDe('Neste arquivo', [
      bot('Preencher e assinar', function () { fecharPainel(); preencherEAssinar(b); }, 'lv-forte'),
      bot('Imprimir', function () { fecharPainel(); comArquivo(b, function (f) { return pdfjs().then(function (pj) { return window.PaulusLeitorAssinar.imprimir(pj, f, function (m) { aviso(m, 7000); }); }); }); }),
      bot('Compartilhar', function () { fecharPainel(); compartilhar(b); }),
      bot('Salvar grifos no PDF', function () { painelSalvarPdf(b); })
    ])] : [h('p', { class: 'lv-grot', text: 'Não há PDF na estante. Adicione um para preencher, assinar, imprimir ou usar as outras ferramentas.' }),
      bot('Adicionar PDF', function () { fecharPainel(); U.entrada.click(); }, 'lv-forte'),
      FT ? bot('Abrir a Central de PDF', function () { fecharPainel(); FT.abrirPdf([], { aoVerConversa: function () { mostrar(false); } }); }) : null];
    if (b && C && FT) {
      C.grupos.forEach(function (g) {
        filhos.push(grupoDe(g.rotulo, C.ferramentas.filter(function (t) { return t.grupo === g.id; }).map(function (t) {
          return bot(t.rotulo, function () {
            fecharPainel();
            comArquivo(b, function (f) { FT.abrirPdf([f], { ferramenta: t.id, aoVerConversa: function () { mostrar(false); } }); });
          });
        })));
      });
    } else if (b) filhos.push(h('p', { class: 'lv-grot', text: 'As ferramentas da Central de PDF ainda não carregaram. Feche e abra este painel.' }));
    if (b) filhos.push(h('p', { class: 'lv-grot', text: 'As ferramentas geram arquivos novos, sem os grifos do leitor. O original não muda.' }));
    abrirPainel('Ferramentas de PDF', filhos, 'lv-ferr');
  }

  // PDF que já vem anotado pelo Paulus: os grifos voltam a ser editáveis e a cópia guardada fica sem eles
  function anotadoPeloPaulus(f) {
    return pdfjs().then(function (pj) {
      var t = tarefaPdf(pj, f);
      return t.promise.then(function (doc) { return doc.getMetadata(); }).then(function (m) { t.destroy(); return !!(m && m.info && m.info.Custom && m.info.Custom.PaulusLivro); }, function () { t.destroy(); return false; });
    }).then(function (tem) {
      if (!tem || f.size > TETO_PDF) return null;
      return Promise.all([pdfLib(), f.arrayBuffer()]).then(function (r) { return A.abrir(r[0], new Uint8Array(r[1])); }).then(function (d) {
        return d.limpar().then(function (bytes) { return { livro: d.livro, paginas: d.paginas, grifos: d.grifos, blob: new Blob([bytes], { type: 'application/pdf' }) }; });
      });
    }).catch(function () { return null; });   // sem isso o PDF entra como qualquer outro
  }

  // ---------- importação ----------
  function carregarScript(src, global) {
    if (window[global]) return Promise.resolve(window[global]);
    return new Promise(function (ok, falha) {
      var s = h('script', { src: src });
      s.onload = function () { ok(window[global]); }; s.onerror = function () { s.remove(); falha(new Error('Não consegui carregar ' + src + '. Abra uma vez com internet.')); };
      document.head.appendChild(s);
    });
  }
  var pdfjsP = null;
  function pdfjs() {
    if (!pdfjsP) pdfjsP = import(new URL('pdf.min.mjs', document.baseURI).href).then(function (m) { m.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', document.baseURI).href; return m; }).catch(function (e) { pdfjsP = null; throw e; });
    return pdfjsP;
  }
  var GRANDE = 32 * 1048576, AMOSTRA = 4 * 1048576;
  function resumo(blob) {
    if (!(window.crypto && crypto.subtle)) return Promise.resolve('a' + Date.now().toString(36) + blob.size);
    return blob.arrayBuffer().then(function (buf) { return crypto.subtle.digest('SHA-256', buf); })
      .then(function (d) { return Array.prototype.map.call(new Uint8Array(d).slice(0, 12), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); });
  }
  // livro grande: tamanho + começo, meio e fim bastam para reconhecer, sem pôr tudo na memória
  function amostra(f) {
    var meio = Math.floor((f.size - AMOSTRA) / 2);
    return resumo(new Blob([String(f.size), f.slice(0, AMOSTRA), f.slice(meio, meio + AMOSTRA), f.slice(f.size - AMOSTRA)]));
  }
  // até 32 MB a identificação é a mesma de antes. Acima disso, um livro que já estava na estante (identificado pelo arquivo inteiro) é reconhecido por nome e tamanho.
  function identificar(f) {
    if (f.size <= GRANDE) return resumo(f);
    return Promise.all([amostra(f), listar()]).then(function (r) {
      var id = r[0];
      return r[1].filter(function (b) { return b.arquivo === f.name; }).reduce(function (p, b) {
        return p.then(function (achado) {
          if (achado) return achado;
          return ler('arquivos', b.id).then(function (a) {
            if (!a || a.blob.size !== f.size) return null;
            return amostra(a.blob).then(function (x) { return x === id ? b.id : null; });
          });
        });
      }, Promise.resolve(null)).then(function (achado) { return achado || id; });
    });
  }
  // o pdf.js pede só os trechos de que precisa, lidos do disco na hora
  function tarefaPdf(pj, blob) {
    var t, ponte = new pj.PDFDataRangeTransport(blob.size, null);
    ponte.requestDataRange = function (ini, fim) {
      blob.slice(ini, fim).arrayBuffer().then(function (b) { ponte.onDataRange(ini, new Uint8Array(b)); }, function () { if (t) t.destroy(); aviso('Não consegui ler o arquivo guardado no aparelho.', 8000); });
    };
    t = pj.getDocument({ wasmUrl: String((pj.GlobalWorkerOptions || {}).workerSrc || '').replace(/[^\/]*$/, 'pdfjs-wasm/') || undefined, range: ponte, rangeChunkSize: 131072, disableAutoFetch: true, disableStream: true, isEvalSupported: false });
    return t;
  }
  // celular ou aparelho com pouca memória: páginas desenhadas com menos pontos e menos páginas guardadas
  function modesto() { return (navigator.deviceMemory || 8) <= 4 || !!(window.matchMedia && matchMedia('(pointer:coarse)').matches); }
  function toque() { return !!(window.matchMedia && matchMedia('(pointer:coarse)').matches); }
  // no celular a tela tem de 2,5 a 3,5 pontos por ponto: com densidade 2 a letra miúda borra. O teto de pontos segue a memória do aparelho.
  function tetoDensidade() { return toque() ? 3 : modesto() ? 2 : 2.5; }
  function tetoPontos() { var m = navigator.deviceMemory || 4; return toque() ? (m >= 6 ? 7e6 : m >= 4 ? 6e6 : 4e6) : modesto() ? 4e6 : 8e6; }
  function ocioso(fn) { if (window.requestIdleCallback) requestIdleCallback(fn, { timeout: 1500 }); else setTimeout(fn, 60); }
  function miniatura(origem, w, alt) {
    var c = document.createElement('canvas'), e = Math.min(1, 300 / w);
    c.width = Math.max(1, Math.round(w * e)); c.height = Math.max(1, Math.round(alt * e));
    var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(origem, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  }

  function importar(arquivos) {
    var fila = Array.prototype.slice.call(arquivos || []);
    if (!fila.length) return Promise.resolve();
    var feitos = 0, ultimo = null, erros = [];
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* ok */ }
    function um(f) {
      var tipo = N.tipoDe(f.name, f.type);
      if (!tipo) { erros.push(f.name + ': formato não aceito (use EPUB, PDF ou TXT).'); return Promise.resolve(); }
      aviso('Adicionando ' + f.name + '…', 60000);
      return (tipo === 'pdf' && A ? anotadoPeloPaulus(f) : Promise.resolve(null)).then(function (marcado) {
        return identificar(f).then(function (hash) {
        var id = marcado && /^[a-z0-9]{6,64}$/i.test(marcado.livro) ? marcado.livro : hash;
        return Promise.all([ler('livros', id), ler('arquivos', id)]).then(function (r) {
          // o mesmo número com outra quantidade de páginas é outro documento
          if (marcado && r[0] && r[0].paginas && r[0].paginas !== marcado.paginas) { id = hash; r = []; }
          if (r[0] && r[1]) {
            ultimo = id; feitos++;
            if (!marcado || !trazerDoArquivo(r[0], marcado.grifos)) return null;
            return gravar('livros', r[0]);
          }
          var b = r[0] || { id: id, tipo: tipo, arquivo: f.name, titulo: N.tituloDoArquivo(f.name), autor: '', capa: '', adicionado: Date.now(), aberto: 0, prog: 0, estado: '', pos: null, marcas: [], grifos: [] };
          b.bytes = f.size;
          var blob = marcado ? marcado.blob : f.slice(0, f.size, f.type);   // o navegador copia para o disco sem passar pela memória da página
          if (marcado) { b.bytes = blob.size; trazerDoArquivo(b, marcado.grifos); b.noPdf = marcado.grifos.map(function (g) { return g.id; }); }
          var dados = tipo === 'epub' ? dadosEpub(b, blob) : tipo === 'pdf' ? dadosPdf(b, blob) : Promise.resolve();
          return dados.then(function () { return gravar('arquivos', { id: id, blob: blob }); })
            .then(function () { return gravar('livros', b); }).then(function () { ultimo = id; feitos++; });
        });
        });
      }).catch(function (e) { erros.push(f.name + ': ' + (e && e.name === 'QuotaExceededError' ? 'sem espaço no aparelho.' : (e && e.message) || 'não consegui ler.')); });
    }
    return fila.reduce(function (p, f) { return p.then(function () { return um(f); }); }, Promise.resolve()).then(carregarEstante).then(function () {
      U.aviso.hidden = true;
      if (erros.length) aviso(erros.join(' '), 9000);
      else if (semBanco) aviso('Este navegador não deixa guardar: os livros somem ao fechar a aba.', 7000);
      if (fila.length === 1 && feitos === 1 && !L) return abrirLivro(ultimo);
    });
  }

  function dadosPdf(b, blob) {
    return pdfjs().then(function (pj) {
      var t = tarefaPdf(pj, blob);
      return t.promise.then(function (doc) {
        return doc.getMetadata().catch(function () { return null; }).then(function (m) {
          var i = (m && m.info) || {};
          if (i.Title && String(i.Title).trim().length > 3 && !/^(untitled|microsoft word|documento)/i.test(i.Title)) b.titulo = String(i.Title).trim();
          if (i.Author && !/^(anonymous|unknown|user)$/i.test(String(i.Author).trim())) b.autor = String(i.Author).trim();
          b.paginas = doc.numPages;
          return doc.getPage(1).then(function (pg) {
            var v = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: 300 / v.width }), c = document.createElement('canvas');
            c.width = Math.round(vp.width); c.height = Math.round(vp.height);
            return pg.render({ canvasContext: c.getContext('2d'), canvas: c, viewport: vp }).promise.then(function () { b.capa = miniatura(c, c.width, c.height); });
          });
        }).then(function () { t.destroy(); }, function (e) { t.destroy(); throw e; });
      }, function (e) {
        t.destroy();
        if (e && e.name === 'PasswordException') return;   // protegido: entra sem capa e pede a senha ao abrir
        throw new Error('PDF danificado ou não suportado.');
      });
    });
  }

  // ---------- EPUB ----------
  function xml(t, tipo) {
    var d = new DOMParser().parseFromString(t, tipo || 'application/xml');
    if (d.getElementsByTagName('parsererror').length) d = new DOMParser().parseFromString(t, 'text/html');
    return d;
  }
  var MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp' };
  function mimeDe(c) { return MIME[(c.split('.').pop() || '').toLowerCase()] || 'application/octet-stream'; }
  function zipPorPartes(blob) {
    return N.abrirZipBlob(blob).then(function (z) {
      return { txt: z.texto, tamanho: z.tamanho, blob: function (c) { return z.blob(c, mimeDe(c)); } };
    });
  }
  // reserva para navegador antigo ou ZIP fora do comum: carrega o arquivo inteiro
  function zipInteiro(blob) {
    return carregarScript('jszip.min.js', 'JSZip').then(function (Z) { return Z.loadAsync(blob); }).then(function (zip) {
      return {
        txt: function (c) { var f = zip.file(c); return f ? f.async('string') : Promise.resolve(''); },
        tamanho: function (c) { var f = zip.file(c); return (f && f._data && f._data.uncompressedSize) || 0; },
        blob: function (c) { var f = zip.file(c); return f ? f.async('uint8array').then(function (u) { return new Blob([u], { type: mimeDe(c) }); }) : Promise.resolve(null); }
      };
    });
  }
  function abrirZip(blob) {
    function ler(e) {
      return e.txt('META-INF/encryption.xml').then(function (enc) {
        if (enc && N.temDrm(xml(enc))) throw new Error('Este EPUB tem proteção (DRM) e só abre na loja onde foi comprado.');
        return e.txt('META-INF/container.xml');
      }).then(function (c) {
        if (!c) throw new Error('Não parece um EPUB válido.');
        var opf = N.lerContainer(xml(c));
        return e.txt(opf).then(function (o) { e.pacote = N.lerPacote(xml(o), opf); return e; });
      });
    }
    if (typeof DecompressionStream !== 'function') return zipInteiro(blob).then(ler);
    return zipPorPartes(blob).then(ler).catch(function (e) { if (e && e.code === 'zip-nao-suportado') return zipInteiro(blob).then(ler); throw e; });
  }
  function dadosEpub(b, blob) {
    return abrirZip(blob).then(function (e) {
      var p = e.pacote;
      if (p.titulo) b.titulo = p.titulo;
      b.autor = p.autor;
      if (!p.capa) return;
      return e.blob(p.capa).then(function (bl) {
        if (!bl) return;
        var u = URL.createObjectURL(bl), img = new Image();
        return new Promise(function (ok) {
          img.onload = function () { b.capa = miniatura(img, img.naturalWidth || 200, img.naturalHeight || 300); ok(); };
          img.onerror = function () { ok(); };
          img.src = u;
        }).then(function () { URL.revokeObjectURL(u); });
      });
    });
  }

  // Capítulos sob demanda: na memória ficam só o que está na tela e os vizinhos; as imagens entram com o capítulo e saem com ele.
  var CAPS_NA_MEMORIA = 3;
  function converter(meu, cap, t, imagem) {
    var d = xml(t, 'application/xhtml+xml');
    var corpo = d.getElementsByTagName('body')[0] || d.documentElement;
    var alvo = meu.saida.createElement('div');
    N.montar(corpo, alvo, { doc: meu.saida, base: cap.caminho, classes: meu.classes, imagem: imagem });
    return alvo;
  }
  function carregarCap(meu, i) {
    var cap = meu.caps[i];
    if (cap.no) return Promise.resolve(cap.no);
    if (cap.vindo) return cap.vindo;
    cap.vindo = (cap.fixo ? Promise.resolve().then(function () { cap.urls = {}; cap.no = cap.fixo.cloneNode(true); }) : meu.texto ? paginaEmTexto(meu, i + 1, meu.trad).then(function (no) { cap.urls = {}; cap.no = no; cap.antes = no.lvAntes; }) : meu.zip.txt(cap.caminho).then(function (t) {
      var pedidas = {}, urls = {};
      converter(meu, cap, t, function (c) { pedidas[c] = 1; return ''; });
      return Promise.all(Object.keys(pedidas).map(function (c) {
        return meu.zip.blob(c).then(function (bl) { if (bl) urls[c] = URL.createObjectURL(bl); }, function () { /* imagem estragada */ });
      })).then(function () {
        cap.urls = urls; cap.no = converter(meu, cap, t, function (c) { return urls[c] || ''; });
      });
    })).catch(function () {
      cap.urls = {}; cap.no = h('div', {}, [h('p', { text: 'Não consegui abrir este capítulo: o arquivo parece danificado.' })]);
    }).then(function () {
      cap.vindo = null;
      if (L === meu && meu.trad && !cap.falhou) aplicarGuardada(meu, cap);
      var no = cap.no;
      if (L !== meu) { soltarCap(cap); return no; }
      meu.usados = meu.usados.filter(function (x) { return x !== i; }); meu.usados.push(i);
      for (var k = 0; k < meu.usados.length && meu.usados.length > CAPS_NA_MEMORIA;) {
        var v = meu.usados[k];
        if (v === meu.cap || v === meu.querCap || v === i) { k++; continue; }
        soltarCap(meu.caps[v]); meu.usados.splice(k, 1);
      }
      if (meu.trad && !cap.falhou && !cap.traduzida) ocioso(function () { traduzirCap(meu, i, cap, no); });
      return no;
    });
    return cap.vindo;
  }
  function soltarCap(c) {
    Object.keys(c.urls || {}).forEach(function (k) { URL.revokeObjectURL(c.urls[k]); });
    c.urls = null; c.no = null; c.traduzida = false;
  }
  // só o conteúdo (sem abrir imagens), para busca, notas e contagem
  function corpoDoCap(meu, i) {
    var cap = meu.caps[i];
    if (cap.fixo) return Promise.resolve(cap.fixo);
    if (cap.no && !meu.trad) return Promise.resolve(cap.no);
    if (meu.texto) return paginaEmTexto(meu, i + 1);
    return meu.zip.txt(cap.caminho).then(function (t) { return converter(meu, cap, t, function () { return '#'; }); });
  }
  function pesoDe(no) { return Math.max(1, no.textContent.length + no.querySelectorAll('img').length * 500); }
  function tituloDaParte(no, i) { var t = no.querySelector('h1,h2,h3'); return (t && t.textContent.trim()) || 'Parte ' + (i + 1); }
  // mede os capítulos aos poucos, depois que a página já apareceu (uma vez por livro)
  function medirCapitulos(meu) {
    var pesos = [], i = 0;
    (function proximo() {
      if (L !== meu) return;
      if (i >= meu.caps.length) {
        meu.tamanhos = meu.b.tam = pesos;
        if (meu.semSumario) meu.b.partes = meu.sumario.map(function (s) { return s.titulo; });
        atualizarRodape(); salvar(); return;
      }
      corpoDoCap(meu, i).then(function (no) {
        pesos[i] = pesoDe(no);
        if (meu.semSumario) meu.sumario[i].titulo = tituloDaParte(no, i).slice(0, 200);
      }, function () { pesos[i] = 1; }).then(function () { i++; ocioso(proximo); });
    })();
  }
  function prepararEpub(e) {
    var p = e.pacote, css = p.itens.filter(function (i) { return i.tipo === 'text/css'; });
    return Promise.all(css.map(function (c) { return e.txt(c.caminho); })).then(function (folhas) {
      L.zip = e; L.classes = N.estilosDoCss(folhas.join('\n')); L.saida = document.implementation.createHTMLDocument(''); L.usados = [];
      L.caps = p.espinha.map(function (item) { return { caminho: item.caminho, no: null }; });
      var medido = L.b.tam && L.b.tam.length === L.caps.length;
      L.tamanhos = medido ? L.b.tam : L.caps.map(function (c) { return Math.max(1, Math.round(e.tamanho(c.caminho) * 0.8)); });
    });
  }
  function sumarioEpub(e) {
    var p = e.pacote;
    var a = p.nav ? e.txt(p.nav).then(function (t) { return N.sumarioDoNav(xml(t, 'application/xhtml+xml'), p.nav); }) : Promise.resolve([]);
    return a.then(function (s) { return s.length || !p.ncx ? s : e.txt(p.ncx).then(function (t) { return N.sumarioDoNcx(xml(t), p.ncx); }); });
  }

  // ---------- abrir e fechar livro ----------
  var abrindo = false;
  function abrirLivro(id) {
    if (abrindo) return Promise.resolve();
    abrindo = true; fecharPainel(); aviso('Abrindo…', 60000);
    return Promise.all([ler('livros', id), ler('arquivos', id)]).then(function (r) {
      var b = r[0], a = r[1];
      if (!b || !a) throw new Error('O arquivo deste livro não está mais no aparelho.');
      return Promise.resolve().then(function () {
        L = { b: b, cap: 0, pagina: 0, paginas: 1, pag: 1, saltos: [], ficha: 0 };
        U.bib.hidden = true; U.lei.hidden = false; raiz.classList.add('lendo'); raiz.classList.remove('imerso');
        U.btTexto.hidden = b.tipo !== 'pdf'; U.btTrad.hidden = true; U.zoom.hidden = true; U.oferta.hidden = true; U.titulo.textContent = b.titulo; U.palco.setAttribute('lang', 'pt-BR'); U.retorno.hidden = true; aplicarTema(); limpar(U.palco);
        empilhar(voltarDoLivro);
        if (!b.bytes) b.bytes = a.blob.size;
        L.destino = a.destino || null;
        U.btPdf.hidden = !A || b.tipo !== 'pdf';
        if (b.tipo === 'pdf') return abrirPdf(a.blob);
        if (b.tipo === 'txt') return a.blob.arrayBuffer().then(function (buf) { abrirTxt(buf); prepararTraducao(L); return montarEpubNaTela(); });
        return abrirZip(a.blob).then(function (e) {
          L.idioma = e.pacote.idioma;
          if (L.idioma) U.palco.setAttribute('lang', L.idioma);
          return Promise.all([prepararEpub(e), sumarioEpub(e)]).then(function (x) {
            var meu = L;
            L.sumario = x[1];
            if (!L.sumario.length) {
              L.semSumario = true;
              L.sumario = L.caps.map(function (c, i) { return { titulo: (L.b.partes && L.b.partes[i]) || 'Parte ' + (i + 1), caminho: c.caminho, frag: '', nivel: 0 }; });
            }
            prepararTraducao(L);
            return montarEpubNaTela().then(function () { if (L === meu && meu.b.tam !== meu.tamanhos) ocioso(function () { medirCapitulos(meu); }); });
          });
        });
      });
    }).then(function () {
      U.aviso.hidden = true; abrindo = false;
      if (L.destino && L.b.pdfMudou) aviso('Há grifos ou notas que ainda não foram para o arquivo. Toque no disquete, no alto.', 7000);
      L.b.aberto = Date.now(); if (!L.b.estado) L.b.estado = 'lendo';
      salvar(); raiz.focus({ preventScroll: true }); ultimoGesto = Date.now(); telaDeLeitura();
    }).catch(function (e) {
      abrindo = false; if (L) fecharLivro();
      aviso((e && e.message) || 'Não consegui abrir este livro.', 8000);
    });
  }
  function abrirTxt(buf) {
    var t;
    try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { t = new TextDecoder('windows-1252').decode(buf); }
    var partes = N.paragrafos(t), caps = [], alvo = null, n = 0;
    partes.forEach(function (p) {
      if (!alvo || n > 20000) { alvo = document.createElement('div'); caps.push({ caminho: 't' + caps.length, no: alvo }); n = 0; }
      alvo.appendChild(h('p', { text: p })); alvo.appendChild(document.createTextNode('\n')); n += p.length;
    });
    if (!caps.length) caps.push({ caminho: 't0', no: h('div', {}, [h('p', { text: '(arquivo vazio)' })]) });
    L.usados = []; L.caps = caps; L.tamanhos = caps.map(function (c) { c.fixo = c.no; c.no = null; return pesoDe(c.fixo); }); L.sumario = caps.map(function (c, i) { return { titulo: 'Parte ' + (i + 1), caminho: c.caminho, frag: '', nivel: 0 }; });
  }
  function voltarDoLivro() {
    if (!U.painel.hidden) { fecharPainel(); empilhar(voltarDoLivro); return; }
    fecharLivro();
  }
  function fecharLivro() {
    if (!L) return;
    fecharImagem(); pararVoz(); fecharAchados(); desempilhar(voltarDoLivro); salvarJa(); guardarDias();
    (L.caps || []).forEach(soltarCap);
    if (L.obs) L.obs.disconnect();
    Array.prototype.forEach.call(U.palco.querySelectorAll('.lv-folha'), soltarPagina);
    if (L.tarefa) L.tarefa.destroy();
    sairDaTelaCheia(); raiz.classList.remove('folha-pdf', 'imerso');
    L = null; telaDeLeitura(); fecharPainel(); U.sel.hidden = true; limpar(U.palco);
    U.lei.hidden = true; U.bib.hidden = false; raiz.classList.remove('lendo');
    carregarEstante();
  }
  function salvar() { clearTimeout(gravaT); gravaT = setTimeout(salvarJa, 700); }
  function salvarJa() { clearTimeout(gravaT); if (L) gravar('livros', L.b).catch(function () { aviso('Não consegui guardar a posição (espaço cheio?).'); }); }

  function aplicarTema() {
    var escuro = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches;
    raiz.setAttribute('data-tema', pref.tema === 'auto' ? (escuro ? 'noite' : 'original') : pref.tema);
    raiz.style.setProperty('--lv-fonte', FONTES[pref.fonte] || FONTES.serifa);
    raiz.style.setProperty('--lv-tam', pref.tam + 'px');
    raiz.style.setProperty('--lv-linha', String(pref.linha));
    raiz.classList.toggle('justificado', !!pref.justificar);
    raiz.classList.toggle('pdf-original', !!pref.pdfCores);
    U.palco.style.filter = pref.brilho < 1 ? 'brightness(' + pref.brilho + ')' : '';
  }
  function redesenhar() {
    if (!L) return;
    U.sel.hidden = true;
    if (ehPdf()) return desenharPdf();
    if (!L.fluxo || !L.fluxo.firstChild) return;   // o primeiro capítulo ainda está chegando
    var off = L.b.pos && posCap() === L.cap ? L.b.pos.off || 0 : deslocamentoVisivel();
    montarCapitulo(L.cap, { off: off }).then(function () { if (V) destacarFala(); });
  }

  // ---------- EPUB na tela ----------
  function montarEpubNaTela() {
    var rolagem = pref.modo === 'rolagem';
    raiz.classList.remove('folha-pdf');
    L.fluxo = h('div', { class: 'lv-fluxo' });
    L.vista = h('div', { class: 'lv-vista' + (rolagem ? ' lv-rolagem' : '') }, [L.fluxo]);
    limpar(U.palco).appendChild(L.vista);
    ligarToques(L.vista);
    L.vista.addEventListener('scroll', function () {
      if (pref.modo !== 'rolagem') { if (L.vista.scrollLeft || L.vista.scrollTop) { L.vista.scrollLeft = 0; L.vista.scrollTop = 0; } return; }
      clearTimeout(L.rolaT); L.rolaT = setTimeout(anotarPosicao, 200);
    });
    L.fluxo.addEventListener('click', cliqueNoTexto);
    return montarCapitulo(Math.min(posCap(), L.caps.length - 1), { off: (L.b.pos && L.b.pos.off) || 0 });
  }
  function nosDeTexto(el) { var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), l = [], n; while ((n = w.nextNode())) l.push(n); return l; }
  function intervalo(el, ini, fim) {
    var nos = nosDeTexto(el), r = document.createRange(), p = 0, abriu = false;
    for (var i = 0; i < nos.length; i++) {
      var tam = nos[i].length;
      if (!abriu && ini < p + tam) { r.setStart(nos[i], Math.max(0, ini - p)); abriu = true; }
      if (abriu && fim <= p + tam) { r.setEnd(nos[i], Math.max(0, fim - p)); return r; }
      p += tam;
    }
    if (!abriu) return null;
    r.setEnd(nos[nos.length - 1], nos[nos.length - 1].length); return r;
  }
  function envolver(el, ini, fim, attrs) {
    var p = 0;
    nosDeTexto(el).forEach(function (n) {
      var tam = n.length, a = Math.max(0, ini - p), b = Math.min(tam, fim - p);
      p += tam;
      if (a >= b || !n.nodeValue.slice(a, b).trim()) return;
      var alvo = a ? n.splitText(a) : n;
      if (b - a < alvo.length) alvo.splitText(b - a);
      var m = h('mark', attrs);
      alvo.parentNode.insertBefore(m, alvo); m.appendChild(alvo);
    });
  }
  function medir() {
    var v = L.vista, f = L.fluxo, rolagem = pref.modo === 'rolagem';
    var margens = [16, 28, 56][pref.margem] || 28;
    if (rolagem) { f.style.cssText = 'max-width:' + [860, 720, 560][pref.margem] + 'px;padding:24px ' + margens + 'px 40vh'; return; }
    var W = v.clientWidth, H = v.clientHeight, duas = W >= 900 && W > H, vao = margens * 2;
    var larg = Math.max(200, Math.min(duas ? (W - vao * 3) / 2 : W - vao, [760, 640, 520][pref.margem]));
    var cols = duas ? 2 : 1, total = Math.floor(larg) * cols + vao * (cols - 1);
    var alt = Math.max(120, H - 28);
    f.style.cssText = 'width:' + total + 'px;height:' + alt + 'px;column-width:' + Math.floor(larg) + 'px;column-count:' + cols + ';column-gap:' + vao + 'px;left:' + Math.max(0, Math.floor((W - total) / 2)) + 'px;top:14px';
    f.style.setProperty('--lv-alt', alt + 'px');
    f.style.setProperty('--lv-larg', Math.floor(larg) + 'px');
    L.passo = total + vao; L.tela = W;
  }
  function montarCapitulo(i, onde) {
    var cap = L.caps[i]; if (!cap) return Promise.resolve();
    var meu = L, ficha = ++L.ficha;
    L.querCap = i;
    if (cap.falhou) { soltarCap(cap); cap.falhou = false; }
    if (cap.no) return exibirCapitulo(i, onde, ficha);
    return carregarCap(meu, i).then(function () { if (L === meu && ficha === meu.ficha) return exibirCapitulo(i, onde, ficha); });
  }
  function exibirCapitulo(i, onde, ficha) {
    var cap = L.caps[i];
    if (!cap.no) return montarCapitulo(i, onde);
    L.cap = i; U.sel.hidden = true;
    var f = limpar(L.fluxo);
    f.appendChild(cap.no.cloneNode(true));
    f.firstChild.className = 'lv-texto';
    L.fim = h('span', { class: 'lv-fim' }); f.appendChild(L.fim);
    (L.trad ? [] : L.b.grifos || []).forEach(function (g) {   // grifos valem no texto original
      var onde_ = null;
      if (L.texto) onde_ = g.pag === i + 1 ? N.acharTrecho(f.firstChild.textContent, g.texto, g.ini) : null;
      else if (g.cap === i) onde_ = g;
      if (onde_) envolver(f.firstChild, onde_.ini, onde_.fim, { class: 'lv-grifo ' + g.cor + (g.nota ? ' com-nota' : ''), 'data-g': g.id });
    });
    if (onde.achado && !L.trad) envolver(f.firstChild, onde.achado.ini, onde.achado.fim, { class: 'lv-achado' });
    medir();
    var imgs = Array.prototype.slice.call(f.querySelectorAll('img'));
    var prontas = Promise.race([Promise.all(imgs.map(function (im) { return im.complete ? null : new Promise(function (ok) { im.onload = im.onerror = ok; }); })), esperar(1500)]);
    var meu = L;
    function posicionar() {
      if (L !== meu || ficha !== L.ficha) return;
      var rolagem = pref.modo === 'rolagem';
      if (!rolagem) L.paginas = Math.max(1, Math.floor((L.fim.getBoundingClientRect().left - L.fluxo.getBoundingClientRect().left) / L.passo) + 1);
      var el = onde.frag ? f.querySelector('[data-lv-id="' + CSS.escape(onde.frag) + '"]') : null;
      if (onde.fim) irPagina(L.paginas - 1, false, true);
      else if (el) irRect(el.getBoundingClientRect());
      else if (onde.fracao !== undefined) { if (rolagem) L.vista.scrollTop = onde.fracao * (L.vista.scrollHeight - L.vista.clientHeight); irPagina(Math.round(onde.fracao * (L.paginas - 1)), false, true); }
      else if (onde.achado) irOff(onde.achado.ini);
      else if (onde.ancora) irOff(offDaAncora(onde.ancora));
      else irOff(onde.off || 0);
      // quem veio por posição exata continua nela, mesmo que a página comece um pouco antes
      anotarPosicao(onde.off);
    }
    posicionar();
    // o próximo capítulo já fica pronto, para a virada não esperar
    if ((meu.zip || meu.texto) && i + 1 < meu.caps.length) ocioso(function () { if (L === meu && meu.cap === i) carregarCap(meu, i + 1); });
    return prontas.then(posicionar);
  }
  function irRect(r) {
    if (pref.modo === 'rolagem') { L.vista.scrollTop += r.top - L.vista.getBoundingClientRect().top - 24; atualizarRodape(); return; }
    var x = r.left - L.fluxo.getBoundingClientRect().left;
    irPagina(Math.floor((x + 2) / L.passo), false, true);
  }
  function irOff(off) {
    if (!off) { if (pref.modo === 'rolagem') { L.vista.scrollTop = 0; atualizarRodape(); } else irPagina(0, false, true); return; }
    var r = intervalo(L.fluxo.firstChild, off, off + 1), rect = r && r.getClientRects()[0];
    if (rect) irRect(rect); else irPagina(0, false, true);
  }
  function irPagina(p, animar, semAnotar) {
    if (pref.modo === 'rolagem') { atualizarRodape(); return; }
    L.pagina = Math.min(L.paginas - 1, Math.max(0, p));
    L.fluxo.classList.toggle('anima', !!animar);
    // A translação é relativa: a leitura das posições usa a diferença entre retângulos, então não muda com ela.
    L.fluxo.style.transform = 'translateX(' + (-L.pagina * L.passo) + 'px)';
    if (!semAnotar) anotarPosicao();
  }
  // primeiro caractere visível na página atual
  function deslocamentoVisivel() {
    if (!L || !L.fluxo || !L.fluxo.firstChild) return 0;
    var rolagem = pref.modo === 'rolagem', v = L.vista.getBoundingClientRect(), f = L.fluxo.getBoundingClientRect();
    var esq = rolagem ? 0 : L.pagina * L.passo, topo = v.top + 4;
    function antes(rect) { return rolagem ? rect.bottom <= topo : rect.left - f.left < esq - 2; }
    var nos = nosDeTexto(L.fluxo.firstChild), p = 0, r = document.createRange();
    for (var i = 0; i < nos.length; i++) {
      var n = nos[i];
      if (n.nodeValue.trim()) {
        r.selectNodeContents(n);
        var rs = r.getClientRects();
        if (rs.length && !antes(rs[rs.length - 1])) {
          var a = 0, b = n.length - 1;
          while (a < b) {
            var m = (a + b) >> 1; r.setStart(n, m); r.setEnd(n, m + 1);
            var c = r.getClientRects()[0];
            if (c && antes(c)) a = m + 1; else b = m;
          }
          return p + a;
        }
      }
      p += n.length;
    }
    return 0;
  }
  function fracaoNoCapitulo() {
    if (pref.modo === 'rolagem') { var max = L.vista.scrollHeight - L.vista.clientHeight; return max > 0 ? L.vista.scrollTop / max : 1; }
    return L.paginas > 1 ? L.pagina / (L.paginas - 1) : 0;
  }
  function anotarPosicao(offFixo) {
    if (!L || ehPdf() || !L.fluxo) return;
    var off = typeof offFixo === 'number' ? offFixo : deslocamentoVisivel();
    var f = fracaoNoCapitulo();
    if (L.texto) { L.pag = L.cap + 1; L.b.pos = { pag: L.pag, off: off }; } else L.b.pos = { cap: L.cap, off: off };
    L.b.prog = N.andamento(L.tamanhos, L.cap, pref.modo === 'rolagem' ? f : L.pagina / L.paginas);
    atualizarRodape(); salvar();
  }
  function tituloDoCapitulo(i) {
    var idx = {}; L.caps.forEach(function (c, k) { idx[c.caminho] = k; });
    var t = '';
    (L.sumario || []).forEach(function (s) { if (idx[s.caminho] !== undefined && idx[s.caminho] <= i && s.titulo) t = s.titulo; });
    return t;
  }
  // entrada do sumário do PDF em que a tela está
  function secaoAtual() {
    var ult = paginasVisiveis().slice(-1)[0], achada = null;
    (L.sumario || []).forEach(function (s) { if (s.pag && s.pag <= ult && (!achada || s.pag >= achada.pag)) achada = s; });
    return achada;
  }
  // número impresso na folha, quando o PDF o informa e ele difere da ordem no arquivo (artigo que começa na p. 121, prefácio em romanos)
  function impressa(n) { var r = L && L.rotulos && L.rotulos[n - 1]; return r && r !== String(n) ? String(r) : ''; }
  function nomeDaPagina(n) { return impressa(n) || String(n); }
  function textoDoRotulo(ps) {
    var ordem = ps.join('–') + ' de ' + L.doc.numPages;
    return ps.some(impressa) ? 'Página ' + ps.map(nomeDaPagina).join('–') + ' (' + ordem + ')' : 'Página ' + ordem;
  }
  function marcasDaTela() {
    if (L.b.tipo === 'pdf') return (L.b.marcas || []).filter(function (m) { return paginasVisiveis().indexOf(m.pag) >= 0; });
    var ini = L.b.pos ? L.b.pos.off : 0;
    if (pref.modo === 'rolagem') return (L.b.marcas || []).filter(function (m) { return m.cap === L.cap && Math.abs(m.off - ini) < 400; });
    var p = L.pagina;
    return (L.b.marcas || []).filter(function (m) {
      if (m.cap !== L.cap) return false;
      var r = intervalo(L.fluxo.firstChild, m.off, m.off + 1), c = r && r.getClientRects()[0];
      return c ? Math.floor((c.left - L.fluxo.getBoundingClientRect().left + 2) / L.passo) === p : m.off === ini;
    });
  }
  function pintarZoom() {
    U.zoom.hidden = !(L && ehPdf() && L.doc);
    if (!U.zoom.hidden) U.zoomPct.textContent = Math.round(L.zoom * 100) + '%';
  }
  function atualizarRodape() {
    pintarZoom();
    if (!L) return;
    var pct = Math.round((L.b.prog || 0) * 100);
    U.barra.value = String(Math.round((L.b.prog || 0) * 1000));
    if (ehPdf()) {
      U.rotulo.textContent = textoDoRotulo(paginasVisiveis()) + ' · ' + pct + '%';
      var secao = secaoAtual();
      U.titulo.textContent = (secao && secao.titulo) || L.b.titulo;
    }
    else if (L.texto) {
      var falta = L.paginas - 1 - L.pagina;
      U.rotulo.textContent = 'Página ' + L.pag + ' de ' + L.doc.numPages + ' · ' + pct + '%' + (pref.modo !== 'rolagem' && falta > 0 ? ' · +' + falta + (falta === 1 ? ' tela' : ' telas') : '');
      U.titulo.textContent = tituloDoCapitulo(L.cap) || L.b.titulo;
    }
    else {
      var resta = L.paginas - 1 - L.pagina;
      U.rotulo.textContent = pct + '%' + (pref.modo === 'rolagem' ? '' : ' · ' + (resta > 0 ? 'faltam ' + resta + (resta === 1 ? ' página' : ' páginas') + ' no capítulo' : 'fim do capítulo'));
      var min = N.minutos((L.tamanhos[L.cap] || 0) * (1 - fracaoNoCapitulo()));
      if (min > 0 && resta > 0) U.rotulo.textContent += ' · ~' + min + ' min';
      var t = tituloDoCapitulo(L.cap); U.titulo.textContent = t || L.b.titulo;
    }
    var tem = marcasDaTela().length > 0;
    U.btMarca.classList.toggle('ativa', tem); U.btMarca.setAttribute('aria-pressed', String(tem));
  }
  function previaBarra() {
    if (!L) return;
    var f = U.barra.value / 1000;
    if (L.b.tipo === 'pdf') U.rotulo.textContent = textoDoRotulo([1 + Math.round(f * (L.doc.numPages - 1))]);
    else { var x = N.localizar(L.tamanhos, f); U.rotulo.textContent = Math.round(f * 100) + '% · ' + (tituloDoCapitulo(x.cap) || L.b.titulo); }
  }
  function irFracao(f) {
    if (!L) return;
    guardarSalto();
    if (L.b.tipo === 'pdf') return irPdf(1 + Math.round(f * (L.doc.numPages - 1)));
    var x = N.localizar(L.tamanhos, f);
    montarCapitulo(x.cap, { fracao: x.fracao });
  }
  function virar(d) {
    if (!L) return;
    U.sel.hidden = true;
    if (V && V.tocando) alternarVoz();
    if (ehPdf()) return virarPdf(d);
    if (pref.modo === 'rolagem') {
      var v = L.vista, fim = v.scrollTop + v.clientHeight >= v.scrollHeight - 4;
      if (d > 0 && fim) { if (L.cap < L.caps.length - 1) montarCapitulo(L.cap + 1, { off: 0 }); }
      else if (d < 0 && v.scrollTop <= 4) { if (L.cap > 0) montarCapitulo(L.cap - 1, { fim: false, fracao: 1 }); }
      else v.scrollBy({ top: d * (v.clientHeight - 60), behavior: 'smooth' });
      if (d > 0 && fim && L.cap === L.caps.length - 1) concluir();
      return;
    }
    var p = L.pagina + d;
    if (p >= L.paginas) { if (L.cap < L.caps.length - 1) montarCapitulo(L.cap + 1, { off: 0 }); else concluir(); return; }
    if (p < 0) { if (L.cap > 0) montarCapitulo(L.cap - 1, { fim: true }); return; }
    irPagina(p, true);
    if (L.cap === L.caps.length - 1 && L.pagina === L.paginas - 1) concluir();
  }
  function concluir() { L.b.prog = 1; L.b.estado = 'concluido'; atualizarRodape(); salvar(); }

  // ---------- saltos (notas de rodapé, sumário): botão para voltar ----------
  function guardarSalto() {
    if (!L) return;
    var de = L.b.tipo === 'pdf' ? { pag: L.pag, off: L.texto && L.b.pos ? L.b.pos.off : 0 } : { cap: L.cap, off: L.b.pos ? L.b.pos.off : 0 };
    L.saltos.push(de); if (L.saltos.length > 20) L.saltos.shift();
    U.retorno.textContent = '↩ Voltar para ' + (de.pag ? 'a página ' + nomeDaPagina(de.pag) : 'onde eu estava'); U.retorno.hidden = false;
  }
  function voltarDeSalto() {
    var de = L && L.saltos.pop(); if (!de) return;
    U.retorno.hidden = true;
    if (de.pag) irPdf(de.pag, { off: de.off || 0 }); else montarCapitulo(de.cap, { off: de.off });
  }
  function irAlvo(caminho, frag) {
    var i = L.caps.map(function (c) { return c.caminho; }).indexOf(caminho);
    if (i < 0) return;
    guardarSalto(); fecharPainel();
    montarCapitulo(i, frag ? { frag: frag } : { off: 0 });
  }

  // ---------- toques e teclas ----------
  var foto = null;
  function fecharImagem() { if (foto) { foto.remove(); foto = null; raiz.focus({ preventScroll: true }); } }
  function verImagem(img) {
    fecharImagem();
    var grande = h('img', { src: img.src, alt: img.alt || 'Imagem do livro', onclick: function (e) { e.stopPropagation(); foto.classList.toggle('cheia'); } });
    foto = h('div', { class: 'lv-foto', onclick: fecharImagem }, [grande, botIcone('fechar', 'Fechar a imagem', fecharImagem)]);
    raiz.appendChild(foto);
  }
  function irPara() {
    if (!L) return;
    var pdf = L.b.tipo === 'pdf', max = pdf ? L.doc.numPages : 100;
    var comImpressa = pdf && !!L.rotulos;
    var campo = h('input', { type: comImpressa ? 'text' : 'number', inputmode: comImpressa ? 'text' : 'numeric', min: pdf ? '1' : '0', max: String(max), class: 'lv-campo', value: String(pdf ? (comImpressa ? nomeDaPagina(L.pag) : L.pag) : Math.round((L.b.prog || 0) * 100)), 'aria-label': pdf ? 'Número da página' : 'Porcentagem do livro' });
    function ir() {
      // primeiro vale o número impresso; se não houver esse, a posição no arquivo
      var i = comImpressa ? L.rotulos.map(function (r) { return String(r).toLowerCase(); }).indexOf(campo.value.trim().toLowerCase()) : -1;
      var n = i >= 0 ? i + 1 : parseInt(campo.value, 10); if (isNaN(n)) return;
      n = Math.min(max, Math.max(pdf ? 1 : 0, n)); fecharPainel();
      if (pdf) { guardarSalto(); irPdf(n); } else irFracao(n / 100);
    }
    campo.addEventListener('keydown', function (e) { if (e.key === 'Enter') ir(); });
    abrirPainel(comImpressa ? 'Ir para a página (impressa ou do arquivo)' : pdf ? 'Ir para a página (1 a ' + max + ')' : 'Ir para (% do livro)', [campo, bot('Ir', ir, 'lv-forte'), pdf || L.texto ? null : h('p', { class: 'lv-nada', text: tempoQueFalta() })], 'lado');
    campo.focus(); campo.select();
  }
  // PDF em modo de página não tem o tamanho do texto: sem estimativa de minutos
  function minutosQueFaltam() {
    if (!L || !L.tamanhos || (L.b.tipo === 'pdf' && L.texto)) return null;
    var total = L.tamanhos.reduce(function (a, b) { return a + b; }, 0);
    return N.minutos(total * (1 - (L.b.prog || 0)));
  }
  function tempoQueFalta() {
    var m = minutosQueFaltam();
    if (m === null) {
      var paginas = L.doc ? L.doc.numPages - (L.pag || 1) : 0;
      return paginas > 0 ? 'Faltam ' + paginas + (paginas === 1 ? ' página.' : ' páginas.') : 'Você está no fim do arquivo.';
    }
    return m ? 'Faltam cerca de ' + (m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : m + ' min') + ' para terminar o livro.' : 'Menos de um minuto para o fim.';
  }
  function temSelecao() { var s = window.getSelection(); return !!s && !s.isCollapsed && String(s).trim().length > 0; }
  // tela cheia de verdade no celular: some a barra do Android e a página ocupa o espaço dos botões
  var cheia = false;
  function imersao(liga) {
    raiz.classList.toggle('imerso', liga);
    var d = document.documentElement;
    if (liga && toque() && ehPdf() && d.requestFullscreen && !document.fullscreenElement) {
      cheia = true; Promise.resolve(d.requestFullscreen({ navigationUI: 'hide' })).catch(function () { cheia = false; });
    } else if (!liga) sairDaTelaCheia();
  }
  function sairDaTelaCheia() { if (cheia && document.fullscreenElement) document.exitFullscreen().catch(function () { /* ok */ }); cheia = false; }
  // vira a folha do PDF de uma vez (deslizar o dedo), mesmo ampliada ou mais alta que a tela
  function passarPagina(d) {
    if (!L || !L.doc) return false;
    var v = paginasVisiveis(), n = d > 0 ? v[v.length - 1] + 1 : v[0] - 1;
    if (n < 1 || n > L.doc.numPages) return false;
    U.sel.hidden = true;
    if (V && V.tocando) alternarVoz();
    L.entra = d; irPdf(n);
    if (paginasVisiveis().indexOf(L.doc.numPages) >= 0) concluir();
    return true;
  }
  // a folha acompanha o dedo; ampliada, deslizar além da borda passa a página
  function ligarArrasto(el) {
    var ini = null;
    function solta(folhas) { if (folhas && folhas.style.transform) { folhas.style.transition = 'transform .18s ease'; folhas.style.transform = ''; } }
    el.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) { if (ini) solta(ini.folhas); ini = null; return; }
      if (!ehPdf() || pref.pdfModo !== 'paginas') return;
      var t = e.touches[0], sobra = el.scrollWidth - el.clientWidth;
      ini = { x: t.clientX, y: t.clientY, dx: 0, dy: 0, eixo: '', ampliado: L.zoom > 1, esq: el.scrollLeft <= 2, dir: el.scrollLeft >= sobra - 2, folhas: el.querySelector('.lv-folhas') };
      if (ini.folhas) ini.folhas.style.transition = '';
    }, { passive: true });
    el.addEventListener('touchmove', function (e) {
      if (!ini || e.touches.length !== 1) return;
      ini.dx = e.touches[0].clientX - ini.x; ini.dy = e.touches[0].clientY - ini.y;
      if (!ini.eixo && Math.max(Math.abs(ini.dx), Math.abs(ini.dy)) > 10) ini.eixo = Math.abs(ini.dx) > Math.abs(ini.dy) * 1.5 ? 'x' : 'y';
      if (ini.eixo !== 'x' || ini.ampliado || !ini.folhas || temSelecao()) return;
      var v = paginasVisiveis(), ponta = ini.dx < 0 ? v[v.length - 1] >= L.doc.numPages : v[0] <= 1;
      ini.folhas.style.transform = 'translateX(' + Math.round(ponta ? ini.dx / 4 : ini.dx) + 'px)';
    }, { passive: true });
    function fim(e) {
      var g = ini; ini = null;
      if (!g || !L) return;
      if (e.type === 'touchend' && g.ampliado && !pincando && !temSelecao() && g.eixo === 'x' && Math.abs(g.dx) > 60 && (g.dx < 0 ? g.dir : g.esq)) passarPagina(g.dx < 0 ? 1 : -1);
      else if (!L.entra) solta(g.folhas);
    }
    el.addEventListener('touchend', fim, { passive: true }); el.addEventListener('touchcancel', fim, { passive: true });
  }
  function ligarToques(el) {
    var x0 = 0, y0 = 0, t0 = 0, ultimoToque = 0, esperaToque = 0;
    el.addEventListener('pointerdown', function (e) { x0 = e.clientX; y0 = e.clientY; t0 = Date.now(); });
    el.addEventListener('pointerup', function (e) {
      if (e.button > 0 || e.target.closest('a,button,mark.lv-grifo') || temSelecao() || pincando) return;
      var dx = e.clientX - x0, dy = e.clientY - y0, pag = L && (ehPdf() ? pref.pdfModo : pref.modo) === 'paginas';
      var ampliado = ehPdf() && L.zoom > 1;
      if (pag && !ampliado && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) return ehPdf() ? passarPagina(dx < 0 ? 1 : -1) : virar(dx < 0 ? 1 : -1);
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8 || Date.now() - t0 > 500) return;
      var r = el.getBoundingClientRect(), rel = (e.clientX - r.left) / r.width;
      if (e.target.tagName === 'IMG') return;   // o clique abre a imagem
      if (ehPdf() && (ampliado || (rel >= 0.22 && rel <= 0.78))) {
        var duplo = Date.now() - ultimoToque < 300; ultimoToque = duplo ? 0 : Date.now();
        var dedo = e.pointerType === 'touch';
        clearTimeout(esperaToque);
        if (duplo) { if (!dedo) raiz.classList.toggle('imerso'); return zoomPdf(L.zoom > 1 ? 1 / L.zoom : 2 / L.zoom, e.clientX, e.clientY); }
        // no dedo, espera para ver se é toque duplo: assim a tela não pisca ao ampliar
        if (dedo) { var dono = L; esperaToque = setTimeout(function () { if (L === dono) imersao(!raiz.classList.contains('imerso')); }, 300); return; }
      }
      if (pag && !ampliado && rel < 0.22) virar(-1); else if (pag && !ampliado && rel > 0.78) virar(1);
      else { imersao(!raiz.classList.contains('imerso')); }
    });
    var roda = 0;
    el.addEventListener('wheel', function (e) {
      if (ehPdf() && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        if (Date.now() - roda > 200) { roda = Date.now(); zoomPdf(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY); }
        return;
      }
      if (el.scrollHeight > el.clientHeight + 8) return;
      if (!L || (ehPdf() ? pref.pdfModo === 'rolagem' || L.zoom > 1 : pref.modo === 'rolagem') || e.ctrlKey) return;
      e.preventDefault();
      if (Date.now() - roda < 350) return;
      var d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(d) > 20) { roda = Date.now(); virar(d > 0 ? 1 : -1); }
    }, { passive: false });
  }
  function teclas(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      if (foto) fecharImagem(); else if (!U.sel.hidden) U.sel.hidden = true; else if (!U.painel.hidden) fecharPainel(); else if (L) fecharLivro(); else mostrar(false);
      return;
    }
    if (!L || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    var k = e.key;
    if (ehPdf() && !(e.ctrlKey || e.metaKey || e.altKey) && L.vista && /^Arrow/.test(k)) {
      var v = L.vista, lado = k === 'ArrowLeft' ? -1 : k === 'ArrowRight' ? 1 : 0, vert = k === 'ArrowUp' ? -1 : k === 'ArrowDown' ? 1 : 0;
      var sobraX = lado > 0 ? v.scrollWidth - v.clientWidth - v.scrollLeft : lado < 0 ? v.scrollLeft : 0;
      var sobraY = vert > 0 ? v.scrollHeight - v.clientHeight - v.scrollTop : vert < 0 ? v.scrollTop : 0;
      if (sobraX > 2 || sobraY > 2) { e.preventDefault(); v.scrollBy({ left: lado * 80, top: vert * 80 }); return; }
      if (vert) { e.preventDefault(); if (pref.pdfModo === 'paginas') virar(vert); return; }
    }
    if (k === 'ArrowRight' || k === 'PageDown' || (k === ' ' && !e.shiftKey && e.target.tagName !== 'BUTTON')) { e.preventDefault(); virar(1); }
    else if (k === 'ArrowLeft' || k === 'PageUp' || (k === ' ' && e.shiftKey)) { e.preventDefault(); virar(-1); }
    else if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'f') { e.preventDefault(); painelBusca(); }
    else if (e.ctrlKey || e.metaKey || e.altKey) return;
    else if (k === 'Home' || k === 'End') { e.preventDefault(); irFracao(k === 'End' ? 1 : 0); }
    else if (ehPdf() && k.toLowerCase() === 'r') { e.preventDefault(); girar(); }
    else if (ehPdf() && (k === '+' || k === '=' || k === '-' || k === '0')) { e.preventDefault(); zoomPdf(k === '0' ? 1 / L.zoom : k === '-' ? 1 / 1.25 : 1.25); }
  }
  function cliqueNoTexto(e) {
    var o = e.target.closest('button[data-ocr]');
    if (o) return reconhecerPagina(+o.getAttribute('data-ocr'), o);
    if (e.target.closest('button[data-original]')) return alternarTexto();
    if (e.target.closest('button[data-retraduzir]')) { motorP = null; return montarCapitulo(L.cap, { off: 0 }); }
    var a = e.target.closest('a[data-lv-ir]');
    if (!a && e.target.tagName === 'IMG' && !temSelecao()) return verImagem(e.target);
    if (a) { e.preventDefault(); var p = a.getAttribute('data-lv-ir'), i = p.indexOf('#'), cam = p.slice(0, i), frag = p.slice(i + 1); if (!mostrarNota(a.textContent, cam, frag)) irAlvo(cam, frag); return; }
    var m = e.target.closest('mark.lv-grifo');
    if (m && !temSelecao()) menuDoGrifo(m.getAttribute('data-g'), m.getBoundingClientRect());
  }

  // ---------- grifos ----------
  var pendente = null;
  function novoId() { return 'g' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36); }
  function lerSelecao() {
    var s = window.getSelection();
    if (!s || s.isCollapsed || !s.rangeCount) return null;
    var r = s.getRangeAt(0), texto = String(s).replace(/\s+/g, ' ').trim();
    if (!texto || !U.palco.contains(r.commonAncestorContainer)) return null;
    var rect = r.getBoundingClientRect();
    if (ehPdf()) {
      // uma parte por página tocada pela seleção
      var partes = [];
      Array.prototype.forEach.call(L.vista.querySelectorAll('.lv-folha'), function (folhaEl) {
        var camada = folhaEl.querySelector('.textLayer'), base = folhaEl.querySelector('.lv-miolo');
        if (!camada || !base || !r.intersectsNode(camada)) return;
        var trecho = r.cloneRange();
        if (!camada.contains(trecho.startContainer)) trecho.setStart(camada, 0);
        if (!camada.contains(trecho.endContainer)) trecho.setEnd(camada, camada.childNodes.length);
        var pedaco = trecho.cloneContents();
        Array.prototype.forEach.call(pedaco.querySelectorAll('br'), function (br) { br.replaceWith(' '); });
        var dito = pedaco.textContent.replace(/\s+/g, ' ').trim(), bx = base.getBoundingClientRect();
        var rects = Array.prototype.map.call(trecho.getClientRects(), function (c) { return [(c.left - bx.left) / bx.width, (c.top - bx.top) / bx.height, c.width / bx.width, c.height / bx.height]; })
          .filter(function (c) { var deitado = L.giro % 180; return c[deitado ? 3 : 2] > 0.002 && c[deitado ? 3 : 2] < 0.98 && c[deitado ? 2 : 3] < 0.1 && c[1] >= 0 && c[1] < 1; })
          .map(function (c) { return N.girarRet(c, -L.giro); });
        rects = N.juntarRets(rects);
        var n = +folhaEl.getAttribute('data-p');
        if (dito && rects.length) partes.push({ pag: n, impressa: impressa(n), rects: rects, texto: dito });
      });
      if (!partes.length) return null;
      var dados = Object.assign({}, partes[0]);
      if (partes.length > 1) { dados.partes = partes; dados.texto = partes.map(function (p) { return p.texto; }).join(' '); }
      return { dados: dados, rect: rect };
    }
    var el = L.fluxo.firstChild;
    if (!el || !el.contains(r.commonAncestorContainer)) return null;
    var pre = document.createRange(); pre.selectNodeContents(el); pre.setEnd(r.startContainer, r.startOffset);
    var ini = pre.toString().length, fim = ini + r.toString().length;
    if (L.texto) return { dados: { pag: L.cap + 1, rects: [], ini: ini, texto: texto }, rect: rect };
    return { dados: { cap: L.cap, ini: ini, fim: fim, texto: texto, cap_titulo: tituloDoCapitulo(L.cap) }, rect: rect };
  }
  function menuDaSelecao() {
    if (!L || !U.painel.hidden) return;
    var s = lerSelecao();
    if (!s) { U.enviada = ''; if (pendente) { U.sel.hidden = true; pendente = null; } return; }
    pendente = s.dados;
    montarMenu(s.rect, null);
    // uma palavra só, marcada agora: já vai para o mascote (frases vão pelo botão, para não atrapalhar o grifo)
    var t = s.dados.texto;
    if (U.mascote && t !== U.enviada && /^[^\s\d@]{2,40}$/.test(t)) { U.enviada = t; U.mascote.palavra(t, true); }
  }
  function menuDoGrifo(id, rect) {
    var g = (L.b.grifos || []).filter(function (x) { return x.id === id; })[0];
    if (g) { pendente = null; montarMenu(rect, g); }
  }
  function montarMenu(rect, g) {
    var alvo = g || pendente;
    limpar(U.sel);
    // primeiro botão do menu, também na tradução
    if (U.mascote && alvo.texto.length <= 80 && alvo.texto.trim().split(/\s+/).length <= 8) U.sel.appendChild(bot('Enviar ao mascote', function () { U.sel.hidden = true; var q = alvo.texto; window.getSelection().removeAllRanges(); U.mascote.palavra(q, false); }, 'lv-forte'));
    if (L.trad) {   // grifos valem no original; na tradução, só copiar
      U.sel.appendChild(bot('Copiar', function () { if (navigator.clipboard) navigator.clipboard.writeText(alvo.texto).then(function () { aviso('Copiado.'); }, function () { aviso('O navegador não deixou copiar.'); }); U.sel.hidden = true; }));
      return posicionarMenu(rect);
    }
    CORES.forEach(function (c) {
      U.sel.appendChild(h('button', { type: 'button', class: 'lv-cor ' + c, title: c === 'sublinhado' ? 'Sublinhar' : 'Grifar de ' + c, 'aria-label': c === 'sublinhado' ? 'Sublinhar' : 'Grifar de ' + c, 'aria-pressed': String(!!g && g.cor === c), onclick: function () { grifar(alvo, c, !!g); } }, c === 'sublinhado' ? ['S'] : []));
    });
    U.sel.appendChild(bot(g && g.nota ? 'Ver nota' : 'Nota', function () { var x = g || grifar(alvo, 'amarelo', false); painelNota(x); }));
    U.sel.appendChild(bot('Copiar', function () { if (navigator.clipboard) navigator.clipboard.writeText(alvo.texto).then(function () { aviso('Copiado.'); }, function () { aviso('O navegador não deixou copiar.'); }); U.sel.hidden = true; }));
    U.sel.appendChild(bot('Citar', function () {
      var onde = alvo.pag ? 'p. ' + nomeDaPagina(alvo.pag) + (alvo.partes ? '–' + nomeDaPagina(alvo.partes[alvo.partes.length - 1].pag) : '') : (alvo.cap_titulo || ''), fonte = [L.b.autor, L.b.titulo, onde].filter(Boolean).join(', ');
      if (navigator.clipboard) navigator.clipboard.writeText('“' + alvo.texto + '” (' + fonte + ')').then(function () { aviso('Trecho copiado com a fonte.'); }, function () { aviso('O navegador não deixou copiar.'); });
      U.sel.hidden = true;
    }));
    U.sel.appendChild(bot('Procurar', function () { painelBusca(alvo.texto.slice(0, 60)); }));
    // só um termo curto vai para a internet; trecho longo continua em "Perguntar ao Paulus"
    if (U.mascote && alvo.texto.length <= 80 && alvo.texto.trim().split(/\s+/).length <= 8) U.sel.appendChild(bot('Pesquisar na internet', function () { U.sel.hidden = true; var q = alvo.texto; window.getSelection().removeAllRanges(); U.mascote.pesquisar(q); }));
    U.sel.appendChild(bot('Perguntar ao Paulus', function () { perguntar(alvo.texto); }));
    if (!ehPdf() && alvo.ini !== undefined && window.speechSynthesis) U.sel.appendChild(bot('Ouvir daqui', function () { U.sel.hidden = true; window.getSelection().removeAllRanges(); iniciarVoz(alvo.ini); }));
    if (g) U.sel.appendChild(bot('Remover', function () { var juntos = mesmoGrifo(g); L.b.grifos = L.b.grifos.filter(function (x) { return juntos.indexOf(x) < 0; }); U.sel.hidden = true; repintarGrifos(); notasMudaram(); }, 'lv-perigo'));
    U.sel.appendChild(bot('Traduzir', function () { traduzirTrecho(alvo.texto); }));
    posicionarMenu(rect);
  }
  function posicionarMenu(rect) {
    U.sel.hidden = false;
    var lw = raiz.clientWidth, sw = U.sel.offsetWidth, sh = U.sel.offsetHeight;
    // no toque, o menu do próprio aparelho costuma ficar em cima da seleção: este vai para baixo
    var toque = window.matchMedia && matchMedia('(pointer:coarse)').matches;
    var y = toque ? rect.bottom + 34 : rect.top - sh - 10;
    if (y < 8 || y + sh > raiz.clientHeight - 8) y = toque ? rect.top - sh - 10 : rect.bottom + 12;
    y = Math.max(8, Math.min(raiz.clientHeight - sh - 8, y));
    U.sel.style.left = Math.max(8, Math.min(lw - sw - 8, rect.left + rect.width / 2 - sw / 2)) + 'px';
    U.sel.style.top = y + 'px';
  }
  // as partes de um grifo que passa de uma página para outra mudam de cor e saem juntas
  function mesmoGrifo(g) { return g.grupo ? (L.b.grifos || []).filter(function (x) { return x.grupo === g.grupo; }) : [g]; }
  function grifar(dados, cor, existente) {
    var g = dados;
    if (existente) mesmoGrifo(g).forEach(function (x) { x.cor = cor; });
    else {
      var grupo = dados.partes ? novoId() : '';
      var novos = (dados.partes || [dados]).map(function (d) { var x = Object.assign({ id: novoId(), cor: cor, nota: '', quando: Date.now() }, d); delete x.partes; if (grupo) x.grupo = grupo; return x; });
      L.b.grifos = (L.b.grifos || []).concat(novos); g = novos[0];
    }
    pendente = null; U.sel.hidden = true;
    window.getSelection().removeAllRanges();
    repintarGrifos(); salvarJa(); notasMudaram();
    return g;
  }
  function repintarGrifos() {
    if (ehPdf()) return Array.prototype.forEach.call(U.palco.querySelectorAll('.lv-folha[data-pronta]'), function (el) { pintarGrifosPdf(el); marcarGrifosNaCamada(el); });
    var off = L.b.pos ? L.b.pos.off : 0, y = L.vista.scrollTop;
    montarCapitulo(L.cap, { off: off });
    if (pref.modo === 'rolagem') L.vista.scrollTop = y;
  }
  function painelNota(g) {
    U.sel.hidden = true;
    var campo = h('textarea', { class: 'lv-campo', rows: '6', placeholder: 'Escreva sua nota', 'aria-label': 'Nota' });
    campo.value = g.nota || '';
    abrirPainel('Nota', [h('blockquote', { class: 'lv-trecho ' + g.cor, text: g.texto }), campo, bot('Salvar nota', function () { g.nota = campo.value.trim(); fecharPainel(); repintarGrifos(); salvarJa(); notasMudaram(); }, 'lv-forte')]);
    campo.focus();
  }

  // ---------- marcadores ----------
  function alternarMarca() {
    if (!L) return;
    var tem = marcasDaTela();
    if (tem.length) L.b.marcas = L.b.marcas.filter(function (m) { return tem.indexOf(m) < 0; });
    else if (L.b.tipo === 'pdf') (L.b.marcas = L.b.marcas || []).push({ pag: L.pag, quando: Date.now() });
    else {
      var off = L.b.pos ? L.b.pos.off : 0;
      (L.b.marcas = L.b.marcas || []).push({ cap: L.cap, off: off, quando: Date.now(), titulo: tituloDoCapitulo(L.cap), trecho: L.fluxo.firstChild.textContent.slice(off, off + 90).replace(/\s+/g, ' ').trim() });
    }
    salvarJa(); atualizarRodape();
  }

  // ---------- painéis do livro ----------
  function item(titulo, sub, fn, cls) { return h('button', { type: 'button', class: 'lv-item ' + (cls || ''), onclick: fn }, [h('span', { text: titulo }), sub ? h('small', { text: sub }) : null]); }
  function painelIndice(aba) {
    if (!L) return;
    aba = aba || 'sumario';
    var abas = h('div', { class: 'lv-linha' }, [['sumario', 'Sumário'], ['marcas', 'Marcadores'], ['grifos', 'Grifos e notas']].concat(L.b.tipo === 'pdf' ? [['miniaturas', 'Miniaturas']] : []).map(function (a) {
      return h('button', { type: 'button', class: 'lv-chip', 'aria-pressed': String(a[0] === aba), text: a[1], onclick: function () { painelIndice(a[0]); } });
    }));
    var corpo = h('div', { class: 'lv-lista' });
    abrirPainel(L.b.titulo, [abas, corpo], 'lado');
    function nada(t) { corpo.appendChild(h('p', { class: 'lv-nada', text: t })); }
    function irMarca(m) { guardarSalto(); fecharPainel(); if (m.pag) irPdf(m.pag, m.ini !== undefined && L.texto ? { off: m.ini } : null); else montarCapitulo(m.cap, { off: m.off !== undefined ? m.off : m.ini }); }
    if (aba === 'sumario') {
      if (!(L.sumario || []).length) {
        if (E && L.b.tipo === 'pdf') return sumarioPelosTitulos(corpo);
        return nada('Este arquivo não tem sumário. Use a busca.');
      }
      var aqui = L.b.tipo === 'pdf' ? secaoAtual() : null, atual = null;
      L.sumario.forEach(function (s) {
        var b = item(s.titulo, s.pag ? nomeDaPagina(s.pag) : '', function () { if (L.b.tipo === 'pdf') { if (s.pag) { guardarSalto(); fecharPainel(); irPdf(s.pag); } } else irAlvo(s.caminho, s.frag); });
        b.style.paddingLeft = (12 + Math.min(s.nivel, 4) * 16) + 'px'; corpo.appendChild(b);
        if (s === aqui) { atual = b; b.setAttribute('aria-current', 'location'); }
      });
      if (atual) atual.scrollIntoView({ block: 'center' });
    } else if (aba === 'marcas') {
      var ms = (L.b.marcas || []).slice().sort(function (a, b) { return (a.pag || a.cap) - (b.pag || b.cap) || (a.off || 0) - (b.off || 0); });
      if (!ms.length) return nada('Toque na fita, no alto, para marcar uma página.');
      ms.forEach(function (m) { corpo.appendChild(item(m.pag ? 'Página ' + nomeDaPagina(m.pag) : (m.titulo || 'Capítulo ' + (m.cap + 1)), m.trecho || new Date(m.quando).toLocaleDateString('pt-BR'), function () { irMarca(m); })); });
    } else if (aba === 'grifos') {
      var gs = (L.b.grifos || []).slice().sort(function (a, b) { return (a.pag || a.cap) - (b.pag || b.cap) || (a.ini || 0) - (b.ini || 0); });
      if (!gs.length) return nada('Selecione um trecho do texto para grifar ou anotar.');
      if (A && L.b.tipo === 'pdf') corpo.appendChild(bot('Salvar no PDF do computador', function () { painelSalvarPdf(L.b); }, 'lv-forte'));
      corpo.appendChild(bot('Baixar grifos e notas (.md)', function () { exportarNotas(L.b); }));
      gs.forEach(function (g) { corpo.appendChild(item(g.texto.slice(0, 180), rotuloGrifo(L.b, g) + (g.nota ? ' · Nota: ' + g.nota : ''), function () { irMarca(g); }, 'lv-trecho ' + g.cor)); });
    } else miniaturas(corpo);
  }
  // PDF sem sumário (artigo, apostila, documento de escritório): monta a lista com os títulos achados no texto
  function sumarioPelosTitulos(corpo) {
    var meu = L, status = corpo.appendChild(h('p', { class: 'lv-nada', role: 'status', text: 'Procurando os títulos no texto…' }));
    function vivo() { return L === meu && corpo.isConnected; }
    coletarTexto(function (i, total) { if (vivo()) status.textContent = 'Procurando os títulos no texto… página ' + i + ' de ' + total; }).then(function (unidades) {
      if (!vivo()) return;
      // sem título nenhum, a lista viria como "Páginas 1 a 10": isso as miniaturas já fazem melhor
      var caps = E.capitulos(unidades, []).filter(function (c) { return !/^Páginas \d+ a \d+$/.test(c.titulo); });
      if (!caps.length) { status.textContent = 'Este arquivo não tem sumário nem títulos que eu reconheça. Use as miniaturas ou a busca.'; return; }
      status.textContent = 'O arquivo não traz sumário: estes são os títulos achados no texto.';
      var atual = null;
      caps.forEach(function (c) {
        var bloco = unidades[c.ini.u].blocos[c.ini.b];
        var b = item(c.titulo, nomeDaPagina(c.ini.u + 1), function () { irParaTrecho(c.ini.u, bloco ? bloco.t : ''); });
        if (c.ini.u < meu.pag) atual = b;
        corpo.appendChild(b);
      });
      if (atual) { atual.setAttribute('aria-current', 'location'); atual.scrollIntoView({ block: 'center' }); }
    }, function () { if (vivo()) status.textContent = 'Não consegui ler o texto deste arquivo.'; });
  }
  function irAchado(lista, i) {
    L.achados = { lista: lista, i: (i + lista.length) % lista.length };
    lista[L.achados.i]();
    U.achTexto.textContent = 'Resultado ' + (L.achados.i + 1) + ' de ' + lista.length; U.ach.hidden = false;
  }
  function passarAchado(d) { if (L && L.achados) irAchado(L.achados.lista, L.achados.i + d); }
  function fecharAchados() {
    U.ach.hidden = true; if (!L) return;
    L.achados = null; L.realce = '';
    Array.prototype.forEach.call(U.palco.querySelectorAll('mark.lv-achado'), function (m) { var p = m.parentNode; while (m.firstChild) p.insertBefore(m.firstChild, m); p.removeChild(m); });
  }
  function irOcorrencia(termo, n, k) {
    L.realce = termo; L.realcePag = n; L.realceK = k; L.mostrarAchado = true;
    desfazerMarcas(U.palco, '.textLayer mark.lv-achado');
    var el = U.palco.querySelector('.lv-vista:not(.lv-preparando) .lv-folha[data-p="' + n + '"]');
    // página já desenhada: só troca o destaque, sem redesenhar
    if (el && el.camadaPronta) { L.pag = n; realcar(el.camadaPronta, n); marcarPaginaPdf(); } else irPdf(n);
  }
  function realcar(camada, n) {
    if (!L.realce || L.realcePag !== n) return;
    marcarNaCamada(camada, L.realce, 'lv-achado');
    var daVez = camada.querySelectorAll('mark.lv-achado[data-k="' + (L.realceK || 0) + '"]');
    Array.prototype.forEach.call(daVez, function (m) { m.classList.add('lv-aqui'); });
    if (daVez[0] && L.mostrarAchado) { L.mostrarAchado = false; daVez[0].scrollIntoView({ block: 'center', inline: 'nearest' }); }
  }
  function textoDoCapitulo(i) {
    L.textosCap = L.textosCap || {};
    if (L.textosCap[i] !== undefined) return Promise.resolve(L.textosCap[i]);
    var meu = L;
    return corpoDoCap(meu, i).then(function (no) {
      var w = document.createTreeWalker(no, NodeFilter.SHOW_TEXT), t, pos = 0, antes = null, cortes = [];
      while ((t = w.nextNode())) {
        var bloco = t.parentElement && t.parentElement.closest('p,div,li,h1,h2,h3,h4,h5,h6,td,th,blockquote,figcaption,dt,dd,pre,section');
        if (pos && bloco !== antes) cortes.push(pos);
        antes = bloco; pos += t.length;
      }
      (meu.cortesCap = meu.cortesCap || {})[i] = cortes;
      return (meu.textosCap[i] = no.textContent);
    });
  }
  function painelBusca(inicial) {
    if (!L) return;
    var campo = h('input', { type: 'search', class: 'lv-campo', placeholder: 'Palavra ou frase', 'aria-label': 'Procurar no livro' });
    var res = h('div', { class: 'lv-lista' });
    var vez = 0, procurado = null, irAoPrimeiro = false;
    function procurar() {
      var t = campo.value, minha = ++vez, meu = L; limpar(res); procurado = t;
      if (t.trim().length < 2) return;
      // todas as ocorrências entram na navegação; a lista abre aos poucos, para chegar até o fim do livro
      var total = 0, lugares = 0, linhas = 0, limite = 200, achados = [], espera = [];
      var conta = h('p', { class: 'lv-nada lv-conta', role: 'status', hidden: true });
      var mais = h('button', { type: 'button', class: 'lv-item lv-mais', text: 'Mostrar mais resultados', hidden: true, onclick: function () { limite += 200; encher(); } });
      res.appendChild(conta);
      function encher() {
        while (espera.length && linhas < limite) { res.insertBefore(espera.shift()(), mais.parentNode === res ? mais : null); linhas++; }
        mais.hidden = !espera.length;
      }
      function mostrarAchados(lista, rotulo, fn) {
        if (!lista.length) return;
        var itens = lista.map(function (a, k) {
          a.k = k;
          var i = achados.push(function () { fn(a); }) - 1;
          return function () { return h('button', { type: 'button', class: 'lv-item', onclick: function () { guardarSalto(); fecharPainel(); irAchado(achados, i); } }, [h('span', {}, [a.antes, h('mark', { text: a.achado }), a.depois]), h('small', { text: rotulo })]); };
        });
        total += itens.length; lugares++;
        // de cada página ou capítulo, 5 à vista; o resto abre no botão
        var resto = itens.splice(5);
        if (resto.length) itens.push(function () {
          var b = h('button', { type: 'button', class: 'lv-item lv-mais', text: 'Ver mais ' + resto.length + ' (' + rotulo + ')', onclick: function () {
            resto.forEach(function (f) { res.insertBefore(f(), b); }); b.remove();
          } });
          return b;
        });
        espera = espera.concat(itens); encher();
        conta.textContent = total + (total === 1 ? ' resultado' : ' resultados'); conta.hidden = false;
        if (irAoPrimeiro) abrirPrimeiro();
      }
      function fim() {
        if (!total) return res.appendChild(h('p', { class: 'lv-nada', text: L.b.tipo === 'pdf' && !L.texto ? 'Nada encontrado. Em PDF escaneado, abra as Ferramentas de estudo e toque em Reconhecer o texto.' : 'Nada encontrado.' }));
        conta.textContent += ' em ' + lugares + ' ' + (pdf || L.texto ? (lugares === 1 ? 'página' : 'páginas') : (lugares === 1 ? 'parte' : 'partes'));
      }
      var pdf = ehPdf(), ultima = pdf ? L.doc.numPages : L.caps.length;
      var p = 1;
      var andando = h('p', { class: 'lv-nada', text: 'Procurando…' }); res.appendChild(andando); res.appendChild(mais);
      (function proxima() {
        if (minha !== vez || L !== meu) return;
        if (p > ultima || total >= 5000) { andando.remove(); return fim(); }
        var n = p++;
        (pdf ? textoDaPagina(n) : textoDoCapitulo(n - 1)).then(function (txt) {
          if (minha !== vez || L !== meu) return;
          if (pdf) mostrarAchados(N.buscar(txt, t, 1000), 'Página ' + nomeDaPagina(n), function (a) { irOcorrencia(t, n, a.k); });
          else mostrarAchados(N.buscar(txt, t, 1000, L.cortesCap && L.cortesCap[n - 1]), tituloDoCapitulo(n - 1) || (L.texto ? 'Página ' : 'Parte ') + n, function (a) { montarCapitulo(n - 1, { achado: a }); });
          andando.textContent = 'Procurando… ' + (pdf || L.texto ? 'página ' : 'parte ') + n + ' de ' + ultima;
          if (n % 8) proxima(); else setTimeout(proxima, 0);
        }, function () { setTimeout(proxima, 0); });
      })();
    }
    var tempo = 0;
    function abrirPrimeiro() { var b = res.querySelector('button.lv-item:not(.lv-mais)'); irAoPrimeiro = false; if (b) b.click(); }
    campo.addEventListener('input', function () { irAoPrimeiro = false; clearTimeout(tempo); tempo = setTimeout(procurar, 300); });
    // Enter vai direto ao primeiro resultado, mesmo que a procura ainda esteja começando
    campo.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault(); clearTimeout(tempo);
      if (campo.value === procurado && res.querySelector('button.lv-item:not(.lv-mais)')) return abrirPrimeiro();
      irAoPrimeiro = true;
      if (campo.value !== procurado) procurar();
    });
    abrirPainel('Procurar no livro', [campo, res], 'lado');
    if (typeof inicial === 'string') { campo.value = inicial; procurar(); }
    campo.focus();
  }
  function painelAjustes() {
    if (!L) return;
    if (!U.painel.hidden && U.painel.classList.contains('ajustes')) return fecharPainel();
    var pdf = ehPdf();
    function grupo(rotulo, opcoes, atual, fn) {
      return h('div', { class: 'lv-grupo' }, [h('span', { class: 'lv-grot', text: rotulo }), h('div', { class: 'lv-linha' }, opcoes.map(function (o) {
        return h('button', { type: 'button', class: 'lv-chip', 'aria-pressed': String(atual === o[0]), text: o[1], onclick: function () { fn(o[0]); guardarPref(); aplicarTema(); aplicar(); } });
      }))]);
    }
    var mudouModo = false;
    function aplicar() {
      var m = mudouModo; mudouModo = false;
      if (pdf && !L.ancora) L.ancora = ancorar();
      U.painel.hidden = true; painelAjustes();
      if (pdf) return desenharPdf();
      if (m) montarEpubNaTela(); else redesenhar();
    }
    var temas = h('div', { class: 'lv-temas' }, Object.keys(TEMAS).map(function (t) {
      return h('button', { type: 'button', class: 'lv-tema t-' + t, 'aria-pressed': String(pref.tema === t), onclick: function () { pref.tema = t; guardarPref(); aplicarTema(); aplicar(); } }, [h('strong', { text: 'Aa' }), h('span', { text: TEMAS[t] })]);
    }));
    var filhos = [temas];
    grupoTraducao(filhos);
    if (L.b.tipo === 'pdf') filhos.push(h('div', { class: 'lv-grupo' }, [h('span', { class: 'lv-grot', text: 'PDF' }), h('div', { class: 'lv-linha' }, [[false, 'Página original'], [true, 'Texto ajustável']].map(function (o) {
      return h('button', { type: 'button', class: 'lv-chip', 'aria-pressed': String(!!L.texto === o[0]), text: o[1], onclick: function () { if (!!L.texto !== o[0]) alternarTexto(); painelAjustes(); } });
    }))]));
    if (pdf) {
      filhos.push(grupo('Exibição', [['paginas', 'Página a página'], ['rolagem', 'Rolagem']], pref.pdfModo, function (v) { pref.pdfModo = v; }));
      if (pref.pdfModo === 'paginas') filhos.push(grupo('Encaixe', [['auto', 'Automático'], ['pagina', 'Página inteira'], ['largura', 'Largura da tela']], pref.pdfEncaixe, function (v) { pref.pdfEncaixe = v; }));
      if (pref.pdfModo === 'paginas') filhos.push(grupo('Margens brancas', [['auto', 'Automático'], [false, 'Mostrar'], [true, 'Cortar']], pref.pdfMargens, function (v) { pref.pdfMargens = v; }));
      filhos.push(grupo('Cores da página', [[false, 'Seguir o tema'], [true, 'Originais']], pref.pdfCores, function (v) { pref.pdfCores = v; }));
      filhos.push(h('div', { class: 'lv-grupo' }, [h('span', { class: 'lv-grot', text: 'Ampliação: ' + Math.round(L.zoom * 100) + '%' }), h('div', { class: 'lv-linha' }, [bot('−', function () { L.ancora = ancorar(); ampliar(1 / 1.25); aplicar(); }), bot('Ajustar', function () { L.zoom = L.b.zoom = 1; salvar(); aplicar(); }), bot('+', function () { L.ancora = ancorar(); ampliar(1.25); aplicar(); })])]));
      filhos.push(h('div', { class: 'lv-grupo' }, [h('span', { class: 'lv-grot', text: 'Giro: ' + L.giro + '°' }), h('div', { class: 'lv-linha' }, [bot('Girar 90°', function () { girar(); U.painel.hidden = true; painelAjustes(); })])]));
    } else {
      filhos.push(h('div', { class: 'lv-grupo' }, [h('span', { class: 'lv-grot', text: 'Tamanho da letra: ' + pref.tam }), h('div', { class: 'lv-linha' }, [bot('A−', function () { pref.tam = Math.max(13, pref.tam - 1); guardarPref(); aplicarTema(); aplicar(); }, 'lv-menor'), bot('A+', function () { pref.tam = Math.min(34, pref.tam + 1); guardarPref(); aplicarTema(); aplicar(); }, 'lv-maior')])]));
      filhos.push(grupo('Fonte', Object.keys(FONTES).map(function (k) { return [k, NOMES_FONTE[k]]; }), pref.fonte, function (v) { pref.fonte = v; }));
      filhos.push(grupo('Entrelinha', [[1.35, 'Justa'], [1.55, 'Normal'], [1.85, 'Aberta']], pref.linha, function (v) { pref.linha = v; }));
      filhos.push(grupo('Margens', [[0, 'Estreitas'], [1, 'Médias'], [2, 'Largas']], pref.margem, function (v) { pref.margem = v; }));
      filhos.push(grupo('Alinhamento', [[true, 'Justificado'], [false, 'À esquerda']], pref.justificar, function (v) { pref.justificar = v; }));
      filhos.push(grupo('Exibição', [['paginas', 'Página a página'], ['rolagem', 'Rolagem']], pref.modo, function (v) { mudouModo = pref.modo !== v; pref.modo = v; }));
    }
    if (window.speechSynthesis) {
      var vozes = window.speechSynthesis.getVoices().filter(function (v) { return v.lang.toLowerCase().indexOf((L.idioma || 'pt').slice(0, 2).toLowerCase()) === 0; });
      if (vozes.length > 1) {
        var sv = h('select', { class: 'lv-campo', 'aria-label': 'Voz da leitura', onchange: function () { pref.voz = sv.value; guardarPref(); if (V && V.tocando) falar(); } }, [h('option', { value: '', text: 'Automática (do aparelho)' })].concat(vozes.map(function (v) { return h('option', { value: v.name, text: v.name + (v.localService ? '' : ' (pela internet)') }); })));
        sv.value = pref.voz || '';
        filhos.push(h('div', { class: 'lv-grupo' }, [h('span', { class: 'lv-grot', text: 'Voz' }), sv]));
      }
      filhos.push(grupo('Parar a voz depois de', [[0, 'Sem limite'], [10, '10 min'], [20, '20 min'], [30, '30 min'], [60, '1 h']], pref.dormir, function (v) { pref.dormir = v; armarSono(); }));
    }
    filhos.push(grupo('Brilho da página', [[1, 'Normal'], [0.8, 'Suave'], [0.6, 'Baixo'], [0.45, 'Mínimo']], pref.brilho, function (v) { pref.brilho = v; }));
    filhos.push(grupo('Tela acesa ao ler', [[true, 'Ligada'], [false, 'Desligada']], pref.acesa, function (v) { pref.acesa = v; telaDeLeitura(); }));
    abrirPainel('Temas e ajustes', filhos, 'ajustes');
  }
  function ampliar(f) { L.zoom = L.b.zoom = Math.min(4, Math.max(0.5, L.zoom * f)); salvar(); }
  // qual ponto de qual página está em (x, y) da janela; sem x e y, vale o meio da tela
  function ancorar(x, y) {
    var v = U.palco.querySelector('.lv-vista:not(.lv-preparando)'); if (!v) return null;
    var vr = v.getBoundingClientRect(), px = x === undefined ? vr.left + vr.width / 2 : x, py = y === undefined ? vr.top + vr.height / 2 : y;
    var melhor = null, dist = Infinity;
    Array.prototype.forEach.call(v.querySelectorAll('.lv-folha'), function (el) {
      var r = el.getBoundingClientRect(), d = Math.hypot(Math.max(r.left - px, 0, px - r.right), Math.max(r.top - py, 0, py - r.bottom));
      if (d < dist) { dist = d; melhor = { p: +el.getAttribute('data-p'), fx: (px - r.left) / (r.width || 1), fy: (py - r.top) / (r.height || 1), x: px - vr.left, y: py - vr.top }; }
    });
    return melhor;
  }
  function voltarAncora(v, a) {
    var el = v.querySelector('.lv-folha[data-p="' + a.p + '"]'); if (!el) return;
    var vr = v.getBoundingClientRect(), r = el.getBoundingClientRect();
    v.scrollLeft += r.left + a.fx * r.width - vr.left - a.x;
    v.scrollTop += r.top + a.fy * r.height - vr.top - a.y;
  }
  function zoomPdf(f, x, y, ancora) {
    var a = ancora || ancorar(x, y);
    ampliar(f); L.ancora = a;
    return desenharPdf();
  }

  // ---------- PDF ----------
  function abrirPdf(blob) {
    return pdfjs().then(function (pj) {
      L.pj = pj;
      var vivo = L; vivo.blob = blob;
      // o pdf.js lê por partes: se a cópia guardada for trocada (ao ligar o arquivo), passa a ler da nova
      var t = L.tarefa = tarefaPdf(pj, { size: blob.size, slice: function (i, f) { return vivo.blob.slice(i, f); } });
      var meu = L;
      return new Promise(function (ok, falha) {
        t.onPassword = function (dar, motivo) {
          U.aviso.hidden = true;
          var campo = h('input', { type: 'password', class: 'lv-campo', autocomplete: 'off', 'aria-label': 'Senha do PDF' });
          function enviar() { if (!campo.value) return; meu.aoFecharPainel = null; fecharPainel(); dar(campo.value); }
          campo.addEventListener('keydown', function (e) { if (e.key === 'Enter') enviar(); });
          abrirPainel('PDF protegido', [h('p', { role: 'status', text: motivo === 2 ? 'Senha incorreta. Tente de novo.' : 'Digite a senha para abrir. Ela não é guardada.' }), campo, bot('Abrir', enviar, 'lv-forte')]);
          meu.aoFecharPainel = function () { falha(new Error('Abertura cancelada: o PDF precisa de senha.')); t.destroy(); };
          campo.focus();
        };
        t.promise.then(ok, falha);
      });
    }).then(function (doc) {
      L.doc = doc; L.zoom = L.b.zoom || 1; L.giro = L.b.giro || 0; L.tam = {}; L.textos = {}; L.sumario = [];
      L.frac = (L.b.pos && L.b.pos.f) || 0;
      L.pag = Math.min(doc.numPages, Math.max(1, (L.b.pos && L.b.pos.pag) || 1));
      sumarioPdf(L); pintarBotaoTexto(); prepararTraducao(L);
      var meu = L;
      if (doc.getPageLabels) doc.getPageLabels().then(function (r) { meu.rotulos = r || null; if (L === meu && meu.vista) atualizarRodape(); }, function () { /* sem numeração própria */ });
      ocioso(function () { recuperarGrifos(doc); });
      if (L.trad) L.b.texto = true;
      return L.b.texto ? montarTextoDoPdf() : desenharPdf();
    });
  }
  function vpDe(pg, escala) { return pg.getViewport({ scale: escala, rotation: (pg.rotate + L.giro) % 360 }); }
  // cada página tem o seu tamanho (capa, encarte deitado, anexo escaneado)
  function medirPaginas(ns) {
    var meu = L, tam = meu.tam;
    return ns.reduce(function (p, n) {
      return p.then(function () {
        if (L !== meu || tam[n]) return null;
        return meu.doc.getPage(n).then(function (pg) { var v = pg.getViewport({ scale: 1, rotation: (pg.rotate + meu.giro) % 360 }); tam[n] = { w: v.width, h: v.height }; }, function () { /* página ruim */ });
      });
    }, Promise.resolve());
  }
  function tamDe(n) { return L.tam[n] || L.tam[1] || { w: 595, h: 842 }; }
  function girar() {
    L.giro = L.b.giro = (L.giro + 90) % 360; L.tam = {}; L.cortes = {}; L.frac = 0;
    salvar(); desenharPdf();
  }
  function sumarioPdf(meu) {
    var doc = meu.doc, saida = [];
    doc.getOutline().then(function (o) {
      function andar(lista, nivel) {
        return (lista || []).reduce(function (p, it) {
          return p.then(function () {
            if (saida.length > 500) return null;
            var e = { titulo: it.title, nivel: nivel, pag: 0 }; saida.push(e);
            var d = typeof it.dest === 'string' ? doc.getDestination(it.dest) : Promise.resolve(it.dest);
            return d.then(function (x) { if (!x || !x[0]) return null; return typeof x[0] === 'number' ? x[0] : doc.getPageIndex(x[0]); })
              .then(function (i) { if (typeof i === 'number') e.pag = i + 1; }, function () { /* destino quebrado */ })
              .then(function () { return andar(it.items, nivel + 1); });
          });
        }, Promise.resolve());
      }
      return andar(o, 0);
    }).then(function () {
      meu.sumario = saida.map(function (s) { s.caminho = 'p' + s.pag; s.frag = ''; return s; });
      if (L === meu && (meu.texto || meu.vista)) atualizarRodape();
    }, function () { /* sem sumário */ });
  }
  function textoDaPagina(n) {
    if (L.textos[n] !== undefined) return Promise.resolve(L.textos[n]);
    var meu = L;
    return meu.doc.getPage(n).then(function (p) {
      return p.getTextContent().then(function (c) {
        if (L === meu && paginasVisiveis().indexOf(n) < 0) p.cleanup();   // página fora da tela não fica na memória
        var t = c.items.map(function (i) { return (i.str || '') + (i.hasEOL ? '\n' : ''); }).join('');
        // página escaneada já reconhecida: busca e voz usam o texto do OCR
        var lido = meu.b.ocr && meu.b.ocr[n];
        return (meu.textos[n] = N.ocrTrazMais([{ t: t }], lido) ? lido : t);
      });
    });
  }
  function deitada(n) { var t = L.tam[n]; return !!t && t.w > t.h; }
  function duasPaginas() { var p = U.palco; return pref.pdfModo === 'paginas' && p.clientWidth >= 900 && p.clientWidth > p.clientHeight && tamDe(1).h >= tamDe(1).w && L.doc.numPages > 1; }
  function paginasVisiveis() {
    if (!L.doc) return [1];
    if (L.texto) return [L.pag];
    // capa sozinha; depois 2–3, 4–5…
    if (!duasPaginas() || L.pag === 1) return [L.pag];
    var a = L.pag % 2 ? L.pag - 1 : L.pag;
    // folha deitada (tabela, organograma) não divide a tela com outra
    if (a + 1 > L.doc.numPages || deitada(a) || deitada(a + 1)) return [L.pag];
    return [a, a + 1];
  }
  function folha(n, escala) {
    return h('div', { class: 'lv-folha', 'data-p': n, style: 'width:' + Math.floor(tamDe(n).w * escala) + 'px;height:' + Math.floor(tamDe(n).h * escala) + 'px' });
  }
  function desenharPagina(el, escala, corte) {
    corte = corte || [0, 0, 1, 1];
    if (el.getAttribute('data-pronta')) return Promise.resolve();
    el.setAttribute('data-pronta', '1');
    var meu = L, n = +el.getAttribute('data-p');
    return meu.doc.getPage(n).then(function (pg) {
      if (L !== meu || !el.isConnected) return null;
      var vp = vpDe(pg, escala), base = vpDe(pg, 1), antes = el.offsetHeight;
      el.pg = pg; meu.tam[n] = { w: base.width, h: base.height };
      el.style.width = Math.floor(vp.width * corte[2]) + 'px'; el.style.height = Math.floor(vp.height * corte[3]) + 'px';
      // na rolagem, uma página acima da tela que muda de altura não pode empurrar o que se está lendo
      if (pref.pdfModo === 'rolagem' && meu.vista && el.offsetTop < meu.vista.scrollTop) meu.vista.scrollTop += el.offsetHeight - antes;
      el.style.setProperty('--total-scale-factor', String(escala)); el.style.setProperty('--scale-factor', String(escala));
      el.style.setProperty('--scale-round-x', '1px'); el.style.setProperty('--scale-round-y', '1px');
      var dens = Math.min(window.devicePixelRatio || 1, tetoDensidade());
      var ideal = dens;
      dens = Math.min(dens, Math.sqrt(tetoPontos() / (vp.width * vp.height)));   // teto de memória
      el.vp = dens < ideal * 0.9 ? vp : null; el.detalheDe = null;   // teto atingido: o trecho à vista ganha um desenho nítido
      var c = h('canvas', { width: Math.floor(vp.width * dens), height: Math.floor(vp.height * dens) });
      var miolo = h('div', { class: 'lv-miolo', style: 'width:' + Math.floor(vp.width) + 'px;height:' + Math.floor(vp.height) + 'px;left:' + -corte[0] * vp.width + 'px;top:' + -corte[1] * vp.height + 'px' }, [c]);
      limpar(el).appendChild(miolo);
      var marcas = h('div', { class: 'lv-marcas' }), camada = h('div', { class: 'textLayer' });
      miolo.appendChild(marcas); miolo.appendChild(camada);
      linksDaPagina(pg, vp, miolo);
      pintarGrifosPdf(el);
      el.tarefa = pg.render({ canvasContext: c.getContext('2d'), canvas: c, viewport: vp, transform: dens !== 1 ? [dens, 0, 0, dens, 0, 0] : null });
      return el.tarefa.promise.then(function () {
        if (el.vp && meu.vista) afiar(meu.vista);
        return pg.getTextContent();
      }).then(function (conteudo) {
        if (L !== meu || !el.isConnected) return null;
        var tl = new meu.pj.TextLayer({ textContentSource: conteudo, container: camada, viewport: vp });
        return tl.render().then(function () {
          if (L !== meu) return;
          if (E && E.semTexto(conteudo.items.map(function (i) { return { t: i.str || '' }; }))) camadaOcr(camada, n, vp);
          marcarGrifosNaCamada(el);
          // área em branco: sem este calço, arrastar até a margem seleciona o resto da página
          camada.appendChild(h('div', { class: 'endOfContent' }));
          camada.addEventListener('pointerdown', function () { camada.classList.add('selecionando'); });
          el.camadaPronta = camada;
          realcar(camada, n);
          destacarFala();
        });
      });
    }).catch(function (e) { if (e && e.name !== 'RenderingCancelledException') el.removeAttribute('data-pronta'); });
  }
  // muito ampliada, a folha inteira não cabe na memória em resolução cheia: redesenha só o pedaço que está na tela
  function ligarNitidez(vista) {
    var t = 0;
    vista.addEventListener('scroll', function () { clearTimeout(t); t = setTimeout(function () { afiar(vista); }, 160); }, { passive: true });
  }
  function afiar(vista) {
    if (!L || !vista.isConnected) return;
    var vr = vista.getBoundingClientRect();
    Array.prototype.forEach.call(vista.querySelectorAll('.lv-folha'), function (el) {
      var miolo = el.querySelector('.lv-miolo');
      if (!el.vp || !el.pg || !miolo) return;
      var m = miolo.getBoundingClientRect();
      var x = Math.floor(Math.max(0, vr.left - m.left)), y = Math.floor(Math.max(0, vr.top - m.top));
      var w = Math.ceil(Math.min(m.width, vr.right - m.left)) - x, a = Math.ceil(Math.min(m.height, vr.bottom - m.top)) - y;
      if (w <= 0 || a <= 0) return;
      var chave = [x, y, w, a].join(',');
      if (el.detalheDe === chave) return;
      el.detalheDe = chave;
      if (el.tarefaDetalhe) el.tarefaDetalhe.cancel();
      var d = Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(tetoPontos() / (w * a)));
      var c = h('canvas', { class: 'lv-detalhe', width: Math.floor(w * d), height: Math.floor(a * d), style: 'left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + a + 'px' });
      var tarefa = el.tarefaDetalhe = el.pg.render({ canvasContext: c.getContext('2d'), canvas: c, viewport: el.vp, transform: [d, 0, 0, d, -x * d, -y * d] });
      tarefa.promise.then(function () {
        if (el.tarefaDetalhe !== tarefa || !miolo.isConnected) return;
        var velho = miolo.querySelector('canvas.lv-detalhe');
        if (velho) { velho.width = velho.height = 0; velho.remove(); }
        miolo.insertBefore(c, miolo.querySelector('.lv-marcas'));
      }, function () { el.detalheDe = null; });
    });
  }
  // folha escaneada: linhas transparentes em cima da imagem, para selecionar, grifar e achar
  function camadaOcr(camada, n, vp) {
    var p = L.b.ocrPos && L.b.ocrPos[n];
    if (!p || p.g !== L.giro) return;   // girada depois do reconhecimento: as posições não valem
    var feitas = p.l.map(function (x) {
      var alt = x[3] * vp.height;
      var s = h('span', { text: x[4], style: 'left:' + x[0] * 100 + '%;top:' + x[1] * 100 + '%;font-size:' + (alt * 0.82).toFixed(1) + 'px;line-height:' + alt.toFixed(1) + 'px;transform:none;font-family:serif' });
      camada.appendChild(s); camada.appendChild(document.createElement('br'));
      return [s, x[2] * vp.width];
    });
    var larguras = feitas.map(function (f) { return f[0].offsetWidth; });
    feitas.forEach(function (f, i) { if (larguras[i]) f[0].style.transform = 'scaleX(' + (f[1] / larguras[i]).toFixed(4) + ')'; });
  }
  // destaca um trecho na camada de texto, mesmo que ele atravesse linhas e pedaços
  function marcarNaCamada(camada, termo, classe, grifo, soUm) {
    var w = document.createTreeWalker(camada, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT), nos = [], t = '', n;
    while ((n = w.nextNode())) {
      if (n.nodeType === 3) { nos.push({ no: n, ini: t.length }); t += n.nodeValue; } else if (n.tagName === 'BR') t += '\n';
    }
    var um = soUm && N.acharTrecho(t, termo);
    var achados = soUm ? (um ? [um] : []) : N.ocorrencias(t, termo, 1000), primeiro = null;
    nos.reverse().forEach(function (x) {
      var tam = x.no.length;
      achados.slice().reverse().forEach(function (o, j) {
        var a = Math.max(0, o.ini - x.ini), b = Math.min(tam, o.fim - x.ini);
        if (a >= b) return;
        var r = document.createRange(), m = h('mark', { class: classe, 'data-g': grifo, 'data-k': achados.length - 1 - j });
        r.setStart(x.no, a); r.setEnd(x.no, b); r.surroundContents(m); primeiro = m;
      });
    });
    return primeiro;
  }
  function corteDaPagina(n) {
    var inteira = [0, 0, 1, 1], meu = L;
    if (!cortaMargens()) return Promise.resolve(inteira);
    meu.cortes = meu.cortes || {};
    if (meu.cortes[n]) return Promise.resolve(meu.cortes[n]);
    return meu.doc.getPage(n).then(function (pg) {
      var vp = vpDe(pg, 240 / vpDe(pg, 1).width), c = h('canvas', { width: Math.floor(vp.width), height: Math.floor(vp.height) }), x = c.getContext('2d', { willReadFrequently: true });
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      return pg.render({ canvasContext: x, canvas: c, viewport: vp }).promise.then(function () { return (meu.cortes[n] = N.caixaDoConteudo(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height)); });
    }).catch(function () { return inteira; });
  }
  function descartar(v) {
    Array.prototype.forEach.call(v.querySelectorAll('.lv-folha'), soltarPagina);
    v.remove();
  }
  function soltarPagina(el) {
    if (el.tarefa) { el.tarefa.cancel(); el.tarefa = null; }
    if (el.tarefaDetalhe) { el.tarefaDetalhe.cancel(); el.tarefaDetalhe = null; }
    Array.prototype.forEach.call(el.querySelectorAll('canvas'), function (c) { c.width = c.height = 0; });
    el.camadaPronta = el.vp = el.detalheDe = null;
    if (el.pg) { try { el.pg.cleanup(); } catch (e) { /* ainda desenhando */ } el.pg = null; }
    el.removeAttribute('data-pronta'); limpar(el);
  }
  // deixa a próxima página já interpretada: a virada fica mais rápida
  function adiantar(n) {
    if (n <= L.doc.numPages && !modesto()) L.doc.getPage(n).then(function (p) { return p.getOperatorList(); }).catch(function () { /* só adiantamento */ });
  }
  function pintarGrifosPdf(el) {
    var m = el.querySelector('.lv-marcas'); if (!m || !L) return;
    limpar(m);
    var n = +el.getAttribute('data-p');
    (L.b.grifos || []).forEach(function (g) {
      if (g.pag !== n) return;
      (g.rects || []).forEach(function (bruto) {
        var r = N.girarRet(bruto, L.giro);
        m.appendChild(h('i', { class: 'lv-grifo ' + g.cor, 'data-g': g.id, style: 'left:' + r[0] * 100 + '%;top:' + r[1] * 100 + '%;width:' + r[2] * 100 + '%;height:' + r[3] * 100 + '%' }));
      });
    });
  }
  // toque em cima de um grifo do PDF (a camada de texto fica por cima, então procura pelo ponto)
  function cliqueNoPdf(e) {
    if (temSelecao()) return;
    var achado = Array.prototype.filter.call(U.palco.querySelectorAll('i.lv-grifo,mark.lv-grifo'), function (i) { var r = i.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; })[0];
    if (achado) { if (!toque()) raiz.classList.remove('imerso'); menuDoGrifo(achado.getAttribute('data-g'), achado.getBoundingClientRect()); }
  }
  function desenharPdf() {
    if (!L || !L.doc) return Promise.resolve();
    var dono = L, vez = dono.desenho = (dono.desenho || 0) + 1, precisa = [1];
    var total = dono.doc.numPages;
    // mede só o entorno: as outras páginas ganham o tamanho certo quando chegam perto da tela (sem ler o arquivo todo)
    for (var k = -2; k <= 3; k++) if (k || dono.pag !== 1) precisa.push(dono.pag + k);
    return medirPaginas(precisa.filter(function (n) { return n >= 1 && n <= total; })).then(function () { if (L === dono && dono.desenho === vez) montarPdf(); });
  }
  function montarPdf() {
    if (L.obs) { L.obs.disconnect(); L.obs = null; }
    U.sel.hidden = true;
    var rolagem = pref.pdfModo === 'rolagem';
    var vista = L.vista = h('div', { class: 'lv-vista lv-pdf' + (rolagem ? ' lv-rolagem' : '') });
    var ancora = L.ancora, aoFim = L.aoFim; L.ancora = null; L.aoFim = false;
    // página a página: a tela anterior fica à vista até a nova estar desenhada
    var antiga = U.palco.querySelector('.lv-vista.lv-pdf:not(.lv-preparando)' + (rolagem ? '.lv-rolagem' : ':not(.lv-rolagem)'));
    Array.prototype.slice.call(U.palco.children).forEach(function (v) { if (v !== antiga) descartar(v); });
    if (antiga) vista.classList.add('lv-preparando');
    U.palco.appendChild(vista);
    ligarToques(vista);
    ligarPinca(vista);
    ligarArrasto(vista);
    raiz.classList.add('folha-pdf');
    ligarNitidez(vista);
    vista.addEventListener('click', cliqueNoPdf);
    var trocado = false, dono = L;
    function trocar() {
      if (trocado || L !== dono || dono.vista !== vista) return;
      trocado = true;
      if (antiga && antiga.isConnected) descartar(antiga);
      vista.classList.remove('lv-preparando');
      // sem nada a rolar de lado, o gesto horizontal é nosso (vira a página); senão o navegador o toma
      if (!rolagem) vista.classList.toggle('lv-cabe', vista.scrollWidth <= vista.clientWidth + 1);
      if (!rolagem) { if (ancora) voltarAncora(vista, ancora); else if (aoFim) vista.scrollTop = vista.scrollHeight; }
      if (dono.entra) {
        vista.scrollLeft = dono.entra > 0 ? 0 : vista.scrollWidth;
        if (!rolagem && vista.firstChild) vista.firstChild.classList.add(dono.entra > 0 ? 'lv-entra-d' : 'lv-entra-e');
        dono.entra = 0;
      }
      destacarFala(); afiar(vista);
    }
    function trocarQuandoProntas(prontas) {
      Promise.all(prontas).then(trocar, trocar);
      setTimeout(trocar, antiga ? 600 : 0);   // página pesada: não segura a virada
    }
    // no celular a folga em volta da página é menor: a letra sai maior
    var folga = U.palco.clientWidth < 600 ? 8 : 24;
    var W = U.palco.clientWidth - folga, H = U.palco.clientHeight - folga;
    L.medida = U.palco.clientWidth + 'x' + U.palco.clientHeight;
    if (!rolagem) {
      var ps = paginasVisiveis(), meu = L;
      Promise.all(ps.map(corteDaPagina)).then(function (cs) {
        if (L !== meu || meu.vista !== vista) return;
        var somaW = cs.reduce(function (t, c, i) { return t + c[2] * tamDe(ps[i]).w; }, 0);
        var alto = Math.max.apply(null, cs.map(function (c, i) { return c[3] * tamDe(ps[i]).h; }));
        var esc = (encaixeDoPdf() === 'largura' ? W / somaW : Math.min(W / somaW, H / alto)) * L.zoom;
        var linha = h('div', { class: 'lv-folhas' }, ps.map(function (n) { return folha(n, esc); }));
        vista.appendChild(linha);
        var prontas = Array.prototype.map.call(linha.children, function (el, i) { return desenharPagina(el, esc, cs[i]); });
        vista.classList.toggle('lv-cabe', L.zoom <= 1);
        trocarQuandoProntas(prontas);
        adiantar(ps[ps.length - 1] + 1);
      });
      marcarPaginaPdf();
      return;
    }
    var largura = Math.min(W, 900) * L.zoom, col = h('div', { class: 'lv-coluna' });
    function escalaDe(n) { return largura / tamDe(n).w; }
    var padrao = tamDe(L.pag);
    for (var n = 1; n <= L.doc.numPages; n++) {
      var t0 = L.tam[n] || padrao, e0 = largura / t0.w;
      col.appendChild(h('div', { class: 'lv-folha', 'data-p': n, style: 'width:' + Math.floor(t0.w * e0) + 'px;height:' + Math.floor(t0.h * e0) + 'px' }));
    }
    vista.appendChild(col);
    // só as páginas perto da tela ficam desenhadas
    L.obs = new IntersectionObserver(function (es) {
      es.forEach(function (x) {
        var np = +x.target.getAttribute('data-p');
        if (x.isIntersecting) medirPaginas([np]).then(function () { if (L && L.vista === vista && x.target.isConnected) desenharPagina(x.target, escalaDe(np)); });
        else if (x.target.getAttribute('data-pronta')) soltarPagina(x.target);
      });
    }, { root: vista, rootMargin: (modesto() ? '400px' : '900px') + ' 0px' });
    var alvo = col.children[L.pag - 1];
    if (ancora) voltarAncora(vista, ancora); else if (alvo) vista.scrollTop = alvo.offsetTop - 12 + L.frac * alvo.offsetHeight;
    // o que vai aparecer é desenhado já, antes de a tela anterior sair
    var vr = vista.getBoundingClientRect();
    trocarQuandoProntas(Array.prototype.filter.call(col.children, function (el) { var b = el.getBoundingClientRect(); return b.bottom > vr.top && b.top < vr.bottom; }).map(function (el) {
      var np = +el.getAttribute('data-p');
      return medirPaginas([np]).then(function () { if (L === dono && dono.vista === vista) return desenharPagina(el, escalaDe(np)); });
    }));
    Array.prototype.forEach.call(col.children, function (el) { L.obs.observe(el); });
    var t = 0;
    vista.addEventListener('scroll', function () {
      clearTimeout(t); t = setTimeout(function () {
        if (!L || L.vista !== vista) return;
        var meio = vista.scrollTop + vista.clientHeight * 0.4, p = 1;
        for (var i = 0; i < col.children.length; i++) { if (col.children[i].offsetTop <= meio) p = i + 1; else break; }
        L.pag = p;
        var el = col.children[p - 1]; L.frac = Math.max(-1, Math.min(1, (vista.scrollTop + 12 - el.offsetTop) / el.offsetHeight));
        marcarPaginaPdf();
        if (vista.scrollHeight > vista.clientHeight + 8 && vista.scrollTop + vista.clientHeight >= vista.scrollHeight - 4) concluir();
      }, 120);
    });
    marcarPaginaPdf();
  }
  function marcarPaginaPdf() {
    var ult = paginasVisiveis().slice(-1)[0];
    L.b.pos = { pag: L.pag, f: pref.pdfModo === 'rolagem' ? L.frac : 0 };
    L.b.prog = L.doc.numPages > 1 ? (ult - 1) / (L.doc.numPages - 1) : 1;
    atualizarRodape(); salvar();
  }
  function irPdf(n, onde) {
    if (L.texto) { L.pag = Math.min(L.doc.numPages, Math.max(1, n)); return montarCapitulo(L.pag - 1, onde || { off: 0 }); }
    L.pag = Math.min(L.doc.numPages, Math.max(1, n)); L.frac = 0;
    if (pref.pdfModo === 'rolagem' && !L.refazer) {
      var el = L.vista.querySelector('.lv-folha[data-p="' + L.pag + '"]');
      if (el) { L.vista.scrollTop = el.offsetTop - 12; return marcarPaginaPdf(); }
    }
    L.refazer = false; desenharPdf();
  }
  function virarPdf(d) {
    if (pref.pdfModo === 'rolagem') { L.vista.scrollBy({ top: d * (L.vista.clientHeight - 60), behavior: 'smooth' }); return; }
    var el = L.vista, resto = d > 0 ? el.scrollHeight - el.clientHeight - el.scrollTop : el.scrollTop;
    if (resto > 8) { el.scrollBy({ top: d * (el.clientHeight - 60), behavior: 'smooth' }); return; }
    var v = paginasVisiveis(), n = d > 0 ? v[v.length - 1] + 1 : v[0] - 1;
    if (n < 1 || n > L.doc.numPages) return;
    L.aoFim = d < 0;
    irPdf(n);
    if (paginasVisiveis().indexOf(L.doc.numPages) >= 0) concluir();
  }
  function miniaturas(corpo) {
    var grade = h('div', { class: 'lv-minis' }), meu = L;
    corpo.appendChild(grade);
    var obs = new IntersectionObserver(function (es) {
      es.forEach(function (x) {
        var alvo = x.target;
        if (L !== meu) return;
        alvo.perto = x.isIntersecting;
        var velho = alvo.querySelector('canvas');
        if (!x.isIntersecting) { if (velho) { alvo.style.minHeight = alvo.offsetHeight + 'px'; velho.width = velho.height = 0; velho.remove(); } return; }
        if (velho) return;
        meu.doc.getPage(+alvo.getAttribute('data-p')).then(function (pg) {
          if (L !== meu || !alvo.perto || !alvo.isConnected || alvo.querySelector('canvas')) return null;
          var vp = vpDe(pg, 110 / vpDe(pg, 1).width), c = h('canvas', { width: Math.floor(vp.width), height: Math.floor(vp.height) });
          alvo.insertBefore(c, alvo.firstChild);
          return pg.render({ canvasContext: c.getContext('2d'), canvas: c, viewport: vp }).promise;
        }).catch(function () { /* página ruim */ });
      });
    }, { rootMargin: '300px' });
    for (var n = 1; n <= meu.doc.numPages; n++) {
      (function (n) {
        var b = h('button', { type: 'button', class: 'lv-mini', 'data-p': n, 'aria-current': n === meu.pag ? 'page' : null, onclick: function () { guardarSalto(); fecharPainel(); irPdf(n); } }, [h('span', { text: nomeDaPagina(n) })]);
        grade.appendChild(b); obs.observe(b);
      })(n);
    }
    var daqui = grade.children[meu.pag - 1];
    if (daqui) daqui.scrollIntoView({ block: 'center' });
  }

  // ---------- notas de rodapé: chamada curta abre em janelinha, sem sair da página ----------
  function mostrarNota(chamada, caminho, frag) {
    if (!frag || !/^\s*[\[(]?(\d{1,3}|\*{1,3}|†|‡|[ivx]{1,5}|[a-z])[\])]?\s*$/i.test(chamada)) return false;
    var meu = L, i = L.caps.map(function (c) { return c.caminho; }).indexOf(caminho);
    if (i < 0) return false;
    corpoDoCap(meu, i).then(function (no) {
      if (L !== meu) return;
      var el = no.querySelector('[data-lv-id="' + CSS.escape(frag) + '"]');
      var bloco = el && (el.textContent.trim().length > 4 ? el : el.closest('p,li,aside,div') || el);
      var t = bloco ? bloco.textContent.replace(/\s+/g, ' ').trim() : '';
      if (t.length < 3 || t.length > 1500) return irAlvo(caminho, frag);
      abrirPainel('Nota ' + chamada.trim(), [h('p', { class: 'lv-rodape-nota', text: t }), bot('Ir até a nota', function () { irAlvo(caminho, frag); })]);
    }, function () { if (L === meu) irAlvo(caminho, frag); });
    return true;
  }

  // ---------- PDF como texto ajustável: cada página vira um capítulo, com letra, tema, grifo e voz do EPUB ----------
  // os parágrafos de uma página do PDF (ou do OCR dela); fora do documento, lista vazia
  function paragrafosDaPagina(meu, n, limpa) {
    if (n < 1 || n > meu.doc.numPages) return Promise.resolve([]);
    return meu.doc.getPage(n).then(function (pg) {
      return pg.getTextContent().then(function (c) {
        var ps = N.paragrafosDoPdf(c.items);
        if (meu.b.ocr && N.ocrTrazMais(ps, meu.b.ocr[n])) ps = N.paragrafosDoOcr(meu.b.ocr[n]);
        return limpa ? N.semMoldura(ps) : ps;
      });
    });
  }
  // limpa: para traduzir. Aí as páginas vizinhas entram para emendar a frase cortada e dar contexto
  function paginaEmTexto(meu, n, limpa) {
    function vizinha(k) { return paragrafosDaPagina(meu, k, limpa).catch(function () { return []; }); }
    // duas folhas para cada lado: o cabeçalho costuma alternar entre página par e ímpar
    return Promise.all([vizinha(n - 2), vizinha(n - 1), paragrafosDaPagina(meu, n, limpa), vizinha(n + 1), vizinha(n + 2)]).then(function (v) {
        var antesSem = N.semCabecalho(v[1], [v[0], v[2], v[3]]), depoisSem = N.semCabecalho(v[3], [v[1], v[2], v[4]]);
        var tres = [antesSem, N.semCabecalho(v[2], [v[0], v[1], v[3], v[4]]), depoisSem];
        var ps = limpa ? N.emendarPaginas(tres[0], tres[1], tres[2]) : tres[1];
        var no = document.createElement('div');
        ps.forEach(function (p) { no.appendChild(h(p.titulo ? 'h3' : 'p', { text: p.t })); no.appendChild(document.createTextNode('\n')); });
        if (!ps.length) {
          var vazia = h('div', { class: 'lv-semtexto' }, [h('p', { text: 'Página ' + n + ' sem texto (imagem ou folha escaneada).' }), h('button', { type: 'button', class: 'lv-bt lv-forte', 'data-ocr': n }, ['Reconhecer o texto (OCR)']), h('button', { type: 'button', class: 'lv-bt', 'data-original': '1' }, ['Ver a página original'])]);
          no.appendChild(vazia);
        }
        var antes = limpa ? tres[0][tres[0].length - 1] : null;
        no.lvAntes = antes ? antes.t : '';
        return no;
    });
  }
  function montarTextoDoPdf() {
    var total = L.doc.numPages;
    L.texto = true; L.zip = null; L.usados = []; L.textosCap = {};
    L.caps = []; for (var n = 1; n <= total; n++) L.caps.push({ caminho: 'p' + n, no: null });
    L.tamanhos = L.caps.map(function () { return 1800; });
    pintarBotaoTexto();
    return montarEpubNaTela();
  }
  function pintarBotaoTexto() {
    var t = !!(L && L.texto), rot = t ? 'Ver as páginas originais' : 'Texto ajustável (letra maior)';
    U.btTexto.title = rot; U.btTexto.setAttribute('aria-label', rot); U.btTexto.setAttribute('aria-pressed', String(t));
  }
  function desmontarPdf() {
    if (L.obs) { L.obs.disconnect(); L.obs = null; }
    Array.prototype.forEach.call(U.palco.querySelectorAll('.lv-folha'), soltarPagina);
    (L.caps || []).forEach(soltarCap);
    L.desenho = (L.desenho || 0) + 1; L.ficha++;
    L.vista = L.fluxo = null; limpar(U.palco);
  }
  function alternarTexto() {
    if (!L || L.b.tipo !== 'pdf' || !L.doc) return;
    pararVoz(); fecharAchados(); fecharPainel(); U.sel.hidden = true; U.retorno.hidden = true; L.saltos = [];
    var pag = L.pag;
    desmontarPdf();
    L.b.pos = { pag: pag }; L.pag = pag; L.frac = 0;
    if (L.texto) { L.trad = false; L.b.traduzir = false; L.voltarPaginas = false; pintarTraducao(); L.texto = false; L.b.texto = false; L.caps = null; L.textosCap = {}; U.titulo.textContent = L.b.titulo; pintarBotaoTexto(); desenharPdf(); }
    else { L.b.texto = true; montarTextoDoPdf(); }
    salvar();
  }

  // ---------- tradução para português ----------
  // 1º o tradutor do próprio navegador (nada sai do aparelho); sem ele, a rota /traduzir do Worker do Paulus.
  var motorP = null, NOMES_IDIOMA = { en: 'inglês', es: 'espanhol', fr: 'francês', de: 'alemão', it: 'italiano' };
  function endpointPaulus() { var m = document.querySelector('meta[name="paulus-endpoint"]'); return ((m && m.content) || '').replace(/\/+$/, ''); }
  // tradução caprichada: a IA do Worker, também no navegador que traduz sozinho (com a confirmação abaixo)
  function querIA() { return pref.tradQualidade !== 'rapida' && !!endpointPaulus(); }
  function viaIA() { return querIA() && !!pref.traduzirNuvem; }
  function aceitaNuvem() {
    if (pref.traduzirNuvem) return true;
    var abre = self.Translator ? 'Para a tradução caprichada,' : 'Este navegador não traduz no próprio aparelho. Para traduzir,';
    var fecha = self.Translator ? '\n\n"Cancelar" traduz no próprio aparelho, com qualidade menor.' : '\n\nContinuar?';
    if (!window.confirm(abre + ' o texto das páginas será enviado ao seu Worker do Paulus (Cloudflare) e gasta a cota diária da IA.\n\nNão use em documentos com dados de famílias.' + fecha)) return false;
    pref.traduzirNuvem = true; guardarPref();
    return true;
  }
  // pergunta o que for preciso antes de traduzir; false = não dá para traduzir
  function autorizar() {
    if (self.Translator && !querIA()) return true;
    if (aceitaNuvem()) return true;
    if (!self.Translator) return false;
    pref.tradQualidade = 'rapida'; guardarPref(); motorP = null;
    return true;
  }
  function motorAparelho(de, para) {
    return self.Translator.create({ sourceLanguage: de, targetLanguage: para || 'pt', monitor: function (m) {
      m.addEventListener('downloadprogress', function (e) { if (L) aviso('Baixando o tradutor… ' + Math.round(e.loaded * 100) + '%', 60000); });
    } }).then(function (tr) {
      return function (textos) {
        var saida = [];
        var erro = null;
        // um parágrafo que falha fica no original sem derrubar os outros; se todos falharem, avisa
        return textos.reduce(function (q, t) { return q.then(function () { return tr.translate(t).then(function (x) { saida.push(x); }, function (e) { erro = e; saida.push(''); }); }); }, Promise.resolve())
          .then(function () { if (erro && !saida.some(Boolean)) throw erro; return saida; });
      };
    });
  }
  // o resultado leva em .fracas os índices traduzidos pelo caminho simples: esses não ficam na memória do livro
  function motorNuvem(de, alta, para) {
    var url = endpointPaulus();
    if (!url) return Promise.reject(new Error('Este navegador não traduz sozinho e o endereço do Paulus não está configurado.'));
    if (!aceitaNuvem()) return Promise.reject(new Error('Tradução cancelada.'));
    function enviar(corpo) {
      var s = window.PaulusSessao, tk = s && s.token;
      return Promise.resolve(typeof tk === 'function' ? tk() : tk).then(function (t) {
        var cab = { 'Content-Type': 'application/json' };
        if (t) cab.Authorization = 'Bearer ' + t;
        return fetch(url + '/traduzir', { method: 'POST', headers: cab, body: JSON.stringify(corpo), signal: self.AbortSignal && AbortSignal.timeout ? AbortSignal.timeout(90000) : undefined });
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok || !j.traducoes) {
            var erro = new Error(j.erro || 'O servidor não traduziu (' + r.status + ').');
            erro.status = r.status;
            if (r.status === 429) erro.repetir = 20000;
            else if (r.status === 502) erro.repetir = 2000;
            throw erro;
          }
          return j;
        });
      }, function () { var erro = new Error('Sem conexão com o Paulus.'); erro.repetir = 3000; throw erro; });
    }
    function insistir(corpo, vez) {
      return enviar(corpo).catch(function (e) {
        if (!e.repetir || vez >= 4) throw e;
        return esperar(e.repetir * vez).then(function () { return insistir(corpo, vez + 1); });
      });
    }
    function traduzirEm(textos, contexto, grande) {
      var partes = textos.map(function (t) { return N.pedacos(t, grande ? 1500 : 450); }), fila = [].concat.apply([], partes);
      var grupos = grande ? N.lotes(fila, 12, 6000) : N.lotes(fila, 20, 1e9), feitas = [], fracas = [];
      function lote(i) {
        if (i >= grupos.length) return Promise.resolve();
        var corpo = { de: de, trechos: grupos[i] };
        if (para) corpo.para = para;   // volta: do português para outra língua
        if (grande) {
          corpo.qualidade = 'alta';
          var antes = feitas.length ? fila[feitas.length - 1] : contexto;
          if (antes && !N.temDocumento(antes)) corpo.contexto = antes.slice(-600);
        }
        return insistir(corpo, 1).then(function (j) {
          // Worker ainda sem a versão nova responde sem "qualidade": vale, mas como tradução simples
          var base = feitas.length;
          if (grande) (j.qualidade === 'alta' ? j.reservas || [] : grupos[i].map(function (x, k) { return k; })).forEach(function (k) { fracas[base + k] = true; });
          feitas = feitas.concat(j.traducoes);
          return lote(i + 1);
        });
      }
      return lote(0).then(function () {
        var k = 0, ruins = {};
        var saida = partes.map(function (p, n) {
          if (fracas.slice(k, k + p.length).some(Boolean)) ruins[n] = true;
          return feitas.slice(k, k += p.length).join(' ');
        });
        saida.fracas = ruins;
        return saida;
      });
    }
    var traduzir = function (textos, contexto) {
      if (!alta) return traduzirEm(textos, '', false);
      return traduzirEm(textos, contexto, true).catch(function (e) {
        // Worker antigo recusa parágrafo grande: tenta o caminho simples
        var reserva = e.status === 400 ? traduzirEm(textos, '', false)
          : self.Translator ? motorAparelho(de).then(function (t) { return t(textos); }, function () { throw e; }) : Promise.reject(e);
        return reserva.then(function (saida) {
          saida.fracas = {}; textos.forEach(function (x, i) { saida.fracas[i] = true; });
          aviso(e.status === 400 ? 'Publique o Worker novo para ter a tradução caprichada.' : 'Tradução caprichada indisponível agora. Usei a simples.', 7000);
          return saida;
        });
      });
    };
    traduzir.nuvem = true;
    return Promise.resolve(traduzir);
  }
  // a pergunta em português vai para a língua do texto; sem como traduzir, devolve ''
  function perguntaNaLingua(de, q) {
    var aparelho = function () {
      if (!self.Translator) return Promise.resolve('');
      return self.Translator.create({ sourceLanguage: 'pt', targetLanguage: de }).then(function (tr) { return tr.translate(q); }).catch(function () { return ''; });
    };
    var url = endpointPaulus();
    if (!url || !pref.traduzirNuvem || (!viaIA() && self.Translator) || N.temDocumento(q)) return aparelho();
    var s = window.PaulusSessao, tk = s && s.token;
    return Promise.resolve(typeof tk === 'function' ? tk() : tk).then(function (t) {
      var cab = { 'Content-Type': 'application/json' };
      if (t) cab.Authorization = 'Bearer ' + t;
      return fetch(url + '/traduzir', { method: 'POST', headers: cab, body: JSON.stringify({ de: 'pt', para: de, trechos: [q.slice(0, 500)], qualidade: viaIA() ? 'alta' : 'rapida' }) });
    }).then(function (r) { return r.json().then(function (j) { return r.ok && j.traducoes ? j.traducoes[0] : aparelho(); }); }).catch(aparelho);
  }
  // chamado dentro do toque no botão: o navegador só baixa o pacote de idioma com um gesto da pessoa
  function motor(de) {
    var alta = viaIA();
    if (motorP && motorP.de === de && motorP.alta === alta) return motorP.p;
    var p = alta ? motorNuvem(de, true) : self.Translator ? motorAparelho(de).catch(function () { return motorNuvem(de, false); }) : motorNuvem(de, false);
    motorP = { de: de, alta: alta, p: p };
    p.catch(function () { motorP = null; });
    return p;
  }
  // ----- quais partes do texto são traduzidas -----
  var BLOCOS = /^(address|article|aside|blockquote|body|caption|dd|details|div|dl|dt|figcaption|figure|footer|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|summary|table|tbody|td|tfoot|th|thead|tr|ul)$/i;
  // cada unidade é uma sequência de texto corrido dentro de um bloco
  function unidades(el, saida) {
    var grupo = [];
    function fechar() {
      if (grupo.length) { var t = textoDe(grupo); if (N.ehTraduzivel(t)) saida.push({ pai: el, nos: grupo, t: t }); }
      grupo = [];
    }
    Array.prototype.slice.call(el.childNodes).forEach(function (n) {
      if (n.nodeType === 1 && (BLOCOS.test(n.nodeName) || n.querySelector('p,div,li,table,blockquote,h1,h2,h3,h4,h5,h6'))) {
        fechar();
        if (!/^pre$/i.test(n.nodeName) && !/\blv-semtexto\b/.test(n.className)) unidades(n, saida);
      } else grupo.push(n);
    });
    fechar();
    return saida;
  }
  // chamada de nota (1, [2], *): fica fora da frase e volta no fim do parágrafo
  function ehChamada(n) { return n.nodeType === 1 && n.matches('a,sup') && /^[\s\[\(]*(\d{1,4}|\*{1,3}|†|‡)[\s\]\)]*$/.test(n.textContent); }
  function textoDe(nos) {
    return nos.map(function (n) { return ehChamada(n) ? '' : n.nodeName === 'BR' ? ' ' : n.textContent; }).join('').replace(/\s+/g, ' ').trim();
  }
  function aplicarUnidade(u, traduzido) {
    var guardar = [], ref = u.nos[0];
    u.nos.forEach(function (n) {
      if (n.nodeType !== 1) return;
      if (ehChamada(n)) return guardar.push({ depois: true, no: n });
      // âncoras do sumário e imagens continuam existindo
      [n].concat(Array.prototype.slice.call(n.querySelectorAll('*'))).forEach(function (x) {
        if (x.nodeName === 'IMG') guardar.push({ no: x });
        else if (x.getAttribute('data-lv-id')) guardar.push({ no: h('span', { 'data-lv-id': x.getAttribute('data-lv-id') }) });
      });
    });
    var novo = document.createTextNode(traduzido);
    if (N.numerosSumidos(u.t, traduzido).length) { u.pai.classList.add('lv-conferir'); u.pai.setAttribute('title', 'Confira os números no original'); }
    // item que é um link só (sumário, por exemplo) continua sendo link
    var links = u.nos.filter(function (n) { return n.textContent.trim(); });
    if (links.length === 1 && links[0].nodeName === 'A' && !ehChamada(links[0])) { var a = links[0].cloneNode(false); a.removeAttribute('data-lv-id'); a.appendChild(novo); novo = a; }
    guardar.filter(function (g) { return !g.depois; }).forEach(function (g) { u.pai.insertBefore(g.no, ref); });
    u.pai.insertBefore(novo, ref);
    guardar.filter(function (g) { return g.depois; }).forEach(function (g) { u.pai.insertBefore(g.no, ref); });
    // bilíngue: o original aparece pelo CSS, sem entrar na voz, na busca nem na seleção
    if (pref.bilingue) u.pai.insertBefore(h('span', { class: 'lv-orig', 'data-t': u.t, lang: L.de }), ref);
    u.nos.forEach(function (n) { if (n.parentNode === u.pai && !guardar.some(function (g) { return g.no === n; })) u.pai.removeChild(n); });
  }

  // ----- tradução com memória no aparelho -----
  var MEMORIA_MAX = 3000000;   // caracteres por livro
  function memoriaDe(meu) {
    if (!meu.b.trad || !meu.b.trad.mem) meu.b.trad = { mem: {}, n: 0 };
    return meu.b.trad;
  }
  function lembrar(meu, chave, t) {
    var m = memoriaDe(meu);
    if (m.mem[chave] === undefined) m.n += t.length;
    m.mem[chave] = t;
    var k = Object.keys(m.mem);
    for (var i = 0; m.n > MEMORIA_MAX && i < k.length; i++) { m.n -= m.mem[k[i]].length; delete m.mem[k[i]]; }
  }
  // a tradução caprichada não reaproveita a simples (e vice-versa)
  function chaveDe(de, t) { return (viaIA() ? 'A' : '') + N.chaveTexto(de, t); }
  // devolve um mapa original -> tradução; vivo() diz se ainda vale a pena continuar
  function traduzirTextos(meu, textos, vivo, andou, contexto) {
    var de = meu.de, mapa = new Map(), falta = [];
    textos.forEach(function (t) {
      if (mapa.has(t)) return;
      var x = memoriaDe(meu).mem[chaveDe(de, t)];
      mapa.set(t, x !== undefined ? x : t);
      if (x === undefined) falta.push(t);
    });
    if (!falta.length) return Promise.resolve(mapa);
    return motor(de).then(function (traduzir) {
      function passo(i) {
        if (i >= falta.length || !vivo()) return mapa;
        andou(i / falta.length, mapa);
        var lote = falta.slice(i, i + 8), local = traduzir.nuvem ? lote.filter(function (t) { return !N.temDocumento(t); }) : lote;
        return (local.length ? traduzir(local, i ? falta[i - 1] : contexto || '') : Promise.resolve([])).then(function (r) {
          local.forEach(function (t, k) { if (r[k]) { mapa.set(t, r[k]); if (!(r.fracas && r.fracas[k])) lembrar(meu, chaveDe(de, t), r[k]); } });
          if (L === meu) salvar();
          return passo(i + 8);
        });
      }
      return passo(0);
    });
  }
  // o que já foi traduzido entra direto, sem piscar o original
  function aplicarGuardada(meu, cap) {
    var copia = cap.no.cloneNode(true), lista = unidades(copia, []), mem = memoriaDe(meu).mem;
    var t = lista.map(function (u) { return mem[chaveDe(meu.de, u.t)]; });
    if (!lista.length || t.some(function (x) { return x === undefined; })) return;
    lista.forEach(function (u, k) { aplicarUnidade(u, t[k]); });
    cap.no = copia; cap.traduzida = true;
  }
  // a parte aparece no original na hora e troca pela tradução quando fica pronta
  function traduzirCap(meu, i, cap, orig) {
    var atual = orig;   // muda a cada leva de parágrafos mostrada
    function vivo() { return L === meu && meu.trad && meu.caps && meu.caps[i] === cap && cap.no === atual; }
    if (!vivo()) return;
    var copia = orig.cloneNode(true), lista = unidades(copia, []);
    if (!lista.length) return;
    function mostrar(mapa, fim) {
      var copia = orig.cloneNode(true);
      unidades(copia, []).forEach(function (u) { var t = mapa.get(u.t); if (fim || t !== u.t) aplicarUnidade(u, t); });
      cap.no = atual = copia;
      var s = window.getSelection && window.getSelection();
      if (fim || !s || s.isCollapsed || !L.fluxo.contains(s.anchorNode)) redesenharTraducao(meu, i);
    }
    traduzirTextos(meu, lista.map(function (u) { return u.t; }), vivo, function (f, mapa) {
      if (f > 0) mostrar(mapa, false);
      if (meu.cap === i) aviso('Traduzindo… ' + Math.round(f * 100) + '%', 60000);
    }, cap.antes).then(function (mapa) {
      if (vivo()) mostrar(mapa, true);
    }).catch(function (e) {
      if (!vivo()) return;
      var no = atual.cloneNode(true);   // o que já foi traduzido fica
      no.insertBefore(h('div', { class: 'lv-semtexto' }, [h('p', { text: 'Trecho não traduzido. ' + ((e && e.message) || '') }), h('button', { type: 'button', class: 'lv-bt', 'data-retraduzir': '1' }, ['Tentar de novo'])]), no.firstChild);
      cap.no = atual = no; cap.falhou = false; redesenharTraducao(meu, i); cap.falhou = true;
    });
  }
  // a tradução muda o tamanho do texto: guarda o parágrafo que está no alto da tela e volta para ele
  function paragrafos(no) {
    return Array.prototype.filter.call(no.querySelectorAll('p,li,h1,h2,h3,h4,h5,h6,blockquote,td,dt,dd,figcaption'), function (e) { return !e.closest('.lv-semtexto'); });
  }
  function inicioDe(no, el) {
    var nos = nosDeTexto(no), soma = 0;
    for (var k = 0; k < nos.length && !el.contains(nos[k]); k++) soma += nos[k].length;
    return soma;
  }
  function ancoraDaTela() {
    var no = L.fluxo && L.fluxo.firstChild;
    if (!no) return null;
    var off = deslocamentoVisivel(), lista = paragrafos(no), achada = null;
    if (!off) return null;
    for (var k = 0; k < lista.length; k++) {
      var ini = inicioDe(no, lista[k]);
      if (ini > off) break;
      achada = { k: k, parte: Math.min(1, (off - ini) / Math.max(1, lista[k].textContent.length)) };
    }
    return achada;
  }
  function offDaAncora(a) {
    var no = L.fluxo.firstChild, el = paragrafos(no)[a.k];
    return el ? inicioDe(no, el) + Math.floor(a.parte * Math.max(0, el.textContent.length - 1)) : 0;
  }
  function redesenharTraducao(meu, i) {
    if (meu.cap !== i) return;
    U.aviso.hidden = true; U.sel.hidden = true;
    var a = ancoraDaTela();
    exibirCapitulo(i, a ? { ancora: a } : { off: 0 }, ++meu.ficha);
  }
  // o que o mascote mostra na tela, em qualquer direção: para 'pt', ou do português para 'en' e 'es'
  function traduzirDoMascote(linhas, para) {
    var tudo = linhas.join('\n');
    var de = para === 'pt' ? (N.idiomaDoTexto(tudo) || (L && L.de !== 'pt' && L.de) || 'en') : 'pt';
    if (de === para) de = 'en';
    function nuvem() {
      if (N.temDocumento(tudo) || (window.Paulus && window.Paulus.temDadoPessoal && window.Paulus.temDadoPessoal(tudo))) return Promise.reject(new Error('Parece haver dado pessoal: não envio para traduzir.'));
      return motorNuvem(de, false, para === 'pt' ? '' : para).then(function (t) { return t(linhas); });
    }
    if (!self.Translator) return nuvem();
    return motorAparelho(de, para).then(function (t) { return t(linhas); }).catch(nuvem);
  }
  function traduzirTrecho(texto) {
    var meu = L, t = texto.slice(0, 3000);
    U.sel.hidden = true;
    var de = meu.de || N.idiomaDoTexto(t) || 'en';
    if (!autorizar()) return;
    if ((viaIA() || !self.Translator) && N.temDocumento(t)) return aviso('Há número de documento no trecho: ele não é enviado.', 6000);
    var saida = h('p', { text: 'Traduzindo…', role: 'status' });
    abrirPainel('Tradução', [saida, bot('Copiar', function () { if (navigator.clipboard) navigator.clipboard.writeText(saida.textContent).then(function () { aviso('Copiado.'); }); }), h('p', { class: 'lv-nada', text: t })]);
    motor(de).then(function (traduzir) { return traduzir([t]); }).then(function (r) { saida.textContent = r[0] || t; }, function (e) { saida.textContent = (e && e.message) || 'Não consegui traduzir.'; });
  }

  // ----- ligar, desligar e ajustar -----
  function pintarTraducao() {
    if (!L) return;
    var t = !!L.trad, rot = t ? 'Ver o texto original' : 'Traduzir para português';
    U.btTrad.title = rot; U.btTrad.setAttribute('aria-label', rot); U.btTrad.setAttribute('aria-pressed', String(t));
    L.idioma = t ? 'pt' : (L.de || L.idiomaLivro);   // a voz acompanha o que está na tela
    U.palco.setAttribute('lang', t ? 'pt-BR' : (L.idioma || 'pt-BR'));
  }
  function amostra(meu) {
    var texto = '';
    var total = meu.doc ? meu.doc.numPages : meu.caps.length;
    function ler(n) {
      if (n >= Math.min(total, 12) || texto.length > 3000) return Promise.resolve(texto);
      var p = meu.doc ? meu.doc.getPage(n + 1).then(function (pg) { return pg.getTextContent(); }).then(function (c) { return c.items.map(function (i) { return i.str || ''; }).join(' '); })
        : corpoDoCap(meu, n).then(function (no) { return no.textContent; });
      return p.then(function (t) { texto += ' ' + t.slice(0, 2000); return ler(n + 1); });
    }
    return ler(0);
  }
  // descobre o idioma pelo texto; só oferece a tradução quando não é português
  function prepararTraducao(meu) {
    meu.idiomaLivro = meu.idioma;
    meu.de = meu.b.tradDe || '';
    meu.trad = !!(meu.b.traduzir && meu.de);
    U.btTrad.hidden = !meu.de;   // livro em português não ocupa o alto da tela com o botão
    if (meu.de) { pintarTraducao(); return; }
    amostra(meu).then(function (texto) {
      if (L !== meu || meu.de) return;
      var meta = String(meu.idiomaLivro || '').slice(0, 2).toLowerCase();
      var de = N.idiomaDoTexto(texto) || (meta === 'pt' || NOMES_IDIOMA[meta] ? meta : '');
      if (de === 'pt') return;
      U.btTrad.hidden = false;
      if (!de) return;
      meu.de = de; pintarTraducao();
      U.ofertaTexto.textContent = 'Este livro está em ' + NOMES_IDIOMA[de] + '.';
      U.oferta.hidden = false;
      // "Sempre": traduz sozinho quando não precisa de gesto (pacote já baixado, ou envio ao Worker já aceito)
      if (!pref.traduzirSempre) return;
      var pronto = !viaIA() && self.Translator ? self.Translator.availability({ sourceLanguage: de, targetLanguage: 'pt' }).then(function (d) { return d === 'available'; }, function () { return false; }) : Promise.resolve(pref.traduzirNuvem);
      return pronto.then(function (ok) { if (ok && L === meu && !meu.trad) alternarTraducao(); });
    }).catch(function () { if (L === meu) U.btTrad.hidden = false; /* sem texto legível */ });
  }
  // capítulos novos: o que ainda estiver chegando do modo anterior cai nos antigos
  function recarregarPartes() {
    var fr = L.vista ? (pref.modo === 'rolagem' ? L.vista.scrollTop / Math.max(1, L.vista.scrollHeight - L.vista.clientHeight) : L.pagina / Math.max(1, L.paginas - 1)) : 0;
    (L.caps || []).forEach(soltarCap); L.usados = [];
    L.caps = L.caps.map(function (c) { return { caminho: c.caminho, fixo: c.fixo, no: null }; });
    montarCapitulo(L.cap, { fracao: fr || 0 });
  }
  function alternarTraducao() {
    if (!L) return;
    U.oferta.hidden = true;
    if (!L.de) { painelAjustes(); return aviso('Escolha o idioma do livro em Tradução.', 6000); }
    if (!L.trad && !autorizar()) return;   // recusou o envio: fica no original
    if (!L.trad) motor(L.de).catch(function (e) { aviso(e.message, 8000); });   // ainda dentro do gesto
    pararVoz(); fecharAchados(); fecharPainel(); U.sel.hidden = true; U.aviso.hidden = true;
    L.trad = !L.trad; L.b.traduzir = L.trad; L.b.tradDe = L.de; pintarTraducao();
    if (L.b.tipo === 'pdf' && L.trad && !L.texto) { L.voltarPaginas = true; alternarTexto(); }
    else if (L.b.tipo === 'pdf' && !L.trad && L.voltarPaginas) { L.voltarPaginas = false; alternarTexto(); }
    else recarregarPartes();
    salvar();
  }
  function grupoTraducao(filhos) {
    function grupo(rotulo, opcoes, atual, fn) {
      return h('div', { class: 'lv-grupo' }, [h('span', { class: 'lv-grot', text: rotulo }), h('div', { class: 'lv-linha' }, opcoes.map(function (o) {
        return h('button', { type: 'button', class: 'lv-chip', 'aria-pressed': String(atual === o[0]), text: o[1], onclick: function () { fn(o[0]); guardarPref(); salvar(); U.painel.hidden = true; painelAjustes(); } });
      }))]);
    }
    function refazer() { if (L.trad) recarregarPartes(); }
    filhos.push(grupo('Tradução: idioma do livro', Object.keys(NOMES_IDIOMA).map(function (k) { return [k, NOMES_IDIOMA[k]]; }), L.de, function (v) { L.de = L.b.tradDe = v; motorP = null; U.btTrad.hidden = false; pintarTraducao(); refazer(); }));
    if (endpointPaulus()) filhos.push(grupo('Tradução: qualidade', [['alta', 'Caprichada (IA)'], ['rapida', 'Rápida']], pref.tradQualidade, function (v) { pref.tradQualidade = v; motorP = null; if (autorizar()) refazer(); }));
    filhos.push(grupo('Tradução: mostrar', [[false, 'Só português'], [true, 'Com o original']], pref.bilingue, function (v) { pref.bilingue = v; refazer(); }));
    filhos.push(grupo('Traduzir sozinho', [[false, 'Perguntar'], [true, 'Sempre']], pref.traduzirSempre, function (v) { pref.traduzirSempre = v; }));
    if (L.b.trad) filhos.push(bot('Refazer a tradução deste livro', function () { delete L.b.trad; salvar(); refazer(); fecharPainel(); }));
  }

  // ---------- OCR de página escaneada, no próprio aparelho (mesma pasta tesseract/ da Central de PDF) ----------
  var ocrP = null;
  function leitorOcr() {
    if (ocrP) return ocrP;
    var base = new URL('tesseract/', document.baseURI).href;
    ocrP = carregarScript(base + 'tesseract.min.js', 'Tesseract').then(function (T) {
      return T.createWorker('por', 1, { workerPath: base + 'worker.min.js', corePath: base + 'core', langPath: base + 'lang', workerBlobURL: false, gzip: true });
    });
    ocrP.catch(function () { ocrP = null; });
    return ocrP;
  }
  // desenha a página e reconhece o texto da imagem
  function ocrDaPagina(meu, n) {
    return meu.doc.getPage(n).then(function (pg) {
      meu.giro = L === meu ? L.giro : meu.giro;
      var base = vpDe(pg, 1), vp = vpDe(pg, Math.min(2.5, Math.sqrt((modesto() ? 3e6 : 6e6) / (base.width * base.height))));
      var c = h('canvas', { width: Math.floor(vp.width), height: Math.floor(vp.height) }), x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      return pg.render({ canvasContext: x, canvas: c, viewport: vp }).promise.then(leitorOcr).then(function (w) { return w.recognize(c); })
        .then(function (r) {
          var d = r.data || {}, linhas = N.linhasDoOcr(d.lines, c.width, c.height);
          c.width = c.height = 0;
          return { texto: String(d.text || '').trim().slice(0, 20000), confianca: d.confidence || 0, pos: { g: meu.giro || 0, l: linhas } };
        });
    });
  }
  // o texto reconhecido entra na busca, no texto ajustável e nas ferramentas de estudo
  function guardarOcr(meu, n, r) {
    (meu.b.ocr = meu.b.ocr || {})[n] = r.texto;
    (meu.b.ocrPos = meu.b.ocrPos || {})[n] = r.pos;
    delete meu.textos[n]; if (meu.textosCap) delete meu.textosCap[n - 1]; meu.estudo = null;
    if (meu.texto && meu.caps[n - 1]) { soltarCap(meu.caps[n - 1]); if (meu.cap === n - 1) montarCapitulo(n - 1, { off: 0 }); }
    salvarJa();
    // a página que está na tela ganha a camada para selecionar e grifar
    if (L === meu && !meu.texto && paginasVisiveis().indexOf(n) >= 0) { meu.refazer = false; desenharPdf(); }
  }
  // páginas sem texto (folha escaneada): reconhece uma a uma, guardando cada uma, para poder parar e continuar depois
  function reconhecerTudo(paginas) {
    var meu = L;
    if (meu.ocrLote) return;
    var lote = meu.ocrLote = { feitas: 0, total: paginas.length, fracas: [], parar: false, erro: false, andou: null, trava: null, aoFim: [] };
    if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (t) { if (meu.ocrLote === lote) lote.trava = t; else t.release(); }, function () { /* sem a trava */ });
    function fim() {
      if (lote.trava) lote.trava.release();
      meu.ocrLote = null; meu.ultimoLote = lote;
      lote.aoFim.forEach(function (f) { f(); });
      if (L !== meu) return;
      if (!U.painel.hidden && U.painel.classList.contains('estudo')) painelEstudo();
      else if (!lote.erro) aviso(lote.parar ? 'Reconhecimento interrompido. O que foi lido está guardado.' : 'Texto das páginas reconhecido.', 6000);
    }
    (function proxima() {
      if (L !== meu || lote.parar || lote.feitas >= lote.total) return fim();
      var n = paginas[lote.feitas];
      if (lote.andou) lote.andou();
      ocrDaPagina(meu, n).then(function (r) {
        if (L !== meu) return fim();
        if (r.texto && r.confianca < 60) lote.fracas.push(n);
        guardarOcr(meu, n, r);   // página em branco fica anotada como lida, para não repetir
        lote.feitas++; setTimeout(proxima, 0);
      }).catch(function () { lote.erro = true; fim(); });
    })();
  }
  function reconhecerPagina(n, botao) {
    var meu = L;
    botao.disabled = true; botao.textContent = 'Reconhecendo… pode levar um minuto';
    ocrDaPagina(meu, n).then(function (r) {
      var t = r.texto;
      if (L !== meu) return;
      if (!t) { botao.textContent = 'Nenhum texto encontrado nesta página'; return; }
      guardarOcr(meu, n, r);
    }).catch(function () {
      if (L !== meu) return;
      botao.disabled = false; botao.textContent = 'Tentar o OCR de novo';
      aviso('Não consegui usar o OCR. Abra uma vez com internet para baixar o leitor de imagem.', 7000);
    });
  }

  // Até a 0.135.0 o grifo feito na página do PDF era guardado sem o número da página: acha a página pelo texto.
  function recuperarGrifos(doc) {
    var meu = L; if (!meu || meu.doc !== doc) return;
    var soltos = (meu.b.grifos || []).filter(function (g) { return g.pag === 0 && g.texto; }), n = 1;
    if (!soltos.length) return;
    (function proxima() {
      if (L !== meu || n > doc.numPages || !soltos.length) return;
      var p = n++;
      textoDaPagina(p).then(function (t) {
        if (L !== meu) return;
        var antes = soltos.length;
        soltos = soltos.filter(function (g) { if (!N.acharTrecho(t, g.texto)) return true; g.pag = p; return false; });
        if (soltos.length < antes) { salvar(); if (paginasVisiveis().indexOf(p) >= 0) repintarGrifos(); }
        ocioso(proxima);
      }, function () { ocioso(proxima); });
    })();
  }

  // grifo guardado pelo texto (feito no texto ajustável): aparece na página original por cima da camada de texto
  function marcarGrifosNaCamada(el) {
    var camada = el.querySelector('.textLayer'); if (!camada || !L) return;
    desfazerMarcas(camada, 'mark.lv-grifo');
    var n = +el.getAttribute('data-p');
    (L.b.grifos || []).forEach(function (g) {
      if (g.pag === n && !(g.rects && g.rects.length)) marcarNaCamada(camada, g.texto, 'lv-grifo ' + g.cor, g.id, true);
    });
  }
  function desfazerMarcas(onde, seletor) {
    Array.prototype.forEach.call(onde.querySelectorAll(seletor), function (m) { var p = m.parentNode; while (m.firstChild) p.insertBefore(m.firstChild, m); p.removeChild(m); p.normalize(); });
  }

  // ---------- links dentro do PDF ----------
  function linksDaPagina(pg, vp, el) {
    var meu = L;
    pg.getAnnotations().then(function (as) {
      if (L !== meu || !el.isConnected) return;
      as.forEach(function (a) {
        if (a.subtype !== 'Link' || (!a.dest && !(a.url && /^(https?:|mailto:)/i.test(a.url)))) return;
        var r = vp.convertToViewportPoint(a.rect[0], a.rect[1]).concat(vp.convertToViewportPoint(a.rect[2], a.rect[3]));
        var at = { class: 'lv-link', style: 'left:' + Math.min(r[0], r[2]) + 'px;top:' + Math.min(r[1], r[3]) + 'px;width:' + Math.abs(r[2] - r[0]) + 'px;height:' + Math.abs(r[3] - r[1]) + 'px' };
        if (a.dest) {
          at.href = '#'; at['aria-label'] = 'Ir para a parte indicada';
          at.onclick = function (e) {
            e.preventDefault(); e.stopPropagation();
            var d = typeof a.dest === 'string' ? meu.doc.getDestination(a.dest) : Promise.resolve(a.dest);
            d.then(function (x) { return x && x[0] !== undefined ? (typeof x[0] === 'number' ? x[0] : meu.doc.getPageIndex(x[0])) : null; }).then(function (i) { if (L === meu && typeof i === 'number') { guardarSalto(); irPdf(i + 1); } }, function () { aviso('Este link está quebrado.'); });
          };
        } else { at.href = a.url; at.target = '_blank'; at.rel = 'noopener noreferrer'; at['aria-label'] = a.url; }
        el.appendChild(h('a', at));
      });
    }, function () { /* sem anotações */ });
  }

  // ---------- zoom com dois dedos no PDF ----------
  var pincando = false;
  function ligarPinca(vista) {
    var d0 = 0, f = 1, meio = null;
    function dist(t) { return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY); }
    vista.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 2) return;
      d0 = dist(e.touches); f = 1; pincando = true;
      var x = (e.touches[0].clientX + e.touches[1].clientX) / 2, y = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      meio = ancorar(x, y);
      if (vista.firstChild) { var r = vista.firstChild.getBoundingClientRect(); vista.firstChild.style.transformOrigin = (x - r.left) + 'px ' + (y - r.top) + 'px'; }
    }, { passive: true });
    vista.addEventListener('touchmove', function (e) {
      if (!d0 || e.touches.length !== 2) return;
      e.preventDefault(); f = dist(e.touches) / d0;
      if (vista.firstChild) vista.firstChild.style.transform = 'scale(' + Math.min(4 / L.zoom, Math.max(0.5 / L.zoom, f)) + ')';
    }, { passive: false });
    function fim(e) {
      if (e.touches.length) return;
      setTimeout(function () { pincando = false; }, 50);
      if (!d0) return;
      d0 = 0;
      if (Math.abs(f - 1) < 0.05) { if (vista.firstChild) vista.firstChild.style.transform = ''; return; }
      zoomPdf(f, undefined, undefined, meio);
    }
    vista.addEventListener('touchend', fim, { passive: true }); vista.addEventListener('touchcancel', fim, { passive: true });
  }

  // ---------- perguntar ao Paulus: leva o trecho para a caixa de conversa; quem envia é você ----------
  function perguntar(t) {
    var q = document.getElementById('q');
    if (!q) return aviso('A conversa não está disponível aqui.');
    var trecho = String(t).replace(/\s+/g, ' ').trim().slice(0, 1200);
    mostrar(false);
    q.value = 'Explique este trecho: "' + trecho + '"';
    q.dispatchEvent(new Event('input', { bubbles: true }));
    setTimeout(function () { q.focus(); }, 60);
  }

  // ---------- leitura em voz alta ----------
  var V = null, trava = null;
  // tela acesa durante a leitura; solta sozinha após 10 minutos sem toque, para poupar bateria
  var travaLer = null, pedindo = false;
  function telaDeLeitura() {
    var quer = !!(L && aberto && pref.acesa && !document.hidden && Date.now() - ultimoGesto < 600000);
    if (!quer) { if (travaLer) { travaLer.release().catch(function () { /* ok */ }); travaLer = null; } return; }
    if (pedindo || (travaLer && !travaLer.released) || !navigator.wakeLock) return;
    pedindo = true;
    navigator.wakeLock.request('screen').then(function (t) { pedindo = false; travaLer = t; telaDeLeitura(); }, function () { pedindo = false; });
  }
  function manterAcesa(liga) {
    if (!liga) { if (trava) { trava.release().catch(function () { /* ok */ }); trava = null; } return; }
    if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (t) { if (V && V.tocando) trava = t; else t.release(); }, function () { /* sem permissão */ });
  }
  function escolherVoz(lingua) {
    var vs = window.speechSynthesis.getVoices(), pre = (lingua || 'pt').slice(0, 2).toLowerCase();
    var doIdioma = vs.filter(function (v) { return v.lang.toLowerCase().indexOf(pre) === 0; });
    var escolhida = doIdioma.filter(function (v) { return v.name === pref.voz; })[0];
    if (escolhida) return escolhida;
    // voz do próprio aparelho primeiro: as "online" mandam o texto para fora
    return doIdioma.filter(function (v) { return v.localService && /br/i.test(v.lang); })[0] || doIdioma.filter(function (v) { return v.localService; })[0] || doIdioma[0] || null;
  }
  function iniciarVoz(desde) {
    if (!L) return;
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return aviso('Este navegador não tem leitura em voz alta.');
    pararVoz();
    V = { i: 0, frases: [], tocando: true, vez: 0 };
    U.vozVel.value = String(pref.vel || 1); U.vozBarra.hidden = false; U.retorno.hidden = true; armarSono();
    prepararVoz(typeof desde === 'number' ? desde : null);
  }
  var sonoT = 0;
  function armarSono() {
    clearTimeout(sonoT);
    if (V && pref.dormir) sonoT = setTimeout(function () { if (V && V.tocando) alternarVoz(); aviso('Leitura pausada pelo temporizador.', 6000); }, pref.dormir * 60000);
  }
  function prepararVoz(desde, doFim) {
    var meu = L, v = V;
    function comecar(frases, inicio) {
      if (L !== meu || V !== v) return;
      v.frases = frases; v.i = doFim ? Math.max(0, frases.length - 1) : inicio;
      if (v.tocando) falar(); else destacarFala();
    }
    if (ehPdf()) {
      v.pag = v.pag || L.pag;
      textoDaPagina(v.pag).then(function (t) {
        var f = N.frases(N.textoCorrido(t));
        if (!f.length && v.pag < meu.doc.numPages && (v.vazias = (v.vazias || 0) + 1) < 5) { v.pag++; return prepararVoz(null); }
        if (!f.length) { pararVoz(); return aviso('Não há texto para ler aqui. PDF escaneado precisa de OCR.'); }
        v.vazias = 0; if (paginasVisiveis().indexOf(v.pag) < 0) irPdf(v.pag); comecar(f, 0);
      });
      return;
    }
    var f = N.frases(L.fluxo.firstChild.textContent), off = desde === null || desde === undefined ? (L.b.pos ? L.b.pos.off : 0) : desde, i = 0;
    while (i < f.length - 1 && f[i].fim <= off) i++;
    // parte sem nada para ler (capa, página só com imagem): segue adiante
    if ((!f.length || L.fluxo.firstChild.querySelector('.lv-semtexto')) && L.cap < L.caps.length - 1 && (v.vazias = (v.vazias || 0) + 1) < 5) {
      return void montarCapitulo(L.cap + 1, { off: 0 }).then(function () { if (V === v) prepararVoz(0); });
    }
    if (!f.length || L.fluxo.firstChild.querySelector('.lv-semtexto')) { pararVoz(); return aviso('Não há texto para ler aqui. Em página escaneada, use o OCR.'); }
    v.vazias = 0;
    comecar(f, i);
  }
  function limparFala() {
    Array.prototype.forEach.call(U.palco.querySelectorAll('mark.lv-fala'), function (m) { var p = m.parentNode; while (m.firstChild) p.insertBefore(m.firstChild, m); p.removeChild(m); p.normalize(); });
  }
  function destacarFala() {
    limparFala();
    if (!V || !L) return;
    var f = V.frases[V.i]; if (!f) return;
    if (ehPdf()) {
      var camada = U.palco.querySelector('.lv-folha[data-p="' + V.pag + '"] .textLayer'), m = camada && marcarNaCamada(camada, f.texto, 'lv-fala');
      if (m) m.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      return;
    }
    irOffSeForaDaTela(f.ini);
    envolver(L.fluxo.firstChild, f.ini, f.fim, { class: 'lv-fala' });
  }
  function irOffSeForaDaTela(off) {
    var r = intervalo(L.fluxo.firstChild, off, off + 1), c = r && r.getClientRects()[0];
    if (!c) return;
    var v = L.vista.getBoundingClientRect();
    var fora = pref.modo === 'rolagem' ? c.top < v.top || c.bottom > v.bottom - 90 : Math.floor((c.left - L.fluxo.getBoundingClientRect().left + 2) / L.passo) !== L.pagina;
    if (fora) { irOff(off); anotarPosicao(off); }
  }
  function pintarBotaoVoz() {
    if (U.mascote) U.mascote.falando(!!(V && V.tocando));   // o mascote acompanha a leitura em voz alta
    var n = V && V.tocando ? 'pausar' : 'tocar', rot = n === 'pausar' ? 'Pausar a leitura' : 'Continuar a leitura';
    limpar(U.vozTocar).appendChild(icone(n)); U.vozTocar.title = rot; U.vozTocar.setAttribute('aria-label', rot);
  }
  function falar() {
    if (!V || !V.frases.length) return;
    var v = V, vez = ++v.vez, f = v.frases[v.i];
    window.speechSynthesis.cancel();
    v.tocando = true; pintarBotaoVoz(); manterAcesa(!trava); destacarFala();
    var u = new SpeechSynthesisUtterance(f.texto), voz = escolherVoz(L.idioma);
    if (voz) { u.voice = voz; u.lang = voz.lang; } else u.lang = L.idioma || 'pt-BR';
    u.rate = pref.vel || 1;
    u.onend = function () { if (V === v && v.vez === vez && v.tocando) pularFrase(1); };
    u.onerror = function (e) { if (V === v && v.vez === vez && e.error !== 'interrupted' && e.error !== 'canceled') { v.tocando = false; pintarBotaoVoz(); aviso('A voz do aparelho não respondeu.'); } };
    v.fala = u;   // guarda a referência: o Chrome descarta a fala sem ela e nunca avisa o fim
    window.speechSynthesis.speak(u);
  }
  function pularFrase(d) {
    if (!V) return;
    var i = V.i + d;
    if (i >= 0 && i < V.frases.length) { V.i = i; if (V.tocando) falar(); else destacarFala(); return; }
    V.vez++; window.speechSynthesis.cancel();
    if (ehPdf()) {
      var p = V.pag + d;
      if (p < 1 || p > L.doc.numPages) return fimDaVoz(d);
      V.pag = p; V.frases = []; return prepararVoz(null, d < 0);
    }
    var cap = L.cap + d;
    if (cap < 0 || cap >= L.caps.length) return fimDaVoz(d);
    V.frases = []; var v = V;
    montarCapitulo(cap, d < 0 ? { fim: true } : { off: 0 }).then(function () { if (V === v) prepararVoz(0, d < 0); });
  }
  function fimDaVoz(d) { if (d > 0) concluir(); pararVoz(); }
  function alternarVoz() {
    if (!V) return;
    if (V.tocando) { V.tocando = false; V.vez++; window.speechSynthesis.cancel(); manterAcesa(false); pintarBotaoVoz(); }
    else { V.tocando = true; falar(); }
  }
  function pararVoz() {
    if (!V) return;
    V = null; clearTimeout(sonoT); window.speechSynthesis.cancel(); manterAcesa(false);
    U.vozBarra.hidden = true; if (L) limparFala();
    pintarBotaoVoz();
  }

  // ---------- resumo e ferramentas de estudo (leitor-estudo.js): tudo no aparelho, sem IA ----------
  var ABAS_ESTUDO = [['resumo', 'Resumir'], ['ir', 'Ir para'], ['perguntar', 'Perguntar'], ['nomes', 'Nomes e conceitos'], ['ref', 'Referências']];
  // sem texto nenhum (ou só um número), ou pouco texto sobre uma imagem de página inteira
  function ehFolhaEscaneada(pg, ps) {
    if (E.semTexto(ps)) return Promise.resolve(true);
    if (N.letrasDe(ps) >= 400) return Promise.resolve(false);
    return Promise.all([pdfjs(), pg.getOperatorList()]).then(function (r) { return N.folhaEmImagem(r[1], r[0].OPS); }, function () { return false; });
  }
  // o texto do livro, por página (PDF) ou capítulo (EPUB e TXT), sempre no original; lido uma vez e guardado enquanto o livro está aberto
  function coletarTexto(andou) {
    var meu = L;
    if (meu.estudo) return Promise.resolve(meu.estudo);
    if (meu.coletando) { meu.andou = andou; return meu.coletando; }
    meu.andou = andou;
    var pdf = meu.b.tipo === 'pdf', total = pdf ? meu.doc.numPages : meu.caps.length, unidades = [], pendentes = [], semPos = [];
    function uma(i) {
      if (pdf) return meu.doc.getPage(i + 1).then(function (pg) {
        return pg.getTextContent().then(function (c) {
          var ps = N.paragrafosDoPdf(c.items);
          return ehFolhaEscaneada(pg, ps).then(function (imagem) {
            if (imagem) {
              var lido = meu.b.ocr && meu.b.ocr[i + 1];
              if (lido === undefined) pendentes.push(i + 1);
              else if (N.ocrTrazMais(ps, lido)) { ps = E.blocosDoOcr(lido); if (!(meu.b.ocrPos && meu.b.ocrPos[i + 1])) semPos.push(i + 1); }
            }
            return pg.getAnnotations().then(N.textoDasAnotacoes, function () { return []; });
          }).then(function (extras) {
            if (L === meu && paginasVisiveis().indexOf(i + 1) < 0) pg.cleanup();
            return ps.concat(extras);
          });
        });
      });
      var cap = meu.caps[i];
      var no = cap.fixo ? Promise.resolve(cap.fixo) : meu.zip.txt(cap.caminho).then(function (t) { return converter(meu, cap, t, function () { return '#'; }); });
      return no.then(E.blocosDoNo);
    }
    meu.coletando = new Promise(function (ok, falha) {
      var i = 0;
      (function proxima() {
        if (L !== meu) return falha(new Error('Livro fechado.'));
        if (i >= total) { meu.estudo = unidades; meu.semTextoEm = pendentes; meu.semPosicaoEm = semPos; meu.coletando = null; return ok(unidades); }
        var n = i++;
        uma(n).catch(function () { return []; }).then(function (blocos) {
          unidades.push({ i: n, blocos: blocos });
          if (meu.andou) meu.andou(i, total);
          if (i % 6) proxima(); else setTimeout(proxima, 0);
        });
      })();
    });
    return meu.coletando;
  }
  // sumário do livro traduzido para "unidade e bloco"
  function entradasDoSumario(unidades) {
    var pdf = L.b.tipo === 'pdf';
    if (L.semSumario) return [];
    return (L.sumario || []).map(function (s) {
      var u = pdf ? (s.pag ? s.pag - 1 : -1) : L.caps.map(function (c) { return c.caminho; }).indexOf(s.caminho), b = 0;
      if (u >= 0 && unidades[u]) {
        var blocos = unidades[u].blocos, alvo = N.semAcento(s.titulo).replace(/\s+/g, ' ').trim();
        for (var k = 0; k < blocos.length; k++) {
          if (pdf ? N.semAcento(blocos[k].t).indexOf(alvo) === 0 : s.frag && (blocos[k].ids || []).indexOf(s.frag) >= 0) { b = k; break; }
        }
      }
      return { titulo: s.titulo, nivel: s.nivel, u: u, b: b };
    });
  }
  function lugarDe(u) {
    if (L.b.tipo !== 'pdf') return tituloDoCapitulo(u) || 'parte ' + (u + 1);
    var r = L.rotulos && L.rotulos[u];
    return 'p. ' + (u + 1) + (r && r !== String(u + 1) ? ' (impressa ' + r + ')' : '');
  }
  // leva até a frase e a destaca; sem frase, vai ao começo da página ou do capítulo
  function irParaTrecho(u, frase) {
    var meu = L, curto = frase ? frase.split(' ').slice(0, 7).join(' ') : '';
    guardarSalto(); fecharPainel(); fecharAchados();
    if (ehPdf()) {
      if (curto) { L.realce = curto; L.realcePag = u + 1; L.mostrarAchado = true; L.refazer = true; }
      return irPdf(u + 1);
    }
    if (!curto) return montarCapitulo(u, { off: 0 });
    return corpoDoCap(meu, u).then(function (no) {
      if (L !== meu) return;
      var a = N.acharTrecho(no.textContent, curto);
      return montarCapitulo(u, a ? { achado: a } : { off: 0 });
    });
  }
  function frasesNaTela(frases, semLugar) {
    return frases.map(function (f) { return h('button', { type: 'button', class: 'lv-item', onclick: function () { irParaTrecho(f.u, f.orig || f.t); } }, [h('span', { text: f.t }), pref.bilingue && f.orig ? h('small', { class: 'lv-fonte', lang: L.de, text: f.orig }) : null, f.conferir ? h('small', { class: 'lv-alerta', text: 'Confira os números no original.' }) : null, semLugar ? null : h('small', { text: lugarDe(f.u) })]); });
  }
  // ----- resumo de texto em outra língua: sai em português (ou no original, se a pessoa preferir) -----
  function resumoTraduz(meu) { return !!meu.de && meu.de !== 'pt' && !pref.resumoOriginal; }
  function prepararResumoPt(meu) {
    if (!resumoTraduz(meu) || meu.semEnvio) return false;
    if (!autorizar()) { meu.semEnvio = true; return false; }
    motor(meu.de).catch(function () { /* o erro aparece junto do resumo */ });
    return true;
  }
  // chama seguir(tr, traduzido): tr(texto) devolve a tradução, ou o próprio texto quando não há
  function emPortugues(onde, textos, seguir) {
    var meu = L, igual = function (t) { return t; };
    if (!resumoTraduz(meu)) return seguir(igual, false);
    function original(porque) { seguir(igual, false); onde.insertBefore(h('p', { class: 'lv-nada', role: 'status', text: porque }), onde.firstChild); }
    if (meu.semEnvio || !autorizar()) { meu.semEnvio = true; return original('Resumo no original: o envio para tradução não foi aceito. Para aceitar, toque em "Em português".'); }
    function vivo() { return L === meu && onde.isConnected; }
    var status = onde.appendChild(h('p', { class: 'lv-nada', role: 'status', text: 'Traduzindo o resumo…' }));
    traduzirTextos(meu, textos.filter(function (t) { return t && N.ehTraduzivel(t); }), vivo, function (f) { status.textContent = 'Traduzindo o resumo… ' + Math.round(f * 100) + '%'; }).then(function (mapa) {
      if (!vivo()) return;
      status.remove();
      seguir(function (t) { return mapa.get(t) || t; }, true);
    }, function (e) { if (!vivo()) return; status.remove(); original('Não consegui traduzir: ' + ((e && e.message) || 'tente de novo.')); });
  }
  function frasesPt(frases, tr) { return frases.map(function (f) { var t = tr(f.t); return t === f.t ? f : { t: t, u: f.u, orig: f.t, conferir: N.numerosSumidos(f.t, t).length > 0 }; }); }
  function chavesPt(chaves, tr) { return chaves.map(function (c) { return { termo: tr(c.termo), orig: c.termo, vezes: c.vezes }; }); }
  function textosDe(frases) { return frases.map(function (f) { return f.t; }); }
  function termosDe(chaves) { return chaves.map(function (c) { return c.termo; }); }
  function subtitulo(t) { return h('h4', { class: 'lv-sub', text: t }); }
  function fichas(chaves) {
    return h('div', { class: 'lv-linha' }, chaves.map(function (c) { return h('button', { type: 'button', class: 'lv-chip', title: c.vezes + ' vezes', text: c.termo, onclick: function () { painelBusca(c.orig || c.termo); } }); }));
  }
  function acoesDoResumo(nome, secoes, traduzido) {
    var titulo = nome + ' — ' + L.b.titulo, md = E.markdown(titulo, secoes, lugarDe);
    if (traduzido) md += '\n_Traduzido automaticamente do ' + NOMES_IDIOMA[L.de] + '. Para citar, use o texto original._\n';
    var lingua = traduzido ? 'pt-BR' : (resumoTraduz(L) ? L.de : L.idioma) || 'pt-BR';
    return h('div', { class: 'lv-linha' }, [
      bot('Copiar', function () { (navigator.clipboard ? navigator.clipboard.writeText(md) : Promise.reject()).then(function () { aviso('Resumo copiado.'); }, function () { aviso('Não consegui copiar. Use Baixar.'); }); }),
      bot('Baixar (.md)', function () { baixar(new Blob([md], { type: 'text/markdown;charset=utf-8' }), titulo.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').slice(0, 80).trim() + '.md'); }),
      window.speechSynthesis ? bot('Ouvir', function () {
        var s = window.speechSynthesis; if (s.speaking) { s.cancel(); return; }
        pararVoz();
        secoes.forEach(function (x) {
          [x.nome, x.texto].concat((x.frases || []).map(function (f) { return f.t; }), x.itens || []).forEach(function (t) {
            if (!t) return;
            N.frases(t).forEach(function (f) { var fala = new SpeechSynthesisUtterance(f.texto); fala.lang = lingua; s.speak(fala); });
          });
        });
      }) : null
    ]);
  }
  function mostrarArtigo(onde, unidades) {
    var r = E.resumoArtigo(unidades, { titulo: L.b.titulo });
    var textos = [r.autor, r.chavesDoAutor].concat(termosDe(r.chaves));
    r.partes.forEach(function (p) { textos = textos.concat(textosDe(p.frases)); });
    emPortugues(onde, textos, function (tr, traduzido) {
      var secoes = [], autor = r.autor && tr(r.autor), doAutor = r.chavesDoAutor && tr(r.chavesDoAutor), chaves = chavesPt(r.chaves, tr);
      var partes = r.partes.map(function (p) { return { nome: p.nome, frases: frasesPt(p.frases, tr) }; });
      if (autor) secoes.push({ nome: 'Resumo do próprio autor', texto: autor });
      partes.forEach(function (p) { secoes.push(p); });
      secoes.push({ nome: 'Palavras-chave', texto: doAutor || chaves.map(function (c) { return c.termo; }).join('; ') });
      onde.appendChild(h('p', { class: 'lv-grot', text: r.estat.palavras.toLocaleString('pt-BR') + ' palavras · cerca de ' + r.estat.minutos + ' min de leitura' }));
      if (!partes.length && !autor) return onde.appendChild(semTexto());
      onde.appendChild(acoesDoResumo('Resumo do artigo', secoes, traduzido));
      if (autor) { onde.appendChild(subtitulo('Resumo do próprio autor')); onde.appendChild(h('p', { class: 'lv-citado', text: autor })); }
      partes.forEach(function (p) { onde.appendChild(subtitulo(p.nome)); frasesNaTela(p.frases).forEach(function (x) { onde.appendChild(x); }); });
      onde.appendChild(subtitulo('Palavras-chave'));
      if (doAutor) onde.appendChild(h('p', { text: doAutor }));
      onde.appendChild(fichas(chaves));
    });
  }
  function mostrarLivro(onde, unidades, caps) {
    var r = E.resumoLivro(unidades, caps, { titulo: L.b.titulo });
    if (!r.visao.length && !r.capitulos.length) return onde.appendChild(semTexto());
    var textos = textosDe(r.visao).concat(termosDe(r.chaves));
    r.capitulos.forEach(function (c) { textos = textos.concat(c.titulo, textosDe(c.frases)); });
    emPortugues(onde, textos, function (tr, traduzido) {
      var visao = frasesPt(r.visao, tr), chaves = chavesPt(r.chaves, tr);
      var lista = r.capitulos.map(function (c) { return { titulo: tr(c.titulo), frases: frasesPt(c.frases, tr) }; });
      var secoes = [{ nome: 'Ideias centrais', frases: visao }].concat(lista.map(function (c) { return { nome: c.titulo, frases: c.frases }; }), [{ nome: 'Palavras-chave', texto: chaves.map(function (c) { return c.termo; }).join('; ') }]);
      onde.appendChild(h('p', { class: 'lv-grot', text: r.estat.palavras.toLocaleString('pt-BR') + ' palavras · cerca de ' + (r.estat.minutos < 60 ? r.estat.minutos + ' min' : String(Math.round(r.estat.minutos / 6) / 10).replace('.', ',') + ' h') + ' de leitura' }));
      onde.appendChild(acoesDoResumo('Resumo do livro', secoes, traduzido));
      onde.appendChild(subtitulo('Ideias centrais'));
      frasesNaTela(visao).forEach(function (x) { onde.appendChild(x); });
      onde.appendChild(subtitulo('Capítulo por capítulo'));
      lista.forEach(function (c) {
        onde.appendChild(h('details', { class: 'lv-dobra' }, [h('summary', { text: c.titulo })].concat(frasesNaTela(c.frases))));
      });
      onde.appendChild(subtitulo('Palavras-chave'));
      onde.appendChild(fichas(chaves));
    });
  }
  function mostrarCapitulo(onde, unidades, cap) {
    var r = E.resumoCapitulo(E.semRepeticoes(unidades), cap);
    if (!r.frases.length) return onde.appendChild(semTexto());
    var intervalo = /^Páginas? \d/.test(r.titulo);
    emPortugues(onde, textosDe(r.frases).concat(termosDe(r.chaves), intervalo ? [] : [r.titulo]), function (tr, traduzido) {
      var frases = frasesPt(r.frases, tr), chaves = chavesPt(r.chaves, tr);
      var secoes = [{ nome: intervalo ? r.titulo : tr(r.titulo), frases: frases }, { nome: 'Palavras-chave', texto: chaves.map(function (c) { return c.termo; }).join('; ') }];
      onde.appendChild(h('p', { class: 'lv-grot', text: r.estat.palavras.toLocaleString('pt-BR') + ' palavras · cerca de ' + r.estat.minutos + ' min de leitura' }));
      onde.appendChild(acoesDoResumo('Resumo do capítulo', secoes, traduzido));
      frasesNaTela(frases).forEach(function (x) { onde.appendChild(x); });
      onde.appendChild(subtitulo('Palavras-chave'));
      onde.appendChild(fichas(chaves));
    });
  }
  function semTexto() { return h('p', { class: 'lv-nada', text: L.b.tipo === 'pdf' ? 'Não encontrei texto suficiente. Se houver aviso de páginas sem texto no alto deste painel, toque em "Reconhecer o texto".' : 'Não encontrei texto suficiente neste trecho.' }); }

  // aviso no alto do painel quando há folhas escaneadas
  function faixaOcr(meu) {
    var lote = meu.ocrLote, faltam = meu.semTextoEm || [], ultimo = meu.ultimoLote;
    if (lote) {
      var t = h('span'), parar = bot('Parar', function () { lote.parar = true; parar.disabled = true; parar.textContent = 'Parando após esta página…'; });
      var barra = h('progress', { max: String(lote.total) });
      lote.andou = function () { t.textContent = 'Reconhecendo o texto: página ' + (lote.feitas + 1) + ' de ' + lote.total + '. Deixe o Paulus aberto.'; barra.value = lote.feitas; };
      lote.andou();
      return h('div', { class: 'lv-ocr', role: 'status' }, [t, barra, parar]);
    }
    var partes = [];
    if (ultimo && ultimo.erro) partes.push(h('span', { text: 'Não consegui usar o OCR. Abra o Paulus uma vez com internet para baixar o leitor de imagem e tente de novo.' }));
    if (faltam.length) {
      partes.push(h('span', { text: (faltam.length === 1 ? '1 página sem texto (escaneada ou só imagem): fica de fora até ser reconhecida.' : faltam.length + ' páginas sem texto (escaneadas ou só imagem): ficam de fora até serem reconhecidas.') + ' Pode levar vários segundos por página.' }));
      partes.push(bot('Reconhecer o texto (' + faltam.length + ')', function () { reconhecerTudo(faltam.slice()); painelEstudo(); }, 'lv-forte'));
    }
    var antigas = meu.semPosicaoEm || [];
    if (antigas.length && !faltam.length) {
      partes.push(h('span', { text: antigas.length + (antigas.length === 1 ? ' página foi reconhecida' : ' páginas foram reconhecidas') + ' antes, sem permitir selecionar na folha.' }));
      partes.push(bot('Reconhecer de novo', function () { reconhecerTudo(antigas.slice()); painelEstudo(); }));
    }
    if (ultimo && ultimo.fracas.length) partes.push(h('span', { text: 'Leitura difícil, confira no original: página ' + ultimo.fracas.slice(0, 15).join(', ') + (ultimo.fracas.length > 15 ? '…' : '') + '.' }));
    return partes.length ? h('div', { class: 'lv-ocr' }, partes) : null;
  }

  // texto de um arquivo que está fechado, para perguntar à estante inteira; fica na memória até fechar a aba.
  // As unidades são as mesmas do leitor aberto (página do PDF, capítulo do EPUB), para o trecho abrir no lugar certo.
  var fechados = {};
  function textoFechado(b) {
    if (fechados[b.id]) return Promise.resolve(fechados[b.id]);
    return ler('arquivos', b.id).then(function (a) {
      if (!a) return null;
      if (b.tipo === 'pdf') return textoDePdfFechado(b, a.blob);
      if (b.tipo === 'txt') return a.blob.arrayBuffer().then(function (buf) {
        var t, grupos = [], n = 0;
        try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { t = new TextDecoder('windows-1252').decode(buf); }
        N.paragrafos(t).forEach(function (p) {
          if (!grupos.length || n > 20000) { grupos.push([]); n = 0; }
          grupos[grupos.length - 1].push({ t: p, titulo: false }); n += p.length;
        });
        return grupos.map(function (g, i) { return { i: i, blocos: g }; });
      });
      return abrirZip(a.blob).then(function (e) {
        var meu = { saida: document.implementation.createHTMLDocument(''), classes: {} };
        return e.pacote.espinha.reduce(function (antes, item, i) {
          return antes.then(function (lista) {
            return e.txt(item.caminho).then(function (t) { return E.blocosDoNo(converter(meu, item, t, function () { return '#'; })); })
              .catch(function () { return []; }).then(function (blocos) { lista.push({ i: i, blocos: blocos }); return lista; });
          });
        }, Promise.resolve([]));
      });
    }).then(function (u) { if (u) fechados[b.id] = u; return u; }, function () { return null; });
  }
  function textoDePdfFechado(b, blob) {
    return pdfjs().then(function (pj) {
      var t = tarefaPdf(pj, blob);
      // PDF com senha fica de fora: quem digita a senha é a pessoa, ao abrir
      return new Promise(function (ok, falha) { t.onPassword = function () { falha(new Error('senha')); }; t.promise.then(ok, falha); }).then(function (doc) {
        var unidades = [];
        function pagina(i) {
          if (i >= doc.numPages) return unidades;
          return doc.getPage(i + 1).then(function (pg) {
            return pg.getTextContent().then(function (c) {
              var ps = N.paragrafosDoPdf(c.items);
              if (b.ocr && N.ocrTrazMais(ps, b.ocr[i + 1])) ps = E.blocosDoOcr(b.ocr[i + 1]);
              return pg.getAnnotations().then(N.textoDasAnotacoes, function () { return []; }).then(function (extras) {
                unidades.push({ i: i, blocos: ps.concat(extras) }); pg.cleanup();
                return pagina(i + 1);
              });
            });
          });
        }
        return pagina(0);
      }).then(function (u) { t.destroy(); return u; }, function (e) { t.destroy(); throw e; });
    });
  }

  // o texto do arquivo aberto para o mascote, com o aviso do que ficou de fora (folhas escaneadas não lidas)
  function textoParaMascote(andou) {
    var meu = L;
    if (!meu || !E || (meu.b.tipo === 'pdf' ? !meu.doc : !meu.caps)) return Promise.resolve(null);
    return coletarTexto(andou).then(function (unidades) {
      if (L !== meu) return null;
      if (!meu.de) descobrirIdioma(meu, unidades);
      var sem = (meu.semTextoEm || []).length;
      return { meu: meu, unidades: unidades, aviso: sem ? 'Atenção: ' + sem + (sem === 1 ? ' página escaneada ficou' : ' páginas escaneadas ficaram') + ' de fora; toque em “Ler páginas escaneadas” para incluir.' : '' };
    });
  }

  // o idioma pode ainda não ter sido descoberto quando o pedido veio pelo mascote
  function descobrirIdioma(meu, unidades) {
    var achado = N.idiomaDoTexto(unidades.slice(0, 12).map(function (u) { return u.blocos.map(function (b) { return b.t; }).join(' ').slice(0, 2000); }).join(' '));
    if (NOMES_IDIOMA[achado]) { meu.de = achado; pintarTraducao(); }
  }
  function abaResumo(corpo, unidades, gerar) {
    var meu = L;
    if (!meu.de) descobrirIdioma(meu, unidades);
    var caps = E.capitulos(unidades, entradasDoSumario(unidades));
    var atual = L.b.tipo === 'pdf' ? L.pag - 1 : L.cap, escolhido = 0;
    // o que está sendo lido: o primeiro título desta página; sem nenhum nela, o último que veio antes
    caps.forEach(function (c, k) { if (c.ini.u < atual || (c.ini.u === atual && caps[escolhido].ini.u !== atual)) escolhido = k; });
    var sel = h('select', { class: 'lv-campo', 'aria-label': 'Capítulo a resumir' }, caps.map(function (c, k) { return h('option', { value: String(k), text: new Array(Math.min(c.nivel, 3) + 1).join('· ') + c.titulo.slice(0, 90) }); }));
    sel.value = String(escolhido);
    var res = h('div', { class: 'lv-lista' });
    var artigo = E.tipoDeDocumento(unidades, L.b.tipo === 'pdf' ? unidades.length : 0) === 'artigo';
    var ultimo = null;
    // cada pedido ganha a sua caixa: um resumo que ainda está traduzindo não se mistura com o seguinte
    function fazer(fn) {
      ultimo = fn;
      // ainda dentro do toque: é a hora em que o navegador aceita baixar o tradutor
      prepararResumoPt(meu);
      var caixa = h('div', { class: 'lv-lista' }, [h('p', { class: 'lv-nada', text: 'Resumindo…' })]);
      limpar(res).appendChild(caixa);
      setTimeout(function () { if (!caixa.isConnected) return; limpar(caixa); fn(caixa); }, 30);
    }
    if (meu.de && meu.de !== 'pt') {
      corpo.appendChild(h('div', { class: 'lv-linha', role: 'group', 'aria-label': 'Idioma do resumo' }, [[false, 'Em português'], [true, 'No original']].map(function (o) {
        return h('button', { type: 'button', class: 'lv-chip', 'data-original': String(o[0]), 'aria-pressed': String(pref.resumoOriginal === o[0]), text: o[1], onclick: function () {
          pref.resumoOriginal = o[0]; guardarPref(); meu.semEnvio = false;
          Array.prototype.forEach.call(this.parentNode.children, function (x) { x.setAttribute('aria-pressed', String(x.getAttribute('data-original') === String(o[0]))); });
          if (ultimo) fazer(ultimo);
        } });
      })));
    }
    corpo.appendChild(h('div', { class: 'lv-linha' }, [
      bot('Artigo', function () { fazer(function (r) { mostrarArtigo(r, unidades); }); }, artigo ? 'lv-forte' : ''),
      bot('Livro inteiro', function () { fazer(function (r) { mostrarLivro(r, unidades, caps); }); }, artigo ? '' : 'lv-forte')
    ]));
    corpo.appendChild(h('label', { class: 'lv-lab' }, ['Capítulo', sel]));
    corpo.appendChild(bot('Resumir este capítulo', function () { fazer(function (r) { mostrarCapitulo(r, unidades, caps[+sel.value]); }); }));
    if (L.b.tipo === 'pdf' && unidades.length > 1) {
      var max = String(unidades.length);
      var de = h('input', { type: 'number', inputmode: 'numeric', min: '1', max: max, class: 'lv-campo', value: String(L.pag), 'aria-label': 'Primeira página' });
      var ate = h('input', { type: 'number', inputmode: 'numeric', min: '1', max: max, class: 'lv-campo', value: String(Math.min(unidades.length, L.pag + 4)), 'aria-label': 'Última página' });
      corpo.appendChild(h('div', { class: 'lv-intervalo' }, [h('span', { text: 'Da página' }), de, h('span', { text: 'à' }), ate, bot('Resumir', function () {
        var a = Math.min(unidades.length, Math.max(1, parseInt(de.value, 10) || 1)), z = Math.min(unidades.length, Math.max(1, parseInt(ate.value, 10) || a));
        if (z < a) { var t = a; a = z; z = t; }
        de.value = a; ate.value = z;
        fazer(function (r) { mostrarCapitulo(r, unidades, { titulo: a === z ? 'Página ' + a : 'Páginas ' + a + ' a ' + z, ini: { u: a - 1, b: 0 }, fim: { u: z, b: 0 } }); });
      })]));
    }
    corpo.appendChild(h('p', { class: 'lv-grot', text: 'O resumo é montado no aparelho com frases do próprio texto; a tradução pode usar a IA. Toque numa frase para ver onde ela está e confira antes de citar.' }));
    corpo.appendChild(res);
    if (!gerar) return;
    if (gerar.paginas) {
      if (L.b.tipo !== 'pdf') return res.appendChild(h('p', { class: 'lv-nada', text: 'Resumo por páginas só em PDF. Escolha o capítulo acima.' }));
      var a = Math.min(unidades.length, Math.max(1, gerar.paginas[0] || L.pag)), z = Math.min(unidades.length, Math.max(1, gerar.paginas[1] || a));
      return fazer(function (r) { mostrarCapitulo(r, unidades, { titulo: a === z ? 'Página ' + a : 'Páginas ' + Math.min(a, z) + ' a ' + Math.max(a, z), ini: { u: Math.min(a, z) - 1, b: 0 }, fim: { u: Math.max(a, z), b: 0 } }); });
    }
    if (gerar.capitulo !== undefined) {
      var k = escolhido;
      if (gerar.capitulo) {
        var achou = E.irPara('capítulo ' + gerar.capitulo, { total: 0, titulos: caps }).filter(function (x) { return x.tipo === 'titulo'; })[0];
        if (!achou) return res.appendChild(h('p', { class: 'lv-nada', text: 'Não achei o capítulo ' + gerar.capitulo + '. Escolha na lista acima.' }));
        k = achou.k;
      }
      sel.value = String(k);
      return fazer(function (r) { mostrarCapitulo(r, unidades, caps[k]); });
    }
    fazer(function (r) { if (artigo) mostrarArtigo(r, unidades); else mostrarLivro(r, unidades, caps); });
  }
  function abaIr(corpo, unidades) {
    var pdf = L.b.tipo === 'pdf', caps = E.capitulos(unidades, entradasDoSumario(unidades));
    var campo = h('input', { type: 'search', class: 'lv-campo', placeholder: pdf ? 'Página 12, capítulo 3 ou um título' : 'Capítulo 3 ou um título', 'aria-label': 'Página, capítulo ou título' });
    var res = h('div', { class: 'lv-lista' });
    function procurar() {
      limpar(res);
      var achados = E.irPara(campo.value, { total: pdf ? unidades.length : 0, rotulos: L.rotulos, titulos: caps });
      var lista = campo.value.trim() ? achados : caps.map(function (c, k) { return { tipo: 'titulo', k: k }; });
      lista.forEach(function (a) {
        var c = a.tipo === 'titulo' ? caps[a.k] : null;
        var b = c ? item(c.titulo, lugarDe(c.ini.u), function () { var bl = unidades[c.ini.u].blocos[c.ini.b]; irParaTrecho(c.ini.u, bl ? bl.t : ''); })
          : item('Página ' + a.pag, a.motivo, function () { irParaTrecho(a.pag - 1, ''); });
        if (c && !campo.value.trim()) b.style.paddingLeft = (12 + Math.min(c.nivel, 4) * 16) + 'px';
        res.appendChild(b);
      });
      if (!lista.length) res.appendChild(h('div', {}, [h('p', { class: 'lv-nada', text: 'Nenhuma página ou título com isso.' }), bot('Procurar no texto', function () { painelBusca(campo.value); })]));
    }
    campo.addEventListener('input', procurar);
    campo.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var p = res.querySelector('.lv-item'); if (p) p.click(); } });
    corpo.appendChild(campo); corpo.appendChild(res); procurar(); campo.focus();
  }
  function abaPerguntar(corpo, unidades, pergunta) {
    var meu = L, pedido = 0;
    if (!meu.de) descobrirIdioma(meu, unidades);
    var fora = !!meu.de && meu.de !== 'pt';
    var campo = h('input', { type: 'search', class: 'lv-campo', placeholder: 'O que o texto diz sobre…?', 'aria-label': 'Pergunta sobre o texto' });
    var res = h('div', { class: 'lv-lista' });
    function mostrar(caixa, r) {
      if (!r.length) return caixa.appendChild(h('p', { class: 'lv-nada', text: 'Não achei um trecho sobre isso. Tente com as palavras que o autor usaria.' }));
      emPortugues(caixa, textosDe(r), function (tr) {
        frasesPt(r, tr).forEach(function (a) { frasesNaTela([a]).forEach(function (x) { caixa.appendChild(x); }); });
      });
    }
    function procurar() {
      var q = campo.value.trim(), meuPedido = ++pedido;
      limpar(res);
      if (!q) return;
      var caixa = res.appendChild(h('div', { class: 'lv-lista' }));
      var direto = E.perguntar(unidades, q, 6);
      // quem já pergunta na língua do texto não precisa de ida e volta
      if (!fora || N.idiomaDoTexto(q) === meu.de) return mostrar(caixa, direto);
      if (!meu.semEnvio && !autorizar()) meu.semEnvio = true;
      var status = caixa.appendChild(h('p', { class: 'lv-nada', role: 'status', text: 'Traduzindo a pergunta…' }));
      (meu.semEnvio ? Promise.resolve('') : perguntaNaLingua(meu.de, q)).then(function (na) {
        if (L !== meu || meuPedido !== pedido || !caixa.isConnected) return;
        status.remove();
        if (!na) return mostrar(caixa, direto);
        var achados = E.perguntar(unidades, na, 6);
        caixa.appendChild(h('p', { class: 'lv-grot', text: 'Procurei no texto por: “' + na + '”' }));
        mostrar(caixa, achados.length ? achados : direto);
      });
    }
    campo.addEventListener('keydown', function (e) { if (e.key === 'Enter') procurar(); });
    corpo.appendChild(campo); corpo.appendChild(bot('Achar trechos', procurar, 'lv-forte'));
    corpo.appendChild(h('p', { class: 'lv-grot', text: 'Mostra os trechos do texto que mais combinam com a pergunta' + (fora ? ', traduzidos (escreva em português)' : '') + '. Não redige resposta.' }));
    corpo.appendChild(res);
    if (typeof pergunta === 'string' && pergunta) { campo.value = pergunta; procurar(); } else campo.focus();
  }
  function abaNomes(corpo, unidades) {
    var nomes = E.nomes(unidades), defs = E.conceitos(unidades);
    var filtro = h('input', { type: 'search', class: 'lv-campo', placeholder: 'Filtrar nome ou conceito', 'aria-label': 'Filtrar nome ou conceito' });
    var res = h('div', { class: 'lv-lista' });
    function desenhar() {
      var q = N.semAcento(filtro.value.trim()); limpar(res);
      var ns = nomes.filter(function (n) { return N.semAcento(n.nome).indexOf(q) >= 0; }), ds = defs.filter(function (d) { return N.semAcento(d.termo).indexOf(q) >= 0; });
      if (ds.length) {
        res.appendChild(subtitulo('Conceitos definidos no texto'));
        ds.forEach(function (d) { res.appendChild(h('button', { type: 'button', class: 'lv-item', onclick: function () { irParaTrecho(d.u, d.frase); } }, [h('strong', { text: d.termo }), h('span', { text: d.frase }), h('small', { text: lugarDe(d.u) })])); });
      }
      if (ns.length) {
        res.appendChild(subtitulo('Nomes citados'));
        ns.forEach(function (n) {
          res.appendChild(h('div', { class: 'lv-nome-item' }, [h('button', { type: 'button', class: 'lv-item', onclick: function () { painelBusca(n.nome); } }, [h('span', { text: n.nome }), h('small', { text: n.vezes + ' vezes' })]),
            h('div', { class: 'lv-linha' }, n.onde.slice(0, 8).map(function (u) { return h('button', { type: 'button', class: 'lv-chip', text: L.b.tipo === 'pdf' ? 'p. ' + (u + 1) : lugarDe(u).slice(0, 30), onclick: function () { irParaTrecho(u, n.nome); } }); }))]));
        });
      }
      if (!ns.length && !ds.length) res.appendChild(h('p', { class: 'lv-nada', text: 'Nada encontrado.' }));
    }
    filtro.addEventListener('input', desenhar);
    corpo.appendChild(filtro); corpo.appendChild(res); desenhar();
  }
  function abaReferencias(corpo, unidades) {
    var dados = { titulo: L.b.titulo, autor: L.b.autor, ano: E.anoNoTexto(unidades) };
    var minha = h('textarea', { class: 'lv-campo', rows: '4', 'aria-label': 'Referência deste documento' }); minha.value = E.citacaoAbnt(dados);
    function copiar(t) { (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { aviso('Copiado.'); }, function () { aviso('Não consegui copiar.'); }); }
    corpo.appendChild(subtitulo('Como citar este documento (ABNT)'));
    corpo.appendChild(minha);
    corpo.appendChild(bot('Copiar referência', function () { copiar(minha.value); }, 'lv-forte'));
    corpo.appendChild(h('p', { class: 'lv-grot', text: 'Complete o que está entre colchetes e confira autor, título e ano na folha de rosto.' }));
    var grifos = (L.b.grifos || []).filter(function (g) { return g.texto; });
    corpo.appendChild(subtitulo('Fichamento'));
    if (!grifos.length) corpo.appendChild(h('p', { class: 'lv-grot', text: 'Grife trechos (e anote) durante a leitura. Aqui eles viram um fichamento, cada um com a citação.' }));
    else corpo.appendChild(bot('Baixar fichamento (' + grifos.length + (grifos.length === 1 ? ' grifo)' : ' grifos)'), function () {
      var pdf = L.b.tipo === 'pdf';
      var md = E.fichamento(dados, minha.value, grifos.map(function (g) {
        var r = pdf && L.rotulos && L.rotulos[g.pag - 1];
        return { texto: g.texto, nota: g.nota, ordem: (g.pag || g.cap || 0) * 1e7 + (g.ini || (g.rects && g.rects[0] ? g.rects[0][1] * 1e6 : 0)), pagina: pdf ? r || String(g.pag) : '', parte: pdf ? '' : g.cap_titulo || tituloDoCapitulo(g.cap) };
      }));
      baixar(new Blob([md], { type: 'text/markdown;charset=utf-8' }), 'Fichamento de ' + L.b.titulo.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').slice(0, 60).trim() + '.md');
    }));
    var refs = E.referencias(unidades);
    corpo.appendChild(subtitulo('Referências citadas (' + refs.length + ')'));
    if (!refs.length) return corpo.appendChild(h('p', { class: 'lv-nada', text: 'Não achei uma lista de referências no texto.' }));
    corpo.appendChild(bot('Copiar todas', function () { copiar(refs.map(function (r) { return r.t; }).join('\n\n')); }));
    refs.slice(0, 400).forEach(function (r) { corpo.appendChild(h('button', { type: 'button', class: 'lv-item', onclick: function () { irParaTrecho(r.u, r.t); } }, [h('span', { text: r.t }), h('small', { text: lugarDe(r.u) })])); });
  }
  function painelEstudo(aba, gerar) {
    if (!L || !E || (L.b.tipo === 'pdf' ? !L.doc : !L.caps)) return;
    aba = aba || L.abaEstudo || 'resumo'; L.abaEstudo = aba;
    var meu = L;
    if (meu.ocrLote) meu.ocrLote.andou = null;
    var abas = h('div', { class: 'lv-linha' }, ABAS_ESTUDO.map(function (a) { return h('button', { type: 'button', class: 'lv-chip', 'aria-pressed': String(a[0] === aba), text: a[1], onclick: function () { painelEstudo(a[0]); } }); }));
    var corpo = h('div', { class: 'lv-estudo' }, [h('p', { class: 'lv-nada', text: 'Lendo o texto…' })]);
    abrirPainel('Ferramentas de estudo', [abas, corpo], 'lado estudo');
    var rotulos = meu.b.tipo === 'pdf' && meu.rotulos === undefined && meu.doc.getPageLabels ? meu.doc.getPageLabels().catch(function () { return null; }).then(function (r) { meu.rotulos = r || null; }) : Promise.resolve();
    rotulos.then(function () {
      return coletarTexto(function (i, total) { if (corpo.isConnected && corpo.firstChild) corpo.firstChild.textContent = 'Lendo o texto… ' + i + ' de ' + total; });
    }).then(function (unidades) {
      if (L !== meu || !corpo.isConnected) return;
      limpar(corpo);
      var faixa = faixaOcr(meu);
      if (faixa) corpo.appendChild(faixa);
      // durante o reconhecimento o texto ainda está mudando: as abas voltam quando ele terminar
      if (meu.ocrLote) return;
      ({ resumo: abaResumo, ir: abaIr, perguntar: abaPerguntar, nomes: abaNomes, ref: abaReferencias })[aba](corpo, unidades, gerar);
    }).catch(function () { if (L === meu && corpo.isConnected) limpar(corpo).appendChild(h('p', { class: 'lv-nada', text: 'Não consegui ler o texto deste arquivo.' })); });
  }

  // ---------- meta diária ----------
  var ultimoGesto = Date.now(), dias = (function () { try { return JSON.parse(localStorage.getItem('paulus-leitor-dias') || '{}') || {}; } catch (e) { return {}; } })();
  function guardarDias() {
    var chaves = Object.keys(dias).sort(); while (chaves.length > 400) delete dias[chaves.shift()];
    try { localStorage.setItem('paulus-leitor-dias', JSON.stringify(dias)); } catch (e) { /* ok */ }
  }
  // conta só com o livro aberto, a tela visível e algum gesto nos últimos 3 minutos (ou ouvindo)
  function contarLeitura() {
    if (!L || !aberto || document.hidden || (Date.now() - ultimoGesto > 180000 && !(V && V.tocando))) return;
    var k = N.chaveDia(new Date()); dias[k] = (dias[k] || 0) + 5;
    if (dias[k] % 30 === 0) guardarDias();
    if (dias[k] === (pref.meta || 10) * 60) aviso('Meta de hoje cumprida.');
  }
  function desenharMeta() {
    var meta = pref.meta || 10, min = Math.floor((dias[N.chaveDia(new Date())] || 0) / 60), seq = N.sequencia(dias, meta, new Date());
    limpar(U.meta);
    U.meta.appendChild(h('span', { text: 'Hoje: ' + min + ' de ' + meta + ' min' + (seq > 1 ? ' · ' + seq + ' dias seguidos' : '') }));
    U.meta.appendChild(h('progress', { max: String(meta), value: String(Math.min(min, meta)) }));
    U.meta.hidden = !livros.length;
  }
  function painelMeta() {
    abrirPainel('Meta de leitura', [h('div', { class: 'lv-linha' }, [5, 10, 20, 30, 60].map(function (m) {
      return h('button', { type: 'button', class: 'lv-chip', 'aria-pressed': String((pref.meta || 10) === m), text: m + ' min', onclick: function () { pref.meta = m; guardarPref(); desenharMeta(); fecharPainel(); } });
    })), h('p', { class: 'lv-nada', text: 'Cópia de segurança: os livros ficam só neste aparelho.' }),
    bot('Salvar cópia (livros, grifos e notas)', salvarCopia), bot('Restaurar uma cópia', function () { fecharPainel(); U.copia.click(); })]);
  }

  // ---------- cópia de segurança ----------
  function salvarCopia() {
    aviso('Montando a cópia…', 600000);
    listar().then(function (todos) {
      var itens = [{ nome: 'leitor.json', blob: new Blob([JSON.stringify({ versao: 1, livros: todos })]) }];
      return todos.reduce(function (p, b) {
        return p.then(function () { return ler('arquivos', b.id); }).then(function (a) { if (a) itens.push({ nome: 'arquivos/' + b.id, blob: a.blob }); });
      }, Promise.resolve()).then(function () { return N.montarZip(itens); });
    }).then(function (blob) { baixar(blob, 'Livros do Paulus ' + N.chaveDia(new Date()) + '.zip'); U.aviso.hidden = true; fecharPainel(); })
      .catch(function (e) { aviso('Não consegui montar a cópia' + (e && e.message ? ': ' + e.message : '.'), 8000); });
  }
  function restaurar(arquivo) {
    aviso('Restaurando…', 600000);
    var total = 0;
    return zipPorPartes(arquivo).then(function (zip) {
      return zip.txt('leitor.json').then(function (t) {
        if (!t) throw new Error('este arquivo não é uma cópia do leitor.');
        var dados = JSON.parse(t);
        return (Array.isArray(dados.livros) ? dados.livros : []).reduce(function (p, bruto) {
          return p.then(function () {
            var b = N.livroSeguro(bruto); if (!b) return null;
            return Promise.all([ler('livros', b.id), ler('arquivos', b.id)]).then(function (r) {
              var antes = r[1] ? Promise.resolve(r[1].blob) : zip.blob('arquivos/' + b.id).then(function (bl) {
                if (!bl) return null;
                var limpo = bl.slice(0, bl.size);
                return gravar('arquivos', { id: b.id, blob: limpo }).then(function () { return limpo; });
              });
              return antes.then(function (bl) {
                if (!bl) return null;
                var junto = N.juntar(r[0], b); junto.bytes = bl.size;
                return gravar('livros', junto).then(function () { total++; });
              });
            });
          });
        }, Promise.resolve());
      });
    }).then(carregarEstante).then(function () { aviso(total + (total === 1 ? ' livro restaurado.' : ' livros restaurados.'), 5000); })
      .catch(function (e) { aviso('Não consegui restaurar: ' + ((e && e.message) || 'arquivo inválido.'), 8000); });
  }

  // ---------- abrir/fechar o leitor ----------
  var focoAntes = null;
  function mostrar(v) {
    if (!raiz) criar();
    if (U.mascote) U.mascote.fechar();
    var antes = aberto; aberto = typeof v === 'boolean' ? v : !aberto;
    if (aberto === antes) return;
    raiz.hidden = !aberto;
    if (botao) { botao.setAttribute('aria-expanded', String(aberto)); botao.classList.toggle('on', aberto); }
    if (aberto) { focoAntes = document.activeElement; aplicarTema(); empilhar(voltarDoLeitor); carregarEstante(); raiz.focus({ preventScroll: true }); }
    else { if (L) fecharLivro(); fecharPainel(); desempilhar(voltarDoLeitor); if (focoAntes && focoAntes.focus) focoAntes.focus(); }
  }
  function voltarDoLeitor() { if (!U.painel.hidden) { fecharPainel(); empilhar(voltarDoLeitor); return; } mostrar(false); }
  function iniciar() {
    botao = document.getElementById('lvb'); if (!botao) return;
    botao.addEventListener('click', function () { mostrar(); });
    receberCompartilhados();
  }
  // Compartilhar → Paulus (Android): o sw.js guarda o arquivo no aparelho e o leitor o põe na estante depois do login
  function receberCompartilhados() {
    var u = new URL(location.href), marca = u.searchParams.get('recebido');
    if (marca) { u.searchParams.delete('recebido'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); }
    if (!window.caches) return;
    function destravado() {
      return new Promise(function (ok) {
        if (!document.body.classList.contains('lock')) return ok();
        var o = new MutationObserver(function () { if (!document.body.classList.contains('lock')) { o.disconnect(); ok(); } });
        o.observe(document.body, { attributes: true, attributeFilter: ['class'] });
      });
    }
    caches.has('paulus-recebidos').then(function (tem) {
      if (!tem) { if (marca === 'erro') destravado().then(function () { mostrar(true); aviso('Não consegui receber o arquivo. Use Adicionar.', 8000); }); return; }
      return destravado().then(function () { return caches.open('paulus-recebidos'); }).then(function (c) {
        return c.keys().then(function (chaves) {
          return Promise.all(chaves.map(function (k) {
            return c.match(k).then(function (r) {
              return r.blob().then(function (b) { return new File([b], decodeURIComponent(r.headers.get('x-nome') || 'documento.pdf'), { type: b.type }); });
            });
          }));
        });
      }).then(function (arquivos) {
        return caches.delete('paulus-recebidos').then(function () { if (arquivos.length) return window.PaulusLeitor.importar(arquivos); });
      });
    }).catch(function () { /* sem acesso ao cache: nada a receber */ });
  }

  window.PaulusLeitor = { abrir: function () { mostrar(true); }, fechar: function () { mostrar(false); }, importar: function (f) { mostrar(true); if (L) fecharLivro(); return importar(f); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();

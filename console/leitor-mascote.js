// Mascote do leitor: o ícone do Paulus flutua na estante e na leitura; por ele se mexe nos arquivos.
// Botões e pedidos escritos, tudo no aparelho; o raciocínio está em leitor-cerebro.js. Sem innerHTML; para a rede só saem o termo ou o assunto de artigos, quando a pessoa pede. As ações vêm do leitor.js (ponte).
(function (g) {
  'use strict';
  var C = g.PaulusLeitorCerebro, simples = C.simples;
  function E() { return g.PaulusLeitorEstudo; }
  function el(tag, at, filhos) {
    var e = document.createElement(tag);
    Object.keys(at || {}).forEach(function (k) { if (k === 'text') e.textContent = at[k]; else e.setAttribute(k, at[k]); });
    (filhos || []).forEach(function (f) { e.appendChild(f); });
    return e;
  }
  function montar(raiz, p) {
    var img = el('img', { src: 'icon-192.png', alt: '', draggable: 'false' });
    var botao = el('button', { type: 'button', class: 'lvm-botao', 'aria-label': 'Falar com o Paulus', 'aria-expanded': 'false', title: 'Paulus (arraste para mudar de lugar)' }, [img]);
    var fala = el('p', { class: 'lvm-fala', role: 'status' }), opcoes = el('div', { class: 'lvm-opcoes' }), achadosEl = el('div', {});
    var campo = el('input', { class: 'lv-campo', placeholder: 'Pergunte ou peça algo', 'aria-label': 'Pedido ao Paulus' });
    var caixa = el('div', { class: 'lvm-caixa', role: 'dialog', 'aria-label': 'Paulus' }, [fala, achadosEl, opcoes, campo]);
    var tudo = el('div', { class: 'lvm' }, [caixa, botao]);
    caixa.hidden = true; raiz.appendChild(tudo);

    // o que ficou da conversa: as opções na tela, o último pedido e os achados da última pergunta
    var mem = { opcoes: [], ultimoPedido: '', ultima: '', consulta: null, pos: 0 }, vez = 0;
    // animações (leitor.css): flutua parado, anel enquanto lê e um gesto curto ('oi', 'feliz', 'ops') em resposta a quem usa
    function pensar(v) { tudo.classList.toggle('pensando', v); }
    function reagir(gesto) {
      botao.classList.remove('oi', 'feliz', 'ops');
      void botao.offsetWidth;   // reinicia a animação quando o mesmo gesto se repete
      botao.classList.add(gesto);
    }
    botao.addEventListener('animationend', function () { botao.classList.remove('oi', 'feliz', 'ops'); });
    function mostrar(v) { caixa.hidden = !v; botao.setAttribute('aria-expanded', String(v)); if (!v) { vez++; pensar(false); } }
    function dizer(texto, lista, trechos) {
      pensar(false);
      fala.textContent = texto; opcoes.textContent = ''; achadosEl.textContent = '';
      mem.opcoes = lista || [];
      mem.opcoes.forEach(function (o) { var b = el('button', { type: 'button', class: 'lv-bt', text: o[0] }); b.addEventListener('click', o[1]); opcoes.appendChild(b); });
      (trechos || []).forEach(function (x) { achadosEl.appendChild(x); });
      if (caixa.hidden) mostrar(true);
    }
    function fazer(fn) { mostrar(false); fn(); }
    var USOS = { abrir: 'Abrir', resumir: 'Resumir', ouvir: 'Ouvir', baixar: 'Baixar', excluir: 'Excluir' };
    // depois: o que sobrou de um pedido com vários passos, feito quando o arquivo estiver aberto
    function usar(acao, b, portugues, depois) {
      mostrar(false);
      if (acao === 'baixar') return p.baixar(b);
      if (acao === 'excluir') return p.detalhes(b);   // o próprio painel do livro pede confirmação antes de apagar
      var aberto = p.atual(), pronto = aberto && aberto.id === b.id ? Promise.resolve() : p.abrir(b.id);
      pronto.then(function () {
        if (!p.atual()) return;
        if (acao === 'resumir') p.resumir(portugues); if (acao === 'ouvir') p.ouvir();
        if (depois && depois.length) executar(depois);
      });
    }
    function escolher(acao, nome, portugues, depois) {
      var aberto = p.atual(), q = simples(nome).replace(/^(o |a )?(arquivo|livro|pdf)( |$)/, '');
      if (/^(este|esse|isto|isso|aqui|ele|ela)$/.test(q)) q = '';
      if (!q && aberto && acao !== 'abrir') return usar(acao, aberto, portugues, depois);
      var r = C.acharLivros(p.livros(), q), achados = r.livros;
      if (!achados.length) return dizer(q ? 'Não achei “' + nome + '” na estante.' : 'A estante está vazia.', [['Adicionar arquivo', function () { fazer(p.adicionar); }]]);
      if (achados.length === 1 && q && r.certeza) return usar(acao, achados[0], portugues, depois);
      var pergunta = !r.certeza && achados.length === 1 ? 'Não achei exatamente “' + nome + '”. É este?' : USOS[acao] + ' qual?' + (achados.length > 6 ? ' Escreva parte do título para achar os outros.' : '');
      dizer(pergunta, achados.slice(0, 6).map(function (b) { return [b.titulo, function () { usar(acao, b, portugues, depois); }]; }));
    }
    function ultimo() { return p.livros().filter(function (b) { return b.aberto; }).sort(function (a, b) { return b.aberto - a.aberto; })[0]; }
    function continuar(depois) { var b = ultimo(); if (!b) return dizer('Você ainda não abriu nenhum arquivo.'); usar('abrir', b, false, depois); }

    function recomendar() {
      var r = C.recomendar(p.livros());
      if (!r.length) return dizer(p.livros().length ? 'Você concluiu tudo o que está na estante.' : 'A estante está vazia.', [['Adicionar arquivo', function () { fazer(p.adicionar); }]]);
      dizer('Sugiro “' + r[0].b.titulo + '”: ' + r[0].porque + '.' + (r.length > 1 ? ' Outras opções: ' + r.slice(1).map(function (x) { return x.b.titulo + ' (' + x.porque + ')'; }).join('; ') + '.' : ''),
        r.map(function (x) { return [x.b.titulo, function () { usar('abrir', x.b); }]; }));
    }
    function prazo(min) {
      var falta = p.minutos();
      if (falta === null) return dizer(p.falta());
      var porDia = min || p.meta().meta, dias = Math.max(1, Math.ceil(falta / porDia));
      dizer(falta ? 'Faltam cerca de ' + falta + ' min. Lendo ' + porDia + ' min por dia' + (min ? '' : ' (sua meta)') + ', você termina em ' + dias + (dias === 1 ? ' dia.' : ' dias.') : 'Falta menos de um minuto.');
    }
    function meta() {
      var m = p.meta(), resto = m.meta - m.hoje;
      dizer('Hoje você leu ' + m.hoje + ' de ' + m.meta + ' min' + (resto > 0 ? '; faltam ' + resto + '.' : ': meta cumprida.') + (m.sequencia > 1 ? ' Sequência de ' + m.sequencia + ' dias.' : ''),
        ultimo() && !p.atual() ? [['Continuar lendo', function () { continuar(); }]] : []);
    }

    function trechoEl(x) {
      var ir = el('button', { type: 'button', class: 'lv-bt', text: 'Ir para ' + x.lugar });
      ir.addEventListener('click', function () { fazer(function () { p.irTrecho(x.u, x.frase); }); });
      var conv = el('button', { type: 'button', class: 'lv-bt', text: 'Explicar na conversa', title: 'Leva este trecho para a caixa de conversa. Só é enviado se você enviar.' });
      conv.addEventListener('click', function () { fazer(function () { p.conversar(x.frase); }); });
      return el('div', { class: 'lvm-achado' }, [el('p', { text: '“' + x.frase + '”' }), el('div', { class: 'lvm-opcoes' }, [ir, conv])]);
    }
    function mostrarAchados() {
      var r = mem.consulta, lista = r.achados.slice(mem.pos, mem.pos + 2), mais = r.achados.length - mem.pos - lista.length;
      var blocos = lista.map(trechoEl);
      if (r.definicao && !mem.pos) blocos = [trechoEl({ u: r.definicao.u, frase: r.definicao.frase, lugar: r.definicao.lugar })].concat(blocos.filter(function (b, k) { return r.definicao.frase !== lista[k].frase; }).slice(0, 1));
      dizer((mem.pos ? 'Mais trechos:' : (r.definicao ? 'O texto define assim. ' : '') + C.explicar(r)) + (r.aviso && !mem.pos ? ' ' + r.aviso : ''),
        (mais > 0 ? [['Mais ' + mais, function () { mem.pos += 2; mostrarAchados(); }]] : []).concat(opcaoIA(r.pergunta), opcaoHabilidade(r.pergunta), opcaoWeb(r.pergunta)), blocos);
    }
    // lê o arquivo aberto e entrega ao raciocínio; um pedido mais novo ou a caixa fechada cancelam a resposta
    function ler(fn) {
      var minha = ++vez;
      dizer('Lendo o texto…'); pensar(true);
      p.texto(function (i, total) { if (minha === vez) fala.textContent = 'Lendo o texto… ' + i + ' de ' + total; }).then(function (x) {
        if (minha !== vez) return;
        if (!x) return pensar(false);
        if (!x.unidades.some(function (u) { return u.blocos.length; })) return dizer('Não há texto para ler neste arquivo.' + (x.aviso ? ' ' + x.aviso : ''));
        fn(x);
      }).catch(function () { if (minha === vez) { dizer('Não consegui ler o texto deste arquivo.'); reagir('ops'); } });
    }
    // ---------- revistas científicas (artigos.js) ----------
    // Sai do aparelho só o assunto, nunca o texto do arquivo. A busca e as referências são as mesmas do chat.
    var art = null;   // { assunto, scielo, filtros, res, k, painel }
    var FILTROS_ART = [
      ['Em português', function (a) { return a.filtros.idioma === 'pt'; }, function (a) { if (a.filtros.idioma === 'pt') delete a.filtros.idioma; else a.filtros.idioma = 'pt'; }],
      ['Acesso aberto', function (a) { return !!a.filtros.aberto; }, function (a) { a.filtros.aberto = !a.filtros.aberto; }],
      ['Últimos 5 anos', function (a) { return a.filtros.de === new Date().getFullYear() - 5 && !a.filtros.ate; }, function (a) { var de = new Date().getFullYear() - 5; if (a.filtros.de === de && !a.filtros.ate) delete a.filtros.de; else { a.filtros.de = de; delete a.filtros.ate; } }],
      ['Revisões', function (a) { return !!a.filtros.revisao; }, function (a) { a.filtros.revisao = !a.filtros.revisao; }],
      ['Mais citados', function (a) { return a.filtros.ordem === 'citados'; }, function (a) { a.filtros.ordem = a.filtros.ordem === 'citados' ? '' : 'citados'; }],
      ['Mais recentes', function (a) { return a.filtros.ordem === 'recentes'; }, function (a) { a.filtros.ordem = a.filtros.ordem === 'recentes' ? '' : 'recentes'; }],
      ['SciELO Brasil', function (a) { return a.scielo; }, function (a) { a.scielo = !a.scielo; }]
    ];
    function formatoRef() { try { return localStorage.getItem('paulus.artigos.formato') === 'apa' ? 'apa' : 'abnt'; } catch (e) { return 'abnt'; } }
    function refArtigo(a) { return g.PaulusArtigos[formatoRef()](a); }
    function linksArtigos(q) {
      return el('div', { class: 'lvm-achado lvm-acoes' }, [el('small', { text: 'Abrir a busca no site:' })].concat(g.PaulusArtigos.links(q).map(function (l) {
        return el('a', { href: l.url, target: '_blank', rel: 'noopener noreferrer', class: 'lvm-link', text: l.nome });
      })));
    }
    function cartaoArtigo(a, voltar) {
      var A = g.PaulusArtigos, salvo = A.lerSalvos().some(function (s) { return s.url === a.url; });
      var ref = botaoWeb('Copiar referência', function () { copiar(refArtigo(a), ref, 'Referência copiada'); });
      var guardar = botaoWeb(salvo ? 'Tirar dos salvos' : 'Salvar', function () {
        if (!A.alternarSalvo(a)) { guardar.textContent = 'Não consegui salvar'; return; }
        salvo = !salvo; guardar.textContent = salvo ? 'Tirar dos salvos' : 'Salvar';
      });
      var acoes = [];
      if (a.pdf) acoes.push(botaoWeb('Abrir no leitor', function () { abrirPdf({ url: a.pdf, title: a.titulo }, voltar); }));
      var fora = a.pdf || a.texto;
      if (fora) acoes.push(el('a', { href: fora, target: '_blank', rel: 'noopener noreferrer', class: 'lvm-link', text: a.pdf ? 'PDF' : 'Texto completo' }));
      var partes = [
        a.retratado ? el('p', { text: 'ARTIGO RETRATADO, não cite.' }) : null,
        el('a', { href: a.url, target: '_blank', rel: 'noopener noreferrer', class: 'lvm-link', text: a.titulo }),
        el('small', { text: [a.autores, a.revista, a.ano, a.citacoes ? a.citacoes + (a.citacoes > 1 ? ' citações' : ' citação') : '', a.aberto ? 'acesso aberto' : ''].filter(Boolean).join(' · ') }),
        a.resumo ? el('details', {}, [el('summary', { text: 'Resumo' }), el('p', { text: a.resumo })]) : null,
        el('div', { class: 'lvm-acoes' }, acoes.concat([ref, guardar]))
      ];
      return el('div', { class: 'lvm-achado' }, partes.filter(Boolean));
    }
    function opcaoFormato(depois) {
      return ['Referência: ' + formatoRef().toUpperCase(), function () {
        try { localStorage.setItem('paulus.artigos.formato', formatoRef() === 'apa' ? 'abnt' : 'apa'); } catch (e) { /* sem espaço */ }
        depois();
      }];
    }
    // referências de uma vez (copiar ou .ris), sem os artigos retratados
    function validos(l) { return l.filter(function (a) { return !a.retratado; }); }
    function copiarTodas(l) {
      var v = validos(l), texto = v.map(refArtigo).sort(function (a, b) { return a.localeCompare(b, 'pt'); }).join('\n\n');
      if (!v.length) { fala.textContent = 'Não há referência para copiar.'; return; }
      Promise.resolve().then(function () { return navigator.clipboard.writeText(texto); })
        .then(function () { fala.textContent = v.length + (v.length === 1 ? ' referência copiada' : ' referências copiadas') + ' em ' + formatoRef().toUpperCase() + '.'; }, function () { window.prompt('Copie o texto:', texto); });
    }
    function baixarRis(l) {
      var v = validos(l);
      if (!v.length) { fala.textContent = 'Não há artigo para exportar.'; return; }
      var u = URL.createObjectURL(new Blob([g.PaulusArtigos.ris(v)], { type: 'application/x-research-info-systems' })), a = el('a', { href: u, download: 'artigos.ris' });
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 5000);
      fala.textContent = 'Arquivo artigos.ris gerado (Zotero, Mendeley, EndNote).';
    }
    function opcoesExportar(l) { return l.length ? [['Copiar referências', function () { copiarTodas(l); }], ['Baixar .ris', function () { baixarRis(l); }]] : []; }
    // pedidos curtos depois dos resultados: "só em português", "e mais recentes?", "copiar referências"
    function ajustarArtigos(texto) {
      var salvos = mem.ultima === 'artigos-salvos';
      if (!g.PaulusArtigos || !(salvos || (mem.ultima === 'artigos' && art && art.res))) return false;
      var j = C.ajusteArtigos(texto);
      if (!j) return false;
      if (j.acao === 'refs' || j.acao === 'ris') {
        var l = salvos ? g.PaulusArtigos.lerSalvos() : art.res.itens.slice(0, art.k + 3);
        (j.acao === 'refs' ? copiarTodas : baixarRis)(l);
        return true;
      }
      if (salvos) return false;
      if (j.acao === 'limpar') { art.filtros = {}; art.scielo = false; } else {
        Object.keys(j.filtros || {}).forEach(function (k) { art.filtros[k] = j.filtros[k]; });
        if (j.filtros && j.filtros.de) delete art.filtros.ate;
        if (j.scielo) art.scielo = true;
      }
      rodarArtigos();
      return true;
    }
    function opcoesFiltro() {
      return FILTROS_ART.map(function (f) { var ligado = f[1](art); return [(ligado ? '✓ ' : '') + f[0], function () { f[2](art); rodarArtigos(); }]; });
    }
    function mostrarArtigos(k) {
      var a = art, itens = a.res.itens;
      vez++; a.k = k; mem.ultima = 'artigos';
      var voltar = function () { mostrarArtigos(k); };
      var ops = [];
      if (k) ops.push(['Anteriores', function () { mostrarArtigos(k - 3); }]);
      if (k + 3 < itens.length) ops.push(['Mais artigos', function () { mostrarArtigos(k + 3); }]);
      else if (itens.length) ops.push(['Buscar mais nas bases', function () { rodarArtigos(a.res); }]);
      ops.push([a.painel ? 'Esconder filtros' : 'Filtros', function () { a.painel = !a.painel; mostrarArtigos(k); }]);
      if (a.painel) ops = ops.concat(opcoesFiltro());
      if (itens.length > 1) ops.push(['Juntar os achados', function () { achadosArtigos(voltar); }]);
      ops = ops.concat(opcoesExportar(itens.slice(0, k + 3)));
      ops.push(opcaoFormato(voltar), ['Meus artigos', function () { artigosSalvos(); }], ['Outro assunto', pedirArtigos]);
      var falhas = a.res.falhas.length ? ' Sem resposta agora: ' + a.res.falhas.map(function (b) { return g.PaulusArtigos.NOMES[b]; }).join(', ') + '.' : '';
      var texto = itens.length
        ? 'Artigos sobre “' + a.assunto + '” (' + (k + 1) + ' a ' + Math.min(k + 3, itens.length) + ' de ' + itens.length + '). Confira no original antes de citar.' + falhas
        : 'Não achei artigos sobre “' + a.assunto + '” com esses filtros. Mude os filtros ou tente um dos sites.' + falhas;
      var cartoes = itens.slice(k, k + 3).map(function (x) { return cartaoArtigo(x, voltar); });
      if (!itens.length || k + 3 >= itens.length) cartoes.push(linksArtigos(a.assunto));
      dizer(texto, ops, cartoes);
      caixa.scrollTop = 0;
    }
    function rodarArtigos(anterior) {
      var A = g.PaulusArtigos, a = art, minha = ++vez, chave = '';
      try { chave = localStorage.getItem('paulus.artigos.openalex') || ''; } catch (e) { /* ok */ }
      mem.ultima = 'artigos';
      dizer('Consultando as revistas sobre “' + a.assunto + '”…'); pensar(true);
      var filtros = {}; Object.keys(a.filtros).forEach(function (k) { filtros[k] = a.filtros[k]; });
      A.buscar(a.assunto, { scielo: a.scielo, filtros: filtros, chave: chave }, undefined, anterior).then(function (res) {
        if (minha !== vez) return;
        var antes = anterior ? anterior.itens.length : 0;
        a.res = res;
        if (anterior && res.itens.length === antes) return dizer('As bases não trouxeram mais artigos.', [['Voltar aos resultados', function () { mostrarArtigos(a.k); }]], [linksArtigos(a.assunto)]);
        mostrarArtigos(anterior ? antes : 0);
        if (!res.itens.length) reagir('ops');
      }).catch(function () {
        if (minha !== vez) return;
        dizer(navigator.onLine === false ? 'Sem internet. Conecte e toque em “Tentar de novo”.' : 'Nenhuma base respondeu agora.', [['Tentar de novo', function () { rodarArtigos(anterior); }], ['Meus artigos', function () { artigosSalvos(); }]], [linksArtigos(a.assunto)]);
        reagir('ops');
      });
    }
    function artigos(pedidoArt, bruto) {
      if (!g.PaulusArtigos) return dizer('A busca de artigos não carregou. Recarregue o aplicativo.');
      if (pedidoArt.salvos) return artigosSalvos();
      var q = pedidoArt.assunto, texto = bruto || q;
      if (p.crise(texto)) {
        vez++;
        return dizer('Não mandei isso para as bases de artigos. Se é sobre você e está difícil agora, ligue 188 (CVV, gratuito, 24 horas) ou 192 em emergência.', [['Levar para a conversa', function () { fazer(function () { p.conversar(texto); }); }]]);
      }
      if (p.sensivel(texto) || p.sensivel(q)) { vez++; dizer('Isso parece dado pessoal. Não envio; busque só o assunto, sem nome nem documento.'); return reagir('ops'); }
      var filtros = {}; Object.keys(pedidoArt.filtros || {}).forEach(function (k) { filtros[k] = pedidoArt.filtros[k]; });
      art = { assunto: q, scielo: !!pedidoArt.scielo, filtros: filtros, res: null, k: 0, painel: false };
      rodarArtigos();
    }
    // sem assunto: pede um e, com arquivo em português aberto, sugere os termos dele (só vai o que a pessoa tocar)
    function pedirArtigos() {
      function perguntar(extras) {
        dizer('Sobre qual assunto? Escreva depois de “artigos sobre” e toque em Enter.' + (extras.length ? ' Ou toque num termo deste arquivo.' : ''), extras.concat([['Meus artigos', function () { artigosSalvos(); }]]));
        campo.value = 'artigos sobre '; campo.focus();
      }
      mem.ultima = 'artigos';
      if (!p.atual() || p.estrangeiro()) { vez++; return perguntar([]); }
      ler(function (x) {
        var e = E(), temas = x.estrangeiro ? [] : C.temas(e, e.frasesDe(e.marcarPartes(e.semRepeticoes(x.unidades))), 5);
        perguntar(temas.filter(function (t) { return !p.sensivel(t); }).map(function (t) { return [t, function () { campo.value = ''; artigos({ assunto: t }); }]; }));
      });
    }
    function achadosArtigos(voltar) {
      var A = g.PaulusArtigos, s = A.sinteseLocal(art.res.itens, art.assunto);
      vez++;
      if (!s.usados.length) return dizer('Esses artigos não trazem resumo para juntar.', [['Voltar aos resultados', voltar]]);
      var texto = A.secoesLocais(s).map(function (x) { return x.nome + '\n' + x.linhas.map(function (l) { return '• ' + l; }).join('\n'); }).join('\n\n');
      var refs = s.usados.map(function (u) { return '[' + u.codigo + '] ' + refArtigo(u.artigo); }).join('\n');
      var cp = botaoWeb('Copiar com as referências', function () { copiar(texto + '\n\n' + refs, cp, 'Copiado'); });
      dizer('Frases tiradas dos resumos de ' + s.usados.length + ' artigos, no aparelho e sem IA. Não substitui a leitura.', [['Voltar aos resultados', voltar]], [
        el('div', { class: 'lvm-achado' }, [el('p', { class: 'lvm-texto', text: texto }), el('div', { class: 'lvm-acoes' }, [cp])]),
        el('div', { class: 'lvm-achado' }, s.usados.map(function (u) { return el('a', { href: u.artigo.url, target: '_blank', rel: 'noopener noreferrer', class: 'lvm-link', text: '[' + u.codigo + '] ' + u.artigo.titulo }); }))
      ]);
      caixa.scrollTop = 0;
    }
    function artigosSalvos(k) {
      var l = g.PaulusArtigos ? g.PaulusArtigos.lerSalvos() : [];
      vez++; mem.ultima = 'artigos-salvos'; pensar(false);
      k = Math.max(0, Math.min(k || 0, l.length - 1));
      if (!l.length) return dizer('Você ainda não salvou nenhum artigo.', [['Buscar artigos', pedirArtigos]]);
      var voltar = function () { artigosSalvos(k); }, ops = [];
      if (k) ops.push(['Anteriores', function () { artigosSalvos(k - 3); }]);
      if (k + 3 < l.length) ops.push(['Mais', function () { artigosSalvos(k + 3); }]);
      ops = ops.concat(opcoesExportar(l));
      ops.push(opcaoFormato(voltar), ['Buscar artigos', pedirArtigos]);
      dizer(l.length + (l.length === 1 ? ' artigo salvo neste aparelho:' : ' artigos salvos neste aparelho:'), ops, l.slice(k, k + 3).map(function (a) { return cartaoArtigo(a, voltar); }));
      caixa.scrollTop = 0;
    }
    function opcaoArtigos(q) { var alvo = C.termo(q); return alvo && g.PaulusArtigos ? [['Artigos científicos', function () { artigos({ assunto: alvo }); }]] : []; }

    // pesquisa na internet: só o termo pedido sai do aparelho, nunca o texto do arquivo
    function pedirTermo() { dizer('Escreva o termo depois de “pesquisar” e toque em Enter.'); campo.value = 'pesquisar '; campo.focus(); }
    function opcaoWeb(q) { var alvo = C.termo(q); return alvo ? [['Pesquisar na internet', function () { web(alvo); }]] : []; }
    function marcado(texto, q) {   // parágrafo com as palavras procuradas destacadas, sem innerHTML
      return el('p', {}, String(texto || '').split(/([^0-9A-Za-zÀ-ÿ]+)/).map(function (x) {
        return x && C.casaTermo(x, q) ? el('mark', { text: x }) : document.createTextNode(x);
      }));
    }
    function botaoWeb(texto, fn) { var b = el('button', { type: 'button', class: 'lv-bt', text: texto }); b.addEventListener('click', fn); return b; }
    function referencia(x) { return (x.title || x.url) + '. Disponível em: ' + x.url + '. Acesso em: ' + new Date().toLocaleDateString('pt-BR') + '.'; }
    function copiar(texto, bt, feito) {
      Promise.resolve().then(function () { return navigator.clipboard.writeText(texto); })
        .then(function () { bt.textContent = feito; }, function () { window.prompt('Copie o texto:', texto); });
    }
    function lerAqui(x, q, voltar) {
      var minha = ++vez, links = [['Voltar aos resultados', voltar], ['Abrir a página', function () { window.open(x.url, '_blank', 'noopener,noreferrer'); }]];
      dizer('Lendo a página…'); pensar(true);
      p.lerPagina(x.url, q).then(function (r) {
        if (minha !== vez) return;
        var t = C.trechosDaPagina(r && r.text, q);
        dizer(t.length ? 'Em ' + C.fonte(x.url).site + ', sobre “' + q + '”:' : 'Não achei “' + q + '” no texto que consegui ler desta página.', links, t.map(function (f) {
          var bt = botaoWeb('Copiar trecho com a fonte', function () { copiar('“' + f + '”\n' + referencia(x), bt, 'Trecho copiado'); });
          return el('div', { class: 'lvm-achado' }, [marcado(f, q), bt]);
        }));
      }).catch(function () { if (minha === vez) { dizer('Não consegui ler esta página.', links); reagir('ops'); } });
    }
    function abrirPdf(x, voltar) {
      var minha = ++vez;
      dizer('Baixando o PDF…'); pensar(true);
      p.abrirPdfWeb(x.url, x.title, function () { return minha === vez; }).then(function () { if (minha === vez) mostrar(false); })
        .catch(function () { if (minha === vez) { dizer('Não consegui trazer este PDF (o limite é 1 MB). Baixe pelo link e use “Adicionar arquivo”.', [['Voltar aos resultados', voltar]]); reagir('ops'); } });
    }
    function destaque(lista, q) {
      var r = C.respostaRapida(lista, q);
      return r ? [el('div', { class: 'lvm-achado lvm-rapida' }, [marcado(r.frase, q), el('small', { text: 'Do resumo de ' + C.fonte(r.url).site })])] : [];
    }
    function cartao(x, q, voltar) {
      var f = C.fonte(x.url), ref = botaoWeb('Copiar referência', function () { copiar(referencia(x), ref, 'Referência copiada'); });
      return el('div', { class: 'lvm-achado' }, [
        el('a', { href: x.url, target: '_blank', rel: 'noopener noreferrer', class: 'lvm-link', text: x.title || x.url }),
        el('small', { text: f.site + (f.oficial ? ' (fonte oficial)' : '') + (f.pdf ? ' (PDF)' : '') }),
        marcado(x.snippet, q),
        el('div', { class: 'lvm-acoes' }, [f.pdf ? botaoWeb('Abrir no leitor', function () { abrirPdf(x, voltar); }) : botaoWeb('Ler aqui', function () { lerAqui(x, q, voltar); }), ref])
      ]);
    }
    var guardados = {};   // pesquisas já feitas: trocar de filtro e voltar não repete o pedido
    function web(q, extras, filtro) {
      if (!q) return pedirTermo();
      if (p.sensivel(q)) { dizer('Isso parece dado pessoal. Não envio para a internet; pesquise só o assunto, sem nome nem documento.'); return reagir('ops'); }
      var minha = ++vez, f = filtro || C.FILTROS_WEB[0];
      mem.ultima = 'web';
      var filtros = C.FILTROS_WEB.filter(function (o) { return o !== f; }).map(function (o) { return [o[0], function () { web(q, extras, o); }]; }).concat(opcaoArtigos(q));
      dizer('Pesquisando “' + q + '” na internet…'); pensar(true);
      var consulta = f[1] ? q + ' ' + f[1] : q;
      (guardados.hasOwnProperty(consulta) ? Promise.resolve(guardados[consulta]) : p.web(consulta)).then(function (r) {
        if (minha !== vez) return;
        var lista = C.arrumarResultados(r && r.results);
        if (lista.length) guardados[consulta] = r;
        if (p.atual()) filtros.push(['Procurar no arquivo', function () { fazer(function () { p.buscar(q); }); }]);
        if (!lista.length) { dizer('Não achei resultados para “' + q + '”. Tente outro filtro.', filtros.concat(extras || [])); return reagir('ops'); }
        (function mostrarDe(k) {
          var voltar = function () { vez++; mostrarDe(k); };
          var paginas = [];
          if (k) paginas.push(['Anteriores', function () { mostrarDe(k - 3); }]);
          if (k + 3 < lista.length) paginas.push(['Mais resultados', function () { mostrarDe(k + 3); }]);
          dizer(f[0] + ', sobre “' + q + '” (confira a fonte):', filtros.concat(paginas, extras || []), (k ? [] : destaque(lista, q)).concat(lista.slice(k, k + 3).map(function (x) { return cartao(x, q, voltar); })));
        })(0);
      }).catch(function (e) {
        if (minha !== vez) return;
        dizer(e && e.status ? e.message : navigator.onLine === false ? 'Sem internet. Conecte e toque em “Tentar de novo”.' : 'Não consegui pesquisar agora. Tente de novo.', [['Tentar de novo', function () { web(q, extras, f); }]].concat(extras || [])); reagir('ops');
      });
    }
    function comLugar(x, t) { return { u: t.u, frase: t.frase, lugar: x.lugar(t.u) }; }
    // solta: frase sem cara de pergunta. Só responde se todas as palavras estiverem no texto; senão, pergunta o que fazer
    // raciocínio com a IA: vão a pergunta e trechos do arquivo, só depois que a pessoa aceita
    function opcaoIA(q) { return p.iaDisponivel() ? [['Explicar com a IA', function () { ia(q); }]] : []; }
    function ia(q) {
      if (!p.iaDisponivel()) return dizer('A IA não está disponível agora. Posso procurar no texto.', [['Procurar no texto', function () { consulta(q, false, true); }]]);
      if (!p.aceitarIA()) return dizer('Certo, nada foi enviado.', [['Procurar no texto', function () { consulta(q, false, true); }]]);
      var id = p.atual().id;
      if (mem.livro !== id) { mem.livro = id; mem.conversa = []; }
      ler(function (x) {
        var minha = vez, atual = p.aqui(), soAqui = /\b(esta|essa|nesta|nessa) (pagina|parte)\b|\b(aqui|este trecho|esse trecho)\b/.test(simples(q));
        var texto = x.unidades.filter(function (u, k) { return !soAqui || k === atual; }).map(function (u) {
          return u.blocos.map(function (b) { return '(' + x.lugar(u.i) + ') ' + b.t; }).join('\n\n');
        }).join('\n\n');
        dizer('Pensando sobre o texto…'); pensar(true); mem.ultima = 'ia';
        p.perguntarIA(q, texto, mem.conversa.slice(-6)).then(function (r) {
          if (minha !== vez) return;
          var resposta = String((r && r.texto) || '').replace(/\*\*|^#+ /gm, '');
          if (!r || r.tipo !== 'ia') { dizer(resposta || 'A IA não respondeu.', [['Procurar no texto', function () { consulta(q, false, true); }]]); return reagir('ops'); }
          mem.conversa.push({ papel: 'usuario', texto: q }, { papel: 'paulus', texto: resposta });
          dizer(resposta + (r.avisos && r.avisos.length ? '\n\n' + r.avisos.join(' ') : ''), [['Procurar no texto', function () { consulta(q, false, true); }]]);
        }).catch(function () { if (minha === vez) { dizer('A IA não respondeu agora. Tente de novo.'); reagir('ops'); } });
      });
    }
    // consulta às habilidades: roteiros do próprio aplicativo, lidos no aparelho
    function opcaoHabilidade(q) { return [['Ver nas habilidades', function () { habilidade(C.termo(q) || q); }]]; }
    function abrirHabilidade(h, voltar) {
      vez++; mem.ultima = 'habilidade'; caixa.scrollTop = 0;
      dizer(h.nome + '\n\n' + String(h.instrucoes).replace(/\*\*|`/g, '').replace(/^- /gm, '• '), voltar ? [['Voltar à lista', voltar]] : []);
    }
    function pedirHabilidade() { dizer('Escreva o assunto depois de “habilidade” e toque em Enter.'); campo.value = 'habilidade '; campo.focus(); }
    function habilidade(q) {
      var minha = ++vez;
      dizer('Consultando as habilidades…'); pensar(true);
      p.habilidades().then(function (lista) {
        if (minha !== vez) return;
        if (!q) { dizer('Conheço ' + lista.length + ' habilidades do aplicativo. Sobre qual assunto?'); campo.value = 'habilidade '; campo.focus(); return; }
        var todas = C.acharHabilidades(lista, q, lista.length), achadas = todas.slice(0, 60);
        if (!achadas.length) return dizer('Não achei habilidade sobre “' + q + '”. Tente com outras palavras.', [['Outro assunto', pedirHabilidade]]);
        (function mostrarDe(k) {
          if (achadas.length === 1) return abrirHabilidade(achadas[0]);
          dizer(todas.length + ' habilidades sobre “' + q + '”' + (todas.length > achadas.length ? '; mostro as ' + achadas.length + ' mais próximas. Qual?' : '. Qual?'), achadas.slice(k, k + 6).map(function (h) {
            return [h.nome, function () { abrirHabilidade(h, function () { mostrarDe(k); }); }];
          }).concat(k + 6 < achadas.length ? [['Mais', function () { mostrarDe(k + 6); }]] : []));
        })(0);
      }).catch(function () { if (minha === vez) { dizer('Não consegui carregar as habilidades. Na primeira vez é preciso internet.'); reagir('ops'); } });
    }
    // lista dos termos já procurados: fica só neste aparelho, para rever e estudar depois
    var CHAVE_TERMOS = 'paulus-leitor-termos';
    function lerTermos() { try { var l = JSON.parse(localStorage.getItem(CHAVE_TERMOS)); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
    function guardarTermo(t, texto, origem) {
      var resumo = String(texto || '').replace(/\s+/g, ' ').slice(0, 300);
      var lista = [{ t: t, d: resumo, o: origem }].concat(lerTermos().filter(function (x) { return simples(x.t) !== simples(t); })).slice(0, 100);
      try { localStorage.setItem(CHAVE_TERMOS, JSON.stringify(lista)); } catch (e) { /* sem espaço: segue sem guardar */ }
    }
    function meusTermos(k) {
      var lista = lerTermos(); k = k || 0; vez++; mem.ultima = 'termos'; pensar(false); caixa.scrollTop = 0;
      if (!lista.length) return dizer('Você ainda não procurou nenhum termo. Selecione uma palavra no texto e toque em “O que significa?”.');
      var ops = lista.slice(k, k + 8).map(function (x) { return [x.t, function () {
        dizer(x.t + (x.d ? '\n\n' + x.d : '') + (x.o ? '\n\nFonte: ' + x.o : ''), [['Procurar de novo', function () { significado(x.t); }], ['Voltar aos termos', function () { meusTermos(k); }]]);
      }]; });
      if (k + 8 < lista.length) ops.push(['Mais', function () { meusTermos(k + 8); }]);
      ops.push(['Apagar a lista', function () { dizer('Apagar os ' + lista.length + ' termos guardados?', [['Sim, apagar', function () { try { localStorage.removeItem(CHAVE_TERMOS); } catch (e) { /* ok */ } meusTermos(); }], ['Não', function () { meusTermos(k); }]]); }]);
      dizer(lista.length + (lista.length === 1 ? ' termo procurado:' : ' termos procurados:'), ops);
    }
    function bloco(frase, fonte) { return el('div', { class: 'lvm-achado' }, [el('p', { text: frase }), el('p', { text: fonte })]); }
    // a definição que o próprio arquivo aberto dá; sem arquivo, sem texto ou em outra língua, nada
    function noTexto(q) {
      if (!p.atual() || p.estrangeiro()) return Promise.resolve(null);
      return p.texto(function () {}).then(function (x) {
        if (!x || x.estrangeiro) return null;
        var r = C.consultar(E(), x.unidades, 'o que é ' + q);
        return r.definicao ? { frase: r.definicao.frase, lugar: x.lugar(r.definicao.u) } : null;
      }).catch(function () { return null; });
    }
    // termo desconhecido: a definição do próprio texto e a base do Paulus (no aparelho); se não houver nada, a internet (só o termo sai)
    function significado(q, bruto) {
      if (!q) return dizer('Escreva “o que é” seguido do termo.');
      var minha = ++vez, privado = p.sensivel(bruto || q) || p.sensivel(q);
      mem.ultima = 'significado';
      dizer('Procurando “' + q + '”…'); pensar(true);
      var ops = (p.atual() ? [['Ver neste texto', function () { consulta(q, false, true); }]] : []).concat([['Ver nas habilidades', function () { habilidade(q); }]], privado ? [] : opcaoArtigos(q));
      Promise.all([noTexto(q), p.base(q).catch(function () { return null; })]).then(function (res) {
        if (minha !== vez) return;
        var aqui = res[0], r = res[1];
        var trechos = (r && r.trechos) || [], psi = String((r && r.psicologia) || '').replace(/\n*Tem mais neste tema[^\n]*/, '').replace(/\*\*|^_|_$/gm, '');
        var gl = r && r.glossario;
        if (!aqui && !gl && !psi && !trechos.length) {
          if (privado) return dizer('Não achei na base. Não envio para a internet o que parece dado pessoal.', ops);
          return web(q, ops, C.FILTROS_WEB[1]);
        }
        var mais = [];
        var blocos = (gl || psi ? [] : trechos).map(function (x) { return bloco(x.texto, 'Fonte: ' + [x.titulo, x.referencia].filter(Boolean).join(' — ')); });
        // o que o próprio arquivo diz vem primeiro, acima do roteiro ou da base
        var doTexto = aqui ? 'Neste texto, ' + aqui.lugar + ':\n' + aqui.frase : '';
        if (!privado) {
          if (aqui) guardarTermo(q, aqui.frase, 'o texto lido, ' + aqui.lugar);
          else if (gl) guardarTermo(q, gl.texto, 'glossário do Paulus');
          else if (psi) guardarTermo(q, psi, 'roteiros do Paulus');
          else guardarTermo(q, trechos[0].texto, [trechos[0].titulo, trechos[0].referencia].filter(Boolean).join(' — '));
        }
        var principal = gl ? gl.termo + '\n' + gl.texto + '\n(glossário do Paulus)' : psi || (trechos.length ? 'Na base, sobre “' + q + '”:' : '');
        // com definição direta, os roteiros e trechos ficam atrás de um botão
        if (gl && (psi || trechos.length)) mais = [['Mais sobre isso', function () {
          dizer(psi || 'Na base, sobre “' + q + '”:', ops.concat(opcaoWeb(q)), (psi ? [] : trechos).map(function (x) { return bloco(x.texto, 'Fonte: ' + [x.titulo, x.referencia].filter(Boolean).join(' — ')); }));
          caixa.scrollTop = 0;
        }]];
        dizer([doTexto, principal].filter(Boolean).join('\n\n'), mais.concat(ops, opcaoWeb(q), [['Meus termos', function () { meusTermos(); }]]), blocos);
        caixa.scrollTop = 0;
      });
    }
    function consulta(q, solta, local) {
      // depois do primeiro aceite, pergunta de motivo ou relação vai direto para a IA
      if (!local && p.iaAceita() && p.iaDisponivel() && C.pedeRaciocinio(q)) return ia(q);
      // em texto de outra língua a pergunta precisa de tradução: quem cuida disso é o painel de estudo
      if (p.estrangeiro()) return solta ? duvida(q) : fazer(function () { p.perguntar(q); });
      ler(function (x) {
        if (x.estrangeiro) return fazer(function () { p.perguntar(q); });
        var r = C.consultar(E(), x.unidades, q);
        if (solta && (!r.achados.length || r.ausentes.length)) return duvida(q);
        r.achados = r.achados.map(function (a) { return comLugar(x, a); });
        if (r.definicao) r.definicao = comLugar(x, r.definicao);
        r.aviso = x.aviso; r.pergunta = q;
        mem.consulta = r; mem.pos = 0; mem.ultima = 'consulta';
        mostrarAchados();
      });
    }
    function duvida(q) {
      var ops = [['Perguntar ao texto', function () { consulta(q); }], ['Procurar a palavra', function () { fazer(function () { p.buscar(q); }); }]];
      dizer('Não tenho certeza do que fazer com “' + q + '”. Foi isto?', ops.concat(opcaoIA(q), opcaoHabilidade(q), opcaoWeb(q)));
    }
    function assunto() {
      ler(function (x) {
        var e = E(), blocos = e.marcarPartes(e.semRepeticoes(x.unidades)), letras = 0;
        blocos.forEach(function (b) { if (b.parte !== 'referencias') letras += b.t.length; });
        var temas = C.temas(e, e.frasesDe(blocos), 6), min = g.PaulusLeitorNucleo.minutos(letras);
        if (!temas.length) return dizer('Não há texto suficiente para dizer o assunto.' + (x.aviso ? ' ' + x.aviso : ''));
        dizer('Os termos que mais se repetem: ' + temas.join(', ') + '.' + (min ? ' Leitura completa: cerca de ' + min + ' min.' : '') + (x.aviso ? ' ' + x.aviso : ''),
          [['Resumo rápido', rapido], ['Me teste', revisar]].concat(x.estrangeiro ? [] : temas.slice(0, 4).map(function (t) { return [t, function () { consulta(t); }]; })));
      });
    }
    function rapido() {
      if (p.estrangeiro()) return fazer(function () { p.resumir(true); });
      ler(function (x) {
        var fs = C.rapido(E(), x.unidades);
        if (!fs.length) return dizer('Não há frases suficientes para um resumo.');
        dizer('As frases que mais representam o texto (tiradas dele, sem reescrever):' + (x.aviso ? ' ' + x.aviso : ''),
          [['Resumo completo', function () { fazer(function () { p.resumir(false); }); }]], fs.map(function (f) { return trechoEl(comLugar(x, f)); }));
      });
    }
    function comparar(a, b) {
      if (p.estrangeiro()) return fazer(function () { p.perguntar(a + ' ' + b); });
      ler(function (x) {
        var r = C.comparar(E(), x.unidades, a, b);
        dizer(r.texto + (x.aviso ? ' ' + x.aviso : ''), [], r.trechos.map(function (t) { return trechoEl(comLugar(x, t)); }));
      });
    }
    function contar(q) {
      ler(function (x) {
        var r = C.contar(E(), x.unidades, q), antes = r.avisos.length ? r.avisos.join(' ') + ' ' : '';
        if (!r.total) return dizer(antes + '“' + r.termo + '” não aparece no texto.' + (x.aviso ? ' ' + x.aviso : ''), [['Procurar a palavra', function () { fazer(function () { p.buscar(q); }); }]]);
        var topo = r.onde.slice().sort(function (a, b) { return b.n - a.n || a.u - b.u; }).slice(0, 8);
        dizer(antes + '“' + r.termo + '” aparece ' + r.total + (r.total === 1 ? ' vez' : ' vezes') + ' em ' + r.onde.length + (r.onde.length === 1 ? ' lugar' : ' lugares') + (r.onde.length > 8 ? '. Onde mais aparece:' : ':') + (x.aviso ? ' ' + x.aviso : ''),
          topo.sort(function (a, b) { return a.u - b.u; }).map(function (o) { return [x.lugar(o.u) + ' (' + o.n + ')', function () { fazer(function () { p.irTrecho(o.u, r.termo); }); }]; }));
      });
    }
    // lê um arquivo de cada vez, para não pesar no celular; um pedido novo ou a caixa fechada interrompem
    function estante(q) {
      var minha = ++vez, lista = p.livros().slice(), fontes = [], fora = [];
      if (!lista.length) return dizer('A estante está vazia.', [['Adicionar arquivo', function () { fazer(p.adicionar); }]]);
      (function proximo(k) {
        if (minha !== vez) return;
        if (k >= lista.length) return responder();
        dizer('Procurando na estante… ' + (k + 1) + ' de ' + lista.length); pensar(true);
        p.textoFechado(lista[k]).then(function (u) {
          if (u && u.some(function (x) { return x.blocos.length; })) fontes.push({ b: lista[k], unidades: u }); else fora.push(lista[k].titulo);
          setTimeout(function () { proximo(k + 1); }, 0);
        });
      })(0);
      function responder() {
        var r = C.naEstante(E(), fontes, q).slice(0, 4);
        var sem = fora.length ? ' Não consegui ler (senha ou só imagem): ' + fora.slice(0, 3).join(', ') + (fora.length > 3 ? ' e mais ' + (fora.length - 3) : '') + '.' : '';
        mem.ultima = 'estante';
        if (!r.length) return dizer('Nenhum arquivo que consegui ler fala de “' + q + '”. Se o texto for em outra língua, escreva as palavras nela.' + sem);
        dizer((r.length === 1 ? 'Só um arquivo fala disso.' : 'Do que mais responde para o que menos:') + sem, [], r.map(function (x) {
          var ir = el('button', { type: 'button', class: 'lv-bt', text: 'Abrir neste trecho' });
          ir.addEventListener('click', function () { fazer(function () { p.abrirNoTrecho(x.b, x.melhor.u, x.melhor.frase); }); });
          return el('div', { class: 'lvm-achado' }, [el('p', { text: x.b.titulo + ' · ' + x.trechos + (x.trechos === 1 ? ' trecho' : ' trechos') + (x.avisos.length ? ' · ' + x.avisos.join(' ') : '') }), el('p', { text: '“' + x.melhor.frase + '”' }), el('div', { class: 'lvm-opcoes' }, [ir])]);
        }));
      }
    }
    // só a página (ou parte) que está na tela
    function daqui(x) { var u = x.unidades[p.aqui()]; return u && u.blocos.length ? [u] : []; }
    function aqui() {
      ler(function (x) {
        var nome = p.folha() ? 'página' : 'parte', u = daqui(x);
        var saidas = [['Ouvir daqui', function () { fazer(p.ouvir); }]].concat(p.estrangeiro() ? [['Traduzir', function () { fazer(p.traduzir); }]] : []);
        if (!u.length) return dizer('Não há texto para ler nesta ' + nome + '.' + (x.aviso ? ' ' + x.aviso : ''), saidas);
        var e = E(), temas = C.temas(e, e.frasesDe(e.marcarPartes(u)), 4), frases = C.rapido(e, u);
        dizer('Nesta ' + nome + (temas.length ? ', atenção a: ' + temas.join(', ') + '. Toque num termo para ver o que o texto diz' : '') + '.' + (frases.length ? ' Frases principais:' : ''),
          temas.map(function (t) { return [t, function () { consulta(t); }]; }).concat([['Me teste nesta ' + nome, function () { revisar(true); }]], opcaoIA('Explique com palavras simples o que diz esta ' + nome), saidas),
          frases.map(function (f) { return trechoEl(comLugar(x, f)); }));
      });
    }
    function revisar(soAqui) {
      ler(function (x) {
        var lista = C.revisao(E(), soAqui === true ? daqui(x) : x.unidades, 5), k = 0, certas = 0;
        if (!lista.length) return dizer('O texto é curto demais para eu montar perguntas.');
        function pergunta() {
          var q = lista[k];
          dizer('Pergunta ' + (k + 1) + ' de ' + lista.length + '. Complete: ' + q.lacuna, q.opcoes.map(function (o) { return [o, function () { responder(o); }]; }));
        }
        function responder(o) {
          var q = lista[k], certo = o === q.certo;
          if (certo) certas++;
          k++;
          var fim = k >= lista.length;
          dizer((certo ? 'Isso mesmo. ' : 'No texto é “' + q.certo + '”. ') + (fim ? 'Você acertou ' + certas + ' de ' + lista.length + '.' : ''),
            [fim ? ['De novo', function () { revisar(soAqui); }] : ['Próxima', pergunta]], [trechoEl(comLugar(x, q))]);
          reagir(certo ? 'feliz' : 'ops');
        }
        pergunta();
      });
    }

    // o que o ícone diz ao ser tocado: uma observação sobre o momento, não só a lista de botões
    function observacao(b) {
      if (b) {
        var pct = Math.round((b.prog || 0) * 100);
        return (pct >= 80 && pct < 100 ? 'Falta pouco: ' + pct + '%. ' : '') + 'Pergunte algo sobre o texto ou escolha:';
      }
      var r = C.recomendar(p.livros());
      return r.length && ultimo() ? 'Se ajudar, eu começaria por “' + r[0].b.titulo + '”: ' + r[0].porque + '.' : 'O que faço com os seus arquivos?';
    }
    function inicio() {
      var b = p.atual(), fora = !!b && p.estrangeiro(), ops = b
        ? [[fora ? 'Resumir em português' : 'Resumir', 'resumir'], ['Ouvir', 'ouvir'], ['Baixar', 'baixar'], ['Excluir', 'excluir']].map(function (o) { return [o[0], function () { usar(o[1], b, fora && o[1] === 'resumir'); }]; })
          .concat([['Resumir capítulo', function () { fazer(function () { p.resumir(fora, { capitulo: '' }); }); }]])
          .concat([['Do que se trata?', assunto], ['Resumo rápido', rapido], ['Me teste', revisar]])
          .concat([['Pesquisar na internet', pedirTermo]])
          .concat([['Procurar', function () { fazer(function () { p.buscar(''); }); }], ['Traduzir', function () { fazer(p.traduzir); }], ['Parar voz', function () { fazer(p.parar); }]])
          .concat([['Biblioteca', function () { fazer(p.biblioteca); }]])
        : [['Adicionar arquivo', function () { fazer(p.adicionar); }]].concat(['abrir', 'resumir', 'baixar', 'excluir'].map(function (a) { return [USOS[a], function () { escolher(a, ''); }]; }));
      ops.push(['Artigos científicos', pedirArtigos]);
      ops.push(['Habilidades', pedirHabilidade]);
      if (lerTermos().length) ops.push(['Meus termos', function () { meusTermos(); }]);
      if (b) ops.unshift(['Me ajude nesta ' + (p.folha() ? 'página' : 'parte'), aqui]);
      if (!b && p.livros().length) ops.unshift(['O que ler agora?', recomendar]);
      if (!b && ultimo()) ops.unshift(['Continuar lendo', function () { continuar(); }]);
      dizer(observacao(b), ops);
    }

    var AJUDA = 'Pode escrever do seu jeito. Na estante: “qual livro fala de apego?”, “o que devo ler?”, “onde parei”, “abrir o último que adicionei”, “quanto li hoje”. Com o arquivo aberto: “me ajude nesta página”, “não entendi”, “pense: por que o autor diz isso?” (usa a IA), pergunte (“o que é apego?”, depois “e vínculo?” ou “mais”), “do que se trata”, “resumir capítulo 2”, “resumir páginas 3 a 8”, “qual a diferença entre apego e vínculo”, “quantas vezes aparece cuidado”, “o que significa resiliência” (procura no texto e na base; se não achar, na internet), “meus termos” (os que você já procurou), “habilidade visita domiciliar” (os roteiros do aplicativo), “pesquisar apego” (na internet), “artigos sobre apego” (em revistas científicas), “artigos salvos” (depois da busca: “só em português”, “mais recentes”, “últimos 3 anos”, “sem filtros”, “copiar referências”, “baixar ris”), “resumo rápido”, “me teste”, “página 10”, “em quantos dias termino lendo 20 minutos”. Dá para juntar: “abrir relatório e resumir”.';
    function pedido(texto) {
      vez++;
      if (ajustarArtigos(texto)) return;
      var pa = C.pedidoArtigos(texto, g.PaulusArtigos, { aberto: !!p.atual(), opcoes: mem.opcoes.length, ultima: mem.ultima });
      if (pa) { mem.ultimoPedido = texto; return artigos(pa, texto); }
      if (mem.ultima === 'artigos' && art && art.res && /^(mais|tem mais)$/i.test(texto.trim())) return art.k + 3 < art.res.itens.length ? mostrarArtigos(art.k + 3) : rodarArtigos(art.res);
      var passos = C.passos(texto);
      if (passos.length > 1) return executar(passos);
      executar([texto]);
    }
    // faz o primeiro passo; os que sobram seguem quando o arquivo abrir ou logo depois de uma ação imediata
    function executar(passos) {
      var texto = passos[0], depois = passos.slice(1);
      var i = C.interpretar(texto, { aberto: !!p.atual(), opcoes: mem.opcoes.length, ultima: mem.ultima });
      function seguir() { if (depois.length) executar(depois); }
      if (i.tipo === 'opcao') return mem.opcoes[i.i][1]();
      if (i.tipo === 'repetir') return mem.ultimoPedido ? pedido(mem.ultimoPedido) : dizer('Ainda não há um pedido para repetir.');
      if (i.tipo === 'mais') {
        if (!mem.consulta || mem.pos + 2 >= mem.consulta.achados.length) return dizer('Não há mais trechos sobre isso.');
        mem.pos += 2; return mostrarAchados();
      }
      if (i.tipo !== 'nada') { mem.ultimoPedido = texto; mem.ultima = i.tipo; }
      if (i.tipo === 'web') return web(i.q);
      if (i.tipo === 'ia') return ia(i.q);
      if (i.tipo === 'habilidade') return habilidade(i.q);
      if (i.tipo === 'aqui') return aqui();
      if (i.tipo === 'ajuda') return dizer(AJUDA);
      if (i.tipo === 'continuar') return continuar(depois);
      if (i.tipo === 'recomendar') return recomendar();
      if (i.tipo === 'panorama') return dizer(C.panorama(p.livros()), [['O que ler agora?', recomendar]]);
      if (i.tipo === 'meta') return meta();
      if (i.tipo === 'livro') return escolher(i.acao, i.nome, i.portugues, depois);
      if (i.tipo === 'adicionar') return fazer(p.adicionar);
      if (i.tipo === 'tema') { fazer(function () { p.tema(i.t); }); return seguir(); }
      if (i.tipo === 'buscar') { if (!p.atual()) return dizer('Abra um arquivo para procurar dentro dele.'); return fazer(function () { p.buscar(i.q); }); }
      if (i.tipo === 'falta') return dizer(p.falta());
      if (i.tipo === 'prazo') return prazo(i.min);
      if (i.tipo === 'assunto') return assunto();
      if (i.tipo === 'termos') return meusTermos();
      if (i.tipo === 'significado') return significado(C.termo(i.q), texto);
      if (i.tipo === 'consulta' && i.definir && C.ehTermo(i.q) && !/^quem\b/.test(simples(texto))) return significado(C.termo(i.q), texto);
      if (i.tipo === 'consulta') return consulta(i.q);
      if (i.tipo === 'estante') return estante(i.q);
      if (i.tipo === 'comparar') return comparar(i.a, i.b);
      if (i.tipo === 'contar') return contar(i.q);
      if (i.tipo === 'rapido') return rapido();
      if (i.tipo === 'revisar') return revisar();
      if (i.tipo === 'resumirParte') return fazer(function () { p.resumir(i.portugues, i.alvo); });
      if (i.tipo === 'pagina') {
        mostrar(false);
        if (!p.pagina(i.n)) return dizer('Ir para uma página só funciona em PDF.');
        return seguir();
      }
      if (i.tipo === 'direta') { fazer(p[i.acao]); return seguir(); }
      // não é um comando: com o arquivo aberto, pode ser um assunto do texto
      if (p.atual()) return consulta(i.q, true);
      var achados = C.acharLivros(p.livros(), i.q || texto).livros.slice(0, 4);
      var ops = i.q ? achados.map(function (b) { return ['Abrir ' + b.titulo, function () { usar('abrir', b); }]; }) : [];
      if (i.q && p.livros().length) ops.push(['Procurar nos textos', function () { estante(i.q); }]);
      dizer(ops.length ? 'Não tenho certeza do que fazer com “' + texto + '”. Foi isto?' : 'Não entendi. Escreva “ajuda” para ver exemplos.', ops);
    }

    // a caixa abre para o lado que tem espaço
    function posicionar() {
      var r = botao.getBoundingClientRect();
      tudo.classList.toggle('abaixo', r.top < innerHeight / 2); tudo.classList.toggle('direita', r.left < innerWidth / 2);
    }
    var toque = null, arrastou = false;
    // lembra onde a pessoa deixou o ícone, sempre dentro da tela
    function por(d, b) { tudo.style.right = Math.max(8, Math.min(innerWidth - 64, d)) + 'px'; tudo.style.bottom = Math.max(8, Math.min(innerHeight - 64, b)) + 'px'; }
    function lugar() { try { var l = JSON.parse(localStorage.getItem('paulus-leitor-mascote')); if (l) por(l.d, l.b); } catch (e) { /* ok */ } }
    lugar(); window.addEventListener('resize', lugar);
    raiz.addEventListener('pointerdown', function (e) { if (!tudo.contains(e.target)) mostrar(false); }, true);
    botao.addEventListener('pointerdown', function (e) { var r = tudo.getBoundingClientRect(); toque = { x: e.clientX, y: e.clientY, d: innerWidth - r.right, b: innerHeight - r.bottom }; arrastou = false; try { botao.setPointerCapture(e.pointerId); } catch (x) { /* ok */ } });
    botao.addEventListener('pointermove', function (e) {
      if (!toque) return;
      var dx = e.clientX - toque.x, dy = e.clientY - toque.y;
      if (!arrastou && Math.abs(dx) + Math.abs(dy) < 8) return;
      arrastou = true; mostrar(false); tudo.classList.add('arrastando');
      por(toque.d - dx, toque.b - dy);
    });
    ['pointerup', 'pointercancel'].forEach(function (n) { botao.addEventListener(n, function () {
      if (toque && arrastou) try { localStorage.setItem('paulus-leitor-mascote', JSON.stringify({ d: parseFloat(tudo.style.right), b: parseFloat(tudo.style.bottom) })); } catch (e) { /* ok */ }
      toque = null; tudo.classList.remove('arrastando');
    }); });
    botao.addEventListener('click', function () {
      if (arrastou) { arrastou = false; return; }
      if (!caixa.hidden) return mostrar(false);
      posicionar();
      vez++; inicio(); reagir('oi');
    });
    campo.addEventListener('keydown', function (e) { if (e.key === 'Enter' && campo.value.trim()) { pedido(campo.value); campo.value = ''; } });
    tudo.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Escape') { mostrar(false); botao.focus(); } });   // setas e atalhos do leitor não agem enquanto se escreve
    return {
      fechar: function () { mostrar(false); },
      significado: function (q) { posicionar(); significado(C.termo(q), q); },
      pesquisar: function (q) { posicionar(); web(C.termo(C.limparSelecao(q))); },   // termo selecionado no texto
      falando: function (v) { tudo.classList.toggle('falando', v); }
    };
  }
  g.PaulusLeitorMascote = { montar: montar };
})(window);

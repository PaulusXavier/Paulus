// Mascote do leitor: o ícone do Paulus flutua na estante e na leitura; por ele se mexe nos arquivos.
// Só botões e pedidos curtos, tudo no aparelho. Sem rede e sem innerHTML. As ações vêm do leitor.js (ponte).
(function (g) {
  'use strict';
  function simples(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' '); }
  function el(tag, at, filhos) {
    var e = document.createElement(tag);
    Object.keys(at || {}).forEach(function (k) { if (k === 'text') e.textContent = at[k]; else e.setAttribute(k, at[k]); });
    (filhos || []).forEach(function (f) { e.appendChild(f); });
    return e;
  }
  function montar(raiz, p) {
    var img = el('img', { src: 'icon-192.png', alt: '', draggable: 'false' });
    var botao = el('button', { type: 'button', class: 'lvm-botao', 'aria-label': 'Falar com o Paulus', 'aria-expanded': 'false', title: 'Paulus (arraste para mudar de lugar)' }, [img]);
    var fala = el('p', { class: 'lvm-fala', role: 'status' }), opcoes = el('div', { class: 'lvm-opcoes' });
    var campo = el('input', { class: 'lv-campo', placeholder: 'Ex.: abrir relatório', 'aria-label': 'Pedido ao Paulus' });
    var caixa = el('div', { class: 'lvm-caixa', role: 'dialog', 'aria-label': 'Paulus' }, [fala, opcoes, campo]);
    var tudo = el('div', { class: 'lvm' }, [caixa, botao]);
    caixa.hidden = true; raiz.appendChild(tudo);

    function mostrar(v) { caixa.hidden = !v; botao.setAttribute('aria-expanded', String(v)); }
    function dizer(texto, lista) {
      fala.textContent = texto; opcoes.textContent = '';
      (lista || []).forEach(function (o) { var b = el('button', { type: 'button', class: 'lv-bt', text: o[0] }); b.addEventListener('click', o[1]); opcoes.appendChild(b); });
    }
    function fazer(fn) { mostrar(false); fn(); }
    var USOS = { abrir: 'Abrir', resumir: 'Resumir', ouvir: 'Ouvir', baixar: 'Baixar', excluir: 'Excluir' };
    function usar(acao, b, portugues) {
      fazer(function () {
        if (acao === 'baixar') return p.baixar(b);
        if (acao === 'excluir') return p.detalhes(b);   // o próprio painel do livro pede confirmação antes de apagar
        var aberto = p.atual(), pronto = aberto && aberto.id === b.id ? Promise.resolve() : p.abrir(b.id);
        pronto.then(function () { if (!p.atual()) return; if (acao === 'resumir') p.resumir(portugues); if (acao === 'ouvir') p.ouvir(); });
      });
    }
    function escolher(acao, nome, portugues) {
      var aberto = p.atual(), q = simples(nome).replace(/^(o |a )?(arquivo|livro|pdf)( |$)/, '');
      if (/^(este|esse|isto|isso|aqui)$/.test(q)) q = '';
      if (!q && aberto && acao !== 'abrir') return usar(acao, aberto, portugues);
      var achados = p.livros().filter(function (b) { return simples(b.titulo + ' ' + (b.autor || '') + ' ' + b.arquivo).indexOf(q) >= 0; });
      if (!achados.length) return dizer(q ? 'Não achei “' + nome + '” na estante.' : 'A estante está vazia.', [['Adicionar arquivo', function () { fazer(p.adicionar); }]]);
      if (achados.length === 1 && q) return usar(acao, achados[0], portugues);
      dizer(USOS[acao] + ' qual?' + (achados.length > 6 ? ' Escreva parte do título para achar os outros.' : ''),
        achados.slice(0, 6).map(function (b) { return [b.titulo, function () { usar(acao, b, portugues); }]; }));
    }
    function ultimo() { return p.livros().filter(function (b) { return b.aberto; }).sort(function (a, b) { return b.aberto - a.aberto; })[0]; }
    function continuar() { var b = ultimo(); if (!b) return dizer('Você ainda não abriu nenhum arquivo.'); usar('abrir', b); }
    // "resumir capítulo 3", "resumir este capítulo", "resumir páginas 3 a 10", "resumir esta página"
    function parteDoPedido(t) {
      var m = /^resum\w*(?: e traduz\w*)? (?:o |a |as )?(.*?)(?: em portugues| traduzid[oa]s?)?$/.exec(t);
      if (!m) return null;
      var r = m[1];
      if (/^(este |esse )?capitulo( atual)?$/.test(r)) return { capitulo: '' };
      if ((m = /^capitulo (\d{1,3}|[ivxl]{1,6})$/.exec(r))) return { capitulo: m[1] };
      if (/^(esta|essa|a)? ?pagina( atual)?$/.test(r)) return { paginas: [0, 0] };
      if ((m = /^(?:das? )?(?:paginas?|pags?\.?) (\d+)(?: (?:a|ate|-) (\d+))?$/.exec(r))) return { paginas: [+m[1], +(m[2] || m[1])] };
      return null;
    }
    function inicio() {
      var b = p.atual(), fora = !!b && p.estrangeiro(), ops = b
        ? [[fora ? 'Resumir em português' : 'Resumir', 'resumir'], ['Ouvir', 'ouvir'], ['Baixar', 'baixar'], ['Excluir', 'excluir']].map(function (o) { return [o[0], function () { usar(o[1], b, fora && o[1] === 'resumir'); }]; })
          .concat([['Resumir capítulo', function () { fazer(function () { p.resumir(fora, { capitulo: '' }); }); }]])
          .concat([['Procurar', function () { fazer(function () { p.buscar(''); }); }], ['Traduzir', function () { fazer(p.traduzir); }], ['Parar voz', function () { fazer(p.parar); }]])
          .concat([['Biblioteca', function () { fazer(p.biblioteca); }]])
        : [['Adicionar arquivo', function () { fazer(p.adicionar); }]].concat(['abrir', 'resumir', 'baixar', 'excluir'].map(function (a) { return [USOS[a], function () { escolher(a, ''); }]; }));
      if (!b && ultimo()) ops.unshift(['Continuar lendo', continuar]);
      dizer(b ? 'O que faço com este arquivo?' : 'O que faço com os seus arquivos?', ops);
    }
    function pedido(texto) {
      var t = simples(texto).replace(/[.!?]+$/, ''), m;
      if (/^(ajuda|comandos|o que voce faz)$/.test(t)) return dizer('Na estante: “continuar”, “abrir”, “resumir”, “ouvir”, “baixar” ou “excluir” e o nome. Com o arquivo aberto: “resumir em português”, “resumir capítulo 2”, “resumir páginas 3 a 8”, “perguntar sobre apego”, “buscar palavra”, “página 10”, “próxima”, “quanto falta”, “traduzir”, “grifos”, “marcar”, “noite” ou “claro”.');
      if (/^continuar( (a )?(ler|leitura))?$/.test(t)) return continuar();
      if (p.atual()) {
        var alvo = parteDoPedido(t);
        if (alvo) return fazer(function () { p.resumir(/portugues|traduz/.test(t), alvo); });
        if ((m = /^(?:perguntar(?: sobre)?|o que (?:o (?:texto|autor|livro|artigo) )?(?:diz|fala) sobre)\s+(.+)$/.exec(t))) {
          // a pergunta vai como foi escrita, com os acentos
          var q = texto.trim().split(/\s+/).slice(-m[1].split(' ').length).join(' ').replace(/[.!?]+$/, '');
          return fazer(function () { p.perguntar(q); });
        }
      }
      // "resumir em português", "resumo traduzido", "traduzir o resumo", "resumir e traduzir o artigo X"
      var pt = /^(?:resum\w*(?: e traduz\w*)?|traduz\w* (?:o )?resumo|traduz\w* e resum\w*)(.*)$/.exec(t);
      if (pt && /traduz|portugues/.test(t)) return escolher('resumir', pt[1].replace(/\b(em|para o|pro) portugues\b|\btraduzid[oa]\b|\bem portugues\b/g, '').trim(), true);
      if ((m = /^(?:buscar|busque|procurar|procure)(?:\s+(.*))?$/i.exec(texto.trim()))) { if (!p.atual()) return dizer('Abra um arquivo para procurar dentro dele.'); return fazer(function () { p.buscar(m[1] || ''); }); }
      if (/^(modo |tema )?(noite|noturno|escuro)$/.test(t)) return fazer(function () { p.tema('noite'); });
      if (/^(modo |tema )?(claro|dia|original)$/.test(t)) return fazer(function () { p.tema('original'); });
      if (p.atual() && /^quanto falta/.test(t)) return dizer(p.falta());
      if (/^(adicionar|importar)( (um )?(arquivo|pdf|livro))?$/.test(t)) return fazer(p.adicionar);
      if ((m = /^(abrir|abra|resumir|resuma|resumo|ouvir|ler|leia|baixar|baixe|excluir|apagar|apague|remover)( .*)?$/.exec(texto.trim().replace(/[.!?]+$/, '').toLowerCase()))) {
        var v = m[1], acao = /^abr/.test(v) ? 'abrir' : /^resu/.test(v) ? 'resumir' : /^(ouv|ler|leia)/.test(v) ? 'ouvir' : /^baix/.test(v) ? 'baixar' : 'excluir';
        return escolher(acao, (m[2] || '').trim());
      }
      if (p.atual()) {
        if ((m = /^(?:ir para )?(?:a )?pagina (\d+)$/.exec(t))) { mostrar(false); if (!p.pagina(+m[1])) { mostrar(true); dizer('Ir para uma página só funciona em PDF.'); } return; }
        var simplesAcoes = { 'proxima': p.proxima, 'proxima pagina': p.proxima, 'anterior': p.anterior, 'pagina anterior': p.anterior, 'parar': p.parar, 'marcar': p.marcar, 'traduzir': p.traduzir, 'grifos': p.grifos, 'notas': p.grifos, 'sumario': p.sumario, 'biblioteca': p.biblioteca, 'voltar': p.biblioteca };
        if (simplesAcoes.hasOwnProperty(t)) return fazer(simplesAcoes[t]);
      }
      dizer('Não entendi. Tente “abrir” e o nome do arquivo, “resumir”, “ouvir”, “baixar”, “excluir” ou “página 10”.');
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
      arrastou = true; mostrar(false);
      por(toque.d - dx, toque.b - dy);
    });
    ['pointerup', 'pointercancel'].forEach(function (n) { botao.addEventListener(n, function () {
      if (toque && arrastou) try { localStorage.setItem('paulus-leitor-mascote', JSON.stringify({ d: parseFloat(tudo.style.right), b: parseFloat(tudo.style.bottom) })); } catch (e) { /* ok */ }
      toque = null;
    }); });
    botao.addEventListener('click', function () {
      if (arrastou) { arrastou = false; return; }
      if (!caixa.hidden) return mostrar(false);
      // a caixa abre para o lado que tem espaço
      var r = botao.getBoundingClientRect();
      tudo.classList.toggle('abaixo', r.top < innerHeight / 2); tudo.classList.toggle('direita', r.left < innerWidth / 2);
      inicio(); mostrar(true);
    });
    campo.addEventListener('keydown', function (e) { if (e.key === 'Enter' && campo.value.trim()) { pedido(campo.value); campo.value = ''; } });
    tudo.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Escape') { mostrar(false); botao.focus(); } });   // setas e atalhos do leitor não agem enquanto se escreve
    return { fechar: function () { mostrar(false); } };
  }
  g.PaulusLeitorMascote = { montar: montar };
})(window);

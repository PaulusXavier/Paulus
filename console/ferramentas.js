/* Paulus — botões do cabeçalho "Central de PDF" (#pd) e "Gráficos" (#gf).
 *
 * Só monta a tela e chama o que o Paulus já faz no aparelho:
 *   - PDF: Paulus.pdf.centralLocal (catálogo de ferramentas, sugestões, executar). O PDF não sai do aparelho.
 *   - Gráficos: monta o pedido completo (tipo + ajustes), mostra a prévia aqui mesmo (Paulus.grafico.desenhar) e, se a pessoa quiser, manda ao console (window.PaulusConsole.enviar). Tudo no aparelho, sem IA e sem rede.
 * Sem innerHTML: todo texto entra por textContent. ES5 de propósito (Safari/Android antigos). */
(function () {
  'use strict';

  // Pasta deste script (jszip.min.js fica ao lado). Só vale na hora em que o script roda.
  var BASE = (function () { try { var s = document.currentScript && document.currentScript.src; return s ? s.replace(/[^\/]*([?#].*)?$/, '') : ''; } catch (e) { return ''; } })();
  function C() { return window.PaulusConsole || null; }
  function P() { return window.Paulus || null; }
  function h(tag, attrs, filhos) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') el.textContent = attrs[k];
      else if (k === 'class') el.className = attrs[k];
      else if (k === 'on') Object.keys(attrs.on).forEach(function (e) { el.addEventListener(e, attrs.on[e]); });
      else if (attrs[k] === false || attrs[k] == null) { /* atributo desligado */ }
      else el.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    });
    (filhos || []).forEach(function (f) { if (f) el.appendChild(typeof f === 'string' ? document.createTextNode(f) : f); });
    return el;
  }
  function norm(s) {
    var t = String(s == null ? '' : s).toLowerCase();
    try { t = t.normalize('NFD').replace(/[̀-ͯ]/g, ''); } catch (e) { /* sem normalize */ }
    return t.replace(/\s+/g, ' ').trim();
  }
  // Aviso sempre visível: usa o do console; se o console não carregou, mostra um aviso próprio (antes o botão ficava mudo).
  function aviso(t) {
    var c = C();
    if (c && c.aviso) { c.aviso(t); return; }
    var el = document.getElementById('ft-aviso-local');
    if (!el) {
      el = h('div', { id: 'ft-aviso-local', role: 'alert' });
      el.style.cssText = 'position:fixed;left:12px;right:12px;bottom:16px;z-index:2147483647;max-width:560px;margin:0 auto;padding:12px 14px;border-radius:10px;background:#7a1f1f;color:#fff;font:14px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px #0008;white-space:pre-wrap';
      document.body.appendChild(el);
    }
    el.textContent = t; el.hidden = false;
    clearTimeout(aviso._t); aviso._t = setTimeout(function () { el.hidden = true; }, 9000);
  }
  function ehPdf(f) { return !!f && (/\.pdf$/i.test(f.name || '') || /pdf/i.test(f.type || '')); }
  function ehImagem(f) { return !!f && (/^image\//i.test(f.type || '') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name || '')); }
  function ehTabela(f) { return !!f && /\.(xlsx|xls|ods|csv|tsv|txt)$/i.test(f.name || ''); }
  function fmtBytes(n) { return n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }

  // Arrastar e soltar arquivos sobre o painel inteiro. aceitar(lista de File) decide o que entra.
  function ligarSoltar(dlg, aceitar) {
    function temArquivo(e) { var t = e.dataTransfer && e.dataTransfer.types; return !!t && Array.prototype.indexOf.call(t, 'Files') !== -1; }
    function sobre(e) { if (!temArquivo(e)) return; e.preventDefault(); try { e.dataTransfer.dropEffect = 'copy'; } catch (x) { /* segue */ } dlg.classList.add('ft-solta'); }
    dlg.addEventListener('dragenter', sobre);
    dlg.addEventListener('dragover', sobre);
    dlg.addEventListener('dragleave', function (e) { if (!e.relatedTarget || !dlg.contains(e.relatedTarget)) dlg.classList.remove('ft-solta'); });
    dlg.addEventListener('drop', function (e) {
      if (!temArquivo(e)) return;
      e.preventDefault(); dlg.classList.remove('ft-solta');
      aceitar(Array.prototype.slice.call(e.dataTransfer.files || []));
    });
  }

  // ZIP local (jszip.min.js, o mesmo dos relatórios): junta os arquivos gerados num só download.
  var zipPromessa = null;
  function carregarZip() {
    if (window.JSZip) return Promise.resolve(window.JSZip);
    if (zipPromessa) return zipPromessa;
    zipPromessa = new Promise(function (ok, falha) {
      var sc = document.createElement('script');
      sc.src = BASE + 'jszip.min.js'; sc.async = true;
      sc.onload = function () { window.JSZip ? ok(window.JSZip) : falha(new Error('zip')); };
      sc.onerror = function () { falha(new Error('zip')); };
      document.head.appendChild(sc);
    }).catch(function (e) { zipPromessa = null; throw e; });
    return zipPromessa;
  }
  function nomesUnicos(arquivos) {
    var usados = {};
    return arquivos.map(function (a) {
      var nome = String(a.nome || 'arquivo').replace(/[\\/:*?"<>|]+/g, '_'), base = nome, n = 2;
      while (usados[nome.toLowerCase()]) nome = base.replace(/(\.[^.]*)?$/, function (ext) { return ' (' + (n++) + ')' + (ext || ''); });
      usados[nome.toLowerCase()] = 1;
      return nome;
    });
  }
  function baixarZip(arquivos, titulo) {
    return carregarZip().then(function (JSZip) {
      var zip = new JSZip(), nomes = nomesUnicos(arquivos);
      arquivos.forEach(function (a, i) { zip.file(nomes[i], a.bytes); });
      return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 4 } });
    }).then(function (blob) {
      var d = new Date(), dd = ('0' + d.getDate()).slice(-2) + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + d.getFullYear();
      var nome = String(titulo || 'Central de PDF').replace(/[^\w\u00C0-\u00FF .\-]+/g, '').replace(/\s+/g, ' ').trim() || 'Central de PDF';
      var url = URL.createObjectURL(blob), a = h('a', { href: url, download: nome + ' - ' + dd + '.zip', rel: 'noopener' });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    });
  }

  /* ---- baixar o gráfico da prévia (SVG, PNG e CSV). Tudo no aparelho: o arquivo nasce do SVG que já está na tela. */
  function baixarBlob(blob, nome) {
    var url = URL.createObjectURL(blob), a = h('a', { href: url, download: nome, rel: 'noopener' });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  function nomeGrafico(r, ext) {
    var t = (r && r.grafico && r.grafico.titulo) || 'grafico';
    var base = String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'grafico';
    return 'paulus-' + base + '.' + ext;
  }
  // SVG → PNG (fundo branco, 2x) pelo canvas do navegador; sem rede
  function svgParaPng(svg, escala) {
    return new Promise(function (ok, erro) {
      var m = /viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/.exec(svg);
      if (!m) { erro(new Error('SVG sem viewBox')); return; }
      var w = parseFloat(m[1]), alt = parseFloat(m[2]), img = new Image();
      img.onload = function () {
        try {
          var c = document.createElement('canvas'); c.width = Math.round(w * escala); c.height = Math.round(alt * escala);
          var cx = c.getContext('2d'); cx.fillStyle = '#ffffff'; cx.fillRect(0, 0, c.width, c.height); cx.drawImage(img, 0, 0, c.width, c.height);
          c.toBlob(function (b) { if (b) ok(b); else erro(new Error('canvas vazio')); }, 'image/png');
        } catch (e) { erro(e); }
      };
      img.onerror = function () { erro(new Error('imagem não carregou')); };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', '<svg width="' + w + '" height="' + alt + '" '));
    });
  }
  function gfBaixar(r, formato, btn) {
    if (!r || !r.svg) return;
    if (formato === 'svg') { baixarBlob(new Blob([r.svg], { type: 'image/svg+xml;charset=utf-8' }), nomeGrafico(r, 'svg')); return; }
    if (formato === 'csv') {
      if (!r.csv) return;
      baixarBlob(new Blob(['\ufeff' + r.csv], { type: 'text/csv;charset=utf-8' }), r.csvNome ? 'paulus-' + String(r.csvNome) : nomeGrafico(r, 'csv')); return;
    }
    var rot = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = 'Gerando PNG…'; }
    svgParaPng(r.svg, 2).then(function (b) { baixarBlob(b, nomeGrafico(r, 'png')); }, function () {
      aviso('Não consegui gerar o PNG neste aparelho. Baixe o SVG, que abre em qualquer navegador e no Word.');
    }).then(function () { if (btn) { btn.disabled = false; btn.textContent = rot; } });
  }

  function abrirDialogo(dlg) {
    if (!dlg.open) { try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); } }
  }
  function fecharDialogo(dlg) {
    try { dlg.close(); } catch (e) { dlg.removeAttribute('open'); }
  }
  function moldura(id, titulo, sub, rotuloFechar) {
    var corpo = h('div', { class: 'ft-corpo' });
    var x = h('button', { type: 'button', class: 'ft-x', 'aria-label': rotuloFechar, title: rotuloFechar, text: '×' });
    var dlg = h('dialog', { id: id, class: 'ft-dialog', 'aria-labelledby': id + '-t' }, [
      h('div', { class: 'ft-box' }, [
        h('div', { class: 'ft-head' }, [h('div', {}, [h('h2', { id: id + '-t', text: titulo }), h('p', { text: sub })]), x]),
        corpo
      ])
    ]);
    x.addEventListener('click', function () { fecharDialogo(dlg); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) fecharDialogo(dlg); });
    document.body.appendChild(dlg);
    return { dlg: dlg, corpo: corpo };
  }

  /* ================================================================= CENTRAL DE PDF */
  var pdf = { m: null, arquivos: [], info: null, token: 0, tokenForm: 0, id: '', ui: {} };

  function pdfApi() { var p = P(); return p && p.pdf && p.pdf.centralLocal ? p.pdf.centralLocal : null; }

  function pdfMontar() {
    if (pdf.m) return;
    pdf.m = moldura('pd-dialog', 'Central de PDF', 'Une, divide, numera, tarja, lê e converte. Tudo neste aparelho: o PDF não é enviado a nenhum servidor.', 'Fechar a Central de PDF');
    var u = pdf.ui, c = pdf.m.corpo;

    var entrada = h('input', { type: 'file', multiple: true, accept: '.pdf,application/pdf,image/*', hidden: true, 'aria-label': 'Escolher PDF ou fotos' });
    entrada.addEventListener('change', function () { var l = Array.prototype.slice.call(entrada.files || []); entrada.value = ''; pdfAdicionar(l); });
    ligarSoltar(pdf.m.dlg, pdfAdicionar);
    u.lista = h('div', { class: 'ft-arq' });
    u.info = h('p', { class: 'ft-info' });
    u.chat = h('button', { type: 'button', class: 'ft-btn peq', text: 'Usar os anexos da conversa', on: { click: function () {
      var cc = C(); var an = cc ? cc.anexos().filter(function (f) { return ehPdf(f) || ehImagem(f); }) : [];
      if (!an.length) { u.estado.textContent = 'Não há PDF anexado na conversa.'; u.estado.className = 'ft-estado erro'; return; }
      pdf.arquivos = pdf.arquivos.concat(an.filter(function (f) { return pdf.arquivos.indexOf(f) < 0; })).slice(0, 20);
      pdfAtualizarArquivos();
    } } });
    u.estado = h('p', { class: 'ft-estado', role: 'status', 'aria-live': 'polite' });
    c.appendChild(h('section', { class: 'ft-sec', 'aria-label': 'Arquivos' }, [
      h('h3', { text: 'Arquivos' }), u.lista,
      h('div', { class: 'ft-linha' }, [h('button', { type: 'button', class: 'ft-btn pri', text: 'Escolher PDF ou fotos', on: { click: function () { entrada.click(); } } }), u.chat, h('button', { type: 'button', class: 'ft-btn peq', text: 'Limpar', on: { click: function () { pdf.arquivos = []; pdfFechaForm(); pdfAtualizarArquivos(); } } }), entrada]),
      u.info
    ]));

    u.sugSec = h('section', { class: 'ft-sec', 'aria-label': 'Sugestões para este arquivo', hidden: true }, [h('h3', { text: 'Sugestões para este arquivo' })]);
    u.sug = h('div', { class: 'ft-sug' }); u.sugSec.appendChild(u.sug); c.appendChild(u.sugSec);

    u.formSec = h('section', { class: 'ft-sec ft-form', 'aria-live': 'polite', hidden: true });
    c.appendChild(u.formSec);

    u.busca = h('input', { type: 'search', class: 'ft-busca', placeholder: 'Buscar ferramenta: unir, numerar, tarjar, senha, OCR…', 'aria-label': 'Buscar ferramenta de PDF', autocomplete: 'off' });
    u.busca.addEventListener('input', function () { pdfDesenharFerramentas(u.busca.value); });
    u.grupos = h('div');
    c.appendChild(h('section', { class: 'ft-sec', 'aria-label': 'Ferramentas' }, [h('h3', { text: 'Ferramentas' }), u.busca, u.grupos]));
    pdfDesenharFerramentas('');
  }

  // Entrada comum do botão "Escolher" e do arrastar-e-soltar: só PDF e fotos, até 20.
  function pdfAdicionar(lista) {
    var novos = (lista || []).filter(function (f) { return ehPdf(f) || ehImagem(f); });
    if (lista && lista.length && !novos.length) { aviso('Só PDF e fotos entram na Central de PDF.'); return; }
    if (lista && novos.length < lista.length) aviso('Ignorei ' + (lista.length - novos.length) + ' arquivo(s) que não são PDF nem foto.');
    if (!novos.length) return;
    pdf.arquivos = pdf.arquivos.concat(novos).slice(0, 20);
    pdfAtualizarArquivos();
  }

  function pdfAtualizarArquivos() {
    var u = pdf.ui; u.lista.textContent = '';
    // a tela de preencher lê os campos do arquivo: se o arquivo mudou, ela precisa ser refeita
    var fer = pdf.id && pdfApi() ? pdfApi().ferramenta(pdf.id) : null;
    if (fer && (fer.dinamico || (fer.campos || []).some(function (c) { return c.tipo === 'paginas'; }))) pdfFechaForm();
    if (!pdf.arquivos.length) u.lista.appendChild(h('p', { class: 'ft-vazio', text: 'Nenhum arquivo ainda. Escolha ou arraste um PDF (ou várias fotos, para virar PDF).' }));
    pdf.arquivos.forEach(function (f, i) {
      u.lista.appendChild(h('div', { class: 'ft-chip' }, [h('span', { text: f.name + ' · ' + fmtBytes(f.size || 0), title: f.name }),
        h('button', { type: 'button', text: '✕', 'aria-label': 'Tirar ' + f.name, on: { click: function () { pdf.arquivos.splice(i, 1); pdfAtualizarArquivos(); } } })]));
    });
    u.info.textContent = ''; u.sug.textContent = ''; u.sugSec.hidden = true; pdf.info = null;
    var api = pdfApi(); if (!api || !pdf.arquivos.length) return;
    var tk = ++pdf.token; u.info.textContent = 'Lendo o arquivo…';
    api.info(pdf.arquivos).then(function (info) {
      if (tk !== pdf.token) return;
      pdf.info = info; var partes = [];
      if (info.nPdfs) partes.push(info.nPdfs + (info.nPdfs === 1 ? ' PDF' : ' PDFs'));
      if (info.paginas) partes.push(info.paginas + (info.paginas === 1 ? ' página (1º PDF)' : ' páginas (1º PDF)'));
      if (info.nPdfs && info.paginas && info.comTexto === 0) partes.push('sem texto selecionável (parece escaneado)');
      if (info.campos) partes.push(info.campos + ' campo(s) de formulário');
      u.info.textContent = partes.join(' · ');
      var sg = api.sugestoes(info) || [];
      sg.forEach(function (s) {
        var f = api.ferramenta(s.id); if (!f) return;
        u.sug.appendChild(h('button', { type: 'button', title: s.motivo, on: { click: function () { pdfEscolher(s.id); } } }, [f.rotulo, h('small', { text: s.motivo })]));
      });
      u.sugSec.hidden = !sg.length;
    }, function () { if (tk === pdf.token) u.info.textContent = ''; });
  }

  function pdfDesenharFerramentas(filtro) {
    var api = pdfApi(), u = pdf.ui; u.grupos.textContent = '';
    if (!api) { u.grupos.appendChild(h('p', { class: 'ft-vazio', text: 'O editor de PDF não carregou. Recarregue o Paulus.' })); return; }
    var f = norm(filtro), algum = false;
    api.grupos.forEach(function (g) {
      var itens = api.ferramentas.filter(function (t) { return t.grupo === g.id && (!f || norm(t.rotulo + ' ' + t.descricao).indexOf(f) !== -1); });
      if (!itens.length) return; algum = true;
      var box = h('div', { class: 'ft-ferr' });
      itens.forEach(function (t) {
        box.appendChild(h('button', { type: 'button', 'data-id': t.id, on: { click: function () { pdfEscolher(t.id); } } }, [t.rotulo, h('small', { text: t.descricao })]));
      });
      u.grupos.appendChild(h('details', { class: 'ft-grupo', open: !!f || g.id === 'organizar' }, [h('summary', {}, [g.rotulo, h('small', { text: itens.length + (itens.length === 1 ? ' ferramenta' : ' ferramentas') })]), box]));
    });
    if (!algum) u.grupos.appendChild(h('p', { class: 'ft-vazio', text: 'Nenhuma ferramenta com esse nome. Tente "unir", "página", "senha" ou "texto".' }));
  }

  function pdfFechaForm() { pdfMiniFechar(); pdf.id = ''; pdf.ui.formSec.hidden = true; pdf.ui.formSec.textContent = ''; }

  // ---- miniaturas das páginas (v0.50.0): escolher páginas, organizar (ordem, giro, remover) e tarjar desenhando. Tudo no aparelho.
  // O leitor de miniaturas abre sob demanda e fecha ao trocar de ferramenta ou de arquivo (libera memória e links de imagem).
  function pdfMiniFechar() {
    pdf.miniTk = (pdf.miniTk || 0) + 1;
    (pdf.mini || []).forEach(function (f) { try { f(); } catch (e) { /* segue */ } });
    pdf.mini = [];
  }
  function pdfMiniAbrir(api) {
    if (!api || !api.miniaturas) return Promise.reject(new Error('sem miniaturas'));
    var tk = pdf.miniTk || 0;
    return api.miniaturas(pdf.arquivos).then(function (l) {
      if (tk !== (pdf.miniTk || 0)) { try { l.fechar(); } catch (e) { /* segue */ } throw new Error('fechado'); }
      (pdf.mini = pdf.mini || []).push(l.fechar);
      return l;
    });
  }
  function pdfMiniErro(e) {
    return e && e.codigo === 'senha' ? 'Este PDF pede senha para abrir. Use "Remover senha" antes.' : 'Não consegui desenhar as miniaturas neste aparelho. Dá para digitar os números das páginas.';
  }
  // Desenha as miniaturas uma a uma (não trava o celular). tarefas: [{ i, pronta(m), falha() }]
  function pdfMiniFila(leitor, tarefas, largura, vivo) {
    var k = 0;
    (function prox() {
      if (k >= tarefas.length || !vivo()) return;
      var t = tarefas[k++];
      leitor.pagina(t.i, largura).then(function (m) { if (vivo()) t.pronta(m); }, function () { if (vivo()) t.falha(); }).then(prox);
    })();
  }
  // [1,2,3,5] -> "1 a 3, 5"
  function pdfListaTexto(nums) {
    var o = nums.slice().sort(function (a, b) { return a - b; }), partes = [], i = 0;
    while (i < o.length) { var j = i; while (j + 1 < o.length && o[j + 1] === o[j] + 1) j++; partes.push(j > i ? (j > i + 1 ? o[i] + ' a ' + o[j] : o[i] + ', ' + o[j]) : String(o[i])); i = j + 1; }
    return partes.join(', ');
  }
  // "2, 5 e 7 a 9" -> [2,5,7,8,9]; devolve [] se o texto tiver outra coisa (última, pares...)
  function pdfTextoLista(txt, total) {
    var t = norm(txt); if (!t || !/^[\d\s,;e\-a]+$/.test(t)) return [];
    var out = [];
    t.split(/\s*[,;]\s*|\s+e\s+/).forEach(function (p) {
      var m = /^(\d+)\s*(?:-|a)\s*(\d+)$/.exec(p.trim()), n = /^(\d+)$/.exec(p.trim());
      if (m) { for (var k = +m[1]; k <= Math.min(+m[2], total); k++) if (k >= 1 && out.indexOf(k) < 0) out.push(k); }
      else if (n && +n[1] >= 1 && +n[1] <= total && out.indexOf(+n[1]) < 0) out.push(+n[1]);
    });
    return out;
  }

  // Botão "Escolher nas miniaturas" ao lado de um campo de páginas: clicar marca a página e o campo é preenchido sozinho.
  function pdfSeletorPaginas(ctl) {
    var api = pdfApi(), aberto = false, sel = {}, montado = false, tiles = [], total = 0, gtk = 0;
    var btn = h('button', { type: 'button', class: 'ft-btn peq', text: 'Escolher nas miniaturas', 'aria-expanded': 'false' });
    var info = h('span', { class: 'ft-mini-n', role: 'status', 'aria-live': 'polite' });
    var grade = h('div', { class: 'ft-mini-grade', role: 'group', 'aria-label': 'Páginas do PDF' });
    var todas = h('button', { type: 'button', class: 'ft-btn peq', text: 'Todas' }), nenhuma = h('button', { type: 'button', class: 'ft-btn peq', text: 'Limpar' });
    var painel = h('div', { class: 'ft-mini', hidden: true }, [h('div', { class: 'ft-linha' }, [todas, nenhuma, info]), grade]);
    function escrever() {
      var nums = Object.keys(sel).filter(function (k) { return sel[k]; }).map(Number);
      ctl.value = pdfListaTexto(nums); info.textContent = nums.length ? nums.length + ' selecionada(s)' : 'Nenhuma selecionada';
      tiles.forEach(function (t) { t.btn.setAttribute('aria-pressed', sel[t.n] ? 'true' : 'false'); t.btn.className = 'ft-tile' + (sel[t.n] ? ' on' : ''); });
    }
    todas.addEventListener('click', function () { tiles.forEach(function (t) { sel[t.n] = true; }); escrever(); });
    nenhuma.addEventListener('click', function () { sel = {}; escrever(); });
    function montar() {
      montado = true; gtk = pdf.miniTk || 0; info.textContent = 'Desenhando as miniaturas…';
      pdfMiniAbrir(api).then(function (l) {
        total = l.total; var lim = Math.min(total, 300), tarefas = [];
        pdfTextoLista(ctl.value, total).forEach(function (n) { sel[n] = true; });
        for (var n = 1; n <= lim; n++) (function (n) {
          var img = h('img', { alt: '', width: '110', height: '150' }), b = h('button', { type: 'button', class: 'ft-tile', 'aria-pressed': 'false', 'aria-label': 'Página ' + n }, [img, h('span', { text: String(n) })]);
          b.addEventListener('click', function () { sel[n] = !sel[n]; escrever(); });
          tiles.push({ n: n, btn: b }); grade.appendChild(b);
          tarefas.push({ i: n - 1, pronta: function (m) { img.src = m.url; img.setAttribute('width', String(Math.round(110))); img.removeAttribute('height'); }, falha: function () { img.alt = 'sem miniatura'; } });
        })(n);
        if (total > lim) grade.appendChild(h('p', { class: 'ft-info', text: 'Mostrei as primeiras ' + lim + ' de ' + total + ' páginas. As demais você pode digitar no campo.' }));
        escrever();
        pdfMiniFila(l, tarefas, 150, function () { return gtk === (pdf.miniTk || 0); });
      }, function (e) { montado = false; info.textContent = pdfMiniErro(e); });
    }
    btn.addEventListener('click', function () {
      if (aberto) { aberto = false; painel.hidden = true; btn.setAttribute('aria-expanded', 'false'); btn.textContent = 'Escolher nas miniaturas'; return; }
      if (!pdf.arquivos.length) { aviso('Escolha o PDF primeiro (em "Arquivos", acima).'); return; }
      aberto = true; painel.hidden = false; btn.setAttribute('aria-expanded', 'true'); btn.textContent = 'Fechar as miniaturas';
      if (!montado) montar();
    });
    return h('div', { class: 'ft-mini-caixa' }, [btn, painel]);
  }

  // Tela "Organizar com miniaturas": cada página tem ◀ ▶ (ordem), ↻ (girar 90°) e ✕ (tirar). Devolve { el, ler }.
  // ler() = { paginas: [{ orig, graus }] } na ordem final, sem as páginas tiradas.
  function pdfOrganizar() {
    var api = pdfApi(), itens = [], foco = null, total = 0;
    var estado = h('p', { class: 'ft-info', role: 'status', 'aria-live': 'polite', text: pdf.arquivos.length ? 'Desenhando as miniaturas…' : 'Escolha primeiro o PDF (em "Arquivos", acima).' });
    var grade = h('div', { class: 'ft-org', role: 'list', 'aria-label': 'Páginas na ordem do novo arquivo' });
    var volta = h('button', { type: 'button', class: 'ft-btn peq', text: 'Voltar ao original', hidden: true });
    var caixa = h('div', { class: 'ft-formcampos' }, [estado, h('div', { class: 'ft-linha' }, [volta]), grade]);
    function resumo() {
      var fora = itens.filter(function (x) { return x.fora; }).length, giros = itens.filter(function (x) { return !x.fora && x.graus; }).length;
      var movidas = itens.filter(function (x) { return !x.fora; }).some(function (x, k, a) { return a.filter(function (y) { return y.orig < x.orig; }).length !== k; });
      estado.textContent = (itens.length - fora) + ' página(s) ficam' + (fora ? ' · ' + fora + ' será(ão) tirada(s)' : '') + (giros ? ' · ' + giros + ' girada(s)' : '') + (movidas ? ' · ordem mudada' : '') + '.';
      volta.hidden = !(fora || giros || movidas);
    }
    function btn(rot, ajuda, fn, off) { var b = h('button', { type: 'button', text: rot, title: ajuda, 'aria-label': ajuda, disabled: !!off }); b.addEventListener('click', fn); return b; }
    function desenhar() {
      grade.textContent = '';
      itens.forEach(function (it, pos) {
        var img = h('img', { alt: '', class: 'g' + it.graus }); if (it.url) img.src = it.url; it.img = img;
        var caixaImg = h('div', { class: 'ft-org-img' }, [img]);
        var nome = 'página ' + it.orig;
        var acoes = h('div', { class: 'ft-org-acoes' }, [
          btn('◀', 'Mover a ' + nome + ' para antes', function () { var o = itens[pos - 1]; itens[pos - 1] = it; itens[pos] = o; foco = [it.orig, 0]; desenhar(); }, pos === 0),
          btn('▶', 'Mover a ' + nome + ' para depois', function () { var o = itens[pos + 1]; itens[pos + 1] = it; itens[pos] = o; foco = [it.orig, 1]; desenhar(); }, pos === itens.length - 1),
          btn('↻', 'Girar a ' + nome + ' 90° para a direita', function () { it.graus = (it.graus + 90) % 360; foco = [it.orig, 2]; desenhar(); }, it.fora),
          btn(it.fora ? '↺' : '✕', (it.fora ? 'Manter a ' : 'Tirar a ') + nome, function () { it.fora = !it.fora; foco = [it.orig, 3]; desenhar(); })
        ]);
        var t = h('div', { class: 'ft-org-t' + (it.fora ? ' fora' : ''), role: 'listitem' }, [caixaImg, h('div', { class: 'ft-org-n', text: (it.fora ? 'Tirada · ' : 'Pág. ') + it.orig + (it.graus ? ' · ' + it.graus + '°' : '') }), acoes]);
        grade.appendChild(t);
        if (foco && foco[0] === it.orig) { var bs = acoes.querySelectorAll('button'); var alvo = bs[foco[1]]; if (alvo && alvo.disabled) alvo = bs[foco[1] === 0 ? 1 : 0]; if (alvo) { try { alvo.focus(); } catch (e) { /* segue */ } } }
      });
      foco = null; resumo();
    }
    volta.addEventListener('click', function () { itens.sort(function (a, b) { return a.orig - b.orig; }); itens.forEach(function (x) { x.graus = 0; x.fora = false; }); desenhar(); });
    if (pdf.arquivos.length) {
      var gtk = pdf.miniTk || 0;
      pdfMiniAbrir(api).then(function (l) {
        total = l.total;
        if (total > 300) { estado.textContent = 'Este PDF tem ' + total + ' páginas, mais do que a tela de miniaturas aguenta (300). Use "Extrair páginas", "Remover páginas" ou "Mover uma página".'; return; }
        var tarefas = [];
        for (var n = 1; n <= total; n++) itens.push({ orig: n, graus: 0, fora: false, url: '', img: null });
        desenhar();
        itens.forEach(function (it) { tarefas.push({ i: it.orig - 1, pronta: function (m) { it.url = m.url; if (it.img) it.img.src = m.url; }, falha: function () { /* fica sem figura, o número continua */ } }); });
        pdfMiniFila(l, tarefas, 150, function () { return gtk === (pdf.miniTk || 0); });
      }, function (e) { estado.textContent = pdfMiniErro(e); });
    }
    return { el: caixa, ler: function () { return { paginas: itens.filter(function (x) { return !x.fora; }).map(function (x) { return { orig: x.orig, graus: x.graus }; }) }; } };
  }

  // Tela "Tarjar desenhando": arraste sobre a página para cobrir uma área. Devolve { el, ler }.
  // ler() = { areas: [{ pagina, x, y, w, h }] }, frações da página como aparece (origem em cima à esquerda).
  function pdfTarja() {
    var api = pdfApi(), leitor = null, atual = 0, areas = {}, total = 0, gtk = pdf.miniTk || 0, rascunho = null;
    var estado = h('p', { class: 'ft-info', role: 'status', 'aria-live': 'polite', text: pdf.arquivos.length ? 'Abrindo a página…' : 'Escolha primeiro o PDF (em "Arquivos", acima).' });
    var seletor = h('select', { 'aria-label': 'Ir para a página', disabled: true });
    var ant = h('button', { type: 'button', class: 'ft-btn peq', text: '◀ Anterior', disabled: true }), prox = h('button', { type: 'button', class: 'ft-btn peq', text: 'Próxima ▶', disabled: true });
    var desfazer = h('button', { type: 'button', class: 'ft-btn peq', text: 'Desfazer a última' }), limpar = h('button', { type: 'button', class: 'ft-btn peq', text: 'Limpar esta página' });
    var img = h('img', { alt: 'Página para tarjar', draggable: 'false' }), camada = h('div', { class: 'ft-tj-camada' });
    var palco = h('div', { class: 'ft-tj', hidden: true }, [img, camada]);
    var caixa = h('div', { class: 'ft-formcampos' }, [
      h('p', { class: 'ft-desc', text: 'Para tarjar CPF, telefone ou palavras sem desenhar, use "Tarjar dados".' }),
      h('div', { class: 'ft-linha' }, [ant, seletor, prox]), palco, h('div', { class: 'ft-linha' }, [desfazer, limpar]), estado
    ]);
    function lista() { return areas[atual] || (areas[atual] = []); }
    function contar() { var n = 0, p = 0; Object.keys(areas).forEach(function (k) { if (areas[k].length) { n += areas[k].length; p++; } }); return [n, p]; }
    function pintar() {
      camada.textContent = '';
      lista().forEach(function (a) { var d = h('div', { class: 'ft-tj-a' }); d.style.cssText = 'left:' + a.x * 100 + '%;top:' + a.y * 100 + '%;width:' + a.w * 100 + '%;height:' + a.h * 100 + '%'; camada.appendChild(d); });
      var c = contar(); estado.textContent = 'Página ' + (atual + 1) + ' de ' + total + ' · ' + (c[0] ? c[0] + ' área(s) em ' + c[1] + ' página(s)' : 'nenhuma área ainda');
    }
    function ir(i) {
      if (!leitor || i < 0 || i >= total) return;
      atual = i; seletor.value = String(i); palco.hidden = false; estado.textContent = 'Abrindo a página ' + (i + 1) + '…';
      leitor.pagina(i, 560).then(function (m) {
        if (gtk !== (pdf.miniTk || 0) || atual !== i) return;
        img.src = m.url; palco.style.aspectRatio = m.largura + ' / ' + m.altura; pintar();
      }, function () { estado.textContent = 'Não consegui desenhar esta página.'; });
      ant.disabled = i === 0; prox.disabled = i === total - 1;
    }
    ant.addEventListener('click', function () { ir(atual - 1); }); prox.addEventListener('click', function () { ir(atual + 1); });
    seletor.addEventListener('change', function () { ir(Number(seletor.value)); });
    desfazer.addEventListener('click', function () { lista().pop(); pintar(); });
    limpar.addEventListener('click', function () { areas[atual] = []; pintar(); });
    function ponto(e) { var r = camada.getBoundingClientRect(); return { x: Math.max(0, Math.min(1, (e.clientX - r.left) / (r.width || 1))), y: Math.max(0, Math.min(1, (e.clientY - r.top) / (r.height || 1))) }; }
    camada.addEventListener('pointerdown', function (e) {
      if (!leitor || (e.button != null && e.button > 0)) return;
      e.preventDefault(); try { camada.setPointerCapture(e.pointerId); } catch (x) { /* segue */ }
      var p = ponto(e); rascunho = { x0: p.x, y0: p.y, el: h('div', { class: 'ft-tj-a novo' }) }; camada.appendChild(rascunho.el);
    });
    camada.addEventListener('pointermove', function (e) {
      if (!rascunho) return; var p = ponto(e), x = Math.min(rascunho.x0, p.x), y = Math.min(rascunho.y0, p.y), w = Math.abs(p.x - rascunho.x0), hh = Math.abs(p.y - rascunho.y0);
      rascunho.el.style.cssText = 'left:' + x * 100 + '%;top:' + y * 100 + '%;width:' + w * 100 + '%;height:' + hh * 100 + '%'; rascunho.a = { x: x, y: y, w: w, h: hh };
    });
    function soltar() { if (!rascunho) return; var a = rascunho.a; rascunho = null; if (a && a.w >= 0.01 && a.h >= 0.005) lista().push({ pagina: atual + 1, x: a.x, y: a.y, w: a.w, h: a.h }); pintar(); }
    camada.addEventListener('pointerup', soltar); camada.addEventListener('pointercancel', soltar);
    if (pdf.arquivos.length) {
      pdfMiniAbrir(api).then(function (l) {
        leitor = l; total = l.total;
        for (var n = 1; n <= total && n <= 500; n++) seletor.appendChild(h('option', { value: String(n - 1), text: 'Página ' + n }));
        seletor.disabled = false; ir(0);
      }, function (e) { estado.textContent = pdfMiniErro(e); });
    }
    return { el: caixa, ler: function () { var out = []; Object.keys(areas).forEach(function (k) { areas[k].forEach(function (a) { out.push(a); }); }); return { areas: out }; } };
  }

  function pdfCampo(c) {
    var ctl, rot = h('span', { text: c.rotulo });
    var dica = c.ajuda ? h('small', { text: c.ajuda }) : null;
    if (c.tipo === 'opcao') {
      ctl = h('select', { name: c.nome, 'data-tipo': 'opcao' });
      (c.opcoes || []).forEach(function (o) { var op = h('option', { value: o[0], text: o[1] }); if (String(o[0]) === String(c.padrao)) op.selected = true; ctl.appendChild(op); });
      return { el: h('label', { class: 'ft-campo' }, [rot, ctl, dica]), ler: function () { return ctl.value; } };
    }
    if (c.tipo === 'marcas') {
      var padrao = c.padrao || [], caixas = [];
      var grupo = h('div', { class: 'ft-marcas', role: 'group', 'aria-label': c.rotulo });
      (c.opcoes || []).forEach(function (o) {
        var cx = h('input', { type: 'checkbox', value: o[0] }); cx.checked = padrao.indexOf(o[0]) !== -1; caixas.push(cx);
        grupo.appendChild(h('label', {}, [cx, o[1]]));
      });
      return { el: h('div', { class: 'ft-campo' }, [rot, grupo, dica]), ler: function () { return caixas.filter(function (x) { return x.checked; }).map(function (x) { return x.value; }); } };
    }
    if (c.tipo === 'area') {
      ctl = h('textarea', { name: c.nome, rows: '9', class: 'ft-area', spellcheck: 'true' }); ctl.value = c.padrao == null ? '' : String(c.padrao);
      return { el: h('label', { class: 'ft-campo' }, [rot, ctl, dica]), ler: function () { return ctl.value; } };
    }
    ctl = h('input', { type: 'text', name: c.nome, value: c.padrao == null ? '' : String(c.padrao), autocomplete: 'off', inputmode: c.tipo === 'numero' ? 'decimal' : 'text', placeholder: c.tipo === 'paginas' ? 'ex.: 2, 5 e 7 a 9' : '' });
    if (c.tipo === 'paginas' && pdfApi() && pdfApi().miniaturas) {
      ctl.setAttribute('aria-label', c.rotulo);
      return { el: h('div', { class: 'ft-campo' }, [rot, ctl, dica, pdfSeletorPaginas(ctl)]), ler: function () { return ctl.value; } };
    }
    return { el: h('label', { class: 'ft-campo' }, [rot, ctl, dica]), ler: function () { return ctl.value; } };
  }

  // Tela de preenchimento: lê os campos do 1º PDF e devolve { el, ler }. ler() traz só o que a pessoa mudou:
  // { nomeDoCampo: texto | true | false }. Texto em branco não apaga o que já estava no arquivo.
  function pdfFormulario(api) {
    var caixa = h('div', { class: 'ft-formcampos' }), itens = [];
    var aviso1 = h('p', { class: 'ft-info', role: 'status', text: pdf.arquivos.length ? 'Lendo os campos do PDF…' : 'Escolha primeiro o PDF do formulário (em "Arquivos", acima).' });
    var filtro = h('input', { type: 'search', class: 'ft-busca', placeholder: 'Filtrar campos pelo nome', 'aria-label': 'Filtrar campos do formulário', autocomplete: 'off', hidden: true });
    var lista = h('div', { class: 'ft-lcampos' });
    caixa.appendChild(aviso1); caixa.appendChild(filtro); caixa.appendChild(lista);
    filtro.addEventListener('input', function () {
      var q = norm(filtro.value);
      itens.forEach(function (it) { it.el.hidden = !!q && norm(it.nome).indexOf(q) === -1; });
    });
    function desenhar(c) {
      var ler, el, orig, ctl;
      if (c.tipo === 'texto') {
        orig = c.valor || '';
        ctl = c.multilinha ? h('textarea', { rows: '3', class: 'ft-area' }) : h('input', { type: 'text', autocomplete: 'off' });
        ctl.value = orig; if (c.maxLen) ctl.setAttribute('maxlength', String(c.maxLen));
        ler = function () { var v = ctl.value; return v !== orig && v.trim() !== '' ? v : undefined; };
        el = h('label', { class: 'ft-campo' }, [h('span', { text: c.nome }), ctl]);
      } else if (c.tipo === 'caixa de marcar') {
        orig = !!c.marcado; ctl = h('input', { type: 'checkbox' }); ctl.checked = orig;
        ler = function () { return ctl.checked !== orig ? ctl.checked : undefined; };
        el = h('label', { class: 'ft-campo ft-caixa' }, [ctl, h('span', { text: c.nome })]);
      } else {
        orig = c.valor || ''; ctl = h('select', {});
        ctl.appendChild(h('option', { value: '', text: orig ? '(não mudar)' : '— escolher —' }));
        (c.opcoes || []).forEach(function (o) { var op = h('option', { value: o, text: o }); if (o === orig) op.selected = true; ctl.appendChild(op); });
        ler = function () { var v = ctl.value; return v && v !== orig ? v : undefined; };
        el = h('label', { class: 'ft-campo' }, [h('span', { text: c.nome }), ctl]);
      }
      if (c.somenteLeitura) { ctl.disabled = true; ler = function () { return undefined; }; }
      itens.push({ nome: c.nome, el: el, ler: ler });
      lista.appendChild(el);
    }
    if (pdf.arquivos.length) {
      var tk = ++pdf.tokenForm;
      api.campos(pdf.arquivos).then(function (cs) {
        if (tk !== pdf.tokenForm) return;
        var uteis = (cs || []).filter(function (c) { return /^(texto|caixa de marcar|escolha única|lista suspensa|lista)$/.test(c.tipo); });
        if (!uteis.length) { aviso1.textContent = 'Este PDF não tem campos de formulário preenchíveis. Para escrever em qualquer ponto da página, use "Escrever um texto na página".'; return; }
        var fora = (cs || []).length - uteis.length;
        aviso1.textContent = uteis.length + ' campo(s) preenchível(is). Só o que você mudar será gravado.' + (fora ? ' (' + fora + ' botão(ões) ou assinatura(s) não aparecem aqui.)' : '');
        uteis.forEach(desenhar);
        filtro.hidden = uteis.length < 12;
      }, function () { if (tk === pdf.tokenForm) aviso1.textContent = 'Não consegui ler os campos deste PDF (pode estar protegido com senha).'; });
    }
    return { el: caixa, ler: function () { var o = {}; itens.forEach(function (it) { var v = it.ler(); if (v !== undefined) o[it.nome] = v; }); return o; } };
  }

  function pdfEscolher(id) {
    var api = pdfApi(); if (!api) return;
    var t = api.ferramenta(id); if (!t) return;
    pdfMiniFechar();
    var u = pdf.ui; pdf.id = id; u.formSec.textContent = ''; u.formSec.hidden = false; u.estado.textContent = ''; u.estado.className = 'ft-estado';
    var leitores = {};
    var campos = h('div');
    if (t.dinamico === 'organizar') { var og = pdfOrganizar(); leitores.organizar = og.ler; campos.appendChild(og.el); }
    if (t.dinamico === 'tarja') { var tj = pdfTarja(); leitores.tarja = tj.ler; campos.appendChild(tj.el); }
    if (t.dinamico === 'formulario') { var fm = pdfFormulario(api); leitores.formulario = fm.ler; campos.appendChild(fm.el); }
    (t.campos || []).forEach(function (c) { var k = pdfCampo(c); leitores[c.nome] = k.ler; campos.appendChild(k.el); });
    var estado = h('p', { class: 'ft-estado', role: 'status', 'aria-live': 'polite' });
    var res = h('div');
    var ir = h('button', { type: 'submit', class: 'ft-btn pri', text: (t.via === 'senha' || t.via === 'senha-abrir') ? 'Continuar' : 'Executar' });
    var form = h('form', { novalidate: true }, [
      h('h3', { text: t.rotulo }), h('p', { class: 'ft-desc', text: t.descricao }), campos,
      h('div', { class: 'ft-linha' }, [ir, h('button', { type: 'button', class: 'ft-btn', text: 'Escolher outra', on: { click: function () { pdfFechaForm(); u.busca.focus(); } } })]),
      estado, res
    ]);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!pdf.arquivos.length && t.precisa !== 'nenhum') { estado.textContent = t.id === 'fotos' ? 'Escolha as fotos primeiro.' : 'Escolha o PDF primeiro.'; estado.className = 'ft-estado erro'; return; }
      var valores = {}; Object.keys(leitores).forEach(function (k) { valores[k] = leitores[k](); });
      ir.disabled = true; estado.textContent = 'Trabalhando neste aparelho…'; estado.className = 'ft-estado'; res.textContent = '';
      var arq = pdf.arquivos.slice();
      api.executar(id, valores, arq, pdf.info).then(function (r) { pdfResultado(t, r, arq, estado, res); }, function () {
        estado.textContent = 'Não consegui fazer isso neste aparelho. O arquivo original não foi alterado.'; estado.className = 'ft-estado erro';
      }).then(function () { ir.disabled = false; });
    });
    u.formSec.appendChild(form);
    try { u.formSec.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { /* segue */ }
    var primeiro = form.querySelector('input[type=text],select,textarea'); if (primeiro) { try { primeiro.focus({ preventScroll: true }); } catch (e2) { /* segue */ } } else ir.focus();
  }

  function pdfResultado(t, r, arq, estado, res) {
    var c = C(), p = P();
    if (!r) { estado.textContent = 'Sem resposta.'; estado.className = 'ft-estado erro'; return; }
    if (r.erro) { estado.textContent = r.erro; estado.className = 'ft-estado erro'; return; }
    if (!c) { estado.textContent = 'A conversa ainda não abriu. Entre no Paulus e tente de novo.'; estado.className = 'ft-estado erro'; return; }
    if (r.senha) {
      c.resultado('Central de PDF: ' + t.rotulo, { tipo: 'pdf', ok: true, texto: 'Para proteger com senha (AES-256), digite a senha no campo abaixo. Ela fica só neste aparelho e não aparece na conversa.', arquivos: [], requerSenha: true, precisaArquivo: false, campos: [], naoSuporta: [], avisos: [], fontes: [], pergunta: '', docs: [] }, arq);
      fecharDialogo(pdf.m.dlg); return;
    }
    if (r.senhaAbrir) {
      c.resultado('Central de PDF: ' + t.rotulo, { tipo: 'pdf', ok: true, texto: 'Para remover a senha, digite a senha de abrir no campo abaixo. Ela fica só neste aparelho e não aparece na conversa. Não adivinho nem quebro senha; deixe em branco se o PDF abre sem senha.', arquivos: [], requerSenhaAbrir: true, precisaArquivo: false, campos: [], naoSuporta: [], avisos: [], fontes: [], pergunta: '', docs: [] }, arq);
      fecharDialogo(pdf.m.dlg); return;
    }
    c.resultado('Central de PDF: ' + t.rotulo, r, null, arq.map(function (f) { return f.name; }));
    var feitos = r.arquivos || [];
    estado.textContent = r.ok ? (feitos.length ? 'Pronto. O resultado também está na conversa.' : 'Pronto. A resposta está na conversa.') : 'Não deu certo. Veja o motivo na conversa.';
    estado.className = 'ft-estado ' + (r.ok ? 'ok' : 'erro');
    res.textContent = '';
    var box = h('div', { class: 'ft-res' });
    if (r.texto) box.appendChild(h('p', { text: String(r.texto).slice(0, 700) + (String(r.texto).length > 700 ? '…' : '') }));
    var linha = h('div', { class: 'ft-linha' });
    feitos.forEach(function (a) { linha.appendChild(h('button', { type: 'button', class: 'ft-btn peq', text: '⤓ ' + a.nome + (a.paginas ? ' (' + a.paginas + ' pág.)' : ''), on: { click: function () { p.pdf.baixar(a); } } })); });
    if (feitos.length > 1) {
      var bz = h('button', { type: 'button', class: 'ft-btn peq', text: '⤓ Baixar tudo (.zip)' });
      bz.addEventListener('click', function () {
        bz.disabled = true; bz.textContent = 'Preparando o ZIP…';
        baixarZip(feitos, t.rotulo).then(function () { bz.textContent = '✓ ZIP baixado'; }, function () {
          bz.textContent = '⤓ Baixar tudo (.zip)'; aviso('Não consegui montar o ZIP neste aparelho. Baixe os arquivos um a um.');
        }).then(function () { setTimeout(function () { bz.disabled = false; if (/✓/.test(bz.textContent)) bz.textContent = '⤓ Baixar tudo (.zip)'; }, 2500); });
      });
      linha.insertBefore(bz, linha.firstChild);
    }
    var pdfs = feitos.filter(function (a) { return /pdf/i.test(a.tipo || '') || /\.pdf$/i.test(a.nome || ''); });
    if (pdfs.length) {
      linha.appendChild(h('button', { type: 'button', class: 'ft-btn peq pri', text: pdfs.length > 1 ? 'Usar estes ' + pdfs.length + ' PDFs no próximo passo' : 'Usar este PDF no próximo passo', on: { click: function () {
        pdf.arquivos = pdfs.map(function (a) { try { return new File([a.bytes], a.nome, { type: a.tipo || 'application/pdf' }); } catch (e) { return null; } }).filter(Boolean);
        pdfFechaForm(); pdfAtualizarArquivos();
        pdf.ui.estado.textContent = 'Resultado carregado como arquivo atual. Escolha a próxima ferramenta.'; pdf.ui.estado.className = 'ft-estado ok';
        try { pdf.m.corpo.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { pdf.m.corpo.scrollTop = 0; }
      } } }));
    }
    linha.appendChild(h('button', { type: 'button', class: 'ft-btn peq', text: 'Ver na conversa', on: { click: function () { fecharDialogo(pdf.m.dlg); } } }));
    box.appendChild(linha); res.appendChild(box);
  }

  function abrirPdf(arquivos) {
    if (!pdfApi()) {
      aviso(P() ? 'O editor de PDF ainda não carregou. Aguarde um instante.'
        : 'O Paulus não carregou (falta o arquivo paulus.v1.js). Abra o site publicado ou rode "npm run build" e use a pasta dist/.');
      return;
    }
    pdfMontar();
    var novos = (arquivos || []).filter(function (f) { return ehPdf(f) || ehImagem(f); });
    if (novos.length) pdf.arquivos = novos.slice(0, 20);
    else if (!pdf.arquivos.length) {
      var cc = C(); var an = cc ? cc.anexos().filter(function (f) { return ehPdf(f) || ehImagem(f); }) : [];
      if (an.length) pdf.arquivos = an.slice(0, 20);
    }
    pdfAtualizarArquivos();
    abrirDialogo(pdf.m.dlg);
    setTimeout(function () { try { pdf.m.corpo.scrollTop = 0; } catch (e) { /* segue */ } }, 0);
  }

  /* ================================================================= GRÁFICOS */
  // Cada tipo vira um pedido completo, já testado nos gráficos locais (shared/grafico*.mjs, via shared/grafico-cadeia.mjs).
  //   min   quantas colunas o tipo exige (0, 1 ou 2); f(a, b, o, c) devolve a frase base.
  //   a/b/c o que cada coluna precisa ser: 'cat' categoria, 'num' número, 'catnum' categoria ou número, 'any' qualquer, '' não usa.
  //   o     ajustes que o tipo aceita: f filtro, t top N, x faixas, p período, m métrica, % percentual da linha, g meta, c terceira coluna.
  //   ms    métricas aceitas (o motor recusa média em Pareto, Treemap, Rosca, Waffle e Cascata, por exemplo).
  //   dt    quantas colunas de data a tabela precisa ter; b2/b3: B precisa ter exatamente 2 / ao menos 3 valores.
  var GRUPOS_G = ['Comparar categorias', 'Proporções', 'Distribuição', 'Relação entre números', 'Ao longo do tempo', 'Metas e indicadores'];
  var TODAS = ['contagem', 'soma', 'média'], SOMA = ['contagem', 'soma'];
  function mt(o, pad) { return (o && o.m) || pad; }
  function agr(m, a, b) { return m === 'contagem' ? 'contagem por ' + b : m + ' de ' + a + ' por ' + b; }
  // A = categoria; B = número (opcional) quando a métrica é soma ou média
  function porMet(rot, simples) { return function (a, b, o) { var m = o && o.m; return m && m !== 'contagem' && b ? rot + ' de ' + m + ' de ' + b + ' por ' + a : simples(a); }; }
  function pgrupo(o) { return 'por ' + ((o && o.per) || 'mês'); }
  // série no tempo: A = número (opcional; com ele a métrica vira soma ou média), B = grupo (opcional)
  function serie(rot) {
    return function (a, b, o) {
      var m = a ? mt(o, 'soma') : 'contagem';
      return rot + ' de ' + (m === 'contagem' ? 'contagem' : m + ' de ' + a) + ' ' + pgrupo(o) + (b ? ' e ' + b : '');
    };
  }
  var TIPOS = [
    { g: 0, r: 'Barras', d: '1 coluna (2: empilhadas)', min: 1, a: 'catnum', b: 'cat', o: 'fxt%', f: function (a, b) { return b ? 'colunas empilhadas de ' + a + ' por ' + b : 'gráfico de barras de ' + a; } },
    { g: 0, r: 'Colunas agrupadas', d: 'A e B categorias', min: 2, a: 'cat', b: 'cat', o: 'ft%', f: function (a, b) { return 'colunas agrupadas de ' + a + ' por ' + b; } },
    { g: 0, r: 'Colunas 100%', d: 'A e B categorias (% da linha)', min: 2, a: 'cat', b: 'cat', o: 'ft', f: function (a, b) { return 'colunas empilhadas de ' + a + ' por ' + b + ' com percentual da linha'; } },
    { g: 0, r: 'Média por grupo', d: 'A = número, B = grupo', min: 2, a: 'num', b: 'cat', o: 'ft', f: function (a, b) { return 'barras de média de ' + a + ' por ' + b; } },
    { g: 0, r: 'Soma por grupo', d: 'A = valor, B = grupo', min: 2, a: 'num', b: 'cat', o: 'ft', f: function (a, b) { return 'barras de soma de ' + a + ' por ' + b; } },
    { g: 0, r: 'Barras divergentes', d: 'A = número, B = grupo (acima/abaixo da média)', min: 2, a: 'num', b: 'cat', o: 'ftm', ms: ['soma', 'média'], f: function (a, b, o) { return 'barras divergentes de ' + agr(mt(o, 'média'), a, b); } },
    { g: 0, r: 'Pareto', d: '1 coluna de categorias (B = valor, opcional)', min: 1, a: 'cat', b: 'num', o: 'ftm', ms: SOMA, f: porMet('pareto', function (a) { return 'pareto de ' + a; }) },
    { g: 0, r: 'Pirulito', d: '1 coluna de categorias (B = valor, opcional)', min: 1, a: 'cat', b: 'num', o: 'ftm', ms: TODAS, f: porMet('pirulito', function (a) { return 'pirulito de contagem por ' + a; }) },
    { g: 0, r: 'Cascata', d: 'A = valor, B = grupo', min: 2, a: 'num', b: 'cat', o: 'ftm', ms: SOMA, f: function (a, b, o) { return 'cascata de ' + agr(mt(o, 'soma'), a, b); } },
    { g: 0, r: 'Radar', d: 'A = número, B = grupo (3+ grupos)', min: 2, a: 'num', b: 'cat', b3: true, o: 'ftm', ms: TODAS, f: function (a, b, o) { return 'radar de ' + agr(mt(o, 'média'), a, b); } },
    { g: 0, r: 'Antes e depois (haltere)', d: 'A e B numéricas', min: 2, a: 'num', b: 'num', o: 'f', f: function (a, b) { return 'haltere de ' + a + ' e ' + b; } },
    { g: 0, r: 'Antes e depois (slope)', d: 'A e B numéricas', min: 2, a: 'num', b: 'num', o: 'f', f: function (a, b) { return 'slope de ' + a + ' e ' + b; } },
    { g: 0, r: 'Likert', d: 'A = escala (1 a 5 ou texto); B = grupo', min: 1, a: 'any', b: 'cat', o: 'f', f: function (a, b) { return 'likert de ' + a + (b ? ' por ' + b : ''); } },
    { g: 1, r: 'Pizza', d: '1 coluna de categorias (B = valor, opcional)', min: 1, a: 'cat', b: 'num', o: 'ftm', ms: TODAS, f: porMet('pizza', function (a) { return 'pizza de ' + a; }) },
    { g: 1, r: 'Rosca', d: '1 coluna de categorias (B = valor, opcional)', min: 1, a: 'cat', b: 'num', o: 'ftm', ms: SOMA, f: porMet('rosca', function (a) { return 'rosca de ' + a; }) },
    { g: 1, r: 'Waffle', d: '1 coluna de categorias (B = valor, opcional)', min: 1, a: 'cat', b: 'num', o: 'ftm', ms: SOMA, f: porMet('waffle', function (a) { return 'waffle de ' + a; }) },
    { g: 1, r: 'Treemap', d: '1 coluna de categorias (B = valor, opcional)', min: 1, a: 'cat', b: 'num', o: 'ftm', ms: SOMA, f: porMet('treemap', function (a) { return 'treemap de contagem por ' + a; }) },
    { g: 1, r: 'Funil', d: '1 coluna (etapas); B = valor, opcional', min: 1, a: 'cat', b: 'num', o: 'ftm', ms: TODAS, f: porMet('funil', function (a) { return 'funil de contagem por ' + a; }) },
    { g: 1, r: 'Rosa polar', d: '1 coluna de categorias (B = valor, opcional)', min: 1, a: 'cat', b: 'num', o: 'ftm', ms: TODAS, f: porMet('rosa polar', function (a) { return 'rosa polar de ' + a; }) },
    { g: 1, r: 'Nuvem de palavras', d: '1 coluna de texto', min: 1, a: 'any', b: '', o: 'f', f: function (a) { return 'nuvem de palavras de ' + a; } },
    { g: 1, r: 'Sankey', d: 'A e B categorias (fluxo de A para B)', min: 2, a: 'cat', b: 'cat', o: 'ft', f: function (a, b) { return 'sankey de ' + a + ' para ' + b; } },
    { g: 1, r: 'Pirâmide', d: 'A = número (faixas de 10), B = 2 categorias', min: 2, a: 'num', b: 'cat', b2: true, o: 'fx', fx: true, f: function (a, b, o) { return 'pirâmide de ' + a + ' por ' + b + ' em faixas de ' + ((o && o.faixa) || 10); } },
    { g: 2, r: 'Histograma', d: '1 coluna numérica', min: 1, a: 'num', b: '', o: 'fx', f: function (a) { return 'histograma de ' + a; } },
    { g: 2, r: 'Histograma com curva normal', d: '1 coluna numérica; a curva usa a média e o desvio padrão dos dados', min: 1, a: 'num', b: '', o: 'f', f: function (a) { return 'histograma de ' + a + ' com curva normal'; } },
    { g: 2, r: 'Densidade', d: '1 coluna numérica (2: por grupo)', min: 1, a: 'num', b: 'cat', o: 'f', f: function (a, b) { return 'densidade de ' + a + (b ? ' por ' + b : ''); } },
    { g: 2, r: 'Distribuição acumulada', d: '1 coluna numérica (2: por grupo)', min: 1, a: 'num', b: 'cat', o: 'f', f: function (a, b) { return 'distribuição acumulada de ' + a + (b ? ' por ' + b : ''); } },
    { g: 2, r: 'QQ plot', d: '1 coluna numérica (normalidade)', min: 1, a: 'num', b: 'cat', o: 'f', f: function (a, b) { return 'qq plot de ' + a + (b ? ' por ' + b : ''); } },
    { g: 2, r: 'Boxplot', d: 'A = número, B = grupo', min: 2, a: 'num', b: 'cat', o: 'ft', f: function (a, b) { return 'boxplot de ' + a + ' por ' + b; } },
    { g: 2, r: 'Violino', d: 'A = número, B = grupo', min: 2, a: 'num', b: 'cat', o: 'ft', f: function (a, b) { return 'violino de ' + a + ' por ' + b; } },
    { g: 2, r: 'Tiras (strip plot)', d: 'A = número, B = grupo', min: 2, a: 'num', b: 'cat', o: 'ft', f: function (a, b) { return 'strip plot de ' + a + ' por ' + b; } },
    { g: 2, r: 'Média com IC 95%', d: 'A = número, B = grupo', min: 2, a: 'num', b: 'cat', o: 'ft', f: function (a, b) { return 'barras de erro de ' + a + ' por ' + b; } },
    { g: 3, r: 'Dispersão', d: 'A e B numéricas (C = grupo, opcional)', min: 2, a: 'num', b: 'num', c: 'cat', o: 'fc', f: function (a, b, o, c) { return 'dispersão de ' + a + ' e ' + b + (c ? ' por ' + c : '') + ' com tendência'; } },
    { g: 3, r: 'Bolhas', d: 'A e B numéricas (C = tamanho, opcional)', min: 2, a: 'num', b: 'num', c: 'num', o: 'fc', f: function (a, b, o, c) { return c ? 'bolhas de ' + a + ', ' + b + ' e ' + c : 'bolhas de ' + a + ' e ' + b; } },
    { g: 3, r: 'Matriz de dispersão', d: 'sem coluna: todas as numéricas', min: 0, a: 'num', b: 'num', o: 'f', f: function (a, b) { return a && b ? 'matriz de dispersão de ' + a + ' e ' + b : 'matriz de dispersão'; } },
    { g: 3, r: 'Correlação', d: 'sem coluna: todas as numéricas', min: 0, a: '', b: '', o: 'f', f: function () { return 'matriz de correlação'; } },
    { g: 3, r: 'Mapa de calor', d: 'A e B categorias', min: 2, a: 'cat', b: 'cat', o: 'ft%', f: function (a, b) { return 'mapa de calor de ' + a + ' por ' + b; } },
    { g: 3, r: 'Curva ROC', d: 'A = escore, B = desfecho (2 valores)', min: 2, a: 'num', b: 'cat', b2: true, o: 'f', f: function (a, b) { return 'curva roc de ' + a + ' por ' + b; } },
    { g: 3, r: 'Bland-Altman', d: 'A e B = duas medidas do mesmo fenômeno', min: 2, a: 'num', b: 'num', o: 'f', f: function (a, b) { return 'bland-altman de ' + a + ' e ' + b; } },
    { g: 3, r: 'Mosaico', d: 'A e B categorias (largura = tamanho do grupo)', min: 2, a: 'cat', b: 'cat', o: 'f', f: function (a, b) { return 'mosaico de ' + a + ' por ' + b; } },
    { g: 3, r: 'Coordenadas paralelas', d: 'todas as numéricas (3+); A = grupo de cor, opcional', min: 0, a: 'cat', b: '', o: 'f', f: function (a) { return a ? 'coordenadas paralelas por ' + a : 'coordenadas paralelas'; } },
    { g: 3, r: 'Scree plot', d: 'sem coluna: todas as numéricas (3 ou mais)', min: 0, a: '', b: '', o: 'f', f: function () { return 'scree plot'; } },
    { g: 4, r: 'Linhas no tempo', d: 'contagem por mês (A = número, B = grupo)', min: 0, dt: 1, a: 'num', b: 'cat', o: 'fpmt', ms: TODAS, f: serie('gráfico de linhas') },
    { g: 4, r: 'Área', d: 'contagem por mês (A = número, opcional)', min: 0, dt: 1, a: 'num', b: '', o: 'fpm', ms: TODAS, f: serie('gráfico de área') },
    { g: 4, r: 'Área empilhada', d: 'A = grupo', min: 1, dt: 1, a: 'cat', b: '', o: 'fp', f: function (a, b, o) { return 'área empilhada de contagem ' + pgrupo(o) + ' e ' + a; } },
    { g: 4, r: 'Pequenos múltiplos', d: 'A = grupo (um painel cada); B = número, opcional', min: 1, dt: 1, a: 'cat', b: 'num', o: 'fpm', ms: TODAS, f: function (a, b, o) { var m = b ? mt(o, 'soma') : 'contagem'; return 'pequenos múltiplos de ' + (m === 'contagem' ? 'contagem' : m + ' de ' + b) + ' ' + pgrupo(o) + ' e ' + a; } },
    { g: 4, r: 'Barras + linha (2 eixos)', d: 'A = soma em barras, B = média em linha, por mês', min: 2, dt: 1, a: 'num', b: 'num', o: 'fp', f: function (a, b, o) { return 'barras e linha de soma de ' + a + ' e média de ' + b + ' ' + pgrupo(o); } },
    { g: 4, r: 'Degraus', d: 'contagem por mês (A = número, opcional)', min: 0, dt: 1, a: 'num', b: '', o: 'fpm', ms: TODAS, f: serie('gráfico em degraus') },
    { g: 4, r: 'Média móvel', d: 'contagem por mês (A = número, opcional)', min: 0, dt: 1, a: 'num', b: '', o: 'fpm', ms: TODAS, f: serie('média móvel') },
    { g: 4, r: 'Controle', d: 'contagem por mês (A = número, opcional)', min: 0, dt: 1, a: 'num', b: '', o: 'fpm', ms: TODAS, f: serie('gráfico de controle') },
    { g: 4, r: 'Previsão', d: 'contagem por mês, com faixa de 95%', min: 0, dt: 1, a: 'num', b: '', o: 'fpm', ms: TODAS, f: serie('previsão') },
    { g: 4, r: 'Ranking no tempo (bump)', d: 'A = grupo', min: 1, dt: 1, a: 'cat', b: '', o: 'fp', f: function (a, b, o) { return 'bump de contagem ' + pgrupo(o) + ' e ' + a; } },
    { g: 4, r: 'Calendário', d: 'registros por dia (até 1 ano)', min: 0, dt: 1, a: '', b: '', o: 'f', f: function () { return 'calendário de atendimentos'; } },
    { g: 4, r: 'Cronograma (Gantt)', d: 'precisa de colunas de início e fim', min: 0, dt: 2, a: 'cat', b: '', o: 'f', f: function (a) { return a ? 'gantt de ' + a : 'gantt'; } },
    { g: 5, r: 'Medidor', d: 'A = número (opcional); meta nos ajustes', min: 0, a: 'num', b: '', o: 'fmg', ms: TODAS, f: function (a, b, o) { var m = mt(o, 'média'); return a ? 'medidor da ' + (m === 'contagem' ? 'contagem' : m + ' de ' + a) + (o && o.meta != null ? ' com meta ' + o.meta : '') : 'medidor de percentual'; } },
    { g: 5, r: 'Bala (meta por grupo)', d: 'A = número, B = grupo; precisa de meta', min: 2, a: 'num', b: 'cat', o: 'ftmg', ms: ['soma', 'média'], gm: true, f: function (a, b, o) { return 'gráfico de bala de ' + agr(mt(o, 'média'), a, b) + ' com meta ' + (o && o.meta != null ? o.meta : ''); } }
  ];
  var ROT_ESP = { cat: 'uma categoria', num: 'um número', catnum: 'categoria ou número' };
  var OPS_FILTRO = [['=', 'igual a'], ['!=', 'diferente de'], ['>', 'maior que'], ['>=', 'maior ou igual a'], ['<', 'menor que'], ['<=', 'menor ou igual a'], ['entre', 'entre'], ['contem', 'contém']];
  var PERIODOS = [['', 'mês (padrão)'], ['dia', 'dia'], ['semana', 'semana'], ['trimestre', 'trimestre'], ['semestre', 'semestre'], ['ano', 'ano'], ['dia da semana', 'dia da semana']];
  var METRICAS = [['', 'padrão do gráfico'], ['contagem', 'contagem'], ['soma', 'soma'], ['média', 'média']];
  var PII = /(^| )(nome|name|sobrenome|email|e mail|telefone|cpf|nis|endereco)( |$)/;

  var gf = { m: null, ui: {}, colunas: [], perfil: null, doc: null, aba: '', token: 0, ult: null };

  function gfDelim(l) {
    var melhor = '\t', n = 0;
    [';', '\t', ',', '|'].forEach(function (d) { var k = l.split(d).length; if (k > n) { n = k; melhor = d; } });
    return n > 1 ? melhor : '';
  }
  // divide uma linha respeitando aspas ("a;b" é uma célula só)
  function gfDividir(linha, d) {
    var saida = [], atual = '', asp = false, i, ch;
    for (i = 0; i < linha.length; i++) {
      ch = linha.charAt(i);
      if (ch === '"') { if (asp && linha.charAt(i + 1) === '"') { atual += '"'; i++; } else asp = !asp; }
      else if (ch === d && !asp) { saida.push(atual); atual = ''; }
      else atual += ch;
    }
    saida.push(atual);
    return saida;
  }
  function gfLimpar(texto) {
    var t = String(texto || '');
    try { var p = P(); if (p && p.grafico && p.grafico.limpar) { var l = p.grafico.limpar(t); if (l && l.texto) t = l.texto; } } catch (e) { /* usa o texto cru */ }
    return t;
  }
  function gfColunas(texto) {
    var t = gfLimpar(texto);
    var linha = t.split(/\r?\n/).filter(function (x) { return x.trim(); })[0] || '';
    var d = gfDelim(linha); if (!d) return [];
    return gfDividir(linha, d).map(function (s) { return s.trim(); }).filter(function (s) { return s && s.length <= 60; }).slice(0, 80);
  }

  // Perfil das colunas (número, categoria, data ou texto livre) lido só do texto da tabela, no aparelho.
  var RE_NUM = /^[-+]?(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d+)?%?$|^[-+]?\d+(?:\.\d+)?%?$/;
  var RE_DATA = /^\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}$|^\d{4}-\d{2}-\d{2}/;
  function gfPerfil(texto) {
    var t = gfLimpar(texto), linhas = t.split(/\r?\n/).filter(function (x) { return x.trim(); });
    if (linhas.length < 2) return null;
    var d = gfDelim(linhas[0]); if (!d) return null;
    var cab = gfDividir(linhas[0], d).map(function (s) { return s.trim(); }), cols = [], i, k;
    var corpo = linhas.slice(1, 2001).map(function (l) { return gfDividir(l, d); });
    for (i = 0; i < cab.length; i++) {
      if (!cab[i] || cab[i].length > 60) continue;
      var vals = [], vistos = {}, un = 0, nNum = 0, nData = 0, soma = 0;
      for (k = 0; k < corpo.length; k++) {
        var v = String(corpo[k][i] == null ? '' : corpo[k][i]).trim(); if (!v) continue;
        vals.push(v); if (!vistos.hasOwnProperty('k' + v)) { vistos['k' + v] = 1; un++; }
        if (RE_NUM.test(v)) nNum++; else if (RE_DATA.test(v)) nData++;
        soma += v.length;
      }
      var n = vals.length, tipo = 'vazio';
      if (n) {
        if (nNum / n >= 0.9) tipo = 'num';
        else if (nData / n >= 0.9) tipo = 'data';
        else tipo = (un > n * 0.6 && soma / n > 25) ? 'texto' : 'cat';
      }
      cols.push({ nome: cab[i], norm: norm(cab[i]), tipo: tipo, n: n, un: un });
    }
    return { cols: cols, datas: cols.filter(function (c) { return c.tipo === 'data'; }).length, linhas: corpo.length };
  }
  function gfCol(perfil, nome) {
    var k = norm(nome); if (!perfil || !k) return null;
    for (var i = 0; i < perfil.cols.length; i++) if (perfil.cols[i].norm === k) return perfil.cols[i];
    return null;
  }
  function gfRotuloTipo(c) {
    return c.tipo === 'num' ? 'número' : c.tipo === 'data' ? 'data' : c.tipo === 'texto' ? 'texto livre' : c.tipo === 'vazio' ? 'vazia' : 'categoria';
  }
  function gfAceita(esp, c) {
    if (!esp || esp === 'any' || !c) return true;
    var catOk = c.tipo === 'cat' || (c.tipo === 'num' && c.un <= 12);
    if (esp === 'num') return c.tipo === 'num';
    if (esp === 'cat') return catOk;
    if (esp === 'catnum') return catOk || c.tipo === 'num';
    return true;
  }
  // frase curta sob o campo: diz se a coluna existe e o que ela é
  function gfDescrever(perfil, nome) {
    nome = String(nome || '').trim(); if (!nome) return '';
    if (!perfil) return '';
    var c = gfCol(perfil, nome);
    if (!c) return '⚠ Não achei a coluna “' + nome + '”. Escolha uma da lista.';
    if (PII.test(c.norm)) return '⚠ Coluna que identifica pessoas: fica de fora dos gráficos.';
    return '✓ ' + gfRotuloTipo(c) + (c.tipo === 'cat' || c.tipo === 'num' ? ' (' + c.un + (c.un === 1 ? ' valor' : ' valores') + ')' : '');
  }

  // O tipo serve para as colunas e a tabela escolhidas? { ok, motivo }
  function gfEstado(t, a, b, c, o, perfil, temTabela) {
    o = o || {};
    if (temTabela === false) return { ok: false, motivo: 'Escolha a tabela primeiro' };
    if (t.min >= 1 && !a) return { ok: false, motivo: 'Preencha a coluna A' };
    if (t.min >= 2 && !b) return { ok: false, motivo: 'Preencha as colunas A e B' };
    if (perfil) {
      var cs = [['A', a, t.a], ['B', b, t.b], ['C', c, t.c]];
      for (var i = 0; i < cs.length; i++) {
        var nome = cs[i][1], esp = cs[i][2]; if (!nome || !esp) continue;
        var col = gfCol(perfil, nome);
        if (!col) return { ok: false, motivo: cs[i][0] + ': coluna não encontrada' };
        if (PII.test(col.norm)) return { ok: false, motivo: cs[i][0] + ' identifica pessoas e fica de fora' };
        if (esp && !gfAceita(esp, col)) return { ok: false, motivo: cs[i][0] + ' precisa ser ' + (ROT_ESP[esp] || 'outro tipo') + ' (é ' + gfRotuloTipo(col) + ')' };
      }
      var cb = b ? gfCol(perfil, b) : null;
      if (t.b2 && cb && cb.un !== 2) return { ok: false, motivo: 'B precisa ter exatamente 2 valores (tem ' + cb.un + ')' };
      if (t.b3 && cb && cb.un < 3) return { ok: false, motivo: 'B precisa ter 3 ou mais grupos' };
      if (t.dt && perfil.datas < t.dt) return { ok: false, motivo: t.dt > 1 ? 'A tabela precisa de duas colunas de data (início e fim)' : 'A tabela não tem coluna de data' };
    }
    if (t.gm && (o.meta == null || isNaN(o.meta))) return { ok: false, motivo: 'Informe a meta nos ajustes' };
    return { ok: true, motivo: '' };
  }

  // Monta o pedido completo: frase base do tipo + ajustes que ele aceita. Devolve também o que foi usado e o que não vale para o tipo.
  function gfPedido(t, a, b, c, o, perfil) {
    o = o || {};
    var ops = t.o || '', usados = [], ignorados = [], oo = { per: '', m: '', faixa: null, meta: o.meta == null ? null : o.meta };
    function tem(k) { return ops.indexOf(k) >= 0; }
    var ca = a && perfil ? gfCol(perfil, a) : null;
    if (o.m) { if (tem('m') && (!t.ms || t.ms.indexOf(o.m) >= 0)) oo.m = o.m; else ignorados.push('métrica ' + o.m); }
    if (o.per) { if (tem('p')) { oo.per = o.per; usados.push('por ' + o.per); } else ignorados.push('período'); }
    if (o.faixa) { if (tem('x') && (!ca || ca.tipo === 'num')) { oo.faixa = o.faixa; usados.push('faixas de ' + o.faixa); } else ignorados.push(tem('x') ? 'faixas (A não é número)' : 'faixas'); }
    if (o.meta != null) { if (tem('g')) usados.push('meta ' + o.meta); else ignorados.push('meta'); }
    var p = t.f(a, b, oo, c);
    if (oo.m === 'contagem' || (oo.m && p.indexOf(oo.m) >= 0)) usados.push('métrica ' + oo.m);
    else if (oo.m) ignorados.push('métrica ' + oo.m + (t.b === 'num' && !b ? ' (escolha a coluna B, um número)' : t.a === 'num' && !a ? ' (escolha a coluna A, um número)' : ''));
    if (c && !tem('c')) ignorados.push('coluna C');
    if (oo.faixa && !t.fx) p += ' em faixas de ' + oo.faixa;
    if (o.pct) {
      if (tem('%') && (b || t.min >= 2) && t.r !== 'Colunas 100%') { p += ' com percentual da linha'; usados.push('% da linha'); }
      else if (t.r !== 'Colunas 100%') ignorados.push('percentual da linha');
    }
    if (o.top && o.top.n) {
      if (tem('t')) { p += o.top.dir === 'asc' ? ' ' + o.top.n + ' menores' : ' top ' + o.top.n; usados.push((o.top.dir === 'asc' ? o.top.n + ' menores' : 'top ' + o.top.n)); } else ignorados.push('top N');
    }
    if (o.filtros && o.filtros.length) {
      if (tem('f')) { p += ' onde ' + o.filtros.join(' e '); usados.push('filtro'); } else ignorados.push('filtro');
    }
    if (o.priv) { p += ' ocultando grupos com menos de ' + o.priv + ' casos'; usados.push('ocultar grupos com menos de ' + o.priv + ' casos'); }
    return { pedido: p, usados: usados, ignorados: ignorados };
  }

  // Entrada comum do botão e do arrastar-e-soltar: só a primeira tabela (.xlsx, .csv...).
  function gfAdicionar(lista) {
    if (!lista || !lista.length) return;
    var tab = lista.filter(ehTabela)[0];
    if (!tab) { aviso('Solte uma tabela (.xlsx, .xls, .ods, .csv, .tsv ou .txt).'); return; }
    var cc = C(); if (!cc) { aviso('Entre no Paulus e tente de novo.'); return; }
    cc.adicionar([tab]); gfAtualizarTabela();
  }

  function gfCampo(rotulo, el, dica) {
    var filhos = [h('span', { text: rotulo }), el]; if (dica) filhos.push(h('small', { text: dica }));
    return h('label', { class: 'ft-campo' }, filhos);
  }
  function gfSelect(opcoes, rotulo) {
    var s = h('select', { 'aria-label': rotulo });
    opcoes.forEach(function (p) { s.appendChild(h('option', { value: p[0], text: p[1] })); });
    return s;
  }

  function gfMontar() {
    if (gf.m) return;
    gf.m = moldura('gf-dialog', 'Gráficos', 'Escolha a tabela e o tipo. O gráfico é calculado e desenhado neste aparelho, sem IA e sem rede.', 'Fechar os gráficos');
    var u = gf.ui, c = gf.m.corpo;

    var entrada = h('input', { type: 'file', accept: '.xlsx,.xls,.ods,.csv,.tsv,.txt', hidden: true, 'aria-label': 'Escolher tabela' });
    entrada.addEventListener('change', function () { var l = Array.prototype.slice.call(entrada.files || []); entrada.value = ''; gfAdicionar(l); });
    ligarSoltar(gf.m.dlg, gfAdicionar);
    u.tabela = h('p', { class: 'ft-vazio' });
    u.estado = h('p', { class: 'ft-estado', role: 'status', 'aria-live': 'polite' });
    u.aba = gfSelect([['', '']], 'Aba da planilha');
    u.aba.addEventListener('change', function () { gf.aba = u.aba.selectedIndex > 0 ? u.aba.value : ''; gfTrocarAba(); });
    u.abaCampo = gfCampo('Aba da planilha', u.aba, 'Este arquivo tem mais de uma aba. O gráfico usa a aba escolhida.'); u.abaCampo.hidden = true;
    c.appendChild(h('section', { class: 'ft-sec', 'aria-label': 'Tabela' }, [
      h('h3', { text: 'Tabela' }), u.tabela,
      h('div', { class: 'ft-linha' }, [h('button', { type: 'button', class: 'ft-btn pri', text: 'Escolher tabela (.xlsx, .csv)', on: { click: function () { entrada.click(); } } }), entrada]),
      u.abaCampo,
      h('p', { class: 'ft-info', text: 'Colunas que identificam pessoas (nome, CPF, e-mail) ficam de fora dos gráficos.' })
    ]));

    u.menu = h('button', { type: 'button', class: 'ft-btn', text: 'Ver gráficos possíveis para esta tabela', on: { click: function () { gfEnviar('que gráficos dá para fazer?' ); } } });
    c.appendChild(h('section', { class: 'ft-sec', 'aria-label': 'Sugestões' }, [h('h3', { text: 'Não sabe qual?' }), h('div', { class: 'ft-linha' }, [u.menu]),
      h('p', { class: 'ft-info', text: 'Escolha as colunas A e B abaixo: os tipos que não servem para elas ficam apagados, com o motivo. Ou peça ao Paulus, que mostra na conversa só os gráficos que fazem sentido para a tabela.' })]));

    u.lista = h('datalist', { id: 'gf-colunas' });
    u.a = h('input', { type: 'text', list: 'gf-colunas', autocomplete: 'off', placeholder: 'ex.: Departamento', 'aria-label': 'Coluna A' });
    u.b = h('input', { type: 'text', list: 'gf-colunas', autocomplete: 'off', placeholder: 'ex.: Status', 'aria-label': 'Coluna B (opcional)' });
    u.cc = h('input', { type: 'text', list: 'gf-colunas', autocomplete: 'off', placeholder: 'ex.: Nota', 'aria-label': 'Coluna C (opcional)' });
    u.titulo = h('input', { type: 'text', autocomplete: 'off', placeholder: 'opcional', maxlength: '80', 'aria-label': 'Título do gráfico' });
    u.cols = h('p', { class: 'ft-info' });
    u.da = h('small', { class: 'ft-dica' }); u.db = h('small', { class: 'ft-dica' }); u.dc = h('small', { class: 'ft-dica' });
    u.tipos = h('div', { class: 'ft-tgrupos', role: 'group', 'aria-label': 'Tipos de gráfico' });
    [u.a, u.b, u.cc].forEach(function (i) { i.addEventListener('input', gfBotoes); });

    // ajustes do motor: filtro, top N, faixas, período, métrica, percentual da linha e meta
    u.filtros = h('div', { class: 'ft-filtros' });
    u.maisFiltro = h('button', { type: 'button', class: 'ft-btn peq', text: '+ outra condição', on: { click: function () { gfLinhaFiltro(); } } });
    u.top = h('input', { type: 'text', inputmode: 'numeric', placeholder: 'ex.: 5', 'aria-label': 'Quantos mostrar (top N)' });
    u.topdir = gfSelect([['desc', 'maiores'], ['asc', 'menores']], 'Maiores ou menores');
    u.faixa = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'ex.: 10', 'aria-label': 'Tamanho da faixa' });
    u.per = gfSelect(PERIODOS, 'Período do tempo');
    u.met = gfSelect(METRICAS, 'Métrica');
    u.pct = h('input', { type: 'checkbox', 'aria-label': 'Percentual da linha' });
    u.meta = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'ex.: 40', 'aria-label': 'Meta' });
    u.priv = h('input', { type: 'text', inputmode: 'numeric', placeholder: 'ex.: 5', 'aria-label': 'Ocultar grupos com menos de quantos casos' });
    [u.top, u.topdir, u.faixa, u.per, u.met, u.pct, u.meta, u.priv].forEach(function (i) { i.addEventListener('input', gfBotoes); i.addEventListener('change', gfBotoes); });
    var caixa = h('label', { class: 'ft-campo ft-caixa' }, [u.pct, h('span', { text: 'Percentual da linha (cada linha soma 100%)' })]);
    u.aj = h('details', { class: 'ft-aj' }, [
      h('summary', { text: 'Ajustes: filtro, top N, faixas, período, métrica, meta, privacidade' }),
      h('div', { class: 'ft-aj-corpo' }, [
        h('p', { class: 'ft-info', text: 'Cada ajuste só vale nos tipos que o aceitam; depois de desenhar, o painel diz o que foi usado.' }),
        h('h4', { class: 'ft-tg', text: 'Filtro (onde…)' }), u.filtros, h('div', { class: 'ft-linha' }, [u.maisFiltro]),
        h('div', { class: 'ft-dois' }, [gfCampo('Top N', u.top, 'só os N primeiros'), gfCampo('Maiores ou menores', u.topdir)]),
        h('div', { class: 'ft-dois' }, [gfCampo('Faixas de', u.faixa, 'agrupa um número em faixas'), gfCampo('Meta', u.meta, 'medidor e bala')]),
        h('div', { class: 'ft-dois' }, [gfCampo('Período no tempo', u.per), gfCampo('Métrica', u.met, 'soma e média usam a coluna A (ou B, nos tipos de categoria)')]),
        caixa,
        h('h4', { class: 'ft-tg', text: 'Privacidade' }),
        gfCampo('Ocultar grupos com menos de (casos)', u.priv, 'grupos, linhas e células pequenos somem ou viram “<N”, para não identificar famílias; tipos que ainda não aplicam isso não são desenhados'),
        h('div', { class: 'ft-linha' }, [h('button', { type: 'button', class: 'ft-btn peq', text: 'Limpar ajustes', on: { click: gfLimparAjustes } })])
      ])
    ]);
    gfLinhaFiltro();

    c.appendChild(h('section', { class: 'ft-sec', 'aria-label': 'Montar o gráfico' }, [
      h('h3', { text: 'Montar o gráfico' }),
      h('div', { class: 'ft-dois' }, [h('div', {}, [gfCampo('Coluna A', u.a), u.da]), h('div', {}, [gfCampo('Coluna B (opcional)', u.b), u.db])]),
      h('div', { class: 'ft-dois' }, [h('div', {}, [gfCampo('Coluna C (opcional: grupo ou tamanho)', u.cc), u.dc]), gfCampo('Título (opcional)', u.titulo)]),
      u.lista, u.cols, u.aj, u.tipos
    ]));

    u.prev = h('section', { class: 'ft-sec ft-prev', 'aria-label': 'Prévia', hidden: true });
    c.appendChild(u.prev);

    u.livre = h('input', { type: 'text', autocomplete: 'off', placeholder: 'ex.: boxplot de idade por sexo onde idade >= 18', 'aria-label': 'Pedido de gráfico com suas palavras' });
    var livreForm = h('form', { class: 'ft-linha', novalidate: true }, [h('div', { style: 'flex:1;min-width:200px' }, [u.livre]), h('button', { type: 'submit', class: 'ft-btn', text: 'Desenhar' })]);
    livreForm.addEventListener('submit', function (e) { e.preventDefault(); var t = u.livre.value.trim(); if (t) gfPrever(t, null, null); });
    u.livre.style.cssText = 'width:100%;min-height:42px;padding:0 10px;border-radius:9px;border:1px solid var(--bd2);background:var(--bg);color:var(--t);font:14px var(--hud)';
    c.appendChild(h('section', { class: 'ft-sec', 'aria-label': 'Com suas palavras' }, [h('h3', { text: 'Ou diga com suas palavras' }), livreForm,
      h('p', { class: 'ft-info', text: 'Aceita filtros, faixas e top N: "barras de soma de valor por bairro top 5 onde idade >= 60".' }), u.estado]));

    gfDesenharTipos();
  }

  // uma condição do filtro: coluna, operador, valor (e segundo valor no "entre")
  function gfLinhaFiltro() {
    var u = gf.ui; if (u.filtros.children.length >= 3) return;
    var col = h('input', { type: 'text', list: 'gf-colunas', autocomplete: 'off', placeholder: 'coluna', 'aria-label': 'Coluna do filtro' });
    var op = gfSelect(OPS_FILTRO, 'Operador do filtro');
    var v1 = h('input', { type: 'text', autocomplete: 'off', placeholder: 'valor', 'aria-label': 'Valor do filtro' });
    var v2 = h('input', { type: 'text', autocomplete: 'off', placeholder: 'até', 'aria-label': 'Segundo valor do filtro' }); v2.hidden = true;
    var rm = h('button', { type: 'button', class: 'ft-btn peq', text: '×', 'aria-label': 'Remover condição' });
    var linha = h('div', { class: 'ft-frow' }, [col, op, v1, v2, rm]);
    linha._f = { col: col, op: op, v1: v1, v2: v2 };
    op.addEventListener('change', function () { v2.hidden = op.value !== 'entre'; gfBotoes(); });
    rm.addEventListener('click', function () { if (u.filtros.children.length > 1) u.filtros.removeChild(linha); else { col.value = ''; v1.value = ''; v2.value = ''; } gfBotoes(); });
    [col, v1, v2].forEach(function (i) { i.addEventListener('input', gfBotoes); });
    u.filtros.appendChild(linha);
    u.maisFiltro.hidden = u.filtros.children.length >= 3;
  }
  function gfLimparAjustes() {
    var u = gf.ui; u.filtros.textContent = ''; gfLinhaFiltro();
    u.top.value = ''; u.topdir.value = 'desc'; u.faixa.value = ''; u.per.value = ''; u.met.value = ''; u.pct.checked = false; u.meta.value = ''; u.priv.value = '';
    gfBotoes();
  }

  function gfNum(v) { var s = String(v == null ? '' : v).trim().replace(',', '.'); if (!s) return null; var x = Number(s); return isFinite(x) ? x : NaN; }

  // Lê os ajustes da tela e confere antes de desenhar: coluna que existe, valor do tipo certo. erros[] vazio = pode desenhar.
  function gfAjustes() {
    var u = gf.ui, o = { filtros: [], top: null, faixa: null, per: u.per.value, m: u.met.value, pct: u.pct.checked, meta: null, erros: [] }, perfil = gf.perfil;
    Array.prototype.forEach.call(u.filtros.children, function (linha) {
      var f = linha._f; if (!f) return;
      var col = f.col.value.trim(), op = f.op.value, v1 = f.v1.value.trim(), v2 = f.v2.value.trim();
      if (!col && !v1 && !v2) return;
      if (!col || !v1 || (op === 'entre' && !v2)) { o.erros.push('Filtro incompleto: preencha coluna e valor' + (op === 'entre' ? 's' : '') + ' ou limpe a condição.'); return; }
      var c = gfCol(perfil, col);
      if (perfil && !c) { o.erros.push('Filtro: não achei a coluna “' + col + '”.'); return; }
      if (c && c.tipo === 'cat' && /^(>|>=|<|<=|entre)$/.test(op)) { o.erros.push('Filtro: “' + col + '” é de categorias; use igual, diferente ou contém.'); return; }
      if (c && c.tipo === 'num' && op === 'contem') { o.erros.push('Filtro: “' + col + '” é número; “contém” só serve para texto.'); return; }
      if (c && c.tipo === 'num' && (isNaN(gfNum(v1)) || (op === 'entre' && isNaN(gfNum(v2))))) { o.erros.push('Filtro: “' + col + '” precisa de número no valor.'); return; }
      o.filtros.push(col + ' ' + (op === 'contem' ? 'contem' : op) + ' ' + v1 + (op === 'entre' ? ' e ' + v2 : ''));
    });
    var n = gfNum(u.top.value);
    if (n != null) { if (isNaN(n) || n < 1 || n > 100 || Math.round(n) !== n) o.erros.push('Top N: use um número inteiro de 1 a 100.'); else o.top = { n: n, dir: u.topdir.value }; }
    var fx = gfNum(u.faixa.value);
    if (fx != null) { if (isNaN(fx) || fx <= 0) o.erros.push('Faixas: use um número maior que zero.'); else o.faixa = fx; }
    var pv = gfNum(u.priv.value);
    if (pv != null) { if (isNaN(pv) || pv < 2 || pv > 50 || Math.round(pv) !== pv) o.erros.push('Privacidade: use um número inteiro de 2 a 50 (por exemplo, 5).'); else o.priv = pv; }
    var mt2 = gfNum(u.meta.value);
    if (mt2 != null) { if (isNaN(mt2)) o.erros.push('Meta: use um número.'); else o.meta = mt2; }
    return o;
  }

  function gfDesenharTipos() {
    var u = gf.ui; u.tipos.textContent = '';
    GRUPOS_G.forEach(function (nome, gi) {
      var grade = h('div', { class: 'ft-tipos' });
      TIPOS.forEach(function (t, i) {
        if (t.g !== gi) return;
        grade.appendChild(h('button', { type: 'button', 'data-i': String(i), on: { click: function () { gfTipo(t); } } }, [t.r, h('small', { text: t.d })]));
      });
      u.tipos.appendChild(h('h4', { class: 'ft-tg', text: nome }));
      u.tipos.appendChild(grade);
    });
    gfBotoes();
  }

  function gfTemTabela() { var c = C(); return !!(c && (c.docAtivo() || c.anexos().some(ehTabela))); }

  // atualiza todos os botões de tipo: ligado se serve para as colunas e a tabela; apagado com o motivo se não serve
  function gfBotoes() {
    var u = gf.ui, a = u.a.value.trim(), b = u.b.value.trim(), c = u.cc.value.trim(), tem = gfTemTabela(), perfil = gf.perfil;
    var o = { meta: gfNum(u.meta.value) };
    u.da.textContent = gfDescrever(perfil, a); u.db.textContent = gfDescrever(perfil, b); u.dc.textContent = gfDescrever(perfil, c);
    [[u.da, a], [u.db, b], [u.dc, c]].forEach(function (p) { p[0].className = 'ft-dica' + (/^⚠/.test(p[0].textContent) ? ' ruim' : ''); });
    Array.prototype.forEach.call(u.tipos.querySelectorAll('button[data-i]'), function (el) {
      var t = TIPOS[Number(el.getAttribute('data-i'))], s = gfEstado(t, a, b, c, o, perfil, tem), peq = el.querySelector('small');
      el.disabled = !s.ok;
      el.title = s.ok ? t.d : s.motivo;
      if (peq) { peq.textContent = s.ok ? t.d : s.motivo; peq.className = s.ok ? '' : 'ft-mot'; }
    });
    u.menu.disabled = !tem;
  }

  function gfSufixoAba() { return gf.aba ? ' na aba ' + gf.aba : ''; }
  function gfTextoAba() {
    var d = gf.doc; if (!d) return '';
    if (gf.aba && Array.isArray(d.folhas)) for (var i = 0; i < d.folhas.length; i++) if (d.folhas[i].nome === gf.aba) return d.folhas[i].texto;
    return d.texto || '';
  }
  function gfTrocarAba() {
    var u = gf.ui, txt = gfTextoAba(); gf.colunas = gfColunas(txt); gf.perfil = gfPerfil(txt);
    u.lista.textContent = ''; gf.colunas.forEach(function (n) { u.lista.appendChild(h('option', { value: n })); });
    u.cols.textContent = gf.colunas.length ? 'Colunas encontradas' + (gf.aba ? ' na aba ' + gf.aba : '') + ': ' + gf.colunas.slice(0, 14).join(', ') + (gf.colunas.length > 14 ? '…' : '') + '. Toque no campo para escolher.' : '';
    gfBotoes();
  }

  function gfAtualizarTabela() {
    var c = C(), u = gf.ui; if (!c) { u.tabela.textContent = 'Entre no Paulus para usar os gráficos.'; gfBotoes(); return; }
    var d = c.docAtivo(), an = c.anexos().filter(ehTabela), tk = ++gf.token;
    if (d) u.tabela.textContent = 'Em uso: ' + d.nome + (an.length ? ' (e anexada: ' + an.map(function (f) { return f.name; }).join(', ') + ')' : '');
    else if (an.length) u.tabela.textContent = 'Anexada: ' + an.map(function (f) { return f.name; }).join(', ');
    else u.tabela.textContent = 'Nenhuma tabela ainda. Escolha um arquivo .xlsx ou .csv.';
    u.tabela.className = (d || an.length) ? 'ft-info' : 'ft-vazio';
    gf.doc = null; gf.perfil = null; gf.aba = ''; u.abaCampo.hidden = true;
    gfBotoes();
    // lê o cabeçalho e o perfil das colunas (número, categoria, data) para sugerir nomes e apagar o que não serve
    u.lista.textContent = ''; u.cols.textContent = ''; gf.colunas = [];
    var D = window.PaulusDocs, fonte = an.length && D && D.ler ? D.ler(an.slice(0, 1)) : Promise.resolve(d || null);
    Promise.resolve(fonte).then(function (doc) {
      if (tk !== gf.token || !doc || !doc.texto) return;
      gf.doc = doc;
      var folhas = Array.isArray(doc.folhas) ? doc.folhas : [];
      u.aba.textContent = '';
      if (folhas.length > 1) { folhas.forEach(function (f) { u.aba.appendChild(h('option', { value: f.nome, text: f.nome })); }); u.abaCampo.hidden = false; }
      gfTrocarAba();
    }).catch(function () { /* sem sugestão de coluna: dá para digitar */ });
  }

  // Desenha a prévia aqui no painel, com o mesmo motor e a mesma escolha de aba do chat.
  function gfRenderizar(api, doc, pedido) {
    var esc = api.abas ? api.abas(doc, pedido) : { texto: doc.texto, pergunta: pedido };
    var tab = api.limpar ? api.limpar(esc.texto).texto : esc.texto;
    return api.desenhar(esc.pergunta, tab);
  }
  function gfPrever(pedido, info, tipo) {
    var u = gf.ui, p = P(), api = p && p.grafico;
    if (!gfTemTabela()) { u.estado.textContent = 'Escolha a tabela primeiro.'; u.estado.className = 'ft-estado erro'; return; }
    var envio = pedido + (gf.aba && !/\b(aba|folha|guia|planilha)\b/i.test(pedido) ? gfSufixoAba() : '');
    gf.ult = { pedido: envio, base: pedido, info: info, tipo: tipo || null };
    if (!api || !api.desenhar) { gfEnviarConversa(); return; }   // build antigo, sem prévia: manda para a conversa
    if (!gf.doc) { u.estado.textContent = 'Aguarde um instante: ainda estou lendo a tabela.'; u.estado.className = 'ft-estado'; gfAtualizarTabela(); return; }
    u.estado.textContent = '';
    var r = null; try { r = gfRenderizar(api, gf.doc, envio); } catch (e) { r = null; }
    u.prev.hidden = false; u.prev.textContent = '';
    u.prev.appendChild(h('h3', { text: 'Prévia' }));
    if (r && r.svg) {
      u.prev.appendChild(h('img', { class: 'ft-prev-img', src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(r.svg), alt: r.grafico && r.grafico.titulo ? 'Gráfico: ' + r.grafico.titulo : 'Gráfico gerado localmente' }));
      var txt = String(r.texto || ''); u.prev.appendChild(h('p', { class: 'ft-info', text: txt.slice(0, 520) + (txt.length > 520 ? '…' : '') }));
    } else {
      var msg = r && r.texto ? String(r.texto) : 'Não consegui desenhar esse gráfico com a tabela. Confira as colunas e os ajustes.';
      u.prev.appendChild(h('p', { class: 'ft-estado erro', text: msg.slice(0, 520) + (msg.length > 520 ? '…' : '') }));
    }
    if (info && (info.usados.length || info.ignorados.length)) {
      u.prev.appendChild(h('p', { class: 'ft-info', text: (info.usados.length ? 'Ajustes usados: ' + info.usados.join(', ') + '. ' : '') + (info.ignorados.length ? 'Não valem para este tipo: ' + info.ignorados.join(', ') + '.' : '') }));
    }
    u.prev.appendChild(h('p', { class: 'ft-info ft-pedido', text: 'Pedido: ' + envio }));
    var linha = h('div', { class: 'ft-linha' });
    if (r && r.svg) linha.appendChild(h('button', { type: 'button', class: 'ft-btn pri', text: 'Enviar para a conversa', on: { click: gfEnviarConversa } }));
    if (r && r.svg) {
      gf.ult.res = r;
      [['svg', '⤓ Baixar SVG', 'Imagem vetorial: abre no navegador e no Word e dá para editar'], ['png', '⤓ Baixar PNG', 'Imagem comum, boa para colar em relatório ou WhatsApp'], ['csv', '⤓ Baixar CSV', 'Os números que geraram o gráfico (abre no Excel)']].forEach(function (f) {
        if (f[0] === 'csv' && !r.csv) return;
        var b = h('button', { type: 'button', class: 'ft-btn', text: f[1], title: f[2] });
        b.addEventListener('click', function () { gfBaixar(r, f[0], b); });
        linha.appendChild(b);
      });
    }
    if (tipo) linha.appendChild(h('button', { type: 'button', class: 'ft-btn', text: 'Redesenhar com os ajustes atuais', on: { click: function () { gfTipo(tipo); } } }));
    u.prev.appendChild(linha);
    try { u.prev.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) { /* segue */ }
  }

  function gfTipo(t) {
    var u = gf.ui, a = u.a.value.trim(), b = u.b.value.trim(), c = u.cc.value.trim();
    var o = gfAjustes();
    if (o.erros.length) { u.estado.textContent = o.erros.join('\n'); u.estado.className = 'ft-estado erro'; try { u.aj.open = true; } catch (e) { /* segue */ } return; }
    var s = gfEstado(t, a, b, c, o, gf.perfil, gfTemTabela());
    if (!s.ok) { u.estado.textContent = t.r + ': ' + s.motivo + '.'; u.estado.className = 'ft-estado erro'; return; }
    var r = gfPedido(t, a, b, c, o, gf.perfil), titulo = u.titulo.value.trim().replace(/["“”]/g, '');
    if (titulo) r.pedido += ' com título "' + titulo + '"';
    gfPrever(r.pedido, r, t);
  }

  function gfEnviarConversa() {
    var c = C(); if (!c || !gf.ult) return;
    if (c.ocupado()) { gf.ui.estado.textContent = 'O Paulus ainda está respondendo. Espere terminar ou aperte Esc.'; gf.ui.estado.className = 'ft-estado erro'; return; }
    fecharDialogo(gf.m.dlg); gf.ui.estado.textContent = '';
    c.enviar(gf.ult.pedido);
  }

  function gfEnviar(pedido) {
    var c = C(); if (!c) { aviso('Entre no Paulus e tente de novo.'); return; }
    if (c.ocupado()) { gf.ui.estado.textContent = 'O Paulus ainda está respondendo. Espere terminar ou aperte Esc.'; gf.ui.estado.className = 'ft-estado erro'; return; }
    if (!gfTemTabela()) { gf.ui.estado.textContent = 'Escolha a tabela primeiro.'; gf.ui.estado.className = 'ft-estado erro'; return; }
    fecharDialogo(gf.m.dlg); gf.ui.estado.textContent = '';
    c.enviar(pedido.replace(/\?$/, '') + gfSufixoAba() + (/\?$/.test(pedido) ? '?' : ''));
  }

  function abrirGraficos(arquivos) {
    if (!C()) { aviso('O console do Paulus não carregou. Abra o site publicado ou rode "npm run build" e use a pasta dist/.'); return; }
    gfMontar();
    var tabs = (arquivos || []).filter(ehTabela), c = C();
    if (tabs.length && c) c.adicionar(tabs.slice(0, 1));
    gf.ui.estado.textContent = ''; gf.ui.estado.className = 'ft-estado';
    gfAtualizarTabela();
    abrirDialogo(gf.m.dlg);
    setTimeout(function () { try { gf.m.corpo.scrollTop = 0; } catch (e) { /* segue */ } }, 0);
  }

  /* ================================================================= LIGAÇÕES */
  function ligar() {
    var bp = document.getElementById('pd'), bg = document.getElementById('gf');
    if (bp) bp.addEventListener('click', function () { abrirPdf(); });
    if (bg) bg.addEventListener('click', function () { abrirGraficos(); });
    var p = P();
    if (p && p.registrarAcao) {
      try {
        p.registrarAcao({ id: 'painel-central-pdf', titulo: 'Central de PDF', rotulos: ['central de pdf', 'ferramentas de pdf', 'editar pdf', 'mexer em pdf', 'painel de pdf'], executar: function () { abrirPdf(); } });
        p.registrarAcao({ id: 'painel-graficos', titulo: 'Gráficos', rotulos: ['painel de graficos', 'painel de gráficos', 'central de graficos', 'central de gráficos', 'abrir graficos', 'abrir gráficos', 'gerar grafico', 'gerar gráfico'], executar: function () { abrirGraficos(); } });
      } catch (e) { /* o botão continua valendo */ }
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ligar); else ligar();

  window.PaulusFerramentas = {
    abrirPdf: abrirPdf, abrirGraficos: abrirGraficos,
    // pedido de abrir a tela, escrito no chat: "central de pdf" / "painel de gráficos"
    ehPedidoGraficos: function (t) { return /^(?:(?:por favor|paulus|abrir|abra|abre|ver|mostrar|mostre|quero|usar|use)\s+)*(?:o\s+|a\s+)?(?:painel|central|tela|menu|ferramentas?)\s+(?:de\s+)?gr[aá]ficos?(?:\s+(?:aqui|agora|por favor))?$/i.test(String(t || '').trim()); },
    _teste: { gfColunas: gfColunas, gfPerfil: gfPerfil, gfEstado: gfEstado, gfPedido: gfPedido, gfDescrever: gfDescrever, gfRenderizar: gfRenderizar, TIPOS: TIPOS, GRUPOS_G: GRUPOS_G, norm: norm, nomesUnicos: nomesUnicos, gfBaixar: gfBaixar, nomeGrafico: nomeGrafico, svgParaPng: svgParaPng }
  };
})();

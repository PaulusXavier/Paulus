/* Paulus — botões do cabeçalho "Central de PDF" (#pd) e "Gráficos" (#gf).
 *
 * Só monta a tela e chama o que o Paulus já faz no aparelho:
 *   - PDF: Paulus.pdf.centralLocal (catálogo de ferramentas, sugestões, executar). O PDF não sai do aparelho.
 *   - Gráficos: manda o pedido completo ao console (window.PaulusConsole.enviar), que desenha no aparelho, sem IA e sem rede.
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
  function ehWord(f) { return !!f && (/\.(docx?|docm|dotx?)$/i.test(f.name || '') || /wordprocessingml|msword/i.test(f.type || '')); }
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

    var entrada = h('input', { type: 'file', multiple: true, accept: '.pdf,application/pdf,image/*,.docx,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document', hidden: true, 'aria-label': 'Escolher PDF, fotos ou Word' });
    entrada.addEventListener('change', function () { var l = Array.prototype.slice.call(entrada.files || []); entrada.value = ''; pdfAdicionar(l); });
    ligarSoltar(pdf.m.dlg, pdfAdicionar);
    u.lista = h('div', { class: 'ft-arq' });
    u.info = h('p', { class: 'ft-info' });
    u.chat = h('button', { type: 'button', class: 'ft-btn peq', text: 'Usar os anexos da conversa', on: { click: function () {
      u.estado.textContent = ''; u.estado.className = 'ft-estado';
      var cc = C(); var an = cc ? cc.anexos().filter(function (f) { return ehPdf(f) || ehImagem(f) || ehWord(f); }) : [];
      if (!an.length) { u.estado.textContent = 'Não há PDF, foto nem Word anexado na conversa.'; u.estado.className = 'ft-estado erro'; return; }
      pdfAdicionar(an.filter(function (f) { return pdf.arquivos.indexOf(f) < 0; }));
    } } });
    u.estado = h('p', { class: 'ft-estado', role: 'status', 'aria-live': 'polite' });
    c.appendChild(h('section', { class: 'ft-sec', 'aria-label': 'Arquivos' }, [
      h('h3', { text: 'Arquivos' }), u.lista,
      h('div', { class: 'ft-linha' }, [h('button', { type: 'button', class: 'ft-btn pri', text: 'Escolher PDF, fotos ou Word', on: { click: function () { entrada.click(); } } }), u.chat, h('button', { type: 'button', class: 'ft-btn peq', text: 'Limpar', on: { click: function () { pdf.arquivos = []; pdfFechaForm(); pdfAtualizarArquivos(); } } }), entrada]),
      u.info, u.estado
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
    var novos = (lista || []).filter(function (f) { return ehPdf(f) || ehImagem(f) || ehWord(f); });
    if (lista && lista.length && !novos.length) { aviso('Só PDF, fotos e Word (.docx) entram na Central de PDF.'); return; }
    if (lista && novos.length < lista.length) aviso('Ignorei ' + (lista.length - novos.length) + ' arquivo(s) que não são PDF, foto nem Word.');
    if (!novos.length) return;
    var soma = pdf.arquivos.concat(novos);
    if (soma.length > 20) aviso('A Central de PDF leva até 20 arquivos por vez: deixei ' + (soma.length - 20) + ' de fora.');
    pdf.arquivos = soma.slice(0, 20);
    pdfAtualizarArquivos();
  }

  function pdfAtualizarArquivos() {
    var u = pdf.ui; u.lista.textContent = '';
    // a tela de preencher lê os campos do arquivo: se o arquivo mudou, ela precisa ser refeita
    var fer = pdf.id && pdfApi() ? pdfApi().ferramenta(pdf.id) : null;
    if (fer && (fer.dinamico || (fer.campos || []).some(function (c) { return c.tipo === 'paginas'; }))) pdfFechaForm();
    if (!pdf.arquivos.length) u.lista.appendChild(h('p', { class: 'ft-vazio', text: 'Nenhum arquivo ainda. Escolha ou arraste um PDF, um Word (.docx) ou várias fotos (para virar PDF).' }));
    pdf.arquivos.forEach(function (f, i) {
      var varios = pdf.arquivos.length > 1;
      u.lista.appendChild(h('div', { class: 'ft-chip' }, [h('span', { text: (varios ? (i + 1) + '. ' : '') + f.name + ' · ' + fmtBytes(f.size || 0), title: f.name }),
        varios ? h('button', { type: 'button', text: '↑', disabled: i === 0, title: 'Mover para antes', 'aria-label': 'Mover ' + f.name + ' para antes', on: { click: function () { pdfMoverArquivo(i, -1); } } }) : null,
        varios ? h('button', { type: 'button', text: '↓', disabled: i === pdf.arquivos.length - 1, title: 'Mover para depois', 'aria-label': 'Mover ' + f.name + ' para depois', on: { click: function () { pdfMoverArquivo(i, 1); } } }) : null,
        h('button', { type: 'button', text: '✕', 'aria-label': 'Tirar ' + f.name, on: { click: function () { pdf.arquivos.splice(i, 1); pdfAtualizarArquivos(); } } })]));
    });
    if (pdf.arquivos.length > 2) u.lista.appendChild(h('button', { type: 'button', class: 'ft-btn peq', text: 'Ordenar pelo nome', on: { click: function () {
      pdf.arquivos.sort(function (a, b) { return a.name.localeCompare(b.name, 'pt-BR', { numeric: true }); }); pdfAtualizarArquivos();
    } } }));
    u.info.textContent = ''; u.sug.textContent = ''; u.sugSec.hidden = true; pdf.info = null;
    var api = pdfApi(), tk = ++pdf.token; if (!api || !pdf.arquivos.length) return;
    u.info.textContent = 'Lendo o arquivo…';
    api.info(pdf.arquivos).then(function (info) {
      if (tk !== pdf.token) return;
      pdf.info = info; var partes = [];
      if (info.nPdfs) partes.push(info.nPdfs + (info.nPdfs === 1 ? ' PDF' : ' PDFs'));
      if (info.nWords) partes.push(info.nWords + (info.nWords === 1 ? ' arquivo Word' : ' arquivos Word'));
      if (info.paginas) partes.push(info.paginas + (info.paginas === 1 ? ' página (1º PDF)' : ' páginas (1º PDF)'));
      if (info.nPdfs && info.paginas && info.comTexto === 0) partes.push('sem texto selecionável (parece escaneado)');
      if (info.campos) partes.push(info.campos + ' campo(s) de formulário');
      if (info.protegido) partes.push('pede senha para abrir');
      if (info.danificado) partes.push('não abriu no leitor (parece danificado)');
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
    var f = norm(filtro);
    var favoritas = pdfLista(CHAVE_PDF_FAV);
    function caixa(itens) {
      var box = h('div', { class: 'ft-ferr' });
      itens.forEach(function (t) {
        var fav = favoritas.indexOf(t.id) !== -1;
        box.appendChild(h('div', { class: 'ft-item' }, [
          h('button', { type: 'button', 'data-id': t.id, on: { click: function () { pdfEscolher(t.id); } } }, [t.rotulo, h('small', { text: t.descricao })]),
          h('button', { type: 'button', class: 'ft-fav', text: fav ? '★' : '☆', title: fav ? 'Tirar das favoritas' : 'Marcar como favorita', 'aria-label': (fav ? 'Tirar das favoritas: ' : 'Marcar como favorita: ') + t.rotulo, 'aria-pressed': fav ? 'true' : 'false', on: { click: function () {
            var l = pdfLista(CHAVE_PDF_FAV).filter(function (x) { return x !== t.id; });
            if (!fav) l.unshift(t.id);
            pdfGuardar(CHAVE_PDF_FAV, l.slice(0, 12)); pdfDesenharFerramentas(u.busca.value);
          } } })
        ]));
      });
      return box;
    }
    function grupo(rotulo, itens, aberto) {
      u.grupos.appendChild(h('details', { class: 'ft-grupo', open: aberto }, [h('summary', {}, [rotulo, h('small', { text: itens.length + (itens.length === 1 ? ' ferramenta' : ' ferramentas') })]), caixa(itens)]));
    }
    function porIds(ids) { return ids.map(function (id) { return api.ferramenta(id); }).filter(Boolean); }
    if (f) {
      var achadas = porIds(api.buscar(filtro));
      if (achadas.length) grupo('Resultado da busca', achadas, true);
      else u.grupos.appendChild(h('p', { class: 'ft-vazio', text: 'Nenhuma ferramenta com esse nome. Tente "unir", "página", "senha" ou "texto".' }));
      return;
    }
    var favs = porIds(favoritas), recentes = porIds(pdfLista(CHAVE_PDF_REC).filter(function (id) { return favoritas.indexOf(id) === -1; }));
    if (favs.length) grupo('★ Favoritas', favs, true);
    if (recentes.length) grupo('Usadas há pouco', recentes, !favs.length);
    api.grupos.forEach(function (g) {
      var itens = api.ferramentas.filter(function (t) { return t.grupo === g.id; });
      if (itens.length) grupo(g.rotulo, itens, g.id === 'organizar' && !favs.length && !recentes.length);
    });
  }

  // Favoritas e usadas há pouco: só os códigos das ferramentas, só neste aparelho (nunca nome de arquivo).
  var CHAVE_PDF_FAV = 'paulus_pdf_favoritas_v1', CHAVE_PDF_REC = 'paulus_pdf_recentes_v1';
  function pdfLista(chave) { try { var v = JSON.parse(window.localStorage.getItem(chave) || '[]'); return Array.isArray(v) ? v.filter(function (x) { return typeof x === 'string'; }) : []; } catch (e) { return []; } }
  function pdfGuardar(chave, l) { try { window.localStorage.setItem(chave, JSON.stringify(l)); } catch (e) { /* sem armazenamento: vale só agora */ } }
  function pdfMoverArquivo(i, passo) {
    var j = i + passo; if (j < 0 || j >= pdf.arquivos.length) return;
    var f = pdf.arquivos[i]; pdf.arquivos[i] = pdf.arquivos[j]; pdf.arquivos[j] = f;
    pdfAtualizarArquivos();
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
    var img = h('img', { alt: 'Página para tarjar', draggable: 'false' }), camada = h('div', { class: 'ft-tj-camada', tabindex: '0', role: 'group', 'aria-label': 'Área de tarja da página. Use as setas para mover o retângulo, Shift com as setas para mudar o tamanho, Enter para tarjar, Esc para cancelar, Delete para desfazer a última.' }), cursor = null, cursorEl = null;
    var palco = h('div', { class: 'ft-tj', hidden: true }, [img, camada]);
    var caixa = h('div', { class: 'ft-formcampos' }, [
      h('p', { class: 'ft-desc', text: 'Para tarjar CPF, telefone ou palavras sem desenhar, use "Tarjar dados".' }),
      h('p', { class: 'ft-desc', text: 'Sem mouse nem dedo: toque na página (ou use Tab até ela) e use as setas para mover o retângulo, Shift com as setas para mudar o tamanho, Enter para tarjar, Esc para cancelar. Ctrl aumenta o passo.' }),
      h('div', { class: 'ft-linha' }, [ant, seletor, prox]), palco, h('div', { class: 'ft-linha' }, [desfazer, limpar]), estado
    ]);
    function lista() { return areas[atual] || (areas[atual] = []); }
    function contar() { var n = 0, p = 0; Object.keys(areas).forEach(function (k) { if (areas[k].length) { n += areas[k].length; p++; } }); return [n, p]; }
    function pintar() {
      camada.textContent = ''; cursorEl = null;
      lista().forEach(function (a) { var d = h('div', { class: 'ft-tj-a' }); d.style.cssText = 'left:' + a.x * 100 + '%;top:' + a.y * 100 + '%;width:' + a.w * 100 + '%;height:' + a.h * 100 + '%'; camada.appendChild(d); });
      if (cursor) { cursorEl = h('div', { class: 'ft-tj-a novo' }); cursorEl.style.cssText = 'left:' + cursor.x * 100 + '%;top:' + cursor.y * 100 + '%;width:' + cursor.w * 100 + '%;height:' + cursor.h * 100 + '%'; camada.appendChild(cursorEl); }
      var c = contar(); estado.textContent = 'Página ' + (atual + 1) + ' de ' + total + ' · ' + (c[0] ? c[0] + ' área(s) em ' + c[1] + ' página(s)' : 'nenhuma área ainda');
    }
    function ir(i) {
      if (!leitor || i < 0 || i >= total) return;
      atual = i; cursor = null; seletor.value = String(i); palco.hidden = false; estado.textContent = 'Abrindo a página ' + (i + 1) + '…';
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
      try { camada.focus({ preventScroll: true }); } catch (x2) { /* segue */ }
      var p = ponto(e); rascunho = { x0: p.x, y0: p.y, el: h('div', { class: 'ft-tj-a novo' }) }; camada.appendChild(rascunho.el);
    });
    camada.addEventListener('pointermove', function (e) {
      if (!rascunho) return; var p = ponto(e), x = Math.min(rascunho.x0, p.x), y = Math.min(rascunho.y0, p.y), w = Math.abs(p.x - rascunho.x0), hh = Math.abs(p.y - rascunho.y0);
      rascunho.el.style.cssText = 'left:' + x * 100 + '%;top:' + y * 100 + '%;width:' + w * 100 + '%;height:' + hh * 100 + '%'; rascunho.a = { x: x, y: y, w: w, h: hh };
    });
    function soltar() { if (!rascunho) return; var a = rascunho.a; rascunho = null; if (a && a.w >= 0.01 && a.h >= 0.005) lista().push({ pagina: atual + 1, x: a.x, y: a.y, w: a.w, h: a.h }); pintar(); }
    camada.addEventListener('pointerup', soltar); camada.addEventListener('pointercancel', soltar);
    camada.addEventListener('keydown', function (e) {
      var f = api && api.tarjaTecla; if (!f || !leitor || e.altKey) return;
      var r = f(cursor, e.key, { shift: e.shiftKey, ctrl: e.ctrlKey, meta: e.metaKey }); if (!r) return;
      e.preventDefault();
      if (r.acao === 'desfazer') { if (lista().length) { lista().pop(); pintar(); estado.textContent = 'Última área desfeita. ' + estado.textContent; } return; }
      if (r.acao === 'confirmar') { lista().push({ pagina: atual + 1, x: r.cx.x, y: r.cx.y, w: r.cx.w, h: r.cx.h }); cursor = null; pintar(); estado.textContent = 'Área marcada. ' + estado.textContent; return; }
      cursor = r.cx; pintar();
      if (cursor) estado.textContent = 'Retângulo a ' + Math.round(cursor.x * 100) + '% da esquerda e ' + Math.round(cursor.y * 100) + '% do topo, ' + Math.round(cursor.w * 100) + '% de largura e ' + Math.round(cursor.h * 100) + '% de altura. Enter tarja.';
    });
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
    var senhaZip = null;
    if (t.via === 'zip-senha') {
      senhaZip = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: '64' });
      campos.appendChild(h('label', { class: 'ft-campo' }, [h('span', { text: 'Senha do ZIP' }), senhaZip, h('small', { text: 'Anote antes de sair desta tela: a senha não fica guardada.' })]));
      campos.appendChild(h('div', { class: 'ft-linha' }, [h('button', { type: 'button', class: 'ft-btn peq', text: 'Gerar senha', on: { click: function () {
        if (window.PaulusZip) senhaZip.value = window.PaulusZip.gerarSenha(); else aviso('O gerador de ZIP ainda não carregou. Tente de novo em um instante.');
      } } })]));
    }
    var estado = h('p', { class: 'ft-estado', role: 'status', 'aria-live': 'polite' });
    var barra = h('progress', { class: 'ft-progresso', max: '100', value: '0', hidden: true, 'aria-label': 'Andamento' });
    var res = h('div');
    var ir = h('button', { type: 'submit', class: 'ft-btn pri', text: (t.via === 'senha' || t.via === 'senha-abrir') ? 'Continuar' : 'Executar' });
    var form = h('form', { novalidate: true }, [
      h('h3', { text: t.rotulo }), h('p', { class: 'ft-desc', text: t.descricao }), campos,
      h('div', { class: 'ft-linha' }, [ir, h('button', { type: 'button', class: 'ft-btn', text: 'Escolher outra', on: { click: function () { pdfFechaForm(); u.busca.focus(); } } })]),
      estado, barra, res
    ]);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!pdf.arquivos.length && t.precisa !== 'nenhum') { estado.textContent = t.id === 'fotos' ? 'Escolha as fotos primeiro.' : t.via === 'zip-senha' ? 'Escolha os arquivos primeiro.' : 'Escolha o PDF primeiro.'; estado.className = 'ft-estado erro'; return; }
      if (senhaZip) { pdfZipSenha(senhaZip.value, pdf.arquivos.slice(), ir, estado); return; }
      var valores = {}; Object.keys(leitores).forEach(function (k) { valores[k] = leitores[k](); });
      ir.disabled = true; estado.textContent = 'Trabalhando neste aparelho…'; estado.className = 'ft-estado'; res.textContent = ''; barra.hidden = true; barra.value = 0;
      var arq = pdf.arquivos.slice();
      pdfGuardar(CHAVE_PDF_REC, [id].concat(pdfLista(CHAVE_PDF_REC).filter(function (x) { return x !== id; })).slice(0, 4));
      // Andamento: o motor avisa (texto, feito, total); com total, a barra mostra quantas tentativas já foram.
      var andamento = function (texto, feito, total) {
        if (texto) estado.textContent = String(texto);
        if (Number(total) > 0) { barra.hidden = false; barra.max = Number(total); barra.value = Math.min(Number(feito) || 0, Number(total)); }
      };
      api.executar(id, valores, arq, pdf.info, andamento).then(function (r) { barra.hidden = true; pdfResultado(t, r, arq, estado, res); }, function () {
        barra.hidden = true; estado.textContent = 'Não consegui fazer isso neste aparelho. O arquivo original não foi alterado.'; estado.className = 'ft-estado erro';
      }).then(function () { ir.disabled = false; });
    });
    u.formSec.appendChild(form);
    try { u.formSec.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { /* segue */ }
    var primeiro = form.querySelector('input[type=text],select,textarea'); if (primeiro) { try { primeiro.focus({ preventScroll: true }); } catch (e2) { /* segue */ } } else ir.focus();
  }

  // ZIP com senha: tudo neste aparelho; a senha não vai para a conversa.
  function pdfZipSenha(senha, arq, botao, estado) {
    var z = window.PaulusZip;
    function falha(t) { estado.textContent = t; estado.className = 'ft-estado erro'; botao.disabled = false; }
    if (!z) return falha('O gerador de ZIP ainda não carregou. Recarregue o Paulus.');
    if (senha.length < z.minimo) return falha('Digite uma senha com ' + z.minimo + ' caracteres ou mais, ou toque em "Gerar senha".');
    botao.disabled = true; estado.textContent = 'Criando o ZIP neste aparelho…'; estado.className = 'ft-estado';
    Promise.all(arq.map(function (a) { return a.arrayBuffer(); })).then(function (dados) {
      var nomes = nomesUnicos(arq.map(function (a) { return { nome: a.name }; }));
      return z.criar(dados.map(function (b, i) { return { nome: nomes[i], bytes: b }; }), senha);
    }).then(function (blob) {
      var d = new Date(), dd = ('0' + d.getDate()).slice(-2) + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + d.getFullYear();
      baixarBlob(blob, 'Arquivos com senha - ' + dd + '.zip');
      estado.textContent = 'ZIP com senha baixado (' + arq.length + ' arquivo(s)).'; estado.className = 'ft-estado ok'; botao.disabled = false;
    }, function () { falha('Não consegui criar o ZIP neste aparelho. Os arquivos originais não foram alterados.'); });
  }

  function irParaConversa() { fecharDialogo(pdf.m.dlg); if (pdf.aoVerConversa) { pdf.aoVerConversa(); pdf.aoVerConversa = null; } }
  function pdfResultado(t, r, arq, estado, res) {
    var c = C(), p = P();
    if (!r) { estado.textContent = 'Sem resposta.'; estado.className = 'ft-estado erro'; return; }
    if (r.erro) { estado.textContent = r.erro; estado.className = 'ft-estado erro'; return; }
    if (!c) { estado.textContent = 'A conversa ainda não abriu. Entre no Paulus e tente de novo.'; estado.className = 'ft-estado erro'; return; }
    if (r.senha) {
      c.resultado('Central de PDF: ' + t.rotulo, { tipo: 'pdf', ok: true, texto: 'Para proteger com senha (AES-256), digite a senha no campo abaixo. Ela fica só neste aparelho e não aparece na conversa.', arquivos: [], requerSenha: true, precisaArquivo: false, campos: [], naoSuporta: [], avisos: [], fontes: [], pergunta: '', docs: [] }, arq);
      irParaConversa(); return;
    }
    if (r.senhaAbrir) {
      c.resultado('Central de PDF: ' + t.rotulo, { tipo: 'pdf', ok: true, texto: 'Para remover a senha, digite a senha de abrir no campo abaixo. Ela fica só neste aparelho e não aparece na conversa. Não adivinho nem quebro senha; deixe em branco se o PDF abre sem senha.', arquivos: [], requerSenhaAbrir: true, precisaArquivo: false, campos: [], naoSuporta: [], avisos: [], fontes: [], pergunta: '', docs: [] }, arq);
      irParaConversa(); return;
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
    var pdfs = feitos.filter(function (a) { return /pdf|wordprocessingml/i.test(a.tipo || '') || /\.(pdf|docx)$/i.test(a.nome || ''); });
    if (pdfs.length) {
      linha.appendChild(h('button', { type: 'button', class: 'ft-btn peq pri', text: pdfs.length > 1 ? 'Usar estes ' + pdfs.length + ' arquivos no próximo passo' : (/docx/i.test(pdfs[0].nome || '') ? 'Usar este Word no próximo passo' : 'Usar este PDF no próximo passo'), on: { click: function () {
        pdf.arquivos = pdfs.map(function (a) { try { return new File([a.bytes], a.nome, { type: a.tipo || (/\.docx$/i.test(a.nome || '') ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/pdf') }); } catch (e) { return null; } }).filter(Boolean);
        pdfFechaForm(); pdfAtualizarArquivos();
        pdf.ui.estado.textContent = 'Resultado carregado como arquivo atual. Escolha a próxima ferramenta.'; pdf.ui.estado.className = 'ft-estado ok';
        try { pdf.m.corpo.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { pdf.m.corpo.scrollTop = 0; }
      } } }));
    }
    linha.appendChild(h('button', { type: 'button', class: 'ft-btn peq', text: 'Ver na conversa', on: { click: function () { irParaConversa(); } } }));
    var soPdf = feitos.filter(function (a) { return /\.pdf$/i.test(a.nome || ''); });
    if (soPdf.length === 1 && window.PaulusLeitor) linha.appendChild(h('button', { type: 'button', class: 'ft-btn peq', text: 'Abrir no leitor', on: { click: function () {
      fecharDialogo(pdf.m.dlg); window.PaulusLeitor.importar([new File([soPdf[0].bytes], soPdf[0].nome, { type: 'application/pdf' })]);
    } } }));
    box.appendChild(linha); res.appendChild(box);
  }

  // opcoes (usadas pelo leitor): ferramenta já escolhida e o que fazer ao voltar para a conversa
  function abrirPdf(arquivos, opcoes) {
    pdf.aoVerConversa = (opcoes && opcoes.aoVerConversa) || null;
    if (!pdfApi()) {
      aviso(P() ? 'O editor de PDF ainda não carregou. Aguarde um instante.'
        : 'O Paulus não carregou (falta o arquivo paulus.v1.js). Abra o site publicado ou rode "npm run build" e use a pasta dist/.');
      return;
    }
    pdfMontar();
    var novos = (arquivos || []).filter(function (f) { return ehPdf(f) || ehImagem(f) || ehWord(f); });
    if (novos.length) pdf.arquivos = novos.slice(0, 20);
    else if (!pdf.arquivos.length) {
      var cc = C(); var an = cc ? cc.anexos().filter(function (f) { return ehPdf(f) || ehImagem(f) || ehWord(f); }) : [];
      if (an.length) pdf.arquivos = an.slice(0, 20);
    }
    pdfAtualizarArquivos();
    abrirDialogo(pdf.m.dlg);
    if (opcoes && opcoes.ferramenta) { pdfEscolher(opcoes.ferramenta); return; }
    setTimeout(function () { try { pdf.m.corpo.scrollTop = 0; } catch (e) { /* segue */ } }, 0);
  }

  /* ================================================================= GRÁFICOS */
  // Cada tipo vira um pedido completo, já testado nos gráficos locais (shared/grafico*.mjs + grafico-cadeia.mjs).
  // r = rótulo; d = ajuda; g = grupo (índice em GRUPOS_G); min = quantas colunas precisa; f(a, b, o) devolve a frase (o.meta = meta opcional).
  var GRUPOS_G = ['Comparar valores', 'Partes de um todo', 'Distribuição de números', 'Relação entre números', 'Tempo e acompanhamento', 'Estilo SPSS (checar pressupostos)'];
  function meta(o) { return o && o.meta != null && String(o.meta).trim() !== '' ? ' com meta ' + String(o.meta).trim().replace(/[^\d.,-]/g, '') : ''; }
  var TIPOS = [
    // 0 — comparar valores
    { g: 0, r: 'Barras', d: '1 coluna (2: empilhadas)', min: 1, f: function (a, b) { return b ? 'colunas empilhadas de ' + a + ' por ' + b : 'gráfico de barras de ' + a; } },
    { g: 0, r: 'Colunas agrupadas', d: 'A e B categorias', min: 2, f: function (a, b) { return 'colunas agrupadas de ' + a + ' por ' + b; } },
    { g: 0, r: 'Colunas 100%', d: 'A e B categorias (% da linha)', min: 2, f: function (a, b) { return 'colunas empilhadas com percentual da linha de ' + a + ' por ' + b; } },
    { g: 0, r: 'Média por grupo', d: 'A = número, B = grupo', min: 2, f: function (a, b) { return 'barras de média de ' + a + ' por ' + b; } },
    { g: 0, r: 'Soma por grupo', d: 'A = valor, B = grupo', min: 2, f: function (a, b) { return 'barras de soma de ' + a + ' por ' + b; } },
    { g: 0, r: 'Barras divergentes', d: 'A = número, B = grupo (acima/abaixo da média)', min: 2, f: function (a, b) { return 'barras divergentes de média de ' + a + ' por ' + b; } },
    { g: 0, r: 'Pareto', d: '1 coluna de categorias', min: 1, f: function (a) { return 'pareto de ' + a; } },
    { g: 0, r: 'Pirulito', d: '1 coluna de categorias', min: 1, f: function (a) { return 'pirulito de contagem por ' + a; } },
    { g: 0, r: 'Cascata', d: 'A = valor, B = grupo', min: 2, f: function (a, b) { return 'cascata de soma de ' + a + ' por ' + b; } },
    { g: 0, r: 'Radar', d: 'A = número, B = grupo', min: 2, f: function (a, b) { return 'radar de média de ' + a + ' por ' + b; } },
    { g: 0, r: 'Bala (meta por grupo)', d: 'A = número, B = grupo + meta', min: 2, f: function (a, b, o) { return 'gráfico de bala de média de ' + a + ' por ' + b + meta(o); } },
    { g: 0, r: 'Barras + linha (2 eixos)', d: 'A e B numéricas, por mês', min: 2, f: function (a, b) { return 'barras e linha de soma de ' + a + ' e média de ' + b + ' por mês'; } },
    { g: 0, r: 'Medidor', d: 'média de A (ou contagem) + meta', min: 0, f: function (a, b, o) { return a ? 'medidor da média de ' + a + meta(o) : 'medidor de contagem de registros' + meta(o); } },
    // 1 — partes de um todo
    { g: 1, r: 'Pizza', d: '1 coluna de categorias', min: 1, f: function (a) { return 'pizza de ' + a; } },
    { g: 1, r: 'Rosca', d: '1 coluna de categorias', min: 1, f: function (a) { return 'rosca de ' + a; } },
    { g: 1, r: 'Waffle', d: '1 coluna de categorias', min: 1, f: function (a) { return 'waffle de ' + a; } },
    { g: 1, r: 'Mapa de Boa Vista (bairros)', d: '1 coluna de bairros (contorno real; mais escuro = mais)', min: 1, f: function (a) { return 'mapa de Boa Vista de contagem por ' + a; } },
    { g: 1, r: 'Mapa 3D de Boa Vista (bairros)', d: '1 coluna de bairros (prismas: altura e cor = quantidade)', min: 1, f: function (a) { return 'mapa de Boa Vista em 3D de contagem por ' + a; } },
    { g: 1, r: 'Mapa de Roraima (municípios)', d: '1 coluna de municípios (15 contornos; mais escuro = mais)', min: 1, f: function (a) { return 'mapa de Roraima de contagem por ' + a; } },
    { g: 1, r: 'Mapa em blocos (bairros ou zonas)', d: '1 coluna de bairros ou zonas, sem contorno (blocos iguais)', min: 1, f: function (a) { return 'mapa em blocos de contagem por ' + a; } },
    { g: 1, r: 'Treemap', d: '1 coluna de categorias', min: 1, f: function (a) { return 'treemap de contagem por ' + a; } },
    { g: 1, r: 'Funil', d: '1 coluna (etapas)', min: 1, f: function (a) { return 'funil de contagem por ' + a; } },
    { g: 1, r: 'Rosa polar', d: '1 coluna de categorias', min: 1, f: function (a) { return 'rosa polar de contagem por ' + a; } },
    { g: 1, r: 'Mosaico', d: 'A e B categorias', min: 2, f: function (a, b) { return 'mosaico de ' + a + ' por ' + b; } },
    { g: 1, r: 'Sankey', d: 'A → B (fluxo entre categorias)', min: 2, f: function (a, b) { return 'sankey de ' + a + ' para ' + b; } },
    { g: 1, r: 'Mapa de calor', d: 'A e B categorias', min: 2, f: function (a, b) { return 'mapa de calor de ' + a + ' por ' + b; } },
    { g: 1, r: 'Likert', d: '1 coluna de notas (escala)', min: 1, f: function (a) { return 'likert de ' + a; } },
    { g: 1, r: 'Nuvem de palavras', d: '1 coluna de texto', min: 1, f: function (a) { return 'nuvem de palavras de ' + a; } },
    // 2 — distribuição de números
    { g: 2, r: 'Histograma', d: '1 coluna numérica', min: 1, f: function (a) { return 'histograma de ' + a; } },
    { g: 2, r: 'Histograma com curva normal', d: '1 coluna numérica', min: 1, f: function (a) { return 'histograma de ' + a + ' com curva normal'; } },
    { g: 2, r: 'Densidade', d: '1 coluna numérica (2: por grupo)', min: 1, f: function (a, b) { return 'densidade de ' + a + (b ? ' por ' + b : ''); } },
    { g: 2, r: 'Distribuição acumulada', d: '1 coluna numérica', min: 1, f: function (a) { return 'distribuição acumulada de ' + a; } },
    { g: 2, r: 'QQ plot', d: '1 coluna numérica (normalidade)', min: 1, f: function (a) { return 'qq plot de ' + a; } },
    { g: 2, r: 'Boxplot', d: 'A = número, B = grupo', min: 2, f: function (a, b) { return 'boxplot de ' + a + ' por ' + b; } },
    { g: 2, r: 'Violino', d: 'A = número, B = grupo', min: 2, f: function (a, b) { return 'violino de ' + a + ' por ' + b; } },
    { g: 2, r: 'Tiras (strip plot)', d: 'A = número, B = grupo', min: 2, f: function (a, b) { return 'gráfico de tiras de ' + a + ' por ' + b; } },
    { g: 2, r: 'Média com IC 95%', d: 'A = número, B = grupo', min: 2, f: function (a, b) { return 'barras de erro de média de ' + a + ' por ' + b; } },
    { g: 2, r: 'Pirâmide', d: 'A = idade/número, B = 2 categorias', min: 2, f: function (a, b) { return 'pirâmide etária de ' + a + ' por ' + b + ' em faixas de 10'; } },
    // 3 — relação entre números
    { g: 3, r: 'Dispersão', d: 'A e B numéricas (com tendência)', min: 2, f: function (a, b) { return 'dispersão de ' + a + ' e ' + b + ' com tendência'; } },
    { g: 3, r: 'Bolhas', d: 'A e B numéricas', min: 2, f: function (a, b) { return 'bolhas de ' + a + ' e ' + b; } },
    { g: 3, r: 'Matriz de dispersão', d: 'sem coluna: todas as numéricas', min: 0, f: function () { return 'matriz de dispersão'; } },
    { g: 3, r: 'Correlação', d: 'sem coluna: todas as numéricas', min: 0, f: function () { return 'matriz de correlação'; } },
    { g: 3, r: 'Bland-Altman', d: 'A e B = dois métodos', min: 2, f: function (a, b) { return 'bland-altman de ' + a + ' e ' + b; } },
    { g: 3, r: 'Curva ROC', d: 'A = escore, B = 2 categorias', min: 2, f: function (a, b) { return 'curva ROC de ' + a + ' e ' + b; } },
    { g: 3, r: 'Scree plot', d: 'sem coluna: todas as numéricas', min: 0, f: function () { return 'scree plot'; } },
    { g: 3, r: 'Coordenadas paralelas', d: 'sem coluna: todas as numéricas', min: 0, f: function () { return 'coordenadas paralelas'; } },
    { g: 3, r: 'Antes e depois (haltere)', d: 'A = antes, B = depois', min: 2, f: function (a, b) { return 'haltere de ' + a + ' e ' + b; } },
    { g: 3, r: 'Antes e depois (slope)', d: 'A = antes, B = depois', min: 2, f: function (a, b) { return 'slope de ' + a + ' e ' + b; } },
    // 4 — tempo e acompanhamento
    { g: 4, r: 'Linhas no tempo', d: 'contagem por mês (A: por grupo)', min: 0, f: function (a) { return 'gráfico de linhas de contagem por mês' + (a ? ' e ' + a : ''); } },
    { g: 4, r: 'Área empilhada', d: '1 coluna de categorias, por mês', min: 1, f: function (a) { return 'área empilhada de contagem por mês e ' + a; } },
    { g: 4, r: 'Pequenos múltiplos', d: '1 coluna de grupos, por mês', min: 1, f: function (a) { return 'pequenos múltiplos de contagem por mês e ' + a; } },
    { g: 4, r: 'Ranking no tempo (bump)', d: '1 coluna de grupos, por mês', min: 1, f: function (a) { return 'ranking ao longo do tempo de contagem por mês e ' + a; } },
    { g: 4, r: 'Previsão', d: 'contagem por mês + projeção', min: 0, f: function () { return 'previsão de contagem por mês'; } },
    { g: 4, r: 'Média móvel', d: 'contagem por semana', min: 0, f: function () { return 'média móvel de contagem por semana'; } },
    { g: 4, r: 'Gráfico de controle', d: 'contagem por semana', min: 0, f: function () { return 'gráfico de controle de contagem por semana'; } },
    { g: 4, r: 'Degraus', d: 'contagem por mês', min: 0, f: function () { return 'gráfico em degraus de contagem por mês'; } },
    { g: 4, r: 'Calendário', d: 'atendimentos por dia', min: 0, f: function () { return 'calendário de atendimentos'; } },
    { g: 4, r: 'Cronograma (Gantt)', d: 'precisa de duas colunas de data', min: 0, f: function () { return 'gantt'; } },
    { g: 5, r: 'P-P plot', d: '1 coluna numérica (normalidade)', min: 1, f: function (a) { return 'pp plot de ' + a; } },
    { g: 5, r: 'Gráfico de perfil', d: 'A = número, B = fator no eixo X, C = fator das linhas (médias com IC 95%)', min: 2, f: function (a, b, o) { return 'gráfico de perfil de ' + a + ' por ' + b + (o && o.c ? ' e ' + o.c : ''); } },
    { g: 5, r: 'Dendrograma', d: 'sem coluna: todas as numéricas (casos agrupados, até 60)', min: 0, f: function () { return 'dendrograma'; } },
    { g: 5, r: 'Gráfico de componentes', d: 'sem coluna: todas as numéricas (cargas de CP1 × CP2)', min: 0, f: function () { return 'gráfico de componentes'; } },
    { g: 5, r: 'Curva de sobrevivência', d: 'A = tempo, B = evento (1 ou 0), C = grupos (opcional)', min: 2, f: function (a, b, o) { return 'curva de sobrevivência de ' + a + ' e ' + b + (o && o.c ? ' por ' + o.c : ''); } },
    { g: 5, r: 'Caule e folhas', d: '1 coluna numérica (B = grupos, opcional)', min: 1, f: function (a, b) { return 'caule e folhas de ' + a + (b ? ' por ' + b : ''); } },
    { g: 5, r: 'Casos influentes (Cook)', d: 'A = dependente, B = preditora (distância de Cook e alavancagem)', min: 2, f: function (a, b) { return 'distância de Cook da regressão de ' + a + ' em ' + b; } },
    { g: 5, r: 'Resíduos da regressão', d: 'A = dependente, B = preditora (ZRESID × ZPRED)', min: 2, f: function (a, b) { return 'resíduos da regressão de ' + a + ' em ' + b; } },
    { g: 5, r: 'Boxplot + normalidade', d: 'A = número, B = grupos (Shapiro-Wilk e Kolmogorov-Smirnov)', min: 1, f: function (a, b) { return 'boxplot com testes de normalidade de ' + a + (b ? ' por ' + b : ''); } },
    { g: 5, r: 'Reta com IC 95%', d: 'A = dependente, B = preditora (reta, IC da média e intervalo de predição)', min: 2, f: function (a, b) { return 'reta de regressão com IC de ' + a + ' em ' + b; } },
    { g: 5, r: 'Histograma dos resíduos', d: 'A = dependente, B = preditora (ZRESID com curva normal)', min: 2, f: function (a, b) { return 'histograma dos resíduos da regressão de ' + a + ' em ' + b; } },
    { g: 5, r: 'Q-Q destendenciado', d: '1 coluna numérica (B = grupos, opcional)', min: 1, f: function (a, b) { return 'qq destendenciado de ' + a + (b ? ' por ' + b : ''); } },
    { g: 5, r: 'Histogramas em painéis', d: 'A = número, B = grupos (um painel por grupo, com média, DP e N)', min: 1, f: function (a, b) { return 'histogramas em painéis de ' + a + (b ? ' por ' + b : ''); } }
  ];
  // "Linhas no tempo", "Área empilhada" e afins usam a coluna de data da tabela; a coluna A é só o grupo.

  var gf = { m: null, ui: {}, colunas: [], token: 0, perfil: null, doc: null, aviso: '', ultimo: null, urlPrevia: '', rel: [], nomeTabela: '', foco: null, hist: [], tipoAtual: null };

  // ---- aparência e privacidade (v0.80.0) ----
  // O motor já aplica a cláusula "com aparência (paleta=...; ordem=...)" e "ocultando grupos com menos de N casos" (shared/grafico-aparencia.mjs, tabela-agrupar.mjs);
  // o painel só monta a mesma frase, que também vale no chat. Valor vazio = não mexe.
  var APR_PALETAS_G = [['', 'Padrão'], ['daltonismo', 'Daltonismo (Okabe-Ito)'], ['suave', 'Suave'], ['frio', 'Tons frios'], ['quente', 'Tons quentes'], ['cinza', 'Escala de cinza'], ['executivo', 'Executivo'],
    ['vibrante', 'Vibrante'], ['pastel', 'Pastel'], ['oceano', 'Oceano'], ['floresta', 'Floresta'], ['por-do-sol', 'Pôr do sol'], ['divergente', 'Divergente (azul ↔ laranja)']];
  var APR_TEMAS_G = [['', 'Claro'], ['escuro', 'Escuro'], ['alto-contraste', 'Alto contraste']];
  var APR_TAM_G = [['', 'Padrão'], ['compacto', 'Compacto'], ['grande', 'Grande'], ['enorme', 'Enorme']];
  var APR_ORDEM_G = [['', 'Como o gráfico vem'], ['valor', 'Do maior para o menor'], ['valor-asc', 'Do menor para o maior'], ['az', 'De A a Z'], ['za', 'De Z a A'], ['original', 'Ordem da tabela']];
  var APR_ORIENT_G = [['', 'Automática'], ['horizontal', 'Barras deitadas'], ['vertical', 'Colunas em pé']];
  var APR_VALORES_G = [['', 'Como o gráfico vem'], ['sim', 'Mostrar valores'], ['nao', 'Esconder valores']];
  function gfAprNum(v) { var s = String(v == null ? '' : v).trim().replace(/[^\d.,-]/g, ''); return /\d/.test(s) ? s : ''; }
  // ap = { paleta, tema, tamanho, orientacao, ordem, valores ('sim'|'nao'), legenda (false = esconder), ymin, ymax } -> " com aparência (...)" ou ''
  function gfAprFrase(ap) {
    ap = ap || {}; var p = [];
    function ok(lista, v) { return lista.some(function (x) { return x[0] === v && v !== ''; }); }
    if (ok(APR_PALETAS_G, ap.paleta)) p.push('paleta=' + ap.paleta);
    if (ok(APR_ORIENT_G, ap.orientacao)) p.push('orientação=' + ap.orientacao);
    if (ok(APR_ORDEM_G, ap.ordem)) p.push('ordem=' + ap.ordem);
    if (ap.valores === 'sim' || ap.valores === 'nao') p.push('valores=' + (ap.valores === 'sim' ? 'sim' : 'não'));
    if (ap.legenda === false) p.push('legenda=não');
    var lo = gfAprNum(ap.ymin), hi = gfAprNum(ap.ymax);
    if (lo || hi) p.push('eixo=' + lo + ' a ' + hi);
    if (ok(APR_TAM_G, ap.tamanho)) p.push('tamanho=' + ap.tamanho);
    if (ok(APR_TEMAS_G, ap.tema)) p.push('tema=' + ap.tema);
    return p.length ? ' com aparência (' + p.join('; ') + ')' : '';
  }
  function gfOcultarFrase(n) { n = parseInt(n, 10); return n > 0 && n <= 999 ? ' ocultando grupos com menos de ' + n + ' casos' : ''; }
  // o que o motor aplicou e o que ficou de fora (r.aparencia), em uma frase para a linha de estado
  function gfAprAviso(r) {
    var a = r && r.aparencia; if (!a) return '';
    var t = [];
    if (a.aplicados && a.aplicados.length) t.push('Aparência aplicada: ' + a.aplicados.join(', ') + '.');
    if (a.ignorados && a.ignorados.length) t.push('Não se aplica a este gráfico e ficou de fora: ' + a.ignorados.join(', ') + '.');
    var pr = r.grafico && r.grafico.protegido;
    if (pr && pr.ocultos) t.push(pr.ocultos + (pr.ocultos === 1 ? ' grupo ficou' : ' grupos ficaram') + ' de fora por ter menos de ' + pr.min + ' casos.');
    return t.join(' ');
  }

  // ---- receitas salvas (v0.80.0): o que está montado no painel (tipo, colunas, ajustes, aparência) com um nome, para repetir todo mês. Só neste aparelho; guarda nome de coluna, nunca dado. ----
  var CHAVE_RECEITAS = 'paulus_graf_receitas_v1', RECEITAS_MAX = 20;
  var CAMPOS_RECEITA = ['a', 'b', 'c', 'titulo', 'meta', 'filtro', 'topn', 'topdir', 'faixa', 'per', 'met', 'pct', 'ocultar', 'apPaleta', 'apTema', 'apTamanho', 'apOrient', 'apOrdem', 'apValores', 'apLegenda', 'apMin', 'apMax'];
  function gfReceitaLimpar(r) {   // pura: aceita só o formato conhecido; texto curto, tipo existente
    if (!r || typeof r !== 'object') return null;
    var nome = String(r.nome == null ? '' : r.nome).replace(/\s+/g, ' ').trim().slice(0, 60); if (!nome) return null;
    var tipo = typeof r.tipo === 'string' && TIPOS.some(function (t) { return t.r === r.tipo; }) ? r.tipo : '';
    var pedido = typeof r.pedido === 'string' ? r.pedido.trim().slice(0, 400) : '';
    if (!tipo && !pedido) return null;
    var campos = {}, cr = r.campos && typeof r.campos === 'object' ? r.campos : {};
    CAMPOS_RECEITA.forEach(function (k) { var v = cr[k]; if (typeof v === 'boolean') campos[k] = v; else if (v != null && v !== '') campos[k] = String(v).slice(0, 200); });
    return { nome: nome, tipo: tipo, pedido: tipo ? '' : pedido, campos: campos };
  }
  function gfReceitasAtualizar(lista, r) {   // pura: o mais novo primeiro; mesmo nome (sem acento e caixa) substitui; no máximo 20
    var nova = gfReceitaLimpar(r); if (!nova) return (lista || []).slice(0, RECEITAS_MAX);
    var resto = (lista || []).filter(function (x) { return x && norm(x.nome) !== norm(nova.nome); });
    resto.unshift(nova); return resto.slice(0, RECEITAS_MAX);
  }
  function gfReceitasLer() {
    try { var v = JSON.parse(window.localStorage.getItem(CHAVE_RECEITAS) || '[]'); return Array.isArray(v) ? v.map(gfReceitaLimpar).filter(Boolean).slice(0, RECEITAS_MAX) : []; } catch (e) { return []; }
  }
  function gfReceitasGuardar(l) { try { window.localStorage.setItem(CHAVE_RECEITAS, JSON.stringify(l)); return true; } catch (e) { return false; } }

  // ---- panorama da tabela (v0.80.0): um gráfico para cada coluna que serve, de uma vez, direto para o relatório ----
  // pura: [{ t (tipo), a (coluna), o (ajustes só deste gráfico) }], na ordem categorias → números → data, no máximo `max`.
  function gfPanorama(perfil, max) {
    var cols = perfil && perfil.cols ? perfil.cols.filter(function (c) { return !c.pessoa && c.n > 0; }) : [], out = [], lim = max > 0 ? max : 12;
    function tipo(r) { return TIPOS.filter(function (t) { return t.r === r; })[0]; }
    var barras = tipo('Barras'), hist = tipo('Histograma'), linhas = tipo('Linhas no tempo');
    cols.forEach(function (c) { if (c.tipo === 'cat' && c.distintos >= 2 && c.distintos <= 25) out.push({ t: barras, a: c.nome, o: c.distintos > 10 ? { top: { n: 10, dir: 'desc' } } : {} }); });
    cols.forEach(function (c) {
      if (c.tipo !== 'num' || c.distintos < 2) return;
      if (c.distintos <= 7) out.push({ t: barras, a: c.nome, o: {} }); else out.push({ t: hist, a: c.nome, o: {} });
    });
    if (perfil && perfil.datas >= 1 && linhas) out.push({ t: linhas, a: '', o: {} });
    return out.slice(0, lim);
  }

  function gfDelim(l) {
    var melhor = '\t', n = 0;
    [';', '\t', ',', '|'].forEach(function (d) { var k = l.split(d).length; if (k > n) { n = k; melhor = d; } });
    return n > 1 ? melhor : '';
  }
  // separa respeitando aspas: "Rua A, 10" continua sendo uma célula só
  function gfSeparar(l, d) {
    var out = [], cel = '', q = false;
    for (var i = 0; i < l.length; i++) {
      var ch = l[i];
      if (q) { if (ch !== '"') cel += ch; else if (l[i + 1] === '"') { cel += '"'; i++; } else q = false; }
      else if (ch === '"' && !cel.trim()) { q = true; cel = ''; }
      else if (ch === d) { out.push(cel.trim()); cel = ''; }
      else cel += ch;
    }
    out.push(cel.trim()); return out;
  }
  function gfColunas(texto) {
    var t = String(texto || '');
    try { var p = P(); if (p && p.grafico && p.grafico.limpar) { var l = p.grafico.limpar(t); if (l && l.texto) t = l.texto; } } catch (e) { /* usa o texto cru */ }
    var linha = t.split(/\r?\n/).filter(function (x) { return x.trim(); })[0] || '';
    var d = gfDelim(linha); if (!d) return [];
    return gfSeparar(linha, d).filter(function (s) { return s && s.length <= 60; }).slice(0, 80);
  }

  // Entrada comum do botão e do arrastar-e-soltar: só a primeira tabela (.xlsx, .csv...).
  function gfAdicionar(lista) {
    if (!lista || !lista.length) return;
    if (gf.aba === 'buscar') { buAdicionar(lista); return; }
    var tab = lista.filter(ehTabela)[0];
    if (!tab) { aviso('Solte uma tabela (.xlsx, .xls, .ods, .csv, .tsv ou .txt).'); return; }
    var cc = C(); if (!cc) { aviso('Entre no Paulus e tente de novo.'); return; }
    gfTrocarTabela(cc, tab); gfAtualizarTabela();
  }

  // a central usa uma tabela por vez: a nova entra no lugar da anexada antes (senão a antiga continuava valendo)
  function gfTrocarTabela(c, f) { if (c.tirarAnexos) c.tirarAnexos(ehTabela); c.adicionar([f]); }

  function gfMontar() {
    if (gf.m) return;
    gf.m = moldura('gf-dialog', 'Gráficos', 'Escolha a tabela e o tipo. O gráfico é calculado e desenhado neste aparelho, sem IA e sem rede.', 'Fechar os gráficos');
    var u = gf.ui, c = gf.m.corpo;

    var entrada = h('input', { type: 'file', accept: '.xlsx,.xls,.ods,.csv,.tsv,.txt', hidden: true, 'aria-label': 'Escolher tabela' });
    entrada.addEventListener('change', function () { var l = Array.prototype.slice.call(entrada.files || []); entrada.value = ''; gfAdicionar(l); });
    ligarSoltar(gf.m.dlg, gfAdicionar);
    u.tabela = h('p', { class: 'ft-vazio' });
    u.estado = h('p', { class: 'ft-estado', role: 'status', 'aria-live': 'polite' });
    c.appendChild(h('section', { class: 'ft-sec', 'aria-label': 'Tabela' }, [
      h('h3', { text: '1 · Tabela' }), u.tabela, u.resumo = h('p', { class: 'ft-resumo', hidden: true }),
      h('div', { class: 'ft-linha' }, [h('button', { type: 'button', class: 'ft-btn pri', text: 'Escolher tabela (.xlsx, .csv)', on: { click: function () { entrada.click(); } } }), entrada]),
      h('p', { class: 'ft-info', text: 'Colunas que identificam pessoas (nome, CPF, e-mail) ficam de fora dos gráficos. Excel com várias abas: escolha a aba em Ajustes (sem escolher, vale a primeira com conteúdo).' })
    ]));

    u.menu = h('button', { type: 'button', class: 'ft-btn', text: 'Ver gráficos possíveis para esta tabela', on: { click: function () { gfEnviar('que gráficos dá para fazer?'); } } });
    u.panorama = h('button', { type: 'button', class: 'ft-btn pri', text: 'Panorama da tabela (um gráfico por coluna)', on: { click: function () { gfPanoramaExecutar(); } } });
    c.appendChild(h('section', { class: 'ft-sec', 'aria-label': 'Sugestões' }, [h('h3', { text: 'Não sabe qual?' }), h('div', { class: 'ft-linha' }, [u.menu, u.panorama]),
      h('p', { class: 'ft-info', text: 'O Paulus lê as colunas e mostra, na conversa, só os gráficos que fazem sentido para a sua tabela. O Panorama desenha de uma vez um gráfico para cada coluna que serve (até 12: barras das categorias, histograma dos números, linhas por mês se houver data) e já coloca no relatório em PDF; vale a aparência, o filtro, a aba e a proteção de grupos pequenos escolhidos abaixo.' })]));

    u.lista = h('datalist', { id: 'gf-colunas' });
    u.a = h('input', { type: 'text', list: 'gf-colunas', autocomplete: 'off', placeholder: 'ex.: Departamento', 'aria-label': 'Coluna A' });
    u.b = h('input', { type: 'text', list: 'gf-colunas', autocomplete: 'off', placeholder: 'ex.: Status', 'aria-label': 'Coluna B (opcional)' });
    u.titulo = h('input', { type: 'text', autocomplete: 'off', placeholder: 'opcional', maxlength: '80', 'aria-label': 'Título do gráfico' });
    u.meta = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: 'só para Bala e Medidor', maxlength: '12', 'aria-label': 'Meta' });
    u.c = h('input', { type: 'text', list: 'gf-colunas', autocomplete: 'off', placeholder: 'ex.: Sexo', 'aria-label': 'Coluna C (opcional)' });
    u.filtro = h('input', { type: 'text', autocomplete: 'off', placeholder: 'ex.: Idade >= 40; Status = Ativo', 'aria-label': 'Filtros (separe com ponto e vírgula)' });
    u.topn = h('input', { type: 'number', min: '1', max: '99', inputmode: 'numeric', placeholder: 'N', 'aria-label': 'Quantos grupos mostrar' });
    u.topdir = h('select', { 'aria-label': 'Maiores ou menores' }, [h('option', { value: 'desc', text: 'maiores' }), h('option', { value: 'asc', text: 'menores' })]);
    u.faixa = h('input', { type: 'number', min: '1', inputmode: 'numeric', placeholder: 'ex.: 10', 'aria-label': 'Tamanho da faixa' });
    u.per = h('select', { 'aria-label': 'Período' }, [h('option', { value: '', text: 'mês (padrão)' }), h('option', { value: 'trimestre', text: 'trimestre' }), h('option', { value: 'ano', text: 'ano' })]);
    u.met = h('select', { 'aria-label': 'Métrica' }, [h('option', { value: '', text: 'contagem (padrão)' }), h('option', { value: 'soma', text: 'soma da coluna B' }), h('option', { value: 'média', text: 'média da coluna B' })]);
    u.pct = h('input', { type: 'checkbox', 'aria-label': 'Mostrar percentual' });
    u.aba = h('select', { 'aria-label': 'Aba do Excel' });
    u.abaBox = h('label', { class: 'ft-campo', hidden: true }, [h('span', { text: 'Aba do Excel' }), u.aba]);
    u.ajustes = h('details', { class: 'ft-ajustes' }, [h('summary', { text: 'Ajustes (filtro, top N, faixas, período, métrica, coluna C, aba)' }),
      h('label', { class: 'ft-campo' }, [h('span', { text: 'Coluna C (3ª coluna: bolhas, dispersão por grupo, mapa de calor, 2º fator do gráfico de perfil, grupos da curva de sobrevivência)' }), u.c]),
      h('label', { class: 'ft-campo' }, [h('span', { text: 'Filtro' }), u.filtro]),
      h('div', { class: 'ft-dois' }, [h('label', { class: 'ft-campo' }, [h('span', { text: 'Top N' }), h('div', { class: 'ft-linha' }, [u.topn, u.topdir])]), h('label', { class: 'ft-campo' }, [h('span', { text: 'Faixas de' }), u.faixa])]),
      h('div', { class: 'ft-dois' }, [h('label', { class: 'ft-campo' }, [h('span', { text: 'Período' }), u.per]), h('label', { class: 'ft-campo' }, [h('span', { text: 'Métrica' }), u.met])]),
      h('label', { class: 'ft-linha' }, [u.pct, h('span', { text: 'Mostrar percentual' })]),
      u.abaBox,
      h('p', { class: 'ft-info', text: 'Cada ajuste só vale nos tipos que o aceitam; os que não aceitam são avisados.' })]);
    [u.c, u.filtro, u.topn, u.topdir, u.faixa, u.per, u.met, u.pct, u.meta].forEach(function (i) { i.addEventListener('input', gfBotoes); i.addEventListener('change', gfBotoes); });
    u.aba.addEventListener('change', function () { gfPerfilAba(); gfBotoes(); });
    // aparência e privacidade: só entram no pedido o que a pessoa mexeu
    function sel(lista, rotulo) { return h('select', { 'aria-label': rotulo }, lista.map(function (x) { return h('option', { value: x[0], text: x[1] }); })); }
    u.apPaleta = sel(APR_PALETAS_G, 'Paleta de cores'); u.apTema = sel(APR_TEMAS_G, 'Tema'); u.apTamanho = sel(APR_TAM_G, 'Tamanho do gráfico');
    u.apOrient = sel(APR_ORIENT_G, 'Orientação'); u.apOrdem = sel(APR_ORDEM_G, 'Ordem'); u.apValores = sel(APR_VALORES_G, 'Valores nas barras');
    u.apLegenda = h('input', { type: 'checkbox', 'aria-label': 'Esconder a legenda' });
    u.apMin = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: 'automático', maxlength: '12', 'aria-label': 'Eixo: mínimo' });
    u.apMax = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: 'automático', maxlength: '12', 'aria-label': 'Eixo: máximo' });
    u.ocultar = h('input', { type: 'number', min: '1', max: '999', inputmode: 'numeric', placeholder: 'ex.: 5', 'aria-label': 'Ocultar grupos com menos de quantos casos' });
    u.apLimpar = h('button', { type: 'button', class: 'ft-btn peq', text: 'Limpar aparência', on: { click: function () {
      [u.apPaleta, u.apTema, u.apTamanho, u.apOrient, u.apOrdem, u.apValores].forEach(function (s) { s.value = ''; });
      u.apLegenda.checked = false; u.apMin.value = ''; u.apMax.value = ''; u.ocultar.value = '';
    } } });
    u.aparencia = h('details', { class: 'ft-ajustes' }, [h('summary', { text: 'Aparência e privacidade (cores, tema, ordem, valores, eixo, grupos pequenos)' }),
      h('div', { class: 'ft-dois' }, [h('label', { class: 'ft-campo' }, [h('span', { text: 'Paleta de cores' }), u.apPaleta]), h('label', { class: 'ft-campo' }, [h('span', { text: 'Tema' }), u.apTema])]),
      h('div', { class: 'ft-dois' }, [h('label', { class: 'ft-campo' }, [h('span', { text: 'Tamanho' }), u.apTamanho]), h('label', { class: 'ft-campo' }, [h('span', { text: 'Ordem das barras e fatias' }), u.apOrdem])]),
      h('div', { class: 'ft-dois' }, [h('label', { class: 'ft-campo' }, [h('span', { text: 'Orientação (barras)' }), u.apOrient]), h('label', { class: 'ft-campo' }, [h('span', { text: 'Valores nas barras' }), u.apValores])]),
      h('div', { class: 'ft-dois' }, [h('label', { class: 'ft-campo' }, [h('span', { text: 'Eixo: mínimo' }), u.apMin]), h('label', { class: 'ft-campo' }, [h('span', { text: 'Eixo: máximo' }), u.apMax])]),
      h('label', { class: 'ft-linha' }, [u.apLegenda, h('span', { text: 'Esconder a legenda' })]),
      h('label', { class: 'ft-campo' }, [h('span', { text: 'Ocultar grupos com menos de N casos (proteção de privacidade)' }), u.ocultar]),
      h('div', { class: 'ft-linha' }, [u.apLimpar]),
      h('p', { class: 'ft-info', text: 'Paleta, tema e tamanho valem para todos os tipos; ordem, orientação, valores, legenda e eixo, para barras e colunas. Com "ocultar grupos", só desenha o tipo que aplica a proteção; o grupo pequeno sai inteiro, antes de qualquer total ou percentual. O que não se aplica é avisado depois de desenhar.' })]);
    u.cols = h('p', { class: 'ft-info' });
    u.chips = h('div', { class: 'ft-chips', role: 'group', 'aria-label': 'Colunas da tabela (toque para usar)', hidden: true });
    u.trocar = h('button', { type: 'button', class: 'ft-btn peq', text: '⇄ Trocar A e B', 'aria-label': 'Trocar as colunas A e B', on: { click: function () { var t = u.a.value; u.a.value = u.b.value; u.b.value = t; gfBotoes(); } } });
    u.busca = h('input', { type: 'search', class: 'ft-busca', autocomplete: 'off', placeholder: 'Buscar tipo de gráfico (ex.: caixa, tempo, correlação)', 'aria-label': 'Buscar tipo de gráfico' });
    u.busca.addEventListener('input', gfBotoes);
    u.soValidos = h('input', { type: 'checkbox', checked: true, 'aria-label': 'Mostrar só os tipos que servem para as colunas escolhidas' });
    u.soValidos.addEventListener('change', gfBotoes);
    u.recolher = h('button', { type: 'button', class: 'ft-btn peq', text: 'Recolher grupos', 'aria-label': 'Recolher ou expandir os grupos de tipos', on: { click: function () { gfGruposAlternar(); } } });
    u.nenhum = h('p', { class: 'ft-vazio', role: 'status', hidden: true, text: 'Nenhum tipo combina com a busca e as colunas escolhidas. Limpe a busca ou desmarque "Só os que servem".' });
    u.recentes = h('div', { class: 'ft-grupos', role: 'group', 'aria-label': 'Usados por último', hidden: true });
    u.tipos = h('div', { class: 'ft-grupos', role: 'group', 'aria-label': 'Tipos de gráfico' });
    [u.a, u.b, u.c].forEach(function (i) { i.addEventListener('focus', function () { gf.foco = i; }); });
    [u.a, u.b].forEach(function (i) { i.addEventListener('input', gfBotoes); });
    c.appendChild(h('section', { class: 'ft-sec', 'aria-label': 'Montar o gráfico' }, [
      h('h3', { text: '2 · Escolher as colunas' }),
      h('div', { class: 'ft-dois' }, [h('label', { class: 'ft-campo' }, [h('span', { text: 'Coluna A' }), u.a]), h('label', { class: 'ft-campo' }, [h('span', { text: 'Coluna B (opcional)' }), u.b])]),
      u.lista,
      h('div', { class: 'ft-dois' }, [h('label', { class: 'ft-campo' }, [h('span', { text: 'Título (opcional)' }), u.titulo]), h('label', { class: 'ft-campo' }, [h('span', { text: 'Meta (opcional)' }), u.meta])]),
      u.cols, u.chips, h('div', { class: 'ft-linha' }, [u.trocar]), u.ajustes, u.aparencia,
      h('h3', { text: '3 · Tipo de gráfico' }),
      h('div', { class: 'ft-linha' }, [h('div', { style: 'flex:1;min-width:200px' }, [u.busca]), h('label', { class: 'ft-linha' }, [u.soValidos, h('span', { text: 'Só os que servem' })]), u.recolher]),
      u.recentes, u.nenhum, u.tipos
    ]));

    u.previa = h('section', { class: 'ft-sec ft-previa', 'aria-label': 'Prévia do gráfico', hidden: true });
    c.appendChild(u.previa);
    c.appendChild(gfReceitasMontar());
    c.appendChild(gfRelMontar());
    u.livre = h('input', { type: 'text', autocomplete: 'off', placeholder: 'ex.: boxplot de idade por sexo onde idade >= 18', 'aria-label': 'Pedido de gráfico com suas palavras' });
    var livreForm = h('form', { class: 'ft-linha', novalidate: true }, [h('div', { style: 'flex:1;min-width:200px' }, [u.livre]), h('button', { type: 'submit', class: 'ft-btn', text: 'Desenhar' })]);
    livreForm.addEventListener('submit', function (e) { e.preventDefault(); var t = u.livre.value.trim(); gf.tipoAtual = null; if (t && !gfPrevia(t)) gfEnviar(t); });
    u.livre.style.cssText = 'width:100%;min-height:42px;padding:0 10px;border-radius:9px;border:1px solid var(--bd2);background:var(--bg);color:var(--t);font:14px var(--hud)';
    c.appendChild(h('section', { class: 'ft-sec', 'aria-label': 'Com suas palavras' }, [h('h3', { text: 'Ou diga com suas palavras' }), livreForm,
      h('p', { class: 'ft-info', text: 'Aceita filtros, faixas e top N: "barras de soma de valor por bairro top 5 onde idade >= 60".' }), u.estado]));

    gfDesenharTipos();
    gfAbasMontar();
  }

  // recolhe todos os grupos de tipos (ou expande, se já estiverem todos recolhidos)
  function gfGruposAlternar() {
    var u = gf.ui, grades = Array.prototype.slice.call(u.tipos.querySelectorAll('.ft-tipos')), todos = grades.length && grades.every(function (g) { return g.classList.contains('ft-recolhido'); });
    grades.forEach(function (g) {
      g.classList.toggle('ft-recolhido', !todos);
      if (g.previousElementSibling) g.previousElementSibling.setAttribute('aria-expanded', todos ? 'true' : 'false');
    });
    u.recolher.textContent = todos ? 'Recolher grupos' : 'Expandir grupos';
  }

  function gfDesenharTipos() {
    var u = gf.ui; u.tipos.textContent = '';
    GRUPOS_G.forEach(function (nome, gi) {
      var lista = TIPOS.filter(function (t) { return t.g === gi; });
      var grade = h('div', { class: 'ft-tipos', role: 'group', 'aria-label': nome });
      var tit = h('h4', { class: 'ft-gtit ft-gtog', role: 'button', tabindex: '0', 'aria-expanded': 'true', text: nome + ' (' + lista.length + ')' });
      var alterna = function () { var fechado = grade.classList.toggle('ft-recolhido'); tit.setAttribute('aria-expanded', fechado ? 'false' : 'true'); };
      tit.addEventListener('click', alterna);
      tit.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); alterna(); } });
      u.tipos.appendChild(tit);
      lista.forEach(function (t) {
        grade.appendChild(h('button', { type: 'button', 'data-i': String(TIPOS.indexOf(t)), on: { click: function () { gfTipo(t); } } }, [t.r, h('small', { text: t.d })]));
      });
      u.tipos.appendChild(grade);
    });
    gfRecentesDesenhar();
    gfBotoes();
  }

  // ---- usados por último (só neste aparelho; só o nome do tipo, nunca coluna nem dado) ----
  var CHAVE_REC = 'paulus_graf_recentes_v1';
  function gfRecentesAtualizar(lista, r) {   // pura: o mais novo primeiro, sem repetir, no máximo 6
    var l = (lista || []).filter(function (x) { return x !== r; }); l.unshift(r); return l.slice(0, 6);
  }
  function gfRecentesLer() {
    try { var v = JSON.parse(window.localStorage.getItem(CHAVE_REC) || '[]'); return Array.isArray(v) ? v.filter(function (x) { return typeof x === 'string'; }).slice(0, 6) : []; } catch (e) { return []; }
  }
  function gfRecentesGuardar(r) { try { window.localStorage.setItem(CHAVE_REC, JSON.stringify(gfRecentesAtualizar(gfRecentesLer(), r))); } catch (e) { /* sem armazenamento: segue */ } }
  function gfRecentesDesenhar() {
    var u = gf.ui; if (!u.recentes) return; u.recentes.textContent = '';
    var ts = gfRecentesLer().map(function (r) { return TIPOS.filter(function (t) { return t.r === r; })[0]; }).filter(Boolean);
    u.recentes.hidden = !ts.length; if (!ts.length) return;
    u.recentes.appendChild(h('h4', { class: 'ft-gtit', text: 'Usados por último' }));
    var grade = h('div', { class: 'ft-tipos', role: 'group', 'aria-label': 'Usados por último' });
    ts.forEach(function (t) { grade.appendChild(h('button', { type: 'button', 'data-i': String(TIPOS.indexOf(t)), on: { click: function () { gfTipo(t); } } }, [t.r, h('small', { text: t.d })])); });
    u.recentes.appendChild(grade);
  }

  // ---- busca de tipo (pura): ignora acento e caixa; todas as palavras precisam aparecer no nome, na ajuda ou no grupo ----
  // palavras que a pessoa usa e que não estão no nome do tipo (chave = trecho do nome, sem acento)
  var SINONIMOS = {
    'boxplot': 'caixa quartis mediana atipicos outliers diagrama de caixa', 'histograma': 'distribuicao frequencia faixas', 'densidade': 'distribuicao curva suave',
    'dispersao': 'correlacao relacao tendencia reta dois numeros', 'bolhas': 'tres numeros correlacao', 'linhas no tempo': 'evolucao serie temporal mes ano tendencia',
    'pizza': 'proporcao fatia porcentagem', 'rosca': 'proporcao fatia porcentagem', 'barras': 'ranking comparar categorias', 'colunas': 'comparar categorias',
    'mapa de calor': 'heatmap cruzamento tabela cruzada', 'qq plot': 'normalidade pressuposto', 'p-p plot': 'normalidade pressuposto', 'curva de sobrevivencia': 'kaplan meier tempo ate o evento log rank',
    'residuos': 'regressao pressuposto', 'cook': 'regressao influentes alavancagem', 'dendrograma': 'agrupamento cluster conglomerados', 'componentes': 'pca fatorial cargas',
    'caule': 'stem leaf', 'media': 'comparar grupos', 'mapa': 'territorio bairro municipio', 'calendario': 'dias atendimentos data', 'funil': 'etapas conversao', 'sankey': 'fluxo',
    'cascata': 'waterfall variacao', 'pareto': 'principais causas 80 20', 'gantt': 'cronograma prazos', 'radar': 'perfil teia', 'likert': 'escala concordancia'
  };
  function gfCasaBusca(t, termo) {
    var q = norm(termo || '').split(/\s+/).filter(Boolean); if (!q.length) return true;
    var alvo = norm(t.r + ' ' + (t.d || '') + ' ' + GRUPOS_G[t.g]), nr = norm(t.r);
    Object.keys(SINONIMOS).forEach(function (k) { if (nr.indexOf(k) >= 0) alvo += ' ' + SINONIMOS[k]; });
    return q.every(function (w) { return alvo.indexOf(w) >= 0; });
  }
  // ---- colunas como botões (toque): preenchem o campo em foco, ou A, B e C nessa ordem ----
  function gfChipsDesenhar() {
    var u = gf.ui; if (!u.chips) return; u.chips.textContent = '';
    var cols = gf.perfil ? gf.perfil.cols : []; u.chips.hidden = !cols.length;
    cols.slice(0, 80).forEach(function (c) {
      var rot = c.tipo === 'num' ? '123' : c.tipo === 'data' ? 'data' : 'Aa';
      u.chips.appendChild(h('button', { type: 'button', class: 'ft-chip', 'data-col': c.nome, title: gfDescrever(gf.perfil, c.nome), disabled: !!c.pessoa, on: { click: function () { gfChipUsar(c.nome); } } }, [h('span', { class: 'ft-chip-t', text: rot }), c.nome]));
    });
  }
  function gfChipUsar(nome) {
    var u = gf.ui, campos = [u.a, u.b, u.c], alvo = null;
    if (gf.foco && campos.indexOf(gf.foco) >= 0 && !gf.foco.value.trim()) alvo = gf.foco;
    if (!alvo) alvo = campos.filter(function (i) { return !i.value.trim(); })[0] || (gf.foco && campos.indexOf(gf.foco) >= 0 ? gf.foco : u.b);
    alvo.value = nome;
    if (alvo === u.c && u.ajustes && !u.ajustes.open) u.ajustes.open = true;
    gfBotoes();
  }

  // ---- o que cada tipo aceita (conferido contra o motor: shared/grafico*.mjs) ----
  // top = maiores/menores N; faixa = "em faixas de N"; per = mês/trimestre/ano; pct = percentual; meta; m = métricas aceitas; c = coluna C.
  var ACEITA = {
    top: ['Barras', 'Colunas agrupadas', 'Colunas 100%', 'Média por grupo', 'Soma por grupo', 'Barras divergentes', 'Pareto', 'Pirulito', 'Cascata', 'Bala (meta por grupo)', 'Pizza', 'Rosca', 'Waffle', 'Treemap', 'Funil', 'Rosa polar', 'Mapa de calor', 'Boxplot', 'Pirâmide', 'Linhas no tempo', 'Área empilhada', 'Pequenos múltiplos'],
    faixa: ['Barras', 'Colunas agrupadas', 'Treemap', 'Mapa de calor', 'Histograma'],
    per: ['Linhas no tempo', 'Área empilhada', 'Pequenos múltiplos', 'Ranking no tempo (bump)', 'Degraus', 'Barras + linha (2 eixos)'],
    pct: ['Barras', 'Colunas agrupadas', 'Soma por grupo', 'Mapa de calor', 'Área empilhada'],
    meta: ['Bala (meta por grupo)', 'Medidor', 'Barras divergentes'],
    semFiltro: ['Cronograma (Gantt)']
  };
  var METRICA = { 'Barras': ['soma', 'média'], 'Pizza': ['soma'], 'Rosca': ['soma'], 'Waffle': ['soma'], 'Treemap': ['soma'], 'Funil': ['soma'], 'Pareto': ['soma'], 'Pirulito': ['soma'], 'Rosa polar': ['soma'] };
  var COLUNA_C = {
    'Bolhas': function (a, b, c) { return 'bolhas de ' + a + ', ' + b + ' e ' + c; },
    'Dispersão': function (a, b, c) { return 'dispersão de ' + a + ' e ' + b + ' por ' + c + ' com tendência'; },
    'Mapa de calor': function (a, b, c) { return 'mapa de calor de média de ' + c + ' por ' + a + ' e ' + b; },
    'Curva de sobrevivência': function (a, b, c) { return 'curva de sobrevivência de ' + a + ' e ' + b + ' por ' + c; },
    'Gráfico de perfil': function (a, b, c) { return 'gráfico de perfil de ' + a + ' por ' + b + ' e ' + c; }
  };
  // tipo exigido por coluna: num = número; cat = categoria (A / B)
  var EXIGE = {
    'Histograma': ['num'], 'Histograma com curva normal': ['num'], 'Densidade': ['num'], 'Distribuição acumulada': ['num'], 'QQ plot': ['num'], 'P-P plot': ['num'], 'Caule e folhas': ['num', 'cat'], 'Casos influentes (Cook)': ['num', 'num'], 'Resíduos da regressão': ['num', 'num'], 'Gráfico de perfil': ['num', 'cat'], 'Curva de sobrevivência': ['num', 'num'],
    'Média por grupo': ['num', 'cat'], 'Soma por grupo': ['num', 'cat'], 'Barras divergentes': ['num', 'cat'], 'Cascata': ['num', 'cat'], 'Radar': ['num', 'cat'],
    'Bala (meta por grupo)': ['num', 'cat'], 'Boxplot': ['num', 'cat'], 'Violino': ['num', 'cat'], 'Tiras (strip plot)': ['num', 'cat'], 'Média com IC 95%': ['num', 'cat'],
    'Pirâmide': ['num', 'cat'], 'Curva ROC': ['num', 'cat'], 'Dispersão': ['num', 'num'], 'Bolhas': ['num', 'num'], 'Bland-Altman': ['num', 'num'],
    'Antes e depois (haltere)': ['num', 'num'], 'Antes e depois (slope)': ['num', 'num'], 'Barras + linha (2 eixos)': ['num', 'num'],
    'Colunas agrupadas': ['cat', 'cat'], 'Colunas 100%': ['cat', 'cat'], 'Mosaico': ['cat', 'cat'], 'Sankey': ['cat', 'cat'], 'Mapa de calor': ['cat', 'cat'], 'Likert': ['num'],
    // Estilo SPSS (lotes 7 a 12): os cards que faltavam, para o painel avisar coluna errada antes de desenhar. B de "Boxplot + normalidade", "Q-Q destendenciado" e "Histogramas em painéis" é opcional (grupos).
    'Boxplot + normalidade': ['num', 'cat'], 'Reta com IC 95%': ['num', 'num'], 'Histograma dos resíduos': ['num', 'num'], 'Q-Q destendenciado': ['num', 'cat'], 'Histogramas em painéis': ['num', 'cat']
  };
  var PRECISA_DATA = ['Linhas no tempo', 'Área empilhada', 'Pequenos múltiplos', 'Ranking no tempo (bump)', 'Previsão', 'Média móvel', 'Gráfico de controle', 'Degraus', 'Calendário'];
  function aceita(k, t) { return ACEITA[k].indexOf(t.r) >= 0; }

  // ---- perfil das colunas (no aparelho): número, data ou categoria; marca as que identificam pessoas ----
  var RE_PESSOA = /\b(nome|cpf|rg|nis|cnh|email|e mail|telefone|celular|fone|endereco|logradouro|rua|mae|pai|responsavel|titular|cartao)\b/;
  function gfNum(v) {
    var s = String(v).trim().replace(/^R\$\s*/i, '').replace(/\s/g, ''); if (!s) return null;
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else if (/^-?\d+,\d+$/.test(s)) s = s.replace(',', '.');
    return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
  }
  function gfPerfil(texto) {
    var linhas = String(texto || '').split(/\r?\n/).filter(function (x) { return x.trim(); });
    if (linhas.length < 1) return { cols: [], datas: 0, n: 0 };
    var d = gfDelim(linhas[0]); if (!d) return { cols: [], datas: 0, n: 0 };
    var cab = gfSeparar(linhas[0], d);
    var corpo = linhas.slice(1, 1501).map(function (l) { return gfSeparar(l, d); });
    var cols = cab.map(function (nome, i) {
      var vals = corpo.map(function (r) { return r[i] == null ? '' : r[i]; }).filter(function (v) { return v !== ''; });
      var nd = vals.filter(function (v) { return /^\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}$/.test(v) || /^\d{4}-\d{2}-\d{2}/.test(v); }).length;
      var nums = vals.map(gfNum).filter(function (x) { return x != null; });
      var tipo = !vals.length ? 'cat' : nd >= vals.length * 0.8 ? 'data' : nums.length >= vals.length * 0.8 ? 'num' : 'cat';
      var c = { nome: nome, tipo: tipo, pessoa: RE_PESSOA.test(norm(nome)), n: vals.length, distintos: new Set(vals).size };
      if (tipo === 'num' && nums.length) { c.min = Math.min.apply(null, nums); c.max = Math.max.apply(null, nums); }
      return c;
    }).filter(function (c) { return c.nome; });
    return { cols: cols, datas: cols.filter(function (c) { return c.tipo === 'data'; }).length, n: corpo.length };
  }
  function gfCol(perfil, nome) {
    if (!perfil || !nome) return null; var k = norm(nome);
    for (var i = 0; i < perfil.cols.length; i++) if (norm(perfil.cols[i].nome) === k) return perfil.cols[i];
    return null;
  }
  function gfDescrever(perfil, nome) {
    var c = gfCol(perfil, nome); if (!c) return '';
    if (c.pessoa) return c.nome + ': identifica pessoas, fica de fora dos gráficos';
    if (c.tipo === 'num') return c.nome + ': número' + (c.min != null ? ' (de ' + c.min + ' a ' + c.max + ')' : '');
    if (c.tipo === 'data') return c.nome + ': data';
    return c.nome + ': categoria (' + c.distintos + ' valor' + (c.distintos === 1 ? '' : 'es') + ' diferente' + (c.distintos === 1 ? '' : 's') + ')';
  }

  // Diz se o tipo dá certo com as colunas escolhidas. { ok, motivo }
  function gfEstado(t, a, b, titulo, o, perfil) {
    o = o || {};
    if (!perfil || !perfil.cols.length) return { ok: true };
    var ex = EXIGE[t.r] || [], cs = [a, b];
    for (var i = 0; i < 2; i++) {
      if (!cs[i]) continue;
      var c = gfCol(perfil, cs[i]);
      if (!c) return { ok: false, motivo: 'Coluna "' + cs[i] + '" não encontrada.' };
      if (c.pessoa) return { ok: false, motivo: 'A coluna "' + c.nome + '" identifica pessoas e fica de fora dos gráficos.' };
      if (ex[i] === 'num' && c.tipo !== 'num') return { ok: false, motivo: 'A coluna "' + c.nome + '" precisa ser um número.' };
      if (ex[i] === 'cat' && c.tipo === 'num' && c.distintos > 30) return { ok: false, motivo: 'A coluna "' + c.nome + '" tem números demais para ser grupo; use uma categoria.' };
    }
    if (o.c) { var cc = gfCol(perfil, o.c); if (!cc) return { ok: false, motivo: 'Coluna C "' + o.c + '" não encontrada.' }; if (cc.pessoa) return { ok: false, motivo: 'A coluna "' + cc.nome + '" identifica pessoas e fica de fora dos gráficos.' }; }
    if (t.r === 'Cronograma (Gantt)' && perfil.datas < 2) return { ok: false, motivo: 'Precisa de duas colunas de data (início e fim).' };
    if (PRECISA_DATA.indexOf(t.r) >= 0 && perfil.datas < 1) return { ok: false, motivo: 'Precisa de uma coluna de data.' };
    if (t.r === 'Gráfico de perfil' && !String(o.c == null ? '' : o.c).trim()) return { ok: false, motivo: 'Informe a coluna C (o segundo fator, uma linha para cada nível).' };
    if (t.r === 'Bala (meta por grupo)' && !String(o.meta == null ? '' : o.meta).trim()) return { ok: false, motivo: 'Informe a meta.' };
    return { ok: true };
  }

  // Monta o pedido completo: tipo + ajustes. Ajuste que o tipo não aceita não é aplicado em silêncio: volta em `ignorados`.
  function gfPedido(t, a, b, titulo, o, perfil) {
    o = o || {}; var ign = [], p;
    var m = o.m && o.m !== 'contagem' ? o.m : '', aceitaM = METRICA[t.r] || [];
    if (o.c && COLUNA_C[t.r]) p = COLUNA_C[t.r](a, b, o.c); else p = t.f(a, b, o);
    if (m && aceitaM.indexOf(m) >= 0 && b) p = (t.r === 'Barras' ? 'gráfico de barras' : norm(t.r).replace(/\s.*/, '')) + ' de ' + m + ' de ' + b + ' por ' + a;
    if (t.r === 'Rosa polar' && m && aceitaM.indexOf(m) >= 0 && b) p = 'rosa polar de ' + m + ' de ' + b + ' por ' + a;
    if (o.per) { if (aceita('per', t)) p = p.replace(/\b(mês|semana)\b/, o.per); else ign.push('período'); }
    if (o.top && o.top.n) { if (aceita('top', t)) p += o.top.dir === 'asc' ? ' ' + o.top.n + ' menores' : ' top ' + o.top.n; else ign.push('top N'); }
    var fl = (o.filtros || []).map(function (x) { return String(x).trim(); }).filter(Boolean);
    if (fl.length) { if (ACEITA.semFiltro.indexOf(t.r) < 0) p += ' onde ' + fl.join(' e '); else ign.push('filtro'); }
    if (o.ocultar > 0) p += gfOcultarFrase(o.ocultar);
    if (o.faixa) { if (aceita('faixa', t)) p += ' em faixas de ' + o.faixa; else ign.push('faixas'); }
    if (m && !(aceitaM.indexOf(m) >= 0 && b)) ign.push('métrica ' + m);
    if (o.pct) { if (aceita('pct', t)) p += ' com percentual'; else ign.push('percentual'); }
    if (o.meta != null && String(o.meta).trim() !== '' && !aceita('meta', t)) ign.push('meta');
    if (o.c && !COLUNA_C[t.r]) ign.push('coluna C');
    if (o.aba) p += ' na aba ' + o.aba;
    titulo = String(titulo || '').trim().replace(/["“”]/g, '');
    if (titulo) p += ' com título "' + titulo + '"';
    p += gfAprFrase(o.ap);   // por último: o motor tira a cláusula antes de escolher o tipo
    return { pedido: p, ignorados: ign };
  }

  // Prévia dentro do painel: mesma cadeia do chat (api = { desenhar, abas, limpar }), com a aba pedida.
  function gfRenderizar(api, doc, pedido) {
    if (!api || !api.desenhar || !doc) return null;
    var esc = api.abas ? api.abas(doc, pedido) : { pergunta: pedido, texto: doc.texto, aba: null };
    var tab = String(esc.texto || doc.texto || ''); if (api.limpar) { var l = api.limpar(tab); if (l && l.texto) tab = l.texto; }
    return api.desenhar(esc.pergunta || pedido, tab);
  }

  // ---- baixar o gráfico da prévia (SVG, PNG, CSV): tudo no aparelho ----
  function nomeGrafico(r, ext) {
    var t = r && r.grafico && r.grafico.titulo ? norm(r.grafico.titulo) : '';
    var slug = t.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
    return 'paulus-' + (slug || 'grafico') + '.' + ext;
  }
  function baixarBlob(blob, nome) {
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = nome; a.style.display = 'none';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) { /* segue */ } }, 4000);
  }
  // SVG → PNG pelo canvas do navegador, com fundo branco; o tamanho vem do viewBox
  function svgParaPng(svg, escala) {
    return new Promise(function (ok, falha) {
      var m = /viewBox\s*=\s*"\s*([-\d.]+)[\s,]+([-\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/.exec(String(svg || ''));
      if (!m) { falha(new Error('SVG sem viewBox: não dá para saber o tamanho do PNG.')); return; }
      var k = escala > 0 ? escala : 2, w = Math.round(Number(m[3]) * k), hh = Math.round(Number(m[4]) * k);
      if (!(w > 0 && hh > 0) || w * hh > 40000000) { falha(new Error('Tamanho do gráfico fora do limite para PNG.')); return; }
      var fonte = String(svg); if (!/<svg[^>]*\bwidth=/.test(fonte)) fonte = fonte.replace(/<svg\b/, '<svg width="' + w + '" height="' + hh + '"');
      var url = URL.createObjectURL(new Blob([fonte], { type: 'image/svg+xml;charset=utf-8' })), img = new Image();
      img.onload = function () {
        try {
          var cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
          var cx = cv.getContext('2d'); cx.fillStyle = '#ffffff'; cx.fillRect(0, 0, w, hh); cx.drawImage(img, 0, 0, w, hh);
          URL.revokeObjectURL(url);
          cv.toBlob(function (b) { b ? ok(b) : falha(new Error('Não consegui gerar o PNG.')); }, 'image/png');
        } catch (e) { falha(e); }
      };
      img.onerror = function () { try { URL.revokeObjectURL(url); } catch (e) { /* segue */ } falha(new Error('O navegador não conseguiu abrir o desenho.')); };
      img.src = url;
    });
  }
  function gfBaixar(r, tipo) {
    if (!r || !r.svg) return Promise.resolve(false);
    if (tipo === 'svg') { baixarBlob(new Blob([r.svg], { type: 'image/svg+xml;charset=utf-8' }), nomeGrafico(r, 'svg')); return Promise.resolve(true); }
    if (tipo === 'csv') { if (!r.csv) return Promise.resolve(false); baixarBlob(new Blob(['﻿' + r.csv], { type: 'text/csv;charset=utf-8' }), nomeGrafico(r, 'csv')); return Promise.resolve(true); }
    return svgParaPng(r.svg, tipo === 'png4' ? 4 : 2).then(function (b) { baixarBlob(b, nomeGrafico(r, 'png').replace(/\.png$/, tipo === 'png4' ? '-alta.png' : '.png')); return true; });
  }

  /* ================================================================= RELATÓRIO EM PDF (gráficos escolhidos)
   * Cada prévia pode ser adicionada ao relatório; o PDF é montado neste aparelho (jsPDF local, o mesmo dos relatórios individuais):
   * cada gráfico vira imagem (SVG → PNG), com título, fonte (nome da tabela) e, se quiser, as notas de leitura. Nada vai para a rede. */
  var jspdfPromessa = null;
  function carregarJsPdf() {
    if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
    if (jspdfPromessa) return jspdfPromessa;
    jspdfPromessa = new Promise(function (ok, falha) {
      var sc = document.createElement('script');
      sc.src = BASE + 'jspdf.umd.min.js'; sc.async = true;
      sc.onload = function () { window.jspdf && window.jspdf.jsPDF ? ok(window.jspdf.jsPDF) : falha(new Error('jspdf')); };
      sc.onerror = function () { falha(new Error('jspdf')); };
      document.head.appendChild(sc);
    }).catch(function (e) { jspdfPromessa = null; throw e; });
    return jspdfPromessa;
  }
  // texto para a fonte padrão do PDF (Latin-1): troca símbolos comuns e tira o que ela não desenha
  function pdfTexto(v) {
    return String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/≠/g, '!=').replace(/→/g, '->').replace(/←/g, '<-').replace(/−/g, '-')
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ').replace(/[^\u0000-ÿ‘’“”–—•…€]/g, '').replace(/[ \t]+/g, ' ').trim();
  }
  function tamanhoSvg(svg) {
    var m = /viewBox\s*=\s*"\s*([-\d.]+)[\s,]+([-\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/.exec(String(svg || ''));
    if (!m) return null; var w = Number(m[3]), hh = Number(m[4]); return w > 0 && hh > 0 ? { w: w, h: hh } : null;
  }
  function blobParaDataUrl(b) { return new Promise(function (ok, falha) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = function () { falha(r.error); }; r.readAsDataURL(b); }); }
  // Medidas de um gráfico na página (pura): cabe na largura útil e na altura que sobra depois do título e das notas.
  function rpMedidas(tam, util, alturaMax) {
    var w = util, hh = util * tam.h / tam.w;
    if (hh > alturaMax) { hh = alturaMax; w = hh * tam.w / tam.h; }
    return { w: w, h: hh };
  }
  function rpNomeArquivo(titulo) {
    var slug = norm(titulo).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50).replace(/-+$/, '');
    var d = new Date(), dd = ('0' + d.getDate()).slice(-2) + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + d.getFullYear();
    return 'paulus-' + (slug || 'relatorio-de-graficos') + '-' + dd + '.pdf';
  }
  // itens: [{ titulo, fonte, svg, texto }]; op: { titulo, umPorPagina, notas }. Devolve uma Promise do Blob do PDF.
  function rpGerar(itens, op) {
    op = op || {};
    return carregarJsPdf().then(function (JsPDF) {
      var doc = new JsPDF({ unit: 'pt', format: 'a4', compress: true });
      var W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 44, util = W - 2 * M, RODAPE = 40, FIM = H - RODAPE, GAP = 18;
      var titulo = pdfTexto(op.titulo) || 'Relatório de gráficos', hoje = new Date(), fonte = ('0' + hoje.getDate()).slice(-2) + '/' + ('0' + (hoje.getMonth() + 1)).slice(-2) + '/' + hoje.getFullYear();
      doc.setFillColor(7, 56, 72); doc.rect(0, 0, W, 72, 'F');
      doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(18);
      var tl = doc.splitTextToSize(titulo, util).slice(0, 2); doc.text(tl, M, 32);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
      doc.text(itens.length + (itens.length === 1 ? ' gráfico' : ' gráficos') + ' · ' + fonte, M, tl.length > 1 ? 62 : 52);
      var y = 72 + 22, primeiroDaPagina = true;
      function novaPagina() { doc.addPage(); y = M; primeiroDaPagina = true; }
      function passo(i) {
        if (i >= itens.length) return Promise.resolve();
        var it = itens[i], tam = tamanhoSvg(it.svg);
        if (!tam) return passo(i + 1);
        return svgParaPng(it.svg, 2).then(blobParaDataUrl).then(function (url) {
          doc.setFont('helvetica', 'bold'); doc.setFontSize(12);
          var cab = doc.splitTextToSize(pdfTexto(it.titulo) || 'Gráfico ' + (i + 1), util).slice(0, 2);
          var capH = cab.length * 15 + (it.fonte ? 13 : 0) + 6;
          var notas = [];
          if (op.notas && it.texto) {
            doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
            notas = doc.splitTextToSize(pdfTexto(String(it.texto).replace(/[#*_`]/g, '')), util);
            if (notas.length > 16) { notas = notas.slice(0, 16); notas[15] = notas[15].replace(/\s*\S{0,3}$/, '') + '…'; }
          }
          var notasH = notas.length ? notas.length * 11.5 + 8 : 0;
          var maxImg = (FIM - M) - capH - notasH - 6, med = rpMedidas(tam, util, Math.max(120, maxImg));
          var bloco = capH + med.h + 6 + notasH;
          if (!primeiroDaPagina && (op.umPorPagina || y + bloco > FIM)) novaPagina();
          else if (primeiroDaPagina && y > M && y + bloco > FIM) novaPagina();
          doc.setTextColor(7, 56, 72); doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text(cab, M, y + 11);
          var yy = y + cab.length * 15;
          if (it.fonte) { doc.setTextColor(100, 116, 139); doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text('Fonte: ' + pdfTexto(it.fonte).slice(0, 110), M, yy + 10); yy += 13; }
          yy += 6;
          doc.addImage(url, 'PNG', M + (util - med.w) / 2, yy, med.w, med.h, undefined, 'FAST'); yy += med.h + 6;
          if (notas.length) { doc.setTextColor(51, 65, 85); doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text(notas, M, yy + 8); yy += notasH; }
          y = yy + GAP; primeiroDaPagina = false;
        }).then(function () { return passo(i + 1); });
      }
      return passo(0).then(function () {
        var n = doc.getNumberOfPages();
        for (var p = 1; p <= n; p++) {
          doc.setPage(p); doc.setTextColor(100, 116, 139); doc.setFont('helvetica', 'normal'); doc.setFontSize(8);
          doc.text('Gerado neste aparelho pelo Paulus · colunas que identificam pessoas ficam de fora dos gráficos', M, H - 24);
          doc.text('Página ' + p + ' de ' + n, W - M, H - 24, { align: 'right' });
        }
        return doc.output('blob');
      });
    });
  }

  function gfRelDesenhar() {
    var u = gf.ui, n = gf.rel.length; if (!u.relLista) return;
    u.relLista.textContent = '';
    gf.rel.forEach(function (it, i) {
      var li = h('li', { class: 'ft-rel-it' }, [
        h('span', { class: 'ft-rel-t', text: (i + 1) + '. ' + it.titulo }),
        h('button', { type: 'button', class: 'ft-btn peq', text: 'Ver', 'aria-label': 'Ver ' + it.titulo + ' na prévia', on: { click: function () { gfMostrar(gfHistAdicionar(it.pedido, { svg: it.svg, csv: it.csv, texto: it.texto, grafico: { titulo: it.titulo } })); try { gf.ui.previa.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) { /* segue */ } } } }),
        h('button', { type: 'button', class: 'ft-btn peq', text: '↑', 'aria-label': 'Subir ' + it.titulo, disabled: i === 0, on: { click: function () { gf.rel.splice(i - 1, 0, gf.rel.splice(i, 1)[0]); gfRelDesenhar(); } } }),
        h('button', { type: 'button', class: 'ft-btn peq', text: '↓', 'aria-label': 'Descer ' + it.titulo, disabled: i === n - 1, on: { click: function () { gf.rel.splice(i + 1, 0, gf.rel.splice(i, 1)[0]); gfRelDesenhar(); } } }),
        h('button', { type: 'button', class: 'ft-btn peq', text: '✕', 'aria-label': 'Tirar ' + it.titulo + ' do relatório', on: { click: function () { gf.rel.splice(i, 1); gfRelDesenhar(); gfRelBotaoPrevia(); } } })
      ]);
      u.relLista.appendChild(li);
    });
    u.relVazio.hidden = n > 0; u.relCorpo.hidden = n === 0;
    u.relGerar.textContent = 'Gerar PDF (' + n + (n === 1 ? ' gráfico)' : ' gráficos)');
    u.relSecao.querySelector('h3').textContent = 'Relatório em PDF' + (n ? ' (' + n + ')' : '');
  }
  function gfRelBotaoPrevia() {   // o botão da prévia diz se o gráfico já está no relatório
    var u = gf.ui; if (!u.relAdd || !gf.ultimo || !gf.ultimo.r || !gf.ultimo.r.svg) return;
    var ja = gf.rel.some(function (x) { return x.svg === gf.ultimo.r.svg; });
    u.relAdd.textContent = ja ? '✓ No relatório' : '+ Adicionar ao relatório'; u.relAdd.disabled = ja;
  }
  function gfRelAdicionar() {
    var u = gf.ui, l = gf.ultimo; if (!l || !l.r || !l.r.svg) return;
    if (gf.rel.some(function (x) { return x.svg === l.r.svg; })) { gfRelBotaoPrevia(); return; }
    if (gf.rel.length >= 40) { u.estado.textContent = 'O relatório já tem 40 gráficos. Gere o PDF ou tire algum.'; u.estado.className = 'ft-estado erro'; return; }
    var titulo = (l.r.grafico && l.r.grafico.titulo) || l.pedido;
    gf.rel.push({ titulo: String(titulo).slice(0, 120), fonte: gf.nomeTabela || '', svg: l.r.svg, csv: l.r.csv || '', texto: String(l.r.texto || ''), pedido: l.pedido });
    u.estado.textContent = 'Adicionado ao relatório (' + gf.rel.length + '). Escolha outro gráfico ou gere o PDF mais abaixo.'; u.estado.className = 'ft-estado ok';
    gfRelDesenhar(); gfRelBotaoPrevia();
  }
  function gfRelGerar() {
    var u = gf.ui; if (!gf.rel.length) return;
    u.relGerar.disabled = true; u.relGerar.textContent = 'Montando o PDF…'; u.estado.textContent = ''; u.estado.className = 'ft-estado';
    var titulo = u.relTitulo.value.trim() || 'Relatório de gráficos';
    rpGerar(gf.rel, { titulo: titulo, umPorPagina: u.relUma.checked, notas: u.relNotas.checked }).then(function (blob) {
      baixarBlob(blob, rpNomeArquivo(titulo));
      u.estado.textContent = 'PDF gerado neste aparelho e enviado para download.'; u.estado.className = 'ft-estado ok';
    }, function (e) {
      u.estado.textContent = 'Não consegui gerar o PDF' + (e && e.message === 'jspdf' ? ' (a biblioteca de PDF não carregou; abra o site publicado).' : ': ' + (e && e.message ? e.message : e)); u.estado.className = 'ft-estado erro';
    }).then(function () { u.relGerar.disabled = false; gfRelDesenhar(); });
  }
  function gfRelMontar() {
    var u = gf.ui;
    u.relLista = h('ol', { class: 'ft-rel' });
    u.relVazio = h('p', { class: 'ft-info', text: 'Nenhum gráfico escolhido ainda. Desenhe um gráfico e toque em "+ Adicionar ao relatório" na prévia; repita com quantos quiser (até 40).' });
    u.relTitulo = h('input', { type: 'text', autocomplete: 'off', maxlength: '90', placeholder: 'Relatório de gráficos', 'aria-label': 'Título do relatório' });
    u.relUma = h('input', { type: 'checkbox', 'aria-label': 'Um gráfico por página' });
    u.relNotas = h('input', { type: 'checkbox', checked: true, 'aria-label': 'Incluir as notas de cada gráfico' });
    u.relGerar = h('button', { type: 'button', class: 'ft-btn pri', text: 'Gerar PDF', on: { click: gfRelGerar } });
    u.relCorpo = h('div', {}, [
      u.relLista,
      h('label', { class: 'ft-campo' }, [h('span', { text: 'Título do relatório' }), u.relTitulo]),
      h('label', { class: 'ft-linha' }, [u.relUma, h('span', { text: 'Um gráfico por página' })]),
      h('label', { class: 'ft-linha' }, [u.relNotas, h('span', { text: 'Incluir as notas de leitura de cada gráfico' })]),
      h('div', { class: 'ft-linha' }, [u.relGerar, h('button', { type: 'button', class: 'ft-btn', text: 'Limpar relatório', on: { click: function () { gf.rel = []; gfRelDesenhar(); gfRelBotaoPrevia(); } } })])
    ]);
    u.relSecao = h('section', { class: 'ft-sec', 'aria-label': 'Relatório em PDF' }, [h('h3', { text: 'Relatório em PDF' }), u.relVazio, u.relCorpo]);
    gfRelDesenhar();
    return u.relSecao;
  }

  // ---- prévia no painel ----
  // histórico da sessão: os últimos gráficos desenhados, para voltar a um sem refazer (só neste aparelho, só na memória)
  var HIST_MAX = 8;
  function gfHistLimpar() {
    gf.hist.forEach(function (x) { if (x.url) { try { URL.revokeObjectURL(x.url); } catch (e) { /* segue */ } } });
    gf.hist = []; gf.ultimo = null; gf.urlPrevia = '';
    if (gf.ui && gf.ui.previa) { gf.ui.previa.textContent = ''; gf.ui.previa.hidden = true; }
  }
  function gfHistAdicionar(pedido, r) {
    var h0 = gf.hist.filter(function (x) { return x.pedido === pedido; })[0];
    if (h0) { gf.hist.splice(gf.hist.indexOf(h0), 1); if (h0.url) { try { URL.revokeObjectURL(h0.url); } catch (e) { /* segue */ } } }
    var e = { pedido: pedido, r: r, url: r.svg ? URL.createObjectURL(new Blob([r.svg], { type: 'image/svg+xml;charset=utf-8' })) : '' };
    gf.hist.unshift(e);
    while (gf.hist.length > HIST_MAX) { var v = gf.hist.pop(); if (v.url) { try { URL.revokeObjectURL(v.url); } catch (e2) { /* segue */ } } }
    return e;
  }
  function gfCopiarPng(r) {
    if (!(navigator.clipboard && navigator.clipboard.write && window.ClipboardItem)) return Promise.reject(new Error('Este navegador não copia imagens. Use Baixar PNG.'));
    return svgParaPng(r.svg, 2).then(function (b) { return navigator.clipboard.write([new window.ClipboardItem({ 'image/png': b })]); });
  }
  function gfAmpliar(url, alt) {
    var u = gf.ui, antigo = u.previa.querySelector('.ft-zoom'); if (antigo) antigo.remove();
    var fecha = function () { var z = u.previa.querySelector('.ft-zoom'); if (z) z.remove(); document.removeEventListener('keydown', tecla, true); };
    var tecla = function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fecha(); } };
    var z = h('div', { class: 'ft-zoom', role: 'dialog', 'aria-label': 'Gráfico ampliado', on: { click: fecha } }, [
      h('button', { type: 'button', class: 'ft-btn ft-zoom-x', text: 'Fechar ✕', 'aria-label': 'Fechar o gráfico ampliado', on: { click: function (e) { e.stopPropagation(); fecha(); } } }),
      h('img', { src: url, alt: alt })]);
    document.addEventListener('keydown', tecla, true);
    u.previa.appendChild(z);
  }
  function gfMostrar(ent) {
    var u = gf.ui, r = ent.r;
    u.previa.textContent = ''; u.previa.hidden = false; gf.ultimo = { pedido: ent.pedido, r: r }; gf.urlPrevia = ent.url;
    var pedido = ent.pedido;
    if (!r.svg) {
      u.previa.appendChild(h('h3', { text: 'Prévia' }));
      u.previa.appendChild(h('p', { class: 'ft-estado erro', text: String(r.texto || 'Não consegui desenhar este gráfico.').replace(/[#*_`]/g, '') }));
      return;
    }
    var titulo = r.grafico && r.grafico.titulo ? r.grafico.titulo : '', alt = (titulo ? titulo + '. ' : 'Gráfico. ') + 'Desenhado neste aparelho.';
    u.previa.appendChild(h('h3', { text: titulo ? 'Prévia · ' + titulo : 'Prévia' }));
    var img = h('img', { class: 'ft-img ft-img-zoom', src: ent.url, alt: alt, title: 'Toque para ampliar', tabindex: '0', role: 'button' });
    img.addEventListener('click', function () { gfAmpliar(ent.url, alt); });
    img.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); gfAmpliar(ent.url, alt); } });
    u.previa.appendChild(img);
    var msg = function (t, erro) { u.estado.textContent = t; u.estado.className = 'ft-estado' + (erro ? ' erro' : ' ok'); };
    var barra = h('div', { class: 'ft-linha' });
    [['svg', '⤓ Baixar SVG'], ['png', '⤓ Baixar PNG'], ['png4', '⤓ PNG alta resolução (impressão)'], ['csv', '⤓ Baixar CSV']].forEach(function (f) {
      if (f[0] === 'csv' && !r.csv) return;
      barra.appendChild(h('button', { type: 'button', class: 'ft-btn', text: f[1], on: { click: function () {
        u.estado.textContent = ''; u.estado.className = 'ft-estado';
        gfBaixar(r, f[0]).catch(function (e) { msg('Não consegui baixar: ' + (e && e.message ? e.message : e), true); });
      } } }));
    });
    if (navigator.clipboard && navigator.clipboard.write && window.ClipboardItem) {
      barra.appendChild(h('button', { type: 'button', class: 'ft-btn', text: 'Copiar imagem', on: { click: function () {
        gfCopiarPng(r).then(function () { msg('Imagem copiada. É só colar no Word, no WhatsApp ou onde quiser.'); }).catch(function (e) { msg('Não consegui copiar: ' + (e && e.message ? e.message : e), true); });
      } } }));
    }
    barra.appendChild(h('button', { type: 'button', class: 'ft-btn', text: '⤢ Ampliar', on: { click: function () { gfAmpliar(ent.url, alt); } } }));
    u.relAdd = h('button', { type: 'button', class: 'ft-btn pri', text: '+ Adicionar ao relatório', on: { click: gfRelAdicionar } });
    barra.appendChild(u.relAdd);
    barra.appendChild(h('button', { type: 'button', class: 'ft-btn', text: 'Enviar para a conversa', on: { click: function () { gfEnviar(pedido); } } }));
    barra.appendChild(h('button', { type: 'button', class: 'ft-btn', text: '↑ Trocar o tipo', on: { click: function () { try { u.busca.scrollIntoView({ block: 'center', behavior: 'smooth' }); u.busca.focus({ preventScroll: true }); } catch (e) { /* segue */ } } } }));
    u.previa.appendChild(barra); gfRelBotaoPrevia();
    var nt = String(r.texto || '').replace(/[#*_`]/g, '').trim();
    if (nt) u.previa.appendChild(h('details', { class: 'ft-ajustes' }, [h('summary', { text: 'Notas do gráfico' }), h('p', { class: 'ft-info', text: nt })]));
    // histórico: miniaturas dos últimos gráficos desta sessão
    var outros = gf.hist.filter(function (x) { return x.r && x.r.svg; });
    if (outros.length > 1) {
      u.previa.appendChild(h('h4', { class: 'ft-gtit', text: 'Desta sessão (toque para rever)' }));
      var gal = h('div', { class: 'ft-hist', role: 'group', 'aria-label': 'Gráficos feitos nesta sessão' });
      outros.forEach(function (x) {
        var t = x.r.grafico && x.r.grafico.titulo ? x.r.grafico.titulo : x.pedido;
        gal.appendChild(h('button', { type: 'button', class: 'ft-hist-it' + (x === ent ? ' on' : ''), title: t, 'aria-label': 'Rever: ' + t, 'aria-pressed': x === ent ? 'true' : 'false', on: { click: function () { gfMostrar(x); } } }, [
          h('img', { src: x.url, alt: '' }), h('span', { text: t })]));
      });
      u.previa.appendChild(gal);
    }
  }

  function gfPrevia(pedido) {
    var u = gf.ui, api = P() && P().grafico, r = null;
    try { r = gf.doc && api && api.desenhar ? gfRenderizar({ desenhar: api.desenhar, abas: api.abas, limpar: api.limpar }, gf.doc, pedido) : null; } catch (e) { r = null; }
    if (!r) return false;              // sem tabela lida ou sem motor: o chamador manda para a conversa
    gfMostrar(gfHistAdicionar(pedido, r));
    setTimeout(function () { try { u.previa.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) { /* segue */ } }, 0);
    return true;
  }

  function gfTemTabela() { var c = C(); return !!(c && (c.docAtivo() || c.anexos().some(ehTabela))); }

  function gfOpcoes() {
    var u = gf.ui, o = {}, n = parseInt(u.topn.value, 10);
    if (u.meta.value.trim()) o.meta = u.meta.value.trim();
    if (u.c.value.trim()) o.c = u.c.value.trim();
    var fl = u.filtro.value.split(';').map(function (x) { return x.trim(); }).filter(Boolean); if (fl.length) o.filtros = fl;
    if (n > 0) o.top = { n: n, dir: u.topdir.value };
    var fx = parseInt(u.faixa.value, 10); if (fx > 0) o.faixa = fx;
    if (u.per.value) o.per = u.per.value;
    if (u.met.value) o.m = u.met.value;
    if (u.pct.checked) o.pct = true;
    if (u.aba.value && !u.abaBox.hidden) o.aba = u.aba.value;
    var oc = parseInt(u.ocultar.value, 10); if (oc > 0) o.ocultar = oc;
    var ap = {};
    if (u.apPaleta.value) ap.paleta = u.apPaleta.value;
    if (u.apTema.value) ap.tema = u.apTema.value;
    if (u.apTamanho.value) ap.tamanho = u.apTamanho.value;
    if (u.apOrient.value) ap.orientacao = u.apOrient.value;
    if (u.apOrdem.value) ap.ordem = u.apOrdem.value;
    if (u.apValores.value) ap.valores = u.apValores.value;
    if (u.apLegenda.checked) ap.legenda = false;
    if (gfAprNum(u.apMin.value)) ap.ymin = u.apMin.value;
    if (gfAprNum(u.apMax.value)) ap.ymax = u.apMax.value;
    if (Object.keys(ap).length) o.ap = ap;
    return o;
  }

  // ---- receitas e panorama: ligação com a tela ----
  function gfCampos() {   // foto dos campos (receita)
    var u = gf.ui, c = {};
    CAMPOS_RECEITA.forEach(function (k) { var el = u[k]; if (!el) return; if (el.type === 'checkbox') { if (el.checked) c[k] = true; } else if (String(el.value).trim() !== '') c[k] = String(el.value).trim(); });
    return c;
  }
  function gfCamposAplicar(c) {
    var u = gf.ui; c = c || {};
    CAMPOS_RECEITA.forEach(function (k) { var el = u[k]; if (!el) return; if (el.type === 'checkbox') el.checked = c[k] === true; else el.value = c[k] != null ? String(c[k]) : (el.tagName === 'SELECT' ? el.options[0].value : ''); });
    if (c.apPaleta || c.apTema || c.apTamanho || c.apOrient || c.apOrdem || c.apValores || c.apLegenda || c.apMin || c.apMax || c.ocultar) u.aparencia.open = true;
    if (c.c || c.filtro || c.topn || c.faixa || c.per || c.met || c.pct) u.ajustes.open = true;
    gfBotoes();
  }
  function gfReceitasMontar() {
    var u = gf.ui;
    u.recNome = h('input', { type: 'text', autocomplete: 'off', maxlength: '60', placeholder: 'ex.: Atendimentos por bairro (mensal)', 'aria-label': 'Nome da receita' });
    u.recLista = h('ul', { class: 'ft-rel', 'aria-label': 'Receitas salvas' });
    u.recVazio = h('p', { class: 'ft-info', text: 'Nenhuma receita ainda. Monte um gráfico (colunas, ajustes e aparência), dê um nome e salve: na próxima tabela do mesmo modelo é só tocar em "Usar".' });
    var salvar = h('button', { type: 'button', class: 'ft-btn', text: 'Salvar o que está montado', on: { click: gfReceitaSalvar } });
    u.recSecao = h('section', { class: 'ft-sec', 'aria-label': 'Receitas salvas' }, [h('h3', { text: 'Receitas salvas' }), u.recVazio, u.recLista,
      h('div', { class: 'ft-linha' }, [h('div', { style: 'flex:1;min-width:200px' }, [u.recNome]), salvar]),
      h('p', { class: 'ft-info', text: 'A receita guarda o tipo, os nomes das colunas, os ajustes e a aparência. Fica só neste aparelho e não guarda nenhum dado da tabela.' })]);
    u.recNome.style.cssText = 'width:100%;min-height:42px;padding:0 10px;border-radius:9px;border:1px solid var(--bd2);background:var(--bg);color:var(--t);font:14px var(--hud)';
    gfReceitasDesenhar();
    return u.recSecao;
  }
  function gfReceitasDesenhar() {
    var u = gf.ui; if (!u.recLista) return;
    var l = gfReceitasLer(); u.recLista.textContent = ''; u.recVazio.hidden = l.length > 0;
    l.forEach(function (r) {
      var rot = r.tipo || 'pedido escrito';
      u.recLista.appendChild(h('li', { class: 'ft-rel-it' }, [
        h('span', { class: 'ft-rel-t', text: r.nome + ' · ' + rot }),
        h('button', { type: 'button', class: 'ft-btn peq', text: 'Usar', 'aria-label': 'Usar a receita ' + r.nome, on: { click: function () { gfReceitaUsar(r); } } }),
        h('button', { type: 'button', class: 'ft-btn peq', text: '✕', 'aria-label': 'Apagar a receita ' + r.nome, on: { click: function () { gfReceitasGuardar(gfReceitasLer().filter(function (x) { return norm(x.nome) !== norm(r.nome); })); gfReceitasDesenhar(); } } })
      ]));
    });
  }
  function gfReceitaSalvar() {
    var u = gf.ui, nome = u.recNome.value.trim(), msg = function (t, erro) { u.estado.textContent = t; u.estado.className = 'ft-estado' + (erro ? ' erro' : ' ok'); };
    if (!nome) { msg('Dê um nome à receita.', true); try { u.recNome.focus(); } catch (e) { /* segue */ } return; }
    var rec = gf.tipoAtual && gf.ultimo && gf.ultimo.pedido === gf.tipoPedido ? { nome: nome, tipo: gf.tipoAtual, campos: gfCampos() } : (gf.ultimo && gf.ultimo.pedido ? { nome: nome, pedido: gf.ultimo.pedido, campos: gfCampos() } : null);
    if (!rec) { msg('Desenhe um gráfico antes de salvar a receita (ela guarda o tipo e os ajustes usados).', true); return; }
    var nova = gfReceitaLimpar(rec); if (!nova) { msg('Não consegui montar a receita.', true); return; }
    if (gfReceitasGuardar(gfReceitasAtualizar(gfReceitasLer(), nova))) { u.recNome.value = ''; msg('Receita "' + nova.nome + '" salva neste aparelho.'); gfReceitasDesenhar(); }
    else msg('Este navegador não deixou guardar a receita (armazenamento bloqueado).', true);
  }
  function gfReceitaUsar(r) {
    var u = gf.ui;
    gfCamposAplicar(r.campos);
    if (r.tipo) { var t = TIPOS.filter(function (x) { return x.r === r.tipo; })[0]; if (t) gfTipo(t); return; }
    if (r.pedido && !gfPrevia(r.pedido)) gfEnviar(r.pedido);
    else u.estado.textContent = '';
  }
  // Panorama: desenha um gráfico por coluna que serve e coloca no relatório (vale filtro, aba, aparência e proteção escolhidos).
  function gfPanoramaExecutar() {
    var u = gf.ui, api = P() && P().grafico, msg = function (t, erro) { u.estado.textContent = t; u.estado.className = 'ft-estado' + (erro ? ' erro' : ' ok'); };
    if (!gf.doc || !gf.perfil || !api || !api.desenhar) { msg('Escolha a tabela primeiro (e espere ela ser lida).', true); return; }
    var itens = gfPanorama(gf.perfil, 12); if (!itens.length) { msg('Não achei coluna que sirva para um gráfico automático (categorias com 2 a 25 valores, números ou data).', true); return; }
    var oc = gfOpcoes(), base = { filtros: oc.filtros, aba: oc.aba, ocultar: oc.ocultar, ap: oc.ap }, feitos = 0, falhas = [], livres = 40 - gf.rel.length, repetidos = 0;
    itens.forEach(function (it) {
      var o = Object.assign({}, base, it.o), p = gfPedido(it.t, it.a, '', '', o, gf.perfil).pedido, r = null;
      try { r = gfRenderizar({ desenhar: api.desenhar, abas: api.abas, limpar: api.limpar }, gf.doc, p); } catch (e) { r = null; }
      if (!r || !r.svg) { falhas.push(it.a || it.t.r); return; }
      if (gf.rel.some(function (x) { return x.svg === r.svg; })) { repetidos++; return; }
      if (livres <= 0) { falhas.push((it.a || it.t.r) + ' (relatório cheio)'); return; }
      gf.rel.push({ titulo: String((r.grafico && r.grafico.titulo) || p).slice(0, 120), fonte: gf.nomeTabela || '', svg: r.svg, csv: r.csv || '', texto: String(r.texto || ''), pedido: p }); livres--; feitos++;
    });
    gfRelDesenhar(); gfRelBotaoPrevia();
    var t = 'Panorama: ' + feitos + (feitos === 1 ? ' gráfico foi adicionado' : ' gráficos foram adicionados') + ' ao relatório em PDF.';
    if (repetidos) t += ' ' + repetidos + ' já estava(m) no relatório.';
    if (falhas.length) t += ' Não desenhei: ' + falhas.slice(0, 6).join(', ') + (falhas.length > 6 ? '…' : '') + (oc.ocultar ? ' (a proteção de grupos pequenos só vale em alguns tipos)' : '') + '.';
    msg(t, !feitos);
    if (feitos) setTimeout(function () { try { u.relSecao.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) { /* segue */ } }, 0);
  }

  function gfBotoes() {
    var u = gf.ui, a = u.a.value.trim(), b = u.b.value.trim(), n = (a ? 1 : 0) + (a && b ? 1 : 0), tem = gfTemTabela(), o = gfOpcoes();
    Array.prototype.forEach.call(u.tipos.querySelectorAll('button[data-i]'), function (el) {
      var t = TIPOS[Number(el.getAttribute('data-i'))], est = n >= t.min && tem ? gfEstado(t, a, b, '', o, gf.perfil) : { ok: true };
      el.disabled = !tem || n < t.min || !est.ok;
      var mot = el.querySelector('.ft-mot'); if (mot) mot.remove();
      if (tem && n >= t.min && !est.ok) el.appendChild(h('small', { class: 'ft-mot', text: est.motivo }));
      el.title = !tem ? 'Escolha a tabela primeiro' : (n < t.min ? 'Preencha ' + (t.min === 1 ? 'a coluna A' : 'as colunas A e B') : (est.ok ? t.d : est.motivo));
    });
    u.menu.disabled = !tem;
    gfFiltrarTipos(tem, n);
    if (u.chips) Array.prototype.forEach.call(u.chips.querySelectorAll('button[data-col]'), function (el) {
      var nome = el.getAttribute('data-col'), uso = [u.a.value, u.b.value, u.c.value].some(function (v) { return v.trim() && norm(v) === norm(nome); });
      el.setAttribute('aria-pressed', uso ? 'true' : 'false'); el.className = 'ft-chip' + (uso ? ' on' : '');
    });
    var da = a && gf.perfil ? gfDescrever(gf.perfil, a) : '', db = b && gf.perfil ? gfDescrever(gf.perfil, b) : '';
    u.cols.textContent = gf.colunas.length ? (da || db ? [da, db].filter(Boolean).join(' · ') : 'Colunas encontradas: ' + gf.colunas.slice(0, 14).join(', ') + (gf.colunas.length > 14 ? '…' : '') + '. Toque no campo para escolher.') : '';
  }

  // esconde o que não combina com a busca e (com a coluna A preenchida) o que não serve para as colunas; some o título do grupo vazio
  function gfFiltrarTipos(tem, n) {
    var u = gf.ui, termo = u.busca ? u.busca.value : '', so = !!(u.soValidos && u.soValidos.checked && tem && n >= 1), total = 0;
    [u.recentes, u.tipos].forEach(function (raiz) {
      Array.prototype.forEach.call(raiz.querySelectorAll('.ft-tipos'), function (grade) {
        var vis = 0;
        Array.prototype.forEach.call(grade.querySelectorAll('button[data-i]'), function (el) {
          var t = TIPOS[Number(el.getAttribute('data-i'))], esc = !gfCasaBusca(t, termo) || (so && el.disabled);
          el.hidden = esc; if (!esc) vis++;
        });
        grade.hidden = !vis; if (grade.previousElementSibling) grade.previousElementSibling.hidden = !vis;
        if (raiz === u.tipos) total += vis;
      });
    });
    u.nenhum.hidden = total > 0;
    u.tipos.classList.toggle('ft-buscando', !!termo.trim());
  }

  // perfil da aba escolhida (ou da única aba)
  // resumo da tabela lida: linhas, colunas por tipo e quantas ficam de fora (identificam pessoas)
  function gfResumoTexto(perfil) {
    if (!perfil || !perfil.cols || !perfil.cols.length) return '';
    var cs = perfil.cols, num = cs.filter(function (c) { return !c.pessoa && c.tipo === 'num'; }).length, dat = cs.filter(function (c) { return !c.pessoa && c.tipo === 'data'; }).length,
      cat = cs.filter(function (c) { return !c.pessoa && c.tipo === 'cat'; }).length, pes = cs.filter(function (c) { return c.pessoa; }).length;
    var linhas = perfil.n >= 1500 ? 'mais de 1.500 linhas' : perfil.n + (perfil.n === 1 ? ' linha' : ' linhas');
    var partes = [];
    if (num) partes.push(num + (num === 1 ? ' número' : ' números'));
    if (dat) partes.push(dat + (dat === 1 ? ' data' : ' datas'));
    if (cat) partes.push(cat + (cat === 1 ? ' categoria' : ' categorias'));
    return linhas + ' · ' + cs.length + (cs.length === 1 ? ' coluna' : ' colunas') + (partes.length ? ' (' + partes.join(', ') + ')' : '') + (pes ? ' · ' + pes + (pes === 1 ? ' coluna fora (identifica pessoas)' : ' colunas fora (identificam pessoas)') : '');
  }
  function gfResumo() {
    var u = gf.ui; if (!u.resumo) return;
    var t = gfResumoTexto(gf.perfil); u.resumo.textContent = t; u.resumo.hidden = !t;
  }

  function gfPerfilAba() {
    var d = gf.doc; if (!d) { gf.perfil = null; return; }
    var texto = d.texto, fl = d.folhas;
    if (fl && fl.length > 1 && gf.ui.aba.value) { var f = fl.filter(function (x) { return x.nome === gf.ui.aba.value; })[0]; if (f) texto = f.texto; }
    var pr = P(), t = texto; try { if (pr && pr.grafico && pr.grafico.limpar) { var l = pr.grafico.limpar(texto); if (l && l.texto) t = l.texto; } } catch (e) { /* usa o texto cru */ }
    gf.perfil = gfPerfil(t); gf.colunas = gf.perfil.cols.map(function (c) { return c.nome; }).slice(0, 80);
    gfResumo();
    gf.ui.lista.textContent = ''; gf.colunas.forEach(function (n) { gf.ui.lista.appendChild(h('option', { value: n })); });
    gfChipsDesenhar();
  }

  function gfAtualizarTabela() {
    var c = C(), u = gf.ui; if (!c) { u.tabela.textContent = 'Entre no Paulus para usar os gráficos.'; gfBotoes(); return; }
    var d = c.docAtivo(), an = c.anexos().filter(ehTabela), tk = ++gf.token;
    gf.nomeTabela = d ? d.nome : (an.length ? an[0].name : '');
    if (d) u.tabela.textContent = 'Em uso: ' + d.nome + (an.length ? ' (e anexada: ' + an.map(function (f) { return f.name; }).join(', ') + ')' : '');
    else if (an.length) u.tabela.textContent = 'Anexada: ' + an.map(function (f) { return f.name; }).join(', ');
    else u.tabela.textContent = 'Nenhuma tabela ainda. Escolha um arquivo .xlsx ou .csv.';
    u.tabela.className = (d || an.length) ? 'ft-info' : 'ft-vazio';
    gfBotoes();
    // sugere os nomes das colunas (cabeçalho) nos campos A e B
    u.lista.textContent = ''; u.cols.textContent = ''; gf.colunas = []; gf.perfil = null; gf.doc = null; u.abaBox.hidden = true; gfChipsDesenhar(); gfResumo(); if (gf.nomeHist !== gf.nomeTabela) { gfHistLimpar(); gf.nomeHist = gf.nomeTabela; }
    if (an.length) u.cols.textContent = 'Lendo a tabela…';
    var falhou = function () { if (tk !== gf.token) return; u.cols.textContent = ''; u.estado.textContent = 'Não consegui ler esta tabela. Confira se o arquivo abre no Excel, não tem senha e não está vazio.'; u.estado.className = 'ft-estado erro'; };
    var D = window.PaulusDocs, fonte = an.length && D && D.ler ? D.ler(an.slice(0, 1)) : Promise.resolve(d || null);
    Promise.resolve(fonte).then(function (doc) {
      if (tk !== gf.token) return;
      if (!doc || !doc.texto) { if (an.length) falhou(); return; }
      u.estado.textContent = ''; u.estado.className = 'ft-estado';
      // planilha de cadastro (responsáveis + dependentes + oficinas): cria as abas Famílias, Dependentes e Oficinas (cada responsável = uma família)
      var pr0 = P();
      try { if (pr0 && pr0.grafico && pr0.grafico.cadastro) doc = pr0.grafico.cadastro(doc) || doc; } catch (e) { /* segue com a tabela como veio */ }
      gf.doc = doc;
      var fl = (doc.folhas || []).filter(function (x) { return x && x.nome && x.texto; });
      u.aba.textContent = ''; fl.forEach(function (x) { u.aba.appendChild(h('option', { value: x.nome, text: x.nome })); });
      u.abaBox.hidden = fl.length < 2;
      gfPerfilAba(); gfBotoes();
      if ((doc.cadastro || doc.rma) && pr0 && pr0.grafico && pr0.grafico.cadastroResumo) u.tabela.textContent += ' · ' + pr0.grafico.cadastroResumo(doc) + ' Escolha a aba no campo “Aba do Excel”.';
    }).catch(falhou);
  }

  function gfTipo(t) {
    var u = gf.ui, a = u.a.value.trim(), b = u.b.value.trim();
    if (t.min >= 1 && !a) return;
    if (t.min >= 2 && !b) return;
    var o = gfOpcoes(), est = gfEstado(t, a, b, '', o, gf.perfil);
    if (!est.ok) { u.estado.textContent = est.motivo; u.estado.className = 'ft-estado erro'; return; }
    gfRecentesGuardar(t.r); gfRecentesDesenhar(); gfBotoes();
    var r = gfPedido(t, a, b, u.titulo.value, o, gf.perfil);
    gf.aviso = r.ignorados.length ? 'Não se aplica a ' + t.r + ' e ficou de fora: ' + r.ignorados.join(', ') + '.' : '';
    gf.tipoAtual = t.r; gf.tipoPedido = r.pedido;
    if (gfPrevia(r.pedido)) {
      var ap = gfAprAviso(gf.ultimo && gf.ultimo.r);
      u.estado.textContent = [gf.aviso, ap].filter(Boolean).join(' '); u.estado.className = 'ft-estado'; gf.aviso = ''; return;
    }
    gfEnviar(r.pedido);
  }

  function gfEnviar(pedido) {
    var c = C(); if (!c) { aviso('Entre no Paulus e tente de novo.'); return; }
    if (c.ocupado()) { gf.ui.estado.textContent = 'O Paulus ainda está respondendo. Espere terminar ou aperte Esc.'; gf.ui.estado.className = 'ft-estado erro'; return; }
    if (!gfTemTabela()) { gf.ui.estado.textContent = 'Escolha a tabela primeiro.'; gf.ui.estado.className = 'ft-estado erro'; return; }
    fecharDialogo(gf.m.dlg); gf.ui.estado.textContent = '';
    c.enviar(pedido);
    if (gf.aviso) { aviso(gf.aviso); gf.aviso = ''; }
  }

  function abrirGraficos(arquivos) {
    if (!C()) { aviso('O console do Paulus não carregou. Abra o site publicado ou rode "npm run build" e use a pasta dist/.'); return; }
    gfMontar();
    var tabs = (arquivos || []).filter(ehTabela), c = C();
    if (tabs.length && c) gfTrocarTabela(c, tabs[0]);
    gf.ui.estado.textContent = ''; gf.ui.estado.className = 'ft-estado';
    gfAtualizarTabela();
    abrirDialogo(gf.m.dlg);
    setTimeout(function () { try { gf.m.corpo.scrollTop = 0; } catch (e) { /* segue */ } }, 0);
  }

  /* ================================================================= GRÁFICOS NO CHAT (v0.97.0)
   * O que o painel de Gráficos faz, agora também conversando: a barra de ações embaixo de cada gráfico do chat (SVG, PNG, PNG alta resolução, CSV, copiar, ampliar, relatório em PDF,
   * receita, aparência), a galeria do panorama e os comandos escritos ("baixar em png", "adicionar ao relatório", "gerar relatório em pdf", "salvar receita X", "usar receita X").
   * O relatório (gf.rel) e as receitas (localStorage) são OS MESMOS do painel: o que entra por um aparece no outro. Tudo no aparelho; nada vai à IA nem à rede.
   * O motor (aparência em português, ajuste do último gráfico, panorama, resumo, leitura dos comandos) é shared/grafico-chat.mjs, testado em tests/grafico-chat.test.mjs. */
  function chNomeTabela() { var c = C(), d = c && c.docAtivo && c.docAtivo(); return d && d.nome ? d.nome : (gf.nomeTabela || ''); }
  function chItens(r) {   // gráficos de uma resposta do chat (um só, ou a galeria do panorama) no formato do relatório
    if (!r) return [];
    var fonte = chNomeTabela();
    if (r.galeria && r.galeria.length) return r.galeria.filter(function (g) { return g && g.svg; }).map(function (g) { return { titulo: String(g.titulo || g.pedido || 'Gráfico').slice(0, 120), fonte: fonte, svg: g.svg, csv: g.csv || '', texto: String(g.texto || ''), pedido: g.pedido || '' }; });
    if (r.svg) return [{ titulo: String((r.grafico && r.grafico.titulo) || r.pedidoGrafico || 'Gráfico').slice(0, 120), fonte: fonte, svg: r.svg, csv: r.csv || '', texto: String(r.texto || ''), pedido: r.pedidoGrafico || '' }];
    return [];
  }
  function chRelAdicionar(itens) {   // devolve o texto do resultado; repetido não entra duas vezes; no máximo 40
    var novos = 0, rep = 0, cheio = 0;
    itens.forEach(function (it) {
      if (!it || !it.svg) return;
      if (gf.rel.some(function (x) { return x.svg === it.svg; })) { rep++; return; }
      if (gf.rel.length >= 40) { cheio++; return; }
      gf.rel.push(it); novos++;
    });
    gfRelDesenhar(); gfRelBotaoPrevia();
    var t = novos ? (novos === 1 ? 'Adicionei 1 gráfico ao relatório' : 'Adicionei ' + novos + ' gráficos ao relatório') + ' (agora são ' + gf.rel.length + ').' : (rep ? 'Esse gráfico já estava no relatório (' + gf.rel.length + ').' : 'Não havia gráfico para adicionar.');
    if (novos && rep) t += ' ' + rep + ' já estava' + (rep === 1 ? '' : 'm') + ' lá.';
    if (cheio) t += ' O relatório tem o limite de 40 gráficos: gere o PDF ou limpe o relatório.';
    if (novos || rep) t += ' Para o PDF: “gerar relatório em pdf”.';
    return t;
  }
  function chRelGerar(op) {   // Promise<string>
    op = op || {};
    if (!gf.rel.length) return Promise.resolve('O relatório está vazio. Faça um gráfico e escreva “adicionar ao relatório” (ou use o botão embaixo dele).');
    var titulo = String(op.titulo || '').trim() || 'Relatório de gráficos', n = gf.rel.length;
    return rpGerar(gf.rel, { titulo: titulo, umPorPagina: !!op.umPorPagina, notas: op.notas !== false }).then(function (blob) {
      baixarBlob(blob, rpNomeArquivo(titulo));
      return 'Relatório em PDF gerado neste aparelho (' + n + (n === 1 ? ' gráfico' : ' gráficos') + ') e enviado para download.';
    }, function (e) {
      return 'Não consegui gerar o PDF' + (e && e.message === 'jspdf' ? ' (a biblioteca de PDF não carregou; abra o site publicado).' : ': ' + (e && e.message ? e.message : e));
    });
  }
  function chAmpliar(svg, alt) {
    var url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })), z = null;
    var fecha = function () { if (z) z.remove(); z = null; document.removeEventListener('keydown', tecla, true); try { URL.revokeObjectURL(url); } catch (e) { /* segue */ } };
    var tecla = function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fecha(); } };
    z = h('div', { class: 'ft-zoom', role: 'dialog', 'aria-label': 'Gráfico ampliado', on: { click: fecha } }, [
      h('button', { type: 'button', class: 'ft-btn ft-zoom-x', text: 'Fechar ✕', 'aria-label': 'Fechar o gráfico ampliado', on: { click: function (e) { e.stopPropagation(); fecha(); } } }),
      h('img', { src: url, alt: alt || 'Gráfico ampliado' })]);
    z.style.zIndex = '2147483000';
    document.addEventListener('keydown', tecla, true);
    document.body.appendChild(z);
  }
  // ---- receitas: as mesmas do painel (localStorage). A receita do chat guarda o pedido pronto (com a cláusula de aparência); a do painel guarda tipo + campos. ----
  function chReceitaAchar(nome) { var k = norm(nome); return gfReceitasLer().filter(function (x) { return norm(x.nome) === k; })[0] || null; }
  function chPedidoDeReceita(rec) {
    if (!rec) return '';
    if (rec.pedido) return rec.pedido;
    var t = TIPOS.filter(function (x) { return x.r === rec.tipo; })[0], c = rec.campos || {}; if (!t) return '';
    var o = {}, n = parseInt(c.topn, 10), fx = parseInt(c.faixa, 10), oc = parseInt(c.ocultar, 10), ap = {};
    if (c.meta) o.meta = c.meta; if (c.c) o.c = c.c;
    var fl = String(c.filtro || '').split(';').map(function (x) { return x.trim(); }).filter(Boolean); if (fl.length) o.filtros = fl;
    if (n > 0) o.top = { n: n, dir: c.topdir || 'desc' };
    if (fx > 0) o.faixa = fx; if (c.per) o.per = c.per; if (c.met) o.m = c.met; if (c.pct === true) o.pct = true; if (oc > 0) o.ocultar = oc;
    if (c.apPaleta) ap.paleta = c.apPaleta; if (c.apTema) ap.tema = c.apTema; if (c.apTamanho) ap.tamanho = c.apTamanho; if (c.apOrient) ap.orientacao = c.apOrient;
    if (c.apOrdem) ap.ordem = c.apOrdem; if (c.apValores) ap.valores = c.apValores; if (c.apLegenda === true) ap.legenda = false;
    if (gfAprNum(c.apMin)) ap.ymin = c.apMin; if (gfAprNum(c.apMax)) ap.ymax = c.apMax;
    if (Object.keys(ap).length) o.ap = ap;
    return gfPedido(t, c.a || '', c.b || '', c.titulo || '', o, gf.perfil || null).pedido;
  }
  function chReceitaSalvar(nome, r) {   // devolve o texto do resultado
    var pedido = r && r.pedidoGrafico ? String(r.pedidoGrafico) : '';
    if (!pedido) return 'Faça um gráfico antes: a receita guarda o pedido usado (tipo, colunas e aparência), nunca os dados da tabela.';
    var nova = gfReceitaLimpar({ nome: nome, pedido: pedido, campos: {} });
    if (!nova) return 'Não consegui montar a receita. Dê um nome curto, como “salvar receita Atendimentos por bairro”.';
    if (!gfReceitasGuardar(gfReceitasAtualizar(gfReceitasLer(), nova))) return 'Este navegador não deixou guardar a receita (armazenamento bloqueado).';
    gfReceitasDesenhar();
    return 'Receita “' + nova.nome + '” salva neste aparelho. Na próxima tabela do mesmo modelo, escreva “usar receita ' + nova.nome + '”. Ela guarda só o pedido, nunca os dados.';
  }
  function chReceitaLista() {
    var l = gfReceitasLer();
    if (!l.length) return 'Nenhuma receita salva ainda. Faça um gráfico e escreva “salvar receita” e um nome.';
    return 'Receitas salvas neste aparelho (' + l.length + '):\n' + l.map(function (x) { return '- ' + x.nome + ' · ' + (x.tipo || 'pedido escrito'); }).join('\n') + '\n\nPara usar: “usar receita” e o nome.';
  }
  // ---- comandos escritos no chat: devolve null se não é comando (o fluxo segue) ou uma Promise<string> com o texto da resposta ----
  function graficoComando(r, texto) {
    var P0 = P(), api = P0 && P0.grafico && P0.grafico.chat, cm = api && api.comando ? api.comando(texto) : null;
    if (!cm) return null;
    var itens = chItens(r), pan = !!(r && r.galeria && r.galeria.length), temG = itens.length > 0, a = cm.acao;
    var ok = function (t) { return Promise.resolve(t); };
    var usar = 'Faça um gráfico primeiro.';
    if (a === 'receita-listar') return ok(chReceitaLista());
    if (a === 'receita-salvar') return temG ? ok(chReceitaSalvar(cm.nome, r)) : null;
    if (a === 'receita-apagar') { var ra = chReceitaAchar(cm.nome); if (!ra) return null; gfReceitasGuardar(gfReceitasLer().filter(function (x) { return norm(x.nome) !== norm(ra.nome); })); gfReceitasDesenhar(); return ok('Receita “' + ra.nome + '” apagada.'); }
    if (a === 'receita-usar') {
      var ru = chReceitaAchar(cm.nome); if (!ru) return null;
      var pd = chPedidoDeReceita(ru), c = C();
      if (!pd) return ok('Não consegui montar o pedido da receita “' + ru.nome + '”.');
      if (!(c && c.docAtivo && c.docAtivo())) return ok('Anexe a tabela primeiro e escreva de novo “usar receita ' + ru.nome + '”.');
      setTimeout(function () { try { c.enviar(pd); } catch (e) { /* segue */ } }, 0);
      return ok('Usando a receita “' + ru.nome + '” na tabela anexada…');
    }
    if (a === 'relatorio-limpar') { if (!gf.rel.length) return null; var q = gf.rel.length; gf.rel = []; gfRelDesenhar(); gfRelBotaoPrevia(); return ok('Relatório limpo (' + q + (q === 1 ? ' gráfico saiu' : ' gráficos saíram') + ').'); }
    if (a === 'relatorio-ver') { if (!gf.rel.length) return null; return ok('O relatório tem ' + gf.rel.length + (gf.rel.length === 1 ? ' gráfico' : ' gráficos') + ':\n' + gf.rel.map(function (x, i) { return (i + 1) + '. ' + x.titulo; }).join('\n') + '\n\nPara o PDF: “gerar relatório em pdf”.'); }
    if (a === 'relatorio-gerar') { if (!gf.rel.length && !temG) return null; if (!gf.rel.length) chRelAdicionar(itens); return chRelGerar(cm); }
    if (!temG) return null;
    if (a === 'relatorio-add') {
      if (pan && !cm.todos) return ok('O panorama tem ' + itens.length + ' gráficos. Escreva “adicionar todos ao relatório” ou use o botão “+ Relatório” de cada um.');
      return ok(chRelAdicionar(itens));
    }
    if (pan) return ok('O panorama tem vários gráficos: use os botões embaixo de cada um (PNG, SVG, CSV, ampliar), ou peça um gráfico só.');
    var g = r;
    if (a === 'png' || a === 'png4' || a === 'svg' || a === 'csv') {
      if (a === 'csv' && !g.csv) return ok('Este gráfico não tem dados para CSV.');
      return gfBaixar(g, a).then(function () { return 'Pronto: ' + (a === 'svg' ? 'SVG' : a === 'csv' ? 'CSV' : a === 'png4' ? 'PNG em alta resolução' : 'PNG') + ' enviado para download.'; }, function (e) { return 'Não consegui baixar: ' + (e && e.message ? e.message : e); });
    }
    if (a === 'copiar') return gfCopiarPng(g).then(function () { return 'Imagem copiada. É só colar no Word, no WhatsApp ou onde quiser.'; }, function (e) { return 'Não consegui copiar: ' + (e && e.message ? e.message : e); });
    if (a === 'ampliar') { chAmpliar(g.svg, (g.grafico && g.grafico.titulo) || 'Gráfico'); return ok('Gráfico ampliado. Esc fecha.'); }
    return null;
  }
  // ---- aparência pelo chat: as escolhas viram uma frase em português ("agora em tons frios, tema escuro"), que o motor lê e aplica ao último gráfico ----
  var CH_PALETAS = { '': '', daltonismo: 'para daltônicos', suave: 'paleta suave', frio: 'em tons frios', quente: 'em tons quentes', cinza: 'em escala de cinza', executivo: 'paleta executiva', vibrante: 'paleta vibrante', pastel: 'em paleta pastel', oceano: 'paleta oceano', floresta: 'paleta floresta', 'por-do-sol': 'paleta por do sol', divergente: 'paleta divergente' };
  function chFraseAparencia(v) {
    var p = [];
    if (v.paleta && CH_PALETAS[v.paleta]) p.push(CH_PALETAS[v.paleta]);
    if (v.tema === 'escuro') p.push('tema escuro'); else if (v.tema === 'alto-contraste') p.push('alto contraste'); else if (v.tema === 'claro') p.push('tema claro');
    if (v.orientacao) p.push('na ' + v.orientacao);
    if (v.ordem === 'valor') p.push('do maior para o menor'); else if (v.ordem === 'valor-asc') p.push('do menor para o maior'); else if (v.ordem === 'az') p.push('em ordem alfabética');
    if (v.valores === 'sim') p.push('mostrando os valores'); else if (v.valores === 'nao') p.push('sem valores');
    if (v.legenda === 'nao') p.push('sem legenda');
    return p.length ? 'agora ' + p.join(' e ') : '';
  }
  function chAparenciaPainel() {
    var campos = {}, sel = function (chave, rotulo, ops) {
      var s = h('select', { 'aria-label': rotulo }, ops.map(function (o) { return h('option', { value: o[0], text: o[1] }); }));
      s.addEventListener('change', function () { campos[chave] = s.value; });
      return h('label', { class: 'ft-info', style: 'display:flex;flex-direction:column;gap:3px;min-width:140px' }, [rotulo, s]);
    };
    var pal = [['', 'Como está']].concat(Object.keys(CH_PALETAS).filter(Boolean).map(function (k) { return [k, CH_PALETAS[k].replace(/^(?:em |para |paleta )/, '')]; }));
    var linha = h('div', { class: 'ft-linha' }, [
      sel('paleta', 'Cores', pal), sel('tema', 'Tema', [['', 'Como está'], ['claro', 'Claro'], ['escuro', 'Escuro'], ['alto-contraste', 'Alto contraste']]),
      sel('orientacao', 'Barras', [['', 'Como está'], ['horizontal', 'Na horizontal'], ['vertical', 'Na vertical']]),
      sel('ordem', 'Ordem', [['', 'Como está'], ['valor', 'Maior para menor'], ['valor-asc', 'Menor para maior'], ['az', 'Alfabética']]),
      sel('valores', 'Valores nas barras', [['', 'Como está'], ['sim', 'Mostrar'], ['nao', 'Esconder']]), sel('legenda', 'Legenda', [['', 'Como está'], ['nao', 'Sem legenda']])]);
    var ap = h('button', { type: 'button', class: 'ft-btn pri', text: 'Aplicar ao gráfico', on: { click: function () {
      var f = chFraseAparencia(campos), c = C(); if (!f) { aviso('Escolha pelo menos uma opção.'); return; }
      if (c && c.enviar) c.enviar(f); } } });
    return h('details', { class: 'ft-ajustes' }, [h('summary', { text: 'Aparência' }), linha, ap]);
  }
  function chReceitaCampo(r) {
    var nome = h('input', { type: 'text', autocomplete: 'off', maxlength: '60', placeholder: 'Nome da receita', 'aria-label': 'Nome da receita' });
    nome.style.cssText = 'min-height:36px;padding:0 10px;border-radius:9px;border:1px solid var(--bd2);background:var(--bg);color:var(--t);font:14px var(--hud);flex:1;min-width:160px';
    var msg = h('p', { class: 'ft-info', role: 'status', 'aria-live': 'polite' });
    var salvar = h('button', { type: 'button', class: 'ft-btn', text: 'Salvar receita', on: { click: function () { msg.textContent = chReceitaSalvar(nome.value.trim() || 'Receita', r); } } });
    return h('details', { class: 'ft-ajustes' }, [h('summary', { text: 'Salvar como receita' }), h('div', { class: 'ft-linha' }, [nome, salvar]), msg]);
  }
  // Barra do gráfico (ou do panorama) no chat: mesmos botões da prévia do painel.
  function graficoBarra(r) {
    var itens = chItens(r); if (!itens.length) return null;
    var pan = !!(r.galeria && r.galeria.length), b = function (t, f, cl) { return h('button', { type: 'button', class: cl || '', text: t, on: { click: f } }); };
    var barra = h('div', { class: 'ac', role: 'group', 'aria-label': pan ? 'Ações do panorama' : 'Ações do gráfico' }), estado = h('p', { class: 'ft-info', role: 'status', 'aria-live': 'polite' });
    var dizer = function (t) { estado.textContent = t; };
    var falha = function (e) { dizer('Não consegui: ' + (e && e.message ? e.message : e)); };
    if (!pan) {
      [['svg', 'Baixar SVG'], ['png', 'Baixar PNG'], ['png4', 'PNG alta resolução']].forEach(function (f) { barra.appendChild(b(f[1], function () { dizer(''); gfBaixar(r, f[0]).catch(falha); })); });
      if (r.csv) barra.appendChild(b('Baixar CSV', function () { dizer(''); gfBaixar(r, 'csv').catch(falha); }));
      if (navigator.clipboard && navigator.clipboard.write && window.ClipboardItem) barra.appendChild(b('Copiar imagem', function () { gfCopiarPng(r).then(function () { dizer('Imagem copiada. É só colar no Word, no WhatsApp ou onde quiser.'); }).catch(falha); }));
      barra.appendChild(b('Ampliar', function () { chAmpliar(r.svg, (r.grafico && r.grafico.titulo) || 'Gráfico'); }));
    }
    var add = b(pan ? '+ Todos ao relatório' : '+ Relatório', function () { dizer(chRelAdicionar(itens)); atualizar(); }, 'pri');
    var atualizar = function () { var ja = itens.every(function (it) { return gf.rel.some(function (x) { return x.svg === it.svg; }); }); add.textContent = ja ? '✓ No relatório' : (pan ? '+ Todos ao relatório' : '+ Relatório'); add.disabled = ja; };
    barra.appendChild(add); atualizar();
    barra.appendChild(b('Relatório em PDF', function () { if (!gf.rel.length) chRelAdicionar(itens); atualizar(); dizer('Montando o PDF neste aparelho…'); chRelGerar({}).then(dizer); }));
    var env = h('div', {}, [barra, estado]);
    if (r.pedidoGrafico) env.appendChild(chReceitaCampo(r));
    env.appendChild(chAparenciaPainel());
    return env;
  }
  // Galeria do panorama: uma miniatura por gráfico (toque para ampliar), cada uma com PNG e relatório.
  function graficoGaleria(r) {
    if (!r || !r.galeria || !r.galeria.length) return null;
    var g = h('div', { class: 'ft-hist', role: 'group', 'aria-label': 'Gráficos do panorama', style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px;margin:12px 0' });
    r.galeria.forEach(function (x) {
      if (!x || !x.svg) return;
      var url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(x.svg), tit = String(x.titulo || 'Gráfico');
      var img = h('img', { src: url, alt: 'Gráfico: ' + tit, loading: 'lazy', title: 'Toque para ampliar', tabindex: '0', role: 'button' });
      img.style.cssText = 'display:block;width:100%;height:auto;background:#fff;border-radius:8px;cursor:zoom-in';
      img.addEventListener('click', function () { chAmpliar(x.svg, tit); });
      img.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); chAmpliar(x.svg, tit); } });
      var item = chItens({ galeria: [x] })[0];
      var png = h('button', { type: 'button', text: 'PNG', 'aria-label': 'Baixar PNG: ' + tit, on: { click: function () { gfBaixar({ svg: x.svg, grafico: { titulo: tit } }, 'png').catch(function (e) { aviso('Não consegui baixar: ' + (e && e.message ? e.message : e)); }); } } });
      var rel = h('button', { type: 'button', text: '+ Relatório', 'aria-label': 'Adicionar ao relatório: ' + tit, on: { click: function () { aviso(chRelAdicionar([item])); } } });
      g.appendChild(h('figure', { style: 'margin:0' }, [img, h('figcaption', { class: 'ft-info', text: tit }), h('div', { class: 'ac' }, [png, rel])]));
    });
    return g;
  }

  /* ================================================================= BUSCAR (pessoa e curso) */
  // Aba "Buscar" da Central de Gráficos: lê as planilhas do CAS e da Repercussão neste aparelho e acha tudo de uma pessoa ou de um curso.
  // A lógica é Paulus.cadastroBusca (shared/consulta-cadastro.mjs, testada). Aqui: ler o arquivo, desenhar a tela e baixar o resultado.
  // As planilhas ficam só na memória desta página: fechar ou recarregar apaga. Nada vai à IA nem à rede.
  var bu = { ui: {}, fontes: [], ind: null, vista: null, pendente: '', xlsx: null, texto: '', opPdf: { completa: true, cpf: true, contato: true } };

  function buApi() { var p = P(); return p && p.cadastroBusca ? p.cadastroBusca : null; }
  var xlsxPromessa = null;
  function carregarXlsx() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (xlsxPromessa) return xlsxPromessa;
    xlsxPromessa = new Promise(function (ok, falha) {
      var sc = document.createElement('script');
      sc.src = BASE + 'xlsx.bundle.js'; sc.async = true;
      sc.onload = function () { window.XLSX ? ok(window.XLSX) : falha(new Error('xlsx')); };
      sc.onerror = function () { falha(new Error('xlsx')); };
      document.head.appendChild(sc);
    }).catch(function (e) { xlsxPromessa = null; throw e; });
    return xlsxPromessa;
  }
  function buLerArquivo(f) {
    return carregarXlsx().then(function (X) {
      var ler = /\.(csv|tsv|txt)$/i.test(f.name || '') ? f.text().then(function (t) { return X.read(t, { type: 'string', raw: true }); }) : f.arrayBuffer().then(function (b) { return X.read(b, { type: 'array', cellDates: false, raw: true }); });
      return ler.then(function (wb) {
        return { nome: f.name, abas: wb.SheetNames.map(function (n) { return { nome: n, linhas: X.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '', raw: true }) }; }) };
      });
    });
  }
  function buMsg(t, erro) { var u = bu.ui; if (!u.estado) return; u.estado.textContent = t; u.estado.className = 'ft-estado' + (erro === true ? ' erro' : erro === false ? ' ok' : ''); }

  function buAdicionar(lista) {
    var tabs = (lista || []).filter(ehTabela);
    if (!tabs.length) { buMsg('Escolha planilhas (.xlsx, .xls, .ods, .csv, .tsv ou .txt).', true); return; }
    if (!buApi()) { buMsg('Entre no Paulus e tente de novo.', true); return; }
    buMsg('Lendo ' + tabs.length + (tabs.length === 1 ? ' planilha' : ' planilhas') + '...');
    var feitos = [];
    tabs.reduce(function (cadeia, f) {
      return cadeia.then(function () {
        if (f.size > 60 * 1048576) { buMsg(f.name + ': maior que 60 MB, ficou de fora.', true); return null; }
        return buLerArquivo(f).then(function (d) { bu.fontes = bu.fontes.filter(function (x) { return x.nome !== d.nome; }); bu.fontes.push(d); feitos.push(d.nome); }, function () { buMsg('Não consegui ler ' + f.name + '.', true); });
      });
    }, Promise.resolve()).then(function () { buReindexar(); if (feitos.length) buMsg('Lido: ' + feitos.join(', ') + '.', false); if (bu.pendente && bu.ind) { var q = bu.pendente; bu.pendente = ''; buPesquisar(q); } });
  }
  function buReindexar() {
    var api = buApi(), u = bu.ui;
    bu.ind = null; bu.vista = null;
    if (bu.fontes.length && api) { try { bu.ind = api.indexar(bu.fontes); } catch (e) { bu.ind = null; buMsg('Li o arquivo, mas não reconheci pessoas nele (precisa de uma coluna de nome).', true); } }
    buDesenharArquivos();
    buResultadoVazio();
    u.resumo.textContent = bu.ind ? api.resumoTexto(bu.ind) : '';
    u.avisos.textContent = bu.ind && bu.ind.avisos.length ? bu.ind.avisos.join(' ') : '';
    [u.q, u.ir].forEach(function (e) { e.disabled = !bu.ind; });
  }
  function buResultadoVazio() {
    var u = bu.ui; if (!u.resultado) return; u.resultado.textContent = '';
    u.resultado.appendChild(h('p', { class: 'ft-vazio', text: 'Os resultados aparecem aqui. Toda ficha, curso ou lista pode ser baixada em PDF, planilha (.xlsx) ou .csv.' }));
  }
  function buDesenharArquivos() {
    var u = bu.ui; u.arqs.textContent = '';
    if (!bu.fontes.length) { u.arqs.appendChild(h('p', { class: 'ft-vazio', text: 'Nenhuma planilha lida ainda. Escolha o cadastro do CAS e/ou o Relatório de Repercussão (pode ser mais de um arquivo).' })); return; }
    bu.fontes.forEach(function (f, i) {
      u.arqs.appendChild(h('div', { class: 'ft-chip' }, [h('span', { text: f.nome + ' · ' + f.abas.length + ' abas' }), h('button', { type: 'button', 'aria-label': 'Tirar ' + f.nome, text: '✕', on: { click: function () { bu.fontes.splice(i, 1); buReindexar(); } } })]));
    });
  }

  // ---- resultado na tela
  function buTitulo(t) { return h('h4', { class: 'bu-tit', text: t }); }
  function buBotaoPessoa(p, extra) {
    var sub = (p.papeis || []).join(', ') + (p.cursos && p.cursos.length ? ' · ' + p.cursos.slice(0, 3).join(', ') + (p.cursos.length > 3 ? '…' : '') : '') + (extra ? ' · ' + extra : '');
    return h('button', { type: 'button', class: 'bu-item', on: { click: function () { buAbrirPessoa(p.chave); } } }, [h('strong', { text: p.nome }), h('span', { text: sub })]);
  }
  function buBotaoCurso(c) {
    return h('button', { type: 'button', class: 'bu-item', on: { click: function () { buAbrirCurso(c.chave); } } }, [h('strong', { text: c.nome }), h('span', { text: c.total + ' participante(s) · ' + c.cursando + ' cursando · ' + c.concluido + ' concluído(s)' })]);
  }
  function buVoltarBtn() { return h('button', { type: 'button', class: 'ft-btn peq', text: '← Voltar à lista', on: { click: function () { if (bu.ultima) buMostrarBusca(bu.ultima); else bu.ui.resultado.textContent = ''; } } }); }

  function buMostrarBusca(r) {
    var u = bu.ui, sec = u.resultado; sec.textContent = ''; bu.ultima = r; bu.vista = null;
    if (!r || r.tipo === 'vazio') { sec.appendChild(h('p', { class: 'ft-vazio', text: 'Nada encontrado para "' + (r ? r.consulta : '') + '". Tente só o sobrenome, o CPF/NIS, ou "cursos" para ver todos.' })); return; }
    if (r.pessoas.length || r.cursos.length) sec.appendChild(buAcoesLista(r));
    if (r.campo) sec.appendChild(h('p', { class: 'ft-info', text: r.campo.total + ' pessoa(s) com ' + r.campo.campo + ' contendo "' + r.campo.valor + '"' + (r.campo.total > r.pessoas.length ? ' (mostrando ' + r.pessoas.length + ')' : '') + '.' }));
    if (r.pessoas.length) { sec.appendChild(buTitulo('Pessoas (' + r.pessoas.length + ')')); var l = h('div', { class: 'bu-lista' }); r.pessoas.forEach(function (p) { l.appendChild(buBotaoPessoa(p, p.valor)); }); sec.appendChild(l); }
    if (r.cursos.length) { sec.appendChild(buTitulo('Cursos (' + r.cursos.length + ')')); var l2 = h('div', { class: 'bu-lista' }); r.cursos.forEach(function (c) { l2.appendChild(buBotaoCurso(c)); }); sec.appendChild(l2); }
    if (r.pessoas.length === 1 && !r.cursos.length && !r.campo) buAbrirPessoa(r.pessoas[0].chave);
    else if (!r.pessoas.length && r.cursos.length === 1) buAbrirCurso(r.cursos[0].chave);
  }

  function buTabela(cab, linhas) {
    var t = h('table', { class: 'bu-tab' }), th = h('tr', {}, cab.map(function (c) { return h('th', { text: c }); }));
    t.appendChild(h('thead', {}, [th]));
    t.appendChild(h('tbody', {}, linhas.map(function (l) { return h('tr', {}, l.map(function (c) { return typeof c === 'object' && c ? h('td', {}, [c]) : h('td', { text: c == null ? '' : String(c) }); })); })));
    return h('div', { class: 'bu-rola' }, [t]);
  }
  function buNomeArquivo(base, ext) {
    var n = String(base || 'busca').replace(/[^\w\u00C0-\u00FF .\-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'busca';
    return n + ext;
  }
  function buBaixarBlob(blob, nome) {
    var url = URL.createObjectURL(blob), a = h('a', { href: url, download: nome, rel: 'noopener' });
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  function buCsv(aoa) {
    var esc = function (v) { v = String(v == null ? '' : v).replace(/\r?\n/g, ' '); return /[";]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    return '\uFEFF' + aoa.map(function (l) { return l.map(esc).join(';'); }).join('\r\n');
  }
  function buBaixarXlsx(abas, nome) {
    return carregarXlsx().then(function (X) {
      var wb = X.utils.book_new();
      abas.forEach(function (a) {
        var ws = X.utils.aoa_to_sheet(a.aoa), cols = [];
        a.aoa.forEach(function (l) { l.forEach(function (c, j) { cols[j] = Math.max(cols[j] || 8, Math.min(60, String(c == null ? '' : c).length + 2)); }); });
        ws['!cols'] = cols.map(function (w) { return { wch: w }; });
        X.utils.book_append_sheet(wb, ws, String(a.nome).replace(/[\\\/?*\[\]:]/g, ' ').slice(0, 31));
      });
      var out = X.write(wb, { bookType: 'xlsx', type: 'array' });
      buBaixarBlob(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), nome);
    });
  }
  function buCopiar(texto) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(texto);
    return Promise.reject(new Error('sem área de transferência'));
  }
  // ---- PDF dos resultados (montado neste aparelho com o jsPDF local; nada vai à rede)
  function buLarguras(cab, linhas, util) {
    var n = cab ? cab.length : ((linhas[0] || []).length || 1), pesos = [], j, i;
    for (j = 0; j < n; j++) {
      var mx = cab ? String(cab[j]).length : 0;
      for (i = 0; i < Math.min(linhas.length, 80); i++) mx = Math.max(mx, String(linhas[i][j] == null ? '' : linhas[i][j]).length);
      pesos.push(Math.min(Math.max(mx, 5), 34));
    }
    var soma = pesos.reduce(function (a, b) { return a + b; }, 0), min = Math.min(46, util / n / 1.6);
    var larg = pesos.map(function (q) { return Math.max(min, util * q / soma); });
    var tot = larg.reduce(function (a, b) { return a + b; }, 0);
    return larg.map(function (w) { return w * util / tot; });
  }
  function buDataArq() { var d = new Date(); return ('0' + d.getDate()).slice(-2) + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + d.getFullYear(); }
  function buPdfGerar(m) {
    return carregarJsPdf().then(function (JsPDF) {
      var paisagem = m.orientacao === 'paisagem';
      var doc = new JsPDF({ unit: 'pt', format: 'a4', orientation: paisagem ? 'landscape' : 'portrait', compress: true });
      var W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 40, util = W - 2 * M, FIM = H - 44, y = 0, PAD = 4, LH = 11.5, TAM = 9;
      var cel = function (v) { var t = pdfTexto(v); return t.length > 420 ? t.slice(0, 419) + '…' : t; };
      doc.setFillColor(7, 56, 72); doc.rect(0, 0, W, 66, 'F');
      doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(17);
      var tl = doc.splitTextToSize(cel(m.titulo) || 'Resultado', util).slice(0, 2); doc.text(tl, M, 29);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
      var hoje = new Date(), quando = ('0' + hoje.getDate()).slice(-2) + '/' + ('0' + (hoje.getMonth() + 1)).slice(-2) + '/' + hoje.getFullYear();
      doc.text(doc.splitTextToSize(cel(m.subtitulo) + (m.subtitulo ? ' · ' : '') + quando, util).slice(0, 1), M, tl.length > 1 ? 58 : 49);
      y = 66 + 22;
      function nova() { doc.addPage(); y = M; }
      function tituloSecao(t) {
        if (y + 46 > FIM) nova();
        doc.setTextColor(7, 56, 72); doc.setFont('helvetica', 'bold'); doc.setFontSize(11);
        var l = doc.splitTextToSize(cel(t), util).slice(0, 2); doc.text(l, M, y + 10); y += l.length * 14 + 2;
        doc.setDrawColor(7, 56, 72); doc.setLineWidth(0.6); doc.line(M, y, M + util, y); y += 6;
      }
      (m.secoes || []).forEach(function (sec) {
        tituloSecao(sec.titulo);
        if (sec.tipo === 'texto') {
          doc.setTextColor(51, 65, 85); doc.setFont('helvetica', 'normal'); doc.setFontSize(TAM);
          doc.splitTextToSize(cel(sec.texto), util).forEach(function (l) { if (y + LH > FIM) nova(); doc.text(l, M, y + 9); y += LH; });
          y += 10; return;
        }
        var pares = sec.tipo === 'pares', cab = pares ? null : sec.cab, linhas = sec.linhas || [];
        var larg = pares ? [util * 0.3, util * 0.7] : buLarguras(cab, linhas, util);
        function cabeca() {
          doc.setFillColor(226, 236, 240); doc.rect(M, y, util, LH + 2 * PAD, 'F');
          doc.setTextColor(7, 56, 72); doc.setFont('helvetica', 'bold'); doc.setFontSize(TAM);
          var x = M; cab.forEach(function (c, j) { doc.text(doc.splitTextToSize(cel(c), larg[j] - 2 * PAD).slice(0, 1), x + PAD, y + PAD + 8.5); x += larg[j]; });
          y += LH + 2 * PAD;
        }
        if (cab) { if (y + 2 * (LH + 2 * PAD) > FIM) nova(); cabeca(); }
        doc.setFontSize(TAM);
        linhas.forEach(function (l, i) {
          doc.setFont('helvetica', 'normal');
          var cols = larg.map(function (w, j) {
            var ls = doc.splitTextToSize(cel(l[j]), w - 2 * PAD);
            if (ls.length > 6) { ls = ls.slice(0, 6); ls[5] = ls[5].replace(/\s*\S{0,3}$/, '') + '…'; }
            return ls;
          });
          var alt = Math.max.apply(null, cols.map(function (c) { return c.length; }).concat([1])) * LH + 2 * PAD;
          if (y + alt > FIM) { nova(); if (cab) cabeca(); }
          if (i % 2) { doc.setFillColor(245, 248, 250); doc.rect(M, y, util, alt, 'F'); }
          var x = M;
          cols.forEach(function (c, j) {
            doc.setFont('helvetica', pares && j === 0 ? 'bold' : 'normal'); doc.setTextColor(pares && j === 0 ? 71 : 30, pares && j === 0 ? 85 : 41, pares && j === 0 ? 105 : 59);
            doc.text(c, x + PAD, y + PAD + 8.5); x += larg[j];
          });
          y += alt;
        });
        doc.setDrawColor(203, 213, 225); doc.setLineWidth(0.4); doc.line(M, y, M + util, y);
        y += 16;
      });
      var n = doc.getNumberOfPages();
      for (var pg = 1; pg <= n; pg++) {
        doc.setPage(pg); doc.setTextColor(100, 116, 139); doc.setFont('helvetica', 'normal'); doc.setFontSize(8);
        doc.text('Gerado neste aparelho pelo Paulus · contém dados pessoais: sigilo profissional, guarde e compartilhe com cuidado', M, H - 22);
        doc.text('Página ' + pg + ' de ' + n, W - M, H - 22, { align: 'right' });
      }
      return doc.output('blob');
    });
  }
  function buPdfBaixar(modelo, base, btn, avisar, op) {
    var say = avisar || buMsg, rot = btn ? btn.textContent : '', m = null;
    try { m = modelo(op || bu.opPdf); } catch (e) { m = null; }
    if (!m) { say('Não há o que colocar no PDF.', true); return; }
    if (btn) { btn.disabled = true; btn.textContent = 'Gerando PDF…'; }
    buPdfGerar(m).then(function (b) { buBaixarBlob(b, buNomeArquivo(base + ' ' + buDataArq(), '.pdf')); say('PDF gerado neste aparelho. Ele traz dados pessoais: guarde e compartilhe com cuidado.', false); },
      function () { say('Não consegui gerar o PDF.', true); }).then(function () { if (btn) { btn.disabled = false; btn.textContent = rot; } });
  }
  // opções do PDF (valem para ficha, curso e lista): ficha completa ou resumida; com ou sem documentos e contato
  function buOpcoesPdf(comCompleta) {
    var caixa = function (rot, chave) {
      var c = h('input', { type: 'checkbox' }); c.checked = !!bu.opPdf[chave];
      c.addEventListener('change', function () { bu.opPdf[chave] = c.checked; });
      return h('label', { class: 'bu-op' }, [c, h('span', { text: rot })]);
    };
    return h('div', { class: 'ft-linha bu-ops', role: 'group', 'aria-label': 'Opções do PDF' }, (comCompleta ? [caixa('Ficha completa (todos os registros)', 'completa')] : []).concat([caixa('Incluir CPF e documentos', 'cpf'), caixa('Incluir telefone e contato', 'contato')]));
  }
  function buAcoes(abas, csvAoa, texto, base, pdf, comCompleta) {
    var falha = function () { buMsg('Não consegui gerar o arquivo.', true); };
    var bpdf = h('button', { type: 'button', class: 'ft-btn pri peq', text: 'Baixar PDF' });
    bpdf.addEventListener('click', function () { buPdfBaixar(pdf, base, bpdf); });
    return h('div', {}, [h('div', { class: 'ft-linha' }, [
      buVoltarBtn(), bpdf,
      h('button', { type: 'button', class: 'ft-btn peq', text: 'Baixar planilha (.xlsx)', on: { click: function () { buBaixarXlsx(abas, buNomeArquivo(base, '.xlsx')).then(function () { buMsg('Planilha gerada neste aparelho.', false); }, falha); } } }),
      h('button', { type: 'button', class: 'ft-btn peq', text: 'Baixar .csv', on: { click: function () { buBaixarBlob(new Blob([buCsv(csvAoa)], { type: 'text/csv;charset=utf-8' }), buNomeArquivo(base, '.csv')); } } }),
      h('button', { type: 'button', class: 'ft-btn peq', text: 'Copiar texto', on: { click: function () { buCopiar(texto).then(function () { buMsg('Texto copiado.', false); }, function () { buMsg('Este navegador não deixou copiar.', true); }); } } })
    ]), buOpcoesPdf(comCompleta)]);
  }
  // lista de uma busca: PDF, planilha e .csv da lista inteira (refaz a busca sem o limite da tela)
  function buAcoesLista(r) {
    var api = buApi(), falha = function () { buMsg('Não consegui gerar o arquivo.', true); };
    var completa = function () { var c = null; try { c = api.comando(bu.ind, bu.texto || r.consulta, 5000); } catch (e) { c = null; } return c && c.tipo !== 'vazio' ? c : r; };
    var base = 'Busca - ' + r.consulta;
    var bpdf = h('button', { type: 'button', class: 'ft-btn pri peq', text: 'Baixar lista em PDF' });
    bpdf.addEventListener('click', function () { buPdfBaixar(function (op) { return api.listaPdf(completa(), op); }, base, bpdf); });
    var abas = function () { return api.listaAbas(completa(), bu.opPdf).map(function (a) { return { nome: a.nome, aoa: [a.cab].concat(a.linhas) }; }); };
    return h('div', {}, [h('div', { class: 'ft-linha' }, [bpdf,
      h('button', { type: 'button', class: 'ft-btn peq', text: 'Baixar planilha (.xlsx)', on: { click: function () { var a = abas(); if (!a.length) return; buBaixarXlsx(a, buNomeArquivo(base, '.xlsx')).then(function () { buMsg('Planilha gerada neste aparelho.', false); }, falha); } } }),
      h('button', { type: 'button', class: 'ft-btn peq', text: 'Baixar .csv', on: { click: function () { var a = abas(); if (a.length) buBaixarBlob(new Blob([buCsv(a[0].aoa)], { type: 'text/csv;charset=utf-8' }), buNomeArquivo(base, '.csv')); } } })
    ]), buOpcoesPdf(false)]);
  }

  /* ---- a mesma busca DENTRO DO CHAT: botões de PDF, planilha e .csv, nomes clicáveis e abrir na aba.
   * A resposta do chat (shared/busca-chat.mjs) traz `cadastro` (tipo ficha/curso/lista, chave, itens) e, fora do JSON, `indice` e `resultado`.
   * Tudo roda neste aparelho, com o mesmo jsPDF/xlsx da aba; nada vai à IA nem à rede. */
  function buAvisar(t, erro) { aviso(t); buMsg(t, erro); }
  function buModeloChat(r) {
    var api = buApi(), ind = r && r.indice, cad = r && r.cadastro; if (!api || !ind || !cad) return null;
    if (cad.tipo === 'ficha') {
      var f = api.ficha(ind, cad.chave); if (!f) return null;
      var aoa = api.fichaAoa(f);
      return { rotulo: 'ficha', base: 'Ficha - ' + f.nome, abas: function () { return [{ nome: 'Ficha', aoa: aoa }]; }, csv: function () { return aoa; }, texto: api.fichaTexto(f), pdf: function (op) { return api.fichaPdf(api.ficha(ind, cad.chave), op); }, completa: true };
    }
    if (cad.tipo === 'curso') {
      var c = api.curso(ind, cad.chave); if (!c) return null;
      var abasC = api.cursoAbas(c);
      return { rotulo: 'curso', base: 'Curso - ' + c.nome, abas: function () { return abasC; }, csv: function () { return abasC[0].aoa; }, texto: api.cursoTexto(c), pdf: function (op) { return api.cursoPdf(api.curso(ind, cad.chave), op); }, completa: false };
    }
    var lista = r.resultado; if (!lista || lista.tipo === 'vazio') return null;
    var abasL = function (op) { return api.listaAbas(lista, op).map(function (a) { return { nome: a.nome, aoa: [a.cab].concat(a.linhas) }; }); };
    return { rotulo: 'lista', base: 'Busca - ' + lista.consulta, abas: abasL, csv: function (op) { var a = abasL(op); return a.length ? a[0].aoa : []; }, texto: r.texto, pdf: function (op) { return api.listaPdf(lista, op); }, completa: false };
  }
  // formato: 'pdf' | 'xlsx' | 'csv'; op: opções deste download (padrão: as caixas marcadas); btn: botão a travar enquanto gera (opcional)
  function buBaixarModelo(m, formato, btn, op) {
    op = op || bu.opPdf;
    if (formato === 'pdf') { buPdfBaixar(m.pdf, m.base, btn, buAvisar, op); return; }
    var abas = m.abas(op);
    if (!abas.length) { buAvisar('Não há o que baixar.', true); return; }
    if (formato === 'xlsx') buBaixarXlsx(abas, buNomeArquivo(m.base, '.xlsx')).then(function () { buAvisar('Planilha gerada neste aparelho. Ela traz dados pessoais: guarde e compartilhe com cuidado.', false); }, function () { buAvisar('Não consegui gerar o arquivo.', true); });
    else { buBaixarBlob(new Blob([buCsv(m.csv(op))], { type: 'text/csv;charset=utf-8' }), buNomeArquivo(m.base, '.csv')); buAvisar('.csv gerado neste aparelho. Ele traz dados pessoais: guarde e compartilhe com cuidado.', false); }
  }
  // planilhas que o chat leu (anexadas) passam a valer também na aba, se ela ainda estiver vazia
  function buAtualizarEstadoUI() {
    var api = buApi(), u = bu.ui; if (!u.arqs) return;
    buDesenharArquivos();
    u.resumo.textContent = bu.ind && api ? api.resumoTexto(bu.ind) : '';
    u.avisos.textContent = bu.ind && bu.ind.avisos && bu.ind.avisos.length ? bu.ind.avisos.join(' ') : '';
    [u.q, u.ir].forEach(function (e) { e.disabled = !bu.ind; });
  }
  function buAdotar(fontes, ind) {
    if (bu.ind || !fontes || !fontes.length || !ind) return;
    bu.fontes = fontes.slice(); bu.ind = ind; buAtualizarEstadoUI();
  }
  function buAbrirNaAba(r) {
    buAdotar(r.fontesBusca, r.indice);
    abrirGraficos(); if (gf.irAba) gf.irAba(true);
    var cad = r.cadastro || {};
    if (!bu.ind || bu.ind !== r.indice) { buMsg('Esta resposta veio de outra planilha; escolha-a aqui na aba para ver o resultado.', true); return; }
    if (cad.tipo === 'ficha') buAbrirPessoa(cad.chave);
    else if (cad.tipo === 'curso') buAbrirCurso(cad.chave);
    else if (r.resultado) { bu.texto = cad.consulta || ''; if (bu.ui.q) bu.ui.q.value = bu.texto; buMostrarBusca(r.resultado); }
  }
  function buBarraChat(r) {
    var m = buModeloChat(r), cad = r && r.cadastro; if (!m || !cad) return null;
    buAdotar(r.fontesBusca, r.indice);
    var caixa = h('div', { class: 'bu-chat' });
    if (cad.itens && cad.itens.length) {
      var rotChips = cad.tipo === 'curso' ? 'Participantes' : cad.tipo === 'ficha' ? 'Família e cursos' : 'Abrir';
      var chips = h('div', { class: 'ac bu-chips', role: 'group', 'aria-label': rotChips + ' (toque para abrir)' });
      cad.itens.forEach(function (it) {
        chips.appendChild(h('button', { type: 'button', title: it.pedido, text: it.rotulo + (it.sub ? ' · ' + it.sub : ''), on: { click: function () { var c = C(); if (c && !c.ocupado()) c.enviar(it.pedido); } } }));
      });
      caixa.appendChild(chips);
    }
    var bPdf = h('button', { type: 'button', text: '⤓ PDF', title: 'Baixar a ' + m.rotulo + ' em PDF (feito neste aparelho)' });
    bPdf.addEventListener('click', function () { buBaixarModelo(m, 'pdf', bPdf); });
    var bXls = h('button', { type: 'button', text: '⤓ Planilha (.xlsx)', title: 'Baixar a ' + m.rotulo + ' em planilha' });
    bXls.addEventListener('click', function () { buBaixarModelo(m, 'xlsx', bXls); });
    var bCsv = h('button', { type: 'button', text: '⤓ .csv', title: 'Baixar a ' + m.rotulo + ' em .csv' });
    bCsv.addEventListener('click', function () { buBaixarModelo(m, 'csv', bCsv); });
    var bCop = h('button', { type: 'button', text: 'Copiar texto', title: 'Copiar a resposta' });
    bCop.addEventListener('click', function () { buCopiar(m.texto).then(function () { buAvisar('Texto copiado.', false); }, function () { buAvisar('Este navegador não deixou copiar.', true); }); });
    var bAba = h('button', { type: 'button', text: 'Abrir na aba Buscar', title: 'Abrir este resultado na aba Gráficos → Buscar pessoa ou curso' });
    bAba.addEventListener('click', function () { buAbrirNaAba(r); });
    caixa.appendChild(h('div', { class: 'ac' }, [bPdf, bXls, bCsv, bCop, bAba]));
    caixa.appendChild(h('div', { class: 'f', text: 'Vale o que estiver marcado (CPF, telefone, ficha completa). Também dá para escrever: “baixar em pdf sem cpf”.' }));
    caixa.appendChild(buOpcoesPdf(m.completa));
    return caixa;
  }
  // "baixar em pdf", "gerar planilha sem telefone": baixa o resultado mostrado por último no chat. Devolve true quando tratou o pedido.
  function buBaixarPorTexto(r, texto) {
    var api = buApi(), ped = api && api.baixarPedido ? api.baixarPedido(texto) : null; if (!ped) return false;
    var m = buModeloChat(r); if (!m) return false;
    buBaixarModelo(m, ped.formato, null, Object.assign({}, bu.opPdf, ped.op));
    return true;
  }

  function buAbrirPessoa(chave) {
    var api = buApi(), u = bu.ui, sec = u.resultado, f = api && bu.ind ? api.ficha(bu.ind, chave) : null; if (!f) return;
    sec.textContent = ''; bu.vista = { tipo: 'pessoa', chave: chave };
    sec.appendChild(h('h4', { class: 'bu-nome', text: f.nome }));
    sec.appendChild(h('p', { class: 'ft-info', text: (f.papeis.join(', ') || 'Pessoa') + (f.docs.length ? ' · documento(s): ' + f.docs.join(', ') : '') + '. Pessoas com o mesmo nome aparecem juntas: confira CPF e nascimento.' }));
    var pf = f.perfil, resumo = [['Sexo', pf.sexo], ['Idade', pf.idade == null ? '' : pf.idade + ' anos'], ['Nascimento', pf.nascimento], ['Bairro', pf.bairro], ['Escola', pf.escola], ['Responsável', pf.responsavel], ['Contato', pf.contato], ['Renda familiar', pf.renda]].filter(function (x) { return x[1]; });
    if (resumo.length) sec.appendChild(buTabela(['Resumo', ''], resumo));
    sec.appendChild(buAcoes([{ nome: 'Ficha', aoa: api.fichaAoa(f) }], api.fichaAoa(f), api.fichaTexto(f), 'Ficha - ' + f.nome, function (op) { return api.fichaPdf(api.ficha(bu.ind, chave), op); }, true));
    if (f.familia.length) {
      sec.appendChild(buTitulo('Família (' + f.familia.length + ')')); var fam = h('div', { class: 'bu-lista' });
      f.familia.forEach(function (x) { fam.appendChild(h('button', { type: 'button', class: 'bu-item', on: { click: function () { buAbrirPessoa(x.chave); } } }, [h('strong', { text: x.nome }), h('span', { text: x.relacao })])); });
      sec.appendChild(fam);
    }
    if (f.cursos.length) { sec.appendChild(buTitulo('Cursos (' + f.cursos.length + ')')); sec.appendChild(buTabela(['Curso', 'Situação', 'Horário', 'Quem'], f.cursos.map(function (c) { return [c.curso, c.situacao, c.horario, c.quem]; }))); }
    sec.appendChild(buTitulo('Todos os dados (' + f.registros.length + ' registro' + (f.registros.length === 1 ? '' : 's') + ')'));
    f.registros.forEach(function (r, i) {
      sec.appendChild(h('details', { class: 'ft-ajustes', open: i === 0 }, [h('summary', { text: r.papel + ' · ' + r.origem }), buTabela(['Campo', 'Valor'], r.campos)]));
    });
    if (f.vinculados.length) {
      sec.appendChild(buTitulo('Registros em que é o responsável (' + f.vinculados.length + ')'));
      f.vinculados.forEach(function (r) { sec.appendChild(h('details', { class: 'ft-ajustes' }, [h('summary', { text: r.papel + ' · ' + r.origem }), buTabela(['Campo', 'Valor'], r.campos)])); });
    }
    try { sec.scrollIntoView({ block: 'start' }); } catch (e) { /* segue */ }
  }

  function buAbrirCurso(chave) {
    var api = buApi(), u = bu.ui, sec = u.resultado, c = api && bu.ind ? api.curso(bu.ind, chave) : null; if (!c) return;
    sec.textContent = ''; bu.vista = { tipo: 'curso', chave: chave };
    sec.appendChild(h('h4', { class: 'bu-nome', text: c.nome }));
    sec.appendChild(h('p', { class: 'ft-info', text: c.total + ' participante(s): ' + c.cursando + ' cursando e ' + c.concluido + ' concluído(s). Quem se inscreveu sem nome de dependente conta como o próprio responsável.' }));
    var abas = api.cursoAbas(c);
    sec.appendChild(buAcoes(abas, abas[0].aoa, api.cursoTexto(c), 'Curso - ' + c.nome, function (op) { return api.cursoPdf(api.curso(bu.ind, chave), op); }, false));
    var bloco = h('div', { class: 'bu-resumo' });
    c.resumo.forEach(function (r) { if (r[1].length) bloco.appendChild(h('div', {}, [h('strong', { text: r[0] }), h('ul', {}, r[1].slice(0, 6).map(function (x) { return h('li', { text: x[0] + ': ' + x[1] }); }))])); });
    sec.appendChild(bloco);
    sec.appendChild(buTitulo('Participantes (' + c.participantes.length + ')'));
    sec.appendChild(buTabela(['Nome', 'Situação', 'Horário', 'Sexo', 'Idade', 'Bairro', 'Responsável', 'Contato'], c.participantes.map(function (p) {
      return [h('button', { type: 'button', class: 'bu-link', text: p.nome, on: { click: function () { buAbrirPessoa(p.chave); } } }), p.situacao, p.horario, p.sexo, p.idade == null ? '' : p.idade, p.bairro, p.responsavel, p.contato];
    })));
    try { sec.scrollIntoView({ block: 'start' }); } catch (e) { /* segue */ }
  }

  function buPesquisar(texto) {
    var api = buApi(), t = String(texto || '').trim();
    if (!t) return;
    if (!bu.ind) { bu.pendente = t; buMsg('Escolha primeiro as planilhas; a busca roda assim que forem lidas.', true); return; }
    buMsg(''); bu.texto = t;
    buMostrarBusca(api.comando(bu.ind, t));
  }

  function buMontar() {
    var u = bu.ui;
    var entrada = h('input', { type: 'file', multiple: true, accept: '.xlsx,.xls,.ods,.csv,.tsv,.txt', hidden: true, 'aria-label': 'Escolher planilhas para buscar' });
    entrada.addEventListener('change', function () { var l = Array.prototype.slice.call(entrada.files || []); entrada.value = ''; buAdicionar(l); });
    u.arqs = h('div', { class: 'ft-arq' });
    u.resumo = h('p', { class: 'ft-resumo' });
    u.avisos = h('p', { class: 'ft-info' });
    u.estado = h('p', { class: 'ft-estado', role: 'status', 'aria-live': 'polite' });
    u.q = h('input', { type: 'search', autocomplete: 'off', placeholder: 'ex.: maria da silva · curso jiu-jitsu · cpf 123.456.789-00 · bairro pricumã', 'aria-label': 'Buscar pessoa ou curso', disabled: true });
    u.q.style.cssText = 'width:100%;min-height:42px;padding:0 10px;border-radius:9px;border:1px solid var(--bd2);background:var(--bg);color:var(--t);font:14px var(--hud)';
    u.ir = h('button', { type: 'submit', class: 'ft-btn pri', text: 'Buscar', disabled: true });
    var form = h('form', { class: 'ft-linha', novalidate: true }, [h('div', { style: 'flex:1;min-width:200px' }, [u.q]), u.ir]);
    form.addEventListener('submit', function (e) { e.preventDefault(); buPesquisar(u.q.value); });
    u.resultado = h('div', { class: 'bu-res', 'aria-live': 'polite' });
    var exemplos = ['cursos', 'curso balé', 'ficha de maria silva', 'nis 123.45678.90-1', 'bairro buritis', 'escola'].map(function (t) {
      return h('button', { type: 'button', class: 'ft-chip', text: t, on: { click: function () { u.q.value = t; if (t !== 'escola') buPesquisar(t); else u.q.focus(); } } });
    });
    var painel = h('div', { class: 'ft-painel', id: 'gf-painel-buscar', hidden: true }, [
      h('section', { class: 'ft-sec', 'aria-label': 'Planilhas' }, [h('h3', { text: '1 · Planilhas' }), u.arqs, u.resumo, u.avisos,
        h('div', { class: 'ft-linha' }, [h('button', { type: 'button', class: 'ft-btn pri', text: 'Escolher planilhas (.xlsx, .xls, .csv)', on: { click: function () { entrada.click(); } } }), entrada]),
        h('p', { class: 'ft-info', text: 'Cadastro do CAS (responsáveis, dependentes, oficinas) e Relatório de Repercussão. Ficam só na memória desta página e são lidas neste aparelho: ao fechar ou recarregar, somem. Nada vai à IA nem à rede.' })]),
      h('section', { class: 'ft-sec', 'aria-label': 'Buscar' }, [h('h3', { text: '2 · Buscar' }), form, h('div', { class: 'ft-chips', role: 'group', 'aria-label': 'Exemplos de comando' }, exemplos),
        h('p', { class: 'ft-info', text: 'Comandos: nome da pessoa (ou só o sobrenome); "curso X" ou "cursos"; "cpf" / "nis" + número; "bairro X", "escola X" ou qualquer título de coluna + valor. A ficha traz todos os dados, a família e os cursos. Ficha, curso e lista baixam em PDF, .xlsx ou .csv.' }), u.estado]),
      h('section', { class: 'ft-sec', 'aria-label': 'Resultado' }, [h('h3', { text: 'Resultado' }), u.resultado])
    ]);
    buDesenharArquivos(); buResultadoVazio();
    if (bu.ind) setTimeout(buAtualizarEstadoUI, 0);   // planilhas já lidas pelo chat: a aba abre com elas
    return painel;
  }

  // abas "Gráficos" | "Buscar" no alto da janela
  function gfAbasMontar() {
    var c = gf.m.corpo, graf = h('div', { class: 'ft-painel', id: 'gf-painel-graficos' }), busca = buMontar(), u = gf.ui;
    while (c.firstChild) graf.appendChild(c.firstChild);
    var bG = h('button', { type: 'button', class: 'ft-aba on', role: 'tab', 'aria-selected': 'true', 'aria-controls': 'gf-painel-graficos', text: 'Gráficos' });
    var bB = h('button', { type: 'button', class: 'ft-aba', role: 'tab', 'aria-selected': 'false', 'aria-controls': 'gf-painel-buscar', text: 'Buscar pessoa ou curso' });
    function ir(buscar) {
      graf.hidden = buscar; busca.hidden = !buscar;
      bG.className = 'ft-aba' + (buscar ? '' : ' on'); bB.className = 'ft-aba' + (buscar ? ' on' : '');
      bG.setAttribute('aria-selected', buscar ? 'false' : 'true'); bB.setAttribute('aria-selected', buscar ? 'true' : 'false');
      gf.aba = buscar ? 'buscar' : 'graficos';
      if (buscar && bu.ui.q && !bu.ui.q.disabled) { try { bu.ui.q.focus(); } catch (e) { /* segue */ } }
    }
    bG.addEventListener('click', function () { ir(false); }); bB.addEventListener('click', function () { ir(true); });
    gf.irAba = ir; void u;
    c.appendChild(h('div', { class: 'ft-abas', role: 'tablist', 'aria-label': 'Partes da janela' }, [bG, bB]));
    c.appendChild(graf); c.appendChild(busca);
  }

  function abrirBusca(consulta, arquivos) {
    abrirGraficos();
    if (gf.irAba) gf.irAba(true);
    var tabs = (arquivos || []).filter(ehTabela);
    if (tabs.length) buAdicionar(tabs);
    if (consulta) { bu.ui.q.value = consulta; buPesquisar(consulta); }
  }
  // pedido escrito no chat: "buscar no cadastro maria", "buscar curso balé", "buscar pessoa 123.456.789-00" -> o que buscar ("" = só abrir) ou null
  function ehPedidoBusca(t) {
    var s = String(t || '').trim(), m;
    if ((m = /^(?:(?:por favor|paulus)\s+)*(?:buscar|busque|procurar|procure|consultar|consulte|pesquisar|pesquise)\s+(?:n[oa]s?\s+)?(?:cadastros?|planilhas?)\b\s*(?:de|do|da|:)?\s*(.*)$/i.exec(s))) return m[1].trim();
    if ((m = /^(?:(?:por favor|paulus)\s+)*(?:buscar|busque|procurar|procure|consultar|consulte)\s+((?:pessoa|curso|oficina|turma)s?\b.*)$/i.exec(s))) return m[1].trim();
    return null;
  }

  /* ================================================================= LIGAÇÕES */
  function ligar() {
    var bp = document.getElementById('pd'), bg = document.getElementById('gf');
    if (bp) bp.addEventListener('click', function () { abrirPdf(); });
    if (bg) bg.addEventListener('click', function () { abrirGraficos(); });
    var p = P();
    if (p && p.registrarAcao) {
      try {
        p.registrarAcao({ id: 'painel-central-pdf', titulo: 'Central de PDF', rotulos: ['central de pdf', 'ferramentas de pdf', 'editar pdf', 'mexer em pdf', 'painel de pdf', 'pdf', 'pdfs', 'oficina de pdf'], nome: true, executar: function () { abrirPdf(); } });
        p.registrarAcao({ id: 'painel-graficos', titulo: 'Gráficos', rotulos: ['painel de graficos', 'painel de gráficos', 'central de graficos', 'central de gráficos', 'abrir graficos', 'abrir gráficos', 'gerar grafico', 'gerar gráfico', 'grafico', 'gráfico', 'graficos', 'gráficos'], nome: true, executar: function () { abrirGraficos(); } });
      } catch (e) { /* o botão continua valendo */ }
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ligar); else ligar();

  window.PaulusFerramentas = {
    abrirPdf: abrirPdf, abrirGraficos: abrirGraficos, abrirBusca: abrirBusca, ehPedidoBusca: ehPedidoBusca,
    // gráficos no chat: barra de ações, galeria do panorama e comandos escritos ("baixar em png", "adicionar ao relatório", "gerar relatório em pdf", "salvar receita X")
    graficoBarra: graficoBarra, graficoGaleria: graficoGaleria, graficoComando: graficoComando,
    // planilhas da aba Buscar usadas pelo chat: índice pronto (ou null), barra de downloads da resposta e "baixar em pdf" escrito no chat
    buscaIndice: function () { return bu.ind || null; }, buscaTemPlanilhas: function () { return !!bu.ind; },
    buscaBarra: buBarraChat, buscaBaixarTexto: buBaixarPorTexto,
    // pedido de abrir a tela, escrito no chat: "central de pdf" / "painel de gráficos"
    ehPedidoGraficos: function (t) { return /^(?:(?:por favor|paulus|abrir|abra|abre|ver|mostrar|mostre|quero|usar|use)\s+)*(?:o\s+|a\s+)?(?:painel|central|tela|menu|ferramentas?)\s+(?:de\s+)?gr[aá]ficos?(?:\s+(?:aqui|agora|por favor))?$/i.test(String(t || '').trim()); },
    _teste: { chItens: chItens, chRelAdicionar: chRelAdicionar, chRelGerar: chRelGerar, chPedidoDeReceita: chPedidoDeReceita, chReceitaSalvar: chReceitaSalvar, chReceitaLista: chReceitaLista, chFraseAparencia: chFraseAparencia, gfRelLista: function () { return gf.rel; }, buModeloChat: buModeloChat, buBarraChat: buBarraChat, buBaixarModelo: buBaixarModelo, buBaixarPorTexto: buBaixarPorTexto, buAdotar: buAdotar, buEstado: function () { return bu; }, buPdfGerar: buPdfGerar, buLarguras: buLarguras, rpGerar: rpGerar, rpMedidas: rpMedidas, rpNomeArquivo: rpNomeArquivo, pdfTexto: pdfTexto, nomeGrafico: nomeGrafico, gfBaixar: gfBaixar, svgParaPng: svgParaPng, gfPrevia: gfPrevia, gfResumoTexto: gfResumoTexto, gfHistAdicionar: gfHistAdicionar,  gfPerfil: gfPerfil, gfPedido: gfPedido, gfEstado: gfEstado, gfDescrever: gfDescrever, gfRenderizar: gfRenderizar, gfColunas: gfColunas, TIPOS: TIPOS, GRUPOS_G: GRUPOS_G, gfCasaBusca: gfCasaBusca, gfAprFrase: gfAprFrase, gfOcultarFrase: gfOcultarFrase, gfAprAviso: gfAprAviso, gfReceitaLimpar: gfReceitaLimpar, gfReceitasAtualizar: gfReceitasAtualizar, gfPanorama: gfPanorama, APR_PALETAS_G: APR_PALETAS_G, gfRecentesAtualizar: gfRecentesAtualizar, norm: norm, nomesUnicos: nomesUnicos }
  };
})();

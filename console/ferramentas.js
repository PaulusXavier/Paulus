/* Paulus — botões do cabeçalho "Central de PDF" (#pd) e "Gráficos" (#gf).
 *
 * Só monta a tela e chama o que o Paulus já faz no aparelho:
 *   - PDF: Paulus.pdf.centralLocal (catálogo de ferramentas, sugestões, executar). O PDF não sai do aparelho.
 *   - Gráficos: manda o pedido completo ao console (window.PaulusConsole.enviar), que desenha no aparelho, sem IA e sem rede.
 * Sem innerHTML: todo texto entra por textContent. ES5 de propósito (Safari/Android antigos). */
(function () {
  'use strict';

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
  var pdf = { m: null, arquivos: [], info: null, token: 0, id: '', ui: {} };

  function pdfApi() { var p = P(); return p && p.pdf && p.pdf.centralLocal ? p.pdf.centralLocal : null; }

  function pdfMontar() {
    if (pdf.m) return;
    pdf.m = moldura('pd-dialog', 'Central de PDF', 'Une, divide, numera, tarja, lê e converte. Tudo neste aparelho: o PDF não é enviado a nenhum servidor.', 'Fechar a Central de PDF');
    var u = pdf.ui, c = pdf.m.corpo;

    var entrada = h('input', { type: 'file', multiple: true, accept: '.pdf,application/pdf,image/*', hidden: true, 'aria-label': 'Escolher PDF ou fotos' });
    entrada.addEventListener('change', function () {
      var novos = Array.prototype.slice.call(entrada.files || []).filter(function (f) { return ehPdf(f) || ehImagem(f); });
      if (entrada.files && entrada.files.length && !novos.length) aviso('Só PDF e fotos entram na Central de PDF.');
      pdf.arquivos = pdf.arquivos.concat(novos).slice(0, 20);
      entrada.value = '';
      pdfAtualizarArquivos();
    });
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

  function pdfAtualizarArquivos() {
    var u = pdf.ui; u.lista.textContent = '';
    if (!pdf.arquivos.length) u.lista.appendChild(h('p', { class: 'ft-vazio', text: 'Nenhum arquivo ainda. Escolha um PDF (ou várias fotos, para virar PDF).' }));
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

  function pdfFechaForm() { pdf.id = ''; pdf.ui.formSec.hidden = true; pdf.ui.formSec.textContent = ''; }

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
    ctl = h('input', { type: 'text', name: c.nome, value: c.padrao == null ? '' : String(c.padrao), autocomplete: 'off', inputmode: c.tipo === 'numero' ? 'decimal' : 'text', placeholder: c.tipo === 'paginas' ? 'ex.: 2, 5 e 7 a 9' : '' });
    return { el: h('label', { class: 'ft-campo' }, [rot, ctl, dica]), ler: function () { return ctl.value; } };
  }

  function pdfEscolher(id) {
    var api = pdfApi(); if (!api) return;
    var t = api.ferramenta(id); if (!t) return;
    var u = pdf.ui; pdf.id = id; u.formSec.textContent = ''; u.formSec.hidden = false; u.estado.textContent = ''; u.estado.className = 'ft-estado';
    var leitores = {};
    var campos = h('div');
    (t.campos || []).forEach(function (c) { var k = pdfCampo(c); leitores[c.nome] = k.ler; campos.appendChild(k.el); });
    var estado = h('p', { class: 'ft-estado', role: 'status', 'aria-live': 'polite' });
    var res = h('div');
    var ir = h('button', { type: 'submit', class: 'ft-btn pri', text: t.via === 'senha' ? 'Continuar' : 'Executar' });
    var form = h('form', { novalidate: true }, [
      h('h3', { text: t.rotulo }), h('p', { class: 'ft-desc', text: t.descricao }), campos,
      h('div', { class: 'ft-linha' }, [ir, h('button', { type: 'button', class: 'ft-btn', text: 'Escolher outra', on: { click: function () { pdfFechaForm(); u.busca.focus(); } } })]),
      estado, res
    ]);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!pdf.arquivos.length) { estado.textContent = 'Escolha o PDF primeiro.'; estado.className = 'ft-estado erro'; return; }
      var valores = {}; Object.keys(leitores).forEach(function (k) { valores[k] = leitores[k](); });
      ir.disabled = true; estado.textContent = 'Trabalhando neste aparelho…'; estado.className = 'ft-estado'; res.textContent = '';
      var arq = pdf.arquivos.slice();
      api.executar(id, valores, arq, pdf.info).then(function (r) { pdfResultado(t, r, arq, estado, res); }, function () {
        estado.textContent = 'Não consegui fazer isso neste aparelho. O arquivo original não foi alterado.'; estado.className = 'ft-estado erro';
      }).then(function () { ir.disabled = false; });
    });
    u.formSec.appendChild(form);
    try { u.formSec.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { /* segue */ }
    var primeiro = form.querySelector('input[type=text],select'); if (primeiro) { try { primeiro.focus({ preventScroll: true }); } catch (e2) { /* segue */ } } else ir.focus();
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
    c.resultado('Central de PDF: ' + t.rotulo, r, null, arq.map(function (f) { return f.name; }));
    var feitos = r.arquivos || [];
    estado.textContent = r.ok ? (feitos.length ? 'Pronto. O resultado também está na conversa.' : 'Pronto. A resposta está na conversa.') : 'Não deu certo. Veja o motivo na conversa.';
    estado.className = 'ft-estado ' + (r.ok ? 'ok' : 'erro');
    res.textContent = '';
    var box = h('div', { class: 'ft-res' });
    if (r.texto) box.appendChild(h('p', { text: String(r.texto).slice(0, 700) + (String(r.texto).length > 700 ? '…' : '') }));
    var linha = h('div', { class: 'ft-linha' });
    feitos.forEach(function (a) { linha.appendChild(h('button', { type: 'button', class: 'ft-btn peq', text: '⤓ ' + a.nome + (a.paginas ? ' (' + a.paginas + ' pág.)' : ''), on: { click: function () { p.pdf.baixar(a); } } })); });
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
  // Cada tipo vira um pedido completo, já testado nos gráficos locais (shared/grafico*.mjs).
  // min = quantas colunas precisa; f(a, b) devolve a frase.
  var TIPOS = [
    { r: 'Barras', d: '1 coluna (2: empilhadas)', min: 1, f: function (a, b) { return b ? 'colunas empilhadas de ' + a + ' por ' + b : 'gráfico de barras de ' + a; } },
    { r: 'Pizza', d: '1 coluna de categorias', min: 1, f: function (a) { return 'pizza de ' + a; } },
    { r: 'Rosca', d: '1 coluna de categorias', min: 1, f: function (a) { return 'rosca de ' + a; } },
    { r: 'Pareto', d: '1 coluna de categorias', min: 1, f: function (a) { return 'pareto de ' + a; } },
    { r: 'Waffle', d: '1 coluna de categorias', min: 1, f: function (a) { return 'waffle de ' + a; } },
    { r: 'Treemap', d: '1 coluna de categorias', min: 1, f: function (a) { return 'treemap de contagem por ' + a; } },
    { r: 'Funil', d: '1 coluna (etapas)', min: 1, f: function (a) { return 'funil de contagem por ' + a; } },
    { r: 'Histograma', d: '1 coluna numérica', min: 1, f: function (a) { return 'histograma de ' + a; } },
    { r: 'Densidade', d: '1 coluna numérica', min: 1, f: function (a, b) { return 'densidade de ' + a + (b ? ' por ' + b : ''); } },
    { r: 'Linhas no tempo', d: 'contagem por mês (2: por grupo)', min: 0, f: function (a, b) { return 'gráfico de linhas de contagem por mês' + (a ? ' e ' + a : ''); } },
    { r: 'Média por grupo', d: 'A = número, B = grupo', min: 2, f: function (a, b) { return 'barras de média de ' + a + ' por ' + b; } },
    { r: 'Soma por grupo', d: 'A = valor, B = grupo', min: 2, f: function (a, b) { return 'barras de soma de ' + a + ' por ' + b; } },
    { r: 'Dispersão', d: 'A e B numéricas (com tendência)', min: 2, f: function (a, b) { return 'dispersão de ' + a + ' e ' + b + ' com tendência'; } },
    { r: 'Boxplot', d: 'A = número, B = grupo', min: 2, f: function (a, b) { return 'boxplot de ' + a + ' por ' + b; } },
    { r: 'Violino', d: 'A = número, B = grupo', min: 2, f: function (a, b) { return 'violino de ' + a + ' por ' + b; } },
    { r: 'Mapa de calor', d: 'A e B categorias', min: 2, f: function (a, b) { return 'mapa de calor de ' + a + ' por ' + b; } },
    { r: 'Correlação', d: 'sem coluna: todas as numéricas', min: 0, f: function () { return 'matriz de correlação'; } }
  ];
  // "Linhas no tempo" usa a coluna A só como grupo (opcional): o recorte por mês vem da coluna de data da tabela.

  var gf = { m: null, ui: {}, colunas: [], token: 0 };

  function gfDelim(l) {
    var melhor = '\t', n = 0;
    [';', '\t', ',', '|'].forEach(function (d) { var k = l.split(d).length; if (k > n) { n = k; melhor = d; } });
    return n > 1 ? melhor : '';
  }
  function gfColunas(texto) {
    var t = String(texto || '');
    try { var p = P(); if (p && p.grafico && p.grafico.limpar) { var l = p.grafico.limpar(t); if (l && l.texto) t = l.texto; } } catch (e) { /* usa o texto cru */ }
    var linha = t.split(/\r?\n/).filter(function (x) { return x.trim(); })[0] || '';
    var d = gfDelim(linha); if (!d) return [];
    return linha.split(d).map(function (s) { return s.replace(/^"|"$/g, '').trim(); }).filter(function (s) { return s && s.length <= 60; }).slice(0, 80);
  }

  function gfMontar() {
    if (gf.m) return;
    gf.m = moldura('gf-dialog', 'Gráficos', 'Escolha a tabela e o tipo. O gráfico é calculado e desenhado neste aparelho, sem IA e sem rede.', 'Fechar os gráficos');
    var u = gf.ui, c = gf.m.corpo;

    var entrada = h('input', { type: 'file', accept: '.xlsx,.xls,.ods,.csv,.tsv,.txt', hidden: true, 'aria-label': 'Escolher tabela' });
    entrada.addEventListener('change', function () {
      var f = entrada.files && entrada.files[0]; entrada.value = ''; if (!f) return;
      var cc = C(); if (!cc) { aviso('Entre no Paulus e tente de novo.'); return; }
      cc.adicionar([f]); gfAtualizarTabela();
    });
    u.tabela = h('p', { class: 'ft-vazio' });
    u.estado = h('p', { class: 'ft-estado', role: 'status', 'aria-live': 'polite' });
    c.appendChild(h('section', { class: 'ft-sec', 'aria-label': 'Tabela' }, [
      h('h3', { text: 'Tabela' }), u.tabela,
      h('div', { class: 'ft-linha' }, [h('button', { type: 'button', class: 'ft-btn pri', text: 'Escolher tabela (.xlsx, .csv)', on: { click: function () { entrada.click(); } } }), entrada]),
      h('p', { class: 'ft-info', text: 'Colunas que identificam pessoas (nome, CPF, e-mail) ficam de fora dos gráficos. Excel com várias abas: vale a primeira com conteúdo.' })
    ]));

    u.menu = h('button', { type: 'button', class: 'ft-btn', text: 'Ver gráficos possíveis para esta tabela', on: { click: function () { gfEnviar('que gráficos dá para fazer?'); } } });
    c.appendChild(h('section', { class: 'ft-sec', 'aria-label': 'Sugestões' }, [h('h3', { text: 'Não sabe qual?' }), h('div', { class: 'ft-linha' }, [u.menu]),
      h('p', { class: 'ft-info', text: 'O Paulus lê as colunas e mostra, na conversa, só os gráficos que fazem sentido para a sua tabela.' })]));

    u.lista = h('datalist', { id: 'gf-colunas' });
    u.a = h('input', { type: 'text', list: 'gf-colunas', autocomplete: 'off', placeholder: 'ex.: Departamento', 'aria-label': 'Coluna A' });
    u.b = h('input', { type: 'text', list: 'gf-colunas', autocomplete: 'off', placeholder: 'ex.: Status', 'aria-label': 'Coluna B (opcional)' });
    u.titulo = h('input', { type: 'text', autocomplete: 'off', placeholder: 'opcional', maxlength: '80', 'aria-label': 'Título do gráfico' });
    u.cols = h('p', { class: 'ft-info' });
    u.tipos = h('div', { class: 'ft-tipos', role: 'group', 'aria-label': 'Tipos de gráfico' });
    [u.a, u.b].forEach(function (i) { i.addEventListener('input', gfBotoes); });
    c.appendChild(h('section', { class: 'ft-sec', 'aria-label': 'Montar o gráfico' }, [
      h('h3', { text: 'Montar o gráfico' }),
      h('div', { class: 'ft-dois' }, [h('label', { class: 'ft-campo' }, [h('span', { text: 'Coluna A' }), u.a]), h('label', { class: 'ft-campo' }, [h('span', { text: 'Coluna B (opcional)' }), u.b])]),
      u.lista,
      h('label', { class: 'ft-campo' }, [h('span', { text: 'Título (opcional)' }), u.titulo]),
      u.cols, u.tipos
    ]));

    u.livre = h('input', { type: 'text', autocomplete: 'off', placeholder: 'ex.: boxplot de idade por sexo onde idade >= 18', 'aria-label': 'Pedido de gráfico com suas palavras' });
    var livreForm = h('form', { class: 'ft-linha', novalidate: true }, [h('div', { style: 'flex:1;min-width:200px' }, [u.livre]), h('button', { type: 'submit', class: 'ft-btn', text: 'Desenhar' })]);
    livreForm.addEventListener('submit', function (e) { e.preventDefault(); var t = u.livre.value.trim(); if (t) gfEnviar(t); });
    u.livre.style.cssText = 'width:100%;min-height:42px;padding:0 10px;border-radius:9px;border:1px solid var(--bd2);background:var(--bg);color:var(--t);font:14px var(--hud)';
    c.appendChild(h('section', { class: 'ft-sec', 'aria-label': 'Com suas palavras' }, [h('h3', { text: 'Ou diga com suas palavras' }), livreForm,
      h('p', { class: 'ft-info', text: 'Aceita filtros, faixas e top N: "barras de soma de valor por bairro top 5 onde idade >= 60".' }), u.estado]));

    gfDesenharTipos();
  }

  function gfDesenharTipos() {
    var u = gf.ui; u.tipos.textContent = '';
    TIPOS.forEach(function (t, i) {
      u.tipos.appendChild(h('button', { type: 'button', 'data-i': String(i), on: { click: function () { gfTipo(t); } } }, [t.r, h('small', { text: t.d })]));
    });
    gfBotoes();
  }

  function gfTemTabela() { var c = C(); return !!(c && (c.docAtivo() || c.anexos().some(ehTabela))); }

  function gfBotoes() {
    var u = gf.ui, a = u.a.value.trim(), b = u.b.value.trim(), n = (a ? 1 : 0) + (a && b ? 1 : 0), tem = gfTemTabela();
    Array.prototype.forEach.call(u.tipos.children, function (el) {
      var t = TIPOS[Number(el.getAttribute('data-i'))];
      el.disabled = !tem || n < t.min;
      el.title = !tem ? 'Escolha a tabela primeiro' : (n < t.min ? 'Preencha ' + (t.min === 1 ? 'a coluna A' : 'as colunas A e B') : t.d);
    });
    u.menu.disabled = !tem;
  }

  function gfAtualizarTabela() {
    var c = C(), u = gf.ui; if (!c) { u.tabela.textContent = 'Entre no Paulus para usar os gráficos.'; gfBotoes(); return; }
    var d = c.docAtivo(), an = c.anexos().filter(ehTabela), tk = ++gf.token;
    if (d) u.tabela.textContent = 'Em uso: ' + d.nome + (an.length ? ' (e anexada: ' + an.map(function (f) { return f.name; }).join(', ') + ')' : '');
    else if (an.length) u.tabela.textContent = 'Anexada: ' + an.map(function (f) { return f.name; }).join(', ');
    else u.tabela.textContent = 'Nenhuma tabela ainda. Escolha um arquivo .xlsx ou .csv.';
    u.tabela.className = (d || an.length) ? 'ft-info' : 'ft-vazio';
    gfBotoes();
    // sugere os nomes das colunas (cabeçalho) nos campos A e B
    u.lista.textContent = ''; u.cols.textContent = ''; gf.colunas = [];
    var D = window.PaulusDocs, fonte = an.length && D && D.ler ? D.ler(an.slice(0, 1)) : Promise.resolve(d || null);
    Promise.resolve(fonte).then(function (doc) {
      if (tk !== gf.token || !doc || !doc.texto) return;
      var cols = gfColunas(doc.texto); gf.colunas = cols;
      cols.forEach(function (n) { u.lista.appendChild(h('option', { value: n })); });
      if (cols.length) u.cols.textContent = 'Colunas encontradas: ' + cols.slice(0, 14).join(', ') + (cols.length > 14 ? '…' : '') + '. Toque no campo para escolher.';
    }).catch(function () { /* sem sugestão de coluna: dá para digitar */ });
  }

  function gfTipo(t) {
    var u = gf.ui, a = u.a.value.trim(), b = u.b.value.trim();
    if (t.min >= 1 && !a) return;
    if (t.min >= 2 && !b) return;
    var pedido = t.f(a, b), titulo = u.titulo.value.trim().replace(/["“”]/g, '');
    if (titulo) pedido += ' com título "' + titulo + '"';
    gfEnviar(pedido);
  }

  function gfEnviar(pedido) {
    var c = C(); if (!c) { aviso('Entre no Paulus e tente de novo.'); return; }
    if (c.ocupado()) { gf.ui.estado.textContent = 'O Paulus ainda está respondendo. Espere terminar ou aperte Esc.'; gf.ui.estado.className = 'ft-estado erro'; return; }
    if (!gfTemTabela()) { gf.ui.estado.textContent = 'Escolha a tabela primeiro.'; gf.ui.estado.className = 'ft-estado erro'; return; }
    fecharDialogo(gf.m.dlg); gf.ui.estado.textContent = '';
    c.enviar(pedido);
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
    _teste: { gfColunas: gfColunas, TIPOS: TIPOS, norm: norm }
  };
})();

// Tela "Conferir normas": fila das normas da base que ainda não foram conferidas com o original.
// Escolha uma norma, anexe o PDF original e o Paulus procura cada trecho da base no texto do PDF. Você olha só o que merece olho
// (uma amostra + tudo que não bateu), vê a página do PDF ao lado e, estando certo, marca como conferido. Tudo no aparelho: o PDF
// não sai daqui e nada vai à IA. O que fica guardado é só o registro (norma, data, contagens), em localStorage.
// Para valer no app: exporte e rode `npm run conferir:aplicar` (docs/CONHECIMENTO.md).
import { juntarItens, indexar, conferirDocumento, resumo, paraRevisar, podeMarcar, segmentar, novoRegistro, exportar, comandos, paginaDaReferencia, normalizar } from './conferencia-nucleo.mjs';

(function () {
  'use strict';
  if (typeof document === 'undefined') return;

  const CHAVE = 'paulus.conferencia.v1', MAX_PAGINAS = 1500, MAX_MB = 120;
  let base = null, painel = null, est = null, registro = null, pdfjs = null, tokenPag = 0;
  const U = {};

  const h = (tag, attrs, kids) => {
    const e = document.createElement(tag);
    Object.keys(attrs || {}).forEach((k) => {
      const v = attrs[k];
      if (v === false || v == null) return;
      if (k === 'text') e.textContent = v;
      else if (k === 'class') e.className = v;
      else if (k === 'on') Object.keys(v).forEach((ev) => e.addEventListener(ev, v[ev]));
      else e.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach((x) => { if (x) e.appendChild(typeof x === 'string' ? document.createTextNode(x) : x); });
    return e;
  };
  const lerRegistro = () => {
    if (registro) return registro;
    registro = {};
    try { const j = JSON.parse(localStorage.getItem(CHAVE) || '{}'); if (j && typeof j === 'object' && !Array.isArray(j)) registro = j; } catch (e) { /* sem armazenamento: só nesta sessão */ }
    return registro;
  };
  const gravarRegistro = () => { try { localStorage.setItem(CHAVE, JSON.stringify(registro)); } catch (e) { /* segue na memória */ } };

  // ---------------------------------------------------------------- dados
  function carregarBase() {
    if (base) return base;
    base = fetch(new URL('conhecimento.json', document.baseURI)).then((r) => { if (!r.ok) throw new Error('http ' + r.status); return r.json(); }).then((lista) => {
      const m = new Map();
      for (const t of lista) {
        if (!t || !t.doc) continue;
        let d = m.get(t.doc);
        if (!d) { d = { doc: t.doc, titulo: t.titulo || t.doc, norma: t.norma || '', ano: t.ano || '', revisao: t.revisao || 'pendente', trechos: [] }; m.set(t.doc, d); }
        d.trechos.push({ referencia: t.referencia || '', texto: t.texto || '' });
      }
      return m;
    }).catch((e) => { base = null; throw e; });
    return base;
  }
  const carregarPdfjs = () => pdfjs || (pdfjs = import('./pdf.min.mjs').then((m) => { m.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', import.meta.url).href; return m; }).catch((e) => { pdfjs = null; throw e; }));
  const situacao = (d) => d.revisao === 'conferido' ? 'conferido' : lerRegistro()[d.doc] ? 'local' : 'pendente';
  const ROTULO = { conferido: 'conferida com o original', local: 'conferida neste aparelho (falta aplicar)', pendente: 'não conferida' };

  // ---------------------------------------------------------------- estilo e casca
  function estilo() {
    if (document.getElementById('cf-estilo')) return;
    document.head.appendChild(h('style', { id: 'cf-estilo', text:
      '.cf-painel{position:fixed;inset:0;z-index:70;display:flex;flex-direction:column;background:var(--bg,#02070c);color:var(--t,#e6f4f8);padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)}' +
      '.cf-barra{display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid var(--bd2,#0b7a9166)}.cf-barra strong{flex:1;font-size:16px}' +
      '.cf-corpo{flex:1;overflow:auto;padding:12px 14px 28px;-webkit-overflow-scrolling:touch}' +
      '.cf-btn{min-height:40px;padding:6px 12px;border:1px solid var(--bd2,#0b7a9166);border-radius:8px;background:var(--bg2,#04151f);color:inherit;font:inherit;font-size:14px;cursor:pointer}' +
      '.cf-btn:disabled{opacity:.45;cursor:not-allowed}.cf-btn.pri{background:var(--c,#0b7a91);border-color:var(--c,#0b7a91);color:#fff}.cf-btn.ok{border-color:var(--ok,#6ee7a8);color:var(--ok,#6ee7a8)}' +
      '.cf-linha{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 10px}.cf-linha input[type=search],.cf-linha select{flex:1;min-width:140px;min-height:40px;padding:6px 10px;border:1px solid var(--bd2,#0b7a9166);border-radius:8px;background:var(--bg2,#04151f);color:inherit;font:inherit}' +
      '.cf-item{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;padding:10px;margin:0 0 8px;border:1px solid var(--bd,#0b7a9133);border-radius:10px;background:var(--bg2,#04151f)}.cf-item .cf-tit{flex:1 1 220px;min-width:0}.cf-item small{display:block;color:var(--mut,#9fc4cf)}' +
      '.cf-tag{display:inline-block;padding:1px 8px;border-radius:99px;border:1px solid var(--bd2,#0b7a9166);font-size:12px}.cf-tag.ok{color:var(--ok,#6ee7a8);border-color:var(--ok,#6ee7a8)}.cf-tag.av{color:var(--a,#f0b24a);border-color:var(--a,#f0b24a)}.cf-tag.er{color:var(--red,#ff6b5e);border-color:var(--red,#ff6b5e)}' +
      '.cf-nota{margin:0 0 10px;padding:8px 10px;border:1px solid var(--bd2,#0b7a9166);border-radius:8px;font-size:13px;color:var(--mut,#9fc4cf)}' +
      '.cf-grade{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}@media(min-width:900px){.cf-grade{grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:start}.cf-visor{position:sticky;top:0}}' +
      '.cf-carta{padding:10px;margin:0 0 10px;border:1px solid var(--bd,#0b7a9133);border-radius:10px;background:var(--bg2,#04151f)}.cf-carta.visto{border-color:var(--ok,#6ee7a8)}' +
      '.cf-carta header{display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;margin:0 0 8px}.cf-carta header b{flex:1 1 160px;min-width:0;font-size:14px}' +
      '.cf-texto{max-height:240px;overflow:auto;white-space:pre-wrap;font-size:14px;line-height:1.5}.cf-texto mark{background:#f0b24a55;color:inherit;border-radius:3px;padding:0 1px}' +
      '.cf-visor{border:1px solid var(--bd2,#0b7a9166);border-radius:10px;padding:8px;background:var(--bg2,#04151f)}.cf-visor canvas{display:block;width:100%;height:auto;background:#fff;border-radius:6px}' +
      '.cf-vbar{display:flex;gap:8px;align-items:center;justify-content:space-between;margin:0 0 8px;font-size:14px}' +
      '.cf-rodape{position:sticky;bottom:0;display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 0 0;background:linear-gradient(#0000,var(--bg,#02070c) 30%)}.cf-rodape span{flex:1 1 200px;font-size:13px;color:var(--mut,#9fc4cf)}' }));
  }

  function montar() {
    if (painel) return;
    estilo();
    U.exportar = h('button', { type: 'button', class: 'cf-btn', text: 'Exportar', on: { click: baixarExportacao } });
    U.fechar = h('button', { type: 'button', class: 'cf-btn', 'aria-label': 'Fechar', text: 'Fechar', on: { click: fechar } });
    U.corpo = h('div', { class: 'cf-corpo' });
    painel = h('div', { id: 'cf-painel', class: 'cf-painel', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Conferir normas', hidden: true }, [
      h('div', { class: 'cf-barra' }, [h('strong', { text: 'Conferir normas' }), U.exportar, U.fechar]), U.corpo]);
    painel.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') fechar(); });
    document.body.appendChild(painel);
  }
  function fechar() { if (painel) painel.hidden = true; liberarPdf(); }
  function liberarPdf() { tokenPag++; if (est && est.pdf) { try { est.pdf.destroy(); } catch (e) { /* já liberado */ } } est = null; }

  // ---------------------------------------------------------------- lista
  function desenharLista() {
    liberarPdf(); U.corpo.textContent = '';
    U.corpo.appendChild(h('p', { class: 'cf-nota', text: 'Carregando a base…' }));
    carregarBase().then((m) => {
      const docs = Array.from(m.values()), cont = { conferido: 0, local: 0, pendente: 0 };
      docs.forEach((d) => cont[situacao(d)]++);
      const busca = h('input', { type: 'search', placeholder: 'Buscar norma', 'aria-label': 'Buscar norma' });
      const filtro = h('select', { 'aria-label': 'Filtrar' }, [h('option', { value: 'pendente', text: 'Ainda não conferidas' }), h('option', { value: 'todas', text: 'Todas' }), h('option', { value: 'feitas', text: 'Conferidas' })]);
      const caixa = h('div');
      const desenhar = () => {
        caixa.textContent = '';
        const q = normalizar(busca.value);
        docs.filter((d) => {
          const s = situacao(d);
          if (filtro.value === 'pendente' && s === 'conferido') return false;
          if (filtro.value === 'feitas' && s === 'pendente') return false;
          return !q || normalizar(d.titulo + ' ' + d.norma + ' ' + d.doc).indexOf(q) >= 0;
        }).sort((a, b) => (situacao(a) === 'pendente' ? 0 : 1) - (situacao(b) === 'pendente' ? 0 : 1) || a.titulo.localeCompare(b.titulo, 'pt-BR')).forEach((d) => {
          const s = situacao(d);
          caixa.appendChild(h('div', { class: 'cf-item' }, [
            h('div', { class: 'cf-tit' }, [h('b', { text: d.titulo }), h('small', { text: d.norma + (d.ano ? ' · ' + d.ano : '') + ' · ' + d.trechos.length + ' trechos' })]),
            h('span', { class: 'cf-tag ' + (s === 'conferido' ? 'ok' : s === 'local' ? 'av' : 'er'), text: ROTULO[s] }),
            s === 'conferido' ? null : h('button', { type: 'button', class: 'cf-btn pri', text: 'Conferir', on: { click: () => abrirDocumento(d) } })
          ]));
        });
        if (!caixa.childNodes.length) caixa.appendChild(h('p', { class: 'cf-nota', text: 'Nenhuma norma neste filtro.' }));
      };
      busca.addEventListener('input', desenhar); filtro.addEventListener('change', desenhar);
      U.corpo.textContent = '';
      U.corpo.appendChild(h('p', { class: 'cf-nota', text: cont.conferido + ' conferidas com o original, ' + cont.local + ' conferidas só neste aparelho e ' + cont.pendente + ' ainda não conferidas. O PDF original fica no aparelho: nada é enviado.' }));
      U.corpo.appendChild(h('div', { class: 'cf-linha' }, [busca, filtro]));
      U.corpo.appendChild(caixa); desenhar();
    }).catch(() => { U.corpo.textContent = ''; U.corpo.appendChild(h('p', { class: 'cf-nota', text: 'Não consegui carregar a base de conhecimento. Tente de novo.' })); });
  }

  function baixarExportacao() {
    const reg = lerRegistro();
    if (!Object.keys(reg).length) { U.corpo.insertBefore(h('p', { class: 'cf-nota', text: 'Ainda não há conferências neste aparelho para exportar.' }), U.corpo.firstChild); return; }
    const blob = new Blob([exportar(reg)], { type: 'application/json' }), url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: 'conferencias-paulus.json' });
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(comandos(reg).join('\n')).catch(() => {});
  }

  // ---------------------------------------------------------------- uma norma
  function abrirDocumento(d) {
    liberarPdf();
    est = { d: d, itens: null, desloc: null, pdf: null, revisados: new Set(), lista: [] };
    U.corpo.textContent = '';
    const voltar = h('button', { type: 'button', class: 'cf-btn', text: '← Voltar à fila', on: { click: desenharLista } });
    U.status = h('p', { class: 'cf-nota', text: 'Anexe o PDF original desta norma. Ele é lido aqui no aparelho.' });
    const arq = h('input', { type: 'file', accept: 'application/pdf,.pdf', 'aria-label': 'PDF original' });
    arq.addEventListener('change', () => { if (arq.files && arq.files[0]) lerPdf(arq.files[0]); });
    U.resultado = h('div');
    U.corpo.appendChild(h('div', { class: 'cf-linha' }, [voltar, h('b', { text: d.titulo })]));
    U.corpo.appendChild(h('p', { class: 'cf-nota', text: d.norma + (d.ano ? ' · ' + d.ano : '') + ' · ' + d.trechos.length + ' trechos' }));
    U.corpo.appendChild(h('div', { class: 'cf-linha' }, [arq]));
    U.corpo.appendChild(U.status); U.corpo.appendChild(U.resultado);
  }

  async function lerPdf(arquivo) {
    const e = est;
    if (arquivo.size > MAX_MB * 1048576) { U.status.textContent = 'O PDF passa de ' + MAX_MB + ' MB.'; return; }
    try {
      U.status.textContent = 'Abrindo o PDF…'; U.resultado.textContent = '';
      const lib = await carregarPdfjs(), doc = await lib.getDocument({ wasmUrl: String((lib.GlobalWorkerOptions || {}).workerSrc || '').replace(/[^\/]*$/, 'pdfjs-wasm/') || undefined, data: new Uint8Array(await arquivo.arrayBuffer()) }).promise;
      if (est !== e) { doc.destroy(); return; }
      if (e.pdf) { try { e.pdf.destroy(); } catch (x) { /* já liberado */ } }
      e.pdf = doc; e.arquivo = arquivo.name;
      const n = Math.min(doc.numPages, MAX_PAGINAS), paginas = [];
      for (let i = 1; i <= n; i++) {
        if (est !== e) return;
        const pg = await doc.getPage(i), tc = await pg.getTextContent();
        paginas.push(juntarItens(tc.items));
        if (i % 10 === 0 || i === n) U.status.textContent = 'Lendo o texto: página ' + i + ' de ' + n + '…';
      }
      const ix = indexar(paginas);
      if (ix.palavras.length < 50) { U.status.textContent = 'Este PDF não tem texto que eu consiga ler (parece escaneado). Não dá para conferir automaticamente.'; return; }
      const r = conferirDocumento(ix, e.d.trechos);
      e.itens = r.itens; e.desloc = r.desloc; e.lista = paraRevisar(r.itens); e.revisados = new Set();
      U.status.textContent = n < doc.numPages ? 'Li as primeiras ' + n + ' páginas de ' + doc.numPages + '.' : '';
      desenharResultado();
    } catch (x) { U.status.textContent = 'Não consegui ler este PDF (' + (x && x.message ? x.message : 'erro') + '). Ele pode estar protegido ou danificado.'; }
  }

  const rotuloStatus = { confere: ['ok', 'bateu'], atencao: ['av', 'olhar com atenção'], divergente: ['er', 'não bateu'], vazio: ['av', 'sem texto'] };
  const paginaDoItem = (i) => {
    const it = est.itens[i];
    if (it.pagina) return it.pagina;
    const imp = paginaDaReferencia(est.d.trechos[i].referencia);
    return imp == null ? null : Math.min(Math.max(1, imp + (est.desloc ? est.desloc.valor : 0)), est.pdf.numPages);
  };

  function desenharResultado() {
    const e = est, r = resumo(e.itens);
    U.resultado.textContent = '';
    const lado = h('div');
    U.rodapeTxt = h('span'); U.marcar = h('button', { type: 'button', class: 'cf-btn ok', text: 'Marcar a norma como conferida', on: { click: marcarNorma } });
    U.resultado.appendChild(h('p', { class: 'cf-nota', text: r.confere + ' de ' + r.total + ' trechos batem por inteiro com o PDF; ' + r.atencao + ' pedem atenção e ' + r.divergente + ' não bateram. Olhe os ' + e.lista.length + ' trechos abaixo (todos os que não bateram, mais uma amostra dos que bateram).' }));
    if (e.desloc && e.desloc.valor !== 0) U.resultado.appendChild(h('p', { class: 'cf-nota', text: 'A numeração impressa das páginas da norma está ' + (e.desloc.valor > 0 ? e.desloc.valor + ' página(s) atrás' : -e.desloc.valor + ' página(s) à frente') + ' da do PDF (visto em ' + e.desloc.trechos + ' trechos). "Ver no PDF" já leva isso em conta.' }));
    e.lista.forEach((i) => lado.appendChild(carta(i)));
    U.pgNum = h('span'); U.tela = h('canvas', { 'aria-label': 'Página do PDF original' });
    const visor = h('div', { class: 'cf-visor' }, [h('div', { class: 'cf-vbar' }, [
      h('button', { type: 'button', class: 'cf-btn', text: '‹', 'aria-label': 'Página anterior', on: { click: () => verPagina((e.pagina || 1) - 1) } }), U.pgNum,
      h('button', { type: 'button', class: 'cf-btn', text: '›', 'aria-label': 'Próxima página', on: { click: () => verPagina((e.pagina || 1) + 1) } })]), U.tela]);
    U.resultado.appendChild(h('div', { class: 'cf-grade' }, [lado, visor]));
    U.resultado.appendChild(h('div', { class: 'cf-rodape' }, [U.rodapeTxt, U.marcar]));
    atualizarRodape();
    const primeira = e.lista.map(paginaDoItem).find(Boolean) || 1;
    verPagina(primeira);
  }

  function carta(i) {
    const e = est, it = e.itens[i], t = e.d.trechos[i], rs = rotuloStatus[it.status] || rotuloStatus.vazio, pg = paginaDoItem(i);
    const feito = e.revisados.has(i);
    const texto = h('div', { class: 'cf-texto' });
    segmentar(t.texto, it.nao).forEach((s) => texto.appendChild(s.d ? h('mark', { text: s.t }) : document.createTextNode(s.t)));
    const botao = h('button', { type: 'button', class: 'cf-btn' + (feito ? ' ok' : ''), text: feito ? '✓ Conferi' : 'Conferi este trecho' });
    const c = h('section', { class: 'cf-carta' + (feito ? ' visto' : '') }, [
      h('header', {}, [h('b', { text: t.referencia || 'Trecho ' + (i + 1) }), h('span', { class: 'cf-tag ' + rs[0], text: rs[1] }),
        h('button', { type: 'button', class: 'cf-btn', text: pg ? 'Ver no PDF (p. ' + pg + ')' : 'Ver no PDF', disabled: !pg, on: { click: () => pg && verPagina(pg) } }), botao]),
      texto]);
    botao.addEventListener('click', () => {
      if (e.revisados.has(i)) e.revisados.delete(i); else e.revisados.add(i);
      const novo = e.revisados.has(i);
      botao.textContent = novo ? '✓ Conferi' : 'Conferi este trecho'; botao.className = 'cf-btn' + (novo ? ' ok' : ''); c.className = 'cf-carta' + (novo ? ' visto' : '');
      atualizarRodape();
    });
    return c;
  }

  function atualizarRodape() {
    const p = podeMarcar(est.itens, est.revisados);
    U.marcar.disabled = !p.ok;
    U.rodapeTxt.textContent = p.ok ? 'Tudo olhado. Pode marcar.' : p.motivo;
  }

  function marcarNorma() {
    const e = est, p = podeMarcar(e.itens, e.revisados);
    if (!p.ok) { atualizarRodape(); return; }
    lerRegistro()[e.d.doc] = novoRegistro(e.d.doc, e.itens, { revisados: e.revisados.size, arquivo: e.arquivo });
    gravarRegistro();
    U.resultado.textContent = '';
    U.resultado.appendChild(h('p', { class: 'cf-nota', text: 'Marcada como conferida neste aparelho. Para valer no app: toque em Exportar (no alto), coloque o arquivo na pasta do projeto e rode npm run conferir:aplicar -- conferencias-paulus.json e depois npm run build:conhecimento.' }));
    U.resultado.appendChild(h('button', { type: 'button', class: 'cf-btn pri', text: 'Voltar à fila', on: { click: desenharLista } }));
  }

  function verPagina(n) {
    const e = est;
    if (!e || !e.pdf) return;
    n = Math.min(Math.max(1, n), e.pdf.numPages); e.pagina = n;
    U.pgNum.textContent = 'Página ' + n + ' de ' + e.pdf.numPages;
    const meu = ++tokenPag;
    e.pdf.getPage(n).then((pg) => {
      if (meu !== tokenPag) return;
      const v0 = pg.getViewport({ scale: 1 }), larg = Math.max(300, Math.min(U.tela.clientWidth || 600, 900));
      const vp = pg.getViewport({ scale: (larg / v0.width) * Math.min(2, window.devicePixelRatio || 1) });
      U.tela.width = Math.ceil(vp.width); U.tela.height = Math.ceil(vp.height);
      return pg.render({ canvasContext: U.tela.getContext('2d'), viewport: vp }).promise;
    }).catch(() => { /* renderização cancelada ou página inválida */ });
  }

  // ---------------------------------------------------------------- entrada
  // `quem` pode ser o id (doc) ou o título que aparece na fonte da resposta.
  function abrir(quem) {
    montar(); painel.hidden = false; U.fechar.focus();
    if (!quem) { desenharLista(); return; }
    U.corpo.textContent = '';
    carregarBase().then((m) => {
      const alvo = m.get(quem) || Array.from(m.values()).find((d) => d.titulo === quem);
      if (alvo && situacao(alvo) !== 'conferido') abrirDocumento(alvo); else desenharLista();
    }).catch(desenharLista);
  }
  window.PaulusConferencia = { abrir: abrir };
})();

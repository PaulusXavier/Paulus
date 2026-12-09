// Núcleo da fila de conferência das normas (v0.67.0): compara os trechos da base com o texto do PDF original.
// Sem DOM e sem rede: a tela (conferencia-ui.mjs) e os testes usam as mesmas funções.
// Ideia: cada trecho vira uma lista de palavras normalizadas; o texto do PDF também. Procuram-se sequências de 4 palavras
// (frases curtas: a frase inteira) e o que não aparece no PDF é apontado, para a pessoa olhar só o que merece olho.

const RE_DOC = /^[a-z0-9][a-z0-9-]*$/;

// Cada "token" é uma sequência de letras/números do texto original; `palavras` são as palavras normalizadas (sem acento, minúsculas).
export function tokens(texto) {
  const s = String(texto == null ? '' : texto);
  const lista = [], palavras = [];
  const re = /[\p{L}\p{N}]+/gu;
  let m;
  while ((m = re.exec(s))) {
    const ws = m[0].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
    lista.push({ ini: m.index, fim: m.index + m[0].length, de: palavras.length, ate: palavras.length + ws.length });
    for (const w of ws) palavras.push(w);
  }
  return { lista, palavras };
}
export const palavras = (texto) => tokens(texto).palavras;
export const normalizar = (texto) => palavras(texto).join(' ');

// Junta os itens de texto de uma página do pdf.js: refaz a hifenização de fim de linha e põe espaço onde a linha acaba.
export function juntarItens(itens) {
  let out = '';
  const lista = Array.isArray(itens) ? itens : [];
  for (let i = 0; i < lista.length; i++) {
    let s = lista[i] && typeof lista[i].str === 'string' ? lista[i].str : '';
    if (lista[i] && lista[i].hasEOL) {
      const prox = lista[i + 1] && typeof lista[i + 1].str === 'string' ? lista[i + 1].str : '';
      if (/\p{L}-$/u.test(s) && /^\p{Ll}/u.test(prox)) { out += s.slice(0, -1); continue; }
      out += s + ' ';
    } else out += s;
  }
  return out;
}

// Página impressa citada na referência ("Apresentação (parte 1), p. 7", "pp. 12-14", "pág. 9"); null quando não há.
export function paginaDaReferencia(ref) {
  const m = /\bpp?\.\s*(\d{1,5})/i.exec(String(ref || '')) || /\bp[áa]g(?:ina|\.)?s?\s*(\d{1,5})/i.exec(String(ref || ''));
  return m ? Number(m[1]) : null;
}

// `quantos` índices espalhados de 0 a total-1, sempre com o primeiro e o último (igual ao de scripts/conferir.mjs).
export function amostrar(total, quantos) {
  if (!(total > 0) || !(quantos > 0)) return [];
  if (quantos >= total) return Array.from({ length: total }, (_, i) => i);
  if (quantos === 1) return [0];
  const idx = [];
  for (let i = 0; i < quantos; i++) idx.push(Math.round(i * (total - 1) / (quantos - 1)));
  return Array.from(new Set(idx));
}

// ---------------------------------------------------------------- índice do PDF
// paginasTexto: um texto por página do PDF (a primeira é a página 1).
export function indexar(paginasTexto) {
  const todas = [], inicio = [];
  for (const t of paginasTexto || []) { inicio.push(todas.length); for (const w of palavras(t)) todas.push(w); }
  return { palavras: todas, inicio, paginas: inicio.length, tabelas: new Map() };
}
function tabela(ix, k) {
  let t = ix.tabelas.get(k);
  if (t) return t;
  t = new Map();
  for (let i = 0; i + k <= ix.palavras.length; i++) {
    const chave = ix.palavras.slice(i, i + k).join(' ');
    const l = t.get(chave);
    if (!l) t.set(chave, [i]); else if (l.length < 12) l.push(i);
  }
  ix.tabelas.set(k, t);
  return t;
}
function paginaDaPosicao(ix, pos) {
  let a = 0, b = ix.inicio.length - 1;
  while (a < b) { const m = (a + b + 1) >> 1; if (ix.inicio[m] <= pos) a = m; else b = m - 1; }
  return a + 1;
}

// Um trecho contra o PDF. status: confere (todas as palavras e junções aparecem), atencao (poucas dúvidas), divergente, vazio.
// `nao` = índices (das palavras normalizadas) que merecem olho; `pagina` = página do PDF onde o trecho mais aparece.
export function conferirTrecho(ix, texto, opc) {
  const tk = tokens(texto), W = tk.palavras, n = W.length;
  if (!n) return { status: 'vazio', cobertura: 0, pagina: null, nao: [], palavras: 0 };
  const k = n < 8 ? n : 4, tab = tabela(ix, k);
  const cob = new Uint8Array(n), jun = new Uint8Array(Math.max(0, n - 1)), votos = new Map();
  for (let s = 0; s + k <= n; s++) {
    const pos = tab.get(W.slice(s, s + k).join(' '));
    if (!pos) continue;
    for (let j = s; j < s + k; j++) cob[j] = 1;
    for (let j = s; j < s + k - 1; j++) jun[j] = 1;
    for (const p of pos.slice(0, 6)) { const pg = paginaDaPosicao(ix, p); votos.set(pg, (votos.get(pg) || 0) + 1); }
  }
  const nao = new Set();
  for (let j = 0; j < n; j++) if (!cob[j]) nao.add(j);
  // junção quebrada entre duas palavras que bateram: falta ou sobra texto ali; destaca as duas
  for (let j = 0; j < n - 1; j++) if (!jun[j] && cob[j] && cob[j + 1]) { nao.add(j); nao.add(j + 1); }
  const lista = Array.from(nao).sort((a, b) => a - b);
  let status;
  if (!lista.length) status = 'confere';
  else if (n < 8) status = 'divergente';
  else status = lista.length <= Math.max(2, Math.floor(n * 0.05)) ? 'atencao' : 'divergente';
  let pagina = null, melhor = 0;
  const esp = opc && opc.esperada > 0 ? opc.esperada : null;
  votos.forEach((v, pg) => { if (v > melhor) { melhor = v; pagina = pg; } });
  if (esp && votos.has(esp) && votos.get(esp) >= melhor * 0.5) pagina = esp;
  return { status: status, cobertura: (n - lista.length) / n, pagina: pagina, nao: lista, palavras: n };
}

// Diferença típica (página do PDF − página impressa), vista nos trechos que bateram; null se não há base para dizer.
export function deslocamento(itens, trechos) {
  const cont = new Map();
  let amostra = 0;
  (itens || []).forEach((it, i) => {
    if (!it || it.status === 'vazio' || it.status === 'divergente' || !it.pagina || it.palavras < 8) return;
    const imp = paginaDaReferencia(trechos[i] && trechos[i].referencia);
    if (imp == null) return;
    const d = it.pagina - imp;
    cont.set(d, (cont.get(d) || 0) + 1); amostra++;
  });
  let valor = null, n = 0;
  cont.forEach((c, d) => { if (c > n) { n = c; valor = d; } });
  if (valor === null || amostra < 3 || n / amostra < 0.5) return null;
  return { valor: valor, trechos: n };
}

export function conferirDocumento(ix, trechos) {
  const lista = trechos || [];
  let itens = lista.map((t) => conferirTrecho(ix, t.texto));
  const desloc = deslocamento(itens, lista);
  if (desloc && desloc.valor !== 0) {
    itens = lista.map((t, i) => {
      const imp = paginaDaReferencia(t.referencia);
      return imp == null ? itens[i] : conferirTrecho(ix, t.texto, { esperada: imp + desloc.valor });
    });
  }
  return { itens: itens, desloc: desloc };
}

export function resumo(itens) {
  const r = { total: (itens || []).length, confere: 0, atencao: 0, divergente: 0, vazio: 0 };
  for (const it of itens || []) r[it.status] = (r[it.status] || 0) + 1;
  r.achados = r.confere + r.atencao;
  r.pct = r.total ? Math.round(100 * r.achados / r.total) : 0;
  return r;
}

// O que uma pessoa precisa olhar: tudo que não bateu por inteiro + uma amostra espalhada dos que bateram.
export function paraRevisar(itens, quantos) {
  const lista = itens || [], q = quantos == null ? 8 : quantos;
  const sel = new Set(), bateu = [];
  lista.forEach((it, i) => { if (it.status === 'confere') bateu.push(i); else sel.add(i); });
  for (const j of amostrar(bateu.length, q)) sel.add(bateu[j]);
  return Array.from(sel).sort((a, b) => a - b);
}

// Só libera "conferido" quando o PDF parece ser o certo e a pessoa olhou tudo o que a lista pede.
export function podeMarcar(itens, revisados, quantos) {
  const lista = itens || [];
  if (!lista.length) return { ok: false, motivo: 'Anexe o PDF original para começar.', faltam: 0 };
  const r = resumo(lista);
  if (r.pct < 50) return { ok: false, motivo: 'Só ' + r.pct + '% dos trechos aparecem neste PDF: confira se é o documento certo.', faltam: 0 };
  const visto = new Set(revisados || []);
  const faltam = paraRevisar(lista, quantos).filter((i) => !visto.has(i)).length;
  if (faltam) return { ok: false, motivo: 'Faltam ' + faltam + (faltam === 1 ? ' trecho' : ' trechos') + ' para você olhar.', faltam: faltam };
  return { ok: true, motivo: '', faltam: 0 };
}

// Divide o texto original em pedaços {t, d}: d = true onde há palavra a destacar. Juntar todos os `t` devolve o texto exato.
export function segmentar(texto, naoIdx) {
  const s = String(texto == null ? '' : texto), tk = tokens(s), nao = new Set(naoIdx || []);
  const marcados = tk.lista.filter((t) => { for (let w = t.de; w < t.ate; w++) if (nao.has(w)) return true; return false; });
  const blocos = [];
  for (const t of marcados) {
    const ult = blocos[blocos.length - 1];
    if (ult && !/[\p{L}\p{N}]/u.test(s.slice(ult.fim, t.ini)) && t.ini - ult.fim <= 3) ult.fim = t.fim;
    else blocos.push({ ini: t.ini, fim: t.fim });
  }
  const out = [];
  let pos = 0;
  for (const b of blocos) {
    if (b.ini > pos) out.push({ t: s.slice(pos, b.ini), d: false });
    out.push({ t: s.slice(b.ini, b.fim), d: true });
    pos = b.fim;
  }
  if (pos < s.length) out.push({ t: s.slice(pos), d: false });
  return out;
}

// ---------------------------------------------------------------- registro (o que fica guardado e o que se exporta)
export function nomeValido(doc) { return typeof doc === 'string' && RE_DOC.test(doc); }

export function novoRegistro(doc, itens, opc) {
  if (!nomeValido(doc)) throw new Error('Nome de documento inválido: ' + doc);
  const o = opc || {}, r = resumo(itens), em = o.agora == null ? new Date() : new Date(o.agora);
  return { doc: doc, em: em.toISOString(), total: r.total, confere: r.confere, atencao: r.atencao, divergente: r.divergente, revisados: o.revisados || 0, pdf: String(o.arquivo || '').slice(0, 120) };
}

function entradas(registro) {
  const lista = Array.isArray(registro) ? registro : Object.keys(registro || {}).map((k) => registro[k]);
  for (const e of lista) if (!e || !nomeValido(e.doc)) throw new Error('Registro com nome de documento inválido: ' + (e && e.doc));
  return lista.slice().sort((a, b) => (a.doc < b.doc ? -1 : 1));
}

// JSON que o botão "Exportar" baixa e `npm run conferir:aplicar` lê.
export function exportar(registro, agora) {
  return JSON.stringify({ versao: 1, geradoEm: new Date(agora == null ? Date.now() : agora).toISOString(), conferencias: entradas(registro) }, null, 2);
}

export function comandos(registro) {
  return entradas(registro).map((e) => 'npm run conferir -- ' + e.doc + ' --conferido');
}

// Lê e valida o arquivo exportado (texto ou objeto). Recusa nome de documento que não seja só minúsculas, números e hífen.
export function lerExportacao(entrada) {
  let j = entrada;
  if (typeof entrada === 'string') { try { j = JSON.parse(entrada); } catch (e) { throw new Error('O arquivo não é um JSON válido.'); } }
  if (!j || j.versao !== 1 || !Array.isArray(j.conferencias)) throw new Error('Arquivo de conferências não reconhecido (esperava versao 1).');
  return { versao: 1, conferencias: entradas(j.conferencias) };
}

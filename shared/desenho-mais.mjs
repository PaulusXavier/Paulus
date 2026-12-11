// Mais tipos de diagrama, desenhados no aparelho (sem IA, sem rede): SWOT, kanban, etapas (escada), checklist e quadro (5W2H, canvas).
// Mesmo contrato de desenho.mjs: cada layout devolve { w, h, svg, desc } ou null; a moldura (título/rodapé) é de desenhoSVG.
// Nomes com prefixo dsx (o build concatena módulos). Import circular com desenho.mjs é seguro: tudo é usado só em tempo de chamada.
import { dsnE, dsnN, dsnTxt, dsnSemAcento, dsnLista, dsnQuebrar, dsnTexto, dsnCaixa, dsnTam, dsnIcone, dsnIconeNome, dsnItens } from './desenho.mjs';
import { DSW_TIPOS, dswDesenhar, dswLerPedido } from './desenho-trabalho.mjs';
import { dsyGenograma, dsySequencia, dsyCronograma, dsyRaias } from './desenho-novos.mjs';
import { DSZ_TIPOS, dszDesenhar, dszLerPedido } from './desenho-extra.mjs';

const DSX_TIPOS = { swot: 'swot', fofa: 'swot', 'analise-swot': 'swot', kanban: 'kanban', 'quadro-kanban': 'kanban', etapas: 'etapas', escada: 'etapas', degraus: 'etapas', checklist: 'checklist', 'lista-de-verificacao': 'checklist', quadro: 'quadro', '5w2h': 'quadro', canvas: 'quadro', genograma: 'genograma', sequencia: 'sequencia', 'diagrama-de-sequencia': 'sequencia', cronograma: 'cronograma', gantt: 'cronograma', 'grafico-de-gantt': 'cronograma', 'diagrama-de-gantt': 'cronograma', raias: 'raias', swimlane: 'raias', 'fluxo-com-raias': 'raias', 'fluxograma-com-raias': 'raias', 'fluxo-por-responsavel': 'raias' };
export function dsxNormTipo(t) {
  const s = dsnSemAcento(String(t || '')).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (Object.prototype.hasOwnProperty.call(DSW_TIPOS, s)) return DSW_TIPOS[s];
  if (Object.prototype.hasOwnProperty.call(DSZ_TIPOS, s)) return DSZ_TIPOS[s];
  return Object.prototype.hasOwnProperty.call(DSX_TIPOS, s) ? DSX_TIPOS[s] : null;
}
export function dsxDesenhar(tipo, spec, T) {
  if (tipo === 'arvore-problemas' || tipo === 'linha-vida' || tipo === 'roda' || tipo === 'gut') return dswDesenhar(tipo, spec, T);
  if (tipo === 'ishikawa' || tipo === 'rede' || tipo === 'pontos' || tipo === 'semana' || tipo === 'calendario' || tipo === 'porques') return dszDesenhar(tipo, spec, T);
  return tipo === 'swot' ? dsxSwot(spec, T) : tipo === 'kanban' ? dsxKanban(spec, T) : tipo === 'etapas' ? dsxEtapas(spec, T) : tipo === 'checklist' ? dsxChecklist(spec, T) : tipo === 'quadro' ? dsxQuadro(spec, T) : tipo === 'genograma' ? dsyGenograma(spec, T) : tipo === 'sequencia' ? dsySequencia(spec, T) : tipo === 'cronograma' ? dsyCronograma(spec, T) : tipo === 'raias' ? dsyRaias(spec, T) : null;
}
function dsxChaves(spec) { const K = {}; Object.keys(spec).forEach(function (k) { K[dsnSemAcento(k).toLowerCase().replace(/[^a-z0-9]/g, '')] = spec[k]; }); return K; }
function dsxItem(x, max) { if (x == null || typeof x !== 'object') x = { texto: x }; return { t: dsnTxt(x.texto != null ? x.texto : x.titulo, max || 90), nota: dsnTxt(x.nota || x.etiqueta, 60), feito: x.feito == null ? null : !!x.feito }; }
// lista com marcadores, quebrando linhas; devolve { svg, h }
function dsxLista(itens, x, y, w, fs, T, cor) {
  const lh = fs * 1.3; let yy = y, s = '';
  itens.forEach(function (t) {
    const l = dsnQuebrar(t, w - 16, fs);
    s += '<circle cx="' + dsnN(x + 4) + '" cy="' + dsnN(yy + lh / 2) + '" r="2.8" fill="' + cor + '"/>' + dsnTexto(l, x + 14, yy + l.length * lh / 2, fs, T.tx, { anc: 'start' });
    yy += l.length * lh + 7;
  });
  return { svg: s, h: yy - y };
}
function dsxAltura(itens, w, fs) { return itens.reduce(function (h, t) { return h + dsnQuebrar(t, w - 16, fs).length * fs * 1.3 + 7; }, 0); }

// ---------------------------------------------------------------- SWOT (forças, fraquezas, oportunidades, ameaças)
function dsxSwot(spec, T) {
  const K = dsxChaves(spec), q = Array.isArray(spec.quadrantes) ? spec.quadrantes : [];
  const defs = [['forcas', 'Forças', 'S', 1], ['fraquezas', 'Fraquezas', 'W', 3], ['oportunidades', 'Oportunidades', 'O', 0], ['ameacas', 'Ameaças', 'T', 2]];
  const cel = defs.map(function (d, i) {
    const v = K[d[0]] != null ? K[d[0]] : q[i] && typeof q[i] === 'object' && !Array.isArray(q[i]) ? q[i].itens : q[i];
    return { titulo: d[1], letra: d[2], cor: T.ac[d[3]], fundo: T.cl[d[3]], itens: dsnLista(v, 8, 90) };
  });
  if (cel.filter(function (c) { return c.itens.length; }).length < 2) return null;
  const cw = 340, gap = 14, hh = 40, x0 = 34, y0 = 28, p = [];
  const rh = [0, 1].map(function (r) { return Math.max(130, hh + 14 + Math.max(dsxAltura(cel[r * 2].itens, cw - 28, 14), dsxAltura(cel[r * 2 + 1].itens, cw - 28, 14)) + 8); });
  [['Ajudam', 0], ['Atrapalham', 1]].forEach(function (c) { p.push(dsnTexto([c[0]], x0 + c[1] * (cw + gap) + cw / 2, 10, 13, T.mudo, { neg: true })); });
  [['Origem interna', 0], ['Origem externa', 1]].forEach(function (r) { const cy = y0 + (r[1] ? rh[0] + gap : 0) + rh[r[1]] / 2; p.push('<g transform="rotate(-90 14 ' + dsnN(cy) + ')">' + dsnTexto([r[0]], 14, cy, 13, T.mudo, { neg: true }) + '</g>'); });
  cel.forEach(function (c, i) {
    const X = x0 + (i % 2) * (cw + gap), Y = y0 + (i > 1 ? rh[0] + gap : 0), H = rh[i > 1 ? 1 : 0];
    p.push('<rect x="' + X + '" y="' + dsnN(Y) + '" width="' + cw + '" height="' + H + '" rx="12" fill="' + c.fundo + '" stroke="' + c.cor + '" stroke-width="2"/>');
    p.push('<rect x="' + X + '" y="' + dsnN(Y) + '" width="' + cw + '" height="' + hh + '" rx="12" fill="' + c.cor + '"/><rect x="' + X + '" y="' + dsnN(Y + hh - 12) + '" width="' + cw + '" height="12" fill="' + c.cor + '"/>');
    p.push('<circle cx="' + (X + 24) + '" cy="' + dsnN(Y + hh / 2) + '" r="13" fill="' + T.bg + '"/>' + dsnTexto([c.letra], X + 24, Y + hh / 2, 14, c.cor, { neg: true }) + dsnTexto([c.titulo], X + 46, Y + hh / 2, 17, T.bg, { neg: true, anc: 'start' }));
    p.push(c.itens.length ? dsxLista(c.itens, X + 16, Y + hh + 14, cw - 28, 14, T, c.cor).svg : dsnTexto(['—'], X + 18, Y + hh + 26, 15, T.mudo, { anc: 'start' }));
  });
  return { w: x0 + 2 * cw + gap, h: y0 + rh[0] + rh[1] + gap, svg: p.join(''), desc: 'Análise SWOT: ' + cel.map(function (c) { return c.titulo + ' (' + c.itens.join('; ') + ')'; }).join('. ') + '.' };
}

// ---------------------------------------------------------------- kanban
function dsxKanban(spec, T) {
  const cols = (Array.isArray(spec.colunas) ? spec.colunas : []).slice(0, 6).map(function (c, i) {
    if (c == null || typeof c !== 'object') c = { titulo: c };
    const cs = (Array.isArray(c.cartoes) ? c.cartoes : Array.isArray(c.itens) ? c.itens : []).slice(0, 12).map(function (x) { return dsxItem(x, 90); }).filter(function (x) { return x.t; });
    return { titulo: dsnTxt(c.titulo, 28) || 'Coluna ' + (i + 1), cs: cs };
  });
  if (cols.length < 2) return null;
  const cw = 230, gap = 16, pad = 12, fs = 13.5, lh = fs * 1.3;
  cols.forEach(function (c) {
    c.cs.forEach(function (k) { k.l = dsnQuebrar(k.t, cw - 2 * pad - 26, fs); k.h = 24 + k.l.length * lh + (k.nota ? 20 : 0); });
    c.h = 46 + c.cs.reduce(function (h, k) { return h + k.h + 10; }, 0) + 8;
  });
  const H = Math.max(120, Math.max.apply(null, cols.map(function (c) { return c.h; }))), p = [];
  cols.forEach(function (c, i) {
    const X = i * (cw + gap), ac = T.ac[i % T.ac.length];
    p.push('<rect x="' + X + '" y="0" width="' + cw + '" height="' + H + '" rx="12" fill="' + T.cl[i % T.cl.length] + '"/><rect x="' + X + '" y="0" width="' + cw + '" height="6" rx="3" fill="' + ac + '"/>');
    p.push(dsnTexto(dsnQuebrar(c.titulo, cw - 70, 15, true).slice(0, 1), X + pad, 26, 15, T.tx, { neg: true, anc: 'start' }) + '<circle cx="' + (X + cw - 24) + '" cy="26" r="11" fill="' + ac + '"/>' + dsnTexto([String(c.cs.length)], X + cw - 24, 26, 12, T.bg, { neg: true }));
    let y = 46;
    c.cs.forEach(function (k) {
      p.push('<rect x="' + (X + pad) + '" y="' + y + '" width="' + (cw - 2 * pad) + '" height="' + k.h + '" rx="8" fill="' + T.bg + '" stroke="' + T.ln + '" stroke-width="1"/><rect x="' + (X + pad) + '" y="' + y + '" width="5" height="' + k.h + '" rx="2" fill="' + ac + '"/>');
      p.push(dsnTexto(k.l, X + pad + 16, y + 12 + k.l.length * lh / 2, fs, T.tx, { anc: 'start' }));
      if (k.nota) p.push('<rect x="' + (X + pad + 14) + '" y="' + dsnN(y + k.h - 26) + '" width="' + dsnN(dsnTam([k.nota], 11, true) + 14) + '" height="18" rx="9" fill="' + T.cl[i % T.cl.length] + '"/>' + dsnTexto([k.nota], X + pad + 21, y + k.h - 17, 11, ac, { neg: true, anc: 'start' }));
      y += k.h + 10;
    });
  });
  return { w: cols.length * cw + (cols.length - 1) * gap, h: H, svg: p.join(''), desc: 'Quadro kanban: ' + cols.map(function (c) { return c.titulo + ' (' + c.cs.map(function (k) { return k.t; }).join('; ') + ')'; }).join('. ') + '.' };
}

// ---------------------------------------------------------------- etapas (escada ascendente)
function dsxEtapas(spec, T) {
  const et = (Array.isArray(spec.etapas) ? spec.etapas : []).slice(0, 8).map(function (x) {
    if (x == null || typeof x !== 'object') x = { titulo: x };
    return { t: dsnTxt(x.titulo != null ? x.titulo : x.texto, 50), d: x.titulo != null ? dsnTxt(x.texto, 110) : '', icone: x.icone };
  }).filter(function (x) { return x.t; });
  if (et.length < 2) return null;
  const cw = 176, gap = 10, p = [];
  let prev = 0;
  et.forEach(function (e) {
    e.lt = dsnQuebrar(e.t, cw - 26, 15, true); e.ld = e.d ? dsnQuebrar(e.d, cw - 26, 12.5) : [];
    e.h = Math.max(36 + e.lt.length * 19.5 + (e.ld.length ? e.ld.length * 16.3 + 6 : 0) + 14, prev + 46); prev = e.h;
  });
  const top = 26, H = et[et.length - 1].h + top;
  et.forEach(function (e, i) {
    const X = i * (cw + gap), Y = H - e.h, ac = T.ac[i % T.ac.length], ic = e.icone && dsnIconeNome(e.icone);
    p.push('<rect x="' + X + '" y="' + Y + '" width="' + cw + '" height="' + e.h + '" rx="10" fill="' + T.cl[i % T.cl.length] + '" stroke="' + ac + '" stroke-width="2"/>');
    p.push('<circle cx="' + (X + cw / 2) + '" cy="' + Y + '" r="19" fill="' + ac + '"/>' + (ic ? dsnIcone(e.icone, X + cw / 2, Y, 22, T.bg) : dsnTexto([String(i + 1)], X + cw / 2, Y, 18, T.bg, { neg: true })));
    p.push(dsnTexto(e.lt, X + cw / 2, Y + 30 + e.lt.length * 19.5 / 2, 15, T.tx, { neg: true }));
    if (e.ld.length) p.push(dsnTexto(e.ld, X + cw / 2, Y + 36 + e.lt.length * 19.5 + e.ld.length * 16.3 / 2, 12.5, T.mudo));
  });
  return { w: et.length * cw + (et.length - 1) * gap, h: H, svg: p.join(''), desc: 'Etapas em escada: ' + et.map(function (e, i) { return (i + 1) + ') ' + e.t; }).join('; ') + '.' };
}

// ---------------------------------------------------------------- checklist (com barra de progresso só se "feito" foi informado)
function dsxChecklist(spec, T) {
  let gr = Array.isArray(spec.grupos) ? spec.grupos : [];
  if (!gr.length && Array.isArray(spec.itens)) gr = [{ itens: spec.itens }];
  gr = gr.slice(0, 8).map(function (g) { if (g == null || typeof g !== 'object') g = { itens: [g] }; return { t: dsnTxt(g.titulo, 60), it: (Array.isArray(g.itens) ? g.itens : []).slice(0, 20).map(function (x) { return dsxItem(x, 120); }).filter(function (x) { return x.t; }) }; }).filter(function (g) { return g.it.length; });
  if (!gr.length) return null;
  const W = 560, p = []; let y = 0, total = 0, feitos = 0, marcou = false;
  gr.forEach(function (g, gi) {
    const ac = T.ac[gi % T.ac.length];
    if (g.t) { p.push(dsnTexto([g.t], 4, y + 12, 17, ac, { neg: true, anc: 'start' }) + '<line x1="0" y1="' + (y + 28) + '" x2="' + W + '" y2="' + (y + 28) + '" stroke="' + ac + '" stroke-width="2"/>'); y += 40; }
    g.it.forEach(function (k) {
      const l = dsnQuebrar(k.t, W - 56, 15), h = Math.max(30, l.length * 19.5 + 8) + (k.nota ? 17 : 0);
      total++; if (k.feito != null) marcou = true; if (k.feito) feitos++;
      p.push('<rect x="4" y="' + (y + 2) + '" width="22" height="22" rx="5" fill="' + (k.feito ? ac : T.bg) + '" stroke="' + ac + '" stroke-width="2"/>' + (k.feito ? '<path d="M9 14l4 4 8-9" fill="none" stroke="' + T.bg + '" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>' : ''));
      p.push(dsnTexto(l, 40, y + 13 + (l.length - 1) * 9.75, 15, k.feito ? T.mudo : T.tx, { anc: 'start' }));
      if (k.nota) p.push(dsnTexto([k.nota], 40, y + l.length * 19.5 + 10, 12.5, T.mudo, { anc: 'start' }));
      y += h + 6;
    });
    y += 10;
  });
  if (marcou) {
    const f = total ? feitos / total : 0;
    p.push('<rect x="0" y="' + y + '" width="' + W + '" height="12" rx="6" fill="' + T.cl[0] + '"/>' + (f > 0 ? '<rect x="0" y="' + y + '" width="' + dsnN(W * f) + '" height="12" rx="6" fill="' + T.ac[1] + '"/>' : '') + dsnTexto([feitos + ' de ' + total + ' concluídos'], W / 2, y + 30, 13, T.mudo));
    y += 44;
  }
  return { w: W, h: Math.max(40, y - 6), svg: p.join(''), desc: 'Lista de verificação com ' + total + ' itens' + (marcou ? ', ' + feitos + ' concluídos' : '') + '.' };
}

// ---------------------------------------------------------------- quadro (blocos com título e itens; serve para 5W2H, canvas, plano de ação)
const DSX_5W2H = [['oque', 'O quê?'], ['porque', 'Por quê?'], ['onde', 'Onde?'], ['quando', 'Quando?'], ['quem', 'Quem?'], ['como', 'Como?'], ['quanto', 'Quanto?']];
function dsxQuadro(spec, T) {
  let bl = Array.isArray(spec.blocos) ? spec.blocos : [];
  if (!bl.length) { const K = dsxChaves(spec); bl = DSX_5W2H.filter(function (d) { return K[d[0]] != null; }).map(function (d) { return { titulo: d[1], itens: K[d[0]] }; }); }
  bl = bl.slice(0, 9).map(function (b) {
    if (b == null || typeof b !== 'object') b = { titulo: b };
    return { t: dsnTxt(b.titulo, 40), it: dsnLista(b.itens != null ? b.itens : b.texto, 8, 100), icone: b.icone };
  }).filter(function (b) { return b.t || b.it.length; });
  if (bl.length < 2) return null;
  const n = bl.length, cols = n <= 3 ? n : n === 4 ? 2 : 3, cw = 250, gap = 14, hh = 36, p = [];
  const rows = Math.ceil(n / cols), rh = [];
  for (let r = 0; r < rows; r++) rh.push(Math.max(96, hh + 14 + Math.max.apply(null, bl.slice(r * cols, r * cols + cols).map(function (b) { return dsxAltura(b.it, cw - 28, 14); })) + 6));
  bl.forEach(function (b, i) {
    const r = Math.floor(i / cols), X = (i % cols) * (cw + gap); let Y = 0; for (let k = 0; k < r; k++) Y += rh[k] + gap;
    const ac = T.ac[i % T.ac.length], ic = b.icone && dsnIconeNome(b.icone);
    p.push('<rect x="' + X + '" y="' + Y + '" width="' + cw + '" height="' + rh[r] + '" rx="12" fill="' + T.cl[i % T.cl.length] + '" stroke="' + ac + '" stroke-width="2"/><rect x="' + X + '" y="' + Y + '" width="' + cw + '" height="' + hh + '" rx="12" fill="' + ac + '"/><rect x="' + X + '" y="' + (Y + hh - 12) + '" width="' + cw + '" height="12" fill="' + ac + '"/>');
    p.push((ic ? dsnIcone(b.icone, X + 22, Y + hh / 2, 20, T.bg) : '') + dsnTexto(dsnQuebrar(b.t, cw - 56, 15, true).slice(0, 1), X + (ic ? 40 : 14), Y + hh / 2, 15, T.bg, { neg: true, anc: 'start' }));
    if (b.it.length) p.push(dsxLista(b.it, X + 14, Y + hh + 14, cw - 28, 14, T, ac).svg);
  });
  let H = -gap; rh.forEach(function (h) { H += h + gap; });
  return { w: cols * cw + (cols - 1) * gap, h: H, svg: p.join(''), desc: 'Quadro com ' + n + ' blocos: ' + bl.map(function (b) { return b.t + (b.it.length ? ' (' + b.it.join('; ') + ')' : ''); }).join('. ') + '.' };
}

// ---------------------------------------------------------------- pedido em frase ("faça uma análise SWOT: Forças: a; b ...")
function dsxSecoes(corpo) {
  const sec = []; let cur = null;
  String(corpo || '').split('\n').forEach(function (l) {
    const m = /^\s*(?![-*•+]\s)([^:\n]{1,40}):\s*(.*)$/.exec(l);
    if (m) { cur = { t: dsnTxt(m[1], 40), it: [] }; sec.push(cur); if (m[2].trim()) cur.it = dsnItens(m[2].indexOf(';') >= 0 ? m[2] : m[2].replace(/,/g, ';')); return; }
    const b = l.replace(/^\s*(?:[-*•+]|\d+[.)])\s+/, '').trim(); if (b && cur) cur.it.push(dsnTxt(b, 90));
  });
  return sec.filter(function (s) { return s.it.length; }).slice(0, 8);
}
export function dsxLerPedido(hs, head, corpo) {
  const trab = dswLerPedido(hs, head, corpo) || dszLerPedido(hs, head, corpo); if (trab) return trab;
  const tipos = [['swot', /\b(swot|fofa)\b/], ['kanban', /\bkanban\b/], ['etapas', /\b(escada|degraus)\b/]];
  let tipo = null, m = null; for (const par of tipos) { m = par[1].exec(hs); if (m) { tipo = par[0]; break; } }
  if (!tipo) return null;
  const titulo = dsnTxt(head.slice(m.index + m[0].length).replace(/^\s*(?:sobre|de|do|da|dos|das|para|com|em)\s+/i, ''), 80) || undefined;
  if (tipo === 'etapas') { const it = dsnItens(corpo); return it.length >= 2 && it.length <= 8 ? { tipo: 'etapas', titulo: titulo, etapas: it } : null; }
  const sec = dsxSecoes(corpo);
  if (tipo === 'kanban') return sec.length >= 2 ? { tipo: 'kanban', titulo: titulo, colunas: sec.map(function (s) { return { titulo: s.t, cartoes: s.it }; }) } : null;
  const spec = { tipo: 'swot', titulo: titulo };
  sec.forEach(function (s) { const k = dsnSemAcento(s.t).toLowerCase(); const c = /forc/.test(k) ? 'forcas' : /fraq/.test(k) ? 'fraquezas' : /oportun/.test(k) ? 'oportunidades' : /amea/.test(k) ? 'ameacas' : null; if (c) spec[c] = s.it; });
  return Object.keys(spec).length >= 4 ? spec : null;
}

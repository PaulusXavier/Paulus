// Desenho local de diagramas: fluxograma, organograma, mapa mental, linha do tempo, ciclo, matriz, Venn, pirâmide, funil e comparativo.
// Layout automático no aparelho (sem IA, sem rede, sem cota): posições, quebra de texto e setas calculadas aqui, sem caixa sobreposta.
// A IA pode escrever um bloco ```diagrama com JSON curto; o console chama desenhoDeBloco() e desenha. Nomes com prefixo dsn/DSN/desenho (o build concatena módulos).

import { dsxNormTipo, dsxDesenhar, dsxLerPedido } from './desenho-mais.mjs';

export const DSN_FONTE = "Roboto,'Helvetica Neue',Arial,'Liberation Sans',sans-serif";
const DSN_TEMAS = {
  suas: { bg: '#ffffff', tx: '#16324f', mudo: '#5b7083', ln: '#7a8fa3', ac: ['#1f6fb2', '#2a9d8f', '#d98a1c', '#c8553d', '#6a4c93', '#3d8b5a'], cl: ['#e3f0fa', '#dff3f0', '#fdf1dc', '#f9e3de', '#ece5f4', '#e0f1e6'] },
  oceano: { bg: '#ffffff', tx: '#0b2e4a', mudo: '#506b80', ln: '#6d8aa0', ac: ['#0b6e99', '#1a9bbf', '#2c7da0', '#144d73', '#4aa3c7', '#0f8b8d'], cl: ['#e1f1f8', '#e0f4f8', '#e3eff5', '#dde8f0', '#e8f3f9', '#dff3f2'] },
  floresta: { bg: '#ffffff', tx: '#1d3a28', mudo: '#587063', ln: '#7d9a86', ac: ['#2f7d4f', '#5a9e3a', '#a08a1f', '#7a5c3a', '#3a8a7a', '#6b8e23'], cl: ['#e3f3e8', '#eaf5df', '#f6f1d9', '#efe6dc', '#dff1ed', '#ecf2da'] },
  quente: { bg: '#fffaf5', tx: '#4a2a14', mudo: '#80604a', ln: '#a88468', ac: ['#c8553d', '#d98a1c', '#b5483a', '#8c5a2b', '#e07a3f', '#a33f5c'], cl: ['#fbe5df', '#fdf0d9', '#f7dcd7', '#f1e4d6', '#fde6d6', '#f5dde4'] },
  sobrio: { bg: '#ffffff', tx: '#222222', mudo: '#666666', ln: '#888888', ac: ['#333333', '#5a6b7a', '#7a7a7a', '#4a5a4a', '#6a5a6a', '#444c55'], cl: ['#eeeeee', '#e8edf1', '#efefef', '#e9eee9', '#eeeaee', '#e9ebee'] },
  vivo: { bg: '#ffffff', tx: '#1a1a2e', mudo: '#5a5a70', ln: '#8080a0', ac: ['#e63946', '#2a9d8f', '#f4a261', '#3a86ff', '#8338ec', '#06a77d'], cl: ['#fde4e6', '#dff3f0', '#fdeede', '#dfeaff', '#ece0fd', '#dcf3ec'] },
  contraste: { bg: '#ffffff', tx: '#000000', mudo: '#333333', ln: '#222222', ac: ['#0033a0', '#006b3c', '#8a4b00', '#b00020', '#5a1a99', '#005f73'], cl: ['#dfe8ff', '#d9f2e4', '#fbe9cc', '#fbdde2', '#eadcf8', '#d6eef2'] },
  lavanda: { bg: '#ffffff', tx: '#2b2140', mudo: '#6a5f80', ln: '#8d82a6', ac: ['#6a4c93', '#8a5fb8', '#4f6fb5', '#a1478c', '#3f8a9e', '#7b5ea7'], cl: ['#ece5f4', '#f1e6f8', '#e2e9f6', '#f5e3f0', '#dff0f4', '#eee8f6'] },
  terra: { bg: '#fffdf8', tx: '#3a2c1f', mudo: '#74614f', ln: '#9c8872', ac: ['#8c5a2b', '#6b8e23', '#b5651d', '#4f6b4a', '#a0522d', '#7a6a2f'], cl: ['#f1e4d6', '#ecf2da', '#f8e6d2', '#e3ece0', '#f3e0d6', '#f0ecd6'] },
  escuro: { bg: '#0f1b26', tx: '#e8f0f7', mudo: '#9db2c4', ln: '#6f8aa3', ac: ['#4aa3e0', '#4cc9b0', '#f2b84b', '#f07a62', '#a98be0', '#6cc58a'], cl: ['#1b3347', '#1a3a3a', '#3a3320', '#3f2a26', '#2e2742', '#1f3a2b'] }
};
export const DESENHO_TIPOS = ['fluxograma', 'organograma', 'mapa-mental', 'linha-tempo', 'ciclo', 'matriz', 'venn', 'piramide', 'funil', 'comparativo', 'ecomapa', 'infografico', 'cartaz', 'swot', 'kanban', 'etapas', 'checklist', 'quadro', 'genograma', 'sequencia', 'cronograma', 'raias', 'arvore-problemas', 'linha-vida', 'roda', 'gut', 'ishikawa', 'rede', 'pontos', 'semana', 'calendario', 'porques'];
export const DESENHO_TEMAS = Object.keys(DSN_TEMAS);

export function dsnE(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
export function dsnN(n) { return String(Math.round(n * 10) / 10); }
export function dsnTxt(s, max) { s = String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim(); return s.length > max ? s.slice(0, max - 1) + '…' : s; }
export function dsnSemAcento(s) { return String(s).normalize('NFC').replace(/[À-ſ]/g, function (c) { return c.normalize('NFD')[0]; }); }
export function dsnLista(a, max, tam) { return (Array.isArray(a) ? a : (a == null || a === '' ? [] : [a])).slice(0, max).map(function (x) { return dsnTxt(x && typeof x === 'object' ? (x.texto != null ? x.texto : x.titulo) : x, tam || 90); }).filter(Boolean); }
export function dsnLarg(s, fs, neg) {
  let w = 0;
  for (const c of String(s)) w += /[iljtf.,;:!|'’]/.test(c) ? 0.3 : /[mwMW@]/.test(c) ? 0.86 : /[A-Z0-9]/.test(c) ? 0.66 : c === ' ' ? 0.28 : 0.55;
  return w * fs * (neg ? 1.06 : 1);
}
export function dsnQuebrar(s, maxW, fs, neg) {
  const out = []; let cur = '';
  String(s).split(' ').forEach(function (p) {
    while (p.length > 1 && dsnLarg(p, fs, neg) > maxW) {
      let k = p.length - 1; while (k > 1 && dsnLarg(p.slice(0, k) + '-', fs, neg) > maxW) k--;
      if (cur) { out.push(cur); cur = ''; }
      out.push(p.slice(0, k) + '-'); p = p.slice(k);
    }
    const t = cur ? cur + ' ' + p : p;
    if (cur && dsnLarg(t, fs, neg) > maxW) { out.push(cur); cur = p; } else cur = t;
  });
  if (cur) out.push(cur);
  return out.length ? out : [''];
}
export function dsnTexto(linhas, cx, cy, fs, cor, o) {
  o = o || {}; const lh = fs * 1.3, y0 = cy - (linhas.length - 1) * lh / 2 + fs * 0.35, anc = o.anc || 'middle';
  return '<text x="' + dsnN(cx) + '" y="' + dsnN(y0) + '" font-size="' + fs + '" font-family="' + DSN_FONTE + '" fill="' + cor + '" text-anchor="' + anc + '"' + (o.neg ? ' font-weight="700"' : '') + '>' +
    linhas.map(function (l, i) { return '<tspan x="' + dsnN(cx) + '"' + (i ? ' dy="' + dsnN(lh) + '"' : '') + '>' + dsnE(l) + '</tspan>'; }).join('') + '</text>';
}
export function dsnSeta(x, y, dx, dy, cor, t) {
  const m = Math.hypot(dx, dy) || 1, ux = dx / m, uy = dy / m, bx = x - ux * t, by = y - uy * t;
  return '<polygon points="' + dsnN(x) + ',' + dsnN(y) + ' ' + dsnN(bx - uy * t * 0.5) + ',' + dsnN(by + ux * t * 0.5) + ' ' + dsnN(bx + uy * t * 0.5) + ',' + dsnN(by - ux * t * 0.5) + '" fill="' + cor + '"/>';
}
export function dsnPoli(pts, cor, w, seta, dash) {
  let s = '<polyline points="' + pts.map(function (p) { return dsnN(p[0]) + ',' + dsnN(p[1]); }).join(' ') + '" fill="none" stroke="' + cor + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/>';
  if (seta && pts.length > 1) { const a = pts[pts.length - 1], b = pts[pts.length - 2]; s += dsnSeta(a[0], a[1], a[0] - b[0], a[1] - b[1], cor, 11); }
  return s;
}
export function dsnCaixa(x, y, w, h, fill, stroke, rx, sw) { return '<rect x="' + dsnN(x - w / 2) + '" y="' + dsnN(y - h / 2) + '" width="' + dsnN(w) + '" height="' + dsnN(h) + '" rx="' + (rx == null ? 10 : rx) + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + (sw || 2) + '"/>'; }
export function dsnTam(linhas, fs, neg) { return linhas.reduce(function (m, l) { return Math.max(m, dsnLarg(l, fs, neg)); }, 0); }

// ---------------------------------------------------------------- fluxograma (camadas, decisões com ramos rotulados, retornos pela lateral)
function dsnFluxo(spec, T) {
  const horiz = spec.direcao === 'horizontal', fs = 15, lh = fs * 1.3;
  const vistos = {};
  const nos = (Array.isArray(spec.nos) ? spec.nos : []).slice(0, 30).map(function (n, i) {
    if (n == null || typeof n !== 'object') n = { texto: n };
    let id = String(n.id != null ? n.id : 'n' + i); if (vistos[id]) id += '_' + i; vistos[id] = 1;
    let forma = String(n.forma || '').toLowerCase(); const texto = dsnTxt(n.texto != null ? n.texto : n.titulo, 90);
    if (!/^(inicio|fim|acao|decisao|documento|dado|destaque)$/.test(forma)) forma = /\?\s*$/.test(texto) ? 'decisao' : /^(in[ií]cio|come[cç]o)$/i.test(texto) ? 'inicio' : /^(fim|t[eé]rmino|encerramento)$/i.test(texto) ? 'fim' : 'acao';
    return { id: id, texto: texto, forma: forma, i: i };
  });
  if (nos.length < 2) return null;
  const idx = {}; nos.forEach(function (n) { idx[n.id] = n.i; });
  const arestas = []; const vi = {};
  const lig = Array.isArray(spec.ligacoes) && spec.ligacoes.length ? spec.ligacoes : nos.slice(1).map(function (n, i) { return [nos[i].id, n.id]; });
  lig.slice(0, 80).forEach(function (l) {
    const de = Array.isArray(l) ? l[0] : l && l.de, pa = Array.isArray(l) ? l[1] : l && l.para, rot = Array.isArray(l) ? l[2] : l && l.rotulo;
    const a = idx[String(de)], b = idx[String(pa)]; if (a == null || b == null || a === b || vi[a + '>' + b]) return;
    vi[a + '>' + b] = 1; arestas.push({ a: a, b: b, rot: rot ? dsnTxt(rot, 20) : '' });
  });
  nos.forEach(function (n) {
    const neg = n.forma === 'inicio' || n.forma === 'fim', dec = n.forma === 'decisao';
    n.neg = neg; n.linhas = dsnQuebrar(n.texto, dec ? 150 : 190, fs, neg);
    const tw = dsnTam(n.linhas, fs, neg), th = n.linhas.length * lh;
    if (dec) { n.w = Math.max(130, tw * 1.5 + 30); n.h = Math.max(76, th * 1.7 + 26); } else { n.w = Math.max(neg ? 110 : 130, tw + 34); n.h = Math.max(46, th + 24); }
  });
  // arestas de retorno (ciclos) por busca em profundidade
  const adj = nos.map(function () { return []; }), tem = {};
  arestas.forEach(function (e, k) { adj[e.a].push(k); tem[e.b] = 1; });
  const est = nos.map(function () { return 0; });
  const dfs = function (u) { est[u] = 1; adj[u].forEach(function (k) { const v = arestas[k].b; if (est[v] === 1) arestas[k].volta = true; else if (est[v] === 0) dfs(v); }); est[u] = 2; };
  nos.forEach(function (n) { if (!tem[n.i] && est[n.i] === 0) dfs(n.i); });
  nos.forEach(function (n) { if (est[n.i] === 0) dfs(n.i); });
  const dir = arestas.filter(function (e) { return !e.volta; }), voltas = arestas.filter(function (e) { return e.volta; });
  const cam = nos.map(function () { return 0; });
  for (let it = 0; it < nos.length + 1; it++) dir.forEach(function (e) { if (cam[e.b] < cam[e.a] + 1) cam[e.b] = cam[e.a] + 1; });
  const todos = nos.slice(); nos.forEach(function (n) { n.camada = cam[n.i]; });
  dir.forEach(function (e) {
    e.cadeia = [nos[e.a]];
    for (let l = cam[e.a] + 1; l < cam[e.b]; l++) { const d = { dummy: true, camada: l, w: 10, h: 10 }; todos.push(d); e.cadeia.push(d); }
    e.cadeia.push(nos[e.b]);
  });
  const L = Math.max.apply(null, cam), camadas = []; for (let l = 0; l <= L; l++) camadas.push(todos.filter(function (n) { return n.camada === l; }));
  const ec = function (n) { return n.dummy ? 10 : (horiz ? n.h : n.w); }, eu = function (n) { return n.dummy ? 0 : (horiz ? n.w : n.h); };
  const pred = new Map(), suc = new Map(); todos.forEach(function (n) { pred.set(n, []); suc.set(n, []); });
  dir.forEach(function (e) { for (let k = 0; k + 1 < e.cadeia.length; k++) { suc.get(e.cadeia[k]).push(e.cadeia[k + 1]); pred.get(e.cadeia[k + 1]).push(e.cadeia[k]); } });
  const pos = function (n) { return camadas[n.camada].indexOf(n); };
  for (let it = 0; it < 6; it++) {
    const passa = function (l, viz) { const bar = new Map(); camadas[l].forEach(function (n, k) { const v = viz.get(n); bar.set(n, v.length ? v.reduce(function (s, x) { return s + pos(x); }, 0) / v.length : k); }); camadas[l].sort(function (p, q) { return bar.get(p) - bar.get(q); }); };
    for (let l = 1; l <= L; l++) passa(l, pred);
    for (let l = L - 1; l >= 0; l--) passa(l, suc);
  }
  const gap = 38;
  camadas.forEach(function (c) { let v = 0; c.forEach(function (n) { n.v = v + ec(n) / 2; v += ec(n) + gap; }); const tot = v - gap; c.forEach(function (n) { n.v -= tot / 2; }); });
  const ajusta = function (c, viz) {
    const des = c.map(function (n) { const v = viz.get(n); return v.length ? v.reduce(function (s, x) { return s + x.v; }, 0) / v.length : n.v; });
    const nv = []; c.forEach(function (n, k) { let x = des[k]; if (k) x = Math.max(x, nv[k - 1] + (ec(c[k - 1]) + ec(n)) / 2 + gap); nv.push(x); });
    let d = 0; nv.forEach(function (x, k) { d += des[k] - x; }); d /= (nv.length || 1);
    c.forEach(function (n, k) { n.v = nv[k] + d; });
    for (let k = 1; k < c.length; k++) { const m = c[k - 1].v + (ec(c[k - 1]) + ec(c[k])) / 2 + gap; if (c[k].v < m) c[k].v = m; }
  };
  for (let it = 0; it < 6; it++) { for (let l = 1; l <= L; l++) ajusta(camadas[l], pred); for (let l = L - 1; l >= 0; l--) ajusta(camadas[l], suc); }
  const gapU = horiz ? 78 : 58; let u = 0;
  camadas.forEach(function (c, l) { const e = c.reduce(function (m, n) { return Math.max(m, eu(n)); }, 0); const ul = u + e / 2; c.forEach(function (n) { n.u = ul; }); u += e + gapU; });
  const uTot = u - gapU;
  let vmin = Infinity, vmax = -Infinity; nos.forEach(function (n) { vmin = Math.min(vmin, n.v - ec(n) / 2); vmax = Math.max(vmax, n.v + ec(n) / 2); });
  const medio = (vmin + vmax) / 2, slot = { '-1': 0, '1': 0 }, nMin = vmin, nMax = vmax;
  voltas.forEach(function (e) { const a = nos[e.a], b = nos[e.b]; e.lado = (a.v + b.v) / 2 < medio ? -1 : 1; e.slot = slot[e.lado]++; e.vOut = e.lado > 0 ? nMax + 30 + 22 * e.slot : nMin - 30 - 22 * e.slot; vmin = Math.min(vmin, e.vOut - (e.lado < 0 ? 0 : 0)); vmax = Math.max(vmax, e.vOut); });
  const vo = 12 - vmin, XY = function (p) { return horiz ? [p[0], p[1] + vo] : [p[1] + vo, p[0]]; };
  const W = horiz ? uTot : vmax - vmin + 24, H = horiz ? vmax - vmin + 24 : uTot;
  const sai = new Map(); const por = {}; dir.forEach(function (e) { (por[e.a] = por[e.a] || []).push(e); });
  Object.keys(por).forEach(function (k) {
    const a = nos[k]; if (a.forma !== 'decisao' || por[k].length < 2) return;
    const o = por[k].slice().sort(function (p, q) { return p.cadeia[1].v - q.cadeia[1].v; });
    sai.set(o[0], -1); sai.set(o[o.length - 1], 1);
  });
  const cor = T.ln, p = [];
  const rotulo = function (pts, txt, fr) {
    if (!txt) return;
    const a = XY(pts[0]), b = XY(pts[1]), len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = fr ? len * fr : Math.min(len / 2, 30), x = a[0] + (b[0] - a[0]) * d / len, y = a[1] + (b[1] - a[1]) * d / len, w = dsnLarg(txt, 12, true) + 12;
    p.push('<rect x="' + dsnN(x - w / 2) + '" y="' + dsnN(y - 10) + '" width="' + dsnN(w) + '" height="20" rx="10" fill="' + T.bg + '" stroke="' + T.ln + '" stroke-width="1"/>' + dsnTexto([txt], x, y, 12, T.tx, { neg: true }));
  };
  dir.forEach(function (e) {
    const c = e.cadeia, a = c[0], lado = sai.get(e); let pts;
    if (lado) { const cv = lado < 0 ? Math.min(c[1].v, a.v - ec(a) / 2 - 24) : Math.max(c[1].v, a.v + ec(a) / 2 + 24); pts = [[a.u, a.v + lado * ec(a) / 2], [a.u, cv]]; } else pts = [[a.u + eu(a) / 2, a.v]];
    for (let i = 1; i < c.length; i++) {
      const prev = pts[pts.length - 1], n = c[i], ent = n.u - eu(n) / 2;
      if (Math.abs(prev[1] - n.v) > 0.5) { const m = (prev[0] + ent) / 2; pts.push([m, prev[1]], [m, n.v]); }
      pts.push([ent, n.v]);
    }
    const ps = pts.filter(function (q, i) { return !i || Math.abs(q[0] - pts[i - 1][0]) > 0.1 || Math.abs(q[1] - pts[i - 1][1]) > 0.1; });
    p.push(dsnPoli(ps.map(XY), cor, 2, true)); rotulo(ps, e.rot);
  });
  voltas.forEach(function (e) {
    const a = nos[e.a], b = nos[e.b], s = e.lado;
    const ps = [[a.u, a.v + s * ec(a) / 2], [a.u, e.vOut], [b.u, e.vOut], [b.u, b.v + s * ec(b) / 2]];
    p.push(dsnPoli(ps.map(XY), cor, 2, true, '7 5')); rotulo(ps.slice(1), e.rot, 0.5);
  });
  nos.forEach(function (n) {
    const q = XY([n.u, n.v]), x = q[0], y = q[1], w = n.w, h = n.h, ac = T.ac, cl = T.cl;
    let f = '';
    if (n.forma === 'inicio' || n.forma === 'fim') f = dsnCaixa(x, y, w, h, n.forma === 'inicio' ? ac[1] : ac[0], 'none', h / 2, 0);
    else if (n.forma === 'decisao') f = '<polygon points="' + [[x, y - h / 2], [x + w / 2, y], [x, y + h / 2], [x - w / 2, y]].map(function (z) { return dsnN(z[0]) + ',' + dsnN(z[1]); }).join(' ') + '" fill="' + cl[2] + '" stroke="' + ac[2] + '" stroke-width="2"/>';
    else if (n.forma === 'documento') f = '<path d="M' + dsnN(x - w / 2) + ' ' + dsnN(y - h / 2) + ' H' + dsnN(x + w / 2) + ' V' + dsnN(y + h / 2 - 8) + ' Q' + dsnN(x + w / 4) + ' ' + dsnN(y + h / 2 + 6) + ' ' + dsnN(x) + ' ' + dsnN(y + h / 2 - 8) + ' T' + dsnN(x - w / 2) + ' ' + dsnN(y + h / 2 - 8) + ' Z" fill="' + cl[4] + '" stroke="' + ac[4] + '" stroke-width="2"/>';
    else if (n.forma === 'dado') f = '<polygon points="' + [[x - w / 2 + 14, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2 - 14, y + h / 2], [x - w / 2, y + h / 2]].map(function (z) { return dsnN(z[0]) + ',' + dsnN(z[1]); }).join(' ') + '" fill="' + cl[1] + '" stroke="' + ac[1] + '" stroke-width="2"/>';
    else if (n.forma === 'destaque') f = dsnCaixa(x, y, w, h, cl[3], ac[3], 10, 3);
    else f = dsnCaixa(x, y, w, h, cl[0], ac[0], 10, 2);
    p.push(f + dsnTexto(n.linhas, x, y, fs, n.neg ? T.bg : T.tx, { neg: n.neg }));
  });
  const resumo = nos.map(function (n) { return n.texto; }).slice(0, 8).join(', ');
  return { w: W, h: H, svg: p.join(''), desc: 'Fluxograma com ' + nos.length + ' etapas: ' + resumo + '.' };
}

// ---------------------------------------------------------------- organograma / árvore
function dsnOrg(spec, T) {
  const fs = 14, lh = fs * 1.3, gapX = 20, gapY = 46; let total = 0;
  function ler(n, prof) {
    if (n == null || total >= 60 || prof > 5) return null; total++;
    if (typeof n !== 'object') n = { texto: n };
    const o = { texto: dsnTxt(n.texto != null ? n.texto : n.titulo, 80), nota: dsnTxt(n.nota, 60), filhos: [] };
    (Array.isArray(n.filhos) ? n.filhos : []).forEach(function (f) { const x = ler(f, prof + 1); if (x) o.filhos.push(x); });
    o.l = dsnQuebrar(o.texto, 170, fs, true); o.ln = o.nota ? dsnQuebrar(o.nota, 170, 12) : [];
    o.w = Math.max(100, Math.max(dsnTam(o.l, fs, true), dsnTam(o.ln, 12)) + 28); o.h = o.l.length * lh + (o.ln.length ? o.ln.length * 12 * 1.3 + 4 : 0) + 18;
    return o;
  }
  const raiz = ler(spec.raiz, 0); if (!raiz || (!raiz.filhos.length)) return null;
  function medir(n) {
    n.filhos.forEach(medir);
    n.pilha = n.filhos.length >= 4 && n.filhos.every(function (f) { return !f.filhos.length; });
    if (!n.filhos.length) { n.sw = n.w; n.sh = n.h; }
    else if (n.pilha) { n.sw = Math.max(n.w, 36 + Math.max.apply(null, n.filhos.map(function (f) { return f.w; }))); n.sh = n.h + 18 + n.filhos.reduce(function (s, f) { return s + f.h + 12; }, 0) - 12; }
    else { n.sw = Math.max(n.w, n.filhos.reduce(function (s, f) { return s + f.sw; }, 0) + gapX * (n.filhos.length - 1)); n.sh = n.h + gapY + Math.max.apply(null, n.filhos.map(function (f) { return f.sh; })); }
  }
  medir(raiz);
  const p = [];
  function por(n, x0, y, ramo) {
    const cx = x0 + n.sw / 2, cy = y + n.h / 2, ac = T.ac[ramo % T.ac.length], cl = T.cl[ramo % T.cl.length], forte = ramo < 0;
    if (n.pilha) {
      const xs = cx - n.w / 2 + 16; let yy = y + n.h + 18;
      p.push('<line x1="' + dsnN(xs) + '" y1="' + dsnN(y + n.h) + '" x2="' + dsnN(xs) + '" y2="' + dsnN(yy + n.filhos.reduce(function (s, f) { return s + f.h + 12; }, 0) - 12 - n.filhos[n.filhos.length - 1].h / 2) + '" stroke="' + T.ln + '" stroke-width="2"/>');
      n.filhos.forEach(function (f) { f.cx = xs + 20 + f.w / 2; f.cy = yy + f.h / 2; p.push('<line x1="' + dsnN(xs) + '" y1="' + dsnN(f.cy) + '" x2="' + dsnN(f.cx - f.w / 2) + '" y2="' + dsnN(f.cy) + '" stroke="' + T.ln + '" stroke-width="2"/>'); desenha(f, f.cx, f.cy, ac, cl, false); yy += f.h + 12; });
    } else if (n.filhos.length) {
      let x = x0 + (n.sw - (n.filhos.reduce(function (s, f) { return s + f.sw; }, 0) + gapX * (n.filhos.length - 1))) / 2; const ym = y + n.h + gapY / 2;
      p.push('<line x1="' + dsnN(cx) + '" y1="' + dsnN(y + n.h) + '" x2="' + dsnN(cx) + '" y2="' + dsnN(ym) + '" stroke="' + T.ln + '" stroke-width="2"/>');
      const xs = n.filhos.map(function (f) { const c = x + f.sw / 2; x += f.sw + gapX; return c; });
      if (xs.length > 1) p.push('<line x1="' + dsnN(xs[0]) + '" y1="' + dsnN(ym) + '" x2="' + dsnN(xs[xs.length - 1]) + '" y2="' + dsnN(ym) + '" stroke="' + T.ln + '" stroke-width="2"/>');
      x = x0 + (n.sw - (n.filhos.reduce(function (s, f) { return s + f.sw; }, 0) + gapX * (n.filhos.length - 1))) / 2;
      n.filhos.forEach(function (f, k) { p.push('<line x1="' + dsnN(xs[k]) + '" y1="' + dsnN(ym) + '" x2="' + dsnN(xs[k]) + '" y2="' + dsnN(y + n.h + gapY) + '" stroke="' + T.ln + '" stroke-width="2"/>'); por(f, x, y + n.h + gapY, forte ? k : ramo); x += f.sw + gapX; });
    }
    if (!n.pilhaFilho) desenha(n, cx, cy, ac, cl, forte);
  }
  function desenha(n, cx, cy, ac, cl, forte) {
    if (n.feito) return; n.feito = 1;
    p.push(dsnCaixa(cx, cy, n.w, n.h, forte ? T.ac[0] : cl, forte ? 'none' : ac, 10, 2));
    const todo = n.l.concat(n.ln), tot = n.l.length * lh + (n.ln.length ? n.ln.length * 15.6 + 4 : 0), top = cy - tot / 2;
    p.push(dsnTexto(n.l, cx, top + n.l.length * lh / 2, fs, forte ? T.bg : T.tx, { neg: true }));
    if (n.ln.length) p.push(dsnTexto(n.ln, cx, top + n.l.length * lh + 4 + n.ln.length * 15.6 / 2, 12, forte ? T.bg : T.mudo));
  }
  por(raiz, 0, 0, -1);
  return { w: raiz.sw, h: raiz.sh, svg: p.join(''), desc: 'Organograma de ' + raiz.texto + ' com ' + total + ' caixas.' };
}

// ---------------------------------------------------------------- mapa mental
function dsnMapa(spec, T) {
  const centro = dsnTxt(spec.centro || spec.titulo, 60), ramos = (Array.isArray(spec.ramos) ? spec.ramos : []).slice(0, 14).map(function (r) {
    if (r == null || typeof r !== 'object') r = { texto: r };
    return { texto: dsnTxt(r.texto != null ? r.texto : r.titulo, 50), filhos: dsnLista(r.filhos, 8, 50) };
  }).filter(function (r) { return r.texto; });
  if (!centro || ramos.length < 2) return null;
  const cl = dsnQuebrar(centro, 170, 18, true), cw = Math.max(120, dsnTam(cl, 18, true) + 44), ch = cl.length * 23 + 36, p = [];
  ramos.forEach(function (r, i) {
    r.l = dsnQuebrar(r.texto, 150, 15, true); r.w = dsnTam(r.l, 15, true) + 28; r.h = r.l.length * 19.5 + 18; r.cor = i;
    r.f = r.filhos.map(function (t) { const l = dsnQuebrar(t, 150, 13); return { l: l, w: dsnTam(l, 13) + 20, h: l.length * 17 + 12 }; });
    r.pilha = r.f.length ? r.f.reduce(function (s, f) { return s + f.h + 8; }, -8) : 0; r.bloco = Math.max(r.h, r.pilha);
  });
  const dir = ramos.filter(function (r, i) { return i < Math.ceil(ramos.length / 2); }), esq = ramos.slice(dir.length);
  const altura = function (g) { return g.reduce(function (s, r) { return s + r.bloco + 20; }, -20); };
  const H = Math.max(altura(dir), altura(esq || []) || 0, ch), colW = function (g) { return g.length ? Math.max.apply(null, g.map(function (r) { return r.w; })) + 50 + Math.max.apply(null, g.map(function (r) { return r.f.length ? Math.max.apply(null, r.f.map(function (f) { return f.w; })) : 0; })) : 0; };
  const wd = colW(dir), we = colW(esq), gapC = 56, W = we + (we ? gapC : 0) + cw + gapC + wd, cx = we + (we ? gapC : 0) + cw / 2, cy = H / 2;
  const lado = function (g, s) {
    let y = cy - altura(g) / 2;
    g.forEach(function (r) {
      const by = y + r.bloco / 2, bx0 = cx + s * (cw / 2 + gapC), bxc = bx0 + s * r.w / 2, ac = T.ac[r.cor % T.ac.length];
      p.push('<path d="M' + dsnN(cx + s * cw / 2 * 0.8) + ' ' + dsnN(cy) + ' C' + dsnN(cx + s * (cw / 2 + gapC * 0.6)) + ' ' + dsnN(cy) + ' ' + dsnN(bx0 - s * gapC * 0.5) + ' ' + dsnN(by) + ' ' + dsnN(bx0) + ' ' + dsnN(by) + '" fill="none" stroke="' + ac + '" stroke-width="4" stroke-linecap="round"/>');
      let fy = by - r.pilha / 2; const fx0 = bx0 + s * (r.w + 50);
      r.f.forEach(function (f) {
        const yc = fy + f.h / 2, xc = fx0 + s * f.w / 2;
        p.push('<path d="M' + dsnN(bx0 + s * r.w) + ' ' + dsnN(by) + ' C' + dsnN(bx0 + s * (r.w + 25)) + ' ' + dsnN(by) + ' ' + dsnN(fx0 - s * 25) + ' ' + dsnN(yc) + ' ' + dsnN(fx0) + ' ' + dsnN(yc) + '" fill="none" stroke="' + ac + '" stroke-width="2" stroke-linecap="round"/>');
        p.push(dsnCaixa(xc, yc, f.w, f.h, T.bg, ac, 8, 1.5) + dsnTexto(f.l, xc, yc, 13, T.tx)); fy += f.h + 8;
      });
      p.push(dsnCaixa(bxc, by, r.w, r.h, ac, 'none', 12, 0) + dsnTexto(r.l, bxc, by, 15, T.bg, { neg: true }));
      y += r.bloco + 20;
    });
  };
  lado(dir, 1); lado(esq, -1);
  p.push('<ellipse cx="' + dsnN(cx) + '" cy="' + dsnN(cy) + '" rx="' + dsnN(cw / 2) + '" ry="' + dsnN(ch / 2) + '" fill="' + T.ac[0] + '"/>' + dsnTexto(cl, cx, cy, 18, T.bg, { neg: true }));
  return { w: W, h: H, svg: p.join(''), desc: 'Mapa mental de ' + centro + ' com ' + ramos.length + ' ramos: ' + ramos.map(function (r) { return r.texto; }).join(', ') + '.' };
}

// ---------------------------------------------------------------- linha do tempo
function dsnTempo(spec, T) {
  const ev = (Array.isArray(spec.eventos) ? spec.eventos : []).slice(0, 16).map(function (e) {
    if (e == null || typeof e !== 'object') e = { titulo: e };
    return { data: dsnTxt(e.data, 24), titulo: dsnTxt(e.titulo != null ? e.titulo : e.texto, 70), texto: dsnTxt(e.titulo != null ? e.texto : '', 120) };
  }).filter(function (e) { return e.titulo || e.data; });
  if (ev.length < 2) return null;
  const p = [], fs = 14;
  const card = function (e, i, cw) {
    e.ld = e.data ? [e.data] : []; e.lt = dsnQuebrar(e.titulo, cw - 24, fs, true); e.lx = e.texto ? dsnQuebrar(e.texto, cw - 24, 12) : [];
    e.h = (e.ld.length ? 19 : 0) + e.lt.length * 18.2 + (e.lx.length ? e.lx.length * 15.6 + 4 : 0) + 18; e.ac = T.ac[i % T.ac.length]; e.cl = T.cl[i % T.cl.length];
  };
  const desenha = function (e, x, y, cw) {
    p.push(dsnCaixa(x, y, cw, e.h, e.cl, e.ac, 10, 2)); let yy = y - e.h / 2 + 9;
    if (e.ld.length) { p.push(dsnTexto(e.ld, x - cw / 2 + 12, yy + 7, 13, e.ac, { neg: true, anc: 'start' })); yy += 19; }
    p.push(dsnTexto(e.lt, x - cw / 2 + 12, yy + e.lt.length * 18.2 / 2, fs, T.tx, { neg: true, anc: 'start' })); yy += e.lt.length * 18.2;
    if (e.lx.length) p.push(dsnTexto(e.lx, x - cw / 2 + 12, yy + 4 + e.lx.length * 15.6 / 2, 12, T.mudo, { anc: 'start' }));
  };
  if (ev.length <= 7 && spec.direcao !== 'vertical') {
    const cw = 190, sx = 124; ev.forEach(function (e, i) { card(e, i, cw); });
    const hs = Math.max.apply(null, ev.filter(function (e, i) { return i % 2 === 0; }).map(function (e) { return e.h; })), hb = Math.max.apply(null, ev.filter(function (e, i) { return i % 2 === 1; }).concat([{ h: 0 }]).map(function (e) { return e.h; }));
    const ay = hs + 44, W = (ev.length - 1) * sx + cw, H = ay + 44 + hb;
    p.push('<line x1="0" y1="' + ay + '" x2="' + dsnN(W) + '" y2="' + ay + '" stroke="' + T.ln + '" stroke-width="4" stroke-linecap="round"/>');
    ev.forEach(function (e, i) {
      const x = cw / 2 + i * sx, cima = i % 2 === 0, y = cima ? ay - 34 - e.h / 2 : ay + 34 + e.h / 2;
      p.push('<line x1="' + dsnN(x) + '" y1="' + ay + '" x2="' + dsnN(x) + '" y2="' + dsnN(cima ? ay - 34 : ay + 34) + '" stroke="' + e.ac + '" stroke-width="2"/><circle cx="' + dsnN(x) + '" cy="' + ay + '" r="8" fill="' + e.ac + '" stroke="' + T.bg + '" stroke-width="3"/>'); desenha(e, x, y, cw);
    });
    return { w: W, h: H, svg: p.join(''), desc: 'Linha do tempo com ' + ev.length + ' eventos: ' + ev.map(function (e) { return (e.data ? e.data + ' ' : '') + e.titulo; }).join('; ') + '.' };
  }
  const cw = 380, ax = 130; let y = 0;
  ev.forEach(function (e, i) { card(e, i, cw); });
  ev.forEach(function (e) { e.y = y + e.h / 2; y += e.h + 18; });
  const H = y - 18; p.push('<line x1="' + ax + '" y1="0" x2="' + ax + '" y2="' + dsnN(H) + '" stroke="' + T.ln + '" stroke-width="4" stroke-linecap="round"/>');
  ev.forEach(function (e) {
    p.push('<circle cx="' + ax + '" cy="' + dsnN(e.y) + '" r="8" fill="' + e.ac + '" stroke="' + T.bg + '" stroke-width="3"/>' + dsnTexto([e.data], ax - 20, e.y, 14, e.ac, { neg: true, anc: 'end' }) + '<line x1="' + (ax + 8) + '" y1="' + dsnN(e.y) + '" x2="' + (ax + 26) + '" y2="' + dsnN(e.y) + '" stroke="' + e.ac + '" stroke-width="2"/>'); desenha(e, ax + 26 + cw / 2, e.y, cw);
  });
  return { w: ax + 26 + cw, h: H, svg: p.join(''), desc: 'Linha do tempo com ' + ev.length + ' eventos: ' + ev.map(function (e) { return (e.data ? e.data + ' ' : '') + e.titulo; }).join('; ') + '.' };
}

// ---------------------------------------------------------------- ciclo
function dsnCiclo(spec, T) {
  const et = dsnLista(spec.etapas, 8, 60); if (et.length < 3) return null;
  const n = et.length, caixas = et.map(function (t) { const l = dsnQuebrar(t, 150, 15, true); return { l: l, w: dsnTam(l, 15, true) + 50, h: l.length * 19.5 + 20 }; });
  const mw = Math.max.apply(null, caixas.map(function (c) { return c.w; })), mh = Math.max.apply(null, caixas.map(function (c) { return c.h; }));
  const rx = Math.max(190, 60 + n * 26 + mw * 0.45), ry = Math.max(150, 50 + n * 16 + mh), W = 2 * rx + mw + 20, H = 2 * ry + mh + 20, cx = W / 2, cy = H / 2, p = [];
  const ang = function (i) { return -Math.PI / 2 + 2 * Math.PI * i / n; };
  const dentro = function (i, px, py, f) { const a = ang(i), x = cx + rx * Math.cos(a), y = cy + ry * Math.sin(a); return Math.abs(px - x) < caixas[i].w / 2 + f && Math.abs(py - y) < caixas[i].h / 2 + f; };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a0 = ang(i), a1 = a0 + 2 * Math.PI / n; let s = a0, f = a1;
    while (s < a1 && dentro(i, cx + rx * Math.cos(s), cy + ry * Math.sin(s), 6)) s += 0.01;
    while (f > a0 && dentro(j, cx + rx * Math.cos(f), cy + ry * Math.sin(f), 16)) f -= 0.01;
    if (f - s < 0.06) continue;
    const pts = []; for (let k = 0; k <= 16; k++) { const a = s + (f - s) * k / 16; pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); }
    p.push(dsnPoli(pts, T.ln, 3, true));
  }
  caixas.forEach(function (c, i) {
    const x = cx + rx * Math.cos(ang(i)), y = cy + ry * Math.sin(ang(i)), ac = T.ac[i % T.ac.length];
    p.push(dsnCaixa(x, y, c.w, c.h, T.cl[i % T.cl.length], ac, 12, 2.5) + '<circle cx="' + dsnN(x - c.w / 2 + 2) + '" cy="' + dsnN(y - c.h / 2 + 2) + '" r="12" fill="' + ac + '"/>' + dsnTexto([String(i + 1)], x - c.w / 2 + 2, y - c.h / 2 + 2, 13, T.bg, { neg: true }) + dsnTexto(c.l, x, y, 15, T.tx, { neg: true }));
  });
  const c = dsnTxt(spec.centro, 40); if (c) p.push(dsnTexto(dsnQuebrar(c, 200, 18, true), cx, cy, 18, T.mudo, { neg: true }));
  return { w: W, h: H, svg: p.join(''), desc: 'Ciclo com ' + n + ' etapas que se repetem: ' + et.join(', ') + '.' };
}

// ---------------------------------------------------------------- matriz 2x2
function dsnMatriz(spec, T) {
  const q = (Array.isArray(spec.quadrantes) ? spec.quadrantes : []).slice(0, 4).map(function (x) { if (x == null || typeof x !== 'object') x = { titulo: x }; return { titulo: dsnTxt(x.titulo != null ? x.titulo : x.texto, 40), itens: dsnLista(x.itens, 8, 80) }; });
  if (q.length < 4) return null;
  const W = 780, ml = 46, mb = 40, qw = (W - ml) / 2, fs = 14;
  q.forEach(function (it) { it.t = dsnQuebrar(it.titulo, qw - 32, 16, true); it.l = it.itens.map(function (z) { return dsnQuebrar(z, qw - 56, fs); }); it.h = 24 + it.t.length * 21 + it.l.reduce(function (s, l) { return s + l.length * fs * 1.3 + 6; }, 0) + 14; });
  const qh = Math.max(150, Math.max.apply(null, q.map(function (x) { return x.h; }))), H = qh * 2 + mb, p = [];
  q.forEach(function (it, k) {
    const x = ml + (k % 2) * qw, y = Math.floor(k / 2) * qh, ac = T.ac[k];
    p.push('<rect x="' + dsnN(x + 3) + '" y="' + dsnN(y + 3) + '" width="' + dsnN(qw - 6) + '" height="' + dsnN(qh - 6) + '" rx="12" fill="' + T.cl[k] + '" stroke="' + ac + '" stroke-width="2"/>' + dsnTexto(it.t, x + 16, y + 20 + it.t.length * 10.5, 16, ac, { neg: true, anc: 'start' }));
    let yy = y + 24 + it.t.length * 21 + 4;
    it.l.forEach(function (l) { p.push('<circle cx="' + dsnN(x + 22) + '" cy="' + dsnN(yy + 8) + '" r="2.6" fill="' + ac + '"/>' + dsnTexto(l, x + 34, yy + 8 + (l.length - 1) * 9, fs, T.tx, { anc: 'start' })); yy += l.length * fs * 1.3 + 6; });
  });
  const ex = dsnTxt(spec.eixox, 30), ey = dsnTxt(spec.eixoy, 30);
  p.push(dsnPoli([[ml, H - mb + 14], [W - 4, H - mb + 14]], T.ln, 2, true) + dsnPoli([[ml - 14, H - mb], [ml - 14, 4]], T.ln, 2, true));
  if (ex) p.push(dsnTexto([ex + ' →'], ml + (W - ml) / 2, H - 8, 14, T.mudo, { neg: true }));
  if (ey) p.push('<g transform="rotate(-90 14 ' + dsnN((H - mb) / 2) + ')">' + dsnTexto([ey + ' →'], 14, (H - mb) / 2, 14, T.mudo, { neg: true }) + '</g>');
  return { w: W, h: H, svg: p.join(''), desc: 'Matriz 2 por 2' + (ex && ey ? ' (' + ey + ' x ' + ex + ')' : '') + ' com os quadrantes: ' + q.map(function (x) { return x.titulo; }).join(', ') + '.' };
}

// ---------------------------------------------------------------- Venn (2 ou 3 conjuntos)
function dsnVenn(spec, T) {
  const cj = (Array.isArray(spec.conjuntos) ? spec.conjuntos : []).slice(0, 3).map(function (x) { if (x == null || typeof x !== 'object') x = { titulo: x }; return { titulo: dsnTxt(x.titulo != null ? x.titulo : x.texto, 40), itens: dsnLista(x.itens, 5, 40) }; });
  if (cj.length < 2) return null;
  const tres = cj.length === 3, R = tres ? 150 : 160, p = [], W = tres ? 2 * R * 1.55 + 40 : 2 * R * 1.6 + 40, cx = W / 2;
  const cs = tres ? [[cx - R * 0.58, R + 30], [cx + R * 0.58, R + 30], [cx, R + 30 + R * 1.0]] : [[cx - R * 0.58, R + 20], [cx + R * 0.58, R + 20]];
  const H = tres ? R * 2 + 30 + R * 1.0 + 20 : 2 * R + 40;
  cs.forEach(function (c, i) { p.push('<circle cx="' + dsnN(c[0]) + '" cy="' + dsnN(c[1]) + '" r="' + R + '" fill="' + T.ac[i] + '" fill-opacity="0.28" stroke="' + T.ac[i] + '" stroke-width="2.5"/>'); });
  cs.forEach(function (c, i) {
    const out = tres ? (i === 2 ? [0, 1] : [i === 0 ? -1 : 1, -0.9]) : [i === 0 ? -1 : 1, 0], x = c[0] + (tres ? (i === 2 ? 0 : out[0] * R * 0.5) : out[0] * R * 0.5), y = c[1] + (tres ? (i === 2 ? R * 0.45 : -R * 0.3) : -(cj[i].itens.length * 8));
    const t = dsnQuebrar(cj[i].titulo, R * 0.75, 16, true); p.push(dsnTexto(t, x, y, 16, T.tx, { neg: true }));
    cj[i].itens.forEach(function (it, k) { p.push(dsnTexto([it], x, y + t.length * 10.5 + 16 + k * 17, 13, T.tx)); });
  });
  const ce = dsnTxt(spec.centro, 50); if (ce) { const t = dsnQuebrar(ce, R * 0.9, 13, true), c = tres ? [cx, R + 30 + R * 0.35] : [cx, cs[0][1]]; p.push(dsnTexto(t, c[0], c[1], 14, T.tx, { neg: true })); }
  return { w: W, h: H, svg: p.join(''), desc: 'Diagrama de Venn com ' + cj.length + ' conjuntos: ' + cj.map(function (x) { return x.titulo; }).join(', ') + (ce ? '; em comum: ' + ce : '') + '.' };
}

// ---------------------------------------------------------------- pirâmide e funil
function dsnNiveis(spec, T, funil) {
  const nv = (Array.isArray(spec.niveis) ? spec.niveis : []).slice(0, 8).map(function (x) { if (x == null || typeof x !== 'object') x = { titulo: x }; return { titulo: dsnTxt(x.titulo != null ? x.titulo : x.texto, 50), texto: dsnTxt(x.titulo != null ? x.texto : '', 140) }; });
  if (nv.length < 2) return null;
  const n = nv.length, B = 440, topo = 0.3 * B, comTexto = nv.some(function (x) { return x.texto; }), p = [], px = 0, hn = 66, W = comTexto ? B + 40 + 300 : B;
  nv.forEach(function (x, i) {
    const f0 = i / n, f1 = (i + 1) / n, w0 = funil ? B - (B - topo) * f0 : topo + (B - topo) * f0, w1 = funil ? B - (B - topo) * f1 : topo + (B - topo) * f1, y0 = i * hn, y1 = y0 + hn - 4, cx = px + B / 2, ac = T.ac[i % T.ac.length];
    const pts = [[cx - w0 / 2, y0], [cx + w0 / 2, y0], [cx + w1 / 2, y1], [cx - w1 / 2, y1]];
    p.push('<polygon points="' + pts.map(function (z) { return dsnN(z[0]) + ',' + dsnN(z[1]); }).join(' ') + '" fill="' + ac + '"/>');
    const mw = Math.min(w0, w1) - 24, t = dsnQuebrar(x.titulo, Math.max(60, mw), 15, true);
    p.push(dsnTexto(t, cx, (y0 + y1) / 2, 15, T.bg, { neg: true }));
    if (x.texto) { const l = dsnQuebrar(x.texto, 290, 13), xr = B + 40; p.push('<line x1="' + dsnN(cx + (w0 + w1) / 4 + 4) + '" y1="' + dsnN((y0 + y1) / 2) + '" x2="' + (xr - 8) + '" y2="' + dsnN((y0 + y1) / 2) + '" stroke="' + T.ln + '" stroke-width="1.5" stroke-dasharray="4 4"/>' + dsnTexto(l, xr, (y0 + y1) / 2, 13, T.tx, { anc: 'start' })); }
  });
  return { w: W, h: n * hn - 4, svg: p.join(''), desc: (funil ? 'Funil' : 'Pirâmide') + ' com ' + n + ' níveis, de cima para baixo: ' + nv.map(function (x) { return x.titulo; }).join(', ') + '.' };
}

// ---------------------------------------------------------------- comparativo (colunas)
function dsnComparativo(spec, T) {
  const col = (Array.isArray(spec.colunas) ? spec.colunas : []).slice(0, 4).map(function (x) { if (x == null || typeof x !== 'object') x = { titulo: x }; return { titulo: dsnTxt(x.titulo, 40), itens: dsnLista(x.itens, 10, 90) }; });
  if (col.length < 2) return null;
  const cw = col.length > 3 ? 210 : 240, gap = 18, p = [];
  col.forEach(function (c) { c.t = dsnQuebrar(c.titulo, cw - 24, 16, true); c.l = c.itens.map(function (z) { return dsnQuebrar(z, cw - 44, 14); }); c.th = c.t.length * 21 + 22; c.bh = c.l.reduce(function (s, l) { return s + l.length * 18.2 + 8; }, 0) + 18; });
  const th = Math.max.apply(null, col.map(function (c) { return c.th; })), bh = Math.max(80, Math.max.apply(null, col.map(function (c) { return c.bh; })));
  col.forEach(function (c, i) {
    const x = i * (cw + gap), ac = T.ac[i % T.ac.length];
    p.push('<rect x="' + x + '" y="0" width="' + cw + '" height="' + (th + bh) + '" rx="12" fill="' + T.cl[i % T.cl.length] + '" stroke="' + ac + '" stroke-width="2"/><path d="M' + x + ' ' + (th) + ' V12 Q' + x + ' 0 ' + (x + 12) + ' 0 H' + (x + cw - 12) + ' Q' + (x + cw) + ' 0 ' + (x + cw) + ' 12 V' + th + ' Z" fill="' + ac + '"/>' + dsnTexto(c.t, x + cw / 2, th / 2, 16, T.bg, { neg: true }));
    let yy = th + 14; c.l.forEach(function (l) { p.push('<circle cx="' + (x + 18) + '" cy="' + dsnN(yy + 8) + '" r="3" fill="' + ac + '"/>' + dsnTexto(l, x + 30, yy + 8 + (l.length - 1) * 9.1, 14, T.tx, { anc: 'start' })); yy += l.length * 18.2 + 8; });
  });
  return { w: col.length * cw + (col.length - 1) * gap, h: th + bh, svg: p.join(''), desc: 'Comparativo entre ' + col.map(function (c) { return c.titulo; }).join(' e ') + '.' };
}

// ---------------------------------------------------------------- ícones simples (24x24, traço) para infográfico, cartaz e ecomapa
const DSN_ICONES = {
  casa: '<path d="M3 11 12 3l9 8M5 10v11h14V10M10 21v-7h4v7"/>',
  pessoa: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-6 16-6 16 0"/>',
  grupo: '<circle cx="9" cy="8" r="3.2"/><circle cx="17" cy="9" r="2.6"/><path d="M3 20c0-5.5 12-5.5 12 0M16 14.5c3.5-.5 6 1.5 6 5.5"/>',
  coracao: '<path d="M12 21C5 15 2 12 2 8.5 2 5.5 4.5 3.5 7 3.5c2 0 4 1.2 5 3 1-1.8 3-3 5-3 2.5 0 5 2 5 5 0 3.5-3 6.5-10 12.5z"/>',
  saude: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
  livro: '<path d="M4 4h7c1 0 1 1 1 1v15s0-1-1-1H4zM20 4h-7c-1 0-1 1-1 1v15s0-1 1-1h7z"/>',
  documento: '<path d="M6 2h8l5 5v15H6zM14 2v5h5M9 12h7M9 16h7"/>',
  balao: '<path d="M4 4h16v12h-9l-5 5v-5H4z"/>',
  relogio: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  alerta: '<path d="M12 3 22 20H2zM12 10v4.5M12 17v.5"/>',
  check: '<path d="m4 12.5 5.5 5.5L20 6"/>',
  alvo: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  estrela: '<path d="m12 2.5 2.9 6.3 6.8.7-5.100 4.600 1.5 6.8L12 17.400l-6.100 3.5 1.5-6.8L2.3 9.5l6.8-.7z"/>',
  pin: '<path d="M12 22S5 14 5 9.5C5 5.5 8 3 12 3s7 2.5 7 6.5C19 14 12 22 12 22z"/><circle cx="12" cy="9.5" r="2.5"/>',
  cadeado: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8c0-2.5 1.8-4 4-4s4 1.5 4 4v3"/>',
  lampada: '<path d="M9 18h6M10 21h4M12 3C8 3 5.5 6 5.5 9.2c0 2.3 1.3 3.8 2.5 5 .8.8 1 1.600 1 2.8h6c0-1.2.2-2 1-2.8 1.2-1.2 2.5-2.700 2.5-5C18.5 6 16 3 12 3z"/>',
  grafico: '<path d="M4 20h17M7 17v-6M12 17V6M17 17v-4"/>',
  seta: '<path d="M4 12h15M13 6l6 6-6 6"/>',
  lupa: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5.5 5.5"/>',
  calendario: '<rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  escudo: '<path d="m12 3 8 3v6c0 4.5-3.5 7.8-8 9-4.5-1.2-8-4.5-8-9V6z"/>',
  telefone: '<path d="M5 4h4l2 5-2.5 1.5c1 2.5 2.5 4 5 5l1.5-2.5 5 2v4c0 1-1 2-2 2C10 21 3 14 3 6c0-1 1-2 2-2z"/>',
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M5 19l2-2"/>',
  arvore: '<path d="M12 21v-8M12 13c-5 0-7-4-4.5-6.5C8 3.5 11 2.5 12 4c1-1.5 4-.5 4.5 2.5C19 9 17 13 12 13z"/>',
  email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  bandeira: '<path d="M5 21V3M5 4h13l-3 4 3 4H5"/>',
  onibus: '<rect x="4" y="3" width="16" height="15" rx="2"/><path d="M4 11h16M7 18v3M17 18v3"/><circle cx="8" cy="14.5" r=".8"/><circle cx="16" cy="14.5" r=".8"/>',
  moeda: '<circle cx="12" cy="12" r="9"/><path d="M14.5 9c-.5-1-1.5-1.5-2.5-1.5-1.500 0-2.500.8-2.500 2s1 1.700 2.500 2 2.500.8 2.500 2-1 2-2.500 2c-1.200 0-2.200-.6-2.700-1.500M12 6v1.500M12 16.500V18"/>',
  comida: '<path d="M12 7.500C10 5.500 5 6.500 5 12.500c0 4 3 8 5 8 1 0 1.500-.5 2-.5s1 .5 2 .5c2 0 5-4 5-8 0-6-5-7-7-5z"/><path d="M12 7.500c0-2 1-3.500 3-4.500"/>',
  predio: '<rect x="5" y="3" width="14" height="18" rx="1"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2M10 21v-3h4v3"/>',
  trabalho: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18"/>',
  engrenagem: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="6.500"/><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M18.700 5.300l-2.100 2.100M7.400 16.600l-2.100 2.100"/>',
  globo: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  trofeu: '<path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4v1a4 4 0 0 0 4 4M16 6h4v1a4 4 0 0 1-4 4M12 14v4M8 21h8M10 18h4"/>',
  computador: '<rect x="3" y="4" width="18" height="12" rx="1.500"/><path d="M8 20h8M12 16v4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.500v.5"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M5 5l14 14M19 5L5 19"/>',
  acessibilidade: '<circle cx="12" cy="4.500" r="1.800"/><path d="M12 8v5l-3 7M12 13l3 7M5 10.500l7-1.500 7 1.500"/>'
};
const DSN_ICONE_SIN = { transporte: 'onibus', renda: 'moeda', dinheiro: 'moeda', beneficio: 'moeda', alimento: 'comida', fome: 'comida', emprego: 'trabalho', empresa: 'predio', prefeitura: 'predio', orgao: 'predio', sistema: 'computador', internet: 'globo', deficiencia: 'acessibilidade', pcd: 'acessibilidade', premio: 'trofeu', processo: 'engrenagem', familia: 'grupo', crianca: 'pessoa', idoso: 'pessoa', usuario: 'pessoa', equipe: 'grupo', comunidade: 'grupo', cras: 'casa', moradia: 'casa', visita: 'casa', afeto: 'coracao', vinculo: 'coracao', ubs: 'saude', hospital: 'saude', caps: 'saude', escola: 'livro', educacao: 'livro', relatorio: 'documento', ficha: 'documento', conversa: 'balao', escuta: 'balao', prazo: 'relogio', risco: 'alerta', atencao: 'alerta', concluido: 'check', ok: 'check', meta: 'alvo', objetivo: 'alvo', local: 'pin', territorio: 'pin', mapa: 'pin', sigilo: 'cadeado', seguranca: 'escudo', protecao: 'escudo', direito: 'escudo', ideia: 'lampada', dados: 'grafico', indicador: 'grafico', encaminhamento: 'seta', busca: 'lupa', agenda: 'calendario', data: 'calendario', oficio: 'email', mensagem: 'email', inicio: 'bandeira', esperanca: 'sol', ambiente: 'arvore' };
export const DESENHO_ICONES = Object.keys(DSN_ICONES);
export function dsnIconeNome(n) { const k = dsnSemAcento(String(n || '')).toLowerCase().replace(/[^a-z]+/g, ''); const tem = function (o) { return Object.prototype.hasOwnProperty.call(o, k); }; return tem(DSN_ICONES) ? k : tem(DSN_ICONE_SIN) ? DSN_ICONE_SIN[k] : null; }
export function dsnIcone(nome, x, y, tam, cor) { const k = dsnIconeNome(nome); if (!k) return ''; return '<g transform="translate(' + dsnN(x - tam / 2) + ' ' + dsnN(y - tam / 2) + ') scale(' + dsnN(tam / 24) + ')" fill="none" stroke="' + cor + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + DSN_ICONES[k] + '</g>'; }

// ---------------------------------------------------------------- ecomapa (família no centro, rede ao redor, vínculo forte/normal/fraco/conflito)
function dsnEcomapa(spec, T) {
  const cx0 = (Array.isArray(spec.conexoes) ? spec.conexoes : []).slice(0, 12).map(function (x) {
    if (x == null || typeof x !== 'object') x = { texto: x };
    const v = dsnSemAcento(String(x.vinculo || 'normal')).toLowerCase();
    return { texto: dsnTxt(x.texto != null ? x.texto : x.titulo, 50), v: /forte/.test(v) ? 'forte' : /fraco|fragil/.test(v) ? 'fraco' : /conflit/.test(v) ? 'conflito' : 'normal', icone: x.icone };
  }).filter(function (x) { return x.texto; });
  const centro = dsnTxt(spec.centro || spec.titulo, 50) || 'Família'; if (cx0.length < 3) return null;
  const n = cx0.length, cl = dsnQuebrar(centro, 150, 17, true), cw = Math.max(150, dsnTam(cl, 17, true) + 40), ch = Math.max(84, cl.length * 22 + 36);
  cx0.forEach(function (c) { c.l = dsnQuebrar(c.texto, 140, 14, true); c.w = dsnTam(c.l, 14, true) + (c.icone && dsnIconeNome(c.icone) ? 46 : 28); c.h = Math.max(44, c.l.length * 18.2 + 20); });
  const mw = Math.max.apply(null, cx0.map(function (c) { return c.w; })), mh = Math.max.apply(null, cx0.map(function (c) { return c.h; }));
  const rx = Math.max(210, 70 + n * 26 + mw * 0.4), ry = Math.max(150, 60 + n * 14 + mh), W = 2 * rx + mw + 20, H = 2 * ry + mh + 20 + 44, cx = W / 2, cy = (H - 44) / 2, p = [];
  const est = { forte: [T.ac[1], 7, ''], normal: [T.ln, 3, ''], fraco: [T.ln, 3, '8 7'], conflito: [T.ac[3], 3.5, '3 6'] };
  cx0.forEach(function (c, i) {
    const a = -Math.PI / 2 + 2 * Math.PI * i / n; c.x = cx + rx * Math.cos(a); c.y = cy + ry * Math.sin(a);
    const e = est[c.v]; p.push('<line x1="' + dsnN(cx) + '" y1="' + dsnN(cy) + '" x2="' + dsnN(c.x) + '" y2="' + dsnN(c.y) + '" stroke="' + e[0] + '" stroke-width="' + e[1] + '" stroke-linecap="round"' + (e[2] ? ' stroke-dasharray="' + e[2] + '"' : '') + '/>');
    if (c.v === 'conflito') { const mx = (cx + c.x) / 2, my = (cy + c.y) / 2; p.push('<circle cx="' + dsnN(mx) + '" cy="' + dsnN(my) + '" r="11" fill="' + T.bg + '" stroke="' + T.ac[3] + '" stroke-width="2.5"/><path d="M' + dsnN(mx - 5) + ' ' + dsnN(my - 5) + 'l10 10M' + dsnN(mx + 5) + ' ' + dsnN(my - 5) + 'l-10 10" stroke="' + T.ac[3] + '" stroke-width="2.5" stroke-linecap="round"/>'); }
  });
  p.push('<ellipse cx="' + dsnN(cx) + '" cy="' + dsnN(cy) + '" rx="' + dsnN(cw / 2) + '" ry="' + dsnN(ch / 2) + '" fill="' + T.ac[0] + '"/>' + dsnTexto(cl, cx, cy, 17, T.bg, { neg: true }));
  cx0.forEach(function (c, i) {
    const ac = T.ac[(i + 1) % T.ac.length], ic = c.icone && dsnIconeNome(c.icone);
    p.push(dsnCaixa(c.x, c.y, c.w, c.h, T.cl[(i + 1) % T.cl.length], ac, 12, 2) + (ic ? dsnIcone(c.icone, c.x - c.w / 2 + 20, c.y, 22, ac) : '') + dsnTexto(c.l, c.x + (ic ? 10 : 0), c.y, 14, T.tx, { neg: true }));
  });
  [['forte', 'vínculo forte'], ['normal', 'vínculo comum'], ['fraco', 'vínculo frágil'], ['conflito', 'conflito']].forEach(function (k, i) {
    const x = 20 + i * Math.max(150, (W - 40) / 4), y = H - 22, e = est[k[0]];
    p.push('<line x1="' + x + '" y1="' + y + '" x2="' + (x + 36) + '" y2="' + y + '" stroke="' + e[0] + '" stroke-width="' + e[1] + '" stroke-linecap="round"' + (e[2] ? ' stroke-dasharray="' + e[2] + '"' : '') + '/>' + dsnTexto([k[1]], x + 44, y, 13, T.mudo, { anc: 'start' }));
  });
  return { w: W, h: H, svg: p.join(''), desc: 'Ecomapa de ' + centro + ' com ' + n + ' conexões: ' + cx0.map(function (c) { return c.texto + ' (' + c.v + ')'; }).join(', ') + '.' };
}

// ---------------------------------------------------------------- infográfico (cartões com valor informado; nada é calculado)
function dsnInfo(spec, T) {
  const it = (Array.isArray(spec.itens) ? spec.itens : []).slice(0, 8).map(function (x) { if (x == null || typeof x !== 'object') x = { rotulo: x }; return { valor: dsnTxt(x.valor, 14), rotulo: dsnTxt(x.rotulo != null ? x.rotulo : x.titulo, 60), texto: dsnTxt(x.texto, 100), icone: x.icone }; }).filter(function (x) { return x.rotulo || x.valor; });
  if (it.length < 2) return null;
  const cols = it.length <= 3 ? it.length : it.length === 4 ? 2 : 3, cw = 230, gap = 18, p = [];
  it.forEach(function (x) { x.lr = dsnQuebrar(x.rotulo, cw - 32, 15, true); x.lt = x.texto ? dsnQuebrar(x.texto, cw - 32, 13) : []; x.h = 28 + (x.valor ? 50 : 0) + x.lr.length * 19.5 + (x.lt.length ? x.lt.length * 17 + 6 : 0) + 20; });
  const rows = Math.ceil(it.length / cols), rh = []; for (let r = 0; r < rows; r++) rh.push(Math.max.apply(null, it.slice(r * cols, r * cols + cols).map(function (x) { return x.h; })));
  let y = 0;
  for (let r = 0; r < rows; r++) { it.slice(r * cols, r * cols + cols).forEach(function (x, k) {
    const X = k * (cw + gap), ac = T.ac[(r * cols + k) % T.ac.length], ic = x.icone && dsnIconeNome(x.icone);
    p.push('<rect x="' + X + '" y="' + y + '" width="' + cw + '" height="' + rh[r] + '" rx="14" fill="' + T.cl[(r * cols + k) % T.cl.length] + '" stroke="' + ac + '" stroke-width="2"/>');
    let yy = y + 20; if (ic) p.push(dsnIcone(x.icone, X + cw - 28, y + 28, 26, ac));
    if (x.valor) { p.push(dsnTexto([x.valor], X + 16, yy + 22, 40, ac, { neg: true, anc: 'start' })); yy += 50; }
    p.push(dsnTexto(x.lr, X + 16, yy + x.lr.length * 19.5 / 2, 15, T.tx, { neg: true, anc: 'start' })); yy += x.lr.length * 19.5;
    if (x.lt.length) p.push(dsnTexto(x.lt, X + 16, yy + 6 + x.lt.length * 17 / 2, 13, T.mudo, { anc: 'start' }));
  }); y += rh[r] + gap; }
  return { w: cols * cw + (cols - 1) * gap, h: y - gap, svg: p.join(''), desc: 'Infográfico com ' + it.length + ' itens: ' + it.map(function (x) { return (x.valor ? x.valor + ' ' : '') + x.rotulo; }).join('; ') + '.' };
}

// ---------------------------------------------------------------- cartaz (desenha a própria moldura)
function dsnCartaz(spec, T) {
  const tit = dsnTxt(spec.titulo, 90); if (!tit) return null;
  const sub = dsnTxt(spec.subtitulo, 140), W = 800, pts = (Array.isArray(spec.pontos) ? spec.pontos : []).slice(0, 6).map(function (x) { if (x == null || typeof x !== 'object') x = { texto: x }; return { t: dsnTxt(x.texto, 110), icone: x.icone }; }).filter(function (x) { return x.t; });
  const ch = dsnTxt(spec.chamada, 80), rod = dsnTxt(spec.rodape, 150), tl = dsnQuebrar(tit, 700, 44, true), sl = sub ? dsnQuebrar(sub, 680, 20) : [], p = [];
  const hb = 50 + tl.length * 54 + (sl.length ? sl.length * 26 + 14 : 0) + 40; let y = hb + 40;
  p.push('<rect width="' + W + '" height="' + hb + '" fill="' + T.ac[0] + '"/>' + dsnTexto(tl, W / 2, 50 + tl.length * 54 / 2, 44, T.bg, { neg: true }) + (sl.length ? dsnTexto(sl, W / 2, 50 + tl.length * 54 + 14 + sl.length * 26 / 2, 20, T.bg) : ''));
  pts.forEach(function (x, i) {
    const l = dsnQuebrar(x.t, 560, 21), h = Math.max(56, l.length * 27 + 10), ac = T.ac[(i + 1) % T.ac.length];
    p.push('<circle cx="86" cy="' + dsnN(y + h / 2) + '" r="30" fill="' + T.cl[(i + 1) % T.cl.length] + '" stroke="' + ac + '" stroke-width="2.5"/>' + (x.icone && dsnIconeNome(x.icone) ? dsnIcone(x.icone, 86, y + h / 2, 32, ac) : dsnTexto([String(i + 1)], 86, y + h / 2, 24, ac, { neg: true })) + dsnTexto(l, 138, y + h / 2, 21, T.tx, { anc: 'start' }));
    y += h + 22;
  });
  if (ch) { const cl = dsnQuebrar(ch, 600, 28, true), h = cl.length * 36 + 36; y += 8; p.push(dsnCaixa(W / 2, y + h / 2, 680, h, T.ac[2], 'none', h / 2, 0) + dsnTexto(cl, W / 2, y + h / 2, 28, T.bg, { neg: true })); y += h + 20; }
  if (rod) { p.push(dsnTexto(dsnQuebrar(rod, 700, 13), W / 2, y + 14, 13, T.mudo)); y += 34; }
  const H = Math.ceil(y + 16);
  return { semMoldura: true, w: W, h: H, svg: p.join(''), desc: 'Cartaz: ' + tit + (pts.length ? '. Pontos: ' + pts.map(function (x) { return x.t; }).join('; ') : '') + (ch ? '. Chamada: ' + ch : '') + '.' };
}

// ---------------------------------------------------------------- moldura (título, subtítulo, rodapé) e entrada
function dsnNormTipo(t) {
  const s = dsnSemAcento(String(t || '')).toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
  return { fluxo: 'fluxograma', fluxograma: 'fluxograma', organograma: 'organograma', arvore: 'organograma', 'mapa-mental': 'mapa-mental', mapa: 'mapa-mental', 'mapa-conceitual': 'mapa-mental', 'linha-tempo': 'linha-tempo', 'linha-do-tempo': 'linha-tempo', timeline: 'linha-tempo', ciclo: 'ciclo', matriz: 'matriz', venn: 'venn', piramide: 'piramide', funil: 'funil', comparativo: 'comparativo', comparacao: 'comparativo', ecomapa: 'ecomapa', infografico: 'infografico', cartaz: 'cartaz' }[s] || null;
}
export function desenhoSVG(spec) {
  if (!spec || typeof spec !== 'object') return null;
  const tipoX = dsxNormTipo(spec.tipo), tipo = tipoX || dsnNormTipo(spec.tipo); if (!tipo) return null;
  const T = DSN_TEMAS[String(spec.tema || '').toLowerCase()] || DSN_TEMAS.suas;
  let r = null;
  try { r = tipoX ? dsxDesenhar(tipoX, spec, T) : tipo === 'fluxograma' ? dsnFluxo(spec, T) : tipo === 'organograma' ? dsnOrg(spec, T) : tipo === 'mapa-mental' ? dsnMapa(spec, T) : tipo === 'linha-tempo' ? dsnTempo(spec, T) : tipo === 'ciclo' ? dsnCiclo(spec, T) : tipo === 'matriz' ? dsnMatriz(spec, T) : tipo === 'venn' ? dsnVenn(spec, T) : tipo === 'piramide' ? dsnNiveis(spec, T, false) : tipo === 'funil' ? dsnNiveis(spec, T, true) : tipo === 'ecomapa' ? dsnEcomapa(spec, T) : tipo === 'infografico' ? dsnInfo(spec, T) : tipo === 'cartaz' ? dsnCartaz(spec, T) : dsnComparativo(spec, T); } catch (e) { r = null; }
  if (!r) return null;
  if (r.semMoldura) { const dd = dsnTxt(spec.descricao, 400) || r.desc; return { svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + r.w + ' ' + r.h + '" role="img"><title>' + dsnE(dsnTxt(spec.titulo, 90)) + '</title><desc>' + dsnE(dd) + '</desc><rect width="' + r.w + '" height="' + r.h + '" fill="' + T.bg + '"/>' + r.svg + '</svg>', w: r.w, h: r.h, titulo: dsnTxt(spec.titulo, 90), descricao: dd, tipo: tipo }; }
  const titulo = dsnTxt(spec.titulo, 90), sub = dsnTxt(spec.subtitulo, 120), rod = dsnTxt(spec.rodape, 160), mx = 28;
  const tl = titulo ? dsnQuebrar(titulo, 760, 24, true) : [], hd = (tl.length ? tl.length * 31 + 12 : 0) + (sub ? 26 : 0) + (tl.length || sub ? 10 : 0), ft = rod ? 36 : 0;
  const wt = Math.max(dsnTam(tl, 24, true), sub ? dsnLarg(sub, 15) : 0, rod ? dsnLarg(rod, 12) : 0);
  const W = Math.max(360, Math.ceil(Math.max(r.w, wt) + 2 * mx)), H = Math.ceil(r.h + hd + ft + 2 * mx), ox = (W - r.w) / 2;
  const desc = dsnTxt(spec.descricao, 400) || r.desc;
  let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" role="img"><title>' + dsnE(titulo || 'Diagrama') + '</title><desc>' + dsnE(desc) + '</desc><rect width="' + W + '" height="' + H + '" fill="' + T.bg + '"/>';
  if (tl.length) s += dsnTexto(tl, W / 2, mx + tl.length * 31 / 2 - 2, 24, T.tx, { neg: true });
  if (sub) s += dsnTexto([sub], W / 2, mx + (tl.length ? tl.length * 31 + 6 : 0) + 8, 15, T.mudo);
  s += '<g transform="translate(' + dsnN(ox) + ' ' + dsnN(mx + hd) + ')">' + r.svg + '</g>';
  if (rod) s += dsnTexto([rod], W / 2, H - 20, 12, T.mudo);
  s += '</svg>';
  return { svg: s, w: W, h: H, titulo: titulo || 'Diagrama', descricao: desc, tipo: tipo };
}
export function desenhoDeBloco(texto) {
  let t = String(texto == null ? '' : texto).trim(); if (!t || t.length > 20000) return null;
  let spec; try { spec = JSON.parse(t); } catch (e) { try { spec = JSON.parse(t.replace(/,\s*([}\]])/g, '$1')); } catch (e2) { return null; } }
  return desenhoSVG(spec);
}

// ---------------------------------------------------------------- pedido em frase, com o conteúdo na própria mensagem
const DSN_TIPOS_PEDIDO = [['fluxograma', /\bfluxograma\b/], ['organograma', /\borganograma\b/], ['mapa-mental', /\bmapa (mental|conceitual)\b/], ['linha-tempo', /\blinha do tempo\b/], ['ciclo', /\bciclo\b/], ['piramide', /\bpiramide\b/], ['funil', /\bfunil\b/], ['venn', /\bvenn\b/]];
export function dsnItens(corpo) {
  let b = String(corpo || '').trim(); if (!b) return [];
  let a;
  if (/(->|=>|→|>)/.test(b)) a = b.replace(/\n+/g, ' ').split(/\s*(?:->|=>|→|>)\s*/);
  else if (b.indexOf('\n') >= 0) a = b.split('\n').map(function (l) { return l.replace(/^\s*(?:[-*•+]|\d+[.)])\s+/, ''); });
  else a = b.indexOf(';') >= 0 ? b.split(';') : b.split(',');
  return a.map(function (x) { return dsnTxt(x, 90); }).filter(Boolean).slice(0, 30);
}
export function desenhoLerPedido(texto) {
  const orig = String(texto == null ? '' : texto).slice(0, 6000), corte = orig.search(/[:\n]/);
  if (corte < 0) return null;
  const head = orig.slice(0, corte), corpo = orig.slice(corte + 1), hs = dsnSemAcento(head).toLowerCase();
  if (!/\b(faca|fazer|crie|criar|desenhe|desenha|desenhar|monte|montar|gere|gerar|produza|elabore|construa|esboce|trace)\b/.test(hs)) return null;
  const ex = dsxLerPedido(hs, head, corpo); if (ex) return ex;
  let tipo = null, m = null; for (const par of DSN_TIPOS_PEDIDO) { m = par[1].exec(hs); if (m) { tipo = par[0]; break; } }
  if (!tipo) return null;
  const titulo = dsnTxt(head.slice(m.index + m[0].length).replace(/^\s*(?:sobre|de|do|da|dos|das|para|com|em)\s+/i, ''), 80), it = dsnItens(corpo);
  if (tipo === 'organograma') {
    const ls = corpo.split('\n').filter(function (l) { return l.trim(); }).slice(0, 40); if (ls.length < 2) return null;
    const lv = ls.map(function (l) { return { n: Math.floor(l.match(/^[ \t]*/)[0].replace(/\t/g, '  ').length / 2), t: dsnTxt(l.replace(/^\s*(?:[-*•+]|\d+[.)])\s+/, ''), 80) }; });
    const base = Math.min.apply(null, lv.map(function (x) { return x.n; })), raizes = lv.filter(function (x) { return x.n === base; });
    const pilha = [{ texto: raizes.length > 1 ? (titulo || 'Organização') : lv[0].t, filhos: [], n: raizes.length > 1 ? base - 1 : base }];
    lv.slice(raizes.length > 1 ? 0 : 1).forEach(function (x) { while (pilha.length > 1 && pilha[pilha.length - 1].n >= x.n) pilha.pop(); const no = { texto: x.t, filhos: [], n: x.n }; pilha[pilha.length - 1].filhos.push(no); pilha.push(no); });
    return { tipo: 'organograma', titulo: titulo || undefined, raiz: pilha[0] };
  }
  if (it.length < 2) return null;
  if (tipo === 'fluxograma') return { tipo: tipo, titulo: titulo || undefined, nos: it };
  if (tipo === 'ciclo') return it.length >= 3 && it.length <= 8 ? { tipo: tipo, titulo: titulo || undefined, etapas: it } : null;
  if (tipo === 'mapa-mental') return titulo && it.length >= 2 ? { tipo: tipo, centro: titulo, ramos: it } : null;
  if (tipo === 'linha-tempo') return { tipo: tipo, titulo: titulo || undefined, eventos: it.map(function (x) { const k = x.search(/\s+[-–—]\s+|\s*:\s*/); if (k < 0) return { titulo: x }; const mm = x.slice(k).match(/^(\s+[-–—]\s+|\s*:\s*)/); return { data: x.slice(0, k), titulo: x.slice(k + mm[0].length) }; }) };
  if (tipo === 'piramide' || tipo === 'funil') return it.length >= 3 && it.length <= 8 ? { tipo: tipo, titulo: titulo || undefined, niveis: it } : null;
  if (tipo === 'venn') return it.length <= 3 ? { tipo: tipo, titulo: titulo || undefined, conjuntos: it } : null;
  return null;
}
export function desenhoResponder(texto) {
  const spec = desenhoLerPedido(texto); if (!spec) return null;
  const d = desenhoSVG(spec); if (!d) return null;
  return { tipo: 'desenho', texto: 'Desenho feito neste aparelho, sem IA e sem rede. Confira o conteúdo antes de usar.', svg: d.svg, w: d.w, h: d.h, titulo: d.titulo, descricao: d.descricao, spec: spec, fontes: [], avisos: ['Gerado neste aparelho; não foi enviado à IA.'], pergunta: '', docs: [] };
}

// Desenho (SVG) dos gráficos novos, feito no aparelho. FONTE ÚNICA: navegador (via build) e testes. Nomes com prefixo "gnv"/"GNV".
//   gnvDesenhar(g) -> texto do <svg> para o gráfico montado por grafico-novos.mjs (g = resposta.grafico); '' se não souber desenhar.
// Tipos: likert, slope, haltere, ic, roc, bala e tiras.
// Reaproveita a moldura e as funções de desenho de grafico-extra-svg.mjs (eixos, legenda, título, escala).
import { gexXml, gexFin, gexFmt, gexN, gexCorta, gexEscala, gexTxt, gexLegenda, gexMontar, gexTopo, gexEixos, gexCor, gexLimites, GEX_PAL, GEX_CINZA } from './grafico-extra-svg.mjs';

const gnvAzul = GEX_PAL[0], gnvLaranja = GEX_PAL[1];

function gnvMix(a, b, t) {
  const h = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), x = h(a), y = h(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
// cores divergentes para k níveis: laranja-escuro (negativo) → cinza (neutro) → azul-escuro (positivo)
export function gnvCoresDiv(k) {
  const ancoras = ['#b5452a', '#f0b49a', '#d9dde0', '#9cc5e4', '#1769aa'];
  return Array.from({ length: k }, (_, j) => { const t = k === 1 ? 0.5 : j / (k - 1), p = t * 4, i = Math.min(3, Math.floor(p)); return gnvMix(ancoras[i], ancoras[i + 1], p - i); });
}
const gnvClara = (c) => { const v = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); return (0.299 * v[0] + 0.587 * v[1] + 0.114 * v[2]) > 160; };
// afasta rótulos que ficariam um sobre o outro (posições y em qualquer ordem; devolve na mesma ordem)
function gnvEspalhar(ys, gap, min, max) {
  const o = ys.map((y, i) => ({ y: y, i: i })).sort((a, b) => a.y - b.y);
  for (let k = 1; k < o.length; k++) if (o[k].y - o[k - 1].y < gap) o[k].y = o[k - 1].y + gap;
  const sobra = o.length ? o[o.length - 1].y - max : 0; if (sobra > 0) o.forEach((p) => { p.y -= sobra; });
  o.forEach((p) => { if (p.y < min) p.y = min; });
  const r = []; o.forEach((p) => { r[p.i] = p.y; }); return r;
}
const gnvFmtP = (v) => gexFmt(v, 2);
const gnvTit = (t) => '<title>' + gexXml(t) + '</title>';

// ------------------------------------------------------------------ Likert divergente
function gnvSvgLikert(g) {
  const k = g.niveis.length, cores = gnvCoresDiv(k), lg = gexLegenda(g.niveis.map(String), 76, cores), top = gexTopo(lg) + 24;
  const n = g.itens.length, rh = n > 14 ? 26 : 36, C = 565, W = 315, nNeg = Math.floor(k / 2), temNeu = k % 2 === 1, meio = (k - 1) / 2;
  const meioNeu = (it) => (temNeu ? it.pct[meio] / 2 : 0);
  const esq = (it) => { let s = meioNeu(it); for (let j = 0; j < nNeg; j++) s += it.pct[j]; return s; };
  const dir = (it) => { let s = meioNeu(it); for (let j = k - nNeg; j < k; j++) s += it.pct[j]; return s; };
  let m = 0; g.itens.forEach((it) => { m = Math.max(m, esq(it), dir(it)); });
  m = Math.min(100, Math.max(10, Math.ceil(m / 10) * 10)); const esc = W / m, passo = m <= 20 ? 5 : m <= 60 ? 10 : 20, bottom = top + n * rh + 6;
  let s = lg.s;
  for (let t = 0; t <= m; t += passo) [t, -t].forEach((v, q) => {
    if (q && !t) return; const x = C + v * esc;
    s += '<line class="grid" x1="' + gexN(x) + '" y1="' + (top - 4) + '" x2="' + gexN(x) + '" y2="' + gexN(bottom) + '"/>' + gexTxt(x, bottom + 17, Math.abs(t) + '%', 'small', 'middle');
  });
  s += '<line class="axis" x1="' + C + '" y1="' + (top - 4) + '" x2="' + C + '" y2="' + gexN(bottom) + '"/>' + gexTxt(952, top - 10, '% positivo', 'small', 'end');
  g.itens.forEach((it, i) => {
    const y = top + i * rh, h = rh - 8, rot = (ni) => it.nome + ' — ' + g.niveis[ni] + ': ' + gexFmt(it.pct[ni], 1) + '% (' + it.cont[ni] + ')';
    s += gexTxt(238, y + rh / 2 + 4, gexCorta(it.nome, 24) + ' (n=' + it.n + ')', n > 14 ? 'small' : 'label', 'end');
    const seg = (j, x, w) => {
      if (w <= 0) return ''; let t = '<rect x="' + gexN(x) + '" y="' + y + '" width="' + gexN(w) + '" height="' + h + '" fill="' + cores[j] + '">' + gnvTit(rot(j)) + '</rect>';
      if (w > 26) t += gexTxt(x + w / 2, y + h / 2 + 4, gexFmt(it.pct[j], 0), 'branco', 'middle', gnvClara(cores[j]) ? ' style="fill:#263238"' : ''); return t;
    };
    let x = C - meioNeu(it) * esc; for (let j = nNeg - 1; j >= 0; j--) { const w = it.pct[j] * esc; x -= w; s += seg(j, x, w); }
    if (temNeu) s += seg(meio, C - it.pct[meio] / 2 * esc, it.pct[meio] * esc);
    x = C + meioNeu(it) * esc; for (let j = k - nNeg; j < k; j++) { const w = it.pct[j] * esc; s += seg(j, x, w); x += w; }
    s += gexTxt(952, y + rh / 2 + 4, gexFmt(it.pos, 0) + '%', 'small', 'end');
  });
  s += gexTxt(C, bottom + 36, '% das respostas (negativas à esquerda, positivas à direita)', 'small', 'middle');
  return gexMontar(g, bottom + 68, s);
}

// ------------------------------------------------------------------ antes e depois (slope)
function gnvSvgSlope(g) {
  const top = 110, alt = 360, x1 = 360, x2 = 620, vals = [];
  g.indiv.forEach((p) => { vals.push(p[0], p[1]); }); g.medias.forEach((m) => { vals.push(m.a, m.b); });
  const lim = gexLimites(vals, 0.06), lo = lim[0], hi = lim[1], y = (v) => top + alt - (v - lo) / ((hi - lo) || 1) * alt; let s = '';
  s += gexTxt(x1, top - 24, g.nomeA, 'label', 'middle') + gexTxt(x2, top - 24, g.nomeB, 'label', 'middle');
  s += '<line class="axis" x1="' + x1 + '" y1="' + (top - 8) + '" x2="' + x1 + '" y2="' + (top + alt + 8) + '"/><line class="axis" x1="' + x2 + '" y1="' + (top - 8) + '" x2="' + x2 + '" y2="' + (top + alt + 8) + '"/>';
  g.indiv.forEach((p) => { const c = p[1] > p[0] ? gnvAzul : p[1] < p[0] ? gnvLaranja : GEX_CINZA; s += '<line x1="' + x1 + '" y1="' + gexN(y(p[0])) + '" x2="' + x2 + '" y2="' + gexN(y(p[1])) + '" stroke="' + c + '" stroke-width="1" stroke-opacity="0.38"/>'; });
  const ya = gnvEspalhar(g.medias.map((m) => y(m.a)), 15, top, top + alt), yb = gnvEspalhar(g.medias.map((m) => y(m.b)), 15, top, top + alt);
  g.medias.forEach((m, i) => {
    const c = g.medias.length === 1 ? '#263238' : gexCor(i);
    s += '<line x1="' + x1 + '" y1="' + gexN(y(m.a)) + '" x2="' + x2 + '" y2="' + gexN(y(m.b)) + '" stroke="' + c + '" stroke-width="3.5">' + gnvTit(m.rot + ': ' + gnvFmtP(m.a) + ' → ' + gnvFmtP(m.b)) + '</line>';
    s += '<circle cx="' + x1 + '" cy="' + gexN(y(m.a)) + '" r="5" fill="' + c + '"/><circle cx="' + x2 + '" cy="' + gexN(y(m.b)) + '" r="5" fill="' + c + '"/>';
    s += gexTxt(x1 - 12, ya[i] + 4, gexCorta(m.rot, 30) + ' ' + gexFmt(m.a), 'small', 'end') + gexTxt(x2 + 12, yb[i] + 4, gexFmt(m.b) + ' ' + gexCorta(m.rot, 30), 'small', 'start');
  });
  s += gexTxt(480, top + alt + 34, 'Linhas finas: cada registro (azul = subiu, laranja = desceu). Linhas grossas: médias.', 'small', 'middle');
  return gexMontar(g, top + alt + 66, s);
}

// ------------------------------------------------------------------ haltere
function gnvSvgHaltere(g) {
  const lg = gexLegenda([g.nomeA, g.nomeB], 76, [gnvAzul, gnvLaranja]), top = gexTopo(lg) + 14, n = g.linhas.length, rh = n > 20 ? 22 : 30, L = 220, R = 910, vals = [];
  g.linhas.forEach((l) => { vals.push(l.a, l.b); }); const lim = gexLimites(vals, 0.08), ex = gexEscala(lim[0], lim[1], 6), x = (v) => L + (v - ex.lo) / ((ex.hi - ex.lo) || 1) * (R - L), bottom = top + n * rh + 6;
  let s = lg.s; ex.ticks.forEach((t) => { s += '<line class="grid" x1="' + gexN(x(t)) + '" y1="' + (top - 4) + '" x2="' + gexN(x(t)) + '" y2="' + gexN(bottom) + '"/>' + gexTxt(x(t), bottom + 17, gexFmt(t), 'small', 'middle'); });
  g.linhas.forEach((l, i) => {
    const y = top + i * rh + rh / 2; s += gexTxt(L - 12, y + 4, gexCorta(l.rot, 28), n > 20 ? 'small' : 'label', 'end');
    s += '<line x1="' + gexN(x(l.a)) + '" y1="' + gexN(y) + '" x2="' + gexN(x(l.b)) + '" y2="' + gexN(y) + '" stroke="' + GEX_CINZA + '" stroke-width="3"/>';
    s += '<circle cx="' + gexN(x(l.a)) + '" cy="' + gexN(y) + '" r="6" fill="' + gnvAzul + '">' + gnvTit(l.rot + ' — ' + g.nomeA + ': ' + gnvFmtP(l.a)) + '</circle><circle cx="' + gexN(x(l.b)) + '" cy="' + gexN(y) + '" r="6" fill="' + gnvLaranja + '">' + gnvTit(l.rot + ' — ' + g.nomeB + ': ' + gnvFmtP(l.b)) + '</circle>';
  });
  s += '<line class="axis" x1="' + L + '" y1="' + gexN(bottom) + '" x2="' + R + '" y2="' + gexN(bottom) + '"/>';
  return gexMontar(g, bottom + 50, s);
}

// ------------------------------------------------------------------ média com IC (barras de erro)
function gnvSvgIc(g) {
  const gr = g.grupos, lo = Math.min.apply(null, gr.map((x) => x.lo).concat([0])), hi = Math.max.apply(null, gr.map((x) => x.hi).concat([0])), span = (hi - lo) || 1;
  const ax = gexEixos({ cats: gr.map((x) => x.rot + ' (n=' + x.n + ')'), ylo: lo, yhi: hi + span * 0.1, yNome: g.yNome || '', H: 520, top: 84 }); let s = ax.s;
  const w = Math.min(90, ax.band * 0.5), y0 = ax.y(0);
  gr.forEach((x, i) => {
    const cx = ax.x(i), ym = ax.y(x.m), yl = ax.y(x.lo), yh = ax.y(x.hi), c = gexCor(i);
    s += '<rect x="' + gexN(cx - w / 2) + '" y="' + gexN(Math.min(y0, ym)) + '" width="' + gexN(w) + '" height="' + gexN(Math.max(1, Math.abs(y0 - ym))) + '" fill="' + c + '" fill-opacity="0.82">' + gnvTit(x.rot + ': ' + gnvFmtP(x.m) + ' [' + gnvFmtP(x.lo) + '; ' + gnvFmtP(x.hi) + ']') + '</rect>';
    s += '<line x1="' + gexN(cx) + '" y1="' + gexN(yl) + '" x2="' + gexN(cx) + '" y2="' + gexN(yh) + '" stroke="#263238" stroke-width="2"/><line x1="' + gexN(cx - w * 0.2) + '" y1="' + gexN(yl) + '" x2="' + gexN(cx + w * 0.2) + '" y2="' + gexN(yl) + '" stroke="#263238" stroke-width="2"/><line x1="' + gexN(cx - w * 0.2) + '" y1="' + gexN(yh) + '" x2="' + gexN(cx + w * 0.2) + '" y2="' + gexN(yh) + '" stroke="#263238" stroke-width="2"/>';
    s += gexTxt(cx, yh - 7, gexFmt(x.m, 2), 'val', 'middle');
  });
  s += gexTxt(480, 72, 'Colunas: média · linhas: ' + g.rotM, 'small', 'middle');
  return gexMontar(g, ax.H, s);
}

// ------------------------------------------------------------------ curva ROC
function gnvSvgRoc(g) {
  const L = 110, T = 92, Z = 380, x = (v) => L + v * Z, y = (v) => T + Z - v * Z; let s = '';
  [0, 0.2, 0.4, 0.6, 0.8, 1].forEach((t) => { s += '<line class="grid" x1="' + L + '" y1="' + gexN(y(t)) + '" x2="' + (L + Z) + '" y2="' + gexN(y(t)) + '"/><line class="grid" x1="' + gexN(x(t)) + '" y1="' + T + '" x2="' + gexN(x(t)) + '" y2="' + (T + Z) + '"/>' + gexTxt(L - 10, y(t) + 4, gexFmt(t, 1), 'small', 'end') + gexTxt(x(t), T + Z + 17, gexFmt(t, 1), 'small', 'middle'); });
  s += '<line class="axis" x1="' + L + '" y1="' + (T + Z) + '" x2="' + (L + Z) + '" y2="' + (T + Z) + '"/><line class="axis" x1="' + L + '" y1="' + T + '" x2="' + L + '" y2="' + (T + Z) + '"/>';
  s += '<line x1="' + L + '" y1="' + (T + Z) + '" x2="' + (L + Z) + '" y2="' + T + '" stroke="' + GEX_CINZA + '" stroke-width="1.5" stroke-dasharray="6 5"/>';
  const d = g.pts.map((p, i) => (i ? 'L' : 'M') + gexN(x(p[0])) + ' ' + gexN(y(p[1]))).join('');
  s += '<path d="' + d + 'L' + gexN(x(1)) + ' ' + gexN(y(0)) + 'Z" fill="' + gnvAzul + '" fill-opacity="0.12"/><path d="' + d + '" fill="none" stroke="' + gnvAzul + '" stroke-width="2.8" stroke-linejoin="round"/>';
  const c = g.corte; s += '<circle cx="' + gexN(x(c.x)) + '" cy="' + gexN(y(c.y)) + '" r="6.5" fill="' + gnvLaranja + '" stroke="#fff" stroke-width="2">' + gnvTit('Corte ' + c.op + ' ' + gnvFmtP(c.valor)) + '</circle>';
  s += gexTxt(x(c.x) + 12, y(c.y) + 18, 'corte ' + c.op + ' ' + gexFmt(c.valor, 2), 'small', c.x > 0.6 ? 'end' : 'start', c.x > 0.6 ? ' dx="-20"' : '');
  s += gexTxt(L + Z / 2, T + Z + 42, '1 − especificidade (falsos positivos)', 'label', 'middle') + gexTxt(L - 52, T + Z / 2, 'Sensibilidade', 'label', 'middle', ' transform="rotate(-90 ' + (L - 52) + ' ' + gexN(T + Z / 2) + ')"');
  const X = 560; s += gexTxt(X, T + 20, 'AUC = ' + gexFmt(g.auc, 3), 'title', 'start') + gexTxt(X, T + 46, 'IC 95%: ' + gexFmt(g.aucLo, 2) + ' a ' + gexFmt(g.aucHi, 2), 'label', 'start');
  s += gexTxt(X, T + 86, 'Melhor corte (Youden)', 'label', 'start', ' style="font-weight:700"') + gexTxt(X, T + 110, gexCorta(g.scoreNome, 20) + ' ' + c.op + ' ' + gexFmt(c.valor, 2), 'label', 'start') + gexTxt(X, T + 132, 'Sensibilidade: ' + gexFmt(c.sens * 100, 0) + '%', 'label', 'start') + gexTxt(X, T + 154, 'Especificidade: ' + gexFmt(c.esp * 100, 0) + '%', 'label', 'start');
  s += gexTxt(X, T + 194, g.nPos + ' positivos · ' + g.nNeg + ' negativos', 'small', 'start') + gexTxt(X, T + 214, 'Linha tracejada: acaso (AUC = 0,5)', 'small', 'start');
  if (g.invertido) s += gexTxt(X, T + 234, 'Sentido do escore invertido (menor = positivo)', 'small', 'start');
  return gexMontar(g, T + Z + 84, s);
}

// ------------------------------------------------------------------ bala (bullet)
function gnvSvgBala(g) {
  const n = g.cats.length, rh = n > 12 ? 30 : 40, top = 96, L = 210, R = 880, mx = Math.max(g.meta * 1.25, Math.max.apply(null, g.valores) * 1.08, 1e-9), ex = gexEscala(0, mx, 6), x = (v) => L + v / ex.hi * (R - L), bottom = top + n * rh + 6; let s = '';
  ex.ticks.forEach((t) => { s += '<line class="grid" x1="' + gexN(x(t)) + '" y1="' + (top - 4) + '" x2="' + gexN(x(t)) + '" y2="' + gexN(bottom) + '"/>' + gexTxt(x(t), bottom + 17, gexFmt(t), 'small', 'middle'); });
  g.cats.forEach((c, i) => {
    const y = top + i * rh, h = rh - 10, v = g.valores[i], b1 = Math.min(g.meta * 0.7, ex.hi), b2 = Math.min(g.meta, ex.hi);
    s += gexTxt(L - 12, y + rh / 2, gexCorta(c, 26), n > 12 ? 'small' : 'label', 'end', ' dy="4"');
    s += '<rect x="' + L + '" y="' + y + '" width="' + gexN(x(b1) - L) + '" height="' + h + '" fill="#cfd8dc"/><rect x="' + gexN(x(b1)) + '" y="' + y + '" width="' + gexN(x(b2) - x(b1)) + '" height="' + h + '" fill="#e0e6e9"/><rect x="' + gexN(x(b2)) + '" y="' + y + '" width="' + gexN(R - x(b2)) + '" height="' + h + '" fill="#eef1f3"/>';
    s += '<rect x="' + L + '" y="' + gexN(y + h * 0.3) + '" width="' + gexN(Math.max(1, x(Math.max(0, v)) - L)) + '" height="' + gexN(h * 0.4) + '" fill="' + (v >= g.meta ? gnvAzul : gnvLaranja) + '">' + gnvTit(c + ': ' + gnvFmtP(v) + ' (meta ' + gnvFmtP(g.meta) + ')') + '</rect>';
    s += '<line x1="' + gexN(x(g.meta)) + '" y1="' + gexN(y + h * 0.12) + '" x2="' + gexN(x(g.meta)) + '" y2="' + gexN(y + h * 0.88) + '" stroke="#263238" stroke-width="3"/>' + gexTxt(R + 8, y + rh / 2, gexFmt(v, 2), 'small', 'start', ' dy="4"');
  });
  s += '<line class="axis" x1="' + L + '" y1="' + gexN(bottom) + '" x2="' + R + '" y2="' + gexN(bottom) + '"/>';
  s += gexTxt(480, bottom + 38, 'Barra: valor (azul = atingiu a meta, laranja = abaixo) · traço escuro: meta · faixas de fundo: 70% e 100% da meta', 'small', 'middle');
  return gexMontar(g, bottom + 74, s);
}

// ------------------------------------------------------------------ tiras (strip plot)
function gnvSvgTiras(g) {
  const vals = []; g.grupos.forEach((x) => x.pts.forEach((v) => vals.push(v)));
  const lim = gexLimites(vals, 0.06), ax = gexEixos({ cats: g.grupos.map((x) => x.rot + ' (n=' + x.n + ')'), ylo: lim[0], yhi: lim[1], yNome: g.yNome, H: 540, top: 80 }); let s = ax.s, k = 0;
  const meia = Math.min(70, ax.band * 0.32);
  g.grupos.forEach((x, i) => {
    const cx = ax.x(i), c = gexCor(i);
    x.pts.forEach((v) => { k++; const j = (((k * 0.6180339887) % 1) - 0.5) * 2; s += '<circle cx="' + gexN(cx + j * meia) + '" cy="' + gexN(ax.y(v)) + '" r="3.4" fill="' + c + '" fill-opacity="0.55"/>'; });
    s += '<line x1="' + gexN(cx - meia) + '" y1="' + gexN(ax.y(x.med)) + '" x2="' + gexN(cx + meia) + '" y2="' + gexN(ax.y(x.med)) + '" stroke="#263238" stroke-width="3">' + gnvTit(x.rot + ': mediana ' + gnvFmtP(x.med)) + '</line>' + gexTxt(cx + meia + 6, ax.y(x.med) + 4, gexFmt(x.med, 2), 'val', 'start');
  });
  return gexMontar(g, ax.H, s);
}

export function gnvDesenhar(g) {
  if (!g) return '';
  const f = { likert: gnvSvgLikert, slope: gnvSvgSlope, haltere: gnvSvgHaltere, ic: gnvSvgIc, roc: gnvSvgRoc, bala: gnvSvgBala, tiras: gnvSvgTiras }[g.tipo];
  if (!f) return '';
  try { return f(g); } catch (e) { return ''; }
}

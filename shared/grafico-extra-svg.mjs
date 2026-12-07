// Desenho (SVG) dos gráficos extras, feito no aparelho. FONTE ÚNICA: navegador (via build) e testes. Nomes com prefixo "gex"/"GEX".
//   gexDesenhar(g) -> texto do <svg> para o gráfico montado por grafico-extra.mjs (g = resposta.grafico); '' se não souber desenhar.
// Tipos: dispersao, matrizdisp, bolhasmatriz, violino, densidade, ecdf, qq, controle, linhas (degraus e média móvel), pirulito,
// cascata, funil, piramide, radar, medidor, waffle, treemap, rosa, nuvem, calendario, sankey, blocos e mapabv (mapa de bairros de Boa Vista).
import { MAPA_BAIRROS_GEO } from './mapa-bairros-geo.mjs';
import { MAPA_RR_GEO } from './mapa-rr-geo.mjs';

export const gexXml = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
export const gexFin = (x) => typeof x === 'number' && Number.isFinite(x);
export const gexFmt = (x, dec) => (gexFin(x) ? Number(x).toLocaleString('pt-BR', { maximumFractionDigits: dec == null ? 2 : dec }) : '–');
// CSV dos gráficos: separador ";", decimal com vírgula, aspas quando precisa. O painel acrescenta o BOM para o Excel abrir os acentos.
export const gexCsv = (linhas) => linhas.map((l) => l.map((c) => { const t = typeof c === 'number' ? (Number.isFinite(c) ? String(Math.round(c * 10000) / 10000).replace('.', ',') : '') : String(c == null ? '' : c); return /[;"\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; }).join(';')).join('\r\n') + '\r\n';
export const gexN = (x) => String(Math.round(x * 100) / 100);
export const gexCorta = (s, n) => { const t = String(s == null ? '' : s); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
export const GEX_PAL = ['#118DFF', '#12239E', '#E66C37', '#6B007B', '#E044A7', '#744EC2', '#D9B300', '#D64550'];
export const GEX_CINZA = '#9aa7b0';

export function gexPasso(bruto) { const e = Math.pow(10, Math.floor(Math.log10(bruto))), f = bruto / e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e; }
export function gexEscala(lo, hi, alvo) {
  if (!(hi > lo)) { const b = Math.abs(lo) || 1; lo = lo - b * 0.5; hi = hi + b * 0.5; }
  const p = gexPasso((hi - lo) / (alvo || 5)), a = Math.floor(lo / p + 1e-9) * p, b = Math.ceil(hi / p - 1e-9) * p, ticks = [];
  for (let v = a, i = 0; v <= b + p * 1e-6 && i < 60; v += p, i++) ticks.push(Number((Math.round(v / p) * p).toPrecision(12)));
  return { lo: a, hi: b, ticks: ticks };
}
export function gexTxt(x, y, t, cls, anc, ext) { return '<text class="' + cls + '" x="' + gexN(x) + '" y="' + gexN(y) + '"' + (anc ? ' text-anchor="' + anc + '"' : '') + (ext || '') + '>' + gexXml(t) + '</text>'; }
export function gexLegenda(nomes, y0, cores) {
  cores = cores || GEX_PAL; let x = 100, y = y0, s = ''; const lin = 22;
  nomes.forEach((nm, i) => {
    const t = gexCorta(nm, 28), w = 26 + t.length * 7 + 18;
    if (x + w > 930 && x > 100) { x = 100; y += lin; }
    s += '<rect x="' + x + '" y="' + (y - 11) + '" width="13" height="13" rx="2" fill="' + cores[i % cores.length] + '"/>' + gexTxt(x + 19, y, t, 'small');
    x += w;
  });
  return { s: s, h: nomes.length ? y - y0 + lin : 0 };
}
export function gexMontar(g, H, corpo) {
  const desc = (g.titulo || '') + '. ' + (g.descr || '');
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 ' + H + '" role="img" aria-labelledby="titulo desc"><title id="titulo">' + gexXml(g.titulo) + '</title><desc id="desc">' + gexXml(desc) + '</desc><rect width="100%" height="100%" fill="#ffffff"/>' +
    '<style>text{font-family:Arial,sans-serif;fill:#263238}.grid{stroke:#d9e1e5;stroke-width:1}.axis{stroke:#596a73;stroke-width:1.4}.title{font-size:22px;font-weight:700}.label{font-size:14px}.small{font-size:12px;fill:#455a64}.val{font-size:11px;fill:#263238}.branco{font-size:11px;font-weight:700;fill:#fff}</style>' +
    gexTxt(480, 32, gexCorta(g.titulo, 82), 'title', 'middle') + (g.sub ? gexTxt(480, 54, gexCorta(g.sub, 150), 'small', 'middle') : '') +
    corpo + '<text class="small" x="480" y="' + (H - 10) + '" text-anchor="middle">Gráfico calculado localmente · Paulus</text></svg>';
}
export const gexTopo = (lg) => 70 + (lg && lg.h ? lg.h + 6 : 10);

// moldura cartesiana: com o.cats (eixo X por categorias) ou com o.xlo/o.xhi (eixo X numérico)
export function gexEixos(o) {
  const H = o.H || 560, top = o.top || 80, ey = gexEscala(o.ylo, o.yhi, 5), yfmt = o.yfmt || ((v) => gexFmt(v));
  const yt = ey.ticks.map(yfmt), left = Math.max(80, 44 + Math.max.apply(null, yt.map((t) => t.length)) * 7 + (o.yNome ? 18 : 0)), right = o.right || 940;
  const cats = o.cats || null; let ex = null, xt = null, band = 0, rot = false;
  if (cats) { band = (right - left) / Math.max(1, cats.length); rot = band < Math.min(18, Math.max.apply(null, cats.map((c) => String(c).length).concat([1]))) * 6.4 + 6; }
  else { ex = gexEscala(o.xlo, o.xhi, 6); xt = ex.ticks.map(o.xfmt || ((v) => gexFmt(v))); }
  const bottom = H - 34 - (o.xNome ? 20 : 0) - (rot ? 70 : 24);
  const y = (v) => bottom - (v - ey.lo) / (ey.hi - ey.lo) * (bottom - top);
  const x = cats ? ((i) => left + band * (i + 0.5)) : ((v) => left + (v - ex.lo) / (ex.hi - ex.lo) * (right - left));
  let s = '';
  ey.ticks.forEach((t, i) => { s += '<line class="grid" x1="' + left + '" y1="' + gexN(y(t)) + '" x2="' + right + '" y2="' + gexN(y(t)) + '"/>' + gexTxt(left - 10, y(t) + 4, yt[i], 'small', 'end'); });
  if (!cats) ex.ticks.forEach((t, i) => { s += '<line class="grid" x1="' + gexN(x(t)) + '" y1="' + top + '" x2="' + gexN(x(t)) + '" y2="' + gexN(bottom) + '"/>' + gexTxt(x(t), bottom + 17, xt[i], 'small', 'middle'); });
  s += '<line class="axis" x1="' + left + '" y1="' + gexN(bottom) + '" x2="' + right + '" y2="' + gexN(bottom) + '"/><line class="axis" x1="' + left + '" y1="' + top + '" x2="' + left + '" y2="' + gexN(bottom) + '"/>';
  if (ey.lo < 0 && ey.hi > 0) s += '<line class="axis" x1="' + left + '" y1="' + gexN(y(0)) + '" x2="' + right + '" y2="' + gexN(y(0)) + '"/>';
  if (cats) {
    const passo = rot ? Math.max(1, Math.ceil(15 / band)) : Math.max(1, Math.ceil(cats.length / 40));
    cats.forEach((c, i) => {
      if (i % passo) return; const t = gexCorta(c, 18);
      s += rot ? gexTxt(x(i) + 4, bottom + 14, t, 'small', 'end', ' transform="rotate(-40 ' + gexN(x(i) + 4) + ' ' + gexN(bottom + 14) + ')"') : gexTxt(x(i), bottom + 17, t, 'small', 'middle');
    });
  }
  if (o.xNome) s += gexTxt((left + right) / 2, H - 28, o.xNome, 'label', 'middle');
  if (o.yNome) s += gexTxt(18, (top + bottom) / 2, o.yNome, 'label', 'middle', ' transform="rotate(-90 18 ' + gexN((top + bottom) / 2) + ')"');
  return { s: s, left: left, right: right, top: top, bottom: bottom, band: band, x: x, y: y, ex: ex, ey: ey, H: H };
}
export const gexCor = (i) => GEX_PAL[i % GEX_PAL.length];
export function gexLimites(vals, folga) {
  let lo = Infinity, hi = -Infinity; vals.forEach((v) => { if (gexFin(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } });
  if (!(lo <= hi)) { lo = 0; hi = 1; } const f = (folga || 0) * (hi - lo || Math.abs(hi) || 1); return [lo >= 0 && lo - f < 0 ? 0 : lo - f, hi + f];
}
export function gexCaminho(pts, passo) {
  let d = ''; pts.forEach((p, i) => { if (passo && i) d += 'L' + gexN(p[0]) + ' ' + gexN(pts[i - 1][1]); d += (i ? 'L' : 'M') + gexN(p[0]) + ' ' + gexN(p[1]); }); return d;
}

// ------------------------------------------------------------------ dispersão e bolhas
function gexSvgDispersao(g) {
  const lg = g.grupos.length > 1 ? gexLegenda(g.grupos, 78) : { s: '', h: 0 }, top = gexTopo(lg) + 6;
  const [x0, x1] = gexLimites(g.pts.map((p) => p.x), 0.04), [y0, y1] = gexLimites(g.pts.map((p) => p.y), 0.06);
  const E = gexEixos({ xlo: x0, xhi: x1, ylo: y0, yhi: y1, xNome: g.xNome, yNome: g.yNome, top: top, H: 600 });
  const sMax = g.sNome ? Math.max.apply(null, g.pts.map((p) => p.s).concat([1e-9])) : 0;
  let s = lg.s + E.s;
  g.pts.forEach((p) => {
    const r = g.sNome ? 3 + 20 * Math.sqrt(Math.max(0, p.s) / sMax) : 4.5;
    s += '<circle cx="' + gexN(E.x(p.x)) + '" cy="' + gexN(E.y(p.y)) + '" r="' + gexN(r) + '" fill="' + gexCor(p.gi) + '" fill-opacity="' + (g.sNome ? '.45' : '.62') + '" stroke="' + gexCor(p.gi) + '" stroke-width="1"/>';
  });
  (g.retas || []).forEach((t) => {
    const xa = Math.max(E.ex.lo, t.xmin), xb = Math.min(E.ex.hi, t.xmax), ya = t.a + t.b * xa, yb = t.a + t.b * xb;
    s += '<line x1="' + gexN(E.x(xa)) + '" y1="' + gexN(E.y(ya)) + '" x2="' + gexN(E.x(xb)) + '" y2="' + gexN(E.y(yb)) + '" stroke="' + gexCor(t.gi) + '" stroke-width="2.6" stroke-dasharray="7 4"/>';
  });
  (g.retas || []).forEach((t, i) => { s += gexTxt(E.left + 10, E.top + 16 + i * 16, (t.rot ? t.rot + ': ' : '') + 'r = ' + gexFmt(t.r, 2) + ' · R² = ' + gexFmt(t.r2, 2) + ' · n = ' + t.n, 'small', 'start', ' style="fill:' + gexCor(t.gi) + ';font-weight:700"'); });
  if (g.sNome) s += gexTxt(E.right, E.top - 6, 'Tamanho da bolha: ' + g.sNome, 'small', 'end');
  return gexMontar(g, 600, s);
}
function gexSvgMatrizDisp(g) {
  const k = g.cols.length, cel = Math.min(170, Math.floor(780 / k)), x0 = 110, y0 = 80, H = y0 + k * cel + 50; let s = '';
  g.cols.forEach((cx, i) => g.cols.forEach((cy, j) => {
    const X = x0 + j * cel, Y = y0 + i * cel; s += '<rect x="' + X + '" y="' + Y + '" width="' + cel + '" height="' + cel + '" fill="none" stroke="#c5d0d6"/>';
    if (i === j) { s += gexTxt(X + cel / 2, Y + cel / 2 + 5, gexCorta(cx.nome, 16), 'label', 'middle', ' style="font-weight:700"'); return; }
    if (j > i) { const r = g.corr[i][j]; s += gexTxt(X + cel / 2, Y + cel / 2 + 8, gexFmt(r, 2), 'title', 'middle', ' style="fill:' + (r >= 0 ? '#1769aa' : '#e07621') + ';font-size:' + Math.round(14 + 14 * Math.abs(r)) + 'px"'); return; }
    const [a0, a1] = gexLimites(cx.vals, 0.05), [b0, b1] = gexLimites(cy.vals, 0.05);
    for (let p = 0; p < cx.vals.length; p++) { const px = X + 6 + (cy.vals[p] - b0) / (b1 - b0 || 1) * (cel - 12), py = Y + cel - 6 - (cx.vals[p] - a0) / (a1 - a0 || 1) * (cel - 12); s += '<circle cx="' + gexN(px) + '" cy="' + gexN(py) + '" r="2.2" fill="#1769aa" fill-opacity=".5"/>'; }
  }));
  s += gexTxt(x0 + k * cel / 2, H - 28, 'Abaixo da diagonal: pontos (linha = coluna do eixo Y, coluna = eixo X) · acima: correlação de Pearson', 'small', 'middle');
  return gexMontar(g, H, s);
}
function gexSvgBolhasMatriz(g) {
  const nl = g.linhas.length, nc = g.colunas.length, left = 160, top = 90, W = 780, cw = Math.min(110, W / Math.max(1, nc)), ch = Math.min(70, 400 / Math.max(1, nl)), H = top + nl * ch + 70; let s = '';
  const mx = Math.max.apply(null, g.grade.map((l) => Math.max.apply(null, l.map((v) => (gexFin(v) ? v : 0)))).concat([1e-9])), rmax = Math.min(cw, ch) / 2 - 2;
  g.colunas.forEach((c, j) => { s += gexTxt(left + cw * (j + 0.5), top - 10, gexCorta(c, 14), 'small', 'middle'); });
  g.linhas.forEach((l, i) => {
    s += gexTxt(left - 10, top + ch * (i + 0.5) + 4, gexCorta(l, 22), 'small', 'end') + '<line class="grid" x1="' + left + '" y1="' + gexN(top + ch * (i + 1)) + '" x2="' + (left + cw * nc) + '" y2="' + gexN(top + ch * (i + 1)) + '"/>';
    g.colunas.forEach((c, j) => { const v = g.grade[i][j]; if (!gexFin(v) || v <= 0) return; const r = Math.max(2.5, rmax * Math.sqrt(v / mx)); s += '<circle cx="' + gexN(left + cw * (j + 0.5)) + '" cy="' + gexN(top + ch * (i + 0.5)) + '" r="' + gexN(r) + '" fill="' + gexCor(j) + '" fill-opacity=".7"/>' + (r > 11 ? gexTxt(left + cw * (j + 0.5), top + ch * (i + 0.5) + 4, gexFmt(v, 0), 'branco', 'middle') : ''); });
  });
  return gexMontar(g, H, s);
}

// ------------------------------------------------------------------ distribuições
function gexSvgViolino(g) {
  const [y0, y1] = gexLimites([].concat.apply([], g.grupos.map((k) => k.dens.map((d) => d[0]))), 0.03), n = g.grupos.length;
  const E = gexEixos({ cats: g.grupos.map((k) => k.rot + ' (n=' + k.n + ')'), ylo: y0, yhi: y1, yNome: g.yNome, xNome: g.xNome, top: 80, H: 580 }); let s = E.s;
  g.grupos.forEach((k, i) => {
    const cx = E.x(i), dm = Math.max.apply(null, k.dens.map((d) => d[1])) || 1, w = E.band * 0.42;
    const dir = k.dens.map((d) => [cx + d[1] / dm * w, E.y(d[0])]), esq = k.dens.map((d) => [cx - d[1] / dm * w, E.y(d[0])]).reverse();
    s += '<path d="' + gexCaminho(dir.concat(esq)) + 'Z" fill="' + gexCor(i) + '" fill-opacity=".45" stroke="' + gexCor(i) + '" stroke-width="1.6"/>';
    s += '<line x1="' + gexN(cx) + '" y1="' + gexN(E.y(k.min)) + '" x2="' + gexN(cx) + '" y2="' + gexN(E.y(k.max)) + '" stroke="#37474f" stroke-width="1.4"/><rect x="' + gexN(cx - 5) + '" y="' + gexN(E.y(k.q3)) + '" width="10" height="' + gexN(Math.max(1, E.y(k.q1) - E.y(k.q3))) + '" fill="#37474f"/><circle cx="' + gexN(cx) + '" cy="' + gexN(E.y(k.med)) + '" r="3.6" fill="#fff"/>';
  });
  return gexMontar(g, 580, s);
}
function gexSvgDensidade(g) {
  const [x0, x1] = gexLimites([].concat.apply([], g.grupos.map((k) => k.dens.map((d) => d[0]))), 0), ym = Math.max.apply(null, [].concat.apply([], g.grupos.map((k) => k.dens.map((d) => d[1])))) * 1.08;
  const lg = g.grupos.length > 1 ? gexLegenda(g.grupos.map((k) => k.rot + ' (n=' + k.n + ')'), 78) : { s: '', h: 0 };
  const E = gexEixos({ xlo: x0, xhi: x1, ylo: 0, yhi: ym, xNome: g.xNome, yNome: 'Densidade', yfmt: (v) => gexFmt(v, 4), top: gexTopo(lg) + 6, H: 560 }); let s = lg.s + E.s;
  g.grupos.forEach((k, i) => {
    const pts = k.dens.map((d) => [E.x(d[0]), E.y(d[1])]);
    s += '<path d="' + gexCaminho(pts) + 'L' + gexN(pts[pts.length - 1][0]) + ' ' + gexN(E.bottom) + 'L' + gexN(pts[0][0]) + ' ' + gexN(E.bottom) + 'Z" fill="' + gexCor(i) + '" fill-opacity=".22"/><path d="' + gexCaminho(pts) + '" fill="none" stroke="' + gexCor(i) + '" stroke-width="2.4"/>';
    s += '<line x1="' + gexN(E.x(k.media)) + '" y1="' + E.top + '" x2="' + gexN(E.x(k.media)) + '" y2="' + gexN(E.bottom) + '" stroke="' + gexCor(i) + '" stroke-dasharray="5 4"/>';
  });
  return gexMontar(g, 560, s + gexTxt(E.right, E.top - 6, 'Linha tracejada: média de cada grupo', 'small', 'end'));
}
function gexSvgEcdf(g) {
  const [x0, x1] = gexLimites([].concat.apply([], g.grupos.map((k) => [k.xs[0], k.xs[k.xs.length - 1]])), 0.02), lg = g.grupos.length > 1 ? gexLegenda(g.grupos.map((k) => k.rot + ' (n=' + k.xs.length + ')'), 78) : { s: '', h: 0 };
  const E = gexEixos({ xlo: x0, xhi: x1, ylo: 0, yhi: 1, xNome: g.xNome, yNome: 'Proporção acumulada', yfmt: (v) => gexFmt(v * 100, 0) + '%', top: gexTopo(lg) + 6, H: 560 }); let s = lg.s + E.s;
  g.grupos.forEach((k, i) => {
    const n = k.xs.length, pts = [[E.x(x0), E.y(0)]]; k.xs.forEach((v, j) => { pts.push([E.x(v), E.y(j / n)]); pts.push([E.x(v), E.y((j + 1) / n)]); }); pts.push([E.x(x1), E.y(1)]);
    s += '<path d="' + gexCaminho(pts) + '" fill="none" stroke="' + gexCor(i) + '" stroke-width="2.4" stroke-linejoin="round"/>';
    const q = k.med; s += '<circle cx="' + gexN(E.x(q)) + '" cy="' + gexN(E.y(0.5)) + '" r="4" fill="' + gexCor(i) + '"/>';
  });
  return gexMontar(g, 560, s + gexTxt(E.right, E.top - 6, '● = mediana (50%)', 'small', 'end'));
}
function gexSvgQQ(g) {
  const lg = g.grupos.length > 1 ? gexLegenda(g.grupos.map((k) => k.rot), 78) : { s: '', h: 0 };
  const tx = [].concat.apply([], g.grupos.map((k) => k.q.map((p) => p[0]))), sy = [].concat.apply([], g.grupos.map((k) => k.q.map((p) => p[1])));
  const [x0, x1] = gexLimites(tx, 0.05), [y0, y1] = gexLimites(sy, 0.05);
  const E = gexEixos({ xlo: x0, xhi: x1, ylo: y0, yhi: y1, xNome: 'Quantis teóricos (normal)', yNome: g.yNome, top: gexTopo(lg) + 6, H: 580 }); let s = lg.s + E.s;
  g.grupos.forEach((k, i) => {
    const xa = E.ex.lo, xb = E.ex.hi;
    s += '<line x1="' + gexN(E.x(xa)) + '" y1="' + gexN(E.y(k.mu + k.sd * xa)) + '" x2="' + gexN(E.x(xb)) + '" y2="' + gexN(E.y(k.mu + k.sd * xb)) + '" stroke="' + gexCor(i) + '" stroke-dasharray="6 4" stroke-width="1.6"/>';
    k.q.forEach((p) => { s += '<circle cx="' + gexN(E.x(p[0])) + '" cy="' + gexN(E.y(p[1])) + '" r="3.6" fill="' + gexCor(i) + '" fill-opacity=".6"/>'; });
  });
  return gexMontar(g, 580, s + gexTxt(E.right, E.top - 6, 'Pontos sobre a linha = distribuição próxima da normal', 'small', 'end'));
}

function gexSvgPP(g) {
  const lg = g.grupos.length > 1 ? gexLegenda(g.grupos.map((k) => k.rot), 78) : { s: '', h: 0 };
  const E = gexEixos({ xlo: 0, xhi: 1, ylo: 0, yhi: 1, xNome: 'Prob. acumulada observada', yNome: 'Prob. acumulada esperada (normal)', xfmt: (v) => gexFmt(v, 1), yfmt: (v) => gexFmt(v, 1), top: gexTopo(lg) + 6, H: 580 }); let s = lg.s + E.s;
  s += '<line x1="' + gexN(E.x(0)) + '" y1="' + gexN(E.y(0)) + '" x2="' + gexN(E.x(1)) + '" y2="' + gexN(E.y(1)) + '" stroke="#78909c" stroke-dasharray="6 4" stroke-width="1.6"/>';
  g.grupos.forEach((k, i) => { k.q.forEach((p) => { s += '<circle cx="' + gexN(E.x(p[0])) + '" cy="' + gexN(E.y(p[1])) + '" r="3.6" fill="' + gexCor(i) + '" fill-opacity=".6"/>'; }); });
  return gexMontar(g, 580, s + gexTxt(E.right, E.top - 6, 'Pontos sobre a diagonal = distribuição próxima da normal', 'small', 'end'));
}
function gexSvgResiduos(g) {
  const lim = Math.max(3.4, Math.ceil(Math.max.apply(null, g.pts.map((p) => Math.abs(p.zr))) * 2) / 2 + 0.2), [x0, x1] = gexLimites(g.pts.map((p) => p.zp), 0.06);
  const E = gexEixos({ xlo: x0, xhi: x1, ylo: -lim, yhi: lim, xNome: g.xNome, yNome: g.yNome, top: 80, H: 600 }); let s = E.s;
  [[0, '#546e7a', '', 1.6], [2, '#b0bec5', '3 4', 1.2], [-2, '#b0bec5', '3 4', 1.2], [3, '#d44a4a', '6 4', 1.4], [-3, '#d44a4a', '6 4', 1.4]].forEach((l) => {
    s += '<line x1="' + E.left + '" y1="' + gexN(E.y(l[0])) + '" x2="' + E.right + '" y2="' + gexN(E.y(l[0])) + '" stroke="' + l[1] + '" stroke-width="' + l[3] + '"' + (l[2] ? ' stroke-dasharray="' + l[2] + '"' : '') + '/>';
  });
  g.pts.forEach((p) => { const fora = Math.abs(p.zr) > 3, c = fora ? '#d44a4a' : gexCor(0); s += '<circle cx="' + gexN(E.x(p.zp)) + '" cy="' + gexN(E.y(p.zr)) + '" r="' + (fora ? 5.5 : 4.2) + '" fill="' + c + '" fill-opacity=".6" stroke="' + c + '"/>'; });
  s += gexTxt(E.left + 10, E.top + 16, 'R² = ' + gexFmt(g.r2, 3) + ' · casos com |ZRESID| > 3: ' + g.fora, 'small', 'start');
  return gexMontar(g, 600, s);
}

function gexSvgCook(g) {
  const dmax = Math.max(g.lim * 1.3, Math.max.apply(null, g.pts.map((p) => p.d))), E = gexEixos({ xlo: 0, xhi: g.pts.length + 1, ylo: 0, yhi: dmax, xNome: 'Posição do caso na tabela (1 a ' + g.pts.length + ')', yNome: 'Distância de Cook', yfmt: (v) => gexFmt(v, 2), top: 80, H: 560 }); let s = E.s;
  s += '<line x1="' + E.left + '" y1="' + gexN(E.y(g.lim)) + '" x2="' + E.right + '" y2="' + gexN(E.y(g.lim)) + '" stroke="#d44a4a" stroke-width="1.4" stroke-dasharray="6 4"/>' + gexTxt(E.right - 4, E.y(g.lim) - 5, '4/n = ' + gexFmt(g.lim, 3), 'small', 'end', ' style="fill:#d44a4a"');
  g.pts.forEach((p, i) => {
    const X = E.x(i + 1), Y = E.y(p.d), fora = p.d > g.lim, c = fora ? '#d44a4a' : gexCor(0);
    s += '<line x1="' + gexN(X) + '" y1="' + gexN(E.y(0)) + '" x2="' + gexN(X) + '" y2="' + gexN(Y) + '" stroke="' + c + '" stroke-width="' + (g.pts.length > 150 ? 1.2 : 2) + '" stroke-opacity=".75"/><circle cx="' + gexN(X) + '" cy="' + gexN(Y) + '" r="' + (fora ? 4.2 : 3) + '" fill="' + c + '"><title>Caso ' + p.caso + ': D = ' + gexFmt(p.d, 3) + ', alavancagem = ' + gexFmt(p.h, 3) + '</title></circle>';
    if (fora && g.top.indexOf(p.caso) >= 0) s += gexTxt(X, Y - 9, 'Caso ' + p.caso, 'small', 'middle');
  });
  return gexMontar(g, 560, s);
}

// Caule e folhas em texto monoespaçado, no formato da saída do SPSS: Frequência | Caule & Folhas
function gexSvgCaule(g) {
  const lh = 17, MF = 70; let y = 84, s = ''; const mono = ' style="font-family:Consolas,Menlo,monospace;font-size:13px;fill:#263238"';
  g.paineis.forEach((p) => {
    if (g.paineis.length > 1 || p.rot !== g.nome) { s += gexTxt(60, y, p.rot + ' (n=' + p.n + ')', 'label', 'start', ' style="font-weight:700"'); y += 22; }
    s += gexTxt(60, y, 'Frequência', 'small', 'start') + gexTxt(150, y, 'Caule', 'small', 'start') + gexTxt(210, y, 'Folhas', 'small', 'start'); y += 6;
    s += '<line class="axis" x1="60" y1="' + y + '" x2="900" y2="' + y + '"/>'; y += lh;
    const lin = (f, c, fo) => { s += gexTxt(130, y, String(f), 'val', 'end', mono) + gexTxt(150, y, c, 'val', 'start', mono) + gexTxt(200, y, '|', 'val', 'start', mono) + gexTxt(212, y, fo, 'val', 'start', mono); y += lh; };
    if (p.baixo.length) lin(p.baixo.length, 'Extremos', '(≤' + gexFmt(Math.max.apply(null, p.baixo), 4) + ')');
    p.linhas.forEach((l) => lin(l.freq, l.caule, l.folhas.length > MF ? l.folhas.slice(0, MF) + '… +' + (l.folhas.length - MF) : l.folhas));
    if (p.cima.length) lin(p.cima.length, 'Extremos', '(≥' + gexFmt(Math.min.apply(null, p.cima), 4) + ')');
    y += 18;
  });
  s += gexTxt(60, y - 4, 'Largura do caule: ' + gexFmt(g.L * 10, 6) + ' · cada folha = 1 caso, na unidade ' + gexFmt(g.L, 6), 'small', 'start');
  return gexMontar(g, Math.round(y + 40), s);
}

function gexSvgSobrevida(g) {
  const mostra = g.series.length > 1, lg = mostra ? gexLegenda(g.series.map((x) => x.nome + ' (n=' + x.n + ')'), 78) : { s: '', h: 0 };
  const E = gexEixos({ xlo: 0, xhi: g.tmax, ylo: 0, yhi: 1, xNome: g.xNome, yNome: 'Proporção sem o evento, S(t)', yfmt: (v) => gexFmt(v, 1), top: gexTopo(lg) + 6, H: 580 }); let s = lg.s + E.s;
  s += '<line x1="' + E.left + '" y1="' + gexN(E.y(0.5)) + '" x2="' + E.right + '" y2="' + gexN(E.y(0.5)) + '" stroke="#b0bec5" stroke-dasharray="4 4"/>';
  g.series.forEach((x, i) => {
    const c = gexCor(i), p = x.passos, last = p[p.length - 1]; let d = 'M' + gexN(E.x(p[0][0])) + ' ' + gexN(E.y(p[0][1]));
    for (let k = 1; k < p.length; k++) d += ' H' + gexN(E.x(p[k][0])) + ' V' + gexN(E.y(p[k][1]));
    d += ' H' + gexN(E.x(g.tmax));
    s += '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="2.6" stroke-linejoin="round"/>';
    x.cens.forEach((q) => { const X = E.x(q[0]), Y = E.y(q[1]); s += '<path d="M' + gexN(X - 4) + ' ' + gexN(Y) + 'H' + gexN(X + 4) + 'M' + gexN(X) + ' ' + gexN(Y - 4) + 'V' + gexN(Y + 4) + '" stroke="' + c + '" stroke-width="1.5"/>'; });
    void last;
  });
  if (g.lr) s += gexTxt(E.right - 6, E.top + 16, 'Log-rank: χ²(' + g.lr.gl + ') = ' + gexFmt(g.lr.chi, 2) + ' · p = ' + gexFmt(g.lr.p, 3), 'small', 'end');
  return gexMontar(g, 580, s);
}

function gexSvgCargas(g) {
  const o = { xlo: -1.1, xhi: 1.1, ylo: -1.1, yhi: 1.1, xNome: 'Componente 1 (' + gexFmt(g.pct[0], 1) + '%)', yNome: 'Componente 2 (' + gexFmt(g.pct[1], 1) + '%)', top: 76, H: 620 };
  const E0 = gexEixos(o); o.right = E0.left + (E0.bottom - E0.top) + 40;   // área quadrada: o círculo de raio 1 sai redondo
  const E = gexEixos(o); let s = E.s;
  const cx = E.x(0), cy = E.y(0), rx = E.x(1) - cx, ry = cy - E.y(1);
  s += '<ellipse cx="' + gexN(cx) + '" cy="' + gexN(cy) + '" rx="' + gexN(rx) + '" ry="' + gexN(ry) + '" fill="none" stroke="#b0bec5" stroke-dasharray="5 4"/>';
  const colocados = [];
  g.vars.forEach((v, i) => {
    const px = E.x(v.x), py = E.y(v.y), c = gexCor(i), dir = px >= cx ? 1 : -1; let ly = py - 8;
    colocados.forEach((q) => { if (Math.abs(q.x - px) < 90 && Math.abs(q.y - ly) < 13) ly = q.y + (ly >= q.y ? 13 : -13); }); colocados.push({ x: px, y: ly });
    s += '<line x1="' + gexN(cx) + '" y1="' + gexN(cy) + '" x2="' + gexN(px) + '" y2="' + gexN(py) + '" stroke="' + c + '" stroke-width="1.6" stroke-opacity=".7"/><circle cx="' + gexN(px) + '" cy="' + gexN(py) + '" r="5" fill="' + c + '"><title>' + gexXml(v.nome) + ': CP1 ' + gexFmt(v.x, 2) + ', CP2 ' + gexFmt(v.y, 2) + '</title></circle>' + gexTxt(px + dir * 8, ly, gexCorta(v.nome, 16), 'small', dir > 0 ? 'start' : 'end');
  });
  return gexMontar(g, 620, s);
}

// Dendrograma horizontal como o do SPSS: casos à esquerda, junções crescendo para a direita, eixo 0 a 25 (distância reescalada).
function gexSvgDendro(g) {
  const n = g.n, esq = 96, dir = 920, top = 84, passo = Math.max(11, Math.min(22, 560 / n)), H = Math.round(top + n * passo + 62), X = (h) => esq + h / 25 * (dir - esq);
  const yFolha = {}; g.ord.forEach((l, i) => { yFolha[l] = top + (i + 0.5) * passo; });
  const pos = {};
  g.ord.forEach((l) => { pos[l] = { x: X(0), y: yFolha[l] }; });
  const corDe = {}; g.ord.forEach((l) => { corDe[l] = g.grupoDe ? gexCor(g.grupoDe[l]) : '#12239E'; });
  let s = '';
  [0, 5, 10, 15, 20, 25].forEach((t) => { s += '<line class="grid" x1="' + gexN(X(t)) + '" y1="' + (top - 6) + '" x2="' + gexN(X(t)) + '" y2="' + gexN(top + n * passo) + '"/>' + gexTxt(X(t), top + n * passo + 18, String(t), 'small', 'middle'); });
  s += gexTxt((esq + dir) / 2, top + n * passo + 40, 'Distância reescalada de junção dos grupos (0 a 25)', 'small', 'middle');
  const nos = {}, folhasCor = (id) => (id < n ? corDe[id] : nos[id].cor);
  g.jun.forEach((j, i) => {
    const id = n + i, A = pos[j.a], B = pos[j.b], x = X(j.h), ca = folhasCor(j.a), cb = folhasCor(j.b), c = ca === cb ? ca : '#78909c';
    const lin = (x1, y1, x2, y2, cc) => '<line x1="' + gexN(x1) + '" y1="' + gexN(y1) + '" x2="' + gexN(x2) + '" y2="' + gexN(y2) + '" stroke="' + cc + '" stroke-width="1.8" stroke-linecap="round"/>';
    s += lin(A.x, A.y, x, A.y, ca) + lin(B.x, B.y, x, B.y, cb) + lin(x, A.y, x, B.y, c);
    pos[id] = { x: x, y: (A.y + B.y) / 2 }; nos[id] = { cor: c };
  });
  g.ord.forEach((l) => { s += gexTxt(esq - 8, yFolha[l] + 4, gexCorta(g.rotulos[l], 14), 'small', 'end', passo < 13 ? ' style="font-size:10px"' : ''); });
  if (g.grupoDe) s += gexTxt(dir, top - 12, g.k + ' grupos (corte pelas últimas ' + (g.k - 1) + ' junções)', 'small', 'end');
  return gexMontar(g, H, s);
}

function gexSvgPerfil(g) {
  const lg = gexLegenda(g.series.map((x) => x.nome), 78), cs = [].concat.apply([], g.series.map((x) => x.valores)).filter((c) => c.m != null);
  const [a, b] = gexLimites([].concat.apply([], cs.map((c) => [c.m].concat(gexFin(c.lo) ? [c.lo, c.hi] : []))), 0.08);
  const E = gexEixos({ cats: g.cats, ylo: a, yhi: b, yNome: g.yNome, xNome: g.xNome, top: gexTopo(lg) + 6, H: 580 }); let s = lg.s + E.s;
  const k = g.series.length, passo = Math.min(16, E.band ? E.band / (k + 1) : 12);
  g.series.forEach((sr, si) => {
    const dx = (si - (k - 1) / 2) * Math.min(14, passo), pts = [];
    sr.valores.forEach((c, i) => { if (c.m == null) return; const X = E.x(i) + dx, Y = E.y(c.m); pts.push([X, Y]);
      if (gexFin(c.lo)) s += '<line x1="' + gexN(X) + '" y1="' + gexN(E.y(c.lo)) + '" x2="' + gexN(X) + '" y2="' + gexN(E.y(c.hi)) + '" stroke="' + gexCor(si) + '" stroke-width="1.6" stroke-opacity=".7"/><line x1="' + gexN(X - 4) + '" y1="' + gexN(E.y(c.lo)) + '" x2="' + gexN(X + 4) + '" y2="' + gexN(E.y(c.lo)) + '" stroke="' + gexCor(si) + '"/><line x1="' + gexN(X - 4) + '" y1="' + gexN(E.y(c.hi)) + '" x2="' + gexN(X + 4) + '" y2="' + gexN(E.y(c.hi)) + '" stroke="' + gexCor(si) + '"/>'; });
    if (pts.length > 1) s += '<path d="' + pts.map((p, i) => (i ? 'L' : 'M') + gexN(p[0]) + ' ' + gexN(p[1])).join(' ') + '" fill="none" stroke="' + gexCor(si) + '" stroke-width="2.6" stroke-linejoin="round"/>';
    sr.valores.forEach((c, i) => { if (c.m != null) s += '<circle cx="' + gexN(E.x(i) + dx) + '" cy="' + gexN(E.y(c.m)) + '" r="4.6" fill="' + gexCor(si) + '"><title>' + gexFmt(c.m, 2) + ' (n=' + c.n + ')</title></circle>'; });
  });
  return gexMontar(g, 580, s);
}

// ------------------------------------------------------------------ séries
function gexSvgControle(g) {
  const v = g.valores, [y0, y1] = gexLimites(v.concat([g.ucl, g.lcl]), 0.06);
  const E = gexEixos({ cats: g.cats, ylo: y0, yhi: y1, yNome: g.yNome, xNome: g.xNome, top: 80, H: 580 }); let s = E.s;
  [[g.ucl, 'LSC ' + gexFmt(g.ucl), '#d44a4a', '6 4'], [g.media, 'Média ' + gexFmt(g.media), '#339966', ''], [g.lcl, 'LIC ' + gexFmt(g.lcl), '#d44a4a', '6 4']].forEach((l) => {
    s += '<line x1="' + E.left + '" y1="' + gexN(E.y(l[0])) + '" x2="' + E.right + '" y2="' + gexN(E.y(l[0])) + '" stroke="' + l[2] + '" stroke-width="1.6"' + (l[3] ? ' stroke-dasharray="' + l[3] + '"' : '') + '/>' + gexTxt(E.right - 4, E.y(l[0]) - 4, l[1], 'small', 'end', ' style="fill:' + l[2] + '"');
  });
  s += '<path d="' + gexCaminho(v.map((x, i) => [E.x(i), E.y(x)])) + '" fill="none" stroke="#1769aa" stroke-width="1.8"/>';
  v.forEach((x, i) => { const fora = x > g.ucl || x < g.lcl; s += '<circle cx="' + gexN(E.x(i)) + '" cy="' + gexN(E.y(x)) + '" r="' + (fora ? 5.5 : 3.4) + '" fill="' + (fora ? '#d44a4a' : '#1769aa') + '"/>'; });
  return gexMontar(g, 580, s);
}
function gexSvgLinhas(g) {
  const lg = g.series.length > 1 ? gexLegenda(g.series.map((x) => x.nome), 78) : { s: '', h: 0 }, todos = [].concat.apply([], g.series.map((x) => x.valores));
  const [a, b] = gexLimites(todos.concat(g.zero ? [0] : []), 0.06);
  const E = gexEixos({ cats: g.cats, ylo: a, yhi: b, yNome: g.yNome, xNome: g.xNome, top: gexTopo(lg) + 6, H: 560 }); let s = lg.s + E.s;
  g.series.forEach((x, k) => {
    const pts = []; x.valores.forEach((v, i) => { if (gexFin(v)) pts.push([E.x(i), E.y(v)]); });
    s += '<path d="' + gexCaminho(pts, g.degraus) + '" fill="none" stroke="' + gexCor(k) + '" stroke-width="' + (x.fino ? 1.8 : 2.8) + '"' + (x.fino ? ' stroke-opacity=".55"' : '') + ' stroke-linejoin="round"/>';
    if (!g.degraus && !x.fino && pts.length <= 60) pts.forEach((p) => { s += '<circle cx="' + gexN(p[0]) + '" cy="' + gexN(p[1]) + '" r="3.4" fill="' + gexCor(k) + '"/>'; });
  });
  if (g.media) s += '';
  return gexMontar(g, 560, s);
}

// ------------------------------------------------------------------ categorias
function gexSvgPirulito(g) {
  const n = g.cats.length, rh = Math.min(30, 420 / n), top = 80, left = 190, right = 900, H = top + n * rh + 50, mx = Math.max.apply(null, g.valores.concat([1e-9])), mn = Math.min.apply(null, g.valores.concat([0])), e = gexEscala(mn, mx, 5);
  const X = (v) => left + (v - e.lo) / (e.hi - e.lo) * (right - left); let s = '';
  e.ticks.forEach((t) => { s += '<line class="grid" x1="' + gexN(X(t)) + '" y1="' + top + '" x2="' + gexN(X(t)) + '" y2="' + gexN(top + n * rh) + '"/>' + gexTxt(X(t), top + n * rh + 16, gexFmt(t), 'small', 'middle'); });
  g.cats.forEach((c, i) => { const y = top + rh * (i + 0.5); s += gexTxt(left - 10, y + 4, gexCorta(c, 26), 'small', 'end') + '<line x1="' + gexN(X(Math.max(0, e.lo))) + '" y1="' + gexN(y) + '" x2="' + gexN(X(g.valores[i])) + '" y2="' + gexN(y) + '" stroke="#9db8cc" stroke-width="3"/><circle cx="' + gexN(X(g.valores[i])) + '" cy="' + gexN(y) + '" r="' + gexN(Math.min(9, rh / 2.4)) + '" fill="#1769aa"/>' + gexTxt(X(g.valores[i]) + 14, y + 4, gexFmt(g.valores[i]), 'val'); });
  return gexMontar(g, H, s);
}
function gexSvgCascata(g) {
  const n = g.cats.length, lim = [0]; g.passos.forEach((p) => { lim.push(p.de, p.ate); });
  const [a, b] = gexLimites(lim, 0.08), E = gexEixos({ cats: g.cats, ylo: Math.min(0, a), yhi: b, yNome: g.yNome, top: 80, H: 560 }); let s = E.s; const w = Math.min(60, E.band * 0.62);
  g.passos.forEach((p, i) => {
    const cor = p.total ? '#687864' : (p.ate >= p.de ? '#339966' : '#d44a4a'), ya = E.y(Math.max(p.de, p.ate)), yb = E.y(Math.min(p.de, p.ate));
    s += '<rect x="' + gexN(E.x(i) - w / 2) + '" y="' + gexN(ya) + '" width="' + gexN(w) + '" height="' + gexN(Math.max(1.5, yb - ya)) + '" fill="' + cor + '"/>' + gexTxt(E.x(i), ya - 5, (p.total ? '' : (p.ate >= p.de ? '+' : '−')) + gexFmt(Math.abs(p.valor)), 'val', 'middle');
    if (i < n - 1) s += '<line x1="' + gexN(E.x(i) + w / 2) + '" y1="' + gexN(E.y(p.ate)) + '" x2="' + gexN(E.x(i + 1) - w / 2) + '" y2="' + gexN(E.y(p.ate)) + '" stroke="#78909c" stroke-dasharray="3 3"/>';
  });
  return gexMontar(g, 560, s);
}
function gexSvgFunil(g) {
  const n = g.cats.length, top = 80, rh = Math.min(64, 440 / n), cx = 480, wmax = 640, mx = g.valores[0] || 1; let s = '';
  g.cats.forEach((c, i) => {
    const w = Math.max(30, g.valores[i] / mx * wmax), w2 = Math.max(30, (i + 1 < n ? g.valores[i + 1] : g.valores[i] * 0.85) / mx * wmax), y = top + i * rh;
    s += '<path d="M' + gexN(cx - w / 2) + ' ' + gexN(y) + 'L' + gexN(cx + w / 2) + ' ' + gexN(y) + 'L' + gexN(cx + w2 / 2) + ' ' + gexN(y + rh - 3) + 'L' + gexN(cx - w2 / 2) + ' ' + gexN(y + rh - 3) + 'Z" fill="' + gexCor(i) + '" fill-opacity=".85"/>';
    s += gexTxt(cx, y + rh / 2 - 1, gexCorta(c, 30), 'branco', 'middle', ' style="font-size:13px"') + gexTxt(cx, y + rh / 2 + 14, gexFmt(g.valores[i]) + ' · ' + gexFmt(g.valores[i] / mx * 100, 1) + '%', 'branco', 'middle');
  });
  return gexMontar(g, top + n * rh + 30, s);
}
function gexSvgPiramide(g) {
  const n = g.cats.length, top = 100, rh = Math.min(34, 400 / n), cx = 480, half = 330, mx = Math.max.apply(null, g.esq.concat(g.dir, [1e-9])), H = top + n * rh + 56; let s = '';
  s += gexTxt(cx - 20, top - 14, g.nomeEsq, 'label', 'end', ' style="font-weight:700;fill:#1769aa"') + gexTxt(cx + 20, top - 14, g.nomeDir, 'label', 'start', ' style="font-weight:700;fill:#e07621"');
  for (let k = 0; k < n; k++) {
    const i = n - 1 - k, y = top + k * rh, we = g.esq[i] / mx * (half - 70), wd = g.dir[i] / mx * (half - 70);
    s += '<rect x="' + gexN(cx - we) + '" y="' + gexN(y + 2) + '" width="' + gexN(we) + '" height="' + gexN(rh - 4) + '" fill="#1769aa"/><rect x="' + cx + '" y="' + gexN(y + 2) + '" width="' + gexN(wd) + '" height="' + gexN(rh - 4) + '" fill="#e07621"/>';
    s += gexTxt(cx - we - 6, y + rh / 2 + 4, gexFmt(g.esq[i]), 'val', 'end') + gexTxt(cx + wd + 6, y + rh / 2 + 4, gexFmt(g.dir[i]), 'val', 'start') + gexTxt(cx, y + rh / 2 + 4, '', 'small', 'middle');
    s += gexTxt(cx - half - 60, y + rh / 2 + 4, gexCorta(g.cats[i], 14), 'small', 'start');
  }
  s += '<line class="axis" x1="' + cx + '" y1="' + top + '" x2="' + cx + '" y2="' + (top + n * rh) + '"/>';
  return gexMontar(g, H, s);
}
function gexSvgRadar(g) {
  const n = g.eixos.length, cx = 480, cy = 330, R = 200, lg = gexLegenda(g.series.map((x) => x.nome), 80); let s = lg.s;
  const ang = (i) => -Math.PI / 2 + i * 2 * Math.PI / n, pt = (i, f) => [cx + R * f * Math.cos(ang(i)), cy + R * f * Math.sin(ang(i))];
  for (let r = 1; r <= 5; r++) { s += '<polygon points="' + g.eixos.map((_, i) => pt(i, r / 5).map(gexN).join(',')).join(' ') + '" fill="none" stroke="#d9e1e5"/>'; }
  g.eixos.forEach((e, i) => {
    const p = pt(i, 1), q = pt(i, 1.12); s += '<line x1="' + cx + '" y1="' + cy + '" x2="' + gexN(p[0]) + '" y2="' + gexN(p[1]) + '" stroke="#d9e1e5"/>';
    const c = Math.cos(ang(i)); s += gexTxt(q[0], q[1] + 4, gexCorta(e.nome, 20) + (e.max != null ? ' (máx. ' + gexFmt(e.max) + ')' : ''), 'small', c > 0.3 ? 'start' : c < -0.3 ? 'end' : 'middle');
  });
  g.series.forEach((x, k) => {
    const pts = x.f.map((f, i) => pt(i, Math.max(0, f)));
    s += '<polygon points="' + pts.map((p) => p.map(gexN).join(',')).join(' ') + '" fill="' + gexCor(k) + '" fill-opacity=".2" stroke="' + gexCor(k) + '" stroke-width="2.4"/>';
    pts.forEach((p) => { s += '<circle cx="' + gexN(p[0]) + '" cy="' + gexN(p[1]) + '" r="3.6" fill="' + gexCor(k) + '"/>'; });
  });
  return gexMontar(g, 620, s);
}
function gexSvgMedidor(g) {
  const cx = 480, cy = 360, R = 230, r = 150, a = (v) => Math.PI * (1 - Math.max(0, Math.min(1, (v - g.min) / (g.max - g.min || 1)))); let s = '';
  const arco = (v0, v1, cor) => { const A0 = a(v0), A1 = a(v1), P = (A, rr) => [cx + rr * Math.cos(A), cy - rr * Math.sin(A)]; const p1 = P(A0, R), p2 = P(A1, R), p3 = P(A1, r), p4 = P(A0, r); return '<path d="M' + gexN(p1[0]) + ' ' + gexN(p1[1]) + 'A' + R + ' ' + R + ' 0 0 1 ' + gexN(p2[0]) + ' ' + gexN(p2[1]) + 'L' + gexN(p3[0]) + ' ' + gexN(p3[1]) + 'A' + r + ' ' + r + ' 0 0 0 ' + gexN(p4[0]) + ' ' + gexN(p4[1]) + 'Z" fill="' + cor + '"/>'; };
  g.zonas.forEach((z) => { s += arco(z.de, z.ate, z.cor); });
  const A = a(Math.max(g.min, Math.min(g.max, g.valor))), L = R - 25, b1 = [cx + 9 * Math.cos(A + Math.PI / 2), cy - 9 * Math.sin(A + Math.PI / 2)], b2 = [cx + 9 * Math.cos(A - Math.PI / 2), cy - 9 * Math.sin(A - Math.PI / 2)];
  s += '<polygon points="' + gexN(cx + L * Math.cos(A)) + ',' + gexN(cy - L * Math.sin(A)) + ' ' + gexN(b1[0]) + ',' + gexN(b1[1]) + ' ' + gexN(b2[0]) + ',' + gexN(b2[1]) + '" fill="#263238"/><circle cx="' + cx + '" cy="' + cy + '" r="14" fill="#263238"/>';
  s += gexTxt(cx - R, cy + 22, gexFmt(g.min), 'small', 'middle') + gexTxt(cx + R, cy + 22, gexFmt(g.max), 'small', 'middle') + gexTxt(cx, cy + 62, g.texto, 'title', 'middle', ' style="font-size:34px"') + gexTxt(cx, cy + 90, g.rotulo, 'label', 'middle');
  if (g.meta != null) { const Am = a(g.meta); s += '<line x1="' + gexN(cx + (r - 8) * Math.cos(Am)) + '" y1="' + gexN(cy - (r - 8) * Math.sin(Am)) + '" x2="' + gexN(cx + (R + 12) * Math.cos(Am)) + '" y2="' + gexN(cy - (R + 12) * Math.sin(Am)) + '" stroke="#263238" stroke-width="3"/>' + gexTxt(cx + (R + 24) * Math.cos(Am), cy - (R + 24) * Math.sin(Am), 'meta ' + gexFmt(g.meta), 'small', 'middle'); }
  return gexMontar(g, 500, s);
}
function gexSvgWaffle(g) {
  const lado = 36, x0 = 70, y0 = 90; let s = '';
  g.celulas.forEach((ci, k) => { const i = k % 10, j = Math.floor(k / 10); s += '<rect x="' + (x0 + i * (lado + 3)) + '" y="' + (y0 + j * (lado + 3)) + '" width="' + lado + '" height="' + lado + '" rx="4" fill="' + (ci < 0 ? '#eceff1' : gexCor(ci)) + '"/>'; });
  g.itens.forEach((it, i) => { const y = 110 + i * 32; s += '<rect x="520" y="' + (y - 13) + '" width="16" height="16" rx="3" fill="' + gexCor(i) + '"/>' + gexTxt(544, y, gexCorta(it.rot, 30), 'label') + gexTxt(910, y, gexFmt(it.v) + ' · ' + gexFmt(it.p, 1) + '%', 'small', 'end'); });
  s += gexTxt(520, y0 + 10 * (lado + 3) - 8, '1 quadrado = ' + gexFmt(g.porQuadrado, 2) + ' (' + g.unidade + ')', 'small');
  return gexMontar(g, y0 + 10 * (lado + 3) + 36, s);
}
function gexQuadrado(itens, x, y, w, h) {
  const total = itens.reduce((a, b) => a + b.v, 0), esc = w * h / total, saida = []; let rest = itens.map((it) => ({ it: it, a: it.v * esc })), rx = x, ry = y, rw = w, rh = h;
  const pior = (r, s) => { const sm = r.reduce((a, b) => a + b.a, 0), mx = Math.max.apply(null, r.map((b) => b.a)), mn = Math.min.apply(null, r.map((b) => b.a)); return Math.max(s * s * mx / (sm * sm), sm * sm / (s * s * mn)); };
  while (rest.length) {
    const lado = Math.min(rw, rh); let linha = [rest[0]], i = 1;
    while (i < rest.length) { const t = linha.concat([rest[i]]); if (pior(t, lado) <= pior(linha, lado)) { linha = t; i++; } else break; }
    const sm = linha.reduce((a, b) => a + b.a, 0);
    if (rw >= rh) { const cw = sm / rh; let cy = ry; linha.forEach((b) => { const hh = b.a / cw; saida.push({ it: b.it, x: rx, y: cy, w: cw, h: hh }); cy += hh; }); rx += cw; rw -= cw; }
    else { const rhh = sm / rw; let cx = rx; linha.forEach((b) => { const ww = b.a / rhh; saida.push({ it: b.it, x: cx, y: ry, w: ww, h: rhh }); cx += ww; }); ry += rhh; rh -= rhh; }
    rest = rest.slice(linha.length);
  }
  return saida;
}
function gexSvgBlocos(g) {
  const n = g.itens.length, cols = Math.min(n, n <= 6 ? n : n <= 12 ? 4 : n <= 24 ? 6 : 8), lin = Math.ceil(n / cols), x0 = 40, y0 = 80, W = 880, gap = 6;
  const w = (W - gap * (cols - 1)) / cols, h = Math.min(86, Math.max(58, w * 0.62)); let s = '';
  g.itens.forEach((it, k) => {
    const t = g.max > 0 ? it.v / g.max : 0, c = k % cols, r = Math.floor(k / cols), x = x0 + c * (w + gap), y = y0 + r * (h + gap);
    const R = Math.round(222 - t * 200), G = Math.round(235 - t * 150), B = Math.round(247 - t * 95), claro = t <= 0.5;
    s += '<rect x="' + gexN(x) + '" y="' + gexN(y) + '" width="' + gexN(w) + '" height="' + gexN(h) + '" rx="6" fill="rgb(' + R + ',' + G + ',' + B + ')" stroke="#fff" stroke-width="1.5"/>';
    s += gexTxt(x + 8, y + 20, gexCorta(it.rot, Math.max(5, Math.floor(w / 7.4))), claro ? 'label' : 'branco', 'start', ' style="font-size:13px;font-weight:700"');
    s += gexTxt(x + 8, y + 40, gexFmt(it.v) + ' · ' + gexFmt(it.p, 1) + '%', claro ? 'val' : 'branco', 'start');
  });
  const yb = y0 + lin * (h + gap) + 16;
  s += gexTxt(x0, yb + 12, 'menos', 'small', 'start');
  for (let i = 0; i < 10; i++) { const t = i / 9; s += '<rect x="' + (x0 + 48 + i * 22) + '" y="' + yb + '" width="22" height="14" fill="rgb(' + Math.round(222 - t * 200) + ',' + Math.round(235 - t * 150) + ',' + Math.round(247 - t * 95) + ')"/>'; }
  s += gexTxt(x0 + 48 + 220 + 8, yb + 12, 'mais (' + gexFmt(g.max) + ')', 'small', 'start');
  return gexMontar(g, yb + 44, s);
}
// Mapa de Boa Vista: cada bairro (contorno do OpenStreetMap, shared/mapa-bairros-geo.mjs) pintado pela quantidade, com a mesma paleta e escala do mapa em blocos.
const gexRampa = (t) => 'rgb(' + Math.round(222 - t * 200) + ',' + Math.round(235 - t * 150) + ',' + Math.round(247 - t * 95) + ')';
function gexCentroAnel(r) {
  let a = 0, cx = 0, cy = 0; const n = r.length / 2;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, x1 = r[2 * i], y1 = r[2 * i + 1], x2 = r[2 * j], y2 = r[2 * j + 1], f = x1 * y2 - x2 * y1; a += f; cx += (x1 + x2) * f; cy += (y1 + y2) * f; }
  if (!a) { let sx = 0, sy = 0; for (let i = 0; i < n; i++) { sx += r[2 * i]; sy += r[2 * i + 1]; } return [sx / n, sy / n]; }
  return [cx / (3 * a), cy / (3 * a)];
}
const gexMapaCc = (g) => { const raiz = g.escala === 'raiz', faixas = g.escala === 'faixas' && g.cortes; return (v) => (faixas ? g.cortes.filter((c) => v > c).length / 4 : g.max > 0 ? (raiz ? Math.sqrt(v / g.max) : v / g.max) : 0); };
function gexMapaLateral(g, cc, x0, y0, MH) {
  const raiz = g.escala === 'raiz', faixas = g.escala === 'faixas' && g.cortes; let s = '';
  // lista dos maiores valores, com a mesma cor do mapa
  const xp = 710, topo = g.itens.slice().sort((a, b) => b.v - a.v).slice(0, 15); let yp = y0 + 14;
  s += gexTxt(xp, yp, 'Maiores valores', 'label', 'start', ' style="font-weight:700"'); yp += 12;
  topo.forEach((it) => {
    yp += 22; s += '<rect x="' + xp + '" y="' + (yp - 11) + '" width="12" height="12" rx="2" fill="' + gexRampa(cc(it.v)) + '" stroke="#8fa3ad" stroke-width=".6"/>' + gexTxt(xp + 18, yp, gexCorta(it.rot, 17), 'small', 'start') + gexTxt(xp + 210, yp, gexFmt(it.v) + ' · ' + gexFmt(it.p, 1) + '%', 'val', 'end');
  });
  if (g.itens.length > topo.length) s += gexTxt(xp, yp + 22, 'e mais ' + (g.itens.length - topo.length) + ' (passe o mouse no mapa)', 'small', 'start');
  const yb = y0 + MH + 16;
  s += gexTxt(x0, yb + 12, 'menos', 'small', 'start');
  if (faixas) {
    const c = g.cortes, rot = ['≤ ' + gexFmt(c[0]), gexFmt(c[0]) + ' a ' + gexFmt(c[1]), gexFmt(c[1]) + ' a ' + gexFmt(c[2]), gexFmt(c[2]) + ' a ' + gexFmt(c[3]), '> ' + gexFmt(c[3])];
    rot.forEach((r, k) => { const xx = x0 + 48 + k * 92; s += '<rect x="' + xx + '" y="' + yb + '" width="14" height="14" fill="' + gexRampa(k / 4) + '" stroke="#8fa3ad" stroke-width=".6"/>' + gexTxt(xx + 19, yb + 12, r, 'small', 'start'); });
    s += '<rect x="' + (x0 + 520) + '" y="' + yb + '" width="14" height="14" fill="#eceff1" stroke="#8fa3ad" stroke-width=".6"/>' + gexTxt(x0 + 540, yb + 12, 'sem registro', 'small', 'start');
  } else {
    for (let i = 0; i < 10; i++) s += '<rect x="' + (x0 + 48 + i * 22) + '" y="' + yb + '" width="22" height="14" fill="' + gexRampa(i / 9) + '"/>';
    s += gexTxt(x0 + 48 + 220 + 8, yb + 12, 'mais (' + gexFmt(g.max) + ')' + (raiz ? ' · raiz quadrada' : ''), 'small', 'start');
    s += '<rect x="' + (x0 + 440) + '" y="' + yb + '" width="14" height="14" fill="#eceff1" stroke="#8fa3ad" stroke-width=".6"/>' + gexTxt(x0 + 460, yb + 12, 'sem registro na tabela', 'small', 'start');
  }
  s += gexTxt(x0, yb + 34, g.credito || 'Contorno: © colaboradores do OpenStreetMap (ODbL), simplificado; não é o limite oficial da Prefeitura.', 'small', 'start');
  return s;
}
function gexSvgMapaBV(g) {
  if (g.vista === '3d') return gexSvgMapaBV3D(g);
  const geo = ((MAPA_BAIRROS_GEO && MAPA_BAIRROS_GEO.bairros) || []).filter((b) => !b.f), cx = MAPA_BAIRROS_GEO.caixa, x0 = 40, y0 = 74, MW = 640;
  const esc = MW / (cx[2] - cx[0]), MH = Math.round((cx[3] - cx[1]) * esc), r1 = (x) => Math.round(x * 10) / 10, X = (x) => r1(x0 + (x - cx[0]) * esc), Y = (y) => r1(y0 + (y - cx[1]) * esc);
  const val = new Map(g.itens.map((it) => [it.rot, it])), raiz = g.escala === 'raiz', faixas = g.escala === 'faixas' && g.cortes, cc = gexMapaCc(g); let s = '<style>.bv path{transition:stroke-width .1s}.bv path:hover{stroke:#0b2a3d;stroke-width:2}</style><g class="bv">', rotulos = [];
  geo.forEach((b) => {
    const it = val.get(b.n), t = it ? cc(it.v) : 0;
    const d = b.p.map((parte) => parte.map((r) => { let q = ''; for (let i = 0; i < r.length; i += 2) q += (i ? 'L' : 'M') + X(r[i]) + ' ' + Y(r[i + 1]); return q + 'Z'; }).join('')).join('');
    s += '<path d="' + d + '" fill-rule="evenodd" fill="' + (it ? gexRampa(t) : '#eceff1') + '" stroke="#8fa3ad" stroke-width=".6" stroke-linejoin="round"><title>' + gexXml(b.n + ': ' + (it ? gexFmt(it.v) + ' · ' + gexFmt(it.p, 1) + '%' : 'sem registro na tabela')) + '</title></path>';
    if (it) {
      const maior = b.p.slice().sort((p, q) => q[0].length - p[0].length)[0][0], c = gexCentroAnel(maior); let xa = 1e9, xb = -1e9, ya = 1e9, yb = -1e9;
      for (let i = 0; i < maior.length; i += 2) { xa = Math.min(xa, maior[i]); xb = Math.max(xb, maior[i]); ya = Math.min(ya, maior[i + 1]); yb = Math.max(yb, maior[i + 1]); }
      rotulos.push({ nome: b.n, v: it.v, t: t, x: X(c[0]), y: Y(c[1]), w: (xb - xa) * esc, h: (yb - ya) * esc });
    }
  });
  // rótulos com nome em destaque: dentro do bairro quando cabe; senão ao lado, com uma linha fina até o bairro. Sem sobrepor (maiores valores primeiro).
  const ocup = [{ x: x0 + MW - 32, y: y0, w: 34, h: 42 }]; (g.fora || []).slice(0, 2).forEach((f, k) => ocup.push({ x: x0 + MW - 154, y: y0 + MH - 96 * (k + 1) - 8 * k - 4, w: 150, h: 96 }));
  const livre = (r) => ocup.every((o) => r.x + r.w < o.x || r.x > o.x + o.w || r.y + r.h < o.y || r.y > o.y + o.h);
  const dentroMapa = (r) => r.x >= x0 - 6 && r.x + r.w <= x0 + MW + 24 && r.y >= y0 - 4 && r.y + r.h <= y0 + MH + 4;
  const HALO = ' style="paint-order:stroke;stroke:#fff;stroke-width:3px;stroke-linejoin:round" pointer-events="none"';
  let fora = 0;
  rotulos.sort((a, b) => b.v - a.v).forEach((q) => {
    const nome = gexCorta(q.nome, 16), vt = gexFmt(q.v, 0), wn = Math.max(nome.length * 5.7, vt.length * 6) + 6, wv = vt.length * 6.4 + 4, claro = q.t <= 0.5;
    const nomeFonte = ' style="font-size:11px;font-weight:700' + (claro ? ';paint-order:stroke;stroke:#fff;stroke-width:2.4px;stroke-linejoin:round' : '') + '" pointer-events="none"', valFonte = nomeFonte.replace('11px', '10.5px').replace(';font-weight:700', '');
    const cor = claro ? 'label' : 'branco', corV = claro ? 'val' : 'branco';
    if (q.w >= wn * 1.15 && q.h >= 30) { const r = { x: q.x - wn / 2, y: q.y - 14, w: wn, h: 26 }; if (livre(r)) { ocup.push(r); s += gexTxt(q.x, q.y - 3, nome, cor, 'middle', nomeFonte) + gexTxt(q.x, q.y + 9, vt, corV, 'middle', valFonte); return; } }
    if (fora < 18) {
      const W = wn, H = 24;
      for (const raio of [26, 42, 62, 86]) {
        for (const ang of [-40, -140, 40, 140, 0, 180, -90, 90, -20, -160, 20, 160, -65, -115, 65, 115]) {
          const px = q.x + raio * Math.cos(ang * Math.PI / 180), py = q.y + raio * Math.sin(ang * Math.PI / 180), r = { x: px - W / 2, y: py - H / 2, w: W, h: H };
          if (!dentroMapa(r) || !livre(r)) continue;
          ocup.push(r); fora++;
          const ex = Math.max(r.x, Math.min(q.x, r.x + r.w)), ey = Math.max(r.y, Math.min(q.y, r.y + r.h));
          s += '<path d="M' + r1(q.x) + ' ' + r1(q.y) + 'L' + r1(ex) + ' ' + r1(ey) + '" stroke="#37474f" stroke-width=".8" fill="none" pointer-events="none"/><circle cx="' + r1(q.x) + '" cy="' + r1(q.y) + '" r="2" fill="#37474f" stroke="#fff" stroke-width=".8" pointer-events="none"/>' +
            '<rect x="' + r1(r.x) + '" y="' + r1(r.y) + '" width="' + r1(r.w) + '" height="' + r1(r.h) + '" rx="3" fill="#fff" fill-opacity=".8" stroke="#b0bec5" stroke-width=".5" pointer-events="none"/>' +
            gexTxt(px, py - 2, nome, 'label', 'middle', ' style="font-size:10.5px;font-weight:700" pointer-events="none"') + gexTxt(px, py + 8.5, vt, 'val', 'middle', ' style="font-size:10px" pointer-events="none"');
          return;
        }
      }
    }
    if (q.w >= wv + 6 && q.h >= 14) { const r = { x: q.x - wv / 2, y: q.y - 9, w: wv, h: 13 }; if (livre(r)) { ocup.push(r); s += gexTxt(q.x, q.y + 3, vt, corV, 'middle', valFonte); } }
  });
  // bairros longe da área urbana (f = 1) vão num quadro pequeno no canto, com a própria escala de desenho
  (g.fora || []).slice(0, 2).forEach((f, k) => {
    const b = (MAPA_BAIRROS_GEO.bairros || []).find((q) => q.n === f.rot); if (!b) return;
    const pts = b.p.flat(2); let xa = 1e9, xb = -1e9, ya = 1e9, yb2 = -1e9; for (let i = 0; i < pts.length; i += 2) { xa = Math.min(xa, pts[i]); xb = Math.max(xb, pts[i]); ya = Math.min(ya, pts[i + 1]); yb2 = Math.max(yb2, pts[i + 1]); }
    const bw = 150, bh = 96, e2 = Math.min((bw - 16) / Math.max(1, xb - xa), (bh - 34) / Math.max(1, yb2 - ya)), bx = x0 + MW - bw - 4, by = y0 + MH - bh * (k + 1) - 8 * k - 4;
    const d = b.p.map((parte) => parte.map((r) => { let q = ''; for (let i = 0; i < r.length; i += 2) q += (i ? 'L' : 'M') + r1(bx + 8 + (r[i] - xa) * e2) + ' ' + r1(by + 24 + (r[i + 1] - ya) * e2); return q + 'Z'; }).join('')).join('');
    s += '<rect x="' + bx + '" y="' + by + '" width="' + bw + '" height="' + bh + '" rx="6" fill="#fff" stroke="#b0bec5" stroke-dasharray="4 3"/>' + gexTxt(bx + 8, by + 15, gexCorta(f.rot, 20) + ': ' + gexFmt(f.v), 'small', 'start', ' style="font-weight:700"') +
      '<path d="' + d + '" fill-rule="evenodd" fill="' + gexRampa(cc(f.v)) + '" stroke="#8fa3ad" stroke-width=".6"><title>' + gexXml(f.rot + ': ' + gexFmt(f.v) + ' · ' + gexFmt(f.p, 1) + '%') + '</title></path>' + gexTxt(bx + bw - 6, by + bh - 6, 'fora de escala', 'small', 'end', ' style="font-size:10px"');
  });
  s += '</g>' + gexTxt(x0 + MW - 14, y0 + 30, 'N', 'small', 'middle', ' style="font-weight:700"') + '<path d="M' + (x0 + MW - 14) + ' ' + (y0 + 2) + 'L' + (x0 + MW - 20) + ' ' + (y0 + 16) + 'L' + (x0 + MW - 14) + ' ' + (y0 + 12) + 'L' + (x0 + MW - 8) + ' ' + (y0 + 16) + 'Z" fill="#455a64"/>';
  s += gexMapaLateral(g, cc, x0, y0, MH);
  return gexMontar(g, y0 + MH + 16 + 62, s);
}
// Mapa de Roraima: cada município pintado pela quantidade, com a mesma paleta, escala e lateral do mapa de Boa Vista.
function gexSvgMapaRR(g) {
  const geo = (MAPA_RR_GEO && MAPA_RR_GEO.municipios) || [], cx = MAPA_RR_GEO.caixa, x0 = 40, y0 = 74, MW = 600;
  const esc = MW / (cx[2] - cx[0]), MH = Math.round((cx[3] - cx[1]) * esc), r1 = (x) => Math.round(x * 10) / 10, X = (x) => r1(x0 + (x - cx[0]) * esc), Y = (y) => r1(y0 + (y - cx[1]) * esc);
  const val = new Map(g.itens.map((it) => [it.rot, it])), cc = gexMapaCc(g);
  let s = '<style>.rr path{transition:stroke-width .1s}.rr path:hover{stroke:#0b2a3d;stroke-width:2}</style><g class="rr">', rot = '';
  geo.forEach((b) => {
    const it = val.get(b.n), d = b.p.map((parte) => parte.map((r) => { let q = ''; for (let i = 0; i < r.length; i += 2) q += (i ? 'L' : 'M') + X(r[i]) + ' ' + Y(r[i + 1]); return q + 'Z'; }).join('')).join('');
    s += '<path d="' + d + '" fill-rule="evenodd" fill="' + (it ? gexRampa(cc(it.v)) : '#eceff1') + '" stroke="#8fa3ad" stroke-width=".7" stroke-linejoin="round"><title>' + gexXml(b.n + ': ' + (it ? gexFmt(it.v) + ' · ' + gexFmt(it.p, 1) + '%' : 'sem registro na tabela')) + '</title></path>';
    if (it) { const t = cc(it.v), claro = t <= 0.5, est = ' style="font-size:10.5px;font-weight:700' + (claro ? ';paint-order:stroke;stroke:#fff;stroke-width:2.4px;stroke-linejoin:round' : '') + '" pointer-events="none"'; rot += gexTxt(X(b.c[0]), Y(b.c[1]) - 2, gexCorta(b.n, 14), claro ? 'label' : 'branco', 'middle', est) + gexTxt(X(b.c[0]), Y(b.c[1]) + 10, gexFmt(it.v, 0), claro ? 'val' : 'branco', 'middle', est.replace('font-weight:700', 'font-weight:400')); }
  });
  s += '</g>' + rot + gexTxt(x0 + MW - 14, y0 + 30, 'N', 'small', 'middle', ' style="font-weight:700"') + '<path d="M' + (x0 + MW - 14) + ' ' + (y0 + 2) + 'L' + (x0 + MW - 20) + ' ' + (y0 + 16) + 'L' + (x0 + MW - 14) + ' ' + (y0 + 12) + 'L' + (x0 + MW - 8) + ' ' + (y0 + 16) + 'Z" fill="#455a64"/>';
  s += gexMapaLateral(g, cc, x0, y0, MH);
  return gexMontar(g, y0 + MH + 16 + 62, s);
}
// Visão 3D: cada bairro vira um prisma (altura e cor = quantidade) numa perspectiva fixa vista do sul, girada 22°, desenhada de trás para a frente.
function gexSvgMapaBV3D(g) {
  const geo = ((MAPA_BAIRROS_GEO && MAPA_BAIRROS_GEO.bairros) || []).filter((b) => !b.f), cx = MAPA_BAIRROS_GEO.caixa, x0 = 40, y0 = 74, MW = 640, MAXH = 480, HM = 100, K = 0.6;
  const yaw = 22 * Math.PI / 180, ca = Math.cos(yaw), sa = Math.sin(yaw), mx = (cx[0] + cx[2]) / 2, my = (cx[1] + cx[3]) / 2, cc = gexMapaCc(g), val = new Map(g.itens.map((it) => [it.rot, it]));
  const U = (x, y) => (x - mx) * ca + (y - my) * sa, D = (x, y) => -(x - mx) * sa + (y - my) * ca;
  let ua = 1e9, ub = -1e9, da = 1e9, db = -1e9;
  geo.forEach((b) => b.p.forEach((pt) => pt.forEach((r) => { for (let i = 0; i < r.length; i += 2) { const u = U(r[i], r[i + 1]), d = D(r[i], r[i + 1]); ua = Math.min(ua, u); ub = Math.max(ub, u); da = Math.min(da, d); db = Math.max(db, d); } })));
  const esc = Math.min(MW / (ub - ua), (MAXH - HM) / ((db - da) * K)), MH = Math.round(HM + (db - da) * esc * K), r0 = (x) => Math.round(x);
  const SX = (x, y) => r0(x0 + (U(x, y) - ua) * esc), SY = (x, y, h) => r0(y0 + HM + (D(x, y) - da) * esc * K - h);
  const sombra = (rgb, f) => 'rgb(' + rgb.map((c) => Math.round(c * f)).join(',') + ')', rgbDe = (t) => [Math.round(222 - t * 200), Math.round(235 - t * 150), Math.round(247 - t * 95)];
  const lista = geo.map((b) => {
    const it = val.get(b.n), t = it ? cc(it.v) : 0, h = it && it.v > 0 ? 6 + (HM - 6) * t : 0, maior = b.p.slice().sort((p, q) => q[0].length - p[0].length)[0][0], c = gexCentroAnel(maior);
    return { b: b, it: it, t: t, h: h, prof: D(c[0], c[1]), c: c };
  }).sort((p, q) => p.prof - q.prof);
  let s = '<style>.bv path{transition:opacity .1s}.bv path.tp:hover{stroke:#0b2a3d;stroke-width:1.8}</style><g class="bv">'; const rotulos = [];
  lista.forEach((q) => {
    const b = q.b, it = q.it, base = it ? rgbDe(q.t) : [236, 239, 241];
    if (q.h > 0.5) {
      const paredes = [[], [], []];
      b.p.forEach((parte) => { const r = parte[0], n = r.length / 2; let ar = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; ar += r[2 * i] * r[2 * j + 1] - r[2 * j] * r[2 * i + 1]; }
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n, px = r[2 * i], py = r[2 * i + 1], qx = r[2 * j], qy = r[2 * j + 1], dx = qx - px, dy = qy - py, len = Math.hypot(dx, dy) || 1, nx = (ar > 0 ? dy : -dy) / len, ny = (ar > 0 ? -dx : dx) / len, nd = -nx * sa + ny * ca, nu = nx * ca + ny * sa;
          if (nd <= 0.02) continue;
          paredes[nu < -0.35 ? 0 : nu > 0.35 ? 2 : 1].push('M' + SX(px, py) + ' ' + SY(px, py, 0) + 'L' + SX(qx, qy) + ' ' + SY(qx, qy, 0) + 'L' + SX(qx, qy) + ' ' + SY(qx, qy, q.h) + 'L' + SX(px, py) + ' ' + SY(px, py, q.h) + 'Z');
        } });
      [0.82, 0.68, 0.54].forEach((f, k) => { if (paredes[k].length) s += '<path d="' + paredes[k].join('') + '" fill="' + sombra(base, f) + '" stroke="' + sombra(base, f) + '" stroke-width=".5" stroke-linejoin="round"/>'; });
    }
    const d = b.p.map((parte) => parte.map((r) => { let z = ''; for (let i = 0; i < r.length; i += 2) z += (i ? 'L' : 'M') + SX(r[i], r[i + 1]) + ' ' + SY(r[i], r[i + 1], q.h); return z + 'Z'; }).join('')).join('');
    s += '<path class="tp" d="' + d + '" fill-rule="evenodd" fill="rgb(' + base.join(',') + ')" stroke="#8fa3ad" stroke-width=".5" stroke-linejoin="round"><title>' + gexXml(b.n + ': ' + (it ? gexFmt(it.v) + ' · ' + gexFmt(it.p, 1) + '%' : 'sem registro na tabela')) + '</title></path>';
    if (it) rotulos.push({ nome: b.n, v: it.v, t: q.t, x: SX(q.c[0], q.c[1]), y: SY(q.c[0], q.c[1], q.h) });
  });
  // rótulos no alto dos prismas: os maiores valores primeiro, sem sobrepor
  const ocup = []; let n = 0;
  rotulos.sort((a, b) => b.v - a.v).forEach((q) => {
    if (n >= 20) return; const nome = gexCorta(q.nome, 16), comNome = n < 12, w = Math.max(gexFmt(q.v, 0).length * 6.4, comNome ? nome.length * 5.6 : 0) + 6, h = comNome ? 24 : 13, cxr = Math.max(8 + w / 2, Math.min(q.x, 700 - w / 2)), r = { x: cxr - w / 2, y: q.y - (comNome ? 20 : 11), w: w, h: h }; q.x = cxr;
    if (ocup.some((o) => r.x + r.w < o.x || r.x > o.x + o.w || r.y + r.h < o.y || r.y > o.y + o.h ? false : true)) return;
    ocup.push(r); n++; const est = ' style="paint-order:stroke;stroke:#fff;stroke-width:3px;stroke-linejoin:round" pointer-events="none"', estN = ' style="font-size:11px;font-weight:700;paint-order:stroke;stroke:#fff;stroke-width:3px;stroke-linejoin:round" pointer-events="none"';
    s += (comNome ? gexTxt(q.x, q.y - 9, nome, 'label', 'middle', estN) : '') + gexTxt(q.x, q.y + 2, gexFmt(q.v, 0), 'val', 'middle', est);
  });
  s += '</g>' + gexTxt(x0 + MW - 14, y0 + 30, 'N', 'small', 'middle', ' style="font-weight:700"') + '<path d="M' + (x0 + MW - 14) + ' ' + (y0 + 2) + 'L' + (x0 + MW - 20) + ' ' + (y0 + 16) + 'L' + (x0 + MW - 14) + ' ' + (y0 + 12) + 'L' + (x0 + MW - 8) + ' ' + (y0 + 16) + 'Z" fill="#455a64" transform="rotate(' + (-22) + ' ' + (x0 + MW - 14) + ' ' + (y0 + 14) + ')"/>';
  s += gexMapaLateral(g, cc, x0, y0, MH);
  return gexMontar(g, y0 + MH + 16 + 62, s);
}
function gexSvgTreemap(g) {
  const lg = g.grupos.length > 1 ? gexLegenda(g.grupos, 78) : { s: '', h: 0 }, top = gexTopo(lg), H = 600; let s = lg.s;
  gexQuadrado(g.itens.slice().sort((a, b) => b.v - a.v), 40, top, 880, H - top - 36).forEach((q) => {
    s += '<rect x="' + gexN(q.x) + '" y="' + gexN(q.y) + '" width="' + gexN(q.w) + '" height="' + gexN(q.h) + '" fill="' + gexCor(q.it.gi) + '" fill-opacity="' + (0.95 - 0.1 * (q.it.k % 3)) + '" stroke="#fff" stroke-width="2.5"/>';
    if (q.w > 56 && q.h > 34) s += gexTxt(q.x + 7, q.y + 18, gexCorta(q.it.rot, Math.max(4, Math.floor(q.w / 7.4))), 'branco', 'start', ' style="font-size:13px"') + gexTxt(q.x + 7, q.y + 34, gexFmt(q.it.v) + ' · ' + gexFmt(q.it.p, 1) + '%', 'branco', 'start');
  });
  return gexMontar(g, H, s);
}
function gexSvgRosa(g) {
  const n = g.cats.length, cx = 400, cy = 330, R = 230, mx = Math.max.apply(null, g.valores.concat([1e-9])); let s = '';
  [0.25, 0.5, 0.75, 1].forEach((f) => { s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + gexN(R * Math.sqrt(f)) + '" fill="none" stroke="#d9e1e5"/>'; });
  g.cats.forEach((c, i) => {
    const a0 = -Math.PI / 2 + i * 2 * Math.PI / n, a1 = a0 + 2 * Math.PI / n, r = R * Math.sqrt(g.valores[i] / mx), P = (A, rr) => [cx + rr * Math.cos(A), cy + rr * Math.sin(A)], p1 = P(a0, r), p2 = P(a1, r), am = (a0 + a1) / 2, q = P(am, r + 14);
    s += '<path d="M' + cx + ' ' + cy + 'L' + gexN(p1[0]) + ' ' + gexN(p1[1]) + 'A' + gexN(r) + ' ' + gexN(r) + ' 0 0 1 ' + gexN(p2[0]) + ' ' + gexN(p2[1]) + 'Z" fill="' + gexCor(i) + '" fill-opacity=".85" stroke="#fff" stroke-width="2"/>';
    if (n <= 16) s += gexTxt(q[0], q[1] + 4, gexFmt(g.valores[i]), 'val', 'middle');
    const y = 100 + i * Math.min(26, 460 / n); if (y < 580) s += '<rect x="700" y="' + (y - 12) + '" width="14" height="14" rx="2" fill="' + gexCor(i) + '"/>' + gexTxt(722, y, gexCorta(c, 24), 'small');
  });
  return gexMontar(g, 660, s + gexTxt(cx, cy + R + 40, 'A área de cada fatia é proporcional ao valor', 'small', 'middle'));
}
function gexNuvemPosicoes(palavras, W, H) {
  const col = [], saida = [], cx = W / 2, cy = H / 2;
  palavras.forEach((p) => {
    const w = p.rot.length * p.f * 0.56 + 6, h = p.f * 1.18; let ok = false;
    for (let t = 0; t < 1800 && !ok; t += 0.35) {
      const rad = 3 + t * 2.1, x = cx + rad * 1.5 * Math.cos(t) - w / 2, y = cy + rad * 0.85 * Math.sin(t) - h / 2;
      if (x < 4 || y < 4 || x + w > W - 4 || y + h > H - 4) continue;
      if (col.every((b) => x + w < b.x || x > b.x + b.w || y + h < b.y || y > b.y + b.h)) { col.push({ x: x, y: y, w: w, h: h }); saida.push({ rot: p.rot, f: p.f, x: x, y: y, w: w, h: h, i: p.i, v: p.v }); ok = true; }
    }
  });
  return saida;
}
function gexSvgNuvem(g) {
  const W = 880, HH = 480, x0 = 40, y0 = 78; let s = '';
  gexNuvemPosicoes(g.palavras, W, HH).forEach((p) => { s += '<text class="label" x="' + gexN(x0 + p.x + p.w / 2) + '" y="' + gexN(y0 + p.y + p.h * 0.78) + '" text-anchor="middle" style="font-size:' + gexN(p.f) + 'px;font-weight:700;fill:' + gexCor(p.i) + '"><title>' + gexXml(p.rot + ': ' + p.v) + '</title>' + gexXml(p.rot) + '</text>'; });
  return gexMontar(g, y0 + HH + 36, s);
}
function gexSvgCalendario(g) {
  const lado = 15, x0 = 78, y0 = 96, semanas = Math.ceil((g.dias + g.inicioDow) / 7), W = semanas * (lado + 3), mx = Math.max.apply(null, g.contagem.map((c) => c[1]).concat([1])), esc = Math.max(1, mx);
  const mapa = {}; g.contagem.forEach((c) => { mapa[c[0]] = c[1]; });
  const cor = (v) => (!v ? '#eceff1' : ['#bcd7ea', '#7fb1d6', '#3f87bd', '#1769aa', '#0b3f6b'][Math.min(4, Math.floor((v / esc) * 5 - 1e-9))]);
  let s = '', ult = -1; ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].forEach((d, i) => { if (i % 2) s += gexTxt(x0 - 8, y0 + i * (lado + 3) + 12, d, 'small', 'end'); });
  for (let d = 0; d < g.dias; d++) {
    const pos = d + g.inicioDow, sem = Math.floor(pos / 7), dow = pos % 7, dia = g.dia0 + d, data = new Date(dia * 86400000), v = mapa[dia] || 0, X = x0 + sem * (lado + 3), Y = y0 + dow * (lado + 3);
    s += '<rect x="' + X + '" y="' + Y + '" width="' + lado + '" height="' + lado + '" rx="3" fill="' + cor(v) + '"><title>' + gexXml(String(data.getUTCDate()).padStart(2, '0') + '/' + String(data.getUTCMonth() + 1).padStart(2, '0') + '/' + data.getUTCFullYear() + ': ' + v) + '</title></rect>';
    if (data.getUTCDate() <= 7 && dow === 0 && ult !== data.getUTCMonth()) { ult = data.getUTCMonth(); s += gexTxt(X, y0 - 8, ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][ult], 'small'); }
  }
  const ly = y0 + 7 * (lado + 3) + 26; s += gexTxt(x0, ly + 11, 'menos', 'small', 'start'); [0, 1, 2, 3, 4, 5].forEach((k) => { s += '<rect x="' + (x0 + 44 + k * 20) + '" y="' + ly + '" width="15" height="15" rx="3" fill="' + (k ? cor(k / 5 * esc) : '#eceff1') + '"/>'; }); s += gexTxt(x0 + 44 + 6 * 20 + 6, ly + 11, 'mais (máx. ' + gexFmt(mx, 0) + ' no dia)', 'small', 'start');
  return gexMontar(g, ly + 50, s).replace('viewBox="0 0 960 ', 'viewBox="0 0 ' + Math.max(960, x0 + W + 30) + ' ');
}
function gexSvgSankey(g) {
  const top = 90, alt = 420, gap = 8, xe = 220, xd = 700, wn = 16; let s = '';
  const pos = (nos) => { const tot = nos.reduce((a, b) => a + b.v, 0), esc = (alt - gap * (nos.length - 1)) / tot; let y = top; return nos.map((n) => { const h = Math.max(3, n.v * esc), r = { y: y, h: h, v: n.v, esc: esc, usado: 0 }; y += h + gap; return r; }); };
  const L = pos(g.esq), D = pos(g.dir); let fluxos = '', nos = '';
  g.fluxos.forEach((f) => {
    const a = L[f.i], b = D[f.j], h = f.v * a.esc, h2 = f.v * b.esc, ya = a.y + a.usado, yb = b.y + b.usado; a.usado += h; b.usado += h2;
    const xm = (xe + wn + xd) / 2; fluxos += '<path d="M' + (xe + wn) + ' ' + gexN(ya) + 'C' + xm + ' ' + gexN(ya) + ' ' + xm + ' ' + gexN(yb) + ' ' + xd + ' ' + gexN(yb) + 'L' + xd + ' ' + gexN(yb + h2) + 'C' + xm + ' ' + gexN(yb + h2) + ' ' + xm + ' ' + gexN(ya + h) + ' ' + (xe + wn) + ' ' + gexN(ya + h) + 'Z" fill="' + gexCor(f.i) + '" fill-opacity=".35"><title>' + gexXml(g.esq[f.i].rot + ' → ' + g.dir[f.j].rot + ': ' + f.v) + '</title></path>';
  });
  g.esq.forEach((n, i) => { nos += '<rect x="' + xe + '" y="' + gexN(L[i].y) + '" width="' + wn + '" height="' + gexN(L[i].h) + '" fill="' + gexCor(i) + '"/>' + gexTxt(xe - 8, L[i].y + L[i].h / 2 + 4, gexCorta(n.rot, 24) + ' (' + gexFmt(n.v, 0) + ')', 'small', 'end'); });
  g.dir.forEach((n, j) => { nos += '<rect x="' + xd + '" y="' + gexN(D[j].y) + '" width="' + wn + '" height="' + gexN(D[j].h) + '" fill="#546e7a"/>' + gexTxt(xd + wn + 8, D[j].y + D[j].h / 2 + 4, gexCorta(n.rot, 24) + ' (' + gexFmt(n.v, 0) + ')', 'small', 'start'); });
  s += gexTxt(xe, top - 14, g.nomeEsq, 'label', 'end', ' style="font-weight:700"') + gexTxt(xd + wn, top - 14, g.nomeDir, 'label', 'start', ' style="font-weight:700"');
  return gexMontar(g, top + alt + 40, fluxos + nos + s);
}

// Q-Q destendenciado: eixo X = valor observado, eixo Y = desvio do esperado na normal; linha em zero
function gexSvgQQD(g) {
  const lg = g.grupos.length > 1 ? gexLegenda(g.grupos.map((k) => k.rot), 78) : { s: '', h: 0 };
  const xs = [].concat.apply([], g.grupos.map((k) => k.q.map((p) => p[0]))), dm = Math.max.apply(null, [].concat.apply([], g.grupos.map((k) => k.q.map((p) => Math.abs(p[1]))))), [x0, x1] = gexLimites(xs, 0.05);
  const lim = (dm > 0 ? dm : 1) * 1.25, E = gexEixos({ xlo: x0, xhi: x1, ylo: -lim, yhi: lim, xNome: g.xNome, yNome: g.yNome, yfmt: (v) => gexFmt(v, 2), top: gexTopo(lg) + 6, H: 580 }); let s = lg.s + E.s;
  s += '<line x1="' + E.left + '" y1="' + gexN(E.y(0)) + '" x2="' + E.right + '" y2="' + gexN(E.y(0)) + '" stroke="#78909c" stroke-dasharray="6 4" stroke-width="1.6"/>';
  g.grupos.forEach((k, i) => { k.q.forEach((p) => { s += '<circle cx="' + gexN(E.x(p[0])) + '" cy="' + gexN(E.y(p[1])) + '" r="3.6" fill="' + gexCor(i) + '" fill-opacity=".6"/>'; }); });
  return gexMontar(g, 580, s + gexTxt(E.right, E.top - 6, 'Pontos ao acaso em torno de zero = próxima da normal', 'small', 'end'));
}
// caixa de legenda do SPSS: Média, Desvio padrão, N
function gexCaixaMDN(x, y, mu, sd, n, dec) {
  dec = dec == null ? 2 : dec;
  return '<rect x="' + gexN(x) + '" y="' + gexN(y) + '" width="150" height="56" rx="3" fill="#fff" fill-opacity=".9" stroke="#b0bec5"/>' +
    gexTxt(x + 8, y + 16, 'Média = ' + gexFmt(mu, dec), 'small', 'start') + gexTxt(x + 8, y + 31, 'Desvio padrão = ' + gexFmt(sd, dec), 'small', 'start') + gexTxt(x + 8, y + 46, 'N = ' + gexFmt(n, 0), 'small', 'start');
}
const gexPdfN = (v, mu, sd) => Math.exp(-0.5 * ((v - mu) / sd) * ((v - mu) / sd)) / (sd * Math.sqrt(2 * Math.PI));
function gexSvgResHist(g) {
  const lo = g.bins[0].lo, hi = g.bins[g.bins.length - 1].hi, pico = g.dp > 0 ? g.n * g.step * gexPdfN(g.media, g.media, g.dp) : 0, ymax = Math.max(pico, Math.max.apply(null, g.bins.map((b) => b.n)), 1) * 1.15;
  const E = gexEixos({ xlo: lo, xhi: hi, ylo: 0, yhi: ymax, xNome: g.xNome, yNome: g.yNome, yfmt: (v) => gexFmt(v, 0), top: 80, H: 580 }); let s = E.s;
  g.bins.forEach((b) => { const x0 = E.x(b.lo), x1 = E.x(b.hi), y = E.y(b.n); s += '<rect x="' + gexN(x0) + '" y="' + gexN(y) + '" width="' + gexN(Math.max(0, x1 - x0 - 1)) + '" height="' + gexN(E.y(0) - y) + '" fill="' + gexCor(0) + '" fill-opacity=".75"><title>' + gexFmt(b.lo, 2) + ' a ' + gexFmt(b.hi, 2) + ': ' + b.n + ' caso(s)</title></rect>'; });
  if (g.dp > 0) { const pts = []; for (let i = 0; i <= 80; i++) { const v = E.ex.lo + (E.ex.hi - E.ex.lo) * i / 80; pts.push([E.x(v), E.y(g.n * g.step * gexPdfN(v, g.media, g.dp))]); } s += '<path d="' + gexCaminho(pts) + '" fill="none" stroke="#263238" stroke-width="2"/>'; }
  s += gexCaixaMDN(E.right - 160, E.top + 8, g.media, g.dp, g.n, 3);
  return gexMontar(g, 580, s);
}
// painéis: um histograma por grupo, mesmas faixas e mesma escala vertical
function gexSvgHistPain(g) {
  const k = g.grupos.length, cols = k === 1 ? 1 : 2, rows = Math.ceil(k / cols), pw = cols === 1 ? 880 : 430, ph = cols === 1 ? 420 : 250, pitch = ph + 22, H = 76 + rows * pitch + 28;
  const edges = g.edges, xlo = edges[0], xhi = edges[edges.length - 1], pico = Math.max.apply(null, g.grupos.map((p) => Math.max(Math.max.apply(null, p.cont), p.sd > 0 ? p.n * g.step * gexPdfN(p.mu, p.mu, p.sd) : 0))), ey = gexEscala(0, Math.max(pico, 1) * 1.12, 4);
  const passo = Math.ceil(edges.length / 7); let s = '';
  g.grupos.forEach((p, gi) => {
    const px = cols === 1 ? 40 : 40 + (gi % 2) * 470, py = 70 + Math.floor(gi / cols) * pitch, L = px + 46, R = px + pw - 8, T = py + 24, B = py + ph - 36;
    const X = (v) => L + (v - xlo) / (xhi - xlo) * (R - L), Y = (v) => B - v / ey.hi * (B - T);
    s += (g.grupos.length > 1 || p.rot !== g.xNome ? gexTxt(px + 4, py + 14, gexCorta(p.rot, 40), 'label', 'start', ' style="font-weight:700"') : '');
    ey.ticks.forEach((t) => { s += '<line class="grid" x1="' + L + '" y1="' + gexN(Y(t)) + '" x2="' + R + '" y2="' + gexN(Y(t)) + '"/>' + gexTxt(L - 6, Y(t) + 4, gexFmt(t, 0), 'small', 'end'); });
    s += '<line class="axis" x1="' + L + '" y1="' + gexN(B) + '" x2="' + R + '" y2="' + gexN(B) + '"/><line class="axis" x1="' + L + '" y1="' + T + '" x2="' + L + '" y2="' + gexN(B) + '"/>';
    p.cont.forEach((c, i) => { const x0 = X(edges[i]), x1 = X(edges[i + 1]); if (c > 0) s += '<rect x="' + gexN(x0) + '" y="' + gexN(Y(c)) + '" width="' + gexN(Math.max(0, x1 - x0 - 1)) + '" height="' + gexN(B - Y(c)) + '" fill="' + gexCor(gi) + '" fill-opacity=".75"><title>' + gexFmt(edges[i], 2) + ' a ' + gexFmt(edges[i + 1], 2) + ': ' + c + ' caso(s)</title></rect>'; });
    edges.forEach((e, i) => { if (i % passo === 0) s += gexTxt(X(e), B + 15, gexFmt(e, 3), 'small', 'middle'); });
    if (p.sd > 0) { const pts = []; for (let i = 0; i <= 60; i++) { const v = xlo + (xhi - xlo) * i / 60; pts.push([X(v), Y(p.n * g.step * gexPdfN(v, p.mu, p.sd))]); } s += '<path d="' + gexCaminho(pts) + '" fill="none" stroke="#263238" stroke-width="1.8"/>'; }
    s += gexCaixaMDN(R - 156, T + 4, p.mu, p.sd, p.n);
    s += gexTxt((L + R) / 2, py + ph - 8, g.xNome, 'small', 'middle') + gexTxt(px + 10, (T + B) / 2, 'Frequência', 'small', 'middle', ' transform="rotate(-90 ' + (px + 10) + ' ' + gexN((T + B) / 2) + ')"');
  });
  return gexMontar(g, H, s);
}

function gexSvgRetaIC(g) {
  const ys = g.pts.map((p) => p.y).concat(g.faixa.map((o) => o.f - o.hp), g.faixa.map((o) => o.f + o.hp)), [x0, x1] = gexLimites(g.pts.map((p) => p.x), 0.04), [y0, y1] = gexLimites(ys, 0.04);
  const E = gexEixos({ xlo: x0, xhi: x1, ylo: y0, yhi: y1, xNome: g.xNome, yNome: g.yNome, top: 96, H: 600 }); let s = E.s;
  const poli = (lado) => { const c = g.faixa.map((o) => [E.x(o.x), E.y(o.f + lado.k * o[lado.h])]), d = g.faixa.slice().reverse().map((o) => [E.x(o.x), E.y(o.f - lado.k * o[lado.h])]); return gexCaminho(c.concat(d)) + 'Z'; };
  s += '<path d="' + poli({ h: 'hp', k: 1 }) + '" fill="' + gexCor(0) + '" fill-opacity=".10" stroke="' + gexCor(0) + '" stroke-opacity=".35" stroke-dasharray="5 4"/>';
  s += '<path d="' + poli({ h: 'hm', k: 1 }) + '" fill="' + gexCor(0) + '" fill-opacity=".28" stroke="none"/>';
  g.pts.forEach((p) => { s += '<circle cx="' + gexN(E.x(p.x)) + '" cy="' + gexN(E.y(p.y)) + '" r="3.6" fill="#546e7a" fill-opacity=".6"/>'; });
  s += '<path d="' + gexCaminho(g.faixa.map((o) => [E.x(o.x), E.y(o.f)])) + '" fill="none" stroke="' + gexCor(1) + '" stroke-width="2.4"/>';
  s += '<rect x="' + E.left + '" y="62" width="13" height="13" fill="' + gexCor(1) + '"/>' + gexTxt(E.left + 19, 73, 'Reta ajustada', 'small', 'start') +
    '<rect x="' + (E.left + 130) + '" y="62" width="13" height="13" fill="' + gexCor(0) + '" fill-opacity=".45"/>' + gexTxt(E.left + 149, 73, 'IC 95% da média', 'small', 'start') +
    '<rect x="' + (E.left + 270) + '" y="62" width="13" height="13" fill="' + gexCor(0) + '" fill-opacity=".15" stroke="' + gexCor(0) + '" stroke-opacity=".4"/>' + gexTxt(E.left + 289, 73, 'Intervalo de predição 95%', 'small', 'start');
  s += gexTxt(E.right, 73, 'R² = ' + gexFmt(g.r2, 3), 'small', 'end');
  return gexMontar(g, 600, s);
}

function gexSvgBoxNorm(g) {
  const todos = [].concat.apply([], g.grupos.map((k) => [k.lo, k.hi].concat(k.out.map((o) => o.v)))), [y0, y1] = gexLimites(todos, 0.06), H0 = 440;
  const E = gexEixos({ cats: g.grupos.map((k) => k.rot + ' (n=' + k.n + ')'), ylo: y0, yhi: y1, yNome: g.yNome, xNome: g.xNome, top: 80, H: H0 }); let s = E.s;
  const meia = Math.min(42, E.band * 0.3); let rotulos = 0;
  g.grupos.forEach((k, i) => {
    const X = E.x(i), c = gexCor(i);
    s += '<line x1="' + gexN(X) + '" y1="' + gexN(E.y(k.hi)) + '" x2="' + gexN(X) + '" y2="' + gexN(E.y(k.q3)) + '" stroke="#37474f" stroke-width="1.6"/><line x1="' + gexN(X) + '" y1="' + gexN(E.y(k.q1)) + '" x2="' + gexN(X) + '" y2="' + gexN(E.y(k.lo)) + '" stroke="#37474f" stroke-width="1.6"/>' +
      '<line x1="' + gexN(X - meia / 2) + '" y1="' + gexN(E.y(k.hi)) + '" x2="' + gexN(X + meia / 2) + '" y2="' + gexN(E.y(k.hi)) + '" stroke="#37474f" stroke-width="1.6"/><line x1="' + gexN(X - meia / 2) + '" y1="' + gexN(E.y(k.lo)) + '" x2="' + gexN(X + meia / 2) + '" y2="' + gexN(E.y(k.lo)) + '" stroke="#37474f" stroke-width="1.6"/>' +
      '<rect x="' + gexN(X - meia) + '" y="' + gexN(E.y(k.q3)) + '" width="' + gexN(2 * meia) + '" height="' + gexN(Math.max(1, E.y(k.q1) - E.y(k.q3))) + '" fill="' + c + '" fill-opacity=".45" stroke="#37474f" stroke-width="1.6"><title>' + gexXml(k.rot) + ': Q1 ' + gexFmt(k.q1, 2) + ', mediana ' + gexFmt(k.med, 2) + ', Q3 ' + gexFmt(k.q3, 2) + '</title></rect>' +
      '<line x1="' + gexN(X - meia) + '" y1="' + gexN(E.y(k.med)) + '" x2="' + gexN(X + meia) + '" y2="' + gexN(E.y(k.med)) + '" stroke="#102027" stroke-width="3"/>';
    k.out.forEach((o) => {
      s += o.ext ? gexTxt(X, E.y(o.v) + 7, '*', 'title', 'middle', ' style="fill:#d44a4a"') : '<circle cx="' + gexN(X) + '" cy="' + gexN(E.y(o.v)) + '" r="4" fill="none" stroke="#d44a4a" stroke-width="1.6"/>';
      if (rotulos < 16) { rotulos++; s += gexTxt(X + 9, E.y(o.v) + 4, 'Caso ' + o.caso, 'small', 'start', ' style="fill:#d44a4a"'); }
    });
  });
  // tabela de testes (como a saída "Testes de normalidade" do SPSS)
  const col = [96, 270, 330, 400, 470, 560, 620, 690], cab = ['Grupo', 'K-S (Lilliefors)', 'gl', 'Sig.', 'Shapiro-Wilk', 'gl', 'Sig.'], T = H0 + 18, lh = 22;
  const cx = [100, 330, 400, 470, 650, 720, 790], fp = (p) => (p == null ? '–' : p < 0.001 ? '< ,001' : gexFmt(p, 3));
  s += '<line x1="90" y1="' + (T - 14) + '" x2="900" y2="' + (T - 14) + '" stroke="#596a73"/>' + [['Grupo', 100, 'start'], ['K-S Lilliefors (D)', 330, 'end'], ['gl', 400, 'end'], ['Sig.', 470, 'end'], ['Shapiro-Wilk (W)', 650, 'end'], ['gl', 720, 'end'], ['Sig.', 790, 'end']].map((c) => gexTxt(c[1], T + 2, c[0], 'label', c[2], ' style="font-weight:700"')).join('') + '<line x1="90" y1="' + (T + 10) + '" x2="900" y2="' + (T + 10) + '" stroke="#596a73"/>';
  g.grupos.forEach((k, i) => {
    const y = T + 10 + lh * (i + 1) - 6, vermelho = (p) => (p != null && p < 0.05 ? ' style="fill:#d44a4a;font-weight:700"' : '');
    s += gexTxt(100, y, gexCorta(k.rot, 28), 'small', 'start') +
      gexTxt(330, y, k.ks ? gexFmt(k.ks.D, 3) : '–', 'small', 'end') + gexTxt(400, y, k.ks ? String(k.ks.n) : '–', 'small', 'end') + gexTxt(470, y, fp(k.ks ? k.ks.p : null), 'small', 'end', vermelho(k.ks ? k.ks.p : null)) +
      gexTxt(650, y, k.sw ? gexFmt(k.sw.W, 3) : '–', 'small', 'end') + gexTxt(720, y, k.sw ? String(k.sw.n) : '–', 'small', 'end') + gexTxt(790, y, fp(k.sw ? k.sw.p : null), 'small', 'end', vermelho(k.sw ? k.sw.p : null));
  });
  const fim = T + 10 + lh * g.grupos.length + 4;
  s += '<line x1="90" y1="' + fim + '" x2="900" y2="' + fim + '" stroke="#596a73"/>' + gexTxt(90, fim + 18, 'Sig. em vermelho (< ,05): rejeita a normalidade. Lilliefors: p aproximado (Dallal e Wilkinson).', 'small', 'start');
  return gexMontar(g, fim + 50, s);
}

export function gexDesenhar(g) {
  if (!g) return '';
  const f = { dispersao: gexSvgDispersao, matrizdisp: gexSvgMatrizDisp, bolhasmatriz: gexSvgBolhasMatriz, violino: gexSvgViolino, densidade: gexSvgDensidade, ecdf: gexSvgEcdf, qq: gexSvgQQ, pp: gexSvgPP, residuos: gexSvgResiduos, perfil: gexSvgPerfil, dendro: gexSvgDendro, cargas: gexSvgCargas, sobrevida: gexSvgSobrevida, caule: gexSvgCaule, cook: gexSvgCook, boxnorm: gexSvgBoxNorm, retaic: gexSvgRetaIC, qqd: gexSvgQQD, reshist: gexSvgResHist, histpaineis: gexSvgHistPain, controle: gexSvgControle, linhas: gexSvgLinhas, pirulito: gexSvgPirulito, cascata: gexSvgCascata, funil: gexSvgFunil, piramide: gexSvgPiramide, radar: gexSvgRadar, medidor: gexSvgMedidor, waffle: gexSvgWaffle, blocos: gexSvgBlocos, mapabv: gexSvgMapaBV, maparr: gexSvgMapaRR, treemap: gexSvgTreemap, rosa: gexSvgRosa, nuvem: gexSvgNuvem, calendario: gexSvgCalendario, sankey: gexSvgSankey }[g.tipo];
  if (!f) return '';
  try { return f(g); } catch (e) { return ''; }
}

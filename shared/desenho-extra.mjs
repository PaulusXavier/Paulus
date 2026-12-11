// Mais diagramas para o trabalho, desenhados no aparelho (sem IA, sem rede, sem cota): espinha de peixe (Ishikawa), rede/sociograma,
// matriz de pontos (priorização, risco), grade semanal (horários de grupos e oficinas), calendário do mês e 5 porquês.
// Só desenha o que a pessoa informou: nada de valor, data, horário ou vínculo inventado. Mesmo contrato de desenho-mais.mjs: layout devolve { w, h, svg, desc } ou null.
// Nomes com prefixo dsz (o build concatena módulos). Só usa tags aceitas pelo sanitizador do console (rect, line, circle, polygon, path, text, g).
import { dsnN, dsnTxt, dsnSemAcento, dsnLista, dsnQuebrar, dsnTexto, dsnCaixa, dsnTam, dsnLarg, dsnPoli, dsnSeta } from './desenho.mjs';

export const DSZ_TIPOS = {
  ishikawa: 'ishikawa', 'espinha-de-peixe': 'ishikawa', espinha: 'ishikawa', 'diagrama-de-ishikawa': 'ishikawa', 'causa-e-efeito': 'ishikawa', 'diagrama-de-causa-e-efeito': 'ishikawa',
  rede: 'rede', sociograma: 'rede', 'mapa-de-rede': 'rede', 'rede-social': 'rede', 'rede-de-relacoes': 'rede',
  pontos: 'pontos', 'matriz-de-pontos': 'pontos', 'matriz-de-priorizacao': 'pontos', priorizacao: 'pontos', 'matriz-de-risco': 'pontos', 'impacto-esforco': 'pontos', dispersao: 'pontos',
  semana: 'semana', 'grade-semanal': 'semana', 'agenda-semanal': 'semana', 'horario-semanal': 'semana', 'quadro-de-horarios': 'semana', 'rotina-semanal': 'semana',
  calendario: 'calendario', 'calendario-mensal': 'calendario', mes: 'calendario',
  porques: 'porques', '5-porques': 'porques', 'cinco-porques': 'porques', 'os-5-porques': 'porques'
};

export function dszDesenhar(tipo, spec, T) {
  return tipo === 'ishikawa' ? dszIshikawa(spec, T) : tipo === 'rede' ? dszRede(spec, T) : tipo === 'pontos' ? dszPontos(spec, T) : tipo === 'semana' ? dszSemana(spec, T) : tipo === 'calendario' ? dszCalendario(spec, T) : tipo === 'porques' ? dszPorques(spec, T) : null;
}

function dszNum(v) { if (typeof v === 'number') return isFinite(v) ? v : null; if (typeof v === 'string' && /^\s*[+-]?\d+(?:[.,]\d+)?\s*$/.test(v)) return parseFloat(v.replace(',', '.')); return null; }
function dszNorm(s) { return dsnSemAcento(String(s == null ? '' : s)).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
function dszCurto(s, fs, maxW, neg) { s = String(s); if (dsnLarg(s, fs, neg) <= maxW) return s; while (s.length > 1 && dsnLarg(s + '…', fs, neg) > maxW) s = s.slice(0, -1); return s.replace(/\s+$/, '') + '…'; }
function dszRect(x, y, w, h, fill, stroke, rx, sw, extra) { return '<rect x="' + dsnN(x) + '" y="' + dsnN(y) + '" width="' + dsnN(w) + '" height="' + dsnN(h) + '" rx="' + (rx || 0) + '" fill="' + fill + '"' + (stroke ? ' stroke="' + stroke + '" stroke-width="' + (sw || 1) + '"' : '') + (extra || '') + '/>'; }
function dszLinha(x1, y1, x2, y2, cor, w, dash, extra) { return '<line x1="' + dsnN(x1) + '" y1="' + dsnN(y1) + '" x2="' + dsnN(x2) + '" y2="' + dsnN(y2) + '" stroke="' + cor + '" stroke-width="' + w + '" stroke-linecap="round"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + (extra || '') + '/>'; }

// ---------------------------------------------------------------- espinha de peixe (Ishikawa)
// {"tipo":"ishikawa","problema":"Baixa adesão ao grupo","categorias":[{"titulo":"Método","causas":["Horário ruim","Pouca divulgação"]},{"titulo":"Pessoas","causas":["..."]}]}
function dszIshikawa(spec, T) {
  const prob = dsnTxt(spec.problema != null ? spec.problema : spec.efeito, 90);
  const bruto = Array.isArray(spec.categorias) ? spec.categorias : (Array.isArray(spec.ramos) ? spec.ramos : []);
  const cats = bruto.slice(0, 8).map(function (c) {
    if (c == null || typeof c !== 'object') c = { titulo: c };
    return { t: dsnTxt(c.titulo != null ? c.titulo : c.nome, 30), it: dsnLista(c.causas != null ? c.causas : c.itens, 6, 44) };
  }).filter(function (c) { return c.t || c.it.length; });
  cats.forEach(function (c, i) { if (!c.t) c.t = 'Categoria ' + (i + 1); });
  const total = cats.reduce(function (s, c) { return s + c.it.length; }, 0);
  if (!prob || !cats.length || total < 2) return null;
  const fs = 13, rowH = 22;
  cats.forEach(function (c) {
    c.ll = dsnQuebrar(c.t, 130, 14, true).slice(0, 2); c.lw = Math.max(96, dsnTam(c.ll, 14, true) + 22); c.lh = c.ll.length * 18 + 12;
    c.tw = c.it.reduce(function (m, x) { return Math.max(m, dsnLarg(x, fs)); }, 0); c.sw = Math.max(c.lw + 30, c.tw + 64);
  });
  const nSlot = Math.ceil(cats.length / 2), slotW = [], slotX = []; let acc = 0;
  for (let k = 0; k < nSlot; k++) { slotW[k] = Math.max.apply(null, cats.filter(function (c, i) { return Math.floor(i / 2) === k; }).map(function (c) { return c.sw; })); slotX[k] = acc; acc += slotW[k]; }
  const lado = function (par) { const l = cats.filter(function (c, i) { return i % 2 === par; }); return { n: l.length, L: l.length ? Math.max(70, Math.max.apply(null, l.map(function (c) { return c.it.length; })) * rowH + 28) : 0, lh: l.length ? Math.max.apply(null, l.map(function (c) { return c.lh; })) : 0 }; };
  const A = lado(0), B = lado(1);
  const pl = dsnQuebrar(prob, 150, 16, true), hw = Math.max(130, dsnTam(pl, 16, true) + 34), hh = Math.max(64, pl.length * 21 + 26);
  let spineY = A.L + A.lh + 10; spineY = Math.max(spineY, hh / 2 + 6);
  let H = spineY + (B.n ? B.L + B.lh + 10 : 24); H = Math.max(H, spineY + hh / 2 + 6);
  const xFim = acc + 12, W = xFim + hw, p = [];
  p.push(dsnPoli([[0, spineY], [xFim, spineY]], T.ln, 4, true));
  cats.forEach(function (c, i) {
    const k = Math.floor(i / 2), s = i % 2 === 0 ? -1 : 1, L = s < 0 ? A.L : B.L, ac = T.ac[i % T.ac.length];
    const xs = slotX[k] + slotW[k] - 10, sx = xs - 40, sy = spineY + s * L;
    p.push(dszLinha(sx, sy, xs, spineY, ac, 3));
    const lx = sx + 24 - c.lw, ly = s < 0 ? sy - c.lh : sy;
    p.push(dszRect(lx, ly, c.lw, c.lh, ac, null, 8) + dsnTexto(c.ll, lx + c.lw / 2, ly + c.lh / 2, 14, T.bg, { neg: true }));
    c.it.forEach(function (x, j) {
      const y = sy - s * (14 + j * rowH), xb = sx + 40 * Math.abs(y - sy) / L;
      p.push(dszLinha(xb - 10, y, xb, y, ac, 1.8) + dsnTexto([x], xb - 14, y, fs, T.tx, { anc: 'end' }));
    });
  });
  p.push(dszRect(xFim, spineY - hh / 2, hw, hh, T.ac[3], null, 12) + dsnTexto(pl, xFim + hw / 2, spineY, 16, T.bg, { neg: true }));
  return { w: W, h: H, svg: p.join(''), desc: 'Diagrama de causa e efeito (espinha de peixe) do problema "' + prob + '". ' + cats.map(function (c) { return c.t + (c.it.length ? ': ' + c.it.join('; ') : ''); }).join('. ') + '.' };
}

// ---------------------------------------------------------------- rede / sociograma
// {"tipo":"rede","nos":[{"id":"a","texto":"Maria","grupo":"Família"}],"ligacoes":[{"de":"a","para":"b","vinculo":"forte|comum|fraco|conflito","rotulo":"vizinha","sentido":"ida|volta|mutuo"}]}
// também aceita ligacoes [["Maria","João","forte"]] e cria os nós que faltarem a partir delas
function dszVinc(v) { const s = dszNorm(v); return /forte/.test(s) ? 'forte' : /fraco|fragil/.test(s) ? 'fraco' : /conflit/.test(s) ? 'conflito' : 'normal'; }
function dszClip(c, o, w, h) {
  const dx = o.x - c.x, dy = o.y - c.y, tx = dx ? (w / 2 + 3) / Math.abs(dx) : Infinity, ty = dy ? (h / 2 + 3) / Math.abs(dy) : Infinity, t = Math.min(tx, ty);
  return [c.x + dx * t, c.y + dy * t];
}
function dszRede(spec, T) {
  const nos = [], porId = {}, porNome = {};
  const add = function (id, texto, grupo) {
    texto = dsnTxt(texto, 40); if (!texto) return null; const kn = dszNorm(texto);
    if (id != null && porId[String(id)] != null) return porId[String(id)];
    if (porNome[kn] != null) { if (id != null) porId[String(id)] = porNome[kn]; return porNome[kn]; }
    if (nos.length >= 20) return null;
    const i = nos.length; nos.push({ i: i, texto: texto, grupo: dsnTxt(grupo, 24) }); porNome[kn] = i; if (id != null) porId[String(id)] = i; return i;
  };
  (Array.isArray(spec.nos) ? spec.nos : []).forEach(function (n, k) { if (n == null || typeof n !== 'object') n = { texto: n }; add(n.id != null ? n.id : 'n' + k, n.texto != null ? n.texto : n.nome, n.grupo); });
  const ach = function (r) { if (r == null) return null; const a = porId[String(r)]; if (a != null) return a; const b = porNome[dszNorm(r)]; return b != null ? b : add(null, r, ''); };
  const arestas = [], vistos = {};
  (Array.isArray(spec.ligacoes) ? spec.ligacoes : []).slice(0, 60).forEach(function (l) {
    const ar = Array.isArray(l), de = ach(ar ? l[0] : l && l.de), pa = ach(ar ? l[1] : l && l.para);
    if (de == null || pa == null || de === pa) return;
    const v = dszVinc(ar ? l[2] : l && l.vinculo), rot = dsnTxt(ar ? l[3] : l && l.rotulo, 24), sd = dszNorm(ar ? l[4] : l && l.sentido);
    const sentido = /mutuo|dupla|ambos|dois/.test(sd) ? 'mutuo' : /volta/.test(sd) ? 'volta' : /ida|^de$|seta/.test(sd) ? 'ida' : '';
    const chave = Math.min(de, pa) + '>' + Math.max(de, pa); if (vistos[chave]) return; vistos[chave] = 1;
    arestas.push({ a: de, b: pa, v: v, rot: rot, sent: sentido });
  });
  if (nos.length < 3 || arestas.length < 2) return null;
  const n = nos.length, fs = 14;
  nos.forEach(function (o) { o.l = dsnQuebrar(o.texto, 120, fs, true).slice(0, 3); o.w = Math.max(70, dsnTam(o.l, fs, true) + 26); o.h = Math.max(40, o.l.length * 18.2 + 16); });
  // ordem na circunferência: grupos juntos; depois trocas que encurtam as ligações
  const grupos = []; nos.forEach(function (o) { if (o.grupo && grupos.indexOf(o.grupo) < 0) grupos.push(o.grupo); });
  let ordem = nos.slice().sort(function (p, q) { return (p.grupo ? grupos.indexOf(p.grupo) + 1 : 99) - (q.grupo ? grupos.indexOf(q.grupo) + 1 : 99) || p.i - q.i; }).map(function (o) { return o.i; });
  const custo = function (ord) { const pos = {}; ord.forEach(function (id, k) { pos[id] = k; }); let c = 0; arestas.forEach(function (e) { const d = Math.abs(pos[e.a] - pos[e.b]); c += Math.min(d, n - d); }); return c; };
  let melhor = custo(ordem);
  for (let pass = 0; pass < 6; pass++) {
    let mudou = false;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const t = ordem.slice(); t[i] = ordem[j]; t[j] = ordem[i]; const c = custo(t); if (c < melhor) { ordem = t; melhor = c; mudou = true; } }
    if (!mudou) break;
  }
  const soma = nos.reduce(function (s, o) { return s + o.w + 24; }, 0), mw = Math.max.apply(null, nos.map(function (o) { return o.w; })), mh = Math.max.apply(null, nos.map(function (o) { return o.h; }));
  const rx = Math.max(180, soma / (2 * Math.PI) * 1.15), ry = Math.max(135, rx * 0.78);
  const legItens = [], estilos = { forte: [T.ac[1], 6, ''], normal: [T.ln, 2.5, ''], fraco: [T.ln, 2.5, '8 7'], conflito: [T.ac[3], 3, '3 6'] }, nomesV = { forte: 'vínculo forte', normal: 'vínculo comum', fraco: 'vínculo frágil', conflito: 'conflito' };
  ['forte', 'normal', 'fraco', 'conflito'].forEach(function (v) { if (arestas.some(function (e) { return e.v === v; })) legItens.push({ w: 56 + dsnLarg(nomesV[v], 13) + 22, v: v }); });
  grupos.forEach(function (g, gi) { legItens.push({ w: 22 + dsnLarg(g, 13) + 22, g: g, gi: gi }); });
  const W = Math.max(2 * rx + mw + 40, 360), cx = W / 2;
  const lin = []; let linha = [], lw = 0; legItens.forEach(function (it) { if (linha.length && lw + it.w > W - 30) { lin.push(linha); linha = []; lw = 0; } linha.push(it); lw += it.w; }); if (linha.length) lin.push(linha);
  const hLeg = lin.length ? lin.length * 26 + 14 : 0, areaH = 2 * ry + mh + 30, H = areaH + hLeg, cy = areaH / 2, p = [];
  ordem.forEach(function (id, k) { const a = -Math.PI / 2 + 2 * Math.PI * k / n; nos[id].x = cx + rx * Math.cos(a); nos[id].y = cy + ry * Math.sin(a); });
  const rotulos = [];
  arestas.forEach(function (e) {
    const A = nos[e.a], B = nos[e.b], e0 = estilos[e.v], p1 = dszClip(A, B, A.w, A.h), p2 = dszClip(B, A, B.w, B.h);
    p.push(dszLinha(p1[0], p1[1], p2[0], p2[1], e0[0], e0[1], e0[2]));
    const ux = p2[0] - p1[0], uy = p2[1] - p1[1], seta = (e.sent === 'ida' || e.sent === 'mutuo'), volta = (e.sent === 'volta' || e.sent === 'mutuo');
    if (seta) p.push(dsnSeta(p2[0], p2[1], ux, uy, e0[0], 12));
    if (volta) p.push(dsnSeta(p1[0], p1[1], -ux, -uy, e0[0], 12));
    rotulos.push({ e: e, x: (p1[0] + p2[0]) / 2, y: (p1[1] + p2[1]) / 2 });
  });
  rotulos.forEach(function (r) {
    if (r.e.rot) { const w = dsnLarg(r.e.rot, 12, true) + 14; p.push(dszRect(r.x - w / 2, r.y - 10, w, 20, T.bg, T.ln, 10) + dsnTexto([r.e.rot], r.x, r.y, 12, T.tx, { neg: true })); }
    else if (r.e.v === 'conflito') p.push('<circle cx="' + dsnN(r.x) + '" cy="' + dsnN(r.y) + '" r="10" fill="' + T.bg + '" stroke="' + T.ac[3] + '" stroke-width="2.5"/><path d="M' + dsnN(r.x - 4.5) + ' ' + dsnN(r.y - 4.5) + 'l9 9M' + dsnN(r.x + 4.5) + ' ' + dsnN(r.y - 4.5) + 'l-9 9" stroke="' + T.ac[3] + '" stroke-width="2.5" stroke-linecap="round"/>');
  });
  nos.forEach(function (o) {
    const gi = o.grupo ? grupos.indexOf(o.grupo) : -1, ci = gi < 0 ? 0 : gi % T.ac.length;
    p.push(dsnCaixa(o.x, o.y, o.w, o.h, T.cl[ci], T.ac[ci], 12, 2) + dsnTexto(o.l, o.x, o.y, fs, T.tx, { neg: true }));
  });
  lin.forEach(function (l, r) {
    const tot = l.reduce(function (s, it) { return s + it.w; }, 0); let x = (W - tot) / 2; const y = areaH + 14 + r * 26;
    l.forEach(function (it) {
      if (it.v) { const e0 = estilos[it.v]; p.push(dszLinha(x, y, x + 36, y, e0[0], e0[1], e0[2]) + dsnTexto([nomesV[it.v]], x + 44, y, 13, T.mudo, { anc: 'start' })); }
      else { const ci = it.gi % T.ac.length; p.push(dszRect(x, y - 8, 16, 16, T.cl[ci], T.ac[ci], 4, 2) + dsnTexto([it.g], x + 24, y, 13, T.mudo, { anc: 'start' })); }
      x += it.w;
    });
  });
  const nm = function (i) { return nos[i].texto; };
  return { w: W, h: H, svg: p.join(''), desc: 'Rede com ' + n + ' pessoas ou serviços e ' + arestas.length + ' ligações: ' + arestas.map(function (e) { return (e.sent === 'volta' ? nm(e.b) + ' → ' + nm(e.a) : e.sent === 'ida' ? nm(e.a) + ' → ' + nm(e.b) : nm(e.a) + ' – ' + nm(e.b)) + ' (' + nomesV[e.v] + (e.rot ? ', ' + e.rot : '') + ')'; }).join('; ') + '.' };
}

// ---------------------------------------------------------------- matriz de pontos (priorização, risco): cada item entra na posição que a equipe informou
// {"tipo":"pontos","eixox":"Esforço","eixoy":"Impacto","min":1,"max":5,"quadrantes":["Planejar","Fazer já","Evitar","Aproveitar"],"itens":[{"texto":"Grupo de mães","x":2,"y":5}]}
// quadrantes (opcional): superior esquerdo, superior direito, inferior esquerdo, inferior direito
function dszPontos(spec, T) {
  let mn = dszNum(spec.min), mx = dszNum(spec.max); if (mn == null) mn = 1; if (mx == null) mx = 5; if (!(mx > mn)) { mn = 1; mx = 5; }
  const it = (Array.isArray(spec.itens) ? spec.itens : []).slice(0, 20).map(function (x) {
    if (x == null || typeof x !== 'object') return null;
    const px = dszNum(x.x), py = dszNum(x.y), t = dsnTxt(x.texto != null ? x.texto : x.titulo, 70);
    return t && px != null && py != null && px >= mn && px <= mx && py >= mn && py <= mx ? { t: t, x: px, y: py } : null;
  }).filter(Boolean);
  if (it.length < 2) return null;
  const ex = dsnTxt(spec.eixox, 30) || 'Eixo horizontal', ey = dsnTxt(spec.eixoy, 30) || 'Eixo vertical';
  const q = (Array.isArray(spec.quadrantes) ? spec.quadrantes : []).slice(0, 4).map(function (s) { return dsnTxt(s && typeof s === 'object' ? s.titulo : s, 26); });
  const P = 420, X0 = 52, Y0 = 8, pad = 26, r = 13, p = [], mid = (mn + mx) / 2;
  const qc = [T.cl[0], T.cl[2], T.cl[3], T.cl[1]];
  [[0, 0], [P / 2, 0], [0, P / 2], [P / 2, P / 2]].forEach(function (o, k) { p.push(dszRect(X0 + o[0], Y0 + o[1], P / 2, P / 2, qc[k], T.ln, 0, 1)); });
  q.forEach(function (s, k) { if (s) p.push(dsnTexto([s], X0 + (k % 2) * P / 2 + 10, Y0 + Math.floor(k / 2) * P / 2 + 16, 12, T.mudo, { anc: 'start', neg: true })); });
  it.forEach(function (o) { o.px = X0 + pad + (o.x - mn) / (mx - mn) * (P - 2 * pad); o.py = Y0 + P - pad - (o.y - mn) / (mx - mn) * (P - 2 * pad); });
  for (let k = 0; k < 40; k++) for (let i = 0; i < it.length; i++) for (let j = i + 1; j < it.length; j++) {
    const a = it[i], b = it[j]; let dx = b.px - a.px, dy = b.py - a.py, d = Math.hypot(dx, dy);
    if (d < 2 * r + 3) { if (d < 0.01) { dx = 1; dy = 0.4 * (j - i); d = Math.hypot(dx, dy); } const f = (2 * r + 3 - d) / 2 / d; a.px -= dx * f; a.py -= dy * f; b.px += dx * f; b.py += dy * f; }
  }
  it.forEach(function (o) { o.px = Math.min(X0 + P - r - 2, Math.max(X0 + r + 2, o.px)); o.py = Math.min(Y0 + P - r - 2, Math.max(Y0 + r + 2, o.py)); });
  it.forEach(function (o, i) { const ac = T.ac[i % T.ac.length]; p.push('<circle cx="' + dsnN(o.px) + '" cy="' + dsnN(o.py) + '" r="' + r + '" fill="' + ac + '" stroke="' + T.bg + '" stroke-width="2"/>' + dsnTexto([String(i + 1)], o.px, o.py, 13, T.bg, { neg: true })); });
  p.push(dsnTexto([ex + '  →'], X0 + P / 2, Y0 + P + 24, 14, T.tx, { neg: true }));
  p.push('<g transform="rotate(-90 14 ' + dsnN(Y0 + P / 2) + ')">' + dsnTexto([ey + '  →'], 14, Y0 + P / 2, 14, T.tx, { neg: true }) + '</g>');
  [[mn, X0 + pad, Y0 + P + 12, 'middle'], [mx, X0 + P - pad, Y0 + P + 12, 'middle']].forEach(function (t) { p.push(dsnTexto([String(t[0])], t[1], t[2], 11, T.mudo)); });
  [[mn, Y0 + P - pad], [mx, Y0 + pad]].forEach(function (t) { p.push(dsnTexto([String(t[0])], X0 - 10, t[1], 11, T.mudo, { anc: 'end' })); });
  const LX = X0 + P + 30, LW = 250; let y = Y0 + 12;
  it.forEach(function (o, i) {
    const ac = T.ac[i % T.ac.length], ls = dsnQuebrar(o.t, LW - 34, 14, false).slice(0, 3), h = Math.max(26, ls.length * 18 + 6);
    p.push('<circle cx="' + (LX + 11) + '" cy="' + dsnN(y + 11) + '" r="11" fill="' + ac + '"/>' + dsnTexto([String(i + 1)], LX + 11, y + 11, 12, T.bg, { neg: true }) + dsnTexto(ls, LX + 30, y + 11 + (ls.length - 1) * 9, 14, T.tx, { anc: 'start' }));
    y += h + 8;
  });
  const W = LX + LW, H = Math.max(Y0 + P + 36, y + 4);
  return { w: W, h: H, svg: p.join(''), desc: 'Matriz de pontos, ' + ex + ' (horizontal) por ' + ey + ' (vertical), de ' + dsnN(mn) + ' a ' + dsnN(mx) + ': ' + it.map(function (o, i) { return (i + 1) + ' ' + o.t + ' (' + dsnN(o.x) + ', ' + dsnN(o.y) + ')'; }).join('; ') + '.' };
}

// ---------------------------------------------------------------- grade semanal (horários de grupos, oficinas, plantões)
// {"tipo":"semana","dias":["Seg","Ter","Qua","Qui","Sex"],"atividades":[{"dia":"Seg","inicio":"08:00","fim":"10:00","texto":"Acolhimento","local":"Sala 1"}]}
function dszHora(v) {
  if (typeof v === 'number') return isFinite(v) && v >= 0 && v <= 24 ? Math.round(v * 60) : null;
  const m = /^\s*(\d{1,2})\s*(?:(?:h|hs|hr|hrs|:)\s*(\d{2})?)?\s*(?:h|hs)?\s*$/i.exec(String(v == null ? '' : v)); if (!m) return null;
  const h = +m[1], mi = m[2] ? +m[2] : 0; return h <= 24 && mi < 60 && !(h === 24 && mi) ? h * 60 + mi : null;
}
function dszFmtHora(m) { const h = Math.floor(m / 60), mi = m % 60; return (h < 10 ? '0' : '') + h + ':' + (mi < 10 ? '0' : '') + mi; }
const DSZ_DIAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex'];
function dszSemana(spec, T) {
  let dias = dsnLista(spec.dias, 7, 12); if (dias.length < 2) dias = DSZ_DIAS.slice();
  const dn = dias.map(function (d) { return dszNorm(d).slice(0, 3); });
  const ats = []; (Array.isArray(spec.atividades) ? spec.atividades : []).slice(0, 40).forEach(function (a, k) {
    if (a == null || typeof a !== 'object') return;
    const i0 = dszHora(a.inicio), f0 = dszHora(a.fim), t = dsnTxt(a.texto != null ? a.texto : a.titulo, 60); if (!t || i0 == null || f0 == null || f0 <= i0) return;
    (Array.isArray(a.dia) ? a.dia : [a.dia]).slice(0, 7).forEach(function (d) { const c = dn.indexOf(dszNorm(d).slice(0, 3)); if (c >= 0) ats.push({ c: c, i: i0, f: f0, t: t, loc: dsnTxt(a.local, 30), k: k }); });
  });
  if (!ats.length) return null;
  const h0 = Math.floor(Math.min.apply(null, ats.map(function (a) { return a.i; })) / 60) * 60, h1 = Math.ceil(Math.max.apply(null, ats.map(function (a) { return a.f; })) / 60) * 60;
  if (h1 - h0 > 16 * 60) return null;
  const TW = 52, CB = dias.length <= 5 ? 140 : 118, HH = 38, PH = 48, p = [];
  const porDia = dias.map(function (d, c) {
    const l = ats.filter(function (a) { return a.c === c; }).sort(function (a, b) { return a.i - b.i || a.f - b.f; }), fim = [];
    l.forEach(function (a) { let k = 0; while (fim[k] != null && fim[k] > a.i) k++; a.lane = k; fim[k] = a.f; });
    l.forEach(function (a) { a.lanes = l.filter(function (b) { return b.i < a.f && b.f > a.i; }).reduce(function (m, b) { return Math.max(m, b.lane + 1); }, a.lane + 1); });
    return l;
  });
  const CW = porDia.map(function (l) { return Math.max(CB, l.reduce(function (m, a) { return Math.max(m, a.lanes); }, 1) * 112 + 8); }), CX = []; let acc = TW; CW.forEach(function (w, c) { CX[c] = acc; acc += w; });
  const W = acc, H = HH + (h1 - h0) / 60 * PH + 4;
  p.push(dszRect(TW, 0, W - TW, HH, T.ac[0], null, 0));
  dias.forEach(function (d, c) { p.push(dsnTexto([dszCurto(d, 15, CW[c] - 10, true)], CX[c] + CW[c] / 2, HH / 2, 15, T.bg, { neg: true })); });
  for (let m = h0; m <= h1; m += 60) { const y = HH + (m - h0) / 60 * PH; p.push(dszLinha(TW, y, W, y, T.ln, 1, '', ' stroke-opacity="0.35"') + (m < h1 ? dsnTexto([dszFmtHora(m).replace(':00', 'h')], TW - 8, y + 9, 12, T.mudo, { anc: 'end' }) : '')); }
  for (let c = 0; c <= dias.length; c++) { const x = c < dias.length ? CX[c] : W; p.push(dszLinha(x, HH, x, H - 4, T.ln, 1, '', ' stroke-opacity="0.35"')); }
  porDia.forEach(function (l, c) {
    l.forEach(function (a) {
      const bw = (CW[c] - 8) / a.lanes, x = CX[c] + 4 + a.lane * bw, y = HH + (a.i - h0) / 60 * PH + 2, h = (a.f - a.i) / 60 * PH - 4, ac = T.ac[a.k % T.ac.length];
      p.push(dszRect(x, y, bw - 3, h, T.cl[a.k % T.cl.length], ac, 6, 2));
      const linhas = [], max = Math.max(1, Math.floor((h - 8) / 14));
      if (h >= 40) linhas.push([dszCurto(dszFmtHora(a.i) + '–' + dszFmtHora(a.f), 11, bw - 14, false), 11, T.mudo, false]);
      dsnQuebrar(a.t, bw - 14, 12, true).forEach(function (s) { linhas.push([s, 12, T.tx, true]); });
      if (a.loc) dsnQuebrar(a.loc, bw - 14, 11).forEach(function (s) { linhas.push([s, 11, T.mudo, false]); });
      const vis = linhas.slice(0, max); if (linhas.length > max && vis.length) { const u = vis[vis.length - 1]; vis[vis.length - 1] = [dszCurto(u[0].replace(/…$/, '') + '…', u[1], bw - 14, u[3]), u[1], u[2], u[3]]; }
      vis.forEach(function (s, j) { p.push(dsnTexto([s[0]], x + 7, y + 12 + j * 14, s[1], s[2], { anc: 'start', neg: s[3] })); });
    });
  });
  const por = dias.map(function (d, c) { const l = ats.filter(function (a) { return a.c === c; }).sort(function (a, b) { return a.i - b.i; }); return l.length ? d + ': ' + l.map(function (a) { return dszFmtHora(a.i) + ' a ' + dszFmtHora(a.f) + ' ' + a.t + (a.loc ? ' (' + a.loc + ')' : ''); }).join('; ') : null; }).filter(Boolean);
  return { w: W, h: H, svg: p.join(''), desc: 'Grade semanal com ' + ats.length + ' atividades. ' + por.join('. ') + '.' };
}

// ---------------------------------------------------------------- calendário do mês, com as datas que a pessoa marcou
// {"tipo":"calendario","ano":2026,"mes":12,"semana":"domingo|segunda","marcacoes":[{"dia":10,"texto":"Visita família Silva","tipo":"visita"},{"dia":14,"ate":18,"texto":"Mutirão"}]}
// "dia" também aceita "2026-12-10", "10/12" e "10/12/2026"
const DSZ_MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
function dszMes(v) {
  const n = dszNum(v); if (n != null) return n >= 1 && n <= 12 && n === Math.floor(n) ? n : null;
  const s = dszNorm(v).slice(0, 3); for (let i = 0; i < 12; i++) if (dszNorm(DSZ_MESES[i]).slice(0, 3) === s && s) return i + 1; return null;
}
function dszDiaDe(v, mes, ano) {
  const n = dszNum(v); if (n != null) return n === Math.floor(n) ? n : null;
  let m = /^\s*(\d{4})-(\d{1,2})-(\d{1,2})\s*$/.exec(String(v)); if (m) return +m[1] === ano && +m[2] === mes ? +m[3] : null;
  m = /^\s*(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\s*$/.exec(String(v)); if (m) return +m[2] === mes && (!m[3] || +m[3] === ano) ? +m[1] : null;
  return null;
}
function dszCalendario(spec, T) {
  const mes = dszMes(spec.mes); let ano = dszNum(spec.ano); if (ano == null) ano = new Date().getFullYear();
  if (mes == null || ano < 1900 || ano > 2200) return null;
  const nd = new Date(Date.UTC(ano, mes, 0)).getUTCDate(), seg = /seg/.test(dszNorm(spec.semana)), off = (new Date(Date.UTC(ano, mes - 1, 1)).getUTCDay() + (seg ? 6 : 0)) % 7;
  const tipos = [], mar = [];
  (Array.isArray(spec.marcacoes) ? spec.marcacoes : []).slice(0, 60).forEach(function (x) {
    if (x == null || typeof x !== 'object') return;
    const d1 = dszDiaDe(x.dia != null ? x.dia : x.data, mes, ano), d2raw = x.ate != null ? dszDiaDe(x.ate, mes, ano) : d1, t = dsnTxt(x.texto != null ? x.texto : x.titulo, 60);
    if (d1 == null || d2raw == null || !t || d1 < 1 || d1 > nd || d2raw < d1 || d2raw > nd) return;
    const tp = dsnTxt(x.tipo, 20); if (tp && tipos.indexOf(tp) < 0 && tipos.length < 6) tipos.push(tp);
    mar.push({ d1: d1, d2: d2raw, t: t, tp: tp, ci: tp && tipos.indexOf(tp) >= 0 ? tipos.indexOf(tp) : 0 });
  });
  if (!mar.length) return null;
  const CW = 118, CH = 92, HT = 40, HD = 26, nSem = Math.ceil((off + nd) / 7), p = [], W = CW * 7, dsem = seg ? ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'] : ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const mt = DSZ_MESES[mes - 1].charAt(0).toUpperCase() + DSZ_MESES[mes - 1].slice(1) + ' de ' + ano;
  p.push(dsnTexto([mt], 4, HT / 2, 22, T.tx, { anc: 'start', neg: true }));
  dsem.forEach(function (d, c) { p.push(dszRect(c * CW, HT, CW, HD, T.ac[0], null, 0) + dsnTexto([d], c * CW + CW / 2, HT + HD / 2, 13, T.bg, { neg: true })); });
  const y0 = HT + HD;
  for (let d = 1; d <= nd; d++) {
    const k = off + d - 1, c = k % 7, r = Math.floor(k / 7), x = c * CW, y = y0 + r * CH, fim = seg ? c >= 5 : (c === 0 || c === 6);
    p.push(dszRect(x, y, CW, CH, fim ? T.cl[0] : T.bg, T.ln, 0, 1) + dsnTexto([String(d)], x + 7, y + 13, 13, T.mudo, { anc: 'start', neg: true }));
    const dm = mar.filter(function (m) { return d >= m.d1 && d <= m.d2; });
    dm.slice(0, 3).forEach(function (m, j) {
      const ac = T.ac[m.ci % T.ac.length], ult = j === 2 && dm.length > 3, txt = ult ? '+' + (dm.length - 2) + ' marcações' : m.t;
      p.push(dszRect(x + 4, y + 24 + j * 20, CW - 8, 17, ult ? T.cl[0] : ac, ult ? ac : null, 4, 1) + dsnTexto([dszCurto(txt, 11, CW - 18, true)], x + 9, y + 24 + j * 20 + 8.5, 11, ult ? T.tx : T.bg, { anc: 'start', neg: true }));
    });
  }
  let y = y0 + nSem * CH + 16;
  if (tipos.length) {
    let x = 0; tipos.forEach(function (t, i) { const w = 30 + dsnLarg(t, 13) + 8; p.push(dszRect(x, y - 7, 16, 14, T.ac[i % T.ac.length], null, 3) + dsnTexto([t], x + 22, y, 13, T.mudo, { anc: 'start' })); x += w + 14; });
    y += 28;
  }
  const lista = mar.slice().sort(function (a, b) { return a.d1 - b.d1; }).map(function (m) { const dd = function (n) { return (n < 10 ? '0' : '') + n + '/' + (mes < 10 ? '0' : '') + mes; }; return (m.d2 > m.d1 ? dd(m.d1) + ' a ' + dd(m.d2) : dd(m.d1)) + '  ' + m.t + (m.tp ? ' (' + m.tp + ')' : ''); });
  const col = lista.length > 12 ? 2 : 1, porCol = Math.ceil(lista.length / col), cw2 = W / col - 10;
  lista.forEach(function (s, i) { const c = Math.floor(i / porCol), r = i % porCol; p.push(dsnTexto([dszCurto(s, 13, cw2, false)], c * (W / col) + 4, y + r * 20, 13, T.tx, { anc: 'start' })); });
  y += porCol * 20 + 4;
  return { w: W, h: y, svg: p.join(''), desc: 'Calendário de ' + mt + ' com ' + mar.length + ' marcações: ' + lista.map(function (s) { return s.replace(/\s{2,}/, ' – '); }).join('; ') + '.' };
}

// ---------------------------------------------------------------- 5 porquês (cadeia de "por quê?" até uma causa provável)
// {"tipo":"porques","problema":"Famílias faltam ao grupo","respostas":["Não têm dinheiro do transporte","O benefício atrasou","..."]}
function dszPorques(spec, T) {
  const prob = dsnTxt(spec.problema, 100), rs = dsnLista(spec.respostas != null ? spec.respostas : spec.porques, 7, 110);
  if (!prob || rs.length < 2) return null;
  const fs = 15, BW = 460, p = []; let y = 0;
  const caixa = function (txt, fill, stroke, cor, neg, rot) {
    const l = dsnQuebrar(txt, BW - 40, fs, neg), h = l.length * 19.5 + 24;
    p.push(dsnCaixa(BW / 2, y + h / 2, BW, h, fill, stroke, 12, 2.5) + (rot ? dsnTexto([rot], 14, y + 13, 11, cor, { anc: 'start', neg: true }) : '') + dsnTexto(l, BW / 2, y + h / 2 + (rot ? 5 : 0), fs, cor, { neg: neg }));
    y += h;
  };
  caixa(prob, T.ac[3], T.ac[3], T.bg, true, '');
  rs.forEach(function (r, i) {
    const ult = i === rs.length - 1, y1 = y, y2 = y + 46, ac = ult ? T.ac[1] : T.ac[0];
    p.push(dszLinha(BW / 2, y1, BW / 2, y2 - 1, T.ln, 2.5) + dsnSeta(BW / 2, y2, 0, 1, T.ln, 11));
    p.push(dszRect(BW / 2 - 46, y1 + 12, 92, 22, T.bg, T.ln, 11, 1.5) + dsnTexto(['Por quê? ' + (i + 1)], BW / 2, y1 + 23, 12, T.tx, { neg: true }));
    y = y2; caixa(r, ult ? T.cl[1] : T.cl[0], ac, T.tx, ult, ult ? 'CAUSA PROVÁVEL' : '');
  });
  return { w: BW, h: y, svg: p.join(''), desc: 'Cinco porquês (cadeia de causas) do problema "' + prob + '": ' + rs.map(function (r, i) { return (i + 1) + ') ' + r; }).join(' ') + ' A última resposta é a causa provável, a confirmar com a equipe e a família.' };
}

// ---------------------------------------------------------------- pedidos em frase
function dszPartes(corpo) { return String(corpo || '').split(/\n|;/).map(function (l) { return l.replace(/^\s*(?:[-*•+]|\d+[.)])\s+/, '').trim(); }).filter(Boolean); }
function dszSecoes(corpo) {
  const sec = []; let cur = null;
  String(corpo || '').split('\n').forEach(function (l) {
    const m = /^\s*(?![-*•+]\s)([^:\n]{1,40}):\s*(.*)$/.exec(l);
    if (m) { cur = { t: dsnTxt(m[1], 40), it: [] }; sec.push(cur); if (m[2].trim()) cur.it = (m[2].indexOf(';') >= 0 ? m[2].split(';') : m[2].split(',')).map(function (x) { return dsnTxt(x, 44); }).filter(Boolean); return; }
    const b = l.replace(/^\s*(?:[-*•+]|\d+[.)])\s+/, '').trim(); if (b && cur) cur.it.push(dsnTxt(b, 44));
  });
  return sec.filter(function (s) { return s.it.length; }).slice(0, 9);
}
function dszTituloDe(head, m) { return dsnTxt(head.slice(m.index + m[0].length).replace(/^\s*(?:sobre|de|do|da|dos|das|para|com|em|no|na)\s+/i, ''), 80) || undefined; }
export function dszLerPedido(hs, head, corpo) {
  let m;
  if ((m = /\b(espinha de peixe|ishikawa|diagrama de causa e efeito)\b/.exec(hs))) {
    const sec = dszSecoes(corpo), pr = sec.filter(function (s) { return /^(problema|efeito)/.test(dszNorm(s.t)); })[0], prob = pr ? pr.it[0] : dszTituloDe(head, m);
    const cats = sec.filter(function (s) { return s !== pr; }).map(function (s) { return { titulo: s.t, causas: s.it }; });
    return prob && cats.length ? { tipo: 'ishikawa', problema: prob, categorias: cats } : null;
  }
  if ((m = /\b(sociograma|mapa de rede|rede de relacoes|rede social)\b/.exec(hs))) {
    const lig = [];
    dszPartes(corpo).forEach(function (l) {
      const k = /^(.+?)\s+(<->|<-|->|→|–|—|-)\s+(.+?)\s*(?:\(([^)]*)\))?\s*$/.exec(l); if (!k) return;
      const dentro = k[4] || '', v = /^(forte|comum|normal|fraco|fragil|frágil|conflito|conflituoso)\b\s*[:,-]?\s*(.*)$/i.exec(dentro);
      let de = dsnTxt(k[1], 40), pa = dsnTxt(k[3], 40), sent = k[2] === '->' || k[2] === '→' ? 'ida' : k[2] === '<->' ? 'mutuo' : '';
      if (k[2] === '<-') { const t = de; de = pa; pa = t; sent = 'ida'; }
      lig.push({ de: de, para: pa, vinculo: v ? v[1] : 'normal', rotulo: v ? v[2] : dentro, sentido: sent });
    });
    return lig.length >= 2 ? { tipo: 'rede', titulo: dszTituloDe(head, m), ligacoes: lig.slice(0, 60) } : null;
  }
  if ((m = /\b(matriz de (?:priorizacao|risco)|grafico de priorizacao|impacto (?:x|e|vs|versus) (?:esforco|urgencia|custo))\b/.exec(hs))) {
    const risco = /risco/.test(m[1]), ou = /(esforco|urgencia|custo)/.exec(m[1]), ex = risco ? 'Probabilidade' : ou ? ou[1].charAt(0).toUpperCase() + ou[1].slice(1).replace('esforco', 'esforço').replace('Esforco', 'Esforço') : 'Esforço';
    const itens = dszPartes(corpo).map(function (x) {
      const k = /^(.*?)[\s:–-]+(\d+(?:[.,]\d+)?)\s*[ ,x/·-]+\s*(\d+(?:[.,]\d+)?)\s*$/.exec(x); return k ? { texto: dsnTxt(k[1], 70), x: parseFloat(k[2].replace(',', '.')), y: parseFloat(k[3].replace(',', '.')) } : null;
    }).filter(function (x) { return x && x.texto; });
    return itens.length >= 2 ? { tipo: 'pontos', titulo: dszTituloDe(head, m), eixox: ex, eixoy: 'Impacto', itens: itens.slice(0, 20) } : null;
  }
  if ((m = /\b(grade semanal|agenda semanal|horario semanal|rotina semanal|programacao semanal|quadro de horarios)\b/.exec(hs))) {
    const ats = [];
    dszPartes(corpo).forEach(function (l) {
      const k = /^([A-Za-zÀ-ÿ]+)(?:-feira)?\s+(\d{1,2}(?:\s*(?:h|:)\s*\d{0,2})?\s*h?)\s*(?:-|–|—|às|as|a|até)\s*(\d{1,2}(?:\s*(?:h|:)\s*\d{0,2})?\s*h?)\s*[-–—:]?\s*(.+?)\s*(?:\(([^)]*)\))?\s*$/i.exec(l); if (!k) return;
      ats.push({ dia: k[1], inicio: k[2].replace(/\s+/g, '').replace(/h$/i, '').replace(/[h:]$/i, ''), fim: k[3].replace(/\s+/g, '').replace(/h$/i, '').replace(/[h:]$/i, ''), texto: dsnTxt(k[4], 60), local: k[5] ? dsnTxt(k[5], 30) : undefined });
    });
    return ats.length >= 1 ? { tipo: 'semana', titulo: dszTituloDe(head, m), atividades: ats.slice(0, 40) } : null;
  }
  if ((m = /\bcalendario\b/.exec(hs))) {
    let mes = null; for (let i = 0; i < 12 && mes == null; i++) if (new RegExp('\\b' + dszNorm(DSZ_MESES[i]) + '\\b').test(hs)) mes = i + 1;
    const mm = /\b(\d{1,2})\s*\/\s*(\d{4})\b/.exec(hs), aa = /\b(20\d\d|19\d\d)\b/.exec(hs); if (mes == null && mm) mes = +mm[1];
    if (mes == null) return null;
    const mar = [];
    dszPartes(corpo).forEach(function (l) {
      let k = /^(\d{1,2})\s*(?:a|até|ate)\s*(\d{1,2})\s*[-–—:]\s*(.+?)\s*(?:\(([^)]*)\))?\s*$/i.exec(l);
      if (k) { mar.push({ dia: +k[1], ate: +k[2], texto: dsnTxt(k[3], 60), tipo: k[4] || undefined }); return; }
      k = /^(\d{1,2})\s*[-–—:]\s*(.+?)\s*(?:\(([^)]*)\))?\s*$/.exec(l); if (k) mar.push({ dia: +k[1], texto: dsnTxt(k[2], 60), tipo: k[3] || undefined });
    });
    return mar.length ? { tipo: 'calendario', mes: mes, ano: mm ? +mm[2] : aa ? +aa[1] : new Date().getFullYear(), marcacoes: mar.slice(0, 60) } : null;
  }
  if ((m = /\b(?:5|cinco)\s+porques?\b|\bporques\b/.exec(hs))) {
    const it = dszPartes(corpo).map(function (x) { return dsnTxt(x.replace(/^(?:problema)\s*[:-]\s*/i, ''), 110); }).filter(Boolean);
    return it.length >= 3 ? { tipo: 'porques', problema: it[0], respostas: it.slice(1, 8) } : null;
  }
  return null;
}

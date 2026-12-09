// Diagramas do trabalho no CRAS, desenhados no aparelho (sem IA, sem rede): árvore de problemas, linha da vida, roda da vida (radar) e matriz GUT.
// Também lê pedidos em frase para eles e para o ecomapa ("faça um ecomapa da família Silva: Escola - forte; UBS - fraco").
// Só desenha o que a pessoa informou: nada de valor, data ou vínculo inventado. Mesmo contrato de desenho-mais.mjs: layout devolve { w, h, svg, desc } ou null.
// Nomes com prefixo dsw (o build concatena módulos). Só usa tags aceitas pelo sanitizador do console.
import { dsnN, dsnTxt, dsnSemAcento, dsnLista, dsnQuebrar, dsnTexto, dsnCaixa, dsnTam, dsnPoli, dsnItens } from './desenho.mjs';

export const DSW_TIPOS = { 'arvore-problemas': 'arvore-problemas', 'arvore-de-problemas': 'arvore-problemas', 'arvore-de-problema': 'arvore-problemas', 'linha-vida': 'linha-vida', 'linha-da-vida': 'linha-vida', roda: 'roda', 'roda-da-vida': 'roda', radar: 'roda', gut: 'gut', 'matriz-gut': 'gut' };

export function dswDesenhar(tipo, spec, T) {
  return tipo === 'arvore-problemas' ? dswArvore(spec, T) : tipo === 'linha-vida' ? dswLinhaVida(spec, T) : tipo === 'roda' ? dswRoda(spec, T) : tipo === 'gut' ? dswGut(spec, T) : null;
}

function dswNum(v) { if (typeof v === 'number') return isFinite(v) ? v : null; if (typeof v === 'string' && /^\s*[+-]?\d+(?:[.,]\d+)?\s*$/.test(v)) return parseFloat(v.replace(',', '.')); return null; }

// ---------------------------------------------------------------- árvore de problemas
// {"tipo":"arvore-problemas","problema":"Evasão escolar","causas":["Trabalho infantil","Falta de transporte"],"efeitos":["Defasagem","Menor renda futura"]}
function dswArvore(spec, T) {
  const prob = dsnTxt(spec.problema || spec.centro || spec.titulo, 90), causas = dsnLista(spec.causas, 8, 80), efeitos = dsnLista(spec.efeitos || spec.consequencias, 8, 80);
  if (!prob || (!causas.length && !efeitos.length)) return null;
  const bw = 168, gap = 16, n = Math.max(causas.length, efeitos.length, 1), W = Math.max(n * bw + (n - 1) * gap, 360), p = [];
  const lin = function (arr) { return arr.map(function (t) { return dsnQuebrar(t, bw - 20, 14); }); };
  const lc = lin(causas), le = lin(efeitos), hh = function (ls) { return ls.reduce(function (m, l) { return Math.max(m, l.length * 18.2 + 20); }, 0); };
  const hc = Math.max(46, hh(lc)), he = Math.max(46, hh(le)), pl = dsnQuebrar(prob, Math.min(W - 40, 360), 17, true), pw = Math.max(200, dsnTam(pl, 17, true) + 44), ph = Math.max(60, pl.length * 22 + 28);
  const rot = 26, vao = 54; let y = 0;
  const yE = efeitos.length ? y + rot + he / 2 : 0; if (efeitos.length) y += rot + he + vao;
  const yP = y + ph / 2; y += ph + vao;
  const yC = causas.length ? y + rot + hc / 2 : 0; if (causas.length) y += rot + hc;
  const cx = W / 2, xs = function (k, m) { const tot = m * bw + (m - 1) * gap; return cx - tot / 2 + bw / 2 + k * (bw + gap); };
  if (efeitos.length) {
    p.push(dsnTexto(['EFEITOS (consequências)'], 0, yE - he / 2 - 13, 12.5, T.mudo, { anc: 'start', neg: true }));
    efeitos.forEach(function (t, i) { const x = xs(i, efeitos.length); p.push(dsnPoli([[cx, yP - ph / 2], [cx, yP - ph / 2 - vao / 2], [x, yP - ph / 2 - vao / 2], [x, yE + he / 2]], T.ln, 2.2, false)); });
    efeitos.forEach(function (t, i) { const x = xs(i, efeitos.length); p.push(dsnCaixa(x, yE, bw, he, T.cl[2], T.ac[2], 10, 2) + dsnTexto(le[i], x, yE, 14, T.tx)); });
  }
  p.push(dsnCaixa(cx, yP, pw, ph, T.ac[3], T.ac[3], 16, 2) + dsnTexto(pl, cx, yP, 17, T.bg, { neg: true }));
  p.push(dsnTexto(['PROBLEMA CENTRAL'], cx + pw / 2 + 12, yP, 12.5, T.mudo, { anc: 'start', neg: true }));
  if (causas.length) {
    p.push(dsnTexto(['CAUSAS (o que origina o problema)'], 0, yC - hc / 2 - 13, 12.5, T.mudo, { anc: 'start', neg: true }));
    causas.forEach(function (t, i) { const x = xs(i, causas.length); p.push(dsnPoli([[x, yC - hc / 2], [x, yP + ph / 2 + vao / 2], [cx, yP + ph / 2 + vao / 2], [cx, yP + ph / 2]], T.ln, 2.2, false)); });
    causas.forEach(function (t, i) { const x = xs(i, causas.length); p.push(dsnCaixa(x, yC, bw, hc, T.cl[0], T.ac[0], 10, 2) + dsnTexto(lc[i], x, yC, 14, T.tx)); });
  }
  return { w: W, h: y, svg: p.join(''), desc: 'Árvore de problemas. Problema central: ' + prob + '. Causas: ' + (causas.join('; ') || 'não informadas') + '. Efeitos: ' + (efeitos.join('; ') || 'não informados') + '.' };
}

// ---------------------------------------------------------------- linha da vida
// {"tipo":"linha-vida","eventos":[{"quando":"2010","texto":"Mudança de cidade","valor":-2},{"quando":"2015","texto":"Primeiro emprego","valor":3}]}
// valor: -5 a +5 (ou "positivo", "negativo", "neutro"); sem valor, o evento fica sobre a linha. A pessoa é quem diz se foi bom ou difícil.
function dswValor(v) {
  const n = dswNum(v); if (n != null) return Math.max(-5, Math.min(5, n));
  const s = dsnSemAcento(String(v == null ? '' : v)).toLowerCase();
  return /posit|bom|boa|alegr|conquista/.test(s) ? 3 : /negat|ruim|dificil|perda|triste|dor/.test(s) ? -3 : 0;
}
function dswLinhaVida(spec, T) {
  const ev = (Array.isArray(spec.eventos) ? spec.eventos : []).slice(0, 14).map(function (x) {
    if (x == null || typeof x !== 'object') x = { texto: x };
    return { q: dsnTxt(x.quando != null ? x.quando : x.data != null ? x.data : x.idade, 24), t: dsnTxt(x.texto != null ? x.texto : x.titulo, 90), v: dswValor(x.valor) };
  }).filter(function (x) { return x.t; });
  if (ev.length < 2) return null;
  const pas = 138, bw = 128, esc = 38, W = ev.length * pas + 30, p = [];
  const caixas = ev.map(function (e, i) { const l = dsnQuebrar(e.t, bw - 12, 13); return { l: l, h: l.length * 17 + 14 + (e.q ? 20 : 0), acima: e.v > 0 || (e.v === 0 && i % 2 === 0) }; });
  // espaço em cima e embaixo conforme as caixas de cada momento (textos longos não saem da figura)
  let sobe = 5 * esc, desce = 5 * esc;
  ev.forEach(function (e, i) { const c = caixas[i]; if (c.acima) sobe = Math.max(sobe, e.v * esc + 18 + c.h); else desce = Math.max(desce, -e.v * esc + 18 + c.h); });
  const y0 = sobe + 26, H = y0 + desce + 26;
  const pts = ev.map(function (e, i) { return [24 + bw / 2 + i * pas - 8, y0 - e.v * esc]; });
  p.push('<line x1="0" y1="' + y0 + '" x2="' + W + '" y2="' + y0 + '" stroke="' + T.ln + '" stroke-width="2" stroke-dasharray="6 6"/>');
  p.push(dsnTexto(['mais positivo'], 0, 8, 12, T.ac[1], { anc: 'start', neg: true }) + dsnTexto(['mais difícil'], 0, H - 8, 12, T.ac[3], { anc: 'start', neg: true }));
  p.push(dsnPoli(pts, T.ac[0], 3.2, false));
  ev.forEach(function (e, i) {
    const pt = pts[i], cor = e.v > 0 ? T.ac[1] : e.v < 0 ? T.ac[3] : T.ln, c = caixas[i], l = c.l, h = c.h;
    p.push('<line x1="' + dsnN(pt[0]) + '" y1="' + dsnN(pt[1]) + '" x2="' + dsnN(pt[0]) + '" y2="' + y0 + '" stroke="' + cor + '" stroke-width="1.6" stroke-dasharray="3 4"/>');
    p.push('<circle cx="' + dsnN(pt[0]) + '" cy="' + dsnN(pt[1]) + '" r="8" fill="' + cor + '" stroke="' + T.bg + '" stroke-width="2.5"/>');
    const cy = c.acima ? pt[1] - 18 - h / 2 : pt[1] + 18 + h / 2, top = cy - h / 2;
    p.push(dsnCaixa(pt[0], cy, bw, h, T.cl[e.v > 0 ? 1 : e.v < 0 ? 3 : 0], cor, 9, 1.8) + (e.q ? dsnTexto([e.q], pt[0], top + 14, 12.5, cor, { neg: true }) : '') + dsnTexto(l, pt[0], top + (e.q ? 20 : 0) + 7 + l.length * 8.5, 13, T.tx));
  });
  const mx = 0;
  return { w: W - Math.min(0, mx), h: H, svg: p.join(''), desc: 'Linha da vida com ' + ev.length + ' momentos: ' + ev.map(function (e) { return (e.q ? e.q + ' ' : '') + e.t + (e.v > 0 ? ' (positivo)' : e.v < 0 ? ' (difícil)' : ''); }).join('; ') + '.' };
}

// ---------------------------------------------------------------- roda da vida (radar com valores informados; opcional segunda série para comparar momentos)
// {"tipo":"roda","max":10,"legenda":["Início","Agora"],"areas":[{"nome":"Saúde","valor":4,"valor2":6},{"nome":"Lazer","valor":2}]}
function dswRoda(spec, T) {
  const max = Math.max(1, Math.min(100, dswNum(spec.max) || 10));
  const ar = (Array.isArray(spec.areas) ? spec.areas : []).slice(0, 12).map(function (x) {
    if (x == null || typeof x !== 'object') return null;
    const v = dswNum(x.valor), v2 = dswNum(x.valor2 != null ? x.valor2 : x.depois);
    return { n: dsnTxt(x.nome != null ? x.nome : x.texto, 30), v: v == null ? null : Math.max(0, Math.min(max, v)), v2: v2 == null ? null : Math.max(0, Math.min(max, v2)) };
  }).filter(function (x) { return x && x.n && x.v != null; });
  if (ar.length < 3) return null;
  const dois = ar.every(function (x) { return x.v2 != null; }), leg = dsnLista(spec.legenda, 2, 24), R = 150, M = 150, W = 2 * (R + M), H = 2 * R + 2 * 58 + (dois ? 30 : 0) + 22, cx = W / 2, cy = R + 58, n = ar.length, p = [];
  const pt = function (i, r) { const a = -Math.PI / 2 + 2 * Math.PI * i / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
  [0.25, 0.5, 0.75, 1].forEach(function (f) { p.push('<polygon points="' + ar.map(function (x, i) { const q = pt(i, R * f); return dsnN(q[0]) + ',' + dsnN(q[1]); }).join(' ') + '" fill="' + (f === 1 ? T.cl[0] : 'none') + '" fill-opacity="0.45" stroke="' + T.ln + '" stroke-width="' + (f === 1 ? 1.8 : 1) + '" stroke-opacity="0.7"/>'); });
  ar.forEach(function (x, i) { const q = pt(i, R); p.push('<line x1="' + cx + '" y1="' + cy + '" x2="' + dsnN(q[0]) + '" y2="' + dsnN(q[1]) + '" stroke="' + T.ln + '" stroke-width="1" stroke-opacity="0.7"/>'); });
  const serie = function (key, cor, dash) {
    const q = ar.map(function (x, i) { return pt(i, R * x[key] / max); });
    p.push('<polygon points="' + q.map(function (a) { return dsnN(a[0]) + ',' + dsnN(a[1]); }).join(' ') + '" fill="' + cor + '" fill-opacity="0.22" stroke="' + cor + '" stroke-width="3" stroke-linejoin="round"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/>');
    q.forEach(function (a) { p.push('<circle cx="' + dsnN(a[0]) + '" cy="' + dsnN(a[1]) + '" r="4.5" fill="' + cor + '"/>'); });
  };
  if (dois) serie('v2', T.ac[1]); serie('v', T.ac[0], dois ? '8 5' : '');
  ar.forEach(function (x, i) {
    const q = pt(i, R + 18), ca = Math.cos(-Math.PI / 2 + 2 * Math.PI * i / n), anc = Math.abs(ca) < 0.2 ? 'middle' : ca > 0 ? 'start' : 'end', l = dsnQuebrar(x.n, 120, 14, true).slice(0, 2);
    p.push(dsnTexto(l, q[0], q[1] + (q[1] > cy + 4 ? 8 : q[1] < cy - 4 ? -8 : 0) + (l.length > 1 && q[1] < cy - 4 ? -9 : 0), 14, T.tx, { anc: anc, neg: true }) + dsnTexto([dsnN(x.v) + (dois ? ' → ' + dsnN(x.v2) : '')], q[0], q[1] + (q[1] > cy + 4 ? 8 : q[1] < cy - 4 ? -8 : 0) + (l.length > 1 && q[1] < cy - 4 ? -9 : 0) + l.length * 9 + 11, 12.5, T.mudo, { anc: anc }));
  });
  p.push(dsnTexto(['Escala de 0 (centro) a ' + dsnN(max) + ' (borda externa)'], cx, H - 10, 12, T.mudo));
  if (dois) {
    p.push('<line x1="' + (cx - 150) + '" y1="' + (H - 36) + '" x2="' + (cx - 118) + '" y2="' + (H - 36) + '" stroke="' + T.ac[0] + '" stroke-width="3" stroke-dasharray="8 5"/>' + dsnTexto([leg[0] || 'Antes'], cx - 110, H - 36, 13, T.tx, { anc: 'start' }));
    p.push('<line x1="' + (cx + 10) + '" y1="' + (H - 36) + '" x2="' + (cx + 42) + '" y2="' + (H - 36) + '" stroke="' + T.ac[1] + '" stroke-width="3"/>' + dsnTexto([leg[1] || 'Depois'], cx + 50, H - 36, 13, T.tx, { anc: 'start' }));
  }
  return { w: W, h: H, svg: p.join(''), desc: 'Roda com ' + n + ' áreas (0 a ' + dsnN(max) + '): ' + ar.map(function (x) { return x.n + ' ' + dsnN(x.v) + (dois ? ' e ' + dsnN(x.v2) : ''); }).join('; ') + '.' };
}

// ---------------------------------------------------------------- matriz GUT (gravidade, urgência, tendência de 1 a 5; pontuação = G × U × T, ordenada da maior para a menor)
// {"tipo":"gut","itens":[{"texto":"Evasão escolar","g":5,"u":4,"t":3}]}
function dswGut(spec, T) {
  const it = (Array.isArray(spec.itens) ? spec.itens : []).slice(0, 12).map(function (x) {
    if (x == null || typeof x !== 'object') return null;
    const g = dswNum(x.g != null ? x.g : x.gravidade), u = dswNum(x.u != null ? x.u : x.urgencia), t = dswNum(x.t != null ? x.t : x.tendencia);
    const ok = function (v) { return v != null && v >= 1 && v <= 5 && Math.floor(v) === v; };
    return ok(g) && ok(u) && ok(t) ? { n: dsnTxt(x.texto != null ? x.texto : x.titulo, 90), g: g, u: u, t: t, s: g * u * t } : null;
  }).filter(function (x) { return x && x.n; });
  if (it.length < 2) return null;
  it.sort(function (a, b) { return b.s - a.s; });
  const W = 640, tw = 270, bx = 30 + tw + 20, bwMax = W - bx - 44, p = []; let y = 0;
  p.push(dsnTexto(['#'], 12, 10, 12, T.mudo, { neg: true }) + dsnTexto(['Problema'], 30, 10, 12, T.mudo, { anc: 'start', neg: true }) + dsnTexto(['G · U · T  e  pontuação (G × U × T, máx. 125)'], bx, 10, 12, T.mudo, { anc: 'start', neg: true }));
  y = 28;
  it.forEach(function (x, i) {
    const l = dsnQuebrar(x.n, tw, 14.5), h = Math.max(44, l.length * 19 + 16), cy = y + h / 2, f = x.s / 125, cor = f >= 0.5 ? T.ac[3] : f >= 0.2 ? T.ac[2] : T.ac[1];
    p.push('<rect x="0" y="' + y + '" width="' + W + '" height="' + h + '" rx="8" fill="' + (i % 2 ? T.bg : T.cl[0]) + '" fill-opacity="0.7"/>' + dsnTexto([String(i + 1)], 12, cy, 15, cor, { neg: true }) + dsnTexto(l, 30, cy, 14.5, T.tx, { anc: 'start' }));
    p.push(dsnTexto(['G' + x.g + '  U' + x.u + '  T' + x.t], bx, cy - 10, 12.5, T.mudo, { anc: 'start' }) + '<rect x="' + bx + '" y="' + dsnN(cy + 1) + '" width="' + bwMax + '" height="12" rx="6" fill="' + T.cl[1] + '"/><rect x="' + bx + '" y="' + dsnN(cy + 1) + '" width="' + dsnN(Math.max(8, bwMax * f)) + '" height="12" rx="6" fill="' + cor + '"/>' + dsnTexto([String(x.s)], W - 6, cy + 7, 15, cor, { anc: 'end', neg: true }));
    y += h + 6;
  });
  const nota = dsnQuebrar('G = gravidade, U = urgência, T = tendência de piorar (1 a 5, informados pela equipe). Quanto maior a pontuação, maior a prioridade.', W, 11.5);
  p.push(dsnTexto(nota, 0, y + 10 + (nota.length - 1) * 7.5, 11.5, T.mudo, { anc: 'start' }));
  return { w: W, h: y + 14 + nota.length * 15, svg: p.join(''), desc: 'Matriz GUT, da maior para a menor prioridade: ' + it.map(function (x) { return x.n + ' (G' + x.g + ' U' + x.u + ' T' + x.t + ' = ' + x.s + ')'; }).join('; ') + '.' };
}

// ---------------------------------------------------------------- pedido em frase
// "faça um ecomapa da família Silva: Escola - forte; UBS - fraco; Vizinhos - conflito"   (vínculo: forte, comum, frágil, conflito; sem vínculo = comum)
// "faça uma árvore de problemas: Problema: evasão escolar / Causas: a; b / Efeitos: c; d"
// "faça uma linha da vida: 2010 - mudança de cidade (-2); 2015 - primeiro emprego (+3)"
// "faça uma roda da vida: Saúde 7; Lazer 3; Família 8"        "faça uma matriz GUT: Evasão: 5 4 3; Fome: 4 5 4"
function dswSecoes(corpo) {
  const sec = []; let cur = null;
  String(corpo || '').split('\n').forEach(function (l) {
    const m = /^\s*(?![-*•+]\s)([^:\n]{1,40}):\s*(.*)$/.exec(l);
    if (m) { cur = { t: dsnSemAcento(m[1]).toLowerCase().trim(), r: dsnTxt(m[1], 40), it: [] }; sec.push(cur); if (m[2].trim()) cur.it = dsnItens(m[2].indexOf(';') >= 0 ? m[2] : m[2].replace(/,/g, ';')); return; }
    const b = l.replace(/^\s*(?:[-*•+]|\d+[.)])\s+/, '').trim(); if (b && cur) cur.it.push(dsnTxt(b, 90));
  });
  return sec.filter(function (s) { return s.it.length; });
}
function dswTituloDe(head, m) { return dsnTxt(head.slice(m.index + m[0].length).replace(/^\s*(?:sobre|de|do|da|dos|das|para|com|em)\s+/i, ''), 80) || undefined; }
export function dswLerPedido(hs, head, corpo) {
  let m;
  if ((m = /\becomapa\b/.exec(hs))) {
    const c0 = dswTituloDe(head, m) || 'Família', centro = c0.charAt(0).toUpperCase() + c0.slice(1);
    const con = dsnItens(corpo).map(function (x) {
      const k = /^(.*?)\s*(?:[-–—:]|\()\s*(forte|comum|normal|fraco|fragil|conflito|conflituoso)\s*\)?\s*$/i.exec(dsnSemAcento(x)); if (!k) return { texto: x, vinculo: 'normal' };
      return { texto: dsnTxt(x.slice(0, k[1].length), 50), vinculo: /forte/i.test(k[2]) ? 'forte' : /fraco|fragil/i.test(k[2]) ? 'fraco' : /conflit/i.test(k[2]) ? 'conflito' : 'normal' };
    }).filter(function (x) { return x.texto; });
    return con.length >= 3 ? { tipo: 'ecomapa', centro: centro, conexoes: con.slice(0, 12) } : null;
  }
  if ((m = /\barvore de problemas?\b/.exec(hs))) {
    const sec = dswSecoes(corpo), g = function (re) { const s = sec.filter(function (x) { return re.test(x.t); })[0]; return s ? s.it : []; };
    const prob = g(/^problema/)[0] || dswTituloDe(head, m);
    return prob && (g(/^causa/).length || g(/^(efeito|consequencia)/).length) ? { tipo: 'arvore-problemas', problema: prob, causas: g(/^causa/), efeitos: g(/^(efeito|consequencia)/) } : null;
  }
  if ((m = /\blinha da vida\b/.exec(hs))) {
    const ev = dsnItens(corpo).map(function (x) {
      let v; const k = /^(.*?)\s*\(\s*([+-]?\d+|positivo|negativo|neutro|bom|boa|ruim|dificil|difícil)\s*\)\s*$/i.exec(x); let t = x; if (k) { t = k[1]; v = /^[+-]?\d+$/.test(k[2]) ? parseInt(k[2], 10) : k[2]; }
      const s = /^(.*?)\s+[-–—]\s+(.*)$/.exec(t) || /^([^:]{1,24}):\s*(.*)$/.exec(t);
      return s ? { quando: dsnTxt(s[1], 24), texto: dsnTxt(s[2], 90), valor: v } : { texto: dsnTxt(t, 90), valor: v };
    }).filter(function (x) { return x.texto; });
    return ev.length >= 2 ? { tipo: 'linha-vida', titulo: dswTituloDe(head, m), eventos: ev.slice(0, 14) } : null;
  }
  if ((m = /\b(roda da vida|roda de (?:competencias|equilibrio|vida))\b/.exec(hs))) {
    const ar = dsnItens(corpo).map(function (x) { const k = /^(.*?)[\s:–-]+(\d+(?:[.,]\d+)?)\s*$/.exec(x); return k ? { nome: dsnTxt(k[1], 30), valor: parseFloat(k[2].replace(',', '.')) } : null; }).filter(function (x) { return x && x.nome; });
    return ar.length >= 3 ? { tipo: 'roda', titulo: m[1] === 'roda da vida' ? 'Roda da vida' : dsnTxt(m[1], 40), areas: ar.slice(0, 12) } : null;
  }
  if ((m = /\b(?:matriz )?gut\b/.exec(hs))) {
    const itens = dsnItens(corpo).map(function (x) {
      const k = /^(.*?)[\s:–-]+g?\s*(\d)\s*[ ,x*/·-]+\s*u?\s*(\d)\s*[ ,x*/·-]+\s*t?\s*(\d)\s*$/i.exec(x); return k ? { texto: dsnTxt(k[1], 90), g: +k[2], u: +k[3], t: +k[4] } : null;
    }).filter(function (x) { return x && x.texto; });
    return itens.length >= 2 ? { tipo: 'gut', titulo: dswTituloDe(head, m) || 'Matriz GUT', itens: itens.slice(0, 12) } : null;
  }
  return null;
}

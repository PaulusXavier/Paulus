// Novos tipos de diagrama, desenhados no aparelho (sem IA, sem rede): genograma, sequência, cronograma (Gantt) e raias.
// Mesmo contrato de desenho-mais.mjs: cada layout devolve { w, h, svg, desc } ou null; a moldura (título/rodapé) é de desenhoSVG.
// Nomes com prefixo dsy (o build concatena módulos). Só usa tags/atributos aceitos pelo sanitizador do console.
import { dsnN, dsnTxt, dsnSemAcento, dsnLarg, dsnQuebrar, dsnTexto, dsnCaixa, dsnTam, dsnPoli } from './desenho.mjs';

function dsyChaves(spec) { const K = {}; Object.keys(spec).forEach(function (k) { K[dsnSemAcento(k).toLowerCase().replace(/[^a-z0-9]/g, '')] = spec[k]; }); return K; }
function dsyLer(v) { return Array.isArray(v) ? v : (v == null || v === '' ? [] : [v]); }
function dsyNorm(s) { return dsnSemAcento(String(s == null ? '' : s)).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
// regressão isotônica (mínimos quadrados): a sequência não decrescente mais próxima de d
function dsyPAV(d) {
  const bl = [];
  d.forEach(function (v) { bl.push({ s: v, n: 1 }); while (bl.length > 1 && bl[bl.length - 2].s / bl[bl.length - 2].n > bl[bl.length - 1].s / bl[bl.length - 1].n) { const b = bl.pop(); bl[bl.length - 1].s += b.s; bl[bl.length - 1].n += b.n; } });
  const out = []; bl.forEach(function (b) { for (let k = 0; k < b.n; k++) out.push(b.s / b.n); }); return out;
}

// ---------------------------------------------------------------- genograma
// {"tipo":"genograma","pessoas":[{"id":"m","nome":"Mãe","sexo":"f","idade":34,"falecido":false,"indice":true,"nota":"texto","pais":["a","b"]}],
//  "unioes":[{"par":["p","m"],"tipo":"casamento|uniao estavel|separado|divorciado","filhos":["a","b"]}],"moram":["m","a"]}
const DSY_S = 22, DSY_PW = 112, DSY_PG = 24, DSY_BG = 24, DSY_RING = 4;
export function dsyGenograma(spec, T) {
  const K = dsyChaves(spec), P = [], idx = {};
  dsyLer(K.pessoas != null ? K.pessoas : K.membros).slice(0, 32).forEach(function (x, i) {
    if (x == null) return; if (typeof x !== 'object') x = { nome: x };
    const nome = dsnTxt(x.nome != null ? x.nome : x.texto != null ? x.texto : x.titulo, 40), id = dsnTxt(x.id != null ? x.id : (nome || 'p' + (i + 1)), 24);
    if (!nome && x.id == null) return; if (idx[dsyNorm(id)] != null) return;
    const sx = dsyNorm(x.sexo != null ? x.sexo : x.genero), sexo = /^(f|fem|mulher|menina|female)/.test(sx) ? 'f' : /^(m|h|masc|homem|menino|male)\b|^(masc|homem|menino)/.test(sx) ? 'm' : 'o';
    const ida = x.idade == null || x.idade === '' ? '' : dsnTxt(x.idade, 6), sim = function (v) { return v === true || /^(sim|true|s|1)$/i.test(String(v)); };
    P.push({ id: id, nome: nome || id, sexo: sexo, idade: ida, morto: sim(x.falecido != null ? x.falecido : x.morto), indice: sim(x.indice != null ? x.indice : x.referencia), nota: dsnTxt(x.nota, 50), pais: dsyLer(x.pais) });
    idx[dsyNorm(id)] = P.length - 1; if (nome) idx[dsyNorm(nome)] = idx[dsyNorm(nome)] != null ? idx[dsyNorm(nome)] : P.length - 1;
  });
  const n = P.length; if (n < 2) return null;
  const ref = function (v) { if (v != null && typeof v === 'object') v = v.id != null ? v.id : v.nome; const k = idx[dsyNorm(v)]; return k == null ? -1 : k; };
  const tipoU = function (t) { const s = dsyNorm(t); return /uniao|estavel|namoro|conviv|companheir/.test(s) ? 'estavel' : /separ/.test(s) ? 'separado' : /divorc/.test(s) ? 'divorciado' : /casa/.test(s) ? 'casamento' : ''; };
  const U = [];
  dsyLer(K.unioes != null ? K.unioes : K.casais != null ? K.casais : K.relacoes).slice(0, 24).forEach(function (u) {
    if (u == null || typeof u !== 'object') return;
    const par = dsyLer(u.par != null ? u.par : u.casal != null ? u.casal : u.parceiros).map(ref).filter(function (k, i, a) { return k >= 0 && a.indexOf(k) === i; }).slice(0, 2); if (!par.length) return;
    U.push({ par: par, tipo: tipoU(u.tipo), fil: dsyLer(u.filhos).map(ref).filter(function (k, i, a) { return k >= 0 && a.indexOf(k) === i && par.indexOf(k) < 0; }) });
  });
  P.forEach(function (p, i) {
    const par = p.pais.map(ref).filter(function (k, j, a) { return k >= 0 && a.indexOf(k) === j && k !== i; }).slice(0, 2); if (!par.length) return;
    let u = U.filter(function (x) { return x.par.length === par.length && par.every(function (k) { return x.par.indexOf(k) >= 0; }); })[0];
    if (!u) { u = { par: par, tipo: '', fil: [] }; U.push(u); } if (u.fil.indexOf(i) < 0) u.fil.push(i);
  });
  const pu = P.map(function () { return -1; });
  U.forEach(function (u, k) { u.fil = u.fil.filter(function (c) { if (pu[c] >= 0) return false; pu[c] = k; return true; }); });
  // gerações: parceiros na mesma; filhos pelo menos uma abaixo
  const g = P.map(function () { return 0; }); let mud = true, it = 0;
  while (mud && it++ < 80) { mud = false; U.forEach(function (u) { const m = Math.max.apply(null, u.par.map(function (i) { return g[i]; })); u.par.forEach(function (i) { if (g[i] < m) { g[i] = m; mud = true; } }); u.fil.forEach(function (c) { if (g[c] < m + 1) { g[c] = m + 1; mud = true; } }); }); }
  if (mud) return null;
  // blocos: cadeias de parceiros na mesma geração
  const adj = P.map(function () { return []; });
  U.forEach(function (u) { if (u.par.length === 2) { adj[u.par[0]].push(u.par[1]); adj[u.par[1]].push(u.par[0]); } });
  const bloco = P.map(function () { return null; }), B = [];
  for (let i = 0; i < n; i++) {
    if (bloco[i]) continue;
    const comp = [i]; bloco[i] = true; for (let q = 0; q < comp.length; q++) adj[comp[q]].forEach(function (v) { if (!bloco[v]) { bloco[v] = true; comp.push(v); } });
    let ord = comp;
    if (comp.length > 1) {
      const fim = comp.filter(function (v) { return adj[v].length === 1; }), ini = fim.length ? fim.sort(function (a, b) { return a - b; })[0] : comp[0], vis = {}; ord = [];
      const dfs = function (v) { if (vis[v]) return; vis[v] = 1; ord.push(v); adj[v].slice().sort(function (a, b) { return a - b; }).forEach(dfs); }; dfs(ini);
      if (ord.length === 2 && P[ord[0]].sexo === 'f' && P[ord[1]].sexo === 'm') ord.reverse();
    }
    const b = { gen: g[i], mem: ord, w: (ord.length - 1) * (DSY_PW + DSY_PG) + DSY_PW, x: 0 }; B.push(b); ord.forEach(function (v) { bloco[v] = b; });
  }
  const pos = {}; B.forEach(function (b) { b.mem.forEach(function (v, k) { pos[v] = k; }); });
  // uniões só entre vizinhos da cadeia; as demais perdem o traço (filhos ficam ligados ao primeiro parceiro)
  U.forEach(function (u) { if (u.par.length === 2 && Math.abs(pos[u.par[0]] - pos[u.par[1]]) !== 1) u.par = [u.par[0]]; });
  const uDe = P.map(function () { return []; }); U.forEach(function (u) { u.par.forEach(function (i) { uDe[i].push(u); }); });
  // ordem por camada (busca em profundidade a partir das famílias de origem)
  const G = Math.max.apply(null, g) + 1, camada = []; for (let k = 0; k < G; k++) camada.push([]);
  const feito = new Set(), visita = function (b) { if (feito.has(b)) return; feito.add(b); camada[b.gen].push(b); b.mem.forEach(function (v) { uDe[v].forEach(function (u) { u.fil.forEach(function (c) { visita(bloco[c]); }); }); }); };
  B.filter(function (b) { return b.mem.every(function (v) { return pu[v] < 0; }); }).sort(function (a, b) { return a.gen - b.gen; }).forEach(visita);
  B.forEach(visita);
  const px = function (v) { return bloco[v].x + pos[v] * (DSY_PW + DSY_PG) + DSY_PW / 2; }, mid = function (u) { return u.par.reduce(function (s, v) { return s + px(v); }, 0) / u.par.length; };
  camada.forEach(function (L) { let c = 0; L.forEach(function (b) { b.x = c; c += b.w + DSY_BG; }); });
  const espalhar = function (L, des) {
    if (!L.length) return; let o = 0; const offs = L.map(function (b) { const r = o; o += b.w + DSY_BG; return r; });
    const y = dsyPAV(des.map(function (d, i) { return d - offs[i]; })); L.forEach(function (b, i) { b.x = y[i] + offs[i]; });
  };
  for (let rep = 0; rep < 8; rep++) {
    for (let k = 1; k < G; k++) espalhar(camada[k], camada[k].map(function (b) { const a = []; b.mem.forEach(function (v) { if (pu[v] >= 0) a.push(b.x + (mid(U[pu[v]]) - px(v))); }); return a.length ? a.reduce(function (s, v) { return s + v; }, 0) / a.length : b.x; }));
    for (let k = G - 2; k >= 0; k--) espalhar(camada[k], camada[k].map(function (b) { const a = []; b.mem.forEach(function (v) { uDe[v].forEach(function (u) { if (u.fil.length) a.push(b.x + (u.fil.reduce(function (s, c) { return s + px(c); }, 0) / u.fil.length - mid(u))); }); }); return a.length ? a.reduce(function (s, v) { return s + v; }, 0) / a.length : b.x; }));
  }
  let xmin = Infinity, xmax = -Infinity; B.forEach(function (b) { xmin = Math.min(xmin, b.x); xmax = Math.max(xmax, b.x + b.w); });
  B.forEach(function (b) { b.x += 14 - xmin; }); const W = xmax - xmin + 28;
  // rótulos e linhas (y)
  P.forEach(function (p) {
    p.nl = dsnQuebrar(p.nome, DSY_PW - 8, 13, true).slice(0, 3); const nt = (p.morto ? '† ' + (p.idade ? p.idade : '') : '') + (p.nota ? (p.morto && p.idade ? ' · ' : '') + p.nota : '');
    p.tl = nt.trim() ? dsnQuebrar(nt.trim(), DSY_PW - 8, 11.5).slice(0, 2) : []; p.lh = p.nl.length * 16 + (p.tl.length ? p.tl.length * 14 + 3 : 0);
  });
  const cy = [], fundo = []; let yy = 6;
  for (let k = 0; k < G; k++) {
    const lh = camada[k].reduce(function (m, b) { return Math.max(m, b.mem.reduce(function (s, v) { return Math.max(s, P[v].lh); }, 0)); }, 0);
    cy[k] = yy + DSY_RING + DSY_S; fundo[k] = cy[k] + DSY_S + 8 + lh; yy = fundo[k] + 30 + 34;
  }
  const H0 = fundo[G - 1] + 8, p = [], py = function (v) { return cy[g[v]]; };
  // quem mora junto
  const mor = dsyLer(K.moram != null ? K.moram : K.domicilio).map(ref).filter(function (k, i, a) { return k >= 0 && a.indexOf(k) === i; });
  if (mor.length > 1) {
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
    mor.forEach(function (v) { a = Math.min(a, px(v) - DSY_PW / 2); b = Math.max(b, px(v) + DSY_PW / 2); c = Math.min(c, py(v) - DSY_S - DSY_RING); d = Math.max(d, py(v) + DSY_S + 8 + P[v].lh); });
    p.push('<rect x="' + dsnN(a - 4) + '" y="' + dsnN(c - 6) + '" width="' + dsnN(b - a + 8) + '" height="' + dsnN(d - c + 12) + '" rx="14" fill="' + T.cl[1] + '" fill-opacity="0.35" stroke="' + T.ac[1] + '" stroke-width="1.8" stroke-dasharray="7 5"/>');
  }
  // uniões e filiação
  const barras = {}, usados = {};
  U.forEach(function (u) {
    const a = u.par.map(px), y0 = py(u.par[0]); let ox, oy;
    if (u.par.length === 2) {
      const x1 = Math.min(a[0], a[1]) + DSY_S + DSY_RING, x2 = Math.max(a[0], a[1]) - DSY_S - DSY_RING, m = (a[0] + a[1]) / 2;
      p.push('<line x1="' + dsnN(x1) + '" y1="' + dsnN(y0) + '" x2="' + dsnN(x2) + '" y2="' + dsnN(y0) + '" stroke="' + T.tx + '" stroke-width="2"' + (u.tipo === 'estavel' ? ' stroke-dasharray="6 5"' : '') + '/>');
      const nb = u.tipo === 'separado' ? 1 : u.tipo === 'divorciado' ? 2 : 0; if (u.tipo) usados[u.tipo] = 1;
      for (let s = 0; s < nb; s++) { const sx = m - 18 + s * 7; p.push('<line x1="' + dsnN(sx - 4) + '" y1="' + dsnN(y0 + 10) + '" x2="' + dsnN(sx + 4) + '" y2="' + dsnN(y0 - 10) + '" stroke="' + T.tx + '" stroke-width="2"/>'); }
      ox = m; oy = y0;
    } else { ox = a[0]; oy = y0 + DSY_S + 8 + P[u.par[0]].lh + 2; }
    if (!u.fil.length) return;
    const kg = Math.min.apply(null, u.fil.map(function (c) { return g[c]; })), xs = u.fil.map(px).concat([ox]), lo = Math.min.apply(null, xs), hi = Math.max.apply(null, xs);
    const lista = barras[kg] = barras[kg] || []; let lv = 0; while (lista.some(function (o) { return o.lv === lv && o.lo < hi + 6 && o.hi > lo - 6; })) lv++; lista.push({ lo: lo, hi: hi, lv: lv });
    const yb = cy[kg] - DSY_S - DSY_RING - 28 - lv * 14;
    p.push(dsnPoli([[ox, oy], [ox, yb]], T.tx, 2, false) + (hi > lo ? dsnPoli([[lo, yb], [hi, yb]], T.tx, 2, false) : ''));
    u.fil.forEach(function (c) { p.push(dsnPoli([[px(c), yb], [px(c), py(c) - DSY_S - DSY_RING]], T.tx, 2, false)); });
  });
  // pessoas
  const usadoS = {};
  P.forEach(function (q, v) {
    const x = px(v), y = py(v), S = DSY_S, k = q.sexo, ac = k === 'm' ? T.ac[0] : k === 'f' ? T.ac[3] : T.ac[4], cl = k === 'm' ? T.cl[0] : k === 'f' ? T.cl[3] : T.cl[4]; usadoS[k] = 1;
    const forma = function (r, fill, sw, st) {
      return k === 'm' ? '<rect x="' + dsnN(x - r) + '" y="' + dsnN(y - r) + '" width="' + dsnN(2 * r) + '" height="' + dsnN(2 * r) + '" rx="2" fill="' + fill + '" stroke="' + st + '" stroke-width="' + sw + '"/>'
        : k === 'f' ? '<circle cx="' + dsnN(x) + '" cy="' + dsnN(y) + '" r="' + dsnN(r) + '" fill="' + fill + '" stroke="' + st + '" stroke-width="' + sw + '"/>'
          : '<polygon points="' + dsnN(x) + ',' + dsnN(y - r - 3) + ' ' + dsnN(x + r + 3) + ',' + dsnN(y) + ' ' + dsnN(x) + ',' + dsnN(y + r + 3) + ' ' + dsnN(x - r - 3) + ',' + dsnN(y) + '" fill="' + fill + '" stroke="' + st + '" stroke-width="' + sw + '"/>';
    };
    if (q.indice) { usadoS.indice = 1; p.push(forma(S + DSY_RING, 'none', 2, ac)); }
    p.push(forma(S, cl, 2.4, ac));
    if (q.morto) { usadoS.morto = 1; p.push('<line x1="' + dsnN(x - S - 5) + '" y1="' + dsnN(y - S - 5) + '" x2="' + dsnN(x + S + 5) + '" y2="' + dsnN(y + S + 5) + '" stroke="' + T.tx + '" stroke-width="2"/><line x1="' + dsnN(x + S + 5) + '" y1="' + dsnN(y - S - 5) + '" x2="' + dsnN(x - S - 5) + '" y2="' + dsnN(y + S + 5) + '" stroke="' + T.tx + '" stroke-width="2"/>'); }
    else if (q.idade) p.push(dsnTexto([q.idade], x, y, 14, T.tx, { neg: true }));
    p.push(dsnTexto(q.nl, x, y + S + 8 + q.nl.length * 8, 13, T.tx, { neg: true }));
    if (q.tl.length) p.push(dsnTexto(q.tl, x, y + S + 8 + q.nl.length * 16 + 3 + q.tl.length * 7, 11.5, T.mudo));
  });
  if (mor.length > 1) usadoS.moram = 1;
  // legenda
  const itens = [];
  if (usadoS.m) itens.push(['m', 'Homem']); if (usadoS.f) itens.push(['f', 'Mulher']); if (usadoS.o) itens.push(['o', 'Outro']);
  if (usadoS.indice) itens.push(['indice', 'Pessoa de referência']); if (usadoS.morto) itens.push(['morto', 'Falecido']);
  if (usados.casamento) itens.push(['casamento', 'Casamento']); if (usados.estavel) itens.push(['estavel', 'União estável']); if (usados.separado) itens.push(['separado', 'Separação']); if (usados.divorciado) itens.push(['divorciado', 'Divórcio']);
  if (usadoS.moram) itens.push(['moram', 'Moram juntos']);
  const lg = [], maxL = Math.max(W, 560); let lx = 14, ly = H0 + 14, lxMax = 0;
  itens.forEach(function (it) {
    const tw = dsnLarg(it[1], 12) + 42; if (lx + tw > maxL && lx > 14) { lx = 14; ly += 24; }
    const cx = lx + 12, c = ly + 8; let s = '';
    if (it[0] === 'm') s = '<rect x="' + dsnN(cx - 7) + '" y="' + dsnN(c - 7) + '" width="14" height="14" rx="1.5" fill="' + T.cl[0] + '" stroke="' + T.ac[0] + '" stroke-width="2"/>';
    else if (it[0] === 'f') s = '<circle cx="' + dsnN(cx) + '" cy="' + dsnN(c) + '" r="7" fill="' + T.cl[3] + '" stroke="' + T.ac[3] + '" stroke-width="2"/>';
    else if (it[0] === 'o') s = '<polygon points="' + dsnN(cx) + ',' + dsnN(c - 9) + ' ' + dsnN(cx + 9) + ',' + dsnN(c) + ' ' + dsnN(cx) + ',' + dsnN(c + 9) + ' ' + dsnN(cx - 9) + ',' + dsnN(c) + '" fill="' + T.cl[4] + '" stroke="' + T.ac[4] + '" stroke-width="2"/>';
    else if (it[0] === 'indice') s = '<rect x="' + dsnN(cx - 9) + '" y="' + dsnN(c - 9) + '" width="18" height="18" rx="2" fill="none" stroke="' + T.ln + '" stroke-width="1.6"/><rect x="' + dsnN(cx - 6) + '" y="' + dsnN(c - 6) + '" width="12" height="12" rx="1.5" fill="' + T.cl[0] + '" stroke="' + T.ln + '" stroke-width="1.6"/>';
    else if (it[0] === 'morto') s = '<rect x="' + dsnN(cx - 6) + '" y="' + dsnN(c - 6) + '" width="12" height="12" fill="none" stroke="' + T.ln + '" stroke-width="1.6"/><line x1="' + dsnN(cx - 9) + '" y1="' + dsnN(c - 9) + '" x2="' + dsnN(cx + 9) + '" y2="' + dsnN(c + 9) + '" stroke="' + T.tx + '" stroke-width="1.8"/><line x1="' + dsnN(cx + 9) + '" y1="' + dsnN(c - 9) + '" x2="' + dsnN(cx - 9) + '" y2="' + dsnN(c + 9) + '" stroke="' + T.tx + '" stroke-width="1.8"/>';
    else if (it[0] === 'moram') s = '<rect x="' + dsnN(cx - 11) + '" y="' + dsnN(c - 8) + '" width="22" height="16" rx="4" fill="none" stroke="' + T.ac[1] + '" stroke-width="1.6" stroke-dasharray="4 3"/>';
    else { s = '<line x1="' + dsnN(cx - 11) + '" y1="' + dsnN(c) + '" x2="' + dsnN(cx + 11) + '" y2="' + dsnN(c) + '" stroke="' + T.tx + '" stroke-width="2"' + (it[0] === 'estavel' ? ' stroke-dasharray="4 3"' : '') + '/>';
      const nb = it[0] === 'separado' ? 1 : it[0] === 'divorciado' ? 2 : 0; for (let q = 0; q < nb; q++) s += '<line x1="' + dsnN(cx - 2 + q * 6) + '" y1="' + dsnN(c + 6) + '" x2="' + dsnN(cx + 4 + q * 6) + '" y2="' + dsnN(c - 6) + '" stroke="' + T.tx + '" stroke-width="1.8"/>'; }
    lg.push(s + dsnTexto([it[1]], lx + 30, c, 12, T.mudo, { anc: 'start' })); lx += tw + 14; lxMax = Math.max(lxMax, lx);
  });
  const Wt = Math.max(W, lg.length ? Math.min(maxL, lxMax + 10) : 0), ox = (Wt - W) / 2, Ht = lg.length ? ly + 26 : H0;
  const nomes = P.slice(0, 10).map(function (q) { return q.nome + (q.idade ? ' (' + q.idade + ')' : ''); }).join(', ');
  return { w: Wt, h: Ht, svg: '<g transform="translate(' + dsnN(ox) + ' 0)">' + p.join('') + '</g>' + (lg.length ? lg.join('') : ''), desc: 'Genograma com ' + n + ' pessoas em ' + G + ' gerações: ' + nomes + '.' };
}

// ---------------------------------------------------------------- diagrama de sequência (quem fala com quem, em que ordem)
// {"tipo":"sequencia","atores":["Família","CRAS","CREAS"],"mensagens":[{"de":"Família","para":"CRAS","texto":"Procura atendimento"},
//  {"de":"CRAS","para":"Família","texto":"Acolhe","tipo":"retorno"},{"nota":"Estudo social","sobre":"CRAS"}]}   (também aceita ["de","para","texto"])
export function dsySequencia(spec, T) {
  const K = dsyChaves(spec), fs = 14, fl = 13, atores = [];
  const nm = function (x) { if (x != null && typeof x === 'object') x = x.nome != null ? x.nome : x.texto != null ? x.texto : x.titulo; return dsnTxt(x, 40); };
  const addA = function (v) { const s = nm(v); if (!s) return -1; for (let k = 0; k < atores.length; k++) if (atores[k].t.toLowerCase() === s.toLowerCase()) return k; if (atores.length >= 8) return -1; atores.push({ t: s }); return atores.length - 1; };
  dsyLer(K.atores != null ? K.atores : K.participantes).forEach(addA);
  const it = [];
  dsyLer(K.mensagens != null ? K.mensagens : K.passos).slice(0, 30).forEach(function (m) {
    if (Array.isArray(m)) m = { de: m[0], para: m[1], texto: m[2], tipo: m[3] }; if (m == null || typeof m !== 'object') return;
    if (m.nota != null && m.de == null) { const so = dsyLer(m.sobre).map(addA).filter(function (i) { return i >= 0; }).slice(0, 2); if (so.length) it.push({ nota: dsnTxt(m.nota, 140), a: Math.min.apply(null, so), b: Math.max.apply(null, so) }); return; }
    const a = addA(m.de), b = addA(m.para); if (a < 0 || b < 0) return; const tp = dsnSemAcento(String(m.tipo || '')).toLowerCase();
    it.push({ a: a, b: b, t: dsnTxt(m.texto != null ? m.texto : m.rotulo, 100), volta: /retorn|respost|volta/.test(tp) });
  });
  const msgs = it.filter(function (m) { return m.nota == null; }), n = atores.length;
  if (n < 2 || !msgs.length) return null;
  atores.forEach(function (a) { a.l = dsnQuebrar(a.t, 130, fs, true); a.w = Math.max(110, dsnTam(a.l, fs, true) + 28); a.h = a.l.length * 18.2 + 18; });
  const hh = Math.max.apply(null, atores.map(function (a) { return a.h; })), num = K.numerar !== false;
  let k0 = 0; msgs.forEach(function (m) { m.l = dsnQuebrar((num ? (++k0) + '. ' : '') + m.t, 250, fl); m.lw = dsnTam(m.l, fl); });
  const sp = []; for (let i = 0; i < n - 1; i++) sp.push(Math.max(170, atores[i].w / 2 + atores[i + 1].w / 2 + 30));
  let extra = 0;
  msgs.forEach(function (m) {
    if (m.a === m.b) { const need = m.lw + 80; if (m.a < n - 1) sp[m.a] = Math.max(sp[m.a], need); else extra = Math.max(extra, need); return; }
    const lo = Math.min(m.a, m.b), hi = Math.max(m.a, m.b), need = m.lw + 56; let cur = 0; for (let i = lo; i < hi; i++) cur += sp[i];
    if (cur < need) for (let i = lo; i < hi; i++) sp[i] += (need - cur) / (hi - lo);
  });
  const xs = [atores[0].w / 2 + 16]; for (let i = 0; i < n - 1; i++) xs.push(xs[i] + sp[i]);
  const W = xs[n - 1] + Math.max(atores[n - 1].w / 2, extra) + 16, p = [];
  let y = hh + 34;
  it.forEach(function (m) {
    if (m.nota != null) { m.nl = dsnQuebrar(m.nota, 190, 12.5); m.nh = m.nl.length * 16 + 16; m.nw = Math.max(150, dsnTam(m.nl, 12.5) + 24, xs[m.b] - xs[m.a] + 60); m.y = y + m.nh / 2; y += m.nh + 18; }
    else if (m.a === m.b) { const h = Math.max(44, m.l.length * 16 + 22); m.y = y + h / 2; y += h + 12; }
    else { m.y = y + m.l.length * 16 + 12; y = m.y + 18; }
  });
  const fim = y + 6, rodape = msgs.length > 6, H = fim + (rodape ? hh + 10 : 4);
  const cab = function (yy) { atores.forEach(function (a, i) { const ac = T.ac[i % T.ac.length]; p.push(dsnCaixa(xs[i], yy + hh / 2, a.w, hh, ac, 'none', 10, 0) + dsnTexto(a.l, xs[i], yy + hh / 2, fs, T.bg, { neg: true })); }); };
  atores.forEach(function (a, i) { p.push('<line x1="' + dsnN(xs[i]) + '" y1="' + hh + '" x2="' + dsnN(xs[i]) + '" y2="' + dsnN(fim) + '" stroke="' + T.ln + '" stroke-width="1.6" stroke-dasharray="6 6"/>'); });
  cab(0); if (rodape) cab(fim);
  it.forEach(function (m) {
    if (m.nota != null) { const cx = (xs[m.a] + xs[m.b]) / 2; p.push('<rect x="' + dsnN(cx - m.nw / 2) + '" y="' + dsnN(m.y - m.nh / 2) + '" width="' + dsnN(m.nw) + '" height="' + dsnN(m.nh) + '" rx="6" fill="' + T.cl[2] + '" stroke="' + T.ac[2] + '" stroke-width="1.8"/>' + dsnTexto(m.nl, cx, m.y, 12.5, T.tx)); return; }
    const xa = xs[m.a], xb = xs[m.b], dash = m.volta ? '7 5' : '';
    if (m.a === m.b) {
      const pts = [[xa, m.y - 11], [xa + 38, m.y - 11], [xa + 38, m.y + 11], [xa + 2, m.y + 11]]; p.push(dsnPoli(pts, T.tx, 2, true, dash));
      p.push(dsnTexto(m.l, xa + 48, m.y, fl, T.tx, { anc: 'start' })); return;
    }
    const dir = xb > xa ? 1 : -1, ya = m.y, tw = m.lw + 12, cx = (xa + xb) / 2, ty = ya - 11 - (m.l.length - 1) * 8;
    p.push(dsnPoli([[xa + dir * 2, ya], [xb - dir * 2, ya]], T.tx, 2, true, dash));
    p.push('<rect x="' + dsnN(cx - tw / 2) + '" y="' + dsnN(ya - 16 - m.l.length * 16 + 6) + '" width="' + dsnN(tw) + '" height="' + dsnN(m.l.length * 16 + 4) + '" rx="4" fill="' + T.bg + '" fill-opacity="0.92"/>' + dsnTexto(m.l, cx, ya - 8 - (m.l.length * 16) / 2 + 2, fl, T.tx));
  });
  return { w: W, h: H, svg: p.join(''), desc: 'Diagrama de sequência entre ' + atores.map(function (a) { return a.t; }).join(', ') + ': ' + msgs.slice(0, 8).map(function (m, i) { return (i + 1) + ') ' + atores[m.a].t + (m.volta ? ' responde a ' : ' para ') + atores[m.b].t + (m.t ? ': ' + m.t : ''); }).join('; ') + '.' };
}

// ---------------------------------------------------------------- cronograma (Gantt): só as datas informadas
// {"tipo":"cronograma","tarefas":[{"titulo":"Diagnóstico","inicio":"2026-03","fim":"2026-05","grupo":"Fase 1","responsavel":"CRAS","progresso":40}],
//  "marcos":[{"titulo":"Entrega","data":"2026-06-15"}]}   datas: 2026-03-15, 2026-03, 15/03/2026, 03/2026, 2026; ou números (1, 2, 3) com "unidade":"mês"
const DSY_MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
function dsyDia(y, m, d) { const t = Date.UTC(y, m - 1, d); const o = new Date(t); return o.getUTCFullYear() === y && o.getUTCMonth() === m - 1 && o.getUTCDate() === d ? t / 86400000 : null; }
function dsyTempo(v, fim) {
  if (v == null || v === '') return null; const s = String(v).trim(); let m, t = null, prox = null;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) { t = dsyDia(+m[1], +m[2], +m[3]); prox = t == null ? null : t + 1; }
  else if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s))) { t = dsyDia(+m[3], +m[2], +m[1]); prox = t == null ? null : t + 1; }
  else if ((m = /^(\d{4})-(\d{1,2})$/.exec(s)) || (m = /^(\d{1,2})\/(\d{4})$/.exec(s))) { const y = m[0].indexOf('/') > 0 ? +m[2] : +m[1], mo = m[0].indexOf('/') > 0 ? +m[1] : +m[2]; t = mo >= 1 && mo <= 12 ? dsyDia(y, mo, 1) : null; prox = t == null ? null : dsyDia(mo === 12 ? y + 1 : y, mo === 12 ? 1 : mo + 1, 1); }
  else if (/^\d{4}$/.test(s)) { t = dsyDia(+s, 1, 1); prox = dsyDia(+s + 1, 1, 1); }
  else if (/^\d{1,3}(\.\d+)?$/.test(s)) return { modo: 'n', t: +s, prox: +s + 1 };
  if (t == null || prox == null) return null;
  return { modo: 'd', t: t, prox: prox };
}
function dsyFmtDia(t) { const o = new Date(t * 86400000); return (o.getUTCDate() < 10 ? '0' : '') + o.getUTCDate() + '/' + (o.getUTCMonth() < 9 ? '0' : '') + (o.getUTCMonth() + 1); }
export function dsyCronograma(spec, T) {
  const K = dsyChaves(spec), fs = 13.5; let modo = null, ruim = false;
  const par = function (v, fim) { const r = dsyTempo(v, fim); if (!r) { ruim = true; return null; } if (modo && modo !== r.modo) ruim = true; modo = modo || r.modo; return r; };
  const tr = []; dsyLer(K.tarefas != null ? K.tarefas : K.atividades != null ? K.atividades : K.etapas).slice(0, 24).forEach(function (x) {
    if (x == null || typeof x !== 'object') return; const t = dsnTxt(x.titulo != null ? x.titulo : x.nome != null ? x.nome : x.texto, 70); if (!t) return;
    const ini = par(x.inicio != null ? x.inicio : x.de), fi = par(x.fim != null ? x.fim : x.ate); if (!ini || !fi) return;
    const a = ini.t, b = fi.prox; if (b <= a) { ruim = true; return; }
    const pr = x.progresso == null || x.progresso === '' ? null : Math.max(0, Math.min(100, +x.progresso)); 
    tr.push({ t: t, a: a, b: b, g: dsnTxt(x.grupo != null ? x.grupo : x.fase, 30), r: dsnTxt(x.responsavel != null ? x.responsavel : x.quem, 30), pr: pr != null && isFinite(pr) ? pr : null, datas: dsnTxt(x.inicio != null ? x.inicio : x.de, 14) + ' a ' + dsnTxt(x.fim != null ? x.fim : x.ate, 14) });
  });
  const mr = []; dsyLer(K.marcos).slice(0, 8).forEach(function (x) { if (x == null || typeof x !== 'object') return; const t = dsnTxt(x.titulo != null ? x.titulo : x.texto, 60), d = par(x.data != null ? x.data : x.inicio); if (t && d) mr.push({ t: t, a: d.t, datas: dsnTxt(x.data != null ? x.data : x.inicio, 14) }); });
  if (ruim || !modo || (tr.length + mr.length) < 2 || !tr.length) return null;
  let tmin = Infinity, tmax = -Infinity; tr.forEach(function (x) { tmin = Math.min(tmin, x.a); tmax = Math.max(tmax, x.b); }); mr.forEach(function (x) { tmin = Math.min(tmin, x.a); tmax = Math.max(tmax, x.a + (modo === 'n' ? 1 : 1)); });
  const AW = 560, ticks = [];
  if (modo === 'n') { tmin = Math.floor(tmin); tmax = Math.ceil(tmax); const un = dsnTxt(K.unidade, 12), cap = un ? un.charAt(0).toUpperCase() + un.slice(1) : 'Período', passo = Math.max(1, Math.ceil((tmax - tmin) / 14)); for (let v = tmin; v < tmax; v += passo) ticks.push({ t: v, c: v + 0.5, l: (tmax - tmin <= 10 && cap ? cap + ' ' : '') + dsnN(v) }); }
  else {
    const span = tmax - tmin, pd = function (d) { return d * AW / span; };
    const dias = [1, 2, 7, 14].filter(function (d) { return pd(d) >= 46; })[0];
    if (dias && span <= 120) { for (let v = tmin; v < tmax; v += dias) ticks.push({ t: v, c: v + dias / 2, l: dsyFmtDia(v), fim: Math.min(v + dias, tmax) }); }
    else {
      const o0 = new Date(tmin * 86400000), o1 = new Date((tmax - 1) * 86400000); let y = o0.getUTCFullYear(), m = o0.getUTCMonth() + 1; const y1 = o1.getUTCFullYear(), m1 = o1.getUTCMonth() + 1;
      const meses = (y1 - y) * 12 + (m1 - m) + 1, passo = [1, 2, 3, 6, 12].filter(function (k) { return meses / k <= 14; })[0] || 12; tmin = dsyDia(y, m, 1);
      for (let k = 0; k < meses; k += passo) { const yy = y + Math.floor((m - 1 + k) / 12), mm = (m - 1 + k) % 12 + 1; ticks.push({ t: dsyDia(yy, mm, 1), l: passo >= 12 ? String(yy) : DSY_MES[mm - 1] + '/' + String(yy).slice(2) }); }
      const ult = ticks[ticks.length - 1], uo = new Date(ult.t * 86400000); const uy = uo.getUTCFullYear(), um = uo.getUTCMonth() + 1; tmax = Math.max(tmax, dsyDia(um + passo > 12 ? uy + Math.floor((um - 1 + passo) / 12) : uy, (um - 1 + passo) % 12 + 1, 1));
      ticks.forEach(function (tk, i) { tk.fim = i + 1 < ticks.length ? ticks[i + 1].t : tmax; tk.c = (tk.t + tk.fim) / 2; });
    }
  }
  const span2 = tmax - tmin; ticks.forEach(function (tk) { if (tk.fim == null) tk.fim = tk.t + 1; });
  const LW = Math.min(280, Math.max(160, Math.max.apply(null, tr.concat(mr).map(function (x) { return dsnLarg(x.t, fs, true); })) + 24)), X = function (t) { return LW + (t - tmin) * AW / span2; };
  const grupos = []; tr.forEach(function (x) { if (x.g && grupos.indexOf(x.g) < 0) grupos.push(x.g); });
  const linhas = []; let ult = null;
  tr.forEach(function (x) { if (x.g && x.g !== ult) { linhas.push({ gr: x.g }); ult = x.g; } linhas.push({ x: x }); });
  if (mr.length) { linhas.push({ gr: 'Marcos' }); mr.forEach(function (x) { linhas.push({ m: x }); }); }
  const p = [], cab = 34; let y = cab;
  linhas.forEach(function (l) {
    if (l.gr) { l.h = 28; } else { const o = l.x || l.m; o.l = dsnQuebrar(o.t, LW - 20, fs, true); const sub = [l.x && l.x.r ? l.x.r : '', o.datas].filter(Boolean).join(' · ');
      o.sub = sub; l.h = Math.max(38, o.l.length * 17.5 + (sub ? 16 : 0) + 14); }
    l.y = y; y += l.h;
  });
  const H = y + 4, W = LW + AW + 16;
  linhas.forEach(function (l, i) { if (!l.gr && i % 2 === 0) p.push('<rect x="0" y="' + dsnN(l.y) + '" width="' + W + '" height="' + dsnN(l.h) + '" fill="' + T.cl[0] + '" fill-opacity="0.3"/>'); });
  ticks.forEach(function (tk) { const x = X(tk.t); p.push('<line x1="' + dsnN(x) + '" y1="' + cab + '" x2="' + dsnN(x) + '" y2="' + dsnN(H) + '" stroke="' + T.ln + '" stroke-opacity="0.35" stroke-width="1"/>' + dsnTexto([tk.l], X(tk.c), cab / 2, 11.5, T.mudo, { neg: true })); });
  p.push('<line x1="0" y1="' + cab + '" x2="' + W + '" y2="' + cab + '" stroke="' + T.ln + '" stroke-width="1.6"/>');
  const cor = function (g) { const k = grupos.indexOf(g); return k < 0 ? 0 : k % T.ac.length; };
  linhas.forEach(function (l) {
    if (l.gr) { const k = l.gr === 'Marcos' ? 3 : cor(l.gr); p.push('<rect x="6" y="' + dsnN(l.y + 8) + '" width="12" height="12" rx="3" fill="' + T.ac[k] + '"/>' + dsnTexto([l.gr], 26, l.y + 14, 14, T.ac[k], { neg: true, anc: 'start' })); return; }
    const o = l.x || l.m, cy = l.y + l.h / 2, ac = T.ac[l.x ? cor(l.x.g) : 3], cl = T.cl[l.x ? cor(l.x.g) : 3];
    p.push(dsnTexto(o.l, 14, cy - (o.sub ? 8 : 0), fs, T.tx, { neg: true, anc: 'start' }));
    if (o.sub) p.push(dsnTexto([o.sub], 14, cy + o.l.length * 8.775 + 2, 11.5, T.mudo, { anc: 'start' }));
    if (l.x) {
      const x0 = X(l.x.a), x1 = X(l.x.b), w = Math.max(6, x1 - x0);
      if (l.x.pr != null) p.push('<rect x="' + dsnN(x0) + '" y="' + dsnN(cy - 10) + '" width="' + dsnN(w) + '" height="20" rx="6" fill="' + cl + '" stroke="' + ac + '" stroke-width="1.8"/>' + (l.x.pr > 0 ? '<rect x="' + dsnN(x0) + '" y="' + dsnN(cy - 10) + '" width="' + dsnN(w * l.x.pr / 100) + '" height="20" rx="6" fill="' + ac + '"/>' : '') + (l.x.pr >= 55 && w > 54 ? dsnTexto([dsnN(l.x.pr) + '%'], x0 + w * l.x.pr / 200, cy, 11.5, T.bg, { neg: true }) : l.x.pr < 55 && w * (1 - l.x.pr / 100) > 44 ? dsnTexto([dsnN(l.x.pr) + '%'], x0 + w * (1 + l.x.pr / 100) / 2, cy, 11.5, T.tx, { neg: true }) : ''));
      else p.push('<rect x="' + dsnN(x0) + '" y="' + dsnN(cy - 10) + '" width="' + dsnN(w) + '" height="20" rx="6" fill="' + ac + '"/>');
    } else { const x = X(l.m.a); p.push('<polygon points="' + dsnN(x) + ',' + dsnN(cy - 11) + ' ' + dsnN(x + 11) + ',' + dsnN(cy) + ' ' + dsnN(x) + ',' + dsnN(cy + 11) + ' ' + dsnN(x - 11) + ',' + dsnN(cy) + '" fill="' + ac + '" stroke="' + T.bg + '" stroke-width="2"/>'); }
  });
  return { w: W, h: H, svg: p.join(''), desc: 'Cronograma com ' + tr.length + ' tarefas' + (mr.length ? ' e ' + mr.length + ' marcos' : '') + ': ' + tr.slice(0, 8).map(function (x) { return x.t + (x.datas ? ' (' + x.datas + ')' : ''); }).join('; ') + '.' };
}


// ---------------------------------------------------------------- raias (fluxo por responsável: cada etapa na raia de quem faz)
// {"tipo":"raias","raias":["Família","CRAS","CREAS"],"etapas":[{"id":"a","texto":"Procura o CRAS","raia":"Família","forma":"inicio|fim|acao|decisao|documento"}],
//  "ligacoes":[["a","b"],["b","c","sim"]]}   (sem "ligacoes", segue a ordem das etapas)
export function dsyRaias(spec, T) {
  const K = dsyChaves(spec), fs = 14, lh = fs * 1.3, raias = [];
  const addR = function (v) { if (v != null && typeof v === 'object') v = v.nome != null ? v.nome : v.titulo; const s = dsnTxt(v, 40); if (!s) return -1; for (let k = 0; k < raias.length; k++) if (raias[k].t.toLowerCase() === s.toLowerCase()) return k; if (raias.length >= 6) return -1; raias.push({ t: s }); return raias.length - 1; };
  dsyLer(K.raias != null ? K.raias : K.responsaveis).forEach(addR);
  const nos = [], vistos = {}; let rAnt = 0;
  dsyLer(K.etapas != null ? K.etapas : K.nos).slice(0, 24).forEach(function (x, i) {
    if (x == null || typeof x !== 'object') x = { texto: x };
    let id = String(x.id != null ? x.id : 'n' + i); if (vistos[id]) id += '_' + i; vistos[id] = 1;
    const texto = dsnTxt(x.texto != null ? x.texto : x.titulo, 80); if (!texto) return;
    let r = typeof x.raia === 'number' ? x.raia - 1 : addR(x.raia != null ? x.raia : x.responsavel); if (r == null || r < 0 || r >= raias.length) r = Math.min(rAnt, raias.length - 1); rAnt = r;
    let forma = String(x.forma || '').toLowerCase(); if (!/^(inicio|fim|acao|decisao|documento)$/.test(forma)) forma = /\?\s*$/.test(texto) ? 'decisao' : /^(in[ií]cio|come[cç]o)$/i.test(texto) ? 'inicio' : /^(fim|t[eé]rmino|encerramento)$/i.test(texto) ? 'fim' : 'acao';
    nos.push({ id: id, texto: texto, r: r, forma: forma, i: nos.length });
  });
  if (raias.length < 2 || nos.length < 2) return null;
  const idx = {}; nos.forEach(function (n) { idx[n.id] = n.i; });
  const arestas = [], vi = {};
  const lig = dsyLer(K.ligacoes).length ? dsyLer(K.ligacoes) : nos.slice(1).map(function (n, i) { return [nos[i].id, n.id]; });
  lig.slice(0, 60).forEach(function (l) {
    const de = Array.isArray(l) ? l[0] : l && l.de, pa = Array.isArray(l) ? l[1] : l && l.para, rot = Array.isArray(l) ? l[2] : l && l.rotulo; const a = idx[String(de)], b = idx[String(pa)];
    if (a == null || b == null || a === b || vi[a + '>' + b]) return; vi[a + '>' + b] = 1; arestas.push({ a: a, b: b, rot: rot ? dsnTxt(rot, 18) : '' });
  });
  const adj = nos.map(function () { return []; }), tem = {}; arestas.forEach(function (e, k) { adj[e.a].push(k); tem[e.b] = 1; });
  const est = nos.map(function () { return 0; });
  const dfs = function (u) { est[u] = 1; adj[u].forEach(function (k) { const v = arestas[k].b; if (est[v] === 1) arestas[k].volta = true; else if (est[v] === 0) dfs(v); }); est[u] = 2; };
  nos.forEach(function (n) { if (!tem[n.i] && est[n.i] === 0) dfs(n.i); }); nos.forEach(function (n) { if (est[n.i] === 0) dfs(n.i); });
  const dir = arestas.filter(function (e) { return !e.volta; }), cam = nos.map(function () { return 0; });
  for (let it = 0; it < nos.length + 1; it++) dir.forEach(function (e) { if (cam[e.b] < cam[e.a] + 1) cam[e.b] = cam[e.a] + 1; });
  nos.forEach(function (n) { n.c = cam[n.i]; const dec = n.forma === 'decisao', neg = n.forma === 'inicio' || n.forma === 'fim'; n.neg = neg; n.l = dsnQuebrar(n.texto, dec ? 100 : 126, fs, neg); n.w = 150; n.h = dec ? Math.max(84, n.l.length * lh + 50) : Math.max(48, n.l.length * lh + 20); });
  const NC = Math.max.apply(null, cam) + 1, colW = 196, LW = 118, pad = 30;
  const celas = {}; nos.forEach(function (n) { (celas[n.r + ':' + n.c] = celas[n.r + ':' + n.c] || []).push(n); });
  const alturaLaneBase = raias.map(function (_, r) { let m = 0; for (let c = 0; c < NC; c++) { const L = celas[r + ':' + c]; if (L) m = Math.max(m, L.reduce(function (s, n) { return s + n.h; }, 0) + 16 * (L.length - 1)); } return Math.max(112, m + 2 * pad); });
  const topo = []; let y = 0; raias.forEach(function (_, r) { topo[r] = y; y += alturaLaneBase[r]; });
  const W = LW + NC * colW + 14, H = y, p = [];
  Object.keys(celas).forEach(function (k) { const L = celas[k], r = +k.split(':')[0], c = +k.split(':')[1], tot = L.reduce(function (s, n) { return s + n.h; }, 0) + 16 * (L.length - 1); let yy = topo[r] + (alturaLaneBase[r] - tot) / 2; L.forEach(function (n) { n.x = LW + c * colW + colW / 2; n.y = yy + n.h / 2; yy += n.h + 16; }); });
  raias.forEach(function (r, i) {
    const ac = T.ac[i % T.ac.length], cl = T.cl[i % T.cl.length];
    p.push('<rect x="0" y="' + dsnN(topo[i]) + '" width="' + W + '" height="' + dsnN(alturaLaneBase[i]) + '" fill="' + cl + '" fill-opacity="' + (i % 2 ? 0.28 : 0.5) + '" stroke="' + T.ln + '" stroke-width="1.2"/><rect x="0" y="' + dsnN(topo[i]) + '" width="' + LW + '" height="' + dsnN(alturaLaneBase[i]) + '" fill="' + ac + '"/>' + dsnTexto(dsnQuebrar(r.t, LW - 20, 14, true), LW / 2, topo[i] + alturaLaneBase[i] / 2, 14, T.bg, { neg: true }));
  });
  const rotulo = function (a, b, t) { if (!t) return; const w = dsnLarg(t, 12, true) + 12, x = a[0] + (b[0] === a[0] ? 0 : Math.sign(b[0] - a[0]) * Math.min(26, Math.abs(b[0] - a[0]) / 2)), yy = a[1] + (b[0] === a[0] ? Math.sign(b[1] - a[1]) * 22 : 0) - (b[0] === a[0] ? 0 : 13); p.push('<rect x="' + dsnN(x - w / 2) + '" y="' + dsnN(yy - 9) + '" width="' + dsnN(w) + '" height="18" rx="9" fill="' + T.bg + '" stroke="' + T.ln + '" stroke-width="1"/>' + dsnTexto([t], x, yy, 12, T.tx, { neg: true })); };
  arestas.forEach(function (e) {
    const s = nos[e.a], t = nos[e.b], ex = s.x + s.w / 2, tx = t.x - t.w / 2; let pts;
    if (e.volta || t.c <= s.c) {
      if (t.c === s.c && !e.volta) { const dn = t.y > s.y; pts = [[s.x, s.y + (dn ? 1 : -1) * s.h / 2], [t.x, t.y + (dn ? -1 : 1) * t.h / 2]]; }
      else { const lane = Math.min(s.r, t.r), ch = topo[lane] + 9; pts = [[s.x, s.y - s.h / 2], [s.x, ch], [t.x, ch], [t.x, t.y - t.h / 2]]; }
    } else if (t.c === s.c + 1) { const m = (ex + tx) / 2; pts = Math.abs(s.y - t.y) < 0.5 ? [[ex, s.y], [tx, t.y]] : [[ex, s.y], [m, s.y], [m, t.y], [tx, t.y]]; }
    else { const ch = t.r > s.r ? topo[s.r] + alturaLaneBase[s.r] - 9 : topo[s.r] + 9, x1 = ex + 18, x2 = tx - 18; pts = [[ex, s.y], [x1, s.y], [x1, ch], [x2, ch], [x2, t.y], [tx, t.y]]; }
    p.push(dsnPoli(pts, T.ln, 2, true, e.volta ? '7 5' : '')); if (e.rot && pts.length > 2 && pts[1][0] === pts[2][0] && Math.abs(pts[2][1] - pts[1][1]) > 40) rotulo(pts[1], pts[2], e.rot); else rotulo(pts[0], pts[1], e.rot);
  });
  nos.forEach(function (n) {
    const x = n.x, yy = n.y, w = n.w, h = n.h, ac = T.ac, cl = T.cl; let f;
    if (n.forma === 'inicio' || n.forma === 'fim') f = dsnCaixa(x, yy, w, h, n.forma === 'inicio' ? ac[1] : ac[0], 'none', h / 2, 0);
    else if (n.forma === 'decisao') f = '<polygon points="' + [[x, yy - h / 2], [x + w / 2, yy], [x, yy + h / 2], [x - w / 2, yy]].map(function (z) { return dsnN(z[0]) + ',' + dsnN(z[1]); }).join(' ') + '" fill="' + cl[2] + '" stroke="' + ac[2] + '" stroke-width="2"/>';
    else if (n.forma === 'documento') f = dsnCaixa(x, yy, w, h, cl[4], ac[4], 4, 2) + '<path d="M' + dsnN(x + w / 2 - 14) + ' ' + dsnN(yy - h / 2) + ' v14 h14" fill="none" stroke="' + ac[4] + '" stroke-width="1.6"/>';
    else f = dsnCaixa(x, yy, w, h, T.bg, ac[n.r % ac.length], 8, 2);
    p.push(f + dsnTexto(n.l, x, yy, fs, n.neg ? T.bg : T.tx, { neg: n.neg }));
  });
  return { w: W, h: H, svg: p.join(''), desc: 'Fluxo em ' + raias.length + ' raias (' + raias.map(function (r) { return r.t; }).join(', ') + '), com ' + nos.length + ' etapas: ' + nos.slice(0, 8).map(function (n) { return raias[n.r].t + ': ' + n.texto; }).join('; ') + '.' };
}


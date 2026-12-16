// Rota pelas vias principais (v0.88.0). Entra no mapa pelo marcador /*__VIASROTA__*/ do gabarito, junto da comparação entre dois bairros.
// Usa SÓ as vias que o mapa já traz (FIS.v: tronco, primária e secundária do OpenStreetMap, ODbL). Rua de bairro não está no export:
// a rota vai de via principal em via principal, não porta a porta, e não conhece sentido único nem proibição de conversão. Sem rede, sem IA.
var VGR = null, ROTAS_VIAS = new Map();
function vgGrafo() {
  if (VGR) return VGR;
  const G = 0.03, idx = new Map(), nx = [], ny = [], adj = [];                    // grade de 30 m: vértices de vias diferentes que se encontram viram o mesmo nó
  const no = (x, y) => { const k = Math.round(x / G) + "," + Math.round(y / G); let i = idx.get(k); if (i == null) { i = nx.length; idx.set(k, i); nx.push(x); ny.push(y); adj.push([]); } return i; };
  const FV = (typeof FIS !== "undefined" && FIS && FIS.v) || [], KMP = FIS ? FIS.km : 0.0011132, C = FIS ? FIS.c : [0, 0];
  const PESO = [1, 1.15, 1.3];                                                    // tronco, primária, secundária: via maior custa um pouco menos por km
  FV.forEach((v) => {
    if (v[2]) return;                                                             // túnel ou bueiro não leva carro
    const p = v[4]; let ant = null;
    for (let i = 0; i + 1 < p.length; i += 2) {
      const x = (p[i] - C[0]) * KMP, y = -(p[i + 1] - C[1]) * KMP, n = no(x, y);
      if (ant !== null && ant !== n) {
        const d = Math.hypot(nx[n] - nx[ant], ny[n] - ny[ant]), w = d * (PESO[v[0]] || 1.3);
        adj[ant].push({ a: n, d: d, w: w, nome: v[3] || "", cl: v[0] }); adj[n].push({ a: ant, d: d, w: w, nome: v[3] || "", cl: v[0] });
      }
      ant = n;
    }
  });
  const comp = new Array(nx.length).fill(-1), tam = [];                          // componentes ligadas: a rota só usa a maior (as outras são pedaços soltos do recorte)
  for (let s = 0; s < nx.length; s++) {
    if (comp[s] >= 0) continue; const id = tam.length; let n = 0; const pilha = [s]; comp[s] = id;
    while (pilha.length) { const u = pilha.pop(); n++; adj[u].forEach((e) => { if (comp[e.a] < 0) { comp[e.a] = id; pilha.push(e.a); } }); }
    tam.push(n);
  }
  let grande = 0; tam.forEach((n, i) => { if (n > tam[grande]) grande = i; });
  VGR = { nx: nx, ny: ny, adj: adj, comp: comp, grande: grande, n: nx.length, nNos: tam[grande] || 0 };
  return VGR;
}
function vgDentro(x, y, m) {
  const em = (anel) => { let d = false; for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) { const a = anel[i], b = anel[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) d = !d; } return d; };
  return m.partesP.some(em) && !(m.furos || []).some((f) => em(f.anel));
}
function vgEntrada(m) {                                                          // via principal mais próxima do ponto de rótulo, de preferência dentro do próprio bairro
  const g = vgGrafo(); let mel = null, melFora = null;
  for (let i = 0; i < g.n; i++) {
    if (g.comp[i] !== g.grande) continue;
    const d = Math.hypot(g.nx[i] - m.rx, g.ny[i] - m.ry);
    if (!melFora || d < melFora.d) melFora = { no: i, d: d, dentro: false };
    if ((!mel || d < mel.d) && vgDentro(g.nx[i], g.ny[i], m)) mel = { no: i, d: d, dentro: true };
  }
  return mel || melFora;
}
function rotaVias(a, b) {
  if (!a || !b || a === b) return null;
  const k = a.id + ">" + b.id; if (ROTAS_VIAS.has(k)) return ROTAS_VIAS.get(k);
  const g = vgGrafo(), ea = vgEntrada(a), eb = vgEntrada(b); let r = null;
  if (ea && eb) {
    const dist = new Float64Array(g.n).fill(Infinity), de = new Int32Array(g.n).fill(-1), via = new Array(g.n).fill(null), feito = new Uint8Array(g.n);
    dist[ea.no] = 0;
    for (;;) {
      let u = -1, mu = Infinity; for (let i = 0; i < g.n; i++) if (!feito[i] && dist[i] < mu) { mu = dist[i]; u = i; }
      if (u < 0 || u === eb.no) break; feito[u] = 1;
      g.adj[u].forEach((e) => { const nd2 = dist[u] + e.w; if (nd2 < dist[e.a] - 1e-12) { dist[e.a] = nd2; de[e.a] = u; via[e.a] = e; } });
    }
    if (dist[eb.no] < Infinity) {
      const nos = [eb.no], arestas = []; for (let u = eb.no; u !== ea.no; u = de[u]) { arestas.unshift(via[u]); nos.unshift(de[u]); }
      const trechos = []; arestas.forEach((e) => { const t = trechos[trechos.length - 1], nome = e.nome || "via sem nome"; if (t && t.nome === nome) t.km += e.d; else trechos.push({ nome: nome, km: e.d, cl: e.cl }); });
      const kmVia = arestas.reduce((s, e) => s + e.d, 0);
      r = { km: kmVia, kmTotal: kmVia + ea.d + eb.d, trechos: trechos, pts: nos.map((i) => [g.nx[i], g.ny[i]]), ea: ea, eb: eb };
    }
  }
  ROTAS_VIAS.set(k, r); return r;
}
function htmlRotaVias(a, b) {
  const r = rotaVias(a, b), aviso = '<div class="dica">Rota estimada só pelas <b>vias principais</b> (tronco, primária e secundária) do OpenStreetMap: rua de bairro não está no mapa, sentido único e proibições de conversão não são considerados, e o início e o fim saem do ponto de rótulo do bairro. Use como ideia do trajeto e confira num app de rotas.</div>';
  if (!r) return '<div class="viz"><h3>Rota pelas vias principais</h3><div class="nota">Não achei ligação entre as vias principais destes dois bairros neste mapa.</div>' + aviso + "</div>";
  const longos = r.trechos.filter((t) => t.km >= 0.25), outros = r.trechos.length - longos.length;
  const lista = longos.slice(0, 9).map((t) => "<li><b>" + esc(t.nome) + "</b> · " + nd(t.km, 1) + " km</li>").join("");
  const entrada = (e, m) => (e.dentro ? "" : " " + esc(m.nomeCurto) + " não tem via principal no desenho: a entrada fica a ≈ " + nd(e.d, 1) + " km do ponto de rótulo.");
  return '<div class="viz"><h3>Rota pelas vias principais <small>≈ ' + nd(r.km, 1) + " km de via" + (r.ea.d + r.eb.d > 0.05 ? " (+ ≈ " + nd(r.ea.d + r.eb.d, 1) + " km até o ponto de rótulo)" : "") + '</small></h3>'
    + (lista ? '<ol class="rota-vias">' + lista + "</ol>" : '<div class="nota">As duas entradas ficam na mesma via ou muito perto uma da outra.</div>') + (outros > 0 && lista ? '<div class="dica">Mais ' + outros + " trechos curtos ou sem nome no meio do caminho.</div>" : "")
    + (entrada(r.ea, a) || entrada(r.eb, b) ? '<div class="dica">' + (entrada(r.ea, a) + entrada(r.eb, b)).trim() + "</div>" : "") + aviso + "</div>";
}
function desenhaRotaVias(a, b, z) {
  const r = rotaVias(a, b); if (!r) return;
  const alt = z == null ? 0.05 : z, ps = r.pts.map((q) => proj(q[0], q[1], alt));
  if (ps.some((p) => p[2] <= 0)) return;
  const lig = (m, e, p0) => { const pm = proj(m.rx, m.ry, alt), pe = p0; if (pm[2] <= 0) return; cr.setLineDash([4, 5]); cr.beginPath(); cr.moveTo(pm[0], pm[1]); cr.lineTo(pe[0], pe[1]); cr.lineWidth = 2; cr.strokeStyle = "#7dd3fc"; cr.stroke(); cr.setLineDash([]); };
  cr.save(); cr.lineJoin = "round"; cr.lineCap = "round";
  lig(a, r.ea, ps[0]); lig(b, r.eb, ps[ps.length - 1]);
  cr.beginPath(); ps.forEach((p, i) => { if (i) cr.lineTo(p[0], p[1]); else cr.moveTo(p[0], p[1]); });
  cr.lineWidth = 8; cr.strokeStyle = "rgba(7,17,14,0.8)"; cr.stroke(); cr.lineWidth = 4; cr.strokeStyle = "#7dd3fc"; cr.stroke();
  cr.restore();
}

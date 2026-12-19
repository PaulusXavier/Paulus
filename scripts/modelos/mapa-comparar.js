// Vizinhos, comparação entre dois bairros, distribuição na legenda e link da vista do mapa 3D de Boa Vista (v0.79.0).
// Embutido no mapa pelo gerador (scripts/montar-mapa-boa-vista.mjs, marcador COMPARAR do gabarito) e executado no mesmo script, então enxerga
// M, METRICAS, selecionar, proj, cr, sujo... Nada aqui usa rede e nada é gravado no navegador. Só contagens e indicadores por bairro: nenhum dado de pessoa.
// Os nomes usam var/function de propósito: o mapa chama legenda() e selecionar() antes deste trecho rodar.

var COMP = { b: null, escolhendo: false };                 // comparação: o A é o bairro escolhido (selecionado); o B fica aqui
var VIZ = null;                                            // vizinhos (calculados na primeira vez que alguém pede)
var COR_A = "#ffca6b", COR_B = "#6ee7b7";

// ---------------------------------------------------------------- vizinhos pelos contornos
function ptSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
function amostrasContorno(m, passo) {                       // pontos ao longo do contorno, cada um com o pedaço (km) que representa
  const o = [];
  m.partesP.forEach((r) => {
    for (let i = 0; i < r.length; i++) {
      const a = r[i], c = r[(i + 1) % r.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.max(1, Math.ceil(L / passo));
      for (let k = 0; k < n; k++) o.push([a[0] + (c[0] - a[0]) * k / n, a[1] + (c[1] - a[1]) * k / n, L / n]);
    }
  });
  return o;
}
function distAoContorno(pt, m) {
  let d = 1e9;
  m.partesP.forEach((r) => { for (let i = 0; i < r.length; i++) { const a = r[i], c = r[(i + 1) % r.length], x = ptSeg(pt[0], pt[1], a[0], a[1], c[0], c[1]); if (x < d) d = x; } });
  return d;
}
function caixaDe(m) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  m.partesP.forEach((r) => r.forEach((q) => { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }));
  return [x0, y0, x1, y1];
}
// Vizinho = os contornos andam juntos por 100 m ou mais, com 50 m de tolerância (cada contorno do OpenStreetMap foi simplificado sozinho).
// O trecho em comum é a média dos dois sentidos, então a relação é simétrica. Não é a lista oficial da Prefeitura.
function calcularVizinhos() {
  const TOL = 0.05, MIN = 0.1, S = M.map((m) => amostrasContorno(m, 0.04)), BB = M.map(caixaDe), dir = M.map(() => new Map());
  for (let i = 0; i < M.length; i++) for (let j = 0; j < M.length; j++) {
    if (i === j) continue;
    const A = BB[i], B = BB[j];
    if (A[0] > B[2] + TOL || B[0] > A[2] + TOL || A[1] > B[3] + TOL || B[1] > A[3] + TOL) continue;
    let km = 0;
    S[i].forEach((s) => { if (s[0] < B[0] - TOL || s[0] > B[2] + TOL || s[1] < B[1] - TOL || s[1] > B[3] + TOL) return; if (distAoContorno(s, M[j]) <= TOL) km += s[2]; });
    if (km > 0) dir[i].set(j, km);
  }
  VIZ = new Map(); M.forEach((m) => VIZ.set(m.id, []));
  for (let i = 0; i < M.length; i++) for (let j = i + 1; j < M.length; j++) {
    const km = ((dir[i].get(j) || 0) + (dir[j].get(i) || 0)) / 2;
    if (km >= MIN) { VIZ.get(M[i].id).push({ m: M[j], km: km }); VIZ.get(M[j].id).push({ m: M[i], km: km }); }
  }
  VIZ.forEach((l) => l.sort((a, b) => b.km - a.km || a.m.nome.localeCompare(b.m.nome, "pt-BR")));
}
function vizinhosDe(m) { if (!VIZ) calcularVizinhos(); return VIZ.get(m.id) || []; }
function divisaEntre(a, b) { const v = vizinhosDe(a).find((x) => x.m === b); return v ? v.km : 0; }
function distanciaKm(a, b) { return Math.hypot(a.rx - b.rx, a.ry - b.ry); }          // linha reta entre os pontos de rótulo (≈), não é rota
// Caminho por bairros vizinhos (v0.86.0): o menor encadeamento de divisas entre A e B, somando a linha reta de um ponto de rótulo ao próximo (Dijkstra).
// NÃO é rota de ruas (o mapa não traz a malha viária): mostra por quais bairros se passa e quanto é, no mínimo, em linha reta de um centro ao outro.
var ARVORES = new Map(), CAMINHOS = new Map();
function arvoreDe(a) {                                       // menores distâncias de A a todos os bairros ligados por divisa (Dijkstra)
  if (ARVORES.has(a.id)) return ARVORES.get(a.id);
  const dist = new Map([[a, 0]]), de = new Map(), feito = new Set();
  for (;;) {
    let u = null; dist.forEach((d, m) => { if (!feito.has(m) && (u === null || d < dist.get(u))) u = m; });
    if (u === null) break;
    feito.add(u);
    vizinhosDe(u).forEach((v) => { const nd2 = dist.get(u) + distanciaKm(u, v.m); if (!dist.has(v.m) || nd2 < dist.get(v.m) - 1e-9) { dist.set(v.m, nd2); de.set(v.m, u); } });
  }
  const r = { dist: dist, de: de }; ARVORES.set(a.id, r); return r;
}
function caminhoEntre(a, b) {
  if (!a || !b || a === b) return null;
  const chaveC = a.id + ">" + b.id; if (CAMINHOS.has(chaveC)) return CAMINHOS.get(chaveC);
  const t = arvoreDe(a); let r = null;
  if (t.dist.has(b)) { r = { bairros: [b], km: t.dist.get(b) }; for (let x = b; x !== a; x = t.de.get(x)) r.bairros.unshift(t.de.get(x)); }
  CAMINHOS.set(chaveC, r); return r;
}
// Unidade mais próxima (v0.87.0): para cada tipo (CRAS, CREAS, CAPS, UBS...), o bairro com unidade ligada que está mais perto pelo encadeamento de divisas.
// Só usa o que o mapa já tem (unidades públicas do diretório ligadas ao bairro pelo nome): não é endereço exato, não é rota e o diretório não é completo.
var PROX_TIPOS = [["CRAS", "cras"], ["CREAS", "creas"], ["CAPS", "caps"], ["UBS", "ubs"], ["Hospital", "hospitais"], ["Delegacia", "delegacias"], ["Abrigo", "abrigos"]], PROX = null;
function tiposProx() {
  if (!PROX) PROX = PROX_TIPOS.map((t) => { const r = dtCalcular(M, [], DADOS.eqGrupos, t[1]); return { rot: t[0], q: t[1], por: r.por }; });
  return PROX;
}
function proximaDe(m, tipo) {
  const por = tipo.por, aqui = por.get(m.id);
  if (aqui) return { b: m, km: 0, aqui: true, itens: aqui.itens, n: aqui.n };
  const t = arvoreDe(m); let melhor = null;
  M.forEach((b) => { if (!por.has(b.id) || !t.dist.has(b)) return; const km = t.dist.get(b); if (!melhor || km < melhor.km - 1e-9) melhor = { b: b, km: km, aqui: false }; });
  if (melhor) { const d = por.get(melhor.b.id); melhor.itens = d.itens; melhor.n = d.n; melhor.meio = caminhoEntre(m, melhor.b).bairros.length - 2; }
  return melhor;
}
function htmlProximas(m) {
  const linhas = tiposProx().map((t) => {
    const r = proximaDe(m, t);
    if (!r) return '<div class="prox-l"><b>' + esc(t.rot) + '</b><span>nenhuma unidade ligada a bairro do mapa</span></div>';
    const nomes = r.itens.slice(0, 2).map((i) => esc(i.e[0])).join("; ") + (r.n > 2 ? " e mais " + (r.n - 2) : "");
    if (r.aqui) return '<div class="prox-l"><b>' + esc(t.rot) + '</b><span>neste bairro (' + r.n + "): " + nomes + "</span></div>";
    return '<div class="prox-l"><b>' + esc(t.rot) + '</b><span><button type="button" data-cmp="' + esc(r.b.id) + '" title="Comparar e mostrar o caminho até ' + esc(r.b.nome) + '">' + esc(r.b.nomeCurto) + "</button> · ≈ " + nd(r.km, 1) + " km"
      + (r.meio > 0 ? " · " + r.meio + (r.meio === 1 ? " bairro" : " bairros") + " no meio" : " · divisa") + ": " + nomes + "</span></div>";
  }).join("");
  return '<div class="viz"><h3>Unidade mais próxima <small>pelos bairros vizinhos</small></h3>' + linhas
    + '<div class="dica">Distância em linha reta entre pontos de rótulo, somada de divisa em divisa (≈, não é rota). Vale só para unidades do diretório ligadas a um bairro com contorno; o diretório não é completo. Toque no bairro para ver o caminho.</div></div>';
}

// ---------------------------------------------------------------- diferença entre dois valores
function diferencaAB(a, b, tipo) {
  if (a == null || b == null) return "sem dado para comparar";
  if (tipo === "pp") { const d = b - a; return Math.abs(d) < 0.05 ? "iguais" : (d > 0 ? "B" : "A") + " +" + nd(Math.abs(d), 1) + " p.p."; }
  if (a === b) return "iguais";
  if (a <= 0 || b <= 0) return (b > a ? "B" : "A") + " tem mais";
  return (b > a ? "B" : "A") + " ×" + nd(Math.max(a, b) / Math.min(a, b), 1);
}
var LINHAS_COMP = [
  ["Moradores (Censo 2022)", (m) => m.pop, (v) => nf(v), "abs"],
  ["Habitantes por km²", (m) => m.dpop, (v) => nf(v), "abs"],
  ["Domicílios", (m) => m.dom, (v) => nf(v), "abs"],
  ["Área do contorno (≈)", (m) => m.areaKm2, (v) => nd(v, 1) + " km²", "abs"],
  ["Crianças (0 a 14 anos)", (m) => m.c14, (v) => nd(v, 1) + "%", "pp"],
  ["60 anos ou mais", (m) => m.i60, (v) => nd(v, 1) + "%", "pp"],
  ["Alfabetizados (15 anos ou mais)", (m) => m.alf, (v) => nd(v, 1) + "%", "pp"],
  ["Domicílios com água da rede", (m) => m.agua, (v) => nd(v, 1) + "%", "pp"],
  ["Domicílios com esgoto na rede", (m) => m.esg, (v) => nd(v, 1) + "%", "pp"],
  ["Domicílios com lixo coletado", (m) => m.lixo, (v) => nd(v, 1) + "%", "pp"],
  ["Renda média do responsável", (m) => m.renda, (v) => fmtRs(v), "abs"],
  ["Lugares mapeados (OpenStreetMap)", (m) => m.tot, (v) => nf(v), "abs"],
  ["Equipamentos no diretório", (m) => (m.eq ? m.eq.length : null), (v) => nf(v), "abs"]
];

// ---------------------------------------------------------------- ficha: vizinhos e comparação
function htmlVizComp(m) {
  const viz = vizinhosDe(m);
  let h = '<div class="viz"><h3>Vizinhos <small>divisa calculada pelos contornos do mapa</small></h3>';
  h += viz.length ? '<div class="chips">' + viz.map((x) => '<span class="chip2"><button type="button" data-viz="' + esc(x.m.id) + '" title="Abrir a ficha de ' + esc(x.m.nome) + '">' + esc(x.m.nomeCurto) + " · " + nd(x.km, 1) + ' km</button><button type="button" class="cx" data-cmp="' + esc(x.m.id) + '" aria-label="Comparar ' + esc(m.nomeCurto) + " com " + esc(x.m.nomeCurto) + '" title="Comparar com ' + esc(x.m.nome) + '">⇄</button></span>').join("") + "</div>"
    : '<div class="dica">Nenhum bairro faz divisa com este contorno no desenho.</div>';
  h += '<div class="dica">Número ao lado do nome: trecho de divisa em comum (≈). Não é a lista oficial da Prefeitura.</div></div>';
  return h + htmlProximas(m) + htmlComparar(m);
}
function htmlCaminho(a, b) {
  const c = caminhoEntre(a, b);
  if (!c) return '<div class="nota">Não há encadeamento de bairros vizinhos entre os dois neste desenho (um deles fica isolado, como zona rural ou área separada pelo rio).</div>';
  if (c.bairros.length <= 2) return "";
  return '<div class="viz"><h3>Caminho por bairros vizinhos <small>' + (c.bairros.length - 2) + (c.bairros.length === 3 ? " bairro" : " bairros") + " no meio · ≈ " + nd(c.km, 1) + ' km</small></h3><div class="chips">'
    + c.bairros.map((m, i) => (i ? '<span aria-hidden="true">→</span>' : "") + '<span class="chip2"><button type="button" data-viz="' + esc(m.id) + '" title="Abrir a ficha de ' + esc(m.nome) + '">' + esc(m.nomeCurto) + "</button></span>").join("")
    + '</div><div class="dica">Menor sequência de bairros que fazem divisa, somando a linha reta entre os pontos de rótulo. <b>Não é rota de ruas</b>: o mapa não traz a malha viária. Para ir de fato, use um app de rotas.</div></div>';
}
function htmlComparar(a) {
  const b = COMP.b;
  const opcoes = M.slice().sort((x, y) => x.nome.localeCompare(y.nome, "pt-BR")).filter((x) => x !== a).map((x) => '<option value="' + esc(x.id) + '"' + (b === x ? " selected" : "") + ">" + esc(x.nome) + "</option>").join("");
  const sel = '<select id="cmpSel" aria-label="Escolher o bairro B para comparar"><option value="">' + (b ? "Trocar o bairro B…" : "Escolher o bairro B…") + "</option>" + opcoes + "</select>";
  if (!b) {
    return '<div class="viz"><h3>Comparar com outro bairro</h3><div class="cmp-esc">' + sel + '<button type="button" class="btn" id="cmpMapa">No mapa</button></div>'
      + (COMP.escolhendo ? '<div class="nota">Toque em outro bairro no mapa para ser o B. Esc cancela. <button type="button" class="btn" id="cmpCancela">Cancelar</button></div>' : "") + "</div>";
  }
  const dist = distanciaKm(a, b), div = divisaEntre(a, b);
  let h = '<div class="cmp"><h3>Comparar</h3><div class="cmp-cab"><span class="tagA">A</span><b>' + esc(a.nome) + '</b><span class="tagB">B</span><b>' + esc(b.nome) + "</b></div>"
    + '<div class="cmp-esc">' + sel + '<button type="button" class="btn" id="cmpTroca">⇄ Trocar</button><button type="button" class="btn" id="cmpFecha">Fechar</button></div>'
    + '<div class="nota">Distância em linha reta entre os pontos de rótulo: ≈ ' + nd(dist, 1) + " km (não é rota). " + (div > 0 ? "Fazem divisa (≈ " + nd(div, 1) + " km em comum)." : "Não fazem divisa neste desenho.") + "</div>" + htmlCaminho(a, b) + (typeof htmlRotaVias === "function" ? htmlRotaVias(a, b) : "");
  LINHAS_COMP.forEach((l) => {
    const va = l[1](a), vb = l[1](b), tipo = l[3], mx = tipo === "pp" ? 100 : Math.max(va || 0, vb || 0) || 1;
    const lado = (v, cls, nome) => '<div class="cmp-v"><span class="tag' + cls + '" aria-hidden="true">' + cls + '</span><span class="num">' + (v == null ? "sem dado" : esc(l[2](v))) + '</span><div class="barra ' + cls.toLowerCase() + '" role="img" aria-label="' + esc(nome + ": " + (v == null ? "sem dado" : l[2](v))) + '"><i style="width:' + (v == null ? 0 : Math.max(1.5, Math.min(100, 100 * v / mx)).toFixed(1)) + '%"></i></div></div>';
    h += '<div class="cmp-l"><div class="cmp-r">' + esc(l[0]) + "<em>" + esc(diferencaAB(va, vb, tipo)) + "</em></div>" + lado(va, "A", a.nome) + lado(vb, "B", b.nome) + "</div>";
  });
  const cat = (rot, x, y) => '<div class="cmp-l"><div class="cmp-r">' + esc(rot) + '</div><div class="cmp-t"><span class="tagA">A</span> ' + esc(x) + '</div><div class="cmp-t"><span class="tagB">B</span> ' + esc(y) + "</div></div>";
  h += cat("Zona (divisão histórica, Censo 2000)", a.zona || "não consta", b.zona || "não consta");
  TERR.forEach((c) => { const nome = (m) => (m.terr && m.terr[c.id] ? c.itens[m.terr[c.id] - 1].nome : "não consta na lista"); h += cat(c.nome, nome(a), nome(b)); });
  return h + '<div class="dica">Barras: do zero ao maior valor dos dois bairros; nas porcentagens, de 0 a 100%. Sem dado não vira zero. São totais e indicadores por bairro, nunca de pessoas.</div></div>';
}

// ---------------------------------------------------------------- estado da comparação
function refazFicha() { if (aba !== "ficha") irParaAba("ficha"); else renderAba(); }
function enquadrarPar(a, b) {                              // câmera que cabe os dois bairros na parte livre do mapa (a ficha fica à direita)
  if (jogoMapa) return;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  [a, b].forEach((m) => m.partesP.forEach((r) => r.forEach((q) => { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); })));
  const w = Math.max(4, (x1 - x0) * 1.8), h = Math.max(4, (y1 - y0) * 2.7);
  mexeu = true;
  alvoCam = { tx: (x0 + x1) / 2, ty: (y0 + y1) / 2, dist: clamp(Math.max(w * H / (2 * TANV * LW), h * H / (2 * TANV * LH)), 6, distAjuste) };
}
function definirComp(b, enquadra) {
  const a = selecionado; if (!a || !b || b === a) return;
  COMP.b = b; COMP.escolhendo = false; sujo = true;
  if (enquadra !== false && focar) enquadrarPar(a, b);
  refazFicha(); marcaDist();
}
function fecharComp() { COMP.b = null; COMP.escolhendo = false; sujo = true; refazFicha(); marcaDist(); }
function comparaClique(m) {                                // chamado por selecionar(): no modo "No mapa" o bairro tocado vira o B
  if (!COMP.escolhendo) return false;
  if (!m) { COMP.escolhendo = false; refazFicha(); return true; }
  if (m === selecionado) return true;
  definirComp(m); return true;
}
function comparaAoSelecionar(m) {                          // o B não pode ser o próprio A; "Ver a cidade" encerra a comparação
  if (!m) { COMP.b = null; COMP.escolhendo = false; } else if (m === COMP.b) COMP.b = null;
}
function desenhaComparacao() {
  if (!selecionado || !COMP.b) return;
  const a = selecionado, b = COMP.b;
  cr.save(); cr.lineJoin = "round"; cr.lineCap = "round";
  const z = b.h + b.lift + 0.004;
  b.partesP.concat((b.furos || []).map((f) => f.anel)).forEach((r) => {
    cr.beginPath(); let ok = true;
    for (let i = 0; i < r.length; i++) { const p = proj(r[i][0], r[i][1], z); if (p[2] <= 0) { ok = false; break; } if (i) cr.lineTo(p[0], p[1]); else cr.moveTo(p[0], p[1]); }
    if (!ok) return; cr.closePath();
    cr.lineWidth = 6; cr.strokeStyle = "rgba(7,17,14,0.7)"; cr.stroke(); cr.lineWidth = 3; cr.strokeStyle = COR_B; cr.stroke();
  });
  const pa = proj(a.rx, a.ry, a.h + a.lift + 0.03), pb = proj(b.rx, b.ry, b.h + b.lift + 0.03);
  const cam = caminhoEntre(a, b);
  if (cam && cam.bairros.length > 2) {                       // caminho por bairros vizinhos: linha contínua dourada passando pelos pontos de rótulo
    const ps = cam.bairros.map((m) => proj(m.rx, m.ry, m.h + m.lift + 0.03));
    if (ps.every((p) => p[2] > 0)) {
      cr.beginPath(); ps.forEach((p, i) => { if (i) cr.lineTo(p[0], p[1]); else cr.moveTo(p[0], p[1]); });
      cr.lineWidth = 7; cr.strokeStyle = "rgba(7,17,14,0.75)"; cr.stroke(); cr.lineWidth = 3.4; cr.strokeStyle = "#ffd166"; cr.stroke();
      ps.slice(1, -1).forEach((p, i) => { cr.beginPath(); cr.arc(p[0], p[1], 5, 0, 6.2832); cr.fillStyle = "#ffd166"; cr.fill(); cr.lineWidth = 2; cr.strokeStyle = "rgba(7,17,14,0.85)"; cr.stroke(); });
    }
  }
  if (typeof desenhaRotaVias === "function") desenhaRotaVias(a, b, Math.max(a.h + a.lift, b.h + b.lift) + 0.03);
  if (pa[2] > 0 && pb[2] > 0) {
    cr.setLineDash([9, 7]); cr.beginPath(); cr.moveTo(pa[0], pa[1]); cr.lineTo(pb[0], pb[1]);
    cr.lineWidth = 5; cr.strokeStyle = "rgba(7,17,14,0.75)"; cr.stroke(); cr.lineWidth = 2.4; cr.strokeStyle = "#f4ecd8"; cr.stroke(); cr.setLineDash([]);
    const fonte = 13; cr.font = "700 " + fonte + "px " + FONTE_CV; cr.textAlign = "center"; cr.textBaseline = "middle";
    pillTexto("≈ " + nd(distanciaKm(a, b), 1) + " km", (pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2 + 18, fonte, "#0b1512", "rgba(244,236,216,0.97)");
    const rp = W <= 820 ? 9 : 11; pino(pa[0], pa[1], rp, COR_A, "A"); pino(pb[0], pb[1], rp, COR_B, "B");
  }
  cr.restore();
}
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || !(COMP.b || COMP.escolhendo)) return;
  if (document.querySelector(".aberto") || document.body.classList.contains("apresentando")) return;
  e.stopImmediatePropagation(); e.preventDefault();         // o primeiro Esc só fecha a comparação; o seguinte tira o bairro escolhido
  fecharComp();
}, true);
var CORPO = $("corpo");
CORPO.addEventListener("click", (e) => {
  const t = e.target.closest ? e.target.closest("button") : null; if (!t) return;
  if (t.dataset.viz) { const m = porId(t.dataset.viz); if (m) selecionar(m, true); }
  else if (t.dataset.cmp) { const m = porId(t.dataset.cmp); if (m) definirComp(m); }
  else if (t.id === "cmpMapa") { COMP.escolhendo = true; refazFicha(); if (W <= 820) estadoPainel("baixo"); }
  else if (t.id === "cmpCancela") { COMP.escolhendo = false; refazFicha(); }
  else if (t.id === "cmpFecha") fecharComp();
  else if (t.id === "cmpTroca" && COMP.b && selecionado) { const a = selecionado, b = COMP.b; COMP.b = a; selecionar(b); if (focar) enquadrarPar(a, b); }
});
CORPO.addEventListener("change", (e) => {
  if (!e.target || e.target.id !== "cmpSel") return;
  const m = porId(e.target.value); if (m) definirComp(m); else if (COMP.b) fecharComp();
});

// ---------------------------------------------------------------- distribuição na legenda (um ponto por bairro sobre a barra de cores)
function pintarDist() {
  const el = $("lgDist"); if (!el) return;
  if (DEST.ativo || ehCat(metrica)) { el.innerHTML = ""; el.style.display = "none"; return; }
  const k = METRICAS[metrica];
  const pts = M.map((m) => ({ m: m, v: k.get(m) })).filter((x) => x.v != null).map((x) => ({ m: x.m, v: x.v, t: norm(metrica, x.v) })).sort((a, b) => a.t - b.t);
  const fim = [-9, -9, -9, -9]; let h = "";
  pts.forEach((p) => {
    const x = p.t * 100; let r = fim.findIndex((f) => x - f >= 1.6); if (r < 0) r = fim.indexOf(Math.min.apply(null, fim));
    fim[r] = x;
    h += '<i class="pt" data-d="' + esc(p.m.id) + '" style="left:' + x.toFixed(2) + "%;top:" + r * 8 + 'px" title="' + esc(p.m.nome + ": " + k.fmt(p.v)) + '"></i>';
  });
  el.style.display = ""; el.innerHTML = h; marcaDist();
}
function marcaDist() {                                     // só troca as classes: bairro escolhido (A), comparado (B) e apontado
  const el = $("lgDist"); if (!el) return;
  const cb = COMP && COMP.b ? COMP.b.id : null;
  el.querySelectorAll("i.pt").forEach((i) => { const id = i.dataset.d; i.className = "pt" + (selecionado && selecionado.id === id ? " sel" : "") + (cb === id ? " cb" : "") + (sobre && sobre.id === id ? " sob" : ""); });
}
$("legenda").addEventListener("click", (e) => { const i = e.target.closest ? e.target.closest("i.pt") : null; if (i) { const m = porId(i.dataset.d); if (m) selecionar(m, true); } });

// ---------------------------------------------------------------- link da vista
function linkDaVista() {
  const p = [];
  if (!DEST.ativo && metrica !== "meus" && metrica !== "razao" && metrica !== "porhab" && metrica !== "crastab") p.push("camada=" + metrica);       // a camada com a tabela do usuário nunca vai no link
  if (selecionado) p.push("bairro=" + selecionado.id);
  if (selecionado && COMP.b) p.push("comparar=" + COMP.b.id);
  if (vista) p.push("vista=" + vista);
  if (holo) p.push("holo=1");
  if (DEST.ativo && DEST.q) p.push("destacar=" + encodeURIComponent(DEST.q));
  return String(location.href).split("#")[0] + (p.length ? "#" + p.join("&") : "");
}
function copiarTexto(t) {
  if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).catch(() => copiaAntiga(t));
  return Promise.resolve(copiaAntiga(t));
}
function copiaAntiga(t) {
  const x = document.createElement("textarea"); x.value = t; x.setAttribute("readonly", ""); x.style.cssText = "position:fixed;left:-9999px;top:0";
  document.body.appendChild(x); x.select(); try { document.execCommand("copy"); } catch (e) { /* sem área de transferência */ } x.remove();
}
function lerLinkDaVista() {
  let q; try { q = new URLSearchParams(String(location.hash).replace(/^#/, "")); } catch (e) { return; }
  const cam0 = q.get("camada"), b0 = q.get("bairro"), c0 = q.get("comparar"), v0 = parseInt(q.get("vista"), 10);
  if (cam0 && Object.prototype.hasOwnProperty.call(METRICAS, cam0) && !["meus", "razao", "porhab", "crastab"].includes(cam0) && !DEST.ativo) mudarMetrica(cam0);   // só camada que existe (nada de "__proto__")
  if (q.get("holo") === "1") ligarHolo(true);
  if (v0 > 0 && v0 < VISTAS.length) for (let i = 0; i < VISTAS.length && vista !== v0; i++) $("bVista").click();
  const a = b0 ? porId(b0) : null;
  if (a) { selecionar(a, true); const b = c0 ? porId(c0) : null; if (b && b !== a) definirComp(b); }
}
var BLINK = $("bLink");
if (BLINK) BLINK.addEventListener("click", () => {
  const t = BLINK.textContent;
  copiarTexto(linkDaVista()).then(() => { BLINK.textContent = "Link copiado"; setTimeout(() => { BLINK.textContent = t; }, 2200); });
});
pintarDist();
try { lerLinkDaVista(); } catch (e) { /* endereço sem dados úteis: o mapa abre normal */ }

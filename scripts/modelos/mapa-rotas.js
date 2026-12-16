/*<<ROTAS-REDE*/
// Rotas no mapa 3D: destino e paradas, carro/a pé/bicicleta, minha posição e rotas salvas. Online: Nominatim + OSRM; sem rede: vias principais.
(function () {
  if (typeof FIS === "undefined" || !FIS) return;
  const LON0 = -60.94975, LAT0 = 2.91955, K = "paulus.mapa3d.rotas";
  const plano = (lat, lng) => [((lng - LON0) * 1e5 - FIS.c[0]) * FIS.km, -((LAT0 - lat) * 1e5 - FIS.c[1]) * FIS.km];
  const geo = (x, y) => ({ lat: LAT0 - (FIS.c[1] - y / FIS.km) / 1e5, lng: LON0 + (FIS.c[0] + x / FIS.km) / 1e5 });
  const R = { paradas: [], origem: null, modo: "carro", linha: [], seq: 0, seqBusca: 0, foco: null };
  const VEL = { carro: 30, pe: 5, bike: 15 };               // km/h, só para estimar o tempo quando não há serviço online
  const rede = async (url) => {                              // tempo limite de 8 s e erro HTTP viram falha, para cair no plano B
    const c = new AbortController(), tm = setTimeout(() => c.abort(), 8000);
    try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(tm); }
  };
  const metrosEntre = (a, b) => { const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(h)); };

  const css = document.createElement("style");
  css.textContent = "#rtAbre{position:fixed;left:10px;top:140px;z-index:25}#rt{position:fixed;left:10px;top:192px;bottom:12px;width:min(340px,calc(100vw - 20px));overflow:auto;z-index:26;padding:12px}"
    + "#rt div.l{display:flex;gap:6px;margin:8px 0}#rt div.l>*{flex:1;min-width:0}#rt div.l>.p{flex:none}#rt ul,#rt ol{list-style:none;font-size:.9rem}#rt li{display:flex;gap:6px;align-items:center;margin:5px 0}#rt li span{flex:1}#rt ol li{color:var(--muted)}#rt .nota{font-size:.8125rem;color:var(--muted);margin:6px 0}#rt #rtLinkTxt{width:100%;margin:4px 0}"
    + "@media(max-width:820px){#rtAbre{top:auto;bottom:calc(12px + env(safe-area-inset-bottom,0px))}#rt{top:auto;bottom:64px;max-height:55vh}}";
  document.head.appendChild(css);
  document.body.insertAdjacentHTML("beforeend", '<button class="btn glass" id="rtAbre" aria-expanded="false">Rotas</button><section class="glass" id="rt" aria-label="Rotas" hidden>'
    + '<div class="l"><input type="search" id="rtQ" placeholder="Destino ou parada" aria-label="Destino ou parada"><button class="btn p" id="rtBuscar">Buscar</button></div><ul id="rtAchados"></ul>'
    + '<div class="l"><button class="btn" data-modo="carro">Carro/moto</button><button class="btn" data-modo="pe">A pé</button><button class="btn" data-modo="bike">Bicicleta</button></div>'
    + '<div class="l"><button class="btn" id="rtPos">Usar minha posição</button><button class="btn" id="rtLimpa">Limpar</button></div><div class="l"><button class="btn" id="rtTudo">Ver rota toda</button><button class="btn" id="rtLink">Copiar link</button></div><input type="text" id="rtLinkTxt" readonly hidden aria-label="Link da rota"><p id="rtMsg" role="status"></p><ul id="rtLista"></ul><ol id="rtPassos" aria-label="Passos da rota"></ol>'
    + '<p class="nota" id="rtAviso">Busca e traçado online usam o OpenStreetMap: o texto buscado, as paradas e, se você usar, a sua posição são enviados a ele. Sem rede, o mapa traça por vias principais, no aparelho. As rotas salvas ficam só neste aparelho (nome e coordenadas das paradas). O link da rota leva só as paradas, nunca a sua posição.</p>'
    + '<div class="l"><input type="search" id="rtNome" placeholder="Nome da rota" aria-label="Nome da rota"><button class="btn p" id="rtSalva">Salvar rota</button></div><ul id="rtSalvas"></ul></section>');
  const el = (id) => document.getElementById(id), painel = el("rt");
  const msg = (t) => { el("rtMsg").textContent = t; };
  painel.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") { painel.hidden = true; el("rtAbre").setAttribute("aria-expanded", "false"); el("rtAbre").focus(); sujo = true; } if (e.key === "Enter" && e.target.id === "rtQ") buscar(); });

  function item(ul, texto, botoes) {
    const li = document.createElement("li"), s = document.createElement("span"); s.textContent = texto; li.appendChild(s);
    botoes.forEach(([r, f]) => { const b = document.createElement("button"); b.className = "btn"; b.textContent = r; b.onclick = f; li.appendChild(b); });
    ul.appendChild(li);
  }
  function locais(q) {                                   // sem rede: bairros e unidades do diretório (ponto aproximado do bairro)
    const n = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), r = [], k = n(q);
    M.forEach((m) => { if (n(m.nome).includes(k)) r.push(Object.assign({ nome: m.nome + " (centro do bairro)" }, geo(m.rx, m.ry))); m.eq.forEach((e) => { if (n(e[0]).includes(k)) r.push(Object.assign({ nome: e[0] + " (bairro " + m.nome + ", aproximado)" }, geo(m.rx, m.ry))); }); });
    return r.slice(0, 6);
  }
  async function buscar() {
    const q = el("rtQ").value.trim(), ul = el("rtAchados"); if (!q) return;
    ul.textContent = ""; msg("Buscando…");
    const sb = ++R.seqBusca; let r = [];
    try {
      const j = await rede("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=pt-BR&countrycodes=br&viewbox=-60.82,2.92,-60.60,2.72&bounded=1&q=" + encodeURIComponent(q));
      r = j.map((x) => ({ nome: x.display_name.split(",").slice(0, 3).join(","), lat: +x.lat, lng: +x.lon }));
    } catch (e) { /* sem rede */ }
    if (sb !== R.seqBusca) return;
    if (!r.length) r = locais(q);
    msg(r.length ? "Toque no resultado certo." : "Nada encontrado. Tente o nome da rua ou do bairro.");
    r.forEach((p) => item(ul, p.nome, [["Adicionar", () => { if (R.paradas.length >= 30) return msg("Limite de 30 paradas."); R.paradas.push(p); ul.textContent = ""; el("rtQ").value = ""; tracar(); }]]));
  }
  function viaLocal(a, b) {                              // Dijkstra no grafo de vias principais
    const g = vgGrafo(), perto = (p) => { const q = plano(p.lat, p.lng); let m = -1, d = 1e9; for (let i = 0; i < g.n; i++) { if (g.comp[i] !== g.grande) continue; const h = Math.hypot(g.nx[i] - q[0], g.ny[i] - q[1]); if (h < d) { d = h; m = i; } } return m; };
    const s = perto(a), t = perto(b), c = new Array(g.n).fill(Infinity), de = [], km = [], fila = [[0, s]]; c[s] = 0; km[s] = 0;
    while (fila.length) {
      let mi = 0; for (let i = 1; i < fila.length; i++) if (fila[i][0] < fila[mi][0]) mi = i;
      const [cu, u] = fila.splice(mi, 1)[0]; if (u === t) break; if (cu > c[u]) continue;
      g.adj[u].forEach((e) => { if (cu + e.w < c[e.a]) { c[e.a] = cu + e.w; de[e.a] = u; km[e.a] = km[u] + e.d; fila.push([c[e.a], e.a]); } });
    }
    if (s < 0 || t < 0 || (s !== t && de[t] === undefined)) return { pts: [plano(a.lat, a.lng), plano(b.lat, b.lng)], m: metrosEntre(a, b), reta: true };
    const pts = []; for (let u = t; u !== undefined; u = de[u]) pts.unshift([g.nx[u], g.ny[u]]);
    return { pts: [plano(a.lat, a.lng), ...pts, plano(b.lat, b.lng)], m: km[t] * 1000 };
  }
  async function tracar() {
    lista(); R.linha = []; R.foco = null; el("rtPassos").textContent = ""; sujo = true;
    const seq = ++R.seq, pts = (R.origem ? [R.origem] : []).concat(R.paradas);
    if (pts.length < 2) { enquadra(R.paradas.map((p) => plano(p.lat, p.lng))); return msg(pts.length ? "Adicione outra parada ou use sua posição como partida." : ""); }
    msg("Traçando…");
    let linha, metros, seg = 0, nota = "", passos = [], estimado = false;
    try {
      const srv = { carro: "routed-car", pe: "routed-foot", bike: "routed-bike" }[R.modo];
      const j = await rede("https://routing.openstreetmap.de/" + srv + "/route/v1/driving/" + pts.map((p) => p.lng + "," + p.lat).join(";") + "?overview=full&geometries=geojson&steps=true");
      if (j.code !== "Ok" || !j.routes || !j.routes[0]) throw new Error("sem rota");
      const r = j.routes[0]; linha = r.geometry.coordinates.map((c) => plano(c[1], c[0])); metros = r.distance; seg = r.duration;
      r.legs.forEach((l) => l.steps.forEach((s) => { const v = s.maneuver.modifier || ""; if (s.name && s.distance > 20) passos.push({ t: (/left/.test(v) ? "↰ " : /right/.test(v) ? "↱ " : "↑ ") + s.name + ", " + Math.round(s.distance) + " m", q: s.maneuver.location && plano(s.maneuver.location[1], s.maneuver.location[0]) }); }));
    } catch (e) {
      linha = []; metros = 0; let reta = false;
      for (let i = 1; i < pts.length; i++) { const t = viaLocal(pts[i - 1], pts[i]); linha.push(...t.pts); metros += t.m; reta = reta || !!t.reta; }
      seg = metros / 1000 / VEL[R.modo] * 3600; estimado = true;
      nota = " Sem o serviço online: traçado aproximado, só por vias principais, sem considerar mão das ruas." + (reta ? " Parte do trecho é em linha reta (fora das vias principais)." : "");
    }
    if (seq !== R.seq) return;
    R.linha = linha.map((p) => ({ x: p[0], y: p[1], b: M.find((m) => vgDentro(p[0], p[1], m)) }));
    msg((metros / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " km" + (seg ? ", cerca de " + Math.max(1, Math.round(seg / 60)) + " min" + (estimado ? " (estimativa)." : ".") : ".") + nota);
    passos.forEach((s) => item(el("rtPassos"), s.t, s.q ? [["Ver", () => verPasso(s.q)]] : []));
    enquadra(linha);
  }
  function verPasso(q) {                                 // leva a câmera até a manobra e marca o ponto
    R.foco = { x: q[0], y: q[1] };
    cam.tx = q[0]; cam.ty = q[1]; cam.dist = 5; limitaCam(); alvoCam = null; mexeu = true; sujo = true;
  }
  const limpaTexto = (s) => String(s).replace(/[|;&#%]/g, " ").slice(0, 60);
  function linkDaRota() {                                // só as paradas (nunca a posição atual), no #, como o link de comparação
    const v = R.paradas.map((p) => [p.lat.toFixed(5), p.lng.toFixed(5), limpaTexto(p.nome)].join("|")).join(";");
    return String(location.href).split("#")[0] + "#" + new URLSearchParams({ rota: v, modo: R.modo }).toString();
  }
  function lerLink() {                                   // aceita só coordenadas de Boa Vista e no máximo 30 paradas
    let q; try { q = new URLSearchParams(String(location.hash).replace(/^#/, "")); } catch (e) { return null; }
    const r = q.get("rota"); if (!r) return null;
    const ps = r.split(";").slice(0, 30).map((s) => { const a = s.split("|"), lat = +a[0], lng = +a[1]; return { nome: limpaTexto(a.slice(2).join(" ") || "Parada"), lat, lng }; })
      .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && p.lat > 2.5 && p.lat < 3.3 && p.lng > -61.3 && p.lng < -60.5);
    return ps.length ? { paradas: ps, modo: VEL[q.get("modo")] ? q.get("modo") : "carro" } : null;
  }
  function enquadra(l) {
    if (!l.length) return;
    const xs = l.map((p) => p[0]), ys = l.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    cam.tx = (x0 + x1) / 2; cam.ty = (y0 + y1) / 2; cam.dist = Math.max(5, Math.max(x1 - x0, y1 - y0) * 2.6); limitaCam(); alvoCam = null; mexeu = true; sujo = true;
  }
  function lista() {
    const ul = el("rtLista"); ul.textContent = "";
    if (R.origem) item(ul, "Partida: minha posição", [["✕", () => { R.origem = null; tracar(); }]]);
    R.paradas.forEach((p, i) => item(ul, (i + 1) + ". " + p.nome, [["↑", () => { if (i) { R.paradas.splice(i - 1, 2, p, R.paradas[i - 1]); tracar(); } }], ["✕", () => { R.paradas.splice(i, 1); tracar(); }]]));
    painel.querySelectorAll("[data-modo]").forEach((b) => { b.classList.toggle("on", b.dataset.modo === R.modo); b.setAttribute("aria-pressed", b.dataset.modo === R.modo); });
  }
  window.desenhaRotas = function () {
    if (painel.hidden) return;
    const alto = (b) => (b ? b.h + b.lift : 0) + 0.035;
    const ps = R.linha.map((q) => proj(q.x, q.y, alto(q.b)));
    cr.save(); cr.lineJoin = cr.lineCap = "round"; cr.beginPath(); let solto = true;
    ps.forEach((p) => { if (p[2] <= 0) { solto = true; return; } if (solto) cr.moveTo(p[0], p[1]); else cr.lineTo(p[0], p[1]); solto = false; });
    cr.lineWidth = 9; cr.strokeStyle = "rgba(7,17,14,.85)"; cr.stroke(); cr.lineWidth = 4.5; cr.strokeStyle = "#7dd3fc"; cr.stroke();
    (R.origem ? [R.origem] : []).concat(R.paradas).forEach((p, i) => {
      const q = plano(p.lat, p.lng), s = proj(q[0], q[1], alto(M.find((m) => vgDentro(q[0], q[1], m))));
      if (s[2] > 0) pino(s[0], s[1], 11, "#ffca6b", R.origem ? (i ? String(i) : "P") : String(i + 1));
    });
    if (R.foco) { const s = proj(R.foco.x, R.foco.y, alto(M.find((m) => vgDentro(R.foco.x, R.foco.y, m)))); if (s[2] > 0) pino(s[0], s[1], 10, "#f87171", "›"); }
    cr.restore();
  };
  const okP = (p) => p && typeof p.nome === "string" && Number.isFinite(p.lat) && Number.isFinite(p.lng);
  const ler = () => { try { const l = JSON.parse(localStorage.getItem(K)); return Array.isArray(l) ? l.filter((r) => r && typeof r.nome === "string" && VEL[r.modo] && Array.isArray(r.paradas) && r.paradas.every(okP)).slice(0, 50) : []; } catch (e) { return []; } };
  const gravar = (l) => { try { localStorage.setItem(K, JSON.stringify(l)); return true; } catch (e) { return false; } };
  function salvas() {
    const ul = el("rtSalvas"), l = ler(); ul.textContent = "";
    l.forEach((r, i) => item(ul, r.nome, [["Abrir", () => { R.paradas = r.paradas.slice(); R.modo = r.modo; tracar(); }], ["Apagar", () => { l.splice(i, 1); gravar(l); salvas(); }]]));
  }
  el("rtSalva").onclick = () => {
    if (!R.paradas.length) return msg("Adicione um destino antes de salvar.");
    const nome = el("rtNome").value.trim() || "Rota " + (ler().length + 1), l = ler().filter((r) => r.nome !== nome);
    l.push({ nome, modo: R.modo, paradas: R.paradas });          // a posição atual nunca é guardada
    msg(gravar(l) ? "Rota salva neste aparelho." : "Este navegador não deixou salvar."); salvas();
  };
  el("rtAbre").onclick = () => { painel.hidden = !painel.hidden; el("rtAbre").setAttribute("aria-expanded", !painel.hidden); sujo = true; };
  el("rtBuscar").onclick = buscar;
  el("rtPos").onclick = () => {
    if (!navigator.geolocation) return msg("Este aparelho não informa a posição.");
    msg("Obtendo sua posição…");
    navigator.geolocation.getCurrentPosition((p) => { R.origem = { lat: p.coords.latitude, lng: p.coords.longitude }; tracar(); }, () => msg("Não consegui a posição. Libere a localização no navegador."), { enableHighAccuracy: true, timeout: 15000 });
  };
  el("rtLimpa").onclick = () => { R.paradas = []; R.origem = null; R.seqBusca++; el("rtAchados").textContent = ""; el("rtQ").value = ""; tracar(); msg(""); };
  el("rtTudo").onclick = () => { R.foco = null; sujo = true; enquadra(R.linha.map((p) => [p.x, p.y])); };
  el("rtLink").onclick = () => {
    if (!R.paradas.length) return msg("Adicione um destino antes de copiar o link.");
    const u = linkDaRota(), c = el("rtLinkTxt"), mostra = () => { c.value = u; c.hidden = false; c.select(); msg("Copie o link do campo abaixo."); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(u).then(() => { c.hidden = true; msg("Link copiado. Ele leva as paradas, não a sua posição."); }, mostra); else mostra();
  };
  painel.querySelectorAll("[data-modo]").forEach((b) => { b.onclick = () => { R.modo = b.dataset.modo; tracar(); }; });
  lista(); salvas();
  const doLink = lerLink();                              // aberto com #rota=...: abre o painel e já traça
  if (doLink) { R.paradas = doLink.paradas; R.modo = doLink.modo; painel.hidden = false; el("rtAbre").setAttribute("aria-expanded", "true"); tracar(); }
})();
/*ROTAS-REDE>>*/

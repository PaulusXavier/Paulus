// Cenas e apresentação do mapa 3D de Boa Vista. Embutido no mapa pelo gerador (scripts/montar-mapa-boa-vista.mjs) e executado no mesmo
// script, então enxerga metrica, M, cam, DEST, TAB, selecionar, aplicarDestaque... Nada aqui usa rede.
// Cena = foto do que está na tela (camada, destaque, bairro, câmera, chaves) + título + uma frase. A apresentação passa as cenas em
// tela cheia (setas do teclado, Esc sai). As cenas ficam só na aba aberta (o mapa não guarda nada no navegador); para levar para outro dia, "Baixar roteiro" e "Abrir roteiro" (arquivo .json). A distância da câmera é guardada em proporção da cidade inteira (dr), para servir em qualquer tamanho de tela. O "roteiro automático" monta cenas só com números que o próprio mapa já tem; nada é inventado.
const CENAS = { lista: [], atual: -1, apres: false };
const CN_MAX = 30;
const CN_CHAVES = [["rotulos", "bRotulos", () => rotulos], ["numeros", "bNum", () => numeros], ["aneis", "bAneis", () => aneis], ["plano", "bPlano", () => plano]];

function cnValida(c) {
  if (!c || typeof c !== "object" || !c.cam) return null;
  const n = (v, d) => (typeof v === "number" && isFinite(v) ? v : d);
  const g = (Array.isArray(c.g) ? c.g : []).slice(0, 8).filter((b) => Array.isArray(b) && typeof b[1] === "number" && isFinite(b[1])).map((b) => [String(b[0]).slice(0, 60), b[1], String(b[2]).slice(0, 60)]);
  return { g: g, dados: !!c.dados, t: String(c.t || "").slice(0, 80), n: String(c.n || "").slice(0, 400), auto: !!c.auto, metrica: METRICAS[c.metrica] ? c.metrica : "tot", dest: String(c.dest || "").slice(0, 120), sel: c.sel != null && porId(c.sel) ? c.sel : null,
    rotulos: !!c.rotulos, numeros: !!c.numeros, aneis: !!c.aneis, plano: !!c.plano, exagero: clamp(n(c.exagero, 1), 0, 1.5), vista: clamp(Math.round(n(c.vista, 0)), 0, 2),
    cam: { tx: n(c.cam.tx, 0), ty: n(c.cam.ty, 0), dr: clamp(n(c.cam.dr, n(c.cam.dist, distAjuste) / distAjuste), 0.02, 1.6), yaw: n(c.cam.yaw, 0), pitch: n(c.cam.pitch, PITCH0) } };
}

function cnFoto(t, n) {
  const c = Object.assign({ tx: cam.tx, ty: cam.ty, dist: cam.dist, yaw: cam.yaw, pitch: cam.pitch }, alvoCam || {});
  return cnValida({ t: t || "Cena " + (CENAS.lista.length + 1), n: n || "", metrica: metrica, dest: DEST.ativo ? DEST.q : "", sel: selecionado ? selecionado.id : null,
    rotulos: rotulos, numeros: numeros, aneis: aneis, plano: plano, exagero: exagero, vista: vista, cam: c });
}
function cnAplicar(c) {
  mudarMetrica(c.metrica === "meus" || c.metrica === "razao" || c.metrica === "porhab" ? (TAB.ativa ? c.metrica : "tot") : c.metrica);
  if (c.dest) { $("destQ").value = c.dest; aplicarDestaque(c.dest, false); }
  CN_CHAVES.forEach((k) => { if (k[2]() !== c[k[0]]) $(k[1]).click(); });
  if (girar) $("bGirar").click();
  const r = $("rAltura"); r.value = String(clamp(Math.round(c.exagero * 100), +r.min, +r.max)); r.dispatchEvent(new Event("input", { bubbles: true }));
  vista = c.vista; $("bVista").textContent = "Vista: " + VISTAS[vista].nome;
  const m = c.sel != null ? porId(c.sel) || null : null;
  if (m !== selecionado) selecionar(m); else if (aba === "ficha") renderAba();
  mexeu = true; alvoCam = { tx: c.cam.tx, ty: c.cam.ty, dist: clamp(c.cam.dr * distAjuste, 1.5, distAjuste * 1.6), yaw: c.cam.yaw, pitch: c.cam.pitch }; sujo = true;
}
function cnDescricao(c) {
  const m = c.sel != null ? porId(c.sel) : null;
  return (c.dest ? "Destaque: " + c.dest : METRICAS[c.metrica].nome) + (m ? " · " + m.nome : "");
}

function cnBarra() {
  const n = CENAS.lista.length, c = CENAS.lista[CENAS.atual];
  $("apT").textContent = c ? c.t : ""; $("apTx").textContent = c ? c.n : ""; $("apPos").textContent = c ? "Cena " + (CENAS.atual + 1) + " de " + n : "";
  $("apG").innerHTML = c && c.g && c.g.length ? adBarras(c.g) : "";
  document.body.classList.toggle("apres-lado", CENAS.apres && !!c && (c.dados || c.g.length > 0));
  $("apAnt").disabled = CENAS.atual <= 0; $("apProx").disabled = CENAS.atual >= n - 1;
  document.querySelectorAll(".cena").forEach((el) => el.classList.toggle("atual", +el.dataset.i === CENAS.atual));
}
let cnAltBarra = 0;
function cnAjuste() {                                                              // o cartão muda de altura de uma cena para outra: o mapa se reenquadra na área que sobra
  if (!CENAS.apres) return;
  const h = $("apres").getBoundingClientRect().height + (document.body.classList.contains("apres-lado") ? 10000 : 0); if (Math.abs(h - cnAltBarra) > 4) { cnAltBarra = h; ajustar(); }
}
function cnIr(i) {
  const n = CENAS.lista.length; if (!n) return "Ainda não há cenas. Salve uma na aba Cenas ou peça o roteiro automático.";
  CENAS.atual = clamp(i, 0, n - 1); cnBarra(); cnAjuste(); cnAplicar(CENAS.lista[CENAS.atual]);
  return "Cena " + (CENAS.atual + 1) + " de " + n + ": " + CENAS.lista[CENAS.atual].t + ".";
}
function cnPasso(p) {
  const n = CENAS.lista.length; if (!n) return cnIr(0);
  const i = CENAS.atual < 0 ? 0 : CENAS.atual + p;
  if (i < 0 || i >= n) return i < 0 ? "Já está na primeira cena." : "Já está na última cena.";
  return cnIr(i);
}
function cnApresentar(on) {
  if (!on) {
    if (!CENAS.apres) return "A apresentação não estava aberta.";
    CENAS.apres = false; document.body.classList.remove("apresentando", "apres-lado"); $("apres").hidden = true; ajustar(); sujo = true; if (aba === "cenas") renderAba();
    return "Apresentação encerrada.";
  }
  if (!CENAS.lista.length) cnAuto();
  if (!CENAS.lista.length) return "Não há dados para montar cenas. Salve uma cena na aba Cenas.";
  CENAS.apres = true; cnAltBarra = 0; document.body.classList.add("apresentando"); $("apres").hidden = false;
  return "Apresentação iniciada. " + cnIr(CENAS.atual < 0 ? 0 : CENAS.atual) + " Setas do teclado passam as cenas; Esc sai.";
}

// ---------------------------------------------------------------- roteiro automático (só com números do próprio mapa)
function cnTop(k, n, dir) {
  const f = METRICAS[k];
  return M.map((m) => ({ m: m, v: f.get(m) })).filter((x) => x.v != null && isFinite(x.v))
    .sort((a, b) => (dir === "menor" ? a.v - b.v : b.v - a.v) || a.m.nome.localeCompare(b.m.nome, "pt-BR")).slice(0, n);
}
const cnLista = (L, k) => L.map((x) => x.m.nome + " (" + METRICAS[k].fmt(x.v) + ")").join(", ");
const cnGeral = () => ({ tx: 0, ty: 0, dist: distAjuste, yaw: 0, pitch: PITCH0 });
const cnDeBairro = (m) => ({ tx: m.rx, ty: m.ry, dist: clamp(5 + 4.2 * Math.sqrt(m.areaKm2), 6, distAjuste), yaw: 0, pitch: PITCH0 });
function cnAuto() {
  CENAS.lista = CENAS.lista.filter((c) => !c.auto);                                   // refazer troca só o que já era automático
  const novas = [], base = { rotulos: true, numeros: false, aneis: false, plano: false, exagero: 1, vista: 0, auto: true };
  const add = (t, n, o) => { try { const c = cnValida(Object.assign({ t: t, n: n }, base, o)); if (c) novas.push(c); } catch (e) { /* cena sem dado: pula */ } };
  const pop = cnTop("pop", 3);
  if (pop.length) {
    const total = M.reduce((s, m) => s + (m.pop || 0), 0);
    add("Quem mora onde", "A altura e a cor mostram os moradores do Censo 2022 em cada bairro. Mais populosos: " + cnLista(pop, "pop") + ". Soma dos contornos do mapa: " + nf(total) + " moradores.", { metrica: "pop", cam: cnGeral() });
    add("O bairro mais populoso", pop[0].m.nome + " tem " + METRICAS.pop.fmt(pop[0].v) + " no Censo 2022. Fora da apresentação, a ficha do bairro traz os outros números.", { metrica: "pop", sel: pop[0].m.id, cam: cnDeBairro(pop[0].m) });
  }
  const den = cnTop("dpop", 3);
  if (den.length) add("Onde é mais adensado", "Habitantes por km² (Censo 2022). Mais adensados: " + cnLista(den, "dpop") + ". Bairro grande nem sempre é bairro cheio.", { metrica: "dpop", cam: cnGeral() });
  const ido = cnTop("i60", 3), idoMenor = cnTop("i60", 1, "menor");
  if (ido.length) add("Onde há mais idosos", "Proporção de pessoas com 60 anos ou mais. Maiores: " + cnLista(ido, "i60") + (idoMenor.length ? ". Menor: " + cnLista(idoMenor, "i60") : "") + ".", { metrica: "i60", cam: cnGeral() });
  const cri = cnTop("c14", 3);
  if (cri.length) add("Onde há mais crianças", "Proporção de pessoas de 0 a 14 anos. Maiores: " + cnLista(cri, "c14") + ".", { metrica: "c14", cam: cnGeral() });
  const eq = cnTop("equip", 3), totEq = M.reduce((s, m) => s + (m.eq ? m.eq.length : 0), 0);
  if (eq.length) add("Equipamentos públicos", "Unidades e serviços do diretório do Paulus, por bairro: " + cnLista(eq, "equip") + ". Total ligado a bairros do mapa: " + nf(totEq) + ". O diretório não é um cadastro completo.", { metrica: "equip", cam: cnGeral() });
  [["CRAS", "cras"], ["Escolas", "escolas"]].forEach((p) => {
    const r = dtCalcular(M, DADOS.eqSem, DADOS.eqGrupos, p[1]);
    if (r.termos.length && r.total) add("Onde ficam: " + p[0], nf(r.total) + (r.total === 1 ? " unidade" : " unidades") + " em " + nf(r.nBairros) + (r.nBairros === 1 ? " bairro" : " bairros") + " do mapa. Bairros em cinza não têm unidade ligada no diretório.", { metrica: "tot", dest: p[1], cam: cnGeral() });
  });
  add("De onde vêm os dados", "Moradores e domicílios: Censo 2022 (IBGE). Lugares: OpenStreetMap. Unidades públicas: diretório do Paulus. Os contornos dos bairros vêm do OpenStreetMap e não são o limite oficial da Prefeitura.", { metrica: "tot", cam: cnGeral() });
  CENAS.lista = CENAS.lista.concat(novas).slice(0, CN_MAX); CENAS.atual = -1;
  if (aba === "cenas") renderAba();
  return novas.length;
}

// ---------------------------------------------------------------- baixar e abrir o roteiro (arquivo .json; nada fica no navegador)
function cnBaixar() {
  const blob = new Blob([JSON.stringify({ paulus: "cenas-mapa-boa-vista", versao: 1, cenas: CENAS.lista }, null, 1)], { type: "application/json" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "cenas-mapa-boa-vista.json";
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
function cnAbrir(arq) {
  if (!arq) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const d = JSON.parse(String(r.result)), L = (Array.isArray(d) ? d : d && d.cenas || []).map(cnValida).filter(Boolean).slice(0, CN_MAX);
      if (!L.length) throw new Error("vazio");
      CENAS.lista = L; CENAS.atual = -1; CENAS.aviso = "Abri " + L.length + (L.length === 1 ? " cena" : " cenas") + " de " + arq.name + ".";
    } catch (e) { CENAS.aviso = "Não consegui ler esse arquivo de cenas."; }
    if (aba === "cenas") renderAba();
  };
  r.readAsText(arq.size > 2e6 ? arq.slice(0, 2e6) : arq);
}

// ---------------------------------------------------------------- aba Cenas
function htmlCenas(c) {
  let h = '<h2>Cenas e apresentação</h2><div class="sub">Guarde o que está na tela (camada, destaque, bairro e câmera) como uma cena, escreva uma frase para ela e apresente em sequência. Setas do teclado passam as cenas; Esc sai.</div>'
    + '<div class="passos quebra"><button class="btn on" id="cSalvar">Salvar a tela como cena</button><button class="btn" id="apAuto" title="Monta cenas com os números do próprio mapa">Roteiro automático</button><button class="btn" id="cApres">Apresentar</button></div>'
    + (CENAS.aviso ? '<div class="nota">' + esc(CENAS.aviso) + "</div>" : "");
  if (!CENAS.lista.length) h += '<div class="nota">Ainda não há cenas. Arrume o mapa do jeito que quer mostrar e toque em “Salvar a tela como cena”, ou peça o roteiro automático.</div>';
  CENAS.lista.forEach((s, i) => {
    h += '<div class="cena' + (i === CENAS.atual ? " atual" : "") + '" data-i="' + i + '"><div class="cena-topo"><b>' + (i + 1) + '</b><input type="text" class="cena-t" maxlength="80" value="' + esc(s.t) + '" aria-label="Título da cena ' + (i + 1) + '"></div>'
      + '<textarea class="cena-n" maxlength="400" rows="3" aria-label="Frase da cena ' + (i + 1) + '" placeholder="Uma frase para dizer nesta cena">' + esc(s.n) + "</textarea>"
      + '<div class="cena-info">' + esc(cnDescricao(s)) + '</div><div class="passos quebra"><button class="btn" data-ac="ver">Ver</button><button class="btn" data-ac="sobe" aria-label="Subir a cena ' + (i + 1) + '">↑</button><button class="btn" data-ac="desce" aria-label="Descer a cena ' + (i + 1) + '">↓</button>'
      + '<button class="btn" data-ac="atualiza" title="Troca esta cena pelo que está na tela agora">Usar a tela</button><button class="btn" data-ac="exclui">Excluir</button></div></div>';
  });
  h += '<div class="passos quebra">' + (CENAS.lista.length ? '<button class="btn" id="cBaixa" title="Salva as cenas num arquivo para abrir em outro dia">Baixar roteiro</button>' : "") + '<label class="btn" for="cArq" title="Abre um roteiro baixado antes">Abrir roteiro<input type="file" id="cArq" accept=".json,application/json"></label>' + (CENAS.lista.length ? '<button class="btn" id="cLimpa">Apagar todas</button>' : "") + "</div>"
    + '<div class="sub">As cenas ficam só nesta aba do navegador. Para guardar, baixe o roteiro.</div>';
  CENAS.aviso = "";
  c.innerHTML = h;
  $("cSalvar").addEventListener("click", () => { if (CENAS.lista.length >= CN_MAX) return; CENAS.lista.push(cnFoto()); CENAS.atual = CENAS.lista.length - 1; renderAba(); });
  $("apAuto").addEventListener("click", () => { cnAuto(); });
  $("cApres").addEventListener("click", () => { cnApresentar(true); });
  const l = $("cLimpa"); if (l) l.addEventListener("click", () => { CENAS.lista = []; CENAS.atual = -1; renderAba(); });
  const bx = $("cBaixa"); if (bx) bx.addEventListener("click", cnBaixar);
  $("cArq").addEventListener("change", (e) => { cnAbrir(e.target.files[0]); e.target.value = ""; });
  c.querySelectorAll(".cena").forEach((el) => {
    const i = +el.dataset.i, s = CENAS.lista[i];
    el.querySelector(".cena-t").addEventListener("change", (e) => { s.t = e.target.value.slice(0, 80); s.auto = false; s.dados = false; });
    el.querySelector(".cena-n").addEventListener("change", (e) => { s.n = e.target.value.slice(0, 400); s.auto = false; s.dados = false; });
    el.querySelectorAll("[data-ac]").forEach((b) => b.addEventListener("click", () => {
      const ac = b.dataset.ac, L = CENAS.lista;
      if (ac === "ver") { cnIr(i); return; }
      if (ac === "sobe" && i > 0) { [L[i - 1], L[i]] = [L[i], L[i - 1]]; if (CENAS.atual === i) CENAS.atual--; else if (CENAS.atual === i - 1) CENAS.atual++; }
      else if (ac === "desce" && i < L.length - 1) { [L[i + 1], L[i]] = [L[i], L[i + 1]]; if (CENAS.atual === i) CENAS.atual++; else if (CENAS.atual === i + 1) CENAS.atual--; }
      else if (ac === "atualiza") { const f = cnFoto(s.t, s.n); f.auto = false; L[i] = f; }
      else if (ac === "exclui") { L.splice(i, 1); if (CENAS.atual >= L.length) CENAS.atual = L.length - 1; }
      renderAba();
    }));
  });
}

// ---------------------------------------------------------------- barra da apresentação e atalhos
$("bApres").addEventListener("click", () => { cnApresentar(!CENAS.apres); });
$("apAnt").addEventListener("click", () => { cnPasso(-1); });
$("apProx").addEventListener("click", () => { cnPasso(1); });
$("apSai").addEventListener("click", () => { cnApresentar(false); });
document.addEventListener("keydown", (e) => {
  if (!CENAS.apres || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key, f = k === "ArrowRight" || k === "PageDown" || k === " " || k === "Enter" ? 1 : k === "ArrowLeft" || k === "PageUp" ? -1 : k === "Escape" ? 0 : null;
  if (f === null || (e.target && e.target.matches && e.target.matches("input,textarea,select") && k !== "Escape")) return;
  if (e.target && e.target.matches && e.target.matches("button") && (k === " " || k === "Enter")) return;      // o botão focado faz a própria ação
  e.preventDefault(); e.stopImmediatePropagation();
  if (f === 0) cnApresentar(false); else cnPasso(f);
}, true);
window.cenasMapa = { passo: cnPasso, ir: (n) => cnIr(n - 1), apresentar: cnApresentar, auto: () => { const n = cnAuto(); return n ? "Roteiro automático: " + n + " cenas na aba Cenas." : "Não há dados para montar cenas."; }, salvar: () => { if (CENAS.lista.length >= CN_MAX) return "Limite de " + CN_MAX + " cenas."; CENAS.lista.push(cnFoto()); CENAS.atual = CENAS.lista.length - 1; if (aba === "cenas") renderAba(); return "Cena " + CENAS.lista.length + " salva."; } };

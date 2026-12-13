// Execução das ordens dentro do mapa. Este arquivo é embutido no mapa (marcador /*__ORDENS__*/) junto com shared/mapa-ordens.mjs,
// que traz interpretarOrdem e EXEMPLOS_ORDENS. Roda no mesmo script do mapa, então enxerga metrica, M, cam, DEST, TAB...
// O mapa só executa as ações que o interpretador devolve (lista fechada abaixo); texto nunca é executado como código.
// Entradas: a caixa "Ordem" da barra de cima, o canal "paulus-mapa-bv" (console do Paulus em outra aba), mensagem do console quando o mapa
// está dentro de uma página (iframe) e ?ordem= / #ordem= na URL (o console abre o mapa já com a ordem).
(() => {
  const temCenas = () => !!window.cenasMapa;                                         // vem de scripts/modelos/mapa-cenas.js
  const SEM_CENAS = "Esta versão do mapa ainda não tem cenas e apresentação.";
  const ctxOrdem = () => ({ bairros: M.map((m) => ({ id: m.id, nome: m.nome })), camadas: Object.keys(METRICAS).map((k) => ({ id: k, nome: METRICAS[k].nome, curto: METRICAS[k].curto })) });
  const TG = { rotulos: [() => rotulos, "bRotulos", "Nomes dos bairros"], numeros: [() => numeros, "bNum", "Números"], girar: [() => girar, "bGirar", "Giro automático"], plano: [() => plano, "bPlano", "Modo plano"], aneis: [() => aneis, "bAneis", "Anéis de distância"], holo: [() => holo, "bHolo", "Modo holograma"] };
  const ABA_NOME = { ficha: "Ficha", equip: "Equipamentos", rank: "Ranking", licoes: "Lições", desafio: "Desafio", dados: "Dados" };
  const clicar = (id) => { const b = document.getElementById(id); if (b) { b.click(); return true; } return false; };
  const andar = (patch) => { mexeu = true; alvoCam = Object.assign({ tx: cam.tx, ty: cam.ty, dist: cam.dist }, patch); sujo = true; };

  function valorNoBairro(m) {
    if (DEST.ativo) { const d = DEST.por.get(m.id); return d ? ": " + nf(d.n) + (d.n === 1 ? " unidade destacada" : " unidades destacadas") : ": nenhuma unidade destacada"; }
    const f = METRICAS[metrica], v = f.get(m);
    return v == null ? ": " + (f.sem || "sem valor") + " (" + f.curto + ")" : " — " + f.curto + ": " + f.fmt(v);
  }
  function ranking(a) {
    if (DEST.ativo) return "Com um destaque ligado, o ranking é a lista de bairros do destaque (aba Equip.). Limpe o destaque para ordenar por uma camada.";
    const f = METRICAS[metrica];
    const L = M.map((m) => ({ m: m, v: f.get(m) })).filter((x) => x.v != null && isFinite(x.v));
    if (!L.length) return "Sem dados nesta camada (" + f.curto + ").";
    L.sort((p, q) => (a.dir === "menor" ? p.v - q.v : q.v - p.v) || p.m.nome.localeCompare(q.m.nome, "pt-BR"));
    const top = L.slice(0, a.n);
    if (a.n === 1) selecionar(top[0].m, true); else irParaAba("rank");
    return (a.dir === "menor" ? "Menores" : "Maiores") + " em " + f.curto + ": " + top.map((x, i) => (i + 1) + ") " + x.m.nome + " (" + f.fmt(x.v) + ")").join("; ") + ".";
  }

  function executarAcao(a) {
    switch (a.a) {
      case "camada":
        if ((a.id === "meus" || a.id === "razao") && !TAB.ativa) return "Ainda não há tabela no mapa: cole ou carregue uma na aba Dados.";
        if (!METRICAS[a.id]) return "";
        mudarMetrica(a.id); return "Camada: " + METRICAS[a.id].nome + ".";
      case "destaque": {
        $("destQ").value = a.q; aplicarDestaque(a.q, true);
        if (!DEST.ativo) return "Não reconheci “" + a.q + "” como tipo ou nome de unidade.";
        return "Destaque: " + DEST.termos.map((t) => t.rot).join(", ") + " — " + (DEST.total ? nf(DEST.total) + (DEST.total === 1 ? " unidade" : " unidades") + " em " + nf(DEST.nBairros) + (DEST.nBairros === 1 ? " bairro" : " bairros") : "nenhuma unidade ligada a bairro do mapa") + ".";
      }
      case "limpar_destaque": limparDestaque(); return "Destaque removido.";
      case "bairro": {
        if (a.id == null) { selecionar(null); return "Bairro desmarcado."; }
        const m = porId(a.id); if (!m) return "";
        selecionar(m, true); focarEm(m, true);
        return "Bairro: " + m.nome + valorNoBairro(m) + (a.aprox ? " (entendi o nome assim; se não era esse, escreva de outro jeito)." : ".");
      }
      case "aba":
        if (W <= 820 && $("painel").classList.contains("baixo")) estadoPainel("meio");
        irParaAba(a.id); return "Aba " + (ABA_NOME[a.id] || a.id) + ".";
      case "alternar": {
        const g = TG[a.que]; if (!g) return "";
        const quer = a.estado == null ? !g[0]() : a.estado; if (g[0]() !== quer) clicar(g[1]);
        return g[2] + (quer ? " ligado." : " desligado.");
      }
      case "vista":
        for (let i = 0; i < VISTAS.length && VISTAS[vista].nome !== a.nome; i++) clicar("bVista");
        return "Vista " + a.nome + ".";
      case "zoom": andar({ dist: clamp(cam.dist / a.fator, 1.5, distAjuste * 1.6) }); return a.fator > 1 ? "Aproximando." : "Afastando.";
      case "giro": {
        if (a.norte) { andar({ yaw: Math.round(cam.yaw / (2 * Math.PI)) * 2 * Math.PI }); return "Norte para cima."; }
        andar({ yaw: cam.yaw - a.graus * Math.PI / 180 }); return "Girando " + Math.abs(a.graus) + "° para a " + (a.graus > 0 ? "direita" : "esquerda") + ".";
      }
      case "panorama": andar({ tx: 0, ty: 0, dist: distAjuste }); return "Cidade inteira.";
      case "altura": {
        const r = $("rAltura"), v = a.pct != null ? a.pct : Math.round(exagero * 100) + a.delta;
        r.value = String(clamp(v, +r.min, +r.max)); r.dispatchEvent(new Event("input", { bubbles: true }));
        return "Altura em " + r.value + "%.";
      }
      case "reiniciar": limparDestaque(true); redefinir(); selecionar(null); mudarMetrica("tot"); return "Mapa reiniciado.";
      case "imagem": salvarImagem(); return "Salvando a imagem do mapa.";
      case "ranking": return ranking(a);
      case "apresentar":
        if (!temCenas()) return SEM_CENAS;
        return window.cenasMapa.apresentar(!!a.estado);
      case "cena": if (!temCenas()) return SEM_CENAS; return a.ir ? window.cenasMapa.ir(a.ir) : window.cenasMapa.passo(a.passo);
      case "cena_salvar": if (!temCenas()) return SEM_CENAS; return window.cenasMapa.salvar();
      case "roteiro_auto": { if (!temCenas()) return SEM_CENAS; const t = window.cenasMapa.auto(); irParaAba("cenas"); return t; }
      case "erro": return a.msg || "";
      default: return "";
    }
  }

  function executarOrdem(texto) {
    const r = interpretarOrdem(texto, ctxOrdem()), falas = [];
    r.acoes.forEach((a) => { try { const t = executarAcao(a); if (t) falas.push(t); } catch (e) { falas.push("Não consegui executar uma das ordens."); } });
    if (r.sobrou.length) falas.push("Não entendi: “" + r.sobrou.join("”, “") + "”.");
    sujo = true;
    return { entendeu: r.entendeu, texto: falas.join(" ") };
  }
  window.ordemMapa = executarOrdem;                                                  // para testes e para quem abrir o mapa por dentro de outra página

  // caixa "Ordem" na barra de cima
  const form = $("ordem"), campo = $("ordemQ"), msg = $("ordemMsg"); let tm = 0;
  function dizer(t) {
    msg.textContent = t; msg.hidden = !t; clearTimeout(tm);
    if (t) tm = setTimeout(() => { msg.hidden = true; }, 9000);
  }
  if (form && campo && msg) {
    form.addEventListener("submit", (e) => {
      e.preventDefault(); const t = campo.value.trim(); if (!t) return;
      const r = executarOrdem(t); campo.value = "";
      dizer(r.entendeu ? r.texto : "Não entendi. Tente: “" + EXEMPLOS_ORDENS[Math.floor(Math.random() * EXEMPLOS_ORDENS.length)] + "”." + (r.texto ? " " + r.texto : ""));
    });
    campo.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") { campo.blur(); dizer(""); } });
  }

  // console do Paulus em outra aba (mesma origem): ele manda { t: "ordem", id, texto } e recebe { t: "resp", id, entendeu, texto }
  try {
    const canal = typeof BroadcastChannel === "function" ? new BroadcastChannel("paulus-mapa-bv") : null;
    if (canal) {
      canal.onmessage = (e) => {
        const d = e.data || {};
        if (d.t === "ping") canal.postMessage({ t: "oi" });
        else if (d.t === "ordem" && typeof d.texto === "string") { const r = executarOrdem(d.texto.slice(0, 600)); dizer(r.texto); canal.postMessage({ t: "resp", id: d.id, entendeu: r.entendeu, texto: r.texto }); }
      };
      canal.postMessage({ t: "oi" });
      window.addEventListener("pagehide", () => { try { canal.postMessage({ t: "tchau" }); } catch (_) { /* aba já fechando */ } });
    }
  } catch (_) { /* sem canal: a caixa Ordem continua valendo */ }

  // mapa dentro de outra página (iframe): só a página que o contém fala com ele
  window.addEventListener("message", (e) => {
    const d = e.data; if (window.parent === window || e.source !== window.parent || !d || d.t !== "ordem" || typeof d.texto !== "string") return;
    const r = executarOrdem(d.texto.slice(0, 600)); dizer(r.texto);
    try { e.source.postMessage({ t: "resp", id: d.id, entendeu: r.entendeu, texto: r.texto }, e.origin === "null" ? "*" : e.origin); } catch (_) { /* sem resposta */ }
  });

  // aberto com ?ordem=... ou #ordem=...: executa depois da animação de entrada
  try {
    const po = new URLSearchParams(location.search).get("ordem") || new URLSearchParams(String(location.hash).replace(/^#/, "")).get("ordem");
    if (po) setTimeout(() => { const r = executarOrdem(po.slice(0, 600)); dizer(r.texto || "Não entendi a ordem recebida."); }, 1600);
  } catch (_) { /* sem URL útil */ }
})();

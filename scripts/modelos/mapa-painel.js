// Painel de dados do mapa 3D de Boa Vista: a aba "Painel" apresenta os números da camada que está no mapa.
// Embutido no mapa pelo gerador (scripts/montar-mapa-boa-vista.mjs, marcador PAINEL do gabarito) e executado no mesmo script, então enxerga
// M, METRICAS, metrica, norm, corDe, selecionar, definirAlturas... Nada aqui usa rede e nada é gravado no navegador.
// Só contagens e indicadores por bairro: nenhum dado de pessoa, família ou endereço de residência.
// Nomes com var/function de propósito: o mapa chama definirAlturas() e mostrarDica() antes deste trecho rodar.

var PN = { y: "", sqrt: null, faixa: null };                 // y: camada do eixo vertical; sqrt: escala em raiz nos eixos (null = automático); faixa: {k, i, ids}
var PN_NB = 8;                                               // faixas do histograma (iguais na escala da cor, para a barra ter a mesma cor do bairro no mapa)
// camadas em que somar os bairros faz sentido (contagens). Nas demais (taxas, médias, índices) o painel mostra só a mediana e a faixa.
var PN_SOMA = new Set(["tot", "saude", "educ", "social", "area", "pop", "dom", "ocup", "indig", "equip", "vias", "igara"]);

// ---------------------------------------------------------------- contas
function pnLista(k) {                                        // bairros com valor na camada k
  const g = METRICAS[k].get;
  return M.map((m) => ({ m: m, v: g(m) })).filter((x) => x.v != null && isFinite(x.v));
}
function pnQuantil(vs, p) {                                  // vs em ordem crescente
  if (!vs.length) return null;
  const i = (vs.length - 1) * p, a = Math.floor(i), b = Math.ceil(i);
  return vs[a] + (vs[b] - vs[a]) * (i - a);
}
function pnResumo(lista) {
  const vs = lista.map((x) => x.v).sort((a, b) => a - b), n = vs.length, soma = vs.reduce((a, b) => a + b, 0);
  return { n: n, soma: soma, media: n ? soma / n : null, med: pnQuantil(vs, 0.5), p10: pnQuantil(vs, 0.1), p90: pnQuantil(vs, 0.9), min: vs[0], max: vs[n - 1], vs: vs };
}
function pnPearson(xs, ys) {
  const n = xs.length; if (n < 3) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { const dx = xs[i] - mx, dy = ys[i] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
  return sxx > 0 && syy > 0 ? { r: sxy / Math.sqrt(sxx * syy), a: sxy / sxx, b: my - (sxy / sxx) * mx } : null;
}
function pnPostos(v) {                                       // postos médios (empates dividem a posição)
  const o = v.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]), r = new Array(v.length);
  for (let i = 0; i < o.length;) { let j = i; while (j + 1 < o.length && o[j + 1][0] === o[i][0]) j++; for (let k = i; k <= j; k++) r[o[k][1]] = (i + j) / 2 + 1; i = j + 1; }
  return r;
}
function pnForca(r) { const a = Math.abs(r); return a < 0.2 ? "praticamente nenhuma" : a < 0.4 ? "fraca" : a < 0.6 ? "moderada" : a < 0.8 ? "forte" : "muito forte"; }
// número curto para eixo e tabela (a ficha usa o texto inteiro da camada)
function pnf(v) { if (v == null || !isFinite(v)) return "–"; if (Math.abs(v - Math.round(v)) < 1e-9) return nf(v); const a = Math.abs(v); return a >= 100 ? nf(v) : a >= 10 ? nd(v, 1) : nd(v, 2).replace(/,?0+$/, "") || "0"; }
function pnVal(k, v) { return /^renda/.test(k) ? fmtRs(v) : METRICAS[k].fmt(v); }
function pnPorcento(k) { return /^%/.test(METRICAS[k].curto); }
function pnBin(k, v) { return Math.min(PN_NB - 1, Math.floor(norm(k, v) * PN_NB)); }
function pnCor(k, v) { return rgb(corDe(norm(k, v)), 1); }

// ---------------------------------------------------------------- faixa do histograma no mapa
function FAIXA_FORA(m) {                                     // o definirAlturas() pergunta: este bairro está fora da faixa escolhida?
  const f = PN && PN.faixa; if (!f || f.k !== metrica) return false;
  return METRICAS[metrica].get(m) != null && !f.ids.has(m.id);
}
function pnFaixa(i) {
  if (PN.faixa && PN.faixa.i === i && PN.faixa.k === metrica) PN.faixa = null;
  else {
    const ids = new Set(); pnLista(metrica).forEach((x) => { if (pnBin(metrica, x.v) === i) ids.add(x.m.id); });
    PN.faixa = { k: metrica, i: i, ids: ids };
  }
  definirAlturas(); pnRender();
}

// ---------------------------------------------------------------- posição de um bairro na camada (também usada na dica do mapa)
function pnPosicao(m) {
  if (DEST.ativo || ehCat(metrica)) return null;
  const k = METRICAS[metrica], v = k.get(m); if (v == null) return null;
  let maiores = 0, n = 0; M.forEach((x) => { const y = k.get(x); if (y != null) { n++; if (y > v) maiores++; } });
  return { pos: maiores + 1, n: n };
}
function rankTxt(m) { const p = pnPosicao(m); return p ? p.pos + "º de " + p.n : ""; }

// ---------------------------------------------------------------- pedaços da tela
function pnTile(rot, val, sub) { return '<div class="pn-t"><span>' + esc(rot) + "</span><b>" + esc(val) + "</b>" + (sub ? "<i>" + esc(sub) + "</i>" : "") + "</div>"; }

function pnCardBairro(m, k, rs) {
  const v = k.get(m);
  if (v == null) return '<div class="pn-sel"><b>' + esc(m.nome) + "</b><span>" + esc(k.sem || "sem valor nesta camada") + ". Cinza no mapa não é zero.</span></div>";
  const vs = rs.vs, abaixo = vs.filter((x) => x < v).length, p = pnPosicao(m);
  const pct = rs.n > 1 ? Math.round(100 * abaixo / (rs.n - 1)) : 100;
  let cmp = "";
  if (rs.med != null) cmp = pnPorcento(metrica) ? (v - rs.med >= 0 ? "+" : "−") + nd(Math.abs(v - rs.med), 1) + " p.p. da mediana dos bairros"
    : rs.med > 0 ? nd(v / rs.med, 1) + "× a mediana dos bairros" : "";
  // faixa: eixo na escala da cor; cada bairro é um ponto, a mediana é a risca, o escolhido fica grande
  const x = (val) => (3 + 94 * norm(metrica, val)).toFixed(2);
  const pts = pnLista(metrica).map((o) => '<circle cx="' + x(o.v) + '" cy="11" r="1.7" fill="currentColor" opacity=".42"/>').join("");
  const faixa = '<svg class="pn-strip" viewBox="0 0 100 22" preserveAspectRatio="none" role="img" aria-label="Posição do bairro entre os bairros com dado">'
    + '<line x1="3" y1="11" x2="97" y2="11" stroke="currentColor" opacity=".25"/>' + pts
    + (rs.med != null ? '<line x1="' + x(rs.med) + '" y1="2" x2="' + x(rs.med) + '" y2="20" stroke="var(--gold, #ffca6b)" stroke-width=".7" stroke-dasharray="1.4 1"/>' : "")
    + '<circle cx="' + x(v) + '" cy="11" r="3.6" fill="var(--accent)" stroke="#fff" stroke-width=".7"/></svg>';
  return '<div class="pn-sel"><div class="pn-selt"><b>' + esc(m.nome) + '</b><button class="btn pn-x" data-pn="limpar" aria-label="Tirar a seleção">✕</button></div>'
    + '<div class="pn-big">' + esc(pnVal(metrica, v)) + "</div>"
    + '<div class="pn-lin">' + (p ? "<b>" + p.pos + "º</b> de " + p.n + " bairros com dado · maior que <b>" + pct + "%</b> deles" : "") + (cmp ? " · " + esc(cmp) : "") + "</div>"
    + faixa + '<div class="pn-leg"><span>menor</span><span>risca = mediana</span><span>maior</span></div></div>';
}

function pnResumoTiles(k, rs) {
  const d = (v) => pnVal(metrica, v), por = pnPorcento(metrica), lista = pnLista(metrica);
  const nomeExt = (v) => { const g = lista.filter((x) => x.v === v); return g.length > 1 ? g.length + " bairros empatam" : g[0].m.nome; };   // empate: não escolher um bairro à toa
  const mx = { m: { nome: nomeExt(rs.max) } }, mn = { m: { nome: nomeExt(rs.min) } };
  let t = "";
  if (PN_SOMA.has(metrica)) {
    const top5 = lista.slice().sort((a, b) => b.v - a.v).slice(0, 5), s5 = top5.reduce((a, x) => a + x.v, 0);
    t += pnTile("Soma dos bairros", d(rs.soma), rs.n + " bairros com dado");
    t += pnTile("Mediana", d(rs.med), "metade dos bairros fica abaixo");
    t += pnTile("Maior", d(rs.max), mx ? mx.m.nome : "");
    t += pnTile("Menor", d(rs.min), mn ? mn.m.nome : "");
    if (rs.soma > 0 && rs.n >= 8) t += pnTile("Os 5 maiores concentram", nd(100 * s5 / rs.soma, 0) + "%", "do total dos bairros");
    if (rs.med > 0 && rs.max > 0) t += pnTile("Maior ÷ mediana", nd(rs.max / rs.med, 1) + "×", "quanto o topo se afasta do meio");
  } else {
    t += pnTile("Mediana dos bairros", d(rs.med), "não é o índice oficial da cidade");
    t += pnTile("Faixa central (80%)", pnf(rs.p10) + " a " + pnf(rs.p90), "do 10º ao 90º percentil");
    t += pnTile("Maior", d(rs.max), mx ? mx.m.nome : "");
    t += pnTile("Menor", d(rs.min), mn ? mn.m.nome : "");
    if (por && rs.max != null) t += pnTile("Amplitude", nd(rs.max - rs.min, 1) + " p.p.", "diferença entre maior e menor");
    else if (rs.min > 0) t += pnTile("Maior ÷ menor", nd(rs.max / rs.min, 1) + "×", "distância entre os extremos");
  }
  return '<div class="pn-g">' + t + "</div>";
}

function pnLeitura(k, rs) {                                  // frase pronta: o que um relatório diria, sem inventar nada além das contas
  const lista = pnLista(metrica), alto = lista.slice().sort((a, b) => b.v - a.v), nome = (x) => x.m.nome;
  const p = [];
  if (PN_SOMA.has(metrica) && rs.soma > 0 && rs.n >= 8) {
    const top = alto.slice(0, 3), s = top.reduce((a, x) => a + x.v, 0);
    p.push("Três bairros (" + top.map(nome).join(", ") + ") somam " + nd(100 * s / rs.soma, 0) + "% do total de " + k.curto + " (" + pnf(rs.soma) + ").");
  } else if (rs.n >= 2) {
    const n0 = alto.filter((x) => x.v === alto[0].v).length, n1 = alto.filter((x) => x.v === alto[alto.length - 1].v).length;
    p.push("O maior valor é " + (n0 > 1 ? n0 + " bairros empatados" : "de " + nome(alto[0])) + " (" + pnVal(metrica, alto[0].v) + ") e o menor, " + (n1 > 1 ? n1 + " bairros empatados" : "de " + nome(alto[alto.length - 1])) + " (" + pnVal(metrica, alto[alto.length - 1].v) + ").");
  }
  if (rs.med != null && rs.p10 != null) p.push("Metade dos bairros fica abaixo de " + pnVal(metrica, rs.med) + "; 8 em cada 10 ficam entre " + pnf(rs.p10) + " e " + pnf(rs.p90) + ".");
  if (rs.n < M.length) p.push((M.length - rs.n) + " dos " + M.length + " bairros estão sem dado nesta camada (cinza no mapa; não é zero).");
  return p;
}

function pnHistograma(k, rs) {
  const lista = pnLista(metrica), cont = new Array(PN_NB).fill(0);
  lista.forEach((x) => { cont[pnBin(metrica, x.v)]++; });
  const mx = Math.max.apply(null, cont) || 1, sel = selecionado ? k.get(selecionado) : null, bs = sel != null ? pnBin(metrica, sel) : -1;
  const ativa = PN.faixa && PN.faixa.k === metrica ? PN.faixa.i : -1;
  let h = '<div class="pn-hist" role="group" aria-label="Distribuição dos bairros por faixa de valor">';
  for (let i = 0; i < PN_NB; i++) {
    const lo = valorNaEscala(metrica, i / PN_NB), hi = valorNaEscala(metrica, (i + 1) / PN_NB), cor = rgb(corDe((i + 0.5) / PN_NB), 1);
    const rot = cont[i] + (cont[i] === 1 ? " bairro" : " bairros") + " entre " + pnf(lo) + " e " + pnf(hi);
    h += '<button class="pn-col' + (ativa === i ? " on" : "") + (bs === i ? " eu" : "") + '" data-pn="faixa" data-i="' + i + '" aria-pressed="' + (ativa === i) + '" aria-label="' + esc(rot + (cont[i] ? ". Toque para acender no mapa." : "")) + '" title="' + esc(rot) + '"'
      + (cont[i] ? "" : " disabled") + '><em>' + (cont[i] || "") + '</em><span class="pn-bar" style="height:' + Math.max(cont[i] ? 6 : 2, Math.round(100 * cont[i] / mx)) + "%;background:" + cor + '"></span></button>';
  }
  h += "</div>" + '<div class="pn-eix"><span>' + esc(pnf(valorNaEscala(metrica, 0))) + "</span><span>" + esc(pnf(valorNaEscala(metrica, 0.5))) + "</span><span>" + esc(pnf(valorNaEscala(metrica, 1))) + "</span></div>";
  if (ativa >= 0) {
    const i = ativa, lo = valorNaEscala(metrica, i / PN_NB), hi = valorNaEscala(metrica, (i + 1) / PN_NB);
    const ms = lista.filter((x) => pnBin(metrica, x.v) === i).sort((a, b) => b.v - a.v);
    h += '<div class="pn-faixa"><b>' + ms.length + (ms.length === 1 ? " bairro aceso" : " bairros acesos") + " no mapa</b> · de " + esc(pnf(lo)) + " a " + esc(pnf(hi)) + ' <button class="btn" data-pn="semfaixa">Ver todos</button>'
      + '<div class="pn-chips">' + ms.map((x) => '<button class="pn-chip" data-pn="ir" data-id="' + esc(x.m.id) + '">' + esc(x.m.nome) + " <i>" + esc(pnf(x.v)) + "</i></button>").join("") + "</div></div>";
  } else h += '<div class="pn-dica">Toque numa coluna para acender no mapa só os bairros dessa faixa. ' + (ESC_MIN.has(metrica) ? "Faixas de largura igual." : "As faixas seguem a escala de cor do mapa (raiz quadrada): as da esquerda são mais estreitas.") + "</div>";
  return h;
}

function pnExtremos(k, rs) {
  const lista = pnLista(metrica).sort((a, b) => b.v - a.v);
  if (lista.length < 6) return "";
  const mx = rs.max || 1, linha = (x, i, desde) => '<button class="pn-r' + (x.m === selecionado ? " sel" : "") + '" data-pn="ir" data-id="' + esc(x.m.id) + '"><span class="n">' + (desde + i) + 'º</span><span class="nm">' + esc(x.m.nome)
    + '</span><span class="v">' + esc(pnf(x.v)) + '</span><span class="tr"><i style="width:' + Math.max(2, Math.round(100 * Math.max(0, x.v) / mx)) + "%;background:" + pnCor(metrica, x.v) + '"></i></span></button>';
  const top = lista.slice(0, 5), base = lista.slice(-5);
  return "<h3>Maiores e menores</h3>" + '<div class="pn-rk">' + top.map((x, i) => linha(x, i, 1)).join("") + '<div class="pn-sep">· · ·</div>' + base.map((x, i) => linha(x, i, lista.length - 4)).join("") + "</div>"
    + '<div class="pn-dica">Barras na mesma escala do valor. A lista completa está na aba Ranking.</div>';
}

// ---------------------------------------------------------------- cruzar duas camadas
function pnOpcoesY() {                                       // camadas numéricas, na ordem e com os grupos do menu «Mostrar no mapa»
  const grupos = []; document.querySelectorAll("#camLista .cgrupo").forEach((g) => {
    const t = (g.querySelector("h3") || {}).firstChild; const itens = [];
    g.querySelectorAll("[data-metrica]").forEach((b) => {
      const key = b.dataset.metrica; if (b.hidden || key === metrica || ehCat(key) || !METRICAS[key]) return;
      let n = 0; M.forEach((m) => { const a = METRICAS[metrica].get(m), c = METRICAS[key].get(m); if (a != null && c != null) n++; });
      if (n >= 5) itens.push([key, (b.querySelector("b") || b).textContent]);
    });
    if (itens.length) grupos.push([t ? t.textContent.trim() : "", itens]);
  });
  return grupos;
}
function pnTicks(lo, hi, f, inv) { const o = []; for (let i = 0; i <= 3; i++) o.push(inv(lo + ((hi - lo) * i) / 3)); return o; }
function pnDispersao() {
  if (ehCat(metrica)) return "";
  const grupos = pnOpcoesY(), todas = [].concat.apply([], grupos.map((g) => g[1].map((i) => i[0])));
  if (!todas.length) return "";
  if (!todas.includes(PN.y)) PN.y = todas.includes("renda") ? "renda" : todas.includes("dpop") ? "dpop" : todas[0];
  const ky = METRICAS[PN.y], kx = METRICAS[metrica];
  const pts = M.map((m) => ({ m: m, x: kx.get(m), y: ky.get(m) })).filter((p) => p.x != null && p.y != null);
  let h = "<h3>Cruzar com outra camada</h3>" + '<label class="pn-sel2"><span>Eixo vertical</span><select id="pnY" aria-label="Camada do eixo vertical">'
    + grupos.map((g) => "<optgroup label=\"" + esc(g[0]) + '">' + g[1].map((i) => '<option value="' + esc(i[0]) + '"' + (i[0] === PN.y ? " selected" : "") + ">" + esc(i[1]) + "</option>").join("") + "</optgroup>").join("") + "</select></label>";
  if (pts.length < 5) return h + '<div class="pn-dica">Poucos bairros têm as duas camadas (' + pts.length + ").</div>";
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y), ass = (v) => v.slice().sort((a, b) => a - b);
  const skew = (v) => { const s = ass(v), md = pnQuantil(s, 0.5); return s[0] >= 0 && md > 0 && s[s.length - 1] / md > 4; };
  const rx = PN.sqrt == null ? skew(xs) : PN.sqrt, ry = PN.sqrt == null ? skew(ys) : PN.sqrt;
  const fx = rx ? (v) => Math.sqrt(Math.max(0, v)) : (v) => v, ix = rx ? (t) => t * t : (t) => t, fy = ry ? (v) => Math.sqrt(Math.max(0, v)) : (v) => v, iy = ry ? (t) => t * t : (t) => t;
  const W0 = 330, H0 = 250, L = 44, R = 10, T = 10, B = 34;
  const x0 = Math.min.apply(null, xs.map(fx)), x1 = Math.max.apply(null, xs.map(fx)), y0 = Math.min.apply(null, ys.map(fy)), y1 = Math.max.apply(null, ys.map(fy));
  const px = (v) => L + ((fx(v) - x0) / ((x1 - x0) || 1)) * (W0 - L - R), py = (v) => H0 - B - ((fy(v) - y0) / ((y1 - y0) || 1)) * (H0 - B - T);
  PN.cur = !!(rx || ry);
  const pr = pnPearson(xs, ys), sp = pnPearson(pnPostos(xs), pnPostos(ys));
  const pr2 = pnPearson(xs.map(fx), ys.map(fy));               // reta no espaço desenhado (se o eixo está em raiz, a reta é nele)
  let svg = '<svg class="pn-sc" viewBox="0 0 ' + W0 + " " + H0 + '" role="img" aria-label="Dispersão: cada ponto é um bairro">';
  pnTicks(y0, y1, fy, iy).forEach((tv, i) => { const yy = py(tv); svg += '<line x1="' + L + '" x2="' + (W0 - R) + '" y1="' + yy.toFixed(1) + '" y2="' + yy.toFixed(1) + '" class="g"/><text x="' + (L - 5) + '" y="' + (yy + 3.5).toFixed(1) + '" text-anchor="end">' + esc(pnf(tv)) + "</text>"; });
  pnTicks(x0, x1, fx, ix).forEach((tv, i) => { const xx = px(tv); svg += '<line y1="' + T + '" y2="' + (H0 - B) + '" x1="' + xx.toFixed(1) + '" x2="' + xx.toFixed(1) + '" class="g"/><text y="' + (H0 - B + 14) + '" x="' + xx.toFixed(1) + '" text-anchor="' + (i === 0 ? "start" : i === 3 ? "end" : "middle") + '">' + esc(pnf(tv)) + "</text>"; });
  svg += '<text class="ax" x="' + ((L + W0 - R) / 2) + '" y="' + (H0 - 3) + '" text-anchor="middle">' + esc(kx.curto) + (rx ? " (escala em raiz)" : "") + "</text>";
  svg += '<text class="ax" transform="translate(11 ' + ((T + H0 - B) / 2) + ') rotate(-90)" text-anchor="middle">' + esc(ky.curto) + (ry ? " (raiz)" : "") + "</text>";
  if (pr2 && pts.length >= 8) { const a = x0, c = x1; svg += '<line class="tend" x1="' + px(ix(a)).toFixed(1) + '" y1="' + py(iy(pr2.a * a + pr2.b)).toFixed(1) + '" x2="' + px(ix(c)).toFixed(1) + '" y2="' + py(iy(pr2.a * c + pr2.b)).toFixed(1) + '"/>'; }
  // rótulos: o bairro escolhido e os dois mais distantes da tendência
  const rot = new Set(); if (selecionado) rot.add(selecionado.id);
  if (pr2) pts.map((p) => ({ p: p, e: Math.abs(fy(p.y) - (pr2.a * fx(p.x) + pr2.b)) })).sort((a, b) => b.e - a.e).slice(0, 2).forEach((o) => rot.add(o.p.m.id));
  pts.forEach((p) => {
    const on = selecionado === p.m;
    svg += '<circle class="pt' + (on ? " eu" : "") + '" data-pn="ponto" data-id="' + esc(p.m.id) + '" cx="' + px(p.x).toFixed(1) + '" cy="' + py(p.y).toFixed(1) + '" r="' + (on ? 6 : 4.3) + '" fill="' + pnCor(metrica, p.x) + '" tabindex="0" role="button" aria-label="' + esc(p.m.nome + ": " + pnVal(metrica, p.x) + " e " + pnVal(PN.y, p.y)) + '"><title>' + esc(p.m.nome + " · " + pnVal(metrica, p.x) + " · " + pnVal(PN.y, p.y)) + "</title></circle>";
  });
  const usados = [];                                         // rótulos que já ocupam lugar: o que bate em outro é pulado (o bairro escolhido vem primeiro)
  pts.slice().sort((a, b) => (b.m === selecionado) - (a.m === selecionado)).forEach((p) => {
    if (!rot.has(p.m.id)) return;
    const cx = px(p.x), flip = cx > W0 - 100, w = 5.6 * p.m.nome.length, x = cx + (flip ? -8 : 8), y = Math.max(T + 9, py(p.y) - 7), a = flip ? x - w : x;
    if (usados.some((u) => a < u[1] && a + w > u[0] && Math.abs(y - u[2]) < 12)) return;
    usados.push([a, a + w, y]);
    svg += '<text class="rot" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" text-anchor="' + (flip ? "end" : "start") + '">' + esc(p.m.nome) + "</text>";
  });
  svg += "</svg>";
  h += svg;
  if (pr) {
    const rr = sp ? sp.r : pr.r, fraca = Math.abs(rr) < 0.2;  // a leitura usa o Spearman (por posição): não é puxado por um bairro muito grande
    h += '<div class="pn-r2"><b>ρ = ' + nd(rr, 2) + "</b> (Spearman) · <b>r = " + nd(pr.r, 2) + "</b> (Pearson) · " + pts.length + " bairros</div>"
      + '<div class="pn-dica">Relação <b>' + pnForca(rr) + "</b>: " + (fraca ? "quase não há padrão entre " : rr > 0 ? "bairros com mais " : "bairros com mais ") + esc(kx.curto) + (fraca ? " e " : rr > 0 ? " tendem a ter mais " : " tendem a ter menos ") + esc(ky.curto) + (fraca ? "" : "") + ". Cada ponto é um bairro, na cor da camada do mapa. "
      + "Isso descreve bairros, não pessoas, e não mostra causa.</div>";
  }
  h += '<div class="pn-bt"><button class="btn" data-pn="raiz">' + (rx || ry ? "Eixos em escala linear" : "Eixos em raiz quadrada") + "</button></div>";
  return h;
}

// ---------------------------------------------------------------- perfil do bairro e comparação por zona
var PN_PERFIL = [["pop", "Moradores"], ["dpop", "Habitantes por km²"], ["renda", "Renda média do responsável"], ["c14", "Crianças (0 a 14)"], ["i60", "Idosos (60+)"], ["alf", "Alfabetizados"],
  ["agua", "Água da rede"], ["esg", "Esgoto na rede"], ["lixo", "Lixo coletado"], ["equip", "Equipamentos públicos"], ["tot", "Lugares mapeados"]];
function pnPerfil(m) {                                       // onde o bairro fica (0 a 100) entre os bairros, em várias camadas; é posição, não nota
  const linhas = PN_PERFIL.map((it) => {
    const g = METRICAS[it[0]].get, v = g(m); if (v == null) return null;
    const vs = M.map(g).filter((x) => x != null); if (vs.length < 5) return null;
    return { k: it[0], rot: it[1], v: v, pct: Math.round(100 * vs.filter((x) => x < v).length / (vs.length - 1)), n: vs.length };
  }).filter(Boolean);
  if (linhas.length < 3) return "";
  return "<h3>Perfil de " + esc(m.nome) + '</h3><div class="pn-pf">' + linhas.map((l) => '<button class="pn-pl' + (l.k === metrica ? " on" : "") + '" data-pn="camada" data-k="' + l.k + '" title="Ver esta camada no mapa"><span class="r">' + esc(l.rot) + '</span><span class="v">' + esc(pnVal(l.k, l.v)) + '</span><span class="tr"><i style="left:' + l.pct + '%"></i></span></button>').join("")
    + '</div><div class="pn-dica">O ponto mostra a posição entre os bairros com dado (esquerda: menor valor, direita: maior). É posição, não nota: valor alto não quer dizer melhor. Toque numa linha para ver a camada no mapa.</div>';
}
function pnPorZona(k, rs) {
  if (!ZONAS.length || ehCat(metrica)) return "";
  const soma = PN_SOMA.has(metrica), grupos = ZONA_NOME.concat([""]).map((z) => {
    const ms = M.filter((m) => (m.zona || "") === z && k.get(m) != null), vs = ms.map((m) => k.get(m)).sort((a, b) => a - b);
    return { z: z || "Sem zona na tabela", n: ms.length, val: !vs.length ? null : soma ? vs.reduce((a, b) => a + b, 0) : pnQuantil(vs, 0.5) };
  }).filter((g) => g.n > 0);
  if (grupos.length < 2) return "";
  const mx = Math.max.apply(null, grupos.map((g) => Math.max(0, g.val)).concat([1e-9])), cor = (i) => rgb(ZONA_COR[i] || SEM_DADO, 1);
  return "<h3>" + (soma ? "Soma" : "Mediana") + " por zona histórica</h3>" + '<div class="pn-rk">' + grupos.map((g, i) => '<div class="pn-r"><span class="nm" style="grid-column:1/3">' + esc(g.z) + ' <small>· ' + g.n + (g.n === 1 ? " bairro" : " bairros") + '</small></span><span class="v">' + esc(pnf(g.val)) + '</span><span class="tr"><i style="width:' + Math.max(2, Math.round(100 * Math.max(0, g.val) / mx)) + "%;background:" + cor(i) + '"></i></span></div>').join("") + "</div>"
    + '<div class="pn-dica">Zonas do Plano Diretor de 1991 (tabela do Censo 2000), só bairros com dado nesta camada. ' + (soma ? "" : "Mediana dos bairros de cada zona, não o índice da zona. ") + "</div>";
}

// ---------------------------------------------------------------- exportar
function pnCsv() {
  const k = METRICAS[metrica], lista = pnLista(metrica).sort((a, b) => b.v - a.v), rs = pnResumo(lista), n = lista.length;
  const linhas = [["Posição", "Bairro", "Valor (" + k.curto + ")", "Maior que % dos bairros", "Valor ÷ mediana"]];
  lista.forEach((x, i) => linhas.push([i + 1, x.m.nome, String(x.v).replace(".", ","), n > 1 ? Math.round(100 * rs.vs.filter((y) => y < x.v).length / (n - 1)) : 100, rs.med > 0 ? nd(x.v / rs.med, 2) : ""]));
  M.filter((m) => k.get(m) == null).forEach((m) => linhas.push(["–", m.nome, "sem dado", "", ""]));
  baixarCsv("boa-vista-" + metrica + ".csv", linhas);
}
function pnTextoResumo() {
  const k = METRICAS[metrica], lista = pnLista(metrica), rs = pnResumo(lista);
  const alto = lista.slice().sort((a, b) => b.v - a.v), t = [k.nome, "Boa Vista (RR), " + rs.n + " de " + M.length + " bairros com dado."];
  if (PN_SOMA.has(metrica)) t.push("Soma: " + pnVal(metrica, rs.soma) + ".");
  t.push("Mediana: " + pnVal(metrica, rs.med) + ". Maior: " + alto[0].m.nome + " (" + pnVal(metrica, alto[0].v) + "). Menor: " + alto[alto.length - 1].m.nome + " (" + pnVal(metrica, alto[alto.length - 1].v) + ").");
  pnLeitura(k, rs).forEach((x) => { if (!/^Metade|^O maior|sem dado/.test(x)) t.push(x); });
  t.push("Cinco maiores: " + alto.slice(0, 5).map((x) => x.m.nome + " " + pnf(x.v)).join("; ") + ".");
  t.push("Fonte: mapa Boa Vista 3D (Paulus); ver o aviso de fontes e limites na aba Ficha.");
  return t.join("\n");
}

// ---------------------------------------------------------------- aba
function htmlPainel(c) {                                     // mantém a rolagem quando o painel só se atualiza (escolher bairro, faixa, camada do eixo)
  const st = c.dataset.dono === "painel" ? c.scrollTop : 0;
  pnMonta(c); c.dataset.dono = "painel"; c.scrollTop = st;
}
function pnMonta(c) {
  const k = METRICAS[metrica];
  let h = "<h2>Painel de dados</h2>" + '<div class="sub">' + esc(k.nome) + " · troque em «Mostrar no mapa»</div>";
  if (DEST.ativo) h += '<div class="pn-dica">Há um destaque no mapa. O painel mostra a camada «' + esc(k.nome) + "» por baixo dele.</div>";
  if (ehCat(metrica)) {                                      // zona e territórios: grupos, não quantidades
    const cont = new Map(); let sem = 0, pop = new Map();
    M.forEach((m) => { const v = k.get(m); if (v == null) { sem++; return; } cont.set(v, (cont.get(v) || 0) + 1); pop.set(v, (pop.get(v) || 0) + (m.pop || 0)); });
    const itens = [...cont.entries()].sort((a, b) => b[1] - a[1]), mx = itens.length ? itens[0][1] : 1;
    h += "<h3>Bairros por grupo</h3>" + '<div class="pn-rk">' + itens.map(([v, n]) => '<div class="pn-r"><span class="nm" style="grid-column:1/3">' + esc(k.fmt(v) || "–") + '</span><span class="v">' + n + '</span><span class="tr"><i style="width:' + Math.round(100 * n / mx) + '%"></i></span></div>').join("") + "</div>"
      + '<div class="pn-dica">' + (sem ? sem + " bairros fora da lista (cinza no mapa). " : "") + "Esta camada é por categoria: o painel conta bairros, não compara valores. A legenda do mapa tem a população de cada grupo.</div>";
    c.innerHTML = h; return;
  }
  const lista = pnLista(metrica);
  if (lista.length < 3) { c.innerHTML = h + '<div class="pn-dica">Poucos bairros têm dado nesta camada (' + lista.length + ").</div>"; return; }
  const rs = pnResumo(lista);
  if (selecionado) h += pnCardBairro(selecionado, k, rs); else h += '<div class="pn-dica">Toque num bairro do mapa para ver onde ele fica entre os outros.</div>';
  if (selecionado) h += pnPerfil(selecionado);
  h += pnResumoTiles(k, rs);
  const leit = pnLeitura(k, rs); if (leit.length) h += '<div class="pn-leit">' + leit.map((x) => "<p>" + esc(x) + "</p>").join("") + "</div>";
  h += "<h3>Distribuição</h3>" + pnHistograma(k, rs) + pnExtremos(k, rs) + pnPorZona(k, rs) + pnDispersao();
  h += '<h3>Levar os números</h3><div class="pn-bt"><button class="btn" data-pn="copiar">Copiar resumo</button><button class="btn" data-pn="csv">Baixar tabela (.csv)</button></div><div class="pn-dica" id="pnMsg" aria-live="polite"></div>';
  const sem = M.filter((m) => k.get(m) == null);
  if (sem.length) h += '<details class="dica"><summary>' + sem.length + " bairros sem dado nesta camada</summary>" + esc(sem.map((m) => m.nome).join(", ")) + ". " + esc(k.sem || "") + " Cinza no mapa significa sem dado, não zero.</details>";
  h += '<div class="aviso">' + esc(AVISO_OSM) + " " + esc(AVISO_IBGE) + " Só contagem e indicador por bairro: nada de pessoa, família ou endereço de residência.</div>";
  c.innerHTML = h;
}
function pnRender() { if (aba === "painel") htmlPainel($("corpo")); }
function pnMsg(t) { const e = $("pnMsg"); if (e) { e.textContent = t; setTimeout(() => { if (e.textContent === t) e.textContent = ""; }, 2600); } }

var CORPO_PN = $("corpo");
CORPO_PN.addEventListener("click", (e) => {
  if (aba !== "painel") return;
  const b = e.target.closest ? e.target.closest("[data-pn]") : null; if (!b) return;
  const a = b.dataset.pn;
  if (a === "faixa") pnFaixa(+b.dataset.i);
  else if (a === "semfaixa") { PN.faixa = null; definirAlturas(); pnRender(); }
  else if (a === "ir" || a === "ponto") { const m = porId(b.dataset.id); if (m) selecionar(m, false); }
  else if (a === "limpar") selecionar(null);
  else if (a === "camada") { if (Object.prototype.hasOwnProperty.call(METRICAS, b.dataset.k)) mudarMetrica(b.dataset.k); }
  else if (a === "raiz") { PN.sqrt = !PN.cur; pnRender(); }
  else if (a === "copiar") copiarTexto(pnTextoResumo()).then(() => pnMsg("Resumo copiado."));
  else if (a === "csv") { pnCsv(); pnMsg("Tabela baixada."); }
});
CORPO_PN.addEventListener("change", (e) => { if (aba === "painel" && e.target && e.target.id === "pnY") { PN.y = e.target.value; pnRender(); } });
CORPO_PN.addEventListener("keydown", (e) => { if (aba === "painel" && (e.key === "Enter" || e.key === " ") && e.target && e.target.getAttribute && e.target.getAttribute("data-pn") === "ponto") { e.preventDefault(); const m = porId(e.target.dataset.id); if (m) selecionar(m, false); } });
CORPO_PN.addEventListener("pointerover", (e) => {            // passar o ponteiro num ponto da dispersão acende o bairro no mapa
  if (aba !== "painel") return; const p = e.target.closest ? e.target.closest("circle.pt") : null; if (!p) return;
  const m = porId(p.dataset.id); if (m && sobre !== m) { sobre = m; sujo = true; marcarLegenda(); }
});
CORPO_PN.addEventListener("pointerout", (e) => { if (aba === "painel" && e.target.closest && e.target.closest("circle.pt") && sobre) { sobre = null; sujo = true; marcarLegenda(); } });

// Apresentação dos dados que a pessoa coloca no mapa 3D de Boa Vista. Embutido pelo gerador depois de mapa-cenas.js (mesmo script:
// enxerga TAB, M, METRICAS, CENAS, cnValida...). Ao colocar uma tabela, os slides são montados sozinhos, viram as primeiras cenas da
// apresentação (com gráfico de barras no cartão) e podem ser baixados num arquivo .html que abre sem internet. Nada usa rede.
// Só totais: nunca nome, CPF, NIS, telefone ou endereço; grupo com menos de 5 registros não é detalhado.

// <<APRES-DADOS-PURA
// Recebe números já somados por bairro e devolve os slides (texto + barras). Não lê a tela: é testada à parte.
function slidesDosDados(e) {
  const f = e.fmt, L = e.itens.filter((x) => x.v != null && isFinite(x.v)).sort((a, b) => b.v - a.v || a.nome.localeCompare(b.nome, "pt-BR"));
  if (!L.length) return [];
  const inteiro = (v) => Math.round(v).toLocaleString("pt-BR"), pct = (v) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";
  const soma = L.reduce((s, x) => s + x.v, 0), aditivo = ["soma", "contar", "distintos"].includes(e.modo) && soma > 0 && L[L.length - 1].v >= 0;
  const meio = L.length % 2 ? L[(L.length - 1) / 2].v : (L[L.length / 2 - 1].v + L[L.length / 2].v) / 2;
  const barra = (x, txt) => [x.nome, x.v, txt || f(x.v)];
  const lista = (l) => l.map((x) => x.nome + " (" + f(x.v) + ")").join(", ");
  const out = [], add = (s) => { out.push(Object.assign({ g: [], sel: null, metrica: "meus", foco: "dados" }, s)); };

  add({ t: "Visão geral: " + e.rotulo,
    n: (aditivo ? "Total nos bairros do mapa: " + f(soma) + ". " : "") + L.length + " de " + e.totalBairros + " bairros têm valor. Valor do meio entre eles (mediana): " + f(meio) + "."
      + (e.origem ? " Fonte: " + e.origem + "." : "") + (e.filtro ? " Filtro: " + e.filtro + "." : "") });

  const achados = ["Maior: " + L[0].nome + " (" + f(L[0].v) + ")."];
  if (L.length >= 6 && L[0].v !== L[L.length - 1].v) achados.push("Menor entre os que têm registro: " + L[L.length - 1].nome + " (" + f(L[L.length - 1].v) + ").");
  if (aditivo && L.length >= 6) achados.push("Os 3 maiores somam " + pct(100 * L.slice(0, 3).reduce((a, x) => a + x.v, 0) / soma) + " do total.");
  const semRede = L.slice(0, 5).filter((x) => x.social === 0);
  if (semRede.length) achados.push("Entre os " + Math.min(5, L.length) + " maiores, sem unidade de assistência social no diretório: " + semRede.map((x) => x.nome).join(", ") + ".");
  if (e.linhas > e.ligadas) achados.push(inteiro(e.linhas - e.ligadas) + " linha(s) ficaram fora do mapa.");
  if (L.length > 1) add({ t: "Principais achados", n: achados.map((x) => "• " + x).join("\n") });

  const top = L.slice(0, 5);
  add({ t: L.length > 1 ? "Onde o valor é maior" : "Bairro com valor", n: lista(top.slice(0, 3)) + ".", g: top.map((x) => barra(x)) });

  const lider = L[0];
  add({ t: "Destaque: " + lider.nome,
    n: lider.nome + " tem " + f(lider.v) + (aditivo && L.length > 1 ? ", " + pct(100 * lider.v / soma) + " do total" : "") + (L.length > 1 && meio > 0 ? ". A mediana dos bairros é " + f(meio) : "") + "."
      + (lider.pop > 0 ? " Moradores no Censo 2022: " + inteiro(lider.pop) + "." : ""), sel: lider.id, foco: "bairro" });

  if (L.length >= 6 && L[0].v !== L[L.length - 1].v) {
    const men = L.slice(-5).reverse();
    add({ t: "Onde o valor é menor", n: "Só entre os bairros que aparecem na tabela: bairro cinza não tem registro, não é zero. " + lista(men.slice(0, 3)) + ".", g: men.map((x) => barra(x)) });
  }

  if (aditivo && L.length >= 6) {
    const n = L.length >= 12 ? 5 : 3, s = L.slice(0, n).reduce((a, x) => a + x.v, 0), resto = soma - s;
    add({ t: "Concentração", n: n + " bairros reúnem " + pct(100 * s / soma) + " do total; os outros " + (L.length - n) + " ficam com " + pct(100 * resto / soma) + ".",
      g: [[n + " maiores", s, pct(100 * s / soma)], ["Demais " + (L.length - n), resto, pct(100 * resto / soma)]] });
  }

  if (aditivo) {
    const z = new Map(); L.forEach((x) => { const k = x.zona || "Sem zona definida"; z.set(k, (z.get(k) || 0) + x.v); });
    const zs = [...z.entries()].sort((a, b) => b[1] - a[1]);
    if (zs.length > 1) add({ t: "Por zona da cidade", n: zs[0][0] + " tem a maior parte: " + f(zs[0][1]) + " (" + pct(100 * zs[0][1] / soma) + "). Zonas pela divisão histórica do mapa.",
      g: zs.map((x) => [x[0], x[1], f(x[1]) + " · " + pct(100 * x[1] / soma)]), foco: "geral" });

    const MIN_POP = 500, ph = L.filter((x) => x.pop >= MIN_POP).map((x) => ({ nome: x.nome, v: 1000 * x.v / x.pop })).sort((a, b) => b.v - a.v);
    const um = (v) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
    if (ph.length >= 3) add({ t: "Proporcional à população", n: "Por mil moradores (Censo 2022), onde pesa mais: " + ph[0].nome + " (" + um(ph[0].v) + "). Ficam de fora bairros com menos de " + MIN_POP + " moradores.",
      g: ph.slice(0, 5).map((x) => [x.nome, x.v, um(x.v) + " por mil"]), metrica: "porhab" });
  }

  if (L.some((x) => x.social != null)) add({ t: "Rede de assistência nos maiores",
    n: "Unidades de assistência social do diretório do Paulus nos bairros de maior valor. O diretório é incompleto e não mostra o território de referência de cada CRAS: confirme antes de concluir que falta atendimento.",
    g: L.slice(0, 6).map((x) => [x.nome, x.v, f(x.v) + " · " + (x.social ? x.social + (x.social === 1 ? " unidade" : " unidades") : "nenhuma no diretório")]) });

  // Quem está nos registros (tabela de cadastro): categorias da tabela inteira. Grupos com menos de 5 vão juntos para "Demais".
  let feitos = 0;
  (e.perfil || []).forEach((c) => {
    if (feitos >= 4 || !c.total || c.total < 5) return;
    const vis = (c.itens || []).filter((x) => x.n >= 5 && !/^outr[ao]s$/i.test(x.r)).sort((a, b) => b.n - a.n).slice(0, 6);
    if (!vis.length || (vis.length < 2 && vis[0].n === c.total)) return;
    const demais = c.total - vis.reduce((a, x) => a + x.n, 0), g = vis.map((x) => [String(x.r).slice(0, 40), x.n, inteiro(x.n) + " · " + pct(100 * x.n / c.total)]);
    if (!c.multi && demais > 0) g.push(["Demais", demais, inteiro(demais) + " · " + pct(100 * demais / c.total)]);
    add({ t: "Nos registros: " + c.rot, n: inteiro(c.total) + " registros com essa informação" + (c.sem > 0 ? "; " + inteiro(c.sem) + " sem" : "") + "." + (c.multi ? " Uma pessoa pode marcar mais de uma resposta." : ""), g: g, foco: "geral" });
    feitos++;
  });

  const lim = [];
  if (e.linhas) lim.push(inteiro(e.ligadas) + " de " + inteiro(e.linhas) + " linhas foram ligadas a um bairro" + (e.linhas > e.ligadas ? "; " + inteiro(e.linhas - e.ligadas) + " ficaram de fora do mapa" : "") + ".");
  if (e.ignoradas) lim.push(inteiro(e.ignoradas) + " linha(s) sem número foram ignoradas.");
  if (e.escondidos) lim.push(e.escondidos + " bairro(s) com poucas linhas ficaram escondidos.");
  if (!aditivo && e.modo !== "contar") lim.push("Média, maior, menor e % não são somados entre bairros; bairro com poucas linhas pode enganar.");
  lim.push("Bairro em cinza não apareceu na tabela (não é zero). Os contornos são do OpenStreetMap e não são o limite oficial.");
  add({ t: "Como ler estes números", n: lim.join(" "), foco: "geral" });
  return out;
}
// .pptx mínimo feito à mão (zip sem compressão): textos e barras são caixas editáveis; o mapa entra como imagem.
function adZip(arqs) {
  const enc = new TextEncoder(), tab = [];
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; tab[n] = c >>> 0; }
  const crc = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = tab[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const cab = (tam, campos) => { const d = new DataView(new ArrayBuffer(tam)); campos.forEach((x) => (x[2] === 4 ? d.setUint32(x[0], x[1], true) : d.setUint16(x[0], x[1], true))); return new Uint8Array(d.buffer); };
  const partes = [], indice = []; let pos = 0;
  arqs.forEach((a) => {
    const nome = enc.encode(a[0]), dado = typeof a[1] === "string" ? enc.encode(a[1]) : a[1], c = crc(dado), n = dado.length;
    partes.push(cab(30, [[0, 0x04034b50, 4], [4, 20], [6, 0x800], [12, 33], [14, c, 4], [18, n, 4], [22, n, 4], [26, nome.length]]), nome, dado);
    indice.push(cab(46, [[0, 0x02014b50, 4], [4, 20], [6, 20], [8, 0x800], [14, 33], [16, c, 4], [20, n, 4], [24, n, 4], [28, nome.length], [42, pos, 4]]), nome);
    pos += 30 + nome.length + n;
  });
  const tamIndice = indice.reduce((s, x) => s + x.length, 0);
  const tudo = partes.concat(indice, [cab(22, [[0, 0x06054b50, 4], [8, arqs.length], [10, arqs.length], [12, tamIndice, 4], [16, pos, 4]])]);
  const out = new Uint8Array(tudo.reduce((s, x) => s + x.length, 0)); let o = 0; tudo.forEach((x) => { out.set(x, o); o += x.length; });
  return out;
}
// slides: [{t, n, g, img (bytes JPEG ou nada), iw, ih}]
function adPptx(slides, rodape) {
  const x = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const NS = ' xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/", CT = "application/vnd.openxmlformats-officedocument.";
  const rels = (l) => XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + l.map((r, i) => '<Relationship Id="rId' + (i + 1) + '" Type="' + R + r[0] + '" Target="' + r[1] + '"/>').join("") + "</Relationships>";
  const xf = (px, py, w, h) => '<a:xfrm><a:off x="' + Math.round(px) + '" y="' + Math.round(py) + '"/><a:ext cx="' + Math.round(w) + '" cy="' + Math.round(h) + '"/></a:xfrm>';
  const cor = (c) => '<a:solidFill><a:srgbClr val="' + c + '"/></a:solidFill>';
  const arvore = (corpo) => '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>' + corpo + "</p:spTree>";
  const texto = (id, px, py, w, h, linhas, tam, tinta, negrito, alinha) => '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="Texto ' + id + '"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>' + xf(px, py, w, h) + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0"><a:normAutofit/></a:bodyPr><a:lstStyle/>'
    + linhas.map((l) => "<a:p>" + (alinha ? '<a:pPr algn="' + alinha + '"/>' : "") + '<a:r><a:rPr lang="pt-BR" sz="' + tam + '"' + (negrito ? ' b="1"' : "") + ">" + cor(tinta) + "</a:rPr><a:t>" + x(l) + "</a:t></a:r></a:p>").join("") + "</p:txBody></p:sp>";
  const caixa = (id, px, py, w, h, c) => '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="Barra ' + id + '"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>' + xf(px, py, w, h) + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>' + cor(c) + "</p:spPr></p:sp>";
  const imagens = [], arqs = [];
  slides.forEach((s, i) => {
    let id = 2, corpo = texto(id++, 420000, 300000, 11350000, 700000, [s.t], 3000, "F3F6F0", true);
    const larg = s.img ? 4200000 : 11350000, linhas = String(s.n || "").split("\n"), g = s.g || [];
    const altTexto = g.length ? 1500000 : 4900000;
    corpo += texto(id++, 420000, 1150000, larg, altTexto, linhas, s.capa ? 2000 : g.length ? 1300 : 1600, "F3F6F0", false);
    const max = Math.max(...g.map((b) => Math.abs(b[1])), 0) || 1, passo = Math.min(560000, 3500000 / (g.length || 1));
    g.forEach((b, j) => {
      const y = 2750000 + j * passo;
      corpo += texto(id++, 420000, y, larg * 0.48, 240000, [b[0]], 1200, "F3F6F0", false) + texto(id++, 420000 + larg * 0.48, y, larg * 0.52, 240000, [b[2]], 1200, "F3F6F0", true, "r")
        + caixa(id++, 420000, y + passo * 0.56, Math.max(40000, larg * Math.abs(b[1]) / max), Math.min(110000, passo * 0.25), "78C86E");
    });
    const r = [["slideLayout", "../slideLayouts/slideLayout1.xml"]];
    if (s.img) {
      imagens.push(["ppt/media/image" + (i + 1) + ".jpeg", s.img]); r.push(["image", "../media/image" + (i + 1) + ".jpeg"]);
      const k = Math.min(6900000 / s.iw, 5000000 / s.ih), w = s.iw * k, h = s.ih * k;
      corpo += '<p:pic><p:nvPicPr><p:cNvPr id="' + id++ + '" name="Mapa" descr="' + x("Mapa 3D de Boa Vista: " + s.t) + '"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>' + xf(4880000 + (6900000 - w) / 2, 1150000 + (5000000 - h) / 2, w, h) + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>';
    }
    corpo += texto(id++, 420000, 6420000, 11350000, 250000, [rodape + " · " + (i + 1) + " de " + slides.length], 900, "B1C3B8", false);
    arqs.push(["ppt/slides/slide" + (i + 1) + ".xml", XML + "<p:sld" + NS + "><p:cSld><p:bg><p:bgPr>" + cor("07110E") + "<a:effectLst/></p:bgPr></p:bg>" + arvore(corpo) + "</p:cSld></p:sld>"],
      ["ppt/slides/_rels/slide" + (i + 1) + ".xml.rels", rels(r)]);
  });
  const tres = (s) => s + s + s, chapado = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  const cores = [["dk1", "000000"], ["lt1", "FFFFFF"], ["dk2", "07110E"], ["lt2", "F3F6F0"], ["accent1", "78C86E"], ["accent2", "1E8A96"], ["accent3", "FDE778"], ["accent4", "FF9A62"], ["accent5", "4AA3FF"], ["accent6", "B48CFF"], ["hlink", "4AA3FF"], ["folHlink", "B48CFF"]];
  const fonte = '<a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/>';
  const tema = XML + '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Paulus"><a:themeElements><a:clrScheme name="Paulus">' + cores.map((c) => "<a:" + c[0] + '><a:srgbClr val="' + c[1] + '"/></a:' + c[0] + ">").join("")
    + '</a:clrScheme><a:fontScheme name="Paulus"><a:majorFont>' + fonte + "</a:majorFont><a:minorFont>" + fonte + '</a:minorFont></a:fontScheme><a:fmtScheme name="Paulus"><a:fillStyleLst>' + tres(chapado) + "</a:fillStyleLst><a:lnStyleLst>" + tres('<a:ln w="9525">' + chapado + "</a:ln>") + "</a:lnStyleLst><a:effectStyleLst>" + tres("<a:effectStyle><a:effectLst/></a:effectStyle>") + "</a:effectStyleLst><a:bgFillStyleLst>" + tres(chapado) + "</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>";
  const tipo = (parte, t) => '<Override PartName="' + parte + '" ContentType="' + CT + t + '+xml"/>';
  const base = [
    ["[Content_Types].xml", XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/>'
      + tipo("/ppt/presentation.xml", "presentationml.presentation.main") + tipo("/ppt/slideMasters/slideMaster1.xml", "presentationml.slideMaster") + tipo("/ppt/slideLayouts/slideLayout1.xml", "presentationml.slideLayout") + tipo("/ppt/theme/theme1.xml", "theme")
      + slides.map((s, i) => tipo("/ppt/slides/slide" + (i + 1) + ".xml", "presentationml.slide")).join("") + "</Types>"],
    ["_rels/.rels", rels([["officeDocument", "ppt/presentation.xml"]])],
    ["ppt/presentation.xml", XML + "<p:presentation" + NS + '><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>' + slides.map((s, i) => '<p:sldId id="' + (256 + i) + '" r:id="rId' + (i + 2) + '"/>').join("") + '</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>'],
    ["ppt/_rels/presentation.xml.rels", rels([["slideMaster", "slideMasters/slideMaster1.xml"]].concat(slides.map((s, i) => ["slide", "slides/slide" + (i + 1) + ".xml"])))],
    ["ppt/slideMasters/slideMaster1.xml", XML + "<p:sldMaster" + NS + "><p:cSld>" + arvore("") + '</p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>'],
    ["ppt/slideMasters/_rels/slideMaster1.xml.rels", rels([["slideLayout", "../slideLayouts/slideLayout1.xml"], ["theme", "../theme/theme1.xml"]])],
    ["ppt/slideLayouts/slideLayout1.xml", XML + "<p:sldLayout" + NS + ' type="blank"><p:cSld name="Em branco">' + arvore("") + "</p:cSld></p:sldLayout>"],
    ["ppt/slideLayouts/_rels/slideLayout1.xml.rels", rels([["slideMaster", "../slideMasters/slideMaster1.xml"]])],
    ["ppt/theme/theme1.xml", tema]];
  return adZip(base.concat(arqs, imagens));
}
// APRES-DADOS-PURA>>

function adEntrada() {
  const t = TAB.tab, r = TAB.res; if (!t || !TAB.ativa || !r) return null;
  const itens = M.filter((m) => m.meus != null).map((m) => ({ id: m.id, nome: m.nome, v: m.meus, pop: m.pop, zona: m.zona || "", social: m.eqc.social || 0 }));
  const modo = modoEfetivo(), cadastro = modo === "contar" || modo === "distintos" || t.cabec.length > 6;   // só ficha de cadastro (uma linha por registro) tem "quem está nos dados"
  let perfil = [];
  if (cadastro) {
    try { const p = perfilDoBairro(t, TAB.loc, null, { fCol: TAB.fCol, fVal: TAB.fVal }); perfil = p.campos.concat(p.extras || []).filter((c) => c.tipo !== "num"); }
    catch (e) { perfil = []; }
  }
  return { rotulo: METRICAS.meus.nome, modo: modo, origem: TAB.origem, itens: itens, totalBairros: M.length, linhas: t.linhas.length, ligadas: TAB.loc ? TAB.loc.ok : 0,
    ignoradas: r.ignoradas || 0, escondidos: r.escondidos || 0, filtro: TAB.fCol >= 0 && TAB.fVal !== "" ? t.cabec[TAB.fCol] + " = " + TAB.fVal : "",
    perfil: perfil, fmt: (v) => fmtNum(v) + (TAB.sufixo || "") };
}
function adCamera(s) {
  if (s.foco === "bairro" && porId(s.sel)) return cnDeBairro(porId(s.sel));
  const L = M.filter((m) => m.meus != null);
  if (s.foco !== "dados" || !L.length) return cnGeral();
  const xs = L.map((m) => m.rx), ys = L.map((m) => m.ry), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return { tx: (x0 + x1) / 2, ty: (y0 + y1) / 2, dist: distAjuste * clamp(Math.max((x1 - x0 + 4) / 21, (y1 - y0 + 4) / 16), 0.45, 1), yaw: 0, pitch: PITCH0 };
}
// Chamada a cada mudança na tabela: troca os slides automáticos dos dados (os que a pessoa editou ficam) e avisa que estão prontos.
function adAtualizar() {
  const antes = CENAS.lista.length;
  CENAS.lista = CENAS.lista.filter((c) => !c.dados);
  const e = adEntrada(), novas = [];
  if (e) slidesDosDados(e).forEach((s) => {
    const c = cnValida({ t: s.t, n: s.n, g: s.g, dados: true, auto: true, metrica: s.metrica, sel: s.sel, rotulos: true, numeros: true, exagero: 1, vista: 0, cam: adCamera(s) });
    if (c) novas.push(c);
  });
  CENAS.lista = novas.concat(CENAS.lista).slice(0, CN_MAX);
  if (antes !== CENAS.lista.length || novas.length) CENAS.atual = -1;
  adAviso(novas.length);
  if (aba === "cenas") renderAba();
}
const adQuantos = () => CENAS.lista.filter((c) => c.dados).length;
function adApresentar() { if (!adQuantos()) adAtualizar(); if (!adQuantos()) return; CENAS.atual = 0; $("adAviso").hidden = true; cnApresentar(true); }
function adAviso(n) {
  const el = $("adAviso");
  if (!n || CENAS.apres) { el.hidden = true; return; }
  $("adTxt").textContent = "Apresentação dos seus dados pronta: " + n + " slides.";
  el.hidden = false;
}

// ---------------------------------------------------------------- baixar: um .html com a foto do mapa e o gráfico de cada slide
function adBarras(g) {
  const max = Math.max(...g.map((b) => Math.abs(b[1])), 0) || 1;
  return g.map((b) => '<div class="gb"><span class="gr">' + esc(b[0]) + '</span><span class="gv">' + esc(b[2]) + '</span><i style="width:' + (100 * Math.abs(b[1]) / max).toFixed(1) + '%"></i></div>').join("");
}
let adTam = [16, 9];
function adFoto(c) {                                              // põe o mapa na cena, sem animação, e fotografa a área livre
  cnAplicar(c);
  Object.assign(cam, alvoCam || {}); alvoCam = null; definirAlturas(true); desenha();
  const sw = Math.round(IMG_W * DPR), sh = Math.round(IMG_H * DPR), k = Math.min(1, 1280 / sw);
  const o = document.createElement("canvas"); o.width = Math.round(sw * k); o.height = Math.round(sh * k);
  const x = o.getContext("2d"); x.fillStyle = "#07110e"; x.fillRect(0, 0, o.width, o.height); x.drawImage(cv, 0, 0, sw, sh, 0, 0, o.width, o.height); x.drawImage(cvR, 0, 0, sw, sh, 0, 0, o.width, o.height);
  adTam = [o.width, o.height];
  return o.toDataURL("image/jpeg", 0.86);
}
function adHtmlSlides(slides) {
  const css = "*{box-sizing:border-box;margin:0;padding:0}body{font:16px/1.45 system-ui,Segoe UI,Roboto,sans-serif;background:#07110e;color:#f3f6f0}"
    + "section{min-height:100vh;padding:4vmin 5vmin;display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);grid-template-rows:auto 1fr auto;gap:3vmin;scroll-snap-align:start}"
    + "h2{grid-column:1/-1;font-size:clamp(1.4rem,3.4vw,2.4rem);line-height:1.15}p{white-space:pre-line;margin-bottom:2vmin;font-size:clamp(1rem,1.5vw,1.2rem)}img{width:100%;max-height:74vh;object-fit:contain;border-radius:14px}"
    + "footer{grid-column:1/-1;font-size:.75rem;color:#b1c3b8}.gb{display:grid;grid-template-columns:1fr auto;gap:2px 10px;margin:10px 0;font-size:.95rem}.gb i{grid-column:1/-1;height:10px;border-radius:6px;background:#78c86e;min-width:3px}.gv{font-weight:700}"
    + "html{scroll-snap-type:y mandatory}button{position:fixed;right:14px;top:14px;font:inherit;padding:8px 14px;border-radius:10px;border:0;cursor:pointer}"
    + "@media(max-width:760px){section{grid-template-columns:1fr;grid-template-rows:none;min-height:0}}"
    + "@media print{@page{size:A4 landscape;margin:0}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}button{display:none}section{height:100vh;min-height:0;overflow:hidden;break-after:page;grid-template-columns:minmax(0,2fr) minmax(0,3fr);grid-template-rows:auto 1fr auto}img{max-height:66vh}}";
  const hoje = new Date().toLocaleDateString("pt-BR");
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Boa Vista: apresentação dos dados</title><style>' + css + "</style></head><body>"
    + '<button onclick="print()">Imprimir ou salvar em PDF</button>'
    + slides.map((s, i) => "<section><h2>" + esc(s.t) + "</h2><div><p>" + esc(s.n) + "</p>" + adBarras(s.g || []) + '</div><div><img alt="Mapa 3D de Boa Vista: ' + esc(s.t) + '" src="' + s.img + '"></div><footer>Boa Vista 3D · ' + (i + 1) + " de " + slides.length + " · gerado em " + hoje + " · contornos: OpenStreetMap (ODbL); população: Censo 2022 (IBGE); dados: tabela do usuário. Só totais.</footer></section>").join("")
    + '<script>addEventListener("keydown",function(e){var d=/Arrow(Right|Down)|PageDown| /.test(e.key)?1:/Arrow(Left|Up)|PageUp/.test(e.key)?-1:0;if(!d)return;e.preventDefault();var s=[].slice.call(document.querySelectorAll("section")),i=0;s.forEach(function(x,k){if(x.getBoundingClientRect().top<innerHeight/2)i=k});(s[i+d]||s[i]).scrollIntoView({behavior:"smooth"})})<\/script></body></html>';
}
const adTitulo = () => (TAB.titulo || "").trim() || "Boa Vista: " + METRICAS.meus.nome;
const adRodape = () => "Boa Vista 3D · contornos: OpenStreetMap (ODbL); população: Censo 2022 (IBGE); dados: tabela do usuário. Só totais.";
// fotografa os slides dos dados (e devolve o mapa como estava); a capa usa a foto do primeiro
function adFotos() {
  const L = CENAS.lista.filter((c) => c.dados); if (!L.length || !GLOK) return null;
  const volta = cnFoto("volta", ""), foco = mexeu, fotos = L.map((c) => { const img = adFoto(c); return { t: c.t, n: c.n, g: c.g, img: img, iw: adTam[0], ih: adTam[1] }; });
  cnAplicar(volta); mexeu = foco;
  return [Object.assign({}, fotos[0], { t: adTitulo(), n: "Gerado em " + new Date().toLocaleDateString("pt-BR") + (TAB.origem ? "\nFonte: " + TAB.origem : ""), g: [], capa: true })].concat(fotos);
}
function adSalvar(blob, nome) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nome;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
function adBaixar() { const f = adFotos(); if (f) adSalvar(new Blob([adHtmlSlides(f)], { type: "text/html" }), "apresentacao-boa-vista.html"); }
function adBaixarPptx() {
  const f = adFotos(); if (!f) return;
  f.forEach((s) => { s.img = Uint8Array.from(atob(s.img.split(",")[1]), (c) => c.charCodeAt(0)); });
  adSalvar(new Blob([adPptx(f, adRodape())], { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" }), "apresentacao-boa-vista.pptx");
}
$("adVer").addEventListener("click", adApresentar);
$("adBaixa").addEventListener("click", adBaixar);
$("adPptx").addEventListener("click", adBaixarPptx);
$("adX").addEventListener("click", () => { $("adAviso").hidden = true; });
window.cenasMapa.dados = adApresentar;

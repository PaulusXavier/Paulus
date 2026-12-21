// Gráficos extras de tabelas (dispersão com tendência, bolhas, violino, densidade, ECDF, QQ, controle, cascata, funil, pirâmide,
// radar, medidor, waffle, treemap, rosa, nuvem, calendário, sankey, mapa de bairros de Boa Vista etc.), feitos inteiramente no aparelho: sem IA, sem rede.
// FONTE ÚNICA: navegador (via build) e testes. Nomes com prefixo "gex"/"GEX".
//
//   graficoExtraEhPedido(texto)              -> true se o texto pede um dos tipos deste módulo
//   graficoExtraResponder(texto, tabelaCsv)  -> { tipo:'grafico', texto, svg, grafico, csv? } ou null (deixa para os outros gráficos)
//   graficoExtraSVG(g)                       -> desenha o gráfico montado (g = resposta.grafico)
//
// Reaproveita a leitura de pedidos do agrupamento (tabela-agrupar.mjs): colunas, filtros ("onde idade >= 60"), datas ("por mês"),
// faixas ("faixas de 10") e top N valem aqui também.
import { psiLerTabela, psiNorm, psiMencoes, psiNormInv, psiNormCdf, psiShapiro, psiTInv, psiCorr, psiMatrizCorr, psiAutoSim, psiChiSf } from './psicometria.mjs';
import { agruparDados, agruparIndices, agruparMinimo, agruparProtecao, agruparUsadosTxt } from './tabela-agrupar.mjs';
import { gexDesenhar, gexFin, gexFmt, gexCsv } from './grafico-extra-svg.mjs';
import { MAPA_BAIRROS } from './mapa-bairros.mjs';
import { MAPA_BAIRROS_GEO } from './mapa-bairros-geo.mjs';
import { MAPA_RR_GEO } from './mapa-rr-geo.mjs';

const gexNorm = (s) => psiNorm(String(s == null ? '' : s)).replace(/\s+/g, ' ');
const gexSoma = (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; };
const gexMedia = (a) => gexSoma(a) / a.length;
const gexDp = (a) => { const m = gexMedia(a); return Math.sqrt(gexSoma(a.map((x) => (x - m) * (x - m))) / Math.max(1, a.length - 1)); };
const gexQuantil = (s, q) => { const h = (s.length - 1) * q, i = Math.floor(h), f = h - i; return i + 1 < s.length ? s[i] + f * (s[i + 1] - s[i]) : s[i]; };
const GEX_AVISO = 'A base não saiu deste aparelho e não consumiu cota de IA.';
const GEX_MAX_PONTOS = 600, GEX_MAX_GRUPOS = 8;

// ------------------------------------------------------------------ detecção

const GEX_TIPOS = [
  ['maparr', /\bmapa (?:tematico )?(?:de |do |dos |por )?municipios?\b|\bmapa (?:tematico )?(?:de |do )?(?:estado de )?roraima\b(?=.*\b(?:contagem|soma|quantidade|total|municipios?|por)\b)|\bcoropletic\w*\b(?=.*\b(?:municipios?|roraima)\b)/],
  ['mapabv', /\bcoropletic\w*\b|\bmapa (?:tematico |3 ?d |em 3 ?d |em relevo )?(?:de |dos |por )bairros?\b|\bmapa (?:3 ?d |tridimensional |em 3 ?d |em relevo )?(?:de |da |do )?boa vista\b(?=.*\b(?:contagem|soma|quantidade|total|bairros?|por)\b)/],
  ['blocos', /\bmapa (?:tematico )?em blocos\b|\bmapa (?:de |dos |por )(?:zonas?|regioes)\b|\bmapa de blocos (?:de|por|dos) (?:bairros?|zonas?)\b|\bblocos? (?:de|por) (?:bairros?|zonas?)\b/],
  ['matrizdisp', /\b(?:matriz|painel) de dispersao\b|\bscatter ?matrix\b|\bpares de dispersao\b/],
  ['violino', /\bviolin\w*\b/],
  ['densidade', /\b(?:grafico de |curva de )?densidade\b|\bkde\b/],
  ['ecdf', /\bdistribuicao acumulada\b|\becdf\b|\bfrequencias? acumulada\b|\bcurva acumulada\b/],
  ['cook', /\bdistancias? de cook\b|\bcook'?s? ?d\b|\bcook\b(?=.*\b(?:regressao|em|de)\b)|\bdiagnostico da regressao\b|\bcasos? influentes?\b|\balavancagem\b|\bleverage\b/],
  ['boxnorm', /\b(?:boxplot|box plot|diagrama de caixa|caixa e bigode)s? (?:com|e) (?:os )?testes? de normalidade\b|\b(?:boxplot|box plot|diagrama de caixa|caixa e bigode)s? e normalidade\b|\bgraficos? de normalidade com testes?\b|\btestes? de normalidade com (?:boxplot|diagrama de caixa)\b|\bnormalidade com (?:boxplot|diagrama de caixa)\b/],
  ['retaic', /\breta (?:de regressao |de ajuste |ajustada )?com (?:ic|intervalos?|bandas?|faixas?)\b|\bregressao (?:linear )?com (?:ic|intervalos?|bandas?|faixas?)\b|\bintervalos? de predicao\b|\bbandas? de confianca\b|\bajuste linear com\b|\blinear fit\b/],
  ['qqd', /\b(?:qq ?-?plot|q-q|qq)(?: normal)?(?: plot)? destendenciad\w*|\bdetrended q-?q\b|\bdestendenciad\w* (?:de |do )?(?:qq|q-q)\b/],
  ['reshist', /\bhistograma (?:dos? |de )?(?:residuos|zresid)\b|\bresiduos em histograma\b/],
  ['histpaineis', /\bhistogramas? em paineis\b|\bpaineis de histogramas?\b|\bhistogramas (?:de|do|da|dos|das) .+ (?:por|segundo|para cada)\b|\bhistogramas? (?:lado a lado|empilhados)\b/],
  ['caule', /\bcaule e folhas?\b|\bdiagrama de caule\b|\bstem ?-? ?and ?-? ?leaf\b|\bramo e folhas?\b|\bstemplot\b/],
  ['sobrevida', /\bkaplan ?-? ?meier\b|\bcurvas? de sobrevivencia\b|\bcurvas? de sobrevida\b|\bsurvival (?:curve|plot)\b|\bsobrevida de\b/],
  ['cargas', /\bgrafico de cargas\b|\bcomponent plot\b|\bgrafico de componentes\b|\bcargas (?:fatoriais|dos componentes) (?:no|em) grafico\b|\bloading plot\b|\bcirculo de correlacoes\b/],
  ['dendro', /\bdendrograma\b|\bdendrogram\b|\b(?:agrupamento|cluster|clusterizacao|analise de cluster)s? hierarquic\w*\b|\bhierarchical cluster\w*\b/],
  ['perfil', /\bgrafico de perfil\b|\bperfil de medias\b|\bprofile plot\b|\bgrafico de interacao\b|\bmedias marginais\b/],
  ['pp', /\bpp ?-?plot\b|\bp-p\b|\bgrafico pp\b|\bprobabilidade acumulada (?:observada|normal)\b/],
  ['residuos', /\bgrafico de residuos\b|\bresiduos (?:padronizados |da regressao |do modelo )?(?:de|da|do|por|em)\b|\bresiduos da regressao\b|\bzresid\b/],
  ['qq', /\bqq ?-?plot\b|\bq-q\b|\bquantil-quantil\b|\bgrafico qq\b/],
  ['controle', /\b(?:grafico|carta) de controle\b|\bcontrol chart\b|\bspc\b/],
  ['cascata', /\bcascata\b|\bwaterfall\b/],
  ['funil', /\bfunil\b|\bfunnel\b/],
  ['piramide', /\bpiramide\b/],
  ['radar', /\bradar\b|\bgrafico de (?:aranha|teia)\b|\bteia de aranha\b/],
  ['medidor', /\bmedidor\b|\bvelocimetro\b|\bgauge\b|\bindicador (?:de )?meta\b/],
  ['waffle', /\bwaffle\b|\bgrafico de quadrados\b|\bpictograma\b/],
  ['treemap', /\btree ?map\b|\bmapa de arvore\b|\bmapa de blocos\b|\bmapa de arvores\b/],
  ['rosa', /\brosa (?:polar|dos ventos|de nightingale)\b|\bcoxcomb\b|\bgrafico polar\b|\barea polar\b/],
  ['nuvem', /\bnuvem de palavras\b|\bword ?cloud\b|\bnuvem de termos\b/],
  ['calendario', /\bcalendario (?:de |com )?(?:calor|atendimentos|registros|ocorrencias|frequencia|contagem)\b|\bmapa de calor de calendario\b|\bcalendar heat\w*\b|\bcalendario de calor\b|\bgrafico de calendario\b/],
  ['sankey', /\bsankey\b|\bdiagrama de fluxo\b|\bfluxo de .+ para\b/],
  ['pirulito', /\bpirulito\b|\blollipop\b|\bgrafico de pirulitos\b/],
  ['bolhas', /\bbolhas?\b|\bbubble\b/],
  ['degraus', /\bem degraus\b|\bgrafico de degraus\b|\bem escada\b|\bstep chart\b/],
  ['mediamovel', /\bmedias? mov(?:eis|el)\b|\bmoving average\b/],
  ['dispersao', /\bdispersao\b|\bscatter\b|\bnuvem de pontos\b/]
];
function gexTipo(n) {
  for (let i = 0; i < GEX_TIPOS.length; i++) if (GEX_TIPOS[i][1].test(n)) return GEX_TIPOS[i][0];
  return null;
}
export function graficoExtraEhPedido(texto) { return !!gexTipo(gexNorm(texto)); }

// ------------------------------------------------------------------ resposta

function gexResp(texto, g, extra) {
  return Object.assign({
    tipo: 'grafico', analise: g ? g.tipo : 'grafico', texto: texto, sensivel: true, fontes: [],
    avisos: ['A tabela foi processada neste aparelho; não foi enviada à IA nem à rede.'], pergunta: '', docs: []
  }, g ? { svg: graficoExtraSVG(g), grafico: g } : {}, extra || {});
}
// tipos que desenham o que o agrupamento já protegeu (grupos pequenos já saíram do cálculo)
const GEX_TIPOS_AD = ['maparr', 'mapabv', 'blocos', 'linhas', 'pirulito', 'cascata', 'funil', 'piramide', 'radar', 'waffle', 'treemap', 'rosa', 'bolhasmatriz'];
function gexFinal(ctx, g, usados, extra) {
  if (!g.titulo) g.titulo = 'Gráfico';
  if (ctx.min && !g.protegido && GEX_TIPOS_AD.indexOf(g.tipo) >= 0) { const pr = agruparProtecao(ctx.ad); if (pr) { g.protegido = pr.protegido; g.notas = (g.notas || []).concat(pr.notas); } }
  const aviso = [].concat(g.notas || [], ctx.esp && ctx.esp.avisos ? ctx.esp.avisos : []).filter((a) => a && !(/^Como você não disse a função/.test(a) && /dispers|bolha|matriz|correla|violino|densidade|acumul|qq|pp|residuos|perfil|dendro|cargas|sobrevida|caule|cook|boxnorm|reta|hist|boxplot|histograma/.test(String(g.tipo || '')))).filter(Boolean);
  const total = ctx.total;
  const texto = 'Gráfico de ' + g.titulo.charAt(0).toLowerCase() + g.titulo.slice(1) + ' criado localmente. ' + (g.descr || '') + '\n\n' + (ctx.filtroTxt ? 'Filtro: ' + ctx.filtroTxt + '. ' : '') +
    agruparUsadosTxt(usados, total, g.protegido) + '.' + (aviso.length ? ' ' + aviso.join(' ') : '') + '\n\n' + GEX_AVISO;
  const r = gexResp(texto, g, extra || {});
  if (!r.svg) return gexResp('Não consegui desenhar esse gráfico com os dados da tabela.', null);
  return r;
}
function gexMsg(texto, tabela) { return gexResp(texto + gexExemplos(tabela), null); }
function gexExemplos(tabela) {
  const cols = tabela.colunas.filter((c) => !c.pii && !c.id), cats = cols.filter((c) => c.tipo === 'cat'), nums = cols.filter((c) => c.tipo === 'num'), ex = [];
  if (nums.length > 1) ex.push('“dispersão de ' + nums[0].nome + ' e ' + nums[1].nome + ' com tendência”');
  if (nums[0] && cats[0]) ex.push('“violino de ' + nums[0].nome + ' por ' + cats[0].nome + '”');
  if (cats[0]) ex.push('“treemap de contagem por ' + cats[0].nome + '”', '“funil de contagem por ' + cats[0].nome + '”');
  if (nums[0]) ex.push('“medidor da média de ' + nums[0].nome + '”');
  return ex.length ? '\n\nExemplos: ' + ex.join(', ') + '.' : '';
}

// ------------------------------------------------------------------ apoio

const gexUteis = (tabela) => tabela.colunas.filter((c) => !c.pii && !c.id);
const gexEhData = (s) => /^\d{1,2}\/\d{1,2}\/\d{4}$|^\d{4}-\d{2}-\d{2}/.test(String(s == null ? '' : s).trim());
function gexColData(tabela) {
  return tabela.colunas.filter((c) => c.tipo === 'cat').filter((c) => { const v = c.valores.filter((x) => x != null); return v.length > 0 && v.filter(gexEhData).length >= v.length * 0.7; })[0] || null;
}
function gexDia(s) {
  const t = String(s).trim(); let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t), d, mo, a;
  if (m) { d = +m[1]; mo = +m[2]; a = +m[3]; } else { m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t); if (!m) return NaN; a = +m[1]; mo = +m[2]; d = +m[3]; }
  return Math.round(Date.UTC(a, mo - 1, d) / 86400000);
}
function gexMenc(ctx) { return psiMencoes(ctx.n, { colunas: gexUteis(ctx.tabela) }); }
function gexNums(ctx, minimo, maximo) {
  const uteis = gexUteis(ctx.tabela).filter((c) => c.tipo === 'num' && c.nUnicos > 1), m = gexMenc(ctx).filter((x) => x.c.tipo === 'num' && x.c.nUnicos > 1 && !x.grupo).map((x) => x.c);
  const lista = m.slice(); uteis.forEach((c) => { if (lista.length < minimo && lista.indexOf(c) < 0) lista.push(c); });
  return lista.slice(0, maximo || lista.length);
}
function gexGrupo(ctx) {
  const dt = gexColData(ctx.tabela), c = gexMenc(ctx).filter((x) => x.c.tipo === 'cat' && x.c !== dt && x.c.nUnicos >= 2 && x.c.nUnicos <= 40).sort((a, b) => (b.grupo ? 1 : 0) - (a.grupo ? 1 : 0))[0];
  return c ? c.c : null;
}
function gexColsCat(ctx, k) {
  const dt = gexColData(ctx.tabela), l = gexMenc(ctx).filter((x) => x.c.tipo === 'cat' && x.c !== dt && x.c.nUnicos >= 2).map((x) => x.c);
  gexUteis(ctx.tabela).filter((c) => c.tipo === 'cat' && c !== dt && c.nUnicos >= 2 && c.nUnicos <= 30).forEach((c) => { if (l.length < k && l.indexOf(c) < 0) l.push(c); });
  return l.slice(0, k);
}
// grupos de uma coluna numérica: [{ rot, xs }] (maiores primeiro, no máximo GEX_MAX_GRUPOS)
function gexGruposNum(ctx, num, cat) {
  const idx = ctx.idx || num.valores.map((_, i) => i), kP = ctx.min || 0;
  if (!cat) { const xs = []; idx.forEach((i) => { if (gexFin(num.valores[i])) xs.push(num.valores[i]); }); const ok = xs.length && xs.length >= kP; return { grupos: ok ? [{ rot: num.nome, xs: xs }] : [], usados: ok ? xs.length : 0, notas: xs.length && !ok ? ['Proteção de privacidade: menos de ' + kP + ' casos.'] : [], prot: kP ? { min: kP, ocultos: xs.length && !ok ? 1 : 0, exibidos: ok ? xs.length : 0 } : null }; }
  const mp = new Map(); let usados = 0;
  idx.forEach((i) => { const v = num.valores[i], k = cat.valores[i]; if (!gexFin(v) || k == null) return; usados++; if (!mp.has(k)) mp.set(k, []); mp.get(k).push(v); });
  let grupos = Array.from(mp.entries()).map((e) => ({ rot: String(e[0]), xs: e[1] })); const notas = [];
  if (grupos.length > GEX_MAX_GRUPOS) { grupos.sort((a, b) => b.xs.length - a.xs.length); grupos = grupos.slice(0, GEX_MAX_GRUPOS); notas.push('Mostrei os ' + GEX_MAX_GRUPOS + ' maiores grupos de ' + mp.size + '.'); }
  else grupos.sort((a, b) => a.rot.localeCompare(b.rot, 'pt-BR'));
  const vis = grupos.filter((g) => g.xs.length >= Math.max(2, kP));
  if (!kP) return { grupos: vis, usados: usados, notas: notas, prot: null };
  const ocultos = Array.from(mp.values()).filter((xs) => xs.length < kP).length;
  if (ocultos) notas.push('Proteção de privacidade: ' + ocultos + ' grupo(s) com menos de ' + kP + ' casos ficaram de fora.');
  const exibidos = vis.reduce((a, g) => a + g.xs.length, 0);
  return { grupos: vis, usados: ocultos ? exibidos : usados, notas: notas, prot: { min: kP, ocultos: ocultos, exibidos: exibidos } };
}
function gexKde(xs, lo, hi, k) {
  const s = xs.slice().sort((a, b) => a - b), n = s.length, sd = gexDp(s), iqr = gexQuantil(s, 0.75) - gexQuantil(s, 0.25);
  let h = 0.9 * Math.min(sd || Infinity, iqr / 1.34 || Infinity) * Math.pow(n, -0.2); if (!isFinite(h) || h <= 0) h = (hi - lo) / 20 || 1;
  const out = []; for (let j = 0; j <= k; j++) { const x = lo + (hi - lo) * j / k; let d = 0; for (let i = 0; i < n; i++) { const z = (x - s[i]) / h; d += Math.exp(-0.5 * z * z); } out.push([x, d / (n * h * Math.sqrt(2 * Math.PI))]); }
  return out;
}
function gexAmostra(v, max) { if (v.length <= max) return v; const o = [], p = v.length / max; for (let i = 0; i < max; i++) o.push(v[Math.floor(i * p)]); return o; }
function gexUm(ctx) { const ad = ctx.ad; if (!ad || ad.semColunas || ad.erro || !ad.r || ad.r.vazio) return null; const d = ad.r.dados; return d && d.kind === '1d' && d.series && d.series.length ? d : null; }
function gexDois(ctx) { const ad = ctx.ad; if (!ad || ad.semColunas || ad.erro || !ad.r || ad.r.vazio) return null; const d = ad.r.dados; return d && d.kind === '2d' ? d : null; }
const gexNomeCab = (ctx) => String((ctx.ad && ctx.ad.r && ctx.ad.r.cab && ctx.ad.r.cab[0]) || '').replace(/ \(.*$/, '');
const gexUsados = (ctx) => (ctx.ad && ctx.ad.r ? ctx.ad.r.usados : ctx.total);
const gexPedeAgrupar = (ctx, tipo) => (ctx.ad && ctx.ad.r && ctx.ad.r.vazio ? 'Nenhum registro atende ao pedido.' + (ctx.filtroTxt ? ' Filtro: ' + ctx.filtroTxt + '.' : '') : 'Diga por qual coluna agrupar o ' + tipo + ' (exemplo: “' + tipo + ' de contagem por ' + (gexColsCat(ctx, 1)[0] ? gexColsCat(ctx, 1)[0].nome : 'bairro') + '”).');

// ------------------------------------------------------------------ resposta principal

export function graficoExtraResponder(texto, conteudoTabela) {
  const n = gexNorm(texto), tipo = gexTipo(n);
  if (!tipo || !conteudoTabela || !String(conteudoTabela).trim()) return null;
  const tabela = psiLerTabela(String(conteudoTabela), { leve: true });
  if (!tabela) return null;
  // “média móvel” é o tipo do gráfico, não a função de agrupamento
  const ad = agruparDados(tipo === 'mediamovel' ? texto.replace(/m[eé]dias? m[oó]v(?:eis|el)(?: (?:de|com) \d+)?|janela (?:de )?\d+/gi, ' ') : texto, tabela);
  if (ad && ad.erro) return gexResp(ad.erro, null);
  const esp = ad ? ad.esp : null, filtroTxt = esp && esp.filtros.length ? esp.filtros.map((x) => x.texto).join(' e ') : '';
  const idx = esp ? agruparIndices(esp, tabela.n) : null, ctx = { tabela: tabela, n: n, texto: texto, tipo: tipo, ad: ad, esp: esp, filtroTxt: filtroTxt, idx: idx, total: tabela.n, min: agruparMinimo(texto) };
  // pedido de dispersão simples (sem tendência, grupo ou bolhas) fica com o gráfico simples
  if (tipo === 'dispersao' && !/\b(tendencia|regressao|ajuste|reta|por|segundo|cor|bolha)\b/.test(n) && !filtroTxt && gexNums(ctx, 2).length === 2 && !gexGrupo(ctx)) return null;
  const f = { dispersao: gexDispersao, bolhas: gexBolhas, matrizdisp: gexMatrizDisp, violino: gexViolino, densidade: gexDensidade, ecdf: gexEcdf, qq: gexQQ, pp: gexPP, residuos: gexResiduos, perfil: gexPerfil, dendro: gexDendro, cargas: gexCargas, sobrevida: gexSobrevida, caule: gexCaule, cook: gexCook, boxnorm: gexBoxNorm, retaic: gexRetaIC, qqd: gexQQD, reshist: gexResHist, histpaineis: gexHistPaineis, controle: gexControle,
    degraus: gexLinhas, mediamovel: gexLinhas, pirulito: gexPirulito, cascata: gexCascata, funil: gexFunil, piramide: gexPiramide, radar: gexRadar, medidor: gexMedidor,
    waffle: gexWaffle, blocos: gexBlocos, mapabv: gexMapaBV, maparr: gexMapaRR, treemap: gexTreemap, rosa: gexRosa, nuvem: gexNuvem, calendario: gexCalendario, sankey: gexSankey }[tipo];
  try { return f(ctx); } catch (e) { return gexMsg('Não consegui montar esse gráfico com os dados da tabela.', tabela); }
}

// ------------------------------------------------------------------ dispersão, bolhas, matriz
function gexRegressao(pts) {
  const n = pts.length; if (n < 3) return null;
  const mx = gexMedia(pts.map((p) => p.x)), my = gexMedia(pts.map((p) => p.y)); let sxx = 0, sxy = 0, syy = 0;
  pts.forEach((p) => { sxx += (p.x - mx) * (p.x - mx); sxy += (p.x - mx) * (p.y - my); syy += (p.y - my) * (p.y - my); });
  if (!(sxx > 0) || !(syy > 0)) return null; const b = sxy / sxx, r = sxy / Math.sqrt(sxx * syy);
  return { a: my - b * mx, b: b, r: r, r2: r * r, n: n, xmin: Math.min.apply(null, pts.map((p) => p.x)), xmax: Math.max.apply(null, pts.map((p) => p.x)) };
}
function gexDispersao(ctx, comBolha) {
  const nums = gexNums(ctx, 2, comBolha ? 3 : 2);
  if (nums.length < 2) return gexMsg('Para a dispersão preciso de duas colunas numéricas.', ctx.tabela);
  const [cx, cy, cs] = nums, cat = gexGrupo(ctx), idx = ctx.idx || cx.valores.map((_, i) => i), mapa = new Map(), notas = []; let pts = [];
  idx.forEach((i) => {
    const x = cx.valores[i], y = cy.valores[i], s = cs ? cs.valores[i] : 0; if (!gexFin(x) || !gexFin(y) || (cs && !gexFin(s))) return;
    let gi = 0; if (cat) { const k = cat.valores[i]; if (k == null) return; if (!mapa.has(k)) mapa.set(k, mapa.size); gi = mapa.get(k); }
    pts.push({ x: x, y: y, s: s, gi: gi });
  });
  if (pts.length < 2) return ctx.filtroTxt ? gexResp('Nenhum registro atende ao pedido. Filtro: ' + ctx.filtroTxt + '.', null) : gexMsg('Há poucos registros com ' + cx.nome + ' e ' + cy.nome + ' preenchidos.', ctx.tabela);
  const usados = pts.length; let grupos = cat ? Array.from(mapa.keys()).map(String) : [cx.nome + ' × ' + cy.nome];
  if (grupos.length > GEX_MAX_GRUPOS) { const cont = {}; pts.forEach((p) => { cont[p.gi] = (cont[p.gi] || 0) + 1; }); const top = Object.keys(cont).sort((a, b) => cont[b] - cont[a]).slice(0, GEX_MAX_GRUPOS).map(Number), re = {}; top.forEach((g, k) => { re[g] = k; });
    pts = pts.filter((p) => re[p.gi] != null).map((p) => Object.assign({}, p, { gi: re[p.gi] })); grupos = top.map((g) => grupos[g]); notas.push('Mostrei os ' + GEX_MAX_GRUPOS + ' maiores grupos.'); }
  if (pts.length > GEX_MAX_PONTOS) { pts = gexAmostra(pts, GEX_MAX_PONTOS); notas.push('Desenhei ' + GEX_MAX_PONTOS + ' pontos de ' + usados + ' (amostra regular); a tendência usa todos.'); }
  const todos = pts, retas = [];
  if (/\b(tendencia|regressao|ajuste|reta)\b/.test(ctx.n)) {
    grupos.forEach((rot, gi) => { const r = gexRegressao(todos.filter((p) => p.gi === gi)); if (r) retas.push(Object.assign(r, { gi: gi, rot: grupos.length > 1 ? rot : '' })); });
    if (!retas.length) notas.push('Não deu para calcular a tendência (pouca variação).');
  }
  const g = { tipo: 'dispersao', titulo: (comBolha ? 'Bolhas de ' : 'Dispersão de ') + cx.nome + ' e ' + cy.nome + (cs ? ' (tamanho: ' + cs.nome + ')' : '') + (cat ? ' por ' + cat.nome : ''), xNome: cx.nome, yNome: cy.nome, sNome: cs ? cs.nome : null, pts: pts, grupos: grupos, retas: retas, notas: notas,
    sub: usados + ' pontos' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  g.descr = usados + ' ponto(s).' + retas.map((r) => ' ' + (r.rot ? r.rot + ': ' : '') + 'correlação r = ' + gexFmt(r.r, 2) + ' (R² = ' + gexFmt(r.r2, 2) + ').').join('');
  const csv = '﻿' + [[cx.nome, cy.nome].concat(cs ? [cs.nome] : [], cat ? [cat.nome] : []).join(';')].concat(todos.map((p) => [p.x, p.y].concat(cs ? [p.s] : [], cat ? [grupos[p.gi]] : []).map((v) => String(v).replace('.', ',')).join(';'))).join('\r\n') + '\r\n';
  return gexFinal(ctx, g, usados, { csv: csv, csvNome: 'dispersao-' + gexNorm(cx.nome + '-' + cy.nome).replace(/[^a-z0-9]+/g, '-') + '.csv' });
}
function gexBolhas(ctx) {
  const nums = gexNums(ctx, 3, 3).filter((c) => gexMenc(ctx).some((m) => m.c === c));
  if (nums.length >= 2 || (gexNums(ctx, 3, 3).length >= 3 && gexColsCat(ctx, 2).length < 2)) return gexDispersao(ctx, true);
  const d = gexDois(ctx);
  if (!d) return gexMsg('Para bolhas, indique três colunas numéricas (exemplo: “bolhas de idade, renda e valor”) ou duas categorias (“bolhas de bairro por sexo”).', ctx.tabela);
  const g = { tipo: 'bolhasmatriz', titulo: 'Bolhas de ' + gexNomeCab(ctx).replace(/\s*\\.*$/, '') + ' por ' + (ctx.ad.r.cab[0] || '').split('\\').pop().trim(), linhas: d.linhas, colunas: d.colunas, grade: d.grade, notas: [], sub: 'área da bolha proporcional ao valor' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  if (g.linhas.length > 25) { g.linhas = g.linhas.slice(0, 25); g.grade = g.grade.slice(0, 25); g.notas.push('Mostrei as 25 primeiras linhas.'); }
  g.descr = g.linhas.length + ' linha(s) × ' + g.colunas.length + ' coluna(s).';
  return gexFinal(ctx, g, gexUsados(ctx), { csv: ctx.ad.csv, csvNome: 'bolhas.csv' });
}
function gexMatrizDisp(ctx) {
  const nums = gexNums(ctx, 3, 5); if (nums.length < 3) return gexMsg('A matriz de dispersão precisa de ao menos três colunas numéricas.', ctx.tabela);
  const idx = (ctx.idx || nums[0].valores.map((_, i) => i)).filter((i) => nums.every((c) => gexFin(c.valores[i])));
  if (idx.length < 3) return gexResp('Poucos registros com todas essas colunas preenchidas.', null);
  const usados = idx.length, amostra = gexAmostra(idx, 150), cols = nums.map((c) => ({ nome: c.nome, vals: amostra.map((i) => c.valores[i]) })), corr = nums.map((a) => nums.map((b) => psiCorr(idx.map((i) => a.valores[i]), idx.map((i) => b.valores[i]))));
  const g = { tipo: 'matrizdisp', titulo: 'Matriz de dispersão: ' + nums.map((c) => c.nome).join(', '), cols: cols, corr: corr, notas: usados > 150 ? ['Desenhei 150 pontos por painel (amostra regular); a correlação usa todos os ' + usados + '.'] : [], sub: usados + ' registros' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  g.descr = 'Maiores correlações: ' + (function () { const l = []; for (let i = 0; i < nums.length; i++) for (let j = i + 1; j < nums.length; j++) l.push([Math.abs(corr[i][j]), nums[i].nome + ' × ' + nums[j].nome + ' r=' + gexFmt(corr[i][j], 2)]); return l.sort((a, b) => b[0] - a[0]).slice(0, 3).map((x) => x[1]).join('; '); })() + '.';
  return gexFinal(ctx, g, usados, { csv: gexCsv([nums.map((c) => c.nome)].concat(idx.slice(0, 5000).map((i) => nums.map((c) => c.valores[i])))), csvNome: 'matriz-dispersao.csv' });
}

// ------------------------------------------------------------------ distribuições
function gexBaseDistrib(ctx, rotuloTipo) {
  const num = gexNums(ctx, 1, 1)[0]; if (!num) return { erro: gexMsg('Para ' + rotuloTipo + ' indique uma coluna numérica (exemplo: “' + rotuloTipo + ' de idade por sexo”).', ctx.tabela) };
  const cat = gexGrupo(ctx), r = gexGruposNum(ctx, num, cat);
  if (!r.grupos.length) return { erro: ctx.filtroTxt ? gexResp('Nenhum registro atende ao pedido. Filtro: ' + ctx.filtroTxt + '.', null) : gexMsg('Não há valores suficientes de ' + num.nome + (cat ? ' por ' + cat.nome : '') + '.', ctx.tabela) };
  return { num: num, cat: cat, grupos: r.grupos, usados: r.usados, notas: r.notas, prot: r.prot };
}
function gexResumoGrupo(k) { const s = k.xs.slice().sort((a, b) => a - b); return { s: s, n: s.length, media: gexMedia(s), med: gexQuantil(s, 0.5), q1: gexQuantil(s, 0.25), q3: gexQuantil(s, 0.75) }; }
function gexViolino(ctx) {
  const b = gexBaseDistrib(ctx, 'violino'); if (b.erro) return b.erro;
  const grupos = b.grupos.map((k) => {
    const r = gexResumoGrupo(k), lo = r.s[0], hi = r.s[r.n - 1], iqr = r.q3 - r.q1, li = Math.max(lo, r.q1 - 1.5 * iqr), ls = Math.min(hi, r.q3 + 1.5 * iqr);
    return { rot: k.rot, n: r.n, dens: gexKde(r.s, lo, hi, 60), med: r.med, q1: r.q1, q3: r.q3, min: li, max: ls, media: r.media };
  });
  const g = { tipo: 'violino', titulo: 'Violino de ' + b.num.nome + (b.cat ? ' por ' + b.cat.nome : ''), yNome: b.num.nome, xNome: b.cat ? b.cat.nome : '', grupos: grupos, notas: b.notas, sub: b.usados + ' observações · largura = densidade · caixa = quartis · ○ = mediana' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  if (b.prot) g.protegido = b.prot;
  g.descr = grupos.slice(0, 4).map((k) => k.rot + ': mediana ' + gexFmt(k.med) + ' (n=' + k.n + ')').join('; ') + '.';
  return gexFinal(ctx, g, b.usados, { csv: gexCsv([['Grupo', 'n', 'Mín. (bigode)', 'Q1', 'Mediana', 'Q3', 'Máx. (bigode)', 'Média']].concat(grupos.map((k) => [k.rot, k.n, k.min, k.q1, k.med, k.q3, k.max, k.media]))), csvNome: 'violino-' + gexNorm(b.num.nome).replace(/[^a-z0-9]+/g, '-') + '.csv' });
}
function gexDensidade(ctx) {
  const b = gexBaseDistrib(ctx, 'densidade'); if (b.erro) return b.erro;
  const todos = [].concat.apply([], b.grupos.map((k) => k.xs)), s = todos.slice().sort((a, c) => a - c), pad = (s[s.length - 1] - s[0]) * 0.1 || 1, lo = s[0] >= 0 ? Math.max(0, s[0] - pad) : s[0] - pad, hi = s[s.length - 1] + pad;
  const grupos = b.grupos.map((k) => ({ rot: k.rot, n: k.xs.length, dens: gexKde(k.xs, lo, hi, 90), media: gexMedia(k.xs) }));
  const g = { tipo: 'densidade', titulo: 'Densidade de ' + b.num.nome + (b.cat ? ' por ' + b.cat.nome : ''), xNome: b.num.nome, grupos: grupos, notas: b.notas, sub: b.usados + ' observações (estimativa por kernel gaussiano)' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  if (b.prot) g.protegido = b.prot;
  g.descr = grupos.slice(0, 4).map((k) => k.rot + ': média ' + gexFmt(k.media) + ' (n=' + k.n + ')').join('; ') + '.';
  const pontosDens = grupos[0].dens.length;
  return gexFinal(ctx, g, b.usados, { csv: gexCsv([[b.num.nome].concat(grupos.map((k) => 'Densidade ' + k.rot))].concat(Array.from({ length: pontosDens }, (_, i) => [grupos[0].dens[i][0]].concat(grupos.map((k) => (k.dens[i] ? k.dens[i][1] : '')))))), csvNome: 'densidade-' + gexNorm(b.num.nome).replace(/[^a-z0-9]+/g, '-') + '.csv' });
}
function gexEcdf(ctx) {
  const b = gexBaseDistrib(ctx, 'distribuição acumulada'); if (b.erro) return b.erro;
  const grupos = b.grupos.map((k) => { const r = gexResumoGrupo(k); return { rot: k.rot, xs: r.s, med: r.med }; });
  const g = { tipo: 'ecdf', titulo: 'Distribuição acumulada de ' + b.num.nome + (b.cat ? ' por ' + b.cat.nome : ''), xNome: b.num.nome, grupos: grupos, notas: b.notas, sub: b.usados + ' observações' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  if (b.prot) g.protegido = b.prot;
  g.descr = grupos.slice(0, 4).map((k) => k.rot + ': mediana ' + gexFmt(k.med)).join('; ') + '.';
  return gexFinal(ctx, g, b.usados, { csv: gexCsv([['Grupo', b.num.nome, 'Proporção acumulada']].concat([].concat.apply([], grupos.map((k) => k.xs.map((x, i) => [k.rot, x, (i + 1) / k.xs.length]))))), csvNome: 'acumulada-' + gexNorm(b.num.nome).replace(/[^a-z0-9]+/g, '-') + '.csv' });
}
function gexQQ(ctx) {
  const b = gexBaseDistrib(ctx, 'QQ plot'); if (b.erro) return b.erro;
  const grupos = b.grupos.map((k) => { const s = k.xs.slice().sort((a, c) => a - c), m = s.length, q = gexAmostra(s.map((v, i) => [psiNormInv((i + 0.5) / m), v]), 300); return { rot: k.rot, q: q, mu: gexMedia(s), sd: gexDp(s) }; });
  const g = { tipo: 'qq', titulo: 'QQ plot (normalidade) de ' + b.num.nome + (b.cat ? ' por ' + b.cat.nome : ''), yNome: b.num.nome, grupos: grupos, notas: b.notas, sub: b.usados + ' observações · linha = média e desvio-padrão observados' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  if (b.prot) g.protegido = b.prot;
  g.descr = 'Quanto mais perto da linha, mais próxima da normal. Para teste formal, peça “teste de normalidade de ' + b.num.nome + '”.';
  return gexFinal(ctx, g, b.usados, { csv: gexCsv([['Grupo', 'Quantil teórico (normal)', b.num.nome]].concat([].concat.apply([], grupos.map((k) => k.q.map((p) => [k.rot, p[0], p[1]]))))), csvNome: 'qq-' + gexNorm(b.num.nome).replace(/[^a-z0-9]+/g, '-') + '.csv' });
}

// ------------------------------------------------------------------ estilo SPSS: P-P plot e resíduos da regressão
function gexPP(ctx) {
  const b = gexBaseDistrib(ctx, 'P-P plot'); if (b.erro) return b.erro;
  const grupos = b.grupos.map((k) => {
    const s = k.xs.slice().sort((a, c) => a - c), m = s.length, mu = gexMedia(s), sd = gexDp(s);
    const q = gexAmostra(s.map((v, i) => [(i + 0.5) / m, sd > 0 ? psiNormCdf((v - mu) / sd) : (v >= mu ? 1 : 0)]), 300);
    let dmax = 0; s.forEach((v, i) => { const e = sd > 0 ? psiNormCdf((v - mu) / sd) : 0; dmax = Math.max(dmax, Math.abs((i + 1) / m - e), Math.abs(i / m - e)); });
    return { rot: k.rot, q: q, mu: mu, sd: sd, n: m, dmax: dmax };
  });
  const g = { tipo: 'pp', titulo: 'Normalidade (P-P plot) de ' + b.num.nome + (b.cat ? ' por ' + b.cat.nome : ''), yNome: b.num.nome, grupos: grupos, notas: b.notas, sub: b.usados + ' observações · diagonal = ajuste perfeito à normal' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  if (b.prot) g.protegido = b.prot;
  g.descr = 'Compara a proporção acumulada observada com a esperada numa normal de mesma média e desvio-padrão; pontos sobre a diagonal indicam distribuição próxima da normal. ' +
    grupos.slice(0, 4).map((k) => (k.rot !== b.num.nome ? k.rot + ': ' : '') + 'maior distância à diagonal = ' + gexFmt(k.dmax, 3) + ' (n=' + k.n + ')').join('; ') + '. Para teste formal, peça “teste de normalidade de ' + b.num.nome + '”.';
  return gexFinal(ctx, g, b.usados, { csv: gexCsv([['Grupo', 'Prob. acumulada observada', 'Prob. acumulada esperada (normal)']].concat([].concat.apply([], grupos.map((k) => k.q.map((p) => [k.rot, p[0], p[1]]))))), csvNome: 'pp-' + gexNorm(b.num.nome).replace(/[^a-z0-9]+/g, '-') + '.csv' });
}
// Como no SPSS (Regressão > Gráficos): resíduo padronizado (ZRESID) contra o valor previsto padronizado (ZPRED). A 1ª coluna citada é a dependente, a 2ª o preditor.
function gexResiduos(ctx) {
  const nums = gexMenc(ctx).filter((x) => x.c.tipo === 'num' && x.c.nUnicos > 1 && !x.grupo).map((x) => x.c).slice(0, 2);   // sem chute: as duas colunas têm de vir no pedido
  if (nums.length < 2) return gexMsg('Para os resíduos da regressão preciso de duas colunas numéricas: a dependente e a preditora (exemplo: “resíduos da regressão de nota em horas”).', ctx.tabela);
  const cy = nums[0], cx = nums[1], idx = ctx.idx || cx.valores.map((_, i) => i), pts = [];
  idx.forEach((i) => { const x = cx.valores[i], y = cy.valores[i]; if (gexFin(x) && gexFin(y)) pts.push({ x: x, y: y }); });
  const n = pts.length; if (n < 5) return ctx.filtroTxt ? gexResp('Nenhum registro atende ao pedido. Filtro: ' + ctx.filtroTxt + '.', null) : gexMsg('Há poucos registros com ' + cy.nome + ' e ' + cx.nome + ' preenchidos (preciso de 5 ou mais).', ctx.tabela);
  if (ctx.min && n < ctx.min) return gexMsg('Proteção de privacidade: menos de ' + ctx.min + ' registros para este gráfico.', ctx.tabela);
  const r = gexRegressao(pts); if (!r) return gexMsg('Não deu para ajustar a reta: ' + cx.nome + ' ou ' + cy.nome + ' quase não varia.', ctx.tabela);
  const res = pts.map((p) => { const f = r.a + r.b * p.x; return { f: f, e: p.y - f, x: p.x, y: p.y }; });
  const se = Math.sqrt(gexSoma(res.map((o) => o.e * o.e)) / (n - 2)), mf = gexMedia(res.map((o) => o.f)), sf = gexDp(res.map((o) => o.f));
  if (!(se > 0) || !(sf > 0)) return gexMsg('O ajuste é perfeito (ou sem variação): não há resíduos para desenhar.', ctx.tabela);
  const all = res.map((o) => ({ zp: (o.f - mf) / sf, zr: o.e / se, x: o.x, y: o.y })), fora = all.filter((o) => Math.abs(o.zr) > 3).length, notas = [];
  const pontos = all.length > GEX_MAX_PONTOS ? gexAmostra(all, GEX_MAX_PONTOS) : all; if (pontos !== all) notas.push('Desenhei ' + GEX_MAX_PONTOS + ' pontos de ' + n + ' (amostra regular).');
  const g = { tipo: 'residuos', titulo: 'Resíduos da regressão de ' + cy.nome + ' em ' + cx.nome, xNome: 'Valor previsto padronizado (ZPRED)', yNome: 'Resíduo padronizado (ZRESID)', pts: pontos, fora: fora, r2: r.r2, notas: notas, sub: n + ' casos · R² = ' + gexFmt(r.r2, 3) + ' · linhas: 0, ±2 e ±3' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  g.descr = 'Regressão linear simples de ' + cy.nome + ' (dependente) em ' + cx.nome + ': ' + cy.nome + ' = ' + gexFmt(r.a, 3) + (r.b < 0 ? ' − ' : ' + ') + gexFmt(Math.abs(r.b), 3) + ' × ' + cx.nome + ', R² = ' + gexFmt(r.r2, 3) + '. ' +
    (fora ? fora + ' caso(s) com |resíduo padronizado| > 3 (possíveis valores atípicos). ' : 'Nenhum caso com |resíduo padronizado| > 3. ') + 'Nuvem sem padrão em torno de zero e com faixa de largura parecida indica linearidade e variância constante (homocedasticidade); curva ou funil sugerem violação.';
  return gexFinal(ctx, g, n, { csv: gexCsv([['Previsto padronizado', 'Resíduo padronizado', cx.nome, cy.nome]].concat(all.map((o) => [o.zp, o.zr, o.x, o.y]))), csvNome: 'residuos-' + gexNorm(cy.nome + '-' + cx.nome).replace(/[^a-z0-9]+/g, '-') + '.csv' });
}

// ------------------------------------------------------------------ estilo SPSS, lote 9: Q-Q destendenciado, histograma dos resíduos e histogramas em painéis
// Ajuste linear simples compartilhado (1ª coluna citada = dependente, 2ª = preditora); devolve ZPRED e ZRESID de cada caso.
function gexAjusteRes(ctx, rotulo) {
  const nums = gexMenc(ctx).filter((x) => x.c.tipo === 'num' && x.c.nUnicos > 1 && !x.grupo).map((x) => x.c).slice(0, 2);
  if (nums.length < 2) return { erro: gexMsg('Para ' + rotulo + ' preciso de duas colunas numéricas: a dependente e a preditora (exemplo: “' + rotulo + ' de nota em horas”).', ctx.tabela) };
  const cy = nums[0], cx = nums[1], idx = ctx.idx || cx.valores.map((_, i) => i), pts = [];
  idx.forEach((i) => { const x = cx.valores[i], y = cy.valores[i]; if (gexFin(x) && gexFin(y)) pts.push({ x: x, y: y }); });
  const n = pts.length; if (n < 5) return { erro: ctx.filtroTxt ? gexResp('Nenhum registro atende ao pedido. Filtro: ' + ctx.filtroTxt + '.', null) : gexMsg('Há poucos registros com ' + cy.nome + ' e ' + cx.nome + ' preenchidos (preciso de 5 ou mais).', ctx.tabela) };
  if (ctx.min && n < ctx.min) return { erro: gexMsg('Proteção de privacidade: menos de ' + ctx.min + ' registros para este gráfico.', ctx.tabela) };
  const r = gexRegressao(pts); if (!r) return { erro: gexMsg('Não deu para ajustar a reta: ' + cx.nome + ' ou ' + cy.nome + ' quase não varia.', ctx.tabela) };
  const res = pts.map((p) => { const f = r.a + r.b * p.x; return { f: f, e: p.y - f }; });
  const se = Math.sqrt(gexSoma(res.map((o) => o.e * o.e)) / (n - 2)); if (!(se > 0)) return { erro: gexMsg('O ajuste é perfeito (ou sem variação): não há resíduos para desenhar.', ctx.tabela) };
  return { cy: cy, cx: cx, n: n, r: r, zr: res.map((o) => o.e / se) };
}
// Q-Q normal destendenciado (Explorar > Gráficos > Gráficos de normalidade com testes): desvio = observado − esperado numa normal de mesma média e DP,
// com as posições de Blom, (i − 3/8)/(n + 1/4), que o SPSS usa. Pontos ao acaso em torno de zero, sem curva nem funil, indicam distribuição próxima da normal.
function gexQQD(ctx) {
  const b = gexBaseDistrib(ctx, 'Q-Q destendenciado'); if (b.erro) return b.erro;
  const grupos = b.grupos.map((k) => {
    const s = k.xs.slice().sort((a, c) => a - c), m = s.length, mu = gexMedia(s), sd = gexDp(s);
    const pts = s.map((v, i) => { const esp = mu + sd * psiNormInv((i + 1 - 0.375) / (m + 0.25)); return [v, v - esp, esp]; });
    let dmax = 0; pts.forEach((p) => { dmax = Math.max(dmax, Math.abs(p[1])); });
    return { rot: k.rot, q: gexAmostra(pts, 300), n: m, mu: mu, sd: sd, dmax: dmax };
  }).filter((k) => k.n > 2 && k.sd > 0);
  if (!grupos.length) return gexMsg('Os valores de ' + b.num.nome + ' não variam (ou são poucos): não há como compará-los com a normal.', ctx.tabela);
  const g = { tipo: 'qqd', titulo: 'Normalidade (Q-Q destendenciado) de ' + b.num.nome + (b.cat ? ' por ' + b.cat.nome : ''), xNome: 'Valor observado de ' + b.num.nome, yNome: 'Desvio da normal', grupos: grupos, notas: b.notas, sub: b.usados + ' observações · desvio = observado − esperado na normal' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  if (b.prot) g.protegido = b.prot;
  g.descr = 'Cada ponto mostra quanto o valor observado se afasta do esperado numa normal de mesma média e desvio-padrão; sem a diagonal do Q-Q comum, curvas e funis ficam mais fáceis de ver. Pontos ao acaso em torno de zero indicam distribuição próxima da normal. ' +
    grupos.slice(0, 4).map((k) => (k.rot !== b.num.nome ? k.rot + ': ' : '') + 'maior desvio = ' + gexFmt(k.dmax, 3) + ' (n=' + k.n + ')').join('; ') + '. Para teste formal, peça “teste de normalidade de ' + b.num.nome + '”.';
  return gexFinal(ctx, g, b.usados, { csv: gexCsv([['Grupo', 'Valor observado', 'Desvio da normal', 'Valor esperado']].concat([].concat.apply([], grupos.map((k) => k.q.map((p) => [k.rot, p[0], p[1], p[2]]))))), csvNome: 'qq-destendenciado-' + gexNorm(b.num.nome).replace(/[^a-z0-9]+/g, '-') + '.csv' });
}
// Histograma dos resíduos padronizados (Regressão > Gráficos > Histograma): faixas de 0,5 (de 1 com poucos casos), curva normal e caixa com Média, DP e N.
function gexResHist(ctx) {
  const a = gexAjusteRes(ctx, 'o histograma dos resíduos da regressão'); if (a.erro) return a.erro;
  const zr = a.zr, n = a.n, mu = gexMedia(zr), sd = gexDp(zr), step = n >= 30 ? 0.5 : 1, lo = Math.floor(Math.min.apply(null, zr) / step) * step, hi = Math.max(Math.ceil(Math.max.apply(null, zr) / step) * step, lo + step);
  const nb = Math.round((hi - lo) / step), bins = []; for (let i = 0; i < nb; i++) bins.push({ lo: lo + i * step, hi: lo + (i + 1) * step, n: 0 });
  zr.forEach((v) => { let i = Math.floor((v - lo) / step + 1e-12); if (i >= nb) i = nb - 1; if (i < 0) i = 0; bins[i].n++; });
  const fora = zr.filter((v) => Math.abs(v) > 3).length;
  const g = { tipo: 'reshist', titulo: 'Histograma dos resíduos padronizados da regressão de ' + a.cy.nome + ' em ' + a.cx.nome, xNome: 'Resíduo padronizado (ZRESID)', yNome: 'Frequência', bins: bins, step: step, media: mu, dp: sd, n: n, fora: fora, notas: [], sub: n + ' casos · curva = normal com a média e o DP dos resíduos' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  g.descr = 'Regressão linear simples de ' + a.cy.nome + ' (dependente) em ' + a.cx.nome + ', R² = ' + gexFmt(a.r.r2, 3) + '. Resíduos padronizados: média ' + gexFmt(mu, 3) + ', desvio-padrão ' + gexFmt(sd, 3) + ' (N = ' + n + '). ' +
    (fora ? fora + ' caso(s) com |resíduo padronizado| > 3. ' : 'Nenhum caso com |resíduo padronizado| > 3. ') + 'Barras que acompanham a curva indicam resíduos próximos da normal, pressuposto da regressão; assimetria ou caudas pesadas sugerem violação (com poucos casos o histograma é só um indício).';
  return gexFinal(ctx, g, n, { csv: gexCsv([['Faixa inicial', 'Faixa final', 'Frequência', 'Esperada na normal']].concat(bins.map((b) => [b.lo, b.hi, b.n, sd > 0 ? n * (psiNormCdf((b.hi - mu) / sd) - psiNormCdf((b.lo - mu) / sd)) : 0]))), csvNome: 'histograma-residuos-' + gexNorm(a.cy.nome + '-' + a.cx.nome).replace(/[^a-z0-9]+/g, '-') + '.csv' });
}
// Histogramas em painéis por grupo (Gráficos > Histograma com painéis de linhas): mesmas faixas e mesma escala de frequência em todos os painéis,
// curva normal de cada grupo e caixa com Média, Desvio padrão e N, como na saída do SPSS.
function gexHistPaineis(ctx) {
  const b = gexBaseDistrib(ctx, 'histogramas em painéis'); if (b.erro) return b.erro;
  const notas = b.notas.slice(); let gr = b.grupos.filter((k) => k.xs.length >= 2); if (!gr.length) return gexMsg('Os grupos de ' + b.num.nome + ' têm poucos valores para um histograma (preciso de 2 ou mais por grupo).', ctx.tabela);
  if (gr.length > 6) { gr = gr.slice().sort((p, q) => q.xs.length - p.xs.length).slice(0, 6).sort((p, q) => p.rot.localeCompare(q.rot, 'pt-BR')); notas.push('Mostrei os 6 maiores grupos.'); }
  const todos = [].concat.apply([], gr.map((k) => k.xs)), mn = Math.min.apply(null, todos), mx = Math.max.apply(null, todos); if (!(mx > mn)) return gexMsg('Os valores de ' + b.num.nome + ' não variam: não há o que distribuir em faixas.', ctx.tabela);
  const alvo = Math.min(12, Math.max(6, Math.round(1.4 * Math.sqrt(Math.max.apply(null, gr.map((k) => k.xs.length)))))), bruto = (mx - mn) / alvo, e10 = Math.pow(10, Math.floor(Math.log10(bruto))), f = bruto / e10;
  let step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e10; if (todos.every((v) => Number.isInteger(v))) step = Math.max(1, step);
  const lo = Math.floor(mn / step + 1e-9) * step, nb = Math.max(1, Math.ceil((mx - lo) / step - 1e-9)), edges = []; for (let i = 0; i <= nb; i++) edges.push(Number((lo + i * step).toPrecision(12)));
  const paineis = gr.map((k) => {
    const cont = edges.slice(1).map(() => 0); k.xs.forEach((v) => { let i = Math.floor((v - lo) / step + 1e-12); if (i >= nb) i = nb - 1; if (i < 0) i = 0; cont[i]++; });
    return { rot: k.rot, n: k.xs.length, mu: gexMedia(k.xs), sd: gexDp(k.xs), cont: cont };
  });
  const g = { tipo: 'histpaineis', titulo: 'Histogramas de ' + b.num.nome + (b.cat ? ' por ' + b.cat.nome : ''), xNome: b.num.nome, edges: edges, step: step, grupos: paineis, notas: notas, sub: b.usados + ' observações · faixas e escala iguais em todos os painéis' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  if (b.prot) g.protegido = b.prot;
  g.descr = paineis.slice(0, 6).map((k) => (b.cat ? k.rot + ': ' : '') + 'média ' + gexFmt(k.mu, 2) + ', DP ' + gexFmt(k.sd, 2) + ', N = ' + k.n).join('; ') + '. Faixas de ' + gexFmt(step, 4) + ' e a mesma escala vertical em todos os painéis, para comparar os grupos; a curva é a normal com a média e o DP de cada grupo.';
  const linhas = [['Grupo', 'Faixa inicial', 'Faixa final', 'Frequência', 'Esperada na normal']];
  paineis.forEach((k) => { k.cont.forEach((c, i) => linhas.push([k.rot, edges[i], edges[i + 1], c, k.sd > 0 ? k.n * (psiNormCdf((edges[i + 1] - k.mu) / k.sd) - psiNormCdf((edges[i] - k.mu) / k.sd)) : 0])); });
  return gexFinal(ctx, g, b.usados, { csv: gexCsv(linhas), csvNome: 'histogramas-paineis-' + gexNorm(b.num.nome).replace(/[^a-z0-9]+/g, '-') + '.csv' });
}

// ------------------------------------------------------------------ estilo SPSS, lote 10: reta de regressão com IC 95% da média e intervalo de predição
// Diagrama de dispersão com "Ajuste linear" (Chart Builder): reta de mínimos quadrados, faixa do IC 95% da média de Y e faixa do intervalo de predição 95% (individual).
// 1ª coluna citada = dependente (eixo Y), 2ª = preditora (eixo X). Erro-padrão da estimativa s = √(SQE/(n−2)); t crítico com n−2 graus de liberdade.
function gexRetaIC(ctx) {
  const nums = gexMenc(ctx).filter((x) => x.c.tipo === 'num' && x.c.nUnicos > 1 && !x.grupo).map((x) => x.c).slice(0, 2);
  if (nums.length < 2) return gexMsg('Para a reta com intervalo de confiança preciso de duas colunas numéricas: a dependente e a preditora (exemplo: “reta de regressão com IC de nota em idade”).', ctx.tabela);
  const cy = nums[0], cx = nums[1], idx = ctx.idx || cx.valores.map((_, i) => i), pts = [];
  idx.forEach((i) => { const x = cx.valores[i], y = cy.valores[i]; if (gexFin(x) && gexFin(y)) pts.push({ x: x, y: y }); });
  const n = pts.length; if (n < 5) return ctx.filtroTxt ? gexResp('Nenhum registro atende ao pedido. Filtro: ' + ctx.filtroTxt + '.', null) : gexMsg('Há poucos registros com ' + cy.nome + ' e ' + cx.nome + ' preenchidos (preciso de 5 ou mais).', ctx.tabela);
  if (ctx.min && n < ctx.min) return gexMsg('Proteção de privacidade: menos de ' + ctx.min + ' registros para este gráfico.', ctx.tabela);
  const r = gexRegressao(pts); if (!r) return gexMsg('Não deu para ajustar a reta: ' + cx.nome + ' ou ' + cy.nome + ' quase não varia.', ctx.tabela);
  const mx = gexMedia(pts.map((p) => p.x)), sxx = gexSoma(pts.map((p) => (p.x - mx) * (p.x - mx))), sqe = gexSoma(pts.map((p) => { const e = p.y - (r.a + r.b * p.x); return e * e; }));
  const s = Math.sqrt(sqe / (n - 2)), t = psiTInv(0.05, n - 2), notas = [];
  const xa = r.xmin, xb = r.xmax, faixa = []; for (let i = 0; i <= 40; i++) { const x = xa + (xb - xa) * i / 40, f = r.a + r.b * x, hm = t * s * Math.sqrt(1 / n + (x - mx) * (x - mx) / sxx), hp = t * s * Math.sqrt(1 + 1 / n + (x - mx) * (x - mx) / sxx); faixa.push({ x: x, f: f, hm: hm, hp: hp }); }
  const dentro = pts.filter((p) => { const x = p.x, f = r.a + r.b * x, hp = t * s * Math.sqrt(1 + 1 / n + (x - mx) * (x - mx) / sxx); return Math.abs(p.y - f) <= hp; }).length;
  const desenho = pts.length > GEX_MAX_PONTOS ? gexAmostra(pts, GEX_MAX_PONTOS) : pts; if (desenho !== pts) notas.push('Desenhei ' + GEX_MAX_PONTOS + ' pontos de ' + n + ' (amostra regular); a reta e as faixas usam todos.');
  const g = { tipo: 'retaic', titulo: 'Reta de regressão com IC 95% de ' + cy.nome + ' em ' + cx.nome, xNome: cx.nome, yNome: cy.nome, pts: desenho, faixa: faixa, r2: r.r2, a: r.a, b: r.b, notas: notas, sub: n + ' casos · R² = ' + gexFmt(r.r2, 3) + ' · faixa escura = IC 95% da média, clara = intervalo de predição 95%' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  g.descr = cy.nome + ' = ' + gexFmt(r.a, 3) + (r.b < 0 ? ' − ' : ' + ') + gexFmt(Math.abs(r.b), 3) + ' × ' + cx.nome + ' (R² = ' + gexFmt(r.r2, 3) + ', r = ' + gexFmt(r.r, 3) + ', erro-padrão da estimativa = ' + gexFmt(s, 3) + ', n = ' + n + '). ' +
    'A faixa escura é o intervalo de confiança de 95% da média de ' + cy.nome + ' para cada valor de ' + cx.nome + ' (onde a reta pode estar); a clara é o intervalo de predição de 95% (onde cai um caso novo): ' + dentro + ' de ' + n + ' casos (' + gexFmt(dentro / n * 100, 1) + '%) ficam dentro dela. As faixas alargam nas pontas, onde há menos dados. Valem para relação linear com resíduos próximos da normal e variância constante; confira com os resíduos da regressão.';
  return gexFinal(ctx, g, n, { csv: gexCsv([[cx.nome, 'Previsto', 'IC 95% média inferior', 'IC 95% média superior', 'Predição 95% inferior', 'Predição 95% superior']].concat(faixa.map((o) => [o.x, o.f, o.f - o.hm, o.f + o.hm, o.f - o.hp, o.f + o.hp]))), csvNome: 'reta-ic-' + gexNorm(cy.nome + '-' + cx.nome).replace(/[^a-z0-9]+/g, '-') + '.csv' });
}

// ------------------------------------------------------------------ estilo SPSS, lote 11: boxplot com testes de normalidade (Explorar > Gráficos > Gráficos de normalidade com testes)
// Lilliefors: Kolmogorov-Smirnov com média e DP estimados; p pela aproximação de Dallal e Wilkinson (1986), a mesma do pacote nortest do R (boa para p < 0,10; acima disso é aproximada).
function gexLilliefors(xs) {
  const n = xs.length; if (n < 5) return null; const s = xs.slice().sort((a, b) => a - b), mu = gexMedia(s), sd = gexDp(s); if (!(sd > 0)) return null;
  let d = 0; s.forEach((v, i) => { const f = psiNormCdf((v - mu) / sd); d = Math.max(d, (i + 1) / n - f, f - i / n); });
  let kd = d, nn = n; if (n > 100) { kd = d * Math.pow(n / 100, 0.49); nn = 100; }
  let p = Math.exp(-7.01256 * kd * kd * (nn + 2.78019) + 2.99587 * kd * Math.sqrt(nn + 2.78019) - 0.122119 + 0.974598 / Math.sqrt(nn) + 1.67997 / nn);
  if (p > 0.1) {
    const kk = (Math.sqrt(nn) - 0.01 + 0.85 / Math.sqrt(nn)) * d;
    if (kk <= 0.302) p = 1; else if (kk <= 0.5) p = 2.76773 - 19.828315 * kk + 80.709644 * kk * kk - 138.55152 * Math.pow(kk, 3) + 81.218052 * Math.pow(kk, 4);
    else if (kk <= 0.9) p = -4.901232 + 40.662806 * kk - 97.490286 * kk * kk + 94.029866 * Math.pow(kk, 3) - 32.355711 * Math.pow(kk, 4);
    else if (kk <= 1.31) p = 6.198765 - 19.558097 * kk + 23.186922 * kk * kk - 12.234627 * Math.pow(kk, 3) + 2.423045 * Math.pow(kk, 4); else p = 0;
  }
  return { D: d, p: Math.min(1, Math.max(0, p)), n: n };
}
function gexBoxNorm(ctx) {
  const num = gexNums(ctx, 1, 1)[0]; if (!num) return gexMsg('Para o boxplot com testes de normalidade indique uma coluna numérica (exemplo: “boxplot com testes de normalidade de nota por turma”).', ctx.tabela);
  const cat = gexGrupo(ctx), idx = ctx.idx || num.valores.map((_, i) => i), mp = new Map(); let usados = 0;
  idx.forEach((i) => { const v = num.valores[i], k = cat ? cat.valores[i] : num.nome; if (!gexFin(v) || k == null || k === '') return; usados++; if (!mp.has(k)) mp.set(k, []); mp.get(k).push({ v: v, caso: i + 1 }); });
  let lista = Array.from(mp.entries()).map((e) => ({ rot: String(e[0]), it: e[1] })); const notas = [], kP = ctx.min || 0;
  if (!lista.length) return ctx.filtroTxt ? gexResp('Nenhum registro atende ao pedido. Filtro: ' + ctx.filtroTxt + '.', null) : gexMsg('Não há valores suficientes de ' + num.nome + '.', ctx.tabela);
  if (kP) { const antes = lista.length; lista = lista.filter((k) => k.it.length >= kP); if (lista.length < antes) { notas.push('Proteção de privacidade: ' + (antes - lista.length) + ' grupo(s) com menos de ' + kP + ' casos ficaram de fora.'); usados = lista.reduce((a, k) => a + k.it.length, 0); } if (!lista.length) return gexMsg('Proteção de privacidade: nenhum grupo com ' + kP + ' casos ou mais.', ctx.tabela); }
  if (lista.length > GEX_MAX_GRUPOS) { lista.sort((a, b) => b.it.length - a.it.length); lista = lista.slice(0, GEX_MAX_GRUPOS); notas.push('Mostrei os ' + GEX_MAX_GRUPOS + ' maiores grupos.'); } else lista.sort((a, b) => a.rot.localeCompare(b.rot, 'pt-BR'));
  const grupos = lista.map((k) => {
    const s = k.it.map((o) => o.v).sort((a, b) => a - b), q1 = gexQuantil(s, 0.25), med = gexQuantil(s, 0.5), q3 = gexQuantil(s, 0.75), iqr = q3 - q1, fi = q1 - 1.5 * iqr, fs = q3 + 1.5 * iqr, ei = q1 - 3 * iqr, es = q3 + 3 * iqr;
    const dentro = s.filter((v) => v >= fi && v <= fs), out = k.it.filter((o) => o.v < fi || o.v > fs).map((o) => ({ v: o.v, caso: o.caso, ext: o.v < ei || o.v > es }));
    const sw = psiShapiro(s), ks = gexLilliefors(s);
    return { rot: k.rot, n: s.length, q1: q1, med: med, q3: q3, lo: dentro.length ? dentro[0] : s[0], hi: dentro.length ? dentro[dentro.length - 1] : s[s.length - 1], out: out, mu: gexMedia(s), sd: gexDp(s), ks: ks, sw: sw ? { W: sw.W, p: sw.p, n: s.length } : null };
  });
  const g = { tipo: 'boxnorm', titulo: 'Boxplot com testes de normalidade de ' + num.nome + (cat ? ' por ' + cat.nome : ''), yNome: num.nome, xNome: cat ? cat.nome : '', grupos: grupos, notas: notas, sub: usados + ' observações · caixa = quartis e mediana · ○ atípico (1,5 a 3 AIQ) · * extremo (> 3 AIQ)' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  if (kP) g.protegido = { min: kP, ocultos: 0, exibidos: usados };
  const rej = grupos.filter((k) => (k.sw && k.sw.p < 0.05) || (k.ks && k.ks.p < 0.05)).map((k) => (k.rot !== num.nome ? k.rot : num.nome));
  const nOut = grupos.reduce((a, k) => a + k.out.length, 0), nExt = grupos.reduce((a, k) => a + k.out.filter((o) => o.ext).length, 0);
  g.descr = grupos.slice(0, 6).map((k) => (cat ? k.rot + ': ' : '') + 'n = ' + k.n + (k.sw ? ', Shapiro-Wilk W = ' + gexFmt(k.sw.W, 3) + ' (p ' + (k.sw.p < 0.001 ? '< 0,001' : '= ' + gexFmt(k.sw.p, 3)) + ')' : '') + (k.ks ? ', Lilliefors D = ' + gexFmt(k.ks.D, 3) + ' (p ' + (k.ks.p < 0.001 ? '< 0,001' : '= ' + gexFmt(k.ks.p, 3)) + ')' : '')).join('; ') + '. ' +
    (rej.length ? 'Sig. < 0,05 (normalidade rejeitada) em: ' + rej.join(', ') + '. ' : 'Nenhum teste rejeitou a normalidade (Sig. ≥ 0,05). ') + (nOut ? nOut + ' caso(s) atípico(s)' + (nExt ? ' (' + nExt + ' extremo(s))' : '') + ' fora de 1,5 amplitude interquartil, marcados com o número da linha dos dados. ' : 'Nenhum caso atípico pelo critério de 1,5 amplitude interquartil. ') +
    'Os quartis usam interpolação linear (podem diferir um pouco dos dobradiças do SPSS). Com n grande o teste rejeita desvios pequenos e com n pequeno quase nunca rejeita: leia junto com o Q-Q plot.';
  const linhas = [['Grupo', 'n', 'Q1', 'Mediana', 'Q3', 'Lilliefors D', 'Lilliefors Sig.', 'Shapiro-Wilk W', 'Shapiro-Wilk Sig.', 'Atípicos (linha: valor)']];
  grupos.forEach((k) => linhas.push([k.rot, k.n, k.q1, k.med, k.q3, k.ks ? k.ks.D : '', k.ks ? k.ks.p : '', k.sw ? k.sw.W : '', k.sw ? k.sw.p : '', k.out.map((o) => o.caso + ': ' + gexFmt(o.v, 3) + (o.ext ? ' (extremo)' : '')).join(' | ')]));
  return gexFinal(ctx, g, usados, { csv: gexCsv(linhas), csvNome: 'boxplot-normalidade-' + gexNorm(num.nome).replace(/[^a-z0-9]+/g, '-') + '.csv' });
}

// Gráfico de perfil (SPSS: ANOVA univariada > Gráficos > Gráficos de perfil): média da variável numérica por dois fatores.
// "perfil de nota por sexo e turma": o 1º fator vai no eixo X, o 2º vira uma linha cada; barras = IC 95% da média.
function gexPerfil(ctx) {
  const men = gexMenc(ctx).map((x) => x.c), vistos = [], cols = men.filter((c) => { if (vistos.indexOf(c) >= 0) return false; vistos.push(c); return true; });
  const medida = cols.filter((c) => c.tipo === 'num' && c.nUnicos > 8)[0] || cols.filter((c) => c.tipo === 'num')[0];
  const fat = cols.filter((c) => c !== medida && (c.tipo === 'cat' || c.nUnicos <= 8)).slice(0, 2);
  if (!medida || fat.length < 2) return gexMsg('O gráfico de perfil precisa de uma coluna numérica e dois fatores (exemplo: “gráfico de perfil de nota por sexo e turma”: sexo no eixo X, uma linha por turma).', ctx.tabela);
  const [fx, fl] = fat, idx = ctx.idx || medida.valores.map((_, i) => i), cel = new Map(), nx = new Set(), nl = new Set();
  idx.forEach((i) => { const v = medida.valores[i], a = fx.valores[i], b = fl.valores[i]; if (!gexFin(v) || a == null || b == null || a === '' || b === '') return; const k = String(a) + '\u0001' + String(b); if (!cel.has(k)) cel.set(k, []); cel.get(k).push(v); nx.add(String(a)); nl.add(String(b)); });
  const ord = (set) => Array.from(set).sort((p, q) => { const a = parseFloat(p), b = parseFloat(q); return isFinite(a) && isFinite(b) ? a - b : p.localeCompare(q, 'pt-BR'); });
  const notas = []; let xs = ord(nx), ls = ord(nl);
  if (xs.length > 12) { xs = xs.slice(0, 12); notas.push('Mostrei os 12 primeiros níveis de ' + fx.nome + '.'); }
  if (ls.length > GEX_MAX_GRUPOS) { ls = ls.slice(0, GEX_MAX_GRUPOS); notas.push('Mostrei os ' + GEX_MAX_GRUPOS + ' primeiros níveis de ' + fl.nome + '.'); }
  if (xs.length < 2 || ls.length < 2) return gexMsg('Cada fator precisa de ao menos 2 níveis; ' + fx.nome + ' tem ' + xs.length + ' e ' + fl.nome + ' tem ' + ls.length + '.', ctx.tabela);
  const kP = ctx.min || 0; let usados = 0, escondidas = 0, vazias = 0;
  const series = ls.map((lv) => ({ nome: lv, valores: xs.map((xv) => {
    const v = cel.get(xv + '\u0001' + lv); if (!v) { vazias++; return { n: 0 }; }
    if (v.length < Math.max(1, kP)) { escondidas++; return { n: v.length, oculta: true }; }
    usados += v.length; const m = gexMedia(v), sd = v.length > 1 ? gexDp(v) : NaN, h = v.length > 1 ? psiTInv(0.05, v.length - 1) * sd / Math.sqrt(v.length) : NaN;
    return { n: v.length, m: m, sd: sd, lo: m - h, hi: m + h };
  }) }));
  if (!usados) return gexMsg('Nenhuma combinação de ' + fx.nome + ' e ' + fl.nome + ' atende ao pedido' + (ctx.filtroTxt ? ' (filtro: ' + ctx.filtroTxt + ')' : '') + '.', ctx.tabela);
  if (vazias) notas.push(vazias + ' combinação(ões) sem nenhum caso ficaram sem ponto.');
  if (escondidas) notas.push('Proteção de privacidade: ' + escondidas + ' combinação(ões) com menos de ' + kP + ' casos ficaram de fora.');
  const g = { tipo: 'perfil', titulo: 'Gráfico de perfil: média de ' + medida.nome + ' por ' + fx.nome + ' e ' + fl.nome, yNome: 'Média de ' + medida.nome, xNome: fx.nome, cats: xs, series: series, notas: notas, sub: usados + ' casos · pontos = média · barras = IC 95%' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  const melhor = [].concat.apply([], series.map((sr) => sr.valores.map((c, i) => ({ c: c, l: sr.nome, x: xs[i] })))).filter((o) => o.c.m != null).sort((p, q) => q.c.m - p.c.m)[0];
  g.descr = 'Linhas paralelas sugerem que os dois fatores agem de forma independente; linhas que se cruzam ou divergem sugerem interação. Maior média: ' + gexFmt(melhor.c.m, 2) + ' (' + fx.nome + ' ' + melhor.x + ', ' + fl.nome + ' ' + melhor.l + ', n=' + melhor.c.n + '). Para o teste formal da interação, peça a ANOVA fatorial.';
  const linhas = [[fx.nome, fl.nome, 'n', 'Média', 'DP', 'IC 95% inferior', 'IC 95% superior']];
  series.forEach((sr) => sr.valores.forEach((c, i) => { if (c.m != null) linhas.push([xs[i], sr.nome, c.n, c.m, c.sd, c.lo, c.hi]); }));
  return gexFinal(ctx, g, usados, { csv: gexCsv(linhas), csvNome: 'perfil-' + gexNorm(medida.nome + '-' + fx.nome + '-' + fl.nome).replace(/[^a-z0-9]+/g, '-') + '.csv' });
}

// ------------------------------------------------------------------ séries: controle, degraus, média móvel
function gexSerie(ctx) {
  const d = gexUm(ctx); if (d && d.series.length) return { cats: d.rotulos.slice(), valores: d.series[0].valores.map((v) => (gexFin(v) ? v : null)), nome: d.series[0].nome, xNome: gexNomeCab(ctx), usados: gexUsados(ctx) };
  const num = gexNums(ctx, 1, 1)[0]; if (!num) return null;
  const idx = (ctx.idx || num.valores.map((_, i) => i)).filter((i) => gexFin(num.valores[i])), v = gexAmostra(idx, 150).map((i) => num.valores[i]);
  return { cats: v.map((_, i) => String(i + 1)), valores: v, nome: num.nome, xNome: 'Ordem dos registros', usados: idx.length, bruto: true };
}
function gexControle(ctx) {
  const s = gexSerie(ctx); if (!s) return gexMsg('Para o gráfico de controle indique uma série (exemplo: “gráfico de controle de contagem por semana” ou “de renda”).', ctx.tabela);
  const v = s.valores.filter(gexFin); if (v.length < 5) return gexResp('O gráfico de controle precisa de ao menos 5 pontos.', null);
  const media = gexMedia(v); let mr = 0; for (let i = 1; i < v.length; i++) mr += Math.abs(v[i] - v[i - 1]); mr /= v.length - 1; const sigma = mr / 1.128, ucl = media + 3 * sigma, lcl = media - 3 * sigma;
  const fora = v.filter((x) => x > ucl || x < lcl).length, g = { tipo: 'controle', titulo: 'Gráfico de controle de ' + s.nome, cats: s.cats.filter((_, i) => gexFin(s.valores[i])), valores: v, media: media, ucl: ucl, lcl: lcl, yNome: s.nome, xNome: s.xNome, notas: s.bruto && s.usados > 150 ? ['Usei 150 pontos de ' + s.usados + ' (amostra regular).'] : [],
    sub: 'carta de valores individuais · limites = média ± 3σ (σ pela amplitude móvel)' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  g.descr = 'Média ' + gexFmt(media) + '; limites ' + gexFmt(lcl) + ' a ' + gexFmt(ucl) + '; ' + (fora ? fora + ' ponto(s) fora dos limites (em vermelho).' : 'nenhum ponto fora dos limites.');
  return gexFinal(ctx, g, s.usados, { csv: gexCsv([[s.bruto ? 'Ordem' : 'Período', s.nome, 'Média', 'Limite inferior', 'Limite superior', 'Fora dos limites']].concat(g.cats.map((c, i) => [c, v[i], media, lcl, ucl, v[i] > ucl || v[i] < lcl ? 'sim' : 'não']))), csvNome: 'controle.csv' });
}
function gexLinhas(ctx) {
  const d = gexUm(ctx); if (!d) return gexResp(gexPedeAgrupar(ctx, ctx.tipo === 'degraus' ? 'gráfico em degraus' : 'média móvel'), null);
  const series = d.series.slice(0, 6).map((x) => ({ nome: x.nome, valores: x.valores.map((v) => (gexFin(v) ? v : null)) })), notas = [];
  const ord = d.natural !== false && d.rotulos.length > 1; if (!ord) notas.push('Os rótulos não têm ordem natural; use por mês, semana ou dia para uma série no tempo.');
  let titulo, descr;
  if (ctx.tipo === 'mediamovel') {
    const m = /\bjanela (?:de )?(\d{1,2})\b|\bmedias? mov(?:eis|el) (?:de |com )?(\d{1,2})\b/.exec(ctx.n), w = Math.max(2, Math.min(12, m ? +(m[1] || m[2]) : 3)), base = series[0].valores;
    const mm = base.map((_, i) => { if (i < w - 1) return null; const j = base.slice(i - w + 1, i + 1); return j.every(gexFin) ? gexMedia(j) : null; });
    series[0].fino = true; series.length = 1; series.push({ nome: 'Média móvel de ' + w, valores: mm }); titulo = 'Média móvel (' + w + ') de ' + series[0].nome; descr = 'Linha fina = valores originais; linha grossa = média dos últimos ' + w + ' períodos.';
  } else { titulo = 'Degraus de ' + series.map((x) => x.nome).join(', ') + ' por ' + gexNomeCab(ctx); descr = series.length + ' série(s) em ' + d.rotulos.length + ' ponto(s).'; }
  const g = { tipo: 'linhas', titulo: titulo, cats: d.rotulos.slice(), series: series, degraus: ctx.tipo === 'degraus', xNome: gexNomeCab(ctx), yNome: '', notas: notas, descr: descr, sub: ctx.filtroTxt || '', zero: false };
  return gexFinal(ctx, g, gexUsados(ctx), { csv: ctx.ad.csv, csvNome: 'serie.csv' });
}

// ------------------------------------------------------------------ categorias
function gexPirulito(ctx) {
  const d = gexUm(ctx); if (!d) return gexResp(gexPedeAgrupar(ctx, 'pirulito'), null);
  let cats = d.rotulos.slice(), valores = d.series[0].valores.map((v) => (gexFin(v) ? v : 0)); const notas = [];
  if (cats.length > 30) { cats = cats.slice(0, 30); valores = valores.slice(0, 30); notas.push('Mostrei os 30 primeiros.'); }
  const g = { tipo: 'pirulito', titulo: d.series[0].nome + ' por ' + gexNomeCab(ctx), cats: cats, valores: valores, notas: notas, sub: ctx.filtroTxt || '' };
  g.descr = cats.length + ' categoria(s); maior: ' + cats[valores.indexOf(Math.max.apply(null, valores))] + ' (' + gexFmt(Math.max.apply(null, valores)) + ').';
  return gexFinal(ctx, g, gexUsados(ctx), { csv: ctx.ad.csv, csvNome: 'pirulito.csv' });
}
function gexCascata(ctx) {
  const d = gexUm(ctx); if (!d) return gexResp(gexPedeAgrupar(ctx, 'gráfico em cascata'), null);
  if (d.aditivo === false) return gexResp('A cascata só faz sentido com contagem ou soma (valores que se acumulam). Exemplo: “cascata de soma de ' + (d.valNome || 'valor') + ' por mês”.', null);
  const cats = d.rotulos.slice(0, 24), vals = d.series[0].valores.slice(0, 24).map((v) => (gexFin(v) ? v : 0)); let acc = 0; const passos = vals.map((v) => { const p = { de: acc, ate: acc + v, valor: v }; acc += v; return p; });
  passos.push({ de: 0, ate: acc, valor: acc, total: true });
  const g = { tipo: 'cascata', titulo: 'Cascata de ' + d.series[0].nome.toLowerCase() + ' por ' + gexNomeCab(ctx), cats: cats.concat(['Total']), passos: passos, yNome: d.series[0].nome, notas: d.rotulos.length > 24 ? ['Mostrei as 24 primeiras categorias.'] : [], sub: ctx.filtroTxt || '' };
  g.descr = 'Total acumulado: ' + gexFmt(acc) + '.';
  return gexFinal(ctx, g, gexUsados(ctx), { csv: ctx.ad.csv, csvNome: 'cascata.csv' });
}
function gexFunil(ctx) {
  const d = gexUm(ctx); if (!d) return gexResp(gexPedeAgrupar(ctx, 'funil'), null);
  const par = d.rotulos.map((r, i) => [r, d.series[0].valores[i]]).filter((p) => gexFin(p[1]) && p[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 10); if (par.length < 2) return gexResp('O funil precisa de ao menos duas etapas com valor.', null);
  const g = { tipo: 'funil', titulo: 'Funil de ' + d.series[0].nome.toLowerCase() + ' por ' + gexNomeCab(ctx), cats: par.map((p) => p[0]), valores: par.map((p) => p[1]), notas: ['Ordenei as etapas do maior para o menor valor.'], sub: ctx.filtroTxt || '' };
  g.descr = 'Da primeira à última etapa sobra ' + gexFmt(g.valores[g.valores.length - 1] / g.valores[0] * 100, 1) + '%.';
  return gexFinal(ctx, g, gexUsados(ctx), { csv: ctx.ad.csv, csvNome: 'funil.csv' });
}
function gexPiramide(ctx) {
  const d = gexDois(ctx); if (!d || d.colunas.length < 2) return gexMsg('A pirâmide compara duas categorias em faixas (exemplo: “pirâmide etária de idade por sexo em faixas de 10”).', ctx.tabela);
  const cols = d.colunas.slice(0, 2), z = (v) => (gexFin(v) ? v : 0), notas = d.colunas.length > 2 ? ['Usei só as duas primeiras colunas (' + cols.join(' e ') + ').'] : [];
  const g = { tipo: 'piramide', titulo: 'Pirâmide de ' + (ctx.ad.r.cab[0] || '').split('\\')[0].trim() + ': ' + cols[0] + ' × ' + cols[1], cats: d.linhas.slice(), esq: d.grade.map((l) => z(l[0])), dir: d.grade.map((l) => z(l[1])), nomeEsq: cols[0], nomeDir: cols[1], notas: notas, sub: ctx.filtroTxt || '' };
  g.descr = d.linhas.length + ' faixa(s).';
  return gexFinal(ctx, g, gexUsados(ctx), { csv: ctx.ad.csv, csvNome: 'piramide.csv' });
}
function gexRadar(ctx) {
  const d1 = gexUm(ctx), d2 = gexDois(ctx); let eixos = [], series = [], notas = [], titulo;
  if (d1 && d1.series.length > 1) {
    d1.series.slice(0, 10).forEach((s) => { const v = s.valores.filter(gexFin), mx = Math.max.apply(null, v.concat([1e-9])); eixos.push({ nome: s.nome, max: mx, mx: mx }); });
    d1.rotulos.slice(0, 6).forEach((r, i) => series.push({ nome: r, f: d1.series.slice(0, 10).map((s, k) => (gexFin(s.valores[i]) ? s.valores[i] / eixos[k].mx : 0)) }));
    notas.push('Cada eixo vai de 0 ao maior valor daquela medida, para comparar medidas de escalas diferentes.'); titulo = 'Radar de ' + eixos.map((e) => e.nome).join(', ') + ' por ' + gexNomeCab(ctx);
  } else if (d2) {
    const mx = Math.max.apply(null, d2.grade.map((l) => Math.max.apply(null, l.map((v) => (gexFin(v) ? v : 0)))).concat([1e-9])); eixos = d2.linhas.slice(0, 12).map((l) => ({ nome: l, max: null }));
    series = d2.colunas.slice(0, 6).map((c, j) => ({ nome: c, f: d2.grade.slice(0, 12).map((l) => (gexFin(l[j]) ? l[j] / mx : 0)) })); titulo = 'Radar de ' + (d2.valNome || 'contagem') + ' por ' + (ctx.ad.r.cab[0] || '').replace(/\s*\\/, ' e ');
    notas.push('Escala comum: o anel externo é ' + gexFmt(mx) + '.');
  } else if (d1) {
    const v = d1.series[0].valores.map((x) => (gexFin(x) ? x : 0)), mx = Math.max.apply(null, v.concat([1e-9])); eixos = d1.rotulos.slice(0, 12).map((r) => ({ nome: r, max: null })); series = [{ nome: d1.series[0].nome, f: v.slice(0, 12).map((x) => x / mx) }];
    titulo = 'Radar de ' + d1.series[0].nome.toLowerCase() + ' por ' + gexNomeCab(ctx); notas.push('O anel externo é ' + gexFmt(mx) + '.');
  } else return gexResp(gexPedeAgrupar(ctx, 'radar'), null);
  if (eixos.length < 3) return gexResp('O radar precisa de ao menos 3 eixos (categorias ou medidas).', null);
  const g = { tipo: 'radar', titulo: titulo, eixos: eixos, series: series, notas: notas, sub: ctx.filtroTxt || '', descr: eixos.length + ' eixo(s), ' + series.length + ' série(s).' };
  return gexFinal(ctx, g, gexUsados(ctx), { csv: ctx.ad.csv, csvNome: 'radar.csv' });
}
function gexMedidor(ctx) {
  const mMeta = /\bmeta (?:de |e |para )?(-?\d+(?:[.,]\d+)?)/.exec(ctx.n), meta = mMeta ? parseFloat(mMeta[1].replace(',', '.')) : null; let valor, rotulo, min = 0, max, usados = ctx.total, texto;
  if (/\b(percentual|porcentagem|proporcao|%|taxa)\b/.test(ctx.n) && ctx.idx) {
    valor = ctx.idx.length / ctx.total * 100; rotulo = 'dos registros (' + ctx.idx.length + ' de ' + ctx.total + ')' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : ''); max = 100; texto = gexFmt(valor, 1) + '%';
  } else {
    const num = gexNums(ctx, 1, 1)[0], idx = (ctx.idx || (num ? num.valores.map((_, i) => i) : [])).filter((i) => num && gexFin(num.valores[i]));
    if (!num || !idx.length) return gexMsg('O medidor mostra um número só (exemplo: “medidor da média de idade com meta 50” ou “medidor de percentual onde idade >= 60”).', ctx.tabela);
    const v = idx.map((i) => num.valores[i]).sort((a, b) => a - b); let fun = 'média';
    if (/\bsoma|total\b/.test(ctx.n)) { fun = 'soma'; valor = gexSoma(v); } else if (/\bmediana\b/.test(ctx.n)) { fun = 'mediana'; valor = gexQuantil(v, 0.5); } else if (/\bmaxim\w*\b/.test(ctx.n)) { fun = 'máximo'; valor = v[v.length - 1]; } else if (/\bminim\w*\b/.test(ctx.n)) { fun = 'mínimo'; valor = v[0]; } else valor = gexMedia(v);
    usados = idx.length; rotulo = fun + ' de ' + num.nome + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : ''); texto = gexFmt(valor, 2);
    const teto = Math.max(valor, meta || 0, 1e-9) * (meta ? 1.25 : 1.3), p = Math.pow(10, Math.floor(Math.log10(teto))); max = Math.ceil(teto / p * 2) / 2 * p; if (max <= valor) max = valor * 1.2;
  }
  const zonas = meta != null ? [{ de: min, ate: meta * 0.6, cor: '#d44a4a' }, { de: meta * 0.6, ate: meta, cor: '#f0b429' }, { de: meta, ate: Math.max(max, meta * 1.01), cor: '#339966' }] : [{ de: min, ate: max / 3, cor: '#9db8cc' }, { de: max / 3, ate: 2 * max / 3, cor: '#5b9bc7' }, { de: 2 * max / 3, ate: max, cor: '#1769aa' }];
  if (meta != null && meta > max) max = meta * 1.1;
  const g = { tipo: 'medidor', titulo: 'Medidor: ' + (max === 100 && /percentual|porcentagem|proporcao|taxa|%/.test(ctx.n) ? 'percentual de registros' + (ctx.filtroTxt ? ' (' + ctx.filtroTxt + ')' : '') : rotulo.split(' · ')[0]), valor: valor, texto: texto, rotulo: rotulo, min: min, max: max, meta: meta, zonas: zonas, notas: [], sub: '' };
  g.descr = 'Valor ' + texto + (meta != null ? ' para meta ' + gexFmt(meta) + ' (' + gexFmt(valor / meta * 100, 0) + '% da meta)' : '') + '.';
  return gexFinal(ctx, g, usados, { csv: gexCsv([['Indicador', 'Valor', 'Mínimo da escala', 'Máximo da escala', 'Meta', '% da meta']].concat([[rotulo.split(' · ')[0], valor, min, max, meta == null ? '' : meta, meta ? valor / meta * 100 : '']])), csvNome: 'medidor.csv' });
}
function gexWaffle(ctx) {
  const d = gexUm(ctx); if (!d) return gexResp(gexPedeAgrupar(ctx, 'waffle'), null);
  if (d.aditivo === false) return gexResp('O waffle mostra partes de um todo (contagem ou soma).', null);
  let par = d.rotulos.map((r, i) => ({ rot: r, v: d.series[0].valores[i] })).filter((p) => gexFin(p.v) && p.v > 0); const notas = [];
  if (par.length > 8) { const resto = par.slice(7).reduce((a, b) => a + b.v, 0); par = par.slice(0, 7).concat([{ rot: 'Outros', v: resto }]); notas.push('Agrupei as categorias menores em “Outros”.'); }
  const tot = par.reduce((a, b) => a + b.v, 0); if (!par.length) return gexResp('Sem valores positivos para o waffle.', null);
  const q = par.map((p) => ({ p: p, k: p.v / tot * 100 })); q.forEach((x) => { x.n = Math.floor(x.k); }); let sobra = 100 - q.reduce((a, b) => a + b.n, 0);
  q.slice().sort((a, b) => (b.k - b.n) - (a.k - a.n)).forEach((x) => { if (sobra > 0) { x.n++; sobra--; } });
  const celulas = []; q.forEach((x, i) => { for (let k = 0; k < x.n; k++) celulas.push(i); });
  const g = { tipo: 'waffle', titulo: 'Waffle de ' + d.series[0].nome.toLowerCase() + ' por ' + gexNomeCab(ctx), celulas: celulas, itens: par.map((p) => ({ rot: p.rot, v: p.v, p: p.v / tot * 100 })), porQuadrado: tot / 100, unidade: d.series[0].nome, notas: notas, sub: ctx.filtroTxt || '' };
  g.descr = par.length + ' categoria(s); maior: ' + par[0].rot + ' (' + gexFmt(par[0].v / tot * 100, 1) + '%).';
  return gexFinal(ctx, g, gexUsados(ctx), { csv: ctx.ad.csv, csvNome: 'waffle.csv' });
}
// ------------------------------------------------------------------ mapa em blocos (zonas, ou bairros fora de Boa Vista)
// Sem contorno: cada bairro é um bloco do mesmo tamanho, colorido pela quantidade (mais escuro = mais).
// O nome é conferido com a lista de bairros do mapa de Boa Vista (shared/mapa-bairros.mjs) só para avisar de grafia diferente.
const GEX_NUM_EXT = [[/\btrinta e um\b/g, '31'], [/\btreze\b/g, '13'], [/\bonze\b/g, '11'], [/\bquinze\b/g, '15']];
function gexBairroChave(s) {
  let t = gexNorm(s).replace(/[^a-z0-9 ]/g, ' ');
  GEX_NUM_EXT.forEach((x) => { t = t.replace(x[0], x[1]); });
  return t.replace(/\b(?:bairro|conjunto|loteamento|residencial|jardim|parque|vila)\b/g, ' ').replace(/\s+/g, ' ').trim();
}
function gexBlocos(ctx) {
  const d = gexUm(ctx); if (!d) return gexResp(gexPedeAgrupar(ctx, 'mapa em blocos'), null);
  if (d.aditivo === false) return gexResp('O mapa em blocos colore cada bairro pela contagem ou pela soma; para média, use barras.', null);
  let par = d.rotulos.map((r, i) => ({ rot: String(r), v: d.series[0].valores[i] })).filter((p) => gexFin(p.v) && p.v >= 0); const notas = [];
  if (par.length < 2) return gexResp('Preciso de pelo menos 2 bairros (ou zonas) com valor para o mapa em blocos.', null);
  if (!/\balfabetic/.test(ctx.n)) par.sort((a, b) => b.v - a.v); else par.sort((a, b) => a.rot.localeCompare(b.rot, 'pt-BR'));
  if (par.length > 60) { par.sort((a, b) => b.v - a.v); par = par.slice(0, 60); notas.push('Mostrei os 60 maiores blocos.'); }
  const lista = (MAPA_BAIRROS && MAPA_BAIRROS.bairros) ? Object.keys(MAPA_BAIRROS.bairros) : [];
  if (lista.length) {
    const conhecidos = new Set(lista.map(gexBairroChave)), desc = par.filter((p) => !conhecidos.has(gexBairroChave(p.rot))).map((p) => p.rot);
    if (desc.length && desc.length < par.length) notas.push('Não achei na lista de bairros do mapa de Boa Vista: ' + desc.slice(0, 6).join(', ') + (desc.length > 6 ? ' e mais ' + (desc.length - 6) : '') + ' (confira a grafia).');
  }
  const tot = par.reduce((a, b) => a + b.v, 0) || 1; par.forEach((p) => { p.p = p.v / tot * 100; });
  notas.push('Não é mapa geográfico: os blocos não seguem a posição dos bairros. Para o mapa pintado de Boa Vista com o contorno real, peça “mapa de Boa Vista de contagem por bairro”.');
  const g = { tipo: 'blocos', titulo: 'Mapa em blocos de ' + d.series[0].nome.toLowerCase() + ' por ' + gexNomeCab(ctx), itens: par, max: Math.max.apply(null, par.map((p) => p.v)), unidade: d.series[0].nome, notas: notas, sub: 'mais escuro = mais' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  g.descr = par.length + ' bloco(s); maior: ' + [].concat(par).sort((a, b) => b.v - a.v)[0].rot + ' (' + gexFmt(Math.max.apply(null, par.map((p) => p.v))) + ').';
  return gexFinal(ctx, g, gexUsados(ctx), { csv: ctx.ad.csv, csvNome: 'mapa-blocos.csv' });
}
// ------------------------------------------------------------------ mapa de Boa Vista (coroplético de bairros)
// Contorno real dos bairros (shared/mapa-bairros-geo.mjs, do OpenStreetMap); cada bairro é pintado pela contagem ou pela soma.
// O nome da tabela é ligado ao contorno pelo nome (sem acento, caixa ou "bairro" na frente), pelas grafias conhecidas (13 de Setembro =
// Treze de Setembro) e por nada além disso: "Jardim X" nunca vira "X" sozinho, para não pintar o bairro errado. O que não achar vai para as notas.
const gexGeoChave = (s) => {
  let t = gexNorm(s).replace(/[^a-z0-9 ]/g, ' ');
  GEX_NUM_EXT.forEach((x) => { t = t.replace(x[0], x[1]); });
  return t.replace(/\s+/g, ' ').trim().replace(/^bairro (?:d[aeo]s? )?/, '');
};
let GEX_GEO_IDX = null;
function gexGeoIndice() {
  if (GEX_GEO_IDX) return GEX_GEO_IDX;
  const m = new Map(), lista = (MAPA_BAIRROS_GEO && MAPA_BAIRROS_GEO.bairros) || [];
  lista.forEach((b, i) => { [b.n].concat(b.a || []).forEach((nome) => { const k = gexGeoChave(nome); if (k && !m.has(k)) m.set(k, i); }); });
  GEX_GEO_IDX = m; return m;
}
function gexMapaBV(ctx) {
  const d = gexUm(ctx); if (!d) return gexResp(gexPedeAgrupar(ctx, 'mapa de Boa Vista'), null);
  if (d.aditivo === false) return gexResp('O mapa de Boa Vista colore cada bairro pela contagem ou pela soma; para média, use barras.', null);
  const geo = (MAPA_BAIRROS_GEO && MAPA_BAIRROS_GEO.bairros) || [];
  if (!geo.length) return gexResp('O contorno dos bairros de Boa Vista não está disponível nesta versão; use o mapa em blocos.', null);
  const par = d.rotulos.map((r, i) => ({ rot: String(r), v: d.series[0].valores[i] })).filter((p) => gexFin(p.v) && p.v >= 0), idx = gexGeoIndice(), soma = new Map(), sem = [], notas = [];
  par.forEach((p) => {
    const i = idx.get(gexGeoChave(p.rot)); if (i == null) { sem.push(p); return; }
    const e = soma.get(i) || { v: 0, orig: [] }; e.v += p.v; e.orig.push(p.rot); soma.set(i, e);
  });
  if (soma.size < 2) return gexResp('Não reconheci bairros de Boa Vista nessa coluna (achei ' + soma.size + ' de ' + par.length + ' nomes). Confira a grafia ou use o mapa em blocos, que não depende do contorno.', null);
  const tot = par.reduce((a, b) => a + b.v, 0) || 1, itens = [], fora = [];
  soma.forEach((e, i) => { const b = geo[i]; (b.f ? fora : itens).push({ rot: b.n, v: e.v, p: e.v / tot * 100, orig: e.orig }); });
  if (itens.length < 2) return gexResp('Só achei um bairro de Boa Vista com contorno nessa coluna; use o mapa em blocos.', null);
  if (!/\balfabetic/.test(ctx.n)) itens.sort((a, b) => b.v - a.v); else itens.sort((a, b) => a.rot.localeCompare(b.rot, 'pt-BR'));
  const juntos = itens.filter((it) => it.orig.length > 1).map((it) => it.orig.join(' + ') + ' → ' + it.rot);
  if (juntos.length) notas.push('Somei grafias do mesmo bairro: ' + juntos.slice(0, 4).join('; ') + (juntos.length > 4 ? ' e mais ' + (juntos.length - 4) : '') + '.');
  if (sem.length) {
    const ord = sem.slice().sort((a, b) => b.v - a.v), reg = sem.reduce((a, b) => a + b.v, 0);
    notas.push('Sem contorno no mapa (' + sem.length + ' de ' + par.length + ' nomes, somando ' + gexFmt(reg, 0) + '): ' + ord.slice(0, 8).map((p) => p.rot + ' (' + gexFmt(p.v, 0) + ')').join(', ') + (ord.length > 8 ? ' e mais ' + (ord.length - 8) : '') + '. Confira a grafia; loteamentos e conjuntos pequenos podem estar dentro de um bairro.');
  }
  if (fora.length) notas.push('Fora do quadro principal (desenhado num quadro à parte, sem a mesma escala de tamanho): ' + fora.map((f) => f.rot + ' (' + gexFmt(f.v, 0) + ')').join(', ') + '.');
  notas.push('Contorno do OpenStreetMap (© colaboradores, ODbL), simplificado: não é o limite oficial da Prefeitura.');
  const mx = Math.max.apply(null, itens.map((p) => p.v)), pos = itens.map((p) => p.v).filter((v) => v > 0).sort((a, b) => a - b), med = pos.length ? pos[Math.floor(pos.length / 2)] : 0;
  const faixas = /\b(?:quintis?|quantis?|em classes|por classes)\b/.test(ctx.n), raiz = !faixas && med > 0 && mx > 4 * med;
  const cortes = faixas ? [0.2, 0.4, 0.6, 0.8].map((q) => gexQuantil(itens.map((p) => p.v).sort((a, b) => a - b), q)) : null;
  if (faixas) notas.push('Cinco faixas com o mesmo número de bairros (quintis): bairros com o mesmo valor ficam na mesma faixa, então as faixas podem ter tamanhos diferentes.');   // um bairro muito maior que os demais deixaria o resto todo claro: a cor passa a seguir a raiz quadrada
  if (raiz) notas.push('Escala de cor em raiz quadrada: um bairro tem valor bem maior que a maioria, e assim os demais não ficam todos claros. A cor não é proporcional ao valor; leia os números.');
  const tres = /\b(?:3 ?d|tridimensional|em relevo|extrudid\w*|prismas?)\b/.test(ctx.n);
  const g = { tipo: 'mapabv', vista: tres ? '3d' : '2d', escala: faixas ? 'faixas' : raiz ? 'raiz' : 'linear', cortes: cortes, fora: fora, titulo: 'Mapa' + (tres ? ' 3D' : '') + ' de Boa Vista: ' + d.series[0].nome.toLowerCase() + ' por ' + gexNomeCab(ctx), itens: itens, max: mx, unidade: d.series[0].nome, notas: notas, sub: (tres ? 'altura e cor = quantidade (mais alto e escuro = mais)' : 'mais escuro = mais') + (raiz ? ' (escala em raiz quadrada)' : faixas ? ' (cinco faixas)' : '') + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  if (tres) notas.push('Visão 3D em perspectiva: bairros altos na frente podem esconder os de trás; o mapa plano mostra todos sem esconder nada.');
  g.descr = itens.length + ' bairro(s) ' + (tres ? 'em 3D' : 'pintado(s)') + '; maior: ' + itens.slice().sort((a, b) => b.v - a.v)[0].rot + ' (' + gexFmt(mx) + ').';
  return gexFinal(ctx, g, gexUsados(ctx), { csv: gexCsv([['Bairro no mapa', d.series[0].nome, '% do total', 'Nome(s) na tabela']].concat(itens.map((it) => [it.rot, it.v, it.p, it.orig.join(' + ')]), fora.map((f) => [f.rot + ' (fora do quadro)', f.v, f.p, f.orig.join(' + ')]), sem.map((p) => ['(sem contorno)', p.v, p.v / tot * 100, p.rot]))), csvNome: 'mapa-boa-vista.csv' });
}
// ------------------------------------------------------------------ mapa de Roraima (coroplético de municípios)
// Contorno dos 15 municípios (shared/mapa-rr-geo.mjs, IBGE via geodata-br). Mesmo método do mapa de Boa Vista: o nome da tabela é ligado ao contorno
// pelo nome (sem acento, caixa ou "município de" na frente) e pelas grafias conhecidas (São Luís = São Luiz); o que não achar vai para as notas.
const gexRRChave = (s) => gexGeoChave(s).replace(/^(?:municipio|mun) (?:d[aeo]s? )?/, '');
let GEX_RR_IDX = null;
function gexRRIndice() {
  if (GEX_RR_IDX) return GEX_RR_IDX;
  const m = new Map(), lista = (MAPA_RR_GEO && MAPA_RR_GEO.municipios) || [];
  lista.forEach((b, i) => { [b.n].concat(b.a || []).forEach((nome) => { const k = gexRRChave(nome); if (k && !m.has(k)) m.set(k, i); }); });
  GEX_RR_IDX = m; return m;
}
function gexMapaRR(ctx) {
  const d = gexUm(ctx); if (!d) return gexResp(gexPedeAgrupar(ctx, 'mapa de Roraima'), null);
  if (d.aditivo === false) return gexResp('O mapa de Roraima colore cada município pela contagem ou pela soma; para média, use barras.', null);
  const geo = (MAPA_RR_GEO && MAPA_RR_GEO.municipios) || [];
  if (!geo.length) return gexResp('O contorno dos municípios de Roraima não está disponível nesta versão; use barras.', null);
  const par = d.rotulos.map((r, i) => ({ rot: String(r), v: d.series[0].valores[i] })).filter((p) => gexFin(p.v) && p.v >= 0), idx = gexRRIndice(), soma = new Map(), sem = [], notas = [];
  par.forEach((p) => {
    const i = idx.get(gexRRChave(p.rot)); if (i == null) { sem.push(p); return; }
    const e = soma.get(i) || { v: 0, orig: [] }; e.v += p.v; e.orig.push(p.rot); soma.set(i, e);
  });
  if (soma.size < 2) return gexResp('Não reconheci municípios de Roraima nessa coluna (achei ' + soma.size + ' de ' + par.length + ' nomes). Confira a grafia; para bairros de Boa Vista, peça “mapa de Boa Vista”.', null);
  const tot = par.reduce((a, b) => a + b.v, 0) || 1, itens = [];
  soma.forEach((e, i) => { itens.push({ rot: geo[i].n, v: e.v, p: e.v / tot * 100, orig: e.orig }); });
  if (!/\balfabetic/.test(ctx.n)) itens.sort((a, b) => b.v - a.v); else itens.sort((a, b) => a.rot.localeCompare(b.rot, 'pt-BR'));
  const juntos = itens.filter((it) => it.orig.length > 1).map((it) => it.orig.join(' + ') + ' → ' + it.rot);
  if (juntos.length) notas.push('Somei grafias do mesmo município: ' + juntos.slice(0, 4).join('; ') + (juntos.length > 4 ? ' e mais ' + (juntos.length - 4) : '') + '.');
  if (sem.length) {
    const ord = sem.slice().sort((a, b) => b.v - a.v), reg = sem.reduce((a, b) => a + b.v, 0);
    notas.push('Sem contorno no mapa (' + sem.length + ' de ' + par.length + ' nomes, somando ' + gexFmt(reg, 0) + '): ' + ord.slice(0, 8).map((p) => p.rot + ' (' + gexFmt(p.v, 0) + ')').join(', ') + (ord.length > 8 ? ' e mais ' + (ord.length - 8) : '') + '. Só os 15 municípios de Roraima têm contorno; confira a grafia.');
  }
  const ausentes = geo.filter((b, i) => !soma.has(i)).map((b) => b.n);
  if (ausentes.length) notas.push('Sem registro na tabela (ficam em cinza): ' + ausentes.join(', ') + '.');
  notas.push('Contorno dos municípios: IBGE, via geodata-br (CC0), simplificado; não serve para medir área nem fronteira.');
  const mx = Math.max.apply(null, itens.map((p) => p.v)), pos = itens.map((p) => p.v).filter((v) => v > 0).sort((a, b) => a - b), med = pos.length ? pos[Math.floor(pos.length / 2)] : 0;
  const faixas = /\b(?:quintis?|quantis?|em classes|por classes)\b/.test(ctx.n), raiz = !faixas && med > 0 && mx > 4 * med;
  const cortes = faixas ? [0.2, 0.4, 0.6, 0.8].map((q) => gexQuantil(itens.map((p) => p.v).sort((a, b) => a - b), q)) : null;
  if (faixas) notas.push('Cinco faixas com o mesmo número de municípios (quintis): municípios com o mesmo valor ficam na mesma faixa, então as faixas podem ter tamanhos diferentes.');
  if (raiz) notas.push('Escala de cor em raiz quadrada: um município tem valor bem maior que a maioria (em geral Boa Vista), e assim os demais não ficam todos claros. A cor não é proporcional ao valor; leia os números.');
  const g = { tipo: 'maparr', escala: faixas ? 'faixas' : raiz ? 'raiz' : 'linear', cortes: cortes, titulo: 'Mapa de Roraima: ' + d.series[0].nome.toLowerCase() + ' por ' + gexNomeCab(ctx), itens: itens, max: mx, unidade: d.series[0].nome, notas: notas, sub: 'mais escuro = mais' + (raiz ? ' (escala em raiz quadrada)' : faixas ? ' (cinco faixas)' : '') + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : ''), credito: 'Contorno: IBGE, via geodata-br (CC0), simplificado; não serve para medir área nem fronteira.' };
  g.descr = itens.length + ' município(s) pintado(s); maior: ' + itens.slice().sort((a, b) => b.v - a.v)[0].rot + ' (' + gexFmt(mx) + ').';
  return gexFinal(ctx, g, gexUsados(ctx), { csv: gexCsv([['Município no mapa', d.series[0].nome, '% do total', 'Nome(s) na tabela']].concat(itens.map((it) => [it.rot, it.v, it.p, it.orig.join(' + ')]), sem.map((p) => ['(sem contorno)', p.v, p.v / tot * 100, p.rot]))), csvNome: 'mapa-roraima.csv' });
}
function gexTreemap(ctx) {
  const d1 = gexUm(ctx), d2 = gexDois(ctx); let itens = [], grupos = [], titulo; const notas = [];
  if (d2 && d2.aditivo !== false) {
    grupos = d2.linhas.slice(0, 8); d2.linhas.slice(0, 8).forEach((l, gi) => d2.colunas.forEach((c, k) => { const v = d2.grade[gi][k]; if (gexFin(v) && v > 0) itens.push({ rot: l + ' · ' + c, v: v, gi: gi, k: k }); }));
    titulo = 'Treemap de ' + (d2.valNome ? 'soma de ' + d2.valNome : 'contagem') + ': ' + (ctx.ad.r.cab[0] || '').replace(/\s*\\/, ' e '); if (d2.linhas.length > 8) notas.push('Mostrei as 8 primeiras linhas.');
  } else if (d1 && d1.aditivo !== false) {
    d1.rotulos.forEach((r, i) => { const v = d1.series[0].valores[i]; if (gexFin(v) && v > 0) itens.push({ rot: r, v: v, gi: i, k: 0 }); }); grupos = itens.map((i) => i.rot);
    if (itens.length > 40) { itens = itens.slice(0, 40); notas.push('Mostrei os 40 maiores.'); } titulo = 'Treemap de ' + d1.series[0].nome.toLowerCase() + ' por ' + gexNomeCab(ctx);
  } else return gexResp(gexPedeAgrupar(ctx, 'treemap'), null);
  const tot = itens.reduce((a, b) => a + b.v, 0); if (!itens.length) return gexResp('Sem valores positivos para o treemap.', null); itens.forEach((i) => { i.p = i.v / tot * 100; });
  const g = { tipo: 'treemap', titulo: titulo, itens: itens, grupos: grupos.length <= 8 ? grupos : [], notas: notas, sub: 'área proporcional ao valor' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  const mx = itens.slice().sort((a, b) => b.v - a.v)[0]; g.descr = itens.length + ' bloco(s); maior: ' + mx.rot + ' (' + gexFmt(mx.p, 1) + '%).';
  return gexFinal(ctx, g, gexUsados(ctx), { csv: ctx.ad.csv, csvNome: 'treemap.csv' });
}
function gexRosa(ctx) {
  const d = gexUm(ctx); if (!d) return gexResp(gexPedeAgrupar(ctx, 'rosa polar'), null);
  const cats = d.rotulos.slice(0, 24), valores = d.series[0].valores.slice(0, 24).map((v) => (gexFin(v) && v > 0 ? v : 0));
  const g = { tipo: 'rosa', titulo: 'Rosa polar de ' + d.series[0].nome.toLowerCase() + ' por ' + gexNomeCab(ctx), cats: cats, valores: valores, notas: d.rotulos.length > 24 ? ['Mostrei as 24 primeiras categorias.'] : [], sub: ctx.filtroTxt || '' };
  g.descr = cats.length + ' fatia(s); maior: ' + cats[valores.indexOf(Math.max.apply(null, valores))] + '.';
  return gexFinal(ctx, g, gexUsados(ctx), { csv: ctx.ad.csv, csvNome: 'rosa.csv' });
}
const GEX_PARADAS = new Set('de da do das dos e em a o as os para por com sem um uma ao aos na no nas nos que se ou ja foi ser'.split(' '));
function gexNuvem(ctx) {
  const mc = gexMenc(ctx).filter((x) => x.c.tipo === 'cat').map((x) => x.c)[0] || gexUteis(ctx.tabela).filter((c) => c.tipo === 'cat' && c !== gexColData(ctx.tabela)).sort((a, b) => b.nUnicos - a.nUnicos)[0];
  if (!mc) return gexMsg('Não achei coluna de texto para a nuvem de palavras.', ctx.tabela);
  const idx = ctx.idx || mc.valores.map((_, i) => i), cont = new Map(); let usados = 0;
  idx.forEach((i) => { const v = mc.valores[i]; if (v == null) return; usados++; gexNorm(v).split(/[^a-z0-9]+/).forEach((w) => { if (w.length < 3 || GEX_PARADAS.has(w) || /^\d+$/.test(w)) return; cont.set(w, (cont.get(w) || 0) + 1); }); });
  const orig = new Map(); idx.forEach((i) => { const v = mc.valores[i]; if (v == null) return; String(v).split(/[^A-Za-zÀ-ÿ0-9]+/).forEach((w) => { const k = gexNorm(w); if (!orig.has(k) && w) orig.set(k, w.toLowerCase()); }); });
  let protN = null;
  if (ctx.min) { const antes = cont.size; Array.from(cont.keys()).forEach((w) => { if (cont.get(w) < ctx.min) cont.delete(w); }); protN = { min: ctx.min, ocultos: antes - cont.size, exibidos: usados }; }
  const lista = Array.from(cont.entries()).sort((a, b) => b[1] - a[1]).slice(0, 45); if (lista.length < 2) return gexResp('Há poucas palavras distintas em ' + mc.nome + ' para uma nuvem.', null);
  const mx = lista[0][1], mn = lista[lista.length - 1][1];
  const g = { tipo: 'nuvem', titulo: 'Nuvem de palavras de ' + mc.nome, palavras: lista.map((e, i) => ({ rot: orig.get(e[0]) || e[0], v: e[1], i: i % 8, f: 15 + (mx === mn ? 20 : (e[1] - mn) / (mx - mn) * 45) })), notas: protN && protN.ocultos ? ['Proteção de privacidade: ' + protN.ocultos + ' palavra(s) com menos de ' + protN.min + ' ocorrências ficaram de fora.'] : [], protegido: protN || undefined, sub: usados + ' registros · tamanho = frequência' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  g.descr = 'Palavra mais frequente: ' + g.palavras[0].rot + ' (' + mx + ').';
  return gexFinal(ctx, g, usados, { csv: gexCsv([['Palavra', 'Ocorrências']].concat(g.palavras.map((p) => [p.rot, p.v]))), csvNome: 'nuvem-de-palavras.csv' });
}
function gexCalendario(ctx) {
  const dc = gexColData(ctx.tabela); if (!dc) return gexMsg('Não achei coluna de datas (dd/mm/aaaa) para o calendário.', ctx.tabela);
  const idx = ctx.idx || dc.valores.map((_, i) => i), cont = new Map(); let usados = 0;
  idx.forEach((i) => { const v = dc.valores[i]; if (v == null || !gexEhData(v)) return; const d = gexDia(v); if (!isFinite(d)) return; usados++; cont.set(d, (cont.get(d) || 0) + 1); });
  if (!usados) return ctx.filtroTxt ? gexResp('Nenhum registro atende ao pedido. Filtro: ' + ctx.filtroTxt + '.', null) : gexResp('Nenhuma data válida em ' + dc.nome + '.', null);
  let dias = Array.from(cont.keys()), ini = Math.min.apply(null, dias); const fim = Math.max.apply(null, dias), notas = [];
  if (fim - ini + 1 > 380) {   // período longo: desenha os últimos 12 meses e avisa, em vez de recusar
    let fora = 0;
    dias.filter((d) => d < fim - 364).forEach((d) => { fora += cont.get(d); cont.delete(d); });
    usados -= fora; dias = Array.from(cont.keys()); ini = Math.min.apply(null, dias);
    notas.push('Mostrando os últimos 12 meses dos dados; ' + fora + ' registro(s) mais antigo(s) ficaram de fora. Para outro período, filtre por ano.');
  }
  const ndias = fim - ini + 1;
  const dow0 = ((ini + 4) % 7 + 7) % 7; // 1970-01-01 foi quinta-feira
  const top = Array.from(cont.entries()).sort((a, b) => b[1] - a[1])[0], dt = new Date(top[0] * 86400000);
  const g = { tipo: 'calendario', titulo: 'Calendário de registros por dia (' + dc.nome + ')', dia0: ini, dias: ndias, inicioDow: dow0, contagem: Array.from(cont.entries()), notas, sub: usados + ' registros em ' + cont.size + ' dia(s)' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  g.descr = 'Dia com mais registros: ' + String(dt.getUTCDate()).padStart(2, '0') + '/' + String(dt.getUTCMonth() + 1).padStart(2, '0') + '/' + dt.getUTCFullYear() + ' (' + top[1] + ').';
  const diaTxt = (d) => { const x = new Date(d * 86400000); return String(x.getUTCDate()).padStart(2, '0') + '/' + String(x.getUTCMonth() + 1).padStart(2, '0') + '/' + x.getUTCFullYear(); };
  return gexFinal(ctx, g, usados, { csv: gexCsv([['Data', 'Registros']].concat(Array.from(cont.entries()).sort((a, b) => a[0] - b[0]).map((e) => [diaTxt(e[0]), e[1]]))), csvNome: 'calendario.csv' });
}
function gexSankey(ctx) {
  const cs = gexColsCat(ctx, 2); if (cs.length < 2) return gexMsg('O sankey liga duas colunas de categorias (exemplo: “sankey de bairro para etapa”).', ctx.tabela);
  const [ca, cb] = cs, idx = ctx.idx || ca.valores.map((_, i) => i), par = new Map(), ta = new Map(), tb = new Map(); let usados = 0;
  idx.forEach((i) => { const a = ca.valores[i], b = cb.valores[i]; if (a == null || b == null) return; usados++; const k = a + '\u0001' + b; par.set(k, (par.get(k) || 0) + 1); ta.set(a, (ta.get(a) || 0) + 1); tb.set(b, (tb.get(b) || 0) + 1); });
  if (!usados) return gexResp('Nenhum registro atende ao pedido.', null);
  let protS = null;
  if (ctx.min) {
    const k = ctx.min; let oc = 0;
    Array.from(ta.keys()).forEach((a) => { if (ta.get(a) < k) { ta.delete(a); oc++; } });
    Array.from(tb.keys()).forEach((b) => { if (tb.get(b) < k) { tb.delete(b); oc++; } });
    Array.from(par.keys()).forEach((kk) => { const ab = kk.split('\u0001'); if (!ta.has(ab[0]) || !tb.has(ab[1])) { par.delete(kk); return; } if (par.get(kk) < k) { par.delete(kk); oc++; } });
    usados = Array.from(par.values()).reduce((x, y) => x + y, 0);
    protS = { min: k, ocultos: oc, exibidos: usados };
    if (!usados) return gexResp('Todos os grupos têm menos de ' + k + ' casos; a proteção de privacidade não deixou mostrar nenhum.', null);
  }
  const esq = Array.from(ta.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8), dir = Array.from(tb.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8), ia = new Map(esq.map((e, i) => [e[0], i])), ib = new Map(dir.map((e, i) => [e[0], i])), fluxos = [];
  par.forEach((v, k) => { const [a, b] = k.split('\u0001'); if (ia.has(a) && ib.has(b)) fluxos.push({ i: ia.get(a), j: ib.get(b), v: v }); }); fluxos.sort((x, y) => x.i - y.i || x.j - y.j);
  const somaEsq = esq.map((_, i) => fluxos.filter((f) => f.i === i).reduce((a, b) => a + b.v, 0)), somaDir = dir.map((_, j) => fluxos.filter((f) => f.j === j).reduce((a, b) => a + b.v, 0));
  const g = { tipo: 'sankey', titulo: 'Fluxo de ' + ca.nome + ' para ' + cb.nome, nomeEsq: ca.nome, nomeDir: cb.nome, esq: esq.map((e, i) => ({ rot: e[0], v: Math.max(1, somaEsq[i]) })), dir: dir.map((e, j) => ({ rot: e[0], v: Math.max(1, somaDir[j]) })), fluxos: fluxos,
    notas: ((ta.size > 8 || tb.size > 8) ? ['Mostrei as 8 categorias mais frequentes de cada lado.'] : []).concat(protS && protS.ocultos ? ['Proteção de privacidade: ' + protS.ocultos + ' categoria(s) ou fluxo(s) com menos de ' + protS.min + ' casos ficaram de fora.'] : []), protegido: protS || undefined, sub: usados + ' registros' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  const mx = fluxos.slice().sort((a, b) => b.v - a.v)[0]; g.descr = 'Maior fluxo: ' + esq[mx.i][0] + ' → ' + dir[mx.j][0] + ' (' + mx.v + ').';
  return gexFinal(ctx, g, usados, { csv: gexCsv([[ca.nome, cb.nome, 'Registros']].concat(fluxos.map((f) => [esq[f.i][0], dir[f.j][0], f.v]))), csvNome: 'sankey.csv' });
}

export function graficoExtraSVG(g) { return gexDesenhar(g); }


// ------------------------------------------------------------------ estilo SPSS: dendrograma (Classificar > Conglomerados hierárquicos)
// Casos = linhas; distância = euclidiana ao quadrado sobre as colunas numéricas em escore Z (como se costuma fazer no SPSS quando as
// unidades diferem). Ligação padrão = "entre grupos" (média, UPGMA); também Ward, completa (vizinho mais distante) e simples (mais próximo).
// Atualização de distâncias pela fórmula de Lance-Williams. Escala do eixo: distância reescalada de 0 a 25, como a saída do SPSS.
const GEX_DEN_MAX = 60;
export function gexLigacao(D, n, metodo) {            // D: matriz n×n de distâncias² (modificada); devolve junções [{a, b, h, tam}] com ids ≥ n para grupos novos
  const ativo = new Array(n).fill(true), id = Array.from({ length: n }, (_, i) => i), tam = new Array(n).fill(1), out = [];
  for (let passo = 0; passo < n - 1; passo++) {
    let bi = -1, bj = -1, bd = Infinity;
    for (let i = 0; i < n; i++) { if (!ativo[i]) continue; for (let j = i + 1; j < n; j++) if (ativo[j] && D[i][j] < bd - 1e-12) { bd = D[i][j]; bi = i; bj = j; } }
    const ni = tam[bi], nj = tam[bj];
    out.push({ a: id[bi], b: id[bj], h: bd, tam: ni + nj });
    for (let k = 0; k < n; k++) {
      if (!ativo[k] || k === bi || k === bj) continue;
      const dik = D[bi][k], djk = D[bj][k], nk = tam[k]; let d;
      if (metodo === 'ward') d = ((ni + nk) * dik + (nj + nk) * djk - nk * bd) / (ni + nj + nk);
      else if (metodo === 'completa') d = Math.max(dik, djk);
      else if (metodo === 'simples') d = Math.min(dik, djk);
      else d = (ni * dik + nj * djk) / (ni + nj);
      D[bi][k] = D[k][bi] = d;
    }
    ativo[bj] = false; tam[bi] = ni + nj; id[bi] = n + passo;
  }
  return out;
}
function gexDendro(ctx) {
  const men = gexMenc(ctx).filter((x) => x.c.tipo === 'num' && x.c.nUnicos > 1 && !x.grupo).map((x) => x.c), notas = [];
  let cols = men.filter((c, i) => men.indexOf(c) === i).slice(0, 8);
  if (cols.length === 1) return gexMsg('O dendrograma precisa de ao menos duas colunas numéricas; você citou só ' + cols[0].nome + ' (exemplo: “dendrograma de ' + cols[0].nome + ' e outra coluna”).', ctx.tabela);
  if (cols.length < 2) { cols = gexUteis(ctx.tabela).filter((c) => c.tipo === 'num' && c.nUnicos > 2).slice(0, 6); if (cols.length >= 2) notas.push('Você não citou as colunas: usei ' + cols.map((c) => c.nome).join(', ') + '.'); }
  if (cols.length < 2) return gexMsg('O dendrograma precisa de ao menos duas colunas numéricas (exemplo: “dendrograma de idade, renda e nota”).', ctx.tabela);
  const n0 = ctx.n || '', metodo = /\bward\b/.test(n0) ? 'ward' : /\b(?:ligacao |metodo )?(?:completa|vizinho mais distante|complete)\b/.test(n0) ? 'completa' : /\b(?:ligacao |metodo )?(?:simples|vizinho mais proximo|single)\b/.test(n0) ? 'simples' : 'media';
  const nomeMet = { ward: 'método de Ward', completa: 'ligação completa (vizinho mais distante)', simples: 'ligação simples (vizinho mais próximo)', media: 'ligação média entre grupos' }[metodo];
  const padron = !/\bsem padroniz\w*\b|\bsem escore z\b|\bbrutos?\b/.test(n0);
  let idx = (ctx.idx || cols[0].valores.map((_, i) => i)).filter((i) => cols.every((c) => gexFin(c.valores[i])));
  if (idx.length < 4) return ctx.filtroTxt ? gexResp('Poucos registros atendem ao pedido (preciso de 4 ou mais). Filtro: ' + ctx.filtroTxt + '.', null) : gexMsg('Há poucos registros com todas essas colunas preenchidas (preciso de 4 ou mais).', ctx.tabela);
  if (ctx.min && idx.length < ctx.min) return gexMsg('Proteção de privacidade: menos de ' + ctx.min + ' registros para este gráfico.', ctx.tabela);
  const total = idx.length;
  if (total > GEX_DEN_MAX) { idx = gexAmostra(idx, GEX_DEN_MAX); notas.push('Com ' + total + ' casos o desenho ficaria ilegível: usei ' + GEX_DEN_MAX + ' (amostra regular).'); }
  const n = idx.length, X = idx.map((i) => cols.map((c) => c.valores[i]));
  const mu = cols.map((_, j) => gexMedia(X.map((r) => r[j]))), sd = cols.map((_, j) => gexDp(X.map((r) => r[j])));
  const constantes = cols.filter((_, j) => !(sd[j] > 0)); if (constantes.length) return gexMsg('A coluna ' + constantes[0].nome + ' não varia entre esses casos; tire-a do pedido.', ctx.tabela);
  const Z = X.map((r) => r.map((v, j) => (padron ? (v - mu[j]) / sd[j] : v)));
  const D = Z.map((a) => Z.map((b) => { let s = 0; for (let j = 0; j < a.length; j++) s += (a[j] - b[j]) * (a[j] - b[j]); return s; }));
  const jun = gexLigacao(D, n, metodo), hmax = jun[jun.length - 1].h;
  if (!(hmax > 0)) return gexMsg('Todos os casos são idênticos nessas colunas: não há o que agrupar.', ctx.tabela);
  const esc = (h) => h / hmax * 25;
  // ordem das folhas (percorre a árvore) e nós
  const filhos = (id) => (id < n ? null : jun[id - n]), ord = [];
  (function pos(id) { const f = filhos(id); if (!f) ord.push(id); else { pos(f.a); pos(f.b); } })(2 * n - 2);
  // corte em k grupos (opcional: “com 3 grupos”)
  const mk = /\b(?:com|em|de)\s+(\d{1,2})\s+(?:grupos|clusters|conglomerados|agrupamentos)\b/.exec(n0); let k = mk ? +mk[1] : 0;
  if (k && (k < 2 || k > Math.min(8, n - 1))) { notas.push('Pedi ' + k + ' grupos, mas aceito de 2 a ' + Math.min(8, n - 1) + '; desenhei sem cortar.'); k = 0; }
  let grupoDe = null;
  if (k) {
    const raizes = new Set([2 * n - 2]);
    for (let p = n - 2; p > n - 1 - k; p--) { const f = jun[p]; raizes.delete(n + p); raizes.add(f.a); raizes.add(f.b); }
    grupoDe = new Array(n).fill(0); let gi = 0;   // grupos numerados pela ordem em que aparecem no desenho
    const rot = Array.from(raizes), folhas = (id) => { const f = filhos(id); return f ? folhas(f.a).concat(folhas(f.b)) : [id]; };
    rot.sort((p, q) => ord.indexOf(folhas(p)[0]) - ord.indexOf(folhas(q)[0])).forEach((r) => { folhas(r).forEach((l) => { grupoDe[l] = gi; }); gi++; });
  }
  const nome = (id) => (id < n ? 'Caso ' + (idx[id] + 1) : 'Etapa ' + (id - n + 1));
  const g = { tipo: 'dendro', titulo: 'Dendrograma (' + nomeMet + ') de ' + n + ' casos', n: n, ord: ord, jun: jun.map((j) => ({ a: j.a, b: j.b, h: esc(j.h) })), rotulos: idx.map((i) => 'Caso ' + (i + 1)), grupoDe: grupoDe, k: k, notas: notas,
    sub: cols.map((c) => c.nome).join(', ') + ' · distância euclidiana² ' + (padron ? 'em escore Z' : 'sem padronizar') + ' · eixo reescalado de 0 a 25' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  const ult = jun[n - 2], pen = n > 2 ? jun[n - 3] : null;
  g.descr = 'Cada junção une dois casos ou grupos; quanto mais à direita a junção, mais diferentes eram os dois. Colunas: ' + cols.map((c) => c.nome).join(', ') + (padron ? ' (padronizadas em escore Z, para unidades diferentes pesarem igual)' : '') + '. ' +
    'A última junção ocorre em ' + gexFmt(ult.h, 2) + (pen ? ' e a anterior em ' + gexFmt(pen.h, 2) + ' (coeficientes; um salto grande antes de uma junção sugere parar ali)' : '') + '. ' +
    (k ? 'Cortei em ' + k + ' grupos, com cores diferentes (tamanhos: ' + Array.from({ length: k }, (_, q) => grupoDe.filter((v) => v === q).length).join(', ') + '). ' : 'Para cortar em grupos, peça “dendrograma de ... com 3 grupos”. ') +
    'É exploratório: o número de grupos é decisão sua, não um teste.';
  const linhas = [['Etapa', 'Grupo 1', 'Grupo 2', 'Coeficiente', 'Distância reescalada (0 a 25)', 'Tamanho do novo grupo']].concat(jun.map((j, i) => [i + 1, nome(j.a), nome(j.b), j.h, esc(j.h), j.tam]));
  if (k) { linhas.push([]); linhas.push(['Caso', 'Grupo (' + k + ')']); ord.forEach((l) => linhas.push([nome(l), grupoDe[l] + 1])); }
  return gexFinal(ctx, g, n, { csv: gexCsv(linhas), csvNome: 'dendrograma-' + gexNorm(cols.map((c) => c.nome).join('-')).replace(/[^a-z0-9]+/g, '-') + '.csv' });
}


// ------------------------------------------------------------------ estilo SPSS: gráfico de componentes (Component Plot) de uma análise de componentes principais
// Cargas = autovetor × √autovalor da matriz de correlação (as correlações entre cada variável e o componente), sem rotação.
// Sinal de cada componente fixado de modo que a maior carga (em módulo) fique positiva, só para o desenho não mudar entre execuções.
function gexCargas(ctx) {
  const men = gexMenc(ctx).filter((x) => x.c.tipo === 'num' && x.c.nUnicos > 1 && !x.grupo).map((x) => x.c), notas = [];
  let cols = men.filter((c, i) => men.indexOf(c) === i).slice(0, 12);
  if (cols.length === 1 || cols.length === 2) return gexMsg('O gráfico de componentes precisa de ao menos 3 colunas numéricas (exemplo: “gráfico de componentes de q1, q2, q3, q4”).', ctx.tabela);
  if (!cols.length) { cols = gexUteis(ctx.tabela).filter((c) => c.tipo === 'num' && c.nUnicos > 2).slice(0, 8); if (cols.length >= 3) notas.push('Você não citou as colunas: usei ' + cols.map((c) => c.nome).join(', ') + '.'); }
  if (cols.length < 3) return gexMsg('O gráfico de componentes precisa de ao menos 3 colunas numéricas (exemplo: “gráfico de componentes de q1, q2, q3, q4”).', ctx.tabela);
  const idx = (ctx.idx || cols[0].valores.map((_, i) => i)).filter((i) => cols.every((c) => gexFin(c.valores[i])));
  if (idx.length < cols.length + 2) return ctx.filtroTxt ? gexResp('Poucos registros atendem ao pedido. Filtro: ' + ctx.filtroTxt + '.', null) : gexMsg('Há poucas linhas completas para as ' + cols.length + ' colunas (preciso de pelo menos ' + (cols.length + 2) + ').', ctx.tabela);
  if (ctx.min && idx.length < ctx.min) return gexMsg('Proteção de privacidade: menos de ' + ctx.min + ' registros para este gráfico.', ctx.tabela);
  const R = psiMatrizCorr(cols.map((c) => idx.map((i) => c.valores[i])));
  if (R.some((r) => r.some((x) => !Number.isFinite(x)))) return gexMsg('Alguma coluna não varia, então não dá para calcular a correlação.', ctx.tabela);
  const eg = psiAutoSim(R), tot = gexSoma(eg.valores.map((v) => Math.max(0, v))) || 1, pc = [0, 1].map((k) => {
    const v = eg.vetores[k].slice(), lam = Math.max(0, eg.valores[k]); let m = 0; v.forEach((x, j) => { if (Math.abs(x) > Math.abs(v[m])) m = j; }); if (v[m] < 0) for (let j = 0; j < v.length; j++) v[j] = -v[j];
    return { lam: lam, pct: lam / tot * 100, carga: v.map((x) => x * Math.sqrt(lam)) };
  });
  const vars = cols.map((c, j) => ({ nome: c.nome, x: pc[0].carga[j], y: pc[1].carga[j] }));
  const g = { tipo: 'cargas', titulo: 'Gráfico de componentes: ' + cols.length + ' variáveis (CP1 × CP2)', vars: vars, pct: [pc[0].pct, pc[1].pct], lam: [pc[0].lam, pc[1].lam], n: idx.length, notas: notas, sub: idx.length + ' casos · matriz de correlação · sem rotação' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  const forte = vars.slice().sort((a, b) => Math.abs(b.x) - Math.abs(a.x)).slice(0, 3).map((v) => v.nome + ' (' + gexFmt(v.x, 2) + ')').join(', ');
  g.descr = 'CP1 explica ' + gexFmt(pc[0].pct, 1) + '% da variância (autovalor ' + gexFmt(pc[0].lam, 2) + ') e CP2 ' + gexFmt(pc[1].pct, 1) + '% (autovalor ' + gexFmt(pc[1].lam, 2) + '). Cada ponto é a correlação da variável com o componente: perto do círculo, bem representada nesse plano; variáveis próximas entre si andam juntas. Maiores cargas em CP1: ' + forte + '. O plano só mostra os dois primeiros componentes: para decidir quantos reter, veja o scree plot.';
  const linhas = [['Variável', 'Carga CP1', 'Carga CP2']].concat(vars.map((v) => [v.nome, v.x, v.y]), [[], ['Componente', 'Autovalor', '% da variância'], ['CP1', pc[0].lam, pc[0].pct], ['CP2', pc[1].lam, pc[1].pct]]);
  return gexFinal(ctx, g, idx.length, { csv: gexCsv(linhas), csvNome: 'componentes-cargas.csv' });
}


// ------------------------------------------------------------------ estilo SPSS: curva de sobrevivência de Kaplan-Meier (Análise > Sobrevivência) e teste log-rank
// 1ª coluna numérica citada = tempo até o evento ou até a perda de seguimento; 2ª = evento (1 = ocorreu, 0 = censura); coluna de categoria citada = grupos.
function gexInv(M) {                                   // inversa por Gauss-Jordan (matrizes pequenas); null se singular
  const k = M.length, A = M.map((l, i) => l.concat(Array.from({ length: k }, (_, j) => (i === j ? 1 : 0))));
  for (let c = 0; c < k; c++) {
    let p = c; for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-12) return null; [A[c], A[p]] = [A[p], A[c]];
    const d = A[c][c]; for (let j = 0; j < 2 * k; j++) A[c][j] /= d;
    for (let r = 0; r < k; r++) if (r !== c) { const f = A[r][c]; for (let j = 0; j < 2 * k; j++) A[r][j] -= f * A[c][j]; }
  }
  return A.map((l) => l.slice(k));
}
export function gexKM(casos) {                         // casos: [{t, e}] → passos, marcas de censura, mediana
  const ts = Array.from(new Set(casos.map((c) => c.t))).sort((a, b) => a - b); let S = 1; const passos = [[0, 1]], cens = [], tab = [];
  ts.forEach((t) => {
    const risco = casos.filter((c) => c.t >= t).length, d = casos.filter((c) => c.t === t && c.e === 1).length, ce = casos.filter((c) => c.t === t && c.e === 0).length;
    if (d) { S *= 1 - d / risco; passos.push([t, S]); }
    if (ce) cens.push([t, S]);
    tab.push([t, risco, d, ce, S]);
  });
  const m = passos.filter((p) => p[1] <= 0.5)[0];
  return { passos: passos, cens: cens, tab: tab, med: m ? m[0] : null };
}
export function gexLogRank(grupos) {                   // grupos: [[{t,e}]] → { chi, gl, p }
  const k = grupos.length, todos = [].concat.apply([], grupos.map((g, j) => g.map((c) => ({ t: c.t, e: c.e, j: j }))));
  const ts = Array.from(new Set(todos.filter((c) => c.e === 1).map((c) => c.t))).sort((a, b) => a - b), U = new Array(k).fill(0), V = Array.from({ length: k }, () => new Array(k).fill(0));
  ts.forEach((t) => {
    const nj = new Array(k).fill(0), dj = new Array(k).fill(0); todos.forEach((c) => { if (c.t >= t) nj[c.j]++; if (c.t === t && c.e === 1) dj[c.j]++; });
    const n = nj.reduce((a, b) => a + b, 0), d = dj.reduce((a, b) => a + b, 0);
    for (let j = 0; j < k; j++) { U[j] += dj[j] - d * nj[j] / n; if (n > 1) for (let l = 0; l < k; l++) V[j][l] += d * (n - d) / (n * n * (n - 1)) * nj[j] * ((j === l ? n : 0) - nj[l]); }
  });
  const u = U.slice(0, k - 1), Vi = gexInv(V.slice(0, k - 1).map((l) => l.slice(0, k - 1))); if (!Vi) return null;
  const chi = u.reduce((s, x, i) => s + x * u.reduce((a, y, j) => a + Vi[i][j] * y, 0), 0);
  return { chi: chi, gl: k - 1, p: psiChiSf(chi, k - 1) };
}
function gexSobrevida(ctx) {
  const men = gexMenc(ctx).filter((x) => x.c.tipo === 'num' && x.c.nUnicos > 1 && !x.grupo).map((x) => x.c), cols = men.filter((c, i) => men.indexOf(c) === i);
  const ehBin = (c) => c.valores.every((v) => v == null || v === 0 || v === 1), cEv = cols.filter(ehBin)[0], cT = cols.filter((c) => c !== cEv && !ehBin(c))[0] || cols.filter((c) => c !== cEv)[0];
  if (!cT || !cEv) return gexMsg('A curva de sobrevivência precisa de duas colunas numéricas: o tempo e o evento (1 = ocorreu, 0 = censura), mais, se quiser, uma categoria para comparar grupos (exemplo: “curva de sobrevivência de meses e desligou por sexo”).', ctx.tabela);
  const cG = gexGrupo(ctx), idx = ctx.idx || cT.valores.map((_, i) => i), kP = ctx.min || 0, mp = new Map(); let ign = 0;
  idx.forEach((i) => { const t = cT.valores[i], e = cEv.valores[i], k = cG ? cG.valores[i] : 'Todos'; if (!gexFin(t) || t < 0 || (e !== 0 && e !== 1) || k == null || k === '') { ign++; return; } if (!mp.has(k)) mp.set(k, []); mp.get(k).push({ t: t, e: e }); });
  let gr = Array.from(mp.entries()).map((x) => ({ nome: cG ? String(x[0]) : 'Todos', casos: x[1] })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')); const notas = [];
  if (gr.length > 6) { gr.sort((a, b) => b.casos.length - a.casos.length); gr = gr.slice(0, 6).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')); notas.push('Mostrei os 6 maiores grupos de ' + mp.size + '.'); }
  const peq = gr.filter((x) => x.casos.length < Math.max(2, kP)); if (kP && peq.length) notas.push('Proteção de privacidade: ' + peq.length + ' grupo(s) com menos de ' + kP + ' casos ficaram de fora.');
  gr = gr.filter((x) => x.casos.length >= Math.max(2, kP));
  if (!gr.length) return ctx.filtroTxt ? gexResp('Nenhum registro atende ao pedido. Filtro: ' + ctx.filtroTxt + '.', null) : gexMsg('Não há casos suficientes com tempo e evento preenchidos.', ctx.tabela);
  const usados = gr.reduce((a, x) => a + x.casos.length, 0); if (ign) notas.push(ign + ' registro(s) sem tempo, sem evento 0/1 ou sem grupo ficaram de fora.');
  const series = gr.map((x) => { const km = gexKM(x.casos); return { nome: x.nome, n: x.casos.length, ev: x.casos.filter((c) => c.e === 1).length, passos: km.passos, cens: km.cens, tab: km.tab, med: km.med }; });
  if (!series.some((x) => x.ev)) return gexMsg('Nenhum caso teve o evento (coluna ' + cEv.nome + ' = 1): não há queda para desenhar.', ctx.tabela);
  const lr = gr.length > 1 ? gexLogRank(gr.map((x) => x.casos)) : null, tmax = Math.max.apply(null, [].concat.apply([], gr.map((x) => x.casos.map((c) => c.t))));
  const g = { tipo: 'sobrevida', titulo: 'Curva de sobrevivência (Kaplan-Meier) de ' + cT.nome + (cG ? ' por ' + cG.nome : ''), series: series, tmax: tmax, xNome: cT.nome, lr: lr, notas: notas, sub: usados + ' casos · evento: ' + cEv.nome + ' = 1 · + = censura' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  g.descr = series.map((x) => (cG ? x.nome + ': ' : '') + x.ev + ' evento(s) em ' + x.n + ' casos; ' + (x.med == null ? 'mediana não alcançada (a curva não chegou a 50%)' : 'mediana de sobrevivência = ' + gexFmt(x.med, 2))).join('; ') + '. ' +
    (lr ? 'Teste log-rank: χ²(' + lr.gl + ') = ' + gexFmt(lr.chi, 3) + ', p = ' + gexFmt(lr.p, 4) + (lr.p < 0.05 ? ' (as curvas diferem)' : ' (sem diferença detectada; com poucos eventos o teste tem pouco poder)') + '. ' : '') +
    'A curva supõe que a censura não tem relação com o risco do evento.';
  const linhas = [[cG ? cG.nome : 'Grupo', 'Tempo', 'Em risco', 'Eventos', 'Censurados', 'Sobrevivência S(t)']];
  series.forEach((x) => x.tab.forEach((r) => linhas.push([x.nome].concat(r))));
  return gexFinal(ctx, g, usados, { csv: gexCsv(linhas), csvNome: 'sobrevivencia-' + gexNorm(cT.nome + '-' + cEv.nome).replace(/[^a-z0-9]+/g, '-') + '.csv' });
}


// ------------------------------------------------------------------ estilo SPSS: diagrama de caule e folhas (Explorar > Gráficos > Caule e folhas)
// Cada valor é truncado (não arredondado) na unidade da folha. Caule = parte à esquerda da folha; folha = 1 dígito. A unidade da folha nunca é menor que a
// precisão dos dados (inteiros não ganham folhas "0" falsas). Valores muito afastados (além de 3 amplitudes interquartis dos quartis) saem como "Extremos".
export function gexCauleDentro(xs) { const s = xs.slice().sort((a, b) => a - b), q1 = gexQuantil(s, 0.25), q3 = gexQuantil(s, 0.75), i = q3 - q1; return s.filter((v) => v >= q1 - 3 * i && v <= q3 + 3 * i); }
export function gexCaulePlano(xs, L) {                 // L = unidade da folha; devolve {linhas:[{freq, caule, folhas}], ext:{baixo:[], cima:[]}}
  const s = xs.slice().sort((a, b) => a - b), q1 = gexQuantil(s, 0.25), q3 = gexQuantil(s, 0.75), iqr = q3 - q1, lo = q1 - 3 * iqr, hi = q3 + 3 * iqr;
  const baixo = s.filter((v) => v < lo), cima = s.filter((v) => v > hi), dentro = s.filter((v) => v >= lo && v <= hi);
  const S = L * 10, mapa = new Map(), unid = (v) => { const a = Math.round(Math.abs(v) / L * 1e6) / 1e6; return Math.floor(a + 1e-9); };
  const rg = dentro.length ? dentro[dentro.length - 1] - dentro[0] : 0, divide = rg / S < 25;
  dentro.forEach((v) => {
    const u = unid(v), cau = Math.floor(u / 10), folha = u % 10, neg = v < 0, meia = divide && folha >= 5 ? 1 : 0, chave = (neg ? -1 : 1) * (cau * 2 + (neg ? 1 - meia : meia)) + (neg ? -0.5 : 0);
    const k = (neg ? 'n' : 'p') + cau + '|' + meia; if (!mapa.has(k)) mapa.set(k, { neg: neg, cau: cau, meia: meia, folhas: [], ord: neg ? -(cau * 2 + (1 - meia)) - 1 : cau * 2 + meia });
    mapa.get(k).folhas.push(folha); void chave;
  });
  const linhas = Array.from(mapa.values()).sort((a, b) => a.ord - b.ord).map((o) => ({ freq: o.folhas.length, caule: (o.neg ? '-' : '') + o.cau, folhas: o.folhas.sort((a, b) => a - b).join('') }));
  return { linhas: linhas, baixo: baixo, cima: cima, S: S };
}
function gexCaule(ctx) {
  const b = gexBaseDistrib(ctx, 'caule e folhas'); if (b.erro) return b.erro;
  const grupos = b.grupos.slice(0, 3), notas = (b.notas || []).slice(); if (b.grupos.length > 3) notas.push('Mostrei os 3 primeiros grupos de ' + b.grupos.length + '.');
  const todos = [].concat.apply([], grupos.map((k) => k.xs)), uteis = [].concat.apply([], grupos.map((k) => gexCauleDentro(k.xs))), R = Math.max.apply(null, uteis) - Math.min.apply(null, uteis);   // escala pelos valores sem os extremos
  if (!(R > 0)) return gexMsg('Todos os valores de ' + b.num.nome + ' são iguais: não há o que desenhar.', ctx.tabela);
  let r = 1; for (let e = 3; e >= -6 && r === 1; e--) { const u = Math.pow(10, e); if (todos.every((v) => Math.abs(v / u - Math.round(v / u)) < 1e-7)) { r = u; break; } }
  if (r === 1 && !todos.every((v) => Math.abs(v - Math.round(v)) < 1e-7)) r = 1e-6;
  const ideal = Math.pow(10, Math.floor(Math.log10(R / 6)) - 1), L = Math.max(ideal, r === 1e-6 ? ideal : r);   // folha: ideal pela amplitude, nunca mais fina que a precisão
  const paineis = grupos.map((k) => { const p = gexCaulePlano(k.xs, L); return { rot: k.rot, n: k.xs.length, linhas: p.linhas, baixo: p.baixo, cima: p.cima }; });
  const g = { tipo: 'caule', titulo: 'Caule e folhas de ' + b.num.nome + (b.cat ? ' por ' + b.cat.nome : ''), paineis: paineis, L: L, nome: b.num.nome, notas: notas, sub: b.usados + ' observações · cada folha = ' + gexFmt(L, 6) + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  const ext = paineis.reduce((a, p) => a + p.baixo.length + p.cima.length, 0);
  g.descr = 'Cada linha é um caule (' + gexFmt(L * 10, 6) + ' de intervalo; os caules se repetem em duas linhas, folhas 0–4 e 5–9, quando há poucos) e cada dígito é um caso, truncado na unidade ' + gexFmt(L, 6) + '. O comprimento das linhas mostra a forma da distribuição, como um histograma deitado que não perde os valores.' + (ext ? ' ' + ext + ' valor(es) extremo(s) (além de 3 amplitudes interquartis) listado(s) à parte.' : '');
  const linhas = [['Grupo', 'Frequência', 'Caule', 'Folhas']];
  paineis.forEach((p) => { if (p.baixo.length) linhas.push([p.rot, p.baixo.length, 'Extremos (baixo)', p.baixo.join(' ')]); p.linhas.forEach((l) => linhas.push([p.rot, l.freq, l.caule, l.folhas])); if (p.cima.length) linhas.push([p.rot, p.cima.length, 'Extremos (cima)', p.cima.join(' ')]); });
  return gexFinal(ctx, g, b.usados, { csv: gexCsv(linhas), csvNome: 'caule-folhas-' + gexNorm(b.num.nome).replace(/[^a-z0-9]+/g, '-') + '.csv' });
}


// ------------------------------------------------------------------ estilo SPSS: casos influentes da regressão (distância de Cook e alavancagem)
// Regressão linear simples (1ª coluna = dependente, 2ª = preditora), como nos resíduos. h = 1/n + (x−x̄)²/Sxx; D de Cook = e²·h / (p·QME·(1−h)²), p = 2.
// Referências usuais (não são testes): Cook > 4/n e alavancagem > 2p/n = 4/n.
function gexCook(ctx) {
  const nums = gexMenc(ctx).filter((x) => x.c.tipo === 'num' && x.c.nUnicos > 1 && !x.grupo).map((x) => x.c).slice(0, 2);
  if (nums.length < 2) return gexMsg('Para os casos influentes preciso de duas colunas numéricas: a dependente e a preditora (exemplo: “distância de Cook da regressão de nota em horas”).', ctx.tabela);
  const cy = nums[0], cx = nums[1], idx = ctx.idx || cx.valores.map((_, i) => i), pts = [];
  idx.forEach((i) => { const x = cx.valores[i], y = cy.valores[i]; if (gexFin(x) && gexFin(y)) pts.push({ x: x, y: y, caso: i + 1 }); });
  const n = pts.length; if (n < 6) return ctx.filtroTxt ? gexResp('Nenhum registro atende ao pedido. Filtro: ' + ctx.filtroTxt + '.', null) : gexMsg('Há poucos registros com ' + cy.nome + ' e ' + cx.nome + ' preenchidos (preciso de 6 ou mais).', ctx.tabela);
  if (ctx.min && n < ctx.min) return gexMsg('Proteção de privacidade: menos de ' + ctx.min + ' registros para este gráfico.', ctx.tabela);
  const r = gexRegressao(pts); if (!r) return gexMsg('Não deu para ajustar a reta: ' + cx.nome + ' ou ' + cy.nome + ' quase não varia.', ctx.tabela);
  const mx = gexMedia(pts.map((p) => p.x)), sxx = gexSoma(pts.map((p) => (p.x - mx) * (p.x - mx))), res = pts.map((p) => p.y - (r.a + r.b * p.x)), qme = gexSoma(res.map((e) => e * e)) / (n - 2);
  if (!(qme > 0)) return gexMsg('O ajuste é perfeito: não há resíduos para medir influência.', ctx.tabela);
  const caso = pts.map((p, i) => { const h = 1 / n + (p.x - mx) * (p.x - mx) / sxx; return { caso: p.caso, x: p.x, y: p.y, h: h, e: res[i], d: res[i] * res[i] * h / (2 * qme * (1 - h) * (1 - h)) }; });
  const lc = 4 / n, lh = 4 / n, infl = caso.filter((c) => c.d > lc), alav = caso.filter((c) => c.h > lh);
  const top = caso.slice().sort((a, b) => b.d - a.d).slice(0, 5);
  const g = { tipo: 'cook', titulo: 'Casos influentes: distância de Cook da regressão de ' + cy.nome + ' em ' + cx.nome, pts: caso.map((c) => ({ caso: c.caso, d: c.d, h: c.h })), lim: lc, top: top.map((c) => c.caso), n: n, notas: [], sub: n + ' casos · linha = 4/n = ' + gexFmt(lc, 3) + ' · ' + infl.length + ' acima' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  g.descr = 'Mede o quanto a reta mudaria se cada caso saísse. ' + (infl.length ? infl.length + ' caso(s) passam da referência 4/n; os maiores: ' + top.filter((c) => c.d > lc).map((c) => 'Caso ' + c.caso + ' (D = ' + gexFmt(c.d, 3) + ')').join(', ') + '.' : 'Nenhum caso passa da referência 4/n (maior D = ' + gexFmt(top[0].d, 3) + ', Caso ' + top[0].caso + ').') +
    ' Alavancagem acima de 4/n (valor de ' + cx.nome + ' distante do centro): ' + alav.length + ' caso(s). As referências são regras práticas, não testes; um caso influente merece conferência do registro antes de qualquer decisão, não exclusão automática.';
  return gexFinal(ctx, g, n, { csv: gexCsv([['Caso (linha)', cx.nome, cy.nome, 'Alavancagem', 'Resíduo', 'Distância de Cook', 'Acima de 4/n (Cook)']].concat(caso.map((c) => [c.caso, c.x, c.y, c.h, c.e, c.d, c.d > lc ? 'sim' : 'não']))), csvNome: 'casos-influentes-' + gexNorm(cy.nome + '-' + cx.nome).replace(/[^a-z0-9]+/g, '-') + '.csv' });
}

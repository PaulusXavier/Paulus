// Gráficos novos de tabelas (Likert divergente, antes/depois, haltere, média com IC 95%, curva ROC, bala, tiras, histograma com curva
// normal, scree plot, coordenadas paralelas, mosaico, pequenos múltiplos, Bland-Altman e barras + linha), feitos inteiramente no
// aparelho: sem IA, sem rede, sem armazenamento. FONTE ÚNICA: navegador (via build) e testes. Nomes com prefixo "gnv"/"GNV".
//
//   graficoNovosEhPedido(texto)                 -> true se o texto pede um dos tipos deste módulo
//   graficoNovosResponder(texto, tabelaCsv)     -> { tipo:'grafico', texto, svg, grafico, csv? } ou null (deixa para os outros gráficos)
//   graficoNovosSVG(g)                          -> desenha o gráfico montado (g = resposta.grafico)
//   graficoSemTitulo(texto)                     -> o pedido sem o trecho com título "..." (vale para qualquer tipo de gráfico)
//   graficoTituloPersonalizado(texto, resposta) -> a resposta de qualquer gráfico com o título pedido (SVG, texto e g.titulo)
//
// Reaproveita a leitura de pedidos do agrupamento (tabela-agrupar.mjs): colunas, filtros ("onde idade >= 60"), datas ("por mês"),
// faixas e top N valem aqui também. Colunas que identificam pessoas já saem da tabela na leitura e nunca viram eixo nem grupo.
import { psiLerTabela, psiNorm, psiMencoes, psiRanks } from './psicometria.mjs';
import { agruparDados, agruparIndices } from './tabela-agrupar.mjs';
import { gnvDesenhar } from './grafico-novos-svg.mjs';
import { gexXml, gexFin, gexFmt, gexCorta } from './grafico-extra-svg.mjs';

const gnvNorm = (s) => psiNorm(String(s == null ? '' : s)).replace(/\s+/g, ' ');
const gnvSoma = (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; };
const gnvMedia = (a) => gnvSoma(a) / a.length;
const gnvDp = (a) => { if (a.length < 2) return 0; const m = gnvMedia(a); return Math.sqrt(gnvSoma(a.map((x) => (x - m) * (x - m))) / (a.length - 1)); };
const gnvOrd = (a) => a.slice().sort((x, y) => x - y);
const gnvMediana = (a) => { const s = gnvOrd(a), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const GNV_AVISO = 'A base não saiu deste aparelho e não consumiu cota de IA.';
const GNV_MAX_GRUPOS = 8, GNV_MAX_PONTOS = 150;

// ------------------------------------------------------------------ estatística de apoio (exportada para os testes)

const GNV_T95 = [12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.160, 2.145, 2.131, 2.120, 2.110, 2.101, 2.093, 2.086, 2.080, 2.074, 2.069, 2.064, 2.060, 2.056, 2.052, 2.048, 2.045, 2.042];
// valor crítico t bilateral de 95% (tabela até 30 gl; depois interpola em 1/gl entre 40, 60, 120 e infinito)
export function gnvTcrit(gl) {
  if (!(gl >= 1)) return NaN; if (gl <= 30) return GNV_T95[Math.round(gl) - 1];
  const nos = [[30, 2.042], [40, 2.021], [60, 2.000], [120, 1.980], [Infinity, 1.960]];
  for (let i = 1; i < nos.length; i++) if (gl <= nos[i][0]) { const a = nos[i - 1], b = nos[i], u = (1 / gl - 1 / a[0]) / ((b[0] === Infinity ? 0 : 1 / b[0]) - 1 / a[0]); return a[1] + (b[1] - a[1]) * u; }
  return 1.96;
}
// média, desvio padrão, erro padrão e limites do IC 95% (t de Student)
export function gnvResumo(xs) {
  const n = xs.length, m = gnvMedia(xs), sd = gnvDp(xs), se = n > 1 ? sd / Math.sqrt(n) : NaN, h = n > 1 ? gnvTcrit(n - 1) * se : NaN;
  return { n: n, m: m, sd: sd, se: se, lo: m - h, hi: m + h };
}
// assimetria (g1) e curtose em excesso (g2), pelos momentos da amostra
export function gnvMomentos(xs) {
  const n = xs.length, m = gnvMedia(xs); let m2 = 0, m3 = 0, m4 = 0; xs.forEach((x) => { const d = x - m; m2 += d * d; m3 += d * d * d; m4 += d * d * d * d; });
  m2 /= n; m3 /= n; m4 /= n; return { media: m, dp: gnvDp(xs), assim: m3 / Math.pow(m2, 1.5), curt: m4 / (m2 * m2) - 3 };
}
// curva ROC pelos cortes observados; AUC pela soma de postos (igual ao método dos pares, com empate = 1/2). ys: 1 = positivo, 0 = negativo
export function gnvRocPontos(scores, ys) {
  const n = scores.length; let np = 0; for (let i = 0; i < n; i++) np += ys[i] ? 1 : 0; const nn = n - np;
  const rk = psiRanks(scores); let sr = 0; for (let i = 0; i < n; i++) if (ys[i]) sr += rk[i];
  const auc = (sr - np * (np + 1) / 2) / (np * nn), ord = scores.map((s, i) => i).sort((a, b) => scores[b] - scores[a]), pts = [[0, 0]], cortes = [];
  let tp = 0, fp = 0, i = 0;
  while (i < n) { let j = i; const s = scores[ord[i]]; while (j < n && scores[ord[j]] === s) { if (ys[ord[j]]) tp++; else fp++; j++; } pts.push([fp / nn, tp / np]); cortes.push({ valor: s, sens: tp / np, esp: 1 - fp / nn }); i = j; }
  return { pts: pts, cortes: cortes, auc: auc, np: np, nn: nn };
}
// erro padrão da AUC (Hanley e McNeil, 1982)
export function gnvAucEp(auc, np, nn) {
  const q1 = auc / (2 - auc), q2 = 2 * auc * auc / (1 + auc);
  return Math.sqrt(Math.max(0, (auc * (1 - auc) + (np - 1) * (q1 - auc * auc) + (nn - 1) * (q2 - auc * auc)) / (np * nn)));
}

// ------------------------------------------------------------------ detecção

const GNV_TIPOS = [
  ['bland', /\bbland ?-? ?altman\b|\bgrafico de diferencas\b/],
  ['likert', /\blikert\b/],
  ['haltere', /\bhaltere\b|\bdumbbell\b/],
  ['roc', /\bcurva roc\b|\broc curve\b/],
  ['bala', /\bgrafico de bala\b|\bbullet( chart| graph)?\b/],
  ['tiras', /\bstrip ?-?plot\b|\bgrafico de tiras\b|\bjitter\b|\bdot ?plot\b/],
  ['scree', /\bscree ?-?plot\b|\bgrafico de sedimentacao\b/],
  ['paralelas', /\bcoordenadas paralelas\b|\bparallel coordinates\b/],
  ['mosaico', /\bmosaico\b|\bmosaic ?plot\b/],
  ['multiplos', /\bpequenos multiplos\b|\bsmall multiples\b|\bpaineis (?:de|por)\b/],
  ['combo', /\b(?:barras?|colunas?) e linhas?\b|\bgrafico combinado\b|\bduplo eixo\b|\bdois eixos\b/],
  ['slope', /\bslope ?(?:chart|graph)?\b|\bgrafico de inclinacao\b/],
  ['ic', /\bbarras? de erro\b|\berror ?bars?\b/]
];
function gnvTipo(n) {
  for (let i = 0; i < GNV_TIPOS.length; i++) if (GNV_TIPOS[i][1].test(n)) return GNV_TIPOS[i][0];
  // frases que também podem ser pedido de análise em texto só viram gráfico com palavra de gráfico
  const quer = /\b(?:graficos?|plots?|figura|desenh\w+|barras|pontos|linhas)\b/.test(n);
  if (/\broc\b/.test(n) && /\bgraficos?\b/.test(n)) return 'roc';
  if (quer && /\b(?:antes e depois|pre e pos|pre-pos)\b/.test(n)) return 'slope';
  if (quer && (/\bic ?-?95\b|\bintervalos? de confianca\b|\bmedias? (?:com|e) (?:ic|intervalo|erro padrao|desvio padrao)\b/.test(n))) return 'ic';
  if (/\bhistogramas?\b/.test(n) && /\bcurva normal\b|\bcom (?:a )?normal\b|\bsobre ?posta\b|\bdistribuicao normal\b|\bajuste normal\b/.test(n)) return 'histnormal';
  return null;
}
export function graficoNovosEhPedido(texto) { return !!gnvTipo(gnvNorm(texto)); }

// pedido sem as palavras que dizem o tipo de gráfico, para o agrupamento só ver colunas, funções, filtros e metas
function gnvLimpar(texto) {
  return String(texto == null ? '' : texto)
    .replace(/\bmeta\b\s*(?:de|=|:|em)?\s*-?\d+(?:[.,]\d+)?/gi, ' ')
    .replace(/\b(?:gr[aá]ficos?|plots?)\s+(?:de|do|da)\s+/gi, ' ')
    .replace(/\b(?:bullet(?: chart| graph)?|bala|combinado|haltere|dumbbell|strip ?-?plot|jitter|likert|bland ?-? ?altman|pequenos m[uú]ltiplos|small multiples|mosaico|mosaic ?plot|scree ?-?plot|coordenadas paralelas|curva roc)\b/gi, ' ')
    .replace(/\b(?:barras?|colunas?) e linhas?\b/gi, ' ')
    .replace(/\s+/g, ' ').trim();
}

// ------------------------------------------------------------------ título personalizado (vale para qualquer gráfico)

const GNV_RE_TITULO = /\s*,?\s*(?:(?:com|e)\s+)?t[ií]tulo\s*[:=]?\s*[“"«]([^”"»]{1,120})[”"»]/i;
export function graficoSemTitulo(texto) { return String(texto == null ? '' : texto).replace(GNV_RE_TITULO, '').replace(/\s+/g, ' ').trim(); }
export function graficoTituloPersonalizado(texto, r) {
  const m = GNV_RE_TITULO.exec(String(texto == null ? '' : texto)); if (!m || !r || !r.svg || !r.grafico) return r;
  const novo = m[1].trim(), velho = r.grafico.titulo; if (!novo) return r;
  const svg = r.svg.replace(/(<title id="titulo">)[^<]*(<\/title>)/, (_, a, b) => a + gexXml(novo) + b).replace(/(<text class="title"[^>]*>)[^<]*(<\/text>)/, (_, a, b) => a + gexXml(gexCorta(novo, 82)) + b);
  const txt = velho && String(r.texto).indexOf(velho) >= 0 ? String(r.texto).split(velho).join(novo) : r.texto;
  return Object.assign({}, r, { svg: svg, texto: txt, grafico: Object.assign({}, r.grafico, { titulo: novo }) });
}

// ------------------------------------------------------------------ resposta

export function graficoNovosSVG(g) { return gnvDesenhar(g); }
function gnvResp(texto, g, extra) {
  return Object.assign({
    tipo: 'grafico', analise: g ? g.tipo : 'grafico', texto: texto, sensivel: true, fontes: [],
    avisos: ['A tabela foi processada neste aparelho; não foi enviada à IA nem à rede.'], pergunta: '', docs: []
  }, g ? { svg: graficoNovosSVG(g), grafico: g } : {}, extra || {});
}
function gnvFinal(ctx, g, usados, extra) {
  if (!g.titulo) g.titulo = 'Gráfico';
  const aviso = [].concat(g.notas || [], ctx.usaAd && ctx.esp && ctx.esp.avisos ? ctx.esp.avisos : []).filter(Boolean), total = ctx.total;
  const texto = 'Criei localmente o gráfico “' + g.titulo + '”. ' + (g.descr || '') + '\n\n' + (ctx.filtroTxt ? 'Filtro: ' + ctx.filtroTxt + '. ' : '') +
    usados + ' de ' + total + ' registros usados' + (usados < total ? ' (o resto ficou de fora por filtro ou por valor ausente)' : '') + '.' + (aviso.length ? ' ' + aviso.join(' ') : '') + '\n\n' + GNV_AVISO;
  const r = gnvResp(texto, g, extra || {});
  if (!r.svg) return gnvResp('Não consegui desenhar esse gráfico com os dados da tabela.', null);
  return r;
}
function gnvMsg(texto, tabela) { return gnvResp(texto + gnvExemplos(tabela), null); }
function gnvExemplos(tabela) {
  const cols = gnvUteis(tabela), cats = cols.filter((c) => c.tipo === 'cat'), nums = cols.filter((c) => c.tipo === 'num'), ex = [];
  if (nums.length > 1) ex.push('“antes e depois de ' + nums[0].nome + ' e ' + nums[1].nome + '”');
  if (nums[0]) ex.push('“média com IC 95% de ' + nums[0].nome + (cats[0] ? ' por ' + cats[0].nome : '') + '”');
  if (nums[0] && cats[0]) ex.push('“strip plot de ' + nums[0].nome + ' por ' + cats[0].nome + '”');
  return ex.length ? '\n\nExemplos: ' + ex.join(', ') + '.' : '';
}
const gnvNum = (v) => String(Math.round(v * 100) / 100).replace('.', ',');
const gnvCsv = (linhas) => linhas.map((l) => l.map((c) => { const t = typeof c === 'number' ? gnvNum(c) : String(c == null ? '' : c); return /[;"\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; }).join(';')).join('\r\n') + '\r\n';
const gnvArq = (s) => gnvNorm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'grafico';

// ------------------------------------------------------------------ apoio à tabela

const gnvUteis = (tabela) => tabela.colunas.filter((c) => !c.pii && !c.id);
const gnvEhData = (c) => { if (c.tipo !== 'cat') return false; const v = c.valores.filter((x) => x != null); return v.length > 0 && v.filter((s) => /^\d{1,2}\/\d{1,2}\/\d{4}$|^\d{4}-\d{2}-\d{2}/.test(String(s).trim())).length >= v.length * 0.7; };
const gnvInteira = (c) => c.valores.every((v) => !Number.isFinite(v) || Number.isInteger(v));
const gnvEhGrupo = (c) => (c.tipo === 'cat' && c.nUnicos >= 2 && c.nUnicos <= 40 && !gnvEhData(c)) || (c.tipo === 'num' && c.nUnicos >= 2 && c.nUnicos <= 8 && gnvInteira(c));
function gnvMenc(ctx) { return psiMencoes(ctx.n, { colunas: gnvUteis(ctx.tabela) }); }
function gnvNumsMenc(ctx) { return gnvMenc(ctx).filter((x) => x.c.tipo === 'num' && x.c.nUnicos > 1 && !x.grupo).map((x) => x.c); }
function gnvGrupo(ctx, exceto) {
  const ex = exceto || [], c = gnvMenc(ctx).filter((x) => ex.indexOf(x.c) < 0 && gnvEhGrupo(x.c));
  const a = c.filter((x) => x.grupo)[0] || c.filter((x) => x.c.tipo === 'cat')[0];
  return a ? a.c : null;
}
const gnvIdx = (ctx, c) => ctx.idx || c.valores.map((_, i) => i);
const gnvRot = (v) => String(v);
const gnvCmpRot = (a, b) => { const x = parseFloat(a), y = parseFloat(b); return isFinite(x) && isFinite(y) && String(x) === a && String(y) === b ? x - y : a.localeCompare(b, 'pt-BR'); };
const gnvVazio = (ctx) => (ctx.filtroTxt ? gnvResp('Nenhum registro com os valores necessários atende ao pedido. Filtro: ' + ctx.filtroTxt + '.', null) : null);
// valores de uma coluna numérica por grupo de uma coluna de categorias: { grupos: [{ rot, xs }], usados, notas }
function gnvGruposNum(ctx, num, cat, minN) {
  const idx = gnvIdx(ctx, num), mp = new Map(), notas = []; let usados = 0;
  idx.forEach((i) => { const v = num.valores[i], k = cat ? cat.valores[i] : num.nome; if (!gexFin(v) || k == null) return; usados++; const r = gnvRot(k); if (!mp.has(r)) mp.set(r, []); mp.get(r).push(v); });
  let grupos = Array.from(mp.entries()).map((e) => ({ rot: e[0], xs: e[1] }));
  if (grupos.length > GNV_MAX_GRUPOS) { grupos.sort((a, b) => b.xs.length - a.xs.length); grupos = grupos.slice(0, GNV_MAX_GRUPOS); notas.push('Mostrei os ' + GNV_MAX_GRUPOS + ' maiores grupos de ' + mp.size + '.'); }
  grupos.sort((a, b) => gnvCmpRot(a.rot, b.rot));
  return { grupos: grupos.filter((g) => g.xs.length >= (minN || 1)), usados: usados, notas: notas };
}
const gnvAmostra = (v, max) => { if (v.length <= max) return v; const o = [], p = v.length / max; for (let i = 0; i < max; i++) o.push(v[Math.floor(i * p)]); return o; };
const gnvUm = (ctx) => { const ad = ctx.ad; if (!ad || ad.semColunas || ad.erro || !ad.r || ad.r.vazio) return null; const d = ad.r.dados; return d && d.kind === '1d' && d.series && d.series.length ? d : null; };
const gnvNomeCab = (ctx) => String((ctx.ad && ctx.ad.r && ctx.ad.r.cab && ctx.ad.r.cab[0]) || '').replace(/ \(.*$/, '');
const gnvUsadosAd = (ctx) => (ctx.ad && ctx.ad.r ? ctx.ad.r.usados : ctx.total);
function gnvPedeAgrupar(ctx, rot, ex) {
  if (ctx.ad && ctx.ad.r && ctx.ad.r.vazio) return gnvResp('Nenhum registro atende ao pedido.' + (ctx.filtroTxt ? ' Filtro: ' + ctx.filtroTxt + '.' : ''), null);
  return gnvResp('Diga como agrupar o ' + rot + ' (exemplo: “' + ex + '”).', null);
}

export function graficoNovosResponder(texto, conteudoTabela) {
  const n = gnvNorm(texto), tipo = gnvTipo(n);
  if (!tipo || !conteudoTabela || !String(conteudoTabela).trim()) return null;
  const fun = gnvFun(tipo); if (!fun) return null;
  const tabela = psiLerTabela(String(conteudoTabela), { leve: true }); if (!tabela) return null;
  const limpo = gnvLimpar(texto); let ad = null; try { ad = agruparDados(limpo, tabela); } catch (e) { ad = null; }
  const usaAd = GNV_USA_AD.indexOf(tipo) >= 0;
  if (ad && ad.erro && (usaAd || /\bonde\b/.test(n))) return gnvResp(ad.erro, null);
  const esp = ad && !ad.erro ? ad.esp : null, filtroTxt = esp && esp.filtros.length ? esp.filtros.map((x) => x.texto).join(' e ') : '';
  const idx = esp ? agruparIndices(esp, tabela.n) : null;
  const ctx = { tabela: tabela, n: n, texto: texto, limpo: limpo, tipo: tipo, ad: ad && !ad.erro ? ad : null, esp: esp, filtroTxt: filtroTxt, idx: idx, total: tabela.n, usaAd: usaAd };
  if (idx && !idx.length) return gnvResp('Nenhum registro atende ao pedido. Filtro: ' + filtroTxt + '.', null);
  try { return fun(ctx); } catch (e) { return gnvMsg('Não consegui montar esse gráfico com os dados da tabela.', tabela); }
}
const GNV_USA_AD = ['bala', 'combo', 'mosaico', 'multiplos'];
function gnvFun(tipo) {
  return { likert: gnvLikert, slope: gnvAntesDepois, haltere: gnvAntesDepois, ic: gnvIc, roc: gnvRoc, bala: gnvBala, tiras: gnvTiras }[tipo] || null;
}

// ------------------------------------------------------------------ Likert divergente

function gnvEsc(nome, niveis) {
  const mapa = new Map(); niveis.forEach((nv, i) => { mapa.set(gnvNorm(nv[0]), i); nv.slice(1).forEach((s) => mapa.set(gnvNorm(s), i)); });
  return { nome: nome, niveis: niveis.map((nv) => nv[0]), mapa: mapa };
}
const GNV_ESCALAS = [
  gnvEsc('concordância', [['Discordo totalmente', 'discordo plenamente', 'discordo fortemente'], ['Discordo', 'discordo parcialmente'], ['Neutro', 'nem concordo nem discordo', 'indiferente', 'indeciso'], ['Concordo', 'concordo parcialmente'], ['Concordo totalmente', 'concordo plenamente', 'concordo fortemente']]),
  gnvEsc('frequência', [['Nunca', 'jamais'], ['Raramente', 'quase nunca', 'poucas vezes'], ['Às vezes', 'algumas vezes', 'de vez em quando', 'ocasionalmente'], ['Frequentemente', 'muitas vezes', 'com frequencia', 'quase sempre'], ['Sempre']]),
  gnvEsc('satisfação', [['Muito insatisfeito'], ['Insatisfeito'], ['Neutro', 'nem satisfeito nem insatisfeito', 'indiferente'], ['Satisfeito'], ['Muito satisfeito']]),
  gnvEsc('qualidade', [['Péssimo', 'muito ruim'], ['Ruim'], ['Regular', 'razoavel'], ['Bom'], ['Ótimo', 'excelente', 'muito bom']]),
  gnvEsc('intensidade', [['Nada', 'nenhum'], ['Pouco', 'um pouco', 'pouca'], ['Moderado', 'mais ou menos', 'medio'], ['Muito'], ['Extremamente', 'muitissimo', 'totalmente']])
];
function gnvEscalaDe(c) {
  if (c.tipo !== 'cat') return null; const vs = Array.from(new Set(c.valores.filter((v) => v != null).map(gnvNorm))); if (vs.length < 2) return null;
  for (let i = 0; i < GNV_ESCALAS.length; i++) if (vs.every((v) => GNV_ESCALAS[i].mapa.has(v))) return GNV_ESCALAS[i];
  return null;
}
function gnvLikert(ctx) {
  const uteis = gnvUteis(ctx.tabela), m = gnvMenc(ctx).filter((x) => !x.grupo).map((x) => x.c), cat = gnvGrupo(ctx, m);
  const ehNum = (c) => c.tipo === 'num' && c.nUnicos >= 2 && c.nUnicos <= 11 && gnvInteira(c);
  let nums = m.filter(ehNum), txt = [];
  if (!nums.length) { txt = m.filter((c) => gnvEscalaDe(c)); if (!txt.length) { nums = uteis.filter(ehNum); if (!nums.length) txt = uteis.filter((c) => gnvEscalaDe(c)); } }
  if (!nums.length && !txt.length) return gnvMsg('O Likert precisa de colunas de respostas em escala: números inteiros (exemplo: de 1 a 5) ou texto como “discordo … concordo totalmente”, “nunca … sempre”. Cite as colunas (exemplo: “likert de q1 a q4”).', ctx.tabela);
  let itens = nums.length ? nums : txt, niveis, nivel; const notas = [];
  if (nums.length) {
    let lo = Infinity, hi = -Infinity; nums.forEach((c) => c.valores.forEach((v) => { if (Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } }));
    if (hi - lo < 1 || hi - lo > 10) return gnvMsg('Os valores dessas colunas não parecem uma escala de resposta (de 2 a 11 níveis inteiros).', ctx.tabela);
    niveis = []; for (let v = lo; v <= hi; v++) niveis.push(String(v)); nivel = (v) => { const k = Math.round(v) - lo; return Number.isFinite(v) && k >= 0 && k < niveis.length ? k : -1; };
    notas.push('Níveis numéricos de ' + lo + ' (menor) a ' + hi + ' (maior); se algum item for escrito de forma negativa, inverta antes de comparar.');
  } else {
    const e = gnvEscalaDe(txt[0]); itens = txt.filter((c) => gnvEscalaDe(c) === e); niveis = e.niveis.slice(); nivel = (v) => (v == null ? -1 : (e.mapa.has(gnvNorm(v)) ? e.mapa.get(gnvNorm(v)) : -1));
    notas.push('Escala de ' + e.nome + ': ' + niveis.join(' < ') + '.');
  }
  itens = itens.slice(0, 20); const k = niveis.length, nNeg = Math.floor(k / 2), temNeu = k % 2 === 1;
  let linhas = itens.map((c) => ({ nome: c.nome, col: c, idx: gnvIdx(ctx, c) }));
  if (itens.length === 1 && cat) { // um item só, aberto por grupo
    const mp = new Map(); gnvIdx(ctx, itens[0]).forEach((i) => { const g = cat.valores[i]; if (g == null) return; const r = gnvRot(g); if (!mp.has(r)) mp.set(r, []); mp.get(r).push(i); });
    linhas = Array.from(mp.entries()).sort((a, b) => b[1].length - a[1].length).slice(0, GNV_MAX_GRUPOS).sort((a, b) => gnvCmpRot(a[0], b[0])).map((e) => ({ nome: e[0], col: itens[0], idx: e[1] }));
  }
  let usados = 0; const res = [];
  linhas.forEach((l) => {
    const cont = new Array(k).fill(0); let nn = 0;
    l.idx.forEach((i) => { const q = nivel(l.col.valores[i]); if (q >= 0) { cont[q]++; nn++; } });
    if (!nn) return; usados = Math.max(usados, nn);
    const pct = cont.map((x) => x / nn * 100); let neg = 0, pos = 0; for (let j = 0; j < nNeg; j++) neg += pct[j]; for (let j = k - nNeg; j < k; j++) pos += pct[j];
    res.push({ nome: l.nome, n: nn, cont: cont, pct: pct, neg: neg, pos: pos, neu: temNeu ? pct[(k - 1) / 2] : 0 });
  });
  if (!res.length) return gnvVazio(ctx) || gnvMsg('Não há respostas válidas nessas colunas.', ctx.tabela);
  const g = { tipo: 'likert', titulo: 'Likert: ' + (itens.length === 1 && cat ? itens[0].nome + ' por ' + cat.nome : itens.map((c) => c.nome).join(', ')), niveis: niveis, itens: res, notas: notas, sub: ctx.filtroTxt || '' };
  if (res.length > 1) { const o = res.slice().sort((a, b) => b.pos - a.pos); g.descr = res.length + ' item(ns). Maior parte positiva: ' + o[0].nome + ' (' + gexFmt(o[0].pos, 0) + '%); menor: ' + o[o.length - 1].nome + ' (' + gexFmt(o[o.length - 1].pos, 0) + '%).'; }
  else g.descr = res[0].nome + ': ' + gexFmt(res[0].pos, 0) + '% no lado positivo, ' + gexFmt(res[0].neg, 0) + '% no negativo' + (temNeu ? ' e ' + gexFmt(res[0].neu, 0) + '% no centro' : '') + ' (n = ' + res[0].n + ').';
  const csv = gnvCsv([['Item', 'n'].concat(niveis.map((x) => x + ' (%)'), ['% negativo', '% positivo'])].concat(res.map((it) => [it.nome, it.n].concat(it.pct, [it.neg, it.pos]))));
  return gnvFinal(ctx, g, ctx.idx ? ctx.idx.length : ctx.total, { csv: csv, csvNome: 'likert.csv' });
}

// ------------------------------------------------------------------ antes e depois (slope) e haltere

const GNV_ANTES = /^(?:antes|pre|preteste|pre teste|inicial|basal|baseline|t1|momento 1|admissao|entrada)\b|\b(?:antes|inicial|basal|pre)$/;
const GNV_DEPOIS = /^(?:depois|pos|posteste|pos teste|final|followup|follow up|t2|momento 2|alta|saida|seguimento)\b|\b(?:depois|final|pos)$/;
function gnvParColunas(ctx) {
  const nums = gnvUteis(ctx.tabela).filter((c) => c.tipo === 'num' && c.nUnicos > 1), m = gnvNumsMenc(ctx);
  const ant = nums.filter((c) => GNV_ANTES.test(c.norm))[0], dep = nums.filter((c) => GNV_DEPOIS.test(c.norm))[0];
  if (m.length >= 2) { const a = m.filter((c) => c === ant)[0], b = m.filter((c) => c === dep)[0]; return a && b ? [a, b] : [m[0], m[1]]; }
  return ant && dep ? [ant, dep] : null;
}
function gnvAntesDepois(ctx) {
  const par = gnvParColunas(ctx), alt = ctx.tipo === 'haltere';
  if (!par) return gnvMsg('Preciso de duas colunas numéricas para comparar (exemplo: “' + (alt ? 'haltere' : 'antes e depois') + ' de antes e depois”). Cite as duas colunas pelo nome.', ctx.tabela);
  const [ca, cb] = par, cat = gnvGrupo(ctx, par), mp = new Map(), todos = [];
  gnvIdx(ctx, ca).forEach((i) => {
    const a = ca.valores[i], b = cb.valores[i]; if (!gexFin(a) || !gexFin(b)) return; const g = cat ? cat.valores[i] : null; if (cat && g == null) return;
    todos.push({ a: a, b: b, i: i }); const r = cat ? gnvRot(g) : 'Todos'; if (!mp.has(r)) mp.set(r, []); mp.get(r).push({ a: a, b: b });
  });
  if (todos.length < 2) return gnvVazio(ctx) || gnvMsg('Há poucos registros com ' + ca.nome + ' e ' + cb.nome + ' preenchidos.', ctx.tabela);
  const notas = []; let grupos = Array.from(mp.entries()).map((e) => ({ rot: e[0], p: e[1] }));
  if (grupos.length > GNV_MAX_GRUPOS) { grupos.sort((x, y) => y.p.length - x.p.length); grupos = grupos.slice(0, GNV_MAX_GRUPOS); notas.push('Mostrei os ' + GNV_MAX_GRUPOS + ' maiores grupos.'); }
  grupos.sort((x, y) => gnvCmpRot(x.rot, y.rot));
  const dif = todos.map((p) => p.b - p.a), r = gnvResumo(dif), sub = dif.filter((d) => d > 0).length, desc = dif.filter((d) => d < 0).length, ig = dif.length - sub - desc;
  const medias = grupos.map((gr) => ({ rot: cat ? gr.rot + ' (n=' + gr.p.length + ')' : 'Média (n=' + gr.p.length + ')', a: gnvMedia(gr.p.map((p) => p.a)), b: gnvMedia(gr.p.map((p) => p.b)), n: gr.p.length }));
  let descr = 'Diferença média (' + cb.nome + ' − ' + ca.nome + ') = ' + gexFmt(r.m, 2) + (r.n > 1 ? ' (IC 95%: ' + gexFmt(r.lo, 2) + ' a ' + gexFmt(r.hi, 2) + ')' : '') + '; ' + sub + ' subiram, ' + desc + ' desceram, ' + ig + ' ficaram iguais.';
  descr += ' Para saber se a diferença é significativa, peça “teste t pareado de ' + ca.nome + ' e ' + cb.nome + '”.';
  const base = { nomeA: ca.nome, nomeB: cb.nome, n: todos.length, dif: r.m, lo: r.lo, hi: r.hi, subiram: sub, desceram: desc, iguais: ig, notas: notas, descr: descr, sub: (ctx.filtroTxt ? ctx.filtroTxt + ' · ' : '') + todos.length + ' pares' };
  let g;
  if (!alt) g = Object.assign(base, { tipo: 'slope', titulo: 'Antes e depois: ' + ca.nome + ' e ' + cb.nome + (cat ? ' por ' + cat.nome : ''), indiv: gnvAmostra(todos.map((p) => [p.a, p.b]), GNV_MAX_PONTOS), medias: medias });
  else {
    let linhas = medias.map((m) => ({ rot: m.rot, a: m.a, b: m.b }));
    if (!cat && todos.length <= 30) linhas = todos.slice().sort((x, y) => (y.b - y.a) - (x.b - x.a)).map((p) => ({ rot: 'Registro ' + (p.i + 1), a: p.a, b: p.b }));
    else if (!cat) notas.push('Com mais de 30 registros mostrei só a média; use “por” uma coluna de grupos para abrir.');
    g = Object.assign(base, { tipo: 'haltere', titulo: 'Haltere de ' + ca.nome + ' e ' + cb.nome + (cat ? ' por ' + cat.nome : ''), linhas: linhas });
  }
  const csv = gnvCsv([['Grupo', 'n', 'média ' + ca.nome, 'média ' + cb.nome, 'diferença']].concat(medias.map((m) => [m.rot, m.n, m.a, m.b, m.b - m.a])));
  return gnvFinal(ctx, g, todos.length, { csv: csv, csvNome: 'antes-depois.csv' });
}

// ------------------------------------------------------------------ média com IC 95% (barras de erro)

function gnvIc(ctx) {
  const modo = /\bdesvio padrao\b|\bdp\b/.test(ctx.n) ? 'dp' : /\berro padrao\b|\bep\b/.test(ctx.n) ? 'ep' : 'ic', rotM = { dp: 'desvio padrão', ep: 'erro padrão', ic: 'IC 95%' }[modo];
  let nums = gnvNumsMenc(ctx); if (!nums.length) nums = gnvUteis(ctx.tabela).filter((c) => c.tipo === 'num' && c.nUnicos > 2).slice(0, 1);
  if (!nums.length) return gnvMsg('Preciso de uma coluna numérica para a média com intervalo (exemplo: “média com IC 95% de idade por sexo”).', ctx.tabela);
  const cat = gnvGrupo(ctx, nums); let grupos = [], usados = 0, notas = [], yNome, rotulo;
  if (cat) { const r = gnvGruposNum(ctx, nums[0], cat, 2); grupos = r.grupos; usados = r.usados; notas = r.notas; yNome = nums[0].nome; rotulo = nums[0].nome + ' por ' + cat.nome; }
  else { nums.slice(0, GNV_MAX_GRUPOS).forEach((c) => { const r = gnvGruposNum(ctx, c, null, 2); if (r.grupos.length) { grupos.push({ rot: c.nome, xs: r.grupos[0].xs }); usados = Math.max(usados, r.usados); } }); yNome = ''; rotulo = grupos.map((x) => x.rot).join(', '); }
  if (!grupos.length) return gnvVazio(ctx) || gnvMsg('Há poucos valores de ' + nums[0].nome + (cat ? ' por ' + cat.nome : '') + ' (preciso de ao menos 2 em cada grupo).', ctx.tabela);
  const res = grupos.map((gr) => { const s = gnvResumo(gr.xs), h = modo === 'dp' ? s.sd : modo === 'ep' ? s.se : s.hi - s.m; return { rot: gr.rot, n: s.n, m: s.m, sd: s.sd, lo: s.m - h, hi: s.m + h }; });
  const g = { tipo: 'ic', titulo: 'Média e ' + rotM + ' de ' + rotulo, modo: modo, rotM: rotM, grupos: res, yNome: yNome, notas: notas, sub: ctx.filtroTxt || '' };
  g.descr = res.map((x) => x.rot + ': ' + gexFmt(x.m, 2) + ' [' + gexFmt(x.lo, 2) + '; ' + gexFmt(x.hi, 2) + ']').join('; ') + '.' + (modo === 'ic' && res.length > 1 ? ' Intervalos que se sobrepõem não provam, por si sós, que não há diferença; para confirmar peça o teste t ou a ANOVA.' : '');
  const csv = gnvCsv([['Grupo', 'n', 'média', 'desvio padrão', 'limite inferior (' + rotM + ')', 'limite superior (' + rotM + ')']].concat(res.map((x) => [x.rot, x.n, x.m, x.sd, x.lo, x.hi])));
  return gnvFinal(ctx, g, usados, { csv: csv, csvNome: 'media-ic.csv' });
}

// ------------------------------------------------------------------ curva ROC

const GNV_POS = /^(?:sim|positivo|positiva|presente|doente|caso|evento|alto|yes|true|obito|sucesso)$/, GNV_NEG = /^(?:nao|negativo|negativa|ausente|controle|saudavel|no|false|baixo)$/;
function gnvRoc(ctx) {
  const m = gnvMenc(ctx).map((x) => x.c), uteis = gnvUteis(ctx.tabela), bin = (c) => c.nUnicos === 2;
  let desf = m.filter(bin)[0];
  if (!desf) desf = uteis.filter((c) => bin(c) && /desfecho|resultado|classe|doenca|diagnostico|caso|evento|alvo|status|obito|gold|padrao/.test(c.norm))[0] ;
  let score = m.filter((c) => c.tipo === 'num' && c.nUnicos > 2 && c !== desf)[0] || uteis.filter((c) => c.tipo === 'num' && c.nUnicos > 2 && c !== desf)[0];
  if (!desf || !score) return gnvMsg('A curva ROC precisa de uma coluna numérica (o escore) e de um desfecho com dois valores (exemplo: “curva ROC de escore para desfecho”).', ctx.tabela);
  const vals = Array.from(new Set(desf.valores.filter((v) => v != null && !(typeof v === 'number' && !Number.isFinite(v)))));
  let pos; const notas = [];
  if (desf.tipo === 'num') pos = Math.max.apply(null, vals);
  else { const a = vals.filter((v) => GNV_POS.test(gnvNorm(v))), b = vals.filter((v) => GNV_NEG.test(gnvNorm(v))); pos = a.length === 1 ? a[0] : b.length === 1 ? vals.filter((v) => v !== b[0])[0] : vals.slice().sort((x, y) => String(x).localeCompare(String(y), 'pt-BR'))[1]; if (a.length !== 1 && b.length !== 1) notas.push('Não sei qual valor de ' + desf.nome + ' é o “positivo”; usei “' + pos + '”.'); }
  let sc = [], ys = [];
  gnvIdx(ctx, desf).forEach((i) => { const s = score.valores[i], d = desf.valores[i]; if (!gexFin(s) || d == null || (typeof d === 'number' && !Number.isFinite(d))) return; sc.push(s); ys.push(d === pos ? 1 : 0); });
  const np = gnvSoma(ys), nn = ys.length - np;
  if (np < 2 || nn < 2) return gnvResp('A curva ROC precisa de ao menos 2 registros de cada grupo do desfecho (positivos: ' + np + ', negativos: ' + nn + ').', null);
  let r = gnvRocPontos(sc, ys), invertido = false;
  if (r.auc < 0.5) { invertido = true; sc = sc.map((s) => -s); r = gnvRocPontos(sc, ys); notas.push('Valores menores de ' + score.nome + ' indicam o positivo; inverti o sentido do escore.'); }
  let best = r.cortes[0], bj = -Infinity; r.cortes.forEach((c) => { const j = c.sens + c.esp - 1; if (j > bj + 1e-12) { bj = j; best = c; } });
  const ep = gnvAucEp(r.auc, np, nn), lo = Math.max(0, r.auc - 1.96 * ep), hi = Math.min(1, r.auc + 1.96 * ep);
  const nivel = r.auc >= 0.9 ? 'discriminação excepcional' : r.auc >= 0.8 ? 'discriminação excelente' : r.auc >= 0.7 ? 'discriminação aceitável' : r.auc >= 0.6 ? 'discriminação fraca' : 'próxima do acaso';
  const corte = { valor: invertido ? -best.valor : best.valor, op: invertido ? '≤' : '≥', sens: best.sens, esp: best.esp, x: 1 - best.esp, y: best.sens };
  const g = { tipo: 'roc', titulo: 'Curva ROC de ' + score.nome + ' para ' + desf.nome, pts: r.pts, auc: r.auc, aucLo: lo, aucHi: hi, corte: corte, invertido: invertido, nPos: np, nNeg: nn, scoreNome: score.nome, desfNome: desf.nome, posRot: String(pos), notas: notas, sub: 'positivo: ' + desf.nome + ' = ' + pos + ' · ' + np + ' positivos, ' + nn + ' negativos' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') };
  g.descr = 'AUC = ' + gexFmt(r.auc, 3) + ' (IC 95%: ' + gexFmt(lo, 2) + ' a ' + gexFmt(hi, 2) + '; ' + nivel + '). Melhor corte pelo índice de Youden: ' + corte.op + ' ' + gexFmt(corte.valor, 2) + ' · sensibilidade ' + gexFmt(corte.sens * 100, 0) + '% · especificidade ' + gexFmt(corte.esp * 100, 0) + '%. Para o teste e a comparação de curvas, peça a análise ROC em texto.';
  const csv = gnvCsv([['corte (' + (invertido ? '≤' : '≥') + ')', 'sensibilidade', 'especificidade']].concat(r.cortes.slice(0, 2000).map((c) => [invertido ? -c.valor : c.valor, c.sens, c.esp])));
  return gnvFinal(ctx, g, ys.length, { csv: csv, csvNome: 'roc.csv' });
}

// ------------------------------------------------------------------ bala (bullet)

function gnvBala(ctx) {
  const mm = /\bmeta\b\s*(?:de|=|:|em)?\s*(-?\d+(?:[.,]\d+)?)/.exec(ctx.n), meta = mm ? parseFloat(mm[1].replace(',', '.')) : NaN;
  if (!isFinite(meta)) return gnvResp('Para o gráfico de bala, informe a meta (exemplo: “gráfico de bala de média de idade por bairro com meta 40”).', null);
  const d = gnvUm(ctx); if (!d) return gnvPedeAgrupar(ctx, 'gráfico de bala', 'gráfico de bala de média de idade por bairro com meta ' + gexFmt(meta, 0));
  const par = d.rotulos.map((r, i) => [String(r), d.series[0].valores[i]]).filter((p) => gexFin(p[1])), notas = [];
  if (!par.length) return gnvResp('Nenhum valor para desenhar.', null); if (par.length > 20) { par.length = 20; notas.push('Mostrei as 20 primeiras categorias.'); }
  const nome = String(d.series[0].nome), atingem = par.filter((p) => p[1] >= meta).length;
  const g = { tipo: 'bala', titulo: nome + ' por ' + gnvNomeCab(ctx) + ' (meta ' + gexFmt(meta, 2) + ')', cats: par.map((p) => p[0]), valores: par.map((p) => p[1]), meta: meta, yNome: nome, notas: notas.concat(['Faixas de fundo: até 70% da meta, de 70% a 100% e acima da meta.']), sub: ctx.filtroTxt || '' };
  g.descr = atingem + ' de ' + par.length + ' categoria(s) atingem a meta de ' + gexFmt(meta, 2) + '.';
  const csv = gnvCsv([[gnvNomeCab(ctx), nome, 'meta', 'atingiu']].concat(par.map((p) => [p[0], p[1], meta, p[1] >= meta ? 'sim' : 'não'])));
  return gnvFinal(ctx, g, gnvUsadosAd(ctx), { csv: csv, csvNome: 'bala.csv' });
}

// ------------------------------------------------------------------ tiras (strip plot com jitter)

function gnvTiras(ctx) {
  const num = gnvNumsMenc(ctx)[0] || gnvUteis(ctx.tabela).filter((c) => c.tipo === 'num' && c.nUnicos > 2)[0];
  if (!num) return gnvMsg('Para o gráfico de tiras indique uma coluna numérica (exemplo: “strip plot de idade por sexo”).', ctx.tabela);
  const cat = gnvGrupo(ctx, [num]), r = gnvGruposNum(ctx, num, cat, 1);
  if (!r.grupos.length) return gnvVazio(ctx) || gnvMsg('Não há valores suficientes de ' + num.nome + (cat ? ' por ' + cat.nome : '') + '.', ctx.tabela);
  const notas = r.notas.slice(); let cortou = false;
  const grupos = r.grupos.map((gr) => { const pts = gnvAmostra(gr.xs, GNV_MAX_PONTOS); if (pts.length < gr.xs.length) cortou = true; return { rot: gr.rot, n: gr.xs.length, med: gnvMediana(gr.xs), media: gnvMedia(gr.xs), pts: pts }; });
  if (cortou) notas.push('Desenhei no máximo ' + GNV_MAX_PONTOS + ' pontos por grupo (amostra regular); a mediana usa todos.');
  const g = { tipo: 'tiras', titulo: 'Pontos de ' + num.nome + (cat ? ' por ' + cat.nome : ''), yNome: num.nome, grupos: grupos, notas: notas, sub: (ctx.filtroTxt ? ctx.filtroTxt + ' · ' : '') + r.usados + ' valores' };
  g.descr = grupos.map((x) => x.rot + ': mediana ' + gexFmt(x.med, 2) + ' (n=' + x.n + ')').join('; ') + '. Cada ponto é um registro; a barra escura marca a mediana.';
  const csv = gnvCsv([['Grupo', 'n', 'mediana', 'média']].concat(grupos.map((x) => [x.rot, x.n, x.med, x.media])));
  return gnvFinal(ctx, g, r.usados, { csv: csv, csvNome: 'tiras-' + gnvArq(num.nome) + '.csv' });
}

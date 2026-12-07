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
import { psiLerTabela, psiNorm, psiMencoes, psiRanks, psiMatrizCorr, psiAutoSim, psiChiSf } from './psicometria.mjs';
import { agruparDados, agruparIndices, agruparMinimo, agruparProtecao, agruparUsadosTxt } from './tabela-agrupar.mjs';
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
  ['multiplos', /\bpequenos multiplos\b|\bsmall multiples\b|(?<!histogramas? em )\bpaineis (?:de|por)\b(?! histogramas?)/],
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
// tipos que desenham o que o agrupamento já protegeu (grupos pequenos já saíram do cálculo)
const GNV_TIPOS_AD = ['bala', 'multiplos'];
function gnvFinal(ctx, g, usados, extra) {
  if (!g.titulo) g.titulo = 'Gráfico';
  if (ctx.min && !g.protegido && GNV_TIPOS_AD.indexOf(g.tipo) >= 0) { const pr = agruparProtecao(ctx.ad); if (pr) { g.protegido = pr.protegido; g.notas = (g.notas || []).concat(pr.notas); } }
  const aviso = [].concat(g.notas || [], ctx.usaAd && ctx.esp && ctx.esp.avisos ? ctx.esp.avisos : []).filter(Boolean), total = ctx.total;
  const texto = 'Criei localmente o gráfico “' + g.titulo + '”. ' + (g.descr || '') + '\n\n' + (ctx.filtroTxt ? 'Filtro: ' + ctx.filtroTxt + '. ' : '') +
    agruparUsadosTxt(usados, total, g.protegido) + '.' + (aviso.length ? ' ' + aviso.join(' ') : '') + '\n\n' + GNV_AVISO;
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
  const idx = gnvIdx(ctx, num), mp = new Map(), notas = [], kP = ctx.min || 0; let usados = 0;
  idx.forEach((i) => { const v = num.valores[i], k = cat ? cat.valores[i] : num.nome; if (!gexFin(v) || k == null) return; usados++; const r = gnvRot(k); if (!mp.has(r)) mp.set(r, []); mp.get(r).push(v); });
  let grupos = Array.from(mp.entries()).map((e) => ({ rot: e[0], xs: e[1] }));
  if (grupos.length > GNV_MAX_GRUPOS) { grupos.sort((a, b) => b.xs.length - a.xs.length); grupos = grupos.slice(0, GNV_MAX_GRUPOS); notas.push('Mostrei os ' + GNV_MAX_GRUPOS + ' maiores grupos de ' + mp.size + '.'); }
  grupos.sort((a, b) => gnvCmpRot(a.rot, b.rot));
  const vis = grupos.filter((g) => g.xs.length >= Math.max(minN || 1, kP));
  if (!kP) return { grupos: vis, usados: usados, notas: notas, prot: null };
  const ocultos = Array.from(mp.values()).filter((xs) => xs.length < kP).length;
  if (ocultos) notas.push('Proteção de privacidade: ' + ocultos + ' grupo(s) com menos de ' + kP + ' casos ficaram de fora.');
  const exibidos = vis.reduce((a, g) => a + g.xs.length, 0);
  return { grupos: vis, usados: ocultos ? exibidos : usados, notas: notas, prot: { min: kP, ocultos: ocultos, exibidos: exibidos } };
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
  const ctx = { tabela: tabela, n: n, texto: texto, limpo: limpo, tipo: tipo, ad: ad && !ad.erro ? ad : null, esp: esp, filtroTxt: filtroTxt, idx: idx, total: tabela.n, usaAd: usaAd, min: agruparMinimo(texto) };
  if (idx && !idx.length) return gnvResp('Nenhum registro atende ao pedido. Filtro: ' + filtroTxt + '.', null);
  try { return fun(ctx); } catch (e) { return gnvMsg('Não consegui montar esse gráfico com os dados da tabela.', tabela); }
}
const GNV_USA_AD = ['bala', 'combo', 'multiplos'];
function gnvFun(tipo) {
  return { likert: gnvLikert, slope: gnvAntesDepois, haltere: gnvAntesDepois, ic: gnvIc, roc: gnvRoc, bala: gnvBala, tiras: gnvTiras, bland: gnvBland, scree: gnvScree, paralelas: gnvParalelas, mosaico: gnvMosaico, multiplos: gnvMultiplos, combo: gnvCombo, histnormal: gnvHistNormal }[tipo] || null;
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
  const cat = gnvGrupo(ctx, nums); let grupos = [], usados = 0, notas = [], yNome, rotulo, protIc = null;
  if (cat) { const r = gnvGruposNum(ctx, nums[0], cat, 2); grupos = r.grupos; usados = r.usados; notas = r.notas; protIc = r.prot; yNome = nums[0].nome; rotulo = nums[0].nome + ' por ' + cat.nome; }
  else { nums.slice(0, GNV_MAX_GRUPOS).forEach((c) => { const r = gnvGruposNum(ctx, c, null, 2); if (r.grupos.length) { grupos.push({ rot: c.nome, xs: r.grupos[0].xs }); usados = Math.max(usados, r.usados); } }); if (ctx.min) protIc = { min: ctx.min, ocultos: Math.min(nums.length, GNV_MAX_GRUPOS) - grupos.length, exibidos: usados }; if (protIc && protIc.ocultos) notas.push('Proteção de privacidade: ' + protIc.ocultos + ' coluna(s) com menos de ' + ctx.min + ' casos ficaram de fora.'); yNome = ''; rotulo = grupos.map((x) => x.rot).join(', '); }
  if (!grupos.length) return gnvVazio(ctx) || gnvMsg('Há poucos valores de ' + nums[0].nome + (cat ? ' por ' + cat.nome : '') + ' (preciso de ao menos 2 em cada grupo).', ctx.tabela);
  const res = grupos.map((gr) => { const s = gnvResumo(gr.xs), h = modo === 'dp' ? s.sd : modo === 'ep' ? s.se : s.hi - s.m; return { rot: gr.rot, n: s.n, m: s.m, sd: s.sd, lo: s.m - h, hi: s.m + h }; });
  const g = { tipo: 'ic', titulo: 'Média e ' + rotM + ' de ' + rotulo, modo: modo, rotM: rotM, grupos: res, yNome: yNome, notas: notas, sub: ctx.filtroTxt || '' };
  if (protIc) g.protegido = protIc;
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
  const g = { protegido: r.prot || undefined, tipo: 'tiras', titulo: 'Pontos de ' + num.nome + (cat ? ' por ' + cat.nome : ''), yNome: num.nome, grupos: grupos, notas: notas, sub: (ctx.filtroTxt ? ctx.filtroTxt + ' · ' : '') + r.usados + ' valores' };
  g.descr = grupos.map((x) => x.rot + ': mediana ' + gexFmt(x.med, 2) + ' (n=' + x.n + ')').join('; ') + '. Cada ponto é um registro; a barra escura marca a mediana.';
  const csv = gnvCsv([['Grupo', 'n', 'mediana', 'média']].concat(grupos.map((x) => [x.rot, x.n, x.med, x.media])));
  return gnvFinal(ctx, g, r.usados, { csv: csv, csvNome: 'tiras-' + gnvArq(num.nome) + '.csv' });
}


// ------------------------------------------------------------------ apoio dos gráficos de várias colunas

// colunas numéricas: as citadas no pedido (se houver ao menos "min"); senão, todas as numéricas úteis da tabela
function gnvNumsTodas(ctx, min, max) {
  const m = gnvNumsMenc(ctx).filter((c) => !gnvEhData(c));
  if (m.length >= min) return m.slice(0, max);
  return gnvUteis(ctx.tabela).filter((c) => c.tipo === 'num' && c.nUnicos > 1 && !gnvEhData(c)).slice(0, max);
}
// linhas (dentro do filtro) em que todas as colunas têm número
function gnvCompletas(ctx, cols) {
  const out = []; gnvIdx(ctx, cols[0]).forEach((i) => { const v = cols.map((c) => c.valores[i]); if (v.every(gexFin)) out.push(v); }); return out;
}
const gnvTop = (mp, k) => Array.from(mp.entries()).sort((a, b) => b[1] - a[1]).slice(0, k).map((e) => e[0]);

// ------------------------------------------------------------------ Bland-Altman

function gnvBland(ctx) {
  const cols = gnvNumsTodas(ctx, 2, 2);
  if (cols.length < 2) return gnvMsg('O gráfico de Bland-Altman precisa de duas colunas numéricas que medem a mesma coisa (exemplo: “bland-altman de medida1 e medida2”).', ctx.tabela);
  const L = gnvCompletas(ctx, cols);
  if (L.length < 3) return gnvVazio(ctx) || gnvMsg('Há poucos pares completos de ' + cols[0].nome + ' e ' + cols[1].nome + ' (preciso de ao menos 3).', ctx.tabela);
  const pts = L.map((v) => [(v[0] + v[1]) / 2, v[0] - v[1]]), d = pts.map((q) => q[1]), vies = gnvMedia(d), dp = gnvDp(d), lo = vies - 1.96 * dp, hi = vies + 1.96 * dp;
  const fora = d.filter((x) => x < lo || x > hi).length, notas = [];
  const amostra = pts.length > 400 ? gnvAmostra(pts, 400) : pts; if (amostra.length < pts.length) notas.push('Desenhei 400 dos ' + pts.length + ' pares (amostra regular); viés e limites usam todos.');
  const g = { tipo: 'bland', titulo: 'Bland-Altman: ' + cols[0].nome + ' e ' + cols[1].nome, pts: amostra, vies: vies, lo: lo, hi: hi, dp: dp, n: pts.length, nomeA: cols[0].nome, nomeB: cols[1].nome, notas: notas, sub: (ctx.filtroTxt ? ctx.filtroTxt + ' · ' : '') + pts.length + ' pares' };
  g.descr = 'Viés (média de ' + cols[0].nome + ' − ' + cols[1].nome + ') = ' + gexFmt(vies, 2) + '; limites de concordância de 95%: ' + gexFmt(lo, 2) + ' a ' + gexFmt(hi, 2) + '. ' + fora + ' de ' + pts.length + ' pares ficam fora dos limites. Se os pontos se abrem em leque ou sobem/descem, a diferença depende do tamanho da medida.';
  const csv = gnvCsv([['média das duas', 'diferença (' + cols[0].nome + ' − ' + cols[1].nome + ')']].concat(pts.slice(0, 2000)));
  return gnvFinal(ctx, g, pts.length, { csv: csv, csvNome: 'bland-altman.csv' });
}

// ------------------------------------------------------------------ scree plot (autovalores da matriz de correlação)

function gnvScree(ctx) {
  const cols = gnvNumsTodas(ctx, 3, 12);
  if (cols.length < 3) return gnvMsg('O scree plot precisa de ao menos 3 colunas numéricas (exemplo: “scree plot de q1, q2, q3, q4”).', ctx.tabela);
  const L = gnvCompletas(ctx, cols);
  if (L.length < cols.length + 2) return gnvVazio(ctx) || gnvMsg('Há poucas linhas completas para as ' + cols.length + ' colunas (preciso de pelo menos ' + (cols.length + 2) + ').', ctx.tabela);
  const dados = cols.map((_, j) => L.map((r) => r[j])), R = psiMatrizCorr(dados);
  if (R.some((r) => r.some((x) => !Number.isFinite(x)))) return gnvMsg('Alguma coluna não varia (todos os valores iguais), então não dá para calcular a correlação.', ctx.tabela);
  const ev = psiAutoSim(R).valores.map((x) => Math.max(0, x)), tot = gnvSoma(ev) || 1, pct = ev.map((x) => x / tot * 100), kaiser = ev.filter((x) => x > 1).length;
  let ac = 0; const acum = pct.map((x) => (ac += x));
  const g = { tipo: 'scree', titulo: 'Scree plot de ' + cols.length + ' variáveis', ev: ev, pct: pct, acum: acum, nomes: cols.map((c) => c.nome), kaiser: kaiser, n: L.length, notas: ['O número de componentes a reter é decisão sua: junte o cotovelo da curva, o critério de Kaiser (autovalor > 1) e o sentido teórico.'], sub: (ctx.filtroTxt ? ctx.filtroTxt + ' · ' : '') + L.length + ' linhas completas' };
  g.descr = 'O 1º componente explica ' + gexFmt(pct[0], 1) + '% da variância' + (kaiser ? '; ' + kaiser + ' componente(s) têm autovalor acima de 1 e juntos explicam ' + gexFmt(acum[kaiser - 1], 1) + '%' : '; nenhum tem autovalor acima de 1') + '.';
  const csv = gnvCsv([['componente', 'autovalor', '% da variância', '% acumulada']].concat(ev.map((x, i) => ['CP' + (i + 1), x, pct[i], acum[i]])));
  return gnvFinal(ctx, g, L.length, { csv: csv, csvNome: 'scree.csv' });
}

// ------------------------------------------------------------------ coordenadas paralelas

function gnvParalelas(ctx) {
  const cols = gnvNumsTodas(ctx, 3, 8);
  if (cols.length < 3) return gnvMsg('As coordenadas paralelas precisam de ao menos 3 colunas numéricas (exemplo: “coordenadas paralelas de idade, renda e valor”).', ctx.tabela);
  let grp = gnvGrupo(ctx, cols); if (grp && grp.nUnicos > GNV_MAX_GRUPOS) grp = null;
  const linhas = [], notas = [];
  gnvIdx(ctx, cols[0]).forEach((i) => { const v = cols.map((c) => c.valores[i]); if (!v.every(gexFin)) return; if (grp && grp.valores[i] == null) return; linhas.push({ v: v, k: grp ? gnvRot(grp.valores[i]) : '' }); });
  if (linhas.length < 3) return gnvVazio(ctx) || gnvMsg('Há poucas linhas completas nas colunas escolhidas (preciso de ao menos 3).', ctx.tabela);
  const eixos = cols.map((c, j) => { const xs = linhas.map((l) => l.v[j]); return { nome: c.nome, lo: Math.min.apply(null, xs), hi: Math.max.apply(null, xs) }; });
  const grupos = grp ? Array.from(new Set(linhas.map((l) => l.k))).sort(gnvCmpRot) : [];
  const amostra = gnvAmostra(linhas, GNV_MAX_PONTOS); if (amostra.length < linhas.length) notas.push('Desenhei ' + amostra.length + ' das ' + linhas.length + ' linhas (amostra regular).');
  notas.push('Cada eixo vai do menor ao maior valor da própria coluna, por isso só se comparam formas, não alturas entre eixos.');
  const norm = amostra.map((l) => ({ v: l.v.map((x, j) => (eixos[j].hi > eixos[j].lo ? (x - eixos[j].lo) / (eixos[j].hi - eixos[j].lo) : 0.5)), k: grp ? grupos.indexOf(l.k) : 0 }));
  const g = { tipo: 'paralelas', titulo: 'Coordenadas paralelas de ' + cols.map((c) => c.nome).join(', '), eixos: eixos, linhas: norm, grupos: grupos, grupoNome: grp ? grp.nome : '', n: linhas.length, notas: notas, sub: (ctx.filtroTxt ? ctx.filtroTxt + ' · ' : '') + linhas.length + ' linhas' + (grp ? ' · cor: ' + grp.nome : '') };
  g.descr = 'Cada linha é um registro que passa pelos ' + cols.length + ' eixos' + (grp ? ', colorida por ' + grp.nome : '') + '. Linhas que se cruzam entre dois eixos vizinhos indicam relação inversa entre eles.';
  const csv = gnvCsv([cols.map((c) => c.nome).concat(grp ? [grp.nome] : [])].concat(linhas.slice(0, 2000).map((l) => l.v.concat(grp ? [l.k] : []))));
  return gnvFinal(ctx, g, linhas.length, { csv: csv, csvNome: 'coordenadas-paralelas.csv' });
}

// ------------------------------------------------------------------ mosaico (duas categorias)

function gnvMosaico(ctx) {
  const ok = (c) => gnvEhGrupo(c) && !gnvEhData(c) && c.nUnicos <= 40;
  let cs = gnvMenc(ctx).map((x) => x.c).filter(ok);
  if (cs.length < 2) gnvUteis(ctx.tabela).filter((c) => ok(c) && cs.indexOf(c) < 0).forEach((c) => { if (cs.length < 2) cs.push(c); });
  if (cs.length < 2) return gnvMsg('O mosaico precisa de duas colunas de categorias (exemplo: “mosaico de bairro por sexo”).', ctx.tabela);
  const A = cs[0], B = cs[1], ca = new Map(), cb = new Map(), par = new Map(); let total = 0;
  gnvIdx(ctx, A).forEach((i) => { const a = A.valores[i], b = B.valores[i]; if (a == null || b == null) return; const ra = gnvRot(a), rb = gnvRot(b); total++; ca.set(ra, (ca.get(ra) || 0) + 1); cb.set(rb, (cb.get(rb) || 0) + 1); par.set(ra + '\u0001' + rb, (par.get(ra + '\u0001' + rb) || 0) + 1); });
  if (!total) return gnvVazio(ctx) || gnvMsg('Não há linhas com ' + A.nome + ' e ' + B.nome + ' preenchidos.', ctx.tabela);
  const notas = [], la = gnvTop(ca, GNV_MAX_GRUPOS).sort(gnvCmpRot), lb = gnvTop(cb, GNV_MAX_GRUPOS).sort(gnvCmpRot);
  if (ca.size > la.length) notas.push('Mostrei as ' + la.length + ' maiores categorias de ' + A.nome + ' (de ' + ca.size + ').');
  if (cb.size > lb.length) notas.push('Mostrei as ' + lb.length + ' maiores categorias de ' + B.nome + ' (de ' + cb.size + ').');
  const a = la.map((ra) => { const cel = lb.map((rb) => par.get(ra + '\u0001' + rb) || 0); return { rot: ra, n: gnvSoma(cel), cel: cel }; }).filter((x) => x.n > 0);
  const usados = gnvSoma(a.map((x) => x.n)), colN = lb.map((_, j) => gnvSoma(a.map((x) => x.cel[j])));
  let chi = 0; a.forEach((x) => x.cel.forEach((o, j) => { const e = x.n * colN[j] / usados; if (e > 0) chi += (o - e) * (o - e) / e; }));
  const gl = (a.length - 1) * (lb.length - 1), p = gl > 0 ? psiChiSf(chi, gl) : NaN, v = gl > 0 ? Math.sqrt(chi / (usados * Math.min(a.length - 1, lb.length - 1))) : NaN;
  const g = { tipo: 'mosaico', titulo: 'Mosaico de ' + A.nome + ' por ' + B.nome, aNome: A.nome, bNome: B.nome, a: a, b: lb, total: usados, notas: notas, sub: (ctx.filtroTxt ? ctx.filtroTxt + ' · ' : '') + usados + ' registros' };
  g.descr = 'A largura de cada coluna é o peso de cada categoria de ' + A.nome + '; a altura dos blocos é o percentual de ' + B.nome + ' dentro dela.' + (gl > 0 ? ' Associação: qui-quadrado = ' + gexFmt(chi, 2) + ' (gl = ' + gl + '), V de Cramér = ' + gexFmt(v, 2) + (isFinite(p) ? ', p = ' + (p < 0.001 ? '< 0,001' : gexFmt(p, 3)) : '') + ' (indicativo: com muitas células pequenas, confirme com o teste apropriado).' : '');
  const csv = gnvCsv([[A.nome + ' \\ ' + B.nome].concat(lb, ['Total'])].concat(a.map((x) => [x.rot].concat(x.cel, [x.n]))));
  return gnvFinal(ctx, g, usados, { csv: csv, csvNome: 'mosaico.csv' });
}

// ------------------------------------------------------------------ pequenos múltiplos (um painel por grupo, mesma escala)

const gnvDois = (ctx) => { const ad = ctx.ad; if (!ad || ad.semColunas || ad.erro || !ad.r || ad.r.vazio) return null; const d = ad.r.dados; return d && d.kind === '2d' && d.grade && d.grade.length && d.colunas && d.colunas.length ? d : null; };
function gnvMultiplos(ctx) {
  const d = gnvDois(ctx); if (!d) return gnvPedeAgrupar(ctx, 'gráfico de pequenos múltiplos', 'pequenos múltiplos de contagem por mês e bairro');
  if (d.linhas.length < 2) return gnvResp('Preciso de ao menos 2 períodos ou categorias no eixo horizontal para desenhar as linhas.', null);
  const notas = [], cab = String((ctx.ad.r.cab && ctx.ad.r.cab[0]) || ''), partes = cab.split(' \\ '), fun = d.fun === 'contagem' ? 'contagem' : d.fun + (d.valNome ? ' de ' + d.valNome : '');
  let paineis = d.colunas.map((rot, j) => ({ rot: String(rot), valores: d.grade.map((r) => (gexFin(r[j]) ? r[j] : 0)) }));
  paineis.forEach((p) => { p.tot = gnvSoma(p.valores); });
  if (paineis.length > 9) { paineis = paineis.slice().sort((x, y) => y.tot - x.tot).slice(0, 9); notas.push('Mostrei os 9 maiores grupos de ' + d.colunas.length + '.'); }
  const ymax = Math.max.apply(null, paineis.map((p) => Math.max.apply(null, p.valores)).concat([1e-9]));
  const g = { tipo: 'multiplos', titulo: 'Pequenos múltiplos de ' + fun + (partes.length === 2 ? ' por ' + partes[0] + ' e ' + partes[1] : ''), rotulos: d.linhas.map(String), paineis: paineis, ymax: ymax, yNome: fun, notas: notas.concat(['Todos os painéis usam a mesma escala vertical, para comparar os grupos.']), sub: ctx.filtroTxt || '' };
  g.descr = paineis.map((p) => p.rot + ': total ' + gexFmt(p.tot, 2)).join('; ') + '.';
  const csv = gnvCsv([[partes[0] || 'período'].concat(paineis.map((p) => p.rot))].concat(d.linhas.map((r, i) => [r].concat(paineis.map((p) => p.valores[i])))));
  return gnvFinal(ctx, g, gnvUsadosAd(ctx), { csv: csv, csvNome: 'pequenos-multiplos.csv' });
}

// ------------------------------------------------------------------ barras + linha (duas medidas, dois eixos)

function gnvCombo(ctx) {
  const dica = 'barras e linha de soma de valor e média de idade por mês';
  const lim = String(ctx.limpo || '').replace(/^(?:de|do|da)\s+/i, ''), mm = /^(.*?)\s+((?:por|onde)\s.*)$/i.exec(lim), cabeca = mm ? mm[1] : lim, cauda = mm ? mm[2] : '';
  const duas = cabeca.split(/\s+e\s+/i).map((x) => x.trim()).filter(Boolean);
  if (duas.length !== 2 || !cauda) return gnvResp('Diga as duas medidas e como agrupar (exemplo: “' + dica + '”).', null);
  const rodar = (q) => { let r = null; try { r = agruparDados(q, ctx.tabela); } catch (e) { r = null; } return r; };
  const r1 = rodar(duas[0] + ' ' + cauda), r2 = rodar(duas[1] + ' ' + cauda);
  const um = (r) => { if (!r || r.erro || r.semColunas || !r.r || r.r.vazio) return null; const d = r.r.dados; return d && d.kind === '1d' && d.series && d.series.length ? d : null; };
  const d1 = um(r1), d2 = um(r2);
  if (!d1 || !d2) return gnvResp((r1 && r1.erro) || (r2 && r2.erro) || 'Não consegui calcular as duas medidas (exemplo: “' + dica + '”).', null);
  const rot = d1.rotulos.map(String), m2 = new Map(d2.rotulos.map((x, i) => [String(x), d2.series[0].valores[i]]));
  const v1 = d1.series[0].valores, v2 = rot.map((x) => (m2.has(x) ? m2.get(x) : NaN)), cab = String((r1.r.cab && r1.r.cab[0]) || '').replace(/ \(.*$/, '');
  if (rot.length < 2) return gnvResp('Preciso de ao menos 2 períodos ou categorias para desenhar barras e linha.', null);
  const n1 = String(d1.series[0].nome), n2 = String(d2.series[0].nome);
  const g = { tipo: 'combo', titulo: n1 + ' (barras) e ' + n2 + ' (linha) por ' + cab, rotulos: rot, barras: { nome: n1, valores: v1 }, linha: { nome: n2, valores: v2 }, notas: ['As barras usam o eixo da esquerda e a linha o da direita: as escalas são diferentes.'], sub: ctx.filtroTxt || '' };
  g.descr = n1 + ' em barras (esquerda) e ' + n2 + ' em linha (direita), por ' + cab + '.';
  const csv = gnvCsv([[cab, n1, n2]].concat(rot.map((x, i) => [x, v1[i], v2[i]])));
  return gnvFinal(ctx, g, gnvUsadosAd({ ad: r1, total: ctx.total }), { csv: csv, csvNome: 'barras-e-linha.csv' });
}

// ------------------------------------------------------------------ histograma com curva normal

function gnvHistNormal(ctx) {
  const num = gnvNumsMenc(ctx).filter((c) => !gnvEhData(c))[0] || gnvUteis(ctx.tabela).filter((c) => c.tipo === 'num' && c.nUnicos > 2 && !gnvEhData(c))[0];
  if (!num) return gnvMsg('O histograma com curva normal precisa de uma coluna numérica (exemplo: “histograma de idade com curva normal”).', ctx.tabela);
  const xs = gnvIdx(ctx, num).map((i) => num.valores[i]).filter(gexFin);
  if (xs.length < 8) return gnvVazio(ctx) || gnvMsg('Há poucos valores de ' + num.nome + ' (preciso de ao menos 8).', ctx.tabela);
  const mu = gnvMedia(xs), dp = gnvDp(xs), lo = Math.min.apply(null, xs), hi = Math.max.apply(null, xs);
  if (!(dp > 0)) return gnvMsg('Todos os valores de ' + num.nome + ' são iguais: não há distribuição para desenhar.', ctx.tabela);
  const k = Math.max(5, Math.min(20, Math.ceil(Math.log2(xs.length)) + 1)), w = (hi - lo) / k, cont = new Array(k).fill(0);
  xs.forEach((x) => { cont[Math.min(k - 1, Math.floor((x - lo) / w))]++; });
  const bins = cont.map((n, i) => ({ lo: lo + i * w, hi: lo + (i + 1) * w, n: n }));
  const curva = Array.from({ length: 81 }, (_, i) => { const x = lo + (hi - lo) * i / 80, z = (x - mu) / dp; return [x, xs.length * w * Math.exp(-z * z / 2) / (dp * Math.sqrt(2 * Math.PI))]; });
  const mo = gnvMomentos(xs);
  const g = { tipo: 'histnormal', titulo: 'Histograma de ' + num.nome + ' com curva normal', nome: num.nome, bins: bins, curva: curva, mu: mu, dp: dp, n: xs.length, assim: mo.assim, curt: mo.curt, notas: ['A curva usa a média e o desvio padrão dos próprios dados. Para decidir sobre normalidade, peça o teste de Shapiro-Wilk em texto.'], sub: (ctx.filtroTxt ? ctx.filtroTxt + ' · ' : '') + xs.length + ' valores' };
  g.descr = 'Média ' + gexFmt(mu, 2) + ', desvio padrão ' + gexFmt(dp, 2) + ', assimetria ' + gexFmt(mo.assim, 2) + ', curtose em excesso ' + gexFmt(mo.curt, 2) + '. Barras que acompanham a curva sugerem distribuição próxima da normal.';
  const csv = gnvCsv([['de', 'até', 'frequência', 'esperada pela normal']].concat(bins.map((b) => [b.lo, b.hi, b.n, xs.length * w * Math.exp(-Math.pow(((b.lo + b.hi) / 2 - mu) / dp, 2) / 2) / (dp * Math.sqrt(2 * Math.PI))])));
  return gnvFinal(ctx, g, xs.length, { csv: csv, csvNome: 'histograma-normal-' + gnvArq(num.nome) + '.csv' });
}

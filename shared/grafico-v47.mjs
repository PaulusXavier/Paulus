// Gráficos novos de tabelas (v0.47): previsão (tendência linear com faixa de 95%), barras divergentes (acima/abaixo de uma referência),
// cronograma de atividades (Gantt) e ranking ao longo do tempo (bump chart), feitos inteiramente no aparelho: sem IA, sem rede, sem armazenamento.
// FONTE ÚNICA: navegador (via build) e testes. Nomes com prefixo "gv7"/"GV7".
//
//   graficoV47EhPedido(texto)             -> true se o texto pede um dos tipos deste módulo
//   graficoV47Responder(texto, tabelaCsv) -> { tipo:'grafico', texto, svg, grafico, csv } ou null (deixa para os outros gráficos)
//   graficoV47SVG(g)                      -> desenha o gráfico montado (g = resposta.grafico)
//
// Reaproveita a leitura de pedidos do agrupamento (tabela-agrupar.mjs): colunas, filtros ("onde idade >= 60"), datas ("por mês"), faixas e top N.
// Colunas que identificam pessoas (pii/id) nunca viram rótulo.
import { psiLerTabela, psiNorm } from './psicometria.mjs';
import { agruparDados, agruparIndices, agruparMinimo, agruparProtecao, agruparUsadosTxt } from './tabela-agrupar.mjs';
import { gexXml, gexFin, gexFmt, gexN, gexCorta, gexEscala, gexTxt, gexLegenda, gexMontar, gexTopo, gexEixos, gexCor, gexLimites, GEX_PAL, GEX_CINZA } from './grafico-extra-svg.mjs';
import { gnvTcrit } from './grafico-novos.mjs';

const gv7Norm = (s) => psiNorm(String(s == null ? '' : s)).replace(/\s+/g, ' ');
const GV7_AVISO = 'A base não saiu deste aparelho e não consumiu cota de IA.';
const GV7_MAX_PERIODOS = 120, GV7_MAX_BARRAS = 30, GV7_MAX_GANTT = 30, GV7_MAX_RANK_PER = 24, GV7_MAX_RANK_GRUPOS = 8;

// ------------------------------------------------------------------ detecção
const GV7_TIPOS = [
  ['previsao', /\b(?:previsao|projecao|forecast)\b/],
  ['divergente', /\bbarras? divergentes?\b|\bgraficos? (?:de )?divergentes?\b|\bgraficos? de desvios? (?:em relacao )?(?:a|ao|da|do) (?:media|meta|referencia)\b|\bacima e abaixo d[aeo] (?:media|meta|referencia)\b/],
  ['gantt', /\bgantt\b|\bcronograma de atividades\b|\blinha do tempo de atividades\b|\bgrafico de cronograma\b/],
  ['bump', /\bbump ?(?:chart|graph|plot)?\b|\bgrafico de ranking\b|\branking ao longo do tempo\b|\bevolucao (?:do )?ranking\b|\bposicao ao longo do tempo\b/]
];
function gv7Tipo(n) {
  for (let i = 0; i < GV7_TIPOS.length; i++) {
    if (!GV7_TIPOS[i][1].test(n)) continue;
    // "previsão do tempo" ou "previsão de gastos" sem palavra de gráfico não é pedido de gráfico
    if (GV7_TIPOS[i][0] === 'previsao' && !/\b(?:graficos?|linhas?|tendencia|serie temporal|series temporais|plot)\b|\b(?:previsao|projecao) de (?:contagem|soma|media|total|quantidade|registros|atendimentos)\b/.test(n)) return null;
    return GV7_TIPOS[i][0];
  }
  return null;
}
export function graficoV47EhPedido(texto) { return !!gv7Tipo(gv7Norm(texto)); }

// pedido sem as palavras do tipo, da referência e do horizonte: o agrupamento só vê colunas, funções, filtros e datas
function gv7Limpar(texto) {
  return String(texto == null ? '' : texto)
    .replace(/\b(?:gr[aá]ficos?|plots?)\s+(?:de|do|da)\s+/gi, ' ')
    .replace(/\b(?:barras?\s+divergentes?|gr[aá]ficos?\s+(?:de\s+)?divergentes?|gr[aá]ficos?\s+de\s+desvios?\s+(?:em\s+rela[cç][aã]o\s+)?(?:a|ao|da|do)\s+(?:m[eé]dia|meta|refer[eê]ncia)|acima\s+e\s+abaixo\s+d[aeo]\s+(?:m[eé]dia|meta|refer[eê]ncia)|previs[aã]o|proje[cç][aã]o|forecast|gantt|bump(?:\s+(?:chart|graph|plot))?|cronograma(?:\s+de\s+atividades)?|linha\s+do\s+tempo\s+de\s+atividades|gr[aá]fico\s+de\s+ranking|ranking\s+ao\s+longo\s+do\s+tempo|evolu[cç][aã]o\s+(?:do\s+)?ranking|posi[cç][aã]o\s+ao\s+longo\s+do\s+tempo)\b/gi, ' ')
    .replace(/\b(?:pr[oó]xim[oa]s?|mais|por)\s+\d{1,2}\s+(?:meses|m[eê]s|anos|ano|trimestres?|semestres?|semanas?|dias?|per[ií]odos?)\b/gi, ' ')
    .replace(/\b(?:refer[eê]ncia|meta|base)\s*(?:de|=|:|em)?\s*-?\d+(?:[.,]\d+)?/gi, ' ')
    .replace(/\s+/g, ' ').trim();
}

// ------------------------------------------------------------------ respostas
function gv7Resp(texto, g, extra) {
  return Object.assign({
    tipo: 'grafico', analise: g ? g.tipo : 'grafico', texto: texto, sensivel: true, fontes: [],
    avisos: ['A tabela foi processada neste aparelho; não foi enviada à IA nem à rede.'], pergunta: '', docs: []
  }, g ? { svg: graficoV47SVG(g), grafico: g } : {}, extra || {});
}
// tipos que desenham o que o agrupamento já protegeu (grupos pequenos já saíram do cálculo); o cronograma (gantt) não
const GV7_TIPOS_AD = ['previsao', 'divergente', 'bump'];
function gv7Final(ctx, g, usados, extra) {
  if (ctx.min && !g.protegido && GV7_TIPOS_AD.indexOf(g.tipo) >= 0) { const pr = agruparProtecao(ctx.ad); if (pr) { g.protegido = pr.protegido; g.notas = (g.notas || []).concat(pr.notas); } }
  const aviso = [].concat(g.notas || [], ctx.usaAd && ctx.esp && ctx.esp.avisos ? ctx.esp.avisos : []).filter(Boolean);
  const texto = 'Criei localmente o gráfico “' + g.titulo + '”. ' + (g.descr || '') + '\n\n' + (ctx.filtroTxt ? 'Filtro: ' + ctx.filtroTxt + '. ' : '') +
    agruparUsadosTxt(usados, ctx.total, g.protegido) + '.' + (aviso.length ? ' ' + aviso.join(' ') : '') + '\n\n' + GV7_AVISO;
  const r = gv7Resp(texto, g, extra || {});
  return r.svg ? r : gv7Resp('Não consegui desenhar esse gráfico com os dados da tabela.', null);
}
const gv7Num = (v) => String(Math.round(v * 100) / 100).replace('.', ',');
const gv7Csv = (linhas) => '\ufeff' + linhas.map((l) => l.map((c) => { const t = typeof c === 'number' ? gv7Num(c) : String(c == null ? '' : c); return /[;"\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; }).join(';')).join('\r\n') + '\r\n';
const gv7Sinal = (v, dec) => (v > 0 ? '+' : v < 0 ? '−' : '') + gexFmt(Math.abs(v), dec == null ? 1 : dec);
const gv7Uteis = (tabela) => tabela.colunas.filter((c) => !c.pii && !c.id);
const gv7Um = (ctx) => { const a = ctx.ad; if (!a || a.semColunas || a.erro || !a.r || a.r.vazio) return null; const d = a.r.dados; return d && d.kind === '1d' && d.series && d.series.length ? d : null; };
const gv7Dois = (ctx) => { const a = ctx.ad; if (!a || a.semColunas || a.erro || !a.r || a.r.vazio) return null; const d = a.r.dados; return d && d.kind === '2d' && d.grade && d.grade.length ? d : null; };
const gv7Usados = (ctx) => (ctx.ad && ctx.ad.r ? ctx.ad.r.usados : ctx.total);
function gv7Pede(ctx, rot, ex) {
  if (ctx.ad && ctx.ad.r && ctx.ad.r.vazio) return gv7Resp('Nenhum registro atende ao pedido.' + (ctx.filtroTxt ? ' Filtro: ' + ctx.filtroTxt + '.' : ''), null);
  return gv7Resp('Diga como agrupar para o ' + rot + ' (exemplo: “' + ex + '”).', null);
}

export function graficoV47Responder(texto, conteudoTabela) {
  const n = gv7Norm(texto), tipo = gv7Tipo(n);
  if (!tipo || !conteudoTabela || !String(conteudoTabela).trim()) return null;
  const tabela = psiLerTabela(String(conteudoTabela), { leve: true }); if (!tabela) return null;
  const usaAd = tipo !== 'gantt', limpo = gv7Limpar(texto); let ad = null;
  if (usaAd) { try { ad = agruparDados(limpo, tabela); } catch (e) { ad = null; } }
  if (ad && ad.erro) return gv7Resp(ad.erro, null);
  const esp = ad ? ad.esp : null, filtroTxt = esp && esp.filtros.length ? esp.filtros.map((x) => x.texto).join(' e ') : '';
  const ctx = { tabela: tabela, n: n, texto: texto, limpo: limpo, tipo: tipo, ad: ad, esp: esp, filtroTxt: filtroTxt, total: tabela.n, usaAd: usaAd, idx: esp ? agruparIndices(esp, tabela.n) : null, min: agruparMinimo(texto) };
  if (ctx.idx && !ctx.idx.length) return gv7Resp('Nenhum registro atende ao pedido. Filtro: ' + filtroTxt + '.', null);
  const fun = { previsao: gv7Previsao, divergente: gv7Divergente, gantt: gv7Gantt, bump: gv7Bump }[tipo];
  try { return fun(ctx); } catch (e) { return gv7Resp('Não consegui montar esse gráfico com os dados da tabela.', null); }
}

// ------------------------------------------------------------------ previsão (reta de mínimos quadrados e faixa de previsão de 95%)
// próximos rótulos de período (mês, ano); sem padrão conhecido, +1, +2...
function gv7Proximos(rots, k) {
  const ult = String(rots[rots.length - 1]).trim(), out = []; let m;
  const dois = (v) => (v < 10 ? '0' : '') + v;
  if ((m = /^(\d{4})-(\d{1,2})$/.exec(ult))) { let a = +m[1], me = +m[2]; for (let i = 0; i < k; i++) { me++; if (me > 12) { me = 1; a++; } out.push(a + '-' + dois(me)); } return out; }
  if ((m = /^(\d{1,2})\/(\d{4})$/.exec(ult))) { let a = +m[2], me = +m[1]; for (let i = 0; i < k; i++) { me++; if (me > 12) { me = 1; a++; } out.push(dois(me) + '/' + a); } return out; }
  if ((m = /^(\d{4})$/.exec(ult))) { for (let i = 1; i <= k; i++) out.push(String(+m[1] + i)); return out; }
  for (let i = 1; i <= k; i++) out.push('+' + i);
  return out;
}
export function gv7Reta(pts) {
  const n = pts.length; let sx = 0, sy = 0; pts.forEach((p) => { sx += p[0]; sy += p[1]; });
  const mx = sx / n, my = sy / n; let sxx = 0, sxy = 0, syy = 0; pts.forEach((p) => { sxx += (p[0] - mx) * (p[0] - mx); sxy += (p[0] - mx) * (p[1] - my); syy += (p[1] - my) * (p[1] - my); });
  const b = sxy / sxx, a = my - b * mx; let rss = 0; pts.forEach((p) => { const e = p[1] - (a + b * p[0]); rss += e * e; });
  const s = Math.sqrt(rss / (n - 2)), t = gnvTcrit(n - 2);
  return { n: n, a: a, b: b, s: s, mx: mx, sxx: sxx, r2: syy > 0 ? 1 - rss / syy : 1, y: (i) => a + b * i, meia: (i) => t * s * Math.sqrt(1 + 1 / n + (i - mx) * (i - mx) / sxx) };
}
function gv7Previsao(ctx) {
  const d = gv7Um(ctx); if (!d) return gv7Pede(ctx, 'gráfico de previsão', 'previsão de contagem por mês');
  if (!d.natural) return gv7Resp('A previsão precisa de uma sequência: por mês, trimestre, ano, semana ou uma coluna numérica. Exemplo: “previsão de contagem por mês”.', null);
  const hm = /\b(?:proximos?|proximas?|mais|por)\s+(\d{1,2})\s+(?:meses|mes|anos|ano|trimestres?|semestres?|semanas?|dias?|periodos?)\b/.exec(ctx.n), notas = [];
  let k = hm ? Math.max(1, Math.min(12, +hm[1])) : 3; if (hm && +hm[1] > 12) notas.push('Limitei a projeção a 12 períodos.');
  let rots = d.rotulos.map(String), vals = d.series[0].valores.slice();
  if (rots.length > GV7_MAX_PERIODOS) { rots = rots.slice(-GV7_MAX_PERIODOS); vals = vals.slice(-GV7_MAX_PERIODOS); notas.push('Usei só os últimos ' + GV7_MAX_PERIODOS + ' períodos.'); }
  const pts = []; vals.forEach((v, i) => { if (gexFin(v)) pts.push([i, v]); });
  if (pts.length < 4) return gv7Resp('Preciso de pelo menos 4 períodos com valor para traçar uma tendência (achei ' + pts.length + ').', null);
  const R = gv7Reta(pts), nObs = rots.length, nome = String(d.series[0].nome), naoNeg = pts.every((p) => p[1] >= 0), cl = (v) => (naoNeg && v < 0 ? 0 : v);
  const fut = gv7Proximos(rots, k).map((r, j) => { const i = nObs + j, y = R.y(i), h = R.meia(i); return { rot: r, y: cl(y), lo: cl(y - h), hi: y + h }; });
  const anc = { y: cl(R.y(nObs - 1)), lo: cl(R.y(nObs - 1) - R.meia(nObs - 1)), hi: R.y(nObs - 1) + R.meia(nObs - 1) };
  if (naoNeg && fut.some((f) => R.y(nObs + fut.indexOf(f)) < 0)) notas.push('A reta cairia abaixo de zero; mostrei zero como piso.');
  if (R.r2 < 0.3) notas.push('A reta explica pouco da variação (R² baixo): a projeção é pouco confiável.');
  if (pts.length < 8) notas.push('Poucos períodos (' + pts.length + '): a faixa de 95% fica larga.');
  const g = { tipo: 'previsao', titulo: 'Tendência e previsão: ' + nome + ' por ' + String((ctx.ad.r.cab && ctx.ad.r.cab[0]) || 'período').replace(/ \(.*$/, ''), yNome: nome,
    cats: rots.concat(fut.map((f) => f.rot)), obs: vals.map((v) => (gexFin(v) ? v : null)), ajuste: rots.map((_, i) => cl(R.y(i))), fut: fut, anc: anc, nObs: nObs, inclinacao: R.b, r2: R.r2,
    notas: notas.concat(['Reta de mínimos quadrados sobre os períodos observados; a faixa é o intervalo de previsão de 95% (t de Student). Supõe tendência linear e erros independentes: é uma projeção, não uma garantia.']), sub: ctx.filtroTxt || '' };
  const u = fut[fut.length - 1];
  g.descr = 'Tendência de ' + gv7Sinal(R.b, 2) + ' por período (R² = ' + gexFmt(R.r2, 2) + ', ' + pts.length + ' períodos). Para ' + u.rot + ': cerca de ' + gexFmt(u.y, 1) + ' (faixa de 95%: ' + gexFmt(u.lo, 1) + ' a ' + gexFmt(u.hi, 1) + ').';
  const csv = gv7Csv([['Período', 'Observado', 'Tendência', 'Projeção', 'Limite inferior (95%)', 'Limite superior (95%)']]
    .concat(rots.map((r, i) => [r, gexFin(vals[i]) ? vals[i] : '', cl(R.y(i)), '', '', '']), fut.map((f) => [f.rot, '', '', f.y, f.lo, f.hi])));
  return gv7Final(ctx, g, gv7Usados(ctx), { csv: csv, csvNome: 'previsao.csv' });
}

// ------------------------------------------------------------------ barras divergentes
function gv7Divergente(ctx) {
  const d = gv7Um(ctx); if (!d) return gv7Pede(ctx, 'gráfico divergente', 'barras divergentes de média de idade por bairro');
  const nome = String(d.series[0].nome), notas = [];
  let par = d.rotulos.map((r, i) => [String(r), d.series[0].valores[i]]).filter((p) => gexFin(p[1]));
  if (par.length < 2) return gv7Resp('Preciso de pelo menos 2 categorias com valor para comparar com a referência.', null);
  const rm = /\b(?:referencia|meta|base)\s*(?:de|=|:|em)?\s*(-?\d+(?:[.,]\d+)?)/.exec(ctx.n);
  let ref, refTxt;
  if (rm) { ref = parseFloat(rm[1].replace(',', '.')); refTxt = 'referência informada: ' + gexFmt(ref, 2); }
  else { ref = par.reduce((s, p) => s + p[1], 0) / par.length; refTxt = 'média das categorias: ' + gexFmt(ref, 2); notas.push('Sem referência no pedido, usei a média simples das categorias. Para outra, escreva “referência 40”.'); }
  if (par.length > GV7_MAX_BARRAS) { par = par.slice().sort((a, b) => Math.abs(b[1] - ref) - Math.abs(a[1] - ref)).slice(0, GV7_MAX_BARRAS); notas.push('Mostrei as ' + GV7_MAX_BARRAS + ' categorias mais distantes da referência.'); }
  par.sort((a, b) => b[1] - a[1]);
  const itens = par.map((p) => ({ rot: p[0], v: p[1], dev: p[1] - ref })), acima = itens.filter((x) => x.dev > 0).length, abaixo = itens.filter((x) => x.dev < 0).length;
  const g = { tipo: 'divergente', titulo: nome + ' por ' + String((ctx.ad.r.cab && ctx.ad.r.cab[0]) || 'categoria').replace(/ \(.*$/, '') + ' em relação à referência', itens: itens, ref: ref, refTxt: refTxt, yNome: nome, notas: notas, sub: (ctx.filtroTxt ? ctx.filtroTxt + ' · ' : '') + refTxt };
  g.descr = acima + ' acima e ' + abaixo + ' abaixo da referência (' + refTxt + '). Maior: ' + itens[0].rot + ' (' + gv7Sinal(itens[0].dev, 2) + '); menor: ' + itens[itens.length - 1].rot + ' (' + gv7Sinal(itens[itens.length - 1].dev, 2) + ').';
  const csv = gv7Csv([['Categoria', nome, 'Referência', 'Diferença']].concat(itens.map((x) => [x.rot, x.v, ref, x.dev])));
  return gv7Final(ctx, g, gv7Usados(ctx), { csv: csv, csvNome: 'divergente.csv' });
}

// ------------------------------------------------------------------ cronograma (Gantt)
function gv7Data(s) {
  const t = String(s == null ? '' : s).trim(); let m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/.exec(t), d, me, a;
  if (m) { d = +m[1]; me = +m[2]; a = +m[3]; if (a < 100) a += 2000; } else if ((m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t))) { a = +m[1]; me = +m[2]; d = +m[3]; } else return null;
  if (me < 1 || me > 12 || d < 1 || d > 31 || a < 1900 || a > 2200) return null;
  const ms = Date.UTC(a, me - 1, d); const dt = new Date(ms); if (dt.getUTCDate() !== d) return null;
  return Math.round(ms / 86400000);
}
const gv7DiaTxt = (dias) => { const dt = new Date(dias * 86400000), p = (v) => (v < 10 ? '0' : '') + v; return p(dt.getUTCDate()) + '/' + p(dt.getUTCMonth() + 1) + '/' + dt.getUTCFullYear(); };
const gv7EhDataCol = (c) => { if (c.tipo !== 'cat') return false; const v = c.valores.filter((x) => x != null); return v.length > 0 && v.filter((s) => gv7Data(s) != null).length >= v.length * 0.7; };
function gv7Gantt(ctx) {
  const uteis = gv7Uteis(ctx.tabela), datas = uteis.filter(gv7EhDataCol);
  if (datas.length < 2) return gv7Resp('O cronograma precisa de duas colunas de datas: início e fim (exemplo: “Início” e “Fim”, em dd/mm/aaaa). A tabela tem ' + datas.length + '.', null);
  const ini = datas.filter((c) => /(^| )(inicio|inicial|abertura|comeco|partida|entrada|admissao|de)( |$)/.test(c.norm || ''))[0] || datas[0];
  const fim = datas.filter((c) => c !== ini && /(^| )(fim|final|termino|encerramento|conclusao|prazo|limite|chegada|saida|ate)( |$)/.test(c.norm || ''))[0] || datas.filter((c) => c !== ini)[0];
  const rot = uteis.filter((c) => c.tipo === 'cat' && !gv7EhDataCol(c) && c.nUnicos >= 2)[0] || null, idx = ctx.idx || ctx.tabela.colunas[0].valores.map((_, i) => i);
  let linhas = [], descartadas = 0;
  idx.forEach((i) => {
    const a = gv7Data(ini.valores[i]), b = gv7Data(fim.valores[i]);
    if (a == null || b == null || b < a) { descartadas++; return; }
    linhas.push({ rot: rot && rot.valores[i] != null ? String(rot.valores[i]) : 'Linha ' + (i + 1), a: a, b: b });
  });
  if (!linhas.length) return gv7Resp('Nenhuma linha tem início e fim válidos (o fim não pode vir antes do início).', null);
  const usados = linhas.length, notas = [];
  if (descartadas) notas.push(descartadas + ' linha(s) ficaram de fora por data vazia, inválida ou fim antes do início.');
  linhas.sort((x, y) => x.a - y.a || x.b - y.b);
  if (linhas.length > GV7_MAX_GANTT) { linhas = linhas.slice(0, GV7_MAX_GANTT); notas.push('Mostrei as ' + GV7_MAX_GANTT + ' primeiras atividades por data de início.'); }
  if (!rot) notas.push('Sem coluna de nomes das atividades, as linhas foram numeradas.');
  const lo = Math.min.apply(null, linhas.map((l) => l.a)), hi = Math.max.apply(null, linhas.map((l) => l.b));
  const g = { tipo: 'gantt', titulo: 'Cronograma' + (rot ? ': ' + rot.nome : ''), linhas: linhas, lo: lo, hi: hi, colIni: ini.nome, colFim: fim.nome, notas: notas.concat(['Início = “' + ini.nome + '”; fim = “' + fim.nome + '”.']), sub: ctx.filtroTxt || '' };
  const longa = linhas.slice().sort((x, y) => (y.b - y.a) - (x.b - x.a))[0];
  g.descr = linhas.length + ' atividade(s), de ' + gv7DiaTxt(lo) + ' a ' + gv7DiaTxt(hi) + ' (' + (hi - lo + 1) + ' dias). Mais longa: ' + longa.rot + ' (' + (longa.b - longa.a + 1) + ' dias).';
  const csv = gv7Csv([['Atividade', 'Início', 'Fim', 'Dias']].concat(linhas.map((l) => [l.rot, gv7DiaTxt(l.a), gv7DiaTxt(l.b), l.b - l.a + 1])));
  return gv7Final(ctx, g, usados, { csv: csv, csvNome: 'cronograma.csv' });
}

// ------------------------------------------------------------------ ranking ao longo do tempo (bump chart)
function gv7Bump(ctx) {
  const d = gv7Dois(ctx); if (!d) return gv7Pede(ctx, 'ranking ao longo do tempo', 'ranking ao longo do tempo de contagem por mês e bairro');
  if (!d.naturalL) return gv7Resp('O ranking ao longo do tempo precisa que a primeira coluna seja uma sequência (mês, trimestre, ano). Exemplo: “ranking ao longo do tempo de contagem por mês e bairro”.', null);
  const notas = []; let per = d.linhas.map(String), grade = d.grade.map((l) => l.slice());
  if (per.length < 3) return gv7Resp('Preciso de pelo menos 3 períodos para mostrar uma evolução (achei ' + per.length + ').', null);
  if (per.length > GV7_MAX_RANK_PER) { per = per.slice(-GV7_MAX_RANK_PER); grade = grade.slice(-GV7_MAX_RANK_PER); notas.push('Usei só os últimos ' + GV7_MAX_RANK_PER + ' períodos.'); }
  let cols = d.colunas.map((nm, j) => ({ nome: String(nm), j: j, total: grade.reduce((s, l) => s + (gexFin(l[j]) ? l[j] : 0), 0) }));
  if (cols.length < 2) return gv7Resp('Preciso de pelo menos 2 grupos para comparar posições.', null);
  if (cols.length > GV7_MAX_RANK_GRUPOS) { cols.sort((a, b) => b.total - a.total); cols = cols.slice(0, GV7_MAX_RANK_GRUPOS); notas.push('Mostrei os ' + GV7_MAX_RANK_GRUPOS + ' grupos com maior total (de ' + d.colunas.length + ').'); }
  cols.sort((a, b) => a.j - b.j);
  const C = cols.length, pos = cols.map(() => per.map(() => null)), vlr = cols.map((c) => per.map((_, t) => (gexFin(grade[t][c.j]) ? grade[t][c.j] : null)));
  per.forEach((_, t) => {
    cols.forEach((c, a) => {
      const v = vlr[a][t]; if (v == null) return; let r = 1;
      cols.forEach((c2, b) => { const w = vlr[b][t]; if (b === a || w == null) return; if (w > v || (w === v && b < a)) r++; });
      pos[a][t] = r;
    });
  });
  const itens = cols.map((c, a) => ({ nome: c.nome, pos: pos[a], val: vlr[a] }));
  const sobe = itens.map((it) => { const p = it.pos.filter((x) => x != null); return { nome: it.nome, ganho: p.length > 1 ? p[0] - p[p.length - 1] : 0 }; }).sort((a, b) => b.ganho - a.ganho);
  const nomeVal = String(d.valNome || (d.fun && d.fun.nome) || 'valor');
  const g = { tipo: 'bump', titulo: 'Ranking ao longo do tempo: ' + (d.fun && d.fun.rot ? d.fun.rot + ' ' : '') + nomeVal, periodos: per, itens: itens, notas: notas.concat(['Posição 1 = maior valor no período, entre os ' + C + ' grupos mostrados; empate fica na ordem das colunas.']), sub: ctx.filtroTxt || '' };
  g.descr = (sobe[0].ganho > 0 ? sobe[0].nome + ' subiu ' + sobe[0].ganho + ' posição(ões) do primeiro ao último período' : 'Nenhum grupo subiu no ranking') + (sobe[sobe.length - 1].ganho < 0 ? '; ' + sobe[sobe.length - 1].nome + ' caiu ' + (-sobe[sobe.length - 1].ganho) + '.' : '.');
  const csv = gv7Csv([['Período'].concat(itens.map((it) => it.nome + ' (posição)'), itens.map((it) => it.nome + ' (valor)'))].concat(per.map((p, t) => [p].concat(itens.map((it) => (it.pos[t] == null ? '' : it.pos[t])), itens.map((it) => (it.val[t] == null ? '' : it.val[t]))))));
  return gv7Final(ctx, g, gv7Usados(ctx), { csv: csv, csvNome: 'ranking.csv' });
}

// ------------------------------------------------------------------ desenho (SVG)
const gv7Tit = (t) => '<title>' + gexXml(t) + '</title>';
export function graficoV47SVG(g) {
  if (!g) return '';
  try { return ({ previsao: gv7SvgPrevisao, divergente: gv7SvgDivergente, gantt: gv7SvgGantt, bump: gv7SvgBump }[g.tipo] || (() => ''))(g); } catch (e) { return ''; }
}
function gv7SvgPrevisao(g) {
  const nObs = g.nObs, n = g.cats.length, vals = [];
  g.obs.forEach((v) => { if (gexFin(v)) vals.push(v); }); g.ajuste.forEach((v) => vals.push(v)); g.fut.forEach((f) => vals.push(f.y, f.lo, f.hi)); vals.push(g.anc.lo, g.anc.hi);
  const lim = gexLimites(vals, 0.08), lg = gexLegenda(['Observado', 'Tendência linear', 'Projeção e faixa de 95%'], 76, [GEX_PAL[0], GEX_CINZA, GEX_PAL[1]]);
  const E = gexEixos({ cats: g.cats, ylo: lim[0], yhi: lim[1], top: gexTopo(lg) + 8, H: 560, yNome: g.yNome }), X = E.x, Y = E.y;
  let s = lg.s + E.s;
  const sep = (X(nObs - 1) + X(nObs)) / 2;
  s += '<line x1="' + gexN(sep) + '" y1="' + E.top + '" x2="' + gexN(sep) + '" y2="' + gexN(E.bottom) + '" stroke="#90a4ae" stroke-dasharray="5 4"/>' + gexTxt(sep + 6, E.top + 12, 'previsão →', 'small');
  const faixa = [[nObs - 1, g.anc]].concat(g.fut.map((f, j) => [nObs + j, f])), cima = faixa.map((p) => gexN(X(p[0])) + ',' + gexN(Y(p[1].hi))), baixo = faixa.slice().reverse().map((p) => gexN(X(p[0])) + ',' + gexN(Y(p[1].lo)));
  s += '<polygon points="' + cima.concat(baixo).join(' ') + '" fill="' + GEX_PAL[1] + '" opacity="0.16"/>';
  const reta = g.ajuste.map((v, i) => [X(i), Y(v)]).concat(g.fut.map((f, j) => [X(nObs + j), Y(f.y)]));
  s += '<polyline points="' + reta.map((p) => gexN(p[0]) + ',' + gexN(p[1])).join(' ') + '" fill="none" stroke="' + GEX_CINZA + '" stroke-width="2" stroke-dasharray="7 5"/>';
  let seg = []; const fecha = () => { if (seg.length > 1) s += '<polyline points="' + seg.join(' ') + '" fill="none" stroke="' + GEX_PAL[0] + '" stroke-width="2.6"/>'; seg = []; };
  g.obs.forEach((v, i) => { if (v == null) fecha(); else seg.push(gexN(X(i)) + ',' + gexN(Y(v))); }); fecha();
  g.obs.forEach((v, i) => { if (v != null) s += '<circle cx="' + gexN(X(i)) + '" cy="' + gexN(Y(v)) + '" r="3.6" fill="' + GEX_PAL[0] + '">' + gv7Tit(g.cats[i] + ': ' + gexFmt(v, 2)) + '</circle>'; });
  g.fut.forEach((f, j) => {
    const x = X(nObs + j), y = Y(f.y);
    s += '<circle cx="' + gexN(x) + '" cy="' + gexN(y) + '" r="4.4" fill="#fff" stroke="' + GEX_PAL[1] + '" stroke-width="2.4">' + gv7Tit(f.rot + ': ' + gexFmt(f.y, 1) + ' (95%: ' + gexFmt(f.lo, 1) + ' a ' + gexFmt(f.hi, 1) + ')') + '</circle>' + gexTxt(x, y - 10, gexFmt(f.y, 1), 'val', 'middle');
  });
  return gexMontar(g, E.H, s);
}
function gv7SvgDivergente(g) {
  const n = g.itens.length, rh = n > 18 ? 20 : 26, lg = gexLegenda(['Acima da referência', 'Abaixo da referência'], 76, [GEX_PAL[0], GEX_PAL[1]]), top = gexTopo(lg) + 18, x0 = 300, x1 = 850;
  let m = 0; g.itens.forEach((it) => { m = Math.max(m, Math.abs(it.dev)); }); const ex = gexEscala(-(m || 1), m || 1, 6), X = (v) => x0 + (v - ex.lo) / (ex.hi - ex.lo) * (x1 - x0), bottom = top + n * rh + 6, H = bottom + 56;
  let s = lg.s;
  ex.ticks.forEach((t) => { s += '<line class="grid" x1="' + gexN(X(t)) + '" y1="' + (top - 6) + '" x2="' + gexN(X(t)) + '" y2="' + gexN(bottom) + '"/>' + gexTxt(X(t), bottom + 17, t === 0 ? 'ref.' : gv7Sinal(t, 2), 'small', 'middle'); });
  s += gexTxt((x0 + x1) / 2, bottom + 38, 'Diferença em relação à referência (' + g.yNome + ')', 'label', 'middle');
  g.itens.forEach((it, i) => {
    const y = top + i * rh, h = rh - 6, xa = X(0), xb = X(it.dev), cor = it.dev >= 0 ? GEX_PAL[0] : GEX_PAL[1];
    s += gexTxt(20, y + h / 2 + 4, gexCorta(it.rot, 28), n > 18 ? 'small' : 'label') + '<rect x="' + gexN(Math.min(xa, xb)) + '" y="' + y + '" width="' + gexN(Math.max(1, Math.abs(xb - xa))) + '" height="' + h + '" fill="' + cor + '">' + gv7Tit(it.rot + ': ' + gexFmt(it.v, 2) + ' (' + gv7Sinal(it.dev, 2) + ')') + '</rect>';
    s += it.dev >= 0 ? gexTxt(xb + 5, y + h / 2 + 4, gexFmt(it.v, 1) + ' (' + gv7Sinal(it.dev, 1) + ')', 'val') : gexTxt(xb - 5, y + h / 2 + 4, gexFmt(it.v, 1) + ' (' + gv7Sinal(it.dev, 1) + ')', 'val', 'end');
  });
  s += '<line class="axis" x1="' + gexN(X(0)) + '" y1="' + (top - 6) + '" x2="' + gexN(X(0)) + '" y2="' + gexN(bottom) + '"/>';
  return gexMontar(g, H, s);
}
function gv7SvgGantt(g) {
  const n = g.linhas.length, rh = n > 20 ? 20 : 26, top = 84, x0 = 270, x1 = 925, span = Math.max(1, g.hi - g.lo + 1), X = (d) => x0 + (d - g.lo) / span * (x1 - x0), bottom = top + n * rh + 4, H = bottom + 50;
  let s = '';
  // marcas de tempo: o 1º dia de cada mês (ou de cada 3 meses / ano, conforme o período)
  const d0 = new Date(g.lo * 86400000), d1 = new Date(g.hi * 86400000), meses = (d1.getUTCFullYear() - d0.getUTCFullYear()) * 12 + d1.getUTCMonth() - d0.getUTCMonth() + 1, passo = meses <= 14 ? 1 : meses <= 36 ? 3 : 12;
  let a = d0.getUTCFullYear(), me = d0.getUTCMonth(); if (passo > 1) me = Math.floor(me / passo) * passo;
  for (let guard = 0; guard < 80; guard++) {
    const dia = Math.round(Date.UTC(a, me, 1) / 86400000);
    if (dia > g.hi) break;
    if (dia >= g.lo) { const x = X(dia); s += '<line class="grid" x1="' + gexN(x) + '" y1="' + (top - 6) + '" x2="' + gexN(x) + '" y2="' + gexN(bottom) + '"/>' + gexTxt(x, bottom + 17, (me < 9 ? '0' : '') + (me + 1) + '/' + String(a).slice(2), 'small', 'middle'); }
    me += passo; while (me > 11) { me -= 12; a++; }
  }
  s += gexTxt(x0, bottom + 38, 'De ' + gv7DiaTxt(g.lo) + ' a ' + gv7DiaTxt(g.hi), 'small');
  g.linhas.forEach((l, i) => {
    const y = top + i * rh, h = rh - 8, xa = X(l.a), xb = Math.max(xa + 3, X(l.b + 1)), dias = l.b - l.a + 1, txt = dias + ' d';
    if (i % 2 === 0) s = '<rect x="12" y="' + (y - 3) + '" width="936" height="' + rh + '" fill="#f4f7f9"/>' + s;
    s += gexTxt(20, y + h / 2 + 4, gexCorta(l.rot, 30), n > 20 ? 'small' : 'label') + '<rect x="' + gexN(xa) + '" y="' + y + '" width="' + gexN(xb - xa) + '" height="' + h + '" rx="3" fill="' + gexCor(0) + '">' + gv7Tit(l.rot + ': ' + gv7DiaTxt(l.a) + ' a ' + gv7DiaTxt(l.b) + ' (' + dias + ' dias)') + '</rect>';
    s += xb + 40 > 946 ? gexTxt(xb - 5, y + h / 2 + 4, txt, 'branco', 'end') : gexTxt(xb + 5, y + h / 2 + 4, txt, 'val');
  });
  return gexMontar(g, H, s);
}
function gv7SvgBump(g) {
  const P = g.periodos.length, C = g.itens.length, rh = Math.max(26, Math.min(44, Math.floor(400 / C))), top = 100, x0 = 190, x1 = 770, bottom = top + (C - 1) * rh, H = bottom + 76;
  const X = (t) => x0 + (P === 1 ? 0 : t / (P - 1) * (x1 - x0)), Y = (r) => top + (r - 1) * rh, passo = Math.max(1, Math.ceil(P / 12));
  let s = '';
  for (let r = 1; r <= C; r++) s += '<line class="grid" x1="' + x0 + '" y1="' + gexN(Y(r)) + '" x2="' + x1 + '" y2="' + gexN(Y(r)) + '"/>';
  g.periodos.forEach((p, t) => { if (t % passo === 0) s += gexTxt(X(t), bottom + 28, gexCorta(p, 10), 'small', 'middle'); });
  s += gexTxt(20, top - 22, 'Posição', 'small');
  g.itens.forEach((it, a) => {
    const cor = gexCor(a); let seg = [];
    const fecha = () => { if (seg.length > 1) s += '<polyline points="' + seg.join(' ') + '" fill="none" stroke="' + cor + '" stroke-width="3.4" stroke-linejoin="round"/>'; seg = []; };
    it.pos.forEach((r, t) => { if (r == null) fecha(); else seg.push(gexN(X(t)) + ',' + gexN(Y(r))); }); fecha();
    it.pos.forEach((r, t) => { if (r != null) s += '<circle cx="' + gexN(X(t)) + '" cy="' + gexN(Y(r)) + '" r="10" fill="' + cor + '">' + gv7Tit(it.nome + ' · ' + g.periodos[t] + ': posição ' + r + (it.val[t] != null ? ' (valor ' + gexFmt(it.val[t], 2) + ')' : '')) + '</circle>' + gexTxt(X(t), Y(r) + 4, String(r), 'branco', 'middle'); });
    const pri = it.pos.findIndex((r) => r != null), ult = (() => { for (let t = P - 1; t >= 0; t--) if (it.pos[t] != null) return t; return -1; })();
    if (pri >= 0 && pri === 0) s += gexTxt(x0 - 18, Y(it.pos[0]) + 4, gexCorta(it.nome, 22), 'label', 'end', ' style="fill:' + cor + ';font-weight:700"');
    if (ult === P - 1) s += gexTxt(x1 + 18, Y(it.pos[P - 1]) + 4, gexCorta(it.nome, 22), 'label', 'start', ' style="fill:' + cor + ';font-weight:700"');
  });
  return gexMontar(g, H, s);
}

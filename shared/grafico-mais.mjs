// Gráficos extras de tabelas, feitos inteiramente no aparelho: sem IA, sem rede, sem armazenamento.
// FONTE ÚNICA: navegador (via build) e testes. Nomes com prefixo "gmx"/"GMX" (no navegador os módulos viram um arquivo só).
//
//   graficoMaisEhPedido(texto)              -> true se o texto parece pedir gráfico
//   graficoMaisResponder(texto, tabelaCsv)  -> { tipo:'grafico', texto, svg, grafico, csv } ou null (deixa para graficoResponder)
//   graficoMaisSVG(g)                       -> desenha o gráfico montado (g = resposta.grafico)
//
// Reaproveita a leitura de pedidos do agrupamento (tabela-agrupar.mjs): as mesmas colunas, filtros ("onde idade >= 60"),
// datas ("por mês", "em 2026"), faixas ("faixas de 10"), top N e percentual valem aqui.
// Tipos: colunas agrupadas e empilhadas (também 100%), barras horizontais, linhas, áreas, pizza e rosca, histograma, Pareto,
// mapa de calor, boxplot (diagrama de caixa) e matriz de correlação.
// O graficoResponder (grafico.mjs) continua cuidando dos pedidos simples (barras, linha, pizza, histograma e dispersão sem recursos
// extras); este módulo só responde quando há recurso a mais ou um tipo que o outro não desenha.
import { psiLerTabela, psiNorm, psiMencoes, psiCorr } from './psicometria.mjs';
import { agruparDados, agruparIndices, agruparMinimo, agruparProtecao, agruparUsadosTxt } from './tabela-agrupar.mjs';
import { gexCsv } from './grafico-extra-svg.mjs';

const gmxNorm = (s) => psiNorm(String(s == null ? '' : s)).replace(/\s+/g, ' ');
const gmxXml = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const gmxFin = (x) => typeof x === 'number' && Number.isFinite(x);
const gmxFmt = (x, dec) => (gmxFin(x) ? Number(x).toLocaleString('pt-BR', { maximumFractionDigits: dec == null ? 2 : dec }) : '–');
const gmxN = (x) => String(Math.round(x * 100) / 100);
const gmxCorta = (s, n) => { const t = String(s == null ? '' : s); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const gmxSoma = (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; };
const GMX_PAL = ['#118DFF', '#12239E', '#E66C37', '#6B007B', '#E044A7', '#744EC2', '#D9B300', '#D64550'];
const GMX_CINZA = '#9aa7b0';
const GMX_MAX_CATS = 60, GMX_MAX_PONTOS = 400, GMX_MAX_SERIES = 8, GMX_MAX_BARRAS_H = 30, GMX_MAX_CAIXAS = 12, GMX_MAX_CALOR_L = 25, GMX_MAX_CALOR_C = 15, GMX_MAX_CORR = 12;
const GMX_AVISO = 'A base não saiu deste aparelho e não consumiu cota de IA.';

// ------------------------------------------------------------------ detecção

const GMX_PALAVRA = /\b(graficos?|grafica|graficas|plots?|boxplots?|box plots?|pareto|heatmaps?|histogramas?|diagramas? de caixa|caixa e bigode|mapas? de calor|correlograma|pizza|rosca|donut|setores|barras)\b/;
const GMX_FORMA = /\b(?:colunas|barras|linhas|areas?) (?:empilhad\w+|agrupad\w+)\b|\b(?:matriz|mapa) de correlac\w+|\barea empilhad\w+/;
export function graficoMaisEhPedido(texto) {
  const n = gmxNorm(texto);
  return !!n && (GMX_PALAVRA.test(n) || GMX_FORMA.test(n));
}
function gmxTipo(n) {
  if (/\bpareto\b/.test(n)) return 'pareto';
  if (/\b(boxplots?|box plots?|diagramas? de caixa|caixa e bigode|caixas e bigodes)\b/.test(n)) return 'boxplot';
  if (/\b(mapas? de calor|heatmaps?)\b/.test(n)) return 'calor';
  if (/\b(correlograma|matriz de correlac\w+|mapa de correlac\w+|grafico de correlac\w+)\b/.test(n)) return 'correlacao';
  if (/\b(rosca|donut|pizza|setores|circular)\b/.test(n)) return 'pizza';
  if (/\bhistogramas?\b/.test(n)) return 'histograma';
  // "% da linha" e "da coluna" são opções do agrupamento, não o tipo do gráfico
  const m = n.replace(/\b(?:da|de cada|por|na|sobre a|em relacao a) (?:linhas?|colunas?)\b/g, ' ');
  if (/\b(?:graficos? de areas?|areas? empilhadas?|em area)\b/.test(m)) return 'area';
  if (/\b(linha|linhas|serie temporal|series temporais|tendencia|evolucao)\b/.test(m)) return 'linha';
  if (/\b(?:graficos? de colunas?|colunas (?:agrupadas|empilhadas)|barras verticais|barras (?:agrupadas|empilhadas))\b/.test(m)) return 'colunas';
  return 'barras';
}
const gmxEmpilhado = (n) => /\b(empilhad\w*|stacked)\b/.test(n);
const gmxRosca = (n) => /\b(rosca|donut)\b/.test(n);
const GMX_ESPECIAIS = ['pareto', 'boxplot', 'calor', 'correlacao'];

// ------------------------------------------------------------------ resposta

function gmxResp(texto, g, extra) {
  return Object.assign({
    tipo: 'grafico', analise: g ? g.tipo : 'grafico', texto: texto, sensivel: true, fontes: [],
    avisos: ['A tabela foi processada neste aparelho; não foi enviada à IA nem à rede.'], pergunta: '', docs: []
  }, g ? { svg: graficoMaisSVG(g), grafico: g } : {}, extra || {});
}
function gmxSemDados(titulo, filtroTxt, usados, total) {
  return gmxResp('### ' + titulo + '\n\nNenhum registro atende ao pedido.' + (filtroTxt ? ' Filtro: ' + filtroTxt + '.' : '') + ' ' + usados + ' de ' + total + ' registros usados.\n\n' + GMX_AVISO, null);
}
function gmxExemplos(tabela) {
  const cols = tabela.colunas.filter((c) => !c.pii && !c.id), cats = cols.filter((c) => c.tipo === 'cat'), nums = cols.filter((c) => c.tipo === 'num');
  const ex = [];
  if (cats[0]) ex.push('“gráfico de barras de contagem por ' + cats[0].nome + '”');
  if (cats[0] && cats[1]) ex.push('“colunas empilhadas de ' + cats[0].nome + ' por ' + cats[1].nome + '”');
  if (cats[0] && cats[1]) ex.push('“mapa de calor de ' + cats[0].nome + ' por ' + cats[1].nome + '”');
  if (nums[0] && cats[0]) ex.push('“boxplot de ' + nums[0].nome + ' por ' + cats[0].nome + '”');
  if (cats[0]) ex.push('“pareto de ' + cats[0].nome + '”');
  if (nums.length > 1) ex.push('“matriz de correlação”');
  return ex.length ? '\n\nExemplos: ' + ex.join(', ') + '.' : '';
}

export function graficoMaisResponder(texto, conteudoTabela) {
  if (!graficoMaisEhPedido(texto)) return null;
  if (!conteudoTabela || !String(conteudoTabela).trim()) return null;
  const tabela = psiLerTabela(String(conteudoTabela), { leve: true });
  if (!tabela) return null;
  const n = gmxNorm(texto), tipo = gmxTipo(n), especial = GMX_ESPECIAIS.indexOf(tipo) >= 0;
  const ad = agruparDados(texto, tabela);
  if (ad && ad.erro) return gmxResp(ad.erro, null);
  const esp = ad ? ad.esp : null;
  const filtroTxt = esp && esp.filtros.length ? esp.filtros.map((x) => x.texto).join(' e ') : '';
  const semColunas = !ad || !!ad.semColunas;
  const idx = esp ? agruparIndices(esp, tabela.n) : null;
  const ctx = { tabela: tabela, n: n, texto: texto, tipo: tipo, ad: ad, esp: esp, filtroTxt: filtroTxt, idx: idx, total: tabela.n, min: agruparMinimo(texto) };

  if (tipo === 'correlacao') return gmxCorrelacao(ctx);
  if (tipo === 'histograma') {
    // sem recurso extra, o gráfico simples (grafico.mjs) já resolve
    if (semColunas && !filtroTxt) return null;
    if (!semColunas && !filtroTxt && ad.spec.dims.length === 0) return null;
    return gmxHistograma(ctx);
  }
  if (tipo === 'boxplot') return gmxBoxplot(ctx);

  if (semColunas) {
    if (!especial && !gmxRosca(n) && !gmxEmpilhado(n) && tipo !== 'area') return null;
    return gmxResp('Não entendi por qual coluna agrupar o gráfico.' + gmxExemplos(tabela), null);
  }
  const spec = ad.spec, r = ad.r;
  // pedido simples (uma coluna, sem filtro, data, faixa, top ou percentual): deixa para o gráfico simples
  const recursos = spec.dims.length === 2 || !!filtroTxt || spec.dims.some((d) => d.tipo === 'data' || d.tipo === 'faixa') || !!spec.top || !!spec.pct || spec.vals.length > 1;
  if (!especial && !gmxRosca(n) && !gmxEmpilhado(n) && tipo !== 'area' && !recursos) return null;
  if (r.vazio) return gmxSemDados(r.titulo, filtroTxt, r.usados, r.total);
  const d = r.dados;
  if (!d || d.kind === '0d') return gmxResp('Diga por qual coluna agrupar o gráfico (exemplo: “por ' + (spec.vals[0] ? 'sexo' : 'bairro') + '”).' + gmxExemplos(tabela), null);
  const g = gmxMontar(ctx, spec, r, d);
  if (g.erro) return gmxResp(g.erro, null);
  return gmxFinal(ctx, g, r);
}

function gmxFinal(ctx, g, r) {
  const pr = ctx.min ? agruparProtecao(ctx.ad) : null; if (pr) { g.protegido = pr.protegido; g.notas = (g.notas || []).concat(pr.notas); }
  const aviso = [].concat(g.notas || [], ctx.esp && ctx.esp.avisos ? ctx.esp.avisos : []).filter((a) => a && !(/^Como você não disse a função/.test(a) && /dispers|bolha|matriz|correla|violino|densidade|acumul|qq|boxplot|histograma/.test(String(g.tipo || '')))).filter(Boolean);
  const usados = agruparUsadosTxt(r.usados, r.total, g.protegido) + '.';
  const texto = 'Gráfico de ' + g.titulo.charAt(0).toLowerCase() + g.titulo.slice(1) + ' criado localmente. ' + (g.descr || '') + '\n\n' +
    (ctx.filtroTxt ? 'Filtro: ' + ctx.filtroTxt + '. ' : '') + usados + (aviso.length ? ' ' + aviso.join(' ') : '') + '\n\n' + GMX_AVISO;
  const extra = r.csvLinhas && r.csvLinhas.length ? { csv: ctx.ad.csv, csvNome: 'grafico-' + (gmxNorm(g.titulo).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'dados') + '.csv' } : {};
  return gmxResp(texto, g, extra);
}

// ------------------------------------------------------------------ montagem dos dados (agrupados)

function gmxOrdemPrimeira(primeira) {
  return primeira.map((p, i) => i).sort((a, b) => primeira[a] - primeira[b]);
}
function gmxReordenar(g, ord) {
  g.cats = ord.map((i) => g.cats[i]);
  g.series.forEach((s) => { s.valores = ord.map((i) => s.valores[i]); });
}

function gmxMontar(ctx, spec, r, d) {
  const tipo = ctx.tipo === 'barras' && d.kind === '2d' ? 'colunas' : ctx.tipo, notas = [];
  let g;
  if (d.kind === '1d') {
    g = { cats: d.rotulos.slice(), series: d.series.map((s) => ({ nome: s.nome, valores: s.valores.map((v) => (gmxFin(v) ? v : null)) })), xLabel: String(r.cab[0] || ''), yLabel: d.series.length === 1 ? d.series[0].nome : (d.valNome ? 'Valores' : 'Registros') };
  } else {
    const partes = String(r.cab[0] || '').split(' \\ ');
    let linhas = d.linhas.slice(), grade = d.grade.map((l) => l.slice()), cols = d.colunas.slice();
    let primeira = d.primeira;
    let aplicarPct = null;
    if (spec.pct && d.aditivo) aplicarPct = spec.pct === 'auto' ? 'linha' : spec.pct;
    if (aplicarPct) {
      const tl = grade.map((l) => gmxSoma(l.filter(gmxFin))), tc = cols.map((_, j) => gmxSoma(grade.map((l) => l[j]).filter(gmxFin))), tg = gmxSoma(tl);
      grade = grade.map((l, i) => l.map((v, j) => { if (!gmxFin(v)) return null; const b = aplicarPct === 'linha' ? tl[i] : aplicarPct === 'coluna' ? tc[j] : tg; return b > 0 ? v / b * 100 : null; }));
    }
    let ordCols = cols.map((_, j) => j);
    if (cols.length > GMX_MAX_SERIES && tipo !== 'calor') {
      const tot = cols.map((_, j) => gmxSoma(grade.map((l) => l[j]).filter(gmxFin)));
      ordCols = ordCols.sort((a, b) => tot[b] - tot[a]).slice(0, GMX_MAX_SERIES).sort((a, b) => a - b);
      notas.push('O gráfico mostra as ' + GMX_MAX_SERIES + ' maiores séries de ' + cols.length + '.');
    }
    g = {
      cats: linhas, primeira: primeira, xLabel: partes[0] || '', yLabel: aplicarPct ? 'Percentual' : (d.valNome ? (d.fun === 'contagem' ? 'Contagem' : d.fun === 'soma' ? 'Soma' : 'Valor') + ' de ' + d.valNome : 'Registros'),
      series: ordCols.map((j) => ({ nome: String(cols[j]), valores: grade.map((l) => l[j]) })), serieNome: partes[1] || '', grade: grade, colNomes: cols
    };
    if (aplicarPct) { g.unidade = '%'; notas.push('Percentual sobre o total ' + (aplicarPct === 'linha' ? 'de cada linha' : aplicarPct === 'coluna' ? 'de cada coluna' : 'geral') + '.'); }
  }
  g.titulo = r.titulo; g.tipo = tipo; g.fun = d.fun; g.aditivo = d.aditivo; g.notas = notas;
  g.sub = r.usados + ' de ' + r.total + ' registros' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '');
  g.dim2 = d.kind === '2d';
  const ordemNatural = d.kind === '1d' ? d.natural : d.naturalL;
  // linhas e áreas seguem a ordem de aparição das categorias (não a ordem por valor)
  if ((tipo === 'linha' || tipo === 'area') && !ordemNatural && !spec.ordem && !spec.top) {
    const prim = d.primeira; if (prim && prim.length === g.cats.length) gmxReordenar(g, gmxOrdemPrimeira(prim));
  }

  if (tipo === 'pizza') return gmxMontarPizza(ctx, g, d, spec);
  if (tipo === 'pareto') return gmxMontarPareto(ctx, g, d);
  if (tipo === 'calor') return gmxMontarCalor(ctx, g, d, spec);

  const limite = tipo === 'linha' || tipo === 'area' ? GMX_MAX_PONTOS : tipo === 'barras' ? GMX_MAX_BARRAS_H : GMX_MAX_CATS;
  if (g.cats.length > limite) {
    const totalCats = g.cats.length;
    g.cats = g.cats.slice(0, limite); g.series.forEach((s) => { s.valores = s.valores.slice(0, limite); });
    g.notas.push('O gráfico mostra as ' + limite + ' primeiras categorias de ' + (d.rotulos ? d.rotulos.length : totalCats) + '.');
  }
  g.series = g.series.filter((s) => s.valores.some(gmxFin));
  if (!g.series.length) return { erro: ctx.min && ctx.ad && ctx.ad.r && ctx.ad.r.protegido ? 'A proteção de privacidade (menos de ' + ctx.min + ' casos) deixou este gráfico sem nenhum valor para mostrar. Use uma divisão com grupos maiores (menos categorias ou um período mais longo).' : 'Não há valores para desenhar.' };
  g.empilhado = gmxEmpilhado(ctx.n) && g.series.length > 1 && tipo !== 'barras';
  if (g.empilhado && g.series.some((s) => s.valores.some((v) => gmxFin(v) && v < 0))) { g.empilhado = false; g.notas.push('Há valores negativos: desenhei sem empilhar.'); }
  if (g.empilhado && !g.aditivo && !g.unidade) { g.notas.push('Empilhar só faz sentido para contagem e soma; confira a leitura.'); }
  g.pct100 = g.empilhado && (/\b(100|cem)\s*%|\bpercentual|\bporcentagem|\bproporcao/.test(ctx.n) || !!g.unidade);
  if (tipo === 'area' && g.series.length > 1 && !gmxEmpilhado(ctx.n)) g.notas.push('As áreas se sobrepõem; para somar as séries peça “área empilhada”.');
  g.descr = gmxDescrever(g);
  return g;
}

function gmxDescrever(g) {
  const n = g.cats.length;
  if (g.tipo === 'pizza') return n + ' fatia(s); ' + g.cats.map((c, i) => c + ' ' + gmxFmt(g.series[0].valores[i])).slice(0, 4).join(', ') + (n > 4 ? '…' : '') + '.';
  const s0 = g.series[0], v = s0.valores.map((x, i) => ({ x: x, c: g.cats[i] })).filter((p) => gmxFin(p.x));
  if (!v.length) return '';
  const mx = v.reduce((a, b) => (b.x > a.x ? b : a)), mn = v.reduce((a, b) => (b.x < a.x ? b : a));
  return n + ' categoria(s)' + (g.series.length > 1 ? ' e ' + g.series.length + ' séries' : '') + '. ' + (g.series.length > 1 ? 'Na primeira série (' + s0.nome + '), o ' : 'O ') + 'maior valor é ' + gmxFmt(mx.x) + ' (' + mx.c + ') e o menor, ' + gmxFmt(mn.x) + ' (' + mn.c + ').';
}

function gmxMontarPizza(ctx, g, d, spec) {
  if (g.dim2) return { erro: 'A pizza usa uma coluna de agrupamento só. Para duas colunas, peça colunas empilhadas ou mapa de calor.' };
  if (!d.aditivo) return { erro: 'A pizza mostra partes de um todo, então só serve para contagem ou soma. Para média, mediana, mínimo ou máximo, peça barras.' };
  let itens = g.cats.map((c, i) => ({ c: c, v: g.series[0].valores[i] })).filter((p) => gmxFin(p.v) && p.v > 0);
  if (!itens.length) return { erro: 'Não há valores positivos para a pizza.' };
  if (g.series[0].valores.some((v) => gmxFin(v) && v < 0)) g.notas.push('Valores negativos ficaram de fora da pizza.');
  if (!spec.top) itens.sort((a, b) => b.v - a.v);
  if (itens.length > 8) { const resto = itens.slice(7); itens = itens.slice(0, 7); itens.push({ c: 'Outros', v: gmxSoma(resto.map((x) => x.v)) }); g.notas.push('Agrupei as ' + resto.length + ' menores fatias em “Outros”.'); }
  g.cats = itens.map((x) => x.c); g.series = [{ nome: g.series[0].nome, valores: itens.map((x) => x.v) }];
  g.rosca = gmxRosca(ctx.n); g.tipo = 'pizza';
  if (g.cats.length > 5) g.notas.push('Com muitas fatias, barras costumam ser mais fáceis de comparar.');
  g.descr = gmxDescrever(g);
  return g;
}

function gmxMontarPareto(ctx, g, d) {
  if (g.dim2) return { erro: 'O Pareto usa uma coluna de agrupamento só (exemplo: “pareto de motivo”).' };
  if (!d.aditivo) return { erro: 'O Pareto ordena contagens ou somas por categoria. Peça “pareto de ' + (g.xLabel || 'motivo') + '” ou “soma de valor por ' + (g.xLabel || 'motivo') + '”.' };
  let itens = g.cats.map((c, i) => ({ c: c, v: g.series[0].valores[i] })).filter((p) => gmxFin(p.v) && p.v > 0).sort((a, b) => b.v - a.v);
  if (itens.length < 2) return { erro: 'O Pareto precisa de pelo menos duas categorias com valor positivo.' };
  const total = gmxSoma(itens.map((x) => x.v));
  if (itens.length > 20) { const resto = itens.slice(19); itens = itens.slice(0, 19); itens.push({ c: 'Outros', v: gmxSoma(resto.map((x) => x.v)) }); g.notas.push('Agrupei as ' + resto.length + ' menores categorias em “Outros” (o acumulado considera todas).'); }
  let acum = 0, corte = -1; const cum = itens.map((x, i) => { acum += x.v; const p = acum / total * 100; if (corte < 0 && p >= 80) corte = i; return p; });
  g.cats = itens.map((x) => x.c); g.series = [{ nome: g.series[0].nome, valores: itens.map((x) => x.v) }];
  g.acumulado = cum; g.corte = corte; g.total = total; g.tipo = 'pareto';
  g.descr = (corte + 1) + ' de ' + itens.length + ' categoria(s) somam ' + gmxFmt(cum[corte], 1) + '% do total (' + gmxFmt(total) + '): ' + g.cats.slice(0, corte + 1).slice(0, 5).join(', ') + (corte > 4 ? '…' : '') + '.';
  g.sub += ' · barras em azul: até 80% do total';
  return g;
}

function gmxMontarCalor(ctx, g, d, spec) {
  if (!g.dim2) return { erro: 'O mapa de calor cruza duas colunas. Exemplo: “mapa de calor de ' + (g.xLabel || 'bairro') + ' por sexo”.' };
  let ls = g.cats.slice(), grade = g.grade.map((l) => l.slice()), cs = g.colNomes.slice();
  if (ls.length > GMX_MAX_CALOR_L) { ls = ls.slice(0, GMX_MAX_CALOR_L); grade = grade.slice(0, GMX_MAX_CALOR_L); g.notas.push('O mapa mostra as ' + GMX_MAX_CALOR_L + ' primeiras linhas.'); }
  if (cs.length > GMX_MAX_CALOR_C) {
    const tot = cs.map((_, j) => gmxSoma(grade.map((l) => l[j]).filter(gmxFin))), ord = cs.map((_, j) => j).sort((a, b) => tot[b] - tot[a]).slice(0, GMX_MAX_CALOR_C).sort((a, b) => a - b);
    cs = ord.map((j) => cs[j]); grade = grade.map((l) => ord.map((j) => l[j])); g.notas.push('O mapa mostra as ' + GMX_MAX_CALOR_C + ' maiores colunas.');
  }
  g.cats = ls; g.colNomes = cs; g.grade = grade; g.series = [];
  g.tipo = 'calor'; g.rotuloL = g.xLabel; g.rotuloC = g.serieNome;
  const vs = grade.reduce((a, l) => a.concat(l.filter(gmxFin)), []);
  if (!vs.length) return { erro: 'Não há valores para o mapa de calor.' };
  const mx = Math.max.apply(null, vs), mn = Math.min.apply(null, vs);
  g.min = mn; g.max = mx; g.dec = g.unidade ? 1 : (d.fun === 'contagem' || Number.isInteger(mx) ? 0 : 2);
  g.descr = ls.length + ' linha(s) × ' + cs.length + ' coluna(s); valores de ' + gmxFmt(mn, g.dec) + ' a ' + gmxFmt(mx, g.dec) + (g.unidade || '') + '.';
  return g;
}

// ------------------------------------------------------------------ histograma, boxplot e correlação (valores brutos)

function gmxColunasUteis(tabela) { return tabela.colunas.filter((c) => !c.pii && !c.id); }
function gmxMencionadas(texto, tabela) { return psiMencoes(gmxNorm(texto), { colunas: gmxColunasUteis(tabela) }).map((m) => m.c); }
function gmxNumeros(col, idx) {
  const out = []; const lista = idx || col.valores.map((_, i) => i);
  lista.forEach((i) => { const v = col.valores[i]; if (gmxFin(v)) out.push(v); });
  return out;
}
function gmxPasso(bruto) { const e = Math.pow(10, Math.floor(Math.log10(bruto))), f = bruto / e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e; }
function gmxQuantil(s, q) { const h = (s.length - 1) * q, i = Math.floor(h), f = h - i; return i + 1 < s.length ? s[i] + f * (s[i + 1] - s[i]) : s[i]; }

function gmxBins(xs) {
  const n = xs.length; let lo = Infinity, hi = -Infinity; xs.forEach((x) => { if (x < lo) lo = x; if (x > hi) hi = x; });
  if (lo === hi) return { rot: [gmxFmt(lo)], cont: [n], lo: lo, hi: hi };
  const k = Math.max(5, Math.min(15, Math.ceil(Math.log2(n) + 1))), inteiro = xs.every(Number.isInteger);
  let p = gmxPasso((hi - lo) / k); if (inteiro && p < 1) p = 1;
  const ini = Math.floor(lo / p) * p, nb = Math.max(1, Math.ceil((hi - ini) / p - 1e-9)), cont = Array(nb).fill(0);
  xs.forEach((x) => { cont[Math.min(nb - 1, Math.max(0, Math.floor((x - ini) / p + 1e-9)))]++; });
  const intIdx = inteiro && Number.isInteger(p), rot = cont.map((_, i) => { const a = ini + i * p, b = ini + (i + 1) * p; const r = (v) => Math.round(v * 1e6) / 1e6; return intIdx ? gmxFmt(r(a)) + '–' + gmxFmt(r(i === nb - 1 ? Math.max(hi, b - 1) : b - 1)) : gmxFmt(r(a)) + '–' + gmxFmt(r(b)); });
  return { rot: rot, cont: cont, lo: lo, hi: hi };
}

function gmxHistograma(ctx) {
  const ad = ctx.ad, tabela = ctx.tabela; let nome = '', xs = null, rotulos = null, conts = null; const notas = [];
  if (ad && !ad.semColunas && ad.spec.dims.length === 1 && ad.spec.dims[0].tipo === 'faixa' && ad.r.dados && ad.r.dados.kind === '1d' && ad.r.dados.aditivo) {
    // “histograma de idade em faixas de 10”: as faixas do agrupamento viram as barras
    const d = ad.r.dados; rotulos = d.rotulos.slice(); conts = d.series[0].valores.map((v) => (gmxFin(v) ? v : 0)); nome = String(ad.r.cab[0] || '').replace(/ \(.*$/, '');
    const q = gmxSoma(conts);
    return gmxHistFinal(ctx, nome, rotulos, conts, q, null, notas, ad.r.usados, ad.r.total);
  }
  if (ad && !ad.semColunas && ad.r.dados) {
    const d = ad.r.dados;
    if (d.kind === '0d' && d.brutos.length) { nome = d.rotulos[0]; xs = d.brutos[0].slice(); if (d.brutos.length > 1) notas.push('Usei só a primeira coluna (' + nome + ').'); }
    else if (d.kind === '1d' && d.brutos) {
      nome = d.valNome; xs = [].concat.apply([], d.brutos);
      notas.push('Usei todos os registros de ' + nome + '; para comparar grupos, peça “boxplot de ' + nome + ' por ' + (String(ad.r.cab[0] || '').replace(/ \(.*$/, '') || 'grupo') + '”.');
    } else return gmxResp('Para o histograma indique uma coluna numérica (exemplo: “histograma de idade”).' + gmxExemplos(tabela), null);
  } else {
    const m = gmxMencionadas(ctx.texto, tabela).filter((c) => c.tipo === 'num' && c.nUnicos > 1)[0] || gmxColunasUteis(tabela).filter((c) => c.tipo === 'num' && c.nUnicos > 1)[0];
    if (!m) return gmxResp('Não achei coluna numérica para o histograma.' + gmxExemplos(tabela), null);
    nome = m.nome; xs = gmxNumeros(m, ctx.idx);
  }
  if (!xs || xs.length < 2) return ctx.filtroTxt ? gmxSemDados('Distribuição de ' + nome, ctx.filtroTxt, xs ? xs.length : 0, ctx.total) : gmxResp('A coluna ' + nome + ' tem valores demais ausentes para o histograma.', null);
  const b = gmxBins(xs);
  return gmxHistFinal(ctx, nome, b.rot, b.cont, xs.length, xs, notas, xs.length, ctx.total);
}
function gmxHistFinal(ctx, nome, rot, cont, nObs, xs, notas, usados, total) {
  const media = xs ? gmxSoma(xs) / xs.length : null, s = xs ? xs.slice().sort((a, b) => a - b) : null, med = s ? gmxQuantil(s, 0.5) : null;
  const g = {
    tipo: 'histograma', titulo: 'Distribuição de ' + nome, xLabel: nome, yLabel: 'Frequência', cats: rot, series: [{ nome: 'Frequência', valores: cont }], notas: notas,
    sub: nObs + ' observações' + (media != null ? ' · média ' + gmxFmt(media) + ' · mediana ' + gmxFmt(med) : '') + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : ''), media: media, mediana: med
  };
  const mx = cont.reduce((a, v, i) => (v > cont[a] ? i : a), 0);
  g.descr = cont.length + ' intervalo(s); o mais frequente é ' + rot[mx] + ' (' + cont[mx] + ' registro(s)).' + (media != null ? ' Média ' + gmxFmt(media) + '; mediana ' + gmxFmt(med) + '.' : '');
  return gmxFinalBruto(ctx, g, usados, total);
}
function gmxFinalBruto(ctx, g, usados, total, extra) {
  const aviso = [].concat(g.notas || [], ctx.esp && ctx.esp.avisos ? ctx.esp.avisos : []).filter((a) => a && !(/^Como você não disse a função/.test(a) && /dispers|bolha|matriz|correla|violino|densidade|acumul|qq|boxplot|histograma/.test(String(g.tipo || '')))).filter(Boolean);
  const texto = 'Gráfico de ' + g.titulo.charAt(0).toLowerCase() + g.titulo.slice(1) + ' criado localmente. ' + (g.descr || '') + '\n\n' + (ctx.filtroTxt ? 'Filtro: ' + ctx.filtroTxt + '. ' : '') +
    agruparUsadosTxt(usados, total, g.protegido) + '.' + (aviso.length ? ' ' + aviso.join(' ') : '') + '\n\n' + GMX_AVISO;
  return gmxResp(texto, g, extra || {});
}

function gmxCaixa(rot, xs) {
  const s = xs.slice().sort((a, b) => a - b), q1 = gmxQuantil(s, 0.25), med = gmxQuantil(s, 0.5), q3 = gmxQuantil(s, 0.75), iqr = q3 - q1, li = q1 - 1.5 * iqr, ls = q3 + 1.5 * iqr;
  const dentro = s.filter((x) => x >= li && x <= ls);
  return { rot: rot, n: s.length, q1: q1, med: med, q3: q3, min: dentro[0], max: dentro[dentro.length - 1], fora: s.filter((x) => x < li || x > ls).slice(0, 60), media: gmxSoma(s) / s.length };
}
function gmxBoxplot(ctx) {
  const ad = ctx.ad, tabela = ctx.tabela, notas = []; let caixas = [], nome = '', xLabel = '';
  if (ad && !ad.semColunas && ad.r.dados) {
    const d = ad.r.dados;
    if (d.kind === '2d') return gmxResp('O boxplot compara uma coluna numérica entre grupos de uma coluna só (exemplo: “boxplot de idade por sexo”).' + gmxExemplos(tabela), null);
    if (d.kind === '0d') { d.rotulos.forEach((rot, i) => { if (d.brutos[i].length) caixas.push(gmxCaixa(rot, d.brutos[i])); }); nome = d.rotulos.join(' e '); }
    else if (d.brutos) { nome = d.valNome; xLabel = String(ad.r.cab[0] || ''); d.rotulos.forEach((rot, i) => { if (d.brutos[i].length) caixas.push(gmxCaixa(rot, d.brutos[i])); }); }
    else return gmxResp('Para o boxplot indique uma coluna numérica (exemplo: “boxplot de idade por sexo”).' + gmxExemplos(tabela), null);
    if (ad.r.vazio) return gmxSemDados('Boxplot de ' + (nome || 'valores'), ctx.filtroTxt, ad.r.usados, ad.r.total);
  } else {
    const m = gmxMencionadas(ctx.texto, tabela).filter((c) => c.tipo === 'num' && c.nUnicos > 1)[0] || gmxColunasUteis(tabela).filter((c) => c.tipo === 'num' && c.nUnicos > 1)[0];
    if (!m) return gmxResp('Não achei coluna numérica para o boxplot.' + gmxExemplos(tabela), null);
    nome = m.nome; const xs = gmxNumeros(m, ctx.idx); if (xs.length) caixas.push(gmxCaixa(m.nome, xs));
  }
  if (!caixas.length) return ctx.filtroTxt ? gmxSemDados('Boxplot de ' + (nome || 'valores'), ctx.filtroTxt, 0, ctx.total) : gmxResp('Não há valores numéricos suficientes para o boxplot.', null);
  const total = caixas.reduce((a, c) => a + c.n, 0), nGrupos = caixas.length;
  if (caixas.length > GMX_MAX_CAIXAS) { caixas = caixas.slice().sort((a, b) => b.n - a.n).slice(0, GMX_MAX_CAIXAS); notas.push('Mostrei os ' + GMX_MAX_CAIXAS + ' maiores grupos de ' + nGrupos + '.'); }
  if (ad && !ad.semColunas && ad.spec.dims.length === 1 && ad.spec.dims[0].tipo === 'cat' && !ad.spec.ordem && !ad.spec.top) caixas.sort((a, b) => a.rot.localeCompare(b.rot, 'pt-BR'));
  if (caixas.some((c) => c.n < 5)) notas.push('Grupos com menos de 5 registros dão caixas pouco confiáveis.');
  const prBox = ctx.min ? agruparProtecao(ad && !ad.semColunas ? ad : null) : null; if (prBox) prBox.notas.forEach((x) => notas.push(x));
  const g = {
    tipo: 'boxplot', titulo: 'Boxplot de ' + nome + (xLabel ? ' por ' + xLabel.replace(/ \(.*$/, '') : ''), xLabel: xLabel, yLabel: nome, caixas: caixas, cats: caixas.map((c) => c.rot), series: [], notas: notas,
    sub: total + ' observações' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') + ' · (n) = observações · ◆ média · pontos = valores atípicos (além de 1,5 × a amplitude interquartil)'
  };
  g.descr = caixas.map((c) => c.rot + ': mediana ' + gmxFmt(c.med) + ' (n=' + c.n + ')').slice(0, 4).join('; ') + (caixas.length > 4 ? '…' : '') + '.';
  const csvBox = gexCsv([['Grupo', 'n', 'Mín. (bigode)', 'Q1', 'Mediana', 'Q3', 'Máx. (bigode)', 'Média', 'Valores atípicos']].concat(caixas.map((c) => [c.rot, c.n, c.min, c.q1, c.med, c.q3, c.max, c.media, c.fora.join(' ')])));
  if (prBox) g.protegido = prBox.protegido;
  return gmxFinalBruto(ctx, g, total, ctx.total, { csv: csvBox, csvNome: 'boxplot-' + (gmxNorm(nome).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'dados') + '.csv' });
}

function gmxCorrelacao(ctx) {
  const tabela = ctx.tabela, notas = [];
  const nums = gmxColunasUteis(tabela).filter((c) => c.tipo === 'num' && c.nUnicos > 1);
  let cols = gmxMencionadas(ctx.texto, tabela).filter((c) => c.tipo === 'num' && c.nUnicos > 1);
  if (cols.length < 2) cols = nums;
  if (cols.length < 2) return gmxResp('A matriz de correlação precisa de pelo menos duas colunas numéricas com valores diferentes entre si.' + gmxExemplos(tabela), null);
  if (cols.length > GMX_MAX_CORR) { cols = cols.slice(0, GMX_MAX_CORR); notas.push('Usei as ' + GMX_MAX_CORR + ' primeiras colunas numéricas.'); }
  const idx = ctx.idx || tabela.colunas[0].valores.map((_, i) => i);
  const k = cols.length, grade = [], pares = [];
  for (let a = 0; a < k; a++) { grade.push([]); for (let b = 0; b < k; b++) {
    if (a === b) { grade[a].push(1); continue; }
    const x = [], y = []; idx.forEach((i) => { const u = cols[a].valores[i], v = cols[b].valores[i]; if (gmxFin(u) && gmxFin(v)) { x.push(u); y.push(v); } });
    const r = x.length >= 3 ? psiCorr(x, y) : NaN; grade[a].push(gmxFin(r) ? r : null);
    if (a < b && gmxFin(r)) pares.push({ a: cols[a].nome, b: cols[b].nome, r: r, n: x.length });
  } }
  if (!pares.length) return ctx.filtroTxt ? gmxSemDados('Correlação entre colunas numéricas', ctx.filtroTxt, 0, ctx.total) : gmxResp('Não há pares de valores suficientes para calcular a correlação.', null);
  pares.sort((p, q) => Math.abs(q.r) - Math.abs(p.r));
  notas.push('Correlação de Pearson com os pares completos de cada duas colunas; ela mostra associação, não causa.');
  const g = {
    tipo: 'correlacao', titulo: 'Correlação entre ' + cols.map((c) => c.nome).slice(0, 5).join(', ') + (cols.length > 5 ? ' e mais ' + (cols.length - 5) : ''), cats: cols.map((c) => c.nome), colNomes: cols.map((c) => c.nome), grade: grade, series: [], notas: notas,
    sub: 'Pearson (r) · de −1 a 1' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : ''), min: -1, max: 1, dec: 2, unidade: '',
    descr: 'Mais forte: ' + pares[0].a + ' × ' + pares[0].b + ' (r = ' + gmxFmt(pares[0].r, 2) + ', n = ' + pares[0].n + ')' + (pares[1] ? '; depois ' + pares[1].a + ' × ' + pares[1].b + ' (r = ' + gmxFmt(pares[1].r, 2) + ')' : '') + '.'
  };
  const usados = idx.length;
  return gmxFinalBruto(ctx, g, usados, ctx.total, { csv: gexCsv([['Coluna'].concat(g.colNomes)].concat(g.colNomes.map((nm, a) => [nm].concat(grade[a])))), csvNome: 'correlacao.csv' });
}

// ------------------------------------------------------------------ desenho (SVG)

function gmxEscala(lo, hi, alvo, hiExato) {
  if (!(hi > lo)) hi = lo + (Math.abs(lo) || 1);
  const p = gmxPasso((hi - lo) / (alvo || 5)), a = Math.floor(lo / p + 1e-9) * p, b = hiExato ? hi : Math.ceil(hi / p - 1e-9) * p, ticks = [];
  for (let v = a, i = 0; v <= b + p * 1e-6 && i < 60; v += p, i++) ticks.push(Number((Math.round(v / p) * p).toPrecision(12)));
  return { lo: a, hi: b, ticks: ticks };
}
function gmxTxt(x, y, t, cls, anc, ext) { return '<text class="' + cls + '" x="' + gmxN(x) + '" y="' + gmxN(y) + '"' + (anc ? ' text-anchor="' + anc + '"' : '') + (ext || '') + '>' + gmxXml(t) + '</text>'; }
function gmxLegenda(nomes, cores, y0) {
  let x = 100, y = y0, s = ''; const lin = 22;
  nomes.forEach((nm, i) => {
    const t = gmxCorta(nm, 28), w = 26 + t.length * 7 + 18;
    if (x + w > 930 && x > 100) { x = 100; y += lin; }
    s += '<rect x="' + x + '" y="' + (y - 11) + '" width="13" height="13" rx="2" fill="' + cores[i % cores.length] + '"/>' + gmxTxt(x + 19, y, t, 'small');
    x += w;
  });
  return { s: s, h: nomes.length ? y - y0 + lin : 0 };
}
function gmxAbrir(g, H) {
  const desc = (g.titulo || '') + '. ' + (g.descr || '');
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 ' + H + '" role="img" aria-labelledby="titulo desc"><title id="titulo">' + gmxXml(g.titulo) + '</title><desc id="desc">' + gmxXml(desc) + '</desc><rect width="100%" height="100%" fill="#ffffff"/>' +
    '<style>text{font-family:Arial,sans-serif;fill:#263238}.grid{stroke:#d9e1e5;stroke-width:1}.axis{stroke:#596a73;stroke-width:1.4}.title{font-size:22px;font-weight:700}.label{font-size:14px}.small{font-size:12px;fill:#455a64}.val{font-size:11px;fill:#263238}.branco{font-size:11px;font-weight:700;fill:#fff}</style>' +
    gmxTxt(480, 32, gmxCorta(g.titulo, 82), 'title', 'middle') + (g.sub ? gmxTxt(480, 54, gmxCorta(g.sub, 150), 'small', 'middle') : '');
}
const gmxFechar = () => '<text class="small" x="480" y="__Y__" text-anchor="middle">Gráfico calculado localmente · Paulus</text></svg>';
function gmxMontarSvg(g, H, legenda, corpo) {
  return gmxAbrir(g, H) + legenda + corpo + gmxFechar().replace('__Y__', String(H - 10));
}

// moldura cartesiana: eixos, grade e rótulos; devolve funções de posição
function gmxPlano(o) {
  const H = o.H || 560, n = o.cats.length, esc = gmxEscala(o.ymin, o.ymax, 5, o.hiExato), fmtT = o.fmt || ((v) => gmxFmt(v));
  const tickTxt = esc.ticks.map(fmtT), left = Math.max(80, 44 + Math.max.apply(null, tickTxt.map((t) => t.length)) * 7 + (o.yLabel ? 18 : 0)), right = 940 - (o.padDir || 0);
  const band = (right - left) / Math.max(1, n), maxLen = Math.min(18, Math.max.apply(null, o.cats.map((c) => String(c).length).concat([1])));
  const rot = band < maxLen * 6.4 + 6, passo = rot ? Math.max(1, Math.ceil(15 / band)) : 1, lh = rot ? Math.min(100, 16 + maxLen * 5.2) : 24;
  const bottom = H - 34 - (o.xLabel ? 20 : 0) - lh, top = o.top;
  const y = (v) => bottom - (v - esc.lo) / (esc.hi - esc.lo) * (bottom - top), xc = (i) => left + band * (i + 0.5);
  let s = '';
  esc.ticks.forEach((t, i) => { s += '<line class="grid" x1="' + left + '" y1="' + gmxN(y(t)) + '" x2="' + right + '" y2="' + gmxN(y(t)) + '"/>' + gmxTxt(left - 10, y(t) + 4, tickTxt[i], 'small', 'end'); });
  s += '<line class="axis" x1="' + left + '" y1="' + gmxN(bottom) + '" x2="' + right + '" y2="' + gmxN(bottom) + '"/>';
  if (esc.lo < 0 && esc.hi > 0) s += '<line class="axis" x1="' + left + '" y1="' + gmxN(y(0)) + '" x2="' + right + '" y2="' + gmxN(y(0)) + '"/>';
  o.cats.forEach((c, i) => {
    if (i % passo) return; const t = gmxCorta(c, 18);
    s += rot ? gmxTxt(xc(i) + 4, bottom + 14, t, 'small', 'end', ' transform="rotate(-40 ' + gmxN(xc(i) + 4) + ' ' + gmxN(bottom + 14) + ')"') : gmxTxt(xc(i), bottom + 17, t, 'small', 'middle');
  });
  if (o.xLabel) s += gmxTxt((left + right) / 2, H - 28, o.xLabel, 'label', 'middle');
  if (o.yLabel) s += gmxTxt(18, (top + bottom) / 2, o.yLabel, 'label', 'middle', ' transform="rotate(-90 18 ' + gmxN((top + bottom) / 2) + ')"');
  return { s: s, left: left, right: right, top: top, bottom: bottom, band: band, y: y, xc: xc, esc: esc, H: H };
}
const gmxTopo = (lg) => 70 + (lg.h ? lg.h + 6 : 10);

function gmxSvgColunas(g) {
  const S = g.series, nS = S.length, n = g.cats.length, cores = S.map((_, i) => GMX_PAL[i % GMX_PAL.length]);
  const ap = g.ap || {}, lg = gmxLegenda(nS > 1 && ap.legenda !== false ? S.map((s) => s.nome) : [], cores, 80);
  let vals = S.map((s) => s.valores.slice()), ymin = 0, ymax = 0, totais = null;
  if (g.pct100) { totais = g.cats.map((_, i) => gmxSoma(vals.map((v) => (gmxFin(v[i]) ? v[i] : 0)))); vals = vals.map((v) => v.map((x, i) => (gmxFin(x) && totais[i] > 0 ? x / totais[i] * 100 : null))); ymax = 100; }
  else if (g.empilhado) { totais = g.cats.map((_, i) => gmxSoma(vals.map((v) => (gmxFin(v[i]) ? v[i] : 0)))); ymax = Math.max.apply(null, totais.concat([0])); }
  else vals.forEach((v) => v.forEach((x) => { if (gmxFin(x)) { ymin = Math.min(ymin, x); ymax = Math.max(ymax, x); } }));
  if (!g.pct100) { if (gmxFin(ap.ymin)) ymin = ap.ymin; if (gmxFin(ap.ymax)) ymax = ap.ymax; }
  const pl = gmxPlano({ cats: g.cats, ymin: ymin, ymax: ymax || 1, xLabel: g.xLabel, yLabel: g.yLabel, top: gmxTopo(lg), hiExato: !g.pct100 && gmxFin(ap.ymax), fmt: g.pct100 ? (v) => gmxFmt(v, 0) + '%' : null });
  let s = pl.s, b = '', t = '';
  const y0 = pl.y(0), dentro = (v) => v <= pl.esc.hi + 1e-9 && v >= pl.esc.lo - 1e-9;
  if (g.empilhado) {
    const bw = Math.min(70, pl.band * 0.66);
    g.cats.forEach((c, i) => {
      let base = 0;
      vals.forEach((v, j) => {
        const x = v[i]; if (!gmxFin(x) || x <= 0) return;
        const ya = pl.y(base + x), yb = pl.y(base), h = yb - ya;
        b += '<rect x="' + gmxN(pl.xc(i) - bw / 2) + '" y="' + gmxN(ya) + '" width="' + gmxN(bw) + '" height="' + gmxN(Math.max(0.5, h)) + '" fill="' + cores[j] + '" stroke="#fff" stroke-width="1"><title>' + gmxXml(c + ' · ' + S[j].nome + ': ' + (g.pct100 ? gmxFmt(x, 1) + '% (' + gmxFmt(S[j].valores[i]) + ')' : gmxFmt(x))) + '</title></rect>';
        if (ap.valores !== false && g.pct100 && h >= 15 && bw >= 34) t += gmxTxt(pl.xc(i), ya + h / 2 + 4, gmxFmt(x, 0) + '%', 'branco', 'middle');
        base += x;
      });
      if (!g.pct100 && ap.valores !== false && (n <= 24 || ap.valores === true) && totais[i] > 0 && dentro(totais[i])) t += gmxTxt(pl.xc(i), pl.y(totais[i]) - 5, gmxFmt(totais[i]), 'val', 'middle');
    });
  } else {
    const gw = Math.min(nS * 56, pl.band * 0.78), bw = gw / nS, rotulos = ap.valores === true ? true : ap.valores === false ? false : n * nS <= 30;
    vals.forEach((v, j) => v.forEach((x, i) => {
      if (!gmxFin(x)) return;
      const bx = pl.xc(i) - gw / 2 + j * bw, ya = pl.y(Math.max(x, 0)), yb = pl.y(Math.min(x, 0));
      b += '<rect x="' + gmxN(bx + 0.5) + '" y="' + gmxN(ya) + '" width="' + gmxN(Math.max(1, bw - 1.5)) + '" height="' + gmxN(Math.max(0.5, yb - ya)) + '" rx="2" fill="' + cores[j] + '"><title>' + gmxXml(g.cats[i] + ' · ' + S[j].nome + ': ' + gmxFmt(x)) + '</title></rect>';
      const tx = gmxFmt(x); if (rotulos && dentro(x) && (ap.valores === true || tx.length * 6 <= bw + 16)) t += gmxTxt(bx + bw / 2, x >= 0 ? ya - 4 : yb + 12, tx, 'val', 'middle');
    }));
  }
  void y0;
  s += '<clipPath id="recorte"><rect x="' + pl.left + '" y="' + gmxN(pl.top) + '" width="' + gmxN(pl.right - pl.left) + '" height="' + gmxN(pl.bottom - pl.top) + '"/></clipPath><g clip-path="url(#recorte)">' + b + '</g>' + t;
  return gmxMontarSvg(g, pl.H, lg.s, s);
}

function gmxSvgBarrasH(g) {
  const S = g.series, nS = S.length, n = g.cats.length, cores = S.map((_, i) => GMX_PAL[i % GMX_PAL.length]);
  const ap = g.ap || {}, lg = gmxLegenda(nS > 1 && ap.legenda !== false ? S.map((s) => s.nome) : [], cores, 80), top = gmxTopo(lg), rowH = nS > 1 ? 12 * nS + 14 : 28;
  const H = Math.max(300, Math.round(top + n * rowH + 74)), maxLen = Math.min(30, Math.max.apply(null, g.cats.map((c) => String(c).length).concat([1])));
  const left = Math.min(280, 30 + maxLen * 6.8), right = 900, bottom = top + n * rowH;
  let mn = 0, mx = 0; S.forEach((s) => s.valores.forEach((v) => { if (gmxFin(v)) { mn = Math.min(mn, v); mx = Math.max(mx, v); } }));
  if (gmxFin(ap.ymin)) mn = ap.ymin; if (gmxFin(ap.ymax)) mx = ap.ymax;
  const esc = gmxEscala(mn, mx || 1, 5, gmxFin(ap.ymax)), x = (v) => left + (v - esc.lo) / (esc.hi - esc.lo) * (right - left), dentro = (v) => v <= esc.hi + 1e-9 && v >= esc.lo - 1e-9;
  let s = '', b = '', tv = '';
  esc.ticks.forEach((t) => { s += '<line class="grid" x1="' + gmxN(x(t)) + '" y1="' + top + '" x2="' + gmxN(x(t)) + '" y2="' + bottom + '"/>' + gmxTxt(x(t), bottom + 16, gmxFmt(t), 'small', 'middle'); });
  s += '<line class="axis" x1="' + gmxN(x(0)) + '" y1="' + top + '" x2="' + gmxN(x(0)) + '" y2="' + bottom + '"/>';
  g.cats.forEach((c, i) => {
    const y = top + i * rowH, bh = (rowH - 8) / nS;
    s += gmxTxt(left - 10, y + rowH / 2 + 4, gmxCorta(c, 30), 'label', 'end');
    S.forEach((sr, j) => {
      const v = sr.valores[i]; if (!gmxFin(v)) return;
      const xa = x(Math.min(v, 0)), xb = x(Math.max(v, 0)), by = y + 4 + j * bh;
      b += '<rect x="' + gmxN(xa) + '" y="' + gmxN(by) + '" width="' + gmxN(Math.max(1, xb - xa)) + '" height="' + gmxN(Math.max(4, bh - 2)) + '" rx="2" fill="' + cores[j] + '"><title>' + gmxXml(c + ' · ' + sr.nome + ': ' + gmxFmt(v)) + '</title></rect>';
      if (ap.valores !== false && dentro(v)) tv += gmxTxt(v >= 0 ? xb + 6 : xa - 6, by + Math.max(4, bh - 2) / 2 + 4, gmxFmt(v), 'val', v >= 0 ? 'start' : 'end');
    });
  });
  s += '<clipPath id="recorte"><rect x="' + left + '" y="' + top + '" width="' + (right - left) + '" height="' + (bottom - top) + '"/></clipPath><g clip-path="url(#recorte)">' + b + '</g>' + tv;
  s += gmxTxt((left + right) / 2, bottom + 36, g.yLabel || '', 'label', 'middle');
  return gmxMontarSvg(g, H, lg.s, s);
}

function gmxSvgLinhas(g) {
  const S = g.series, nS = S.length, n = g.cats.length, area = g.tipo === 'area', cores = S.map((_, i) => GMX_PAL[i % GMX_PAL.length]);
  const lg = gmxLegenda(nS > 1 ? S.map((s) => s.nome) : [], cores, 80);
  let acum = null; const vals = S.map((s) => s.valores.slice());
  if (area && g.empilhado) { acum = []; let base = g.cats.map(() => 0); vals.forEach((v) => { const topo = v.map((x, i) => base[i] + (gmxFin(x) ? x : 0)); acum.push({ base: base.slice(), topo: topo }); base = topo; }); }
  let mn = Infinity, mx = -Infinity;
  if (acum) { mn = 0; acum.forEach((a) => a.topo.forEach((x) => { mx = Math.max(mx, x); })); }
  else vals.forEach((v) => v.forEach((x) => { if (gmxFin(x)) { mn = Math.min(mn, x); mx = Math.max(mx, x); } }));
  if (area || (mn >= 0 && mn <= mx * 0.6)) mn = Math.min(0, mn);
  if (mx < 0) mx = 0;
  const pl = gmxPlano({ cats: g.cats, ymin: mn, ymax: mx, xLabel: g.xLabel, yLabel: g.yLabel, top: gmxTopo(lg), fmt: g.unidade === '%' ? (v) => gmxFmt(v, 0) + '%' : null });
  let s = pl.s; const marcar = n <= 40, rotular = nS === 1 && n <= 14;
  const trechos = (v) => { const t = []; let cur = []; v.forEach((x, i) => { if (gmxFin(x)) cur.push(i); else if (cur.length) { t.push(cur); cur = []; } }); if (cur.length) t.push(cur); return t; };
  for (let j = nS - 1; j >= 0; j--) {
    const v = vals[j], cor = cores[j];
    if (area) {
      trechos(v).forEach((tr) => {
        const topo = tr.map((i) => pl.xc(i) + ',' + pl.y(acum ? acum[j].topo[i] : v[i])).join(' L '), base = tr.slice().reverse().map((i) => pl.xc(i) + ',' + pl.y(acum ? acum[j].base[i] : 0)).join(' L ');
        s += '<path d="M ' + topo + ' L ' + base + ' Z" fill="' + cor + '" fill-opacity="' + (acum ? 0.78 : 0.28) + '" stroke="none"/>';
      });
    }
    trechos(v).forEach((tr) => { s += '<polyline fill="none" stroke="' + cor + '" stroke-width="2.6" stroke-linejoin="round" points="' + tr.map((i) => gmxN(pl.xc(i)) + ',' + gmxN(pl.y(acum ? acum[j].topo[i] : v[i]))).join(' ') + '"/>'; });
    if (marcar) v.forEach((x, i) => { if (gmxFin(x)) s += '<circle cx="' + gmxN(pl.xc(i)) + '" cy="' + gmxN(pl.y(acum ? acum[j].topo[i] : x)) + '" r="3.6" fill="' + cor + '"><title>' + gmxXml(g.cats[i] + ' · ' + S[j].nome + ': ' + gmxFmt(x)) + '</title></circle>'; });
    if (rotular) v.forEach((x, i) => { if (gmxFin(x)) s += gmxTxt(pl.xc(i), pl.y(x) - 9, gmxFmt(x), 'val', 'middle'); });
  }
  return gmxMontarSvg(g, pl.H, lg.s, s);
}

function gmxSvgHistograma(g) {
  const lg = { s: '', h: 0 }, vals = g.series[0].valores, mx = Math.max.apply(null, vals.concat([1]));
  const pl = gmxPlano({ cats: g.cats, ymin: 0, ymax: mx, xLabel: g.xLabel, yLabel: g.yLabel, top: gmxTopo(lg) });
  let s = pl.s;
  vals.forEach((v, i) => {
    const ya = pl.y(v), bx = pl.xc(i) - pl.band / 2;
    s += '<rect x="' + gmxN(bx + 1) + '" y="' + gmxN(ya) + '" width="' + gmxN(Math.max(1, pl.band - 2)) + '" height="' + gmxN(Math.max(0.5, pl.bottom - ya)) + '" fill="' + GMX_PAL[0] + '"><title>' + gmxXml(g.cats[i] + ': ' + v) + '</title></rect>';
    if (v > 0 && pl.band >= 22) s += gmxTxt(pl.xc(i), ya - 5, String(v), 'val', 'middle');
  });
  return gmxMontarSvg(g, pl.H, '', s);
}

function gmxSvgPareto(g) {
  const v = g.series[0].valores, total = g.total, lg = gmxLegenda(['Valor', 'Acumulado (%)'], [GMX_PAL[0], GMX_PAL[1]], 80);
  const pl = gmxPlano({ cats: g.cats, ymin: 0, ymax: total, hiExato: true, xLabel: g.xLabel, yLabel: g.yLabel, top: gmxTopo(lg), padDir: 54 });
  let s = pl.s;
  v.forEach((x, i) => {
    const ya = pl.y(x), bw = Math.min(70, pl.band * 0.72);
    s += '<rect x="' + gmxN(pl.xc(i) - bw / 2) + '" y="' + gmxN(ya) + '" width="' + gmxN(bw) + '" height="' + gmxN(Math.max(0.5, pl.bottom - ya)) + '" rx="2" fill="' + (i <= g.corte ? GMX_PAL[0] : GMX_CINZA) + '"><title>' + gmxXml(g.cats[i] + ': ' + gmxFmt(x) + ' · acumulado ' + gmxFmt(g.acumulado[i], 1) + '%') + '</title></rect>';
    if (g.cats.length <= 20 && pl.band >= 26) s += gmxTxt(pl.xc(i), ya - 5, gmxFmt(x), 'val', 'middle');
  });
  const yp = (p) => pl.y(total * p / 100);
  [0, 20, 40, 60, 80, 100].forEach((p) => { s += gmxTxt(pl.right + 8, yp(p) + 4, p + '%', 'small', 'start'); });
  s += '<line x1="' + pl.left + '" y1="' + gmxN(yp(80)) + '" x2="' + pl.right + '" y2="' + gmxN(yp(80)) + '" stroke="' + GMX_PAL[1] + '" stroke-width="1.2" stroke-dasharray="6 4"/>';
  s += '<polyline fill="none" stroke="' + GMX_PAL[1] + '" stroke-width="2.6" stroke-linejoin="round" points="' + g.acumulado.map((p, i) => gmxN(pl.xc(i)) + ',' + gmxN(yp(p))).join(' ') + '"/>';
  g.acumulado.forEach((p, i) => { s += '<circle cx="' + gmxN(pl.xc(i)) + '" cy="' + gmxN(yp(p)) + '" r="3.6" fill="' + GMX_PAL[1] + '"/>'; });
  return gmxMontarSvg(g, pl.H, lg.s, s);
}

function gmxSvgPizza(g) {
  const vals = g.series[0].valores, total = gmxSoma(vals) || 1, n = vals.length, H = Math.max(560, 150 + n * 34);
  const cx = 300, cy = Math.max(300, H / 2 + 10), R = 190, r0 = g.rosca ? R * 0.55 : 0;
  let s = '', ang = -Math.PI / 2;
  const pt = (a, rr) => [cx + rr * Math.cos(a), cy + rr * Math.sin(a)];
  vals.forEach((v, i) => {
    const cor = GMX_PAL[i % GMX_PAL.length], da = v / total * Math.PI * 2, fim = ang + da, tit = '<title>' + gmxXml(g.cats[i] + ': ' + gmxFmt(v) + ' (' + gmxFmt(v / total * 100, 1) + '%)') + '</title>';
    if (n === 1) s += g.rosca ? '<circle cx="' + cx + '" cy="' + cy + '" r="' + gmxN((R + r0) / 2) + '" fill="none" stroke="' + cor + '" stroke-width="' + gmxN(R - r0) + '">' + tit + '</circle>' : '<circle cx="' + cx + '" cy="' + cy + '" r="' + R + '" fill="' + cor + '">' + tit + '</circle>';
    else {
      const a = pt(ang, R), b = pt(fim, R), grande = da > Math.PI ? 1 : 0;
      if (g.rosca) { const c = pt(fim, r0), d = pt(ang, r0); s += '<path d="M ' + gmxN(a[0]) + ' ' + gmxN(a[1]) + ' A ' + R + ' ' + R + ' 0 ' + grande + ' 1 ' + gmxN(b[0]) + ' ' + gmxN(b[1]) + ' L ' + gmxN(c[0]) + ' ' + gmxN(c[1]) + ' A ' + r0 + ' ' + r0 + ' 0 ' + grande + ' 0 ' + gmxN(d[0]) + ' ' + gmxN(d[1]) + ' Z" fill="' + cor + '" stroke="#fff" stroke-width="2">' + tit + '</path>'; }
      else s += '<path d="M ' + cx + ' ' + cy + ' L ' + gmxN(a[0]) + ' ' + gmxN(a[1]) + ' A ' + R + ' ' + R + ' 0 ' + grande + ' 1 ' + gmxN(b[0]) + ' ' + gmxN(b[1]) + ' Z" fill="' + cor + '" stroke="#fff" stroke-width="2">' + tit + '</path>';
    }
    if (da / (Math.PI * 2) >= 0.06 && n > 1) { const m = pt(ang + da / 2, g.rosca ? (R + r0) / 2 : R * 0.64); s += gmxTxt(m[0], m[1] + 4, gmxFmt(v / total * 100, 0) + '%', 'branco', 'middle'); }
    ang = fim;
  });
  if (g.rosca) s += gmxTxt(cx, cy - 2, 'Total', 'small', 'middle') + gmxTxt(cx, cy + 20, gmxFmt(total), 'title', 'middle');
  const passo = Math.min(34, (H - 150) / Math.max(1, n));
  vals.forEach((v, i) => {
    const y = 110 + i * passo, cor = GMX_PAL[i % GMX_PAL.length];
    s += '<rect x="580" y="' + (y - 12) + '" width="14" height="14" rx="2" fill="' + cor + '"/>' + gmxTxt(602, y, gmxCorta(g.cats[i], 26), 'label') + gmxTxt(930, y, gmxFmt(v) + ' · ' + gmxFmt(v / total * 100, 1) + '%', 'small', 'end');
  });
  return gmxMontarSvg(g, H, '', s);
}

function gmxMisturar(a, b, t) { const c = a.map((x, i) => Math.round(x + (b[i] - x) * Math.max(0, Math.min(1, t)))); return 'rgb(' + c.join(',') + ')'; }
const GMX_SEQ = [[241, 246, 250], [11, 79, 135]], GMX_NEG = [23, 105, 170], GMX_POS = [224, 118, 33], GMX_BRANCO = [255, 255, 255];
function gmxCorCalor(v, g, divergente) {
  if (!gmxFin(v)) return { fundo: '#eef1f3', escuro: false };
  if (divergente) { const t = Math.max(-1, Math.min(1, v)); return { fundo: t >= 0 ? gmxMisturar(GMX_BRANCO, GMX_POS, t) : gmxMisturar(GMX_BRANCO, GMX_NEG, -t), escuro: Math.abs(t) > 0.62 }; }
  const t = g.max > g.min ? (v - g.min) / (g.max - g.min) : 1;
  return { fundo: gmxMisturar(GMX_SEQ[0], GMX_SEQ[1], t), escuro: t > 0.55 };
}
function gmxSvgCalor(g) {
  const div = g.tipo === 'correlacao', nl = g.cats.length, nc = g.colNomes.length, top = 74;
  const maxL = Math.min(26, Math.max.apply(null, g.cats.map((c) => String(c).length).concat([1]))), left = Math.min(240, 30 + maxL * 7);
  const maxC = Math.min(16, Math.max.apply(null, g.colNomes.map((c) => String(c).length).concat([1]))), cw = Math.min(div ? 140 : 110, (930 - left) / nc), ch = Math.min(42, Math.max(24, 380 / nl));
  const rotC = cw < maxC * 6.6 + 8, hdr = (g.rotuloC || div ? 22 : 0) + (rotC ? Math.min(90, 14 + maxC * 5.2) : 24);
  const gy = top + hdr, H = Math.max(300, Math.round(gy + nl * ch + 86));
  let s = '';
  if (g.rotuloC) s += gmxTxt(left + nc * cw / 2, top + 10, g.rotuloC, 'label', 'middle');
  g.colNomes.forEach((c, j) => {
    const x = left + cw * (j + 0.5), y = gy - 8, t = gmxCorta(c, 16);
    s += rotC ? gmxTxt(x + 3, y, t, 'small', 'start', ' transform="rotate(-40 ' + gmxN(x + 3) + ' ' + gmxN(y) + ')"') : gmxTxt(x, y, t, 'small', 'middle');
  });
  g.cats.forEach((c, i) => {
    s += gmxTxt(left - 8, gy + ch * i + ch / 2 + 4, gmxCorta(c, 26), 'small', 'end');
    g.grade[i].forEach((v, j) => {
      const cor = gmxCorCalor(v, g, div), t = gmxFin(v) ? gmxFmt(v, g.dec) + (g.unidade || '') : '–';
      s += '<rect x="' + gmxN(left + cw * j) + '" y="' + gmxN(gy + ch * i) + '" width="' + gmxN(cw - 1.5) + '" height="' + gmxN(ch - 1.5) + '" fill="' + cor.fundo + '"><title>' + gmxXml(c + ' × ' + g.colNomes[j] + ': ' + t) + '</title></rect>';
      if (cw >= t.length * 6.4 + 6) s += gmxTxt(left + cw * j + (cw - 1.5) / 2, gy + ch * i + ch / 2 + 4, t, 'val', 'middle', cor.escuro ? ' style="fill:#fff;font-weight:700"' : '');
    });
  });
  if (g.rotuloL) s += gmxTxt(18, gy + nl * ch / 2, g.rotuloL, 'label', 'middle', ' transform="rotate(-90 18 ' + gmxN(gy + nl * ch / 2) + ')"');
  // barra de cores
  const by = gy + nl * ch + 22, bx = 380, bw = 200;
  const stops = div ? '<stop offset="0" stop-color="' + gmxMisturar(GMX_BRANCO, GMX_NEG, 1) + '"/><stop offset="0.5" stop-color="#fff"/><stop offset="1" stop-color="' + gmxMisturar(GMX_BRANCO, GMX_POS, 1) + '"/>' : '<stop offset="0" stop-color="' + gmxMisturar(GMX_SEQ[0], GMX_SEQ[1], 0) + '"/><stop offset="1" stop-color="' + gmxMisturar(GMX_SEQ[0], GMX_SEQ[1], 1) + '"/>';
  s += '<defs><linearGradient id="gmxg">' + stops + '</linearGradient></defs><rect x="' + bx + '" y="' + by + '" width="' + bw + '" height="12" fill="url(#gmxg)" stroke="#cfd8dc"/>' + gmxTxt(bx - 8, by + 11, gmxFmt(g.min, g.dec) + (g.unidade || ''), 'small', 'end') + gmxTxt(bx + bw + 8, by + 11, gmxFmt(g.max, g.dec) + (g.unidade || ''), 'small', 'start');
  return gmxMontarSvg(g, H, '', s);
}

function gmxSvgBoxplot(g) {
  const cx = g.caixas, n = cx.length, lg = { s: '', h: 0 };
  let mn = Infinity, mx = -Infinity; cx.forEach((c) => { mn = Math.min(mn, c.min, c.fora.length ? Math.min.apply(null, c.fora) : Infinity); mx = Math.max(mx, c.max, c.fora.length ? Math.max.apply(null, c.fora) : -Infinity); });
  const pl = gmxPlano({ cats: cx.map((c) => c.rot + ' (' + c.n + ')'), ymin: mn, ymax: mx, xLabel: g.xLabel, yLabel: g.yLabel, top: gmxTopo(lg) });
  let s = pl.s;
  cx.forEach((c, i) => {
    const x = pl.xc(i), w = Math.min(72, pl.band * 0.56), cor = GMX_PAL[i % GMX_PAL.length];
    s += '<line x1="' + gmxN(x) + '" y1="' + gmxN(pl.y(c.max)) + '" x2="' + gmxN(x) + '" y2="' + gmxN(pl.y(c.min)) + '" stroke="' + cor + '" stroke-width="1.8"/>';
    s += '<line x1="' + gmxN(x - w / 4) + '" y1="' + gmxN(pl.y(c.max)) + '" x2="' + gmxN(x + w / 4) + '" y2="' + gmxN(pl.y(c.max)) + '" stroke="' + cor + '" stroke-width="1.8"/><line x1="' + gmxN(x - w / 4) + '" y1="' + gmxN(pl.y(c.min)) + '" x2="' + gmxN(x + w / 4) + '" y2="' + gmxN(pl.y(c.min)) + '" stroke="' + cor + '" stroke-width="1.8"/>';
    s += '<rect x="' + gmxN(x - w / 2) + '" y="' + gmxN(pl.y(c.q3)) + '" width="' + gmxN(w) + '" height="' + gmxN(Math.max(1, pl.y(c.q1) - pl.y(c.q3))) + '" fill="' + cor + '" fill-opacity="0.3" stroke="' + cor + '" stroke-width="1.8"><title>' + gmxXml(c.rot + ' · n=' + c.n + ' · mín. ' + gmxFmt(c.min) + ' · Q1 ' + gmxFmt(c.q1) + ' · mediana ' + gmxFmt(c.med) + ' · Q3 ' + gmxFmt(c.q3) + ' · máx. ' + gmxFmt(c.max) + ' · média ' + gmxFmt(c.media)) + '</title></rect>';
    s += '<line x1="' + gmxN(x - w / 2) + '" y1="' + gmxN(pl.y(c.med)) + '" x2="' + gmxN(x + w / 2) + '" y2="' + gmxN(pl.y(c.med)) + '" stroke="#263238" stroke-width="2.6"/>';
    const my = pl.y(c.media); s += '<path d="M ' + gmxN(x) + ' ' + gmxN(my - 5) + ' L ' + gmxN(x + 5) + ' ' + gmxN(my) + ' L ' + gmxN(x) + ' ' + gmxN(my + 5) + ' L ' + gmxN(x - 5) + ' ' + gmxN(my) + ' Z" fill="#fff" stroke="#263238" stroke-width="1.4"/>';
    c.fora.forEach((o) => { s += '<circle cx="' + gmxN(x) + '" cy="' + gmxN(pl.y(o)) + '" r="3.4" fill="none" stroke="' + cor + '" stroke-width="1.6"/>'; });
    if (n <= 6) s += gmxTxt(x + w / 2 + 6, pl.y(c.med) + 4, gmxFmt(c.med), 'val', 'start');
  });
  void n;
  return gmxMontarSvg(g, pl.H, '', s);
}

export function graficoMaisSVG(g) {
  if (!g) return '';
  try {
    if (g.tipo === 'barras') return g.dim2 ? gmxSvgColunas(g) : gmxSvgBarrasH(g);
    if (g.tipo === 'colunas') return gmxSvgColunas(g);
    if (g.tipo === 'linha' || g.tipo === 'area') return gmxSvgLinhas(g);
    if (g.tipo === 'histograma') return gmxSvgHistograma(g);
    if (g.tipo === 'pareto') return gmxSvgPareto(g);
    if (g.tipo === 'pizza') return gmxSvgPizza(g);
    if (g.tipo === 'calor' || g.tipo === 'correlacao') return gmxSvgCalor(g);
    if (g.tipo === 'boxplot') return gmxSvgBoxplot(g);
  } catch (e) { return ''; }
  return '';
}

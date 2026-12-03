// Aparência dos gráficos (paleta, orientação, ordem, valores nas barras, legenda, limites do eixo e tamanho), feita no aparelho.
// FONTE ÚNICA: o painel de Gráficos e o chat usam a mesma cláusula no pedido:
//
//   gráfico de barras de Departamento com aparência (paleta=suave; orientação=horizontal; ordem=valor; valores=não; legenda=não; eixo=0 a 100; tamanho=grande)
//
//   aparenciaLer(pedido)            -> { pedido: sem a cláusula, opcoes } ou null (pedido sem cláusula)
//   aparenciaFrase(opcoes)          -> a cláusula " com aparência (...)" ('' se não há nada a mudar)
//   aparenciaAplicar(resp, opcoes, tabelaCsv) -> a mesma resposta com o desenho refeito (svg, grafico, texto, escala)
//
// Cada controle vale onde faz sentido; o que não se aplica ao tipo de gráfico desenhado fica de fora e é avisado no texto.
//   paleta, tamanho ......... todos os gráficos
//   ordem ................... barras, colunas e pizza (pareto, linhas e datas têm ordem própria)
//   orientação, valores,
//   legenda, eixo ........... barras e colunas (colunas empilhadas e 100% não viram horizontais)
import { psiLerTabela, psiNorm } from './psicometria.mjs';
import { graficoMaisSVG } from './grafico-mais.mjs';

export const APR_PALETAS = {
  padrao: { nome: 'Padrão', cores: ['#1769aa', '#e07621', '#339966', '#a64d79', '#7e57c2', '#008c95', '#d44a4a', '#687864'] },
  daltonismo: { nome: 'Daltonismo (Okabe-Ito)', cores: ['#0072b2', '#e69f00', '#009e73', '#cc79a7', '#56b4e9', '#d55e00', '#7a7a7a', '#332288'] },
  suave: { nome: 'Suave', cores: ['#5b8fb9', '#e8a06a', '#7fb88f', '#c98aa8', '#9d8bd0', '#6bb5b9', '#d98080', '#97a594'] },
  frio: { nome: 'Tons frios', cores: ['#0b4f87', '#1769aa', '#2f8fc9', '#008c95', '#3f9fa5', '#5b8fb9', '#3a6ea5', '#6a8fa3'] },
  quente: { nome: 'Tons quentes', cores: ['#b5452a', '#d44a4a', '#e07621', '#c9861a', '#a64d79', '#8c5a3c', '#c0604a', '#9a6b4f'] },
  cinza: { nome: 'Escala de cinza', cores: ['#263238', '#455a64', '#607d8b', '#78909c', '#8e9ea7', '#a1afb7', '#b3bec4', '#c5cdd2'] }
};
export const APR_TAMANHOS = { compacto: 0.7, padrao: 1, grande: 1.35, enorme: 1.8 };
const APR_ORDENS = { valor: 'do maior para o menor', 'valor-asc': 'do menor para o maior', az: 'de A a Z', za: 'de Z a A', original: 'da tabela' };
const APR_PADRAO = APR_PALETAS.padrao.cores;

const aprNorm = (s) => psiNorm(String(s == null ? '' : s)).replace(/\s+/g, ' ').trim();
const aprNum = (s) => { const t = String(s == null ? '' : s).trim().replace(',', '.'); return t !== '' && /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null; };
const aprFin = (x) => typeof x === 'number' && Number.isFinite(x);
const RE_CLAUSULA = /\s*\bcom apar[eê]ncia\s*\(([^)]*)\)/i;

export function aparenciaLer(pedido) {
  const m = RE_CLAUSULA.exec(String(pedido || ''));
  if (!m) return null;
  const o = {};
  m[1].split(';').forEach((par) => {
    const i = par.indexOf('='); if (i < 0) return;
    const k = aprNorm(par.slice(0, i)), v = aprNorm(par.slice(i + 1));
    if (!v) return;
    if (k === 'paleta') { const ch = Object.keys(APR_PALETAS).find((c) => c === v); if (ch && ch !== 'padrao') o.paleta = ch; }
    else if (k === 'orientacao') { if (v === 'horizontal' || v === 'vertical') o.orientacao = v; }
    else if (k === 'ordem') { if (APR_ORDENS[v]) o.ordem = v; }
    else if (k === 'valores') { if (v === 'sim') o.valores = true; else if (v === 'nao') o.valores = false; }
    else if (k === 'legenda') { if (v === 'nao') o.legenda = false; }
    else if (k === 'tamanho') { if (APR_TAMANHOS[v] && v !== 'padrao') o.tamanho = v; }
    else if (k === 'eixo') {
      const e = /^(-?[\d.,]*)\s*a\s*(-?[\d.,]*)$/.exec(v);
      if (e) { const lo = aprNum(e[1]), hi = aprNum(e[2]); if (lo != null) o.ymin = lo; if (hi != null) o.ymax = hi; }
    }
  });
  return { pedido: String(pedido).replace(RE_CLAUSULA, '').replace(/\s+/g, ' ').trim(), opcoes: o };
}

export function aparenciaFrase(o) {
  o = o || {}; const p = [];
  if (o.paleta && o.paleta !== 'padrao' && APR_PALETAS[o.paleta]) p.push('paleta=' + o.paleta);
  if (o.orientacao === 'horizontal' || o.orientacao === 'vertical') p.push('orientação=' + o.orientacao);
  if (o.ordem && APR_ORDENS[o.ordem]) p.push('ordem=' + o.ordem);
  if (o.valores === true || o.valores === false) p.push('valores=' + (o.valores ? 'sim' : 'não'));
  if (o.legenda === false) p.push('legenda=não');
  if (aprFin(o.ymin) || aprFin(o.ymax)) p.push('eixo=' + (aprFin(o.ymin) ? o.ymin : '') + ' a ' + (aprFin(o.ymax) ? o.ymax : ''));
  if (o.tamanho && o.tamanho !== 'padrao' && APR_TAMANHOS[o.tamanho]) p.push('tamanho=' + o.tamanho);
  return p.length ? ' com aparência (' + p.join('; ') + ')' : '';
}

// ---- gráfico simples (labels/values) -> forma de barras do módulo "mais" (cats/series), que sabe orientar, recortar e rotular
function aprParaMais(g) {
  if (g && Array.isArray(g.cats) && Array.isArray(g.series)) return g;
  if (g && (g.tipo === 'barras' || g.tipo === 'pizza') && Array.isArray(g.labels) && Array.isArray(g.values)) {
    return Object.assign({}, g, { cats: g.labels.slice(), series: [{ nome: g.yLabel || 'Valor', valores: g.values.slice() }], descr: g.descr || (g.labels.length + ' valores; ' + (g.yLabel || '')) });
  }
  return null;
}

function aprOrdenar(g, ordem, tabelaCsv) {
  const n = g.cats.length; let idx = g.cats.map((_, i) => i);
  const soma = (i) => g.series.reduce((a, s) => a + (aprFin(s.valores[i]) ? s.valores[i] : 0), 0);
  const fim = (i) => (String(g.cats[i]) === 'Outros' ? 1 : 0);   // "Outros" fica por último nas ordens por valor
  if (ordem === 'valor') idx.sort((a, b) => fim(a) - fim(b) || soma(b) - soma(a) || a - b);
  else if (ordem === 'valor-asc') idx.sort((a, b) => fim(a) - fim(b) || soma(a) - soma(b) || a - b);
  else if (ordem === 'az') idx.sort((a, b) => String(g.cats[a]).localeCompare(String(g.cats[b]), 'pt-BR') || a - b);
  else if (ordem === 'za') idx.sort((a, b) => String(g.cats[b]).localeCompare(String(g.cats[a]), 'pt-BR') || a - b);
  else if (ordem === 'original') {
    const tab = tabelaCsv ? psiLerTabela(String(tabelaCsv), { leve: true }) : null;
    const col = tab && tab.colunas.find((c) => aprNorm(c.nome) === aprNorm(g.xLabel));
    if (!col) return false;
    const prim = new Map(); (col.valores || []).forEach((v, i) => { if (v == null) return; const k = String(v).trim() || '(vazio)'; if (!prim.has(k)) prim.set(k, i); });
    if (!g.cats.some((c) => prim.has(String(c)))) return false;
    idx.sort((a, b) => (prim.has(String(g.cats[a])) ? prim.get(String(g.cats[a])) : 1e9 + a) - (prim.has(String(g.cats[b])) ? prim.get(String(g.cats[b])) : 1e9 + b));
  } else return false;
  if (idx.length !== n) return false;
  g.cats = idx.map((i) => g.cats[i]);
  g.series = g.series.map((s) => Object.assign({}, s, { valores: idx.map((i) => s.valores[i]) }));
  return true;
}

function aprPaleta(svg, chave) {
  const pal = APR_PALETAS[chave]; if (!pal) return svg;
  const mapa = {}; APR_PADRAO.forEach((c, i) => { mapa[c] = pal.cores[i]; });
  return svg.replace(/#(?:1769aa|e07621|339966|a64d79|7e57c2|008c95|d44a4a|687864)\b/gi, (c) => mapa[c.toLowerCase()] || c);
}

function aprTamanho(svg, k) {
  const m = /viewBox="\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/.exec(svg);
  if (!m || k === 1) return svg;
  return svg.replace(/<svg\b(?![^>]*\swidth=)/, '<svg width="' + Math.round(Number(m[1]) * k) + '" height="' + Math.round(Number(m[2]) * k) + '"');
}

export function aparenciaAplicar(resp, o, tabelaCsv) {
  if (!resp || !resp.svg || !o) return resp;
  o = o || {}; const aplicados = [], ignorados = [];
  let g = resp.grafico, svg = resp.svg;
  const ehBarra = !!g && (g.tipo === 'barras' || g.tipo === 'colunas'), ehPizza = !!g && g.tipo === 'pizza';
  const m = (ehBarra || ehPizza) ? aprParaMais(g) : null;
  const querBarra = o.orientacao || o.valores != null || o.legenda === false || aprFin(o.ymin) || aprFin(o.ymax);
  const querRedesenhar = !!m && (ehBarra ? (querBarra || !!o.ordem) : !!o.ordem);
  const soBarra = () => {   // controles que só existem em barras e colunas
    const l = [];
    if (o.orientacao) l.push('orientação'); if (o.valores != null) l.push('valores'); if (o.legenda === false) l.push('legenda'); if (aprFin(o.ymin) || aprFin(o.ymax)) l.push('limites do eixo');
    return l;
  };

  if (querRedesenhar) {
    const g2 = Object.assign({}, m, { ap: {} });
    if (o.ordem) { if (aprOrdenar(g2, o.ordem, tabelaCsv)) aplicados.push('ordem ' + APR_ORDENS[o.ordem]); else ignorados.push(o.ordem === 'original' ? 'ordem da tabela (não achei a coluna original)' : 'ordem'); }
    if (ehBarra) {
      const fixo = g2.empilhado || g2.pct100;
      if (o.orientacao) {
        if (fixo) ignorados.push('orientação (colunas empilhadas ficam na vertical)');
        else { g2.tipo = o.orientacao === 'horizontal' ? 'barras' : 'colunas'; g2.dim2 = false; aplicados.push('barras ' + (o.orientacao === 'horizontal' ? 'na horizontal' : 'na vertical')); }
      }
      if (o.valores != null) { g2.ap.valores = o.valores; aplicados.push(o.valores ? 'valores nas barras' : 'sem valores nas barras'); }
      if (o.legenda === false) { g2.ap.legenda = false; aplicados.push('sem legenda'); }
      if (aprFin(o.ymin) || aprFin(o.ymax)) {
        if (g2.pct100) ignorados.push('limites do eixo (colunas 100%)');
        else { if (aprFin(o.ymin)) g2.ap.ymin = o.ymin; if (aprFin(o.ymax)) g2.ap.ymax = o.ymax; aplicados.push('eixo de ' + (aprFin(o.ymin) ? o.ymin : 'automático') + ' a ' + (aprFin(o.ymax) ? o.ymax : 'automático')); }
      }
    } else soBarra().forEach((x) => ignorados.push(x));
    let novo = '';
    try { novo = graficoMaisSVG(g2); } catch (e) { novo = ''; }
    if (novo) { svg = novo; g = g2; }
    else { ignorados.length = 0; aplicados.length = 0; ignorados.push('ordem, orientação, valores, legenda e eixo (não consegui refazer este desenho)'); }
  } else if (!ehBarra) {
    soBarra().concat(o.ordem ? ['ordem'] : []).forEach((x) => ignorados.push(x));
  }

  if (o.paleta && APR_PALETAS[o.paleta]) { svg = aprPaleta(svg, o.paleta); aplicados.push('paleta ' + APR_PALETAS[o.paleta].nome.toLowerCase()); }
  let escala = 1;
  if (o.tamanho && APR_TAMANHOS[o.tamanho]) { escala = APR_TAMANHOS[o.tamanho]; svg = aprTamanho(svg, escala); aplicados.push('tamanho ' + o.tamanho); }

  const grafico = g === resp.grafico ? g : Object.assign({}, g);
  const nota = ignorados.length ? '\n\nAparência: não se aplica a este tipo de gráfico e ficou de fora: ' + ignorados.join(', ') + '.' : '';
  return Object.assign({}, resp, { svg: svg, grafico: grafico, texto: String(resp.texto || '') + nota, escala: escala, aparencia: { aplicados: aplicados, ignorados: ignorados } });
}
// Tabelas agrupadas (estilo tabela dinâmica) feitas inteiramente no aparelho: sem IA, sem rede, sem armazenamento.
// FONTE ÚNICA: navegador (via build) e testes. Nomes com prefixo "agr"/"AGR" (no navegador os módulos viram um arquivo só).
//
//   agruparEhPedido(texto)              -> true se o texto pede contagem/soma/média/resumo/tabela cruzada/faixas/top N
//   agruparEstrutura(texto)             -> true se o texto tem a forma "X por Y" (só vale com tabela e coluna numérica ou data)
//   agruparResponder(texto, tabelaCsv)  -> { tipo:'tabela', texto, csv, csvNome, tabela, ... } ou null (não é pedido de agrupamento)
//
// Cobre: agrupar por 1 ou 2 colunas; contagem, soma, média, mediana, mínimo, máximo e resumo (n, média, DP, mín., mediana, máx.);
// colunas de data por dia, semana, mês, trimestre, semestre, ano ou dia da semana; faixas numéricas ("faixas de 10", "5 faixas",
// "faixa etária"); filtros ("onde idade >= 60 e sexo = F", "entre 20 e 40", "em março de 2026"); top N / menores N; percentual
// (do total, da linha, da coluna); tabela cruzada; ordem alfabética/crescente/decrescente; exportação em CSV (separador ";", decimal ",").
// Dados ausentes ficam de fora do grupo, e a resposta diz quantos registros foram usados.
import { psiLerTabela, psiNorm, psiMediana, psiDp } from './psicometria.mjs';

const agrNorm = (s) => psiNorm(String(s == null ? '' : s)).replace(/\s+/g, ' ');
const agrEsc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const agrFin = (x) => typeof x === 'number' && Number.isFinite(x);
const agrCmp = (a, b) => String(a).localeCompare(String(b), 'pt-BR');

const AGR_MAX_LINHAS = 60;
const AGR_MAX_COLUNAS = 15;
const AGR_NOMES_FUN = { contagem: 'Contagem', soma: 'Soma', media: 'Média', mediana: 'Mediana', min: 'Mínimo', max: 'Máximo', resumo: 'Resumo' };
const AGR_MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const AGR_MESES_NOME = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const AGR_MES_ABR = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const AGR_DIAS_SEMANA = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];
const AGR_ETARIAS = [0, 6, 12, 18, 30, 60];

// Pedidos que são de outra ferramenta (explicação, teste estatístico, gráfico) não são tabelas agrupadas.
const AGR_BLOQUEIO = /\b(explique|explica|explicar|o que (e|significa|sao)|como funciona|por que|porque|defina|conceito|teste t|t de student|anova|correlac\w*|spearman|pearson|regress\w*|qui.?quadrado|cronbach|alfa|fatorial|mann|kruskal|wilcoxon|shapiro|normalidade|desvio|descritiva\w*|assimetria|curtose|grafico\w*|histograma|dispersao|pizza|rosca|boxplot|pareto)\b/;
const AGR_FORTE = /\b(agrup\w*|contagem|contar|conte|quantos|quantas|quantidade|numero de|soma|somar|some|media|mediana|total de|minimo|maximo|resumo|tabela cruzada|tabela dinamica|crosstab|cruzar|cruzamento|cruzando|top \d+|\d+ (maiores|menores)|faixas?)\b/;
const AGR_ESTRUTURA = /\b(por|segundo|conforme|faixas?|mensal\w*|anual\w*|semanal\w*|trimestral\w*|semestral\w*)\b/;
const AGR_FUN = [
  ['resumo', /\b(resumo|resuma|estatisticas?)\b/],
  ['contagem', /\b(contagem|contar|conte|quantos|quantas|quantidade|numero de|frequencia)\b/],
  ['soma', /\b(soma|somas|somar|some|totalizar|total de)\b/],
  ['mediana', /\bmediana\b/],
  ['media', /\b(media|medias|medio)\b/],
  ['min', /\b(minimo|minima|menor valor)\b/],
  ['max', /\b(maximo|maxima|maior valor)\b/]
];

export function agruparEhPedido(texto) {
  const n = agrNorm(texto).replace(/\bpor favor\b/g, ' ');
  return !!n && !AGR_BLOQUEIO.test(n) && AGR_FORTE.test(n);
}
export function agruparEstrutura(texto) {
  const n = agrNorm(texto).replace(/\bpor favor\b/g, ' ');
  return !!n && !AGR_BLOQUEIO.test(n) && AGR_ESTRUTURA.test(n);
}

// ------------------------------------------------------------------ formatação

function agrNumPt(x, dec) {
  const s = Math.abs(x).toFixed(dec), p = s.split('.');
  return (x < 0 && Number(s) !== 0 ? '-' : '') + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (p[1] ? ',' + p[1] : '');
}
function agrFmt(x, f) {
  if (!agrFin(x)) return '–';
  if (f === 'contagem') return agrNumPt(Math.round(x), 0);
  if (f === 'media' || f === 'mediana') return agrNumPt(x, 2);
  return Number.isInteger(x) ? agrNumPt(x, 0) : agrNumPt(x, 2);
}
const agrNumPlano = (x) => String(Math.round(x * 1e4) / 1e4).replace('.', ',');
const agrNumCsv = (x) => (agrFin(x) ? String(Math.round(x * 1e6) / 1e6).replace('.', ',') : '');
const agrPct = (x, total) => (total > 0 && agrFin(x) ? agrNumPt(x / total * 100, 1) + '%' : '–');
const agrCelula = (s) => String(s == null ? '' : s).replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
const agrCsvCel = (s) => { const t = String(s == null ? '' : s); return /[;"\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
const agrSlug = (s) => agrNorm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'tabela';

// ------------------------------------------------------------------ datas

function agrParseData(s) {
  const t = String(s == null ? '' : s).trim(); let m, y, mo, d;
  if ((m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})(?:[ T].*)?$/.exec(t))) { d = +m[1]; mo = +m[2]; y = +m[3]; }
  else if ((m = /^(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})(?:[ T].*)?$/.exec(t))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else return null;
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1900 || y > 2200) return null;
  const ts = Date.UTC(y, mo - 1, d);
  if (new Date(ts).getUTCMonth() !== mo - 1) return null;
  return { y: y, m: mo, d: d, dias: Math.floor(ts / 864e5) };
}
// Coluna de texto em que quase todo valor é uma data (dd/mm/aaaa, aaaa-mm-dd...). Devolve as datas lidas por linha, ou null.
function agrDatas(c) {
  if (c._agrDatas !== undefined) return c._agrDatas;
  let r = null;
  if (c.tipo === 'cat') {
    const arr = c.valores.map((v) => (v == null ? null : agrParseData(v)));
    const nn = c.valores.filter((v) => v != null).length, ok = arr.filter((x) => x).length;
    if (nn >= 2 && ok >= nn * 0.9) r = arr;
  }
  c._agrDatas = r; return r;
}
const agrEhData = (c) => !!agrDatas(c);
const agrDiaStr = (dias) => { const d = new Date(dias * 864e5), p = (x) => (x < 10 ? '0' : '') + x; return p(d.getUTCDate()) + '/' + p(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear(); };
// Cada granularidade vira um índice inteiro (para ordenar e preencher períodos sem registro).
const AGR_GRAN = {
  dia: { nome: 'dia', idx: (d) => d.dias, lab: agrDiaStr },
  semana: { nome: 'semana', idx: (d) => Math.floor((d.dias + 3) / 7), lab: (i) => 'sem. ' + agrDiaStr(i * 7 - 3) },
  mes: { nome: 'mês', idx: (d) => d.y * 12 + d.m - 1, lab: (i) => AGR_MES_ABR[i % 12] + '/' + Math.floor(i / 12) },
  trimestre: { nome: 'trimestre', idx: (d) => d.y * 4 + Math.floor((d.m - 1) / 3), lab: (i) => (i % 4 + 1) + 'º tri/' + Math.floor(i / 4) },
  semestre: { nome: 'semestre', idx: (d) => d.y * 2 + (d.m > 6 ? 1 : 0), lab: (i) => (i % 2 + 1) + 'º sem./' + Math.floor(i / 2) },
  ano: { nome: 'ano', idx: (d) => d.y, lab: (i) => String(i) },
  diasemana: { nome: 'dia da semana', idx: (d) => ((d.dias + 3) % 7 + 7) % 7, lab: (i) => AGR_DIAS_SEMANA[i], fixo: 7 }
};
const AGR_GRAN_RE = [
  ['diasemana', /\b(dias? da semana|dia semana)\b/],
  ['semana', /\b(?:por|a cada|cada) semanas?\b|\bsemanal\w*/],
  ['mes', /\b(?:por|a cada|cada) (?:mes|meses)\b|\bmensal\w*/],
  ['trimestre', /\b(?:por|a cada|cada) trimestres?\b|\btrimestral\w*/],
  ['semestre', /\b(?:por|a cada|cada) semestres?\b|\bsemestral\w*/],
  ['ano', /\b(?:por|a cada|cada) anos?\b|\banual\w*/],
  ['dia', /\b(?:por|a cada|cada) dias?\b|\bdiari\w*/]
];

// ------------------------------------------------------------------ faixas numéricas

function agrIntervalo(c) {
  let lo = Infinity, hi = -Infinity, inteiro = true;
  c.valores.forEach((v) => { if (agrFin(v)) { if (v < lo) lo = v; if (v > hi) hi = v; if (!Number.isInteger(v)) inteiro = false; } });
  return { lo: lo, hi: hi, inteiro: inteiro };
}
function agrPasso(lo, hi, k) {
  const bruto = (hi - lo) / Math.max(1, k) || 1, e = Math.pow(10, Math.floor(Math.log10(bruto))), f = bruto / e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e;
}
// Prepara a faixa (limite inferior incluído). Etárias: última faixa aberta ("60+"). Demais: faixas de mesmo tamanho.
function agrPrepararFaixa(dim) {
  const c = dim.col, iv = agrIntervalo(c); let cortes = dim.cortes;
  if (!agrFin(iv.lo)) return false;
  if (!cortes) {
    let p = dim.passo || agrPasso(iv.lo, iv.hi, dim.n || 8);
    if (iv.inteiro && p < 1) p = 1;
    cortes = []; let x = Math.floor(iv.lo / p) * p;
    for (let g = 0; g < 500; g++, x += p) { cortes.push(Math.round(x * 1e9) / 1e9); if (x > iv.hi) break; }
    if (cortes.length < 2) cortes.push(cortes[0] + p);
    dim.passo = p;
  }
  dim.cortes = cortes; dim.aberta = !!dim.etaria; dim.nFaixas = dim.aberta ? cortes.length : cortes.length - 1;
  dim.inteiro = iv.inteiro && cortes.every((x) => Number.isInteger(x));
  dim.rotulo = (q) => {
    const a = cortes[q], b = cortes[q + 1];
    if (b == null) return agrNumPlano(a) + '+';
    return dim.inteiro ? agrNumPlano(a) + '–' + agrNumPlano(b - 1) : agrNumPlano(a) + ' a < ' + agrNumPlano(b);
  };
  return true;
}

// ------------------------------------------------------------------ chaves de agrupamento

function agrChave(dim) {
  const c = dim.col;
  if (dim.tipo === 'data') {
    const ds = agrDatas(c), g = AGR_GRAN[dim.gran];
    return (i) => { const d = ds[i]; if (!d) return null; const k = g.idx(d); return { k: k, l: g.lab(k), o: k }; };
  }
  if (dim.tipo === 'faixa') {
    return (i) => {
      const v = c.valores[i], cs = dim.cortes;
      if (!agrFin(v) || v < cs[0] || (!dim.aberta && v >= cs[cs.length - 1])) return null;
      let q = dim.nFaixas - 1; while (q > 0 && v < cs[q]) q--;
      return { k: q, l: dim.rotulo(q), o: q };
    };
  }
  if (dim.tipo === 'num') return (i) => { const v = c.valores[i]; return agrFin(v) ? { k: v, l: agrNumPlano(v), o: v } : null; };
  return (i) => { const v = c.valores[i]; if (v == null) return null; const l = String(v).trim() || '(vazio)'; return { k: agrNorm(l), l: l, o: null }; };
}
function agrRotuloDim(d) {
  if (d.tipo === 'data') return d.col.nome + ' (' + AGR_GRAN[d.gran].nome + ')';
  if (d.tipo === 'faixa') return d.col.nome + (d.etaria ? ' (faixas etárias)' : ' (faixas de ' + agrNumPlano(d.passo) + ')');
  return d.col.nome;
}

// ------------------------------------------------------------------ filtros

function agrNumero(s) {
  let t = String(s == null ? '' : s).trim();
  if (!/^[-+]?[\d.,]+$/.test(t)) return NaN;
  if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.'); else if (/^[-+]?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const x = parseFloat(t); return Number.isFinite(x) ? x : NaN;
}
const AGR_OPS = [
  ['>=', /^(?:>=|=>|≥)\s*(.+)$/], ['>=', /^(?:maior ou igual (?:a |que )?|no minimo |a partir de |pelo menos )(.+)$/],
  ['<=', /^(?:<=|=<|≤)\s*(.+)$/], ['<=', /^(?:menor ou igual (?:a |que )?|no maximo |ate )(.+)$/],
  ['!=', /^(?:!=|<>|diferente de |diferente |nao e |nao eh |exceto )(.+)$/],
  ['>', /^(?:>|maior que |maior |acima de |superior a |mais de |depois de |apos )(.+)$/],
  ['<', /^(?:<|menor que |menor |abaixo de |inferior a |menos de |antes de )(.+)$/],
  ['contem', /^(?:contem |contendo |tem |com )(.+)$/],
  ['=', /^(?:==|=)\s*(.+)$/], ['=', /^(?:igual a |igual |e |eh |seja |sao |for |foi |em |de |do |da |no |na )(.+)$/]
];
const AGR_SIM = { '>=': '>=', '<=': '<=', '>': '>', '<': '<', '=': '=', '!=': '≠', 'contem': 'contém', 'entre': 'entre' };
function agrLimparValor(v) {
  return String(v).replace(/\s+(?:com|ordem|em ordem|ordenad\w*|top|por)\b.*$/, '').replace(/^["'“‘]|["'”’]$/g, '').replace(/[\s,]+(?:e|ou)?\s*$/, '').trim();
}
function agrMencoes(n, cols) {
  const out = [];
  cols.forEach((c) => {
    if (!c.norm) return;
    const nomes = [c.norm]; const alt = c.norm.replace(/[_\-]+/g, ' '); if (alt !== c.norm) nomes.push(alt);
    for (let i = 0; i < nomes.length; i++) {
      const m = new RegExp('(^|[^a-z0-9_])(' + agrEsc(nomes[i]) + ')(?![a-z0-9_])').exec(n);
      if (m) { out.push({ c: c, pos: m.index + m[1].length, fim: m.index + m[1].length + nomes[i].length }); return; }
    }
  });
  out.sort((a, b) => a.pos - b.pos);
  return out.filter((a) => !out.some((b) => b !== a && b.pos <= a.pos && b.fim >= a.fim && (b.fim - b.pos) > (a.fim - a.pos)));
}
// Lê condições "coluna operador valor" num trecho de texto; o valor de cada coluna vai até a próxima coluna citada.
function agrLerCondicoes(trecho, cols) {
  const ms = agrMencoes(trecho, cols), saida = [];
  ms.forEach((m, k) => {
    const seg = trecho.slice(m.fim, k + 1 < ms.length ? ms[k + 1].pos : trecho.length).trim().replace(/[\s,]+(?:e|ou)?\s*$/, '').trim();
    if (!seg) return;
    let r, e = /^entre\s+(.+?)\s+e\s+(.+)$/.exec(seg);
    if (e) { saida.push({ col: m.c, op: 'entre', a: agrLimparValor(e[1]), b: agrLimparValor(e[2]) }); return; }
    for (let i = 0; i < AGR_OPS.length; i++) {
      r = AGR_OPS[i][1].exec(seg);
      if (r) { saida.push({ col: m.c, op: AGR_OPS[i][0], a: agrLimparValor(r[1]) }); return; }
    }
  });
  return saida.filter((c) => c.a !== '');
}
function agrOriginalCat(c, norm) {
  for (let i = 0; i < c.valores.length; i++) if (c.valores[i] != null && agrNorm(c.valores[i]) === norm) return String(c.valores[i]).trim();
  return null;
}
function agrPeriodo(c, mes, ano) {
  const ds = agrDatas(c);
  return {
    texto: c.nome + ' em ' + (mes ? AGR_MESES_NOME[mes - 1] : '') + (mes && ano ? ' de ' : '') + (ano || ''),
    fn: (i) => { const d = ds[i]; return !!d && (!ano || d.y === ano) && (!mes || d.m === mes); }
  };
}
// Transforma uma condição em função(linha) -> booleano. Devolve { erro } se não der para aplicar.
function agrFiltro(cond) {
  const c = cond.col, ds = agrDatas(c), op = cond.op;
  if (ds) {
    const dd = (s) => { const d = agrParseData(s); return d ? d.dias : null; };
    if (op === '=' || op === '!=') {
      let m = /^(\d{4})$/.exec(cond.a), p = null;
      if (m) p = agrPeriodo(c, 0, +m[1]);
      else if ((m = new RegExp('^(' + AGR_MESES.join('|') + ')(?:\\s+(?:de|do)\\s+(\\d{4}))?$').exec(cond.a))) p = agrPeriodo(c, AGR_MESES.indexOf(m[1]) + 1, m[2] ? +m[2] : 0);
      if (p) return op === '=' ? p : { texto: p.texto.replace(' em ', ' fora de '), fn: (i) => !!ds[i] && !p.fn(i) };
      const x = dd(cond.a); if (x == null) return { erro: 'Não entendi a data “' + cond.a + '” do filtro em ' + c.nome + '. Use dd/mm/aaaa.' };
      return { texto: c.nome + ' ' + AGR_SIM[op] + ' ' + cond.a, fn: (i) => !!ds[i] && (op === '=' ? ds[i].dias === x : ds[i].dias !== x) };
    }
    if (op === 'entre') {
      const a = dd(cond.a), b = dd(cond.b); if (a == null || b == null) return { erro: 'Não entendi as datas do filtro “entre” em ' + c.nome + '. Use dd/mm/aaaa.' };
      return { texto: c.nome + ' entre ' + cond.a + ' e ' + cond.b, fn: (i) => !!ds[i] && ds[i].dias >= Math.min(a, b) && ds[i].dias <= Math.max(a, b) };
    }
    const x = dd(cond.a); if (x == null || op === 'contem') return { erro: 'Não entendi o filtro de data “' + cond.a + '” em ' + c.nome + '. Use dd/mm/aaaa.' };
    const cmp = { '>=': (v) => v >= x, '<=': (v) => v <= x, '>': (v) => v > x, '<': (v) => v < x }[op];
    return { texto: c.nome + ' ' + AGR_SIM[op] + ' ' + cond.a, fn: (i) => !!ds[i] && cmp(ds[i].dias) };
  }
  if (c.tipo === 'num') {
    const a = agrNumero(cond.a), b = op === 'entre' ? agrNumero(cond.b) : 0;
    if (op === '=' || op === '!=') {
      const lista = cond.a.split(/\s+ou\s+|\s*;\s*/).map(agrNumero);
      if (lista.some((x) => !agrFin(x))) return { erro: 'O filtro de ' + c.nome + ' precisa de número (“' + cond.a + '”).' };
      return { texto: c.nome + ' ' + AGR_SIM[op] + ' ' + cond.a, fn: (i) => { const v = c.valores[i]; return agrFin(v) && (lista.indexOf(v) >= 0) === (op === '='); } };
    }
    if (!agrFin(a) || (op === 'entre' && !agrFin(b)) || op === 'contem') return { erro: 'O filtro de ' + c.nome + ' precisa de número (“' + cond.a + '”).' };
    const f = { '>=': (v) => v >= a, '<=': (v) => v <= a, '>': (v) => v > a, '<': (v) => v < a, 'entre': (v) => v >= Math.min(a, b) && v <= Math.max(a, b) }[op];
    return { texto: c.nome + (op === 'entre' ? ' entre ' + cond.a + ' e ' + cond.b : ' ' + AGR_SIM[op] + ' ' + cond.a), fn: (i) => { const v = c.valores[i]; return agrFin(v) && f(v); } };
  }
  if (op === '=' || op === '!=') {
    const lista = cond.a.split(/\s+ou\s+|\s*;\s*/).map((s) => s.trim()).filter(Boolean);
    const orig = lista.map((s) => agrOriginalCat(c, s) || s);
    return { texto: c.nome + ' ' + AGR_SIM[op] + ' ' + orig.join(' ou '), fn: (i) => { const v = c.valores[i]; return v != null && (lista.indexOf(agrNorm(v)) >= 0) === (op === '='); } };
  }
  if (op === 'contem') return { texto: c.nome + ' contém ' + cond.a, fn: (i) => { const v = c.valores[i]; return v != null && agrNorm(v).indexOf(cond.a) >= 0; } };
  return { erro: 'O filtro “' + AGR_SIM[op] + '” só serve para coluna numérica ou de data (' + c.nome + ' é de categorias).' };
}

// ------------------------------------------------------------------ interpretar o pedido

// Proteção de grupos pequenos: "ocultando grupos com menos de 5 casos", "sem grupos com menos de 5", "mínimo de 5 casos", "ocultar grupos pequenos" (= 5).
const AGR_MIN_LISTA = [
  /\b(?:(?:ocult|suprim|esconde|omit|proteg|anonimiz|sigil|descart|exclu)\w*|sem)\s+(?:os |as |todos os |todas as )?(?:grupos?|celulas?|categorias?|linhas?|colunas?)\s+(?:com |de |que tenham |que tem |tendo )?(?:menos de|abaixo de|menor(?:es)? que|inferior(?:es)? a)\s*(\d{1,3})\b(?:\s+(?:casos|registros|pessoas|familias|ocorrencias|atendimentos))?/,
  /\b(?:minimo|min)\s*(?:de\s*)?(\d{1,3})\s+(?:casos|registros|pessoas|familias|ocorrencias|atendimentos)\b(?:\s+por\s+(?:grupo|celula|categoria))?/,
  /\bk[ -]?anonimat\w*\s*(?:de\s*)?(\d{1,3})\b/
];
const AGR_MIN_PADRAO = /\b(?:ocult|suprim|esconde|omit|proteg|anonimiz)\w*\s+(?:os |as )?(?:grupos?|celulas?|categorias?)\s+pequen\w+|\bsigilo estatistico\b|\bproteg\w* (?:a )?privacidade\b|\bprotecao de privacidade\b/;
function agrMinimoLer(n) {
  let m = null, k = 0;
  for (let i = 0; i < AGR_MIN_LISTA.length && !m; i++) { m = AGR_MIN_LISTA[i].exec(n); if (m) k = +m[1]; }
  if (!m && (m = AGR_MIN_PADRAO.exec(n))) k = 5;
  if (!m) return { k: 0, n: n };
  return { k: Math.max(2, Math.min(50, k)), n: n.replace(m[0], ' ').replace(/\s+/g, ' ') };
}
// Quantos casos no mínimo cada grupo precisa ter para aparecer (0 = sem proteção).
export function agruparMinimo(texto) { return agrMinimoLer(agrNorm(texto).replace(/\bpor favor\b/g, ' ')).k; }
// O que os gráficos copiam do cálculo quando ele aplicou a proteção: { protegido: { min, ocultos }, notas } ou null.
// Frase de "registros usados": com grupo oculto, não diz o total (a diferença revelaria o tamanho do grupo escondido).
export function agruparUsadosTxt(usados, total, protegido) {
  if (protegido && protegido.ocultos) return (protegido.exibidos == null ? usados : protegido.exibidos) + ' registro(s) nos grupos exibidos';
  return usados + ' de ' + total + ' registros usados' + (usados < total ? ' (o resto ficou de fora por filtro ou por valor ausente)' : '');
}
export function agruparProtecao(ad) {
  if (!ad || ad.erro || ad.semColunas || !ad.r || !ad.r.protegido) return null;
  return { protegido: ad.r.protegido, notas: (ad.r.notas || []).filter((x) => /^Proteção de privacidade/.test(x)) };
}
function agrOpcoes(n) {
  const o = { top: null, pct: null, ordem: null };
  let m = /\b(?:top|os|as)?\s*(\d{1,3})\s+(maiores|menores|primeir[oa]s?|ultim[oa]s?|principais|melhores|piores)\b/.exec(n);
  if (m) o.top = { n: +m[1], dir: /menores|ultim|piores/.test(m[2]) ? 'asc' : 'desc' };
  else if ((m = /\btop\s*(\d{1,3})\b/.exec(n))) o.top = { n: +m[1], dir: 'desc' };
  if (/percentual|porcentagem|percentagem|proporcao|%/.test(n)) {
    o.pct = /\b(?:da|de cada|por|na|sobre a|em relacao a) linhas?\b/.test(n) ? 'linha' : /\b(?:da|de cada|por|na|sobre a|em relacao a) colunas?\b/.test(n) ? 'coluna' : /\b(?:do|sobre o|geral)\s*total\b|\bgeral\b/.test(n) ? 'total' : 'auto';
  }
  if (/alfabetic/.test(n)) o.ordem = 'alfa';
  else if (/\bdecrescente\b|\bdo maior para o menor\b/.test(n)) o.ordem = 'desc';
  else if (/\bcrescente\b|\bdo menor para o maior\b/.test(n)) o.ordem = 'asc';
  return o;
}
// Tira do texto o que já foi lido como opção, para não confundir com colunas ("por ordem alfabética", "top 5", "com percentual").
function agrSemOpcoes(n) {
  return n
    .replace(/\b(?:top|os|as)?\s*\d{1,3}\s+(?:maiores|menores|primeir[oa]s?|ultim[oa]s?|principais|melhores|piores)\b/g, ' ')
    .replace(/\btop\s*\d{1,3}\b/g, ' ')
    .replace(/\b(?:em |por )?ordem (?:alfabetica|crescente|decrescente)\b|\bdo (?:maior|menor) para o (?:menor|maior)\b/g, ' ')
    .replace(/(?:\b(?:com|e|mais|incluindo)\s+)?(?:\b(?:o|a)\s+)?(?:percentual|porcentagem|percentagem|proporcao|%)(?:\s+(?:da|de cada|do|sobre a|sobre o|por|na|em relacao a)\s+(?:linhas?|colunas?|total))?/g, ' ')
    .replace(/\bpor (?:contagem|frequencia|quantidade|total|soma|media|mediana|minimo|maximo)\b/g, ' ')
    .replace(/\s+/g, ' ');
}

function agrAjuda(esp) {
  const cols = esp.cols, cats = cols.filter((c) => c.tipo === 'cat' && !agrEhData(c)), datas = cols.filter(agrEhData), nums = cols.filter((c) => c.tipo === 'num');
  const nome = (l) => l.slice(0, 8).map((c) => c.nome).join(', ');
  const ex = [];
  if (cats[0]) ex.push('“contagem por ' + cats[0].nome + '”');
  if (nums[0] && cats[0]) ex.push('“média de ' + nums[0].nome + ' por ' + cats[0].nome + '”');
  if (cats[1]) ex.push('“tabela cruzada de ' + cats[0].nome + ' por ' + cats[1].nome + ' com percentual da linha”');
  if (datas[0]) ex.push('“atendimentos por mês”');
  if (nums[0]) ex.push('“agrupar ' + nums[0].nome + ' em faixas de 10”');
  if (nums[0] && cats[0]) ex.push('“soma de ' + nums[0].nome + ' por ' + cats[0].nome + ' onde ' + (nums[1] || nums[0]).nome + ' >= 60”');
  if (cats[0]) ex.push('“top 5 ' + cats[0].nome + '”');
  return 'Não entendi por qual coluna agrupar.\n\n' +
    (cats.length ? '- Para agrupar: ' + nome(cats) + '\n' : '') +
    (datas.length ? '- Datas (por dia, semana, mês, trimestre, semestre, ano ou dia da semana): ' + nome(datas) + '\n' : '') +
    (nums.length ? '- Para somar, tirar média etc.: ' + nome(nums) + '\n' : '') +
    (ex.length ? '\nExemplos: ' + ex.join(', ') + '.' : '');
}

function agrInterpretar(texto, tabela, direto, forcar) {
  const cols = tabela.colunas.filter((c) => !c.pii && !c.id);
  if (!cols.length) return null;
  const dataCols = cols.filter(agrEhData);
  let n = agrNorm(texto).replace(/\bpor favor\b/g, ' ');
  // plural de nome de coluna ("bairros", "sexos") vale como o próprio nome
  cols.forEach((c) => { if (c.norm && c.norm.length > 2) n = n.replace(new RegExp('(^|[^a-z0-9_])(' + agrEsc(c.norm) + ')(?:s|es)(?![a-z0-9_])', 'g'), '$1$2'); });
  const pm = agrMinimoLer(n); n = pm.n;
  const op = agrOpcoes(n), filtros = [], avisos = [];

  // filtros por período ("em março de 2026", "em 2026")
  const achouMes = new RegExp('\\b(?:em|no mes de|durante|no mes)\\s+(' + AGR_MESES.join('|') + ')(?:\\s+(?:de|do)\\s+(\\d{4}))?\\b').exec(n);
  const achouAno = !achouMes && /\b(?:em|no ano de|durante|no ano)\s+(\d{4})\b/.exec(n);
  let nBase = n;
  if (dataCols.length && (achouMes || achouAno)) {
    const m0 = achouMes || achouAno, dc = (agrMencoes(n, dataCols)[0] || {}).c || dataCols[0];
    const p = achouMes ? agrPeriodo(dc, AGR_MESES.indexOf(achouMes[1]) + 1, achouMes[2] ? +achouMes[2] : 0) : agrPeriodo(dc, 0, +achouAno[1]);
    filtros.push(p); nBase = n.replace(m0[0], ' ');
  }
  // filtros "onde coluna operador valor"
  let nMain = nBase;
  const reKw = /\b(onde|quando|em que|filtrand\w+|considerando|somente|apenas|so|com|cujo|cujos|cuja|cujas|para)\b/g; let km;
  while ((km = reKw.exec(nBase))) {
    const conds = agrLerCondicoes(nBase.slice(km.index + km[0].length), cols);
    if (!conds.length) continue;
    const feitos = [];
    for (let i = 0; i < conds.length; i++) { const f = agrFiltro(conds[i]); if (f.erro) return { erro: f.erro }; feitos.push(f); }
    feitos.forEach((f) => filtros.push(f)); nMain = nBase.slice(0, km.index); break;
  }
  nMain = agrSemOpcoes(nMain).trim();

  // função
  let fun = null, pos = Infinity;
  AGR_FUN.forEach((p) => { const m = p[1].exec(n); if (m && m.index < pos) { pos = m.index; fun = p[0]; } });

  const men = agrMencoes(nMain, cols);
  const iPor = nMain.search(/\b(?:por|segundo|conforme|agrupad[oa]s? (?:por|em)|em funcao d[aeo]s?|distribuid[oa]s? (?:por|em)|cruzad[oa]s? (?:por|com))\b/);
  const cruzada = /\b(tabela cruzada|tabulacao cruzada|crosstab|cruzar|cruzamento|cruzando|tabela dinamica)\b/.test(nMain);
  const depois = (m) => iPor >= 0 && m.pos >= iPor;

  // faixas
  const fx = {};
  let m;
  // coluna que já é uma faixa pronta ("Faixa etária", "Faixa de renda familiar" em cadastros): citá-la não pede faixas numéricas novas
  let nFx = nMain;
  men.forEach((x) => { if (x.c.tipo === 'cat' && /\bfaixas?\b/.test(x.c.norm)) nFx = nFx.split(x.c.norm).join(' '); });
  if (/\bfaixas? etarias?\b/.test(nFx)) fx.etaria = true;
  if ((m = /\bfaixas? de (\d+(?:[.,]\d+)?)\b/.exec(nFx))) fx.passo = agrNumero(m[1]);
  else if ((m = /\b(\d{1,2}) (?:faixas|grupos|intervalos|classes)\b/.exec(nFx))) fx.n = +m[1];
  else if (/\b(faixas?|intervalos?|classes)\b/.test(nFx)) fx.auto = true;
  const comFaixa = !!(fx.etaria || fx.passo || fx.n || fx.auto);

  const cand = [];        // dimensões candidatas, com posição no texto
  const vals = [];
  let alvoFaixa = null;
  if (comFaixa) {
    const numM = men.filter((x) => x.c.tipo === 'num');
    const idade = cols.find((c) => c.tipo === 'num' && /(^|[^a-z])(idade|age|anos)([^a-z]|$)/.test(c.norm));
    alvoFaixa = fx.etaria ? (idade || (numM.find(depois) || numM[0] || {}).c) : ((numM.find(depois) || numM[0] || {}).c || idade);
    if (!alvoFaixa) return { erro: 'Não achei uma coluna numérica para agrupar em faixas. Colunas numéricas: ' + (cols.filter((c) => c.tipo === 'num').map((c) => c.nome).join(', ') || 'nenhuma') + '.' };
    const pm = men.find((x) => x.c === alvoFaixa);
    cand.push({ pos: pm ? pm.pos : (iPor >= 0 ? iPor : 0), dim: { tipo: 'faixa', col: alvoFaixa, etaria: !!fx.etaria, passo: fx.etaria ? null : fx.passo, n: fx.n } });
  }
  men.forEach((x) => {
    const c = x.c; if (c === alvoFaixa) return;
    if (agrEhData(c)) { if (cruzada || depois(x) || iPor < 0) cand.push({ pos: x.pos, dim: { tipo: 'data', col: c, gran: null } }); return; }
    if (c.tipo === 'cat') { cand.push({ pos: x.pos, dim: { tipo: 'cat', col: c } }); return; }
    if (depois(x) || (cruzada && c.nUnicos <= 12)) cand.push({ pos: x.pos, dim: { tipo: 'num', col: c } }); else vals.push(c);
  });
  // granularidade de data ("por mês", "mensal"); se uma coluna se chama "mes", ela vale como coluna comum
  const nomesCol = {}; cols.forEach((c) => { nomesCol[c.norm] = 1; });
  for (let i = 0; i < AGR_GRAN_RE.length && dataCols.length; i++) {
    const g = AGR_GRAN_RE[i], mg = g[1].exec(nMain);
    if (!mg) continue;
    const palavra = g[0] === 'mes' ? 'mes' : g[0] === 'diasemana' ? '' : g[0];
    if (palavra && nomesCol[palavra]) continue;
    const dc = cand.find((x) => x.dim.tipo === 'data');
    if (dc) { if (!dc.dim.gran) dc.dim.gran = g[0]; }
    else cand.push({ pos: mg.index, dim: { tipo: 'data', col: (men.find((x) => agrEhData(x.c)) || {}).c || dataCols[0], gran: g[0] } });
    break;
  }
  cand.forEach((x) => { if (x.dim.tipo === 'data' && !x.dim.gran) x.dim.gran = 'mes'; });
  cand.sort((a, b) => a.pos - b.pos);
  let dims = cand.map((x) => x.dim);
  // tabela cruzada sem duas colunas citadas: completa com as primeiras categorias
  if (cruzada && dims.length < 2) {
    cols.filter((c) => (c.tipo === 'cat' && !agrEhData(c) && !dims.some((d) => d.col === c))).slice(0, 2 - dims.length).forEach((c) => dims.push({ tipo: 'cat', col: c }));
  }
  if (dims.length > 2) { avisos.push('Usei só as duas primeiras colunas de agrupamento (' + dims.slice(0, 2).map((d) => d.col.nome).join(' e ') + ').'); dims = dims.slice(0, 2); }

  const base = { cols: cols, filtros: filtros, avisos: avisos };
  if (!dims.length && !vals.length) {
    if (forcar) return Object.assign({ semColunas: true }, base);
    return direto && /\b(agrup\w*|por|cruz\w*|tabela dinamica|crosstab|faixas?)\b/.test(n) ? Object.assign({ ajuda: true }, base) : null;
  }
  // dimensão numérica com muitos valores distintos vira faixas automáticas
  for (let i = 0; i < dims.length; i++) {
    const d = dims[i];
    if (d.tipo === 'num' && d.col.nUnicos > 30) { d.tipo = 'faixa'; d.n = 8; avisos.push(d.col.nome + ' tem muitos valores distintos: agrupei em faixas. Peça “faixas de N” para escolher o tamanho.'); }
    if (d.tipo === 'faixa' && !agrPrepararFaixa(d)) return { erro: 'A coluna ' + d.col.nome + ' não tem números para agrupar em faixas.' };
  }
  const resumo = fun === 'resumo';
  const funAuto = !fun;
  if (!fun) fun = vals.length ? 'media' : 'contagem';
  if (['soma', 'media', 'mediana', 'min', 'max', 'resumo'].indexOf(fun) >= 0 && !vals.length) {
    const nums = cols.filter((c) => c.tipo === 'num');
    return { erro: 'Para calcular ' + AGR_NOMES_FUN[fun].toLowerCase() + ', indique uma coluna numérica' + (nums.length ? ' (' + nums.slice(0, 8).map((c) => c.nome).join(', ') + ')' : '') + '. Exemplo: “' + AGR_NOMES_FUN[fun].toLowerCase() + ' de ' + (nums[0] ? nums[0].nome : 'valor') + (dims[0] ? ' por ' + dims[0].col.nome : '') + '”.' };
  }
  if (dims.length === 2 && vals.length > 1) { avisos.push('Com duas colunas de agrupamento usei só ' + vals[0].nome + '.'); vals.length = 1; }
  if (resumo && dims.length && vals.length > 1) { avisos.push('Para o resumo por grupo usei só ' + vals[0].nome + '.'); vals.length = 1; }
  if (funAuto && vals.length) avisos.push('Como você não disse a função, usei a média; para somar, peça “soma de ' + vals[0].nome + '”.');
  if (fx.etaria) avisos.push('Faixas etárias usadas: 0–5, 6–11, 12–17, 18–29, 30–59 e 60+. Para outras, peça “faixas de 10”.');
  if (alvoFaixa && fx.etaria) dims.forEach((d) => { if (d.tipo === 'faixa' && d.etaria) { d.cortes = AGR_ETARIAS.slice(); agrPrepararFaixa(d); } });
  return Object.assign({ spec: { dims: dims, vals: vals, fun: fun, resumo: resumo, pct: op.pct, ordem: op.ordem, top: op.top, min: pm.k } }, base);
}

// ------------------------------------------------------------------ cálculo

function agrSoma(xs) { let s = 0; for (let i = 0; i < xs.length; i++) s += xs[i]; return s; }
function agrAgg(f, xs) {
  if (f === 'contagem') return xs.length;
  if (!xs.length) return NaN;
  if (f === 'soma') return agrSoma(xs);
  if (f === 'media') return agrSoma(xs) / xs.length;
  if (f === 'mediana') return psiMediana(xs);
  let r = xs[0]; for (let i = 1; i < xs.length; i++) r = f === 'min' ? Math.min(r, xs[i]) : Math.max(r, xs[i]);
  return r;
}
// valores numéricos dos registros; sem coluna de valor, cada registro vale 1 (contagem de linhas)
const agrValores = (recs, col) => (col ? recs.map((r) => col.valores[r.i]).filter(agrFin) : recs.map(() => 1));
function agrStats(xs) {
  const n = xs.length; if (!n) return { n: 0, media: NaN, dp: NaN, min: NaN, mediana: NaN, max: NaN };
  return { n: n, media: agrSoma(xs) / n, dp: n > 1 ? psiDp(xs) : NaN, min: agrAgg('min', xs), mediana: psiMediana(xs), max: agrAgg('max', xs) };
}
function agrAgrupar(recs, chave) {
  const mapa = new Map();
  recs.forEach((rec) => { const r = rec[chave]; let g = mapa.get(r.k); if (!g) { g = { r: r, recs: [] }; mapa.set(r.k, g); } g.recs.push(rec); });
  return mapa;
}
function agrOrdenarNatural(lista, dim) {
  if (dim.tipo === 'cat') lista.sort((a, b) => agrCmp(a.r.l, b.r.l)); else lista.sort((a, b) => a.r.o - b.r.o);
}
// completa períodos e faixas sem registro (só para contagem e soma, que aceitam zero)
function agrPreencher(mapa, dim) {
  const ks = Array.from(mapa.keys()); if (!ks.length) return;
  if (dim.tipo === 'data') {
    const g = AGR_GRAN[dim.gran]; let lo = Math.min.apply(null, ks), hi = Math.max.apply(null, ks);
    if (g.fixo) { lo = 0; hi = g.fixo - 1; }
    if (hi - lo > 500) return;
    for (let k = lo; k <= hi; k++) if (!mapa.has(k)) mapa.set(k, { r: { k: k, l: g.lab(k), o: k }, recs: [] });
  } else if (dim.tipo === 'faixa') {
    const lo = Math.min.apply(null, ks), hi = Math.max.apply(null, ks);
    for (let k = lo; k <= hi; k++) if (!mapa.has(k)) mapa.set(k, { r: { k: k, l: dim.rotulo(k), o: k }, recs: [] });
  }
}

function agrCalcular(tabela, spec, filtros) {
  const dims = spec.dims, vals = spec.vals, f = spec.fun, val0 = vals[0] || null;
  const k0 = dims[0] ? agrChave(dims[0]) : null, k1 = dims[1] ? agrChave(dims[1]) : null;
  let recs = [];
  for (let i = 0; i < tabela.n; i++) {
    if (filtros.some((x) => !x.fn(i))) continue;
    const rec = { i: i, r: null, c: null };
    if (k0) { rec.r = k0(i); if (!rec.r) continue; }
    if (k1) { rec.c = k1(i); if (!rec.c) continue; }
    recs.push(rec);
  }
  const usados = val0 ? recs.filter((r) => agrFin(val0.valores[r.i])).length : recs.length;
  // Proteção: grupo (linha ou coluna) com menos de N registros sai inteiro, antes de qualquer total, percentual ou gráfico.
  // Repete até estabilizar, porque tirar uma coluna pode deixar uma linha abaixo do mínimo.
  const minK = spec.min || 0; let protegido = null;
  if (minK) {
    const sai = new Set(); let mudou = dims.length > 0, volta = 0;
    while (mudou && volta++ < 10) {
      mudou = false;
      ['r', 'c'].slice(0, dims.length).forEach((ch) => {
        const cont = new Map(); recs.forEach((r) => cont.set(r[ch].k, (cont.get(r[ch].k) || 0) + 1));
        const peq = new Set(); cont.forEach((q, k) => { if (q < minK) peq.add(k); });
        if (peq.size) { peq.forEach((k) => sai.add(ch + ':' + k)); recs = recs.filter((r) => !peq.has(r[ch].k)); mudou = true; }
      });
    }
    protegido = { min: minK, ocultos: sai.size, exibidos: recs.length };
  }
  const aditivo = f === 'contagem' || f === 'soma';
  const nomeFun = AGR_NOMES_FUN[f];
  const rotuloDims = dims.map(agrRotuloDim);
  let titulo = spec.resumo ? 'Resumo de ' + vals.map((v) => v.nome).join(' e ')
    : f === 'contagem' ? (vals.length ? 'Contagem de ' + vals.map((v) => v.nome).join(' e ') : 'Contagem de registros')
    : nomeFun + ' de ' + vals.map((v) => v.nome).join(' e ');
  if (rotuloDims.length) titulo += ' por ' + rotuloDims.join(' e ');
  const out = { titulo: titulo, usados: usados, total: tabela.n, notas: [], cab: [], linhas: [], csvCab: [], csvLinhas: [], nota2d: '' };
  if (protegido) {
    out.protegido = protegido;
    if (protegido.ocultos) out.notas.push('Proteção de privacidade: ' + protegido.ocultos + ' grupo(s) com menos de ' + minK + ' casos ficaram de fora' + (dims.length === 1 && dims[0].tipo !== 'cat' ? ' (períodos ou faixas ocultos não são preenchidos com zero)' : '') + '.');
    if (dims.length && !recs.length) { out.vazio = true; return out; }
  }

  // ---- sem agrupamento: uma linha por coluna de valor
  if (!dims.length) {
    if (spec.resumo) {
      out.cab = ['Variável', 'n', 'Média', 'DP', 'Mín.', 'Mediana', 'Máx.']; out.csvCab = out.cab.slice();
      vals.forEach((v) => { const s = agrStats(agrValores(recs, v)); out.linhas.push([v.nome, agrNumPt(s.n, 0), agrFmt(s.media, 'media'), agrFmt(s.dp, 'media'), agrFmt(s.min, 'soma'), agrFmt(s.mediana, 'media'), agrFmt(s.max, 'soma')]); out.csvLinhas.push([v.nome, s.n, agrNumCsv(s.media), agrNumCsv(s.dp), agrNumCsv(s.min), agrNumCsv(s.mediana), agrNumCsv(s.max)]); });
    } else {
      out.cab = ['Coluna', nomeFun]; out.csvCab = out.cab.slice();
      vals.forEach((v) => { const x = agrAgg(f, agrValores(recs, v)); out.linhas.push([v.nome, agrFmt(x, f)]); out.csvLinhas.push([v.nome, agrNumCsv(x)]); });
      out.cab = ['Coluna', nomeFun]; out.titulo = nomeFun + ' de ' + vals.map((v) => v.nome).join(' e ');
    }
    out.dados = { kind: '0d', rotulos: vals.map((v) => v.nome), brutos: vals.map((v) => agrValores(recs, v)) };
    return out;
  }

  // ---- uma coluna de agrupamento
  if (dims.length === 1) {
    const mapa = agrAgrupar(recs, 'r');
    if (!minK && (aditivo && !vals.length || f === 'soma' || f === 'contagem')) agrPreencher(mapa, dims[0]);
    let lista = Array.from(mapa.values());
    if (spec.resumo) {
      lista.forEach((g) => { g.xs = agrValores(g.recs, val0); g.s = agrStats(g.xs); g.v = g.s.media; });
      lista = lista.filter((g) => g.xs.length);
    } else {
      lista.forEach((g) => { g.vs = (vals.length ? vals : [null]).map((c) => agrAgg(f, agrValores(g.recs, c))); g.v = g.vs[0]; g.n = val0 ? agrValores(g.recs, val0).length : g.recs.length; });
      if (!aditivo || vals.length) lista = lista.filter((g) => g.n > 0);
    }
    if (!lista.length) { out.vazio = true; return out; }
    const natural = dims[0].tipo !== 'cat';
    if (spec.top || (spec.ordem === 'asc' || spec.ordem === 'desc')) {
      const dir = spec.top ? spec.top.dir : spec.ordem;
      lista.sort((a, b) => (dir === 'asc' ? a.v - b.v : b.v - a.v) || agrCmp(a.r.l, b.r.l));
    } else if (spec.ordem === 'alfa' && !natural) agrOrdenarNatural(lista, dims[0]);
    else if (natural) agrOrdenarNatural(lista, dims[0]);
    else lista.sort((a, b) => (b.v - a.v) || agrCmp(a.r.l, b.r.l));
    const totalGeral = lista.reduce((s, g) => s + g.recs.length, 0);
    let ocultos = 0;
    if (spec.top && lista.length > spec.top.n) { ocultos = lista.length - spec.top.n; lista = lista.slice(0, spec.top.n); out.notas.push('Mostrando os ' + spec.top.n + (spec.top.dir === 'asc' ? ' menores' : ' primeiros') + ' (' + ocultos + ' grupo(s) ficaram de fora).'); }
    const todosRecs = [].concat.apply([], lista.map((g) => g.recs));
    const totalRotulo = ocultos || protegido && protegido.ocultos ? '**Total (exibidos)**' : '**Total**';
    const cabDim = rotuloDims[0];
    if (spec.resumo) {
      out.cab = [cabDim, 'n', 'Média', 'DP', 'Mín.', 'Mediana', 'Máx.']; out.csvCab = out.cab.slice();
      const lin = (rot, rotCsv, s) => { out.linhas.push([rot, agrNumPt(s.n, 0), agrFmt(s.media, 'media'), agrFmt(s.dp, 'media'), agrFmt(s.min, 'soma'), agrFmt(s.mediana, 'media'), agrFmt(s.max, 'soma')]); out.csvLinhas.push([rotCsv, s.n, agrNumCsv(s.media), agrNumCsv(s.dp), agrNumCsv(s.min), agrNumCsv(s.mediana), agrNumCsv(s.max)]); };
      lista.forEach((g) => lin(agrCelula(g.r.l), g.r.l, g.s));
      lin(totalRotulo, 'Total', agrStats(agrValores(todosRecs, val0)));
    } else {
      const nomesVal = vals.length ? vals.map((v) => (f === 'contagem' ? 'Contagem de ' : nomeFun + ' de ') + v.nome) : ['Registros'];
      const comN = f !== 'contagem', comPct = !!spec.pct && aditivo && vals.length <= 1;
      if (spec.pct && !comPct) out.notas.push('Percentual só vale para contagem e soma de uma coluna.');
      out.cab = [cabDim].concat(nomesVal); if (comPct) out.cab.push('%'); if (comN) out.cab.push('n');
      out.csvCab = out.cab.slice();
      const totais = (vals.length ? vals : [null]).map((c) => agrAgg(f, agrValores(todosRecs, c)));
      const baseTotal = comPct ? agrSoma(lista.map((g) => g.v).filter(agrFin)) : 0;
      lista.forEach((g) => {
        const l = [agrCelula(g.r.l)].concat(g.vs.map((x) => agrFmt(x, f))), c = [g.r.l].concat(g.vs.map(agrNumCsv));
        if (comPct) { l.push(agrPct(g.v, baseTotal)); c.push(baseTotal > 0 ? agrNumCsv(g.v / baseTotal * 100) : ''); }
        if (comN) { l.push(agrNumPt(g.n, 0)); c.push(g.n); }
        out.linhas.push(l); out.csvLinhas.push(c);
      });
      const lt = [totalRotulo].concat(totais.map((x) => agrFmt(x, f))), ct = ['Total'].concat(totais.map(agrNumCsv));
      if (comPct) { lt.push(baseTotal > 0 ? '100,0%' : '–'); ct.push(baseTotal > 0 ? '100' : ''); }
      if (comN) { const nn = val0 ? agrValores(todosRecs, val0).length : todosRecs.length; lt.push(agrNumPt(nn, 0)); ct.push(nn); }
      out.linhas.push(lt); out.csvLinhas.push(ct);
    }
    void totalGeral;
    out.dados = {
      kind: '1d', fun: f, aditivo: aditivo, valNome: val0 ? val0.nome : null, rotulos: lista.map((g) => g.r.l), primeira: lista.map((g) => (g.recs.length ? g.recs[0].i : Infinity)), natural: natural,
      series: spec.resumo ? [{ nome: 'Média de ' + val0.nome, valores: lista.map((g) => g.v) }]
        : (vals.length ? vals : [null]).map((c, j) => ({ nome: c ? (f === 'contagem' ? 'Contagem de ' : nomeFun + ' de ') + c.nome : 'Registros', valores: lista.map((g) => g.vs[j]) })),
      brutos: val0 ? lista.map((g) => agrValores(g.recs, val0)) : null
    };
    return out;
  }

  // ---- duas colunas de agrupamento (tabela cruzada)
  const rowsMap = agrAgrupar(recs, 'r'), colsMap = agrAgrupar(recs, 'c');
  const valorDe = (rs) => agrAgg(f, agrValores(rs, val0));
  let linhas = Array.from(rowsMap.values()), colunas = Array.from(colsMap.values());
  if (val0 && !aditivo) { linhas = linhas.filter((g) => agrValores(g.recs, val0).length); colunas = colunas.filter((g) => agrValores(g.recs, val0).length); }
  if (!linhas.length || !colunas.length) { out.vazio = true; return out; }
  linhas.forEach((g) => { g.v = valorDe(g.recs); g.cel = agrAgrupar(g.recs, 'c'); });
  colunas.forEach((g) => { g.v = valorDe(g.recs); });
  const naturalL = dims[0].tipo !== 'cat';
  if (spec.top || spec.ordem === 'asc' || spec.ordem === 'desc') { const dir = spec.top ? spec.top.dir : spec.ordem; linhas.sort((a, b) => (dir === 'asc' ? a.v - b.v : b.v - a.v) || agrCmp(a.r.l, b.r.l)); }
  else if (naturalL || spec.ordem === 'alfa') { if (naturalL) agrOrdenarNatural(linhas, dims[0]); else linhas.sort((a, b) => agrCmp(a.r.l, b.r.l)); }
  else linhas.sort((a, b) => (b.v - a.v) || agrCmp(a.r.l, b.r.l));
  if (dims[1].tipo === 'cat') colunas.sort((a, b) => agrCmp(a.r.l, b.r.l)); else colunas.sort((a, b) => a.r.o - b.r.o);
  if (spec.top && linhas.length > spec.top.n) { out.notas.push('Mostrando as ' + spec.top.n + ' primeiras linhas (' + (linhas.length - spec.top.n) + ' ficaram de fora).'); linhas = linhas.slice(0, spec.top.n); }
  const todasColunas = colunas;
  if (colunas.length > AGR_MAX_COLUNAS) { colunas = colunas.slice().sort((a, b) => b.v - a.v).slice(0, AGR_MAX_COLUNAS); if (dims[1].tipo === 'cat') colunas.sort((a, b) => agrCmp(a.r.l, b.r.l)); else colunas.sort((a, b) => a.r.o - b.r.o); out.notas.push('A tela mostra as ' + AGR_MAX_COLUNAS + ' maiores colunas de ' + todasColunas.length + '; o CSV tem todas.'); }
  let pct = spec.pct; if (pct && !aditivo) { out.notas.push('Percentual só vale para contagem e soma.'); pct = null; }
  if (pct === 'auto') pct = 'linha';
  const recsUsados = [].concat.apply([], linhas.map((g) => g.recs));
  const totalGeral2 = valorDe(recsUsados);
  const colTot = (g) => valorDe(g.recs.filter((r) => linhas.some((l) => l.r.k === r.r.k)));
  const colTotais = new Map(); todasColunas.forEach((g) => colTotais.set(g.r.k, colTot(g)));
  out.cab = [rotuloDims[0] + ' \\ ' + rotuloDims[1]].concat(colunas.map((c) => agrCelula(c.r.l)), ['Total']);
  out.csvCab = [rotuloDims[0] + ' \\ ' + rotuloDims[1]].concat(todasColunas.map((c) => c.r.l), ['Total']);
  if (pct) out.nota2d = pct === 'linha' ? 'Percentual sobre o total de cada linha.' : pct === 'coluna' ? 'Percentual sobre o total de cada coluna.' : 'Percentual sobre o total geral.';
  // Proteção: célula com 1 a N-1 casos vira "<N"; o total da linha ou da coluna que a contém, e os percentuais que dependem dele, ficam ocultos
  const nCel = (g, c) => (g.cel.get(c.r.k) || { recs: [] }).recs.length;
  const peqCel = (g, c) => { const q = nCel(g, c); return !!minK && q > 0 && q < minK; };
  const linhaPeq = (g) => !!minK && todasColunas.some((c) => peqCel(g, c)), colunaPeq = (c) => !!minK && linhas.some((g) => peqCel(g, c));
  const algumaPeq = !!minK && linhas.some(linhaPeq);
  const rotPeq = '<' + minK;
  const cel = (x, base, ocultaPct) => agrFmt(x, f) + (pct && agrFin(x) && !ocultaPct ? ' (' + agrPct(x, base) + ')' : '');
  const vlDe = (g, c) => { const rs = (g.cel.get(c.r.k) || { recs: [] }).recs; return rs.length || !val0 ? (aditivo || rs.length ? valorDe(rs) : NaN) : NaN; };
  const tot = (x, oculto) => (oculto ? '–' : agrFmt(x, f)), totCsv = (x, oculto) => (oculto ? '' : agrNumCsv(x));
  linhas.forEach((g) => {
    const vl = (c) => vlDe(g, c);
    const l = [agrCelula(g.r.l)], cs = [g.r.l], lp = linhaPeq(g);
    colunas.forEach((c) => {
      if (peqCel(g, c)) { l.push(rotPeq); return; }
      const x = vl(c), base = pct === 'linha' ? g.v : pct === 'coluna' ? colTotais.get(c.r.k) : totalGeral2;
      const baseOculta = pct === 'linha' ? lp : pct === 'coluna' ? colunaPeq(c) : algumaPeq;
      l.push(cel(x, base, baseOculta));
    });
    todasColunas.forEach((c) => cs.push(peqCel(g, c) ? rotPeq : agrNumCsv(vl(c))));
    l.push(tot(g.v, lp)); cs.push(totCsv(g.v, lp));
    out.linhas.push(l); out.csvLinhas.push(cs);
  });
  const lt = ['**Total**'].concat(colunas.map((c) => tot(colTotais.get(c.r.k), colunaPeq(c))), [tot(totalGeral2, algumaPeq)]);
  out.linhas.push(lt); out.csvLinhas.push(['Total'].concat(todasColunas.map((c) => totCsv(colTotais.get(c.r.k), colunaPeq(c))), [totCsv(totalGeral2, algumaPeq)]));
  if (algumaPeq) out.notas.push('Proteção de privacidade: células com menos de ' + minK + ' casos aparecem como “<' + minK + '”; os totais e percentuais das linhas e colunas que as contêm ficam ocultos (“–”).');
  out.dados = { kind: '2d', fun: f, aditivo: aditivo, linhas: linhas.map((g) => g.r.l), primeira: linhas.map((g) => (g.recs.length ? g.recs[0].i : Infinity)), naturalL: naturalL, colunas: todasColunas.map((c) => c.r.l), grade: linhas.map((g) => todasColunas.map((c) => { const x = vlDe(g, c); return agrFin(x) && !peqCel(g, c) ? x : null; })), valNome: val0 ? val0.nome : null };
  return out;
}

// ------------------------------------------------------------------ resposta

function agrResp(texto, extra) {
  return Object.assign({ tipo: 'tabela', texto: texto, sensivel: true, fontes: [], avisos: ['A tabela foi processada neste aparelho; não foi enviada à IA nem à rede.'], pergunta: '', docs: [] }, extra || {});
}
function agrTextoTabela(cab, linhas) {
  const alinhar = cab.map((_, i) => (i === 0 ? '---' : '---:'));
  const mostrar = linhas.length > AGR_MAX_LINHAS + 1 ? linhas.slice(0, AGR_MAX_LINHAS).concat([linhas[linhas.length - 1]]) : linhas;
  return '| ' + cab.map(agrCelula).join(' | ') + ' |\n| ' + alinhar.join(' | ') + ' |\n' + mostrar.map((l) => '| ' + l.map(agrCelula).join(' | ') + ' |').join('\n');
}

function agrCsv(r) { return '\ufeff' + [r.csvCab].concat(r.csvLinhas).map((l) => l.map(agrCsvCel).join(';')).join('\r\n') + '\r\n'; }

// Para os gráficos (grafico-mais.mjs): mesma leitura de pedido, filtros, datas e faixas, devolvendo os números em vez do texto.
//   -> null | { erro } | { semColunas, esp } | { esp, spec, r, csv, filtroTxt }   (r.dados traz rótulos, séries, grade ou valores brutos)
export function agruparDados(texto, tabela) {
  const esp = agrInterpretar(texto, tabela, true, true);
  if (!esp) return null;
  if (esp.erro) return { erro: esp.erro };
  if (esp.ajuda || esp.semColunas) return { semColunas: true, esp: esp };
  const r = agrCalcular(tabela, esp.spec, esp.filtros);
  return { esp: esp, spec: esp.spec, r: r, csv: r.vazio ? '' : agrCsv(r), filtroTxt: esp.filtros.length ? esp.filtros.map((x) => x.texto).join(' e ') : '' };
}
export function agruparIndices(esp, n) {
  const idx = []; for (let i = 0; i < n; i++) if (esp.filtros.every((f) => f.fn(i))) idx.push(i);
  return idx;
}

export function agruparResponder(texto, conteudoTabela) {
  const direto = agruparEhPedido(texto);
  if (!direto && !agruparEstrutura(texto)) return null;
  if (!conteudoTabela || !String(conteudoTabela).trim()) return null;
  const tabela = psiLerTabela(String(conteudoTabela), { leve: true });
  if (!tabela) return null;
  const esp = agrInterpretar(texto, tabela, direto);
  if (!esp) return null;
  if (esp.erro) return agrResp(esp.erro);
  if (esp.ajuda) return agrResp(agrAjuda(esp));
  const spec = esp.spec;
  // pedido só com "por": só é sobre a tabela se há coluna numérica, data, faixa ou top N
  if (!direto && !spec.vals.length && !spec.top && !spec.dims.some((d) => d.tipo === 'data' || d.tipo === 'faixa')) return null;
  const r = agrCalcular(tabela, spec, esp.filtros);
  const filtroTxt = esp.filtros.length ? 'Filtro: ' + esp.filtros.map((x) => x.texto).join(' e ') + '. ' : '';
  if (r.vazio && r.protegido && r.protegido.ocultos) return agrResp('### ' + r.titulo + '\n\nTodos os grupos têm menos de ' + r.protegido.min + ' casos, então a proteção de privacidade não deixou mostrar nenhum. ' + filtroTxt + 'Use uma divisão com grupos maiores (por exemplo, menos categorias ou um período mais longo).\n\nCalculado neste aparelho; a tabela não foi enviada à IA nem à rede e não consumiu cota.');
  if (r.vazio) return agrResp('### ' + r.titulo + '\n\nNenhum registro atende ao pedido. ' + filtroTxt + '0 de ' + r.total + ' registros usados.\n\nCalculado neste aparelho; a tabela não foi enviada à IA nem à rede e não consumiu cota.');
  const nLinhas = r.linhas.length - 1, cortou = nLinhas > AGR_MAX_LINHAS;
  const notas = r.notas.slice(); if (cortou) notas.push('Mostrando as ' + AGR_MAX_LINHAS + ' primeiras linhas de ' + nLinhas + '; o CSV tem todas.');
  const usadosTxt = agruparUsadosTxt(r.usados, r.total, r.protegido) + '.';
  const partes = ['### ' + r.titulo, r.nota2d ? '_' + r.nota2d + '_' : '', agrTextoTabela(r.cab, r.linhas), filtroTxt + usadosTxt + (notas.length ? ' ' + notas.join(' ') : '') + (esp.avisos.length ? ' ' + esp.avisos.join(' ') : ''), 'Calculado neste aparelho; a tabela não foi enviada à IA nem à rede e não consumiu cota.'];
  const csv = agrCsv(r);
  return agrResp(partes.filter(Boolean).join('\n\n'), {
    analise: 'agrupamento', tabela: { titulo: r.titulo, cabecalho: r.csvCab, linhas: r.csvLinhas },
    csv: csv, csvNome: 'tabela-' + agrSlug(r.titulo) + '.csv', usados: r.usados, registros: r.total
  });
}

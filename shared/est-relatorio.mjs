// Exportação reproduzível: script em R e/ou Python + parágrafo de resultados em estilo APA, para os testes mais usados.
// No aparelho, sem IA e sem rede. Pedidos como: "teste t de nota por sexo, exporte o script em R e o parágrafo APA".
// Todos os nomes começam com "rel"/"REL" porque o navegador junta os módulos num arquivo só.
import { psiNorm, psiSemAcentos, psiMencoes, psiNumericasUteis, psiPoucas, psiGrupos, psiMedia, psiDp, psiVar, psiSoma, psiTSf2, psiTInv, psiFSf, psiChiSf, psiNormSf, psiNormInv, psiRanks, psiTies, psiLevene, psiCorr, psiPCorr, psiMediana, psiF, psiSemZero, psiP, psiNivelD, psiNivelR, psiNivelEta, psiTipoDoPedido, psiResolver } from './psicometria.mjs';
import { spssTUmaAmostra } from './est-spss.mjs';

const RELCAB = 'Calculado neste aparelho, sem IA e sem rede: não gastou cota e a base não saiu daqui.';
const RELMAX = 400; // acima disso o script lê o arquivo da base em vez de levar os dados dentro dele

const RELRE = {
  script: /\b(script|codigo|exportar?|exporte|exportacao|reproduz\w+|reprodut\w+|replic\w+)\b/,
  r: /\b(em|no|na|para|com|via) (linguagem )?r\b|\bscript r\b|\bcodigo r\b|\brstudio\b/,
  py: /\bpython\b|\bpandas\b|\bscipy\b/,
  apa: /\bapa\b|paragrafo (de )?resultados?|paragrafo .*resultado|relato (dos )?resultados|(escreva|redija) (os|o) resultados?|secao de resultados/,
  uma: /\bt (de|para) uma amostra\b|one.?sample|\buma amostra\b/
};
const RELSUPORTADOS = 'teste t (independentes, pareado e de uma amostra), Mann-Whitney, ANOVA de uma via, Kruskal-Wallis, correlação de Pearson e Spearman e qui-quadrado';

// ------------------------------------------------------------------ utilidades de texto e de código
function relNum(x) { return isFinite(x) ? String(x) : 'NA'; }
function relId(nome, usados) {
  let s = psiSemAcentos(nome).replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, '') || 'v';
  if (/^\d/.test(s)) s = 'v_' + s;
  const base = s; let i = 2; while (usados[s]) s = base + '_' + i++;
  usados[s] = 1; return s;
}
function relAus(v) { return v == null || (typeof v === 'number' && !isFinite(v)); }
function relVetor(vals, ehNum, lang) {
  const na = lang === 'r' ? 'NA' : 'None', it = vals.map(function (v) { return relAus(v) ? na : (ehNum ? String(v) : JSON.stringify(String(v))); });
  const linhas = []; for (let i = 0; i < it.length; i += 12) linhas.push(it.slice(i, i + 12).join(', '));
  return lang === 'r' ? 'c(' + linhas.join(',\n    ') + ')' : '[' + linhas.join(',\n        ') + ']';
}
function relStrR(s) { return JSON.stringify(String(s)); }
function relIt(s) { return '*' + s + '*'; }
function relDec(x, d) { return psiF(x, d); }
function relCI(lo, hi) { return '[' + psiF(lo, 2) + '; ' + psiF(hi, 2) + ']'; }
function relFmtP(p) { return relIt('p') + ' ' + psiP(p); }
function relGrupoNome(n) { return 'o grupo ' + n; }

// Constrói a base do script: um data.frame / DataFrame só com as colunas usadas (todas as linhas; as ausentes viram NA).
// cols: [{ c: coluna, grupo: true|false }]. Devolve { id(nome), r, py }.
function relBase(cols, nomeArquivo) {
  const usados = {}, ids = {}, lista = [];
  cols.forEach(function (x) { if (ids[x.c.nome] == null) { ids[x.c.nome] = relId(x.c.nome, usados); lista.push(x); } });
  const arq = nomeArquivo ? String(nomeArquivo) : 'SUA_BASE.csv';
  const n = lista[0].c.valores.length;
  let r = '', py = '';
  if (n <= RELMAX) {
    r = 'dados <- data.frame(\n' + lista.map(function (x) { return '  ' + ids[x.c.nome] + ' = ' + relVetor(x.c.valores, x.c.tipo === 'num' && !x.grupo, 'r'); }).join(',\n') + '\n)\n';
    py = 'df = pd.DataFrame({\n' + lista.map(function (x) { return '    ' + JSON.stringify(ids[x.c.nome]) + ': ' + relVetor(x.c.valores, x.c.tipo === 'num' && !x.grupo, 'py'); }).join(',\n') + '\n})\n';
  } else {
    const orig = lista.map(function (x) { return relStrR(x.c.nome); }).join(', '), novos = lista.map(function (x) { return relStrR(ids[x.c.nome]); }).join(', ');
    const nas = '"", "NA", "N/A", "NaN", "null", "-", "--", "."';
    r = '# A base tem ' + n + ' linhas: leia o seu arquivo (ajuste sep, dec e o nome do arquivo).\n' +
      'dados <- read.csv(' + relStrR(arq) + ', sep = ";", dec = ",", na.strings = c(' + nas + '), check.names = FALSE, fileEncoding = "UTF-8")\n' +
      'dados <- dados[, c(' + orig + ')]\nnames(dados) <- c(' + novos + ')\n' +
      lista.filter(function (x) { return x.grupo; }).map(function (x) { return 'dados$' + ids[x.c.nome] + ' <- as.character(dados$' + ids[x.c.nome] + ')\n'; }).join('');
    py = '# A base tem ' + n + ' linhas: leia o seu arquivo (ajuste sep, decimal e o nome do arquivo).\n' +
      'df = pd.read_csv(' + JSON.stringify(arq) + ', sep=";", decimal=",", na_values=[' + nas + '], keep_default_na=True, encoding="utf-8")[[' + orig + ']]\n' +
      'df.columns = [' + novos + ']\n' +
      lista.filter(function (x) { return x.grupo; }).map(function (x) { return 'df[' + JSON.stringify(ids[x.c.nome]) + '] = df[' + JSON.stringify(ids[x.c.nome]) + '].map(lambda v: None if pd.isna(v) else (str(int(v)) if isinstance(v, float) and v.is_integer() else str(v)))\n'; }).join('');
  }
  return { id: function (nome) { return ids[nome]; }, r: r, py: py };
}
const RELPY_TOPO = 'import numpy as np\nimport pandas as pd\nfrom scipy import stats  # scipy >= 1.11\n\n';
function relMontar(titulo, esperado, blocoDados, corpo, lang) {
  const ca = ['# ' + titulo, '# Gerado pelo Paulus a partir da sua base, no aparelho (sem IA e sem rede).', '# Resultado do Paulus, para conferir: ' + esperado].join('\n') + '\n\n';
  return lang === 'r' ? ca + blocoDados.r + '\n' + corpo.r : ca + RELPY_TOPO + blocoDados.py + '\n' + corpo.py;
}
function relCercar(lang, cod) { return '```' + lang + '\n' + cod.replace(/\s+$/, '') + '\n```'; }

// ------------------------------------------------------------------ testes (cada um devolve { esperado, apa, corpo: {r, py}, titulo })
function relTInd(v, g, bd) {
  const gr = psiGrupos(v.valores, g), a = gr.dados[0], b = gr.dados[1], n1 = a.length, n2 = b.length;
  if (n1 < 2 || n2 < 2) return null;
  const m1 = psiMedia(a), m2 = psiMedia(b), v1 = psiVar(a), v2 = psiVar(b), lev = psiLevene([a, b]);
  const sp = Math.sqrt(((n1 - 1) * v1 + (n2 - 1) * v2) / (n1 + n2 - 2)), d = sp > 0 ? (m1 - m2) / sp : NaN, dif = m1 - m2;
  const usarW = lev.p < 0.05;
  const ep = usarW ? Math.sqrt(v1 / n1 + v2 / n2) : Math.sqrt(sp * sp * (1 / n1 + 1 / n2));
  const df = usarW ? Math.pow(v1 / n1 + v2 / n2, 2) / (Math.pow(v1 / n1, 2) / (n1 - 1) + Math.pow(v2 / n2, 2) / (n2 - 1)) : n1 + n2 - 2;
  const t = dif / ep, p = psiTSf2(t, df), tc = psiTInv(0.05, df), lo = dif - tc * ep, hi = dif + tc * ep;
  const gl = usarW ? psiF(df, 2) : String(df), sig = p < 0.05, V = bd.id(v.nome), G = bd.id(g.nome), n0 = gr.nomes[0], n1n = gr.nomes[1];
  const desc = function (i, m, s, n) { return '(' + relIt('M') + ' = ' + psiF(m, 2) + '; ' + relIt('DP') + ' = ' + psiF(s, 2) + '; ' + relIt('n') + ' = ' + n + ')'; };
  const apa = 'Foi conduzido um teste ' + relIt('t') + ' de ' + (usarW ? 'Welch' : 'Student') + ' para amostras independentes a fim de comparar ' + v.nome + ' entre os grupos de ' + g.nome + '. O teste de Levene indicou variâncias ' + (usarW ? 'desiguais' : 'homogêneas') + ', ' + relIt('F') + '(' + lev.g1 + ', ' + lev.g2 + ') = ' + psiF(lev.F, 2) + ', ' + relFmtP(lev.p) + '. ' +
    (sig ? relGrupoNome(n0).replace(/^o/, 'O') + ' ' + desc(0, m1, Math.sqrt(v1), n1) + ' apresentou média significativamente ' + (dif > 0 ? 'maior' : 'menor') + ' do que ' + relGrupoNome(n1n) + ' ' + desc(1, m2, Math.sqrt(v2), n2)
      : 'Não houve diferença significativa entre ' + relGrupoNome(n0) + ' ' + desc(0, m1, Math.sqrt(v1), n1) + ' e ' + relGrupoNome(n1n) + ' ' + desc(1, m2, Math.sqrt(v2), n2)) +
    ', ' + relIt('t') + '(' + gl + ') = ' + psiF(t, 2) + ', ' + relFmtP(p) + ', ' + relIt('d') + ' de Cohen = ' + psiF(d, 2) + ', IC 95% da diferença ' + relCI(lo, hi) + '.';
  const lv = relStrR(n0) + ', ' + relStrR(n1n);
  const r = '# ' + v.nome + ' por ' + g.nome + '\nd <- na.omit(dados[, c("' + V + '", "' + G + '")])\nd$' + G + ' <- factor(d$' + G + ', levels = c(' + lv + '))\n' +
    'x1 <- d$' + V + '[d$' + G + ' == ' + relStrR(n0) + ']\nx2 <- d$' + V + '[d$' + G + ' == ' + relStrR(n1n) + ']\n\n' +
    '# descritivas\nc(n = length(x1), M = mean(x1), DP = sd(x1))\nc(n = length(x2), M = mean(x2), DP = sd(x2))\n\n' +
    '# Levene (centrado na média, como no SPSS), só com R base\nd$z_lev <- abs(d$' + V + ' - ave(d$' + V + ', d$' + G + '))\nanova(lm(z_lev ~ ' + G + ', data = d))\n\n' +
    '# teste t: ' + (usarW ? 'Welch (variâncias desiguais)' : 'Student (variâncias iguais)') + '\nt.test(x1, x2, var.equal = ' + (usarW ? 'FALSE' : 'TRUE') + ')\n\n' +
    '# d de Cohen (DP combinado)\nsp <- sqrt(((length(x1) - 1) * var(x1) + (length(x2) - 1) * var(x2)) / (length(x1) + length(x2) - 2))\n(mean(x1) - mean(x2)) / sp\n';
  const py = '# ' + v.nome + ' por ' + g.nome + '\nd = df[["' + V + '", "' + G + '"]].dropna()\nx1 = d.loc[d["' + G + '"] == ' + JSON.stringify(String(n0)) + ', "' + V + '"].to_numpy(dtype=float)\nx2 = d.loc[d["' + G + '"] == ' + JSON.stringify(String(n1n)) + ', "' + V + '"].to_numpy(dtype=float)\n\n' +
    '# descritivas\nprint("n, M, DP:", len(x1), x1.mean(), x1.std(ddof=1), "|", len(x2), x2.mean(), x2.std(ddof=1))\n\n' +
    '# Levene (centrado na média, como no SPSS)\nprint(stats.levene(x1, x2, center="mean"))\n\n' +
    '# teste t: ' + (usarW ? 'Welch (variâncias desiguais)' : 'Student (variâncias iguais)') + '\nres = stats.ttest_ind(x1, x2, equal_var=' + (usarW ? 'False' : 'True') + ')\nprint(res, res.confidence_interval(0.95))\n\n' +
    '# d de Cohen (DP combinado)\nsp = np.sqrt(((len(x1) - 1) * x1.var(ddof=1) + (len(x2) - 1) * x2.var(ddof=1)) / (len(x1) + len(x2) - 2))\nprint("d =", (x1.mean() - x2.mean()) / sp)\n';
  return { titulo: 'Teste t para amostras independentes: ' + v.nome + ' por ' + g.nome, esperado: 't(' + gl + ') = ' + psiF(t, 3) + ', p ' + psiP(p) + ', d = ' + psiF(d, 2), apa: apa, corpo: { r: r, py: py } };
}

function relMW(v, g, bd) {
  const gr = psiGrupos(v.valores, g), a = gr.dados[0], b = gr.dados[1], n1 = a.length, n2 = b.length, N = n1 + n2;
  if (n1 < 2 || n2 < 2) return null;
  const todos = a.concat(b), rk = psiRanks(todos), r1 = psiSoma(rk.slice(0, n1)), U1 = r1 - n1 * (n1 + 1) / 2, U2 = n1 * n2 - U1, U = Math.min(U1, U2);
  const tie = psiSoma(psiTies(todos).map(function (c) { return c * c * c - c; })), sd = Math.sqrt(n1 * n2 / 12 * ((N + 1) - tie / (N * (N - 1))));
  const z = (U1 - n1 * n2 / 2) / sd, p = 2 * psiNormSf(Math.abs(z)), r = Math.abs(z) / Math.sqrt(N), V = bd.id(v.nome), G = bd.id(g.nome), n0 = gr.nomes[0], n1n = gr.nomes[1];
  const apa = 'Como o objetivo era comparar ' + v.nome + ' entre os grupos de ' + g.nome + ' sem supor distribuição normal, foi usado o teste U de Mann-Whitney. ' +
    (p < 0.05 ? relGrupoNome(n0).replace(/^o/, 'O') + ' (' + relIt('Mdn') + ' = ' + psiF(psiMediana(a), 2) + '; ' + relIt('n') + ' = ' + n1 + ') apresentou postos significativamente ' + (z > 0 ? 'maiores' : 'menores') + ' do que ' + relGrupoNome(n1n) + ' (' + relIt('Mdn') + ' = ' + psiF(psiMediana(b), 2) + '; ' + relIt('n') + ' = ' + n2 + ')'
      : 'Não houve diferença significativa entre ' + relGrupoNome(n0) + ' (' + relIt('Mdn') + ' = ' + psiF(psiMediana(a), 2) + '; ' + relIt('n') + ' = ' + n1 + ') e ' + relGrupoNome(n1n) + ' (' + relIt('Mdn') + ' = ' + psiF(psiMediana(b), 2) + '; ' + relIt('n') + ' = ' + n2 + ')') +
    ', ' + relIt('U') + ' = ' + psiF(U, 1) + ', ' + relIt('Z') + ' = ' + psiF(z, 2) + ', ' + relFmtP(p) + ', ' + relIt('r') + ' = ' + psiSemZero(r, 2) + '.';
  const r_ = '# ' + v.nome + ' por ' + g.nome + '\nd <- na.omit(dados[, c("' + V + '", "' + G + '")])\nx1 <- d$' + V + '[d$' + G + ' == ' + relStrR(n0) + ']\nx2 <- d$' + V + '[d$' + G + ' == ' + relStrR(n1n) + ']\n\n' +
    '# aproximação normal com correção de empates, sem correção de continuidade (como no Paulus)\nres <- wilcox.test(x1, x2, exact = FALSE, correct = FALSE)\nres  # W = U do primeiro grupo; o Paulus relata o menor entre U e n1*n2 - U\nz <- qnorm(res$p.value / 2, lower.tail = FALSE)\nc(Z = z, r = z / sqrt(length(x1) + length(x2)))\n';
  const py = '# ' + v.nome + ' por ' + g.nome + '\nd = df[["' + V + '", "' + G + '"]].dropna()\nx1 = d.loc[d["' + G + '"] == ' + JSON.stringify(String(n0)) + ', "' + V + '"].to_numpy(dtype=float)\nx2 = d.loc[d["' + G + '"] == ' + JSON.stringify(String(n1n)) + ', "' + V + '"].to_numpy(dtype=float)\n\n' +
    '# aproximação normal com correção de empates, sem correção de continuidade (como no Paulus)\nres = stats.mannwhitneyu(x1, x2, use_continuity=False, alternative="two-sided", method="asymptotic")\nprint(res)  # statistic = U do primeiro grupo; o Paulus relata o menor entre U e n1*n2 - U\nz = stats.norm.isf(res.pvalue / 2)\nprint("Z =", z, " r =", z / np.sqrt(len(x1) + len(x2)))\n';
  return { titulo: 'Mann-Whitney: ' + v.nome + ' por ' + g.nome, esperado: 'U = ' + psiF(U, 1) + ', Z = ' + psiF(z, 2) + ', p ' + psiP(p) + ', r = ' + psiSemZero(r, 2), apa: apa, corpo: { r: r_, py: py } };
}

function relAnova(v, g, bd, kruskal) {
  const gr = psiGrupos(v.valores, g), gs = gr.dados.filter(function (a) { return a.length >= 2; }), nomes = gr.nomes.filter(function (n, i) { return gr.dados[i].length >= 2; }), k = gs.length;
  if (k < 2) return null;
  const N = psiSoma(gs.map(function (a) { return a.length; })), todos = [].concat.apply([], gs), mg = psiMedia(todos), V = bd.id(v.nome), G = bd.id(g.nome);
  const lv = nomes.map(relStrR).join(', '), lvPy = nomes.map(function (n) { return JSON.stringify(String(n)); }).join(', ');
  const tdR = '# ' + v.nome + ' por ' + g.nome + '\nd <- na.omit(dados[, c("' + V + '", "' + G + '")])\nd$' + G + ' <- factor(d$' + G + ', levels = c(' + lv + '))\n\n';
  const tdPy = '# ' + v.nome + ' por ' + g.nome + '\nd = df[["' + V + '", "' + G + '"]].dropna()\ngrupos = [d.loc[d["' + G + '"] == s, "' + V + '"].to_numpy(dtype=float) for s in [' + lvPy + ']]\n\n';
  if (kruskal) {
    const rk = psiRanks(todos); let pos = 0, H = 0;
    gs.forEach(function (a) { const r = psiSoma(rk.slice(pos, pos + a.length)); pos += a.length; H += r * r / a.length; });
    H = 12 / (N * (N + 1)) * H - 3 * (N + 1); const tie = psiSoma(psiTies(todos).map(function (c) { return c * c * c - c; })); H = H / (1 - tie / (N * N * N - N));
    const p = psiChiSf(H, k - 1), eps = H / ((N * N - 1) / (N + 1));
    const apa = 'Como o objetivo era comparar ' + v.nome + ' entre os ' + k + ' grupos de ' + g.nome + ' sem supor distribuição normal, foi usado o teste de Kruskal-Wallis. ' +
      (p < 0.05 ? 'Houve diferença significativa entre os grupos' : 'Não houve diferença significativa entre os grupos') + ', ' + relIt('H') + '(' + (k - 1) + ') = ' + psiF(H, 2) + ', ' + relFmtP(p) + ', ε² = ' + psiSemZero(eps, 3) + '. ' +
      'Medianas: ' + nomes.map(function (n, i) { return n + ' (' + relIt('Mdn') + ' = ' + psiF(psiMediana(gs[i]), 2) + '; ' + relIt('n') + ' = ' + gs[i].length + ')'; }).join('; ') + '.' + (p < 0.05 && k >= 3 ? ' Os pares que diferem precisam de comparações post hoc (por exemplo, Dunn ou Mann-Whitney com correção de Bonferroni).' : '');
    return { titulo: 'Kruskal-Wallis: ' + v.nome + ' por ' + g.nome, esperado: 'H(' + (k - 1) + ') = ' + psiF(H, 2) + ', p ' + psiP(p) + ', ε² = ' + psiSemZero(eps, 3), apa: apa,
      corpo: { r: tdR + 'res <- kruskal.test(' + V + ' ~ ' + G + ', data = d)\nres\n# epsilon² = H / ((N² - 1) / (N + 1))\nunname(res$statistic) / ((nrow(d)^2 - 1) / (nrow(d) + 1))\n', py: tdPy + 'res = stats.kruskal(*grupos)  # já aplica a correção de empates\nprint(res)\nN = sum(len(g) for g in grupos)\nprint("epsilon2 =", res.statistic / ((N**2 - 1) / (N + 1)))\n' } };
  }
  let ssb = 0, ssw = 0; const med = gs.map(psiMedia);
  gs.forEach(function (a, i) { ssb += a.length * (med[i] - mg) * (med[i] - mg); a.forEach(function (x) { ssw += (x - med[i]) * (x - med[i]); }); });
  const dfb = k - 1, dfw = N - k, F = (ssb / dfb) / (ssw / dfw), p = psiFSf(F, dfb, dfw), eta = ssb / (ssb + ssw), lev = psiLevene(gs);
  const apa = 'Foi conduzida uma ANOVA de um fator para comparar ' + v.nome + ' entre os ' + k + ' grupos de ' + g.nome + '. O teste de Levene indicou variâncias ' + (lev.p < 0.05 ? 'desiguais' : 'homogêneas') + ', ' + relIt('F') + '(' + lev.g1 + ', ' + lev.g2 + ') = ' + psiF(lev.F, 2) + ', ' + relFmtP(lev.p) + '. ' +
    (p < 0.05 ? 'Houve efeito significativo de ' + g.nome + ' sobre ' + v.nome : 'Não houve efeito significativo de ' + g.nome + ' sobre ' + v.nome) + ', ' + relIt('F') + '(' + dfb + ', ' + dfw + ') = ' + psiF(F, 2) + ', ' + relFmtP(p) + ', η² = ' + psiSemZero(eta, 3) + ' (efeito ' + psiNivelEta(eta) + '). ' +
    'Médias: ' + nomes.map(function (n, i) { return n + ' (' + relIt('M') + ' = ' + psiF(med[i], 2) + '; ' + relIt('DP') + ' = ' + psiF(psiDp(gs[i]), 2) + '; ' + relIt('n') + ' = ' + gs[i].length + ')'; }).join('; ') + '.' +
    (p < 0.05 && k >= 3 ? ' Comparações post hoc de Tukey (ou Bonferroni) mostram quais grupos diferem.' : '') + (lev.p < 0.05 ? ' Como as variâncias são desiguais, considere a ANOVA de Welch ou o Kruskal-Wallis.' : '');
  return { titulo: 'ANOVA de um fator: ' + v.nome + ' por ' + g.nome, esperado: 'F(' + dfb + ', ' + dfw + ') = ' + psiF(F, 3) + ', p ' + psiP(p) + ', η² = ' + psiSemZero(eta, 3), apa: apa,
    corpo: {
      r: tdR + 'd$z_lev <- abs(d$' + V + ' - ave(d$' + V + ', d$' + G + '))  # Levene, centrado na média\nanova(lm(z_lev ~ ' + G + ', data = d))\n\nfit <- aov(' + V + ' ~ ' + G + ', data = d)\ntab <- summary(fit)[[1]]\ntab\nss <- tab[["Sum Sq"]]\nc(eta2 = ss[1] / sum(ss))\n' + (k >= 3 ? '\n# post hoc (Tukey)\nTukeyHSD(fit)\n' : ''),
      py: tdPy + 'print(stats.levene(*grupos, center="mean"))\nres = stats.f_oneway(*grupos)\nprint(res)\nmg = np.concatenate(grupos).mean()\nssb = sum(len(g) * (g.mean() - mg) ** 2 for g in grupos)\nssw = sum(((g - g.mean()) ** 2).sum() for g in grupos)\nprint("eta2 =", ssb / (ssb + ssw))\n' + (k >= 3 ? '\n# post hoc (Tukey)\nprint(stats.tukey_hsd(*grupos))\n' : '')
    } };
}

function relPareado(a, b, bd) {
  const x = [], y = []; for (let i = 0; i < a.valores.length; i++) if (isFinite(a.valores[i]) && isFinite(b.valores[i])) { x.push(a.valores[i]); y.push(b.valores[i]); }
  const n = x.length; if (n < 3) return null;
  const dif = x.map(function (v, i) { return v - y[i]; }), md = psiMedia(dif), sd = psiDp(dif), ep = sd / Math.sqrt(n), t = md / ep, p = psiTSf2(t, n - 1), tc = psiTInv(0.05, n - 1), dz = sd > 0 ? md / sd : NaN;
  const A = bd.id(a.nome), B = bd.id(b.nome);
  const apa = 'Foi conduzido um teste ' + relIt('t') + ' pareado para comparar ' + a.nome + ' (' + relIt('M') + ' = ' + psiF(psiMedia(x), 2) + '; ' + relIt('DP') + ' = ' + psiF(psiDp(x), 2) + ') e ' + b.nome + ' (' + relIt('M') + ' = ' + psiF(psiMedia(y), 2) + '; ' + relIt('DP') + ' = ' + psiF(psiDp(y), 2) + ') em ' + n + ' casos completos. ' +
    (p < 0.05 ? 'A média de ' + a.nome + ' foi significativamente ' + (md > 0 ? 'maior' : 'menor') + ' do que a de ' + b.nome : 'Não houve diferença significativa entre as medidas') + ', ' + relIt('t') + '(' + (n - 1) + ') = ' + psiF(t, 2) + ', ' + relFmtP(p) + ', ' + relIt('d') + relIt('z') + ' = ' + psiF(dz, 2) + ', IC 95% da diferença ' + relCI(md - tc * ep, md + tc * ep) + '.';
  return { titulo: 'Teste t pareado: ' + a.nome + ' e ' + b.nome, esperado: 't(' + (n - 1) + ') = ' + psiF(t, 3) + ', p ' + psiP(p) + ', dz = ' + psiF(dz, 2), apa: apa,
    corpo: {
      r: 'd <- na.omit(dados[, c("' + A + '", "' + B + '")])\nt.test(d$' + A + ', d$' + B + ', paired = TRUE)\ndif <- d$' + A + ' - d$' + B + '\nmean(dif) / sd(dif)  # d de Cohen (dz)\n',
      py: 'd = df[["' + A + '", "' + B + '"]].dropna()\nres = stats.ttest_rel(d["' + A + '"], d["' + B + '"])\nprint(res, res.confidence_interval(0.95))\ndif = d["' + A + '"] - d["' + B + '"]\nprint("dz =", dif.mean() / dif.std(ddof=1))\n'
    } };
}

function relUma(c, mu, bd) {
  const x = c.valores.filter(function (v) { return isFinite(v); }), n = x.length; if (n < 3) return null;
  const m = psiMedia(x), sd = psiDp(x), ep = sd / Math.sqrt(n), t = (m - mu) / ep, gl = n - 1, p = psiTSf2(t, gl), tc = psiTInv(0.05, gl), d = sd > 0 ? (m - mu) / sd : NaN, V = bd.id(c.nome);
  const apa = 'Foi conduzido um teste ' + relIt('t') + ' de uma amostra para comparar a média de ' + c.nome + ' (' + relIt('M') + ' = ' + psiF(m, 2) + '; ' + relIt('DP') + ' = ' + psiF(sd, 2) + '; ' + relIt('n') + ' = ' + n + ') com o valor de referência ' + psiF(mu, 2) + '. ' +
    (p < 0.05 ? 'A média foi significativamente ' + (m > mu ? 'maior' : 'menor') + ' do que o valor de referência' : 'A média não diferiu significativamente do valor de referência') + ', ' + relIt('t') + '(' + gl + ') = ' + psiF(t, 2) + ', ' + relFmtP(p) + ', ' + relIt('d') + ' de Cohen = ' + psiF(d, 2) + ', IC 95% da diferença ' + relCI(m - mu - tc * ep, m - mu + tc * ep) + '.';
  return { titulo: 'Teste t de uma amostra: ' + c.nome + ' contra ' + psiF(mu, 2), esperado: 't(' + gl + ') = ' + psiF(t, 3) + ', p ' + psiP(p) + ', d = ' + psiF(d, 2), apa: apa,
    corpo: {
      r: 'x <- na.omit(dados$' + V + ')\nt.test(x, mu = ' + relNum(mu) + ')\n(mean(x) - ' + relNum(mu) + ') / sd(x)  # d de Cohen\n',
      py: 'x = df["' + V + '"].dropna().to_numpy(dtype=float)\nres = stats.ttest_1samp(x, popmean=' + relNum(mu) + ')\nprint(res, res.confidence_interval(0.95))\nprint("d =", (x.mean() - ' + relNum(mu) + ') / x.std(ddof=1))\n'
    } };
}

function relCorr(a, b, spear, bd) {
  const x = [], y = []; for (let i = 0; i < a.valores.length; i++) if (isFinite(a.valores[i]) && isFinite(b.valores[i])) { x.push(a.valores[i]); y.push(b.valores[i]); }
  const n = x.length; if (n < 4) return null;
  const r = spear ? psiCorr(psiRanks(x), psiRanks(y)) : psiCorr(x, y), p = psiPCorr(r, n), A = bd.id(a.nome), B = bd.id(b.nome);
  let ic = ''; if (!spear && Math.abs(r) < 1) { const z = 0.5 * Math.log((1 + r) / (1 - r)), se = 1 / Math.sqrt(n - 3), q = psiNormInv(0.975); ic = ', IC 95% ' + relCI(Math.tanh(z - q * se), Math.tanh(z + q * se)); }
  const simb = spear ? relIt('r') + 's' : relIt('r');
  const apa = 'Foi calculada a correlação de ' + (spear ? 'Spearman' : 'Pearson') + ' entre ' + a.nome + ' e ' + b.nome + ' (' + relIt('n') + ' = ' + n + '). ' +
    (p < 0.05 ? 'Houve correlação ' + psiNivelR(r) + ' ' + (r < 0 ? 'negativa' : 'positiva') + ' e estatisticamente significativa' : 'A correlação não foi estatisticamente significativa') + ', ' + simb + '(' + (n - 2) + ') = ' + psiSemZero(r, 2) + ', ' + relFmtP(p) + ic + '.';
  const fun = spear ? 'spearman' : 'pearson';
  return { titulo: 'Correlação de ' + (spear ? 'Spearman' : 'Pearson') + ': ' + a.nome + ' e ' + b.nome, esperado: (spear ? 'ρ' : 'r') + '(' + (n - 2) + ') = ' + psiSemZero(r, 3) + ', p ' + psiP(p), apa: apa,
    corpo: {
      r: 'd <- na.omit(dados[, c("' + A + '", "' + B + '")])\ncor.test(d$' + A + ', d$' + B + ', method = "' + fun + '"' + (spear ? ', exact = FALSE' : '') + ')\n',
      py: 'd = df[["' + A + '", "' + B + '"]].dropna()\nres = stats.' + (spear ? 'spearmanr' : 'pearsonr') + '(d["' + A + '"], d["' + B + '"])\nprint(res)\n' + (spear ? '' : 'print(res.confidence_interval(0.95))\n')
    } };
}

function relQui(a, b, bd) {
  const ca = {}, cb = {}, cel = {}; let n = 0;
  for (let i = 0; i < a.valores.length; i++) { const x = a.valores[i], y = b.valores[i]; if (relAus(x) || relAus(y)) continue; ca[x] = (ca[x] || 0) + 1; cb[y] = (cb[y] || 0) + 1; cel[x + '\u0001' + y] = (cel[x + '\u0001' + y] || 0) + 1; n++; }
  const la = Object.keys(ca).sort(), lb = Object.keys(cb).sort(); if (la.length < 2 || lb.length < 2 || la.length > 12 || lb.length > 12) return null;
  let chi = 0, baixos = 0; la.forEach(function (x) { lb.forEach(function (y) { const o = cel[x + '\u0001' + y] || 0, e = ca[x] * cb[y] / n; chi += (o - e) * (o - e) / e; if (e < 5) baixos++; }); });
  const mk = Math.min(la.length, lb.length) - 1, gl = (la.length - 1) * (lb.length - 1), p = psiChiSf(chi, gl), v = Math.sqrt(chi / (n * mk)), A = bd.id(a.nome), B = bd.id(b.nome);
  const apa = 'Foi conduzido um teste qui-quadrado de independência para examinar a associação entre ' + a.nome + ' e ' + b.nome + '. ' + (p < 0.05 ? 'Houve associação estatisticamente significativa' : 'Não houve associação estatisticamente significativa') + ', χ²(' + gl + ', ' + relIt('N') + ' = ' + n + ') = ' + psiF(chi, 2) + ', ' + relFmtP(p) + ', ' + relIt('V') + ' de Cramér = ' + psiSemZero(v, 2) + '.' +
    (baixos > 0 ? ' Atenção: ' + baixos + ' célula(s) com frequência esperada menor que 5; verifique o pressuposto' + (la.length === 2 && lb.length === 2 ? ' ou use o teste exato de Fisher.' : ' ou junte categorias.') : '');
  return { titulo: 'Qui-quadrado de independência: ' + a.nome + ' × ' + b.nome, esperado: 'χ²(' + gl + ') = ' + psiF(chi, 2) + ', p ' + psiP(p) + ', V = ' + psiSemZero(v, 3), apa: apa,
    corpo: {
      r: 'd <- na.omit(dados[, c("' + A + '", "' + B + '")])\ntab <- table(d$' + A + ', d$' + B + ')\ntab\nres <- chisq.test(tab, correct = FALSE)  # sem correção de Yates (com correct = TRUE para 2x2)\nres\nres$expected  # confira se há frequências esperadas < 5\nsqrt(unname(res$statistic) / (sum(tab) * (min(dim(tab)) - 1)))  # V de Cramér\n',
      py: 'd = df[["' + A + '", "' + B + '"]].dropna()\ntab = pd.crosstab(d["' + A + '"], d["' + B + '"])\nprint(tab)\nchi2, p, gl, esperado = stats.chi2_contingency(tab, correction=False)  # sem correção de Yates\nprint(chi2, p, gl)\nprint(esperado)  # confira se há frequências esperadas < 5\nprint("V =", np.sqrt(chi2 / (tab.to_numpy().sum() * (min(tab.shape) - 1))))\n'
    } };
}

// ------------------------------------------------------------------ interpretar o pedido
export function relRespostaDoPedido(texto, tabela, opc) {
  if (!tabela) return null;
  const n = psiNorm(texto).replace(/\s+/g, ' ');
  const querScript = RELRE.script.test(n) || RELRE.r.test(n) || RELRE.py.test(n), querApa = RELRE.apa.test(n);
  if (!querScript && !querApa) return null;
  const comR = RELRE.r.test(n), comPy = RELRE.py.test(n);
  const gerarR = querScript && (comR || !comPy || comPy && comR), gerarPy = querScript && (comPy || !comR || comPy && comR);
  const avisos = [RELCAB].concat(tabela.avisos || []);
  const resp = function (t, analise, extra, scripts) { return { texto: t, analise: analise, avisos: avisos.concat(extra || []), scripts: scripts || null }; };

  const uma = RELRE.uma.test(n);
  let tipo = uma ? 'uma' : psiTipoDoPedido(n);
  if (!tipo || tipo === 'menu') return null;
  const nums = psiNumericasUteis(tabela), men = psiMencoes(n, tabela);
  const comGrupo = tipo === 'grupos' || tipo === 'mannwhitney' || tipo === 'kruskal';
  const grupoM = comGrupo ? men.filter(function (m) { return m.grupo; })[0] : null;
  const livres = men.filter(function (m) { return m !== grupoM; }).map(function (m) { return m.c; });
  const numLivres = livres.filter(function (c) { return c.tipo === 'num'; });
  const nada = function (t) { return resp(t, 'relatorio-erro'); };

  const cols = [], testes = [], extra = []; let baseTxt = '';
  if (tipo === 'uma') {
    const mu = /(?:contra|com|valor|referencia|igual a|mu|diferente de|em relacao a)\s*(?:de |a |o valor |um valor |media |populacional )*\s*(-?\d+(?:[.,]\d+)?)/.exec(n);
    const c = numLivres[0]; if (!c || !mu) return nada('Para o script do t de uma amostra cite a coluna e o valor de comparação, ex.: "t de uma amostra de ' + (nums[0] ? nums[0].nome : 'nota') + ' contra 6, exporte em R". Colunas numéricas: ' + nums.slice(0, 12).map(function (x) { return x.nome; }).join(', ') + '.');
    const m0 = parseFloat(mu[1].replace(',', '.')); cols.push({ c: c });
    const bd = relBase(cols, opc && opc.nomeArquivo), t = relUma(c, m0, bd); if (!t) return nada('Poucos casos válidos em ' + c.nome + ' para o teste t de uma amostra.');
    baseTxt = spssTUmaAmostra(c, m0); testes.push({ t: t, bd: bd });
  } else if (comGrupo) {
    let g = grupoM ? grupoM.c : null;
    if (!g) { const c2 = livres.filter(function (c) { return c.tipo === 'cat' || (psiPoucas(c) && c.tipo === 'num' && c.nUnicos <= 5); }); if (c2.length) g = c2[0]; }
    if (!g) { const c3 = tabela.colunas.filter(function (c) { return c.tipo === 'cat' && psiPoucas(c); }); if (c3.length === 1) g = c3[0]; }
    if (!g) return nada('Para comparar grupos e exportar o script preciso saber qual coluna define os grupos, ex.: "teste t de ' + (nums[0] ? nums[0].nome : 'x') + ' por sexo, exporte em R".');
    let vs = numLivres.filter(function (c) { return c !== g; }); if (!vs.length) vs = nums.filter(function (c) { return c !== g && !psiPoucas(c); });
    if (!vs.length) return nada('Não achei variável numérica para comparar entre os grupos de ' + g.nome + '. Cite a variável.');
    if (vs.length > 6) return nada('São muitas variáveis (' + vs.length + ') para um script só; cite até 6.');
    const ng = psiGrupos(vs[0].valores, g).nomes.length;
    if (ng < 2) return nada('A coluna ' + g.nome + ' tem só ' + ng + ' grupo com dados válidos.');
    if (ng > 10) return nada('A coluna ' + g.nome + ' tem ' + ng + ' valores: parece contínua, não um grupo.');
    vs.forEach(function (v) { cols.push({ c: v }); }); cols.push({ c: g, grupo: true });
    const bd = relBase(cols, opc && opc.nomeArquivo);
    vs.forEach(function (v) {
      let t;
      if (tipo === 'kruskal') t = relAnova(v, g, bd, true);
      else if (ng === 2) t = tipo === 'mannwhitney' ? relMW(v, g, bd) : relTInd(v, g, bd);
      else t = relAnova(v, g, bd, tipo === 'mannwhitney');
      if (t) testes.push({ t: t, bd: bd });
    });
    if (!testes.length) return nada('Nenhum grupo de ' + g.nome + ' tem casos suficientes (mínimo 2 por grupo).');
    if (ng > 2 && tipo === 'mannwhitney') extra.push('Há ' + ng + ' grupos: usei Kruskal-Wallis, o equivalente do Mann-Whitney para 3 ou mais grupos.');
    const rr = psiResolver(tipo, n, tabela); baseTxt = rr && rr.texto ? rr.texto : '';
  } else if (tipo === 'pareado') {
    if (/wilcoxon/.test(n)) return nada('O script e o parágrafo do Wilcoxon ainda não estão prontos; para o t pareado peça "t pareado entre pre e pos, exporte em R". Já exportam: ' + RELSUPORTADOS + '.');
    if (numLivres.length < 2) return nada('Para o teste pareado cite as duas medidas, ex.: "t pareado entre pre e pos, exporte em R".');
    cols.push({ c: numLivres[0] }); cols.push({ c: numLivres[1] });
    const bd = relBase(cols, opc && opc.nomeArquivo), t = relPareado(numLivres[0], numLivres[1], bd); if (!t) return nada('Poucos casos completos para o teste pareado.');
    const rr = psiResolver(tipo, n, tabela); baseTxt = rr && rr.texto ? rr.texto : ''; testes.push({ t: t, bd: bd });
    if (numLivres.length > 2) extra.push('Usei só as duas primeiras citadas: ' + numLivres[0].nome + ' e ' + numLivres[1].nome + '.');
  } else if (tipo === 'pearson' || tipo === 'spearman') {
    if (numLivres.length < 2) return nada('Para exportar a correlação cite as duas variáveis, ex.: "correlação de Pearson entre idade e nota, script em Python".');
    cols.push({ c: numLivres[0] }); cols.push({ c: numLivres[1] });
    const bd = relBase(cols, opc && opc.nomeArquivo), t = relCorr(numLivres[0], numLivres[1], tipo === 'spearman', bd); if (!t) return nada('Poucos casos completos para a correlação.');
    const rr = psiResolver(tipo, n, tabela); baseTxt = rr && rr.texto ? rr.texto : ''; testes.push({ t: t, bd: bd });
    if (numLivres.length > 2) extra.push('Usei só as duas primeiras citadas: ' + numLivres[0].nome + ' e ' + numLivres[1].nome + '.');
  } else if (tipo === 'quiquadrado') {
    const cand = livres.filter(function (c) { return c.tipo === 'cat' || psiPoucas(c); });
    if (cand.length < 2) return nada('Para o qui-quadrado cite duas variáveis categóricas, ex.: "qui-quadrado entre sexo e grupo, exporte em R".');
    cols.push({ c: cand[0], grupo: true }); cols.push({ c: cand[1], grupo: true });
    const bd = relBase(cols, opc && opc.nomeArquivo), t = relQui(cand[0], cand[1], bd); if (!t) return nada('As variáveis precisam ter de 2 a 12 categorias.');
    const rr = psiResolver(tipo, n, tabela); baseTxt = rr && rr.texto ? rr.texto : ''; testes.push({ t: t, bd: bd });
  } else {
    return nada('O script e o parágrafo APA ainda não estão prontos para essa análise. Já exportam: ' + RELSUPORTADOS + '.');
  }

  const bd0 = testes[0].bd, tit = testes.length === 1 ? testes[0].t.titulo : testes[0].t.titulo.split(':')[0] + ' (' + testes.length + ' variáveis)';
  const esperado = testes.map(function (x) { return x.t.esperado; }).join(' | ');
  const corpo = { r: testes.map(function (x) { return x.t.corpo.r; }).join('\n'), py: testes.map(function (x) { return x.t.corpo.py; }).join('\n') };
  const scripts = { r: relMontar(tit, esperado, bd0, corpo, 'r'), python: relMontar(tit, esperado, bd0, corpo, 'py') };
  let out = baseTxt ? baseTxt.replace(/\s+$/, '') + '\n\n---\n\n' : '';
  if (querApa || !querScript) out += '### Parágrafo de resultados (estilo APA)\n\n' + testes.map(function (x) { return x.t.apa; }).join('\n\n') + '\n\nConfira os pressupostos do teste, acrescente o contexto do seu estudo (amostra, instrumento) e ajuste os valores se a sua base tiver sido alterada.';
  if (querScript) {
    out += (out && !/\n\n$/.test(out) ? '\n\n' : '') + '### Script reproduzível' + (gerarR && gerarPy ? ' (R e Python)' : gerarR ? ' (R)' : ' (Python)') + '\n\nOs dados usados estão dentro do script' + (cols[0].c.valores.length > RELMAX ? ' (a base é grande: ele lê o seu arquivo; ajuste o nome e os separadores)' : '') + ' e a linha "Resultado do Paulus" no topo diz o que conferir ao rodar.';
    if (gerarR) out += '\n\n**R** (base do R, sem pacotes extras)\n\n' + relCercar('r', scripts.r);
    if (gerarPy) out += '\n\n**Python** (pandas, numpy e scipy)\n\n' + relCercar('python', scripts.python);
  }
  const sc = {}; if (gerarR) sc.r = scripts.r; if (gerarPy) sc.python = scripts.python;
  return resp(out, 'relatorio-' + tipo, extra, querScript ? sc : null);
}

void psiMedia; void psiDp; void psiVar; void psiSoma; void psiTInv; void psiNivelD; void relDec;
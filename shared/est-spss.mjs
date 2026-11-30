// Análises no estilo SPSS, no aparelho (sem IA, sem rede). Lote 1: t de uma amostra, regressão logística binária, Friedman,
// kappa de Cohen + McNemar e curva ROC. Os próximos lotes entram neste mesmo arquivo (ou em est-spss2.mjs) e na lista SPSS_ROTEIRO.
import { psiNorm, psiMencoes, psiNumericasUteis, psiMedia, psiDp, psiSoma, psiF, psiSemZero, psiP, psiPc, psiTabela, psiTSf2, psiTInv, psiChiSf, psiNormSf, psiNormInv, psiRanks, psiTies, psiInversa, psiLgamma, psiCompletas, psiNivelD } from './psicometria.mjs';

const CAB = 'Calculado neste aparelho, sem IA e sem rede: não gastou cota e a base não saiu daqui.';

// ------------------------------------------------------------------ roteiro (o que já existe e o que falta, para ir marcando aos poucos)
export const SPSS_ROTEIRO = [
  { grupo: 'Descritiva', itens: [['Frequências, descritivas, normalidade (Shapiro-Wilk)', true], ['Explorar (quartis, limites do boxplot, valores atípicos)', true], ['Tabelas cruzadas com Fisher exato, razão de chances e risco relativo', true], ['Poder e tamanho de amostra (sem base de dados)', true]] },
  { grupo: 'Comparar médias', itens: [['t de uma amostra', true], ['t independentes e Mann-Whitney', true], ['t pareado e Wilcoxon', true], ['ANOVA de uma via, Kruskal-Wallis, post hoc (Tukey, Bonferroni, Games-Howell)', true], ['ANOVA fatorial / ANCOVA / MANOVA (roteiros explicativos; cálculo ainda não)', false], ['ANOVA de medidas repetidas (esfericidade, Greenhouse-Geisser)', false], ['Friedman', true]] },
  { grupo: 'Associação', itens: [['Pearson e Spearman', true], ['Qui-quadrado e V de Cramér', true], ['Kappa de Cohen e McNemar', true], ['Correlação parcial', true], ['Tau-b de Kendall', true]] },
  { grupo: 'Regressão', itens: [['Linear múltipla com VIF', true], ['Logística binária (Exp(B), Nagelkerke, classificação, Hosmer-Lemeshow)', true], ['Curva ROC e AUC', true], ['Logística multinomial / ordinal', false], ['Hierárquica (blocos, R² mudança)', true]] },
  { grupo: 'Escalas e dimensão', itens: [['Alfa de Cronbach, ômega', true], ['Análise fatorial (PAF, varimax, KMO, Bartlett)', true], ['Análise de cluster: k-médias', true], ['Análise de cluster hierárquica', false], ['Análise discriminante', false]] },
  { grupo: 'Dados', itens: [['Recodificar, calcular variável, selecionar casos, ponderar', false], ['Dados ausentes: padrão e pistas do mecanismo', true], ['Imputação múltipla (roteiro com código Python/R)', false], ['Sobrevivência (Kaplan-Meier, Cox)', false]] }
];

export function spssRoteiroTexto() {
  let t = '### Funções no estilo SPSS no Paulus\n\n';
  let feitas = 0, total = 0;
  SPSS_ROTEIRO.forEach(function (g) {
    t += '**' + g.grupo + '**\n' + g.itens.map(function (i) { total++; if (i[1]) feitas++; return '- ' + (i[1] ? '✅ ' : '⬜ ') + i[0]; }).join('\n') + '\n\n';
  });
  return t + feitas + ' de ' + total + ' itens prontos. Anexe um CSV e peça, por exemplo: "regressão logística de aprovado em função de idade e nota", "fisher entre sexo e desfecho", "correlação parcial entre idade e escore controlando renda", "regressão hierárquica de nota: bloco 1 idade; bloco 2 renda", "cluster de idade, renda e escore em 3 grupos", "outliers de renda", "padrão dos dados ausentes", "tamanho da amostra para d = 0,5", "curva ROC de escore para doente", "kappa entre juiz1 e juiz2", "friedman entre t1, t2 e t3", "t de uma amostra de nota contra 6".';
}

// ------------------------------------------------------------------ utilidades
function lgamma(x) { return psiLgamma(x); }
function binomP2(k, n) {                                                                                  // p bilateral exato, p = 0,5
  const m = Math.min(k, n - k); let s = 0;
  for (let i = 0; i <= m; i++) s += Math.exp(lgamma(n + 1) - lgamma(i + 1) - lgamma(n - i + 1) - n * Math.LN2);
  return Math.min(1, 2 * s);
}
function binaria(c) {                                                                                      // { cod[], ref, evento, nomes } ou null; o evento é o maior valor (ou o último em ordem alfabética)
  const vistos = {}; c.valores.forEach(function (v) { if (v != null && !(typeof v === 'number' && !isFinite(v))) vistos[v] = 1; });
  const nomes = Object.keys(vistos); if (nomes.length !== 2) return null;
  nomes.sort(function (a, b) { const x = parseFloat(a), y = parseFloat(b); return isFinite(x) && isFinite(y) ? x - y : String(a).localeCompare(String(b), 'pt-BR'); });
  return { nomes: nomes, ref: nomes[0], evento: nomes[1], cod: c.valores.map(function (v) { return v == null || (typeof v === 'number' && !isFinite(v)) ? NaN : (String(v) === nomes[1] ? 1 : 0); }) };
}

// ------------------------------------------------------------------ t de uma amostra
export function spssTUmaAmostra(c, mu) {
  const x = c.valores.filter(function (v) { return isFinite(v); }), n = x.length;
  if (n < 3) return 'Poucos casos válidos (' + n + ') em ' + c.nome + ' para o teste t de uma amostra.';
  const m = psiMedia(x), sd = psiDp(x), ep = sd / Math.sqrt(n), t = (m - mu) / ep, gl = n - 1, p = psiTSf2(t, gl), tc = psiTInv(0.05, gl), d = sd > 0 ? (m - mu) / sd : NaN;
  let s = '### Teste t de uma amostra: ' + c.nome + ' contra ' + psiF(mu, 2) + '\n\n' + psiTabela(['', 'n', 'Média', 'DP', 'Erro-padrão'], [[c.nome, String(n), psiF(m, 2), psiF(sd, 2), psiF(ep, 3)]]);
  s += '\n\nt(' + gl + ') = ' + psiF(t, 3) + ', p ' + psiP(p) + ' (bilateral); diferença de médias = ' + psiF(m - mu, 2) + ', IC 95% da diferença: ' + psiF(m - mu - tc * ep, 2) + ' a ' + psiF(m - mu + tc * ep, 2) + '; d de Cohen = ' + psiF(d, 2) + ' (efeito ' + psiNivelD(d) + ').';
  s += '\n\n**Leitura.** ' + (p < 0.05 ? 'A média de ' + c.nome + ' difere significativamente de ' + psiF(mu, 2) + ' (' + (m > mu ? 'acima' : 'abaixo') + ').' : 'Não há evidência de que a média de ' + c.nome + ' difira de ' + psiF(mu, 2) + '.') + ' O teste supõe distribuição aproximadamente normal (ou n grande).';
  return s;
}

// ------------------------------------------------------------------ regressão logística binária
export function spssLogistica(y, xs) {
  const by = binaria(y); if (!by) return 'A variável dependente ' + y.nome + ' precisa ter exatamente 2 valores (ex.: 0/1, sim/não). Ela tem ' + y.nUnicos + '.';
  const preds = [], notas = [];
  for (let k = 0; k < xs.length; k++) {
    const c = xs[k];
    if (c.tipo === 'num') { preds.push({ nome: c.nome, v: c.valores }); continue; }
    const b = binaria(c); if (!b) return 'O preditor ' + c.nome + ' é categórico com ' + c.nUnicos + ' categorias; transforme em colunas 0/1 (uma por categoria, menos a de referência) antes de usar.';
    preds.push({ nome: c.nome + ' (' + b.evento + ')', v: b.cod }); notas.push(c.nome + ': categoria de referência = ' + b.ref + '.');
  }
  const n0 = by.cod.length, idx = [];
  for (let i = 0; i < n0; i++) if (isFinite(by.cod[i]) && preds.every(function (p) { return isFinite(p.v[i]); })) idx.push(i);
  const n = idx.length, k = preds.length;
  if (k < 1) return 'Cite ao menos um preditor.';
  const Y = idx.map(function (i) { return by.cod[i]; }), X = idx.map(function (i) { return [1].concat(preds.map(function (p) { return p.v[i]; })); });
  const n1 = psiSoma(Y), n0c = n - n1;
  if (n1 < 3 || n0c < 3) return 'Poucos casos em uma das categorias (' + n1 + ' com evento, ' + n0c + ' sem). Não dá para ajustar o modelo.';
  if (n < 10 * k) notas.push('Há ' + n + ' casos para ' + k + ' preditor(es) (menos de 10 eventos por preditor é pouco: ' + Math.min(n1, n0c) + ' no grupo menor); os resultados podem ser instáveis.');
  const ll = function (b) { let s = 0; for (let i = 0; i < n; i++) { let e = 0; for (let j = 0; j <= k; j++) e += X[i][j] * b[j]; s += Y[i] * e - (e > 30 ? e : Math.log(1 + Math.exp(e))); } return s; };
  const pr = function (b, i) { let e = 0; for (let j = 0; j <= k; j++) e += X[i][j] * b[j]; return 1 / (1 + Math.exp(-e)); };
  let b = new Array(k + 1).fill(0), L = ll(b), H = null, conv = false;
  for (let it = 0; it < 50; it++) {
    const g = new Array(k + 1).fill(0), M = []; for (let a = 0; a <= k; a++) M.push(new Array(k + 1).fill(0));
    for (let i = 0; i < n; i++) { const p = pr(b, i), w = p * (1 - p); for (let a = 0; a <= k; a++) { g[a] += X[i][a] * (Y[i] - p); for (let c = 0; c <= k; c++) M[a][c] += w * X[i][a] * X[i][c]; } }
    const inv = psiInversa(M); if (!inv) return 'Não consegui ajustar: os preditores são colineares ou há separação perfeita. Remova um preditor redundante.';
    H = inv; const passo = inv.map(function (r) { return psiSoma(r.map(function (v, j) { return v * g[j]; })); });
    let f = 1, nb = b, Ln = L; for (let h = 0; h < 12; h++) { nb = b.map(function (v, j) { return v + f * passo[j]; }); Ln = ll(nb); if (isFinite(Ln) && Ln >= L - 1e-12) break; f /= 2; }
    const dif = Math.abs(Ln - L); b = nb; L = Ln;
    if (dif < 1e-9 && Math.max.apply(null, passo.map(Math.abs)) < 1e-6) { conv = true; break; }
  }
  const M2 = []; for (let a = 0; a <= k; a++) { M2.push(new Array(k + 1).fill(0)); } for (let i = 0; i < n; i++) { const p = pr(b, i), w = p * (1 - p); for (let a = 0; a <= k; a++) for (let c = 0; c <= k; c++) M2[a][c] += w * X[i][a] * X[i][c]; }
  H = psiInversa(M2); if (!H) return 'Não consegui calcular os erros-padrão (separação perfeita ou colinearidade).';
  if (b.some(function (v) { return Math.abs(v) > 20; })) notas.push('Algum coeficiente é muito grande: provável separação quase perfeita; desconfie dos resultados.');
  if (!conv) notas.push('O ajuste não convergiu por completo; interprete com cautela.');
  const LL1 = L, pbar = n1 / n, LL0 = n1 * Math.log(pbar) + n0c * Math.log(1 - pbar), chi = 2 * (LL1 - LL0), pOm = psiChiSf(chi, k);
  const cs = 1 - Math.exp(2 * (LL0 - LL1) / n), nag = cs / (1 - Math.exp(2 * LL0 / n)), mcf = 1 - LL1 / LL0;
  const linhas = b.map(function (bj, j) {
    const ep = Math.sqrt(H[j][j]), w = (bj / ep) * (bj / ep), p = psiChiSf(w, 1), nome = j === 0 ? '(Constante)' : preds[j - 1].nome;
    return [nome, psiF(bj, 3), psiF(ep, 3), psiF(w, 2), psiPc(p), psiF(Math.exp(bj), 3), j === 0 ? '' : psiF(Math.exp(bj - 1.959964 * ep), 3) + ' a ' + psiF(Math.exp(bj + 1.959964 * ep), 3)];
  });
  const prev = Y.map(function (_, i) { return pr(b, i); }), pred = prev.map(function (p) { return p >= 0.5 ? 1 : 0; });
  let tn = 0, fp = 0, fn = 0, tpp = 0; for (let i = 0; i < n; i++) { if (Y[i] === 0) { if (pred[i]) fp++; else tn++; } else if (pred[i]) tpp++; else fn++; }
  // Hosmer-Lemeshow (10 grupos de risco aproximadamente iguais)
  const ord = prev.map(function (_, i) { return i; }).sort(function (a, c) { return prev[a] - prev[c]; }), G = Math.min(10, Math.floor(n / 5));
  let hl = null;
  if (G >= 4) { let chiH = 0; for (let g = 0; g < G; g++) { const ini = Math.floor(g * n / G), fim = Math.floor((g + 1) * n / G), ng = fim - ini; let o = 0, e = 0; for (let q = ini; q < fim; q++) { o += Y[ord[q]]; e += prev[ord[q]]; } const den = e * (1 - e / ng); if (den > 1e-9) chiH += (o - e) * (o - e) / den; } hl = { chi: chiH, gl: G - 2, p: psiChiSf(chiH, G - 2) }; }
  let t = '### Regressão logística binária: ' + y.nome + ' em função de ' + preds.map(function (p) { return p.nome; }).join(', ') + '\n\n';
  t += 'Evento modelado: **' + y.nome + ' = ' + by.evento + '** (referência: ' + by.ref + '). N = ' + n + ' casos completos (' + n1 + ' com evento).\n\n';
  t += psiTabela(['Resumo do modelo', 'Valor'], [['−2 log-verossimilhança (só constante)', psiF(-2 * LL0, 2)], ['−2 log-verossimilhança (modelo)', psiF(-2 * LL1, 2)], ['Teste omnibus', 'χ²(' + k + ') = ' + psiF(chi, 2) + ', p ' + psiP(pOm)], ['R² de Cox e Snell', psiSemZero(cs, 3)], ['R² de Nagelkerke', psiSemZero(nag, 3)], ['R² de McFadden', psiSemZero(mcf, 3)], ['Hosmer-Lemeshow', hl ? 'χ²(' + hl.gl + ') = ' + psiF(hl.chi, 2) + ', p ' + psiP(hl.p) + (hl.p < 0.05 ? ' (ajuste ruim)' : ' (ajuste adequado)') : 'poucos casos']]);
  t += '\n\n' + psiTabela(['Variável', 'B', 'Erro-padrão', 'Wald', 'p', 'Exp(B)', 'IC 95% de Exp(B)'], linhas);
  t += '\n\n**Classificação (ponto de corte 0,50)**\n\n' + psiTabela(['Observado \\ Previsto', String(by.ref), String(by.evento), '% correto'], [[String(by.ref), String(tn), String(fp), psiF(tn / Math.max(1, tn + fp) * 100, 1)], [String(by.evento), String(fn), String(tpp), psiF(tpp / Math.max(1, fn + tpp) * 100, 1)], ['Total', '', '', psiF((tn + tpp) / n * 100, 1)]]);
  const sig = preds.filter(function (_, j) { return psiChiSf((b[j + 1] / Math.sqrt(H[j + 1][j + 1])) * (b[j + 1] / Math.sqrt(H[j + 1][j + 1])), 1) < 0.05; });
  t += '\n\n**Leitura.** O modelo ' + (pOm < 0.05 ? 'melhora significativamente a previsão de ' : 'não melhora de forma significativa a previsão de ') + y.nome + ' em relação ao modelo só com a constante. ';
  t += sig.length ? 'Preditores significativos: ' + sig.map(function (p) { return p.nome + ' (Exp(B) = ' + psiF(Math.exp(b[preds.indexOf(p) + 1]), 2) + ')'; }).join('; ') + '. Exp(B) > 1 aumenta as chances do evento; < 1 diminui (a cada 1 unidade do preditor, mantidos os demais).' : 'Nenhum preditor é significativo isoladamente.';
  if (notas.length) t += '\n\n' + notas.map(function (x) { return '- ' + x; }).join('\n');
  t += '\n\nAs chances (odds) não são probabilidades. Confira se as observações são independentes e se não há colinearidade forte entre preditores.';
  return t;
}

// ------------------------------------------------------------------ Friedman
export function spssFriedman(cols) {
  const comp = psiCompletas(cols), n = comp.idx.length, k = cols.length;
  if (k < 3) return 'O teste de Friedman precisa de 3 ou mais medidas do mesmo grupo (para 2 use Wilcoxon).';
  if (n < 5) return 'Poucos casos completos (' + n + ') para o teste de Friedman.';
  const R = new Array(k).fill(0); let tie = 0;
  for (let i = 0; i < n; i++) { const linha = cols.map(function (_, j) { return comp.dados[j][i]; }), rk = psiRanks(linha); rk.forEach(function (r, j) { R[j] += r; }); tie += psiSoma(psiTies(linha).map(function (c) { return c * c * c - c; })); }
  const base = 12 / (n * k * (k + 1)) * psiSoma(R.map(function (r) { return r * r; })) - 3 * n * (k + 1), corr = 1 - tie / (n * k * (k * k - 1)), chi = corr > 0 ? base / corr : base, gl = k - 1, p = psiChiSf(chi, gl), W = chi / (n * (k - 1));
  let t = '### Teste de Friedman: ' + cols.map(function (c) { return c.nome; }).join(', ') + '\n\n' + psiTabela(['Medida', 'Posto médio', 'Mediana'], cols.map(function (c, j) { const s = comp.dados[j].slice().sort(function (a, b) { return a - b; }); const m = n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; return [c.nome, psiF(R[j] / n, 2), psiF(m, 2)]; }));
  t += '\n\nχ²(' + gl + ') = ' + psiF(chi, 2) + ', p ' + psiP(p) + ', N = ' + n + '; W de Kendall = ' + psiSemZero(W, 3) + ' (concordância ' + (W < 0.1 ? 'muito fraca' : W < 0.3 ? 'fraca' : W < 0.5 ? 'moderada' : 'forte') + ').';
  t += '\n\n**Leitura.** ' + (p < 0.05 ? 'Há diferença significativa entre as ' + k + ' medidas. Para saber quais diferem, compare os pares com Wilcoxon e corrija o p por Bonferroni (p < ' + psiSemZero(0.05 / (k * (k - 1) / 2), 4) + ').' : 'Não há diferença significativa entre as medidas.');
  return t;
}

// ------------------------------------------------------------------ kappa de Cohen + McNemar
export function spssKappa(a, b) {
  const cel = {}, ra = {}, rb = {}; let n = 0;
  for (let i = 0; i < a.valores.length; i++) { const x = a.valores[i], y = b.valores[i]; if (x == null || y == null || (typeof x === 'number' && !isFinite(x)) || (typeof y === 'number' && !isFinite(y))) continue; cel[x + '\u0001' + y] = (cel[x + '\u0001' + y] || 0) + 1; ra[x] = (ra[x] || 0) + 1; rb[y] = (rb[y] || 0) + 1; n++; }
  const cats = Object.keys(Object.assign({}, ra, rb)).sort(function (p, q) { const u = parseFloat(p), v = parseFloat(q); return isFinite(u) && isFinite(v) ? u - v : p.localeCompare(q, 'pt-BR'); });
  if (cats.length < 2) return 'As duas variáveis têm uma só categoria: não há o que concordar.';
  if (cats.length > 10) return 'Mais de 10 categorias: o kappa fica pouco útil (agrupe as categorias).';
  if (n < 5) return 'Poucos casos completos (' + n + ') para o kappa.';
  let po = 0, pe = 0, s0 = 0; cats.forEach(function (c) { po += (cel[c + '\u0001' + c] || 0) / n; const pi = (ra[c] || 0) / n, pj = (rb[c] || 0) / n; pe += pi * pj; s0 += pi * pj * (pi + pj); });
  if (1 - pe < 1e-12) return 'Os dois avaliadores usaram só uma categoria: o kappa não é definido.';
  const kappa = (po - pe) / (1 - pe), se0 = Math.sqrt(Math.max(0, pe + pe * pe - s0) / (n * (1 - pe) * (1 - pe))), seC = Math.sqrt(po * (1 - po) / (n * (1 - pe) * (1 - pe))), z = se0 > 0 ? kappa / se0 : NaN, p = 2 * psiNormSf(Math.abs(z));
  const nivel = kappa < 0 ? 'pior que o acaso' : kappa <= 0.2 ? 'leve' : kappa <= 0.4 ? 'razoável' : kappa <= 0.6 ? 'moderada' : kappa <= 0.8 ? 'substancial' : 'quase perfeita';
  let t = '### Concordância (kappa de Cohen): ' + a.nome + ' × ' + b.nome + '\n\n' + psiTabela([a.nome + ' \\ ' + b.nome].concat(cats).concat(['Total']), cats.map(function (x) { return [x].concat(cats.map(function (y) { return String(cel[x + '\u0001' + y] || 0); })).concat([String(ra[x] || 0)]); }).concat([['Total'].concat(cats.map(function (y) { return String(rb[y] || 0); })).concat([String(n)])]));
  t += '\n\nConcordância observada = ' + psiF(po * 100, 1) + '%; esperada pelo acaso = ' + psiF(pe * 100, 1) + '%. **κ = ' + psiSemZero(kappa, 3) + '** (IC 95%: ' + psiSemZero(kappa - 1.96 * seC, 3) + ' a ' + psiSemZero(Math.min(1, kappa + 1.96 * seC), 3) + '), z = ' + psiF(z, 2) + ', p ' + psiP(p) + ', N = ' + n + '. Concordância **' + nivel + '** (Landis e Koch).';
  if (cats.length === 2) {
    const bb = cel[cats[0] + '\u0001' + cats[1]] || 0, cc = cel[cats[1] + '\u0001' + cats[0]] || 0, d = bb + cc;
    if (d > 0) {
      const exato = d < 25, pm = exato ? binomP2(Math.min(bb, cc), d) : psiChiSf((Math.abs(bb - cc) - 1) * (Math.abs(bb - cc) - 1) / d, 1);
      t += '\n\n**McNemar** (' + a.nome + ' ≠ ' + b.nome + ': ' + bb + ' e ' + cc + ' discordâncias): ' + (exato ? 'teste binomial exato' : 'χ²(1) = ' + psiF((Math.abs(bb - cc) - 1) * (Math.abs(bb - cc) - 1) / d, 2) + ' com correção de continuidade') + ', p ' + psiP(pm) + (pm < 0.05 ? ': as duas medidas classificam em proporções diferentes (há viés entre elas).' : ': sem diferença sistemática entre as medidas.');
    }
  }
  t += '\n\nO kappa depende da prevalência das categorias; com categorias muito desiguais ele pode ser baixo mesmo com alta concordância observada. Para categorias ordenadas, o kappa ponderado é mais indicado (ainda não implementado).';
  return t;
}

// ------------------------------------------------------------------ curva ROC
export function spssROC(pc, yc) {
  const by = binaria(yc); if (!by) return 'O estado (' + yc.nome + ') precisa ter exatamente 2 valores (ex.: 0/1). Ele tem ' + yc.nUnicos + '.';
  const x = [], y = []; for (let i = 0; i < pc.valores.length; i++) if (isFinite(pc.valores[i]) && isFinite(by.cod[i])) { x.push(pc.valores[i]); y.push(by.cod[i]); }
  const n = x.length, n1 = psiSoma(y), n0 = n - n1;
  if (n1 < 3 || n0 < 3) return 'Poucos casos em um dos estados (' + n1 + ' positivos, ' + n0 + ' negativos).';
  const rk = psiRanks(x); let sr = 0; for (let i = 0; i < n; i++) if (y[i] === 1) sr += rk[i];
  let A = (sr - n1 * (n1 + 1) / 2) / (n1 * n0), inv = false; if (A < 0.5) { inv = true; A = 1 - A; }
  const dir = inv ? -1 : 1, Q1 = A / (2 - A), Q2 = 2 * A * A / (1 + A), se = Math.sqrt((A * (1 - A) + (n1 - 1) * (Q1 - A * A) + (n0 - 1) * (Q2 - A * A)) / (n1 * n0)), z = (A - 0.5) / se, p = 2 * psiNormSf(Math.abs(z));
  const cortes = Array.from(new Set(x)).sort(function (a, c) { return a - c; }); let melhor = null; const tab = [];
  cortes.forEach(function (c) { let tp = 0, fp = 0; for (let i = 0; i < n; i++) { const pos = dir * x[i] >= dir * c; if (pos) { if (y[i] === 1) tp++; else fp++; } } const sens = tp / n1, esp = 1 - fp / n0, j = sens + esp - 1; const lin = { c: c, sens: sens, esp: esp, j: j }; tab.push(lin); if (!melhor || j > melhor.j) melhor = lin; });
  const nivel = A < 0.6 ? 'fracassada' : A < 0.7 ? 'pobre' : A < 0.8 ? 'aceitável' : A < 0.9 ? 'excelente' : 'excepcional';
  let t = '### Curva ROC: ' + pc.nome + ' para ' + yc.nome + ' = ' + by.evento + '\n\n' + psiTabela(['Resumo', 'Valor'], [['N', n + ' (' + n1 + ' positivos, ' + n0 + ' negativos)'], ['Área sob a curva (AUC)', psiSemZero(A, 3)], ['Erro-padrão (Hanley-McNeil)', psiSemZero(se, 3)], ['IC 95%', psiSemZero(Math.max(0, A - 1.96 * se), 3) + ' a ' + psiSemZero(Math.min(1, A + 1.96 * se), 3)], ['H0: AUC = 0,5', 'z = ' + psiF(z, 2) + ', p ' + psiP(p)]]);
  t += '\n\n**Melhor ponto de corte (índice de Youden):** ' + (inv ? '≤ ' : '≥ ') + psiF(melhor.c, 3) + ' → sensibilidade ' + psiF(melhor.sens * 100, 1) + '%, especificidade ' + psiF(melhor.esp * 100, 1) + '% (J = ' + psiSemZero(melhor.j, 3) + ').';
  const passo = Math.max(1, Math.ceil(tab.length / 8)), amostra = tab.filter(function (_, i) { return i % passo === 0; }).slice(0, 10);
  t += '\n\n' + psiTabela(['Corte', 'Sensibilidade', '1 − Especificidade'], amostra.map(function (r) { return [(inv ? '≤ ' : '≥ ') + psiF(r.c, 2), psiF(r.sens, 3), psiF(1 - r.esp, 3)]; }));
  t += '\n\n**Leitura.** Discriminação ' + nivel + ' (AUC ' + psiSemZero(A, 3) + '), ' + (p < 0.05 ? 'melhor que o acaso.' : 'não distinguível do acaso.') + (inv ? ' Valores **menores** de ' + pc.nome + ' indicam o evento; calculei a AUC nesse sentido.' : '') + ' O ponto de corte escolhido por Youden não considera custos de erro: ajuste ao uso (rastrear pede alta sensibilidade).';
  return t;
}

// ------------------------------------------------------------------ pedido em português
const RE = {
  roteiro: /\b(funcoes|recursos|procedimentos|analises) (do|de) spss\b|\broteiro (do )?spss\b|\bo que (ja )?(tem|falta|faz) .*spss\b|\bspss\b.*\b(lista|roteiro|falta|disponiveis)\b/,
  uma: /\bt (de|para) uma amostra\b|\buma amostra\b|one.?sample|\bt de student para uma\b|(media|comparar|testar) .*\b(contra|com|em relacao a|diferente de)\b\s*(o valor|a media|um valor)?\s*(de )?(referencia )?-?\d/,
  logistica: /regressao logistica|logistica binaria|\blogit\b|odds ratio|razao de chances|regressao binaria/,
  friedman: /\bfriedman\b/,
  kappa: /\bkappa\b|concordancia entre|\bmcnemar\b|\bkoh?en\b/,
  roc: /\broc\b|curva roc|\bauc\b|area sob a curva|ponto de corte/
};
const CONCEITO = /\b(o que (e|significa|sao)|para que serve|explique|explica|como (se )?interpret\w*|qual (e )?a diferenca|quando (usar|uso)|defina|conceito)\b/;

function tipoSpss(n) { for (const k of ['roteiro', 'logistica', 'friedman', 'kappa', 'roc', 'uma']) if (RE[k].test(n)) return k; return null; }

export function spssRespostaDoPedido(texto, tabela) {
  const n = psiNorm(texto).replace(/\s+/g, ' ');
  const tipo = tipoSpss(n); if (!tipo) return null;
  if (tipo === 'roteiro') return { texto: spssRoteiroTexto(), analise: 'spss-roteiro', avisos: ['Lista feita neste aparelho, sem IA.'] };
  if (!tabela) return null;
  const men = psiMencoes(n, tabela), cols = men.map(function (m) { return m.c; });
  if (CONCEITO.test(n) && !cols.length) return null;
  const nums = psiNumericasUteis(tabela), cab = [CAB].concat(tabela.avisos || []);
  const nomesNum = nums.slice(0, 12).map(function (c) { return c.nome; }).join(', ');
  const R = function (texto2, analise, extra) { return { texto: texto2, analise: analise, avisos: cab.concat(extra || []) }; };
  if (tipo === 'uma') {
    const m = /(?:contra|com|valor|referencia|igual a|=|mu|diferente de|em relacao a)\s*(?:de |a |o valor |um valor |media |populacional )*\s*(-?\d+(?:[.,]\d+)?)/.exec(n.replace(/(^|[^a-z0-9_])\d+(?:[.,]\d+)?(?=\s*(?:a|ate)\s)/g, ' '));
    const c = cols.filter(function (x) { return x.tipo === 'num'; })[0];
    if (!c || !m) return R('Para o t de uma amostra cite a coluna e o valor de comparação, ex.: "t de uma amostra de ' + (nums[0] ? nums[0].nome : 'nota') + ' contra 6". Colunas numéricas: ' + nomesNum + '.', 'spss-uma');
    return R(spssTUmaAmostra(c, parseFloat(m[1].replace(',', '.'))), 'spss-uma');
  }
  if (tipo === 'logistica') {
    const bin = cols.filter(function (c) { return c.nUnicos === 2; })[0] || (cols.length ? null : tabela.colunas.filter(function (c) { return c.nUnicos === 2 && !c.id; })[0]);
    if (!bin && cols.length) return R('A variável dependente precisa ter exatamente 2 valores (0/1, sim/não), e ' + cols[0].nome + ' tem ' + cols[0].nUnicos + '. Cite como dependente uma coluna binária' + (tabela.colunas.some(function (c) { return c.nUnicos === 2 && !c.id; }) ? ' (ex.: ' + tabela.colunas.filter(function (c) { return c.nUnicos === 2 && !c.id; }).slice(0, 4).map(function (c) { return c.nome; }).join(', ') + ')' : '') + '.', 'spss-logistica');
    if (!bin) return R('A regressão logística precisa de uma variável dependente com 2 valores (0/1, sim/não). Não achei nenhuma coluna assim na base.', 'spss-logistica');
    let xs = cols.filter(function (c) { return c !== bin && (c.tipo === 'num' || c.nUnicos === 2); }), extra = [];
    if (!xs.length) { xs = nums.filter(function (c) { return c !== bin && !c.id; }).slice(0, 10); extra.push('Não citou preditores: usei as colunas numéricas (' + xs.map(function (c) { return c.nome; }).join(', ') + ').'); }
    if (!xs.length) return R('Cite os preditores, ex.: "regressão logística de ' + bin.nome + ' em função de idade e renda".', 'spss-logistica');
    if (xs.length > 12) return R('São preditores demais (' + xs.length + '); cite até 12.', 'spss-logistica');
    return R(spssLogistica(bin, xs), 'spss-logistica', extra);
  }
  if (tipo === 'friedman') {
    const it = cols.filter(function (c) { return c.tipo === 'num'; });
    if (it.length < 3) return R('Para o Friedman cite 3 ou mais medidas do mesmo grupo, ex.: "friedman entre t1, t2 e t3" (ou "t1 a t3"). Colunas numéricas: ' + nomesNum + '.', 'spss-friedman');
    if (it.length > 12) return R('São medidas demais (' + it.length + '); cite até 12.', 'spss-friedman');
    return R(spssFriedman(it), 'spss-friedman');
  }
  if (tipo === 'kappa') {
    const it = cols.filter(function (c) { return c.tipo === 'cat' || c.nUnicos <= 10; });
    if (it.length < 2) return R('Para o kappa cite as duas colunas de classificação, ex.: "kappa entre juiz1 e juiz2".', 'spss-kappa');
    return R(spssKappa(it[0], it[1]), 'spss-kappa', it.length > 2 ? ['Usei só as duas primeiras citadas: ' + it[0].nome + ' e ' + it[1].nome + '.'] : []);
  }
  if (tipo === 'roc') {
    const st = cols.filter(function (c) { return c.nUnicos === 2; })[0] || tabela.colunas.filter(function (c) { return c.nUnicos === 2 && !c.id; })[0];
    const pr = cols.filter(function (c) { return c !== st && c.tipo === 'num' && c.nUnicos > 2; })[0];
    if (!st || !pr) return R('Para a curva ROC cite o preditor (numérico) e o estado real (2 valores), ex.: "curva ROC de escore para diagnostico".', 'spss-roc');
    return R(spssROC(pr, st), 'spss-roc');
  }
  return null;
}

void psiNormInv;

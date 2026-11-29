// Cálculos avançados do Paulus, no aparelho, sem IA e sem rede: distribuições, testes estatísticos, epidemiologia, psicometria,
// finanças (Price/SAC/VPL/TIR), séries, vetores. FONTE ÚNICA: navegador (dist/paulus.v1.js) e Worker usam este arquivo.
//   resolverAvancado('teste t de amostras independentes: 5,6,7 vs 7,8,9')  -> { itens:[{rotulo,expressao,valor,texto,...}], soConta, sensivel:false, origem:'especial' } ou null
// No navegador os módulos viram um arquivo só: todos os nomes aqui levam o prefixo "cav". Sem lookbehind, sem BigInt.

import { formatarNumero } from './calculo.mjs';
import { psiLgamma, psiBetaInc, psiGamQ, psiNormCdf, psiNormInv, psiTSf2, psiFSf, psiChiSf, psiTInv, psiMedia, psiVar, psiDp, psiMediana, psiOrdena, psiAssimetria, psiCurtose, psiRanks, psiCorr, psiPCorr } from './psicometria.mjs';

function cavSemAcentos(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, ''); }
function cavF(x, c) { return formatarNumero(x, { casas: c == null ? 4 : c }).replace(/^≈ /, ''); }
function cavItem(rotulo, expressao, valor, texto) { return { rotulo: rotulo, expressao: expressao || '', valor: valor == null ? null : valor, texto: texto, moeda: false, bool: false, erro: false, sensivel: false }; }
function cavErro(t) { return { rotulo: '', expressao: '', valor: null, texto: t, moeda: false, bool: false, erro: true, sensivel: false }; }
function cavNum(s) { s = String(s); return s.indexOf(',') >= 0 ? Number(s.replace(/\./g, '').replace(',', '.')) : Number(s); }
function cavP(p) { return p < 0.0001 ? 'p < 0,0001' : 'p = ' + cavF(p, 4); }
function cavSig(p) { return p < 0.05 ? 'estatisticamente significativo (p < 0,05)' : 'sem significância estatística (p ≥ 0,05)'; }
function cavSoma(a) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; }
function cavAcha(n, re) { const m = re.exec(n); return m ? cavNum(m[1]) : null; }
const CAV_N = '(-?\\d+(?:[.,]\\d+)?)';

// Lista de números: "5,6,7" (vírgula sem espaço = lista), "10, 12, 11", "1,5 2,5" (decimais).
function cavLista(s) {
  const t = String(s).trim();
  if (!/;/.test(t) && !/\d,\s/.test(t) && !/\d\s+-?\d/.test(t) && (t.match(/,/g) || []).length >= 2) return t.split(',').map(cavNum).filter(isFinite);
  return (t.match(/-?\d+(?:[.,]\d+)?/g) || []).map(cavNum).filter(isFinite);
}
function cavGrupos(n) { return n.split(/\bvs\.?(?=\s|\d)|\bversus\b|\bcontra\b|\s+x\s+(?=-?\d)/).map(cavLista).filter(function (l) { return l.length; }); }

// ------------------------------------------------------------------ distribuições
function cavTCdf(t, df) { const p2 = psiTSf2(Math.abs(t), df); return t >= 0 ? 1 - p2 / 2 : p2 / 2; }
function cavInv(sf, alvo, alto) { let lo = 0, hi = alto || 1e4; for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (sf(m) > alvo) lo = m; else hi = m; } return (lo + hi) / 2; }
function cavLchoose(n, k) { return psiLgamma(n + 1) - psiLgamma(k + 1) - psiLgamma(n - k + 1); }
function cavBinom(n, k, p) { if (k < 0 || k > n) return 0; if (p <= 0) return k === 0 ? 1 : 0; if (p >= 1) return k === n ? 1 : 0; return Math.exp(cavLchoose(n, k) + k * Math.log(p) + (n - k) * Math.log(1 - p)); }
function cavPoisson(l, k) { return Math.exp(k * Math.log(l) - l - psiLgamma(k + 1)); }
function cavAlfa(n) {
  let m = /alfa\s*(?:de|=|:)?\s*(\d+(?:[.,]\d+)?)\s*(%?)/.exec(n);
  if (m) { const a = cavNum(m[1]); return m[2] || a > 1 ? a / 100 : a; }
  m = /confianca\s*(?:de|=|:)?\s*(\d+(?:[.,]\d+)?)\s*%?/.exec(n);
  if (m) { let c = cavNum(m[1]); c = c > 1 ? c / 100 : c; if (c >= 0.5 && c < 1) return 1 - c; }
  return 0.05;
}
function cavNivel(n) { return 1 - cavAlfa(n); }

function cavPCritico(n) {
  if (!/p[\s-]?valor|valor\s+critico|\bcritico\b/.test(n)) return null;
  const critico = /critico/.test(n);
  const gl = /\bgl\s*=?\s*(\d+)(?:\s*(?:e|,|;|\/)\s*(\d+))?/.exec(n) || /graus\s+de\s+liberdade\s*=?\s*(\d+)(?:\s*(?:e|,|;|\/)\s*(\d+))?/.exec(n);
  const g1 = gl ? Number(gl[1]) : null, g2 = gl && gl[2] ? Number(gl[2]) : null;
  const sem = n.replace(gl ? gl[0] : '@@', ' ').replace(/alfa\s*[=:]?\s*[\d.,]+%?|confianca\s*(?:de)?\s*[\d.,]+%?/g, ' ');
  const alfa = cavAlfa(n), conf = Math.round((1 - alfa) * 1000) / 10;
  let dist = /qui|chi/.test(n) ? 'chi' : /\bf\b|fisher|anova/.test(n) ? 'f' : /\bt\b|student/.test(n) ? 't' : /\bz\b|normal/.test(n) ? 'z' : null;
  if (!dist) return null;
  const rest = sem.replace(/p[\s-]?valor|valor\s+critico|critico|qui[\s-]*quadrado|chi|fisher|student|normal|\b[tzf]\b/g, ' ');
  const num = /(?:^|[^\w.,])(-?\d+(?:[.,]\d+)?)/.exec(rest);
  if (dist === 't' && g1 == null) return [cavErro('Informe os graus de liberdade (gl).')];
  if (dist === 'chi' && g1 == null) return [cavErro('Informe os graus de liberdade (gl).')];
  if (dist === 'f' && g2 == null) return [cavErro('Informe os dois graus de liberdade (gl numerador e denominador).')];
  if (critico) {
    if (dist === 'z') { const z = psiNormInv(1 - alfa / 2); return [cavItem('z crítico bilateral (' + conf + '%)', 'quantil da normal', z, '± ' + cavF(z)), cavItem('z crítico unilateral (mesmo nível)', '', psiNormInv(1 - alfa), cavF(psiNormInv(1 - alfa)))]; }
    if (dist === 't') { const t = psiTInv(alfa, g1), u = psiTInv(2 * alfa, g1); return [cavItem('t crítico bilateral (gl ' + g1 + ', ' + conf + '%)', 'quantil da t de Student', t, '± ' + cavF(t)), cavItem('t crítico unilateral (mesmo nível)', '', u, cavF(u))]; }
    if (dist === 'chi') { const c = cavInv(function (x) { return psiChiSf(x, g1); }, alfa, 1e4); return [cavItem('χ² crítico (gl ' + g1 + ', ' + conf + '%)', 'quantil da qui-quadrado', c, cavF(c) + ' (rejeita H0 se χ² observado ≥ ' + cavF(c) + ')')]; }
    const f = cavInv(function (x) { return psiFSf(x, g1, g2); }, alfa, 1e5);
    return [cavItem('F crítico (gl ' + g1 + ' e ' + g2 + ', ' + conf + '%)', 'quantil da distribuição F', f, cavF(f) + ' (rejeita H0 se F observado ≥ ' + cavF(f) + ')')];
  }
  if (!num) return null;
  const x = cavNum(num[1]);
  if (dist === 'z') { const p2 = 2 * (1 - psiNormCdf(Math.abs(x))); return [cavItem('p-valor de z = ' + cavF(x), '2 × (1 − Φ(|z|))', p2, 'bilateral ' + cavP(p2) + '; unilateral ' + cavP(p2 / 2))]; }
  if (dist === 't') { const p2 = psiTSf2(Math.abs(x), g1); return [cavItem('p-valor de t(' + g1 + ') = ' + cavF(x), '2 × (1 − F(|t|))', p2, 'bilateral ' + cavP(p2) + '; unilateral ' + cavP(p2 / 2))]; }
  if (dist === 'chi') { const p = psiChiSf(x, g1); return [cavItem('p-valor de χ²(' + g1 + ') = ' + cavF(x), '1 − F acumulada', p, cavP(p) + ' — ' + cavSig(p))]; }
  const p = psiFSf(x, g1, g2); return [cavItem('p-valor de F(' + g1 + '; ' + g2 + ') = ' + cavF(x), '1 − F acumulada', p, cavP(p) + ' — ' + cavSig(p))];
}

function cavNormal(n) {
  let m = new RegExp('^\\s*(?:escore\\s+)?z\\s*=?\\s*' + CAV_N + '\\s*$').exec(n);
  if (m) {
    const z = cavNum(m[1]), fi = psiNormCdf(z), p2 = 2 * (1 - psiNormCdf(Math.abs(z)));
    return [cavItem('z = ' + cavF(z), '', z, 'área à esquerda Φ(z) = ' + cavF(fi, 4) + ' (percentil ' + cavF(fi * 100, 1) + ')'),
      cavItem('área à direita', '1 − Φ(z)', 1 - fi, cavF(1 - fi, 4)), cavItem('p-valor bilateral', '2 × (1 − Φ(|z|))', p2, cavP(p2) + ' — ' + cavSig(p2))];
  }
  m = new RegExp('^\\s*(?:escore\\s+)?t\\s*=?\\s*' + CAV_N + '\\s*(?:percentil)?\\s*$').exec(n) || new RegExp('^\\s*percentil\\s+(?:do\\s+)?(?:escore\\s+)?t\\s*=?\\s*' + CAV_N + '\\s*$').exec(n);
  if (m && /\bt\b/.test(n) && !/teste/.test(n) && Number(cavNum(m[1])) > 5) { const z = (cavNum(m[1]) - 50) / 10, pc = psiNormCdf(z) * 100; return [cavItem('escore T ' + cavF(cavNum(m[1])), 'z = (T − 50) ÷ 10', z, 'z = ' + cavF(z, 2) + '; percentil ' + cavF(pc, 1) + '; QI equivalente ' + cavF(100 + 15 * z, 1))]; }
  m = new RegExp('^\\s*(?:qi|q\\.i\\.)\\s*(?:de\\s+)?' + CAV_N + '(?:\\s+media\\s+' + CAV_N + '\\s+(?:dp|desvio(?:\\s+padrao)?)\\s+' + CAV_N + ')?\\s*$').exec(n);
  if (m) {
    const x = cavNum(m[1]), mu = m[2] != null ? cavNum(m[2]) : 100, dp = m[3] != null ? cavNum(m[3]) : 15, z = (x - mu) / dp, pc = psiNormCdf(z) * 100;
    const cl = x >= 130 ? 'muito superior' : x >= 120 ? 'superior' : x >= 110 ? 'média superior' : x >= 90 ? 'média' : x >= 80 ? 'média inferior' : x >= 70 ? 'limítrofe' : 'extremamente baixo';
    return [cavItem('escore z', '(' + cavF(x) + ' − ' + cavF(mu) + ') ÷ ' + cavF(dp), z, cavF(z, 3)), cavItem('percentil (normal)', 'Φ(z) × 100', pc, cavF(pc, 1) + ' (' + cavF(pc, 1) + '% da referência fica abaixo)'),
      cavItem('classificação descritiva (faixas Wechsler)', '', null, cl + '. A classificação clínica depende do instrumento, da idade e do manual.'), cavItem('escore T equivalente', '50 + 10 × z', 50 + 10 * z, cavF(50 + 10 * z, 1))];
  }
  if (!/normal|distribuicao/.test(n)) return null;
  const mu = cavAcha(n, new RegExp('media\\s*(?:de|=)?\\s*' + CAV_N)), dp = cavAcha(n, new RegExp('(?:dp|desvio(?:\\s+padrao)?)\\s*(?:de|=)?\\s*' + CAV_N));
  if (mu == null || dp == null || dp <= 0) return null;
  const Z = function (x) { return (x - mu) / dp; };
  let e = new RegExp('entre\\s+' + CAV_N + '\\s+e\\s+' + CAV_N).exec(n);
  if (e) { const a = cavNum(e[1]), b = cavNum(e[2]), p = psiNormCdf(Z(b)) - psiNormCdf(Z(a)); return [cavItem('P(' + cavF(a) + ' < X < ' + cavF(b) + ')', 'Φ((' + cavF(b) + ' − ' + cavF(mu) + ') ÷ ' + cavF(dp) + ') − Φ((' + cavF(a) + ' − ' + cavF(mu) + ') ÷ ' + cavF(dp) + ')', p, cavF(p, 5) + ' (' + cavF(p * 100, 2) + '%)')]; }
  e = new RegExp('percentil\\s+' + CAV_N).exec(n);
  if (e) { const pc = cavNum(e[1]); if (pc <= 0 || pc >= 100) return null; const z = psiNormInv(pc / 100); return [cavItem('valor do percentil ' + cavF(pc), 'média + z × dp', mu + z * dp, cavF(mu + z * dp, 4) + ' (z = ' + cavF(z, 3) + ')')]; }
  e = new RegExp('(acima|maior|superior|mais)\\s+(?:de|que|do\\s+que)\\s+' + CAV_N).exec(n) || new RegExp('p\\(\\s*x\\s*(>)\\s*' + CAV_N).exec(n);
  const e2 = new RegExp('(abaixo|menor|inferior|menos)\\s+(?:de|que|do\\s+que)\\s+' + CAV_N).exec(n) || new RegExp('p\\(\\s*x\\s*(<)\\s*' + CAV_N).exec(n);
  const hit = e || e2;
  if (!hit) return null;
  const x = cavNum(hit[2]), z = Z(x), fi = psiNormCdf(z), maior = !!e;
  return [cavItem('z', '(' + cavF(x) + ' − ' + cavF(mu) + ') ÷ ' + cavF(dp), z, cavF(z, 4)), cavItem('P(X ' + (maior ? '>' : '<') + ' ' + cavF(x) + ')', maior ? '1 − Φ(z)' : 'Φ(z)', maior ? 1 - fi : fi, cavF(maior ? 1 - fi : fi, 5) + ' (' + cavF((maior ? 1 - fi : fi) * 100, 2) + '%)')];
}

function cavDiscretas(n) {
  let m;
  if (/binomial|lancamentos|lancar|chutar|chute/.test(n) || /\bn\s*=?\s*\d+\s+p\s*=?\s*[\d.,]+\s+k\s*=?\s*\d+/.test(n)) {
    let N = cavAcha(n, /\bn\s*=?\s*(\d+)\b/), p = cavAcha(n, /\bp\s*=?\s*(\d+(?:[.,]\d+)?)/), k = cavAcha(n, /\bk\s*=?\s*(\d+)\b/);
    let rot = '';
    if (N == null || p == null || k == null) {
      m = /(\d+)\s+(?:caras|coroas|vezes|acertos?|sucessos?)\s+em\s+(\d+)\s+lancamentos?/.exec(n) || /(\d+)\s+(?:caras|coroas)[^\d]*(\d+)\s+(?:lancamentos|vezes|moedas)/.exec(n);
      if (m && /moeda|cara|coroa/.test(n)) { k = Number(m[1]); N = Number(m[2]); p = 0.5; rot = ' (moeda honesta)'; }
      else { m = /(\d+)\s+questoes?\s+com\s+(\d+)\s+alternativas?[^\d]*(?:acertar|acerte|acertos?)\s+(\d+)/.exec(n); if (m) { N = Number(m[1]); p = 1 / Number(m[2]); k = Number(m[3]); rot = ' (chute em ' + m[2] + ' alternativas)'; } }
    }
    if (N == null || p == null || k == null) return null;
    if (p > 1) p /= 100;
    if (!(p >= 0 && p <= 1) || N > 100000 || k > N) return [cavErro('Use 0 ≤ p ≤ 1 e k ≤ n.')];
    let le = 0; for (let i = 0; i <= k; i++) le += cavBinom(N, i, p);
    const eq = cavBinom(N, k, p);
    return [cavItem('P(X = ' + k + ') (binomial, n = ' + N + ', p = ' + cavF(p) + ')' + rot, 'C(' + N + '; ' + k + ') · p^' + k + ' · (1 − p)^' + (N - k), eq, cavF(eq, 6) + ' (' + cavF(eq * 100, 3) + '%)'),
      cavItem('P(X ≤ ' + k + ')', 'soma de 0 até ' + k, le, cavF(le, 6) + ' (' + cavF(le * 100, 3) + '%)'), cavItem('P(X ≥ ' + k + ')', '1 − P(X ≤ ' + (k - 1) + ')', 1 - le + eq, cavF(1 - le + eq, 6) + ' (' + cavF((1 - le + eq) * 100, 3) + '%)'),
      cavItem('média e desvio padrão', 'n·p e √(n·p·(1 − p))', N * p, cavF(N * p) + '; ' + cavF(Math.sqrt(N * p * (1 - p))))];
  }
  if (/poisson/.test(n)) {
    const l = cavAcha(n, /(?:lambda|λ|media|taxa)\s*=?\s*(\d+(?:[.,]\d+)?)/), k = cavAcha(n, /\bk\s*=?\s*(\d+)\b/);
    if (l == null || k == null || l <= 0) return null;
    let le = 0; for (let i = 0; i <= k; i++) le += cavPoisson(l, i);
    const eq = cavPoisson(l, k);
    return [cavItem('P(X = ' + k + ') (Poisson, λ = ' + cavF(l) + ')', 'e^(−λ) · λ^k ÷ k!', eq, cavF(eq, 6) + ' (' + cavF(eq * 100, 3) + '%)'), cavItem('P(X ≤ ' + k + ')', '', le, cavF(le, 6)), cavItem('P(X ≥ ' + k + ')', '', 1 - le + eq, cavF(1 - le + eq, 6))];
  }
  return null;
}

// ------------------------------------------------------------------ descritiva, correlação, regressão
function cavQuantil(s, q) { const p = (s.length - 1) * q, i = Math.floor(p); return s[i] + (p - i) * ((s[i + 1] !== undefined ? s[i + 1] : s[i]) - s[i]); }

function cavDescritivas(n) {
  if (!/descritiva|resumo\s+estatistico|estatisticas?\s+de\b|analise\s+descritiva/.test(n)) return null;
  const x = cavLista(n.replace(/^.*?(?:descritivas?|resumo estatistico|estatisticas?|analise descritiva)\s*(?:de|dos|:)?/, ''));
  if (x.length < 2) return null;
  const N = x.length, s = psiOrdena(x), mu = psiMedia(x), dp = psiDp(x), q1 = cavQuantil(s, 0.25), q3 = cavQuantil(s, 0.75), iqr = q3 - q1;
  const cont = {}; x.forEach(function (v) { cont[v] = (cont[v] || 0) + 1; });
  const mx = Math.max.apply(null, Object.keys(cont).map(function (k) { return cont[k]; }));
  const moda = mx === 1 ? 'sem moda' : Object.keys(cont).filter(function (k) { return cont[k] === mx; }).join(' e ');
  const out = x.filter(function (v) { return v < q1 - 1.5 * iqr || v > q3 + 1.5 * iqr; });
  const ep = dp / Math.sqrt(N), t = N > 1 ? psiTInv(0.05, N - 1) : NaN;
  const it = [cavItem('n e soma', '', N, N + ' valores; soma ' + cavF(cavSoma(x))), cavItem('média', cavF(cavSoma(x)) + ' ÷ ' + N, mu, cavF(mu) + ' (erro padrão ' + cavF(ep) + '; IC 95% [' + cavF(mu - t * ep, 3) + '; ' + cavF(mu + t * ep, 3) + '])'),
    cavItem('mediana e moda', '', psiMediana(x), cavF(psiMediana(x)) + '; ' + moda),
    cavItem('desvio padrão e variância', 'amostral (n − 1)', dp, 'DP ' + cavF(dp, 3) + '; variância ' + cavF(psiVar(x), 4) + '; DP populacional ' + cavF(Math.sqrt(psiVar(x) * (N - 1) / N), 4) + (mu !== 0 ? '; coef. de variação ' + cavF(dp / Math.abs(mu) * 100, 2) + '%' : '')),
    cavItem('mínimo, máximo e amplitude', '', s[N - 1] - s[0], 'mín ' + cavF(s[0]) + '; máx ' + cavF(s[N - 1]) + '; amplitude ' + cavF(s[N - 1] - s[0])),
    cavItem('quartis', 'interpolação linear (como PERCENTIL.INC)', iqr, 'Q1 ' + cavF(q1) + '; Q2 ' + cavF(cavQuantil(s, 0.5)) + '; Q3 ' + cavF(q3) + '; amplitude interquartil ' + cavF(iqr))];
  if (N >= 4 && dp > 0) it.push(cavItem('forma da distribuição', 'como o SPSS', psiAssimetria(x), 'assimetria ' + cavF(psiAssimetria(x), 3) + '; curtose (excesso) ' + cavF(psiCurtose(x), 3)));
  it.push(cavItem('valores atípicos (regra de Tukey)', 'fora de [' + cavF(q1 - 1.5 * iqr, 2) + '; ' + cavF(q3 + 1.5 * iqr, 2) + ']', out.length, out.length ? out.map(function (v) { return cavF(v); }).join(', ') : 'nenhum'));
  return it;
}

function cavPares(n) {
  const m = /(?:correlacao|correlacionar|pearson|spearman)\s*(?:de|entre|:)?\s*(.+)/.exec(n);
  if (!m) return null;
  let partes = m[1].split(/\s+e\s+(?=-?\d)|\bcom\b|\bvs\.?\b|\bx\b(?=\s*-?\d)/);
  if (partes.length < 2) partes = m[1].split(/\s+e\s+/);
  const a = cavLista(partes[0]), b = cavLista(partes[1] || '');
  return a.length >= 3 && a.length === b.length ? [a, b] : null;
}
function cavCorrelacao(n) {
  if (!/correla|pearson|spearman/.test(n)) return null;
  const par = cavPares(n);
  if (!par) return null;
  const a = par[0], b = par[1], N = a.length, r = psiCorr(a, b);
  if (!isFinite(r)) return [cavErro('Uma das listas não varia: a correlação não existe.')];
  const rr = psiRanks(a), rb = psiRanks(b), rho = psiCorr(rr, rb);
  const p = psiPCorr(r, N), ps = psiPCorr(rho, N);
  const nivel = function (v) { const q = Math.abs(v); return q < 0.1 ? 'desprezível' : q < 0.3 ? 'fraca' : q < 0.5 ? 'moderada' : q < 0.7 ? 'forte' : 'muito forte'; };
  let ic = '';
  if (N > 3 && Math.abs(r) < 1) { const z = 0.5 * Math.log((1 + r) / (1 - r)), se = 1 / Math.sqrt(N - 3); ic = '; IC 95% [' + cavF(Math.tanh(z - 1.96 * se), 3) + '; ' + cavF(Math.tanh(z + 1.96 * se), 3) + ']'; }
  const it = [cavItem('correlação de Pearson', 'covariância ÷ (dp x · dp y), n = ' + N, r, 'r = ' + cavF(r) + ' (' + nivel(r) + ', ' + (r >= 0 ? 'positiva' : 'negativa') + '); R² = ' + cavF(r * r) + '; ' + cavP(p) + ic),
    cavItem('correlação de Spearman', 'Pearson dos postos (empates por posto médio)', rho, 'rho = ' + cavF(rho) + ' (' + nivel(rho) + '); ' + cavP(ps) + ' (aproximação t)')];
  it.push(cavItem('lembrete', '', null, 'correlação não prova causa' + (N < 10 ? '; com menos de 10 pares trate como exploratório' : '')));
  return it;
}

function cavRegressao(n) {
  if (!/regressao|tendencia|reta\s+de\s+ajuste|ajuste\s+linear/.test(n)) return null;
  let x, y, prev = null;
  const mp = /(?:prever|previsao|estimar|projetar)\s+(?:de\s+)?(?:y\s+)?(?:para|com|quando)?\s*(?:x\s*=?\s*)?(-?\d+(?:[.,]\d+)?)\s*$/.exec(n) || /prever\s+y\s+(?:para|com)\s+x\s*=?\s*(-?\d+(?:[.,]\d+)?)/.exec(n);
  const base = n.replace(/prever.*$|previsao.*$/, '');
  const mx = /\bx\b\s*[:=]?\s*([^a-z]+?)\s*\by\b\s*[:=]?\s*([^a-z]+)/.exec(base);
  const proxs = /proximos?\s+(\d+)\s+periodos?/.exec(n);
  if (mx) { x = cavLista(mx[1]); y = cavLista(mx[2]); if (mp) prev = cavNum(mp[1]); }
  else if (/tendencia/.test(n)) {
    y = cavLista(n.replace(/proximos?\s+\d+\s+periodos?/, '').replace(/^.*?tendencia\s*(?:de|dos)?/, ''));
    x = y.map(function (_, i) { return i + 1; });
  } else return null;
  const N = y.length;
  if (!x || x.length !== N || N < 3) return null;
  const mxm = psiMedia(x), mym = psiMedia(y);
  let sxx = 0, sxy = 0, syy = 0; for (let i = 0; i < N; i++) { sxx += (x[i] - mxm) * (x[i] - mxm); sxy += (x[i] - mxm) * (y[i] - mym); syy += (y[i] - mym) * (y[i] - mym); }
  if (sxx === 0) return [cavErro('x não varia: não há reta.')];
  const b = sxy / sxx, a = mym - b * mxm, r2 = syy > 0 ? sxy * sxy / (sxx * syy) : 1;
  const sse = Math.max(0, syy - b * sxy), see = Math.sqrt(sse / (N - 2)), seb = see / Math.sqrt(sxx), t = seb > 0 ? b / seb : Infinity, p = seb > 0 ? psiTSf2(Math.abs(t), N - 2) : 0;
  const it = [cavItem('reta de regressão (mínimos quadrados)', 'y = a + b·x; b = Σ(x−x̄)(y−ȳ) ÷ Σ(x−x̄)²', b, 'y = ' + cavF(a) + (b < 0 ? ' − ' : ' + ') + cavF(Math.abs(b)) + ' · x (a cada 1 unidade de x, y varia ' + cavF(b) + ')'),
    cavItem('qualidade do ajuste', 'R² = r²', r2, 'R² = ' + cavF(r2) + ' (' + cavF(r2 * 100, 1) + '% da variação de y explicada por x); erro padrão da estimativa ' + cavF(see)),
    cavItem('significância da inclinação', 't = b ÷ EP(b), gl = ' + (N - 2), p, 't(' + (N - 2) + ') = ' + cavF(t, 3) + '; EP(b) = ' + cavF(seb) + '; ' + cavP(p))];
  if (prev != null) it.push(cavItem('previsão para x = ' + cavF(prev), cavF(a) + ' + ' + cavF(b) + ' × ' + cavF(prev), a + b * prev, cavF(a + b * prev) + (prev < Math.min.apply(null, x) || prev > Math.max.apply(null, x) ? ' (extrapolação: fora da faixa observada de x; use com cuidado)' : '')));
  if (proxs) { const k = Number(proxs[1]), pr = []; for (let i = 1; i <= Math.min(k, 24); i++) pr.push(cavF(a + b * (N + i), 3)); it.push(cavItem('projeção linear dos próximos ' + k + ' períodos', '', a + b * (N + 1), pr.join('; '))); }
  return it;
}

// ------------------------------------------------------------------ testes de hipótese
function cavTesteT(n) {
  if (!/teste\s+t\b|t\s+de\s+student|\bstudent\b|\bwelch\b|t\s+pareado|comparar\s+(?:as\s+)?medias/.test(n)) return null;
  const pareado = /pareado|pareada|\bantes\b[^.]*\bdepois\b|pre\s+e\s+pos/.test(n);
  if (pareado) {
    const m = /antes\s*:?\s*([^a-z]+)\s*depois\s*:?\s*([^a-z]+)/.exec(n);
    const g = m ? [cavLista(m[1]), cavLista(m[2])] : cavGrupos(n.replace(/^.*?(?:pareado|pareada)\s*:?/, ''));
    if (g.length < 2 || g[0].length !== g[1].length || g[0].length < 3) return null;
    const d = g[0].map(function (v, i) { return v - g[1][i]; }), N = d.length, md = psiMedia(d), sd = psiDp(d), t = md / (sd / Math.sqrt(N)), p = psiTSf2(Math.abs(t), N - 1), tc = psiTInv(0.05, N - 1);
    return [cavItem('teste t pareado', 'média das diferenças ÷ (dp das diferenças ÷ √n)', t, 't(' + (N - 1) + ') = ' + cavF(t, 3) + '; ' + cavP(p) + ' — ' + cavSig(p)),
      cavItem('diferença média (1ª − 2ª)', '', md, cavF(md) + ' (dp ' + cavF(sd) + '; IC 95% [' + cavF(md - tc * sd / Math.sqrt(N), 3) + '; ' + cavF(md + tc * sd / Math.sqrt(N), 3) + '])'),
      cavItem('tamanho do efeito (dz de Cohen)', 'média das diferenças ÷ dp das diferenças', md / sd, cavF(md / sd, 3))];
  }
  // por resumo: média M dp S n N
  const rs = /media\s*(?:de|=)?\s*(-?\d+(?:[.,]\d+)?)\s*(?:,|;)?\s*(?:dp|desvio(?:\s+padrao)?)\s*(?:de|=)?\s*(\d+(?:[.,]\d+)?)\s*(?:,|;)?\s*n\s*=?\s*(\d+)/g;
  const res = []; let r;
  while ((r = rs.exec(n))) res.push({ m: cavNum(r[1]), s: cavNum(r[2]), n: Number(r[3]) });
  if (res.length >= 2) return cavTwo(res[0], res[1]);
  if (res.length === 1) {
    const ref = /(?:contra|vs\.?|versus|referencia|comparar com|com)\s*(?:a\s+)?(?:media\s*)?(?:de\s*)?(-?\d+(?:[.,]\d+)?)\s*$/.exec(n.replace(rs, ' ').trim() + ' ') || /(?:contra|vs\.?|versus)\s*(-?\d+(?:[.,]\d+)?)/.exec(n);
    if (!ref) return null;
    const mu0 = cavNum(ref[1]), s = res[0], t = (s.m - mu0) / (s.s / Math.sqrt(s.n)), p = psiTSf2(Math.abs(t), s.n - 1), tc = psiTInv(0.05, s.n - 1);
    return [cavItem('teste t para uma amostra', '(média − referência) ÷ (dp ÷ √n)', t, 't(' + (s.n - 1) + ') = ' + cavF(t, 3) + '; ' + cavP(p) + ' — ' + cavSig(p)),
      cavItem('média contra a referência', '', s.m - mu0, 'média ' + cavF(s.m) + ' (dp ' + cavF(s.s) + ', n ' + s.n + ') contra ' + cavF(mu0) + '; diferença ' + cavF(s.m - mu0) + '; IC 95% da média [' + cavF(s.m - tc * s.s / Math.sqrt(s.n), 3) + '; ' + cavF(s.m + tc * s.s / Math.sqrt(s.n), 3) + ']'),
      cavItem('tamanho do efeito (d de Cohen)', '(média − referência) ÷ dp', (s.m - mu0) / s.s, cavF((s.m - mu0) / s.s, 3))];
  }
  const g = cavGrupos(n.replace(/^.*?(?:teste\s+t|student|welch|medias?)\b[^:\d]*:?/, ''));
  if (g.length >= 2) return cavTwo({ m: psiMedia(g[0]), s: psiDp(g[0]), n: g[0].length }, { m: psiMedia(g[1]), s: psiDp(g[1]), n: g[1].length });
  if (g.length === 1 && /contra|vs/.test(n)) return null;
  return null;
}
function cavTwo(A, B) {
  if (A.n < 2 || B.n < 2) return [cavErro('Cada grupo precisa de ao menos 2 valores.')];
  const v1 = A.s * A.s / A.n, v2 = B.s * B.s / B.n, se = Math.sqrt(v1 + v2), d = A.m - B.m;
  if (se === 0) return [cavErro('Sem variação nos dois grupos.')];
  const t = d / se, gl = Math.pow(v1 + v2, 2) / (v1 * v1 / (A.n - 1) + v2 * v2 / (B.n - 1)), p = psiTSf2(Math.abs(t), gl), tc = psiTInv(0.05, gl);
  const sp = Math.sqrt(((A.n - 1) * A.s * A.s + (B.n - 1) * B.s * B.s) / (A.n + B.n - 2)), ts = d / (sp * Math.sqrt(1 / A.n + 1 / B.n)), ps = psiTSf2(Math.abs(ts), A.n + B.n - 2);
  const dc = d / sp, J = 1 - 3 / (4 * (A.n + B.n - 2) - 1);
  const F = Math.max(A.s * A.s, B.s * B.s) / Math.min(A.s * A.s, B.s * B.s), mA = A.s >= B.s;
  const pf = Math.min(1, 2 * psiFSf(F, (mA ? A.n : B.n) - 1, (mA ? B.n : A.n) - 1));
  return [cavItem('teste t de Welch (variâncias diferentes; o mais seguro)', 'diferença ÷ √(s₁²/n₁ + s₂²/n₂)', t, 't(' + cavF(gl, 2) + ') = ' + cavF(t, 3) + '; ' + cavP(p) + ' — ' + cavSig(p) + '; IC 95% da diferença [' + cavF(d - tc * se, 3) + '; ' + cavF(d + tc * se, 3) + ']'),
    cavItem('teste t de Student (variâncias iguais)', 'diferença ÷ (sp · √(1/n₁ + 1/n₂))', ts, 't(' + (A.n + B.n - 2) + ') = ' + cavF(ts, 3) + '; ' + cavP(ps)),
    cavItem('grupos', '', d, 'grupo 1: média ' + cavF(A.m) + ', dp ' + cavF(A.s, 3) + ', n ' + A.n + '; grupo 2: média ' + cavF(B.m) + ', dp ' + cavF(B.s, 3) + ', n ' + B.n + '; diferença ' + cavF(d)),
    cavItem('tamanho do efeito (d de Cohen; g de Hedges)', 'diferença ÷ dp combinado (' + cavF(sp, 3) + ')', dc, 'd = ' + cavF(dc, 3) + ' (' + cavNivelD(dc) + '); g = ' + cavF(dc * J, 3)),
    cavItem('igualdade das variâncias (razão F)', 'maior variância ÷ menor', F, 'F = ' + cavF(F, 3) + '; ' + cavP(pf) + (pf < 0.05 ? ' → variâncias diferentes (prefira Welch)' : ' → sem evidência de variâncias diferentes'))];
}
function cavNivelD(d) { const a = Math.abs(d); return a < 0.2 ? 'desprezível' : a < 0.5 ? 'pequeno' : a < 0.8 ? 'moderado' : 'grande'; }

function cavAnova(n) {
  if (!/anova|analise\s+de\s+variancia/.test(n)) return null;
  const g = cavGrupos(n.replace(/^.*?(?:anova|variancia)[^\d-]*/, ''));
  if (g.length < 2 || g.some(function (l) { return l.length < 2; })) return null;
  const all = [].concat.apply([], g), N = all.length, k = g.length, gm = psiMedia(all);
  let sqe = 0, sqd = 0; g.forEach(function (l) { const m = psiMedia(l); sqe += l.length * (m - gm) * (m - gm); l.forEach(function (v) { sqd += (v - m) * (v - m); }); });
  const gle = k - 1, gld = N - k, F = (sqe / gle) / (sqd / gld), p = psiFSf(F, gle, gld), eta = sqe / (sqe + sqd);
  return [cavItem('ANOVA de uma via', 'F = QM entre ÷ QM dentro', F, 'F(' + gle + '; ' + gld + ') = ' + cavF(F, 3) + '; ' + cavP(p) + (p < 0.05 ? ' — ao menos um grupo difere dos demais' : ' — sem evidência de diferença entre os grupos')),
    cavItem('quadrados médios', '', sqe / gle, 'SQ entre ' + cavF(sqe, 3) + ' (QM ' + cavF(sqe / gle, 3) + '); SQ dentro ' + cavF(sqd, 3) + ' (QM ' + cavF(sqd / gld, 3) + ')'),
    cavItem('tamanho do efeito (η²)', 'SQ entre ÷ SQ total', eta, cavF(eta, 3) + ' (' + (eta < 0.01 ? 'desprezível' : eta < 0.06 ? 'pequeno' : eta < 0.14 ? 'moderado' : 'grande') + ')'),
    cavItem('médias dos grupos', '', null, g.map(function (l, i) { return 'G' + (i + 1) + ' = ' + cavF(psiMedia(l), 3) + ' (n ' + l.length + ')'; }).join('; ')), cavItem('lembrete', '', null, 'ANOVA diz que há diferença, não quais grupos diferem (precisa de post hoc, como Tukey)')];
}

function cavMatriz(n) {
  const m = /\[\s*\[([^\]]+)\]\s*,?\s*\[([^\]]+)\](?:\s*,?\s*\[([^\]]+)\])?(?:\s*,?\s*\[([^\]]+)\])?\s*\]/.exec(n);
  if (m) return m.slice(1).filter(Boolean).map(function (l) { return l.split(/[,;\s]+/).filter(Boolean).map(cavNum); });
  const q = /2\s*x\s*2\s*:?\s*(-?\d+)[\s,;]+(\d+)[\s,;]+(\d+)[\s,;]+(\d+)/.exec(n);
  return q ? [[Number(q[1]), Number(q[2])], [Number(q[3]), Number(q[4])]] : null;
}
function cavQui(n) {
  if (!/qui[\s-]*quadrado|chi|aderencia|independencia/.test(n)) return null;
  if (/observad/.test(n) && /esperad/.test(n)) {
    const o = cavLista(n.replace(/^.*?observados?\s*:?/, '').replace(/esperados?.*$/, '')), e = cavLista(n.replace(/^.*?esperados?\s*:?/, ''));
    if (o.length < 2 || o.length !== e.length) return null;
    let chi = 0; for (let i = 0; i < o.length; i++) chi += Math.pow(o[i] - e[i], 2) / e[i];
    const N = cavSoma(o), p = psiChiSf(chi, o.length - 1), w = Math.sqrt(chi / N);
    return [cavItem('qui-quadrado de aderência', 'Σ (observado − esperado)² ÷ esperado', chi, 'χ²(' + (o.length - 1) + ', n = ' + N + ') = ' + cavF(chi, 3) + '; ' + cavP(p) + (p < 0.05 ? ' — as frequências diferem do esperado' : ' — sem evidência de diferença em relação ao esperado')),
      cavItem('tamanho do efeito (w de Cohen)', '√(χ² ÷ n)', w, cavF(w, 3) + ' (' + (w < 0.1 ? 'desprezível' : w < 0.3 ? 'pequeno' : w < 0.5 ? 'moderado' : 'grande') + ')')];
  }
  const T = cavMatriz(n);
  if (!T || T.length < 2 || T.some(function (l) { return l.length !== T[0].length; })) return null;
  const R = T.length, C = T[0].length, lin = T.map(cavSoma), col = T[0].map(function (_, j) { return cavSoma(T.map(function (l) { return l[j]; })); }), N = cavSoma(lin);
  let chi = 0, menor = Infinity, abaixo = 0, maxRes = 0;
  for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) { const e = lin[i] * col[j] / N; chi += Math.pow(T[i][j] - e, 2) / e; menor = Math.min(menor, e); if (e < 5) abaixo++; const res = (T[i][j] - e) / Math.sqrt(e * (1 - lin[i] / N) * (1 - col[j] / N)); if (Math.abs(res) > Math.abs(maxRes)) maxRes = res; }
  const gl = (R - 1) * (C - 1), p = psiChiSf(chi, gl), V = Math.sqrt(chi / (N * (Math.min(R, C) - 1)));
  const it = [cavItem('qui-quadrado de independência (Pearson)', 'Σ (O − E)² ÷ E, tabela ' + R + '×' + C, chi, 'χ²(' + gl + ', n = ' + N + ') = ' + cavF(chi, 3) + '; ' + cavP(p) + (p < 0.05 ? ' — há associação entre as variáveis' : ' — sem evidência de associação')),
    cavItem('tamanho do efeito (V de Cramér)', '√(χ² ÷ (n · (min(l; c) − 1)))', V, cavF(V, 3) + ' (' + (V < 0.1 ? 'desprezível' : V < 0.3 ? 'pequeno' : V < 0.5 ? 'moderado' : 'grande') + ')'),
    cavItem('esperados', '', menor, 'menor esperado ' + cavF(menor, 2) + (abaixo ? '; ' + abaixo + ' de ' + R * C + ' células abaixo de 5 (prefira o exato de Fisher, se 2×2)' : '; todos os esperados são 5 ou mais')),
    cavItem('maior resíduo padronizado ajustado', '|z| > 1,96 indica a célula que mais pesa', maxRes, cavF(maxRes, 2))];
  if (R === 2 && C === 2) {
    const a = T[0][0], b = T[0][1], c = T[1][0], d = T[1][1], yates = N * Math.pow(Math.max(0, Math.abs(a * d - b * c) - N / 2), 2) / (lin[0] * lin[1] * col[0] * col[1]);
    // Fisher bilateral: soma das probabilidades <= a observada
    const lg = function (k) { return psiLgamma(k + 1); };
    const pr = function (x) { return Math.exp(lg(lin[0]) + lg(lin[1]) + lg(col[0]) + lg(col[1]) - lg(N) - lg(x) - lg(lin[0] - x) - lg(col[0] - x) - lg(lin[1] - col[0] + x)); };
    const po = pr(a); let pf = 0; for (let x = Math.max(0, col[0] - lin[1]); x <= Math.min(lin[0], col[0]); x++) { const q = pr(x); if (q <= po * (1 + 1e-7)) pf += q; }
    it.push(cavItem('correção de continuidade (Yates)', '2×2', yates, 'χ²(1) = ' + cavF(yates, 3) + '; ' + cavP(psiChiSf(yates, 1))));
    it.push(cavItem('exato de Fisher (bilateral)', 'soma das probabilidades hipergeométricas ≤ a observada', Math.min(1, pf), cavP(Math.min(1, pf)) + '; phi = ' + cavF((a * d - b * c) / Math.sqrt(lin[0] * lin[1] * col[0] * col[1]), 3)));
    it.push(cavItem('razão de chances (odds ratio)', '(' + a + ' × ' + d + ') ÷ (' + b + ' × ' + c + ')', b * c ? a * d / (b * c) : null, b * c ? cavF(a * d / (b * c), 3) : 'indefinida (célula zero)'));
  }
  return it;
}

function cavIC(n) {
  if (!/intervalo\s+de\s+confianca|\bic\b/.test(n)) return null;
  const conf = cavNivel(n), z = psiNormInv(1 - (1 - conf) / 2), cp = Math.round(conf * 1000) / 10;
  let m = new RegExp('(\\d+)\\s+(?:de|\\/)\\s+(\\d+)').exec(n);
  if (m && Number(m[1]) <= Number(m[2])) {
    const x = Number(m[1]), N = Number(m[2]), p = x / N, den = 1 + z * z / N, c = (p + z * z / (2 * N)) / den, h = z * Math.sqrt(p * (1 - p) / N + z * z / (4 * N * N)) / den;
    const q = function (a, b, alvoP) { let lo = 0, hi = 1; for (let i = 0; i < 100; i++) { const md = (lo + hi) / 2; if (alvoP(md)) lo = md; else hi = md; } return (lo + hi) / 2; };
    const lowerCP = x === 0 ? 0 : q(0, 1, function (pp) { return 1 - psiBetaInc(x, N - x + 1, pp) < (1 - conf) / 2 ? false : true; });
    const lowCP = x === 0 ? 0 : (function () { let lo = 0, hi = 1; for (let i = 0; i < 100; i++) { const md = (lo + hi) / 2; if (psiBetaInc(x, N - x + 1, md) < (1 - conf) / 2) lo = md; else hi = md; } return (lo + hi) / 2; })();
    const upCP = x === N ? 1 : (function () { let lo = 0, hi = 1; for (let i = 0; i < 100; i++) { const md = (lo + hi) / 2; if (psiBetaInc(x + 1, N - x, md) < 1 - (1 - conf) / 2) lo = md; else hi = md; } return (lo + hi) / 2; })();
    void lowerCP;
    const mw = z * Math.sqrt(p * (1 - p) / N);
    return [cavItem('proporção observada', x + ' ÷ ' + N, p, cavF(p * 100, 2) + '%'), cavItem('IC de Wilson (' + cp + '%)', 'recomendado para qualquer n', null, '[' + cavF((c - h) * 100, 2) + '; ' + cavF((c + h) * 100, 2) + ']%'),
      cavItem('IC exato de Clopper-Pearson (' + cp + '%)', 'inversão da binomial (conservador)', null, '[' + cavF(lowCP * 100, 2) + '; ' + cavF(upCP * 100, 2) + ']%'),
      cavItem('IC de Wald (' + cp + '%)', 'p̂ ± z·√(p̂(1−p̂)/n) (só n grande e p longe de 0 e 1)', null, '[' + cavF((p - mw) * 100, 2) + '; ' + cavF((p + mw) * 100, 2) + ']%; margem de erro ' + cavF(mw * 100, 2) + ' p.p.')];
  }
  const mu = cavAcha(n, new RegExp('media\\s*(?:de|=)?\\s*' + CAV_N)), s = cavAcha(n, new RegExp('(?:dp|desvio(?:\\s+padrao)?)\\s*(?:de|=)?\\s*' + CAV_N)), N = cavAcha(n, /\bn\s*=?\s*(\d+)\b/);
  if (mu == null || s == null || N == null || N < 2) return null;
  const t = psiTInv(1 - conf, N - 1), ep = s / Math.sqrt(N);
  return [cavItem('erro padrão da média', 'dp ÷ √n', ep, cavF(ep, 4)), cavItem('IC da média com t (' + cp + '%)', 'média ± t(' + (N - 1) + ') × EP; t = ' + cavF(t, 4), null, '[' + cavF(mu - t * ep, 3) + '; ' + cavF(mu + t * ep, 3) + '] (margem ' + cavF(t * ep, 3) + ')'),
    cavItem('IC da média com z (' + cp + '%)', 'média ± z × EP (n grande)', null, '[' + cavF(mu - z * ep, 3) + '; ' + cavF(mu + z * ep, 3) + ']')];
}

function cavProporcoes(n) {
  if (!/teste\s+(?:z|de\s+proporc\w+)|proporc\w+/.test(n) || !/teste|vs|contra/.test(n)) return null;
  const um = /(\d+)\s+(?:de|\/)\s+(\d+)\s+(?:contra|vs\.?|versus|comparado\s+com)\s*(\d+(?:[.,]\d+)?)\s*%/.exec(n);
  if (um) { const x = Number(um[1]), N = Number(um[2]), p0 = cavNum(um[3]) / 100, ph = x / N, z = (ph - p0) / Math.sqrt(p0 * (1 - p0) / N), p = 2 * (1 - psiNormCdf(Math.abs(z)));
    return [cavItem('teste z de uma proporção', '(p̂ − p₀) ÷ √(p₀(1 − p₀)/n)', z, 'p̂ = ' + cavF(ph * 100, 2) + '% contra ' + cavF(p0 * 100, 2) + '%; z = ' + cavF(z, 3) + '; ' + cavP(p) + ' — ' + cavSig(p))]; }
  const dois = /(\d+)\s*\/\s*(\d+)\s*(?:vs\.?|versus|contra|e)\s*(\d+)\s*\/\s*(\d+)/.exec(n);
  if (dois) { const x1 = Number(dois[1]), n1 = Number(dois[2]), x2 = Number(dois[3]), n2 = Number(dois[4]), p1 = x1 / n1, p2 = x2 / n2, pp = (x1 + x2) / (n1 + n2), z = (p1 - p2) / Math.sqrt(pp * (1 - pp) * (1 / n1 + 1 / n2)), p = 2 * (1 - psiNormCdf(Math.abs(z)));
    return [cavItem('teste z de duas proporções', '(p̂₁ − p̂₂) ÷ √(p̂(1 − p̂)(1/n₁ + 1/n₂))', z, cavF(p1 * 100, 2) + '% contra ' + cavF(p2 * 100, 2) + '%; z = ' + cavF(z, 3) + '; ' + cavP(p) + ' — ' + cavSig(p))]; }
  return null;
}

function cavTamanhoAmostra(n) {
  if (!/(tamanho|n)\s+(?:da\s+)?amostra|quantos\s+participantes|poder\s+\d/.test(n)) return null;
  const poder = cavAcha(n, /poder\s*(?:de)?\s*(\d+(?:[.,]\d+)?)\s*%?/), alfa = cavAlfa(n), za = psiNormInv(1 - alfa / 2), zb = poder != null ? psiNormInv((poder > 1 ? poder / 100 : poder)) : null;
  let m = /\bd\s*=?\s*(\d+(?:[.,]\d+)?)/.exec(n);
  if (m && zb != null) { const d = cavNum(m[1]), N = Math.ceil(2 * Math.pow((za + zb) / d, 2)); return [cavItem('tamanho da amostra por grupo (comparação de 2 médias)', '2 × ((zα/2 + zβ) ÷ d)²', N, N + ' por grupo (' + 2 * N + ' no total); d = ' + cavF(d) + ', poder ' + cavF(poder > 1 ? poder : poder * 100, 0) + '%, α = ' + cavF(alfa, 3) + ' (aproximação normal)')]; }
  m = /correlacao\s+(?:de\s+)?r\s*=?\s*(\d+(?:[.,]\d+)?)/.exec(n) || /\br\s*=\s*(\d+(?:[.,]\d+)?)/.exec(n);
  if (m && zb != null) { const r = cavNum(m[1]), N = Math.ceil(Math.pow((za + zb) / (0.5 * Math.log((1 + r) / (1 - r))), 2) + 3); return [cavItem('tamanho da amostra para detectar correlação', '((zα/2 + zβ) ÷ ½ln((1+r)/(1−r)))² + 3', N, N + ' pares; r = ' + cavF(r) + ', poder ' + cavF(poder > 1 ? poder : poder * 100, 0) + '%, α = ' + cavF(alfa, 3))]; }
  const dpv = cavAcha(n, new RegExp('(?:dp|desvio(?:\\s+padrao)?)\\s*(?:de|=)?\\s*' + CAV_N)), erro = cavAcha(n, new RegExp('erro\\s*(?:de|=)?\\s*' + CAV_N));
  if (dpv != null && erro != null && erro > 0) { const zc = psiNormInv(1 - alfa / 2), N = Math.ceil(Math.pow(zc * dpv / erro, 2)); return [cavItem('tamanho da amostra para estimar uma média', '(z × dp ÷ erro)²', N, N + ' (z = ' + cavF(zc, 3) + '; dp ' + cavF(dpv) + '; erro ' + cavF(erro) + ')')]; }
  return null;
}

// ------------------------------------------------------------------ epidemiologia e psicometria
function cavEpidemio(n) {
  let m;
  if (/sensibilidade|especificidade|valor\s+preditivo|acuracia/.test(n)) {
    const vp = cavAcha(n, /\bvp\s*=?\s*(\d+)/), fp = cavAcha(n, /\bfp\s*=?\s*(\d+)/), fn = cavAcha(n, /\bfn\s*=?\s*(\d+)/), vn = cavAcha(n, /\bvn\s*=?\s*(\d+)/);
    if ([vp, fp, fn, vn].some(function (v) { return v == null; })) return null;
    const se = vp / (vp + fn), es = vn / (vn + fp), N = vp + fp + fn + vn, vpp = vp / (vp + fp), vpn = vn / (vn + fn);
    return [cavItem('sensibilidade', 'VP ÷ (VP + FN) = ' + vp + ' ÷ ' + (vp + fn), se, cavF(se * 100, 2) + '% dos doentes são detectados'), cavItem('especificidade', 'VN ÷ (VN + FP) = ' + vn + ' ÷ ' + (vn + fp), es, cavF(es * 100, 2) + '% dos sadios são descartados'),
      cavItem('valores preditivos (na prevalência da amostra, ' + cavF((vp + fn) / N * 100, 2) + '%)', 'VP ÷ (VP + FP) e VN ÷ (VN + FN)', vpp, 'VPP ' + cavF(vpp * 100, 2) + '%; VPN ' + cavF(vpn * 100, 2) + '%'),
      cavItem('acurácia', '(VP + VN) ÷ n', (vp + vn) / N, cavF((vp + vn) / N * 100, 2) + '%'), cavItem('razões de verossimilhança', 'RV+ = sens ÷ (1 − esp); RV− = (1 − sens) ÷ esp', se / (1 - es), 'RV+ ' + (es < 1 ? cavF(se / (1 - es), 3) : '∞') + '; RV− ' + cavF((1 - se) / es, 3)), cavItem('índice de Youden', 'sens + esp − 1', se + es - 1, cavF(se + es - 1, 3))];
  }
  if (/risco\s+relativo|odds\s+ratio|razao\s+de\s+chances|\bnnt\b/.test(n)) {
    let a, b, c, d;
    const pares = []; const re = /(\d+)\s*(?:de|\/)\s*(\d+)/g; let q;
    while ((q = re.exec(n))) pares.push([Number(q[1]), Number(q[2])]);
    const T = cavMatriz(n);
    if (pares.length >= 2 && pares[0][0] <= pares[0][1] && pares[1][0] <= pares[1][1]) { a = pares[0][0]; b = pares[0][1] - a; c = pares[1][0]; d = pares[1][1] - c; }
    else if (T && T.length === 2 && T[0].length === 2) { a = T[0][0]; b = T[0][1]; c = T[1][0]; d = T[1][1]; }
    else return null;
    if (!(a + b > 0 && c + d > 0)) return null;
    const r1 = a / (a + b), r0 = c / (c + d), rr = r1 / r0, or = (a * d) / (b * c), dr = r1 - r0;
    const it = [cavItem('risco no grupo exposto / não exposto', a + '/' + (a + b) + ' e ' + c + '/' + (c + d), r1, cavF(r1 * 100, 2) + '% e ' + cavF(r0 * 100, 2) + '%')];
    if (a && c && b && d) {
      const se1 = Math.sqrt(1 / a - 1 / (a + b) + 1 / c - 1 / (c + d)), se2 = Math.sqrt(1 / a + 1 / b + 1 / c + 1 / d);
      it.push(cavItem('risco relativo (RR)', 'risco exposto ÷ risco não exposto', rr, cavF(rr, 3) + '; IC 95% [' + cavF(Math.exp(Math.log(rr) - 1.96 * se1), 3) + '; ' + cavF(Math.exp(Math.log(rr) + 1.96 * se1), 3) + '] (' + (rr > 1 ? 'o grupo exposto tem mais risco' : rr < 1 ? 'o grupo exposto tem menos risco' : 'sem diferença') + ')'));
      it.push(cavItem('razão de chances (odds ratio)', '(a × d) ÷ (b × c)', or, cavF(or, 3) + '; IC 95% [' + cavF(Math.exp(Math.log(or) - 1.96 * se2), 3) + '; ' + cavF(Math.exp(Math.log(or) + 1.96 * se2), 3) + ']'));
    } else { it.push(cavItem('risco relativo (RR)', '', rr, cavF(rr, 3))); }
    it.push(cavItem('diferença de risco', 'risco exposto − risco não exposto', dr, cavF(dr * 100, 2) + ' pontos percentuais' + (dr !== 0 ? '; NNT/NNH = ' + cavF(Math.abs(1 / dr), 1) : '')));
    return it;
  }
  m = new RegExp('(?:taxa|coeficiente)\\s+de\\s+(incidencia|prevalencia|mortalidade|letalidade|natalidade)[^\\d]*(\\d[\\d.]*)\\s*(?:casos|obitos|mortes|nascimentos|pessoas)?\\s*(?:em|para|na\\s+populacao\\s+de|entre)\\s*(\\d[\\d.]*)\\s*(?:habitantes|pessoas)?(?:[^\\d]*(?:por|a\\s+cada)\\s*(\\d+(?:\\.\\d+)?\\s*(?:mil)?))?').exec(n)
    || new RegExp('(incidencia|prevalencia|mortalidade|natalidade)\\s+(\\d[\\d.]*)\\s*(?:casos|obitos|mortes|nascimentos)\\s*(?:em|para)\\s*(\\d[\\d.]*)\\s*(?:habitantes|pessoas)?(?:[^\\d]*por\\s+(\\d+(?:\\.\\d+)?\\s*(?:mil)?))?').exec(n);
  if (m) {
    const x = Number(m[2].replace(/\./g, '')), P = Number(m[3].replace(/\./g, ''));
    let base = 100000; if (m[4]) { const t = m[4].replace(/\s*mil/, '000').replace(/\./g, ''); base = Number(t) || 100000; }
    if (/por\s+100\s+mil/.test(n)) base = 100000; else if (/por\s+mil\b/.test(n)) base = 1000; else if (/por\s+10\s+mil/.test(n)) base = 10000; else if (/por\s+1\.?000\b/.test(n)) base = 1000;
    return [cavItem('taxa de ' + ({ incidencia: 'incidência', prevalencia: 'prevalência' }[m[1]] || m[1]) + ' por ' + base.toLocaleString('pt-BR'), x + ' ÷ ' + P + ' × ' + base, x / P * base, cavF(x / P * base, 2) + ' por ' + base.toLocaleString('pt-BR'))];
  }
  return null;
}

function cavPsicometria(n) {
  let m;
  if (/spearman[\s-]*brown/.test(n)) {
    const r = cavAcha(n, /confiabilidade\s*(?:de|=)?\s*(\d*[.,]?\d+)/) || cavAcha(n, /\br\s*=?\s*(\d*[.,]\d+)/); if (r == null) return null;
    const k = /dobr/.test(n) ? 2 : (cavAcha(n, /(?:k|fator|vezes|multiplicar\s+por)\s*=?\s*(\d+(?:[.,]\d+)?)/) || 2);
    const rk = k * r / (1 + (k - 1) * r), f = function (t) { return t * (1 - r) / (r * (1 - t)); };
    return [cavItem('confiabilidade prevista (Spearman-Brown)', k + ' × ' + cavF(r) + ' ÷ (1 + ' + (k - 1) + ' × ' + cavF(r) + ')', rk, cavF(rk, 4) + ' (teste ' + cavF(k) + ' vez(es) o tamanho atual)'), cavItem('fator para chegar a 0,80 / 0,90', 'k = r*(1 − r) ÷ (r(1 − r*))', f(0.8), 'para 0,80: ' + cavF(f(0.8), 2) + ' vezes; para 0,90: ' + cavF(f(0.9), 2) + ' vezes o tamanho atual')];
  }
  if (/erro\s+padrao\s+de\s+medida|\bepm\b|\bsem\b/.test(n)) {
    const dp = cavAcha(n, new RegExp('(?:dp|desvio(?:\\s+padrao)?)\\s*(?:de|=)?\\s*' + CAV_N)), r = cavAcha(n, /confiabilidade\s*(?:de|=)?\s*(\d*[.,]?\d+)/), x = cavAcha(n, new RegExp('escore\\s*(?:observado\\s*)?(?:de\\s*)?' + CAV_N)), mu = cavAcha(n, new RegExp('media\\s*(?:de|=)?\\s*' + CAV_N));
    if (dp == null || r == null || !(r >= 0 && r <= 1)) return null;
    const e = dp * Math.sqrt(1 - r), it = [cavItem('erro padrão de medida (EPM)', 'dp × √(1 − confiabilidade)', e, cavF(e, 4))];
    if (x != null) {
      it.push(cavItem('IC do escore observado ' + cavF(x) + ' (95%)', 'escore ± 1,96 × EPM', null, '[' + cavF(x - 1.96 * e, 2) + '; ' + cavF(x + 1.96 * e, 2) + ']'));
      if (mu != null) { const vt = mu + r * (x - mu), s = dp * Math.sqrt(r * (1 - r)); it.push(cavItem('IC em torno do escore verdadeiro estimado', 'média + r × (escore − média) ± z × dp × √(r(1 − r))', vt, 'escore verdadeiro estimado ' + cavF(vt, 2) + '; [' + cavF(vt - 1.96 * s, 2) + '; ' + cavF(vt + 1.96 * s, 2) + ']')); }
    }
    return it;
  }
  if (/mudanca\s+confiavel|\brci\b|jacobson/.test(n)) {
    const pre = cavAcha(n, /pre\s*=?\s*(-?\d+(?:[.,]\d+)?)/), pos = cavAcha(n, /pos\s*=?\s*(-?\d+(?:[.,]\d+)?)/), dp = cavAcha(n, new RegExp('(?:dp|desvio(?:\\s+padrao)?)\\s*(?:de|=)?\\s*' + CAV_N)), r = cavAcha(n, /confiabilidade\s*(?:de|=)?\s*(\d*[.,]?\d+)/);
    if ([pre, pos, dp, r].some(function (v) { return v == null; })) return null;
    const e = dp * Math.sqrt(1 - r), rci = (pos - pre) / Math.sqrt(2 * e * e);
    return [cavItem('índice de mudança confiável (Jacobson-Truax)', '(pós − pré) ÷ √(2 × EPM²), EPM = ' + cavF(e, 3), rci, 'RCI = ' + cavF(rci, 3) + (Math.abs(rci) > 1.96 ? ' → mudança confiável (|RCI| > 1,96)' : ' → mudança dentro do erro de medida (|RCI| ≤ 1,96)')), cavItem('mudança mínima confiável (95%)', '1,96 × √2 × EPM', 1.96 * Math.SQRT2 * e, cavF(1.96 * Math.SQRT2 * e, 3) + ' pontos')];
  }
  if (/alfa\s+de\s+cronbach/.test(n)) {
    const k = cavAcha(n, /\bk\s*=?\s*(\d+)|(\d+)\s+itens/) || (function () { const q = /(\d+)\s+itens/.exec(n); return q ? Number(q[1]) : null; })(), r = cavAcha(n, /correlacao\s+media\s*(?:de|=)?\s*(\d*[.,]?\d+)/);
    if (k == null || r == null) return null;
    const a = k * r / (1 + (k - 1) * r); return [cavItem('alfa de Cronbach padronizado', 'k × r̄ ÷ (1 + (k − 1) × r̄)', a, cavF(a, 4) + ' (' + (a < 0.6 ? 'inadequada' : a < 0.7 ? 'limítrofe' : a < 0.8 ? 'aceitável' : a < 0.9 ? 'boa' : 'excelente') + ')')];
  }
  m = /d\s+de\s+cohen/.test(n);
  if (m) {
    const gr = []; const re = new RegExp('media\\s*(?:de|=)?\\s*' + CAV_N + '\\s*(?:dp|desvio(?:\\s+padrao)?)\\s*(?:de|=)?\\s*(\\d+(?:[.,]\\d+)?)\\s*n\\s*=?\\s*(\\d+)', 'g'); let q;
    while ((q = re.exec(n))) gr.push({ m: cavNum(q[1]), s: cavNum(q[2]), n: Number(q[3]) });
    if (gr.length < 2) return null;
    const A = gr[0], B = gr[1], sp = Math.sqrt(((A.n - 1) * A.s * A.s + (B.n - 1) * B.s * B.s) / (A.n + B.n - 2)), d = (A.m - B.m) / sp, gl = A.n + B.n - 2, g = d * (1 - 3 / (4 * gl - 1));
    return [cavItem('d de Cohen', '(M₁ − M₂) ÷ dp combinado (' + cavF(sp, 3) + ')', d, cavF(d, 3) + ' (' + cavNivelD(d) + ')'), cavItem('g de Hedges (amostra pequena)', 'd × (1 − 3 ÷ (4·gl − 1))', g, cavF(g, 3)), cavItem('equivalente em r', 'd ÷ √(d² + 4)', d / Math.sqrt(d * d + 4), cavF(d / Math.sqrt(d * d + 4), 3))];
  }
  return null;
}

// ------------------------------------------------------------------ séries e listas
function cavSeries(n) {
  let m;
  if (/outliers?|atipicos?|valores\s+extremos/.test(n)) {
    const x = cavLista(n.replace(/^.*?(?:outliers?|atipicos?|extremos)\s*(?:de|em|dos|:)?/, '')); if (x.length < 4) return null;
    const s = psiOrdena(x), q1 = cavQuantil(s, 0.25), q3 = cavQuantil(s, 0.75), i = q3 - q1, mu = psiMedia(x), dp = psiDp(x);
    const mod = x.filter(function (v) { return (v < q1 - 1.5 * i || v > q3 + 1.5 * i) && !(v < q1 - 3 * i || v > q3 + 3 * i); }), ext = x.filter(function (v) { return v < q1 - 3 * i || v > q3 + 3 * i; });
    const zz = x.filter(function (v) { return dp > 0 && Math.abs((v - mu) / dp) > 3; });
    return [cavItem('limites de Tukey', 'Q1 − 1,5·IQR e Q3 + 1,5·IQR', i, 'Q1 ' + cavF(q1, 2) + ', Q3 ' + cavF(q3, 2) + ', IQR ' + cavF(i, 2) + '; limites [' + cavF(q1 - 1.5 * i, 2) + '; ' + cavF(q3 + 1.5 * i, 2) + ']'),
      cavItem('atípicos moderados (1,5 a 3 IQR)', '', mod.length, mod.length ? mod.join(', ') : 'nenhum'), cavItem('atípicos extremos (além de 3 IQR)', '', ext.length, ext.length ? ext.join(', ') : 'nenhum'),
      cavItem('critério |z| > 3', 'média ' + cavF(mu, 2) + ', dp ' + cavF(dp, 3), zz.length, zz.length ? zz.join(', ') : 'nenhum')];
  }
  if (/tabela\s+de\s+frequencias?|distribuicao\s+de\s+frequencias?/.test(n)) {
    const x = cavLista(n.replace(/^.*?frequencias?\s*(?:de|dos|:)?/, '')); if (x.length < 5) return null;
    const s = psiOrdena(x), N = x.length, k = Math.max(2, Math.round(1 + 3.322 * Math.log10(N))), amp = s[N - 1] - s[0], h = Math.ceil(amp / k * 100) / 100 || 1;
    let ac = 0; const linhas = [];
    for (let i = 0; i < k; i++) { const lo = s[0] + i * h, hi = lo + h, fi = x.filter(function (v) { return v >= lo && (i === k - 1 ? v <= hi : v < hi); }).length; ac += fi; linhas.push(cavF(lo, 2) + ' ⊢ ' + cavF(hi, 2) + ': fi = ' + fi + '; fr = ' + cavF(fi / N * 100, 1) + '%; Fac = ' + ac + ' (' + cavF(ac / N * 100, 1) + '%)'); }
    return [cavItem('classes (regra de Sturges)', 'k = 1 + 3,322 × log₁₀(' + N + ')', k, k + ' classes; amplitude ' + cavF(amp) + '; intervalo de classe ' + cavF(h)), cavItem('distribuição de frequências', 'fechado à esquerda, aberto à direita (o último é fechado)', null, linhas.join(' | '))];
  }
  m = /media\s+movel\s*(?:de|dos|:)?\s*([^a-z]*?)\s*(?:janela|periodo|k|de)\s*=?\s*(\d+)\s*(?:periodos?)?\s*$/.exec(n) || /media\s+movel\s*(?:de|:)?\s*(.+?)\s+janela\s*=?\s*(\d+)/.exec(n);
  if (m) {
    const x = cavLista(m[1]), w = Number(m[2]); if (x.length < w || w < 2) return null;
    const r = []; for (let i = w - 1; i < x.length; i++) r.push(cavF(cavSoma(x.slice(i - w + 1, i + 1)) / w, 3));
    return [cavItem('média móvel de ' + w + ' períodos', 'média das últimas ' + w + ' observações', cavSoma(x.slice(x.length - w)) / w, r.join('; '))];
  }
  if (/gini/.test(n)) {
    const x = cavLista(n.replace(/^.*?gini\s*(?:de|da|dos)?\s*(?:renda|rendas)?\s*(?:de|dos|:)?/, '')); if (x.length < 2 || x.some(function (v) { return v < 0; }) || cavSoma(x) === 0) return null;
    const s = psiOrdena(x), N = s.length; let a = 0; for (let i = 0; i < N; i++) a += (2 * (i + 1) - N - 1) * s[i];
    const g = a / (N * cavSoma(s)); return [cavItem('índice de Gini', 'Σ (2i − n − 1) · xᵢ ÷ (n · Σx), valores em ordem crescente', g, cavF(g, 4) + ' (0 = igualdade total; 1 = concentração total)'), cavItem('razão entre o maior e o menor', '', s[N - 1] / s[0], s[0] > 0 ? cavF(s[N - 1] / s[0], 2) + ' vezes' : 'menor valor é zero')];
  }
  return null;
}

// ------------------------------------------------------------------ finanças
function cavTaxa(n) { const m = new RegExp('(?:a|de|taxa(?:\\s+de)?)?\\s*' + CAV_N + '\\s*%\\s*(?:ao\\s+)?(?:a\\.?\\s*)?(mes|ano|m|a)?').exec(n); return m ? cavNum(m[1]) / 100 : null; }
function cavFinanceiro(n) {
  let m;
  if (/\bvpl\b|valor\s+presente\s+liquido/.test(n)) {
    const tx = cavAcha(n, new RegExp('taxa\\s*(?:de\\s*)?' + CAV_N + '\\s*%?')); if (tx == null) return null;
    const fl = cavLista(n.replace(/^.*?taxa\s*(?:de\s*)?-?\d+(?:[.,]\d+)?\s*%?\s*/, '')); if (fl.length < 2) return null;
    const i = tx / 100; let v = 0; fl.forEach(function (c, t) { v += c / Math.pow(1 + i, t); });
    return [cavItem('VPL', 'Σ fluxo ÷ (1 + ' + cavF(tx) + '%)^t, t começando em 0', v, cavF(v, 2) + (v > 0 ? ' (positivo: o projeto cobre a taxa de desconto)' : v < 0 ? ' (negativo: não cobre a taxa de desconto)' : ''))];
  }
  if (/\btir\b|taxa\s+interna\s+de\s+retorno/.test(n)) {
    const fl = cavLista(n.replace(/^.*?(?:tir|retorno)\s*(?:de|do|:)?/, '')); if (fl.length < 2 || !fl.some(function (v) { return v < 0; }) || !fl.some(function (v) { return v > 0; })) return null;
    const f = function (i) { let v = 0; fl.forEach(function (c, t) { v += c / Math.pow(1 + i, t); }); return v; };
    let lo = -0.99, hi = 10; if (f(lo) * f(hi) > 0) return [cavErro('Não achei a TIR (fluxo sem mudança de sinal clara).')];
    for (let k = 0; k < 300; k++) { const md = (lo + hi) / 2; if (f(lo) * f(md) <= 0) hi = md; else lo = md; }
    const tir = (lo + hi) / 2; return [cavItem('TIR', 'taxa que zera o VPL', tir, cavF(tir * 100, 3) + '% por período')];
  }
  if (/\b(?:tabela\s+)?price\b|\bsac\b|financiamento/.test(n) && /parcelas?|meses|prazo/.test(n)) {
    const pv = cavAcha(n, /(?:price|sac|financiamento|financiar|emprestimo)\s*(?:de\s*)?(?:r\$\s*)?(\d[\d.]*(?:,\d+)?)/); const nn = cavAcha(n, /(?:em|por)?\s*(\d+)\s*(?:parcelas|meses|prestacoes)/); const tx = cavTaxa(n.replace(/(\d+)\s*(?:parcelas|meses)/, ' '));
    if (pv == null || nn == null || tx == null) return null;
    const sac = /\bsac\b/.test(n); let saldo = pv, tj = 0, tp = 0; const am = pv / nn;
    const pmt = tx === 0 ? pv / nn : pv * tx / (1 - Math.pow(1 + tx, -nn)); const linhas = [];
    for (let k = 1; k <= nn; k++) { const j = saldo * tx, a = sac ? am : pmt - j, pc = j + a; saldo -= a; tj += j; tp += pc; if (k <= 3 || k === nn) linhas.push('#' + k + ': parcela ' + cavF(pc, 2) + ' (juros ' + cavF(j, 2) + ', amortização ' + cavF(a, 2) + ', saldo ' + cavF(Math.max(0, saldo), 2) + ')'); }
    return [cavItem(sac ? 'SAC: primeira parcela' : 'Price: parcela fixa', sac ? 'amortização constante + juros sobre o saldo' : 'PV × i ÷ (1 − (1 + i)^−n)', sac ? am + pv * tx : pmt, sac ? cavF(am + pv * tx, 2) + ' (última ' + cavF(am * (1 + tx), 2) + ')' : cavF(pmt, 2)),
      cavItem('total pago e juros', '', tp, 'total ' + cavF(tp, 2) + '; juros ' + cavF(tj, 2) + ' (' + cavF(tj / pv * 100, 1) + '% do valor financiado)'), cavItem('evolução', '', null, linhas.join(' | '))];
  }
  m = /(?:cagr|taxa\s+de\s+crescimento\s+composta?)[^\d]*(\d[\d.,]*)\s*(?:para|a|->)\s*(\d[\d.,]*)[^\d]*(\d+)\s*(?:anos?|periodos?|meses)/.exec(n);
  if (m) { const a = cavNum(m[1]), b = cavNum(m[2]), t = Number(m[3]); if (a <= 0 || b <= 0 || t <= 0) return null; const c = Math.pow(b / a, 1 / t) - 1; return [cavItem('CAGR (crescimento composto por período)', '(final ÷ inicial)^(1 ÷ ' + t + ') − 1', c, cavF(c * 100, 3) + '% por período; crescimento total ' + cavF((b / a - 1) * 100, 2) + '%')]; }
  return null;
}

// ------------------------------------------------------------------ vetores
function cavVetores(n) {
  const vs = []; const re = /\(\s*(-?\d+(?:[.,]\d+)?(?:\s*[,;]\s*-?\d+(?:[.,]\d+)?)+)\s*\)/g; let m;
  while ((m = re.exec(n))) vs.push(m[1].split(/[,;]/).map(function (x) { return cavNum(x.trim()); }));
  if (!vs.length || !/vetor|produto\s+(?:escalar|vetorial|interno)|norma|angulo|modulo/.test(n + ' vetor')) return null;
  if (!/vetor|produto|norma|angulo|modulo/.test(n)) return null;
  const nrm = function (v) { return Math.sqrt(v.reduce(function (s, x) { return s + x * x; }, 0)); };
  if (vs.length === 1 && /norma|modulo|comprimento/.test(n)) return [cavItem('norma (módulo) do vetor', '√(Σ xᵢ²)', nrm(vs[0]), cavF(nrm(vs[0])))];
  if (vs.length < 2 || vs[0].length !== vs[1].length) return null;
  const a = vs[0], b = vs[1], dot = a.reduce(function (s, x, i) { return s + x * b[i]; }, 0);
  if (/vetorial|cruzado/.test(n) || /\bx\b/.test(n.replace(/\(.*?\)/g, '')) && /produto/.test(n)) {
    if (a.length !== 3) return [cavErro('O produto vetorial pede vetores de 3 coordenadas.')];
    const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; return [cavItem('produto vetorial', 'a × b', nrm(c), '(' + c.map(function (x) { return cavF(x); }).join('; ') + '), norma ' + cavF(nrm(c)))];
  }
  if (/angulo/.test(n)) { const cs = dot / (nrm(a) * nrm(b)); if (!isFinite(cs)) return null; const ang = Math.acos(Math.max(-1, Math.min(1, cs))) * 180 / Math.PI; return [cavItem('ângulo entre os vetores', 'arccos(a·b ÷ (|a|·|b|))', ang, cavF(ang, 3) + '° (cos = ' + cavF(cs, 4) + ')')]; }
  if (/escalar|interno|\./.test(n) || /produto/.test(n)) return [cavItem('produto escalar', 'Σ aᵢ·bᵢ', dot, cavF(dot) + (dot === 0 ? ' (vetores ortogonais)' : ''))];
  return null;
}

const CAV_REGRAS = [cavPCritico, cavNormal, cavDiscretas, cavTamanhoAmostra, cavDescritivas, cavCorrelacao, cavRegressao, cavTesteT, cavAnova, cavQui, cavProporcoes, cavIC, cavEpidemio, cavPsicometria, cavSeries, cavFinanceiro, cavVetores];

// Entrada: texto livre em português. Devolve null se nenhuma regra reconhece.
export function resolverAvancado(texto) {
  const n = cavSemAcentos(String(texto == null ? '' : texto).slice(0, 700)).toLowerCase().replace(/r\$\s*/g, ' ').replace(/[−–]/g, '-').replace(/\s+/g, ' ').replace(/[?!]+\s*$/, '').replace(/^\s*(?:paulus[,:]?\s*)?(?:por favor[,:]?\s*)?(?:calcule|calcula|calcular|quanto\s+(?:e|da|fica)|qual\s+(?:e\s+)?(?:o|a)|faca|faz|me\s+(?:diga|de))\s+/, '').trim();
  if (!n || !/\d/.test(n)) return null;
  for (let i = 0; i < CAV_REGRAS.length; i++) {
    let r = null;
    try { r = CAV_REGRAS[i](n); } catch (e) { r = null; }
    if (r && r.length) {
      const palavras = n.replace(/[^a-z]+/g, ' ').split(' ').filter(Boolean).length;
      const contexto = /\b(?:posso|devo|pode|podem|tenho|temos|direito|elegivel|incluir|como\s+(?:faco|fazer|funciona|interpretar)|porque|por que|explique|explica|o que|bpc|cras|creas|loas|suas|beneficio|cadunico|relatorio|oficio|paf|caso|paciente|usuario|atendido|atendida)\b/.test(n);
      return { itens: r, soConta: palavras <= 40 && !contexto, sensivel: false, origem: 'especial' };
    }
  }
  return null;
}

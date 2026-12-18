// Análise fatorial confirmatória (AFC, máxima verossimilhança) e distância de Hellinger, no aparelho (sem IA, sem rede).
// Ideia e roteiro de saída inspirados no PySintetic (SIMPAC-2026-175, MIT): qui-quadrado, CFI, TLI, RMSEA, SRMR, alfa e ômega por fator;
// Hellinger por coluna (real x sintético) para avaliar o quanto duas distribuições se parecem.
// Aqui o ajuste é próprio (BFGS com gradiente analítico) e foi conferido contra o semopy (ML) e o scipy (distribuição qui-quadrado não central).
// Convenção do semopy (que o PySintetic usa): χ² = N·F_ML e RMSEA com (N−1) no denominador; SRMR sobre as correlações fora da diagonal.
// Todos os nomes começam com "afc" ou "hel" porque o navegador junta os módulos num arquivo só.
import { psiNorm, psiMencoes, psiNumericasUteis, psiSoma, psiF, psiSemZero, psiP, psiTabela, psiChiSf, psiGamQ, psiLgamma, psiMatrizCorr, psiCompletas, psiAlfaDe, psiPoucas, psiPAF, psiVarimax } from './psicometria.mjs';

const AFCCAB = 'Calculado neste aparelho, sem IA e sem rede: não gastou cota e a base não saiu daqui.';
const AFCCONCEITO = /\b(o que (e|significa|sao)|para que serve|explique|explica|como (se )?interpret\w*|qual (e )?a diferenca|quando (usar|uso)|defina|conceito)\b/;
const AFCMAXITENS = 40;

// ------------------------------------------------------------------ álgebra pequena
function afcChol(A) {                                                                                      // Cholesky; devolve L ou null se não for positiva definida
  const n = A.length, L = []; for (let i = 0; i < n; i++) L.push(new Array(n).fill(0));
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = A[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
    if (i === j) { if (!(s > 1e-12)) return null; L[i][i] = Math.sqrt(s); } else L[i][j] = s / L[j][j];
  }
  return L;
}
function afcInvLog(A) {                                                                                    // { inv, logdet } ou null
  const L = afcChol(A); if (!L) return null;
  const n = A.length; let logdet = 0; for (let i = 0; i < n; i++) logdet += 2 * Math.log(L[i][i]);
  const inv = []; for (let i = 0; i < n; i++) inv.push(new Array(n).fill(0));
  for (let c = 0; c < n; c++) {                                                                            // resolve L y = e_c e depois L' x = y
    const y = new Array(n).fill(0);
    for (let i = 0; i < n; i++) { let s = i === c ? 1 : 0; for (let k = 0; k < i; k++) s -= L[i][k] * y[k]; y[i] = s / L[i][i]; }
    for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < n; k++) s -= L[k][i] * inv[k][c]; inv[i][c] = s / L[i][i]; }
  }
  return { inv: inv, logdet: logdet };
}
function afcMul(A, B) { const n = A.length, m = B[0].length, q = B.length, C = []; for (let i = 0; i < n; i++) { const l = new Array(m).fill(0); for (let k = 0; k < q; k++) { const a = A[i][k]; if (a) for (let j = 0; j < m; j++) l[j] += a * B[k][j]; } C.push(l); } return C; }

// ------------------------------------------------------------------ o modelo: Σ = Λ Φ Λ' + Θ (estrutura simples, variâncias dos fatores = 1)
// x = [λ (p), log θ (p), atanh φ (pares de fatores)]. A matriz ajustada é a de CORRELAÇÃO: a função de ajuste ML é a mesma
// da matriz de covariância quando todas as cargas e variâncias únicas são livres, e as cargas já saem padronizadas.
function afcMontar(x, p, k, fat) {
  const phi = []; for (let a = 0; a < k; a++) { phi.push(new Array(k).fill(0)); phi[a][a] = 1; }
  let q = 2 * p; for (let a = 0; a < k - 1; a++) for (let b = a + 1; b < k; b++) { const f = Math.tanh(x[q++]); phi[a][b] = f; phi[b][a] = f; }
  const S = []; for (let i = 0; i < p; i++) { const l = new Array(p).fill(0); for (let j = 0; j < p; j++) l[j] = x[i] * x[j] * phi[fat[i]][fat[j]]; l[i] += Math.exp(x[p + i]); S.push(l); }
  return { sigma: S, phi: phi };
}

// Função de ajuste F = log|Σ| + tr(Σ⁻¹R) − log|R| − p e seu gradiente analítico. Com G = Σ⁻¹ − Σ⁻¹RΣ⁻¹:
//   ∂F/∂λi = 2 Σj Gij λj Φ(fi,fj);  ∂F/∂log θi = Gii θi;  ∂F/∂atanh φab = 2 (Σ i∈a, j∈b Gij λi λj) (1 − φab²)
function afcFG(x, c) {
  const p = c.p, k = c.k, fat = c.fat, m = afcMontar(x, p, k, fat), il = afcInvLog(m.sigma);
  if (!il) return { f: Infinity, g: null };
  const Si = il.inv, SiR = afcMul(Si, c.R); let tr = 0; for (let i = 0; i < p; i++) tr += SiR[i][i];
  const f = il.logdet + tr - c.logdetR - p;
  if (!isFinite(f)) return { f: Infinity, g: null };
  const SiRSi = afcMul(SiR, Si), G = []; for (let i = 0; i < p; i++) { const l = new Array(p); for (let j = 0; j < p; j++) l[j] = Si[i][j] - SiRSi[i][j]; G.push(l); }
  const g = new Array(x.length).fill(0), phi = m.phi;
  for (let i = 0; i < p; i++) { let s = 0; for (let j = 0; j < p; j++) s += G[i][j] * x[j] * phi[fat[i]][fat[j]]; g[i] = 2 * s; g[p + i] = G[i][i] * Math.exp(x[p + i]); }
  let q = 2 * p;
  for (let a = 0; a < k - 1; a++) for (let b = a + 1; b < k; b++) {
    let s = 0; for (let i = 0; i < p; i++) { if (fat[i] !== a) continue; for (let j = 0; j < p; j++) if (fat[j] === b) s += G[i][j] * x[i] * x[j]; }
    g[q++] = 2 * s * (1 - phi[a][b] * phi[a][b]);
  }
  return { f: f, g: g };
}

// BFGS (inversa da hessiana) com busca linear por retrocesso (Armijo). fg(x) -> { f, g }; f = Infinity quando Σ deixa de ser positiva definida.
function afcBFGS(fg, x0, maxIt) {
  const n = x0.length; let x = x0.slice(), r = fg(x);
  if (!isFinite(r.f)) return null;
  let f = r.f, g = r.g, H = [], it = 0; const ident = function () { H = []; for (let i = 0; i < n; i++) { const l = new Array(n).fill(0); l[i] = 1; H.push(l); } };
  ident();
  for (; it < maxIt; it++) {
    let gmax = 0; for (let i = 0; i < n; i++) gmax = Math.max(gmax, Math.abs(g[i]));
    if (gmax < 1e-9) break;
    let d = new Array(n).fill(0), gd = 0;
    for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < n; j++) s -= H[i][j] * g[j]; d[i] = s; gd += s * g[i]; }
    if (!(gd < 0)) { ident(); d = g.map(function (v) { return -v; }); gd = -psiSoma(g.map(function (v) { return v * v; })); }
    let dmax = 0; for (let i = 0; i < n; i++) dmax = Math.max(dmax, Math.abs(d[i]));
    let t = dmax > 1 ? 1 / dmax : 1, achou = null;                                                         // passo máximo de 1 em qualquer parâmetro
    for (let b = 0; b < 50; b++) {
      const xn = x.map(function (v, i) { return v + t * d[i]; }), rn = fg(xn);
      if (isFinite(rn.f) && rn.f <= f + 1e-4 * t * gd) { achou = { x: xn, r: rn }; break; }
      t *= 0.5;
    }
    if (!achou) { let eh = true; for (let i = 0; i < n && eh; i++) for (let j = 0; j < n; j++) if (H[i][j] !== (i === j ? 1 : 0)) { eh = false; break; } if (eh) break; ident(); continue; }
    const s = achou.x.map(function (v, i) { return v - x[i]; }), y = achou.r.g.map(function (v, i) { return v - g[i]; });
    let sy = 0; for (let i = 0; i < n; i++) sy += s[i] * y[i];
    const df = f - achou.r.f; x = achou.x; f = achou.r.f; g = achou.r.g;
    if (sy > 1e-12) {                                                                                      // H ← (I − ρ s y')H(I − ρ y s') + ρ s s'
      const rho = 1 / sy, Hy = new Array(n).fill(0); let yHy = 0;
      for (let i = 0; i < n; i++) { let q = 0; for (let j = 0; j < n; j++) q += H[i][j] * y[j]; Hy[i] = q; yHy += y[i] * q; }
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) H[i][j] += (1 + rho * yHy) * rho * s[i] * s[j] - rho * (Hy[i] * s[j] + s[i] * Hy[j]);
    }
    if (Math.abs(df) < 1e-15 * (1 + Math.abs(f))) { let gm2 = 0; for (let i = 0; i < n; i++) gm2 = Math.max(gm2, Math.abs(g[i])); if (gm2 < 1e-5) break; }
  }
  let gmax = 0; for (let i = 0; i < n; i++) gmax = Math.max(gmax, Math.abs(g[i]));
  return { x: x, f: f, g: g, gmax: gmax, iter: it, convergiu: gmax < 1e-5 };
}

// ------------------------------------------------------------------ qui-quadrado não central (mistura de Poisson de qui-quadrados centrais)
export function afcNcCdf(x, df, ncp) {
  if (!(x > 0)) return 0;
  if (ncp < 1e-12) return 1 - psiGamQ(df / 2, x / 2);
  const lam = ncp / 2, jmax = Math.ceil(lam + 14 * Math.sqrt(lam) + 60); let s = 0;
  for (let j = 0; j <= jmax; j++) {
    const lw = -lam + j * Math.log(lam) - psiLgamma(j + 1); if (lw < -60 && j > lam) break;
    s += Math.exp(lw) * (1 - psiGamQ(df / 2 + j, x / 2));
  }
  return Math.min(1, Math.max(0, s));
}
function afcNcpPara(chi, df, alvo) {                                                                       // ncp tal que P(χ²'(df, ncp) ≤ chi) = alvo (a cdf cai quando o ncp sobe); 0 se nem com ncp = 0 chega
  if (afcNcCdf(chi, df, 0) < alvo) return 0;
  let lo = 0, hi = Math.max(chi, 10); while (afcNcCdf(chi, df, hi) > alvo && hi < 1e7) hi *= 2;
  for (let i = 0; i < 100; i++) { const mid = (lo + hi) / 2; if (afcNcCdf(chi, df, mid) > alvo) lo = mid; else hi = mid; if (hi - lo < 1e-9 * (1 + hi)) break; }
  return (lo + hi) / 2;
}

// ------------------------------------------------------------------ ajuste
function afcInicio(R, p, k, fat, variante) {
  const x = new Array(2 * p + k * (k - 1) / 2).fill(0), grupos = [], sinal = new Array(p).fill(1);
  for (let a = 0; a < k; a++) { const g = []; for (let i = 0; i < p; i++) if (fat[i] === a) g.push(i); grupos.push(g); }
  grupos.forEach(function (g) {
    let ref = g[0], melhor = -1; g.forEach(function (i) { let s = 0; g.forEach(function (j) { if (j !== i) s += Math.abs(R[i][j]); }); if (s > melhor) { melhor = s; ref = i; } });
    g.forEach(function (i) { sinal[i] = (i === ref || R[i][ref] >= 0) ? 1 : -1; });                         // itens invertidos começam com carga negativa
    g.forEach(function (i) {
      let s = 0, c = 0; g.forEach(function (j) { if (j !== i) { s += Math.abs(R[i][j]); c++; } });
      const l = variante ? 0.5 : Math.min(0.9, Math.max(0.3, Math.sqrt(c ? s / c : 0.3)));
      x[i] = sinal[i] * l; x[p + i] = Math.log(Math.max(1 - l * l, 0.1));
    });
  });
  let q = 2 * p;
  for (let a = 0; a < k - 1; a++) for (let b = a + 1; b < k; b++) {
    let s = 0, c = 0; grupos[a].forEach(function (i) { grupos[b].forEach(function (j) { s += sinal[i] * sinal[j] * R[i][j]; c++; }); });
    x[q++] = variante ? 0 : Math.atanh(Math.max(-0.8, Math.min(0.8, c ? s / c : 0)));
  }
  return x;
}

// D: colunas (p arrays de n valores, só casos completos); fat[i]: fator do item i (0..k-1). Devolve todas as estatísticas, ou { erro }.
export function afcAjuste(D, fat, k) {
  const p = D.length, n = D[0].length, R = psiMatrizCorr(D), il = afcInvLog(R);
  if (!il) return { erro: 'A matriz de correlações é singular (itens repetidos ou combinações exatas de outros): retire o item redundante.' };
  const q = 2 * p + k * (k - 1) / 2, momentos = p * (p + 1) / 2, gl = momentos - q;
  const ctx = { p: p, k: k, fat: fat, R: R, logdetR: il.logdet }, fg = function (x) { return afcFG(x, ctx); };
  let r = afcBFGS(fg, afcInicio(R, p, k, fat, 0), 800);
  if (!r || !r.convergiu) { const r2 = afcBFGS(fg, afcInicio(R, p, k, fat, 1), 800); if (r2 && (!r || r2.f < r.f || r2.convergiu)) r = r2; }
  if (!r) return { erro: 'Não consegui ajustar o modelo (valores iniciais inviáveis). Confira os itens de cada fator.' };
  const x = r.x.slice(), m = afcMontar(x, p, k, fat);
  const lam = x.slice(0, p), theta = x.slice(p, 2 * p).map(Math.exp);
  for (let a = 0; a < k; a++) {                                                                            // sinal: soma das cargas do fator positiva (Σ não muda)
    let s = 0; for (let i = 0; i < p; i++) if (fat[i] === a) s += lam[i];
    if (s < 0) { for (let i = 0; i < p; i++) if (fat[i] === a) lam[i] = -lam[i]; for (let b = 0; b < k; b++) if (b !== a) { m.phi[a][b] = -m.phi[a][b]; m.phi[b][a] = m.phi[a][b]; } }
  }
  const diag = []; for (let i = 0; i < p; i++) diag.push(m.sigma[i][i]);
  const ls = lam.map(function (l, i) { return l / Math.sqrt(diag[i]); }), ts = theta.map(function (t, i) { return t / diag[i]; });
  const Ri = m.sigma.map(function (row, i) { return row.map(function (v, j) { return v / Math.sqrt(diag[i] * diag[j]); }); });
  let ss = 0, cnt = 0, maior = [];
  for (let i = 0; i < p - 1; i++) for (let j = i + 1; j < p; j++) { const d = R[i][j] - Ri[i][j]; ss += d * d; cnt++; maior.push({ i: i, j: j, d: d }); }
  maior.sort(function (a, b) { return Math.abs(b.d) - Math.abs(a.d); });
  const F = Math.max(r.f, 0), chi = n * F, f0 = -il.logdet, chi0 = n * f0, gl0 = p * (p - 1) / 2;
  const res = {
    n: n, p: p, k: k, q: q, gl: gl, F: F, chi2: chi, convergiu: r.convergiu, iter: r.iter,
    cargas: ls, erros: ts, lambdaBruto: lam, theta: theta, phi: m.phi, sigma: m.sigma, residuos: maior,
    srmr: cnt ? Math.sqrt(ss / cnt) : NaN, chi2Base: chi0, glBase: gl0,
    heywood: ts.map(function (t, i) { return { i: i, t: t }; }).filter(function (o) { return o.t < 0.005; }).map(function (o) { return o.i; })
  };
  if (gl > 0) {
    res.p = psiChiSf(chi, gl); res.pChi = res.p; res.p = p;
    res.cfi = 1 - Math.max(chi - gl, 0) / Math.max(chi - gl, chi0 - gl0, 0);
    res.tli = ((chi0 / gl0) - (chi / gl)) / ((chi0 / gl0) - 1);
    const den = gl * (n - 1);
    res.rmsea = Math.sqrt(Math.max(chi - gl, 0) / den);
    res.rmseaLo = Math.sqrt(afcNcpPara(chi, gl, 0.95) / den);
    res.rmseaHi = Math.sqrt(afcNcpPara(chi, gl, 0.05) / den);
    res.pClose = 1 - afcNcCdf(chi, gl, 0.05 * 0.05 * den);
  }
  return res;
}

// ------------------------------------------------------------------ leitura do modelo no texto
// "f1 = q1 + q2 + q3; f2 = q4 a q6" (também "=~" ou ":"), um fator por trecho separado por ; | ou quebra de linha.
function afcNomeFator(esq) {
  const w = esq.replace(/[^a-z0-9_ ]/g, ' ').trim().split(/\s+/).filter(Boolean); if (!w.length) return '';
  const u = w[w.length - 1], a = w[w.length - 2];
  return (a && /^(fator|dimensao|escala|subescala|construto)$/.test(a)) ? a + ' ' + u : u;
}
function afcLerModelo(n2, tabela) {
  const fatores = [];
  const trechos = n2.split(/[;|\n]+/);
  for (let t = 0; t < trechos.length; t++) {
    const seg = trechos[t], mm = /(=~|=|:)/.exec(seg); if (!mm) continue;
    const nome = afcNomeFator(seg.slice(0, mm.index)), dir = seg.slice(mm.index + mm[0].length);
    const cols = psiMencoes(dir, tabela).map(function (m) { return m.c; });
    if (!cols.length) continue;
    fatores.push({ nome: (nome || 'f' + (fatores.length + 1)).replace(/^./, function (c) { return c.toUpperCase(); }), cols: cols });
  }
  if (!fatores.length) return null;
  for (const f of fatores) {
    const naoNum = f.cols.filter(function (c) { return c.tipo !== 'num'; });
    if (naoNum.length) return { erro: 'No fator ' + f.nome + ' há coluna que não é numérica (' + naoNum.map(function (c) { return c.nome; }).join(', ') + '). A AFC precisa de itens numéricos.' };
    if (f.cols.length < 2) return { erro: 'O fator ' + f.nome + ' tem só 1 item (' + f.cols[0].nome + '). Cada fator precisa de pelo menos 2 itens (o ideal são 3 ou mais).' };
  }
  const dono = {};
  for (const f of fatores) for (const c of f.cols) { if (dono[c.nome]) return { erro: 'O item ' + c.nome + ' aparece nos fatores ' + dono[c.nome] + ' e ' + f.nome + '. Aqui cada item carrega em um só fator (estrutura simples, sem cargas cruzadas).' }; dono[c.nome] = f.nome; }
  return { fatores: fatores };
}
function afcAtribuirPorAFE(cols, nf) {                                                                     // atribui cada item ao fator de maior carga (eixos principais + varimax); sempre exploratório
  const comp = psiCompletas(cols), R = psiMatrizCorr(comp.dados);
  const f = psiPAF(R, nf), rot = nf > 1 ? psiVarimax(f.cargas).cargas : f.cargas, grupos = [];
  for (let a = 0; a < nf; a++) grupos.push([]);
  cols.forEach(function (c, i) { let mx = 0; for (let a = 1; a < nf; a++) if (Math.abs(rot[i][a]) > Math.abs(rot[i][mx])) mx = a; grupos[mx].push(c); });
  return grupos.filter(function (g) { return g.length; }).map(function (g, i) { return { nome: 'F' + (i + 1), cols: g }; });
}

// ------------------------------------------------------------------ texto
function afcNivel(v, bom, ok, menorMelhor) {
  if (v == null || !isFinite(v)) return '–';
  if (menorMelhor) return v <= bom ? 'bom' : v <= ok ? 'aceitável' : 'inadequado';
  return v >= bom ? 'bom' : v >= ok ? 'aceitável' : 'inadequado';
}
function afcCap(s) { return s.replace(/^./, function (c) { return c.toUpperCase(); }); }

// fatores: [{ nome, cols: [coluna da tabela] }]. Devolve { texto, res } (res = estatísticas) ou { texto } com a explicação do problema.
export function afcRelatorio(fatores, opc) {
  opc = opc || {};
  const cols = [], fat = []; fatores.forEach(function (f, a) { f.cols.forEach(function (c) { cols.push(c); fat.push(a); }); });
  const p = cols.length, k = fatores.length;
  if (p > AFCMAXITENS) return { texto: 'São ' + p + ' itens: o limite aqui é ' + AFCMAXITENS + ' para a AFC. Cite menos itens ou divida a escala.' };
  if (k < 1 || p < 3) return { texto: 'A AFC precisa de pelo menos 3 itens (e cada fator de 2 ou mais).' };
  const comp = psiCompletas(cols), D = comp.dados, n = comp.idx.length;
  if (n < p + 5) return { texto: 'Tenho ' + n + ' casos completos para ' + p + ' itens: é pouco para a AFC (o mínimo usual é 5 a 10 casos por item, e não menos de 100). Confira se há muitos valores ausentes.' };
  const constante = cols.filter(function (c, i) { return Math.min.apply(null, D[i]) === Math.max.apply(null, D[i]); });
  if (constante.length) return { texto: 'O item ' + constante.map(function (c) { return c.nome; }).join(', ') + ' não varia nos casos completos (valor constante): retire-o e peça de novo.' };
  const q = 2 * p + k * (k - 1) / 2, gl = p * (p + 1) / 2 - q;
  if (gl < 0) return { texto: 'O modelo não é identificado: tem ' + q + ' parâmetros livres para ' + (p * (p + 1) / 2) + ' informações (gl = ' + gl + '). Coloque mais itens por fator (o ideal são 3 ou mais) ou reduza o número de fatores.' };
  const res = afcAjuste(D, fat, k); if (res.erro) return { texto: res.erro };
  const fmt = function (v, d) { return psiSemZero(v, d == null ? 3 : d); };
  let t = '### Análise fatorial confirmatória (máxima verossimilhança)\n\n';
  t += 'Modelo: ' + fatores.map(function (f) { return '**' + f.nome + '** = ' + f.cols.map(function (c) { return c.nome; }).join(' + '); }).join('; ') + '. Casos completos: ' + n + (n < cols[0].valores.length ? ' de ' + cols[0].valores.length + ' (exclusão listwise)' : '') + '; ' + p + ' itens, ' + k + ' fator(es), ' + q + ' parâmetros livres, gl = ' + gl + '. Cada item carrega em um só fator; variâncias dos fatores fixadas em 1.\n\n';
  if (!res.convergiu) t += '**Atenção:** o ajuste não convergiu por completo (gradiente máximo ' + res.gmax + '); trate os números com cuidado.\n\n';
  if (gl === 0) {
    t += 'O modelo é **saturado** (gl = 0): reproduz exatamente as correlações observadas, então qui-quadrado, CFI, TLI, RMSEA e SRMR não se aplicam (não há como o modelo "errar"). Abaixo estão as cargas e a confiabilidade; para testar o ajuste, o modelo precisa de mais itens ou de mais de um fator.\n\n';
  } else {
    const cs = res.chi2 / gl, mq = psiSoma(res.cargas.map(function (c) { return c * c; }));
    void mq;
    t += '**Ajuste global**\n\n' + psiTabela(['Índice', 'Valor', 'Referência', 'Leitura'], [
      ['χ² (gl = ' + gl + ')', psiF(res.chi2, 2) + ', p ' + psiP(res.pChi), 'p > ,05', res.pChi > 0.05 ? 'não rejeita o modelo' : 'rejeita o modelo (sensível ao n)'],
      ['χ²/gl', psiF(cs, 2), '≤ 3', cs <= 3 ? 'bom' : cs <= 5 ? 'aceitável' : 'inadequado'],
      ['CFI', fmt(res.cfi), '≥ ,95 (≥ ,90 aceitável)', afcNivel(res.cfi, 0.95, 0.90, false)],
      ['TLI', fmt(res.tli), '≥ ,95 (≥ ,90 aceitável)', afcNivel(res.tli, 0.95, 0.90, false)],
      ['RMSEA [IC 90%]', fmt(res.rmsea) + ' [' + fmt(res.rmseaLo) + '; ' + fmt(res.rmseaHi) + ']', '≤ ,06 (≤ ,08 aceitável)', afcNivel(res.rmsea, 0.06, 0.08, true)],
      ['p do ajuste próximo (RMSEA ≤ ,05)', psiSemZero(res.pClose, 3), '> ,05', res.pClose > 0.05 ? 'ajuste próximo' : 'ajuste próximo rejeitado'],
      ['SRMR', fmt(res.srmr), '≤ ,08', afcNivel(res.srmr, 0.08, 0.10, true)]
    ]);
    t += '\n\nModelo nulo (itens sem correlação): χ²(' + res.glBase + ') = ' + psiF(res.chi2Base, 2) + '.';
  }
  t += '\n\n**Cargas fatoriais padronizadas**\n\n' + psiTabela(['Fator', 'Item', 'Carga (λ)', 'Variância única (θ)', 'R²'], cols.map(function (c, i) {
    return [fatores[fat[i]].nome, c.nome, fmt(res.cargas[i]), fmt(res.erros[i]), fmt(res.cargas[i] * res.cargas[i])];
  }));
  if (k > 1) {
    const linhas = []; for (let a = 0; a < k - 1; a++) for (let b = a + 1; b < k; b++) linhas.push([fatores[a].nome + ' × ' + fatores[b].nome, fmt(res.phi[a][b])]);
    t += '\n\n**Correlações entre os fatores**\n\n' + psiTabela(['Par', 'r'], linhas);
  }
  const confs = fatores.map(function (f, a) {
    const idx = []; fat.forEach(function (ff, i) { if (ff === a) idx.push(i); });
    const alfa = psiAlfaDe(idx.map(function (i) { return D[i]; })).alfa;
    let sl = 0, sr = 0; idx.forEach(function (i) { sl += res.cargas[i]; sr += res.erros[i]; });
    const mistos = idx.some(function (i) { return res.cargas[i] < 0; });
    return { nome: f.nome, itens: idx.length, alfa: alfa, omega: sl * sl / (sl * sl + sr), mistos: mistos };
  });
  t += '\n\n**Confiabilidade por fator** (ômega calculado das cargas da própria AFC)\n\n' + psiTabela(['Fator', 'Itens', 'Alfa de Cronbach (α)', 'Ômega total (ω)'], confs.map(function (c) { return [c.nome, String(c.itens), fmt(c.alfa), fmt(c.omega)]; }));
  const avisos = [];
  if (res.heywood.length) avisos.push('Caso de Heywood (variância única quase zero, carga ≈ 1) em ' + res.heywood.map(function (i) { return cols[i].nome; }).join(', ') + ': o modelo está no limite do admissível; costuma indicar item redundante, fator com poucos itens ou amostra pequena.');
  const neg = confs.filter(function (c) { return c.mistos; });
  if (neg.length) avisos.push('Há carga negativa em ' + neg.map(function (c) { return c.nome; }).join(', ') + ': item de sentido invertido ainda sem recodificação. Alfa e ômega só fazem sentido com os itens no mesmo sentido; recodifique (soma do mínimo e do máximo menos o valor) e rode de novo.');
  const fracas = []; cols.forEach(function (c, i) { if (Math.abs(res.cargas[i]) < 0.4) fracas.push(c.nome + ' (' + fmt(res.cargas[i], 2) + ')'); });
  if (fracas.length) avisos.push('Cargas abaixo de ,40 em ' + fracas.join(', ') + ': esses itens medem pouco do fator.');
  if (fatores.some(function (f) { return f.cols.length === 2; })) avisos.push('Fator com apenas 2 itens: a identificação depende das correlações com os outros fatores e as cargas ficam instáveis. O ideal são 3 itens ou mais por fator.');
  if (gl > 0) {
    const grandes = res.residuos.filter(function (o) { return Math.abs(o.d) >= 0.1; }).slice(0, 3);
    if (grandes.length) avisos.push('Maiores resíduos de correlação (observada − implícita): ' + grandes.map(function (o) { return cols[o.i].nome + ' × ' + cols[o.j].nome + ' (' + (o.d >= 0 ? '+' : '−') + fmt(Math.abs(o.d), 2) + ')'; }).join('; ') + '. Resíduo grande e positivo entre dois itens do mesmo fator sugere conteúdo parecido (erros correlacionados); entre fatores diferentes, sugere carga cruzada.');
  }
  if (n < 100) avisos.push('Amostra pequena (n = ' + n + '): os índices de ajuste ficam instáveis abaixo de 100 casos; confirme em uma amostra maior.');
  if (opc.exploratorio) avisos.push('Atribuição **exploratória**: a estrutura saiu dos próprios dados (eixos principais + varimax), então o ajuste tende a sair otimista. Uma AFC de verdade testa uma estrutura definida antes (teoria ou outro estudo): escreva-a assim, "f1 = q1 + q2 + q3; f2 = q4 + q5 + q6".');
  if (gl > 0) {
    const bons = [afcNivel(res.cfi, 0.95, 0.90, false), afcNivel(res.tli, 0.95, 0.90, false), afcNivel(res.rmsea, 0.06, 0.08, true), afcNivel(res.srmr, 0.08, 0.10, true)];
    const nBom = bons.filter(function (b) { return b === 'bom'; }).length, nRuim = bons.filter(function (b) { return b === 'inadequado'; }).length;
    t += '\n\n**Leitura.** ' + (nRuim === 0 && nBom >= 3 ? 'A estrutura proposta se ajusta bem aos dados (' + nBom + ' de 4 índices no patamar "bom").' : nRuim >= 2 ? 'O ajuste é **inadequado** (' + nRuim + ' de 4 índices fora do aceitável): a estrutura proposta não descreve bem as correlações entre os itens.' : 'O ajuste é intermediário: ' + nBom + ' índice(s) "bom" e ' + nRuim + ' "inadequado"; avalie os resíduos antes de aceitar ou rejeitar o modelo.') + ' Os pontos de corte são os de Hu e Bentler (1999), referências práticas, não regras rígidas; o χ² quase sempre rejeita com n grande.';
  }
  if (avisos.length) t += '\n\n' + avisos.map(function (a) { return '- ' + a; }).join('\n');
  t += '\n\nMétodo: máxima verossimilhança sobre correlações de Pearson, com os itens tratados como contínuos e normais. Para itens ordinais (Likert curto), o estimador DWLS/WLSMV com correlações policóricas costuma ser mais adequado.';
  return { texto: t, res: res };
}

// ------------------------------------------------------------------ distância de Hellinger
export function helDistancia(p, q) {                                                                       // p, q: contagens (ou proporções) nas mesmas categorias
  const sp = psiSoma(p), sq = psiSoma(q); if (!(sp > 0) || !(sq > 0)) return NaN;
  let s = 0; for (let i = 0; i < p.length; i++) { const d = Math.sqrt(p[i] / sp) - Math.sqrt(q[i] / sq); s += d * d; }
  return Math.sqrt(0.5 * s);
}
function helValidos(c) { return c.valores.filter(function (v) { return v != null && !(typeof v === 'number' && !isFinite(v)); }); }
// Alinha as listas de valores nas mesmas categorias. Número com mais de 15 valores distintos vira faixas de mesma largura sobre o intervalo conjunto.
export function helContagens(listas) {
  const todos = []; listas.forEach(function (l) { l.forEach(function (v) { todos.push(v); }); });
  if (!todos.length) return { rotulos: [], contagens: listas.map(function () { return []; }), faixas: false };
  const numerico = todos.every(function (v) { return typeof v === 'number'; }), vistos = {}; todos.forEach(function (v) { vistos[v] = 1; });
  const nUnicos = Object.keys(vistos).length;
  if (numerico && nUnicos > 15) {
    let mn = Infinity, mx = -Infinity; todos.forEach(function (v) { if (v < mn) mn = v; if (v > mx) mx = v; });
    const nb = Math.min(20, Math.max(5, Math.ceil(Math.log2(todos.length) + 1))), larg = (mx - mn) / nb || 1;
    const rot = []; for (let b = 0; b < nb; b++) rot.push('[' + psiF(mn + b * larg, 2) + '; ' + psiF(mn + (b + 1) * larg, 2) + (b === nb - 1 ? ']' : ')'));
    return { rotulos: rot, faixas: true, contagens: listas.map(function (l) { const c = new Array(nb).fill(0); l.forEach(function (v) { c[Math.min(nb - 1, Math.floor((v - mn) / larg))]++; }); return c; }) };
  }
  const chaves = Object.keys(vistos); chaves.sort(function (a, b) { const x = parseFloat(a), y = parseFloat(b); return numerico ? x - y : String(a).localeCompare(String(b), 'pt-BR'); });
  return { rotulos: chaves, faixas: false, contagens: listas.map(function (l) { const c = {}; l.forEach(function (v) { c[v] = (c[v] || 0) + 1; }); return chaves.map(function (k) { return c[k] || 0; }); }) };
}
export function helNivel(h) { return h < 0.1 ? 'muito parecidas' : h < 0.2 ? 'parecidas' : h < 0.4 ? 'diferença moderada' : 'diferença grande'; }
const HELNOTA = '\n\nH = √(½ Σ(√pᵢ − √qᵢ)²), calculado sobre as proporções em cada categoria: vai de 0 (distribuições idênticas) a 1 (nenhuma categoria em comum). Referência prática, não é teste de hipótese: < ,10 muito parecidas; ,10 a ,20 parecidas; ,20 a ,40 diferença moderada; > ,40 diferença grande. Com amostras pequenas o H tem viés para cima (até duas amostras da mesma população dão H > 0), e em variáveis contínuas ele depende da divisão em faixas.';
function helDistribuicaoTabela(rot, cA, cB, nA, nB) {
  const sA = psiSoma(cA), sB = psiSoma(cB), linhas = rot.map(function (r, i) { return [r, psiF(cA[i] / sA * 100, 1) + '%', psiF(cB[i] / sB * 100, 1) + '%']; });
  const lim = linhas.length > 12 ? linhas.slice(0, 12) : linhas;
  return psiTabela(['Categoria', nA, nB], lim) + (linhas.length > 12 ? '\n\n(Mostrei as 12 primeiras de ' + linhas.length + ' categorias.)' : '');
}

export function helEntreColunas(cols) {                                                                    // 2 colunas: um valor; 3 ou mais: matriz de pares
  const listas = cols.map(helValidos), cont = helContagens(listas);
  if (listas.some(function (l) { return !l.length; })) return 'Uma das colunas não tem valores válidos.';
  const k = cols.length;
  if (k === 2) {
    const h = helDistancia(cont.contagens[0], cont.contagens[1]);
    let t = '### Distância de Hellinger entre ' + cols[0].nome + ' e ' + cols[1].nome + '\n\n**H = ' + psiSemZero(h, 3) + '** (' + helNivel(h) + '). Casos válidos: ' + listas[0].length + ' em ' + cols[0].nome + ' e ' + listas[1].length + ' em ' + cols[1].nome + '; ' + cont.rotulos.length + ' ' + (cont.faixas ? 'faixas de valores' : 'categorias') + '.\n\n';
    t += helDistribuicaoTabela(cont.rotulos, cont.contagens[0], cont.contagens[1], cols[0].nome, cols[1].nome);
    return t + HELNOTA;
  }
  const M = []; for (let i = 0; i < k; i++) { M.push([]); for (let j = 0; j < k; j++) M[i].push(i === j ? 0 : helDistancia(cont.contagens[i], cont.contagens[j])); }
  let t = '### Distância de Hellinger entre as colunas\n\n' + psiTabela([''].concat(cols.map(function (c) { return c.nome; })), M.map(function (l, i) { return [cols[i].nome].concat(l.map(function (v, j) { return i === j ? '–' : psiSemZero(v, 3); })); }));
  return t + '\n\nCategorias alinhadas sobre o conjunto de todas as colunas (' + cont.rotulos.length + (cont.faixas ? ' faixas' : ' valores') + ').' + HELNOTA;
}

// Cada coluna numérica dividida pelos grupos de `g` (a "origem": real × sintético, ou qualquer grupo). 2 grupos: um H por variável; 3 ou mais: média e máximo dos pares.
export function helPorGrupo(vars, g) {
  const nomesG = []; g.valores.forEach(function (v) { if (v != null && nomesG.indexOf(String(v)) < 0) nomesG.push(String(v)); });
  nomesG.sort(function (a, b) { const x = parseFloat(a), y = parseFloat(b); return isFinite(x) && isFinite(y) ? x - y : a.localeCompare(b, 'pt-BR'); });
  if (nomesG.length < 2) return 'A coluna ' + g.nome + ' tem só ' + nomesG.length + ' grupo(s): preciso de pelo menos 2.';
  if (nomesG.length > 6) return 'A coluna ' + g.nome + ' tem ' + nomesG.length + ' valores: parece contínua, não um grupo (o limite é 6).';
  const linhas = [], ordem = [];
  vars.forEach(function (c) {
    const listas = nomesG.map(function (ng) { const l = []; c.valores.forEach(function (v, i) { const gv = g.valores[i]; if (gv != null && String(gv) === ng && v != null && !(typeof v === 'number' && !isFinite(v))) l.push(v); }); return l; });
    if (listas.some(function (l) { return !l.length; })) { linhas.push({ nome: c.nome, h: NaN, ns: listas.map(function (l) { return l.length; }), max: NaN }); return; }
    const cont = helContagens(listas); let soma = 0, mx = 0, np = 0;
    for (let i = 0; i < listas.length - 1; i++) for (let j = i + 1; j < listas.length; j++) { const h = helDistancia(cont.contagens[i], cont.contagens[j]); soma += h; mx = Math.max(mx, h); np++; }
    linhas.push({ nome: c.nome, h: soma / np, max: mx, ns: listas.map(function (l) { return l.length; }), faixas: cont.faixas });
  });
  linhas.sort(function (a, b) { return (isFinite(b.h) ? b.h : -1) - (isFinite(a.h) ? a.h : -1); });
  const validas = linhas.filter(function (l) { return isFinite(l.h); });
  const dois = nomesG.length === 2;
  let t = '### Distância de Hellinger por ' + g.nome + '\n\nGrupos: ' + nomesG.map(function (ng, i) { return ng + ' (n = ' + (linhas[0] ? linhas[0].ns[i] : 0) + ')'; }).join(', ') + (vars.length > 1 ? ' (n da primeira variável da lista)' : '') + '.\n\n';
  t += psiTabela(['Variável', dois ? 'Hellinger' : 'H médio entre pares'].concat(dois ? ['Leitura'] : ['H máximo', 'Leitura']), linhas.map(function (l) {
    return [l.nome, isFinite(l.h) ? psiSemZero(l.h, 3) : '–'].concat(dois ? [isFinite(l.h) ? helNivel(l.h) : 'sem dados em algum grupo'] : [isFinite(l.max) ? psiSemZero(l.max, 3) : '–', isFinite(l.h) ? helNivel(l.h) : 'sem dados em algum grupo']);
  }));
  if (validas.length > 1) t += '\n\nMédia das ' + validas.length + ' variáveis: **' + psiSemZero(validas.reduce(function (s, l) { return s + l.h; }, 0) / validas.length, 3) + '**. A mais diferente entre os grupos: ' + validas[0].nome + ' (' + psiSemZero(validas[0].h, 3) + ').';
  if (vars.length === 1 && dois && validas.length === 1) {
    const listas = nomesG.map(function (ng) { const l = []; vars[0].valores.forEach(function (v, i) { const gv = g.valores[i]; if (gv != null && String(gv) === ng && v != null && !(typeof v === 'number' && !isFinite(v))) l.push(v); }); return l; }), cont = helContagens(listas);
    t += '\n\n' + helDistribuicaoTabela(cont.rotulos, cont.contagens[0], cont.contagens[1], vars[0].nome + ' (' + nomesG[0] + ')', vars[0].nome + ' (' + nomesG[1] + ')');
  }
  if (linhas.some(function (l) { return l.faixas; })) t += '\n\nVariáveis com mais de 15 valores distintos foram divididas em faixas de mesma largura sobre o intervalo conjunto dos grupos.';
  return t + HELNOTA;
}

// Distribuições digitadas, sem base: "hellinger entre 10 20 30 e 12 18 30".
function helDigitado(n) {
  const i = n.indexOf('hellinger'); if (i < 0) return null;
  const resto = n.slice(i + 9).replace(/^\s*(entre|de|das?|dos|das distribuicoes|distribuicoes|contagens|frequencias)\b/g, ' ').replace(/^\s*(entre|de|das?|dos)\b/, ' ');
  const partes = resto.split(/\s+(?:e|vs\.?|versus|x|com|contra)\s+|[;|]/).filter(function (s) { return /\d/.test(s); });
  if (partes.length !== 2) return null;
  const nums = partes.map(function (s) { return (s.match(/\d+(?:[.,]\d+)?/g) || []).map(function (x) { return parseFloat(x.replace(',', '.')); }); });
  if (nums[0].length < 2 || nums[0].length !== nums[1].length) return 'As duas distribuições precisam ter o mesmo número de categorias (você deu ' + nums[0].length + ' e ' + nums[1].length + '), ex.: "hellinger entre 10 20 30 e 12 18 30".';
  if (!(psiSoma(nums[0]) > 0) || !(psiSoma(nums[1]) > 0)) return 'Cada distribuição precisa ter soma maior que zero.';
  const h = helDistancia(nums[0], nums[1]);
  return '### Distância de Hellinger (valores digitados)\n\nA: ' + nums[0].join(', ') + '\nB: ' + nums[1].join(', ') + '\n\n**H = ' + psiSemZero(h, 3) + '** (' + helNivel(h) + '). Os valores foram normalizados para proporções.' + HELNOTA;
}

// ------------------------------------------------------------------ pedido
function afcTipo(n) {
  if (/\bhellinger\b/.test(n)) return 'hellinger';
  if (/\bafc\b|\bcfa\b|fatorial confirmatoria|analise confirmatoria|\bconfirmatoria\b|modelo de (mensuracao|medida)|\brmsea\b|\bcfi\b|\btli\b|\bsrmr\b|indices? de ajuste/.test(n)) return 'afc';
  return null;
}
const AFCGRUPO = /(\bpor|\bsegundo|\bconforme|\bde acordo com|\bagrupad[oa]s? por|\bem funcao d[aeo]s?|\bentre (os )?grupos? (de |do |da )?|\bnos? grupos? (de |do |da )?)\s*(o |a |os |as |d[aeo]s? )?(grupos? )?$/;

export function afcRespostaDoPedido(texto, tabela) {
  const n = psiNorm(texto).replace(/\s+/g, ' '), tipo = afcTipo(n); if (!tipo) return null;
  const n2 = psiNorm(texto).replace(/[ \t]+/g, ' ');
  const R = function (t, analise, extra) { return { texto: t, analise: analise, avisos: [AFCCAB].concat(extra || []).concat(tabela && tabela.avisos ? tabela.avisos : []) }; };
  if (tipo === 'hellinger' && !(tabela && psiMencoes(n, tabela).length)) { const d = helDigitado(n); if (d) return R(d, 'hellinger'); }
  if (!tabela) return null;
  const men = psiMencoes(n, tabela), nums = psiNumericasUteis(tabela), nomesNum = nums.slice(0, 12).map(function (c) { return c.nome; }).join(', ');
  if (tipo === 'hellinger') {
    if (AFCCONCEITO.test(n) && !men.length) return null;
    const gm = men.filter(function (m) { return AFCGRUPO.test(n.slice(Math.max(0, m.pos - 40), m.pos)) && (psiPoucas(m.c) || m.c.tipo === 'cat'); })[0];
    if (gm) {
      let vs = men.filter(function (m) { return m !== gm && m.c.tipo === 'num'; }).map(function (m) { return m.c; }), aviso = [];
      if (!vs.length) { vs = nums.filter(function (c) { return c !== gm.c && c.nUnicos > 1; }); aviso.push('Não citou variáveis: calculei para as ' + Math.min(vs.length, 40) + ' colunas numéricas (exceto ' + gm.c.nome + ').'); }
      if (vs.length > 40) vs = vs.slice(0, 40);
      return R(helPorGrupo(vs, gm.c), 'hellinger', aviso);
    }
    if (men.length >= 2) {
      const cs = men.map(function (m) { return m.c; }); if (cs.length > 12) return R('São colunas demais (' + cs.length + '); cite até 12.', 'hellinger');
      return R(helEntreColunas(cs), 'hellinger');
    }
    return R('Para a distância de Hellinger cite o que comparar: **duas colunas** (ex.: "hellinger entre ' + (nums[0] ? nums[0].nome : 'x') + ' e ' + (nums[1] ? nums[1].nome : 'y') + '"), ou **uma coluna por grupo** (ex.: "hellinger de ' + (nums[0] ? nums[0].nome : 'x') + ' por ' + (tabela.colunas.filter(psiPoucas)[0] ? tabela.colunas.filter(psiPoucas)[0].nome : 'grupo') + '"; sem citar variáveis calculo todas as numéricas, útil para comparar real × sintético numa coluna de origem). Também aceito distribuições digitadas: "hellinger entre 10 20 30 e 12 18 30". Colunas numéricas: ' + nomesNum + '.', 'hellinger');
  }
  // AFC
  const modelo = afcLerModelo(n2, tabela);
  if (AFCCONCEITO.test(n) && !men.length && !modelo) return null;
  if (modelo && modelo.erro) return R(modelo.erro, 'afc');
  let fatores = modelo ? modelo.fatores : null, aviso = [], exploratorio = false;
  if (!fatores) {
    const mf = /(\d+)\s*fatores?|fator(?:es)?\s*[:=]?\s*(\d+)|(um|dois|tres|quatro|cinco|seis)\s+fatores?/.exec(n), ext = { um: 1, dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6 };
    const nf = mf ? (parseInt(mf[1] || mf[2], 10) || ext[mf[3]]) : 1;
    const mc = men.map(function (m) { return m.c; }).filter(function (c) { return c.tipo === 'num'; });
    const itens = mc.length >= 3 ? mc : nums.filter(function (c) { return c.nUnicos >= 4; });
    if (itens.length < 3) return R('Para a AFC preciso de pelo menos 3 itens numéricos. Escreva o modelo assim: "AFC com f1 = ' + (nums[0] ? nums[0].nome : 'q1') + ' + ' + (nums[1] ? nums[1].nome : 'q2') + ' + ' + (nums[2] ? nums[2].nome : 'q3') + '; f2 = ' + (nums[3] ? nums[3].nome : 'q4') + ' + ' + (nums[4] ? nums[4].nome : 'q5') + ' + ' + (nums[5] ? nums[5].nome : 'q6') + '". Colunas numéricas: ' + nomesNum + '.', 'afc');
    if (itens.length > AFCMAXITENS) return R('Há ' + itens.length + ' itens: cite até ' + AFCMAXITENS + ' (ex.: "AFC de q1 a q20").', 'afc');
    if (nf >= 2) {
      if (nf > Math.floor(itens.length / 2)) return R('Com ' + itens.length + ' itens não dá para formar ' + nf + ' fatores com 2 itens ou mais cada.', 'afc');
      fatores = afcAtribuirPorAFE(itens, nf); exploratorio = true;
      if (fatores.length < 2) return R('A atribuição pelos dados colocou todos os itens em um só fator. Escreva a estrutura que quer testar, ex.: "AFC com f1 = q1 + q2 + q3; f2 = q4 + q5 + q6".', 'afc');
      aviso.push('Não escreveu a estrutura: atribuí cada item ao fator de maior carga numa análise exploratória (eixos principais + varimax).');
    } else {
      fatores = [{ nome: 'F1', cols: itens }];
      aviso.push(mc.length >= 3 ? 'Modelo de um fator com os itens citados.' : 'Não citou itens: usei as ' + itens.length + ' colunas numéricas com 4 ou mais valores como itens de um único fator. Para vários fatores, escreva "f1 = q1 + q2 + q3; f2 = q4 + q5 + q6".');
    }
  }
  const r = afcRelatorio(fatores, { exploratorio: exploratorio });
  return R(r.texto, 'afc', aviso);
}

// Pedido de AFC ou de Hellinger sem base anexada: explica como pedir (sem IA).
export function afcSemBase(texto) {
  const n = psiNorm(texto).replace(/\s+/g, ' '), tipo = afcTipo(n); if (!tipo) return null;
  if (AFCCONCEITO.test(n)) return null;
  if (!/\b(meus?|minha|dos|das|nos|nas|esse|este|essa|esta|desses|dessa|a base|a planilha|os dados|o arquivo)\b/.test(n)) return null;
  if (tipo === 'hellinger') return 'Consigo calcular a distância de Hellinger aqui no aparelho, sem IA e sem gastar cota, mas preciso da base. Anexe um arquivo **CSV, TSV ou TXT** (clipe ao lado do campo de texto; se estiver no Excel, use "Salvar como CSV") e peça, por exemplo: "hellinger entre q1 e q2" ou "hellinger por origem" (com uma coluna que diga se a linha é real ou sintética). Se quiser comparar duas distribuições que já tem em contagens, digite: "hellinger entre 10 20 30 e 12 18 30".';
  return 'Consigo fazer a análise fatorial confirmatória (máxima verossimilhança) aqui no aparelho, sem IA e sem gastar cota, mas preciso da base. Anexe um arquivo **CSV, TSV ou TXT** (clipe ao lado do campo de texto; se estiver no Excel, use "Salvar como CSV"), com uma linha de títulos e uma linha por participante, e escreva a estrutura que quer testar, por exemplo: "AFC com f1 = q1 + q2 + q3 + q4; f2 = q5 + q6 + q7" (também vale "q1 a q4"). Devolvo qui-quadrado, CFI, TLI, RMSEA com intervalo, SRMR, cargas padronizadas, correlação entre fatores e alfa e ômega por fator. Não coloque nome, CPF ou telefone: colunas assim são ignoradas.';
}
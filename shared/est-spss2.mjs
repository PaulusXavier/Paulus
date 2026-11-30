// Análises no estilo SPSS, no aparelho (sem IA, sem rede). Lote 2: explorar (valores atípicos), Fisher exato + razão de chances/risco relativo,
// correlação parcial, tau-b de Kendall, regressão hierárquica (blocos, ΔR²), k-médias (cluster), padrão de dados ausentes,
// e poder/tamanho de amostra (sem base). Todos os nomes começam com "s2" porque o navegador junta os módulos num arquivo só.
import { psiNorm, psiMencoes, psiNumericasUteis, psiMedia, psiDp, psiMediana, psiSoma, psiF, psiSemZero, psiP, psiPc, psiTabela, psiTSf2, psiChiSf, psiFSf, psiNormSf, psiNormCdf, psiNormInv, psiInversa, psiLgamma, psiCompletas, psiShapiro, psiNivelR, psiPoucas } from './psicometria.mjs';

const S2CAB = 'Calculado neste aparelho, sem IA e sem rede: não gastou cota e a base não saiu daqui.';
const S2CONCEITO = /\b(o que (e|significa|sao)|para que serve|explique|explica|como (se )?interpret\w*|qual (e )?a diferenca|quando (usar|uso)|defina|conceito)\b/;

// ------------------------------------------------------------------ utilidades
function s2Num(c) { return c.valores.filter(function (v) { return typeof v === 'number' && isFinite(v); }); }
function s2Quantil(s, p) {                                                                                // método "média ponderada" do SPSS: posição (n+1)p
  const n = s.length, pos = (n + 1) * p;
  if (pos <= 1) return s[0]; if (pos >= n) return s[n - 1];
  const i = Math.floor(pos), f = pos - i; return s[i - 1] + f * (s[i] - s[i - 1]);
}
function s2Bin(c) {                                                                                         // { cod[], ref, evento } para coluna com 2 valores; o evento é o maior (ou o último em ordem alfabética)
  const vistos = {}; c.valores.forEach(function (v) { if (v != null && !(typeof v === 'number' && !isFinite(v))) vistos[v] = 1; });
  const nomes = Object.keys(vistos); if (nomes.length !== 2) return null;
  nomes.sort(function (a, b) { const x = parseFloat(a), y = parseFloat(b); return isFinite(x) && isFinite(y) ? x - y : String(a).localeCompare(String(b), 'pt-BR'); });
  return { nomes: nomes, ref: nomes[0], evento: nomes[1], cod: c.valores.map(function (v) { return v == null || (typeof v === 'number' && !isFinite(v)) ? NaN : (String(v) === nomes[1] ? 1 : 0); }) };
}
function s2LnC(n, k) { return psiLgamma(n + 1) - psiLgamma(k + 1) - psiLgamma(n - k + 1); }
function s2Numeros(n) { return (n.match(/-?\d+(?:[.,]\d+)?/g) || []).map(function (x) { return parseFloat(x.replace(',', '.')); }); }

// ------------------------------------------------------------------ explorar: quartis, limites de Tukey e valores atípicos
export function s2Explorar(cols) {
  const linhas = [], listas = [];
  cols.forEach(function (c) {
    const v = s2Num(c), n = v.length;
    if (n < 4) { linhas.push([c.nome, String(n), '–', '–', '–', '–', '–', '–', '–', '–']); return; }
    const s = v.slice().sort(function (a, b) { return a - b; }), q1 = s2Quantil(s, 0.25), q3 = s2Quantil(s, 0.75), iqr = q3 - q1, m = psiMedia(v), dp = psiDp(v);
    const li = q1 - 1.5 * iqr, ls = q3 + 1.5 * iqr, le = q1 - 3 * iqr, us = q3 + 3 * iqr;
    let at = 0, ex = 0, z3 = 0; const achados = [];
    c.valores.forEach(function (x, i) {
      if (!isFinite(x)) return;
      const extremo = x < le || x > us, atip = x < li || x > ls;
      if (extremo) ex++; else if (atip) at++;
      if (dp > 0 && Math.abs((x - m) / dp) > 3.29) z3++;
      if (atip || extremo) achados.push({ linha: i + 1, x: x, ex: extremo });
    });
    linhas.push([c.nome, String(n), psiF(m), psiF(psiMediana(v)), psiF(dp), psiF(q1) + ' a ' + psiF(q3), psiF(iqr), psiF(li) + ' a ' + psiF(ls), String(at), String(ex) + (z3 ? ' (|z|>3,29: ' + z3 + ')' : '')]);
    if (achados.length) listas.push('- **' + c.nome + '**: ' + achados.slice(0, 10).map(function (a) { return psiF(a.x) + (a.ex ? '*' : '') + ' (linha ' + a.linha + ')'; }).join(', ') + (achados.length > 10 ? ' ... (+' + (achados.length - 10) + ')' : ''));
  });
  let t = '### Explorar: quartis e valores atípicos\n\n' + psiTabela(['Variável', 'n', 'Média', 'Mediana', 'DP', 'Q1 a Q3', 'AIQ', 'Limites (1,5×AIQ)', 'Atípicos', 'Extremos (3×AIQ)'], linhas);
  t += '\n\nRegra do diagrama de caixa (a do SPSS): atípico = além de 1,5 amplitudes interquartis (AIQ) dos quartis; extremo = além de 3 AIQ.';
  t += listas.length ? '\n\n**Casos fora dos limites** (* = extremo; "linha" conta a partir da 1ª linha de dados):\n' + listas.join('\n') : '\n\nNenhum caso fora dos limites.';
  t += '\n\n**Leitura.** Atípico não é erro: confira primeiro se é digitação (ex.: 350 em vez de 35) ou código de "não sabe" (99, 999). Se for real, não apague sem motivo: rode a análise com e sem o caso e relate as duas, ou use medidas resistentes (mediana, Spearman, Mann-Whitney).';
  return t;
}

// ------------------------------------------------------------------ Fisher exato 2x2, razão de chances, risco relativo
function s2FisherP(a, b, c, d) {
  const n = a + b + c + d, r1 = a + b, c1 = a + c, lo = Math.max(0, c1 - (n - r1)), hi = Math.min(r1, c1);
  const lp = function (x) { return s2LnC(r1, x) + s2LnC(n - r1, c1 - x) - s2LnC(n, c1); };
  const po = lp(a); let p = 0;
  for (let x = lo; x <= hi; x++) { const l = lp(x); if (l <= po + 1e-9) p += Math.exp(l); }
  return Math.min(1, p);
}
export function s2Fisher(a, b, c, d, rot) {
  rot = rot || {};
  const n = a + b + c + d;
  if (n < 2 || [a, b, c, d].some(function (x) { return x < 0 || x !== Math.floor(x); })) return 'A tabela 2×2 precisa de 4 contagens inteiras, não negativas.';
  const p = s2FisherP(a, b, c, d), r1 = a + b, r2 = c + d, c1 = a + c, c2 = b + d;
  const zero = [a, b, c, d].some(function (x) { return x === 0; }), k = zero ? 0.5 : 0, A = a + k, B = b + k, C = c + k, D = d + k;
  const or = (A * D) / (B * C), seOr = Math.sqrt(1 / A + 1 / B + 1 / C + 1 / D), orLo = Math.exp(Math.log(or) - 1.96 * seOr), orHi = Math.exp(Math.log(or) + 1.96 * seOr);
  const rr = (A / (A + B)) / (C / (C + D)), seRr = Math.sqrt(1 / A - 1 / (A + B) + 1 / C - 1 / (C + D)), rrLo = Math.exp(Math.log(rr) - 1.96 * seRr), rrHi = Math.exp(Math.log(rr) + 1.96 * seRr);
  const esp = [r1 * c1 / n, r1 * c2 / n, r2 * c1 / n, r2 * c2 / n], minEsp = Math.min.apply(null, esp);
  const yates = Math.max(0, Math.abs(a * d - b * c) - n / 2), chi = n * yates * yates / (r1 * r2 * c1 * c2), pChi = psiChiSf(chi, 1);
  const L1 = rot.l1 || 'Linha 1', L2 = rot.l2 || 'Linha 2', K1 = rot.k1 || 'Coluna 1', K2 = rot.k2 || 'Coluna 2';
  let t = '### Fisher exato e medidas de associação (tabela 2×2)\n\n' + psiTabela([(rot.titulo || '') + ' ', K1, K2, 'Total'], [[L1, String(a), String(b), String(r1)], [L2, String(c), String(d), String(r2)], ['Total', String(c1), String(c2), String(n)]]);
  t += '\n\n**Teste exato de Fisher** (bilateral): p ' + psiP(p) + '. Qui-quadrado com correção de Yates: χ²(1) = ' + psiF(chi, 2) + ', p ' + psiP(pChi) + (minEsp < 5 ? ' (frequência esperada mínima = ' + psiF(minEsp, 2) + ' < 5: prefira o Fisher).' : '.');
  t += '\n\n' + psiTabela(['Medida', 'Estimativa', 'IC 95%'], [['Razão de chances (OR)', psiF(or, 2), psiF(orLo, 2) + ' a ' + psiF(orHi, 2)], ['Risco relativo (RR)', psiF(rr, 2), psiF(rrLo, 2) + ' a ' + psiF(rrHi, 2)], ['Proporção na ' + L1.toLowerCase(), psiF(a / r1 * 100, 1) + '%', ''], ['Proporção na ' + L2.toLowerCase(), psiF(c / r2 * 100, 1) + '%', ''], ['Diferença de risco', psiF((a / r1 - c / r2) * 100, 1) + ' p.p.', '']]);
  t += '\n\nSe as linhas forem o resultado do teste/triagem e as colunas o estado real: sensibilidade ' + psiF(a / c1 * 100, 1) + '%, especificidade ' + psiF(d / c2 * 100, 1) + '%, valor preditivo positivo ' + psiF(a / r1 * 100, 1) + '%, valor preditivo negativo ' + psiF(d / r2 * 100, 1) + '% (os valores preditivos dependem da prevalência).';
  if (zero) t += '\n\nHá célula zero: somei 0,5 a cada célula (correção de Haldane) para OR, RR e IC.';
  t += '\n\n**Leitura.** ' + (p < 0.05 ? 'Associação estatisticamente significativa' : 'Sem evidência de associação') + ' (Fisher p ' + psiP(p) + '). OR = ' + psiF(or, 2) + ' ' + (orLo > 1 || orHi < 1 ? '(IC não inclui 1)' : '(IC inclui 1: imprecisão)') + '. OR e RR só se parecem quando o evento é raro; em estudo de corte transversal, prefira a razão de prevalências (RR) e diga qual usou. Associação não é causa.';
  return t;
}

// ------------------------------------------------------------------ correlação parcial
export function s2Parcial(x, y, zs) {
  const cols = [x, y].concat(zs), comp = psiCompletas(cols), n = comp.idx.length, k = zs.length, gl = n - 2 - k;
  if (gl < 3) return 'Poucos casos completos (' + n + ') para a correlação parcial com ' + k + ' variável(is) de controle.';
  const R = []; for (let i = 0; i < cols.length; i++) { R.push([]); for (let j = 0; j < cols.length; j++) R[i].push(i === j ? 1 : s2Pearson(comp.dados[i], comp.dados[j])); }
  const P = psiInversa(R); if (!P) return 'As variáveis são colineares (uma é combinação exata das outras): remova uma.';
  const r = -P[0][1] / Math.sqrt(P[0][0] * P[1][1]), r0 = R[0][1];
  const tt = r * Math.sqrt(gl / (1 - r * r)), p = psiTSf2(tt, gl), zf = Math.atanh(r), se = 1 / Math.sqrt(n - k - 3);
  let t = '### Correlação parcial: ' + x.nome + ' × ' + y.nome + ' controlando ' + zs.map(function (c) { return c.nome; }).join(', ') + '\n\n';
  t += psiTabela(['Medida', 'r', 'gl', 'p'], [['Correlação de ordem zero (sem controle)', psiSemZero(r0, 3), String(n - 2), psiPc(psiTSf2(r0 * Math.sqrt((n - 2) / (1 - r0 * r0)), n - 2))], ['Correlação parcial', psiSemZero(r, 3), String(gl), psiPc(p)]]);
  t += '\n\nIC 95% da parcial: ' + psiSemZero(Math.tanh(zf - 1.96 * se), 3) + ' a ' + psiSemZero(Math.tanh(zf + 1.96 * se), 3) + '; N = ' + n + ' casos completos.';
  const dif = Math.abs(r0) - Math.abs(r);
  t += '\n\n**Leitura.** Descontado o efeito de ' + zs.map(function (c) { return c.nome; }).join(' e ') + ', a associação entre ' + x.nome + ' e ' + y.nome + ' é ' + psiNivelR(r) + ' (r parcial = ' + psiSemZero(r, 3) + ', p ' + psiP(p) + '). ' + (dif > 0.1 ? 'Ela caiu bem em relação à correlação simples (' + psiSemZero(r0, 3) + '): parte da relação era explicada pelo controle.' : 'Quase não mudou em relação à correlação simples: o controle explica pouco dela.') + ' Parcial supõe relações lineares e não prova causa.';
  return t;
}
function s2Pearson(a, b) {
  const n = a.length, ma = psiMedia(a), mb = psiMedia(b); let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) * (a[i] - ma); sbb += (b[i] - mb) * (b[i] - mb); }
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : NaN;
}

// ------------------------------------------------------------------ tau-b de Kendall
function s2Tau(x, y) {
  const n = x.length; let C = 0, D = 0;
  for (let i = 0; i < n - 1; i++) for (let j = i + 1; j < n; j++) { const s = (x[i] - x[j]) * (y[i] - y[j]); if (s > 0) C++; else if (s < 0) D++; }
  const grupos = function (v) { const m = {}; v.forEach(function (a) { m[a] = (m[a] || 0) + 1; }); return Object.keys(m).map(function (k2) { return m[k2]; }); };
  const tx = grupos(x), ty = grupos(y), n0 = n * (n - 1) / 2;
  const n1 = psiSoma(tx.map(function (t) { return t * (t - 1) / 2; })), n2 = psiSoma(ty.map(function (t) { return t * (t - 1) / 2; }));
  const den = Math.sqrt((n0 - n1) * (n0 - n2)); if (!(den > 0)) return { tau: NaN, p: NaN, C: C, D: D };
  const S = C - D, v0 = n * (n - 1) * (2 * n + 5), vt = psiSoma(tx.map(function (t) { return t * (t - 1) * (2 * t + 5); })), vu = psiSoma(ty.map(function (t) { return t * (t - 1) * (2 * t + 5); }));
  const v1 = psiSoma(tx.map(function (t) { return t * (t - 1); })) * psiSoma(ty.map(function (t) { return t * (t - 1); })), v2 = psiSoma(tx.map(function (t) { return t * (t - 1) * (t - 2); })) * psiSoma(ty.map(function (t) { return t * (t - 1) * (t - 2); }));
  const varS = (v0 - vt - vu) / 18 + v2 / (9 * n * (n - 1) * (n - 2)) + v1 / (2 * n * (n - 1));
  const z = S / Math.sqrt(varS); return { tau: S / den, z: z, p: 2 * psiNormSf(Math.abs(z)), C: C, D: D };
}
export function s2Kendall(cols) {
  const comp = psiCompletas(cols), n = comp.idx.length;
  if (n < 8) return 'Poucos casos completos (' + n + ') para o tau-b de Kendall.';
  if (n > 4000) return 'São ' + n + ' casos: o tau-b de Kendall é lento (compara todos os pares). Use Spearman, que dá resultado parecido.';
  const linhas = [];
  for (let i = 0; i < cols.length - 1; i++) for (let j = i + 1; j < cols.length; j++) { const r = s2Tau(comp.dados[i], comp.dados[j]); linhas.push([cols[i].nome + ' × ' + cols[j].nome, psiSemZero(r.tau, 3), psiF(r.z, 2), psiPc(r.p), String(n)]); }
  return '### Tau-b de Kendall\n\n' + psiTabela(['Par', 'τb', 'z', 'p (bilateral)', 'N'], linhas) + '\n\n**Leitura.** O tau-b mede a concordância entre as ordens (pares concordantes menos discordantes, com correção de empates); serve para escalas ordinais e amostras pequenas, e seu valor costuma ser menor que o de Spearman para a mesma relação (não é erro). p pela aproximação normal com correção de empates.' + (cols.length > 2 ? ' Com ' + linhas.length + ' pares, use p < ' + psiSemZero(0.05 / linhas.length, 4) + ' (Bonferroni).' : '');
}

// ------------------------------------------------------------------ regressão hierárquica (blocos)
function s2Ols(Y, Xs) {
  const n = Y.length, k = Xs.length, M = [];
  for (let i = 0; i < n; i++) { const l = [1]; for (let j = 0; j < k; j++) l.push(Xs[j][i]); M.push(l); }
  const XtX = []; for (let a = 0; a <= k; a++) { XtX.push([]); for (let b = 0; b <= k; b++) { let s = 0; for (let i = 0; i < n; i++) s += M[i][a] * M[i][b]; XtX[a].push(s); } }
  const inv = psiInversa(XtX); if (!inv) return null;
  const Xty = []; for (let a = 0; a <= k; a++) { let s = 0; for (let i = 0; i < n; i++) s += M[i][a] * Y[i]; Xty.push(s); }
  const b = inv.map(function (r) { return psiSoma(r.map(function (v, j) { return v * Xty[j]; })); });
  const my = psiMedia(Y); let sse = 0, sst = 0;
  for (let i = 0; i < n; i++) { let h = 0; for (let a = 0; a <= k; a++) h += M[i][a] * b[a]; sse += (Y[i] - h) * (Y[i] - h); sst += (Y[i] - my) * (Y[i] - my); }
  const dfe = n - k - 1; if (dfe < 1 || !(sst > 0)) return null;
  const mse = sse / dfe, r2 = 1 - sse / sst;
  return { b: b, se: b.map(function (_, j) { return Math.sqrt(mse * inv[j][j]); }), r2: r2, r2a: 1 - (1 - r2) * (n - 1) / dfe, n: n, k: k, dfe: dfe, sse: sse, sst: sst, F: k ? (r2 / k) / ((1 - r2) / dfe) : NaN };
}
export function s2Hierarquica(y, blocos) {
  const preds = []; const notas = [];
  blocos.forEach(function (bl, bi) {
    bl.forEach(function (c) {
      if (c.tipo === 'num') { preds.push({ nome: c.nome, v: c.valores, bloco: bi }); return; }
      const bb = s2Bin(c); if (!bb) { notas.push('"' + c.nome + '" é categórica com mais de 2 categorias e ficou de fora (transforme em colunas 0/1).'); return; }
      preds.push({ nome: c.nome + ' (' + bb.evento + ')', v: bb.cod, bloco: bi }); notas.push(c.nome + ': categoria de referência = ' + bb.ref + '.');
    });
  });
  const cols = [{ valores: y.valores }].concat(preds.map(function (p) { return { valores: p.v }; })), comp = psiCompletas(cols), n = comp.idx.length, Y = comp.dados[0];
  const nb = blocos.length; if (preds.length < 2 || preds.every(function (p) { return p.bloco === preds[0].bloco; })) return 'A regressão hierárquica precisa de pelo menos 2 blocos com preditores utilizáveis.';
  if (n < preds.length + 5) return 'Só ' + n + ' casos completos para ' + preds.length + ' preditores: é pouco para a regressão hierárquica.';
  const modelos = []; let usados = [];
  for (let bi = 0; bi < nb; bi++) {
    usados = usados.concat(preds.map(function (p, i) { return p.bloco === bi ? i : -1; }).filter(function (i) { return i >= 0; }));
    if (!usados.length) continue;
    const m = s2Ols(Y, usados.map(function (i) { return comp.dados[i + 1]; })); if (!m) return 'Não consegui ajustar o modelo ' + (bi + 1) + ': há colinearidade perfeita entre preditores.';
    m.usados = usados.slice(); modelos.push(m);
  }
  const lin = modelos.map(function (m, i) {
    const ant = i ? modelos[i - 1] : null, dr = m.r2 - (ant ? ant.r2 : 0), dk = m.k - (ant ? ant.k : 0), Fd = dk > 0 ? (dr / dk) / ((1 - m.r2) / m.dfe) : NaN, pd = psiFSf(Fd, dk, m.dfe);
    return ['Modelo ' + (i + 1), psiSemZero(Math.sqrt(m.r2), 3), psiSemZero(m.r2, 3), psiSemZero(m.r2a, 3), psiSemZero(dr, 3), psiF(Fd, 2) + ' (' + dk + ', ' + m.dfe + ')', psiPc(pd), psiPc(psiFSf(m.F, m.k, m.dfe))];
  });
  let t = '### Regressão hierárquica: ' + y.nome + ' (' + nb + ' blocos, N = ' + n + ')\n\n';
  t += blocos.map(function (bl, i) { return '- **Bloco ' + (i + 1) + ':** ' + bl.map(function (c) { return c.nome; }).join(', '); }).join('\n');
  t += '\n\n' + psiTabela(['Modelo', 'R', 'R²', 'R² aj.', 'ΔR²', 'F de mudança (gl)', 'p (ΔR²)', 'p (modelo)'], lin);
  const f = modelos[modelos.length - 1], sd = psiDp(Y);
  const cf = [['(Constante)', psiF(f.b[0], 3), psiF(f.se[0], 3), '', psiF(f.b[0] / f.se[0], 2), psiPc(psiTSf2(f.b[0] / f.se[0], f.dfe))]];
  f.usados.forEach(function (i, j) { const x = comp.dados[i + 1], beta = f.b[j + 1] * psiDp(x) / sd; cf.push([preds[i].nome + ' (bloco ' + (preds[i].bloco + 1) + ')', psiF(f.b[j + 1], 3), psiF(f.se[j + 1], 3), psiF(beta, 3), psiF(f.b[j + 1] / f.se[j + 1], 2), psiPc(psiTSf2(f.b[j + 1] / f.se[j + 1], f.dfe))]); });
  t += '\n\n**Coeficientes do modelo final**\n\n' + psiTabela(['Preditor', 'B', 'Erro-padrão', 'β', 't', 'p'], cf);
  const ult = lin[lin.length - 1];
  t += '\n\n**Leitura.** O último bloco ' + (parseFloat(ult[6].replace('< ,001', '0').replace(',', '.')) < 0.05 ? 'acrescenta' : 'não acrescenta de forma significativa') + ' explicação além dos anteriores (ΔR² = ' + ult[4] + ', ' + (ult[6].indexOf('<') === 0 ? 'p ' : 'p = ') + ult[6] + '). O modelo final explica ' + psiF(f.r2 * 100, 1) + '% da variância de ' + y.nome + '. A ordem dos blocos importa: coloque primeiro o que é controle (idade, sexo) e por último o que quer testar. Confira pressupostos e colinearidade; não prova causa.';
  return t + (notas.length ? '\n\n' + notas.join(' ') : '');
}

// ------------------------------------------------------------------ k-médias
function s2Lcg(seed) { let s = seed >>> 0; return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
function s2D2(a, b) { let s = 0; for (let j = 0; j < a.length; j++) { const d = a[j] - b[j]; s += d * d; } return s; }
function s2KMeans(Z, k) {
  const n = Z.length, p = Z[0].length; let melhor = null;
  for (let rep = 0; rep < 15; rep++) {
    const rnd = s2Lcg(12345 + rep * 7919), cen = [Z[Math.floor(rnd() * n)].slice()];
    while (cen.length < k) {
      const d = Z.map(function (z) { let m = Infinity; cen.forEach(function (c) { m = Math.min(m, s2D2(z, c)); }); return m; }), tot = psiSoma(d);
      let r = rnd() * tot, i = 0; for (; i < n - 1; i++) { r -= d[i]; if (r <= 0) break; } cen.push(Z[i].slice());
    }
    let lab = new Array(n).fill(-1);
    for (let it = 0; it < 100; it++) {
      let mudou = false;
      for (let i = 0; i < n; i++) { let bk = 0, bd = Infinity; for (let c = 0; c < k; c++) { const d = s2D2(Z[i], cen[c]); if (d < bd) { bd = d; bk = c; } } if (lab[i] !== bk) { lab[i] = bk; mudou = true; } }
      const soma = cen.map(function () { return new Array(p).fill(0); }), cont = new Array(k).fill(0);
      for (let i = 0; i < n; i++) { cont[lab[i]]++; for (let j = 0; j < p; j++) soma[lab[i]][j] += Z[i][j]; }
      for (let c = 0; c < k; c++) if (cont[c]) cen[c] = soma[c].map(function (v) { return v / cont[c]; });
      if (!mudou) break;
    }
    let w = 0; for (let i = 0; i < n; i++) w += s2D2(Z[i], cen[lab[i]]);
    if (!melhor || w < melhor.w - 1e-9) melhor = { lab: lab.slice(), cen: cen, w: w };
  }
  return melhor;
}
function s2Silhueta(Z, lab, k) {
  const n = Z.length, passo = Math.max(1, Math.ceil(n / 1200)), idx = []; for (let i = 0; i < n; i += passo) idx.push(i);
  let tot = 0, cnt = 0;
  idx.forEach(function (i) {
    const s = new Array(k).fill(0), c = new Array(k).fill(0);
    idx.forEach(function (j) { if (j !== i) { s[lab[j]] += Math.sqrt(s2D2(Z[i], Z[j])); c[lab[j]]++; } });
    if (!c[lab[i]]) return; const a = s[lab[i]] / c[lab[i]]; let b = Infinity;
    for (let q = 0; q < k; q++) if (q !== lab[i] && c[q]) b = Math.min(b, s[q] / c[q]);
    if (isFinite(b)) { tot += (b - a) / Math.max(a, b); cnt++; }
  });
  return cnt ? tot / cnt : NaN;
}
export function s2Cluster(cols, kPedido) {
  const comp = psiCompletas(cols), n = comp.idx.length, p = cols.length;
  if (p < 2) return 'Cite 2 ou mais variáveis numéricas para agrupar, ex.: "cluster de idade, renda e escore em 3 grupos".';
  if (n < 12) return 'Só ' + n + ' casos completos: é pouco para formar grupos.';
  if (n > 20000) return 'São ' + n + ' casos: reduza a base antes (o cálculo roda no aparelho).';
  const mu = comp.dados.map(psiMedia), sd = comp.dados.map(psiDp);
  if (sd.some(function (s) { return !(s > 0); })) return 'Uma das variáveis não varia (desvio-padrão 0): retire-a.';
  const Z = comp.idx.map(function (_, i) { return comp.dados.map(function (col, j) { return (col[i] - mu[j]) / sd[j]; }); });
  let k = kPedido, comparacao = '';
  if (!k) {
    const lin = []; let bs = -2, bk = 2;
    for (let q = 2; q <= Math.min(6, Math.floor(n / 4)); q++) { const m = s2KMeans(Z, q), sil = s2Silhueta(Z, m.lab, q); lin.push([String(q), psiF(m.w, 1), psiF(sil, 3)]); if (sil > bs) { bs = sil; bk = q; } }
    k = bk; comparacao = '**Escolha do número de grupos** (variáveis padronizadas)\n\n' + psiTabela(['k', 'Soma dos quadrados dentro', 'Silhueta média'], lin) + '\n\nUsei k = ' + k + ' (maior silhueta). Procure também o "cotovelo" da soma dos quadrados e peça outro k se fizer mais sentido ("cluster em 4 grupos").\n\n';
  }
  if (k < 2 || k > 8 || k > n / 4) return 'Número de grupos inválido para ' + n + ' casos (use de 2 a 8).';
  const m = s2KMeans(Z, k), sil = s2Silhueta(Z, m.lab, k), tam = new Array(k).fill(0); m.lab.forEach(function (l) { tam[l]++; });
  const ordem = tam.map(function (_, i) { return i; }).sort(function (a, b) { return tam[b] - tam[a]; });
  const medias = ordem.map(function (c) { return cols.map(function (_, j) { const v = []; m.lab.forEach(function (l, i) { if (l === c) v.push(comp.dados[j][i]); }); return v.length ? psiMedia(v) : NaN; }); });
  let t = '### Análise de cluster (k-médias): ' + cols.map(function (c) { return c.nome; }).join(', ') + '\n\n' + comparacao;
  t += psiTabela(['Grupo', 'n', '%'].concat(cols.map(function (c) { return 'Média de ' + c.nome; })), ordem.map(function (c, i) { return ['Grupo ' + (i + 1), String(tam[c]), psiF(tam[c] / n * 100, 1) + '%'].concat(medias[i].map(function (v) { return psiF(v, 2); })); }));
  const gt = cols.map(function (_, j) { return psiMedia(comp.dados[j]); });
  const fl = cols.map(function (c, j) { let sb = 0, sw = 0; ordem.forEach(function (g, i) { sb += tam[g] * (medias[i][j] - gt[j]) * (medias[i][j] - gt[j]); }); comp.dados[j].forEach(function (x, ii) { const g = ordem.indexOf(m.lab[ii]); sw += (x - medias[g][j]) * (x - medias[g][j]); }); const F = (sb / (k - 1)) / (sw / (n - k)); return [c.nome, psiF(F, 1), psiF(sb / (sb + sw), 2)]; });
  t += '\n\n' + psiTabela(['Variável', 'F entre grupos', 'η²'], fl) + '\n\nN = ' + n + ' casos completos; variáveis padronizadas (z) antes de agrupar; silhueta média = ' + psiF(sil, 3) + ' (' + (sil >= 0.7 ? 'estrutura forte' : sil >= 0.5 ? 'razoável' : sil >= 0.25 ? 'fraca' : 'sem estrutura clara') + ').';
  t += '\n\n**Leitura.** Descreva cada grupo pelas médias (quem tem renda alta e escore baixo, etc.) e dê um nome ao perfil. O F e o η² só mostram quais variáveis mais separam os grupos: **não** use o p desses testes, pois os grupos foram feitos para diferir. O resultado depende das variáveis escolhidas e do k; os grupos são descrição da amostra, não categorias "reais" nem diagnóstico. Confirme com outra amostra ou com outro método (hierárquico) antes de decidir algo sobre pessoas.';
  return t;
}

// ------------------------------------------------------------------ dados ausentes: padrão e pistas do mecanismo
export function s2Ausentes(tabela) {
  const cols = tabela.colunas, N = tabela.n, aus = function (c, i) { const v = c.valores[i]; return v == null || (typeof v === 'number' && !isFinite(v)); };
  const lin = cols.map(function (c) { let a = 0; for (let i = 0; i < N; i++) if (aus(c, i)) a++; return { c: c, a: a }; });
  let completos = 0; const pad = {};
  for (let i = 0; i < N; i++) { let falta = cols.filter(function (c) { return aus(c, i); }).map(function (c) { return c.nome; }); if (!falta.length) completos++; else { const k = falta.join(' + '); pad[k] = (pad[k] || 0) + 1; } }
  let t = '### Dados ausentes\n\n' + psiTabela(['Variável', 'Ausentes', '%'], lin.filter(function (x) { return x.a > 0; }).sort(function (a, b) { return b.a - a.a; }).slice(0, 25).map(function (x) { return [x.c.nome, String(x.a), psiF(x.a / N * 100, 1) + '%']; }));
  if (!lin.some(function (x) { return x.a > 0; })) return '### Dados ausentes\n\nNão há dados ausentes nas ' + cols.length + ' colunas (' + N + ' linhas). Células vazias, NA, "-" e "." contam como ausentes.';
  t += '\n\nCasos completos (sem nenhum ausente): ' + completos + ' de ' + N + ' (' + psiF(completos / N * 100, 1) + '%). É o N que sobra se uma análise usar todas as colunas por exclusão listwise.';
  const top = Object.keys(pad).sort(function (a, b) { return pad[b] - pad[a]; }).slice(0, 6);
  t += '\n\n**Padrões mais frequentes de ausência**\n\n' + psiTabela(['Faltam', 'Casos'], top.map(function (k) { return [k.length > 70 ? k.slice(0, 67) + '...' : k, String(pad[k])]; }));
  const pistas = [], nums = cols.filter(function (c) { return c.tipo === 'num' && !c.id; });
  lin.filter(function (x) { return x.a >= 5 && N - x.a >= 5; }).slice(0, 6).forEach(function (x) {
    nums.filter(function (o) { return o !== x.c; }).forEach(function (o) {
      const g1 = [], g2 = []; for (let i = 0; i < N; i++) { const v = o.valores[i]; if (!isFinite(v)) continue; (aus(x.c, i) ? g1 : g2).push(v); }
      if (g1.length < 4 || g2.length < 4) return;
      const v1 = psiDp(g1) * psiDp(g1) / g1.length, v2 = psiDp(g2) * psiDp(g2) / g2.length, se = Math.sqrt(v1 + v2); if (!(se > 0)) return;
      const tt = (psiMedia(g1) - psiMedia(g2)) / se, gl = (v1 + v2) * (v1 + v2) / (v1 * v1 / (g1.length - 1) + v2 * v2 / (g2.length - 1)), p = psiTSf2(tt, gl);
      if (p < 0.01) pistas.push('quem não respondeu **' + x.c.nome + '** tem média de ' + o.nome + ' ' + (tt > 0 ? 'maior' : 'menor') + ' (' + psiF(psiMedia(g1)) + ' contra ' + psiF(psiMedia(g2)) + ', p ' + psiP(p) + ')');
    });
  });
  t += '\n\n**Pistas sobre o mecanismo.** ' + (pistas.length ? 'A ausência parece ligada a outras variáveis (não é totalmente aleatória): ' + pistas.slice(0, 5).join('; ') + '. Isso aponta para ausência "ao acaso condicional" (MAR) ou pior; excluir esses casos pode enviesar o resultado.' : 'Não achei diferença forte entre quem tem e quem não tem dado nas outras variáveis numéricas (p < ,01), o que é compatível com ausência ao acaso, mas não prova (o teste de Little não está disponível aqui).');
  t += '\n\n**O que fazer.** Até ~5% ausentes e sem padrão, a exclusão listwise costuma bastar; acima de 5–10% ou com padrão, prefira imputação múltipla (Python: `IterativeImputer`/`statsmodels` MICE; R: pacote `mice`) em vez de trocar pela média, que reduz a variância e infla a significância. Nunca preencha com zero. Relate quantos faltavam e como tratou.';
  return t;
}

// ------------------------------------------------------------------ poder e tamanho de amostra (aproximação normal, sem base)
const S2_EFEITO = { pequeno: 0.2, pequena: 0.2, medio: 0.5, media: 0.5, moderado: 0.5, moderada: 0.5, grande: 0.8 };
export function s2Poder(n) {
  const num = function (re) { const m = re.exec(n); return m ? parseFloat(m[1].replace(',', '.')) : null; };
  const pct = function (v) { return v == null ? null : (v > 1 ? v / 100 : v); };
  let alfa = num(/(?:alfa|alpha|significancia|nivel de signific\w+)\s*(?:de|=|:)?\s*(\d+(?:[.,]\d+)?)/); alfa = alfa == null ? 0.05 : (alfa >= 1 ? alfa / 100 : alfa);
  let poder = pct(num(/poder\s*(?:de|=|:|desejado)?\s*(\d+(?:[.,]\d+)?)\s*%?/)); if (poder == null || poder <= 0.5 || poder >= 1) poder = 0.8;
  const za = psiNormInv(1 - alfa / 2), zb = psiNormInv(poder), enc = '\n\nAproximação normal (confira no G*Power para o delineamento exato). Acrescente 10–20% para perdas. Alfa = ' + psiSemZero(alfa, 3) + ', poder = ' + psiF(poder * 100, 0) + '%.';
  const nAmostra = num(/\bn\s*(?:=|:|de|por grupo)?\s*(\d+)\b(?=\s*(?:por grupo|em cada grupo|casos|participantes|$|[,.;e ]))/);
  let d = num(/\b(?:d|cohen)\s*(?:de cohen)?\s*(?:=|:|de)\s*(\d+(?:[.,]\d+)?)/);
  if (d == null) { const m = /efeito\s+(pequeno|pequena|medio|media|moderado|moderada|grande)/.exec(n); if (m) d = S2_EFEITO[m[1]]; }
  const r = num(/\br\s*(?:=|:|de)\s*(\d?[.,]\d+)/) , p1 = num(/\bp1\s*(?:=|:|de)\s*(\d?[.,]?\d+)/), p2 = num(/\bp2\s*(?:=|:|de)\s*(\d?[.,]?\d+)/);
  const margem = num(/margem de erro\s*(?:de|=|:)?\s*(\d+(?:[.,]\d+)?)\s*%?/), pop = num(/(?:populacao|universo|total)\s*(?:de|=|:)?\s*(\d+)/);
  const conf = num(/confianca\s*(?:de|=|:)?\s*(\d+(?:[.,]\d+)?)/);
  if (margem != null) {
    const e = margem > 1 ? margem / 100 : margem, c = conf == null ? 0.95 : (conf > 1 ? conf / 100 : conf), z = psiNormInv(1 - (1 - c) / 2), pp = pct(num(/proporcao\s*(?:esperada)?\s*(?:de|=|:)?\s*(\d+(?:[.,]\d+)?)/)) || 0.5;
    const n0 = Math.ceil(z * z * pp * (1 - pp) / (e * e)), nf = pop ? Math.ceil(n0 / (1 + (n0 - 1) / pop)) : null;
    return '### Tamanho de amostra para estimar uma proporção\n\n' + psiTabela(['Parâmetro', 'Valor'], [['Confiança', psiF(c * 100, 0) + '%'], ['Margem de erro', '±' + psiF(e * 100, 1) + ' p.p.'], ['Proporção esperada', psiF(pp * 100, 0) + '%' + (pp === 0.5 ? ' (a mais conservadora)' : '')], ['n (população infinita)', String(n0)]].concat(pop ? [['População', String(pop)], ['n com correção para população finita', String(nf)]] : [])) + '\n\nVale para amostra aleatória simples; amostra por conveniência não permite falar em margem de erro. Em amostra por conglomerados, multiplique por um efeito de desenho (1,5 a 2).';
  }
  if (p1 != null && p2 != null) {
    const a = p1 > 1 ? p1 / 100 : p1, b = p2 > 1 ? p2 / 100 : p2, pm = (a + b) / 2;
    if (a === b || a <= 0 || b <= 0 || a >= 1 || b >= 1) return 'As duas proporções precisam ser diferentes e ficar entre 0 e 1, ex.: "p1 = 0,5 e p2 = 0,3".';
    const g = Math.ceil(Math.pow(za * Math.sqrt(2 * pm * (1 - pm)) + zb * Math.sqrt(a * (1 - a) + b * (1 - b)), 2) / Math.pow(a - b, 2));
    return '### Tamanho de amostra para comparar duas proporções\n\n' + psiTabela(['Parâmetro', 'Valor'], [['p1 / p2', psiF(a * 100, 0) + '% / ' + psiF(b * 100, 0) + '%'], ['n por grupo', String(g)], ['n total', String(2 * g)]]) + enc;
  }
  if (r != null) {
    const rr = Math.abs(r);
    if (rr <= 0 || rr >= 1) return 'Informe a correlação esperada entre 0 e 1, ex.: "r = 0,3".';
    if (nAmostra != null && /poder/.test(n) && poder === 0.8 && !/poder\s*(?:de|=|:)?\s*\d/.test(n)) { const pw = psiNormCdf(Math.atanh(rr) * Math.sqrt(nAmostra - 3) - za); return '### Poder para correlação\n\nCom n = ' + nAmostra + ' e r = ' + psiF(rr, 2).replace('0,', ',') + ', o poder é aproximadamente **' + psiF(pw * 100, 0) + '%** (alfa ' + psiSemZero(alfa, 3) + ').'; }
    const g = Math.ceil(Math.pow((za + zb) / Math.atanh(rr), 2) + 3);
    return '### Tamanho de amostra para uma correlação\n\n' + psiTabela(['Parâmetro', 'Valor'], [['r esperado', psiSemZero(rr, 2)], ['n necessário', String(g)]]) + enc;
  }
  if (d != null && d > 0) {
    if (nAmostra != null && /\bpoder\b/.test(n) && !/poder\s*(?:de|=|:)?\s*\d/.test(n)) { const pw = psiNormCdf(d * Math.sqrt(nAmostra / 2) - za); return '### Poder do teste t (dois grupos independentes)\n\nCom n = ' + nAmostra + ' por grupo e d = ' + psiF(d, 2) + ', o poder é aproximadamente **' + psiF(pw * 100, 0) + '%** (alfa ' + psiSemZero(alfa, 3) + ', bilateral).' + (pw < 0.8 ? ' Abaixo de 80%: um efeito real desse tamanho tem boa chance de passar despercebido.' : ''); }
    const g = Math.ceil(2 * Math.pow(za + zb, 2) / (d * d) + za * za / 4), pareado = Math.ceil(Math.pow(za + zb, 2) / (d * d) + za * za / 2);
    return '### Tamanho de amostra para comparar médias\n\n' + psiTabela(['Delineamento', 'n necessário'], [['Dois grupos independentes (teste t), d = ' + psiF(d, 2), g + ' por grupo (' + 2 * g + ' no total)'], ['Medidas pareadas / antes e depois, d = ' + psiF(d, 2), String(pareado) + ' pares'], ['ANOVA de 3 grupos (f ≈ d/2)', 'veja o G*Power; ≈ ' + Math.ceil(g * 0.75) + ' por grupo']]) + '\n\nd de Cohen: 0,2 pequeno, 0,5 médio, 0,8 grande. Prefira o d da literatura da sua área ao "médio" genérico.' + enc;
  }
  return null;
}

// ------------------------------------------------------------------ pedido em português
const S2RE = {
  poder: /\b(tamanho (da |de )?amostra|poder (estatistico|do teste)|calculo (amostral|de amostra)|amostra necessaria|n necessario|quantos (participantes|casos|sujeitos|respondentes)|margem de erro|poder\b.*\bn\b)/,
  fisher: /\bfisher\b|razao de chances|odds ratio|risco relativo|razao de prevalencia|tabela 2 ?x ?2|\bsensibilidade e especificidade\b/,
  explorar: /\b(explorar|outliers?|valores (extremos|atipicos|discrepantes)|casos (extremos|atipicos|discrepantes)|quartis|amplitude interquartil|\biqr\b)\b/,
  parcial: /correlacao parcial|\bparcial\b.*\bcorrel|correl\w+\b.*\b(controlando|mantendo constante|descontando|ajustad[ao]s? (por|para))\b/,
  kendall: /\bkendall\b|\btau.?b\b|\btau\b/,
  hier: /regressao hierarquica|modelo hierarquico|regressao (em|por) blocos|\br2 (de )?mudanca\b|\bdelta r2?\b|variacao (do|em) r2|\bblocos?\b.*\bregressao\b|\bregressao\b.*\bblocos?\b/,
  cluster: /k.?medias|k.?means|analise de (cluster|agrupamento|conglomerado|perfis?)|\bclusters?\b|conglomerados?|formar grupos|agrupar (os )?casos/,
  ausentes: /dados (ausentes|faltantes|perdidos)|valores (ausentes|faltantes|perdidos)|\bmissing\b|padrao de ausencia|casos incompletos|\bimputacao\b|\bimputar\b/
};
function s2Tipo(n) { for (const k of ['poder', 'hier', 'parcial', 'fisher', 'kendall', 'cluster', 'explorar', 'ausentes']) if (S2RE[k].test(n)) return k; return null; }

export function spss2RespostaDoPedido(texto, tabela) {
  const n = psiNorm(texto).replace(/\s+/g, ' ');
  const tipo = s2Tipo(n); if (!tipo) return null;
  const R = function (t2, analise, extra) { return { texto: t2, analise: analise, avisos: [S2CAB].concat(extra || []).concat(tabela && tabela.avisos ? tabela.avisos : []) }; };
  // sem base: poder/amostra e tabela 2x2 digitada
  if (tipo === 'poder') { if (/regressao logistica|\bfisher\b/.test(n)) return null; const t = s2Poder(n); return t ? R(t, 's2-poder') : null; }
  if (tipo === 'fisher' && !/regressao|logistic|\broc\b/.test(n)) {
    const sem = n.replace(/\b2\s*x\s*2\b/g, ' '), m = /(?:fisher|odds ratio|razao de chances|risco relativo|razao de prevalencia|tabela|sensibilidade e especificidade)[^0-9]*(\d+)\D+(\d+)\D+(\d+)\D+(\d+)(?!\d)/.exec(sem);
    if (m && !(tabela && psiMencoes(n, tabela).length >= 2)) return R(s2Fisher(+m[1], +m[2], +m[3], +m[4], { titulo: 'Contagens digitadas', l1: 'Linha 1', l2: 'Linha 2', k1: 'Coluna 1', k2: 'Coluna 2' }), 's2-fisher', ['Linhas e colunas na ordem em que você digitou: a b / c d.']);
  }
  if (!tabela) return null;
  const men = psiMencoes(n, tabela), cols = men.map(function (m) { return m.c; });
  if (S2CONCEITO.test(n) && !cols.length) return null;
  const nums = psiNumericasUteis(tabela), nomesNum = nums.slice(0, 12).map(function (c) { return c.nome; }).join(', ');
  if (tipo === 'fisher') {
    if (/regressao|logistic|\broc\b/.test(n)) return null;
    const bi = cols.filter(function (c) { return s2Bin(c); });
    if (bi.length < 2) return R('Para Fisher/razão de chances/risco relativo cite duas colunas com 2 valores cada, ex.: "fisher entre sexo e desfecho". Colunas assim: ' + tabela.colunas.filter(function (c) { return c.nUnicos === 2 && !c.id; }).map(function (c) { return c.nome; }).join(', ') + '. (Ou digite as 4 contagens: "fisher 12 5 3 9".)', 's2-fisher');
    const A = s2Bin(bi[0]), B = s2Bin(bi[1]); let a = 0, b = 0, c = 0, d = 0;
    for (let i = 0; i < A.cod.length; i++) { if (!isFinite(A.cod[i]) || !isFinite(B.cod[i])) continue; if (A.cod[i]) { if (B.cod[i]) a++; else b++; } else { if (B.cod[i]) c++; else d++; } }
    return R(s2Fisher(a, b, c, d, { titulo: bi[0].nome + ' \\ ' + bi[1].nome, l1: bi[0].nome + ' = ' + A.evento, l2: bi[0].nome + ' = ' + A.ref, k1: bi[1].nome + ' = ' + B.evento, k2: bi[1].nome + ' = ' + B.ref }), 's2-fisher');
  }
  if (tipo === 'explorar') {
    const it = cols.filter(function (c) { return c.tipo === 'num'; }), alvo = it.length ? it : nums.filter(function (c) { return !psiPoucas(c) || c.nUnicos > 8; }).slice(0, 12);
    if (!alvo.length) return R('Não achei coluna numérica para explorar. Colunas numéricas: ' + nomesNum + '.', 's2-explorar');
    return R(s2Explorar(alvo), 's2-explorar', it.length ? [] : ['Não citou colunas: explorei as numéricas (até 12).']);
  }
  if (tipo === 'parcial') {
    const it = cols.filter(function (c) { return c.tipo === 'num'; }), i = /\b(controlando|mantendo constante|descontando|ajustad[ao]s? (por|para)|controlad[ao]s? (por|para)|\bcontrole)\b/.exec(n);
    if (it.length < 3 || !i) return R('Para a correlação parcial cite as duas variáveis e as de controle, ex.: "correlação parcial entre ' + (nums[0] ? nums[0].nome : 'x') + ' e ' + (nums[1] ? nums[1].nome : 'y') + ' controlando ' + (nums[2] ? nums[2].nome : 'z') + '". Colunas numéricas: ' + nomesNum + '.', 's2-parcial');
    const antes = men.filter(function (m) { return m.c.tipo === 'num' && m.pos < i.index; }).map(function (m) { return m.c; }), depois = men.filter(function (m) { return m.c.tipo === 'num' && m.pos >= i.index; }).map(function (m) { return m.c; });
    if (antes.length < 2 || !depois.length) return R('Preciso de duas variáveis antes de "controlando" e ao menos uma depois, ex.: "correlação parcial entre idade e escore controlando renda".', 's2-parcial');
    if (depois.length > 6) return R('São variáveis de controle demais (' + depois.length + '); cite até 6.', 's2-parcial');
    return R(s2Parcial(antes[0], antes[1], depois), 's2-parcial', antes.length > 2 ? ['Usei só as duas primeiras antes do controle: ' + antes[0].nome + ' e ' + antes[1].nome + '.'] : []);
  }
  if (tipo === 'kendall') {
    if (/w de kendall|concordancia/.test(n)) return null;
    const it = cols.filter(function (c) { return c.tipo === 'num'; });
    if (it.length < 2) return R('Para o tau-b de Kendall cite duas ou mais colunas numéricas/ordinais, ex.: "kendall entre ' + (nums[0] ? nums[0].nome : 'x') + ' e ' + (nums[1] ? nums[1].nome : 'y') + '". Colunas numéricas: ' + nomesNum + '.', 's2-kendall');
    if (it.length > 8) return R('São variáveis demais (' + it.length + '); cite até 8.', 's2-kendall');
    return R(s2Kendall(it), 's2-kendall');
  }
  if (tipo === 'hier') {
    const partes = n.split(/\b(?:bloco\s*\d+|depois|em seguida|na sequencia|a seguir|entao|por fim|por ultimo)\b|[;|]/), segs = partes.map(function (p) { return psiMencoes(p, tabela).map(function (m) { return m.c; }); }).filter(function (s) { return s.length; });
    if (segs.length < 3 && !(segs.length === 2 && segs[0].length >= 2)) return R('Para a regressão hierárquica cite a dependente e os blocos, ex.: "regressão hierárquica de ' + (nums[0] ? nums[0].nome : 'y') + ': bloco 1 ' + (nums[1] ? nums[1].nome : 'idade') + '; bloco 2 ' + (nums[2] ? nums[2].nome : 'renda') + ' e ' + (nums[3] ? nums[3].nome : 'escore') + '".', 's2-hier');
    let dep, blocos;
    if (segs[0].length === 1) { dep = segs[0][0]; blocos = segs.slice(1); } else { dep = segs[0][0]; blocos = [segs[0].slice(1)].concat(segs.slice(1)); }
    blocos = blocos.map(function (b) { return b.filter(function (c) { return c !== dep; }); }).filter(function (b) { return b.length; });
    if (dep.tipo !== 'num') return R('A variável dependente (' + dep.nome + ') precisa ser numérica; para desfecho 0/1 use a regressão logística.', 's2-hier');
    if (blocos.length < 2) return R('Preciso de pelo menos 2 blocos de preditores (separe com "bloco 1 ...; bloco 2 ..." ou "depois").', 's2-hier');
    return R(s2Hierarquica(dep, blocos), 's2-hier');
  }
  if (tipo === 'cluster') {
    const it = cols.filter(function (c) { return c.tipo === 'num'; }), usar = it.length >= 2 ? it : nums.filter(function (c) { return c.nUnicos > 5; }).slice(0, 10);
    const mk = /(\d+)\s*(?:grupos?|clusters?|agrupamentos?|perfis|conglomerados?)|\bk\s*=\s*(\d+)|(dois|tres|quatro|cinco|seis)\s+(?:grupos?|clusters?|perfis)/.exec(n), ext = { dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6 };
    const k = mk ? (parseInt(mk[1] || mk[2], 10) || ext[mk[3]]) : 0;
    return R(s2Cluster(usar, k), 's2-cluster', it.length >= 2 ? [] : ['Não citou variáveis: usei as numéricas com mais de 5 valores (' + usar.map(function (c) { return c.nome; }).join(', ') + ').']);
  }
  if (tipo === 'ausentes') {
    if (S2CONCEITO.test(n) && !/\b(minha|meus|esta|essa|a base|a planilha|os dados|do arquivo)\b/.test(n)) return null;
    return R(s2Ausentes(tabela), 's2-ausentes');
  }
  return null;
}

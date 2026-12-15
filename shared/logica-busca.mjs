// Quebra-cabeças clássicos por busca e construção no aparelho (v0.85.0): sem IA, sem rede, sem gastar cota. FONTE ÚNICA: navegador e testes.
// 1) CRIPTOARITMÉTICA ("SEND + MORE = MONEY"): cada letra é um dígito diferente, palavra não começa por zero. Busca exaustiva,
//    diz se a solução é única ou quantas existem. As palavras precisam vir em MAIÚSCULAS (para não sequestrar álgebra comum).
// 2) QUADRADO MÁGICO ("quadrado mágico 4x4", "de ordem 5"): constante n(n²+1)/2 e um quadrado construído (ímpar, duplamente par,
//    simplesmente par) e CONFERIDO linha, coluna e diagonais antes de sair.
// 3) N RAINHAS ("8 rainhas no tabuleiro sem se atacarem"): conta as soluções (n até 12) e mostra a primeira.
// 4) DOMINÓ: peças de um jogo ("duplo-seis"), soma dos pontos e cobertura de tabuleiro por peças 1×2 (inclusive sem dois cantos opostos).
// Tudo é calculado e conferido; enunciado com restrição que o módulo não lê: ele CALA (null) e a IA responde. Nomes com prefixo "lgb".

import { LGC_AVISO, lgcSA, lgcMd } from './logica.mjs';

const lgbR = function (t, a) { return { texto: t, analise: a, avisos: [LGC_AVISO] }; };
const lgbMilhar = function (n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };

// ---------- 1) criptoaritmética ----------
function lgbCripto(orig, norm) {
  const m = /(?<![A-Za-z])([A-Z]{1,12})((?:\s*[+\-]\s*[A-Z]{1,12})+)\s*=\s*([A-Z]{1,12})(?![A-Za-z])/.exec(orig);
  if (!m) return null;
  const palavras = [m[1]], sinais = [1];
  const re = /([+\-])\s*([A-Z]{1,12})/g; let x;
  while ((x = re.exec(m[2]))) { sinais.push(x[1] === '+' ? 1 : -1); palavras.push(x[2]); }
  const res = m[3];
  const todas = palavras.concat([res]);
  const dica = /criptoaritm|cada letra|letras? (?:representa|e um|e um digito)|algarismos? (?:diferentes|distintos)|digitos? (?:diferentes|distintos)/.test(norm);
  if (!dica && !todas.every(function (p) { return p.length >= 2; })) return null;
  const letras = []; todas.forEach(function (p) { p.split('').forEach(function (c) { if (letras.indexOf(c) < 0) letras.push(c); }); });
  if (letras.length < 2 || letras.length > 10) return null;
  const coef = {}; letras.forEach(function (c) { coef[c] = 0; });
  palavras.forEach(function (p, i) { let pot = 1; for (let k = p.length - 1; k >= 0; k--) { coef[p[k]] += sinais[i] * pot; pot *= 10; } });
  { let pot = 1; for (let k = res.length - 1; k >= 0; k--) { coef[res[k]] -= pot; pot *= 10; } }
  const inicial = {}; todas.forEach(function (p) { if (p.length > 1) inicial[p[0]] = true; });
  const val = {}, usado = new Array(10).fill(false), sols = []; let total = 0;
  (function busca(i, soma) {
    if (i === letras.length) {
      if (soma === 0) { total++; if (sols.length < 3) sols.push(Object.assign({}, val)); }
      return;
    }
    const c = letras[i];
    for (let d = inicial[c] ? 1 : 0; d <= 9; d++) {
      if (usado[d]) continue;
      usado[d] = true; val[c] = d;
      busca(i + 1, soma + coef[c] * d);
      usado[d] = false;
    }
  })(0, 0);
  const num = function (p, s) { return p.split('').map(function (c) { return s[c]; }).join(''); };
  const expr = palavras.map(function (p, i) { return (i ? (sinais[i] > 0 ? ' + ' : ' − ') : '') + p; }).join('') + ' = ' + res;
  let t = '### Criptoaritmética: ' + expr + '\n\n';
  t += 'Cada letra é um dígito de 0 a 9, letras diferentes são dígitos diferentes e a primeira letra de uma palavra não pode ser 0. Testei todas as atribuições possíveis (' + letras.length + ' letras).\n\n';
  if (!total) return lgbR(t + '**Não tem solução**: nenhuma atribuição de dígitos satisfaz a conta.', 'logica-cripto');
  const s = sols[0];
  t += '**' + (total === 1 ? 'Solução única' : 'Há ' + total + ' soluções; a primeira') + ':** ' + letras.slice().sort().map(function (c) { return c + ' = ' + s[c]; }).join(', ') + '.\n\n';
  t += 'Conferindo: ' + palavras.map(function (p, i) { return (i ? (sinais[i] > 0 ? ' + ' : ' − ') : '') + num(p, s); }).join('') + ' = ' + num(res, s) + '.';
  if (total > 1) t += '\n\nOutras soluções: ' + sols.slice(1).map(function (o) { return palavras.map(function (p, i) { return (i ? (sinais[i] > 0 ? ' + ' : ' − ') : '') + num(p, o); }).join('') + ' = ' + num(res, o); }).join('; ') + (total > 3 ? '; …' : '') + '.';
  return lgbR(t, 'logica-cripto');
}

// ---------- 2) quadrado mágico ----------
function lgbMagicoImpar(n) {
  const q = []; for (let i = 0; i < n; i++) q.push(new Array(n).fill(0));
  let i = 0, j = (n - 1) / 2;
  for (let k = 1; k <= n * n; k++) {
    q[i][j] = k;
    const ni = (i - 1 + n) % n, nj = (j + 1) % n;
    if (q[ni][nj]) i = (i + 1) % n; else { i = ni; j = nj; }
  }
  return q;
}
export function lgbQuadradoMagico(n) {
  if (n < 3 || n > 16) return null;
  let q;
  if (n % 2 === 1) q = lgbMagicoImpar(n);
  else if (n % 4 === 0) {
    q = []; for (let i = 0; i < n; i++) { q.push([]); for (let j = 0; j < n; j++) { const v = i * n + j + 1; q[i].push((i % 4 === j % 4 || (i % 4) + (j % 4) === 3) ? n * n + 1 - v : v); } }
  } else {
    const m = n / 2, a = lgbMagicoImpar(m), k = (m - 1) / 2; q = [];
    for (let i = 0; i < n; i++) q.push(new Array(n).fill(0));
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { q[i][j] = a[i][j]; q[i + m][j + m] = a[i][j] + m * m; q[i][j + m] = a[i][j] + 2 * m * m; q[i + m][j] = a[i][j] + 3 * m * m; }
    for (let i = 0; i < m; i++) {
      const cols = [];
      for (let j = 0; j < k; j++) cols.push(i === (m - 1) / 2 ? j + 1 : j);
      for (let j = n - k + 1; j < n; j++) cols.push(j);
      cols.forEach(function (j) { const tmp = q[i][j]; q[i][j] = q[i + m][j]; q[i + m][j] = tmp; });
    }
  }
  return lgbConfereMagico(q) ? q : null;
}
export function lgbConfereMagico(q) {
  const n = q.length, alvo = n * (n * n + 1) / 2;
  const vistos = new Set(); let ok = true;
  for (let i = 0; i < n; i++) {
    let l = 0, c = 0;
    for (let j = 0; j < n; j++) { l += q[i][j]; c += q[j][i]; vistos.add(q[i][j]); }
    if (l !== alvo || c !== alvo) ok = false;
  }
  let d1 = 0, d2 = 0; for (let i = 0; i < n; i++) { d1 += q[i][i]; d2 += q[i][n - 1 - i]; }
  return ok && d1 === alvo && d2 === alvo && vistos.size === n * n;
}
function lgbMagico(orig, norm) {
  if (!/quadrados? magicos?/.test(norm)) return null;
  // Só conta/constrói; se o enunciado traz números para completar, deixa para a IA.
  if (/\d\s*[,;]\s*\d|completar|complete|preench|lacuna|faltam?\b/.test(norm)) return null;
  const m = /(?:ordem|lado|tamanho|dimensao)\s*(?:de\s*)?(\d{1,2})|(\d{1,2})\s*(?:x|×|por)\s*\2(?!\d)|(\d{1,2})\s*linhas/.exec(norm.replace(/×/g, 'x'));
  if (!m) return null;
  const n = Number(m[1] || m[2] || m[3]);
  const cst = n * (n * n + 1) / 2;
  if (n === 2) return lgbR('### Quadrado mágico 2×2\n\n**Não existe** quadrado mágico 2×2 com os números de 1 a 4 sem repetir: a soma de cada linha, coluna e diagonal teria de ser 5, e isso força números repetidos.', 'logica-magico');
  if (n < 3 || n > 16) return null;
  const q = lgbQuadradoMagico(n);
  if (!q) return null;
  const larg = String(n * n).length;
  let t = '### Quadrado mágico de ordem ' + n + '\n\nCom os números de 1 a ' + (n * n) + ' (' + lgbMilhar(n * n) + ' números), a soma é a mesma em cada linha, coluna e diagonal: (1 + 2 + … + ' + (n * n) + ') ÷ ' + n + ' = ' + (n * n * (n * n + 1) / 2) + ' ÷ ' + n + ' = **' + cst + '**, isto é, n(n² + 1)/2.\n\n';
  if (n === 3) t += 'Na ordem 3, o número do centro é sempre **5** (a constante ÷ 3) e os cantos têm valores pares.\n\n';
  t += 'Um exemplo (' + (n % 2 ? 'método do passo para cima e à direita' : n % 4 === 0 ? 'método dos complementos nas diagonais' : 'método de Strachey, quatro quadrantes') + '):\n\n';
  t += lgcMd(new Array(n).fill(' '), q.map(function (l) { return l.map(function (v) { return String(v).padStart(larg, ' '); }); }));
  t += '\n\nConferi: todas as ' + n + ' linhas, ' + n + ' colunas e as 2 diagonais somam ' + cst + '.';
  return lgbR(t, 'logica-magico');
}

// ---------- 3) N rainhas ----------
export function lgbRainhas(n) {
  let cont = 0, primeira = null;
  const cols = new Array(n).fill(0);
  (function rec(l, c, d1, d2) {
    if (l === n) { cont++; if (!primeira) primeira = cols.slice(); return; }
    for (let j = 0; j < n; j++) {
      const a = 1 << j, b = 1 << (l + j), e = 1 << (l - j + n - 1);
      if ((c & a) || (d1 & b) || (d2 & e)) continue;
      cols[l] = j; rec(l + 1, c | a, d1 | b, d2 | e);
    }
  })(0, 0, 0, 0);
  return { total: cont, primeira: primeira };
}
function lgbRainhasResp(orig, norm) {
  const m = /(\d{1,2})\s+rainhas?/.exec(norm);
  if (!m || !/tabuleiro|xadrez|atac|ameac/.test(norm)) return null;
  const n = Number(m[1]);
  if (n < 1 || n > 12) return null;
  if (/\b(?:cavalos?|torres?|bispos?|reis?|pecas?)\b/.test(norm.replace(/rainhas?/g, ''))) return null;
  const r = lgbRainhas(n);
  let t = '### ' + n + ' rainhas em um tabuleiro ' + n + '×' + n + '\n\nA rainha ataca na linha, na coluna e nas duas diagonais. Para nenhuma atacar outra, cada linha e cada coluna tem exatamente uma rainha; testei todas as posições possíveis por retrocesso.\n\n';
  if (!r.total) return lgbR(t + '**Não tem solução** para ' + n + (n === 2 || n === 3 ? ' rainhas (já com ' + n + ' é impossível).' : ' rainhas.'), 'logica-rainhas');
  t += '**' + lgbMilhar(r.total) + ' ' + (r.total === 1 ? 'solução' : 'soluções') + '** (contando rotações e reflexões como diferentes).\n\nUma delas (♛ = rainha, a coluna de cada linha: ' + r.primeira.map(function (c) { return c + 1; }).join(', ') + '):\n\n';
  const cab = []; for (let j = 0; j < n; j++) cab.push(String.fromCharCode(97 + j));
  t += lgcMd(cab, r.primeira.map(function (c) { const l = []; for (let j = 0; j < n; j++) l.push(j === c ? '♛' : '·'); return l; }));
  if (n === 8) t += '\n\nSão 92 soluções no total; 12 se rotações e reflexões forem tratadas como a mesma.';
  return lgbR(t, 'logica-rainhas');
}

// ---------- 4) dominó ----------
function lgbDomino(orig, norm) {
  let m;
  if (/domino/.test(norm) && (m = /(?:duplo|double)[ -]?(\d{1,3}|zero|um|dois|tres|quatro|cinco|seis|sete|oito|nove|dez|doze)/.exec(norm) || /(?:ate|numeros? de 0 a|de 0 a)\s*(\d{1,3})/.exec(norm)) && /(?:quantas|quantos|soma|total|pecas|pontos)/.test(norm)) {
    const ext = { zero: 0, um: 1, dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, doze: 12 };
    const n = /^\d+$/.test(m[1]) ? Number(m[1]) : ext[m[1]];
    if (n >= 0 && n <= 100) {
      const pecas = (n + 1) * (n + 2) / 2, pontos = (n + 2) * n * (n + 1) / 2;
      let t = '### Dominó duplo-' + n + '\n\nCada peça é um par de números de 0 a ' + n + ' (' + (n + 1) + ' valores), sem ordem e com repetição permitida (as "buchas"): ' + (n + 1) + ' peças com números iguais + C(' + (n + 1) + ', 2) = ' + ((n + 1) * n / 2) + ' com números diferentes = **' + pecas + ' peças**.\n\n';
      t += 'Cada número aparece em ' + (n + 1) + ' peças e a bucha conta duas vezes, então cada número aparece ' + (n + 2) + ' vezes. Soma dos pontos: (0 + 1 + … + ' + n + ') × ' + (n + 2) + ' = ' + (n * (n + 1) / 2) + ' × ' + (n + 2) + ' = **' + pontos + ' pontos**.';
      if (n === 6) t += '\n\nNo jogo comum (duplo-seis) são 28 peças e 168 pontos.';
      return lgbR(t, 'logica-domino');
    }
  }
  if ((m = /(\d{1,3})\s*(?:x|×|por)\s*(\d{1,3})/.exec(norm.replace(/×/g, 'x'))) && /domino|pecas? 1\s*x\s*2|pecas? de 2|retangulos? 1\s*x\s*2|ladrilhos? 1\s*x\s*2/.test(norm.replace(/×/g, 'x')) && /(?:cobr|cubr|ladrilh|preench|recobr)/.test(norm) && !/\d\s*(?:x|×)\s*\d\s*(?:x|×)\s*\d/.test(norm)) {
    const a = Number(m[1]), b = Number(m[2]);
    if (a < 1 || b < 1 || a > 1000 || b > 1000 || (a === 1 && b === 1)) return null;
    const cantos = /(?:sem|retir|remov|tira)[^.?]{0,40}(?:dois\s+)?cantos?\s+opostos|cantos?\s+opostos/.test(norm);
    const area = a * b;
    if (cantos) {
      if (area % 2) return null;
      const t = '### Tabuleiro ' + a + '×' + b + ' sem dois cantos opostos\n\nPinte como tabuleiro de xadrez: sobram ' + (area / 2) + ' casas de cada cor. Cada peça 1×2 cobre **uma casa de cada cor**. Dois cantos opostos têm a **mesma cor**, então, ao retirá-los, ficam ' + (area / 2 - 2) + ' casas de uma cor e ' + (area / 2) + ' da outra: as quantidades diferem.\n\n**Não é possível cobrir** com peças 1×2: ' + (area / 2 - 1) + ' peças cobririam no máximo ' + (area / 2 - 2) + ' casas de uma cor, sobrando 2 da outra.';
      return lgbR(t, 'logica-domino');
    }
    if (area % 2 === 0) return lgbR('### Tabuleiro ' + a + '×' + b + ' com peças 1×2\n\nO tabuleiro tem ' + a + ' × ' + b + ' = ' + lgbMilhar(area) + ' casas (número par). **É possível**: cada peça cobre 2 casas, então bastam **' + lgbMilhar(area / 2) + ' peças** (alinhe-as ao longo do lado de tamanho par, fileira por fileira).', 'logica-domino');
    return lgbR('### Tabuleiro ' + a + '×' + b + ' com peças 1×2\n\nO tabuleiro tem ' + a + ' × ' + b + ' = ' + lgbMilhar(area) + ' casas (número **ímpar**), e cada peça cobre exatamente 2 casas. **Não é possível** cobrir tudo: sempre sobra pelo menos uma casa.', 'logica-domino');
  }
  return null;
}

export function lgbResponder(texto) {
  const orig = String(texto == null ? '' : texto).replace(/\s+/g, ' ').trim();
  if (!orig || orig.length > 600) return null;
  const norm = lgcSA(orig);
  try {
    return lgbCripto(orig, norm) || lgbMagico(orig, norm) || lgbRainhasResp(orig, norm) || lgbDomino(orig, norm) || null;
  } catch (e) { return null; }
}

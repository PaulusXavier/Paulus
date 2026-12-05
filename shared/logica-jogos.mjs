// Quebra-cabeças de lógica por busca (v0.56.0): sem IA, sem rede, sem gastar cota. FONTE ÚNICA: navegador e testes.
//
//   lgjResponder(texto) -> { texto, analise, avisos } ou null (quando a mensagem não é um destes quebra-cabeças)
//
// 1) JARRAS ("Tenho jarras de 5 e 3 litros. Como medir exatamente 4 litros?"): busca em largura, dá o MENOR número de passos;
//    se for impossível, explica por quê (o alvo precisa ser múltiplo do mdc das jarras e caber na maior).
// 2) TRAVESSIA DO RIO: lobo, cabra e repolho; missionários e canibais (N de cada, barco de K lugares). Busca em largura: menor
//    número de travessias, ou prova de que não há solução.
// 3) TORRE DE HANÓI ("torre de Hanói com 4 discos"): mínimo 2^n − 1, lista os movimentos até 5 discos.
// 4) MOEDA FALSA NA BALANÇA ("12 moedas, uma é falsa, quantas pesagens?"): mínimo de pesagens e a estratégia.
// 5) SUDOKU (81 células, 0 ou . para vazio): resolve, confere se a solução é ÚNICA e se os dados já se contradizem.
// 6) ORIENTAÇÃO ("Andei 5 km ao norte, 3 a leste e 2 ao sul. A que distância estou do início?"; também "virei à direita").
// Tudo é calculado (nunca "de cabeça") e a resposta é conferida antes de sair. Nomes com prefixo "lgj".

import { LGC_AVISO, lgcSA } from './logica.mjs';

const lgjRes = function (texto, analise) { return { texto: texto, analise: analise, avisos: [LGC_AVISO] }; };
const lgjNum = function (x) { return String(Math.round(x * 100) / 100).replace('.', ','); };
const lgjMdc = function (a, b) { while (b) { const t = a % b; a = b; b = t; } return a; };
const lgjPl = function (n, um, varios) { return n === 1 ? um : varios; };
const lgjCap = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); };

// ------------------------------------------------------------------ busca em largura genérica

// vizinhos(estado) -> [{ k: chave do novo estado, desc: texto do passo }]; fim(estado) -> bool. Devolve a lista de passos ou null.
function lgjBfs(ini, chave, vizinhos, fim, limite) {
  const pai = new Map(); const k0 = chave(ini);
  pai.set(k0, null);
  let fila = [ini], i = 0, n = 0;
  while (i < fila.length) {
    const s = fila[i++];
    if (fim(s)) {
      const passos = []; let k = chave(s);
      while (pai.get(k)) { const p = pai.get(k); passos.push({ desc: p.desc, estado: p.estado }); k = p.de; }
      return passos.reverse();
    }
    if (++n > limite) return undefined;
    const vs = vizinhos(s);
    for (let j = 0; j < vs.length; j++) {
      const k = chave(vs[j].estado);
      if (!pai.has(k)) { pai.set(k, { de: chave(s), desc: vs[j].desc, estado: vs[j].estado }); fila.push(vs[j].estado); }
    }
  }
  return null;
}

// ------------------------------------------------------------------ 1) jarras

function lgjJarras(n) {
  if (!/(?:jarras?|jarros?|baldes?|recipientes?|vasilhas?|garrafas?|galoes|galao)/.test(n)) return null;
  const mt = /(?:medir|obter|ter|conseguir|separar|sobrar|ficar com|ficar|colocar|deixar com|ter exatamente)\s+(?:exatamente\s+)?(\d+)\s*(?:l\b|litros?)?/.exec(n);
  if (!mt) return null;
  const T = parseInt(mt[1], 10);
  const resto = n.slice(0, mt.index) + ' ' + n.slice(mt.index + mt[0].length);
  const nums = (resto.match(/\d+/g) || []).map(Number);
  if (nums.length !== 2) return null;
  const A = nums[0], B = nums[1];
  if (A < 1 || B < 1 || A > 200 || B > 200 || T > 400) return null;
  if (T < 1) return null;
  const cab = '**Jarras de ' + A + ' e ' + B + ' litros: obter ' + T + ' litro' + (T > 1 ? 's' : '') + '**\n\n';
  const g = lgjMdc(A, B);
  if (T > Math.max(A, B)) return lgjRes(cab + 'Impossível: o alvo (' + T + ') é maior que a maior jarra (' + Math.max(A, B) + '). Com duas jarras só dá para ter, em cada uma, no máximo a capacidade dela.', 'logica-jarras');
  if (T % g !== 0) return lgjRes(cab + 'Impossível: todo volume que se consegue medir é múltiplo do mdc das jarras (mdc(' + A + ', ' + B + ') = ' + g + '), e ' + T + ' não é múltiplo de ' + g + '.', 'logica-jarras');
  const passos = lgjBfs([0, 0], function (s) { return s[0] * 1000 + s[1]; }, function (s) {
    const x = s[0], y = s[1], r = [];
    r.push({ estado: [A, y], desc: 'Encher a jarra de ' + A });
    r.push({ estado: [x, B], desc: 'Encher a jarra de ' + B });
    r.push({ estado: [0, y], desc: 'Esvaziar a jarra de ' + A });
    r.push({ estado: [x, 0], desc: 'Esvaziar a jarra de ' + B });
    const ab = Math.min(x, B - y), ba = Math.min(y, A - x);
    r.push({ estado: [x - ab, y + ab], desc: 'Passar da jarra de ' + A + ' para a de ' + B });
    r.push({ estado: [x + ba, y - ba], desc: 'Passar da jarra de ' + B + ' para a de ' + A });
    return r.filter(function (v) { return v.estado[0] !== x || v.estado[1] !== y; });
  }, function (s) { return s[0] === T || s[1] === T; }, 100000);
  if (!passos) return lgjRes(cab + 'Não achei sequência (limite de busca).', 'logica-jarras');
  // conferência: reexecuta os passos
  const ult = passos[passos.length - 1].estado;
  if (ult[0] !== T && ult[1] !== T) return null;
  const linhas = passos.map(function (p, i) { return (i + 1) + '. ' + p.desc + ' → (' + p.estado[0] + ', ' + p.estado[1] + ')'; });
  return lgjRes(cab + 'Menor sequência: **' + passos.length + ' passo' + (passos.length > 1 ? 's' : '') + '** (estado = litros na jarra de ' + A + ', litros na de ' + B + '; começa em (0, 0)).\n\n' + linhas.join('\n') +
    '\n\nA busca em largura garante que não existe sequência mais curta. Também serve o caminho simétrico, começando pela outra jarra, que pode ter o mesmo tamanho ou ser mais longo.', 'logica-jarras');
}

// ------------------------------------------------------------------ 2) travessia

function lgjLoboCabra(n) {
  const mL = /\blobo\b/.exec(n), mC = /\b(cabra|ovelha|cordeiro|bode)\b/.exec(n), mR = /\b(repolho|couve|alface|capim|feno)\b/.exec(n);
  if (!mL || !mC || !mR || !/\b(rio|margem|barco|travess|atravess|canoa)/.test(n)) return null;
  const nome = ['lobo', mC[1], mR[1]];
  // estado: [fazendeiro, lobo, cabra, repolho]; 0 = margem de partida, 1 = outra margem
  const seguro = function (s) { return !((s[1] === s[2] && s[0] !== s[1]) || (s[2] === s[3] && s[0] !== s[2])); };
  const passos = lgjBfs([0, 0, 0, 0], function (s) { return s.join(''); }, function (s) {
    const r = [], f = s[0], nf = 1 - f;
    const alvo = f === 0 ? 'para a outra margem' : 'de volta à margem de partida';
    const sozinho = [nf, s[1], s[2], s[3]];
    if (seguro(sozinho)) r.push({ estado: sozinho, desc: 'O fazendeiro atravessa sozinho ' + alvo });
    for (let i = 1; i <= 3; i++) if (s[i] === f) {
      const t = s.slice(); t[0] = nf; t[i] = nf;
      if (seguro(t)) r.push({ estado: t, desc: 'O fazendeiro leva ' + (/a$/.test(nome[i - 1]) ? 'a ' : 'o ') + nome[i - 1] + ' ' + alvo });
    }
    return r;
  }, function (s) { return s.join('') === '1111'; }, 10000);
  if (!passos) return null;
  const linhas = passos.map(function (p, i) { return (i + 1) + '. ' + p.desc + '.'; });
  const art = function (w) { return /a$/.test(w) ? 'a ' : 'o '; };
  return lgjRes('**O fazendeiro, ' + art(nome[0]) + nome[0] + ', ' + art(nome[1]) + nome[1] + ' e ' + art(nome[2]) + nome[2] + '**\n\nRegras: o barco leva o fazendeiro e no máximo um dos três; sem o fazendeiro, ' + art(nome[0]) + nome[0] + ' come ' + art(nome[1]) + nome[1] + ' e ' + art(nome[1]) + nome[1] + ' come ' + art(nome[2]) + nome[2] + '.\n\nMenor solução: **' + passos.length + ' travessias**.\n\n' + linhas.join('\n') +
    '\n\nA ideia central: ' + art(nome[1]) + nome[1] + ' é o elo dos dois perigos, então vai primeiro e, no meio do caminho, volta com o fazendeiro. A busca em largura confirma que esse é o mínimo.', 'logica-travessia');
}

function lgjMissionarios(n) {
  if (!/\bmissionari/.test(n) || !/\bcanibai/.test(n)) return null;
  const mm = /(\d+)\s+missionari/.exec(n), mc = /(\d+)\s+canibai/.exec(n), mk = /(?:barco|bote|canoa)[^.\d]{0,40}?(\d+)\s*(?:lugares|pessoas|passageiros|ocupantes)|(\d+)\s*(?:lugares|passageiros)/.exec(n);
  const M = mm ? parseInt(mm[1], 10) : 3, C = mc ? parseInt(mc[1], 10) : M, K = mk ? parseInt(mk[1] || mk[2], 10) : 2;
  if (M < 1 || C < 1 || M > 12 || C > 12 || K < 1 || K > 12) return null;
  const ok = function (m, c) { return (m === 0 || m >= c) && (M - m === 0 || M - m >= C - c); };
  // estado: [missionários na margem inicial, canibais na margem inicial, barco (0 inicial, 1 outra)]
  const passos = lgjBfs([M, C, 0], function (s) { return s.join(','); }, function (s) {
    const r = [], m0 = s[0], c0 = s[1], b = s[2];
    const dispM = b === 0 ? m0 : M - m0, dispC = b === 0 ? c0 : C - c0;
    for (let dm = 0; dm <= Math.min(K, dispM); dm++) for (let dc = 0; dc <= Math.min(K - dm, dispC); dc++) {
      if (dm + dc < 1) continue;
      const nm = b === 0 ? m0 - dm : m0 + dm, nc = b === 0 ? c0 - dc : c0 + dc;
      // quem está no barco também conta na margem de chegada, então só a situação nas margens importa
      if (ok(nm, nc)) r.push({ estado: [nm, nc, 1 - b], desc: (b === 0 ? 'Vão ' : 'Voltam ') + dm + ' missionário' + (dm === 1 ? '' : 's') + ' e ' + dc + ' ' + lgjPl(dc, 'canibal', 'canibais') });
    }
    return r;
  }, function (s) { return s[0] === 0 && s[1] === 0; }, 200000);
  const cab = '**' + M + ' missionário' + (M > 1 ? 's' : '') + ' e ' + C + ' ' + lgjPl(C, 'canibal', 'canibais') + ', barco de ' + K + ' lugar' + (K > 1 ? 'es' : '') + '**\n\nRegra: em nenhuma margem os canibais podem ser mais que os missionários (quando há missionário ali). O barco precisa de ao menos uma pessoa.\n\n';
  if (passos === undefined) return lgjRes(cab + 'A busca passou do limite; não consegui concluir.', 'logica-travessia');
  if (!passos) return lgjRes(cab + '**Não tem solução**: a busca em largura percorreu todas as situações permitidas e nenhuma leva todos para a outra margem.', 'logica-travessia');
  const linhas = passos.map(function (p, i) { return (i + 1) + '. ' + p.desc + ' → margem inicial: ' + p.estado[0] + ' missionário' + (p.estado[0] === 1 ? '' : 's') + ' e ' + p.estado[1] + ' ' + lgjPl(p.estado[1], 'canibal', 'canibais'); });
  return lgjRes(cab + 'Menor solução: **' + passos.length + ' travessias**.\n\n' + linhas.join('\n'), 'logica-travessia');
}

// ------------------------------------------------------------------ 3) Torre de Hanói

function lgjHanoi(n) {
  if (!/\bhanoi\b/.test(n)) return null;
  const m = /(\d+)\s*(?:discos?|aneis|argolas|pecas)/.exec(n) || /(?:com|de)\s+(\d+)\b/.exec(n);
  if (!m) return null;
  const d = parseInt(m[1], 10);
  if (d < 1 || d > 64) return null;
  const total = Math.pow(2, d) - 1;
  let txt = '**Torre de Hanói com ' + d + ' disco' + (d > 1 ? 's' : '') + '**\n\nMínimo de movimentos: **2^' + d + ' − 1 = ' + (d <= 50 ? total.toLocaleString('pt-BR') : '2^' + d + ' − 1') + '**. Regra de ouro: para mover n discos de A para C, mova n−1 de A para B (usando C), mova o maior de A para C e mova n−1 de B para C (usando A). Cada disco k anda 2^(n−k) vezes.\n';
  if (d <= 5) {
    const mov = [];
    const h = function (k, de, para, aux) { if (k === 0) return; h(k - 1, de, aux, para); mov.push('disco ' + k + ': ' + de + ' → ' + para); h(k - 1, aux, para, de); };
    h(d, 'A', 'C', 'B');
    if (mov.length !== total) return null;
    txt += '\nMovimentos (discos numerados do menor, 1, ao maior, ' + d + '; pinos A, B, C):\n' + mov.map(function (x, i) { return (i + 1) + '. ' + x; }).join('\n');
  } else {
    txt += '\nCom ' + d + ' discos a lista tem ' + total.toLocaleString('pt-BR') + ' movimentos; mostro a lista só até 5 discos. Padrão prático: a cada passo ímpar mova o disco 1, sempre no mesmo sentido (' + (d % 2 ? 'A → C → B → A' : 'A → B → C → A') + '); a cada passo par faça o único movimento permitido que não envolva o disco 1.';
  }
  return lgjRes(txt, 'logica-hanoi');
}

// ------------------------------------------------------------------ 4) moeda falsa

function lgjMoeda(n) {
  if (!/\b(moedas?|bolas?|bolinhas?|esferas?|sacos?|pacotes?|barras?)\b/.test(n) || !/\bbalanca\b/.test(n) || !/\b(falsa|falso|diferente|defeituos[ao]|adulterad[ao])\b/.test(n)) return null;
  const m = /(\d+)\s+(?:moedas?|bolas?|bolinhas?|esferas?|sacos?|pacotes?|barras?)/.exec(n);
  if (!m) return null;
  const N = parseInt(m[1], 10);
  if (N < 2 || N > 100000) return null;
  const sabe = /\b(mais\s+(?:leve|pesad[ao])|pesa\s+menos|pesa\s+mais|e\s+(?:mais\s+)?(?:leve|pesad[ao]))\b/.test(n) && !/\b(nao\s+sei|nao\s+se\s+sabe|leve\s+ou\s+(?:mais\s+)?pesad|pesad[ao]\s+ou\s+(?:mais\s+)?leve|mais\s+leve\s+ou\s+mais\s+pesad)/.test(n);
  let k = 0;
  if (sabe) { while (Math.pow(3, k) < N) k++; }
  else { if (N < 3) return lgjRes('Com 2 moedas e sem saber se a falsa é mais leve ou mais pesada, a balança não decide: uma pesagem só mostra que são diferentes, não qual é a falsa. Com uma moeda verdadeira de referência, dá em 1 pesagem.', 'logica-moeda'); while ((Math.pow(3, k) - 3) / 2 < N) k++; }
  let txt = '**' + N + ' moedas, uma falsa, balança de dois pratos**\n\n';
  if (sabe) {
    txt += 'Você sabe se a falsa é mais leve ou mais pesada. Cada pesagem tem 3 resultados (esquerda desce, direita desce, equilibrada), então com k pesagens se distingue até 3^k moedas. Mínimo: **' + k + ' ' + lgjPl(k, 'pesagem', 'pesagens') + '** (3^' + k + ' = ' + Math.pow(3, k) + ' ≥ ' + N + (k > 0 ? ' e 3^' + (k - 1) + ' = ' + Math.pow(3, k - 1) + ' < ' + N : '') + ').\n\n**Estratégia:** divida as moedas em 3 grupos o mais iguais possível (até a metade de 3^' + (k - 1) + ' em cada um, os dois primeiros iguais). Pese o grupo 1 contra o grupo 2. Se um prato sobe (falsa mais leve), a falsa está nele; se equilibrar, está no grupo 3. Repita só com o grupo suspeito.';
  } else {
    txt += 'Você não sabe se a falsa é mais leve ou mais pesada, e é preciso achá-la. Cada pesagem ainda dá 3 resultados, mas agora cada moeda é "leve" ou "pesada". Com k pesagens o máximo é (3^k − 3)/2 moedas sem moeda de referência. Mínimo: **' + k + ' pesagens** (para ' + N + ' moedas: (3^' + k + ' − 3)/2 = ' + (Math.pow(3, k) - 3) / 2 + (k > 2 ? ', e com k−1 seria ' + (Math.pow(3, k - 1) - 3) / 2 : '') + ').' + (N === 12 ? '\n\nCaso clássico das 12 moedas em 3 pesagens: pese 4 contra 4. Se equilibrar, a falsa está nas 4 restantes (pese 3 delas contra 3 das boas e conclua em mais uma pesagem). Se não equilibrar, as 4 do prato que subiu podem ser leves e as 4 do que desceu pesadas; troque de lugar 3 moedas entre os pratos, tire outras 3 e leia o resultado para reduzir a 3 candidatas, e termine com a 3ª pesagem.' : '\n\nA estratégia segue o mesmo desenho (grupos de até 3^(k−1)), mas com cuidado: depois de cada pesagem, rastreie quais moedas ainda podem ser "leves" e quais "pesadas".');
  }
  return lgjRes(txt, 'logica-moeda');
}

// ------------------------------------------------------------------ 5) sudoku

function lgjSudokuResolver(g, contar) {
  const lin = new Array(9).fill(0), col = new Array(9).fill(0), cx = new Array(9).fill(0);
  for (let i = 0; i < 81; i++) if (g[i]) {
    const b = 1 << g[i], r = (i / 9) | 0, c = i % 9, q = ((r / 3) | 0) * 3 + ((c / 3) | 0);
    if ((lin[r] | col[c] | cx[q]) & b) return { erro: true };
    lin[r] |= b; col[c] |= b; cx[q] |= b;
  }
  let sols = 0, achada = null, nos = 0, estourou = false;
  const bits = function (x) { let c = 0; while (x) { c += x & 1; x >>= 1; } return c; };
  const rec = function () {
    if (estourou || sols >= contar) return;
    let melhor = -1, mm = 0, mc = 10;
    for (let i = 0; i < 81; i++) if (!g[i]) {
      const r = (i / 9) | 0, c = i % 9, q = ((r / 3) | 0) * 3 + ((c / 3) | 0);
      const mask = ~(lin[r] | col[c] | cx[q]) & 0x3fe, nb = bits(mask);
      if (nb < mc) { mc = nb; melhor = i; mm = mask; if (nb <= 1) break; }
    }
    if (melhor < 0) { sols++; if (!achada) achada = g.slice(); return; }
    if (mc === 0) return;
    if (++nos > 2000000) { estourou = true; return; }
    const r = (melhor / 9) | 0, c = melhor % 9, q = ((r / 3) | 0) * 3 + ((c / 3) | 0);
    for (let d = 1; d <= 9; d++) if (mm & (1 << d)) {
      g[melhor] = d; lin[r] |= 1 << d; col[c] |= 1 << d; cx[q] |= 1 << d;
      rec();
      g[melhor] = 0; lin[r] &= ~(1 << d); col[c] &= ~(1 << d); cx[q] &= ~(1 << d);
      if (estourou || sols >= contar) return;
    }
  };
  rec();
  return { sols: sols, grade: achada, estourou: estourou };
}
function lgjSudokuTexto(g) {
  const L = [];
  for (let r = 0; r < 9; r++) {
    if (r && r % 3 === 0) L.push('------+-------+------');
    const p = [];
    for (let b = 0; b < 3; b++) p.push(g.slice(r * 9 + b * 3, r * 9 + b * 3 + 3).map(function (v) { return v || '.'; }).join(' '));
    L.push(p.join(' | '));
  }
  return '```\n' + L.join('\n') + '\n```';
}
function lgjSudoku(orig, n) {
  if (!/\bsudoku\b/.test(n)) return null;
  const celulas = String(orig).replace(/sudoku/gi, '').replace(/[^0-9._*]/g, '').split('');
  if (celulas.length < 17) return null;
  if (celulas.length !== 81) return lgjRes('Para resolver o sudoku preciso das **81 células** (linha por linha; use 0 ou . para as vazias). Contei ' + celulas.length + '. Confira se não sobrou ou faltou um número.', 'logica-sudoku');
  const g = celulas.map(function (c) { return /[1-9]/.test(c) ? parseInt(c, 10) : 0; });
  const dados = g.filter(Boolean).length;
  const orig81 = g.slice();
  const r = lgjSudokuResolver(g, 2);
  const cab = '**Sudoku** (' + dados + ' dado' + (dados === 1 ? '' : 's') + ')\n\n';
  if (r.erro) return lgjRes(cab + 'Os números dados **já se contradizem**: há um dígito repetido em alguma linha, coluna ou quadrado 3×3. Confira a digitação.', 'logica-sudoku');
  if (r.estourou) return lgjRes(cab + 'A busca passou do limite sem concluir. Esse quebra-cabeça é muito difícil para o aparelho.', 'logica-sudoku');
  if (!r.sols) return lgjRes(cab + '**Sem solução**: nenhuma combinação respeita as regras com esses números.', 'logica-sudoku');
  // conferência da solução
  const s = r.grade;
  for (let i = 0; i < 81; i++) if (orig81[i] && orig81[i] !== s[i]) return null;
  for (let a = 0; a < 9; a++) {
    const L = {}, C = {}, Q = {};
    for (let b = 0; b < 9; b++) { L[s[a * 9 + b]] = 1; C[s[b * 9 + a]] = 1; Q[s[(((a / 3) | 0) * 3 + ((b / 3) | 0)) * 9 + (a % 3) * 3 + (b % 3)]] = 1; }
    if (Object.keys(L).length !== 9 || Object.keys(C).length !== 9 || Object.keys(Q).length !== 9) return null;
  }
  return lgjRes(cab + lgjSudokuTexto(s) + '\n\n' + (r.sols === 1 ? 'A solução é **única**' + (dados < 17 ? ' (pouco comum com menos de 17 dados, vale rechecar se digitou tudo)' : '') + '.' : 'Atenção: o quebra-cabeça tem **mais de uma solução** (um sudoku bem montado tem uma só); mostrei a primeira que achei.') + ' Cada linha, coluna e quadrado 3×3 foi conferido com os dígitos de 1 a 9.', 'logica-sudoku');
}

// ------------------------------------------------------------------ 6) orientação

const LGJ_DIR = { norte: [0, 1], leste: [1, 0], sul: [0, -1], oeste: [-1, 0] };
const LGJ_ORD = ['norte', 'leste', 'sul', 'oeste'];
function lgjRumo(dx, dy) {
  if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) return null;
  const ang = (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360;
  const nomes = ['norte', 'nordeste', 'leste', 'sudeste', 'sul', 'sudoeste', 'oeste', 'noroeste'];
  return nomes[Math.round(ang / 45) % 8];
}
function lgjOrientacao(n) {
  if (!/\b(distancia|longe|onde|posicao|direcao|voltad[oa]|ponto de partida|inicio)\b/.test(n)) return null;
  const re = /(?:(?:voltad[oa]|virad[oa]|olhando|de frente|de costas)\s+(?:para|pra)\s+(?:o\s+)?(norte|sul|leste|oeste))|(?:(?:andei|caminhei|segui|percorri|avancei|ando|caminho|sigo)\s+(\d+(?:[.,]\d+)?)\s*(km|quilometros?|metros?|m|passos?|blocos?|quadras?)\b(?!\s*(?:para|pra|ao|a|rumo|em)\s))|(?:(\d+(?:[.,]\d+)?)\s*(km|quilometros?|metros?|m|passos?|blocos?|quadras?)?\s*(?:(?:para|pra|ao|a|rumo a|em direcao a)\s+(?:o\s+)?(norte|sul|leste|oeste)|(?:para|pra)\s+(?:a\s+)?frente|em frente|(?:para|pra)\s+tras))|(?:(?:vir\w*|gir\w*|dobr\w*)\s+(?:a|para a|pra)\s+(direita|esquerda))|(meia[ -]volta)/g;
  let face = 0; // índice em LGJ_ORD; começa voltado para o norte
  let relativo = false, facePedida = false;
  let x = 0, y = 0, un = null, mov = 0, misto = false;
  const trilha = [];
  let m;
  const vistos = [];
  while ((m = re.exec(n))) vistos.push(m);
  for (let i = 0; i < vistos.length; i++) {
    m = vistos[i];
    if (m[1]) { if (mov === 0) { face = LGJ_ORD.indexOf(m[1]); facePedida = true; } continue; }
    const sn = m[2] || m[4];
    if (sn) {
      const v = parseFloat(sn.replace(',', '.'));
      let u = m[2] ? (m[3] || '') : (m[5] || '');
      if (/^km|^quilom/.test(u)) u = 'km'; else if (/^m(?:etro)?s?$/.test(u)) u = 'm'; else if (u) u = u.replace(/s$/, '');
      const base = u === 'km' ? 'm' : u;
      if (un === null) un = base; else if (base !== un) misto = true;
      const mv = u === 'km' ? v * 1000 : v;
      let dir;
      if (m[6]) dir = LGJ_DIR[m[6]];
      else {
        relativo = true;
        const d = LGJ_DIR[LGJ_ORD[face]];
        dir = /tras/.test(m[0]) ? [-d[0], -d[1]] : d;
      }
      x += dir[0] * mv; y += dir[1] * mv; mov++;
      continue;
    }
    if (m[7]) { relativo = true; face = (face + (m[7] === 'direita' ? 1 : 3)) % 4; continue; }
    if (m[8]) { relativo = true; face = (face + 2) % 4; continue; }
  }
  if (mov < 2 || misto) return null;
  const emKm = un === 'm' && Math.max(Math.abs(x), Math.abs(y)) >= 1000 && /\bk(?:m|ilom|uilom)/.test(n);
  const fmt = function (v) { return emKm ? lgjNum(v / 1000) + ' km' : lgjNum(v) + (un ? ' ' + (un === 'm' ? 'm' : un + (Math.abs(v) === 1 ? '' : 's')) : ''); };
  const dist = Math.hypot(x, y), rumo = lgjRumo(x, y);
  const op = { norte: 'sul', sul: 'norte', leste: 'oeste', oeste: 'leste', nordeste: 'sudoeste', sudoeste: 'nordeste', noroeste: 'sudeste', sudeste: 'noroeste' };
  let txt = '**Orientação**\n\n' + (relativo && !facePedida ? 'Suposição: você começa voltado para o norte (diga a direção inicial se for outra).\n\n' : '') +
    'Deslocamento total a partir do ponto de partida: ' + fmt(Math.abs(x)) + ' para o ' + (x < 0 ? 'oeste' : 'leste') + ' e ' + fmt(Math.abs(y)) + ' para o ' + (y < 0 ? 'sul' : 'norte') + '.\n\n';
  txt += dist < 1e-9 ? 'Você **voltou ao ponto de partida** (distância 0).' : 'Distância em linha reta até o ponto de partida: **' + fmt(dist) + '**. Você está ao **' + rumo + '** dele, e ele fica ao **' + op[rumo] + '** de você.';
  if (relativo) txt += '\n\nDepois dos giros você está voltado para o **' + LGJ_ORD[face] + '**.';
  return lgjRes(txt, 'logica-orientacao');
}

// ------------------------------------------------------------------ porta

export function lgjAjudaTexto() {
  return 'Quebra-cabeças de lógica no aparelho, sem IA:\n- "Tenho jarras de 5 e 3 litros. Como medir exatamente 4 litros?"\n- "O fazendeiro, o lobo, a cabra e o repolho precisam atravessar o rio"\n- "3 missionários e 3 canibais, barco de 2 lugares"\n- "Torre de Hanói com 4 discos"\n- "12 moedas, uma é falsa, balança de dois pratos: quantas pesagens?"\n- "Resolva este sudoku: (81 números, 0 para vazio)"\n- "Andei 5 km ao norte, 3 km a leste e 2 km ao sul. A que distância estou do início?"';
}

export function lgjResponder(texto) {
  const orig = String(texto == null ? '' : texto).trim();
  if (!orig || orig.length > 6000) return null;
  const n = lgcSA(orig).replace(/\s+/g, ' ');
  try {
    return lgjSudoku(orig, n) || lgjHanoi(n) || lgjMoeda(n) || lgjMissionarios(n) || lgjLoboCabra(n) || lgjJarras(n) || lgjOrientacao(n) || null;
  } catch (e) { return null; }
}

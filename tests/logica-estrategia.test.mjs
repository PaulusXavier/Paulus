import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lgkResponder as K, lgkAjudaTexto } from '../shared/logica-estrategia.mjs';
import { lgzResponder as Z } from '../shared/logica-pegadinhas.mjs';

const t = (q) => { const r = K(q); return r ? r.texto : null; };

test('numerar páginas: direto, inverso, impossível e contagem de um algarismo', () => {
  assert.match(t('Quantos algarismos são usados para numerar um livro de 150 páginas?'), /\*\*Resposta: 342 algarismos\.\*\*/);
  assert.match(t('Foram usados 189 algarismos para numerar as páginas de um livro. Quantas páginas tem?'), /\*\*Resposta: 99 páginas\*\*/);
  assert.match(t('Usei 191 algarismos para numerar um livro. Quantas páginas ele tem?'), /não fecha/);
  assert.match(t('Quantas vezes aparece o algarismo 7 de 1 a 100?'), /20 vezes/);
  for (const n of [9, 10, 99, 100, 999, 1000, 1234]) {
    let s = 0; for (let i = 1; i <= n; i++) s += String(i).length;
    assert.match(t('Quantos algarismos para numerar um livro de ' + n + ' páginas?'), new RegExp('\\*\\*Resposta: ' + s.toLocaleString('pt-BR').replace('.', '\\.') + ' algarismos'));
  }
});

test('postes, cortes e andares: mostra as leituras e não cai no "mais um"', () => {
  const p = t('Uma rua de 100 m recebe postes a cada 10 m, em ambas as extremidades. Quantos postes?');
  assert.match(p, /\*\*Resposta: 11\*\*/);
  assert.match(p, /10 intervalos/);
  assert.match(t('Uma rua de 100 m recebe postes a cada 10 m, sem poste nas extremidades. Quantos postes?'), /\*\*Resposta: 9\*\*/);
  assert.match(t('Em uma pista circular de 400 m são plantadas árvores a cada 20 m. Quantas árvores?'), /\*\*Resposta: 20\.\*\*/);
  assert.match(t('Para cortar uma tábua em 5 partes, cada corte leva 3 minutos. Quanto tempo?'), /12 minutos/);
  assert.match(t('Do 1º ao 5º andar leva 20 segundos. Quanto tempo leva do 1º ao 9º andar?'), /40 segundos/);
  assert.equal(t('Uma rua de 105 m recebe postes a cada 10 m. Quantos postes?'), null, 'não divide certo: deixa para a IA');
});

test('posição na fila', () => {
  assert.match(t('Maria é a 5ª da frente da fila e a 8ª de trás. Quantas pessoas tem na fila?'), /\*\*Resposta: 12 pessoas/);
  assert.match(t('João é o 6º da frente da fila e o 9º de trás. Quantas pessoas tem na fila?'), /\*\*Resposta: 14 pessoas/);
});

test('múltiplos e inclusão-exclusão, conferidos por contagem direta', () => {
  const cont = (a, b, f) => { let c = 0; for (let i = a; i <= b; i++) if (f(i)) c++; return c; };
  assert.match(t('Quantos múltiplos de 7 existem entre 1 e 100?'), new RegExp('Resposta: ' + cont(1, 100, (i) => i % 7 === 0) + ' múltiplos'));
  assert.match(t('Quantos números de 1 a 200 são divisíveis por 3 ou 5?'), new RegExp('Resposta: ' + cont(1, 200, (i) => i % 3 === 0 || i % 5 === 0) + ' números divisíveis por 3 ou'));
  assert.match(t('Quantos números de 1 a 100 são divisíveis por 3 e por 5?'), new RegExp('Resposta: ' + cont(1, 100, (i) => i % 15 === 0) + ' números divisíveis por 3 e'));
  assert.match(t('Quantos números de 1 a 100 não são divisíveis nem por 2 nem por 3?'), new RegExp('Resposta: ' + cont(1, 100, (i) => i % 2 && i % 3) + ' números que não'));
  assert.match(t('Quantos múltiplos de 4 existem de 10 a 90?'), new RegExp('Resposta: ' + cont(10, 90, (i) => i % 4 === 0) + ' múltiplos'));
});

test('torneio eliminatório e barra de chocolate', () => {
  assert.match(t('Em um torneio mata-mata com 37 times, quantos jogos são necessários para definir o campeão?'), /\*\*Resposta: 36 jogos\./);
  assert.match(t('Uma barra de chocolate de 6x8 quadradinhos; quantas quebras para separar todos os quadradinhos?'), /\*\*Resposta: 47 quebras\./);
});

test('grafos: soma dos graus, Euler e Königsberg', () => {
  assert.match(t('É possível que 7 pessoas tenham, cada uma, exatamente 3 amigos entre elas?'), /impossível/);
  assert.match(t('É possível que 6 pessoas tenham, cada uma, exatamente 3 amigos entre elas?'), /é possível/);
  assert.match(t('Um grafo tem vértices de graus 3, 3, 3 e 5. É possível percorrer todas as arestas sem repetir?'), /não, é impossível/);
  assert.match(t('Um grafo tem vértices de graus 2, 2, 3 e 3. É possível percorrer todas as arestas sem repetir?'), /sim,/);
  assert.match(t('Pontes de Königsberg'), /impossível/);
});

test('jogos de estratégia: subtração (normal e misère) conferidos por programação dinâmica; Nim por XOR', () => {
  const vence = (n, k, mis) => { const w = [mis ? true : false]; /* n=0: normal -> quem joga perdeu; misère -> quem joga venceu */ for (let i = 1; i <= n; i++) { let g = false; for (let x = 1; x <= Math.min(k, i); x++) if (!w[i - x]) g = true; if (mis && i === 1) g = false; w.push(g); } return w[n]; };
  for (const [n, k] of [[21, 3], [20, 3], [12, 4], [7, 2], [30, 5]]) {
    const r1 = t('Pilha de ' + n + ' palitos, cada jogador tira de 1 a ' + k + ' palitos por vez. Quem pega o último vence. Quem tem a estratégia vencedora?');
    assert.match(r1, vence(n, k, false) ? /primeiro jogador tem estratégia vencedora/ : /segundo jogador tem estratégia vencedora/);
    const r2 = t('Pilha de ' + n + ' palitos, cada jogador tira de 1 a ' + k + ' palitos por vez. Quem pega o último perde. Quem ganha?');
    assert.match(r2, vence(n, k, true) ? /primeiro jogador tem estratégia vencedora/ : /segundo jogador tem estratégia vencedora/);
  }
  assert.match(t('Nim com pilhas de 3, 4 e 5 palitos. Quem pega o último vence. Quem tem a estratégia?'), /primeiro jogador[^]*tirar 2 da pilha 1/);
  assert.match(t('Nim com pilhas de 1, 2 e 3 palitos. Quem pega o último vence. Quem ganha?'), /segundo jogador/);
  assert.equal(t('Nim com pilhas de 3, 4 e 5 palitos. Quem pega o último perde. Quem ganha?'), null, 'misère de Nim fica para a IA');
});

test('portas lógicas: avaliação com passos, tabela, universalidade e somadores', () => {
  assert.match(t('Qual a saída de (A AND B) OR NOT C com A=1, B=0 e C=1?'), /saída = 0/);
  assert.match(t('Qual a saída de A AND NOT B com A=1 e B=0?'), /saída = 1/);
  assert.match(t('Monte a tabela-verdade de A XOR B'), /Saída 1 em 2 de 4 linhas/);
  assert.match(t('Tabela-verdade de (A NAND B) NOR C'), /Saída 1 em 1 de 8 linhas/);
  assert.match(t('Qual a saída de uma porta NAND com entradas 1 e 1?'), /\*\*0\*\*/);
  assert.match(t('Como construir um NOT, AND e OR apenas com portas NAND?'), /NAND é universal/);
  assert.match(t('Explique o meio somador'), /A XOR B/);
  assert.match(t('Explique o somador completo'), /Cout/);
  // precedência: NOT > AND > XOR > OR
  assert.match(t('Qual a saída de 1 OR 0 AND 0 com valores dados?'), /= \*\*1\*\*/);
});

test('cubo pintado e casa dos pombos generalizada', () => {
  assert.match(t('Um cubo 4x4x4 foi pintado por fora e dividido em cubinhos. Quantos cubinhos têm exatamente duas faces pintadas?'), /\*\*Resposta: 24 cubinhos com 2 faces/);
  assert.match(t('Um cubo de aresta 5 cm pintado é cortado em cubinhos de 1 cm de aresta. Quantos ficam sem nenhuma face pintada?'), /\*\*Resposta: 27 cubinhos sem nenhuma face/);
  assert.match(t('Um cubo 3x3x3 pintado e dividido em cubinhos: quantos têm três faces pintadas?'), /\*\*Resposta: 8 cubinhos com 3 faces/);
  assert.match(t('Quantas meias preciso retirar no escuro para garantir 3 da mesma cor, havendo meias de 4 cores?'), /\*\*Resposta: 9\./);
  assert.match(t('Uma urna tem 10 bolas vermelhas, 8 azuis e 5 verdes. Quantas bolas devo retirar para garantir pelo menos uma de cada cor?'), /\*\*Resposta: 19 retiradas/);
  assert.match(t('Uma urna tem 10 bolas vermelhas, 8 azuis e 5 verdes. Quantas devo retirar para garantir 4 da mesma cor?'), /\*\*Resposta: 10 retiradas/);
});

test('não sequestra perguntas fora do escopo', () => {
  for (const q of ['A AND B é uma boa forma de escrever isso?', 'Quantos jogos tem o campeonato brasileiro?', 'Quero uma receita de bolo', 'Qual a capital do Brasil?', 'Quantos algarismos tem o número 12345?', 'Quantas pessoas moram em Boa Vista?']) assert.equal(K(q), null, q);
  assert.equal(K(''), null);
  assert.equal(K('x'.repeat(2000)), null);
});

test('convive com as pegadinhas: o que lgz já resolve continua dando a mesma resposta', () => {
  const a = Z('Quantas meias preciso retirar para garantir um par, havendo meias de 4 cores?');
  const b = K('Quantas meias preciso retirar para garantir um par, havendo meias de 4 cores?');
  if (a && b) assert.match(b.texto, /\*\*Resposta: 5\./);
});

test('ligação no app e no build; a ajuda existe', () => {
  assert.match(readFileSync(new URL('../client/paulus.mjs', import.meta.url), 'utf8'), /lgkResponder\(t\)/);
  assert.match(readFileSync(new URL('../scripts/build.mjs', import.meta.url), 'utf8'), /shared\/logica-estrategia\.mjs/);
  assert.match(lgkAjudaTexto(), /portas lógicas/);
});

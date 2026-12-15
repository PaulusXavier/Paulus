import test from 'node:test';
import assert from 'node:assert/strict';
import { lgbResponder as R, lgbQuadradoMagico, lgbConfereMagico, lgbRainhas } from '../shared/logica-busca.mjs';

const t = (q) => { const r = R(q); return r ? r.texto : null; };
const a = (q) => { const r = R(q); return r ? r.analise : null; };

test('criptoaritmética: SEND + MORE = MONEY tem solução única', () => {
  const x = t('Resolva a criptoaritmética SEND + MORE = MONEY');
  assert.match(x, /Solução única/);
  assert.match(x, /D = 7, E = 5, M = 1, N = 6, O = 0, R = 8, S = 9, Y = 2/);
  assert.match(x, /9567 \+ 1085 = 10652/);
  assert.equal(a('SEND + MORE = MONEY'), 'logica-cripto');
});
test('criptoaritmética: sem solução, subtração e não sequestra álgebra', () => {
  assert.match(t('AA + BB = CCC, cada letra é um dígito'), /soluç|Solução|Não tem/);
  assert.match(t('AB + AB = ABC'), /Não tem solução|Solução|soluções/);
  assert.equal(R('a + b = c, qual o valor?'), null);
  assert.equal(R('x + y = z'), null);
});
test('quadrado mágico: constante e construção conferida de 3 a 16', () => {
  for (let n = 3; n <= 16; n++) assert.ok(lgbQuadradoMagico(n) && lgbConfereMagico(lgbQuadradoMagico(n)), 'ordem ' + n);
  assert.match(t('Qual a soma de cada linha de um quadrado mágico 3x3?'), /\*\*15\*\*/);
  assert.match(t('quadrado mágico de ordem 4'), /\*\*34\*\*/);
  assert.match(t('quadrado mágico de ordem 6'), /\*\*111\*\*/);
  assert.match(t('quadrado mágico 2x2'), /Não existe/);
  assert.equal(R('complete o quadrado mágico 3x3: 8, 1, 6, 3'), null);
});
test('rainhas: 8 → 92, 6 → 4, 3 → nenhuma', () => {
  assert.equal(lgbRainhas(8).total, 92);
  assert.equal(lgbRainhas(12).total, 14200);
  assert.match(t('Quantas maneiras de colocar 8 rainhas no tabuleiro sem que se ataquem?'), /\*\*92 soluções\*\*/);
  assert.match(t('4 rainhas no tabuleiro sem se atacarem'), /\*\*2 soluções\*\*/);
  assert.match(t('3 rainhas no tabuleiro sem se atacarem'), /Não tem solução/);
  assert.equal(R('tenho 3 rainhas na minha coleção de cartas'), null);
});
test('dominó: peças do jogo e cobertura de tabuleiro', () => {
  assert.match(t('Quantas peças tem um dominó duplo-seis?'), /\*\*28 peças\*\*/);
  assert.match(t('Qual a soma dos pontos de todas as peças de um dominó duplo-seis?'), /\*\*168 pontos\*\*/);
  assert.match(t('Dá para cobrir um tabuleiro 8x8 com peças de dominó 1x2?'), /\*\*32 peças\*\*/);
  assert.match(t('Dá para cobrir um tabuleiro 8x8 sem dois cantos opostos com dominós?'), /Não é possível/);
  assert.match(t('Cobrir um tabuleiro 5x5 com dominós 1x2?'), /ímpar/);
  assert.equal(R('jogamos dominó ontem'), null);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { lgjResponder as R } from '../shared/logica-jogos.mjs';

const t = (q) => { const r = R(q); return r ? r.texto : null; };
const a = (q) => { const r = R(q); return r ? r.analise : null; };

test('jarras: 5 e 3 litros, medir 4 em 6 passos', () => {
  assert.match(t('Tenho uma jarra de 5 litros e outra de 3 litros. Como medir exatamente 4 litros?'), /6 passos/);
  assert.equal(a('Tenho uma jarra de 5 litros e outra de 3 litros. Como medir exatamente 4 litros?'), 'logica-jarras');
});
test('jarras: impossível pelo mdc e por tamanho', () => {
  assert.match(t('Com jarras de 6 e 4 litros, como obter 5 litros?'), /mdc\(6, 4\) = 2/);
  assert.match(t('Com jarras de 6 e 4 litros, como obter 9 litros?'), /maior que a maior jarra/);
});
test('lobo, cabra e repolho: 7 travessias, cabra primeiro', () => {
  const x = t('Um fazendeiro precisa atravessar o rio com um lobo, uma cabra e um repolho num barco');
  assert.match(x, /7 travessias/);
  assert.match(x, /1\. O fazendeiro leva a cabra/);
});
test('missionários e canibais: 3x3 em 11, 4x4 impossível, barco de 3 lugares resolve 4x4', () => {
  assert.match(t('3 missionários e 3 canibais, barco de 2 lugares, atravessar o rio'), /11 travessias/);
  assert.match(t('4 missionários e 4 canibais, barco de 2 lugares, atravessar o rio'), /Não tem solução/);
  assert.match(t('4 missionários e 4 canibais, barco de 3 lugares, atravessar o rio'), /Menor solução/);
});
test('Torre de Hanói: 2^n − 1 e lista até 5 discos', () => {
  assert.match(t('Torre de Hanói com 3 discos'), /= 7\*\*/);
  assert.match(t('Torre de Hanói com 3 discos'), /7\. disco 1: A → C/);
  assert.match(t('torre de hanoi com 10 discos'), /1\.023/);
  assert.doesNotMatch(t('torre de hanoi com 10 discos'), /1\. disco/);
});
test('moeda falsa: 9 moedas sabendo (2), 12 sem saber (3), 13 sem saber (4)', () => {
  assert.match(t('Tenho 9 moedas, uma falsa mais leve, balança. Quantas pesagens?'), /\*\*2 pesagens\*\*/);
  assert.match(t('12 moedas, uma é falsa, não sei se é mais leve ou mais pesada, balança de dois pratos'), /\*\*3 pesagens\*\*/);
  assert.match(t('13 moedas, uma é falsa, não sei se é mais leve ou mais pesada, balança de dois pratos'), /\*\*4 pesagens\*\*/);
});
test('sudoku: resolve, única, contradição e contagem errada', () => {
  const puz = '530070000600195000098000060800060003400803001700020006060000280000419005000080079';
  const x = t('Resolva este sudoku: ' + puz);
  assert.match(x, /5 3 4 \| 6 7 8 \| 9 1 2/);
  assert.match(x, /única/);
  assert.match(t('sudoku ' + '55' + puz.slice(2)), /já se contradizem/);
  assert.match(t('sudoku ' + puz.slice(1)), /81 células/);
});
test('orientação: absoluta e relativa', () => {
  assert.match(t('Andei 5 km ao norte, 3 km a leste e 2 km ao sul. A que distância estou do ponto de partida?'), /4,24 km/);
  const r = t('Estou voltado para o norte. Andei 3 m em frente, virei à direita, andei 4 m. A que distância estou do início?');
  assert.match(r, /\*\*5 m\*\*/);
  assert.match(r, /voltado para o \*\*leste\*\*/);
  assert.match(t('Andei 4 m ao norte e 4 m ao sul. Onde estou?'), /voltou ao ponto de partida/);
});
test('não sequestra conversa comum', () => {
  for (const q of ['Qual a capital de Roraima? onde fica', 'Como funciona a hanói da vida?', 'Preciso de 12 moedas de um real', 'Quero uma jarra de 5 litros', 'Fui 2 vezes ao CRAS, onde fica o CREAS?', 'resolva meu problema', 'Tenho 3 jarras em casa e quero 4 litros de água']) assert.equal(R(q), null, q);
});

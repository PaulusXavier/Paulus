import test from 'node:test';
import assert from 'node:assert/strict';
import { lgzResponder as R } from '../shared/logica-pegadinhas.mjs';
const t = q => R(q)?.texto ?? null;
test('casa dos pombos: meses e categorias de meias', () => {
  assert.match(t('Em uma sala com 13 pessoas, prove que duas fazem aniversário no mesmo mês'), /12 meses e 13 pessoas/);
  assert.match(t('Quantas meias preciso tirar no escuro para garantir um par, se há meias de 4 cores?'), /\*\*5\*\*/);
});
test('Monty Hall e teste de Wason', () => {
  assert.match(t('Monty Hall: devo trocar de porta?'), /Trocar é melhor/);
  assert.match(t('Cartas E K 4 7. Se uma carta tem vogal, o outro lado tem número par. Quais virar?'), /E\*\* e \*\*7/);
});
test('dias relativos e ângulo do relógio', () => {
  assert.match(t('Hoje é terça-feira. Que dia da semana será daqui a 100 dias?'), /quinta-feira/);
  assert.match(t('Qual o ângulo entre os ponteiros às 3h40?'), /130°/);
});
test('contagens combinatórias e problema de idades', () => {
  assert.match(t('Em um grupo de 5 pessoas, quantos apertos de mão acontecem se todos se cumprimentam?'), /\*\*10\*\* apertos/);
  assert.match(t('Quantas diagonais tem um polígono de 12 lados?'), /\*\*54\*\* diagonais/);
  assert.match(t('Um pai tem 3 vezes a idade do filho; daqui a 10 anos terá o dobro. Quais as idades?'), /Filho: 10 anos; pai: 30 anos/);
});
test('não sequestra perguntas fora do escopo', () => {
  assert.equal(R('Qual a capital de Roraima?'), null);
  assert.equal(R('Me explique lógica proposicional'), null);
});

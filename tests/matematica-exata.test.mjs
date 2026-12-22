import test from 'node:test';
import assert from 'node:assert/strict';
import { mexResponder } from '../shared/matematica-exata.mjs';

const casos = [
  ['resolva o sistema x+y+z=6, x-y=0, z-x=2', /x = 4\/3[\s\S]*y = 4\/3[\s\S]*z = 10\/3/],
  ['resolva o sistema x+y=1 e x+y=2', /impossível/],
  ['quanto é 1/2 + 1/3 + 1/6?', /= 1\*\*/],
  ['some 1/2 + 1/3 + 1/6', /= 1\*\*/],
  ['desvio padrão de 2,4,4,4,5,5,7,9', /populacional:\*\* 2\n/],
  ['qual a média, moda e mediana de 3, 5, 5, 8, 9', /Média:\*\* 6[\s\S]*Mediana:\*\* 5[\s\S]*Moda:\*\* 5/],
  ['converta 0,333... em fração', /\*\*1\/3\*\*/],
  ['0,1(6) em fração', /\*\*1\/6\*\*/],
  ['quanto é 2^100', /1267650600228229401496703205376/],
  ['quanto é 25!', /15511210043330985984000000/],
  ['quanto é 5^-2', /1\/25/],
  ['expanda (x+2)^3', /x\^3 \+ 6x\^2 \+ 12x \+ 8/],
  ['fatore x^2 - 9', /\(x - 3\)\(x \+ 3\)|\(x \+ 3\)\(x - 3\)/],
  ['simplifique (x^2-1)/(x-1)', /= x \+ 1\*\*/]
];
for (const [p, esperado] of casos) test('exata: ' + p, () => assert.match(mexResponder(p)?.texto || '', esperado));

test('exata: não toma o que não é dela', () => {
  for (const p of ['quanto é 2 + 2', 'média de idade das famílias', 'simplifique o texto', 'fatore 360', '12/10/2026', 'resolva x^2 - 5x + 6 = 0']) assert.equal(mexResponder(p), null, p);
});

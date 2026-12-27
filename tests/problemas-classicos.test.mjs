import test from 'node:test';
import assert from 'node:assert/strict';
import { problemasClassicosResponder as r } from '../shared/problemas-classicos.mjs';

test('problemas clássicos', () => {
  const casos = [['a média de 5 notas é 7. quatro são 6, 8, 5 e 9. qual a quinta?', 'falta: 7'], ['quantas comissões de 3 pessoas posso formar com 10', '120'],
    ['soma dos 100 primeiros números naturais', '5.050'], ['quantas diagonais tem um decágono', '35'], ['quantos zeros tem no final de 100 fatorial?', '24 zeros'],
    ['quantos apertos de mão acontecem entre 12 pessoas?', '66'], ['quantas pessoas preciso para garantir que duas façam aniversário no mesmo mês?', '13'],
    ['qual o mínimo de meias para garantir um par se há 3 cores?', '4 meias'], ['se hoje é sábado, que dia será daqui a 100 dias?', 'segunda'],
    ['qual o menor ângulo entre os ponteiros do relógio às 3:30?', '75°'], ['a soma de dois números é 30 e a diferença é 4. quais são?', '17 e 13'],
    ['o dobro de um número mais 5 é 25. qual é o número?', 'é 10'], ['uma torneira enche um tanque em 6 horas e outra em 3 horas. juntas, em quanto tempo enchem?', '2 horas'],
    ['divida 1200 em partes proporcionais a 2, 3 e 5', '240 · 360 · 600'], ['um capital de 2000 rendeu 300 de juros simples em 5 meses. qual a taxa?', '3% ao mês'],
    ['misturando 2 litros de suco a 30% com 3 litros a 50%, qual a concentração?', '42%'],
    ['em uma sala de 40 pessoas, 25 gostam de café, 20 de chá e 10 dos dois. quantas não gostam de nenhum?', 'nenhum: 5'], ['negação de todo gato é preto', 'algum gato não é preto']];
  for (const [q, e] of casos) assert.ok(r(q)?.texto.includes(e), q);
  assert.equal(r('quantas famílias tem no bairro Centro?'), null);
});

test('problemas clássicos: segunda leva', () => {
  const casos = [['soma da PA com primeiro termo 2, razão 3 e 10 termos', '155'], ['um quadrado tem perímetro 36. qual a área?', '81'],
    ['quantas comissões de 2 pessoas posso formar em um grupo de 8?', '28'], ['quantos triângulos posso formar com 7 pontos não colineares?', '35'],
    ['de quantos modos posso escolher presidente e vice entre 10 pessoas?', '90'], ['calcule a hipotenusa de catetos 6 e 8', '= 10'],
    ['quanto é a soma dos ângulos internos de um hexágono', '720'], ['um carro faz 12 km por litro. quantos litros para 300 km?', '25 litros'],
    ['se hoje é segunda, que dia foi há 45 dias?', 'sexta'], ['daqui a 5 anos terei 30. quantos anos tenho?', '25 anos'],
    ['quantos minutos tem uma semana?', '10.080'], ['numa urna há 3 bolas vermelhas e 5 azuis. qual a probabilidade de tirar vermelha?', '3/8'],
    ['a razão entre meninos e meninas é 3 para 5 e há 40 alunos. quantos meninos?', '15 meninos'],
    ['quantas pessoas preciso para garantir que 3 façam aniversário no mesmo mês?', '25'], ['qual a chance de ganhar na mega sena com um jogo de 6 números?', '50.063.860'],
    ['um bastão e uma bola custam 1,10 e o bastão custa 1 real a mais que a bola. quanto custa a bola?', '0,05']];
  for (const [q, e] of casos) assert.ok(r(q)?.texto.includes(e), q);
});

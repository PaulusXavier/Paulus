import test from 'node:test';
import assert from 'node:assert/strict';
import { resolverSimbolico as R } from '../shared/matematica-simbolica.mjs';
import { resolverMatematicaLocal as L, respostaDeMatematicaDireta as D } from '../shared/matematica-local.mjs';
import { respostaDoPedido } from '../shared/calculo-mais.mjs';

test('derivada: regras do produto, quociente, cadeia e potência variável', () => {
  assert.match(R('derivada de sen(x)*x^2').resposta, /cos\(x\)·x² \+ 2·sen\(x\)·x/);
  assert.match(R('derivada de e^(2x)').resposta, /2e\^\(2x\)/);
  assert.match(R('derivada de ln(x^2+1)').resposta, /2x\/\(x² \+ 1\)/);
  assert.match(R('derivada de x^x').resposta, /x\^x·\(ln\(x\) \+ 1\)/);
  assert.match(R('derivada de sen(x) em x = 0').resposta, /vale 1/);
  assert.equal(R('derivada de x^3 - 4x'), null);   // polinômio é da matematica-local
});
test('integral: tabela, substituição, partes, frações parciais e definida', () => {
  assert.match(R('integral de cos(x) dx').resposta, /sen\(x\) \+ C/);
  assert.match(R('integral de x*e^x').resposta, /x·e\^x − e\^x \+ C/);
  assert.match(R('integral de 2x/(x^2+1)').resposta, /ln\(x² \+ 1\) \+ C/);
  assert.match(R('integral de 1/(x^2-1)').resposta, /ln\(\|x − 1\|\)/);
  assert.match(R('integral de e^x*sen(x) dx').resposta, /\(sen\(x\) − cos\(x\)\)\/2/);
  assert.match(R('integral de 0 a pi de sen(x)').resposta, /= 2$/);
  assert.match(R('integral de 1 a e de ln(x)').resposta, /= 1$/);
  const num = R('integral de 0 a 1 de e^(x^2)');
  assert.equal(num.aproximado, true); assert.match(num.resposta, /1,4626/);
});
test('limite: 0/0 com L\'Hôpital, infinito, laterais e e', () => {
  assert.match(R('limite de (x^2-1)/(x-1) quando x tende a 1').resposta, /lim = 2/);
  assert.match(R('limite de sen(x)/x quando x tende a 0').resposta, /lim = 1/);
  assert.match(R('limite de (1-cos(x))/x^2 quando x tende a 0').resposta, /lim = 1\/2/);
  assert.match(R('lim x->infinito (1+1/x)^x').resposta, /lim = e/);
  assert.match(R('limite de (3x^2+1)/(2x^2-5) quando x tende a infinito').resposta, /3\/2/);
  assert.match(R('limite de 1/x quando x tende a 0').resposta, /não existe/);
  assert.match(R('limite de 1/x quando x tende a 0+').resposta, /\+∞/);
});
test('correções: log com base e área do triângulo por vértices', () => {
  const l = L('resolva log2(x)+log2(x-2)=3');
  assert.ok(!l || !/7\/2/.test(l.resposta));
  assert.match(respostaDoPedido('área do triângulo de vértices (0,0),(4,0),(0,3)').texto, /6/);
});
test('resposta direta só quando a mensagem começa pelo comando', () => {
  assert.ok(D('derivada de sen(x)*x^2').resolvida);
  assert.equal(D('o CRAS faz o limite de renda quando a família tende a crescer'), null);
  assert.equal(D('o que é uma derivada?'), null);
});

import { resolverEquacoes as E } from '../shared/matematica-equacoes.mjs';
test('equações: exponencial, log (raiz estranha fora), trigonométrica, módulo, raiz e racional', () => {
  assert.match(E('resolva 2^x = 32').resposta, /\{5\}/);
  assert.match(E('resolva log2(x)+log2(x-2)=3').resposta, /\{4\}/);
  assert.match(E('resolva 4^x - 3*2^x + 2 = 0').resposta, /\{0; 1\}/);
  assert.match(E('resolva 2^x = 5').resposta, /log₂\(5\)/);
  assert.match(E('resolva sen(x)=1/2').resposta, /π\/6 \+ k·2π ou x = 5π\/6 \+ k·2π/);
  assert.match(E('resolva |x-3| = 5').resposta, /\{−2; 8\}/);
  assert.match(E('resolva sqrt(x+3) = x-3').resposta, /\{6\}/);
  assert.match(E('resolva (x+1)/(x-2) = 3').resposta, /\{7\/2\}/);
});
test('inequações: intervalos com extremos exatos, polos e domínio', () => {
  assert.equal(E('resolva x^2-5x+6 < 0').resposta, 'S = ]2, 3[');
  assert.equal(E('resolva |x-3| < 5').resposta, 'S = ]−2, 8[');
  assert.equal(E('resolva (x+1)/(x-2) >= 3').resposta, 'S = ]2, 7/2]');
  assert.equal(E('resolva ln(x) > 1').resposta, 'S = ]e, +∞[');
  assert.equal(E('resolva sqrt(x-1) <= 2').resposta, 'S = [1, 5]');
  assert.equal(E('resolva 2^x < 8').resposta, 'S = ]−∞, 3[');
});
test('PA, PG e teoria dos números conferidos por conta independente', () => {
  assert.match(E('soma dos 20 primeiros termos da PA 3, 7, 11').resposta, /S20 = 820/);   // 20·(3+79)/2
  assert.match(E('o 15º termo da PA 2, 5, 8').resposta, /a15 = 44/);
  assert.match(E('soma da PG infinita 1, 1/2, 1/4').resposta, /soma infinita = 2/);
  assert.match(E('mdc de 48 e 180').resposta, /= 12/);
  assert.match(E('mmc de 12, 18 e 30').resposta, /= 180/);
  assert.match(E('phi de euler de 36').resposta, /= 12/);
  assert.match(E('7^100 mod 13').resposta, /≡ 9 /);
  assert.match(E('resolva 3x ≡ 4 mod 7').resposta, /x ≡ 6 \(mod 7\)/);
  assert.match(E('ultimo digito de 7^100').resposta, /= 1$/);
  assert.match(E('97 e primo').resposta, /é primo/);
  assert.equal(E('o CRAS atende famílias'), null);
});

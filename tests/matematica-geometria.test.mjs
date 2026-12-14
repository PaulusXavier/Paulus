import test from 'node:test';
import assert from 'node:assert/strict';
import { resolverGeometria as G } from '../shared/matematica-geometria.mjs';
import { respostaDeMatematicaDireta as D, resolverMatematicaLocal as R } from '../shared/matematica-local.mjs';

test('pontos: distância, ponto médio e reta', () => {
  assert.match(G('distância entre A(1,2) e B(4,6)').resposta, /d = 5/);
  assert.match(G('distância entre os pontos (0,0,0) e (1,2,2)').resposta, /d = 3/);
  assert.match(G('distância entre (1,1) e (2,3)').resposta, /√5/);
  assert.match(G('ponto médio de A(1,2) e B(5,8)').resposta, /\(3, 5\)/);
  assert.match(G('equação da reta que passa por A(1,2) e B(3,6)').resposta, /2x − y = 0|2x − y \+ 0|2x − y = 0/);
  assert.match(G('equação da reta que passa por A(0,1) e B(2,5)').resposta, /y = 2x \+ 1/);
  assert.match(G('reta que passa por (2,1) e (2,7)').resposta, /x = 2/);
});
test('distância ponto-reta, ponto-plano, área e circunferência', () => {
  assert.match(G('distância do ponto (1,2) à reta 3x + 4y - 5 = 0').resposta, /d = 6\/5/);
  assert.match(G('distância do ponto (1,2,3) ao plano 2x - y + 2z = 0').resposta, /d = 2\b/);
  assert.match(G('área do triângulo de vértices A(0,0), B(4,0), C(0,3)').resposta, /6 u\.a\./);
  assert.match(G('área do triângulo A(0,0), B(1,1), C(2,2)').resposta, /colineares/);
  assert.match(G('equação da circunferência de centro (1,2) e raio 3').resposta, /x² \+ y² − 2x − 4y − 4 = 0/);
  assert.match(G('centro e raio de x^2 + y^2 - 4x + 6y - 12 = 0').resposta, /C = \(2, −3\), r = 5/);
});
test('vetores', () => {
  assert.match(G('produto escalar de (1,2,3) e (4,5,6)').resposta, /32/);
  assert.match(G('produto vetorial de (1,0,0) e (0,1,0)').resposta, /\(0, 0, 1\)/);
  assert.match(G('produto misto de (1,0,0), (0,1,0) e (0,0,2)').resposta, /= 2/);
  assert.match(G('ângulo entre os vetores (1,0) e (1,1)').resposta, /45°/);
  assert.match(G('módulo do vetor (3,4)').resposta, /= 5/);
  assert.match(G('projeção de (3,4) sobre (1,0)').resposta, /\(3, 0\)/);
});
test('autovalores e autovetores', () => {
  assert.match(G('autovalores de [[2,1],[1,2]]').resposta, /autovalores: 3; 1/);
  assert.match(G('autovalores de [[0,-1],[1,0]]').resposta, /\+ 1i; .* − 1i|i/);
  const r = G('autovalores e autovetores da matriz [[2,0,0],[0,3,4],[0,4,9]]');
  assert.match(r.resposta, /1/); assert.match(r.resposta, /11/); assert.doesNotMatch(r.conferencia, /DIVERGE|✗/);
  assert.equal(G('autovalores de [[1,2],[3,4]]').aproximado, true);
});
test('Maclaurin e EDO', () => {
  assert.match(G('série de Maclaurin de e^x até o grau 4').resposta, /1 \+ x \+ 1\/2·x² \+ 1\/6·x³ \+ 1\/24·x⁴/);
  assert.match(G('série de Maclaurin de sen(x)').resposta, /x − 1\/6·x³ \+ 1\/120·x⁵/);
  assert.match(G("y'' - 3y' + 2y = 0").resposta, /e\^\(2x\).*e\^\(x\)/);
  assert.match(G("y'' + 4y = 0").resposta, /cos\(2x\).*sen\(2x\)/);
  assert.match(G("y'' - 2y' + y = 0").resposta, /C₁ \+ C₂·x/);
  assert.match(G("y' = 3y").resposta, /e\^\(3x\)/);
});
test('integração: pedido direto e sem falso positivo', () => {
  assert.match(D('distância entre A(1,2) e B(4,6)').texto, /d = 5/);
  assert.match(R('produto escalar de (1,2) e (3,4)').resposta, /11/);
  assert.equal(G('o CRAS atende a família (renda 3200, 4 pessoas)?'), null);
  assert.equal(G('quanto é 2+2?'), null);
});

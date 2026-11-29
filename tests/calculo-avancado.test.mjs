import test from 'node:test';
import assert from 'node:assert/strict';
import { resolverAvancado } from '../shared/calculo-avancado.mjs';
import { contasDoPedido, respostaDoPedido } from '../shared/calculo-mais.mjs';

const txt = (q) => { const r = resolverAvancado(q); assert.ok(r, 'sem resultado: ' + q); return r.itens.map((i) => i.texto).join(' | '); };
const val = (q, k) => resolverAvancado(q).itens[k].valor;

// Valores de referência conferidos com scipy.
test('testes t: Welch, Student, pareado e uma amostra', () => {
  assert.match(txt('teste t de amostras independentes: 5,6,7,8,9 vs 7,8,9,10,12'), /t\(7,71\) = -1,976; p = 0,085/);
  assert.match(txt('teste t de amostras independentes: 5,6,7,8,9 vs 7,8,9,10,12'), /p = 0,0836/);
  assert.match(txt('teste t pareado antes 10,12,9,14,11 depois 12,15,10,15,14'), /t\(4\) = -4,472; p = 0,0111/);
  assert.match(txt('teste t média 52 dp 10 n 30 contra 50'), /t\(29\) = 1,095; p = 0,2823/);
});
test('qui-quadrado, Fisher, ANOVA e IC de proporção', () => {
  assert.match(txt('qui quadrado [[10,20],[30,25]]'), /χ²\(1, n = 85\) = 3,506; p = 0,0612/);
  assert.match(txt('qui quadrado tabela 2x2: 8 2 1 5'), /p = 0,035/);
  assert.match(txt('qui quadrado aderência observado 18,22,30 esperado 20,20,30'), /p = 0,8187/);
  assert.match(txt('anova 5,6,7,6 vs 8,9,9,10 vs 4,5,5,6'), /F\(2; 9\) = 26; p = 0,0002/);
  assert.match(txt('intervalo de confiança 45 de 100'), /\[35,61; 54,76\]/);
  assert.match(txt('intervalo de confiança 45 de 100'), /\[35,03; 55,27\]/);
});
test('correlação e regressão', () => {
  assert.match(txt('correlação entre 1,2,3,4,5 e 2,4,5,4,5'), /r = 0,7746.*p = 0,124/);
  assert.match(txt('regressão linear x 1,2,3,4,5 y 2,4,5,4,5 prever y para x = 6'), /y = 2,2 \+ 0,6/);
  assert.match(txt('tendência 10,12,15,17,20 próximos 2 períodos'), /22,3; 24,8/);
});
test('distribuições e valores críticos', () => {
  assert.match(txt('valor crítico t gl 10 confiança 95%'), /2,2281/);
  assert.match(txt('qui quadrado crítico gl 3 alfa 0,05'), /7,8147/);
  assert.match(txt('F crítico gl 2 e 10 alfa 0,05'), /4,1028/);
  assert.match(txt('p valor qui quadrado 7,8 gl 3'), /p = 0,0503/);
  assert.match(txt('z = 1,96'), /0,975/);
  assert.match(txt('normal média 100 dp 15 entre 85 e 115'), /0,68269/);
  assert.match(txt('QI 130'), /97,7/);
  assert.ok(Math.abs(val('binomial n=10 p=0,5 k=3', 0) - 0.1171875) < 1e-9);
  assert.ok(Math.abs(val('poisson lambda 3 k 2', 0) - 0.2240418) < 1e-6);
});
test('epidemiologia e psicometria', () => {
  assert.match(txt('sensibilidade vp 90 fp 20 fn 10 vn 180'), /VPP 81,82%; VPN 94,74%/);
  assert.match(txt('risco relativo [[30,70],[15,85]]'), /2; IC 95% \[1,149; 3,482\]/);
  assert.match(txt('spearman brown confiabilidade 0,7 dobrar o teste'), /0,8235/);
  assert.match(txt('erro padrão de medida dp 15 confiabilidade 0,9'), /4,7434/);
  assert.match(txt('índice de mudança confiável pré 30 pós 18 dp 8 confiabilidade 0,85'), /RCI = -2,739/);
  assert.match(txt('d de cohen média 20 dp 5 n 30 vs média 15 dp 6 n 30'), /0,905/);
});
test('finanças, séries e vetores', () => {
  assert.ok(Math.abs(val('tabela price 10000 em 12 meses a 2% ao mês', 0) - 945.5959662) < 1e-5);
  assert.match(txt('sac 12000 6 parcelas 1,5%'), /2\.180/);
  assert.match(txt('tir de -1000, 300, 400, 500'), /8,896%/);
  assert.match(txt('vpl taxa 10% -1000 300 400 500'), /-21,04/);
  assert.match(txt('cagr de 100 para 200 em 5 anos'), /14,87%/);
  assert.match(txt('média móvel 1,3,5,7,9,11 janela 3'), /3; 5; 7; 9/);
  assert.match(txt('produto vetorial (1,2,3) x (4,5,6)'), /-3; 6; -3/);
  assert.match(txt('ângulo entre vetores (1,0) e (0,1)'), /90°/);
  assert.match(txt('outliers de 10, 12, 11, 13, 12, 45, 11, 10'), /extremos.*45|45/);
});
test('integração: respostaDoPedido responde no aparelho; texto comum não é capturado', () => {
  const r = respostaDoPedido('teste t pareado antes 10,12,9,14,11 depois 12,15,10,15,14');
  assert.ok(r && /t\(4\)/.test(r.texto));
  assert.equal(resolverAvancado('bom dia, tudo bem?'), null);
  assert.equal(resolverAvancado('quanto é 15% de 1200?'), null);
  assert.ok(contasDoPedido('quanto é 15% de 1200?'));
  assert.equal(resolverAvancado('posso incluir no BPC uma família com 3 pessoas, intervalo de confiança 45 de 100?').soConta, false);
});

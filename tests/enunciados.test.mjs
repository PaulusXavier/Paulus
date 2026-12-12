import test from 'node:test';
import assert from 'node:assert/strict';
import { enzNormalizar } from '../shared/enunciados.mjs';
import { respostaDoPedido, contasDoPedido } from '../shared/calculo-mais.mjs';

const r = (q) => { const x = respostaDoPedido(q); assert.ok(x, 'sem resposta direta: ' + q); return x.texto; };
const nada = (q) => assert.equal(respostaDoPedido(q), null, 'não devia responder sozinho: ' + q);

test('número por extenso vira algarismo; artigo, "por cento" e pontuação ficam', () => {
  assert.equal(enzNormalizar('trinta por cento de oitocentos e cinquenta'), '30 por cento de 850');
  assert.equal(enzNormalizar('dois mil e vinte e seis dividido por dois'), '2026 dividido por 2');
  assert.equal(enzNormalizar('vinte e um mil e quinhentos'), '21500');
  assert.equal(enzNormalizar('cento e vinte'), '120');
  assert.equal(enzNormalizar('dois milhoes'), '2000000');
  assert.equal(enzNormalizar('2 milhoes e 3 mil'), '2000000 e 3000');
  assert.equal(enzNormalizar('um produto custava'), 'um produto custava');
  assert.equal(enzNormalizar('dois tres'), '2 3');
  assert.equal(enzNormalizar('quatro e cinco'), '4 e 5');
  assert.equal(enzNormalizar('vinte, trinta'), '20, 30');
});

test('aritmética com número por extenso responde direto', () => {
  assert.match(r('trinta por cento de oitocentos e cinquenta'), /255/);
  assert.match(r('duzentos e cinquenta mais trezentos'), /550/);
  assert.match(r('dois mil e vinte e seis dividido por dois'), /1\.013/);
});

test('variação percentual escrita em frase', () => {
  assert.match(r('o produto custava 80 e passou a custar 92, qual o aumento percentual?'), /\+15%.*aumento de 12/);
  assert.match(r('antes custava 200, agora custa 150, qual foi a redução em porcentagem?'), /-25%.*redução/);
  assert.match(r('hoje custa 92, antes custava 80, qual o aumento percentual?'), /\+15%/);
  nada('o produto custava 80 e passou a custar 92');
});

test('juros: composto por padrão (e diz), simples quando pedido, taxa e prazo em unidades diferentes', () => {
  const c = r('juros compostos: capital 5000, taxa 2% ao mês, 18 meses');
  assert.match(c, /R\$ 7\.141,23/); assert.match(c, /R\$ 2\.141,23/);
  assert.match(r('juros simples: capital 1000, taxa 12% ao ano, 6 meses'), /R\$ 1\.060/);
  assert.match(r('apliquei 2000 a 1% ao mês por 2 anos, quanto rende de juros?'), /compostos/);
  assert.match(r('juros compostos capital 1000 taxa 10% ao ano por 2 anos'), /R\$ 1\.210/);
});

test('média, mediana e desvio padrão de uma lista; velocidade não é "média" de lista', () => {
  const t = r('média, mediana e desvio padrão de 4, 8, 15, 16, 23, 42');
  assert.match(t, /média: 108 ÷ 6 = 18/); assert.match(t, /mediana.* = 15,5/);
  assert.match(t, /amostral.* 13,4907/); assert.match(t, /populacional.* 12,3153/);
  assert.match(r('moda e amplitude de 2, 3, 3, 7'), /moda.*3/);
  assert.match(r('velocidade média: 120 km em 1h30'), /80 km\/h/);
});

test('velocidade, distância e tempo', () => {
  assert.match(r('velocidade média: 120 km em 1h30'), /= 80 km\/h/);
  assert.match(r('percorri 150 km em 2 horas, qual a velocidade média?'), /75 km\/h/);
  assert.match(r('um carro a 80 km/h durante 2h30 percorre quantos km?'), /200 km/);
  assert.match(r('quanto tempo para percorrer 240 km a 80 km/h?'), /3 h/);
});

test('contagem: fila, círculo, arranjo e anagramas; combinação (escolha) não é permutação', () => {
  assert.match(r('de quantas maneiras 5 pessoas podem sentar em fila'), /120/);
  assert.match(r('de quantas maneiras 5 pessoas podem sentar em uma mesa redonda'), /24/);
  assert.match(r('de quantas maneiras 10 pessoas disputam os 3 lugares do pódio'), /720/);
  assert.match(r('quantos anagramas tem a palavra BRASIL'), /720/);
  assert.match(r('quantos anagramas tem a palavra ARARA'), /= 10/);
  assert.match(r('quanto é 7 fatorial dividido por 5 fatorial'), /= 42/);
  assert.doesNotMatch(String((respostaDoPedido('de quantas maneiras posso escolher 3 pessoas entre 10 para uma comissão') || {}).texto), /permutação/);
});

test('progressão aritmética e geométrica', () => {
  assert.match(r('progressão aritmética a1=3 razão 4, soma dos 20 primeiros'), /= 820/);
  assert.match(r('PA com primeiro termo 3 e razão 4, qual o termo 20?'), /= 79/);
  assert.match(r('progressão geométrica a1=2 razão 3, soma dos 5 primeiros'), /= 242/);
});

test('raízes de polinômio de grau 3 e 4 com raízes racionais, conferidas por substituição exata', () => {
  const t = r('raízes de x^3 - 6x^2 + 11x - 6');
  for (const x of ['x = 1', 'x = 2', 'x = 3']) assert.match(t, new RegExp(x));
  assert.match(r('raízes de x^3 - 2x^2 - x + 2'), /x = 1.*x = -1.*x = 2|x = 2.*x = -1|x = -1/);
  assert.match(r('raízes de x^4 - 5x^2 + 4'), /x = 1/);
  nada('raízes de x^3 - 2');
});

test('probabilidade: soma de dados, baralho e moeda, em fração exata', () => {
  assert.match(r('probabilidade de sair soma 7 em dois dados'), /1\/6 ≈ 16,67%/);
  assert.match(r('probabilidade de soma maior ou igual a 10 em dois dados'), /6\/36|1\/6/);
  assert.match(r('probabilidade de tirar dois ases seguidos em um baralho sem reposição'), /1\/221 ≈ 0,45%/);
  assert.match(r('probabilidade de tirar uma carta de copas no baralho'), /13\/52|1\/4 ≈ 25%/);
  assert.match(r('probabilidade de 3 caras seguidas numa moeda'), /1\/8/);
});

test('regra de três em frase: inversa, direta e composta', () => {
  assert.match(r('3 pedreiros constroem um muro em 12 dias, quantos dias para 4 pedreiros?'), /inversa.* 9 dias/);
  assert.match(r('em 3 horas percorre 150 km, quanto em 5 horas?'), /direta.* 250 km/);
  assert.match(r('se 2 kg de arroz custam 14 reais, quanto custam 5 kg?'), /direta.* 35 reais/);
  assert.match(r('se 5 máquinas fazem 5 peças em 5 minutos, quanto tempo 100 máquinas levam para fazer 100 peças?'), /composta.* 5 minutos/);
  nada('3 gatos comem 12 peixes, quantos peixes comem 4 cachorros?');
});

test('renda per capita e fração do salário mínimo em frase', () => {
  assert.match(r('minha renda é 2400 e somos 4 na casa, qual a renda per capita?'), /R\$ 600/);
  assert.match(r('renda da família 1800, somos 3 pessoas, salário mínimo 1621, qual a renda per capita?'), /R\$ 600.*0,37/s);
  assert.match(r('salário mínimo 1621, qual meio salário mínimo?'), /R\$ 810,50/);
});

test('mmc e mdc juntos', () => {
  const t = r('mmc e mdc de 12 e 18');
  assert.match(t, /mmc.* = 36/); assert.match(t, /mdc.* = 6/);
});

test('o que já funcionava continua igual e conversa de trabalho não vira conta', () => {
  assert.match(r('18% de 2450'), /441/);
  assert.match(r('7!/5!'), /42/);
  assert.match(r('mediana de 3, 5 e 9'), /= 5/);
  for (const q of ['tenho um cliente com dois filhos e três netos, o que fazer?', 'quanto tempo dura o acompanhamento familiar?', 'quantas maneiras de acolher uma família?',
    'o que é um problema de juros?', 'renda per capita de 3200 / 4, posso incluir no BPC?', 'a família tem cinco filhos e a renda é baixa, posso orientar?']) nada(q);
});

test('o mesmo resultado serve ao cliente: contasDoPedido devolve origem e itens', () => {
  const c = contasDoPedido('trinta por cento de oitocentos e cinquenta');
  assert.equal(c.origem, 'aritmetica'); assert.equal(c.soConta, true);
  const e = contasDoPedido('3 pedreiros constroem um muro em 12 dias, quantos dias para 4 pedreiros?');
  assert.equal(e.origem, 'especial'); assert.equal(e.itens[0].valor, 9);
});

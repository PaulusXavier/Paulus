import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { rmxResponder as R } from '../shared/raciocinio-mais.mjs';
import { temDadoPessoal } from '../shared/pii.mjs';
import { juntar } from '../scripts/build.mjs';

const CASOS = [
  ['a metade de um número somada com 8 é 20, que número é esse?', /número é 24/],
  ['a soma de um número com o seu dobro é 45', /número é 15/],
  ['o triplo de um número menos 4 é igual a 20', /número é 8/],
  ['um número somado ao seu triplo dá 48', /número é 12/],
  ['qual número somado a 15 dá 42?', /número é 27/],
  ['um número dividido por 4 dá 12', /número é 48/],
  ['a soma de dois números pares consecutivos é 54', /26, 28/],
  ['a soma de três números consecutivos é 72, quais são?', /23, 24, 25/],
  ['a soma de dois números ímpares consecutivos é 54', /Não existe/],
  ['a soma de dois números é 15 e o produto é 56', /8 e 7/],
  ['a diferença entre dois números é 8 e o produto é 65', /13 e 5/],
  ['em uma fazenda há galinhas e coelhos, 30 cabeças e 86 patas. quantos coelhos?', /coelhos: 13/],
  ['daqui a 5 anos terei o dobro da idade que tinha há 10 anos. quantos anos tenho?', /25 anos/],
  ['um quadrado tem área 49, qual o perímetro?', /Perímetro = 28/],
  ['o perímetro de um retângulo é 36 e o comprimento é o dobro da largura. qual a área?', /Área = 72/],
  ['a média de 5 números é 12. quatro deles são 8, 10, 14 e 15. qual o quinto?', /falta é 13/],
  ['quanto é 30% de desconto em 250?', /R\$ 175/],
  ['um salário de 1500 teve aumento de 8%, qual o novo valor?', /1\.620/],
  ['qual porcentagem 45 é de 180?', /25%/],
  ['dois aumentos sucessivos de 10% equivalem a quanto?', /21%/],
  ['três amigos dividem uma conta de 180 com 10% de gorjeta, quanto cada um paga?', /R\$ 66/],
  ['se 5 canetas custam 12,50, quanto custam 8?', /R\$ 20/],
  ['um carro faz 12 km com 1 litro, gasolina a 6,29. quanto custa uma viagem de 300 km?', /157,25/],
  ['um reservatório de 1000 litros perde 25 litros por hora. em quanto tempo esvazia?', /40 horas/],
  ['a razão entre meninos e meninas é 3:5 e há 40 alunos. quantos meninos?', /meninos: 15/],
  ['quais os números primos entre 1 e 50?', /15 primos/],
  ['qual o próximo número primo depois de 100?', /101/],
  ['simplifique a fração 84/126', /2\/3/],
  ['simplifique raiz de 72', /6√2/],
  ['qual o maior: 3/7 ou 4/9?', /maior é 4\/9/],
  ['ordene 0,5; 1/3; 0,75; 2/5', /1\/3 < 2\/5 < 0,5 < 0,75/],
  ['qual dia da semana foi 07/09/1822?', /sábado/],
  ['2026 é ano bissexto?', /Não, 2026/],
  ['qual a soma dos números de 1 a 100?', /5\.050/],
  ['escreva 2026 em algarismos romanos', /MMXXVI/],
  ['quanto é 10 / 0', /não existe/i],
  ['relógio marca 3:15, qual o ângulo entre os ponteiros?', /7,5°/],
  ['de quantas maneiras 6 pessoas sentam em uma mesa redonda?', /120 maneiras/],
  ['quantas comissões de 2 homens e 3 mulheres se formam com 5 homens e 6 mulheres?', /200 comissões/],
  ['uma urna tem 3 bolas vermelhas e 5 azuis. probabilidade de tirar duas vermelhas sem reposição', /3\/28/],
  ['uma urna tem 3 bolas vermelhas e 5 azuis. probabilidade de tirar uma de cada cor', /15\/28/],
  ['probabilidade de tirar um ás de um baralho', /1\/13/],
  ['numa gaveta há 10 meias pretas e 10 brancas, quantas tirar para garantir um par?', /3 meias/],
  ['três caixas: uma tem ouro. caixa 1 diz: o ouro está aqui. caixa 2 diz: o ouro não está aqui. caixa 3 diz: o ouro não está na caixa 1. só uma frase é verdadeira. onde está o ouro?', /caixa 2/],
  ['A diz: B é mentiroso. B diz: A e C são do mesmo tipo. C diz: eu sou verdadeiro. quem mente?', /2 soluções/],
  ['se chove a rua molha. a rua está molhada. logo choveu. é válido?', /afirmação do consequente/],
  ['se estudar então passa. Não passou. Logo não estudou. é válido?', /Modus tollens/],
  ['Se chove, a rua molha. Choveu. Logo a rua molhou.', /Modus ponens/],
  ['qual o próximo: J F M A M J', /julho/],
  ['complete a sequência AZ, BY, CX', /DW/],
  ['quanto é o cubo de 4 menos 10', /= \*\*54/],
  ['qual o valor de 3x + 2 quando x = 5', /= \*\*17/],
  ['se x + 3 = 10, quanto é 2x?', /2x = 14/],
  ['quantos metros tem 2 km e 300 m', /2\.300 m/],
  ['quantos minutos são 3 horas e 45 minutos', /225 minutos/],
  ['saí às 14:35 e cheguei às 17:10, quanto tempo levou?', /2 h 35 min/],
  ['se são 22h e passam 5 horas, que horas são?', /03:00/],
  ['que horas serão daqui a 130 minutos se agora são 9:15', /11:25/],
  ['paguei 85 com uma nota de 100. qual o troco?', /R\$ 15/],
  ['quantas caixas de 12 ovos preciso para 100 ovos?', /9 caixas/],
  ['um produto custa 120 à vista ou 3 parcelas de 45. quanto pago a mais parcelado?', /R\$ 15 a mais/],
  ['uma pizza foi cortada em 8 fatias e comi 3. que fração sobrou?', /5\/8/],
  ['a idade de Ana é o triplo da de Bia. daqui a 10 anos será o dobro. quais as idades?', /Ana: 30 anos; Bia: 10/],
  ['a soma das idades de pai e filho é 50 e o pai é 30 anos mais velho. qual a idade do filho?', /filho: 10/],
  ['um número de dois algarismos cuja soma é 9 e ao inverter aumenta 27. qual é?', /número é 36/],
  ['dois trens de 100 m cada, um a 50 km/h e outro a 70 km/h em sentidos opostos, quanto tempo para se cruzarem?', /6 segundos/],
  ['três torneiras enchem em 2, 3 e 6 horas. juntas?', /### 1 h/],
  ['uma torneira enche em 4 horas e um ralo esvazia em 6. com os dois abertos, quanto tempo?', /12 horas/],
  ['de quantas formas posso formar senha com 3 letras e 4 números', /175\.760\.000/],
  ['qual polígono tem 27 diagonais', /9 lados/],
  ['probabilidade de sair pelo menos uma cara em 3 lançamentos', /7\/8/],
  ['qual número falta: 2, 4, _, 8, 10', /Falta 6/],
  ['qual o número que não pertence: 2, 4, 6, 9, 10', /intruso é 9/],
  ['2 está para 4 assim como 5 está para?', /### 10/],
  ['o que é uma tautologia?', /todas as linhas/],
  ['quando "p ou q" é falso?', /só quando p e q são falsas/],
  ['negação de "pelo menos um aluno faltou"', /Nenhum aluno faltou/],
  ['é verdade que se a então b, se b então c, logo se c então a?', /Não é válido/],
  ['se todos os gatos são felinos e Tom é um gato, o que se conclui?', /Tom é felino/],
  ['daqui a 3 dias será domingo. que dia foi ontem?', /quarta-feira/],
  ['uma mãe tem 4 filhas e cada filha tem um irmão. quantos filhos ela tem?', /5 filhos/],
  ['um pastor tem 17 ovelhas e todas menos 9 morrem. quantas sobram?', /Sobram 9/],
  ['se divido 30 por meio e somo 10, quanto dá?', /### 70/],
  ['quanto é 123456789 x 987654321', /121932631112635269/]
];

test('raciocínio em palavras: cada caso dá a resposta conferida à mão', () => {
  for (const [q, re] of CASOS) { const r = R(q); assert.ok(r, q); assert.match(r.texto, re, q); }
});

test('raciocínio em palavras: cala quando não leu a pergunta inteira ou o assunto é outro', () => {
  for (const q of ['oi', 'quando vence a água?', 'o dobro de um número é importante para a matemática?', 'a soma de um número com 5 é 12 e o outro é o triplo, e depois?',
    'a média de 5 números é 12. três deles são 8, 10 e 14. qual o quinto?', 'qual o CRAS do bairro Centenário?', 'simplifique esse texto', 'quanto é 2 x 3',
    'se chover, leve guarda-chuva. o dia está bonito. logo vamos sair.', 'três amigos dividem uma conta', 'como está o meu salário de março?']) assert.equal(R(q), null, q);
});

test('conta grande não é barrada como telefone, mas telefone e documento continuam barrados', () => {
  assert.equal(temDadoPessoal('quanto é 123456789 x 987654321'), false);
  assert.equal(temDadoPessoal('123456789 987654321'), true);
  assert.equal(temDadoPessoal('quanto é 95 99123-4567'), true);
  assert.equal(temDadoPessoal('o telefone dele é 991234567 x 2'), true);
});

test('no pacote do navegador: os erros antigos saíram (sem rede, sem IA)', async () => {
  const sandbox = { self: {}, fetch: async () => { throw new Error('sem rede'); }, TextDecoder, AbortController, setTimeout, clearTimeout, navigator: { onLine: true } };
  vm.runInNewContext(juntar(), sandbox);
  const P = sandbox.self.Paulus; P.init({ app: 'paulus' });
  for (const [q, re] of [['um quadrado tem área 49, qual o perímetro?', /= 28/], ['qual o próximo número primo depois de 100?', /101/],
    ['Maria, João e Pedro têm profissões diferentes: médico, advogado e professor. Maria não é médica. João é professor. Quem é o médico?', /Solução única[\s\S]*Pedro/],
    ['André, Bruno e Caio: um deles quebrou o vaso. André diz: foi Bruno. Bruno diz: não fui eu. Caio diz: não fui eu. Só um diz a verdade. quem quebrou?', /culpado é Caio/],
    ['A irmã do meu pai é o que minha?', /tia/]]) {
    const r = await P.perguntar(q);
    assert.equal(r.tipo, 'logica', q); assert.match(r.texto, re, q);
  }
});

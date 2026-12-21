import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lgnResponder } from '../shared/logica-natural.mjs';
import { lgcResponder } from '../shared/logica.mjs';

const diz = function (q, re) { const r = lgnResponder(q); assert.ok(r, 'sem resposta: ' + q); assert.match(r.texto, re, q); };

test('dedução com frases: sim, não e não dá para saber', () => {
  diz('Se Ana vai à festa, então Bruno vai. Se Bruno vai, então Carla não vai. Carla foi. Ana foi à festa?', /### Não:/);
  diz('Se chove, a rua molha. A rua não molhou. Choveu?', /### Não:/);
  diz('Se estudo, passo. Se passo, viajo. Estudei. Vou viajar?', /### Sim:/);
  diz('João estuda ou trabalha. Se João estuda, então passa. João não trabalha. João passa?', /### Sim:/);
  diz('Se eu correr, chego a tempo. Cheguei a tempo. Então eu corri?', /afirmação do consequente/);
  diz('Se chove, a rua molha. Não choveu. A rua molhou?', /negação do antecedente/);
});

test('todo / algum / nenhum com pergunta e com pessoa', () => {
  diz('Se todo A é B e algum B é C, posso concluir que algum A é C?', /INVÁLIDO/);
  diz('Sócrates é homem. Todo homem é mortal. Logo, Sócrates é mortal.', /VÁLIDO: a conclusão decorre/);
  diz('Todo psicólogo é humano. Maria é humana. Logo, Maria é psicóloga. É válido?', /INVÁLIDO/);
  diz('Todo cão é mamífero. Todo mamífero é animal. O que se conclui?', /∴ Todo cão é animal/);
  diz('Nenhum réptil é mamífero. Toda cobra é réptil. O que se conclui?', /Nenhum mamífero é cobra/);
});

test('negação, equivalência, desigualdade e caixas', () => {
  diz("Qual é o oposto lógico de 'alguém sabe a resposta'?", /Ninguém sabe a resposta/);
  diz("Qual é a equivalente de 'se chove então a rua molha'?", /Contrapositiva/);
  diz('Chove e faz frio. Qual a negação?', /¬p ∨ ¬q/);
  diz('Se não é verdade que nenhum gato é preto, o que se conclui?', /Algum gato é preto/);
  diz('Se A > B e B > C, então A > C?', /Sim, A > C/);
  diz('Se x > y e z > y, então x > z?', /Não dá para saber/);
  diz('Três caixas: uma tem ouro. A caixa 1 diz: o ouro está aqui. A caixa 2 diz: o ouro não está aqui. A caixa 3 diz: o ouro não está na caixa 1. Só uma diz a verdade. Onde está o ouro?', /na \*\*caixa 2\*\*/);
});

test('pegadinhas', () => {
  diz('Um caracol sobe um poço de 10 m. De dia sobe 3 m e de noite desce 2 m. Em quantos dias sai?', /8º dia/);
  diz('Numa corrida, você ultrapassa o segundo colocado. Em que posição fica?', /2º lugar/);
  diz('Um relógio atrasa 5 minutos por hora. Se foi acertado às 8h, que horas marca às 20h?', /19h00/);
  diz('Tenho 3 camisas e 4 calças. De quantas maneiras posso me vestir?', /\*\*12\*\*/);
  diz('Quantos meses têm 28 dias?', /12/);
  diz('A mãe de Maria tem cinco filhas: Lalá, Lelé, Lili, Loló e?', /\*\*Maria\*\*/);
  diz('Qual a probabilidade de tirar cara duas vezes seguidas?', /1\/4/);
});

test('um só falante e "negação disso"', () => {
  const r = lgcResponder('Numa ilha, cavaleiros sempre dizem a verdade e patifes mentem. A diz: nós dois somos patifes. O que são A e B?');
  assert.match(r.texto, /A mente; B diz a verdade/);
  assert.equal(lgcResponder('Qual a negação disso?'), null);
});

test('conversa de trabalho não vira quebra-cabeça', () => {
  for (const q of ['Se eu fosse você, iria ao médico. Você vai?', 'Se puder, me ajude. Pode ser hoje?', 'Se a família não comparecer, o que fazer? Como registrar?',
    'Se o usuário faltar, devo ligar. Ele faltou. O que faço?', 'Maria é uma boa profissional. Ela é pontual. Podemos promovê-la?', 'Todo dia é bom. Hoje é sexta. Vamos sair?',
    'Se a criança tem 6 anos, precisa de frequência escolar. A criança tem 7 anos. Precisa de frequência?', 'O Bolsa Família é um programa. O BPC é um benefício. Qual a diferença?',
    'João é usuário do CRAS. Todo usuário tem direito ao PAIF?', 'Posso concluir o prontuário se a família não voltar?']) assert.equal(lgnResponder(q), null, q);
});

test('enigma de Einstein colado inteiro, com "As pistas" sem dois-pontos, passa pelo cliente sem ser barrado como dado pessoal', async () => {
  const P = (await import('../client/paulus.mjs')).default;
  const enigma = `O Enigma de Einstein pede que você descubra quem é o dono do peixe a partir de um conjunto de 15 pistas lógicas.
O cenário
Há uma fileira de 5 casas (da 1ª à 5ª):

* Cor: amarela, azul, branca, verde, vermelha
* Nacionalidade: alemão, britânico, dinamarquês, norueguês, sueco
* Bebida: água, café, cerveja, chá, leite
* Cigarro: Blends, Bluemaster, Dunhill, Pall Mall, Prince
* Animal de estimação: cachorro, cavalo, gato, pássaros, peixe

As pistas

1. O britânico vive na casa vermelha.
2. O sueco tem um cachorro.
3. O dinamarquês toma chá.
4. O norueguês mora na primeira casa.
5. O alemão fuma Prince.
6. A casa verde fica ao lado da branca, à esquerda.
7. O morador da casa verde toma café.
8. Quem fuma Pall Mall tem pássaros.
9. O morador da casa amarela fuma Dunhill.
10. O morador da casa central toma leite.
11. Quem fuma Blends mora ao lado de quem tem um gato.
12. Quem tem um cavalo mora ao lado de quem fuma Dunhill.
13. Quem fuma Bluemaster toma cerveja.
14. Quem fuma Blends mora ao lado de quem toma água.
15. O norueguês mora ao lado da casa azul.`;
  const r = await P.perguntar(enigma);
  assert.equal(r.tipo, 'logica');
  assert.match(r.texto, /Resposta: Alemão/);
  assert.match(r.texto, /Solução única/);
  assert.equal(r.pergunta, '', 'não entra no histórico');
});

test('enigma inédito, escrito de outros jeitos: categorias em frases, sem título nas dicas e "logo antes"', async () => {
  const P = (await import('../client/paulus.mjs')).default;
  const cabeca = 'As cores são roxa, cinza e rosa\nAs frutas são manga, caju e goiaba\nOs bichos são arara, coelho e jabuti\n\n';
  const dicas = ['A casa roxa está logo antes da cinza.', 'A casa roxa está na primeira casa.', 'Na casa roxa se come manga.', 'A casa do caju fica depois da casa cinza.', 'A arara mora na casa rosa.', 'O coelho está ao lado de quem come goiaba.'];
  const pergunta = '\n\nPergunta: em que casa está o jabuti?';
  for (const corpo of ['Dicas:\n' + dicas.map((d, i) => (i + 1) + '. ' + d).join('\n'), dicas.map((d, i) => (i + 1) + '. ' + d).join('\n'), 'Pistas\n' + dicas.map((d) => '* ' + d).join('\n')]) {
    const r = await P.perguntar(cabeca + corpo + pergunta);
    assert.equal(r.tipo, 'logica', corpo);
    assert.match(r.texto, /Resposta: casa 2/);
    assert.match(r.texto, /Solução única/);
  }
});

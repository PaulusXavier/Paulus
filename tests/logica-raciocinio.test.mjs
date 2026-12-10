import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lgrResponder as R } from '../shared/logica-raciocinio.mjs';
import { lgzResponder as Z } from '../shared/logica-pegadinhas.mjs';
import { lgcResponder as C } from '../shared/logica.mjs';
import { lgsResponder as S } from '../shared/logica-sequencia.mjs';

const t = (q) => { const r = R(q); return r ? r.texto : null; };

test('anagramas: sem e com letras repetidas, começando por vogal, terminando em letra', () => {
  assert.match(t('Quantos anagramas tem a palavra CRAS?'), /\*\*24\*\*/);
  assert.match(t('Quantos anagramas tem a palavra ARARA?'), /\*\*10\*\*/);
  assert.match(t('Quantos anagramas da palavra BRASIL começam com vogal?'), /\*\*240\*\*/);
  assert.match(t('Quantos anagramas da palavra AMOR terminam com R?'), /\*\*6\*\*/);
  assert.match(t('Quantos anagramas tem a palavra "PSICOLOGIA"?'), /\*\*907\.200\*\*/);
  assert.equal(t('Quantos anagramas da palavra AMOR têm as vogais juntas?'), null);
});
test('fila, mesa redonda, cadeiras sobrando e par sempre junto', () => {
  assert.match(t('De quantas maneiras 5 pessoas podem sentar em fila?'), /\*\*120\*\*/);
  assert.match(t('De quantas maneiras 6 pessoas podem sentar em torno de uma mesa redonda?'), /Resposta: 120 maneiras/);
  assert.match(t('De quantas maneiras 4 pessoas podem sentar em 6 cadeiras?'), /\*\*360\*\*/);
  assert.match(t('De quantas maneiras 4 pessoas podem sentar em fila se Ana e Bia ficam sempre juntas?'), /\*\*12\*\*/);
  assert.equal(t('De quantas maneiras 4 pessoas podem sentar em fila se Ana não quer ficar na ponta?'), null);
});
test('comissões, duplas e cargos', () => {
  assert.match(t('Quantas comissões de 3 pessoas podem ser formadas com 8 pessoas?'), /\*\*56\*\*/);
  assert.match(t('Quantas duplas podem ser formadas com 7 pessoas?'), /\*\*21\*\*/);
  assert.match(t('Uma comissão de 3 pessoas com presidente, vice e tesoureiro entre 8 pessoas: quantas maneiras?'), /\*\*336\*\*/);
  assert.equal(t('Quantas comissões de 3 pessoas com pelo menos uma mulher podem ser formadas com 8 pessoas?'), null);
});
test('números e senhas', () => {
  assert.match(t('Quantos números de 3 algarismos distintos existem?'), /\*\*648\*\*/);
  assert.match(t('Quantos números de 4 algarismos existem?'), /\*\*9\.000\*\*/);
  assert.match(t('Quantas senhas de 3 letras sem repetição existem?'), /\*\*15\.600\*\*/);
  assert.equal(t('Quantos números pares de 3 algarismos existem?'), null);
});
test('probabilidade: dado, dois dados, moeda e urna', () => {
  assert.match(t('Qual a probabilidade de sair um número par ao lançar um dado?'), /1\/2/);
  assert.match(t('Qual a probabilidade de a soma ser 7 ao lançar dois dados?'), /1\/6/);
  assert.match(t('Qual a probabilidade de obter pelo menos uma cara em 4 lançamentos de uma moeda?'), /15\/16/);
  assert.match(t('Qual a probabilidade de exatamente 2 caras em 5 lançamentos de uma moeda?'), /5\/16/);
  assert.match(t('Uma urna tem 5 bolas vermelhas e 3 azuis. Duas bolas são retiradas sem reposição. Qual a probabilidade de ambas serem vermelhas?'), /5\/14/);
  assert.match(t('Uma urna tem 5 bolas vermelhas e 3 azuis. Duas bolas são retiradas com reposição. Qual a probabilidade de ambas serem vermelhas?'), /25\/64/);
  assert.equal(t('Uma urna tem 5 bolas vermelhas e 3 azuis. Duas bolas são retiradas. Qual a probabilidade de ambas serem vermelhas?'), null, 'sem dizer se repõe, quem responde é a IA');
  assert.equal(t('Qual a probabilidade de chover amanhã?'), null);
});
test('equações de cabeça: soma e diferença, idades, tijolo, taco e bola', () => {
  assert.match(t('A soma de dois números é 20 e a diferença é 6. Quais?'), /x = \*\*13\*\* e y = \*\*7\*\*/);
  assert.match(t('Ana tem o dobro da idade de Bia. Juntas têm 36 anos. Qual a idade de cada uma?'), /Bia: 12 anos; Ana: 24 anos/);
  assert.match(t('O pai tem 4 vezes a idade do filho. Daqui a 5 anos terá o triplo. Quais as idades?'), /Filho: 10 anos; Pai: 40 anos/);
  assert.match(t('O pai tem 3 vezes a idade do filho e a soma das idades é 48. Quais as idades?'), /Filho: 12 anos; Pai: 36 anos/);
  assert.match(t('Um tijolo pesa 1 kg mais meio tijolo. Quanto pesa o tijolo?'), /\*\*2 kg\*\*/);
  assert.match(t('Um taco e uma bola custam R$ 1,10. O taco custa R$ 1,00 a mais que a bola. Quanto custa a bola?'), /bola: R\$ 0,05; taco: R\$ 1,05/);
});
test('taxas: torneiras (com ralo), máquinas, operários, trem, velocidade média, dobra, MMC', () => {
  assert.match(t('Uma torneira enche um tanque em 6 horas e outra em 3 horas. Juntas, quanto tempo?'), /\*\*2 h\*\*/);
  assert.match(t('Uma torneira enche um tanque em 4 horas e o ralo esvazia em 12 horas. Com tudo aberto, quanto tempo para encher?'), /\*\*6 h\*\*/);
  assert.match(t('Uma torneira enche em 4 horas e o ralo esvazia em 3 horas. Com tudo aberto, quanto tempo?'), /nunca/);
  assert.match(t('Se 3 máquinas fazem 3 peças em 3 minutos, quanto tempo 100 máquinas levam para fazer 100 peças?'), /\*\*3 minutos\*\*/);
  assert.match(t('10 operários constroem um muro em 6 dias. Em quanto tempo 15 operários constroem o mesmo muro?'), /\*\*4 dias\*\*/);
  assert.match(t('Um trem de 200 m atravessa uma ponte de 300 m a 20 m/s. Quanto tempo leva?'), /\*\*25 s\*\*/);
  assert.match(t('Um carro vai de A a B a 60 km/h e volta a 40 km/h. Qual a velocidade média na ida e volta?'), /\*\*48 km\/h\*\*/);
  assert.match(t('Em um lago, uma vitória-régia dobra de tamanho a cada dia. Em 48 dias cobre o lago. Em quantos dias cobre metade?'), /\*\*47 dias\*\*/);
  assert.match(t('Dois ônibus saem a cada 12 minutos e a cada 18 minutos. Quando saem juntos novamente?'), /MMC\(12, 18\) = 36/);
});
test('figuras, divisores e potências', () => {
  assert.match(t('Quantos quadrados existem em um tabuleiro 8x8?'), /\*\*204\*\*/);
  assert.match(t('Quantos retângulos existem em um tabuleiro 3x3?'), /\*\*36\*\*/);
  assert.match(t('Quantos divisores tem 360?'), /\*\*24\*\*/);
  assert.match(t('Qual o resto da divisão de 2^100 por 7?'), /Resultado: \*\*2\*\*/);
  assert.match(t('Qual o último algarismo de 7^2026?'), /Resultado: \*\*9\*\*/);
  assert.match(t('Qual o resto da divisão de 3^50 por 5?'), /Resultado: \*\*4\*\*/);
});
test('não sequestra conversa comum nem pergunta que não é deste módulo', () => {
  for (const q of ['Quantas pessoas devo atender por dia se atendo 30 por semana?', 'Me explique lógica proposicional', 'Preciso de 3 portas e 2 janelas', 'Quantos anagramas posso fazer em um texto?', 'Qual a capital de Roraima?', 'Marque a reunião às 14h30 com o João']) {
    assert.equal(R(q), null, q);
  }
});

test('calendário: acha o dia de hoje pela afirmação (antes errava "se ontem foi domingo, que dia é amanhã?")', () => {
  const z = (q) => { const r = Z(q); return r ? r.texto : null; };
  assert.match(z('Se ontem foi domingo, que dia é amanhã?'), /amanhã é \*\*terça-feira\*\*/);
  assert.match(z('Se amanhã é sexta, que dia é hoje?'), /\*\*quinta-feira\*\*/);
  assert.match(z('Anteontem foi domingo. Que dia será amanhã?'), /amanhã é \*\*quarta-feira\*\*/);
  assert.match(z('Se depois de amanhã é sábado, que dia foi ontem?'), /ontem foi \*\*quarta-feira\*\*/);
  assert.match(z('Hoje é terça-feira. Que dia da semana será daqui a 100 dias?'), /\*\*quinta-feira\*\*/);
  assert.match(z('Que dia da semana foi há 45 dias se hoje é quarta?'), /\*\*domingo\*\*/);
});
test('pegadinhas: não dispara fora de contexto', () => {
  assert.equal(Z('Marque a reunião às 14h30 com o João'), null);
  assert.equal(Z('Preciso instalar 3 portas na casa'), null);
  assert.match(Z('Monty Hall: devo trocar de porta?').texto, /Trocar é melhor/);
  assert.match(Z('Qual o ângulo entre os ponteiros às 3h30?').texto, /75°/);
});
test('logica.mjs: negação com aspas, contagem de linhas e silogismo "se... então"', () => {
  assert.match(C('A negação de "Nenhum psicólogo é cruel" é?').texto, /\*\*Negação:\*\* Algum psicólogo é cruel\./);
  assert.doesNotMatch(C('A negação de "Nenhum psicólogo é cruel" é?').texto, /é\.\s*$/m);
  assert.match(C('Quantos valores lógicos tem a tabela-verdade de 4 proposições?').texto, /\*\*16 linhas\*\*/);
  assert.match(C('Se todo psicólogo é estudioso e algum estudioso é pesquisador, então algum psicólogo é pesquisador?').texto, /INVÁLIDO/);
  assert.match(C('Se todo A é B e todo B é C, então todo A é C?').texto, /VÁLIDO/);
});
test('sequências: letras com passo crescente e lista terminada em "?"', () => {
  assert.match(S('Qual a próxima letra: A, C, F, J, ?').texto, /Próximos termos:\*\* O, U, B/);
  assert.match(S('A, B, D, G, K, ?').texto, /Próximos termos:\*\* P/);
  assert.match(S('Que número vem a seguir: 2, 3, 5, 7, 11, ?').texto, /17/);
});
test('ligação no app: pegadinhas e raciocínio estão de fato na cadeia (antes lgz era importado e nunca chamado)', () => {
  const src = readFileSync(new URL('../client/paulus.mjs', import.meta.url), 'utf8');
  assert.match(src, /lgrResponder\(t\)/);
  assert.match(src, /lgzResponder\(t\)/);
  const build = readFileSync(new URL('../scripts/build.mjs', import.meta.url), 'utf8');
  assert.match(build, /shared\/logica-raciocinio\.mjs/);
});

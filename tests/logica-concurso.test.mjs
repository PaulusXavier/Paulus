import test from 'node:test';
import assert from 'node:assert/strict';
import { lgqResponder as R } from '../shared/logica-concurso.mjs';

const t = (q) => { const r = R(q); return r ? r.texto : null; };

test('culpado: só uma diz a verdade', () => {
  const x = t('Ana: fui eu. Bia: foi a Ana. Carla: não fui eu. Apenas uma diz a verdade. Quem é a culpada?');
  assert.match(x, /o culpado é Bia/);
  assert.match(x, /Dizem a verdade: Carla/);
});
test('culpado: só um mente, com citações e "ou"', () => {
  assert.match(t('André disse: "Foi o Bruno." Bruno disse: "Não fui eu." Caio disse: "Foi o André." Apenas um deles mente. Quem é o culpado?'), /o culpado é André/);
});
test('culpado: ambíguo e contraditório são ditos', () => {
  assert.match(t('André disse: "Foi o Bruno." Bruno disse: "Não fui eu." Caio disse: "Foi o Bruno ou eu." Apenas um deles mente. Quem é o culpado?'), /não basta/);
  assert.match(t('Ana: fui eu. Bia: fui eu. Todos dizem a verdade. Quem é a culpada?'), /Nenhuma combinação/);
});
test('culpado: fala que não entende faz o módulo calar', () => {
  assert.equal(R('Ana: o céu é azul. Bia: foi a Ana. Apenas um diz a verdade. Quem é o culpado?'), null);
});
test('lista autorreferente', () => {
  const x = t('1. Exatamente uma afirmação desta lista é falsa.\n2. Exatamente duas afirmações desta lista são falsas.\n3. Exatamente três afirmações desta lista são falsas.');
  assert.match(x, /Única solução:\*\* 1 falsa; 2 verdadeira; 3 falsa/);
  assert.match(t('1. Pelo menos uma afirmação desta lista é falsa.\n2. Nenhuma afirmação desta lista é falsa.'), /Única solução:\*\* 1 verdadeira; 2 falsa/);
  assert.match(t('1. Todas as afirmações desta lista são falsas.\n2. Exatamente uma afirmação desta lista é falsa.'), /Única solução/);
});
test('parentesco: cadeias seguras', () => {
  assert.match(t('Quem é o pai do pai do meu pai para mim?'), /Resposta: bisavô/);
  assert.match(t('O irmão do pai do meu pai é meu o quê?'), /tio-avô/);
  assert.match(t('Quem é o filho da irmã da minha mãe?'), /primo de 1º grau/);
  assert.match(t('Qual o parentesco do filho do meu pai comigo?'), /você mesmo\*\* ou \*\*irmão/);
  assert.match(t('Qual o grau de parentesco da filha do filho do meu avô comigo?'), /prima de 1º grau/);
  assert.match(t('O filho do meu tio é meu o quê?'), /Resposta: primo de 1º grau/);
  assert.match(t('A avó da mãe da minha avó é minha o quê?'), /tataravó/);
});
test('parentesco: cadeia que depende de cônjuge fica de fora; conversa comum também', () => {
  assert.equal(R('a mãe do filho do meu irmão é minha o quê?'), null);
  for (const q of ['Qual a capital de Roraima?', 'Meu pai é o culpado de tudo', 'Quem é o responsável pelo CRAS?', 'Meu filho mora comigo']) assert.equal(R(q), null, q);
});

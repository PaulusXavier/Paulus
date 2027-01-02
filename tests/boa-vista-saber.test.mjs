import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { respostaDeBoaVista, bvResumoDoQueSei, bvAprenderDoApp } from '../shared/boa-vista-saber.mjs';

const base = JSON.parse(readFileSync(new URL('../assets/conhecimento.json', import.meta.url), 'utf8'));
const r = (q, extras) => respostaDeBoaVista(q, { base, extras });

test('unidade pelo nome: telefone, horário e endereço vêm da ficha do diretório', () => {
  assert.match(r('qual o telefone do CRAS Cristiana?').texto, /\(95\) 98402-6617/);
  assert.match(r('horário do Conselho Tutelar I').texto, /08:00/);
  assert.match(r('onde fica o CREAS Centro?').texto, /Mário Homem de Melo, 514/);
  assert.match(r('telefone do CAPS II').texto, /3624-2384/);
});

test('nome de bairro sozinho não vira unidade ("Centro" não é o CREAS Centro)', () => {
  assert.notEqual(r('quantas escolas tem no Centro?').tipoBoaVista, 'unidade');
  assert.equal(r('qual a população do bairro Pricumã?').tipoBoaVista, 'lacuna');
});

test('bairro: perfil e CRAS que lista o bairro', () => {
  const p = r('o que tem no bairro Caimbé?');
  assert.equal(p.tipoBoaVista, 'bairro');
  assert.match(p.texto, /Conselho Tutelar II/);
  assert.match(r('qual o CRAS que atende o bairro Asa Branca?').texto, /CRAS Cristiana/);
});

test('lugares: avenida, praças do bairro e pontes', () => {
  assert.match(r('por onde passa a Avenida Ville Roy?').texto, /São Vicente/);
  assert.match(r('quais praças tem no Centro?').texto, /Praça da Bandeira/);
  assert.match(r('quais pontes tem em Boa Vista?').texto, /Ponte sobre o Rio Cauamé/);
});

test('a cidade: fato exato, marco sem dizer "Boa Vista" e panorama', () => {
  assert.match(r('quantos habitantes tem Boa Vista?').texto, /413\.486/);
  assert.match(r('o que é a Ponte dos Macuxis?').texto, /1\.200 m/);
  assert.equal(r('o que você sabe sobre Boa Vista?').tipoBoaVista, 'panorama');
});

test('o que não é de Boa Vista, tarefa, caso ou outro lugar vai para a IA (null)', () => {
  for (const q of ['o que é o PAIF?', 'quem é o prefeito de Manaus?', 'escreva um relatório sobre o bairro Caimbé', 'posso encaminhar a família do Caimbé?', 'oi', 'qual a distância de Boa Vista a Manaus?'])
    assert.equal(r(q), null, q);
});

test('aprende o que o app traz: pontos, fichas e bairros do anfitrião', () => {
  const extras = { pontos: [{ nome: 'Posto Teste do App', lat: 2.82, lng: -60.67 }], fichas: [{ nome: 'Casa Modelo Acolher', telefones: '(95) 90000-0000', horario: '8h às 17h', endereco: 'Rua X, 1 - Centro' }], bairros: ['Bairro Novíssimo'] };
  assert.match(r('onde fica o Posto Teste do App?', extras).texto, /2\.82/);
  assert.match(r('telefone da Casa Modelo Acolher', extras).texto, /90000-0000/);
  assert.equal(bvAprenderDoApp(extras).unidades.length, 2);
  assert.ok(bvResumoDoQueSei({ base, extras }).bairros > bvResumoDoQueSei({ base }).bairros - 1);
});

test('resumo do que foi aprendido', () => {
  const s = bvResumoDoQueSei({ base });
  assert.ok(s.unidades > 300 && s.lugares > 150 && s.trechos > 500 && s.roteiros > 10);
});

test('zona do bairro e pergunta fechada da cidade', () => {
  assert.ok(r('em que zona fica o bairro Caimbé?'));
  assert.match(r('em que zona fica o bairro Caimbé?').texto, /zona|região/i);
  assert.ok(r('Boa Vista fica ao norte do equador?'));
});

test('siglas e ambiguidades: CT 3, UPA, aeroporto e serviço sem unidade', () => {
  assert.match(r('qual o telefone do CT 3?').texto, /Território III/);
  assert.match(r('telefone da UPA').texto, /Pronto Atendimento/);
  assert.equal(r('onde fica o aeroporto?'), null);
  assert.equal(r('onde fica o Cadastro Único em Boa Vista?'), null);
});

test('categoria inteira com contato: CAPS, CRAS e delegacias', () => {
  assert.equal(r('telefone do CAPS').unidades.length, 3);
  assert.ok(r('endereço dos CRAS').unidades.some((x) => /Itinerante/.test(x)));
  assert.ok(r('telefone das delegacias').unidades.length > 6);
});
test('CRAS do bairro devolve a unidade que atende, sem listar todos', () => {
  const r = respostaDeBoaVista('onde fica o CRAS do Cidade Satélite', { base });
  assert.match(r.texto, /CRAS União/); assert.doesNotMatch(r.texto, /CRAS Pintolândia|Argo/);
});

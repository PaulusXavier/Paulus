import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { escolherHabilidades } from '../shared/habilidades.mjs';
import { lerTodas } from '../scripts/build-habilidades.mjs';

const lista = lerTodas();
const ids = (q) => escolherHabilidades(lista, q, [], 'paulus').map((h) => h.id);
const arquivos = readdirSync(new URL('../habilidades/', import.meta.url)).filter((f) => /^psicologia-.*\.md$/.test(f));

test('psicologia: 44 roteiros válidos e dentro do limite', () => {
  assert.equal(arquivos.length, 44);
  for (const f of arquivos) assert.ok(lista.some((h) => h.id === f.replace(/\.md$/, '')), f);
});

test('psicologia: perguntas chamam o roteiro certo', () => {
  const casos = [
    ['quais são as abordagens da psicologia', 'psicologia-abordagens'],
    ['explique condicionamento operante e reforço negativo', 'psicologia-aprendizagem-comportamento'],
    ['o que é transferência e contratransferência na psicanálise', 'psicologia-psicanalise'],
    ['como funciona a terapia cognitivo-comportamental', 'psicologia-tcc'],
    ['o que é zona de desenvolvimento proximal', 'psicologia-historico-cultural'],
    ['explique a teoria do apego de Bowlby', 'psicologia-apego'],
    ['quais os estágios de Piaget', 'psicologia-desenvolvimento-infancia'],
    ['o que é entrevista motivacional', 'psicologia-entrevista-motivacional'],
    ['como estudar psicologia para concurso', 'psicologia-trilha-estudo'],
    ['o que é o Big Five de personalidade', 'psicologia-personalidade'],
    ['qual a história da psicologia no brasil', 'psicologia-historia'],
    ['explique as leis da gestalt na percepção', 'psicologia-percepcao-atencao'],
    ['explique a teoria da autodeterminação', 'psicologia-motivacao'],
    ['o que é o efeito flynn', 'psicologia-inteligencia'],
    ['higiene do sono', 'psicologia-sono-consciencia'],
    ['o que são funções executivas', 'psicologia-neuropsicologia'],
    ['o que é terapia familiar sistêmica', 'psicologia-sistemica-familia'],
    ['o que é terapia de aceitação e compromisso', 'psicologia-terceira-onda'],
    ['explique o modelo perma da psicologia positiva', 'psicologia-positiva'],
    ['explique o experimento de milgram', 'psicologia-social-classica'],
    ['o que é burnout', 'psicologia-organizacional-trabalho'],
    ['como funciona o depoimento especial', 'psicologia-juridica-forense'],
    ['o que são benzodiazepínicos', 'psicologia-psicofarmacos-nocoes'],
    ['o que é inconsciente coletivo', 'psicologia-analitica-jung'],
    ['quais os estágios de kohlberg', 'psicologia-moral-desenvolvimento'],
    ['como a criança aprende a falar linguagem e pensamento', 'psicologia-linguagem-pensamento'],
    ['o que é crise de replicação', 'psicologia-pesquisa-metodos'],
    ['o que é aliança terapêutica', 'psicologia-clinica-processo'],
    ['o que é logoterapia de viktor frankl', 'psicologia-existencial-fenomenologia'],
    ['quem foi martín-baró e a psicologia da libertação', 'psicologia-critica-latino-americana']
  ];
  for (const [q, id] of casos) assert.ok(ids(q).includes(id), q + ' -> ' + ids(q));
});

test('psicologia: não toma o lugar de outros grupos', () => {
  assert.ok(!ids('alfa de cronbach e confiabilidade do teste').some((i) => i.startsWith('psicologia-')));
  assert.ok(!ids('como registrar uma visita domiciliar').some((i) => i.startsWith('psicologia-')));
  assert.ok(!ids('qual o valor do bolsa família').some((i) => i.startsWith('psicologia-')));
});

test('psicologia: roteiros mandam descrever e encaminhar, sem diagnosticar', () => {
  const t = arquivos.map((f) => readFileSync(new URL('../habilidades/' + f, import.meta.url), 'utf8')).join('\n');
  assert.match(t, /não diagnostique|não rotule|sem rotular|Descreva/i);
  assert.ok(!/\d{3}\.\d{3}\.\d{3}-\d{2}/.test(t));
});

// Conhecimento de psicologia no aparelho: o chat responde e busca conceitos sem IA, sem rede e sem cota (shared/psicologia-local.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pslResponder, pslTotal, pslReiniciar } from '../shared/psicologia-local.mjs';
import { PSL_SABER } from '../shared/psicologia-saber-dados.mjs';
import { montarSaber, gerarConteudo } from '../scripts/gerar-psicologia-saber.mjs';

const r = (q) => pslResponder(q);
const titulo = (x) => (x && x.texto.split('\n')[0]) || '';

test('psicologia local: o índice gerado está em dia com os roteiros', () => {
  const atual = readFileSync(new URL('../shared/psicologia-saber-dados.mjs', import.meta.url), 'utf8');
  assert.equal(atual, gerarConteudo(montarSaber()), 'rode: npm run gerar:psicologia');
  assert.ok(pslTotal() >= 120);
  assert.ok(!PSL_SABER.some((e) => /codigo-(?:python|r)|no-aparelho/.test(e.i)), 'roteiros de código ficam fora');
});

test('psicologia local: pergunta de conceito vem do roteiro certo, com fonte e aviso', () => {
  const apego = r('o que é a teoria do apego?');
  assert.equal(apego.tipo, 'psicologia');
  assert.match(titulo(apego), /apego/i);
  assert.match(apego.texto, /Fonte:/);
  assert.ok(apego.avisos.length === 1);
  assert.match(titulo(r('quem foi Vygotsky')), /Vigotski/);
  assert.match(titulo(r('dissonância cognitiva')), /dissonância/i);
  assert.match(titulo(r('o que é alfa de Cronbach')), /Confiabilidade/);
  assert.match(titulo(r('o que é TCC')), /cognitivo-comportamental/i);
  assert.match(titulo(r('o que é tdah')), /Neurodesenvolvimento/);
});

test('psicologia local: quadros e conceitos que antes caíam na IA agora têm roteiro', () => {
  assert.match(titulo(r('o que é depressão')), /Depressão/);
  assert.match(titulo(r('o que é ansiedade')), /Ansiedade/);
  assert.match(titulo(r('o que é psicose')), /Neurose e psicose/);
  assert.match(titulo(r('o que é neurose')), /Neurose e psicose/);
  assert.match(titulo(r('o que é projeção')), /Mecanismos de defesa/);
  assert.match(titulo(r('o que são mecanismos de defesa')), /Mecanismos de defesa/);
  assert.match(titulo(r('o que é viés de confirmação')), /vieses/i);
});

test('psicologia local: comparação mostra os dois temas', () => {
  const c = r('diferença entre TCC e psicanálise');
  assert.equal(c.tipoLocal, 'comparacao');
  assert.match(c.texto, /cognitivo-comportamental/i);
  assert.match(c.texto, /Psicanálise/);
});

test('psicologia local: busca e menu', () => {
  const b = r('buscar em psicologia: sono');
  assert.equal(b.tipoLocal, 'busca');
  assert.match(b.texto, /Sono, ritmos e consciência/);
  assert.equal(r('psicologia: luto').tipoLocal, 'busca');
  assert.equal(r('o que a psicologia diz sobre motivação').tipoLocal, 'busca');
  const m = r('o que você sabe de psicologia?');
  assert.equal(m.tipoLocal, 'menu');
  assert.match(m.texto, /Psicometria/);
  assert.match(r('buscar em psicologia: xyzqwk').texto, /Não achei/);
});

test('psicologia local: "mais" continua o mesmo tema até acabar, e só depois de uma resposta daqui', () => {
  pslReiniciar();
  assert.equal(r('mais'), null);
  const p = r('o que é transferência');
  assert.ok(p && /Tem mais/.test(p.texto));
  const m = r('mais');
  assert.equal(m.tipoLocal, 'mais');
  assert.match(m.texto, /continuação/);
  assert.ok(!m.texto.includes(p.texto.split('\n')[1]), 'não repete a primeira linha');
  let n = 0; let x = m;
  while (x && /Ainda tem mais/.test(x.texto) && n++ < 20) x = r('mais');
  assert.ok(x && /Era o que tenho/.test(x.texto));
  assert.equal(r('mais'), null);
  r('o que é transferência'); r('qual o valor do bolsa família'); assert.equal(r('mais'), null, 'outra pergunta zera o seguimento');
});

test('psicologia local: na dúvida devolve null e a pergunta segue para a IA', () => {
  const ia = [
    'meu filho tem TDAH?', 'o que fazer com essa família que não aceita ajuda', 'devo denunciar este caso',      // caso concreto
    'o que é suicídio', 'como lidar com violência doméstica', 'paciente em crise',                                 // risco
    'escreva um relatório sobre apego', 'resuma o apego em um gráfico',                                           // tarefa
    'o que é o PAIF', 'qual o valor do Bolsa Família', 'o que diz a lei 8742',                                    // norma
    'qual a diferença entre psicólogo e psiquiatra',                      // fora dos roteiros ou ambíguo
    'relatórios', 'whatsapp', 'fechar o mapa', 'abrir mapa', 'agenda', 'apego', 'conta de luz', 'e o limite?', 'e se der erro?',                                    // nome de aba, site ou comando do app
    'bom dia', 'quantas escolas tem no Centro', '', 'o que é ' + 'palavra '.repeat(40)
  ];
  for (const q of ia) assert.equal(r(q), null, q);
});

test('psicologia local: nunca devolve texto vazio nem passa do teto', () => {
  for (const e of PSL_SABER) {
    const x = r('o que é ' + e.n.replace(/:.*$/, ''));
    if (!x) continue;
    assert.ok(x.texto.length > 40 && x.texto.length < 6000, e.n);
  }
});

// Programação voltada a automelhoria (v0.93.0): guia de apoio + roteiros programacao-*.
// Confere: seções do guia dentro do tamanho, sem dado pessoal nem marcação; roteiros dentro do teto; cada pergunta chama o roteiro certo;
// perguntas do SUAS não chamam roteiro de programação; sem gatilho repetido entre os roteiros de programação; regras de segurança presentes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { escolherHabilidades, MAX_CORPO_HABILIDADE } from '../shared/habilidades.mjs';
import { lerTodas } from '../scripts/build-habilidades.mjs';
import { lerDocumentoCompleto } from '../scripts/build-knowledge.mjs';
import { MAX_TEXTO_TRECHO } from '../shared/busca.mjs';
import { temDadoPessoal } from '../shared/pii.mjs';

const guia = lerDocumentoCompleto(readFileSync(new URL('../knowledge/documentos/programacao-automelhoria-guia-apoio.md', import.meta.url), 'utf8'), 'programacao-automelhoria-guia-apoio.md');
const lista = lerTodas();
const prog = lista.filter((h) => h.id.startsWith('programacao-'));
const ids = (q, ant = []) => escolherHabilidades(lista, q, ant, 'argo').map((h) => h.id);
const secao = (parte) => guia.trechos.find((t) => t.referencia.toLowerCase().includes(parte.toLowerCase())).texto;

test('guia de automelhoria: apoio pendente, seções dentro do que a IA recebe, sem dado pessoal nem marcação', () => {
  assert.equal(guia.meta.tipo, 'apoio');
  assert.equal(guia.meta.revisao, 'pendente');
  assert.ok(guia.trechos.length >= 30, 'o guia tem poucas seções');
  for (const t of guia.trechos) {
    assert.ok(t.texto.length <= MAX_TEXTO_TRECHO, t.referencia + ' passa de ' + MAX_TEXTO_TRECHO);
    assert.equal(temDadoPessoal(t.texto), false, t.referencia);
    assert.ok(!/<\/?[a-z]/i.test(t.texto), t.referencia + ' tem marcação');
  }
});

test('guia: a regra central (o Paulus sugere, o Paulo aprova) e os limites estão escritos', () => {
  assert.match(secao('o que é e o que não é'), /não executa código/);
  assert.match(secao('o que é e o que não é'), /Paulo, com o Claude/);
  assert.match(secao('Limites do que o Paulus consegue'), /não executa código/i);
  assert.match(secao('Segurança da automelhoria'), /eval/);
  assert.match(secao('Segurança da automelhoria'), /aprovação humana/);
  assert.match(secao('Aprender com o uso'), /não aprende sozinho nem guarda conversas/);
});

test('guia: os números citados conferem com o projeto (peso do autoexame, limite de roteiro, limite de trecho)', () => {
  assert.match(secao('Segurança da automelhoria'), /peso 80/);
  assert.match(secao('Orçamento de cota'), /2\.200 caracteres/);
  assert.equal(MAX_CORPO_HABILIDADE, 2200);
  assert.equal(MAX_TEXTO_TRECHO, 700);
  const mapa = readFileSync(new URL('../shared/mapa-codigo.mjs', import.meta.url), 'utf8');
  assert.match(mapa, /por\('erro', 100, 'bundle'/);
  assert.match(mapa, /80, 'seguranca'/);
  assert.match(mapa, /900/);
});

test('os 23 roteiros novos existem, cabem no teto e não têm dado pessoal nem marcação', () => {
  const novos = [
    'ciclo-automelhoria', 'medir-antes-melhorar', 'banco-perguntas-ouro', 'mudanca-pequena-segura', 'melhorar-prompt', 'melhorar-busca',
    'escrever-habilidade-gatilhos', 'desempenho-medir', 'observabilidade-erros', 'seguranca-automelhoria', 'bug-vira-teste', 'pedido-para-claude',
    'prioridade-divida-tecnica', 'javascript-boas-praticas', 'assincrono-rede', 'compatibilidade-dados', 'aprender-com-uso', 'versao-registro-mudancas',
    'acessibilidade-celular', 'revisar-minha-mudanca', 'algoritmos-complexidade', 'testes-avancados', 'lgpd-no-codigo'
  ];
  assert.equal(novos.length, 23);
  for (const n of novos) {
    const h = lista.find((x) => x.id === 'programacao-' + n);
    assert.ok(h, 'falta programacao-' + n);
    assert.ok(h.instrucoes.length <= MAX_CORPO_HABILIDADE, h.id);
    assert.equal(temDadoPessoal(h.instrucoes), false, h.id);
    assert.ok(!/<\/?[a-z]/i.test(h.instrucoes), h.id + ' tem marcação');
    assert.ok(h.nome.startsWith('Programação:'), h.id);
  }
  assert.ok(prog.length >= 31);
});

test('cada pergunta de programação chama o roteiro certo', () => {
  const casos = [
    ['quero que você aprenda a programar para se automelhorar', 'programacao-ciclo-automelhoria'],
    ['qual é o ciclo de melhoria contínua do código', 'programacao-ciclo-automelhoria'],
    ['como saber se melhorou depois da mudança no código', 'programacao-medir-antes-melhorar'],
    ['como montar um banco de perguntas-ouro para avaliar a IA', 'programacao-banco-perguntas-ouro'],
    ['como reverter mudança no código que quebrou o app', 'programacao-mudanca-pequena-segura'],
    ['como melhorar o prompt do paulus', 'programacao-melhorar-prompt'],
    ['a busca traz o trecho errado, como ajustar a busca', 'programacao-melhorar-busca'],
    ['como escrever uma habilidade nova e acertar os gatilhos', 'programacao-escrever-habilidade-gatilhos'],
    ['como otimizar desempenho do código', 'programacao-desempenho-medir'],
    ['como registrar erros do app sem dado pessoal', 'programacao-observabilidade-erros'],
    ['o que é prompt injection e como evitar', 'programacao-seguranca-automelhoria'],
    ['todo bug vira teste de regressão?', 'programacao-bug-vira-teste'],
    ['como fazer um pedido pronto para o claude mudar o código', 'programacao-pedido-para-claude'],
    ['o que é dívida técnica e como priorizar melhorias', 'programacao-prioridade-divida-tecnica'],
    ['boas práticas de javascript', 'programacao-javascript-boas-praticas'],
    ['como usar fetch com tempo limite abortcontroller', 'programacao-assincrono-rede'],
    ['como migrar dados guardados no localstorage formato antigo', 'programacao-compatibilidade-dados'],
    ['como o paulus aprende com o uso', 'programacao-aprender-com-uso'],
    ['como subir a versão e escrever o changelog', 'programacao-versao-registro-mudancas'],
    ['acessibilidade do app: botão pequeno no celular', 'programacao-acessibilidade-celular'],
    ['checklist antes de publicar minha mudança', 'programacao-revisar-minha-mudanca'],
    ['o que é complexidade de algoritmo big o', 'programacao-algoritmos-complexidade'],
    ['teste de propriedades e teste de mutação', 'programacao-testes-avancados'],
    ['lgpd no código e dados de teste fictícios', 'programacao-lgpd-no-codigo']
  ];
  for (const [q, id] of casos) assert.ok(ids(q).includes(id), q + ' → ' + ids(q).join(', '));
});

test('perguntas do trabalho no SUAS e de automelhoria pessoal não chamam roteiro de programação', () => {
  const fora = [
    'qual o valor do Bolsa Família?', 'como faço uma visita domiciliar?', 'o que é automelhoria pessoal na psicologia?',
    'como melhorar o atendimento no CRAS?', 'qual a renda per capita da família?', 'como melhorar minha concentração?',
    'erro no SICON ao registrar o recurso', 'o app do bolsa família está lento hoje', 'qual o horário do CRAS?'
  ];
  for (const q of fora) assert.deepEqual(ids(q).filter((i) => i.startsWith('programacao-')), [], q);
});

test('roteiros de programação não repetem gatilho entre si (só os dois antigos "melhorar código" já conhecidos)', () => {
  const por = new Map();
  for (const h of prog) for (const g of h.gatilhos) {
    const k = g.join(' ');
    if (!por.has(k)) por.set(k, new Set());
    por.get(k).add(h.id);
  }
  const repetidos = [...por].filter(([, v]) => v.size > 1).map(([k]) => k);
  assert.deepEqual(repetidos, ['melhor codig']);
  // e nenhum gatilho dos roteiros novos é igual ao de roteiro de outro assunto
  const todos = new Map();
  for (const h of lista) for (const g of h.gatilhos) {
    const k = g.join(' ');
    if (!todos.has(k)) todos.set(k, new Set());
    todos.get(k).add(h.id);
  }
  for (const h of prog) for (const g of h.gatilhos) {
    const outros = [...todos.get(g.join(' '))].filter((i) => !i.startsWith('programacao-'));
    assert.deepEqual(outros, [], 'gatilho "' + g.join(' ') + '" de ' + h.id + ' também está em ' + outros.join(', '));
  }
});

test('roteiros de segurança e de aprendizado mantêm as regras do Paulus', () => {
  const get = (id) => lista.find((h) => h.id === id).instrucoes;
  assert.match(get('programacao-seguranca-automelhoria'), /nenhuma mudança é publicada sem a pessoa ver e aprovar/);
  assert.match(get('programacao-seguranca-automelhoria'), /`eval`/);
  assert.match(get('programacao-aprender-com-uso'), /não guardo conversas e não aprendo sozinho/);
  assert.match(get('programacao-aprender-com-uso'), /Não proponha gravar conversas/);
  assert.match(get('programacao-ciclo-automelhoria'), /não executo código, não rodo teste e não publico/);
  assert.match(get('programacao-observabilidade-erros'), /nunca o texto da pergunta/);
  assert.match(get('programacao-lgpd-no-codigo'), /dado inventado, nunca de família/);
  assert.match(get('programacao-pedido-para-claude'), /só os arquivos novos ou alterados/);
});

test('contas dos roteiros conferem: laço dentro de laço e fórmulas de exemplo', () => {
  assert.equal(1000 * 1000, 1_000_000);
  assert.equal(100000 ** 2, 10_000_000_000);
  const r = lista.find((h) => h.id === 'programacao-algoritmos-complexidade').instrucoes;
  assert.match(r, /1\.000\.000 de passos/);
  assert.match(r, /10 bilhões/);
  // a ordenação padrão trata números como texto
  assert.deepEqual([10, 9, 1].sort(), [1, 10, 9]);
  assert.deepEqual([10, 9, 1].sort((a, b) => a - b), [1, 9, 10]);
  assert.match(r, /ordena como texto/);
  // contraste mínimo e alvo de toque citados
  const a = lista.find((h) => h.id === 'programacao-acessibilidade-celular').instrucoes;
  assert.match(a, /4,5 para 1/);
  assert.match(a, /44 por 44/);
});

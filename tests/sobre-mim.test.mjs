import { test } from 'node:test';
import assert from 'node:assert/strict';
import { smCriar } from '../shared/sobre-mim.mjs';

const deposito = () => { const d = {}; return { getItem: (k) => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = String(v); } }; };

test('apresenta-se como o Paulo e ignora perguntas que não são sobre ele', () => {
  const s = smCriar({ armazenamento: deposito() });
  assert.match(s.responder('Quem é você?'), /CRP-20\/09816/);
  assert.match(s.responder('onde eu trabalho?'), /CRAS Cristiana/);
  assert.equal(s.responder('qual a diferença entre PAIF e PAEFI?'), null);
  assert.equal(s.responder('qual é o meu saldo'), null);
});

test('aprende, responde, apaga e recusa dado pessoal', () => {
  const s = smCriar({ armazenamento: deposito() });
  assert.match(s.responder('aprenda sobre mim: minha comida favorita é tambaqui; gosto de escrever direto'), /Aprendi \(2\)/);
  assert.match(s.responder('qual é a minha comida favorita?'), /tambaqui/);
  assert.match(s.responder('sobre mim: meu CPF é 123.456.789-09'), /Não guardei/);
  assert.match(s.responder('esqueça o item 1 sobre mim'), /tambaqui/);
  assert.equal(s.itens().length, 1);
  s.responder('apague tudo sobre mim');
  assert.equal(s.itens().length, 1);
  s.responder('confirmo apagar tudo sobre mim');
  assert.equal(s.itens().length, 0);
});

test('entrevista guarda respostas e sai quando vem uma pergunta', () => {
  const s = smCriar({ armazenamento: deposito() });
  assert.match(s.responder('me entreviste'), /Pergunta 1/);
  assert.match(s.responder('Sou tranquilo e curioso'), /Pergunta 2/);
  assert.equal(s.responder('o que é o PAIF?'), null);
  assert.equal(s.responder('texto qualquer depois'), null);
  assert.equal(s.itens().length, 1);
});

test('só envia à IA quando o pedido é escrever como ele', () => {
  const s = smCriar({ armazenamento: deposito() });
  s.responder('aprenda que eu escrevo frases curtas');
  assert.equal(s.baseParaIA('o que é o PAIF?').length, 0);
  assert.equal(s.baseParaIA('escreva minha apresentação para um evento').length, 3);
});

const amostra = 'Bom dia, pessoal. Segue o combinado da reunião de ontem. Peço que leiam com calma e me digam o que falta. Abraço.';

test('aprende o jeito de escrever e envia as amostras nos pedidos "como eu"', () => {
  const s = smCriar({ armazenamento: deposito() });
  assert.match(s.responder('meu texto: curto'), /trecho maior/);
  assert.match(s.responder('meu texto: ' + amostra), /curtas/);
  const b = s.baseParaIA('escreva um e-mail como eu');
  assert.equal(b.at(-1).titulo, 'Como ele escreve');
  assert.ok(b.every((x) => x.texto.length <= 1500));
});

test('entrevista continua de onde parou e não engole comandos', () => {
  const s = smCriar({ armazenamento: deposito() });
  s.responder('me entreviste');
  assert.match(s.responder('Me considero calmo'), /Pergunta 2/);
  assert.equal(s.responder('abrir despesas'), null);
  assert.match(s.responder('me entreviste'), /Pergunta 2/);
  assert.equal(s.itens().length, 1);
});

test('corrige item, entende pergunta solta e restaura a cópia em outro aparelho', () => {
  const a = smCriar({ armazenamento: deposito() });
  a.responder('aprenda que eu gosto de ouvir forró; aos sábados');
  a.responder('sobre mim: minha banda favorita é Roraimeira');
  assert.match(a.responder('do que eu gosto?'), /forró/);
  assert.match(a.responder('qual é a minha música favorita?'), /Roraimeira/);
  a.responder('corrija o item 2 sobre mim: aos domingos; de manhã');
  a.responder('meu texto: ' + amostra);
  const copia = a.responder('exportar sobre mim').split('```')[1].trim();
  const b = smCriar({ armazenamento: deposito() });
  b.responder(copia);
  assert.deepEqual(b.itens(), a.itens());
  assert.equal(b.baseParaIA('minha biografia').length, 4);
});

test('não toma o lugar das Despesas, da Agenda nem de pergunta de trabalho', () => {
  const s = smCriar({ armazenamento: deposito() });
  s.responder('aprenda que minhas tarefas preferidas são as da manhã');
  assert.equal(s.responder('quais são minhas tarefas?'), null);
  assert.equal(s.responder('entrevista'), null);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';

await import('../console/lista-presenca.js');
await import('../console/documentos-cas.js');
const DC = globalThis.PaulusDocumentosCas;
const hoje = new Date(2026, 11, 28);

test('declaração: nome, data e horário na frase', () => {
  const p = DC.pedido('Faça uma declaração de comparecimento para Maria da Silva hoje das 8h às 9h30', null, hoje);
  assert.deepEqual(p, { tipo: 'declaracao', nome: 'Maria da Silva', data: '28/12/2026', horario: 'das 08h00 às 09h30' });
});

test('encaminhamento: nome, destino e motivo', () => {
  const p = DC.pedido('encaminhamento de João Souza para o CREAS, motivo: acompanhamento familiar', null, hoje);
  assert.equal(p.nome, 'João Souza');
  assert.equal(p.destino, 'CREAS');
  assert.equal(p.motivo, 'acompanhamento familiar');
  const q = DC.pedido('gere um encaminhamento para o conselho tutelar de Ana Lima', null, hoje);
  assert.equal(q.destino, 'conselho tutelar');
  assert.equal(q.nome, 'Ana Lima');
});

test('pedido sem dados sai em branco, com a data de hoje', () => {
  const p = DC.pedido('faça um encaminhamento', null, hoje);
  assert.deepEqual(p, { tipo: 'encaminhamento', data: '28/12/2026' });
});

test('ajuste por "campo: valor" só depois de um documento', () => {
  const a = DC.pedido('declaração de comparecimento', null, hoje);
  const b = DC.pedido('nome: José Alves; cpf: 000.000.000-00', a, hoje);
  assert.equal(b.nome, 'José Alves');
  assert.equal(b.cpf, '000.000.000-00');
  assert.equal(DC.pedido('nome: José Alves', null, hoje), null);
});

test('perguntas e outros assuntos vão para o chat normal', () => {
  for (const t of ['como fazer um encaminhamento para o CAPS?', 'encaminhamento é obrigatório no PAIF', 'quero saber sobre encaminhamento',
    'o que é declaração de comparecimento', 'faça uma lista de presença com 30 nomes']) assert.equal(DC.pedido(t, null, hoje), null, t);
});

test('PDF sai editável, com os campos preenchidos', async () => {
  const { createRequire } = await import('node:module');
  const { readFileSync } = await import('node:fs');
  // as bibliotecas de vendor/ são UMD dentro de um pacote "module": carrega cada uma como script
  const carregar = (arq) => {
    const m = { exports: {} };
    new Function('module', 'exports', 'require', readFileSync(new URL('../vendor/' + arq, import.meta.url), 'utf8'))(m, m.exports, createRequire(import.meta.url));
    return m.exports;
  };
  const { jsPDF } = carregar('jspdf.umd.min.js'), PDFLib = carregar('pdf-lib.min.js');
  for (const [frase, campo, valor] of [['declaração de comparecimento para Maria da Silva 😀', 'texto', /Maria da Silva/], ['encaminhamento de João Souza para o CREAS', 'nome', /João Souza/]]) {
    const bytes = await DC.editavel(PDFLib, DC.montar(jsPDF, DC.pedido(frase, null, hoje)));
    const form = (await PDFLib.PDFDocument.load(bytes)).getForm();
    assert.match(form.getTextField(campo).getText(), valor);
    assert.ok(form.getFields().every((f) => !f.isReadOnly()));
  }
});

await import('../console/unidades.js');
await import('../console/emitidos.js');
const UN = globalThis.PaulusUnidades, EM = globalThis.PaulusEmitidos, LP = globalThis.PaulusListaPresenca;

test('unidade: comandos para escolher, sem sequestrar outros pedidos', () => {
  assert.deepEqual(UN.comando('usar o CRAS Cristiana'), { acao: 'escolher', id: 'cras' });
  assert.deepEqual(UN.comando('mudar para o CAS Vila Jardim'), { acao: 'escolher', id: 'cas' });
  assert.deepEqual(UN.comando('unidade: cras'), { acao: 'escolher', id: 'cras' });
  for (const t of ['abrir cras', 'cras', 'telefone do CRAS Cristiana', 'como usar o cras?', 'dados cas']) assert.equal(UN.comando(t), null, t);
});

test('ofício: destinatário, assunto e texto; pedido de redação vai para o chat', () => {
  const p = DC.pedido('faça um ofício para o Conselho Tutelar, assunto: visita conjunta, texto: Solicitamos apoio.', null, hoje);
  assert.deepEqual(p, { tipo: 'oficio', destino: 'Conselho Tutelar', assunto: 'visita conjunta', texto: 'Solicitamos apoio.', data: '28/12/2026' });
  assert.equal(DC.pedido('faça um ofício para a escola pedindo uma vaga', null, hoje), null);
  assert.equal(DC.pedido('faça um ofício sobre a reunião', null, hoje), null);
});

test('numeração: sequência por unidade, correção mantém e troca devolve o número', () => {
  const novo = (u) => EM.registrar({ tipo: 'oficio', unidade: u, data: '28/12/2026' });
  const a = novo('cras'), b = novo('cras'), c = novo('cas');
  assert.deepEqual([a.numero, b.numero, c.numero], ['001/2026', '002/2026', '001/2026']);
  b.assunto = 'corrigido';
  assert.equal(EM.registrar(b).numero, '002/2026');
  EM.liberar(b);
  assert.equal(novo('cras').numero, '002/2026');
  assert.match(EM.executar(EM.comando('próximo ofício: 47'), 'cras', hoje), /047\/2026/);
  assert.equal(novo('cras').numero, '047/2026');
  assert.match(EM.executar(EM.comando('próximo ofício: 3'), 'cras', hoje), /Não mudei/);
  EM.executar(EM.comando('anular ofício 1'), 'cras', hoje);
  assert.match(EM.executar(EM.comando('documentos emitidos'), 'cras', hoje), /001\/2026 · CRAS.*ANULADO/);
  assert.match(EM.csv(), /Anulado/);
});

test('registro guarda iniciais, não o nome; declaração não é numerada', () => {
  EM.registrar({ tipo: 'encaminhamento', unidade: 'cras', nome: 'Maria da Silva', data: '28/12/2026' });
  assert.equal(EM.ler().itens.at(-1).iniciais, 'M. S.');
  assert.equal(EM.registrar({ tipo: 'declaracao', unidade: 'cras' }).numero, undefined);
});

test('lista de presença aceita a unidade no pedido', () => {
  assert.equal(LP.pedido('faça uma lista de presença do CRAS com 10 nomes', null, hoje).unidade, 'cras');
});

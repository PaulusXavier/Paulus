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

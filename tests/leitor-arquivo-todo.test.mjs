import test from 'node:test';
import assert from 'node:assert/strict';
import '../console/leitor-nucleo.js';
import '../console/leitor-estudo.js';
import '../console/leitor-cerebro.js';

const C = globalThis.PaulusLeitorCerebro, E = globalThis.PaulusLeitorEstudo, N = globalThis.PaulusLeitorNucleo;
const lugar = (u) => 'p. ' + (u + 1);
const enche = (i) => 'A equipe acompanha o território e registra as visitas do período ' + i + ' com cuidado e continuidade. ';
const livro = (n, extra = {}) => Array.from({ length: n }, (_, i) => ({ i, blocos: [{ t: enche(i).repeat(12) + (extra[i] || '') }] }));

test('arquivo pequeno vai inteiro para a IA', () => {
  const c = C.contextoIA(E, livro(3), 'o que diz?', lugar, { folha: true });
  assert.equal(c.modo, 'inteiro');
  assert.deepEqual(c.paginas, [0, 1, 2]);
});

test('arquivo grande: acha o trecho no fim e respeita o teto', () => {
  const u = livro(400, { 390: 'O prazo para o recurso da condicionalidade é de trinta dias.' });
  const c = C.contextoIA(E, u, 'qual o prazo dos recursos?', lugar, { folha: true });
  assert.equal(c.modo, 'busca');
  assert.match(c.texto, /trinta dias/);
  assert.ok(c.paginas.includes(390));
  assert.ok(c.texto.length <= 11500);
  assert.match(C.contaEnvio(c, lugar), /p\. 391|outras/);
});

test('pedido sobre o todo leva amostras do começo ao fim', () => {
  const c = C.contextoIA(E, livro(200), 'resuma o documento inteiro', lugar, { folha: true });
  assert.equal(c.modo, 'panorama');
  assert.ok(c.paginas[0] === 0 && c.paginas[c.paginas.length - 1] === 199);
  assert.ok(c.paginas.some((p) => p > 80 && p < 120));
  assert.ok(c.texto.length <= 11500);
});

test('páginas pedidas pelo número restringem o envio', () => {
  const c = C.contextoIA(E, livro(100), 'explique as páginas 40 a 41', lugar, { folha: true });
  assert.deepEqual(c.paginas, [39, 40]);
});

test('campos preenchidos e comentários do PDF entram no texto', () => {
  const b = N.textoDasAnotacoes([
    { subtype: 'Widget', fieldType: 'Tx', fieldName: 'municipio', fieldValue: 'Bonfim' },
    { subtype: 'Widget', fieldType: 'Btn', fieldValue: 'Off' },
    { subtype: 'Text', contentsObj: { str: 'rever este item' } },
    { subtype: 'Popup', contentsObj: { str: 'rever este item' } }
  ]);
  assert.deepEqual(b.map((x) => x.t), ['Campo preenchido (municipio): Bonfim', 'Comentário no PDF: rever este item']);
});

test('prazos, datas e valores saem do arquivo inteiro, com a página', () => {
  const u = [
    { i: 0, blocos: [{ t: 'A família tem até 30 dias para apresentar o recurso. O encontro foi agradável.' }] },
    { i: 1, blocos: [{ t: 'A portaria vale desde 12 de março de 2026. O benefício é de R$ 600,00 por família.' }] }
  ];
  const f = C.fatos(E, u);
  assert.deepEqual([f.prazos.length, f.datas.length, f.valores.length], [1, 1, 1]);
  assert.equal(f.prazos[0].u, 0);
  assert.equal(f.valores[0].u, 1);
});

test('pedido da lista não engole pergunta sobre um prazo', () => {
  assert.equal(C.pedidoFatos('Quais são os prazos?'), 'prazos');
  assert.equal(C.pedidoFatos('datas e valores do documento'), 'datas');
  assert.equal(C.pedidoFatos('qual o prazo do recurso?'), '');
  assert.equal(C.pedidoFatos('quais os prazos do recurso'), '');
});

test('folha escaneada com carimbo: imagem grande e pouco texto', () => {
  const OPS = { paintImageXObject: 1, paintInlineImageXObject: 2, paintImageMaskXObject: 3 };
  assert.ok(N.folhaEmImagem({ fnArray: [1], argsArray: [['img', 1240, 1754]] }, OPS));
  assert.ok(!N.folhaEmImagem({ fnArray: [1], argsArray: [['logo', 300, 120]] }, OPS));
  const carimbo = [{ t: 'Documento assinado eletronicamente. Confira a autenticidade no portal oficial.' }];
  assert.ok(N.ocrTrazMais(carimbo, 'texto reconhecido '.repeat(20)));
  assert.ok(!N.ocrTrazMais(carimbo, 'pouco'));
});

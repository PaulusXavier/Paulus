import test from 'node:test';
import assert from 'node:assert/strict';
import '../console/leitor-nucleo.js';

const N = globalThis.PaulusLeitorNucleo;

test('leitor: resolve caminhos internos do EPUB', () => {
  assert.deepEqual(N.resolver('OEBPS/Text/c1.xhtml', '../Images/a%20b.png'), { caminho: 'OEBPS/Images/a b.png', frag: '' });
  assert.deepEqual(N.resolver('OEBPS/c1.xhtml', 'c2.xhtml#nota1'), { caminho: 'OEBPS/c2.xhtml', frag: 'nota1' });
  assert.deepEqual(N.resolver('OEBPS/c1.xhtml', '#n'), { caminho: 'OEBPS/c1.xhtml', frag: 'n' });
  assert.equal(N.temEsquema('javascript:alert(1)'), true);
  assert.equal(N.temEsquema('//exemplo.com/x.png'), true);
});

test('leitor: busca ignora acento e devolve posições do texto original', () => {
  const t = 'A proteção social e a PROTEÇÃO especial.';
  const r = N.buscar(t, 'protecao');
  assert.equal(r.length, 2);
  assert.equal(t.slice(r[0].ini, r[0].fim), 'proteção');
  assert.equal(N.buscar(t, 'a').length, 0);
});

test('leitor: andamento e localização são inversos', () => {
  const tam = [100, 300, 600];
  assert.equal(N.andamento(tam, 1, 0.5), 0.25);
  assert.deepEqual(N.localizar(tam, 0.25), { cap: 1, fracao: 0.5 });
  assert.deepEqual(N.localizar(tam, 1), { cap: 2, fracao: 1 });
});

test('leitor: tipos aceitos, CSS aproveitado e notas exportadas', () => {
  assert.equal(N.tipoDe('livro.EPUB', ''), 'epub');
  assert.equal(N.tipoDe('a.docx', ''), '');
  assert.deepEqual(N.estilosDoCss('p.c, .d{ text-align: center; background:url(http://x) }'), { c: ['lv-centro'], d: ['lv-centro'] });
  const md = N.notasEmTexto({ titulo: 'T', grifos: [{ pag: 2, texto: 'um  trecho', nota: 'ver' }] }, (g) => 'página ' + g.pag);
  assert.match(md, /> um trecho\n— página 2\n\nNota: ver/);
});

test('leitor: frases para a voz guardam a posição e cortam as longas', () => {
  const t = 'Primeira frase. Segunda, com ação!\n\nTítulo sem ponto\n' + 'palavra '.repeat(60);
  const f = N.frases(t);
  assert.equal(f[0].texto, 'Primeira frase.');
  assert.equal(t.slice(f[1].ini, f[1].fim), 'Segunda, com ação!');
  assert.equal(f[2].texto, 'Título sem ponto');
  assert.ok(f.every((x) => x.fim - x.ini <= 220));
  assert.equal(f.slice(3).map((x) => x.texto).join(' ').split(' ').length, 60);
});

test('leitor: dias seguidos não quebram antes de o dia acabar', () => {
  const hoje = new Date(2026, 11, 22);
  assert.equal(N.sequencia({ '2026-12-21': 600, '2026-12-20': 700 }, 10, hoje), 2);
  assert.equal(N.sequencia({ '2026-12-22': 600, '2026-12-21': 100 }, 10, hoje), 1);
});

test('leitor: cópia de segurança é conferida e junta sem perder grifos', () => {
  assert.equal(N.livroSeguro({ id: '../x', tipo: 'epub' }), null);
  const c = N.livroSeguro({ id: 'abcdef123456', tipo: 'pdf', capa: 'javascript:1', aberto: 9, pos: { pag: 4 }, grifos: [{ id: 'gabcd1', cor: 'verde', pag: 1, rects: [[0.1, 0.1, 0.2, 0.02], ['1;x', 0, 0, 0]] }, { id: 'gabcd2', cor: 'x" onload="', pag: 1 }] });
  assert.equal(c.capa, '');
  assert.equal(c.grifos.length, 1);
  assert.equal(c.grifos[0].rects.length, 1);
  const r = N.juntar({ id: c.id, aberto: 5, pos: { pag: 1 }, grifos: [{ id: 'gzzzz1' }], marcas: [] }, c);
  assert.deepEqual(r.pos, { pag: 4 });
  assert.equal(r.grifos.length, 2);
});

test('margens do PDF: acha a caixa do conteúdo e não corta página vazia', async () => {
  await import('../console/leitor-nucleo.js');
  const N = globalThis.PaulusLeitorNucleo || globalThis.window.PaulusLeitorNucleo;
  const px = new Uint8ClampedArray(100 * 100 * 4).fill(255);
  assert.deepEqual(N.caixaDoConteudo(px, 100, 100), [0, 0, 1, 1]);
  for (let y = 20; y < 80; y++) for (let x = 10; x < 90; x++) px.fill(0, (y * 100 + x) * 4, (y * 100 + x) * 4 + 3);
  const [x, y, w, h] = N.caixaDoConteudo(px, 100, 100);
  assert.ok(x > 0.07 && x <= 0.1 && y > 0.17 && y <= 0.2 && w >= 0.8 && w < 0.86 && h >= 0.6 && h < 0.66);
});

test('leitor: a busca atravessa linhas, hífen de fim de linha e espaços repetidos', () => {
  assert.equal(N.buscar('um exem-\nplo simples', 'exemplo').length, 1);
  assert.equal(N.buscar('assistência\n  social básica', 'assistencia social').length, 1);
  assert.equal(N.buscar('pro\u00adteção', 'protecao').length, 1);
  assert.equal(N.textoCorrido('o exem-\nplo\nfinal'), 'o exemplo final');
});

test('leitor: giro dos grifos é reversível e a cópia guarda giro e ponto da página', () => {
  const r = [0.1, 0.2, 0.3, 0.05];
  for (const g of [0, 90, 180, 270]) N.girarRet(N.girarRet(r, g), -g).forEach((v, i) => assert.ok(Math.abs(v - r[i]) < 1e-9));
  const l = N.livroSeguro({ id: 'abcdef123456', tipo: 'pdf', giro: 90, pos: { pag: 3, f: 0.4 } });
  assert.equal(l.giro, 90);
  assert.deepEqual(l.pos, { pag: 3, f: 0.4 });
});

async function jszip() {
  await import('../vendor/jszip.min.js');
  return globalThis.JSZip;
}

test('leitor: ZIP lido por partes devolve o mesmo que foi guardado, com e sem compressão', async () => {
  const Z = await jszip();
  const z = new Z();
  const longo = 'proteção social básica '.repeat(2000);
  z.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  z.file('OEBPS/capítulo 1.xhtml', longo, { compression: 'DEFLATE' });
  const lido = await N.abrirZipBlob(new Blob([await z.generateAsync({ type: 'uint8array' })]));
  assert.equal(await lido.texto('OEBPS/capítulo 1.xhtml'), longo);
  assert.equal(await lido.texto('mimetype'), 'application/epub+zip');
  assert.equal(lido.tamanho('OEBPS/capítulo 1.xhtml'), Buffer.byteLength(longo));
  assert.equal(await lido.texto('não existe'), '');
  assert.equal((await lido.blob('mimetype', 'text/plain')).type, 'text/plain');
  await assert.rejects(N.abrirZipBlob(new Blob(['isto não é um zip, só texto comum'])), /ZIP danificado/);
});

test('leitor: a cópia montada por referência é um ZIP válido (CRC conferido)', async () => {
  const Z = await jszip();
  const dados = new Uint8Array(3 * 1024 * 1024 + 7).map((_, i) => (i * 31) % 251);
  const copia = await N.montarZip([{ nome: 'leitor.json', blob: new Blob(['{"versao":1}']) }, { nome: 'arquivos/abc123', blob: new Blob([dados]) }]);
  const volta = await Z.loadAsync(new Uint8Array(await copia.arrayBuffer()), { checkCRC32: true });
  assert.equal(await volta.file('leitor.json').async('string'), '{"versao":1}');
  assert.deepEqual(await volta.file('arquivos/abc123').async('uint8array'), dados);
  const lido = await N.abrirZipBlob(copia);
  assert.equal((await lido.blob('arquivos/abc123')).size, dados.length);
  assert.equal(N.tamanhoLegivel(85 * 1048576), '85 MB');
});

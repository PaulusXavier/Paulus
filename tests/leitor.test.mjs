import test from 'node:test';
import assert from 'node:assert/strict';
import '../console/leitor-nucleo.js';

test('leitor: título grande em duas linhas fica num bloco só', () => {
  const N = globalThis.PaulusLeitorNucleo;
  const it = (str, y, alt) => ({ str, transform: [alt, 0, 0, alt, 60, y], width: str.length * 6, height: alt });
  const corpo = [0, 1, 2, 3, 4].map((i) => it('linha comum do corpo do texto, sem nada especial ' + i, 700 - i * 12, 10));
  const ps = N.paragrafosDoPdf([it('Acompanhamento familiar: um estudo no', 770, 18), it('CRAS', 748, 18), ...corpo]);
  assert.equal(ps[0].t, 'Acompanhamento familiar: um estudo no CRAS');
});

test('leitor: busca acha palavra partida no fim da linha com hífen invisível', () => {
  const N = globalThis.PaulusLeitorNucleo;
  assert.equal(N.buscar('a vincu\u00ad\nlação das famílias', 'vinculação', 10).length, 1);
});

test('leitor: rodapé escrito antes do texto não entra na frase, e cabeçalho repetido sai', () => {
  const N = globalThis.PaulusLeitorNucleo;
  const it = (str, y) => ({ str, transform: [12, 0, 0, 12, 60, y], width: str.length * 5, height: 12 });
  const ps = N.paragrafosDoPdf([it('Revista de Teste, v. 1', 800), it('102', 30), it('planejamento das ações da equipe.', 760)]);
  assert.deepEqual(ps.map((p) => p.t), ['Revista de Teste, v. 1', 'planejamento das ações da equipe.']);
  const outra = [{ t: 'Revista de Teste, v. 2' }, { t: 'Outro parágrafo qualquer.' }];
  assert.deepEqual(N.semCabecalho(ps, [outra]).map((p) => p.t), ['planejamento das ações da equipe.']);
  assert.equal(N.semCabecalho(ps, [[{ t: 'Texto diferente no alto.' }]]).length, 2);
});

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

// pedaço de texto como o pdf.js entrega
const it = (str, x, y, h = 10, width = str.length * 5) => ({ str, transform: [h, 0, 0, h, x, y], width, height: h });

test('leitor: texto ajustável junta linhas em parágrafos, tira hífen e número de página', () => {
  const ps = N.paragrafosDoPdf([
    it('Capítulo um', 72, 700, 18),
    it('O acompanhamento exige escuta e registro cuida-', 90, 670, 10, 300),
    it('dosos de cada família, para que torna-', 72, 656, 10, 300),
    it('se possível agir.', 72, 642, 10, 80),
    it('Outro parágrafo começa aqui.', 90, 628, 10, 150),
    it('7', 300, 40)
  ]);
  assert.deepEqual(ps.map((p) => p.titulo), [true, false, false]);
  assert.equal(ps[1].t, 'O acompanhamento exige escuta e registro cuidadosos de cada família, para que torna-se possível agir.');
  assert.equal(ps[2].t, 'Outro parágrafo começa aqui.');
  assert.deepEqual(N.paragrafosDoPdf([]), []);
});

test('leitor: texto ajustável separa palavras em pedaços da mesma linha e respeita colunas', () => {
  const ps = N.paragrafosDoPdf([it('coluna', 72, 500, 10, 30), it('um segue', 106, 500, 10, 40), it('até o fim', 72, 486), it('da coluna dois', 320, 700)]);
  assert.equal(ps.map((p) => p.t).join(' '), 'coluna um segue até o fim da coluna dois');
});

test('leitor: grifo guardado pelo texto é reencontrado, o mais perto de onde foi feito', () => {
  const t = 'a família. Depois, a família de novo; registro cuidadoso.';
  assert.equal(N.acharTrecho(t, 'a família', 20).ini, t.lastIndexOf('a família'));
  assert.equal(N.acharTrecho(t, 'a família').ini, 0);
  const o = N.acharTrecho(t, 'registro cuida- doso');
  assert.equal(t.slice(o.ini, o.fim), 'registro cuidadoso');
  assert.equal(N.acharTrecho(t, 'nada disso'), null);
});

test('leitor: cópia de segurança guarda o modo texto, o OCR e a posição', () => {
  const b = N.livroSeguro({ id: 'abcdef123456', tipo: 'pdf', texto: true, pos: { pag: 3, off: 40 }, ocr: { 3: 'lido', x: 'não', 4: 5 }, grifos: [{ id: 'gabcd1', cor: 'azul', pag: 3, ini: 12, texto: 'x', rects: [] }] });
  assert.equal(b.texto, true);
  assert.deepEqual(b.pos, { pag: 3, off: 40 });
  assert.deepEqual(b.ocr, { 3: 'lido' });
  assert.equal(b.grifos[0].ini, 12);
});

test('leitor: grifo de PDF salvo sem página (versões antigas) continua sendo de PDF na cópia', () => {
  const b = N.livroSeguro({ id: 'abcdef123456', tipo: 'pdf', grifos: [{ id: 'gabcd1', cor: 'azul', pag: 0, texto: 'x', rects: [[0.1, 0.1, 0.1, 0.01]] }] });
  assert.equal(b.grifos[0].pag, 0);
  assert.equal(b.grifos[0].rects.length, 1);
});

test('leitor: OCR vira parágrafos', () => {
  assert.deepEqual(N.paragrafosDoOcr('um cuida-\ndo\n\ndois').map((p) => p.t), ['um cuidado', 'dois']);
});

test('leitor: hífen de fim de linha só fica quando é pronome ou composto', () => {
  const linha = (s, y) => ({ str: s, transform: [11, 0, 0, 11, 50, y], width: 200, height: 11 });
  const junta = (w) => { const [a, b] = w.split('/'); return N.paragrafosDoPdf([linha('um texto ' + a + '-', 700), linha(b + ' segue aqui', 686)])[0].t.split(' ')[2]; };
  for (const w of ['vincu/lo', 'mode/los', 'pe/las', 'ba/se', 'análi/se', 'clas/se', 'hipóte/se', 'no/me', 'me/nos', 'alu/nos', 'par/te', 'deta/lhe']) assert.equal(junta(w), w.replace('/', ''), w);
  for (const w of ['torna/se', 'trata/se', 'fazê/lo', 'garanti/los', 'informou/nos', 'dá/se', 'tornar/se', 'bem/estar', 'pós/graduação']) assert.equal(junta(w), w.replace('/', '-'), w);
  // voz e OCR seguem a mesma regra
  assert.equal(N.textoCorrido('o vincu-\nlo torna-\nse forte'), 'o vinculo torna-se forte');
  // o próprio texto tira a dúvida
  assert.equal(N.textoCorrido('o contra-turno e o contra-\nturno'), 'o contra-turno e o contra-turno');
});

test('leitor: o trecho da busca não mostra palavra partida nem blocos colados', () => {
  const t = 'o acompanhamento fami-\nliar no território.Capítulo 2';
  const [r] = N.buscar(t, 'familiar', 10, [t.indexOf('Capítulo')]);
  assert.equal(r.achado, 'familiar');
  assert.equal(t.slice(r.ini, r.fim), 'fami-\nliar');
  assert.ok(r.depois.includes('território. Capítulo 2'), r.depois);
});

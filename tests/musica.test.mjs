import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const sandbox = { window: {}, Date, Math, JSON, Object, String, Number, Array, isFinite, Uint8Array, parseInt, RegExp };
vm.runInNewContext(readFileSync(new URL('../console/musica.js', import.meta.url), 'utf8'), sandbox);
const M = sandbox.window.PaulusMusica;
const J = (x) => JSON.parse(JSON.stringify(x));

// ---------------------------------------------------------------- construtores de ID3 para o teste
const latin1 = (t) => Uint8Array.from([...t].map((c) => c.charCodeAt(0) & 255));
const utf8 = (t) => new Uint8Array(Buffer.from(t, 'utf8'));
const utf16 = (t) => { const b = Buffer.from(t, 'utf16le'); return new Uint8Array(Buffer.concat([Buffer.from([0xff, 0xfe]), b])); };
const cat = (...p) => { const o = []; for (const x of p) o.push(...x); return Uint8Array.from(o); };
const syncsafe = (n) => [(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127];
const be32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];

function quadro(ver, id, dados) {
  if (ver === 2) return cat(latin1(id), [(dados.length >> 16) & 255, (dados.length >> 8) & 255, dados.length & 255], dados);
  return cat(latin1(id), ver === 4 ? syncsafe(dados.length) : be32(dados.length), [0, 0], dados);
}
const texto = (enc, bytes) => cat([enc], bytes);
function tag(ver, quadros, flags = 0) {
  const corpo = cat(...quadros);
  return cat(latin1('ID3'), [ver, 0, flags], syncsafe(corpo.length), corpo);
}
const JPG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 0xff, 0xd9]);

test('ID3v2.3: título, artista, álbum, ano e faixa (latin1 e UTF-16)', () => {
  const b = tag(3, [
    quadro(3, 'TIT2', texto(0, latin1('Coração Selvagem'))),
    quadro(3, 'TPE1', texto(1, utf16('Zé Ramalho'))),
    quadro(3, 'TALB', texto(0, latin1('Frevoador'))),
    quadro(3, 'TYER', texto(0, latin1('1992'))),
    quadro(3, 'TRCK', texto(0, latin1('3/12')))
  ]);
  const r = J(M.lerID3(b));
  assert.equal(r.titulo, 'Coração Selvagem'); assert.equal(r.artista, 'Zé Ramalho'); assert.equal(r.album, 'Frevoador');
  assert.equal(r.ano, '1992'); assert.equal(r.n, 3); assert.equal(r.capa, null);
});

test('ID3v2.4: tamanhos syncsafe, UTF-8, TDRC e artista do álbum', () => {
  const b = tag(4, [
    quadro(4, 'TIT2', texto(3, utf8('Ó Paí, Ó'))),
    quadro(4, 'TPE1', texto(3, utf8('Gilberto Gil'))),
    quadro(4, 'TPE2', texto(3, utf8('Vários'))),
    quadro(4, 'TDRC', texto(3, utf8('2004-05-06'))),
    quadro(4, 'TPOS', texto(3, utf8('2/2')))
  ]);
  const r = J(M.lerID3(b));
  assert.equal(r.titulo, 'Ó Paí, Ó'); assert.equal(r.artista, 'Gilberto Gil'); assert.equal(r.albArtista, 'Vários'); assert.equal(r.ano, '2004'); assert.equal(r.disco, 2);
});

test('ID3v2.2: quadros de 3 letras e capa PIC', () => {
  const pic = cat([0], latin1('JPG'), [3], [0], JPG);
  const r = M.lerID3(tag(2, [quadro(2, 'TT2', texto(0, latin1('Faixa'))), quadro(2, 'TP1', texto(0, latin1('Banda'))), quadro(2, 'TRK', texto(0, latin1('7'))), quadro(2, 'PIC', pic)]));
  assert.equal(r.titulo, 'Faixa'); assert.equal(r.artista, 'Banda'); assert.equal(r.n, 7);
  assert.equal(r.capa.mime, 'image/jpeg'); assert.equal(r.capa.dados.length, JPG.length); assert.equal(r.capa.dados[0], 0xff);
});

test('ID3: APIC prefere a capa frontal e lê o tipo MIME', () => {
  const apic = (tipo, mime, dados) => quadro(3, 'APIC', cat([0], latin1(mime), [0], [tipo], latin1('desc'), [0], dados));
  const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13, 1, 2, 3, 4, 5]);
  const r = M.lerID3(tag(3, [apic(0, 'image/jpeg', JPG), apic(3, 'image/png', PNG)]));
  assert.equal(r.capa.mime, 'image/png'); assert.equal(r.capa.dados[0], 0x89);
});

test('ID3: tag cortada, versão desconhecida ou lixo não quebra', () => {
  assert.equal(M.lerID3(null), null);
  assert.equal(M.lerID3(Uint8Array.from([1, 2, 3])), null);
  assert.equal(M.lerID3(cat(latin1('ID3'), [9, 0, 0], syncsafe(10), new Uint8Array(10))), null);
  const inteira = tag(3, [quadro(3, 'TIT2', texto(0, latin1('Titulo inteiro')))]);
  const cortada = inteira.subarray(0, inteira.length - 5);
  assert.doesNotThrow(() => M.lerID3(cortada));
  assert.equal(M.lerID3(cortada).titulo, '');   // quadro incompleto é ignorado, sem texto pela metade
  const absurdo = cat(latin1('ID3'), [3, 0, 0], syncsafe(30), latin1('TIT2'), be32(999999), [0, 0], new Uint8Array(16));
  assert.equal(M.lerID3(absurdo).titulo, '');
});

test('ID3v1: lê os 128 bytes finais (e a faixa)', () => {
  const campo = (t, n) => { const o = new Uint8Array(n); o.set(latin1(t).subarray(0, n)); return o; };
  const v1 = cat(latin1('TAG'), campo('Velha Canção', 30), campo('Banda Antiga', 30), campo('Disco 1', 30), latin1('1985'), campo('', 28), [0, 5, 12]);
  const arq = cat(new Uint8Array(500), v1);
  const r = J(M.lerID3v1(arq));
  assert.equal(r.titulo, 'Velha Canção'); assert.equal(r.artista, 'Banda Antiga'); assert.equal(r.album, 'Disco 1'); assert.equal(r.ano, '1985'); assert.equal(r.n, 5);
  assert.equal(M.lerID3v1(new Uint8Array(500)), null);
});

test('nome do arquivo vira título, artista e número da faixa', () => {
  assert.deepEqual(J(M.nomeDoArquivo('01 - Legião Urbana - Tempo Perdido.mp3')), { n: 1, artista: 'Legião Urbana', titulo: 'Tempo Perdido' });
  assert.deepEqual(J(M.nomeDoArquivo('Pais_e_Filhos.MP3')), { n: 0, artista: '', titulo: 'Pais e Filhos' });
  assert.deepEqual(J(M.nomeDoArquivo('C:\\musicas\\12. Sozinho.mp3')), { n: 12, artista: '', titulo: 'Sozinho' });
  assert.equal(M.nomeDoArquivo('2112.mp3').titulo, '2112');          // número sozinho é o título, não a faixa
});

test('tempo, duração longa e tamanho em português', () => {
  assert.equal(M.tempo(0), '0:00'); assert.equal(M.tempo(65.4), '1:05'); assert.equal(M.tempo(3725), '1:02:05'); assert.equal(M.tempo(NaN), '--:--'); assert.equal(M.tempo(-3), '--:--');
  assert.equal(M.tempoLongo(0), '0 min'); assert.equal(M.tempoLongo(20), '1 min'); assert.equal(M.tempoLongo(5400), '1 h 30 min'); assert.equal(M.tempoLongo(7200), '2 h'); assert.equal(M.tempoLongo(3599), '1 h');
  assert.equal(M.tamanho(512), '1 KB'); assert.equal(M.tamanho(5 * 1048576), '5,0 MB'); assert.equal(M.tamanho(250 * 1048576), '250 MB'); assert.equal(M.tamanho(3 * 1073741824), '3,0 GB');
});

const faixa = (id, titulo, artista, album, n, dur, extra = {}) => M.indexar({ id, titulo, artista, album, albArtista: '', n, disco: 0, dur, add: 0, ...extra });
const BIB = [
  faixa('a', 'Pais e Filhos', 'Legião Urbana', 'Dois', 2, 308, { add: 3 }),
  faixa('b', 'Tempo Perdido', 'Legião Urbana', 'Dois', 1, 300, { add: 2 }),
  faixa('c', 'Águas de Março', 'Elis Regina', 'Elis & Tom', 1, 215, { add: 1 }),
  faixa('d', 'Sem tag', '', '', 0, 100, { add: 4 }),
  faixa('e', 'Aquarela', 'Toquinho', 'Aquarela', 1, 180, { add: 5 })
];

test('busca ignora acento, maiúscula e exige todos os termos', () => {
  assert.deepEqual(M.filtrar(BIB, 'aguas marco').map((f) => f.id), ['c']);
  assert.deepEqual(M.filtrar(BIB, 'LEGIAO tempo').map((f) => f.id), ['b']);
  assert.deepEqual(M.filtrar(BIB, 'elis tom').map((f) => f.id), ['c']);
  assert.equal(M.filtrar(BIB, '').length, 5);
  assert.equal(M.filtrar(BIB, 'xyz').length, 0);
});

test('ordenar: artista > álbum > faixa; vazios sempre no fim; não muda a lista original', () => {
  const copia = BIB.map((f) => f.id);
  assert.deepEqual(M.ordenar(BIB, 'artista', 1).map((f) => f.id), ['c', 'b', 'a', 'e', 'd']);
  assert.deepEqual(M.ordenar(BIB, 'artista', -1).map((f) => f.id), ['e', 'b', 'a', 'c', 'd']);   // desc inverte só os artistas (faixas do mesmo álbum seguem 1, 2); vazio continua no fim
  assert.deepEqual(M.ordenar(BIB, 'titulo', 1).map((f) => f.id), ['c', 'e', 'a', 'd', 'b']);
  assert.deepEqual(M.ordenar(BIB, 'dur', -1).map((f) => f.id), ['a', 'b', 'c', 'e', 'd']);
  assert.deepEqual(M.ordenar(BIB, 'add', -1).map((f) => f.id), ['e', 'd', 'a', 'b', 'c']);
  assert.deepEqual(BIB.map((f) => f.id), copia);
});

test('agrupar mantém a ordem de chegada', () => {
  const g = M.agrupar(BIB, (f) => f._a);
  assert.deepEqual(J(g.map((x) => [x.chave, x.faixas.length])), [['legiao urbana', 2], ['elis regina', 1], ['', 1], ['toquinho', 1]]);
});

test('aleatório: embaralhar mantém os mesmos itens e não mexe no original', () => {
  const orig = [1, 2, 3, 4, 5, 6, 7, 8];
  let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const e = M.embaralhar(orig, rand);
  assert.deepEqual([...e].sort(), orig); assert.deepEqual(orig, [1, 2, 3, 4, 5, 6, 7, 8]); assert.notDeepEqual(e, orig);
});

test('fila: montar em ordem, a partir de uma faixa, e no aleatório começando pela escolhida', () => {
  const ids = ['a', 'b', 'c', 'd'];
  assert.deepEqual(J(M.montarFila(ids, 2, false)), { fila: ids, origem: ids, pos: 2 });
  const m = M.montarFila(ids, 2, true, () => 0.3);
  assert.equal(m.fila[0], 'c'); assert.equal(m.pos, 0); assert.deepEqual([...m.fila].sort(), ids); assert.deepEqual(J(m.origem), ids);
  assert.deepEqual(J(M.montarFila([], 0, true)), { fila: [], origem: [], pos: -1 });
});

test('fila: próxima e anterior com repetir desligado, tudo e uma', () => {
  assert.equal(M.proximaPos(3, 0, 'off', true), 1);
  assert.equal(M.proximaPos(3, 2, 'off', true), -1);          // acabou: para
  assert.equal(M.proximaPos(3, 2, 'all', true), 0);           // volta ao início
  assert.equal(M.proximaPos(3, 1, 'one', true), 1);           // repete a mesma ao terminar sozinha
  assert.equal(M.proximaPos(3, 1, 'one', false), 2);          // mas "próxima" manual avança
  assert.equal(M.proximaPos(0, 0, 'all', true), -1);
  assert.equal(M.posAnterior(3, 2, 'off'), 1); assert.equal(M.posAnterior(3, 0, 'off'), 0); assert.equal(M.posAnterior(3, 0, 'all'), 2);
});

test('fila: ligar e desligar o aleatório preserva o passado e a faixa atual', () => {
  const origem = ['a', 'b', 'c', 'd', 'e'];
  const ligado = M.reordenarFila(origem, origem, 1, true, () => 0.9);
  assert.deepEqual(ligado.slice(0, 2), ['a', 'b']); assert.deepEqual([...ligado].sort(), origem);
  const volta = M.reordenarFila(ligado, origem, 1, false);
  assert.deepEqual(volta, origem);
});

test('reconhece arquivos de áudio por tipo ou extensão', () => {
  assert.ok(M.ehAudio({ name: 'a.mp3', type: '' })); assert.ok(M.ehAudio({ name: 'x', type: 'audio/mpeg' })); assert.ok(M.ehAudio({ name: 'A.FLAC', type: '' }));
  assert.ok(!M.ehAudio({ name: 'foto.jpg', type: 'image/jpeg' })); assert.ok(!M.ehAudio(null));
});

test('integração: botão, script, CSP de mídia, cache offline e comandos estão ligados', () => {
  const html = readFileSync(new URL('../console/index.html', import.meta.url), 'utf8');
  assert.match(html, /<button id="mu"/); assert.match(html, /<script src="musica\.js"><\/script>/); assert.match(html, /media-src 'self' blob:/);
  assert.match(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), /'musica\.js'/);
  const build = readFileSync(new URL('../scripts/build.mjs', import.meta.url), 'utf8');
  assert.equal((build.match(/'musica\.js'/g) || []).length, 2);
  const con = readFileSync(new URL('../console/console.js', import.meta.url), 'utf8');
  assert.match(con, /id: 'painel-musica'/); assert.match(con, /'musica-pausar'/); assert.match(con, /mu: 'Música'/);
});

test('ID3: emoji (UTF-8 de 4 bytes) no título não vira lixo', () => {
  const b = tag(3, [quadro(3, 'TIT2', texto(3, utf8('Oi 😀 fim')))]);
  assert.equal(M.lerID3(b).titulo, 'Oi 😀 fim');
});

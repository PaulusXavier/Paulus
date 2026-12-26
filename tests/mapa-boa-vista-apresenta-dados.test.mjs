import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../modelos/mapa-boa-vista-3d-didatico-v1.html', import.meta.url), 'utf8');
const ini = html.indexOf('// <<APRES-DADOS-PURA'), fim = html.indexOf('// APRES-DADOS-PURA>>');
const slides = new Function(html.slice(ini, fim) + '\nreturn slidesDosDados;')();
const itens = ['Centro', 'Asa Branca', 'Caimbé', 'Pintolândia', 'Cambará', 'Aeroporto', 'Canarinho']
  .map((nome, i) => ({ id: 'b' + i, nome, v: (i + 1) * 10, pop: i === 6 ? 100 : 5000, zona: i < 3 ? 'Norte' : 'Sul' }));
const base = { rotulo: 'Famílias (soma)', modo: 'soma', origem: 't.csv', itens, totalBairros: 61, linhas: 9, ligadas: 7, ignoradas: 0, escondidos: 0, filtro: '', perfil: [], fmt: (v) => String(v) };
const texto = (l) => l.map((s) => s.t + ' ' + s.n + ' ' + s.g.map((b) => b.join(' ')).join(' ')).join('\n');

test('mapa de Boa Vista: a tabela colocada vira slides com total, ranking, zona e proporção', () => {
  const l = slides(base), t = texto(l);
  assert.match(t, /Total nos bairros do mapa: 280/);
  assert.ok(l.some((s) => s.sel === 'b6' && s.t === 'Destaque: Canarinho'));
  assert.ok(l.some((s) => s.t === 'Concentração') && l.some((s) => s.t === 'Por zona da cidade'));
  const ph = l.find((s) => s.metrica === 'porhab');
  assert.ok(ph && !ph.g.some((b) => b[0] === 'Canarinho'), 'bairro com poucos moradores fora do ranking proporcional');
  assert.match(t, /2 ficaram de fora do mapa/);
});

test('mapa de Boa Vista: média e % não são somadas; sem dado não há slides', () => {
  const t = texto(slides({ ...base, modo: 'media' }));
  assert.doesNotMatch(t, /Total nos bairros|Concentração|Por zona|mil moradores/);
  assert.deepEqual(slides({ ...base, itens: [] }), []);
});

test('mapa de Boa Vista: grupo com menos de 5 registros não é detalhado nos slides', () => {
  const perfil = [{ rot: 'Raça', total: 30, sem: 0, itens: [{ r: 'Parda', n: 27 }, { r: 'Indígena', n: 3 }] }];
  const s = slides({ ...base, modo: 'contar', perfil }).find((x) => x.t === 'Nos registros: Raça');
  assert.deepEqual(s.g.map((b) => [b[0], b[1]]), [['Parda', 27], ['Demais', 3]]);
});

test('mapa de Boa Vista: a apresentação dos dados é refeita ao colocar e ao limpar a tabela', () => {
  assert.equal(html.match(/adAtualizar === "function"\) adAtualizar\(\)/g).length, 2);
  for (const id of ['adAviso', 'adVer', 'adBaixa', 'apG']) assert.ok(html.includes('id="' + id + '"'), id);
});

test('mapa de Boa Vista: achados e rede de assistência entram nos slides', () => {
  const l = slides({ ...base, itens: itens.map((x, i) => ({ ...x, social: i === 0 ? 2 : 0 })) });
  assert.match(l.find((s) => s.t === 'Principais achados').n, /Maior: Canarinho \(70\)/);
  assert.match(texto(l), /nenhuma no diretório/);
});

test('mapa de Boa Vista: o PowerPoint tem um slide por item, textos escapados e a imagem', () => {
  const pptx = new Function(html.slice(ini, fim) + '\nreturn adPptx;')();
  const zip = pptx([{ t: 'A & B', n: 'x\ny', g: [['Centro', 3, '3']], img: new Uint8Array([255, 216, 255, 217]), iw: 4, ih: 3 }, { t: 'C', n: '', g: [] }], 'rodapé');
  const s = Buffer.from(zip).toString('utf8');
  assert.equal(s.slice(0, 2), 'PK');
  for (const p of ['ppt/slides/slide1.xml', 'ppt/slides/slide2.xml', 'ppt/media/image1.jpeg', 'A &amp; B']) assert.ok(s.includes(p), p);
});

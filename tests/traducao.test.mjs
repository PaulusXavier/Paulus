import test from 'node:test';
import assert from 'node:assert/strict';
import '../console/leitor-nucleo.js';
import { criarManipulador } from '../worker/handler.mjs';
import { APPS } from '../worker/apps.mjs';

const N = globalThis.PaulusLeitorNucleo;
const ORIGEM = 'https://paulusxavier.github.io';
const pedido = corpo => new Request('https://paulus.example/traduzir', { method: 'POST', headers: { Origin: ORIGEM, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
const ambiente = chamadas => ({ ALLOWED_ORIGINS: ORIGEM, AI: { run: async (modelo, dados) => { chamadas.push({ modelo, dados }); return { translated_text: 'PT: ' + dados.text }; } } });

test('tradução: reconhece o idioma do texto', () => {
  assert.equal(N.idiomaDoTexto('The goal of the field is to design an integrated system that combines a range of abilities, such as behaviors and reasoning, in the form of an intelligent robot for the study of cognition and its foundations in science.'), 'en');
  assert.equal(N.idiomaDoTexto('O objetivo da área é projetar um sistema integrado que combina uma série de habilidades, como os comportamentos e o raciocínio, na forma de um robô inteligente para o estudo da cognição e dos seus fundamentos na ciência, que não é nova.'), 'pt');
  assert.equal(N.idiomaDoTexto('curto demais'), '');
});

test('tradução: tira cabeçalho corrido e aviso de download', () => {
  const ps = [{ t: '192 D. Vernon' }, { t: '10.2.1 The Cognitivist Paradigm' }, { t: 'Body.' }, { t: 'Downloaded from http://direct.mit.edu/x.pdf by guest' }];
  assert.deepEqual(N.semMoldura(ps).map(p => p.t), ['10.2.1 The Cognitivist Paradigm', 'Body.']);
  assert.equal(N.semMoldura([{ t: '10 Cognitive Architectures', titulo: true }, { t: 'David Vernon' }]).length, 2);
});

test('tradução: pedaços são curtos, não perdem texto e não cortam em "et al."', () => {
  const t = 'Cognition matters (Laird et al. 1987). ' + 'It is studied by many people. '.repeat(40);
  const p = N.pedacos(t, 120);
  assert.ok(p.every(x => x.length <= 120));
  assert.equal(p.join(' '), t.trim());
  assert.ok(p[0].includes('et al. 1987'));
});

test('tradução: alemão e italiano, o que não se traduz, documento e chave de memória', () => {
  assert.equal(N.idiomaDoTexto('Der Hund und die Katze sind in dem Haus mit einem Kind, das nicht schläft, und der Vater ist auf der Arbeit für die ganze Woche von morgens bis abends mit den Kollegen.'), 'de');
  assert.equal(N.idiomaDoTexto('Il gatto e il cane sono nella casa della nonna, che non è lontana, con una bambina che gioca per tutto il giorno alla finestra della cucina dei vicini di casa.'), 'it');
  assert.equal(N.ehTraduzivel('https://exemplo.org/a doi: 10.1000/xyz 2024'), false);
  assert.equal(N.ehTraduzivel('Chapter 2'), true);
  assert.equal(N.temDocumento('CPF 123.456.789-01'), true);
  assert.notEqual(N.chaveTexto('en', 'a b'), N.chaveTexto('fr', 'a b'));
});

test('Worker /traduzir: uma chamada por trecho, na ordem', async () => {
  const chamadas = [];
  const r = await criarManipulador({ base: [], apps: APPS })(pedido({ de: 'en', trechos: ['One.', 'Two.'] }), ambiente(chamadas));
  assert.equal(r.status, 200);
  assert.deepEqual((await r.json()).traducoes, ['PT: One.', 'PT: Two.']);
  assert.deepEqual(chamadas[0], { modelo: '@cf/meta/m2m100-1.2b', dados: { text: 'One.', source_lang: 'en', target_lang: 'pt' } });
});

test('Worker /traduzir: recusa pedido inválido e documento, sem chamar a IA', async () => {
  const chamadas = [], m = criarManipulador({ base: [], apps: APPS });
  for (const [corpo, status] of [[{ de: 'xx', trechos: ['a'] }, 400], [{ de: 'en', trechos: [] }, 400], [{ de: 'en', trechos: Array(21).fill('a') }, 400], [{ de: 'en', trechos: ['CPF 123.456.789-01'] }, 422]]) {
    assert.equal((await m(pedido(corpo), ambiente(chamadas))).status, status);
  }
  assert.equal(chamadas.length, 0);
});

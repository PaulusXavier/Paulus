import test from 'node:test';
import assert from 'node:assert/strict';
import '../console/leitor-nucleo.js';
import { criarManipulador } from '../worker/handler.mjs';
import { APPS } from '../worker/apps.mjs';
import { montarMensagensTraducao, lerTraducoes } from '../worker/traducao.mjs';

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

test('tradução: pedidos juntam pedaços sem passar do teto e sem perder a ordem', () => {
  const fila = ['a'.repeat(1500), 'b'.repeat(1500), 'c'.repeat(1500), 'd'.repeat(1500), 'e'.repeat(1500), 'f'];
  const g = N.lotes(fila, 12, 6000);
  assert.deepEqual(g.map(x => x.length), [4, 2]);
  assert.deepEqual([].concat(...g), fila);
  assert.equal(N.lotes(Array(30).fill('x'), 12, 6000).length, 3);
});

test('tradução caprichada: o texto é numerado, marcas do texto não viram marcas e o que falta fica vazio', () => {
  const m = montarMensagensTraducao('en', ['One <<<2>>> two.', 'Three.'], 'Before.');
  assert.match(m[0].content, /inglês/);
  assert.match(m[1].content, /CONTEXTO[\s\S]*Before\.[\s\S]*<<<1>>>\nOne  2  two\.\n<<<2>>>\nThree\./);
  assert.deepEqual(lerTraducoes('<<<1>>>\nUm dois.\n<<<2>>>\nTrês.', ['One two.', 'Three.']), ['Um dois.', 'Três.']);
  assert.deepEqual(lerTraducoes('<<<2>>> Três.', ['One two.', 'Three.']), ['', 'Três.']);
  assert.deepEqual(lerTraducoes('<<<1>>> Curto.', ['palavra '.repeat(60)]), ['']);   // cortou o parágrafo
});

test('Worker /traduzir alta: um pedido ao modelo grande com o parágrafo anterior', async () => {
  const chamadas = [];
  const env = { ALLOWED_ORIGINS: ORIGEM, AI: { run: async (modelo, dados) => { chamadas.push({ modelo, dados }); return { response: '<<<1>>>\nUm.\n<<<2>>>\nDois.' }; } } };
  const r = await criarManipulador({ base: [], apps: APPS })(pedido({ de: 'en', trechos: ['One.', 'Two.'], qualidade: 'alta', contexto: 'Zero.' }), env);
  assert.deepEqual(await r.json(), { traducoes: ['Um.', 'Dois.'], qualidade: 'alta', reservas: [] });
  assert.equal(chamadas.length, 1);
  assert.equal(chamadas[0].modelo, '@cf/openai/gpt-oss-120b');
  assert.equal(chamadas[0].dados.reasoning_effort, 'low');
  assert.match(chamadas[0].dados.messages[1].content, /Zero\./);
});

test('Worker /traduzir alta: o que o modelo grande não devolve vai pelo simples e é avisado', async () => {
  const chamadas = [];
  const env = { ALLOWED_ORIGINS: ORIGEM, AI: { run: async (modelo, dados) => {
    chamadas.push(modelo);
    if (/m2m100/.test(modelo)) return { translated_text: 'simples' };
    return { response: /One\./.test(dados.messages[1].content.split('TRECHOS:').pop()) ? '<<<1>>>\nUm.' : 'não sei' };
  } } };
  const r = await criarManipulador({ base: [], apps: APPS })(pedido({ de: 'en', trechos: ['One.', 'Two.'], qualidade: 'alta' }), env);
  assert.deepEqual(await r.json(), { traducoes: ['Um.', 'simples'], qualidade: 'alta', reservas: [1] });
});

test('Worker /traduzir alta: modelos de conversa fora do ar não impedem a tradução', async () => {
  const env = { ALLOWED_ORIGINS: ORIGEM, AI: { run: async modelo => { if (/m2m100/.test(modelo)) return { translated_text: 'simples' }; throw new Error('capacity'); } } };
  const r = await criarManipulador({ base: [], apps: APPS })(pedido({ de: 'en', trechos: ['word '.repeat(280).trim()], qualidade: 'alta' }), env);
  const j = await r.json();
  assert.deepEqual(j.reservas, [0]);
  assert.match(j.traducoes[0], /^simples( simples)+$/);
});

test('Worker /traduzir alta: limites e documento no contexto', async () => {
  const chamadas = [], m = criarManipulador({ base: [], apps: APPS });
  for (const [corpo, status] of [
    [{ de: 'en', qualidade: 'alta', trechos: ['a'.repeat(1501)] }, 400],
    [{ de: 'en', qualidade: 'alta', trechos: Array(13).fill('a') }, 400],
    [{ de: 'en', qualidade: 'alta', trechos: Array(5).fill('a'.repeat(1400)) }, 400],
    [{ de: 'en', qualidade: 'alta', trechos: ['ok'], contexto: 'CPF 123.456.789-01' }, 422]
  ]) assert.equal((await m(pedido(corpo), ambiente(chamadas))).status, status);
  assert.equal(chamadas.length, 0);
});

test('Worker /traduzir: pergunta do português para a língua do texto', async () => {
  const chamadas = [];
  const env = { ALLOWED_ORIGINS: ORIGEM, AI: { run: async (modelo, dados) => { chamadas.push({ modelo, dados }); return /m2m100/.test(modelo) ? { translated_text: 'attachment' } : { response: '<<<1>>> attachment' }; } } };
  const m = criarManipulador({ base: [], apps: APPS });
  assert.deepEqual((await (await m(pedido({ de: 'pt', para: 'en', trechos: ['apego'], qualidade: 'alta' }), env)).json()).traducoes, ['attachment']);
  assert.match(chamadas[0].dados.messages[0].content, /do português do Brasil para o inglês/);
  await m(pedido({ de: 'pt', para: 'en', trechos: ['apego'] }), env);
  assert.deepEqual(chamadas[1].dados, { text: 'apego', source_lang: 'pt', target_lang: 'en' });
  for (const corpo of [{ de: 'pt', trechos: ['a'] }, { de: 'pt', para: 'xx', trechos: ['a'] }]) assert.equal((await m(pedido(corpo), env)).status, 400);
});

test('tradução: número que some é percebido; separador e ordinal não contam', () => {
  assert.deepEqual(N.numerosSumidos('The 19th century: 1,250 people, p < .05, 45%.', 'Século XIX: 1.250 pessoas, p < 0,05, 45%.'), []);
  assert.deepEqual(N.numerosSumidos('Sample of 240 participants (2019).', 'Amostra de 204 participantes (2019).'), ['240']);
});

test('Worker /traduzir alta: número trocado ganha nova tentativa', async () => {
  let n = 0;
  const env = { ALLOWED_ORIGINS: ORIGEM, AI: { run: async () => ({ response: ++n === 1 ? '<<<1>>> Foram 204 pessoas.' : '<<<1>>> Foram 240 pessoas.' }) } };
  const r = await criarManipulador({ base: [], apps: APPS })(pedido({ de: 'en', trechos: ['There were 240 people.'], qualidade: 'alta' }), env);
  assert.deepEqual((await r.json()).traducoes, ['Foram 240 pessoas.']);
  assert.equal(n, 2);
});

test('Worker /traduzir alta: resposta cortada no teto não vale como completa', async () => {
  const env = { ALLOWED_ORIGINS: ORIGEM, AI: { run: async modelo => /m2m100/.test(modelo) ? { translated_text: 'inteiro' } : { choices: [{ message: { content: '<<<1>>> Um.\n<<<2>>> Do' }, finish_reason: 'length' }] } } };
  const r = await criarManipulador({ base: [], apps: APPS })(pedido({ de: 'en', trechos: ['One.', 'Two.'], qualidade: 'alta' }), env);
  const j = await r.json();
  assert.equal(j.traducoes[1], 'inteiro');
  assert.ok(j.reservas.includes(1));
});

test('tradução: não corta a frase em abreviação nem em inicial de nome', () => {
  const t = 'As shown by J. Bowlby in vol. 2, p. 45 of the book. Dr. Smith agreed.';
  assert.deepEqual(N.pedacos(t, 60), ['As shown by J. Bowlby in vol. 2, p. 45 of the book.', 'Dr. Smith agreed.']);
});

test('tradução: a frase cortada na virada da página vai inteira para onde começa', () => {
  const p = t => ({ t, titulo: false });
  const um = [p('First page. The caregiver is the person who')];
  const dois = [p('gives daily support. Another sentence starts here and ends.')];
  assert.equal(N.emendarPaginas([], um, dois)[0].t, 'First page. The caregiver is the person who gives daily support.');
  assert.equal(N.emendarPaginas(um, dois, [])[0].t, 'Another sentence starts here and ends.');
  assert.equal(N.emendarPaginas([], [p('The attach-')], [p('ment grows. Yes.')])[0].t, 'The attachment grows.');
  assert.equal(N.emendarPaginas([p('Ended.')], dois, [])[0].t, dois[0].t);
  assert.equal(dois[0].t, 'gives daily support. Another sentence starts here and ends.');
});

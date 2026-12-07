import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const sandbox = { window: {}, Date, Math, JSON, Object, String, Number, Array, isFinite, RegExp };
vm.runInNewContext(readFileSync(new URL('../console/videos.js', import.meta.url), 'utf8'), sandbox);
const V = sandbox.window.PaulusVideo;

test('tempo formata minutos e horas', () => {
  assert.equal(V.tempo(0), '0:00'); assert.equal(V.tempo(65), '1:05'); assert.equal(V.tempo(3725), '1:02:05');
  assert.equal(V.tempo(NaN), '0:00'); assert.equal(V.tempo(-3), '0:00');
});

test('ehVideo reconhece pelo tipo ou pela extensão', () => {
  assert.ok(V.ehVideo({ name: 'a.mkv', type: '' })); assert.ok(V.ehVideo({ name: 'x', type: 'video/mp4' }));
  assert.ok(V.ehVideo({ name: 'FILME.AVI', type: '' })); assert.ok(!V.ehVideo({ name: 'foto.jpg', type: 'image/jpeg' })); assert.ok(!V.ehVideo(null));
});

test('chave junta nome e tamanho', () => { assert.equal(V.chave({ name: 'a.mp4', size: 10 }), 'a.mp4|10'); });

test('SRT vira WebVTT (vírgula do tempo vira ponto)', () => {
  const v = V.srt2vtt('1\r\n00:00:01,500 --> 00:00:03,000\r\nOlá\r\n');
  assert.ok(v.startsWith('WEBVTT')); assert.match(v, /00:00:01\.500 --> 00:00:03\.000/); assert.ok(!v.includes('\r'));
});

test('ASS vira WebVTT sem marcações', () => {
  const ass = '[Events]\nDialogue: 0,0:00:01.50,0:00:03.00,Default,,0,0,0,,{\\i1}Oi{\\i0}\\Ncomo vai';
  const v = V.ass2vtt(ass);
  assert.match(v, /00:00:01\.500 --> 00:00:03\.000/); assert.match(v, /Oi\ncomo vai/); assert.ok(!v.includes('{'));
});

test('legendaParaVtt escolhe o conversor certo e mantém VTT pronto', () => {
  assert.equal(V.legendaParaVtt('a.vtt', 'WEBVTT\n\nx'), 'WEBVTT\n\nx');
  assert.ok(V.legendaParaVtt('a.srt', '1\n00:00:01,000 --> 00:00:02,000\nx').startsWith('WEBVTT'));
});

test('integração: botão, script, CSP de mídia, cache offline, build e comando por nome', () => {
  const html = readFileSync(new URL('../console/index.html', import.meta.url), 'utf8');
  assert.match(html, /<button id="vd"/); assert.match(html, /<script src="videos\.js"><\/script>/); assert.match(html, /media-src 'self' blob:/);
  assert.match(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), /'videos\.js'/);
  const build = readFileSync(new URL('../scripts/build.mjs', import.meta.url), 'utf8');
  assert.equal((build.match(/'videos\.js'/g) || []).length, 2);
  const con = readFileSync(new URL('../console/console.js', import.meta.url), 'utf8');
  assert.match(con, /id: 'painel-videos'/); assert.match(con, /vd: 'Vídeos'/);
});

test('sem innerHTML no módulo', () => {
  assert.ok(!/innerHTML/.test(readFileSync(new URL('../console/videos.js', import.meta.url), 'utf8')));
});

test('SRT: só as linhas de tempo trocam vírgula por ponto, tags de posição saem', () => {
  const o = V.srt2vtt('1\n00:00:01,500 --> 00:00:03,000\n{\\an8}Passou às 10:20:30,5 em ponto\n');
  assert.match(o, /00:00:01\.500 --> 00:00:03\.000/); assert.match(o, /10:20:30,5/); assert.ok(!o.includes('{'));
});

test('ASS: escapa < e & e ignora falas vazias', () => {
  const o = V.ass2vtt('Dialogue: 0,0:00:01.00,0:00:02.00,D,,0,0,0,,a < b & c\nDialogue: 0,0:00:03.00,0:00:04.00,D,,0,0,0,,{\\i1}');
  assert.match(o, /a &lt; b &amp; c/); assert.ok(!o.includes('00:00:03'));
});

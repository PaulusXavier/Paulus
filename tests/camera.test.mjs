import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const codigo = readFileSync(new URL('../console/camera.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../console/index.html', import.meta.url), 'utf8');

test('o console tem o botão da câmera e carrega camera.js; sw e build levam o arquivo', () => {
  assert.match(html, /<button id="cam"[^>]*aria-label="Câmera"/);
  assert.match(html, /<script src="camera\.js"><\/script>/);
  assert.match(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), /'camera\.js'/);
  assert.match(readFileSync(new URL('../scripts/build.mjs', import.meta.url), 'utf8'), /'camera\.js'/);
  assert.doesNotThrow(() => new vm.Script(codigo));
});

test('a foto nunca é enviada sozinha e o vídeo não vai a rede: camera.js não usa fetch, XHR nem grava', () => {
  assert.doesNotMatch(codigo, /\bfetch\s*\(|XMLHttpRequest|sendBeacon|MediaRecorder|localStorage|indexedDB/);
  assert.match(codigo, /audio: false/);                       // só vídeo, nunca microfone
  assert.match(codigo, /getTracks\(\)\.forEach\(function \(t\) \{ t\.stop\(\); \}\)/);   // o fluxo é parado ao fechar
});

// DOM mínimo: confere o caminho sem getUserMedia (seletor nativo com capture) e o aviso com o Paulus ocupado.
function ambiente({ mediaDevices, ocupado = false }) {
  const avisos = [], cliques = [], corpo = [];
  const botao = { _ouv: {}, addEventListener(t, f) { this._ouv[t] = f; } };
  const criar = (tag) => ({ tag, style: {}, attrs: {}, children: [], setAttribute(k, v) { this.attrs[k] = v; }, addEventListener() {}, appendChild(c) { this.children.push(c); }, click() { cliques.push(this); }, focus() {} });
  const document = { getElementById: (id) => (id === 'cam' ? botao : null), createElement: criar, body: { appendChild: (e) => corpo.push(e) }, addEventListener() {}, removeEventListener() {}, activeElement: null };
  const w = { PaulusConsole: { ocupado: () => ocupado, aviso: (t) => avisos.push(t), adicionar() {}, enviar() {} } };
  vm.runInNewContext(codigo, { window: w, document, navigator: { mediaDevices }, File: class {} });
  return { botao, avisos, cliques, corpo, w };
}

test('sem getUserMedia, abre o seletor nativo de imagem com capture="environment"', () => {
  const a = ambiente({ mediaDevices: undefined });
  a.botao._ouv.click();
  assert.equal(a.cliques.length, 1);
  assert.equal(a.cliques[0].accept, 'image/*');
  assert.equal(a.cliques[0].attrs.capture, 'environment');
});

test('com o Paulus respondendo, a câmera não abre e explica', () => {
  const a = ambiente({ mediaDevices: { getUserMedia: () => { throw new Error('não devia abrir'); } }, ocupado: true });
  a.botao._ouv.click();
  assert.equal(a.corpo.length, 0);
  assert.match(a.avisos[0], /terminar a resposta/);
});

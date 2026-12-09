// Tarja pelo teclado (README, pendências): a função pura que a tela chama a cada tecla, e a ligação da tela.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tarjaPorTecla, TARJA_TECLADO_INICIAL } from '../shared/pdf-central-local.mjs';

const perto = (a, b) => Math.abs(a - b) < 1e-9;

test('seta sem retângulo cria o retângulo inicial no meio da página', () => {
  const r = tarjaPorTecla(null, 'ArrowRight');
  assert.equal(r.acao, 'criar');
  assert.deepEqual(r.cx, TARJA_TECLADO_INICIAL);
});

test('setas movem 1% (Ctrl ou ⌘ 5%) e Shift+setas mudam largura e altura', () => {
  const c0 = { x: 0.2, y: 0.2, w: 0.3, h: 0.04 };
  let r = tarjaPorTecla(c0, 'ArrowRight'); assert.ok(perto(r.cx.x, 0.21) && r.cx.w === 0.3 && r.acao === 'mover');
  r = tarjaPorTecla(c0, 'ArrowUp', { ctrl: true }); assert.ok(perto(r.cx.y, 0.15));
  r = tarjaPorTecla(c0, 'ArrowDown', { meta: true }); assert.ok(perto(r.cx.y, 0.25));
  r = tarjaPorTecla(c0, 'ArrowRight', { shift: true }); assert.ok(perto(r.cx.w, 0.31) && r.cx.x === 0.2);
  r = tarjaPorTecla(c0, 'ArrowDown', { shift: true }); assert.ok(perto(r.cx.h, 0.05));
  r = tarjaPorTecla(c0, 'ArrowLeft', { shift: true, ctrl: true }); assert.ok(perto(r.cx.w, 0.25));
});

test('o retângulo nunca sai da página nem some', () => {
  let r = tarjaPorTecla({ x: 0, y: 0, w: 0.3, h: 0.04 }, 'ArrowLeft'); assert.equal(r.cx.x, 0);
  r = tarjaPorTecla({ x: 0.7, y: 0.96, w: 0.3, h: 0.04 }, 'ArrowRight'); assert.ok(perto(r.cx.x + r.cx.w, 1));
  r = tarjaPorTecla({ x: 0.7, y: 0.96, w: 0.3, h: 0.04 }, 'ArrowDown'); assert.ok(r.cx.y + r.cx.h <= 1 + 1e-9);
  r = tarjaPorTecla({ x: 0.5, y: 0.5, w: 0.01, h: 0.005 }, 'ArrowLeft', { shift: true, ctrl: true }); assert.ok(r.cx.w >= 0.01 && r.cx.h >= 0.005);
  r = tarjaPorTecla({ x: 0.9, y: 0.5, w: 0.1, h: 0.04 }, 'ArrowRight', { shift: true, ctrl: true }); assert.ok(r.cx.x + r.cx.w <= 1 + 1e-9);
});

test('Enter confirma (ou cria), Esc cancela, Delete desfaz a última área quando não há retângulo', () => {
  const c = { x: 0.1, y: 0.1, w: 0.2, h: 0.03 };
  assert.equal(tarjaPorTecla(c, 'Enter').acao, 'confirmar');
  assert.equal(tarjaPorTecla(c, ' ').acao, 'confirmar');
  assert.equal(tarjaPorTecla(null, 'Enter').acao, 'criar');
  assert.deepEqual(tarjaPorTecla(c, 'Escape'), { cx: null, acao: 'cancelar' });
  assert.equal(tarjaPorTecla(null, 'Escape'), null);
  assert.equal(tarjaPorTecla(c, 'Delete').acao, 'cancelar');
  assert.equal(tarjaPorTecla(null, 'Backspace').acao, 'desfazer');
});

test('tecla que não é da tarja passa (Tab não pode ser bloqueado)', () => {
  assert.equal(tarjaPorTecla(null, 'Tab'), null);
  assert.equal(tarjaPorTecla({ x: 0, y: 0, w: 0.1, h: 0.1 }, 'a'), null);
});

test('a tela liga o teclado à função e a camada recebe foco', () => {
  const t = readFileSync(new URL('../console/ferramentas.js', import.meta.url), 'utf8');
  const c = readFileSync(new URL('../client/paulus.mjs', import.meta.url), 'utf8');
  assert.match(t, /camada\.addEventListener\('keydown'/);
  assert.match(t, /tabindex: '0'/);
  assert.match(c, /tarjaTecla: tarjaPorTecla/);
});

test('a área confirmada pelo teclado entra no mesmo formato da desenhada (fração da página)', () => {
  const r = tarjaPorTecla({ x: 0.1, y: 0.2, w: 0.3, h: 0.05 }, 'Enter');
  const a = { pagina: 1, x: r.cx.x, y: r.cx.y, w: r.cx.w, h: r.cx.h };
  assert.deepEqual(Object.keys(a), ['pagina', 'x', 'y', 'w', 'h']);
  assert.ok(a.w >= 0.01 && a.h >= 0.005);
});

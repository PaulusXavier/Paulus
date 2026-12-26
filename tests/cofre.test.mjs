import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

test('cofre: cifra, abre e recusa senha errada', async () => {
  const g = new Map(), ctx = { window: {}, localStorage: { getItem: (k) => g.get(k) ?? null, setItem: (k, v) => g.set(k, v) }, crypto, TextEncoder, TextDecoder, btoa, atob };
  vm.runInNewContext(readFileSync(new URL('../console/cofre.js', import.meta.url), 'utf8'), ctx);
  const C = ctx.window.PaulusCofre;
  await C.destrancar('senha-de-teste-123');
  const x = C.selar('segredo ção');
  assert.ok(!x.includes('segredo'));
  assert.equal(C.abrir(x), 'segredo ção');
  await assert.rejects(C.destrancar('outra-senha-errada'));
});

test('cofre: lembra até o cookie de sessão sumir, sem gravar a senha', async () => {
  const g = new Map(), pote = { v: '' }, codigo = readFileSync(new URL('../console/cofre.js', import.meta.url), 'utf8');
  const abrirPagina = () => {
    const el = { style: {}, setAttribute() {}, querySelectorAll: () => [], querySelector: () => el, showModal() { ctx.pediu = true; }, close() {}, remove() {} };
    el.firstChild = el;
    const document = { body: { appendChild() {} }, createElement: () => el,
      get cookie() { return pote.v; }, set cookie(s) { pote.v = /Max-Age=0/.test(s) ? '' : s.split(';')[0]; } };
    const ctx = { window: {}, document, pediu: false, setTimeout, localStorage: { getItem: (k) => g.get(k) ?? null, setItem: (k, v) => g.set(k, v), removeItem: (k) => g.delete(k) }, crypto, TextEncoder, TextDecoder, btoa, atob };
    vm.runInNewContext(codigo, ctx);
    return ctx;
  };
  const a = abrirPagina();
  assert.equal(a.pediu, true);
  await a.window.PaulusCofre.destrancar('senha-de-teste-123');
  const x = a.window.PaulusCofre.selar('dado');
  assert.ok(![...g.values(), pote.v].join().includes('senha-de-teste'));

  const b = abrirPagina(); // recarregou
  assert.equal(b.pediu, false);
  assert.equal(b.window.PaulusCofre.abrir(x), 'dado');

  pote.v = ''; // navegador fechado
  const c = abrirPagina();
  assert.equal(c.pediu, true);
  assert.equal(c.window.PaulusCofre.aberto(), false);
  assert.equal(g.has('paulus.cofre.sessao'), false);

  await c.window.PaulusCofre.destrancar('senha-de-teste-123');
  c.window.PaulusCofre.trancar(); // saiu da conta
  assert.equal(abrirPagina().pediu, true);
});

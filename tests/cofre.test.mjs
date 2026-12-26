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

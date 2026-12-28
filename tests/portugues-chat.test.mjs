import test from 'node:test';
import assert from 'node:assert/strict';
import Paulus from '../client/paulus.mjs';

test('chat: dúvida e revisão de frase respondidas no aparelho', async () => {
  const a = await Paulus.perguntar('mas ou mais?');
  assert.equal(a.local, true);
  assert.match(a.texto, /porém/);
  const b = await Paulus.perguntar('corrija: houveram muitas faltas');
  assert.match(b.texto, /houve muitas faltas/);
});

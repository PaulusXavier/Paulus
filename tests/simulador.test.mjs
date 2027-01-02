import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
vm.runInThisContext(fs.readFileSync(new URL('../console/dias-uteis.js', import.meta.url), 'utf8'));
import '../console/simulador.js';
const S = globalThis.PaulusSimulador;
const hoje = '2027-01-04'; // segunda

test('antecipar parcelas mostra antes e depois', () => {
  const lista = [1, 2, 3, 4].map((m) => ({ status: 'pendente', previsto: 1000, vencIso: `2027-0${m}-10` }));
  const txt = S.responder('e se eu antecipar duas parcelas do apartamento?', hoje, () => ({ r: { lista } }));
  assert.match(txt, /R\$ 2\.000,00/);
  assert.match(txt, /próximas.*10\/03\/2027/);
  assert.match(txt, /últimas.*última em 10\/02\/2027/);
});

test('visita para sexta: pergunta o prazo e depois compara', () => {
  assert.match(S.responder('se a visita passar para sexta, o prazo ainda fecha?', hoje), /data do prazo/);
  assert.match(S.responder('12/01', hoje), /Depois:\*\* 08\/01\/2027, fecha, com 2 dias úteis/);
  assert.match(S.responder('se a visita passar de 06/01 para sexta com prazo 11/01 e relatório em 3 dias úteis, fecha?', hoje), /Antes.*fecha[\s\S]*Depois.*não fecha/);
});

test('não rouba comandos comuns', () => {
  for (const t of ['remarque a visita para sexta', 'quanto falta das parcelas?', 'qual o prazo do recurso?']) assert.equal(S.pedido(t, hoje), null, t);
});

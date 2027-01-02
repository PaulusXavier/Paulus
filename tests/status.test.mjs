import test from 'node:test';
import assert from 'node:assert/strict';
import '../console/status.js';
const S = globalThis.PaulusStatus;

test('reconhece o pedido de status e não rouba outras frases', () => {
  for (const t of ['status', 'Paulus, status', '/status', 'status do app', 'autodiagnóstico']) assert.ok(S.pedido(t), t);
  for (const t of ['status do cadastro da Maria', 'qual o status da obra?', 'diagnóstico de autismo']) assert.ok(!S.pedido(t), t);
});

test('monta o relatório e diz quando não sabe', () => {
  const ok = S.montar({ versao: 'v1', online: true, offline: true, agenda: 'sincronizada', normas: { total: 10, pendentes: 3 }, usado: 1048576 });
  assert.match(ok, /3 de 10/);
  assert.match(ok, /1,0 MB/);
  assert.match(S.montar({ online: false, offline: null }), /sem conexão[\s\S]*não sei/);
});

test('selo de certeza: norma conferida, não conferida, dedução e não sei', () => {
  const f = (revisao, tipo) => ({ documento: 'D', revisao, tipo });
  assert.match(S.certeza({ tipo: 'norma', fontes: [f('conferido')] }), /norma conferida/);
  assert.match(S.certeza({ tipo: 'norma', fontes: [f('conferido'), f('pendente')] }), /não conferida/);
  assert.match(S.certeza({ tipo: 'ia', fontes: [f('conferido')] }), /redigido pela IA.*Confirme/);
  assert.match(S.certeza({ tipo: 'norma', fontes: [f('conferido', 'apoio')] }), /não é norma/);
  assert.match(S.certeza({ tipo: 'ia', fontes: [{ documento: 'D', usada: false }] }), /dedução/);
  assert.match(S.certeza({ tipo: 'sem_resposta' }), /^Não sei/);
  assert.equal(S.certeza({ tipo: 'saudacao' }), '');
});

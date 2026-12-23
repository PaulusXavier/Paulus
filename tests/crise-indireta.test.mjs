import test from 'node:test';
import assert from 'node:assert/strict';
import { detectarCrise } from '../shared/crise.mjs';

test('frases indiretas de risco acionam o socorro', () => {
  for (const t of ['queria dormir e não acordar nunca mais', 'todo mundo ficaria melhor sem mim', 'não vejo mais saída pra mim', 'já me despedi de todos', 'não quero estar aqui amanhã']) {
    assert.equal(detectarCrise(t)?.subtipo, 'suicidio', t);
  }
});

test('frases comuns parecidas não acionam', () => {
  for (const t of ['queria dormir e não acordar cedo amanhã', 'a equipe ficaria melhor sem papel', 'não vejo saída para o problema da planilha', 'já me despedi da turma', 'não quero estar na reunião amanhã']) {
    assert.equal(detectarCrise(t), null, t);
  }
});

// Cinemática de membro superior (logs de realidade virtual, SIMPAC-2026-64). Referência: implementação independente em Python do algoritmo original
// do painel (caminho, velocidade média, NVP, tortuosidade em janela de 5, amplitudes, deslocamento da cabeça) sobre as primeiras 300 linhas do BBT_1.csv.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { psiLerTabela } from '../shared/psicometria.mjs';
import { cinRespostaDoPedido, cinSemBase, cinMetricas, cinDetectar, cinTipo } from '../shared/est-cinematica.mjs';

const bbt = psiLerTabela(readFileSync('tests/cinematica-bbt.csv', 'utf8'));
const hb = psiLerTabela(readFileSync('tests/cinematica-handball.csv', 'utf8'));
const perto = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, a + ' ≠ ' + b);

test('detecta unimanual (Hand) e bimanual (RHand + LHand); outra tabela não é cinemática', () => {
  assert.equal(cinDetectar(bbt).modo, 'mono');
  const d = cinDetectar(hb); assert.equal(d.modo, 'bi'); assert.deepEqual(d.maos.map((m) => m.pre), ['LHand', 'RHand']);
  assert.equal(cinDetectar(psiLerTabela(readFileSync('tests/dados-psicometria.csv', 'utf8'))), null);
});

test('métricas do BBT conferem com a implementação independente (300 quadros)', () => {
  const r = cinRespostaDoPedido('cinemática da sessão', bbt);
  assert.equal(r.analise, 'cinematica');
  const t = r.texto;
  assert.match(t, /unimanual/); assert.match(t, /300 de 300/);
  assert.match(t, /Caminho percorrido \(m\) \| 7,160/); assert.match(t, /Velocidade média \(m\/s\) \| 0,430/);
  assert.match(t, /Velocidade máxima suavizada \(m\/s\) \| 1,475/); assert.match(t, /Picos de velocidade \(NVP\) \| 29/);
  assert.match(t, /Tortuosidade local \(≥ 1\) \| 1,23/); assert.match(t, /Amplitude X \/ Y \/ Z \(m\) \| 0,473 \/ 0,326 \/ 0,431/);
  assert.match(t, /Volume funcional, ROM \(m³\) \| 0,06646/);
  assert.match(t, /Deslocamento da cabeça \(m\) \| 0,946/); assert.match(t, /\(%\) \| 13,2/);
  assert.match(t, /Preensão/);
});

test('handball: quadros com a mão perdida (x = y = 0) são descartados e não viram movimento', () => {
  const t = cinRespostaDoPedido('cinemática', hb).texto;
  assert.match(t, /bimanual/); assert.match(t, /descartados: 159/);
  assert.match(t, /165 de 300/); assert.match(t, /276 de 300/); assert.match(t, /Esquerda × direita/);
  assert.match(t, /rastreio válido/);                                                   // aviso de baixa cobertura
});

test('sintético: reta a 1 m/s, tortuosidade 1, e um buraco de rastreio não soma distância', () => {
  const n = 12, pos = [], t = [], ok = [];
  for (let i = 0; i < n; i++) { t.push(i * 0.1); pos.push([i * 0.1, 1, 0]); ok.push(true); }
  let m = cinMetricas(pos, t, ok, null);
  perto(m.caminho, 1.1); perto(m.vMedia, 1); perto(m.tortuosidade, 1); perto(m.volume, 0); assert.equal(m.picos, 0);
  ok[5] = false; pos[5] = null;                                                         // um quadro perdido: sai o passo 4→5 e 5→6
  m = cinMetricas(pos, t, ok, null);
  perto(m.caminho, 0.9); perto(m.vMedia, 1);
  assert.equal(cinMetricas(pos.slice(0, 3), t.slice(0, 3), ok.slice(0, 3), null), null);   // menos de 5 quadros válidos
});

test('recorte por tempo: "do segundo 10 ao 40" e "de 10 a 40 s"', () => {
  assert.match(cinRespostaDoPedido('cinemática do segundo 5 ao 12', bbt).texto, /Recorte: 5,\d a 12,0 s/);
  assert.match(cinRespostaDoPedido('cinemática de 5 a 12 s', bbt).texto, /Recorte: 5,\d a 12,0 s/);
  assert.match(cinRespostaDoPedido('cinemática do segundo 500 ao 600', bbt).texto, /menos de 5 quadros/);
});

test('só responde quando o pedido é de cinemática; conceito sem base fica para a IA; sem base orienta', () => {
  assert.equal(cinRespostaDoPedido('média da coluna Time', bbt), null);
  assert.equal(cinRespostaDoPedido('o que é cinemática', null), null);
  assert.match(cinRespostaDoPedido('tortuosidade da trajetória das mãos', hb).texto, /Cinemática do membro superior/);
  assert.match(cinSemBase('cinemática dos meus registros do quest'), /Anexe o \*\*CSV\*\*/);
  assert.equal(cinSemBase('o que é cinemática'), null);
  assert.ok(cinTipo('box and block') && cinTipo('picos de velocidade') && !cinTipo('correlação entre q1 e q2'));
});

test('tabela sem as colunas do log: explica o que falta', () => {
  const tb = psiLerTabela(readFileSync('tests/dados-psicometria.csv', 'utf8'));
  assert.match(cinRespostaDoPedido('cinemática das minhas mãos', tb).texto, /não tem essas colunas/);
});

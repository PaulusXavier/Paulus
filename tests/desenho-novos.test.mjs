import test from 'node:test';
import assert from 'node:assert/strict';
import { desenhoSVG, desenhoDeBloco, DESENHO_TIPOS } from '../shared/desenho.mjs';

const PERMITIDAS = /^(svg|g|defs|title|desc|path|rect|circle|ellipse|line|polyline|polygon|text|tspan|lineargradient|radialgradient|stop|marker)$/i;
function soTagsSimples(svg) { for (const m of svg.matchAll(/<\/?([a-zA-Z]+)/g)) assert.match(m[1], PERMITIDAS, 'tag fora da lista: ' + m[1]); assert.doesNotMatch(svg, /javascript:|<script|url\(http/i); }

const geno = { tipo: 'genograma', titulo: 'Família', pessoas: [
  { id: 'a', nome: 'Avô', sexo: 'm', idade: 70, falecido: true }, { id: 'b', nome: 'Avó', sexo: 'f', idade: 68 },
  { id: 'c', nome: 'Pai', sexo: 'm', idade: 40 }, { id: 'd', nome: 'Mãe', sexo: 'f', idade: 38, indice: true },
  { id: 'e', nome: 'Filha', sexo: 'f', idade: 9, pais: ['c', 'd'] }],
  unioes: [{ par: ['a', 'b'], tipo: 'casamento', filhos: ['c'] }, { par: ['c', 'd'], tipo: 'separado' }], moram: ['d', 'e'] };

test('tipos novos constam em DESENHO_TIPOS', () => { for (const t of ['genograma', 'sequencia', 'cronograma', 'raias']) assert.ok(DESENHO_TIPOS.includes(t), t); });
test('genograma: símbolos, gerações e tags simples', () => {
  const d = desenhoSVG(geno); assert.ok(d); assert.equal(d.tipo, 'genograma'); soTagsSimples(d.svg);
  assert.match(d.descricao, /3 gerações/); assert.match(d.svg, /Falecido/); assert.match(d.svg, /Moram juntos/);
});
test('genograma: ciclo de gerações e dados insuficientes devolvem null', () => {
  assert.equal(desenhoSVG({ tipo: 'genograma', pessoas: ['A'] }), null);
  assert.equal(desenhoSVG({ tipo: 'genograma', pessoas: [{ id: 'a', nome: 'A' }, { id: 'b', nome: 'B' }], unioes: [{ par: ['a'], filhos: ['b'] }, { par: ['b'], filhos: ['a'] }] }), null);
});
test('genograma: não inventa união nem sexo', () => {
  const d = desenhoSVG({ tipo: 'genograma', pessoas: [{ id: 'a', nome: 'X' }, { id: 'b', nome: 'Y' }] }); assert.ok(d);
  assert.doesNotMatch(d.svg, /Casamento|União estável/); assert.match(d.svg, /Outro/);
});
test('sequência: ordem e retorno tracejado', () => {
  const d = desenhoSVG({ tipo: 'sequencia', atores: ['A', 'B'], mensagens: [{ de: 'A', para: 'B', texto: 'oi' }, { de: 'B', para: 'A', texto: 'ok', tipo: 'retorno' }] });
  assert.ok(d); soTagsSimples(d.svg); assert.match(d.svg, /stroke-dasharray="7 5"/); assert.match(d.svg, /1\. oi/);
});
test('cronograma: datas inválidas ou mistas são rejeitadas', () => {
  assert.equal(desenhoSVG({ tipo: 'gantt', tarefas: [{ titulo: 'a', inicio: '2026-13', fim: '2026-14' }, { titulo: 'b', inicio: '2026-01', fim: '2026-02' }] }), null);
  assert.equal(desenhoSVG({ tipo: 'cronograma', tarefas: [{ titulo: 'a', inicio: 1, fim: 2 }, { titulo: 'b', inicio: '2026-01', fim: '2026-02' }] }), null);
});
test('cronograma: com datas e com números', () => {
  const a = desenhoSVG({ tipo: 'cronograma', tarefas: [{ titulo: 'A', inicio: '2026-02', fim: '2026-03', progresso: 40 }, { titulo: 'B', inicio: '2026-04', fim: '2026-06' }], marcos: [{ titulo: 'M', data: '2026-05-10' }] });
  assert.ok(a); soTagsSimples(a.svg); assert.match(a.svg, /40%/);
  const b = desenhoSVG({ tipo: 'cronograma', unidade: 'semana', tarefas: [{ titulo: 'A', inicio: 1, fim: 2 }, { titulo: 'B', inicio: 3, fim: 4 }] }); assert.ok(b);
});
test('raias: etapas nas raias dos responsáveis, ciclo não trava', () => {
  const d = desenhoBloco({ tipo: 'raias', raias: ['X', 'Y'], etapas: [{ id: 'a', texto: 'um', raia: 'X' }, { id: 'b', texto: 'dois', raia: 'Y' }], ligacoes: [['a', 'b'], ['b', 'a', 'volta']] });
  assert.ok(d); soTagsSimples(d.svg);
});
function desenhoBloco(o) { return desenhoDeBloco(JSON.stringify(o)); }
test('bloco JSON com vírgula sobrando ainda desenha', () => { assert.ok(desenhoDeBloco('{"tipo":"sequencia","atores":["A","B"],"mensagens":[["A","B","x"],]}')); });

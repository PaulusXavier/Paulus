// Autoavaliação e autoconserto (console/saude.js, v0.121.0).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import Paulus from '../client/paulus.mjs';

const ler = (c) => readFileSync(new URL('../' + c, import.meta.url), 'utf8');
const sandbox = { window: {}, setTimeout, clearTimeout };
vm.runInNewContext(ler('console/saude.js'), sandbox);
const S = sandbox.window.PaulusSaude._teste;
const J = (x) => JSON.parse(JSON.stringify(x));
const info = { build: 'abc', arquivos: { 'a.js': { sha256: '1' }, 'b.js': { sha256: '2' }, 'peso.json': { sha256: '3' } } };
const loja = (ini, cheia) => { const m = new Map(Object.entries(ini)); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { if (cheia) throw new Error('cheio'); m.set(k, v); }, removeItem: (k) => m.delete(k) }; };

test('saúde: corrompido e faltando só valem no cache da mesma publicação', () => {
  const r = S.compararArquivos(info, 'paulus-console-abc', { 'a.js': '1', 'b.js': 'x' }, ['a.js', 'b.js']);
  assert.deepEqual(J([r.conferidos, r.corrompidos, r.faltando]), [2, ['b.js'], []]);   // peso.json não é essencial: baixa quando usar
  assert.deepEqual(J(S.compararArquivos(info, 'paulus-console-abc', { 'a.js': '1' }, ['a.js', 'b.js']).faltando), ['b.js']);
  const velho = S.compararArquivos(info, 'paulus-console-antigo', { 'a.js': 'x' }, ['a.js']);
  assert.equal(velho.desatualizado, true); assert.equal(velho.corrompidos.length, 0);
});
test('saúde: só JSON quebrado das chaves conhecidas conta como ilegível', () => {
  const l = loja({ 'paulus_apto_v1': '{"a":1', 'paulus_despesas_v1': '{"ok":true}', 'paulus-ntc-assuntos': '[ ] leite', 'paulus.voz.dic': 'texto' });
  assert.deepEqual(J(S.dadosIlegiveis(l.getItem)), ['paulus_apto_v1']);
});
test('saúde: quarentena copia antes de apagar e, sem espaço, não toca no original', () => {
  const l = loja({ 'paulus_apto_v1': '{quebrado' });
  assert.deepEqual(J(S.quarentena(l, ['paulus_apto_v1'], 7)), ['paulus_apto_v1']);
  assert.equal(l.m.get(S.PREFIXO_Q + 'paulus_apto_v1:7'), '{quebrado'); assert.equal(l.m.has('paulus_apto_v1'), false);
  const c = loja({ 'paulus_apto_v1': '{quebrado' }, true);
  assert.equal(S.quarentena(c, ['paulus_apto_v1'], 7).length, 0); assert.equal(c.m.get('paulus_apto_v1'), '{quebrado');
});
test('saúde: as provas passam no Paulus de verdade', async () => {
  Paulus.init({ app: 'paulus', conhecimento: JSON.parse(ler('knowledge/conhecimento.json')) });
  const r = await S.rodarProvas(S.provas(Paulus), 60000);
  assert.deepEqual(J(r.filter((p) => !p.ok).map((p) => p.nome + ' ' + p.erro)), []);
  assert.ok(r.length >= 12);
});
test('saúde: prova que quebra ou demora vira falha, sem derrubar as outras', async () => {
  const r = await S.rodarProvas([{ nome: 'x', rodar: () => { throw new Error('boom'); } }, { nome: 'y', rodar: () => new Promise(() => {}) }, { nome: 'z', rodar: () => true }], 30);
  assert.deepEqual(J(r.map((p) => p.ok)), [false, false, true]); assert.equal(r[0].erro, 'boom');
});
test('saúde: cada achado tem o conserto certo e o pedido ao Claude só leva o que é de código', () => {
  const a = S.avaliarMedidas({ arquivos: { corrompidos: ['b.js'], faltando: [], desatualizado: false }, dados: ['paulus_apto_v1'], provas: [{ ok: false, nome: 'Conta', onde: 'shared/m.mjs' }], pecas: [], espaco: 0.1 });
  assert.deepEqual(J(a.map((x) => [x.id, x.conserto])), [['corrompidos', 'auto'], ['prova', 'codigo'], ['dados', 'confirmar']]);
  const p = S.pedidoAoClaude({ versao: '1', achados: a }, []);
  assert.ok(p.includes('shared/m.mjs') && p.includes('npm test') && !p.includes('paulus_apto_v1'));
  assert.equal(S.pedidoAoClaude({ achados: [] }, []), '');
});
test('saúde: toda peça vigiada existe e o módulo está ligado ao app', () => {
  for (const [global, arquivo] of S.PECAS) if (arquivo !== 'paulus.v1.js') assert.ok(ler('console/' + arquivo).includes('window.' + global), global + ' em ' + arquivo);
  const html = ler('console/index.html');
  assert.ok(html.includes('<script src="saude.js">') && ler('sw.js').includes("'saude.js'") && ler('scripts/build.mjs').includes("'saude.js'"));
  assert.ok(ler('console/estado.js').includes('PaulusSaude.montar') && ler('console/console.js').includes("id: 'autoavaliacao'"));
});
test('saúde: cópias guardam só o que dá para ler, sem repetir, e no máximo três', () => {
  let l = [];
  l = S.juntarCopia(l, '{"a":1}', 1); l = S.juntarCopia(l, '{"a":1}', 2); l = S.juntarCopia(l, '{quebrado', 3); l = S.juntarCopia(l, '', 4);
  assert.deepEqual(J(l), [{ t: 1, v: '{"a":1}' }]);
  for (let i = 2; i < 9; i++) l = S.juntarCopia(l, '{"a":' + i + '}', i);
  assert.equal(l.length, S.MAX_COPIAS); assert.equal(l[l.length - 1].v, '{"a":8}');
  for (const k of Object.keys(S.COPIAR)) assert.ok(S.CHAVES_JSON.includes(k), k);
});
test('saúde: histórico diz desde quando o problema aparece sem interrupção', () => {
  const h = [{ t: 1, falhas: ['dados'] }, { t: 2, falhas: [] }, { t: 3, falhas: ['dados'] }, { t: 4, falhas: ['dados'] }];
  assert.equal(S.desde(h, 'dados'), 3); assert.equal(S.desde(h, 'sw'), 0);
  assert.equal(S.lerHistorico('lixo').length, 0);
  const e = S.entradaHistorico({ agora: 9, provas: [{ ok: true }, { ok: false }], achados: [{ id: 'prova', texto: 'Falhou: X.' }, { id: 'sw' }] });
  assert.deepEqual(J([e.ok, e.total, e.falhas]), [1, 2, ['Falhou: X.', 'sw']]);
});

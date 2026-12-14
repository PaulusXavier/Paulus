import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const js = ler('console/cota-local.js'), con = ler('console/console.js'), html = ler('console/index.html'), sw = ler('sw.js'), build = ler('scripts/build.mjs');

function carregar() {
  const mem = {};
  const win = { localStorage: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } } };
  vm.runInContext(js, vm.createContext({ window: win, console, Date, JSON, Object, Math, Number, String, isFinite }));
  return { L: win.PaulusCotaLocal, mem };
}
const T0 = Date.parse('2026-12-14T15:00:00Z'), DIA = 86400000;

test('cota local: só resposta da IA gasta cota; o resto sai no aparelho; erro e "pensando" não contam', () => {
  const { L } = carregar(), c = L._teste.classificar;
  assert.equal(c({ tipo: 'ia', geradoPorIA: true }), 'ia');
  assert.equal(c({ tipo: 'ia', geradoPorIA: true, deMemoria: true }), 'local', 'resposta guardada não chama a IA de novo');
  for (const t of ['norma', 'calculo', 'grafico', 'pdf', 'rota', 'tabela', 'busca', 'acao']) assert.equal(c({ tipo: t }), 'local', t);
  for (const t of ['pens', 'erro', 'sem_resposta', 'crise']) assert.equal(c({ tipo: t }), null, t);
  assert.equal(c(null), null);
});

test('cota local: conta por dia UTC, guarda só 14 dias e resume hoje e 7 dias (sem guardar texto)', () => {
  const { L, mem } = carregar();
  L.registrar({ tipo: 'ia', geradoPorIA: true }, T0); L.registrar({ tipo: 'calculo' }, T0); L.registrar({ tipo: 'norma' }, T0); L.registrar({ tipo: 'erro' }, T0);
  L.registrar({ tipo: 'ia', geradoPorIA: true, texto: 'conversa privada' }, T0 - 2 * DIA);
  const r = L.resumoAgora(T0);
  assert.deepEqual({ ...r.hoje }, { ia: 1, local: 2, total: 3, pctLocal: 67 });
  assert.equal(r.dias.length, 7); assert.equal(r.dias[6].dia, '2026-12-14'); assert.equal(r.dias[4].ia, 1);
  assert.equal(r.ia7, 2); assert.equal(r.local7, 2);
  assert.doesNotMatch(mem[L._teste.CHAVE], /conversa privada/, 'só números');
  // dia velho some e lixo do armazenamento é limpo
  const velho = L._teste.limpar({ dias: { '2026-11-01': { ia: 9, local: 9 }, '2026-12-14': { ia: '3', local: -5 }, 'lixo': { ia: 1 } }, avisos: { '2026-12-14': 9 } }, T0);
  assert.deepEqual(Object.keys(velho.dias), ['2026-12-14']); assert.deepEqual({ ...velho.dias['2026-12-14'] }, { ia: 3, local: 0 }); assert.equal(velho.avisos['2026-12-14'], 3);
  assert.equal(L.resumoAgora(T0 + 30 * DIA).hoje.total, 0);
});

test('cota local: o aviso sai uma vez por nível e por dia, e sobe quando piora', () => {
  const { L } = carregar();
  const d = (p, esg) => ({ leitura: true, percentual: p, esgotada: !!esg });
  assert.equal(L.nivel(null), 0); assert.equal(L.nivel({ leitura: false }), 0); assert.equal(L.nivel(d(69.9)), 0); assert.equal(L.nivel(d(70)), 1); assert.equal(L.nivel(d(90)), 2); assert.equal(L.nivel(d(100, true)), 3);
  assert.equal(L.avisarSeDevido(d(50), T0).avisar, false);
  const a = L.avisarSeDevido(d(72), T0); assert.ok(a.avisar); assert.match(a.texto, /70%/);
  assert.equal(L.avisarSeDevido(d(75), T0 + 60000).avisar, false, 'mesmo nível, mesmo dia: não repete');
  assert.ok(L.avisarSeDevido(d(91), T0 + 120000).avisar, 'subiu para 90%');
  assert.match(L.avisarSeDevido(d(100, true), T0 + 180000).texto, /acabou/);
  assert.ok(L.avisarSeDevido(d(72), T0 + DIA).avisar, 'no dia seguinte avisa de novo');
});

test('cota local: dicas e resumo para copiar dizem só o que os números sustentam', () => {
  const { L } = carregar();
  const dados = { leitura: true, franquia: 10000, usados: 8000, restam: 2000, percentual: 80, esgotada: false, chamadas: 40, esgotaEm: '2026-12-14T22:00:00Z', renova: '2026-12-15T00:00:00Z', projecaoDoDia: 12000,
    modelos: [{ modelo: 'llama-70b', neurons: 7600 }, { modelo: 'llama-8b', neurons: 400 }] };
  const res = { hoje: { ia: 8, local: 2, total: 10, pctLocal: 20 }, ia7: 20, local7: 10 };
  const d = L.dicas(dados, res);
  assert.ok(d.length <= 4); assert.ok(d.some((x) => /aperta/.test(x))); assert.ok(d.some((x) => /llama-70b respondeu por 95%/.test(x))); assert.ok(d.some((x) => /só 20%/.test(x)));
  assert.deepEqual([...L.dicas(null, { hoje: { ia: 0, local: 0, total: 0, pctLocal: null } })], [], 'sem dado não inventa dica');
  assert.match(L.dicas({ leitura: true, esgotada: true, percentual: 100 }, null)[0], /acabou/);
  const t = L.textoResumo(dados, res, (iso) => 'H(' + iso.slice(11, 16) + ')');
  assert.match(t, /Usados hoje: 8\.000 de 10\.000 neurons \(80%\)/); assert.match(t, /Restam 2\.000/); assert.match(t, /H\(22:00\)/); assert.match(t, /8 respostas da IA e 2 no aparelho \(20% sem gastar cota\)/);
  assert.match(L.textoResumo({ leitura: false, franquia: 10000, renova: '2026-12-15T00:00:00Z' }, null), /não está ligada.*10\.000/s);
});

test('cota: o painel está ligado ao contador, aos avisos, às dicas e ao copiar; o arquivo é guardado offline e publicado', () => {
  assert.match(html, /<script src="cota-local\.js"><\/script>/);
  assert.match(sw, /'cota-local\.js', 'ferramentas\.js'/); assert.equal((build.match(/'cota-local\.js', 'ferramentas\.js'/g) || []).length, 2);
  assert.match(con, /PaulusCotaLocal\.registrar\(r\)/); assert.match(con, /x\.cotaContada/, 'conta uma vez por resposta');
  assert.match(con, /avisarSeDevido\(dados\)/); assert.match(con, /tp === 'cota'/);
  assert.match(con, /function blocoLocal/); assert.match(con, /function blocoDicas/); assert.match(con, /textoResumo\(dados/);
  assert.match(con, /Neste aparelho hoje:/, 'a pergunta digitada também mostra a contagem');
  assert.match(html, /#cq\.cq-n2\{/);
  assert.ok(!/fetch\(/.test(js), 'o contador não usa rede');
});

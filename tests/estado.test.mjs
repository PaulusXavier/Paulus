import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const sandbox = { window: { addEventListener() {}, localStorage: { getItem: () => null, setItem() {} } }, Date, Math, JSON, Object, String, Number, Array, isFinite };
vm.runInNewContext(readFileSync(new URL('../console/estado.js', import.meta.url), 'utf8'), sandbox);
const E = sandbox.window.PaulusEstado._teste;
const J = (x) => JSON.parse(JSON.stringify(x));

test('estado: tamanhos e tempos em português', () => {
  assert.equal(E.bytes(512), '512 B'); assert.equal(E.bytes(1536), '1,5 KB'); assert.equal(E.bytes(13 * 1048576), '13 MB'); assert.equal(E.bytes(-1), '--');
  assert.equal(E.ms(420), '420 ms'); assert.equal(E.ms(2500), '2,5 s'); assert.equal(E.ms('x'), '--');
});
test('estado: erro guardado não leva endereço, e-mail nem número longo', () => {
  const m = E.limparMsg('Falhou https://x.com/a?cpf=1 para fulano@mail.com CPF 123.456.789-09 tel (95) 99999-0000');
  assert.ok(!/https?:|@|123\.456|99999/.test(m)); assert.ok(m.length <= 160);
  assert.equal(E.nomeArquivo('https://site.io/pasta/console.js?v=3#x'), 'console.js');
});
test('estado: mesmo erro no mesmo lugar só soma a contagem e a lista tem limite', () => {
  let l = [];
  l = E.juntarErro(l, 'x is not defined', 'console.js:10', 1); l = E.juntarErro(l, 'outro', 'a.js:1', 2); l = E.juntarErro(l, 'x is not defined', 'console.js:10', 3);
  assert.deepEqual(J(l).map((e) => [e.msg, e.n]), [['outro', 1], ['x is not defined', 2]]);
  for (let i = 0; i < 50; i++) l = E.juntarErro(l, 'e' + i, '', i);
  assert.equal(l.length, E.MAX_ERROS);
  assert.deepEqual(J(E.lerErros('lixo')), []); assert.deepEqual(J(E.lerErros('[{"msg":1}]')), []);
});
test('estado: resumo de travamentos e do cache', () => {
  assert.deepEqual(J(E.resumirTravadas([60, 300, 'x', -5])), { n: 2, max: 300, soma: 360 });
  const r = E.resumirCache([{ nome: 'a.json', tam: 100 }, { nome: 'b.json', tam: 900 }, { nome: 'a.json', tam: 50 }], 1);
  assert.equal(r.total, 1050); assert.equal(r.arquivos, 2); assert.deepEqual(J(r.maiores), [{ nome: 'b.json', tam: 900 }]);
});
test('estado: diagnóstico simples, só do que foi medido', () => {
  assert.equal(E.diagnosticar({}).length, 1); assert.equal(E.diagnosticar({})[0].nivel, 'ok');
  const t = E.diagnosticar({ online: false, esperando: true, baseGuardada: false, travadas: { n: 7, max: 900 }, abertura: 9000, armazenamento: { uso: 85, cota: 100 }, memoria: 2, erros: [{}] }).map((x) => x.texto).join(' | ');
  for (const p of ['Sem internet', 'versão nova', 'base de normas', 'travou 7', '9 s', '80%', '2 GB', '1 erro']) assert.ok(t.includes(p), p);
});
test('estado: relatório copiável sem dados pessoais', () => {
  const r = E.relatorio({ agora: 0, versao: '0.102.0', sw: 'ativo', cache: { total: 2097152, arquivos: 2, maiores: [{ nome: 'conhecimento.json', tam: 1048576 }] }, travadas: { n: 1, max: 80 }, sync: 'sincronizada', erros: [{ msg: 'boom', onde: 'a.js:1', t: 0, n: 2 }] });
  for (const p of ['0.102.0', 'conhecimento.json 1 MB', 'sincronizada', 'boom', 'x2']) assert.ok(r.includes(p), p);
});
test('estado: ligado ao app (botão, script primeiro, menu do celular, service worker, build, ação)', () => {
  const ler = (c) => readFileSync(new URL('../' + c, import.meta.url), 'utf8');
  const html = ler('console/index.html'), con = ler('console/console.js'), sw = ler('sw.js'), build = ler('scripts/build.mjs');
  assert.match(html, /<button id="es" class="hb"/);
  assert.ok(html.indexOf('<script src="estado.js">') > 0 && html.indexOf('<script src="estado.js">') < html.indexOf('<script src="paulus.v1.js">'));
  assert.ok(sw.includes("'estado.js'") && build.includes("'estado.js'"));
  assert.ok(con.includes("ids: ['fo', 'ap', 'es']") && con.includes("es: 'Estado do Paulus'") && con.includes("id: 'painel-estado'"));
  assert.ok(ler('console/agenda.js').includes('sync: function ()'));
});

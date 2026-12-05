import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const sandbox = { window: {}, Date, Math, JSON, Object, String, Number, Array, isFinite };
vm.runInNewContext(readFileSync(new URL('../console/clima.js', import.meta.url), 'utf8'), sandbox);
const C = sandbox.window.PaulusClima;
const J = (x) => JSON.parse(JSON.stringify(x));
const resposta = (extra = {}) => ({
  current: { time: '2026-12-04T22:00', temperature_2m: 27.6, apparent_temperature: 31.2, relative_humidity_2m: 78, precipitation: 0.2, weather_code: 63, wind_speed_10m: 9.4, is_day: 0, ...extra },
  daily: { time: ['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07'], weather_code: [63, 3, 0, 95], temperature_2m_max: [33.1, 34, 35.2, 31], temperature_2m_min: [24, 24.5, 25, 23.9], precipitation_probability_max: [70, 20, 5, 80], precipitation_sum: [8, 0, 0, 12] }
});

test('clima: lê a resposta do Open-Meteo e arredonda', () => {
  const d = J(C.ler(resposta()));
  assert.equal(d.agora.temp, 28); assert.equal(d.agora.sens, 31); assert.equal(d.agora.umid, 78); assert.equal(d.agora.vento, 9); assert.equal(d.agora.dia, false);
  assert.equal(d.dias.length, 4); assert.deepEqual([d.dias[0].max, d.dias[0].min, d.dias[0].prob], [33, 24, 70]);
});
test('clima: resposta fora do formato vira null (sem quebrar)', () => {
  for (const x of [null, {}, { current: {}, daily: {} }, { current: { temperature_2m: 'x' }, daily: { time: ['2026-12-04'] } }, { current: { temperature_2m: 20 }, daily: { time: ['lixo'] } }]) assert.equal(C.ler(x), null);
});
test('clima: códigos do tempo em português, com ícone de dia e de noite', () => {
  assert.equal(C.descricao(63, true).texto, 'Chuva');
  assert.equal(C.descricao(0, true).icone, '☀️'); assert.equal(C.descricao(0, false).icone, '🌙');
  assert.equal(C.descricao(999, true).texto, 'Tempo indefinido');
  assert.ok(C.ehChuva(95) && C.ehChuva(61) && !C.ehChuva(3));
});
test('clima: aviso de chuva, calor forte e silêncio quando está tranquilo', () => {
  assert.match(C.aviso(C.ler(resposta())), /chuva hoje \(70%\).*guarda-chuva/);
  const calor = resposta(); calor.daily.precipitation_probability_max[0] = 10; calor.daily.weather_code[0] = 0; calor.daily.temperature_2m_max[0] = 37;
  assert.match(C.aviso(C.ler(calor)), /Calor forte.*37°/);
  const ok = resposta(); ok.daily.precipitation_probability_max[0] = 10; ok.daily.weather_code[0] = 1; ok.daily.temperature_2m_max[0] = 31; ok.current.apparent_temperature = 33;
  assert.equal(C.aviso(C.ler(ok)), '');
  assert.equal(C.aviso(null), '');
});
test('clima: nomes dos dias, data por extenso e resumo', () => {
  assert.equal(C.nomeDia('2026-12-04', 0), 'Hoje'); assert.equal(C.nomeDia('2026-12-05', 1), 'Amanhã'); assert.equal(C.nomeDia('2026-12-06', 2), 'dom 06/12');
  assert.equal(C.dataLonga(new Date(2026, 11, 4)), 'sexta-feira, 4 de dezembro de 2026');
  assert.match(C.resumo(C.ler(resposta()), 'Boa Vista, RR'), /^Boa Vista, RR: 28°, chuva\. Hoje: máx\. 33°, mín\. 24°, chuva 70%\.$/);
});
test('clima: endereço da previsão arredonda a posição (privacidade) e pede só o necessário', () => {
  const u = C.urlPrevisao(2.8235123, -60.6758999);
  assert.ok(u.startsWith('https://api.open-meteo.com/v1/forecast?latitude=2.82&longitude=-60.68'));
  assert.ok(u.includes('timezone=auto') && !/nome|cpf/i.test(u));
  assert.deepEqual(J(C.padrao), { lat: 2.82, lng: -60.67, nome: 'Boa Vista, RR' });
});
test('clima: ligado ao app (CSP, botão, script, service worker, ação e mascote)', () => {
  const html = readFileSync(new URL('../console/index.html', import.meta.url), 'utf8');
  const con = readFileSync(new URL('../console/console.js', import.meta.url), 'utf8');
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(html, /connect-src[^;]*https:\/\/api\.open-meteo\.com/);
  assert.match(html, /<script src="clima\.js"><\/script>/);
  assert.ok(sw.includes("'clima.js'"));
  assert.ok(con.includes("id: 'painel-clima'") && con.includes("paulus:clima") && con.includes("tp === 'clima'"));
});

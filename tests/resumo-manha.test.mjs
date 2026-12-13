// Resumo da manhã por push (v0.66.0): agenda + contas + parcela do apartamento + tempo, agendado para os próximos 14 dias.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ler = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const pad = (n) => String(n).padStart(2, '0');
const chave = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const diaMais = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };

function montar() {
  const win = { PaulusAgendaDatas: { anos: {}, nomes: {} } };
  const sandbox = { window: win, document: {}, localStorage: { getItem() { return null; }, setItem() {} }, crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa, atob, setInterval() {}, console };
  vm.createContext(sandbox);
  vm.runInContext(ler('console/agenda.js'), sandbox);
  vm.runInContext(ler('console/hoje.js'), sandbox);
  return { win, T: win.PaulusAgenda._teste, H: win.PaulusHoje };
}
const despesasFalsas = (itens, atrasadas = []) => ({ estado: () => ({}), proximosDias: () => ({ itens }), atrasadasGeral: () => atrasadas });
const itemConta = (id, nome, falta, previsto, estimado = 0) => ({ conta: { id, nome }, falta, previsto, estimado });

test('resumo da manhã: parcela do apartamento, contas e atrasos viram linhas curtas', () => {
  const { H } = montar();
  const l = H.linhasManha({
    contas: [{ nome: 'Parcela do apartamento', falta: 5, valor: 1993.7, apto: true }, { nome: 'Energia', falta: 0, valor: 210 }, { nome: 'Internet', falta: 1, valor: 0 }, { nome: 'Longe', falta: 9, valor: 50 }],
    atrasadas: ['Água', 'Água', 'Aluguel']
  });
  assert.equal(l[0], '🏠 Parcela do apartamento vence em 5 dias (R$ 1.993,70)');
  assert.equal(l[1], '💸 Contas: Energia hoje (R$ 210,00) · Internet amanhã');   // 9 dias fica de fora
  assert.equal(l[2], '⚠ Em atraso: Água, Aluguel');
  assert.deepEqual([...H.linhasManha({ contas: [{ nome: 'Parcela do apartamento', falta: 12, valor: 1, apto: true }] })], []);   // apto só avisa a até 10 dias
  assert.deepEqual([...H.linhasManha({})], []);
  const muitas = H.linhasManha({ contas: [1, 2, 3, 4, 5, 6].map((n) => ({ nome: 'C' + n, falta: 2, valor: 0 })) });
  assert.match(muitas[0], /\+2$/);
});

test('resumo da manhã: frase do tempo (chuva, calor, sem dado)', () => {
  const { H } = montar();
  assert.equal(H.climaLinha({ cod: 63, max: 30, min: 24, prob: 80 }), '🌧️ Chuva, 30°/24°, chuva 80%. Leve o guarda-chuva');
  assert.equal(H.climaLinha({ cod: 1, max: 37, min: 26, prob: 5 }), '☀️ Quase limpo, 37°/26°. Calor forte, beba água');
  assert.equal(H.climaLinha({ cod: 3, max: 32, min: 25, prob: null }), '⛅ Nublado, 32°/25°');
  assert.equal(H.climaLinha(null), '');
  assert.equal(H.climaLinha({ cod: 0, max: null, min: 20 }), '');
});

test('resumo da manhã: o service worker usa a MESMA frase do tempo do app (trecho idêntico)', () => {
  const marca = (src) => { const a = src.indexOf('/* clima-linha:inicio */'), b = src.indexOf('/* clima-linha:fim */'); assert.ok(a >= 0 && b > a); return src.slice(a, b).split('\n').map((x) => x.replace(/^\s+/, '')).join('\n'); };
  assert.equal(marca(ler('sw.js')), marca(ler('console/hoje.js')));
});

test('resumo da manhã: extrasManha lê despesas e clima; tempo salvo só vale para hoje e amanhã', () => {
  const { win, H } = montar();
  const hoje = chave(diaMais(0)), amanha = chave(diaMais(1)), depois = chave(diaMais(3));
  win.PaulusDespesas = despesasFalsas([itemConta('apto-parcela', 'Parcela do apartamento', 5, 1993.7), itemConta('energia', 'Energia', 1, 0, 210)], [itemConta('agua', 'Água', -3, 80)]);
  win.PaulusClima = { atual: () => ({ lat: 2.8211, lng: -60.6711, quando: Date.now(), dados: { dias: [hoje, amanha, depois].map((data) => ({ data, cod: 63, max: 31, min: 24, prob: 80 })) } }) };
  const x = H.extrasManha(hoje);
  assert.equal(x.linhas.length, 3);
  assert.ok(x.clima.includes('31°/24°'));
  assert.deepEqual({ ...x.cl }, { lat: 2.82, lng: -60.67, k: hoje, f: x.clima });   // posição arredondada (~1 km)
  assert.ok(H.extrasManha(amanha).clima);
  const longe = H.extrasManha(depois);
  assert.equal(longe.clima, ''); assert.equal(longe.cl.f, undefined); assert.equal(longe.cl.k, depois);   // sem frase salva; o service worker busca na hora
  win.PaulusClima = { atual: () => ({ lat: 2.82, lng: -60.67, quando: Date.now() - 40 * 3600000, dados: { dias: [{ data: hoje, cod: 0, max: 33, min: 25, prob: 0 }] } }) };
  assert.equal(H.extrasManha(hoje).clima, '');   // previsão com mais de 36 h não é usada como "salva"
  win.PaulusDespesas = { estado() { throw new Error('quebrou'); } };
  assert.deepEqual([...H.extrasManha(hoje).linhas], []);   // painel quebrado não derruba o resumo
  assert.equal(JSON.stringify(H.extrasManha('lixo')), JSON.stringify({ linhas: [], clima: '', cl: null }));
});

test('resumo da manhã: o push agenda o resumo das 07:00 de cada um dos próximos 14 dias (antes só o de hoje)', () => {
  const { win, T } = montar();
  win.PaulusDespesas = despesasFalsas([itemConta('apto-parcela', 'Parcela do apartamento', 3, 1993.7)]);
  win.PaulusClima = { atual: () => ({ lat: 2.82, lng: -60.67, quando: Date.now(), dados: { dias: [{ data: chave(diaMais(0)), cod: 0, max: 33, min: 25, prob: 0 }, { data: chave(diaMais(1)), cod: 63, max: 30, min: 24, prob: 70 }] } }) };
  const amanha = chave(diaMais(1));
  T.setDays({ [amanha]: [{ text: 'Reunião de equipe', time: '09:00', createdAt: 1, done: false }] });
  Object.assign(T.prefs(), { daily: '07:00', eve: '', lead: 0, quiet: false, hide: false, extras: true, mute: '' });
  const r = T.pushItens().filter((x) => x.i && x.i.startsWith('resumo|'));
  assert.ok(r.length >= 13 && r.length <= 14, 'um por dia (o de hoje some se já passou das 7h): ' + r.length);
  assert.equal(new Set(r.map((x) => x.i)).size, r.length);
  for (const x of r) { const d = new Date(x.at); assert.equal(d.getHours(), 7); assert.equal(d.getMinutes(), 0); }
  const dAmanha = r.find((x) => x.i === 'resumo|' + amanha);
  assert.match(dAmanha.b, /Reunião de equipe/); assert.match(dAmanha.b, /🏠 Parcela do apartamento vence em 3 dias \(R\$ 1\.993,70\)/);
  assert.equal(dAmanha.cl.k, amanha); assert.ok(dAmanha.cl.f.includes('Chuva'));
  assert.ok(!dAmanha.b.includes('Chuva'), 'o tempo não vai no texto cifrado: o service worker o junta na hora');
  // "esconder o texto": nada de agenda, contas nem tempo na tela bloqueada, e a posição nem sai do aparelho
  T.prefs().hide = true;
  const oculto = T.pushItens().find((x) => x.i === 'resumo|' + amanha);
  assert.equal(oculto.b, 'Seu resumo do dia está pronto'); assert.equal(oculto.cl, undefined);
  T.prefs().hide = false;
  // sem "extras": volta a ser só a agenda
  T.prefs().extras = false;
  const so = T.pushItens().find((x) => x.i === 'resumo|' + amanha);
  assert.ok(!/Parcela|Contas/.test(so.b)); assert.equal(so.cl, undefined);
  // dia sem nada e sem extras não gera aviso. O dia vazio é achado pela própria agenda (e não fixo em +5): o resumo também lista
  // os feriados dos 7 dias seguintes, então um dia "vazio" depende da data em que o teste roda (ex.: o Natal entra no "Próximos" de 18/12).
  const vazio = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].find((n) => T.dailyText(chave(diaMais(n))).empty);
  if (vazio != null) assert.equal(T.pushItens().filter((x) => x.i === 'resumo|' + chave(diaMais(vazio))).length, 0);
});

test('resumo da manhã: o resumo de amanhã (noite) também vale para os próximos 14 dias', () => {
  const { T } = montar();
  T.setDays({ [chave(diaMais(4))]: [{ text: 'Visita', createdAt: 1, done: false }] });
  Object.assign(T.prefs(), { daily: '', eve: '20:00', lead: 0, quiet: false, hide: false, extras: true, mute: '' });
  const r = T.pushItens().filter((x) => x.i && x.i.startsWith('noite|'));
  assert.ok(r.some((x) => x.i === 'noite|' + chave(diaMais(3))) && /Visita/.test(r.find((x) => x.i === 'noite|' + chave(diaMais(3))).b), 'a noite de D+3 fala do dia D+4');
});

test('resumo da manhã: bloco grande é encurtado para caber nos 2000 caracteres do Worker', async () => {
  const { T } = montar();
  const longo = { t: 'Agenda Paulus — Hoje: 5 anotações', b: ('Visita à família Souza ação 14h 🏠💸 ' + 'x'.repeat(40) + '\n').repeat(30), i: 'resumo|2026-12-10', w: 1, cl: { lat: 2.82, lng: -60.67, k: '2026-12-10', f: '☀️ Céu limpo, 33°/25°' }, v: 1 };
  const c = T.pushAjusta({ ...longo });
  const bytes = new TextEncoder().encode(JSON.stringify(c)).length;
  assert.ok(bytes <= 1400, 'JSON final: ' + bytes);
  assert.ok(Math.ceil((12 + bytes + 16) / 3) * 4 <= 2000, 'cifrado em base64 cabe no limite do Worker');
  assert.ok(c.b.endsWith('…') && c.b.startsWith('Visita'));
  const curto = { t: 'a', b: 'pequeno', i: 'x' };
  assert.equal(T.pushAjusta({ ...curto }).b, 'pequeno');
});

test('resumo da manhã: o service worker junta o tempo do dia ao aviso (rede ok, rede lenta e reserva)', async () => {
  const src = ler('sw.js');
  const a = src.indexOf('/* clima-linha:inicio */'), b = src.indexOf('function climaAoVivo'), c = src.indexOf("self.addEventListener('push'");
  const chamadas = [];
  const sb = { console, setTimeout, clearTimeout, AbortController, fetch: async (u) => { chamadas.push(u); return { ok: true, json: async () => ({ daily: { time: ['2026-12-10', '2026-12-11'], weather_code: [63, 0], temperature_2m_max: [30.4, 33], temperature_2m_min: [24.2, 25], precipitation_probability_max: [80, 5] } }) }; } };
  vm.createContext(sb); vm.runInContext(src.slice(a, c), sb);
  const ao = (cl) => vm.runInContext('climaAoVivo', sb)(cl);
  assert.equal(await ao({ lat: 2.82, lng: -60.67, k: '2026-12-10' }), '🌧️ Chuva, 30°/24°, chuva 80%. Leve o guarda-chuva');
  assert.match(chamadas[0], /^https:\/\/api\.open-meteo\.com\/v1\/forecast\?latitude=2\.82&longitude=-60\.67&daily=/);
  assert.equal(await ao({ lat: 2.82, lng: -60.67, k: '2026-12-30', f: 'salva' }), 'salva');   // dia fora da previsão: usa a reserva
  sb.fetch = async () => { throw new Error('sem rede'); };
  assert.equal(await ao({ lat: 2.82, lng: -60.67, k: '2026-12-10', f: 'salva' }), 'salva');
  assert.equal(await ao({ lat: 2.82, lng: -60.67, k: '2026-12-10' }), '');
  assert.equal(await ao({ lat: 999, lng: 0, k: '2026-12-10', f: 'r' }), 'r');   // posição inválida não vai à rede
  assert.ok(/climaAoVivo\(d\.cl\)/.test(src) && /var V = 'paulus-console-v\d+'/.test(src));
});

test('painel Hoje: o tempo vem de PaulusClima.atual (antes C.ler() sem argumento devolvia nulo e o tempo nunca aparecia)', () => {
  const { win, H } = montar();
  const clima = { agora: { temp: 31, cod: 0, dia: true }, dias: [{ cod: 0, max: 33, min: 25, prob: 0 }] };
  win.PaulusClima = { atual: () => ({ lat: 2.82, lng: -60.67, nome: 'Boa Vista, RR', quando: Date.now(), dados: clima }), aviso: () => '', resumo: (d, n) => n + ': ' + d.agora.temp + '°' };
  assert.equal(H.coletar().clima, 'Boa Vista, RR: 31°');
  // e o leitor real de clima.js expõe atual()
  const sb = { window: {}, document: { readyState: 'loading', addEventListener() {} }, localStorage: { getItem() { return null; }, setItem() {} }, navigator: {}, setInterval() {}, setTimeout, console };
  vm.createContext(sb); vm.runInContext(ler('console/clima.js'), sb);
  assert.equal(typeof sb.window.PaulusClima.atual, 'function');
  const a = sb.window.PaulusClima.atual();
  assert.equal(a.dados, null); assert.equal(typeof a.lat, 'number');
});

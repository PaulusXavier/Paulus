// Agenda do Paulus: compatibilidade com a cifra do Argo (enc1), regras de datas e entrada rápida.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const win = { PaulusAgendaDatas: { anos: {}, nomes: {} } };
const sandbox = { window: win, document: {}, localStorage: { getItem() { return null; } }, crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa, atob, setInterval() {}, console };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(new URL('../console/agenda.js', import.meta.url), 'utf8'), sandbox);
const T = sandbox.window.PaulusAgenda._teste;

// Gerado pelas funções REAIS do Argo (encryptForStorage, senha "senha-teste"): se isto falhar, a sincronização com o Argo quebrou.
const DO_ARGO = 'enc1:z1V2vD4d8zW44gJ3OKBQkw==:M6PiBcXMCxaQpPW6T2JMqPYMViO4iKVKwUCdInmWJRxu';

test('agenda: lê o que o Argo cifrou e o Argo lê o que o Paulus cifra (mesma chave)', async () => {
  const k = await T.derive('senha-teste');
  assert.equal(T.dec(DO_ARGO, k), 'Visita à família — ação 14h');
  const volta = T.enc('Reunião às 9h ç ã', k);
  assert.match(volta, /^enc1:[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+$/);
  assert.equal(T.dec(volta, k), 'Reunião às 9h ç ã');
});

test('agenda: senha errada não vira texto torto', async () => {
  const errada = await T.derive('outra-senha');
  let recusadas = 0;
  for (let i = 0; i < 50; i++) if (T.dec(T.enc('Reunião com a equipe do CRAS dia ' + i, await T.derive('senha-teste')), errada) === null) recusadas++;
  assert.ok(recusadas >= 49);
  assert.equal(T.dec('texto antigo em claro', errada), 'texto antigo em claro');
  assert.equal(T.dec('enc2:AAAA:BBBB', errada), null);
});

test('agenda: feriados calculados (Páscoa, Carnaval, Corpus Christi)', () => {
  assert.equal(T.easter(2027).toISOString().slice(0, 10), '2027-03-28');
  const a = T.computeYear(2027);
  assert.equal(a['2027-02-08'][0], 'CAR.');
  assert.equal(a['2027-03-26'][0], 'PAIX.');
  assert.equal(a['2027-05-27'][0], 'CORP.');
  assert.equal(a['2027-07-09'][0], 'B. VIST.');
  assert.ok(!Object.values(a).some((v) => v[1] === 'pagamento'), 'pagamentos não são inventados');
});

test('agenda: entrada rápida entende data, hora, tipo e repetição', () => {
  const hoje = new Date();
  const p = T.parseQuick('amanhã 14h #visita Família Silva');
  assert.equal(p.text, 'Família Silva');
  assert.equal(p.time, '14:00');
  assert.equal(p.cat, 'visita');
  assert.equal(p.date.getDate(), new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 1).getDate());
  const q = T.parseQuick('15/12 #prazo Enviar RMA');
  assert.equal(q.date.getMonth(), 11); assert.equal(q.date.getDate(), 15); assert.equal(q.cat, 'prazo');
  const r = T.parseQuick('toda segunda 9h #grupo Grupo de convivência');
  assert.ok(r.rec && r.rec.type === 'weekly' && r.rec.dates.length > 1);
  assert.ok(r.rec.dates.every((d) => d.getDay() === 1));
  assert.equal(T.parseQuick('31/02 teste').bad, true);
});

test('agenda: rótulos de dia, progresso e pontos', () => {
  const hoje = new Date();
  const chave = (n) => { const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + n, 12); return d.toISOString().slice(0, 10).replace(/.*/, () => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`); };
  assert.equal(T.relDay(chave(0)), 'Hoje');
  assert.equal(T.relDay(chave(1)), 'Amanhã');
  assert.equal(T.relDay(chave(-1)), 'Ontem');
  assert.equal(T.relDay(chave(3)), 'Em 3 dias');
  assert.equal(T.relDay(chave(-4)), 'Há 4 dias');
  assert.equal(T.relDay(chave(30)), '');
  assert.equal(T.addDays('2026-12-30', 3), '2027-01-02');
  assert.match(T.progressHtml([{ done: true }, { done: false }]), /1 de 2 concluída/);
  assert.equal(T.progressHtml([]), '');
  const pontos = T.dotsHtml(Array.from({ length: 10 }, (_, i) => ({ text: 'x' + i, cat: 'visita', done: i < 2 })));
  assert.equal((pontos.match(/<i /g) || []).length, 8);
  assert.match(pontos, /\+2/);
});

test('agenda: lista agrupada tem um cabeçalho por dia', () => {
  const html = T.groupedHtml([
    { k: '2026-11-26', i: 0, e: { text: 'A', time: '09:00' } },
    { k: '2026-11-26', i: 1, e: { text: 'B' } },
    { k: '2026-11-27', i: 0, e: { text: 'C' } }
  ]);
  assert.equal((html.match(/class="ag-dayhead"/g) || []).length, 2);
  assert.equal((html.match(/class="ag-entry/g) || []).length, 3);
});

test('agenda: mover anotação de dia (botões +1d/+7d e arrastar)', () => {
  T.setDays({ '2026-11-26': [{ text: 'A' }, { text: 'B' }], '2026-11-27': [{ text: 'C' }] });
  const u = T.planMove('2026-11-26', 0, '2026-11-27');
  assert.equal(JSON.stringify(u.map((x) => [x.k, x.entries.map((e) => e.text)])), JSON.stringify([['2026-11-26', ['B']], ['2026-11-27', ['C', 'A']]]));
  assert.equal(T.planMove('2026-11-26', 5, '2026-11-27'), null, 'índice que não existe');
  assert.equal(T.planMove('2026-11-26', 0, '2026-11-26'), null, 'mesmo dia');
  assert.equal(T.planMove('2026-11-26', 0, '../x'), null, 'data inválida não passa');
});

test('agenda: filtro por tipo e modo pontos no calendário', () => {
  const dia = new Date(2026, 10, 26, 12);
  T.setDays({ '2026-11-26': [{ text: 'Visita Silva', cat: 'visita' }, { text: 'Reunião equipe', cat: 'reuniao' }, { text: 'Sem tipo' }] });
  T.setView({ dots: false, cat: '', week: false, hideDone: false });
  const todas = T.cellHtml(dia, 10, '2026-11-26', '2026-11-26', false);
  assert.equal((todas.match(/class="ag-note/g) || []).length, 3);
  T.setView({ cat: 'visita' });
  const so = T.cellHtml(dia, 10, '2026-11-26', '2026-11-26', false);
  assert.equal((so.match(/class="ag-note/g) || []).length, 1);
  assert.ok(so.includes('Visita Silva') && !so.includes('Reunião equipe'));
  T.setView({ cat: '', dots: true });
  const pontos = T.cellHtml(dia, 10, '2026-11-26', '2026-11-26', false);
  assert.ok(!pontos.includes('ag-note'), 'modo pontos não escreve o texto');
  assert.equal((pontos.match(/<i /g) || []).length, 3);
  assert.match(pontos, /ag-cell h2/, '3 pendentes = intensidade média');
  T.setView({ dots: false });
});


test('agenda (celular): atalhos de data e hora trocam só o começo do texto', () => {
  assert.equal(T.quickSet('Visita Silva', 'day', 'amanhã'), 'amanhã Visita Silva ');
  assert.equal(T.quickSet('amanhã Visita Silva', 'time', '14:00'), 'amanhã 14:00 Visita Silva ');
  assert.equal(T.quickSet('amanhã 14:00 Visita Silva', 'day', 'sex'), 'sex 14:00 Visita Silva ');
  assert.equal(T.quickSet('sex 14:00 Visita Silva', 'time', '09:00'), 'sex 09:00 Visita Silva ');
  assert.equal(T.quickSet('15/12 #prazo RMA', 'day', 'hoje'), 'hoje #prazo RMA ');
  // o que sai da troca continua sendo entendido pela entrada rápida
  const p = T.parseQuick(T.quickSet('Reunião CRAS', 'time', '09:00'));
  assert.equal(p.time, '09:00'); assert.equal(p.text, 'Reunião CRAS');
});

test('agenda (avisos): horário, antecedência, perdidos e adiados', () => {
  const agora = new Date(); agora.setHours(10, 0, 0, 0);
  const k = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`;
  T.setDays({ [k]: [
    { text: 'Atendimento', time: '10:05', createdAt: 1, done: false },   // daqui a 5 min
    { text: 'Reunião', time: '09:00', createdAt: 2, done: false },       // passou há 1 h: perdido
    { text: 'Visita', time: '09:55', createdAt: 3, done: false },        // passou há 5 min: ainda é aviso normal
    { text: 'Feito', time: '10:00', createdAt: 4, done: true },          // concluída não avisa
    { text: 'Tarde', time: '15:00', createdAt: 5, done: false },
    { text: 'Sem hora', createdAt: 6, done: false }
  ] });
  T.prefs().lead = 0;
  let d = T.dueAlerts(agora);
  assert.deepEqual([...d.fresh.map((a) => a.e.text)], ['Visita']);
  assert.deepEqual([...d.missed.map((a) => a.e.text)], ['Reunião']);
  T.prefs().lead = 5;
  d = T.dueAlerts(agora);
  assert.deepEqual([...d.fresh.map((a) => a.e.text)].sort(), ['Atendimento', 'Visita']);
  T.prefs().lead = 0;
});

test('agenda (avisos): botão Concluir do aviso conclui a anotação certa; anotação apagada é ignorada', () => {
  const k = '2026-11-27';
  T.setDays({ [k]: [{ text: 'A', time: '08:00', createdAt: 11, done: false }, { text: 'B', time: '08:00', createdAt: 12, done: false }] });
  assert.equal(T.applyAction('concluir', T.alertId(k, { createdAt: 12 }, '08:00', 1)), true);
  assert.deepEqual([...T.days()[k].map((e) => e.done)], [false, true]);
  assert.equal(T.applyAction('concluir', 'n|2026-11-27|999|08:00'), true);          // não existe mais: nada acontece
  assert.deepEqual([...T.days()[k].map((e) => e.done)], [false, true]);
  assert.equal(T.applyAction('concluir', 'lixo'), false);
  assert.equal(T.applyAction('concluir', 'n|../../x|1|08:00'), false);
});

test('agenda (avisos): com antecedência o aviso volta na hora, sem duplicar; resumo de amanhã e horário de silêncio', () => {
  const agora = new Date(); agora.setHours(10, 0, 0, 0);
  const k = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`;
  T.setDays({ [k]: [{ text: 'Atendimento', time: '10:05', createdAt: 1, done: false }] });
  T.prefs().lead = 15; T.prefs().atTime = true;
  let d = T.dueAlerts(agora);
  assert.equal(d.fresh.length, 1);                       // só o aviso antecipado
  assert.equal(d.fresh[0].naHora, undefined);
  const base = d.fresh[0].id;
  assert.equal(T.applyAction('adiar', base + '|h'), true); // o sufixo da hora não atrapalha os botões
  T.prefs().lead = 0;
  T.prefs().quiet = true; T.prefs().qFrom = '22:00'; T.prefs().qTo = '07:00';
  const noite = new Date(agora); noite.setHours(23, 30, 0, 0);
  const manha = new Date(agora); manha.setHours(6, 0, 0, 0);
  const dia = new Date(agora); dia.setHours(12, 0, 0, 0);
  assert.equal(T.inQuiet(noite), true); assert.equal(T.inQuiet(manha), true); assert.equal(T.inQuiet(dia), false);
  T.prefs().quiet = false;
  assert.equal(typeof T.eveText().title, 'string');
});

test('agenda (push): lista o que vai avisar com o app fechado, respeitando antecedência, silêncio e "esconder texto"', () => {
  const amanha = new Date(); amanha.setDate(amanha.getDate() + 1); amanha.setHours(12, 0, 0, 0);
  const k = `${amanha.getFullYear()}-${String(amanha.getMonth() + 1).padStart(2, '0')}-${String(amanha.getDate()).padStart(2, '0')}`;
  T.setDays({ [k]: [{ text: 'Visita Silva', time: '10:00', createdAt: 7, done: false }, { text: 'Feita', time: '11:00', createdAt: 8, done: true }, { text: 'De madrugada', time: '03:00', createdAt: 9, done: false }, { text: 'Sem hora', createdAt: 10, done: false }] });
  const p = T.prefs(); Object.assign(p, { lead: 15, atTime: true, quiet: true, qFrom: '22:00', qTo: '07:00', hide: false, daily: '', eve: '', mute: '' });
  let it = T.pushItens().filter((x) => x.i && x.i.startsWith('n|' + k));
  assert.deepEqual([...it.map((x) => x.t)], ['Em 15 min · 10:00', 'Agora · 10:00']);     // 03:00 cai no silêncio; concluída e sem hora não entram
  assert.equal(it[0].b, 'Visita Silva'); assert.ok(it[1].i.endsWith('|h')); assert.equal(it[1].s, 1);
  p.hide = true;
  it = T.pushItens().filter((x) => x.i && x.i.startsWith('n|' + k));
  assert.equal(it[0].b, 'Compromisso às 10:00'); assert.equal(it[0].t, 'Agenda Paulus');
  p.lead = 0; p.hide = false; p.quiet = false;
  it = T.pushItens().filter((x) => x.i && x.i.startsWith('n|' + k));
  assert.deepEqual([...it.map((x) => x.t)], ['Agora · 03:00', 'Agora · 10:00']);
});

test('agenda: modo Textos — anotação longa aparece inteira no calendário e cabe até 2000 caracteres', () => {
  const longo = 'Visita à família Souza para entregar o encaminhamento ao CRAS e combinar o retorno. ' + 'Levar documentos, conferir o CadÚnico e anotar as demandas. '.repeat(20) + 'FIM-DO-TEXTO';
  assert.ok(longo.length > 500 && longo.length < 2000);
  assert.ok(T.MAX_TEXTO >= 2000, 'limite de salvamento aumentado (era 500)');
  assert.equal(T.parseQuick('amanhã 14h ' + longo).text, longo, 'a entrada rápida não corta o texto');
  const dia = new Date(2026, 10, 26, 12);
  T.setDays({ '2026-11-26': [{ text: longo, cat: 'visita' }, { text: 'Outra anotação curta' }] });
  for (const v of [{ full: true, dots: false }, { full: false, dots: false }]) {
    T.setView(Object.assign({ cat: '', week: false, hideDone: false }, v));
    const html = T.cellHtml(dia, 10, '2026-11-26', '2026-11-26', false);
    assert.ok(html.includes('FIM-DO-TEXTO') && html.includes('Outra anotação curta'), 'texto completo no HTML da célula');
  }
  T.setView({ full: false, dots: false });
});

test('agenda: modo Textos — CSS quebra a linha, deixa a célula crescer e vale também no celular', () => {
  const fonte = fs.readFileSync(new URL('../console/agenda.js', import.meta.url), 'utf8');
  assert.match(fonte, /\.ag-grid\.full\{grid-template-rows:none;grid-auto-rows:minmax\(min-content,max-content\);align-content:start\}/);   // min-content: a linha nunca fica menor que o texto (minmax(54px,auto) deixava o texto vazar)
  assert.match(fonte, /\.ag-grid\.full \.ag-note\{white-space:normal;overflow:visible;text-overflow:clip/);
  // as barrinhas coloridas do celular não podem valer no modo Textos
  const barras = fonte.match(/'\.ag-cal:not\(\.wk\) \.ag-grid:not\(\.dots\)[^']*/g) || [];
  assert.ok(barras.length >= 6);
  assert.ok(barras.every((r) => r.includes(':not(.dots):not(.full)')), 'toda regra de barra exclui .full');
  assert.match(fonte, /data-full-btn/);
});

test('agenda: anotações concluídas aparecem sempre (calendário e aba Próximos)', () => {
  const dia = new Date(2026, 10, 26, 12);
  T.setDays({ '2026-11-26': [{ text: 'Já cumprida', done: true }, { text: 'Ainda aberta' }] });
  T.setView({ full: true, dots: false, cat: '', week: false, hideDone: false });
  const html = T.cellHtml(dia, 10, '2026-11-26', '2026-11-26', false);
  assert.ok(html.includes('Já cumprida') && html.includes('Ainda aberta'), 'concluída continua no calendário');
  assert.match(html, /ag-note done/, 'e aparece marcada como concluída');
  const fonte = fs.readFileSync(new URL('../console/agenda.js', import.meta.url), 'utf8');
  assert.match(fonte, /view\.hideDone = false;/, 'ao abrir, nada fica escondido por escolha antiga salva');
  assert.ok(!/tab === 'next' && \(k < t \|\| e\.done\)/.test(fonte), 'aba Próximos não descarta concluídas');
});

test('cartão de abertura: apresentação na 1ª vez, aviso de agenda trancada, contas e tempo do dia', () => {
  assert.match(T.introTexto(true), /painel de apoio/);
  assert.match(T.introTexto(false), /trancada/);                                           // sem a senha, não mostra anotações
  assert.equal(T.extrasHtml(), '');                                                         // sem Despesas nem Clima: some
  win.PaulusDespesas = {
    estado: () => ({}),
    proximosDias: () => ({ itens: [{ conta: { nome: 'Energia' }, falta: 0 }, { conta: { nome: 'Aluguel <b>' }, falta: 1 }] }),
    atrasadasGeral: () => [1, 2]
  };
  win.PaulusClima = { atual: () => ({ nome: 'Boa Vista', dados: {} }), resumo: (d, l) => l + ': 31°, céu limpo.' };
  const h = T.extrasHtml();
  assert.match(h, /Energia · vence hoje/); assert.match(h, /vence amanhã/); assert.match(h, /2 contas em atraso/);
  assert.match(h, /Boa Vista: 31°, céu limpo\./);
  assert.ok(!h.includes('<b>'));                                                            // nome da conta escapado
  delete win.PaulusDespesas; delete win.PaulusClima;
});

test('cartão de abertura: lembretes do chat que ainda vão tocar hoje aparecem, os de outro dia não', () => {
  const n = new Date(), em = (min) => n.getTime() + min * 60000, fimDia = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1).getTime();
  const dentro = Math.min(em(1), fimDia - 1000);
  win.PaulusLembretes = { pendentes: () => [{ quando: dentro, texto: 'Ligar para o CRAS <i>' }, { quando: em(3 * 1440), texto: 'Outro dia' }, { quando: em(-30), texto: 'Já passou' }] };
  const h = T.extrasHtml();
  if (dentro > n.getTime()) { assert.match(h, /Lembretes/); assert.match(h, /Ligar para o CRAS/); assert.ok(!h.includes('<i>')); }
  assert.ok(!h.includes('Outro dia') && !h.includes('Já passou'));
  delete win.PaulusLembretes;
});

test('agenda: chave dupla grava enc2, lê enc1 antigo e detecta adulteração', async () => {
  const antiga = await T.derive('senha-teste');
  const dupla = new Uint8Array(64); dupla.set(antiga); dupla.set(crypto.getRandomValues(new Uint8Array(32)), 32);
  const e = T.enc('Visita 14h ç', dupla);
  assert.match(e, /^enc2:/);
  assert.equal(T.dec(e, dupla), 'Visita 14h ç');
  assert.equal(T.dec(e, antiga), null);
  assert.equal(T.dec(DO_ARGO, dupla), 'Visita à família — ação 14h');
  assert.equal(T.dec(e.slice(0, -6) + (e.at(-6) === 'A' ? 'B' : 'A') + e.slice(-5), dupla), null);
});

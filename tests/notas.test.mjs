import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const sandbox = { window: {} };
vm.runInNewContext(readFileSync(new URL('../console/notas.js', import.meta.url), 'utf8'), sandbox);
const interpretar = (texto, opcoes) => sandbox.window.PaulusNotas.interpretar(texto, opcoes);

test('notas: perguntas naturais sobre agenda e pendências mostram tarefas', () => {
  for (const pergunta of [
    'O que tenho que fazer?',
    'O que tenho de fazer?',
    'Quais tarefas tenho de fazer?',
    'Minhas tarefas',
    'Minhas tarefas pendentes',
    'Minhas anotações da agenda',
    'Mostra a minha agenda',
    'Mostrar as tarefas',
    'Quais tarefas tenho de fazer?',
    'O que está pendente?'
  ]) {
    assert.deepEqual(JSON.parse(JSON.stringify(interpretar(pergunta))), { acao: 'ver', lista: 'tarefas' }, pergunta);
  }
});

test('notas: adicionar na agenda mantém acentos e classifica como tarefa', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(interpretar('Anotar preparar a reunião na agenda'))), {
    acao: 'add', lista: 'tarefas', itens: ['Preparar a reunião']
  });
  assert.deepEqual(JSON.parse(JSON.stringify(interpretar('Criar tarefa: revisar o relatório'))), {
    acao: 'add', lista: 'tarefas', itens: ['Revisar o relatório']
  });
});

test('notas: compras continuam na lista antiga e não se misturam com tarefas', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(interpretar('Adicionar leite à lista de compras'))), {
    acao: 'add', lista: 'compras', itens: ['Leite']
  });
  assert.deepEqual(JSON.parse(JSON.stringify(interpretar('O que falta na lista?'))), { acao: 'ver', lista: 'compras' });
});

test('notas: concluir uma tarefa não é interpretado como compra', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(interpretar('Concluí preparar a reunião'))), {
    acao: 'feito', lista: 'tarefas', alvo: 'preparar a reunião', todos: false
  });
});

test('notas: ditado no modo de anotação respeita a categoria selecionada', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(interpretar('Telefonar para a escola', { modoNota: true }))), {
    acao: 'add', lista: 'tarefas', itens: ['Telefonar para a escola']
  });
});

// ---------------------------------------------------------------- camada de dados (Firestore simulado)
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function ambiente({ semLote = false, paginas = 1, falha = false } = {}) {
  const db = new Map(), chamadas = [];
  const sv = (f, k) => (f[k] || {}).stringValue || '';
  const campos = (o) => ({ texto: { stringValue: o.texto }, lista: { stringValue: o.lista }, feito: { booleanValue: !!o.feito }, criado: { integerValue: String(o.criado) }, data: { stringValue: o.data || '' }, hora: { stringValue: o.hora || '' }, repete: { stringValue: o.repete || '' }, prioridade: { stringValue: o.prioridade || '' }, etiquetas: { stringValue: o.etiquetas || '' }, detalhes: { stringValue: o.detalhes || '' } });
  const ler = (id, f) => ({ id, texto: f.texto.stringValue, lista: f.lista.stringValue, feito: !!(f.feito || {}).booleanValue, criado: Number(f.criado.integerValue), data: sv(f, 'data'), hora: sv(f, 'hora'), repete: sv(f, 'repete'), prioridade: sv(f, 'prioridade'), etiquetas: sv(f, 'etiquetas'), detalhes: sv(f, 'detalhes') });
  const aplicar = (o, f) => { for (const k of ['texto', 'data', 'hora', 'repete', 'prioridade', 'etiquetas', 'detalhes']) if (f[k]) o[k] = f[k].stringValue; if (f.feito) o.feito = !!f.feito.booleanValue; };
  const resp = (code, obj) => Promise.resolve({ status: code, ok: code < 300, json: () => Promise.resolve(obj || {}) });
  const fetchSim = (url, opt = {}) => {
    const m = opt.method || 'GET', corpo = opt.body ? JSON.parse(opt.body) : null;
    chamadas.push({ m, url: String(url), corpo });
    if (falha && m !== 'GET') return resp(500);
    if (String(url).includes(':batchWrite')) {
      if (semLote) return resp(404);
      const status = corpo.writes.map((w) => {
        if (w.delete) { db.delete(w.delete.split('/').pop()); return {}; }
        const id = w.update.name.split('/').pop();
        if (w.updateMask) { if (!db.has(id)) return { code: 5 }; aplicar(db.get(id), w.update.fields); return {}; }
        db.set(id, ler(id, w.update.fields)); return {};
      });
      return resp(200, { status });
    }
    const id = String(url).replace(/\?.*/, '').split('/itens/')[1];
    if (m === 'GET') {
      const todos = [...db.values()], tok = new URL(url).searchParams.get('pageToken'), tam = Math.ceil(todos.length / paginas), pg = tok ? Number(tok) : 0;
      return resp(200, { documents: todos.slice(pg * tam, (pg + 1) * tam).map((o) => ({ name: 'projects/p/databases/(default)/documents/paulus_notas/u1/itens/' + o.id, fields: campos(o) })), nextPageToken: pg + 1 < paginas ? String(pg + 1) : undefined });
    }
    if (m === 'DELETE') { db.delete(id); return resp(200); }
    if (m === 'PATCH') { const f = corpo.fields; if (String(url).includes('updateMask')) { if (!db.has(id)) return resp(404); aplicar(db.get(id), f); } else db.set(id, ler(id, f)); return resp(200); }
    return resp(200);
  };
  const sb = { window: { PaulusSessao: { firebase: true, token: () => `${b64({ alg: 'none' })}.${b64({ aud: 'p', user_id: 'u1' })}.x` } }, fetch: fetchSim, atob, setTimeout, clearTimeout };
  vm.runInNewContext(readFileSync(new URL('../console/notas.js', import.meta.url), 'utf8'), sb);
  sb.window.PaulusNotas._relogio(() => new Date(2026, 11, 11, 16, 0));   // sexta, 11/12/2026, 16:00
  const semear = (n, extra = {}) => { for (let i = 0; i < n; i++) db.set('s' + i, { id: 's' + i, texto: 'Item ' + i, lista: 'tarefas', feito: false, criado: 1000 + i, ...extra }); };
  return { N: sb.window.PaulusNotas, db, chamadas, semear, lotes: () => chamadas.filter((c) => c.url.includes(':batchWrite')) };
}

test('notas: lê todas as páginas do Firestore (antes, só os 300 primeiros apareciam)', async () => {
  const a = ambiente({ paginas: 3 }); a.semear(7);
  const txt = await a.N.executar({ acao: 'ver', lista: 'tarefas' });
  assert.match(txt, /Tarefas por fazer \(7\)/);
  assert.equal(a.chamadas.filter((c) => c.m === 'GET').length, 3);
});

test('notas: adicionar vários itens é UMA chamada em lote e já grava texto, lista e data', async () => {
  const a = ambiente();
  const r = await a.N.executar({ acao: 'add', lista: 'compras', itens: ['Leite', 'Pão', 'Ovos'] });
  assert.match(r, /Anotei na lista: Leite, Pão, Ovos\. 3 itens por comprar\./);
  assert.equal(a.lotes().length, 1);
  assert.equal(a.lotes()[0].corpo.writes.length, 3);
  assert.deepEqual([...a.db.values()].map((x) => x.texto).sort(), ['Leite', 'Ovos', 'Pão']);
});

test('notas: não duplica tarefa pendente igual (nem repetida no mesmo pedido)', async () => {
  const a = ambiente(); a.semear(1);
  assert.match(await a.N.executar({ acao: 'add', lista: 'tarefas', itens: ['item 0'] }), /Já está na lista/);
  await a.N.executar({ acao: 'add', lista: 'tarefas', itens: ['Nova', 'nova'] });
  assert.equal([...a.db.values()].filter((x) => x.texto === 'Nova').length, 1);
});

test('notas: concluir e apagar concluídas em lote (1 chamada, não N)', async () => {
  const a = ambiente(); a.semear(6);
  await a.N.executar({ acao: 'feito', lista: 'tarefas', todos: true });
  assert.equal(a.lotes().length, 1);
  assert.ok(a.lotes()[0].corpo.writes.every((w) => w.updateMask && w.currentDocument.exists === true));
  assert.ok([...a.db.values()].every((x) => x.feito));
  a.chamadas.length = 0;
  const r = await a.N.executar({ acao: 'apagar_feitos', lista: 'tarefas' });
  assert.match(r, /Apaguei 6 item/);
  assert.equal(a.lotes().length, 1);
  assert.equal(a.db.size, 0);
});

test('notas: se o lote não existir no servidor, cai para uma chamada por item', async () => {
  const a = ambiente({ semLote: true }); a.semear(3);
  await a.N.executar({ acao: 'feito', lista: 'tarefas', todos: true });
  assert.ok([...a.db.values()].every((x) => x.feito));
  assert.equal(a.chamadas.filter((c) => c.m === 'PATCH').length, 3);
});

test('notas: falha ao gravar desfaz a mudança na tela (nada fica marcado à toa)', async () => {
  const f = ambiente({ falha: true }); f.semear(2);
  await f.N.executar({ acao: 'ver' });
  await assert.rejects(f.N.executar({ acao: 'feito', lista: 'tarefas', todos: true }), /Firebase/);
  assert.match(await f.N.executar({ acao: 'ver', lista: 'tarefas' }), /Tarefas por fazer \(2\)/);
});

test('notas: concluir por voz marca só a tarefa pedida', async () => {
  const a = ambiente(); a.semear(2);
  await a.N.executar({ acao: 'feito', lista: 'tarefas', alvo: 'item 1', todos: false });
  assert.equal(a.db.get('s1').feito, true);
  assert.equal(a.db.get('s0').feito, false);
});

// ---------------------------------------------------------------- prazos, repetição, adiar e consultas por data
// Relógio fixo: sexta-feira, 11/12/2026, 16:00.
const AGORA = () => new Date(2026, 11, 11, 16, 0);
sandbox.window.PaulusNotas._relogio(AGORA);
const X = sandbox.window.PaulusNotas._x;
const prazo = (t) => JSON.parse(JSON.stringify(X.extrairPrazo(t, AGORA())));
const J = (o) => JSON.parse(JSON.stringify(o));

test('prazo: data, hora e texto limpo', () => {
  assert.deepEqual(prazo('Ligar para a escola amanhã às 14h'), { texto: 'Ligar para a escola', data: '2026-12-12', hora: '14:00', repete: '', prioridade: '' });
  assert.deepEqual(prazo('Reunião na segunda'), { texto: 'Reunião', data: '2026-12-14', hora: '', repete: '', prioridade: '' });
  assert.equal(prazo('Preparar relatório 15/12').data, '2026-12-15');
  assert.equal(prazo('Entregar documento dia 5 de janeiro').data, '2027-01-05');
  assert.deepEqual([prazo('Consulta em 3 dias às 9 da manhã').data, prazo('Consulta em 3 dias às 9 da manhã').hora], ['2026-12-14', '09:00']);
  assert.equal(prazo('Prestação de contas fim do mês').data, '2026-12-31');
  assert.equal(prazo('Mandar e-mail até sexta').data, '2026-12-18');   // sexta dita numa sexta = a da semana que vem
  assert.equal(prazo('Reunião equipe sexta à tarde').hora, '14:00');
  assert.equal(prazo('Almoço meio-dia').hora, '12:00');
});

test('prazo: hora sem data vale hoje, ou amanhã se já passou', () => {
  assert.deepEqual([prazo('Ligar às 17:30').data, prazo('Ligar às 17:30').hora], ['2026-12-11', '17:30']);
  assert.equal(prazo('Tomar remédio às 8h').data, '2026-12-12');
});

test('prazo: não mexe em textos sem prazo e marca urgência', () => {
  for (const t of ['Comprar pão', 'Corrigir 3 provas', 'Estudar por 2 horas', 'Tomar vitamina A']) assert.deepEqual(prazo(t), { texto: t, data: '', hora: '', repete: '', prioridade: '' }, t);
  assert.equal(prazo('Revisar plano urgente').prioridade, 'alta');
  assert.deepEqual([prazo('Pagar boleto dia 10!').texto, prazo('Pagar boleto dia 10!').prioridade], ['Pagar boleto', 'alta']);
});

test('prazo: repetição (todo dia, dias da semana, todo dia 10, a cada 2 semanas, dias úteis)', () => {
  assert.deepEqual([prazo('Tomar vitamina todo dia às 8h').repete, prazo('Tomar vitamina todo dia às 8h').data], ['diaria', '2026-12-12']);
  assert.deepEqual([prazo('Academia toda segunda e quarta às 19h').repete, prazo('Academia toda segunda e quarta às 19h').data], ['sem:1,3', '2026-12-14']);
  assert.deepEqual([prazo('Pagar a luz todo dia 10').repete, prazo('Pagar a luz todo dia 10').data], ['mensal', '2027-01-10']);
  assert.equal(prazo('Visita a cada 2 semanas').repete, 'cada:14');
  assert.equal(prazo('Relatório todo dia útil').repete, 'uteis');
  assert.equal(prazo('Relatório mensal todo mês').texto, 'Relatório mensal');
});

test('prazo: próxima data de tarefa recorrente (sempre depois de hoje; mensal mantém o dia)', () => {
  const h = X.dia0(AGORA()), pr = (r, de) => X.ds(X.proximaData(r, X.pd(de), h));
  assert.equal(pr('diaria', '2026-12-05'), '2026-12-12');
  assert.equal(pr('sem:1,3', '2026-12-11'), '2026-12-14');
  assert.equal(pr('mensal', '2026-01-31'), '2026-12-31');
  assert.equal(pr('uteis', '2026-12-11'), '2026-12-14');
  assert.equal(X.rotuloRepete('sem:1,3'), 'toda segunda e quarta');
});

test('voz: consultas por data, atrasadas e urgentes', () => {
  const h = X.dia0(AGORA());
  assert.deepEqual(J(X.filtroDeFala('o que tenho que fazer amanha', h)), { tipo: 'data', data: '2026-12-12' });
  assert.deepEqual(J(X.filtroDeFala('agenda de segunda', h)), { tipo: 'data', data: '2026-12-14' });
  assert.deepEqual(J(X.filtroDeFala('tarefas para dia 20', h)), { tipo: 'data', data: '2026-12-20' });
  assert.equal(X.filtroDeFala('tarefas atrasadas', h).tipo, 'atrasadas');
  assert.equal(X.filtroDeFala('tarefas urgentes', h).tipo, 'urgentes');
  assert.equal(X.filtroDeFala('o que tenho esta semana', h).tipo, 'intervalo');
  assert.deepEqual(J(interpretar('Tarefas de amanhã')), { acao: 'ver', lista: 'tarefas', filtro: { tipo: 'data', data: '2026-12-12' } });
});

test('voz: "tenho que fazer ... amanhã" é anotar, não consultar; "adicionar" não vira "adiar"', () => {
  assert.deepEqual(J(interpretar('Tenho que fazer o relatório amanhã')), { acao: 'add', lista: 'tarefas', itens: ['Fazer o relatório amanhã'] });
  assert.equal(interpretar('Adicionar leite à lista de compras').acao, 'add');
  assert.deepEqual(J(interpretar('Adiar preparar a reunião para segunda às 10h')), { acao: 'adiar', lista: 'tarefas', alvo: 'Preparar a reunião', prazo: { data: '2026-12-14', hora: '10:00' } });
  assert.deepEqual(J(interpretar('Agendar dentista sexta às 15h')), { acao: 'add', lista: 'tarefas', itens: ['Dentista sexta às 15h'] });
});

test('notas: anotar com prazo grava data, hora e repetição; mesma tarefa em outra data não é repetida', async () => {
  const a = ambiente();
  const r = await a.N.executar({ acao: 'add', lista: 'tarefas', itens: ['Ligar para a escola amanhã às 14h', 'Tomar vitamina todo dia às 8h'] });
  assert.match(r, /Anotei na agenda: Ligar para a escola \(amanhã às 14:00\); Tomar vitamina \(amanhã às 08:00, todo dia\)\. 2 tarefas pendentes\./);
  const e = [...a.db.values()].find((x) => x.texto === 'Ligar para a escola');
  assert.deepEqual([e.data, e.hora, e.repete], ['2026-12-12', '14:00', '']);
  await a.N.executar({ acao: 'add', lista: 'tarefas', itens: ['Ligar para a escola dia 20'] });
  assert.equal([...a.db.values()].filter((x) => x.texto === 'Ligar para a escola').length, 2);
  assert.match(await a.N.executar({ acao: 'add', lista: 'tarefas', itens: ['Ligar para a escola amanhã'] }), /Já está na lista/);
});

test('notas: compras não ganham prazo (o texto fica como veio)', async () => {
  const a = ambiente();
  await a.N.executar({ acao: 'add', lista: 'compras', itens: ['Pão amanhã'] });
  const e = [...a.db.values()][0];
  assert.deepEqual([e.texto, e.data], ['Pão amanhã', '']);
});

test('notas: lista agrupada por prazo e consultas filtradas', async () => {
  const a = ambiente();
  const poe = (id, texto, x) => a.db.set(id, { id, texto, lista: 'tarefas', feito: false, criado: Number(id.slice(1)), data: '', hora: '', repete: '', prioridade: '', ...x });
  poe('x1', 'Pagar a luz', { data: '2026-12-09' }); poe('x2', 'Reunião', { data: '2026-12-11', hora: '18:00' }); poe('x3', 'Consulta', { data: '2026-12-11', hora: '19:00', prioridade: 'alta' });
  poe('x4', 'Escola', { data: '2026-12-12', hora: '14:00' }); poe('x5', 'Viagem', { data: '2027-01-05' }); poe('x6', 'Arrumar gaveta', {}); poe('x7', 'Relatório', { data: '2026-12-15' });
  const tudo = await a.N.executar({ acao: 'ver', lista: 'tarefas' });
  assert.match(tudo, /Tarefas por fazer \(7\):/);
  assert.match(tudo, /Atrasadas \(1\):\n- Pagar a luz \(qua 09\/12\)/);
  assert.match(tudo, /Hoje \(2\):\n- Reunião \(hoje às 18:00\)\n- Consulta \(hoje às 19:00, urgente\)/);
  assert.match(tudo, /Amanhã \(1\):\n- Escola \(amanhã às 14:00\)/);
  assert.match(tudo, /Esta semana \(1\):\n- Relatório/);
  assert.match(tudo, /Mais adiante \(1\):\n- Viagem/);
  assert.match(tudo, /Sem data \(1\):\n- Arrumar gaveta/);
  assert.match(await a.N.executar({ acao: 'ver', lista: 'tarefas', filtro: { tipo: 'atrasadas' } }), /Tarefas atrasadas \(1\):\n- Pagar a luz/);
  assert.match(await a.N.executar({ acao: 'ver', lista: 'tarefas', filtro: { tipo: 'urgentes' } }), /Tarefas urgentes \(1\):\n- Consulta/);
  assert.equal(await a.N.executar({ acao: 'ver', lista: 'tarefas', filtro: { tipo: 'data', data: '2026-12-13' } }), 'Não há tarefas para dom 13/12.');
});

test('notas: concluir tarefa recorrente leva para a próxima data; reabrir volta', async () => {
  const a = ambiente();
  a.db.set('v1', { id: 'v1', texto: 'Vitamina', lista: 'tarefas', feito: false, criado: 1, data: '2026-12-11', hora: '08:00', repete: 'diaria', prioridade: '' });
  const r = await a.N.executar({ acao: 'feito', lista: 'tarefas', alvo: 'vitamina' });
  assert.match(r, /Vitamina \(próxima: amanhã às 08:00\)/);
  assert.deepEqual([a.db.get('v1').data, a.db.get('v1').feito], ['2026-12-12', false]);
  await a.N._editar('v1', { data: '2026-12-20' });
  assert.equal(a.db.get('v1').data, '2026-12-20');
});

test('notas: adiar por voz muda data e hora só da tarefa pedida', async () => {
  const a = ambiente();
  a.db.set('t1', { id: 't1', texto: 'Preparar a reunião', lista: 'tarefas', feito: false, criado: 1, data: '2026-12-11', hora: '09:00', repete: '', prioridade: '' });
  a.db.set('t2', { id: 't2', texto: 'Outra', lista: 'tarefas', feito: false, criado: 2, data: '2026-12-11', hora: '', repete: '', prioridade: '' });
  const r = await a.N.executar({ acao: 'adiar', lista: 'tarefas', alvo: 'Preparar a reunião', prazo: { data: '2026-12-14', hora: '10:00' } });
  assert.match(r, /Adiei: Preparar a reunião \(seg 14\/12 às 10:00\)/);
  assert.deepEqual([a.db.get('t1').data, a.db.get('t1').hora, a.db.get('t2').data], ['2026-12-14', '10:00', '2026-12-11']);
  assert.match(await a.N.executar({ acao: 'adiar', lista: 'tarefas', alvo: 'inexistente', prazo: { data: '2026-12-14', hora: '' } }), /Não achei/);
});

test('notas: itens antigos (sem campos novos) continuam funcionando', async () => {
  const a = ambiente(); a.semear(2);
  const txt = await a.N.executar({ acao: 'ver', lista: 'tarefas' });
  assert.match(txt, /Sem data \(2\):\n- Item 0\n- Item 1/);
});

// ---------------------------------------------------------------- etiquetas (#cras) e detalhes
test('etiquetas: #tag sai do texto e convive com prazo e urgência', () => {
  assert.deepEqual(prazo('Ligar para a escola amanhã às 14h #cras'), { texto: 'Ligar para a escola', data: '2026-12-12', hora: '14:00', repete: '', prioridade: '', etiquetas: 'cras' });
  const r = prazo('#anona Revisar o relatório #CRAS sexta !');
  assert.equal(r.texto, 'Revisar o relatório'); assert.equal(r.etiquetas, 'anona cras'); assert.equal(r.prioridade, 'alta'); assert.equal(r.data, '2026-12-18');
  assert.equal(prazo('Pagar a luz').etiquetas, undefined);   // sem etiqueta, nada muda no resultado
});

test('etiquetas: normalização (minúsculas, sem repetir, no máximo 3, só letras/números)', () => {
  const n = X.normalizarTags;
  assert.equal(n('#CRAS #cras #Anona, saúde; extra'), 'cras anona saúde');
  assert.equal(n('#a #1 ok'), 'ok');   // muito curta ou começando por número não vale
  assert.equal(n(''), '');
  assert.equal(n(undefined), '');
});

test('etiquetas: "#" no meio de palavra ou valor não vira etiqueta', () => {
  assert.equal(prazo('Pagar boleto C#3 amanhã').etiquetas, undefined);
  assert.equal(prazo('Ligar para a escola amanhã').data, '2026-12-12');
});

test('etiquetas e detalhes: salvam, editam e voltam do Firestore', async () => {
  const a = ambiente();
  await a.N.executar({ acao: 'add', lista: 'tarefas', itens: ['Reunião da rede amanhã às 9h #cras'] });
  let it = a.db.get([...a.db.keys()][0]);
  assert.equal(it.texto, 'Reunião da rede'); assert.equal(it.etiquetas, 'cras'); assert.equal(it.data, '2026-12-12');
  await a.N._editar(it.id, { detalhes: '  Sala 2\nlevar a lista de presença  ', etiquetas: '#cras #scfv #idosos #extra' });
  it = a.db.get(it.id);
  assert.equal(it.detalhes, 'Sala 2\nlevar a lista de presença'); assert.equal(it.etiquetas, 'cras scfv idosos');
});

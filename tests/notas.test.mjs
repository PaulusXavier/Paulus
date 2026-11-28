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
  const campos = (o) => ({ texto: { stringValue: o.texto }, lista: { stringValue: o.lista }, feito: { booleanValue: !!o.feito }, criado: { integerValue: String(o.criado) } });
  const ler = (id, f) => ({ id, texto: f.texto.stringValue, lista: f.lista.stringValue, feito: !!(f.feito || {}).booleanValue, criado: Number(f.criado.integerValue) });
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
        if (w.updateMask) { if (!db.has(id)) return { code: 5 }; db.get(id).feito = !!w.update.fields.feito.booleanValue; return {}; }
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
    if (m === 'PATCH') { const f = corpo.fields; if (String(url).includes('updateMask')) { if (!db.has(id)) return resp(404); if (f.feito) db.get(id).feito = !!f.feito.booleanValue; if (f.texto) db.get(id).texto = f.texto.stringValue; } else db.set(id, ler(id, f)); return resp(200); }
    return resp(200);
  };
  const sb = { window: { PaulusSessao: { firebase: true, token: () => `${b64({ alg: 'none' })}.${b64({ aud: 'p', user_id: 'u1' })}.x` } }, fetch: fetchSim, atob, setTimeout, clearTimeout };
  vm.runInNewContext(readFileSync(new URL('../console/notas.js', import.meta.url), 'utf8'), sb);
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

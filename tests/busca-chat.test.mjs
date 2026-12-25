// Busca por pessoa, curso e dado do cadastro DIRETO NO CHAT (shared/busca-chat.mjs). Planilha de mentira no molde do CAS; nenhum nome é real.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { buscaChatResponder, buscaChatResponderIndice, buscaChatPedido, buscaChatFontes, buscaChatBaixarPedido } from '../shared/busca-chat.mjs';
import * as cc from '../shared/consulta-cadastro.mjs';
import { juntar } from '../scripts/build.mjs';

const tsv = (linhas) => linhas.map((l) => l.join('\t')).join('\n');
const resp = tsv([['CADASTRO DO RESPONSÁVEL'], [], ['responsaveis', 'contato_responsavel', 'num_documento', 'dt_nasc', 'genero', 'renda_familiar'],
  ['Ana Pereira Lima', '95 99999-0001', '111.111.111-11', '45000', 'FEMININO', 'ATÉ 1 SM'],
  ['Bruno Costa Rocha', '95 99999-0002', '222.222.222-22', '29351', 'MASCULINO', '2 SM'],
  ['Ana Souza Mendes', '95 99999-0003', '444.444.444-44', '30000', 'FEMININO', '3 SM']]);
const dep = tsv([[], [], ['responsavel', 'dependentes', 'dependente', 'num_documento', 'genero', 'data_nasc', 'idade', 'Bairro', 'nome_escola'],
  ['ANA  PEREIRA LIMA', 'Sim', 'Caio Pereira Lima', '333.333.333-33', 'MASCULINO', '42065', '11 ANOS', 'PRICUMÃ', 'Escola Um'],
  ['Ana Pereira Lima', 'Sim', 'Duda Pereira Lima', '', 'FEMININO', '43342', '08 ANOS ', 'Pricumã', 'Escola Um'],
  ['Ana Souza Mendes', 'Sim', 'João Barros Neto', '555.555.555-55', 'MASCULINO', '44000', '06 ANOS', 'JOÃO DE BARRO', 'Escola Dois']]);
const ofi = tsv([[], ['', '', '', 'TOTAIS', 'Manhã: 1 | Tarde: 1 | Noite: 2', 'Cursando: 3'], ['responsavel', 'dependentes', 'nome', 'atividade_situacao', 'horario', 'bale_I', 'jiu_jitsu'],
  ['Ana Pereira Lima', 'Sim', 'Caio Pereira Lima', 'JIU-JITSU', 'TARDE', '', 'cursando'],
  ['Ana Pereira Lima', 'Sim', 'Duda Pereira Lima', 'BALÉ I', 'TARDE ', 'CURSANDO', ''],
  ['Bruno Costa Rocha', 'Não', '', 'JIU-JITSU', 'NOITE', '', 'concluido']]);
const folhas = [{ nome: 'responsavel', texto: resp }, { nome: 'dependentes', texto: dep }, { nome: 'dpse_oficinas', texto: ofi }];
const doc = () => ({ nome: 'cad.xlsx', texto: resp, folhas });

test('leitura: as abas viram fontes e a data em série volta a ser número', () => {
  const f = buscaChatFontes(doc());
  assert.equal(f.length, 1); assert.equal(f[0].abas.length, 3);
  assert.equal(f[0].abas[0].linhas[3][3], 45000);
  assert.equal(buscaChatFontes({ nome: 'x.csv', texto: 'a,b\n1,2' }).length, 0);
});

test('vários arquivos anexados: usa as abas de cada um (campo "arquivos")', () => {
  const d = { nome: 'a.xlsx, b.csv', texto: '=== a.xlsx ===\n...', arquivos: [{ nome: 'a.xlsx', texto: resp, folhas }, { nome: 'b.csv', texto: 'x,y\n1,2' }] };
  const r = buscaChatResponder('ficha de Bruno Costa Rocha', d);
  assert.match(r.texto, /Bruno Costa Rocha/);
});

test('nome inteiro abre a ficha com dados, família e cursos', () => {
  const r = buscaChatResponder('Ana Pereira Lima', doc());
  assert.equal(r.tipo, 'consulta'); assert.equal(r.sensivel, true); assert.equal(r.pergunta, '');
  assert.match(r.texto, /Ana Pereira Lima — Responsável/);
  assert.match(r.texto, /contato_responsavel: 95 99999-0001/);
  assert.match(r.texto, /Família: .*Caio Pereira Lima \(dependente\)/);
  assert.match(r.texto, /Cursos: .*Jiu-jitsu — Cursando/);
  assert.match(r.texto, /15\/03\/2023|nascimento|dt_nasc: 15\/03\/2023/i);
});

test('só o primeiro nome lista os homônimos e sugere a ficha de cada um', () => {
  const r = buscaChatResponder('buscar ana', doc());
  assert.match(r.texto, /2 pessoa\(s\)/);
  assert.match(r.texto, /Ana Pereira Lima/); assert.match(r.texto, /Ana Souza Mendes/);
  assert.ok(r.sugestoes.includes('ficha de Ana Souza Mendes'));
});

test('"buscar no cadastro", "ficha de" e "quem é" encontram a pessoa; acento e caixa não importam', () => {
  ['buscar no cadastro BRUNO costa', 'ficha de Bruno Costa Rocha', 'quem é bruno rocha', 'procure a ficha da bruno', 'por favor, ver dados de Bruno Costa'].forEach((q) => {
    const r = buscaChatResponder(q, doc());
    assert.ok(r, q); assert.match(r.texto, /Bruno Costa Rocha/, q);
  });
  assert.equal(buscaChatPedido('buscar no cadastro maria'), 'maria');
  assert.equal(buscaChatPedido('ficha de Maria Souza'), 'Maria Souza');
  assert.equal(buscaChatPedido('qual a capital do Brasil'), null);
});

test('CPF com ou sem máscara acha a pessoa', () => {
  assert.match(buscaChatResponder('cpf 222.222.222-22', doc()).texto, /Bruno Costa Rocha/);
  assert.match(buscaChatResponder('cpf 22222222222', doc()).texto, /Bruno Costa Rocha/);
});

test('um dado só: telefone, bairro, idade e cursos de uma pessoa', () => {
  const t = buscaChatResponder('qual o telefone da Bruno Costa Rocha?', doc());
  assert.match(t.texto, /contato_responsavel: 95 99999-0002/); assert.doesNotMatch(t.texto, /genero/);
  const b = buscaChatResponder('bairro do Caio Pereira Lima', doc());
  assert.match(b.texto, /Bairro: PRICUMÃ/i);
  const c = buscaChatResponder('cursos da Duda Pereira Lima', doc());
  assert.match(c.texto, /Balé I — Cursando/);
});

test('telefone de nome repetido pede o nome completo em vez de chutar', () => {
  const r = buscaChatResponder('telefone da ana', doc());
  assert.match(r.texto, /2 pessoas/); assert.match(r.texto, /Ana Souza Mendes/);
});

test('curso: lista os cursos e abre um curso com os participantes', () => {
  assert.match(buscaChatResponder('cursos', doc()).texto, /2 curso\(s\)/);
  const r = buscaChatResponder('curso jiu-jitsu', doc());
  assert.match(r.texto, /Jiu-jitsu: 2 participante\(s\)/); assert.match(r.texto, /Caio Pereira Lima — Cursando/); assert.match(r.texto, /Bruno Costa Rocha — Concluído/);
});

test('coluna + valor: bairro lista quem mora lá', () => {
  ['bairro pricumã', 'quem mora no bairro pricuma', 'buscar bairro pricumã'].forEach((q) => {
    const r = buscaChatResponder(q, doc());
    assert.ok(r, q); assert.match(r.texto, /3 pessoa\(s\) — PRICUMÃ/i); assert.match(r.texto, /Caio Pereira Lima/); assert.match(r.texto, /Ana Pereira Lima/);   // a mãe entra: o bairro é da família
  });
});

test('lista por coluna com valor parecido com nome não vira ficha de outra pessoa', () => {
  const r = buscaChatResponder('quem mora no bairro joão de barro', doc());
  assert.match(r.texto, /2 pessoa\(s\) — JOÃO DE BARRO/); assert.match(r.texto, /João Barros Neto/);
});

test('busca que não acha diz isso e ensina; nome solto que não existe segue o fluxo', () => {
  assert.match(buscaChatResponder('buscar zzzxyz', doc()).texto, /Não achei “zzzxyz”/);
  assert.equal(buscaChatResponder('zzzxyz', doc()), null);
});

test('não sequestra conversa, gráfico, conta nem planilha sem abas', () => {
  ['oi', 'obrigado', 'bom dia', 'o que é o PAIF?', 'gráfico de barras por bairro', 'quantos dependentes tem', 'média de idade', 'dados de renda'].forEach((q) => assert.equal(buscaChatResponder(q, doc()), null, q));
  assert.equal(buscaChatResponder('ficha de Ana Pereira Lima', { nome: 'x.csv', texto: 'nome,idade\nAna,30' }), null);
  assert.equal(buscaChatResponder('ficha de Ana Pereira Lima', null), null);
});

test('integração: o chat responde sem rede, sem IA e fora do histórico; "aba X" e gráficos seguem o caminho de sempre', async () => {
  let chamadas = 0;
  const sandbox = { self: {}, fetch: async () => { chamadas++; throw new Error('não deve haver rede'); }, TextDecoder, AbortController, setTimeout, clearTimeout, navigator: { onLine: true } };
  vm.runInNewContext(juntar(), sandbox);
  const P = sandbox.self.Paulus;
  const r = await P.perguntar('buscar no cadastro bruno costa', { documento: doc() });
  assert.equal(r.tipo, 'consulta'); assert.equal(r.sensivel, true); assert.equal(r.pergunta, '');
  assert.match(r.texto, /Bruno Costa Rocha/);
  const t = await P.perguntar('telefone do Caio Pereira Lima', { documento: doc() });
  assert.match(t.texto, /95 99999-0001/);
  const g = await P.perguntar('gráfico de barras por bairro', { documento: doc() });
  assert.notEqual(g.busca, true);
  assert.equal(chamadas, 0);
});


// ---------------------------------------------------------------- tudo o que a aba Buscar faz, agora também no chat
const indice = () => cc.ccIndexar(buscaChatFontes(doc()));

test('a resposta traz os dados para baixar e abrir, sem pôr o índice no JSON nem no histórico', () => {
  const r = buscaChatResponder('ficha de Ana Pereira Lima', doc());
  assert.equal(r.cadastro.tipo, 'ficha'); assert.equal(r.cadastro.nome, 'Ana Pereira Lima');
  assert.ok(r.indice && r.indice.pessoas.size > 0, 'índice acompanha a resposta');
  assert.doesNotMatch(JSON.stringify(r), /indice|resultado|fontesBusca/, 'nada pesado vai para o JSON');
  assert.ok(Array.isArray(r.fontesBusca) && r.fontesBusca[0].abas.length === 3, 'fontes para a aba adotar');
  const pedidos = r.cadastro.itens.map((i) => i.pedido);
  assert.ok(pedidos.includes('ficha de Caio Pereira Lima'), 'família clicável');
  assert.ok(pedidos.includes('curso Jiu-jitsu'), 'curso clicável');
});

test('curso e lista também vêm com itens clicáveis e a lista completa para o arquivo', () => {
  const c = buscaChatResponder('curso jiu-jitsu', doc());
  assert.equal(c.cadastro.tipo, 'curso'); assert.ok(c.cadastro.chave);
  assert.ok(c.cadastro.itens.some((i) => i.pedido === 'ficha de Bruno Costa Rocha'));
  const l = buscaChatResponder('bairro pricumã', doc());
  assert.equal(l.cadastro.tipo, 'lista'); assert.equal(l.resultado.pessoas.length, 3);
  const a = buscaChatResponder('buscar ana', doc());
  assert.equal(a.cadastro.tipo, 'lista'); assert.equal(a.resultado.pessoas.length, 2);
  const abas = cc.ccListaAbas(a.resultado, {});
  assert.equal(abas[0].linhas.length, 2);
  const cs = buscaChatResponder('cursos', doc());
  assert.equal(cs.cadastro.tipo, 'lista'); assert.ok(cs.cadastro.itens.every((i) => /^curso /.test(i.pedido)));
});

test('lista grande: o texto mostra 15, o arquivo leva todos', () => {
  const linhas = [['CADASTRO DO RESPONSÁVEL'], [], ['responsaveis', 'contato_responsavel', 'num_documento', 'dt_nasc', 'genero', 'renda_familiar']];
  for (let i = 0; i < 40; i++) linhas.push(['Marta Souza ' + String.fromCharCode(65 + (i % 26)) + String.fromCharCode(97 + Math.floor(i / 26)) + 'x', '95 98888-' + String(1000 + i), String(10000000000 + i), '40000', 'FEMININO', '1 SM']);
  const d = { nome: 'g.xlsx', texto: 'x', folhas: [{ nome: 'responsavel', texto: tsv(linhas) }] };
  const r = buscaChatResponder('buscar marta', d);
  assert.match(r.texto, /40 pessoa\(s\)/); assert.match(r.texto, /mostrando 15/); assert.match(r.texto, /lista inteira vai no PDF/);
  assert.equal(r.resultado.pessoas.length, 40); assert.equal(r.cadastro.itens.length, 15);
});

test('índice pronto (planilhas da aba): pedido explícito responde, nome solto só no modo normal, conversa passa', () => {
  const ind = indice();
  assert.match(buscaChatResponderIndice('ficha de Bruno Costa Rocha', ind, { estrito: true }).texto, /Bruno Costa Rocha/);
  assert.match(buscaChatResponderIndice('cpf 222.222.222-22', ind, { estrito: true }).texto, /Bruno Costa Rocha/);
  assert.match(buscaChatResponderIndice('curso jiu-jitsu', ind, { estrito: true }).texto, /Jiu-jitsu/);
  assert.match(buscaChatResponderIndice('bairro pricumã', ind, { estrito: true }).texto, /3 pessoa\(s\)/);
  assert.equal(buscaChatResponderIndice('Bruno Costa Rocha', ind, { estrito: true }), null);
  assert.match(buscaChatResponderIndice('Bruno Costa Rocha', ind, {}).texto, /Bruno Costa Rocha/);
  ['oi', 'bom dia', 'gráfico de barras por bairro', 'quantos dependentes tem'].forEach((q) => assert.equal(buscaChatResponderIndice(q, ind, {}), null, q));
  assert.equal(buscaChatResponderIndice('ficha de Ana', null, {}), null);
});

test('"baixar em pdf/planilha/csv" com opções escritas', () => {
  assert.deepEqual(buscaChatBaixarPedido('baixar em pdf'), { formato: 'pdf', op: {} });
  assert.deepEqual(buscaChatBaixarPedido('Gerar PDF sem CPF e sem telefone'), { formato: 'pdf', op: { cpf: false, contato: false } });
  assert.deepEqual(buscaChatBaixarPedido('por favor, exportar planilha com cpf'), { formato: 'xlsx', op: { cpf: true } });
  assert.deepEqual(buscaChatBaixarPedido('baixar csv'), { formato: 'csv', op: {} });
  assert.deepEqual(buscaChatBaixarPedido('baixar a ficha resumida em pdf'), { formato: 'pdf', op: { completa: false } });
  ['ficha de Ana', 'o que é um pdf?', 'qual a capital do Brasil', 'pdf', 'baixar'].forEach((q) => assert.equal(buscaChatBaixarPedido(q), null, q));
});

test('integração: planilhas lidas na aba respondem no chat sem anexo, sem IA, sem rede e fora do histórico', async () => {
  let chamadas = 0;
  const sandbox = { self: {}, fetch: async () => { chamadas++; throw new Error('não deve haver rede'); }, TextDecoder, AbortController, setTimeout, clearTimeout, navigator: { onLine: true } };
  vm.runInNewContext(juntar(), sandbox);
  const P = sandbox.self.Paulus;
  assert.equal(typeof P.cadastroBusca.chat, 'function'); assert.equal(typeof P.cadastroBusca.baixarPedido, 'function');
  const ind = P.cadastroBusca.indexar(buscaChatFontes(doc()));
  const r = await P.perguntar('ficha de Bruno Costa Rocha', { cadastroIndice: ind });
  assert.equal(r.tipo, 'consulta'); assert.equal(r.sensivel, true); assert.equal(r.pergunta, ''); assert.equal(r.cadastro.tipo, 'ficha');
  const n = await P.perguntar('Bruno Costa Rocha', { cadastroIndice: ind });
  assert.equal(n.tipo, 'consulta'); assert.match(n.texto, /Bruno Costa Rocha/);
  const c = await P.perguntar('curso jiu-jitsu', { cadastroIndice: ind });
  assert.equal(c.cadastro.tipo, 'curso');
  // com planilha anexada ao chat, vale a anexada; gráfico segue o caminho de sempre
  const g = await P.perguntar('gráfico de barras por bairro', { cadastroIndice: ind });
  assert.notEqual(g.busca, true);
  assert.equal(chamadas, 0);
});

// ---------------------------------------------------------------- botões do chat (console/ferramentas.js) com um DOM de mentira
function ambienteBotoes() {
  const baixados = [], avisos = [], enviados = [];
  const el = (tag) => { const e = { tag, children: [], attrs: {}, listeners: {}, className: '', textContent: '', checked: false, disabled: false,
    appendChild(f) { this.children.push(f); return f; }, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(k, f) { this.listeners[k] = f; }, click() { baixados.push(this.download); }, remove() {} }; return e; };
  const doc2 = { readyState: 'complete', getElementById: () => null, addEventListener() {}, createElement: el, createTextNode: (t) => ({ textContent: t, children: [] }), body: { appendChild() {} }, head: { appendChild() {} } };
  const win = { document: doc2, Paulus: { cadastroBusca: Object.assign({}, cc.cadastroBuscaApi || {}), }, PaulusConsole: { aviso: (t) => avisos.push(t), enviar: (t) => enviados.push(t), ocupado: () => false } };
  const api = { indexar: cc.ccIndexar, pessoas: cc.ccBuscarPessoas, cursos: cc.ccBuscarCursos, campo: cc.ccBuscarCampo, comando: cc.ccComando, ficha: cc.ccFicha, fichaAoa: cc.ccFichaAoa, fichaTexto: cc.ccFichaTexto, curso: cc.ccCurso, cursoAbas: cc.ccCursoAbas, cursoTexto: cc.ccCursoTexto, resumoTexto: cc.ccResumoTexto, fichaPdf: cc.ccFichaPdf, cursoPdf: cc.ccCursoPdf, listaPdf: cc.ccListaPdf, listaAbas: cc.ccListaAbas, baixarPedido: buscaChatBaixarPedido };
  win.Paulus.cadastroBusca = api;
  const ctx = vm.createContext({ window: win, document: doc2, console, setTimeout: () => 0, Blob, URL: { createObjectURL: (b) => { baixados.push(b); return 'blob:teste'; }, revokeObjectURL() {} }, Object, Array, JSON, Math, String, Number, Promise, Error });
  vm.runInContext(readFileSync(new URL('../console/ferramentas.js', import.meta.url), 'utf8'), ctx);
  return { F: win.PaulusFerramentas, baixados, avisos, enviados };
}
const todos = (e, acc = []) => { acc.push(e); (e.children || []).forEach((f) => todos(f, acc)); return acc; };

test('barra do chat: nomes clicáveis, cinco botões e as opções de PDF', () => {
  const { F, enviados } = ambienteBotoes();
  const r = buscaChatResponder('ficha de Ana Pereira Lima', doc());
  const barra = F.buscaBarra(r);
  const botoes = todos(barra).filter((e) => e.tag === 'button');
  const rotulos = botoes.map((b) => b.textContent);
  assert.ok(rotulos.includes('⤓ PDF') && rotulos.includes('⤓ Planilha (.xlsx)') && rotulos.includes('⤓ .csv') && rotulos.includes('Copiar texto') && rotulos.includes('Abrir na aba Buscar'), rotulos.join('|'));
  const caio = botoes.find((b) => /^Caio Pereira Lima/.test(b.textContent));
  caio.listeners.click();
  assert.deepEqual(enviados, ['ficha de Caio Pereira Lima']);
  const caixas = todos(barra).filter((e) => e.tag === 'input');
  assert.equal(caixas.length, 3, 'ficha completa, CPF e contato');
  assert.ok(todos(barra).some((e) => /baixar em pdf sem cpf/.test(e.textContent || '')));
});

test('barra do chat: curso e lista oferecem as opções certas (sem "ficha completa")', () => {
  const { F } = ambienteBotoes();
  const c = F.buscaBarra(buscaChatResponder('curso jiu-jitsu', doc()));
  assert.equal(todos(c).filter((e) => e.tag === 'input').length, 2);
  const l = F.buscaBarra(buscaChatResponder('buscar ana', doc()));
  assert.equal(todos(l).filter((e) => e.tag === 'input').length, 2);
  assert.equal(F.buscaBarra({ texto: 'x' }), null, 'sem dados de cadastro, sem barra');
});

test('baixar .csv e .xlsx a partir da resposta; CPF e contato respeitam o que foi escrito', async () => {
  const { F, baixados, avisos } = ambienteBotoes();
  const r = buscaChatResponder('buscar ana', doc());
  const T = F._teste, m = T.buModeloChat(r);
  assert.equal(m.base, 'Busca - ana');
  T.buBaixarModelo(m, 'csv', null, { cpf: true, contato: true });
  const csvComCpf = await baixados[0].text();
  assert.match(csvComCpf, /CPF \/ documento/); assert.match(csvComCpf, /111\.111\.111-11/);
  T.buBaixarModelo(m, 'csv', null, { cpf: false, contato: true });
  const csvSemCpf = await baixados[2].text();
  assert.doesNotMatch(csvSemCpf, /CPF|111\.111\.111-11/);
  assert.ok(avisos.some((a) => /\.csv gerado neste aparelho/.test(a)));
});

test('"baixar em pdf sem cpf" escrito no chat usa o último resultado e só vale para aquele download', async () => {
  const { F, baixados } = ambienteBotoes();
  const r = buscaChatResponder('buscar ana', doc());
  assert.equal(F.buscaBaixarTexto(r, 'baixar csv sem cpf'), true);
  const csv = await baixados[0].text();
  assert.doesNotMatch(csv, /CPF|111\.111\.111-11/);
  assert.equal(F._teste.buEstado().opPdf.cpf, true, 'as caixas marcadas não mudaram');
  assert.equal(F.buscaBaixarTexto(r, 'o que é um pdf?'), false);
  assert.equal(F.buscaBaixarTexto({ texto: 'x' }, 'baixar csv'), false);
});

test('a aba passa a ter as planilhas que o chat leu (só se estiver vazia) e o chat usa as da aba', () => {
  const { F } = ambienteBotoes();
  assert.equal(F.buscaTemPlanilhas(), false); assert.equal(F.buscaIndice(), null);
  const r = buscaChatResponder('ficha de Ana Pereira Lima', doc());
  F.buscaBarra(r);
  assert.equal(F.buscaTemPlanilhas(), true);
  assert.equal(F.buscaIndice(), r.indice);
  const outra = buscaChatResponder('ficha de Bruno Costa Rocha', { nome: 'outra.xlsx', texto: 'x', folhas });
  F.buscaBarra(outra);
  assert.equal(F.buscaIndice(), r.indice, 'não troca as planilhas que já estavam na aba');
});

test('console: passa o índice da aba ao Paulus, desenha a barra e liga "baixar em pdf"', () => {
  const con = readFileSync(new URL('../console/console.js', import.meta.url), 'utf8');
  assert.match(con, /cadastroIndice: \(!querPdf && !docAtivo && FT && FT\.buscaIndice\) \? FT\.buscaIndice\(\) : null/);
  assert.match(con, /FT\.buscaTemPlanilhas && FT\.buscaTemPlanilhas\(\)/);
  assert.match(con, /window\.PaulusFerramentas\.buscaBarra\(r\)/);
  assert.match(con, /FTb\.buscaBaixarTexto\(ub, texto\)/);
});

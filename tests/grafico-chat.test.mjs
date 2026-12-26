// Habilidades da Central de Gráficos no CHAT (shared/grafico-chat.mjs + console/ferramentas.js): aparência em português, ajuste do último gráfico, panorama,
// resumo das colunas, comandos escritos (PNG, relatório em PDF, receitas) e a ligação com o app. Tabela de mentira; nenhum nome é real.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { graficoChatLer, graficoChatPreparar, graficoChatMesclar, graficoChatResponder, graficoChatComando, graficoChatPerfil, graficoChatPanorama, graficoChatResumoTexto } from '../shared/grafico-chat.mjs';
import { graficoDesenhar } from '../shared/grafico-cadeia.mjs';
import { tabelaLimpar } from '../shared/tabela-limpa.mjs';
import { aparenciaLer } from '../shared/grafico-aparencia.mjs';
import { juntar } from '../scripts/build.mjs';

const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const nomes = ['Ana', 'Bruno', 'Camila', 'Daniel', 'Eduarda', 'Fábio', 'Gabi', 'Hugo', 'Ines', 'João', 'Lia', 'Marco', 'Nara', 'Otto', 'Paula', 'Quim', 'Rita', 'Saulo', 'Tati', 'Ugo', 'Vera', 'Wilson', 'Xuxa', 'Yara'];
const deps = ['Tecnologia', 'Vendas', 'RH', 'Financeiro'], bairros = ['Centro', 'Pricumã', 'Caçari', 'Mecejana', 'Treze de Setembro', 'Asa Branca'];
const cab = 'ID\tNome\tDepartamento\tStatus\tData de Cadastro\tIdade\tSalário\tBônus\tNota\tBairro';
const linhas = nomes.map((n, i) => [i + 1, n + ' Silva', deps[i % 4], i % 3 === 0 ? 'Inativo' : 'Ativo', 45672 + i * 9, 25 + (i * 7) % 30, 3000 + i * 500, 2800 + i * 430, 1 + (i * 2) % 5, bairros[i % 6]].join('\t'));
const TXT = [cab, ...linhas].join('\n');
const tab = tabelaLimpar(TXT).texto;
const des = (p) => graficoDesenhar(p, tab);
const QUENTE = /b5452a/i;   // primeira cor da paleta "Tons quentes"

// ------------------------------------------------------------------ aparência em português
test('aparência em português vira a cláusula que o motor entende', () => {
  const casos = [
    ['gráfico de barras de Departamento em tons quentes', 'gráfico de barras de Departamento com aparência (paleta=quente)'],
    ['gráfico de barras de Departamento com cores frias', 'gráfico de barras de Departamento com aparência (paleta=frio)'],
    ['gráfico de pizza de Status para daltônicos', 'gráfico de pizza de Status com aparência (paleta=daltonismo)'],
    ['gráfico de barras de Departamento em escala de cinza', 'gráfico de barras de Departamento com aparência (paleta=cinza)'],
    ['histograma de Idade paleta pastel', 'histograma de Idade com aparência (paleta=pastel)'],
    ['gráfico de barras de Departamento com tema escuro e sem legenda', 'gráfico de barras de Departamento com aparência (legenda=não; tema=escuro)'],
    ['barras de Departamento do maior para o menor mostrando os valores, na horizontal', 'barras de Departamento com aparência (orientação=horizontal; ordem=valor; valores=sim)'],
    ['colunas de Status com eixo de 0 a 100 tamanho grande', 'colunas de Status com aparência (eixo=0 a 100; tamanho=grande)'],
    ['gráfico de barras de Departamento por ordem alfabética', 'gráfico de barras de Departamento com aparência (ordem=az)'],
    ['gráfico de barras de Departamento em alto contraste', 'gráfico de barras de Departamento com aparência (tema=alto-contraste)'],
    ['gráfico de barras de Departamento ocultando grupos com menos de 5 casos em tons frios', 'gráfico de barras de Departamento ocultando grupos com menos de 5 casos com aparência (paleta=frio)']
  ];
  for (const [entrada, saida] of casos) assert.equal(graficoChatPreparar(entrada), saida, entrada);
});

test('sem palavras de aparência (ou com a cláusula pronta) o pedido não muda; coluna com nome parecido não vira aparência', () => {
  for (const p of ['média de Salário por Departamento', 'gráfico de barras de Departamento', 'gráfico de barras de Frio', 'gráfico de barras de Cinza', 'histograma de Tema', 'gráfico de barras de Departamento top 10',
    'gráfico de barras de Departamento com aparência (paleta=suave; tema=escuro)']) assert.equal(graficoChatPreparar(p), p, p);
  assert.equal(graficoChatPreparar(''), '');
  assert.equal(graficoChatPreparar(null), '');
});

test('o gráfico muda de verdade: paleta, tema e orientação chegam ao desenho', () => {
  const base = des('gráfico de barras de Departamento'), quente = des(graficoChatPreparar('gráfico de barras de Departamento em tons quentes'));
  assert.ok(base && base.svg && quente && quente.svg);
  assert.ok(!QUENTE.test(base.svg) && QUENTE.test(quente.svg));
  const escuro = des(graficoChatPreparar('gráfico de barras de Departamento com tema escuro'));
  assert.ok(escuro.svg && escuro.svg !== base.svg);
  const hor = des(graficoChatPreparar('gráfico de barras de Departamento na horizontal'));
  assert.ok(hor.svg && hor.svg !== base.svg);
});

// ------------------------------------------------------------------ ajuste do último gráfico
const ULT = 'gráfico de barras de Departamento';
const resp = (t, ult) => graficoChatResponder(t, tab, { desenhar: des, ultimoPedido: ult });

test('"agora em tons quentes", "deixe horizontal", "volte ao padrão": refaz o último gráfico somando a aparência', () => {
  const a = resp('agora em tons quentes', ULT);
  assert.ok(a && a.svg && QUENTE.test(a.svg), 'quente');
  assert.equal(a.tipo, 'grafico'); assert.equal(a.pergunta, ''); assert.equal(a.sensivel, true);
  assert.match(a.texto, /^Refiz o gráfico anterior \(paleta tons quentes\)/);
  assert.equal(a.pedidoGrafico, ULT + ' com aparência (paleta=quente)');
  const b = resp('deixe horizontal', a.pedidoGrafico);
  assert.equal(b.pedidoGrafico, ULT + ' com aparência (paleta=quente; orientação=horizontal)');
  assert.match(b.texto, /barras na horizontal/); assert.ok(QUENTE.test(b.svg), 'a paleta anterior continua');
  const c = resp('volte ao padrão', b.pedidoGrafico);
  assert.equal(c.pedidoGrafico, ULT); assert.ok(!QUENTE.test(c.svg));
  assert.equal(resp('agora em tons frios, tema escuro e sem legenda', ULT).pedidoGrafico, ULT + ' com aparência (legenda=não; paleta=frio; tema=escuro)'.replace('legenda=não; paleta=frio', 'paleta=frio; legenda=não'));
});

test('o mesmo ajuste vale em frase com cara de conversa só se for de aparência; o resto segue o fluxo', () => {
  assert.equal(resp('agora em tons quentes', ''), null, 'sem gráfico anterior');
  assert.equal(resp('pizza em tons quentes', ULT), null, 'pedido novo, não ajuste');
  assert.equal(resp('maior', ULT), null); assert.equal(resp('claro', ULT), null); assert.equal(resp('bom dia', ULT), null);
  assert.equal(resp('tema escuro', ULT), null, '"tema escuro" sozinho é do aplicativo');
  const g = resp('tema escuro no gráfico', ULT);
  assert.ok(g && g.svg && /tema=escuro/.test(g.pedidoGrafico));
  assert.equal(resp('agora maior', ULT), null, '"maior" sozinho é tamanho do aplicativo');
  assert.equal(resp('deixe o gráfico maior', ULT).pedidoGrafico, ULT + ' com aparência (tamanho=grande)');
  assert.equal(resp('quero ver a média de salário por departamento', ULT), null);
});

test('mesclar: a aparência nova vale por cima da antiga e padrão/claro tiram o que estava', () => {
  const p1 = ULT + ' com aparência (paleta=quente; tema=escuro)';
  assert.equal(graficoChatMesclar(p1, { opcoes: { paleta: 'frio' } }), ULT + ' com aparência (paleta=frio; tema=escuro)');
  assert.equal(graficoChatMesclar(p1, { opcoes: { tema: 'claro' } }), ULT + ' com aparência (paleta=quente)');
  assert.equal(graficoChatMesclar(p1, { opcoes: { paleta: 'padrao' } }), ULT + ' com aparência (tema=escuro)');
  assert.equal(graficoChatMesclar(p1, { reset: true, opcoes: {} }), ULT);
  assert.equal(graficoChatMesclar(ULT + ' ocultando grupos com menos de 3 casos', { opcoes: {}, ocultar: 5 }), ULT + ' ocultando grupos com menos de 5 casos');
  assert.deepEqual(graficoChatLer('mostre os valores', true).opcoes, { valores: true });
  assert.equal(graficoChatLer('ocultando grupos com menos de 4 casos', true).ocultar, 4);
});

// ------------------------------------------------------------------ perfil, panorama e resumo
function carregar(extra) {
  const win = Object.assign({ localStorage: memoria() }, extra || {}); let cliques = 0; const baixados = [];
  const el = () => ({ style: {}, children: [], setAttribute() {}, appendChild(c) { this.children.push(c); return c; }, addEventListener() {}, remove() {}, querySelector() { return null; }, click() { cliques++; baixados.push(this.download); }, set textContent(v) { this._t = v; }, get textContent() { return this._t || ''; } });
  const doc = { readyState: 'complete', getElementById: () => null, addEventListener() {}, createElement: el, body: el(), head: el(), createTextNode: (t) => ({ t }) };
  const ctx = vm.createContext({ window: win, document: doc, console, Blob, setTimeout, clearTimeout, navigator: {}, URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} } });
  vm.runInContext(ler('console/ferramentas.js'), ctx);
  win.__cliques = () => cliques; win.__baixados = baixados;
  return win;
}
function memoria() { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, _m: m }; }
const comando = (t) => graficoChatComando(t);

test('perfil e panorama do chat são os mesmos do painel (mesmas colunas, tipos e ordem)', () => {
  const win = carregar(), T = win.PaulusFerramentas._teste;
  const a = graficoChatPerfil(tab), b = JSON.parse(JSON.stringify(T.gfPerfil(tab)));   // JSON: o painel roda em outro contexto do vm
  assert.equal(a.n, b.n); assert.equal(a.datas, b.datas);
  assert.deepEqual(a.cols.map((c) => [c.nome, c.tipo, c.pessoa, c.n, c.distintos, c.min, c.max]), b.cols.map((c) => [c.nome, c.tipo, c.pessoa, c.n, c.distintos, c.min, c.max]));
  const painel = JSON.parse(JSON.stringify(T.gfPanorama(T.gfPerfil(tab), 12))).map((x) => ({ tipo: x.t.r === 'Barras' ? 'barras' : x.t.r === 'Histograma' ? 'histograma' : 'linhas', coluna: x.a, topo: !!(x.o && x.o.top) }));
  assert.deepEqual(graficoChatPanorama(a, 12), painel);
  assert.equal(graficoChatResumoTexto(a), T.gfResumoTexto(b));
});

test('panorama: um gráfico por coluna que serve, sem a coluna de nome, com aparência e filtro do pedido', () => {
  const r = resp('panorama da tabela em tons frios', '');
  assert.ok(r && r.panorama && r.galeria.length === 8, 'oito gráficos (nove colunas que servem, menos o desenho repetido de ID/Idade)');
  assert.ok(r.galeria.every((g) => g.svg && g.pedido), 'todos desenhados');
  assert.ok(!r.galeria.some((g) => /Nome/.test(g.pedido)), 'sem a coluna de nome');
  assert.match(r.texto, /Panorama da tabela: 8 gráficos/); assert.match(r.texto, /Pulei o que saiu igual a outro gráfico: Idade/); assert.match(r.texto, /Ficaram de fora as colunas que identificam pessoas: Nome/);
  assert.match(r.texto, /paleta tons frios/); assert.equal(r.pedidoGrafico, 'panorama da tabela com aparência (paleta=frio)');
  assert.equal(r.pergunta, ''); assert.equal(r.sensivel, true); assert.ok(!r.svg);
  const f = resp('panorama da tabela onde Status = Ativo', '');
  assert.ok(f && f.galeria.length >= 1); assert.match(f.pedidoGrafico, /^panorama da tabela onde Status = Ativo/);
});

test('"agora em tons frios" depois de um panorama refaz o conjunto', () => {
  const p = resp('panorama da tabela', '');
  const r = resp('agora em tons frios', p.pedidoGrafico);
  assert.ok(r.panorama && r.galeria.length === p.galeria.length);
  assert.match(r.texto, /^Refiz o gráfico anterior \(paleta tons frios\)/); assert.equal(r.pedidoGrafico, 'panorama da tabela com aparência (paleta=frio)');
  const o = resp('ocultando grupos com menos de 2 casos', 'panorama da tabela');
  assert.ok(o === null || /ocultando grupos com menos de 2 casos/.test(o.pedidoGrafico || ''));
});

test('resumo das colunas: no aparelho, diz o que serve e o que fica de fora', () => {
  for (const q of ['resuma a planilha', 'quais colunas servem para gráfico?', 'resumo da tabela', 'descreva a tabela']) {
    const r = resp(q, '');
    assert.ok(r, q); assert.match(r.texto, /Resumo da tabela para gráficos/); assert.match(r.texto, /24 linhas · 10 colunas \(5 números, 1 data, 3 categorias\) · 1 coluna fora \(identifica pessoas\)/);
    assert.match(r.texto, /- Nome: identifica pessoas, fica de fora dos gráficos/); assert.match(r.texto, /- Departamento: categoria \(4 valores diferentes\)/); assert.match(r.texto, /- Idade: número \(de 25 a 54\)/);
  }
  assert.equal(graficoChatResumoTexto({ cols: [], n: 0 }), '');
});

// ------------------------------------------------------------------ comandos
test('comandos: baixar, copiar, ampliar, relatório em PDF e receitas', () => {
  const casos = [['baixar em png', { acao: 'png' }], ['baixar o gráfico em png em alta resolução', { acao: 'png4' }], ['baixar svg', { acao: 'svg' }], ['baixar csv do gráfico', { acao: 'csv' }],
    ['copiar o gráfico', { acao: 'copiar' }], ['ampliar o gráfico', { acao: 'ampliar' }], ['adicione ao relatório', { acao: 'relatorio-add', todos: false }], ['adicionar todos ao relatório', { acao: 'relatorio-add', todos: true }],
    ['gerar relatório em pdf', { acao: 'relatorio-gerar', titulo: '', umPorPagina: false, notas: true }],
    ['gerar relatório em pdf com título "Mensal" um gráfico por página', { acao: 'relatorio-gerar', titulo: 'Mensal', umPorPagina: true, notas: true }],
    ['gere o relatório de gráficos em pdf com título Atendimentos de dezembro sem notas', { acao: 'relatorio-gerar', titulo: 'Atendimentos de dezembro', umPorPagina: false, notas: false }],
    ['limpar relatório', { acao: 'relatorio-limpar' }], ['ver relatório', { acao: 'relatorio-ver' }], ['salvar receita Atendimentos por bairro', { acao: 'receita-salvar', nome: 'Atendimentos por bairro' }],
    ['usar receita Atendimentos por bairro', { acao: 'receita-usar', nome: 'Atendimentos por bairro' }], ['apagar a receita Mensal', { acao: 'receita-apagar', nome: 'Mensal' }], ['minhas receitas', { acao: 'receita-listar' }]];
  for (const [t, esperado] of casos) assert.deepEqual(comando(t), esperado, t);
});

test('comandos: não sequestram PDF, busca, culinária nem conversa', () => {
  for (const t of ['receita de bolo', 'baixar em pdf', 'quero uma receita de bolo', 'oi', 'baixar o arquivo', 'gerar relatório do bolsa família', 'ficha de Maria', 'gráfico de barras de Departamento', 'qual a receita do brigadeiro?', 'copiar o texto', 'agora em tons quentes', '']) assert.equal(comando(t), null, t);
});

const R1 = () => { const g = des('gráfico de barras de Departamento'); return Object.assign({}, g, { pedidoGrafico: 'gráfico de barras de Departamento' }); };
const wait = (p) => Promise.resolve(p);

test('relatório: adicionar (sem repetir), ver, limpar; sem gráfico no chat o pedido segue o fluxo', async () => {
  const win = carregar({ Paulus: { grafico: { chat: { comando: graficoChatComando } } } }), F = win.PaulusFerramentas, rel = F._teste.gfRelLista;
  assert.equal(F.graficoComando(null, 'adicione ao relatório'), null);
  assert.equal(F.graficoComando(null, 'gerar relatório em pdf'), null);
  assert.equal(F.graficoComando(null, 'limpar relatório'), null);
  const g = R1();
  assert.match(await wait(F.graficoComando(g, 'adicione ao relatório')), /Adicionei 1 gráfico ao relatório \(agora são 1\)/);
  assert.match(await wait(F.graficoComando(g, 'adicione ao relatório')), /já estava no relatório/);
  assert.equal(rel().length, 1); assert.ok(rel()[0].svg && rel()[0].titulo);
  assert.match(await wait(F.graficoComando(g, 'ver relatório')), /1\. /);
  assert.match(await wait(F.graficoComando(g, 'limpar relatório')), /Relatório limpo/);
  assert.equal(rel().length, 0);
  const p = resp('panorama da tabela', '');
  assert.match(await wait(F.graficoComando(p, 'adicione ao relatório')), /adicionar todos ao relatório/);
  assert.match(await wait(F.graficoComando(p, 'adicionar todos ao relatório')), /Adicionei 8 gráficos/);
  assert.equal(rel().length, 8);
});

test('baixar e copiar: precisam de um gráfico no chat; panorama manda usar os botões de cada um', async () => {
  const win = carregar({ Paulus: { grafico: { chat: { comando: graficoChatComando } } } }), F = win.PaulusFerramentas;
  assert.equal(F.graficoComando(null, 'baixar em png'), null);
  assert.equal(F.graficoComando(null, 'copiar o gráfico'), null);
  const g = R1();
  assert.match(await wait(F.graficoComando(g, 'baixar svg')), /SVG enviado para download/); assert.equal(win.__cliques(), 1);
  assert.match(await wait(F.graficoComando(g, 'baixar csv do gráfico')), /CSV enviado|não tem dados/);
  const p = resp('panorama da tabela', '');
  assert.match(await wait(F.graficoComando(p, 'baixar em png')), /use os botões embaixo de cada um/);
  const barra = F.graficoBarra(g), gal = F.graficoGaleria(p);
  assert.ok(barra && barra.children.length >= 2, 'barra de ações'); assert.ok(gal && gal.children.length === 8, 'galeria');
  assert.equal(F.graficoBarra({ tipo: 'grafico', texto: 'sem desenho' }), null);
});

test('receitas do chat e do painel são a mesma lista', async () => {
  const win = carregar({ Paulus: { grafico: { chat: { comando: graficoChatComando } } } }), F = win.PaulusFerramentas, T = F._teste;
  assert.match(await wait(F.graficoComando(null, 'minhas receitas')), /Nenhuma receita salva/);
  assert.equal(F.graficoComando(null, 'salvar receita Mensal'), null, 'sem gráfico não salva');
  const g = Object.assign(R1(), { pedidoGrafico: 'gráfico de barras de Departamento com aparência (paleta=quente)' });
  assert.match(await wait(F.graficoComando(g, 'salvar receita Atendimentos por bairro')), /Receita “Atendimentos por bairro” salva/);
  const guardado = JSON.parse(win.localStorage._m.paulus_graf_receitas_v1);
  assert.equal(guardado.length, 1); assert.equal(guardado[0].nome, 'Atendimentos por bairro'); assert.match(guardado[0].pedido, /paleta=quente/); assert.deepEqual({ ...guardado[0].campos }, {});
  assert.ok(!/\bAna\b|Silva/.test(JSON.stringify(guardado)), 'nenhum dado da tabela');
  assert.match(await wait(F.graficoComando(null, 'minhas receitas')), /Atendimentos por bairro/);
  assert.match(await wait(F.graficoComando(g, 'salvar receita atendimentos POR bairro')), /salva/); assert.equal(JSON.parse(win.localStorage._m.paulus_graf_receitas_v1).length, 1, 'mesmo nome substitui');
  assert.equal(F.graficoComando(null, 'usar receita de bolo'), null, 'receita que não existe segue o fluxo');
  assert.match(await wait(F.graficoComando(null, 'usar receita Atendimentos por bairro')), /Anexe a tabela primeiro/);
  // receita feita no painel (tipo + campos) também vira pedido no chat
  const pedido = T.chPedidoDeReceita({ nome: 'x', tipo: 'Barras', pedido: '', campos: { a: 'Departamento', apPaleta: 'suave', topn: '5', topdir: 'desc' } });
  assert.match(pedido, /gráfico de barras de Departamento/); assert.match(pedido, /top 5/); assert.match(pedido, /paleta=suave/);
  assert.ok(des(pedido) && des(pedido).svg);
  assert.match(await wait(F.graficoComando(null, 'apagar receita Atendimentos por bairro')), /apagada/); assert.equal(JSON.parse(win.localStorage._m.paulus_graf_receitas_v1).length, 0);
});

test('frases da aba Aparência viram pedidos que o motor entende', () => {
  const T = carregar().PaulusFerramentas._teste;
  const frase = T.chFraseAparencia({ paleta: 'frio', tema: 'escuro', orientacao: 'horizontal', ordem: 'valor', valores: 'sim', legenda: 'nao' });
  assert.equal(frase, 'agora em tons frios e tema escuro e na horizontal e do maior para o menor e mostrando os valores e sem legenda');
  const r = resp(frase, ULT);
  assert.ok(r && r.svg); assert.equal(r.pedidoGrafico, ULT + ' com aparência (paleta=frio; orientação=horizontal; ordem=valor; valores=sim; legenda=não; tema=escuro)');
  for (const k of ['daltonismo', 'suave', 'quente', 'cinza', 'executivo', 'vibrante', 'pastel', 'oceano', 'floresta', 'por-do-sol', 'divergente']) {
    const rr = resp(T.chFraseAparencia({ paleta: k }), ULT); assert.ok(rr && /paleta=/.test(rr.pedidoGrafico) && rr.pedidoGrafico.includes('paleta=' + k), k);
  }
  assert.equal(T.chFraseAparencia({}), '');
});

// ------------------------------------------------------------------ integração com o app
async function app() {
  let chamadas = 0;
  const sandbox = { self: {}, fetch: async () => { chamadas++; throw new Error('não deve haver rede'); }, TextDecoder, AbortController, setTimeout, clearTimeout, navigator: { onLine: true } };
  vm.runInNewContext(juntar(), sandbox);
  return { P: sandbox.self.Paulus, chamadas: () => chamadas };
}
test('integração: panorama, aparência no pedido e ajuste do último gráfico respondem no aparelho, sem rede e fora do histórico', async () => {
  const { P, chamadas } = await app(), documento = { nome: 'func.csv', texto: TXT };
  const g = await P.perguntar('gráfico de barras de Departamento em tons quentes', { documento });
  assert.equal(g.tipo, 'grafico'); assert.ok(g.svg && QUENTE.test(g.svg)); assert.equal(g.pedidoGrafico, 'gráfico de barras de Departamento com aparência (paleta=quente)');
  const a = await P.perguntar('agora horizontal', { documento, ultimoGraficoPedido: g.pedidoGrafico });
  assert.equal(a.tipo, 'grafico'); assert.match(a.texto, /^Refiz o gráfico anterior/); assert.match(a.pedidoGrafico, /orientação=horizontal/); assert.match(a.pedidoGrafico, /paleta=quente/);
  const p = await P.perguntar('panorama da tabela', { documento });
  assert.ok(p.panorama && p.galeria.length === 8); assert.equal(p.pergunta, ''); assert.equal(p.sensivel, true);
  const r = await P.perguntar('quais colunas servem para gráfico?', { documento }); assert.match(r.texto, /Resumo da tabela para gráficos/);
  const s = await P.perguntar('agora em tons frios', { documento, ultimoGraficoPedido: p.pedidoGrafico }); assert.ok(s.panorama);
  const sem = await P.perguntar('agora em tons frios', { documento });   // sem gráfico anterior: não finge
  assert.ok(!sem.svg && !sem.galeria);
  assert.ok(P.grafico.chat && typeof P.grafico.chat.comando === 'function');
  assert.equal(chamadas(), 0, 'nenhuma chamada de rede');
});

test('ligação: console, painel, build e service worker conhecem as habilidades novas', () => {
  const con = ler('console/console.js'), ft = ler('console/ferramentas.js'), sw = ler('sw.js'), build = ler('scripts/build.mjs'), app = ler('client/paulus.mjs');
  assert.match(con, /FTg\.graficoBarra\(r\)/); assert.match(con, /graficoGaleria\(r\)/); assert.match(con, /FTb\.graficoComando\(ultimoGrafico, texto\)/);
  assert.match(con, /ultimoGraficoPedido: ultimoGrafico/); assert.match(con, /ultimoGrafico = null/); assert.match(con, /function graficoLocal\(/);
  assert.match(ft, /graficoBarra: graficoBarra, graficoGaleria: graficoGaleria, graficoComando: graficoComando/);
  assert.match(build, /'shared\/grafico-chat\.mjs'/);
  assert.match(app, /graficoChatPreparar\(tx\)/); assert.match(app, /o\.ultimoGraficoPedido/);
  assert.match(sw, /var V = 'paulus-console-v100'/);
  assert.match(ler('docs/NOVIDADES.md'), /Limite de categorias no chat \(v0\.98\.0\)/);
  assert.equal(JSON.parse(ler('package.json')).version, '0.122.0');
  assert.ok(aparenciaLer('x com aparência (paleta=frio)'));
});

// ------------------------------------------------------------------ limite de categorias (v0.98.0)
test('limite de categorias: "só os 3 maiores" no pedido novo e no ajuste do último gráfico', () => {
  assert.equal(graficoChatPreparar('gráfico de barras de Departamento só os 3 maiores'), 'gráfico de barras de Departamento com aparência (ordem=valor; maximo=3)');
  assert.equal(graficoChatPreparar('gráfico de barras de Departamento os 2 menores'), 'gráfico de barras de Departamento com aparência (ordem=valor-asc; maximo=2)');
  assert.equal(graficoChatPreparar('quais os 3 maiores municípios de Roraima?'), 'quais os 3 maiores municípios de Roraima?');
  const tot = des(ULT), r = resp('agora só os 2 maiores', ULT);
  assert.ok(r && r.svg && r.svg !== tot.svg);
  assert.match(r.texto, /só os 2 primeiros/);
  assert.match(r.pedidoGrafico, /maximo=2/);
  const r2 = resp('agora top 3', r.pedidoGrafico); assert.match(r2.pedidoGrafico, /maximo=3/);
  const r3 = resp('agora mostre todas as categorias', r2.pedidoGrafico); assert.ok(r3 && !/maximo/.test(r3.pedidoGrafico));
});

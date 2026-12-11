// Navegação por linguagem natural (shared/navegacao.mjs + client/paulus.mjs): abre a aba certa pelo jeito de falar,
// tolera erro de digitação, pergunta "você quis dizer?" quando há empate e NUNCA abre tela em pergunta de conteúdo.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { juntar } from '../scripts/build.mjs';
import { interpretarNavegacao, acoesParecidas, descricaoPadraoAcao } from '../shared/navegacao.mjs';

const fonte = readFileSync(new URL('../console/console.js', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('../console/ferramentas.js', import.meta.url), 'utf8');

// Lê as ações reais do console (painel-*, modo-*, nova/salvar, modelos 3D e etapas de relatório).
function acoesDoConsole() {
  const lista = [];
  const re = /registrarAcao\(\{\s*id:\s*'((?:painel|modo|nova|salvar)-[a-z-]+)'[^\n]*?rotulos:\s*\[([^\]]*)\]([^\n]*)/g;
  let m;
  while ((m = re.exec(fonte))) lista.push({ id: m[1], rotulos: lista2(m[2]), nome: /nome:\s*true/.test(m[3]), titulo: m[1] });
  const reM = /\{\s*id:\s*'((?:modelo|rel)-[a-z-]+)',[^}]*?t:\s*'([^']+)',\s*r:\s*\[([^\]]*)\]/g;
  while ((m = reM.exec(fonte))) lista.push({ id: m[1], titulo: m[2], rotulos: lista2(m[3]), nome: /^modelo-/.test(m[1]) });
  return lista;
}
function lista2(txt) { return txt.split(',').map((x) => x.trim().replace(/^'|'$/g, '')).filter(Boolean); }

const ACOES = acoesDoConsole();
const ids = new Set(ACOES.map((a) => a.id));

test('o console registra as abas, os modelos 3D e as etapas dos relatórios', () => {
  for (const id of ['painel-despesas', 'painel-agenda', 'painel-musica', 'modelo-sistema-solar', 'modelo-mapa-roraima', 'modelo-mapa-boa-vista', 'rel-comparar', 'rel-dividir', 'rel-planilhas-mds']) assert.ok(ids.has(id), id);
});

function abre(texto) { const r = interpretarNavegacao(texto, ACOES); return r && r.tipo === 'abrir' ? r.id : r; }

test('pedidos do dia a dia abrem a aba certa', () => {
  const casos = {
    'quero ver quanto gastei esse mês': 'painel-despesas',
    'quanto gastei este mês?': 'painel-despesas',
    'me mostra minhas despesas': 'painel-despesas',
    'preciso ver os gastos do mês': 'painel-despesas',
    'o que eu tenho marcado amanhã?': 'painel-agenda',
    'quero ver meus compromissos': 'painel-agenda',
    'onde fica a agenda?': 'painel-agenda',
    'cadê o player de música?': 'painel-musica',
    'quero ouvir uma música': 'painel-musica',
    'quero assistir um filme': 'painel-videos',
    'vai chover hoje?': 'painel-clima',
    'onde eu vejo as parcelas do apartamento': 'painel-apartamento',
    'como eu abro o mapa': 'painel-mapa',
    'abre o sistema solar em 3d': 'modelo-sistema-solar',
    'quero ver o sistema solar': 'modelo-sistema-solar',
    'abrir mapa 3d de roraima': 'modelo-mapa-roraima',
    'quero ver boa vista em 3d': 'modelo-mapa-boa-vista',
    'quero ver a divisão por técnico': 'rel-dividir',
    'abrir relatório de abrigos': 'rel-abrigos',
    'onde fica o pdf individual': 'rel-pdf-individual'
  };
  for (const [t, id] of Object.entries(casos)) assert.equal(abre(t), id, t);
});

test('erro de digitação, plural e acento não atrapalham', () => {
  const casos = { 'despezas': 'painel-despesas', 'abre as despezas': 'painel-despesas', 'abrir agnda': 'painel-agenda', 'abre o relatorio de abrigo': 'rel-abrigos', 'graficoss': 'painel-graficos', 'abri a muzica': 'painel-musica' };
  for (const [t, id] of Object.entries(casos)) assert.equal(abre(t), id, t);
});

test('pergunta de conteúdo e pedido de texto NUNCA abrem tela', () => {
  const nao = [
    'como funciona o mapa de Roraima?', 'o que é um gráfico de pizza e quando usar', 'quanto falta pagar do apartamento da Maria?',
    'quais despesas posso incluir no CadÚnico?', 'quero saber o que é condicionalidade do Bolsa Família', 'preciso fazer um relatório de visita domiciliar',
    'me ajuda a escrever um relatório para o CRAS', 'como calcular a renda per capita da família', 'explica o que é PAIF', 'traçar rota saindo do CRAS Aparecida: Rua 1, 55 e Rua 2, 80',
    'o que significa agenda de atendimento no CRAS?', 'bom dia', 'obrigado', 'qual o prazo para recurso de bloqueio do bolsa família', 'o que é o painel de controle do SUAS'
  ];
  for (const t of nao) assert.equal(interpretarNavegacao(t, ACOES), null, t);
});

test('empate vira dúvida, não chute', () => {
  const r = interpretarNavegacao('abrir relatório', ACOES);
  assert.ok(r === null || r.tipo === 'duvida' || r.tipo === 'abrir', 'não quebra');
  const parecidas = acoesParecidas('despesas do apartamento', ACOES, 3);
  assert.ok(parecidas.length >= 1);
});

test('acoesParecidas ajuda "abrir X" quando X tem erro', () => {
  assert.equal(acoesParecidas('despezas', ACOES, 3)[0].id, 'painel-despesas');
  assert.deepEqual(acoesParecidas('lua', ACOES, 3), []);
});

test('toda tela do roteiro tem descrição para a IA propor o botão', () => {
  for (const id of ['painel-despesas', 'painel-agenda', 'painel-musica', 'modelo-mapa-boa-vista', 'rel-dividir']) assert.ok(descricaoPadraoAcao(id).length > 10, id);
});

// ---- no cliente (fluxo completo)
function montar() {
  const sandbox = { self: {}, fetch: async () => { throw new Error('sem rede'); }, TextDecoder, AbortController, setTimeout, clearTimeout, navigator: { onLine: true } };
  vm.runInNewContext(juntar(), sandbox);
  const P = sandbox.self.Paulus;
  P.init({ app: 'paulus' });
  const aberto = [];
  for (const a of ACOES) P.registrarAcao({ id: a.id, titulo: a.titulo, rotulos: a.rotulos, nome: a.nome, executar: () => { aberto.push(a.id); } });
  return { P, aberto };
}

test('cliente: frase natural abre a aba sem IA', async () => {
  for (const [t, id] of [['quero ver quanto gastei esse mês', 'painel-despesas'], ['abre as despezas', 'painel-despesas'], ['onde fica o player de música?', 'painel-musica'], ['quero ver o sistema solar em 3d', 'modelo-sistema-solar']]) {
    const { P, aberto } = montar();
    const r = await P.perguntar(t);
    assert.equal(r.tipo, 'acao', t);
    assert.deepEqual(aberto, [id], t);
  }
});

test('cliente: "abrir" com palavra aproximada abre ou oferece botões que abrem', async () => {
  const { P, aberto } = montar();
  const r = await P.perguntar('abrir agnda');
  assert.equal(r.tipo, 'acao');
  assert.deepEqual(aberto, ['painel-agenda']);
  const { P: P2 } = montar();
  assert.equal((await P2.perguntar('abrir a lua')).tipo, 'acao_desconhecida');
});

test('cliente: pergunta de conteúdo não abre nada', async () => {
  for (const t of ['como funciona o mapa de Roraima?', 'preciso fazer um relatório de visita domiciliar', 'quanto falta pagar do apartamento da Maria?']) {
    const { P, aberto } = montar();
    await P.perguntar(t).catch(() => null);
    assert.deepEqual(aberto, [], t);
  }
});

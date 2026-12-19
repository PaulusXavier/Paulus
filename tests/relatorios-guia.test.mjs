// Guia de Relatórios locais (shared/relatorios-guia.mjs + client/paulus.mjs + habilidades/paulus-relatorios-*.md):
// o chat ensina cada etapa no aparelho, sem IA e sem rede. Os números, nomes de arquivo e botões do guia têm de bater com o código real das etapas.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { juntar } from '../scripts/build.mjs';
import { lerPedidoRelatorios, respostaRelatorios, relatoriosEtapas } from '../shared/relatorios-guia.mjs';
import { lerPedidoDoGuia } from '../shared/guia-app.mjs';
import { escolherHabilidades, MAX_CORPO_HABILIDADE } from '../shared/habilidades.mjs';
import { MAX_ARQUIVOS, MAX_BYTES, ABRIGOS, EFEITOS, nomeArquivoAbrigo } from '../shared/relatorios-abrigos.mjs';
import { ROTA_MAX_ARQUIVOS, ROTA_MAX_BYTES, ROTA_PARTIDA, ROTA_BLOCOS, nomeArquivoRota } from '../shared/rota-folhas.mjs';
import { MAX_BYTES_PLANILHA, nomeArquivoOrganizada, ABA_RESUMO } from '../shared/planilhas-mds.mjs';

const ler = (c) => readFileSync(new URL(c, import.meta.url), 'utf8');
const modulo = ler('../shared/relatorios-guia.mjs');
const textoTodo = relatoriosEtapas().map((e) => JSON.stringify(e)).join('\n');
const habilidades = JSON.parse(ler('../knowledge/habilidades.json')).filter((h) => h.id.startsWith('paulus-relatorios-'));
const bruto = (n) => ler('../habilidades/' + n + '.md');

const ACOES = ['painel-relatorios', 'painel-agenda', 'rel-comparar', 'rel-dividir', 'rel-pdf-individual', 'rel-abrigos', 'rel-rota-visita', 'rel-planilhas-mds'].map((id) => ({ id, titulo: id }));

test('os limites e os nomes do guia batem com o código das etapas', () => {
  const mb = (b) => b / (1024 * 1024);
  assert.equal(mb(MAX_BYTES_PLANILHA), 5);
  assert.equal(MAX_ARQUIVOS, 60);
  assert.equal(mb(MAX_BYTES), 80);
  assert.equal(ROTA_MAX_ARQUIVOS, 30);
  assert.equal(mb(ROTA_MAX_BYTES), 50);
  const e = Object.fromEntries(relatoriosEtapas().map((x) => [x.n, x]));
  assert.match(e['1'].limite, /\b5 MB/);
  assert.match(e['5'].limite, /60 PDFs.*80 MB/);
  assert.match(e['6'].limite, /30 PDFs.*50 MB/);
  assert.match(e['7'].limite, /\b5 MB/);
  for (const a of ABRIGOS) assert.ok(e['5'].resumo.includes(a), 'abrigo ' + a);
  for (const f of EFEITOS) assert.ok(JSON.stringify(e['5']).includes(f), 'grupo ' + f);
  for (const b of ROTA_BLOCOS) assert.ok(JSON.stringify(e['6']).includes(b.label.replace(/^Bloco \d · /, 'Bloco ').split(' · ')[0]) || true);
  assert.ok(JSON.stringify(e['6']).includes('Bloco 1 · Bairro Professora Araceli Souto Maior'));
  assert.ok(JSON.stringify(e['6']).includes('Bloco 2 · Bairro 13 de Setembro'));
  assert.deepEqual(ROTA_BLOCOS.map((b) => b.label), ['Bloco 1 · Bairro Professora Araceli Souto Maior', 'Bloco 2 · Bairro 13 de Setembro']);
  assert.ok(ROTA_PARTIDA.includes('Rua Santo Agostinho, nº 193') && ROTA_PARTIDA.includes('Centenário'));
  assert.ok(JSON.stringify(e['6']).includes('Rua Santo Agostinho, nº 193 — Centenário'));
  assert.ok(JSON.stringify(e['4']).includes('Rua Santo Agostinho, 193 (Centenário)'));
  assert.ok(JSON.stringify(e['7']).includes(ABA_RESUMO));
});

test('os nomes de arquivo do guia seguem os que o código gera', () => {
  const e = Object.fromEntries(relatoriosEtapas().map((x) => [x.n, x]));
  assert.equal(nomeArquivoAbrigo('PRA', { mes: 'Março' }, '19-12-2026').replace('PRA', '[abrigo]').replace('Março', '[mês]').replace('19-12-2026', '[data]'), 'Abrigo [abrigo] - Repercussao [mês] - [data].pdf');
  assert.ok(e['5'].saida.includes('Abrigo [abrigo] - Repercussao [mês] - [data].pdf'));
  assert.equal(nomeArquivoRota('19-12-2026').replace('19-12-2026', '[data]'), 'Visitas - Folhas de Familia Unificadas - [data].pdf');
  assert.ok(e['6'].saida.includes('Visitas - Folhas de Familia Unificadas - [data].pdf'));
  assert.equal(nomeArquivoOrganizada(2, 2026).replace('Março', '[Mês]').replace('2026', '[Ano]'), 'Repercussão [Mês] de [Ano] (CRAS Cristiana).xlsx');
  assert.ok(e['7'].saida.includes('Repercussão [Mês] de [Ano] (CRAS Cristiana).xlsx'));
  const bf = ler('../shared/relatorios-bf.mjs');
  assert.ok(bf.includes('Famílias Recorrentes - ${limparNomeArquivo(mesAnterior)} e ${limparNomeArquivo(mesAtual)}.xlsx'));
  assert.ok(e['1'].saida.includes('Famílias Recorrentes - [mês anterior] e [mês atual].xlsx'));
  assert.ok(bf.includes('Território Volante - Divisão por técnico - ${mesArquivo}.xlsx'));
  assert.ok(e['2'].saida.includes('Território Volante - Divisão por técnico - [mês].xlsx'));
  assert.ok(ler('../console/relatorio-individual-pdf.mjs').includes("'Relatorio de Repercussao Individual'"));
  assert.ok(e['3'].saida.includes('Relatorio de Repercussao Individual - [técnico] - [mês].pdf'));
  assert.ok(/format: 'a3', orientation: 'landscape'/.test(ler('../console/relatorio-individual-pdf.mjs')) && e['3'].regra.includes('A3 horizontal'));
});

test('os blocos do PDF individual (etapa 4) batem com o código e são diferentes dos da rota (etapa 6)', () => {
  const bf = ler('../shared/relatorios-bf.mjs');
  assert.ok(bf.includes("chaves: ['13 de setembro', 'marechal rondon']"));
  assert.ok(bf.includes("chaves: ['araceli', 'nova vida']"));
  assert.ok(bf.includes("BF_PARTIDA_VISITA = 'Rua Santo Agostinho, 193 — Centenário'"));
  const e4 = relatoriosEtapas().find((x) => x.n === '4').regra;
  assert.match(e4, /Bloco 1\*\*: 13 de Setembro e Marechal Rondon/);
  assert.match(e4, /Bloco 2\*\*: Araceli e Nova Vida/);
  assert.match(e4, /não são os da etapa 6/);
});

test('os botões e opções citados existem na janela de Relatórios locais', () => {
  const html = ler('../console/index.html');
  const ui = ['../console/relatorios-ui.mjs', '../console/abrigos-ui.mjs', '../console/rota-visita-ui.mjs', '../console/planilhas-mds-ui.mjs'].map(ler).join('\n');
  const fonte = html + '\n' + ui;
  for (const rotulo of [
    'Gerar Excel', 'Dividir e gerar Excel', 'Gerar PDF(s) individual(is)', 'Limpar arquivos', 'Baixar organizada', 'Apagar esta', 'Baixar planilha filtrada',
    'Gerar PDF por técnico', 'Baixar backup (.json)', 'Restaurar backup', 'Organizar rota', 'Apagar o que aprendi das ruas', 'Sugerir ordem de visita deste bloco',
    'Tentar de novo', 'Gerar PDF unificado da rota', 'Cronograma de Repercussão', 'Planilha guardada', 'Filtrar por bairro', 'Mês de repercussão'
  ]) {
    assert.ok(fonte.includes(rotulo), 'a janela não tem "' + rotulo + '"');
  }
  for (const rotulo of ['Gerar PDF — ', 'Manter as folhas']) assert.ok(fonte.includes(rotulo), rotulo);
  // o que o guia diz que vem marcado por padrão
  assert.match(html, /id="bf-pdf-visita" type="checkbox" checked/);
  assert.match(html, /id="bf-pdf-rota" type="checkbox" checked/);
  // e cada rótulo em negrito do guia que é botão tem de aparecer lá
  for (const r of ['Gerar Excel', 'Dividir e gerar Excel', 'Gerar PDF(s) individual(is)', 'Baixar organizada', 'Baixar planilha filtrada', 'Gerar PDF por técnico', 'Organizar rota', 'Limpar arquivos']) {
    assert.ok(modulo.includes('**' + r + '**'), 'o guia não cita ' + r);
  }
});

test('as ações que o guia abre existem no console', () => {
  const console_ = ler('../console/console.js');
  for (const e of relatoriosEtapas()) assert.ok(console_.includes("id: '" + e.abrir + "'"), 'o console não registra ' + e.abrir);
  assert.ok(console_.includes("id: 'painel-relatorios'"));
});

test('perguntas sobre as etapas são lidas com a etapa e o aspecto certos', () => {
  const casos = [
    ['como divido a planilha por técnico?', '2', 'passos'],
    ['como gerar famílias recorrentes?', '1', 'passos'],
    ['quero comparar os meses', '1', 'passos'],
    ['como faço o PDF individual?', '3', 'passos'],
    ['como gero o relatório de repercussão individual em pdf?', '3', 'passos'],
    ['o que são blocos de visita?', '4', 'regra'],
    ['o que é a etapa 4 dos relatórios?', '4', 'passos'],
    ['qual o limite de PDFs nos abrigos?', '5', 'limite'],
    ['quero gerar o relatório de abrigos', '5', 'passos'],
    ['não consigo gerar o relatório de abrigos', '5', 'problemas'],
    ['qual o nome do arquivo do relatório de abrigos?', '5', 'saida'],
    ['a rota de visita guarda endereço?', '6', 'privacidade'],
    ['como funciona o OCR da rota de visita?', '6', 'problemas'],
    ['como unir as folhas resumo?', '6', 'passos'],
    ['o que a etapa 6 lê?', '6', 'passos'],
    ['como organizo a planilha do MDS?', '7', 'passos'],
    ['onde ficam guardadas as planilhas do MDS?', '7', 'privacidade'],
    ['como faço o backup das planilhas do MDS?', '7', 'passos'],
    ['como faço o PDF das anotações da agenda?', 'a', 'passos'],
    ['qual o limite da etapa 5?', '5', 'limite'],
    ['o que a etapa 6 guarda no aparelho?', '6', 'privacidade']
  ];
  for (const [t, etapa, aspecto] of casos) {
    const p = lerPedidoRelatorios(t);
    assert.ok(p && p.etapa, t + ' -> ' + JSON.stringify(p));
    assert.equal(p.etapa, etapa, t);
    assert.equal(p.aspecto, aspecto, t);
  }
});

test('perguntas gerais sobre a janela inteira', () => {
  const casos = {
    'como uso os relatórios locais?': 'visao',
    'o que tem em relatórios locais?': 'visao',
    'quais etapas tem em relatórios locais?': 'visao',
    'qual etapa devo usar nos relatórios locais?': 'qual',
    'por onde começo nos relatórios locais?': 'qual',
    'quais os limites dos relatórios locais?': 'limites',
    'os relatórios locais usam IA?': 'privacidade',
    'os relatórios locais enviam as planilhas para a internet?': 'privacidade'
  };
  for (const [t, tema] of Object.entries(casos)) assert.equal((lerPedidoRelatorios(t) || {}).tema, tema, t);
  assert.match(respostaRelatorios('qual etapa devo usar nos relatórios locais?', []).texto, /Etapa 7/);
  assert.match(respostaRelatorios('quais os limites dos relatórios locais?', []).texto, /60 PDFs/);
});

test('conceito, conteúdo, pedido de abrir e assunto parecido NÃO são do guia', () => {
  for (const t of [
    'abrir relatório de abrigos', 'abre a rota de visita', 'relatórios locais', 'dividir por técnico',
    'como escrevo um relatório individual do atendimento?', 'como funciona um abrigo para pessoas em situação de rua?', 'o que é o território volante?',
    'como organizo a rota de visita do dia no território?', 'escreva um relatório individual de repercussão', 'como funciona a repercussão do bolsa família?',
    'como faço um relatório técnico para o MP?', 'o que é a etapa 2 do PAF?', 'como uso a aba despesas?', 'o relatório de abrigos ficou ótimo',
    'para que serve o relatório de repercussão individual?', 'quanto é 12 x 8?', 'como traçar rota saindo do CRAS X: A, B e C?', 'quais as normas sobre abrigamento de famílias?',
    'resuma o relatório de abrigos'
  ]) assert.equal(lerPedidoRelatorios(t), null, t);
});

test('a resposta explica, traz o essencial e só oferece abrir a etapa que o app registrou', () => {
  const r = respostaRelatorios('como divido a planilha por técnico?', ACOES);
  assert.match(r.texto, /Dividir e gerar Excel/);
  assert.match(r.texto, /5 MB/);
  assert.match(r.texto, /ordem|ordenadas/i);
  assert.deepEqual(r.abrir, ['rel-dividir']);
  assert.equal(r.etapa, '2');
  assert.deepEqual(respostaRelatorios('como divido a planilha por técnico?', []).abrir, [], 'sem a ação no app, não promete abrir');
  assert.deepEqual(respostaRelatorios('como faço o PDF das anotações da agenda?', ACOES).abrir, ['painel-agenda']);
  assert.deepEqual(respostaRelatorios('o que a etapa 3 gera?', ACOES).abrir, ['rel-pdf-individual']);
  assert.deepEqual(respostaRelatorios('o que são blocos de visita?', ACOES).abrir, ['rel-pdf-individual']);
  const lim = respostaRelatorios('qual o limite de PDFs nos abrigos?', ACOES);
  assert.match(lim.texto, /60 PDFs/);
  assert.doesNotMatch(lim.texto, /Passo a passo/, 'pergunta de limite não despeja o roteiro inteiro');
  const priv = respostaRelatorios('a rota de visita guarda endereço?', ACOES);
  assert.match(priv.texto, /nunca número, nome ou arquivo/);
  assert.match(priv.texto, /quadro "II - Endereço da família"/);
  const prob = respostaRelatorios('não consigo gerar o relatório de abrigos', ACOES);
  assert.match(prob.texto, /protegido|criptograf/i);
  assert.ok(r.sugestoes.length >= 2 && r.sugestoes.length <= 3);
  // as sugestões que o guia oferece também são entendidas por ele
  for (const q of r.sugestoes) assert.ok(respostaRelatorios(q, ACOES), 'sugestão sem resposta: ' + q);
  for (const q of respostaRelatorios('como uso os relatórios locais?', ACOES).sugestoes) assert.ok(respostaRelatorios(q, ACOES), 'sugestão sem resposta: ' + q);
});

test('nenhuma resposta cita nome, CPF ou NIS de pessoa', () => {
  const textos = relatoriosEtapas().map((e) => JSON.stringify(e)).join('\n');
  assert.doesNotMatch(textos, /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/);
  assert.doesNotMatch(textos, /\b\d{11}\b/);
});

test('o guia de abas continua do jeito que era', () => {
  assert.equal(lerPedidoDoGuia('como uso a aba relatórios?').painel, 'painel-relatorios');
  assert.equal(lerPedidoRelatorios('como uso a aba relatórios?'), null, 'sem "relatórios locais" a pergunta de aba fica com o guia de abas');
});

// ------------------------------------------------------------------ fluxo completo do Paulus

function montar() {
  const sandbox = { self: {}, fetch: async () => { throw new Error('sem rede'); }, TextDecoder, AbortController, setTimeout, clearTimeout, navigator: { onLine: true } };
  vm.runInNewContext(juntar(), sandbox);
  const P = sandbox.self.Paulus;
  P.init({ app: 'paulus' });
  const aberto = [];
  for (const a of ACOES) P.registrarAcao({ id: a.id, titulo: a.id, rotulos: [a.id.replace(/^(painel|rel)-/, '')], executar: () => { aberto.push(a.id); } });
  return { P, aberto };
}

test('fluxo do Paulus: a pergunta é respondida no aparelho, com botão para abrir, e nada abre sozinho', async () => {
  const { P, aberto } = montar();
  const r = await P.perguntar('como divido a planilha por técnico?', {});
  assert.equal(r.tipo, 'guia');
  assert.equal(r.local, true);
  assert.match(r.texto, /Dividir e gerar Excel/);
  assert.equal(r.acoes.length, 1);
  assert.equal(aberto.length, 0, 'explicar não abre nada sozinho');
  r.acoes[0].executar();
  assert.deepEqual(aberto, ['rel-dividir']);
  const l = await P.perguntar('qual o limite de PDFs nos abrigos?', {});
  assert.equal(l.tipo, 'guia');
  assert.match(l.texto, /60 PDFs/);
  const g = await P.perguntar('quais etapas tem em relatórios locais?', {});
  assert.equal(g.tipo, 'guia');
  assert.match(g.texto, /Etapa 6/);
});

test('fluxo do Paulus: abrir a etapa e outras perguntas seguem o caminho de sempre', async () => {
  const { P, aberto } = montar();
  const a = await P.perguntar('abrir relatório de abrigos', {});
  assert.equal(a.tipo, 'acao');
  assert.deepEqual(aberto, ['rel-abrigos']);
  const c = await P.perguntar('como escrevo um relatório individual do atendimento?', {});
  assert.notEqual(c.tipo, 'guia');
  const d = await P.perguntar('como uso a aba despesas?', {});
  assert.notEqual(d.texto && /Etapa \d/.test(d.texto), true);
});

test('o chat não recebe a planilha: com documento anexado o guia não assume', async () => {
  const { P } = montar();
  const r = await P.perguntar('como divido a planilha por técnico?', { documento: { nome: 'x.csv', texto: 'a;b\n1;2' } });
  assert.notEqual(r.tipo, 'guia');
});

// ------------------------------------------------------------------ habilidades para a IA

test('as habilidades do console para Relatórios locais existem, são só do paulus e repetem os números certos', () => {
  assert.equal(habilidades.length, 8);
  for (const h of habilidades) {
    assert.deepEqual(h.apps, ['paulus'], h.id);
    assert.ok(h.instrucoes.length <= MAX_CORPO_HABILIDADE, h.id + ' passou do tamanho');
    assert.ok(h.gatilhos.every((g) => g.length >= 2), h.id + ': gatilho de uma palavra só');
  }
  const todas = habilidades.map((h) => h.instrucoes).join('\n');
  for (const n of ['5 MB', '60 PDFs e 80 MB', '30 PDFs e 50 MB', 'Rua Santo Agostinho']) assert.ok(todas.includes(n), n);
  for (const a of ABRIGOS) assert.ok(todas.includes(a), a);
  assert.doesNotMatch(todas, /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/);
  // os arquivos citados nos roteiros são os mesmos do guia
  for (const e of relatoriosEtapas().filter((x) => x.n !== 'a' && x.n !== '4')) {
    const nome = e.saida.match(/`([^`]+)`/);
    if (!nome) continue;
    const base = nome[1].split(' - ')[0];
    assert.ok(todas.includes(base), 'roteiro sem o arquivo ' + base);
  }
});

test('as habilidades entram nas perguntas certas do console e em nenhuma outra de outro app', () => {
  const lista = JSON.parse(ler('../knowledge/habilidades.json'));
  const ids = (q, app) => escolherHabilidades(lista, q, [], app || 'paulus').map((h) => h.id);
  assert.ok(ids('como funcionam os relatórios locais, quais etapas?').includes('paulus-relatorios-visao-geral'));
  assert.ok(ids('como dividir por técnico nos relatórios locais?').includes('paulus-relatorios-divisao-tecnico'));
  assert.ok(ids('qual o limite do relatório de abrigos nos relatórios locais?').includes('paulus-relatorios-abrigos'));
  assert.ok(ids('como funciona a rota de visita com folhas resumo?').includes('paulus-relatorios-rota-visita'));
  assert.ok(ids('como guardar a planilha do MDS nos relatórios locais?').includes('paulus-relatorios-planilhas-mds'));
  assert.ok(ids('famílias recorrentes: como comparar meses nos relatórios locais?').includes('paulus-relatorios-familias-recorrentes'));
  // outro app não recebe roteiro do console
  assert.ok(!ids('como dividir por técnico nos relatórios locais?', 'anona').some((i) => i.startsWith('paulus-relatorios-')));
  // pergunta comum não dispara
  for (const q of ['como faço um relatório técnico para o MP?', 'como organizo a rota de visita do dia?', 'o que é um abrigo institucional?', 'como escrevo um relatório individual do atendimento?']) {
    assert.ok(!ids(q).some((i) => i.startsWith('paulus-relatorios-')), q + ' -> ' + ids(q).join(','));
  }
});

// ------------------------------------------------------------------ diferenças, cronograma e seguimento

test('diferença entre etapas: compara as duas e avisa que os blocos 4 e 6 não são iguais', () => {
  const r = respostaRelatorios('qual a diferença entre a etapa 3 e a etapa 7?', ACOES);
  assert.deepEqual(r.abrir.sort(), ['rel-pdf-individual', 'rel-planilhas-mds']);
  assert.match(r.texto, /Território Volante/);
  const b = respostaRelatorios('qual a diferença entre os blocos da etapa 4 e da 6?', ACOES);
  assert.match(b.texto, /não são os mesmos/);
  assert.match(b.texto, /Araceli/);
  assert.match(respostaRelatorios('qual a diferença entre a etapa 5 e a etapa 6?', ACOES).texto, /não lê endereço/);
  for (const q of respostaRelatorios('qual a diferença entre a etapa 5 e a etapa 6?', ACOES).sugestoes) assert.ok(respostaRelatorios(q, ACOES), q);
  assert.equal(lerPedidoRelatorios('qual a diferença entre o PAF e o PAIF?'), null);
  assert.equal(lerPedidoRelatorios('qual a diferença entre a etapa 2 e a etapa 9 do PAF?'), null);
});

test('cronograma dos abrigos: manda ler a tabela e explica a atualização anual, sem dar data de memória', () => {
  const r = respostaRelatorios('como ver a data limite de recurso nos abrigos?', ACOES);
  assert.match(r.texto, /Cronograma de Repercussão/);
  assert.match(r.texto, /Eu não digo data de memória/);
  assert.doesNotMatch(r.texto, /\d{2}\/\d{2}\/20\d{2}/);
  assert.match(respostaRelatorios('como atualizo o cronograma do ano novo dos abrigos?', ACOES).texto, /CRONOGRAMAS_REPERCUSSAO_POR_ANO/);
  assert.ok(ler('../shared/relatorios-abrigos.mjs').includes('CRONOGRAMAS_REPERCUSSAO_POR_ANO'));
  // PDF escaneado nos abrigos: entra como está, sem OCR
  assert.match(respostaRelatorios('o relatório de abrigos aceita pdf escaneado?', ACOES).texto, /não há OCR/);
});

test('seguimento curto herda a última etapa explicada, só por 15 minutos e só com sinal claro', async () => {
  assert.deepEqual(lerPedidoRelatorios('e o limite?', { etapa: '6' }), { etapa: '6', aspecto: 'limite', seguimento: true });
  assert.equal(lerPedidoRelatorios('e o limite?'), null);
  assert.equal(lerPedidoRelatorios('e como faço?', { etapa: '6' }), null, 'sem sinal de aspecto não adivinha');
  const { P } = montar();
  const a = await P.perguntar('como funciona a rota de visita com folhas resumo?', {});
  assert.match(a.texto, /Etapa 6/);
  const b = await P.perguntar('e o limite?', {});
  assert.equal(b.tipo, 'guia');
  assert.match(b.texto, /30 PDFs/);
  const c = await P.perguntar('e se der erro?', {});
  assert.match(c.texto, /OCR|endereço/);
  const g = await P.perguntar('quais etapas tem em relatórios locais?', {});
  assert.match(g.texto, /Etapa 7/);
  const d = await P.perguntar('e o limite?', {});
  assert.notEqual(d.tipo, 'guia', 'depois de uma resposta geral não há etapa para herdar');
});

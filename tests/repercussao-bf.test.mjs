// Relatório de Repercussão do Bolsa Família (MDS): abas limpas, sem identificação pessoal, com CRAS pelo nome da aba. Dados inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { repercussaoExpandir, repercussaoAbaPorTema, repercussaoResumoTexto } from '../shared/repercussao-bf.mjs';
import { graficoDesenhar } from '../shared/grafico-cadeia.mjs';
import { tabelaLimpar } from '../shared/tabela-limpa.mjs';

const T = (l) => l.map((x) => x.join('\t')).join('\n');
const CAB = ['', 'Nº da Linha', 'NIS do Responsável Familiar (1)', 'CPF do Responsável ', 'Nome do Responsável Familiar', 'Família GPTE', 'Endereço', 'Bairro', 'Referência do endereço', 'CEP', 'Município', 'UF', 'Telefone', 'NIS do Integrante(2)', 'Nome do Integrante', 'Tipo de não cumprimento', 'Motivo 1 (3)', 'Motivo 2 (3)', 'Efeito', 'Tipo de Benefício', 'Mês da Repercussão', 'Código do Município de Repercussão', 'Quantidade de Suspensões ', 'Tempo em Período de Atenção(5)', 'Situação do Recurso', 'Motivo Principal do Recurso', '', 'Acompanhamento pela Assistência Social', 'Interrupção Temporária'];
const ESC = 'Frequência escolar abaixo de 75% - 6 a 15 anos', BVA = 'Frequência escolar abaixo de 75% - BVA';
// linha: n, nis, nome, gpte, bairro, nisInt, tipo, m1, m2, efeito, ben, susp, aten
const L = (n, nis, nome, gpte, bairro, nisInt, tipo, m1, m2, ef, ben, susp = '', aten = '') => ['', n, nis, '111.111.111-11', nome, gpte, 'RUA DAS FLORES , 10', bairro, '', '69300000', 'Boa Vista', 'RR', '95999990000', nisInt, 'INTEGRANTE ' + nisInt, tipo, m1, m2, ef, ben, ef ? 'Nov/26' : '', ef ? '1400100' : '', susp, aten, ef ? 'Sem recurso' : '', '', '', ef ? 'Não' : '', ef ? 'Não' : ''];
const CONT = (nisInt, tipo, m1) => ['', '', '', '', '', '', '', '', '', '', '', '', '', nisInt, 'OUTRO INTEGRANTE', tipo, m1, '', '', '', '', '', '', '', '', '', '', '', ''];
const TOPO = (extra) => [[], ['', 'Programa Bolsa Família - Relatório de Repercussão'], ['', 'UF: RR'], ['', 'Município: Boa Vista'], ['', 'Período da Repercusão: Novembro/2026'], ['', 'Mês de referência: Agosto/setembro']].concat(extra, [[]]);
const NOTAS = [['1) Para famílias com mais de um efeito, as informações do responsável serão repetidas.'], ['2) São apresentados os dados individualmente.']];
const DADOS = [
  L(1, '100.00000.01-1', 'Maria', 'Família Indígena', 'CENTRO', '200.00000.01-1', ESC, '14a', '14a', 'Bloqueio', 'BF'),
  CONT('200.00000.02-2', ESC, '20a'),
  L(2, '100.00000.02-2', 'José', 'Não', 'PINTOLÂNDIA', '200.00000.03-3', BVA, '13a', '', 'Alerta', 'BVA'),
  L(3, '100.00000.03-3', 'Ana', 'Não', 'CENTRO', '200.00000.04-4', ESC, '20a', '', 'Suspensão', 'BF', '2', '4 Meses'),
  L(4, '100.00000.04-4', 'Rita', 'Família de Agricultores Familiares, Família Indígena', 'CENTRO', '200.00000.05-5', ESC, '20a', '', 'Alerta', 'BF'),
  L(5, '100.00000.05-5', 'Lia', 'Não', 'SEM CRAS', '200.00000.06-6', ESC, '20a', '', 'Alerta', 'BF')
];
function doc(extraCras) {
  const principal = T(TOPO([['', 'Total de descumpridores: 6'], ['', 'Total de famílias com efeito: 5']]).concat([CAB], DADOS, [[], ...NOTAS]));
  const cras = (nome, rotulo, linhas, total) => ({ nome, texto: T(TOPO([['', 'CRAS: ' + rotulo], ['', 'Total de famílias com efeito: ' + total]]).concat([CAB], linhas, [[], ...NOTAS])) });
  const folhas = [{ nome: 'Relatorio_-_Repercussao', texto: principal },
    cras('CENTRO', 'CENTRO', [DADOS[0], DADOS[2], DADOS[3]].filter((_, i) => i !== 1).concat([DADOS[4]]), 3),
    cras('ITINERANTE', 'CENTRO', [DADOS[3]], 1),
    { nome: 'Plan9', texto: T([['', 'CRAS: CENTRO'], ['', 'Total de famílias com efeito: ']]) }];
  return { texto: folhas[0].texto, folhas: extraCras ? folhas.concat(extraCras) : folhas };
}
const aba = (d, nome) => d.folhas.find((f) => f.nome === nome);
const tab = (d, nome) => { const l = aba(d, nome).texto.split('\n').map((x) => x.split('\t')); return { cab: l[0], linhas: l.slice(1), col: (n, i) => l[i + 1][l[0].indexOf(n)] }; };

test('Repercussão: reconhece o relatório, tira título e notas e cria as abas limpas', () => {
  const d = repercussaoExpandir(doc());
  assert.ok(d.repercussao);
  assert.deepEqual(d.folhas.slice(0, 4).map((f) => f.nome), ['Famílias', 'Integrantes', 'Resumo por CRAS', 'Verificações']);
  assert.equal(d.repercussao.familias, 5);
  assert.equal(d.repercussao.descumpridores, 6);
  assert.equal(d.repercussao.continuacao, 1);
  assert.equal(d.repercussao.periodo, 'Novembro/2026');
  assert.match(repercussaoResumoTexto(d), /5 famílias e 6 integrantes/);
  assert.equal(repercussaoExpandir(d), d);
});

test('Repercussão: nenhuma aba derivada carrega nome, NIS, CPF, endereço ou telefone', () => {
  const d = repercussaoExpandir(doc());
  ['Famílias', 'Integrantes', 'Resumo por CRAS', 'Verificações'].forEach((n) => {
    const t = aba(d, n).texto;
    assert.doesNotMatch(t, /Maria|José|INTEGRANTE \d|111\.111|RUA DAS FLORES|95999990000|69300000|100\.00000|200\.00000/, n);
    assert.doesNotMatch(aba(d, n).texto.split('\n')[0], /\bNIS\b|CPF|Nome|Endereço|Telefone/i, n);
  });
});

test('Repercussão: linha de continuação vira integrante da mesma família e herda efeito e benefício', () => {
  const d = repercussaoExpandir(doc()), ig = tab(d, 'Integrantes'), fam = tab(d, 'Famílias');
  assert.equal(ig.linhas.length, 6);
  assert.equal(ig.col('Efeito', 1), 'Bloqueio');
  assert.equal(ig.col('Benefício', 1), 'BF');
  assert.equal(ig.col('Linha de continuação', 1), 'Sim');
  assert.equal(ig.col('Código da família', 0), ig.col('Código da família', 1));
  assert.equal(fam.col('Integrantes com descumprimento', 0), '2');
});

test('Repercussão: CRAS pelo nome da aba, rótulo trocado e família sem aba viram avisos', () => {
  const d = repercussaoExpandir(doc()), fam = tab(d, 'Famílias');
  assert.equal(fam.col('CRAS', 0), 'Centro');
  assert.equal(fam.col('CRAS', 1), 'Sem CRAS (não consta nas abas por CRAS)');
  const ver = aba(d, 'Verificações').texto;
  assert.match(ver, /ITINERANTE\tRótulo da aba/);
  assert.match(ver, /Famílias sem aba de CRAS\t2 famílias|Famílias sem aba de CRAS\t1 famílias/);
  assert.match(ver, /Total de descumpridores\tO total do cabeçalho \(6\) bate/);
  assert.match(ver, /Plan9\tAba sem dados/);
});

test('Repercussão: GPTE, BVA, suspensão e Período de Atenção', () => {
  const d = repercussaoExpandir(doc()), fam = tab(d, 'Famílias'), ig = tab(d, 'Integrantes');
  const g = (n, k) => fam.col(n, fam.linhas.findIndex((l) => l[0] === k));
  assert.equal(g('GPTE', 'F0001'), 'Indígena'); assert.equal(g('Família indígena', 'F0001'), 'Sim');
  assert.equal(g('GPTE', 'F0004'), 'Mais de um grupo'); assert.equal(g('Família indígena', 'F0004'), 'Sim');
  assert.equal(g('GPTE', 'F0002'), 'Não');
  assert.equal(g('Tem integrante BVA', 'F0002'), 'Sim');
  assert.equal(g('Efeito mais grave', 'F0003'), 'Suspensão'); assert.equal(g('Suspensões anteriores', 'F0003'), '2'); assert.equal(g('Meses em Período de Atenção', 'F0003'), '4');
  assert.equal(ig.col('Faixa escolar', 2), 'BVA (adolescentes de 16 e 17 anos)');
  assert.equal(ig.col('Frequência mínima exigida', 0), '75%');
  assert.match(aba(d, 'Verificações').texto, /Período de Atenção\t1 família está em Período de Atenção/);
});

test('Repercussão: não mexe em planilha que não é o relatório', () => {
  const simples = { texto: 'a\tb\n1\t2\n3\t4', folhas: [{ nome: 'x', texto: 'a\tb\n1\t2\n3\t4' }] };
  assert.equal(repercussaoExpandir(simples), simples);
  assert.equal(repercussaoExpandir(null), null);
  assert.equal(repercussaoExpandir({ texto: 'oi' }).repercussao, undefined);
});

test('Repercussão: aba por assunto e gráficos locais sobre as abas derivadas', () => {
  const d = repercussaoExpandir(doc());
  assert.equal(repercussaoAbaPorTema(d, 'gráfico de efeito por CRAS').nome, 'Integrantes');
  assert.equal(repercussaoAbaPorTema(d, 'barras de famílias por bairro').nome, 'Famílias');
  assert.equal(repercussaoAbaPorTema(d, 'o que tem de errado na planilha').nome, 'Verificações');
  const g = graficoDesenhar('gráfico de efeito por CRAS', tabelaLimpar(aba(d, 'Integrantes').texto).texto);
  assert.ok(g && g.svg);
  const f = graficoDesenhar('pizza de GPTE', tabelaLimpar(aba(d, 'Famílias').texto).texto);
  assert.ok(f && f.svg);
});

test('Repercussão: só abas por CRAS (sem consolidada) também funciona', () => {
  const mk = (nome, linhas) => ({ nome, texto: T(TOPO([['', 'CRAS: ' + nome]]).concat([CAB], linhas, [[], ...NOTAS])) });
  const folhas = [mk('NORTE', DADOS.slice(0, 3)), mk('SUL', DADOS.slice(3))];
  const d = repercussaoExpandir({ texto: folhas[0].texto, folhas });
  assert.ok(d.repercussao);
  assert.equal(d.repercussao.cras, 2);
  assert.equal(d.repercussao.familias, 5);
  assert.deepEqual(Array.from(new Set(tab(d, 'Famílias').linhas.map((l) => l[1]))).sort(), ['Norte', 'Sul']);
});

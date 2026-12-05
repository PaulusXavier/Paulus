// Cadastro do CAS (responsáveis + dependentes + oficinas): cada responsável vale uma família; as variáveis ficam prontas para gráficos e tabelas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cadastroExpandir, cadastroAbaPorTema, cadastroResumoTexto } from '../shared/cadastro-cas.mjs';
import { graficoDesenhar } from '../shared/grafico-cadeia.mjs';
import { agruparResponder } from '../shared/tabela-agrupar.mjs';
import { tabelaLimpar } from '../shared/tabela-limpa.mjs';

const T = (linhas) => linhas.map((l) => l.join('\t')).join('\n');
const RENDA = ['DE R$ 1.215,76 A R$ 1.621,00 (TRÊS QUARTOS A UM SALÁRIO MÍNIMO)', 'ATÉ R$ 405,25 (UM QUARTO DO SALÁRIO MÍNIMO)', 'SEM RENDA', 'DE R$ 3.242,01 A R$ 4.863,00 (DOIS A TRÊS SALÁRIOS MÍNIMOS)', '1 SALARIO', '5MIL', '1621', 'MENOS DE UM SALARIO'];
const CAB_R = ['responsaveis', 'grau_parentesco', 'contato_responsavel', 'num_documento', 'dt_nasc', 'idade', 'nacionalidade', 'genero', 'etnia', 'estado_civil', 'escolaridade', 'num_pessoas_familiar', 'situacao_moradia', 'atididade_remunerada', 'renda_familiar', 'ben_programa_governo', 'direito_imagem', 'termo_autorizacao', 'servidor_responsavel', 'ano_letivo', 'colonia_ferias'];
function resp(nome, o) {
  const d = Object.assign({ par: 'MÃE', idade: '37 ANOS ', nac: 'BRASILEIRO (A)', gen: 'FEMININO', ec: 'SOLTEIRO (A)', esc: 'ENSINO MÉDIO COMPLETO', pes: '4', mor: 'ALUGADA', tra: 'NÃO', ren: RENDA[0], ben: 'BOLSA FAMÍLIA, VALE-GÁS' }, o || {});
  return [nome, d.par, '95 90000-0000', '', '', d.idade, d.nac, d.gen, '', d.ec, d.esc, d.pes, d.mor, d.tra, d.ren, d.ben, 'SIM', 'SIM', 'SERVIDOR A', 'não', ''];
}
const CAB_D = ['responsavel', 'dependentes', 'dependente', 'num_documento', 'genero', 'data_nasc', 'idade', 'nacionalidade', 'etnia', 'Deficiente/qual', 'escolaridade', 'matriculado', 'serie_ano', 'nome_escola', 'endereco_completo', 'condominio', 'Bairro', 'municipio'];
function dep(resp_, tem, nome, o) {
  const d = Object.assign({ gen: 'FEMININO', idade: '07 ANOS ', def: '', esc: 'ENSINO FUNDAMENTAL INCOMPLETO', mat: 'Sim', serie: '2 SERIE', escola: 'ESCOLA MUNICIPAL ALFA', bairro: 'CIDADE SATÉLITE', cond: 'INGÁ' }, o || {});
  return [resp_, tem, nome, '', d.gen, '', d.idade, 'BRASILEIRO (A)', '', d.def, d.esc, d.mat, d.serie, d.escola, 'RUA 1', d.cond, d.bairro, 'BOA VISTA'];
}
function doc() {
  const responsavel = T([['CADASTRO DO RESPONSÁVEL'].concat(Array(20).fill('')), Array(21).fill(''), CAB_R,
    resp('ANA SOUZA', { ren: RENDA[1], pes: '02', idade: '24 ANOS' }),
    resp('ANA SOUZA ', { ren: RENDA[1], tra: 'SIM, TRABALHO FORMAL (PERÍODO INTEGRAL)' }),          // o mesmo responsável cadastrado duas vezes: vale UMA família
    resp('BIA LIMA', { gen: 'MASCULINO', par: 'PAI', ren: RENDA[2], ben: '', mor: 'PRÓPRIA QUITADA', esc: 'ENSINO SUPERIOR COMPLETO', idade: '45 ANOS', pes: '3' }),
    resp('CÉLIA RAMOS', { ren: RENDA[3], pes: '5 PESSOAS', idade: '62 ANOS', ben: 'CESTA DA FAMÍLIA' }),
    resp('DORA NUNES', { ren: RENDA[4], idade: '30' }),
    resp('ELZA PAES', { ren: RENDA[5], pes: '2' }),
    resp('FÁTIMA DIAS', { ren: RENDA[6], pes: '2' }),
    resp('GILDA MOTA', { ren: RENDA[7], pes: '3' })]);
  const dependentes = T([['CADASTRO DE DEPENDENTE'].concat(Array(17).fill('')), Array(18).fill(''), CAB_D,
    dep('ANA SOUZA', 'Sim', 'PEDRO SOUZA', { gen: 'MASCULINO', idade: '10 ANOS', bairro: 'CIDADE SATELITE', def: 'AUTISMO', escola: 'ESC EST OSWALDO CRUZ' }),
    dep('ANA SOUZA', 'Sim', 'LUA SOUZA', { idade: '3 ANOS', mat: 'NÃO', bairro: 'CIDADE SATÉLITE' }),
    dep('ANA SOUZA', 'Sim', 'LUA SOUZA', { idade: '3 ANOS' }),                                       // linha repetida do mesmo dependente
    dep('CÉLIA RAMOS', 'Sim', 'JOÃO RAMOS', { gen: 'MASCULINO', idade: '15 ANOS', bairro: 'JOÃO DE BARRO', cond: '', def: 'NÃO' }),
    dep('DORA NUNES', 'Sim', '', {}),                                                                 // dependente sem nome: não entra na tabela
    dep('GILDA MOTA', 'Não', 'GILDA MOTA', { bairro: 'MURILO TEXEIRA', idade: '40 ANOS' }),          // o próprio adulto se inscreveu: dá o bairro da família, não é dependente
    dep('', 'Não', 'BIA LIMA', { bairro: 'ALVORADA ', idade: '45 ANOS' })]);
  const cabO = ['responsavel', 'dependentes', 'nome', 'atividade_situacao', 'horario', 'bale_I', 'futsal', 'secretariado'];
  const oficinas = T([Array(8).fill(''), Array(8).fill(''), cabO,
    ['ANA SOUZA', 'Sim', 'PEDRO SOUZA', 'FUTSAL', 'NOITE ', '', 'cursando', ''],
    ['ANA SOUZA', 'Sim', 'LUA SOUZA', 'BALÉ I', 'TARDE', 'cursando', '', ''],
    ['', 'Não', 'BIA LIMA', 'SECRETARIADO', 'MANHÃ', '', '', 'concluido'],
    ['', 'Não', 'PESSOA FORA', 'FUTSAL', 'NOITE', '', 'cursando', '']]);
  const escolas = T([['ESTADUAL', 'ESC EST OSWALDO CRUZ'], ['MUNICIPAL', 'ESCOLA MUNICIPAL ALFA'], ['PARTICULAR', 'COLEGIO BETA'], ['MUNICIPAL', 'ESCOLA MUNICIPAL GAMA'], ['ESTADUAL', 'COLEGIO ESTADUAL DELTA']]);
  return { texto: responsavel, folhas: [{ nome: 'responsavel', texto: responsavel }, { nome: 'dependentes', texto: dependentes }, { nome: 'dpse_oficinas', texto: oficinas }, { nome: 'Escolas_Mun_Est', texto: escolas }] };
}
const aba = (d, n) => d.folhas.find((f) => f.nome === n);
function tab(d, n) { const l = aba(d, n).texto.split('\n').map((x) => x.split('\t')); return { cab: l[0], linhas: l.slice(1), col: (nome, i) => l[i + 1][l[0].indexOf(nome)] }; }

test('cadastro: reconhece responsáveis + dependentes + oficinas e cria as abas derivadas', () => {
  const d = cadastroExpandir(doc());
  assert.deepEqual(d.folhas.slice(0, 3).map((f) => f.nome), ['Famílias', 'Dependentes', 'Oficinas']);
  assert.equal(d.folhas.length, 7);
  assert.equal(d.cadastro.familias, 7);               // 8 linhas, 1 responsável repetido (ANA SOUZA)
  assert.equal(d.cadastro.cadastrosRepetidos, 1);
  assert.match(cadastroResumoTexto(d), /7 famílias \(cada responsável conta como uma família\)/);
  assert.equal(cadastroExpandir(d), d);               // já expandido: não mexe de novo
});

test('cadastro: cada responsável é uma família; repetidos juntam e completam os campos em branco', () => {
  const t = tab(cadastroExpandir(doc()), 'Famílias');
  assert.equal(t.linhas.length, 7);
  const ana = t.linhas.findIndex((l) => l[0] === 'Ana Souza');
  assert.equal(t.col('Atividade remunerada', ana), 'Não exerce');   // vale a 1ª linha; "Responsável" com espaço sobrando é a mesma pessoa
  assert.equal(t.col('Nº de dependentes', ana), '2');               // Pedro e Lua (a linha repetida da Lua não conta de novo)
  assert.equal(t.col('Dependentes matriculados', ana), '1');
  assert.equal(t.col('Dependente com deficiência', ana), 'Sim');
  assert.equal(t.col('Idade do dependente mais novo', ana), '3');
});

test('cadastro: sexo, idade de texto ("37 ANOS "), faixa etária, escolaridade e moradia limpos', () => {
  const t = tab(cadastroExpandir(doc()), 'Famílias');
  const bia = t.linhas.findIndex((l) => l[0] === 'Bia Lima');
  assert.equal(t.col('Sexo', bia), 'Masculino'); assert.equal(t.col('Idade', bia), '45'); assert.equal(t.col('Faixa etária', bia), '45 a 49 anos');
  assert.equal(t.col('Escolaridade', bia), '8 · Superior completo'); assert.equal(t.col('Situação da moradia', bia), 'Própria quitada');
  const celia = t.linhas.findIndex((l) => l[0] === 'Célia Ramos');
  assert.equal(t.col('Faixa etária', celia), '60 anos ou mais'); assert.equal(t.col('Pessoas na família', celia), '5'); assert.equal(t.col('Cesta da Família', celia), 'Sim'); assert.equal(t.col('Bolsa Família', celia), 'Não');
  const dora = t.linhas.findIndex((l) => l[0] === 'Dora Nunes'); assert.equal(t.col('Idade', dora), '30');
  const ana = t.linhas.findIndex((l) => l[0] === 'Ana Souza'); assert.equal(t.col('Programas', ana), 'Bolsa Família + Vale-Gás'); assert.equal(t.col('Quantidade de programas', ana), '2');
});

test('cadastro: renda em faixas (formulário, texto livre e número) e renda per capita estimada', () => {
  const t = tab(cadastroExpandir(doc()), 'Famílias'), f = (nome) => { const i = t.linhas.findIndex((l) => l[0] === nome); return t.col('Faixa de renda familiar', i); };
  assert.equal(f('Ana Souza'), '2 · Até 1/4 SM');
  assert.equal(f('Bia Lima'), '1 · Sem renda');
  assert.equal(f('Célia Ramos'), '7 · 2 a 3 SM');
  assert.equal(f('Dora Nunes'), '5 · 3/4 a 1 SM');     // "1 SALARIO" cai no teto da faixa de 3/4 a 1 SM
  assert.equal(f('Elza Paes'), '8 · Mais de 3 SM');     // "5MIL"
  assert.equal(f('Fátima Dias'), '5 · 3/4 a 1 SM');    // 1621 (o salário mínimo)
  assert.equal(f('Gilda Mota'), '4 · 1/2 a 3/4 SM');   // "MENOS DE UM SALARIO" (sem detalhe) fica na faixa média, não vira "sem renda"
  const i = t.linhas.findIndex((l) => l[0] === 'Ana Souza');
  assert.equal(t.col('Renda familiar estimada', i), '203');          // ponto médio da faixa "até R$ 405,25"
  assert.equal(t.col('Renda per capita estimada', i), '102');        // 203 ÷ 2 pessoas
  assert.equal(t.col('Faixa de renda per capita', i), '2 · Até 1/4 SM');
});

test('cadastro: o bairro vem dos dependentes (e do adulto que se inscreveu) e as grafias se juntam', () => {
  const d = cadastroExpandir(doc()), t = tab(d, 'Famílias'), b = (n) => t.col('Bairro', t.linhas.findIndex((l) => l[0] === n));
  assert.equal(b('Ana Souza'), 'Cidade Satélite');    // "CIDADE SATELITE" e "CIDADE SATÉLITE" são o mesmo bairro
  assert.equal(b('Célia Ramos'), 'João de Barro');
  assert.equal(b('Gilda Mota'), 'Murilo Teixeira');   // grafia "TEXEIRA" corrigida; vem da linha em que ela mesma se inscreveu
  assert.equal(b('Bia Lima'), 'Alvorada');            // linha sem responsável na coluna A
  assert.equal(b('Elza Paes'), 'Não informado');
});

test('cadastro: Dependentes só tem dependentes (sem o adulto, sem linha repetida ou sem nome) e traz escola, rede e deficiência', () => {
  const t = tab(cadastroExpandir(doc()), 'Dependentes');
  assert.deepEqual(t.linhas.map((l) => l[0]).sort(), ['João Ramos', 'Lua Souza', 'Pedro Souza']);
  const p = t.linhas.findIndex((l) => l[0] === 'Pedro Souza');
  assert.equal(t.col('Faixa etária', p), '06 a 11 anos'); assert.equal(t.col('Deficiência', p), 'Sim'); assert.equal(t.col('Tipo de deficiência', p), 'TEA (autismo)');
  assert.equal(t.col('Rede de ensino', p), 'Estadual'); assert.equal(t.col('Série/ano', p), '2º ano'); assert.equal(t.col('Faixa de renda familiar', p), '2 · Até 1/4 SM');
  const l = t.linhas.findIndex((x) => x[0] === 'Lua Souza');
  assert.equal(t.col('Faixa etária', l), '00 a 03 anos'); assert.equal(t.col('Matriculado', l), 'Não'); assert.equal(t.col('Rede de ensino', l), 'Municipal'); assert.equal(t.col('Deficiência', l), 'Sem registro');
  const j = t.linhas.findIndex((x) => x[0] === 'João Ramos'); assert.equal(t.col('Deficiência', j), 'Não');
});

test('cadastro: Oficinas vira uma linha por participante × oficina, com nome legível e dados do cadastro', () => {
  const t = tab(cadastroExpandir(doc()), 'Oficinas');
  assert.equal(t.linhas.length, 4);
  const lua = t.linhas.findIndex((l) => l[0] === 'Lua Souza');
  assert.equal(t.col('Oficina', lua), 'Balé I'); assert.equal(t.col('Situação', lua), 'Cursando'); assert.equal(t.col('Faixa etária', lua), '00 a 05 anos'); assert.equal(t.col('Tipo de participante', lua), 'Dependente');
  const bia = t.linhas.findIndex((l) => l[0] === 'Bia Lima');
  assert.equal(t.col('Oficina', bia), 'Secretariado'); assert.equal(t.col('Situação', bia), 'Concluído'); assert.equal(t.col('Tipo de participante', bia), 'Responsável'); assert.equal(t.col('Bairro', bia), 'Alvorada');
  const f = t.linhas.findIndex((l) => l[0] === 'Pessoa Fora'); assert.equal(t.col('Tipo de participante', f), 'Não localizado no cadastro');
});

test('cadastro: sem "aba X" no pedido, a aba vem pelo assunto', () => {
  const d = cadastroExpandir(doc());
  assert.equal(cadastroAbaPorTema(d, 'gráfico de barras da renda por bairro').nome, 'Famílias');
  assert.equal(cadastroAbaPorTema(d, 'quantas famílias por bairro').nome, 'Famílias');
  assert.equal(cadastroAbaPorTema(d, 'quantos dependentes por rede de ensino').nome, 'Dependentes');
  assert.equal(cadastroAbaPorTema(d, 'participantes por oficina').nome, 'Oficinas');
  assert.equal(cadastroAbaPorTema({ folhas: [] }, 'x'), null);
});

test('cadastro: planilha que não é cadastro, com uma aba só ou sem dependentes não muda', () => {
  const simples = { texto: 'a\tb\n1\t2', folhas: [{ nome: 'x', texto: 'a\tb\n1\t2' }, { nome: 'y', texto: 'c\n1' }] };
  assert.equal(cadastroExpandir(simples), simples);
  const uma = { texto: 'a\tb', folhas: [{ nome: 'x', texto: 'a\tb' }] };
  assert.equal(cadastroExpandir(uma), uma);
  assert.equal(cadastroExpandir(null), null);
  const so = { texto: 'x', folhas: [doc().folhas[0], { nome: 'outra', texto: 'z\n1' }] };
  const r = cadastroExpandir(so); assert.deepEqual(r.folhas.slice(0, 2).map((f) => f.nome), ['Famílias', 'Dependentes']);
  assert.equal(tab(r, 'Dependentes').linhas.length, 0);
});

test('cadastro: gráficos e tabelas leem as abas derivadas (bairro, faixa de renda, faixa etária, média por sexo)', () => {
  const d = cadastroExpandir(doc()), fam = tabelaLimpar(aba(d, 'Famílias').texto).texto, dp = tabelaLimpar(aba(d, 'Dependentes').texto).texto;
  assert.ok(graficoDesenhar('gráfico de barras de bairro', fam).svg);
  assert.ok(graficoDesenhar('gráfico de pizza do sexo', fam).svg);
  assert.ok(graficoDesenhar('gráfico de barras da faixa de renda familiar', fam).svg);
  assert.ok(graficoDesenhar('gráfico de barras da rede de ensino', dp).svg);
  const a = agruparResponder('quantas famílias por faixa de renda familiar', fam).texto;
  assert.match(a, /Contagem de registros por Faixa de renda familiar/); assert.doesNotMatch(a, /faixas de 10/);
  assert.match(a, /\| 2 · Até 1\/4 SM \| 1 \|/);
  const m = agruparResponder('média da idade por sexo', fam).texto; assert.match(m, /Média de Idade por Sexo/);
  const b = agruparResponder('quantas famílias por bairro', fam).texto; assert.match(b, /\| Cidade Satélite \| 1 \|/);
  const q = agruparResponder('quantos dependentes por rede de ensino', dp).texto; assert.match(q, /Contagem de registros por Rede de ensino/); assert.doesNotMatch(q, /Nome do dependente/);
});

test('cadastro: o leitor de Excel do console lê até 30 abas e o pacote inclui o módulo', () => {
  const docs = readFileSync(new URL('../console/docs.js', import.meta.url), 'utf8');
  assert.match(docs, /abas\.length < 30/); assert.match(docs, /cheias\.slice\(0, 30\)/);
  assert.match(readFileSync(new URL('../scripts/build.mjs', import.meta.url), 'utf8'), /shared\/cadastro-cas\.mjs/);
});

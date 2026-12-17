import test from 'node:test';
import assert from 'node:assert/strict';
import { ccIndexar, ccBuscarPessoas, ccBuscarCursos, ccComando, ccFicha, ccFichaAoa, ccCurso, ccCursoAbas, ccAcharCab, ccValor } from '../shared/consulta-cadastro.mjs';

// Planilha de mentira no molde do CAS: responsável, dependentes e oficinas (matriz cursando/concluído). Nenhum nome é real.
const resp = [['CADASTRO DO RESPONSÁVEL'], [], ['responsaveis', 'contato_responsavel', 'num_documento', 'dt_nasc', 'genero', 'renda_familiar'],
  ['Ana Pereira Lima', '95 99999-0001', '111.111.111-11', 45000, 'FEMININO', 'ATÉ 1 SM'],
  ['Bruno Costa Rocha', '95 99999-0002', '222.222.222-22', '1980-05-10 00:00:00', 'MASCULINO', '2 SM']];
const dep = [[], [], ['responsavel', 'dependentes', 'dependente', 'num_documento', 'genero', 'data_nasc', 'idade', 'Bairro', 'nome_nome_escola'],
  ['ANA  PEREIRA LIMA', 'Sim', 'Caio Pereira Lima', '333.333.333-33', 'MASCULINO', '2015-03-02 00:00:00', '11 ANOS', 'PRICUMÃ', 'Escola Um'],
  ['Ana Pereira Lima', 'Sim', 'Duda Pereira Lima', '', 'FEMININO', '2018-08-30 00:00:00', '08 ANOS ', 'Pricumã', 'Escola Um']];
const ofi = [[], ['', '', '', 'TOTAIS', 'Manhã: 1 | Tarde: 1 | Noite: 2', 'Cursando: 3'], ['responsavel', 'dependentes', 'nome', 'atividade_situacao', 'horario', 'bale_I', 'jiu_jitsu'],
  ['Ana Pereira Lima', 'Sim', 'Caio Pereira Lima', 'JIU-JITSU', 'TARDE', '', 'cursando'],
  ['Ana Pereira Lima', 'Sim', 'Duda Pereira Lima', 'BALÉ I', 'TARDE ', 'CURSANDO', ''],
  ['Bruno Costa Rocha', 'Não', '', 'JIU-JITSU', 'NOITE', '', 'concluido'],
  ['Bruno Costa Rocha', 'Não', '', 'JIU-JITSU', 'NOITE', '', 'concluido']];
const fontes = [{ nome: 'cad.xlsx', abas: [{ nome: 'responsavel', linhas: resp }, { nome: 'dependentes', linhas: dep }, { nome: 'dpse_oficinas', linhas: ofi }] }];
const HOJE = new Date(Date.UTC(2026, 11, 16));
const ind = () => ccIndexar(fontes, { hoje: HOJE });

test('cabeçalho: pula título e linha de totais', () => {
  assert.equal(ccAcharCab(resp), 2);
  assert.equal(ccAcharCab(ofi), 2);
});

test('valores: data em número de série e ISO viram dd/mm/aaaa; NIS recupera zeros', () => {
  assert.equal(ccValor(45000, 'dt_nasc'), '15/03/2023');
  assert.equal(ccValor('1980-05-10 00:00:00', 'dt_nasc'), '10/05/1980');
  assert.equal(ccValor(12345678, 'NIS'), '00012345678');
});

test('indexa pessoas por nome sem acento/caixa/espaço duplo e liga dependentes ao responsável', () => {
  const i = ind();
  const ana = ccBuscarPessoas(i, 'ana pereira');
  assert.equal(ana.length, 1);
  const f = ccFicha(i, ana[0].chave);
  assert.deepEqual(f.familia.map((x) => x.nome).sort(), ['Caio Pereira Lima', 'Duda Pereira Lima']);
  assert.equal(f.registros.length, 1);
  assert.equal(f.vinculados.length, 4);   // 2 dependentes + 2 inscrições em oficina
  assert.equal(f.docs[0], '11111111111');
});

test('busca por CPF com pontuação, por sobrenome e por prefixo', () => {
  const i = ind();
  assert.equal(ccBuscarPessoas(i, '333.333.333-33')[0].nome, 'Caio Pereira Lima');
  assert.equal(ccBuscarPessoas(i, 'pereira').length, 3);
  assert.equal(ccBuscarPessoas(i, 'bru cos')[0].nome, 'Bruno Costa Rocha');
  assert.equal(ccBuscarPessoas(i, 'zzz').length, 0);
});

test('perfil do dependente herda bairro do cadastro e idade do texto "11 ANOS"; responsável sem nome de dependente participa como ele mesmo', () => {
  const i = ind();
  const caio = ccFicha(i, ccBuscarPessoas(i, 'caio')[0].chave);
  assert.equal(caio.perfil.idade, 11);
  assert.equal(caio.perfil.bairro, 'PRICUMÃ');
  assert.equal(caio.perfil.responsavel, 'Ana Pereira Lima');
  const bruno = ccFicha(i, ccBuscarPessoas(i, 'bruno')[0].chave);
  assert.equal(bruno.cursos.length, 1);
  assert.equal(bruno.cursos[0].situacao, 'Concluído');
});

test('cursos: matriz vira curso com participantes; linha repetida conta uma vez; nome vem da inscrição', () => {
  const i = ind();
  const lista = ccBuscarCursos(i, '');
  assert.deepEqual(lista.map((c) => c.nome).sort(), ['Balé I', 'Jiu-jitsu']);
  const jj = ccCurso(i, lista.filter((c) => c.nome === 'Jiu-jitsu')[0].chave);
  assert.equal(jj.total, 2);
  assert.equal(jj.cursando, 1);
  assert.equal(jj.concluido, 1);
  assert.ok(jj.participantes.some((p) => p.nome === 'Caio Pereira Lima' && p.bairro === 'PRICUMÃ'));
  const abas = ccCursoAbas(jj);
  assert.equal(abas[0].aoa[0][0], 'Nome');
  assert.equal(abas[0].aoa.length, 3);
});

test('responsável vê os cursos dos dependentes na ficha', () => {
  const i = ind();
  const f = ccFicha(i, ccBuscarPessoas(i, 'ana pereira')[0].chave);
  assert.deepEqual(f.cursos.map((c) => c.curso).sort(), ['Balé I', 'Jiu-jitsu']);
});

test('comandos de texto', () => {
  const i = ind();
  assert.equal(ccComando(i, 'curso jiu').cursos[0].nome, 'Jiu-jitsu');
  assert.equal(ccComando(i, 'cursos').cursos.length, 2);
  assert.equal(ccComando(i, 'ficha de caio').pessoas[0].nome, 'Caio Pereira Lima');
  assert.equal(ccComando(i, 'cpf 333.333.333-33').pessoas.length, 1);
  const b = ccComando(i, 'bairro: pricuma');
  assert.equal(b.tipo, 'campo'); assert.equal(b.pessoas.length, 2);
  assert.equal(ccComando(i, 'jiu').tipo, 'cursos');
  assert.equal(ccComando(i, 'nada disso').tipo, 'vazio');
});

test('ficha vira linhas Seção | Origem | Campo | Valor', () => {
  const i = ind(), f = ccFicha(i, ccBuscarPessoas(i, 'caio')[0].chave), aoa = ccFichaAoa(f);
  assert.deepEqual(aoa[0], ['Seção', 'Origem', 'Campo', 'Valor']);
  assert.ok(aoa.some((l) => l[2] === 'Bairro' && l[3] === 'PRICUMÃ'));
  assert.ok(aoa.some((l) => l[0] === 'Cursos'));
});

test('planilha sem coluna de nome não quebra', () => {
  const i = ccIndexar([{ nome: 'x', abas: [{ nome: 'a', linhas: [['a', 'b', 'c'], [1, 2, 3], [4, 5, 6]] }] }]);
  assert.equal(i.resumo.pessoas, 0);
  assert.deepEqual(ccBuscarPessoas(i, 'x'), []);
});

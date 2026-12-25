// Busca do chat: jeito falado de pedir, grafia parecida, filtros combinados, parentesco e “e o telefone?”. Planilha de mentira no molde do CAS; nenhum nome é real.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { buscaChatResponder, buscaChatResponderIndice, buscaChatFontes } from '../shared/busca-chat.mjs';
import { ccIndexar, ccBuscarPessoas } from '../shared/consulta-cadastro.mjs';
import { bcfSom, bcfParecidos } from '../shared/busca-chat-filtros.mjs';
import { juntar } from '../scripts/build.mjs';

const tsv = (l) => l.map((x) => x.join('\t')).join('\n');
const folhas = [
  { nome: 'responsavel', texto: tsv([['CADASTRO DO RESPONSÁVEL'], [], ['responsaveis', 'contato_responsavel', 'num_documento', 'dt_nasc', 'genero', 'renda_familiar'],
    ['Ana Pereira Lima', '95 99999-0001', '111.111.111-11', '30000', 'FEMININO', '1 SM'], ['Thiago de Souza Rocha', '95 99999-0002', '222.222.222-22', '29351', 'MASCULINO', '2 SM'], ['Maria da Conceição Silva', '95 99999-0003', '444.444.444-44', '30000', 'FEMININO', '3 SM']]) },
  { nome: 'dependentes', texto: tsv([[], [], ['responsavel', 'dependentes', 'dependente', 'num_documento', 'genero', 'data_nasc', 'idade', 'Bairro', 'nome_escola'],
    ['Ana Pereira Lima', 'Sim', 'Caio Pereira Lima', '333.333.333-33', 'MASCULINO', '42365', '11 ANOS', 'PRICUMÃ', 'Escola Um'], ['Ana Pereira Lima', 'Sim', 'Duda Pereira Lima', '', 'FEMININO', '43342', '08 ANOS', 'Pricumã', 'Escola Um'],
    ['Maria da Conceição Silva', 'Sim', 'Heloísa Silva', '555.555.555-55', 'FEMININO', '44000', '06 ANOS', 'CARANÃ', 'Escola Dois']]) },
  { nome: 'oficinas', texto: tsv([[], ['', '', '', 'TOTAIS', 'Cursando: 3'], ['responsavel', 'dependentes', 'nome', 'atividade_situacao', 'horario', 'bale_I', 'jiu_jitsu'],
    ['Ana Pereira Lima', 'Sim', 'Caio Pereira Lima', 'JIU-JITSU', 'TARDE', '', 'cursando'], ['Ana Pereira Lima', 'Sim', 'Duda Pereira Lima', 'BALÉ I', 'TARDE', 'CURSANDO', ''], ['Maria da Conceição Silva', 'Sim', 'Heloísa Silva', 'BALÉ I', 'MANHÃ', 'CURSANDO', '']]) }
];
const doc = () => ({ nome: 'cad.xlsx', texto: 'x', folhas });
const R = (q, d = doc()) => buscaChatResponder(q, d);
const nomes = (r) => r.resultado.pessoas.map((p) => p.nome);

test('jeito falado de pedir acha a pessoa', () => {
  ['busca a Ana', 'procura o thiago', 'você pode achar a heloisa?', 'tem alguma Ana?', 'me mostra a ficha do Thiago'].forEach((q) => assert.equal(R(q)?.tipo, 'consulta', q));
});

test('outra grafia: mesma pronúncia abre avisando; erro de digitação só sugere', () => {
  assert.equal(bcfSom('thiago'), bcfSom('tiago'));
  assert.equal(bcfSom('souza'), bcfSom('sousa'));
  const a = R('ficha de Tiago Sousa');
  assert.match(a.texto, /mesma pronúncia/); assert.match(a.texto, /95 99999-0002/); assert.equal(a.aproximado, true);
  const b = R('buscar Thiago Rochha Souza');
  assert.match(b.texto, /Thiago de Souza Rocha/);
  const c = R('buscar Thiago Rocho');
  assert.match(c.texto, /Você quis dizer/); assert.doesNotMatch(c.texto, /222\.222|99999/);
  assert.match(R('telefone do Tiago Rocho').texto, /Você quis dizer/);
  assert.deepEqual(bcfParecidos(ccIndexar(buscaChatFontes(doc())), 'zzzz xyz'), []);
});

test('“Maria da Silva” acha “Maria da Conceição Silva” (de/da/do não atrapalham)', () => {
  assert.equal(ccBuscarPessoas(ccIndexar(buscaChatFontes(doc())), 'maria da silva')[0].nome, 'Maria da Conceição Silva');
});

test('filtros combinados, com ou sem verbo', () => {
  assert.deepEqual(nomes(R('quem faz balé')), ['Duda Pereira Lima', 'Heloísa Silva']);
  assert.deepEqual(nomes(R('quem mora no Pricumã e faz balé')), ['Duda Pereira Lima']);
  assert.deepEqual(nomes(R('meninos do jiu jitsu')), ['Caio Pereira Lima']);
  assert.deepEqual(nomes(R('crianças de 6 a 7 anos')), ['Heloísa Silva']);
  assert.deepEqual(nomes(R('balé de manhã')), ['Heloísa Silva']);
  assert.deepEqual(nomes(R('alunos do jiu jitsu')), ['Caio Pereira Lima']);
  assert.match(R('quantas crianças fazem balé').texto, /^2 pessoa\(s\)/);
  assert.deepEqual(nomes(R('aniversariantes de dezembro')), ['Caio Pereira Lima']);
  assert.match(R('meninos do balé').texto, /Ninguém nas planilhas/);
  assert.match(R('Caio do jiu jitsu').texto, /Caio Pereira Lima/);
  assert.match(R('buscar pricuma').texto, /Duda Pereira Lima/);
});

test('parentesco: o dado é do responsável', () => {
  const r = R('qual o telefone da mãe do Caio');
  assert.match(r.texto, /Responsável por Caio Pereira Lima/); assert.match(r.texto, /95 99999-0001/);
  assert.match(R('telefone do responsável pela Heloísa').texto, /95 99999-0003/);
});

test('“e o telefone?” continua na última pessoa; depois de uma lista, não', () => {
  const d = doc();
  R('ficha de Thiago de Souza Rocha', d);
  assert.match(R('e o telefone?', d).texto, /95 99999-0002/);
  assert.match(R('qual o cpf dele', d).texto, /222\.222\.222-22/);
  R('quem faz balé', d);
  assert.equal(R('e o telefone?', d), null);
});

test('mais jeitos de perguntar um dado', () => {
  assert.match(R('quantos anos tem a duda').texto, /08 ANOS/);
  assert.match(R('onde mora o caio').texto, /PRICUMÃ/);
  assert.match(R('número da Heloisa').texto, /95 99999-0003/);
});

test('conversa, norma e conta continuam seguindo o fluxo de sempre', () => {
  ['oi', 'bom dia', 'o que é busca ativa?', 'busca ativa no CRAS', 'procure a portaria 1221', 'o que é o balé?', 'quem tem direito ao BPC', 'violência contra mulheres', 'crianças e adolescentes', 'idosos', 'quantos dependentes tem', 'quantos anos tem o SUAS', 'a criança de 6 anos não dorme', 'quem é o responsável pelo CRAS', 'abre o relógio', 'mostra as notas', 'ver o clima', 'boa noite', 'mostra o gráfico por bairro'].forEach((q) => assert.equal(R(q), null, q));
});

test('“não” nunca devolve a lista ao contrário', () => {
  assert.deepEqual(nomes(R('quem não mora no bairro pricumã')), ['Heloísa Silva', 'Maria da Conceição Silva']);
  assert.ok(!nomes(R('quem não faz balé')).includes('Duda Pereira Lima'));
  assert.deepEqual(nomes(R('dependentes fora do Pricumã')), ['Heloísa Silva']);
  assert.ok(!nomes(R('quem não mora no Pricumã')).includes('Ana Pereira Lima'), 'a mãe mora com os filhos');
  const r = R('quem não mora com bairro pricumã');
  assert.ok(!r || !/Caio|Duda/.test(r.texto), 'negação que não entendi não vira lista de quem mora lá');
});

test('“ou” soma, “e” entre cursos exige os dois, escola pela coluna nome_escola', () => {
  assert.equal(nomes(R('quem mora no Pricumã ou no Caranã')).length, 5);
  assert.equal(nomes(R('meninos e meninas do balé')).length, 2);
  assert.match(R('quem faz balé e jiu jitsu').texto, /Ninguém/);
  assert.equal(nomes(R('quem faz balé ou jiu jitsu')).length, 3);
  assert.deepEqual(nomes(R('quem estuda na Escola Dois')), ['Heloísa Silva']);
  assert.ok(!nomes(R('quem está sem escola')).includes('Caio Pereira Lima'));
});

test('negação que não dá para aplicar avisa, em vez de outro atalho ignorar o “não”', () => {
  assert.match(R('quem não é menina do balé').texto, /Não consegui aplicar/);
  assert.match(R('crianças que não têm 6 anos, quais são?').texto, /Não consegui aplicar/);
  assert.equal(R('a criança de 6 anos não dorme'), null);
  assert.deepEqual(nomes(R('quem não faz jiu jitsu nem balé')), ['Ana Pereira Lima', 'Maria da Conceição Silva', 'Thiago de Souza Rocha']);
});

test('campo em branco, telefones da lista e aniversários da semana', () => {
  assert.deepEqual(nomes(R('crianças sem CPF')), ['Duda Pereira Lima']);
  assert.match(R('dependentes sem CPF').texto, /campo em branco/);
  assert.match(R('telefones de quem faz balé').texto, /Duda Pereira Lima.*tel\. 95 99999-0001/);
  const ind = ccIndexar(buscaChatFontes(doc()), { hoje: new Date(2026, 11, 24, 20, 0) });
  assert.deepEqual(nomes(buscaChatResponderIndice('aniversariantes da semana', ind)), ['Caio Pereira Lima']);
  assert.equal(buscaChatResponderIndice('aniversariantes de hoje', ind).naoAchou, true);
});

test('“desses…” refina a última lista e “ver mais” continua', () => {
  const d = doc();
  R('quem faz balé', d);
  assert.deepEqual(nomes(R('desses, quem mora no Pricumã?', d)), ['Duda Pereira Lima']);
  R('quem faz balé', d);
  assert.match(R('telefones deles', d).texto, /tel\. 95 99999-0003/);
  const l = [['CAD'], [], ['responsaveis', 'contato_responsavel', 'genero']];
  for (let i = 0; i < 40; i++) l.push(['Marta Souza N' + String.fromCharCode(65 + (i % 26)) + 'q'.repeat(1 + Math.floor(i / 26)), '95 ' + i, i % 2 ? 'FEMININO' : 'MASCULINO']);
  const g = { nome: 'g.xlsx', texto: 'x', folhas: [{ nome: 'responsavel', texto: tsv(l) }] };
  assert.deepEqual(R('buscar marta', g).sugestoes.length > 0, true);
  assert.match(R('ver mais', g).texto, /16 a 30 de 40/);
  assert.match(R('mais', g).texto, /31 a 40 de 40/);
  assert.equal(R('mais', g), null);
  assert.equal(R('só os meninos', g).resultado.pessoas.length, 20);
});

// cabeçalhos no molde do cadastro do CAS: nome_nome_escola, condominio, matriculado, serie_ano
const casDoc = () => {
  const D = ['responsavel', 'dependentes', 'dependente', 'num_documento', 'genero', 'data_nasc', 'idade', 'matriculado', 'serie_ano', 'nome_nome_escola', 'condominio', 'Bairro'];
  return { nome: 'cas.xlsx', texto: 'x', folhas: [
    { nome: 'responsavel', texto: tsv([['CAD'], [], ['responsaveis', 'contato_responsavel', 'num_documento', 'idade'], ['Nair Teste', '95 1', '111.111.111-11', '44 ANOS'], ['Olga Exemplo', '', '222.222.222-22', '46 ANOS']]) },
    { nome: 'dependentes', texto: tsv([[], [], D, ['Nair Teste', 'Sim', 'Pio Teste', '333.333.333-33', 'M', '', '10 ANOS', 'Sim', '4 SERIE', 'ESC EST OSWALDO CRUZ', 'INGÁ', 'CIDADE SATÉLITE'],
      ['Nair Teste', 'Sim', 'Lis Teste', '', 'F', '', '3 ANOS', 'NÃO', '', '', 'INGÁ', 'CIDADE SATÉLITE'], ['Olga Exemplo', 'Sim', 'Rui Exemplo', '444.444.444-44', 'M', '', '15 ANOS', 'Sim', '1 SERIE', 'ESCOLA MUNICIPAL ALFA', '', 'MURILO TEXEIRA']]) },
    { nome: 'oficinas', texto: tsv([[], ['', '', '', 'TOTAIS'], ['responsavel', 'dependentes', 'nome', 'atividade_situacao', 'horario', 'bale_I', 'jiu_jitsu'], ['Nair Teste', 'Sim', 'Lis Teste', 'BALÉ I', 'TARDE', 'CURSANDO', ''], ['Olga Exemplo', 'Sim', 'Rui Exemplo', 'JIU-JITSU', 'NOITE', '', 'cursando']]) }
  ] };
};

test('cadastro do CAS: família no mesmo bairro, escola curta, digitação em bairro e curso, matrícula, condomínio e série', () => {
  const Q = (q) => R(q, casDoc());
  assert.deepEqual(nomes(Q('quem mora no Cidade Satélite')), ['Lis Teste', 'Nair Teste', 'Pio Teste']);
  assert.deepEqual(nomes(Q('quem mora no condomínio Ingá')), ['Lis Teste', 'Nair Teste', 'Pio Teste']);
  assert.deepEqual(nomes(Q('quem estuda no Oswaldo Cruz')), ['Pio Teste']);
  assert.deepEqual(nomes(Q('quem estuda na escola alfa')), ['Rui Exemplo']);
  assert.deepEqual(nomes(Q('quem mora no Murilo Teixeira')), ['Olga Exemplo', 'Rui Exemplo']);
  assert.deepEqual(nomes(Q('quem faz jiujitso')), ['Rui Exemplo']);
  assert.deepEqual(nomes(Q('quem não está matriculado')), ['Lis Teste']);
  assert.match(Q('série do Pio').texto, /4 SERIE/);
  assert.match(Q('condomínio do Pio').texto, /INGÁ/);
  assert.match(Q('bairro da Nair').texto, /CIDADE SATÉLITE/);
  assert.match(Q('série da Nair').texto, /não está preenchido/);
});

test('pendências do cadastro e ajuda da busca', () => {
  const p = R('pendências do cadastro', casDoc());
  assert.match(p.texto, /1 sem CPF\/documento/); assert.match(p.texto, /1 sem telefone|2 sem telefone/); assert.match(p.texto, /não matriculados/);
  assert.ok(p.cadastro.itens.every((i) => R(i.pedido, casDoc())?.tipo === 'consulta'), 'cada item abre a sua lista');
  const a = R('o que posso buscar?', casDoc());
  assert.match(a.texto, /quem faz Balé I/);
  assert.equal(R('o que posso fazer hoje?', casDoc()), null);
});

test('integração no app montado: responde no aparelho, sem rede', async () => {
  let chamadas = 0;
  const sandbox = { self: {}, fetch: async () => { chamadas++; throw new Error('não deve haver rede'); }, TextDecoder, AbortController, setTimeout, clearTimeout, navigator: { onLine: true } };
  vm.runInNewContext(juntar(), sandbox);
  const P = sandbox.self.Paulus, d = doc(), ind = P.cadastroBusca.indexar(buscaChatFontes(doc()));
  for (const q of ['procura o thiago', 'quem faz balé', 'meninas do balé', 'aniversariantes de dezembro', 'crianças de 6 a 10 anos', 'quantas crianças fazem balé', 'quem não faz balé', 'quem faz balé', 'desses, quem mora no Pricumã', 'telefones deles', 'pendências do cadastro', 'o que posso buscar?', 'qual o telefone da mãe do Caio', 'e o telefone?', 'quantos anos tem a duda', 'onde mora o caio']) {
    const r = await P.perguntar(q, { documento: d });
    assert.equal(r.tipo, 'consulta', q); assert.equal(r.sensivel, true, q);
    const x = await P.perguntar(q, { cadastroIndice: ind });
    assert.equal(x.tipo, 'consulta', 'aba: ' + q);
  }
  assert.equal(chamadas, 0);
});

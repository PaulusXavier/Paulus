// Busca por pessoa, curso e dado do cadastro DIRETO NO CHAT (shared/busca-chat.mjs). Planilha de mentira no molde do CAS; nenhum nome é real.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { buscaChatResponder, buscaChatPedido, buscaChatFontes } from '../shared/busca-chat.mjs';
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
    assert.ok(r, q); assert.match(r.texto, /2 pessoa\(s\) com Bairro/); assert.match(r.texto, /Caio Pereira Lima/);
  });
});

test('lista por coluna com valor parecido com nome não vira ficha de outra pessoa', () => {
  const r = buscaChatResponder('quem mora no bairro joão de barro', doc());
  assert.match(r.texto, /1 pessoa\(s\) com Bairro/); assert.match(r.texto, /João Barros Neto/);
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

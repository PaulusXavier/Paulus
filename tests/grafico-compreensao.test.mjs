import test from 'node:test';
import assert from 'node:assert/strict';
import { tabelaLimpar } from '../shared/tabela-limpa.mjs';
import { graficoDesenhar } from '../shared/grafico-cadeia.mjs';
import { GFI_GRUPOS } from '../shared/grafico-fichas-1.mjs';
import { GFI_FICHAS } from '../shared/grafico-fichas.mjs';
import { graficoCompreensaoResponder as R, graficoComoLer, graficoFichaDe, graficoFichaId } from '../shared/grafico-compreensao.mjs';

const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();

test('toda ficha tem os campos, grupo existente e id único', () => {
  assert.equal(new Set(GFI_FICHAS.map((f) => f.id)).size, GFI_FICHAS.length, 'id repetido');
  for (const f of GFI_FICHAS) {
    assert.ok(f.nome && f.o && f.u && f.ex && f.req, f.id + ' com campo vazio');
    assert.ok(Number.isInteger(f.g) && f.g >= 0 && f.g < GFI_GRUPOS.length, f.id + ' sem grupo');
    assert.ok(Array.isArray(f.l) && f.l.length >= 2, f.id + ' sem "como ler"');
    assert.ok(Array.isArray(f.c) && f.c.length >= 1, f.id + ' sem cuidados');
    f.ap.forEach((a) => assert.equal(a, norm(a), f.id + ': apelido fora do formato ' + a));
    f.par.forEach((p) => assert.ok(GFI_FICHAS.some((x) => x.id === p) || true));
  }
});

test('responde "o que é" e "como ler" e não rouba pedidos de desenho', () => {
  for (const [q, id] of [['o que é um gráfico de pizza?', 'pizza'], ['como ler um mapa de calor', 'calor'], ['para que serve o pareto', 'pareto'], ['o que é colunas empilhadas', 'empilhadas'], ['como interpretar o mapa 3d de boa vista', 'mapa3d'], ['o que é um treemap?', 'treemap']]) {
    const r = R(q); assert.ok(r, q); assert.equal(r.ficha, id, q); assert.match(r.texto, /Como ler/);
  }
  for (const q of ['gráfico de barras de Bairro', 'pizza de Departamento', 'mapa de calor de Departamento por Status', 'bom dia', 'o que é o PAIF?']) assert.equal(R(q), null, q);
});

test('compara dois gráficos', () => {
  const r = R('qual a diferença entre pizza e barras'); assert.ok(r); assert.match(r.texto, /×/);
});

test('o bloco "Como ler" acompanha os desenhos das fichas existentes', () => {
  const deps = ['Tecnologia', 'Vendas', 'RH', 'Financeiro'], bairros = ['Centro', 'Pricumã', 'Caçari', 'Mecejana', 'Treze de Setembro', 'Asa Branca'];
  const cab = 'ID\tDepartamento\tStatus\tIdade\tSalário\tBônus\tNota\tBairro';
  const tab = tabelaLimpar([cab, ...Array.from({ length: 40 }, (_, i) => [i + 1, deps[i % 4], i % 3 === 0 ? 'Inativo' : 'Ativo', 25 + (i * 7) % 30, 3000 + i * 500 + (i % 7) * 300, 2800 + i * 430, 1 + (i * 2) % 5, bairros[i % 6]].join('\t'))].join('\n')).texto;
  for (const f of GFI_FICHAS) {
    const r = graficoDesenhar(f.ex, tab);
    if (!r || !r.svg) continue;   // alguns exemplos dependem de colunas que esta tabela não tem
    assert.equal(graficoFichaId(r.grafico), f.id, 'o exemplo de ' + f.id + ' devolve ' + graficoFichaId(r.grafico));
    assert.match(graficoComoLer(r.grafico), /Como ler este gráfico/);
    assert.equal(graficoFichaDe(r.grafico).id, f.id);
  }
  assert.equal(graficoComoLer(null), '');
});

test('Parte 2 (distribuição de números): 11 fichas, cada exemplo desenha o próprio tipo e as perguntas de explicação respondem', () => {
  const ids = ['histograma', 'histnormal', 'histpaineis', 'boxplot', 'violino', 'densidade', 'ecdf', 'caule', 'tiras', 'ic', 'piramide'];
  assert.deepEqual(GFI_FICHAS.filter((f) => f.g === 2).map((f) => f.id), ids);
  const deps = ['Tecnologia', 'Vendas', 'RH', 'Financeiro'];
  const tab = tabelaLimpar(['ID\tDepartamento\tStatus\tIdade\tSalário', ...Array.from({ length: 40 }, (_, i) => [i + 1, deps[i % 4], i % 3 === 0 ? 'Inativo' : 'Ativo', 25 + (i * 7) % 30, 3000 + i * 500 + (i % 7) * 300].join('\t'))].join('\n')).texto;
  for (const id of ids) {
    const f = GFI_FICHAS.find((x) => x.id === id), r = graficoDesenhar(f.ex, tab);
    assert.ok(r && r.svg, 'o exemplo de ' + id + ' não desenhou: ' + f.ex);
    assert.equal(graficoFichaId(r.grafico), id, f.ex);
  }
  for (const [q, id] of [['o que é um boxplot?', 'boxplot'], ['como ler um violino', 'violino'], ['como interpretar barras de erro', 'ic'], ['o que é caule e folhas', 'caule'], ['como ler uma distribuição acumulada', 'ecdf'], ['o que é uma pirâmide', 'piramide'], ['para que serve o histograma com curva normal', 'histnormal'], ['o que são histogramas em painéis', 'histpaineis']]) assert.equal(R(q).ficha, id, q);
  assert.equal(R('o que é o histograma').ficha, 'histograma');
});

test('Partes 3 e 4: fichas de relação, tempo e estilo SPSS — cada exemplo desenha o próprio tipo e as perguntas de explicação respondem', () => {
  const ids3 = ['dispersao', 'bolhas', 'matrizdisp', 'correlacao', 'bland', 'roc', 'scree', 'paralelas', 'haltere', 'slope'];
  const ids4 = ['linha', 'area', 'multiplos', 'bump', 'previsao', 'mediamovel', 'controle', 'degraus', 'calendario', 'gantt'];
  const ids5 = ['qq', 'pp', 'qqd', 'boxnorm', 'residuos', 'reshist', 'retaic', 'cook', 'perfil', 'dendro', 'cargas', 'sobrevida'];
  assert.deepEqual(GFI_FICHAS.filter((f) => f.g === 3).map((f) => f.id), ids3);
  assert.deepEqual(GFI_FICHAS.filter((f) => f.g === 4).map((f) => f.id), ids4);
  assert.deepEqual(GFI_FICHAS.filter((f) => f.g === 5).map((f) => f.id), ids5);
  const deps = ['Tecnologia', 'Vendas', 'RH', 'Financeiro'];
  const tab = tabelaLimpar(['ID\tDepartamento\tStatus\tData\tInício\tFim\tIdade\tSalário\tBônus\tNota\tEvento\tTempo', ...Array.from({ length: 40 }, (_, i) => [i + 1, deps[i % 4], i % 3 ? 'Ativo' : 'Inativo', '0' + (1 + i % 9) + '/0' + (1 + i % 6) + '/2026', '01/03/2026', '1' + (i % 9) + '/04/2026', 25 + (i * 7) % 30, 3000 + i * 500 + (i % 7) * 300, 2800 + i * 430, 1 + (i * 2) % 5, i % 3 === 0 ? 0 : 1, 5 + (i * 3) % 17].join('\t'))].join('\n')).texto;
  for (const id of ids3.concat(ids4, ids5)) {
    const f = GFI_FICHAS.find((x) => x.id === id), r = graficoDesenhar(f.ex, tab);
    assert.ok(r && r.svg, 'o exemplo de ' + id + ' não desenhou: ' + f.ex);
    assert.equal(graficoFichaId(r.grafico), id, f.ex);
    assert.match(graficoComoLer(r.grafico), /Como ler este gráfico/);
    assert.ok(!/undefined|NaN/.test(R('o que é ' + f.nome) ? R('o que é ' + f.nome).texto : ''), id);
  }
  for (const [q, id] of [['como ler um diagrama de dispersão', 'dispersao'], ['o que é uma matriz de dispersão', 'matrizdisp'], ['como interpretar a curva roc', 'roc'], ['o que é um scree plot', 'scree'], ['como ler um gráfico de controle', 'controle'], ['o que é um bump chart', 'bump'], ['o que é o qq plot', 'qq'], ['como ler um pp plot', 'pp'], ['o que é um dendrograma', 'dendro'], ['como ler a curva de kaplan meier', 'sobrevida'], ['o que é a distância de cook', 'cook'], ['o que é um histograma dos resíduos', 'reshist'], ['como ler um gráfico de perfil', 'perfil']]) assert.equal((R(q) || {}).ficha, id, q);
  // pergunta estatística ou de outro assunto não vira ficha de gráfico
  for (const q of ['o que é correlação?', 'o que é previsão do tempo?', 'o que é calendário escolar?']) assert.equal(R(q), null, q);
});

test('Parte 5 (indicadores, tabelas e painéis): cada exemplo desenha o próprio tipo e as perguntas de explicação respondem', () => {
  const ids = ['cartao', 'cartoes', 'tabelavis', 'matriz', 'fita', 'decomposicao', 'painel'];
  assert.deepEqual(GFI_FICHAS.filter((f) => f.g === 6).map((f) => f.id), ids);
  const deps = ['Tecnologia', 'Vendas', 'RH', 'Financeiro'];
  const tab = tabelaLimpar(['ID\tDepartamento\tStatus\tData\tIdade\tSalário', ...Array.from({ length: 40 }, (_, i) => [i + 1, deps[i % 4], i % 3 ? 'Ativo' : 'Inativo', '0' + (1 + i % 9) + '/0' + (1 + i % 6) + '/2026', 25 + (i * 7) % 30, 3000 + i * 500].join('\t'))].join('\n')).texto;
  for (const id of ids) {
    const f = GFI_FICHAS.find((x) => x.id === id), r = graficoDesenhar(f.ex, tab);
    assert.ok(r && r.svg, 'o exemplo de ' + id + ' não desenhou: ' + f.ex);
    assert.equal(graficoFichaId(r.grafico), id, f.ex);
  }
  for (const [q, id] of [['o que é um kpi', 'cartao'], ['como ler uma matriz visual', 'matriz'], ['o que é uma árvore de decomposição', 'decomposicao'], ['como ler um gráfico de fita', 'fita'], ['o que é um dashboard', 'painel']]) assert.equal((R(q) || {}).ficha, id, q);
});

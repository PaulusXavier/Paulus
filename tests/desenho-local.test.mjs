import test from 'node:test';
import assert from 'node:assert/strict';
import { desenhoSVG, desenhoDeBloco, desenhoResponder, desenhoLerPedido, DESENHO_TIPOS } from '../shared/desenho.mjs';
import { pedidoDeDesenho } from '../shared/pedido.mjs';
import { montarMensagens } from '../worker/prompt.mjs';
import { APPS } from '../worker/apps.mjs';

const AMOSTRAS = {
  fluxograma: { tipo: 'fluxograma', nos: [{ id: 'a', texto: 'Início' }, 'Acolhida', 'Demanda do CRAS?', 'Escuta', 'Encaminhar', 'Fim'], ligacoes: [['a', 'Acolhida'], ['Acolhida', 'Demanda do CRAS?'], ['Demanda do CRAS?', 'Escuta', 'sim'], ['Demanda do CRAS?', 'Encaminhar', 'não'], ['Escuta', 'Fim'], ['Encaminhar', 'Fim'], ['Escuta', 'Acolhida', 'reavaliar']] },
  organograma: { tipo: 'organograma', raiz: { texto: 'Coordenação', filhos: [{ texto: 'Equipe', filhos: ['A', 'B', 'C', 'D', 'E'] }, 'Apoio'] } },
  'mapa-mental': { tipo: 'mapa-mental', centro: 'Rede', ramos: [{ texto: 'Saúde', filhos: ['UBS'] }, { texto: 'Educação' }, 'Assistência'] },
  'linha-tempo': { tipo: 'linha-tempo', eventos: [{ data: '1988', titulo: 'Constituição' }, { data: '2004', titulo: 'PNAS' }] },
  ciclo: { tipo: 'ciclo', etapas: ['a', 'b', 'c', 'd'] },
  matriz: { tipo: 'matriz', quadrantes: ['a', 'b', 'c', 'd'] },
  venn: { tipo: 'venn', conjuntos: ['A', 'B', 'C'], centro: 'comum' },
  piramide: { tipo: 'piramide', niveis: ['a', 'b', 'c'] },
  funil: { tipo: 'funil', niveis: ['a', 'b', 'c'] },
  comparativo: { tipo: 'comparativo', colunas: [{ titulo: 'A', itens: ['x'] }, { titulo: 'B', itens: ['y'] }] },
  ecomapa: { tipo: 'ecomapa', centro: 'Família', conexoes: [{ texto: 'UBS', vinculo: 'forte', icone: 'saude' }, { texto: 'Escola', vinculo: 'fraco' }, { texto: 'Vizinhança', vinculo: 'conflito' }] },
  infografico: { tipo: 'infografico', itens: [{ valor: '12', rotulo: 'Famílias', icone: 'grupo' }, { rotulo: 'Sem valor' }] },
  cartaz: { tipo: 'cartaz', titulo: 'Grupo', pontos: [{ texto: 'a', icone: 'casa' }, 'b'], chamada: 'Venha!' },
  swot: { tipo: 'swot', forcas: ['a'], fraquezas: ['b'], oportunidades: ['c'], ameacas: ['d'] },
  kanban: { tipo: 'kanban', colunas: [{ titulo: 'A', cartoes: ['x'] }, { titulo: 'B', cartoes: ['y'] }] },
  etapas: { tipo: 'etapas', etapas: ['um', 'dois', 'três'] },
  checklist: { tipo: 'checklist', itens: ['a', { texto: 'b', feito: true }] },
  quadro: { tipo: 'quadro', blocos: [{ titulo: 'Quem?', itens: ['x'] }, { titulo: 'Onde?', itens: ['y'] }] },
  genograma: { tipo: 'genograma', pessoas: [{ id: 'a', nome: 'Mãe', sexo: 'f', idade: 34 }, { id: 'b', nome: 'Pai', sexo: 'm' }, { id: 'c', nome: 'Filho', sexo: 'm', idade: 5 }], unioes: [{ par: ['a', 'b'], filhos: ['c'] }] },
  sequencia: { tipo: 'sequencia', atores: ['A', 'B'], mensagens: [['A', 'B', 'pede'], ['B', 'A', 'responde', 'retorno']] },
  cronograma: { tipo: 'cronograma', tarefas: [{ titulo: 'A', inicio: '2026-01', fim: '2026-02' }, { titulo: 'B', inicio: '2026-03', fim: '2026-05' }] },
  raias: { tipo: 'raias', raias: ['X', 'Y'], etapas: [{ id: 'a', texto: 'um', raia: 'X' }, { id: 'b', texto: 'dois', raia: 'Y' }] },
  'arvore-problemas': { tipo: 'arvore-problemas', problema: 'P', causas: ['a', 'b'], efeitos: ['c'] },
  'linha-vida': { tipo: 'linha-vida', eventos: [{ texto: 'a', valor: 2 }, { texto: 'b', valor: -1 }] },
  roda: { tipo: 'roda', areas: [{ nome: 'A', valor: 1 }, { nome: 'B', valor: 2 }, { nome: 'C', valor: 3 }] },
  gut: { tipo: 'gut', itens: [{ texto: 'a', g: 1, u: 2, t: 3 }, { texto: 'b', g: 3, u: 3, t: 3 }] },
  ishikawa: { tipo: 'ishikawa', problema: 'P', categorias: [{ titulo: 'A', causas: ['x', 'y'] }, { titulo: 'B', causas: ['z'] }] },
  rede: { tipo: 'rede', ligacoes: [['A', 'B', 'forte'], ['B', 'C', 'conflito'], ['A', 'C']] },
  pontos: { tipo: 'pontos', itens: [{ texto: 'a', x: 1, y: 2 }, { texto: 'b', x: 4, y: 5 }] },
  semana: { tipo: 'semana', atividades: [{ dia: 'Seg', inicio: '8h', fim: '10h', texto: 'a' }] },
  calendario: { tipo: 'calendario', ano: 2026, mes: 12, marcacoes: [{ dia: 10, texto: 'a' }] },
  porques: { tipo: 'porques', problema: 'P', respostas: ['a', 'b'] }
};

test('desenho local: todos os tipos geram SVG válido, acessível e sem script', () => {
  for (const t of DESENHO_TIPOS) {
    const d = desenhoSVG(AMOSTRAS[t]);
    assert.ok(d, t);
    assert.match(d.svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 \d+ \d+"/, t);
    assert.match(d.svg, /<title>.*<\/title><desc>/, t);
    assert.ok(!/<script|onload|href=|<image|foreignObject/i.test(d.svg), t);
    assert.ok(d.w > 100 && d.h > 50 && !/NaN|undefined|Infinity/.test(d.svg), t);
  }
});

test('desenho local: texto vindo do usuário é escapado', () => {
  const d = desenhoSVG({ tipo: 'ciclo', etapas: ['<script>x</script>', 'a & b', 'c'] });
  assert.ok(!d.svg.includes('<script') && d.svg.includes('a &amp; b'));
});

test('desenho local: spec inválida devolve null, não erro', () => {
  assert.equal(desenhoSVG(null), null);
  assert.equal(desenhoSVG({ tipo: 'gato' }), null);
  assert.equal(desenhoSVG({ tipo: 'ciclo', etapas: ['a'] }), null);
  assert.equal(desenhoDeBloco('não é json'), null);
  assert.ok(desenhoDeBloco('{"tipo":"ciclo","etapas":["a","b","c",]}'));
});

test('desenhoResponder: só desenha quando o conteúdo vem na frase', () => {
  const ok = (t, tipo) => { const r = desenhoResponder(t); assert.ok(r, t); assert.equal(r.spec.tipo, tipo); assert.equal(r.tipo, 'desenho'); };
  ok('faça um fluxograma: acolhida > escuta qualificada > plano > execução', 'fluxograma');
  ok('desenhe um mapa mental sobre rede de proteção: saúde, educação, assistência', 'mapa-mental');
  ok('crie uma linha do tempo: 1988 - Constituição; 2004 - PNAS; 2005 - SUAS', 'linha-tempo');
  ok('monte um organograma da equipe:\n- Coordenação\n  - Equipe técnica\n    - Psicólogo\n  - Apoio', 'organograma');
  ok('faça um ciclo da violência: tensão, agressão, arrependimento, lua de mel', 'ciclo');
  for (const t of ['o que é um fluxograma?', 'desenhe um gato', 'faça um resumo do ciclo da violência', 'desenhe um fluxograma do atendimento', '']) assert.equal(desenhoResponder(t), null, t);
  assert.equal(desenhoLerPedido('faça um ciclo: a, b'), null);
});

test('pedidoDeDesenho: ciclo, pirâmide e Venn pedidos; resumo/explicação não', () => {
  assert.equal(pedidoDeDesenho('desenhe o ciclo da violência'), true);
  assert.equal(pedidoDeDesenho('monte uma pirâmide de proteção social'), true);
  assert.equal(pedidoDeDesenho('faça um diagrama de Venn de CRAS e CREAS'), true);
  assert.equal(pedidoDeDesenho('faça um resumo do ciclo da violência'), false);
  assert.equal(pedidoDeDesenho('o que é uma matriz de risco?'), false);
});

test('prompt: o bloco diagrama só entra com pedido de desenho', () => {
  const base = { app: APPS.argo, pagina: '', historico: [], fichas: [], achados: [], suicidio: false };
  const com = montarMensagens({ ...base, pergunta: 'desenhe um fluxograma do atendimento' })[0].content;
  const sem = montarMensagens({ ...base, pergunta: 'o que é o CRAS?' })[0].content;
  assert.ok(com.includes('DIAGRAMA ESTRUTURADO') && !sem.includes('DIAGRAMA ESTRUTURADO'));
});

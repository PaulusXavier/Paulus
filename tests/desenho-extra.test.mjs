// Desenhos extras do trabalho: espinha de peixe, rede/sociograma, matriz de pontos, grade semanal, calendário e 5 porquês.
import test from 'node:test';
import assert from 'node:assert/strict';
import { desenhoSVG, desenhoResponder, DESENHO_TIPOS } from '../shared/desenho.mjs';
import { pedidoDeDesenho } from '../shared/pedido.mjs';

const PERMITIDAS = /^(svg|g|defs|title|desc|path|rect|circle|ellipse|line|polyline|polygon|text|tspan|lineargradient|radialgradient|stop|marker)$/i;
function simples(svg) { for (const m of svg.matchAll(/<\/?([a-zA-Z]+)/g)) assert.match(m[1], PERMITIDAS, 'tag fora da lista: ' + m[1]); assert.doesNotMatch(svg, /javascript:|<script|url\(http|NaN|undefined|Infinity/); }

test('tipos extras constam em DESENHO_TIPOS', () => { for (const t of ['ishikawa', 'rede', 'pontos', 'semana', 'calendario', 'porques']) assert.ok(DESENHO_TIPOS.includes(t), t); });

test('espinha de peixe: causas só das categorias informadas; precisa de problema e de 2 causas', () => {
  const d = desenhoSVG({ tipo: 'espinha de peixe', problema: 'Baixa adesão', categorias: [{ titulo: 'Método', causas: ['Horário ruim', 'Pouca divulgação'] }, { titulo: 'Pessoas', causas: ['Falta de vínculo'] }, { titulo: 'A', causas: ['x'] }] });
  assert.ok(d); simples(d.svg); assert.equal(d.tipo, 'ishikawa'); assert.match(d.descricao, /Horário ruim; Pouca divulgação/); assert.match(d.svg, /Baixa adesão/);
  assert.equal(desenhoSVG({ tipo: 'ishikawa', categorias: [{ titulo: 'a', causas: ['x', 'y'] }] }), null);
  assert.equal(desenhoSVG({ tipo: 'ishikawa', problema: 'P', categorias: [{ titulo: 'a', causas: ['x'] }] }), null);
  const um = desenhoSVG({ tipo: 'ishikawa', problema: 'P', categorias: [{ titulo: 'só uma', causas: ['a', 'b', 'c'] }] }); assert.ok(um); simples(um.svg);
});

test('rede: cria nós a partir das ligações, mostra sentido e conflito, escapa texto', () => {
  const d = desenhoSVG({ tipo: 'sociograma', ligacoes: [['Maria', 'João', 'forte'], ['Maria', '<b>Ana</b>', 'conflito'], { de: 'João', para: 'CRAS', vinculo: 'fraco', rotulo: 'encaminha', sentido: 'ida' }] });
  assert.ok(d); simples(d.svg); assert.equal(d.tipo, 'rede'); assert.match(d.descricao, /4 pessoas ou serviços e 3 ligações/); assert.match(d.descricao, /João → CRAS \(vínculo frágil, encaminha\)/);
  assert.ok(!d.svg.includes('<b>')); assert.match(d.svg, /conflito/);
  assert.equal(desenhoSVG({ tipo: 'rede', ligacoes: [['A', 'B'], ['A', 'C']] }) !== null, true);
  assert.equal(desenhoSVG({ tipo: 'rede', ligacoes: [['A', 'B']] }), null);
  assert.equal(desenhoSVG({ tipo: 'rede', ligacoes: [['A', 'A'], ['B', 'B'], ['C', 'D']] }), null);
});

test('rede: ligação repetida (nos dois sentidos) conta uma vez; grupos entram na legenda', () => {
  const d = desenhoSVG({ tipo: 'rede', nos: [{ id: 'a', texto: 'Mãe', grupo: 'Família' }, { id: 'b', texto: 'Escola', grupo: 'Serviços' }, { id: 'c', texto: 'UBS', grupo: 'Serviços' }], ligacoes: [['a', 'b'], ['b', 'a'], ['a', 'c']] });
  assert.ok(d); simples(d.svg); assert.match(d.descricao, /2 ligações/); assert.match(d.svg, /Serviços/);
});

test('matriz de pontos: valores fora da escala são descartados e nenhum ponto sai do quadro', () => {
  const d = desenhoSVG({ tipo: 'matriz-de-priorizacao', eixox: 'Esforço', eixoy: 'Impacto', itens: [{ texto: 'A', x: 2, y: 5 }, { texto: 'B', x: 2, y: 5 }, { texto: 'C', x: 9, y: 1 }, { texto: 'D', x: 'x', y: 1 }, { texto: 'E', x: 5, y: 1 }] });
  assert.ok(d); simples(d.svg); assert.equal(d.tipo, 'pontos'); assert.match(d.descricao, /1 A \(2, 5\); 2 B \(2, 5\); 3 E \(5, 1\)/); assert.doesNotMatch(d.descricao, /C \(9/);
  for (const m of d.svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="13"/g)) { assert.ok(+m[1] > 52 && +m[1] < 472 && +m[2] > 8 && +m[2] < 428); }
  assert.equal(desenhoSVG({ tipo: 'pontos', itens: [{ texto: 'só', x: 1, y: 1 }] }), null);
  assert.equal(desenhoSVG({ tipo: 'pontos', min: 0, max: 10, itens: [{ texto: 'a', x: 0, y: 10 }, { texto: 'b', x: 10, y: 0 }] }) !== null, true);
});

test('grade semanal: horários sobrepostos ficam lado a lado; linha sem horário válido é ignorada', () => {
  const d = desenhoSVG({ tipo: 'semana', atividades: [{ dia: 'Segunda-feira', inicio: '08:00', fim: '10:00', texto: 'Acolhimento' }, { dia: 'seg', inicio: '9h', fim: '11h30', texto: 'Grupo' }, { dia: ['Qua', 'Sex'], inicio: '14h30', fim: '16h', texto: 'Oficina' }, { dia: 'Ter', inicio: '10:00', fim: '09:00', texto: 'Inválida' }, { dia: 'Dom', inicio: '8h', fim: '9h', texto: 'Dia fora' }] });
  assert.ok(d); simples(d.svg); assert.equal(d.tipo, 'semana'); assert.match(d.descricao, /4 atividades/); assert.match(d.descricao, /Seg: 08:00 a 10:00 Acolhimento; 09:00 a 11:30 Grupo/); assert.doesNotMatch(d.descricao, /Inválida|Dia fora/);
  assert.match(d.descricao, /Qua: 14:30 a 16:00 Oficina/); assert.match(d.descricao, /Sex: 14:30 a 16:00 Oficina/);
  assert.equal(desenhoSVG({ tipo: 'semana', atividades: [{ dia: 'Seg', texto: 'sem hora' }] }), null);
  assert.equal(desenhoSVG({ tipo: 'semana', atividades: [{ dia: 'Seg', inicio: '0h', fim: '23h', texto: 'longo demais' }] }), null);
  assert.ok(desenhoSVG({ tipo: 'semana', dias: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'], atividades: [{ dia: 'Sáb', inicio: '9h', fim: '12h', texto: 'Mutirão' }] }));
});

test('calendário: só marca dias que existem no mês; intervalo, data completa e tipos na legenda', () => {
  const d = desenhoSVG({ tipo: 'calendario', ano: 2026, mes: 'dezembro', marcacoes: [{ dia: 10, texto: 'Visita', tipo: 'visita' }, { dia: 14, ate: 18, texto: 'Mutirão', tipo: 'grupo' }, { dia: '2026-12-25', texto: 'Natal' }, { dia: 32, texto: 'não existe' }, { dia: '10/11', texto: 'outro mês' }, { dia: 18, ate: 14, texto: 'invertido' }] });
  assert.ok(d); simples(d.svg); assert.equal(d.tipo, 'calendario'); assert.match(d.descricao, /Dezembro de 2026 com 3 marcações/); assert.match(d.descricao, /14\/12 a 18\/12 – Mutirão/);
  assert.doesNotMatch(d.descricao, /não existe|outro mês|invertido/); assert.match(d.svg, />grupo</);
  const fev = desenhoSVG({ tipo: 'calendario', ano: 2028, mes: 2, marcacoes: [{ dia: 29, texto: 'bissexto' }] }); assert.ok(fev);
  assert.equal(desenhoSVG({ tipo: 'calendario', ano: 2027, mes: 2, marcacoes: [{ dia: 29, texto: 'não bissexto' }] }), null);
  assert.equal(desenhoSVG({ tipo: 'calendario', ano: 2026, mes: 13, marcacoes: [{ dia: 1, texto: 'x' }] }), null);
  assert.equal(desenhoSVG({ tipo: 'calendario', ano: 2026, mes: 12, marcacoes: [] }), null);
  // 1º de dezembro de 2026 é terça: com semana começando na segunda, o dia 1 fica na 2ª coluna
  const seg = desenhoSVG({ tipo: 'calendario', ano: 2026, mes: 12, semana: 'segunda', marcacoes: [{ dia: 1, texto: 'x' }] }); assert.ok(seg); simples(seg.svg);
});

test('5 porquês: a última resposta vira causa provável; precisa de 2 respostas', () => {
  const d = desenhoSVG({ tipo: '5 porquês', problema: 'Faltam ao grupo', respostas: ['Sem transporte', 'Benefício atrasou', 'Erro de cadastro'] });
  assert.ok(d); simples(d.svg); assert.equal(d.tipo, 'porques'); assert.match(d.svg, /CAUSA PROVÁVEL/); assert.match(d.descricao, /3\) Erro de cadastro/);
  assert.equal(desenhoSVG({ tipo: 'porques', problema: 'P', respostas: ['uma'] }), null);
  assert.ok(desenhoSVG({ tipo: 'porques', problema: 'P', respostas: Array.from({ length: 12 }, (_, i) => 'r' + i) }).descricao.includes('7) r6'));
});

test('pedido em frase: cada tipo extra com o conteúdo na mensagem', () => {
  const ok = (t, tipo) => { const r = desenhoResponder(t); assert.ok(r, t); assert.equal(r.spec.tipo, tipo, t); assert.equal(r.tipo, 'desenho'); return r; };
  const e = ok('faça uma espinha de peixe sobre baixa adesão ao grupo:\nMétodo: horário ruim; pouca divulgação\nPessoas: falta de vínculo', 'ishikawa'); assert.equal(e.spec.problema, 'baixa adesão ao grupo'); assert.equal(e.spec.categorias.length, 2);
  const e2 = ok('monte um diagrama de Ishikawa:\nProblema: evasão\nEscola: sem vaga; sem transporte', 'ishikawa'); assert.equal(e2.spec.problema, 'evasão');
  const r = ok('faça um sociograma da rede de apoio: Maria -> João (forte: mãe); João - Ana (conflito); Ana <-> Rita; Rita <- Lia', 'rede');
  assert.equal(r.spec.ligacoes.length, 4); assert.equal(r.spec.ligacoes[0].sentido, 'ida'); assert.equal(r.spec.ligacoes[0].vinculo, 'forte'); assert.equal(r.spec.ligacoes[0].rotulo, 'mãe'); assert.equal(r.spec.ligacoes[2].sentido, 'mutuo');
  assert.equal(r.spec.ligacoes[3].de, 'Lia'); assert.equal(r.spec.ligacoes[3].para, 'Rita');
  const m = ok('faça uma matriz de priorização: Grupo de mães: 2 5; Busca ativa - 4,5 / 5', 'pontos'); assert.equal(m.spec.eixox, 'Esforço'); assert.equal(m.spec.itens[1].x, 4.5);
  const mr = ok('faça uma matriz de risco: Evasão: 4 5; Fome: 2 3', 'pontos'); assert.equal(mr.spec.eixox, 'Probabilidade');
  const s = ok('faça uma grade semanal: Seg 8h-10h Acolhimento (sala 1); Ter 14:00-16:30 Grupo de mulheres', 'semana'); assert.equal(s.spec.atividades.length, 2); assert.equal(s.spec.atividades[0].local, 'sala 1');
  assert.match(s.descricao, /Seg: 08:00 a 10:00 Acolhimento \(sala 1\)/); assert.match(s.descricao, /Ter: 14:00 a 16:30 Grupo de mulheres/);
  const c = ok('faça um calendário de dezembro de 2026: 10 - visita Silva; 14 a 18 - mutirão (grupo)', 'calendario'); assert.equal(c.spec.mes, 12); assert.equal(c.spec.ano, 2026); assert.equal(c.spec.marcacoes[1].ate, 18); assert.equal(c.spec.marcacoes[1].tipo, 'grupo');
  ok('faça os 5 porquês: faltam ao grupo; sem transporte; benefício atrasou; erro de cadastro', 'porques');
  for (const t of ['faça uma espinha de peixe sobre evasão', 'faça um calendário de dezembro', 'faça uma grade semanal: sem horário nenhum', 'faça um sociograma: Maria - João (forte)', 'o que é uma espinha de peixe?', 'faça os 5 porquês: só o problema']) assert.equal(desenhoResponder(t), null, t);
});

test('pedidoDeDesenho reconhece os tipos extras sem confundir pedido de texto', () => {
  for (const t of ['faça um sociograma da turma', 'monte uma espinha de peixe do problema', 'faça os 5 porquês da evasão', 'crie uma grade semanal do CRAS']) assert.equal(pedidoDeDesenho(t), true, t);
  for (const t of ['explique o que é sociograma', 'faça um resumo dos 5 porquês']) assert.equal(pedidoDeDesenho(t), false, t);
});

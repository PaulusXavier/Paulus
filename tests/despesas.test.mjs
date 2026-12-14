import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const sandbox = { window: {} };
vm.runInNewContext(readFileSync(new URL('../console/despesas.js', import.meta.url), 'utf8'), sandbox);
const D = sandbox.window.PaulusDespesas;
// Arrays criados dentro do vm têm outro protótipo: passa por JSON para o deepEqual comparar só o conteúdo.
const J = (x) => JSON.parse(JSON.stringify(x));
// Contas como eram até 13/12/2026 (água dia 1, internet dia 2, energia dia 3, aluguel dia 5, sem valor padrão).
// Os testes de lógica (atraso, estimativa, histórico…) continuam usando esse conjunto; os padrões novos têm testes próprios no fim.
const LEGADO = [
  { id: 'agua', nome: 'Água e esgoto', dia: 1, valor: 0, desde: '2026-12', cat: 'Contas da casa', icone: '💧' },
  { id: 'internet', nome: 'Internet', dia: 2, valor: 0, desde: '2026-12', cat: 'Contas da casa', icone: '🌐' },
  { id: 'energia', nome: 'Energia', dia: 3, valor: 0, link: 'https://agenciavirtual.ambarenergia-rr.com.br/', desde: '2026-12', cat: 'Contas da casa', icone: '⚡' },
  { id: 'aluguel', nome: 'Aluguel', dia: 5, valor: 0, desde: '2026-12', cat: 'Moradia', icone: '🏠' }
];
const ANTIGO = { contas: LEGADO };

test('despesas: padrão novo — energia dia 4 (R$ 200), aluguel dia 4 (R$ 600), água dia 14 (R$ 70)', () => {
  const e = D.normalizar(null);
  assert.deepEqual(J(e.contas.map(c => [c.id, c.nome, c.dia, c.valor])), [['agua', 'Água e esgoto', 14, 70], ['energia', 'Energia', 4, 200], ['aluguel', 'Aluguel', 4, 600]]);
  assert.equal(e.contas[1].link, 'https://agenciavirtual.ambarenergia-rr.com.br/');
  assert.equal(D.ambar, e.contas[1].link);
  assert.ok(e.contas.every(c => c.desde === '2026-12' && c.ate === ''));
  const tudo = D.semear(D.normalizar(null));   // + telefone e academia
  assert.deepEqual(J(tudo.contas.map(c => [c.id, c.nome, c.dia, c.valor, c.cat])), [['agua', 'Água e esgoto', 14, 70, 'Contas da casa'], ['energia', 'Energia', 4, 200, 'Contas da casa'], ['aluguel', 'Aluguel', 4, 600, 'Moradia'], ['tim', 'Telefone (TIM)', 6, 84, 'Contas da casa'], ['academia', 'Academia', 30, 150, 'Saúde'], ['ipva-moto', 'IPVA da moto (Yamaha FZ15 ABS 2023)', 27, 0, 'Impostos'], ['crp-anuidade', 'Anuidade do CRP-20', 31, 519.21, 'Impostos']]);
  // fixas de dezembro/2026 somam 200 + 600 + 84 + 70 + 150
  const r = D.resumoMes(D.itensDoMes(tudo, '2026-12', new Date(2026, 11, 1)));
  assert.equal(r.aPagar, 1104); assert.equal(r.semValor, 0);
  assert.deepEqual(J(D.itensDoMes(tudo, '2026-12', new Date(2026, 11, 1)).map(x => x.vencIso)), ['2026-12-04', '2026-12-04', '2026-12-06', '2026-12-14', '2026-12-30']);
});

test('despesas: vencem todo mês, em ordem de dia, e só a partir de "desde"', () => {
  const hoje = new Date(2026, 11, 4);   // 04/12/2026
  const dez = D.itensDoMes(ANTIGO, '2026-12', hoje);
  assert.deepEqual(J(dez.map(x => x.vencIso)), ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05']);
  assert.deepEqual(J(dez.map(x => x.status)), ['atrasada', 'atrasada', 'atrasada', 'pendente']);
  assert.equal(D.itensDoMes(ANTIGO, '2027-01', hoje)[0].vencIso, '2027-01-01');
  assert.equal(D.itensDoMes(ANTIGO, '2027-02', hoje)[3].vencIso, '2027-02-05');
  assert.equal(D.itensDoMes(ANTIGO, '2026-11', hoje).length, 0);   // antes de dezembro/2026 nada vale
});

test('despesas: situação conforme o dia (hoje, a vencer) e pagamentos', () => {
  const pag = { '2026-12': { agua: { d: '2026-12-01', v: 89.9, o: '' }, internet: { d: '2026-12-02', v: 0, o: '' } } };
  const it = D.itensDoMes({ contas: LEGADO, pag }, '2026-12', new Date(2026, 11, 3));
  assert.deepEqual(J(it.map(x => x.status)), ['paga', 'paga', 'hoje', 'pendente']);
  const r = D.resumoMes(it);
  assert.equal(r.pagas, 2); assert.equal(r.abertas, 2); assert.equal(r.atrasadas, 0);
  assert.equal(r.pago, 89.9);
  assert.equal(r.proxima.id, 'energia');
  assert.equal(r.pct, 50);
  assert.equal(r.semValor, 2);
});

test('despesas: valor padrão entra em "a pagar" e a paga sem valor assume o padrão', () => {
  const contas = [{ id: 'a', nome: 'Aluguel', dia: 5, valor: 1500, desde: '2026-12' }, { id: 'b', nome: 'Luz', dia: 3, valor: 0, desde: '2026-12' }];
  const r1 = D.resumoMes(D.itensDoMes({ contas }, '2026-12', new Date(2026, 11, 4)));
  assert.equal(r1.aPagar, 1500); assert.equal(r1.semValor, 1);
  const pag = { '2026-12': { a: { d: '2026-12-05', v: 0, o: '' } } };
  const r2 = D.resumoMes(D.itensDoMes({ contas, pag }, '2026-12', new Date(2026, 11, 6)));
  assert.equal(r2.pago, 1500);
});

test('despesas: atrasadas de todos os meses e histórico de 12 meses', () => {
  const hoje = new Date(2027, 1, 10);   // 10/02/2027
  const atr = D.atrasadasGeral(ANTIGO, hoje);
  assert.equal(atr.length, 4 + 4 + 4);   // dez, jan e fev: 4 cada
  assert.equal(atr[0].chave, '2026-12');
  const pag = {}; ['2026-12', '2027-01', '2027-02'].forEach(k => { pag[k] = { agua: { d: k + '-01', v: 100, o: '' }, internet: { d: k + '-02', v: 120, o: '' }, energia: { d: k + '-03', v: 300, o: '' }, aluguel: { d: k + '-05', v: 1500, o: '' } }; });
  assert.equal(D.atrasadasGeral({ contas: LEGADO, pag }, hoje).length, 0);
  const hist = D.historico({ contas: LEGADO, pag }, hoje, 12);
  assert.equal(hist.length, 12);
  assert.equal(hist[11].chave, '2027-02');
  assert.equal(hist[11].pago, 2020);
  assert.equal(hist[0].pago, 0);   // fev/2026: ainda sem despesas
  assert.equal(hist[10].porConta.energia, 300);
});

test('despesas: dados inválidos voltam ao padrão e nada perigoso entra', () => {
  const e = D.normalizar({ contas: [{ id: 'x', nome: ' Condomínio ', dia: 40, valor: -3, link: 'http://inseguro.com', desde: 'lixo', ate: '2020-01', icone: '' }, { nome: '' }, null, { id: 'x', nome: 'Repetida', dia: 9 }],
    pag: { '2026-12': { x: { d: 'lixo', v: 'abc', o: 'ok' }, 'id inválido': {} }, ruim: { x: {} } } });
  assert.equal(e.contas.length, 2);
  assert.deepEqual(J([e.contas[0].nome, e.contas[0].dia, e.contas[0].valor, e.contas[0].link, e.contas[0].desde, e.contas[0].ate, e.contas[0].icone]), ['Condomínio', 1, 0, '', '2026-12', '', '💳']);
  assert.notEqual(e.contas[0].id, e.contas[1].id);   // id repetido ganha outro
  assert.equal(e.pag['2026-12'].x.d, ''); assert.equal(e.pag['2026-12'].x.v, 0);
  assert.equal(e.pag.ruim, undefined);
  assert.equal(D.normalizar({ contas: [] }).contas.length, 0);   // lista vazia é escolha do usuário: não volta o padrão
});

test('despesas: calendário .ics repete todo mês, com alarme, e termina no "até"', () => {
  const bruto = D.montarIcs(D.normalizar({ contas: [{ id: 'a', nome: 'Aluguel', dia: 5, valor: 1500, desde: '2026-12', ate: '2027-11' }, { id: 'e', nome: 'Energia', dia: 3, link: D.ambar, desde: '2026-12' }] }), new Date(Date.UTC(2026, 11, 4, 12, 0, 0)));
  const ics = bruto.replace(/\r\n /g, '');   // desdobra as linhas longas (RFC 5545)
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/); assert.match(ics, /END:VCALENDAR\r\n$/);
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.match(ics, /DTSTART;VALUE=DATE:20261205/); assert.match(ics, /RRULE:FREQ=MONTHLY;BYMONTHDAY=5;UNTIL=20271105/);
  assert.match(ics, /RRULE:FREQ=MONTHLY;BYMONTHDAY=3\r\n/);
  assert.match(ics, /agenciavirtual\.ambarenergia-rr\.com\.br/);
  assert.equal((ics.match(/BEGIN:VALARM/g) || []).length, 4);
  assert.ok(bruto.split('\r\n').every(l => l.length <= 75));
});

test('despesas: planilha .csv com ; e vírgula decimal', () => {
  const pag = { '2026-12': { agua: { d: '2026-12-01', v: 89.9, o: 'PIX; 2ª via' } } };
  const csv = D.montarCsv(D.normalizar({ contas: LEGADO, pag }), new Date(2026, 11, 4)).split('\r\n');
  assert.equal(csv[0], 'Mês;Despesa;Vencimento;Situação;Valor previsto;Valor pago;Pago em;Observação;Categoria;Tipo');
  assert.equal(csv[1], 'dezembro de 2026;Água e esgoto;01/12/2026;Paga;;89,90;01/12/2026;"PIX; 2ª via";Contas da casa;Fixa');
  assert.equal(csv.length, 6);   // cabeçalho + 4 despesas + linha vazia final
});

test('despesas: botão, script, cache offline, build e atalho no chat estão ligados', () => {
  const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  assert.match(ler('console/index.html'), /<button id="dp" class="hb"/);
  assert.match(ler('console/index.html'), /<script src="despesas\.js"><\/script>/);
  assert.match(ler('sw.js'), /BASE = \[[^\]]*'despesas\.js'/);
  assert.equal((ler('scripts/build.mjs').match(/'despesas\.js'/g) || []).length, 2);
  const c = ler('console/console.js');
  assert.match(c, /ids: \['ap2', 'dp', 'mu', 'vd', 'sx', 'cq'\]/); assert.match(c, /dp: 'Minhas despesas'/);
  assert.match(c, /id: 'painel-despesas'/);
});


test('despesas: categorias, dados de pagamento e lembrete são normalizados', () => {
  const pad = D.normalizar(null).contas;
  assert.deepEqual(J(pad.map(c => c.cat)), ['Contas da casa', 'Contas da casa', 'Moradia']);
  assert.ok(pad.every(c => c.aviso === 1));
  assert.deepEqual(J(pad.map(c => c.nota)), ['Valor médio. Informe o valor real ao pagar.', 'Valor médio. Informe o valor real ao pagar.', '']);
  const e = D.normalizar({ contas: [
    { id: 'a', nome: 'Plano de saúde', dia: 10, cat: 'Saúde', nota: '  Pix 123  ', aviso: 3 },
    { id: 'b', nome: 'Curso', dia: 12, cat: 'Inventada', aviso: 99 },
    { id: 'energia', nome: 'Luz', dia: 3 }   // dado antigo, sem categoria: assume a do padrão
  ] });
  assert.deepEqual(J(e.contas.map(c => [c.cat, c.nota, c.aviso])), [['Saúde', 'Pix 123', 3], ['Outros', '', 1], ['Contas da casa', '', 1]]);
  assert.ok(D.categorias.indexOf('Moradia') >= 0);
});

test('despesas: orçamento e despesas avulsas valem só para o mês e entram nos totais', () => {
  const hoje = new Date(2026, 11, 4);
  const e = { contas: LEGADO, orcamento: 3500, extras: { '2026-12': [{ id: 'iptu', nome: 'IPTU', dia: 10, valor: 420, cat: 'Impostos', icone: '🏛️' }, { nome: '' }], 'lixo': [{ nome: 'x' }] } };
  assert.equal(D.normalizar(e).orcamento, 3500);
  assert.equal(D.normalizar({ orcamento: -5 }).orcamento, 0);
  assert.equal(D.normalizar(e).extras.lixo, undefined);
  const dez = D.itensDoMes(e, '2026-12', hoje);
  assert.deepEqual(J(dez.map(x => x.id)), ['agua', 'internet', 'energia', 'aluguel', 'iptu']);
  const iptu = dez[4];
  assert.equal(iptu.extra, true); assert.equal(iptu.cat, 'Impostos'); assert.equal(iptu.status, 'pendente');
  assert.equal(D.itensDoMes(e, '2027-01', hoje).some(x => x.id === 'iptu'), false);   // não se repete
  const r = D.resumoMes(dez);
  assert.equal(r.aPagar, 420); assert.equal(r.total, 420);
  // uma avulsa de mês passado, sem pagamento, conta como atrasada
  const atr = D.atrasadasGeral({ extras: { '2026-10': [{ id: 'x1', nome: 'Conserto', dia: 7, valor: 200 }] } }, hoje);
  assert.ok(atr.some(x => x.id === 'x1' && x.chave === '2026-10'));
  assert.equal(D.primeiroMes(D.normalizar({ extras: { '2026-10': [{ id: 'x1', nome: 'Conserto' }] } })), '2026-10');
  // histórico separa por categoria e soma as avulsas
  const pag = { '2026-12': { iptu: { d: '2026-12-10', v: 430, o: '' }, aluguel: { d: '2026-12-05', v: 1500, o: '' } } };
  const hist = D.historico({ contas: LEGADO, extras: e.extras, pag }, new Date(2026, 11, 20), 3);
  assert.equal(hist[2].avulsas, 430); assert.equal(hist[2].porCat.Impostos, 430); assert.equal(hist[2].porCat.Moradia, 1500);
  // aparece na planilha como avulsa
  assert.match(D.montarCsv(D.normalizar({ contas: LEGADO, extras: e.extras, pag }), new Date(2026, 11, 20)), /IPTU;10\/12\/2026;Paga;420,00;430,00;10\/12\/2026;;Impostos;Avulsa/);
});

test('despesas: variação contra o mês anterior, atraso no pagamento e último valor pago', () => {
  const pag = {
    '2026-12': { energia: { d: '2026-12-03', v: 200, o: '' } },
    '2027-01': { energia: { d: '2027-01-08', v: 250, o: '' } }
  };
  const jan = D.itensDoMes({ contas: LEGADO, pag }, '2027-01', new Date(2027, 0, 20)).filter(x => x.id === 'energia')[0];
  assert.equal(jan.ant, 200); assert.equal(jan.pago, 250); assert.equal(jan.atraso, 5);
  const dez = D.itensDoMes({ contas: LEGADO, pag }, '2026-12', new Date(2027, 0, 20)).filter(x => x.id === 'energia')[0];
  assert.equal(dez.atraso, 0); assert.equal(dez.ant, 0);
  assert.deepEqual(J(D.ultimoPago({ pag }, 'energia', '2027-02')), { valor: 250, mes: '2027-01' });
  assert.deepEqual(J(D.ultimoPago({ pag }, 'energia', '2027-01')), { valor: 200, mes: '2026-12' });
  assert.equal(D.ultimoPago({ pag }, 'agua', '2027-02'), null);
  assert.equal(D.ultimoPago({ pag }, 'energia', '2028-06'), null);   // mais de 12 meses atrás
});

test('despesas: texto do mês para colar no WhatsApp', () => {
  const pag = { '2026-12': { agua: { d: '2026-12-01', v: 89.9, o: '' } } };
  const t = D.montarTexto({ contas: LEGADO, pag, orcamento: 2000 }, '2026-12', new Date(2026, 11, 4));
  const l = t.split('\n');
  assert.equal(l[0], 'Despesas de dezembro de 2026');
  assert.equal(l[1], '✅ Água e esgoto — R$ 89,90 (paga em 01/12/2026)');
  assert.equal(l[2], '⚠️ Internet (venceu 02/12)');
  assert.equal(l[4], '⏳ Aluguel (vence 05/12)');
  assert.match(t, /Pago: R\$ 89,90 \(1 de 4\)/);
  assert.match(t, /A pagar: valores a informar/);
  assert.match(t, /Orçamento: R\$ 2\.000,00/);
  assert.match(D.montarTexto(ANTIGO, '2026-11', new Date(2026, 11, 4)), /Nenhuma despesa neste mês\./);
});

test('despesas: calendário respeita os dias de aviso e leva os dados de pagamento', () => {
  const bruto = D.montarIcs(D.normalizar({ contas: [
    { id: 'a', nome: 'Aluguel', dia: 5, desde: '2026-12', aviso: 3, nota: 'Pix 99999' },
    { id: 'b', nome: 'Internet', dia: 2, desde: '2026-12', aviso: 0 },
    { id: 'c', nome: 'Água', dia: 1, desde: '2026-12' }
  ] }), new Date(Date.UTC(2026, 11, 4, 12, 0, 0)));
  const ics = bruto.replace(/\r\n /g, '');
  assert.match(ics, /TRIGGER:-P2DT15H/);             // 3 dias antes, às 9h
  assert.match(ics, /vence em 3 dias/);
  assert.match(ics, /Dados: Pix 99999/);
  assert.equal((ics.match(/TRIGGER:-PT15H/g) || []).length, 1);   // só a Água (1 dia antes)
  assert.equal((ics.match(/BEGIN:VALARM/g) || []).length, 5);   // aluguel 2 (3 dias antes + no dia), internet 1 (só no dia), água 2
  assert.equal((ics.match(/TRIGGER:PT8H/g) || []).length, 3);   // todas avisam no dia
  assert.ok(bruto.split('\r\n').every(l => l.length <= 75));
});

test('despesas: a tela usa só textContent e traz desfazer, filtros, restauração e foco', () => {
  const src = readFileSync(new URL('../console/despesas.js', import.meta.url), 'utf8');
  assert.ok(!/\.innerHTML\s*=/.test(src) && !/insertAdjacentHTML/.test(src));
  ['Desfazer', 'Restaurar cópia', 'Despesa avulsa', 'Copiar resumo', 'Orçamento do mês', 'Por categoria'].forEach(t => assert.ok(src.includes(t), t));
  assert.ok(!/=>|\blet\s|\bconst\s/.test(src.replace(/\/\*[\s\S]*?\*\//, '')), 'precisa continuar em ES5');
});

test('despesas: reajuste muda só o valor padrão a partir do mês escolhido', () => {
  const e = D.normalizar({ contas: [{ id: 'a', nome: 'Aluguel', dia: 5, valor: 1500, desde: '2026-12', reaj: [{ de: '2027-06', v: 1800 }, { de: '2027-03', v: 1650 }, { de: 'lixo', v: 5 }, { de: '2027-09', v: -1 }] }] });
  assert.deepEqual(J(e.contas[0].reaj), [{ de: '2027-03', v: 1650 }, { de: '2027-06', v: 1800 }]);   // ordenados, inválidos descartados
  const hoje = new Date(2027, 0, 1);
  const prev = (k) => D.itensDoMes(e, k, hoje)[0].previsto;
  assert.equal(prev('2027-02'), 1500); assert.equal(prev('2027-03'), 1650); assert.equal(prev('2027-05'), 1650); assert.equal(prev('2027-06'), 1800);
  assert.equal(D.valorEm(e.contas[0], '2027-12'), 1800);
  // pagamento sem valor assume o padrão do mês, e a variação contra o mês anterior usa o padrão daquele mês
  const pag = { '2027-02': { a: { d: '2027-02-05', v: 0, o: '' } }, '2027-03': { a: { d: '2027-03-05', v: 0, o: '' } } };
  const mar = D.itensDoMes({ contas: e.contas, pag }, '2027-03', new Date(2027, 2, 20))[0];
  assert.equal(mar.pago, 1650); assert.equal(mar.ant, 1500);
  assert.equal(D.normalizar({ contas: [{ nome: 'x', reaj: new Array(30).fill({ de: '2027-01', v: 1 }) }] }).contas[0].reaj.length, 12);
});

test('despesas: parcelas terminam sozinhas e mostram a parcela do mês', () => {
  const e = D.normalizar({ contas: [{ id: 'c', nome: 'Carro', dia: 10, valor: 890, desde: '2026-12', ate: '2030-01', parcelas: 3 }, { id: 'd', nome: 'Curso', dia: 12, desde: '2026-12', parcelas: 1 }] });
  assert.equal(e.contas[0].parcelas, 3); assert.equal(e.contas[0].ate, '2027-02');   // 12/2026, 01/2027 e 02/2027
  assert.equal(e.contas[1].parcelas, 0); assert.equal(e.contas[1].ate, '');          // 1 parcela não é parcelamento
  const hoje = new Date(2027, 0, 5);
  const carro = (k) => D.itensDoMes(e, k, hoje).filter(x => x.id === 'c');
  assert.equal(carro('2026-12')[0].parcela, 1); assert.equal(carro('2027-02')[0].parcela, 3); assert.equal(carro('2027-02')[0].parcelas, 3);
  assert.equal(carro('2027-03').length, 0);
  assert.equal(D.normalizar({ contas: [{ nome: 'x', parcelas: 999 }] }).contas[0].parcelas, 0);
  assert.match(D.montarTexto(e, '2027-01', hoje), /Carro \(2\/3\) — R\$ 890,00/);
  assert.match(D.montarIcs(e, new Date(Date.UTC(2026, 11, 4, 12))).replace(/\r\n /g, ''), /UNTIL=20270210/);
});

test('despesas: estimativa pela média dos últimos pagamentos, sem mexer em \"a pagar\"', () => {
  const pag = { '2026-09': { energia: { d: '2026-09-03', v: 300, o: '' } }, '2026-10': { energia: { d: '2026-10-03', v: 330, o: '' } }, '2026-11': { energia: { d: '2026-11-03', v: 360, o: '' } }, '2026-08': { energia: { d: '2026-08-03', v: 9000, o: '' } } };
  const hoje = new Date(2026, 11, 2);
  const en = D.itensDoMes({ contas: LEGADO, pag }, '2026-12', hoje).filter(x => x.id === 'energia')[0];
  assert.equal(en.previsto, 0); assert.equal(en.estimado, 330);   // só os 3 mais recentes entram
  assert.equal(D.mediaPaga({ pag }, 'energia', '2026-12'), 330);
  assert.equal(D.mediaPaga({ pag }, 'agua', '2026-12'), 0);
  const r = D.resumoMes(D.itensDoMes({ contas: LEGADO, pag }, '2026-12', hoje));
  assert.equal(r.aPagar, 0); assert.equal(r.total, 0); assert.equal(r.estimado, 330);   // a estimativa fica à parte
  assert.equal(r.semValor, 4); assert.equal(r.semEstimativa, 3);   // água, internet e aluguel não têm histórico
  // despesa com valor padrão não é estimada; a já paga também não
  const paga = D.itensDoMes({ pag: { '2026-12': { energia: { d: '2026-12-03', v: 340, o: '' } }, ...pag } }, '2026-12', hoje).filter(x => x.id === 'energia')[0];
  assert.equal(paga.estimado, 0);
  assert.ok(D.itensDoMes({ contas: [{ id: 'a', nome: 'A', dia: 5, valor: 100, desde: '2026-12' }], pag: { '2026-11': { a: { d: '2026-11-05', v: 50, o: '' } } } }, '2026-12', hoje).every(x => x.estimado === 0));
});

test('despesas: categorias do mês e orçamento por categoria', () => {
  const hoje = new Date(2026, 11, 4);
  const e = { contas: [
    { id: 'a', nome: 'Aluguel', dia: 5, valor: 1500, cat: 'Moradia', desde: '2026-12' },
    { id: 'b', nome: 'Luz', dia: 3, valor: 0, cat: 'Contas da casa', desde: '2026-12' },
    { id: 'c', nome: 'Água', dia: 1, valor: 90, cat: 'Contas da casa', desde: '2026-12' }
  ], pag: { '2026-12': { c: { d: '2026-12-01', v: 95, o: '' } }, '2026-11': { b: { d: '2026-11-03', v: 300, o: '' } } },
  orcCat: { Moradia: 1600, 'Contas da casa': 0, Inventada: 50, Saúde: 'abc' } };
  assert.deepEqual(J(D.normalizar(e).orcCat), { Moradia: 1600 });   // só categorias conhecidas e valores positivos
  assert.deepEqual(J(D.normalizar(null).orcCat), {});
  const cs = D.categoriasDoMes(D.itensDoMes(e, '2026-12', hoje));
  assert.deepEqual(J(cs.map(c => [c.cat, c.n, c.pago, c.aPagar, c.estimado, c.total])), [['Moradia', 1, 0, 1500, 0, 1500], ['Contas da casa', 2, 95, 0, 300, 395]]);
  assert.deepEqual(J(D.categoriasDoMes([])), []);
});

test('despesas: pontualidade conta pagamentos feitos até o vencimento', () => {
  const pag = {
    '2026-12': { agua: { d: '2026-12-01', v: 80, o: '' }, internet: { d: '2026-12-02', v: 100, o: '' }, energia: { d: '2026-12-07', v: 300, o: '' }, aluguel: { d: '2026-12-10', v: 1500, o: '' } },
    '2027-01': { agua: { d: '2027-01-01', v: 80, o: '' } }
  };
  const p = D.pontualidade(D.historico({ contas: LEGADO, pag }, new Date(2027, 0, 20), 2));
  assert.equal(p.pagas, 5); assert.equal(p.emDia, 3); assert.equal(p.atrasadas, 2);
  assert.equal(p.pct, 60); assert.equal(p.mediaAtraso, 5); assert.equal(p.maior, 5);   // energia 4 dias, aluguel 5 dias
  const v = D.pontualidade(D.historico(null, new Date(2027, 0, 20), 3));
  assert.deepEqual(J(v), { pagas: 0, emDia: 0, atrasadas: 0, pct: 0, mediaAtraso: 0, maior: 0 });
});

test('despesas: busca, calendário, categorias, reajuste, parcelas, impressão e foco estão na tela', () => {
  const src = readFileSync(new URL('../console/despesas.js', import.meta.url), 'utf8');
  ['Buscar despesa', 'Limpar filtros', 'Calendário do mês', 'Por categoria neste mês', 'Orçamento por categoria', 'Adicionar reajuste', 'Parcelas (opcional)',
    'Imprimir / PDF', 'Usar a média', 'No vencimento', 'Hábitos', 'Pagas em dia', 'data-foco', '@media print'].forEach(t => assert.ok(src.includes(t), t));
  assert.ok(!/=>|\blet\s|\bconst\s/.test(src.replace(/\/\*[\s\S]*?\*\//, '')), 'precisa continuar em ES5');
});

test('despesas: telefone TIM (dia 6, R$ 84) e academia (dia 30, R$ 150) entram uma vez em quem já tem dados', () => {
  const antigo = D.semear(D.normalizar({ contas: [{ id: 'a', nome: 'Condomínio', dia: 5, valor: 1500, desde: '2026-12' }] }));
  assert.deepEqual(J(antigo.contas.map(c => [c.id, c.dia, c.valor])), [['a', 5, 1500], ['tim', 6, 84], ['academia', 30, 150], ['ipva-moto', 27, 0], ['crp-anuidade', 31, 519.21]]);
  assert.equal(antigo.contas[2].cat, 'Saúde');
  // excluída pelo usuário, não volta depois de salvar e recarregar
  antigo.contas = antigo.contas.filter(c => c.id !== 'tim');
  const volta = D.semear(D.normalizar(JSON.parse(JSON.stringify(antigo))));
  assert.deepEqual(J(volta.contas.map(c => c.id)), ['a', 'academia', 'ipva-moto', 'crp-anuidade']);
  // instalação nova: as três do padrão + telefone e academia
  assert.equal(D.semear(D.normalizar(null)).contas.length, 7);
});

test('despesas: ajuste único leva as contas antigas aos dias e valores novos, sem mexer em pagamentos', () => {
  const salvo = { contas: [
    { id: 'agua', nome: 'Água e esgoto', dia: 1, valor: 0, desde: '2026-12', cat: 'Contas da casa' },
    { id: 'internet', nome: 'Internet', dia: 2, valor: 0, desde: '2026-12', cat: 'Contas da casa' },
    { id: 'energia', nome: 'Energia', dia: 3, valor: 0, desde: '2026-12', cat: 'Contas da casa', reaj: [{ de: '2027-03', v: 250 }] },
    { id: 'aluguel', nome: 'Aluguel', dia: 5, valor: 0, desde: '2026-12', cat: 'Moradia' },
    { id: 'tim', nome: 'Internet e telefone TIM', dia: 1, valor: 83, desde: '2026-12', cat: 'Contas da casa' },
    { id: 'academia', nome: 'Academia', dia: 30, valor: 150, desde: '2026-12', cat: 'Saúde' },
    { id: 'seguro', nome: 'Seguro', dia: 9, valor: 100, desde: '2026-12' }
  ], semeados: ['tim', 'academia'], pag: { '2026-12': { agua: { d: '2026-12-01', v: 66.5, o: '' } } } };
  const e = D.semear(D.normalizar(JSON.parse(JSON.stringify(salvo))));
  assert.deepEqual(J(e.contas.map(c => [c.id, c.dia, c.valor])), [['agua', 14, 70], ['energia', 4, 200], ['aluguel', 4, 600], ['tim', 6, 84], ['academia', 30, 150], ['seguro', 9, 100], ['ipva-moto', 27, 0], ['crp-anuidade', 31, 519.21]]);   // internet antiga saiu; seguro (do usuário) ficou
  assert.equal(e.contas[3].nome, 'Telefone (TIM)');
  assert.deepEqual(J(e.contas[1].reaj), []);
  assert.equal(e.pag['2026-12'].agua.v, 66.5);   // pagamento já registrado não muda
  // vale uma vez: o que o usuário editar depois é respeitado, mesmo ao recarregar
  e.contas[1].valor = 230; e.contas[1].dia = 5;
  const volta = D.semear(D.normalizar(JSON.parse(JSON.stringify(e))));
  assert.deepEqual(J([volta.contas[1].dia, volta.contas[1].valor]), [5, 230]);
  // Internet com pagamento registrado não é removida
  const comPag = D.semear(D.normalizar({ contas: [{ id: 'internet', nome: 'Internet', dia: 2, desde: '2026-12' }], semeados: ['tim', 'academia'], pag: { '2026-12': { internet: { d: '2026-12-02', v: 100, o: '' } } } }));
  assert.ok(comPag.contas.some(c => c.id === 'internet'));
});

test('despesas: outra conta no mês — avulsa entra no total e "Já paguei" está no formulário', () => {
  const e = D.semear(D.normalizar({ extras: { '2026-12': [{ id: 'x1', nome: 'Conserto da geladeira', dia: 10, valor: 180, cat: 'Outros' }] } }));
  const itens = D.itensDoMes(e, '2026-12', new Date(2026, 11, 1));
  assert.equal(D.resumoMes(itens).aPagar, 1104 + 180);
  assert.ok(itens.some(x => x.extra && x.id === 'x1'));
  const src = readFileSync(new URL('../console/despesas.js', import.meta.url), 'utf8');
  assert.ok(src.includes('Já paguei') && src.includes('Outras contas'));
});

test('despesas: vencimento dia 30 em mês curto cai no último dia e o dia aceita até 31', () => {
  const e = D.normalizar({ contas: [{ id: 'g', nome: 'Academia', dia: 30, valor: 150, desde: '2027-01' }, { id: 'x', nome: 'Z', dia: 32 }] });
  assert.equal(e.contas[0].dia, 30); assert.equal(e.contas[1].dia, 1);
  const fev = D.itensDoMes(e, '2027-02', new Date(2027, 1, 10)).find(i => i.id === 'g');
  assert.equal(fev.vencIso, '2027-02-28'); assert.equal(fev.conta.dia, 28);
  const jan = D.itensDoMes(e, '2027-01', new Date(2027, 0, 10)).find(i => i.id === 'g');
  assert.equal(jan.vencIso, '2027-01-30');
  assert.match(D.montarIcs(e, new Date(Date.UTC(2026, 11, 5))), /BYMONTHDAY=28,29,30;BYSETPOS=-1/);
});

// ---------------------------------------------------------------- periodicidade, próximos 30 dias, projeção, renda e reserva
const base = (id, nome, dia, valor, extra) => ({ id, nome, dia, valor, desde: '2026-12', ate: '', cat: 'Outros', ...extra });

test('despesas: despesa anual e semestral só vencem nos meses certos', () => {
  const e = { contas: [base('iptu', 'IPTU', 10, 920, { freq: 12, desde: '2027-01' }), base('seguro', 'Seguro', 20, 640, { freq: 6 })] };
  const hoje = new Date(2026, 11, 4);
  const meses = (id) => { const l = []; for (let k = '2026-12'; k <= '2028-12'; k = D.deslocar(k, 1)) if (D.itensDoMes(e, k, hoje).some(x => x.id === id)) l.push(k); return l; };
  assert.deepEqual(J(meses('iptu')), ['2027-01', '2028-01']);
  assert.deepEqual(J(meses('seguro')), ['2026-12', '2027-06', '2027-12', '2028-06', '2028-12']);
  assert.equal(D.normalizar({ contas: [base('x', 'X', 1, 1, { freq: 5 })] }).contas[0].freq, 1);   // frequência desconhecida volta a mensal
  assert.equal(D.normalizar({ contas: [base('x', 'X', 1, 1)] }).contas[0].freq, 1);
});

test('despesas: parcelas de despesa trimestral contam por vencimento e o fim sai da periodicidade', () => {
  const e = { contas: [base('tri', 'Seguro', 15, 300, { freq: 3, parcelas: 4 })] };
  const c = D.normalizar(e).contas[0];
  assert.equal(c.ate, '2027-09');                        // 4 vencimentos: dez, mar, jun, set
  const hoje = new Date(2026, 11, 1);
  assert.equal(D.itensDoMes(e, '2027-03', hoje)[0].parcela, 2);
  assert.equal(D.itensDoMes(e, '2027-09', hoje)[0].parcela, 4);
  assert.equal(D.itensDoMes(e, '2027-12', hoje).length, 0);
});

test('despesas: o "mês anterior" e a média de uma despesa anual olham o vencimento anterior', () => {
  const e = { contas: [base('crp', 'Anuidade', 28, 0, { freq: 12, desde: '2026-03' })], pag: { '2026-03': { crp: { d: '2026-03-28', v: 600 } }, '2025-03': { crp: { d: '2025-03-28', v: 560 } } } };
  const it = D.itensDoMes(e, '2027-03', new Date(2027, 1, 1))[0];
  assert.equal(it.ant, 600);
  assert.equal(it.estimado, 580);                         // média de 600 e 560
  assert.equal(D.mediaPaga(e, 'crp', '2027-03'), 580);
  assert.equal(D.ultimoPago(e, 'crp', '2027-03').valor, 600);
});

test('despesas: calendário .ics repete a cada N meses', () => {
  const ics = D.montarIcs({ contas: D.normalizar({ contas: [base('s', 'Seguro', 20, 640, { freq: 6 }), base('m', 'Internet', 2, 100)] }).contas }, new Date(2026, 11, 4));
  assert.match(ics, /RRULE:FREQ=MONTHLY;INTERVAL=6;BYMONTHDAY=20/);
  assert.match(ics, /RRULE:FREQ=MONTHLY;BYMONTHDAY=2/);
});

test('despesas: próximos 30 dias atravessam a virada do mês e ignoram o que já foi pago', () => {
  const e = { contas: [base('a', 'Água', 28, 80), base('b', 'Internet', 2, 100), base('c', 'Aluguel', 5, 1800), base('d', 'Curso', 25, 300)], pag: { '2026-12': { a: { d: '2026-12-27', v: 80 } } } };
  const r = D.proximosDias(e, new Date(2026, 11, 26), 30);
  assert.deepEqual(J(r.itens.map(x => x.id)), ['b', 'c', 'd']);   // água foi paga; o curso de 25/12 já venceu, mas o de 25/01 cabe nos 30 dias
  assert.equal(r.total, 2200);
  assert.deepEqual(J(r.faixas.map(f => f.total)), [100, 1800, 300]);
  const r2 = D.proximosDias(e, new Date(2026, 11, 20), 30);
  assert.deepEqual(J(r2.itens.map(x => x.id)), ['d', 'b', 'c']);
  assert.equal(r2.faixas.length, 3);
});

test('despesas: projeção de 12 meses soma valor padrão e média, e aponta o que muda', () => {
  const e = { contas: [base('iptu', 'IPTU', 10, 900, { freq: 12, desde: '2027-01' }), base('alu', 'Aluguel', 5, 1800, { reaj: [{ de: '2027-03', v: 1900 }] }), base('curso', 'Curso', 12, 300, { parcelas: 3 })] };
  const p = D.projecao(e, new Date(2026, 11, 4), 12);
  assert.equal(p.meses.length, 12);
  assert.equal(p.meses[0].chave, '2026-12');
  assert.equal(p.meses[0].total, 2100);                   // aluguel + curso
  assert.equal(p.meses[1].total, 3000);                   // + IPTU em janeiro
  assert.equal(p.meses[3].total, 1900);                   // março: aluguel reajustado, curso acabou
  assert.equal(p.maisCaro.chave, '2027-01');
  const ev = D.eventosFuturos(e, new Date(2026, 11, 4), 12).map(x => x.tipo + ':' + x.mes + ':' + x.nome);
  assert.deepEqual(J(ev.sort()), ['comeca:2027-01:IPTU', 'reajuste:2027-03:Aluguel', 'termina:2027-03:Curso']);
});

test('despesas: renda e reserva mostram o comprometimento, a sobra e quantos meses a reserva cobre', () => {
  assert.equal(D.normalizar({ renda: -1, reserva: 'x' }).renda, 0);
  const e = { contas: [base('alu', 'Aluguel', 5, 1800), base('int', 'Internet', 2, 200)], renda: 5000, reserva: 8000 };
  const pl = D.planejamento(e, new Date(2026, 11, 4));
  assert.equal(pl.comprometido, 2000);
  assert.equal(pl.sobra, 3000);
  assert.equal(pl.pct, 40);
  assert.equal(pl.mediaMensal, 2000);
  assert.equal(pl.mesesReserva, 4);
  assert.equal(D.planejamento({ contas: e.contas }, new Date(2026, 11, 4)).sobra, 0);   // sem renda informada
});

test('despesas: gráficos — mês a mês, divisão do mês, acumulado e evolução de uma conta', () => {
  const e = D.semear(D.normalizar({ extras: { '2026-12': [{ id: 'x1', nome: 'Conserto', dia: 10, valor: 180, cat: 'Outros' }] },
    pag: { '2026-11': { energia: { d: '2026-11-04', v: 190, o: '' } }, '2026-12': { energia: { d: '2026-12-04', v: 230, o: '' }, aluguel: { d: '2026-12-04', v: 0, o: '' } } } }));
  const hoje = new Date(2026, 11, 13);
  const s = D.serieMensal(e, hoje, 1, 2);
  assert.deepEqual(J(s.map(m => m.chave)), ['2026-11', '2026-12', '2027-01', '2027-02']);
  assert.equal(s[0].total, 0);   // novembro: nada vale antes de dez/2026
  // dezembro: energia 230 + aluguel 600 pagos; a pagar 84 + 70 + 150 + avulsa 180
  assert.equal(s[1].pago, 830); assert.equal(s[1].aPagar, 484); assert.equal(s[1].avulsas, 180); assert.equal(s[1].atual, true);
  assert.equal(s[2].total, 1623.21);   // 1104 + anuidade do CRP (519,21, vence em jan/2027) assert.equal(s[2].futuro, true); assert.equal(s[2].avulsas, 0);
  const f = D.fatiasDoMes(e, '2026-12', hoje, 'conta', 4);
  assert.equal(f.total, 1314); assert.equal(f.fatias.length, 4); assert.equal(f.fatias[0].nome, 'Aluguel'); assert.equal(f.fatias[3].nome, 'Outras');
  assert.equal(f.fatias.reduce((t, x) => t + x.valor, 0), 1314);
  const c = D.fatiasDoMes(e, '2026-12', hoje, 'cat', 7);
  assert.deepEqual(J(c.fatias.map(x => x.nome)), ['Moradia', 'Contas da casa', 'Outros', 'Saúde']);
  const a = D.acumuladoDoMes(e, '2026-12', hoje);
  assert.equal(a.dias.length, 31); assert.equal(a.total, 1314); assert.equal(a.dias[3].acum, 830); assert.equal(a.dias[30].acum, 1314);
  const ev = D.evolucaoDaConta(e, 'energia', hoje, 3);
  assert.deepEqual(J(ev.pontos.map(p => p.valor)), [null, 190, 230]); assert.equal(ev.media, 210); assert.equal(ev.padrao, 200); assert.equal(ev.pagamentos, 2);
  assert.equal(D.evolucaoDaConta(e, 'nao-existe', hoje, 3), null);
  const src = readFileSync(new URL('../console/despesas.js', import.meta.url), 'utf8');
  ['Gráficos', 'Para onde vai o dinheiro', 'Acumulado do mês', 'Uma conta ao longo do tempo'].forEach(t => assert.ok(src.includes(t), t));
});

test('despesas: IPVA da moto e anuidade do CRP-20 são anuais (fev/2027 e jan/2027) e só vencem uma vez por ano', () => {
  const e = D.semear(D.normalizar(null));
  const ip = e.contas.find(c => c.id === 'ipva-moto'), crp = e.contas.find(c => c.id === 'crp-anuidade');
  assert.equal(ip.freq, 12); assert.equal(crp.freq, 12);
  const venc = (id, mes) => D.itensDoMes(e, mes, new Date(2026, 11, 14)).some(i => i.id === id);
  assert.ok(venc('ipva-moto', '2027-02') && !venc('ipva-moto', '2027-03') && venc('ipva-moto', '2028-02'));
  assert.ok(venc('crp-anuidade', '2027-01') && !venc('crp-anuidade', '2027-03') && venc('crp-anuidade', '2028-01'));
  assert.ok(!venc('ipva-moto', '2026-12') && !venc('crp-anuidade', '2026-12'));
});

test('despesas: periodicas lista contas anuais com próximo vencimento e quanto separar por mês', () => {
  const e = D.semear(D.normalizar({ contas: [{ id: 'seguro', nome: 'Seguro', dia: 10, valor: 1200, desde: '2027-12', freq: 12 }, { id: 'cond', nome: 'Condomínio', dia: 5, valor: 300, desde: '2026-12' }] }));
  const hoje = new Date(2026, 11, 14);
  const p = D.periodicas(e, hoje);
  assert.deepEqual(J(p.itens.map(x => [x.id, x.chave])), [['crp-anuidade', '2027-01'], ['ipva-moto', '2027-02'], ['seguro', '2027-12']]);
  assert.equal(p.itens[2].valor, 1200); assert.equal(p.itens[2].porMes, 100); assert.equal(p.semValor, 1);
  const s = p.itens.find(x => x.id === 'seguro'); assert.equal(s.meses, 12); assert.equal(s.guardar, 100);
});

test('despesas: chat responde sobre contas anuais e o insight avisa vencimento próximo', () => {
  const e = D.semear(D.normalizar(null)); const hoje = new Date(2027, 0, 20);
  const r = D.interpretarChat(e, 'quais são minhas contas anuais?', hoje);
  assert.ok(r && /IPVA da moto/.test(r.texto) && /Anuidade do CRP-20/.test(r.texto) && /519,21/.test(r.texto) && /valor a informar/.test(r.texto), r && r.texto);
  assert.ok(D.insights(e, hoje).some(x => /IPVA da moto .* vence em 38 dias/.test(x.texto)));
});

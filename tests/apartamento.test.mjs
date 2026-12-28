import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const sandbox = { window: {} };
vm.runInNewContext(readFileSync(new URL('../console/apartamento.js', import.meta.url), 'utf8'), sandbox);
const A = sandbox.window.PaulusApto;
const calc = (estado, hoje) => JSON.parse(JSON.stringify(A.calcular(estado, hoje), (k, v) => (k === 'estado' ? undefined : v)));

test('apartamento: 24 parcelas de abril/2026 a março/2028, dia 14', () => {
  const r = A.calcular(null, new Date(2026, 11, 3));
  assert.equal(r.lista.length, 24);
  assert.equal(r.lista[0].vencIso, '2026-04-14');
  assert.equal(r.lista[23].vencIso, '2028-03-14');
  assert.equal(r.totalPrevisto, 47848.8);               // 24 × 1.993,70
  assert.equal(A.contrato.entrada + r.totalPrevisto, A.contrato.auto);   // entrada + parcelas = 35% (R$ 147.848,80)
});

test('apartamento: situação conforme a data e os pagamentos', () => {
  const pag = { '2026-04': { d: '2026-04-14', v: 1993.7, o: '' }, '2026-05': { d: '2026-05-14', v: 2010.1, o: '' } };
  const r = A.calcular({ pag }, new Date(2026, 5, 20));   // 20/06/2026
  assert.equal(r.pagas, 2);
  assert.equal(r.atrasadas, 1);                           // junho venceu dia 14 e não foi paga
  assert.equal(r.proxima.chave, '2026-06');
  assert.equal(r.lista[2].status, 'atrasada');
  assert.equal(r.lista[3].status, 'pendente');
  assert.equal(r.totalPago, 4003.8);
  assert.equal(r.diferencaCorrecao, 16.4);
  assert.equal(r.aPagarNominal, 22 * 1993.7);
  assert.ok(r.encargosEstimados > 39.87);                 // 2% de 1.993,70 já são 39,87
  assert.equal(A.calcular({ pag }, new Date(2026, 5, 14)).lista[2].status, 'hoje');
});

test('apartamento: ajustes inválidos voltam ao padrão e a tolerância da obra fecha em 27/10/2028', () => {
  const e = A.normalizar({ n: 0, valor: -5, dia: 40, inicio: 'xx', pag: { '2026-04': { d: 'lixo', v: 'abc' }, ruim: {} } });
  assert.deepEqual([e.n, e.valor, e.dia, e.inicio], [24, 1993.7, 14, '2026-04']);
  assert.equal(e.pag['2026-04'].d, '');
  assert.equal(e.pag.ruim, undefined);
  const r = A.calcular(null, new Date(2026, 11, 3));
  assert.equal(`${r.limiteTolerancia.getFullYear()}-${r.limiteTolerancia.getMonth() + 1}-${r.limiteTolerancia.getDate()}`, '2028-10-27');
  assert.equal(A.calcular({ n: 25 }, new Date(2026, 11, 3)).ultima.vencIso, '2028-04-14');
});

test('apartamento: memorial tem os blocos e a unidade Tipo 01 de 64,25 m²', () => {
  const m = A.memorial;
  assert.deepEqual(Object.keys(m), ['geral', 'unidade', 'esquadrias', 'instalacoes', 'comum', 'construtora']);
  assert.match(m.unidade[0][1], /64,25 m²/);
  assert.match(m.geral[2][1], /11\.728,63/);
});

test('apartamento: orçamento soma entrada + parcelas pagas e o que falta fecha no valor do contrato', () => {
  const pag = { '2026-04': { d: '2026-04-14', v: 1993.7, o: '' }, '2026-05': { d: '2026-05-14', v: 1993.7, o: '' } };
  const O = A.orcamento({ pag }, new Date(2026, 11, 3));
  assert.equal(O.pago, 100000 + 2 * 1993.7);
  assert.equal(O.faltaContrato, 22 * 1993.7 + 274576.55);
  assert.equal(Math.round((O.pago + O.faltaContrato) * 100) / 100, A.contrato.total);   // 422.425,35
  assert.equal(O.reaj, 0);                                                              // sem INCC informado
  assert.equal(O.juros, 0);                                                             // financiamento só entra se você marcar
  assert.equal(Math.round(O.custoTotal * 100), Math.round(A.contrato.total * 100));
  const F = A.orcamento({ pag, orc: { fin: { ativo: true, prazo: 360, taxa: 11, sistema: 'sac' } } }, new Date(2026, 11, 3));
  assert.equal(F.financiado, A.contrato.saldo);
  assert.ok(F.juros > 0 && F.custoTotal > A.contrato.total);
});

test('apartamento: reajuste estimado, custos extras e premissas inválidas', () => {
  const O = A.orcamento({ orc: { incc: 5, extras: [{ n: 'ITBI', v: 8000 }, { n: '', v: 0 }, null], fin: { ativo: false } } }, new Date(2026, 11, 3));
  assert.ok(O.reajSaldo > 0 && O.reajParcelas > 0);
  assert.equal(O.extrasTotal, 8000);
  assert.equal(O.juros, 0);                                                             // sem financiamento, sem juros
  assert.equal(O.financiado, 0);
  const e = A.normalizar({ orc: { incc: -3, proprios: 'x', fin: { prazo: 3, taxa: 99, sistema: 'zzz' } } });
  assert.deepEqual([e.orc.incc, e.orc.proprios, e.orc.fin.prazo, e.orc.fin.taxa, e.orc.fin.sistema], [0, 0, 360, 40, 'sac']);
});

test('apartamento: financiamento SAC e Price (conferência com fórmula fechada)', () => {
  const sac = A.financiar(274576.55, 12, 360, 'sac'), price = A.financiar(274576.55, 12, 360, 'price');
  assert.ok(sac.parcela1 > sac.parcelaN);
  assert.equal(price.parcela1, price.parcelaN);
  assert.ok(sac.juros < price.juros);                                                   // SAC paga menos juros
  const i = Math.pow(1.12, 1 / 12) - 1, pmt = 274576.55 * i / (1 - Math.pow(1 + i, -360));
  assert.ok(Math.abs(price.parcela1 - pmt) < 0.01);
  assert.equal(A.financiar(1000, 0, 10, 'sac').parcela1, 100);                          // taxa zero: divide em partes iguais
  assert.equal(A.financiar(0, 11, 360, 'sac').total, 0);
});

test('apartamento: plano de poupança até as chaves (com e sem rendimento)', () => {
  const hoje = new Date(2026, 11, 3);
  const base = A.orcamento({}, hoje);                                   // sem poupança informada
  assert.equal(base.poup.fv, 0);
  assert.equal(base.poup.serie.length, base.mesesObra + 1);
  const sem = A.orcamento({ orc: { guardado: 1000, poupanca: 2000 } }, hoje);
  assert.equal(sem.poup.fv, 1000 + 2000 * sem.mesesObra);               // sem rendimento: soma simples
  assert.equal(sem.poup.serie[sem.mesesObra], sem.poup.fv);
  const com = A.orcamento({ orc: { guardado: 1000, poupanca: 2000, rend: 10 } }, hoje);
  assert.ok(com.poup.fv > sem.poup.fv);                                 // rendimento só aumenta
  const need = A.orcamento({ orc: { guardado: 5000, poupanca: 0 } }, hoje).poup.necessario;
  const fecha = A.orcamento({ orc: { guardado: 5000, poupanca: need } }, hoje).poup;
  assert.ok(Math.abs(fecha.fv - fecha.meta) < 0.1);                     // guardar o "necessário" fecha o saldo (sobra só o arredondamento de centavos)
  assert.equal(A.normalizar({ orc: { guardado: -1, poupanca: 'x', rend: 99 } }).orc.rend, 30);
  assert.equal(A.normalizar({ orc: { guardado: -1 } }).orc.guardado, 0);
});

test('apartamento: saldo devedor do financiamento (SAC em linha reta, Price mais lento no começo)', () => {
  const P = 200000, n = 240;
  assert.equal(A.saldoDevedor(P, 11, n, 'sac', 0), P);
  assert.equal(A.saldoDevedor(P, 11, n, 'sac', n), 0);
  assert.equal(A.saldoDevedor(P, 11, n, 'sac', n / 2), P / 2);
  assert.equal(A.saldoDevedor(P, 11, n, 'price', 0), P);
  assert.ok(Math.abs(A.saldoDevedor(P, 11, n, 'price', n)) < 0.01);
  assert.ok(A.saldoDevedor(P, 11, n, 'price', 24) > A.saldoDevedor(P, 11, n, 'sac', 24));
  assert.equal(A.saldoDevedor(0, 11, n, 'price', 10), 0);
});

test('apartamento: risco por atraso (60 dias, 3 parcelas, purga em 90 dias) e valor devido hoje', () => {
  const pag = { '2026-04': { d: '2026-04-14', v: 1993.7, o: '' } };
  assert.equal(A.calcular({ pag }, new Date(2026, 4, 10)).risco.nivel, 'nenhum');
  const um = A.calcular({ pag }, new Date(2026, 4, 20)).risco;           // maio venceu dia 14: 6 dias
  assert.deepEqual([um.nivel, um.q, um.maisAntiga, um.diasPara60], ['atencao', 1, 6, 54]);
  const alto = A.calcular({ pag }, new Date(2026, 7, 1)).risco;          // maio há 79 dias, 3 parcelas
  assert.equal(alto.nivel, 'alto');
  assert.ok(alto.diasPurga > 0 && alto.diasPurga < 90);
  const r = A.calcular({ pag }, new Date(2026, 5, 20));
  const m = r.lista[1];
  assert.equal(m.status, 'atrasada');
  assert.ok(m.devidoHoje > m.previsto && m.encargos > 39.87);
  assert.equal(r.devidoAtrasoHoje, Math.round((r.atrasoNominal + r.encargosEstimados) * 100) / 100);
});

test('apartamento: marcos em ordem e checklist só guarda ids conhecidos', () => {
  const r = A.calcular(null, new Date(2026, 11, 4));
  assert.equal(r.marcos.map((x) => x.id).join(','), 'assina,primeira,ultima,obra,limite');
  assert.ok(r.marcos[0].passou && !r.marcos[4].passou);
  const e = A.normalizar({ chk: { a1: true, v3: true, zz: true, a2: false, m1: 'sim' } });
  assert.equal(Object.keys(e.chk).sort().join(','), 'a1,v3');
  assert.equal(A.checklist.reduce((s, g) => s + g[2].length, 0), 18);
});

test('apartamento: restaurar cópia aceita só .json do apartamento', () => {
  assert.equal(A.lerCopia('não é json'), null);
  assert.equal(A.lerCopia('[1,2]'), null);
  assert.equal(A.lerCopia('{"outra":1}'), null);
  const c = A.lerCopia(JSON.stringify({ n: 25, valor: 2000, pag: { '2026-04': { d: '2026-04-14', v: 2000 } }, chk: { a1: true } }));
  assert.deepEqual([c.n, c.valor, Object.keys(c.pag).length, c.chk.a1], [25, 2000, 1, true]);
});

test('apartamento: planos para pagar o saldo nas chaves', () => {
  const hoje = new Date(2026, 11, 4), orc = { renda: 15000, proprios: 80000, fin: { ativo: false, prazo: 360, taxa: 11, sistema: 'sac' } };
  const P = A.planosSaldo({ orc }, hoje), S = P.saldo;
  const ids = P.lista.map((x) => x.id).join(',');
  assert.match(ids, /avista.*rec-sac.*rec-price.*e50.*e30.*tudo-sac.*tudo-price.*curto/);
  const avista = P.lista.find((x) => x.id === 'avista'), tudo = P.lista.find((x) => x.id === 'tudo-sac'), rec = P.lista.find((x) => x.id === 'rec-sac');
  assert.equal(avista.aporte, S); assert.equal(avista.juros, 0); assert.equal(avista.custo, S);
  assert.equal(rec.aporte, 80000); assert.equal(Math.round((rec.aporte + rec.financiado) * 100), Math.round(S * 100));
  assert.ok(tudo.custo > avista.custo && tudo.juros > 0);
  assert.equal(P.lista.filter((x) => x.menorCusto).length, 1);
  assert.equal(P.lista.find((x) => x.menorCusto).id, 'avista');
  assert.ok(P.lista.find((x) => x.menorParcela).parcela1 <= tudo.parcela1);
  assert.ok(tudo.pctRenda > 0 && Math.abs(tudo.rendaMinima * 0.3 - tudo.parcela1) < 0.01);
});

test('apartamento: quanto a renda permite financiar (30%) e amortização extra', () => {
  const hoje = new Date(2026, 11, 4);
  assert.equal(A.capacidadeFinanciar({}, hoje), null);
  const c = A.capacidadeFinanciar({ orc: { renda: 10000, fin: { prazo: 360, taxa: 11, sistema: 'sac' } } }, hoje);
  assert.equal(c.pmax, 3000);
  const f = A.financiar(c.maxPrice, 11, 360, 'price');
  assert.ok(Math.abs(f.parcela1 - 3000) < 1 || c.maxPrice === c.saldo);   // financiar o máximo dá a parcela limite
  assert.ok(c.maxSac <= c.maxPrice);                                     // SAC começa com parcela maior, então a renda sustenta menos
  const sem = A.financiarComExtra(200000, 11, 240, 'price', 0), com = A.financiarComExtra(200000, 11, 240, 'price', 1000);
  assert.equal(sem.meses, 240); assert.equal(sem.economia, 0);
  assert.ok(com.meses < 240 && com.economia > 0 && com.mesesEconomizados === 240 - com.meses);
  assert.equal(sem.juros, A.financiar(200000, 11, 240, 'price').juros);
  const sac = A.financiarComExtra(200000, 11, 240, 'sac', 500);
  assert.ok(sac.meses < 240 && sac.economia > 0);
  assert.equal(A.financiarComExtra(0, 11, 240, 'sac', 500).meses, 0);
  assert.equal(A.normalizar({ orc: { extra: -5 } }).orc.extra, 0);
});

// ---------------------------------------------------------------- Resumo, Obra, Diário, extrato e passos
const dia = (a, m, d) => new Date(a, m - 1, d);

test('apartamento: obra e diário entram no estado só quando válidos, ordenados e limitados', () => {
  const e = A.normalizar({
    obra: [{ d: '2026-08-10', p: 30.04 }, { d: '2026-04-10', p: 12 }, { d: 'x', p: 5 }, { d: '2026-05-01', p: 140 }, { d: '2026-06-01', p: -1 }, null],
    reg: [{ d: '2026-11-01', c: 'zap', a: '  Boleto  ', s: 'resolvido' }, { d: '2026-12-01', c: 'email', a: '' }, { d: '2026-12-02', c: 'portal', a: 'Segunda via', p: '123', s: 'qualquer' }],
    bk: 'abc'
  });
  assert.equal(JSON.stringify(e.obra.map((x) => [x.d, x.p])), JSON.stringify([['2026-04-10', 12], ['2026-08-10', 30]]));
  assert.equal(e.reg.length, 2);
  assert.equal(e.reg[0].d, '2026-12-02');            // mais recente primeiro
  assert.equal(e.reg[0].s, 'aberto');
  assert.equal(e.reg[1].c, 'outro');                 // canal desconhecido
  assert.equal(e.reg[1].a, 'Boleto');
  assert.ok(e.reg.every((x) => x.id && x.id.length <= 24));
  assert.equal(e.bk, 0);
  assert.equal(A.normalizar(null).obra.length, 0);
  assert.equal(A.normalizar({ obra: Array.from({ length: 500 }, (_, i) => ({ d: '2026-01-01', p: i % 100 })) }).obra.length, 200);
});

test('apartamento: andamento da obra compara com a reta, calcula ritmo e projeta a conclusão', () => {
  assert.equal(A.andamentoObra(null, dia(2026, 12, 6)).estado, 'sem-dados');
  const obra = [{ d: '2026-04-10', p: 14 }, { d: '2026-08-10', p: 29.5 }, { d: '2026-11-10', p: 41 }];
  const o = A.andamentoObra({ obra }, dia(2026, 12, 6));
  assert.equal(o.ultimo.p, 41);
  assert.equal(o.estado, 'atrasada');                // reta da data do registro está perto de 51%
  assert.ok(o.diferenca < -2);
  assert.ok(o.ritmoMes > 3 && o.ritmoMes < 5, String(o.ritmoMes));
  assert.equal(o.projecao.getFullYear(), 2028);
  assert.equal(o.semRegistro, 26);
  const adiant = A.andamentoObra({ obra: [{ d: '2026-04-10', p: 60 }] }, dia(2026, 12, 6));
  assert.equal(adiant.estado, 'adiantada');
  assert.equal(adiant.projecao, null);               // um registro só não dá ritmo
  assert.equal(A.andamentoObra({ obra: [{ d: '2026-04-10', p: 60 }, { d: '2026-05-10', p: 60 }] }, dia(2026, 12, 6)).projecao, null);   // obra parada
  assert.equal(A.andamentoObra({ obra: [{ d: '2028-01-10', p: 100 }] }, dia(2028, 2, 1)).estado, 'concluida');
  // ritmo muito lento: a conclusão passa do limite com a tolerância
  const lento = A.andamentoObra({ obra: [{ d: '2026-09-10', p: 10 }, { d: '2026-11-10', p: 12 }] }, dia(2026, 12, 6));
  assert.ok(lento.vsLimite > 0);
});

test('apartamento: "o que fazer agora" põe atraso primeiro e confirma quando está tudo em dia', () => {
  const tudo = {}; for (let m = 4; m <= 11; m++) tudo['2026-' + String(m).padStart(2, '0')] = { d: '2026-' + String(m).padStart(2, '0') + '-14', v: 1993.7, o: '' };
  const atrasado = A.proximosPassos({ pag: { '2026-04': { d: '2026-04-14', v: 1993.7, o: '' } } }, dia(2026, 12, 6));
  assert.equal(atrasado[0].nivel, 'erro');
  assert.equal(atrasado[0].aba, 'parcelas');
  assert.ok(atrasado.every((p, i, a) => i === 0 || ['erro', 'aviso', 'info', 'ok'].indexOf(a[i - 1].nivel) <= ['erro', 'aviso', 'info', 'ok'].indexOf(p.nivel)));
  const emDia = A.proximosPassos({ pag: tudo }, dia(2026, 12, 6));   // a de 14/12 ainda vence em 8 dias
  assert.equal(emDia[0].nivel, 'ok');
  const venceLogo = A.proximosPassos({ pag: tudo }, dia(2026, 12, 10));
  assert.equal(venceLogo[0].nivel, 'aviso');
  const abertas = A.proximosPassos({ pag: tudo, reg: [{ d: '2026-12-01', a: 'Boleto', s: 'aberto' }] }, dia(2026, 12, 6));
  assert.ok(abertas.some((p) => p.aba === 'diario'));
  const bk = A.proximosPassos({ pag: tudo, bk: dia(2026, 12, 1).getTime() }, dia(2026, 12, 6));
  assert.ok(!bk.some((p) => p.aba === 'ajustes'));
  assert.ok(A.proximosPassos({ pag: tudo, bk: dia(2026, 1, 1).getTime() }, dia(2026, 12, 6)).some((p) => p.aba === 'ajustes'));
});

test('apartamento: extrato em CSV tem totais e neutraliza fórmulas na observação', () => {
  const pag = { '2026-04': { d: '2026-04-14', v: 1993.7, o: '=HYPERLINK("x")' }, '2026-05': { d: '2026-05-14', v: 2010.1, o: '' } };
  const csv = A.csvParcelas(A.calcular({ pag }, dia(2026, 12, 6)));
  const linhas = csv.replace('﻿', '').split('\r\n');
  assert.equal(linhas.length, 1 + 24 + 1);
  assert.match(linhas[0], /^"Parcela";"Vencimento"/);
  assert.match(linhas[1], /;"'=HYPERLINK\(""x""\)"$/);
  assert.match(linhas[2], /;2010,10;16,40;/);
  assert.match(linhas[25], /"Total";;;47848,80;4003,80;16,40/);
});

test('apartamento: resumo para enviar traz parcelas, próxima, pago, falta, chaves e obra', () => {
  const t = A.resumoZap({ pag: { '2026-04': { d: '2026-04-14', v: 1993.7, o: '' } }, obra: [{ d: '2026-11-10', p: 41.5 }] }, dia(2026, 12, 6));
  assert.match(t, /1 de 24 pagas \(4%\) · 7 em atraso/);
  assert.match(t, /Falta pagar: R\$ 320\.4\d\d,\d\d/);
  assert.match(t, /Chaves: 30\/04\/2028 · faltam 511 dias/);
  assert.match(t, /Obra: 41,5% em 10\/11\/2026/);
});

test('apartamento: mapa tem 96 unidades, o A301 e a contagem dos alfinetes da foto', () => {
  assert.equal(A.unidades.length, 96);
  assert.equal(new Set(A.unidades.map((u) => u.id)).size, 96);
  const meu = A.unidades.find((u) => u.id === 'A301');
  assert.deepEqual([meu.torre, meu.andar, meu.final, meu.pino], ['A', 3, '01', 'v']);
  assert.deepEqual({ ...A.contarPinos() }, { total: 96, v: 46, a: 14, sem: 35, oculto: 1 });
  assert.equal(A.contarPinos('E').total, 32);
});

test('apartamento: andamento por torre guarda só registros válidos, um por torre e data', () => {
  const e = A.normalizar({ torres: [{ t: 'A', d: '2026-12-22', p: 8 }, { t: 'A', d: '2026-12-22', p: 10.04 }, { t: 'Z', d: '2026-12-22', p: 5 }, { t: 'B', d: 'x', p: 5 }, { t: 'B', d: '2026-12-01', p: 101 }, { t: 'C', d: '2026-12-01', p: '' }, null] });
  assert.equal(JSON.stringify(e.torres.map((x) => [x.t, x.d, x.p])), JSON.stringify([['A', '2026-12-22', 10]]));
  assert.equal(A.ultimoPorTorre([{ t: 'A', d: '2026-12-22', p: 10 }, { t: 'A', d: '2026-11-01', p: 5 }]).A.p, 10);
});

test('apartamento: atraso só conta depois da tolerância, com 2% de multa e 1% ao mês pro rata', () => {
  const dentro = A.simularAtraso({}, dia(2026, 12, 28), '2028-10-27');
  assert.equal(dentro.dias, 0);
  assert.equal(dentro.total, 0);
  const fora = A.simularAtraso({}, dia(2026, 12, 28), '2028-11-26');
  assert.equal(fora.dias, 30);
  assert.equal(fora.base, 83102.99);
  assert.equal(fora.multa, 1662.06);
  assert.equal(fora.juros, 831.03);
  assert.equal(A.simularAtraso({}, dia(2026, 12, 28), ''), null);
});

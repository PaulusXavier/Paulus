// Relatório de Repercussão do Bolsa Família (MDS/SENARC, "Programa Bolsa Família - Relatório de Repercussão"), lido no aparelho, sem IA e sem rede.
// O arquivo do MDS vem com título e notas acima do cabeçalho, notas de rodapé (1) a (5), uma aba consolidada e uma aba por CRAS com as MESMAS famílias,
// o responsável repetido em branco nas linhas de continuação (outros integrantes da mesma família) e nomes, NIS, CPF, endereço e telefone em cada linha.
// Aqui ele vira abas derivadas, limpas e SEM identificação pessoal (nada de nome, NIS, CPF, rua ou telefone), que a Central de Gráficos e o chat leem como qualquer tabela:
//   Famílias        uma linha por família (responsável): CRAS, bairro, grupo tradicional, nº de integrantes, efeito mais grave, suspensões, atenção, acompanhamento
//   Integrantes     uma linha por integrante com descumprimento: efeito, benefício (BF/BVA), faixa escolar, frequência mínima, motivos, CRAS, bairro
//   Resumo por CRAS uma linha por CRAS: famílias, descumpridores, efeitos, BVA, indígenas, acompanhadas
//   Verificações    o que a planilha tem de estranho (totais que não batem, aba com rótulo trocado, famílias sem aba de CRAS, linhas de continuação, período de atenção)
// repercussaoExpandir(doc) devolve { texto, folhas: [... derivadas + originais], repercussao: { resumo } } ou o próprio doc quando não é esse relatório.
import { psiDividirLinha, psiNorm } from './psicometria.mjs';

const rpNI = 'Não informado';
const rpLim = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const rpN = (s) => psiNorm(String(s == null ? '' : s)).replace(/[_\-.\/:,;()º°]+/g, ' ').replace(/\s+/g, ' ').trim();
const rpMINUSC = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'a', 'o']);
function rpTitulo(s) {
  const t = rpLim(s).toLowerCase();
  return t ? t.split(' ').map((w, i) => (i > 0 && rpMINUSC.has(w) ? w : w.replace(/^([("']*)(\p{L})/u, (m, a, b) => a + b.toUpperCase()))).join(' ') : '';
}
const rpP4 = (n) => String(n).padStart(4, '0');
const rpEsc = (v) => { v = String(v == null ? '' : v).replace(/[\r\n\t]+/g, ' '); return /"/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
const rpTsv = (cab, linhas) => [cab].concat(linhas).map((l) => l.map(rpEsc).join('\t')).join('\n');
const rpLista = (a) => (a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1]);
const rpFmt = (x) => Number(x).toLocaleString('pt-BR');

function rpLerAba(texto) {
  return String(texto || '').split(/\r?\n/).map((l) => (l.indexOf('\t') >= 0 || l.trim() ? psiDividirLinha(l, '\t') : []));
}

// ------------------------------------------------------------------ detecção
// cabeçalho: "Nº da Linha", "NIS do Responsável Familiar", "Tipo de não cumprimento", "Efeito" (nas primeiras 60 linhas, em qualquer coluna)
function rpAcharCab(rows) {
  for (let i = 0; i < Math.min(rows.length, 60); i++) {
    const n = (rows[i] || []).map(rpN);
    if (n.length < 8) continue;
    const off = n.findIndex((x) => /^n da linha/.test(x));
    if (off < 0) continue;
    const tem = (re) => n.some((x) => re.test(x));
    if (tem(/^nis do responsavel/) && tem(/^tipo de nao cumprimento/) && tem(/^efeito/)) return { h: i, off };
  }
  return null;
}
// leitura de uma aba: metadados acima, cabeçalho, linhas de dados (para nas notas de rodapé "1)", "2)"...)
function rpLerFolha(f) {
  const rows = rpLerAba(f.texto), ach = rpAcharCab(rows);
  const meta = { rotulo: '', total: null, periodo: '', referencia: '', geracao: '', descumpridores: null, famEfeito: null };
  const topo = ach ? rows.slice(0, ach.h) : rows.slice(0, 40);
  topo.forEach((r) => r.forEach((c) => {
    const t = rpLim(c); if (!t) return; const n = rpN(t);
    let m;
    if ((m = /^cras\s*(.+)$/.exec(n)) && !meta.rotulo) meta.rotulo = rpTitulo(t.replace(/^cras\s*[:\-]?\s*/i, ''));
    if (/^total de familias com efeito/.test(n)) { m = /(\d[\d.]*)\s*$/.exec(t); meta.famEfeito = m ? Number(m[1].replace(/\./g, '')) : null; }
    if (/^total de descumpridores/.test(n)) { m = /(\d[\d.]*)\s*$/.exec(t); meta.descumpridores = m ? Number(m[1].replace(/\./g, '')) : null; }
    if (/^periodo da repercus+ao/.test(n)) meta.periodo = rpLim(t.replace(/^[^:]*:/, ''));
    if (/^mes de referencia/.test(n)) meta.referencia = rpLim(t.replace(/^[^:]*:/, ''));
    if (/^data\/hora de geracao/.test(n.replace(/[ ]+\/[ ]+/, '/')) || /^data hora de geracao/.test(n)) meta.geracao = rpLim(t.replace(/^[^:]*:/, ''));
  }));
  if (!ach) return { nome: f.nome, meta, cab: null, linhas: [], rotuloLinhas: 0 };
  const cab = rows[ach.h].slice(ach.off), linhas = [];
  for (let i = ach.h + 1; i < rows.length; i++) {
    const r = (rows[i] || []).slice(ach.off);
    const a = rpLim(r[0]), b = rpLim(r[1]);
    if (/^[1-9]\)\s/.test(a) || /^[1-9]\)\s/.test(b)) break;   // notas de rodapé
    if (!r.some((x) => rpLim(x))) continue;
    linhas.push(r);
  }
  return { nome: f.nome, meta, cab, linhas };
}
function rpColunas(cab) {
  const nomes = cab.map(rpN);
  return (...ops) => { for (const o of ops) { const j = nomes.indexOf(o); if (j >= 0) return j; } for (const o of ops) { const j = nomes.findIndex((n) => n.startsWith(o)); if (j >= 0) return j; } return -1; };
}
const rpDig = (v) => String(v == null ? '' : v).replace(/\D/g, '');

// ------------------------------------------------------------------ limpeza de valores
function rpGpte(v) {
  const n = rpN(v);
  if (!n || n === 'nao') return { grupo: 'Não', indigena: 'Não' };
  const partes = rpLim(v).split(',').map((x) => rpLim(x).replace(/^fam[ií]lia\s+(de\s+|assentada\s*)?/i, '').trim()).filter(Boolean);
  const indigena = /indigena/.test(n) ? 'Sim' : 'Não';
  if (partes.length > 1) return { grupo: 'Mais de um grupo', indigena };
  const p = partes[0] || '';
  return { grupo: p ? rpTitulo(/^indigena$/i.test(psiNorm(p)) ? 'Indígena' : p) : rpNI, indigena };
}
function rpSimNao(v, vazio) {
  const n = rpN(v);
  if (!n) return vazio || rpNI;
  return /^(s|sim)$/.test(n) ? 'Sim' : /^(n|nao)$/.test(n) ? 'Não' : rpTitulo(v);
}
function rpNumero(v) { const m = /(\d+)/.exec(rpLim(v)); return m ? Number(m[1]) : 0; }
function rpFaixaEscolar(tipo) {
  const n = rpN(tipo);
  let f = rpNI, min = rpNI, cond = 'Outra';
  if (/frequencia escolar|escolar/.test(n)) cond = 'Educação';
  else if (/vacin|pre natal|nutricion|saude|crescimento/.test(n)) cond = 'Saúde';
  if (/bva/.test(n)) f = 'BVA (adolescentes de 16 e 17 anos)';
  else if (/4 a 5 anos/.test(n)) f = '4 a 5 anos';
  else if (/6 a 15 anos/.test(n)) f = '6 a 15 anos';
  else if (cond === 'Educação') f = 'Outra faixa escolar';
  else if (cond === 'Saúde') f = 'Não se aplica (saúde)';
  const m = /abaixo de (\d+)\s*%/.exec(n); if (m) min = m[1] + '%';
  return { faixa: f, minimo: min, cond };
}
const rpGrav = { Suspensão: 3, Bloqueio: 2, Alerta: 1 };
const rpEfeitoTxt = (v) => { const n = rpN(v); return !n ? '' : /suspens/.test(n) ? 'Suspensão' : /bloqueio/.test(n) ? 'Bloqueio' : /alerta/.test(n) ? 'Alerta' : /cancel/.test(n) ? 'Cancelamento' : rpTitulo(v); };
const rpCodigo = (v) => rpLim(v).toLowerCase();

// ------------------------------------------------------------------ montagem
function rpMontar(det) {
  const { principal, cras } = det;
  const fonte = principal || { cab: cras[0].cab, linhas: [].concat(...cras.map((c) => c.linhas)), nome: cras[0].nome, meta: cras[0].meta };
  const c = rpColunas(fonte.cab);
  const I = {
    nis: c('nis do responsavel'), nome: c('nome do responsavel'), gpte: c('familia gpte'), bairro: c('bairro'), nisInt: c('nis do integrante'), tipo: c('tipo de nao cumprimento'),
    m1: c('motivo 1'), m2: c('motivo 2'), efeito: c('efeito'), ben: c('tipo de beneficio'), mes: c('mes da repercus'), susp: c('quantidade de suspensoes'),
    aten: c('tempo em periodo de atencao'), rec: c('situacao do recurso'), recM: c('motivo principal do recurso'), acomp: c('acompanhamento pela assistencia social'), inter: c('interrupcao temporaria')
  };
  const get = (r, j) => (j >= 0 ? r[j] : '');

  // CRAS de cada família: pelo NOME DA ABA (o rótulo escrito dentro da aba pode estar trocado)
  const crasDe = new Map(), multi = new Set();
  const nomeCras = (nome) => rpTitulo(rpLim(nome).replace(/[_]+/g, ' '));
  {
    cras.forEach((cs) => {
      const ci = rpColunas(cs.cab)('nis do responsavel');
      cs.linhas.forEach((r) => { const k = rpDig(r[ci]); if (!k) return; const nm = nomeCras(cs.nome); if (crasDe.has(k) && crasDe.get(k) !== nm) multi.add(k); crasDe.set(k, nm); });
    });
  }
  const semCras = 'Sem CRAS (não consta nas abas por CRAS)';

  // integrantes (preenche o responsável para baixo nas linhas de continuação)
  const ints = [], fams = new Map(); let atual = null, continuacao = 0, semBairro = 0;
  let pend = [];
  fonte.linhas.forEach((r) => {
    const nis = rpDig(get(r, I.nis));
    const temInt = rpLim(get(r, I.nisInt)) || rpLim(get(r, I.tipo));
    if (nis) {
      const k = nis;
      if (!fams.has(k)) {
        const g = rpGpte(get(r, I.gpte)), b = rpLim(get(r, I.bairro));
        if (!b) semBairro++;
        fams.set(k, { cod: 'F' + rpP4(fams.size + 1), k, cras: cras.length ? (crasDe.get(k) || semCras) : rpNI, bairro: b ? rpTitulo(b) : rpNI, gpte: g.grupo, indigena: g.indigena, ints: [], efeito: '', susp: 0, aten: 0, acomp: '', rec: '', inter: '' });
      }
      atual = fams.get(k);
    }
    if (!atual || !temInt) return;
    const eRaw = rpEfeitoTxt(get(r, I.efeito)), ehCont = !nis && !eRaw;
    if (ehCont) continuacao++;
    const fx = rpFaixaEscolar(get(r, I.tipo));
    const it = {
      fam: atual, efeito: eRaw, ben: rpLim(get(r, I.ben)).toUpperCase(), tipo: rpLim(get(r, I.tipo)), faixa: fx.faixa, minimo: fx.minimo, cond: fx.cond,
      m1: rpCodigo(get(r, I.m1)), m2: rpCodigo(get(r, I.m2)), mes: rpLim(get(r, I.mes)), susp: rpNumero(get(r, I.susp)), aten: rpNumero(get(r, I.aten)),
      rec: rpLim(get(r, I.rec)), acomp: rpLim(get(r, I.acomp)), inter: rpLim(get(r, I.inter)), cont: ehCont, nisInt: rpDig(get(r, I.nisInt))
    };
    atual.ints.push(it); ints.push(it);
  });
  // linhas de continuação herdam efeito e benefício da linha de dados da família (a planilha só os escreve na primeira linha)
  fams.forEach((f) => {
    const base = f.ints.find((x) => !x.cont) || f.ints[0]; if (!base) return;
    f.ints.forEach((x) => { if (x.cont) { x.efeito = base.efeito; x.ben = base.ben; x.mes = x.mes || base.mes; x.rec = x.rec || base.rec; x.acomp = x.acomp || base.acomp; x.inter = x.inter || base.inter; } });
    f.efeito = f.ints.map((x) => x.efeito).filter(Boolean).sort((a, b) => (rpGrav[b] || 0) - (rpGrav[a] || 0))[0] || rpNI;
    f.susp = Math.max(0, ...f.ints.map((x) => x.susp)); f.aten = Math.max(0, ...f.ints.map((x) => x.aten));
    f.acomp = rpSimNao(base.acomp); f.rec = base.rec ? rpTituloFrase(base.rec) : rpNI; f.inter = rpSimNao(base.inter);
  });

  const cabInt = ['Código da família', 'CRAS', 'Bairro', 'GPTE', 'Família indígena', 'Benefício', 'Efeito', 'Condicionalidade', 'Tipo de não cumprimento', 'Faixa escolar', 'Frequência mínima exigida', 'Motivo 1 (código)', 'Motivo 2 (código)', 'Motivos informados', 'Suspensões anteriores', 'Meses em Período de Atenção', 'Situação do recurso', 'Acompanhamento pela Assistência Social', 'Interrupção temporária', 'Mês da repercussão', 'Linha de continuação'];
  const linInt = ints.map((x) => [x.fam.cod, x.fam.cras, x.fam.bairro, x.fam.gpte, x.fam.indigena, x.ben || rpNI, x.efeito || rpNI, x.cond, x.tipo ? rpTituloFrase(x.tipo) : rpNI, x.faixa, x.minimo, x.m1 || rpNI, x.m2 || 'Sem 2º motivo', [x.m1, x.m2].filter(Boolean).length, x.susp, x.aten, x.rec ? rpTituloFrase(x.rec) : rpNI, rpSimNao(x.acomp), rpSimNao(x.inter), x.mes || rpNI, x.cont ? 'Sim' : 'Não']);
  const cabFam = ['Código da família', 'CRAS', 'Bairro', 'GPTE', 'Família indígena', 'Integrantes com descumprimento', 'Integrantes BVA', 'Tem integrante BVA', 'Efeito mais grave', 'Suspensões anteriores', 'Meses em Período de Atenção', 'Em Período de Atenção', 'Situação do recurso', 'Acompanhamento pela Assistência Social', 'Interrupção temporária', 'Mês da repercussão'];
  const listaFam = Array.from(fams.values()).filter((f) => f.ints.length);
  const linFam = listaFam.map((f) => [f.cod, f.cras, f.bairro, f.gpte, f.indigena, f.ints.length, f.ints.filter((x) => x.ben === 'BVA').length, f.ints.some((x) => x.ben === 'BVA') ? 'Sim' : 'Não', f.efeito, f.susp, f.aten, f.aten > 0 ? 'Sim' : 'Não', f.rec, f.acomp || rpNI, f.inter || rpNI, (f.ints.find((x) => x.mes) || {}).mes || rpNI]);

  // resumo por CRAS
  const ordem = []; listaFam.forEach((f) => { if (!ordem.includes(f.cras)) ordem.push(f.cras); });
  ordem.sort((a, b) => (a === semCras) - (b === semCras) || a.localeCompare(b, 'pt-BR'));
  const cabCras = ['CRAS', 'Famílias', 'Descumpridores', 'Alerta', 'Bloqueio', 'Suspensão', 'Integrantes BVA', 'Famílias indígenas', 'Famílias acompanhadas pela Assistência Social', '% das famílias do município'];
  const linCras = ordem.map((nm) => {
    const fs = listaFam.filter((f) => f.cras === nm), is = ints.filter((x) => x.fam.cras === nm);
    return [nm, fs.length, is.length, is.filter((x) => x.efeito === 'Alerta').length, is.filter((x) => x.efeito === 'Bloqueio').length, is.filter((x) => x.efeito === 'Suspensão').length, is.filter((x) => x.ben === 'BVA').length, fs.filter((f) => f.indigena === 'Sim').length, fs.filter((f) => f.acomp === 'Sim').length, (Math.round((fs.length / listaFam.length) * 1000) / 10).toLocaleString('pt-BR')];
  });
  return { ints, listaFam, cabInt, linInt, cabFam, linFam, cabCras, linCras, continuacao, semBairro, multi: multi.size, semCras, I, ordem };
}
const rpTituloFrase = (s) => { const t = rpLim(s); return t ? t.charAt(0).toUpperCase() + t.slice(1) : ''; };

// ------------------------------------------------------------------ verificações
function rpVerificar(det, M) {
  const v = [], P = det.principal, base = P || det.cras[0];
  const add = (g, aba, assunto, detalhe) => v.push([g, aba, assunto, detalhe]);
  const nF = M.listaFam.length, nI = M.ints.length;
  const meta = base.meta;
  if (meta.descumpridores != null) {
    if (meta.descumpridores === nI) add('Informação', base.nome, 'Total de descumpridores', 'O total do cabeçalho (' + rpFmt(meta.descumpridores) + ') bate com as linhas da planilha.');
    else add('Atenção', base.nome, 'Total de descumpridores', 'O cabeçalho diz ' + rpFmt(meta.descumpridores) + ', mas a planilha tem ' + rpFmt(nI) + ' integrantes com descumprimento.');
  }
  if (meta.famEfeito != null) {
    if (meta.famEfeito === nF) add('Informação', base.nome, 'Total de famílias com efeito', 'O total do cabeçalho (' + rpFmt(meta.famEfeito) + ') bate com as famílias distintas (um responsável = uma família).');
    else add('Atenção', base.nome, 'Total de famílias com efeito', 'O cabeçalho diz ' + rpFmt(meta.famEfeito) + ', mas há ' + rpFmt(nF) + ' famílias distintas.');
  }
  if (M.continuacao) add('Informação', base.nome, 'Linhas de continuação', rpFmt(M.continuacao) + ' linhas são de outros integrantes de uma família já listada acima (responsável em branco). Elas contam como descumpridores, mas não como famílias novas; efeito e benefício foram completados com os da família.');
  if (P) {
    const nomes = new Set();
    det.cras.forEach((cs) => {
      const ci = rpColunas(cs.cab)('nis do responsavel');
      const distintos = new Set(cs.linhas.map((r) => rpDig(r[ci])).filter(Boolean)).size;
      const nm = rpTitulo(rpLim(cs.nome));
      nomes.add(nm);
      if (cs.meta.famEfeito != null) {
        if (cs.meta.famEfeito === cs.linhas.length && cs.linhas.length !== distintos) add('Atenção', cs.nome, 'Total da aba', '“Total de famílias com efeito: ' + rpFmt(cs.meta.famEfeito) + '” conta linhas (integrantes), não famílias: a aba tem ' + rpFmt(distintos) + ' famílias distintas em ' + rpFmt(cs.linhas.length) + ' linhas.');
        else if (cs.meta.famEfeito !== cs.linhas.length && cs.meta.famEfeito !== distintos) add('Atenção', cs.nome, 'Total da aba', 'O total escrito (' + rpFmt(cs.meta.famEfeito) + ') não bate com as linhas (' + rpFmt(cs.linhas.length) + ') nem com as famílias distintas (' + rpFmt(distintos) + ').');
      }
      if (cs.meta.rotulo && rpN(cs.meta.rotulo) !== rpN(cs.nome) && !rpN(cs.nome).includes(rpN(cs.meta.rotulo)) && !rpN(cs.meta.rotulo).includes(rpN(cs.nome))) add('Atenção', cs.nome, 'Rótulo da aba', 'A aba se chama “' + cs.nome + '”, mas o título dentro dela diz “CRAS ' + cs.meta.rotulo + '”. O CRAS foi tomado pelo NOME DA ABA.');
    });
    const sem = M.listaFam.filter((f) => f.cras === M.semCras).length;
    if (sem) add('Atenção', P.nome, 'Famílias sem aba de CRAS', rpFmt(sem) + ' famílias da aba consolidada não aparecem em nenhuma aba por CRAS; ficam como “Sem CRAS” nos gráficos por CRAS.');
    if (M.multi) add('Atenção', P.nome, 'Família em dois CRAS', rpFmt(M.multi) + ' famílias aparecem em mais de uma aba por CRAS; vale a última aba lida.');
    const soma = det.cras.reduce((s, c) => s + c.linhas.length, 0);
    if (soma !== nI) add('Informação', P.nome, 'Abas por CRAS', 'As abas por CRAS somam ' + rpFmt(soma) + ' linhas e a consolidada tem ' + rpFmt(nI) + (M.continuacao && nI - soma === M.continuacao ? ': a diferença são as linhas de continuação, que as abas por CRAS não repetem.' : '.'));
  }
  det.vazias.forEach((nm) => add('Informação', nm, 'Aba sem dados', 'A aba “' + nm + '” não tem tabela de famílias e foi ignorada.'));
  const comNis = M.ints.map((x) => x.nisInt).filter(Boolean), dup = comNis.length - new Set(comNis).size;
  if (dup > 0) add('Atenção', base.nome, 'Integrante repetido', rpFmt(dup) + ' integrantes aparecem em mais de uma linha.');
  if (M.semBairro) add('Informação', base.nome, 'Bairro em branco', rpFmt(M.semBairro) + ' famílias estão sem bairro.');
  const ate = M.listaFam.filter((f) => f.aten > 0);
  if (ate.length) add('Atenção', base.nome, 'Período de Atenção', rpFmt(ate.length) + (ate.length === 1 ? ' família está' : ' famílias estão') + ' em Período de Atenção (' + rpLista(Array.from(new Set(ate.map((f) => f.aten + ' meses')))) + '): novo descumprimento sem sair da fase de suspensão pode levar ao cancelamento. Código: ' + ate.map((f) => f.cod).join(', ') + '.');
  const sus = M.listaFam.filter((f) => f.susp > 0).length;
  if (sus) add('Informação', base.nome, 'Suspensões anteriores', rpFmt(sus) + ' famílias já tiveram efeito de suspensão (fase de suspensão vigente).');
  const codigos = Array.from(new Set(M.ints.flatMap((x) => [x.m1, x.m2]).filter(Boolean))).sort();
  if (codigos.length) add('Informação', base.nome, 'Códigos de motivo', 'Os motivos vêm só como código (' + codigos.join(', ') + '); a planilha não traz a legenda. Consulte o Sistema Presença para o significado.');
  const sevMotivoVazio = M.ints.filter((x) => !x.m1).length;
  if (sevMotivoVazio) add('Informação', base.nome, 'Motivo em branco', rpFmt(sevMotivoVazio) + ' integrantes sem Motivo 1.');
  if (meta.periodo) add('Informação', base.nome, 'Período', 'Repercussão de ' + meta.periodo + (meta.referencia ? ' (mês de referência: ' + meta.referencia + ')' : '') + (meta.geracao ? '; gerado em ' + meta.geracao : '') + '.');
  return v.sort((a, b) => (a[0] === 'Atenção' ? 0 : 1) - (b[0] === 'Atenção' ? 0 : 1));
}

// ------------------------------------------------------------------ API
export function repercussaoExpandir(doc) {
  try {
    if (!doc || doc.repercussao) return doc;
    const originais = Array.isArray(doc.folhas) && doc.folhas.length ? doc.folhas.filter((f) => f && f.nome && typeof f.texto === 'string') : (typeof doc.texto === 'string' ? [{ nome: 'Repercussão', texto: doc.texto }] : []);
    if (!originais.length) return doc;
    const lidas = originais.map(rpLerFolha), com = lidas.filter((x) => x.cab && x.linhas.length), vazias = lidas.filter((x) => !x.cab || !x.linhas.length).filter((x) => !x.cab && x.meta.rotulo).map((x) => x.nome);
    if (!com.length) return doc;
    let principal = null, cras = [];
    if (com.length === 1) principal = com[0];
    else {
      const maior = com.slice().sort((a, b) => b.linhas.length - a.linhas.length)[0];
      const nisMaior = new Set(maior.linhas.map((r) => rpDig(r[rpColunas(maior.cab)('nis do responsavel')])).filter(Boolean));
      const outras = com.filter((x) => x !== maior);
      const cobertas = outras.filter((x) => { const ci = rpColunas(x.cab)('nis do responsavel'); const ks = x.linhas.map((r) => rpDig(r[ci])).filter(Boolean); return ks.length && ks.filter((k) => nisMaior.has(k)).length / ks.length >= 0.9; });
      if (cobertas.length === outras.length) { principal = maior; cras = outras; } else cras = com;   // só abas por CRAS, sem consolidada
    }
    if (!principal && !cras.length) return doc;
    const det = { principal, cras, vazias };   // aba consolidada sozinha: CRAS "Não informado"; só abas por CRAS: o CRAS é o nome da aba
    const M = rpMontar(det);
    if (M.listaFam.length < 3) return doc;
    const ver = rpVerificar(det, M);
    const temCras = cras.length > 0;
    const novas = [{ nome: 'Famílias', texto: rpTsv(M.cabFam, M.linFam) }, { nome: 'Integrantes', texto: rpTsv(M.cabInt, M.linInt) }];
    if (temCras) novas.push({ nome: 'Resumo por CRAS', texto: rpTsv(M.cabCras, M.linCras) });
    if (ver.length) novas.push({ nome: 'Verificações', texto: rpTsv(['Gravidade', 'Aba', 'Assunto', 'Detalhe'], ver) });
    const nomesNovos = new Set(novas.map((x) => x.nome));
    const mantidas = originais.filter((f) => !nomesNovos.has(f.nome));
    const base = principal || cras[0];
    const resumo = {
      familias: M.listaFam.length, descumpridores: M.ints.length, continuacao: M.continuacao, cras: temCras ? M.ordem.filter((x) => x !== M.semCras).length : 0, semCras: M.listaFam.filter((f) => f.cras === M.semCras).length,
      periodo: base.meta.periodo || '', alerta: M.ints.filter((x) => x.efeito === 'Alerta').length, bloqueio: M.ints.filter((x) => x.efeito === 'Bloqueio').length, suspensao: M.ints.filter((x) => x.efeito === 'Suspensão').length,
      bva: M.ints.filter((x) => x.ben === 'BVA').length, indigenas: M.listaFam.filter((f) => f.indigena === 'Sim').length,
      atencoes: ver.filter((x) => x[0] === 'Atenção').length, verificacoes: ver.length, abas: novas.map((x) => x.nome)
    };
    return Object.assign({}, doc, { texto: novas[0].texto, folhas: novas.concat(mantidas), repercussao: resumo });
  } catch (e) { return doc; }
}

// Sem "aba X" no pedido, escolhe a aba derivada pelo assunto: o padrão é Famílias.
export function repercussaoAbaPorTema(doc, pergunta) {
  if (!doc || !doc.repercussao || !Array.isArray(doc.folhas)) return null;
  const n = rpN(pergunta), por = (nome) => doc.folhas.find((f) => f.nome === nome) || null;
  if (/\b(verificac\w*|inconsistenc\w*|erro|erros|errad\w*|estranh\w*|confer\w*|divergenc\w*|problema|problemas)\b/.test(n) && por('Verificações')) return por('Verificações');
  if (/\b(resumo|panorama|comparativo|ranking)\b.*\bcras\b|\bresumo por cras\b/.test(n) && por('Resumo por CRAS')) return por('Resumo por CRAS');
  if (/\b(integrantes?|descumpridores?|motivos?|efeitos?|alerta|bloqueio|suspensao|suspensoes|bva|beneficio|beneficios|frequencia|escolar|faixa|nao cumprimento|condicionalidade|adolescentes?|criancas?)\b/.test(n) && !/\bfamilias?\b.*\b(por|em)\b.*\b(cras|bairro)\b/.test(n) && por('Integrantes')) return por('Integrantes');
  return por('Famílias');
}

export function repercussaoResumoTexto(doc) {
  const r = doc && doc.repercussao; if (!r) return '';
  return 'Repercussão do Bolsa Família reconhecida' + (r.periodo ? ' (' + r.periodo + ')' : '') + ': ' + rpFmt(r.familias) + ' famílias e ' + rpFmt(r.descumpridores) + ' integrantes com descumprimento (' + rpFmt(r.alerta) + ' alerta, ' + rpFmt(r.bloqueio) + ' bloqueio, ' + rpFmt(r.suspensao) + ' suspensão; ' + rpFmt(r.bva) + ' BVA)' + (r.cras ? ', em ' + r.cras + ' CRAS' : '') + '. Abas prontas, sem nome, NIS, CPF, endereço ou telefone: ' + r.abas.join(', ') + '.' + (r.atencoes ? ' Há ' + r.atencoes + (r.atencoes === 1 ? ' ponto' : ' pontos') + ' de atenção na aba Verificações.' : '');
}

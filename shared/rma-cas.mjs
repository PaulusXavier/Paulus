// RMA do CAS (planilha com blocos mensais empilhados por ano + abas de eventos em texto livre), lido no aparelho, sem IA e sem rede.
// A planilha guarda a série em blocos (2026, 2025, 2024...), com cabeçalhos de mês em formatos diferentes ("jan.26", "mar/26") e, às vezes, datas que o Excel
// leu errado (“mês/24” virou 24/01/2024: o 24 é o ano, não o dia). Aqui ela vira abas derivadas, limpas, que a Central de Gráficos e o chat leem como qualquer tabela:
//   RMA mensal   uma linha por atividade × mês (Data, Ano, Mês, Trimestre, Semestre, Atividade, Tipo de atividade, Quantidade)
//   RMA anual    uma linha por atividade, com total por ano, pico e variação (mesmos meses)
//   Eventos      palestras + capacitações + trabalho externo + participação externa, sem repetir o mesmo evento
//   Relatórios   tipo, data, se tem encaminhamento/recomendação (casos individuais não copiam o título: levam nome de pessoa)
//   Visitas      visitas domiciliares: bairro, moradia e sinalizadores (sem rua, sem nome)
//   Verificações o que a planilha tem de estranho (TOTAL em branco, soma que não bate, linha copiada, pico, fim de ano incompleto)
// rmaExpandir(doc) devolve { texto, folhas: [... derivadas + originais], rma: { resumo } } ou o próprio doc quando não é um RMA.
import { psiDividirLinha, psiNorm } from './psicometria.mjs';

const rmaNI = 'Não informado';
const RMA_MES3 = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const RMA_MESES_N = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };
const rmaP2 = (n) => String(n).padStart(2, '0');
const rmaLim = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const rmaN = (s) => psiNorm(String(s == null ? '' : s)).replace(/[_\-.\/:,;()]+/g, ' ').replace(/\s+/g, ' ').trim();
const rmaNP = (s) => psiNorm(String(s == null ? '' : s)).replace(/\s+/g, ' ').trim();   // mantém . ; , (para ler frases até o ponto)
const rmaRotMes = (m) => rmaP2(m) + ' ' + RMA_MES3[m - 1];
const rmaDataTxt = (a, m, d) => rmaP2(d) + '/' + rmaP2(m) + '/' + a;
const rmaTri = (m) => Math.ceil(m / 3) + 'º trimestre';
const rmaSem = (m) => (m <= 6 ? '1º semestre' : '2º semestre');
const rmaMINUSC = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'a', 'o']);
function rmaTitulo(s) {
  const t = rmaLim(s).toLowerCase();
  return t ? t.split(' ').map((w, i) => (i > 0 && rmaMINUSC.has(w) ? w : w.replace(/^([("']*)(\p{L})/u, (m, a, b) => a + b.toUpperCase()))).join(' ') : '';
}
const rmaTituloFrase = (s) => { const t = rmaLim(s).toLowerCase(); return t ? t.charAt(0).toUpperCase() + t.slice(1) : ''; };

function rmaNum(v) {
  const s = rmaLim(v).replace(/\s/g, '');
  if (!s) return null;
  return /^-?\d+([.,]\d+)?$/.test(s) ? Number(s.replace(',', '.')) : null;
}
// "46185", "10/03/2026", "2024-01-24" -> { a, m, d } ou null
function rmaData(v) {
  const s = rmaLim(v);
  if (!s) return null;
  let m = /^(\d{4,5})(?:\.0+)?$/.exec(s);
  if (m && +m[1] > 20000 && +m[1] < 70000) { const d = new Date(Date.UTC(1899, 11, 30) + +m[1] * 86400000); return { a: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; }
  m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/.exec(s);
  if (m) { const a = +m[3] < 100 ? 2000 + +m[3] : +m[3]; return +m[2] >= 1 && +m[2] <= 12 ? { a, m: +m[2], d: +m[1] } : null; }
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? { a: +m[1], m: +m[2], d: +m[3] } : null;
}
function rmaLerAba(texto) {
  return String(texto || '').split(/\r?\n/).map((l) => (l.trim() ? psiDividirLinha(l, '\t') : []));
}
function rmaColuna(row) {
  const n = (row || []).map(rmaN);
  return (nome) => { let i = n.indexOf(nome); if (i < 0) i = n.findIndex((x) => x.startsWith(nome)); return i; };
}
function rmaAcharCab(rows, pred, max) {
  for (let i = 0; i < Math.min(rows.length, max); i++) {
    const n = (rows[i] || []).map(rmaN);
    if (n.filter(Boolean).length >= 3 && pred(n)) return i;
  }
  return -1;
}

// ------------------------------------------------------------------ atividades
const RMA_ATIVS = [
  [/atendimento individual/, 'Atendimento individualizado'], [/visitas? domiciliar/, 'Visitas domiciliares'], [/visitas? institucion/, 'Visitas institucionais'],
  [/orientacao familiar/, 'Orientação familiar'], [/escuta qualificada/, 'Escuta qualificada'], [/^relatorio/, 'Relatório'], [/encaminhamento/, 'Encaminhamentos'],
  [/contato telefonico/, 'Contato telefônico'], [/cesta/, 'Cesta alimentar'], [/palestra/, 'Palestras'], [/capacitacao|seminario/, 'Capacitação'],
  [/trabalho externo/, 'Trabalho externo'], [/rodas? de conversa/, 'Rodas de conversas'], [/^reuniao/, 'Reunião'], [/grupos?|oficina/, 'Grupos/oficinas'],
  [/material informativo/, 'Material informativo'], [/instrumento/, 'Instrumentos de trabalho']
];
function rmaAtividade(v) {
  const k = rmaN(v);
  for (const [re, nome] of RMA_ATIVS) if (re.test(k)) return nome;
  return rmaTitulo(String(v).replace(/\([^)]*\)/g, ' '));
}
function rmaTipoAtividade(nome) {
  const k = rmaN(nome);
  if (/capacitacao|seminario|reuniao|relatorio|instrumento|planejamento|supervisao/.test(k)) return 'Gestão e equipe';
  if (/atendimento|orientacao|escuta|contato|encaminh|cesta/.test(k)) return 'Atendimento individual e familiar';
  if (/visita/.test(k)) return 'Visitas';
  if (/palestra|roda|grupo|oficina|trabalho externo|material|\bacoes?\b|evento/.test(k)) return 'Ações coletivas';
  return 'Outras atividades';
}

// ------------------------------------------------------------------ blocos do RMA
// mês do cabeçalho: "jan.26", "mar/26", "mai./26", número de série do Excel (45315) ou data (2024-01-24)
function rmaMesDe(v) {
  const s = rmaLim(v);
  if (!s) return null;
  const t = /^([a-zç]{3})/.exec(rmaN(s));
  if (t && RMA_MESES_N[t[1]]) return { mes: RMA_MESES_N[t[1]], excel: false };
  const d = rmaData(s);
  return d ? { mes: d.m, ano: d.a, excel: true } : null;
}
function rmaBlocos(rows) {
  const blocos = [];
  for (let i = 0; i < rows.length; i++) {
    const n = (rows[i] || []).map(rmaN);
    if (!(n[0] === 'item' && n[1] === 'atividade')) continue;
    let titulo = null;
    for (let k = i - 1; k >= Math.max(0, i - 3) && !titulo; k--) { const m = /rma\s*(\d{4})/.exec(rmaN((rows[k] || []).join(' ')).replace(/\s+/g, '')); if (m) titulo = +m[1]; }
    const iTot = n.indexOf('total');
    const cols = [];
    (rows[i] || []).forEach((c, j) => { if (j >= 2 && (iTot < 0 || j < iTot)) { const m = rmaMesDe(c); if (m) cols.push({ j, mes: m.mes, anoCab: m.ano, excel: m.excel }); } });
    const ativ = []; let totais = null, fim = i;
    for (let k = i + 1; k < rows.length; k++) {
      const x = rows[k] || [], nome = rmaLim(x[1]) || '', a0 = rmaN(x[0]);
      if (a0 === 'total mensal' || rmaN(nome) === 'total mensal') { totais = x; fim = k; break; }
      if (!nome) { fim = k; if (!x.some((c) => rmaLim(c)) && !ativ.length) continue; break; }
      ativ.push({ linha: x, atividade: rmaAtividade(nome), bruto: nome });
      fim = k;
    }
    const ano = titulo || (cols.find((c) => c.anoCab && !c.excel) || {}).anoCab || (cols[0] && cols[0].anoCab) || null;
    blocos.push({ cab: i, titulo, ano, cols, ativ, totais, iTot, fim, excelLido: cols.some((c) => c.excel) });
  }
  return blocos.filter((b) => b.cols.length >= 3 && b.ativ.length >= 3 && b.ano);
}
function rmaRegistros(blocos) {
  const regs = [], notas = [];
  const vistos = new Set();
  blocos.forEach((b) => {
    if (b.excelLido) {
      const lido = b.cols.find((c) => c.excel && c.anoCab);
      if (lido && lido.anoCab !== b.ano) notas.push({ tipo: 'Informação', ano: b.ano, atividade: '', detalhe: 'Os cabeçalhos de mês viraram datas de ' + lido.anoCab + ' (o Excel leu “mês/' + String(b.ano).slice(2) + '” como dia do mês); usei o ano ' + b.ano + ' do título do bloco.' });
    }
    b.ativ.forEach((a, idx) => {
      b.cols.forEach((c) => {
        const v = rmaNum(a.linha[c.j]);
        if (v == null) return;
        const chave = b.ano + '|' + c.mes + '|' + a.atividade;
        if (vistos.has(chave)) { notas.push({ tipo: 'Atenção', ano: b.ano, atividade: a.atividade, detalhe: 'Atividade repetida no mesmo bloco em ' + RMA_MES3[c.mes - 1] + '/' + b.ano + '; contei o primeiro valor.' }); return; }
        vistos.add(chave);
        regs.push({ ano: b.ano, mes: c.mes, atividade: a.atividade, tipo: rmaTipoAtividade(a.atividade), valor: v, item: idx + 1 });
      });
    });
  });
  regs.sort((x, y) => x.ano - y.ano || x.mes - y.mes || x.item - y.item);
  return { regs, notas };
}

// ------------------------------------------------------------------ datas das abas de eventos
// "46185", "10/03/2026", "24 e 25/02/2026", "13, 15 e 16/04/2026", "24 a 27/02/2026", "01 a 30/06/2026" -> { a, m, d, dias } (data do 1º dia)
function rmaDataEvento(v) {
  const s = rmaLim(v);
  if (!s) return null;
  const um = rmaData(s);
  if (um && !/[a-z]/i.test(s.replace(/[\d\/.\-:\s]/g, ''))) return { a: um.a, m: um.m, d: um.d, dias: 1 };
  const m = /^((?:\d{1,2}\s*(?:,|e|a|-)?\s*)+)[\/.-](\d{1,2})[\/.-](\d{4})$/i.exec(s.replace(/\s+/g, ' '));
  if (m) {
    const dias = m[1].match(/\d{1,2}/g).map(Number), faixa = /\ba\b|\d\s*-\s*\d/i.test(m[1]);
    return { a: +m[3], m: +m[2], d: dias[0], dias: faixa && dias.length === 2 ? Math.abs(dias[1] - dias[0]) + 1 : dias.length };
  }
  return um ? { a: um.a, m: um.m, d: um.d, dias: 1 } : null;
}
function rmaTempo(dt) {
  if (!dt) return ['', '', rmaNI, rmaNI];
  return [rmaDataTxt(dt.a, dt.m, dt.d), String(dt.a), rmaRotMes(dt.m), rmaTri(dt.m)];
}

// ------------------------------------------------------------------ texto livre das abas de eventos
const RMA_FUNCAO = /advogad|psicolog|assistente|facilitador|instrutor|orientador|visitador|pedagog|tecnic|servidor|equipe|palestrante|coordena|professor/;
const RMA_PUBLICO = 'criancas?|adolescentes?|pessoas?|participantes?|mulheres?|homens?|maes?|pais?|meninas?|meninos?|idosos?|jovens?|trabalhadores?|integrantes?|alunos?|usuarios?|familias?|inscritas?|inscritos?|moradores?|adultos?';
const rmaPalavraNum = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };
function rmaParticipantes(principal, descricao, dias) {
  const p = rmaNP(principal), d = rmaNP(descricao);
  const re = new RegExp('(\\d{1,5})\\s+(?:' + RMA_PUBLICO + ')\\b', 'g');
  const faixa = new RegExp('(\\d{1,5})\\s+a\\s+(\\d{1,5})\\s+(?:' + RMA_PUBLICO + ')\\b([^;.]*)').exec(p);
  if (faixa) { const meio = Math.round((+faixa[1] + +faixa[2]) / 2); return { n: /por dia/.test(faixa[3]) && dias > 1 ? meio * dias : meio, tipo: 'Estimado (faixa)' }; }
  const aprox = /aproximadamente\s+(\d{1,5})/.exec(p);
  if (aprox) return { n: +aprox[1], tipo: 'Aproximado' };
  const soma = (t) => { let n = 0, achou = false, x; re.lastIndex = 0; while ((x = re.exec(t))) { if (RMA_FUNCAO.test(x[0])) continue; n += +x[1]; achou = true; } return achou ? n : null; };
  const a = soma(p);
  if (a != null) return { n: a, tipo: 'Exato' };
  let m = /(?:participaram|participacao informada de)\s+([^.;]*)/.exec(d);
  if (m) { const nums = m[1].match(/\b\d{1,4}\b/g); if (nums) return { n: nums.map(Number).reduce((x, y) => x + y, 0), tipo: 'Exato' }; }
  m = /(?:publico informado|participantes do publico|publico)\s*:?\s*(\d{1,5})\b/.exec(d) || /informa\s+(\d{1,5})\s+participantes/.exec(d);
  if (m) return { n: +m[1], tipo: 'Exato' };
  m = new RegExp('(?:com|envolveu|contou com)\\s+(\\d{1,5})\\s+(?:' + RMA_PUBLICO + ')\\b').exec(d);
  if (m && !RMA_FUNCAO.test(m[0])) return { n: +m[1], tipo: 'Exato' };
  m = new RegExp('\\b(\\d{1,5})\\s+(?:criancas e adolescentes|criancas|adolescentes|mulheres|pessoas|participantes|integrantes)\\b').exec(d);
  if (m) return { n: +m[1], tipo: 'Exato' };
  return { n: null, tipo: rmaNI };
}
function rmaPublico(principal, descricao, tipoEvento, titulo) {
  const ordem = [['Crianças e adolescentes', /crianc|adolescente|menina|menino|infantil|jovens/], ['Homens e trabalhadores', /homens|trabalhadores/], ['Mulheres e mães', /mulher|maes|\bmae\b|femin/], ['Adultos e comunidade', /adulto|comunidade|pessoas|integrantes|moradores/]];
  const acha = (t) => { let melhor = null, pos = 1e9; ordem.forEach(([nome, re]) => { const m = re.exec(t); if (m && m.index < pos) { pos = m.index; melhor = nome; } }); return melhor; };
  const p = rmaNP(principal), d = rmaNP(descricao);
  if (/^(equipe|dpsb)/.test(p) || /visita tecnica/.test(rmaNP(titulo))) return 'Equipe técnica';
  const direto = acha(p);
  if (direto) return direto;
  const frase = /participaram\s+([^.;]*)/.exec(d), daFrase = frase ? acha(frase[1]) : null;
  if (daFrase) return daFrase;
  if (tipoEvento === 'Capacitação' && /instrutor|orientador|visitador|equipe|tecnic/.test(d + ' ' + p) && !/mulheres/.test(d)) return 'Equipe e orientadores';
  return acha(d) || rmaNI;
}
const RMA_TEMAS = [
  ['Trabalho infantil', /trabalho infantil|circuito do saber|petiacao|erradicacao/],
  ['Saúde mental e prevenção do suicídio', /saude mental|suicidio|janeiro branco/],
  ['Violência contra a mulher', /violencia domestica|agosto lilas|violencia contra (as )?mulheres|superacao feminina/],
  ['Proteção de crianças e adolescentes', /faca bonito|maio laranja|violencia sexual|cuidados com o corpo/],
  ['Saúde da mulher', /outubro rosa|saude da mulher/],
  ['Renda, educação financeira e qualificação', /educacao financeira|economia criativa|empreendedor|bazar|florescer|customizacao|geracao de renda|workshop/],
  ['Adolescência e saúde sexual', /expocuidado|gravidez/],
  ['Mães atípicas e convivência de mulheres', /maes atipicas|grupo de convivencia/],
  ['Formação da equipe', /capacitacao|instrutores|orientadores sociais|visitadores/],
  ['Troca técnica e articulação de rede', /visita tecnica/],
  ['Cultura, esporte e lazer', /passeio|visita pedagogica|expoferr|museu|ballet|bale\b|teatro|torneio|semana literaria|parque|circo|mostra|ritbox|zumba|futsal|karate/]
];
function rmaTema(titulo, descricao) {
  const t = rmaN(titulo), d = rmaN(descricao);
  for (const [nome, re] of RMA_TEMAS) if (re.test(t)) return nome;
  for (const [nome, re] of RMA_TEMAS) if (re.test(d)) return nome;
  return 'Outros temas';
}
const rmaLocalCurto = (v) => rmaLim(v).split(/;| — | – /)[0].trim() || rmaNI;
const rmaNoCAS = (local) => (/\bcas\b/.test(rmaN(local)) ? 'No CAS' : (rmaLim(local) ? 'Fora do CAS' : rmaNI));
function rmaTituloCurto(v) {
  let t = rmaLim(v);
  const i = t.search(/\.\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/);
  if (i > 15) t = t.slice(0, i);
  return t.length > 120 ? t.slice(0, 117).replace(/\s+\S*$/, '') + '…' : t;
}
const RMA_PARCERIA = /parceria|parceiro|em conjunto|sicredi|unip|bombeiros|dpetr|dpse|ceppj|ceppir|ceped|cgtep|defensoria|ciapd/;

function rmaLerEventos(achadas) {
  const lista = [];
  const corpo = (rows, h) => rows.slice(h + 1).filter((r) => r.some((c) => rmaLim(c)));
  const ler = (a, fonte, ordem, campos) => {
    if (!a) return;
    const c = rmaColuna(a.rows[a.h]), ix = {};
    Object.keys(campos).forEach((k) => { ix[k] = c(campos[k]); });
    corpo(a.rows, a.h).forEach((r) => lista.push({ fonte, ordem, titulo: r[ix.titulo], data: r[ix.data], local: ix.local >= 0 ? r[ix.local] : '', desc: ix.desc >= 0 ? r[ix.desc] : r[ix.titulo], publico: ix.publico >= 0 ? r[ix.publico] : '' }));
  };
  ler(achadas.palestra, 'Palestra', 2, { titulo: 'titulo da palestra', data: 'data', local: 'local', desc: 'descricao', publico: 'publico alvo' });
  ler(achadas.capacitacao, 'Capacitação', 3, { titulo: 'capacitacao', data: 'data', local: 'local', desc: 'descricao' });
  ler(achadas.externo, 'Trabalho externo', 1, { titulo: 'trabalho externo', data: 'data', local: 'local', publico: 'participantes' });
  ler(achadas.participacao, 'Participação externa', 4, { titulo: 'evento', data: 'data', local: 'local', desc: 'descricao' });
  const gen = new Set(['atividade', 'atividades', 'educativa', 'criancas', 'adolescentes', 'evento', 'programacao', 'participacao', 'externa', 'externo', 'trabalho', 'infantil', 'centro', 'equipe', 'campanha', 'realizada', 'realizado', 'prevencao', 'enfrentamento', 'sociais', 'social']);
  lista.forEach((e) => {
    e.dt = rmaDataEvento(e.data);
    const pp = rmaParticipantes(e.publico, e.desc, e.dt ? e.dt.dias : 1);
    e.n = pp.n; e.tipoN = pp.tipo;
    e.fichas = new Set(rmaN(e.titulo).split(' ').filter((w) => w.length >= 7 && !gen.has(w)));
  });
  lista.sort((x, y) => x.ordem - y.ordem);
  const unicos = [];
  lista.forEach((e) => {
    const mesmo = unicos.find((u) => u.dt && e.dt && u.dt.a === e.dt.a && u.dt.m === e.dt.m && u.dt.d === e.dt.d &&
      ((u.n != null && e.n != null) ? u.n === e.n : Array.from(e.fichas).some((f) => u.fichas.has(f))));
    if (!mesmo) { unicos.push(Object.assign({ fontes: [e.fonte] }, e)); return; }
    if (!mesmo.fontes.includes(e.fonte)) mesmo.fontes.push(e.fonte);
    if (mesmo.n == null && e.n != null) { mesmo.n = e.n; mesmo.tipoN = e.tipoN; }
    if (!rmaLim(mesmo.local) && rmaLim(e.local)) mesmo.local = e.local;
    if (!rmaLim(mesmo.publico) && rmaLim(e.publico)) mesmo.publico = e.publico;
    mesmo.desc = rmaLim(mesmo.desc) + ' ' + rmaLim(e.desc);
  });
  return { bruto: lista.length, unicos };
}
const RMA_FONTES_ORDEM = ['Palestra', 'Capacitação', 'Trabalho externo', 'Participação externa'];
const rmaChave = (dt) => (dt ? dt.a * 10000 + dt.m * 100 + dt.d : 99999999);
function rmaTabelaEventos(ev) {
  const cab = ['Título', 'Tipo', 'Data', 'Ano', 'Mês', 'Trimestre', 'Local', 'Local (grupo)', 'Participantes', 'Número informado', 'Público', 'Tema', 'Dias de duração', 'Com parceria', 'Registrado em'];
  const linhas = ev.unicos.slice().sort((x, y) => rmaChave(x.dt) - rmaChave(y.dt)).map((e) => {
    const t = rmaTempo(e.dt);
    return [rmaTituloCurto(e.titulo), e.fonte, t[0], t[1], t[2], t[3], rmaLocalCurto(e.local), rmaNoCAS(e.local), e.n == null ? '' : e.n, e.tipoN, rmaPublico(e.publico, e.desc, e.fonte, e.titulo), rmaTema(e.titulo, e.desc), e.dt ? e.dt.dias : '',
      RMA_PARCERIA.test(rmaN(e.desc + ' ' + e.local + ' ' + e.titulo)) ? 'Sim' : 'Não', e.fontes.slice().sort((a, b) => RMA_FONTES_ORDEM.indexOf(a) - RMA_FONTES_ORDEM.indexOf(b)).join(' + ')];
  });
  return { cab, linhas };
}

// ------------------------------------------------------------------ relatórios e visitas
function rmaTipoRelatorio(titulo, texto) {
  const t = rmaN(titulo), x = rmaN(titulo + ' ' + texto), corpo = rmaN(texto).slice(0, 400);
  const individual = /^relatorio de acompanhamento\b|^estudo de caso\b/.test(t) || /\busuari[oa]\b/.test(corpo);
  if (individual || /\blaudo\b|colo de mae|inclusao no/.test(t + ' ' + corpo.slice(0, 200))) return { tipo: 'Acompanhamento de caso', individual: !!individual };
  if (/viagem|visita tecnica/.test(x)) return { tipo: 'Viagem e visita técnica', individual: false };
  if (/encontro|lista de frequencia/.test(t)) return { tipo: 'Frequência e encontros', individual: false };
  if (/socioeconomic|selecao/.test(x)) return { tipo: 'Análise socioeconômica e seleção', individual: false };
  if (/relatorio geral|programacoes? do mes|relatorio do mes|relatorio de gestao|mes de|quantitativo|atualizacao e complementacao|relatorio mes/.test(x)) return { tipo: 'Relatório mensal e geral', individual: false };
  if (/matricula|inscri|aniversariantes|alunos|oficinas|interesse|desistenc|deficiencia/.test(x)) return { tipo: 'Levantamento de matrículas e inscrições', individual: false };
  return { tipo: 'Outros relatórios', individual: false };
}
function rmaTabelaRelatorios(R) {
  const c = rmaColuna(R.rows[R.h]), iT = c('relatorio'), iD = c('data'), iE = c('encaminhamento'), iR = c('resultado'), iRe = c('recomendacoes'), iC = c('conclusoes');
  const cab = ['Tipo de relatório', 'Título', 'Data', 'Ano', 'Mês', 'Trimestre', 'Sobre uma pessoa', 'Com encaminhamento', 'Com recomendações'];
  const linhas = R.rows.slice(R.h + 1).filter((r) => r.some((x) => rmaLim(x))).map((r) => {
    const info = rmaTipoRelatorio(r[iT], rmaLim(r[iR]) + ' ' + rmaLim(r[iE]) + ' ' + rmaLim(r[iC])), t = rmaTempo(rmaDataEvento(r[iD]));
    return [info.tipo, info.individual ? '(caso individual: título omitido)' : rmaTituloCurto(r[iT]), t[0], t[1], t[2], t[3], info.individual ? 'Sim' : 'Não', rmaLim(r[iE]) ? 'Sim' : 'Não', iRe >= 0 && rmaLim(r[iRe]) ? 'Sim' : 'Não'];
  });
  return { cab, linhas };
}
const RMA_FLAGS_VISITA = [
  ['Bolsa Família (citado)', /bolsa familia/], ['BPC (citado)', /\bbpc\b|prestacao continuada/], ['CadÚnico (citado)', /cad ?unico/],
  ['Pessoa com deficiência na família', /deficiencia|\bpcd\b|\btea\b|autis/], ['Família monoparental', /monoparental|reside sozinha|mae solo/],
  ['Sem renda formal', /sem renda formal|sem renda|autonom/], ['Cesta alimentar indicada', /cesta/]
];
function rmaTabelaVisitas(V) {
  const c = rmaColuna(V.rows[V.h]), iP = c('proposito'), iD = c('data'), iEt = c('etnia'), iNa = c('nacionalidade'), iMo = c('condicoes da moradia'), iBa = c('bairro');
  const cab = ['Propósito', 'Data', 'Ano', 'Mês', 'Trimestre', 'Bairro', 'Etnia', 'Nacionalidade', 'Tipo de moradia', 'Cômodos'].concat(RMA_FLAGS_VISITA.map((f) => f[0]));
  const linhas = V.rows.slice(V.h + 1).filter((r) => r.some((x) => rmaLim(x))).map((r) => {
    const tudo = rmaN(r.join(' ')), t = rmaTempo(rmaDataEvento(r[iD])), moradia = rmaN(r[iMo]), prop = rmaN(r[iP]);
    const proposito = /beneficio eventual|cesta/.test(prop) ? 'Benefício eventual (cesta)' : /demanda espontanea/.test(prop) ? 'Demanda espontânea' : /acompanhamento/.test(prop) ? 'Acompanhamento' : rmaLim(r[iP]) ? 'Outro propósito' : rmaNI;
    const bairro = rmaLim(r[iBa]).split(/\s+[—–-]\s+|,/)[0].trim();   // só o bairro: rua, bloco e apartamento não são copiados
    const cm = /(\d{1,2})\s+comodos/.exec(moradia) || new RegExp('\\b(' + Object.keys(rmaPalavraNum).join('|') + ')\\s+comodos').exec(moradia);
    const et = rmaLim(r[iEt]);
    return [proposito, t[0], t[1], t[2], t[3], bairro ? rmaTitulo(bairro) : rmaNI, !et || /^[-–—]+$/.test(et) ? 'Não informada' : rmaTituloFrase(et), rmaLim(r[iNa]) ? rmaTituloFrase(r[iNa]) : rmaNI,
      /apartamento/.test(moradia) ? 'Apartamento' : /\bcasa\b/.test(moradia) ? 'Casa' : /domicilio/.test(moradia) ? 'Domicílio (tipo não detalhado)' : moradia ? 'Outro' : rmaNI, cm ? (rmaPalavraNum[cm[1]] || +cm[1]) : '']
      .concat(RMA_FLAGS_VISITA.map((f) => (f[1].test(tudo) ? 'Sim' : 'Não')));
  });
  return { cab, linhas };
}

// ------------------------------------------------------------------ abas do RMA: mensal (longa) e anual
const rmaRotPeriodo = (a, m) => RMA_MES3[m - 1] + '/' + a;
function rmaTabelaMensal(regs) {
  return { cab: ['Data', 'Ano', 'Mês', 'Trimestre', 'Semestre', 'Atividade', 'Tipo de atividade', 'Quantidade'], linhas: regs.map((r) => [rmaDataTxt(r.ano, r.mes, 1), String(r.ano), rmaRotMes(r.mes), rmaTri(r.mes), rmaSem(r.mes), r.atividade, r.tipo, r.valor]) };
}
function rmaTabelaAnual(regs) {
  const anos = Array.from(new Set(regs.map((r) => r.ano))).sort((a, b) => a - b);
  const ativs = [];
  regs.forEach((r) => { if (!ativs.some((a) => a.nome === r.atividade)) ativs.push({ nome: r.atividade, tipo: r.tipo }); });
  const ult = anos.length >= 2 ? anos.slice(-2) : null;
  const cab = ['Atividade', 'Tipo de atividade'].concat(anos.map((a) => 'Total ' + a), ['Total geral', 'Mês de pico', 'Quantidade no pico']);
  if (ult) cab.push('Variação ' + ult[0] + ' a ' + ult[1] + ' (%, mesmos meses)');
  const linhas = ativs.map((a) => {
    const minhas = regs.filter((r) => r.atividade === a.nome);
    const porAno = anos.map((y) => minhas.filter((r) => r.ano === y).reduce((s, r) => s + r.valor, 0));
    let pico = null; minhas.forEach((r) => { if (!pico || r.valor > pico.valor) pico = r; });
    const l = [a.nome, a.tipo].concat(porAno, [porAno.reduce((s, v) => s + v, 0), pico && pico.valor > 0 ? rmaRotPeriodo(pico.ano, pico.mes) : '', pico && pico.valor > 0 ? pico.valor : '']);
    if (ult) {
      // compara só os meses que existem nos dois anos (ano em andamento não pode perder para ano inteiro)
      const m1 = new Map(minhas.filter((r) => r.ano === ult[0]).map((r) => [r.mes, r.valor])), m2 = new Map(minhas.filter((r) => r.ano === ult[1]).map((r) => [r.mes, r.valor]));
      let s1 = 0, s2 = 0; m2.forEach((v, mes) => { if (m1.has(mes)) { s1 += m1.get(mes); s2 += v; } });
      l.push(s1 > 0 ? Math.round((s2 / s1 - 1) * 1000) / 10 : '');
    }
    return l;
  });
  return { cab, linhas, anos };
}
const rmaEsc = (v) => String(v == null ? '' : v).replace(/[\t\r\n]+/g, ' ');
const rmaTsv = (cab, linhas) => [cab].concat(linhas).map((l) => l.map(rmaEsc).join('\t')).join('\n');

// ------------------------------------------------------------------ verificações (o que a planilha tem de estranho)
const rmaMediana = (v) => { const o = v.slice().sort((a, b) => a - b), n = o.length; return n ? (n % 2 ? o[(n - 1) / 2] : (o[n / 2 - 1] + o[n / 2]) / 2) : 0; };
const rmaLista = (a) => (a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1]);
function rmaVerificar(blocos, regs, notas, ev, rel) {
  const V = notas.map((n) => [n.tipo || 'Informação', 'RMA', n.ano || '', n.atividade || '', n.detalhe]);
  const add = (grav, aba, ano, ativ, det) => V.push([grav, aba, ano || '', ativ || '', det]);
  const f = (n) => Number(n).toLocaleString('pt-BR');
  blocos.forEach((b) => {
    const soma = (a) => b.cols.reduce((s, c) => { const v = rmaNum(a.linha[c.j]); return s + (v == null ? 0 : v); }, 0);
    const semTotal = [];
    if (b.iTot >= 0) b.ativ.forEach((a) => {
      const dado = rmaNum(a.linha[b.iTot]), calc = soma(a);
      if (dado == null && calc > 0) semTotal.push([a.atividade, calc]);
      else if (dado != null && dado !== calc) add('Atenção', 'RMA', b.ano, a.atividade, 'A coluna TOTAL diz ' + f(dado) + ', mas a soma dos meses dá ' + f(calc) + '.');
    });
    semTotal.forEach(([a, c]) => add('Atenção', 'RMA', b.ano, a, 'A coluna TOTAL está em branco; a soma dos meses dá ' + f(c) + '.'));
    if (b.totais) {
      b.cols.forEach((c) => {
        const dado = rmaNum(b.totais[c.j]), calc = b.ativ.reduce((s, a) => { const v = rmaNum(a.linha[c.j]); return s + (v == null ? 0 : v); }, 0);
        if (dado != null && dado !== calc) add('Atenção', 'RMA', b.ano, '', 'TOTAL MENSAL de ' + RMA_MES3[c.mes - 1] + ' diz ' + f(dado) + ', mas a soma das atividades dá ' + f(calc) + '.');
      });
      const geral = b.iTot >= 0 ? rmaNum(b.totais[b.iTot]) : null, calcG = b.ativ.reduce((s, a) => s + soma(a), 0);
      if (geral != null && geral !== calcG) {
        const falta = semTotal.reduce((s, x) => s + x[1], 0);
        add('Atenção', 'RMA', b.ano, '', 'O TOTAL geral do ano diz ' + f(geral) + ', mas a soma dos meses dá ' + f(calcG) + ' (diferença de ' + f(calcG - geral) + ')' + (semTotal.length && falta === calcG - geral ? ': vem das linhas sem TOTAL (' + rmaLista(semTotal.map((x) => x[0])) + '). Os gráficos usam a soma dos meses.' : '. Os gráficos usam a soma dos meses.'));
      }
    }
    // atividades diferentes com exatamente os mesmos valores em vários meses (possível linha copiada)
    const grupos = new Map();
    b.cols.forEach((c) => {
      const porValor = new Map();
      b.ativ.forEach((a) => { const v = rmaNum(a.linha[c.j]); if (v != null && v >= 10) (porValor.get(v) || porValor.set(v, []).get(v)).push(a.atividade); });
      porValor.forEach((nomes) => { if (nomes.length >= 2) { const k = nomes.slice().sort().join('|'); (grupos.get(k) || grupos.set(k, []).get(k)).push(c.mes); } });
    });
    grupos.forEach((meses, k) => { if (meses.length >= 3) add('Atenção', 'RMA', b.ano, k.split('|').join(' = '), 'Valores exatamente iguais em ' + rmaLista(meses.map((m) => RMA_MES3[m - 1])) + '/' + b.ano + '. Pode ser linha copiada em vez de contagem própria; confira.'); });
  });
  // pico muito acima do habitual, agrupado por atividade
  const porAtiv = new Map();
  regs.forEach((r) => (porAtiv.get(r.atividade) || porAtiv.set(r.atividade, []).get(r.atividade)).push(r));
  const picos = [];
  porAtiv.forEach((rs, nome) => {
    const med = rmaMediana(rs.map((r) => r.valor)), altos = rs.filter((r) => r.valor >= 25 && r.valor >= 5 * Math.max(med, 1)).sort((a, b) => b.valor - a.valor);
    if (altos.length) picos.push({ nome, med, altos, forca: altos[0].valor / Math.max(med, 1) });
  });
  picos.sort((a, b) => b.forca - a.forca).slice(0, 6).forEach((p) => {
    const anos = new Set(p.altos.map((r) => r.ano)), lista = p.altos.slice(0, 4).map((r) => RMA_MES3[r.mes - 1] + '/' + r.ano + ' (' + f(r.valor) + ')');
    add('Informação', 'RMA', anos.size === 1 ? p.altos[0].ano : '', p.nome, 'Meses muito acima do habitual da atividade (mediana ' + f(p.med) + '): ' + rmaLista(lista) + (p.altos.length > 4 ? ' e mais ' + (p.altos.length - 4) : '') + '. Pode ser uma ação grande ou erro de digitação.');
  });
  // cobertura e fim de ano incompleto
  Array.from(new Set(regs.map((r) => r.ano))).sort((a, b) => a - b).forEach((y) => {
    const doAno = regs.filter((r) => r.ano === y), meses = Array.from(new Set(doAno.map((r) => r.mes))).sort((a, b) => a - b);
    const tot = meses.map((m) => doAno.filter((r) => r.mes === m).reduce((s, r) => s + r.valor, 0));
    const faltam = []; for (let m = 1; m <= 12; m++) if (!meses.includes(m)) faltam.push(RMA_MES3[m - 1]);
    if (faltam.length) add('Informação', 'RMA', y, '', 'Meses sem nenhum registro em ' + y + ': ' + rmaLista(faltam) + '. O total do ano é só dos meses preenchidos.');
    let k = meses.length;
    while (k > 3 && meses.length - k < 3) { const med = rmaMediana(tot.slice(0, k - 1)); if (tot[k - 1] < 0.25 * med) k--; else break; }
    if (k < meses.length && meses.length - k <= 3) add('Atenção', 'RMA', y, '', 'Total muito baixo no fim do ano: ' + rmaLista(meses.slice(k).map((m, i) => RMA_MES3[m - 1] + ' (' + f(tot[k + i]) + ')')) + ' contra mediana de ' + f(rmaMediana(tot.slice(0, k))) + ' nos meses anteriores. Pode ser registro ainda incompleto, não queda real.');
  });
  if (ev) {
    const sem = ev.unicos.filter((e) => !e.dt).length;
    if (sem) add('Atenção', 'Eventos', '', '', sem + ' evento(s) sem data legível: ficam fora dos gráficos por mês e ano.');
    if (ev.bruto > ev.unicos.length) add('Informação', 'Eventos', '', '', (ev.bruto - ev.unicos.length) + ' registro(s) repetido(s) em outra aba (mesma data e mesmo número de participantes) foram contados uma vez. Em “Registrado em” aparece onde cada evento consta.');
    const semN = ev.unicos.filter((e) => e.n == null).length;
    if (semN) add('Informação', 'Eventos', '', '', semN + ' evento(s) sem número de participantes no texto: ficam de fora das somas de participantes.');
  }
  if (rel) { const sem = rel.linhas.filter((l) => !l[2]).length; if (sem) add('Atenção', 'Relatórios', '', '', sem + ' relatório(s) sem data legível.'); }
  return V;
}

// ------------------------------------------------------------------ montagem
function rmaDetectar(folhas) {
  const out = { rma: null, palestra: null, capacitacao: null, externo: null, participacao: null, relatorio: null, visitas: null };
  for (const f of folhas) {
    const rows = rmaLerAba(f.texto);
    if (!rows.length) continue;
    const blocos = rmaBlocos(rows), nAtiv = blocos.reduce((s, b) => s + b.ativ.length, 0);
    if (blocos.length && nAtiv >= 3) { if (!out.rma || nAtiv > out.rma.nAtiv) out.rma = { f, rows, blocos, nAtiv }; continue; }
    const h = (pred) => rmaAcharCab(rows, pred, 20);
    let i;
    if (!out.palestra && (i = h((n) => n.includes('titulo da palestra') && n.includes('palestrante'))) >= 0) { out.palestra = { f, rows, h: i }; continue; }
    if (!out.capacitacao && (i = h((n) => n[0] === 'capacitacao' && n.includes('data') && (n.includes('palestrante') || n.some((x) => x.startsWith('descricao'))))) >= 0) { out.capacitacao = { f, rows, h: i }; continue; }
    if (!out.externo && (i = h((n) => n[0] === 'trabalho externo' && n.includes('data') && n.includes('participantes'))) >= 0) { out.externo = { f, rows, h: i }; continue; }
    if (!out.participacao && (i = h((n) => n[0] === 'evento' && n.includes('data') && n.includes('local') && n.some((x) => x.startsWith('descricao')))) >= 0) { out.participacao = { f, rows, h: i }; continue; }
    if (!out.relatorio && (i = h((n) => n[0] === 'relatorio' && n.includes('data') && n.includes('resultado'))) >= 0) { out.relatorio = { f, rows, h: i }; continue; }
    if (!out.visitas && (i = h((n) => n.some((x) => x.startsWith('proposito')) && n.includes('data') && n.includes('bairro'))) >= 0) { out.visitas = { f, rows, h: i }; continue; }
  }
  return out;
}

export function rmaExpandir(doc) {
  try {
    if (!doc || doc.rma) return doc;
    const originais = Array.isArray(doc.folhas) && doc.folhas.length ? doc.folhas.filter((f) => f && f.nome && typeof f.texto === 'string') : (typeof doc.texto === 'string' ? [{ nome: 'RMA', texto: doc.texto }] : []);
    if (!originais.length) return doc;
    const det = rmaDetectar(originais);
    if (!det.rma) return doc;
    const { regs, notas } = rmaRegistros(det.rma.blocos);
    if (regs.length < 6) return doc;
    const mensal = rmaTabelaMensal(regs), anual = rmaTabelaAnual(regs);
    const novas = [{ nome: 'RMA mensal', texto: rmaTsv(mensal.cab, mensal.linhas) }, { nome: 'RMA anual', texto: rmaTsv(anual.cab, anual.linhas) }];
    const achadas = { palestra: det.palestra, capacitacao: det.capacitacao, externo: det.externo, participacao: det.participacao };
    const ev = Object.values(achadas).some(Boolean) ? rmaLerEventos(achadas) : null;
    let evT = null; if (ev && ev.unicos.length) { evT = rmaTabelaEventos(ev); novas.push({ nome: 'Eventos', texto: rmaTsv(evT.cab, evT.linhas) }); }
    const rel = det.relatorio ? rmaTabelaRelatorios(det.relatorio) : null;
    if (rel && rel.linhas.length) novas.push({ nome: 'Relatórios', texto: rmaTsv(rel.cab, rel.linhas) });
    const vis = det.visitas ? rmaTabelaVisitas(det.visitas) : null;
    if (vis && vis.linhas.length) novas.push({ nome: 'Visitas', texto: rmaTsv(vis.cab, vis.linhas) });
    const ver = rmaVerificar(det.rma.blocos, regs, notas, ev, rel);
    if (ver.length) novas.push({ nome: 'Verificações', texto: rmaTsv(['Gravidade', 'Aba', 'Ano', 'Atividade', 'Detalhe'], ver) });
    const nomesNovos = new Set(novas.map((x) => x.nome));
    const mantidas = originais.filter((f) => !nomesNovos.has(f.nome));
    const pri = regs[0], ult = regs[regs.length - 1];
    const resumo = {
      registros: regs.length, anos: anual.anos.slice(), atividades: anual.linhas.length, primeiro: rmaRotPeriodo(pri.ano, pri.mes), ultimo: rmaRotPeriodo(ult.ano, ult.mes),
      eventos: evT ? evT.linhas.length : 0, eventosRepetidos: ev ? ev.bruto - ev.unicos.length : 0, relatorios: rel ? rel.linhas.length : 0, visitas: vis ? vis.linhas.length : 0,
      atencoes: ver.filter((v) => v[0] === 'Atenção').length, verificacoes: ver.length, abas: novas.map((x) => x.nome)
    };
    return Object.assign({}, doc, { texto: novas[0].texto, folhas: novas.concat(mantidas), rma: resumo });
  } catch (e) { return doc; }
}

// Sem "aba X" no pedido, escolhe a aba derivada pelo assunto; o padrão é a série mensal do RMA.
export function rmaAbaPorTema(doc, pergunta) {
  if (!doc || !doc.rma || !Array.isArray(doc.folhas)) return null;
  const n = rmaN(pergunta), por = (nome) => doc.folhas.find((f) => f.nome === nome) || null;
  if (/\b(participantes?|publico|tema|temas|campanha|parceria|parcerias|local|locais|evento|eventos|duracao)\b/.test(n) && por('Eventos')) return por('Eventos');
  if (/\b(bairro|bairros|etnia|nacionalidade|moradia|comodos|bolsa familia|bpc|cadunico|monoparental)\b/.test(n) && por('Visitas')) return por('Visitas');
  if (/\b(tipo de relatorio|encaminhamento|recomendacao|recomendacoes|relatorios elaborados)\b/.test(n) && por('Relatórios')) return por('Relatórios');
  if (/\b(verificac\w*|inconsistenc\w*|erro|erros|confer\w*|divergenc\w*|problema|problemas)\b/.test(n) && por('Verificações')) return por('Verificações');
  if (/\b(variacao|crescimento|queda|comparativo|ano a ano|total por ano|pico)\b/.test(n) && por('RMA anual')) return por('RMA anual');
  return por('RMA mensal');
}

export function rmaResumoTexto(doc) {
  const r = doc && doc.rma; if (!r) return '';
  const f = (x) => x.toLocaleString('pt-BR');
  const extra = [];
  if (r.eventos) extra.push(f(r.eventos) + ' eventos' + (r.eventosRepetidos ? ' (' + r.eventosRepetidos + ' repetidos entre abas contados uma vez)' : ''));
  if (r.relatorios) extra.push(f(r.relatorios) + ' relatórios');
  if (r.visitas) extra.push(f(r.visitas) + ' visitas domiciliares');
  return 'RMA reconhecido: ' + f(r.registros) + ' registros mensais de ' + r.atividades + ' atividades, ' + r.primeiro + ' a ' + r.ultimo + (extra.length ? '; ' + extra.join(', ') : '') + '. Abas prontas: ' + r.abas.join(', ') + '.' + (r.atencoes ? ' ' + r.atencoes + ' ponto(s) de atenção na aba Verificações.' : '');
}

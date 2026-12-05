// Visuais ao estilo Power BI, feitos inteiramente no aparelho (sem IA, sem rede): cartão (KPI), cartões, tabela visual (barras de dados),
// matriz visual (escala de cor + totais), gráfico de fita, árvore de decomposição e painel (relatório com cartões + vários gráficos).
// FONTE ÚNICA: navegador (via build) e testes. Nomes com prefixo "gpb"/"GPB" (no navegador os módulos viram um arquivo só).
//
//   graficoPbiEhPedido(texto)                       -> true se o texto pede um dos visuais deste módulo
//   graficoPbiResponder(texto, tabelaCsv, desenhar) -> { tipo:'grafico', texto, svg, grafico, csv? } ou null (deixa para os outros gráficos)
//                                                     (desenhar(pedido, csv) é a cadeia dos demais gráficos; só o painel a usa)
//   graficoPbiPlano(tabelaCsv)                      -> { cartoes, visuais:[{ rot, pedido }], segmentos:[{ coluna, valores }], titulo } ou null
//                                                     (o painel interativo do console monta os mesmos visuais, com filtros por clique)
//
// Reaproveita a leitura de pedidos do agrupamento (tabela-agrupar.mjs): colunas, filtros ("onde Regiao = Norte ou Sul"), datas ("por mês"),
// faixas, top N e a proteção de grupos pequenos valem aqui também.
import { psiLerTabela, psiNorm, psiMencoes } from './psicometria.mjs';
import { agruparDados, agruparIndices, agruparMinimo, agruparProtecao, agruparUsadosTxt } from './tabela-agrupar.mjs';
import { gexXml, gexFin, gexFmt, gexN, gexCorta, gexCsv, gexTxt, gexMontar, gexLegenda, gexTopo, gexEixos, GEX_PAL } from './grafico-extra-svg.mjs';

const gpbNorm = (s) => psiNorm(String(s == null ? '' : s)).replace(/\s+/g, ' ');
const GPB_AVISO = 'A base não saiu deste aparelho e não consumiu cota de IA.';
const GPB_AZUL = '#118DFF', GPB_BOM = '#107C10', GPB_RUIM = '#D64550';

// ------------------------------------------------------------------ detecção
const GPB_TIPOS = [
  ['painel', /\b(?:painel|dashboard)\b(?! (?:de|do) (?:dispersao|controle|graficos?))|\bpagina de relatorio\b/],
  ['decomp', /\barvore de decomposicao\b|\bdecomposition tree\b|\bdecomposicao (?:de|do|da|por)\b/],
  ['fita', /\bgrafico de fita\b|\bfita (?:de|do|da|por)\b|\bribbon\b/],
  ['matriz', /\bmatriz (?:visual|power bi)\b|\bvisual de matriz\b|\bmatriz (?:de|com) (?:soma|media|mediana|contagem|maximo|minimo|total)\b/],
  ['tabelavis', /\btabela (?:visual|power bi)\b|\bvisual de tabela\b|\btabela com (?:barras|formatacao condicional|barras de dados)\b/],
  ['cartoes', /\bcartoes\b|\bcards\b/],
  ['cartao', /\bcartao\b|\bcard\b|\bkpi\b/]
];
function gpbTipo(n) {
  for (let i = 0; i < GPB_TIPOS.length; i++) if (GPB_TIPOS[i][1].test(n)) return GPB_TIPOS[i][0];
  return null;
}
export function graficoPbiEhPedido(texto) { return !!gpbTipo(gpbNorm(texto)); }

// ------------------------------------------------------------------ apoio
const gpbUteis = (t) => t.colunas.filter((c) => !c.pii && !c.id);
const gpbEhNome = (c) => /(^| )(nome|name|sobrenome|email|e mail|telefone|cpf|nis|endereco)( |$)/.test(c.norm || '');
const gpbEhData = (s) => /^\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}$|^\d{4}-\d{2}-\d{2}/.test(String(s == null ? '' : s).trim());
function gpbColData(tabela) {
  return tabela.colunas.filter((c) => c.tipo === 'cat').filter((c) => { const v = c.valores.filter((x) => x != null); return v.length >= 3 && v.filter(gpbEhData).length >= v.length * 0.7; })[0] || null;
}
function gpbMes(s) {   // 'AAAA-MM' de dd/mm/aaaa ou aaaa-mm-dd
  const t = String(s).trim(); let m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/.exec(t);
  if (m) { const a = +m[3] < 100 ? 2000 + +m[3] : +m[3]; return a + '-' + String(+m[2]).padStart(2, '0'); }
  m = /^(\d{4})-(\d{2})-\d{2}/.exec(t); return m ? m[1] + '-' + m[2] : null;
}
const GPB_MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const gpbRotMes = (k) => GPB_MESES[+k.slice(5, 7) - 1] + '/' + k.slice(2, 4);
const GPB_SOMAVEL = /(^| )(valor|salario|renda|receita|custo|preco|total|pagamento|despesa|gasto|faturamento|quantia|montante|beneficio|quantidade|participantes)( |$)/;
const GPB_FUNS = [['contagem', /\b(?:contagem|contar|conte|registros|quantos|quantas)\b/], ['mediana', /\bmediana\b/], ['soma', /\b(?:soma|somar|total|somas)\b/], ['media', /\b(?:media|medias|medio)\b/], ['max', /\b(?:maximo|maxima|maior)\b/], ['min', /\b(?:minimo|minima|menor)\b/]];
const GPB_NOME_FUN = { contagem: 'Contagem', soma: 'Soma', media: 'Média', mediana: 'Mediana', max: 'Máximo', min: 'Mínimo' };
const gpbFun = (n) => { const f = GPB_FUNS.filter((x) => x[1].test(n))[0]; return f ? f[0] : null; };
function gpbAplica(fun, xs) {
  if (fun === 'contagem') return xs.length;
  if (!xs.length) return NaN;
  if (fun === 'soma') return xs.reduce((a, b) => a + b, 0);
  if (fun === 'max') return xs.reduce((a, b) => Math.max(a, b), -Infinity);
  if (fun === 'min') return xs.reduce((a, b) => Math.min(a, b), Infinity);
  if (fun === 'mediana') { const s = xs.slice().sort((a, b) => a - b), m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}
// 1.234.567 → "1,23 mi"; 12.345 → "12,3 mil"; abaixo de 10 mil, o número inteiro com separador
function gpbCompacto(x) {
  if (!gexFin(x)) return '–'; const a = Math.abs(x);
  if (a >= 1e9) return gexFmt(x / 1e9, 2) + ' bi';
  if (a >= 1e6) return gexFmt(x / 1e6, 2) + ' mi';
  if (a >= 1e4) return gexFmt(x / 1e3, 1) + ' mil';
  return gexFmt(x, a < 100 && x % 1 ? 2 : 0);
}
function gpbResp(texto, g, svg, extra) {
  return Object.assign({ tipo: 'grafico', analise: g ? g.tipo : 'grafico', texto: texto, sensivel: true, fontes: [], avisos: ['A tabela foi processada neste aparelho; não foi enviada à IA nem à rede.'], pergunta: '', docs: [] }, g && svg ? { svg: svg, grafico: g } : {}, extra || {});
}
const gpbMsg = (t) => gpbResp(t, null, '');
function gpbFinal(ctx, g, svg, usados, extra) {
  if (!svg) return gpbMsg('Não consegui desenhar esse visual com os dados da tabela.');
  if (ctx.min && !g.protegido && g.usaAgrupar) { const pr = agruparProtecao(ctx.ad); if (pr) { g.protegido = pr.protegido; g.notas = (g.notas || []).concat(pr.notas); } }
  const aviso = (g.notas || []).filter(Boolean);
  const texto = 'Visual “' + g.titulo + '” criado localmente. ' + (g.descr || '') + '\n\n' + (ctx.filtroTxt ? 'Filtro: ' + ctx.filtroTxt + '. ' : '') + agruparUsadosTxt(usados, ctx.total, g.protegido) + '.' + (aviso.length ? ' ' + aviso.join(' ') : '') + '\n\n' + GPB_AVISO;
  return gpbResp(texto, g, svg, extra);
}
function gpbCtx(texto, conteudo) {
  const tabela = psiLerTabela(String(conteudo), { leve: true }); if (!tabela) return null;
  const n = gpbNorm(texto), ad = agruparDados(texto, tabela);
  if (ad && ad.erro) return { erro: ad.erro };
  const esp = ad && ad.esp ? ad.esp : null, idx = esp && esp.filtros ? agruparIndices(esp, tabela.n) : null;
  return { tabela: tabela, n: n, texto: texto, ad: ad, esp: esp, idx: idx || Array.from({ length: tabela.n }, (_, i) => i), total: tabela.n, min: agruparMinimo(texto), filtroTxt: esp && esp.filtros && esp.filtros.length ? esp.filtros.map((x) => x.texto).join(' e ') : '' };
}
const gpbMenc = (ctx) => psiMencoes(ctx.n, { colunas: gpbUteis(ctx.tabela) });
const gpbNumsMenc = (ctx) => gpbMenc(ctx).filter((x) => x.c.tipo === 'num' && x.c.nUnicos > 1).map((x) => x.c);
const gpbCatsMenc = (ctx) => { const dt = gpbColData(ctx.tabela); return gpbMenc(ctx).filter((x) => x.c.tipo === 'cat' && x.c !== dt && x.c.nUnicos >= 2).map((x) => x.c); };
const gpbVals = (col, idx) => { const o = []; idx.forEach((i) => { const v = col.valores[i]; if (gexFin(v)) o.push(v); }); return o; };

// ------------------------------------------------------------------ cartão (KPI) e cartões
// especificação de um cartão: { fun, col } (col nulo = contagem de registros)
function gpbValorCartao(ctx, e) {
  const xs = e.col ? gpbVals(e.col, ctx.idx) : null;
  return { v: e.col ? gpbAplica(e.fun, xs) : ctx.idx.length, n: e.col ? xs.length : ctx.idx.length };
}
const gpbRotCartao = (e) => (e.col ? GPB_NOME_FUN[e.fun] + ' de ' + e.col.nome : 'Registros');
// série mensal do cartão (só com coluna de data): [{ k, rot, v }]
function gpbSerieMes(ctx, e, dt) {
  const mp = new Map();
  ctx.idx.forEach((i) => { const k = gpbMes(dt.valores[i]); if (!k) return; if (!mp.has(k)) mp.set(k, []); const v = e.col ? ctx.tabela.colunas[e.col.indice].valores[i] : 1; if (!e.col || gexFin(v)) mp.get(k).push(v); });
  const l = Array.from(mp.keys()).sort().map((k) => ({ k: k, rot: gpbRotMes(k), v: gpbAplica(e.col ? e.fun : 'contagem', mp.get(k)) })).filter((p) => gexFin(p.v));
  return l.length >= 2 ? l.slice(-24) : null;
}
function gpbMetaDe(n) { const m = /\bmeta (?:de |da |do )?(-?\d[\d.,]*)/.exec(n); if (!m) return null; const t = m[1].replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'); const x = Number(t); return gexFin(x) && x > 0 ? x : null; }
function gpbEspecCartao(ctx) {
  const nums = gpbNumsMenc(ctx), fun = gpbFun(ctx.n.replace(/\bmeta\b.*$/, ''));
  if (!nums.length) return { fun: 'contagem', col: null };
  const col = nums[0];
  return { fun: fun && fun !== 'contagem' ? fun : (fun === 'contagem' ? 'contagem' : (GPB_SOMAVEL.test(col.norm || '') ? 'soma' : 'media')), col: col };
}
function gpbCartao(ctx) {
  const e = gpbEspecCartao(ctx), r = gpbValorCartao(ctx, e);
  if (!ctx.idx.length || !gexFin(r.v)) return gpbMsg(ctx.filtroTxt ? 'Nenhum registro atende ao pedido. Filtro: ' + ctx.filtroTxt + '.' : 'Não há valores numéricos suficientes para o cartão.');
  const dt = gpbColData(ctx.tabela), serie = dt ? gpbSerieMes(ctx, e, dt) : null, meta = gpbMetaDe(ctx.n);
  const g = { tipo: 'cartao', titulo: gpbRotCartao(e), sub: ctx.idx.length + ' registros' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : ''), valor: r.v, rotulo: gpbRotCartao(e), serie: serie, meta: meta, fun: e.fun, usaAgrupar: false };
  g.descr = gpbRotCartao(e) + ': ' + gexFmt(r.v, 2) + '.' + (meta ? ' Meta ' + gexFmt(meta, 2) + ' (' + gexFmt(r.v / meta * 100, 0) + '% atingido).' : '') + (serie ? ' Último mês ' + (serie[serie.length - 1].v >= serie[serie.length - 2].v ? 'acima' : 'abaixo') + ' do anterior.' : '');
  const csv = '﻿' + gexCsv([['Indicador', 'Valor']].concat([[g.rotulo, r.v]], meta ? [['Meta', meta]] : []));
  return gpbFinal(ctx, g, gpbSvgCartao(g), ctx.idx.length, { csv: csv, csvNome: 'cartao.csv' });
}
// "cartões de soma de Valor, média de Idade e contagem" ou, sem especificar, cartões automáticos
function gpbEspecCartoes(ctx) {
  const m = /\bcartoes? (?:de |com |para )?(.*)$/.exec(ctx.n), cols = gpbUteis(ctx.tabela), L = [];
  const resto = m ? m[1].replace(/\bonde\b.*$/, '') : '';
  resto.split(/,|;|\se\s/).forEach((seg) => {
    seg = seg.trim(); if (!seg) return;
    const f = gpbFun(seg), mc = psiMencoes(seg, { colunas: cols }).filter((x) => x.c.tipo === 'num')[0];
    if (mc) L.push({ fun: f && f !== 'contagem' ? f : (GPB_SOMAVEL.test(mc.c.norm || '') ? 'soma' : 'media'), col: mc.c });
    else if (f === 'contagem' || /\bregistros\b/.test(seg)) L.push({ fun: 'contagem', col: null });
  });
  if (L.length) return L.slice(0, 5);
  const p = gpbPlanoInterno(ctx.tabela);
  return p.cartoes;
}
function gpbCartoes(ctx) {
  const specs = gpbEspecCartoes(ctx);
  if (!ctx.idx.length) return gpbMsg('Nenhum registro atende ao pedido.' + (ctx.filtroTxt ? ' Filtro: ' + ctx.filtroTxt + '.' : ''));
  const dt = gpbColData(ctx.tabela);
  const itens = specs.map((e) => { const r = gpbValorCartao(ctx, e), s = dt ? gpbSerieMes(ctx, e, dt) : null; return { rot: gpbRotCartao(e), v: r.v, n: r.n, serie: s }; }).filter((x) => gexFin(x.v));
  if (!itens.length) return gpbMsg('Não há valores suficientes para os cartões.');
  const g = { tipo: 'cartoes', titulo: 'Indicadores', sub: ctx.idx.length + ' registros' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : ''), itens: itens, usaAgrupar: false };
  g.descr = itens.map((x) => x.rot + ': ' + gexFmt(x.v, 2)).join('; ') + '.';
  const csv = '﻿' + gexCsv([['Indicador', 'Valor']].concat(itens.map((x) => [x.rot, x.v])));
  const H = 70 + 150 + 36, corpo = gpbCartoesCorpo(itens, 24, 74, 912);
  return gpbFinal(ctx, g, gexMontar(g, H, corpo), ctx.idx.length, { csv: csv, csvNome: 'cartoes.csv' });
}
// fileira de cartões entre x0 e x0+W (também usada no painel)
function gpbCartoesCorpo(itens, x0, y0, W, alt) {
  const k = itens.length, gap = 12, w = (W - gap * (k - 1)) / k, h = alt || 150; let s = '';
  itens.forEach((it, i) => {
    const x = x0 + i * (w + gap);
    s += '<g class="gpb-cartao"><rect x="' + gexN(x) + '" y="' + y0 + '" width="' + gexN(w) + '" height="' + h + '" fill="#fff" stroke="#E1DFDD"/><rect x="' + gexN(x) + '" y="' + y0 + '" width="4" height="' + h + '" fill="' + GEX_PAL[i % GEX_PAL.length] + '"/>' +
      gexTxt(x + 18, y0 + 28, gexCorta(it.rot, Math.max(8, Math.floor(w / 8))), 'small') +
      gexTxt(x + 18, y0 + 78, gpbCompacto(it.v), 'val', null, ' style="font-size:' + (w < 190 ? 34 : 42) + 'px;font-weight:600"') +
      '<title>' + gexXml(it.rot + ': ' + gexFmt(it.v, 2)) + '</title>';
    if (it.serie && it.serie.length > 1) {
      const sx = x + 18, sw = w - 36, sy = y0 + h - 12, sh = 26, vs = it.serie.map((p) => p.v), lo = Math.min.apply(null, vs), hi = Math.max.apply(null, vs), span = hi - lo || 1;
      const pts = it.serie.map((p, j) => gexN(sx + sw * j / (it.serie.length - 1)) + ',' + gexN(sy - (p.v - lo) / span * sh));
      s += '<polyline fill="none" stroke="' + GEX_PAL[i % GEX_PAL.length] + '" stroke-width="2" stroke-linejoin="round" points="' + pts.join(' ') + '"/>';
      const a = it.serie[it.serie.length - 1].v, b = it.serie[it.serie.length - 2].v;
      if (gexFin(a) && gexFin(b) && b !== 0) { const d = (a - b) / Math.abs(b) * 100; s += gexTxt(x + 18, y0 + 100, (d >= 0 ? '▲ ' : '▼ ') + gexFmt(Math.abs(d), 1) + '% vs mês anterior', 'small', null, ' style="fill:' + (d >= 0 ? GPB_BOM : GPB_RUIM) + '"'); }
    } else s += gexTxt(x + 18, y0 + 100, (it.n != null ? gexFmt(it.n, 0) + ' valores' : ''), 'small');
    s += '</g>';
  });
  return s;
}
function gpbSvgCartao(g) {
  const H = 76 + 150 + (g.meta ? 50 : 0) + 34; let s = '';
  s += gexTxt(24, 150, gpbCompacto(g.valor), 'val', null, ' style="font-size:80px;font-weight:600;fill:#252423"');
  s += gexTxt(24, 182, g.fun === 'contagem' ? 'registros' : g.rotulo, 'small');
  if (g.serie) {
    const sx = 520, sw = 400, sy = 196, sh = 66, vs = g.serie.map((p) => p.v), lo = Math.min.apply(null, vs.concat([0])), hi = Math.max.apply(null, vs), span = hi - lo || 1, N = g.serie.length;
    const xy = (p, j) => [sx + sw * j / (N - 1), sy - (p.v - lo) / span * sh];
    const linha = g.serie.map((p, j) => xy(p, j).map(gexN).join(',')).join(' ');
    s += '<polygon fill="' + GPB_AZUL + '" fill-opacity=".14" points="' + sx + ',' + sy + ' ' + linha + ' ' + (sx + sw) + ',' + sy + '"/><polyline fill="none" stroke="' + GPB_AZUL + '" stroke-width="2.6" stroke-linejoin="round" points="' + linha + '"/>';
    g.serie.forEach((p, j) => { const q = xy(p, j); s += '<circle cx="' + gexN(q[0]) + '" cy="' + gexN(q[1]) + '" r="' + (j === N - 1 ? 5 : 3.4) + '" fill="' + GPB_AZUL + '"><title>' + gexXml(p.rot + ': ' + gexFmt(p.v, 2)) + '</title></circle>'; });
    s += gexTxt(sx, sy + 18, g.serie[0].rot, 'small') + gexTxt(sx + sw, sy + 18, g.serie[N - 1].rot, 'small', 'end');
    const a = g.serie[N - 1].v, b = g.serie[N - 2].v;
    if (b) { const d = (a - b) / Math.abs(b) * 100; s += gexTxt(sx + sw, 112, (d >= 0 ? '▲ ' : '▼ ') + gexFmt(Math.abs(d), 1) + '% vs mês anterior', 'label', 'end', ' style="fill:' + (d >= 0 ? GPB_BOM : GPB_RUIM) + ';font-weight:600"'); }
  }
  if (g.meta) {
    const p = g.valor / g.meta, y = 224, w = 912;
    s += '<rect x="24" y="' + y + '" width="' + w + '" height="12" rx="6" fill="#EAEAEA"/><rect x="24" y="' + y + '" width="' + gexN(Math.max(0, Math.min(1, p)) * w) + '" height="12" rx="6" fill="' + (p >= 1 ? GPB_BOM : GPB_AZUL) + '"><title>' + gexXml(gexFmt(p * 100, 0) + '% da meta') + '</title></rect>';
    s += gexTxt(24, y + 32, gexFmt(p * 100, 0) + '% da meta (' + gexFmt(g.meta, 2) + ')', 'small') + (p > 1 ? '' : gexTxt(936, y + 32, 'faltam ' + gpbCompacto(g.meta - g.valor), 'small', 'end'));
  }
  return gexMontar(g, H, s);
}

// ------------------------------------------------------------------ tabela visual e matriz visual
function gpbSemTipo(texto) { return String(texto).replace(/\b(?:tabela visual|visual de tabela|tabela power bi|tabela com (?:barras de dados|barras|formata[cç][aã]o condicional)|matriz visual|visual de matriz|matriz power bi|matriz)\b/gi, ' ').replace(/\s+/g, ' ').trim(); }
function gpbTabelaVis(ctx) {
  const ad = agruparDados(gpbSemTipo(ctx.texto), ctx.tabela);
  if (!ad || ad.semColunas || !ad.r || ad.r.vazio || !ad.r.dados || ad.r.dados.kind !== '1d') return gpbMsg((ad && ad.r && ad.r.vazio ? 'Nenhum registro atende ao pedido.' : 'Diga por qual coluna agrupar a tabela visual') + ' (exemplo: “tabela visual de soma de ' + ((gpbNumsMenc(ctx)[0] || { nome: 'valor' }).nome) + ' por ' + ((gpbCatsMenc(ctx)[0] || { nome: 'bairro' }).nome) + '”).');
  const d = ad.r.dados, cab = ad.r.csvCab, lin = ad.r.csvLinhas, nSer = d.series.length;
  const num = (x) => { const v = Number(String(x).replace(/\./g, '').replace(',', '.')); return String(x) === '' || !Number.isFinite(v) ? NaN : v; };
  const corpo = lin.slice(0, -1).slice(0, 15), tot = lin[lin.length - 1];
  const cols = [cab[0]].concat(d.series.map((s) => s.nome));
  const maxc = d.series.map((_, j) => Math.max.apply(null, corpo.map((r) => num(r[1 + j])).filter(gexFin).concat([0])));
  const W = 912, c0 = Math.min(300, Math.max(150, 24 + Math.max.apply(null, corpo.map((r) => String(r[0]).length).concat([8])) * 8)), cw = (W - c0) / nSer, rh = 32, y0 = 84;
  let s = '<rect x="24" y="' + y0 + '" width="' + W + '" height="' + rh + '" fill="#F3F2F1"/>' + gexTxt(36, y0 + 21, gexCorta(cols[0], 28), 'label', null, ' style="font-weight:600"');
  d.series.forEach((sr, j) => { s += gexTxt(24 + c0 + cw * (j + 1) - 12, y0 + 21, gexCorta(sr.nome, Math.max(10, Math.floor(cw / 7.5))), 'label', 'end', ' style="font-weight:600"'); });
  corpo.forEach((r, i) => {
    const y = y0 + rh * (i + 1);
    s += '<g><rect x="24" y="' + y + '" width="' + W + '" height="' + rh + '" fill="' + (i % 2 ? '#FAF9F8' : '#fff') + '"><title>' + gexXml(r.slice(0, 1 + nSer).join(' · ')) + '</title></rect>' + gexTxt(36, y + 21, gexCorta(r[0], 34), 'label');
    d.series.forEach((_, j) => {
      const v = num(r[1 + j]), x1 = 24 + c0 + cw * j + 8, bw = Math.max(20, cw - 96);
      if (gexFin(v) && maxc[j] > 0 && v > 0) s += '<rect x="' + gexN(x1) + '" y="' + (y + 6) + '" width="' + gexN(Math.max(2, v / maxc[j] * bw)) + '" height="' + (rh - 12) + '" fill="' + GPB_AZUL + '" fill-opacity=".28"/>';
      s += gexTxt(24 + c0 + cw * (j + 1) - 12, y + 21, gexFin(v) ? gexFmt(v, 2) : String(r[1 + j] || '–'), 'val', 'end');
    });
    s += '</g>';
  });
  const yt = y0 + rh * (corpo.length + 1);
  s += '<line x1="24" y1="' + yt + '" x2="' + (24 + W) + '" y2="' + yt + '" stroke="#252423" stroke-width="1.4"/>' + gexTxt(36, yt + 22, 'Total', 'label', null, ' style="font-weight:700"');
  d.series.forEach((_, j) => { const v = num(tot[1 + j]); s += gexTxt(24 + c0 + cw * (j + 1) - 12, yt + 22, gexFin(v) ? gexFmt(v, 2) : '–', 'val', 'end', ' style="font-weight:700"'); });
  const H = yt + rh + 34, notas = lin.length - 1 > 15 ? ['Mostrei as 15 primeiras linhas de ' + (lin.length - 1) + '; o CSV tem todas.'] : [];
  const g = { tipo: 'tabelavis', titulo: 'Tabela: ' + d.series.map((x) => x.nome).join(' e ') + ' por ' + cab[0], sub: (lin.length - 1) + ' linhas' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : ''), cab: cols, usaAgrupar: true, notas: notas, descr: (lin.length - 1) + ' linha(s) e ' + nSer + ' coluna(s) de valor, com barras de dados.' };
  ctx.ad = ad;
  return gpbFinal(ctx, g, gexMontar(g, H, s), ad.r.usados, { csv: ad.csv, csvNome: 'tabela-visual.csv' });
}
function gpbEscalaAzul(t) {   // 0..1 → fundo e cor do texto (branco → azul do Power BI)
  t = Math.max(0, Math.min(1, t)); const a = [234, 244, 255], b = [17, 141, 255], c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return { fundo: 'rgb(' + c.join(',') + ')', texto: t > 0.55 ? '#fff' : '#252423' };
}
function gpbMatriz(ctx) {
  const ad = agruparDados(gpbSemTipo(ctx.texto), ctx.tabela);
  if (!ad || ad.semColunas || !ad.r || ad.r.vazio || !ad.r.dados || ad.r.dados.kind !== '2d') return gpbMsg((ad && ad.r && ad.r.vazio ? 'Nenhum registro atende ao pedido.' : 'Diga duas colunas para a matriz visual') + ' (exemplo: “matriz visual de soma de ' + ((gpbNumsMenc(ctx)[0] || { nome: 'valor' }).nome) + ' por ' + ((gpbCatsMenc(ctx)[0] || { nome: 'regiao' }).nome) + ' e ' + ((gpbCatsMenc(ctx)[1] || { nome: 'produto' }).nome) + '”).');
  const cab = ad.r.csvCab, lin = ad.r.csvLinhas, num = (x) => { const v = Number(String(x).replace(/\./g, '').replace(',', '.')); return String(x) === '' || !Number.isFinite(v) ? NaN : v; };
  const colsAll = cab.slice(1, -1), nc = Math.min(10, colsAll.length), corpo = lin.slice(0, -1).slice(0, 18), tot = lin[lin.length - 1];
  const vs = []; corpo.forEach((r) => { for (let j = 0; j < nc; j++) { const v = num(r[1 + j]); if (gexFin(v)) vs.push(v); } });
  const lo = Math.min.apply(null, vs.concat([0])), hi = Math.max.apply(null, vs.concat([1])), span = hi - lo || 1;
  const W = 912, c0 = Math.min(240, Math.max(130, 24 + Math.max.apply(null, corpo.map((r) => String(r[0]).length).concat([8])) * 8)), cw = (W - c0) / (nc + 1), rh = 32, y0 = 84;
  let s = '<rect x="24" y="' + y0 + '" width="' + W + '" height="' + rh + '" fill="#F3F2F1"/>' + gexTxt(36, y0 + 21, gexCorta(cab[0].replace(/ \\ .*/, ''), 26), 'label', null, ' style="font-weight:600"');
  for (let j = 0; j < nc; j++) s += gexTxt(24 + c0 + cw * (j + 0.5), y0 + 21, gexCorta(colsAll[j], Math.max(6, Math.floor(cw / 7.2))), 'label', 'middle', ' style="font-weight:600"');
  s += gexTxt(24 + c0 + cw * (nc + 0.5), y0 + 21, 'Total', 'label', 'middle', ' style="font-weight:700"');
  corpo.forEach((r, i) => {
    const y = y0 + rh * (i + 1); s += gexTxt(36, y + 21, gexCorta(r[0], 30), 'label');
    for (let j = 0; j < nc; j++) {
      const v = num(r[1 + j]), x = 24 + c0 + cw * j, e = gexFin(v) ? gpbEscalaAzul((v - lo) / span) : { fundo: '#FAF9F8', texto: '#A19F9D' };
      s += '<rect x="' + gexN(x + 1) + '" y="' + (y + 1) + '" width="' + gexN(cw - 2) + '" height="' + (rh - 2) + '" fill="' + e.fundo + '"><title>' + gexXml(r[0] + ' × ' + colsAll[j] + ': ' + (gexFin(v) ? gexFmt(v, 2) : String(r[1 + j] || '–'))) + '</title></rect>' + gexTxt(x + cw / 2, y + 21, gexFin(v) ? gexFmt(v, 2) : String(r[1 + j] || '–'), 'val', 'middle', ' style="fill:' + e.texto + '"');
    }
    const tv = num(r[r.length - 1]); s += gexTxt(24 + c0 + cw * (nc + 0.5), y + 21, gexFin(tv) ? gexFmt(tv, 2) : '–', 'val', 'middle', ' style="font-weight:700"');
  });
  const yt = y0 + rh * (corpo.length + 1);
  s += '<line x1="24" y1="' + yt + '" x2="' + (24 + W) + '" y2="' + yt + '" stroke="#252423" stroke-width="1.4"/>' + gexTxt(36, yt + 22, 'Total', 'label', null, ' style="font-weight:700"');
  for (let j = 0; j < nc; j++) { const v = num(tot[1 + j]); s += gexTxt(24 + c0 + cw * (j + 0.5), yt + 22, gexFin(v) ? gexFmt(v, 2) : '–', 'val', 'middle', ' style="font-weight:700"'); }
  const tg = num(tot[tot.length - 1]); s += gexTxt(24 + c0 + cw * (nc + 0.5), yt + 22, gexFin(tg) ? gexFmt(tg, 2) : '–', 'val', 'middle', ' style="font-weight:700"');
  const notas = []; if (colsAll.length > nc) notas.push('Mostrei ' + nc + ' das ' + colsAll.length + ' colunas; o CSV tem todas.'); if (lin.length - 1 > 18) notas.push('Mostrei 18 das ' + (lin.length - 1) + ' linhas; o CSV tem todas.');
  const g = { tipo: 'matriz', titulo: 'Matriz: ' + String(cab[0]).replace(' \\ ', ' × '), sub: (lin.length - 1) + ' linhas × ' + colsAll.length + ' colunas' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : ''), usaAgrupar: true, notas: notas, descr: 'Matriz com escala de cor (mais escuro = maior) e totais.' };
  ctx.ad = ad;
  return gpbFinal(ctx, g, gexMontar(g, yt + rh + 34, s), ad.r.usados, { csv: ad.csv, csvNome: 'matriz-visual.csv' });
}

// ------------------------------------------------------------------ gráfico de fita
function gpbFita(ctx) {
  const dt = gpbColData(ctx.tabela);
  let txt = String(ctx.texto).replace(/\b(?:gr[aá]fico de fita|fita|ribbon)\b/gi, ' ');
  if (dt && !/\bpor (?:m[eê]s|trimestre|semestre|ano|semana|dia)\b/i.test(txt) && !/\b(?:m[eê]s|trimestre|ano|semana)\b/i.test(txt)) txt = txt + ' por mês de ' + dt.nome;
  const ad = agruparDados(txt.replace(/\s+/g, ' ').trim(), ctx.tabela);
  const d = ad && ad.r && !ad.r.vazio && ad.r.dados && ad.r.dados.kind === '2d' ? ad.r.dados : null;
  if (!d) return gpbMsg('Para a fita preciso de um período e de uma categoria (exemplo: “gráfico de fita de contagem por mês e ' + ((gpbCatsMenc(ctx)[0] || { nome: 'produto' }).nome) + '”).' + (dt ? '' : ' A tabela não tem coluna de data; também vale “por ano e categoria” com uma coluna de ano.'));
  const tot = d.colunas.map((_, j) => d.grade.reduce((a, r) => a + (gexFin(r[j]) ? r[j] : 0), 0));
  const ordem = tot.map((v, j) => j).sort((a, b) => tot[b] - tot[a]).slice(0, 8), nomes = ordem.map((j) => String(d.colunas[j]));
  const X = d.linhas.slice(0, 36), N = X.length;
  if (N < 2) return gpbMsg('A fita precisa de pelo menos dois períodos com dados.');
  const val = (i, k) => { const v = d.grade[i][ordem[k]]; return gexFin(v) && v > 0 ? v : 0; };
  const topo = Math.max.apply(null, X.map((_, i) => nomes.reduce((a, _n, k) => a + val(i, k), 0)).concat([1]));
  const lg = gexLegenda(nomes, 78), eix = gexEixos({ cats: X.map(String), ylo: 0, yhi: topo, top: gexTopo(lg), H: 560, yNome: d.valNome ? (d.fun === 'contagem' ? 'Registros' : d.valNome) : 'Registros' });
  // por período: ordena as séries da menor (embaixo) para a maior (em cima) e guarda o trecho [a, b] de cada uma
  const pos = X.map((_, i) => { const o = nomes.map((_n, k) => k).sort((p, q) => val(i, p) - val(i, q) || q - p); let acc = 0; const r = {}; o.forEach((k) => { r[k] = [acc, acc + val(i, k)]; acc += val(i, k); }); return r; });
  const bw = Math.min(34, eix.band * 0.34); let rib = '', bar = '';
  for (let k = 0; k < nomes.length; k++) {
    const cor = GEX_PAL[k % GEX_PAL.length];
    for (let i = 0; i < N - 1; i++) {
      const a = pos[i][k], b = pos[i + 1][k]; if (a[1] - a[0] <= 0 && b[1] - b[0] <= 0) continue;
      const xr = eix.x(i) + bw / 2, xl = eix.x(i + 1) - bw / 2, xm = (xr + xl) / 2;
      rib += '<path d="M ' + gexN(xr) + ' ' + gexN(eix.y(a[1])) + ' C ' + gexN(xm) + ' ' + gexN(eix.y(a[1])) + ' ' + gexN(xm) + ' ' + gexN(eix.y(b[1])) + ' ' + gexN(xl) + ' ' + gexN(eix.y(b[1])) + ' L ' + gexN(xl) + ' ' + gexN(eix.y(b[0])) + ' C ' + gexN(xm) + ' ' + gexN(eix.y(b[0])) + ' ' + gexN(xm) + ' ' + gexN(eix.y(a[0])) + ' ' + gexN(xr) + ' ' + gexN(eix.y(a[0])) + ' Z" fill="' + cor + '" fill-opacity=".32"/>';
    }
    for (let i = 0; i < N; i++) {
      const a = pos[i][k], v = val(i, k); if (v <= 0) continue;
      bar += '<rect x="' + gexN(eix.x(i) - bw / 2) + '" y="' + gexN(eix.y(a[1])) + '" width="' + gexN(bw) + '" height="' + gexN(Math.max(0.5, eix.y(a[0]) - eix.y(a[1]))) + '" fill="' + cor + '" stroke="#fff" stroke-width="1"><title>' + gexXml(X[i] + ' · ' + nomes[k] + ': ' + gexFmt(v, 2) + ' (posição ' + (nomes.map((_n, q) => q).sort((p, q) => val(i, q) - val(i, p) || p - q).indexOf(k) + 1) + 'º)') + '</title></rect>';
    }
  }
  const notas = []; if (d.colunas.length > 8) notas.push('Mostrei as 8 maiores categorias de ' + d.colunas.length + '.'); if (d.linhas.length > 36) notas.push('Mostrei os primeiros 36 períodos.');
  const g = { tipo: 'fita', titulo: 'Fita: ' + (d.fun === 'contagem' ? 'registros' : GPB_NOME_FUN[d.fun] ? GPB_NOME_FUN[d.fun].toLowerCase() + ' de ' + d.valNome : 'valor') + ' por período e categoria', sub: N + ' períodos · ' + nomes.length + ' categorias' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : ''), cats: X.map(String), usaAgrupar: true, notas: notas, descr: 'Cada fita liga a mesma categoria entre períodos; a mais alta em cada período é a maior.' };
  ctx.ad = ad;
  const csv = '﻿' + gexCsv([['Período'].concat(nomes)].concat(X.map((x, i) => [x].concat(nomes.map((_n, k) => val(i, k))))));
  return gpbFinal(ctx, g, gexMontar(g, eix.H, lg.s + eix.s + rib + bar), ad.r.usados, { csv: csv, csvNome: 'fita.csv' });
}

// ------------------------------------------------------------------ árvore de decomposição
function gpbDecomp(ctx) {
  const nums = gpbNumsMenc(ctx), col = nums[0] || null, dims = gpbCatsMenc(ctx).filter((c) => c.nUnicos <= 60).slice(0, 4);
  if (!dims.length) return gpbMsg('Diga as colunas para decompor (exemplo: “árvore de decomposição de soma de ' + ((gpbNumsMenc(ctx)[0] || { nome: 'valor' }).nome) + ' por ' + ((gpbUteis(ctx.tabela).filter((c) => c.tipo === 'cat' && c.nUnicos >= 2)[0] || { nome: 'regiao' }).nome) + ', ' + ((gpbUteis(ctx.tabela).filter((c) => c.tipo === 'cat' && c.nUnicos >= 2)[1] || { nome: 'produto' }).nome) + '”).');
  const fun = col ? (gpbFun(ctx.n) && gpbFun(ctx.n) !== 'contagem' ? gpbFun(ctx.n) : (GPB_SOMAVEL.test(col.norm || '') ? 'soma' : 'media')) : 'contagem';
  const valorDe = (idx) => (col ? gpbAplica(fun, gpbVals(col, idx)) : idx.length);
  const raiz = { rot: (col ? GPB_NOME_FUN[fun] + ' de ' + col.nome : 'Registros'), v: valorDe(ctx.idx), idx: ctx.idx };
  if (!ctx.idx.length || !gexFin(raiz.v)) return gpbMsg('Nenhum registro atende ao pedido.');
  const niveis = []; let atual = raiz.idx; const caminho = [];
  dims.forEach((dm) => {
    const mp = new Map(); atual.forEach((i) => { const k = dm.valores[i]; if (k == null) return; const kk = String(k).trim() || '(vazio)'; if (!mp.has(kk)) mp.set(kk, []); mp.get(kk).push(i); });
    let L = Array.from(mp.entries()).map((e) => ({ rot: e[0], v: valorDe(e[1]), idx: e[1] })).filter((x) => gexFin(x.v));
    if (fun === 'media' || fun === 'mediana') L.sort((a, b) => b.v - a.v); else L.sort((a, b) => b.v - a.v);
    if (!L.length) return; const mostra = L.slice(0, 7), resto = L.length - mostra.length;
    niveis.push({ dim: dm.nome, itens: mostra, resto: resto, sel: 0 }); atual = mostra[0].idx; caminho.push(mostra[0].rot);
  });
  if (!niveis.length) return gpbMsg('Não achei dados para decompor.');
  const L = niveis.length + 1, gap = 46, colW = (912 - gap * (L - 1)) / L, rh = 44, y0 = 96;
  const xc = (k) => 24 + k * (colW + gap); let s = '', conectar = [];
  // raiz
  const alt = Math.max.apply(null, niveis.map((n) => n.itens.length)) * rh + 40;
  s += gexTxt(xc(0), y0 - 10, 'Total', 'small', null, ' style="font-weight:600"') + gpbCaixaNo(xc(0), y0, colW, 36, raiz.rot, raiz.v, 1, GPB_AZUL, true, 'Total · ' + raiz.rot + ': ' + gexFmt(raiz.v, 2));
  let ancora = [xc(0) + colW, y0 + 18];
  niveis.forEach((nv, k) => {
    const x = xc(k + 1), mx = Math.max.apply(null, nv.itens.map((i) => Math.abs(i.v)).concat([1e-9]));
    s += gexTxt(x, y0 - 10, gexCorta(nv.dim, 26), 'small', null, ' style="font-weight:600"');
    nv.itens.forEach((it, i) => {
      const y = y0 + i * rh, sel = i === nv.sel, pai = k === 0 ? raiz.v : niveis[k - 1].itens[niveis[k - 1].sel].v;
      s += gpbCaixaNo(x, y, colW, rh - 8, it.rot, it.v, Math.abs(it.v) / mx, sel ? GPB_AZUL : '#A6C8EA', sel, it.rot + ': ' + gexFmt(it.v, 2) + (fun === 'soma' || fun === 'contagem' ? ' (' + gexFmt(it.v / (pai || 1) * 100, 1) + '% do nível anterior)' : ''));
      if (sel) conectar.push({ de: ancora, para: [x, y + (rh - 8) / 2] });
    });
    if (nv.resto > 0) s += gexTxt(x + 6, y0 + nv.itens.length * rh + 12, '+ ' + nv.resto + ' outros', 'small');
    const y = y0 + nv.sel * rh + (rh - 8) / 2; ancora = [x + colW, y];
  });
  const ligas = conectar.map((c) => '<path d="M ' + gexN(c.de[0]) + ' ' + gexN(c.de[1]) + ' C ' + gexN(c.de[0] + gap / 2) + ' ' + gexN(c.de[1]) + ' ' + gexN(c.para[0] - gap / 2) + ' ' + gexN(c.para[1]) + ' ' + gexN(c.para[0]) + ' ' + gexN(c.para[1]) + '" fill="none" stroke="#8A8886" stroke-width="1.5"/>').join('');
  const H = y0 + alt + 40;
  const g = { tipo: 'decomposicao', titulo: 'Decomposição de ' + raiz.rot.toLowerCase() + ' por ' + dims.slice(0, niveis.length).map((d) => d.nome).join(' › '), sub: ctx.idx.length + ' registros' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : '') + ' · caminho do maior: ' + caminho.join(' › '), usaAgrupar: false, descr: 'Cada coluna mostra as 7 maiores partes do item destacado na anterior (o maior de cada nível).' };
  const linhasCsv = [['Nível', 'Categoria', 'Valor', 'Destacado']]; niveis.forEach((nv) => nv.itens.forEach((it, i) => linhasCsv.push([nv.dim, it.rot, it.v, i === nv.sel ? 'sim' : 'não'])));
  return gpbFinal(ctx, g, gexMontar(g, H, ligas + s), ctx.idx.length, { csv: '﻿' + gexCsv(linhasCsv), csvNome: 'decomposicao.csv' });
}
function gpbCaixaNo(x, y, w, h, rot, v, prop, cor, forte, tip) {
  const bw = Math.max(3, (w - 2) * Math.max(0, Math.min(1, prop)));
  return '<g class="gpb-no"><rect x="' + gexN(x) + '" y="' + gexN(y) + '" width="' + gexN(w) + '" height="' + h + '" fill="#fff" stroke="' + (forte ? cor : '#E1DFDD') + '" stroke-width="' + (forte ? 1.6 : 1) + '"><title>' + gexXml(tip) + '</title></rect><rect x="' + gexN(x + 1) + '" y="' + gexN(y + h - 7) + '" width="' + gexN(bw) + '" height="6" fill="' + cor + '"/>' +
    gexTxt(x + 8, y + 17, gexCorta(rot, Math.max(6, Math.floor(w / 7.4) - 8)), 'label', null, forte ? ' style="font-weight:600"' : '') + gexTxt(x + w - 8, y + 17, gpbCompacto(v), 'val', 'end', ' style="font-weight:600"') + '</g>';
}

// ------------------------------------------------------------------ painel (relatório com cartões + gráficos)
const GPB_PESO = (c) => Math.abs(c.nUnicos - 4.5);
function gpbPlanoInterno(tabela) {
  const u = gpbUteis(tabela).filter((c) => !gpbEhNome(c)), dt = gpbColData(tabela), n = tabela.n;
  const nums = u.filter((c) => c.tipo === 'num' && c.nUnicos > 1 && c.norm !== 'ano');
  const cats = u.filter((c) => c.tipo === 'cat' && c !== dt && c.nUnicos >= 2 && c.nUnicos <= 12 && (n < 8 || c.nUnicos <= n * 0.7)).sort((a, b) => GPB_PESO(a) - GPB_PESO(b));
  const somavel = nums.find((c) => GPB_SOMAVEL.test(c.norm || '')) || null;
  const cartoes = [{ fun: 'contagem', col: null }];
  if (somavel) cartoes.push({ fun: 'soma', col: somavel }); nums.filter((c) => c !== somavel).slice(0, somavel ? 2 : 3).forEach((c) => cartoes.push({ fun: 'media', col: c }));
  return { u: u, dt: dt, nums: nums, cats: cats, somavel: somavel, cartoes: cartoes.slice(0, 4) };
}
function gpbGranul(dt) {
  const ms = dt.valores.filter((v) => v != null).map(gpbMes).filter(Boolean).map((k) => +k.slice(0, 4) * 12 + +k.slice(5, 7));
  if (!ms.length) return 'mês'; const span = Math.max.apply(null, ms) - Math.min.apply(null, ms) + 1; return span <= 18 ? 'mês' : span <= 60 ? 'trimestre' : 'ano';
}
export function graficoPbiPlano(conteudo) {
  const tabela = psiLerTabela(String(conteudo || ''), { leve: true }); if (!tabela) return null;
  const p = gpbPlanoInterno(tabela), V = [], c0 = p.cats[0], c1 = p.cats[1], c2 = p.cats[2], n0 = p.nums[0], n1 = p.nums[1], m = p.somavel || null;
  const add = (rot, pedido) => V.push({ rot: rot, pedido: pedido });
  if (c0) add(m ? 'Soma de ' + m.nome + ' por ' + c0.nome : 'Registros por ' + c0.nome, m ? 'gráfico de barras de soma de ' + m.nome + ' por ' + c0.nome : 'gráfico de barras de contagem de ' + c0.nome);
  if (p.dt) { const g = gpbGranul(p.dt); add(m ? 'Soma de ' + m.nome + ' por ' + g : 'Registros por ' + g, m ? 'gráfico de linhas de soma de ' + m.nome + ' por ' + g + ' de ' + p.dt.nome : 'gráfico de linhas de contagem de ' + p.dt.nome + ' por ' + g); }
  if (c1 || c0) add('Participação: ' + (c1 || c0).nome, 'rosca de ' + (c1 || c0).nome);
  if (c0 && c1) add('Colunas empilhadas', 'colunas empilhadas de ' + c0.nome + ' por ' + c1.nome);
  else if (n0) add('Distribuição de ' + n0.nome, 'histograma de ' + n0.nome);
  if (c0 && c1) add('Mapa de calor', 'mapa de calor de ' + c0.nome + ' por ' + c1.nome);
  else if (c0) add('Pareto de ' + c0.nome, 'pareto de ' + c0.nome);
  if (n0 && n1) add('Dispersão: ' + n0.nome + ' × ' + n1.nome, 'dispersão de ' + n0.nome + ' e ' + n1.nome + ' com tendência');
  else if (c2) add('Treemap: ' + c2.nome, 'treemap de contagem por ' + c2.nome);
  const frase = p.cartoes.map((e) => (e.col ? (GPB_NOME_FUN[e.fun].toLowerCase() + ' de ' + e.col.nome) : 'contagem')).join(', ');
  return { titulo: 'Painel', cartoes: 'cartões de ' + frase, visuais: V.slice(0, 6), segmentos: p.cats.slice(0, 4).map((c) => ({ coluna: c.nome, valores: Array.from(new Set(c.valores.filter((v) => v != null).map((v) => String(v).trim()))).slice(0, 12) })) };
}
// move um <svg> para dentro do painel: sem ids repetidos (clipPath "recorte" etc. se confundiriam entre os gráficos)
function gpbEmbutir(svg, k, x, y, w, h) {
  const vb = /viewBox="([^"]+)"/.exec(svg); if (!vb) return '';
  const ids = []; svg.replace(/\bid="([^"]+)"/g, (_m, id) => { ids.push(id); return _m; });
  let s = svg;
  ids.forEach((id) => { const novo = 'p' + k + '-' + id, esc = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); s = s.replace(new RegExp('\\bid="' + esc + '"', 'g'), 'id="' + novo + '"').replace(new RegExp('url\\(#' + esc + '\\)', 'g'), 'url(#' + novo + ')').replace(new RegExp('href="#' + esc + '"', 'g'), 'href="#' + novo + '"'); });
  s = s.replace(/aria-labelledby="([^"]+)"/, (_m, v) => 'aria-labelledby="' + v.split(' ').map((i) => 'p' + k + '-' + i).join(' ') + '"');
  return s.replace(/^<svg\b[^>]*>/, '<svg x="' + gexN(x) + '" y="' + gexN(y) + '" width="' + gexN(w) + '" height="' + gexN(h) + '" viewBox="' + vb[1] + '" role="group">').replace(/\sdata-tema="pbi"/, '');
}
function gpbPainel(ctx, desenhar) {
  if (typeof desenhar !== 'function') return null;
  const plano = graficoPbiPlano(ctx.conteudo);
  if (!plano || !plano.visuais.length) return gpbMsg('Não achei colunas boas para montar o painel (preciso de categorias com poucos valores, números ou uma coluna de data).');
  const filtro = ctx.filtroTxt ? ' onde ' + ctx.filtroTxt.replace(/\s+/g, ' ') : '';
  const W = 1440, M = 24, colW = (W - 2 * M - 16) / 2, esc = colW / 960; let y = 84, corpo = '';
  const itens = gpbPlanoInterno(ctx.tabela).cartoes.map((e) => ({ e: e, r: gpbValorCartao(ctx, e) }));
  const dt = gpbColData(ctx.tabela), cards = itens.map((x) => ({ rot: gpbRotCartao(x.e), v: x.r.v, n: x.r.n, serie: dt ? gpbSerieMes(ctx, x.e, dt) : null })).filter((x) => gexFin(x.v));
  if (cards.length) { corpo += gpbCartoesCorpo(cards, M, y, W - 2 * M, 150); y += 150 + 16; }
  const ok = []; plano.visuais.forEach((v) => { let r = null; try { r = desenhar(v.pedido + filtro, ctx.conteudo); } catch (e) { r = null; } if (r && r.svg) ok.push({ v: v, r: r }); });
  if (!ok.length) return gpbMsg('Não consegui desenhar nenhum gráfico do painel com esta tabela' + (ctx.filtroTxt ? ' e este filtro (' + ctx.filtroTxt + ')' : '') + '.');
  for (let i = 0; i < ok.length; i += 2) {
    const par = ok.slice(i, i + 2), hs = par.map((p) => { const m = /viewBox="0 0 960 ([\d.]+)"/.exec(p.r.svg); return (m ? Number(m[1]) : 560) * esc; }), h = Math.max.apply(null, hs);
    par.forEach((p, j) => { corpo += gpbEmbutir(p.r.svg, i + j, M + j * (colW + 16), y, colW, hs[j]); });
    y += h + 16;
  }
  const H = Math.round(y + 24);
  const g = { tipo: 'painel', titulo: 'Painel do relatório', sub: ctx.idx.length + ' de ' + ctx.total + ' registros' + (ctx.filtroTxt ? ' · ' + ctx.filtroTxt : ''), usaAgrupar: false, visuais: ok.map((p) => p.v.rot), descr: ok.length + ' visuais e ' + cards.length + ' cartões montados automaticamente a partir das colunas.' };
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-labelledby="titulo desc"><title id="titulo">' + gexXml(g.titulo) + '</title><desc id="desc">' + gexXml(g.descr) + '</desc><rect width="100%" height="100%" fill="#F3F2F1"/>' +
    '<style>text{font-family:Arial,sans-serif;fill:#263238}.title{font-size:24px;font-weight:700}.small{font-size:12px;fill:#455a64}.val{font-size:11px;fill:#263238}.label{font-size:14px}</style>' +
    gexTxt(M, 38, g.titulo, 'title', 'start') + gexTxt(M, 62, gexCorta(g.sub, 160), 'small', 'start') + corpo + '</svg>';
  return gpbFinal(ctx, g, svg, ctx.idx.length, {});
}

// ------------------------------------------------------------------ resposta principal
export function graficoPbiResponder(texto, conteudoTabela, desenhar) {
  const n = gpbNorm(texto), tipo = gpbTipo(n);
  if (!tipo || !conteudoTabela || !String(conteudoTabela).trim()) return null;
  const ctx = gpbCtx(texto, conteudoTabela);
  if (!ctx) return null;
  if (ctx.erro) return gpbMsg(ctx.erro);
  ctx.conteudo = String(conteudoTabela);
  const f = { cartao: gpbCartao, cartoes: gpbCartoes, tabelavis: gpbTabelaVis, matriz: gpbMatriz, fita: gpbFita, decomp: gpbDecomp, painel: (c) => gpbPainel(c, desenhar) }[tipo];
  try { return f(ctx); } catch (e) { return gpbMsg('Não consegui montar esse visual com os dados da tabela.'); }
}

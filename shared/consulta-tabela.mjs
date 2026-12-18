// Consulta de dados em tabela anexada (CSV, TSV, XLSX, ODS), feita inteiramente no aparelho:
// não usa IA, rede nem armazenamento. Diferente dos gráficos, mantém TODAS as colunas (inclusive nome, CPF, NIS),
// porque só assim dá para achar uma pessoa pela tabela; por isso a resposta é sempre marcada como sensível
// (não entra no histórico) e nunca sai do aparelho.
import { psiDividirLinha, psiNumero, psiNorm } from './psicometria.mjs';

const CT_MAX = 15;
const ctNorm = (s) => psiNorm(String(s == null ? '' : s)).replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
const ctFmt = (n) => Number(n).toLocaleString('pt-BR', Number.isInteger(Number(n)) ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const CT_AVISO = 'Resposta feita neste aparelho, direto da tabela anexada: não foi enviada à IA nem à rede, não foi guardada no histórico e não gastou cota.';

function ctResp(texto, extra) {
  return Object.assign({ tipo: 'consulta', texto, sensivel: true, fontes: [], avisos: [CT_AVISO], pergunta: '', docs: [] }, extra || {});
}

// ------------------------------------------------------------------ leitura da tabela (todas as colunas)
let ctMemoTexto = null, ctMemoRes = null;
export function consultaLerTabela(conteudo) {
  const t = String(conteudo || '');
  if (t.length > 50000 && ctMemoRes && ctMemoTexto === t) return ctMemoRes.v;
  const v = consultaLerTabelaBruta(t);
  if (t.length > 50000) { ctMemoTexto = t; ctMemoRes = { v: v }; }
  return v;
}
function consultaLerTabelaBruta(conteudo) {
  let texto = String(conteudo || '').replace(/^﻿/, '');
  // vários arquivos chegam juntos como "=== nome ===": consulta só o primeiro bloco
  if (/^=== .* ===\s*$/m.test(texto)) {
    const partes = texto.split(/^=== .* ===\s*$/m).map((p) => p.trim()).filter(Boolean);
    texto = partes[0] || '';
  }
  const todas = texto.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (todas.length < 2) return null;
  // Planilhas costumam ter título, descrição ou linhas em branco acima do cabeçalho: procura, nas primeiras linhas,
  // onde começa o bloco com número de colunas constante (esse é o cabeçalho).
  let linhas = todas, d = null;
  for (let ini = 0; ini < Math.min(todas.length - 1, 15) && !d; ini++) {
    const amostra = todas.slice(ini, ini + 12);
    let melhor = 0;
    ['\t', ';', ',', '|'].forEach((c) => {
      const cs = amostra.map((l) => psiDividirLinha(l, c).length);
      const moda = cs[0]; if (moda < 2) return;
      const ok = cs.filter((x) => x === moda).length;
      if (ok >= Math.ceil(amostra.length * 0.8) && moda > melhor) { melhor = moda; d = c; }
    });
    if (d) linhas = todas.slice(ini);
  }
  if (!d) return null;
  const cels = linhas.map((l) => psiDividirLinha(l, d));
  const k = cels[0].length;
  const nomes = cels[0].map((c, i) => c || ('coluna ' + (i + 1)));
  const corpo = cels.slice(1).filter((r) => r.length === k);
  if (corpo.length < 1) return null;
  const AUS = /^(|na|n\/a|nan|null|-|--|\.|ns|nr)$/i;
  const colunas = nomes.map((nome, j) => {
    const brutos = corpo.map((r) => r[j]);
    const cheios = brutos.filter((c) => !AUS.test(c));
    const virgula = cheios.some((c) => /^[-+]?\d{1,3}(\.\d{3})*,\d+$|^[-+]?\d+,\d+$/.test(c.replace(/^R\$\s*/i, '')));
    const limpa = (c) => String(c).replace(/^R\$\s*/i, '').replace(/\s/g, '');
    const nums = cheios.map((c) => psiNumero(limpa(c), virgula));
    const numerica = cheios.length > 0 && nums.every((x) => Number.isFinite(x));
    // zeros à esquerda (CPF, NIS, telefone) indicam texto, não número
    const identificador = cheios.some((c) => /^0\d+$/.test(c)) || cheios.some((c) => /^\d{9,}$/.test(c));
    return {
      // "Salário (R$)" também responde por "salário": a unidade entre parênteses não entra no nome usado na busca
      nome, norm: ctNorm(String(nome).replace(/\([^)]*\)/g, ' ')) || ctNorm(nome), indice: j,
      tipo: numerica && !identificador ? 'num' : 'cat',
      numeros: numerica && !identificador ? brutos.map((c) => AUS.test(c) ? NaN : psiNumero(limpa(c), virgula)) : null
    };
  });
  return { colunas, linhas: corpo, n: corpo.length };
}

// ------------------------------------------------------------------ reconhecimento de colunas e valores
function ctVariantes(n) {
  const v = new Set([n]);
  if (n.endsWith('s')) v.add(n.slice(0, -1));
  else { v.add(n + 's'); v.add(n + 'es'); }
  if (n.endsWith('ao')) v.add(n.slice(0, -2) + 'oes');
  return Array.from(v);
}
function ctAchar(qn, termo) {
  if (!termo) return -1;
  let desde = 0;
  while (true) {
    const i = qn.indexOf(termo, desde);
    if (i < 0) return -1;
    const antes = i === 0 ? ' ' : qn[i - 1], depois = i + termo.length >= qn.length ? ' ' : qn[i + termo.length];
    if (!/[a-z0-9]/.test(antes) && !/[a-z0-9]/.test(depois)) return i;
    desde = i + 1;
  }
}
function ctColunas(qn, tabela) {
  const ach = [];
  tabela.colunas.forEach((c) => {
    if (!c.norm) return;
    let pos = -1;
    for (const v of ctVariantes(c.norm)) { const i = ctAchar(qn, v); if (i >= 0 && (pos < 0 || i < pos)) pos = i; }
    if (pos >= 0) ach.push({ c, pos });
  });
  // "nome completo" vence "nome" quando ambos casam
  return ach.filter((a) => !ach.some((b) => b !== a && b.c.norm.length > a.c.norm.length && b.c.norm.includes(a.c.norm))).sort((a, b) => a.pos - b.pos).map((a) => a.c);
}
function ctValores(qn, tabela, ignorar) {
  const cand = [];
  tabela.colunas.forEach((c) => {
    if (ignorar.has(c)) return;
    const vistos = new Map(), originais = new Map();
    tabela.linhas.forEach((r, i) => {
      const v = ctNorm(r[c.indice]);
      if (v.length < 2 || v.length > 80 || v === c.norm) return;
      if (c.tipo === 'num' && v.length < 3) return;
      if (!vistos.has(v)) { vistos.set(v, []); originais.set(v, r[c.indice]); }
      vistos.get(v).push(i);
    });
    vistos.forEach((idx, v) => {
      const pos = ctAchar(qn, v);
      if (pos >= 0) cand.push({ c, v, orig: originais.get(v), pos, fim: pos + v.length, linhas: idx });
    });
  });
  // o valor mais longo vence os que estão contidos nele ("maria" dentro de "maria souza")
  cand.sort((a, b) => b.v.length - a.v.length);
  const aceitos = [];
  cand.forEach((x) => {
    if (aceitos.some((a) => x.pos < a.fim && x.fim > a.pos && !(a.pos === x.pos && a.fim === x.fim && a.c !== x.c))) return;
    aceitos.push(x);
  });
  return aceitos.sort((a, b) => a.pos - b.pos);
}
// CPF, NIS e outros números de 9+ dígitos citados no pedido casam com a célula MESMO com máscara diferente
// ("123.456.789-09" no pedido acha "12345678909" na tabela e vice-versa). Só vale célula que é número puro com separadores.
function ctSoDigitos(s) { return String(s == null ? '' : s).replace(/\D/g, ''); }
function ctIdentificadores(texto, tabela) {
  const citados = (String(texto).match(/\d[\d.\-\s]{7,}\d/g) || []).map(ctSoDigitos).filter((d) => d.length >= 9 && d.length <= 14);
  if (!citados.length) return [];
  const achados = [];
  tabela.colunas.forEach((c) => {
    const porNumero = new Map();
    tabela.linhas.forEach((r, i) => {
      const cel = String(r[c.indice] == null ? '' : r[c.indice]).trim();
      if (!/^\d[\d.\-\/\s]*\d$/.test(cel)) return;
      const d = ctSoDigitos(cel);
      if (d.length < 9 || d.length > 14) return;
      if (!porNumero.has(d)) porNumero.set(d, []);
      porNumero.get(d).push(i);
    });
    citados.forEach((d, k) => {
      if (!porNumero.has(d) || achados.some((a) => a.c === c && a.v === d)) return;
      // posições negativas e únicas: não colidem com as posições dos valores achados no texto normalizado
      achados.push({ c, v: d, orig: String(tabela.linhas[porNumero.get(d)[0]][c.indice]).trim(), pos: -1000 - k * 20, fim: -990 - k * 20, linhas: porNumero.get(d), ident: true });
    });
  });
  return achados;
}
function ctFiltrar(tabela, valores) {
  const porColuna = new Map();
  valores.forEach((x) => {
    if (!porColuna.has(x.c)) porColuna.set(x.c, new Set());
    x.linhas.forEach((i) => porColuna.get(x.c).add(i));
  });
  let sel = null;
  porColuna.forEach((conj) => { sel = sel ? new Set(Array.from(sel).filter((i) => conj.has(i))) : new Set(conj); });
  return sel ? Array.from(sel).sort((a, b) => a - b) : [];
}

// ------------------------------------------------------------------ apresentação
function ctCelula(tabela, i, c) { const v = tabela.linhas[i][c.indice]; return v === '' || v == null ? '(vazio)' : v; }
function ctFicha(tabela, i) {
  const partes = tabela.colunas.map((c) => ({ c, v: tabela.linhas[i][c.indice] })).filter((p) => p.v !== '' && p.v != null);
  return partes.slice(0, 20).map((p) => `- ${p.c.nome}: ${p.v}`).join('\n');
}
function ctRotulo(tabela, i, evitar) {
  const c = tabela.colunas.find((x) => x.tipo === 'cat' && !evitar.has(x)) || tabela.colunas[0];
  return ctCelula(tabela, i, c);
}
function ctLista(tabela, idx, pedidas, evitar) {
  const mostra = idx.slice(0, CT_MAX);
  const out = mostra.map((i) => {
    const vals = pedidas.map((c) => `${c.nome}: ${ctCelula(tabela, i, c)}`).join(' · ');
    return `- Linha ${i + 1} (${ctRotulo(tabela, i, evitar)}) — ${vals}`;
  });
  if (idx.length > CT_MAX) out.push(`… e mais ${idx.length - CT_MAX} linha(s). Restrinja o pedido para ver todas.`);
  return out.join('\n');
}
function ctDesc(valores) { return valores.map((x) => `${x.c.nome} = “${x.orig}”`).join(' e '); }

// ------------------------------------------------------------------ pedido
export function consultaEhPedido(texto) {
  const n = ctNorm(texto);
  return /\b(qual|quais|quanto|quantos|quantas|quem|mostr[ea]r?|me (diga|passe|mostre|informe|de)|informe|diga|busque|buscar|procure|procurar|pesquise|pesquisar|ache|achar|encontre|encontrar|localize|localizar|consulte|consultar|ver|veja|liste|listar|dados|ficha|linha|registro|soma|total|maior|menor|maximo|minimo|media|mediana)\b/.test(n);
}

export function consultaResponder(texto, conteudoTabela) {
  if (!conteudoTabela || !String(conteudoTabela).trim()) return null;
  const qn = ctNorm(texto);
  if (!qn) return null;
  const temVerbo = consultaEhPedido(texto);
  // gráficos e análises estatísticas têm caminho próprio
  if (/\b(grafico|graficos|histograma|dispersao|pizza|correlacao|regressao|teste t|anova|qui quadrado|alfa de cronbach|desvio padrao)\b/.test(qn)) return null;
  let tabela;
  try { tabela = consultaLerTabela(conteudoTabela); } catch (e) { tabela = null; }
  if (!tabela) return null;
  const mencionaTabela = /\b(na|nesta|nessa|da|desta|dessa) (tabela|planilha|base|lista)\b|\b(no|neste|nesse|do) (arquivo|documento)\b|\bnos dados\b/.test(qn);

  // 1) sobre a estrutura
  if (/\b(quantas|quantos|numero de|total de) (linhas|registros|fichas|casos|itens)\b/.test(qn) && !/\b(onde|com|em|de|do|da)\s+\S+/.test(qn.replace(/\b(de|da|do) (linhas|registros|fichas|casos|itens)\b/, ''))) {
    return ctResp(`A tabela tem ${ctFmt(tabela.n)} linha(s) de dados, fora o cabeçalho, e ${tabela.colunas.length} coluna(s).`);
  }
  if (/\b(quais|que|liste|listar|mostre|mostrar) (sao )?(as |os )?(colunas|campos|cabecalhos?|titulos)\b|\bcabecalho\b/.test(qn)) {
    return ctResp(`A tabela tem ${tabela.colunas.length} coluna(s):\n` + tabela.colunas.map((c) => `- ${c.nome} (${c.tipo === 'num' ? 'numérica' : 'texto'})`).join('\n'));
  }

  // 2) linha por número
  const mLinha = /\b(linha|registro|ficha)\s*(?:n|no|numero)?\s*(\d{1,6})\b/.exec(qn);
  const idents = ctIdentificadores(texto, tabela);
  // a coluna usada como chave (CPF, NIS...) não é "o dado pedido": "dados do CPF 123..." devolve a ficha, não a coluna CPF
  const colunasChave = new Set(idents.map((x) => x.c));
  const citadas = ctColunas(qn, tabela).filter((c) => !colunasChave.has(c));
  if (mLinha) {
    const i = Number(mLinha[2]) - 1;
    if (i < 0 || i >= tabela.n) return ctResp(`A tabela só tem ${ctFmt(tabela.n)} linha(s) de dados (o cabeçalho não conta). Peça uma linha entre 1 e ${ctFmt(tabela.n)}.`);
    if (citadas.length) return ctResp(`Linha ${i + 1}:\n` + citadas.map((c) => `- ${c.nome}: ${ctCelula(tabela, i, c)}`).join('\n'), { linha: i + 1 });
    return ctResp(`Linha ${i + 1}:\n${ctFicha(tabela, i)}`, { linha: i + 1 });
  }

  // coluna citada também pode trazer o valor ("quantos do departamento Vendas"); só a coluna usada como chave de CPF/NIS fica de fora
  const valores = ctValores(qn, tabela, colunasChave).concat(idents);
  const numericas = citadas.filter((c) => c.tipo === 'num');
  const agrupa = /\b(por|segundo|agrupad[oa]s? por)\s+\S+/.test(qn) && citadas.length >= 2;
  if (agrupa && !valores.length) return null; // "soma de renda por bairro" é caso de gráfico/estatística

  // 3) maior / menor
  const ext = /\b(maior|maximo|mais alt[oa]|mais velh[oa])\b/.test(qn) ? 'max' : /\b(menor|minimo|mais baix[oa]|mais nov[oa])\b/.test(qn) ? 'min' : '';
  if (ext && numericas.length) {
    const c = numericas[0];
    let base = valores.length ? ctFiltrar(tabela, valores) : tabela.linhas.map((_, i) => i);
    base = base.filter((i) => Number.isFinite(c.numeros[i]));
    if (!base.length) return ctResp(`Não há valores numéricos em “${c.nome}” para comparar.`);
    const alvo = base.reduce((m, i) => (ext === 'max' ? c.numeros[i] > m : c.numeros[i] < m) ? c.numeros[i] : m, c.numeros[base[0]]);
    const idx = base.filter((i) => c.numeros[i] === alvo);
    const evitar = new Set([c]);
    const cab = `${ext === 'max' ? 'Maior' : 'Menor'} valor de ${c.nome}: ${ctFmt(alvo)}${valores.length ? ` (entre as linhas com ${ctDesc(valores)})` : ''}.`;
    if (idx.length === 1) return ctResp(`${cab}\n\nLinha ${idx[0] + 1}:\n${ctFicha(tabela, idx[0])}`, { valor: alvo });
    return ctResp(`${cab} Aparece em ${idx.length} linhas:\n${ctLista(tabela, idx, [c], evitar)}`, { valor: alvo });
  }

  // 4) soma, contagem e média com filtro (sem filtro, média/mediana ficam com a análise estatística)
  const agg = /\b(soma|somar|total|totalizar)\b/.test(qn) ? 'soma' : /\b(media)\b/.test(qn) ? 'media' : /\b(mediana)\b/.test(qn) ? 'mediana' : '';
  const contar = /\b(quantos|quantas|contagem|numero de)\b/.test(qn);
  if ((agg || contar) && (valores.length || (agg === 'soma' && numericas.length))) {
    const idx = valores.length ? ctFiltrar(tabela, valores) : tabela.linhas.map((_, i) => i);
    const alvo = valores.length ? ` com ${ctDesc(valores)}` : '';
    if (contar && !numericas.length) {
      return ctResp(`${ctFmt(idx.length)} linha(s)${alvo}, de ${ctFmt(tabela.n)} na tabela.`, { quantidade: idx.length });
    }
    if (agg && numericas.length) {
      const c = numericas[0], xs = idx.map((i) => c.numeros[i]).filter(Number.isFinite);
      if (!xs.length) return ctResp(`Não achei valores numéricos em “${c.nome}”${alvo}.`);
      const soma = xs.reduce((a, b) => a + b, 0);
      let v = soma, nome = 'Soma';
      if (agg === 'media') { v = soma / xs.length; nome = 'Média'; }
      if (agg === 'mediana') { const s = xs.slice().sort((a, b) => a - b), m = Math.floor(s.length / 2); v = s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; nome = 'Mediana'; }
      return ctResp(`${nome} de ${c.nome}${alvo}: ${ctFmt(v)} (${ctFmt(xs.length)} valor(es) usados de ${ctFmt(idx.length)} linha(s)).`, { valor: v });
    }
  }

  // 5) um dado de uma linha: "telefone da Maria", "idade de João", "dados de Maria"
  if (valores.length && (citadas.length || temVerbo || idents.length)) {
    const idx = ctFiltrar(tabela, valores);
    if (!idx.length) {
      return ctResp(`Achei ${ctDesc(valores)} separadamente, mas nenhuma linha reúne tudo isso ao mesmo tempo.`);
    }
    if (citadas.length) {
      if (idx.length === 1) {
        return ctResp(`Linha ${idx[0] + 1} (${ctDesc(valores)}):\n` + citadas.map((c) => `- ${c.nome}: ${ctCelula(tabela, idx[0], c)}`).join('\n'), { linha: idx[0] + 1 });
      }
      return ctResp(`${ctFmt(idx.length)} linhas têm ${ctDesc(valores)}:\n${ctLista(tabela, idx, citadas, new Set(citadas))}`);
    }
    if (idx.length === 1) return ctResp(`Linha ${idx[0] + 1} (${ctDesc(valores)}):\n${ctFicha(tabela, idx[0])}`, { linha: idx[0] + 1 });
    const cols = tabela.colunas.slice(0, 4);
    return ctResp(`${ctFmt(idx.length)} linhas têm ${ctDesc(valores)}. Para pedir um dado só, diga a coluna (por exemplo, “${tabela.colunas[Math.min(1, tabela.colunas.length - 1)].nome}”).\n${ctLista(tabela, idx, cols.slice(1, 4), new Set())}`);
  }

  // 6) pediu a tabela de forma explícita, mas não achou o valor
  if (mencionaTabela && citadas.length) {
    return ctResp(`Não encontrei na tabela o valor que você citou. Confira a grafia (acentos e maiúsculas não importam) ou peça por número da linha, por exemplo “linha 3”. Colunas disponíveis: ${tabela.colunas.map((c) => c.nome).join(', ')}.`);
  }
  return null;
}

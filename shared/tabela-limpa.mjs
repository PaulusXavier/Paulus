// Arruma a tabela anexada antes dos gráficos e das contas, no aparelho (sem IA, sem rede).
// Planilhas reais costumam ter título e nota ACIMA do cabeçalho e linhas de TOTAL ou observação ABAIXO dos dados.
// Quem lê a tabela espera cabeçalho na primeira linha; sem isto, nenhum gráfico sai.
// Também converte datas do Excel (número de série, como 45672) em dd/mm/aaaa nas colunas que parecem data.
import { psiDividirLinha, psiNorm } from './psicometria.mjs';

const TLP_DELIMS = ['\t', ';', ',', '|'];
const TLP_RE_COL_DATA = /(^|[^a-z])(data|date|dt|nascimento|cadastro|admissao|demissao|vencimento|inicio|fim|atendimento|entrada|saida|emissao)([^a-z]|$)/;
const TLP_SERIAL_MIN = 25569;   // 01/01/1970
const TLP_SERIAL_MAX = 73050;   // 31/12/2099

function tlpSerialParaData(n) {
  const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86400000);
  const p = (x) => String(x).padStart(2, '0');
  return p(d.getUTCDate()) + '/' + p(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear();
}

// Devolve { texto, mudou, acimaRemovidas, abaixoRemovidas, datas: [nomes das colunas convertidas] }.
let tlpMemoTexto = null, tlpMemoRes = null;
export function tabelaLimpar(texto) {
  const t = String(texto == null ? '' : texto);
  if (t.length > 50000 && tlpMemoRes && tlpMemoTexto === t) return tlpMemoRes;
  const r = tabelaLimparBruta(t);
  if (t.length > 50000) { tlpMemoTexto = t; tlpMemoRes = r; }
  return r;
}
function tabelaLimparBruta(texto) {
  const original = String(texto == null ? '' : texto);
  const sem = { texto: original, mudou: false, acimaRemovidas: 0, abaixoRemovidas: 0, datas: [] };
  const linhas = original.replace(/^﻿/, '').split(/\r?\n/);
  if (linhas.filter((l) => l.trim()).length < 3) return sem;

  // escolhe o separador que dá a maior largura típica (>= 3 colunas) entre as linhas
  let melhor = null;
  for (const d of TLP_DELIMS) {
    const cont = new Map();
    for (const l of linhas) { if (!l.trim()) continue; const k = psiDividirLinha(l, d).length; if (k >= 3) cont.set(k, (cont.get(k) || 0) + 1); }
    for (const [k, v] of cont) if (v >= 3 && (!melhor || v > melhor.v || (v === melhor.v && k > melhor.k))) melhor = { d, k, v };
  }
  if (!melhor) return sem;
  const { d, k } = melhor;

  const celulas = linhas.map((l) => (l.trim() ? psiDividirLinha(l, d) : null));
  const primeira = celulas.findIndex((c) => c && c.length === k);
  if (primeira < 0) return sem;
  let ultima = primeira;
  celulas.forEach((c, i) => { if (c && c.length === k && i >= primeira) ultima = i; });
  const corpo = celulas.slice(primeira, ultima + 1).filter((c) => c && c.length === k);
  if (corpo.length < 3) return sem;

  const antes = celulas.slice(0, primeira).filter(Boolean).length;
  const depois = celulas.slice(ultima + 1).filter(Boolean).length;
  // linhas no meio com largura diferente (subtotais soltos) também saem
  const meio = celulas.slice(primeira, ultima + 1).filter((c) => c && c.length !== k).length;

  // datas do Excel: coluna com nome de data e todos os valores preenchidos inteiros entre 1970 e 2099
  const cab = corpo[0], datas = [];
  for (let j = 0; j < k; j++) {
    if (!TLP_RE_COL_DATA.test(' ' + psiNorm(cab[j]) + ' ')) continue;
    const vals = corpo.slice(1).map((r) => r[j]).filter((v) => v !== '' && v != null);
    if (!vals.length) continue;
    const ok = vals.every((v) => /^\d{5}(?:[.,]0+)?$/.test(String(v).trim()) && Number(String(v).replace(',', '.')) >= TLP_SERIAL_MIN && Number(String(v).replace(',', '.')) <= TLP_SERIAL_MAX);
    if (!ok) continue;
    for (let i = 1; i < corpo.length; i++) { const v = corpo[i][j]; if (v !== '' && v != null) corpo[i][j] = tlpSerialParaData(Number(String(v).replace(',', '.'))); }
    datas.push(cab[j]);
  }

  if (!antes && !depois && !meio && !datas.length) return sem;
  const esc = (v) => { v = String(v == null ? '' : v); return v.indexOf(d) >= 0 || /["\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  return { texto: corpo.map((r) => r.map(esc).join(d)).join('\n'), mudou: true, acimaRemovidas: antes, abaixoRemovidas: depois + meio, datas };
}

// Escolha da aba: "gráficos da aba Visitas", "barras de sexo na planilha Atendimentos", "folha Resumo".
// O leitor de Excel entrega { texto (1ª aba com conteúdo), folhas: [{ nome, texto }] } quando há mais de uma aba.
// Devolve { texto, pergunta (sem o trecho da aba), aba (nome escolhido ou null), abas (todos os nomes) }.
const tlpNorm = (s) => psiNorm(String(s == null ? '' : s)).replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim();
export function tabelaEscolherAba(doc, pergunta) {
  const base = { texto: doc && typeof doc.texto === 'string' ? doc.texto : '', pergunta: String(pergunta == null ? '' : pergunta), aba: null, abas: [] };
  const folhas = doc && Array.isArray(doc.folhas) ? doc.folhas.filter((f) => f && typeof f.nome === 'string' && typeof f.texto === 'string') : [];
  if (folhas.length < 2) return base;
  base.abas = folhas.map((f) => f.nome);
  const original = base.pergunta, n = psiNorm(original);
  const igual = n.length === original.length;   // a posição achada no texto sem acento vale no original
  // nomes maiores primeiro: "Visitas 2026" antes de "Visitas"
  const ordem = folhas.map((f) => ({ f, k: tlpNorm(f.nome) })).filter((x) => x.k).sort((a, b) => b.k.length - a.k.length);
  for (const { f, k } of ordem) {
    const alt = k.split(' ').map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[ _\\-.]+');
    const re = new RegExp('(?:^|[^a-z0-9])((?:(?:n|d)?[ao]s?\\s+)?(?:aba|abas|folha|guia|planilha)\\s+(?:de\\s+|do\\s+|da\\s+)?["“\']?' + alt + '["”\']?)(?![a-z0-9])');
    const m = re.exec(n);
    if (!m) continue;
    const ini = m.index + m[0].indexOf(m[1]), fim = ini + m[1].length;
    const resto = igual ? (original.slice(0, ini) + ' ' + original.slice(fim)).replace(/\s+/g, ' ').trim() : (n.slice(0, ini) + ' ' + n.slice(fim)).replace(/\s+/g, ' ').trim();
    return { texto: f.texto, pergunta: resto, aba: f.nome, abas: base.abas };
  }
  return base;
}

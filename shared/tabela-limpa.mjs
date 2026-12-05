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

// Devolve { texto, mudou, acimaRemovidas, abaixoRemovidas, datas, ... }:
//   datas: colunas com data do Excel convertidas · datasHora: colunas com data+hora reduzidas à data
//   numeros: colunas lidas como número apesar de R$, %, parênteses ou milhar com espaço/ponto/vírgula ("1.234,56", "1,234.56")
//   preenchidas: colunas de células mescladas preenchidas para baixo · totaisRemovidos: linhas de Total/Subtotal fora
//   vaziasRemovidas / colunasVaziasRemovidas: linhas e colunas sem nada · renomeadas: cabeçalhos repetidos que ganharam (2), (3)...
let tlpMemoTexto = null, tlpMemoRes = null;
export function tabelaLimpar(texto) {
  const t = String(texto == null ? '' : texto);
  if (t.length > 50000 && tlpMemoRes && tlpMemoTexto === t) return tlpMemoRes;
  const r = tabelaLimparBruta(t);
  if (t.length > 50000) { tlpMemoTexto = t; tlpMemoRes = r; }
  return r;
}

const TLP_AUS = /^(|na|n\/a|nan|null|-|--|\.|ns|nr)$/i;
const TLP_RE_TOTAL = /^(sub[ -]?total|total( geral| do periodo| do período)?|totais|total:?)$/i;
const TLP_RE_NOTA = /^(obs|obs\.|observ|nota|notas|fonte|elaborad|gerado|emitido|legenda|\*)/i;
const TLP_RE_COL_NOTA = /(^|[^a-z])(obs|observ[a-z]*|nota|notas|comentario[s]?|justificativa|descricao|motivo|complemento|email|e-mail|telefone|fone|celular|nome|cpf|nis)([^a-z]|$)/;
const TLP_DATA_HORA = /^(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|\d{4}-\d{2}-\d{2})(?:[ T]\d{1,2}:\d{2}(?::\d{2}(?:[.,]\d+)?)?(?:\s?(?:am|pm))?(?:Z|[+-]\d{2}:?\d{2})?)$/i;
const TLP_DATA_SO = /^(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|\d{4}-\d{2}-\d{2})$/;

// Células com quebra de linha entre aspas (Alt+Enter no Excel) partem a linha em duas: junta de volta.
function tlpLinhasFisicas(texto) {
  const brutas = texto.replace(/^﻿/, '').split(/\r?\n/), out = [];
  const impar = (s) => { let n = 0; for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) === 34) n++; return n % 2 === 1; };
  for (let i = 0; i < brutas.length; i++) {
    let atual = brutas[i];
    if (impar(atual)) {
      let j = i, acc = atual, ok = false;
      while (j + 1 < brutas.length && j - i < 12) { j++; acc += ' ' + brutas[j]; if (!impar(acc)) { ok = true; break; } }
      if (ok) { atual = acc; i = j; }   // aspas sem par que nunca fecham (5" de tela) ficam como estão
    }
    out.push(atual);
  }
  return out;
}

// Lê um valor com R$, %, parênteses de negativo, sinal no fim, milhar com espaço, ponto ou vírgula.
// estilo: 'br' (1.234,56) | 'us' (1,234.56) | null (ainda sem pista). Devolve { n, un, marca, pista } ou null se não for número.
function tlpNumeroSolto(cel) {
  let t = String(cel == null ? '' : cel).trim();
  if (!t) return null;
  let neg = false, un = null, marca = false;
  if (/^\(.*\)$/.test(t)) { neg = true; marca = true; t = t.slice(1, -1).trim(); }
  const tirarSinal = () => { const m = /^([-+−])\s*/.exec(t); if (m) { if (m[1] !== '+') neg = !neg; t = t.slice(m[0].length); } };
  tirarSinal();
  let m = /^(R\$|US\$|u\$s|\$|€|£|usd|brl|eur)\s*/i.exec(t); if (m) { un = /^(\$|us\$|usd|u\$s)$/i.test(m[1]) ? '$' : /^(€|eur)$/i.test(m[1]) ? '€' : /^£$/.test(m[1]) ? '£' : 'R$'; marca = true; t = t.slice(m[0].length); }
  tirarSinal();
  m = /\s*(R\$|US\$|\$|€|£|usd|brl|eur)$/i.exec(t); if (m && !un) { un = /^(€|eur)$/i.test(m[1]) ? '€' : /^£$/.test(m[1]) ? '£' : /^(\$|us\$|usd)$/i.test(m[1]) ? '$' : 'R$'; marca = true; t = t.slice(0, m.index); }
  m = /\s*%$/.exec(t); if (m) { un = '%'; marca = true; t = t.slice(0, m.index); }
  m = /\s*-$/.exec(t); if (m && /\d/.test(t)) { neg = !neg; marca = true; t = t.slice(0, m.index); }   // 100,00- (sinal no fim, de sistemas antigos)
  t = t.trim();
  if (!/^\d[\d.,\s '’]*$/.test(t) && !/^[.,]\d+$/.test(t)) return null;
  // milhar por espaço/apóstrofo: só com grupos de 3 dígitos
  if (/[\s '’]/.test(t)) {
    if (!/^\d{1,3}(?:[\s '’]\d{3})+(?:[.,]\d+)?$/.test(t)) return null;
    t = t.replace(/[\s '’]/g, ''); marca = true;
  }
  const pontos = (t.match(/\./g) || []).length, virgulas = (t.match(/,/g) || []).length;
  let inteiro = t, dec = '', pista = null;
  if (pontos && virgulas) {
    const ult = Math.max(t.lastIndexOf('.'), t.lastIndexOf(',')), sepDec = t[ult], sepMil = sepDec === '.' ? ',' : '.';
    inteiro = t.slice(0, ult); dec = t.slice(ult + 1);
    const grupos = inteiro.split(sepMil);
    if (!/^\d{1,3}$/.test(grupos[0]) || !grupos.slice(1).every((g) => /^\d{3}$/.test(g)) || !/^\d+$/.test(dec)) return null;
    if (inteiro.indexOf(sepDec) >= 0) return null;
    inteiro = grupos.join(''); pista = sepDec === ',' ? 'br' : 'us'; marca = true;
  } else if (pontos > 1 || virgulas > 1) {
    const sep = pontos > 1 ? '.' : ',', grupos = t.split(sep);
    if (!/^\d{1,3}$/.test(grupos[0]) || !grupos.slice(1).every((g) => /^\d{3}$/.test(g))) return null;
    inteiro = grupos.join(''); pista = sep === '.' ? 'br' : 'us'; marca = true;
  } else if (pontos === 1 || virgulas === 1) {
    const sep = pontos ? '.' : ',', i = t.indexOf(sep), a = t.slice(0, i), b = t.slice(i + 1);
    if (!/^\d*$/.test(a) || !/^\d+$/.test(b)) return null;
    if (b.length !== 3 || a === '' || a === '0') { dec = b; inteiro = a || '0'; pista = sep === ',' ? 'br' : 'us'; }   // 12,5 | 0.250 | .5
    else { dec = b; inteiro = a; pista = 'amb'; }                                                                       // 1.234 / 1,234: depende da coluna
  } else if (!/^\d+$/.test(t)) return null;
  return { neg, un, marca, pista, inteiro, dec, sep: pontos === 1 || virgulas === 1 ? (pontos ? '.' : ',') : null };
}
function tlpNumeroFinal(p, estilo, virgula) {
  let inteiro = p.inteiro, dec = p.dec;
  if (p.pista === 'amb') {   // 1.234 ou 1,234: no estilo da coluna, o separador é de milhar quando é o do outro estilo
    const decimalDoEstilo = estilo === 'us' ? '.' : ',';
    if (p.sep !== decimalDoEstilo) { inteiro = inteiro + dec; dec = ''; }
  }
  inteiro = inteiro.replace(/^0+(?=\d)/, '');
  const dd = dec.replace(/0+$/, '');
  const corpo = dd ? inteiro + (virgula ? ',' : '.') + dd : inteiro;
  return (p.neg && /[1-9]/.test(inteiro + dd) ? '-' : '') + corpo;
}

function tabelaLimparBruta(texto) {
  const original = String(texto == null ? '' : texto);
  const sem = { texto: original, mudou: false, acimaRemovidas: 0, abaixoRemovidas: 0, datas: [], datasHora: [], numeros: [], preenchidas: [], renomeadas: [], totaisRemovidos: 0, vaziasRemovidas: 0, colunasVaziasRemovidas: 0, completadas: 0 };
  const linhas = tlpLinhasFisicas(original);
  const juntou = linhas.length !== original.replace(/^﻿/, '').split(/\r?\n/).length;
  if (linhas.filter((l) => l.trim()).length < 3) return sem;

  // escolhe o separador que dá a maior largura típica entre as linhas; empate fica com o primeiro da lista
  // (largura 2 com vírgula só vale se quase todas as linhas têm 2 pedaços: senão é texto corrido)
  let melhor = null;
  for (const d of TLP_DELIMS) {
    const cont = new Map();
    for (const l of linhas) { if (!l.trim()) continue; const k = psiDividirLinha(l, d).length; if (k >= 2) cont.set(k, (cont.get(k) || 0) + 1); }
    const nao = linhas.filter((l) => l.trim()).length;
    for (const [k, v] of cont) if (v >= 3 && (k > 2 || d !== ',' || v >= nao * 0.8) && (!melhor || v > melhor.v || (v === melhor.v && melhor.d === d && k > melhor.k))) melhor = { d, k, v };
  }
  if (!melhor) return sem;
  const { d } = melhor; let k = melhor.k;

  // linhas só com separadores (;;;;) são linhas vazias do Excel
  const vazia = (c) => c.every((x) => x === '');
  let celulas = linhas.map((l) => (l.trim() ? psiDividirLinha(l, d) : null));
  let vaziasRemovidas = 0;
  celulas = celulas.map((c) => { if (c && vazia(c)) { vaziasRemovidas++; return null; } return c; });
  // linha curta demais por causa de células finais em branco cortadas: completa
  let completadas = 0;
  celulas = celulas.map((c) => { if (c && c.length < k && c.length >= Math.max(2, k - 2) && c[0] !== '') { completadas++; return c.concat(Array(k - c.length).fill('')); } return c; });

  const cheias = (c) => c.filter((x) => x !== '').length;
  const rala = (c) => cheias(c) <= Math.max(1, Math.floor(k * 0.34));   // título, data de emissão, "Fonte: ..." (quase tudo em branco)
  let primeira = celulas.findIndex((c) => c && c.length === k);
  if (primeira < 0) return sem;
  // título com colunas em branco ao lado (Relatório mensal;;;) tem a mesma largura do cabeçalho: pula
  while (primeira < celulas.length - 3 && celulas[primeira] && rala(celulas[primeira])) {
    const prox = celulas.findIndex((c, i) => i > primeira && c && c.length === k);
    if (prox < 0) break;
    primeira = prox;
  }
  let ultima = primeira;
  celulas.forEach((c, i) => { if (c && c.length === k && i >= primeira) ultima = i; });
  // nota ou fonte no fim com a largura da tabela (Fonte: SMS;;;)
  const ehNota = (c) => { const p = (c.find((x) => x !== '') || '').trim(); return TLP_RE_NOTA.test(psiNorm(p)) || p.indexOf(':') >= 0 || p.length > 30; };
  while (ultima > primeira + 2 && celulas[ultima] && rala(celulas[ultima]) && ehNota(celulas[ultima])) {
    let i = ultima - 1; while (i > primeira && !(celulas[i] && celulas[i].length === k)) i--;
    ultima = i;
  }
  let corpo = celulas.slice(primeira, ultima + 1).filter((c) => c && c.length === k).map((c) => c.slice());
  if (corpo.length < 3) return sem;

  const antes = celulas.slice(0, primeira).filter(Boolean).length;
  const depois = celulas.slice(ultima + 1).filter(Boolean).length;
  // linhas no meio com largura diferente (subtotais soltos) também saem
  const meio = celulas.slice(primeira, ultima + 1).filter((c) => c && c.length !== k).length;

  // linhas de Total / Subtotal com a largura da tabela dobrariam todas as somas
  let totais = 0;
  corpo = corpo.filter((r, i) => { if (i === 0) return true; const p = r.find((x) => x !== ''); if (p != null && TLP_RE_TOTAL.test(p.trim())) { totais++; return false; } return true; });
  if (corpo.length < 3) return sem;

  // colunas inteiramente vazias (sobras de formatação): saem
  const manter = [];
  for (let j = 0; j < k; j++) if (corpo.some((r) => r[j] !== '')) manter.push(j);
  const colunasVazias = k - manter.length;
  if (colunasVazias && manter.length >= 2) { corpo = corpo.map((r) => manter.map((j) => r[j])); k = manter.length; }
  else if (colunasVazias) return sem;

  // cabeçalhos: espaços e quebras sobrando; repetidos ganham (2), (3)
  const renomeadas = [], vistos = new Map();
  corpo[0] = corpo[0].map((h) => {
    const base = String(h).replace(/\s+/g, ' ').trim(); if (!base) return base;
    const chave = psiNorm(base), n = (vistos.get(chave) || 0) + 1; vistos.set(chave, n);
    if (n === 1) return base;
    renomeadas.push(base); return base + ' (' + n + ')';
  });

  // células mescladas: o Excel guarda o valor só na primeira célula do bloco; as de baixo saem em branco
  const preenchidas = [];
  for (let j = 0; j < Math.min(3, k - 1); j++) {
    const nome = corpo[0][j], vals = corpo.slice(1).map((r) => r[j]);
    if (!nome || TLP_RE_COL_NOTA.test(' ' + psiNorm(nome) + ' ')) continue;
    const brancos = vals.filter((v) => v === '').length;
    if (!vals.length || vals[0] === '' || brancos < Math.max(1, vals.length * 0.1) || brancos > vals.length * 0.75) continue;
    if (vals.some((v) => v !== '' && isFinite(Number(String(v).replace(',', '.'))))) continue;   // só colunas de texto
    // o branco só vale como "mesclada" se o resto da linha tem dados
    const comDado = corpo.slice(1).filter((r) => r[j] === '' && r.some((x, jj) => jj !== j && x !== '')).length;
    if (comDado < brancos * 0.9) continue;
    let ult = '';
    for (let i = 1; i < corpo.length; i++) { if (corpo[i][j] !== '') ult = corpo[i][j]; else if (ult) corpo[i][j] = ult; }
    preenchidas.push(nome);
  }

  // datas: serial do Excel (45672 ou 45672,5 com hora) e data+hora de exportações (05/01/2024 10:30)
  const cab = corpo[0], datas = [], datasHora = [];
  const dataCol = new Set();
  for (let j = 0; j < k; j++) {
    const vals = corpo.slice(1).map((r) => r[j]).filter((v) => v !== '' && v != null);
    if (!vals.length) continue;
    if (TLP_RE_COL_DATA.test(' ' + psiNorm(cab[j]) + ' ')) {
      const serial = (v) => /^\d{5}(?:[.,]\d+)?$/.test(String(v).trim()) && Number(String(v).replace(',', '.')) >= TLP_SERIAL_MIN && Number(String(v).replace(',', '.')) <= TLP_SERIAL_MAX;
      if (vals.every(serial)) {
        for (let i = 1; i < corpo.length; i++) { const v = corpo[i][j]; if (v !== '' && v != null) corpo[i][j] = tlpSerialParaData(Number(String(v).replace(',', '.'))); }
        datas.push(cab[j]); dataCol.add(j); continue;
      }
    }
    if (vals.every((v) => TLP_DATA_HORA.test(String(v).trim()) || TLP_DATA_SO.test(String(v).trim())) && vals.some((v) => TLP_DATA_HORA.test(String(v).trim()))) {
      for (let i = 1; i < corpo.length; i++) { const v = String(corpo[i][j] || '').trim(); if (v) corpo[i][j] = v.split(/[ T]/)[0]; }
      datasHora.push(cab[j]); dataCol.add(j);
    }
  }

  // números escritos com R$, %, (negativo), "1.234,56" ou "1,234.56": viram número puro para somar, ordenar e desenhar
  const numeros = [], conv = new Map();
  const candidatas = [];
  for (let j = 0; j < k; j++) {
    if (dataCol.has(j)) continue;
    const vals = corpo.slice(1).map((r) => r[j]);
    const prenchidos = vals.filter((v) => !TLP_AUS.test(String(v).trim()));
    if (prenchidos.length < 2) continue;
    const lidos = prenchidos.map(tlpNumeroSolto);
    if (lidos.some((x) => !x)) continue;
    const br = lidos.some((x) => x.pista === 'br'), us = lidos.some((x) => x.pista === 'us');
    if (br && us) continue;   // misturado: não adivinha
    // só mexe quando a leitura padrão não entenderia a coluna sozinha: símbolo, parênteses, milhar, ou vírgula decimal dentro de aspas num CSV de vírgulas
    if (!lidos.some((x) => x.marca || (d === ',' && x.pista === 'br' && x.sep === ','))) continue;
    candidatas.push({ j, lidos, estilo: us ? 'us' : 'br', un: (lidos.find((x) => x.un) || {}).un || null });
  }
  if (candidatas.length) {
    // o ponto decimal precisa casar com o que o leitor espera: vírgula quando a tabela já usa vírgula decimal (e o separador não é vírgula)
    const virgula = d !== ',' && corpo.slice(1).some((r, i) => r.some((c, j) => !candidatas.some((x) => x.j === j) && !dataCol.has(j) && /^[-+]?\d+,\d+$/.test(c)));
    for (const c of candidatas) {
      let idx = 0;
      for (let i = 1; i < corpo.length; i++) {
        if (TLP_AUS.test(String(corpo[i][c.j]).trim())) continue;
        corpo[i][c.j] = tlpNumeroFinal(c.lidos[idx++], c.estilo, virgula);
      }
      numeros.push(c.un ? corpo[0][c.j] + ' (' + c.un + ')' : corpo[0][c.j]);
    }
  }

  const mudou = antes || depois || meio || datas.length || datasHora.length || numeros.length || preenchidas.length || renomeadas.length || totais || vaziasRemovidas || colunasVazias || juntou || completadas;
  if (!mudou) return sem;
  const esc = (v) => { v = String(v == null ? '' : v); return v.indexOf(d) >= 0 || /["\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  return { texto: corpo.map((r) => r.map(esc).join(d)).join('\n'), mudou: true, acimaRemovidas: antes, abaixoRemovidas: depois + meio + totais, datas, datasHora, numeros, preenchidas, renomeadas, totaisRemovidos: totais, vaziasRemovidas, colunasVaziasRemovidas: colunasVazias, completadas };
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

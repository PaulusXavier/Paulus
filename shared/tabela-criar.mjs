// Criar tabelas no aparelho (v0.103.0): sem IA, sem rede, sem gravar nada. FONTE ÚNICA: navegador (via build) e testes. Prefixo "tcr"/"TCR".
//
//   tabelaCriarResponder(texto, { ultima, hoje }) -> { tipo:'tabela', texto, csv, csvNome, tsv, tabela:{ titulo, cab, linhas }, tabelaCriada } ou null
//
// O que entende (tudo em português, sem IA):
//   1. Colunas ditas na frase:        "crie uma tabela com as colunas Item, Valor e Data com 12 linhas"
//   2. Dados digitados no chat:       "crie a tabela:\nItem; Valor\nCafé; 12,50\nPão; 8" (separador ; , | ou tab; a 1ª linha é o cabeçalho)
//   3. Modelos de trabalho:           lista de presença, frequência do mês, cronograma semanal, calendário do mês, controle de atendimentos,
//                                     plano de ação (5W2H), orçamento, comparativo entre A, B e C, tabuada, quadrados/cubos/raízes de 1 a 20
//   4. Ajustes na última tabela:      "mais 5 linhas", "adicione a coluna Telefone", "remova a coluna Data", "renomeie a coluna Item para Produto",
//                                     "ordene por Valor", "some a coluna Valor" (linha de total), "numere as linhas", "troque linhas por colunas", "título: Compras"
// Saídas: texto (tabela em Markdown para ler no chat), csv (";" e vírgula decimal, com BOM para o Excel abrir os acentos) e tsv (para colar no Excel ou no Sheets).
// Privacidade: o que a pessoa digita nunca sai daqui. Os modelos NÃO trazem nome nem dado de pessoa: usam "Nº", "Nome" em branco e código de caso.

const TCR_MAX_LINHAS = 500;
const TCR_MAX_COLUNAS = 40;
const TCR_PREVIA = 40;
const TCR_AVISO = 'Tabela feita neste aparelho: o que você digitou não foi enviado à IA nem à rede, não foi guardado no histórico e não gastou cota.';

const TCR_MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const TCR_DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

// ------------------------------------------------------------------ texto
const tcrNorm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const tcrEsc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const tcrCap = (s) => { const t = String(s || '').trim(); return t ? t.charAt(0).toUpperCase() + t.slice(1) : t; };
const tcrLimpaNome = (s) => String(s || '').replace(/^["'“”‘’\s]+|["'“”‘’\s.]+$/g, '').replace(/\s+/g, ' ').trim();

// "1.234,56" · "R$ 12,50" · "12.5" · "7" -> número ou null
function tcrNumero(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  let s = String(v == null ? '' : v).trim().replace(/^R\$\s*/i, '').replace(/\s/g, '');
  if (!s || !/^-?[\d.,]+%?$/.test(s)) return null;
  s = s.replace(/%$/, '');
  if (/,/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
function tcrFormatar(n) {
  if (!Number.isFinite(n)) return '';
  const r = Math.round(n * 100) / 100;
  return r.toLocaleString('pt-BR', { minimumFractionDigits: Number.isInteger(r) ? 0 : 2, maximumFractionDigits: 2 });
}

// ------------------------------------------------------------------ saídas
function tcrCelulaMd(c) { return String(c == null ? '' : c).replace(/\|/g, '\\|').replace(/\r?\n/g, ' '); }
function tcrCsvCel(c) { const s = String(c == null ? '' : c); return /[";\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }

export function tabelaCriarTextoMd(cab, linhas) {
  const mostrar = linhas.length > TCR_PREVIA ? linhas.slice(0, TCR_PREVIA) : linhas;
  let t = '| ' + cab.map(tcrCelulaMd).join(' | ') + ' |\n| ' + cab.map(() => '---').join(' | ') + ' |\n' + mostrar.map((l) => '| ' + cab.map((_, i) => tcrCelulaMd(l[i])).join(' | ') + ' |').join('\n');
  if (linhas.length > TCR_PREVIA) t += '\n\n(Mostrei as primeiras ' + TCR_PREVIA + ' de ' + linhas.length + ' linhas; o arquivo baixado traz todas.)';
  return t;
}
export function tabelaCriarCsv(cab, linhas) {
  return '\uFEFF' + [cab].concat(linhas).map((l) => cab.map((_, i) => tcrCsvCel(l[i])).join(';')).join('\r\n') + '\r\n';
}
export function tabelaCriarTsv(cab, linhas) {
  return [cab].concat(linhas).map((l) => cab.map((_, i) => String(l[i] == null ? '' : l[i]).replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');
}
function tcrNomeArquivo(titulo) {
  const b = tcrNorm(titulo).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return (b || 'tabela') + '.csv';
}

function tcrResposta(tab, intro, notas) {
  const cab = tab.cab.slice(0, TCR_MAX_COLUNAS);
  const linhas = tab.linhas.slice(0, TCR_MAX_LINHAS).map((l) => cab.map((_, i) => (l[i] == null ? '' : String(l[i]))));
  const titulo = tab.titulo || 'Tabela';
  const t = { titulo: titulo, cab: cab, linhas: linhas };
  const corpo = (intro ? intro + '\n\n' : '') + '**' + titulo + '** · ' + linhas.length + (linhas.length === 1 ? ' linha' : ' linhas') + ' × ' + cab.length + (cab.length === 1 ? ' coluna' : ' colunas') + '\n\n' + tabelaCriarTextoMd(cab, linhas) +
    ((notas && notas.length) ? '\n\n' + notas.map((n) => '- ' + n).join('\n') : '') +
    '\n\nPara mudar: "mais 5 linhas", "adicione a coluna Telefone", "ordene por Valor", "some a coluna Valor". Baixe em CSV ou Excel pelos botões.';
  return {
    tipo: 'tabela', texto: corpo, csv: tabelaCriarCsv(cab, linhas), csvNome: tcrNomeArquivo(titulo), tsv: tabelaCriarTsv(cab, linhas), tabela: t, tabelaCriada: t,
    sensivel: true, fontes: [], avisos: [TCR_AVISO], pergunta: '', docs: []
  };
}

// ------------------------------------------------------------------ números por extenso simples ("dez linhas", "12 linhas")
const TCR_EXT = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, quinze: 15, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50 };
function tcrQuantos(s) { const t = tcrNorm(s); if (/^\d+$/.test(t)) return Number(t); return TCR_EXT[t] || 0; }
const TCR_N = '(\\d{1,3}|um|uma|dois|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|quinze|vinte|trinta|quarenta|cinquenta)';

// ------------------------------------------------------------------ colunas ditas na frase
function tcrSepararLista(s) {
  return String(s).split(/\s*(?:,|;|\be\b|\/)\s*/i).map(tcrLimpaNome).filter(Boolean);
}
function tcrColunasDaFrase(t) {
  const m = t.match(/\b(?:colunas?|campos?|cabe[cç]alhos?)\b\s*(?:s[aã]o|:|=)?\s*([^\n]+)/i) || null;
  if (!m) return null;
  let resto = m[1];
  // corta no começo de outro pedido: "com 12 linhas", "e 10 linhas", "para 20 pessoas", "ordenad"
  resto = resto.replace(new RegExp('\\s*(?:,|;|\\be\\b)?\\s*(?:\\bcom\\b|\\bpara\\b|\\bem\\b|\\bde\\b)?\\s*' + TCR_N + '\\s+(?:linhas?|registros?|pessoas?|familias?|participantes?|itens?)\\b[\\s\\S]*$', 'i'), '');
  resto = resto.replace(/\s+(?:e\s+)?(?:sem\s+linhas|vazia|em branco|pronta?)\b[\s\S]*$/i, '');
  const cols = tcrSepararLista(resto).slice(0, TCR_MAX_COLUNAS);
  return cols.length >= 1 ? cols : null;
}
function tcrLinhasDaFrase(t, padrao) {
  const m = t.match(new RegExp('\\b' + TCR_N + '\\s+(?:linhas?|registros?|pessoas?|familias?|participantes?|itens?|alunos?|criancas?|nomes?)\\b', 'i')) || t.match(new RegExp('\\b(?:linhas?|registros?)\\s*(?:=|:)?\\s*(\\d{1,3})\\b', 'i'));
  const n = m ? tcrQuantos(m[1]) : 0;
  return n > 0 ? Math.min(n, TCR_MAX_LINHAS) : padrao;
}

// ------------------------------------------------------------------ dados digitados
function tcrCortarLinha(l, sep) {
  if (sep === '|') return l.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((x) => x.trim());
  if (sep === 'csv') { // vírgula respeitando aspas
    const o = []; let cur = '', asp = false;
    for (let i = 0; i < l.length; i++) { const c = l[i]; if (c === '"') { if (asp && l[i + 1] === '"') { cur += '"'; i++; } else asp = !asp; } else if (c === ',' && !asp) { o.push(cur.trim()); cur = ''; } else cur += c; }
    o.push(cur.trim()); return o;
  }
  return l.split(sep).map((x) => x.trim());
}
function tcrDadosDigitados(texto) {
  const linhas = String(texto == null ? '' : texto).split(/\r?\n/).map((l) => l.replace(/\s+$/, '')).filter((l) => l.trim());
  if (linhas.length < 2) return null;
  // a 1ª linha pode ser a frase do pedido ("crie a tabela:"): descarta se não tem separador e as seguintes têm
  const seps = ['\t', ';', '|', 'csv'];
  let melhor = null;
  for (const sep of seps) {
    for (const ini of [0, 1]) {
      const corpo = linhas.slice(ini);
      if (corpo.length < 2) continue;
      const celulas = corpo.map((l) => tcrCortarLinha(l, sep));
      const n = celulas[0].length;
      if (n < 2) continue;
      const iguais = celulas.filter((c) => c.length === n).length;
      if (iguais >= Math.ceil(celulas.length * 0.8) && (!melhor || corpo.length > melhor.celulas.length || (corpo.length === melhor.celulas.length && ini < melhor.ini))) melhor = { celulas: celulas, n: n, ini: ini, sep: sep };
    }
  }
  if (!melhor) return null;
  const linhas2 = melhor.celulas.map((c) => { const o = c.slice(0, melhor.n); while (o.length < melhor.n) o.push(''); return o; }).filter((c) => c.some((x) => x !== '') && !c.every((x) => /^:?-{2,}:?$/.test(x)));
  if (linhas2.length < 2) return null;
  return { cab: linhas2[0], linhas: linhas2.slice(1) };
}

// ------------------------------------------------------------------ calendário
function tcrMesAno(t, hoje) {
  const h = hoje instanceof Date ? hoje : new Date();
  let mes = h.getMonth(), ano = h.getFullYear();
  const mm = t.match(new RegExp('\\b(' + TCR_MESES.map(tcrNorm).join('|') + ')\\b'));
  if (mm) mes = TCR_MESES.map(tcrNorm).indexOf(mm[1]);
  const aa = t.match(/\b(20\d{2})\b/);
  if (aa) ano = Number(aa[1]);
  else if (mm && mes < h.getMonth() - 6) ano = h.getFullYear();
  const num = t.match(/\b(0?[1-9]|1[0-2])\s*[\/-]\s*(20\d{2})\b/);
  if (num) { mes = Number(num[1]) - 1; ano = Number(num[2]); }
  return { mes: mes, ano: ano };
}
const tcrDiasNoMes = (mes, ano) => new Date(ano, mes + 1, 0).getDate();
const tcr2 = (n) => String(n).padStart(2, '0');

// ------------------------------------------------------------------ modelos
function tcrModeloPresenca(t, o) {
  const n = tcrLinhasDaFrase(t, 20);
  const linhas = []; for (let i = 1; i <= n; i++) linhas.push([String(i), '', '']);
  return { titulo: 'Lista de presença', cab: ['Nº', 'Nome', 'Assinatura'], linhas: linhas, notas: ['A coluna Nome fica em branco para você preencher; o Paulus não guarda nomes.'] };
}
function tcrModeloFrequencia(t, o) {
  const ma = tcrMesAno(t, o.hoje), nd = tcrDiasNoMes(ma.mes, ma.ano);
  const dias = [];
  for (let d = 1; d <= nd; d++) { const w = new Date(ma.ano, ma.mes, d).getDay(); if (w !== 0 && w !== 6) dias.push(tcr2(d)); }
  const n = tcrLinhasDaFrase(t, 15);
  const cab = ['Nº', 'Nome'].concat(dias, ['Faltas']);
  const linhas = []; for (let i = 1; i <= n; i++) linhas.push([String(i), ''].concat(dias.map(() => ''), ['']));
  return { titulo: 'Frequência de ' + TCR_MESES[ma.mes] + ' de ' + ma.ano, cab: cab, linhas: linhas, notas: ['As colunas são os dias úteis do mês (sábados e domingos ficam de fora); feriados você risca.', 'Sugestão de marcação: P = presente, F = falta, J = falta justificada.'] };
}
function tcrModeloCronograma(t) {
  let ini = 7, fim = 17;
  const m = t.match(/\b(\d{1,2})\s*(?:h|horas?|:00)?\s*(?:as|a|ate)\s*(?:as\s*)?(\d{1,2})\s*(?:h|horas?|:00)?\b/);
  if (m && Number(m[1]) < Number(m[2]) && Number(m[2]) <= 23) { ini = Number(m[1]); fim = Number(m[2]); }
  const sab = /\bsabado\b/.test(t);
  const cab = ['Horário', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta'].concat(sab ? ['Sábado'] : []);
  const linhas = []; for (let h = ini; h < fim; h++) linhas.push([tcr2(h) + ':00 – ' + tcr2(h + 1) + ':00'].concat(cab.slice(1).map(() => '')));
  return { titulo: 'Cronograma semanal', cab: cab, linhas: linhas };
}
function tcrModeloCalendario(t, o) {
  const ma = tcrMesAno(t, o.hoje), nd = tcrDiasNoMes(ma.mes, ma.ano), p = new Date(ma.ano, ma.mes, 1).getDay();
  const linhas = []; let atual = new Array(7).fill('');
  for (let d = 1; d <= nd; d++) { const w = (p + d - 1) % 7; atual[w] = String(d); if (w === 6 || d === nd) { linhas.push(atual); atual = new Array(7).fill(''); } }
  return { titulo: 'Calendário de ' + TCR_MESES[ma.mes] + ' de ' + ma.ano, cab: TCR_DIAS.slice(), linhas: linhas, notas: ['Só os dias da semana; feriados e pontos facultativos você marca (o Paulus também calcula prazos em dias úteis com os feriados de Boa Vista e de Roraima: pergunte "prazo de 10 dias úteis").'] };
}
function tcrModeloAtendimentos(t) {
  const n = tcrLinhasDaFrase(t, 15);
  const linhas = []; for (let i = 1; i <= n; i++) linhas.push(['', '', '', '', '', '']);
  return { titulo: 'Controle de atendimentos', cab: ['Data', 'Código do caso', 'Tipo (atendimento, visita, grupo)', 'Técnico(a)', 'Encaminhamento', 'Retorno previsto'], linhas: linhas, notas: ['Use um código do caso em vez do nome da pessoa.'] };
}
function tcrModelo5w2h() {
  return { titulo: 'Plano de ação (5W2H)', cab: ['O quê', 'Por quê', 'Onde', 'Quando', 'Quem', 'Como', 'Quanto custa'], linhas: [['', '', '', '', '', '', ''], ['', '', '', '', '', '', ''], ['', '', '', '', '', '', ''], ['', '', '', '', '', '', ''], ['', '', '', '', '', '', '']] };
}
function tcrModeloOrcamento(t) {
  const n = tcrLinhasDaFrase(t, 10);
  const linhas = []; for (let i = 0; i < n; i++) linhas.push(['', '', '', '', '']);
  return { titulo: 'Orçamento', cab: ['Item', 'Categoria', 'Valor (R$)', 'Vencimento', 'Situação'], linhas: linhas, notas: ['Preencha e peça "some a coluna Valor (R$)" para ter o total. A aba Despesas do Paulus guarda as despesas de verdade.'] };
}
function tcrModeloComparativo(t, o) {
  // os nomes vêm do texto ORIGINAL (com maiúsculas); o normalizado só serve para achar a frase
  const orig = String((o && o.bruto) || t).split(/\n/)[0];
  const m = orig.match(/\b(?:entre|de|dos|das)\s+([^.\n]+?)(?:\s+(?:por|com|em)\s+crit[eé]rios?.*)?$/i);
  const bruto = m ? m[1].replace(/\b(?:um|uma)\s+comparativo\b/i, '') : '';
  const itens = tcrSepararLista(bruto).filter((x) => x.length <= 40).slice(0, 8);
  if (itens.length < 2) return null;
  const nomes = tcrSepararLista((orig.match(/crit[eé]rios?\s*[:=]?\s*([^\n]+)/i) || [, ''])[1]);
  const crit = nomes.length ? nomes : ['', '', '', '', ''];
  return { titulo: 'Comparativo', cab: ['Critério'].concat(itens), linhas: crit.map((c) => [tcrCap(c)].concat(itens.map(() => ''))) };
}
function tcrModeloTabuada(t) {
  const u = t.match(/\btabuada\s+(?:do|da|de)\s+(\d{1,3})\b/);
  if (u) { const k = Number(u[1]); const linhas = []; for (let i = 1; i <= 10; i++) linhas.push([k + ' × ' + i, String(k * i)]); return { titulo: 'Tabuada do ' + k, cab: ['Conta', 'Resultado'], linhas: linhas }; }
  const m = t.match(/\bate\s+(\d{1,2})\b/); const f = Math.min(m ? Number(m[1]) : 10, 20);
  const cab = ['×']; for (let j = 1; j <= f; j++) cab.push(String(j));
  const linhas = []; for (let i = 1; i <= f; i++) { const l = [String(i)]; for (let j = 1; j <= f; j++) l.push(String(i * j)); linhas.push(l); }
  return { titulo: 'Tabela de multiplicação até ' + f, cab: cab, linhas: linhas };
}
function tcrModeloPotencias(t) {
  const r = t.match(/\b(?:de|do)\s+(\d{1,3})\s*(?:a|ate)\s*(\d{1,3})\b/);
  let a = r ? Number(r[1]) : 1, b = r ? Number(r[2]) : 20;
  if (a > b) { const x = a; a = b; b = x; }
  b = Math.min(b, a + 99);
  const q = /\bquadrados?\b/.test(t), c = /\bcubos?\b/.test(t), rq = /\braiz|raizes\b/.test(t);
  const cab = ['n']; if (q || !(c || rq)) cab.push('n²'); if (c || (!q && !rq)) cab.push('n³'); if (rq || (!q && !c)) cab.push('√n');
  const linhas = [];
  for (let n = a; n <= b; n++) { const l = [String(n)]; if (cab.includes('n²')) l.push(String(n * n)); if (cab.includes('n³')) l.push(String(n * n * n)); if (cab.includes('√n')) l.push(tcrFormatar(Math.sqrt(n))); linhas.push(l); }
  return { titulo: 'Quadrados, cubos e raízes de ' + a + ' a ' + b, cab: cab, linhas: linhas };
}

const TCR_MODELOS = [
  [/\b(?:lista|folha|ficha) de presenca\b|\bpresenca\b(?! escolar)/, tcrModeloPresenca],
  [/\bfrequencia\b/, tcrModeloFrequencia],
  [/\b(?:cronograma|horario|grade horaria|agenda) semanal\b|\bgrade (?:de )?horarios?\b|\bhorario semanal\b/, tcrModeloCronograma],
  [/\bcalendario\b/, tcrModeloCalendario],
  [/\bcontrole de (?:atendimentos?|visitas?)\b|\bregistro de atendimentos?\b/, tcrModeloAtendimentos],
  [/\b5w2h\b|\bplano de acao\b/, tcrModelo5w2h],
  [/\borcamento\b|\bcontrole de (?:gastos|despesas)\b|\btabela de (?:gastos|despesas)\b/, tcrModeloOrcamento],
  [/\bcomparativo\b|\bcomparar\b|\bcomparacao entre\b/, tcrModeloComparativo],
  [/\btabuada\b|\btabela de multiplicacao\b/, tcrModeloTabuada],
  [/\b(?:quadrados?|cubos?|raizes? quadradas?)\b/, tcrModeloPotencias]
];

// ------------------------------------------------------------------ pedido de criar
const TCR_FORTE = /\b(?:cri[ae]r?|crie|monte|montar|montem|faca|faz|fazer|gere|gerar|elabore|elaborar|prepare|preparar|construa|construir|desenhe)\b/;
const TCR_FRACO = /\b(?:quero|qro|preciso(?: de)?|me de|me passe|me mande|gostaria de)\b/;
const TCR_OBJETO = /\b(?:tabela|planilha|grade|quadro|lista de presenca|ficha de presenca|folha de presenca|lista de frequencia|folha de frequencia|frequencia (?:mensal|do mes|de [a-z]+)|cronograma semanal|horario semanal|calendario (?:do mes|mensal|de [a-z]+)|tabuada|comparativo|orcamento|5w2h|plano de acao|controle de atendimentos?|controle de visitas?|quadrados? de|cubos? de)\b/;
// frase que já começa pelo nome do modelo ("lista de presença para 25 pessoas", "tabuada do 7"): é pedido mesmo sem verbo
const TCR_COMECO = /^(?:por favor )?(?:uma?\s+|o\s+|a\s+)?(?:tabela|planilha|(?:lista|folha|ficha) de (?:presenca|frequencia)|cronograma semanal|horario semanal|tabuada|controle de (?:atendimentos?|visitas?)|plano de acao|5w2h|comparativo entre|quadrados? de|cubos? de)\b/;
const TCR_PERGUNTA = /^(?:qual|quais|quanto|quantos|quantas|como|o que|oque|quando|por que|porque|onde|quem|existe|tem|ha)\b/;
// assuntos do Bolsa Família e do CadÚnico: "calendário de março", "frequência de abril" aí são perguntas sobre o programa, não pedido de modelo
const TCR_ASSUNTO = /\b(?:bolsa familia|pbf|bpc|nis|cadunico|cad unico|beneficio|pagamento|condicionalidades?|sicon|decreto|portaria|lei\b|salario|inss)\b/;

export function tabelaCriarEhPedido(texto) {
  const t = tcrNorm(texto);
  if (!t || t.length > 4000) return false;
  if (TCR_PERGUNTA.test(t)) return false;
  const verbo = TCR_FORTE.test(t) || (TCR_FRACO.test(t) && /\b(?:tabela|planilha)\b/.test(t)) || TCR_COMECO.test(t);
  return verbo && TCR_OBJETO.test(t);
}

// ------------------------------------------------------------------ ajustes na última tabela
function tcrAcharColuna(cab, nome) {
  const n = tcrNorm(tcrLimpaNome(nome)); if (!n) return -1;
  let i = cab.findIndex((c) => tcrNorm(c) === n);
  if (i < 0) i = cab.findIndex((c) => tcrNorm(c).startsWith(n));
  if (i < 0) i = cab.findIndex((c) => tcrNorm(c).includes(n));
  return i;
}
function tcrCopia(u) { return { titulo: u.titulo, cab: u.cab.slice(), linhas: u.linhas.map((l) => l.slice()) }; }

function tcrAjustar(texto, u) {
  if (!u || !Array.isArray(u.cab) || !Array.isArray(u.linhas)) return null;
  const t = tcrNorm(texto).replace(/\bpor favor\b/g, '').replace(/[.!?]+$/, '').trim();
  const tab = tcrCopia(u);
  let msg = '';
  let m;

  // mais N linhas
  if ((m = t.match(new RegExp('\\b(?:mais|adicione|acrescente|coloque|inclua|ponha|insira)\\s+' + TCR_N + '\\s+linhas?(?:\\s+(?:a mais|no final|em branco|vazias?))?$')))) {
    const n = Math.min(tcrQuantos(m[1]) || 1, 200); for (let i = 0; i < n; i++) tab.linhas.push(tab.cab.map(() => '')); msg = 'Acrescentei ' + n + (n === 1 ? ' linha em branco.' : ' linhas em branco.');
  } else if (/^(?:mais uma linha|adicione uma linha|acrescente uma linha|uma linha a mais|nova linha)$/.test(t)) {
    tab.linhas.push(tab.cab.map(() => '')); msg = 'Acrescentei uma linha em branco.';
  // adicionar coluna(s)
  } else if ((m = texto.match(/\b(?:adicione|acrescente|coloque|inclua|ponha|insira|crie|mais uma?)\s+(?:a\s+|as\s+|uma\s+|duas\s+|mais\s+)?(?:nova\s+)?colunas?\s*(?:chamada|chamadas|com o nome|de nome|:)?\s*(?:de\s+)?([^\n]+?)\s*[.!?]*$/i))) {
    const nomes = tcrSepararLista(m[1].replace(/\b(?:no final|na frente|no comeco|no inicio)\b.*$/i, '')).filter((x) => x.length <= 60);
    if (!nomes.length) return null;
    const inicio = /\b(?:na frente|no comeco|no inicio|primeira)\b/i.test(tcrNorm(texto));
    nomes.forEach((nm) => { if (tab.cab.length >= TCR_MAX_COLUNAS) return; if (inicio) { tab.cab.unshift(tcrCap(nm)); tab.linhas.forEach((l) => l.unshift('')); } else { tab.cab.push(tcrCap(nm)); tab.linhas.forEach((l) => l.push('')); } });
    msg = 'Acrescentei ' + (nomes.length === 1 ? 'a coluna **' + tcrCap(nomes[0]) + '**.' : 'as colunas ' + nomes.map((x) => '**' + tcrCap(x) + '**').join(', ') + '.');
  // remover coluna
  } else if ((m = texto.match(/\b(?:remova|remove|tire|apague|exclua|delete|retire)\s+(?:a\s+)?colunas?\s+(?:chamada\s+)?([^\n]+?)\s*[.!?]*$/i))) {
    const i = tcrAcharColuna(tab.cab, m[1]);
    if (i < 0) return { erro: 'Não achei a coluna "' + tcrLimpaNome(m[1]) + '". As colunas são: ' + tab.cab.join(', ') + '.' };
    if (tab.cab.length <= 1) return { erro: 'A tabela precisa ter ao menos uma coluna.' };
    msg = 'Tirei a coluna **' + tab.cab[i] + '**.'; tab.cab.splice(i, 1); tab.linhas.forEach((l) => l.splice(i, 1));
  // remover linha N
  } else if ((m = t.match(/\b(?:remova|remove|tire|apague|exclua|delete|retire)\s+(?:a\s+)?linha\s+(\d{1,3})$/))) {
    const k = Number(m[1]);
    if (k < 1 || k > tab.linhas.length) return { erro: 'A tabela tem ' + tab.linhas.length + ' linhas; não existe a linha ' + k + '.' };
    tab.linhas.splice(k - 1, 1); msg = 'Tirei a linha ' + k + '.';
  // renomear coluna
  } else if ((m = texto.match(/\b(?:renomeie|renomear|troque o nome d[ae]|mude o nome d[ae]|chame)\s+(?:a\s+)?coluna\s+(.+?)\s+(?:para|de|como|por)\s+(.+?)\s*[.!?]*$/i))) {
    const i = tcrAcharColuna(tab.cab, m[1]); const novo = tcrLimpaNome(m[2]);
    if (i < 0) return { erro: 'Não achei a coluna "' + tcrLimpaNome(m[1]) + '". As colunas são: ' + tab.cab.join(', ') + '.' };
    if (!novo) return null;
    msg = 'A coluna **' + tab.cab[i] + '** agora se chama **' + novo + '**.'; tab.cab[i] = novo;
  // título
  } else if ((m = texto.match(/^\s*(?:titulo|título|chame (?:a )?tabela de|nome da tabela)\s*(?:[:=]|de|como)?\s*(.+?)\s*[.!?]*$/i)) || (m = texto.match(/^\s*(?:renomeie|chame|intitule|d[eê] (?:o )?(?:titulo|nome))\s+(?:a\s+)?tabela\s+(?:de|como|para|chamada)?\s*(.+?)\s*[.!?]*$/i))) {
    tab.titulo = tcrCap(tcrLimpaNome(m[1])).slice(0, 80); msg = 'Título: **' + tab.titulo + '**.';
  // ordenar
  } else if ((m = texto.match(/\b(?:ordene|ordenar|organize|classifique|ordem)\s+(?:a tabela\s+)?(?:por|pela|pelo|pelas|pelos)\s+(?:coluna\s+)?(.+?)\s*[.!?]*$/i))) {
    let nome = m[1], desc = /\b(?:decrescente|do maior (?:para|ao|pro) menor|de z a a|ordem inversa|desc)\b/i.test(nome);
    nome = nome.replace(/\b(?:em ordem )?(?:decrescente|crescente|do maior (?:para|ao|pro) menor|do menor (?:para|ao|pro) maior|de a a z|de z a a|ordem inversa|desc|asc)\b/gi, '').replace(/\s+(?:e|em|na)\s*$/i, '');
    const i = tcrAcharColuna(tab.cab, nome);
    if (i < 0) return { erro: 'Não achei a coluna "' + tcrLimpaNome(nome) + '". As colunas são: ' + tab.cab.join(', ') + '.' };
    const nums = tab.linhas.map((l) => tcrNumero(l[i]));
    const todosNum = tab.linhas.every((l, k) => String(l[i]).trim() === '' || nums[k] !== null);
    const vazios = (l) => String(l[i] == null ? '' : l[i]).trim() === '';
    const idx = tab.linhas.map((l, k) => k);
    idx.sort((a, b) => {
      const va = tab.linhas[a], vb = tab.linhas[b];
      if (vazios(va) !== vazios(vb)) return vazios(va) ? 1 : -1;
      let c = todosNum ? (nums[a] || 0) - (nums[b] || 0) : String(va[i]).localeCompare(String(vb[i]), 'pt-BR', { numeric: true, sensitivity: 'base' });
      if (desc) c = -c; return c || a - b;
    });
    tab.linhas = idx.map((k) => tab.linhas[k]); msg = 'Ordenei por **' + tab.cab[i] + '** (' + (todosNum ? (desc ? 'do maior para o menor' : 'do menor para o maior') : (desc ? 'de Z a A' : 'de A a Z')) + ').';
  // somar
  } else if ((m = texto.match(/\b(?:some|somar|total(?:ize)?|totalizar|calcule o total d[ae]|soma d[ae])\s+(?:a\s+|as\s+)?(?:coluna\s+)?(.+?)?\s*[.!?]*$/i)) && /\b(?:some|somar|total|soma)\b/i.test(tcrNorm(texto)) && !/\b(?:linhas?|colunas?)\s+(?:e|por)\s+(?:linhas?|colunas?)\b/.test(t)) {
    const alvo = (m[1] || '').trim(); let cols = [];
    if (alvo && !/^(?:tudo|tabela|a tabela|tudo isso|colunas?|todas as colunas)$/i.test(tcrNorm(alvo))) { const i = tcrAcharColuna(tab.cab, alvo); if (i < 0) return { erro: 'Não achei a coluna "' + tcrLimpaNome(alvo) + '". As colunas são: ' + tab.cab.join(', ') + '.' }; cols = [i]; }
    else cols = tab.cab.map((_, i) => i).filter((i) => { const vs = tab.linhas.map((l) => String(l[i]).trim()).filter(Boolean); return vs.length > 0 && vs.every((v) => tcrNumero(v) !== null) && !/^(?:n|no|nº|n°|numero|#)$/.test(tcrNorm(tab.cab[i])); });
    if (!cols.length) return { erro: 'Não achei coluna de números para somar. Preencha os valores (ex.: 12,50) e peça de novo.' };
    const total = tab.cab.map(() => ''); let primeiraTexto = tab.cab.findIndex((_, i) => !cols.includes(i)); if (primeiraTexto < 0) primeiraTexto = 0;
    const partes = [];
    cols.forEach((i) => { let s = 0, n = 0; tab.linhas.forEach((l) => { const v = tcrNumero(l[i]); if (v !== null) { s += v; n++; } }); total[i] = tcrFormatar(s); partes.push('**' + tab.cab[i] + '**: ' + tcrFormatar(s) + ' (' + n + ' valores)'); });
    if (total[primeiraTexto] === '') total[primeiraTexto] = 'Total';
    const ultima = tab.linhas[tab.linhas.length - 1];
    if (ultima && String(ultima[primeiraTexto]).trim().toLowerCase() === 'total') tab.linhas.pop();
    tab.linhas.push(total); msg = 'Somei ' + partes.join('; ') + '.';
  // numerar
  } else if (/^(?:numere|enumere|numerar) (?:as )?linhas$|^coloque numeracao$|^adicione numeracao$|^com numeracao$/.test(t)) {
    if (tab.cab.length >= TCR_MAX_COLUNAS) return null;
    tab.cab.unshift('Nº'); tab.linhas.forEach((l, k) => l.unshift(String(k + 1))); msg = 'Numerei as linhas (coluna **Nº**).';
  // transpor
  } else if (/\b(?:transponha|transpor|inverta (?:as )?linhas e (?:as )?colunas|troque (?:as )?linhas (?:por|e) (?:as )?colunas|linhas viram colunas)\b/.test(t)) {
    const todas = [tab.cab].concat(tab.linhas); const nc = todas.length, nl = tab.cab.length;
    if (nc > TCR_MAX_COLUNAS) return { erro: 'Transpor daria ' + nc + ' colunas; o limite é ' + TCR_MAX_COLUNAS + '. Tire linhas antes.' };
    const novas = []; for (let j = 0; j < nl; j++) novas.push(todas.map((l) => l[j] == null ? '' : l[j]));
    tab.cab = novas[0]; tab.linhas = novas.slice(1); msg = 'Troquei linhas por colunas.';
  } else return null;
  return { tab: tab, msg: msg };
}

// ------------------------------------------------------------------ entrada
export function tabelaCriarResponder(texto, opcoes) {
  const o = opcoes || {};
  const bruto = String(texto == null ? '' : texto);
  if (!bruto.trim() || bruto.length > 20000) return null;
  const t = tcrNorm(bruto.split(/\n/)[0] + ' ' + bruto.split(/\n/).slice(1).join(' ').slice(0, 600));

  // 1) ajustes na última tabela (só com uma tabela criada antes)
  if (o.ultima && bruto.length <= 400 && !tabelaCriarEhPedido(bruto)) {
    const aj = tcrAjustar(bruto, o.ultima);
    if (aj && aj.erro) return { tipo: 'tabela', texto: aj.erro, sensivel: true, fontes: [], avisos: [TCR_AVISO], pergunta: '', docs: [], tabelaCriada: o.ultima };
    if (aj) return tcrResposta(aj.tab, aj.msg, []);
  }

  if (!tabelaCriarEhPedido(bruto)) return null;
  const temLinhas = bruto.indexOf('\n') >= 0;

  // 2) dados digitados: a tabela já vem escrita
  if (bruto.indexOf('\n') >= 0) {
    const d = tcrDadosDigitados(bruto);
    if (d) {
      const tit = (bruto.match(/\b(?:titulo|nome)\s*[:=]\s*([^\n]+)/i) || [, ''])[1];
      const cab = d.cab.map((c, i) => tcrLimpaNome(c) || 'Coluna ' + (i + 1)).slice(0, TCR_MAX_COLUNAS);
      return tcrResposta({ titulo: tcrCap(tcrLimpaNome(tit)) || 'Tabela', cab: cab, linhas: d.linhas.slice(0, TCR_MAX_LINHAS) }, 'Montei a tabela com o que você digitou (' + d.linhas.length + (d.linhas.length === 1 ? ' linha' : ' linhas') + ').', []);
    }
  }

  // 3) colunas ditas na frase
  const cols = tcrColunasDaFrase(bruto);
  const modelo = TCR_ASSUNTO.test(t) ? null : TCR_MODELOS.find((m) => m[0].test(t));
  // "com 5 colunas" sem dizer os nomes: colunas numeradas, que a pessoa renomeia depois ("renomeie a coluna Coluna 1 para Item")
  let colsN = null;
  if (!(cols && cols.length) || /^\d+$/.test(tcrNorm(cols[0]))) { const mc = t.match(new RegExp('\\b' + TCR_N + '\\s+colunas?\\b')); const nc = mc ? Math.min(tcrQuantos(mc[1]), TCR_MAX_COLUNAS) : 0; if (nc >= 1 && !/\bcomparativo\b/.test(t)) { colsN = []; for (let i = 1; i <= nc; i++) colsN.push('Coluna ' + i); } }
  if (colsN) {
    const n = tcrLinhasDaFrase(t, 10);
    const linhas = []; for (let i = 0; i < n; i++) linhas.push(colsN.map(() => ''));
    const nome = (bruto.match(/\b(?:de|sobre|para)\s+([a-zA-ZÀ-ú ]{3,40}?)\s+com\s+(?:\d+|uma?|duas?|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez)\s+colunas?\b/i) || [, ''])[1];
    return tcrResposta({ titulo: tcrCap(tcrLimpaNome(nome)) || 'Tabela', cab: colsN, linhas: linhas }, 'Montei a tabela com ' + colsN.length + (colsN.length === 1 ? ' coluna' : ' colunas') + ' em branco; diga os nomes que eu renomeio.', []);
  }
  // colunas ditas vencem o modelo; modelo vale quando a pessoa não listou colunas
  if (cols && cols.length >= 1 && !(modelo && /\bcomparativo\b/.test(t))) {
    const n = tcrLinhasDaFrase(t, 10);
    const linhas = []; for (let i = 0; i < n; i++) linhas.push(cols.map(() => ''));
    const nome = (bruto.match(/\b(?:de|sobre|para)\s+([a-zA-ZÀ-ú ]{3,40}?)\s+com\s+(?:as\s+)?colunas?\b/i) || [, ''])[1];
    return tcrResposta({ titulo: tcrCap(tcrLimpaNome(nome)) || 'Tabela', cab: cols.map(tcrCap), linhas: linhas }, 'Montei a tabela em branco, pronta para preencher.', []);
  }
  if (modelo) {
    let tab = null; try { tab = modelo[1](t, Object.assign({}, o, { bruto: bruto })); } catch (e) { tab = null; }
    if (tab) return tcrResposta(tab, 'Montei o modelo no aparelho.', tab.notas || []);
  }
  // pediu tabela mas não disse o que tem nela: só pergunta quando o pedido é genérico e não há tabela anexada (com tabela anexada, o agrupamento do Paulus cuida do pedido)
  if (o.temDocumento || TCR_ASSUNTO.test(t) || !/^(?:por favor )?(?:(?:cri[ae]r?|crie|monte|montar|faca|fazer|gere|gerar|elabore|prepare)\s+|quero\s+|preciso de\s+)?(?:uma?\s+|a\s+)?(?:nova\s+)?(?:tabela|planilha)(?:\s+(?:simples|em branco|vazia|para mim|nova))?(?:\s+por favor)?$/.test(t)) return null;
  return {
    tipo: 'tabela', sensivel: true, fontes: [], avisos: [TCR_AVISO], pergunta: '', docs: [],
    texto: 'Posso montar a tabela aqui no aparelho. Diga o que ela tem, por exemplo:\n\n- "crie uma tabela com as colunas Item, Valor e Data com 12 linhas"\n- "lista de presença para 25 pessoas"\n- "frequência de março de 2026"\n- "cronograma semanal das 8 às 18"\n- "calendário de abril"\n- "controle de atendimentos"\n- "plano de ação 5W2H"\n- "orçamento" · "comparativo entre Argo, Anona e Umbrella"\n- "tabuada do 7" · "quadrados de 1 a 20"\n\nOu digite os dados, uma linha por registro, com ponto e vírgula entre as colunas, depois de "crie a tabela:".'
  };
}
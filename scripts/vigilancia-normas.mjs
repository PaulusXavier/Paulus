// Alerta de atualização de normas (Bolsa Família e CadÚnico). Roda toda semana no GitHub Actions (job "vigiar" de pages.yml).
//
// O que confere:
//   1. valores: os R$ do Decreto nº 12.064/2024 (texto compilado do Planalto) e do Decreto nº 13.120/2026 ainda aparecem lá
//      como a base do Paulus diz (164, 691, 173, 58 e a linha de 218). Se um valor some do texto oficial, alguém mudou a norma.
//   2. atos novos: as listas de portarias do MDS e a de legislação do CadÚnico trazem algum ato de 2026 em diante que a base
//      não cita e que fala de Bolsa Família ou CadÚnico (ou que veio sem ementa, e por isso precisa de olho humano).
//   3. fonte fora do ar ou ilegível: aparece no relatório como "não verificado". Silêncio nunca é lido como "nada mudou".
// Só lê e relata. NÃO altera a base: quem confere o texto oficial e atualiza o documento (e a data de vigência) é a pessoa.
//
// Uso:  node scripts/vigilancia-normas.mjs [--saida vigilancia-relatorio.md] [--fixtures pasta]
//   --fixtures pasta   lê <id-da-fonte>.html da pasta em vez de abrir a internet (testes e ensaio)
// Com GITHUB_OUTPUT definido, escreve alerta=true|false e titulo=... para o passo seguinte do workflow abrir a issue.

import { readFileSync, writeFileSync, existsSync, appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { montarBase } from './build-knowledge.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
export const ARQUIVO_VIGILANCIA = join(RAIZ, 'knowledge', 'vigilancia.json');

const MESES = { janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12 };
const semAcento = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// ------------------------------------------------------------------ texto da página

// HTML (ou Markdown, que é o que alguns leitores devolvem) -> texto sem script, estilo nem marcação. As quebras de bloco
// (título, parágrafo, item de lista, <br>) viram quebra de linha, para a lista de atos ser lida linha a linha.
export function textoDaPagina(bruto) {
  return String(bruto == null ? '' : bruto)
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/?(?:h[1-6]|p|div|li|ul|ol|tr|br|section|article|header|footer|nav)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ').replace(/&ordm;|&#186;/g, 'º').replace(/&amp;/g, '&')
    .replace(/[ \t\f\v\r]+/g, ' ')
    .replace(/ ?\n[ \n]*/g, '\n')
    .trim();
}

// ------------------------------------------------------------------ atos (portarias)

// "PORTARIA MDS Nº 1.221, de 16 DE OUTUBRO DE 2026", "Portaria MDS 1.145 de 29 de Dezembro de 2025",
// "Portaria Interministerial MDS/MS Nº 25, de 1º de Setembro de 2023", "Portaria MDS nº 1.058/2025".
const RE_ATO = /\b(?:PORTARIA|Portaria)(?:\s+(Interministerial|INTERMINISTERIAL|Conjunta|CONJUNTA))?(?:\s+([A-ZÇ]{2,}(?:\/[A-ZÇ]{2,})*))?\s*(?:[Nn][º°o]\.?\s*)?(\d{1,3}(?:\.\d{3})?)\s*(?:,?\s*(?:de|DE)\s+(\d{1,2})[º°]?\s+(?:de|DE)\s+([A-Za-zçÇ]+)\s+(?:de|DE)\s+(\d{4})|\/\s*(\d{4}))/g;

function chaveDoAto(tipo, org, numero, ano) {
  const k = /^inter/i.test(tipo || '') ? 'interministerial' : /^conj/i.test(tipo || '') ? 'conjunta' : 'portaria';
  return k + '|' + String(org || '').toLowerCase() + '|' + Number(String(numero).replace(/\./g, '')) + '/' + ano;
}

// Todos os atos citados num texto: [{ chave, titulo, numero, ano, data (AAAA-MM-DD ou ''), inicio, fim }]
export function atosCitados(texto) {
  const t = String(texto == null ? '' : texto);
  const saida = [];
  let m;
  RE_ATO.lastIndex = 0;
  while ((m = RE_ATO.exec(t))) {
    const ano = m[6] || m[7];
    if (!ano) continue;
    let data = '';
    if (m[4] && m[5] && MESES[semAcento(m[5]).toLowerCase()]) data = ano + '-' + ('0' + MESES[semAcento(m[5]).toLowerCase()]).slice(-2) + '-' + ('0' + m[4]).slice(-2);
    saida.push({ chave: chaveDoAto(m[1], m[2], m[3], ano), titulo: m[0].replace(/\s+/g, ' ').trim(), numero: Number(m[3].replace(/\./g, '')), ano: Number(ano), data: data, inicio: m.index, fim: m.index + m[0].length });
  }
  return saida;
}

// Atos de uma página de lista. Só vale como item da lista o título que COMEÇA a linha (depois de "#", "[" ou espaço):
// uma portaria citada no meio da ementa ("Altera a Portaria MDS nº 1.145...") não é item. A ementa são as linhas seguintes,
// até o "publicado em" ou o título seguinte.
export function atosDaLista(texto) {
  const linhas = textoDaPagina(texto).split('\n');
  const vistos = new Set();
  const saida = [];
  const titulo = function (linha) { const a = atosCitados(linha)[0]; return a && /^[#>\s\[\-*]*$/.test(linha.slice(0, a.inicio)) ? a : null; };
  for (let i = 0; i < linhas.length; i++) {
    const a = titulo(linhas[i]);
    if (!a || vistos.has(a.chave)) continue;
    vistos.add(a.chave);
    const ementa = [];
    for (let j = i + 1; j < linhas.length && j <= i + 6; j++) {
      if (/^\s*publicado\b/i.test(linhas[j]) || titulo(linhas[j])) break;
      ementa.push(linhas[j]);
    }
    saida.push({ chave: a.chave, titulo: a.titulo, data: a.data, ano: a.ano, ementa: ementa.join(' ').replace(/\]\([^)]*\)/g, ' ').replace(/[#\[\]]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 700) });
  }
  return saida;
}

// Chaves dos atos que a base já cita (em qualquer trecho de qualquer documento).
export function atosConhecidosDaBase(base) {
  const s = new Set();
  for (const t of base) for (const a of atosCitados(t.texto + ' ' + (t.norma || '') + ' ' + (t.referencia || ''))) s.add(a.chave);
  return s;
}

const RE_RELEVANTE = /bols[ao]\s+fam|cad[uú]nico|cadastro\s+[uú]nico|condicionalidade|presta[cç][aã]o\s+continuada|\bBPC\b|14\.601|15\.077|\bPBF\b|renda\s+de\s+cidadania|primeira\s+inf[aâ]ncia|g[aá]s\s+do\s+povo|aux[ií]lio\s+g[aá]s/i;

// Atos da lista que a base não conhece e merecem conferência. ignorarAntesDe (AAAA-MM-DD) corta o que é antigo demais;
// vistos = chaves que a pessoa já avaliou e decidiu não incluir.
export function atosParaConferir(atos, conhecidos, opcoes) {
  const o = opcoes || {};
  const vistos = new Set((o.vistos || []).map(String));
  return atos.filter(function (a) {
    if (conhecidos.has(a.chave) || vistos.has(a.chave)) return false;
    if (o.ignorarAntesDe && (a.data ? a.data < o.ignorarAntesDe : a.ano < Number(String(o.ignorarAntesDe).slice(0, 4)))) return false;
    const relevante = RE_RELEVANTE.test(a.titulo + ' ' + a.ementa);
    a.motivo = relevante ? 'trata de Bolsa Família, CadÚnico ou benefícios' : (a.ementa ? '' : 'sem ementa na lista: abra o ato e veja se interessa');
    return !!a.motivo;
  });
}

// ------------------------------------------------------------------ valores

// 'ok' (o valor aparece no texto oficial), 'mudou' (sumiu: alguém mudou a norma ou a página mudou de forma) ou 'nao-verificado' (nenhuma fonte legível).
export function conferirValor(valor, textosPorFonte) {
  const re = new RegExp(valor.padrao);
  let lidas = 0;
  const onde = [];
  for (const id of valor.fontes) {
    const t = textosPorFonte[id];
    if (typeof t !== 'string' || t.length < 200) continue;   // página vazia ou bloqueada não prova nada
    lidas++;
    if (re.test(t)) onde.push(id);
  }
  if (!lidas) return { id: valor.id, resultado: 'nao-verificado', fontesLidas: 0, fontesComValor: [] };
  return { id: valor.id, resultado: onde.length ? 'ok' : 'mudou', fontesLidas: lidas, fontesComValor: onde };
}

// ------------------------------------------------------------------ execução e relatório

function ptData(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }

// config: conteúdo de vigilancia.json; obter(fonte) -> Promise<string> (texto bruto da página; lança erro se não deu).
export async function executar(config, base, obter, hoje) {
  const conhecidos = atosConhecidosDaBase(base);
  const textos = {}, falhas = {}, listas = {};
  for (const f of config.fontes) {
    try {
      const bruto = await obter(f);
      const txt = textoDaPagina(bruto);
      if (txt.length < 200) throw new Error('página vazia ou bloqueada');
      textos[f.id] = txt;
      if (f.tipo === 'atos') listas[f.id] = atosDaLista(bruto);
    } catch (e) { falhas[f.id] = String((e && e.message) || e).slice(0, 120); }
  }
  const valores = config.valores.map(function (v) { return Object.assign({ rotulo: v.rotulo, esperado: v.esperado }, conferirValor(v, textos)); });
  const novos = [], vistosAgora = new Set();
  for (const f of config.fontes.filter(x => x.tipo === 'atos')) {
    for (const a of atosParaConferir(listas[f.id] || [], conhecidos, { ignorarAntesDe: config.ignorarAntesDe, vistos: config.vistos })) {
      if (vistosAgora.has(a.chave)) continue;
      vistosAgora.add(a.chave);
      novos.push(Object.assign({ fonte: f.rotulo }, a));
    }
  }
  novos.sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  const semLeitura = config.fontes.filter(f => falhas[f.id]);
  // Sem conseguir conferir nenhum valor (ou sem ler fonte alguma) também é alerta: silêncio nunca vale como "nada mudou".
  const semValores = valores.length > 0 && valores.every(v => v.resultado === 'nao-verificado');
  const pendencias = novos.length + valores.filter(v => v.resultado === 'mudou').length;
  const alerta = pendencias > 0 || semValores || semLeitura.length === config.fontes.length;
  const titulo = !alerta ? ''
    : pendencias ? 'Normas: ' + pendencias + ' ponto(s) para conferir (' + ptData(hoje) + ')'
    : semLeitura.length === config.fontes.length ? 'Normas: não consegui ler nenhuma fonte oficial (' + ptData(hoje) + ')'
    : 'Normas: não consegui conferir os valores (' + ptData(hoje) + ')';
  return { alerta: alerta, titulo: titulo, valores: valores, novos: novos, falhas: falhas, semLeitura: semLeitura, texto: montarRelatorio(config, { valores, novos, falhas, semLeitura, hoje, alerta }) };
}

export function montarRelatorio(config, r) {
  const L = [];
  L.push('# Vigilância das normas: ' + ptData(r.hoje));
  L.push('');
  L.push(r.alerta ? 'Há pontos para conferir ou fontes que não consegui ler. Este relatório só lê as fontes oficiais; nada na base foi alterado.' : 'Sem mudança: os valores conferem e não há ato novo de Bolsa Família ou CadÚnico fora da base.');
  const mudou = r.valores.filter(v => v.resultado === 'mudou');
  if (mudou.length) {
    L.push('', '## Valores que não aparecem mais no texto oficial', '');
    for (const v of mudou) L.push('- **' + v.rotulo + '**: a base diz ' + v.esperado + ', mas o texto oficial lido não traz esse valor. Confira se a norma mudou.');
    L.push('', 'Se mudou: atualize os documentos ' + config.documentos.map(d => '`' + d + '`').join(', ') + ', ajuste `vigencia:` (data em que o novo valor passa a valer) e rode `npm test`.');
  }
  if (r.novos.length) {
    L.push('', '## Atos que a base não cita', '');
    for (const a of r.novos) L.push('- **' + a.titulo + '**' + (a.data ? ' (' + ptData(a.data) + ')' : '') + ' — ' + a.motivo + '. Fonte: ' + a.fonte + (a.ementa ? '. Ementa: ' + a.ementa.slice(0, 280) : ''));
    L.push('', 'Para cada um: traga o texto (`docs/CONHECIMENTO.md`) e preencha `vigencia:`; se não interessa, ponha a chave em `vistos` de `knowledge/vigilancia.json`:', '');
    for (const a of r.novos) L.push('- `' + a.chave + '`');
  }
  const ok = r.valores.filter(v => v.resultado === 'ok');
  if (ok.length) L.push('', '## Valores conferidos', '', ...ok.map(v => '- ' + v.rotulo + ': ' + v.esperado + ' (' + v.fontesComValor.join(', ') + ')'));
  const nv = r.valores.filter(v => v.resultado === 'nao-verificado');
  if (nv.length || r.semLeitura.length) {
    L.push('', '## Não verificado', '');
    for (const f of config.fontes.filter(x => r.falhas[x.id])) L.push('- ' + f.rotulo + ': não consegui ler (' + r.falhas[f.id] + '). ' + f.url);
    for (const v of nv) L.push('- ' + v.rotulo + ': nenhuma fonte legível.');
    L.push('', 'Não ter lido não significa que nada mudou.');
  }
  L.push('', '---', 'Gerado por `scripts/vigilancia-normas.mjs`. A busca é por padrões de texto: uma página reformulada pode gerar falso alarme, e um ato com título fora do padrão pode passar. Confira sempre no texto oficial.');
  return L.join('\n') + '\n';
}

// ------------------------------------------------------------------ linha de comando

async function principal() {
  const args = process.argv.slice(2);
  const pega = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : ''; };
  const saida = pega('--saida') || 'vigilancia-relatorio.md';
  const fixtures = pega('--fixtures');
  let config;
  try { config = JSON.parse(readFileSync(ARQUIVO_VIGILANCIA, 'utf8')); } catch (e) { console.error('Não consegui ler knowledge/vigilancia.json: ' + e.message); process.exit(2); }
  const obter = fixtures
    ? async f => { const c = join(fixtures, f.id + '.html'); if (!existsSync(c)) throw new Error('sem arquivo de ensaio'); return readFileSync(c, 'utf8'); }
    : async f => {
      const r = await fetch(f.url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; paulus-vigilancia/1.0)', 'Accept-Language': 'pt-BR' }, signal: AbortSignal.timeout(30000), redirect: 'follow' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.text();
    };
  const hoje = new Date().toISOString().slice(0, 10);
  const r = await executar(config, montarBase(), obter, hoje);
  writeFileSync(saida, r.texto);
  console.log(r.texto);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, 'alerta=' + r.alerta + '\ntitulo=' + r.titulo.replace(/[\r\n]/g, ' ') + '\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) principal();

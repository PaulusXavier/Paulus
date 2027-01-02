// Boa Vista no aparelho: o Paulus responde perguntas sobre a cidade SEM IA, SEM REDE e SEM gastar cota, com o que o próprio app traz.
//
//   respostaDeBoaVista(pergunta, ctx)   -> { texto, fontes, avisos, via, ... } ou null (aí a pergunta segue o fluxo normal, que termina na IA)
//   bvResumoDoQueSei(ctx)               -> { unidades, bairros, lugares, trechos, roteiros, fichasDoApp, ... } (o que foi aprendido; usado nos testes e no "o que você sabe")
//   bvAprenderDoApp(extras)             -> normaliza o que o app anfitrião passou (pontos, bairros, ruas, fichas), para somar ao que já vem embutido
//
// ctx = { base, extras }
//   base    lista de trechos da base de normas (a mesma de estado.base). Entram só os de Boa Vista: documentos da cidade, o diretório do Argo e
//           qualquer trecho cujo título ou referência cite Boa Vista.
//   extras  o que o app anfitrião passou em Paulus.init / perguntar: { pontos, lugares, bairros, ruas, fichas } (público; nunca dado de família). Soma-se ao embutido.
//
// De onde vem o que ele sabe (tudo já dentro do repositório): diretório de unidades (shared/diretorio-boa-vista.mjs e as fichas com telefone e horário da base),
// contagem por bairro (mapa colaborativo), territórios (Conselho Tutelar, Distrito Policial, CAPS/UBS, equipe do CRAS), avenidas, pontes, rios, igarapés e
// praças com os bairros por onde passam (shared/boa-vista-dados.mjs, gerado por scripts/gerar-boa-vista-saber.mjs), fatos das habilidades de Boa Vista e os
// trechos da base sobre geografia, história, economia, transporte e o diagnóstico socioterritorial.
//
// Regra de ouro (a mesma de resposta-local.mjs): na dúvida devolve null e a pergunta segue para a IA. Nada aqui interpreta caso, dá parecer, completa
// número que a fonte não traz nem escolhe endereço de residência. O texto sai da fonte, com a fonte citada e o aviso de que pode estar desatualizada.
//
// Os nomes têm prefixo bv/BV porque o arquivo do navegador junta todos os módulos num só escopo (scripts/build.mjs).
import { normalizar, criarIndice, buscarFontes, fonteDe } from './busca.mjs';
import { DIRETORIO_BOA_VISTA } from './diretorio-boa-vista.mjs';
import { MAPA_BAIRROS } from './mapa-bairros.mjs';
import { MAPA_BAIRROS_GEO } from './mapa-bairros-geo.mjs';
import { BV_LUGARES, BV_LUGARES_META, BV_ROTEIROS } from './boa-vista-dados.mjs';
import { territoriosCT } from './territorio-ct.mjs';
import { distritosPoliciais } from './distrito-policial.mjs';
import { territoriosSaudeMental, respostaDeSaudeMentalTerritorio } from './saude-mental-territorio.mjs';
import { respostaDeContagem, respostaDeUnidade, respostaDeFatoBoaVista, RE_TEMA_SENSIVEL, RE_PEDE_MAIS } from './resposta-local.mjs';
import { responderPorExtracao } from './resposta-extrativa.mjs';
import { geoPrepararLugares } from './geo.mjs';

const BV_AVISO_LOCAL = 'Resposta feita neste aparelho, sem IA e sem rede, com o que o Paulus traz sobre Boa Vista. Pode estar desatualizada ou incompleta: confirme antes de usar em atendimento.';
const BV_MAX_PALAVRAS = 40;

// ------------------------------------------------------------------ o que é pergunta de Boa Vista (e o que NÃO deve ser respondido aqui)

const BV_RE_BOA_VISTA = /\b(?:boa vista|bv)\b/;
// Lugares e coisas que só existem em Boa Vista: dispensam o "Boa Vista" na frase (a pergunta é da cidade do mesmo jeito).
const BV_RE_MARCOS = /\b(?:ponte dos macuxis|orla taumanan|praia taumanan|praca das aguas|centro civico|plano em leque|cidade em leque|avenida (?:ville roy|villeroy|ene garcez|major williams|capitao ene garcez)|ville ?roy|ene garcez|complexo ayrton senna|parque anaua|palacio 9 de julho|forte sao joaquim|fazenda boa vista|rio cauame|emhur|semads|terminal do centro|roraima garden|mercado municipal romeu)\b/;
// Outro município ou país: a pergunta não é só de Boa Vista (distância, comparação...); segue para o fluxo normal.
const BV_RE_OUTRO_LUGAR = /\b(?:pacaraima|rorainopolis|bonfim|canta|caracarai|mucajai|alto alegre|amajari|iracema|normandia|uiramuta|caroebe|sao luiz|sao joao da baliza|manaus|belem|macapa|brasilia|venezuela|guiana|lethem|santa elena|georgetown|caracas|sao paulo|rio de janeiro)\b/;
// Pedido de texto, de ação ou de cálculo: não é consulta; a IA (ou o módulo próprio) cuida.
const BV_RE_TAREFA = /\b(?:escreva|redija|crie|elabore|monte|gere|gerar|traduza|resuma|resumir|corrija|revise|compare|compara|comparar|calcule|converta|desenhe|trace|tracar|rota|como chegar|melhor caminho|quanto tempo|distancia|ofício|oficio|relatorio|parecer|plano de)\b/;
const BV_RE_PESSOAL = /\b(?:meu|minha|meus|minhas|nosso|nossa|nossos|nossas|dele|dela|deles|delas|moro|mora|moramos|resido|casa de|familia d[eao]|fulano|cicrano)\b/;

// Locativo antes do nome do bairro: "no Pricumã", "do bairro Caimbé", "em 13 de Setembro". Sem ele, "união" e "estados" seriam palavra comum.
const BV_LOCATIVO = '(?:bairros?|no|na|nos|nas|em|do|da|dos|das|ao|pelo|pela|de|entre|fica|ficam|perto d[oa]|proximo d[oa])\\s+(?:o\\s+|a\\s+)?(?:bairros?\\s+)?(?:do\\s+|da\\s+)?';
const BV_SINONIMOS = {
  'treze de setembro': '13 de setembro', 'trinta e um de marco': '31 de marco', 'sen helio campos': 'senador helio campos', 'santa teresa': 'santa tereza',
  'nossa senhora aparecida': 'aparecida', 'n sra aparecida': 'aparecida', 'conjunto cruviana': 'cruviana', 'conj cruviana': 'cruviana', 'airton rocha': 'dr airton rocha',
  'doutor airton rocha': 'dr airton rocha', 'silvio botelho': 'dr silvio botelho', 'doutor silvio botelho': 'dr silvio botelho', 'silvio leite': 'dr silvio leite',
  'doutor silvio leite': 'dr silvio leite', 'bairro dos estados': 'estados', 'dos estados': 'estados', 'said salomao': 'salomao', 'jardim america': 'sitios de recreio jardim america',
  'professora aracelis souto maior': 'aracelis souto maior', 'profa aracelis souto maior': 'aracelis souto maior', 'araceli': 'aracelis souto maior', 'aracelis': 'aracelis souto maior'
};
const BV_NOME_FIXO = { '13 de setembro': '13 de Setembro', '31 de marco': '31 de Março', 'estados': 'Bairro dos Estados', 'salomao': 'Said Salomão' };

export function bvChave(bruto) {
  let n = normalizar(bruto);
  if (!n || /^(?:cep\b|andar\b|antigo\b|zona rural|rural\b|comunidades?\b)/.test(n)) return '';
  n = n.replace(/^bairro\s+(?:dos\s+)?/, '').replace(/^doutor\s+/, 'dr ').replace(/^doutora\s+/, 'dra ').replace(/^profa?\s+/, 'prof ').replace(/^conj\s+/, 'conjunto ');
  return BV_SINONIMOS[n] || n;
}
const bvLimpo = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const bvTitulo = (s) => bvLimpo(s).replace(/\b(?:de|da|do|das|dos|e)\b/gi, (m) => m.toLowerCase()).replace(/(^|\s)([a-zà-ú])/g, (m, a, b) => a + b.toUpperCase());

// ------------------------------------------------------------------ aprender: tudo o que o app traz, num índice só

const BV_DOCS_DA_CIDADE = /^(?:boa-vista-|mapa-boa-vista|argo-enderecos-diretorio$|raps-boa-vista|diagnostico-socioterritorial-boa-vista)/;
const BV_RE_ROTULO_FICHA = /(?:^|\.\s+)(Grupo|Endereço|Telefone|Horário|Serviços|Público|Sobre|Coordenada|Bairros e comunidades que atende|E-mail|Site)\s*:\s*/g;

function bvTrechoEhDaCidade(t) {
  if (!t || !t.texto) return false;
  if (BV_DOCS_DA_CIDADE.test(String(t.doc || ''))) return true;
  if (/^(?:diagnostico-socioterritorial|censo-suas)/.test(String(t.doc || ''))) return false;
  return BV_RE_BOA_VISTA.test(normalizar((t.titulo || '') + ' ' + (t.referencia || '')));
}

// "CRAS Cristiana Vicente Nunes. Endereço: ... Telefone: ... Bairros e comunidades que atende: a, b." -> campos.
function bvLerFicha(texto) {
  const t = bvLimpo(texto);
  const marcas = [];
  let m;
  BV_RE_ROTULO_FICHA.lastIndex = 0;
  while ((m = BV_RE_ROTULO_FICHA.exec(t))) marcas.push({ campo: m[1], ini: m.index + (m[0].startsWith('.') ? 1 : 0), fim: m.index + m[0].length });
  if (!marcas.length) return null;
  const f = { nome: t.slice(0, marcas[0].ini).replace(/\.\s*$/, '').trim() };
  marcas.forEach((k, i) => {
    const v = t.slice(k.fim, i + 1 < marcas.length ? marcas[i + 1].ini : t.length).replace(/\.\s*$/, '').trim();
    if (v) f[k.campo] = v;
  });
  if (!f.nome || !f['Endereço']) return null;
  return f;
}

// "(no Argo: Justiça Eleitoral)" e "(TRE-RR)" viram apelidos; o nome fica sem parênteses.
function bvNomesDaFicha(nomeBruto) {
  const apelidos = [];
  const nome = bvLimpo(nomeBruto.replace(/\(([^)]*)\)/g, (x, dentro) => { dentro.replace(/^no argo:\s*/i, '').split(/[;,]/).forEach((a) => { if (bvLimpo(a)) apelidos.push(bvLimpo(a)); }); return ' '; }));
  return { nome: nome, apelidos: apelidos };
}

// Palavras que não distinguem uma unidade da outra.
const BV_GENERICAS = new Set(('de da do das dos e a o as os em no na nos nas para por com sem sobre ' +
  'unidade unidades servico servicos boa vista bv rr cras creas caps ubs ' +
  'dr dra prof profa doutor doutora professor professora escola municipal estadual atendimento painel equipe tecnica ' +
  'rua avenida av r').split(' '));
const BV_ROMANOS = new Set(['i', 'ii', 'iii', 'iv', 'v']);

// "Unidade Básica de Saúde Pricumã" e "UBS Pricumã" são a mesma coisa: os nomes por extenso viram a sigla, no nome da unidade e na pergunta.
const BV_SIGLAS = [[/\bunidades? basicas? de saude\b/g, 'ubs'], [/\bcentros? de atencao psicossocial\b/g, 'caps'], [/\bcentros? de referencia especializados? de assistencia social\b/g, 'creas'],
  [/\bcentros? de referencia de assistencia social\b/g, 'cras'], [/\bconselho tutelar territorio\b/g, 'conselho tutelar'], [/\bupas?\b/g, 'pronto atendimento'], [/\bcts?\b/g, 'conselho tutelar'],
  [/\bconselho tutelar (1|i)\b/g, 'conselho tutelar i'], [/\bconselho tutelar (2|ii)\b/g, 'conselho tutelar ii'], [/\bconselho tutelar (3|iii)\b/g, 'conselho tutelar iii']];
function bvSiglar(n) { let t = n; BV_SIGLAS.forEach((x) => { t = t.replace(x[0], x[1]); }); return t; }
function bvPalavras(s) { return bvSiglar(normalizar(s)).split(' ').filter(Boolean); }

function bvUnidadeDaFicha(f, trecho) {
  const nn = bvNomesDaFicha(f.nome);
  const todas = [nn.nome].concat(nn.apelidos);
  const unidade = {
    nome: nn.nome, apelidos: nn.apelidos, grupo: f.Grupo || '', endereco: f['Endereço'] || '', telefone: f.Telefone || '', horario: f['Horário'] || '',
    servicos: f['Serviços'] || f['Público'] || '', sobre: f.Sobre || '', atende: f['Bairros e comunidades que atende'] || '', trecho: trecho, origem: 'ficha'
  };
  const m = /Coordenada:\s*(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/.exec(trecho.texto || '');
  if (m) { unidade.lat = Number(m[1]); unidade.lng = Number(m[2]); }
  unidade.nomes = todas.map(bvPalavras);
  return unidade;
}

const BV_CACHE = new WeakMap();

// Constrói (uma vez por base) o índice de trechos de Boa Vista, as fichas de unidade e os roteiros.
function bvIndiceDaBase(base) {
  const chave = Array.isArray(base) ? base : BV_CACHE;
  if (BV_CACHE.has(chave)) return BV_CACHE.get(chave);
  const trechos = [];
  const fichas = [];
  for (const t of Array.isArray(base) ? base : []) {
    if (!bvTrechoEhDaCidade(t)) continue;
    trechos.push(t);
    if (t.doc === 'argo-enderecos-diretorio') {
      const f = bvLerFicha(t.texto);
      if (f && /boa vista/i.test(f['Endereço'])) fichas.push(bvUnidadeDaFicha(f, t));
    }
  }
  // Os roteiros viram trechos "de apoio" para entrar na mesma busca, citados pelo nome da habilidade.
  const roteiros = BV_ROTEIROS.map((r) => ({ id: 'bv-roteiro:' + r.id, doc: 'bv-roteiro', titulo: r.nome, referencia: r.nome, texto: r.texto, tipo: 'apoio', ano: 2026,
    norma: 'Roteiro do Paulus sobre Boa Vista (habilidade curada a partir da base de apoio; revisão pendente)' }));
  const indice = criarIndice(trechos.concat(roteiros));
  const r = { trechos: trechos, roteiros: roteiros, fichas: fichas, indice: indice };
  BV_CACHE.set(chave, r);
  return r;
}

// O que o app anfitrião passou. Aceita função ou lista, e é tolerante: item estranho é ignorado.
export function bvAprenderDoApp(extras) {
  const e = extras || {};
  const lista = (x) => { try { const v = typeof x === 'function' ? x() : x; return Array.isArray(v) ? v : []; } catch (err) { return []; } };
  const unidades = [];
  const vistos = new Set();
  const somar = (u) => { const k = normalizar(u.nome); if (!k || vistos.has(k)) return; vistos.add(k); unidades.push(u); };
  for (const p of lista(e.pontos)) {
    if (!p || !p.nome) continue;
    const apelidos = Array.isArray(p.apelidos) ? p.apelidos.map(bvLimpo).filter(Boolean) : [];
    const lat = Number(p.lat), lng = Number(p.lng);
    somar({ nome: bvLimpo(p.nome), apelidos: apelidos, grupo: bvLimpo(p.grupo), endereco: bvLimpo(p.endereco), telefone: '', horario: '', servicos: '', sobre: '', atende: '',
      lat: Number.isFinite(lat) && lat ? lat : undefined, lng: Number.isFinite(lng) && lng ? lng : undefined, nomes: [p.nome].concat(apelidos).map(bvPalavras), origem: 'app' });
  }
  for (const f of lista(e.fichas)) {
    const nome = bvLimpo(f && (f.nome || f.titulo));
    if (!nome) continue;
    somar({ nome: nome, apelidos: [], grupo: bvLimpo(f.grupo), endereco: bvLimpo(f.endereco), telefone: bvLimpo(f.telefones || f.telefone), horario: bvLimpo(f.horario),
      servicos: bvLimpo(f.servicos || f.descricao || f.sobre).slice(0, 700), sobre: '', atende: '', nomes: [bvPalavras(nome)], origem: 'app' });
  }
  // Mapa de lugares que o app passou (OpenStreetMap ou o seu): nome, categoria, bairro, endereço e telefone, quando houver.
  let mapaDoApp = { lugares: [], bairros: [] };
  try { mapaDoApp = geoPrepararLugares(e.lugares); } catch (err) { mapaDoApp = { lugares: [], bairros: [] }; }
  for (const l of mapaDoApp.lugares.slice(0, 4000)) {
    somar({ nome: l.nome, apelidos: [], grupo: l.cat, endereco: l.endereco || (l.bairro ? 'bairro ' + l.bairro : ''), telefone: l.telefone, horario: '', servicos: '', sobre: '', atende: '',
      lat: l.lat, lng: l.lng, nomes: [bvPalavras(l.nome)], origem: 'app' });
  }
  const bairros = [];
  mapaDoApp.bairros.forEach((b) => { if (b && b.bairro) bairros.push(String(b.bairro)); });
  mapaDoApp.lugares.forEach((l) => { if (l.bairro) bairros.push(l.bairro); });
  for (const b of lista(e.bairros)) { const nome = typeof b === 'string' ? b : b && (b.bairro || b.nome); if (bvLimpo(nome)) bairros.push(bvLimpo(nome)); }
  for (const r of lista(e.ruas)) { const nome = r && (r.bairro); if (bvLimpo(nome)) bairros.push(bvLimpo(nome)); }
  return { unidades: unidades, bairros: bairros };
}

// Bairros conhecidos: contorno do mapa, mapa de lugares, diretório embutido e o que o app passou. chave -> nome de exibição.
function bvBairrosConhecidos(extra) {
  const mapa = new Map();
  const somar = (nome) => { const k = bvChave(nome); if (k && k.length >= 3 && !mapa.has(k)) mapa.set(k, BV_NOME_FIXO[k] || bvTitulo(String(nome).replace(/^\s*bairro\s+/i, '').replace(/^Doutor\s/, 'Dr. ').replace(/^Doutora\s/, 'Dra. '))); };
  MAPA_BAIRROS_GEO.bairros.forEach((b) => somar(b.n));
  Object.keys(MAPA_BAIRROS.bairros || {}).forEach(somar);
  DIRETORIO_BOA_VISTA.forEach((u) => u && u.bairro && somar(u.bairro));
  (extra || []).forEach(somar);
  return mapa;
}

// ------------------------------------------------------------------ achar o que a pergunta cita

// Bairro citado na pergunta: o de nome mais longo, com locativo (ou com "boa vista" na frase, que dispensa o locativo). Devolve { chave, nome } | null.
function bvBairroDaPergunta(n, conhecidos, comCidade) {
  let melhor = null;
  for (const [chave, nome] of conhecidos) {
    if (chave.length < 4) continue;
    const formas = [chave];
    for (const [v, c] of Object.entries(BV_SINONIMOS)) if (c === chave) formas.push(v);
    for (const f of formas) {
      const corpo = f.replace(/ /g, '\\s+');
      const re = new RegExp((comCidade ? '(?:^|\\b)' : '\\b' + BV_LOCATIVO) + corpo + '\\b(?!\\s+(?:pop|de\\s+referencia))');
      if (re.test(n) && (!melhor || f.length > melhor.tam)) melhor = { tam: f.length, chave: chave, nome: nome };
    }
  }
  return melhor;
}

// Unidade citada pelo nome (ou apelido): precisa casar uma palavra que DISTINGA (não "CRAS", "UBS", "rua") e cobrir ao menos metade do nome.
// Nome de bairro sozinho não basta ("o que tem no Centro?" não é "CREAS Centro"): ou entra uma palavra que não é de bairro, ou o nome vem inteiro.
function bvUnidadesDaPergunta(n, unidades, conhecidos) {
  const q = new Set(bvSiglar(n).split(' '));
  const deBairro = new Set();
  (conhecidos ? Array.from(conhecidos.keys()) : []).forEach((k) => k.split(' ').forEach((w) => deBairro.add(w)));
  const pontuadas = [];
  const df = new Map();
  unidades.forEach((u) => { const vistas = new Set(); u.nomes.forEach((pl) => pl.forEach((w) => vistas.add(w))); vistas.forEach((w) => df.set(w, (df.get(w) || 0) + 1)); });
  for (const u of unidades) {
    let melhor = null;
    for (const palavras of u.nomes) {
      const todas = palavras.filter((w) => w.length > 0 && !/^\d+$/.test(w) || /^\d{2,}$/.test(w));
      const distintivas = todas.filter((w) => (!BV_GENERICAS.has(w) && w.length > 1) || (BV_ROMANOS.has(w)));
      if (!distintivas.length) continue;
      const casou = distintivas.filter((w) => q.has(w));
      if (!casou.length) continue;
      // "central" sozinha não aponta unidade ("Central Tele Matrícula" não é a Central de Flagrantes)
      if (casou.every((w) => w === 'central')) continue;
      const cobertura = todas.filter((w) => q.has(w)).length / todas.length;
      if (casou.every((w) => deBairro.has(w)) && cobertura < 0.99) continue;
      const distCob = casou.length / distintivas.length;
      // só romano ("II") não distingue: precisa de outra palavra do nome junto
      if (casou.every((w) => BV_ROMANOS.has(w)) && todas.filter((w) => q.has(w)).length < 2) continue;
      if (cobertura < 0.5 && distCob < 0.5 && !(casou.length && casou.every((w) => (df.get(w) || 0) <= 3 && !deBairro.has(w)))) continue;
      const nota = cobertura + distCob * 0.5;
      if (!melhor || nota > melhor.nota) melhor = { nota: nota, cobertura: cobertura };
    }
    if (melhor) pontuadas.push({ u: u, nota: melhor.nota });
  }
  if (!pontuadas.length) return [];
  const topo = Math.max.apply(null, pontuadas.map((p) => p.nota));
  return pontuadas.filter((p) => p.nota >= topo - 0.01).map((p) => p.u);
}

// Praça, avenida, ponte, rio, igarapé citados pelo nome.
const BV_TIPO_LUGAR = [
  ['ponte', /\bpontes?\b/], ['praça', /\bpracas?\b/], ['parque', /\bparques?\b|\borla\b/], ['rio', /\brios?\b/], ['igarapé', /\bigarapes?\b/],
  ['lago', /\b(?:lagos?|lagoas?|acudes?)\b/], ['rodovia', /\b(?:rodovias?|br|estrada)\b/], ['via', /\b(?:avenidas?|av|ruas?|vias?)\b/]
];
const BV_VAZIAS_LUGAR = new Set('o a os as de da do das dos e em no na nos nas que qual quais onde fica ficam passa passam por pela pelo aqui ali ponte pontes praca pracas parque parques rio rios igarape igarapes lago lagos lagoa lagoas avenida avenidas rua ruas via vias rodovia rodovias br av boa vista bv bairro bairros tem ha existe existem cidade e um uma'.split(' '));

function bvLugaresDaPergunta(n, lugares) {
  const q = new Set(n.split(' '));
  const tipoNaPergunta = BV_TIPO_LUGAR.some((t) => t[1].test(n));
  const porNome = new Map();
  for (const l of lugares) {
    const chave = normalizar(l.n);
    const distintivas = chave.split(' ').filter((w) => w.length > 1 && !BV_VAZIAS_LUGAR.has(w) && !/^\d+$/.test(w));
    if (!distintivas.length) continue;
    const casou = distintivas.filter((w) => q.has(w));
    if (casou.length !== distintivas.length) continue;
      // "central" sozinha não aponta unidade ("Central Tele Matrícula" não é a Central de Flagrantes)
      if (casou.every((w) => w === 'central')) continue;
    // uma palavra só ("equador", "mecejana") não basta sem a palavra do tipo (avenida, rio, praça...) na pergunta
    if (distintivas.length < 2 && !tipoNaPergunta) continue;
    const g = porNome.get(chave) || { n: l.n, itens: [], tam: distintivas.length };
    g.itens.push(l);
    porNome.set(chave, g);
  }
  if (!porNome.size) return [];
  const todos = Array.from(porNome.values());
  const maior = Math.max.apply(null, todos.map((g) => g.tam));
  return todos.filter((g) => g.tam === maior);
}

// ------------------------------------------------------------------ montar respostas

const BV_FONTE_DIRETORIO = {
  documento: 'Diretório de Boa Vista',
  norma: 'Diretório de equipamentos e serviços de Boa Vista',
  ano: 2026, tipo: 'apoio'
};
const BV_FONTE_APP = { documento: 'Dados do app que está chamando o Paulus', norma: 'Diretório público passado pelo app anfitrião; confirme com a unidade', ano: 2026, tipo: 'apoio' };
const BV_FONTE_MAPA_FISICO = {
  documento: 'Mapa de Boa Vista: avenidas, pontes, rios e praças (OpenStreetMap)',
  norma: 'OpenStreetMap, lido em ' + (BV_LUGARES_META.lido || '') + ' (© colaboradores do OpenStreetMap, ODbL). Mapa colaborativo: incompleto, só vias de 3 classes (rua de bairro não está); os bairros por onde passa foram calculados pelo Paulus com contorno simplificado',
  ano: 2026, tipo: 'apoio'
};
const BV_FONTE_TERRITORIO = { documento: 'Territórios de Boa Vista', norma: 'Listas por território (Conselho Tutelar, Distrito Policial, CAPS/UBS, CRAS e CREAS). A gestão define o território: confirme com a unidade', ano: 2026, tipo: 'apoio' };

function bvSaida(texto, fontes, extra) {
  return Object.assign({ texto: texto, fontes: fontes, avisos: [BV_AVISO_LOCAL], via: 'boa-vista-local' }, extra || {});
}

const BV_RE_FONE = /\b(?:telefone|fone|contato|whatsapp|celular|ligar|numero)\b/;
const BV_RE_HORARIO = /\b(?:horario|horarios|que horas|abre|fecha|aberto|atende ate)\b/;
const BV_RE_ENDERECO = /\b(?:endereco|onde fica|onde ficam|onde e|onde esta|localizacao|local|fica em que rua|qual a rua)\b/;
const BV_RE_SERVICOS = /\b(?:servicos?|o que faz|o que fazem|oferece|oferecem|atendimento|publico|para quem)\b/;
const BV_RE_TERRITORIO = /\b(?:territorio|bairros? que (?:atende|cobre)|abrangencia|atende (?:quais|que) bairros|quais bairros)\b/;

function bvFichaTexto(u, n) {
  const quer = { fone: BV_RE_FONE.test(n), hor: BV_RE_HORARIO.test(n), end: BV_RE_ENDERECO.test(n), serv: BV_RE_SERVICOS.test(n), terr: BV_RE_TERRITORIO.test(n) };
  const algum = quer.fone || quer.hor || quer.end || quer.serv || quer.terr;
  const linhas = ['**' + u.nome + '**' + (u.grupo ? ' (' + u.grupo + ')' : '')];
  if (!algum || quer.end || (algum && !quer.fone && !quer.hor && !quer.serv && !quer.terr)) linhas.push('- Endereço: ' + (u.endereco || 'não consta no diretório'));
  if (!algum || quer.fone) linhas.push('- Telefone: ' + (u.telefone || 'não consta no diretório'));
  if (!algum || quer.hor) linhas.push('- Horário: ' + (u.horario || 'não consta no diretório'));
  if ((!algum || quer.serv) && (u.servicos || u.sobre)) linhas.push('- ' + (u.servicos ? 'Serviços/público: ' + u.servicos.slice(0, 420) : '') + (u.servicos && u.sobre ? ' ' : '') + (!u.servicos ? 'Sobre: ' + u.sobre.slice(0, 420) : ''));
  if (quer.terr || (!algum && u.atende)) {
    linhas.push(u.atende ? '- Bairros e comunidades que atende: ' + u.atende : '- Território: o diretório não traz a lista de bairros desta unidade.');
  }
  if (Number.isFinite(u.lat) && Number.isFinite(u.lng) && (!u.endereco || /\b(?:coordenadas?|latitude|longitude|gps)\b/.test(n))) linhas.push('- Coordenada no diretório: ' + u.lat + ', ' + u.lng);
  return linhas.join('\n');
}

function bvRespostaDeFicha(n, unidades, conhecidos) {
  // só pergunta sobre a unidade em si (onde, telefone, horário, serviços, território); "quem gere o Cadastro Único?" é assunto de norma
  if (!(BV_RE_FONE.test(n) || BV_RE_HORARIO.test(n) || BV_RE_ENDERECO.test(n) || BV_RE_SERVICOS.test(n) || BV_RE_TERRITORIO.test(n))) return null;
  // A mesma unidade pode ter duas fichas (nome oficial e nome de uso): fica uma por endereço e telefone.
  const vistos = new Set();
  const achadas = bvUnidadesDaPergunta(n, unidades, conhecidos).filter((u) => { const k = normalizar(u.endereco).slice(0, 40) + '|' + normalizar(u.telefone); if (u.endereco && vistos.has(k)) return false; vistos.add(k); return true; });
  if (!achadas.length || achadas.length > 4) return null;
  const ficha = achadas.filter((u) => u.origem === 'ficha');
  const doApp = achadas.filter((u) => u.origem === 'app');
  const texto = achadas.map((u) => bvFichaTexto(u, n)).join('\n\n');
  const fontes = [];
  if (ficha.length) fontes.push(BV_FONTE_DIRETORIO);
  if (doApp.length) fontes.push(BV_FONTE_APP);
  return bvSaida(texto + '', fontes, { tipoBoaVista: 'unidade', unidades: achadas.map((u) => u.nome) });
}

// "Quais UBS/CRAS/... têm telefone?": a categoria sem nome de unidade. Só quando pede contato ou endereço e são poucas.
const bvTxt = (u) => bvSiglar(normalizar(u.nome + ' ' + u.grupo));
const BV_CATEGORIAS_FICHA = [
  ['CRAS', /\bcras\b/, (u) => /\bcras\b/.test(bvTxt(u)) && !/equipe tecnica|painel/.test(bvTxt(u)) && /^cras/.test(normalizar(u.nome).replace(/^centro de referencia de assistencia social/, 'cras'))],
  ['CREAS', /\bcreas\b/, (u) => /^creas\b/.test(bvSiglar(normalizar(u.nome)))],
  ['CAPS', /\bcaps\b/, (u) => /^caps\b/.test(bvSiglar(normalizar(u.nome)))],
  ['UBS', /\bubs\b|\bunidades? basicas?\b/, (u) => /^ubs\b/.test(bvSiglar(normalizar(u.nome)))],
  ['Conselho Tutelar', /\bconselhos? tutelar(?:es)?\b|\bcts?\b/, (u) => /^conselho tutelar\b/.test(bvSiglar(normalizar(u.nome)))],
  ['hospital', /\bhospita(?:l|is)\b/, (u) => /hospital/.test(bvTxt(u))],
  ['delegacia', /\bdelegacias?\b/, (u) => /delegacia/.test(bvTxt(u))],
  ['abrigo', /\babrigos?\b/, (u) => /abrigo/.test(bvTxt(u))],
  ['instituição de ensino superior', /\b(?:faculdades?|universidades?|ensino superior)\b/, (u) => /ensino superior/.test(normalizar(u.grupo))],
  ['unidade do Corpo de Bombeiros', /\bbombeiros?\b/, (u) => /bombeiros/.test(bvTxt(u))],
  ['Restaurante Cidadão', /\brestaurantes? cidadao\b/, (u) => /restaurante cidad/.test(bvTxt(u))]
];
function bvRespostaDeCategoriaComContato(n, unidades) {
  if (!(BV_RE_FONE.test(n) || BV_RE_HORARIO.test(n) || BV_RE_ENDERECO.test(n))) return null;
  const nn = bvSiglar(n);
  const cat = BV_CATEGORIAS_FICHA.find((c) => c[1].test(n) || c[1].test(nn));
  if (!cat) return null;
  const vistos = new Set();
  const lista = unidades.filter((u) => u.origem === 'ficha' && cat[2](u)).filter((u) => { const k = normalizar(u.endereco).slice(0, 40) + '|' + normalizar(u.telefone); if (vistos.has(k)) return false; vistos.add(k); return true; });
  if (!lista.length || lista.length > 25) return null;
  const compacto = lista.length > 6;
  const quer = { fone: BV_RE_FONE.test(n), hor: BV_RE_HORARIO.test(n) };
  const linha = (u) => '- **' + u.nome + '**' + (u.endereco && !quer.fone && !quer.hor ? ' — ' + u.endereco : '') + (quer.fone || !quer.hor ? (u.telefone ? ' — ' + u.telefone : '') : '') + (quer.hor ? ' — ' + (u.horario || 'horário não consta') : '') + (quer.fone && u.endereco ? ' — ' + u.endereco : '');
  const texto = 'Em Boa Vista — ' + cat[0] + ' (' + lista.length + '):\n\n' + (compacto ? lista.map(linha).join('\n') : lista.map((u) => bvFichaTexto(u, n)).join('\n\n'));
  return bvSaida(texto + '', [BV_FONTE_DIRETORIO], { tipoBoaVista: 'categoria', unidades: lista.map((u) => u.nome) });
}

// ------------------------------------------------------------------ lugares físicos

const BV_ROTULO_TIPO = { ponte: 'ponte', praça: 'praça', parque: 'parque', rio: 'rio', igarapé: 'igarapé', lago: 'lago ou lagoa', rodovia: 'rodovia', via: 'via' };
const BV_PLURAL_TIPO = { ponte: 'pontes', praça: 'praças', parque: 'parques', rio: 'rios', igarapé: 'igarapés', lago: 'lagos e lagoas', rodovia: 'rodovias', via: 'avenidas e ruas principais' };
const BV_RE_EM_QUE_BAIRRO = /\b(?:em que bairro|qual bairro|que bairro|bairros?|onde (?:fica|ficam)|por onde passa|passa por|localizacao|onde e)\b/;

// Frases de Boa Vista (trechos da base e roteiros) que citam o nome: complemento do que o mapa colaborativo traz.
function bvFrasesQueCitam(nome, trechos, max) {
  const chave = normalizar(nome).split(' ').filter((w) => w.length > 2 && !BV_VAZIAS_LUGAR.has(w));
  if (!chave.length) return [];
  const saida = [];
  for (const t of trechos) {
    if (t.doc === 'argo-enderecos-diretorio' || t.doc === 'mapa-boa-vista-osm') continue;
    for (const f of String(t.texto).split(/(?<=[a-zçãõáéíóú0-9%)²"])\.\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ"(0-9])/)) {
      const nf = normalizar(f);
      if (f.length > 40 && f.length < 420 && chave.every((w) => nf.indexOf(w) !== -1)) saida.push({ frase: bvLimpo(f), trecho: t });
      if (saida.length >= max) return saida;
    }
  }
  return saida;
}

function bvRespostaDeLugar(n, ix, conhecidos) {
  // "quais igarapés passam pelo Mecejana?": pergunta de lista por bairro vem antes do nome (há igarapé e praça com nome de bairro)
  const quisLista = /\b(?:quais|liste|lista|principais)\b/.test(n) && BV_TIPO_LUGAR.some((t) => t[1].test(n)) && !!bvBairroDaPergunta(n, conhecidos, BV_RE_BOA_VISTA.test(n));
  const achados = quisLista ? [] : bvLugaresDaPergunta(n, BV_LUGARES);
  if (achados.length && achados.length <= 3) {
    const blocos = [];
    const fontes = [BV_FONTE_MAPA_FISICO];
    const trechosUsados = [];
    for (const g of achados) {
      // o mesmo nome pode ser rio e lago, ou ponte e via: junta os bairros
      const bairros = [];
      g.itens.forEach((l) => (l.b || []).forEach((b) => { if (!bairros.includes(b)) bairros.push(b); }));
      const tipos = Array.from(new Set(g.itens.map((l) => BV_ROTULO_TIPO[l.t] || l.t)));
      const comPonte = g.itens.some((l) => l.p);
      let t = '**' + g.n + '** (' + tipos.join(' / ') + (g.itens[0].c ? ', via ' + g.itens[0].c : '') + (comPonte ? '; tem ponte ou viaduto no trecho mapeado' : '') + ')';
      t += bairros.length ? '\n- No mapa colaborativo, ' + (/^(?:via|rodovia|ponte)$/.test(g.itens[0].t) && !(g.itens.length === 1 && g.itens[0].t === 'praça') ? 'o trecho mapeado passa por' : 'fica em') + ': ' + bairros.join(', ') + '.'
        : '\n- No mapa colaborativo aparece, mas o Paulus não calculou o bairro.';
      const comp = bvFrasesQueCitam(g.n, ix.trechos.concat(ix.roteiros), 2);
      if (comp.length) {
        t += '\n- O que a base de Boa Vista diz:\n' + comp.map((c) => '  - ' + c.frase + (c.trecho.doc === 'bv-roteiro' ? ' (roteiro do Paulus)' : ' (' + (c.trecho.titulo || c.trecho.doc) + ')')).join('\n');
        comp.forEach((c) => trechosUsados.push(c.trecho));
      }
      blocos.push(t);
    }
    const vistos = new Set();
    trechosUsados.forEach((t) => { if (!vistos.has(t)) { vistos.add(t); fontes.push(fonteDe(t)); } });
    return bvSaida(blocos.join('\n\n') + '\n\nO mapa é colaborativo e a lista de vias é parcial (só avenidas e ruas de 3 classes): se o nome não aparece, não quer dizer que não existe.', fontes, { tipoBoaVista: 'lugar' });
  }
  // "quais pontes tem em Boa Vista?", "praças do bairro X?", "igarapés que passam pelo Mecejana"
  const tipo = BV_TIPO_LUGAR.find((c) => c[1].test(n));
  if (!tipo || !/\b(?:quais|liste|lista|tem|ha|existem?|principais|nomes?)\b/.test(n)) return null;
  const bairro = bvBairroDaPergunta(n, conhecidos, BV_RE_BOA_VISTA.test(n));
  if (!bairro && !BV_RE_BOA_VISTA.test(n)) return null;
  let itens = BV_LUGARES.filter((l) => l.t === tipo[0] || (tipo[0] === 'via' && l.t === 'rodovia' && /rodovia/.test(n)));
  if (bairro) itens = itens.filter((l) => (l.b || []).some((b) => bvChave(b) === bairro.chave));
  const nomes = Array.from(new Set(itens.map((l) => l.n)));
  // "pontes": além das que têm nome de ponte, as avenidas com ponte ou viaduto no trecho
  const comPonte = tipo[0] === 'ponte' ? Array.from(new Set(BV_LUGARES.filter((l) => l.p && (!bairro || (l.b || []).some((b) => bvChave(b) === bairro.chave))).map((l) => l.n))) : [];
  if (!nomes.length && comPonte.length) return bvSaida('No mapa colaborativo de Boa Vista (OpenStreetMap), ' + (bairro ? 'no bairro **' + bairro.nome + '**' : 'na cidade') + ', não há ponte com nome de ponte, mas estas vias têm ponte ou viaduto no trecho mapeado:\n' + comPonte.map((x) => '- ' + x).join('\n') + '\n\nO mapa é colaborativo e a lista é parcial.', [BV_FONTE_MAPA_FISICO], { tipoBoaVista: 'lugares' });
  if (!nomes.length) return bairro ? bvSaida('No mapa colaborativo (OpenStreetMap) não há ' + BV_PLURAL_TIPO[tipo[0]] + ' com nome no bairro **' + bairro.nome + '**. O mapa é incompleto: não quer dizer que não existam.', [BV_FONTE_MAPA_FISICO], { tipoBoaVista: 'lugares' }) : null;
  if (nomes.length > 30) return null;
  return bvSaida('No mapa colaborativo de Boa Vista (OpenStreetMap), ' + (bairro ? 'no bairro **' + bairro.nome + '**' : 'na cidade') + ', ' + BV_PLURAL_TIPO[tipo[0]] + ' com nome (' + nomes.length + '):\n' +
    nomes.map((x) => '- ' + x).join('\n') + (comPonte.length ? '\n\nVias com ponte ou viaduto no trecho mapeado:\n' + comPonte.map((x) => '- ' + x).join('\n') : '') + '\n\nO mapa é colaborativo e a lista é parcial; para a lista oficial, a Prefeitura.', [BV_FONTE_MAPA_FISICO], { tipoBoaVista: 'lugares' });
}

// ------------------------------------------------------------------ perfil do bairro e territórios

const BV_RE_PERFIL = /\b(?:o que tem|o que ha|o que existe|me fale|fale|conte|perfil|panorama|resumo|como e|equipamentos|servicos|onde fica|sobre o bairro)\b/;

function bvTerritoriosDoBairro(chave) {
  const iguais = (lista) => (lista || []).some((b) => bvChave(b) === chave);
  const linhas = [];
  const ct = territoriosCT.find((c) => iguais(c.bairros));
  if (ct) linhas.push('- Conselho Tutelar ' + ct.id + ': ' + ct.address + (ct.phone ? ' (' + ct.phone + ')' : ''));
  const dp = distritosPoliciais.find((d) => iguais(d.bairros));
  if (dp) linhas.push('- Distrito Policial ' + dp.id + ': ' + dp.address);
  const macro = Object.entries(territoriosSaudeMental.macroareas || {}).find(([, lista]) => iguais(lista));
  if (macro) linhas.push('- Macroárea de saúde mental ' + macro[0] + ' (referência de CAPS e UBS com psicólogo).');
  return linhas;
}

// Pergunta direta pelo CRAS/CREAS de um bairro: uma ficha por unidade, só do tipo pedido.
function bvCrasDoBairro(n, nome, atendem) {
  const tipos = ['CRAS', 'CREAS'].filter((t) => new RegExp('\\b' + t.toLowerCase() + '\\b').test(n));
  const blocos = tipos.map((tipo) => {
    const achadas = atendem.filter((u) => u.nome.startsWith(tipo + ' '));
    if (!achadas.length) return 'Não há ' + tipo + ' cadastrado para o bairro ' + nome + '. Confirme na SEMADS.';
    return achadas.map((u) => ['**' + u.nome + '**', u.endereco ? '- Endereço: ' + u.endereco : '', u.telefone ? '- Telefone: ' + u.telefone : '', u.horario ? '- Horário: ' + u.horario : ''].filter(Boolean).join('\n')).join('\n\n');
  });
  if (/\bubs\b/.test(n)) {
    const ubs = respostaDeSaudeMentalTerritorio('UBS do ' + nome);
    if (ubs) blocos.push(ubs.texto.split('\n\nPrecisa de atendimento')[0]);
  }
  return bvSaida('**Bairro ' + nome + '**\n\n' + blocos.join('\n\n'), [BV_FONTE_DIRETORIO], { tipoBoaVista: 'bairro', bairro: nome });
}

// "CRAS do Cidade Satélite" é o CRAS que atende o bairro, não a lista dos CRAS nem a unidade com nome parecido.
function bvCrasPorBairro(n, unidades) {
  if (!/\b(?:cras|creas)\b/.test(n)) return null;
  const doSuas = unidades.filter((u) => u.atende && /^(?:CRAS|CREAS)\b/.test(u.nome));
  const lista = (u) => u.atende.split(/,\s*/);
  const nomes = Array.from(new Set(doSuas.flatMap(lista))).sort((a, b) => b.length - a.length);
  const nome = nomes.find((x) => bvChave(x).length > 2 && !/comunidades|zona rural/.test(bvChave(x)) && new RegExp('\\b(?:do|da|no|na|atende o|atende a|atende|cobre o|para o|bairro) ' + bvChave(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(bvChave(n)));
  if (!nome) return null;
  return bvCrasDoBairro(n, nome, doSuas.filter((u) => lista(u).some((x) => bvChave(x) === bvChave(nome))));
}

let bvTrechosDaZona = [];
function bvRespostaDoBairro(n, conhecidos, unidades, comCidade, trechos) {
  bvTrechosDaZona = trechos || [];
  const b = bvBairroDaPergunta(n, conhecidos, comCidade);
  if (!b) return null;
  if (/\b(?:zona|zonas|regiao|regioes)\b/.test(n)) {
    const fr = bvFrasesQueCitam(b.nome, bvTrechosDaZona, 3).filter((c) => /\bzona|regi[ãa]o|regi[õo]es/i.test(c.frase) && !(b.chave === 'centro' && /centro (?:de|da|do|dos)\b/i.test(c.frase)));
    if (!fr.length) return bvSaida('Não encontrei, na base de Boa Vista do Paulus, em que zona ou região fica o bairro **' + b.nome + '**. A divisão por zona é antiga (Plano Diretor de 1991, tabela do Censo 2000) e não cobre os bairros novos; confirme no mapa e no Plano Diretor da Prefeitura.', [BV_FONTE_MAPA_FISICO], { tipoBoaVista: 'lacuna', bairro: b.nome });
    return bvSaida('Sobre **' + b.nome + '**, a base de Boa Vista diz:\n' + fr.map((c) => '- ' + c.frase).join('\n') + '\n\nA divisão por zona é antiga e incompleta; confirme no Plano Diretor da Prefeitura.', fr.map((c) => fonteDe(c.trecho)), { tipoBoaVista: 'zona', bairro: b.nome });
  }
  const quer = BV_RE_PERFIL.test(n) || /\bo que tem\b/.test(n);
  // "onde fica o aeroporto?" é o aeroporto, não o bairro: nome de bairro que também é lugar comum só vale com a palavra "bairro"
  if (quer && /^(?:aeroporto|uniao|estados|liberdade|centro|operario)$/.test(b.chave) && !/\bbairro\b/.test(n) && !/\b(?:o que tem|o que ha|perfil|panorama|resumo|equipamentos)\b/.test(n)) return null;
  const atendem = unidades.filter((u) => u.atende && /^(?:CRAS|CREAS)\b/.test(u.nome) && u.atende.split(/,\s*/).some((x) => bvChave(x) === b.chave));
  const perguntaCras = /\b(?:cras|creas)\b/.test(n) && (/\b(?:atende|atendem|referencia|qual|quais|territorio|cobre)\b/.test(n) || n.split(' ').length <= 8);
  if (!quer && !perguntaCras) return null;
  if (perguntaCras && !quer) return bvCrasDoBairro(n, b.nome, atendem);
  const partes = [];
  const fontes = [];
  if (atendem.length) {
    partes.push('- Unidades do SUAS que listam o bairro no território: ' + atendem.map((u) => u.nome + (u.telefone ? ' (' + u.telefone + ')' : '')).join('; ') + '.');
    fontes.push(BV_FONTE_DIRETORIO);
  } else if (perguntaCras) {
    partes.push('- O diretório não lista **' + b.nome + '** entre os bairros de nenhum CRAS ou CREAS; o território é definido pela gestão, confirme na SEMADS.');
  }
  if (quer) {
    const perfil = respostaDeContagem('quantos equipamentos tem no bairro ' + b.nome + '?');
    if (perfil && /\*\*/.test(perfil.texto)) {
      partes.push(perfil.texto.replace(/\n(?:O mapa é colaborativo|Fonte: diretório)[\s\S]*$/, '').replace(/^No bairro \*\*[^*]+\*\*:\n/, ''));
      (perfil.fontes || []).forEach((f) => fontes.push(f));
    }
    const terr = bvTerritoriosDoBairro(b.chave);
    if (terr.length) { partes.push('Territórios que listam o bairro:\n' + terr.join('\n')); fontes.push(BV_FONTE_TERRITORIO); }
    const lug = BV_LUGARES.filter((l) => (l.b || []).some((x) => bvChave(x) === b.chave) && /^(?:praça|parque|igarapé|rio|ponte)$/.test(l.t));
    if (lug.length) {
      const nomes = Array.from(new Set(lug.map((l) => l.n))).slice(0, 10);
      partes.push('- Praças, parques, ponte e águas com nome no mapa: ' + nomes.join('; ') + (lug.length > nomes.length ? '; e mais' : '') + '.');
      fontes.push(BV_FONTE_MAPA_FISICO);
    }
  }
  if (!partes.length) return null;
  const vistos = new Set();
  const fontesUnicas = fontes.filter((f) => { const k = f.documento; if (vistos.has(k)) return false; vistos.add(k); return true; });
  return bvSaida('No bairro **' + b.nome + '**:\n' + partes.join('\n') + '', fontesUnicas, { tipoBoaVista: 'bairro', bairro: b.nome });
}

// Número por bairro que o app não tem (população, renda, beneficiários): diz que não consta, em vez de a IA chutar.
const BV_RE_DADO_POR_BAIRRO = /\b(?:populacao|habitantes|moradores|renda|beneficiarios|familias|alunos|matriculas|desemprego|salario|pib|idh|densidade|violencia|homicidios|crimes)\b/;
function bvRespostaDeLacuna(n, conhecidos, comCidade) {
  const b = bvBairroDaPergunta(n, conhecidos, comCidade);
  if (!b || !BV_RE_DADO_POR_BAIRRO.test(n)) return null;
  return bvSaida('Não tenho esse número por bairro (**' + b.nome + '**): o que o Paulus traz de Boa Vista por bairro é o que existe de equipamento e serviço (diretório e mapa colaborativo), não população, renda nem beneficiários. A população só aparece para a cidade toda e por zona em 2000 (dado antigo). Para o bairro, consulte o IBGE (Censo 2022, setores censitários) ou a vigilância socioassistencial da SEMADS.',
    [BV_FONTE_DIRETORIO], { tipoBoaVista: 'lacuna', bairro: b.nome });
}

// ------------------------------------------------------------------ extração e panorama

const BV_RE_ABERTA = /^(?:me )?(?:fale|conte|explique|resuma|fala|conta|diga)\b|\b(?:o que (?:e|foi|sao)|como (?:e|era|foi|surgiu)|sobre)\b/;

function bvRespostaPorExtracao(pergunta, n, ix) {
  let achados = [];
  try { achados = buscarFontes(ix.indice, pergunta, { k: 6 }); } catch (e) { achados = []; }
  achados = achados.filter((a) => a && a.trecho && a.trecho.doc !== 'argo-enderecos-diretorio' && a.trecho.doc !== 'mapa-boa-vista-osm');
  if (!achados.length) return null;
  let ext = null;
  try { ext = responderPorExtracao(pergunta.replace(/\b(?:boa vista|bv)\b/gi, ' ').trim() || pergunta, achados); } catch (e) { ext = null; }
  const fontesDe = (lista) => lista.map((a) => (a.trecho.doc === 'bv-roteiro' ? { documento: 'Roteiro do Paulus: ' + a.trecho.titulo, norma: a.trecho.norma, ano: a.trecho.ano, tipo: 'apoio' } : fonteDe(a.trecho, a)));
  if (ext) {
    const usados = ext.fontes.map((i) => achados[i]);
    return bvSaida(ext.texto.replace(/^O que a base de normas diz sobre isso/, 'O que a base de Boa Vista diz sobre isso'), fontesDe(usados), { tipoBoaVista: 'extracao', extrativa: true, frases: ext.frases });
  }
  // Pergunta aberta ("me fale da história de Boa Vista"): os trechos de aderência alta, copiados, com a fonte. Nunca trecho fraco.
  const altos = achados.filter((a) => a.aderencia === 'alta').slice(0, 2);
  if (!altos.length) return null;
  // pergunta fechada ("fica ao norte do equador?") só vale com um trecho de documento da cidade; a aberta ("me fale de...") aceita também o roteiro
  if (!BV_RE_ABERTA.test(n) && altos[0].trecho.doc === 'bv-roteiro') return null;
  const corte = (s) => { const t = bvLimpo(s); if (t.length <= 650) return t; const c = t.slice(0, 650); const fim = Math.max(c.lastIndexOf('. '), c.lastIndexOf('; ')); return (fim > 300 ? c.slice(0, fim + 1) : c.replace(/\s+\S*$/, '')) + ' [...]'; };
  const blocos = altos.map((a, i) => (altos.length > 1 ? (i + 1) + ') ' : '') + '**' + [a.trecho.titulo, a.trecho.referencia].filter((x, k, l) => x && l.indexOf(x) === k).join(' — ') + '**\n' + corte(a.trecho.texto));
  return bvSaida(blocos.join('\n\n'), fontesDe(altos), { tipoBoaVista: 'trechos' });
}

const BV_RE_O_QUE_SEI = /\bo que (?:voce|vc|o paulus|paulus|tu) (?:sabe|conhece|tem|aprendeu)\b.*\b(?:boa vista|bv|cidade)\b|\b(?:boa vista|cidade)\b.*\bo que (?:voce|vc|o paulus|tu) (?:sabe|conhece)\b|\bpergunt(?:ar|o) sobre boa vista\b|\bo que (?:posso|da para) perguntar sobre boa vista\b/;

export function bvResumoDoQueSei(ctx) {
  const c = ctx || {};
  const ix = bvIndiceDaBase(c.base);
  const app = bvAprenderDoApp(c.extras);
  const conhecidos = bvBairrosConhecidos(app.bairros);
  const docs = {};
  ix.trechos.forEach((t) => { docs[t.doc] = (docs[t.doc] || 0) + 1; });
  const tipos = {};
  BV_LUGARES.forEach((l) => { tipos[l.t] = (tipos[l.t] || 0) + 1; });
  return { unidades: ix.fichas.length, unidadesDoApp: app.unidades.length, diretorioEmbutido: DIRETORIO_BOA_VISTA.length, bairros: conhecidos.size, lugares: BV_LUGARES.length, tiposDeLugar: tipos,
    trechos: ix.trechos.length, roteiros: ix.roteiros.length, documentos: docs, lugaresDoMapa: MAPA_BAIRROS.total || 0, territorios: { conselhosTutelares: territoriosCT.length, distritosPoliciais: distritosPoliciais.length, macroareasSaudeMental: Object.keys(territoriosSaudeMental.macroareas || {}).length } };
}

function bvRespostaDoQueSei(ctx) {
  const r = bvResumoDoQueSei(ctx);
  const t = 'Sobre Boa Vista eu respondo aqui no aparelho, sem IA e sem rede, com o que o app traz:\n' +
    '- **Unidades e serviços** (' + r.unidades + ' fichas com endereço, telefone, horário e serviços, além de ' + r.diretorioEmbutido + ' no diretório embutido): CRAS, CREAS, CAPS, UBS, escolas, hospitais, conselhos, delegacias, abrigos, órgãos de justiça e outros. Ex.: "telefone do CRAS Cristiana", "onde fica a UBS Pricumã?".\n' +
    '- **Bairros** (' + r.bairros + '): quantos equipamentos há, o que tem em cada um, qual Conselho Tutelar, Distrito Policial, CAPS/UBS e CRAS listam o bairro. Ex.: "o que tem no bairro Caimbé?".\n' +
    '- **Lugares da cidade** (' + r.lugares + ' no mapa): avenidas, pontes, rios, igarapés, lagoas e praças, com os bairros por onde passam. Ex.: "por onde passa a Avenida Ville Roy?", "quais praças tem no Centro?".\n' +
    '- **A cidade em si** (' + r.trechos + ' trechos da base e ' + r.roteiros + ' roteiros): geografia e plano em leque, história, população, economia, transporte, zona rural e o diagnóstico socioterritorial. Ex.: "quando Boa Vista foi fundada?", "como é o plano em leque?".\n' +
    '- **Contagens**: "quantas escolas tem no Centro?", "qual bairro tem mais UBS?".\n' +
    'O que não sei por bairro: população, renda e beneficiários. Quando a base não tem a resposta, a pergunta segue para a IA.';
  return bvSaida(t, [BV_FONTE_DIRETORIO, BV_FONTE_MAPA_FISICO], { tipoBoaVista: 'panorama' });
}

// ------------------------------------------------------------------ a função principal

// Devolve { texto, fontes, avisos, via, tipoBoaVista } ou null.
// CRAS ou CREAS que lista o bairro, direto pelo cadastro (nomes como "Nossa Senhora" não passam pelo filtro de pergunta pessoal).
export function bvSuasDoBairro(tipo, bairro, base) {
  const alvo = bvChave(bairro);
  const atendem = bvFichasDaBase(base).filter((u) => u.atende && u.nome.startsWith(tipo + ' ') && u.atende.split(/,\s*/).some((x) => bvChave(x) === alvo));
  return bvCrasDoBairro(tipo.toLowerCase(), bairro, atendem);
}

export function bvFichasDaBase(base) { return bvIndiceDaBase(base).fichas; }

export function respostaDeBoaVista(pergunta, ctx) {
  const c = ctx || {};
  const bruto = String(pergunta == null ? '' : pergunta);
  const n = normalizar(bruto);
  if (!n || n.split(' ').length > BV_MAX_PALAVRAS || n.split(' ').length < 2) return null;
  if (RE_TEMA_SENSIVEL.test(n) || RE_PEDE_MAIS.test(n) || BV_RE_PESSOAL.test(n) || BV_RE_TAREFA.test(n)) return null;
  const comCidade = BV_RE_BOA_VISTA.test(n) || BV_RE_MARCOS.test(n);
  if (BV_RE_OUTRO_LUGAR.test(n)) return null;

  if (BV_RE_O_QUE_SEI.test(n)) return bvRespostaDoQueSei(c);

  const ix = bvIndiceDaBase(c.base);
  const app = bvAprenderDoApp(c.extras);
  const unidades = ix.fichas.concat(app.unidades);
  const conhecidos = bvBairrosConhecidos(app.bairros);

  const porBairro = bvCrasPorBairro(n, unidades);
  if (porBairro) return porBairro;
  // 2) unidade pelo nome (telefone, horário, endereço, serviços, território), com a ficha completa
  const ficha = bvRespostaDeFicha(n, unidades, conhecidos) || bvRespostaDeCategoriaComContato(n, unidades);
  if (ficha) return ficha;
  // 1) fato exato da cidade (população, PIB, fundação...): a seção certa da base
  const falaDeServico = /\b(?:cadunico|cadastro unico|bolsa familia|cras|creas|caps|ubs|escolas?|hospita\w+|delegacia\w*|conselhos?|abrigos?)\b/.test(n) && !/\b(?:habitantes|populacao|pib|fundad\w+|prefeito)\b/.test(n);
  if (comCidade && !falaDeServico && Array.isArray(c.base) && c.base.length) {
    const d = respostaDeFatoBoaVista(bruto, c.base);
    if (d) return bvSaida(d.texto, d.escolhidos.map((a) => fonteDe(a.trecho, a)), { tipoBoaVista: 'fato' });
  }
  // 3) número por bairro que não existe aqui
  const lacuna = bvRespostaDeLacuna(n, conhecidos, comCidade);
  if (lacuna) return lacuna;
  // 3b) perfil do bairro e "qual CRAS lista o bairro": antes da contagem, que não sabe o território
  const bairroAntes = bvRespostaDoBairro(n, conhecidos, unidades, comCidade, ix.trechos.concat(ix.roteiros));
  if (bairroAntes) return bairroAntes;
  // 4) contagem e "tem X no bairro Y" (o que já existia, agora também antes da IA)
  const dentro = comCidade || !!bvBairroDaPergunta(n, conhecidos, false);
  if (dentro) {
    const cont = respostaDeContagem(bruto);
    if (cont) return bvSaida(cont.texto, cont.fontes || [], { tipoBoaVista: 'contagem' });
    const un = respostaDeUnidade(bruto);
    if (un) return bvSaida(un.texto, un.fontes || [], { tipoBoaVista: 'unidade-categoria' });
  }
  // 5) avenida, ponte, praça, rio, igarapé
  const lug = bvRespostaDeLugar(n, ix, conhecidos);
  if (lug) return lug;
  // 7) a cidade em si: frases da base de Boa Vista (só com a cidade na pergunta)
  if (comCidade) return bvRespostaPorExtracao(bruto, n, ix);
  return null;
}

// Busca por palavras (BM25) na base de conhecimento. Roda no navegador (offline) e no Worker.
// Sem dependências. Cada "trecho" da base tem: { id, doc, titulo, norma, ano, referencia, texto }.

const STOP = new Set(('a o as os um uma uns umas de do da dos das em no na nos nas por para com sem sobre e ou que se ao aos ' +
  'qual quais como quem onde quando ser sao foi ha pelo pela pelos pelas seu sua seus suas ele ela eles elas isso essa esse este esta ' +
  'meu minha eu voce nos eh mais muito sao tem ter pode podem deve devem fazer faz quanto quanta quantos quantas fica ficam ' +
  'pra pro pras pros ta tava vc vcs pq tbm tb ne ai').split(' '));

// Siglas comuns viram também a forma por extenso (a base costuma escrever por extenso).
export const SIGLAS = {
  cadunico: ['cadastro', 'unico'],
  pbf: ['programa', 'bolsa', 'familia'],
  bpc: ['beneficio', 'prestacao', 'continuada'],
  loas: ['lei', 'organica', 'assistencia', 'social'],
  cnas: ['conselho', 'nacional', 'assistencia', 'social'],
  cmas: ['conselho', 'municipal', 'assistencia', 'social'],
  cit: ['comissao', 'intergestores', 'tripartite'],
  cib: ['comissao', 'intergestores', 'bipartite'],
  igd: ['indice', 'gestao', 'descentralizada'],
  brc: ['beneficio', 'renda', 'cidadania'],
  bpi: ['beneficio', 'primeira', 'infancia'],
  bvf: ['beneficio', 'variavel', 'familiar'],
  bco: ['beneficio', 'complementar'],
  sicon: ['sistema', 'condicionalidades'],
  eca: ['estatuto', 'crianca', 'adolescente'],
  paif: ['protecao', 'atendimento', 'integral', 'familia'],
  paefi: ['protecao', 'atendimento', 'especializado', 'familias', 'individuos'],
  scfv: ['servico', 'convivencia', 'fortalecimento', 'vinculos'],
  cfp: ['conselho', 'federal', 'psicologia'],
  crp: ['conselho', 'regional', 'psicologia'],
  cid: ['classificacao', 'internacional', 'doencas'],
  cif: ['classificacao', 'internacional', 'funcionalidade', 'incapacidade', 'saude'],
  oms: ['organizacao', 'mundial', 'saude'],
  cras: ['centro', 'referencia', 'assistencia', 'social'],
  creas: ['centro', 'referencia', 'especializado', 'assistencia', 'social'],
  suas: ['sistema', 'unico', 'assistencia', 'social'],
  pnas: ['politica', 'nacional', 'assistencia', 'social'],
  peti: ['programa', 'erradicacao', 'trabalho', 'infantil'],
  nob: ['norma', 'operacional', 'basica'],
  fnas: ['fundo', 'nacional', 'assistencia', 'social'],
  fmas: ['fundo', 'municipal', 'assistencia', 'social'],
  caps: ['centro', 'atencao', 'psicossocial'],
  raps: ['rede', 'atencao', 'psicossocial'],
  pcd: ['pessoa', 'deficiencia'],
  mds: ['ministerio', 'desenvolvimento', 'social'],
  paf: ['plano', 'acompanhamento', 'familiar'],
  tsft: ['trabalho', 'social', 'familias', 'territorios'],
  rma: ['relatorio', 'mensal', 'atendimentos'],
  gpte: ['grupos', 'populacionais', 'tradicionais', 'especificos'],
  spsbd: ['servico', 'protecao', 'social', 'basica', 'domicilio'],
  ct: ['conselho', 'tutelar'],
  bf: ['bolsa', 'familia'],
  mp: ['ministerio', 'publico'],
  esf: ['estrategia', 'saude', 'familia'],
  inss: ['instituto', 'nacional', 'seguro', 'social'],
  ubs: ['unidade', 'basica', 'saude'],
  mse: ['medida', 'socioeducativa']
};

// Quantos trechos da base vão para a IA e para a resposta offline.
export const K_PADRAO = 4;

// Do texto de cada trecho, a IA só recebe os primeiros caracteres (worker/prompt.mjs). O Worker, por isso, guarda só esse começo
// (limite de tamanho do plano gratuito), e a assinatura do índice conta só até aqui para valer nas duas versões da base.
export const MAX_TEXTO_TRECHO = 700;

// Na hora de ordenar, lei e decreto valem um pouco mais que orientação técnica, e esta mais que material de apoio
// (para "o que é o BPC?" a lei vem antes de um caderno de orientação). Só muda a ordem, não quem entra.
const PESO_TIPO = { norma: 1.2, referencia: 1, apoio: 0.85 };
// Evita as 4 fontes serem do mesmo documento (ex.: 4 incisos do mesmo artigo).
const MAX_POR_DOC = 3;

export function normalizar(s) {
  return String(s == null ? '' : s)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Formas de "gerir" que as pessoas digitam; a norma costuma usar o infinitivo.
const ALIAS = { gere: 'gerir', gerem: 'gerir', gerencia: 'gerir', gerenciar: 'gerir', gerencie: 'gerir' };

// Raiz simples: tira o plural (-s, -es, -ões), as terminações de verbo e de substantivo (-ar, -er, -ir, -ção, -mento),
// a vogal final e corta em 6 letras. Assim "atuar", "atua" e "atuação" se encontram, "acolher" acha "acolhimento"
// e "município" e "municipal" também.
const CACHE_RAIZ = new Map();
function raiz(t) {
  // O vocabulário é pequeno (~12 mil palavras) e os trechos repetem as mesmas palavras centenas de milhares de vezes:
  // guardar o resultado corta o tempo de montar o índice (importante no Worker, que tem limite de partida).
  let r = CACHE_RAIZ.get(t);
  if (r === undefined) {
    if (CACHE_RAIZ.size > 60000) CACHE_RAIZ.clear();
    r = calcularRaiz(t);
    CACHE_RAIZ.set(t, r);
  }
  return r;
}

function calcularRaiz(t) {
  if (ALIAS[t]) t = ALIAS[t];
  if (t.length > 4) {
    if (t.endsWith('oes')) t = t.slice(0, -3) + 'ao';          // decisoes -> decisao
    else if (/(?:or|ar|er|ur)es$/.test(t)) t = t.slice(0, -2);  // valores -> valor, mulheres -> mulher
    else if (t.endsWith('s')) t = t.slice(0, -1);
  }
  const m = /^(.{3,}?)(?:acao|icao|amento|imento|ar|er|ir)$/.exec(t);
  if (m) t = m[1];
  else if (t.length > 3 && /[aeo]$/.test(t)) t = t.slice(0, -1);
  return t.length > 6 ? t.slice(0, 6) : t;
}

export function tokenizar(s, { expandir = false } = {}) {
  const base = normalizar(s).split(' ').filter(Boolean);
  const saida = [];
  for (const t of base) {
    if (STOP.has(t)) continue;
    saida.push(raiz(t));
    if (expandir && SIGLAS[t]) for (const x of SIGLAS[t]) saida.push(raiz(x));
  }
  return saida;
}

// Termos da pergunta com peso: o que a pessoa escreveu vale 1; a forma por extenso de uma sigla vale PESO_EXTENSO
// (senão "BPC" favorece qualquer trecho que repita "Benefício de Prestação Continuada", mesmo sem falar do assunto).
const PESO_EXTENSO = 0.35;
// Quanto vale a sigla quando o trecho a traz só por extenso (em relação a ela aparecer escrita).
const PESO_SIGLA_POR_EXTENSO = 0.8;
function termosDaConsulta(consulta) {
  const pesos = new Map();
  const siglas = []; // { t: raiz da sigla, exp: raízes da forma por extenso }
  for (const t of tokenizar(consulta)) pesos.set(t, 1);
  for (const t of normalizar(consulta).split(' ')) {
    if (STOP.has(t) || !SIGLAS[t]) continue;
    const exp = SIGLAS[t].map(raiz);
    for (const r of exp) if (!pesos.has(r)) pesos.set(r, PESO_EXTENSO);
    siglas.push({ t: raiz(t), exp: exp });
  }
  return { pesos, siglas };
}

function trechosValidos(trechos) {
  return (Array.isArray(trechos) ? trechos : []).filter(function (c) { return c && c.texto; });
}

// Assinatura simples da base (quantidade de trechos e de caracteres): serve para saber se um índice
// pré-calculado ainda corresponde à base que está sendo usada.
function assinatura(validos) {
  let chars = 0;
  for (const c of validos) chars += Math.min(c.texto.length, MAX_TEXTO_TRECHO);
  return validos.length + ':' + chars;
}

// "pre" (opcional) é um índice já calculado por serializarIndice(). Montar o índice de uma base grande leva
// centenas de milissegundos; o Worker tem limite de partida, então ele recebe o índice pronto no pacote.
// Se "pre" não corresponder à base (assinatura diferente), o índice é calculado do zero.
// Parágrafo, inciso e alínea ("art. 20, § 3º") quase nunca repetem o assunto do artigo ("benefício de prestação continuada"):
// quem pergunta pelo assunto não os encontrava. Para a busca (e só para ela), o trecho "filho" herda o começo do texto do artigo (caput).
const MAX_HERANCA = 300;
const REF_FILHO = /^(art\. [0-9]+[º°o]?(?:-[A-Z])?),\s*\S/;
function mapaDeCaput(validos) {
  const m = new Map();
  for (const c of validos) {
    const r = String(c.referencia || '').trim();
    if (/^art\. [0-9]+[º°o]?(?:-[A-Z])?(?:, caput)?$/.test(r)) m.set(c.doc + '|' + r.replace(/, caput$/, ''), c);
  }
  return m;
}
function textoHerdado(c, caputs) {
  const f = REF_FILHO.exec(String(c.referencia || '').trim());
  const pai = f && caputs.get(c.doc + '|' + f[1]);
  return pai && pai !== c ? ' ' + pai.texto.slice(0, MAX_HERANCA) : '';
}

// Índice por lista de trechos: o mesmo array (e do mesmo tamanho) devolve o índice já montado. Em produção o Worker e o navegador montam uma vez só;
// o ganho é nos testes, que criam um manipulador por teste sobre a mesma base (~0,8 s cada). O índice é somente leitura.
const INDICES_PRONTOS = new WeakMap();
export function criarIndice(trechos, pre) {
  const guardavel = trechos !== null && typeof trechos === 'object';
  if (guardavel) { const g = INDICES_PRONTOS.get(trechos); if (g && g.n === trechos.length) return g.indice; }
  const indice = montarIndice(trechos, pre);
  if (guardavel) INDICES_PRONTOS.set(trechos, { n: trechos.length, indice: indice });
  return indice;
}
function montarIndice(trechos, pre) {
  const validos = trechosValidos(trechos);
  if (pre && pre.f === 2 && pre.sig === assinatura(validos) && Array.isArray(pre.v) && Array.isArray(pre.d) && pre.d.length === validos.length) {
    return restaurarIndice(validos, pre);
  }
  const docs = [];
  const df = Object.create(null);
  let soma = 0;
  const caputs = mapaDeCaput(validos);
  for (const c of validos) {
    // a referência ("art. 17, XV") e o título pesam o dobro
    const toks = tokenizar((c.referencia || '') + ' ' + (c.referencia || '') + ' ' + (c.titulo || '') + ' ' + c.texto + textoHerdado(c, caputs));
    const tf = Object.create(null);
    for (const t of toks) tf[t] = (tf[t] || 0) + 1;
    for (const t in tf) df[t] = (df[t] || 0) + 1;
    docs.push({ c, tf, len: toks.length });
    soma += toks.length;
  }
  return { docs, df, post: listasDeOcorrencia(docs), N: docs.length, avg: docs.length ? soma / docs.length : 0 };
}

// Mesmo índice de criarIndice, montado em fatias de ~10 ms que devolvem o controle ao navegador entre uma e outra.
// Montar tudo de uma vez trava a tela (centenas de ms no computador, vários segundos num celular); em fatias, a tela segue respondendo.
// ceder: função que devolve uma Promise resolvida no próximo ciclo do navegador (padrão: setTimeout 0). Resultado idêntico ao de criarIndice.
function cederPadrao() { return new Promise(function (r) { setTimeout(r, 0); }); }
export async function criarIndiceEmFatias(trechos, ceder, fatiaMs) {
  const validos = trechosValidos(trechos);
  const parar = typeof ceder === 'function' ? ceder : cederPadrao;
  const limite = fatiaMs > 0 ? fatiaMs : 10;
  const agora = function () { return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now(); };
  const docs = [];
  const df = Object.create(null);
  let soma = 0;
  const caputs = mapaDeCaput(validos);
  let ini = agora();
  for (let i = 0; i < validos.length; i++) {
    const c = validos[i];
    const toks = tokenizar((c.referencia || '') + ' ' + (c.referencia || '') + ' ' + (c.titulo || '') + ' ' + c.texto + textoHerdado(c, caputs));
    const tf = Object.create(null);
    for (const t of toks) tf[t] = (tf[t] || 0) + 1;
    for (const t in tf) df[t] = (df[t] || 0) + 1;
    docs.push({ c, tf, len: toks.length });
    soma += toks.length;
    if (agora() - ini > limite) { await parar(); ini = agora(); }
  }
  const post = Object.create(null);
  for (let i = 0; i < docs.length; i++) {
    for (const t in docs[i].tf) (post[t] || (post[t] = [])).push(i);
    if (agora() - ini > limite) { await parar(); ini = agora(); }
  }
  return { docs, df, post, N: docs.length, avg: docs.length ? soma / docs.length : 0 };
}

// Termo -> posições (em ordem crescente) dos trechos que o contêm. A busca só pontua trechos que têm ao menos um termo da pergunta:
// os demais teriam nota 0 e nunca passariam do corte, então pular esses trechos não muda o resultado, só o tempo.
function listasDeOcorrencia(docs) {
  const post = Object.create(null);
  for (let i = 0; i < docs.length; i++) {
    for (const t in docs[i].tf) (post[t] || (post[t] = [])).push(i);
  }
  return post;
}

// Índice em forma compacta, para guardar em arquivo: { f:2, sig, v:[termos], d:[[len, delta, vezes, delta, vezes, ...], ...] }
// O vocabulário vai ordenado do termo mais comum para o mais raro e os ids de cada trecho vão em ordem crescente, só pela
// diferença para o anterior: números pequenos e repetidos comprimem muito mais (importa porque o Worker tem limite de tamanho).
export function serializarIndice(indice) {
  const termos = Object.keys(indice.df);
  termos.sort(function (a, b) { return indice.df[b] - indice.df[a]; }); // estável: empate mantém a ordem de inserção
  const id = new Map(termos.map(function (t, i) { return [t, i]; }));
  const d = indice.docs.map(function (x) {
    const pares = Object.keys(x.tf).map(function (t) { return [id.get(t), x.tf[t]]; });
    pares.sort(function (a, b) { return a[0] - b[0]; });
    const linha = [x.len];
    let ant = 0;
    for (const p of pares) { linha.push(p[0] - ant, p[1]); ant = p[0]; }
    return linha;
  });
  return { f: 2, sig: assinatura(indice.docs.map(function (x) { return x.c; })), v: termos, d: d };
}

function restaurarIndice(validos, pre) {
  const docs = [];
  const df = Object.create(null);
  // As listas de ocorrência são montadas pelo número do termo (vetor, bem mais rápido que pelo texto) e só no fim ganham o nome do termo.
  const porId = new Array(pre.v.length);
  let soma = 0;
  for (let i = 0; i < validos.length; i++) {
    const linha = pre.d[i];
    const tf = Object.create(null);
    let idTermo = 0;
    for (let j = 1; j < linha.length; j += 2) {
      idTermo += linha[j];
      const t = pre.v[idTermo];
      tf[t] = linha[j + 1];
      df[t] = (df[t] || 0) + 1;
      const l = porId[idTermo];
      if (l) l.push(i); else porId[idTermo] = [i];
    }
    docs.push({ c: validos[i], tf, len: linha[0] });
    soma += linha[0];
  }
  const post = Object.create(null);
  for (let id = 0; id < porId.length; id++) if (porId[id]) post[pre.v[id]] = porId[id];
  return { docs, df, post, N: docs.length, avg: docs.length ? soma / docs.length : 0 };
}

function fatorPreferido(preferir, doc) {
  const f = preferir && preferir[doc];
  return typeof f === 'number' && f > 1 ? Math.min(f, 1.3) : 1;
}

// Devolve [{ trecho, score, cobertura }] do melhor para o pior.
// cobertura = fração dos termos da pergunta que aparecem no trecho (filtra resultados "de sorte").
// preferir (opcional): { [doc]: fator } leve favorecimento dos documentos que a pessoa mais consulta (memória do Paulus).
// Só desempata a ORDEM entre trechos que já passaram nos cortes; nunca traz resultado que a busca não traria. Fator limitado a 1,3.
// "O que é o BPC?": o trecho que DEFINE a coisa ("O benefício de prestação continuada é a garantia de...") deve vir antes dos que só a citam.
const RE_PERGUNTA_DEFINICAO = /^(?:o que e|o que sao|que e|oq e|defina|definicao de|conceito de|significado de|o que significa)\b/;
const PESO_DEFINICAO = 1.5;
function defineASigla(textoNormalizado, expansao) {
  // as palavras da forma por extenso, em ordem e perto do começo, seguidas de "e"/"sao"/"consiste" ("o beneficio de prestacao continuada e a garantia...")
  const p = textoNormalizado.split(' ', 24);
  let i = 0;
  for (const alvo of expansao) {
    const j = p.indexOf(alvo, i);
    if (j < 0 || j - i > 3) return false;
    i = j + 1;
  }
  return i < p.length - 1 && p.slice(i, i + 3).some(function (w) { return w === 'e' || w === 'sao' || w === 'consiste'; });
}


// ------------------------------------------------------------------ gíria do trabalho -> termo da norma
// Quem pergunta escreve "cesta básica", "pai bate nos filhos", "morador de rua"; a norma escreve "benefício eventual",
// "violência" e "situação de rua". Cada conceito abaixo liga a fala do dia a dia às palavras técnicas (só para a BUSCA; a IA não vê isto).
// O trecho que traz pelo menos metade dos termos técnicos conta a frase da pessoa como encontrada, como acontece com as siglas.
const CONCEITOS = [
  { re: /\b(?:cestas? basicas?|auxilio alimentacao|auxilio alimento|ajuda de alimento|vale alimento)\b/, exp: ['beneficio', 'eventual', 'seguranca', 'alimentar'] },
  { re: /\b(?:aluguel social|auxilio aluguel|bolsa aluguel|ajuda de aluguel|pagar o aluguel)\b/, exp: ['beneficio', 'eventual', 'vulnerabilidade', 'temporaria', 'moradia'] },
  { re: /\b(?:auxilio funeral|auxilio funerario|enterro|sepultamento|velorio|caixao)\b/, exp: ['beneficio', 'eventual', 'funeral', 'morte'] },
  { re: /\b(?:auxilio natalidade|enxoval|nascimento do bebe)\b/, exp: ['beneficio', 'eventual', 'natalidade', 'nascimento'] },
  { re: /\b(?:bate|batem|bateu|apanha|apanham|apanhou|espanca\w*|surra\w*|agride|agridem|agrediu|agressao|agressoes|maus tratos|castigo fisico|palmada)\b/, exp: ['violencia', 'maus', 'tratos', 'agressao', 'protecao'] },
  { re: /\b(?:abandono|abandonad[oa]s?|largad[oa]s?|jogad[oa]s? de lado)\b/, exp: ['negligencia', 'abandono'] },
  { re: /\b(?:morador(?:es)? de rua|mendig\w+|sem teto|dormindo na rua|vive na rua|vivem na rua)\b/, exp: ['situacao', 'rua', 'populacao'] },
  { re: /\b(?:drogad[oa]s?|viciad[oa]s?|crack|craqueir\w+|usuarios? de drogas|cheirando|bebe demais|alcoolatra)\b/, exp: ['uso', 'alcool', 'outras', 'drogas'] },
  { re: /\b(?:lou[ck][oa]s?|doid[oa]s?|surto|surtou|surtando|crise nervosa|crise de nervos|perturbad[oa]s?)\b/, exp: ['saude', 'mental', 'sofrimento', 'psiquico'] },
  { re: /\b(?:laudos?|pareceres?|atestados? psicologic\w+|declaracao psicologica)\b/, exp: ['documento', 'psicologico', 'relatorio', 'parecer', 'declaracao'] },
  { re: /\b(?:indios?|aldeias?|aldeados?|tribo|tribos)\b/, exp: ['indigena', 'povos', 'comunidade', 'tradicional'] },
  { re: /\b(?:venezuelan\w+|imigrantes?|estrangeir\w+|haitian\w+|refugiad\w+)\b/, exp: ['migrante', 'refugio', 'acolhida', 'migracao'] },
  { re: /\b(?:cortaram|cortado|cortou|suspenderam|suspenso|suspensa|travado|travada|bloqueado|bloqueada|bloquearam)\b.*\b(?:bolsa|beneficio|auxilio|pbf)\b|\b(?:bolsa|beneficio|auxilio|pbf)\b.*\b(?:cortaram|cortado|cortou|suspenderam|suspenso|suspensa|travado|travada|bloqueado|bloqueada|bloquearam)\b/, exp: ['bloqueio', 'suspensao', 'cancelamento', 'repercussao'] },
  { re: /\b(?:deficientes?|cadeirantes?|aleijad[oa]s?|invalid[oa]s?)\b/, exp: ['pessoa', 'deficiencia', 'bpc'] },
  { re: /\b(?:velhos?|velhinh[oa]s?|terceira idade|anciao|anciaos|melhor idade)\b/, exp: ['pessoa', 'idosa', 'idoso'] },
  { re: /\b(?:menores? de idade|menorzinho|pivetes?|meninos? de rua)\b/, exp: ['crianca', 'adolescente', 'estatuto'] },
  { re: /\b(?:passando fome|fome|sem comida|sem ter o que comer)\b/, exp: ['inseguranca', 'alimentar', 'seguranca', 'alimentacao'] },
  { re: /\b(?:desempregad[oa]s?|desemprego|sem emprego|sem trabalho|sem renda)\b/, exp: ['trabalho', 'renda', 'inclusao', 'produtiva'] },
  { re: /\b(?:briga em casa|brigas em casa|briga de familia|conflito familiar|conflitos familiares|familia brigando)\b/, exp: ['conflito', 'familiar', 'vinculos', 'familia'] },
  { re: /\b(?:menina gravida|gravidez na adolescencia|adolescente gravida|gravidez precoce)\b/, exp: ['gravidez', 'adolescencia', 'adolescente'] },
  { re: /\b(?:crianca trabalhando|menor trabalhando|trabalho de crianca|criancas trabalhando)\b/, exp: ['trabalho', 'infantil', 'erradicacao'] },
  // Fala do dia a dia -> palavra da norma (ampliação). Cada linha liga o que a pessoa diz ao que o documento escreve.
  { re: /\b(?:o bolsa|bolsa caiu|auxilio brasil|auxilio do governo|dinheiro do governo|bolsa da mae)\b/, exp: ['programa', 'bolsa', 'familia', 'transferencia', 'renda'] },
  { re: /\b(?:beneficio do idoso|beneficio da pessoa com deficiencia|aposentadoria do governo|salario do governo|um salario minimo do governo|idos[oa] sem renda)\b/, exp: ['beneficio', 'prestacao', 'continuada', 'idosa', 'deficiencia'] },
  { re: /\b(?:cad unico|cad\.? unico|cadastro desatualizado|atualizar o cadastro|cadastro vencido|cadastrar a familia|fazer o cadastro|numero do nis|\bnis\b)\b/, exp: ['cadastro', 'unico', 'atualizacao', 'cadastral'] },
  { re: /\b(?:violencia domestica|marido bate|companheiro bate|mulher apanha|maria da penha|marido agride|ameaca de morte|ameacada de morte)\b/, exp: ['violencia', 'mulher', 'domestica', 'protecao'] },
  { re: /\b(?:abuso sexual|abusad[oa]s?|estupro|estuprad[oa]s?|violencia sexual|importunacao|mexe com a (?:crianca|menina|filha|sobrinha))\b/, exp: ['violencia', 'sexual', 'crianca', 'adolescente', 'protecao'] },
  { re: /\b(?:denunciar|denuncia|disque 100|disque cem|ligar 100)\b/, exp: ['denuncia', 'conselho', 'tutelar', 'violacao', 'direitos'] },
  { re: /\b(?:fora da escola|evasao|largou a escola|parou de estudar|nao vai (?:a|para a|pra) escola|faltando aula|faltas na escola|infrequencia|infrequente)\b/, exp: ['frequencia', 'escolar', 'condicionalidade', 'educacao'] },
  { re: /\b(?:abrigo|abrigad[oa]s?|casa de passagem|casa lar|orfanato|institucionalizad\w+)\b/, exp: ['acolhimento', 'institucional', 'servico', 'protecao', 'especial'] },
  { re: /\b(?:ansiedade|ansios[oa]s?|depressao|deprimid[oa]s?|panico|sem animo|choro facil|nervos[oa]s?)\b/, exp: ['saude', 'mental', 'sofrimento', 'psiquico', 'atencao'] },
  { re: /\b(?:terapia|psicoterapia|psicologo do posto|psicologo no sus|atendimento psicologico)\b/, exp: ['atendimento', 'psicologico', 'saude', 'mental', 'rede'] },
  { re: /\b(?:idos[oa] sozinh[oa]|mora sozinh[oa]|isolad[oa]|sem ninguem|sem familia)\b/, exp: ['pessoa', 'idosa', 'isolamento', 'vinculos', 'convivencia'] },
  { re: /\b(?:grupo de idosos|grupo de convivencia|atividades? para idosos|atividades? para criancas|projeto social)\b/, exp: ['servico', 'convivencia', 'fortalecimento', 'vinculos'] },
  { re: /\b(?:sem documentos?|sem certidao|nao tem certidao|registro de nascimento|sem rg|sem cpf|segunda via)\b/, exp: ['documentacao', 'civil', 'certidao', 'nascimento', 'registro'] },
  { re: /\b(?:tarifa social|conta de luz|desconto na luz|luz mais barata)\b/, exp: ['tarifa', 'social', 'energia', 'eletrica'] },
  { re: /\b(?:passe livre|isencao de tarifa|carteira do idoso|carteira de gratuidade)\b/, exp: ['gratuidade', 'transporte', 'idoso', 'passe'] },
  { re: /\b(?:curso profissionalizante|qualificacao profissional|vaga de emprego|procurar emprego|arrumar emprego)\b/, exp: ['inclusao', 'produtiva', 'trabalho', 'qualificacao'] },
  { re: /\b(?:enchente|alagamento|desabrigad[oa]s?|casa caiu|perdeu tudo|incendio na casa|desastre)\b/, exp: ['emergencia', 'calamidade', 'desastre', 'beneficio', 'eventual', 'protecao'] },
  { re: /\b(?:deixa a crianca sozinha|crianca sozinha em casa|nao cuida|descuid\w+|sem cuidado|negligenc\w+)\b/, exp: ['negligencia', 'abandono', 'protecao', 'crianca'] },
  { re: /\b(?:ir na casa|visitar a familia|visita na casa|ir ate a casa)\b/, exp: ['visita', 'domiciliar', 'familia'] },
  { re: /\b(?:zona rural|comunidade distante|interior do estado|longe da cidade|aldeia distante)\b/, exp: ['equipe', 'volante', 'itinerante', 'territorio'] },
  // Cadastro que "venceu" / "passou de 2 anos" / "caducou": a norma fala em atualização cadastral e em prazo de 24 meses.
  { re: /\b(?:cadastro|cad unico|cadunico)\b.*\b(?:venc\w+|caduc\w+|expir\w+|passou d[eo] (?:2|dois) anos|desatualizad\w+)\b|\b(?:venc\w+|caduc\w+|expir\w+|desatualizad\w+)\b.*\b(?:cadastro|cad unico|cadunico)\b/, exp: ['cadastro', 'unico', 'atualizacao', 'cadastral', 'prazo', 'meses'] },
  // Quem recusa o atendimento / não adere: a norma fala em adesão, voluntariedade e vínculo.
  { re: /\b(?:recusa\w*|nao quer (?:ser )?atendid\w+|nao aceita\w* (?:o )?atendimento|nao adere\w*|nao comparece\w*|nao volta\w*|abandonou o acompanhamento|faltou ao atendimento)\b/, exp: ['adesao', 'voluntaria', 'vinculo', 'acompanhamento', 'familia'] },
  // Apoio matricial: palavra que o povo da saúde mental usa e que a norma escreve por extenso.
  { re: /\b(?:matriciamento|matriciar|apoio matricial|equipe matricial)\b/, exp: ['apoio', 'matricial', 'matriciamento', 'equipe', 'saude'] },
  // Criança no sinal / vendendo / pedindo: trabalho infantil.
  { re: /\b(?:crianca|menino|menina|adolescente)s?\b.*\b(?:no sinal|pedindo (?:dinheiro|esmola)|vendendo (?:bala|doce|agua)|na feira|catando)\b/, exp: ['trabalho', 'infantil', 'erradicacao', 'crianca', 'protecao'] },
  // Comunidade terapêutica / internação: Lei 13.840 e Lei 10.216.
  { re: /\b(?:comunidades? terapeuticas?|clinica de recuperacao|internar (?:o |a )?(?:filho|filha|marido|usuario|dependente)|internacao (?:forcada|compulsoria|involuntaria))\b/, exp: ['internacao', 'involuntaria', 'compulsoria', 'comunidade', 'terapeutica', 'acolhimento'] },
  // Sinais de alerta / fatores de risco de suicídio.
  { re: /\b(?:sinais? de alerta|fatores? de risco|quer morrer|pensa em se matar|ideacao suicida|tentativa de suicidio|se machucando)\b/, exp: ['suicidio', 'risco', 'prevencao', 'sinais'] },
  // "Quantas pessoas vivem em X": a base escreve população, habitantes e Censo.
  { re: /\bquant[oa]s (?:pessoas|habitantes|moradores|gente|familias)\b.*\b(?:vivem|moram|residem|tem|ha)\b|\b(?:qual|quanto) (?:e |eh )?(?:a )?(?:populacao|numero de habitantes)\b/, exp: ['populacao', 'habitantes', 'censo', 'municipio'] },
  // Quem paga / financia / de onde vem o dinheiro da assistência.
  { re: /\b(?:quem (?:paga|financia|banca)|de onde vem o (?:dinheiro|recurso)|verba (?:da|do)|repasse (?:da|do) (?:uniao|governo)|cofinanciamento)\b/, exp: ['financiamento', 'fundo', 'recursos', 'cofinanciamento', 'repasse'] }
];
const PESO_CONCEITO = 0.6;

// Erro de digitação nas palavras que ativam as gírias acima ("bolça", "benefisio", "violensia"): uma letra errada e a gíria não era reconhecida.
// Só para essa detecção (a busca por raiz tem o seu próprio conserto, em corrigirDigitacao): a palavra a uma letra de distância de uma destas vira ela.
const PALAVRAS_DO_TRABALHO = ['bolsa', 'beneficio', 'auxilio', 'cortaram', 'cortado', 'suspenso', 'bloqueado', 'cadastro', 'familia', 'violencia',
  'crianca', 'criancas', 'escola', 'idoso', 'idosa', 'certidao', 'denuncia', 'denunciar', 'morador', 'deficiente', 'desempregado', 'aluguel',
  'funeral', 'abrigo', 'ansiedade', 'depressao', 'terapia', 'psicologo', 'enchente', 'abandono', 'negligencia', 'abusada', 'estupro', 'marido'];
function corrigirPalavrasDoTrabalho(consultaNorm) {
  return consultaNorm.split(' ').map(function (t) {
    if (t.length < 5 || PALAVRAS_DO_TRABALHO.indexOf(t) >= 0) return t;
    const achadas = PALAVRAS_DO_TRABALHO.filter(function (w) { return w[0] === t[0] && umaLetraDeDiferenca(t, w); });
    return achadas.length === 1 ? achadas[0] : t;
  }).join(' ');
}

function conceitosDaConsulta(consultaNorm) {
  const saida = [];
  for (const c of CONCEITOS) {
    const m = c.re.exec(consultaNorm);
    if (!m) continue;
    const frase = tokenizar(m[0]);
    saida.push({ exp: c.exp.map(raiz), frase: frase, pesoFrase: Math.max(1, frase.length) });
  }
  return saida;
}

// ------------------------------------------------------------------ onde: município da pergunta x município do trecho
// A base tem um diagnóstico por município (e o Censo SUAS tem uma seção por município). Sem isto, "quantos CRAS tem em Boa Vista?"
// trazia o diagnóstico de Pacaraima. Regras: pergunta que cita município favorece os trechos dele e rebaixa os de outros;
// pergunta sem município assume Boa Vista (onde o Paulus trabalha) e rebaixa os dos outros municípios.
const MUNICIPIOS = ['boa vista', 'alto alegre', 'amajari', 'bonfim', 'canta', 'caracarai', 'caroebe', 'iracema', 'mucajai', 'normandia', 'pacaraima', 'rorainopolis', 'sao joao da baliza', 'sao luiz', 'uiramuta'];
const RE_DOC_LOCAL = /^(?:.*diagnostico-socioterritorial.*|censo-suas-2025-roraima-psicologos)$/;
const RE_DOC_DIAGNOSTICO = /diagnostico-socioterritorial/;
// "Quantas famílias..., renda, habitação, território": a pergunta quer dado do território. Sem isso o diagnóstico só atrapalha ("relatório de visita domiciliar").
// O Censo SUAS (equipes, unidades) só ajuda quando a pergunta fala de equipe, unidade ou psicólogo do SUAS.
const RE_QUER_CENSO = /\b(?:psicolog\w+|cras|creas|centro pop|censo|equipe|equipes|rh|profissionais|unidades?|capacidade|implantacao|equipamentos?|carga horaria|servidores?|trabalhadores?)\b/;
const RE_QUER_DADO_LOCAL = /\b(?:quantos|quantas|quantidade|numero|numeros|dados|diagnostico|setor|setores|indicador|indicadores|percentual|porcentagem|populacao|habitantes|censo|ivcad|estatistica|estatisticas|total|perfil|cadastrad\w+|renda|pobreza|vulnerabilidade|habitacao|habitacionais|territorio|territorial|bairros?|domicilios|moradia|alfabetizacao|escolaridade|equipe|equipes|psicolog\w+|capacidade|implantacao|cras|creas)\b/;

export function municipiosEm(textoNormalizado) {
  const t = ' ' + textoNormalizado + ' ';
  return MUNICIPIOS.filter(function (m) { return t.indexOf(' ' + m + ' ') >= 0; });
}

function fatorLocal(trecho, municipiosPergunta, querDado, querCenso) {
  if (!RE_DOC_LOCAL.test(trecho.doc || '')) return 1;
  const quer = RE_DOC_DIAGNOSTICO.test(trecho.doc) ? querDado : querCenso;
  let f = quer ? 1 : 0.5;
  const doTrecho = municipiosEm(normalizar(trecho.referencia));
  if (!doTrecho.length) return f;
  // Citar o município só favorece o trecho dele quando a pergunta pede dado do território; fora disso, só rebaixa os de outros municípios.
  if (municipiosPergunta.length) return f * (doTrecho.some(function (m) { return municipiosPergunta.indexOf(m) >= 0; }) ? (quer ? 1.3 : 1) : 0.6);
  return f * (doTrecho.indexOf('boa vista') >= 0 ? (quer ? 1.25 : 1) : 0.65);
}

// Chave do assunto de um trecho de diagnóstico, sem o nome do município: os três diagnósticos que incluem Boa Vista repetem o mesmo assunto.
function assuntoDoDiagnostico(trecho) {
  let t = ' ' + normalizar(trecho.referencia) + ' ';
  for (const m of MUNICIPIOS) t = t.split(' ' + m + ' ').join(' ');
  // "Cantá, Boa Vista e Bonfim" deixa um "e" solto: sai de todas as chaves, para as chaves continuarem comparáveis
  return t.replace(/ e /g, ' ').replace(/\s+/g, ' ').trim();
}

// ------------------------------------------------------------------ pistas por documento
// Pergunta que só um documento da base responde bem: ele sobe na ordem (nunca entra se a busca não o trouxe).
const PISTAS = [
  { todas: [/psicolog/, /\b(?:quantos|quantas|quantidade|equipe|equipes|rh|profissionais|censo|carga horaria|vinculo|vinculos|contratad\w+|concursad\w+|efetiv\w+|cobertura|lotad\w+)\b/], doc: 'censo-suas-2025-roraima-psicologos', fator: 1.6 },
  { todas: [/\bcenso suas\b/], doc: 'censo-suas-2025-roraima-psicologos', fator: 1.8 },
  { todas: [/\b(?:cras|creas)\b/, /\b(?:quantos|quantas|equipe|equipes|capacidade|implantacao|equipamentos?|unidades|estrutura)\b/], doc: 'censo-suas-2025-roraima-psicologos', fator: 1.4 },
  { todas: [/\bvenezuel\w+|\bacolhida\b|\bmigrantes?\b|\brefugi\w+/], doc: 'roraima-operacao-acolhida-2026', fator: 1.3 },
  // "Quem pode receber cesta básica / aluguel social" é pergunta sobre benefício eventual: o decreto sobe, senão os cadernos longos do PAIF, que repetem "cesta básica", ocupam todas as vagas.
  { todas: [/\b(?:cestas? basicas?|aluguel social|auxilio aluguel|auxilio funeral|auxilio natalidade|beneficios? eventua(?:l|is))\b/], doc: 'decreto-6307-2007', fator: 1.6 },
  // Pergunta sobre o fazer do psicólogo numa unidade ou com um público: a referência técnica do CFP daquele tema sobe. "nao": pergunta de número vai para o dado (Censo, IBGE).
  { nao: [/\b(?:quantos|quantas|quantidade|censo|equipes?|rh|profissionais|carga horaria|vinculos?|contratad\w+|concursad\w+|efetiv\w+|cobertura|lotad\w+)\b/], todas: [/\bpsicolog\w*/, /\bcras\b/, /\b(?:atribuicoes?|atuacao|atua|atuar|faz|fazer|papel|funcao|funcoes|trabalho|como|orientacoes|referencia tecnica|deve|deveria)\b/], doc: 'cfp-ref-cras-2021', fator: 1.6 },
  { nao: [/\b(?:quantos|quantas|quantidade|censo|equipes?|rh|profissionais|carga horaria|vinculos?|contratad\w+|concursad\w+|efetiv\w+|cobertura|lotad\w+)\b/], todas: [/\bpsicolog\w*/, /\bcreas\b/, /\b(?:atribuicoes?|atuacao|atua|atuar|faz|fazer|papel|funcao|funcoes|trabalho|como|orientacoes|referencia tecnica|deve|deveria)\b/], doc: 'cfp-ref-creas-2013', fator: 1.6 },
  { nao: [/\b(?:quantos|quantas|quantidade|censo|equipes?|rh|profissionais|carga horaria|vinculos?|contratad\w+|concursad\w+|efetiv\w+|cobertura|lotad\w+)\b/], todas: [/\bpsicolog\w*/, /\b(?:caps|raps|saude mental)\b/], doc: 'cfp-ref-caps-2022', fator: 1.4 },
  { nao: [/\b(?:quantos|quantas|quantidade|populacao|habitantes|censo|vivem|terras?|demografia|ibge|numero de)\b/], todas: [/\bpsicolog\w*|\batendimento\b|\batuacao\b/, /\b(?:indigenas?|indios?|aldeias?|povos originarios)\b/], doc: 'cfp-ref-povos-indigenas-2024', fator: 1.6 },
  { nao: [/\b(?:quantos|quantas|quantidade|populacao|habitantes|censo|vivem|terras?|demografia|ibge|numero de)\b/], todas: [/\b(?:indigenas?|indios?|aldeias?|povos originarios|povos tradicionais)\b/], doc: 'cfp-ref-povos-indigenas-2024', fator: 1.4 },
  { todas: [/\b(?:relatorios?|laudos?|pareceres?|declaracoes?|atestados?|avaliacao)\b/, /\bpsicolog\w*/], doc: 'cfp-avaliacao-psicologica-guia', fator: 2.3 },
  { todas: [/\b(?:bebes?|primeira infancia|gestantes?|gravidas?|criancas? pequenas?|recem nascid\w+|0 a 6|ate 6 anos|seis anos)\b/], doc: 'paif-trilha-4-primeira-infancia-2026', fator: 1.9 },
  { todas: [/\b(?:quilombol\w+|quilombos?)\b/], doc: 'cfp-ref-quilombolas-2025', fator: 1.6 },
  { todas: [/\b(?:situacao de rua|morador(?:es)? de rua|pop rua|centro pop)\b/], doc: 'cfp-ref-pop-rua-2025', fator: 1.5 },
  { todas: [/\b(?:idos[oa]s?|pessoas? idosas?|velhice|envelhecimento)\b/, /\b(?:psicolog\w+|atendimento|atuacao|medida protetiva|judicializ\w+|violencia|maus tratos|estatuto)\b/], doc: 'cfp-ref-pessoas-idosas-2025', fator: 1.5 },
  { todas: [/\b(?:prisional|presidio|penitenciaria|preso|presos|apenados?|egressos?|privad[oa]s? de liberdade)\b/], doc: 'cfp-ref-prisional-2021', fator: 1.5 },
  { todas: [/\b(?:socioeducativ\w+|ato infracional|adolescente em conflito com a lei|internacao de adolescente|medida em meio aberto)\b/], doc: 'cfp-ref-socioeducativas-2021', fator: 1.5 },
  { todas: [/\b(?:desastres?|emergencias?|calamidade|enchente|alagamento)\b/, /\b(?:psicolog\w+|atuacao|atendimento|apoio psicossocial)\b/], doc: 'cfp-ref-riscos-desastres-2021', fator: 1.5 },
  { todas: [/\b(?:hiv|aids|ist|ists|infeccoes sexualmente)\b/], doc: 'cfp-ref-ist-hiv-aids-2020', fator: 1.5 },
  { todas: [/\b(?:violencia sexual|abuso sexual|estupro|exploracao sexual)\b/], doc: 'cfp-ref-violencia-sexual-2020', fator: 1.4 },
  { todas: [/\b(?:violencia (?:contra a )?mulher|violencia domestica|maria da penha|feminicidio)\b/], doc: 'cfp-ref-mulher-violencia-2013', fator: 1.4 },
  { todas: [/\b(?:hospital|hospitalar|enfermaria|uti)\b/, /\bpsicolog\w*/], doc: 'cfp-ref-hospitalar-sus-2019', fator: 1.5 },
  { todas: [/\b(?:escola|escolar|educacao basica)\b/, /\bpsicolog\w*/], doc: 'cfp-ref-educacao-basica-2019', fator: 1.4 },
  // RAPS: a sigla é pergunta sobre a rede; os documentos da RAPS sobem sobre as referências do CFP que só a citam.
  { todas: [/\braps\b|\brede de atencao psicossocial\b/], doc: 'raps-guia-apoio', fator: 1.6 },
  { todas: [/\braps\b|\brede de atencao psicossocial\b/], doc: 'raps-portaria-3088-2011-resumo', fator: 1.6 },
  { todas: [/\b(?:portaria 3088|portaria 3\.?088)\b/], doc: 'raps-portaria-3088-2011-resumo', fator: 1.8 },
  // Bolsa Família: regra de proteção, unipessoal e revisão cadastral.
  { todas: [/\bregra de protecao\b|\bretorno garantido\b|\bregra de transicao\b|\bunipessoais?\b|\bfamilia unipessoal\b|\baverigua\w+\b|\brevisao cadastral\b/], doc: 'pbf-regra-protecao-retorno-revisao-2026', fator: 1.6 },
  { todas: [/\b(?:calendario|datas?|quando)\b/, /\b(?:pagamento|pagamentos|deposito|repasse)\b/, /\b(?:bolsa|pbf|bf|beneficio)\b/], doc: 'pbf-calendario-operacional-2026', fator: 1.4 },
  { todas: [/\bsicon\b|\bcondicionalidades?\b/, /\b(?:registro|registrar|lancar|lancamento|repercussao|efeito|descumprimento|acompanhamento)\b/], doc: 'sicon-condicionalidades-gestao', fator: 1.3 },
  // Normas e trabalhadores do SUAS.
  { todas: [/\b(?:trabalhadores?|recursos humanos|rh|equipe de referencia|profissionais do suas)\b/, /\b(?:suas|cras|creas|resolucao cnas|nob)\b/], doc: 'nob-rh-suas-anotada-2011', fator: 1.5 },
  { todas: [/\bresolucao cnas\b|\bresolucao do cnas\b/, /\b(?:trabalhadores?|categorias profissionais|profissionais)\b/], doc: 'resolucao-cnas-17-2011', fator: 1.8 },
  // Data de pagamento dita com o mês ("quando cai em dezembro", "paga dia 20 de março"): o calendário operacional sobe.
  { todas: [/\b(?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|este mes|esse mes|proximo mes|mes que vem|dia \d{1,2})\b/, /\b(?:cai|caiu|cair|paga|pagam|pago|pagou|pagamento|pagamentos|deposita|depositam|deposito|recebe|recebo|receber|liberad\w+|libera|calendario)\b/, /\b(?:bolsa|pbf|bf|beneficio|auxilio)\b/], doc: 'pbf-calendario-operacional-2026', fator: 1.8 },
  // História e fundação de Boa Vista ("quem fundou", "quando foi fundada", "origem do nome").
  { todas: [/\bboa vista\b/, /\b(?:fundou|fundador|fundacao|fundada|fundado|historia|origem|nasceu|surgiu|comeco|colonizacao|forte sao joaquim|fazenda)\b/], doc: 'boa-vista-historia-fundacao', fator: 2 },
  { todas: [/\bforte sao joaquim\b|\bfazenda boa vista\b|\bfundacao de boa vista\b/], doc: 'boa-vista-historia-fundacao', fator: 2 },
  // Quantidade de indígenas em Roraima: dado do Censo, não a referência técnica de atuação do psicólogo.
  { todas: [/\b(?:indigenas?|indios?|povos originarios)\b/, /\b(?:quantos|quantas|quantidade|populacao|moram|vivem|residem|habitam|numero de|percentual|censo)\b/, /\b(?:roraima|estado|rr)\b/], doc: 'roraima-povos-indigenas-2022', fator: 1.9 },
  // Financiamento da assistência social: Fundo Nacional e cofinanciamento.
  { todas: [/\b(?:financia\w*|cofinanci\w+|fundo nacional|fnas|repasse|fundo a fundo)\b/, /\bassistencia social|\bsuas\b|\bfundo\b/], doc: 'decreto-7788-2012', fator: 1.5 },
  // Entidade de assistência social: CEBAS, inscrição e certificação.
  { todas: [/\b(?:cebas|entidades? beneficentes?|entidades? de assistencia social|certificacao de entidade|inscricao (?:da|de) entidade|oscs?)\b/], doc: 'resolucao-cnas-', fator: 1.4 },
  { todas: [/\b(?:tfd|tratamento fora de domicilio|cartao sus|regulacao)\b/], doc: 'sus-regulacao-acesso-cartao-tfd-resumo', fator: 1.5 },
  { todas: [/\b(?:ouvidoria|controle social|conselho de saude|direitos do usuario)\b/], doc: 'sus-controle-social-ouvidoria-direitos-resumo', fator: 1.4 }
];

function fatorPista(doc, consultaNorm) {
  let f = 1;
  for (const p of PISTAS) if ((p.doc === doc || (p.doc.endsWith('-') && doc.startsWith(p.doc))) && p.todas.every(function (r) { return r.test(consultaNorm); }) && !(p.nao && p.nao.some(function (r) { return r.test(consultaNorm); }))) f = Math.max(f, p.fator);
  return f;
}

// Posições dos trechos que têm ao menos um termo da pergunta (ou da forma técnica de uma gíria), em ordem crescente: é a ordem em que a
// busca sempre percorreu a base, então desempates e arredondamentos ficam exatamente como eram. Sem as listas de ocorrência
// (índice montado à mão), percorre a base inteira, como antes.
function candidatos(indice, termos, conceitos) {
  const post = indice.post;
  if (!post) return indice.docs.map(function (_, i) { return i; });
  const marca = new Uint8Array(indice.docs.length);
  const marcar = function (t) { const l = post[t]; if (l) for (let j = 0; j < l.length; j++) marca[l[j]] = 1; };
  for (const t of termos) marcar(t);
  for (const g of conceitos) for (const e of g.exp) marcar(e);
  const saida = [];
  for (let i = 0; i < marca.length; i++) if (marca[i]) saida.push(i);
  return saida;
}

function notasPorTermo(indice, termos, pesos, idfDe, k1, b) {
  const post = indice.post;
  if (!post) return null;
  const n = indice.docs.length;
  const score = new Float64Array(n), achou = new Float64Array(n);
  for (const t of termos) {
    const lista = post[t];
    if (!lista) continue;
    const w = pesos.get(t), idf = idfDe(t);
    for (let j = 0; j < lista.length; j++) {
      const i = lista[j], d = indice.docs[i], f = d.tf[t];
      achou[i] += w;
      score[i] += w * idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * d.len / (indice.avg || 1)));
    }
  }
  return { score, achou };
}

// ------------------------------------------------------------------ expansão aprendida da própria base
const MAX_TRECHOS_POR_TERMO = 300;   // trechos olhados por palavra (os de maior frequência dela)
const MIN_APOIO = 3;                 // a vizinha precisa aparecer junto em ao menos 3 trechos
const MIN_CONFIANCA = 0.2;           // e em ao menos 20% dos trechos da palavra
const MAX_DF_RELATIVO = 0.08;        // vizinha comum demais (>8% da base) não ajuda a achar nada
const MIN_LIFT = 3;                  // tem de aparecer 3x mais ali do que na base toda

// Devolve até `max` raízes novas (ordem do mais para o menos associado), ou [].
// Peso das vizinhas na nota (só reordena os trechos que já eram candidatos; não entra na cobertura nem na âncora).
// DESLIGADO (0): medido, não ganhou das regras + BM25 que já existem (ver docs/NOVIDADES.md). Para testar de novo: definirPesoDaExpansao(0.2).
let PESO_VIZINHA = 0;
export const AJUSTE_EXPANSAO = { max: 3, minNota: 1.5, minTermos: 2 }; // ajustável para medir
export function definirPesoDaExpansao(v) { PESO_VIZINHA = v; } // 0 desliga (usado para medir)
export function vizinhosDaConsulta(indice, consulta, { max = AJUSTE_EXPANSAO.max, minNota = AJUSTE_EXPANSAO.minNota, minTermos = AJUSTE_EXPANSAO.minTermos } = {}) {
  if (!indice || !indice.post || !indice.N || !consulta) return [];
  const N = indice.N;
  const consultaTermos = new Set(tokenizar(consulta));
  const usados = Array.from(consultaTermos).filter(function (t) {
    const df = indice.df[t] || 0;
    return df >= 2 && df <= N * 0.15; // desconhecida ou onipresente não diz nada
  });
  if (!usados.length) return [];
  const nota = new Map();
  const apoios = new Map();
  for (const t of usados) {
    const lista = indice.post[t];
    const n = lista.length;
    const candidatos = n > MAX_TRECHOS_POR_TERMO
      ? lista.slice().sort(function (a, b) { return (indice.docs[b].tf[t] || 0) - (indice.docs[a].tf[t] || 0); }).slice(0, MAX_TRECHOS_POR_TERMO)
      : lista;
    const juntos = new Map();
    for (const i of candidatos) for (const u in indice.docs[i].tf) if (u !== t) juntos.set(u, (juntos.get(u) || 0) + 1);
    const base = candidatos.length;
    for (const [u, c] of juntos) {
      if (consultaTermos.has(u) || c < MIN_APOIO) continue;
      const dfu = indice.df[u] || 0;
      if (dfu > N * MAX_DF_RELATIVO) continue;
      const confianca = c / base;
      if (confianca < MIN_CONFIANCA) continue;
      const lift = confianca / (dfu / N);
      if (lift < MIN_LIFT) continue;
      nota.set(u, (nota.get(u) || 0) + confianca * Math.log(lift));
      apoios.set(u, (apoios.get(u) || 0) + 1);
    }
  }
  const saida = [];
  for (const [u, v] of Array.from(nota).sort(function (a, b) { return b[1] - a[1]; })) {
    if (v < minNota || saida.length >= max) break;
    if ((apoios.get(u) || 0) < minTermos) continue;
    if (u.length < 4 || /\d/.test(u)) continue;
    const t = tokenizar(u);
    if (t.length !== 1 || t[0] !== u) continue; // a busca precisa reconhecer a raiz como ela é
    saida.push(u);
  }
  return saida;
}

// Texto para ACRESCENTAR à consulta (a pergunta original fica); '' se nada passou nos cortes.
export function expansaoLocal(indice, consulta, opcoes) {
  return vizinhosDaConsulta(indice, consulta, opcoes).join(' ');
}

// ------------------------------------------------------------------ cobertura por raridade
function coberturaPorRaridade(d, termos, pesos, siglas, conceitos, idfDe, total, doDocumento) {
  if (!total) return { cob: 1, ancora: true };
  let achou = 0;
  const creditados = new Set();
  for (const t of termos) {
    // o nome do documento que a pergunta cita ("Decreto 6.214") vale para todos os trechos DELE, mesmo que o texto não o repita
    if (d.tf[t] || (doDocumento && doDocumento.has(t))) { achou += pesos.get(t) * idfDe(t); creditados.add(t); }
  }
  // sigla que o trecho traz só por extenso e gíria achada pelos termos técnicos contam como encontradas (como na cobertura comum)
  for (const g of siglas) {
    if (creditados.has(g.t)) continue;
    let menor = Infinity;
    for (const e of g.exp) menor = Math.min(menor, d.tf[e] || 0);
    if (menor && menor !== Infinity) { achou += (pesos.get(g.t) || 1) * idfDe(g.t); creditados.add(g.t); }
  }
  for (const g of conceitos) {
    let achados = 0;
    for (const e of g.exp) if (d.tf[e]) achados++;
    if (achados / g.exp.length < 0.5) continue;
    for (const t of g.frase) if (!creditados.has(t) && pesos.has(t)) { achou += pesos.get(t) * idfDe(t); creditados.add(t); }
  }
  // termo âncora: o de maior peso de assunto da pergunta ("sigilo" em "como funciona o sigilo no registro?")
  let ancora = null, melhor = -1;
  for (const t of termos) { const v = pesos.get(t) * idfDe(t); if (v > melhor) { melhor = v; ancora = t; } }
  return { cob: Math.min(1, achou / total), ancora: ancora === null || creditados.has(ancora) };
}

// ------------------------------------------------------------------ "art. 17 da NOB/SUAS": pedido de referência explícita
// Quem cita o artigo e o documento quer ESSE artigo, não os trechos que mais repetem as palavras dele. O documento é reconhecido pelo
// nome (LOAS, NOB/SUAS, PNAS, Tipificação, Constituição) ou pelo número (Lei 8.742, Decreto 6.214, Resolução CNAS 109), que a própria base traz.
const PESO_DOC_CITADO = 1.5;
const APELIDOS_DOCS = {
  'loas-1993': ['loas', 'lei organica da assistencia social'],
  'nob-suas-2012': ['nob suas', 'norma operacional basica do suas'],
  'nob-rh-suas-anotada-2011': ['nob rh', 'nob rh suas'],
  'pnas-2004': ['pnas', 'politica nacional de assistencia social'],
  'tipificacao-2009': ['tipificacao', 'tipificacao nacional'],
  'cf-1988-extratos': ['constituicao federal', 'constituicao', 'cf 88', 'cf 1988'],
  'decreto-6214-2007': ['regulamento do bpc'],
  'lei-14601-2023': ['lei do bolsa familia']
};
const RE_NUMERO_NORMA = /\b(Lei|Decreto|Resolu[cç][aã]o(?:\s+(?:CNAS\/MDS|CNAS|CFP|CNJ|CNS))?|Portaria(?:\s+Interministerial)?(?:\s+(?:MDS\/MS|MEC\/MDS|MDS|GM\/MS))?)\s+(?:n[ºo°.]*\s*)?(\d[\d.]*)/i;

function normalizarRef(s) {
  return normalizar(String(s == null ? '' : s).replace(/(\d)\.(?=\d{3}(?!\d))/g, '$1')).replace(/\b(?:n|no|num|numero)\s+(?=\d)/g, '');
}

const CACHE_DESIGNADORES = new WeakMap();
function designadoresDosDocs(indice) {
  let m = CACHE_DESIGNADORES.get(indice);
  if (m) return m;
  m = new Map();
  for (const d of indice.docs) {
    const c = d.c;
    if (!c.doc || m.has(c.doc)) continue;
    const frases = new Set((APELIDOS_DOCS[c.doc] || []).map(normalizarRef));
    const n = RE_NUMERO_NORMA.exec(String(c.norma || '').slice(0, 140));
    if (n) {
      const numero = normalizarRef(n[2].replace(/\.+$/, ''));
      const tipo = normalizarRef(n[1]);
      if (numero) { frases.add(tipo + ' ' + numero); frases.add(tipo.split(' ')[0] + ' ' + numero); }
    }
    m.set(c.doc, Array.from(frases).filter(function (f) { return f.length >= 3; }));
  }
  CACHE_DESIGNADORES.set(indice, m);
  return m;
}

// O índice parte "14.601" em "14" e "601"; o designador ("lei 14601") vem sem o ponto. Os dois jeitos valem.
function tokensDoDesignador(frase) {
  const toks = new Set(tokenizar(frase));
  for (const t of Array.from(toks)) {
    if (/^\d{4,}$/.test(t)) { tokenizar(t.slice(0, -3)).forEach(function (x) { toks.add(x); }); tokenizar(t.slice(-3)).forEach(function (x) { toks.add(x); }); }
  }
  return toks;
}

// Documentos que a pergunta nomeia: Map(id do documento -> a frase que o designou) ou null.
export function docsDaPergunta(indice, consulta) {
  const q = ' ' + normalizarRef(consulta) + ' ';
  let achou = null;
  for (const [doc, frases] of designadoresDosDocs(indice)) {
    const f = frases.find(function (x) { return q.indexOf(' ' + x + ' ') >= 0; });
    if (f) (achou || (achou = new Map())).set(doc, f);
  }
  return achou;
}

const RE_PEDIDO_ARTIGO = /\b(?:artigos?|arts?)\s+(\d{1,4})(?:\s+(?:e|a|ao)\s+(\d{1,4}))?\b/;
const RE_REFERENCIA_ARTIGO = /^art\. (\d+)[º°o]?(-[A-Z])?(?=,|\s|$)/;
const CACHE_ARTIGOS = new WeakMap();
function trechosPorArtigo(indice) {
  let m = CACHE_ARTIGOS.get(indice);
  if (m) return m;
  m = new Map();
  for (const d of indice.docs) {
    const r = RE_REFERENCIA_ARTIGO.exec(String(d.c.referencia || '').trim());
    if (!r || r[2]) continue; // "art. 17-A" é outro artigo que não o 17
    const chave = d.c.doc + '|' + r[1];
    (m.get(chave) || m.set(chave, []).get(chave)).push(d.c);
  }
  CACHE_ARTIGOS.set(indice, m);
  return m;
}

// { docs:Set, exatos:[resultado] } quando a pergunta pede um artigo de um documento que a base tem; senão null.
export function referenciaExata(indice, consulta, max = 4) {
  if (!indice || !indice.N) return null;
  const docs = docsDaPergunta(indice, consulta);
  if (!docs) return { docs: null, exatos: [], pediuArtigo: false };
  const pedido = RE_PEDIDO_ARTIGO.exec(normalizarRef(consulta));
  if (!pedido) return { docs: docs, exatos: [], pediuArtigo: false };
  const paragrafo = /(?:§|par[aá]grafo)\s*(\d{1,2})/i.exec(String(consulta));
  const marcaParagrafo = paragrafo ? '§ ' + paragrafo[1] : '';
  // "art. 17, XV" (algarismo romano em maiúscula logo depois do artigo) ou "art. 17 inciso xv"
  const inciso = /\binciso\s+([ivxlcdm]{1,6})\b/i.exec(String(consulta)) || /\bart[^\d]{0,8}\d+[º°o]?\s*,?\s*([IVXLCDM]{1,6})\b/.exec(String(consulta));
  const marcaInciso = inciso ? ', ' + inciso[1].toUpperCase() : '';
  const artigos = pedido[2] && Number(pedido[2]) - Number(pedido[1]) <= 1 ? [pedido[1], pedido[2]] : [pedido[1]];
  const porArtigo = trechosPorArtigo(indice);
  const exatos = [];
  for (const art of artigos) {
    for (const doc of docs.keys()) {
      const lista = (porArtigo.get(doc + '|' + art) || []).slice();
      const peso = function (t) {
        const ref = String(t.referencia || '');
        if (/^art\. \d+[º°o]?(?:, caput)?$/.test(ref.trim())) return 0;      // o próprio artigo (caput) vem primeiro
        if (marcaParagrafo && ref.indexOf(marcaParagrafo) >= 0) return 1;       // o parágrafo pedido, logo depois
        if (marcaInciso && (ref.endsWith(marcaInciso) || ref.indexOf(marcaInciso + ',') >= 0)) return 1; // ou o inciso pedido
        return 2;                                                                // incisos e demais parágrafos, na ordem da norma
      };
      lista.map(function (t, i) { return { t: t, i: i, p: peso(t) }; }).sort(function (a, b) { return a.p - b.p || a.i - b.i; })
        .forEach(function (x) { exatos.push({ trecho: x.t, score: 99, cobertura: 1, coberturaIdf: 1, ancora: true, ordem: 99 - exatos.length * 0.01, exata: true }); });
    }
  }
  return { docs: docs, exatos: exatos.slice(0, max), pediuArtigo: true };
}

export function buscar(indice, consulta, { k = 3, minScore = 1.2, minCobertura = 0.5, preferir = null } = {}) {
  if (!indice || !indice.N) return [];
  const { pesos, siglas } = termosDaConsulta(consulta);
  const consultaNorm = corrigirPalavrasDoTrabalho(normalizar(consulta));
  const conceitos = conceitosDaConsulta(consultaNorm);
  const vizinhas = PESO_VIZINHA > 0 && indice.post ? vizinhosDaConsulta(indice, consulta) : [];
  // Palavra que NENHUM trecho da base tem ("vizinha", "caiu", um erro de digitação sem conserto) não ajuda a achar nada e, por ser a mais "rara",
  // derrubava a cobertura de todos os trechos: uma palavra solta apagava a resposta. Ela sai da conta, desde que sobre ao menos uma palavra
  // conhecida; sigla, número e gíria do trabalho (CONCEITOS) ficam. Se mais da metade das palavras saiu, a aderência não passa de "média".
  const poupadas = new Set();
  siglas.forEach(function (g) { poupadas.add(g.t); });
  conceitos.forEach(function (g) { g.frase.forEach(function (t) { poupadas.add(t); }); });
  const total = pesos.size;
  const desconhecidas = Array.from(pesos.keys()).filter(function (t) { return !indice.df[t] && !poupadas.has(t) && !/\d/.test(t); });
  let tetoAderencia = null;
  if (desconhecidas.length && desconhecidas.length < total) {
    desconhecidas.forEach(function (t) { pesos.delete(t); });
    if (desconhecidas.length * 2 >= total) tetoAderencia = 'media';
  }
  const termos = Array.from(pesos.keys());
  if (!termos.length) return [];
  let pesoTotal = 0;
  for (const p of pesos.values()) pesoTotal += p;
  const k1 = 1.4, b = 0.75;
  // Pergunta de definição com sigla: formas por extenso (palavras normalizadas) cujo trecho de definição ganha prioridade.
  const expansoesDefinicao = RE_PERGUNTA_DEFINICAO.test(consultaNorm)
    ? consultaNorm.split(' ').filter(function (t) { return SIGLAS[t] && !STOP.has(t); }).map(function (t) { return SIGLAS[t]; })
    : [];
  const municipiosPergunta = municipiosEm(consultaNorm);
  const querDado = RE_QUER_DADO_LOCAL.test(consultaNorm);
  const querCenso = RE_QUER_CENSO.test(consultaNorm);
  const res = [];
  // O peso de raridade (idf) de um termo é o mesmo para todos os trechos: calcula uma vez por termo, não uma vez por trecho.
  const idfs = new Map();
  const idfDe = function (t) {
    let v = idfs.get(t);
    if (v === undefined) {
      const n = indice.df[t] || 0;
      v = Math.log(1 + (indice.N - n + 0.5) / (n + 0.5));
      idfs.set(t, v);
    }
    return v;
  };
  // Nota dos termos da pergunta de todos os trechos de uma vez, andando só pelas listas de ocorrência (em vez de perguntar a cada trecho
  // candidato, termo por termo, se o termo está lá). Cada trecho soma os termos na mesma ordem de antes, então a nota sai idêntica.
  const previa = notasPorTermo(indice, termos, pesos, idfDe, k1, b);
  // Cobertura por RARIDADE: o termo raro da pergunta ("sigilo") diz mais sobre o assunto do que o comum ("funciona", "registro").
  // A cobertura comum conta quantos termos o trecho tem; esta conta quanto do "peso de assunto" da pergunta ele cobre.
  let pesoIdfTotal = 0;
  for (const t of termos) pesoIdfTotal += pesos.get(t) * idfDe(t);
  const docsCitados = docsDaPergunta(indice, consulta);
  const tokensDoDoc = docsCitados ? new Map(Array.from(docsCitados, function (e) { return [e[0], tokensDoDesignador(e[1])]; })) : null;
  for (const i of candidatos(indice, termos, conceitos)) {
    const d = indice.docs[i];
    let score = 0, achou = 0;
    if (previa) { score = previa.score[i]; achou = previa.achou[i]; }
    else for (const t of termos) {
      const f = d.tf[t];
      if (!f) continue;
      const w = pesos.get(t);
      achou += w;
      const idf = idfDe(t);
      score += w * idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * d.len / (indice.avg || 1)));
    }
    // Lei escreve "benefício de prestação continuada" por extenso e quem pergunta digita "BPC": quando o trecho traz TODAS as palavras
    // da forma por extenso, a sigla conta como encontrada (senão o artigo que define o BPC perde para quem só repete a sigla).
    for (const g of siglas) {
      if (d.tf[g.t]) continue;
      let menor = Infinity;
      for (const e of g.exp) menor = Math.min(menor, d.tf[e] || 0);
      if (!menor || menor === Infinity) continue;
      const idf = idfDe(g.t);
      score += PESO_SIGLA_POR_EXTENSO * idf * (menor * (k1 + 1)) / (menor + k1 * (1 - b + b * d.len / (indice.avg || 1)));
      achou += pesos.get(g.t) || 1; // a sigla vale 1 na cobertura
    }
    // Gíria do trabalho ("cesta básica") achada pelos termos técnicos da norma ("benefício eventual"): ver CONCEITOS.
    for (const g of conceitos) {
      let achados = 0, s = 0;
      for (const e of g.exp) {
        const f = d.tf[e];
        if (!f) continue;
        achados++;
        const idf = idfDe(e);
        s += idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * d.len / (indice.avg || 1)));
      }
      if (achados / g.exp.length < 0.5) continue;
      score += PESO_CONCEITO * s;
      let jaAchou = 0;
      for (const t of g.frase) if (d.tf[t]) jaAchou += pesos.get(t) || 1;
      achou += Math.max(0, g.pesoFrase - jaAchou);
    }
    // Vizinhas aprendidas da base: palavras que andam com as da pergunta nos trechos da própria base (ver vizinhosDaConsulta).
    if (vizinhas.length) {
      let sv = 0;
      for (const e of vizinhas) {
        const f = d.tf[e];
        if (!f) continue;
        sv += idfDe(e) * (f * (k1 + 1)) / (f + k1 * (1 - b + b * d.len / (indice.avg || 1)));
      }
      score += PESO_VIZINHA * sv;
    }
    const cobertura = Math.min(1, achou / pesoTotal);
    if (score >= minScore && cobertura >= minCobertura) {
      const fPista = fatorPista(d.c.doc, consultaNorm);
      let ordem = score * (PESO_TIPO[d.c.tipo || 'norma'] || 1) * fatorPreferido(preferir, d.c.doc) * fatorLocal(d.c, municipiosPergunta, querDado, querCenso) * fPista;
      if (docsCitados && docsCitados.has(d.c.doc)) ordem *= PESO_DOC_CITADO;
      if (expansoesDefinicao.length) {
        const inicio = normalizar(String(d.c.texto).slice(0, 220));
        if (expansoesDefinicao.some(function (e) { return defineASigla(inicio, e); })) ordem *= PESO_DEFINICAO;
      }
      const rar = coberturaPorRaridade(d, termos, pesos, siglas, conceitos, idfDe, pesoIdfTotal, tokensDoDoc && tokensDoDoc.get(d.c.doc) || null);
      res.push({ trecho: d.c, score, cobertura, coberturaIdf: rar.cob, ancora: rar.ancora, ordem, tetoAderencia, pista: fPista > 1 });
    }
  }
  res.sort((x, y) => y.ordem - x.ordem);
  // O mesmo assunto de diagnóstico repetido em vários documentos (Boa Vista aparece em três): fica só o melhor.
  const assuntosVistos = new Set();
  for (let i = 0; i < res.length; i++) {
    if (!RE_DOC_DIAGNOSTICO.test(res[i].trecho.doc || '')) continue;
    const chave = assuntoDoDiagnostico(res[i].trecho);
    if (!chave) continue;
    if (assuntosVistos.has(chave)) { res.splice(i, 1); i--; } else assuntosVistos.add(chave);
  }
  // No máximo MAX_POR_DOC trechos do mesmo documento; se faltar resultado, completa com os que ficaram de fora.
  const escolhidos = [], sobras = [], porDoc = Object.create(null);
  for (const r of res) {
    if (escolhidos.length >= k) break;
    const n = porDoc[r.trecho.doc] || 0;
    if (n < MAX_POR_DOC) { porDoc[r.trecho.doc] = n + 1; escolhidos.push(r); } else sobras.push(r);
  }
  while (escolhidos.length < k && sobras.length) escolhidos.push(sobras.shift());
  escolhidos.sort((x, y) => y.ordem - x.ordem);
  return escolhidos;
}

// Pergunta curta de seguimento ("e o horário?", "e para adolescente?") sozinha não acha norma:
// junta a pergunta anterior do usuário (sem dado pessoal, o chamador já filtrou) para a busca.
export function consultaComContexto(pergunta, historico) {
  if (tokenizar(pergunta).length > 2 || !Array.isArray(historico)) return pergunta;
  for (let i = historico.length - 1; i >= 0; i--) {
    const h = historico[i];
    if (h && h.papel === 'usuario' && h.texto) return String(h.texto).slice(0, 300) + ' ' + pergunta;
  }
  return pergunta;
}

// "AAAA-MM-DD" -> "dd/mm/aaaa" ('' se não for uma data nesse formato)
function dataBR(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v == null ? '' : v));
  return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
}

// Texto da vigência de uma fonte ou trecho ({ vigencia, vigenciaAte, vigenciaNota }): "em vigor desde 01/10/2026 (nota)".
// hoje (AAAA-MM-DD, opcional) decide entre "em vigor" e "vigência encerrada". '' quando não há data.
export function vigenciaTexto(x, hoje) {
  const o = x || {};
  const de = dataBR(o.vigencia);
  if (!de) return '';
  const ate = dataBR(o.vigenciaAte);
  const nota = o.vigenciaNota ? ' (' + String(o.vigenciaNota).replace(/[<>]/g, ' ').slice(0, 160) + ')' : '';
  if (!ate) return 'em vigor desde ' + de + nota;
  const encerrada = /^\d{4}-\d{2}-\d{2}$/.test(String(hoje || '')) && String(hoje) > o.vigenciaAte;
  return (encerrada ? 'vigência encerrada: de ' : 'vigência de ') + de + ' a ' + ate + nota;
}

// Como a fonte aparece para a pessoa (e como o Worker a devolve). "tipo" só vai quando NÃO é norma
// (orientação técnica e material de apoio não obrigam, e o app precisa poder dizer isso).
export function fonteDe(trecho, achado) {
  const f = { documento: trecho.titulo || trecho.doc, norma: trecho.norma, ano: trecho.ano, referencia: trecho.referencia };
  if (trecho.tipo && trecho.tipo !== 'norma') f.tipo = trecho.tipo;
  // revisao: 'conferido' (conferida com o original) ou 'pendente' (ainda não); a tela mostra o selo
  if (trecho.revisao === 'conferido' || trecho.revisao === 'pendente') f.revisao = trecho.revisao;
  // vigência (só quando o documento ou a seção traz a data): desde quando a regra vale, até quando (se já acabou) e uma nota curta
  if (trecho.vigencia) {
    f.vigencia = trecho.vigencia;
    if (trecho.vigenciaAte) f.vigenciaAte = trecho.vigenciaAte;
    if (trecho.vigenciaNota) f.vigenciaNota = trecho.vigenciaNota;
  }
  // aderencia (só quando a seleção a calculou): o quanto o trecho responde ESTA pergunta (alta, media, baixa)
  if (achado && achado.aderencia) f.aderencia = achado.aderencia;
  return f;
}

// "Qual a diferença entre CRAS e CREAS?": uma busca só mistura os dois assuntos e acaba trazendo trechos que citam um deles de passagem.
// Aqui cada lado é buscado separado (como pergunta de definição) e os resultados se alternam, para a IA receber os dois.
const RE_COMPARACAO = /\b(?:diferenca|diferencas|diferenciar|diferencia|difere|distincao|comparar|comparacao|compare)\s+(?:entre\s+|de\s+|do\s+|da\s+)?(.+?)\s+(?:e|x|vs|versus|ou|com|para)\s+(?:o\s+|a\s+|os\s+|as\s+)?(.+)$/;

export function ladosDaComparacao(consulta) {
  const m = RE_COMPARACAO.exec(normalizar(consulta));
  if (!m) return null;
  const limpar = function (t) { return t.replace(/^(?:o|a|os|as)\s+/, '').trim(); };
  const lados = [limpar(m[1]), limpar(m[2])];
  // cada lado precisa ter assunto próprio, e os dois têm de ser diferentes
  if (lados.some(function (l) { return tokenizar(l).length === 0 || l.split(' ').length > 6; })) return null;
  if (lados[0] === lados[1]) return null;
  return lados;
}

export function buscarPergunta(indice, consulta, opcoes = {}) {
  const lados = ladosDaComparacao(consulta);
  const k = opcoes.k || 3;
  if (!lados || k < 2) return buscar(indice, consulta, opcoes);
  const metade = Math.ceil(k / 2);
  const listas = lados.map(function (l) { return buscar(indice, 'o que e ' + l, Object.assign({}, opcoes, { k: metade })); });
  if (listas.some(function (l) { return !l.length; })) return buscar(indice, consulta, opcoes);
  const saida = [], vistos = new Set();
  for (let i = 0; saida.length < k && i < metade; i++) {
    for (const l of listas) {
      const r = l[i];
      if (r && !vistos.has(r.trecho) && saida.length < k) { vistos.add(r.trecho); saida.push(r); }
    }
  }
  // sobrou vaga (lados repetidos): completa com a busca da pergunta inteira
  if (saida.length < k) for (const r of buscar(indice, consulta, opcoes)) if (saida.length < k && !vistos.has(r.trecho)) { vistos.add(r.trecho); saida.push(r); }
  return saida;
}

// ------------------------------------------------------------------ seleção das fontes
// buscarPergunta traz os "k melhores" por nota, mesmo quando só o primeiro responde: o resto é ruído que vai para a IA (que pode citá-lo)
// e para a pessoa (que lê "Fonte:" de algo que nada tem a ver com a pergunta). buscarFontes escolhe QUAIS trechos valem, em quatro passos:
//   1. pergunta que cita artigo e documento ("art. 17 da NOB/SUAS"): o artigo pedido vem primeiro, e só ele (e o documento citado) completa as vagas;
//   2. descarta o trecho que cobre pouco do que a pergunta tem de raro (cobertura por raridade) ou que está muito abaixo do melhor;
//   3. tira repetição (a mesma página em "parte 1" e "parte 2");
//   4. marca a aderência de cada trecho à pergunta (alta, media, baixa), para a IA e o rodapé saberem o quanto confiar.
// Só ENCOLHE ou reordena o que buscarPergunta já traria (a exceção é o artigo pedido por nome, que entra mesmo sem bater palavras).
export const MIN_COBERTURA_RARIDADE = 0.33;
export const CORTE_RELATIVO = 0.45;
const PISO_COBERTURA_CONTAGEM = 0.35;
const PISO_SEM_ANCORA = 1.25; // sem a âncora, só entra quem pontua 25% acima do melhor que a tem

function chaveDeRepeticao(t) {
  return (t.doc || '') + '|' + String(t.referencia || '').replace(/\s*\(parte \d+(?: de \d+)?\)/g, '').trim();
}

// ------------------------------------------------------------------ erro de digitação
// "bolça familia", "condicionalidadi", "cadastro unico" com letra trocada: a palavra não existe no índice e a busca a ignora, perdendo o assunto.
// Para cada palavra que o índice não conhece, procura no vocabulário uma raiz a UMA letra de distância (troca, falta, sobra ou duas letras
// invertidas), com a mesma letra inicial, e ACRESCENTA a palavra corrigida à consulta (a original fica, então nome de bairro ou de unidade que
// a base não tem não se perde). Palavra curta, número e palavra que o índice já conhece não são mexidas.
const CACHE_VOCAB = new WeakMap();

function vocabularioDe(indice) {
  let v = CACHE_VOCAB.get(indice);
  if (!v) {
    v = Object.keys(indice.df).filter(function (t) { return t.length >= 4 && indice.df[t] >= 2 && raiz(t) === t; });
    CACHE_VOCAB.set(indice, v);
  }
  return v;
}

// Distância de edição igual a 1 (troca, inserção, remoção ou duas letras vizinhas invertidas).
function umaLetraDeDiferenca(a, b) {
  if (a === b) return false;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) {
    if (a.slice(i + 1) === b.slice(i + 1)) return true;                                  // uma letra trocada
    return i + 1 < la && a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2); // duas invertidas
  }
  return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);         // uma sobra ou uma falta
}

export function corrigirDigitacao(indice, consulta) {
  if (!indice || !indice.df || !consulta) return consulta;
  const achadas = [];
  const vistas = new Set();
  for (const t of normalizar(consulta).split(' ')) {
    if (t.length < 5 || /\d/.test(t) || STOP.has(t) || SIGLAS[t] || vistas.has(t)) continue;
    vistas.add(t);
    const r = raiz(t);
    if (r.length < 4 || indice.df[r]) continue;
    let melhor = null;
    for (const cand of vocabularioDe(indice)) {
      if (cand[0] !== r[0] || !umaLetraDeDiferenca(r, cand)) continue;
      if (!melhor || indice.df[cand] > indice.df[melhor]) melhor = cand;
    }
    if (melhor) achadas.push(melhor);
  }
  return achadas.length ? consulta + ' ' + achadas.join(' ') : consulta;
}

// opcoes: { k, preferir, modo, temDiretorio } (modo 'consulta' com diretório do app: a pergunta é de unidade, e norma só entra se for forte).
export function buscarFontes(indice, consulta, opcoes = {}) {
  if (!indice || !indice.N) return [];
  consulta = corrigirDigitacao(indice, consulta);
  const k = Math.max(1, opcoes.k || K_PADRAO);
  const deUnidade = opcoes.modo === 'consulta' && opcoes.temDiretorio === true;
  const alvo = deUnidade ? Math.min(k, 3) : k;
  const ref = referenciaExata(indice, consulta, alvo);
  const lados = ladosDaComparacao(consulta);
  // Pergunta longa dilui a cobertura por contagem ("posso dar cesta básica para família que recebe bolsa família?" perdia o decreto dos benefícios
  // eventuais): aqui o piso por contagem é mais baixo, e quem decide são a cobertura por raridade, o termo âncora e a distância do melhor.
  const bruto = buscarPergunta(indice, consulta, { k: alvo + 4, preferir: opcoes.preferir || null, minCobertura: PISO_COBERTURA_CONTAGEM });
  // Termo âncora: se algum trecho traz o termo mais característico da pergunta, os que não o trazem ficam de fora.
  // O termo mais raro às vezes é um verbo solto ("moram", "caiu"): trecho sem a âncora só sai se também pontua bem abaixo do melhor que a traz.
  const comAncora = bruto.filter(function (r) { return r.ancora; });
  const melhorComAncora = comAncora.reduce(function (m, r) { return Math.max(m, r.ordem); }, 0);
  const pool = comAncora.length ? bruto.filter(function (r) { return r.ancora || r.ordem >= melhorComAncora * PISO_SEM_ANCORA; }) : bruto;
  const maxOrdem = pool.reduce(function (m, r) { return Math.max(m, r.ordem); }, 0);
  const corte = deUnidade ? 0.7 : CORTE_RELATIVO;
  let lista = pool.filter(function (r) {
    if (r.coberturaIdf < MIN_COBERTURA_RARIDADE) return false;
    if (!lados && r.ordem < maxOrdem * corte) return false; // na comparação cada lado tem o seu melhor: a régua do melhor geral não vale
    return true;
  });
  const rotular = function (r, maximo) {
    const rel = maximo > 0 ? r.ordem / maximo : 1;
    r.aderencia = r.exata || (rel >= 0.7 && r.coberturaIdf >= 0.75) ? 'alta' : (rel >= 0.45 && r.coberturaIdf >= 0.5) || (r.pista && rel >= 0.9 && r.coberturaIdf >= 0.4) ? 'media' : 'baixa';
    return r;
  };
  let saida;
  if (ref && ref.exatos.length) {
    // O artigo pedido, e só depois o que a busca achou DENTRO do documento citado.
    saida = ref.exatos.slice();
    if (saida.length < 2) for (const r of lista) if (ref.docs.has(r.trecho.doc) && r.aderencia !== 'baixa') saida.push(r);
  } else if (ref && ref.pediuArtigo) {
    // Pediu um artigo de um documento que a base tem, mas esse artigo não está na base (ex.: art. 5 da CF, que só tem extratos): nada de
    // trecho de outro documento fingindo ser resposta. O que for do documento citado vai como aproximação, marcado de aderência baixa.
    saida = lista.filter(function (r) { return ref.docs.has(r.trecho.doc); }).slice(0, 2).map(function (r) { r.limiteDeAderencia = 'baixa'; return r; });
  } else {
    saida = lista;
  }
  const vistos = new Set();
  const unicos = [];
  for (const r of saida) {
    const chave = chaveDeRepeticao(r.trecho);
    if (vistos.has(chave) || vistos.has(r.trecho)) continue;
    vistos.add(chave); vistos.add(r.trecho);
    unicos.push(r);
  }
  const maxFinal = unicos.reduce(function (m, r) { return Math.max(m, r.exata ? 0 : r.ordem); }, 0);
  unicos.forEach(function (r) {
    rotular(r, maxFinal);
    if (r.limiteDeAderencia) r.aderencia = r.limiteDeAderencia;
    else if (r.tetoAderencia === 'media' && r.aderencia === 'alta') r.aderencia = 'media'; // muita palavra da pergunta a base não conhece
  });
  // Com ao menos duas fontes que respondem de verdade, as de aderência baixa saem. Sem isso (a base não tem o assunto), ficam no máximo 3,
  // marcadas como baixa: a IA e a pessoa sabem que é o mais próximo, não uma resposta.
  const boas = unicos.filter(function (r) { return r.aderencia !== 'baixa'; });
  const final = boas.length >= 2 ? boas : unicos.slice(0, Math.max(boas.length, Math.min(alvo, 3)));
  return final.slice(0, alvo);
}

// Conhecimento de psicologia NO APARELHO: o chat responde e busca conceitos, autores, abordagens, psicopatologia, avaliação e psicologia social
// sem IA, sem rede e sem cota, a partir dos roteiros de psicologia do Paulus (shared/psicologia-saber-dados.mjs, gerado por scripts/gerar-psicologia-saber.mjs).
//
//   pslResponder(pergunta)  -> { tipo:'psicologia', texto, sugestoes, avisos, ... } | null
//
// Cinco jeitos de uso:
//   1) conceito:   "o que é dissonância cognitiva?", "quem foi Piaget", "teoria do apego"
//   2) comparação: "diferença entre TCC e psicanálise", "compare behaviorismo e humanismo"
//   3) busca:      "buscar em psicologia: luto", "psicologia: resiliência", "o que a psicologia diz sobre sono"
//   4) menu:       "o que você sabe de psicologia?", "temas de psicologia"
//   5) seguimento: "mais", "continue" logo depois de uma resposta daqui
// Regra de ouro: na dúvida devolve null e a pergunta segue para a IA. Caso concreto (meu filho, essa família), decisão, texto a produzir,
// tema de risco (suicídio, violência, crise) e pergunta de norma nunca saem daqui. Nada aqui diagnostica nem dá parecer.
// Os nomes têm prefixo psl/PSL porque o arquivo do navegador junta todos os módulos num só escopo (scripts/build.mjs).

import { normalizar, tokenizar } from './busca.mjs';
import { PSL_SABER } from './psicologia-saber-dados.mjs';

const PSL_AVISO = 'Resposta feita neste aparelho, sem IA e sem rede, a partir dos roteiros de psicologia do Paulus. É material de estudo: não é parecer, diagnóstico nem norma. Confira autores e datas nos livros.';
const PSL_MAX_PALAVRAS = 26;
const PSL_TETO_TEXTO = 1500;

// Risco de vida, violência e crise: o cartão de socorro e a IA cuidam; aqui nunca.
const PSL_RE_SENSIVEL = /\b(?:suicid\w*|autolesao|automutil\w*|me matar|se matar|matar|morrer|violencia|violent\w*|abuso\w*|estupr\w*|maus tratos|agress\w*|ameaca\w*|denunci\w*|crise|surto|overdose|tortura|negligencia)\b/;
// Caso concreto, decisão ou pessoa real: vai para a IA e para a discussão em equipe.
const PSL_RE_CASO = /\b(?:meu|minha|meus|minhas|nosso|nossa|ele|ela|eles|elas|essa|esse|dele|dela|familia|paciente|usuari[oa]|atendid[oa]|caso|situacao|devo|posso|preciso|estou|estamos|tenho|filho|filha)\b/;
// Texto a produzir, conta ou ferramenta: outro caminho.
const PSL_RE_TAREFA = /\b(?:escreva|redija|elabore|monte|crie|gere|faca|calcule|simule|resuma|traduza|corrija|abra|abrir|fechar|feche|encerrar|mostre|mostrar|ative|ativar|ligue|ligar|desenhe|grafico|tabela|planilha|pdf|relatorio|oficio|parecer|laudo)\b/;
// Pergunta de norma ou de operação do SUAS: a base de normas responde (a menos que a pessoa diga "psicologia").
const PSL_RE_NORMA = /\b(?:lei|decreto|portaria|artigo|art|nob|loas|paif|paefi|cras|creas|bolsa familia|cadunico|cad unico|bpc|valor|prazo|endereco|telefone|horario|resolucao)\b/;
const PSL_RE_ABERTURA = /^(?:(?:por favor|oi|ola|paulus)\s+)*(?:me\s+)?(?:diga|diz|conte|fale|fala|explique|explica|me explica|explicar|define|defina|o que (?:e|sao|significa|quer dizer|a psicologia diz sobre|diz|dizem)|que (?:e|sao)|quem (?:foi|e|era|sao)|qual(?:is)? (?:e|sao|foi|eram)|como (?:funciona|funcionam|surgiu|surgem|se forma|se formam|se chama)|para que serve|por ?que|existe|existem|me fala|me fale|quero (?:saber|entender|aprender)|(?:pode|poderia) (?:me )?explicar)\b/;
const PSL_RE_BUSCA = /^(?:(?:por favor|paulus)\s+)*(?:(?:buscar|busque|busca|pesquisar|pesquise|procurar|procure|encontrar|encontre|listar|liste)\s+(?:(?:em|na|no|sobre|de)\s+)*psicologia\s*(.*)|psicologia\s+(.+)|(?:o que )?a psicologia (?:diz|fala|explica|sabe) (?:sobre|a respeito de|de)\s+(.+))$/;
const PSL_RE_MENU = /^(?:(?:por favor|paulus)\s+)*(?:o que (?:voce|vc|o paulus) (?:sabe|conhece|tem) (?:de|sobre|em) psicologia|(?:quais|que) (?:sao )?(?:os )?(?:temas|assuntos|topicos|areas|ramos|conteudos|materias) (?:de|da|em|sobre) psicologia(?: (?:voce|vc) (?:tem|sabe|conhece))?|(?:indice|menu|mapa|lista|sumario) (?:de|da) psicologia|(?:temas|assuntos|areas|topicos) (?:de|da) psicologia|psicologia)\s*\??$/;
const PSL_RE_MAIS = /^(?:(?:por favor|paulus)\s+)*(?:mais|continue|continua|continuar|prossiga|segue|tem mais|ha mais|mais detalhes|mais um pouco|aprofunde|aprofunda|aprofundar|e depois|o que mais)\s*\??$/;
const PSL_RE_COMPARA = /\b(?:diferenca|diferencas|diferem|diferente|compare|comparar|comparacao|comparando|versus|vs)\b|\sx\s/;

// Palavras que não ajudam a achar o tema (saem da pergunta antes de comparar).
const PSL_PALAVRAS_GENERICAS = new Set(('psicologia psicologico psicologica psicologicos conceito conceitos teoria teorias abordagem significa significado definicao definir exemplo exemplos ' +
  'diferenca diferencas entre sobre funciona funcionam funcionamento explique explica explicar termo ideia autor autora pessoa pessoas surgiu surgem quando onde porque como ' +
  'psicologo psicologa psiquiatra quem foi era qual quais serve quero saber entender aprender diga conte fale fala conta mim para pode poderia existe existem').split(' '));

// Siglas e grafias que as pessoas digitam; viram a forma por extenso antes de comparar com os roteiros.
const PSL_SIGLAS = {
  tcc: 'terapia cognitivo comportamental', tept: 'estresse pos traumatico', tdah: 'tdah transtorno deficit atencao hiperatividade', tea: 'autismo espectro autista',
  tag: 'ansiedade generalizada', toc: 'obsessivo compulsivo', tdi: 'identidade dissociativo', satepsi: 'satepsi testes psicologicos',
  piaget: 'piaget', burnout: 'burnout esgotamento',
  freud: 'freud psicanalise', jung: 'jung analitica', lacan: 'lacan psicanalise', rogers: 'rogers humanista', skinner: 'skinner comportamental condicionamento',
  behaviorismo: 'comportamental behaviorismo', gestalt: 'gestalt', qi: 'inteligencia qi'
};

// Grafias alternativas: trocadas pela usada nos roteiros.
const PSL_GRAFIAS = { vygotsky: 'vigotski', vigotsky: 'vigotski', vygotski: 'vigotski', vigotski: 'vigotski', vygotskiano: 'vigotski', 'burn out': 'burnout', 'big 5': 'big five' };

let pslIndice = null;
let pslUltimo = null;   // { id, vistas } para "mais" logo depois de uma resposta daqui

function pslMontarIndice() {
  if (pslIndice) return pslIndice;
  const df = new Map();
  const entradas = PSL_SABER.map(function (e) {
    const titulo = new Set(tokenizar(e.n));
    const gatilho = new Set(tokenizar(e.q));
    const linhas = e.l.map(function (l) { return new Set(tokenizar(l)); });
    const todos = new Set(titulo);
    for (const t of gatilho) todos.add(t);
    for (const s of linhas) for (const t of s) todos.add(t);
    for (const t of todos) df.set(t, (df.get(t) || 0) + 1);
    const generica = e.g === 'Guia de estudo' || /(?:glossario|visao-geral|mapa)/.test(e.i);
    const palavras = new Set(normalizar(e.n + ' ' + e.q + ' ' + e.l.join(' ')).split(' '));
    return { e: e, generica: generica, palavras: palavras, titulo: titulo, gatilho: gatilho, linhas: linhas, nn: normalizar(e.n), gat: e.q.split(';').map(function (g) { return normalizar(g); }).filter(Boolean) };
  });
  pslIndice = { entradas: entradas, df: df, n: entradas.length };
  return pslIndice;
}
function pslIdf(ix, t) { return Math.log(1 + ix.n / (1 + (ix.df.get(t) || 0))); }

function pslExpandir(texto) {
  let n = ' ' + normalizar(texto) + ' ';
  for (const k of Object.keys(PSL_GRAFIAS)) if (n.indexOf(' ' + k + ' ') !== -1) n = n.split(' ' + k + ' ').join(' ' + PSL_GRAFIAS[k] + ' ');
  for (const k of Object.keys(PSL_SIGLAS)) {
    if (n.indexOf(' ' + k + ' ') !== -1) n = n.split(' ' + k + ' ').join(' ' + k + ' ' + PSL_SIGLAS[k] + ' ');
  }
  return n.trim();
}
function pslTermos(consulta) {
  const limpa = pslExpandir(consulta).split(' ').filter(function (p) { return p && !PSL_PALAVRAS_GENERICAS.has(p); }).join(' ');
  return Array.from(new Set(tokenizar(limpa)));
}

// Pontua cada entrada pela pergunta. Peso: termo no título 4, nos gatilhos 1,5, nas linhas 1; some até 2 x a fração de linhas que o citam,
// para o roteiro que mais fala do assunto ganhar. Devolve { termos, lista:[{ x, nota, cobertura, noNome, freq }] } em ordem decrescente.
function pslPontuar(ix, consulta) {
  const termos = pslTermos(consulta);
  if (!termos.length) return { termos: termos, lista: [] };
  const total = termos.reduce(function (s, t) { return s + pslIdf(ix, t); }, 0) || 1;
  const nc = normalizar(consulta);
  const lista = [];
  for (const x of ix.entradas) {
    let nota = 0, achados = 0, noNome = 0, freq = 0;
    for (const t of termos) {
      const w = pslIdf(ix, t);
      let nl = 0;
      for (const sl of x.linhas) if (sl.has(t)) nl += 1;
      const fr = x.linhas.length ? nl / x.linhas.length : 0;
      if (x.titulo.has(t)) { nota += w * 4; achados += w; noNome += 1; }
      else if (x.gatilho.has(t)) { nota += w * 1.5 + w * 2 * fr; achados += w; noNome += 1; }
      else if (nl) { nota += w * (1 + 2 * fr); achados += w; }
      freq += fr;
    }
    if (!achados) continue;
    for (const g of x.gat) if (g && g.split(' ').length >= 2 && nc.indexOf(g) !== -1) { nota += 6; break; }
    if (x.nn && x.nn.split(' ').length >= 2 && nc.indexOf(x.nn) !== -1) nota += 6;
    if (x.generica) nota *= 0.8;
    lista.push({ x: x, nota: nota / total, cobertura: achados / total, noNome: noNome, freq: freq / termos.length });
  }
  lista.sort(function (a, b) { return b.nota - a.nota; });
  return { termos: termos, lista: lista };
}

// O tema só serve se cobre a pergunta e o assunto aparece no título ou nos gatilhos (ou, numa pergunta clara, em boa parte do roteiro).
function pslMelhor(lista, termos, abre, consulta, exigeNome) {
  const melhor = lista[0];
  const seg = lista[1];
  if (!melhor) return null;
  if (consulta && !pslLiteral(melhor.x, consulta)) return null;
  if (exigeNome && !(melhor.noNome > 0)) return null;
  const minCob = termos.length === 1 ? 1 : 0.7;
  if (melhor.cobertura < minCob) return null;
  if (!(melhor.noNome > 0) && !(abre && !melhor.x.generica && melhor.cobertura >= 0.99 && melhor.freq >= 0.25)) return null;
  if (!abre && melhor.nota < 1.5) return null;
  if (seg && seg.nota > melhor.nota * 0.97 && seg.x.e.g !== melhor.x.e.g && seg.noNome >= melhor.noNome) return null;   // empate entre áreas: deixa para a IA
  return melhor;
}

// A palavra de maior peso da pergunta precisa aparecer escrita no roteiro (a raiz sozinha confunde "psicose" com "psicossocial").
function pslLiteral(x, consulta) {
  const ix = pslMontarIndice();
  let top = null, w = -1;
  for (const p of pslExpandir(consulta).split(' ')) {
    if (!p || PSL_PALAVRAS_GENERICAS.has(p)) continue;
    const t = tokenizar(p)[0];
    if (!t) continue;
    const v = pslIdf(ix, t);
    if (v > w) { w = v; top = p; }
  }
  if (!top) return true;
  const base = top.length > 4 ? top.replace(/(?:es|s)$/, '') : top;
  for (const q of x.palavras) {
    if (q === top || q === base || q === base + 's' || q === base + 'es') return true;
    if (base.length >= 9 && q.startsWith(base.slice(0, base.length - 2))) return true;
  }
  return false;
}

function pslCortar(texto, max) {
  const t = String(texto);
  if (t.length <= max) return t;
  const c = t.slice(0, max);
  const fim = Math.max(c.lastIndexOf('. '), c.lastIndexOf('; '));
  return (fim > max * 0.5 ? c.slice(0, fim + 1) : c.replace(/\s+\S*$/, '')) + ' [...]';
}

// Escolhe as linhas do roteiro: a primeira (definição) e as de maior aderência, na ordem original.
// Com "vistas" (continuação), pega as que ainda não foram mostradas, na ordem do roteiro.
function pslLinhas(x, termos, vistas) {
  const idx = x.e.l.map(function (_, i) { return i; });
  let escolhidas;
  if (vistas) escolhidas = idx.filter(function (i) { return !vistas.has(i); });
  else {
    const nota = idx.map(function (i) { let s = 0; for (const t of termos) if (x.linhas[i].has(t)) s += 1; return s; });
    const ordem = idx.slice(1).sort(function (a, b) { return nota[b] - nota[a] || a - b; }).filter(function (i) { return nota[i] > 0; }).slice(0, 4);
    escolhidas = [0].concat(ordem).sort(function (a, b) { return a - b; });
  }
  const saida = [];
  let tam = 0;
  for (const i of escolhidas) {
    const l = x.e.l[i];
    if (saida.length && tam + l.length > PSL_TETO_TEXTO) break;
    saida.push(i);
    tam += l.length;
  }
  return saida;
}

function pslMontarResposta(x, termos) {
  const sel = pslLinhas(x, termos, null);
  const corpo = sel.map(function (i) { return '- ' + pslCortar(x.e.l[i], PSL_TETO_TEXTO); }).join('\n');
  const resta = x.e.l.length - sel.length;
  pslUltimo = resta > 0 ? { id: x.e.i, vistas: new Set(sel) } : null;
  return '**' + x.e.n + '**\n' + corpo + (resta > 0 ? '\n\nTem mais neste tema: diga "mais".' : '') + '\n\n_Fonte: ' + x.e.g + ' (roteiro do Paulus)._';
}

function pslRelacionados(lista, atual, n) {
  return lista.filter(function (r) { return r.x !== atual && r.nota > 0.6; }).slice(0, n).map(function (r) { return r.x.e.n; });
}

function pslSaida(tipoLocal, texto, sugestoes, extra) {
  return Object.assign({ tipo: 'psicologia', tipoLocal: tipoLocal, texto: texto, sugestoes: sugestoes || [], fontes: [], avisos: [PSL_AVISO], pergunta: '', docs: [] }, extra || {});
}

function pslMenu() {
  const ix = pslMontarIndice();
  const grupos = new Map();
  for (const x of ix.entradas) { if (!grupos.has(x.e.g)) grupos.set(x.e.g, []); grupos.get(x.e.g).push(x.e.n); }
  const linhas = [];
  for (const [g, nomes] of grupos) linhas.push('- **' + g + '** (' + nomes.length + '): ' + nomes.slice(0, 4).map(function (n) { return n.replace(/:.*$/, ''); }).join('; ') + (nomes.length > 4 ? '; ...' : ''));
  return pslSaida('menu', 'Tenho ' + ix.n + ' temas de psicologia aqui no aparelho, para você buscar sem IA e sem internet:\n' + linhas.join('\n') + '\n\nPergunte um conceito ("o que é apego?"), compare ("diferença entre TCC e psicanálise") ou busque: "buscar em psicologia: sono".',
    ['buscar em psicologia: luto', 'o que é dissonância cognitiva?', 'psicologia: motivação']);
}

function pslBusca(termoBruto) {
  const ix = pslMontarIndice();
  const termo = String(termoBruto || '').trim().replace(/^[:\s]+/, '').replace(/[?!.]+$/, '');
  if (!termo) return pslMenu();
  const { termos, lista } = pslPontuar(ix, termo);
  if (!termos.length || !lista.length) return pslSaida('busca', 'Não achei tema de psicologia com "' + termo + '" nos roteiros daqui. Tente outra palavra (por exemplo "luto", "apego", "memória", "TCC") ou diga "temas de psicologia" para ver o índice.', ['temas de psicologia']);
  const topo = lista.slice(0, 6);
  const linhas = topo.map(function (r) { return '- **' + r.x.e.n + '** (' + r.x.e.g + '): ' + pslCortar(r.x.e.l[0], 170); });
  pslUltimo = null;
  return pslSaida('busca', 'Achei ' + lista.length + ' tema(s) de psicologia sobre "' + termo + '". Os mais próximos:\n' + linhas.join('\n') + '\n\nDiga o nome de um deles para abrir.', topo.slice(0, 3).map(function (r) { return r.x.e.n; }));
}

function pslMais(ix) {
  if (!pslUltimo) return null;
  const x = ix.entradas.find(function (e) { return e.e.i === pslUltimo.id; });
  if (!x) { pslUltimo = null; return null; }
  const sel = pslLinhas(x, [], pslUltimo.vistas);
  if (!sel.length) { pslUltimo = null; return null; }
  const corpo = sel.map(function (i) { return '- ' + pslCortar(x.e.l[i], PSL_TETO_TEXTO); }).join('\n');
  for (const i of sel) pslUltimo.vistas.add(i);
  const resta = x.e.l.length - pslUltimo.vistas.size;
  if (resta <= 0) pslUltimo = null;
  return pslSaida('mais', '**' + x.e.n + '** (continuação)\n' + corpo + (resta > 0 ? '\n\nAinda tem mais: diga "mais".' : '\n\nEra o que tenho neste tema.') + '\n\n_Fonte: ' + x.e.g + ' (roteiro do Paulus)._');
}

// "diferença entre TCC e psicanálise", "compare apego e vínculo", "behaviorismo x humanismo": acha o tema de cada lado e mostra os dois.
function pslComparar(ix, n, bruto) {
  const m = /^(?:.*?\b(?:diferenca|diferencas|diferem|diferente|compare|comparar|comparacao|comparando)\b(?: entre| de| do| da| dos| das)?\s+)?(.+?)\s+(?:e|x|versus|vs|ou|com)\s+(.+)$/.exec(n);
  if (!m) return undefined;
  const lados = [m[1], m[2]].map(function (s) { return s.replace(/^(?:a|o|as|os|um|uma)\s+/, '').trim(); });
  if (lados.some(function (s) { return !s || s.split(' ').length > 6; })) return null;
  const achados = lados.map(function (s) {
    const p = pslPontuar(ix, s);
    return pslMelhor(p.lista, p.termos, true, s, true);
  });
  if (!achados[0] || !achados[1]) return null;
  if (achados[0].x === achados[1].x) return pslSaida('conceito', pslMontarResposta(achados[0].x, pslTermos(bruto)), [], { psicologiaId: achados[0].x.e.i });
  const partes = achados.map(function (r, i) {
    const ls = r.x.e.l;
    const ap = ls.slice(0, 2).map(function (l) { return '- ' + pslCortar(l, 520); }).join('\n');
    return '**' + (i + 1) + '. ' + r.x.e.n + '**\n' + ap;
  });
  pslUltimo = null;
  return pslSaida('comparacao', 'Comparação feita com os dois roteiros, lado a lado:\n\n' + partes.join('\n\n') + '\n\nPara aprofundar um deles, diga o nome do tema.\n\n_Fonte: roteiros de psicologia do Paulus._', achados.map(function (r) { return r.x.e.n; }));
}

export function pslResponder(pergunta) {
  const bruto = String(pergunta == null ? '' : pergunta).replace(/\s+/g, ' ').trim();
  if (!bruto || bruto.length > 220) { pslUltimo = null; return null; }
  const n = normalizar(bruto);
  if (n.split(' ').length > PSL_MAX_PALAVRAS) { pslUltimo = null; return null; }
  if (PSL_RE_SENSIVEL.test(n)) { pslUltimo = null; return null; }
  const ix = pslMontarIndice();

  if (PSL_RE_MAIS.test(n)) return pslMais(ix);

  const m = PSL_RE_BUSCA.exec(n);
  if (m) return pslBusca(m[1] || m[2] || m[3] || '');
  if (PSL_RE_MENU.test(n)) { pslUltimo = null; return pslMenu(); }

  pslUltimo = null;
  if (PSL_RE_TAREFA.test(n.replace(/\bcompar\w*/g, '')) || PSL_RE_CASO.test(n)) return null;
  const diz = /\bpsicologi\w*\b/.test(n);
  if (PSL_RE_NORMA.test(n) && !diz) return null;

  if (PSL_RE_COMPARA.test(n)) {
    const c = pslComparar(ix, n, bruto);
    if (c !== undefined) return c;
  }

  const abre = PSL_RE_ABERTURA.test(n);
  const curta = n.split(' ').length <= 5;     // "dissonância cognitiva", "teoria do apego"
  if (!abre && !curta) return null;
  const { termos, lista } = pslPontuar(ix, bruto);
  if (!termos.length || !lista.length) return null;
  const melhor = pslMelhor(lista, termos, abre, bruto);
  if (!melhor) return null;
  // Frase solta, sem verbo de pergunta ("dissonância cognitiva", "teoria do apego"): pode ser comando ou nome de aba do app.
  // Só vale com duas palavras de conteúdo (ou "teoria/terapia de ...") e todas no título ou nos gatilhos do roteiro.
  if (!abre && (n.split(' ').length < 2 || melhor.noNome < termos.length || !(termos.length >= 2 || /\b(?:teoria|teorias|psicologia|conceito|abordagem|terapia)\b/.test(n)))) return null;
  return pslSaida('conceito', pslMontarResposta(melhor.x, termos), pslRelacionados(lista, melhor.x, 3), { psicologiaId: melhor.x.e.i });
}

export function pslTotal() { return PSL_SABER.length; }
export function pslReiniciar() { pslUltimo = null; }

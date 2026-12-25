// Busca por PESSOA, CURSO e dado do cadastro direto no CHAT, para a planilha anexada (cadastro do CAS: responsáveis, dependentes, oficinas).
// Roda inteiramente no aparelho: sem IA, sem rede, sem gravar nada. Usa o mesmo índice da aba "Buscar" da Central de Gráficos
// (shared/consulta-cadastro.mjs); aqui só se lê o que o chat recebeu, se reconhece o pedido e se escreve a resposta em texto.
//
//   buscaChatResponder(texto, documento)   -> resposta do chat ({ tipo:'consulta', sensivel:true, ... }) ou null (não é busca por pessoa; segue o fluxo)
//   buscaChatPedido(texto)                 -> o comando de busca contido no texto ("ficha de maria" -> "maria") ou null
//   buscaChatFontes(documento)             -> [{ nome, abas:[{ nome, linhas }] }] a partir das abas do documento lido
//   buscaChatResponderIndice(texto, ind)   -> o mesmo, sobre um índice já pronto (as planilhas lidas na aba Gráficos → Buscar pessoa ou curso)
//   buscaChatBaixarPedido(texto)           -> { formato:'pdf'|'xlsx'|'csv', op:{...} } quando o texto pede para baixar o último resultado
//
// A resposta traz `cadastro` (dados simples: tipo ficha/curso/lista, chave, itens clicáveis) e, fora do JSON, `indice` e `resultado`,
// que o console usa para montar PDF, planilha e .csv no aparelho (os mesmos botões da aba).
//
// O documento vem de console/docs.js: { nome, texto, folhas:[{ nome, texto(TSV) }], arquivos:[{ nome, texto, folhas }] }.
// Sem abas (CSV simples, um único bloco), devolve null e quem responde é a consulta de tabela (shared/consulta-tabela.mjs).
// A resposta é sempre sensível: não entra no histórico nem na memória. Testes: `node --test tests/busca-chat.test.mjs`.
import { psiDividirLinha } from './psicometria.mjs';
import { ccIndexar, ccBuscarPessoas, ccBuscarCampo, ccComando, ccFicha, ccFichaTexto, ccCurso, ccNorm, ccResumoPessoa, ccPerfil } from './consulta-cadastro.mjs';
import { bcfParecidos, bcfAnalisar, bcfFiltrar, bcfDescricao } from './busca-chat-filtros.mjs';

const BC_MAX_LISTA = 15;
const BC_BUSCA_MAX = 5000;   // a lista inteira vai para PDF/planilha; só BC_MAX_LISTA aparecem no texto
const BC_AVISO = 'Resposta feita neste aparelho, direto da planilha anexada: não foi enviada à IA nem à rede, não foi guardada no histórico e não gastou cota.';
const BC_DICA = 'Para baixar em PDF, planilha (.xlsx) ou .csv, use os botões abaixo (ou escreva "baixar em pdf").';

const bcFmt = (n) => Number(n).toLocaleString('pt-BR');
const bcResp = (texto, extra) => Object.assign({ tipo: 'consulta', busca: true, texto, sensivel: true, fontes: [], avisos: [BC_AVISO], pergunta: '', docs: [] }, extra || {});
// Dados para baixar e para abrir com um toque. `indice`, `resultado` e `fontesBusca` ficam fora do que se enumera (não vão para JSON nem para o histórico).
function bcAnexar(resp, ind, cadastro, resultado) {
  if (!resp) return resp;
  resp.cadastro = cadastro;
  bcLembrar(ind, cadastro.tipo === 'ficha' ? cadastro.chave : null);
  if (cadastro.tipo !== 'ficha') {
    const chaves = resultado && resultado.pessoas ? resultado.pessoas.map((p) => p.chave) : cadastro.tipo === 'curso' ? ccCurso(ind, cadastro.chave).participantes.map((p) => p.chave) : [];
    bcLembrarLista(ind, chaves.length && !resp.aproximado ? { chaves, desc: cadastro.consulta || cadastro.nome, mostrados: Math.min(chaves.length, BC_MAX_LISTA), quando: Date.now() } : null);
  }
  const oculto = (k, v) => Object.defineProperty(resp, k, { value: v, enumerable: false, writable: true, configurable: true });
  oculto('indice', ind);
  if (resultado) oculto('resultado', resultado);
  if (bcMemo && bcMemo.ind === ind && bcMemo.fontes) oculto('fontesBusca', bcMemo.fontes);
  return resp;
}
// Última pessoa respondida (só na memória, junto do índice, por 10 minutos) para "e o telefone?" e "e os irmãos dele?"
const BC_CONTEXTO_MS = 10 * 60 * 1000;
function bcLembrar(ind, chave) { Object.defineProperty(ind, 'bcUltima', { value: chave ? { chave, quando: Date.now() } : null, enumerable: false, writable: true, configurable: true }); }
const bcUltima = (ind) => (ind.bcUltima && Date.now() - ind.bcUltima.quando < BC_CONTEXTO_MS && ind.pessoas.has(ind.bcUltima.chave) ? ind.bcUltima.chave : null);
// Última lista (para “desses, quem faz balé?” e “ver mais”): só as chaves, na memória, pelos mesmos 10 minutos
function bcLembrarLista(ind, lista) { Object.defineProperty(ind, 'bcLista', { value: lista, enumerable: false, writable: true, configurable: true }); }
const bcListaAtual = (ind) => (ind.bcLista && Date.now() - ind.bcLista.quando < BC_CONTEXTO_MS ? ind.bcLista : null);
const BC_NEGA = /\b(nao|sem|exceto|fora|nem|nunca|menos(?! de\b))\b/;
const BC_NAO_ENTENDI = 'Não consegui aplicar o “não” desse jeito, e prefiro não devolver a lista ao contrário. Tente, por exemplo, “quem não mora no <bairro>”, “quem não faz <curso>” ou “quem está sem telefone”.';
const bcItemPessoa = (p, sub) => ({ rotulo: p.nome, sub: sub || (p.papeis || []).join(', '), pedido: 'ficha de ' + p.nome });
const bcItemCurso = (nome, sub) => ({ rotulo: nome, sub: sub || '', pedido: 'curso ' + nome });

// ------------------------------------------------------------------ leitura das abas (TSV do console/docs.js -> linhas)
// A célula volta a ser número quando parece número (data em série do Excel, NIS sem zero à esquerda...), como o leitor de planilha entrega.
function bcCelula(v) {
  if (/^-?[1-9]\d{0,13}(\.\d+)?$/.test(v) || v === '0') { const n = Number(v); if (Number.isFinite(n)) return n; }
  return v;
}
function bcLinhas(texto) {
  return String(texto || '').split(/\r?\n/).map((l) => (l.trim() === '' ? [] : psiDividirLinha(l, '\t').map(bcCelula)));
}
export function buscaChatFontes(documento) {
  if (!documento || typeof documento !== 'object') return [];
  const arqs = Array.isArray(documento.arquivos) && documento.arquivos.length ? documento.arquivos : [documento];
  const fontes = [];
  arqs.forEach((a) => {
    if (!a || !Array.isArray(a.folhas) || !a.folhas.length) return;
    const abas = a.folhas.filter((f) => f && typeof f.texto === 'string' && f.texto.trim()).map((f) => ({ nome: f.nome || 'Aba', linhas: bcLinhas(f.texto) }));
    if (abas.length) fontes.push({ nome: a.nome || documento.nome || 'planilha', abas });
  });
  return fontes;
}

// O índice de 1.700 pessoas leva um instante: guarda o último (uma planilha por vez em uso).
let bcMemo = null;
function bcChave(doc) {
  const arqs = Array.isArray(doc.arquivos) && doc.arquivos.length ? doc.arquivos : [doc];
  return arqs.map((a) => (a.nome || '') + ':' + String((a.folhas || []).length) + ':' + String((a.folhas || []).reduce((s, f) => s + String(f.texto || '').length, 0))).join('|');
}
function bcIndice(doc) {
  const k = bcChave(doc);
  if (bcMemo && bcMemo.k === k) return bcMemo.ind;
  let ind = null, fontes = null;
  try { fontes = buscaChatFontes(doc); ind = fontes.length ? ccIndexar(fontes) : null; } catch (e) { ind = null; }
  if (ind && !ind.pessoas.size) ind = null;
  bcMemo = { k, ind, fontes: ind ? fontes : null };
  return ind;
}

// ------------------------------------------------------------------ reconhecimento do pedido
const BC_FILLER = '(?:(?:por favor|paulus|pode|poderia|consegue|quero|preciso|gostaria de|me)[,\\s]+)*';
const BC_VERBO = '(?:buscar|busque|procurar|procure|pesquisar|pesquise|achar|ache|encontrar|encontre|localizar|localize|consultar|consulte|ver|veja|mostrar|mostre|abrir|abra|listar|liste)';
const BC_ONDE = '(?:(?:n[oa]s?|d[oa]s?)\\s+(?:cadastros?|planilhas?|tabelas?|bases?|listas?|arquivos?)\\s*(?:de|do|da|:)?\\s*)?';

// Jeito falado de pedir: "me mostra", "você pode achar", "tem alguma Ana?", "procura o Thiago". Vale só quando a busca ACHA alguém (senão a conversa segue).
const BC_FALADO = /^(?:(?:por favor|paulus|oi|ei|entao|então|agora)[,\s]+)*(?:(?:voce|você|vc)\s+)?(?:(?:pode|poderia|consegue)\s+)?(?:(?:eu\s+)?(?:quero|queria|preciso|gostaria)\s+(?:de\s+)?)?(?:me\s+)?(?:(?:busca|buscar|procura|procurar|acha|achar|mostra|mostrar|abre|abrir|ver|vê|encontra|encontrar|pesquisa|pesquisar|consulta|consultar|puxa|puxar|saber)\s+(?:(?:pra|para)\s+mim\s+)?|(?:tem|existe|há|ha)\s+(?:algum|alguma|alguém chamado|alguem chamado)\s+|cad[eê]\s+)?/i;
const BC_NAO_CADASTRO = /\b(google|internet|web|youtube|site|portaria|lei|resolucao|decreto|noticia|noticias|artigo|artigos|agenda|mapa|pdf|busca ativa)\b/;
function bcFalado(s) {
  const m = BC_FALADO.exec(s); if (!m || !m[0].trim()) return null;
  const resto = s.slice(m[0].length).replace(/[?!.]+$/, '').replace(/^(?:(?:n[oa]s?)\s+(?:cadastro|planilha|lista)\s+)?(?:(?:a|o|as|os)\s+)?(?:(?:ficha|dados|cadastro|registro)\s+)?(?:(?:de|do|da)\s+)?/i, '').trim();
  return resto && resto !== s ? resto : null;
}

// Campos que se pergunta de uma pessoa ("telefone da Ana", "qual o bairro do Caio"): rótulo no texto -> classe
const BC_CAMPOS = [
  ['contato', /\b(?:telefones?|contatos?|celular(?:es)?|whatsapp|zap|numero d[aoe](?! (?:cpf|nis|rg|documento))|fone)\b/],
  ['doc', /\b(?:cpf|nis|rg|rnm|documentos?|identidade)\b/],
  ['idade', /\b(?:idade|quantos anos)\b/],
  ['nascimento', /\b(?:nascimento|nasceu|aniversario|data de nascimento)\b/],
  ['bairro', /\bbairro\b/],
  ['escola', /\b(?:escola|colegio)\b/],
  ['renda', /\b(?:renda|salario)\b/],
  ['responsavel', /\b(?:respons[aá]vel|mae|pai)\b/],
  ['endereco', /\b(?:endereco|rua|mora|moradia)\b/],
  ['cursos', /\b(?:cursos?|oficinas?|atividades?|participa)\b/],
  ['sexo', /\b(?:sexo|genero)\b/],
  ['condominio', /\bcondominio\b/],
  ['serie', /\b(?:serie|ano escolar)\b/],
  ['escolaridade', /\bescolaridade\b/],
  ['nacionalidade', /\bnacionalidade\b/],
  ['familia', /\b(?:familia|dependentes?|filhos?|irmaos?)\b/]
];
const BC_PALAVRAS_PERGUNTA = new Set(['qual', 'quais', 'quem', 'que', 'como', 'onde', 'e', 'eh', 'era', 'sao', 'o', 'a', 'os', 'as', 'um', 'uma', 'de', 'da', 'do', 'das', 'dos', 'numero', 'num', 'dado', 'dados', 'informacao', 'informacoes', 'ficha', 'cadastro', 'da', 'me', 'diga', 'passe', 'informe', 'mostre', 'por', 'favor', 'paulus', 'tem', 'moram', 'mora', 'fica', 'estuda', 'estudam', 'na', 'no', 'em', 'planilha', 'tabela', 'base', 'completo', 'completa', 'inteira', 'inteiro', 'todos', 'todas', 'quantos', 'anos', 'quero', 'queria', 'saber', 'preciso', 'me', 'pode', 'voce', 'mim', 'para', 'pra', 'pela', 'pelo', 'ele', 'ela', 'dele', 'dela', 'mostra', 'busca', 'procura', 'ver', 'fala', 'dados', 'faz', 'fazem', 'frequenta']);

// Tira o enfeite do começo e devolve o texto em torno do nome. null quando não parece pedido sobre pessoa/curso.
export function buscaChatPedido(texto) {
  const s = String(texto == null ? '' : texto).replace(/\s+/g, ' ').trim();
  if (!s || s.length > 160) return null;
  let m;
  // "buscar no cadastro maria", "procure ficha de maria", "ver dados da maria"
  const re = new RegExp('^' + BC_FILLER + BC_VERBO + '\\s+' + BC_ONDE + '(?:(?:a |o |as |os )?(?:ficha|dados|cadastro|registro|informa[cç][oõ]es)\\s+)?(?:(?:de|do|da|dos|das)\\s+)?(.+)$', 'i');
  if ((m = re.exec(s))) { const r = m[1].trim(); return r || null; }
  // "ficha de maria", "dados da maria", "quem é maria", "cadastro de maria"
  if ((m = new RegExp('^' + BC_FILLER + '(?:a |o )?(?:ficha|dados|cadastro|registro|quem (?:[eé]|foi)(?![a-zà-ÿ]))\\s*(?:(?:de|do|da|dos|das|:)\\s*)?(.+)$', 'i').exec(s))) return m[1].trim() || null;
  // comandos curtos do próprio cadastro: cpf/nis/rg + número, curso/oficina X, cursos
  if (/^(?:cpf|nis|rg|rnm|doc(?:umento)?)\s*:?\s*\S+/i.test(s)) return s;
  if (/^(?:(?:todos os |listar |ver |mostrar )?(?:cursos|oficinas|turmas)|(?:curso|oficina|turma|atividade)s?\s*(?:de|da|do|:)?\s*\S.*)$/i.test(s)) return s;
  return null;
}

// ------------------------------------------------------------------ respostas
function bcLinhaPessoa(p) {
  const papeis = (p.papeis || []).join(', '), cursos = p.cursos && p.cursos.length ? ' · ' + p.cursos.slice(0, 3).join(', ') + (p.cursos.length > 3 ? '…' : '') : '';
  return '- ' + p.nome + (papeis ? ' (' + papeis + ')' : '') + cursos + (p.valor ? ' — ' + p.valor : '');
}
function bcSugestoes(pessoas) { return pessoas.slice(0, 4).map((p) => 'ficha de ' + p.nome); }

function bcFichaResposta(ind, chave) {
  const f = ccFicha(ind, chave); if (!f) return null;
  const linhas = ccFichaTexto(f).split('\n');
  const maxCampos = 26, cab = linhas[0], resto = linhas.slice(1);
  const cartao = resto.filter((l) => !/^(Família|Cursos): /.test(l)), outros = resto.filter((l) => /^(Família|Cursos): /.test(l));
  const mostra = cartao.slice(0, maxCampos);
  const texto = [cab].concat(mostra.map((l) => '- ' + l)).concat(cartao.length > maxCampos ? ['… e mais ' + (cartao.length - maxCampos) + ' campo(s) na ficha completa.'] : []).concat(outros.map((l) => '- ' + l)).join('\n')
    + (f.registros.length + f.vinculados.length > 1 ? '\n\nEsta pessoa aparece em ' + (f.registros.length + f.vinculados.length) + ' registro(s) da planilha (inclusive os da família). ' : '\n\n') + BC_DICA;
  const itens = [];
  f.familia.slice(0, 8).forEach((x) => itens.push(bcItemPessoa(x, x.relacao)));
  const vistos = new Set();
  f.cursos.forEach((c) => { if (!vistos.has(c.curso) && itens.length < 14) { vistos.add(c.curso); itens.push(bcItemCurso(c.curso, c.situacao)); } });
  return bcAnexar(bcResp(texto, { pessoa: f.nome, sugestoes: [] }), ind, { tipo: 'ficha', chave, nome: f.nome, itens }, null);
}

// Pergunta de um dado só: "telefone da Ana", "qual o bairro do Caio". Devolve linhas "rótulo: valor" ou null se o campo não foi pedido.
function bcCampoPedido(n) {
  const achados = BC_CAMPOS.filter(([, re]) => re.test(n)).map(([c]) => c);
  return achados;
}
function bcRotuloEhClasse(rot, classe) {
  const n = ccNorm(rot);
  switch (classe) {
    case 'contato': return /\b(contato|telefone|celular|whatsapp)\b/.test(n);
    case 'doc': return /\b(cpf|nis|rg|rnm|num documento|numero documento|documento)\b/.test(n) && !/\b(tipo|orgao|termo|autorizacao|direito|imagem)\b/.test(n);
    case 'idade': return /^idade\b/.test(n);
    case 'nascimento': return /(dt nasc|data nasc|nascimento)/.test(n);
    case 'bairro': return /^bairro\b/.test(n);
    case 'condominio': return /^condominio\b/.test(n);
    case 'serie': return /^serie\b/.test(n);
    case 'escola': return /\bescola\b/.test(n);
    case 'renda': return /\brenda\b/.test(n);
    case 'endereco': return /\b(endereco|condominio|moradia)\b/.test(n) || /^bairro\b/.test(n);
    case 'sexo': return /^(genero|sexo)\b/.test(n);
    case 'escolaridade': return /^escolaridade\b/.test(n);
    case 'nacionalidade': return /^nacionalidade\b/.test(n);
    default: return false;
  }
}
function bcDadoResposta(ind, chave, classes) {
  const f = ccFicha(ind, chave); if (!f) return null;
  const linhas = [], visto = new Set();
  const poe = (rot, v, quem) => { const k = ccNorm(rot) + '|' + ccNorm(v); if (!String(v).trim() || visto.has(k)) return; visto.add(k); linhas.push('- ' + rot + ': ' + v + (quem ? ' (' + quem + ')' : '')); };
  classes.forEach((cl) => {
    if (cl === 'cursos') { if (f.cursos.length) f.cursos.forEach((c) => poe('Curso', c.curso + ' — ' + c.situacao + (c.horario ? ' · ' + c.horario : ''), c.quem !== f.nome ? c.quem : '')); else linhas.push('- Cursos: nenhum curso marcado como cursando ou concluído.'); return; }
    if (cl === 'familia') { f.familia.forEach((x) => poe(x.relacao, x.nome)); return; }
    if (cl === 'responsavel') { const r = f.familia.filter((x) => x.relacao === 'Responsável'); if (r.length) r.forEach((x) => poe('Responsável', x.nome)); else if (f.perfil.responsavel) poe('Responsável', f.perfil.responsavel); return; }
    if (cl === 'doc') { f.docs.forEach((d) => poe('Documento (CPF/RG/NIS)', /^\d{11}$/.test(d) ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : d)); }
    const before = linhas.length;
    f.cartao.forEach(([rot, v]) => { if (cl !== 'doc' && bcRotuloEhClasse(rot, cl)) poe(rot, v); else if (cl === 'doc' && bcRotuloEhClasse(rot, cl) && !f.docs.length) poe(rot, v); });
    if (cl !== 'doc' && linhas.length === before) {
      const pf = f.perfil || {}, mapa = { contato: pf.contato, bairro: pf.bairro, condominio: pf.condominio, escola: pf.escola, renda: pf.renda, sexo: pf.sexo, nascimento: pf.nascimento, idade: pf.idade == null ? '' : pf.idade + ' anos' };
      if (mapa[cl]) poe(cl[0].toUpperCase() + cl.slice(1) + ' (da família ou do cadastro ligado)', mapa[cl]);
    }
  });
  if (!linhas.length) return null;
  return bcAnexar(bcResp(f.nome + (f.papeis.length ? ' — ' + f.papeis.join(', ') : '') + '\n' + linhas.join('\n') + '\n\nPara ver tudo desta pessoa, peça "ficha de ' + f.nome + '" ou baixe a ficha nos botões abaixo.', { pessoa: f.nome }), ind, { tipo: 'ficha', chave, nome: f.nome, itens: [] }, null);
}

// "telefone da mãe do Caio", "filhos da Ana", "responsável pela Heloísa": o dado é de quem tem essa relação com a pessoa citada.
const BC_RELACAO = /\b(?:mae|pai|responsavel)\s+(?:de|da|do|pel[oa])\s+(?!nome\b)(.+)$/;
function bcRelacaoResposta(ind, n, campos) {
  const m = BC_RELACAO.exec(n); if (!m) return null;
  const pedem = campos.filter((c) => c !== 'responsavel' && c !== 'familia');
  if (!pedem.length) return null;
  const nome = m[1].split(' ').filter((t) => t && !BC_PALAVRAS_PERGUNTA.has(t)).join(' ');
  const pessoas = nome ? bcResolverPessoas(ind, nome) : [];
  if (pessoas.length !== 1) return null;
  const f = ccFicha(ind, pessoas[0].chave); if (!f) return null;
  const resps = f.familia.filter((x) => x.relacao === 'Responsável');
  if (!resps.length) return bcResp('Não há responsável ligado a ' + f.nome + ' nas planilhas lidas.', { naoAchou: true });
  const r = bcDadoResposta(ind, resps[0].chave, pedem);
  if (!r) return bcResp('O responsável por ' + f.nome + ' é ' + resps.map((x) => x.nome).join(' e ') + ', mas esse dado não está preenchido.', { naoAchou: true });
  r.texto = 'Responsável por ' + f.nome + ':\n' + r.texto;
  return r;
}

// nenhum nome exato: mesma pronúncia ou erro de digitação. Nunca abre ficha sozinho por erro de digitação (dado pessoal: confirme tocando no nome).
function bcParecidosResposta(ind, consulta, campos) {
  const achados = bcfParecidos(ind, consulta, BC_MAX_LISTA);
  if (!achados.length) return null;
  const aviso = 'Não achei “' + consulta + '” com essa grafia.';
  if (achados.length === 1 && achados[0].nivel === 0) {
    const r = campos && campos.length ? bcDadoResposta(ind, achados[0].chave, campos) : bcFichaResposta(ind, achados[0].chave);
    if (r) { r.texto = aviso + ' Mostrando o nome de mesma pronúncia:\n\n' + r.texto; r.aproximado = true; return r; }
  }
  const pessoas = achados.map((a) => ccResumoPessoa(ind, ind.pessoas.get(a.chave)));
  const pref = campos && campos.length ? campos[0] + ' de ' : 'ficha de ';
  const resp = bcResp(aviso + ' Você quis dizer:\n' + pessoas.map(bcLinhaPessoa).join('\n') + '\n\nToque no nome certo ou escreva o nome completo.', { aproximado: true, sugestoes: pessoas.slice(0, 4).map((p) => pref + p.nome) });
  return bcAnexar(resp, ind, { tipo: 'lista', consulta, itens: pessoas.map((p) => Object.assign(bcItemPessoa(p), { pedido: pref + p.nome })) }, { tipo: 'pessoas', consulta, pessoas, cursos: [], campo: null });
}

// filtros combinados: "meninas do balé no Pricumã", "crianças de 6 a 10 anos", "aniversariantes de dezembro", "quantos adolescentes fazem jiu-jitsu"
function bcFiltroResposta(ind, s) {
  if (/\b(grafico|graficos|histograma|pizza|correlacao|media|mediana|desvio|soma|percentual|porcentagem|tabela por)\b/.test(ccNorm(s))) return null;
  if (/^(?:ficha|dados|cpf|nis|rg)\b/.test(ccNorm(s))) return null;
  const a = bcfAnalisar(ind, s);
  if (!a.filtros.length) return null;
  const tipos = new Set(a.filtros.map((f) => f.tipo === 'curso' ? 'curso' : f.tipo));
  // pedido de lista com um “não” que sobrou sem aplicar: avisa, para nenhum outro atalho responder como se o “não” não existisse
  if (a.sobra.length) return /\b(?:quem|quais|liste|listar|lista|quant[oa]s)\b/.test(ccNorm(s)) && a.sobra.some((w) => /^(?:nao|nem|nunca|menos|exceto|fora)$/.test(w)) ? bcResp(BC_NAO_ENTENDI, { naoAchou: true, combinados: 2 }) : null;
  // sem palavra de lista, só vale com dois filtros ("balé no Pricumã"); um filtro solto segue os caminhos antigos
  if (!a.gatilho && tipos.size < 2 && !/^(?:bairro|condominio) /.test(ccNorm(s))) return null;
  // "quantos dependentes" (só o papel) continua sendo conta da planilha
  if (a.contar && a.filtros.every((f) => f.tipo === 'papel')) return null;
  const resp = bcListaDeFiltro(ind, a, bcfFiltrar(ind, a.filtros), bcfDescricao(a.filtros) + (a.ambos ? ' (os dois cursos)' : ''), tipos.size);
  if (resp && (tipos.has('bairro') || tipos.has('condominio'))) resp.porFamilia = true;
  return resp;
}
function bcListaDeFiltro(ind, a, pessoas, desc, combinados) {
  if (!pessoas.length) return bcResp('Ninguém nas planilhas lidas com: ' + desc + '.', { naoAchou: true, combinados });
  const partes = [bcFmt(pessoas.length) + ' pessoa(s) — ' + desc + (pessoas.length > BC_MAX_LISTA ? ' (mostrando ' + BC_MAX_LISTA + ')' : '') + ':', pessoas.slice(0, BC_MAX_LISTA).map(a.contato ? bcLinhaContato : bcLinhaPessoa).join('\n')];
  if (a.filtros.some((f) => f.tipo === 'falta')) partes.push('\nÉ o campo em branco nas planilhas lidas, não uma confirmação de que a pessoa não tem.');
  if (a.filtros.some((f) => f.nao && f.tipo !== 'curso')) partes.push('\nQuem está com esse campo em branco não entra.');
  if (a.filtros.some((f) => f.tipo === 'idade')) partes.push('\nQuem está sem idade ou data de nascimento na planilha não entra nesta contagem.');
  if (pessoas.length > BC_MAX_LISTA) partes.push('\nEscreva “ver mais” para continuar. A lista inteira vai no PDF, na planilha ou no .csv (botões abaixo).');
  return bcAnexar(bcResp(partes.join('\n'), { total: pessoas.length, combinados, sugestoes: pessoas.length > BC_MAX_LISTA ? ['ver mais'] : [] }), ind, { tipo: 'lista', consulta: desc, itens: pessoas.slice(0, BC_MAX_LISTA).map((p) => bcItemPessoa(p, p.valor)) }, { tipo: 'pessoas', consulta: desc, pessoas, cursos: [], campo: null });
}

const bcLinhaContato = (p) => bcLinhaPessoa(p) + ' · ' + (p.contato ? 'tel. ' + p.contato : 'sem telefone na planilha');

// “desses, quem faz balé?”, “só as meninas”, “telefones deles”: filtra a última lista
const BC_REFINA = /^(?:e )?(?:agora )?(?:so|somente|apenas)\b|\b(?:desses|destes|dessas|destas|deles|delas|entre eles|entre elas)\b/;
function bcRefinar(ind, s, n) {
  const lista = bcListaAtual(ind); if (!lista || !BC_REFINA.test(n)) return null;
  const a = bcfAnalisar(ind, s);
  if (a.sobra.length || (!a.filtros.length && !a.contato)) return null;
  const desc = lista.desc + (a.filtros.length ? ' + ' + bcfDescricao(a.filtros) : '');
  return bcListaDeFiltro(ind, a, bcfFiltrar(ind, a.filtros, lista.chaves), desc, 2);
}
// “ver mais”: os próximos da última lista
function bcMais(ind, n) {
  const lista = bcListaAtual(ind);
  if (!lista || !/^(?:(?:ver|mostrar|mostra|mostre|me mostra) )?(?:mais|o resto|o restante|os outros|as outras|os proximos|proximos)$|^(?:ver|mostrar|mostra|mostre) todos$/.test(n) || lista.mostrados >= lista.chaves.length) return null;
  const de = lista.mostrados, parte = lista.chaves.slice(de, de + BC_MAX_LISTA).map((k) => ccResumoPessoa(ind, ind.pessoas.get(k)));
  const ate = de + parte.length, resta = lista.chaves.length - ate;
  const todos = lista.chaves.map((k) => ccResumoPessoa(ind, ind.pessoas.get(k)));
  const resp = bcResp(lista.desc + ' — ' + bcFmt(de + 1) + ' a ' + bcFmt(ate) + ' de ' + bcFmt(lista.chaves.length) + ':\n' + parte.map(bcLinhaPessoa).join('\n') + (resta ? '\n\nFaltam ' + bcFmt(resta) + '. Escreva “ver mais”.' : ''), { sugestoes: resta ? ['ver mais'] : [] });
  bcAnexar(resp, ind, { tipo: 'lista', consulta: lista.desc, itens: parte.map((p) => bcItemPessoa(p)) }, { tipo: 'pessoas', consulta: lista.desc, pessoas: todos, cursos: [], campo: null });
  bcLembrarLista(ind, Object.assign({}, lista, { mostrados: ate, quando: Date.now() }));
  return resp;
}

// "Ana do Pricumã", "Caio do jiu-jitsu": nome + filtro para separar homônimos de primeiro nome
function bcNomeComFiltro(ind, consulta) {
  const a = bcfAnalisar(ind, consulta);
  if (!a.filtros.length || !a.sobra.length) return [];
  const base = ccBuscarPessoas(ind, a.sobra.join(' '), BC_BUSCA_MAX);
  return base.length ? bcfFiltrar(ind, a.filtros, base.map((p) => p.chave)) : [];
}

// "bairro pricumã", "quem mora no bairro pricumã", "escola glemiria": acha a coluna pelo nome e lista quem tem aquele valor.
const BC_LIGACAO = new Set(['de', 'da', 'do', 'das', 'dos', 'no', 'na', 'em', 'e', 'igual', 'com', 'contendo', 'que', 'se', 'chama']);
function bcCampoValor(ind, n, mesmoNegado) {
  if (!mesmoNegado && BC_NEGA.test(n)) return null;   // “não mora no X” jamais pode virar a lista de quem mora no X
  const tok = n.split(' ').filter(Boolean), rot = Array.from(ind.rotulos.keys());
  for (let i = 0; i < tok.length - 1; i++) {
    const t = tok[i]; if (t.length < 4) continue;
    if (!rot.some((r) => r === t || r.startsWith(t + ' ') || (t.length >= 5 && r.startsWith(t)))) continue;
    const resto = tok.slice(i + 1).filter((w, k) => !(k === 0 && BC_LIGACAO.has(w))).join(' ');
    if (!resto) continue;
    const c = ccBuscarCampo(ind, t, resto, BC_BUSCA_MAX);
    if (c && c.total) return { tipo: 'campo', consulta: n, pessoas: c.pessoas, cursos: [], campo: c };
  }
  return null;
}

function bcResolverPessoas(ind, consulta, comoNome) {
  let pessoas = ccBuscarPessoas(ind, consulta, BC_BUSCA_MAX);
  // nome completo digitado que bate exato com alguém: só essa pessoa
  const nq = ccNorm(consulta);
  const exatas = pessoas.filter((p) => p.chave === nq);
  if (exatas.length === 1) pessoas = exatas;
  void comoNome;
  return pessoas;
}

function bcListaResposta(ind, r, texto) {
  // pessoas / cursos / campo, no formato do ccComando
  if (r.tipo === 'vazio') return null;
  if (r.pessoas.length === 1 && !r.cursos.length && !r.campo) return bcFichaResposta(ind, r.pessoas[0].chave);
  if (!r.pessoas.length && r.cursos.length === 1) {
    const c = ccCurso(ind, r.cursos[0].chave); if (!c) return null;
    const linhas = c.participantes.slice(0, BC_MAX_LISTA).map((p) => '- ' + p.nome + ' — ' + p.situacao + (p.horario ? ' · ' + p.horario : '') + (p.idade == null ? '' : ' · ' + p.idade + ' anos') + (p.bairro ? ' · ' + p.bairro : ''));
    if (c.participantes.length > BC_MAX_LISTA) linhas.push('… e mais ' + (c.participantes.length - BC_MAX_LISTA) + ' participante(s). A lista inteira vai no PDF, na planilha ou no .csv (botões abaixo).');
    return bcAnexar(bcResp(c.nome + ': ' + bcFmt(c.total) + ' participante(s), ' + bcFmt(c.cursando) + ' cursando e ' + bcFmt(c.concluido) + ' concluído(s).\n' + linhas.join('\n'), { curso: c.nome }), ind,
      { tipo: 'curso', chave: c.chave || r.cursos[0].chave, nome: c.nome, itens: c.participantes.slice(0, BC_MAX_LISTA).map((p) => bcItemPessoa(p, p.situacao)) }, null);
  }
  const partes = [];
  if (r.campo) partes.push(bcFmt(r.campo.total) + ' pessoa(s) com ' + r.campo.campo + ' contendo “' + r.campo.valor + '”' + (r.campo.total > BC_MAX_LISTA ? ' (mostrando ' + BC_MAX_LISTA + ')' : '') + ':');
  else if (r.pessoas.length) partes.push(bcFmt(r.pessoas.length) + ' pessoa(s) para “' + r.consulta + '”' + (r.pessoas.length > BC_MAX_LISTA ? ' (mostrando ' + BC_MAX_LISTA + ')' : '') + ':');
  if (r.pessoas.length) partes.push(r.pessoas.slice(0, BC_MAX_LISTA).map(bcLinhaPessoa).join('\n'));
  if (r.cursos.length) {
    partes.push((r.pessoas.length ? '\n' : '') + bcFmt(r.cursos.length) + ' curso(s):');
    partes.push(r.cursos.slice(0, 30).map((c) => '- ' + c.nome + ' — ' + bcFmt(c.total) + ' participante(s) (' + bcFmt(c.cursando) + ' cursando, ' + bcFmt(c.concluido) + ' concluído(s))').join('\n'));
  }
  if (r.pessoas.length > 1) partes.push('\nDiga o nome completo ou o CPF/NIS para abrir a ficha.');
  void texto;
  const itens = r.pessoas.slice(0, BC_MAX_LISTA).map((p) => bcItemPessoa(p, p.valor)).concat(r.cursos.slice(0, BC_MAX_LISTA).map((c) => bcItemCurso(c.nome, bcFmt(c.total) + ' participante(s)')));
  return bcAnexar(bcResp(partes.join('\n') + ((r.pessoas.length > BC_MAX_LISTA || r.cursos.length > 30) ? '\n\nA lista inteira vai no PDF, na planilha ou no .csv (botões abaixo).' : ''), { sugestoes: bcSugestoes(r.pessoas) }), ind, { tipo: 'lista', consulta: r.consulta, itens }, r);
}

// ------------------------------------------------------------------ entrada
const BC_SO_OUTRO_CAMINHO = /\b(grafico|graficos|histograma|dispersao|pizza|correlacao|regressao|anova|media|mediana|desvio|quantos|quantas|total de|soma|percentual|porcentagem)\b/;

export function buscaChatResponder(texto, documento) {
  if (!documento || typeof documento !== 'object') return null;
  const temAbas = (Array.isArray(documento.folhas) && documento.folhas.length) || (Array.isArray(documento.arquivos) && documento.arquivos.some((a) => a && Array.isArray(a.folhas) && a.folhas.length));
  if (!temAbas) return null;
  const s = String(texto == null ? '' : texto).replace(/\s+/g, ' ').trim();
  if (!s) return null;
  const ind = bcIndice(documento);
  if (!ind) return null;
  return bcAtender(s, ind, {});
}

// Mesmo atendimento sobre um índice pronto (planilhas lidas na aba Buscar pessoa ou curso).
// opcoes.estrito: só pedidos explícitos (verbo, "ficha de", cpf/nis, curso, dado de uma pessoa, coluna + valor); nome solto fica de fora.
export function buscaChatResponderIndice(texto, ind, opcoes) {
  if (!ind || typeof ind !== 'object' || !ind.pessoas || !ind.pessoas.size) return null;
  const s = String(texto == null ? '' : texto).replace(/\s+/g, ' ').trim();
  if (!s) return null;
  return bcAtender(s, ind, opcoes || {});
}

// “o que posso buscar?”: exemplos montados com os cursos e bairros que existem na própria planilha
const BC_AJUDA = /^(?:(?:ajuda|help)(?: (?:da|na|de|com a))? (?:busca|cadastro|planilha)|o que (?:eu )?(?:posso|consigo|da para|dá para) (?:buscar|perguntar|procurar|pesquisar)(?: (?:no|na) (?:cadastro|planilha|chat))?|como (?:eu )?(?:busco|buscar|pesquiso|procuro)(?: (?:no|na) (?:cadastro|planilha))?)$/;
function bcAjuda(ind) {
  const curso = ind.cursos.size ? ind.cursos.values().next().value.nome : '';
  let bairro = '';
  for (const k of ind.pessoas.keys()) { bairro = ccPerfil(ind, k).bairro; if (bairro) break; }
  const ex = ['pendências do cadastro', 'crianças de 6 a 10 anos', 'aniversariantes do mês', 'quem está sem telefone'];
  if (curso) ex.splice(1, 0, 'quem faz ' + curso);
  if (bairro) ex.splice(2, 0, 'quem mora no ' + bairro);
  return bcResp('O que dá para perguntar sobre a planilha:\n- Uma pessoa: o nome, ou “ficha de …”, ou o CPF/NIS\n- Um dado: “telefone de …”, “bairro de …”, “quantos anos tem …”, “telefone da mãe de …”\n- Listas: ' + ex.map((e) => '“' + e + '”').join(', ') + '\n- Depois de uma lista: “desses, quem…”, “só as meninas”, “telefones deles”, “ver mais”\n- Depois de uma ficha: “e o telefone?”\n- Arquivo: “baixar em pdf” ou “baixar planilha sem cpf”', { sugestoes: ex.slice(0, 4) });
}

// “pendências do cadastro”: quantos registros estão com cada dado em branco, cada um com um toque para ver quem são
const BC_PENDENCIAS = /^(?:(?:ver|mostrar|mostre|mostra|listar|liste|quais|quais sao|resumo|relatorio) (?:as |de |das )?)?(?:pendencias?|dados (?:faltando|em branco|incompletos)|o que (?:esta )?(?:faltando|falta))(?: (?:do|no|da|na) (?:cadastro|planilha))$|^pendencias?$/;
function bcPendencias(ind) {
  const itens = [['quem está sem CPF', 'sem CPF/documento'], ['quem está sem telefone', 'sem telefone'], ['quem está sem idade', 'sem idade'], ['quem está sem bairro', 'sem bairro'], ['crianças e adolescentes sem escola', 'crianças e adolescentes sem escola'], ['dependentes que não fazem nenhum curso', 'dependentes fora de curso'], ['quem não está matriculado', 'marcados como não matriculados']]
    .map(([pedido, rotulo]) => { const a = bcfAnalisar(ind, pedido); return { pedido, rotulo, total: a.sobra.length || !a.filtros.length ? 0 : bcfFiltrar(ind, a.filtros).length }; }).filter((x) => x.total);
  if (!itens.length) return bcResp('Não achei pendências nos campos que eu confiro (CPF, telefone, idade, bairro, escola, curso e matrícula).');
  const resp = bcResp('Pendências nas planilhas lidas (' + bcFmt(ind.pessoas.size) + ' pessoas):\n' + itens.map((x) => '- ' + bcFmt(x.total) + ' ' + x.rotulo).join('\n') + '\n\nToque em um item (ou escreva a frase) para ver quem são. Campo em branco na planilha não confirma a situação da pessoa.', { sugestoes: itens.slice(0, 4).map((x) => x.pedido) });
  return bcAnexar(resp, ind, { tipo: 'lista', consulta: 'pendências', itens: itens.map((x) => ({ rotulo: x.rotulo, sub: bcFmt(x.total), pedido: x.pedido })) }, null);
}

function bcAtender(s, ind, opcoes) {
  const n = ccNorm(s);
  if (BC_AJUDA.test(n)) return bcAjuda(ind);
  if (BC_PENDENCIAS.test(n)) return bcPendencias(ind);
  const continua = bcMais(ind, n) || bcRefinar(ind, s, n);
  if (continua) return continua;
  // "quantas crianças fazem balé" é contagem de pessoas com filtro; o resto de gráficos, estatística e totais tem caminho próprio
  if (/^(?:e )?quant[oa]s\b/.test(n) && !/^quantos anos\b/.test(n)) return bcFiltroResposta(ind, s);
  if (BC_SO_OUTRO_CAMINHO.test(n.replace(/\bquantos anos\b/, 'idade')) && !/^(?:cpf|nis|rg)\b/.test(n)) return null;
  // "e o telefone?", "os irmãos dele", "ficha dela": continua na última pessoa respondida
  const ult = bcUltima(ind);
  if (ult && (/^e (?:o |a |os |as |qual |onde |quantos )/.test(n) || /\b(?:dele|dela)$/.test(n))) {
    const campos = bcCampoPedido(n);
    const sobra = n.split(' ').filter((t) => t && !BC_PALAVRAS_PERGUNTA.has(t) && !BC_CAMPOS.some(([, re]) => re.test(t)));
    if (!sobra.length) {
      if (campos.length) { const r = bcDadoResposta(ind, ult, campos); if (r) return r; return bcResp(ind.pessoas.get(ult).nome + ': esse dado não está preenchido nas planilhas lidas.', { naoAchou: true }); }
      if (/\bficha\b/.test(n)) return bcFichaResposta(ind, ult);
    }
  }
  return bcResponder(s, ind, opcoes);
}

function bcResponder(s, ind, opcoes) {
  const n = ccNorm(s);
  // 1) pedido de um dado de uma pessoa: "telefone da Ana", "qual o bairro do Caio Pereira"
  const campos = bcCampoPedido(n);
  // "quem mora no bairro joão de barro": pedido de LISTA por coluna + valor; vem antes do dado de pessoa (o valor pode parecer um nome)
  const coletivo = /^(?:quem|pessoas|alunos|criancas|familias|participantes|dependentes|responsaveis|listar|lista|liste)\b/.test(n);
  // um filtro só com o nome da coluna (“quem mora no bairro pricumã”) mantém a resposta por coluna; dois ou mais (“… e faz balé”) combinam
  const filtro = bcFiltroResposta(ind, s);
  // bairro e condomínio valem para a família inteira, com ou sem a palavra “bairro” na frase
  if (filtro && (filtro.combinados > 1 || filtro.porFamilia)) return filtro;
  if (!filtro && (coletivo || campos.length) && BC_NEGA.test(n) && bcCampoValor(ind, n, true)) return bcResp(BC_NAO_ENTENDI, { naoAchou: true, combinados: 2 });
  if (coletivo || filtro) { const cv0 = bcCampoValor(ind, n); if (cv0) return bcListaResposta(ind, cv0, s); }
  if (filtro) return filtro;
  if (campos.length) { const rel = bcRelacaoResposta(ind, n, campos); if (rel) return rel; }
  if (campos.length) {
    const tokens = n.split(' ').filter((t) => t && !BC_PALAVRAS_PERGUNTA.has(t) && !BC_CAMPOS.some(([, re]) => re.test(t)));
    const nome = tokens.join(' ');
    if (nome && tokens.length >= 1 && tokens.every((t) => t.length >= 2)) {
      let pessoas = bcResolverPessoas(ind, nome);
      if (!pessoas.length) pessoas = bcNomeComFiltro(ind, nome);
      if (!pessoas.length) { const par = bcParecidosResposta(ind, nome, campos); if (par) return par; }
      if (pessoas.length === 1) {
        const r = bcDadoResposta(ind, pessoas[0].chave, campos); if (r) return r;
        const p = ind.pessoas.get(pessoas[0].chave);
        return bcAnexar(bcResp(p.nome + ': esse dado não está preenchido nas planilhas lidas.', { naoAchou: true, pessoa: p.nome }), ind, { tipo: 'ficha', chave: p.chave, nome: p.nome, itens: [] }, null);
      }
      else if (pessoas.length > 1 && pessoas.length <= 40) {
        const resp = bcResp('Achei ' + bcFmt(pessoas.length) + ' pessoas para “' + nome + '”. Diga o nome completo para eu responder o ' + campos[0] + ':\n' + pessoas.slice(0, BC_MAX_LISTA).map(bcLinhaPessoa).join('\n') + (pessoas.length > BC_MAX_LISTA ? '\n… e mais ' + (pessoas.length - BC_MAX_LISTA) + '.' : ''), { sugestoes: bcSugestoes(pessoas).map((x) => campos[0] + ' ' + x.replace(/^ficha de /, 'de ')) });
        return bcAnexar(resp, ind, { tipo: 'lista', consulta: nome, itens: pessoas.slice(0, BC_MAX_LISTA).map((p) => bcItemPessoa(p)) }, { tipo: 'pessoas', consulta: nome, pessoas, cursos: [], campo: null });
      }
    }
  }

  // 2) comando explícito ("buscar maria", "ficha de maria", "cpf 123...", "curso balé")
  const pedido = buscaChatPedido(s);
  if (pedido) {
    const achado = bcProcurar(ind, pedido, s);
    if (achado) return achado;
    // pediu uma coluna ("dados de renda"), não uma pessoa: deixa a consulta de tabela responder
    if (campos.length || BC_NAO_CADASTRO.test(ccNorm(pedido))) return null;
    // “ver o clima”, “abrir as notas”: esses verbos servem ao app todo; sem achar ninguém (e sem falar em ficha ou cadastro), segue o fluxo
    if (/\b(?:ver|veja|mostrar|mostre|abrir|abra|listar|liste)\b/.test(n) && !/\b(?:ficha|dados|cadastro|planilha|registro)\b/.test(n)) return null;
    return bcResp('Não achei “' + pedido + '” nas planilhas lidas. Tente só o sobrenome, o CPF/NIS, ou diga “cursos” para ver todos os cursos. (Acento e maiúscula não importam.)', { naoAchou: true });
  }

  // 2b) jeito falado ("procura o thiago", "tem alguma Ana?"): só responde se achar; o que não é do cadastro segue o fluxo
  const falado = BC_NAO_CADASTRO.test(n) ? null : bcFalado(s);
  if (falado) {
    // “mostra”, “abre” e “ver” também servem para outras coisas do app: aí só vale nome exato (palavra inteira), sem grafia parecida
    const procura = /\b(busca|buscar|procura|procurar|acha|achar|encontra|encontrar|ficha|algum|alguma|cade)\b/.test(n);
    const palavra = ccNorm(falado);
    const solta = !procura && !palavra.includes(' ') && !Array.from(ind.pessoas.keys()).some((k) => k.split(' ').includes(palavra)) && !ind.cursos.has(palavra);
    const achado = solta ? null : bcProcurar(ind, falado, s, !procura);
    if (achado) return achado;
  }

  // 3) coluna + valor sem verbo ("bairro pricumã", "quem mora no bairro pricumã")
  if (campos.length || coletivo) {
    const cv = bcCampoValor(ind, n);
    if (cv) return bcListaResposta(ind, cv, s);
  }

  // 4) só o nome: "maria da silva". Exige cara de nome (1 palavra de 4+ letras ou 2 a 6 palavras) e achar alguém; senão segue o fluxo.
  if (opcoes && opcoes.estrito) return null;
  const pal = n.split(' ').filter(Boolean);
  if (pal.length >= 1 && pal.length <= 6 && !/[?!]/.test(s) && !/\d{5,}/.test(s)) {
    const ehNome = pal.length > 1 ? pal.every((p) => p.length >= 2 && !BC_PALAVRAS_PERGUNTA.has(p) || ['da', 'de', 'do', 'das', 'dos'].includes(p)) : pal[0].length >= 4 && !BC_PALAVRAS_PERGUNTA.has(pal[0]);
    if (ehNome) {
      const pessoas = bcResolverPessoas(ind, s);
      // uma palavra só precisa casar uma palavra inteira do nome (evita "oi" achar "Oiara")
      const filtradas = pal.length === 1 ? pessoas.filter((p) => p.chave.split(' ').includes(pal[0])) : pessoas;
      if (filtradas.length === 1) return bcFichaResposta(ind, filtradas[0].chave);
      if (filtradas.length > 1) return bcListaResposta(ind, { tipo: 'pessoas', consulta: s, pessoas: filtradas, cursos: [], campo: null }, s);
      if (!pessoas.length) { const cf = bcNomeComFiltro(ind, s); if (cf.length === 1) return bcFichaResposta(ind, cf[0].chave); if (cf.length) return bcListaResposta(ind, { tipo: 'pessoas', consulta: s, pessoas: cf, cursos: [], campo: null }, s); }
      // nome solto com outra grafia: só com duas palavras ou mais, para conversa comum não virar busca
      if (!pessoas.length && pal.length > 1) return bcParecidosResposta(ind, s, null);
    }
  }
  return null;
}

// nome, CPF, curso ou coluna; depois nome + filtro, filtros soltos, valor conhecido (bairro, escola) e, por fim, grafia parecida
function bcProcurar(ind, pedido, s, soExato) {
  let r = ccComando(ind, pedido, BC_BUSCA_MAX);
  if (r.tipo === 'vazio') r = bcCampoValor(ind, ccNorm(pedido)) || r;
  const resp = bcListaResposta(ind, r, s);
  if (resp) return resp;
  const comFiltro = bcNomeComFiltro(ind, pedido);
  if (comFiltro.length) return bcListaResposta(ind, { tipo: 'pessoas', consulta: pedido, pessoas: comFiltro, cursos: [], campo: null }, s);
  const filtro = bcFiltroResposta(ind, 'listar ' + pedido);
  if (filtro && !filtro.naoAchou) return filtro;
  return soExato ? null : bcParecidosResposta(ind, pedido, null);
}

// ------------------------------------------------------------------ "baixar em PDF / planilha / csv" logo depois de um resultado
// Devolve { formato, op } ou null. op só traz o que o texto pediu: "sem cpf", "sem telefone", "resumida", "completa", "com cpf", "com telefone".
export function buscaChatBaixarPedido(texto) {
  const n = ccNorm(texto);
  if (!n || n.length > 90) return null;
  if (!/^(?:por favor |paulus |pode |quero |preciso |me )*(?:baixar|baixe|gerar|gere|exportar|exporte|salvar|salve|imprimir|imprima|fazer|faca|mandar|manda|envie|enviar|da|de|passar|passe)\b/.test(n)) return null;
  let formato = null;
  if (/\bpdf\b/.test(n)) formato = 'pdf';
  else if (/\b(xlsx|xls|planilha|excel)\b/.test(n)) formato = 'xlsx';
  else if (/\bcsv\b/.test(n)) formato = 'csv';
  if (!formato) return null;
  const op = {};
  if (/\bsem (?:o |os |a |as )?(?:cpf|nis|rg|documentos?)\b/.test(n)) op.cpf = false; else if (/\bcom (?:o |os |a |as )?(?:cpf|nis|rg|documentos?)\b/.test(n)) op.cpf = true;
  if (/\bsem (?:o |os |a |as )?(?:telefones?|contatos?|celular(?:es)?|whatsapp)\b/.test(n)) op.contato = false; else if (/\bcom (?:o |os |a |as )?(?:telefones?|contatos?|celular(?:es)?|whatsapp)\b/.test(n)) op.contato = true;
  if (/\b(?:resumid[oa]|resumo|so o resumo)\b/.test(n)) op.completa = false; else if (/\bcomplet[oa]\b/.test(n)) op.completa = true;
  return { formato, op };
}

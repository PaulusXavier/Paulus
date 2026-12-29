// "Usar o trecho selecionado" (Verbus): resumir, corrigir ou formalizar SÓ o texto marcado, a pedido da pessoa.
// FONTE ÚNICA da trava: o Verbus usa uma cópia gerada deste arquivo (scripts/gerar-trecho-verbus.mjs) e o Worker confere de novo (rota /trecho).
// Mais rígida que a do chat: aqui o texto é de documento, então qualquer nome provável ou número de documento bloqueia.
// Limite conhecido: continua sendo um filtro por padrões, não uma garantia (um nome incomum, sozinho no começo da frase, pode passar).
import { temDadoPessoal, nomesProprios } from './pii.mjs';

export const MAX_TRECHO = 3000;

export const TAREFAS = {
  resumir: 'Resuma o trecho em um único parágrafo, mais curto que o original, mantendo o sentido, as negativas, as condições e os prazos.',
  corrigir: 'Corrija somente ortografia, acentuação, pontuação e concordância. Não troque palavras nem reescreva o que já está certo.',
  formalizar: 'Reescreva o trecho em linguagem formal, clara e impessoal, própria de documento técnico da assistência social, sem enfeite.'
};

const chave = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const conjunto = (s) => new Set(s.split(/\s+/).filter(Boolean));

// Primeiros nomes comuns (sem acento). Pegam o nome solto, escrito com ou sem maiúscula.
const PRIMEIROS = conjunto(`adriana adriano alan alana alberto alessandra alex alexandre alice aline alisson amanda ana anderson andre andreia andressa angela
antonia antonio arthur artur augusto barbara beatriz benedita benedito benicio bernardo bianca brenda breno bruna bruno caio camila carla carlos carolina
catarina cecilia celso cesar cicera cicero cintia claudia claudio cleide cleiton cristiane cristiano cristina daiane daniel daniela danielle danilo davi david
debora denise diego diogo douglas edilson edna edson eduarda eduardo elaine eliane elias elisangela eliza emanuel emerson emilly enzo erica erick erika
evandro evelyn fabiana fabio felipe fernanda fernando flavia flavio francisca francisco gabriel gabriela geovana geraldo gilberto giovana giovanna gisele giulia
guilherme gustavo heitor helena heloisa henrique hugo igor ingrid isabel isabela isabella isadora ivone jaqueline jean jefferson jessica joana joao joaquim jonas
jonathan jorge jose josefa josiane josue joyce julia juliana juliano julio jussara kaique karina karine katia kauan kauane kelly kevin larissa laura lauro leandro
leila leonardo leticia lidia lilian livia lorena lorenzo luan luana lucas luciana luciano lucio luis luiza luiz manoel manuela marcela marcelo marcia marcio
marcos margarida maria mariana mariane marina mario marlene marta mateus matheus mauricio mauro maycon mayara michele michelle miguel milena miriam moises
monica murilo nadia natalia nathalia nayara neide nicolas nicole otavio pablo pamela patricia paula paulo pedro priscila rafael rafaela raimunda raimundo raissa
ramon raquel raul rebeca regina reginaldo renan renata renato ricardo rita roberta roberto robson rodolfo rodrigo roger rogerio ronaldo rosana rosangela rosilene
ruan rubens ruth sabrina samara samuel sandra sandro sara sebastiana sebastiao sergio sheila silvana silvia silvio simone sofia solange sonia sophia stefany
suelen suely tainara talita tamara tania tatiana tatiane teresa tereza thaina thais thales thalita thiago tiago valdemar valdir valentina valeria vanessa vania
vera veronica vicente victor vinicius vitor vitoria viviane wagner wallace wanderson washington wellington welton wesley william willian yara yasmin yuri zenaide
jesus yusmary yorgelis yohana wilmer yonathan yoselin`);

// Palavras que aparecem com maiúscula no meio do texto de um documento da área e não são nome de pessoa.
const VOCABULARIO = conjunto(`assistencia social sistema unico centro referencia especializado cras creas caps suas sus paif paefi scfv bpc loas nob pnas
cadastro cadunico bolsa familia familias programa servico servicos beneficio beneficios prestacao continuada convivencia fortalecimento vinculos protecao atencao
basica especial integral plano acompanhamento familiar individual relatorio informativo informacoes encaminhamento termo desligamento declaracao entrega cesta
estudo caso ficha inscricao conviver secretaria municipal estadual federal prefeitura governo ministerio publico defensoria delegacia vara infancia juventude
justica poder judiciario conselho tutelar direitos crianca adolescente adolescentes idoso idosa pessoa pessoas deficiencia estatuto lei decreto resolucao portaria
constituicao republica federativa brasil roraima boa vista venezuela saude educacao escola unidade rede socioassistencial gestao desenvolvimento trabalho
habitacao mulher civil penal nacional tecnico tecnica equipe psicologo psicologa assistente coordenacao usuario usuaria responsavel atendimento visita domiciliar
acolhimento institucional operacao acolhida norma operacional tipificacao orientacao apoio medida medidas protetivas socioeducativas aberto maio semas semads
este esta estes estas esse essa isso isto ela ele elas eles a o as os um uma no na nos nas em de da do das dos e ou mas que se ao aos para por com sem
janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro segunda terca quarta quinta sexta sabado domingo
apos ate sobre durante conforme segundo contudo porem entretanto portanto assim logo ainda tambem nao sim quando onde como hoje ontem`);

const VERBOS_DE_PESSOA = 'veio|relatou|relata|informou|informa|compareceu|faltou|mora|reside|recebe|recebeu|nasceu|procurou|declarou|afirmou|disse|referiu|estuda|trabalha|engravidou|abandonou|solicitou';
const L = 'A-Za-zÀ-ÿ';
const RE_PALAVRA = new RegExp('[' + L + ']+', 'g');
const RE_INICIO_VERBO = new RegExp('(?:^|[.!?;:\\n]\\s*)([A-ZÀ-Þ][a-zß-ÿ]{2,})\\s+(?:(?:não|nao|nunca|já|ja)\\s+)?(?:' + VERBOS_DE_PESSOA + ')(?![' + L + '])', 'g');

// Bairros de Boa Vista que não são nome de gente: passam sempre. Os que são ("São Pedro", "Aparecida", "Silvio Leite") só passam depois de "bairro".
const BAIRROS_LIVRES = 'Alvorada|Asa Branca|Buritis|Caçari|Caimbé|Calunga|Cambará|Canarinho|Caranã|Cauamé|Centenário|Cidade Satélite|Cinturão Verde|Equatorial|Jardim Floresta|Jardim Tropical|Jóquei Clube|Liberdade|Mecejana|Monte das Oliveiras|Nova Cidade|Paraviana|Pedra Pintada|Pintolândia|Pricumã|Raiar do Sol';
const BAIRROS_DE_GENTE = 'Aparecida|Doutor Airton Rocha|Doutor Silvio Botelho|Doutor Silvio Leite|Sílvio Botelho|Laura Moreira|Marechal Rondon|Nossa Senhora Aparecida|Santa Luzia|Santa Tereza|São Bento|São Francisco|São Pedro|São Vicente|Senador Hélio Campos|Tancredo Neves';
const FIM_PALAVRA = '(?![A-Za-zÀ-ÿ])';
const RE_LIVRE = new RegExp('(^|[^A-Za-zÀ-ÿ])(?:' + BAIRROS_LIVRES + ')' + FIM_PALAVRA, 'g');
const RE_COM_BAIRRO = new RegExp('([Bb]airro\\s+)(?:' + BAIRROS_DE_GENTE + '|' + BAIRROS_LIVRES + ')' + FIM_PALAVRA, 'g');
const semBairros = (t) => t.replace(RE_COM_BAIRRO, '$1local').replace(RE_LIVRE, '$1local');

// "o menino wendel faltou": nome em minúsculas entre a palavra que aponta uma pessoa e um verbo de pessoa.
const RE_MINUSCULO = new RegExp('(?:^|[^A-Za-zÀ-ÿ])(?:menin[oa]|filh[oa]|crian[cç]a|adolescente|usu[aá]ri[oa]|m[aã]e|pai|av[oó]|irm[aã]o?|tia|tio|idos[oa]|jovem)\\s+([a-zß-ÿ]{3,})\\s+(?:' + VERBOS_DE_PESSOA + '|est[aá]|estava|chegou|foi)(?![A-Za-zÀ-ÿ])', 'g');
const NAO_E_NOME = conjunto('nao nunca tambem ainda sempre apenas somente novamente que nos mais menos ontem hoje depois antes entao nem logo nunca raramente dele dela deles delas todos todas ambos')

// Devolve as palavras que parecem nome de pessoa (para a janela dizer o que travou).
export function nomesSuspeitos(texto) {
  const t = semBairros(String(texto == null ? '' : texto));
  const achados = new Set();
  const comum = (w) => VOCABULARIO.has(chave(w));
  for (const grupo of nomesProprios(t)) if (!grupo.every(comum)) achados.add(grupo.join(' '));
  let m;
  RE_PALAVRA.lastIndex = 0;
  while ((m = RE_PALAVRA.exec(t)) !== null) {
    const w = m[0], k = chave(w);
    if (PRIMEIROS.has(k)) { achados.add(w); continue; }
    // Maiúscula no meio da frase, fora do vocabulário (sigla toda em maiúsculas não conta).
    if (w.length < 3 || !/^[A-ZÀ-Þ][a-zß-ÿ]/.test(w) || comum(w)) continue;
    const bruto = t.slice(0, m.index);
    const antes = bruto.replace(/[\s"'“”‘’(\[\-–—•]+$/, '');
    if (antes && !/[.!?:;]$/.test(antes) && !/\n\s*$/.test(bruto)) achados.add(w);
  }
  // "Sr. Almeida", "D. Nilza", "dona Zilda": tratamento seguido de um nome só.
  for (const x of t.matchAll(/(?:^|[^A-Za-zÀ-ÿ])(?:[Ss]r|[Ss]ra|[Dd]|[Dd]ona|[Dd]na|[Ss]eu|[Ss]enhora?)\.?\s+([A-ZÀ-Þ][a-zß-ÿ]{2,})/g)) if (!comum(x[1])) achados.add(x[1]);
  for (const x of t.matchAll(RE_MINUSCULO)) { const k = chave(x[1]); if (!comum(x[1]) && !NAO_E_NOME.has(k) && !/(?:mente|ndo)$/.test(k)) achados.add(x[1]); }
  RE_INICIO_VERBO.lastIndex = 0;
  while ((m = RE_INICIO_VERBO.exec(t)) !== null) if (!comum(m[1])) achados.add(m[1]);
  // não repete "João" quando "João Pedro" já está na lista
  return [...achados].filter((n, i, todos) => !todos.some((o) => o !== n && o.split(' ').includes(n)));
}

function temNumeroDeDocumento(t) {
  const limpo = t
    .replace(/\b(?:lei|decreto|resolu[cç][aã]o|portaria)\b[^\d\n]{0,40}\d[\d.]*(?:\/\d{2,4})?/gi, ' ')
    .replace(/R\$\s*[\d.]+(?:,\d{2})?/g, ' ')
    .replace(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g, ' ')
    .replace(/\b(?:19|20)\d{2}\s*[-–a]\s*(?:19|20)\d{2}\b/g, ' ');
  if (/\b(?:rg|cpf|nis|nit|pis|cnh|cns|sus|matr[ií]cula|prontu[aá]rio|protocolo|processo|c[oó]digo familiar)\b[^\d\n]{0,15}\d{3,}/i.test(limpo)) return true;
  return (limpo.match(/\d[\d.\-\/ ]*\d/g) || []).some((s) => s.replace(/\D/g, '').length >= 7);
}

// { ok:true, trecho } ou { ok:false, motivo, texto, achados }
export function conferirTrecho(entrada) {
  const trecho = String(entrada == null ? '' : entrada).replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/\u00A0/g, ' ').trim();
  const nao = (motivo, texto, achados) => ({ ok: false, motivo, texto, achados: achados || [] });
  if (!trecho) return nao('vazio', 'Marque no documento o trecho que você quer usar.');
  if (trecho.length > MAX_TRECHO) return nao('grande', 'O trecho tem ' + trecho.length + ' caracteres; o limite é ' + MAX_TRECHO + '. Marque uma parte menor.');
  if (temNumeroDeDocumento(trecho)) return nao('documento', 'O trecho tem número de documento, telefone ou outro número de identificação. Nada foi enviado.');
  const nomes = nomesSuspeitos(trecho);
  if (nomes.length) return nao('nome', 'O trecho parece ter nome: ' + nomes.slice(0, 5).join(', ') + '. Nada foi enviado.', nomes);
  if (temDadoPessoal(trecho)) return nao('pessoal', 'O trecho parece ter dado pessoal (nome, contato, nascimento ou endereço). Nada foi enviado.');
  if (/\b(?:rua|av\.?|avenida|travessa)\s+[^,.\n]{2,40},\s*(?:n[ºo.]*\s*)?\d+/i.test(trecho)) return nao('endereco', 'O trecho tem endereço. Nada foi enviado.');
  return { ok: true, trecho };
}

// Tira o que o modelo põe em volta da resposta.
export function limparSaida(saida) {
  return String(saida || '').trim()
    .replace(/^<trecho>\s*|\s*<\/trecho>$/g, '')
    .replace(/^(?:aqui est[aá]|segue|texto (?:corrigido|formal|formalizado|reescrito)|resumo|vers[aã]o (?:formal|corrigida))[^\n:]{0,60}:\s*/i, '')
    .replace(/^["“]([\s\S]*)["”]$/, '$1')
    .replace(/\*\*/g, '')
    .trim();
}

// Sinais de que a sugestão mudou o conteúdo: números que sumiram ou surgiram, negativas perdidas.
export function avisosDaSugestao(original, sugestao) {
  const numeros = (s) => new Set(String(s).match(/\d+(?:[.,\/]\d+)*/g) || []);
  const negativas = (s) => (chave(String(s)).match(/\b(?:nao|nunca|sem|nem|nenhum|nenhuma|jamais)\b/g) || []).length;
  const a = numeros(original), b = numeros(sugestao), avisos = [];
  const sumiram = [...a].filter((n) => !b.has(n)), novos = [...b].filter((n) => !a.has(n));
  if (sumiram.length) avisos.push('Números do original que não aparecem na sugestão: ' + sumiram.join(', ') + '.');
  if (novos.length) avisos.push('Números que não estavam no original: ' + novos.join(', ') + '.');
  if (negativas(sugestao) < negativas(original)) avisos.push('A sugestão tem menos negativas (não, sem, nunca) que o original: confira o sentido.');
  return avisos;
}

// Interpretação LOCAL do pedido: entende o que a pessoa disse, no jeito que ela disse, sem IA e sem gastar cota.
// Roda no navegador e no Worker, com as mesmas regras (como shared/pedido.mjs).
//
//   1) linguagem de chat e ditado      "vc", "pq", "oq", "n quer", "cad unico", "bolça"  ->  forma completa
//   2) fala do dia a dia -> termo      "o bolsa caiu" -> bloqueio, suspensão, cancelamento; "cesta básica" -> benefício eventual
//   3) erro de digitação               "condicionalidadi", "benefisio"  ->  termo técnico mais próximo (só acrescenta, nunca troca)
//   4) o que a pessoa PEDE             definição, passo a passo, direito, prazo, valor, base legal, comparação, quantidade...
//   5) o que muda a resposta           negação, condição, urgência, quem é a pessoa
//   6) palavra com dois sentidos       "benefício" (BPC? Bolsa Família? eventual?), "conselho"
//   7) texto sem significado           "asdfgh", "kkkkkkk", "???"
//
// Regras de ouro: nunca inventa dado (só reescreve e acrescenta palavras que a norma usaria); os termos acrescentados
// só entram na busca quando a busca original ficou fraca (quem chama decide); nada aqui guarda texto: funções puras.

import { normalizar, SIGLAS } from './busca.mjs';
import { partesDaPergunta } from './pedido.mjs';

// ------------------------------------------------------------------ 1) chat e ditado

const CHAT = {
  vc: 'voce', vcs: 'voces', pq: 'porque', pqe: 'porque', porq: 'porque', tbm: 'tambem', tb: 'tambem', tmb: 'tambem', tbn: 'tambem',
  q: 'que', oq: 'o que', n: 'nao', nn: 'nao', naum: 'nao', ng: 'ninguem', msm: 'mesmo', mt: 'muito', mto: 'muito', mta: 'muita',
  dps: 'depois', hj: 'hoje', amh: 'amanha', pfv: 'por favor', pf: 'por favor', plmdds: 'por favor', qdo: 'quando', qnd: 'quando', quand: 'quando',
  qto: 'quanto', qta: 'quanta', qts: 'quantos', qtas: 'quantas', cmg: 'comigo', ctg: 'contigo', td: 'tudo', tds: 'todos', tdo: 'todo',
  blz: 'beleza', obg: 'obrigado', vlw: 'valeu', ta: 'esta', tah: 'esta', tao: 'estao', tava: 'estava', pra: 'para', pro: 'para o', pras: 'para as',
  pros: 'para os', cadastu: 'cadastro', num: 'em um', numa: 'em uma', dum: 'de um', duma: 'de uma', cm: 'como', cmo: 'como',
  fmlia: 'familia', fam: 'familia', famila: 'familia', familha: 'familia', eh: 'e', ehh: 'e',
  atendim: 'atendimento', atend: 'atendimento', benef: 'beneficio', assist: 'assistencia', prof: 'profissional', func: 'funcionario',
  bf: 'bolsa familia', pbf: 'bolsa familia', cad: 'cadastro', ct: 'conselho tutelar', ps: 'posto de saude'
};

const FRASES = [
  [/\bcad unico\b/g, 'cadunico'], [/\bcadastro unico\b/g, 'cadunico'], [/\bcad unic\b/g, 'cadunico'], [/\bcadunic\b/g, 'cadunico'],
  [/\bbolca\b/g, 'bolsa'], [/\bbolcha\b/g, 'bolsa'], [/\bbouca\b/g, 'bolsa'],
  [/\bo qu\b/g, 'o que'], [/\bpor que\b/g, 'porque'], [/\bpor ke\b/g, 'porque'], [/\bke\b/g, 'que'], [/\bkero\b/g, 'quero'],
  [/\bqual e o\b/g, 'qual o'], [/\bme da uma luz\b/g, 'me oriente'], [/\bme ajuda\b/g, 'me ajude'],
  [/\bbenefisio\b/g, 'beneficio'], [/\bbeneficiu\b/g, 'beneficio'], [/\bbenificio\b/g, 'beneficio'],
  [/\bassistensia\b/g, 'assistencia'], [/\bcondicionalidadi\b/g, 'condicionalidade'], [/\bcondicionalidadis\b/g, 'condicionalidades'],
  [/\bacolhimeto\b/g, 'acolhimento'], [/\bpsicologu\b/g, 'psicologo']
];

// Devolve o texto "limpo" para ser lido por regra: sem acento, minúsculas, sem abreviação de chat.
export function limparChat(texto) {
  let n = normalizar(texto);
  if (!n) return '';
  for (const par of FRASES) n = n.replace(par[0], par[1]);
  const palavras = n.split(' ').filter(Boolean).map(function (p) { return Object.prototype.hasOwnProperty.call(CHAT, p) ? CHAT[p] : p; });
  return palavras.join(' ').replace(/\s+/g, ' ').trim();
}

// ------------------------------------------------------------------ 2) fala do dia a dia -> termo técnico

const COLOQUIAL = [
  { id: 'bolsa-parou', re: /\b(?:bolsa|auxilio brasil|beneficio|bolsa familia)(?: familia)? (?:caiu|cortou|cortaram|bloqueou|bloquearam|bloqueado|suspendeu|suspenso|suspenderam|cancelou|cancelado|cancelaram|sumiu|parou|zerou|nao caiu|nao veio|nao pagou|nao depositou|nao foi pago|nao esta pagando)\b|\b(?:perdeu|perdi|perderam|perdendo|cortaram|cortou) (?:o |a )?(?:bolsa|beneficio|auxilio)\b/,
    termos: 'bolsa familia bloqueio suspensao cancelamento repercussao beneficio', sentido: 'o benefício do Bolsa Família parou, foi bloqueado ou cancelado' },
  { id: 'cesta', re: /\bcestas? basicas?\b|\bajuda de comida\b|\bpassando fome\b|\bsem (?:comida|o que comer|alimento|alimentos)\b|\bfome\b|\binseguranca alimentar\b/,
    termos: 'beneficio eventual seguranca alimentar vulnerabilidade temporaria', sentido: 'falta de alimento: benefício eventual e segurança alimentar' },
  { id: 'abrigo', re: /\babrig(?:o|os|ar|ada|ado|ados)\b|\bcasa de acolhida\b|\bcasa de passagem\b/,
    termos: 'acolhimento institucional servico de acolhimento', sentido: 'acolhimento institucional (o que o dia a dia chama de abrigo)' },
  { id: 'rua', re: /\b(?:morando|mora|moram|vivendo|vive|dormindo|dorme) (?:na|nas|em) rua\b|\bmoradores? de rua\b|\bsituacao de rua\b|\bpessoas? em situacao de rua\b|\bmendig\w+\b|\bsem teto\b/,
    termos: 'populacao em situacao de rua centro pop abordagem social servico especializado', sentido: 'pessoa em situação de rua: Centro POP e abordagem social' },
  { id: 'sem-documento', re: /\bsem (?:documento|documentos|certidao|rg|cpf|registro|identidade|titulo)\b|\bnao tem (?:documento|documentos|certidao|rg|cpf|registro)\b|\bperdeu (?:os )?(?:documentos?|a certidao|o rg|o cpf)\b|\bsegunda via\b|\bsem registro civil\b/,
    termos: 'documentacao civil certidao de nascimento registro civil gratuidade cadunico', sentido: 'falta de documentação civil (certidão, RG, CPF)' },
  { id: 'idoso-beneficio', re: /\b(?:beneficio|aposentadoria|ajuda|dinheiro|renda) (?:do|de|para|pra|ao) (?:o )?idos[oa]\b|\bloas idos[oa]\b|\bidos[oa] (?:sem|nao tem) (?:renda|aposentadoria|beneficio)\b/,
    termos: 'bpc idoso beneficio de prestacao continuada renda per capita 65 anos', sentido: 'benefício da pessoa idosa: o BPC' },
  { id: 'deficiencia-beneficio', re: /\b(?:beneficio|aposentadoria|ajuda|dinheiro|renda) (?:do|de|para|pra|ao) (?:o )?(?:deficiente|deficiencia|pcd)\b|\b(?:filh[oa]|crianca) (?:com )?(?:deficiencia|autismo|autista|tea|down)\b.*\b(?:beneficio|ajuda|renda|bpc)\b/,
    termos: 'bpc pessoa com deficiencia beneficio de prestacao continuada avaliacao biopsicossocial', sentido: 'benefício da pessoa com deficiência: o BPC' },
  { id: 'escola', re: /\b(?:nao vai|nao frequenta|parou de ir|evadiu|faltando|faltas?|falta) (?:a |na |da |de |nas |as )?(?:escola|aula|aulas)\b|\bfora da escola\b|\bevasao\b|\bcrianca (?:sem|nao) (?:estuda|estudando|escola)\b|\bbaixa frequencia\b/,
    termos: 'frequencia escolar condicionalidade educacao baixa frequencia busca ativa escolar', sentido: 'criança ou adolescente faltando à escola: condicionalidade de educação' },
  { id: 'saude-condicionalidade', re: /\bvacinas? (?:atrasad\w+|em atraso|vencid\w+)\b|\bcartao de vacina\b|\bnao (?:vacinou|vacinad[oa])\b|\bpre natal\b|\bgestante (?:sem|nao)\b|\bacompanhamento nutricional\b|\bpesagem\b|\bpeso e altura\b/,
    termos: 'condicionalidade saude vacinacao pre natal acompanhamento nutricional', sentido: 'acompanhamento de saúde do Bolsa Família (vacina, pré-natal, nutrição)' },
  { id: 'violencia', re: /\b(?:apanha|apanhando|apanhou|bate nela|bate nele|batendo|agredid\w+|violencia (?:domestica|em casa|contra)|maus tratos|abusad\w+|violentad\w+|abuso sexual|abuso fisico)\b/,
    termos: 'violencia protecao social especial creas paefi rede de protecao denuncia', sentido: 'situação de violência: proteção especial (CREAS/PAEFI) e rede' },
  // Exige a substância: "usa o CRAS" não é uso de droga.
  { id: 'drogas', re: /\b(?:usa|usando|usuari[oa] de|vicio em|viciad[oa] em|dependente de|dependencia de) (?:droga|drogas|crack|cocaina|alcool|bebida|maconha)\b|\balcoolatra\b|\balcoolismo\b|\bbebe (?:demais|muito (?:alcool|cerveja|pinga|bebida))\b|\bcrackudo\b/,
    termos: 'caps ad alcool e outras drogas atencao psicossocial reducao de danos', sentido: 'uso problemático de álcool ou outras drogas: CAPS AD e redução de danos' },
  { id: 'psicologo-sus', re: /\b(?:psicologo|psicologa|terapia|atendimento psicologico|saude mental)\b.*\b(?:sus|gratis|gratuit\w+|de graca|pelo posto|na ubs|no posto|sem pagar)\b|\b(?:sus|gratis|de graca|gratuit\w+|sem pagar)\b.*\b(?:psicologo|psicologa|terapia)\b/,
    termos: 'psicologo ubs caps saude mental raps atendimento psicologico sus', sentido: 'psicólogo ou terapia pelo SUS: UBS, CAPS e RAPS' },
  { id: 'mudanca', re: /\b(?:mudou|mudei|mudaram|mudando|mudanca) (?:de )?(?:bairro|endereco|casa|cidade|municipio|estado)\b|\bnovo endereco\b|\bmudou para\b|\bnao mora mais\b/,
    termos: 'mudanca de endereco atualizacao cadastral cadunico transferencia de municipio', sentido: 'mudança de endereço: atualização do cadastro' },
  { id: 'renda', re: /\b(?:perdeu|perdi|ficou|ficaram|ficando) (?:o |sem )?(?:emprego|trabalho|renda)\b|\bdesempregad\w+\b|\bsem renda\b|\bsem emprego\b|\barrumou (?:um )?emprego\b|\bconseguiu (?:um )?emprego\b|\bcarteira assinada\b|\bmudou a renda\b/,
    termos: 'renda atualizacao cadastral cadunico regra de protecao trabalho e renda', sentido: 'mudança de renda ou de trabalho: atualização cadastral e regra de proteção' },
  { id: 'nao-localizada', re: /\bnao (?:achei|encontrei|localizei|encontro|acho|localizo) (?:a )?(?:familia|moradia|casa|endereco)\b|\bfamilia (?:nao )?(?:localizada|encontrada)\b|\bendereco (?:errado|nao existe|inexistente|incorreto)\b|\bnao foi localizad\w+\b/,
    termos: 'familia nao localizada busca ativa visita domiciliar endereco inexistente averiguacao cadastral', sentido: 'família não encontrada no endereço: busca ativa e averiguação cadastral' },
  { id: 'recusa', re: /\b(?:nao quer|se recusa a|recusa|resiste a|nao aceita|nao adere|nao adere a)\b.*\b(?:ir|participar|acompanhamento|atendimento|servico|cras|creas|tratamento|escola|cartorio|visita)\b/,
    termos: 'adesao resistencia escuta qualificada vinculo participacao voluntaria acompanhamento familiar', sentido: 'a pessoa ou a família resiste ao serviço ou ao encaminhamento' },
  { id: 'gravidez', re: /\b(?:adolescente|menina|garota|filha|menor)\b.*\b(?:gravida|gravidez|gestante|engravidou)\b|\bgravidez (?:na adolescencia|precoce)\b/,
    termos: 'gravidez na adolescencia gestante protecao social pre natal beneficio variavel gestante', sentido: 'gravidez na adolescência' },
  { id: 'trabalho-infantil', re: /\b(?:crianca|menino|menina|filho|filha|adolescente) (?:trabalha|trabalhando|trabalhou|vendendo|pedindo|catando)\b|\btrabalho infantil\b/,
    termos: 'trabalho infantil peti erradicacao creas busca ativa', sentido: 'criança ou adolescente trabalhando: trabalho infantil' },
  { id: 'funeral', re: /\bfuneral\b|\benterro\b|\bvelorio\b|\bfalecimento\b|\bfaleceu\b.*\b(?:ajuda|beneficio|auxilio)\b/,
    termos: 'beneficio eventual auxilio funeral vulnerabilidade temporaria', sentido: 'ajuda com funeral: benefício eventual' },
  { id: 'natalidade', re: /\bnatalidade\b|\bbebe nasceu\b|\bnascimento do bebe\b|\benxoval\b|\bvai ter bebe\b/,
    termos: 'beneficio eventual auxilio natalidade vulnerabilidade temporaria', sentido: 'ajuda com o nascimento: benefício eventual (natalidade)' },
  { id: 'moradia', re: /\baluguel social\b|\bsem (?:casa|moradia|teto)\b|\bdespejo\b|\bdespejad\w+\b|\bperdeu a casa\b|\bcasa (?:caiu|alagou|queimou|pegou fogo)\b|\bdesabrig\w+\b/,
    termos: 'beneficio eventual calamidade moradia vulnerabilidade temporaria aluguel social acolhimento', sentido: 'perda ou falta de moradia: benefício eventual e acolhimento' },
  { id: 'luz', re: /\btarifa social\b|\bconta de luz\b|\bdesconto na luz\b|\benergia eletrica\b/,
    termos: 'tarifa social de energia eletrica cadunico desconto', sentido: 'desconto na conta de luz: tarifa social' },
  { id: 'renda-per-capita', re: /\brenda per capita\b|\bquanto (?:pode )?ganhar\b|\blimite de renda\b|\bteto de renda\b|\bmeio salario\b/,
    termos: 'renda familiar per capita meio salario minimo criterio de elegibilidade cadunico', sentido: 'limite de renda por pessoa da família' },
  { id: 'cadunico', re: /\bcadunico\b|\bnis\b|\bcartao do cidadao\b|\bnumero do nis\b/,
    termos: 'cadunico cadastro unico nis', sentido: 'Cadastro Único (CadÚnico)' },
  { id: 'bolsa-governo', re: /\b(?:dinheiro|ajuda|auxilio|beneficio|bolsa) (?:do|de) governo\b|\bauxilio brasil\b|\bauxilio emergencial\b|\bbolsao\b|\bdinheirinho do governo\b/,
    termos: 'bolsa familia programa de transferencia de renda', sentido: 'o que o dia a dia chama de "ajuda do governo": o Bolsa Família' },
  { id: 'servico-demora', re: /\b(?:fila|demora|demorando|nao atende|sem vaga|nao tem vaga|nao conseguem atender)\b.*\b(?:cras|creas|ubs|caps|servico|posto)\b/,
    termos: 'ouvidoria reclamacao acesso ao servico fluxo de atendimento', sentido: 'dificuldade de acesso ao serviço' },
  { id: 'sigilo', re: /\b(?:compartilh\w+|passar|mandar|enviar|repassar) (?:a |as )?(?:informacao|informacoes|dados|prontuario|relatorio)\b.*\b(?:whatsapp|zap|escola|juiz|policia|promotor|promotoria|conselho|outra equipe|outro servico)\b|\bsigilo\b/,
    termos: 'sigilo profissional compartilhamento de informacoes prontuario etica lgpd', sentido: 'dúvida sobre sigilo e compartilhamento de informações' }
];

// ------------------------------------------------------------------ 3) erro de digitação -> termo do SUAS

const DOMINIO = ('familia beneficio condicionalidade condicionalidades acolhimento cadastro cadunico prestacao continuada assistencia referencia psicologo psicologa ' +
  'conselho tutelar violencia documentacao certidao vulnerabilidade atendimento encaminhamento protecao convivencia fortalecimento vinculos deficiencia ' +
  'escolar frequencia vacinacao gestante averiguacao revisao suspensao bloqueio cancelamento recurso repercussao atualizacao endereco domicilio abordagem ' +
  'psicossocial socioeducativa infantil territorio equipamento unidade acompanhamento prontuario sigilo laudo parecer relatorio idosos adolescente crianca ' +
  'migrante refugiado indigena quilombola gratuidade escuta qualificada visita domiciliar interdisciplinar intersetorial ouvidoria denuncia calamidade eventual ' +
  'orfandade aposentadoria pensao trabalho desemprego renda cidadania medida protetiva guarda tutela adocao acolhida').split(' ').filter(function (t) { return t.length >= 6; });
const DOMINIO_SET = new Set(DOMINIO);

// Distância de edição (Damerau-Levenshtein simples). Entradas curtas.
function distancia(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d = [];
  for (let i = 0; i <= a.length; i++) d[i] = [i];
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

function termosParecidos(limpo) {
  const achados = [];
  const vistas = new Set();
  for (const t of limpo.split(' ')) {
    if (t.length < 6 || /\d/.test(t) || vistas.has(t) || DOMINIO_SET.has(t) || SIGLAS[t]) continue;
    vistas.add(t);
    const limite = t.length >= 10 ? 2 : 1;
    let melhor = null, menor = limite + 1;
    for (const cand of DOMINIO) {
      if (cand[0] !== t[0]) continue;
      const dist = distancia(t, cand, limite);
      if (dist < menor) { menor = dist; melhor = cand; }
    }
    if (melhor && achados.indexOf(melhor) < 0) achados.push(melhor);
  }
  return achados;
}

// ------------------------------------------------------------------ 4) o que a pessoa pede

// Ordem importa: o primeiro que combinar vale ("quanto tempo" é prazo, não valor).
const TIPOS_DE_PEDIDO_LOCAL = [
  ['prazo', /\b(?:prazo|quanto tempo|ate quando|quando (?:vence|expira|termina|acaba)|em quantos dias|dias uteis|data limite|tempo para)\b/, 'quer saber o PRAZO'],
  ['direito', /\b(?:tenho direito|tem direito|quem tem direito|quem pode (?:receber|ter|solicitar|pedir|acessar)|posso receber|elegivel|criterios?|requisitos?|quem recebe|publico alvo|a quem se destina|quem se enquadra|pode receber)\b/, 'quer saber QUEM TEM DIREITO ou o critério de acesso'],
  ['valor', /\b(?:quanto (?:e|vale|paga|recebe|custa|ganha|sera)|valor|limite de renda|renda per capita|teto)\b/, 'quer saber um VALOR ou limite'],
  ['base_legal', /\b(?:artigo|art|lei|decreto|portaria|resolucao|instrucao normativa|base legal|onde esta escrito|fundamento|em que norma|qual norma)\b/, 'quer a BASE LEGAL (norma e artigo)'],
  ['comparacao', /\b(?:diferenca entre|qual a diferenca|versus|vs|compar\w+|semelhanca entre|em que (?:difere|diferem))\b/, 'quer COMPARAR duas coisas'],
  ['modelo_documento', /\b(?:modelo de|redija|escreva|elabore|monte um|faca um|rascunho de|minuta de|exemplo de)\b.*\b(?:oficio|relatorio|parecer|laudo|encaminhamento|declaracao|ata|registro|carta|memorando|estudo social|plano)\b/, 'quer um MODELO de texto/documento'],
  ['procedimento', /\b(?:como (?:faco|fazer|proceder|agir|lidar|orientar|conduzir|registrar|encaminhar|solicitar|pedir|emitir|acessar|incluir|tirar|atualizar|abordar|trabalhar|devo)|o que (?:eu )?(?:faco|devo fazer|fazer)|passo a passo|qual o procedimento|qual o fluxo|devo (?:fazer|encaminhar|orientar)|posso (?:fazer|encaminhar))\b/, 'quer o PASSO A PASSO (o que fazer)'],
  ['definicao', /^(?:o que (?:e|sao|significa|quer dizer)|que (?:e|sao)|defina|definicao de|conceito de|significado de|para que serve|pra que serve|explique o que)\b/, 'quer uma DEFINIÇÃO'],
  ['quantidade', /\b(?:quantos|quantas|quantidade de|numero de)\b/, 'quer saber QUANTOS'],
  ['localizacao', /\b(?:onde (?:fica|tem|encontro|consigo|posso)|qual (?:cras|creas|ubs|caps|conselho|delegacia|centro pop) (?:atende|e o|fica)|que (?:cras|creas|ubs) atende|endereco|telefone)\b/, 'quer saber ONDE (unidade, endereço, telefone)'],
  ['motivo', /\b(?:porque (?:o|a|os|as|isso|ele|ela)|por qual motivo|qual (?:o )?motivo|motivo d[eao]|por que razao)\b/, 'quer saber o MOTIVO'],
  ['lista', /\b(?:quais (?:sao|os|as)|liste|listar|cite|me de exemplos|tipos de|quais tipos)\b/, 'quer uma LISTA'],
  ['pode', /^(?:(?:eu )?(?:posso|podemos|pode|podem|e permitido|e possivel|e obrigatorio|preciso|precisa|devo|deve|tem que|tenho que)\b)/, 'quer saber se PODE / se É OBRIGATÓRIO']
];

export function tipoDePedido(limpo) {
  for (const t of TIPOS_DE_PEDIDO_LOCAL) if (t[1].test(limpo)) return { tipo: t[0], leitura: t[2] };
  return { tipo: '', leitura: '' };
}

// ------------------------------------------------------------------ 5) o que muda a resposta

const SUJEITOS = [
  ['idoso', /\bidos[oa]s?\b|\b6[0-9] anos\b|\b7[0-9] anos\b|\bterceira idade\b|\bvelh[oa]\b/],
  ['crianca', /\bcrianc\w+\b|\bfilh[oa]s?\b|\bbebe\b|\bmenin[oa]s?\b|\binfantil\b/],
  ['adolescente', /\badolescent\w+\b|\bjovens?\b|\bmenor(?:es)?\b/],
  ['mulher', /\bmulher(?:es)?\b|\bmae\b|\bgestante\b|\bgravida\b/],
  ['pcd', /\bdeficien\w+\b|\bpcd\b|\bautis\w+\b|\bcadeirante\b/],
  ['migrante', /\bmigrant\w+\b|\brefugiad\w+\b|\bvenezuelan\w+\b|\bimigrante\b|\bestrangeir\w+\b/],
  ['indigena', /\bindigena\w*\b|\baldeia\b|\bcomunidade indigena\b/],
  ['rua', /\bsituacao de rua\b|\bmora na rua\b|\bmoradores? de rua\b/],
  ['familia', /\bfamilias?\b|\bfamiliar(?:es)?\b|\bresponsavel familiar\b/]
];

export function sinaisDoTexto(limpo) {
  const negacoes = [];
  const reNeg = /\b(?:nao|nunca|jamais|nem|sem|ninguem|recus(?:a|am|ando|ar|aram|ou|ada|ado)|se recusa|nega(?:m|r|ram)?|negou)\s+((?:[a-z0-9]+\s?){1,3})/g;
  let m;
  while ((m = reNeg.exec(limpo)) && negacoes.length < 3) {
    const frag = m[0].trim().split(' ').slice(0, 4).join(' ');
    if (frag.split(' ').length >= 2) negacoes.push(frag);
  }
  const condicionais = [];
  const reCond = /\b(?:e se|se|caso|quando|na hipotese de|no caso de)\s+((?:[a-z0-9]+\s?){2,5})/g;
  while ((m = reCond.exec(limpo)) && condicionais.length < 2) condicionais.push(m[0].trim());
  const urgencia = /\b(?:urgente|urgencia|imediat\w+|hoje|agora|amanha|ultimo dia|prazo (?:acaba|vence|termina)|vence (?:hoje|amanha))\b/.test(limpo);
  const sujeitos = SUJEITOS.filter(function (s) { return s[1].test(limpo); }).map(function (s) { return s[0]; });
  return { negacoes: negacoes, condicionais: condicionais, urgencia: urgencia, sujeitos: sujeitos };
}

// ------------------------------------------------------------------ 6) palavra com dois sentidos

const AMBIGUAS = [
  { palavra: /\bbeneficios?\b/, resolve: /\b(?:bpc|bolsa|eventual|eventuais|prestacao|continuada|auxilio|idos[oa]|deficien\w+|pbf|natalidade|funeral|variavel|cadunico|renda de cidadania|previdenci\w+|inss|aposentadoria)\b/,
    alternativas: 'BPC, Bolsa Família ou benefício eventual', nome: 'benefício' },
  { palavra: /\bconselho\b/, resolve: /\b(?:tutelar|municipal|nacional|cmas|cnas|crp|cfp|federal|regional|direitos|ct)\b/,
    alternativas: 'Conselho Tutelar, Conselho de Assistência Social ou Conselho de Psicologia', nome: 'conselho' },
  { palavra: /\bauxilio\b/, resolve: /\b(?:brasil|emergencial|natalidade|funeral|bolsa|eventual|doenca|reclusao|moradia|aluguel|previdenci\w+|inss)\b/,
    alternativas: 'benefício eventual, Bolsa Família ou auxílio previdenciário', nome: 'auxílio' }
];

function textoDeContexto(historico, estado) {
  const lista = Array.isArray(historico) ? historico : [];
  const recentes = lista.filter(function (h) { return h && h.texto; }).slice(-6).map(function (h) { return String(h.texto).slice(0, 300); });
  if (estado && typeof estado === 'object') recentes.push(String(estado.assunto || ''), String(estado.unidade || ''));
  return limparChat(recentes.join(' '));
}

export function ambiguidadesDe(limpo, historico, estado) {
  const achadas = [];
  let contexto = null;
  for (const a of AMBIGUAS) {
    if (!a.palavra.test(limpo) || a.resolve.test(limpo)) continue;
    if (contexto === null) contexto = textoDeContexto(historico, estado);
    if (a.resolve.test(contexto)) continue; // a conversa já disse qual é
    achadas.push({ palavra: a.nome, alternativas: a.alternativas });
  }
  return achadas;
}

// ------------------------------------------------------------------ 7) texto sem significado

const TECLADO = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', 'qazwsxedc'];
function ehSequenciaDeTeclado(p) {
  if (p.length < 4 || !/^[a-z]+$/.test(p)) return false;
  const inv = p.split('').reverse().join('');
  for (const linha of TECLADO) {
    for (let i = 0; i + 4 <= linha.length; i++) {
      const pedaco = linha.slice(i, i + 4);
      if (p.indexOf(pedaco) >= 0 || inv.indexOf(pedaco) >= 0) return true;
    }
  }
  return false;
}

function ruidoso(p) {
  if (SIGLAS[p] || DOMINIO_SET.has(p)) return false;
  if (/^\d+$/.test(p)) return false;
  if (p.length >= 4 && ehSequenciaDeTeclado(p)) return true;
  if (/([a-z])\1{3,}/.test(p) && p.length >= 5) return true;                   // kkkkk, aaaaaa
  if (p.length >= 5 && /^[a-z]+$/.test(p) && !/[aeiouy]/.test(p)) return true; // sem vogal e não é sigla conhecida
  if (/[^aeiouy0-9]{7,}/.test(p)) return true;                                  // 7 consoantes seguidas
  return false;
}

// Devolve '' (tem significado ou não dá para saber) ou o motivo. Só marca quando TODAS as palavras são ruído.
export function semSentido(texto) {
  const t = String(texto == null ? '' : texto).trim();
  if (!t) return 'vazio';
  const n = normalizar(t);
  if (!n) {
    if (/\p{Extended_Pictographic}/u.test(t)) return '';
    return /^[\s.?!,;:…\-_*#~^]+$/.test(t) ? 'so_pontuacao' : '';
  }
  const palavras = n.split(' ').filter(Boolean);
  if (!palavras.length) return '';
  if (palavras.every(ruidoso)) return palavras.some(ehSequenciaDeTeclado) ? 'teclado' : 'sem_vogal';
  return '';
}

export function respostaSemSentido() {
  return 'Não consegui entender essa mensagem: parece uma sequência de letras ou símbolos sem sentido. Pode escrever de novo, com as suas palavras? Por exemplo: "quem tem direito ao BPC?" ou "como orientar uma família que perdeu o Bolsa Família?".';
}

// ------------------------------------------------------------------ resultado

export function interpretarLocal(pergunta, historico = [], estado = null) {
  const original = String(pergunta == null ? '' : pergunta).trim();
  const limpo = limparChat(original);
  const sem = semSentido(original);
  const out = { original: original, limpo: limpo, semSentido: sem, tipo: '', leituraDoTipo: '', sentidos: [], termos: [], sinais: { negacoes: [], condicionais: [], urgencia: false, sujeitos: [] },
    ambiguidades: [], partes: [], confianca: sem ? 'baixa' : 'media' };
  if (!limpo || sem) return out;

  const termos = [];
  const acrescentar = function (lista) { for (const x of String(lista).split(' ')) if (x && termos.indexOf(x) < 0) termos.push(x); };
  for (const c of COLOQUIAL) {
    if (c.re.test(limpo)) { out.sentidos.push(c.sentido); acrescentar(c.termos); }
  }
  acrescentar(termosParecidos(limpo).join(' '));
  const jaDito = new Set(limpo.split(' '));
  out.termos = termos.filter(function (x) { return !jaDito.has(x); }).slice(0, 14);

  const tp = tipoDePedido(limpo);
  out.tipo = tp.tipo; out.leituraDoTipo = tp.leitura;
  out.sinais = sinaisDoTexto(limpo);
  out.ambiguidades = ambiguidadesDe(limpo, historico, estado);
  out.partes = partesDaPergunta(original);

  const reconheceu = out.sentidos.length > 0 || !!out.tipo || out.termos.length > 0;
  out.confianca = out.ambiguidades.length ? 'media' : reconheceu ? 'alta' : 'media';
  return out;
}

// Palavras a acrescentar na BUSCA (e só quando a busca original ficou fraca). '' quando não há o que acrescentar.
export function termosLocais(pergunta, historico, estado) {
  return interpretarLocal(pergunta, historico, estado).termos.join(' ');
}

// Consulta de busca com o texto limpo (chat expandido) + termos técnicos. '' se não mudou nada.
export function consultaLocal(pergunta, historico, estado) {
  const r = interpretarLocal(pergunta, historico, estado);
  if (r.semSentido) return '';
  const extra = r.termos.join(' ');
  const mudouChat = r.limpo && r.limpo !== normalizar(pergunta);
  if (!extra && !mudouChat) return '';
  return ((mudouChat ? r.limpo : '') + ' ' + extra).trim();
}

// Pista curta para a IA (entra em <leitura_da_pergunta>). '' se não há nada útil.
export function dicaLocal(pergunta, historico, estado) {
  const r = pergunta && typeof pergunta === 'object' ? pergunta : interpretarLocal(pergunta, historico, estado);
  if (r.semSentido) return '';
  const partes = [];
  if (r.sentidos.length) partes.push('Pelo jeito de falar, parece tratar de: ' + r.sentidos.slice(0, 2).join('; ') + '.');
  if (r.leituraDoTipo) partes.push('O pedido: ' + r.leituraDoTipo + '.');
  if (r.sinais.negacoes.length) partes.push('Atenção à negação ("' + r.sinais.negacoes[0] + '"): o contrário mudaria a resposta.');
  if (r.sinais.condicionais.length) partes.push('Há condição ("' + r.sinais.condicionais[0] + '"): responda para esse caso.');
  if (r.sinais.urgencia) partes.push('Há urgência: comece pelo próximo passo.');
  if (r.ambiguidades.length) partes.push('A palavra "' + r.ambiguidades[0].palavra + '" pode ser ' + r.ambiguidades[0].alternativas + ': diga em meia frase qual leu.');
  if (r.partes.length >= 2) partes.push('São ' + r.partes.length + ' perguntas numa só: responda todas.');
  return partes.join(' ').slice(0, 420);
}

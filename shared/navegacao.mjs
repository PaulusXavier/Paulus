// Navegação por linguagem natural: entende o pedido de abrir uma aba/tela do jeito que a pessoa fala, no aparelho, sem IA e sem rede.
//
// Antes: "abrir despesas" abria; "quero ver quanto gastei no mês", "abre as despezas" (erro de digitação) ou "onde fica o player de música?"
// iam para a IA (gastando cota) ou caíam em "não encontrei essa tela".
//
// Agora, na ordem:
//   1. frase de TAREFA que só uma tela resolve ("quanto gastei este mês", "o que tenho marcado amanhã", "quero ouvir uma música");
//   2. pedido com verbo/desejo/"onde fica" + nome ou sinônimo da tela, tolerando plural, acento e erro de digitação;
//   3. nome curto da tela com erro de digitação ("despezas", "agnda", "relatorio local").
// Se duas telas empatam, devolve a dúvida (botões "Você quis dizer?") em vez de chutar. Pergunta de conceito ("o que é um gráfico de
// pizza?", "como funciona o mapa de Roraima?") NUNCA abre tela: segue para a base de normas e para a IA.
//
//   interpretarNavegacao(texto, acoes) -> { tipo:'abrir', id, motivo } | { tipo:'duvida', ids:[...] } | null
//   acoesParecidas(texto, acoes, max)  -> [{ id, pontos }] melhores candidatas, sem exigir verbo (usado quando "abrir X" não achou X)
//   descricaoPadraoAcao(id)            -> frase curta que ajuda a IA a propor o botão certo
//
// acoes: [{ id, titulo, rotulos:[...], nome?, confirmar?, fechar?, descricao?, palavras? }]  (o que o app registrou)
// Roda no navegador e no Worker; nomes com prefixo "nav" para não colidir no arquivo único do navegador.

import { normalizar } from './busca.mjs';

// Palavras que não dizem qual tela é.
const NAV_VAZIAS = new Set(['o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas', 'de', 'do', 'da', 'dos', 'das', 'no', 'na', 'nos', 'nas', 'em', 'ao', 'aos', 'para', 'pra', 'pro', 'por', 'pelo', 'pela', 'com', 'e', 'ou', 'que', 'meu', 'minha', 'meus', 'minhas', 'seu', 'sua', 'aqui', 'ai', 'la', 'esse', 'essa', 'esses', 'essas', 'este', 'esta', 'estes', 'estas', 'isso', 'isto', 'favor', 'paulus', 'agora', 'so', 'ja', 'tambem', 'mais', 'me', 'te', 'eu', 'voce', 'vc', 'tu', 'pode', 'poderia', 'consegue', 'vamos', 'vamo', 'bora', 'entao', 'tem', 'ter', 'tinha', 'tenho', 'preciso', 'precisava', 'quero', 'queria', 'gostaria', 'vou', 'se', 'seria', 'possivel', 'der', 'da', 'dar', 'sobre', 'tipo', 'ne', 'ta', 'esta', 'um pouco', 'rapido', 'rapidinho', 'depois', 'antes']);
// Verbos de pedir/abrir e palavras de "estrutura do app": somem do conteúdo.
const NAV_PEDIDO = new Set(['abrir', 'abra', 'abre', 'abri', 'aberta', 'aberto', 'ver', 'veja', 've', 'vejo', 'mostrar', 'mostre', 'mostra', 'exibir', 'exiba', 'ir', 'va', 'vai', 'leve', 'leva', 'levar', 'entrar', 'entre', 'entra', 'acessar', 'acesse', 'acessa', 'acesso', 'consultar', 'consulte', 'consulta', 'checar', 'cheque', 'confere', 'conferir', 'confira', 'olhar', 'olha', 'olhe', 'olhada', 'visualizar', 'usar', 'use', 'utilizar', 'mexer', 'chamar', 'chame', 'chama', 'iniciar', 'inicie', 'carregar', 'carregue', 'achar', 'ache', 'encontrar', 'encontre', 'cade', 'onde', 'fica', 'ficam', 'abro', 'acho', 'encontro', 'chego', 'como', 'aba', 'abas', 'tela', 'telas', 'painel', 'paineis', 'pagina', 'janela', 'aplicativo', 'app', 'secao', 'opcao', 'ferramenta', 'funcao', 'modulo', 'menu', 'botao', 'parte', 'area']);
// Tempo sozinho nunca decide a tela ("hoje", "amanhã", "mês").
const NAV_TEMPO = new Set(['hoje', 'amanha', 'ontem', 'dia', 'dias', 'mes', 'meses', 'semana', 'ano', 'agora', 'depois', 'logo', 'cedo', 'tarde', 'noite', 'janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado', 'domingo']);

// Pergunta de conceito/explicação: nunca vira abertura de tela.
const NAV_RE_PERGUNTA = /\b(?:o que e|o que sao|o que significa|que e|significa|significam|como funciona|como funcionam|como fazer|como faco|como faz|como calcular|como calcula|por que|porque|pq|qual a diferenca|qual e a diferenca|diferenca entre|quando usar|quando devo|quando posso|para que serve|pra que serve|serve para|explique|explica|me explica|explicar|saber|entender|descobrir|quem|quais|qual|quanto custa|quantos|quantas|tenho direito|posso|devo|pode ser|e permitido|norma|lei|artigo|resolucao|portaria|decreto|cras|creas|bpc|paif|suas|caps|cadunico|bolsa familia|condicionalidade\w*)\b/;
// Frase que pede ajuda de conteúdo (quem escreve é a IA/habilidades), mesmo citando o nome de uma tela.
const NAV_RE_CONTEUDO = /\b(?:escrev\w+|redij\w+|elabor\w+|mont(?:ar|e) (?:um|uma)|fazer (?:um|uma)|faca (?:um|uma)|preciso de (?:um|uma)|me ajud\w+|ajuda|corrij\w+|revis\w+|resum\w+|modelo de|exemplo de|ideia\w*|sugest\w+|dica\w*)\b/;

// Cabeças de pedido: o que a pessoa diz ANTES do nome da tela.
const NAV_RE_VERBO = /^(?:abr\w*|ver|veja|ve|mostr\w+|exib\w+|ir|va|vai|vamos|vamo|bora|lev\w+|entr\w+|acess\w+|consult\w+|chec\w+|conferi\w*|confir\w*|olh\w+|visualiz\w+|usar|use|utiliz\w+|mexer|cham\w+|inici\w+|carreg\w+|ach\w+|encontr\w+|da uma olhada|dar uma olhada|me da uma olhada|poe|bota|coloca|ativ\w+|liga|ligue)\b/;
const NAV_RE_DESEJO = /^(?:(?:eu )?(?:quero|queria|preciso|precisava|gostaria|vou querer|vou precisar|tenho que|tenho de|devo)|(?:voce |vc )?(?:pode|poderia|consegue|conseguiria)|da (?:pra|para)|tem como|seria possivel|me (?:da|de|leva|leve|mostra|mostre|abre|abra)|deixa eu|deixe eu|quer)\s+(?:me\s+|eu\s+|que (?:voce|vc)\s+|ate\s+|so\s+)*(?:abr\w*|ver|veja|mostr\w+|exib\w+|ir|va|vai|lev\w+|entr\w+|acess\w+|consult\w+|chec\w+|conferi\w*|olh\w+|visualiz\w+|usar|use|utiliz\w+|mexer|cham\w+|ach\w+|encontr\w+|da uma olhada|dar uma olhada)\b/;
const NAV_RE_ONDE = /^(?:onde (?:fica|ficam|esta|estao|eu acho|acho|encontro|eu encontro|eu vejo|vejo|abro|eu abro)|cade|em que (?:aba|tela|lugar)|qual (?:a )?(?:aba|tela)|como (?:eu )?(?:abro|acesso|chego|entro|vejo|encontro|acho|uso|mexo)|onde (?:eu )?(?:vejo|abro|acho|encontro))\b/;

// Dicas por tela: palavras e jeitos de falar que o nome oficial não traz. (rotulos e título vêm do app; isto só soma.)
// d: sinônimos (valem COM verbo/desejo/"onde fica");  f: frases de tarefa (valem SOZINHAS: são tão específicas que só aquela tela resolve).
const NAV_DICAS = {
  'painel-despesas': {
    d: ['gasto', 'gastei', 'gastar', 'conta de luz', 'conta de agua', 'conta de energia', 'boleto', 'boletos', 'fatura', 'aluguel', 'internet', 'orcamento', 'contas a pagar', 'vencimento das contas', 'pagamentos do mes'],
    f: [/\bquanto (?:eu )?(?:gastei|paguei|devo|gasto|ja gastei)\b/, /\b(?:minhas|meus) (?:contas|despesas|gastos|boletos|faturas)\b/, /\b(?:lancar|registrar|incluir|adicionar|anotar) (?:uma |a |essa |mais uma )?(?:despesa|conta|gasto|boleto)\b/, /\bcontas? (?:do|deste|desse|desse) mes\b/]
  },
  'painel-agenda': {
    d: ['compromisso', 'compromissos', 'marcado', 'agendado', 'reuniao', 'prazo', 'prazos', 'calendario', 'lembrete', 'lembretes', 'aviso', 'dias uteis', 'agendar', 'agendei', 'marcar', 'visita marcada', 'atendimento marcado', 'feriado', 'feriados'],
    f: [/\b(?:o que|oq) (?:eu )?(?:tenho|tem) (?:marcado|agendado|na agenda|pra fazer|para fazer|de compromisso)\b/, /\b(?:meus?|minha) (?:compromissos?|agenda|lembretes?|prazos?)\b/, /\b(?:marcar|agendar|criar|colocar|botar|anotar na agenda) (?:um |uma |o |a )?(?:compromisso|lembrete|reuniao|aviso|visita|prazo)\b/, /\b(?:tenho|tem) (?:algo|alguma coisa|compromisso|reuniao|visita) (?:marcad\w+ )?(?:hoje|amanha|essa semana|esta semana|na semana)\b/]
  },
  'painel-hoje': {
    d: ['resumo do dia', 'meu dia', 'como esta o dia'],
    f: [/\b(?:resumo do dia|meu dia|como (?:esta|ta) (?:o )?(?:meu )?dia|o que (?:tem )?(?:pra|para) hoje|o dia de hoje|painel hoje)\b/]
  },
  'painel-notas': {
    d: ['anotar', 'anotacao', 'nota', 'notas', 'apontamento', 'caderno', 'lista de compras', 'lista de mercado', 'supermercado', 'compras'],
    f: [/\b(?:quero|vou|preciso|deixa|deixe|pode|bora|vamos) (?:eu )?(?:anotar|apontar|escrever uma nota|fazer uma anotacao)\b/, /\blista de (?:compras|mercado|supermercado)\b/, /\b(?:anotar|adicionar|incluir|colocar) (?:na|a|na minha) lista\b/]
  },
  'painel-musica': {
    d: ['ouvir', 'escutar', 'tocar', 'playlist', 'mp3', 'cancao', 'cancoes', 'som', 'musica', 'musicas', 'album', 'albuns'],
    f: [/\b(?:quero|vou|bora|vamos|queria|preciso) (?:ouvir|escutar|tocar|colocar|botar|por)(?: uma| umas| a| as| minha| minhas| um pouco de)? ?(?:musica|musicas|playlist|som|cancao)\b/, /\b(?:poe|bota|coloca|toca|toque|ponha) (?:uma |umas |a |as |minha |minhas )?(?:musica|musicas|playlist|som)\b/]
  },
  'painel-videos': {
    d: ['assistir', 'filme', 'filmes', 'video', 'videos', 'serie', 'series', 'legenda', 'legendas', 'player de video'],
    f: [/\b(?:quero|vou|bora|vamos|queria|preciso) (?:assistir|ver|rever)(?: um| uns| o| os| esse| esses)? ?(?:video|videos|filme|filmes|serie|series)\b/, /\b(?:poe|bota|coloca|toca|ponha) (?:um |uns |o |os )?(?:video|videos|filme|filmes)\b/]
  },
  'painel-clima': {
    d: ['chuva', 'chover', 'calor', 'frio', 'sol', 'temperatura', 'previsao', 'tempo', 'clima', 'guarda chuva', 'nublado'],
    f: [/\b(?:vai|ira|deve|vem) (?:chover|fazer calor|fazer frio|ter sol)\b/, /\b(?:preciso|devo|levo|levar) (?:de |do |levar )?(?:guarda chuva|sombrinha|casaco)\b/, /\bcomo esta (?:o )?(?:tempo|clima)\b/]
  },
  'painel-apartamento': {
    d: ['apartamento', 'apto', 'imovel', 'parcela', 'parcelas', 'financiamento', 'residencial', 'condominio', 'contrato', 'obra', 'tour'],
    f: [/\b(?:minhas?|meus?) (?:parcelas?|financiamento|apartamento|apto|imovel)\b/, /\bparcelas? do (?:apartamento|apto|financiamento|imovel)\b/, /\bquanto (?:eu )?(?:ja )?paguei do (?:apartamento|apto|financiamento)\b/]
  },
  'painel-relatorios': {
    d: ['relatorio local', 'relatorios locais', 'comparar planilhas', 'comparar meses', 'planilha do mds', 'planilhas mds', 'condicionalidades planilha'],
    f: [/\b(?:comparar|comparacao) (?:as |a )?(?:planilhas?|meses|mes anterior)\b/, /\bdividir (?:a |as )?(?:planilha|familias|condicionalidades)\b/]
  },
  'painel-mapa': {
    d: ['rota', 'rotas', 'trajeto', 'percurso', 'gps', 'endereco', 'como chegar', 'waze', 'google maps', 'mapa offline', 'paradas', 'visitas do dia'],
    f: [/\b(?:quero|vou|preciso|bora|vamos) (?:ver|abrir|usar) (?:o )?(?:mapa|gps)\b/]
  },
  'painel-graficos': {
    d: ['grafico', 'graficos', 'grafico de barras', 'grafico de pizza', 'histograma', 'boxplot', 'dispersao', 'spss', 'analise de dados', 'planilha para grafico', 'estatistica', 'estatisticas'],
    f: [/\b(?:quero|vou|preciso|bora|vamos) (?:fazer|gerar|montar|criar) (?:um |uns |os )?(?:grafico|graficos|histograma|boxplot)\b/]
  },
  'painel-central-pdf': {
    d: ['pdf', 'pdfs', 'juntar pdf', 'unir pdf', 'dividir pdf', 'comprimir pdf', 'converter pdf', 'pdf para word', 'word para pdf', 'ocr', 'marca d agua', 'numerar paginas', 'tarjar'],
    f: [/\b(?:juntar|unir|dividir|girar|comprimir|converter|numerar|tarjar|assinar) (?:um |uns |os |as |meus |meu )?(?:pdf|pdfs|arquivos pdf)\b/]
  },
  'painel-conferencia': {
    d: ['conferir norma', 'conferencia', 'normas pendentes', 'conferir documento', 'fila de conferencia'],
    f: []
  },
  'painel-cota': { d: ['cota', 'franquia', 'consumo', 'limite da ia', 'quanto da ia'], f: [/\bquanto (?:ainda )?(?:resta|sobrou|falta|tenho) (?:da |de )?(?:cota|ia)\b/] },
  'painel-aparencia': { d: ['aparencia', 'tema', 'tema escuro', 'tema claro', 'modo escuro', 'modo claro', 'fonte', 'letra', 'tamanho do texto', 'cor', 'cores', 'fundo', 'plano de fundo'], f: [/\b(?:aumentar|diminuir|mudar|trocar|ajustar) (?:a |o )?(?:letra|fonte|tamanho do texto|tema|cor|fundo)\b/] },
  'tema-escuro': { d: ['tema escuro', 'modo escuro', 'fundo escuro', 'escurecer'], f: [/\b(?:ativar|colocar|por|poe|deixar|mudar para|trocar para|usar) (?:o )?(?:tema|modo|fundo) escuro\b/] },
  'tema-claro': { d: ['tema claro', 'modo claro', 'fundo claro', 'clarear'], f: [/\b(?:ativar|colocar|por|poe|deixar|mudar para|trocar para|usar) (?:o )?(?:tema|modo|fundo) claro\b/] },
  'tema-auto': { d: ['tema automatico', 'tema do aparelho', 'modo automatico'], f: [] },
  'painel-voz': { d: ['escolher a voz', 'voz do paulus', 'vozes', 'trocar a voz', 'mudar a voz'], f: [/\b(?:trocar|mudar|escolher) (?:a )?voz\b/] },
  'modo-voz': { d: ['conversa por voz', 'conversa falada', 'falar com voce', 'modo voz'], f: [/\b(?:quero|vou|bora|vamos) (?:falar|conversar) (?:com voce|por voz|falando)\b/] },
  'modo-foco': { d: ['modo foco', 'concentrar', 'foco'], f: [] },
  'nova-conversa': { d: ['nova conversa', 'conversa nova', 'comecar de novo', 'limpar a conversa', 'recomecar'], f: [/\b(?:comecar|recomecar|iniciar) (?:de novo|do zero|outra conversa)\b/, /\blimpar (?:a )?conversa\b/] },
  'salvar-conversa': { d: ['salvar a conversa', 'exportar a conversa', 'baixar a conversa', 'guardar a conversa'], f: [] },
  'painel-sistemas': { d: ['lista de sistemas', 'meus links', 'atalhos dos sites', 'painel de sistemas'], f: [] },
  'sis-todos': { d: ['meus sistemas', 'todos os sistemas', 'sites do trabalho', 'meus sites'], f: [/\babrir (?:tudo|todos) (?:do|de) (?:trabalho|servico)\b/] },
  // Modelos 3D (abrem a página do modelo em outra aba)
  'modelo-sistema-solar': { d: ['sistema solar', 'planetas', 'planeta', 'sol e planetas', 'orbitas', 'astronomia'], f: [] },
  'modelo-mapa-roraima': { d: ['mapa 3d de roraima', 'roraima 3d', 'roraima em 3d', 'mapa de roraima em 3d', 'municipios de roraima 3d', 'estado de roraima 3d'], f: [] },
  'modelo-mapa-boa-vista': { d: ['mapa 3d de boa vista', 'mapa 3d boa vista', 'mapa 3d bv', 'boa vista 3d', 'boa vista em 3d', 'bairros em 3d', 'mapa de boa vista em 3d', 'cidade em 3d'], f: [] },
  'modelo-fz15': { d: ['modelo fz15 3d', 'modelo fz15', 'modelo da fz15', 'modelo fz 15 3d', 'modelo 3d fz15', 'fz15 modelo 3d', 'fz 15 3d', 'fz15 3d', 'fz15 em 3d', 'moto 3d', 'moto em 3d', 'modelo 3d da fz15', 'modelo 3d da moto', 'fz15 holografica', 'moto holografica'], f: [] },
  // Etapas (abas internas) de Relatórios locais
  'rel-comparar': { d: ['comparar meses', 'comparar mes anterior', 'mes anterior e atual', 'etapa 1 relatorios', 'comparar planilhas de bolsa familia'], f: [] },
  'rel-dividir': { d: ['dividir por tecnico', 'divisao por tecnico', 'territorio volante', 'etapa 2 relatorios', 'distribuir familias', 'dividir familias'], f: [] },
  'rel-pdf-individual': { d: ['pdf individual', 'relatorio individual', 'etapa 3 relatorios', 'pdf de cada familia', 'ficha individual em pdf'], f: [] },
  'rel-abrigos': { d: ['abrigos', 'abrigo', 'relatorio de abrigos', 'acolhimento institucional relatorio', 'etapa 5 relatorios'], f: [] },
  'rel-rota-visita': { d: ['rota de visita', 'rota de visitas', 'rota das visitas', 'etapa 6 relatorios', 'folha resumo rota'], f: [] },
  'rel-planilhas-mds': { d: ['planilhas mds', 'planilha mds', 'planilhas do mds', 'etapa 7 relatorios', 'sibec planilha', 'sigpbf planilha'], f: [] }
};

// Descrições curtas (para a IA propor o botão certo quando o app não deu uma).
const NAV_DESCRICOES = {
  'painel-despesas': 'contas e gastos do mês (água, luz, internet, aluguel), lançar e conferir despesas',
  'painel-agenda': 'compromissos, lembretes, prazos, feriados e dias úteis',
  'painel-hoje': 'resumo do dia: compromissos, prazos e clima de hoje',
  'painel-notas': 'anotações rápidas e lista de compras',
  'painel-musica': 'tocar músicas, playlists e fila (MP3 do aparelho)',
  'painel-videos': 'assistir vídeos do aparelho, com legenda',
  'painel-clima': 'previsão do tempo de Boa Vista',
  'painel-apartamento': 'parcelas, vencimentos e contrato do apartamento',
  'painel-relatorios': 'relatórios e planilhas locais (comparar meses, dividir por técnico, PDFs, abrigos, rota, MDS)',
  'painel-mapa': 'mapa, rotas de visita, GPS e mapa offline',
  'painel-graficos': 'gráficos e análises estilo SPSS a partir de uma tabela',
  'painel-central-pdf': 'juntar, dividir, girar, numerar, comprimir, converter e fazer OCR de PDF',
  'painel-conferencia': 'conferir normas da base com o documento original',
  'painel-cota': 'quanto da cota gratuita da IA já foi usado',
  'painel-aparencia': 'tema, cores, fundo e tamanho do texto',
  'tema-escuro': 'mudar o tema para escuro',
  'tema-claro': 'mudar o tema para claro',
  'tema-auto': 'tema automático, igual ao do aparelho',
  'painel-voz': 'escolher a voz que fala as respostas',
  'modo-voz': 'conversar falando, sem digitar',
  'modo-foco': 'esconder painéis e efeitos para se concentrar',
  'nova-conversa': 'limpar a conversa e começar outra',
  'salvar-conversa': 'baixar a conversa em arquivo .md',
  'painel-sistemas': 'lista de botões com os sites do trabalho',
  'sis-todos': 'abrir todos os sites do trabalho de uma vez',
  'modelo-sistema-solar': 'modelo 3D didático do Sistema Solar',
  'modelo-mapa-roraima': 'mapa 3D de Roraima por município',
  'modelo-mapa-boa-vista': 'mapa 3D de Boa Vista por bairro',
  'modelo-fz15': 'modelo 3D da moto Yamaha FZ15 (sólido, holograma e vista explodida)',
  'rel-comparar': 'Relatórios, etapa 1: comparar a planilha do mês anterior com a do atual',
  'rel-dividir': 'Relatórios, etapa 2: dividir as famílias por técnico (Território Volante)',
  'rel-pdf-individual': 'Relatórios, etapa 3: PDF individual por família',
  'rel-abrigos': 'Relatórios, etapa 5: relatório dos abrigos',
  'rel-rota-visita': 'Relatórios, etapa 6: rota de visita a partir das folhas resumo',
  'rel-planilhas-mds': 'Relatórios, etapa 7: planilhas do MDS (SIBEC/SIGPBF)'
};

export function descricaoPadraoAcao(id) { return NAV_DESCRICOES[id] || ''; }

// ------------------------------------------------------------------ texto

// Plural, "-ões" e verbo no gerúndio mais comum: "despesas" e "despesa", "anotações" e "anotação" se encontram.
function navRaiz(p) {
  if (p.length <= 3) return p;
  if (/oes$/.test(p) || /aes$/.test(p)) return p.slice(0, -3) + 'ao';
  if (p.length > 4 && /s$/.test(p) && !/(?:us|is)$/.test(p)) return p.slice(0, -1);
  return p;
}

function navTokens(texto, soConteudo) {
  const t = normalizar(texto).split(' ').filter(Boolean);
  const saida = [];
  for (const w of t) {
    if (NAV_VAZIAS.has(w)) continue;
    if (soConteudo && NAV_PEDIDO.has(w)) continue;
    saida.push(navRaiz(w));
  }
  return saida;
}

// Distância de edição com troca de letras vizinhas ("agnda", "relatroio"); para cedo quando passa do limite.
function navDist(a, b, max) {
  if (a === b) return 0;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > max) return max + 1;
  let prev2 = null, prev = [], atual = [];
  for (let j = 0; j <= lb; j++) prev[j] = j;
  for (let i = 1; i <= la; i++) {
    atual = [i];
    let menor = i;
    for (let j = 1; j <= lb; j++) {
      const custo = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, atual[j - 1] + 1, prev[j - 1] + custo);
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      atual[j] = v;
      if (v < menor) menor = v;
    }
    if (menor > max) return max + 1;
    prev2 = prev; prev = atual;
  }
  return prev[lb];
}

// Quanto a palavra da pessoa (q) combina com a do vocabulário (v): 1 igual; ~0,85 uma letra errada; ~0,8 começo igual. Palavra curta só casa igual.
function navCasa(q, v) {
  if (q === v) return 1;
  const m = Math.min(q.length, v.length);
  if (m >= 5 && Math.abs(q.length - v.length) <= 3 && (v.startsWith(q) || q.startsWith(v))) return 0.8;
  const max = m >= 9 ? 2 : m >= 5 ? 1 : 0;
  if (max) {
    const d = navDist(q, v, max);
    if (d <= max) return d === 1 ? 0.85 : 0.7;
  }
  return 0;
}

// ------------------------------------------------------------------ vocabulário de cada tela

function navEntradas(a) {
  const entradas = [];
  const juntar = function (frase, peso) {
    const tokens = navTokens(frase, true);
    if (!tokens.length) return;
    // frase só de tempo ("hoje", "mês") não identifica tela
    if (tokens.every(function (w) { return NAV_TEMPO.has(w); })) return;
    entradas.push({ tokens: tokens, peso: peso });
  };
  (a.rotulos || []).forEach(function (r) { juntar(r, 1); });
  if (a.titulo) juntar(a.titulo, 1);
  (a.palavras || []).forEach(function (r) { juntar(r, 0.9); });
  const dicas = NAV_DICAS[a.id];
  if (dicas) dicas.d.forEach(function (r) { juntar(r, 0.88); });
  return entradas;
}

// Melhor entrada da tela para as palavras da pessoa. Devolve { pontos, usadas } ou null.
function navPontuar(qTokens, entradas) {
  let melhor = null;
  for (const e of entradas) {
    const P = e.tokens;
    let soma = 0;
    const usadas = new Set();
    for (const p of P) {
      let m = 0, qi = -1;
      for (let i = 0; i < qTokens.length; i++) { const s = navCasa(qTokens[i], p); if (s > m) { m = s; qi = i; } }
      if (m > 0) { soma += m; usadas.add(qi); }
    }
    const cobertura = soma / P.length;
    if (cobertura < (P.length <= 3 ? 0.8 : 0.7)) continue;
    const pontos = cobertura * e.peso + 0.08 * (Math.min(P.length, 3) - 1);
    if (!melhor || pontos > melhor.pontos) melhor = { pontos: pontos, usadas: usadas };
  }
  return melhor;
}

function navFrase(texto, acaoId) {
  const dicas = NAV_DICAS[acaoId];
  if (!dicas) return false;
  return dicas.f.some(function (re) { return re.test(texto); });
}

function navCabeca(alvo) {
  if (NAV_RE_ONDE.test(alvo)) return 'onde';
  if (NAV_RE_DESEJO.test(alvo)) return 'desejo';
  if (NAV_RE_VERBO.test(alvo)) return 'verbo';
  return '';
}

// Tira cortesias do começo ("por favor", "paulus,", "então", "pode").
function navLimpar(texto) {
  return normalizar(texto).replace(/^(?:(?:por favor|paulus|entao|agora|ola|oi|ei|opa|bom dia|boa tarde|boa noite)\s+)+/, '').replace(/\b(?:por favor|pfv|pf)\b/g, ' ').replace(/\s+/g, ' ').trim();
}

// ------------------------------------------------------------------ API

// Candidatas ordenadas pela semelhança com o que a pessoa disse, sem exigir verbo.
export function acoesParecidas(texto, acoes, max) {
  const qTokens = navTokens(navLimpar(texto), true);
  if (!qTokens.length) return [];
  const lista = [];
  for (const a of acoes || []) {
    if (!a || a.fechar) continue;
    const r = navPontuar(qTokens, navEntradas(a));
    if (r && r.pontos >= 0.6) lista.push({ id: a.id, pontos: r.pontos, usadas: r.usadas.size });
  }
  lista.sort(function (x, y) { return y.pontos - x.pontos; });
  return lista.slice(0, max || 3);
}

export function interpretarNavegacao(texto, acoes) {
  const alvo = navLimpar(texto);
  if (!alvo || alvo.length > 140) return null;
  const lista = (acoes || []).filter(function (a) { return a && a.id && !a.fechar; });
  if (!lista.length) return null;
  const palavras = alvo.split(' ').filter(Boolean);
  if (palavras.length > 16) return null;

  const cabeca = navCabeca(alvo);
  const pergunta = NAV_RE_PERGUNTA.test(alvo) || /\?\s*$/.test(String(texto || '').trim()) && cabeca !== 'onde' && cabeca !== 'desejo';
  const ehConteudo = NAV_RE_CONTEUDO.test(alvo);
  const temNumero = /\d/.test(alvo) && !/\b3d\b/.test(alvo) && !/\betapa \d\b/.test(alvo);
  // "onde fica o relatório" e "como abro a agenda" são sobre a TELA, não sobre o conteúdo: a palavra "como" aí não bloqueia.
  const perguntaDeConteudo = pergunta && cabeca !== 'onde' && !(cabeca === 'verbo' && palavras.length <= 5 && !NAV_RE_PERGUNTA.test(alvo));

  // 1) frase de tarefa: só vale curta, sem pergunta de conteúdo (um "?" no fim não basta para bloquear: "quanto gastei este mês?")
  if (!NAV_RE_PERGUNTA.test(alvo) && !ehConteudo && !temNumero && palavras.length <= 11) {
    const fortes = lista.filter(function (a) { return !a.confirmar && navFrase(alvo, a.id); });
    if (fortes.length === 1) return { tipo: 'abrir', id: fortes[0].id, motivo: 'tarefa' };
    if (fortes.length > 1) return { tipo: 'duvida', ids: fortes.slice(0, 3).map(function (a) { return a.id; }) };
  }

  const qTokens = navTokens(alvo, true);
  if (!qTokens.length) return null;

  // 2) pedido com verbo, desejo ("quero ver") ou "onde fica"
  if (cabeca && !perguntaDeConteudo && !ehConteudo && !temNumero) {
    const ranque = [];
    for (const a of lista) {
      const r = navPontuar(qTokens, navEntradas(a));
      if (r) ranque.push({ a: a, pontos: r.pontos, usadas: r.usadas.size });
    }
    ranque.sort(function (x, y) { return (y.pontos + 0.12 * y.usadas) - (x.pontos + 0.12 * x.usadas); });
    const topo = ranque[0];
    if (topo && topo.pontos >= 0.75 && qTokens.filter(function (w) { return !NAV_TEMPO.has(w); }).length - topo.usadas <= 1) {
      // empate de verdade: pontos parecidos E a outra tela não explica menos palavras do pedido ("relatório de abrigos" não empata com "relatórios")
      const quase = ranque.filter(function (r) { return r !== topo && r.pontos >= 0.75 && topo.pontos - r.pontos < 0.1 && r.usadas >= topo.usadas; });
      if (!quase.length) return { tipo: 'abrir', id: topo.a.id, motivo: cabeca };
      return { tipo: 'duvida', ids: [topo].concat(quase).slice(0, 3).map(function (r) { return r.a.id; }) };
    }
    return null;
  }

  // 3) nome curto, sem verbo, com erro de digitação: só telas que o app marcou como "nome" e só se a frase for quase só o nome
  if (!pergunta && !ehConteudo && !temNumero && qTokens.length <= 3 && palavras.length <= 4) {
    const ranque = [];
    for (const a of lista) {
      if (!a.nome || a.confirmar) continue;
      const r = navPontuar(qTokens, navEntradas(a));
      if (r && r.usadas.size === qTokens.length) ranque.push({ a: a, pontos: r.pontos });
    }
    ranque.sort(function (x, y) { return y.pontos - x.pontos; });
    const topo = ranque[0];
    if (topo && topo.pontos >= 0.75 && (ranque.length === 1 || topo.pontos - ranque[1].pontos >= 0.1)) return { tipo: 'abrir', id: topo.a.id, motivo: 'nome' };
  }
  return null;
}

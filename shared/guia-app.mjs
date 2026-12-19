// Guia do aplicativo (v0.96.0): o chat sabe o que o console tem e o que dá para pedir por ele, no aparelho, sem IA, sem rede e sem cota.
//
// Antes: "o que você faz no aplicativo?", "quais abas tem?" ou "como uso a aba despesas?" só tinham resposta com a IA ligada;
// sem ela caíam em "sem_resposta". Agora o programa responde com um guia escrito aqui, que usa só o que está registrado no console
// (as ações de aba que o app passou) e os comandos de chat que existem de verdade (anotações, lembretes, despesas, dias úteis, busca,
// música, tema, sites, mapas). Quando mudar um comando de chat, revise PAINEIS (os exemplos têm teste em tests/guia-app.test.mjs).
//
//   lerPedidoDoGuia(texto)                -> { tipo:'geral'|'abas'|'comandos'|'painel', painel? } | null
//   respostaDoGuia(texto, acoes)          -> { texto, sugestoes, abrir:[ids], painel? } | null     (acoes = o que o app registrou)
//   guiaPaineis()                         -> lista dos painéis do guia (para teste e para o Worker)
//   guiaContextoDaIA()                    -> bloco curto de texto com as abas e os comandos, para o prompt da IA
//
// Pergunta de CONCEITO ("o que é um boxplot?", "como funciona o mapa de Roraima?") não entra aqui: segue para a base e para a IA.
// Roda no navegador e no Worker; nomes com prefixo "guia" para não colidir no arquivo único do navegador.

import { normalizar } from './busca.mjs';

// id: a ação do console que abre a aba;  nomes: como a pessoa chama a aba (palavras inteiras, sem acento);
// resumo: o que a aba faz;  pedidos: frases de chat que funcionam de verdade (exemplos testados nos módulos);  dicas: o que mais saber.
const GUIA_PAINEIS = [
  {
    id: 'painel-despesas', nome: 'Despesas', nomes: ['despesas', 'despesa', 'contas do mes', 'contas fixas', 'contas mensais', 'minhas despesas'],
    resumo: 'contas e gastos do mês (energia, água, aluguel, telefone, academia e a parcela do apartamento), com vencimentos, o que já foi pago e o que falta.',
    pedidos: ['quanto falta pagar este mês?', 'o que vence esta semana?', 'qual a próxima conta?', 'paguei a água 92,40', 'paguei a luz 310 ontem', 'quanto gastei de água'],
    dicas: ['"Paguei" marca a conta como paga e dá para desfazer ("desfazer o pagamento da água").']
  },
  {
    id: 'painel-agenda', nome: 'Agenda', nomes: ['agenda', 'minha agenda', 'compromissos', 'meus compromissos', 'calendario'],
    resumo: 'calendário com compromissos, prazos, feriados e dias úteis.',
    pedidos: ['abrir agenda', 'tarefas de amanhã', 'anotar preparar a reunião na agenda', 'concluí preparar a reunião', '30 dias úteis a partir de 02/12/2026'],
    dicas: ['"Busca em tudo: <assunto>" procura nas anotações, na agenda, nos lembretes e nas contas.']
  },
  {
    id: 'painel-hoje', nome: 'Hoje', nomes: ['painel hoje', 'meu dia', 'resumo do dia'],
    resumo: 'resumo do dia: compromissos, prazos e clima de hoje, numa tela só.',
    pedidos: ['painel hoje', 'resumo do dia'],
    dicas: []
  },
  {
    id: 'painel-notas', nome: 'Anotações e compras', nomes: ['anotacoes', 'anotacao', 'notas', 'bloco de notas', 'lista de compras', 'compras', 'tarefas'],
    resumo: 'anotações rápidas, tarefas e lista de compras (sincronizadas pelo login do Firebase).',
    pedidos: ['adicionar leite à lista de compras', 'o que falta na lista?', 'comprei o leite', 'tenho que fazer o relatório amanhã', 'tarefas de amanhã', 'concluí preparar a reunião'],
    dicas: ['Precisa estar logado no Firebase para as anotações.']
  },
  {
    id: 'painel-lembretes', nome: 'Lembretes', nomes: ['lembretes', 'lembrete'],
    resumo: 'avisos com dia e hora, que tocam no console.',
    pedidos: ['me lembra de ligar para o CRAS amanhã às 9h', 'meus lembretes', 'cancelar lembrete ligar para o CRAS', 'silenciar lembretes'],
    dicas: [], semAba: true
  },
  {
    id: 'painel-apartamento', nome: 'Apartamento', nomes: ['apartamento', 'meu apartamento', 'apto', 'parcelas', 'parcelas do apartamento', 'financiamento'],
    resumo: 'parcelas, vencimentos e contrato do apartamento: quanto já foi pago e quanto falta.',
    pedidos: ['abrir apartamento', 'quanto falta pagar este mês?'],
    dicas: ['A parcela do apartamento também aparece na aba Despesas.']
  },
  {
    id: 'painel-musica', nome: 'Música', nomes: ['musica', 'musicas', 'player de musica', 'reprodutor de musica', 'reprodutor', 'player'],
    resumo: 'toca os MP3 do aparelho, com playlists e fila.',
    pedidos: ['tocar música', 'pausar a música', 'próxima música', 'música anterior', 'tocar em ordem aleatória'],
    dicas: []
  },
  {
    id: 'painel-videos', nome: 'Vídeos', nomes: ['videos', 'video', 'player de video', 'filmes'],
    resumo: 'assiste vídeos do aparelho, com legenda.',
    pedidos: ['abrir vídeos'],
    dicas: []
  },
  {
    id: 'painel-clima', nome: 'Previsão do tempo', nomes: ['clima', 'previsao do tempo', 'previsao'],
    resumo: 'previsão do tempo de Boa Vista.',
    pedidos: ['vai chover hoje?', 'previsão do tempo'],
    dicas: []
  },
  {
    id: 'painel-mapa', nome: 'Mapa e rotas', nomes: ['mapa', 'mapas', 'mapa e rotas', 'rotas', 'rota'],
    resumo: 'mapa de Boa Vista, rotas de visita ordenadas e medidas no aparelho, GPS e mapa offline; o mapa 3D de Boa Vista e o de Roraima abrem em outra aba.',
    pedidos: ['mapa 3d boa vista', 'mapa 3d de Roraima', 'traçar rota saindo do CRAS X: A, B e C, voltando ao CRAS X'],
    dicas: ['Endereço de residência de família eu recuso: a rota vale para unidades e lugares públicos.']
  },
  {
    id: 'painel-relatorios', nome: 'Relatórios locais', nomes: ['relatorios', 'relatorio', 'relatorios locais'],
    resumo: 'relatórios e planilhas feitos no aparelho: comparar meses, dividir por técnico, PDF individual, abrigos, rota de visita e planilhas do MDS.',
    pedidos: ['abrir relatórios', 'comparar meses', 'dividir por técnico', 'planilhas do MDS'],
    dicas: ['Cada etapa abre direto pelo nome ("relatório de abrigos").', 'Eu explico cada etapa no aparelho, sem IA: "como divido a planilha por técnico?", "qual o limite de PDFs nos abrigos?", "quais etapas tem em relatórios locais?". Os arquivos você escolhe na própria janela; eles não vêm para a conversa.']
  },
  {
    id: 'painel-graficos', nome: 'Gráficos', nomes: ['graficos', 'grafico', 'central de graficos', 'painel de graficos'],
    resumo: 'gráficos e análises estilo SPSS a partir de uma tabela (CSV, TSV ou XLSX); a tabela não sai do aparelho.',
    pedidos: ['abrir gráficos', 'quais gráficos dá para fazer?'],
    dicas: ['Com a tabela anexada no chat, "gráficos" mostra o menu de opções para ela.']
  },
  {
    id: 'painel-central-pdf', nome: 'Central de PDF', nomes: ['central de pdf', 'ferramentas de pdf'],
    resumo: 'juntar, dividir, girar, numerar, comprimir, converter, preencher formulário e fazer OCR de PDF, tudo no aparelho.',
    pedidos: ['abrir central de pdf', 'juntar pdfs'],
    dicas: ['Arraste o arquivo para o chat e peça a operação.']
  },
  {
    id: 'painel-conferencia', nome: 'Conferir normas', nomes: ['conferir normas', 'conferencia de normas', 'conferencia'],
    resumo: 'fila para conferir as normas da base com o documento original.',
    pedidos: ['conferir normas'],
    dicas: []
  },
  {
    id: 'painel-cota', nome: 'Cota da IA', nomes: ['cota', 'cota da ia', 'minha cota'],
    resumo: 'quanto da cota gratuita diária da IA já foi usado e quando renova.',
    pedidos: ['cota da IA'],
    dicas: []
  },
  {
    id: 'painel-aparencia', nome: 'Aparência', nomes: ['aparencia', 'tamanho do texto'],
    resumo: 'tema (automático, escuro ou claro), tamanho do texto e modo foco.',
    pedidos: ['tema escuro', 'tema claro', 'tema automático', 'modo foco'],
    dicas: ['A escolha fica só neste aparelho.']
  },
  {
    id: 'painel-sistemas', nome: 'Meus sistemas', nomes: ['meus sistemas', 'sites do trabalho'],
    resumo: 'botões para os sites do trabalho (BV Cidadão, SIBEC, SIGPBF, CadÚnico, Drive e outros). Só abro a página de acesso; quem entra na conta é você.',
    pedidos: ['abrir meus sistemas', 'chama o sibec', 'acessar o cadunico e o drive'],
    dicas: ['Qualquer site comum abre pelo nome ("youtube", "abrir globo.com").']
  }
];

const GUIA_COMANDOS_GERAIS = [
  'abrir qualquer aba pelo nome ("despesas", "abrir agenda", "onde fica a música?")',
  'anotar, listar e concluir tarefas e itens de compras ("adicionar leite à lista de compras", "tarefas de amanhã")',
  'criar e cancelar lembretes ("me lembra de ligar para o CRAS amanhã às 9h")',
  'lançar e consultar despesas ("paguei a água 92,40", "quanto falta pagar este mês?")',
  'prazos em dias úteis ("30 dias úteis a partir de 02/12/2026")',
  'procurar nas suas anotações e agenda ("busca em tudo: reunião")',
  'controlar a música ("próxima música", "pausar a música")',
  'trocar o tema ("tema escuro", "tema claro")',
  'abrir os sites do trabalho ("abrir meus sistemas", "chama o sibec")',
  'traçar rota de visita, abrir o mapa 3D de Boa Vista ("mapa 3d boa vista") e o Sistema Solar',
  'abrir a Central de PDF e os Gráficos, e fazer cálculo, lógica e matemática no aparelho'
];

const GUIA_NAO_FAZ = 'Não vejo os dados dentro de outros apps (famílias, planilhas, registros), não entro em contas de sistemas nem digito senha, e não decido caso individual.';

// ------------------------------------------------------------------ leitura do pedido

const GUIA_RE_ABA = /\b(?:aba|abas|tela|telas|painel|paineis|ferramenta|ferramentas|secao|botao|central|funcao|recurso)\b/;
const GUIA_RE_APP = /\b(?:app|aplicativo|console|chat|sistema|programa)\b/;
// Pergunta de "como se usa / o que faz" uma coisa.
const GUIA_RE_USO = /^(?:(?:me )?(?:explica|explique|ensina|ensine|fala|fale|diz|diga|conta|conte|mostra|mostre)(?: (?:me|pra mim|para mim))?(?: (?:sobre|de|do|da|como))?|como (?:eu )?(?:uso|usar|usa|se usa|funciona|funcionam|mexo|mexer|utilizo|utilizar|aproveito|faco pra usar)|o que (?:eu )?(?:da|dá|posso|consigo|tem pra|tem para|ha pra|ha para)(?: pra| para)? (?:fazer|ver|pedir|usar)|pra que serve|para que serve|o que (?:e|eh|faz|tem) (?:a|o|na|no)|qual a (?:funcao|utilidade) d[aoe]|quais (?:sao )?(?:as )?(?:funcoes|funcionalidades|recursos) d[aoe]|ajuda (?:com|sobre|na|no|da|do)|duvida (?:sobre|na|no|da|do))\b/;

function guiaLimpar(texto) {
  return normalizar(texto)
    .replace(/^(?:(?:por favor|paulus|entao|agora|ola|oi|ei|opa|bom dia|boa tarde|boa noite|pode|poderia|voce pode|vc pode)\s+)+/, '')
    .replace(/\b(?:por favor|pfv|pf)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Palavra inteira (ou frase inteira) dentro do texto já normalizado.
function guiaTem(s, frase) { return (' ' + s + ' ').indexOf(' ' + frase + ' ') >= 0; }

function guiaAcharPainel(s) {
  let melhor = null;
  for (const p of GUIA_PAINEIS) {
    for (const nome of p.nomes) {
      if (!guiaTem(s, nome)) continue;
      const peso = nome.split(' ').length * 10 + nome.length;
      if (!melhor || peso > melhor.peso) melhor = { painel: p, peso: peso, nome: nome };
    }
  }
  return melhor ? melhor.painel : null;
}

// A frase termina no nome da aba? "como uso a aba mapa" sim; "como usar o mapa e rotas do anona com paradas" e "como usar o mapa no trabalho do CRAS" não
// (são sobre outro assunto e vão para a base e para a IA).
function guiaTerminaNoNome(s, painel) {
  return painel.nomes.some(function (nome) {
    const i = (' ' + s + ' ').lastIndexOf(' ' + nome + ' ');
    if (i < 0) return false;
    const sobra = (' ' + s + ' ').slice(i + nome.length + 2).trim();
    return /^(?:(?:aba|tela|painel|app|aplicativo|console|chat|aqui|do|no|da|na|todo|mesmo)\s*)*$/.test(sobra);
  });
}

export function lerPedidoDoGuia(texto, opcoes) {
  const s = guiaLimpar(texto);
  if (!s || s.length > 140) return null;
  const palavras = s.split(' ').filter(Boolean);
  if (palavras.length > 18) return null;
  // pedido de conteúdo ("escreva um texto sobre o app") nunca é do guia
  if (/\b(?:escrev\w+|redij\w+|elabor\w+|corrij\w+|revis\w+|resum\w+)\b/.test(s)) return null;

  // comandos de chat: "o que posso pedir?", "quais comandos?", "ajuda"
  if (/^(?:ajuda|help|comandos?|menu|\/ajuda|\/help|\/comandos)$/.test(s)) return { tipo: 'comandos' };
  if (/\b(?:comandos?|atalhos? (?:do|de) chat)\b/.test(s) && /^(?:quais|que|qual|lista|liste|me (?:mostra|mostre|fala|diz|passa)|mostre|mostra|ver|veja|tem|existem|ha)\b/.test(s)) return { tipo: 'comandos' };
  if (/^(?:o que|oq|que coisas|quais coisas|que tipo de coisa|que tipo de pedido)(?: eu)? (?:posso|consigo|da pra|da para|devo|dá pra)(?: eu)? (?:pedir|falar|dizer|mandar|digitar|escrever|fazer|usar)(?: (?:aqui|pelo chat|no chat|pra voce|para voce|a voce|para o paulus|ao paulus|com voce|por aqui))*$/.test(s)) return { tipo: 'comandos' };
  if (/^(?:como|de que jeito|de que forma)(?: eu)? (?:uso|usar|falo|dou|mando|peco|chamo|comando)(?: (?:voce|o paulus|o app|o aplicativo))? (?:pelo|no|por|na) (?:chat|texto|voz|conversa)$/.test(s)) return { tipo: 'comandos' };

  // visão geral: "o que você faz no aplicativo?", "o que o app tem?", "para que você serve?"
  // "o que você faz?" sem falar do app: com a IA ligada, quem responde é a ficha de autoconhecimento; o guia só assume sem IA (opcoes.semIA).
  const mGeral = /^(?:o que|oq|que)\s+(?:voce|vc|o paulus|paulus)\s+(?:faz|sabe fazer|consegue fazer|pode fazer|tem|oferece|ajuda a fazer)(?:\s+(?:no|nesse|neste|dentro d[oe]|por aqui|aqui|nos?)\s+(?:app|aplicativo|console|chat|sistema|programa|apps|aplicativos))?$/.exec(s);
  if (mGeral && (GUIA_RE_APP.test(s) || (opcoes && opcoes.semIA))) return { tipo: 'geral' };
  if (/^(?:o que|oq|que)\s+(?:e|eh|faz|oferece|da pra fazer|da para fazer|posso fazer|consigo fazer)\s+(?:n?o|nesse|neste|dentro d[oe]|a)?\s*(?:app|aplicativo|console|sistema|programa)(?:\s+(?:aqui|todo|inteiro))?$/.test(s)) return { tipo: 'geral' };
  if (/^(?:o que|oq)\s+(?:o|esse|este|aquele)\s+(?:app|aplicativo|console|sistema|programa)\s+(?:faz|tem|oferece|sabe fazer)$/.test(s)) return { tipo: 'geral' };
  if (/^(?:pra|para) que (?:voce|vc|o paulus|paulus|o app|o aplicativo|o console) serve$/.test(s)) return { tipo: 'geral' };
  if (/^(?:me )?(?:apresent\w+|explic\w+|ensin\w+|mostr\w+|fal\w+)(?: (?:me|pra mim|para mim))? (?:o |sobre o |do )?(?:app|aplicativo|console|paulus|voce|como (?:usar|funciona) (?:o )?(?:app|aplicativo|console))$/.test(s)) return { tipo: 'geral' };
  if (/^(?:como|de que jeito) (?:eu )?(?:uso|usar|funciona|se usa|mexo|mexer|utilizo)(?: (?:o|esse|este|aquele))? (?:app|aplicativo|console|paulus|sistema|programa)(?: (?:aqui|todo))?$/.test(s)) return { tipo: 'geral' };

  // lista de abas
  if (/^(?:quais|que|qual|quantas|me (?:mostra|mostre|fala|diz|passa|lista)|mostre|mostra|ver|veja|lista|liste|listar)(?: (?:sao|e))?(?: (?:as|os|todas as|todos os))? ?(?:abas|telas|paineis|ferramentas|funcoes|funcionalidades|recursos|secoes)(?: (?:tem|existem|ha|possui|voce tem|disponiveis))?(?: (?:do|de|no|nesse|neste|dentro d[oe]|o) (?:app|aplicativo|console|paulus|sistema|programa|chat))?(?: (?:tem|possui|existem|ha))?(?: (?:aqui|todas|todo))?$/.test(s)) return { tipo: 'abas' };
  if (/^(?:o que|oq)\s+(?:tem|ha|existe)\s+(?:n?o|nesse|neste)\s+(?:app|aplicativo|console)$/.test(s)) return { tipo: 'abas' };
  if (/^(?:lista|liste|listar) (?:de )?(?:ferramentas|abas|telas|paineis|funcoes|recursos)(?: do (?:app|aplicativo|console))?$/.test(s)) return { tipo: 'abas' };

  // guia de uma aba: precisa de pergunta de uso + nome da aba. Conceito solto ("como funciona o mapa de Roraima") NÃO entra,
  // a menos que a pessoa diga "aba/tela/painel/central/ferramenta" ou use "como uso".
  const painel = guiaAcharPainel(s);
  if (painel && GUIA_RE_USO.test(s) && guiaTerminaNoNome(s, painel)) {
    const dizAba = GUIA_RE_ABA.test(s) || GUIA_RE_APP.test(s);
    const comoUso = /^como (?:eu )?(?:uso|usar|usa|se usa|mexo|mexer|utilizo|utilizar)\b/.test(s);
    const oQueDaPraFazer = /^o que (?:eu )?(?:da|posso|consigo|tem pra|tem para)(?: pra| para)? (?:fazer|ver|pedir|usar)\b/.test(s);
    const paraQueServe = /^(?:pra|para) que serve\b/.test(s);
    if (dizAba || comoUso || oQueDaPraFazer || paraQueServe) return { tipo: 'painel', painel: painel.id };
  }
  // "ajuda com despesas", "dúvida sobre lembretes"
  if (painel && /^(?:ajuda|duvida|socorro)\b/.test(s) && guiaTerminaNoNome(s, painel)) return { tipo: 'painel', painel: painel.id };
  return null;
}

// ------------------------------------------------------------------ respostas

function guiaPainelPorId(id) { return GUIA_PAINEIS.filter(function (p) { return p.id === id; })[0] || null; }

function guiaTextoGeral(acoes) {
  const abas = guiaAbasDisponiveis(acoes);
  const linhas = [
    'Sou o Paulus, o copiloto do seu console. Aqui no chat eu faço duas coisas: **respondo** (SUAS, normas, Boa Vista, cálculo, lógica, matemática) e **executo pedidos nas telas**, no aparelho, sem gastar a cota da IA.',
    '',
    '**O que dá para pedir por aqui:**'
  ];
  GUIA_COMANDOS_GERAIS.forEach(function (c) { linhas.push('- ' + c); });
  linhas.push('');
  linhas.push('**Abas do app (' + abas.length + '):** ' + abas.map(function (p) { return p.nome; }).join(', ') + '.');
  linhas.push('');
  linhas.push('Pergunte "como uso a aba despesas?" para o passo a passo de uma aba, ou "o que posso pedir pelo chat?" para a lista de comandos. ' + GUIA_NAO_FAZ);
  return linhas.join('\n');
}

function guiaTextoAbas(acoes) {
  const abas = guiaAbasDisponiveis(acoes);
  const linhas = ['**Abas e ferramentas do console** (diga o nome para abrir):', ''];
  abas.forEach(function (p) { linhas.push('- **' + p.nome + '**: ' + p.resumo); });
  linhas.push('');
  linhas.push('Para o passo a passo de uma aba: "como uso a aba <nome>?".');
  return linhas.join('\n');
}

function guiaTextoComandos() {
  const linhas = ['**O que dá para pedir pelo chat** (feito no aparelho, sem IA):', ''];
  GUIA_COMANDOS_GERAIS.forEach(function (c) { linhas.push('- ' + c); });
  linhas.push('');
  linhas.push('Cada pedido responde na própria conversa dizendo o que foi feito.');
  linhas.push('Fora disso, pergunte do jeito que falaria com um colega: eu busco na base de normas e uso a IA quando ela está ligada.');
  return linhas.join('\n');
}

function guiaTextoPainel(p, acoes) {
  const linhas = ['**' + p.nome + '**: ' + p.resumo, ''];
  if (p.pedidos.length) {
    linhas.push('Pelo chat, você pode dizer:');
    p.pedidos.forEach(function (x) { linhas.push('- "' + x + '"'); });
  }
  (p.dicas || []).forEach(function (d) { linhas.push(''); linhas.push(d); });
  const abre = !p.semAba && guiaAbrivel(p.id, acoes);
  if (abre) { linhas.push(''); linhas.push('Para abrir a aba, toque no botão abaixo ou diga "abrir ' + p.nomes[0] + '".'); }
  return linhas.join('\n');
}

// A ação existe no app? (Se o app não registrou, o guia não promete abrir.)
function guiaAbrivel(id, acoes) { return (acoes || []).some(function (a) { return a && a.id === id; }); }

// Se o app passou a lista de ações, só mostra a aba que existe de verdade; sem lista (Worker, teste), mostra todas.
function guiaAbasDisponiveis(acoes) {
  const ativas = (acoes || []).filter(function (a) { return a && a.id; });
  if (!ativas.length) return GUIA_PAINEIS.filter(function (p) { return !p.semAba; });
  return GUIA_PAINEIS.filter(function (p) { return !p.semAba && ativas.some(function (a) { return a.id === p.id; }); });
}

export function guiaPaineis() { return GUIA_PAINEIS.map(function (p) { return Object.assign({}, p); }); }

export function respostaDoGuia(texto, acoes, opcoes) {
  const pedido = lerPedidoDoGuia(texto, opcoes);
  if (!pedido) return null;
  if (pedido.tipo === 'geral') return { texto: guiaTextoGeral(acoes), sugestoes: ['quais abas o app tem?', 'o que posso pedir pelo chat?', 'como uso a aba despesas?'], abrir: [] };
  if (pedido.tipo === 'abas') return { texto: guiaTextoAbas(acoes), sugestoes: ['o que posso pedir pelo chat?', 'como uso a aba agenda?'], abrir: [] };
  if (pedido.tipo === 'comandos') return { texto: guiaTextoComandos(), sugestoes: ['quais abas o app tem?', 'como uso a aba lembretes?'], abrir: [] };
  const p = guiaPainelPorId(pedido.painel);
  if (!p) return null;
  return { texto: guiaTextoPainel(p, acoes), sugestoes: ['quais abas o app tem?', 'o que posso pedir pelo chat?'], abrir: !p.semAba && guiaAbrivel(p.id, acoes) ? [p.id] : [], painel: p.id };
}

// Bloco curto para o prompt da IA (Worker): as abas e os comandos de chat reais, para ela explicar sem inventar.
export function guiaContextoDaIA() {
  const linhas = ['ABAS DO CONSOLE (o que cada uma faz; a pessoa abre dizendo o nome):'];
  GUIA_PAINEIS.filter(function (p) { return !p.semAba; }).forEach(function (p) { linhas.push('- ' + p.nome + ': ' + p.resumo); });
  linhas.push('O QUE O CHAT EXECUTA NO APARELHO, SEM IA (só estes; o resto você explica e indica a aba): ' + GUIA_COMANDOS_GERAIS.join('; ') + '.');
  linhas.push('Se perguntarem como usar uma aba ou o que dá para pedir, explique com estes dados e mencione que "o que posso pedir pelo chat?" e "como uso a aba <nome>?" têm resposta pronta no aparelho. Não prometa comando que não está aqui.');
  return linhas.join('\n');
}

// Guia de "Relatórios locais" (v0.101.0): o chat sabe o que cada etapa da janela faz, como usar, quais os limites, que arquivo sai e o que ela guarda,
// no aparelho, sem IA, sem rede e sem cota.
//
// Antes: "como divido a planilha por técnico?", "qual o limite de PDFs nos abrigos?" ou "a rota de visita guarda endereço?" só tinham resposta com a IA ligada
// (e a IA não vê o código). Agora o programa responde com este texto, escrito a partir do código das etapas (os números e os nomes de arquivo têm teste
// contra shared/relatorios-bf.mjs, relatorios-abrigos.mjs, rota-folhas.mjs e planilhas-mds.mjs em tests/relatorios-guia.test.mjs).
//
// O chat ENSINA e ABRE a etapa (botão); quem escolhe os arquivos é a pessoa, na própria janela de Relatórios locais: planilha de família nunca vai para a conversa.
//
//   lerPedidoRelatorios(texto)           -> { etapa, aspecto } | { tema } | null
//   respostaRelatorios(texto, acoes)     -> { texto, sugestoes, abrir:[ids], etapa? } | null
//   relatoriosEtapas()                   -> lista das etapas (para teste)
//
// Só responde PERGUNTA ou pedido de ajuda ("como...", "qual...", "quero gerar..."); "abrir relatório de abrigos" é do atalho de abrir aba.
// Pergunta de conteúdo ("como escrevo um relatório individual do atendimento?") não entra: segue para a base e para a IA.
// Roda no navegador e no Worker; nomes com prefixo "relg" para não colidir no arquivo único do navegador.

import { normalizar } from './busca.mjs';

const RELG_ARQ = 'Os arquivos ficam no navegador: não vão para a conversa, para a internet nem para a IA, e não gastam a cota.';

// n: número da etapa na documentação;  abrir: ação do console que abre a aba;  fortes: frases que identificam a etapa sozinhas;
// fracos + ctx: frases comuns demais sozinhas ("abrigos", "rota de visita"), que só valem se o texto também trouxer uma palavra do contexto.
const RELG_ETAPAS = [
  {
    n: '1', abrir: 'rel-comparar', nome: 'Famílias Recorrentes (comparar meses)',
    fortes: ['familias recorrentes', 'familia recorrente', 'comparar meses', 'comparar os meses', 'comparar mes anterior', 'comparar as planilhas', 'comparar planilhas', 'mes anterior e atual', 'mes anterior e o atual'],
    fracos: ['recorrentes'], ctx: /\b(?:planilha|planilhas|familias|mes|meses|relatorios? locais|excel)\b/,
    resumo: 'compara a planilha do mês anterior com a do mês atual e gera o Excel das famílias que aparecem nos dois meses.',
    passos: [
      'Abra **Relatórios locais** e fique na etapa **Comparar meses**.',
      'Escolha **primeiro** a planilha do mês anterior e **depois** a do mês atual (.xlsx, .xls ou .csv).',
      'Confira os meses e as quantidades que o programa mostra.',
      'Toque em **Gerar Excel**.'
    ],
    entrada: 'a tabela precisa ter a coluna **Efeito** e um identificador do responsável (NIS ou CPF).',
    saida: '`Famílias Recorrentes - [mês anterior] e [mês atual].xlsx`',
    limite: 'até **5 MB** por arquivo.',
    privacidade: RELG_ARQ + ' Os arquivos originais não são alterados.',
    problemas: [
      'Se aparecer que não achou famílias, a planilha não tem a coluna **Efeito** com o NIS ou CPF do responsável: confira se enviou a planilha de condicionalidades.',
      'Se os meses saírem trocados, refaça escolhendo primeiro a do mês anterior.',
      'Arquivo acima de 5 MB é recusado.'
    ]
  },
  {
    n: '2', abrir: 'rel-dividir', nome: 'Divisão por técnico (Território Volante)',
    fortes: ['dividir por tecnico', 'divisao por tecnico', 'divisao do territorio volante', 'dividir o territorio volante', 'dividir familias', 'dividir as familias', 'dividir a planilha', 'dividir planilha'],
    fracos: ['territorio volante'], ctx: /\b(?:planilha|dividir|divisao|dividido|tecnicos?|excel|pdf|relatorios?|familias|condicionalidades)\b/,
    resumo: 'divide a planilha de condicionalidades do Território Volante entre os três técnicos fixos e gera um Excel com o resumo e uma aba para cada um.',
    passos: [
      'Em **Relatórios locais**, abra a etapa **Dividir por técnico** e carregue a planilha do Território Volante (.xlsx, .xls ou .csv).',
      'Se houver várias abas, vale a que tem "Volante" no nome; sem ela, a primeira tabela compatível. O cabeçalho pode estar até a 25ª linha.',
      'Confira o nome do arquivo, o mês (lido de **Mês da Repercussão** ou da linha **Período da Repercussão**) e as quantidades.',
      'Toque em **Dividir e gerar Excel**.'
    ],
    entrada: 'o cabeçalho precisa ter um campo de nome e ao menos **Efeito**, **Bairro** ou **NIS**, com registros abaixo.',
    regra: 'As famílias são ordenadas de A a Z pelo nome do responsável e repartidas em três blocos o mais iguais possível; as sobras vão para os primeiros técnicos. A divisão é **por família**: os integrantes ficam juntos. Só serve para o Território Volante, não divide por uma coluna de técnico qualquer.',
    saida: 'Excel com a aba de resumo (famílias, faixa alfabética e mês) e uma aba por técnico: `Território Volante - Divisão por técnico - [mês].xlsx`',
    limite: 'até **5 MB** por arquivo.',
    privacidade: RELG_ARQ + ' O original não é alterado. Quando a divisão fica pronta, o Paulus já deixa os PDFs da etapa 3 preparados **em memória**; fechar a janela ou tocar em **Limpar arquivos** descarta tudo.',
    problemas: [
      'Se não achou a tabela, confira se há linha de cabeçalho com nome e Efeito, Bairro ou NIS entre as 25 primeiras linhas.',
      'Para trocar os técnicos ou o modo de dividir é preciso mudar o programa: a divisão é fixa.'
    ]
  },
  {
    n: '3', abrir: 'rel-pdf-individual', nome: 'Relatório individual em PDF',
    fortes: ['pdf individual', 'pdfs individuais', 'relatorio individual em pdf', 'relatorios individuais em pdf', 'relatorio individual por tecnico', 'relatorios individuais por tecnico'],
    // "relatório de repercussão individual" também é o nome do documento do MDS: sozinho é conceito (vai para a base); só vale com palavra de ferramenta
    fracos: ['relatorio individual', 'relatorios individuais', 'relatorio de repercussao individual', 'relatorio individual de repercussao', 'relatorio individual da repercussao'], ctx: /\b(?:planilha|pdf|pdfs|etapa|locais|zip|gerar|gero|tecnico|tecnicos|divisao|volante|mds|blocos)\b/,
    resumo: 'gera um PDF por técnico, com capa-resumo e tabela detalhada, a partir da divisão da etapa 2 (ou das abas de técnico da etapa 7).',
    passos: [
      'Carregue a planilha na etapa **Dividir por técnico**: ao terminar a divisão, os PDFs ficam preparados em memória (não precisa baixar o Excel e carregar de novo).',
      'A opção **Incluir uma caixa Visita por família** (vem marcada) coloca uma caixa por família no detalhamento, para marcar à mão; desmarque se não quiser.',
      'Toque em **Gerar PDF(s) individual(is)**.'
    ],
    entrada: 'só aparece enquanto a divisão atual estiver na janela.',
    regra: 'Cada técnico com registros recebe um PDF **A3 horizontal**: capa-resumo (famílias, registros e famílias por efeito) e tabela com NIS/CPF e nome do responsável, endereço, bairro, referência, integrante, Motivo 1, Motivo 2 e Efeito. Com mais de um técnico, os PDFs vêm juntos num **ZIP**; com um só, baixa o PDF.',
    saida: '`Relatorio de Repercussao Individual - [técnico] - [mês].pdf` (o ZIP leva a data de geração)',
    limite: 'sem limite de arquivos; vale o limite de 5 MB da planilha.',
    privacidade: RELG_ARQ + ' O PDF contém NIS, CPF e nomes: guarde e envie com o cuidado de dado de família. Ao fechar a janela ou tocar em **Limpar arquivos**, os dados temporários são descartados.',
    problemas: [
      'Sem a divisão da etapa 2 na janela, a opção de PDF não aparece: carregue a planilha de novo.',
      'Para planilhas organizadas fora desse fluxo, use a etapa 7 (relatórios individuais dos técnicos gerais).'
    ]
  },
  {
    n: '4', abrir: 'rel-pdf-individual', nome: 'Blocos de visita e ordem local (no PDF individual)',
    fortes: ['blocos de visita', 'bloco de visita', 'ordem local', 'sequencia local', 'sugerir sequencia local', 'ordenar por blocos', 'ordenar por blocos de visita'],
    fracos: ['blocos', 'sequencia de visita', 'ordem de visita'], ctx: /\b(?:pdf individual|relatorio individual|relatorios locais|etapa 4|13 de setembro|araceli|nova vida|marechal rondon|territorio volante)\b/,
    resumo: 'opção do PDF individual que agrupa as famílias por bloco de bairros e sugere a ordem das visitas dentro de cada bloco.',
    passos: [
      'Na etapa **PDF individual**, deixe marcada a opção **Ordenar por blocos de visita e sugerir sequência local** (vem marcada).',
      'Gere o PDF normalmente: cada bloco começa em página própria, com faixa e contagens, e o cabeçalho da tabela se repete se o bloco continuar na página seguinte.'
    ],
    regra: '**Bloco 1**: 13 de Setembro e Marechal Rondon. **Bloco 2**: Araceli e Nova Vida. Os demais bairros ficam em **Outros bairros**. Vale primeiro o campo **Bairro**; se estiver vazio, o texto de **Endereço** e **Referência**. Dentro do bloco, a ordem parte de Rua Santo Agostinho, 193 (Centenário) e segue bairro, rua e número, com serpentina de números ímpares e pares. Endereço sem leitura suficiente vai ao fim, e a capa diz quantos foram. As linhas de uma família ficam juntas. Atenção: **esses blocos não são os da etapa 6**, que tem outra ordem.',
    saida: 'o mesmo PDF individual, já dividido em blocos.',
    limite: 'sem limite próprio.',
    privacidade: 'É uma **sugestão feita pelo texto do endereço**, no aparelho: não consulta mapa, trânsito, distância nem tempo de viagem. Confira os endereços e ajuste conforme o que você conhece do território.',
    problemas: [
      'Desmarcando a opção, o PDF mantém a ordem original da planilha e não divide em blocos.',
      'Bairro escrito de forma diferente cai em **Outros bairros**: confira o campo Bairro da planilha.'
    ]
  },
  {
    n: '5', abrir: 'rel-abrigos', nome: 'Relatórios dos Abrigos (Operação Acolhida)',
    fortes: ['relatorio de abrigos', 'relatorios de abrigos', 'relatorio dos abrigos', 'relatorios dos abrigos', 'relatorio do abrigo', 'relatorios do abrigo', 'pdf do abrigo', 'pdf dos abrigos', 'pdfs dos abrigos', 'folhas dos abrigos', 'folhas do abrigo', 'operacao acolhida'],
    fracos: ['abrigo', 'abrigos', 'rondon 1', 'rondon 5', 'tuaronoko'], ctx: /\b(?:relatorios?|pdfs?|folhas?|etapa|alerta|bloqueio|suspens\w+|repercussao|cronograma|capa|juntar|unir|unificar|gerar|limite|recurso)\b/,
    resumo: 'junta as folhas resumo (PDF, uma por família) enviadas a cada abrigo — **Rondon 1, Rondon 5, PRA e Tuaronoko** — num único PDF por abrigo.',
    passos: [
      'Em **Relatórios locais**, abra a etapa **Abrigos** e escolha o **mês de repercussão** (vem do cronograma do ano mais recente cadastrado; a tabela **Cronograma de Repercussão**, na própria etapa, mostra Educação, Saúde e a data limite de recurso de cada mês).',
      'Em cada abrigo, adicione os PDFs nos três grupos: **Famílias em Alerta**, **Famílias em Bloqueio** e **Famílias Suspensas**. Use ↑ e ↓ para a ordem e × para remover.',
      'Toque em **Gerar PDF — [abrigo]**.'
    ],
    regra: 'O PDF sai em A4 paisagem, com capa (mês de repercussão, referência de frequência de Educação e Saúde, **data limite de recurso**, quantidade por efeito e condicionalidades do Programa), uma divisória por efeito (grupo vazio é pulado) e as folhas na ordem escolhida. Depois de gerar, as folhas daquele abrigo são limpas, a menos que **Manter as folhas** esteja marcado; os outros abrigos não mudam.',
    cronograma: 'Na própria etapa, a tabela **Cronograma de Repercussão** mostra, para cada mês, a referência de Educação, a de Saúde e a **data limite de recurso**; é essa data que vai para a capa do PDF. Eu não digo data de memória: leia a tabela. **Todo início de ano**, acrescente (sem apagar o ano anterior) a chave do ano novo em `CRONOGRAMAS_REPERCUSSAO_POR_ANO`, no arquivo `shared/relatorios-abrigos.mjs`, no formato de 2026 e com os dados do comunicado de Condicionalidades; o ano mais recente passa a valer sozinho no menu, na tabela e nas capas.',
    saida: '`Abrigo [abrigo] - Repercussao [mês] - [data].pdf`',
    limite: 'até **60 PDFs** e **80 MB** no total, somando todos os abrigos.',
    privacidade: RELG_ARQ + ' Esta etapa não lê endereço nem organiza por rota: isso é a etapa 6.',
    problemas: [
      'PDF protegido (criptografado) ou inválido é recusado com o nome do arquivo e o grupo: abra-o, escolha Imprimir e Salvar como PDF, e adicione de novo.',
      'Passou de 60 arquivos ou de 80 MB: o arquivo novo é recusado com o motivo.',
      'PDF escaneado vale como qualquer PDF válido: as páginas entram como estão, porque esta etapa não lê o conteúdo (não há OCR aqui).',
      '**Todo início de ano**: acrescente, sem apagar o ano anterior, a chave do ano novo em `CRONOGRAMAS_REPERCUSSAO_POR_ANO` (arquivo `shared/relatorios-abrigos.mjs`), no formato de 2026, com os dados do comunicado de Condicionalidades. O ano mais recente passa a valer sozinho no menu, na tabela e nas capas.'
    ]
  },
  {
    n: '6', abrir: 'rel-rota-visita', nome: 'Rota de visita: unificar folhas de família',
    fortes: ['folhas resumo', 'folha resumo', 'unificar folhas', 'unir folhas', 'juntar folhas', 'folhas de familia', 'folhas das familias', 'pdf unificado', 'visitas unificadas', 'rota de visita unificar', 'unificar a rota'],
    fracos: ['rota de visita', 'rota de visitas', 'rota das visitas'], ctx: /\b(?:folhas?|pdfs?|unific\w+|unir|juntar|etapa|relatorios locais|bloco|blocos|ocr|enderecos?|ordem)\b/,
    resumo: 'junta as folhas resumo (PDF, uma por família) das visitas do dia num único PDF, na ordem de visita, com capa e roteiro.',
    passos: [
      'Em **Relatórios locais**, abra a etapa **Rota de visita** e adicione os PDFs em cada bloco: **Bloco 1 · Bairro Professora Araceli Souto Maior** e **Bloco 2 · Bairro 13 de Setembro**.',
      'O Paulus lê o endereço de cada folha, um arquivo de cada vez. Se não achar, digite rua e número no campo da folha ou use **Tentar de novo**.',
      'Com ao menos dois endereços lidos no bloco, ele organiza a rota sozinho (partida: Rua Santo Agostinho, nº 193 — Centenário). Dá para usar **Sugerir ordem de visita deste bloco** ou **Organizar rota** (os dois blocos). Folha sem endereço fica no fim do bloco.',
      'Ajuste a ordem com ↑ e ↓ e toque em **Gerar PDF unificado da rota**.'
    ],
    regra: 'O PDF tem capa (partida e quantidade por bloco), página(s) de **roteiro** (a ordem com o endereço lido de cada folha, 19 por página), uma divisória por bloco e as folhas na ordem. Depois de gerar, as folhas são limpas, a menos que **Manter as folhas** esteja marcado.',
    saida: '`Visitas - Folhas de Familia Unificadas - [data].pdf`',
    limite: 'até **30 PDFs** e **50 MB** no total; PDF repetido (mesmo nome e tamanho) é recusado.',
    privacidade: 'Lê **só o quadro "II - Endereço da família"** (rua, número e bairro): componentes, nomes e CPF não entram na leitura. O que você ajusta à mão vira aprendizado de **vizinhança entre ruas**: só nomes de rua e bairro (nunca número, nome ou arquivo) ficam guardados neste aparelho; o botão **Apagar o que aprendi das ruas** remove tudo. ' + RELG_ARQ,
    problemas: [
      'Folha escaneada (sem texto): o endereço é lido por **OCR no aparelho** e a linha avisa "confira com atenção". O OCR precisa da pasta `vendor/tesseract` (idioma português, arquivos .gz); sem ela, a linha pede para digitar o endereço, e as folhas com texto continuam funcionando.',
      'A ordem é uma sugestão pelo texto, sem mapa nem trânsito: confira os endereços antes de sair.',
      '**Os blocos desta etapa não são os do PDF individual** (etapa 4): aqui o Bloco 1 é Araceli e o Bloco 2 é 13 de Setembro.'
    ]
  },
  {
    n: '7', abrir: 'rel-planilhas-mds', nome: 'Planilhas do MDS guardadas neste aparelho',
    fortes: ['planilhas do mds', 'planilha do mds', 'planilhas mds', 'planilha mds', 'planilha guardada', 'planilhas guardadas', 'repercussao do mds', 'planilha de repercussao'],
    fracos: ['repercussao'], ctx: /\b(?:planilhas?|tecnicos?|cras|bairros?|guardar|guardada|backup|etapa 7|bruta|relatorios locais)\b/,
    resumo: 'organiza a planilha bruta de Repercussão por técnico do CRAS, guarda uma cópia só neste navegador e permite filtrar por bairro, gerar PDFs individuais e fazer backup.',
    passos: [
      'Em **Relatórios locais**, abra a etapa **Planilhas do MDS** e envie a planilha bruta de Repercussão (.xlsx, .xls ou .csv).',
      'O Paulus organiza por técnico do CRAS e baixa o Excel (aba **Resumo do território** com fórmulas e uma aba por técnico). Bairro não reconhecido aparece no aviso.',
      'Em **Planilha guardada**, escolha uma da lista: **Baixar organizada** baixa de novo e **Apagar esta** remove. Os itens abaixo usam a escolhida: **Filtrar por bairro** (Ctrl/Command para vários) com **Baixar planilha filtrada**, **Relatórios individuais — técnicos gerais** com **Gerar PDF por técnico** (um PDF por aba, num ZIP) e o **Backup** (**Baixar backup (.json)** e **Restaurar backup**).'
    ],
    regra: 'Sem escolha de bairro, a planilha baixa como `_completa`; com escolha, como `_filtrada`. O Território Volante fica fora dos PDFs desta etapa (são as etapas 2 e 3). O mês dos PDFs vem do registro guardado. O backup é um `.json` no mesmo formato do Anona (os dois apps leem o arquivo um do outro); restaurar só acrescenta o que falta e valida cada campo.',
    saida: '`Repercussão [Mês] de [Ano] (CRAS Cristiana).xlsx`; filtrada: `[nome]_filtrada.xlsx`',
    limite: 'planilha de até **5 MB**; backup de até 60 MB.',
    privacidade: 'A cópia guardada contém **NIS, CPF e nomes** e fica **só neste navegador** (IndexedDB): nada vai à nuvem nem à IA. Fechar a janela **não** apaga; use **Apagar esta** ou **Apagar todas**. Limpar os dados do navegador também apaga: faça o backup antes.',
    problemas: [
      'Para apagar uma planilha guardada o programa pede confirmação, e não dá para desfazer: baixe uma cópia antes.',
      'Backup de arquivo estranho é validado campo a campo; o que não passar é descartado.'
    ]
  },
  {
    n: 'a', abrir: 'painel-agenda', nome: 'PDF das anotações da agenda',
    fortes: ['pdf da agenda', 'pdf do mes da agenda', 'pdf das anotacoes', 'pdf de tudo da agenda', 'pdf das anotacoes da agenda', 'agenda em pdf', 'anotacoes em pdf'],
    fracos: [], ctx: /^$/,
    resumo: 'gera, no aparelho, um PDF com as anotações da agenda do mês ou de tudo.',
    passos: [
      'Na aba **Agenda**, destranque a agenda (é obrigatório).',
      'Toque em **PDF do mês** ou **PDF de tudo**.'
    ],
    regra: 'O PDF leva cabeçalho, as anotações por dia (hora, tipo e caixa de conclusão), "Página X de Y" e o **aviso de LGPD**.',
    saida: 'um PDF das anotações',
    limite: 'sem limite próprio.',
    privacidade: 'Feito no aparelho, sem IA e sem rede. As anotações podem ter dado de pessoas atendidas: não compartilhe nem imprima sem necessidade.',
    problemas: ['Com a agenda trancada, o PDF não é gerado: destranque primeiro.']
  }
];

// Perguntas gerais sobre a janela inteira.
const RELG_LIMITES_GERAIS = [
  'Planilhas (etapas 1, 2, 3 e 7): até **5 MB** por arquivo (.xlsx, .xls ou .csv).',
  'Abrigos (etapa 5): até **60 PDFs** e **80 MB** no total.',
  'Rota de visita (etapa 6): até **30 PDFs** e **50 MB** no total; PDF repetido é recusado.',
  'Backup das planilhas do MDS (etapa 7): arquivo `.json` de até 60 MB.'
];

// ------------------------------------------------------------------ leitura do pedido

function relgLimpar(texto) {
  return normalizar(texto)
    .replace(/^(?:(?:por favor|paulus|entao|agora|ola|oi|ei|opa|bom dia|boa tarde|boa noite)\s+)+/, '')
    .replace(/\b(?:por favor|pfv|pf)\b/g, ' ')
    .replace(/\b(?:divido|divide|dividem|dividimos|dividindo|dividiu)\b/g, 'dividir')
    .replace(/\s+/g, ' ')
    .trim();
}

function relgTem(s, frase) { return (' ' + s + ' ').indexOf(' ' + frase + ' ') >= 0; }

// Pergunta ou pedido de ajuda (e não comando de abrir, nem pedido de texto).
const RELG_RE_PERGUNTA = /^(?:como|qual|quais|quanto|quantos|quantas|onde|quando|por que|porque|o que|oq|que|para que|pra que|posso|podem|pode|da pra|da para|tem como|ha como|existe|explica|explique|ensina|ensine|me (?:ajuda|explica|ensina|fala|diz|mostra|conta)|ajuda|duvida|quero|queria|preciso|vou|gostaria|bora|vamos|e se|se eu|nao (?:consigo|sei|acho|aparece|abre|gera)|esta (?:dando|travando)|deu erro)\b/;

function relgEhPedidoDeAjuda(s, bruto) {
  if (/\?\s*$/.test(String(bruto || '').trim())) return true;
  return RELG_RE_PERGUNTA.test(s);
}

function relgAcharEtapa(s) {
  // "etapa 6 dos relatórios", "relatórios locais etapa 3"
  const m = /\betapas? (\d)\b/.exec(s);
  if (m && (/\brelatorios?\b/.test(s) || /\b(?:le|gera|guarda|aceita|limite|arquivos?|pdfs?|planilhas?|excel|folhas|abrigos?|rota|tecnicos?|mds|ocr|sai|baixa)\b/.test(s)) && !/\b(?:paf|paif|plano|atendimento|grupo|estudo|pesquisa|metodo|processo|projeto|tcc)\b/.test(s)) {
    const n = m[1];
    const e = RELG_ETAPAS.filter(function (x) { return x.n === n; })[0];
    if (e) return e;
  }
  let melhor = null;
  for (const e of RELG_ETAPAS) {
    for (const f of e.fortes) {
      if (!relgTem(s, f)) continue;
      const peso = f.split(' ').length * 10 + f.length;
      if (!melhor || peso > melhor.peso) melhor = { e: e, peso: peso };
    }
  }
  if (melhor) return melhor.e;
  for (const e of RELG_ETAPAS) {
    if (!e.fracos.length || !e.ctx.test(s)) continue;
    for (const f of e.fracos) {
      if (!relgTem(s, f)) continue;
      const peso = f.split(' ').length * 10 + f.length - 5;
      if (!melhor || peso > melhor.peso) melhor = { e: e, peso: peso };
    }
  }
  return melhor ? melhor.e : null;
}

// O que a pessoa quer saber da etapa. Ordem: problema > limite > privacidade > saída > passo a passo.
function relgAspecto(s) {
  if (/\b(?:cronograma|data limite|prazo de recurso|recurso ate|ano novo|inicio de ano|virada do ano|proximo ano)\b/.test(s)) return 'cronograma';
  if (/\b(?:erro|erros|falha|travou|travando|problema|deu errado|recus\w+|criptograf\w+|protegid\w+|escanead\w+|ocr|nao (?:abre|funciona|acha|achou|encontr\w+|le|leu|gera|gerou|consigo|aceita|aparece|baixa)|sem endereco|nao deu|por que nao)\b/.test(s)) return 'problemas';
  if (/\b(?:limite|limites|maximo|maxima|quantos? (?:arquivos|pdfs|mb|megas)|tamanho maximo|ate quantos|quanto pesa|pesado|grande demais|passou do)\b/.test(s)) return 'limite';
  if (/\b(?:ia|cota|nuvem|internet|rede|enviad\w+|envia|guarda|guardad\w+|salva|salvo|privacidade|lgpd|seguro|segura|vaza|sai do aparelho|fica no aparelho|dados pessoais|apaga|apagar|limpa|limpar|offline|sem internet)\b/.test(s)) return 'privacidade';
  if (/\b(?:nome do arquivo|qual (?:e )?o (?:nome|arquivo)|arquivo (?:gerado|baixado)|o que (?:sai|ele gera|e gerado|gera)|o que (?:eu )?(?:recebo|baixo)|resultado|saida)\b/.test(s)) return 'saida';
  if (/\b(?:regra|regras|como (?:ordena|ordenou|divide|dividiu|organiza|organizou|escolhe|decide|funciona por dentro)|criterio|ordem|ordenacao|blocos?)\b/.test(s)) return 'regra';
  return 'passos';
}

function relgTema(s, bruto) {
  if (!/\brelatorios? locais?\b/.test(s)) {
    // perguntas gerais sem o nome da janela mas só sobre "as etapas dos relatórios"
    if (!/\b(?:etapas? dos? relatorios?|todas as etapas|etapas da janela)\b/.test(s)) return null;
  }
  if (/\b(?:qual|quais) (?:etapa|ferramenta|opcao|relatorio)\b|\bpor onde (?:eu )?comeco\b|\bqual (?:eu )?(?:uso|usar|devo usar|escolho)\b|\bquando (?:eu )?(?:uso|usar)\b/.test(s)) return 'qual';
  if (/\b(?:limite|limites|maximo|tamanho maximo)\b/.test(s)) return 'limites';
  if (/\b(?:ia|cota|nuvem|internet|rede|enviad\w+|envia|guarda|guardad\w+|privacidade|lgpd|seguro|segura|vaza|sai do aparelho|offline|dados pessoais)\b/.test(s)) return 'privacidade';
  if (/\b(?:etapas?|quais|lista|tem|existem|faz|fazem|serve|servem|funciona|funcionam|usar|uso|usa)\b/.test(s)) return 'visao';
  return null;
}

const RELG_DIFERENCAS = {
  '3-7': 'A **etapa 3** parte da divisão do Território Volante (etapa 2), feita na hora, e só vale enquanto ela estiver na janela. A **etapa 7** parte da planilha bruta de Repercussão guardada neste aparelho, cobre os técnicos gerais do CRAS e deixa o Território Volante de fora; o PDF sai no mesmo formato.',
  '4-6': 'Os blocos **não são os mesmos**. Na **etapa 4** (dentro do PDF individual): Bloco 1 = 13 de Setembro e Marechal Rondon; Bloco 2 = Araceli e Nova Vida; resto em Outros bairros. Na **etapa 6** (rota de visita): Bloco 1 = Araceli; Bloco 2 = 13 de Setembro. A etapa 4 ordena linhas de uma planilha; a 6 lê o endereço de folhas em PDF.',
  '5-6': 'As duas juntam folhas resumo (PDF, uma por família) num PDF só. A **etapa 5** organiza por **abrigo e por efeito** (Alerta, Bloqueio, Suspensão), com capa de cronograma, e **não lê endereço**. A **etapa 6** organiza pela **ordem de visita**, lê o endereço de cada folha (com OCR se for escaneada) e monta o roteiro.',
  '2-3': 'A **etapa 2** divide a planilha entre os três técnicos e gera o **Excel**. A **etapa 3** usa essa divisão, sem escolher a planilha de novo, e gera o **PDF** de cada técnico.',
  '1-2': 'A **etapa 1** compara **duas** planilhas (mês anterior e atual) e gera o Excel das famílias recorrentes. A **etapa 2** usa **uma** planilha do Território Volante e a reparte entre os técnicos.',
  '2-7': 'A **etapa 2** é só do Território Volante e reparte por ordem alfabética entre três técnicos fixos. A **etapa 7** organiza a planilha bruta por técnico do CRAS conforme o bairro, guarda uma cópia no aparelho e permite filtro e backup.',
  '1-7': 'A **etapa 1** compara dois meses e não guarda nada. A **etapa 7** organiza uma planilha por técnico e guarda a cópia neste navegador.',
  '3-4': 'A **etapa 4** não é uma janela separada: é a opção de blocos de visita e ordem local **dentro** do PDF individual da etapa 3.'
};

function relgDiferenca(s) {
  if (!/\b(?:diferenca|diferencas|diferem|diferente|diferentes|difere|versus|comparar a etapa|qual a melhor)\b/.test(s)) return null;
  if (!/\betapas?\b/.test(s)) return null;
  const nums = [];
  (s.match(/\b[1-7]\b/g) || []).forEach(function (n) { if (nums.indexOf(n) < 0) nums.push(n); });
  if (nums.length !== 2) return null;
  const k = nums.slice().sort().join('-');
  return RELG_DIFERENCAS[k] ? { a: nums[0], b: nums[1], chave: k } : null;
}

export function lerPedidoRelatorios(texto, contexto) {
  const bruto = String(texto == null ? '' : texto);
  const s = relgLimpar(bruto);
  if (!s || s.length > 200) return null;
  if (s.split(' ').length > 28) return null;
  // pedido de conteúdo ("escreva um relatório individual") nunca é do guia
  if (/\b(?:escrev\w+|redij\w+|elabor\w+|corrij\w+|revis\w+|resum(?:a|e|ir|am|em|ido)|traduz\w*)\b/.test(s)) return null;
  // comando de abrir tela é do atalho de abrir aba
  if (/^(?:abrir|abre|abra|ir para|va para|vai para|mostrar|mostre|mostra|acessar|acesse)\b/.test(s)) return null;
  if (!relgEhPedidoDeAjuda(s, bruto)) return null;

  const dif = relgDiferenca(s);
  if (dif) return { diferenca: dif.chave, a: dif.a, b: dif.b };
  const etapa = relgAcharEtapa(s);
  if (etapa) return { etapa: etapa.n, aspecto: relgAspecto(s) };
  const tema = relgTema(s, bruto);
  if (tema) return { tema: tema };
  // seguimento curto ("e o limite?", "e se der erro?") dentro do assunto da última etapa explicada
  if (contexto && contexto.etapa && s.split(' ').length <= 9 && /^(?:e|e se|mas|entao|isso|ele|ela)\b|^(?:qual|quais|quanto|quantos|onde|o que|ha|tem)\b/.test(s)) {
    const asp = relgAspecto(s);
    if (asp !== 'passos' && relgPorN(contexto.etapa)) return { etapa: contexto.etapa, aspecto: asp, seguimento: true };
  }
  return null;
}

// ------------------------------------------------------------------ respostas

function relgPorN(n) { return RELG_ETAPAS.filter(function (e) { return e.n === n; })[0] || null; }
function relgAbrivel(id, acoes) { return (acoes || []).some(function (a) { return a && a.id === id; }); }
function relgTitulo(e) { return e.n === 'a' ? '**' + e.nome + '**' : '**Etapa ' + e.n + ' — ' + e.nome + '**'; }

function relgTextoEtapa(e, aspecto) {
  const l = [];
  if (aspecto === 'problemas') {
    l.push(relgTitulo(e) + ' · se algo não funciona:', '');
    e.problemas.forEach(function (p) { l.push('- ' + p); });
    l.push('- Limite: ' + e.limite);
  } else if (aspecto === 'limite') {
    l.push(relgTitulo(e) + ' · limite:', '', e.limite.charAt(0).toUpperCase() + e.limite.slice(1));
    if (e.entrada) l.push('', 'Entrada: ' + e.entrada);
  } else if (aspecto === 'privacidade') {
    l.push(relgTitulo(e) + ' · privacidade:', '', e.privacidade);
  } else if (aspecto === 'saida') {
    l.push(relgTitulo(e) + ' · o que sai:', '', 'Arquivo: ' + e.saida + '.');
    if (e.regra) l.push('', e.regra);
  } else if (aspecto === 'cronograma' && e.cronograma) {
    l.push(relgTitulo(e) + ' · cronograma e datas:', '', e.cronograma);
  } else if (aspecto === 'regra' && e.regra) {
    l.push(relgTitulo(e) + ' · como funciona:', '', e.regra);
  } else {
    l.push(relgTitulo(e) + ': ' + e.resumo, '', '**Passo a passo**');
    e.passos.forEach(function (p, i) { l.push((i + 1) + '. ' + p); });
    if (e.entrada) l.push('', 'Entrada: ' + e.entrada);
    l.push('', '**Sai:** ' + e.saida + '.', '**Limite:** ' + e.limite);
    if (e.regra) l.push('', e.regra);
    l.push('', e.privacidade);
  }
  return l.join('\n');
}

function relgTextoVisao() {
  const l = ['**Relatórios locais** (botão no cabeçalho, ou em "Mais opções" no celular) prepara tabelas e relatórios **no seu aparelho**, sem IA, sem rede e sem gastar cota. Cada etapa é uma aba:', ''];
  RELG_ETAPAS.filter(function (e) { return e.n !== 'a'; }).forEach(function (e) { l.push('- **Etapa ' + e.n + '** — ' + e.nome + ': ' + e.resumo); });
  l.push('- **Agenda** — PDF das anotações: ' + relgPorN('a').resumo);
  l.push('', 'Pergunte, por exemplo, "como divido por técnico?", "qual o limite de PDFs nos abrigos?" ou "a rota de visita guarda endereço?". ' + RELG_ARQ);
  return l.join('\n');
}

function relgTextoQual() {
  return [
    '**Qual etapa usar** (pelo que você tem em mãos):',
    '',
    '- Duas planilhas de condicionalidades (mês anterior e atual) e quer as famílias que se repetem → **Etapa 1**, Comparar meses.',
    '- Planilha do Território Volante para repartir entre os três técnicos → **Etapa 2**, Dividir por técnico; os PDFs de cada técnico saem na **Etapa 3**, com blocos de visita na **Etapa 4**.',
    '- Planilha bruta de Repercussão do MDS para organizar por técnico do CRAS, filtrar por bairro, guardar e fazer backup → **Etapa 7**.',
    '- Folhas resumo (PDF) de famílias dos abrigos para juntar por abrigo → **Etapa 5**.',
    '- Folhas resumo (PDF) das visitas do dia para juntar na ordem de rota → **Etapa 6**.',
    '- Anotações da agenda em PDF → botão **PDF do mês** ou **PDF de tudo** na aba Agenda.',
    '',
    'Diga o nome da etapa e eu explico o passo a passo e abro a aba.'
  ].join('\n');
}

function relgTextoLimites() {
  return ['**Limites das etapas de Relatórios locais:**', ''].concat(RELG_LIMITES_GERAIS.map(function (x) { return '- ' + x; })).concat(['', 'Passou do limite, o arquivo novo é recusado com o motivo; os que já estavam na lista continuam.']).join('\n');
}

function relgTextoPrivacidade() {
  return [
    '**Privacidade em Relatórios locais:**',
    '',
    '- Ler planilhas, comparar, dividir, ordenar e gerar PDF/ZIP acontece **no navegador**; os arquivos não vão para a conversa, para a internet nem para a IA, e as etapas não gastam a cota da IA.',
    '- As bibliotecas (XLSX, jsPDF, JSZip) são servidas pelo próprio Paulus e podem ficar no cache offline: dá para usar sem internet depois da primeira carga.',
    '- Os arquivos originais não são alterados e não ficam no `localStorage`; fechar a janela ou tocar em **Limpar arquivos** descarta a memória de trabalho.',
    '- Exceções, ambas só neste aparelho: a **Etapa 7** guarda uma cópia da planilha (com NIS, CPF e nomes) no navegador até você apagar, e a **Etapa 6** guarda só nomes de rua e bairro que você ajustou (botão **Apagar o que aprendi das ruas**).',
    '- Os PDFs e Excel gerados têm dado de família: guarde e envie com esse cuidado. Eu, aqui no chat, não vejo o conteúdo dos seus arquivos.'
  ].join('\n');
}

const RELG_SUGESTOES_GERAIS = ['quais etapas tem em relatórios locais?', 'qual etapa devo usar nos relatórios locais?', 'quais os limites dos relatórios locais?'];

export function respostaRelatorios(texto, acoes, contexto) {
  const p = lerPedidoRelatorios(texto, contexto);
  if (!p) return null;
  if (p.diferenca) {
    const ea = relgPorN(p.a), eb = relgPorN(p.b);
    const abrir = [ea.abrir, eb.abrir].filter(function (id, i, l) { return l.indexOf(id) === i && relgAbrivel(id, acoes); });
    return { texto: ['**Etapa ' + p.a + ' x etapa ' + p.b + '**', '', '- **Etapa ' + ea.n + '** — ' + ea.nome + ': ' + ea.resumo, '- **Etapa ' + eb.n + '** — ' + eb.nome + ': ' + eb.resumo, '', RELG_DIFERENCAS[p.diferenca]].join('\n'), sugestoes: ['como uso a etapa ' + ea.n + ' dos relatórios?', 'como uso a etapa ' + eb.n + ' dos relatórios?'], abrir: abrir, diferenca: p.diferenca };
  }
  if (p.etapa) {
    const e = relgPorN(p.etapa);
    if (!e) return null;
    const abrir = relgAbrivel(e.abrir, acoes) ? [e.abrir] : [];
    const outras = e.n === 'a' ? [] : ['qual o limite da etapa ' + e.n + '?', 'o que a etapa ' + e.n + ' guarda no aparelho?'];
    return { texto: relgTextoEtapa(e, p.aspecto), sugestoes: outras.concat(['quais etapas tem em relatórios locais?']).slice(0, 3), abrir: abrir, etapa: e.n };
  }
  const abrirPainel = relgAbrivel('painel-relatorios', acoes) ? ['painel-relatorios'] : [];
  if (p.tema === 'qual') return { texto: relgTextoQual(), sugestoes: RELG_SUGESTOES_GERAIS, abrir: abrirPainel, tema: 'qual' };
  if (p.tema === 'limites') return { texto: relgTextoLimites(), sugestoes: ['quais etapas tem em relatórios locais?', 'os relatórios locais usam IA?'], abrir: abrirPainel, tema: 'limites' };
  if (p.tema === 'privacidade') return { texto: relgTextoPrivacidade(), sugestoes: ['quais os limites dos relatórios locais?', 'qual etapa devo usar nos relatórios locais?'], abrir: abrirPainel, tema: 'privacidade' };
  return { texto: relgTextoVisao(), sugestoes: ['qual etapa devo usar nos relatórios locais?', 'quais os limites dos relatórios locais?', 'os relatórios locais usam IA?'], abrir: abrirPainel, tema: 'visao' };
}

export function relatoriosEtapas() { return RELG_ETAPAS.map(function (e) { return Object.assign({}, e); }); }

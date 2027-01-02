# Estado atual, pendências e novidades por versão

> Movido do README para deixá-lo curto. O README (raiz do repositório) é a porta de entrada; aqui ficam o estado da base, as pendências conhecidas e o histórico de recursos por versão. Para o detalhe por área, veja [FUNCIONALIDADES](FUNCIONALIDADES.md).

## 0.173.0

- **Prazos, datas e valores** do arquivo inteiro, cada um com a página e o botão para ir até lá (ou escreva “quais os prazos”). No aparelho, sem IA.
- Folha escaneada com cabeçalho ou carimbo digital agora é reconhecida como escaneada e pode passar pelo OCR.
- A busca em toda a estante também lê campos preenchidos e comentários do PDF.

## 0.172.0

Mascote do leitor com o arquivo inteiro:

- **Ler o arquivo todo** (botão, ou escreva “ler o arquivo todo”): lê todas as páginas e passa o OCR nas escaneadas, no aparelho, com opção de parar.
- Campos preenchidos e comentários do PDF passam a contar como texto do arquivo.
- “Explicar com a IA” escolhe os trechos entre todas as páginas (pedido de resumo leva amostras do começo ao fim) e diz o que foi enviado. O limite por pergunta continua cerca de 11,5 mil caracteres.

## 0.171.0

**Chat: respostas mais fáceis de entender**

- A primeira frase da resposta ganha destaque, as seções têm título marcado e o passo a passo vira números em círculo.
- "Atenção:", "Dica:", "Exemplo:" e "Em resumo:" viram caixas coloridas.
- No celular, tabela de 3 ou mais colunas vira cartões, sem nada cortado.
- Novo botão **Mais simples**.
- Corrigido: asteriscos soltos em respostas feitas no aparelho; "Tamanho do texto" não mudava as respostas; a última lista da resposta saía em letra miúda.

## 0.170.0

**Chat: respostas sobre Boa Vista**

- "UBS do bairro" devolve a unidade do bairro; a referência em psicologia só aparece quando se pede psicólogo.
- CRAS, CREAS, Conselho Tutelar, Distrito Policial e a rede completa do bairro, com grafias diferentes e jeitos diferentes de perguntar.
- Continuações como "e o telefone?" e "e no Buritis?".
- Respostas em fichas, sem citar o Argo a cada vez.

## 0.167.0

**Agenda: despesas e parcela do apartamento**

- Cada dia do calendário mostra as contas que vencem nele e a parcela do apartamento.
- Tocando no dia aparecem valor e situação (a vencer, vence hoje, em atraso, paga) e o botão **Abrir Despesas**.
- Os dados são lidos da aba Despesas: não viram anotações, não duplicam e não vão para a agenda do Argo.

**Mascote do leitor: internet e raciocínio**

- **Pesquisar a fundo** (sem IA, não gasta cota): três buscas, leitura de até 4 páginas e comparação. Mostra as frases que respondem, quantos sites dizem o mesmo e onde os números não batem.
- **Investigar com a IA:** usa a investigação do Worker (planeja as buscas, lê as páginas, cita e confere as citações). Pede confirmação a cada pergunta; dá para retomar se a caixa for fechada.
- **Continuação:** depois de pesquisar, “e o prazo?” ou “e em Roraima?” mantém o assunto.
- A pesquisa simples reforça a busca quando vêm poucos resultados; frase de risco em primeira pessoa não vai para o buscador.

## 0.161.0

**Leitor de PDF no Android**

- **Letra mais nítida:** a página é desenhada na densidade da tela (até 3×), conforme a memória do aparelho.
- **Tela cheia:** toque no meio da página; toque de novo, ou use o voltar, para sair.
- **Deslizar:** a folha acompanha o dedo; com a página ampliada, deslizar além da borda passa de página.
- **Compartilhar → Paulus_IA:** PDF e EPUB vindos do WhatsApp, e-mail ou Arquivos entram na estante (app instalado).
- Margens menores, toque duplo sem piscar, pinça na rolagem sem pulo, puxar para baixo não recarrega o app.
- O service worker passa a apagar só os caches antigos do próprio Paulus.

## 0.160.0

**Leitor de PDF: ferramentas na Biblioteca**

- O botão **PDF** (chave de boca) fica no alto da Biblioteca e saiu da barra de leitura.
- No painel, escolha o arquivo da estante; o último lido já vem selecionado. Os detalhes de cada PDF também têm **Ferramentas deste PDF**.

## 0.159.0

**Leitor de PDF: ferramentas**

- Botão "Ferramentas do PDF": preencher e assinar na folha (assinatura desenhada, texto, data, ✓ e ✗), imprimir (até 60 páginas), compartilhar e todas as ferramentas da Central de PDF com o arquivo já carregado.
- Central de PDF: "Abrir no leitor" no resultado.
- A assinatura desenhada não tem validade de assinatura digital. Não edita o texto que já existe no PDF.

## 0.158.0

**Leitor de PDF**

- **PDF sem sumário:** o painel **Sumário** já mostra os títulos achados no texto, com a página de cada um.
- **Título em duas linhas:** aparece inteiro no sumário e no resumo.
- **Resumir capítulo:** a lista começa no primeiro título da página aberta.
- **Busca:** acha também a palavra partida no fim da linha com hífen invisível.

## 0.157.0

**Leitor de PDF**

- **Texto ajustável:** o cabeçalho corrido e o número da página deixam de entrar no meio das frases.
- **Palavras-chave do resumo:** saem expressões de ligação como "além disso" e "observou-se".

## 0.156.0

**Leitor de PDF**

- **Ampliação à vista:** no computador, botões − / % / + no canto da página (o % volta a 100%).
- **Procurar no livro:** **Enter** vai direto ao primeiro resultado.
- **Duas páginas lado a lado:** folha deitada (tabela, organograma) aparece sozinha.
- **Livro em português:** o botão **PT** sai do alto da tela e sobra espaço para o título. A tradução continua em **Aa**.

## 0.155.0

**Leitor de PDF e EPUB**

- **PDF no celular:** as margens brancas são cortadas sozinhas e, com o aparelho deitado, a página usa a largura. Em **Aa** dá para voltar a mostrar as margens ou a página inteira.
- **Procurar no livro:** a busca vai até o fim (antes parava em 200 resultados), mostra o total e abre os resultados de cada página aos poucos.
- **Tela pequena:** o mascote fica menor e translúcido durante a leitura.

## Mascote no leitor

O ícone do Paulus flutua na estante e na leitura. Toque para abrir, resumir, ouvir, baixar ou excluir arquivos, por botões ou pedidos curtos ("abrir relatório", "página 10"). Arraste para mudar de lugar. Excluir continua pedindo confirmação.

## Ainda sem número de versão

**Leitor: estante tecnológica**

- A tela inicial virou uma estante escura com prateleiras de luz. O trecho aceso sob cada livro mostra quanto já foi lido.
- Os temas de leitura (Aa) seguem valendo dentro do livro; a estante tem sempre o mesmo visual.

**Leitor: palavras partidas no fim da linha**

- Em PDF, "vincu-/lo", "ba-/se" ou "no-/me" voltam a ser uma palavra só; "torna-/se", "fazê-/lo" e "bem-/estar" mantêm o hífen. Vale para o texto ajustável, a voz, o OCR e os trechos da busca.
- Os trechos da busca em EPUB não colam mais o fim de um parágrafo no começo do outro.

**Mascote do leitor mais inteligente** (no aparelho, sem IA generativa)

- **Entende do seu jeito:** cortesia ("você pode…"), erro de digitação no pedido e no título, "o último que adicionei", "onde parei", e pedidos juntos ("abrir relatório e resumir").
- **Responde sobre o texto:** pergunte e ele mostra a frase, a página, o que procurou e o que não apareceu. Depois vale "e vínculo?" ou "mais". **Explicar na conversa** leva o trecho para o chat (só é enviado se você enviar).
- **Raciocina sobre a leitura:** o que ler agora (com o motivo), do que o texto trata, meta do dia e em quantos dias você termina.
- **Frase solta vira resposta** ("vínculo na família"), e palavra parecida é usada quando a sua não está no texto (avisando).
- **Comparar** ("diferença entre apego e vínculo"), **contar** ("quantas vezes aparece cuidado", com as páginas), **resumo rápido** em três frases e **Me teste** (perguntas de completar tiradas do texto).
- **Perguntar à estante inteira** ("qual livro fala de apego?"): diz quais arquivos falam do assunto, com o trecho, e abre ali. Nada é enviado; PDF com senha ou só com imagem fica de fora, e ele avisa.
- "Quanto falta" agora funciona em PDF no modo de página.

**Leitor de PDF**

- **Folha digitalizada não aparece mais em branco:** faltavam os decodificadores do pdf.js (JBIG2/CCITT e JPEG 2000), agora em `vendor/pdfjs-wasm/`. Vale também para a Central de PDF, o OCR e os anexos do console.
- Ampliar (pinça, Ctrl + roda, dois toques, teclas) mantém o ponto que se estava olhando, e o trecho à vista é redesenhado em resolução cheia.
- A virada de página não pisca; voltar uma página alta cai no fim dela; as setas rolam antes de virar.
- No celular, deslizar o dedo volta a virar a página.
- A busca passa por cada ocorrência, mesmo várias na mesma página, e destaca a atual.
- O título mostra a parte do sumário em que se está; sumário e miniaturas abrem no lugar atual.
- **Página impressa:** em artigo que começa na p. 121, o rodapé, **Citar**, Ir para, sumário, busca e notas usam o número da folha.
- Grifo que atravessa duas páginas fica nas duas; arrastar até a margem não seleciona mais o resto da página; o grifo não escurece em dobro.
- Senha pedida dentro do leitor, em campo oculto. Chegar ao fim na rolagem marca como concluído, e ampliar na rolagem não deixa a tela em branco.

## 0.154.0

**Leitor: grifos e notas dentro do PDF**

- Novo disquete no alto do leitor (só em PDF): escolha o mesmo PDF no computador e os grifos e notas passam a ser gravados dentro dele. Abrem no Adobe, no Chrome e em outros leitores.
- Gravar no arquivo original precisa de Chrome ou Edge no computador. Nos demais, **Baixar cópia anotada**.
- Um PDF anotado pelo Paulus, aberto em outro computador, volta com os grifos editáveis.
- PDF com senha não é gravado; PDF com assinatura digital não é alterado (só a cópia).

## 0.153.0

**Leitor, tradução mais confiável**

- A tela continua no mesmo parágrafo enquanto a tradução vai chegando (antes podia pular).
- Se um número do original sumir na tradução, a IA tenta de novo; se continuar, o parágrafo ganha um sublinhado pontilhado (e a frase do resumo, um aviso) para conferir no original.
- Resposta cortada pelo limite de tamanho não passa mais como se estivesse completa.
- Pedido de tradução sem resposta é abandonado após 90 segundos e tentado de novo.

## 0.152.0

**Leitor, mais ajuda com texto em outra língua**

- **Perguntar em português:** a pergunta é traduzida para a língua do texto, e os trechos achados voltam traduzidos. A tela mostra o que foi procurado. Pelo mascote: "perguntar sobre apego".
- A página traduzida vai aparecendo por partes, sem esperar o fim; se falhar no meio, o que já veio fica.
- Mascote: botão **Resumir capítulo** e pedidos como "resumir capítulo 2", "resumir páginas 3 a 8" e "resumir esta página".
- Exige publicar o Worker novo (tradução do português para a língua do texto).

## 0.151.0

**Leitor: resumo em português e tradução caprichada**

- Em texto em inglês, espanhol, francês, alemão ou italiano, o resumo (artigo, livro, capítulo ou páginas) sai em português. Há a escolha **Em português / No original**, e o mascote oferece **Resumir em português** (ou escreva "resumir e traduzir").
- Tocar numa frase traduzida leva à frase original na página. Com **Com o original** ligado, ela aparece embaixo.
- **Tradução caprichada (IA):** a rota `/traduzir` usa o `@cf/openai/gpt-oss-120b`, com o parágrafo inteiro, o anterior de contexto e um glossário da área. Reservas: Llama 3.3 70B e, por último, o `m2m100`. **Exige publicar o Worker novo**; com o antigo, continua a tradução simples.
- Vale também no navegador que traduz sozinho, depois de uma confirmação (o texto sai do aparelho). Em **Aa → Tradução: qualidade → Rápida**, volta ao modo anterior.
- Gasta mais cota: estimativa de 1.500 neurônios (cerca de 15% da franquia diária) para um artigo de 8 mil palavras, ainda não medida em uso real.

## 0.150.0

**Leitor, artigos em PDF lidos melhor**

- Título em maiúsculas ou de divisão ("1 INTRODUÇÃO", "REFERÊNCIAS") não cola mais no parágrafo seguinte: o resumo por partes, os capítulos, a lista de referências e o texto ajustável passam a acertar.
- Frase partida entre colunas ou páginas é juntada; cabeçalho repetido sai também em documento de 2 ou 3 páginas.
- O resumo do autor não vem mais junto com o Abstract.
- Palavra que só começa frase ("Também", "Alguns") deixa de aparecer como nome.
- PDF sem sumário: botão **Montar pelos títulos do texto**.

## 0.149.0

- **Leitor, folha escaneada:** depois do reconhecimento dá para **selecionar, grifar, anotar, copiar e citar direto na página original**, e a busca marca a palavra na folha. Páginas reconhecidas na 0.148.0 precisam de "Reconhecer de novo". Se girar a página depois, a seleção some até voltar ao giro anterior.
- **Resumo por intervalo:** em Resumir, "da página X à Y".
- **Fichamento:** em Referências, baixa os seus grifos e notas em ordem, cada um com a citação autor-data e a página (confira antes de citar).

## 0.148.0

- **Leitor, PDF escaneado:** ao abrir as ferramentas de estudo, o leitor avisa quantas páginas estão sem texto e reconhece todas com um toque (**Reconhecer o texto**), no aparelho. Mostra o andamento, dá para parar e continuar depois, e o que foi lido fica guardado com o livro. Depois disso, resumo, perguntas, nomes e busca funcionam.
- **Limites:** vários segundos por página, mais no celular (deixe o Paulus aberto). Só o modelo de português. Digitalização torta, escura ou manuscrita sai ruim; páginas de leitura difícil são apontadas para conferir.

## 0.147.0

**Leitor: resumo e ferramentas de estudo, no aparelho (sem IA e sem cota)**

Com um PDF, EPUB ou TXT aberto, toque no ícone de **ferramentas de estudo** (caderno), no alto:

- **Resumir:** artigo (resumo do autor, objetivo, método, resultados e conclusão), livro inteiro (ideias centrais e capítulo por capítulo) ou um capítulo. Dá para copiar, baixar em .md e ouvir.
- **Ir para:** "página 12" (também pela numeração impressa do PDF), "capítulo 3" ou parte do título.
- **Perguntar:** mostra os trechos que mais combinam com a pergunta, com a página.
- **Nomes e conceitos:** nomes citados, com as páginas, e conceitos que o texto define.
- **Referências:** referência ABNT do documento (para conferir) e a lista de referências citadas.

**Limites:** o resumo é feito de frases do próprio texto, não é redação nova, e pode deixar passar pontos importantes. PDF escaneado precisa de OCR antes.

## 0.146.0

- **Leitor, tradução ampliada:** agora também em EPUB e TXT, além de PDF, a partir de inglês, espanhol, francês, alemão e italiano. O original aparece na hora e é trocado pela tradução quando ela fica pronta, com o andamento em %.
- **Com o original:** modo bilíngue em Aa. **Trecho:** selecione um texto e toque em **Traduzir**. O idioma do livro pode ser corrigido em Aa, onde também se refaz a tradução.
- **Menos repetição e menos falhas:** cada parágrafo traduzido fica guardado; endereços e números soltos não são enviados; o envio ao Worker tenta de novo quando há limite ou queda; parágrafo com número de documento fica no original.
- **Limites:** negrito, itálico e links no meio da frase viram texto simples na tradução; grifos valem no original. **Publicar o Worker** para alemão e italiano.

## 0.145.0

- **Leitor, traduzir PDF para português:** ao abrir um PDF em inglês, espanhol ou francês, o leitor oferece a tradução (botão **PT**; **Sempre** faz isso sozinho). A página vira texto ajustável já traduzido, a seguinte é preparada em segundo plano e o que foi traduzido fica guardado no aparelho. O mesmo botão volta ao original.
- **Onde traduz:** no tradutor do próprio navegador, quando existe (nada sai do aparelho). Sem ele, na rota `/traduzir` do Worker (`@cf/meta/m2m100-1.2b`, gasta a cota da IA), depois de um aviso com confirmação. Desde a 0.151.0 há a tradução caprichada (ver acima).
- **Limites:** figuras e tabelas não aparecem no texto traduzido; grifos e a marcação da busca valem no original; a cópia de segurança não leva as traduções. **Publicar o Worker** (`npx wrangler deploy`) para a rota existir.

## 0.144.0

- **Verbus, usar o trecho selecionado:** resumir, corrigir ou formalizar só o texto marcado, por botão, com bloqueio quando houver nome ou documento (no app e no Worker, rota `/trecho`). As mudanças aparecem marcadas e são aplicadas palavra por palavra.
- **SMEC e SEED na base:** matrículas e ano letivo 2027 das redes municipal e estadual, prioridades para creche, documentos, calendário e centros de atendimento especializado. São guias de apoio com revisão pendente: confira nos editais.
- **Correção:** "central" sozinha não leva mais à Central de Flagrantes.

## 0.143.0

- **Unidade nos documentos:** CAS Vila Jardim ou CRAS Cristiana Vicente Nunes. Digite `usar o CRAS Cristiana`, `alternar unidade` ou toque no botão abaixo do documento. Vale para declaração, encaminhamento, ofício e lista de presença.
- **Ofício em PDF editável:** `ofício para o Conselho Tutelar, assunto: …, texto: …`.
- **Numeração automática** de ofícios e encaminhamentos (uma sequência por tipo, unidade e ano) e registro com `documentos emitidos`, `próximo ofício: 47` e `anular ofício 3`. O registro fica só no aparelho, com iniciais em vez de nomes.

## 0.142.0

- **Modelos prontos do Verbus no chat:** `modelos` lista os seis; `estudo de caso de Maria da Silva, cpf: …` abre o modelo no Verbus já identificado. O encaminhamento em PDF ganhou o botão **Modelo do CRAS no Verbus**. Pede o Verbus com `js/receber.js` publicado.

## 0.141.0

- Apartamento: mapa das 96 unidades com os alfinetes da foto e torres C e D corrigidas no 3D.

## 0.140.0

- **Português no aparelho:** dúvidas comuns (`mas ou mais?`, `qual a diferença entre ratificar e retificar?`, `quando usar crase?`) são respondidas sem IA e sem gastar cota (cerca de 70 fichas, também com `me explica os porquês` ou `como usar a crase`).
- A revisão no aparelho pega mais erros dentro da frase (`seje`, `meia cansada`, `haviam muitas`, `se eu ver`, redundâncias, `mas/mais`, `há`, crase e plural em casos seguros) e aceita `corrija: …` ou `essa frase está certa: …`.
- 5 roteiros novos: classes de palavras, análise sintática, interpretação de texto, figuras de linguagem e vozes verbais.

## 0.139.0

- Pelo chat: **declaração de comparecimento** e **encaminhamento** em **PDF editável** (com campos para corrigir no leitor de PDF), com o cabeçalho e o rodapé do CAS Vila Jardim. Montados no aparelho, sem IA; o pedido e a resposta não entram no histórico enviado à IA. Exemplos:
  - `declaração de comparecimento para Maria da Silva hoje das 8h às 9h30`
  - `encaminhamento de João Souza para o CREAS, motivo: acompanhamento familiar`
  - Para completar ou corrigir: `nome: …`, `cpf: …`, `responsável: …`. O que não for dito sai em branco.

## 0.138.0

**Lógica e matemática no aparelho (sem IA e sem cota)**

- Novo `shared/raciocinio-mais.mjs`: problemas em palavras ("a metade de um número somada com 8 é 20"), consecutivos, soma e produto, cabeças e patas, idades, média com valor faltando, porcentagem, rachar conta, preço por unidade, combustível, razão, primos, frações, raízes, dia da semana de qualquer data, ano bissexto, mesa redonda, comissões, urna, baralho, meias, ângulo do relógio, caixas com uma frase verdadeira, verdadeiros e mentirosos, condicional em português (modus ponens, modus tollens e falácias) e sequências de letras.
- Corrigido: "quadrado de área 49, qual o perímetro?" dava 196; "média de 5 números... qual o quinto?" dava 9,71; "próximo primo depois de 100" respondia outra pergunta; "simplifique a fração" e "simplifique raiz de 72" iam para a lógica proposicional.
- Corrigido: grade lógica com "têm profissões diferentes:" não lia a primeira dica; "um deles quebrou o vaso" era lido como fala; "A irmã do meu pai é o que minha?" não era entendida.
- Corrigido: multiplicação de números grandes era barrada como se fosse telefone.
- Segunda rodada: contas faladas e unidades compostas, duração e soma de horas, troco, sobras, parcelado, idades, número de dois algarismos, trens, torneiras, senha, número que falta ou sobra, conceitos de lógica e charadas.
- Corrigido: "cubo de 4 menos 10" dava −6; "3x + 2 quando x = 5" dava 5; "2 km e 300 m" dava 2.000 m; "3 horas e 45 minutos" dava 180 min; "o que é uma tautologia?" virava fórmula; "que fração sobrou?" abria os gráficos.

## 0.137.0

**Central de PDF maior e mais prática** (tudo no aparelho).

- **Sete ferramentas novas:** Carimbo (cópia, confidencial, sigiloso, recebido, confere com o original, com nome, cargo, data e linha de assinatura), Cabeçalho e rodapé, Margem para furar ou encadernar, Montar livreto, Unir com índice (folha clicável e marcadores), Dividir pelos marcadores e Limpar digitalização (cinza, preto e branco ou cor).
- **Favoritas** (☆) e **usadas há pouco** no topo da lista.
- **Ordem dos arquivos:** botões ↑ ↓ e "Ordenar pelo nome".
- **Busca** por palavras do dia a dia ("furar", "sigilo", "cartilha"), em qualquer ordem.

## 0.136.0

**Livros: PDF como texto ajustável e outras melhorias de leitura.**

- Botão **Txt** no PDF: o texto é remontado em parágrafos, com o tamanho de letra, a fonte e os temas do EPUB. Grifos, notas, busca, marcadores e voz funcionam; o grifo feito no texto aparece também na página original. Figuras e tabelas ficam só na página original.
- Página escaneada: **OCR no aparelho** dentro do leitor; o texto reconhecido fica guardado com o livro (e na cópia de segurança).
- Voz: escolha da voz e **temporizador** para parar.
- Tema **Automático** (segue o claro/escuro do aparelho; vale ao abrir), tempo que falta para terminar o EPUB (toque na posição) e tabelas que não se partem entre colunas.
- **Corrigido:** grifo feito na página do PDF era salvo sem o número da página e sumia ao redesenhar. Os antigos são recuperados pelo texto ao abrir o livro.

## 0.135.0

**ZIP com senha na Central de PDF** (Privacidade): PDFs, fotos e Word num ZIP com AES-256, com botão para gerar a senha.

## 0.134.0

**ZIP com senha (AES-256)** nos relatórios individuais por técnico, com botão para gerar a senha. Mesmo com um só técnico, o PDF sai dentro do ZIP.

## 0.133.0

**Planilhas do MDS cifradas** com a senha do cofre, no aparelho e no backup. Cópias antigas são cifradas quando o cofre abre. Há opção de backup sem cifra para o Anona.

## 0.132.0

**Chat com mais raciocínio.** A resposta final passa a ser escrita pelo `@cf/openai/gpt-oss-120b` (o Llama 70B fica de reserva), com esforço de pensamento conforme a dificuldade (`low`, `medium`, `high`). O esqueleto de análise e a resolução de contas e lógica pensam em `high`. A pergunta aceita até 4.000 caracteres (antes 1.200) e o navegador espera o modelo pensar. Desenho e tema de suicídio seguem no modelo de antes. Ajustes no `wrangler.toml`: `ESFORCO="medium"` gasta menos cota; `MODELO_CHAT="@cf/meta/llama-3.3-70b-instruct-fp8-fast"` volta ao anterior.

## 0.131.0

**Menos repetição ao marcar.** Se faltar o dia ou o texto, basta responder só com o que falta ("sexta às 9h"). O chat também marca compromisso que se repete: toda semana, a cada 15 dias ou todo mês. Desfazer remove a série inteira.

## 0.130.0

**Escrever na agenda pelo chat.** "escreva na agenda: ligar para a escola" ou "registre na agenda amanhã às 14h reunião" agora funcionam. Sem dia na frase, vai para hoje. Como antes, só grava depois de tocar em Marcar, com Desfazer.

## 0.129.0

**Anotar no dia, como no Argo, e agenda mais fácil de ler.** Tocar num dia abre a janela dele: anotações do dia, texto com várias linhas, horário, tipo, repetição e botão Adicionar (Ctrl+Enter); o ✎ edita ali mesmo, sem perder as quebras de linha. Texto em fonte limpa e maior no lugar da manuscrita, lista usando a largura toda e painel mais largo no computador. No celular, o botão **Lista** da barra inferior abre busca e pendências (Sincronizar continua no topo).

## 0.128.0

**Apresentação em PowerPoint e mais leitura.** A apresentação do mapa 3D de Boa Vista também sai em .pptx, com textos e barras editáveis, capa com título escolhido, um slide de principais achados e outro com a rede de assistência social (diretório, incompleto) nos bairros de maior valor.

## 0.127.0

**Apresentação dos seus dados no mapa 3D de Boa Vista.** Ao colocar uma tabela, o mapa monta os slides sozinho (visão geral, maiores, menores, concentração, zonas, proporção por moradores e, em fichas de cadastro, quem está nos registros), com gráfico em cada um. Dá para apresentar em tela cheia ou baixar um arquivo para imprimir ou salvar em PDF. Só totais.

## 0.126.0

**Marcar pelo chat.** "marque reunião segunda às 10h com a escola" mostra data, hora e o que já há no dia; só grava na Agenda depois de tocar em Marcar, com Desfazer. Repetição continua pela caixa da Agenda.

## 0.125.0

**Mais perguntas sobre a agenda.** Um dia ou período (junta agenda, tarefas com data, contas e calendário, com manhã/tarde/noite), horário livre, contagem, próximos e último compromisso, feriado por nome ou mês, último pagamento e continuação ("e amanhã?"). Pergunta de trabalho que só cita visita ou grupo continua indo para a IA.

## 0.124.0

**A agenda responde pelo chat.** Pagamento e 13º (calendário oficial), datas do MDS, mês inteiro, compromissos por tipo, atrasados e busca pelas palavras anotadas, no aparelho, sem IA (`console/agenda-chat.js`). "O que tenho hoje/amanhã" passa a mostrar também pagamento, ponto facultativo e datas do MDS.

## 0.123.0

**Senha do cofre uma vez só.** Depois de digitada, o cofre continua aberto ao recarregar a página ou abrir outra aba, até o navegador ser fechado por completo (o que inclui desligar o computador). A senha não é gravada; "Sair da conta" tranca na hora. Atenção: com "continuar de onde você parou" ligado, o navegador pode restaurar a sessão e o cofre abrir sem senha.

## 0.122.0

**Cópias e histórico da autoavaliação.** Até 3 cópias por dado seu (IndexedDB, só no aparelho), com restaurar e apagar; dado ilegível é separado assim que o app abre, antes que a tela regrave vazio; botão para reiniciar depois do conserto; histórico das 10 últimas avaliações com "aparece desde"; 12 provas (antes 6). Corrigido: `scripts/e2e-console.mjs` não entregava `.mjs` e `.css` com o tipo certo.

## 0.121.0

**Autoavaliação e autoconserto.** Em "Estado do Paulus" (ou escrevendo "autoavaliação" no chat): arquivos guardados conferidos com o `versao.json`, partes do app carregadas, seis provas com resposta conhecida, dados salvos, service worker e espaço. Conserta sozinho arquivo corrompido ou faltando (só grava se a impressão digital conferir) e service worker ausente; dado ilegível só com confirmação e cópia; erro de código vira pedido pronto para o Claude. Roda sozinha no máximo uma vez por dia, depois do login. Tudo no aparelho, sem IA (`console/saude.js`).

## 0.120.0

**Pesquisa na internet refeita.** DuckDuckGo e Bing consultados juntos (DuckDuckGo Lite e Wikipédia de reserva), identificação nos pedidos, fontes oficiais na frente, a pergunta original mais três consultas curtas, leitura do trecho que responde (não só o começo da página), resposta com fontes numeradas e conferência de números. Quando a cota acaba: IA externa (se configurada) ou os trechos das fontes. O resultado entra na memória da conversa. Corrigido: páginas lidas em branco (classe no `body`, `form` em volta, script com marcação), acentos em sites ISO-8859-1, retomada da pesquisa após recarregar. Opcional: `BUSCA_TAVILY_CHAVE`.

## 0.119.0

**O chat responde sobre os seus dados.** Contas a pagar, valor e vencimento, tarefas, lembretes, compras, o dia de hoje ou de amanhã e resumo geral, no aparelho, sem IA (`console/meus-dados.js`). Corrigido: "quanto já paguei do apartamento?".

## 0.118.0

- O chat responde sobre a aba Apartamento (todas as sub-abas) e sobre o que está tocando, no aparelho, sem IA.
- Correção: perguntar sobre uma despesa não registra mais pagamento.

## Busca pelo chat: cadastro do CAS, pendências e ajuda (v0.117.0)

- **Mudança:** bairro e condomínio valem para a família. No molde do CAS eles ficam só nos dependentes; agora o responsável também aparece em “quem mora no …”.
- **Pendências:** “pendências do cadastro” conta o que está em branco (CPF, telefone, idade, bairro, escola, curso, matrícula).
- **Ajuda:** “o que posso buscar?” mostra exemplos com os cursos e bairros da planilha.
- **Nomes curtos e digitação:** “Oswaldo Cruz”, “escola alfa”, “jiujitso”, “Murilo Teixeira”.
- **Novas perguntas:** “quem não está matriculado”, “quem mora no condomínio …”, “série de …”, “condomínio de …”.
- **Correções:** a escola é lida também da coluna `nome_nome_escola`; “quem estuda no …” deixou de virar busca pelo nome “studa”.

## Busca pelo chat: “não”, “desses” e “ver mais” (v0.116.0)

- **Correção importante:** “quem **não** mora no bairro X” respondia com quem **mora** lá. Agora exclui; quando o “não” não dá para aplicar, o Paulus avisa em vez de listar.
- **“Ou” e “e”:** “Pricumã ou Caranã”, “meninos e meninas”; “balé **e** jiu-jitsu” exige os dois, “balé **ou** jiu-jitsu” aceita qualquer um.
- **Sobre a última lista:** “desses, quem mora no Pricumã?”, “só as meninas”, “telefones deles”, “ver mais”.
- **Campo em branco:** “quem está sem CPF / telefone / escola / bairro”, “quem não faz nenhum curso”.
- **Aniversários:** hoje, nos próximos 7 dias, mês que vem.
- **Correção:** a escola agora é reconhecida também na coluna `nome_escola`.

## Busca de pessoas pelo chat mais esperta (v0.115.0)

Com a planilha do cadastro anexada (ou lida na aba Buscar pessoa ou curso). Tudo no aparelho, sem IA.

- **Jeito falado:** "busca a Ana", "procura o Thiago", "tem alguma Maria?", "você pode achar a Heloísa?".
- **Grafia:** "Tiago Sousa" acha "Thiago Souza" e avisa. Com erro de digitação, só sugere os nomes; você toca no certo.
- **Filtros combinados:** "meninas do balé", "quem mora no Pricumã e faz jiu-jitsu", "crianças de 6 a 10 anos", "quantas crianças fazem balé", "aniversariantes de dezembro", "balé de manhã".
- **Parentesco:** "telefone da mãe do Caio" responde com o telefone do responsável.
- **Continuação:** depois de uma ficha, "e o telefone?" ou "qual o CPF dele?" (vale por 10 minutos, só na memória).
- **Mais perguntas:** "quantos anos tem a Duda", "onde mora o Caio", "número da Heloísa".

## Abrir mais sites pelo chat (v0.114.0)

- "Abrir o site da Natura": fora do catálogo, o Paulus pesquisa o nome no Google (não adivinha endereço).
- "Abrir natura" (sem a palavra "site"): pergunta antes de mandar o nome ao Google.
- Mais terminações de endereço abrem direto (.shop, .store, .online, .blog e outras).
- Corrigido o aviso "o navegador bloqueou a nova aba" que aparecia mesmo quando a aba abria.

## Leitor de PDF e EPUB mais leve (v0.113.0)

- O arquivo fica no armazenamento do aparelho (IndexedDB) e **não é mais carregado inteiro** na memória: o PDF é pedido ao pdf.js por trechos e o EPUB é aberto capítulo a capítulo (na memória ficam no máximo 3, com as imagens deles).
- Importar, copiar e restaurar a estante também trabalham por partes. A cópia de segurança é montada sem carregar os livros.
- Em celular, as páginas do PDF são desenhadas com menos pontos e menos páginas ficam guardadas.
- A estante mostra quanto os livros ocupam, quanto ainda cabe e permite pedir proteção contra limpeza automática.
- Livros, grifos, notas, posições e cópias feitas antes continuam valendo.
- Navegador sem `DecompressionStream` (antigo) abre EPUB pelo caminho anterior, carregando o arquivo inteiro.

## Busca de artigos científicos em várias bases

- Consulta Crossref, Europe PMC e DOAJ ao mesmo tempo (OpenAlex com chave gratuita própria, guardada só no aparelho), junta, tira repetidos e ordena pela aderência ao assunto. Uma base fora do ar não derruba as outras.
- Termos de psicologia e assistência social também são buscados em inglês.
- Entende filtros na frase: "desde 2020", "dos últimos 5 anos", "de 2018 a 2022", "em português", "de acesso aberto", "só revisões", "mais citados", "mais recentes", "no SciELO". Os mesmos filtros aparecem como botões.
- Também entende "o que dizem os estudos sobre…", "quais artigos falam sobre…", "estudos sobre…". "Gratuitos", "mais novos" e "em português" no meio do assunto não viram filtro. Se nada tem todas as palavras juntas, a busca é ampliada.
- **Salvar** guarda o artigo no aparelho; "meus artigos" (ou `/artigos salvos`) abre a lista, com resumo, referências e `.ris`.
- Referências em ABNT (padrão) ou APA.
- Expressão exata no título pesa mais na ordem, há mais termos traduzidos para o inglês e mudar um filtro já visto não repete o pedido.
- Cada artigo traz resumo, link para PDF ou texto completo aberto (quando há), citações, referência pronta e aviso de retratação. Exporta `.ris` para o Zotero ou Mendeley.
- Botão **Resumir achados**: feito no aparelho, sem gastar cota. Mostra temas que se repetem, tipos de estudo, a frase de conclusão de cada resumo e as lacunas citadas pelos autores (trechos copiados, sem interpretação).
- Botão **Síntese com IA** (opcional, gasta cota; a mesma lista não é pedida duas vezes enquanto a busca está aberta): o Paulus lê os títulos e resumos de até 8 artigos da lista e diz o que têm em comum, divergências e lacunas, com o código do artigo em cada afirmação. Avisa se a IA citar código que não existe.
- Na busca, sai do aparelho só o assunto; pedido com dado pessoal ou sinal de crise continua sem ir às bases.

## Conversa sem respostas antigas fora de hora (v0.112.0)

- Pergunta nova não herda a unidade da anterior ("qual o telefone do HGR?" depois de falar de um CRAS).
- Resposta guardada no aparelho só volta para a mesma pergunta.
- Explicações e contas feitas no aparelho passam a separar os assuntos: a continuação ("e a renda?") segue o último.
- Sem IA, trecho com palavra solta em comum não é mais mostrado; "quais os prazos?" sem assunto pergunta de quê.
- Entende abreviações de chat (vc, pq, qdo, dnv) e "me fale sobre ...".
- Com IA, pergunta de assunto novo leva só um resumo curto das respostas anteriores. Precisa publicar o Worker (`npx wrangler deploy`).

## Livros: leitor de EPUB, PDF e TXT (no aparelho)

- Botão **Livros** no console (ou digite "livros", "leitor de epub", "estante"). Estante com capas, "continuar lendo", coleções, busca e ordenação.
- Leitura em páginas (duas lado a lado em tela larga) ou rolagem; temas Original, Quieto, Papel, Negrito, Calmo e Noite; fonte, tamanho, entrelinha, margens e alinhamento.
- Sumário, busca no livro, marcadores, grifos em cores, sublinhado, notas e exportação das notas em `.md`. No PDF há também miniaturas e ampliação.
- Leitura em voz alta (voz do aparelho, de preferência sem internet) com frase destacada; tempo estimado no capítulo; meta diária e dias seguidos; cópia de segurança e restauração em `.zip`; notas de rodapé em janelinha; links do PDF e zoom com dois dedos; "Perguntar ao Paulus" leva o trecho para a conversa (só envia quando você enviar).
- Arquivos e anotações ficam no IndexedDB do aparelho; nada vai ao Worker nem à IA, e não há sincronização entre aparelhos.
- O EPUB é remontado só com marcas permitidas (sem script, sem endereço externo). Limites: EPUB com DRM não abre; fontes e a diagramação própria do livro não são aplicadas; PDF escaneado precisa de OCR para busca e grifo.
- Arquivos: `console/leitor.js`, `console/leitor-nucleo.js`, `console/leitor.css`. Testes: `tests/leitor.test.mjs`.

## Compreensão de palavras em português (no aparelho)

- O Paulus passa a ler as palavras pelo dicionário pt-BR do corretor (`shared/portugues.mjs`): volta da conjugação e do plural à palavra de origem ("fizeram" → fazer, "cidadãos" → cidadão) e entende erros de escrita comuns ("compareseu", "fasso", "acolhimeto").
- No chat sem IA, a busca na base usa essa leitura e avisa o que entendeu ("Entendi “recorer” como “recorrer”"). Com a IA ligada, nada muda.
- Perguntas novas, sem IA: "de que verbo vem trouxeram?", "como se escreve excessão?", "a palavra acolhida existe?".
- O dicionário não traz definições nem sinônimos. Desligar: `Paulus.init({ portugues: false })`.

## Estado atual e pendências

- **Base de normas:** veja `knowledge/catalogo.json`. Dos 129 documentos, **3 estão conferidos com o original e 126 aguardam conferência** (`npm run conferir -- <documento>`; o teste imprime um aviso por documento pendente). A resposta mostra, em cada fonte, o selo **conferida com o original** ou **não conferida** (campo `revisao` do documento, levado até a tela por `fonteDe` em `shared/busca.mjs`); conferir um documento e mudar `revisao` para `conferido` troca o selo sozinho. Teste: `tests/selo-conferencia.test.mjs`. A Tipificação Nacional, a NOB/SUAS 2012, a PNAS 2004 e a Res. CNAS/MDS 218/2025 já estão na base. Para acrescentar documentos: [docs/CONHECIMENTO.md](CONHECIMENTO.md) e `knowledge/entrada/LEIA-ME.md`.
- Os textos de `worker/apps.mjs` para Toth, Umbrella, Anona e Grafia foram escritos a partir do código e do README dos apps. **Revise quando os apps mudarem.**
- Limites conhecidos (por recurso) estão no fim de cada bloco de [docs/FUNCIONALIDADES.md](FUNCIONALIDADES.md), por exemplo: PDF → Word leva só imagens JPEG (no fim do texto da página) e reordenar arrastando ainda não existe, DSM-5-TR completo só offline.
- Segurança: a revisão de dez/2026 está em [docs/SEGURANCA.md](SEGURANCA.md).

**Expansão de termos aprendida da base (testada e deixada desligada):** `vizinhosDaConsulta` e `expansaoLocal` (`shared/busca.mjs`) olham, para cada palavra da pergunta, os trechos que a têm e medem quais outras palavras aparecem ali mais do que ao acaso (confiança x lift, exigindo apoio de mais de uma palavra da pergunta). Duas formas de uso foram medidas com `scripts/avaliar-local.mjs` e o conjunto separado de 41 perguntas: (a) como reserva, quando toda fonte vinha com aderência baixa, e (b) como sinal de reordenação na nota (`PESO_VIZINHA`, de 0,1 a 0,8). Nenhuma ganhou: a reserva piorou 2 casos e não corrigiu nenhum, e a reordenação com peso a partir de 0,2 derrubou o acerto de 92,7% para 78-83%; as versões rigorosas empataram no acerto entre as 4 fontes e oscilaram na 1ª. As vizinhas boas existem (\"bolsa\" + \"bloqueado\" traz suspensão e cancelamento), mas as ruins (raízes que colidem, como \"sinal\" com \"sintoma\") custam mais. Por isso `PESO_VIZINHA` está em 0 (sem custo e sem efeito); `definirPesoDaExpansao(n)` liga para novos testes. Próximo passo possível: vizinhas só para palavras que a base não tem, ou por documento em vez de por trecho.

**Notícias e filmes (v0.111.0):** Filtros Dublado, Legendado, Infantil e Estreias; botão Ver trailer; tema segurança; g1 direto nas notícias por tema. Botões de temas nas notícias e Hoje/Amanhã nos filmes. Correção: repetição na agenda criada no fim do ano agora segue por pelo menos 3 meses. Folha BV em Roraima, mais itens, assunto de vários veículos primeiro, horários em etiquetas com a próxima sessão destacada. Precisa publicar o Worker (`npx wrangler deploy`).

**Lógica em linguagem corrente (v0.110.0):** `shared/logica-natural.mjs`, no aparelho: dedução com frases (sim, não ou não dá para saber, apontando a falácia), "todo/algum/nenhum" com pergunta, com pessoa e "o que se conclui?", negação e equivalência escritas de outros jeitos, desigualdades, caixas com placas e pegadinhas de prova. Cavaleiros e patifes com um só falante. O enigma de Einstein colado inteiro agora é resolvido por dedução (também com categorias em frases, dicas sem título e "logo antes/depois") (título "As pistas" sem dois-pontos, "ao lado, à esquerda", pergunta no texto de abertura) e deixa de ser barrado pelo filtro de dado pessoal, porque é resolvido sem sair do aparelho. Limite: se uma frase não for lida ou um fato não casar com as condições, o módulo não responde e a pergunta segue para a IA.

**Revisão da Central de PDF (v0.109.0), no aparelho:** (1) **Tarjar dados** voltou a funcionar (o pdf.js 6 tirou `convertToViewportRectangle`); (2) a tarja automática agora mede as letras pela largura real e deixa folga: antes o fim do CPF podia ficar à mostra, então **vale conferir PDFs tarjados em versões anteriores**; (3) páginas giradas ou com origem fora de 0,0: Recortar margens, A4, Várias por folha, Papel timbrado e Numeração Bates saem no lugar certo; (4) com vários PDFs, "última" vale para cada arquivo; ferramenta de um PDF só avisa qual usou; (5) o painel passa a mostrar os próprios avisos, o limite de 20 arquivos e quando o PDF pede senha ou está danificado (sugere Reparar). Testes: `tests/revisao-central-pdf.test.mjs`.

**Filmes (v0.108.0):** o Cine Yanomax passa a ser lido pela API de conteúdo do Ingresso.com (a página só monta as sessões no navegador). Os cartões têm a aba "Todos" e uma por cinema. **Exige publicar o Worker.**

**Filmes (v0.107.0):** perguntar pelo nome ("que horas passa o filme Duna?"), sessões de amanhã, dublado ou legendado, e "terror" passa a incluir "Horror". Amanhã e versão vêm só do Cine Araújo. **Exige publicar o Worker.**

**Notícias e filmes (v0.106.0):** mais jeitos de pedir; notícias por tema (política, economia, esportes, saúde, educação, tecnologia, mundo, assistência social); filmes por cinema, gênero, classificação livre, estreia e horário; acompanhamento como "e de esportes?" e "só os infantis". **Exige publicar o Worker** para os temas.

**Memória de contexto no aparelho (v0.105.0):** depois de uma conta, "e o dobro disso?", "e a metade?", "e mais 10%" e "e vezes 3" usam o último resultado. Resposta de norma dada sem IA entra na conversa (sem dado pessoal nem assunto sensível), então "quem tem direito a ele?" depois de "o que é o BPC" herda o assunto. `limpar()` zera o contexto. Na busca sem IA, "ele", "isso", "o primeiro" e "o segundo" são trocados pelo assunto da última pergunta completa.

**Raciocínio no aparelho (v0.104.0, sem IA, sem rede, sem cota):** `shared/raciocinio-local.mjs` responde, antes do bloco de lógica: desvio padrão, variância, moda, amplitude e coeficiente de variação de uma lista (populacional e amostral, com a conta); silogismo com letras ou palavras (Barbara, Celarent, Darii, Ferio, Cesare, Camestres) dizendo também o que NÃO se segue; problemas de idade ("em quantos anos o pai terá o dobro"); encontro e alcance de móveis; etiquetas trocadas; hora e dia de hoje; apresentação ("o que você faz sem internet"); e seguimento de conta ("quanto é 15% de 480" → "e 20%?"). Correções de rota: "desvio padrão de 2, 4, 4..." deixou de virar "sequência"; "explica de novo mais simples" deixou de cair num texto de psicologia; sem IA, o chat só mostra trechos de norma quando algum tem aderência real à pergunta (antes mostrava trecho sem relação). Tabelas: "faz", "qro" e "com 5 colunas" (colunas numeradas) passam a ser entendidos. sw.js v86. Testes: `tests/raciocinio-local.test.mjs`.

**Criar tabelas no aparelho (v0.103.0, sem IA, sem rede, sem cota):** o chat monta tabelas a partir do que a pessoa pede (`shared/tabela-criar.mjs`): colunas ditas na frase ("crie uma tabela com as colunas Item, Valor e Data com 12 linhas"), dados digitados depois de "crie a tabela:" (separador `;`, `,`, `|` ou tab; a 1ª linha é o cabeçalho) e modelos de trabalho (lista de presença, frequência do mês, cronograma semanal, calendário do mês, controle de atendimentos, plano de ação 5W2H, orçamento, comparativo entre A, B e C, tabuada, quadrados/cubos/raízes). Os modelos não trazem nome nem dado de pessoa. Depois de criada, a tabela se ajusta por frases: "mais 5 linhas", "adicione a coluna Telefone", "remova a coluna Data", "renomeie a coluna Item para Produto", "ordene por Valor", "some a coluna Valor" (linha de total), "numere as linhas", "troque linhas por colunas", "título: Compras". Botões: Baixar CSV (`;`, vírgula decimal, BOM para o Excel), Baixar Excel (.xlsx), Copiar (cola no Excel ou no Sheets) e Usar nos gráficos. Limites: 500 linhas, 40 colunas, prévia de 40 linhas no chat (o arquivo traz todas). A resposta é `sensivel`: não entra no histórico. Pedidos sobre o Bolsa Família ("calendário de março do Bolsa Família") e "crie uma tabela" com planilha anexada seguem para os outros atalhos. sw.js v85. Teste: `tests/tabela-criar.test.mjs`.

**Estado do Paulus (pós v0.102.0, sw.js v84):** botão de pulso no cabeçalho (e "estado do Paulus" / "por que está lento" no chat) abre uma tela de diagnóstico: versão e service worker, cache e armazenamento, arquivos mais pesados, tempo de abertura, travamentos, rede e aparelho, sincronização da agenda, cota no aparelho e últimos erros (com texto limpo de endereço, e-mail e número longo), com dicas em linguagem simples e "Copiar relatório". Detalhes em [ESTADO.md](ESTADO.md); teste em `tests/estado.test.mjs`. **Revisão dos apps:** o INTEGRACAO ganhou a seção 1g (roteiro para revisar `worker/apps.mjs` quando um app mudar) e `tests/apps-textos.test.mjs` trava a coerência entre os 6 apps, os mascotes e a documentação; o README não diz mais que o Verbus está sem seção.

**Psicologia no aparelho (v0.102.0):** o chat responde conceitos, autores, abordagens, psicopatologia, avaliação e psicologia social **sem IA, sem rede e sem cota**, a partir dos roteiros `psicologia-*`, `psicopatologia-*`, `psicodiagnostico-*`, `avaliacao-psicologica-*`, `psicometria-*` e `psicossocial-*` e do guia de apoio (`shared/psicologia-local.mjs`; índice gerado por `npm run gerar:psicologia`, que o `pretest` já roda: roteiro novo entra sozinho). Jeitos de usar: "o que é dissonância cognitiva?", "quem foi Vygotsky", "diferença entre TCC e psicanálise", "buscar em psicologia: luto", "temas de psicologia" e "mais" para continuar o tema. Na dúvida (caso concreto, decisão, tema de risco, tarefa, norma do SUAS, assunto fora dos roteiros) devolve nada e a pergunta segue para a IA como antes. Cinco roteiros novos fecham lacunas: depressão, ansiedade, neurose e psicose, mecanismos de defesa (projeção etc.) e heurísticas e vieses. Desligar: `{ semPsicologia: true }`.

**Filmes em cartaz (pós v0.101.0):** no chat, "filmes em cartaz" (ou "o que está passando no cinema") traz a programação dos cinemas de Boa Vista, sem IA: **Cine Super K** (cinesuperk.com), **Cine Araújo · Multiplex Pátio Roraima** (cinearaujo.com.br, com as sessões de hoje que ainda não passaram) e **Cine Yanomax** (Ingresso.com). Uma rota nova do Worker, `POST /cinema` (`worker/cinema.mjs`), lê os três sites de endereço fixo e `shared/cinema.mjs` monta a resposta; o pedido não leva o texto da pessoa. Os sites não têm API: o HTML é lido como a sequência de textos e links da página, então, se um site mudar o layout, ele aparece como "sem sessões" ou "não respondeu" e o chat mostra o link. O Ingresso.com carrega por JavaScript; quando a página diz "Ainda não temos sessões", o chat repete isso. **Depois de publicar, rode `npm run deploy:worker`** (ou deixe o GitHub Actions publicar o Worker): sem isso o chat responde "não consegui buscar os filmes".

**Chat com visual novo (pós v0.101.0):** sua mensagem vira balão à direita; a resposta do Paulus é um painel de vidro com ponto de luz, selo do tipo em pílula, tabelas com cantos redondos, zebra e rolagem lateral, e ações em pílulas. O campo de digitação é uma cápsula única com anexar, câmera e microfone dentro e o botão de enviar redondo (seta). No celular fica em uma linha e, ao digitar, o texto sobe e os atalhos descem. O texto-guia não quebra mais a linha (antes o campo crescia sozinho). Tudo em `console/polimento.css` (bloco "Chat v6"), tema escuro e claro.

**Notícias em cartões, estilo MSN (pós v0.101.0):** "notícias do dia" no chat agora volta com capa grande, grade com foto, veículo e hora, e lista curta de "Mais notícias". A foto vem do próprio feed (`media:content`, `enclosure` ou `<img>` da descrição, só https; sem foto o cartão mostra a inicial do veículo). g1 passa a vir primeiro, por trazer mais fotos. O CSP do console (`img-src`) agora aceita imagens https. O texto em markdown continua em `r.texto` (copiar e histórico).

**Boa Vista no aparelho (v0.101.0, sem IA, sem rede, sem cota):** o chat responde antes da IA perguntas sobre unidades (telefone, horário, endereço, serviços), bairros (equipamentos e territórios), avenidas, pontes, rios, igarapés, praças e a cidade, citando a fonte. Detalhes e limites em [FUNCIONALIDADES.md](FUNCIONALIDADES.md). Desliga com `semBoaVista: true` ou `boaVistaLocal: false`.

**O chat sabe Relatórios locais (pós v0.100.0, sem IA, sem rede, sem cota):** perguntas sobre a janela de Relatórios locais são respondidas no aparelho por `shared/relatorios-guia.mjs`, escrito a partir do código das etapas: passo a passo de cada etapa (1 Famílias Recorrentes, 2 Divisão por técnico, 3 PDF individual, 4 blocos de visita, 5 Abrigos, 6 Rota de visita, 7 Planilhas do MDS, e o PDF das anotações da agenda), limites (5 MB por planilha; 60 PDFs e 80 MB nos abrigos; 30 PDFs e 50 MB na rota), nome do arquivo que sai, o que cada etapa guarda no aparelho, o que fazer quando recusa um PDF ou não acha a tabela, e "qual etapa uso?". Exemplos: "como divido a planilha por técnico?", "qual o limite de PDFs nos abrigos?", "a rota de visita guarda endereço?", "quais etapas tem em relatórios locais?". A resposta traz o botão **Abrir [etapa]** (quem toca é a pessoa); a planilha ou o PDF continuam sendo escolhidos na própria janela e nunca vêm para a conversa. Só responde pergunta ou pedido de ajuda: "abrir relatório de abrigos" segue como antes, e conceito ("o que é o território volante?", "como escrevo um relatório individual do atendimento?") segue para a base e a IA. Com a IA ligada, 8 roteiros `habilidades/paulus-relatorios-*.md` (só `apps: paulus`) dão à IA o mesmo conteúdo. Os números, nomes de arquivo e rótulos de botão têm teste contra o código real das etapas e contra `console/index.html` (`tests/relatorios-guia.test.mjs`); **quando uma etapa mudar, atualize o guia e o roteiro dela e rode `npm test`.**

**Busca local mais esperta (pós v0.100.0, sem IA, sem rede, sem cota):** a busca nas normas, que alimenta o chat no aparelho e o Worker (`shared/busca.mjs`), passou a entender mais falas do dia a dia. **Medição:** `node scripts/avaliar-local.mjs` roda 109 perguntas reais com o(s) documento(s) esperado(s) (`scripts/avaliar-local-casos.json`) e mostra o que ainda falha; o acerto entre as 4 fontes foi de 70,6% para 96,3% (e de 82,9% para 92,7% num conjunto separado de 41 perguntas que não foi usado para ajustar nada). **O que mudou:** (1) *Datas de pagamento com o mês* ("quando cai em dezembro", "pagamento de junho") sobem o Calendário Operacional. (2) *Gírias novas* levam à palavra da norma: cadastro "venceu" ou "passou de 2 anos", usuário que recusa atendimento, apoio matricial/matriciamento, criança no sinal (trabalho infantil), comunidade terapêutica e internação, sinais de alerta de suicídio, "quem financia", "quantas pessoas vivem em". (3) *Pistas de documento* novas: história e fundação de Boa Vista, quantidade de indígenas em Roraima (Censo, não a referência do psicólogo), financiamento (Decreto do FNAS) e entidades/CEBAS (Resoluções do CNAS; pista por prefixo, `doc` terminado em `-`). (4) *Termo âncora menos rígido:* o termo mais raro da pergunta às vezes é um verbo solto ("moram"); o trecho sem ele agora só sai se também pontuar bem abaixo do melhor que o tem (`PISO_SEM_ANCORA`). (5) Trecho que uma pista de documento escolheu como o melhor pode ser "média" com cobertura de raridade de 40% (antes 50%). Testes: `tests/busca-local-qualidade.test.mjs` (trava o piso de acerto). **Limites conhecidos:** assunto que a base não tem continua sem resposta (por exemplo, CEBAS não aparece em nenhum documento da base: falta o documento, não a busca); "o que é acompanhamento familiar no PAIF" ainda traz a NOB/SUAS antes dos guias do PAIF.

**Agenda por período no chat (v0.100.0):** "o que tenho amanhã?", "meus compromissos de sexta", "o que tenho esta semana", "próximos 5 dias", "o que tenho dia 22", "qual meu próximo compromisso" respondem no aparelho, sem IA, juntando compromissos da Agenda (com hora e o que já foi feito), lembretes, contas que vencem no dia e feriados (`periodo` e `agenda` em `console/busca-global.js`). Com a agenda bloqueada, avisa e mostra o resto. Só vale com palavra de agenda ("tenho", "compromisso", "agenda"): "o que é o PAIF amanhã" não é tocado.
**Unidades de Boa Vista no chat (v0.99.0):** o chat acha unidades do diretório sem IA e sem rede (`respostaDeUnidade`, `shared/resposta-local.mjs`, no navegador quando a IA não responde; com a IA ligada o Worker segue com a consulta direta das fichas do Argo, que traz telefone). **Endereço pelo nome:** "onde fica o CRAS Cristiana", "endereço do abrigo feminino", "como chegar no CRAS Nova Cidade". **Lista da categoria:** "onde ficam os CREAS", "onde fica o hospital". **Categoria no bairro:** "tem UBS no Asa Branca", "qual CRAS no bairro Centenário". **Honestidade:** o diretório só tem nome, endereço e bairro; para telefone ou horário o chat diz que não consta, e em "qual CRAS atende o bairro X" avisa que o território de cada CRAS não está no diretório e não escolhe um. **Meus dados:** a busca global entende a fala do dia a dia ("tenho algo sobre o João?", "anotei alguma coisa de recurso", "onde anotei o CRAS", "procure Silva nas minhas anotações"), no aparelho. Nome que o diretório não tem, conselho tutelar (tem consulta própria), caso concreto e outra cidade seguem o fluxo de antes.
**Limite de categorias no chat (v0.98.0):** dá para pedir "gráfico de barras de Departamento só os 5 maiores" ou "os 3 menores" e, no último gráfico, "agora top 5", "agora só 4 categorias" e "agora mostre todas as categorias". Vale em barras, colunas e pizza, junto com a ordem (maiores = do maior ao menor; menores = do menor ao maior), no aparelho e sem IA (`maximo=N` na cláusula de aparência, `shared/grafico-aparencia.mjs` e `shared/grafico-chat.mjs`). Perguntas comuns como "quais os 3 maiores municípios?" não são tocadas.
**Central de Gráficos no chat (v0.97.0):** o chat passou a ter as habilidades do painel de Gráficos, no aparelho, sem IA, sem rede e sem cota (`shared/grafico-chat.mjs`, `console/ferramentas.js`). **Aparência em português:** "em tons quentes", "para daltônicos", "em escala de cinza", "tema escuro", "alto contraste", "barras deitadas", "do maior para o menor", "mostrando os valores", "sem legenda", "eixo de 0 a 100" e "tamanho grande" viram a cláusula `com aparência (...)` que o motor já entendia. **Ajustar o último gráfico:** "agora em tons frios", "deixe horizontal", "volte ao padrão" refazem o gráfico anterior (ou o panorama inteiro). **Panorama e resumo:** "panorama da tabela" desenha um gráfico por coluna que serve (até 12, sem colunas que identificam pessoas) e "quais colunas servem para gráfico?" resume a tabela. **Barra de ações** embaixo de cada gráfico: SVG, PNG, PNG em alta resolução, CSV, copiar, ampliar, relatório em PDF, receita e aparência. **Comandos escritos:** "baixar em png", "adicionar ao relatório", "gerar relatório em pdf com título ...", "salvar receita X", "usar receita X", "minhas receitas". O relatório e as receitas são os mesmos do painel. Limites: o panorama não baixa um arquivo só (use os botões de cada gráfico); a receita do chat guarda o pedido pronto, nunca os dados da tabela.

**Guia do app no chat e tema por comando (v0.96.0):** o chat passou a conhecer o próprio console e a responder no aparelho, sem IA, sem rede e sem cota: "o que você faz no aplicativo?", "quais abas o app tem?", "o que posso pedir pelo chat?" e "como uso a aba despesas?" (o guia de cada aba traz exemplos de pedidos que funcionam de verdade e um botão para abrir a aba, que só abre quando a pessoa toca). O texto mora em `shared/guia-app.mjs` e só lista as abas que o console registrou; pergunta de conceito ("como funciona o mapa de Roraima?") continua indo para a base e para a IA. Novos comandos de chat: "tema escuro", "tema claro" e "tema automático" (igual ao painel Aparência). O Worker passou a incluir no prompt do Console as abas e os comandos reais (`guiaContextoDaIA`), para a IA explicar o app sem inventar comando. Testes em `tests/guia-app.test.mjs`. Corrigida a contagem de habilidades do README (889). Correções no console: o botão Copiar só diz "Copiado" quando o navegador confirma (senão avisa) e o microfone avisa quando não consegue ligar; o guia não responde mais a frases sobre outro assunto que só citam o nome de uma aba.

**Resolução em dois tempos de matemática e lógica (v0.95.0):** questão de matemática ou de lógica agora é resolvida duas vezes, por caminhos e modelos diferentes, antes de a resposta ser escrita. O programa compara as respostas; se divergirem, uma terceira conferência decide; se nem ela fecha, a resposta diz que não fechou, em vez de chutar. Os passos que só raciocinam (esqueleto de análise, auditoria, resolução e conferência) passaram a usar `gpt-oss-120b` e `gpt-oss-20b`, com o Llama 70B e depois o 8B como reserva. Custa 2 a 3 chamadas a mais por questão; `RESOLUCAO` e `CONFERENCIA_RESOLUCAO` em `"desligado"` voltam ao comportamento anterior, e `MODELO_RACIOCINIO`/`MODELO_CONFERENCIA` trocam os modelos. Detalhes em [ARQUITETURA](ARQUITETURA.md). Teste: `tests/resolver.test.mjs`.

**Chat com todas as habilidades da aba Buscar pessoa ou curso (dez/2026):** o que a aba faz agora também se faz conversando, tudo no aparelho, sem IA, sem rede e fora do histórico. (1) As planilhas lidas na aba (cadastro do CAS e Relatório de Repercussão, vários arquivos) valem no chat sem anexar nada, e as que o chat leu ao anexar passam a valer na aba se ela estiver vazia. (2) Toda resposta de ficha, curso ou lista traz nomes clicáveis (família, cursos, participantes, resultados), **⤓ PDF**, **⤓ planilha (.xlsx)**, **⤓ .csv**, copiar texto e **Abrir na aba Buscar**, com as mesmas opções da aba (ficha completa, CPF e documentos, telefone e contato). (3) Escrever "baixar em pdf", "gerar planilha sem cpf" ou "exportar csv sem telefone" logo depois de uma busca baixa aquele resultado (as opções escritas valem só para aquele arquivo). (4) A lista do arquivo traz todos os resultados (até 5.000); o texto mostra 15. Código: `shared/busca-chat.mjs` (`buscaChatResponderIndice`, `buscaChatBaixarPedido`, campo `cadastro` da resposta), `console/ferramentas.js` (`buscaBarra`, `buscaBaixarTexto`), `console/console.js`, `client/paulus.mjs` (`cadastroIndice`). Testes: `tests/busca-chat.test.mjs`.

**Busca de pessoa e dado no chat (dez/2026):** com o cadastro do CAS anexado (`.xlsx`/`.xls`/`.ods`, um ou vários arquivos), o chat acha pessoa, curso e dado por texto (`maria silva`, `ficha de ...`, `telefone da ...`, `cpf ...`, `curso balé`, `quem mora no bairro ...`) e responde ali mesmo, no aparelho, sem IA, rede nem cota; a resposta é sensível e não vai ao histórico. Antes, `buscar no cadastro maria` só abria a aba Buscar das Gráficos; agora, com planilha em uso, responde no chat (sem nome, continua abrindo a aba, onde se baixa PDF/.xlsx/.csv). `shared/busca-chat.mjs` (+ `tests/busca-chat.test.mjs`), ligado em `client/paulus.mjs`; `console/docs.js` guarda as abas de cada arquivo quando vêm vários; `consulta-tabela` entende "buscar/procurar/pesquisar" no infinitivo. Veja [docs/BUSCA-CADASTRO.md](BUSCA-CADASTRO.md).

**Cinemática de membro superior e AFC (v0.94.0):** dois módulos novos calculam no aparelho, sem IA, rede nem cota, sobre a base anexada. (1) `shared/est-cinematica.mjs`: log de realidade virtual do Meta Quest (jogos Box and Block e Handball, do RehabImmersive-Kinematic-Analysis, SIMPAC-2026-64). Peça "cinemática da sessão" (ou "cinemática do segundo 10 ao 40"): por mão, caminho percorrido, velocidade média e máxima, picos de velocidade (NVP), tortuosidade local, amplitudes e volume funcional (ROM), deslocamento da cabeça e compensação (cabeça ÷ mão), comparação esquerda × direita no bimanual e contagem de agarres. Diferença do painel original: quadros com a mão perdida (x = y = 0 exatos ou HandDetected falso) são descartados e nenhum passo liga quadros não vizinhos. Conferido contra uma implementação independente em Python do algoritmo original. Limites: ROM é a caixa envolvente (produto das amplitudes), não o casco convexo; não há valores de referência clínicos. (2) `shared/est-afc.mjs`: análise fatorial confirmatória por máxima verossimilhança ("AFC com f1 = q1 + q2 + q3; f2 = q4 + q5 + q6"): χ², CFI, TLI, RMSEA com IC 90%, SRMR, cargas padronizadas, correlação entre fatores, alfa e ômega; e distância de Hellinger entre colunas, por grupo (real × sintético) ou entre contagens digitadas. Conferido contra o scipy. Limite: correlações de Pearson (itens ordinais pedem DWLS/policóricas).

**Cartão de abertura melhorado (v0.94.0):** o cartão "🔔 Notificação" que abre ao entrar no app agora mostra, além da semana, as contas da aba Despesas que vencem hoje ou amanhã (e quantas estão em atraso, sem valores) e o tempo do dia em Boa Vista; a frase de abertura passou a dizer o que pede atenção ("2 anotações abertas hoje · 1 atrasada · 1 conta vence até amanhã") em vez de um texto fixo, e avisa quando a agenda está trancada. Some sozinho o que não tiver dados (sem Despesas ou sem previsão). Depois: cada anotação de hoje tem um botão ✓ para concluir direto no cartão, a frase diz a **próxima anotação com horário** ("próxima às 14:00: Visita...") e os **lembretes do chat** que ainda tocam hoje aparecem numa linha própria. Por fim, as **anotações atrasadas** (até 3, as mais antigas) aparecem com data e ✓ para concluir, e o botão **Mover atrasadas para hoje** usa o mesmo fluxo da agenda (com confirmação). **Visual:** fundo com brilho, relógio com halo, título em degradê, cartões de cantos arredondados com faixa de destaque (ciano para o dia, roxo para contas e tempo), dias da semana e botões com estados de toque, barra de progresso em degradê verde, entrada em sequência das seções e pontinho pulsante na etiqueta; respeita "reduzir movimento" e o tema claro. `console/agenda.js`.

**Abas por nome (v0.59.1):** dá para abrir as abas só digitando o nome, sem verbo: "apartamento", "despesas", "gráficos", "pdf", "mapa", "relatórios", "agenda", "notas"/"compras", "cota", "clima", "tema". Também funciona com "abrir", "por favor" e "a/o". Só vale se a frase inteira for o nome: "como funciona o mapa de Roraima?" continua indo para a IA. "Gráficos" sem tabela anexada abre o painel de Gráficos; com tabela anexada continua mostrando o menu de gráficos possíveis. Código: ações `painel-*` com `nome: true` em `console/console.js` e `console/ferramentas.js`; teste: `tests/abrir-abas-por-nome.test.mjs`.

**Uso vira melhoria (v0.65.0):** (1) o console tem `/lacunas` ("o que escrever a seguir"), a fila de assuntos de perguntas que terminaram sem resposta ou com 👎, e `/faltou <assunto>` para anotar à mão; só ficam palavras soltas do assunto (nunca a pergunta) e só neste aparelho. (2) Cada citação mostra a data de vigência da regra (`vigencia:` no documento ou por seção; [CONHECIMENTO.md](CONHECIMENTO.md)). (3) O job semanal `vigiar` confere os valores do Bolsa Família e as portarias do MDS e abre uma issue quando algo muda ([VIGILANCIA.md](VIGILANCIA.md)).

**Desenhos do trabalho no CRAS (v0.64.0):** quatro tipos novos desenhados no aparelho, sem IA, rede nem cota: árvore de problemas, linha da vida, roda da vida (radar, com comparação de dois momentos) e matriz GUT (G × U × T ordenada); `shared/desenho-trabalho.mjs`. Além do JSON, entendem pedido em frase ("faça uma roda da vida: Saúde 7; Lazer 3; Família 8"), e o **ecomapa** também passou a sair em frase ("faça um ecomapa da família Silva: Escola - forte; UBS - fraco; Vizinhos - conflito"). Só desenha o que foi informado. Roteiro `desenho-instrumentos-cras`; testes em `tests/desenho-trabalho.test.mjs`.

**Continuidade da conversa (v0.59.0):** o Paulus repetia a resposta anterior quando a pergunta era outra. Causa: `ehSeguimento` (`shared/pedido.mjs`) tratava como "seguimento" qualquer pergunta com até 3 palavras de assunto ("quem é Freud", "escala Beck", "como emitir CPF"), então a busca misturava a pergunta antiga e a IA respondia o assunto velho. Agora a mensagem curta só herda o assunto quando é pedaço de conversa ("e o horário?", "para adolescente", "isso vale para ele?", "qual o prazo?"); se traz assunto próprio, é pergunta nova. Também: (1) o prompt ganhou a regra "a pergunta atual manda" (assunto outro = responder só o novo, sem reaproveitar frases, números ou fontes da resposta anterior) e "não invente sentido" (nada de atribuir caso, motivo ou intenção que a pessoa não escreveu; fragmento sem sentido = pedir a frase); (2) respostas antigas do histórico vão curtas ao modelo (500 caracteres; só a última vai grande), para ele não se ancorar nelas; (3) pedido de TEXTO que só menciona algo visual ("faça um convite para a reunião", "resumo da imagem", "relatório do gráfico") não vira mais desenho SVG. Teste: `tests/continuidade-conversa.test.mjs`. Obs.: `tests/argo-cards.test.mjs` passou na conferência de 08/12/2026 (suíte inteira sem falha).

**PDF → Word e Word → PDF na Central de PDF do console (v0.52.0), no aparelho:** o grupo **Converter** ganhou **PDF → Word** (gera um .docx editável com o texto, títulos, recuos e colunas reconstruídos pela posição; PDF escaneado passa por OCR) e **Word → PDF** (lê parágrafos, negrito/itálico, listas, tabelas e imagens PNG/JPG). A Central agora aceita arquivos **.docx** ao anexar ou arrastar, e sugere a conversão certa. O arquivo não sai do aparelho; as imagens JPEG (tons de cinza ou RGB) vão para o Word no fim do texto da página onde estavam, sem a posição exata; desenhos, linhas de tabela e imagens de outro formato ou CMYK não vão (o aviso diz quantas ficaram de fora), e o Word → PDF usa a fonte Helvetica. Teste das imagens: `tests/pdf-word-imagens.test.mjs`. Teste: `tests/pdf-word-central.test.mjs`.

**Reduzir tamanho com tamanho-alvo (v0.51.0):** o painel Reduzir tamanho da Central de PDF ganhou o campo **Tamanho-alvo em MB (opcional)**; no chat vale "comprimir o pdf até 2 MB". Com meta, o Paulus primeiro limpa e reorganiza o arquivo (texto intacto) e, se já coube, para. Se não coube e o nível é "páginas viram imagem", testa uma escada de 6 qualidades em sequência (escala 1,6/qual. 0,75 até 0,7/0,3) e entrega a **melhor que cabe**; se nem a mais baixa chega, entrega a menor versão e avisa, sugerindo dividir por tamanho. No nível que mantém o texto o Paulus nunca converte em imagem em silêncio: diz que não coube e como prosseguir. Arquivo que já cabe não é mexido. Sem meta, tudo igual a antes. Código: `MAIS_ESCADA_COMPRESSAO` e `comprimirPdf` em `shared/pdf-mais.mjs`, campo `alvo` e montador `comprimir` em `shared/pdf-central-local.mjs`; teste: `tests/pdf-comprimir-alvo.test.mjs`. A barra de progresso do painel acompanha as tentativas (`deps.progresso(texto, feito, total)`; o 5º argumento de `Paulus.pdf.centralLocal.executar` chega ao motor).

**Miniaturas das páginas e tarja manual, no aparelho (v0.50.0):** (1) **Escolher nas miniaturas**: todo campo de páginas da Central de PDF (extrair, remover, girar, numerar...) ganhou um botão que mostra as páginas em miniatura; clicar marca a página e o campo é preenchido sozinho ("1 a 3, 5"); o que já estava digitado vem marcado. (2) **Organizar com miniaturas** (grupo Organizar páginas): ◀ ▶ mudam a ordem, ↻ gira 90°, ✕ tira (↺ desfaz), "Voltar ao original"; tudo vira uma só operação (girar e depois extrair na ordem final). Limite de 300 páginas na tela. (3) **Tarjar desenhando** (grupo Privacidade): arraste o dedo ou o mouse sobre a página para cobrir assinatura, foto ou nome escrito à mão; só as páginas com área viram imagem (o texto de baixo é apagado de verdade), as outras seguem iguais; desfazer a última, limpar a página, ir para qualquer página. As áreas são guardadas em fração da página (`tarjasFracao`), então valem em qualquer tamanho de tela. PDF com senha avisa para usar Remover senha antes. As miniaturas são desenhadas uma a uma e os links de imagem são liberados ao trocar de ferramenta ou de arquivo. Achado: no motor, encadear `remover` e depois `ordem` copiava páginas erradas (cache de páginas do pdf-lib); a tela de organizar contorna usando uma única `extrair` na ordem final. Código: `pdfCentralMiniaturas` e `tarjasFracao` em `client/paulus.mjs` (`Paulus.pdf.centralLocal.miniaturas`), `tarjarAreasPdf` em `shared/pdf-mais.mjs`, montadores `organizar` e `tarjarManual` em `shared/pdf-central-local.mjs`, telas `pdfSeletorPaginas`, `pdfOrganizar` e `pdfTarja` em `console/ferramentas.js` e `ferramentas.css`; teste: `tests/pdf-miniaturas.test.mjs`. **Tarja pelo teclado:** a área de tarja recebe foco; setas movem o retângulo (1%; Ctrl ou ⌘ 5%), Shift+setas mudam largura e altura, Enter tarja, Esc cancela e Delete desfaz a última (`tarjaPorTecla` em `shared/pdf-central-local.mjs`; teste `tests/pdf-tarja-teclado.test.mjs`). Ainda não há: reordenar arrastando (usa botões) e miniaturas para PDF com senha.

**Remover senha de PDF, no aparelho (v0.49.0):** anexe o PDF e peça "remover a senha do pdf" (ou use o botão **Remover senha**, grupo Privacidade, na Central de PDF). O Paulus mostra um campo local para a senha de abrir (nunca no chat), o pdf.js abre o arquivo com ela e o pdf-lib monta uma cópia `-sem-senha.pdf` em que cada página é imagem com o texto invisível por cima (dá para buscar e copiar). Só funciona com a senha certa: não adivinha nem quebra senha; senha errada ou em branco num PDF protegido só pede a senha de novo e não gera arquivo. PDF que abre mas trava copiar ou imprimir funciona com o campo em branco. Limites: até 5 PDFs por vez, 120 páginas por arquivo e 150 MB no total (cada página vira imagem e pesa no celular); a cópia pode ficar maior e **perde formulários preenchíveis e links**; PDF escaneado continua sem texto (peça "fazer OCR" na cópia). **Fora do console**, o pedido segue encaminhado à Central de PDF do Argo, porque só o console tem o campo local de senha. **PDF → Word e Word → PDF continuam só no Argo** (faltam biblioteca de .docx e o embutir do PDF original); **assinatura digital com certificado (ICP-Brasil, gov.br) segue como recusa**, pois não é viável no navegador sem serviço externo (o app só coloca a imagem da assinatura). Código: `removerSenhaPdfLocal` em `shared/pdf.mjs`, ponte do pdf.js em `pdfAbrirComSenha`/`pdfRemoverSenha` (`Paulus.pdf.removerSenha`) em `client/paulus.mjs`, botão `semsenha` (via `senha-abrir`) em `shared/pdf-central-local.mjs`, formulário em `console/console.js` e `console/ferramentas.js`; roteiros atualizados: `pdf-central-remover-senha`, `pdf-central-qual-ferramenta`, `pdf-central-pdf-word`, `pdf-central-word-como`, `pdf-central-visao-geral`, `pdf-oficina-no-aparelho`; teste: `tests/pdf-remover-senha.test.mjs`.

**Central de PDF — preencher formulário, imagem/assinatura, texto → PDF, ZIP, arrastar e soltar e OCR em português (v0.48.0), no aparelho:** (1) **Preencher o formulário** (grupo Formulários): a tela lê os campos do 1º PDF e mostra cada um (texto, caixa de marcar, lista, escolha única) já com o valor atual; só o que você mudar é gravado, campo de texto em branco não apaga o que já estava, e dá para travar no fim; os nomes são casados pelo nome exato do campo (dois campos parecidos como "Nome (1)" e "Nome 1" não se confundem); com vários PDFs usa o primeiro. (2) **Colocar imagem ou assinatura** (grupo Numerar e marcar): anexe o PDF e uma foto JPG/PNG juntos; escolha páginas (vazio = última, "todas", "1 a 3"), posição e tamanho. É só uma imagem, sem validade de assinatura digital. (3) **Texto → PDF** (grupo Converter): escreva ou cole o texto e receba um PDF A4, sem precisar anexar arquivo; aspas curvas, travessão, reticências, marcador e euro, que vêm de texto colado do Word, passam a sair certos (antes viravam "?"). (4) **Baixar tudo (.zip)** no resultado sempre que a ferramenta gera mais de um arquivo (dividir, PDF → imagens, extrair fotos...), com nomes sem repetição (`jszip.min.js`, o mesmo dos relatórios). (5) **Arrastar e soltar** arquivos sobre a Central de PDF (só PDF e fotos entram, o resto é avisado) e sobre o painel de Gráficos (só a primeira tabela). (6) **OCR em português**: `vendor/tesseract/lang/por.traineddata.gz` (pacote npm `@tesseract.js-data/por`, modelo `best_int`); o carregador já preferia o português, então o OCR da Central e a leitura de folhas da Rota de Visita passam a usá-lo sozinhos. Em teste real no navegador, texto de CRAS saiu com 0 erros de caractere contra 17 do inglês. Código: `descreverCamposPdf` em `shared/pdf.mjs`, catálogo e montadores em `shared/pdf-central-local.mjs`, `pdfCentralCampos` em `client/paulus.mjs` (`Paulus.pdf.centralLocal.campos`), tela em `console/ferramentas.js` e `ferramentas.css`; teste: `tests/pdf-central-ligacoes.test.mjs`. Limites: a tela de preencher não mostra botões nem campos de assinatura do PDF; campo de texto não pode ser esvaziado por ela (use "Escrever um texto" ou refaça o campo); o ZIP é montado na memória do aparelho (arquivos muito grandes podem pesar no celular).

**PDF — quatro ferramentas novas (v0.47.0), no aparelho:** (1) **Numeração Bates**: prefixo + número com zeros em toda página ("numerar com Bates, prefixo \"PROC-2026-\", a partir de 15, 5 dígitos"). (2) **Papel timbrado**: a 1ª página do primeiro PDF vira fundo (ou carimbo por cima) das páginas do segundo, em todas ou só na primeira. (3) **Dividir cada página ao meio**: digitalização de duas páginas por folha, na ordem de leitura, com tratamento de página girada. (4) **Criar marcadores** (índice do leitor de PDF): escritos por você ("Introdução 1; Capítulo 1: 3") ou automáticos pelos títulos em letra maior, ignorando cabeçalho que se repete. Estão na Central de PDF (grupos Numerar e marcar / Organizar) e por texto. Código: `shared/pdf-mais.mjs` (`numerarBates`, `papelTimbrado`, `dividirPaginasAoMeio`, `criarMarcadores`); teste: `tests/pdf-extras.test.mjs`. Limites: criar marcadores troca os que já existiam; o papel timbrado não mantém links e campos do documento; títulos automáticos podem sobrar ou faltar.

**OCR de PDF escaneado, no aparelho (v0.46.0):** peça "fazer OCR" (ou "tornar o PDF pesquisável") com o PDF anexado e o Paulus lê as páginas sem texto com o tesseract.js de `vendor/tesseract`, sem enviar nada à IA ou à rede, e devolve uma **cópia pesquisável** (mesma aparência, texto numa camada invisível) e um **.txt**. Não precisa pedir OCR antes: "extrair o texto", "buscar", "resumir", "contar palavras", "listar datas/CPF", "tabela para CSV", "destacar" e **"tarjar"** passam a funcionar em PDF escaneado e avisam que houve OCR. Limites: 30 páginas por pedido, página girada no arquivo fica de fora, letra manuscrita rende mal, e o OCR erra letras e números (na tarja, olhe cada página antes de enviar). Conferir, acessibilidade, informações e comparar **não** rodam OCR. O leitor só carrega quando o pedido lê texto e o PDF tem página sem texto. Código: `shared/pdf-mais.mjs` (`ocrPdf`, `lerPaginasComTexto`, `palavrasDoTesseract`) e `client/paulus.mjs` (`pdfCarregarOcr`, `cfg.ocrUrl`); teste: `tests/pdf-ocr.test.mjs`. Idioma: português (`por`), com o inglês como reserva (veja `vendor/tesseract/lang/LEIA-ME`). Roteiros novos/atualizados: `pdf-escaneado-ocr`, `pdf-oficina-no-aparelho`.

**Mapa e rotas — acabamento e OCR:** (1) corrigido o erro "Faltam os dados de idioma do OCR… HTTP 404": `vendor/tesseract/lang` tinha uma *pasta* `eng.traineddata/` e um `por.traineddata` vazio, e o app procura o *arquivo* `eng.traineddata.gz`; agora o `.gz` está lá (teste `tests/ocr-idioma.test.mjs` impede a regressão) e o OCR também aceita o idioma sem compactar. O `por.traineddata.gz` (acentos melhores) já está na pasta desde a v0.48.0. (2) Erro de OCR ficou curto e acionável (o detalhe técnico vai só ao console); numa lista de arquivos, as folhas em imagem que o OCR não leu são avisadas e as demais seguem. (3) Avisos e erros aparecem logo abaixo da busca (fixos no painel) e são lidos por leitores de tela (`role="alert"`). (4) Mapa offline desenhado com rótulos que não se sobrepõem (ruas, locais, números e bairros dividem a mesma lista de caixas; bairros abreviados de longe: LOT., CJ.). (5) Download do mapa: porcentagem grande, "Etapa X de Y", tempo restante estimado, tela acesa (Wake Lock) e aviso antes de fechar a aba. (6) Painel: ícones de traço no lugar de emojis/símbolos soltos, seção "Várias visitas de uma vez", explicação da caixa "Ler também o nome" em letra menor.

**Análise de dados ampliada (v0.45.0):** o Paulus calcula no aparelho, sem IA e sem cota, mais seis análises sobre a base anexada (`shared/est-spss2.mjs`): explorar (quartis, limites do boxplot e casos atípicos), Fisher exato com razão de chances, risco relativo, sensibilidade e especificidade, correlação parcial, tau-b de Kendall, regressão hierárquica (blocos, ΔR²), k-médias (com silhueta) e padrão de dados ausentes; sem base, calcula tamanho de amostra e poder (dois grupos, correlação, duas proporções, margem de erro com população finita) e tabela 2×2 digitada ("fisher 12 5 3 9"). Os resultados conferem com scipy, statsmodels e scikit-learn (`tests/est-spss2.test.mjs`). Também entram 27 roteiros `habilidades/analise-dados-*.md` (pressupostos, comparações múltiplas, outliers, dados ausentes, diagnóstico de regressão, contagem/ordinal/multinomial, mediação e moderação, bootstrap e permutação, modelos mistos, cluster, sobrevivência, epidemiologia, causalidade e delineamentos, caso único e mudança confiável, análise qualitativa e de texto, redes, bayesiana, meta-análise, amostragem e ponderação, SQL, qualidade e reprodutibilidade, séries e previsão, análise espacial, concordância entre avaliadores, cálculo de amostra e o cardápio do que o Paulus calcula). Teste: `tests/analise-dados-ampla.test.mjs`.

**Mascote com personalidade (v0.44.0):** o rosto animado do console (`criarNucleo`, em `console/console.js`) ganhou humor passageiro (alegre: olhos de sorriso e cabeça inclinada; curioso: olha para cima, pupila grande), reações ao tipo de resposta (lógica, conta, análise de dados, bloqueio de dado pessoal; nunca em socorro nem erro), festa ao tocar em "Útil", boas-vindas ao voltar depois de 10 minutos, brincadeira com toques repetidos e dicas ocasionais com o app parado (no máximo uma a cada 7 minutos, só com a caixa de texto vazia). **Segurar o dedo no rosto por 0,7 s liga ou desliga as dicas.** Tudo é visual e de texto; respeita "reduzir movimento" e o modo foco. Teste: `tests/mascote-paulus.test.mjs`.

**Lógica (v0.44.0):** `shared/logica.mjs` resolve no aparelho, sem IA, rede ou cota: tabela-verdade, tautologia/contradição, equivalência, validade de argumento (com contraexemplo e forma: modus ponens, modus tollens, silogismo, falácias), negação (De Morgan e "todo/algum/nenhum"), contrapositiva, recíproca e inversa, simplificação (Quine-McCluskey, FND/FNC), silogismo categórico (Venn, modo e figura) e puzzles de quem mente. Aceita símbolos ou frases em português. Tudo é conferido por enumeração. Roteiros para a IA: `habilidades/logica-*.md`; guia: `knowledge/documentos/logica-guia-apoio.md`. Testes: `tests/logica.test.mjs`.

**Cálculos avançados (v0.43.0):** `shared/calculo-avancado.mjs` resolve no aparelho, sem IA, rede ou cota: estatísticas descritivas, correlação (Pearson/Spearman), regressão e tendência com previsão, teste t (Welch, Student, pareado, uma amostra), ANOVA, qui-quadrado (independência, aderência, Yates, Fisher), teste z de proporções, ICs (média, Wilson, Clopper-Pearson), p-valor e valor crítico (z, t, χ², F), normal (áreas, percentil, QI, escore T), binomial, Poisson, tamanho de amostra e poder, sensibilidade/especificidade/VPP, RR, odds ratio, incidência, Spearman-Brown, EPM, mudança confiável (Jacobson-Truax), alfa de Cronbach, d de Cohen, outliers, tabela de frequência, média móvel, Gini, Price/SAC, VPL, TIR, CAGR e vetores. Valores conferidos com scipy. Fica fora (por não haver tabela oficial conferida): INSS/IRRF/rescisão. Testes: `tests/calculo-avancado.test.mjs`.

**Consulta de dados em tabelas (v0.42.0):** anexe CSV, TSV, XLSX ou ODS e peça um dado, como "telefone de Maria Souza", "mostre a linha 5", "quantos moram no Centro", "soma da renda no Centro" ou "maior renda". O Paulus acha a linha pelo valor citado, entrega o dado e mostra de qual linha veio, tudo no navegador, sem IA, sem rede e sem cota. Mantém todas as colunas (inclusive nome e NIS) para poder achar a pessoa, então a resposta não vai ao histórico. Detalhes e exemplos em [docs/DOCUMENTOS.md](DOCUMENTOS.md#consultar-um-dado-da-tabela). Testes: `tests/consulta-tabela.test.mjs`.

**Revisão geral (v0.41.1):** `console/agenda.js` tinha duas funções `standalone()` no mesmo escopo (a segunda anulava a primeira e o app instalado ainda tentava entrar em tela cheia); a primeira virou `appInstalada()`. O build agora também impressiona na `versao.json` os arquivos do mapa e `agenda-mds.js`. Removidos duplicados: `vendor/xlsx-js-style/xlsx.bundle` (igual ao `.js`) e `.github/workflows/pages` (igual ao `pages.yml`). Pendente: trocar `vendor/tesseract/lang/por.traineddata` (1 byte) por `por.traineddata.gz` real.

**Corretor com dicionário de português (v0.41.0):** o dicionário do Verbus (Hunspell com o pt-BR do LibreOffice/VERO) agora também confere os textos do Paulus. Ao pedir "corrija a ortografia e a gramática:" com o texto depois dos dois-pontos, o console aplica as regras de erros comuns e, em seguida, confere cada palavra no dicionário: lista as que não existem, oferece sugestões (acento e cedilha já vêm marcados), deixa marcar "Está certa" para guardar a palavra no aparelho e entrega o texto final para copiar. Tudo roda num Web Worker neste aparelho, sem IA, sem rede depois da primeira carga (cerca de 6 MB, guardados para uso offline) e sem enviar o texto a servidor. Arquivos: `vendor/spell/` (dicionário e licenças), `shared/ortografia.mjs`, `console/ortografia.js`. Não pega troca entre palavras que existem (mas/mais); isso continua com a habilidade de revisão.

**Relatórios locais (v0.40.0):** a expansão gradual das capacidades do Anona gera **Famílias Recorrentes**, divide alfabeticamente as famílias do **Território Volante** pelos três técnicos e cria **Relatórios Individuais em PDF** a partir dessa divisão, mantendo juntos os integrantes da mesma família. O PDF pode agora organizar os registos pelos blocos de visita de Boa Vista e sugerir uma sequência local por bairro, rua e número. É uma aproximação textual — sem mapa, trânsito ou cálculo de distância — e deve ser conferida e ajustada. Os ficheiros são preparados no navegador, sem enviar planilhas à conversa, à rede ou à IA e sem gastar cota. Aceita XLSX, XLS e CSV até 5 MB por ficheiro. A união especializada de PDFs continua numa etapa futura. Instruções e limites: [docs/RELATORIOS-LOCAIS.md](RELATORIOS-LOCAIS.md).


**Console estilo J.A.R.V.I.S. (design):** o console (`console/index.html` + `console/console.js`) foi redesenhado: núcleo em arco no cabeçalho com o rosto do Paulus, que muda de cor e ritmo conforme o estado (em espera, pensando, ouvindo, falando, falha); fundo HUD discreto; mensagens em painéis de vidro com etiqueta do tipo de resposta (IA, NORMA, CÁLCULO · NO APARELHO, SOCORRO em vermelho...); indicador de "pensando" e cursor de digitação; entrada tipo terminal; boas-vindas com saudação pela hora; sequência de boot (uma vez por sessão); em tela larga, trilhos laterais com **telemetria real** (tempo de sessão, mensagens, respostas no aparelho × via IA, tempo da última resposta, versão publicada). **v2 (mais Jarvis):** respostas que "se materializam" (varredura holográfica, cintilação, número `#001` e rótulo que se decifra); a pergunta aparece como `COMANDO` / `COMANDO DE VOZ`; respostas locais (norma, revisão, idioma) também são digitadas; núcleo com radar giratório, satélite com rastro e anéis finos; anéis e régua de HUD ao fundo; **legenda grande** do que você está dizendo (ditado e modo voz); **modo voz com núcleo grande** no centro e só a última troca na tela; painel **Última resposta** (tipo, origem, tempo, fontes reais); entrada em colchetes. Sem fonte externa, sem `innerHTML`, respeita `prefers-reduced-motion`. A lógica da IA não mudou.

**O que faz:** responde dúvidas de uso e do SUAS, abre telas, busca coisas dentro do app, cita a norma de onde tirou a resposta (artigo e documento) e **sabe fazer tarefas do trabalho** (habilidades): escrever registro, relatório e ofício, montar PAF, preparar visita, grupo e discussão de caso.

**Nome e CPF lidos só no aparelho (v0.34.0):** a pessoa pode escrever "Maria Souza, CPF 123.456.789-09, faltou" e perguntar normalmente. O aparelho troca o nome e o CPF por marcadores (`PESSOA_1`, `CPF_1`) antes de enviar; a IA só vê os marcadores e a resposta volta com os dados reais refeitos na tela (`shared/pseudonimo.mjs`). Os dados reais ficam só na memória da aba, não vão ao histórico enviado, à memória de respostas nem à rede. Também confere os dígitos verificadores do CPF no aparelho. Telefone, e-mail, endereço e RG/NIS continuam bloqueados. Limite: só troca o nome que algum padrão reconhece. Testes: `tests/pseudonimo.test.mjs`.

**Gráficos locais de tabelas (v0.35.0):** anexe CSV, TSV ou XLSX e peça barras, linhas, pizza, histograma ou dispersão. O Paulus processa os dados e desenha um SVG no navegador, com botão para descarregar; não chama a IA, não usa rede nem grava a tabela, poupando cota. Para Excel lê a primeira folha. A tabela permanece local durante esta operação; consulte [docs/DOCUMENTOS.md](DOCUMENTOS.md#tabelas-e-graficos-no-aparelho) para exemplos e limites. Testes: `tests/grafico.test.mjs`.

**Tabelas agrupadas no aparelho:** com uma tabela anexada, peça “contagem por bairro”, “média de valor por sexo”, “tabela cruzada de bairro por sexo com percentual da linha”, “atendimentos por mês”, “agrupar idade em faixas de 10”, “soma de valor por bairro onde idade >= 60” ou “top 5 bairros”. Agrupa por uma ou duas colunas (datas por dia, semana, mês, trimestre, semestre, ano ou dia da semana), com contagem, soma, média, mediana, mínimo, máximo e resumo, filtros, percentuais e botão para baixar CSV. Tudo é calculado no aparelho, sem IA e sem rede. Testes: `tests/tabela-agrupar.test.mjs`.

**Botões "Central de PDF" e "Gráficos" no cabeçalho do console (`console/ferramentas.js` + `ferramentas.css`):** dois ícones novos ao lado de Relatórios e Mapa (no celular ficam no menu ⋯). O de PDF abre a Central de PDF: escolhe os arquivos (ou usa os anexos da conversa), mostra sugestões para o arquivo, busca e agrupa as 61 ferramentas, monta o formulário de cada uma, roda no aparelho, mostra o resultado na conversa e deixa usar o PDF gerado como entrada do próximo passo; proteger com senha abre o campo local na conversa. O de Gráficos escolhe a tabela, sugere as colunas do cabeçalho, oferece 57 tipos de gráfico em 5 grupos (comparar, partes de um todo, distribuição, relação entre números, tempo), com título e meta opcionais, ajustes (filtro, top N, faixas, período, métrica, percentual, coluna C e aba do Excel) e aviso do motivo quando uma coluna não serve para o tipo (pessoa, não numérica, sem data); o gráfico aparece numa prévia dentro do painel, com botões para baixar SVG, PNG e CSV (BOM para o Excel) ou enviar para a conversa, "Ver gráficos possíveis" e um campo livre; o desenho continua no aparelho, sem IA e sem rede. Também abrem por texto: "central de pdf" e "painel de gráficos". Testes: `tests/ferramentas-ui.test.mjs`.

**Mapa de Boa Vista (bairros) (v0.55.0)** (grupo Partes de um todo; também por texto: "mapa de Boa Vista de contagem por bairro", "mapa de bairros...", "coroplético..."): desenha o contorno real dos bairros e pinta cada um pela contagem ou pela soma (mais escuro = mais), com valor no bairro quando cabe, lista dos 15 maiores com a mesma cor, escala, norte, CSV, filtro, título e "em ordem alfabética". Os nomes da tabela são ligados ao contorno sem acento nem caixa e pelas grafias conhecidas ("13 de Setembro" = "Treze de Setembro"; "Caranã" e "Jardim Caranã" são bairros diferentes); nunca por aproximação, para não pintar o bairro errado. Nomes sem contorno (loteamentos, conjuntos) e bairros fora do quadro vão para as notas do gráfico, com o valor, para conferir a grafia; coluna sem bairros de Boa Vista não vira mapa (a resposta sugere o mapa em blocos), e o botão do menu de gráficos só aparece quando os nomes batem. Quando um bairro destoa muito (mais de 4 vezes a mediana) a cor passa a seguir a raiz quadrada, com aviso; "mapa de Boa Vista em quintis de contagem por bairro" pinta em cinco faixas com legenda de intervalos; bairro longe da área urbana (Colina Park) vai num quadro à parte no canto; o CSV traz o nome no mapa, o valor, o % e o nome que veio da tabela (inclusive os sem contorno). **Visão 3D:** "mapa 3D de Boa Vista de contagem por bairro" (ou "em 3D", "em relevo") extruda cada bairro num prisma com altura e cor pela quantidade, em perspectiva vista do sul e girada 22°, feito em SVG no aparelho (sem biblioteca nem rede); funciona também com quintis e escala em raiz quadrada; há botão "Mapa 3D de Boa Vista (bairros)" no painel. Bairros altos na frente podem esconder os de trás (o plano não esconde nada). Só contagem ou soma (média é recusada). O contorno (`shared/mapa-bairros-geo.mjs`, 62 bairros, ~16 KB) é do OpenStreetMap (ODbL, © colaboradores), simplificado: **não é o limite oficial da Prefeitura**. Para atualizar: exporte o GeoJSON pelo overpass-turbo, guarde em `scripts/dados/bairros-boa-vista.geojson` e rode `node scripts/gerar-mapa-bairros-geo.mjs`. Código: `gexMapaBV` em `shared/grafico-extra.mjs`, `gexSvgMapaBV` em `shared/grafico-extra-svg.mjs`; teste: `tests/grafico-mapa-bv.test.mjs`.

**Mapa de Roraima (municípios)** (grupo Partes de um todo; também por texto: "mapa de Roraima de contagem por Município", "mapa por município", "coroplético de municípios"): os 15 municípios pintados pela contagem ou pela soma, com o contorno do IBGE (geodata-br, CC0) em `shared/mapa-rr-geo.mjs`, gerado por `node scripts/gerar-mapa-rr-geo.mjs mun.json`. Mesma paleta, escala (raiz quadrada quando Boa Vista destoa; quintis com "em quintis"), lista dos maiores e notas do mapa de Boa Vista; "São Luís" vira São Luiz, nome de fora de Roraima vai para as notas e município sem registro fica em cinza. O menu "gráficos" oferece o botão quando há coluna Município ou Cidade. No aparelho, sem IA e sem rede.

**Mapa em blocos** (zonas, ou bairros sem contorno; "mapa em blocos de contagem por zona", "mapa de zonas..."): cada bloco tem o mesmo tamanho, colorido pela quantidade, com valor, %, escala de cores e CSV; mostra até 60 blocos e confere os nomes com a lista de bairros do mapa de Boa Vista (`shared/mapa-bairros.mjs`). **Não é mapa geográfico.** Só contagem ou soma. "Mapa de blocos" sozinho continua sendo treemap. Código: `gexBlocos`; teste: `tests/grafico-blocos.test.mjs`.


**Menu de gráficos (`shared/grafico-menu.mjs`):** com a tabela anexada, escreva só “gráficos” (ou “que gráficos dá para fazer?”) e o Paulus lê as colunas e mostra botões agrupados (comparar grupos, proporções, distribuição, relação entre números, tempo, cruzar categorias). Cada botão é um pedido completo, testado antes de aparecer, desenhado no aparelho sem IA e sem rede. Para focar numa coluna, escreva “gráficos de Departamento” ou “quais gráficos dá para fazer com Idade e Salário?”; depois de cada gráfico há o botão “quais outros gráficos dá para fazer?”. Arquivo Excel com várias abas: vale a primeira com conteúdo (abas ocultas ficam de fora) e o menu lista as outras; para trocar, escreva “gráficos da aba Visitas” (vale também para barras, tabelas e consultas). Colunas que identificam pessoas ficam de fora; “soma” só aparece para colunas de valor; a linha do tempo usa mês, trimestre ou ano conforme o período. **Limpeza da tabela (`shared/tabela-limpa.mjs`):** antes de qualquer gráfico, tabela agrupada ou consulta, tira linhas de título acima do cabeçalho e de total/nota abaixo dos dados e converte datas do Excel (número de série) em dd/mm/aaaa. Testes: `tests/grafico-menu.test.mjs`.

**Gráficos extras no aparelho:** com a tabela anexada, peça “colunas empilhadas de bairro por sexo”, “colunas empilhadas com percentual da linha” (100%), “gráfico de linhas de contagem por mês e sexo”, “área empilhada”, “rosca de motivo”, “pareto de motivo”, “mapa de calor de bairro por motivo”, “boxplot de idade por sexo”, “histograma de idade onde sexo = F”, “matriz de correlação” ou “barras de soma de valor por bairro top 5 onde idade >= 60”. Usa a mesma leitura de colunas, filtros, datas, faixas, top N e percentual da tabela agrupada, devolve SVG (e CSV com os números) e não chama IA nem rede. Pedidos simples (uma coluna, sem filtro) continuam no gráfico simples. Testes: `tests/grafico-mais.test.mjs`.

**Mais gráficos no aparelho (`shared/grafico-extra.mjs` + `grafico-extra-svg.mjs`):** com a tabela anexada, peça “dispersão de idade e renda por sexo com tendência” (reta, r e R² por grupo), “bolhas de idade, renda e valor”, “matriz de dispersão de idade, renda e valor”, “violino de renda por sexo”, “densidade de idade por sexo”, “distribuição acumulada de renda”, “qq plot de idade”, “gráfico de controle de contagem por semana”, “média móvel de contagem por semana”, “gráfico em degraus de contagem por mês”, “pirulito”, “cascata de soma de valor por mês”, “funil de contagem por etapa”, “pirâmide etária de idade por sexo em faixas de 10”, “radar de média de idade, renda e faltas por sexo”, “medidor da média de idade com meta 50”, “medidor de percentual onde idade >= 60”, “waffle de bairro”, “treemap de contagem por bairro e sexo”, “rosa polar”, “nuvem de palavras de motivo”, “calendário de atendimentos” e “sankey de bairro para etapa”. Valem os mesmos filtros, datas, faixas e top N do agrupamento; tudo é calculado e desenhado (SVG) no aparelho, sem IA e sem rede. Testes: `tests/grafico-extra.test.mjs`.

**Estudo local de idiomas (v0.33.0):** nova trilha didática estática para inglês e espanhol (`shared/idioma-estudo.mjs`), disponível sem rede e sem gastar cota: seis aulas por idioma, vocabulário básico/temático, gramática essencial, notas de pronúncia, exercícios com gabarito e plano de quatro semanas. Peça, por exemplo, “curso básico de inglês”, “aula 2 de espanhol”, “gramática de inglês”, “vocabulário de viagem em espanhol” ou “exercício de inglês”. O tutor responde antes do fluxo de IA, inclusive após a cota acabar; para perguntas abertas fora do material, a IA ainda é necessária. Isso amplia o conteúdo local do Paulus — não treina o modelo nem torna ilimitado o conhecimento gerado por IA. Material introdutório: confirme variantes regionais e pronúncia com fontes/falantes confiáveis. Testes: `tests/idioma-estudo.test.mjs` e `tests/cota-esgotada.test.mjs`.

**PDF (v0.32.0):** com o arquivo anexado, o Paulus pode editar PDFs no aparelho, dividir páginas em arquivos separados e unificar vários PDFs, preservando o original. PDF → Word e Word → PDF são encaminhados à Central de PDF do Argo SUAS; em apps sem a Central, o Paulus explica onde fazer a conversão. O arquivo não é enviado à IA para essas operações; confira o resultado antes de usar.
**Habilidades de PDF:** o catálogo agora também cobre leitura cuidadosa, OCR, tabelas, formulários, assinaturas, tarja segura, acessibilidade, PDF/A, privacidade, metadados, impressão, citações, comparação de versões, digitalização, solução de problemas e organização documental. São instruções contextuais, não treinamento do modelo nem novas funções do aplicativo; consulte [docs/HABILIDADES.md](HABILIDADES.md) e [docs/DOCUMENTOS.md](DOCUMENTOS.md) para os limites.
**PDF escaneado e leitura de imagens (v0.31.0):** PDFs com texto continuam sendo extraídos no aparelho, filtrados e enviados em trechos relevantes; PDFs escaneados agora têm até cinco páginas renderizadas localmente e lidas pela IA de visão após confirmação explícita. JPG, PNG e WebP também podem ser lidos. A visão recebe as páginas/imagens integrais antes do filtro, por isso não use cópias com dados pessoais. O resultado pode errar letras ou números e deve ser conferido no original. Leia [docs/DOCUMENTOS.md](DOCUMENTOS.md) para limites, privacidade e publicação; testes: `tests/visao.test.mjs`.

**Desenhos vetoriais e diagramas (v0.30.0):** pedidos explícitos de ilustração, ícone, cartaz, fluxograma, organograma, mapa mental/conceitual, linha do tempo, esquema técnico e infográfico ativam um modo visual dedicado. O Paulus organiza o conteúdo em SVG seguro, renderizado no console com download em SVG e PNG. Foram ampliados o espaço de saída do modelo, as regras de composição, legibilidade, acessibilidade, validação e fidelidade às fontes; dados de gráfico não são inventados. O recurso cria arte vetorial (não fotografia) e segue bloqueado no protocolo especial de suicídio. Habilidade: `paulus-desenho-visual`; teste: `tests/desenho.test.mjs`.

**QR Code no aparelho (v0.29.0):** transforme links ou textos em QR com “transforme este link em QR code: https://...”. A geração e as exportações PNG/SVG são locais, sem rede ou IA; disponível pela API `Paulus.qr`. Pedidos que incluem texto adicional podem levar o QR junto da resposta normal. O console oferece imagem e botões de download. O núcleo de geração vendorizado usa licença MIT (consulte `shared/QRCODE-LICENSE.txt`); não é uma dependência de rede/runtime. Testes: `tests/qrcode.test.mjs`.

**Prova de matemática sem IA e sem cota (v0.28.0):** `shared/prova-local.mjs` resolve no aparelho, por conta e com conferência, as 12 questões da 1ª fase do ITA enviada em PDF (complexos e área de triângulo, poliedros e Euler, termo independente de binômios, composição g(x²) = f(2x²−x+1), sequências com Sₙ = bₙ₊₁ − b₁, exponencial com parâmetro, sistemas equivalentes, domínio de raiz trigonométrica, sólido de revolução, raiz comum por MDC, hipérbole confocal e divisores). Aceita uma questão ou a prova inteira ("Questão N."), alternativas em qualquer ordem (PDF em colunas) e devolve passos, resposta e a **letra**; se a alternativa não aparece, diz isso (na questão 9, lida ao pé da letra o volume é 15π, que não está nas alternativas: o programa avisa e mostra 9π, a leitura em que R é o ponto de C₂). O que o programa não reconhece cai no roteiro por assunto (novos: poliedros, divisores, sólidos de revolução; modelos novos em complexos, logaritmos, matrizes, polinômios, cônicas, trigonometria, funções, contagem e sequências), que também alimenta a IA quando ela está disponível. Limite honesto: reconhece enunciados desta prova e de formato igual; uma questão nova com raciocínio diferente precisa da IA. Texto de foto precisa de IA de visão (sem ela, digite ou cole o texto do PDF). Teste: `tests/prova-local.test.mjs`.

**Ainda melhor sem internet (v0.27.0):** (1) **Aviso de mudança**: `Paulus.ia.aoMudar(fn)` chama `fn({ pausada, motivo, renova, renovaEm, pendentes })` quando a IA cai, volta ou muda a fila (não dispara a cada resposta normal) e devolve a função que cancela; o console usa isso para avisar "sem internet" e "IA de volta". (2) **Fila de pendentes**: a pergunta que só a base respondeu porque a IA estava fora (rede ou cota) fica na fila da sessão (até 5, sem repetir, nada vai para o disco; resultado marcado com `pendente: true`); `Paulus.ia.pendentes()` lista e `Paulus.ia.refazerPendentes()` pede de novo com a IA, em ordem, enquanto ela estiver disponível. No console, o comando **/refazer** faz isso. Cumprimento e pergunta com dado pessoal nunca entram na fila; nova conversa a esvazia. (3) **Service worker**: em rede que "existe mas não anda", depois de 4 s usa a cópia guardada em vez de esperar; acha a cópia mesmo com `?v=` no endereço; navegação sem internet abre a tela guardada; a instalação guarda também as bases por pacote (`conhecimento-geral/psicologia.json`) e o leitor de PDF (`pdf.min.mjs`, `pdf.worker.min.mjs`). Teste: `tests/offline-estado.test.mjs`.

**Melhor sem internet (v0.26.0):** (1) **respostas recentes**: cada resposta da IA fica guardada no aparelho (as 40 últimas, 30 dias, só pergunta e resposta que já passaram pelo filtro de dados pessoais; nada guardado de pergunta sobre suicídio, nem de pergunta com documento ou foto) e a mesma pergunta, sem internet ou sem cota, volta com essa resposta marcada como "resposta anterior da IA, de DD/MM"; a que você aprovou com 👍 continua tendo prioridade; `memoria.esquecer('recentes')` apaga. (2) **Falha de rede**: se o pedido nem chega ao Worker (sinal fraco, rede cativa, tempo esgotado), o app responde pelo que há no aparelho e **pausa a IA por 30 s** (ou até o navegador avisar que a internet voltou), em vez de esperar até 20 s a cada pergunta; o texto diz "sem conexão" (e não "cota"), e `Paulus.ia.estado()` traz `motivo: 'rede' | 'cota'`. (3) **Trecho certo da norma**: sem IA, o app mostra a janela de frases do trecho que mais fala da pergunta, não o começo do documento. (4) **Service worker**: na instalação guarda também a base de normas, o editor de PDF e o mapa, para abrir sem internet já na primeira vez. Teste: `tests/offline.test.mjs`.

**Quando a cota da IA acaba (v0.25.0):** o Worker reconhece o erro 4006 do Workers AI ("daily free allocation") e responde **503 com `{ cota: true, renova, tentarEm }`** em vez de um 502 genérico; não tenta o modelo reserva (ele gasta da mesma franquia e falharia igual) e, por 10 minutos (nunca além das 00:00 UTC), responde na hora sem chamar a IA nem montar busca e prompt. O que não usa IA continua igual (socorro, consulta direta de ficha). No app, o aviso pausa a IA: as próximas perguntas nem vão à rede, e o app responde com **até 3 trechos da base de normas** (de documentos diferentes), dizendo com franqueza que não é uma resposta sob medida e **a que horas a cota renova (horário do aparelho)**; cumprimento, "mais curto" e foto explicam o que falta em vez de mostrar uma norma fora de contexto; a resposta que você aprovou antes continua vindo primeiro. A cada 10 minutos o app testa a IA de novo sozinho. Para os apps: `Paulus.ia.estado()` devolve `{ pausada, renova, renovaEm }` (faixa "IA em pausa até 20:00") e `Paulus.ia.retomar()` força nova tentativa. Resultados trazem `semIA`, `cotaEsgotada` e `renova`. Teste: `tests/cota-esgotada.test.mjs`.

**Cota da IA (console):** o botão de medidor no cabeçalho (no celular, no menu ⋯), `/cota` e as linhas **COTA IA** e **RENOVA** do trilho lateral mostram quanto da franquia diária do Workers AI (10.000 neurons por dia, renovada às 00:00 UTC) já foi usado, quanto resta, a hora em que acaba no ritmo de hoje (estimativa), a hora da renovação no horário do aparelho, o uso por hora e quais modelos mais gastaram. Perguntar "quanto tenho de cota?" ou "quando a cota renova?" também é respondido no aparelho, sem gastar IA. O consumo vem da API de análises da Cloudflare pela rota `/cota` do Worker (`worker/cota.mjs`), com dois segredos opcionais (`COTA_CF_CONTA`, `COTA_CF_TOKEN`; passo a passo em [docs/DEPLOY.md](DEPLOY.md)); sem eles o painel mostra só a hora da renovação. Só números agregados, nada de conversa. Teste: `tests/cota.test.mjs`.

**Agenda com o texto inteiro de cada dia (console):** o botão **Textos** (ou a tecla **E**) mostra, dentro de cada dia do calendário, o texto completo de todas as anotações, com quebra de linha; a linha do calendário cresce conforme o conteúdo e a grade rola quando passa da tela. No computador já vem ligado; no celular as barrinhas coloridas continuam sendo o padrão, e **Textos** as troca pelo texto (o ✓ de concluir fica na folha do dia, ao tocar no dia). **Pontos** e **Textos** não ficam ligados juntos. O limite de cada anotação subiu de 500 para 2000 caracteres (antes o fim do texto era cortado sem aviso). A lista do dia, a visão de semana e o PDF já mostravam o texto inteiro. Testes: `tests/agenda.test.mjs`.

**Abre qualquer site digitando o nome (console):** além dos sistemas de trabalho, o console conhece mais de 120 sites e abre em outra aba só com o nome, como "youtube" ou "youtuber": Google e seus apps (Gmail, Maps, Agenda, Docs, Planilhas, Meet, Acadêmico...), Microsoft, IAs (ChatGPT, Claude, Gemini...), redes (WhatsApp Web, Instagram, Facebook, TikTok, LinkedIn...), streaming e música (Netflix, Spotify, Globoplay...), notícias (g1, g1 Roraima, Folha BV, UOL...), compras e viagem (Mercado Livre, Amazon, Shopee, iFood...), bancos (só a página inicial), governo e estudo (INSS, IBGE, Planalto, Governo de Roraima, SciELO, PubMed, Lattes...). Três jeitos de pedir, todos no aparelho, sem IA: **o nome** ("netflix", "netflix e spotify"); **o endereço** ("globo.com", "abrir www.uol.com.br", "acessar https://exemplo.org/pagina": só https e domínios comuns, sem usuário nem senha na URL, e e-mail ou nome de arquivo como "relatorio.pdf" não contam); e **a pesquisa** ("pesquisar tênis no mercado livre", "buscar oficina com idosos no google": verbo de pesquisa + assunto + "no" + site que tenha pesquisa, como Google, YouTube, Maps, Wikipédia, Amazon, g1, SciELO e PubMed). A regra de segurança é a mesma de antes: só abre se a frase inteira for o pedido; pergunta que apenas cita o site ("posso usar o youtube numa oficina?") segue para a IA. Siglas de órgãos e bancos (INSS, MDS, TSE, CFP, Banco do Brasil...) só abrem com verbo ("abrir o inss"), para uma palavra solta continuar podendo ser pergunta. Para incluir um site, copie uma linha de `SITES` em `console/console.js`; o teste `tests/acoes-sites.test.mjs` confere ids únicos, https completo e apelidos que não se repetem.

**Chama os sites de trabalho (console):** "abrir meus sistemas" abre os 12 de uma vez; "abrir o sibec", "chama o cadunico", "acessar o drive e o sigpbf" ou "entrar no portal do cidadão" abre só os pedidos. Sites: BV Cidadão (Proton), Portal do Cidadão, Cidade Social, SIPWeb, SMT, Cedulac, SIBEC (Caixa), SIGPBF (MDS), gov.br, Carteira da Pessoa Idosa (Rede SUAS), CadÚnico (Dataprev) e a pasta do Google Drive. Só abre a página de acesso em outra aba: o Paulus não entra na conta, não digita login nem senha e não lê o conteúdo do site. Os verbos "chama", "acessa" e "entra no" só valem quando a frase é só o pedido; com mais assunto ("acessar o sibec para consultar a família de...") a frase vai para a IA. **Mais fácil de chamar:** botão de corrente no cabeçalho (no celular, no menu ⋯) e `/sistemas` abrem o painel **Meus sistemas**, com um toque por site (links comuns, que o navegador não bloqueia) e **Abrir todos**; `/sibec`, `/cadunico`, `/drive`... abrem direto; a barra de tarefas tem o botão **Sistemas**; apelidos curtos ("abrir caixa", "abrir dataprev", "abrir carteira", "abrir bv"). Os endereços ficam em `SISTEMAS` no `console/console.js`.

**Voz própria (v0.22.0):** o botão "Ouvir" e o modo voz do console podem falar com uma voz clonada (modelo aberto XTTS-v2). O Worker tem a rota `/voz`, que repassa o texto a um servidor de voz (`voz-servidor/`, com README de instalação). Sem `VOZ_URL`, nada muda: o console usa a voz do navegador.

**Modelos 3D didáticos (v0.20.0; mapa de Roraima em v0.21.0; mapa de Boa Vista em v0.68.0):** o Paulus tem três modelos-base prontos (o terceiro é o **Boa Vista 3D · Edição Didática**, `modelos/mapa-boa-vista-3d-didatico-v1.html`: os bairros em relevo por lugares mapeados, saúde, escolas, assistência social, área ou lugares por km², com ficha, ranking, lições e desafio; veja `docs/MODELOS.md`): o **Sistema Solar 3D · Edição Didática** (`modelos/sistema-solar-3d-didatico-v6.html`, um arquivo só, abre no navegador sem internet). "Me manda o modelo 3D do sistema solar" é reconhecido no aparelho (`shared/modelos.mjs`, sem IA e sem rede) e o console mostra o botão de baixar; o arquivo vai para `dist/modelos/` no build. **O código do modelo nunca passa pela IA:** um modelo gratuito não reproduz milhares de linhas com fidelidade, então a entrega é do arquivo pronto. Para um tema novo o Paulus entrega a base e explica o caminho: em qualquer tema novo ele escreve os dados e o roteiro pedagógico, e o arquivo completo (com o ajuste do código, que no base está preso ao Sistema Solar) se monta no Claude, no chat, anexando a base. Três roteiros ensinam isso à IA: `modelo-3d-didatico`, `modelo-3d-didatico-dados` (campos e conferências das cinco listas do arquivo) e `modelo-3d-didatico-qualidade` (checklist de conteúdo, escala, celular, acessibilidade e arquivo). Pedidos de dados, roteiro, adaptação e revisão seguem para a IA com esses roteiros. Veja [MODELOS](MODELOS.md). E o **Roraima 3D · Edição Didática** (`modelos/mapa-roraima-3d-didatico-v1.html`): os 15 municípios em relevo, com altura e cor por população, área, densidade ou % indígena, ficha, ranking, lições e desafio. "Faça um mapa 3D de Roraima" é reconhecido no aparelho, igual ao do Sistema Solar; o arquivo é gerado por `npm run montar:mapa-roraima` (veja [docs/MODELOS.md](MODELOS.md)).

**Cálculos no aparelho (ampliados):** além da aritmética (`shared/calculo.mjs`: agora com mediana, moda, desvio padrão, variância, percentil, média ponderada, fatorial, MDC/MMC, combinação, logaritmo, trigonometria, potência, π, parcela e montante, e frases como "mediana de 3, 5 e 9", "um terço de 900"), o Paulus resolve **datas e prazos** (`shared/datas.mjs`: diferença entre datas, data ± N dias/semanas/meses/anos/dias úteis com feriados nacionais, dia da semana, idade, "daqui a N dias") e **cálculos prontos** (`shared/calculo-mais.mjs`: porcentagem e variação, regra de três, rateio, renda per capita contra o limite, frequência e mínimo, IMC, taxa por mil, conversão de unidades, geometria, juros e financiamento Price, férias e 13º, jornada, viagem, bases numéricas, romanos, fatoração, equação do 1º e 2º grau, escore z/T, tamanho de amostra). Mensagem que É só o pedido é respondida no aparelho, sem IA e sem rede; pergunta com mais assunto ("posso incluir no BPC?") vai para a IA com a conta já feita em `<calculos>`. Idade e nascimento são tratados antes do filtro de dado pessoal e não entram no histórico. Dia útil considera só feriado nacional; feriado estadual/municipal e ponto facultativo não entram (a resposta avisa). Testes em `tests/calculo-mais.test.mjs`.

**Lê imagem:** anexe JPG, PNG ou WebP (cartaz, print, tabela, gráfico) e pergunte. O aparelho reduz a foto, um modelo de visão do Workers AI copia o texto e descreve a imagem; o filtro de dados pessoais tira as linhas que identificam alguém e só o resto chega ao Paulus (`worker/visao.mjs`, [docs/DOCUMENTOS.md](DOCUMENTOS.md)). PDF escaneado segue o mesmo cuidado, após confirmação, em até cinco páginas. Não anexe imagem de pessoa atendida: a visão recebe a imagem integral antes do filtro. `VISAO="desligado"` desliga.

**Edita PDF (v0.14.0):** "juntar", "remover as páginas 2 e 5", "girar a página 3 para a direita", "numerar as páginas no rodapé", "marca d'água \"CÓPIA\"", "preencher o campo \"Nome\" com \"Maria\"", "travar o formulário". Um programa no aparelho (`shared/pdf.mjs`, com a biblioteca pdf-lib em `vendor/`) lê o pedido e edita o arquivo **aqui mesmo: o PDF nunca vai ao Worker nem à IA**, por isso o pedido pode ter nome e dado de ficha. Faz: juntar (PDFs e fotos JPG/PNG), dividir, extrair, remover, girar, inverter e mover páginas, numerar, marca d'água, escrever texto, colocar imagem (assinatura escaneada), listar/preencher/marcar/travar campos de formulário, título e autor. **Não faz** (e diz): mudar o texto que já está no PDF, remover senha, assinatura digital. Tarja real, compressão e OCR são da oficina de PDF (`shared/pdf-mais.mjs`). A IA só ensina como pedir (habilidade `pdf-editar-no-aparelho`). Veja [INTEGRACAO](INTEGRACAO.md#pdf-v0140).

**Mapa da rota (console):** toda rota com coordenadas mostra um **mapa** (Leaflet em `vendor/leaflet.js`, carregado só quando há mapa) com as paradas numeradas (a saída em âmbar), a linha entre elas e o fundo do OpenStreetMap em tema escuro. A linha é reta (estimativa, igual ao cálculo de km); o botão **Pelas ruas** (opcional, pede confirmação) traça pelas ruas no servidor de rotas do OpenStreetMap (`routing.openstreetmap.de`: carro/moto, bicicleta ou a pé, conforme o pedido) e mostra km e tempo de lá; **Onde estou** põe a sua posição no mapa; **Ajustar** enquadra a rota. "Mostrar o mapa de Boa Vista" (botão **Mapa** ou `/mapa`) abre só o mapa da cidade. Sem internet, as paradas e a linha continuam aparecendo sobre fundo escuro (ou o esquema em SVG, se o Leaflet não carregar). **Privacidade:** o fundo do mapa pede ao servidor de tiles do OpenStreetMap as imagens da área em tela (isso revela a região vista; não vai a posição em número, nem para a IA); as coordenadas só saem do aparelho se você tocar em Pelas ruas. A CSP do `console/index.html` libera só `tile.openstreetmap.org` e `routing.openstreetmap.de`. Os servidores públicos do OpenStreetMap são para uso leve; para muito uso, troque por um provedor próprio.

**Rota a partir da sua posição (console):** "traçar rota saindo daqui: UBS X, CAPS II e CRAS Y", "como chegar ao CRAS Z" e "rota até o CAPS II" (também "a partir do local onde estou", "da minha posição atual"; botão **Rota daqui** e atalho `/daqui`). O console pede a localização ao navegador **só quando a pergunta fala da posição**, e o navegador ainda pergunta se pode; a posição fica só na memória da aba por 2 minutos, não vai ao Worker nem à IA e não aparece na tela (painel Sistemas mostra POSIÇÃO: obtida ±m, negada, não usada). Com a posição, o programa estima km e tempo a partir de você; sem ela, o link do mapa ainda parte do GPS. Para achar as paradas, o console lê `lugares-boa-vista.json` (gerado por `importar-mapa.mjs`, vai para `dist/` no build).

**Traça rotas (v0.12.0):** "traçar rota saindo do CRAS X: UBS Y, CAPS II e Conselho Tutelar, voltando ao CRAS X, de moto, 30 minutos em cada". Um programa no aparelho (`shared/rota.mjs`, sem IA e sem rede) lê o pedido, acha as unidades no diretório do app, escolhe a **melhor ordem** (busca exata, até 11 paradas), mede km e tempo, e devolve texto, link do app de mapas, esquema em SVG e GeoJSON. Entende "como chegar ao...", "de X até Y passando por...", "nessa ordem", "saindo daqui", a pé, bicicleta, moto e carro. É **estimativa** (linha reta × 1,3 a uma velocidade média, sem trânsito) e só vale **entre unidades, serviços e bairros**: endereço de residência de família é recusado. O app passa o diretório com coordenadas em `Paulus.init({ pontos })`; veja [INTEGRACAO](INTEGRACAO.md#rotas-v0120).

**Mais dinâmico e com raciocínio melhor (v0.11.0):** o Paulus agora entende pedidos *sobre a própria resposta*: **continuar** ("continue", "tem mais?") retoma de onde parou sem repetir; **contestação** ("tem certeza?", "mas eu li que...") reanalisa contra as fontes, corrige se errou e mantém se a norma sustenta, sem ceder por educação; **por quê?** ("de onde tirou isso?", "qual a fonte?") explica o caminho e separa o que é norma do que é leitura. **Mensagem com várias perguntas** recebe uma busca de norma para cada parte e a IA responde todas, na ordem. O passo de raciocínio passou a rodar também em decisão curta ("Posso registrar isso como visita?") e na contestação. Tudo isso é regra, sem gastar IA para classificar.

**Português (v0.17.0):** 25 roteiros de gramática, ortografia, redação oficial e clareza, mais um guia de apoio na base. "Corrija a ortografia e a gramática: ..." é feito no aparelho (`shared/revisao-texto.mjs`), sem IA e sem rede, e o texto pode ter nome; só pega erros comuns e objetivos (acento que falta, "haja visto", "a CRAS", "14hs", "para mim fazer"). Melhorar clareza e tom passa pela IA, com texto anonimizado.

**Espanhol (v0.18.0):** muita gente atendida em Roraima escreve em espanhol. O Paulus agora **entende e responde em espanhol** (detecção de idioma em `shared/espanhol.mjs`; a busca de normas recebe os termos em português), mantendo em português os nomes oficiais dos serviços. **Socorro em espanhol**: "quiero morir", "mi esposo me pega", "no respira el bebé" mostram o cartão em espanhol, no aparelho, com 192, 190, 188, 180 e 100; pergunta técnica ("¿cómo evaluar el riesgo de suicidio?") e expressão ("quiero morirme de risa") não disparam. **Dados pessoais em espanhol** (nome, cédula, teléfono, nacimiento, dirección) também são barrados. No aparelho, sem IA e sem rede: "como se diz CRAS em espanhol", "¿cómo se dice partida de nacimiento en portugués?", "frases em espanhol para acolhida/documentos/saúde/violência/benefícios/telefone", "falsos amigos português espanhol" e "vocabulário venezuelano" (glossário de ~100 termos do SUAS, 20 falsos amigos, 7 grupos de frases). 14 roteiros `espanhol-*` (acolhida, documentos e CadÚnico, saúde, violência, benefícios, telefone, escrever para a família, números e horas, gramática, treino por situação) e um guia de apoio na base. Limites: não é tradução oficial nem substitui intérprete; texto para a família deve ser revisado por quem fala o idioma.

**Inglês (v0.19.0):** quem vem da fronteira com a Guiana, e quem escreve ao Paulus em inglês, também é atendido. O Paulus **entende e responde em inglês** (detecção de idioma em `shared/ingles.mjs`; `shared/idioma.mjs` junta português, espanhol e inglês; a busca de normas recebe os termos em português), mantendo em português os nomes oficiais dos serviços. **Socorro em inglês**: "I want to die", "my husband beats me", "the baby is not breathing", "help me" mostram o cartão em inglês, no aparelho, com 192, 190, 188, 180 e 100; pergunta técnica ("how do I assess suicide risk?") e expressão ("I want to die laughing") não disparam. **Dados pessoais em inglês** (nome, passport/ID, phone, date of birth, address) também são barrados. No aparelho, sem IA e sem rede: "como se diz CRAS em inglês", "how do you say birth certificate in Portuguese?", "frases em inglês para acolhida", "falsos amigos português inglês" e "vocabulário da Guiana". 18 roteiros `habilidades/ingles-*.md` (acolhida, documentos, saúde, violência, benefícios, telefone, gramática, números e datas, falsos amigos, inglês da Guiana, treino por situação, leitura de artigos e vocabulário de psicologia, e-mail profissional, pronúncia) e o guia `ingles-guia-apoio` na base. O inglês não substitui intérprete.

**Mapa de Boa Vista a fundo:** documento de apoio `boa-vista-geografia-mapa` (34 trechos: plano em leque de 1944, Centro Cívico, avenidas Ville Roy, Ene Garcez e Major Williams, BR-174 e BR-401, Ponte dos Macuxis, rio Branco, Cauamé, igarapés, lagoas e risco de inundação, zonas e 56 bairros, expansão, zona rural e terras indígenas, praças, ônibus, distâncias) e nove roteiros `habilidades/mapa-boa-vista-*.md` (ler a cidade, zonas e bairros, vias e pontes, rios e alagamento, zona rural e fronteira, expansão, praças, uso no CRAS, o que sabe e fontes). Fontes divergentes vêm marcadas; fica `revisao: pendente`. Não traz CEP, linhas de ônibus, limite oficial de bairro nem endereço de residência.

**Geografia no aparelho (v0.16.0):** "coordenadas do CAPS II", "UBS perto do CRAS Cauamé", "distância entre A e B", "em que bairro fica X", conversão de coordenadas (decimal, graus, link) e endereço no padrão, tudo sem IA e sem rede, só com o diretório do app e o mapa de lugares (OpenStreetMap). Não chuta latitude, CEP nem quilômetro; as rotas ganharam lugares do mapa, bairros, link em partes e GPX/KML. Veja [INTEGRACAO](INTEGRACAO.md#geografia-coordenadas-endereços-perto-de-e-mapa-v0160).

**Faz conta (v0.9.0):** a IA não faz aritmética de cabeça: ela escreve a conta e um programa executa, exato. Pergunta que é só uma conta ("quanto é 15% de 1200?", "1518 - 218 - 164 - 58") é resolvida no próprio aparelho, sem rede e sem gastar cota; problema em palavras ("família de 4 pessoas, renda R$ 3.200, está dentro da linha?") passa por um passo em que a IA só escreve as contas, o programa calcula e a IA explica o resultado. Todo número da conta precisa vir da pergunta ou das fontes lidas; o que não vier é marcado como suposição. Veja [ARQUITETURA](ARQUITETURA.md#cálculo-v090-sharedcalculomjs).

**Raciocina antes de responder (v0.9.1):** em pergunta de análise ("posso/devo", elegibilidade, caso pensado junto), a IA monta primeiro um esqueleto (fato, regra da fonte, exceção mais provável, o que falta, caminho) e só então responde, conferindo contra as fontes e dizendo o grau de segurança. Veja [ARQUITETURA](ARQUITETURA.md#raciocínio-v091-workerraciocinarmjs).

**Dinâmico (v0.6.0):** lê o tipo do pedido (cumprimento, "mais curto", "e para adolescente?", consulta de unidade) e muda busca, prompt e tamanho da resposta; reescreve a resposta anterior quando você pede ajuste; e avisa quando a IA cita artigo ou lei que não estava nas normas consultadas. Veja [ARQUITETURA](ARQUITETURA.md#pedido-dinâmico-v060-sharedpedidomjs).

**Conversa inteira (v0.8.0):** considera a conversa toda, não só as últimas trocas (janela de 5 trocas + resumo das perguntas antigas + estado firmado: unidade, bairro, município e assunto) e só pergunta de volta quando o dado falta de verdade; no mais, responde com a premissa mais provável. Veja [ARQUITETURA](ARQUITETURA.md#conversa-inteira-v080-sharedconversamjs).

**Se compreende (v0.10.0):** o Paulus sabe o que ele mesmo é, tem e não faz. A pergunta sobre ele ("o que você sabe fazer?", "de onde vêm suas respostas?", "você guarda minhas conversas?", "quais normas você tem?") é reconhecida sem gastar IA e respondida com uma **ficha de si montada do próprio repositório** (versão, catálogo da base com o que está conferido e o que não, as habilidades, os apps, o jeito de funcionar, o que não faz e as lacunas conhecidas). Ensinou uma habilidade nova ou acrescentou um documento: a ficha muda sozinha. Nessas perguntas ele não busca norma nem cita artigo, e o que não consta na ficha ele diz que não sabe dizer de si. Veja [ARQUITETURA](ARQUITETURA.md#autoconhecimento-v0100-sharedautoconhecimentomjs).

**CRAS a fundo:** 36 roteiros próprios (`habilidades/cras-*.md`) sobre o CRAS como unidade, além do PAIF: natureza e função, serviços, território e referenciamento, equipe de referência por faixa de famílias, coordenação, espaço físico, funcionamento mínimo, recepção e fluxo, pedidos frequentes, limites de competência, vigilância e busca ativa, equipes volantes e CRAS itinerante, passagem de caso ao CREAS, Censo SUAS e RMA, cofinanciamento, demanda maior que a equipe, primeiros dias de trabalho, controle social, contexto de Roraima, linguagem simples para a família, glossário, linha do tempo das normas, relatório de atividades, plano de ação anual, papéis profissionais, seguranças afiançadas, princípios e diretrizes, SCFV referenciado, casos práticos, perguntas de estudo, articulação com saúde e escola, ética e clientelismo, formação da equipe, indicadores de qualidade, rotina semanal e atendimento remoto com sigilo. Os roteiros se apoiam nos documentos que já estão na base (LOAS, Tipificação, NOB/SUAS, NOB-RH comentada, Resolução CNAS 17/2011 e referência técnica do CFP) e não repetem artigo nem número de lei: isso vem das fontes. Faixas de famílias, valores e composição de equipe mudam, então o Paulus manda conferir a norma vigente.

**RAPS a fundo:** oito documentos de apoio na base (Portaria 3.088/2011, normas posteriores até a revisão de 2026, Lei 10.216, Lei 13.840, Resolução CNJ 487, leis complementares, guia da RAPS e contexto de Boa Vista e Roraima, todos como resumos `revisao: pendente`) e 36 roteiros próprios (`habilidades/raps-*.md`): componentes e pontos de atenção, CAPS e suas modalidades, encaminhamento e contrarreferência, matriciamento e PTS, urgência e crise, internação, Unidade de Acolhimento, comunidades terapêuticas, SRT e Volta para Casa, CECO, Consultório na Rua, álcool e drogas, crianças e adolescentes, autismo e deficiência, benefícios, curatela, Justiça e medida de segurança, indígenas e migrantes, pessoa idosa, reabilitação e renda, direitos e denúncia, família e cuidadores, glossário, história da Reforma Psiquiátrica, gestão e financiamento. Valor de custeio, porte de município e prazo mudam: o Paulus manda conferir a norma vigente.

**PAF a fundo:** guia de apoio do Plano de Acompanhamento Familiar na base (`paif-paf-plano-acompanhamento`) e quinze roteiros próprios (`habilidades/paf-*.md`): metas e estratégias, encontro inicial e compromissos, revisão e histórico, família que falta ou some e encerramento, particularizado ou em grupo, checklist de qualidade, situações específicas (migrantes, indígenas, BPC, descumprimento...), registro/RMA, potencialidades da família, escala de prioridades, linguagem do registro (de rótulo para fato), conversa para construir o plano com a família, genograma e ecomapa, metas conforme a composição da família e o Histórico de Evolução no Umbrela. O que é prática sugerida vem marcado como tal; número de encontros, duração e famílias por técnico ele não afirma como norma. Os mesmos roteiros vão para a base dos apps com IA própria (`node scripts/gerar-roteiros-paf.mjs`).

**Avaliação psicológica:** guia de apoio na base (`cfp-avaliacao-psicologica-guia`, resumo das Res. CFP 31/2022 e 06/2019 e dos limites no CRAS, conferência pendente) e nove roteiros próprios (`habilidades/avaliacao-psicologica-*.md`): visão geral, limites no CRAS/SUAS, testes e SATEPSI, entrevista e observação, documentos e qual usar, relatório psicológico e multiprofissional, devolutiva, ética e direitos humanos, pedidos de laudo. O Paulus explica e ajuda a escrever, mas não avalia nem diagnostica pessoa real, não afirma que um teste está aprovado (manda conferir no SATEPSI) e só cita artigo que esteja nas fontes.

**Psicodiagnóstico:** guia de apoio conceitual na base (`psicodiagnostico-guia-apoio`) e cinco roteiros (`habilidades/psicodiagnostico-*.md`): o que é, etapas, hipóteses e diagnóstico diferencial, laudo e devolutiva, encaminhamento pela rede. Explica o método e ajuda a escrever; não faz nem sugere diagnóstico de pessoa real, e no CRAS orienta encaminhar à saúde.

**Psicopatologia:** guia de apoio conceitual (`psicopatologia-guia-apoio`) e cinco roteiros (`habilidades/psicopatologia-*.md`): modelos de compreensão, semiologia, quadros principais em visão descritiva, crise e rede, estigma e linguagem. Ensina e ajuda a descrever e registrar; não classifica nem sugere diagnóstico de pessoa real, não orienta medicação, e crise com risco de vida segue o fluxo de urgência.

**Análise de dados a fundo:** além de ensinar R e Python, o Paulus ajuda a analisar e a entender o que o número diz. A partir da pergunta e dos nomes das colunas da planilha, escreve o código pronto em Python (pandas) ou R (tidyverse) e interpreta o resultado agregado que a pessoa colar de volta. **O Paulus não roda o código nem vê os dados:** o script roda no computador do serviço, dado de família não vem para o chat, e conta com valores continua sendo feita pelo programa do Worker.

**Psicometria em 15 roteiros** (`habilidades/psicometria-*.md`) e guia de apoio (`psicometria-guia-apoio`): visão geral; confiabilidade; validade; escores e normas; análise fatorial; TRI; construção de instrumento; adaptação, DIF e equidade; pontos de corte e ROC; ler estudo de validação; código em R e em Python; escalas do serviço; glossário; trilha de estudo.

**Estatística em 22 roteiros** (`habilidades/estatistica-*.md`) e guia de apoio (`estatistica-guia-apoio`): por onde começar e trilha de estudo; tipos de variável; estatística descritiva; distribuição, assimetria e valores atípicos; população, amostra e vieses; incerteza e intervalo de confiança (Wilson, bootstrap); teste de hipótese e p-valor; qual teste usar; tamanho do efeito; correlação; regressão linear e logística; séries no tempo; causa e efeito (confusão, regressão à média, diferença em diferenças); armadilhas (Simpson, falácia ecológica, denominador); probabilidade e taxa base; psicometria básica (confiabilidade, validade, escores, ponto de corte); bootstrap e permutação; código em Python (scipy, statsmodels, pingouin) e em R; casos práticos; glossário.

**Estatística para psicologia em 17 roteiros** (`habilidades/estatistica-psi-*.md`), a partir de um livro-texto de estatística sem fórmulas para psicologia, escritos com palavras próprias: variáveis e delineamento; descrição e distribuições; probabilidade e intervalo de confiança; teste de hipótese e valor p; correlação; teste t; tamanho do efeito e poder; qui-quadrado; ANOVA de um fator, post hoc e medidas repetidas; ANOVA fatorial e interação; regressão; análise de componentes principais; ANCOVA e MANOVA; testes não paramétricos; escolher o teste; ler a saída do SPSS; glossário. Material didático, não norma.

**Análise aplicada em 24 roteiros** (`habilidades/analise-dados-*.md`) e guia de apoio (`analise-dados-guia-apoio`): mapa e trilha de 12 semanas; da pergunta ao código; escolher a medida e ler o resultado; cruzar bases; automatizar tarefas; qualidade e limpeza dos dados; planilha (fórmulas) e tabela dinâmica; SQL (DuckDB e SQLite); escolher e desenhar o gráfico; painéis; construir indicadores e usar os dados do SUAS; fontes públicas (IBGE, DATASUS, INEP, Censo SUAS, CadÚnico); pesquisa com questionário; análise qualitativa; ética, LGPD e anonimização; comunicar resultados; reprodutibilidade; mapas do território; avaliar serviço e grupo; aprendizado de máquina e seus limites; índices compostos; ler o resultado que a pessoa colou; glossário. Modelo, índice e pontuação descrevem grupos: o Paulus não os usa para decidir caso individual nem para excluir famílias; dado de pessoa não entra no chat e residência de família não vai para mapa.

**Geometria analítica, vetores, autovalores, séries e EDO no aparelho (`shared/matematica-geometria.mjs`):** "distância entre A(1,2) e B(4,6)", "ponto médio", "equação da reta que passa por A(0,1) e B(2,5)", "distância do ponto (1,2) à reta 3x+4y-5=0" (e a plano), "área do triângulo de vértices ...", "centro e raio de x^2+y^2-4x+6y-12=0", "produto escalar/vetorial/misto", "ângulo entre os vetores", "projeção", "autovalores e autovetores de [[2,1],[1,2]]" (2×2 e 3×3 com raiz racional), "série de Maclaurin de sen(x) até o grau 7" e EDO linear de coeficientes constantes ("y'' - 3y' + 2y = 0"). Frações exatas, raiz em forma fechada e conferência numérica independente; testes em `tests/matematica-geometria.test.mjs`.

**Equações, inequações, progressões e teoria dos números no aparelho (`shared/matematica-equacoes.mjs`):** "resolva 2^x = 5", "resolva log2(x)+log2(x-2)=3" (raiz estranha nunca entra), "resolva sen(x)=1/2" (solução geral com período), "resolva |x-3| < 5", "resolva (x+1)/(x-2) >= 3" (intervalos com extremos exatos, polos e domínio), soma e termo de PA e PG (inclusive PG infinita), mdc, mmc, φ de Euler, divisores, potência modular, último dígito, congruência linear e primalidade. Método: varredura do sinal de f = esquerdo − direito, bisseção, confirmação por substituição e reconhecimento da forma exata (fração, π, ln, log); se nada confere, não responde. Teste: `tests/matematica-simbolica.test.mjs`.

**Derivada, integral e limite no aparelho (`shared/matematica-simbolica.mjs`):** pedidos como "derivada de sen(x)*x^2", "integral de x*e^x", "integral de 0 a pi de sen(x)" e "limite de sen(x)/x quando x tende a 0" são resolvidos sem IA, com passos (L'Hôpital nos limites 0/0) e conferência numérica independente; se a conferência falha, o programa não responde em vez de arriscar. Integra por tabela, substituição, partes e frações parciais de 2º grau; sem primitiva elementar, a integral definida sai numérica (Simpson) e marcada como aproximada. Limites laterais, no infinito e o número e são reconhecidos. Corrigidos: equação com `log2(x)` não é mais lida como polinômio (dava resposta errada) e área de triângulo por vértices em coordenadas. Teste: `tests/matematica-simbolica.test.mjs`.

**Matemática de prova (v0.24.0):** o Paulus resolve questões de vestibular, ITA/IME e concurso por raciocínio em passos, com a conferência de volta no enunciado e o fechamento "Resposta: letra X". O roteiro é escolhido pelo assunto da questão (`worker/matematica.mjs`: complexos; logaritmos e exponenciais; matrizes, determinantes e rotação; geometria plana; geometria espacial e posições no espaço; polinômios; geometria analítica; trigonometria; desigualdades, funções e extremos; contagem, probabilidade e binômio; sequências), com arsenal de fórmulas e modelos resolvidos, e só entra o que combina (uma prova inteira, de 12 questões, cabe em 13 mil caracteres). Dois programas no Worker conferem o que a IA erra com frequência: bijeções com restrição de ordem e **logaritmo pelos dados aproximados do enunciado** (`shared/calculo-mais.mjs`, `contasDeProva`: fatora em primos e resolve o sistema linear). Detecção de questão ampliada (complexos, log com base, cubo, planos, hexagrama...). Conferido por conta independente em `tests/matematica-prova.test.mjs` com as 12 questões do ITA 2026 (1ª fase). Corrigido: `shared/pedido.mjs` estava desatualizado (o Worker importava `pedidoDeMatematica`, que não existia) e `tests/pedido-sobre-resposta.test.mjs` havia sido sobrescrito por uma cópia do módulo; o teste foi reescrito.

**Ferramentas do Argo (v0.23.0):** o Paulus aprendeu a aba Ferramentas do Argo SUAS, as 16 ferramentas de uso diário (Relógio com cronômetro, temporizador e alarmes; Calculadora; Porcentagens; Soma e média de uma lista; Valor por extenso; Renda per capita; Idade e datas; Calculadora de prazos; Conferir NIS e CPF; Link de WhatsApp com convite em lote; QR Code; Contador de atendimentos; Formatar texto; Acompanhamento de famílias; Analisador de planilha; Bloco de notas). São 23 roteiros `habilidades/ferramentas-argo-*.md` (um por ferramenta, mais visão geral, privacidade, qual ferramenta usar, rotina do dia, como o Paulus se liga ao app e problemas comuns), válidos só no app Argo, e o guia de apoio `ferramentas-argo-guia-apoio` na base. Duas contas que faltavam passaram a ser feitas no aparelho, sem IA (`shared/calculo-mais.mjs`): **valor por extenso** ("valor por extenso de 1.621,50") e **acréscimo e desconto em %** ("acrescentar 10% a 1.621", "descontar 15% de 200"). O Paulus explica e abre o cartão, mas não preenche campo, não vê a tela e não recebe NIS, CPF, telefone nem lista de famílias (o filtro de dado pessoal barra; a conferência de NIS e CPF e o link de WhatsApp ficam nos cartões). Teste: `tests/ferramentas-argo.test.mjs` (com `ARGO_APP_JS=caminho/js/app.js` ele confere que o app ainda tem 16 ferramentas).

**Mascote do Argo (v0.23.0):** o Paulus aprendeu as habilidades do barquinho Argo em 26 roteiros (`habilidades/mascote-argo-*.md`, só no app Argo) e um guia de apoio: diretório e território, números de Boa Vista e de Roraima, Censo SUAS, CID-11, bases do psicólogo, PAIF, CadÚnico e RAPS, matrícula e valores, rotina e Agenda, abrir telas, contas, rota, tradução, PDF no chat, aprendizado, conversa e privacidade. Teste: `tests/mascote-argo.test.mjs`.

**Excel a fundo:** o Paulus ensina Excel pelo trabalho do serviço e escreve a fórmula pronta, na versão e no idioma da pessoa. São 33 roteiros (`habilidades/excel-*.md`) e um guia de apoio na base (`excel-guia-apoio`, com a tabela de funções em português e inglês): trilha de estudo e primeiros passos; fórmulas básicas; contar e somar com condição (CONT.SES, SOMASES); SE, E, OU, SES e SEERRO; PROCV, PROCX e ÍNDICE+CORRESP; texto; datas, idade e dias úteis; limpeza e padronização; tabela dinâmica; Tabela (Ctrl+T), filtros e classificação; validação de dados e formatação condicional; gráficos; matrizes dinâmicas do 365; estatística básica; erros e depuração; Power Query; modelo de dados e DAX; macros e VBA; fórmulas avançadas; modelos de planilha do serviço; cálculos do serviço (renda per capita, faixas, taxas, prazos); CSV sem estragar acentos e zeros; imprimir, PDF e mala direta; formatação; atalhos; Google Planilhas e LibreOffice; dados pessoais e LGPD; quando passar para R, Python ou SQL; como pedir ajuda; glossário, exemplo completo e plano de treino. **O Paulus não abre nem vê a planilha:** escreve a fórmula e o caminho com colunas e exemplos fictícios, e a pessoa cola, testa e confere; dado real de família não entra no chat. Valores e regras de programa vêm das normas, não da planilha.

**Economia em geral:** o Paulus ensina economia em linguagem simples, ligada à vida das famílias e ao trabalho no SUAS. São 33 roteiros (`habilidades/economia-*.md`) e um guia de apoio na base (`economia-guia-apoio`): escassez e custo de oportunidade; oferta, demanda e elasticidade; estruturas e falhas de mercado; PIB; inflação e índices; juros e Selic; matemática financeira; câmbio; política fiscal e orçamento; tributos; mercado de trabalho; desigualdade e pobreza; crescimento; ciclos e crises; economia comportamental; finanças pessoais; endividamento; investimentos e golpes; economia solidária e MEI; proteção social e gasto social; Roraima e Boa Vista; ler indicadores e notícias; escolas de pensamento; glossário; comércio internacional; moradia e aluguel; cuidado e gênero; direitos do consumidor; como explicar de forma simples; treino com cálculos resolvidos. Valores atuais (Selic, IPCA, salário mínimo, câmbio, PIB) nunca ficam nos roteiros: vêm das fontes oficiais e da base do app.

**Economia pessoal no console (despesas e apartamento):** 16 roteiros (`habilidades/economia-despesas-*.md` e `economia-apto-*.md`, só no console) e um guia de apoio (`economia-despesas-apartamento-guia-apoio`). Despesas: controle mensal, fixas, variáveis e sazonais, fluxo de caixa, ler o resumo de 12 meses, energia, água e internet, atraso, reserva e metas, aluguel e parcela ao mesmo tempo. Apartamento: compra na planta com parcelamento direto, INCC e IGP-M, saldo nas chaves e financiamento (SAC e Price), orçamento até as chaves, atraso de obra e distrato, vistoria e custos de morar, comprar ou alugar, boletos e golpes. O Paulus não vê os painéis (os dados ficam no aparelho); contrato, boleto e fontes oficiais mandam.

**Dados com R:** guia de apoio na base (`r4ds-guia-apoio`) e quinze roteiros próprios (`habilidades/dados-r-*.md`), seguindo o ciclo de "R para Ciência de Dados" (pt.r4ds.hadley.nz): primeiros passos, scripts e projetos, importar, tidy, dplyr, ggplot2, texto/datas/fatores, joins, valores faltantes, funções, Quarto, erros e uma primeira análise completa. Ensina com dado fictício ou agregado; não roda código, não vê dados da pessoa e não aceita dado de família (há um roteiro de LGPD e cuidado). O livro é CC BY-NC-ND: os roteiros são texto próprio e indicam o capítulo, sem reproduzi-lo.

**Aprende com o uso (v0.5.0):** estilo de resposta (curto, detalhado, com exemplos), documentos e perguntas frequentes, apelidos para as telas e respostas que você aprovou. **Tudo no aparelho** (nada vai para o servidor) e sob seu controle: ver, desligar, exportar e apagar. Veja [INTEGRACAO](INTEGRACAO.md) (v0.5.0) e [SEGURANCA](SEGURANCA.md).

---

## Apêndice: texto antigo do README (repetia as seções "Como funciona", "Estrutura", "Começar" e "Uso no app")

> Guardado só para não perder nada. O conteúdo atual dessas seções está no [README](../README.md).

**O que não faz:** não guarda dado de família, não lê planilha nem registro dos apps e não decide caso individual.

```
app (navegador)                            Worker (Cloudflare)             Workers AI
 ├─ paulus.v1.js  ──── só pergunta filtrada, ─────▶ filtra de novo,  ─────▶ modelo
 │    ├ filtro de dados pessoais            histórico curto e                (gratuito)
 │    ├ socorro (telefones, offline)        fichas PÚBLICAS                  
 │    ├ ações e buscas do app (local)       ◀──── texto em streaming + fontes
 │    └ base de normas (offline)            busca as normas na PRÓPRIA base
 └─ mascote (rosto)                         não grava nada
```

#### Estrutura

| Pasta | O que tem |
|---|---|
| `vendor/` | pdf-lib (MIT), o editor de PDF; vai para `dist/pdf-lib.min.js` e o navegador só o baixa no primeiro pedido de PDF |
| `shared/` | filtro de dados pessoais, detector de socorro e busca nas normas (usados no navegador **e** no Worker) |
| `client/` | módulo do navegador (`paulus.mjs`), as "peles" de cada app (`skins.mjs`) e a memória que aprende com o uso (`memoria.mjs`) |
| `worker/` | o Worker: `handler.mjs` (lógica), `prompt.mjs`, `apps.mjs` (um bloco por app) |
| `knowledge/` | base de normas: `documentos/*.md` → `conhecimento.json` |
| `modelos/` | modelos 3D didáticos prontos (`.html` únicos); o catálogo está em `shared/modelos.mjs` e o build copia para `dist/modelos/` (v0.20.0 e v0.21.0, veja [docs/MODELOS.md](MODELOS.md)) |
| `habilidades/` | roteiros de trabalho (relatório, ofício, visita, PAF...) que o Paulus carrega quando o pedido combina; veja [docs/HABILIDADES.md](HABILIDADES.md) |
| `shared/geo.mjs` | coordenadas, endereço, "perto de", distância, bairro, links, GPX e KML (v0.16.0) |
| `scripts/` | `build.mjs` (gera `dist/`), `build-knowledge.mjs` (base e catálogo), `build-habilidades.mjs` (habilidades), `ingerir.mjs` (lote de PDFs), `importar-documento.mjs` (referências técnicas) e `importar-norma.mjs` (leis, por artigo) |
| `tests/` | testes (`npm test`), sem dependências |
| `docs/` | arquitetura, segurança, integração, conhecimento e deploy |

### Começar

```bash
npm test                  # roda todos os testes
npm run build:conhecimento
npm run build:habilidades
npm run build             # gera dist/paulus.v1.js e dist/conhecimento.json
```

Não há dependências para instalar. Precisa de Node 20 ou mais novo.

Para publicar, siga [docs/DEPLOY.md](DEPLOY.md). Para ligar a um app, [docs/INTEGRACAO.md](INTEGRACAO.md). Outros documentos: [ARQUITETURA](ARQUITETURA.md), [SEGURANCA](SEGURANCA.md), [CONHECIMENTO](CONHECIMENTO.md).

### Uso no app (resumo)

```html
<script src="https://SEU-USUARIO.github.io/paulus/paulus.v1.js"></script>
<script>
  Paulus.init({
    app: 'anona',
    endpoint: 'https://paulus-ia.SEU-NOME.workers.dev',
    conhecimentoUrl: 'https://SEU-USUARIO.github.io/paulus/conhecimento.json',
    fichas: (texto, aba) => []   // só dados PÚBLICOS (ex.: diretório de unidades)
  });
  Paulus.registrarAcao({ id: 'calendario', rotulos: ['calendário', 'calendario pbf'], executar: () => abrirAba('calendario') });
  Paulus.perguntar('quem gere o Cadastro Único no município?', { onToken: (t, tudo) => mostrar(tudo) })
    .then(r => mostrarResultado(r));
  // no 👍/👎/"mais curto": Paulus.avaliar(r, 'bom' | 'ruim' | 'mais_curto' | 'mais_detalhe' | 'outro_jeito' | 'copiou')
  // sugestões do mascote: Paulus.sugestoesPessoais(3)   // r.tipo: ia | norma | busca | acao | calculo | crise | bloqueio | sem_resposta | erro
</script>
```

### Quando a cota da IA acaba
- **Sem configuração:** o app responde com **frases da base** que respondem ao tipo da pergunta (valor, prazo, documentos, direito, definição), cada uma com fonte numerada e os trechos completos depois (`shared/resposta-extrativa.mjs`). É seleção de frases, não raciocínio.
- **Com `IA_EXTERNA_URL`, `IA_EXTERNA_MODELO` e `IA_EXTERNA_CHAVE`:** o Worker passa a usar uma **IA de reserva de outro provedor** (API compatível com a OpenAI), só depois que a Cloudflare recusa por cota, com raciocínio, contas e autocorreção de citações. Nunca recebe foto, PDF escaneado, documento anexado nem conversa sobre suicídio. Veja [docs/DEPLOY.md](DEPLOY.md) e [docs/SEGURANCA.md](SEGURANCA.md).

### Estado atual

- Base de normas: veja `knowledge/catalogo.json`. Já preparada para receber os documentos da **psicologia no SUAS** (mandando os PDFs pelo Claude: [docs/ALIMENTAR-PELO-CLAUDE.md](ALIMENTAR-PELO-CLAUDE.md)) (`npm run ingerir`, passo a passo em [docs/CONHECIMENTO.md](CONHECIMENTO.md) e `knowledge/entrada/LEIA-ME.md`). A Tipificação Nacional (Res. CNAS 109/2009, texto integral) e a Res. CNAS/MDS 218/2025 (serviço no domicílio para gestantes e crianças de 0 a 6 anos) já estão na base, com conferência pendente. Ainda faltam o texto completo da NOB/SUAS 2012 e a PNAS 2004.
- O módulo é **sem tela**: o chat de cada app continua sendo o painel do mascote. **Argo SUAS, Umbrella, Anona, Toth e Grafia já estão ligados** (passo a passo em [docs/INTEGRACAO.md](INTEGRACAO.md)).
- Os textos de `worker/apps.mjs` para Toth, Umbrella, Anona e Grafia foram escritos a partir do código e do README dos apps. Revise quando os apps mudarem.

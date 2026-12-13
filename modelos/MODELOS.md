# Modelos 3D didáticos (v0.20.0; mapa de Roraima em v0.21.0; mapa de Boa Vista em v0.68.0; motor WebGL2 em v0.71.0; Destacar no mapa em v0.72.0; pinos e navegação em v0.73.0)

> **Uso individual, sem fins comerciais.** O Paulus é um projeto pessoal de Paulo Xavier e **só ele o usa**. Não é um serviço oferecido ao público nem vendido; o repositório é público apenas por conveniência de publicação. Veja [USO-INDIVIDUAL.md](../USO-INDIVIDUAL.md).

## O que existe
`modelos/sistema-solar-3d-didatico-v6.html`: Sistema Solar 3D · Edição Didática, um arquivo único (HTML, CSS e JavaScript juntos, sem internet e sem biblioteca externa). Foi enviado pelo usuário e é mantido **idêntico ao original**; nomes como Vénus, Neptuno e hidrogénio estão na grafia de Portugal, e a resposta do Paulus avisa isso.

## Mapa 3D de Roraima (v0.21.0)
`modelos/mapa-roraima-3d-didatico-v1.html`: Roraima 3D · Edição Didática, também um arquivo único, sem biblioteca e sem rede (o desenho 3D é feito em canvas, com projeção própria). Mostra os 15 municípios em relevo; a **altura e a cor** seguem população, área, densidade ou % indígena (botões do alto). Traz ficha de cada município, ranking, seis lições guiadas, perguntas e um jogo de achar o município no mapa. Funciona com mouse, toque (arrastar gira, pinça dá zoom) e teclado (setas, + e -).

**Origem dos dados.** População (Censo 2022), área oficial e % indígena vêm do Argo (`assets/municipios-rr.json`), copiados para `scripts/modelos/mapa-roraima.dados.json`. Contornos: IBGE, via [geodata-br](https://github.com/tbrugz/geodata-br) (CC0). A densidade é calculada (população ÷ área). Onde o Argo não traz a área, usa-se a área calculada do contorno, marcada com "≈". Município sem dado de % indígena fica cinza (sem dado não é zero).

**Gerar de novo** (quando os dados do Argo mudarem):
```bash
curl -o mun.json https://raw.githubusercontent.com/tbrugz/geodata-br/master/geojson/geojs-14-mun.json
npm run montar:mapa-roraima -- mun.json
```
O gabarito é `scripts/modelos/mapa-roraima.modelo.html` (marcador `/*__DADOS__*/null`); o script simplifica os contornos, calcula as áreas e escreve em `modelos/`. Para **outro estado**, troque o GeoJSON e a tabela de dados; o Paulus não monta o arquivo sozinho (escreve dados e roteiro; o ajuste do código se faz no Claude, no chat).

**Pedido.** "Mapa 3D de Roraima", "maquete 3D dos municípios", "faça um mapa 3D de Roraima como o do sistema solar" entregam o mapa. Mapa 3D de outro lugar entrega o mapa como base e explica o que trocar. Perguntas de ajuda ("como fazer um mapa 3D", "dados do mapa 3D") vão para a IA com a habilidade `modelo-3d-mapa-roraima`.

## Mapa 3D de Boa Vista (v0.68.0; motor WebGL2 em v0.71.0)
`modelos/mapa-boa-vista-3d-didatico-v1.html`: Boa Vista 3D · Edição Didática, no mesmo estilo (arquivo único, motor 3D próprio em WebGL2, sem biblioteca e sem rede; câmera orbital com vista inclinada, de cima ou plano, sombreamento, modo Focar, anéis dourados de 1 em 1 km a partir do Centro até 10 km, métrica Distância ao Centro, e rótulos que somem quando o bairro fica atrás de outro mais alto). Mostra os bairros com contorno em relevo; a **altura e a cor** seguem lugares mapeados, saúde, escolas e creches, assistência social, área ou lugares por km². Traz ficha de cada bairro (o que está mapeado, área, nota), ranking, oito lições guiadas, perguntas e um jogo de achar o bairro. Grade de 2 km no chão.

**Origem dos dados.** Nada é baixado: contornos de `shared/mapa-bairros-geo.mjs` e lugares de `shared/mapa-bairros.mjs` (OpenStreetMap, ODbL, 14/11/2026; colaborativo, incompleto, não oficial). O bairro é ligado aos lugares **só pelo nome** (sem acento, "Doutor"/"Dr.", número por extenso e as grafias do contorno); loteamentos, conjuntos e zona rural sem contorno próprio ficam de fora e o mapa mostra quantos lugares são (hoje 242 de 747). Bairro sem lugar fica cinza ("sem registro", não é zero). Colina Park fica longe do quadro e não é desenhado. Fatos da cidade e notas de bairro (Censo 2022, plano de 1944, crescimento) estão em `scripts/modelos/mapa-boa-vista.dados.json`, tirados da base de conhecimento (`boa-vista-geografia-mapa`).

**Equipamentos por bairro (botão Equipamentos e aba Equip.).** As unidades e serviços do diretório público (`shared/diretorio-boa-vista.mjs`, a mesma base do Argo SUAS) são ligados ao bairro pelo nome inteiro (campo do bairro; se vier vazio ou errado, pelo bairro escrito no endereço; "Treze de Setembro" = "13 de Setembro"; "Jardim X" nunca vira "X"). Seis tipos: saúde, educação, assistência social, segurança e justiça, direitos e proteção, documentos/trabalho/outros. A altura e a cor mostram quantas unidades há no bairro (todas ou só do tipo escolhido); a ficha lista nome e endereço da unidade; a aba Equip. tem busca e lista da cidade. O que não tem bairro no mapa (zona rural, comunidades indígenas, conjuntos sem contorno, redes que atendem a cidade toda) fica numa lista à parte, sem chute. Só unidades: nunca residência de pessoa.

**Destacar no mapa (caixa no alto à esquerda, v0.72.0).** Digite **CRAS**, **CREAS**, **abrigos** (ou CAPS, UBS, hospitais, escolas, creches, delegacias, idosos, ensino superior, uma área como saúde ou educação, ou parte do nome de uma unidade) e os bairros que têm essas unidades **sobem e acendem**; o resto fica baixo e apagado. Vários de uma vez com vírgula, "e" ou espaço ("CRAS, CREAS e abrigos"): cada tipo tem a sua cor, o bairro com mais de um tipo fica branco-lilás e a altura mostra quantas unidades há. Atalhos em botões (CRAS, CREAS, Abrigos, CAPS, UBS, Hospitais, Escolas, Creches, Delegacias); a tecla **/** leva à caixa e **Esc** tira o destaque. A busca olha o nome da unidade e o grupo do diretório (campo 4 de cada equipamento = número do grupo em `eqGrupos`), sempre no aparelho. Na aba **Equip.** aparece a lista por bairro (e as unidades **sem bairro no mapa**, como a Rede de Abrigos da Operação Acolhida, sem chute); na **ficha** do bairro, as unidades destacadas com endereço e, onde não há, o bairro mais próximo que tem o tipo (≈ km em linha reta entre os pontos de rótulo; **não é rota nem o território de referência oficial** do CRAS/CREAS). A lição "Onde estão CRAS e CREAS" liga o destaque sozinha. Endereço com `?destacar=cras,creas` (ou `#destacar=`) já abre com o destaque ligado. *Salvar imagem* leva o destaque no título. As funções de busca ficam entre os marcadores `<<DESTAQUE-PURA` e `DESTAQUE-PURA>>` e são testadas sem navegador. O diretório não é completo: bairro cinza não quer dizer bairro sem serviço.

**Destaque melhorado (v0.73.0).** Cada bairro destacado ganha um **pino com o número de unidades** (aparece mesmo quando não há espaço para o nome) e **contorno na cor do tipo**; as colunas ficam mais baixas para não esconder os vizinhos; a câmera **enquadra sozinha** todos os bairros destacados (também com `?destacar=`), deixando livre o canto da caixa. Na caixa Destacar, **‹ ›** percorre os bairros um a um (do que tem mais unidades para o que tem menos) e **Ver todos** volta ao quadro geral. Os pinos ficam no ponto de rótulo do bairro: o diretório traz endereço, não coordenada, então não marcam o prédio.

**Soltar tabela no mapa (aba Dados).** Arraste um `.xlsx`, `.csv`, `.tsv` ou `.txt` em cima do mapa (ou use o quadro da aba Dados, ou cole com Ctrl+V). O `.xlsx` é lido na própria página, sem biblioteca (zip + XML, `DecompressionStream`); com várias abas, escolhe-se a aba. CSV em Windows-1252 (Excel em português) também abre. O botão **Números** mostra o valor ao lado do nome de cada bairro, e há dois CSVs para baixar (lista de bairros para preencher; equipamentos por bairro).

**Outros recursos do mapa.** *Focar* aproxima a câmera no bairro escolhido (Esc volta à cidade); *Salvar imagem* gera um PNG com título, faixa de valores e fonte; *Equipamentos por km²* (aba Equip.); *Dados por equip.* divide a sua tabela pelo número de equipamentos do bairro (por tipo, se escolhido); resumo da tabela (soma, média, maior, menor, cinco maiores); busca no Ranking; lição e pergunta sobre equipamentos.

**Meus dados no mapa (aba Dados).** A pessoa cola uma tabela (copiada do Excel ou de Planilhas) ou abre um `.csv`/`.tsv`/`.txt`; o mapa acha a coluna do bairro (a que mais casa com os nomes), escolhe a primeira coluna numérica como valor e passa a mostrar o botão **Meus dados**: altura e cor, ficha, ranking e legenda seguem a tabela. Dá para trocar as colunas, juntar linhas repetidas do mesmo bairro (somar, média, maior, menor ou contar linhas) e a escala (linear ou raiz). Número em formato brasileiro (1.234,5), com %, R$ ou aspas é aceito. A ligação é **só pelo nome inteiro** do bairro (sem acento, caixa, "Doutor"/"Dr.", número por extenso, grafias do contorno); o que não casa aparece numa lista, com "será X?" quando a grafia é quase igual, e nunca é ligado sozinho. Os dados ficam só na página (sem rede, sem `localStorage`) e somem ao recarregar; tabela com coluna que parece dado de pessoa (CPF, NIS, nome, endereço...) gera aviso. Arquivo `.xlsx` não abre: copiar e colar ou salvar como CSV. As funções de leitura ficam entre os marcadores `<<TABELA-PURA` e `TABELA-PURA>>` e são testadas sem navegador.

**Gerar de novo** (quando o mapa de lugares ou os contornos mudarem):
```bash
npm run montar:mapa-boa-vista
```
O gabarito é `scripts/modelos/mapa-boa-vista.modelo.html` (marcador `/*__DADOS__*/null`). Só contagem por bairro; nada de pessoa, família ou endereço de residência.

**Pedido.** "Mapa 3D de Boa Vista", "maquete 3D dos bairros", "faça um mapa 3D de Boa Vista como o do sistema solar" entregam o mapa da cidade; "mapa 3D de Roraima" ou "dos municípios" continua entregando o do estado. Ajuda ("como fazer", "dados do mapa 3D de Boa Vista") vai para a IA com a habilidade `modelo-3d-mapa-boa-vista`.

## Como o Paulus entrega
1. A pessoa escreve "me manda o modelo 3D do sistema solar" (ou "quero um simulador 3D", "modelo didático 3D").
2. `shared/modelos.mjs` reconhece o pedido **no aparelho**, sem IA e sem rede, e devolve `{ tipo: 'modelo', modelo, arquivos: [{ nome, rotulo, url }] }`.
3. O console mostra "Baixar" (`Paulus.modelos.baixar(modelo)`) e "Abrir agora". Em um app, use `Paulus.init({ modelosUrl: 'https://.../modelos/' })` se a pasta não ficar ao lado da página.
4. O `npm run build` copia `modelos/*.html` para `dist/modelos/`.

Não é pedido de modelo (segue o fluxo normal): "modelo de ofício", "modelo didático de PAF", "quantos planetas tem o sistema solar?". Pedido de **ajuda** com modelo 3D (dados, campos, lições, quiz, roteiro, adaptar, trocar, revisar, como...) também vai para a IA, com as habilidades `modelo-3d-didatico*`.

## Por que a IA não escreve o arquivo
O arquivo-base tem cerca de 3.700 linhas. O modelo de IA gratuito do Worker tem limite de resposta e não reproduz esse volume sem erro. Por isso: base pronta no aparelho; a IA escreve **dados e roteiro** (curtos); o arquivo completo de um tema sem órbita é montado no Claude, no chat, com a base anexada.

## O que muda no arquivo-base para outro tema
O conteúdo está em cinco listas no começo do script: `THEMES`, `BODIES`, `LESSONS`, `QUIZ_QUESTIONS`, `MOONS` (campos em `habilidades/modelo-3d-didatico-dados.md`). **Trocar só as listas não basta:** o código assume ids fixos (`sun` como centro, `earth` na telemetria e na comparação de tamanhos, `earth` e `mars` nas lições, `pluto` com órbita inclinada) e traz o cometa Halley, os cinturões, a zona habitável e a telemetria em UA. O motor de desenho (projeção, órbitas, rastros, painel, laboratório) é reaproveitável, mas esses trechos precisam de ajuste no código. Por isso o Paulus escreve dados e roteiro, e o ajuste do código se faz no Claude.

## Como acrescentar um modelo novo ao catálogo
1. Coloque o `.html` em `modelos/` (nome em minúsculas, números e hífen).
2. Acrescente a entrada em `MODELOS_3D` (`shared/modelos.mjs`): `id`, `nome`, `versao`, `arquivo`, `resumo`, `recursos`, `assuntos`.
3. `lerPedidoDeModelo` escolhe o modelo pelo assunto do pedido: mapa ou Roraima entrega o mapa; o resto, o Sistema Solar. Para um terceiro modelo, acrescente a regra de escolha ali.
4. `npm test` confere: arquivo existe, sem recurso externo nem chamada de rede, listas ligadas entre si (para o Sistema Solar) e cópia no `dist/`.

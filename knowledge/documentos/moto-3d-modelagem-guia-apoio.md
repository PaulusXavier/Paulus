---
doc: moto-3d-modelagem-guia-apoio
titulo: Modelagem 3D de moto: medidas, proporções, técnicas e o modelo FZ15 do Paulus (guia de apoio, não é norma)
norma: Síntese própria de boas práticas de modelagem 3D aplicadas a motocicletas, escrita para o Paulo melhorar o modelo modelos/fz15-3d-didatico-v2.html. Medidas da FZ15 2023 vêm dos guias yamaha-fz15-2023-ficha-tecnica e yamaha-fz15-2023-manual-proprietario; valores marcados "calculado" são contas feitas aqui a partir deles; valores marcados "estimativa" são escolhas de modelagem e NÃO constam do manual. Não é projeto de engenharia.
ano: 2026
tipo: apoio
revisao: pendente
---

<!--
Interesse pessoal do Paulo (moto), fora do SUAS. Cada seção tem até 700 caracteres, que é o que a IA recebe por trecho.
Complementa moto-guia-apoio (conhecimento geral de moto). Descreve o modelo como ele está no código (v2): conferido no arquivo.
Contas conferidas em tests/moto-conhecimento.test.mjs.
-->

## Modelagem 3D da moto: objetivo e limites

O modelo do Paulo é didático: uma maquete que gira, explode, mostra a ficha de cada peça e ensina manutenção. Não é CAD de engenharia nem cópia fiel da moto. A regra de ouro é separar três tipos de número: o que vem do manual (medida, peso, torque), o que se calcula dele (diâmetro do pneu, proporções) e o que é estimativa de modelagem (caster, forma do tanque). A ficha de cada peça só pode mostrar o primeiro tipo como dado; os outros devem aparecer como "calculado" ou "estimativa".

## Medidas-chave da FZ15 2023 para a escala

Do manual (p. 8-1): comprimento 2.000 mm, largura 780 mm, altura 1.080 mm, altura do banco 790 mm, entre-eixos 1.330 mm, vão livre do solo 170 mm, raio mínimo de giro 2,6 m e peso em ordem de marcha 135 kg. Pneus 100/80-17 (frente) e 140/60-17 (trás). Garfo com 130 mm de curso e amortecedor com 120 mm (ficha). Não constam: caster, trail, offset das mesas, comprimento da balança, dentes das coroas, passo da corrente e comprimento da biela.

## Proporções calculadas para conferir o desenho

Contas feitas com as medidas do manual (calculado): banco ÷ entre-eixos = 790 ÷ 1.330 ≈ 0,59; altura ÷ entre-eixos = 1.080 ÷ 1.330 ≈ 0,81; comprimento ÷ entre-eixos = 2.000 ÷ 1.330 ≈ 1,50; entre-eixos ÷ diâmetro da roda dianteira = 1.330 ÷ 591,8 ≈ 2,25. Diâmetro do pneu dianteiro ≈ 591,8 mm e do traseiro ≈ 599,8 mm (calculado a partir da medida do pneu). Se o modelo fugir muito desses números, algo está fora de escala.

## Sistema de coordenadas e unidades do modelo

No código do modelo v2, as medidas estão em metros: x aponta para a frente da moto, y para cima e z para a direita da moto; a corrente fica do lado esquerdo (z negativo). As constantes principais: WY = 0,30 (altura do centro das rodas), FX = 0,67 (eixo dianteiro), RX = −0,66 (eixo traseiro) e RAKE = 0,4538 rad (≈ 26,0°). Entre-eixos do modelo = 0,67 − (−0,66) = 1,33 m, igual ao manual. O caster de 26° é estimativa: o manual não o informa.

## Como o modelo v2 está organizado

Há 16 conjuntos clicáveis (motor, vela, tanque, banco, bateria, farol, guidão, garfo, roda e disco da frente e de trás, quadro, balança, corrente e escapamento), cada um com texto e números do manual. Cada peça é criada por add(conjunto, malha, posição, rotação, escala, cor, material) dentro de construir(). Malhas: revolução (lathe, revolveLoop), varredura de seção ao longo de curva (sweep, tubo), caixas, cilindros e blobs. O motor 3D é próprio, em canvas, com faces ordenadas por profundidade, sem biblioteca e sem rede.

## Recursos e telas do modelo v2

Modos sólido, raio-X (tecla X) e holograma (tecla H); vistas 3/4, direita, esquerda, frente, traseira e topo; vista explodida com deslocamento por conjunto; 8 lições guiadas; 12 perguntas de quiz; jogo de achar a peça; aba Revisão com cálculo de revisões (dados só no aparelho). A ficha de cada peça mostra o texto do manual e números-chave com a página. Para acrescentar uma peça nova clicável, é preciso criar o conjunto em INFO e EXTRA e pelo menos um add() com o mesmo id.

## Ordem recomendada de construção

1) Eixos e rodas na posição certa (WY, FX, RX), com o entre-eixos igual ao manual. 2) Pneus e aros por revolução, discos e pinças. 3) Garfo e mesas, com o ângulo de direção. 4) Quadro e balança. 5) Motor e transmissão. 6) Tanque, banco e rabeta (a silhueta). 7) Farol, painel, guidão e comandos. 8) Escape e corrente. 9) Detalhes (parafusos, cabos, alças). Conferir a escala depois de cada etapa, com uma vista lateral e a grade no chão, antes de passar para os detalhes.

## Referências: fotos e escala

Use fotos laterais, de frente e de cima da moto, tiradas a distância, com a câmera na altura do tanque, para reduzir distorção. Meça na foto em pixels e converta por uma medida conhecida, como o entre-eixos de 1.330 mm. Escala (mm por pixel) = 1.330 ÷ pixels entre os centros das rodas. A partir dela se tiram a altura do banco, o comprimento do escape e a altura do guidão. Marque cada medida como "medida na foto" (estimativa), não como dado do manual.

## Técnicas de malha por tipo de peça

Revolução para o que gira em torno de um eixo (pneu, aro, disco, pistão, bengala, coroa); varredura (sweep) de uma seção ao longo de uma curva para tubos (quadro, escape, guidão, mangueiras); seções ligadas (loft) para formas orgânicas (tanque, banco, rabeta); caixas e cilindros para peças simples (bateria, tampas); blobs achatados para pinça, retrovisor e lanterna. No v2, tanque e banco são listas de seções [x, y, meia-largura, meia-altura] ligadas por sweep; mais seções dão forma mais lisa e mais faces.

## Pneu e roda: perfil por revolução

O pneu é um perfil fechado girado em torno do eixo: da banda de rodagem (raio externo = diâmetro ÷ 2 = 0,296 m na frente) para o ombro, o flanco e o talão, no aro de 17" (raio do aro ≈ 0,216 m). O v2 usa revolveLoop com perfil [distância do eixo, posição ao longo do eixo] e a largura traseira 1,38 vez a da frente, que é 140 ÷ 100 = 1,4 (calculado). Aros e discos usam o mesmo método, com furos repetidos em volta.

## Quadro, escape e tubos: varredura

Cada tubo do quadro é um caminho (lista de pontos 3D com raio) e uma seção circular ou elíptica arrastada por ele (tubo(pontos, raio, suavidade, segmentos)). Pontos de controle em poucos lugares-chave (tubo de direção, pivô da balança, base do banco) dão curvas limpas. O escape é um tubo de raio variável que termina na ponteira (cilindro grande). Dobras suaves ficam melhores com mais pontos de controle nas curvas, não com mais segmentos na reta.

## Tanque e banco: as seções transversais

Para a silhueta, escolha 6 a 8 seções ao longo do comprimento e, em cada uma, a posição, a altura central e a meia-largura e meia-altura. O tanque do v2 tem 7 seções entre x = 0,45 e x = −0,15 m; o banco, 8 seções entre x = 0,12 e x = −0,66 m, com dois níveis. Laterais e tampa do tanque são peças menores, criadas dos dois lados com par(). Se a silhueta lateral não bate com a foto, ajuste as alturas (y) antes de mexer nas larguras.

## Orçamento de faces e desempenho

O motor do v2 é canvas 2D e ordena todas as faces por profundidade a cada quadro; muitas faces deixam o celular lento. Use mais segmentos só no que a câmera mostra de perto (pneu, aro, tanque) e poucos em parafusos e detalhes pequenos. Peças só visíveis no raio-X (embreagem, pistão) podem ser simples. Se for preciso detalhar muito, vale migrar o motor para WebGL2, como no mapa 3D de Boa Vista do Paulus.

## Materiais e luz

O v2 define materiais por brilho (k), nitidez do reflexo (sh), quanto o reflexo leva a cor da peça (m, para metais) e luz própria (em, para LED). Valores: mate, borracha, plástico, tinta (muito brilhante), metal, cromo, vidro e luz. Pneu e manopla em borracha; garfo e discos em metal ou cromo; tanque em tinta; farol e lanterna com luz própria. Cores da FZ15 2023 (ficha): preto, azul e vermelho; o v2 troca a cor do tanque num botão (azul, preto, vermelho ou neutro; o vermelho é #c4161c).

## Mecanismos animáveis

Roda: girar a malha em torno do eixo z com ω = v ÷ R (em rad/s). Garfo: mover o tubo interno ao longo do eixo da direção, no máximo 130 mm. Balança e amortecedor: girar em torno do pivô até 120 mm de curso na roda. Corrente: o pinhão e a coroa giram no mesmo sentido, e a razão dos dentes (não consta da base) define a velocidade relativa. Pistão: y = (curso ÷ 2) × (1 − cos φ) é uma aproximação, com curso de 57,9 mm.

## Vista explodida e fichas

Na vista explodida cada conjunto desloca-se na direção do vetor ex (EXTRA[id].ex) por um fator de 0 a 1; escolha direções que não escondam uma peça atrás da outra (a roda para o lado e para a frente; o escape para baixo e para trás). A ficha de cada conjunto traz texto do manual (INFO) e números-chave (n) com a unidade e a página. A regra da ficha é só dado do manual; cálculo e estimativa ficam no texto da lição, marcados.

## O que ainda falta no modelo v2

Pela busca no código, não aparecem pedais de câmbio e de freio, nem suporte de placa ou lanterna da placa. Já existem retrovisores, manetes, estribos, cavalete lateral, alça do garupa e piscas. Pontos para melhorar: pedais, suporte de placa, paralama traseiro, mais detalhes do motor (tampas, parafusos), pontos de lubrificação do manual, animação de garfo e amortecedor, boneco de referência de ergonomia e vista de transmissão com a relação de marchas.

## Calibrar o modelo contra a moto real

Conferir pelo menos: entre-eixos (1,33 m), diâmetro das rodas (0,592 e 0,600 m), altura do banco (0,79 m), comprimento total (2,00 m), largura do guidão (0,78 m, com as pontas) e altura total (1,08 m). Item a verificar: o tubo interno do garfo no v2 tem diâmetro de cerca de 43 mm (raio 0,0215 m) e a ficha cita tubos de 41 mm; vale decidir qual tubo é o da ficha. A caster de 26° continua estimativa até haver foto lateral ou desenho oficial.

## Exportar o modelo (OBJ, STL, glTF)

O v2 guarda malhas como listas de vértices e faces (v, f). Para exportar: OBJ é texto simples (linhas "v x y z" e "f i j k", índices contando de 1) e serve para Blender; STL é só a lista de triângulos (faces maiores precisam ser divididas); glTF/GLB é o melhor para web e traz cor e material. Antes de exportar, orientar as faces para fora (orient) e converter metros em milímetros se o programa de destino esperar mm.

## Impressão 3D da moto

Escolha a escala pela maior peça: moto de 2.000 mm em escala 1:10 tem 200 mm; em 1:12, cerca de 167 mm (calculado). Espessura mínima de parede em FDM: em geral 1 a 2 mm no tamanho final, então tubos finos do quadro e do garfo em escala pequena precisam ser engrossados. Divida em peças (rodas soltas, quadro, tanque) com encaixes, e use suporte nas partes em balanço. A malha do v2 não é fechada para todas as peças: reparar antes de fatiar.

## Checklist de revisão do modelo

1) Escala: entre-eixos, rodas, banco e comprimento batem com o manual. 2) Simetria: peças pares espelhadas, corrente e escape de um lado só. 3) Rótulos: cada conjunto clicável tem ficha com a página do manual. 4) Cada número da ficha existe no manual ou na ficha pública. 5) Cálculo e estimativa marcados nas lições. 6) Vista explodida sem peças escondidas. 7) Desempenho no celular. 8) Raio-X e holograma legíveis. 9) Quiz e lições sem erro de fato.

## Ordem sugerida de melhorias

Primeiro corrigir o que dá erro de fato (números das fichas), depois o que muda a silhueta (tanque, banco, farol), depois peças que faltam (pedais, suporte de placa), depois animações (roda, garfo, balança) e por último extras (exportar OBJ, boneco de ergonomia). Cada passo deve manter os testes dos modelos passando e o arquivo único, sem biblioteca e sem rede, como pede o catálogo de modelos do Paulus.

## Como pedir ajuda ao Claude com o modelo

O arquivo do modelo tem mais de mil linhas densas; o Paulus explica, calcula e escreve trechos curtos, mas editar o arquivo inteiro é feito no Claude, no chat, com o HTML anexado. Um bom pedido diz a peça, o efeito e o dado: por exemplo, "acrescente o pedal de câmbio do lado esquerdo, em metal, no conjunto quadro, sem mudar a ficha". Depois, anexe o resultado ao projeto e rode os testes.

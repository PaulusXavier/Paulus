---
doc: moto-guia-apoio
titulo: Motocicletas: anatomia, mecânica, geometria e física (guia de apoio geral, não é norma nem manual)
norma: Síntese própria de conhecimento geral de engenharia de motocicletas (mecânica do motor, ciclística, dinâmica do veículo e nomenclatura de pneus), escrita para ajudar o Paulo a montar e conferir o modelo 3D da moto dele. Não reproduz livro nem manual. Números da FZ15 2023 vêm só dos guias yamaha-fz15-2023-ficha-tecnica e yamaha-fz15-2023-manual-proprietario; faixa "geral" ou "típica" é referência de projeto e NÃO é dado da FZ15.
ano: 2026
tipo: apoio
revisao: pendente
---

<!--
Interesse pessoal do Paulo (moto), fora do SUAS. Cada seção tem até 700 caracteres, que é o que a IA recebe por trecho.
Regra: conceito e fórmula valem para qualquer moto; número da FZ15 só se estiver nos dois guias da FZ15; faixa típica vem marcada como geral.
Contas de exemplo estão feitas aqui e conferidas em tests/moto-conhecimento.test.mjs.
-->

## Moto em geral: como usar este guia

Guia de apoio com conhecimento geral de motocicletas (peças, mecânica, geometria e física) para ajudar o Paulo no modelo 3D da moto dele. Duas regras: conceito e fórmula valem para qualquer moto; número da FZ15 2023 só vale se vier dos guias da ficha técnica e do manual (yamaha-fz15-2023-*). Faixa "típica" ou "geral" é referência de projeto, não dado da FZ15. Para segurança (freio, pneu, corrente), vale o manual e a oficina autorizada.

## Anatomia: as peças em grupos

Uma moto se divide em grupos: motor e transmissão (cárter, cilindro, cabeçote, embreagem, câmbio); ciclística (quadro, mesa e tubo de direção, garfo, balança, amortecedor); rodas e freios (aro, pneu, cubo, disco, pinça); alimentação e escape (tanque, bomba, corpo de borboleta, filtro de ar, escapamento); elétrica (bateria, estator, regulador, ECU, chicote, farol, piscas); comandos e painel (guidão, manetes, manoplas); carenagem e acabamento (tanque, laterais, rabeta, paralamas, banco). Agrupar assim também organiza os conjuntos do modelo 3D.

## Motor de 4 tempos: o ciclo

Quatro tempos: admissão (o pistão desce e entra a mistura), compressão (sobe e comprime), expansão (a vela inflama a mistura e empurra o pistão; é o único tempo que gera trabalho) e escape (sobe e expulsa os gases). O ciclo exige duas voltas do virabrequim, e o comando de válvulas dá uma volta no mesmo tempo (gira à metade da rotação). No monocilíndrico há uma explosão a cada duas voltas: o funcionamento é pulsado, e contrapesos no virabrequim reduzem a vibração.

## Monocilíndrico SOHC a ar: o que há dentro

Peças: pistão com anéis, biela, virabrequim com contrapesos, cárter com o óleo, cilindro com aletas (aumentam a área de troca de calor com o ar), cabeçote com duas válvulas (admissão e escape), vela, comando simples no cabeçote (SOHC) acionado por corrente de comando, balancins que abrem as válvulas, tampa do cabeçote e tampa lateral do gerador. Não há radiador: o ar e o óleo levam o calor. O tipo de acionamento do comando da FZ15 não consta da base.

## Cilindrada: a conta e a conferência

Cilindrada = π/4 × diâmetro² × curso (o pistão varre um cilindro). Com a FZ15 (57,3 × 57,9 mm): π/4 × 5,73² × 5,79 cm ≈ 149,3 cm³, igual ao manual (conta conferida no teste). Diâmetro ÷ curso = 57,3 ÷ 57,9 ≈ 0,99: motor praticamente quadrado (cálculo). Taxa de compressão 9,6:1 (ficha) = volume total do cilindro ÷ volume da câmara. Para modelar: pistão de 57,3 mm de diâmetro e 57,9 mm de deslocamento entre o ponto morto superior e o inferior.

## Potência e torque: a relação entre eles

Potência = torque × velocidade angular (P = T × ω, com ω = 2π × rpm ÷ 60). Cálculo com a ficha: torque de 12,7 N.m a 6.000 rpm dá cerca de 7,98 kW, ou 10,9 cv. A potência de 12,2 cv (8,97 kW) é medida a 7.500 rpm, onde o torque é cerca de 11,4 N.m (calculado). Os dois picos ficam em rotações diferentes, por isso não se multiplica o torque máximo pela rotação da potência máxima. 1 cv = 0,7355 kW. O manual não traz potência nem torque.

## Injeção eletrônica e flex

A ECU lê sensores (rotação, posição do acelerador, temperatura, pressão do ar, oxigênio no escape) e comanda o bico injetor e o ponto de ignição. Em motor flex, a ECU adapta a quantidade de combustível ao álcool presente na mistura. Na FZ15, o manual diz que o sistema leva alguns minutos para reconhecer o novo combustível depois de uma troca e que a luz BlueFlex acende com o motor abaixo de 20 °C. A lista exata de sensores da FZ15 não consta da base.

## Lubrificação e arrefecimento a ar

O óleo do cárter lubrifica pistão, virabrequim, comando, câmbio e embreagem, e também leva calor. No motor a ar, as aletas do cilindro e do cabeçote aumentam a área de troca com o ar em movimento: por isso moto parada em marcha lenta esquenta mais. FZ15 (manual): Yamalube 10W-40 ou 20W-50, JASO MA, 1,00 L na troca e 1,10 L com filtro. JASO MA importa porque a embreagem também fica banhada no óleo.

## Embreagem multidisco em banho de óleo

Discos de atrito e discos de aço se alternam dentro do cesto; molas os pressionam e transmitem o torque. Ao puxar o manete, o mecanismo afasta os discos e o motor se separa do câmbio. A folga do manete da FZ15 é de 10,0 a 15,0 mm (manual p. 6-21). Óleo errado ou aditivo pode fazer a embreagem patinar. Para modelar: pilha de discos finos por revolução dentro de um cesto cilíndrico, visível só no raio-X ou na vista explodida.

## Câmbio de 5 marchas: as relações

Cada marcha é um par de engrenagens; relação = dentes da engrenagem movida ÷ dentes da motora. FZ15 (manual p. 8-1): 1ª 38/14 = 2,714; 2ª 34/19 = 1,789; 3ª 29/22 = 1,318; 4ª 23/22 = 1,045; 5ª 21/24 = 0,875 (contas conferidas no teste). Relação alta (1ª) multiplica o torque e reduz a velocidade; a 5ª é menor que 1 (sobremarcha leve). Passo entre marchas: 2,714 ÷ 1,789 ≈ 1,52 da 1ª para a 2ª (calculado).

## Transmissão final por corrente

Pinhão (pequeno, no eixo de saída do câmbio) e coroa (grande, na roda traseira) ligados por corrente. Relação final = dentes da coroa ÷ dentes do pinhão: coroa maior dá mais força e menos velocidade final. Velocidade = rpm × circunferência da roda ÷ (relação primária × relação da marcha × relação final). Dentes das coroas, passo da corrente e relação primária da FZ15 NÃO constam da base. Folga da corrente (manual p. 6-26): 25 a 35 mm.

## Quadro diamante

O quadro tipo diamante usa o próprio motor como parte estrutural: um tubo principal sai do tubo de direção, desce atrás do motor e se liga à balança, e o motor trabalha como elemento de rigidez. É leve e simples de fabricar em aço (ficha da FZ15: chassi diamante, em aço). Para modelar: tubo de direção inclinado, tubo superior até a região do banco, tubos duplos laterais até o pivô da balança, subquadro traseiro para o banco e os amortecedores.

## Geometria da direção: caster, trail e offset

Caster (ângulo da coluna de direção em relação à vertical), offset (afastamento entre o eixo da coluna e o eixo do garfo) e trail (distância no chão entre o ponto de apoio do pneu e o eixo da direção) definem a estabilidade. Trail = (R × sen ε − offset) ÷ cos ε. Exemplo, NÃO da FZ15: R = 0,296 m, ε = 26°, offset 0,030 m dá trail ≈ 0,111 m. Mais trail e mais caster: mais estável em linha reta, mais pesada para virar. Caster e trail da FZ15 não constam da base.

## Entre-eixos e distribuição de peso

Entre-eixos é a distância entre os centros das rodas: 1.330 mm na FZ15 (manual). Entre-eixos longo dá estabilidade e menos transferência de carga; curto dá agilidade. A distribuição do peso entre as rodas e a altura do centro de gravidade determinam o quanto a moto empina e o quanto a roda traseira alivia na frenagem. A distribuição de peso e a altura do centro de gravidade da FZ15 não constam da base.

## Suspensão dianteira: o garfo telescópico

Duas bengalas (tubo interno que desliza dentro do externo) com mola e óleo hidráulico; a mola sustenta o peso e o óleo freia o movimento (amortecimento). FZ15 (ficha): curso de 130 mm e tubos de 41 mm. A manutenção do manual (p. 6-31) manda procurar riscos ou vazamento nos tubos e testar o garfo comprimindo com o freio dianteiro acionado. Para modelar: tubo externo mais grosso embaixo, tubo interno mais fino em cima, retentor entre eles, e curso animável de 130 mm.

## Suspensão traseira: balança e amortecedor

A balança gira em torno do pivô junto ao quadro e leva a roda traseira; um amortecedor único (Monocross, ficha) liga a balança ao quadro. Curso na roda: 120 mm (ficha). Pré-carga ajustável de 1 (macia) a 7 (dura), padrão 3 (manual p. 3-16); o amortecedor tem gás nitrogênio e nunca se abre nem se aquece. O manual não traz o comprimento da balança nem a razão de alavanca entre roda e amortecedor.

## Mola, amortecimento e sag

A mola guarda energia; o amortecimento dissipa. Sag é o quanto a suspensão afunda só com o peso da moto e do piloto (valor geral usual: cerca de 25 a 35% do curso, referência de projeto, não da FZ15). Pré-carga muda a altura, não a dureza da mola. Para o modelo didático, o importante é mostrar curso e movimento, não dados de regulagem que a base não tem.

## Freio a disco e circuito hidráulico

O manete empurra um pistão na bomba; o fluido transmite a pressão (princípio de Pascal) até os pistões da pinça, que apertam as pastilhas contra o disco. Força na pastilha = pressão × área do pistão. Fluido DOT 4 na FZ15; troca do fluido a cada 2 anos e da mangueira a cada 4 (manual). Discos: 282 mm na frente e 220 mm atrás (ficha). Disco maior dá mais braço de alavanca e mais área de dissipação de calor.

## ABS: como funciona

Um sensor lê o anel dentado da roda e a ECU do ABS compara a velocidade da roda com a esperada. Se a roda tende a travar, a unidade hidráulica alivia a pressão e a reaplica muitas vezes por segundo; o manete pulsa. Na FZ15 o ABS atua só na roda dianteira (manual p. 3-10 e ficha): a traseira pode travar, então se dosa o pedal. Não é um dispositivo de aumentar a aderência: só impede o travamento.

## Rodas e pneus: nomenclatura e diâmetro

Leitura de "100/80-17 (52H)": 100 mm de largura; perfil de 80% da largura (flanco = 80 mm); aro de 17 polegadas; 52 é o índice de carga; H é o de velocidade. Diâmetro = 17 × 25,4 + 2 × flanco. Frente: 431,8 + 160 = 591,8 mm. Traseiro 140/60-17 (63H): 431,8 + 168 = 599,8 mm (calculado). Circunferência = π × diâmetro: 1,86 m na frente e 1,88 m atrás. O raio externo vai direto para a malha da roda.

## Pressão, carga e aderência do pneu

A área de contato do pneu com o chão é pequena (do tamanho aproximado de uma palma) e transmite toda a força de aceleração, frenagem e curva. Pressão baixa aquece e deforma; pressão alta reduz a área de contato. FZ15 (manual p. 6-19): 29 psi (200 kPa) na frente e 33 psi (225 kPa) atrás, com o pneu frio; sulco mínimo de 1,0 mm; carga máxima da moto 157 kg. A moto usa pneus Pirelli Diablo Rosso 2, sem câmara.

## Elétrica: do estator à lâmpada

O estator (gerador, dentro da tampa lateral do motor) produz corrente alternada; o regulador-retificador a transforma em 12 V contínuos e limita a tensão; a bateria guarda energia para a partida e supre a ECU. Chicote e fusíveis ligam tudo. FZ15 (manual): bateria XTZ6L, 12 V, 5,0 Ah, tipo VRLA; fusíveis de 15 A (principal), 10 A (bomba do ABS) e 7,5 A (solenoide do ABS). Farol, luz auxiliar e lanterna são de LED; setas de 10,0 W.

## Escapamento e emissões

O escapamento leva os gases do cabeçote até a ponteira e, pelo formato da câmara interna, reduz o ruído. A FZ15 atende ao PROMOT (manual p. 9-4): limite na marcha lenta de CO 2,0% e HC 400 ppm, e ruído de fiscalização de 79,4 dB(A) a 3.750 rpm, medido a 0,5 m. O manual pede não alterar escapamento nem alimentação. O escape esquenta muito: a ficha do escapamento no modelo 3D e o manual alertam para o cuidado ao estacionar.

## Ergonomia: o triângulo da moto

Ergonomia é a relação entre três pontos: banco, guidão e estribos. Banco a 790 mm do chão (manual) e entre-eixos de 1.330 mm. Uma naked tem guidão alto e largo e as pernas pouco dobradas; esportivas inclinam o tronco para a frente. Para o modelo 3D, um boneco de referência (cabeça, tronco, braços e pernas simples) ajuda a ver se banco, guidão e estribos estão em proporção. As medidas dos estribos e do guidão em relação ao banco da FZ15 não constam da base.

## Estilo: naked e linhas do desenho

Naked é a moto sem carenagem de corpo inteiro: o motor e o quadro aparecem. O visual da FZ15 lembra a FZ25 e a linha MT (farol angular, tanque musculoso, rabeta curta). Cores da 2023 (ficha): preto, azul e vermelho. Linhas de estilo: tanque largo com recortes, banco em dois níveis, rabeta que sobe atrás, escape curto e farol de LED. Em modelagem, a silhueta lateral é o que mais pesa para a moto parecer a certa.

## Física da frenagem: transferência de carga

Na frenagem o peso vai para a frente. Variação da carga na roda dianteira: ΔF = m × a × h ÷ L (massa, desaceleração, altura do centro de gravidade e entre-eixos). Exemplo hipotético: m = 210 kg (moto de 135 kg mais piloto de 75 kg), a = 4,9 m/s², h = 0,6 m (estimativa), L = 1,33 m dá ΔF ≈ 464 N, perto de 47 kgf. Por isso o freio dianteiro faz a maior parte do trabalho e a roda traseira pode travar.

## Física da curva: inclinação e roda girando

Em curva constante, tan θ = v² ÷ (g × r). Exemplo: 54 km/h (15 m/s) em curva de raio 40 m dá tan θ = 225 ÷ 392,4 ≈ 0,573, ou θ ≈ 29,8° de inclinação (calculado). Rotação da roda: ω = v ÷ R. Com R = 0,296 m e 15 m/s, ω ≈ 50,7 rad/s, cerca de 484 rpm. Essas contas servem para animar a moto sem inventar dado: velocidade na tela, giro da roda proporcional e inclinação calculada.

## Contra-esterço e efeito giroscópico

Em velocidade, para inclinar a moto para um lado, o piloto empurra o lado do guidão para onde quer virar (contra-esterço): o guidão gira um pouco para o lado oposto, a moto cai para dentro da curva e depois o esterço acompanha. A roda girando tem momento angular (L = I × ω) que estabiliza a moto em linha reta. Em uma animação didática, é possível mostrar a roda girando e o guidão virando em pequenos ângulos, avisando que é ilustração.

## Materiais e acabamento (para pintar o modelo)

Quadro e balança em aço pintado; motor em alumínio fundido, com aletas escuras ou prateadas; garfo com tubo interno cromado ou prateado; escape em aço inox ou pintado; disco em aço inox; tanque e carenagem em plástico ou aço pintado; banco em espuma com capa; pneu em borracha preta fosca. No modelo v2 isso vira materiais: tinta (muito brilho), metal, cromo, plástico, borracha e vidro. A cor do tanque vermelho do modelo corresponde a uma das cores de 2023 (ficha).

## Tipos de moto: o que muda no modelo

Naked (guidão alto, sem carenagem), street (parecida, mais simples), esportiva (carenagem completa, guidão baixo), trail ou big trail (suspensão longa, roda dianteira maior, para terra), custom (garfo longo e inclinado, banco baixo), scooter (motor sob o banco, roda pequena). Para outra moto: troque as medidas-chave (entre-eixos, aros, curso das suspensões) e a silhueta do tanque, e mantenha a mesma ordem de construção. As fichas da FZ15 não valem para outra moto.

## Glossário rápido

ECU: central eletrônica do motor. DTC: código de falha. SOHC: um comando de válvulas no cabeçote. PMS e PMI: ponto morto superior e inferior do pistão. Caster: inclinação da coluna de direção. Trail: avanço do pneu no solo. Sag: afundamento da suspensão com carga. Pré-carga: compressão inicial da mola. Offset: afastamento do eixo do garfo em relação à coluna. JASO MA: norma de óleo para motor com embreagem em banho. VRLA: bateria selada regulada por válvula.

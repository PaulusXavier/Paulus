---
id: moto-3d-mecanismos
nome: Moto 3D: mecanismos, animação e vista explodida
quando: mecanismo moto 3d; vista explodida moto; explodida moto 3d; animar roda moto; girar roda moto; garfo comprime moto; mover garfo moto; animar garfo moto; animar corrente moto; animar pistão moto; mecanismos moto; animar garfo moto 3d; animar roda moto 3d; animar corrente moto 3d; animar pistão moto 3d; animar peça moto 3d
texto: sim
---
- Roda: gire a malha em torno do eixo z com ω = v ÷ R (rad/s) em cada quadro: ângulo += ω × dt. Disco e aro giram junto; pinça e garfo não.
- Garfo: mova o tubo interno ao longo do eixo da direção (RAKE ≈ 26°, estimativa), de 0 a 130 mm (curso da ficha). Balança e amortecedor: gire a balança em torno do pivô até 120 mm de curso na roda (ficha).
- Corrente: pinhão e coroa giram no mesmo sentido (a corrente liga por fora). A razão de velocidade é dentes do pinhão ÷ dentes da coroa; os dentes da FZ15 NÃO constam da base: deixe como parâmetro.
- Pistão (aproximação didática): y = (curso ÷ 2) × (1 − cos φ), com curso de 57,9 mm e φ o ângulo do virabrequim; no ciclo de 4 tempos, 720° por ciclo e comando a 360°. Biela e virabrequim exatos pedem o comprimento da biela, que não consta.
- Vista explodida: cada conjunto se desloca na direção EXTRA[id].ex por um fator de 0 a 1. Escolha direções que não escondam uma peça atrás da outra (roda para o lado e para a frente, escape para baixo e para trás, tanque para cima).
- Interação: clique seleciona o conjunto e abre a ficha; o raio-X (tecla X) mostra o que está atrás; o holograma (tecla H) deixa só as arestas.
- Se animar além do que o manual diz (por exemplo, abrir o motor), avise "ilustração".

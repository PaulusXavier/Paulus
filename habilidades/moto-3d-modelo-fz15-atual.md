---
id: moto-3d-modelo-fz15-atual
nome: Moto 3D: como o modelo FZ15 v2 está feito e o que melhorar
quando: modelo fz15 atual; código modelo fz15; melhorar modelo fz15; falta modelo fz15; peças modelo fz15; fz15 3d código; fz15 3d melhorar; modelo moto atual; melhorar modelo moto; falta modelo moto; constantes modelo moto; melhorar modelo 3d moto
texto: sim
---
- Arquivo: modelos/fz15-3d-didatico-v2.html, único, sem biblioteca e sem rede, motor 3D próprio em canvas (faces ordenadas por profundidade). Modos sólido, raio-X (X) e holograma (H); vistas 3/4, direita, esquerda, frente, traseira e topo; vista explodida; cor do tanque (azul, preto, vermelho, neutro); 8 lições; 12 perguntas; jogo de achar a peça; aba Revisão com histórico de manutenção, prazos por peça do manual (botão Ver na moto) aba Gastos (valor pago, comparação com a tabela Revisão Preço Fixo da Yamaha e gráficos), sincronização opcional entre aparelhos (Firebase da Agenda, cifrada com a senha do dono) e cópia de segurança em JSON.
- Unidades: metros; x = frente, y = cima, z = direita da moto; corrente do lado esquerdo. Constantes: WY = 0,30 (centro das rodas), FX = 0,67, RX = −0,66 (entre-eixos 1,33 m, igual ao manual), RAKE = 0,4538 rad ≈ 26° (estimativa, o manual não traz).
- 16 conjuntos com ficha do manual (texto, números e página): motor, vela, tanque, banco, bateria, farol, guidão, garfo, rodaD, rodaT, discoD, discoT, quadro, balança, corrente, escape. A ficha só mostra dado do manual.
- Já desenhado: pinças e mangueira de freio, garfo com mesas e guarda-lama, quadro em diamante, estribos, cavalete lateral, balança com amortecedor, motor com aletas, vela, tanque com laterais e tampa, banco com rabeta e alça, bateria e fusíveis, farol angular, painel, piscas, lanterna, guidão com manoplas, manetes e retrovisores, escape, corrente com coroas e rodas de 5 raios.
- Pela busca no código, ainda não aparecem pedais de câmbio e freio, suporte de placa nem paralama traseiro; conferir antes de propor.
- Melhorias: pedais; suporte de placa; constantes calibradas por foto; animação de garfo e amortecedor; pontos de lubrificação do manual; boneco de ergonomia; exportar OBJ.
- Pedido ao Claude: anexe o HTML e diga a peça, o conjunto, o material e o dado; depois rode os testes de modelos e de FZ15.

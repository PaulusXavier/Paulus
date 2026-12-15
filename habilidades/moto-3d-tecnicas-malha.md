---
id: moto-3d-tecnicas-malha
nome: Moto 3D: técnicas de malha para cada peça
quando: malha moto 3d; modelar tanque moto; modelar quadro moto; modelar roda moto; modelar escape moto; modelar banco moto; modelar farol moto; modelar peça moto 3d; revolução sweep; topologia moto; polígonos moto; técnica modelagem moto; modelar motor moto; modelar garfo moto; modelar guidão moto; modelar pedal moto
texto: sim
---
- Escolha a técnica pela forma: revolução para o que gira em torno de um eixo (pneu, aro, disco, pistão, bengala, coroa); varredura (sweep) de uma seção ao longo de uma curva para tubos (quadro, escape, guidão, mangueiras, cabos); seções transversais ligadas (loft) para formas orgânicas (tanque, banco, rabeta); caixas e cilindros para peças simples (bateria, tampas); "blob" achatado para pinça, retrovisor e lanterna.
- O modelo v2 usa exatamente isso: lathe e revolveLoop (revolução), sweep e tubo (varredura), box, taper, cyl e blob. Tanque e banco são listas de seções [x, y, meia-largura, meia-altura] ligadas por sweep; mais seções dão forma mais lisa e mais faces.
- Fluxo: desenhe o perfil ou a curva em metros, gere a malha, posicione com add(conjunto, malha, posição, rotação, escala, cor, material) e confira de lado, de frente e de cima.
- Simetria: modele um lado e espelhe (par((s) => ...) cria os dois lados com s = −1 e 1). A corrente e o escape ficam de um lado só.
- Peça nova (exemplo, pedal de câmbio): alavanca como tubo varrido do pivô até a ponta, ponta como cilindro pequeno de borracha, lado esquerdo (z negativo), conjunto quadro ou motor. O v2 ainda não tem pedais: é uma boa próxima peça.
- Orçamento de faces: o motor do v2 é canvas e ordena faces por profundidade; muitas faces deixam lento no celular. Mais segmentos só no que a câmera vê de perto.
- Depois de criar a peça: checar normais para fora (orient), ver no raio-X e no modo holograma, e testar a vista explodida.

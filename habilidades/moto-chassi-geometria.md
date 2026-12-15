---
id: moto-chassi-geometria
nome: Moto: quadro, caster, trail e entre-eixos
quando: caster moto; trail moto; quadro moto; geometria moto; direção moto; offset moto; entre-eixos moto; quadro diamante; chassi moto; caster moto 3d; trail moto 3d; quadro moto 3d; geometria moto 3d; geometria direção
texto: sim
---
- Quadro diamante (FZ15, ficha: em aço): tubo de direção, tubo principal, tubos laterais até o pivô da balança e subquadro traseiro. O motor ajuda na rigidez.
- Definições: caster é o ângulo da coluna de direção com a vertical; offset é o afastamento entre o eixo da coluna e o eixo do garfo; trail é a distância no chão entre o contato do pneu e o ponto onde o eixo da direção toca o solo.
- Fórmula: trail = (R × sen ε − offset) ÷ cos ε. Exemplo, que NÃO é da FZ15: R = 0,296 m, ε = 26°, offset 0,030 m dá trail ≈ 0,111 m (111 mm). Em geral, mais caster e mais trail dão estabilidade em linha reta e esforço maior para inclinar; menos, mais agilidade.
- O que a base tem: entre-eixos de 1.330 mm, vão livre do solo de 170 mm, banco a 790 mm, curso do garfo de 130 mm. NÃO consta: caster, trail, offset, distribuição de peso, altura do centro de gravidade.
- No modelo v2: RAKE = 0,4538 rad ≈ 26,0° é estimativa de modelagem; o eixo do garfo é fk(t) = [FX − sen(RAKE)·t, WY + cos(RAKE)·t]. Se o Paulo tiver uma foto lateral, meça o ângulo da bengala na foto e troque RAKE; marque na lição como estimativa.
- Entre-eixos longo dá estabilidade; curto, agilidade. Raio mínimo de giro da FZ15: 2,6 m (manual), relacionado ao ângulo máximo de esterço.
- Para desenhar o quadro: marque tubo de direção, pivô da balança e base do banco; ligue com tubos varridos (tubo()), espelhe os dois lados com par().

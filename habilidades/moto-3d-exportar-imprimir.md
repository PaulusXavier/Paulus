---
id: moto-3d-exportar-imprimir
nome: Moto 3D: exportar (OBJ, STL, glTF) e imprimir
quando: exportar moto 3d; obj moto 3d; stl moto; imprimir moto 3d; impressão 3d moto; glb moto; gltf moto; blender moto; exportar modelo moto; baixar modelo moto; impressora 3d moto
texto: sim
---
- O v2 guarda cada malha como vértices (v) e faces (f), às vezes quadriláteros. Para exportar, percorra as peças, junte vértices e faces e escreva o formato.
- OBJ: texto simples; "v x y z" para cada vértice e "f i j k" para cada face, com índices contando de 1. Abre no Blender e em visualizadores. Quadriláteros são aceitos.
- STL: só triângulos; divida cada quadrilátero em dois. É o formato comum de fatiadores de impressão. Sem cor nem material.
- glTF/GLB: bom para web, com cor e material. Tem mais trabalho de escrita (buffers, materiais), mas é o melhor para mostrar a moto em outro site.
- Antes de exportar: faces viradas para fora (orient), unidades (o v2 usa metros; programas de impressão esperam mm, então multiplique por 1.000), e eixo para cima (o v2 usa y para cima; alguns programas usam z).
- Impressão: moto de 2.000 mm em escala 1:10 tem 200 mm; em 1:12, cerca de 167 mm. Espessura mínima de parede em FDM em geral 1 a 2 mm no tamanho final: tubos finos do quadro e do garfo precisam ser engrossados. Divida em partes (rodas soltas, quadro, tanque) com encaixes.
- Malhas abertas (sem tampa) precisam de reparo antes de fatiar.
- O arquivo do modelo precisa continuar único e sem rede: o exportador deve ser um botão que gera o arquivo no navegador.

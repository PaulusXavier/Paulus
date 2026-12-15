---
id: modelo-3d-mapa-boa-vista
nome: Mapa 3D de Boa Vista (modelo didático)
quando: mapa 3d de boa vista; mapa boa vista 3d; maquete 3d de boa vista; bairros de boa vista 3d; mapa 3d dos bairros; mapa em relevo boa vista; dados mapa 3d boa vista; novo mapa 3d de bairros
texto: sim
---
- Existe um modelo pronto: "Boa Vista 3D · Edição Didática" (v1), no estilo do mapa de Roraima e do Sistema Solar: um arquivo .html que abre no navegador, sem internet. Quem pede "mapa 3D de Boa Vista" recebe o arquivo pelo botão de baixar, no aparelho; o código não passa pela IA.
- Traz: bairros em relevo (altura e cor por lugares, saúde, escolas, assistência social, área ou lugares por km²), ficha, ranking, lições, desafio, giro, zoom e modo plano.
- Números: contornos e lugares com nome vêm do OpenStreetMap (colaborativo, ODbL), guardados no Paulus (lidos em 14/11/2026). O bairro é ligado aos lugares só pelo nome; loteamentos, conjuntos e zona rural sem contorno ficam de fora e o mapa diz quantos são. Área (≈) e lugares por km² são calculados.
- Destacar no mapa (caixa no alto): digitar CRAS, CREAS, abrigos, CAPS, UBS, escolas... (vários com vírgula) faz os bairros com essas unidades subir e acender, uma cor por tipo; lista na aba Equip.; tecla / abre a caixa, Esc limpa. Vem do diretório do Argo, que não é completo: bairro apagado não é bairro sem serviço. O "mais próximo" é linha reta, não o território oficial do CRAS/CREAS.
- Tabela do usuário: aba Dados. Cola ou abre .csv; acha a coluna do bairro, soma, média ou conta linhas; liga só pelo nome inteiro (lista o que não achou). Dados ficam só na página.
- Leitura: altura exagerada, não é relevo. Mais lugares não quer dizer mais serviço: o mapa é incompleto e não é cadastro oficial. Cinza é sem registro, não zero. Endereço e telefone: diretório do Argo.
- Atualizar: "npm run montar:mapa-boa-vista" (notas em scripts/modelos/mapa-boa-vista.dados.json).
- Mapa de outra cidade: o motor serve, mas não monto sozinho arquivo de milhares de linhas; o arquivo se monta no Claude, anexando este mapa e pedindo "faça no estilo deste".
- Mapa não leva dado de pessoa nem de família, só contagem por bairro. Nada de ponto de residência.
- Português do Brasil. Número só o que a pessoa passou ou o arquivo traz; estimativa, marque.
- Vias, rios e parques: botões em Ferramentas e camadas por bairro (km de via, % parque, % água, km de rio), do OpenStreetMap. Só vias de 3 classes: rua de bairro não aparece; sem valor não é zero.

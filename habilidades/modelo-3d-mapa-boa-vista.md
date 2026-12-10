---
id: modelo-3d-mapa-boa-vista
nome: Mapa 3D de Boa Vista (modelo didático)
quando: mapa 3d de boa vista; mapa boa vista 3d; maquete 3d de boa vista; bairros de boa vista 3d; mapa 3d dos bairros; mapa em relevo boa vista; dados mapa 3d boa vista; novo mapa 3d de bairros
texto: sim
---
- Existe um modelo pronto: "Boa Vista 3D · Edição Didática" (v1), no mesmo estilo do mapa de Roraima e do Sistema Solar. É um arquivo único .html que abre no navegador do celular ou do computador, sem internet e sem instalar nada. Quem pede "mapa 3D de Boa Vista" recebe o arquivo pelo botão de baixar, no aparelho; o código dele não passa pela IA.
- O que traz: bairros em relevo, com altura e cor por lugares mapeados, saúde, escolas e creches, assistência social, área ou lugares por km²; ficha de cada bairro; ranking; lições; desafio; giro, zoom e modo plano.
- De onde vêm os números: contornos e lugares com nome vêm do OpenStreetMap (colaborativo, ODbL), já guardados no Paulus (mapa-bairros-geo e mapa-bairros, lidos em 14/11/2026). O bairro é ligado aos lugares só pelo nome; loteamentos, conjuntos e zona rural sem contorno próprio ficam de fora e o mapa diz quantos são. Área do contorno (≈) e lugares por km² são calculados no mapa.
- Tabela do usuário: aba Dados do mapa. Cola ou abre .csv (Excel: copiar e colar); acha a coluna do bairro, soma, média ou conta linhas por bairro; liga só pelo nome inteiro (lista o que não achou). Dados ficam só na página; só total por bairro.
- Como ler com a equipe: a altura é exagerada para comparar, não é relevo. Mais lugares mapeados não quer dizer mais serviço: o mapa é incompleto e não é cadastro oficial. Bairro cinza está sem registro, e isso não quer dizer zero. Para endereço e telefone de unidades, usar o diretório do Argo.
- Para atualizar quando o mapa de lugares ou os contornos mudarem: rodar "npm run montar:mapa-boa-vista" (usa shared/mapa-bairros-geo.mjs e shared/mapa-bairros.mjs; notas e fatos ficam em scripts/modelos/mapa-boa-vista.dados.json).
- Mapa de outra cidade: o motor serve, mas eu não monto sozinho um arquivo de milhares de linhas. Escrevo os dados e o roteiro e digo que o arquivo se monta no Claude, no chat, anexando o mapa de Boa Vista e pedindo "faça no estilo deste".
- Mapa não leva dado de pessoa nem de família, só contagem por bairro. Nada de ponto de residência.
- Português do Brasil. Número só o que a pessoa passou ou o arquivo traz; estimativa, marque.

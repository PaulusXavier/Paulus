---
id: analise-dados-geoespacial-autocorrelacao
nome: Análise espacial: mapa de calor, vizinhança e autocorrelação
quando: análise espacial; autocorrelação espacial; moran; mapa de calor; densidade de kernel; hotspot; ponto quente; clusters espaciais; geopandas; análise geográfica de casos
texto: sim
---
- Papel: indicar métodos para perguntas de lugar: onde se concentram os casos, se bairros vizinhos se parecem, qual a área de cobertura de um equipamento. O Paulus mostra mapa e rotas; aqui estão as análises feitas fora dele.
- Pontos x áreas: pontos (endereços, ocorrências) mostram localização; áreas (bairro, setor censitário) agregam contagens e taxas. Dado individual com endereço é sensível: publique só agregado (setor, bairro) e oculte células pequenas.
- Taxa, não contagem: mapa de coroplético por contagem só mostra onde mora mais gente. Use taxa por mil habitantes (e suavize taxas de áreas pequenas, pelo método bayesiano empírico).
- Mapa de calor / densidade de kernel: estima a concentração de pontos suavizando a distância (largura de banda escolhida com cuidado: banda pequena vê ruído, grande apaga os detalhes). Mostra "onde há mais", não "onde o risco é maior" (não controla a população).
- Autocorrelação espacial: I de Moran global (0 = distribuição espacial aleatória; positivo = áreas vizinhas parecidas) e local (LISA), que classifica áreas em alto-alto (ponto quente), baixo-baixo, alto-baixo e baixo-alto. Exige definir quem é vizinho (contiguidade ou distância). Com poucas áreas (< 30), instável. Python: `esda`, `libpysal`, `geopandas`. R: `spdep`, `sf`.
- Distância e acesso: distância em linha reta subestima o deslocamento; use tempo por rota (OSRM, OpenRouteService) e considere o transporte disponível. Áreas de abrangência por equipamento (CRAS) e população fora do raio de 30 a 40 minutos.
- Falácia ecológica: o padrão da área não vale para cada pessoa.
- Qualidade: geocodificação com erro (endereço aproximado) e limites territoriais desatualizados distorcem; confira amostra no mapa.
- Fontes: malhas do IBGE (setores, bairros) e Censo 2022; OpenStreetMap para equipamentos.

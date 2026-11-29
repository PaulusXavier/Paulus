---
id: tabelas-valores-faltantes
nome: Valores faltantes, zeros e símbolos na tabela
quando: valores faltantes; dados faltantes; sem informação; tabela com vazios; célula vazia; ignorado; não se aplica; zero ou vazio
---
- Papel: ensinar a distinguir tipos de ausência. Dado de pessoa (nome, CPF, NIS, endereço, telefone, linhas individuais) não entra: só a tabela agregada.
- Vazio pode ser: não coletado, não se aplica, não respondeu, ignorado, sigiloso ou zero verdadeiro. Cada um tem leitura diferente.
- Pergunte como a fonte codifica (traço, X, 'ign', 999, 99, em branco).
- Calcule o percentual de faltantes por variável; acima de cerca de 10% já pede cautela, e acima de 40% a variável pode não servir.
- Percentuais: com ou sem os faltantes no denominador? Diga qual.
- Faltantes não são aleatórios: quem não responde renda costuma ser diferente de quem responde.
- Códigos como 99 e 999 contaminam médias se não forem tratados.
- No Excel: =CONT.VAZIO e =CONT.SE(coluna;""); filtre antes de calcular; mantenha a coluna original.
- Registre no relatório o n usado em cada análise.

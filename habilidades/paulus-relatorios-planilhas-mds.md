---
id: paulus-relatorios-planilhas-mds
nome: Console — Relatórios locais, etapa 7: Planilhas do MDS guardadas
quando: planilhas do mds relatórios locais; planilha mds guardada; repercussão por técnico do cras planilha; filtrar por bairro planilha mds; backup planilhas mds
apps: paulus
---
- A etapa 7 organiza a planilha bruta de Repercussão por técnico do CRAS e guarda uma cópia só neste navegador (IndexedDB). Nada vai à nuvem nem à IA.
- Passo a passo: enviar a planilha (.xlsx, .xls ou .csv, até 5 MB); o programa baixa "Repercussão [Mês] de [Ano] (CRAS Cristiana).xlsx", com a aba Resumo do território (fórmulas) e uma aba por técnico; bairro não reconhecido aparece no aviso.
- Planilha guardada: escolher na lista; Baixar organizada baixa de novo; Apagar esta remove (pede confirmação e não dá para desfazer).
- Filtrar por bairro: Ctrl ou Command para vários; Baixar planilha filtrada. Sem escolha, baixa completa.
- Relatórios individuais dos técnicos gerais: Gerar PDF por técnico, um PDF por aba num ZIP, no formato da etapa 3. O Território Volante fica de fora (etapas 2 e 3). A caixa Visita vem marcada.
- Backup: Baixar backup (.json), mesmo formato do Anona (os dois apps leem o arquivo um do outro); Restaurar backup só acrescenta o que falta e valida cada campo. O backup tem dados pessoais: guardar em lugar seguro.
- A cópia guardada tem NIS, CPF e nomes. Fechar a janela não apaga; limpar os dados do navegador apaga, então fazer o backup antes.

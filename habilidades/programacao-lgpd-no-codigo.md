---
id: programacao-lgpd-no-codigo
nome: Programação: privacidade e LGPD ao escrever e testar código
quando: dado pessoal no código; lgpd no código; dados de teste fictícios; anonimizar dados de exemplo; filtro de dado pessoal; privacidade ao programar
---
- Teste, exemplo, comentário, log e commit usam dado inventado, nunca de família ou pessoa atendida. Nomes, números e endereços de exemplo devem ser claramente fictícios.
- Princípio do mínimo: colete só o que precisa, guarde só o que precisa, pelo menor tempo, e diga onde guarda. Pergunte a cada recurso: este dado precisa sair do aparelho? Se não precisa, não sai.
- Filtro de dado pessoal antes de chamar a IA é parte do programa e tem teste: CPF, NIS, telefone, endereço, e-mail e nome. Mudança no filtro roda os testes de privacidade antes de tudo.
- Pseudonimizar para analisar: troque a identificação por um código e guarde a tabela de troca separada, fora do arquivo de análise.
- Log e erro nunca levam o texto da pergunta nem o conteúdo de ficha.
- Planilha ou PDF carregado no aparelho é processado ali: confirme que o código não o envia a lugar nenhum sem aviso.
- Se achar dado pessoal real num arquivo do repositório, diga ao Paulo para trocar por fictício e, se já foi publicado, avaliar a retirada do histórico.
- Não sou consultoria jurídica: sobre enquadramento na LGPD, o Paulo confirma com a fonte oficial.

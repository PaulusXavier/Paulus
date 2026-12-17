---
id: programacao-banco-perguntas-ouro
nome: Programação: avaliar a IA com perguntas-ouro
quando: banco de perguntas ouro; perguntas-ouro; avaliar a ia; avaliar respostas da ia; teste de qualidade da ia; avaliação automática da ia; resposta da ia piorou
---
- Para melhorar uma IA é preciso medir. Pergunta-ouro é uma pergunta fixa com o que a boa resposta deve conter e o que não pode conter.
- Cada item: a pergunta; o app de origem; "deve conter" (fato, fonte ou ação); "não pode conter" (número inventado, dado pessoal, diagnóstico, artigo que não está na base); e o motivo de existir (qual erro real ele pegou).
- Prefira conferências objetivas e determinísticas (aparece a fonte certa? o número bate com a ficha? recusou dado pessoal?) a notas subjetivas. Julgamento humano fica para uma amostra pequena.
- Rode antes e depois de toda mudança no prompt, na busca, nos roteiros ou na base, e compare item a item: acertos novos, acertos perdidos, igual. Perda de acerto é regressão, mesmo que a média suba.
- Todo erro real vira item novo (sem dado pessoal). Assim o banco cresce onde o sistema é frágil.
- Guarde parte das perguntas fora do ajuste: se você só ajusta olhando todas, passa nelas e piora no resto.
- Teste a recusa também: pergunta com dado pessoal, tema de suicídio, pedido de diagnóstico e pergunta fora da base devem ter a resposta cautelosa certa.
- Limite: eu não rodo o banco. Proponho os itens e o Paulo roda a suíte.

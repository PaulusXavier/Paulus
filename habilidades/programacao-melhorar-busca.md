---
id: programacao-melhorar-busca
nome: Programação: melhorar a busca de trechos da base
quando: melhorar a busca; busca não acha o trecho; trecho errado na resposta; ajustar a busca de normas; sinônimos na busca; busca traz o trecho errado
---
- A busca escolhe os trechos que a IA recebe. Se ela traz o trecho errado, a resposta sai errada mesmo com IA boa: investigue a busca antes do prompt.
- Meça assim: monte uma lista de perguntas com o trecho certo esperado; veja em que posição ele aparece (primeiro, entre os três primeiros, ausente). Acerto no primeiro lugar é a medida principal.
- Causas comuns: pergunta com palavra diferente da do texto (sinônimo ou sigla); título do trecho vago; trecho grande demais, que dilui o assunto; palavra comum pesando como se fosse rara.
- Ajustes, do mais barato ao mais caro: título claro no `## trecho`; sinônimo ou sigla na tabela de siglas; dividir trecho em dois assuntos (limite de 700 caracteres); ajustar pesos no código da busca.
- Mexer no código da busca pode piorar perguntas que iam bem: rode a suíte inteira e as perguntas-ouro antes e depois.
- Gatilho de habilidade é outro mecanismo (todas as palavras do gatilho precisam aparecer); não misture os dois no diagnóstico.
- Se o trecho certo não existe na base, não adianta ajustar a busca: o caminho é acrescentar o documento.

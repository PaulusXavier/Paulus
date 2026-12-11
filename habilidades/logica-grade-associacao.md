---
id: logica-grade-associacao
nome: Quem é quem (grade de associação) e problemas de dicas cruzadas
quando: quem é quem; grade lógica; não necessariamente nessa ordem; tabela de associação; cada um tem uma profissão; cada pessoa mora em; quem é a médica; associar nomes e profissões
texto: sim
---

## Como abordar

Veja o problema como uma tabela: cada categoria (nomes, profissões, cidades, cores) tem N valores, e cada pessoa tem **exatamente um de cada, sem repetir**. Cada dica vira "sim" (X é Y) ou "não" (X não é Y) numa grade.

## Método

- Um "sim" preenche a célula e risca o resto da linha e da coluna. Um "não" risca só uma célula.
- Comece pelas dicas que mais restringem. Linha ou coluna com uma só célula livre: a resposta é essa.
- "X não é Y nem Z" são dois "nãos". "Nem X nem Y é Z" são dois "nãos" em Z. "X é Y ou Z" não diz qual: anote as duas e, quando uma cair, a outra é certa. "Ou um ou outro, mas não os dois" é ou exclusivo.
- Com mais de duas categorias, resolva duas a duas e ligue as tabelas pelas dicas que citam valores de categorias diferentes ("quem é médica mora em Pacaraima").
- Travou? Suponha uma célula e siga. Se chegar a uma contradição, o contrário é certo (redução ao absurdo).
- **Conte as soluções.** Se as dicas não bastam, diga que a resposta não é única e mostre o que fica decidido e o que fica em aberto. Exemplo: "Ana não é médica, Bia não é advogada, Carla não é professora" admite **duas** soluções (são os 2 arranjos sem ninguém na própria letra), então falta uma dica.
- Se duas dicas se contradizem, aponte quais.
- Confira relendo **todas** as dicas com a resposta final.
- Dica de comparação ou posição ("mais velha que", "ao lado de", "antes de") pede uma linha ordenada: use o método de enigmas de casas.

O aparelho resolve este formato (`shared/logica-associacao.mjs`): conta as soluções por busca exaustiva e confere cada dica. Dicas de comparação ele não lê; lista como não lidas.

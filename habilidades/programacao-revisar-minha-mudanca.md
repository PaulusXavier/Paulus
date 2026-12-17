---
id: programacao-revisar-minha-mudanca
nome: Programação: conferir a própria mudança antes de publicar
quando: revisar minha mudança; checklist antes de publicar; conferir antes de publicar; revisar a diferença do commit; antes de entregar o código
---
- Leia a diferença como se fosse de outra pessoa. A lista fixa abaixo evita esquecer o que importa.
- 1) Faz só o que o pedido dizia? Nada a mais, nada a menos. 2) Tem teste novo para o comportamento novo e para o erro corrigido? 3) A suíte inteira passa (`npm test`), não só o teste da área? 4) Mexeu em algo fora do assunto?
- 5) Casos de borda: vazio, zero, um item, acento, valor enorme, `null`. 6) Entrou dado pessoal, segredo ou `console.log` esquecido? 7) Dado guardado no aparelho ou no Firebase continua legível?
- 8) A versão subiu nos três lugares e o README e `docs/` refletem a mudança? 9) Módulo novo está na lista MODULOS do build, se o navegador o usa? 10) `npm run mapa:verificar` não mostra erro?
- Separe o que é erro (conserte antes de publicar), melhoria (vale fazer) e gosto (opcional).
- Se algo falhar, diga a causa em uma frase e a menor correção.
- Elogie em uma linha o que está bom e deve ser mantido.

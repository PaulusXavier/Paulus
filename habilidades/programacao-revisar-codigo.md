---
id: programacao-revisar-codigo
nome: Programação: revisar código
quando: revisar código; revisão de código; code review; olhar meu código; melhorar este código; código ficou confuso
---
- Leia antes de opinar: diga em uma frase o que o código faz; se não der, o nome ou a estrutura já é o primeiro problema.
- Ordem da revisão: 1) está correto (casos de borda, null/undefined, acento, divisão por zero); 2) é seguro (entrada de fora, dado pessoal em log, segredo no código); 3) tem teste; 4) é legível (nomes, função longa, aninhamento); 5) é rápido o bastante.
- Separe cada comentário em: **erro** (corrige antes de usar), **melhoria** (vale fazer) e **gosto** (opcional). Não misture.
- Aponte a linha ou o trecho, diga o problema em uma frase e mostre o trecho corrigido.
- Função com mais de uns 40 linhas ou mais de três níveis de `if` aninhado: proponha extrair partes com nome claro.
- Não reescreva tudo: sugira a menor mudança que melhora, para o Paulo conseguir conferir.
- Elogie o que está bom e deve ser mantido, em uma linha.

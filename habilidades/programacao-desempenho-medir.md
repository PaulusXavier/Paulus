---
id: programacao-desempenho-medir
nome: Programação: app lento, medir e otimizar
quando: otimizar desempenho; performance do código; código lento; página pesada no celular; medir tempo de execução; profile do código; app lento para otimizar
---
- Regra de ouro: medir antes de otimizar. Quem otimiza no palpite mexe no lugar errado.
- Medir no navegador: `performance.now()` antes e depois, ou o painel Desempenho do DevTools. Em Node: `console.time`, ou `node --cpu-prof`. Rode várias vezes e use a mediana.
- Meça no aparelho que importa (o celular Android do Paulo), não só no computador: o celular é muito mais lento e tem pouca memória.
- Achado o ponto lento, escolha entre: fazer menos (não repetir a conta, guardar o resultado), fazer depois (carregar sob demanda o que poucos usam), fazer em outro lugar (trabalho pesado fora da thread da tela, em Web Worker).
- Lista grande: não monte milhares de elementos de uma vez; mostre por páginas ou só o que está visível.
- Armazenamento do navegador enche: música, PDF e foto grandes não devem ser copiados para dentro dele quando dá para ler o arquivo direto.
- Rede: reduza o tamanho (compactar, carregar só o necessário) e use cache com versão.
- Depois de otimizar, rode os testes: ganho de tempo que muda o resultado é erro, não otimização.

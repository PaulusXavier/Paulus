# Anotações e lista de compras (Firebase)

> **Uso individual, sem fins comerciais.** O Paulus é um projeto pessoal de Paulo Xavier e **só ele o usa**. Não é um serviço oferecido ao público nem vendido; o repositório é público apenas por conveniência de publicação. Veja [USO-INDIVIDUAL.md](../USO-INDIVIDUAL.md).

O Paulus guarda anotações pessoais (ex.: itens do supermercado) no **Firestore do mesmo projeto Firebase do login**.
O navegador fala direto com o Firebase usando o seu login; **nada passa pelo Worker nem pela IA**. Só funciona com o login pelo Firebase.
Não é lugar para dado de família: use só para listas e lembretes pessoais.

## 1. Publique esta regra (obrigatório)
Firebase Console → Firestore Database → Regras. **Acrescente** este bloco dentro de `match /databases/{database}/documents { ... }`, sem apagar as regras dos outros apps:

```
match /paulus_notas/{uid}/itens/{id} {
  allow read, write: if request.auth != null && request.auth.uid == uid;
}
```
Cada pessoa lê e grava só a própria lista. Sem a regra, o Paulus avisa que o Firebase recusou o acesso.

## 2. Como usar (por texto ou por voz)
- Botão de lista no cabeçalho: abre o painel **em tela cheia** (no computador, também tira a barra do navegador; o botão no canto alterna). Duas listas: **Agenda e tarefas** e **Lista de compras**.
- No painel: clique na caixa **ou no texto** para concluir (o risco aparece na hora; o Firebase confirma depois e, se falhar, desfaz); lápis edita; lixeira apaga (com **Desfazer**); filtros Todas/Pendentes/Concluídas; busca; **Concluir todas** e **Apagar concluídas** (cada uma é uma única chamada ao Firebase); **Ditar**. Em tarefas, separe várias com `;` (a vírgula e o "e" não dividem mais uma tarefa); em compras, vírgula e "e" continuam dividindo.
- Esc fecha (primeiro limpa a busca, se houver).

### Agenda e tarefas: prazos, repetição e adiar
- **Prazo no próprio texto** (só em tarefas; compras não mudam): "ligar para a escola amanhã às 14h" vira tarefa + data + hora. Entende hoje/amanhã/depois de amanhã, dias da semana ("na segunda", "até sexta"), "15/12", "dia 5 de janeiro", "dia 10", "em 3 dias", "fim do mês", "às 14h", "17:30", "9 da manhã", "meio-dia", "de manhã/à tarde/à noite". Só hora (sem data) vale hoje, ou amanhã se já passou.
- **Repetição**: "todo dia", "dias úteis", "toda segunda e quarta", "todo dia 10" (mensal), "toda semana", "todo mês", "todo ano", "a cada 2 semanas". Ao **concluir** uma tarefa que se repete, ela não some: vai para a próxima data (e **reabrir** volta à data anterior).
- **Urgente**: palavra "urgente" ou "!" no fim.
- **Painel**: tarefas agrupadas em Atrasadas, Hoje, Amanhã, Esta semana, Mais adiante e Sem data; etiquetas de data, repetição e urgência em cada linha; filtro **Hoje**; barra de **atrasadas** com "Para hoje" / "Para amanhã" (com Desfazer); o **relógio** adia (hoje, amanhã, em 3 dias, próxima segunda, em 1 semana ou outra data); o **lápis** abre o editor completo (texto, data, hora, repete, urgente). O aviso de pendências mostra o prazo e quantas estão atrasadas.
- **Voz/texto**: "tarefas de amanhã" · "agenda de segunda" · "tarefas atrasadas" · "tarefas urgentes" · "o que tenho esta semana" · "adiar preparar a reunião para segunda às 10h" · "agendar dentista sexta às 15h".
- Os itens antigos (sem data) continuam valendo. Campos novos no documento, todos opcionais: `data` (AAAA-MM-DD), `hora` (HH:MM), `repete`, `prioridade`. **A regra de segurança não muda.**
- "adicionar leite, pão e ovos na lista" · "preciso comprar sabão em pó" · "comprar café"
- "o que falta comprar?" · "ver minha lista"
- "comprei o leite" · "marcar arroz como comprado"
- "apagar leite da lista" · "apagar as concluídas" · "limpar a lista" (pede confirmação)
No modo voz, a resposta também é falada.

## Uso no celular (Android)
- O campo de digitar fica **embaixo**, ao alcance do polegar; ao tocá-lo, o resumo e as ações somem para sobrar espaço para a lista. Depois de adicionar, o teclado continua aberto para o próximo item.
- **Deslize** uma linha para a **direita** para concluir (ou reabrir) e para a **esquerda** para apagar (com **Desfazer**). O aparelho vibra de leve ao passar do ponto. A rolagem vertical continua normal. Uma dica aparece uma única vez.
- Alvos de toque de 44 a 56 px, caixa de marcar maior, texto de 17 px (campos com 16 px ou mais, para o Android não dar zoom ao digitar).
- O botão/gesto **Voltar** do Android fecha o painel em vez de sair do Paulus.
- A **busca** só aparece com 8 ou mais itens (ou com texto digitado); o aviso de desfazer/erro é uma barra flutuante acima do campo.
- Celular deitado: cabeçalho e linhas mais compactos. Respeita o recorte da tela (notch) e a barra de gestos.

## 3. Desempenho
- Marcar, editar, adicionar e apagar mudam a tela na hora; as gravações vão em lote (`batchWrite`, até 400 por chamada) e, se o lote não estiver disponível, uma a uma.
- A lista é lida em páginas (antes só os 300 primeiros apareciam) e atualizada em segundo plano ao abrir, se passaram 45 s.
- O desenho reaproveita as linhas existentes em vez de refazer tudo a cada clique.

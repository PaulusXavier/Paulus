# Meu apartamento (parcelas do autofinanciamento)

> Uso individual. Botão de casa no cabeçalho do console (`#ap2`). Os dados ficam no aparelho (localStorage) e, com o login do Firebase, sincronizam entre aparelhos. Nada passa pelo Worker nem pela IA.

## Regra do Firebase (para sincronizar)
Firebase Console → Firestore Database → Regras. **Acrescente**, sem apagar as outras:

```
match /paulus_apto/{uid}/dados/{doc} {
  allow read, write: if request.auth != null && request.auth.uid == uid;
}
```
Sem a regra, o painel avisa e continua salvando só neste aparelho.

## Como usar
- **Parcelas**: resumo (próxima parcela, pagas, faltam, atraso com estimativa de multa 2% + juros 1% a.m.), barras de progresso (parcelas e autofinanciamento com a entrada) e a lista mês a mês. Marque a caixa para dar a parcela como paga; o lápis registra data, **valor realmente pago** (o boleto sofre reajuste INCC/IGP-M) e observação.
- **Contrato**: dados do imóvel, valores, prazos (obra 30/04/2028 + tolerância de 180 dias), reajuste, atraso e rescisão.
- **Números**: o contrato inteiro numa barra (já pago, parcelas que faltam, saldo das chaves), quanto já foi pago e quanto falta (a preço fixo do contrato; a entrada de R$ 100.000 conta como paga), média/maior/menor parcela, reajuste acumulado com estimativa das parcelas que faltam, pontualidade (em dia, atrasos, média de dias), ano a ano e um gráfico parcela a parcela.
- **Anotações**: texto livre (até 2000 caracteres), geral ou ligado a uma parcela; editar e apagar. Ficam no Firebase, no mesmo documento do contrato (`paulus_apto/{uid}/dados/contrato`), então **não precisa de regra nova**. Dois aparelhos: as anotações são unidas por id e vale a edição mais recente.
- **Memorial**: acabamentos e instalações do memorial descritivo (dados gerais, seu apartamento Tipo 01, esquadrias, instalações, áreas comuns, o que a construtora entrega e o que não).
- **Avisos** (em Ajustes): notificação 3 dias antes, 1 dia antes e no dia do vencimento (e outro prazo à escolha), na hora definida (padrão 09:00), e uma vez por dia enquanto a parcela estiver em atraso. Só avisa de parcela não paga. Funciona com o Paulus aberto ou em segundo plano (confere a cada minuto) e ao abrir o app; com o app totalmente fechado precisaria do Web Push do Worker (PUSH.md). Permita as notificações no aparelho; "Testar aviso" confere.
- **Ajustes**: quantidade, valor, dia do vencimento e mês da 1ª parcela; baixar cópia .json.

Padrão: 24 parcelas de R$ 1.993,70, vencimento dia 14, a partir de 04/2026 (termina em 03/2028). O contrato fala em 15/04/2026 para a primeira; se o boleto for até 04/2028, ajuste para 25 parcelas.

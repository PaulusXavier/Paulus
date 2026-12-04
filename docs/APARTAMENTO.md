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
- **Parcelas**: botão **Abrir Obra Prima (boletos)** no topo, que leva ao portal do cliente da construtora (https://www.obraprimaweb.com.br/portalcliente/cnrinc), de onde saem os boletos. No chat, basta digitar **obra prima** (ou "abrir obra prima") para abrir o mesmo site. Só o endereço: login e senha ficam no próprio site. Resumo (próxima parcela, pagas, faltam, atraso com estimativa de multa 2% + juros 1% a.m.), barras de progresso (parcelas e autofinanciamento com a entrada) e a lista mês a mês. Marque a caixa para dar a parcela como paga; o lápis registra data, **valor realmente pago** (o boleto sofre reajuste INCC/IGP-M) e observação.
- **Orçamento**: base de cálculo e gráficos. Mostra o valor total, o que já foi pago (entrada + parcelas pagas), o que falta (parcelas restantes + saldo das chaves), quanto guardar por mês até as chaves e o custo total projetado. Gráficos: rosca do contrato, parcelas mês a mês, caminho acumulado até o valor total e barra de custo total. Simulador do saldo (SAC e Price) com comprometimento da renda, e custos extras (ITBI, escritura, móveis…). As premissas (INCC estimado, recursos próprios/FGTS, juros, prazo, renda, extras) ficam no mesmo documento do Firebase (campo `orc`), então sincronizam junto. Também tem: **Em resumo** (o quadro da situação em frases), **plano de poupança até as chaves** (quanto você junta guardando todo mês, com rendimento opcional, quanto cobre do saldo e quanto precisaria guardar; o botão leva o total para "recursos próprios"), **comparação de prazos** do financiamento, gráfico do **saldo devedor** (SAC x Price) e o bloco **Levar com você** (copiar o resumo e baixar a planilha .csv). O financiamento só entra no custo total se você marcar "Vou financiar o saldo no banco". Tudo é estimativa: a simulação oficial é a do banco.
- **Contrato**: dados do imóvel, valores, prazos (obra 30/04/2028 + tolerância de 180 dias), reajuste, atraso e rescisão.
- **Memorial**: acabamentos e instalações do memorial descritivo (dados gerais, seu apartamento Tipo 01, esquadrias, instalações, áreas comuns, o que a construtora entrega e o que não).
- **Ajustes**: quantidade, valor, dia do vencimento e mês da 1ª parcela; baixar cópia .json.

Padrão: 24 parcelas de R$ 1.993,70, vencimento dia 14, a partir de 04/2026 (termina em 03/2028). O contrato fala em 15/04/2026 para a primeira; se o boleto for até 04/2028, ajuste para 25 parcelas.

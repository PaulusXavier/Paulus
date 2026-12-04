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
- **Parcelas**: no topo, a **próxima parcela** em destaque (data, valor, prazo, quantas estão em atraso) com **Pegar boleto** (abre o portal Obra Prima, https://www.obraprimaweb.com.br/portalcliente/cnrinc, de onde saem os boletos) e **Registrar pagamento**. O botão **Boletos** da barra de cima leva ao mesmo portal de qualquer aba, e no chat basta digitar **obra prima**. Só o endereço: login e senha ficam no próprio site. Abaixo: pagas, faltam e em atraso (com estimativa de multa 2% + juros 1% a.m.), barras de progresso (parcelas e autofinanciamento com a entrada) e a lista mês a mês, com **filtros** (A pagar, Em atraso, Pagas, Todas). Marque a caixa para dar a parcela como paga; o lápis registra data, **valor realmente pago** (o boleto sofre reajuste INCC/IGP-M) e observação. **Já paguei várias?** marca de uma vez todas as parcelas até a escolhida (valor fixo e data do vencimento) e tem **Desfazer**. **📅 Calendário** baixa um arquivo .ics com o vencimento de cada parcela em aberto e alarmes 3 dias antes, 1 dia antes e no dia (abre no Google Agenda e no calendário do Android). No computador a tela vira duas colunas (resumo à esquerda, lista à direita); as abas funcionam com as setas do teclado.
- **Orçamento**: base de cálculo e gráficos. Mostra o valor total, o que já foi pago (entrada + parcelas pagas), o que falta (parcelas restantes + saldo das chaves), quanto guardar por mês até as chaves e o custo total projetado. Gráficos: rosca do contrato, parcelas mês a mês, caminho acumulado até o valor total e barra de custo total. Simulador do saldo (SAC e Price) com comprometimento da renda, e custos extras (ITBI, escritura, móveis…). As premissas (INCC estimado, recursos próprios/FGTS, juros, prazo, renda, extras) ficam no mesmo documento do Firebase (campo `orc`), então sincronizam junto. Também tem: **Em resumo** (o quadro da situação em frases), **plano de poupança até as chaves** (quanto você junta guardando todo mês, com rendimento opcional, quanto cobre do saldo e quanto precisaria guardar; o botão leva o total para "recursos próprios"), **comparação de prazos** do financiamento, gráfico do **saldo devedor** (SAC x Price) e o bloco **Levar com você** (copiar o resumo e baixar a planilha .csv). O financiamento só entra no custo total se você marcar "Vou financiar o saldo no banco". Tudo é estimativa: a simulação oficial é a do banco.
- **Contrato**: dados do imóvel, valores, prazos (obra 30/04/2028 + tolerância de 180 dias), reajuste, atraso e rescisão.
- **Condomínio**: entrega das chaves (data prevista, dias que faltam, tempo decorrido desde a assinatura e limite com a tolerância), resumo do seu apartamento com botão para o mapa, os diferenciais do condomínio e os contatos e links (Obra Prima, WhatsApp e telefone do plantão de vendas, site, tour virtual e vídeo). Os dados do site https://parquedoriobranco.com.br/ foram consultados em 03/12/2026 e ficam no objeto `SITE` do `apartamento.js`; o site é material de venda e pode mudar, então vale o contrato. No chat, **parque do rio branco** abre o site e **tour virtual** abre o tour.
- **Memorial**: acabamentos e instalações do memorial descritivo (dados gerais, seu apartamento Tipo 01, esquadrias, instalações, áreas comuns, o que a construtora entrega e o que não).
- **Ajustes**: quantidade, valor, dia do vencimento e mês da 1ª parcela; baixar cópia .json.

Padrão: 24 parcelas de R$ 1.993,70, vencimento dia 14, a partir de 04/2026 (termina em 03/2028). O contrato fala em 15/04/2026 para a primeira; se o boleto for até 04/2028, ajuste para 25 parcelas.

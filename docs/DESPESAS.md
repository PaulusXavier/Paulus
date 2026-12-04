# Minhas despesas (contas fixas do mês)

> Uso individual. Botão de recibo no cabeçalho do console (`#dp`, grupo "Meu dia a dia"). Os dados ficam no aparelho (localStorage) e, com o login do Firebase, sincronizam entre aparelhos. Nada passa pelo Worker nem pela IA.

## Despesas que já vêm cadastradas (valem desde 12/2026)
| Despesa | Vence | Observação |
|---|---|---|
| Água e esgoto | dia 1 | valor varia: informe ao marcar como paga |
| Internet | dia 2 | |
| Energia | dia 3 | pagamento na agência virtual da Âmbar: https://agenciavirtual.ambarenergia-rr.com.br/ |
| Aluguel | dia 5 | |

## Regra do Firebase (para sincronizar)
Firebase Console → Firestore Database → Regras. **Acrescente**, sem apagar as outras:

```
match /paulus_despesas/{uid}/dados/{doc} {
  allow read, write: if request.auth != null && request.auth.uid == uid;
}
```
Sem a regra, o painel avisa e continua salvando só neste aparelho.

**Como a sincronização funciona:** é o mesmo login do Firebase do Paulus (entre com a conta nos aparelhos). Cada alteração é enviada ~1 s depois para `paulus_despesas/{uid}/dados/contas`. Outros aparelhos recebem os dados mais novos ao abrir o app, ao voltar para ele e a cada minuto com o painel aberto (sem apagar o que você estiver digitando). Vale a alteração mais recente. O rodapé do painel mostra o estado ("Sincronizado 15:50").

## Como usar
- **Mês**: setas ‹ › trocam de mês e **Hoje** volta ao atual. No topo, a **próxima despesa** (data, valor, prazo) com **Registrar pagamento** e, quando a despesa tem site, o botão para abrir o site (na Energia: **⚡ Abrir a Âmbar**). Abaixo: pagas, faltam, em atraso e barra do mês. Marque a caixa para dar como paga; se a despesa não tem valor padrão, o editor abre para você digitar o valor. O lápis ✎ registra data, valor realmente pago e observação; o ↗ abre o site de pagamento. Aviso vermelho quando há despesa em atraso em outros meses. **📅 Calendário** baixa um arquivo .ics com um lembrete que **se repete todo mês** (1 dia antes e no dia).
- **Contas**: cadastre outras despesas (nome, dia 1 a 28, valor padrão opcional, site para pagar, ícone, "vale desde" e "vale até"). Excluir pede uma segunda confirmação e apaga os pagamentos daquela despesa; para só encerrar, use "vale até".
- **Resumo**: gráfico dos últimos 12 meses (parte cheia = pago, parte clara = ainda a pagar pelo valor padrão), total e média, quadro por despesa e botões para baixar **planilha (.csv)**, **cópia (.json)** e o **calendário (.ics)**.
- O botão do cabeçalho fica com borda vermelha se houver despesa em atraso.

## Pelo chat
- **âmbar** (ou ambar energia, conta de luz, conta de energia) abre a agência virtual da Âmbar.
- **minhas despesas** (ou despesas, despesas mensais, contas do mês) abre este painel.

## Arquivos
`console/despesas.js` (painel e cálculo, testável em `tests/despesas.test.mjs`), botão `#dp` e `<script>` em `console/index.html`, atalhos em `console/console.js` (grupo da barra, site `site-ambar`, ação `painel-despesas`), cache offline em `sw.js` (v28) e cópia no `scripts/build.mjs`.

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

**Como a sincronização funciona:** é o mesmo login do Firebase do Paulus (entre com a conta nos aparelhos). Cada alteração é enviada ~1 s depois para `paulus_despesas/{uid}/dados/contas` (despesas fixas, avulsas, pagamentos e orçamento, tudo no mesmo documento; dados antigos continuam válidos). Outros aparelhos recebem os dados mais novos ao abrir o app, ao voltar para ele e a cada minuto com o painel aberto (sem apagar o que você estiver digitando). Vale a alteração mais recente. O rodapé do painel mostra o estado ("Sincronizado 15:50").

## Como usar

### Aba Mês
- **Mês**: setas ‹ › trocam de mês, **Hoje** volta ao atual e um toque no nome do mês abre o seletor de mês. No celular, **deslize para o lado**; no teclado, use as setas ← →.
- No topo, a **próxima despesa** (data, valor, prazo) com **Registrar pagamento**, o botão do site de pagamento (na Energia: **⚡ Abrir a Âmbar**) e **📋 Copiar dados** (Pix, código de barras ou nº do cliente, quando cadastrado na conta).
- **Orçamento do mês**: se você definir um valor na aba Contas, aparece uma barra com o previsto (pago + a pagar) contra o orçamento. Fica âmbar a partir de 85% e vermelha ao passar de 100%. Despesas sem valor não entram na conta (o aviso diz isso).
- **Filtros** da lista: Todas, A pagar, Pagas e Em atraso, cada um com a contagem.
- Marque a caixa para dar como paga; se a despesa não tem valor padrão, o editor abre para você digitar o valor (e **Cancelar** desfaz a marcação). O lápis ✎ registra data, valor realmente pago e observação, mostra o **último valor pago** com o botão “Usar este valor” e permite **Enter** para salvar.
- Cada linha mostra, quando há dados, a **variação em relação ao mês anterior** (▲/▼ %) e quantos dias **depois do vencimento** a despesa foi paga.
- **Desfazer**: toda mudança importante (marcar/desmarcar pagamento, salvar, excluir, restaurar cópia) mostra um aviso com **Desfazer** por 8 segundos.
- **Despesa avulsa**: “＋ Despesa avulsa neste mês” cria algo que vale **só naquele mês** (IPTU, conserto, matrícula), com nome, dia, valor e categoria. Pode ser alterada ou excluída; entra nos totais, no resumo e na planilha, mas não se repete e não vai para o calendário.
- Aviso vermelho quando há despesa em atraso em outros meses (o botão **Ver** abre o mês mais antigo já filtrado em “Em atraso”).
- **📅 Calendário** baixa um arquivo .ics com lembretes que **se repetem todo mês**. **📋 Copiar resumo** copia o mês em texto, pronto para o WhatsApp.

### Aba Contas
- Cadastre despesas fixas: nome, dia 1 a 28, valor padrão opcional, **categoria**, ícone, site para pagar, **dados para pagamento**, “vale desde”, “vale até” e **lembrete (dias antes, 0 a 7)**, usado no calendário.
- **Duplicar** cria uma cópia para ajustar; **Encerrar depois de [mês]** só põe o “vale até” (os pagamentos já registrados ficam); **Excluir** pede uma segunda confirmação, apaga os pagamentos daquela despesa e também pode ser desfeito.
- Despesas encerradas ou que ainda vão começar ficam num bloco separado.
- **Orçamento do mês**: valor máximo que você quer gastar por mês (em branco = desligado).

### Aba Resumo
- **Evolução** de 3, 6, 12 ou 24 meses: total pago, média, projeção anual (só com 3 meses ou mais com valores), mês mais caro e gráfico (parte cheia = pago, parte tracejada = ainda a pagar pelo valor padrão, linha laranja = média). **Toque numa coluna para abrir aquele mês.**
- **Por categoria** (quando há mais de uma) e **Por despesa** (total, média e último valor, com ▲/▼ contra o pagamento anterior; as avulsas aparecem numa linha própria).
- **Levar com você**: planilha (.csv, com colunas Categoria e Tipo), cópia (.json), **restaurar cópia (.json)** (mostra uma pergunta antes de substituir e dá para desfazer), calendário (.ics) e resumo do mês em texto.
- O botão do cabeçalho fica com borda vermelha se houver despesa em atraso.

### Teclado e acessibilidade
O painel prende o foco (Tab não vaza para a página de trás), **Esc** fecha e o foco volta ao botão do cabeçalho. As abas respondem a ← → Home End. O botão **↻** no rodapé sincroniza na hora.

## Pelo chat
- **âmbar** (ou ambar energia, conta de luz, conta de energia) abre a agência virtual da Âmbar.
- **minhas despesas** (ou despesas, despesas mensais, contas do mês) abre este painel.

## Arquivos
`console/despesas.js` (painel e cálculo, testável em `tests/despesas.test.mjs`), botão `#dp` e `<script>` em `console/index.html`, atalhos em `console/console.js` (grupo da barra, site `site-ambar`, ação `painel-despesas`), cache offline em `sw.js` (v30) e cópia no `scripts/build.mjs`.

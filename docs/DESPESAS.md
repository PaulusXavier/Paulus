# Minhas despesas (contas fixas do mês)

> Uso individual. Botão de recibo no cabeçalho do console (`#dp`, grupo "Meu dia a dia"). Os dados ficam no aparelho (localStorage) e, com o login do Firebase, sincronizam entre aparelhos. Nada passa pelo Worker nem pela IA.

## Contas fixas que já vêm cadastradas (valem desde 12/2026)
| Despesa | Vence | Valor | Observação |
|---|---|---|---|
| Energia | dia 4 | R$ 200 (média) | informe o valor real ao pagar; pagamento na agência virtual da Âmbar: https://agenciavirtual.ambarenergia-rr.com.br/ |
| Aluguel | dia 4 | R$ 600 | |
| Telefone (TIM) | dia 6 | R$ 84 | |
| Água e esgoto | dia 14 | R$ 70 (média) | informe o valor real ao pagar |
| Academia | dia 30 | R$ 150 | |
| Parcela do apartamento | conforme o painel Apartamento | conforme o painel | segue igual (fonte única no painel Apartamento) |

**Quem já usava o painel:** na primeira abertura depois da atualização (14/12/2026), as contas antigas (água, energia, aluguel, TIM e academia) passam para os dias e valores acima, **uma única vez**. Os pagamentos já registrados não mudam. A "Internet" antiga (dia 2, sem valor) sai se nunca teve pagamento registrado (o TIM cobre internet e telefone); se já teve pagamento, fica. Depois do ajuste, o que você editar na aba Contas é respeitado.

**Outras contas do mês:** na aba Mês, **＋ Outra conta neste mês (avulsa)** cria uma conta que vale só naquele mês (conserto, IPTU, matrícula, compra parcelada…). Ao criar, marque **Já paguei** (com valor) para registrá-la como paga. O mês mostra o card **Outras contas** com o total das avulsas, separado das fixas.

## Regra do Firebase (para sincronizar)
Firebase Console → Firestore Database → Regras. **Acrescente**, sem apagar as outras:

```
match /paulus_despesas/{uid}/dados/{doc} {
  allow read, write: if request.auth != null && request.auth.uid == uid;
}
```
Sem a regra, o painel avisa e continua salvando só neste aparelho.

**Como a sincronização funciona:** é o mesmo login do Firebase do Paulus (entre com a conta nos aparelhos). Cada alteração é enviada ~1 s depois para `paulus_despesas/{uid}/dados/contas` (despesas fixas, avulsas, pagamentos, orçamentos, parcelas e reajustes, tudo no mesmo documento; dados antigos continuam válidos). Outros aparelhos recebem os dados mais novos ao abrir o app, ao voltar para ele e a cada minuto com o painel aberto (sem apagar o que você estiver digitando). Vale a alteração mais recente. O rodapé do painel mostra o estado ("Sincronizado 15:50").

## Como usar

### Aba Mês
- **Próximos 30 dias** (só no mês atual): o que ainda vai vencer daqui para a frente, **de qualquer mês** (no fim do mês já aparecem as despesas do começo do próximo), separado em esta semana, semana seguinte e resto, com o total de cada faixa. Estimativas (≈) vêm da média dos últimos pagamentos.
- **Renda do mês**: se você informar a renda na aba Contas, aparece uma barra com quanto dela já está comprometido e quanto sobra (âmbar a partir de 70%, vermelho acima de 100%).
- **Alerta de valor**: ao digitar o valor pago, se ele ficar 25% ou mais acima da média dos últimos pagamentos (ou do último valor), o editor avisa para conferir a conta (consumo alto, multa, juros ou cobrança indevida); se ficar 40% ou mais abaixo, pede para conferir também.
- **Mês**: setas ‹ › trocam de mês, **Hoje** volta ao atual e um toque no nome do mês abre o seletor de mês. No celular, **deslize para o lado**; no teclado, use as setas ← →.
- No topo, a **próxima despesa** (data, valor, prazo) com **Registrar pagamento**, o botão do site de pagamento (na Energia: **⚡ Abrir a Âmbar**) e **📋 Copiar dados** (Pix, código de barras ou nº do cliente, quando cadastrado na conta).
- **Orçamento do mês**: se você definir um valor na aba Contas, aparece uma barra com o previsto (pago + a pagar) contra o orçamento. Fica âmbar a partir de 85% e vermelha ao passar de 100%. Despesas sem valor não entram na conta (o aviso diz isso).
- **Valor estimado**: despesa sem valor padrão (água, energia) mostra **≈ R$ …**, a média dos últimos 3 pagamentos (até 12 meses para trás). A estimativa entra na barra do orçamento (com aviso), mas não nos totais “A pagar” nem na planilha.
- **Filtros** da lista: Todas, A pagar, Pagas e Em atraso, cada um com a contagem.
- **Busca e ordem** (a partir de 4 despesas no mês): procure por nome, categoria ou observação (sem diferenciar acento ou maiúscula) e ordene por vencimento, pendentes primeiro, maior valor ou A–Z. **Limpar filtros** volta tudo.
- **Calendário do mês**: dias com despesa viram botões coloridos pela pior situação do dia (vermelho em atraso, laranja hoje, azul a vencer, verde paga). Tocar num dia filtra a lista; tocar de novo desfaz.
- **Por categoria neste mês**: quanto cada categoria soma (pago + a pagar + estimado). Tocar numa categoria filtra a lista. Com orçamento da categoria definido, a barra mostra o uso do limite (âmbar a partir de 85%, vermelho acima de 100%).
- Marque a caixa para dar como paga; se a despesa não tem valor padrão, o editor abre para você digitar o valor (e **Cancelar** desfaz a marcação). O lápis ✎ registra data, valor realmente pago e observação, mostra o **último valor pago** (“Usar este valor”) e a **média dos últimos pagamentos** (“Usar a média”), tem atalhos de data (**Hoje**, **No vencimento**, **Ontem**) e permite **Enter** para salvar.
- A lista não volta mais ao topo ao marcar uma despesa, e o foco do teclado fica no mesmo botão.
- Cada linha mostra, quando há dados, a **variação em relação ao mês anterior** (▲/▼ %) e quantos dias **depois do vencimento** a despesa foi paga.
- **Desfazer**: toda mudança importante (marcar/desmarcar pagamento, salvar, excluir, restaurar cópia) mostra um aviso com **Desfazer** por 8 segundos.
- **Despesa avulsa**: “＋ Despesa avulsa neste mês” cria algo que vale **só naquele mês** (IPTU, conserto, matrícula), com nome, dia, valor e categoria. Pode ser alterada ou excluída; entra nos totais, no resumo e na planilha, mas não se repete e não vai para o calendário.
- Aviso vermelho quando há despesa em atraso em outros meses (o botão **Ver** abre o mês mais antigo já filtrado em “Em atraso”).
- **📅 Calendário** baixa um arquivo .ics com lembretes que **se repetem todo mês**. **📋 Copiar resumo** copia o mês em texto, pronto para o WhatsApp. **🖨️ Imprimir / PDF** abre a impressão do navegador com um layout limpo (escolha “Salvar como PDF”).

### Parcela do apartamento
A parcela do autofinanciamento (painel Apartamento) aparece sozinha na aba Mês, em **Moradia**, no dia e valor definidos lá, com “parcela 9/24”, ↗ para pegar o boleto no portal da Obra Prima e entra nos totais, no calendário do mês, no resumo, no histórico e na planilha. Os dados continuam **só no painel Apartamento** (fonte única): marcar como paga ou registrar o valor realmente pago (✎) em um painel vale para o outro, inclusive o **Desfazer**. Valor, dia e número de parcelas se ajustam no painel Apartamento; na aba Contas há um cartão informando isso. Ela não é gravada no documento das despesas nem vai no .json de cópia. Sem o painel Apartamento carregado, nada muda.

### Aba Contas
- **Repete** (nova): além de “Todo mês”, uma despesa pode vencer **a cada 2, 3, 4 ou 6 meses ou uma vez por ano** (IPTU, IPVA, seguro, anuidade do conselho, matrícula). O mês de “Vale desde” é o primeiro vencimento e as repetições seguem dali. Nos outros meses ela não aparece; “parcela 2/4”, a comparação com o pagamento anterior e a média de valor variável usam o vencimento anterior (até 3 anos para trás). O calendário .ics repete com o intervalo certo. Na lista de contas, “Previsto por mês” rateia as periódicas.
- **Renda e reserva (opcional)**: renda líquida mensal e reserva de emergência, usadas na aba Mês (comprometimento da renda) e no Resumo (por quantos meses a reserva cobre a média dos próximos 12 meses).
- Cadastre despesas fixas: nome, dia 1 a 31 (dia 29 a 31 em mês curto vence no último dia), valor padrão opcional, **categoria**, ícone, site para pagar, **dados para pagamento**, “vale desde”, “vale até” e **lembrete (dias antes, 0 a 7)**, usado no calendário.
- **Parcelas** (2 a 360, opcional): a despesa termina sozinha na última parcela (o “vale até” é calculado) e a lista mostra “parcela 3/12”. Para cancelar antes, use **Encerrar**.
- **Reajuste do valor**: informe o mês e o novo valor (ex.: aluguel sobe em março). Vale do mês escolhido em diante e muda só o valor padrão; pagamentos já registrados não mudam. Até 12 reajustes por despesa.
- **Duplicar** cria uma cópia para ajustar; **Encerrar depois de [mês]** só põe o “vale até” (os pagamentos já registrados ficam); **Excluir** pede uma segunda confirmação, apaga os pagamentos daquela despesa e também pode ser desfeito.
- Despesas encerradas ou que ainda vão começar ficam num bloco separado.
- **Orçamento do mês**: valor máximo que você quer gastar por mês (em branco = desligado).
- **Orçamento por categoria**: um limite opcional para cada categoria (Moradia, Saúde…), usado no bloco “Por categoria neste mês” da aba Mês.

### Aba Resumo
- **Próximos 12 meses**: quanto já está comprometido em cada mês (valor padrão, reajustes, parcelas, despesas periódicas e médias das de valor variável), com média, mês mais pesado, total e, se houver reserva, quantos meses ela cobre. Toque numa coluna para abrir o mês. Embaixo, o que muda: despesa que **termina** (alívio), que **começa** e **reajustes**. Despesas avulsas futuras não entram.
- **Contas anuais e periódicas** (novo): lista as contas que não vencem todo mês (IPVA, anuidade do CRP, IPTU, seguro…) com o próximo vencimento, quantos dias faltam e o valor esperado (padrão, média ou último pago). Mostra **quanto separar por mês** (valor ÷ meses até vencer) e o custo médio por mês. Toque numa linha para abrir o mês. Contas sem valor aparecem como “informar valor”. Faltando até 45 dias, o aviso entra em **Atenção**; pelo chat: “quais são minhas contas anuais?”, “quanto separar por mês para o IPVA?”.
- **Evolução** de 3, 6, 12 ou 24 meses: total pago, média, projeção anual (só com 3 meses ou mais com valores), mês mais caro e gráfico (parte cheia = pago, parte tracejada = ainda a pagar pelo valor padrão, linha laranja = média). **Toque numa coluna para abrir aquele mês.**
- **Hábitos**: % de despesas **pagas em dia** (até o vencimento), atraso médio e maior atraso do período, e a comparação do mês atual com o anterior (pago + a pagar pelo valor padrão).
- **Por categoria** (quando há mais de uma) e **Por despesa** (total, média e último valor, com ▲/▼ contra o pagamento anterior; as avulsas aparecem numa linha própria).
- **Levar com você**: planilha (.csv, com colunas Categoria e Tipo), cópia (.json, leva também parcelas, reajustes e orçamentos por categoria), **restaurar cópia (.json)** (mostra uma pergunta antes de substituir e dá para desfazer), calendário (.ics) e resumo do mês em texto.
- O botão do cabeçalho fica com borda vermelha se houver despesa em atraso.

### Teclado e acessibilidade
O painel prende o foco (Tab não vaza para a página de trás), **Esc** fecha e o foco volta ao botão do cabeçalho. As abas respondem a ← → Home End. O botão **↻** no rodapé sincroniza na hora. Se uma alteração não subiu por falta de internet, o app tenta de novo sozinho quando a conexão volta (e a cada minuto).

## Pelo chat
- **âmbar** (ou ambar energia, conta de luz, conta de energia) abre a agência virtual da Âmbar.
- **minhas despesas** (ou despesas, despesas mensais, contas do mês) abre este painel.

## Arquivos
`console/despesas.js` (painel e cálculo, testável em `tests/despesas.test.mjs`), botão `#dp` e `<script>` em `console/index.html`, atalhos em `console/console.js` (grupo da barra, site `site-ambar`, ação `painel-despesas`), cache offline em `sw.js` (v32) e cópia no `scripts/build.mjs`.

## Despesas acrescentadas depois (telefone, academia, IPVA da moto e anuidade do CRP)
- **Telefone (TIM)**: dia 6, R$ 84,00, categoria Contas da casa, desde dez/2026 (antes era "Internet e telefone TIM", dia 1, R$ 83).
- **Academia**: dia 30, R$ 150,00, categoria Saúde, desde dez/2026.
- **IPVA da moto (Yamaha FZ15 ABS 2023)**: anual, categoria Impostos, primeiro vencimento em 27/02/2027 (cota única com 10% de desconto, pelo padrão de 2026; o calendário de 2027 ainda não saiu), aviso 7 dias antes. Link para a consulta de débitos do Detran-RR. Sem valor: informe o valor do boleto (alíquota de moto 2% da Fipe) e ajuste o dia se o calendário mudar.
- **Anuidade do CRP-20**: anual, categoria Impostos, R$ 519,21 (cota única com 15% de desconto até 31/01/2027), aviso 7 dias antes. Pela ata de 29/08/2026 a anuidade 2027 de pessoa física é R$ 610,83: sem desconto até 28/02 ou 31/03/2027, ou 5 parcelas de R$ 122,17 (último dia de jan a mai/2027). Se escolher outra forma, edite o valor e o dia na aba Contas.
- Entram uma única vez em quem já tinha dados salvos; se você excluir, não voltam. Edite valor ou dia na aba Contas.

## Pelo chat do Paulus (sem IA, tudo no aparelho)
- Consultas: "quanto falta pagar?", "o que vence esta semana?", "qual a próxima conta?", "contas em atraso", "quanto gastei este mês / este ano / de energia?", "quais contas subiram?", "quanto gastei comparado ao ano passado?", "quanto sobra da renda?".
- Registrar: "paguei a água 92,40", "paguei a luz 310 ontem", "paguei o aluguel 900 dia 2". Sem valor, usa o valor padrão; se não houver, pede o valor e sugere o último pago. Vale para o mês atual (ou o atraso mais antigo); mês futuro não é lançado pelo chat.
- Desfazer: "desfazer pagamento da água".
- Se o valor ficar 25% ou mais acima da média dos últimos pagamentos, a resposta avisa para conferir a conta.

## Avisos de vencimento com o app fechado
Em **Agenda → Avisos**, a opção **Vencimento das despesas, às [hora]** (padrão 08:00) manda, pelo mesmo Web Push da agenda (docs/PUSH.md), nos próximos 14 dias: "vence amanhã" (conforme o aviso de cada despesa, 0 = sem aviso), "vence hoje" e "em atraso". Só o que não foi pago; o texto não leva valores e respeita "Esconder o texto na tela bloqueada" e o horário de silêncio. Ao marcar uma despesa como paga, os avisos são reagendados.

## Análise e meta
- **Resumo → Contas que subiram**: último pagamento 15% ou mais acima da média dos até 3 anteriores.
- **Resumo → Ano contra ano**: só meses fechados (tudo pago) nos dois anos.
- **Contas → Renda, reserva e meta**: a meta de guardar por mês aparece na barra de renda da aba Mês.

## Atenção (aba Mês e chat)
No mês atual, o card **Atenção** reúne o que merece olhar, do mais urgente ao menos: despesas em atraso, o que vence hoje e amanhã, despesas da semana ainda sem valor, contas que subiram, orçamento perto do limite ou estourado, renda comprometida, meta de guardar, reserva abaixo de 3 meses e, como informação, comparação com o mês anterior, o valor do mesmo mês no ano passado e reajustes ou términos nos próximos meses. Sem alertas, mostra "Tudo em ordem". No chat: "como estão minhas contas?" ou "alertas das despesas".

## Firebase
A sincronização usa só `paulus_despesas/{uid}/dados/contas`, coberta pela regra `match /paulus_despesas/{uid}/dados/{doc}`. As regras do projeto do Paulus (`paulus_notas`, `paulus_apto`, `paulus_despesas`) não precisam mudar para nada do que foi acrescentado.

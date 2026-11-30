---
id: analise-dados-sobrevivencia-tempo-evento
nome: Análise de sobrevivência: tempo até um evento
quando: análise de sobrevivência; kaplan meier; tempo até o evento; regressão de cox; tempo de permanência no serviço; tempo até o abandono; censura; tempo até o desligamento; risco ao longo do tempo; curva de permanência
texto: sim
---
- Papel: analisar "quanto tempo até algo acontecer" (desligamento, abandono, retorno ao serviço, reincidência, inserção no mercado) quando nem todos já passaram pelo evento.
- Conceito-chave: censura. Quem ainda está no serviço ao fim do período, mudou-se ou saiu do estudo tem tempo "incompleto". Excluí-los, ou usar a média do tempo só dos que saíram, enviesa para baixo. A sobrevivência trata essas pessoas corretamente.
- Dados: uma linha por pessoa com data de início, data do evento (ou da última observação) e indicador (1 = evento, 0 = censurado). Calcule o tempo em dias ou meses e confira se não é negativo.
- Kaplan-Meier: estima a proporção que ainda não teve o evento em cada tempo; a mediana de sobrevivência é o tempo em que a curva cruza 50%. Compare grupos com o teste log-rank (ex.: tempo de permanência no SCFV por faixa etária).
- Cox (riscos proporcionais): ajusta por variáveis e dá a razão de riscos (HR): HR 1,5 = 50% mais risco do evento a cada instante. Confira a proporcionalidade (resíduos de Schoenfeld).
- Atenção: eventos concorrentes (óbito, mudança) e entrada tardia (quem começa em tempos diferentes) exigem modelos próprios; poucos eventos (< 10 por variável) dão modelo instável.
- Python: `lifelines` (`KaplanMeierFitter`, `CoxPHFitter`, `logrank_test`). R: `survival` (`Surv`, `survfit`, `coxph`, `survdiff`) e `survminer`.
- Leitura em linguagem simples: "metade das famílias permanece acompanhada até 14 meses; no grupo X, 8 meses". Informe o número em risco no gráfico e o período de seguimento.
- Ainda não roda no aparelho: entregue o código para rodar no computador do serviço, sem dado de pessoa no chat.

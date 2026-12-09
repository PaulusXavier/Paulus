# Alerta de atualização de normas

> **Uso individual, sem fins comerciais.** O Paulus é um projeto pessoal de Paulo Xavier e **só ele o usa**. Veja [USO-INDIVIDUAL.md](../USO-INDIVIDUAL.md).

Toda segunda de manhã (e quando você clica em "Run workflow"), o job `vigiar` de `.github/workflows/pages.yml` confere o Bolsa Família e o CadÚnico nas fontes oficiais e **abre uma issue** (rótulo `vigilancia-normas`) quando algo precisa da sua atenção. Ele só lê e relata: **não altera a base**. Quem confere o texto oficial e atualiza o documento é você.

## O que ele confere

| Conferência | Como | Fonte |
|---|---|---|
| **Valores** (R$ 164, 691, 173, 58 e a linha de R$ 218) | procura cada valor no texto **compilado** do Decreto nº 12.064/2024. Se um valor some, alguém mudou a norma | Planalto |
| **Atos novos** | lê a lista de portarias do MDS e a de legislação do CadÚnico e aponta atos de 2026 em diante que **a base não cita** e que falam de Bolsa Família, CadÚnico, BPC ou condicionalidades (ou que vieram sem ementa) | gov.br/mds |
| **Fonte ilegível** | aparece como "não verificado" e também abre a issue. Não ter lido não significa que nada mudou | |

A lista está em `knowledge/vigilancia.json`. Para ensaiar no seu computador: `node scripts/vigilancia-normas.mjs` (gera `vigilancia-relatorio.md`).

## Quando a issue abre

1. **Valor mudou:** leia o decreto novo, atualize `decreto-13120-2026`, `bolsa-familia-2026` e `guia-bolsa-familia-cadunico-2026` (ou o documento do decreto novo), ajuste `vigencia:` para o dia em que o valor passa a valer e atualize `esperado` e `padrao` do valor em `knowledge/vigilancia.json`. Rode `npm test`.
2. **Ato novo:** traga o texto ([CONHECIMENTO.md](CONHECIMENTO.md)), preencha `vigencia:` e rode o build. O ato passa a ser "conhecido" por aparecer num documento da base. Se não interessa, ponha a chave que o relatório mostra (ex.: `portaria|mds|1148/2026`) em `vistos`.
3. Na semana em que não há mais pendência, a issue recebe um comentário dizendo que pode ser fechada.

## Limites (leia antes de confiar)

- A busca é por **padrões de texto**. Uma página reformulada pode gerar falso alarme; um ato com título fora do padrão ("Portaria MDS nº 1.058/2025 e 1.095/2025" lista só a primeira) pode passar. Confira sempre no texto oficial.
- Um decreto novo só é percebido quando o Planalto atualiza o **texto compilado** do Decreto nº 12.064/2024.
- O valor é conferido em um só lugar do mundo: o texto compilado. O decreto que o alterou (13.120/2026) não serve de prova do que vale hoje, porque guarda para sempre o que ele próprio fixou.
- Se o gov.br bloquear o runner do GitHub, a issue dirá "não verificado" toda semana até a fonte voltar ou ser trocada.
- Primeira execução: a lista de 2026 traz atos que a base ainda não cita (por exemplo, a Portaria MDS nº 1.221/2026, calendário extraordinário de pagamentos por mudanças climáticas, e a nº 1.148/2026, sem ementa na lista). Eles aparecem na issue até serem incluídos ou marcados em `vistos`.

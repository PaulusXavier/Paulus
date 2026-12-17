# Buscar pessoa ou curso (Central de Gráficos, aba "Buscar")

Abra **Gráficos → Buscar pessoa ou curso**, escolha as planilhas (cadastro do CAS e/ou Relatório de Repercussão, vários arquivos de uma vez) e digite o comando.
Tudo é lido e calculado neste aparelho, sem IA e sem rede. As planilhas ficam só na memória da página: fechar ou recarregar apaga.

## Comandos
- `maria silva` (ou só o sobrenome): acha a pessoa; um único resultado abre a ficha direto.
- `cpf 123.456.789-00`, `nis 214.96499.71-0`, `rg ...`: busca por documento (com ou sem pontuação).
- `curso jiu-jitsu`, `oficina balé`, `cursos` (lista todos): ficha do curso com participantes e resumo.
- `bairro pricumã`, `escola ...`, ou qualquer título de coluna + valor: lista as pessoas com aquele valor.
- No chat: `buscar no cadastro maria`, `buscar curso balé`, `buscar pessoa ...` abrem a aba já com a busca.

## O que vem na ficha da pessoa
Resumo (sexo, idade, nascimento, bairro, escola, responsável, contato, renda), família (responsável, dependentes, irmãos), cursos (próprios e, para o responsável, dos dependentes) e **todos os registros** de todas as abas e arquivos, campo a campo. Baixa em `.xlsx` ou `.csv` e copia como texto.

## O que vem na ficha do curso
Participantes com situação, horário, sexo, idade, bairro, escola, responsável e contato, mais o resumo por situação, horário, sexo, faixa etária, bairro e quem participa. Baixa em `.xlsx` (abas Participantes e Resumo) ou `.csv`.

## Regras que valem saber
- Não há código de pessoa nas planilhas: a ligação é pelo **nome** (sem acento, caixa ou espaço duplo). Homônimos aparecem como uma pessoa só; confira CPF e nascimento.
- Linha de oficina sem "nome" é o próprio responsável participando (conta como participante).
- Linhas idênticas (inclusive entre abas, como `responsavel` e `dpsb_cas_powerbi_responsavel`) contam uma vez. No Relatório de Repercussão, linhas de continuação herdam os dados da família.
- Inscrição sem "cursando/concluído" marcado não entra no curso, mas aparece na ficha da pessoa.

Código: `shared/consulta-cadastro.mjs` (puro, testado em `tests/consulta-cadastro.test.mjs`) e `console/ferramentas.js` (tela).

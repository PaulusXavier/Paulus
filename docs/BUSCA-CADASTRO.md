# Buscar pessoa ou curso (Central de Gráficos, aba "Buscar")

Abra **Gráficos → Buscar pessoa ou curso**, escolha as planilhas (cadastro do CAS e/ou Relatório de Repercussão, vários arquivos de uma vez) e digite o comando.
Tudo é lido e calculado neste aparelho, sem IA e sem rede. As planilhas ficam só na memória da página: fechar ou recarregar apaga.

## Buscar direto no chat (planilha anexada)
Anexe o cadastro (`.xlsx`, `.xls` ou `.ods`) no chat e pergunte; a resposta sai no próprio chat, **no aparelho, sem IA e sem rede**, e **não entra no histórico** (a resposta é marcada como sensível). Vale também com mais de um arquivo anexado ao mesmo tempo.
- `maria silva` ou só `maria`: um resultado abre a ficha; vários viram lista (com botões de sugestão "ficha de ...").
- `buscar no cadastro maria`, `ficha de maria`, `quem é maria`: o mesmo. Com planilha em uso, isso responde **no chat**; "buscar no cadastro" sem nome continua abrindo a aba Buscar (para baixar PDF/.xlsx/.csv).
- `telefone da maria`, `bairro do caio`, `idade de duda`, `cursos da ana`, `cpf da maria`: devolve só o dado pedido. Nome repetido pede o nome completo.
- `cpf 123.456.789-00`, `nis ...`: com ou sem pontuação.
- `curso balé`, `cursos`: lista de cursos ou participantes do curso.
- `bairro pricumã`, `quem mora no bairro pricumã`, `escola glemiria`: lista quem tem aquele valor na coluna.
Não sequestra o resto: gráfico, contas ("quantos...", "média"), "aba X" e conversa seguem o caminho de sempre. CSV de uma aba só (sem nomes, como a base estatística da Repercussão) continua na consulta de tabela: `quantos em CRISTIANA`, `buscar 13 de setembro`, `linha 5`.
Código: `shared/busca-chat.mjs` (testes em `tests/busca-chat.test.mjs`), ligado em `client/paulus.mjs`; `console/docs.js` passou a guardar as abas de cada arquivo quando vêm vários.

## Comandos
- `maria silva` (ou só o sobrenome): acha a pessoa; um único resultado abre a ficha direto.
- `cpf 123.456.789-00`, `nis 214.96499.71-0`, `rg ...`: busca por documento (com ou sem pontuação).
- `curso jiu-jitsu`, `oficina balé`, `cursos` (lista todos): ficha do curso com participantes e resumo.
- `bairro pricumã`, `escola ...`, ou qualquer título de coluna + valor: lista as pessoas com aquele valor.
- No chat, com planilha anexada, `buscar no cadastro maria`, `buscar curso balé` e `buscar pessoa ...` respondem no próprio chat (veja acima); sem planilha em uso, abrem esta aba já com a busca.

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

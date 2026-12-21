# Estado do Paulus (tela de diagnóstico)

Botão de pulso no cabeçalho do console (no celular, dentro de "Mais opções", grupo Tela), ou no chat: **"estado do Paulus"**, **"diagnóstico"** ou **"por que está lento"**. Arquivo: `console/estado.js`. Tudo é lido neste aparelho.

## O que mostra
- **O que isso mostra:** dicas em linguagem simples, só do que foi medido (sem internet, versão nova esperando, base de normas ainda não guardada, travamentos, abertura lenta, armazenamento acima de 80%, pouca memória, modo de economia de dados, erros guardados).
- **App:** versão e build (`versao.json`), service worker (ativo, controlando a página, versão nova esperando), tempo de abertura e tempo até a tela aparecer, travamentos (tarefas longas, acima de 50 ms, do `PerformanceObserver`).
- **Cache e armazenamento:** total guardado para uso offline, uso do navegador, se a base de normas (`conhecimento.json`) já está guardada, os 5 maiores arquivos do cache e os arquivos grandes baixados nesta abertura (tamanho e tempo). É o que aponta o peso do `conhecimento.json` (13 MB) e do `worker-base.json` (5 MB).
- **Aparelho, rede, nuvem:** online ou não, tipo de conexão, memória, núcleos, sincronização da agenda (`PaulusAgenda.sync()`), contagem da cota neste aparelho hoje.
- **Últimos erros:** erros de script, arquivos que não carregaram e promessas sem tratamento, com contagem de repetições.

## Botões
Medir de novo · Buscar atualização (pede ao service worker; se houver versão esperando, ativa e recarrega) · Copiar relatório (texto curto para colar numa conversa) · Limpar erros.

## Privacidade
Os erros ficam só em `localStorage` (`paulus_erros_v1`, no máximo 20) e guardam mensagem curta, nome do arquivo e linha. Endereços, e-mails e números longos (CPF, telefone) são trocados por `[endereço]`, `[e-mail]` e `[número]` antes de gravar. Não entra texto de conversa. O relatório copiado só sai se você tocar em "Copiar relatório".

## Limites
- O captador de erros é o primeiro script do `index.html`; erro anterior a ele não é visto.
- Tempo de tarefa longa e memória do aparelho dependem do navegador (Safari não informa `longtask` nem `deviceMemory`; a tela mostra "--").
- O tamanho de arquivos do cache usa o `Content-Length`; sem ele, lê o arquivo (pode demorar com o cache cheio).

Teste: `tests/estado.test.mjs`.

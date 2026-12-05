# Tempo e previsão no cabeçalho

Botão com o ícone e a temperatura (por exemplo ☀️ 31°) ao lado do relógio. Tocar abre o painel com **data e hora**, o tempo agora (sensação, umidade, vento, chuva) e os **próximos 3 dias** (máxima, mínima e chance de chuva).

Também abre digitando: *previsão do tempo*, *clima*, *vai chover*, *temperatura*. O site do Climatempo continua em *climatempo*.

## De onde vem o local
1. Na primeira vez o navegador pergunta se o Paulus pode usar a sua localização. Se você liberar, vale a sua posição.
2. Se negar, faltar sinal ou o aparelho não informar, vale **Boa Vista, RR**.
3. No painel: **Usar minha localização** tenta de novo e **Boa Vista** volta ao local padrão.

## Privacidade
- A posição é arredondada (2 casas decimais, cerca de 1 km) e fica só no aparelho (`localStorage`, chave `paulus_clima_v1`).
- Saem pela rede apenas: a posição arredondada para o **Open-Meteo** (previsão, sem chave e sem cadastro) e, uma vez por mudança de local, para o **Nominatim/OpenStreetMap** (nome da cidade). Nada passa pelo Worker nem pela IA.
- A previsão fica salva por 30 minutos: abre na hora e aparece mesmo sem internet (o painel diz a hora da última atualização).

## Mascote
No primeiro aviso do dia, se a chance de chuva for de 60% ou mais (ou chuva prevista com 40%+), calor de 36° ou mais ou sensação de 40° ou mais, o mascote avisa uma vez por dia.

## Arquivos
`console/clima.js` (tudo do recurso), `console/index.html` (script e CSP `connect-src` com `api.open-meteo.com`), `console/console.js` (ação `painel-clima`, aviso do mascote), `sw.js` (v33), `tests/clima.test.mjs`.

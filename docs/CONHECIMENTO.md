# Base de conhecimento (normas e referências técnicas)

> **Uso individual, sem fins comerciais.** O Paulus é um projeto pessoal de Paulo Xavier e **só ele o usa**. Não é um serviço oferecido ao público nem vendido; o repositório é público apenas por conveniência de publicação. Veja [USO-INDIVIDUAL.md](../USO-INDIVIDUAL.md).

A base de normas do Paulus são arquivos `.md` em `knowledge/documentos/`. O build os transforma em JSON (`npm run build:conhecimento`); o navegador e o Worker leem só esse JSON.

> Atenção à diferença entre as duas pastas:
> - `knowledge/documentos/` = **o que a regra diz** (norma, referência técnica, material de apoio). Começa com `doc:`.
> - `habilidades/` = **como fazer o trabalho** (roteiros). Começa com `id:`. Veja [HABILIDADES.md](HABILIDADES.md).
>
> Um roteiro dentro de `knowledge/documentos/` (ou o contrário) quebra o build com "falta `doc` no começo do arquivo". Os testes (`tests/revisao-2026-11.test.mjs`) conferem isso.

## Formato de um documento

```markdown
---
doc: nob-suas-2012                 (identificador curto: minúsculas, números e hífen; não repete)
titulo: NOB/SUAS 2012              (nome que aparece na fonte)
norma: Resolução CNAS nº 33, de 12 de dezembro de 2012
ano: 2012
tipo: norma                        (opcional: norma | referencia | apoio; padrão norma)
pacote: psicologia                 (opcional: gera conhecimento-<pacote>.json no build)
url: https://...                   (opcional: documento oficial)
worker: nao                        (opcional: fica só nos pacotes offline, fora do Worker, para poupar o limite de tamanho)
revisao: pendente                  (opcional: pendente | conferido)
vigencia: 2026-10-01               (opcional: desde quando a regra vale, AAAA-MM-DD)
vigencia_ate: 2027-03-31           (opcional: até quando valeu, se já acabou; exige vigencia)
vigencia_nota: efeitos financeiros a partir de 01/10/2026   (opcional, até 160 caracteres; exige vigencia)
---
## art. 17, XV
Texto do trecho, copiado da norma.
```

Cada `## referência` vira um trecho citável. Comentários `<!-- ... -->` são ignorados. A lista do que está carregado fica em `knowledge/catalogo.json` (versionado); `conhecimento.json`, `indice.json` e `worker-base.json` são gerados e ficam fora do Git.

## Três jeitos de trazer um documento

1. **Lei ou decreto (por artigo):** `node scripts/importar-norma.mjs norma.txt --doc loas-1993 --titulo "LOAS" --norma "Lei nº 8.742, de 7 de dezembro de 1993" --ano 1993`. Para edições da Câmara dos Deputados, limpe antes: `node scripts/limpar-camara.mjs bruto.txt limpo.txt`.
2. **Referência técnica, cartilha ou resolução longa (por capítulos):** `pdftotext arquivo.pdf arquivo.txt` e depois `node scripts/importar-documento.mjs arquivo.txt --doc ... --titulo ... --norma ... --ano ... --tipo referencia --pacote psicologia`. Opções úteis: `--pagina-inicial`, `--pagina-final`, `--deslocamento`, `--max`, `--min`, `--sem-titulos`, `--sem-paginas`, `--forcar`.
3. **Em lote (vários PDFs):** ponha os PDFs em `knowledge/entrada/`, descreva cada um em `knowledge/entrada/manifesto.json` (modelo em `manifesto.exemplo.json`; passo a passo em `knowledge/entrada/LEIA-ME.md`) e rode `npm run ingerir`. Para ver o que há em cada PDF antes: `npm run inspecionar -- knowledge/entrada --rascunho`.

Também dá para mandar os PDFs numa conversa com o Claude: [ALIMENTAR-PELO-CLAUDE.md](ALIMENTAR-PELO-CLAUDE.md).

## Data de vigência (aparece em cada citação)

`vigencia:` no começo do documento vale para todos os trechos dele. Quando só uma seção mudou depois do resto (por exemplo, os valores do Bolsa Família), ponha a data própria logo abaixo do título da seção:

```markdown
## Valores do benefício em 2026
<!-- vigencia: 2026-10-01 -->
Texto do trecho...
```

A data aparece na fonte da resposta no console ("Vigência: em vigor desde 01/10/2026"), vai ao Worker no prompt (`[em vigor desde ...]`) e fica guardada junto das respostas que a pessoa aprovou. Norma sem data na base mostra "data não registrada: confira no texto oficial" (a base não inventa data); material de apoio e orientação técnica não têm vigência. O build diz quantas normas ainda estão sem data. **Só preencha com data que você conferiu no texto oficial.** Quando o alerta semanal avisar que um valor mudou, atualize o documento e a `vigencia:` ([VIGILANCIA.md](VIGILANCIA.md)).

## Conferência (obrigatória antes de confiar)

Os importadores escrevem `revisao: pendente`: eles **não conferem o conteúdo**. Compare com o documento oficial:

```bash
npm run conferir -- cfp-ref-cras              # mostra 8 trechos espalhados, com a página citada
npm run conferir -- cfp-ref-cras --quantos 12
npm run conferir -- cfp-ref-cras --conferido  # estando certo, troca para "revisao: conferido"
```

**Fila de conferência no console (v0.67.0).** Em vez de abrir o PDF e o `.md` lado a lado, use a tela "Conferir normas" (diga "conferir normas" ao Paulus, ou toque em **conferir** ao lado do selo "não conferida" numa fonte). Escolha a norma e anexe o PDF original: ele é lido só no aparelho (nada vai à rede nem à IA). O Paulus procura cada trecho da base no texto do PDF e mostra o que você precisa olhar: **todos** os trechos que não bateram por inteiro (com as palavras diferentes destacadas) mais uma amostra espalhada dos que bateram, cada um com "Ver no PDF" na página certa (a numeração impressa da norma costuma diferir da do PDF; o Paulus detecta e corrige isso). O botão "Marcar a norma como conferida" só libera depois de você marcar todos esses trechos e se o PDF parecer o certo (menos de 50% dos trechos encontrados bloqueia).

Limites: PDF escaneado (sem texto) não dá para conferir automaticamente; tabelas e figuras transcritas à mão costumam aparecer como "não bateu" e pedem olho humano; cabeçalho e rodapé do PDF no meio de um trecho aparecem como "olhar com atenção".

A marca fica guardada só no aparelho (localStorage). Para valer no app, toque em **Exportar** (baixa `conferencias-paulus.json`), coloque o arquivo na raiz do projeto e rode:

```
npm run conferir:aplicar -- conferencias-paulus.json --simular   # só mostra o que mudaria
npm run conferir:aplicar -- conferencias-paulus.json             # troca para "revisao: conferido"
npm run build:conhecimento
```

O build lista como `ATENÇÃO` tudo o que ainda está pendente. O Paulus só cita artigo que esteja nas fontes lidas e avisa quando a IA cita algo de fora.

## Depois de mudar a base

```bash
npm run build:conhecimento   # gera os JSON e o catálogo
npm test                     # o pretest já refaz o build
npm run build                # gera dist/
```

Cuidados: só documentos públicos e oficiais, **nada com dado de pessoa**; PDF escaneado precisa de OCR antes; o que não está no PDF não entra na base. Documentos muito grandes que o Worker não precisa levam `worker: nao` (o pacote do Worker precisa caber no limite do plano gratuito da Cloudflare).


## Mapa de Boa Vista (OpenStreetMap)

`node scripts/importar-mapa.mjs overpass-lugares.json` gera `knowledge/documentos/mapa-boa-vista-osm.md` (escolas, saúde, assistência social, segurança, órgãos públicos, templos etc., por bairro, com resumo e contagem). A consulta Overpass para colar em overpass-turbo.eu está no cabeçalho do script; exporte como JSON bruto. Depois rode `npm run build:conhecimento`.

Por que OpenStreetMap e não Google Maps: o Google não permite copiar o mapa em massa e a página dele não entrega a lista de lugares sem JavaScript e chave de API. O OSM é aberto (ODbL) e o documento cita a fonte. É colaborativo e incompleto, por isso sai `revisao: pendente` e `worker: nao` (só nos pacotes offline); endereço e telefone de serviço oficial continuam vindo do diretório do Argo.


## Endereços do diretório do Argo

`node scripts/importar-enderecos-argo.mjs ../Projeto-Argo-SUAS` (ou `npm run importar:enderecos-argo -- ../Projeto-Argo-SUAS`) lê `js/data.js` e `UNITS_CRAS_CREAS` do Argo e gera `knowledge/documentos/argo-enderecos-diretorio.md`: uma ficha por unidade (endereço, telefone, horário, serviços), uma lista por grupo e os CRAS/CREAS com os bairros que atendem. Sai `tipo: apoio` e `revisao: pendente`; o que o diretório não informa ("N/A") fica como "não informado" e endereço só com bairro ou rodovia recebe um aviso. Sempre que o diretório do Argo mudar, rode de novo e depois `npm run build:conhecimento`.

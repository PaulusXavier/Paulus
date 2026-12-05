# Cadastro do CAS na Central de Gráficos (v36)

Planilha no molde **responsáveis + dependentes + oficinas** (ex.: `dpsb_cas_cadastro.xlsx`) é reconhecida no aparelho, sem IA e sem rede.
**Cada responsável conta como uma família.** O mesmo responsável cadastrado duas vezes (espaço a mais, acento, maiúscula) vale uma só.

## Abas criadas (aparecem no campo "Aba do Excel" e valem no chat)
- **Famílias** (uma linha por responsável): sexo, idade, faixa etária, nacionalidade, etnia indígena, estado civil, escolaridade, pessoas na família, tamanho da família, situação da moradia, atividade remunerada, faixa de renda familiar, renda familiar e per capita estimadas, faixa de renda per capita, recebe programa, Bolsa Família, Cesta da Família, Vale-Gás, BPC, programas, bairro, condomínio, município, nº de dependentes, dependentes matriculados, dependente com deficiência, idade do dependente mais novo, servidor responsável, direito de imagem, termo, ano letivo.
- **Dependentes** (só dependentes: o adulto que se inscreveu sozinho e as linhas repetidas ou sem nome ficam fora): sexo, idade, faixa etária, nacionalidade, etnia, deficiência e tipo (TEA, TDAH, visual, auditiva, física...), escolaridade, etapa de ensino, matriculado, série/ano, escola, rede de ensino (usa a aba Escolas_Mun_Est), bairro, condomínio, município, renda e moradia da família.
- **Oficinas** (uma linha por participante × oficina): oficina, cursando/concluído, horário, sexo, faixa etária, bairro, tipo de participante.

## O que é limpo
- Idade escrita como texto ("37 ANOS ", "07 ANOS") vira número; sem texto, calcula pela data de nascimento.
- Renda: as faixas do formulário, texto livre ("1 SALARIO", "5MIL") e número puro entram na faixa certa (SM = R$ 1.621). A renda per capita é **estimada** pelo ponto médio da faixa ÷ pessoas na família. O formulário não tem a faixa de 1 a 2 SM: quem escreveu à mão cai nela.
- Bairro e condomínio: acento, caixa e grafias parecidas se juntam; endereço digitado no campo do bairro vira "Não informado". O bairro da família vem dos dependentes (ou do adulto que se inscreveu).
- Deficiência: campo em branco vira "Sem registro" (o cadastro só preenche quando há deficiência).
- "Sim", "SIM ", "sim" viram "Sim".

## Como pedir
- Painel Gráficos: escolha a aba e o tipo (barras de Bairro, pizza de Sexo, barras de Faixa de renda familiar...).
- Chat: "quantas famílias por bairro", "quantas famílias por faixa de renda familiar", "média da idade por sexo", "quantos dependentes por rede de ensino", "participantes por oficina e situação". Sem "aba X", a aba vem pelo assunto (oficina → Oficinas; dependente, criança, escola → Dependentes; o resto → Famílias).

## Também mudou
- O leitor de Excel lê até **30 abas** (antes 8; a planilha tem 10 visíveis e perdia as duas últimas).
- Tabelas: citar uma coluna que já é faixa ("faixa etária", "faixa de renda familiar") não cria mais faixas numéricas extras.

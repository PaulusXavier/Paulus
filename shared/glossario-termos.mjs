// Glossário curto do mascote do leitor: definição direta dos termos mais comuns no trabalho no SUAS e na psicologia.
// Texto escrito para o Paulus, em linguagem simples, sem número de lei nem valor (isso vem das normas). REVISAR.
// Cada linha: [nomes aceitos separados por |, definição]. O primeiro nome é o que aparece na tela.

const GLT_TERMOS = [
  ['SUAS|Sistema Único de Assistência Social', 'Sistema que organiza a assistência social no Brasil, com responsabilidades divididas entre União, estados e municípios e serviços em dois níveis de proteção: básica e especial.'],
  ['CRAS|Centro de Referência de Assistência Social', 'Unidade pública que é a porta de entrada da proteção social básica. Fica no território, atende famílias e oferta o PAIF.'],
  ['CREAS|Centro de Referência Especializado de Assistência Social', 'Unidade pública da proteção social especial de média complexidade. Atende famílias e pessoas com direitos violados, como em situações de violência e negligência.'],
  ['PAIF|Serviço de Proteção e Atendimento Integral à Família', 'Trabalho social continuado com famílias, ofertado no CRAS, para fortalecer vínculos, prevenir a ruptura deles e ampliar o acesso a direitos.'],
  ['PAEFI|Serviço de Proteção e Atendimento Especializado a Famílias e Indivíduos', 'Serviço do CREAS de apoio e acompanhamento a famílias e pessoas em situação de ameaça ou violação de direitos.'],
  ['SCFV|Serviço de Convivência e Fortalecimento de Vínculos', 'Serviço em grupos, organizado por idade ou ciclo de vida, que complementa o trabalho com as famílias e estimula a convivência.'],
  ['CadÚnico|Cadastro Único|CadUnico', 'Cadastro do governo federal que registra as famílias de baixa renda e é usado para selecionar quem acessa programas e benefícios sociais. Estar cadastrado não garante o benefício.'],
  ['BPC|Benefício de Prestação Continuada', 'Benefício assistencial mensal para a pessoa idosa ou com deficiência que cumpra os critérios de renda. Não é aposentadoria e não exige contribuição ao INSS.'],
  ['Bolsa Família|Programa Bolsa Família|PBF', 'Programa federal de transferência de renda para famílias em situação de pobreza, ligado a compromissos nas áreas de saúde e educação.'],
  ['condicionalidades|condicionalidade', 'Compromissos de saúde e educação ligados ao Bolsa Família. O descumprimento deve acionar o acompanhamento da família, para entender e enfrentar o que dificulta o acesso.'],
  ['benefícios eventuais|benefício eventual', 'Apoios temporários da assistência social para situações como nascimento, morte, vulnerabilidade temporária e calamidade.'],
  ['busca ativa', 'Procura intencional, no território, por famílias e pessoas que precisam do serviço e ainda não chegaram até ele.'],
  ['acolhida', 'Primeiro contato e postura de recepção: escutar sem julgar, entender a demanda, informar direitos e combinar os próximos passos.'],
  ['escuta qualificada', 'Escuta atenta e sem julgamento, que busca compreender a situação e o contexto da pessoa para orientar o cuidado ou o encaminhamento.'],
  ['referenciamento|família referenciada', 'Vínculo das famílias de um território com a unidade, como o CRAS, que responde por acolhê-las e acompanhá-las.'],
  ['contrarreferência', 'Retorno que o serviço que recebeu um encaminhamento dá a quem encaminhou, para o cuidado continuar articulado.'],
  ['matriciamento|apoio matricial', 'Apoio de uma equipe especializada a outra, com discussão de casos e cuidado compartilhado, sem apenas transferir a pessoa de um serviço para outro.'],
  ['PTS|Projeto Terapêutico Singular', 'Plano de cuidado construído pela equipe junto com a pessoa, e quando possível a família, com metas, responsáveis e revisão.'],
  ['PAF|Plano de Acompanhamento Familiar', 'Plano construído com a família no acompanhamento, com objetivos, ações, responsabilidades e prazos para revisão.'],
  ['CAPS|Centro de Atenção Psicossocial', 'Serviço do SUS, de base comunitária, para pessoas em sofrimento mental intenso, incluindo o relacionado a álcool e outras drogas.'],
  ['RAPS|Rede de Atenção Psicossocial', 'Rede do SUS que articula atenção básica, CAPS, urgência, hospital e outros pontos para o cuidado em saúde mental.'],
  ['redução de danos', 'Abordagem que busca diminuir riscos e prejuízos ligados ao uso de drogas, respeitando a escolha da pessoa, sem exigir abstinência como condição para cuidar.'],
  ['vulnerabilidade social|vulnerabilidade', 'Condição de fragilidade diante da falta de renda, de acesso a direitos e serviços ou de vínculos de apoio. É produzida por desigualdades, não é um traço da pessoa.'],
  ['risco social', 'Situação em que há ameaça ou ocorrência de dano ou violação de direitos.'],
  ['território', 'O lugar vivido: além do mapa, as relações, os recursos, os conflitos e a história de quem mora ali.'],
  ['intersetorialidade', 'Ação conjunta de diferentes políticas, como assistência, saúde e educação, diante de um mesmo problema.'],
  ['protagonismo', 'Participação da pessoa como sujeito que decide e age, e não apenas como quem recebe o serviço.'],
  ['resiliência', 'Processo de enfrentar adversidades e se reorganizar, que depende também de apoios, vínculos e condições de vida.'],
  ['anamnese', 'Entrevista que levanta a história da pessoa: queixa, desenvolvimento, saúde, família e contexto.'],
  ['psicodiagnóstico', 'Tipo de avaliação psicológica, com tempo delimitado, para compreender o funcionamento psicológico de uma pessoa e orientar o encaminhamento.'],
  ['estudo social', 'Levantamento e análise da situação da família e do seu contexto, para fundamentar o acompanhamento ou um parecer.'],
  ['SATEPSI|Sistema de Avaliação de Testes Psicológicos', 'Sistema do Conselho Federal de Psicologia que informa quais testes psicológicos têm parecer favorável para uso.'],
  ['LGPD|Lei Geral de Proteção de Dados Pessoais', 'Lei que regula a coleta e o uso de dados pessoais. Dados como os de saúde são sensíveis e pedem cuidado maior.'],
  ['ECA|Estatuto da Criança e do Adolescente', 'Lei que trata crianças e adolescentes como sujeitos de direitos, com prioridade absoluta e proteção integral.'],
  ['capacitismo', 'Discriminação contra pessoas com deficiência, inclusive ao tratá-las como incapazes ou dignas de pena.'],
  ['estigma', 'Marca social negativa que desqualifica uma pessoa ou grupo e leva à discriminação.']
];

let gltIndice = null;
const gltChave = function (t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); };

// { termo, texto } ou null. Aceita sem acento, em qualquer caixa e no plural simples.
export function glossarioAchar(termo) {
  if (!gltIndice) {
    gltIndice = {};
    GLT_TERMOS.forEach(function (l) { const nomes = l[0].split('|'); nomes.forEach(function (n) { gltIndice[gltChave(n)] = { termo: nomes[0], texto: l[1] }; }); });
  }
  const k = gltChave(termo);
  return gltIndice[k] || gltIndice[k.replace(/s$/, '')] || null;
}

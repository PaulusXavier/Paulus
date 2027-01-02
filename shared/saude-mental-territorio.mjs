// Territórios CAPS e cobertura psicológica em UBS de Boa Vista, espelhados das listas explícitas do Argo SUAS.
// Não inventa cobertura: a macroárea 8 não tem UBS com atendimento psicológico identificada no cadastro consultado.
import { DIRETORIO_BOA_VISTA } from './diretorio-boa-vista.mjs';
const MACRO = {
  1:['Cidade Satélite','Murilo Teixeira','Piscicultura','Santa Tereza','Jardim Caranã','União'],
  2:['Aeroporto','Jardim Floresta','Caranã','Cauamé','Said Salomão'],
  3:['31 de Março','São Francisco','Nossa Senhora da Aparecida','Bairro dos Estados','Paraviana','Caçari','São Vicente','Calungá','Canarinho','Centro','São Pedro','Mecejana'],
  4:['Dr. Sílvio Leite','Jardim Primavera','Alvorada','Equatorial','Laura Moreira'],
  5:['Asa Branca','Cambará','Nova Canaã','Olímpico','Jóquei Clube','Professora Aracelis Souto Maior','Tancredo Neves','Caimbé'],
  6:['13 de Setembro','Buritis','Centenário','Cinturão Verde','Liberdade','Pricumã'],
  7:['Jardim Tropical','Senador Hélio Campos','Pintolândia','Dr. Sílvio Botelho','Santa Luzia'],
  8:['Nova Cidade','Operário','Dr. Airton Rocha','Governador Aquilino Mota Duarte','Raiar do Sol','Bela Vista','São Bento']
};
const CAPS=[
 {name:'CAPS II',address:'R. Pavão, 295 - Mecejana, Boa Vista-RR',phone:'(95) 3624-2384',areas:[1,2,3,6],hours:'Segunda a sexta, 08:00 às 18:00 (pode se estender a um 3º turno até 21h)',note:'Saúde mental; atende crianças a partir de 4 anos. Boa Vista não tem CAPS infantil (CAPS i).'},
 {name:'CAPS III',address:'Av. Cap. Ene Garcês, 497 - Centro, Boa Vista-RR',phone:'(95) 98404-4219',areas:[4,5,7,8],hours:'Porta aberta diurna; acolhimento noturno para pacientes já em acompanhamento',note:'Voltado a pessoas com transtornos mentais graves e persistentes; o acolhimento noturno não equivale a pronto-socorro psiquiátrico.'},
 {name:'CAPS AD III',address:'R. José Bonifácio, 630 - Aparecida, Boa Vista-RR',phone:'(95) 98407-2238',areas:[1,2,3,4,5,6,7,8],hours:'Funcionamento 24h; acolhimento noturno com até 12 leitos de observação/monitoramento',note:'Atenção psicossocial relacionada a necessidades decorrentes do uso de álcool e outras drogas; novos acolhimentos costumam ser diurnos.'}
];
const UBS=[
 {name:'UBS Dr. Hélio Macedo',macro:1,address:'Rua Joca Farias, 2199 - Jardim Caranã, Boa Vista-RR, 69313-600',phone:'(95) 3625-9550'},
 {name:'UBS Prof. Mariano de Andrade',macro:1,address:'Av. Deco Fonteles, 264 - Caranã, Boa Vista-RR',phone:'Não consta'},
 {name:'UBS Olenka Macellaro',macro:2,address:'Av. Mário Homem de Melo, 5075 - Caimbé, Boa Vista-RR, 69312-155',phone:'Não consta'},
 {name:'UBS Edna Diniz',macro:2,address:'Rua Francisco Cândido, 177 - Aeroporto, Boa Vista-RR',phone:'(95) 3623-3962'},
 {name:'UBS Dra. Sandra Maria',macro:3,address:'R. Maj. Carlos Mardel, 466 - Trinta e Um de Março, Boa Vista-RR, 69305-290',phone:'Não consta'},
 {name:'UBS Dr. Silvio Botelho',macro:3,address:'Av. Minas Gerais, 512 - Paraviana, Boa Vista-RR',phone:'Não consta'},
 {name:'UBS Mecejana',macro:3,address:'R. Pavão, 195 - Mecejana, Boa Vista-RR, 69304-451',phone:'Não consta'},
 {name:'UBS Aygara Motta',macro:4,address:'R. José Lacerda, 256 - Cidade Satélite, Boa Vista-RR',phone:'Não consta'},
 {name:'UBS Dr. Silvio Leite',macro:4,address:'R. Vicente Tavares de Melo, 615 - Nova Canaã, Boa Vista-RR',phone:'Não consta'},
 {name:'UBS Jorge André Gurjão',macro:4,address:'R. CC 24, 341 - Laura Moreira, Boa Vista-RR, 69318-115',phone:'Não consta'},
 {name:'UBS Asa Branca',macro:5,address:'R. Francisco Custódio de Andrade, 505 - Asa Branca, Boa Vista-RR, 69312-258',phone:'Não consta'},
 {name:'UBS Buritis',macro:6,address:'R. Raimundo Figueiras, 661 - Buritis, Boa Vista-RR, 69309-221',phone:'Não consta'},
 {name:'UBS Santa Luzia',macro:7,address:'Av. Abel Monteiro Reis, 1786 - Pintolândia, Boa Vista-RR, 69316-398',phone:'Não consta'},
 {name:'UBS Sayonara',macro:7,address:'Av. Raimundo Rodrigues Coelho, 2280 - Dr. Silvio Botelho, Boa Vista-RR, 69316-762',phone:'Não consta'}
];
// UBS com psicólogo(a) próprio(a) por informação de campo no Argo (sem lista de abrangência por macroárea): vale só para o bairro onde fica.
const UBS_CAMPO=[
 {name:'UBS Bernardo Alem (UBS Vila Jardim)',bairros:['Cidade Satélite','Vila Jardim'],address:'R. Josemar Batista de Souza, 1200 - Cidade Satélite (Conj. Vila Jardim), Boa Vista-RR',phone:'Não consta'}
];
// Outras grafias de bairro que o Argo usa: nome canônico (da lista de macroáreas, ou fora dela).
const APELIDOS_BAIRRO={'araceli souto maior':'Professora Aracelis Souto Maior','aracelis souto maior':'Professora Aracelis Souto Maior','professora araceli souto maior':'Professora Aracelis Souto Maior','vila jardim':'Vila Jardim'};
const normSaudeMental=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\b(doutor|doutora|dr|dra)\b/g,'dr').replace(/\b(bairro|conjunto|loteamento)\b/g,' ').replace(/[^a-z0-9]+/g,' ').trim();
const reBairroSM=b=>new RegExp(`\\b${normSaudeMental(b).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}\\b`);
const acharBairro=n=>Object.values(MACRO).flat().find(b=>reBairroSM(b).test(n))||Object.entries(APELIDOS_BAIRRO).find(([a])=>reBairroSM(a).test(n))?.[1];
const campoDoBairroSM=b=>UBS_CAMPO.filter(u=>u.bairros.some(x=>normSaudeMental(x)===normSaudeMental(b)));
const FECHO_PSI='Confirme a agenda com a unidade antes de encaminhar.';
const fichaSM=(nome,endereco,telefone,extras=[])=>[`**${nome}**`,`- Endereço: ${endereco}`,telefone&&telefone!=='Não consta'?`- Telefone: ${telefone}`:'',...extras].filter(Boolean).join('\n');
const macroDe=b=>Number(Object.keys(MACRO).find(k=>MACRO[k].some(x=>normSaudeMental(x)===normSaudeMental(b))))||null;
const fichasPsi=(bairro,m)=>[...UBS.filter(u=>u.macro===m),...campoDoBairroSM(bairro)].map(u=>fichaSM(u.name,u.address,u.phone));
function listarTodasUBS(){const bl=Object.entries(MACRO).map(([m,bs])=>{const us=UBS.filter(u=>u.macro===Number(m));return `**Macroárea ${m}**\nBairros: ${bs.join(', ')}\n${us.length?us.map(u=>`- ${u.name}: ${u.address}`).join('\n'):'- Nenhuma UBS com atendimento psicológico cadastrada'}`;}).join('\n\n');
 const campo=UBS_CAMPO.map(u=>`- ${u.name}: ${u.address} (bairros: ${u.bairros.join(', ')})`).join('\n');
 return `**UBS com atendimento psicológico em Boa Vista**\n\n${bl}\n\n**Além das macroáreas**\n${campo}\n\n${FECHO_PSI}`;}
function apresentarCaps(bairro){const m=macroDe(bairro);if(!m)return null;return CAPS.filter(c=>c.areas.includes(m)).map(c=>fichaSM(c.name,c.address,c.phone,[`- Horário: ${c.hours}`,`- Observação: ${c.note}`])).join('\n\n');}

// "Qual é a UBS do Centenário?" pede a unidade que FICA no bairro, não a referência em psicologia.
const UBS_DIR=DIRETORIO_BOA_VISTA.filter(u=>/^UBS\b/.test(u.nome));
const BAIRROS_UBS=[...new Set([...Object.values(MACRO).flat(),...UBS_DIR.map(u=>u.bairro),'Vila Jardim'])];
const PALAVRAS_PEDIDO=new Set('a o as os e qual quais que quem onde fica ficam localiza localizada localizado tem existe ha procure procura procurar busque busca buscar ache achar encontre encontrar me mostre mostra diga informe passe quero preciso saber endereco telefone contato numero localizacao unidade basica de saude ubs posto do da dos das no na nos nas em para pra ao bairro daqui favor por ai eh sao la'.split(' '));
const distanciaSM=(a,b)=>{let ant=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const at=[i];for(let j=1;j<=b.length;j++)at[j]=Math.min(ant[j]+1,at[j-1]+1,ant[j-1]+(a[i-1]===b[j-1]?0:1));ant=at;}return ant[b.length];};
// Aceita erro de digitação em nome longo de bairro ("centenáio", "centenáior").
function corrigirBairro(n){const p=n.split(' ');for(const b of BAIRROS_UBS){const alvo=normSaudeMental(b),k=alvo.split(' ').length;if(alvo.length<8)continue;for(let i=0;i+k<=p.length;i++){const trecho=p.slice(i,i+k).join(' ');const d=distanciaSM(trecho,alvo);if(d>0&&d<=2&&trecho[0]===alvo[0])return [...p.slice(0,i),alvo,...p.slice(i+k)].join(' ');}}return n;}
function ubsDoBairro(n){
 if(!/\b(ubs|posto de saude|unidade basica)\b/.test(n))return null;
 const sobra=t=>t.split(' ').filter(w=>w&&!PALAVRAS_PEDIDO.has(w));
 const ficha=u=>fichaSM(u.nome,u.endereco,u.telefone,u.obs?[`- Atenção: ${u.obs}`]:[]);
 // nome completo da unidade escrito sem "do/da" ("UBS Dr. Silvio Botelho")
 const exata=UBS_DIR.find(u=>{const nome=normSaudeMental(u.nome);return new RegExp(`\\b${nome}\\b`).test(n)&&!sobra(n.replace(nome,' ')).length;});
 if(exata)return {tipoSaude:'ubs-bairro',texto:ficha(exata)};
 const bairro=[...BAIRROS_UBS].sort((a,b)=>b.length-a.length).find(b=>reBairroSM(b).test(n));
 if(!bairro||sobra(n.replace(reBairroSM(bairro),' ')).length)return null;
 const alvo=normSaudeMental(bairro);
 const noEndereco=alvo==='vila jardim'||alvo==='equatorial';
 const achadas=UBS_DIR.filter(u=>normSaudeMental(u.bairro)===alvo||(noEndereco&&normSaudeMental(u.endereco).includes(alvo)));
 if(!achadas.length)return {tipoSaude:'nao-consta',texto:`Não há UBS cadastrada no bairro **${bairro}**.\n\nPara saber a referência em psicologia, pergunte: "psicólogo no ${bairro}".`};
 return {tipoSaude:'ubs-bairro',texto:`${achadas.map(ficha).join('\n\n')}\n\nPrecisa de atendimento psicológico? Pergunte: "psicólogo no ${bairro}".`};
}
export function respostaDeSaudeMentalTerritorio(texto){
 let n=normSaudeMental(texto); const pedeCaps=/\bcaps\b|centro de atencao psicossocial/.test(n); const pedePsi=/psicolog|psicoterapia|saude mental/.test(n); const pedeUbs=/\b(ubs|posto de saude|unidade basica)\b/.test(n);
 if(!pedeCaps&&!pedeUbs&&!pedePsi)return null;
 if(!pedeCaps&&!pedeUbs&&/\bcras\b|tecnic|equipe|referencia tecnica|divisao territorial/.test(n))return null;
 n=corrigirBairro(n);
 if(!pedeCaps&&!pedePsi)return /\b(cras|creas)\b/.test(n)?null:ubsDoBairro(n);
 const bairro=acharBairro(n);
 if(!bairro&&!pedeCaps&&/\b(cada|todos|todas|todo|lista|listar|quais|divisao|dividid[oa]s?)\b/.test(n)&&/\b(bairro|bairros|territorio|macroarea|macroareas|ubs)\b/.test(n))return {tipoSaude:'ubs-psicologia-lista',texto:listarTodasUBS()};
 const pedidoTerritorial = /\b(bairro|bairros|territorio|macroarea|abrangencia|atende|cobre|referencia)\b/.test(n);
 if(!bairro && !pedidoTerritorial)return null;
 if(pedeCaps){if(bairro){const resp=apresentarCaps(bairro);return resp?{tipoSaude:'caps',texto:`**CAPS de referência para o bairro ${bairro}**\n\n${resp}\n\nA escolha depende do tipo de cuidado.`}:{tipoSaude:'nao-consta',texto:`Não há CAPS de referência cadastrado para o bairro ${bairro}.`};}const lista=CAPS.map(c=>fichaSM(c.name,c.address,c.phone,[`- Macroáreas: ${c.areas.join(', ')}`])).join('\n\n');return {tipoSaude:'caps',texto:`**CAPS de Boa Vista**\n\n${lista}\n\nInforme o bairro para saber a referência.`};}
 if(!bairro)return {tipoSaude:'ubs-psicologia',texto:'Diga o bairro de Boa Vista para eu indicar a UBS com atendimento psicológico.'};
 const m=macroDe(bairro);const fichas=fichasPsi(bairro,m);
 if(fichas.length)return {tipoSaude:'ubs-psicologia',texto:`**Atendimento psicológico para o bairro ${bairro}**${m?` (Macroárea ${m})`:''}\n\n${fichas.join('\n\n')}\n\n${FECHO_PSI}`};
 if(m===8)return {tipoSaude:'nao-consta',texto:`O bairro ${bairro} é da Macroárea 8, que não tem UBS com atendimento psicológico cadastrada. Confirme com a rede municipal.`};
 return {tipoSaude:'nao-consta',texto:`Não há UBS com atendimento psicológico cadastrada para o bairro ${bairro}. Confirme com a rede municipal.`};
}
export const territoriosSaudeMental={caps:CAPS,macroareas:MACRO,ubs:UBS,ubsCampo:UBS_CAMPO};

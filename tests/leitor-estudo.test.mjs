import test from 'node:test';
import assert from 'node:assert/strict';
import '../console/leitor-estudo.js';

const E = globalThis.PaulusLeitorEstudo;
const b = (t, titulo) => ({ t, titulo: !!titulo });
// artigo inventado
const artigo = [
  { i: 0, blocos: [b('Acolhida e vínculo na proteção básica', true), b('Resumo: Este artigo discute a acolhida no atendimento às famílias. A escuta qualificada favorece o vínculo com o serviço e a permanência nos grupos.'), b('Palavras-chave: acolhida; vínculo; família.'),
    b('1. Introdução', true), b('A acolhida é uma postura de escuta que organiza o primeiro contato das famílias com o serviço. O objetivo deste estudo é analisar como a acolhida fortalece o vínculo das famílias acompanhadas.')] },
  { i: 1, blocos: [b('2. Método', true), b('Foi realizada uma pesquisa qualitativa com entrevista de doze participantes acompanhados pelo serviço durante um ano.'),
    b('3. Resultados', true), b('Os resultados mostram que a escuta atenta das famílias fortalece o vínculo e reduz o abandono do acompanhamento. Maria Souza relatou que a equipe lembrava o nome de cada filho dela.')] },
  { i: 2, blocos: [b('4. Considerações finais', true), b('Conclui-se que a acolhida precisa ser planejada pela equipe como parte permanente do trabalho com as famílias. Maria Souza voltou ao grupo depois da visita da equipe.'),
    b('Referências', true), b('SILVA, Ana. Escuta no território. São Paulo: Editora Um, 2019. SOUZA, Bruno. Vínculo e cuidado. Recife: Editora Dois, 2021.')] }
];

test('estudo: frases não se partem em abreviações', () => {
  assert.deepEqual(E.dividirFrases('Segundo Silva et al. (2019), a p. 12 mostra isso. O Dr. Lima concorda.'), ['Segundo Silva et al. (2019), a p. 12 mostra isso.', 'O Dr. Lima concorda.']);
});

test('estudo: resumo de artigo separa as partes e não usa as referências', () => {
  const r = E.resumoArtigo(artigo, { titulo: 'Acolhida e vínculo' });
  assert.match(r.autor, /^Este artigo discute/);
  assert.equal(r.chavesDoAutor, 'acolhida; vínculo; família');
  const parte = (id) => r.partes.find((p) => p.id === id);
  assert.match(parte('objetivo').frases[0].t, /O objetivo deste estudo/);
  assert.equal(parte('metodo').frases[0].u, 1);
  assert.match(parte('resultados').frases[0].t, /resultados mostram|Maria/);
  assert.match(parte('conclusao').frases.map((f) => f.t).join(' '), /Conclui-se/);
  assert.ok(r.partes.every((p) => p.frases.every((f) => !/Editora/.test(f.t))));
});

test('estudo: cabeçalho corrido repetido sai do texto', () => {
  const u = [0, 1, 2, 3].map((i) => ({ i, blocos: [b('Revista Exemplo, v. 2, p. ' + (10 + i)), b('Texto próprio da página número ' + 'x'.repeat(i + 1) + '.')] }));
  assert.ok(E.semRepeticoes(u).every((x) => x.blocos.length === 1));
});

test('estudo: capítulos pelo sumário ou pelos títulos, e resumo de cada um', () => {
  const livro = [
    { i: 0, blocos: [b('Capítulo 1 - A escuta', true), b('A escuta qualificada é uma postura que reconhece a história de cada família atendida no serviço.')] },
    { i: 1, blocos: [b('A escuta também orienta o plano de acompanhamento construído junto com a família e a equipe.')] },
    { i: 2, blocos: [b('Capítulo 2 - O território', true), b('O território reúne as relações de vizinhança, os serviços públicos e os riscos vividos pelas famílias.')] }
  ];
  const c = E.capitulos(livro, []);
  assert.deepEqual(c.map((x) => [x.titulo, x.ini.u, x.fim.u]), [['Capítulo 1 - A escuta', 0, 2], ['Capítulo 2 - O território', 2, 3]]);
  const r = E.resumoCapitulo(livro, c[0]);
  assert.ok(r.frases.length && r.frases.every((f) => f.u < 2));
  const tudo = E.resumoLivro(livro, c, { titulo: 'Livro' });
  assert.equal(tudo.capitulos.length, 2);
  assert.equal(E.capitulos(livro, [{ titulo: 'Parte única', nivel: 0, u: 1 }])[0].ini.u, 1);
});

test('estudo: ir para página (impressa e do arquivo), capítulo e título com erro de digitação', () => {
  const titulos = [{ titulo: 'Sumário' }, { titulo: 'Capítulo III — O território' }, { titulo: '4 Acompanhamento familiar' }];
  const op = { total: 20, rotulos: ['i', 'ii', '1', '2', '3'], titulos };
  assert.deepEqual(E.irPara('página 2', op).map((x) => x.pag), [4, 2]);
  assert.deepEqual(E.irPara('12', op).map((x) => x.pag), [12]);
  assert.deepEqual(E.irPara('capítulo 3', op), [{ tipo: 'titulo', k: 1 }]);
  assert.deepEqual(E.irPara('cap. quatro', { titulos }), [{ tipo: 'titulo', k: 2 }]);
  assert.deepEqual(E.irPara('cap 4', op), [{ tipo: 'titulo', k: 2 }]);
  assert.deepEqual(E.irPara('teritorio', op), [{ tipo: 'titulo', k: 1 }]);
  assert.deepEqual(E.irPara('999', op), []);
});

test('estudo: perguntar, nomes, conceitos, referências e citação', () => {
  assert.equal(E.perguntar(artigo, 'quantos participantes na entrevista?')[0].u, 1);
  assert.deepEqual(E.perguntar(artigo, 'astronomia'), []);
  const n = E.nomes(artigo).find((x) => x.nome === 'Maria Souza');
  assert.deepEqual([n.vezes, n.onde], [2, [1, 2]]);
  assert.deepEqual(E.conceitos(artigo).map((x) => x.termo), ['acolhida']);
  assert.ok(E.nomes(artigo.concat([{ i: 3, blocos: [b('Conclui-se isto. Conclui-se aquilo.')] }])).every((x) => x.nome !== 'Conclui'));
  assert.equal(E.referencias(artigo).length, 2);
  assert.match(E.citacaoAbnt({ titulo: 'Vínculo', autor: 'Ana Silva', ano: '2020' }, new Date(2026, 0, 2)), /^SILVA, Ana\. Vínculo\. \[Local\]: \[Editora ou periódico\], 2020\./);
});

test('estudo: texto do OCR vira parágrafos, com os títulos separados', () => {
  assert.deepEqual(E.blocosDoOcr('Introdução\nA acolhida organiza o pri-\nmeiro contato.\n\nCapítulo 2 - O território\nOutro parágrafo.'), [
    { t: 'Introdução', titulo: true }, { t: 'A acolhida organiza o primeiro contato.', titulo: false },
    { t: 'Capítulo 2 - O território', titulo: true }, { t: 'Outro parágrafo.', titulo: false }]);
  assert.equal(E.semTexto([{ t: '12' }]), true);
});

test('estudo: fichamento cita autor, ano e página, na ordem do livro', () => {
  assert.equal(E.chamada({ autor: 'Ana Silva; Bruno Lima Filho', ano: '2020' }, '12'), '(SILVA; LIMA FILHO, 2020, p. 12)');
  const md = E.fichamento({ titulo: 'Vínculo', autor: 'Ana Silva' }, 'SILVA, Ana. Vínculo.', [{ texto: 'segundo', pagina: '9', ordem: 2 }, { texto: 'primeiro', nota: 'usar', pagina: '3', ordem: 1 }]);
  assert.match(md, /“primeiro” \(SILVA, \[ano\], p\. 3\)\n\nMinha nota: usar\n\n“segundo”/);
});

test('leitor: linhas do OCR viram frações da página e passam pela cópia de segurança', async () => {
  await import('../console/leitor-nucleo.js');
  const N = globalThis.PaulusLeitorNucleo;
  const l = N.linhasDoOcr([{ text: ' Uma linha\n', bbox: { x0: 10, y0: 20, x1: 110, y1: 40 } }, { text: ' ', bbox: { x0: 0, y0: 0, x1: 1, y1: 1 } }], 200, 400);
  assert.deepEqual(l, [[0.05, 0.05, 0.5, 0.05, 'Uma linha']]);
  const livro = N.livroSeguro({ id: 'abcdef', tipo: 'pdf', ocrPos: { 1: { g: 0, l: l.concat([[2, 0, 0, 0, 'fora']]) }, x: {} } });
  assert.deepEqual(livro.ocrPos, { 1: { g: 0, l } });
});

test('leitor: título em maiúsculas não cola no parágrafo, mesmo com a letra do corpo', async () => {
  await import('../console/leitor-nucleo.js');
  const N = globalThis.PaulusLeitorNucleo;
  const item = (str, y) => ({ str, transform: [10, 0, 0, 10, 50, y], height: 10, width: str.length * 5, hasEOL: true });
  const p = N.paragrafosDoPdf([item('UM TÍTULO COMPRIDO QUE', 700), item('CONTINUA ABAIXO', 688), item('1 INTRODUÇÃO', 670), item('A proteção social organiza os serviços do', 658), item('território inteiro.', 646), item('Referências', 620), item('SILVA, Ana. Obra. 2019.', 608)]);
  assert.deepEqual(p.map((x) => [x.titulo, x.t]), [[true, 'UM TÍTULO COMPRIDO QUE CONTINUA ABAIXO'], [true, '1 INTRODUÇÃO'], [false, 'A proteção social organiza os serviços do território inteiro.'], [true, 'Referências'], [false, 'SILVA, Ana. Obra. 2019.']]);
});

test('estudo: parágrafo partido entre páginas é costurado e o Abstract não entra no resumo', () => {
  const u = [{ i: 0, blocos: [b('RESUMO', true), b('Texto do resumo em português sobre o tema estudado.'), b('ABSTRACT', true), b('English text.'), b('Introdução', true), b('O vínculo resulta de encontros repetidos e')] },
    { i: 1, blocos: [b('previsíveis com as famílias.')] }];
  assert.ok(E.marcarPartes(u).some((x) => x.t === 'O vínculo resulta de encontros repetidos e previsíveis com as famílias.'));
  assert.equal(E.resumoArtigo(u).autor, 'Texto do resumo em português sobre o tema estudado.');
  assert.deepEqual(E.nomes([{ i: 0, blocos: [b('Também choveu. Também ventou.')] }]), []);
});

test('estudo: blocos de um capítulo guardam títulos e ids', () => {
  const tx = (v) => ({ nodeType: 3, nodeValue: v });
  const el = (localName, filhos, id) => ({ nodeType: 1, localName, childNodes: filhos, getAttribute: (a) => (a === 'data-lv-id' ? id || null : null) });
  assert.deepEqual(E.blocosDoNo(el('div', [el('h2', [tx('Título')], 'c1'), el('p', [tx('Um '), el('em', [tx('dois')])])])),
    [{ t: 'Título', titulo: true, ids: ['c1'] }, { t: 'Um dois', titulo: false, ids: [] }]);
});

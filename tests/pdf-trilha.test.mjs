import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { lerHabilidade, escolherHabilidades, MAX_CORPO_HABILIDADE } from '../shared/habilidades.mjs';

// Trilha ampliada de PDF : 21 roteiros novos, todos apoiados no que o código de PDF realmente faz.
const IDS = ['pdf-oficina-no-aparelho', 'pdf-ler-resumir-confiavel', 'pdf-escaneado-ocr', 'pdf-extrair-tabelas', 'pdf-formularios', 'pdf-assinatura-digital',
  'pdf-tarja-segura', 'pdf-acessibilidade', 'pdf-arquivamento-preservacao', 'pdf-protecao-compartilhamento', 'pdf-metadados-informacoes', 'pdf-impressao',
  'pdf-anotacoes-revisao', 'pdf-citar-localizar-fontes', 'pdf-comparar-versoes', 'pdf-criar-do-documento-fonte', 'pdf-digitalizacao-qualidade',
  'pdf-solucao-problemas', 'pdf-organizar-arquivos', 'pdf-autenticidade-integridade', 'pdf-trilha-estudo'];
const pasta = new URL('../habilidades/', import.meta.url);
const ler = f => lerHabilidade(readFileSync(new URL(f, pasta), 'utf8'), f);
const todas = readdirSync(pasta).filter(f => f.startsWith('pdf-') && f.endsWith('.md')).map(ler);
const novas = todas.filter(h => IDS.includes(h.id));

test('trilha de PDF: os 21 roteiros existem, cabem no limite e têm id igual ao arquivo', () => {
  assert.equal(novas.length, IDS.length);
  for (const h of novas) assert.ok(h.instrucoes.length <= MAX_CORPO_HABILIDADE, h.id);
});

test('trilha de PDF: nenhum gatilho de uma palavra só (senão "pdf" puxaria tudo)', () => {
  for (const h of novas) for (const g of h.gatilhos) assert.ok(g.length >= 2, h.id + ' ' + g.join(' '));
});

test('trilha de PDF: sem número de lei, telefone, e-mail ou CPF nos roteiros', () => {
  for (const h of novas) {
    assert.doesNotMatch(h.instrucoes, /\b(lei|decreto|portaria|resolu[cç][aã]o)\s*(n[º°.]?\s*)?\d/i, h.id);
    assert.doesNotMatch(h.instrucoes, /\(\d{2}\)\s*\d|\d{3}\.\d{3}\.\d{3}-\d{2}|@\w+\.\w+/, h.id);
  }
});

test('trilha de PDF: honestidade sobre limites (limites do OCR, assinatura em imagem, tarja vira imagem)', () => {
  const t = id => novas.find(h => h.id === id).instrucoes;
  assert.match(t('pdf-escaneado-ocr'), /30 p[áa]ginas por pedido/i);
  assert.match(t('pdf-assinatura-digital'), /N[ãa]o faço isso/);
  assert.match(t('pdf-tarja-segura'), /como imagem/);
  assert.match(t('pdf-arquivamento-preservacao'), /n[ãa]o geram PDF\/A/i);
});

test('trilha de PDF: cada pedido chama o roteiro certo (no máximo dois)', () => {
  const todasH = readdirSync(pasta).filter(f => f.endsWith('.md') && f !== 'LEIA-ME.md').map(ler);
  const casos = [
    ['resuma este pdf longo de 200 páginas', 'pdf-ler-resumir-confiavel'], ['faz ocr no pdf?', 'pdf-escaneado-ocr'],
    ['como passar tabela do pdf para excel', 'pdf-extrair-tabelas'], ['como preencher formulário pdf', 'pdf-formularios'],
    ['como assinar pdf com certificado digital', 'pdf-assinatura-digital'], ['tarjar cpf no pdf', 'pdf-tarja-segura'],
    ['pdf acessível para leitor de tela', 'pdf-acessibilidade'], ['arquivar pdf por muitos anos', 'pdf-arquivamento-preservacao'],
    ['como enviar pdf com segurança', 'pdf-protecao-compartilhamento'], ['ver os metadados do pdf', 'pdf-metadados-informacoes'],
    ['4 páginas por folha no pdf', 'pdf-impressao'], ['destacar palavras no pdf', 'pdf-anotacoes-revisao'],
    ['como citar um pdf no relatório', 'pdf-citar-localizar-fontes'], ['comparar dois pdfs', 'pdf-comparar-versoes'],
    ['digitalizar com qualidade o documento', 'pdf-digitalizacao-qualidade'], ['meu pdf não abre', 'pdf-solucao-problemas'],
    ['como organizar os pdfs do serviço', 'pdf-organizar-arquivos'], ['suspeito que o pdf foi adulterado', 'pdf-autenticidade-integridade'],
    ['quero aprender pdf do zero', 'pdf-trilha-estudo'], ['o que o paulus faz com pdf?', 'pdf-oficina-no-aparelho'],
    ['remover páginas em branco do pdf', 'pdf-oficina-no-aparelho'], ['como juntar pdf e remover página?', 'pdf-editar-no-aparelho']
  ];
  for (const [p, esperado] of casos) {
    const r = escolherHabilidades(todasH, p, [], 'argo').map(h => h.id);
    assert.ok(r.includes(esperado) && r.length <= 2, p + ' -> ' + r.join(','));
  }
});

test('trilha de PDF: perguntas comuns não puxam roteiro novo de PDF', () => {
  const todasH = readdirSync(pasta).filter(f => f.endsWith('.md') && f !== 'LEIA-ME.md').map(ler);
  for (const p of ['o que é o CRAS?', 'valor do Bolsa Família', 'tabela dinâmica no excel', 'assinatura do técnico no relatório',
    'imprimir a planilha do excel', 'resumir um texto para a família', 'digitalizar documento do cadúnico', 'como fazer um relatório técnico?']) {
    const r = escolherHabilidades(todasH, p, [], 'argo').map(h => h.id).filter(id => IDS.includes(id));
    assert.deepEqual(r, [], p);
  }
});

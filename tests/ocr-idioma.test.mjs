// Garante que os dados de idioma do OCR (folha escaneada na Rota de Visita / Mapa e rotas) estão no formato que o app procura:
// um ARQUIVO <idioma>.traineddata.gz (e não uma pasta com esse nome, nem um placeholder vazio). Sem isso o OCR dá "HTTP 404" no site publicado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const LANG = join(dirname(fileURLToPath(import.meta.url)), '..', 'vendor', 'tesseract', 'lang');

test('OCR: não há pasta com nome de arquivo .traineddata', () => {
  for (const n of readdirSync(LANG)) if (/\.traineddata(\.gz)?$/.test(n)) assert.ok(statSync(join(LANG, n)).isFile(), n + ' deve ser arquivo, não pasta');
});

test('OCR: existe ao menos um idioma (por ou eng) compactado, íntegro e de tamanho real', () => {
  const achados = ['por', 'eng'].filter((l) => { try { return statSync(join(LANG, l + '.traineddata.gz')).isFile(); } catch (e) { return false; } });
  assert.ok(achados.length >= 1, 'falta vendor/tesseract/lang/eng.traineddata.gz (ou por.traineddata.gz)');
  for (const l of achados) {
    const gz = readFileSync(join(LANG, l + '.traineddata.gz'));
    assert.ok(gz.length > 100000, l + '.traineddata.gz pequeno demais (' + gz.length + ' bytes): placeholder?');
    const cru = gunzipSync(gz);
    assert.ok(cru.length > 1000000, l + ' descompactado deveria ter MBs');
  }
});

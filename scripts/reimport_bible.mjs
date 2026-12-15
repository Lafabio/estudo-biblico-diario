// Reimporta o PDF da Bíblia com o parser corrigido e grava em data/bible.json.
import path from 'node:path';
import { parseBibleFile } from '../lib/bibleParser.js';
import { saveBibleData, ensureDirectories } from '../lib/storage.js';

ensureDirectories();
const pdfPath = path.join(process.cwd(), 'biblia', 'nwt_T.pdf');
console.log('importando', pdfPath, '...');
const parsed = await parseBibleFile(pdfPath, 'Tradução do Novo Mundo (NWT)');
await saveBibleData(parsed);
console.log(
  `OK: ${parsed.totalBooks} livros, ${parsed.totalChapters} capítulos, ${parsed.totalVerses} versículos`
);

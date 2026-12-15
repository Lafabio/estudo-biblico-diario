// Procura páginas cujo CABEÇALHO contém um trecho: node scripts/find_header.mjs "SALMOS 24"
import fs from 'node:fs';
import path from 'node:path';

const needle = process.argv.slice(2).join(' ').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '');

const PDF_PATH = path.join(process.cwd(), 'biblia', 'nwt_T.pdf');
const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
const data = new Uint8Array(fs.readFileSync(PDF_PATH));
const pdf = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;

console.log('procurando cabeçalho:', JSON.stringify(needle));
for (let p = 1; p <= pdf.numPages; p++) {
  const page = await pdf.getPage(p);
  const tc = await page.getTextContent();
  const head = tc.items
    .filter((i) => i.transform[5] >= 445)
    .map((i) => i.str)
    .join('')
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9]+/g, '');
  if (head.includes(needle)) console.log('p' + p, '|', head.slice(0, 80));
}

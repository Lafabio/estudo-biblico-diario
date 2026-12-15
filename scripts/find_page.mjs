// Localiza páginas cujo corpo contém um trecho (normalizado): node scripts/find_page.mjs "trecho"
const needle = process.argv.slice(2).join(' ').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const spacesNeedle = needle.replace(/ /g, '');

import fs from 'node:fs';
import path from 'node:path';
const PDF_PATH = path.join(process.cwd(), 'biblia', 'nwt_T.pdf');
const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
const data = new Uint8Array(fs.readFileSync(PDF_PATH));
const pdf = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;

console.log('procurando:', JSON.stringify(needle));
for (let p = 1; p <= pdf.numPages; p++) {
  const page = await pdf.getPage(p);
  const tc = await page.getTextContent();
  const body = tc.items
    .filter((i) => i.transform[5] < 445 && i.transform[5] > 28 && i.height > 6.1)
    .map((i) => i.str)
    .join('')
    .toUpperCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Z0-9]+/g, '');
  if (body.includes(spacesNeedle.replace(/ /g, ''))) console.log('p' + p);
}

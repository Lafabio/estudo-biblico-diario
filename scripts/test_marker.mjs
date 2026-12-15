// Reconstrói linhas de p479 e mostra onde o marcador \x01 foi inserido.
import fs from 'node:fs';
import path from 'node:path';
import { reconstructColumnLines } from '../lib/pdfBibleParser.js';

const PDF_PATH = path.join(process.cwd(), 'biblia', 'nwt_T.pdf');
const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
const data = new Uint8Array(fs.readFileSync(PDF_PATH));
const pdf = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;
const page = await pdf.getPage(479);
const tc = await page.getTextContent();

const bodyItems = tc.items.filter((i) => {
  const h = Math.abs(i.transform[3]) || i.height;
  return i.str && h > 6.1 && i.transform[5] < 445;
});
for (const side of ['esq', 'dir']) {
  const items = bodyItems.filter((i) => (side === 'esq' ? i.transform[4] < 155 : i.transform[4] >= 155));
  const lines = reconstructColumnLines(items);
  console.log(`--- ${side} ---`);
  for (const l of lines) {
    if (l.text.includes('\x01')) {
      console.log(`y=${Math.round(l.y)} ${JSON.stringify(l.text.slice(0, 90))}`);
    }
  }
}

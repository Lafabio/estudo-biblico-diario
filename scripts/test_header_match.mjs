// Testa a reconstrução do cabeçalho + matchBookFromHeader: node scripts/test_header_match.mjs <pag...>
import fs from 'node:fs';
import path from 'node:path';
import { reconstructColumnLines, matchBookFromHeader } from '../lib/pdfBibleParser.js';

const PDF_PATH = path.join(process.cwd(), 'biblia', 'nwt_T.pdf');
const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
const data = new Uint8Array(fs.readFileSync(PDF_PATH));
const pdf = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;

const pages = [];
for (const arg of process.argv.slice(2)) {
  const [a, b] = arg.split('-').map(Number);
  for (let p = a; p <= (b || a); p++) pages.push(p);
}

for (const p of pages) {
  const page = await pdf.getPage(p);
  const tc = await page.getTextContent();
  const bandLines = reconstructColumnLines(tc.items.filter((i) => i.transform[5] >= 445));
  const head = bandLines[0] || null;
  const book = head ? matchBookFromHeader(head.text) : null;
  console.log(
    `p${p} | y=${head ? Math.round(head.y) : '-'} h=${head ? head.maxH.toFixed(1) : '-'} | "${head ? head.text : ''}" => ${book || 'NULL'}`
  );
}

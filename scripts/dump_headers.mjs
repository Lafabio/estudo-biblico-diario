// Dump de cabecalhos de paginas: node scripts/dump_headers.mjs <inicio> <fim>
import fs from 'node:fs';
import path from 'node:path';

const PDF_PATH = path.join(process.cwd(), 'biblia', 'nwt_T.pdf');
const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
const data = new Uint8Array(fs.readFileSync(PDF_PATH));
const pdf = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;

const DIACRITICS = new Set(['´', 'ˆ', '˜', '`', '¸', '¨']);
function joinItems(items) {
  const clean = items
    .filter((i) => i.str && i.height > 6.1)
    .map((i) => ({ s: i.str.replace(/[\x00-\x1f]/g, ''), x: i.transform[4], y: i.transform[5], w: i.width }))
    .filter((i) => i.s.trim().length > 0 || DIACRITICS.has(i.s));
  clean.sort((a, b) => a.x - b.x);
  let text = '';
  let prevEnd = null;
  for (const it of clean) {
    if (prevEnd !== null && it.x - prevEnd > 1.8) text += ' ';
    text += it.s;
    prevEnd = it.x + it.w;
  }
  return text.replace(/\s+/g, ' ').trim();
}

const start = Number(process.argv[2]) || 1;
const end = Number(process.argv[3]) || start;
for (let p = start; p <= end; p++) {
  const page = await pdf.getPage(p);
  const tc = await page.getTextContent();
  const header = joinItems(tc.items.filter((i) => i.transform[5] >= 445));
  console.log(`p${p}: "${header}"`);
}

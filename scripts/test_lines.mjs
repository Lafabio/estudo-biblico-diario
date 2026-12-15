// Mostra TODAS as linhas de uma página com o livro detectado: node scripts/test_lines.mjs <pag...>
import fs from 'node:fs';
import path from 'node:path';
import { reconstructColumnLines, matchBookFromHeader } from '../lib/pdfBibleParser.js';

const PDF_PATH = path.join(process.cwd(), 'biblia', 'nwt_T.pdf');
const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
const data = new Uint8Array(fs.readFileSync(PDF_PATH));
const pdf = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;

for (const arg of process.argv.slice(2)) {
  const [a, b] = arg.split('-').map(Number);
  for (let p = a; p <= (b || a); p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    const band = reconstructColumnLines(tc.items.filter((i) => i.transform[5] >= 445));
    const body = reconstructColumnLines(tc.items.filter((i) => i.transform[5] < 445 && i.transform[5] > 28));
    console.log(`===== p${p} =====`);
    for (const l of band) {
      const bk = matchBookFromHeader(l.text);
      console.log(`  [band y=${Math.round(l.y)} h=${l.maxH.toFixed(1)}] ${bk ? '<<' + bk + '>> ' : ''}"${l.text}"`);
    }
    for (const l of body) {
      const bk = matchBookFromHeader(l.text);
      if (bk || l.maxH >= 14 || /^\d{1,3}\s/.test(l.text)) {
        console.log(`  [corp y=${Math.round(l.y)} h=${l.maxH.toFixed(1)}] ${bk ? '<<' + bk + '>> ' : ''}"${l.text.slice(0, 100)}"`);
      }
    }
  }
}

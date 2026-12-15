// Dump do layout de uma página: linhas de largura total + coluna esq/dir.
// Uso: node scripts/dump_page.mjs 332 [333]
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
    const bodyItems = tc.items.filter((i) => i.transform[5] > 28 && i.transform[5] < 445);
    const body = reconstructColumnLines(bodyItems);
    console.log(`===== p${p} =====`);
    for (const l of band) {
      const bk = matchBookFromHeader(l.text);
      console.log(`  [band y=${Math.round(l.y)} h=${l.maxH.toFixed(1)}] ${bk ? '<<' + bk + '>> ' : ''}"${l.text}"`);
    }
    for (const l of body) {
      const bk = matchBookFromHeader(l.text);
      const items = bodyItems.filter(
        (i) => Math.abs(i.transform[5] - l.y) <= 2.3
      );
      const xs = items.map((i) => i.transform[4]);
      const x0 = xs.length ? Math.min(...xs) : -1;
      const x1 = xs.length ? Math.max(...xs) : -1;
      const col = x1 < 155 ? 'E' : x0 >= 155 ? 'D' : 'FULL';
      console.log(
        `  [corp y=${Math.round(l.y)} h=${l.maxH.toFixed(1)} x=${Math.round(x0)}-${Math.round(x1)} ${col}] ${bk ? '<<' + bk + '>> ' : ''}"${l.text.slice(0, 90)}"`
      );
    }
  }
}

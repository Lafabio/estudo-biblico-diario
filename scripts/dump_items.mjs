// Itens brutos do PDF numa faixa de y: node scripts/dump_items.mjs 1679 300 345
import fs from 'node:fs';
import path from 'node:path';

const PDF_PATH = path.join(process.cwd(), 'biblia', 'nwt_T.pdf');
const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
const data = new Uint8Array(fs.readFileSync(PDF_PATH));
const pdf = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;

const [pageArg, y0Arg, y1Arg] = process.argv.slice(2);
const p = Number(pageArg);
const y0 = Number(y0Arg);
const y1 = Number(y1Arg);
const page = await pdf.getPage(p);
const tc = await page.getTextContent();
for (const it of tc.items) {
  const [a, b, c, d, e, f] = it.transform;
  const h = Math.abs(d) || Math.abs(it.height);
  if (f >= y0 && f <= y1) {
    console.log(
      `y=${f.toFixed(1)} x=${e.toFixed(1)} w=${it.width.toFixed(1)} h=${h.toFixed(1)} str=${JSON.stringify(it.str)}`
    );
  }
}

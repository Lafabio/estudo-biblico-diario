// Testa reconstructColumnLines com itens sintéticos + linha real de p1470.
import fs from 'node:fs';
import path from 'node:path';
import { reconstructColumnLines } from '../lib/pdfBibleParser.js';

const sinteticos = [
  { str: 'N', width: 5.2, height: 7, transform: [7, 0, 0, 7, 55.3, 353.9] },
  { str: 'o', width: 4.2, height: 7, transform: [7, 0, 0, 7, 60.3, 353.9] },
  { str: ' ', width: 0.2, height: 7, transform: [7, 0, 0, 7, 64.6, 353.9] },
  { str: 'pr', width: 7.6, height: 7, transform: [7, 0, 0, 7, 66.2, 353.9] },
  { str: 'ı', width: 2, height: 7, transform: [7, 0, 0, 7, 84.3, 353.9] },
  { str: 'pio', width: 10.7, height: 7, transform: [7, 0, 0, 7, 86.5, 353.9] },
];
console.log('sintético:', JSON.stringify(reconstructColumnLines(sinteticos)[0]?.text));

const PDF_PATH = path.join(process.cwd(), 'biblia', 'nwt_T.pdf');
const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
const data = new Uint8Array(fs.readFileSync(PDF_PATH));
const pdf = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;
const page = await pdf.getPage(1470);
const tc = await page.getTextContent();
const linha = tc.items.find((i) => i.str === 'pr' && Math.abs(i.transform[5] - 353.9) < 1);
console.log('item pr:', JSON.stringify({ str: linha?.str, h: linha?.height, w: linha?.width }));
const espaco = tc.items.find(
  (i) => i.str === ' ' && Math.abs(i.transform[5] - 353.9) < 1 && Math.abs(i.transform[4] - 64.6) < 1
);
console.log('item espaço:', JSON.stringify(espaco && { str: espaco.str, h: espaco.height, w: espaco.width }));
const lines = reconstructColumnLines(
  tc.items.filter((i) => i.transform[5] > 353 && i.transform[5] < 355.5)
);
for (const l of lines) console.log(`linha y=${l.y}: ${JSON.stringify(l.text.slice(0, 60))}`);

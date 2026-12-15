// Reconstrói a linha y=353.9 de p1470 com TODOS os itens (como o parser real)
// e verifica se os espaços explícitos entram na montagem.
import fs from 'node:fs';
import path from 'node:path';
import { reconstructColumnLines } from '../lib/pdfBibleParser.js';

const PDF_PATH = path.join(process.cwd(), 'biblia', 'nwt_T.pdf');
const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
const data = new Uint8Array(fs.readFileSync(PDF_PATH));
const pdf = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;
const page = await pdf.getPage(1470);
const tc = await page.getTextContent();

// Filtro exatamente como o clean do parser (altura da matriz)
const clean = tc.items
  .filter((i) => i.str && (Math.abs(i.transform[3]) || i.height) > 6.1)
  .map((i) => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: Math.abs(i.transform[3]) || i.height }));
const espacosLinha = clean.filter((i) => i.s === ' ' && Math.abs(i.y - 353.9) < 1);
console.log('itens espaço na linha 353.9 (clean):', espacosLinha.length);

const lines = reconstructColumnLines(tc.items);
const linha = lines.find((l) => Math.abs(l.y - 353.9) < 1);
console.log('linha y=353.9:', JSON.stringify(linha?.text.slice(0, 70)));
console.log('tem espaço?', linha?.text.includes(' '));

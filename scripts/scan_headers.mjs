// Scan 2: reconstrói cabeçalhos com junção por gap (igual ao parser) e
// encontra páginas dos livros ausentes + páginas "Conteúdo" + início de Gênesis.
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

const norm = (s) => s.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z0-9 ]+/g, '').replace(/\s+/g, ' ').trim();

const firstPageOf = new Map();
const tocPages = [];
for (let p = 1; p <= pdf.numPages; p++) {
  const page = await pdf.getPage(p);
  const tc = await page.getTextContent();
  const headerItems = tc.items.filter((i) => i.transform[5] >= 445);
  const header = joinItems(headerItems);
  const n = norm(header);
  if (/CONTEUDO/.test(n)) tocPages.push(p);
  for (const key of ['OBADIAS', 'FILEMON', '3 JOAO', 'GENESIS', 'JONAS', 'DEUTERONOMIO', 'ESTER', '2 CORINTIOS', '2 TESSALONICENSES']) {
    if (n.startsWith(key) && !firstPageOf.has(key)) firstPageOf.set(key, { page: p, header });
  }
  if (p % 300 === 0) console.error('...p', p);
}

console.log('primeira pagina por livro:');
for (const [k, v] of firstPageOf) console.log(` ${k}: p${v.page} header="${v.header}"`);
console.log('\npaginas Conteúdo (total', tocPages.length, '):', tocPages.slice(0, 40).join(', '));

// Scan 3: encontra páginas dos livros ausentes/problemas usando match por
// substring sem espaços (cabeçalhos vêm com letras espaçadas) + verifica
// se o PDF tem marcas de estrutura (outlines/bookmarks).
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
    .map((i) => ({ s: i.str.replace(/[\x00-\x1f]/g, ''), x: i.transform[4], w: i.width }))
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
const nospace = (s) => s.replace(/ /g, '');

// Marcas de livro: procuramos em qualquer posição, sem espaços
const alvos = {
  GENESIS: [], OBADIAS: [], FILEMON: [], '3JOAO': [], JONAS: [],
  DEUTERONOMIO: [], ESTER: [], '2CORINTIOS': [], '2TESSALONICENSES': [],
  CONTEUDO: [],
};

for (let p = 1; p <= pdf.numPages; p++) {
  const page = await pdf.getPage(p);
  const tc = await page.getTextContent();
  const header = joinItems(tc.items.filter((i) => i.transform[5] >= 445));
  const n = nospace(norm(header));
  for (const k of Object.keys(alvos)) {
    if (alvos[k].length < 6 && n.includes(k)) alvos[k].push(p);
  }
  if (p % 400 === 0) console.error('...p', p);
}

for (const [k, pages] of Object.entries(alvos)) console.log(`${k}: ${pages.join(', ')}`);

// Estrutura de marcas do PDF
const outline = await pdf.getOutline();
console.log('\noutline do PDF:', outline ? `${outline.length} itens de topo` : 'nenhum');
if (outline) {
  const walk = (items, d) => {
    for (const it of items.slice(0, 5)) {
      console.log('  '.repeat(d) + '- ' + String(it.title).slice(0, 70));
      if (it.items && d < 1) walk(it.items, d + 1);
    }
  };
  walk(outline, 0);
}

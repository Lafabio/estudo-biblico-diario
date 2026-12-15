// Procura linhas "CONTEUDO DO LIVRO" e classifica o corpo: node scripts/find_toc_title.mjs <pag...>
import fs from 'node:fs';
import path from 'node:path';

const PDF_PATH = path.join(process.cwd(), 'biblia', 'nwt_T.pdf');
const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
const data = new Uint8Array(fs.readFileSync(PDF_PATH));
const pdf = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;

const DIACRITICS = { '´': '\u0301', 'ˆ': '\u0302', '˜': '\u0303', '`': '\u0300', '¸': '\u0327', '¨': '\u0308' };
function linesOf(items) {
  const clean = items
    .filter((i) => i.str && i.height > 6.1)
    .map((i) => ({ s: i.str.replace(/[\x00-\x1f]/g, ''), x: i.transform[4], y: i.transform[5], w: i.width, h: i.height }))
    .filter((i) => i.s.trim().length > 0 || DIACRITICS[i.s.trim()]);
  const diac = clean.filter((c) => DIACRITICS[c.s.trim()] && c.s.trim().length === 1);
  const chars = clean.filter((c) => !(DIACRITICS[c.s.trim()] && c.s.trim().length === 1));
  for (const d of diac) {
    const isCed = d.s.trim() === '¸';
    let best = null, bestScore = 999;
    for (const c of chars) {
      const dy = d.y - c.y;
      if (isCed ? (dy > 2 || dy < -6) : (dy < -1 || dy > 10)) continue;
      const dx = Math.abs(c.x + c.w / 2 - d.x);
      if (dx < 5 && dx + Math.abs(dy) * 0.5 < bestScore) { best = c; bestScore = dx + Math.abs(dy) * 0.5; }
    }
    if (best) { const base = best.s[0] === 'ı' ? 'i' : best.s[0]; best.s = (base + DIACRITICS[d.s.trim()]).normalize('NFC') + best.s.slice(1); }
  }
  chars.sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = [];
  for (const c of chars) {
    let line = lines.find((l) => Math.abs(l.y - c.y) <= 2.3);
    if (!line) { line = { y: c.y, maxH: c.h, items: [] }; lines.push(line); }
    line.maxH = Math.max(line.maxH, c.h);
    line.items.push(c);
  }
  return lines.map((line) => {
    line.items.sort((a, b) => a.x - b.x);
    let text = '', prevEnd = null;
    for (const it of line.items) {
      if (prevEnd !== null && it.x - prevEnd > 1.8) text += ' ';
      text += it.s;
      prevEnd = it.x + it.w;
    }
    return { y: line.y, maxH: line.maxH, text: text.replace(/\s+/g, ' ').trim() };
  });
}

for (const arg of process.argv.slice(2)) {
  const [a, b] = arg.split('-').map(Number);
  for (let p = a; p <= (b || a); p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    const head = linesOf(tc.items.filter((i) => i.transform[5] >= 445));
    const body = linesOf(tc.items.filter((i) => i.transform[5] < 445 && i.transform[5] > 28));
    const toc = body.filter((l) => /CONTE[ÚU]DO/i.test(l.text));
    const big = body.filter((l) => l.maxH >= 14);
    console.log(`p${p} | head: ${head.map((l) => `"${l.text}"`).join(' ') || '(vazio)'}`);
    console.log(`   CONTEUDO-lines: ${toc.map((l) => `y=${Math.round(l.y)} h=${l.maxH} "${l.text.slice(0, 60)}"`).join(' | ') || 'nenhuma'}`);
    console.log(`   big-lines(h>=14): ${big.map((l) => `y=${Math.round(l.y)} h=${l.maxH} "${l.text.slice(0, 40)}"`).join(' | ') || 'nenhuma'}`);
  }
}

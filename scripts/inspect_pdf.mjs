// Diagnóstico do PDF da Bíblia: cabeçalhos por página e estrutura de fontes/geometria.
// Uso: node scripts/inspect_pdf.mjs [pagina...]
import fs from 'node:fs';
import path from 'node:path';

const PDF_PATH = path.join(process.cwd(), 'biblia', 'nwt_T.pdf');
const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
const data = new Uint8Array(fs.readFileSync(PDF_PATH));
const pdf = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;

console.log('total de paginas:', pdf.numPages);

const paginas = process.argv.slice(2).map(Number);

// 1) Varre todos os cabecalhos procurando os livros ausentes (so sem args)
const alvos = ['OBADI', 'FILÉM', 'FILEM', '3 JO', 'DEUTERON', 'ESTER', 'JONAS', 'CORÍNTIOS', 'TESSALON'];
if (paginas.length === 0) {
for (let p = 1; p <= pdf.numPages; p++) {
  const page = await pdf.getPage(p);
  const tc = await page.getTextContent();
  const headerItems = tc.items.filter((i) => i.transform[5] >= 445);
  const headerStr = headerItems.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim();
  if (alvos.some((a) => headerStr.toUpperCase().includes(a))) {
    console.log(`p${p}: "${headerStr}"`);
  }
}
} // endif scan

// 2) Dump detalhado de páginas específicas (linhas, y, x, altura, fonte)
for (const p of paginas) {
  if (!p || p < 1 || p > pdf.numPages) continue;
  const page = await pdf.getPage(p);
  const tc = await page.getTextContent();
  console.log(`\n===== PAGINA ${p} =====`);
  const byFont = new Map();
  for (const it of tc.items) {
    if (!it.str?.trim()) continue;
    const h = Math.abs(it.transform[3]) || it.height || 0;
    const key = `${it.fontName} h=${h.toFixed(1)}`;
    byFont.set(key, (byFont.get(key) || 0) + 1);
  }
  console.log('fontes/alturas:', [...byFont.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} x${v}`).join(' | '));
  const items = tc.items
    .filter((i) => i.str?.trim())
    .map((i) => ({
      x: Math.round(i.transform[4]),
      y: Math.round(i.transform[5]),
      h: Math.round((Math.abs(i.transform[3]) || 0) * 10) / 10,
      f: i.fontName,
      s: i.str.slice(0, 60),
    }));
  // agrupa por linha (y) para leitura
  const lines = new Map();
  for (const it of items) {
    const k = `${it.y}`;
    if (!lines.has(k)) lines.set(k, []);
    lines.get(k).push(it);
  }
  for (const [y, arr] of [...lines.entries()].sort((a, b) => Number(b[0]) - Number(a[0]))) {
    arr.sort((a, b) => a.x - b.x);
    const fonts = [...new Set(arr.map((i) => `${i.f}/${i.h}`))].join(',');
    const xs = arr.map((i) => i.x);
    console.log(`y=${y} x=${Math.min(...xs)}-${Math.max(...xs)} [${fonts}] ${arr.map((i) => i.s).join(' | ')}`);
  }
}

// Para cada número-alvo em p479, mostra fonte do número e do item anterior.
import fs from 'node:fs';
import path from 'node:path';

const PDF_PATH = path.join(process.cwd(), 'biblia', 'nwt_T.pdf');
const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
const data = new Uint8Array(fs.readFileSync(PDF_PATH));
const pdf = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;
const page = await pdf.getPage(479);
await page.getOperatorList();
const tc = await page.getTextContent();

const alvos = new Set(['15', '17', '18', '19', '20', '21', '24', '80']);
const items = tc.items.filter((i) => i.str && i.str.trim());
for (let i = 0; i < items.length; i++) {
  const it = items[i];
  if (!alvos.has(it.str.trim())) continue;
  // item anterior não-vazio mais próximo
  let prev = null;
  for (let j = i - 1; j >= 0 && i - j < 6; j--) {
    if (items[j].str.trim()) { prev = items[j]; break; }
  }
  console.log(
    `str=${JSON.stringify(it.str)} x=${it.transform[4].toFixed(1)} y=${it.transform[5].toFixed(1)} font=${it.fontName}` +
      ` | prev=${JSON.stringify(prev?.str?.slice(-12))} prevFont=${prev?.fontName}` +
      ` | ${it.fontName === prev?.fontName ? 'MESMA' : 'DIFERENTE'}`
  );
}

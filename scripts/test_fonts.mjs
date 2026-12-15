// Compara fonte dos números: versículo (ex.: "18 Ele") vs cardinal ("20 servos").
import fs from 'node:fs';
import path from 'node:path';

const PDF_PATH = path.join(process.cwd(), 'biblia', 'nwt_T.pdf');
const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
const data = new Uint8Array(fs.readFileSync(PDF_PATH));
const pdf = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;

const alvos = [
  { pag: 479, y: 275.6, x: 42.4, desc: 'cardinal 20 (e 20 servos)' },
  { pag: 479, y: 269, desc: 'versículo 18 (linha "18 Ele")' },
  { pag: 479, y: 383.9, x: 195.6, desc: 'versículo 24 (início coluna)' },
  { pag: 479, y: 275.6, x: 36.8, desc: 'letra normal (e)' },
];

for (const a of alvos) {
  const page = await pdf.getPage(a.pag);
  await page.getOperatorList(); // força resolução das fontes em commonObjs
  const tc = await page.getTextContent();
  const cand = tc.items.filter(
    (i) => Math.abs(i.transform[5] - a.y) < 1.5 && (!a.x || Math.abs(i.transform[4] - a.x) < 3)
  );
  for (const i of cand.slice(0, 4)) {
    let nome = '?';
    try {
      const f = page.commonObjs.get(i.fontName);
      nome = f?.name || f?.loadedName || JSON.stringify(Object.keys(f || {}));
    } catch (e) {
      nome = 'ERR ' + e.message;
    }
    console.log(
      `${a.desc} | str=${JSON.stringify(i.str)} x=${i.transform[4].toFixed(1)} font=${i.fontName} -> ${nome}`
    );
  }
  console.log('---');
}

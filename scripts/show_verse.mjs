// Mostra versículos específicos: node scripts/show_verse.mjs "Livro" cap versos...
import fs from 'node:fs';
const [name, chStr, ...vStrs] = process.argv.slice(2);
const b = JSON.parse(fs.readFileSync('data/bible.json', 'utf8'));
const bk = b.books.find((x) => x.name === name);
if (!bk) { console.log('livro não encontrado'); process.exit(1); }
const ch = bk.chapters.find((x) => x.chapter === Number(chStr));
if (!ch) { console.log('capítulo não encontrado'); process.exit(1); }
console.log(`${name} ${ch} | versos: ${ch.verses.map((v) => v.verse).join(',')}`);
const wanted = vStrs.length ? vStrs.map(Number) : ch.verses.map((v) => v.verse);
for (const v of ch.verses) {
  if (!wanted.includes(v.verse)) continue;
  console.log(`--- v${v.verse} (len ${v.text.length}) ---`);
  console.log(v.text.slice(0, 600));
}

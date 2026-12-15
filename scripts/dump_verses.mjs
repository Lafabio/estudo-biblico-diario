// Dumpa chaves (livro|cap|vers|len|ini) de todos os versículos p/ diff.
import fs from 'node:fs';

const out = process.argv[2] || 'data/keys.txt';
const b = JSON.parse(fs.readFileSync('data/bible.json', 'utf8'));
const lines = [];
for (const bk of b.books) {
  for (const ch of bk.chapters) {
    for (const v of ch.verses) {
      lines.push(`${bk.name}|${ch.chapter}|${v.verse}|${v.text.length}|${v.text.slice(0, 30)}`);
    }
  }
}
lines.sort();
fs.writeFileSync(out, lines.join('\n'));
console.log(`${lines.length} versículos -> ${out}`);

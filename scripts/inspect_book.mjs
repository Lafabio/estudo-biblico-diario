// Inspeciona livros específicos no bible.json: node scripts/inspect_book.mjs "Gálatas" "Efésios"
import fs from 'node:fs';

const b = JSON.parse(fs.readFileSync('data/bible.json', 'utf8'));
for (const name of process.argv.slice(2)) {
  const bk = b.books.find((x) => x.name === name);
  if (!bk) { console.log(name, '=> NÃO EXISTE'); continue; }
  console.log(`=== ${bk.name} | ${bk.chapters.length} cap | outline ${bk.outline?.length ?? 0} ===`);
  for (const ch of bk.chapters) {
    const first = ch.verses[0];
    console.log(
      `  cap ${ch.chapter}: ${ch.verses.length} vers | v1=${first ? first.verse : 'AUSENTE'} | ${JSON.stringify((first ? first.text : '').slice(0, 70))}`
    );
  }
}

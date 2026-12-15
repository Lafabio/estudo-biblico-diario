// Inspeciona versículos específicos: node scripts/show_text.mjs "João" 1 1
import fs from 'node:fs';

const b = JSON.parse(fs.readFileSync('data/bible.json', 'utf8'));
const [name, ch, vs] = process.argv.slice(2);
const bk = b.books.find((x) => x.name === name);
const chapter = bk?.chapters.find((c) => c.chapter === Number(ch));
const verse = chapter?.verses.find((v) => v.verse === Number(vs));
if (!verse) { console.log('não encontrado'); process.exit(0); }
console.log(`${name} ${ch}:${vs} | len ${verse.text.length}`);
console.log('INÍCIO:', JSON.stringify(verse.text.slice(0, 120)));
console.log('FIM:', JSON.stringify(verse.text.slice(-160)));

// Verificação canônica: livros ausentes, contagem de capítulos e versículo 1 sujo.
import fs from 'node:fs';

const b = JSON.parse(fs.readFileSync('data/bible.json', 'utf8'));
const canon = {
  'Gênesis': 50, 'Êxodo': 40, 'Levítico': 27, 'Números': 36, 'Deuteronômio': 34,
  'Josué': 24, 'Juízes': 21, 'Rute': 4, '1 Samuel': 31, '2 Samuel': 24,
  '1 Reis': 22, '2 Reis': 25, '1 Crônicas': 29, '2 Crônicas': 36, 'Esdras': 10,
  'Neemias': 13, 'Ester': 10, 'Jó': 42, 'Salmos': 150, 'Provérbios': 31,
  'Eclesiastes': 12, 'Cântico de Salomão': 8, 'Isaías': 66, 'Jeremias': 52,
  'Lamentações': 5, 'Ezequiel': 48, 'Daniel': 12, 'Oseias': 14, 'Joel': 3,
  'Amós': 9, 'Obadias': 1, 'Jonas': 4, 'Miqueias': 7, 'Naum': 3,
  'Habacuque': 3, 'Sofonias': 3, 'Ageu': 2, 'Zacarias': 14, 'Malaquias': 4,
  'Mateus': 28, 'Marcos': 16, 'Lucas': 24, 'João': 21, 'Atos': 28,
  'Romanos': 16, '1 Coríntios': 16, '2 Coríntios': 13, 'Gálatas': 6,
  'Efésios': 6, 'Filipenses': 4, 'Colossenses': 4, '1 Tessalonicenses': 5,
  '2 Tessalonicenses': 3, '1 Timóteo': 6, '2 Timóteo': 4, 'Tito': 3,
  'Filêmon': 1, 'Hebreus': 13, 'Tiago': 5, '1 Pedro': 5, '2 Pedro': 3,
  '1 João': 5, '2 João': 1, '3 João': 1, 'Judas': 1, 'Apocalipse': 22,
};

console.log('total:', b.totalBooks, 'livros /', b.totalChapters, 'cap /', b.totalVerses, 'vers');
console.log('=== AUSENTES ===');
const have = new Set(b.books.map((x) => x.name));
for (const k of Object.keys(canon)) if (!have.has(k)) console.log(' FALTA:', k);

console.log('=== CAPITULOS DIFERENTES ===');
for (const bk of b.books) {
  const c = canon[bk.name];
  if (c === undefined) { console.log(' EXTRA:', bk.name, bk.chapters.length); continue; }
  if (bk.chapters.length !== c) console.log(' ', bk.name, 'tem', bk.chapters.length, 'esperado', c);
}

console.log('=== VERSE 1 SUSPEITO ===');
// Exceções conhecidas (verificadas manualmente):
//  - João 8: o NWT omite 8:1–11, então o capítulo começa no v. 12.
//  - 2 Crônicas 4:1: cardinais legítimos ("20 côvados", "10 côvados")
//    disparam o limiar de runs>=3, mas o texto está íntegro.
const excecoes = new Set(['João|8', '2 Crônicas|4']);
let susp = 0;
let missingV1 = 0;
let excecoesV1 = 0;
for (const bk of b.books) {
  for (const ch of bk.chapters) {
    const v1 = ch.verses.find((v) => v.verse === 1);
    if (!v1) {
      if (excecoes.has(`${bk.name}|${ch.chapter}`)) { excecoesV1++; continue; }
      missingV1++;
      console.log(' SEM V1:', bk.name, ch.chapter);
      continue;
    }
    const t = v1.text;
    const runs = (t.match(/\s\d{1,3}\s/g) || []).length;
    if (t.length > 400 || runs >= 3) {
      if (excecoes.has(`${bk.name}|${ch.chapter}`)) { excecoesV1++; continue; }
      susp++;
      console.log(' ', bk.name, ch.chapter, '| len', t.length, '| runs', runs, '|', JSON.stringify(t.slice(0, 80)));
    }
  }
}
console.log('total suspeitos:', susp, '| capítulos sem v1:', missingV1, '| exceções confirmadas:', excecoesV1);

console.log('=== OUTLINE (por livro, amostra) ===');
for (const bk of b.books.slice(0, 6)) console.log(' ', bk.name, (bk.outline || []).length);
console.log(' outline total:', b.books.reduce((s, x) => s + (x.outline?.length || 0), 0));

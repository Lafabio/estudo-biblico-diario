// Testa matchBookFromHeader nos títulos SEM o dígito (dois no prefixo).
import { matchBookFromHeader } from '../lib/pdfBibleParser.js';

for (const s of ['P E D R O', 'T I M O T E O', 'J O A O', '2 T I M O T E O', '2 J O A O', '1 P E D R O']) {
  console.log(JSON.stringify(s), '=>', matchBookFromHeader(s));
}

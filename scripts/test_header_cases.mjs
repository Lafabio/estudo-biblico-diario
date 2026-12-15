// Testa matchBookFromHeader com strings críticas (sem PDF).
import { matchBookFromHeader } from '../lib/pdfBibleParser.js';

const casos = [
  ['1471 JOÃO 1:23–4:48', 'João'],
  ['1469 JOÃO Conteúdo', 'João'],
  ['1483 JOÃO 1:1–1:15', 'João'],
  ['1 JOÃO 1:1–2:12', '1 João'],
  ['3 JOÃO 1:1–1:15', '3 João'],
  ['1617 GÁLATAS 6:14–EFÉSIOS 1:3', 'Gálatas'],
  ['DEUTERONÔMIO 33:29–JOSUÉ Conteúdo 332', 'Deuteronômio'],
  ['J O S U E', 'Josué'],
  ['E F E S I O S', 'Efésios'],
  ['J U D A S', 'Judas'],
  ['J O N A S', 'Jonas'],
  ['A CARTA AOS', null],
  ['1595 1 CORÍNTIOS 16:1–2 CORÍNTIOS Conteúdo', '1 Coríntios'],
  ['2 REIS 25:1–26 CRÔNICAS Conteúdo', '2 Reis'],
  ['1470 JOÃO Conteúdo', 'João'],
];

let erros = 0;
for (const [entrada, esperado] of casos) {
  const obtido = matchBookFromHeader(entrada);
  const ok = obtido === esperado;
  if (!ok) erros++;
  console.log(`${ok ? 'OK ' : 'ERRO'} | "${entrada}" => ${obtido} (esperado ${esperado})`);
}
console.log(erros === 0 ? '\nTODOS OK' : `\n${erros} ERRO(S)`);
process.exit(erros ? 1 : 0);

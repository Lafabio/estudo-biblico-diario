// Testa o padrão do cabeçalho "1 JOÃO" contra as formas encontradas no PDF.
function build(upperKey) {
  let body = '';
  for (const ch of upperKey) body += ch === ' ' ? '\\s+' : `${ch}\\s*`;
  return new RegExp(`(?<![A-Z])${body}(?![A-Z])`);
}
const strip = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const re = build('1 JOAO');
const tests = [
  '1 JOA˜ O Conteu´ do–2:7 1690',
  '1 JO ˜ A O 1:1–2:7 1691',
  '1 JOÃO 2:8–29 1691',
  '1 JOAO 3:1–22',
  '3 JOA˜ O 1–15 1712',
  '1 JO Ã O 1:1–1:10',
];
for (const t of tests) console.log(re.test(strip(t)) ? 'MATCH' : 'fail ', '|', JSON.stringify(strip(t)));

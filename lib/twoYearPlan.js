/**
 * Gera um Programa Suave de Leitura da Bíblia em 2 Anos (~730 dias),
 * organizado nas 10 categorias temáticas do programa sbr-T,
 * com 1 a 2 capítulos por dia (em vez de 3-4) para permitir meditação profunda.
 */

const SECTIONS = [
  {
    id: 'moises',
    title: 'Os Escritos de Moisés',
    color: '#e8efd9',
    marker: null,
    books: [
      { name: 'Gênesis', chapters: 50, perDay: 2, historicalFrom: 12 },
      { name: 'Êxodo', chapters: 40, perDay: 2, historicalAll: true },
      { name: 'Levítico', chapters: 27, perDay: 2 },
      { name: 'Números', chapters: 36, perDay: 2, historicalRanges: [[10, 27], [31, 36]] },
      { name: 'Deuteronômio', chapters: 34, perDay: 2, historicalRanges: [[3, 4], [17, 19], [29, 34]] },
      { name: 'Jó', chapters: 42, perDay: 2 },
    ],
  },
  {
    id: 'terra-prometida',
    title: 'Israel Entra na Terra Prometida',
    color: '#dce8f5',
    marker: 'israel',
    books: [
      { name: 'Josué', chapters: 24, perDay: 2, historicalAll: true },
      { name: 'Juízes', chapters: 21, perDay: 1, historicalAll: true },
      { name: 'Rute', chapters: 4, perDay: 2, historicalAll: true },
    ],
  },
  {
    id: 'reis',
    title: 'Quando os Reis Governavam Israel',
    color: '#fcebd5',
    marker: 'israel',
    books: [
      { name: '1 Samuel', chapters: 31, perDay: 2, historicalAll: true },
      { name: '2 Samuel', chapters: 24, perDay: 1, historicalAll: true },
      { name: '1 Reis', chapters: 22, perDay: 1, historicalAll: true },
      { name: '2 Reis', chapters: 25, perDay: 1, historicalAll: true },
      { name: '1 Crônicas', chapters: 29, perDay: 2 },
      { name: '2 Crônicas', chapters: 36, perDay: 2 },
    ],
  },
  {
    id: 'exilio',
    title: 'Os Judeus Retornam do Exílio',
    color: '#e6e8ea',
    marker: 'israel',
    books: [
      { name: 'Esdras', chapters: 10, perDay: 1, historicalAll: true },
      { name: 'Neemias', chapters: 13, perDay: 1, historicalAll: true },
      { name: 'Ester', chapters: 10, perDay: 2, historicalAll: true },
    ],
  },
  {
    id: 'sabedoria',
    title: 'Livros de Cânticos e de Sabedoria Prática',
    color: '#d9ebf7',
    marker: null,
    books: [
      { name: 'Salmos', chapters: 150, perDay: 2 },
      { name: 'Provérbios', chapters: 31, perDay: 2 },
      { name: 'Eclesiastes', chapters: 12, perDay: 2 },
      { name: 'Cântico de Salomão', chapters: 8, perDay: 2 },
    ],
  },
  {
    id: 'profetas',
    title: 'Os Profetas',
    color: '#f9dcd0',
    marker: null,
    books: [
      { name: 'Isaías', chapters: 66, perDay: 2 },
      { name: 'Jeremias', chapters: 52, perDay: 2 },
      { name: 'Lamentações', chapters: 5, perDay: 2 },
      { name: 'Ezequiel', chapters: 48, perDay: 2 },
      { name: 'Daniel', chapters: 12, perDay: 1 },
      { name: 'Oseias', chapters: 14, perDay: 2 },
      { name: 'Joel', chapters: 3, perDay: 3 },
      { name: 'Amós', chapters: 9, perDay: 2 },
      { name: 'Obadias', chapters: 1, perDay: 1 },
      { name: 'Jonas', chapters: 4, perDay: 2 },
      { name: 'Miqueias', chapters: 7, perDay: 2 },
      { name: 'Naum', chapters: 3, perDay: 3 },
      { name: 'Habacuque', chapters: 3, perDay: 3 },
      { name: 'Sofonias', chapters: 3, perDay: 3 },
      { name: 'Ageu', chapters: 2, perDay: 2 },
      { name: 'Zacarias', chapters: 14, perDay: 2 },
      { name: 'Malaquias', chapters: 4, perDay: 2 },
    ],
  },
  {
    id: 'jesus',
    title: 'Relatos da Vida e do Ministério de Jesus',
    color: '#fdf0b8',
    marker: null,
    books: [
      { name: 'Mateus', chapters: 28, perDay: 1 },
      { name: 'Marcos', chapters: 16, perDay: 1, christianAll: true },
      { name: 'Lucas', chapters: 24, perDay: 1 },
      { name: 'João', chapters: 21, perDay: 1 },
    ],
  },
  {
    id: 'congregacao',
    title: 'Crescimento da Congregação Cristã',
    color: '#dff1fb',
    marker: 'christian',
    books: [{ name: 'Atos', chapters: 28, perDay: 1, christianAll: true }],
  },
  {
    id: 'paulo',
    title: 'As Cartas de Paulo',
    color: '#fbe3df',
    marker: null,
    books: [
      { name: 'Romanos', chapters: 16, perDay: 2 },
      { name: '1 Coríntios', chapters: 16, perDay: 2 },
      { name: '2 Coríntios', chapters: 13, perDay: 2 },
      { name: 'Gálatas', chapters: 6, perDay: 2 },
      { name: 'Efésios', chapters: 6, perDay: 2 },
      { name: 'Filipenses', chapters: 4, perDay: 2 },
      { name: 'Colossenses', chapters: 4, perDay: 2 },
      { name: '1 Tessalonicenses', chapters: 5, perDay: 2 },
      { name: '2 Tessalonicenses', chapters: 3, perDay: 3 },
      { name: '1 Timóteo', chapters: 6, perDay: 2 },
      { name: '2 Timóteo', chapters: 4, perDay: 2 },
      { name: 'Tito', chapters: 3, perDay: 3 },
      { name: 'Filêmon', chapters: 1, perDay: 1 },
      { name: 'Hebreus', chapters: 13, perDay: 2 },
    ],
  },
  {
    id: 'outros-apostolos',
    title: 'Escritos de Outros Apóstolos e Discípulos',
    color: '#ebe4df',
    marker: null,
    books: [
      { name: 'Tiago', chapters: 5, perDay: 2 },
      { name: '1 Pedro', chapters: 5, perDay: 2 },
      { name: '2 Pedro', chapters: 3, perDay: 3 },
      { name: '1 João', chapters: 5, perDay: 2 },
      { name: '2 João', chapters: 1, perDay: 1 },
      { name: '3 João', chapters: 1, perDay: 1 },
      { name: 'Judas', chapters: 1, perDay: 1 },
      { name: 'Apocalipse', chapters: 22, perDay: 2 },
    ],
  },
];

function isHistorical(book, ch) {
  if (book.historicalAll) return 'israel';
  if (book.christianAll) return 'christian';
  if (book.historicalFrom && ch >= book.historicalFrom) return 'israel';
  if (book.historicalRanges) {
    for (const [s, e] of book.historicalRanges) {
      if (ch >= s && ch <= e) return 'israel';
    }
  }
  return null;
}

export function generateTwoYearSchedule() {
  const days = [];
  let dayNumber = 1;

  for (const sec of SECTIONS) {
    for (const book of sec.books) {
      let ch = 1;
      while (ch <= book.chapters) {
        const end = Math.min(book.chapters, ch + book.perDay - 1);
        const label = ch === end ? `${book.name} ${ch}` : `${book.name} ${ch}-${end}`;
        days.push({
          day: dayNumber++,
          sectionId: sec.id,
          sectionTitle: sec.title,
          sectionColor: sec.color,
          bookName: book.name,
          startChapter: ch,
          endChapter: end,
          label,
          marker: isHistorical(book, ch),
        });
        ch = end + 1;
      }
    }
  }

  return {
    totalDays: days.length,
    sections: SECTIONS.map((s) => ({ id: s.id, title: s.title, color: s.color })),
    days,
  };
}

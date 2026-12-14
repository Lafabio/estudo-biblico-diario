import fs from 'node:fs';
import path from 'node:path';

const DIACRITICS = {
  '´': '\u0301',
  'ˆ': '\u0302',
  '˜': '\u0303',
  '`': '\u0300',
  '¸': '\u0327',
  '¨': '\u0308',
};

const CANONICAL_BOOKS = [
  'Gênesis', 'Êxodo', 'Levítico', 'Números', 'Deuteronômio', 'Josué', 'Juízes', 'Rute',
  '1 Samuel', '2 Samuel', '1 Reis', '2 Reis', '1 Crônicas', '2 Crônicas', 'Esdras',
  'Neemias', 'Ester', 'Jó', 'Salmos', 'Provérbios', 'Eclesiastes', 'Cântico de Salomão',
  'Isaías', 'Jeremias', 'Lamentações', 'Ezequiel', 'Daniel', 'Oseias', 'Joel', 'Amós',
  'Obadias', 'Jonas', 'Miqueias', 'Naum', 'Habacuque', 'Sofonias', 'Ageu', 'Zacarias',
  'Malaquias', 'Mateus', 'Marcos', 'Lucas', 'João', 'Atos', 'Romanos', '1 Coríntios',
  '2 Coríntios', 'Gálatas', 'Efésios', 'Filipenses', 'Colossenses', '1 Tessalonicenses',
  '2 Tessalonicenses', '1 Timóteo', '2 Timóteo', 'Tito', 'Filêmon', 'Hebreus', 'Tiago',
  '1 Pedro', '2 Pedro', '1 João', '2 João', '3 João', 'Judas', 'Apocalipse',
];

function normalizeKey(str) {
  return String(str || '')
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9 ]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const BOOK_LOOKUP = new Map(
  CANONICAL_BOOKS.map((b) => [normalizeKey(b), b])
);
BOOK_LOOKUP.set('SALMO', 'Salmos');
BOOK_LOOKUP.set('ATOS DOS APOSTOLOS', 'Atos');
BOOK_LOOKUP.set('APOCALIPSE REVELACAO', 'Apocalipse');
BOOK_LOOKUP.set('REVELACAO', 'Apocalipse');

function matchBookFromHeader(headerText) {
  const norm = normalizeKey(headerText);
  // Header looks like "GENESIS Conteudo 116" or "1 SAMUEL 11 12" or "CANTICO DE SALOMAO 11 24"
  for (const [key, canonical] of BOOK_LOOKUP.entries()) {
    if (norm.startsWith(key + ' ') || norm === key) {
      return canonical;
    }
  }
  return null;
}

function reconstructColumnLines(items) {
  const clean = items
    .filter((i) => i.str && i.height > 6.1)
    .map((i) => ({
      s: i.str.replace(/[\x00-\x1f]/g, ''),
      x: i.transform[4],
      y: i.transform[5],
      w: i.width,
      h: i.height,
    }))
    .filter((i) => i.s.trim().length > 0 || DIACRITICS[i.s]);

  const diacritics = [];
  const chars = [];
  for (const it of clean) {
    const t = it.s.trim();
    if (DIACRITICS[t] && t.length === 1) {
      diacritics.push(it);
    } else {
      chars.push(it);
    }
  }

  for (const d of diacritics) {
    const isCedilla = d.s.trim() === '¸';
    let best = null;
    let bestScore = 999;
    for (const c of chars) {
      const dy = d.y - c.y;
      if (isCedilla ? (dy > 2 || dy < -6) : (dy < -1 || dy > 10)) continue;
      const center = c.x + c.w / 2;
      const dx = Math.abs(center - d.x);
      if (dx < 5 && dx + Math.abs(dy) * 0.5 < bestScore) {
        best = c;
        bestScore = dx + Math.abs(dy) * 0.5;
      }
    }
    if (best) {
      let base = best.s[0] === 'ı' ? 'i' : best.s[0];
      const combined = (base + DIACRITICS[d.s.trim()]).normalize('NFC');
      best.s = combined + best.s.slice(1);
    }
  }

  chars.sort((a, b) => b.y - a.y || a.x - b.x);

  const lines = [];
  for (const c of chars) {
    let line = lines.find((l) => Math.abs(l.y - c.y) <= 2.3);
    if (!line) {
      line = { y: c.y, maxH: c.h, items: [] };
      lines.push(line);
    }
    line.maxH = Math.max(line.maxH, c.h);
    line.items.push(c);
  }

  return lines.map((line) => {
    line.items.sort((a, b) => a.x - b.x);
    let text = '';
    let prevEnd = null;
    let firstItemH = line.items[0]?.h || 7;
    for (const it of line.items) {
      if (prevEnd !== null && it.x - prevEnd > 1.8) {
        text += ' ';
      }
      text += it.s;
      prevEnd = it.x + it.w;
    }
    return {
      y: line.y,
      maxH: line.maxH,
      firstH: firstItemH,
      text: text.replace(/\s+/g, ' ').trim(),
    };
  });
}

export async function parsePdfBible(filePath, customVersionName = '') {
  const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const data = new Uint8Array(fs.readFileSync(filePath));
  const pdf = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;
  const versionName = customVersionName || path.basename(filePath, path.extname(filePath));

  const booksMap = new Map();
  const outlinesMap = new Map();
  const footnotesMap = new Map();
  let currentBook = null;
  let currentChapter = 1;
  let currentVerse = 1;
  let inBibleText = false;
  let skippingToc = false;

  const addOutlineLine = (book, lineText) => {
    if (!book || !lineText) return;
    if (!outlinesMap.has(book)) outlinesMap.set(book, []);
    outlinesMap.get(book).push(lineText);
  };

  const addFootnoteLine = (book, ch, lineText) => {
    if (!book || !lineText) return;
    if (!footnotesMap.has(book)) footnotesMap.set(book, new Map());
    const chMap = footnotesMap.get(book);
    if (!chMap.has(ch)) chMap.set(ch, []);
    chMap.get(ch).push(lineText);
  };

  const addTextToVerse = (book, ch, vs, txt) => {
    if (!book || !txt) return;
    if (!booksMap.has(book)) booksMap.set(book, new Map());
    const chMap = booksMap.get(book);
    if (!chMap.has(ch)) chMap.set(ch, new Map());
    const vMap = chMap.get(ch);
    const prev = vMap.get(vs) || '';
    if (prev.endsWith('-')) {
      vMap.set(vs, prev.slice(0, -1) + txt);
    } else {
      vMap.set(vs, prev ? `${prev} ${txt}` : txt);
    }
  };

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();

    // Check top header (y >= 445)
    const headerItems = tc.items.filter((i) => i.transform[5] >= 445);
    const headerLines = reconstructColumnLines(headerItems);
    const headerStr = headerLines.map((l) => l.text).join(' ');
    const detectedBook = matchBookFromHeader(headerStr);

    if (detectedBook) {
      if (detectedBook !== currentBook) {
        currentBook = detectedBook;
        currentChapter = 1;
        currentVerse = 1;
        inBibleText = true;
      }
    }

    if (!inBibleText) continue;

    // Stop if we reach Appendix / Glossário after Apocalipse
    if (currentBook === 'Apocalipse' && /AP[ÊE]NDICE|GLOSS[ÁA]RIO|TABELA/i.test(headerStr)) {
      break;
    }

    const isTocPage = /Conte[úu]do/i.test(headerStr);
    const bodyItems = tc.items.filter((i) => i.transform[5] < 445 && i.transform[5] > 28);
    const leftLines = reconstructColumnLines(bodyItems.filter((i) => i.transform[4] < 155));
    const rightLines = reconstructColumnLines(bodyItems.filter((i) => i.transform[4] >= 155));

    const processColumn = (lines) => {
      for (const line of lines) {
        const t = line.text;
        if (!t) continue;

        if (/^CONTE[ÚU]DO DO LIVRO$/i.test(t)) {
          skippingToc = true;
          continue;
        }

        // On pages with "Conteúdo" in header, skip TOC block above y=325
        if (isTocPage && line.y >= 325) {
          addOutlineLine(currentBook, t);
          continue;
        }

        // Capture footnote lines
        if (/^\d+:\d+\s+(Ou|Lit\.|Isto é|Veja|Provavelmente|Heb\.|Gr\.)/i.test(t)) {
          addFootnoteLine(currentBook, currentChapter, t);
          continue;
        }

        // Large drop-cap chapter number (h >= 14) and not a TOC line
        const bigChMatch = line.maxH >= 14 && !/\(\d+/.test(t) ? t.match(/^(\d{1,3})\b(.*)$/) : null;
        if (bigChMatch) {
          skippingToc = false;
          currentChapter = Number(bigChMatch[1]);
          currentVerse = 1;
          const rest = bigChMatch[2].trim();
          if (rest) addTextToVerse(currentBook, currentChapter, currentVerse, rest);
          continue;
        }

        if (skippingToc) {
          addOutlineLine(currentBook, t);
          continue;
        }

        // Verse number at start of line: "2 A terra..."
        const vMatch = t.match(/^(\d{1,3})\s+(.+)$/);
        if (vMatch && Number(vMatch[1]) <= 176) {
          const num = Number(vMatch[1]);
          if (num >= currentVerse && num <= currentVerse + 3) {
            currentVerse = num;
            addTextToVerse(currentBook, currentChapter, currentVerse, vMatch[2]);
            continue;
          }
        }

        // Inline verse numbers inside a line (e.g. "...acabou. 3 E Deus disse...")
        const parts = t.split(/\s+(?=\d{1,3}\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ"“])/);
        if (parts.length > 1) {
          for (const part of parts) {
            const m2 = part.match(/^(\d{1,3})\s+(.+)$/);
            if (m2 && Number(m2[1]) >= currentVerse && Number(m2[1]) <= currentVerse + 3) {
              currentVerse = Number(m2[1]);
              addTextToVerse(currentBook, currentChapter, currentVerse, m2[2]);
            } else {
              addTextToVerse(currentBook, currentChapter, currentVerse, part);
            }
          }
          continue;
        }

        addTextToVerse(currentBook, currentChapter, currentVerse, t);
      }
    };

    processColumn(leftLines);
    processColumn(rightLines);
  }

  const books = [];
  let totalChapters = 0;
  let totalVerses = 0;
  let idx = 0;

  for (const [bookName, chMap] of booksMap.entries()) {
    const fnBookMap = footnotesMap.get(bookName) || new Map();
    const chapters = Array.from(chMap.keys())
      .sort((a, b) => a - b)
      .map((chNum) => {
        const vMap = chMap.get(chNum);
        const verses = Array.from(vMap.keys())
          .sort((a, b) => a - b)
          .map((vNum) => ({ verse: vNum, text: vMap.get(vNum).trim() }));
        totalVerses += verses.length;
        return {
          chapter: chNum,
          verses,
          footnotes: fnBookMap.get(chNum) || [],
        };
      });
    totalChapters += chapters.length;
    books.push({
      index: idx++,
      name: bookName,
      abbrev: bookName.slice(0, 3).toLowerCase(),
      outline: outlinesMap.get(bookName) || [],
      chapters,
    });
  }

  return {
    versionName,
    sourceFile: path.basename(filePath),
    importedAt: new Date().toISOString(),
    books,
    totalBooks: books.length,
    totalChapters,
    totalVerses,
  };
}

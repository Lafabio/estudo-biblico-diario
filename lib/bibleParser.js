import fs from 'node:fs';
import path from 'node:path';
import { parse as parseCsv } from 'csv-parse/sync';
import { parsePdfBible } from './pdfBibleParser.js';

/**
 * Normalizes a parsed Bible into:
 * {
 *   versionName: string,
 *   sourceFile: string,
 *   importedAt: string,
 *   books: [
 *     {
 *       index: number,
 *       name: string,
 *       abbrev: string,
 *       chapters: [
 *         {
 *           chapter: number,
 *           verses: [{ verse: number, text: string }]
 *         }
 *       ]
 *     }
 *   ],
 *   totalBooks: number,
 *   totalChapters: number,
 *   totalVerses: number
 * }
 */
function buildNormalizedBible(booksMap, versionName, sourceFile) {
  const books = [];
  let totalChapters = 0;
  let totalVerses = 0;

  let idx = 0;
  for (const [bookName, chaptersObj] of booksMap.entries()) {
    const chapterNumbers = Array.from(chaptersObj.keys()).sort((a, b) => a - b);
    const chapters = chapterNumbers.map((chNum) => {
      const versesArr = chaptersObj.get(chNum).sort((a, b) => a.verse - b.verse);
      totalVerses += versesArr.length;
      return {
        chapter: chNum,
        verses: versesArr,
      };
    });

    totalChapters += chapters.length;
    books.push({
      index: idx++,
      name: bookName,
      abbrev: bookName.slice(0, 3).toLowerCase(),
      chapters,
    });
  }

  return {
    versionName,
    sourceFile,
    importedAt: new Date().toISOString(),
    books,
    totalBooks: books.length,
    totalChapters,
    totalVerses,
  };
}

function addVerse(booksMap, bookName, chapterNum, verseNum, text) {
  const cleanBook = String(bookName || 'Livro').trim();
  const cleanText = String(text || '').trim();
  if (!cleanText) return;

  const ch = Number(chapterNum) || 1;
  const vs = Number(verseNum) || 1;

  if (!booksMap.has(cleanBook)) {
    booksMap.set(cleanBook, new Map());
  }
  const chaptersMap = booksMap.get(cleanBook);
  if (!chaptersMap.has(ch)) {
    chaptersMap.set(ch, []);
  }
  chaptersMap.get(ch).push({ verse: vs, text: cleanText });
}

function parseJsonBible(rawText, versionName, sourceFile) {
  // Strip UTF-8 BOM if present
  const clean = rawText.replace(/^\uFEFF/, '').trim();
  const data = JSON.parse(clean);
  const booksMap = new Map();

  // Format 1: Array of books [{ name/book/livro, chapters: [[v1, v2], ...] }]
  if (Array.isArray(data) && data.length > 0 && Array.isArray(data[0].chapters)) {
    for (const book of data) {
      const bookName = book.name || book.book || book.livro || book.abbrev || 'Livro';
      book.chapters.forEach((chVerses, chIdx) => {
        if (Array.isArray(chVerses)) {
          chVerses.forEach((vText, vIdx) => {
            if (typeof vText === 'string') {
              addVerse(booksMap, bookName, chIdx + 1, vIdx + 1, vText);
            } else if (vText && typeof vText === 'object') {
              addVerse(
                booksMap,
                bookName,
                chIdx + 1,
                vText.verse || vText.versiculo || vIdx + 1,
                vText.text || vText.texto || ''
              );
            }
          });
        } else if (chVerses && typeof chVerses === 'object') {
          const chNum = chVerses.chapter || chVerses.capitulo || chIdx + 1;
          const verses = chVerses.verses || chVerses.versiculos || [];
          verses.forEach((v, vIdx) => {
            addVerse(
              booksMap,
              bookName,
              chNum,
              v.verse || v.versiculo || vIdx + 1,
              typeof v === 'string' ? v : v.text || v.texto || ''
            );
          });
        }
      });
    }
    return buildNormalizedBible(booksMap, versionName, sourceFile);
  }

  // Format 2: Flat array of verses [{ book/livro, chapter/capitulo, verse/versiculo, text/texto }]
  if (Array.isArray(data) && data.length > 0) {
    for (const row of data) {
      const bookName = row.book || row.book_name || row.livro || row.name || 'Livro';
      const ch = row.chapter || row.capitulo || row.ch || 1;
      const vs = row.verse || row.versiculo || row.v || 1;
      const txt = row.text || row.texto || row.content || '';
      addVerse(booksMap, bookName, ch, vs, txt);
    }
    return buildNormalizedBible(booksMap, versionName, sourceFile);
  }

  // Format 3: Object { verses: [...] } or { books: [...] }
  if (data && typeof data === 'object') {
    if (Array.isArray(data.books)) {
      return parseJsonBible(JSON.stringify(data.books), versionName, sourceFile);
    }
    if (Array.isArray(data.verses)) {
      return parseJsonBible(JSON.stringify(data.verses), versionName, sourceFile);
    }
    // Format 4: Nested object { "Gênesis": { "1": { "1": "texto" } } }
    for (const [bookName, chaptersObj] of Object.entries(data)) {
      if (chaptersObj && typeof chaptersObj === 'object') {
        for (const [chKey, versesObj] of Object.entries(chaptersObj)) {
          if (versesObj && typeof versesObj === 'object' && !Array.isArray(versesObj)) {
            for (const [vKey, vText] of Object.entries(versesObj)) {
              addVerse(booksMap, bookName, Number(chKey), Number(vKey), String(vText));
            }
          } else if (Array.isArray(versesObj)) {
            versesObj.forEach((vText, idx) => {
              addVerse(booksMap, bookName, Number(chKey), idx + 1, String(vText));
            });
          }
        }
      }
    }
    return buildNormalizedBible(booksMap, versionName, sourceFile);
  }

  throw new Error('Formato JSON da Bíblia não reconhecido.');
}

function parseCsvBible(rawText, versionName, sourceFile) {
  const clean = rawText.replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/)[0] || '';
  const delimiter = firstLine.includes(';') && !firstLine.includes(',') ? ';' : ',';

  const records = parseCsv(clean, {
    delimiter,
    skip_empty_lines: true,
    relax_quotes: true,
    trim: true,
  });

  if (records.length === 0) {
    throw new Error('Arquivo CSV vazio.');
  }

  const booksMap = new Map();
  const header = records[0].map((c) => String(c).toLowerCase().trim());
  const hasHeader =
    header.some((h) => ['book', 'livro', 'b'].includes(h)) ||
    header.some((h) => ['text', 'texto', 'verse_text'].includes(h));

  let bookIdx = 0;
  let chIdx = 1;
  let vsIdx = 2;
  let txtIdx = 3;
  let startRow = 0;

  if (hasHeader) {
    startRow = 1;
    const findCol = (names, fallback) => {
      const i = header.findIndex((h) => names.includes(h));
      return i >= 0 ? i : fallback;
    };
    bookIdx = findCol(['book', 'book_name', 'livro', 'b'], 0);
    chIdx = findCol(['chapter', 'capitulo', 'cap', 'c'], 1);
    vsIdx = findCol(['verse', 'versiculo', 'ver', 'v'], 2);
    txtIdx = findCol(['text', 'texto', 'content', 't'], 3);
  }

  for (let i = startRow; i < records.length; i++) {
    const row = records[i];
    if (!row || row.length < 4) continue;
    addVerse(booksMap, row[bookIdx], row[chIdx], row[vsIdx], row[txtIdx]);
  }

  return buildNormalizedBible(booksMap, versionName, sourceFile);
}

function parseTxtBible(rawText, versionName, sourceFile) {
  const lines = rawText.replace(/^\uFEFF/, '').split(/\r?\n/);
  const booksMap = new Map();

  let currentBook = 'Leitura';
  let currentChapter = 1;

  // Regex patterns:
  // 1) "Gênesis 1:1 No princípio..." or "1 João 2:3 ..."
  const fullRefRegex = /^([1-3]?\s?[A-Za-zÀ-ÿ]+(?:\s+[A-Za-zÀ-ÿ]+)*)\s+(\d+):(\d+)\s+(.+)$/;
  // 2) Chapter header: "Gênesis 1" or "Capítulo 1" or "SALMO 23"
  const chapterHeaderRegex = /^(?:Cap[ií]tulo\s+(\d+)|([1-3]?\s?[A-Za-zÀ-ÿ]+(?:\s+[A-Za-zÀ-ÿ]+)*)\s+(\d+))$/i;
  // 3) Verse line: "1 No princípio..." or "1. No princípio..." or "1) No princípio..."
  const verseLineRegex = /^(\d{1,3})[\.\)\s:-]+\s*(.+)$/;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const fullMatch = line.match(fullRefRegex);
    if (fullMatch) {
      currentBook = fullMatch[1].trim();
      currentChapter = Number(fullMatch[2]);
      const verseNum = Number(fullMatch[3]);
      addVerse(booksMap, currentBook, currentChapter, verseNum, fullMatch[4]);
      continue;
    }

    const chMatch = line.match(chapterHeaderRegex);
    if (chMatch) {
      if (chMatch[1]) {
        currentChapter = Number(chMatch[1]);
      } else {
        currentBook = chMatch[2].trim();
        currentChapter = Number(chMatch[3]);
      }
      continue;
    }

    const vMatch = line.match(verseLineRegex);
    if (vMatch) {
      addVerse(booksMap, currentBook, currentChapter, Number(vMatch[1]), vMatch[2]);
      continue;
    }

    // Book title line (short non-numeric line without punctuation at end)
    if (line.length <= 40 && !/[.,;!?]$/.test(line) && !/^\d/.test(line)) {
      currentBook = line;
      currentChapter = 1;
      continue;
    }

    // Fallback: append as next verse
    const existingCount =
      booksMap.get(currentBook)?.get(currentChapter)?.length || 0;
    addVerse(booksMap, currentBook, currentChapter, existingCount + 1, line);
  }

  return buildNormalizedBible(booksMap, versionName, sourceFile);
}

export async function parseBibleFile(filePath, customVersionName = '') {
  const ext = path.extname(filePath).toLowerCase();
  const baseName = path.basename(filePath, ext);
  const versionName = customVersionName || baseName;

  if (ext === '.pdf') {
    return await parsePdfBible(filePath, versionName);
  }

  const rawText = fs.readFileSync(filePath, 'utf-8');

  if (ext === '.json') {
    return parseJsonBible(rawText, versionName, path.basename(filePath));
  }
  if (ext === '.csv') {
    return parseCsvBible(rawText, versionName, path.basename(filePath));
  }
  if (ext === '.txt' || ext === '.md') {
    return parseTxtBible(rawText, versionName, path.basename(filePath));
  }

  throw new Error(`Formato não suportado (${ext}). Use .pdf, .json, .csv ou .txt.`);
}

export function getSampleBible() {
  const booksMap = new Map();

  const sampleVerses = [
    ['Gênesis', 1, 1, 'No princípio Deus criou os céus e a terra.'],
    ['Gênesis', 1, 2, 'A terra era sem forma e vazia, e havia escuridão sobre a superfície das águas profundas; e a força ativa de Deus se movia sobre a superfície das águas.'],
    ['Gênesis', 1, 3, 'E Deus disse: "Haja luz." Então houve luz.'],
    ['Gênesis', 1, 4, 'Deus viu que a luz era boa e começou a separar a luz da escuridão.'],
    ['Gênesis', 1, 31, 'Depois Deus viu tudo o que havia feito, e eis que era muito bom. Passou a tarde e passou a manhã: sexto dia.'],
    ['Salmos', 23, 1, 'Jeová é o meu Pastor. Nada me faltará.'],
    ['Salmos', 23, 2, 'Em pastos verdejantes ele me faz deitar; conduz-me a lugares de descanso bem regados.'],
    ['Salmos', 23, 3, 'Ele me reanima. Guia-me pelos caminhos da justiça por causa do seu nome.'],
    ['Salmos', 23, 4, 'Mesmo que eu ande pelo vale de densas trevas, não temerei mal nenhum, pois tu estás comigo; tua vara e teu cajado me dão segurança.'],
    ['Salmos', 23, 5, 'Preparas uma mesa para mim diante dos meus inimigos. Unges a minha cabeça com óleo; meu cálice está transbordando.'],
    ['Salmos', 23, 6, 'Certamente a bondade e o amor leal me seguirão todos os dias da minha vida, e morarei na casa de Jeová por todos os meus dias.'],
    ['Provérbios', 3, 5, 'Confie em Jeová de todo o seu coração e não se apoie no seu próprio entendimento.'],
    ['Provérbios', 3, 6, 'Lembre-se dele em todos os seus caminhos, e ele endireitará as suas veredas.'],
    ['Provérbios', 3, 7, 'Não se torne sábio aos seus próprios olhos. Tema a Jeová e desvie-se do mal.'],
    ['Filipenses', 4, 6, 'Não fiquem ansiosos por coisa alguma, mas em tudo, por oração e súplica, com agradecimentos, tornem os seus pedidos conhecidos a Deus;'],
    ['Filipenses', 4, 7, 'e a paz de Deus, que está além de toda compreensão, guardará o seu coração e a sua mente por meio de Cristo Jesus.'],
    ['Filipenses', 4, 8, 'Por fim, irmãos, tudo o que é verdadeiro, tudo o que é de séria consideração, tudo o que é justo, tudo o que é casto, tudo o que é amável, tudo de que se fala bem, toda virtude e tudo o que é digno de louvor, continuem a considerar essas coisas.'],
  ];

  for (const [b, c, v, t] of sampleVerses) {
    addVerse(booksMap, b, c, v, t);
  }

  return buildNormalizedBible(booksMap, 'Amostra de Estudo (Adicione sua Bíblia em /biblia)', 'sample');
}

/**
 * Generates sequential daily passage chunks from a normalized Bible
 * and resolves passage text + rich metadata by book & chapter range.
 */
import { generateTwoYearSchedule } from './twoYearPlan.js';

let _scheduleCache = null;
function getScheduleDays() {
  if (!_scheduleCache) {
    _scheduleCache = generateTwoYearSchedule().days;
  }
  return _scheduleCache;
}

function buildPassageMetadata(bible, selectedChapters) {
  const days = getScheduleDays();
  const first = selectedChapters[0];
  const match = days.find(
    (d) =>
      d.bookName.toLowerCase() === first.bookName.toLowerCase() &&
      first.chapter >= d.startChapter &&
      first.chapter <= d.endChapter
  );

  const outlines = [];
  const footnotes = [];
  for (const ch of selectedChapters) {
    const bookObj = bible.books.find((b) => b.index === ch.bookIndex);
    if (bookObj?.outline?.length && outlines.length === 0) {
      outlines.push(...bookObj.outline.slice(0, 25));
    }
    if (ch.footnotes?.length) {
      footnotes.push(...ch.footnotes.map((f) => `Cap. ${ch.chapter}: ${f}`));
    }
  }

  return {
    versionName: bible.versionName || '',
    sectionTitle: match?.sectionTitle || '',
    marker: match?.marker || null,
    markerLabel:
      match?.marker === 'israel'
        ? 'Visão histórica geral dos tratos de Deus com os israelitas'
        : match?.marker === 'christian'
        ? 'Visão cronológica do desenvolvimento da congregação cristã'
        : '',
    outline: outlines,
    footnotes,
    jwOrgUrl: `https://www.jw.org/pt/biblioteca/biblia/biblia-de-estudo/livros/`,
  };
}

export function buildLinearChapterList(bible) {
  if (!bible || !Array.isArray(bible.books)) return [];
  const list = [];
  for (const book of bible.books) {
    for (const ch of book.chapters) {
      list.push({
        bookIndex: book.index,
        bookName: book.name,
        chapter: ch.chapter,
        verses: ch.verses,
        footnotes: ch.footnotes || [],
      });
    }
  }
  return list;
}

export function formatPassageLabel(chapters) {
  if (!chapters || chapters.length === 0) return '';
  const first = chapters[0];
  const last = chapters[chapters.length - 1];

  if (first.bookName === last.bookName) {
    if (first.chapter === last.chapter) {
      return `${first.bookName} ${first.chapter}`;
    }
    return `${first.bookName} ${first.chapter}-${last.chapter}`;
  }
  return `${first.bookName} ${first.chapter} – ${last.bookName} ${last.chapter}`;
}

export function getPassageByRange(bible, { bookName, startChapter, endChapter }) {
  if (!bible || !Array.isArray(bible.books)) return null;

  const book = bible.books.find(
    (b) => b.name.toLowerCase() === String(bookName).toLowerCase()
  );
  if (!book) return null;

  const start = Number(startChapter) || 1;
  const end = Number(endChapter) || start;

  const selected = book.chapters
    .filter((c) => c.chapter >= start && c.chapter <= end)
    .map((c) => ({
      bookIndex: book.index,
      bookName: book.name,
      chapter: c.chapter,
      verses: c.verses,
      footnotes: c.footnotes || [],
    }));

  if (selected.length === 0) return null;

  return {
    id: `${book.name}:${start}-${end}`,
    reference: formatPassageLabel(selected),
    chapters: selected,
    metadata: buildPassageMetadata(bible, selected),
    fullText: selected
      .map(
        (c) =>
          `### ${c.bookName} ${c.chapter}\n` +
          c.verses.map((v) => `${v.verse} ${v.text}`).join('\n')
      )
      .join('\n\n'),
  };
}

export function getDailyPassage(bible, plan) {
  const flat = buildLinearChapterList(bible);
  if (flat.length === 0) return null;

  const perDay = Math.max(1, Number(plan?.chaptersPerDay) || 2);
  let idx = Number(plan?.currentIndex) || 0;
  if (idx >= flat.length) idx = 0;

  const slice = flat.slice(idx, idx + perDay);
  const first = slice[0];
  const last = slice[slice.length - 1];

  return {
    id: `${first.bookName}:${first.chapter}-${last.bookName}:${last.chapter}`,
    startIndex: idx,
    endIndex: idx + slice.length,
    totalChapters: flat.length,
    reference: formatPassageLabel(slice),
    chapters: slice,
    metadata: buildPassageMetadata(bible, slice),
    fullText: slice
      .map(
        (c) =>
          `### ${c.bookName} ${c.chapter}\n` +
          c.verses.map((v) => `${v.verse} ${v.text}`).join('\n')
      )
      .join('\n\n'),
  };
}

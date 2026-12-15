import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'node:fs';

const supa = createClient(
  'https://kkoywwrxepdblkmffyqy.supabase.co',
  'sb_publishable_evC0ij2KTseku6cgSxce5Q_ROPt9MhI'
);

// Bible data compactada (31044 versículos / 1189 cap / 66 livros)
// Gerado pelo parser validado. Vamos ler do JSON local se existir.
const LOCAL_BIBLE = path.join(path.dirname('D:/estudo biblico/lib/storage.js'), '..', 'data', 'bible.json');

async function main() {
  const biblePath = process.argv[2] || LOCAL_BIBLE;
  try {
    const bible = JSON.parse(readFileSync(biblePath, 'utf-8'));
    console.log('Bíblia local carregada:', bible.totalBooks, 'livros,', bible.totalChapters, 'capítulos,', bible.totalVerses, 'versículos');

    // Preparar batches para bible_chapters (150 por lote)
    const rows = [];
    for (const book of bible.books) {
      for (const ch of book.chapters) {
        rows.push({
          id: `${book.index}:${ch.chapter}`,
          version_name: bible.versionName,
          book_index: book.index,
          book_name: book.name,
          chapter: ch.chapter,
          verses: ch.verses || [],
          footnotes: ch.footnotes || [],
          outline: ch.chapter === 1 ? (book.outline || []) : [],
        });
      }
    }

    console.log('Total de linhas para inserir:', rows.length);

    const BATCH_SIZE = 150;
    for (let i = 0; i < rows.length; i += BATCH_SIZE) {
      const batch = rows.slice(i, i + BATCH_SIZE);
      const { error } = await supa.from('bible_chapters').upsert(batch);
      if (error) {
        console.error(`Erro no lote ${i / BATCH_SIZE + 1}:`, error.message);
        throw error;
      }
      console.log(`Lote ${i / BATCH_SIZE + 1}/${Math.ceil(rows.length / BATCH_SIZE)}: OK (${batch.length} capítulos)`);
    }

    console.log('✅ Bíblia completamente carregada no Supabase bible_chapters!');
  } catch (err) {
    console.error('❌ Falha:', err.message);
    process.exit(1);
  }
}

main();

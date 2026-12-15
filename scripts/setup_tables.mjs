import { createClient } from '@supabase/supabase-js';

const supa = createClient(
  'https://kkoywwrxepdblkmffyqy.supabase.co',
  'sb_publishable_evC0ij2KTseku6cgSxce5Q_ROPt9MhI'
);

async function main() {
  // app_kv: key, value, updated_at
  await supa.rpc('exec_sql', { sql: `
    CREATE TABLE IF NOT EXISTS app_kv (key TEXT PRIMARY KEY, value TEXT, updated_at TIMESTAMP);
    CREATE TABLE IF NOT EXISTS bible_chapters (id TEXT PRIMARY KEY, version_name TEXT, book_index INTEGER, book_name TEXT, chapter INTEGER, verses JSONB, footnotes JSONB, outline JSONB);
  ` } );
  console.log('Tabelas app_kv e bible_chapters garantidas.');
}

main().catch(e => console.error(e));

-- Execute este script no SQL Editor do seu projeto Supabase
-- Ele cria as tabelas permanentes para estudos, memória, chats, plano de leitura e Bíblia.

create table if not exists app_kv (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Opcional: tabela dedicada para capítulos bíblicos (para consultas rápidas sem carregar um JSON gigante)
create table if not exists bible_chapters (
  id text primary key,
  version_name text not null,
  book_index integer not null,
  book_name text not null,
  chapter integer not null,
  verses jsonb not null,
  footnotes jsonb not null default '[]'::jsonb,
  outline jsonb not null default '[]'::jsonb
);

create index if not exists idx_bible_chapters_book on bible_chapters (book_index, chapter);

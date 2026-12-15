-- Tabelas necessárias para o namespace por usuário (app_kv e bible_chapters)
CREATE TABLE IF NOT EXISTS app_kv (
  key TEXT PRIMARY KEY,
  value TEXT,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS bible_chapters (
  id TEXT PRIMARY KEY,
  version_name TEXT NOT NULL,
  book_index INTEGER NOT NULL,
  book_name TEXT NOT NULL,
  chapter INTEGER NOT NULL,
  verses JSONB NOT NULL DEFAULT '[]'::jsonb,
  footnotes JSONB NOT NULL DEFAULT '[]'::jsonb,
  outline JSONB NOT NULL DEFAULT '[]'::jsonb
);

-- Habilitar RLS (opcional, mas recomendado para multi-usuário)
ALTER TABLE app_kv ENABLE ROW LEVEL SECURITY;
ALTER TABLE bible_chapters ENABLE ROW LEVEL SECURITY;

-- Políticas simples: usuários podem ler/escrever suas próprias chaves (nome:userId:key)
CREATE POLICY "users_own_app_kv" ON app_kv
  FOR ALL USING (key LIKE concat('u:', current_setting('app.user_id', true), ':%'::text));

COMMENT ON TABLE app_kv IS 'Key-value store namespaced per user (key prefix: "user-{id}:")';
COMMENT ON TABLE bible_chapters IS 'Bible chapters stored per version';

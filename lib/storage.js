import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const ROOT_DIR = process.cwd();
const IS_VERCEL = Boolean(process.env.VERCEL);

export const DATA_DIR = IS_VERCEL
  ? path.join(os.tmpdir(), 'estudo-biblico-data')
  : path.join(ROOT_DIR, 'data');

export const BIBLIA_DIR = IS_VERCEL
  ? path.join(os.tmpdir(), 'estudo-biblico-biblia')
  : path.join(ROOT_DIR, 'biblia');

const FILES = {
  bible: path.join(DATA_DIR, 'bible.json'),
  studies: path.join(DATA_DIR, 'studies.json'),
  memory: path.join(DATA_DIR, 'memory.json'),
  chats: path.join(DATA_DIR, 'chats.json'),
  plan: path.join(DATA_DIR, 'reading_plan.json'),
  settings: path.join(DATA_DIR, 'settings.json'),
  users: path.join(DATA_DIR, 'users.json'),
  sessions: path.join(DATA_DIR, 'sessions.json'),
};

// Per-user namespacing: key "<userId>:<key>" on Supabase / separate local file
function ukey(userId, key) {
  return userId ? `${userId}:${key}` : key;
}

function ufile(userId, file) {
  if (!userId) return file;
  return path.join(path.dirname(file), `user-${userId}-${path.basename(file)}`);
}

const SUPABASE_URL = process.env.SUPABASE_URL?.trim();
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
  process.env.SUPABASE_ANON_KEY?.trim();

export const isSupabaseEnabled = Boolean(SUPABASE_URL && SUPABASE_KEY);

let _supabase = null;
function getSupabase() {
  if (!isSupabaseEnabled) return null;
  if (!_supabase) {
    _supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: false },
    });
  }
  return _supabase;
}

export function ensureDirectories() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(BIBLIA_DIR)) fs.mkdirSync(BIBLIA_DIR, { recursive: true });
  } catch {
    // Ignore on read-only filesystems
  }
}

function readJsonLocal(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJsonLocal(filePath, data) {
  ensureDirectories();
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

async function readKv(key, localFile, fallback) {
  const sb = getSupabase();
  if (!sb) return readJsonLocal(localFile, fallback);

  const { data, error } = await sb
    .from('app_kv')
    .select('value')
    .eq('key', key)
    .maybeSingle();

  if (error) {
    console.error(`Supabase readKv(${key}) error:`, error.message);
    return fallback;
  }
  return data?.value ?? fallback;
}

async function writeKv(key, localFile, value) {
  const sb = getSupabase();
  if (!sb) {
    writeJsonLocal(localFile, value);
    return;
  }

  const { error } = await sb
    .from('app_kv')
    .upsert({ key, value, updated_at: new Date().toISOString() });

  if (error) {
    console.error(`Supabase writeKv(${key}) error:`, error.message);
    throw new Error(`Erro ao salvar no Supabase (${key}): ${error.message}`);
  }
}

// Cache full Bible in warm serverless / local memory
let _bibleCache = null;

export async function getBibleData() {
  if (_bibleCache) return _bibleCache;
  const sb = getSupabase();
  if (!sb) {
    _bibleCache = readJsonLocal(FILES.bible, null);
    return _bibleCache;
  }

  const meta = await readKv('bible_meta', FILES.bible, null);
  if (!meta) return null;

  // Fetch all chapters in pages of 1000
  const allRows = [];
  let from = 0;
  const pageSize = 1000;
  while (true) {
    const { data, error } = await sb
      .from('bible_chapters')
      .select('book_index, book_name, chapter, verses, footnotes, outline')
      .order('book_index', { ascending: true })
      .order('chapter', { ascending: true })
      .range(from, from + pageSize - 1);

    if (error) {
      console.error('Supabase getBibleData error:', error.message);
      return null;
    }
    if (!data || data.length === 0) break;
    allRows.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }

  if (allRows.length === 0) return null;

  const booksMap = new Map();
  for (const row of allRows) {
    if (!booksMap.has(row.book_index)) {
      booksMap.set(row.book_index, {
        index: row.book_index,
        name: row.book_name,
        abbrev: row.book_name.slice(0, 3).toLowerCase(),
        outline: row.outline || [],
        chapters: [],
      });
    }
    booksMap.get(row.book_index).chapters.push({
      chapter: row.chapter,
      verses: row.verses || [],
      footnotes: row.footnotes || [],
    });
  }

  _bibleCache = {
    ...meta,
    books: Array.from(booksMap.values()).sort((a, b) => a.index - b.index),
  };
  return _bibleCache;
}

export async function saveBibleData(bibleData) {
  _bibleCache = bibleData;
  const sb = getSupabase();
  if (!sb) {
    writeJsonLocal(FILES.bible, bibleData);
    return;
  }

  const meta = {
    versionName: bibleData.versionName,
    sourceFile: bibleData.sourceFile,
    importedAt: bibleData.importedAt,
    totalBooks: bibleData.totalBooks,
    totalChapters: bibleData.totalChapters,
    totalVerses: bibleData.totalVerses,
  };
  await writeKv('bible_meta', FILES.bible, meta);

  // Clear old chapters and batch-insert new ones
  await sb.from('bible_chapters').delete().neq('id', '');

  const rows = [];
  for (const book of bibleData.books) {
    for (const ch of book.chapters) {
      rows.push({
        id: `${book.index}:${ch.chapter}`,
        version_name: bibleData.versionName,
        book_index: book.index,
        book_name: book.name,
        chapter: ch.chapter,
        verses: ch.verses,
        footnotes: ch.footnotes || [],
        outline: ch.chapter === 1 ? book.outline || [] : [],
      });
    }
  }

  const batchSize = 150;
  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);
    const { error } = await sb.from('bible_chapters').upsert(batch);
    if (error) {
      throw new Error(`Erro ao salvar capítulos no Supabase: ${error.message}`);
    }
  }
}

export async function getStudies(userId = null) {
  return await readKv(ukey(userId, 'studies'), ufile(userId, FILES.studies), []);
}

export async function saveStudies(studies, userId = null) {
  await writeKv(ukey(userId, 'studies'), ufile(userId, FILES.studies), studies);
}

export async function getMemory(userId = null) {
  return await readKv(ukey(userId, 'memory'), ufile(userId, FILES.memory), {
    jehovahQualities: [],
    principles: [],
    lessons: [],
    characters: [],
    correlations: [],
    userNotes: [],
  });
}

export async function saveMemory(memory, userId = null) {
  await writeKv(ukey(userId, 'memory'), ufile(userId, FILES.memory), memory);
}

export async function getChats(userId = null) {
  return await readKv(ukey(userId, 'chats'), ufile(userId, FILES.chats), {});
}

export async function saveChats(chats, userId = null) {
  await writeKv(ukey(userId, 'chats'), ufile(userId, FILES.chats), chats);
}

export async function getReadingPlan(userId = null) {
  return await readKv(ukey(userId, 'plan'), ufile(userId, FILES.plan), {
    chaptersPerDay: 2,
    currentIndex: 0,
    completedPassages: [],
    twoYearCompletedDays: [],
    twoYearDates: {},
  });
}

export async function saveReadingPlan(plan, userId = null) {
  await writeKv(ukey(userId, 'plan'), ufile(userId, FILES.plan), plan);
}

export async function getUsers() {
  return await readKv('users', FILES.users, []);
}

export async function saveUsers(users) {
  await writeKv('users', FILES.users, users);
}

export async function getSessions() {
  return await readKv('sessions', FILES.sessions, {});
}

export async function saveSessions(sessions) {
  await writeKv('sessions', FILES.sessions, sessions);
}

export async function getSettings() {
  return await readKv('settings', FILES.settings, {
    bibleVersionName: '',
    chaptersPerDay: 2,
    geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash',
  });
}

export async function saveSettings(settings) {
  await writeKv('settings', FILES.settings, settings);
}

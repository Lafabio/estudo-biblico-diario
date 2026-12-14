import 'dotenv/config';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import {
  BIBLIA_DIR,
  ensureDirectories,
  isSupabaseEnabled,
  getBibleData,
  saveBibleData,
  getStudies,
  saveStudies,
  getMemory,
  getChats,
  saveChats,
  getReadingPlan,
  saveReadingPlan,
  getSettings,
  saveSettings,
} from './lib/storage.js';
import { parseBibleFile, getSampleBible } from './lib/bibleParser.js';
import { getDailyPassage, getPassageByRange } from './lib/readingPlanner.js';
import { generateTwoYearSchedule } from './lib/twoYearPlan.js';
import {
  indexStudyIntoMemory,
  addUserNoteToMemory,
  retrieveRelevantMemory,
} from './lib/memoryEngine.js';
import {
  analyzePassageWithGemini,
  complementThoughtWithGemini,
  chatWithGemini,
} from './lib/geminiService.js';

ensureDirectories();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.join(process.cwd(), 'public')));

const upload = multer({
  dest: BIBLIA_DIR,
  limits: { fileSize: 150 * 1024 * 1024 },
});

function listBibliaFolder() {
  try {
    if (!fs.existsSync(BIBLIA_DIR)) return [];
    return fs
      .readdirSync(BIBLIA_DIR)
      .filter((f) => /\.(pdf|json|csv|txt|md)$/i.test(f));
  } catch {
    return [];
  }
}

async function getActiveBible() {
  const existing = await getBibleData();
  if (existing && existing.sourceFile !== 'sample') {
    return existing;
  }

  const files = listBibliaFolder();
  if (files.length > 0) {
    const targetPath = path.join(BIBLIA_DIR, files[0]);
    try {
      const parsed = await parseBibleFile(targetPath);
      await saveBibleData(parsed);
      return parsed;
    } catch (err) {
      console.error('Erro ao ler arquivo em biblia/:', err.message);
    }
  }

  if (!existing) {
    const sample = getSampleBible();
    await saveBibleData(sample);
    return sample;
  }

  return existing;
}

async function findStudyById(studyId) {
  const studies = await getStudies();
  return studies.find((s) => s.id === studyId) || null;
}

function getRequestApiKey(req) {
  return req.headers['x-gemini-api-key']?.toString().trim() || process.env.GEMINI_API_KEY?.trim() || '';
}

app.get('/api/state', async (req, res) => {
  try {
    const bible = await getActiveBible();
    const plan = await getReadingPlan();
    const settings = await getSettings();
    const memory = await getMemory();
    const studies = await getStudies();
    const dailyPassage = getDailyPassage(bible, plan);
    const existingStudy = dailyPassage ? await findStudyById(dailyPassage.id) : null;
    const bibliaFiles = listBibliaFolder();

    res.json({
      hasApiKey: Boolean(getRequestApiKey(req)),
      storageMode: isSupabaseEnabled ? 'supabase' : 'local',
      isCloud: Boolean(process.env.VERCEL),
      geminiModel: settings.geminiModel || process.env.GEMINI_MODEL || 'gemini-2.5-flash',
      bibleMeta: {
        versionName: bible.versionName,
        sourceFile: bible.sourceFile,
        totalBooks: bible.totalBooks,
        totalChapters: bible.totalChapters,
        totalVerses: bible.totalVerses,
        books: bible.books.map((b) => ({
          name: b.name,
          chaptersCount: b.chapters.length,
          chapters: b.chapters.map((c) => c.chapter),
        })),
      },
      bibliaFiles,
      plan,
      dailyPassage,
      existingStudy,
      studiesCount: studies.length,
      memoryStats: {
        jehovahQualities: memory.jehovahQualities.length,
        principles: memory.principles.length,
        lessons: memory.lessons.length,
        characters: memory.characters.length,
        correlations: memory.correlations.length,
        userNotes: memory.userNotes.length,
      },
    });
  } catch (err) {
    console.error('Erro em /api/state:', err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/bible/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Nenhum arquivo enviado.' });
    }
    const ext = path.extname(req.file.originalname).toLowerCase();
    const finalPath = path.join(BIBLIA_DIR, req.file.originalname);
    fs.renameSync(req.file.path, finalPath);

    const versionName =
      req.body?.versionName?.trim() || path.basename(req.file.originalname, ext);
    const parsed = await parseBibleFile(finalPath, versionName);

    if (parsed.totalVerses === 0) {
      return res.status(400).json({
        error: 'Não foi possível extrair versículos deste arquivo. Verifique o formato.',
      });
    }

    await saveBibleData(parsed);
    const plan = await getReadingPlan();
    plan.currentIndex = 0;
    await saveReadingPlan(plan);

    res.json({
      ok: true,
      message: `Bíblia "${parsed.versionName}" importada com ${parsed.totalBooks} livros e ${parsed.totalVerses} versículos!`,
      totalBooks: parsed.totalBooks,
      totalChapters: parsed.totalChapters,
      totalVerses: parsed.totalVerses,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/bible/scan', async (req, res) => {
  try {
    const files = listBibliaFolder();

    if (files.length === 0) {
      return res.status(404).json({
        error: 'Nenhum arquivo .pdf, .json, .csv ou .txt encontrado na pasta biblia/.',
      });
    }

    const chosen = req.body?.filename && files.includes(req.body.filename)
      ? req.body.filename
      : files[0];

    const parsed = await parseBibleFile(path.join(BIBLIA_DIR, chosen));
    await saveBibleData(parsed);

    const plan = await getReadingPlan();
    plan.currentIndex = 0;
    await saveReadingPlan(plan);

    res.json({
      ok: true,
      message: `Arquivo "${chosen}" carregado (${parsed.totalBooks} livros, ${parsed.totalVerses} versículos).`,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/passage/select', async (req, res) => {
  const { bookName, startChapter, endChapter } = req.body || {};
  const bible = await getActiveBible();
  const passage = getPassageByRange(bible, { bookName, startChapter, endChapter });
  if (!passage) {
    return res.status(404).json({ error: 'Trecho não encontrado na Bíblia carregada.' });
  }
  const existingStudy = await findStudyById(passage.id);
  res.json({ passage, existingStudy });
});

app.post('/api/plan/config', async (req, res) => {
  const plan = await getReadingPlan();
  if (req.body?.chaptersPerDay !== undefined) {
    plan.chaptersPerDay = Math.max(1, Math.min(10, Number(req.body.chaptersPerDay) || 2));
  }
  if (req.body?.currentIndex !== undefined) {
    plan.currentIndex = Math.max(0, Number(req.body.currentIndex) || 0);
  }
  await saveReadingPlan(plan);
  const bible = await getActiveBible();
  const dailyPassage = getDailyPassage(bible, plan);
  res.json({ ok: true, plan, dailyPassage });
});

app.post('/api/plan/advance', async (req, res) => {
  const bible = await getActiveBible();
  const plan = await getReadingPlan();
  const current = getDailyPassage(bible, plan);

  if (current) {
    if (!plan.completedPassages.includes(current.id)) {
      plan.completedPassages.push(current.id);
    }
    plan.currentIndex =
      current.endIndex >= current.totalChapters ? 0 : current.endIndex;
    await saveReadingPlan(plan);
  }

  const nextPassage = getDailyPassage(bible, plan);
  const existingStudy = nextPassage ? await findStudyById(nextPassage.id) : null;
  res.json({ ok: true, plan, dailyPassage: nextPassage, existingStudy });
});

app.get('/api/schedule/two-year', async (req, res) => {
  const schedule = generateTwoYearSchedule();
  const plan = await getReadingPlan();
  const completed = new Set(plan.twoYearCompletedDays || []);
  const dates = plan.twoYearDates || {};
  res.json({
    totalDays: schedule.totalDays,
    completedCount: completed.size,
    sections: schedule.sections,
    days: schedule.days.map((d) => ({
      ...d,
      done: completed.has(d.day),
      date: dates[d.day] || '',
    })),
  });
});

app.post('/api/schedule/two-year/toggle', async (req, res) => {
  const { day, done, date } = req.body || {};
  const plan = await getReadingPlan();
  const set = new Set(plan.twoYearCompletedDays || []);
  if (done !== undefined) {
    if (done) set.add(Number(day));
    else set.delete(Number(day));
  }
  plan.twoYearCompletedDays = Array.from(set);
  if (date !== undefined) {
    plan.twoYearDates = plan.twoYearDates || {};
    plan.twoYearDates[Number(day)] = String(date);
  }
  await saveReadingPlan(plan);
  res.json({ ok: true, completedCount: set.size });
});

app.post('/api/passage/manual', async (req, res) => {
  const { reference, text } = req.body || {};
  if (!reference || !text) {
    return res.status(400).json({ error: 'Informe a referência e o texto do trecho.' });
  }
  const lines = String(text).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const verses = lines.map((line, i) => {
    const m = line.match(/^(\d{1,3})\s+(.+)$/);
    return m ? { verse: Number(m[1]), text: m[2] } : { verse: i + 1, text: line };
  });
  const passage = {
    id: `manual:${reference.trim()}`,
    reference: reference.trim(),
    chapters: [{ bookName: reference.trim(), chapter: '', verses }],
    fullText: `### ${reference.trim()}\n` + verses.map((v) => `${v.verse} ${v.text}`).join('\n'),
  };
  const existingStudy = await findStudyById(passage.id);
  res.json({ passage, existingStudy });
});

app.post('/api/study/analyze', async (req, res) => {
  try {
    const { passageId, reference, fullText, metadata } = req.body || {};
    if (!reference || !fullText) {
      return res.status(400).json({ error: 'Trecho e referência são obrigatórios.' });
    }

    const settings = await getSettings();
    const analysis = await analyzePassageWithGemini({
      reference,
      fullText,
      metadata,
      model: settings.geminiModel,
      apiKey: getRequestApiKey(req),
    });

    const study = {
      id: passageId || reference,
      reference,
      createdAt: new Date().toISOString(),
      analysis,
    };

    const studies = (await getStudies()).filter((s) => s.id !== study.id);
    studies.unshift(study);
    await saveStudies(studies);

    const memory = await indexStudyIntoMemory(study);

    res.json({ ok: true, study, memory });
  } catch (err) {
    console.error('Erro na análise Gemini:', err);
    res.status(err.code === 'MISSING_API_KEY' ? 400 : 500).json({
      error: err.message || 'Erro ao analisar trecho com Gemini.',
    });
  }
});

app.get('/api/studies', async (req, res) => {
  res.json({ studies: await getStudies() });
});

app.get('/api/memory', async (req, res) => {
  const q = String(req.query.q || '').trim();
  const memory = await getMemory();
  if (!q) {
    return res.json({ memory });
  }
  const relevant = await retrieveRelevantMemory(q, 30);
  res.json({ memory, relevant });
});

app.post('/api/memory/note', async (req, res) => {
  const { reference, thought, category, tags } = req.body || {};
  if (!thought || !thought.trim()) {
    return res.status(400).json({ error: 'Escreva um pensamento ou anotação.' });
  }
  const note = await addUserNoteToMemory({
    reference,
    thought: thought.trim(),
    category: category || 'pensamento',
    tags: Array.isArray(tags) ? tags : [],
  });
  res.json({ ok: true, note });
});

app.post('/api/memory/complement', async (req, res) => {
  try {
    const { thought, currentReference, currentText } = req.body || {};
    if (!thought || !thought.trim()) {
      return res.status(400).json({ error: 'Digite seu pensamento ou situação.' });
    }
    const settings = await getSettings();
    const reply = await complementThoughtWithGemini({
      thought: thought.trim(),
      currentReference,
      currentText,
      model: settings.geminiModel,
      apiKey: getRequestApiKey(req),
    });
    res.json({ ok: true, reply });
  } catch (err) {
    res.status(err.code === 'MISSING_API_KEY' ? 400 : 500).json({
      error: err.message || 'Erro ao complementar pensamento.',
    });
  }
});

app.get('/api/chat/:studyId', async (req, res) => {
  const chats = await getChats();
  const studyId = decodeURIComponent(req.params.studyId || 'general');
  res.json({ messages: chats[studyId] || [] });
});

app.post('/api/chat', async (req, res) => {
  try {
    const { studyId = 'general', message, currentPassage } = req.body || {};
    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'Mensagem vazia.' });
    }

    const chats = await getChats();
    const history = chats[studyId] || [];
    const currentStudy = await findStudyById(studyId);
    const settings = await getSettings();

    const reply = await chatWithGemini({
      message: message.trim(),
      history,
      currentPassage,
      currentStudy,
      model: settings.geminiModel,
      apiKey: getRequestApiKey(req),
    });

    const updatedHistory = [
      ...history,
      { role: 'user', text: message.trim(), timestamp: new Date().toISOString() },
      { role: 'model', text: reply, timestamp: new Date().toISOString() },
    ];
    chats[studyId] = updatedHistory;
    await saveChats(chats);

    res.json({ ok: true, reply, messages: updatedHistory });
  } catch (err) {
    console.error('Erro no chat Gemini:', err);
    res.status(err.code === 'MISSING_API_KEY' ? 400 : 500).json({
      error: err.message || 'Erro no chat com Gemini.',
    });
  }
});

app.post('/api/settings', async (req, res) => {
  const { apiKey, geminiModel } = req.body || {};
  const settings = await getSettings();

  if (geminiModel) {
    settings.geminiModel = geminiModel.trim();
    process.env.GEMINI_MODEL = settings.geminiModel;
  }
  await saveSettings(settings);

  if (apiKey && apiKey.trim() && !process.env.VERCEL) {
    const cleanKey = apiKey.trim();
    process.env.GEMINI_API_KEY = cleanKey;

    const envPath = path.join(process.cwd(), '.env');
    let envContent = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf-8') : '';
    if (/^GEMINI_API_KEY=.*$/m.test(envContent)) {
      envContent = envContent.replace(/^GEMINI_API_KEY=.*$/m, `GEMINI_API_KEY=${cleanKey}`);
    } else {
      envContent = `${envContent.trim()}\nGEMINI_API_KEY=${cleanKey}\n`.trimStart();
    }
    fs.writeFileSync(envPath, envContent, 'utf-8');
  }

  res.json({
    ok: true,
    hasApiKey: Boolean(getRequestApiKey(req) || (apiKey && apiKey.trim())),
    geminiModel: settings.geminiModel,
  });
});

if (!process.env.VERCEL) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`\nEstudo Bíblico Diário rodando! (${isSupabaseEnabled ? 'Supabase' : 'Local JSON'})`);
    console.log(`  Local:   http://localhost:${PORT}`);
    const nets = os.networkInterfaces();
    for (const name of Object.keys(nets)) {
      for (const net of nets[name] || []) {
        if (net.family === 'IPv4' && !net.internal) {
          console.log(`  Tablet/Rede Wi-Fi: http://${net.address}:${PORT}`);
        }
      }
    }
  });
}

export default app;

import 'dotenv/config';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import {
  BIBLIA_DIR,
  ensureDirectories,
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

async function scanBibliaFolderIfNeeded() {
  const existing = getBibleData();
  if (existing && existing.sourceFile !== 'sample') {
    return existing;
  }

  const files = fs
    .readdirSync(BIBLIA_DIR)
    .filter((f) => /\.(pdf|json|csv|txt|md)$/i.test(f));

  if (files.length > 0) {
    const targetPath = path.join(BIBLIA_DIR, files[0]);
    try {
      const parsed = await parseBibleFile(targetPath);
      saveBibleData(parsed);
      return parsed;
    } catch (err) {
      console.error('Erro ao ler arquivo em biblia/:', err.message);
    }
  }

  if (!existing) {
    const sample = getSampleBible();
    saveBibleData(sample);
    return sample;
  }

  return existing;
}

function getActiveBible() {
  return getBibleData() || getSampleBible();
}

function findStudyById(studyId) {
  const studies = getStudies();
  return studies.find((s) => s.id === studyId) || null;
}

// Initial bootstrap
await scanBibliaFolderIfNeeded();

app.get('/api/state', (req, res) => {
  const bible = getActiveBible();
  const plan = getReadingPlan();
  const settings = getSettings();
  const memory = getMemory();
  const studies = getStudies();
  const dailyPassage = getDailyPassage(bible, plan);
  const existingStudy = dailyPassage ? findStudyById(dailyPassage.id) : null;

  const bibliaFiles = fs
    .readdirSync(BIBLIA_DIR)
    .filter((f) => /\.(pdf|json|csv|txt|md)$/i.test(f));

  res.json({
    hasApiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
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

    saveBibleData(parsed);
    const plan = getReadingPlan();
    plan.currentIndex = 0;
    saveReadingPlan(plan);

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
    const files = fs
      .readdirSync(BIBLIA_DIR)
      .filter((f) => /\.(pdf|json|csv|txt|md)$/i.test(f));

    if (files.length === 0) {
      return res.status(404).json({
        error: 'Nenhum arquivo .pdf, .json, .csv ou .txt encontrado na pasta biblia/.',
      });
    }

    const chosen = req.body?.filename && files.includes(req.body.filename)
      ? req.body.filename
      : files[0];

    const parsed = await parseBibleFile(path.join(BIBLIA_DIR, chosen));
    saveBibleData(parsed);

    const plan = getReadingPlan();
    plan.currentIndex = 0;
    saveReadingPlan(plan);

    res.json({
      ok: true,
      message: `Arquivo "${chosen}" carregado (${parsed.totalBooks} livros, ${parsed.totalVerses} versículos).`,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/passage/select', (req, res) => {
  const { bookName, startChapter, endChapter } = req.body || {};
  const bible = getActiveBible();
  const passage = getPassageByRange(bible, { bookName, startChapter, endChapter });
  if (!passage) {
    return res.status(404).json({ error: 'Trecho não encontrado na Bíblia carregada.' });
  }
  const existingStudy = findStudyById(passage.id);
  res.json({ passage, existingStudy });
});

app.post('/api/plan/config', (req, res) => {
  const plan = getReadingPlan();
  if (req.body?.chaptersPerDay !== undefined) {
    plan.chaptersPerDay = Math.max(1, Math.min(10, Number(req.body.chaptersPerDay) || 2));
  }
  if (req.body?.currentIndex !== undefined) {
    plan.currentIndex = Math.max(0, Number(req.body.currentIndex) || 0);
  }
  saveReadingPlan(plan);
  const bible = getActiveBible();
  const dailyPassage = getDailyPassage(bible, plan);
  res.json({ ok: true, plan, dailyPassage });
});

app.post('/api/plan/advance', (req, res) => {
  const bible = getActiveBible();
  const plan = getReadingPlan();
  const current = getDailyPassage(bible, plan);

  if (current) {
    if (!plan.completedPassages.includes(current.id)) {
      plan.completedPassages.push(current.id);
    }
    plan.currentIndex =
      current.endIndex >= current.totalChapters ? 0 : current.endIndex;
    saveReadingPlan(plan);
  }

  const nextPassage = getDailyPassage(bible, plan);
  const existingStudy = nextPassage ? findStudyById(nextPassage.id) : null;
  res.json({ ok: true, plan, dailyPassage: nextPassage, existingStudy });
});

app.get('/api/schedule/two-year', (req, res) => {
  const schedule = generateTwoYearSchedule();
  const plan = getReadingPlan();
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

app.post('/api/schedule/two-year/toggle', (req, res) => {
  const { day, done, date } = req.body || {};
  const plan = getReadingPlan();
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
  saveReadingPlan(plan);
  res.json({ ok: true, completedCount: set.size });
});

app.post('/api/passage/manual', (req, res) => {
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
  const existingStudy = findStudyById(passage.id);
  res.json({ passage, existingStudy });
});

app.post('/api/study/analyze', async (req, res) => {
  try {
    const { passageId, reference, fullText, metadata } = req.body || {};
    if (!reference || !fullText) {
      return res.status(400).json({ error: 'Trecho e referência são obrigatórios.' });
    }

    const settings = getSettings();
    const analysis = await analyzePassageWithGemini({
      reference,
      fullText,
      metadata,
      model: settings.geminiModel,
    });

    const study = {
      id: passageId || reference,
      reference,
      createdAt: new Date().toISOString(),
      analysis,
    };

    const studies = getStudies().filter((s) => s.id !== study.id);
    studies.unshift(study);
    saveStudies(studies);

    const memory = indexStudyIntoMemory(study);

    res.json({ ok: true, study, memory });
  } catch (err) {
    console.error('Erro na análise Gemini:', err);
    res.status(err.code === 'MISSING_API_KEY' ? 400 : 500).json({
      error: err.message || 'Erro ao analisar trecho com Gemini.',
    });
  }
});

app.get('/api/studies', (req, res) => {
  res.json({ studies: getStudies() });
});

app.get('/api/memory', (req, res) => {
  const q = String(req.query.q || '').trim();
  const memory = getMemory();
  if (!q) {
    return res.json({ memory });
  }
  const relevant = retrieveRelevantMemory(q, 30);
  res.json({ memory, relevant });
});

app.post('/api/memory/note', (req, res) => {
  const { reference, thought, category, tags } = req.body || {};
  if (!thought || !thought.trim()) {
    return res.status(400).json({ error: 'Escreva um pensamento ou anotação.' });
  }
  const note = addUserNoteToMemory({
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
    const settings = getSettings();
    const reply = await complementThoughtWithGemini({
      thought: thought.trim(),
      currentReference,
      currentText,
      model: settings.geminiModel,
    });
    res.json({ ok: true, reply });
  } catch (err) {
    res.status(err.code === 'MISSING_API_KEY' ? 400 : 500).json({
      error: err.message || 'Erro ao complementar pensamento.',
    });
  }
});

app.get('/api/chat/:studyId', (req, res) => {
  const chats = getChats();
  const studyId = decodeURIComponent(req.params.studyId || 'general');
  res.json({ messages: chats[studyId] || [] });
});

app.post('/api/chat', async (req, res) => {
  try {
    const { studyId = 'general', message, currentPassage } = req.body || {};
    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'Mensagem vazia.' });
    }

    const chats = getChats();
    const history = chats[studyId] || [];
    const currentStudy = findStudyById(studyId);
    const settings = getSettings();

    const reply = await chatWithGemini({
      message: message.trim(),
      history,
      currentPassage,
      currentStudy,
      model: settings.geminiModel,
    });

    const updatedHistory = [
      ...history,
      { role: 'user', text: message.trim(), timestamp: new Date().toISOString() },
      { role: 'model', text: reply, timestamp: new Date().toISOString() },
    ];
    chats[studyId] = updatedHistory;
    saveChats(chats);

    res.json({ ok: true, reply, messages: updatedHistory });
  } catch (err) {
    console.error('Erro no chat Gemini:', err);
    res.status(err.code === 'MISSING_API_KEY' ? 400 : 500).json({
      error: err.message || 'Erro no chat com Gemini.',
    });
  }
});

app.post('/api/settings', (req, res) => {
  const { apiKey, geminiModel } = req.body || {};
  const settings = getSettings();

  if (geminiModel) {
    settings.geminiModel = geminiModel.trim();
    process.env.GEMINI_MODEL = settings.geminiModel;
  }
  saveSettings(settings);

  if (apiKey && apiKey.trim()) {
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
    hasApiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    geminiModel: settings.geminiModel,
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`\nEstudo Bíblico Diário rodando!`);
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

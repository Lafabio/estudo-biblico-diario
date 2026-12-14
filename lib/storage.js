import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();
export const DATA_DIR = path.join(ROOT_DIR, 'data');
export const BIBLIA_DIR = path.join(ROOT_DIR, 'biblia');

const FILES = {
  bible: path.join(DATA_DIR, 'bible.json'),
  studies: path.join(DATA_DIR, 'studies.json'),
  memory: path.join(DATA_DIR, 'memory.json'),
  chats: path.join(DATA_DIR, 'chats.json'),
  plan: path.join(DATA_DIR, 'reading_plan.json'),
  settings: path.join(DATA_DIR, 'settings.json'),
};

export function ensureDirectories() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(BIBLIA_DIR)) fs.mkdirSync(BIBLIA_DIR, { recursive: true });
}

function readJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJson(filePath, data) {
  ensureDirectories();
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

export function getBibleData() {
  return readJson(FILES.bible, null);
}

export function saveBibleData(bibleData) {
  writeJson(FILES.bible, bibleData);
}

export function getStudies() {
  return readJson(FILES.studies, []);
}

export function saveStudies(studies) {
  writeJson(FILES.studies, studies);
}

export function getMemory() {
  return readJson(FILES.memory, {
    jehovahQualities: [],
    principles: [],
    lessons: [],
    characters: [],
    correlations: [],
    userNotes: [],
  });
}

export function saveMemory(memory) {
  writeJson(FILES.memory, memory);
}

export function getChats() {
  return readJson(FILES.chats, {});
}

export function saveChats(chats) {
  writeJson(FILES.chats, chats);
}

export function getReadingPlan() {
  return readJson(FILES.plan, {
    chaptersPerDay: 2,
    currentIndex: 0,
    completedPassages: [],
    customSchedule: [],
  });
}

export function saveReadingPlan(plan) {
  writeJson(FILES.plan, plan);
}

export function getSettings() {
  return readJson(FILES.settings, {
    bibleVersionName: '',
    chaptersPerDay: 2,
    geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  });
}

export function saveSettings(settings) {
  writeJson(FILES.settings, settings);
}

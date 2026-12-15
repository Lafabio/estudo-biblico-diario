import crypto from 'node:crypto';
import { getUsers, saveUsers, getSessions, saveSessions } from './storage.js';

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 dias

function normalizeName(name) {
  return String(name || '').trim().replace(/\s+/g, ' ');
}

function nameKeyOf(name) {
  return normalizeName(name)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function assertPin(pin) {
  const p = String(pin ?? '');
  if (!/^\d{4,10}$/.test(p)) {
    throw new Error('O PIN deve ter de 4 a 10 dígitos.');
  }
  return p;
}

function scryptHex(pin, saltHex) {
  return crypto.scryptSync(String(pin), Buffer.from(saltHex, 'hex'), 64).toString('hex');
}

function createPinHash(pin) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `s1$${salt}$${scryptHex(pin, salt)}`;
}

function verifyPinHash(pin, stored) {
  try {
    const [algo, salt, hash] = String(stored || '').split('$');
    if (algo !== 's1' || !salt || !hash) return false;
    const calc = Buffer.from(scryptHex(pin, salt), 'hex');
    const expected = Buffer.from(hash, 'hex');
    return calc.length === expected.length && crypto.timingSafeEqual(calc, expected);
  } catch {
    return false;
  }
}

function publicUser(user) {
  return { id: user.id, name: user.name, createdAt: user.createdAt };
}

function newToken() {
  return crypto.randomBytes(32).toString('hex');
}

async function createSession(userId) {
  const sessions = await getSessions();
  const now = Date.now();
  for (const [token, session] of Object.entries(sessions)) {
    if (!session || session.expiresAt < now) delete sessions[token];
  }
  const token = newToken();
  sessions[token] = {
    userId,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };
  await saveSessions(sessions);
  return token;
}

export async function registerUser({ name, pin } = {}) {
  const cleanName = normalizeName(name);
  const key = nameKeyOf(cleanName);
  if (key.length < 2 || cleanName.length > 30) {
    throw new Error('Informe seu nome (2 a 30 caracteres).');
  }
  const cleanPin = assertPin(pin);

  const users = await getUsers();
  if (users.some((u) => u.nameKey === key)) {
    throw new Error('Já existe uma conta com esse nome. Use "Entrar".');
  }

  const user = {
    id: `u_${crypto.randomBytes(8).toString('hex')}`,
    name: cleanName,
    nameKey: key,
    pinHash: createPinHash(cleanPin),
    createdAt: new Date().toISOString(),
  };
  users.push(user);
  await saveUsers(users);

  const token = await createSession(user.id);
  return { user: publicUser(user), token, firstUser: users.length === 1 };
}

export async function loginUser({ name, pin } = {}) {
  const key = nameKeyOf(name);
  const users = await getUsers();
  const user = users.find((u) => u.nameKey === key);
  if (!user || !verifyPinHash(String(pin ?? ''), user.pinHash)) {
    throw new Error('Nome ou PIN incorretos.');
  }
  const token = await createSession(user.id);
  return { user: publicUser(user), token };
}

export async function logoutUser(token) {
  if (!token) return;
  const sessions = await getSessions();
  if (sessions[token]) {
    delete sessions[token];
    await saveSessions(sessions);
  }
}

export async function getSessionUser(token) {
  if (!token) return null;
  const sessions = await getSessions();
  const session = sessions[token];
  if (!session) return null;
  if (session.expiresAt < Date.now()) {
    delete sessions[token];
    await saveSessions(sessions);
    return null;
  }
  const users = await getUsers();
  const user = users.find((u) => u.id === session.userId);
  return user ? publicUser(user) : null;
}

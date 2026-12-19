import { createInitialSeed } from './mockSeed';

const DB_KEY = 'sams_local_sandbox_db_v2';
const SESSION_KEY = 'sams_local_sandbox_session_v1';

export function readLocalDb() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) {
      const seeded = createInitialSeed();
      localStorage.setItem(DB_KEY, JSON.stringify(seeded));
      return seeded;
    }
    return JSON.parse(raw);
  } catch {
    const seeded = createInitialSeed();
    localStorage.setItem(DB_KEY, JSON.stringify(seeded));
    return seeded;
  }
}

export function writeLocalDb(nextDb) {
  localStorage.setItem(DB_KEY, JSON.stringify(nextDb));
  return nextDb;
}

export function resetLocalDb() {
  const seeded = createInitialSeed();
  localStorage.setItem(DB_KEY, JSON.stringify(seeded));
  return seeded;
}

export function readLocalSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function writeLocalSession(session) {
  if (!session) {
    localStorage.removeItem(SESSION_KEY);
    return null;
  }
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

export function generateLocalId(prefix) {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}

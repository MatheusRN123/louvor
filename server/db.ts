import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  Person,
  MinistryFunction,
  Unavailability,
  Song,
  Scale,
  MinistrySettings,
  UserAccount,
} from '../src/types/index.ts';
import {
  INITIAL_PEOPLE,
  INITIAL_FUNCTIONS,
  INITIAL_UNAVAILABILITIES,
  INITIAL_SONGS,
  INITIAL_SCALES,
  INITIAL_SETTINGS,
} from '../src/data/initialData.ts';
import { normalizePhoneDigits } from '../src/utils/phoneUtils.ts';
import { FUNCTION_CATEGORIES } from '../src/types/index.ts';
import { isSafeSongLinkUrl, normalizeSongLinkType } from '../src/utils/musicUtils.ts';

export interface StoredUser extends UserAccount {
  passwordHash: string;
}

export interface StoredSession {
  tokenHash: string;
  userId: string;
  createdAt: string;
  expiresAt: number;
}

export interface MinistryDatabase {
  users: StoredUser[];
  sessions: StoredSession[];
  people: Person[];
  functions: MinistryFunction[];
  unavailabilities: Unavailability[];
  songs: Song[];
  scales: Scale[];
  settings: MinistrySettings;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'ministry-db.json');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function toPublicUser(user: StoredUser): UserAccount {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email,
    phone: normalizePhoneDigits(user.phone || ''),
    role: user.role,
    status: user.status,
    mustChangePassword: Boolean(user.mustChangePassword),
    personId: user.personId || undefined,
    createdAt: user.createdAt,
  };
}

function createInitialDb(): MinistryDatabase {
  return {
    users: [],
    sessions: [],
    people: structuredClone(INITIAL_PEOPLE),
    functions: structuredClone(INITIAL_FUNCTIONS),
    unavailabilities: structuredClone(INITIAL_UNAVAILABILITIES),
    songs: structuredClone(INITIAL_SONGS),
    scales: structuredClone(INITIAL_SCALES),
    settings: structuredClone(INITIAL_SETTINGS),
  };
}

function ensureInitialLeader(targetDb: MinistryDatabase): boolean {
  const exists = targetDb.users.some((u) => u.username.toLowerCase() === 'matheus');
  if (exists) return false;

  const initialSecret = process.env.INITIAL_LEADER_PASSWORD || '91892873';
  const leaderUser: StoredUser = {
    id: 'usr-leader-matheus',
    name: 'Matheus Ramos Natividade',
    username: 'matheus',
    email: 'matheus@example.com',
    phone: '99912341234',
    role: 'lider',
    status: 'ativo',
    mustChangePassword: false,
    personId: undefined,
    createdAt: new Date().toISOString(),
    passwordHash: hashPassword(initialSecret),
  };

  targetDb.users.push(leaderUser);
  return true;
}

function migrateAndSanitizeDb(rawDb: MinistryDatabase): boolean {
  let changed = false;
  const userIds = new Set(rawDb.users.map((u) => u.id));
  const seenUserIdsOnPeople = new Set<string>();
  const validCategories = new Set<string>(FUNCTION_CATEGORIES);

  // 0. Remap removed function categories ('Liderança', 'Técnica') safely without deleting functions
  for (const fn of rawDb.functions) {
    const rawCat = fn.category as string;
    if (!validCategories.has(rawCat)) {
      fn.category = rawCat === 'Liderança' ? 'Voz' : 'Outro';
      changed = true;
    }
  }

  // 1. Ensure each existing person keeps at most one unique valid userId and normalized phone
  for (const person of rawDb.people) {
    if (person.phone) {
      const normalized = normalizePhoneDigits(person.phone);
      if (normalized && normalized !== person.phone) {
        person.phone = normalized;
        changed = true;
      }
    }
    if (person.userId) {
      if (!userIds.has(person.userId) || seenUserIdsOnPeople.has(person.userId)) {
        person.userId = undefined;
        changed = true;
      } else {
        seenUserIdsOnPeople.add(person.userId);
      }
    }
  }

  // 2. Migrate legacy user.personId links, normalize phones, and preserve mustChangePassword flag
  for (const user of rawDb.users) {
    if (typeof user.phone !== 'string') {
      user.phone = '';
      changed = true;
    } else {
      const normalized = normalizePhoneDigits(user.phone);
      if (normalized !== user.phone) {
        user.phone = normalized;
        changed = true;
      }
    }

    if (typeof user.mustChangePassword !== 'boolean') {
      user.mustChangePassword = false;
      changed = true;
    }

    const alreadyLinkedPerson = rawDb.people.find((p) => p.userId === user.id);
    if (alreadyLinkedPerson) {
      if (user.personId !== alreadyLinkedPerson.id) {
        user.personId = alreadyLinkedPerson.id;
        changed = true;
      }
      if (!user.phone && alreadyLinkedPerson.phone) {
        user.phone = normalizePhoneDigits(alreadyLinkedPerson.phone);
        changed = true;
      }
      if (alreadyLinkedPerson.phone !== user.phone) {
        alreadyLinkedPerson.phone = user.phone;
        changed = true;
      }
      continue;
    }

    if (user.personId) {
      const legacyPerson = rawDb.people.find((p) => p.id === user.personId);
      if (legacyPerson && !legacyPerson.userId && !seenUserIdsOnPeople.has(user.id)) {
        legacyPerson.userId = user.id;
        seenUserIdsOnPeople.add(user.id);
        if (!user.phone && legacyPerson.phone) {
          user.phone = normalizePhoneDigits(legacyPerson.phone);
        }
        changed = true;
      } else if (!legacyPerson || legacyPerson.userId !== user.id) {
        user.personId = undefined;
        changed = true;
      }
    }
  }

  // 3. Non-destructive backfill of legacy single song linkUrl/linkType into song.links[]
  for (const song of rawDb.songs) {
    if (!Array.isArray(song.links)) {
      if (typeof song.linkUrl === 'string' && song.linkUrl.trim() && isSafeSongLinkUrl(song.linkUrl.trim())) {
        song.links = [
          {
            id: `${song.id}-link-1`,
            type: normalizeSongLinkType(song.linkType || 'Outro'),
            url: song.linkUrl.trim(),
          },
        ];
      } else {
        song.links = [];
      }
      changed = true;
    }
  }

  if (ensureInitialLeader(rawDb)) {
    changed = true;
  }

  return changed;
}

function loadDbFromDisk(): MinistryDatabase {
  try {
    if (!fs.existsSync(DB_FILE)) {
      const fresh = createInitialDb();
      migrateAndSanitizeDb(fresh);
      saveDbToDisk(fresh);
      return fresh;
    }
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<MinistryDatabase>;
    const now = Date.now();
    const loaded: MinistryDatabase = {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      sessions: Array.isArray(parsed.sessions)
        ? parsed.sessions.filter((s) => s.expiresAt > now)
        : [],
      people: Array.isArray(parsed.people) ? parsed.people : structuredClone(INITIAL_PEOPLE),
      functions: Array.isArray(parsed.functions) ? parsed.functions : structuredClone(INITIAL_FUNCTIONS),
      unavailabilities: Array.isArray(parsed.unavailabilities)
        ? parsed.unavailabilities
        : structuredClone(INITIAL_UNAVAILABILITIES),
      songs: Array.isArray(parsed.songs) ? parsed.songs : structuredClone(INITIAL_SONGS),
      scales: Array.isArray(parsed.scales) ? parsed.scales : structuredClone(INITIAL_SCALES),
      settings: parsed.settings ?? structuredClone(INITIAL_SETTINGS),
    };
    if (migrateAndSanitizeDb(loaded)) {
      saveDbToDisk(loaded);
    }
    return loaded;
  } catch (err) {
    console.error('Erro ao carregar banco de dados em disco; inicializando base limpa com líder inicial:', err);
    const fresh = createInitialDb();
    migrateAndSanitizeDb(fresh);
    saveDbToDisk(fresh);
    return fresh;
  }
}

export function saveDbToDisk(targetDb: MinistryDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(targetDb, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
}

export const db: MinistryDatabase = loadDbFromDisk();

export function getLinkedPersonForUser(user: Pick<UserAccount, 'id' | 'personId'>): Person | undefined {
  return (
    db.people.find((p) => p.userId === user.id) ||
    (user.personId ? db.people.find((p) => p.id === user.personId && (!p.userId || p.userId === user.id)) : undefined)
  );
}

export function isUserLinkedToAnyPerson(userId: string, excludePersonId?: string): boolean {
  return db.people.some((p) => p.id !== excludePersonId && p.userId === userId);
}

export function createSessionForUser(userId: string): { rawToken: string; expiresAt: number } {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + 24 * 60 * 60 * 1000;
  const now = Date.now();
  db.sessions = db.sessions.filter((s) => s.expiresAt > now);
  db.sessions.push({
    tokenHash: hashToken(rawToken),
    userId,
    createdAt: new Date().toISOString(),
    expiresAt,
  });
  saveDbToDisk(db);
  return { rawToken, expiresAt };
}

export function revokeSessionToken(rawToken: string): void {
  const tokenHash = hashToken(rawToken);
  db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
  saveDbToDisk(db);
}

export function revokeAllUserSessions(userId: string): void {
  db.sessions = db.sessions.filter((s) => s.userId !== userId);
  saveDbToDisk(db);
}

export function getUserBySessionToken(rawToken: string): StoredUser | null {
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);
  const now = Date.now();
  const session = db.sessions.find((s) => s.tokenHash === tokenHash);
  if (!session) return null;
  if (session.expiresAt <= now) {
    db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
    saveDbToDisk(db);
    return null;
  }
  const user = db.users.find((u) => u.id === session.userId);
  if (!user || user.status !== 'ativo') {
    db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
    saveDbToDisk(db);
    return null;
  }
  return user;
}

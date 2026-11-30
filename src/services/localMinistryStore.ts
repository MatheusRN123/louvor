import type {
  Person,
  MinistryFunction,
  Unavailability,
  Song,
  SongLink,
  SongLinkType,
  Scale,
  ScaleParticipant,
  ScaleSongItem,
  ScaleStatus,
  MinistrySettings,
  UserAccount,
  UserRole,
  FunctionCategory,
  MyScalesResponse,
} from '../types/index';
import {
  OCCASION_OPTIONS,
  FUNCTION_CATEGORIES,
  SONG_LINK_TYPES,
} from '../types/index';
import {
  INITIAL_PEOPLE,
  INITIAL_FUNCTIONS,
  INITIAL_UNAVAILABILITIES,
  INITIAL_SONGS,
  INITIAL_SCALES,
  INITIAL_SETTINGS,
} from '../data/initialData';
import {
  getTodayDateStr,
  getSongLinks,
  isSafeSongLinkUrl,
  normalizeSongLinkType,
  findDuplicateOccasionScale,
  getDuplicateOccasionMessage,
  isOccasionAllowedForDate,
  getIncompatibleOccasionMessage,
} from '../utils/musicUtils';
import { normalizePhoneDigits, isValidBrPhone } from '../utils/phoneUtils';

export const LOCAL_DB_STORAGE_KEY = 'louvor_plus_db_v1';
export const LOCAL_SESSION_STORAGE_KEY = 'louvor_plus_session_v1';
const LOCAL_RESET_STORAGE_KEY = 'louvor_plus_pwd_reset_v1';

export interface StoredUser extends UserAccount {
  passwordHash: string;
}

export interface LocalMinistryDatabase {
  users: StoredUser[];
  people: Person[];
  functions: MinistryFunction[];
  unavailabilities: Unavailability[];
  songs: Song[];
  scales: Scale[];
  settings: MinistrySettings;
}

export interface MinistryStatePayload {
  people: Person[];
  functions: MinistryFunction[];
  unavailabilities: Unavailability[];
  songs: Song[];
  scales: Scale[];
  settings: MinistrySettings;
  users: UserAccount[];
}

interface LocalSession {
  userId: string;
  createdAt: number;
  expiresAt: number;
}

interface LocalPasswordResetEntry {
  userId: string;
  email: string;
  codeHash: string;
  expiresAt: number;
  attempts: number;
  verifiedTicketHash?: string;
  verifiedExpiresAt?: number;
}

export interface PersonDeleteSnapshot {
  personIndex: number;
  deletedPerson: Person;
  deletedUnavails: Unavailability[];
  affectedScales: { scaleId: string; removedParticipants: ScaleParticipant[] }[];
  previousUserRole?: UserRole;
}

export interface FunctionDeleteSnapshot {
  funcIndex: number;
  deletedFunc: MinistryFunction;
  affectedPersonIds: string[];
  affectedScaleParticipants: { scaleId: string; participantId: string }[];
}

export interface UnavailabilityDeleteSnapshot {
  idx: number;
  deletedItem: Unavailability;
}

export interface SongDeleteSnapshot {
  songIndex: number;
  deletedSong: Song;
  affectedScales: { scaleId: string; previousSongs: ScaleSongItem[] }[];
}

export interface ScaleDeleteSnapshot {
  scaleIndex: number;
  deletedScale: Scale;
}

type StoreResult<T = unknown> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RESET_CODE_TTL_MS = 15 * 60 * 1000;
const RESET_TICKET_TTL_MS = 10 * 60 * 1000;
const MAX_RESET_ATTEMPTS = 5;

const INITIAL_SAMPLE_USERNAMES: Record<string, string> = {
  'p-gaby': 'gabriella',
  'p-joao': 'joao.victor',
  'p-pedro': 'pedro.henrique',
  'p-maria': 'maria.clara',
  'p-lucas': 'lucas.ferreira',
  'p-ana': 'ana.carolina',
  'p-mateus': 'mateus.santos',
  'p-rafael': 'rafael.mendes',
};

function getStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // ignore storage access errors
  }
  return null;
}

function deepClone<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

// Pure-TypeScript SHA-256 (works synchronously even in non-HTTPS contexts where crypto.subtle is unavailable)
function sha256Hex(message: string): string {
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const H = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];

  const encoder = new TextEncoder();
  const bytes = encoder.encode(message);
  const bitLen = bytes.length * 8;
  const withOne = bytes.length + 1;
  const padLen = (withOne % 64 <= 56 ? 56 - (withOne % 64) : 120 - (withOne % 64));
  const padded = new Uint8Array(withOne + padLen + 8);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(padded.length - 4, bitLen >>> 0, false);

  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  const w = new Uint32Array(64);

  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return H.map((n) => n.toString(16).padStart(8, '0')).join('');
}

function generateSalt(): string {
  const bytes = new Uint8Array(12);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hashPasswordLocal(password: string): string {
  const salt = generateSalt();
  const digest = sha256Hex(`${salt}:${password}`);
  return `${salt}:${digest}`;
}

function verifyPasswordLocal(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedDigest] = parts;
  if (!salt || !expectedDigest) return false;
  return sha256Hex(`${salt}:${password}`) === expectedDigest;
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

function buildInitialLeader(): StoredUser {
  return {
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
    passwordHash: hashPasswordLocal('91892873'),
  };
}

function buildInitialSeededDatabase(): LocalMinistryDatabase {
  const nowIso = new Date().toISOString();
  const seededPeople: Person[] = [];
  const seededUsers: StoredUser[] = [buildInitialLeader()];

  for (const rawPerson of deepClone(INITIAL_PEOPLE)) {
    const userId = `usr-${rawPerson.id}`;
    const normalizedPhone = normalizePhoneDigits(rawPerson.phone || '');
    const username =
      INITIAL_SAMPLE_USERNAMES[rawPerson.id] ||
      rawPerson.name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '.')
        .replace(/^\.+|\.+$/g, '');

    const person: Person = {
      ...rawPerson,
      userId,
      phone: normalizedPhone,
    };
    seededPeople.push(person);

    seededUsers.push({
      id: userId,
      name: person.name,
      username,
      email: person.email.toLowerCase(),
      phone: normalizedPhone,
      role: 'membro',
      status: person.status === 'inativo' ? 'inativo' : 'ativo',
      mustChangePassword: true,
      personId: person.id,
      createdAt: nowIso,
      passwordHash: hashPasswordLocal('123456'),
    });
  }

  return {
    users: seededUsers,
    people: seededPeople,
    functions: deepClone(INITIAL_FUNCTIONS),
    unavailabilities: deepClone(INITIAL_UNAVAILABILITIES),
    songs: deepClone(INITIAL_SONGS).map((s) => ({
      ...s,
      links: getSongLinks(s),
    })),
    scales: deepClone(INITIAL_SCALES),
    settings: deepClone(INITIAL_SETTINGS),
  };
}

function ensureInitialLeader(db: LocalMinistryDatabase): boolean {
  const existing = db.users.find((u) => u.username.toLowerCase() === 'matheus');
  if (existing) {
    let changed = false;
    if (existing.role !== 'lider') {
      existing.role = 'lider';
      changed = true;
    }
    if (existing.status !== 'ativo') {
      existing.status = 'ativo';
      changed = true;
    }
    if (!existing.passwordHash || !existing.passwordHash.includes(':')) {
      existing.passwordHash = hashPasswordLocal('91892873');
      changed = true;
    }
    return changed;
  }

  db.users.unshift(buildInitialLeader());
  return true;
}

function migrateAndSanitizeDb(rawDb: LocalMinistryDatabase): boolean {
  let changed = false;
  const userIds = new Set(rawDb.users.map((u) => u.id));
  const seenUserIdsOnPeople = new Set<string>();
  const validCategories = new Set<string>(FUNCTION_CATEGORIES);

  for (const fn of rawDb.functions) {
    const rawCat = fn.category as string;
    if (!validCategories.has(rawCat)) {
      fn.category = rawCat === 'Liderança' ? 'Voz' : 'Outro';
      changed = true;
    }
  }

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

  for (const song of rawDb.songs) {
    if (!Array.isArray(song.links)) {
      if (
        typeof song.linkUrl === 'string' &&
        song.linkUrl.trim() &&
        isSafeSongLinkUrl(song.linkUrl.trim())
      ) {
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

export function saveLocalDb(db: LocalMinistryDatabase): void {
  const storage = getStorage();
  if (!storage) return;
  storage.setItem(LOCAL_DB_STORAGE_KEY, JSON.stringify(db));
}

export function loadLocalDb(): LocalMinistryDatabase {
  const storage = getStorage();
  if (!storage) {
    const fresh = buildInitialSeededDatabase();
    migrateAndSanitizeDb(fresh);
    return fresh;
  }

  const raw = storage.getItem(LOCAL_DB_STORAGE_KEY);
  if (!raw) {
    const fresh = buildInitialSeededDatabase();
    migrateAndSanitizeDb(fresh);
    saveLocalDb(fresh);
    return fresh;
  }

  try {
    const parsed = JSON.parse(raw) as Partial<LocalMinistryDatabase>;
    const loaded: LocalMinistryDatabase = {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      people: Array.isArray(parsed.people) ? parsed.people : deepClone(INITIAL_PEOPLE),
      functions: Array.isArray(parsed.functions)
        ? parsed.functions
        : deepClone(INITIAL_FUNCTIONS),
      unavailabilities: Array.isArray(parsed.unavailabilities)
        ? parsed.unavailabilities
        : deepClone(INITIAL_UNAVAILABILITIES),
      songs: Array.isArray(parsed.songs) ? parsed.songs : deepClone(INITIAL_SONGS),
      scales: Array.isArray(parsed.scales) ? parsed.scales : deepClone(INITIAL_SCALES),
      settings: parsed.settings ?? deepClone(INITIAL_SETTINGS),
    };
    if (migrateAndSanitizeDb(loaded)) {
      saveLocalDb(loaded);
    }
    return loaded;
  } catch {
    const fresh = buildInitialSeededDatabase();
    migrateAndSanitizeDb(fresh);
    saveLocalDb(fresh);
    return fresh;
  }
}

function saveSession(userId: string): void {
  const storage = getStorage();
  if (!storage) return;
  const now = Date.now();
  const session: LocalSession = {
    userId,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };
  storage.setItem(LOCAL_SESSION_STORAGE_KEY, JSON.stringify(session));
}

function clearSession(): void {
  const storage = getStorage();
  if (!storage) return;
  storage.removeItem(LOCAL_SESSION_STORAGE_KEY);
}

function loadSession(): LocalSession | null {
  const storage = getStorage();
  if (!storage) return null;
  const raw = storage.getItem(LOCAL_SESSION_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<LocalSession>;
    if (
      typeof parsed.userId !== 'string' ||
      typeof parsed.expiresAt !== 'number' ||
      parsed.expiresAt <= Date.now()
    ) {
      clearSession();
      return null;
    }
    return parsed as LocalSession;
  } catch {
    clearSession();
    return null;
  }
}

export function getCurrentSessionUser(): UserAccount | null {
  const db = loadLocalDb();
  const session = loadSession();
  if (!session) return null;
  const user = db.users.find((u) => u.id === session.userId && u.status === 'ativo');
  if (!user) {
    clearSession();
    return null;
  }
  return toPublicUser(user);
}

function getLinkedPersonForUser(
  db: LocalMinistryDatabase,
  user: Pick<UserAccount, 'id' | 'personId'>
): Person | undefined {
  return (
    db.people.find((p) => p.userId === user.id) ||
    (user.personId
      ? db.people.find((p) => p.id === user.personId && (!p.userId || p.userId === user.id))
      : undefined)
  );
}

function isUserLinkedToAnyPerson(
  db: LocalMinistryDatabase,
  userId: string,
  excludePersonId?: string
): boolean {
  return db.people.some((p) => p.id !== excludePersonId && p.userId === userId);
}

export function computeScaleStatus(
  participants: ScaleParticipant[],
  songs: ScaleSongItem[]
): ScaleStatus {
  if (participants.length > 0 && songs.length > 0) return 'completa';
  if (participants.length > 0 || songs.length > 0) return 'em_montagem';
  return 'pendente';
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidUsername(username: string): boolean {
  return /^[a-zA-Z0-9._-]{3,32}$/.test(username);
}

function validateAndNormalizeSongLinks(
  body: Record<string, unknown> | undefined,
  existingSong?: Song
): { ok: boolean; error?: string; links?: SongLink[] } {
  const hasLinksProp =
    body !== undefined && Object.prototype.hasOwnProperty.call(body, 'links');
  const hasLegacyLinkProp =
    body !== undefined && Object.prototype.hasOwnProperty.call(body, 'linkUrl');

  if (hasLinksProp) {
    if (body.links === undefined || body.links === null) {
      return { ok: true, links: [] };
    }
    if (!Array.isArray(body.links)) {
      return { ok: false, error: 'Lista de links inválida.' };
    }
    const cleaned: SongLink[] = [];
    for (let i = 0; i < body.links.length; i += 1) {
      const rawItem = body.links[i];
      if (!rawItem || typeof rawItem !== 'object') {
        return { ok: false, error: 'Link inválido na lista.' };
      }
      const item = rawItem as { id?: unknown; type?: unknown; url?: unknown };
      const rawUrl = typeof item.url === 'string' ? item.url.trim() : '';
      if (!rawUrl) {
        continue;
      }
      if (!isSafeSongLinkUrl(rawUrl)) {
        return {
          ok: false,
          error: `URL inválida no link ${i + 1}. Informe um endereço começando com http:// ou https://.`,
        };
      }
      let linkType: SongLinkType = 'Outro';
      if (item.type !== undefined && item.type !== null && item.type !== '') {
        if (
          typeof item.type !== 'string' ||
          !SONG_LINK_TYPES.includes(item.type as SongLinkType)
        ) {
          return { ok: false, error: `Tipo de link inválido no link ${i + 1}.` };
        }
        linkType = item.type as SongLinkType;
      }
      const linkId =
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim()
          : `link-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`;
      cleaned.push({ id: linkId, type: linkType, url: rawUrl });
    }
    return { ok: true, links: cleaned };
  }

  if (hasLegacyLinkProp) {
    const rawLink = typeof body.linkUrl === 'string' ? body.linkUrl.trim() : '';
    if (!rawLink) {
      return { ok: true, links: [] };
    }
    if (!isSafeSongLinkUrl(rawLink)) {
      return {
        ok: false,
        error: 'URL inválida. Informe um endereço começando com http:// ou https://.',
      };
    }
    const rawType = body.linkType;
    const linkType: SongLinkType =
      typeof rawType === 'string' && SONG_LINK_TYPES.includes(rawType as SongLinkType)
        ? (rawType as SongLinkType)
        : 'Outro';
    return {
      ok: true,
      links: [{ id: `link-${Date.now()}-0`, type: linkType, url: rawLink }],
    };
  }

  if (existingSong) {
    return { ok: true, links: getSongLinks(existingSong) };
  }

  return { ok: true, links: [] };
}

function validateScaleParticipants(
  db: LocalMinistryDatabase,
  participants: unknown,
  scaleDate: string
): { ok: boolean; error?: string; cleaned?: ScaleParticipant[] } {
  if (!Array.isArray(participants)) {
    return { ok: false, error: 'Lista de participantes inválida.' };
  }
  const seenPeople = new Set<string>();
  const cleaned: ScaleParticipant[] = [];

  for (const raw of participants) {
    if (!raw || typeof raw !== 'object') {
      return { ok: false, error: 'Participante inválido.' };
    }
    const part = raw as Partial<ScaleParticipant>;
    if (typeof part.personId !== 'string' || !part.personId) {
      return { ok: false, error: 'Integrante inválido na escala.' };
    }
    if (seenPeople.has(part.personId)) {
      return {
        ok: false,
        error: 'O mesmo integrante não pode ser incluído duas vezes na escala.',
      };
    }
    seenPeople.add(part.personId);

    const person = db.people.find((p) => p.id === part.personId);
    if (!person) {
      return {
        ok: false,
        error: 'Integrante selecionado não existe no cadastro de músicos.',
      };
    }

    const unavailability = db.unavailabilities.find(
      (u) =>
        u.personId === part.personId &&
        scaleDate >= u.startDate &&
        scaleDate <= u.endDate
    );
    if (unavailability) {
      const [y, m, d] = scaleDate.split('-');
      const formattedDate = y && m && d ? `${d}/${m}/${y}` : scaleDate;
      const reasonSuffix = unavailability.reason ? ` (${unavailability.reason})` : '';
      return {
        ok: false,
        error: `O músico ${person.name} possui indisponibilidade registrada para ${formattedDate}${reasonSuffix} e não pode ser incluído na escala.`,
      };
    }

    const rawFnIds = Array.isArray(part.functionIds)
      ? Array.from(
          new Set(
            part.functionIds.filter(
              (id): id is string => typeof id === 'string' && id.length > 0
            )
          )
        )
      : [];

    if (rawFnIds.length === 0) {
      return { ok: false, error: `Selecione ao menos uma função para ${person.name}.` };
    }

    const personFnSet = new Set(person.functionIds);
    for (const fid of rawFnIds) {
      if (!db.functions.some((f) => f.id === fid)) {
        return { ok: false, error: 'Função selecionada não existe no sistema.' };
      }
      if (!personFnSet.has(fid)) {
        return {
          ok: false,
          error: `A função selecionada não está vinculada ao perfil de ${person.name}.`,
        };
      }
    }

    cleaned.push({
      id:
        typeof part.id === 'string' && part.id
          ? part.id
          : `sp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      personId: part.personId,
      functionIds: rawFnIds,
    });
  }

  return { ok: true, cleaned };
}

function getAuthenticatedStoredUser(
  db: LocalMinistryDatabase
): { ok: true; user: StoredUser } | { ok: false; error: string } {
  const session = loadSession();
  if (!session) {
    return { ok: false, error: 'Sessão expirada. Faça login novamente.' };
  }
  const user = db.users.find((u) => u.id === session.userId && u.status === 'ativo');
  if (!user) {
    clearSession();
    return { ok: false, error: 'Sessão inválida ou usuário inativo.' };
  }
  return { ok: true, user };
}

function requireLeaderActor(
  db: LocalMinistryDatabase
): { ok: true; user: StoredUser } | { ok: false; error: string } {
  const auth = getAuthenticatedStoredUser(db);
  if (!auth.ok) return auth;
  if (auth.user.role !== 'lider') {
    return { ok: false, error: 'Acesso permitido somente para o perfil de líder.' };
  }
  return auth;
}

function requireLinkedMemberOrLeaderActor(
  db: LocalMinistryDatabase
): { ok: true; user: StoredUser; linkedPerson?: Person } | { ok: false; error: string } {
  const auth = getAuthenticatedStoredUser(db);
  if (!auth.ok) return auth;
  if (auth.user.role === 'lider') {
    return { ok: true, user: auth.user };
  }
  const linkedPerson = getLinkedPersonForUser(db, auth.user);
  if (!linkedPerson) {
    return {
      ok: false,
      error: 'Usuários sem cadastro de músico possuem acesso somente para visualização.',
    };
  }
  return { ok: true, user: auth.user, linkedPerson };
}

// =========================================================================
// AUTH & SESSION
// =========================================================================

export function loginLocal(
  rawUsername: string,
  rawPassword: string
): StoreResult<{ user: UserAccount }> {
  const db = loadLocalDb();
  const username = rawUsername.trim().toLowerCase();
  const password = rawPassword;

  if (!username || !password) {
    return { ok: false, error: 'Informe seu username e senha.' };
  }

  const user = db.users.find((u) => u.username.toLowerCase() === username);
  if (!user || !verifyPasswordLocal(password, user.passwordHash)) {
    return { ok: false, error: 'Username ou senha inválidos.' };
  }

  if (user.status !== 'ativo') {
    return {
      ok: false,
      error: 'Este usuário está inativo. Procure o líder do ministério.',
    };
  }

  saveSession(user.id);
  return { ok: true, user: toPublicUser(user) };
}

export function logoutLocal(): void {
  clearSession();
}

export function completeFirstAccessPasswordLocal(
  newPassword: string,
  confirmPassword: string
): StoreResult<{ user: UserAccount }> {
  const db = loadLocalDb();
  const auth = getAuthenticatedStoredUser(db);
  if (!auth.ok) return auth;

  if (newPassword.length < 6) {
    return { ok: false, error: 'A nova senha deve ter pelo menos 6 caracteres.' };
  }
  if (newPassword !== confirmPassword) {
    return { ok: false, error: 'A nova senha e a confirmação não conferem.' };
  }
  if (newPassword === '123456' || verifyPasswordLocal(newPassword, auth.user.passwordHash)) {
    return {
      ok: false,
      error: 'Escolha uma nova senha diferente da senha inicial padrão.',
    };
  }

  auth.user.passwordHash = hashPasswordLocal(newPassword);
  auth.user.mustChangePassword = false;
  saveLocalDb(db);

  return { ok: true, user: toPublicUser(auth.user) };
}

export function changeOwnPasswordLocal(
  currentPassword: string,
  newPassword: string,
  confirmPassword: string
): StoreResult<{ user: UserAccount }> {
  const db = loadLocalDb();
  const auth = getAuthenticatedStoredUser(db);
  if (!auth.ok) return auth;

  if (!verifyPasswordLocal(currentPassword, auth.user.passwordHash)) {
    return { ok: false, error: 'Senha atual incorreta.' };
  }
  if (newPassword.length < 6) {
    return { ok: false, error: 'A nova senha deve ter pelo menos 6 caracteres.' };
  }
  if (newPassword !== confirmPassword) {
    return { ok: false, error: 'A nova senha e a confirmação não conferem.' };
  }
  if (currentPassword === newPassword) {
    return { ok: false, error: 'A nova senha deve ser diferente da senha atual.' };
  }

  auth.user.passwordHash = hashPasswordLocal(newPassword);
  auth.user.mustChangePassword = false;
  saveLocalDb(db);

  return { ok: true, user: toPublicUser(auth.user) };
}

// Local password recovery (no server/SMTP needed)
function loadResetMap(): Record<string, LocalPasswordResetEntry> {
  const storage = getStorage();
  if (!storage) return {};
  const raw = storage.getItem(LOCAL_RESET_STORAGE_KEY);
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, LocalPasswordResetEntry>;
  } catch {
    return {};
  }
}

function saveResetMap(map: Record<string, LocalPasswordResetEntry>): void {
  const storage = getStorage();
  if (!storage) return;
  storage.setItem(LOCAL_RESET_STORAGE_KEY, JSON.stringify(map));
}

function generateSixDigitCode(): string {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    globalThis.crypto.getRandomValues(arr);
    return String(100000 + (arr[0] % 900000));
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function requestPasswordResetLocal(
  rawEmail: string
): StoreResult<{
  message: string;
  generatedCode?: string;
  userName?: string;
  username?: string;
}> {
  const email = rawEmail.trim().toLowerCase();
  if (!isValidEmail(email)) {
    return { ok: false, error: 'Informe um e-mail válido.' };
  }

  const db = loadLocalDb();
  const user = db.users.find((u) => u.email.toLowerCase() === email && u.status === 'ativo');

  if (!user) {
    return {
      ok: true,
      message:
        'Se este e-mail estiver cadastrado no sistema, um código de verificação de 6 dígitos foi enviado para ele.',
    };
  }

  const code = generateSixDigitCode();
  const map = loadResetMap();
  map[email] = {
    userId: user.id,
    email,
    codeHash: sha256Hex(`reset:${email}:${code}`),
    expiresAt: Date.now() + RESET_CODE_TTL_MS,
    attempts: 0,
  };
  saveResetMap(map);

  return {
    ok: true,
    generatedCode: code,
    userName: user.name,
    username: user.username,
    message:
      'Se este e-mail estiver cadastrado no sistema, um código de verificação de 6 dígitos foi enviado para ele.',
  };
}

export function verifyResetCodeLocal(
  rawEmail: string,
  rawCode: string
): StoreResult<{ resetToken: string; message: string }> {
  const email = rawEmail.trim().toLowerCase();
  const code = rawCode.trim();
  if (!isValidEmail(email)) {
    return { ok: false, error: 'Informe um e-mail válido.' };
  }
  if (!/^\d{6}$/.test(code)) {
    return { ok: false, error: 'Informe o código de verificação de 6 dígitos.' };
  }

  const map = loadResetMap();
  const entry = map[email];
  if (!entry || entry.expiresAt <= Date.now()) {
    delete map[email];
    saveResetMap(map);
    return { ok: false, error: 'Código inválido ou expirado. Solicite um novo código.' };
  }

  if (entry.attempts >= MAX_RESET_ATTEMPTS) {
    delete map[email];
    saveResetMap(map);
    return {
      ok: false,
      error: 'Limite de tentativas atingido. Solicite um novo código de verificação.',
    };
  }

  const expectedHash = sha256Hex(`reset:${email}:${code}`);
  if (entry.codeHash !== expectedHash) {
    entry.attempts += 1;
    map[email] = entry;
    saveResetMap(map);
    return { ok: false, error: 'Código de verificação incorreto.' };
  }

  const resetToken = `${generateSalt()}${generateSalt()}`;
  entry.verifiedTicketHash = sha256Hex(`ticket:${email}:${resetToken}`);
  entry.verifiedExpiresAt = Date.now() + RESET_TICKET_TTL_MS;
  map[email] = entry;
  saveResetMap(map);

  return {
    ok: true,
    resetToken,
    message: 'Código confirmado! Agora escolha sua nova senha.',
  };
}

export function resetPasswordWithTokenLocal(
  rawEmail: string,
  resetToken: string,
  newPassword: string,
  confirmPassword: string
): StoreResult<{ message: string }> {
  const email = rawEmail.trim().toLowerCase();
  if (!email || !resetToken) {
    return {
      ok: false,
      error: 'Sessão de verificação expirada. Solicite um novo código.',
    };
  }
  if (newPassword.length < 6) {
    return { ok: false, error: 'A nova senha deve ter pelo menos 6 caracteres.' };
  }
  if (newPassword !== confirmPassword) {
    return { ok: false, error: 'A nova senha e a confirmação não conferem.' };
  }

  const map = loadResetMap();
  const entry = map[email];
  if (
    !entry ||
    !entry.verifiedTicketHash ||
    !entry.verifiedExpiresAt ||
    entry.verifiedExpiresAt <= Date.now()
  ) {
    delete map[email];
    saveResetMap(map);
    return {
      ok: false,
      error: 'Sessão de verificação expirada. Solicite um novo código.',
    };
  }

  if (entry.verifiedTicketHash !== sha256Hex(`ticket:${email}:${resetToken}`)) {
    return { ok: false, error: 'Token de verificação inválido.' };
  }

  const db = loadLocalDb();
  const user = db.users.find((u) => u.id === entry.userId && u.status === 'ativo');
  if (!user) {
    delete map[email];
    saveResetMap(map);
    return { ok: false, error: 'Conta não encontrada ou inativa.' };
  }

  user.passwordHash = hashPasswordLocal(newPassword);
  user.mustChangePassword = false;
  saveLocalDb(db);

  delete map[email];
  saveResetMap(map);

  return {
    ok: true,
    message: 'Senha redefinida com sucesso! Agora você pode entrar com sua nova senha.',
  };
}

// =========================================================================
// MINISTRY STATE (ROLE-SCOPED)
// =========================================================================

export function getMinistryStateLocal(user: UserAccount): MinistryStatePayload {
  const db = loadLocalDb();
  if (user.role === 'lider') {
    return {
      people: deepClone(db.people),
      functions: deepClone(db.functions),
      unavailabilities: deepClone(db.unavailabilities),
      songs: deepClone(db.songs),
      scales: deepClone(db.scales),
      settings: deepClone(db.settings),
      users: db.users.map(toPublicUser),
    };
  }

  const linkedPerson = getLinkedPersonForUser(db, user);
  const minimalPeople: Person[] = db.people.map((p) => ({
    id: p.id,
    userId: linkedPerson && p.id === linkedPerson.id ? user.id : undefined,
    name: p.name,
    phone: '',
    email: '',
    functionIds: [...p.functionIds],
    status: p.status,
  }));
  const ownUnavailabilities = linkedPerson
    ? deepClone(db.unavailabilities.filter((u) => u.personId === linkedPerson.id))
    : [];

  return {
    people: minimalPeople,
    functions: deepClone(db.functions),
    unavailabilities: ownUnavailabilities,
    songs: deepClone(db.songs),
    scales: deepClone(db.scales),
    settings: {
      churchName: db.settings.churchName,
      ministryName: db.settings.ministryName,
      leaderName: db.settings.leaderName,
      leaderPhone: '',
    },
    users: [],
  };
}

// =========================================================================
// USERS ADMINISTRATION (LÍDER ONLY)
// =========================================================================

export function addUserLocal(data: {
  name: string;
  username: string;
  email: string;
  phone: string;
}): StoreResult<{ user: UserAccount; people: Person[] }> {
  const db = loadLocalDb();
  const auth = requireLeaderActor(db);
  if (!auth.ok) return auth;

  const name = data.name.trim();
  const username = data.username.trim().toLowerCase();
  const email = data.email.trim().toLowerCase();
  const rawPhone = data.phone.trim();
  const phone = normalizePhoneDigits(rawPhone);

  if (!name || name.length < 2) {
    return { ok: false, error: 'Informe o nome completo do usuário.' };
  }
  if (!isValidUsername(username)) {
    return {
      ok: false,
      error: 'Username deve ter entre 3 e 32 caracteres (letras, números, ".", "_" ou "-").',
    };
  }
  if (!isValidEmail(email)) {
    return { ok: false, error: 'Informe um e-mail válido.' };
  }
  if (!isValidBrPhone(rawPhone)) {
    return {
      ok: false,
      error: 'Informe um telefone válido com DDD no formato (XX) XXXXX-XXXX ou (XX) XXXX-XXXX.',
    };
  }

  if (db.users.some((u) => u.username.toLowerCase() === username)) {
    return { ok: false, error: 'Já existe um usuário cadastrado com este username.' };
  }
  if (db.users.some((u) => u.email.toLowerCase() === email)) {
    return { ok: false, error: 'Já existe um usuário cadastrado com este e-mail.' };
  }

  const newUser: StoredUser = {
    id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    name,
    username,
    email,
    phone,
    role: 'membro',
    status: 'ativo',
    mustChangePassword: true,
    personId: undefined,
    createdAt: new Date().toISOString(),
    passwordHash: hashPasswordLocal('123456'),
  };

  db.users.unshift(newUser);
  saveLocalDb(db);

  return { ok: true, user: toPublicUser(newUser), people: deepClone(db.people) };
}

export function updateUserLocal(
  id: string,
  data: { name: string; username: string; email: string; phone: string }
): StoreResult<{ user: UserAccount; people: Person[] }> {
  const db = loadLocalDb();
  const auth = requireLeaderActor(db);
  if (!auth.ok) return auth;

  const user = db.users.find((u) => u.id === id);
  if (!user) {
    return { ok: false, error: 'Usuário não encontrado.' };
  }

  const name = data.name.trim();
  const username = data.username.trim().toLowerCase();
  const email = data.email.trim().toLowerCase();
  const rawPhone = (data.phone ?? user.phone ?? '').trim();
  const phone = normalizePhoneDigits(rawPhone);

  if (!name || name.length < 2) {
    return { ok: false, error: 'Informe o nome completo.' };
  }
  if (!isValidUsername(username)) {
    return {
      ok: false,
      error: 'Username inválido (3 a 32 caracteres: letras, números, ".", "_" ou "-").',
    };
  }
  if (!isValidEmail(email)) {
    return { ok: false, error: 'Informe um e-mail válido.' };
  }
  if (!isValidBrPhone(rawPhone)) {
    return {
      ok: false,
      error: 'Informe um telefone válido com DDD no formato (XX) XXXXX-XXXX ou (XX) XXXX-XXXX.',
    };
  }

  if (db.users.some((u) => u.id !== id && u.username.toLowerCase() === username)) {
    return { ok: false, error: 'Já existe outro usuário com este username.' };
  }
  if (db.users.some((u) => u.id !== id && u.email.toLowerCase() === email)) {
    return { ok: false, error: 'Já existe outro usuário com este e-mail.' };
  }

  user.name = name;
  user.username = username;
  user.email = email;
  user.phone = phone;

  const linkedPerson = db.people.find(
    (p) => p.userId === user.id || (user.personId && p.id === user.personId)
  );
  if (linkedPerson) {
    linkedPerson.name = name;
    linkedPerson.email = email;
    linkedPerson.phone = phone;
  }

  saveLocalDb(db);
  return { ok: true, user: toPublicUser(user), people: deepClone(db.people) };
}

export function toggleUserStatusLocal(
  id: string
): StoreResult<{ user: UserAccount; people: Person[] }> {
  const db = loadLocalDb();
  const auth = requireLeaderActor(db);
  if (!auth.ok) return auth;

  const user = db.users.find((u) => u.id === id);
  if (!user) {
    return { ok: false, error: 'Usuário não encontrado.' };
  }
  if (user.id === auth.user.id) {
    return { ok: false, error: 'Você não pode inativar sua própria conta.' };
  }

  const nextStatus = user.status === 'ativo' ? 'inativo' : 'ativo';
  if (nextStatus === 'inativo' && user.role === 'lider') {
    const otherActiveLeaders = db.users.filter(
      (u) => u.id !== user.id && u.role === 'lider' && u.status === 'ativo'
    );
    if (otherActiveLeaders.length === 0) {
      return {
        ok: false,
        error: 'Não é possível inativar o único líder ativo do sistema.',
      };
    }
  }

  user.status = nextStatus;
  saveLocalDb(db);
  return { ok: true, user: toPublicUser(user), people: deepClone(db.people) };
}

export function changeUserRoleLocal(
  id: string,
  nextRole: UserRole
): StoreResult<{ user: UserAccount; people: Person[] }> {
  const db = loadLocalDb();
  const auth = requireLeaderActor(db);
  if (!auth.ok) return auth;

  const user = db.users.find((u) => u.id === id);
  if (!user) {
    return { ok: false, error: 'Usuário não encontrado.' };
  }
  if (user.id === auth.user.id) {
    return { ok: false, error: 'Você não pode alterar seu próprio nível de acesso.' };
  }
  if (nextRole !== 'lider' && nextRole !== 'membro') {
    return { ok: false, error: 'Perfil de acesso inválido.' };
  }

  if (user.role === 'lider' && nextRole === 'membro') {
    const otherActiveLeaders = db.users.filter(
      (u) => u.id !== user.id && u.role === 'lider' && u.status === 'ativo'
    );
    if (otherActiveLeaders.length === 0) {
      return {
        ok: false,
        error:
          'Não é possível rebaixar este usuário porque o sistema precisa manter ao menos um líder ativo.',
      };
    }
  }

  user.role = nextRole;
  saveLocalDb(db);
  return { ok: true, user: toPublicUser(user), people: deepClone(db.people) };
}

// =========================================================================
// PEOPLE / MUSICIANS
// =========================================================================

export function addPersonLocal(data: {
  userId: string;
  functionIds: string[];
  notes?: string;
}): StoreResult<{ person: Person; people: Person[]; users: UserAccount[] }> {
  const db = loadLocalDb();
  const auth = requireLeaderActor(db);
  if (!auth.ok) return auth;

  const userId = (data.userId || '').trim();
  const notes = data.notes?.trim() || undefined;
  const functionIds = Array.from(
    new Set(
      (data.functionIds || []).filter(
        (fid) => typeof fid === 'string' && db.functions.some((f) => f.id === fid)
      )
    )
  );

  if (!userId) {
    return {
      ok: false,
      error: 'Selecione um usuário cadastrado para vincular ao músico.',
    };
  }

  const linkedUser = db.users.find((u) => u.id === userId);
  if (!linkedUser) {
    return {
      ok: false,
      error: 'O usuário selecionado não foi encontrado no sistema.',
    };
  }
  if (linkedUser.status !== 'ativo') {
    return {
      ok: false,
      error: 'Apenas usuários ativos podem ser vinculados ao cadastro de músicos.',
    };
  }
  if (isUserLinkedToAnyPerson(db, userId)) {
    return {
      ok: false,
      error: `O usuário "${linkedUser.name}" já possui um cadastro de músico vinculado.`,
    };
  }
  if (functionIds.length === 0) {
    return { ok: false, error: 'Selecione ao menos uma função para o músico.' };
  }

  const newPerson: Person = {
    id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    userId: linkedUser.id,
    name: linkedUser.name,
    phone: linkedUser.phone || '',
    email: linkedUser.email,
    functionIds,
    status: 'ativo',
    notes,
  };

  db.people.unshift(newPerson);
  linkedUser.personId = newPerson.id;
  saveLocalDb(db);

  return {
    ok: true,
    person: deepClone(newPerson),
    people: deepClone(db.people),
    users: db.users.map(toPublicUser),
  };
}

export function updatePersonLocal(
  id: string,
  data: { userId?: string; functionIds: string[]; notes?: string }
): StoreResult<{ person: Person; people: Person[]; users: UserAccount[] }> {
  const db = loadLocalDb();
  const auth = requireLeaderActor(db);
  if (!auth.ok) return auth;

  const idx = db.people.findIndex((p) => p.id === id);
  if (idx === -1) {
    return { ok: false, error: 'Músico não encontrado.' };
  }

  const existing = db.people[idx];
  const requestedUserId =
    typeof data.userId === 'string' ? data.userId.trim() : existing.userId || '';
  const notes =
    data.notes !== undefined
      ? typeof data.notes === 'string'
        ? data.notes.trim() || undefined
        : undefined
      : existing.notes;
  const functionIds = Array.isArray(data.functionIds)
    ? Array.from(
        new Set(
          data.functionIds.filter(
            (fid) => typeof fid === 'string' && db.functions.some((f) => f.id === fid)
          )
        )
      )
    : existing.functionIds;

  if (functionIds.length === 0) {
    return { ok: false, error: 'Selecione ao menos uma função para o músico.' };
  }

  let nextName = existing.name;
  let nextPhone = existing.phone;
  let nextEmail = existing.email;
  let nextUserId = existing.userId;

  if (requestedUserId) {
    const targetUser = db.users.find((u) => u.id === requestedUserId);
    if (!targetUser) {
      return {
        ok: false,
        error: 'O usuário selecionado não foi encontrado no sistema.',
      };
    }
    if (isUserLinkedToAnyPerson(db, requestedUserId, id)) {
      return {
        ok: false,
        error: `O usuário "${targetUser.name}" já está vinculado a outro cadastro de músico.`,
      };
    }

    if (existing.userId && existing.userId !== requestedUserId) {
      const previousUser = db.users.find((u) => u.id === existing.userId);
      if (previousUser && previousUser.personId === id) {
        previousUser.personId = undefined;
      }
    }
    targetUser.personId = id;
    nextUserId = targetUser.id;
    nextName = targetUser.name;
    nextPhone = targetUser.phone || '';
    nextEmail = targetUser.email;
  } else if (existing.userId) {
    return {
      ok: false,
      error: 'O músico deve permanecer vinculado a um usuário existente.',
    };
  }

  db.people[idx] = {
    ...existing,
    userId: nextUserId,
    name: nextName,
    phone: nextPhone,
    email: nextEmail,
    functionIds,
    notes,
  };

  saveLocalDb(db);
  return {
    ok: true,
    person: deepClone(db.people[idx]),
    people: deepClone(db.people),
    users: db.users.map(toPublicUser),
  };
}

export function deletePersonLocal(id: string): StoreResult<{
  people: Person[];
  unavailabilities: Unavailability[];
  scales: Scale[];
  users: UserAccount[];
  snapshot: PersonDeleteSnapshot;
}> {
  const db = loadLocalDb();
  const auth = requireLeaderActor(db);
  if (!auth.ok) return auth;

  const personIndex = db.people.findIndex((p) => p.id === id);
  if (personIndex === -1) {
    return { ok: false, error: 'Músico não encontrado.' };
  }

  const deletedPerson = deepClone(db.people[personIndex]);
  const deletedUnavails = deepClone(db.unavailabilities.filter((u) => u.personId === id));
  const affectedScales = db.scales
    .filter((sc) => sc.participants.some((part) => part.personId === id))
    .map((sc) => ({
      scaleId: sc.id,
      removedParticipants: deepClone(
        sc.participants.filter((part) => part.personId === id)
      ),
    }));

  db.people.splice(personIndex, 1);
  db.unavailabilities = db.unavailabilities.filter((u) => u.personId !== id);
  db.scales = db.scales.map((sc) => {
    if (!sc.participants.some((part) => part.personId === id)) return sc;
    const nextParticipants = sc.participants.filter((part) => part.personId !== id);
    return {
      ...sc,
      participants: nextParticipants,
      status: computeScaleStatus(nextParticipants, sc.songs),
    };
  });

  let previousUserRole: UserRole | undefined;
  for (const user of db.users) {
    if (user.id === deletedPerson.userId || user.personId === id) {
      user.personId = undefined;
      if (user.role === 'lider') {
        const otherActiveLeaders = db.users.filter(
          (other) => other.id !== user.id && other.role === 'lider' && other.status === 'ativo'
        );
        if (otherActiveLeaders.length > 0) {
          previousUserRole = user.role;
          user.role = 'membro';
        }
      }
    }
  }

  saveLocalDb(db);
  return {
    ok: true,
    people: deepClone(db.people),
    unavailabilities: deepClone(db.unavailabilities),
    scales: deepClone(db.scales),
    users: db.users.map(toPublicUser),
    snapshot: {
      personIndex,
      deletedPerson,
      deletedUnavails,
      affectedScales,
      previousUserRole,
    },
  };
}

export function restorePersonLocal(snapshot: PersonDeleteSnapshot): StoreResult<{
  people: Person[];
  unavailabilities: Unavailability[];
  scales: Scale[];
  users: UserAccount[];
}> {
  const db = loadLocalDb();
  const auth = requireLeaderActor(db);
  if (!auth.ok) return auth;

  const { personIndex, deletedPerson, deletedUnavails, affectedScales, previousUserRole } =
    snapshot;
  if (!deletedPerson || typeof deletedPerson.id !== 'string') {
    return { ok: false, error: 'Dados inválidos para restauração.' };
  }

  if (
    deletedPerson.userId &&
    isUserLinkedToAnyPerson(db, deletedPerson.userId, deletedPerson.id)
  ) {
    return {
      ok: false,
      error:
        'Não é possível restaurar porque o usuário vinculado já foi associado a outro músico.',
    };
  }

  if (!db.people.some((p) => p.id === deletedPerson.id)) {
    const idx = Math.max(0, Math.min(personIndex, db.people.length));
    db.people.splice(idx, 0, deepClone(deletedPerson));
    if (deletedPerson.userId) {
      const linkedUser = db.users.find((u) => u.id === deletedPerson.userId);
      if (linkedUser) {
        linkedUser.personId = deletedPerson.id;
        if (previousUserRole === 'lider' || previousUserRole === 'membro') {
          linkedUser.role = previousUserRole;
        }
      }
    }
  }

  if (Array.isArray(deletedUnavails)) {
    const existingIds = new Set(db.unavailabilities.map((u) => u.id));
    for (const u of deletedUnavails) {
      if (u && typeof u.id === 'string' && !existingIds.has(u.id)) {
        db.unavailabilities.unshift(deepClone(u));
      }
    }
  }

  if (Array.isArray(affectedScales)) {
    db.scales = db.scales.map((sc) => {
      const match = affectedScales.find((a) => a.scaleId === sc.id);
      if (!match || !Array.isArray(match.removedParticipants)) return sc;
      const existingPartIds = new Set(sc.participants.map((p) => p.id));
      const restored = match.removedParticipants.filter(
        (p) => p && !existingPartIds.has(p.id)
      );
      if (restored.length === 0) return sc;
      const nextParticipants = [...sc.participants, ...deepClone(restored)];
      return {
        ...sc,
        participants: nextParticipants,
        status: computeScaleStatus(nextParticipants, sc.songs),
      };
    });
  }

  saveLocalDb(db);
  return {
    ok: true,
    people: deepClone(db.people),
    unavailabilities: deepClone(db.unavailabilities),
    scales: deepClone(db.scales),
    users: db.users.map(toPublicUser),
  };
}

// =========================================================================
// FUNCTIONS
// =========================================================================

export function addFunctionLocal(
  data: Omit<MinistryFunction, 'id'>
): StoreResult<{ fn: MinistryFunction; functions: MinistryFunction[] }> {
  const db = loadLocalDb();
  const auth = requireLeaderActor(db);
  if (!auth.ok) return auth;

  const name = (data.name || '').trim();
  const category = data.category || 'Outro';
  const description = data.description?.trim() || undefined;

  if (!name) {
    return { ok: false, error: 'Nome da função é obrigatório.' };
  }
  if (!FUNCTION_CATEGORIES.includes(category as FunctionCategory)) {
    return { ok: false, error: 'Categoria de função inválida.' };
  }

  const newFn: MinistryFunction = {
    id: `func-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    name,
    category: category as FunctionCategory,
    description,
  };

  db.functions.push(newFn);
  saveLocalDb(db);

  return {
    ok: true,
    fn: deepClone(newFn),
    functions: deepClone(db.functions),
  };
}

export function updateFunctionLocal(
  id: string,
  data: Partial<MinistryFunction>
): StoreResult<{ fn: MinistryFunction; functions: MinistryFunction[] }> {
  const db = loadLocalDb();
  const auth = requireLeaderActor(db);
  if (!auth.ok) return auth;

  const idx = db.functions.findIndex((f) => f.id === id);
  if (idx === -1) {
    return { ok: false, error: 'Função não encontrada.' };
  }

  const existing = db.functions[idx];
  const name = typeof data.name === 'string' ? data.name.trim() : existing.name;
  const category = data.category ?? existing.category;
  const description =
    data.description !== undefined
      ? typeof data.description === 'string'
        ? data.description.trim() || undefined
        : undefined
      : existing.description;

  if (!name) {
    return { ok: false, error: 'Nome da função é obrigatório.' };
  }
  if (!FUNCTION_CATEGORIES.includes(category as FunctionCategory)) {
    return { ok: false, error: 'Categoria de função inválida.' };
  }

  db.functions[idx] = {
    ...existing,
    name,
    category: category as FunctionCategory,
    description,
  };

  saveLocalDb(db);
  return {
    ok: true,
    fn: deepClone(db.functions[idx]),
    functions: deepClone(db.functions),
  };
}

export function deleteFunctionLocal(id: string): StoreResult<{
  functions: MinistryFunction[];
  people: Person[];
  scales: Scale[];
  snapshot: FunctionDeleteSnapshot;
}> {
  const db = loadLocalDb();
  const auth = requireLeaderActor(db);
  if (!auth.ok) return auth;

  const funcIndex = db.functions.findIndex((f) => f.id === id);
  if (funcIndex === -1) {
    return { ok: false, error: 'Função não encontrada.' };
  }

  const deletedFunc = deepClone(db.functions[funcIndex]);
  const affectedPersonIds = db.people
    .filter((p) => p.functionIds.includes(id))
    .map((p) => p.id);

  const affectedScaleParticipants: { scaleId: string; participantId: string }[] = [];
  db.scales.forEach((sc) => {
    sc.participants.forEach((part) => {
      if (part.functionIds.includes(id)) {
        affectedScaleParticipants.push({ scaleId: sc.id, participantId: part.id });
      }
    });
  });

  db.functions.splice(funcIndex, 1);
  db.people = db.people.map((p) =>
    p.functionIds.includes(id)
      ? { ...p, functionIds: p.functionIds.filter((fId) => fId !== id) }
      : p
  );
  db.scales = db.scales.map((sc) => ({
    ...sc,
    participants: sc.participants.map((part) =>
      part.functionIds.includes(id)
        ? { ...part, functionIds: part.functionIds.filter((fId) => fId !== id) }
        : part
    ),
  }));

  saveLocalDb(db);
  return {
    ok: true,
    functions: deepClone(db.functions),
    people: deepClone(db.people),
    scales: deepClone(db.scales),
    snapshot: {
      funcIndex,
      deletedFunc,
      affectedPersonIds,
      affectedScaleParticipants,
    },
  };
}

export function restoreFunctionLocal(snapshot: FunctionDeleteSnapshot): StoreResult<{
  functions: MinistryFunction[];
  people: Person[];
  scales: Scale[];
}> {
  const db = loadLocalDb();
  const auth = requireLeaderActor(db);
  if (!auth.ok) return auth;

  const { funcIndex, deletedFunc, affectedPersonIds, affectedScaleParticipants } =
    snapshot;
  if (!deletedFunc || typeof deletedFunc.id !== 'string') {
    return { ok: false, error: 'Dados inválidos para restauração.' };
  }

  if (!db.functions.some((f) => f.id === deletedFunc.id)) {
    const idx = Math.max(0, Math.min(funcIndex, db.functions.length));
    db.functions.splice(idx, 0, deepClone(deletedFunc));
  }

  if (Array.isArray(affectedPersonIds)) {
    const pSet = new Set(affectedPersonIds);
    db.people = db.people.map((p) =>
      pSet.has(p.id) && !p.functionIds.includes(deletedFunc.id)
        ? { ...p, functionIds: [...p.functionIds, deletedFunc.id] }
        : p
    );
  }

  if (Array.isArray(affectedScaleParticipants)) {
    db.scales = db.scales.map((sc) => {
      const partIds = new Set(
        affectedScaleParticipants
          .filter((a) => a.scaleId === sc.id)
          .map((a) => a.participantId)
      );
      if (partIds.size === 0) return sc;
      return {
        ...sc,
        participants: sc.participants.map((part) =>
          partIds.has(part.id) && !part.functionIds.includes(deletedFunc.id)
            ? { ...part, functionIds: [...part.functionIds, deletedFunc.id] }
            : part
        ),
      };
    });
  }

  saveLocalDb(db);
  return {
    ok: true,
    functions: deepClone(db.functions),
    people: deepClone(db.people),
    scales: deepClone(db.scales),
  };
}

// =========================================================================
// UNAVAILABILITIES
// =========================================================================

export function addUnavailabilityLocal(
  data: Omit<Unavailability, 'id'>
): StoreResult<{ item: Unavailability; unavailabilities: Unavailability[] }> {
  const db = loadLocalDb();
  const auth = requireLinkedMemberOrLeaderActor(db);
  if (!auth.ok) return auth;

  const memberPersonId = auth.linkedPerson?.id;
  const requestedPersonId = data.personId || '';
  const targetPersonId =
    auth.user.role === 'lider' ? requestedPersonId : memberPersonId || '';

  if (
    auth.user.role === 'membro' &&
    requestedPersonId &&
    requestedPersonId !== memberPersonId
  ) {
    return {
      ok: false,
      error: 'Membros só podem registrar indisponibilidade para si mesmos.',
    };
  }
  if (!targetPersonId || !db.people.some((p) => p.id === targetPersonId)) {
    return { ok: false, error: 'Integrante inválido.' };
  }

  const type = data.type === 'periodo' ? 'periodo' : 'dia_unico';
  const startDate = data.startDate || '';
  const endDate = type === 'dia_unico' ? startDate : data.endDate || '';
  const reason = data.reason?.trim() || undefined;

  const todayStr = getTodayDateStr();
  if (!startDate || startDate < todayStr || !endDate || endDate < todayStr) {
    return {
      ok: false,
      error: 'Não é possível cadastrar indisponibilidade em datas que já passaram.',
    };
  }
  if (endDate < startDate) {
    return {
      ok: false,
      error: 'A data final não pode ser anterior à data inicial.',
    };
  }

  const newItem: Unavailability = {
    id: `unav-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    personId: targetPersonId,
    type,
    startDate,
    endDate,
    reason,
  };

  db.unavailabilities.unshift(newItem);
  saveLocalDb(db);

  const visible =
    auth.user.role === 'lider'
      ? db.unavailabilities
      : db.unavailabilities.filter((u) => u.personId === memberPersonId);

  return {
    ok: true,
    item: deepClone(newItem),
    unavailabilities: deepClone(visible),
  };
}

export function updateUnavailabilityLocal(
  id: string,
  data: Partial<Unavailability>
): StoreResult<{ item: Unavailability; unavailabilities: Unavailability[] }> {
  const db = loadLocalDb();
  const auth = requireLinkedMemberOrLeaderActor(db);
  if (!auth.ok) return auth;

  const memberPersonId = auth.linkedPerson?.id;
  const idx = db.unavailabilities.findIndex((u) => u.id === id);
  if (idx === -1) {
    return { ok: false, error: 'Registro não encontrado.' };
  }

  const existing = db.unavailabilities[idx];
  if (
    auth.user.role === 'membro' &&
    (!memberPersonId || existing.personId !== memberPersonId)
  ) {
    return {
      ok: false,
      error: 'Você não tem permissão para alterar indisponibilidades de outros integrantes.',
    };
  }

  const requestedPersonId = data.personId ?? existing.personId;
  if (auth.user.role === 'membro' && requestedPersonId !== memberPersonId) {
    return {
      ok: false,
      error: 'Membros não podem alterar o integrante da indisponibilidade.',
    };
  }

  const mergedType =
    data.type === 'periodo'
      ? 'periodo'
      : data.type === 'dia_unico'
      ? 'dia_unico'
      : existing.type;
  const mergedStart = data.startDate ?? existing.startDate;
  const rawEnd = data.endDate ?? existing.endDate;
  const mergedEnd = mergedType === 'dia_unico' ? mergedStart : rawEnd;
  const reason =
    data.reason !== undefined
      ? typeof data.reason === 'string'
        ? data.reason.trim() || undefined
        : undefined
      : existing.reason;

  const todayStr = getTodayDateStr();
  if (!mergedStart || mergedStart < todayStr || !mergedEnd || mergedEnd < todayStr) {
    return {
      ok: false,
      error: 'Não é possível salvar indisponibilidade em datas que já passaram.',
    };
  }
  if (mergedEnd < mergedStart) {
    return {
      ok: false,
      error: 'A data final não pode ser anterior à data inicial.',
    };
  }

  db.unavailabilities[idx] = {
    ...existing,
    personId: auth.user.role === 'lider' ? requestedPersonId : memberPersonId!,
    type: mergedType,
    startDate: mergedStart,
    endDate: mergedEnd,
    reason,
  };

  saveLocalDb(db);
  const visible =
    auth.user.role === 'lider'
      ? db.unavailabilities
      : db.unavailabilities.filter((u) => u.personId === memberPersonId);

  return {
    ok: true,
    item: deepClone(db.unavailabilities[idx]),
    unavailabilities: deepClone(visible),
  };
}

export function deleteUnavailabilityLocal(id: string): StoreResult<{
  unavailabilities: Unavailability[];
  snapshot: UnavailabilityDeleteSnapshot;
}> {
  const db = loadLocalDb();
  const auth = requireLinkedMemberOrLeaderActor(db);
  if (!auth.ok) return auth;

  const memberPersonId = auth.linkedPerson?.id;
  const idx = db.unavailabilities.findIndex((u) => u.id === id);
  if (idx === -1) {
    return { ok: false, error: 'Registro não encontrado.' };
  }
  const existing = deepClone(db.unavailabilities[idx]);
  if (
    auth.user.role === 'membro' &&
    (!memberPersonId || existing.personId !== memberPersonId)
  ) {
    return {
      ok: false,
      error: 'Você não tem permissão para remover indisponibilidades de outros integrantes.',
    };
  }

  db.unavailabilities.splice(idx, 1);
  saveLocalDb(db);

  const visible =
    auth.user.role === 'lider'
      ? db.unavailabilities
      : db.unavailabilities.filter((u) => u.personId === memberPersonId);

  return {
    ok: true,
    unavailabilities: deepClone(visible),
    snapshot: { idx, deletedItem: existing },
  };
}

export function restoreUnavailabilityLocal(
  snapshot: UnavailabilityDeleteSnapshot
): StoreResult<{ unavailabilities: Unavailability[] }> {
  const db = loadLocalDb();
  const auth = requireLinkedMemberOrLeaderActor(db);
  if (!auth.ok) return auth;

  const memberPersonId = auth.linkedPerson?.id;
  const { idx, deletedItem } = snapshot;
  if (
    !deletedItem ||
    typeof deletedItem.id !== 'string' ||
    typeof deletedItem.personId !== 'string'
  ) {
    return { ok: false, error: 'Dados inválidos para restauração.' };
  }
  if (
    auth.user.role === 'membro' &&
    (!memberPersonId || deletedItem.personId !== memberPersonId)
  ) {
    return {
      ok: false,
      error: 'Sem permissão para restaurar indisponibilidade de outro integrante.',
    };
  }

  if (!db.unavailabilities.some((u) => u.id === deletedItem.id)) {
    const insertAt = Math.max(0, Math.min(idx, db.unavailabilities.length));
    db.unavailabilities.splice(insertAt, 0, deepClone(deletedItem));
  }

  saveLocalDb(db);
  const visible =
    auth.user.role === 'lider'
      ? db.unavailabilities
      : db.unavailabilities.filter((u) => u.personId === memberPersonId);

  return { ok: true, unavailabilities: deepClone(visible) };
}

// =========================================================================
// SONGS
// =========================================================================

export function addSongLocal(
  data: Omit<Song, 'id'>
): StoreResult<{ song: Song; songs: Song[] }> {
  const db = loadLocalDb();
  const auth = requireLinkedMemberOrLeaderActor(db);
  if (!auth.ok) return auth;

  const title = (data.title || '').trim();
  const artist = (data.artist || '').trim();
  const originalKey = (data.originalKey || '').trim() || 'C';
  const churchKey = (data.churchKey || '').trim() || originalKey;
  const bpm = typeof data.bpm === 'number' && !Number.isNaN(data.bpm) ? data.bpm : undefined;
  const status = ['conhecida', 'nova', 'precisa_ensaio'].includes(data.status)
    ? data.status
    : 'conhecida';
  const chords = data.chords?.trim() || undefined;
  const lyrics = data.lyrics?.trim() || undefined;
  const notes = data.notes?.trim() || undefined;

  if (!title || !artist) {
    return { ok: false, error: 'Nome da música e artista são obrigatórios.' };
  }

  const linksCheck = validateAndNormalizeSongLinks(
    data as unknown as Record<string, unknown>
  );
  if (!linksCheck.ok || !linksCheck.links) {
    return { ok: false, error: linksCheck.error || 'Links inválidos.' };
  }
  const links = linksCheck.links;

  const newSong: Song = {
    id: `song-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    title,
    artist,
    originalKey,
    churchKey,
    bpm,
    links,
    linkUrl: links[0]?.url,
    linkType: links[0]?.type,
    status,
    chords,
    lyrics,
    notes,
  };

  db.songs.unshift(newSong);
  saveLocalDb(db);

  return {
    ok: true,
    song: deepClone(newSong),
    songs: deepClone(db.songs),
  };
}

export function updateSongLocal(
  id: string,
  data: Partial<Song>
): StoreResult<{ song: Song; songs: Song[] }> {
  const db = loadLocalDb();
  const auth = requireLinkedMemberOrLeaderActor(db);
  if (!auth.ok) return auth;

  const idx = db.songs.findIndex((s) => s.id === id);
  if (idx === -1) {
    return { ok: false, error: 'Música não encontrada.' };
  }

  const existing = db.songs[idx];
  const title = typeof data.title === 'string' ? data.title.trim() : existing.title;
  const artist = typeof data.artist === 'string' ? data.artist.trim() : existing.artist;
  if (!title || !artist) {
    return { ok: false, error: 'Nome da música e artista são obrigatórios.' };
  }

  const linksCheck = validateAndNormalizeSongLinks(
    data as unknown as Record<string, unknown>,
    existing
  );
  if (!linksCheck.ok || !linksCheck.links) {
    return { ok: false, error: linksCheck.error || 'Links inválidos.' };
  }
  const links = linksCheck.links;

  db.songs[idx] = {
    ...existing,
    title,
    artist,
    originalKey:
      typeof data.originalKey === 'string'
        ? data.originalKey.trim() || 'C'
        : existing.originalKey,
    churchKey:
      typeof data.churchKey === 'string'
        ? data.churchKey.trim() || 'C'
        : existing.churchKey,
    bpm:
      data.bpm !== undefined
        ? typeof data.bpm === 'number' && !Number.isNaN(data.bpm)
          ? data.bpm
          : undefined
        : existing.bpm,
    links,
    linkUrl: links[0]?.url,
    linkType: links[0]?.type,
    status:
      data.status && ['conhecida', 'nova', 'precisa_ensaio'].includes(data.status)
        ? data.status
        : existing.status,
    chords:
      data.chords !== undefined
        ? typeof data.chords === 'string'
          ? data.chords.trim() || undefined
          : undefined
        : existing.chords,
    lyrics:
      data.lyrics !== undefined
        ? typeof data.lyrics === 'string'
          ? data.lyrics.trim() || undefined
          : undefined
        : existing.lyrics,
    notes:
      data.notes !== undefined
        ? typeof data.notes === 'string'
          ? data.notes.trim() || undefined
          : undefined
        : existing.notes,
  };

  saveLocalDb(db);
  return {
    ok: true,
    song: deepClone(db.songs[idx]),
    songs: deepClone(db.songs),
  };
}

export function deleteSongLocal(id: string): StoreResult<{
  songs: Song[];
  scales: Scale[];
  snapshot: SongDeleteSnapshot;
}> {
  const db = loadLocalDb();
  const auth = requireLinkedMemberOrLeaderActor(db);
  if (!auth.ok) return auth;

  const songIndex = db.songs.findIndex((s) => s.id === id);
  if (songIndex === -1) {
    return { ok: false, error: 'Música não encontrada.' };
  }

  const deletedSong = deepClone(db.songs[songIndex]);
  const affectedScales = db.scales
    .filter((sc) => sc.songs.some((item) => item.songId === id))
    .map((sc) => ({
      scaleId: sc.id,
      previousSongs: deepClone(sc.songs),
    }));

  db.songs.splice(songIndex, 1);
  db.scales = db.scales.map((sc) => {
    if (!sc.songs.some((item) => item.songId === id)) return sc;
    const nextSongs = sc.songs
      .filter((item) => item.songId !== id)
      .sort((a, b) => a.order - b.order)
      .map((item, idx) => ({ ...item, order: idx + 1 }));
    return {
      ...sc,
      songs: nextSongs,
      status: computeScaleStatus(sc.participants, nextSongs),
    };
  });

  saveLocalDb(db);
  return {
    ok: true,
    songs: deepClone(db.songs),
    scales: deepClone(db.scales),
    snapshot: { songIndex, deletedSong, affectedScales },
  };
}

export function restoreSongLocal(snapshot: SongDeleteSnapshot): StoreResult<{
  songs: Song[];
  scales: Scale[];
}> {
  const db = loadLocalDb();
  const auth = requireLinkedMemberOrLeaderActor(db);
  if (!auth.ok) return auth;

  const { songIndex, deletedSong, affectedScales } = snapshot;
  if (!deletedSong || typeof deletedSong.id !== 'string') {
    return { ok: false, error: 'Dados inválidos para restauração.' };
  }

  if (!db.songs.some((s) => s.id === deletedSong.id)) {
    const idx = Math.max(0, Math.min(songIndex, db.songs.length));
    db.songs.splice(idx, 0, deepClone(deletedSong));
  }

  if (Array.isArray(affectedScales)) {
    db.scales = db.scales.map((sc) => {
      const match = affectedScales.find((a) => a.scaleId === sc.id);
      if (!match || !Array.isArray(match.previousSongs)) return sc;
      return {
        ...sc,
        songs: deepClone(match.previousSongs),
        status: computeScaleStatus(sc.participants, match.previousSongs),
      };
    });
  }

  saveLocalDb(db);
  return {
    ok: true,
    songs: deepClone(db.songs),
    scales: deepClone(db.scales),
  };
}

// =========================================================================
// SCALES
// =========================================================================

export function addScaleLocal(
  data: Omit<Scale, 'id'>
): StoreResult<{ scale: Scale; scales: Scale[] }> {
  const db = loadLocalDb();
  const auth = requireLeaderActor(db);
  if (!auth.ok) return auth;

  const date = typeof data.date === 'string' ? data.date : '';
  const occasion = data.occasion;
  const title = typeof data.title === 'string' ? data.title.trim() || undefined : undefined;
  const notes = typeof data.notes === 'string' ? data.notes.trim() || undefined : undefined;

  const todayStr = getTodayDateStr();
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < todayStr) {
    return {
      ok: false,
      error: 'Não é possível cadastrar uma escala para uma data que já passou.',
    };
  }

  if (!OCCASION_OPTIONS.includes(occasion)) {
    return { ok: false, error: 'Ocasião inválida.' };
  }
  if (!isOccasionAllowedForDate(date, occasion)) {
    return {
      ok: false,
      error: getIncompatibleOccasionMessage(date, occasion),
    };
  }
  if (occasion === 'Outra (evento especial)' && !title) {
    return {
      ok: false,
      error: 'Informe um título para identificar a ocasião especial.',
    };
  }

  if (findDuplicateOccasionScale(db.scales, date, occasion)) {
    return {
      ok: false,
      error: getDuplicateOccasionMessage(date, occasion),
    };
  }

  const partCheck = validateScaleParticipants(db, data.participants ?? [], date);
  if (!partCheck.ok || !partCheck.cleaned) {
    return { ok: false, error: partCheck.error || 'Participantes inválidos.' };
  }

  const newScale: Scale = {
    id: `scale-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    date,
    occasion,
    title,
    participants: partCheck.cleaned,
    songs: [],
    status: computeScaleStatus(partCheck.cleaned, []),
    notes,
  };

  db.scales.push(newScale);
  saveLocalDb(db);

  return {
    ok: true,
    scale: deepClone(newScale),
    scales: deepClone(db.scales),
  };
}

export function updateScaleLocal(
  id: string,
  data: Partial<Scale>
): StoreResult<{ scale: Scale; scales: Scale[] }> {
  const db = loadLocalDb();
  const auth = requireLeaderActor(db);
  if (!auth.ok) return auth;

  const idx = db.scales.findIndex((s) => s.id === id);
  if (idx === -1) {
    return { ok: false, error: 'Escala não encontrada.' };
  }

  const existing = db.scales[idx];
  const date = typeof data.date === 'string' ? data.date : existing.date;
  const occasion = data.occasion ?? existing.occasion;
  const title =
    data.title !== undefined
      ? typeof data.title === 'string'
        ? data.title.trim() || undefined
        : undefined
      : existing.title;
  const notes =
    data.notes !== undefined
      ? typeof data.notes === 'string'
        ? data.notes.trim() || undefined
        : undefined
      : existing.notes;

  const todayStr = getTodayDateStr();
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < todayStr) {
    return {
      ok: false,
      error: 'Não é possível salvar ou alterar uma escala para uma data que já passou.',
    };
  }

  if (!OCCASION_OPTIONS.includes(occasion)) {
    return { ok: false, error: 'Ocasião inválida.' };
  }
  if (!isOccasionAllowedForDate(date, occasion)) {
    return {
      ok: false,
      error: getIncompatibleOccasionMessage(date, occasion),
    };
  }
  if (occasion === 'Outra (evento especial)' && !title) {
    return {
      ok: false,
      error: 'Informe um título para identificar a ocasião especial.',
    };
  }

  if (findDuplicateOccasionScale(db.scales, date, occasion, id)) {
    return {
      ok: false,
      error: getDuplicateOccasionMessage(date, occasion),
    };
  }

  const partCheck = validateScaleParticipants(
    db,
    data.participants ?? existing.participants,
    date
  );
  if (!partCheck.ok || !partCheck.cleaned) {
    return { ok: false, error: partCheck.error || 'Participantes inválidos.' };
  }

  const updated: Scale = {
    ...existing,
    date,
    occasion,
    title,
    participants: partCheck.cleaned,
    notes,
    status: computeScaleStatus(partCheck.cleaned, existing.songs),
  };

  db.scales[idx] = updated;
  saveLocalDb(db);

  return {
    ok: true,
    scale: deepClone(updated),
    scales: deepClone(db.scales),
  };
}

export function deleteScaleLocal(id: string): StoreResult<{
  scales: Scale[];
  snapshot: ScaleDeleteSnapshot;
}> {
  const db = loadLocalDb();
  const auth = requireLeaderActor(db);
  if (!auth.ok) return auth;

  const scaleIndex = db.scales.findIndex((s) => s.id === id);
  if (scaleIndex === -1) {
    return { ok: false, error: 'Escala não encontrada.' };
  }

  const deletedScale = deepClone(db.scales[scaleIndex]);
  db.scales.splice(scaleIndex, 1);
  saveLocalDb(db);

  return {
    ok: true,
    scales: deepClone(db.scales),
    snapshot: { scaleIndex, deletedScale },
  };
}

export function restoreScaleLocal(
  snapshot: ScaleDeleteSnapshot
): StoreResult<{ scales: Scale[] }> {
  const db = loadLocalDb();
  const auth = requireLeaderActor(db);
  if (!auth.ok) return auth;

  const { scaleIndex, deletedScale } = snapshot;
  if (!deletedScale || typeof deletedScale.id !== 'string') {
    return { ok: false, error: 'Dados inválidos para restauração.' };
  }

  if (!db.scales.some((s) => s.id === deletedScale.id)) {
    if (
      typeof deletedScale.date !== 'string' ||
      !OCCASION_OPTIONS.includes(deletedScale.occasion) ||
      !isOccasionAllowedForDate(deletedScale.date, deletedScale.occasion)
    ) {
      return {
        ok: false,
        error:
          typeof deletedScale.date === 'string' && OCCASION_OPTIONS.includes(deletedScale.occasion)
            ? getIncompatibleOccasionMessage(deletedScale.date, deletedScale.occasion)
            : 'Dados inválidos para restauração.',
      };
    }
    if (
      findDuplicateOccasionScale(
        db.scales,
        deletedScale.date,
        deletedScale.occasion,
        deletedScale.id
      )
    ) {
      return {
        ok: false,
        error: getDuplicateOccasionMessage(deletedScale.date, deletedScale.occasion),
      };
    }
    const idx = Math.max(0, Math.min(scaleIndex, db.scales.length));
    db.scales.splice(idx, 0, deepClone(deletedScale));
  }

  saveLocalDb(db);
  return { ok: true, scales: deepClone(db.scales) };
}

export function updateScaleSongsLocal(
  scaleId: string,
  newSongs: ScaleSongItem[]
): StoreResult<{ scale: Scale; scales: Scale[] }> {
  const db = loadLocalDb();
  const auth = requireLinkedMemberOrLeaderActor(db);
  if (!auth.ok) return auth;

  const idx = db.scales.findIndex((s) => s.id === scaleId);
  if (idx === -1) {
    return { ok: false, error: 'Escala não encontrada.' };
  }

  if (!Array.isArray(newSongs)) {
    return { ok: false, error: 'Lista de músicas inválida.' };
  }

  const existing = db.scales[idx];
  const validSongSet = new Set(db.songs.map((s) => s.id));
  const cleanedSongs: ScaleSongItem[] = [];
  const seenIds = new Set<string>();
  for (const item of newSongs) {
    if (
      item &&
      typeof item.songId === 'string' &&
      validSongSet.has(item.songId) &&
      !seenIds.has(item.songId)
    ) {
      seenIds.add(item.songId);
      cleanedSongs.push({ songId: item.songId, order: cleanedSongs.length + 1 });
    }
  }

  db.scales[idx] = {
    ...existing,
    songs: cleanedSongs,
    status: computeScaleStatus(existing.participants, cleanedSongs),
  };

  saveLocalDb(db);
  return {
    ok: true,
    scale: deepClone(db.scales[idx]),
    scales: deepClone(db.scales),
  };
}

export function getMyScalesFromState(
  user: UserAccount | null,
  scales: Scale[],
  people: Person[],
  functions: MinistryFunction[]
): MyScalesResponse {
  if (!user) {
    return { linked: false, person: null, scales: [] };
  }

  const linkedPerson =
    people.find((p) => p.userId === user.id) ||
    (user.personId
      ? people.find(
          (p) => p.id === user.personId && (!p.userId || p.userId === user.id)
        )
      : undefined);

  if (!linkedPerson) {
    return { linked: false, person: null, scales: [] };
  }

  const functionMap = new Map(functions.map((f) => [f.id, f]));
  const myScales = scales
    .map((scale) => {
      const matchingParticipants = scale.participants.filter(
        (part) => part.personId === linkedPerson.id
      );
      if (matchingParticipants.length === 0) return null;

      const uniqueFunctionIds: string[] = [];
      const seenFunctionIds = new Set<string>();
      for (const part of matchingParticipants) {
        for (const fid of part.functionIds || []) {
          if (typeof fid === 'string' && fid && !seenFunctionIds.has(fid)) {
            seenFunctionIds.add(fid);
            uniqueFunctionIds.push(fid);
          }
        }
      }

      const resolvedFunctions = uniqueFunctionIds
        .map((fid) => functionMap.get(fid))
        .filter((fn): fn is MinistryFunction => Boolean(fn))
        .map((fn) => ({
          id: fn.id,
          name: fn.name,
          category: fn.category,
        }));

      return {
        id: scale.id,
        date: scale.date,
        occasion: scale.occasion,
        title: scale.title,
        status: computeScaleStatus(scale.participants, scale.songs),
        notes: scale.notes,
        participantsCount: scale.participants.length,
        songsCount: scale.songs.length,
        myFunctionIds: uniqueFunctionIds,
        myFunctions: resolvedFunctions,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return {
    linked: true,
    person: {
      id: linkedPerson.id,
      name: linkedPerson.name,
    },
    scales: myScales,
  };
}

// =========================================================================
// SETTINGS & DEMO RESET
// =========================================================================

export function updateSettingsLocal(
  data: Partial<MinistrySettings>
): StoreResult<{ settings: MinistrySettings }> {
  const db = loadLocalDb();
  const auth = requireLeaderActor(db);
  if (!auth.ok) return auth;

  const churchName =
    typeof data.churchName === 'string'
      ? data.churchName.trim()
      : db.settings.churchName;
  const ministryName =
    typeof data.ministryName === 'string'
      ? data.ministryName.trim()
      : db.settings.ministryName;
  const leaderName =
    typeof data.leaderName === 'string'
      ? data.leaderName.trim()
      : db.settings.leaderName;
  const rawLeaderPhone =
    typeof data.leaderPhone === 'string'
      ? data.leaderPhone.trim()
      : db.settings.leaderPhone;

  if (rawLeaderPhone && !isValidBrPhone(rawLeaderPhone)) {
    return {
      ok: false,
      error: 'Informe um telefone de contato válido com DDD.',
    };
  }
  const leaderPhone = rawLeaderPhone ? normalizePhoneDigits(rawLeaderPhone) : '';

  if (!churchName || !ministryName || !leaderName) {
    return {
      ok: false,
      error: 'Nome da igreja, ministério e líder são obrigatórios.',
    };
  }

  const updated: MinistrySettings = {
    churchName,
    ministryName,
    leaderName,
    leaderPhone,
  };
  db.settings = updated;
  saveLocalDb(db);

  return { ok: true, settings: deepClone(updated) };
}

export function resetAllDataLocal(): StoreResult<MinistryStatePayload> {
  const db = loadLocalDb();
  const auth = requireLeaderActor(db);
  if (!auth.ok) return auth;

  const freshSeed = buildInitialSeededDatabase();
  const customUsers = db.users.filter(
    (u) => !freshSeed.users.some((seedUser) => seedUser.id === u.id)
  );
  for (const customUser of customUsers) {
    customUser.personId = undefined;
  }

  // Preserve the currently logged-in leader's credentials/details if they edited them,
  // while keeping their role='lider', status='ativo'
  const currentLeaderInDb = db.users.find((u) => u.id === auth.user.id);
  const nextUsers = freshSeed.users.map((seedUser) => {
    if (currentLeaderInDb && seedUser.id === currentLeaderInDb.id) {
      return {
        ...currentLeaderInDb,
        role: 'lider' as UserRole,
        status: 'ativo' as const,
        personId: undefined,
      };
    }
    return seedUser;
  });

  if (currentLeaderInDb && !nextUsers.some((u) => u.id === currentLeaderInDb.id)) {
    nextUsers.unshift({ ...currentLeaderInDb, personId: undefined });
  }

  const nextDb: LocalMinistryDatabase = {
    ...freshSeed,
    users: [...nextUsers, ...customUsers],
  };

  migrateAndSanitizeDb(nextDb);
  saveLocalDb(nextDb);

  return {
    ok: true,
    ...getMinistryStateLocal(toPublicUser(auth.user)),
  };
}

import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { createServer as createViteServer } from 'vite';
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
} from './src/types/index.ts';
import { OCCASION_OPTIONS, FUNCTION_CATEGORIES, SONG_LINK_TYPES } from './src/types/index.ts';
import type { FunctionCategory } from './src/types/index.ts';
import {
  INITIAL_PEOPLE,
  INITIAL_FUNCTIONS,
  INITIAL_UNAVAILABILITIES,
  INITIAL_SONGS,
  INITIAL_SCALES,
  INITIAL_SETTINGS,
} from './src/data/initialData.ts';
import {
  getTodayDateStr,
  getSongLinks,
  findDuplicateOccasionScale,
  getDuplicateOccasionMessage,
  isOccasionAllowedForDate,
  getIncompatibleOccasionMessage,
} from './src/utils/musicUtils.ts';
import { normalizePhoneDigits, isValidBrPhone } from './src/utils/phoneUtils.ts';
import {
  db,
  saveDbToDisk,
  hashPassword,
  verifyPassword,
  hashToken,
  toPublicUser,
  createSessionForUser,
  revokeSessionToken,
  revokeAllUserSessions,
  getUserBySessionToken,
  getLinkedPersonForUser,
  isUserLinkedToAnyPerson,
} from './server/db.ts';
import type { StoredUser } from './server/db.ts';
import resetPasswordHandler from './api/reset-password.js';

const pendingPersonUserLinks = new Set<string>();

interface AuthenticatedRequest extends Request {
  authUser?: StoredUser;
  authToken?: string;
  authViaCookie?: boolean;
}

const SESSION_COOKIE_NAME = 'louvor_session';

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string') {
    return proto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return false;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const maxAgeSec = 24 * 60 * 60;
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttpsRequest(req)) {
    attrs.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (isHttpsRequest(req)) {
    attrs.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function extractToken(req: Request): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return { token, viaCookie: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return { token: cookies[SESSION_COOKIE_NAME], viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

function verifyCookieCsrf(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (req.headers['x-requested-with'] !== 'LouvorPlus') return false;
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.length > 0) {
    try {
      const originHost = new URL(origin).host;
      const forwardedHost =
        typeof req.headers['x-forwarded-host'] === 'string'
          ? req.headers['x-forwarded-host'].split(',')[0].trim()
          : undefined;
      const expectedHost = forwardedHost || req.headers.host;
      if (expectedHost && originHost !== expectedHost) {
        return false;
      }
    } catch {
      return false;
    }
  }
  return true;
}

function requireAuth(allowPasswordChangeOnly = false) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const { token, viaCookie } = extractToken(req);
    if (!token) {
      res.status(401).json({ error: 'Autenticação necessária.' });
      return;
    }
    if (viaCookie && !verifyCookieCsrf(req)) {
      res.status(403).json({ error: 'Requisição bloqueada por validação de origem.' });
      return;
    }
    const user = getUserBySessionToken(token);
    if (!user) {
      res.status(401).json({ error: 'Sessão inválida, expirada ou usuário inativo.' });
      return;
    }
    if (!allowPasswordChangeOnly && user.mustChangePassword) {
      res.status(403).json({
        error: 'É obrigatório alterar sua senha no primeiro acesso antes de utilizar o sistema.',
        code: 'MUST_CHANGE_PASSWORD',
      });
      return;
    }
    req.authUser = user;
    req.authToken = token;
    req.authViaCookie = viaCookie;
    next();
  };
}

function requireLeader(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser || req.authUser.role !== 'lider') {
    res.status(403).json({ error: 'Acesso permitido somente para o perfil de líder.' });
    return;
  }
  next();
}

function requireLinkedMemberOrLeader(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const user = req.authUser;
  if (!user) {
    res.status(401).json({ error: 'Autenticação necessária.' });
    return;
  }
  if (user.role === 'lider') {
    next();
    return;
  }
  const linkedPerson = getLinkedPersonForUser(user);
  if (!linkedPerson) {
    res.status(403).json({
      error: 'Usuários sem cadastro de músico possuem acesso somente para visualização.',
    });
    return;
  }
  next();
}

function computeScaleStatus(participants: ScaleParticipant[], songs: ScaleSongItem[]): ScaleStatus {
  if (participants.length > 0 && songs.length > 0) return 'completa';
  if (participants.length > 0 || songs.length > 0) return 'em_montagem';
  return 'pendente';
}

function validateScaleParticipants(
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
      return { ok: false, error: 'O mesmo integrante não pode ser incluído duas vezes na escala.' };
    }
    seenPeople.add(part.personId);

    const person = db.people.find((p) => p.id === part.personId);
    if (!person) {
      return { ok: false, error: 'Integrante selecionado não existe no cadastro de músicos.' };
    }

    const unavailability = db.unavailabilities.find(
      (u) => u.personId === part.personId && scaleDate >= u.startDate && scaleDate <= u.endDate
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
      ? Array.from(new Set(part.functionIds.filter((id): id is string => typeof id === 'string' && id.length > 0)))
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
      id: typeof part.id === 'string' && part.id ? part.id : `sp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      personId: part.personId,
      functionIds: rawFnIds,
    });
  }

  return { ok: true, cleaned };
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidUsername(username: string): boolean {
  return /^[a-zA-Z0-9._-]{3,32}$/.test(username);
}

interface PasswordResetEntry {
  userId: string;
  codeHash: string;
  expiresAt: number;
  attempts: number;
  lastSentAt: number;
  verifiedTicketHash?: string;
  verifiedExpiresAt?: number;
}

const RESET_CODE_TTL_MS = 15 * 60 * 1000;
const RESET_TICKET_TTL_MS = 10 * 60 * 1000;
const RESET_RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_RESET_ATTEMPTS = 5;
const FORGOT_IP_WINDOW_MS = 15 * 60 * 1000;
const MAX_FORGOT_REQUESTS_PER_IP = 10;

const passwordResetTokens = new Map<string, PasswordResetEntry>();
const forgotPasswordIpRequests = new Map<string, { count: number; resetAt: number }>();

function cleanupPasswordResetMaps(now: number): void {
  if (passwordResetTokens.size > 200) {
    for (const [key, entry] of passwordResetTokens.entries()) {
      const ticketValid = Boolean(entry.verifiedExpiresAt && entry.verifiedExpiresAt > now);
      if (entry.expiresAt <= now && !ticketValid) {
        passwordResetTokens.delete(key);
      }
    }
  }
  if (forgotPasswordIpRequests.size > 500) {
    for (const [ip, rec] of forgotPasswordIpRequests.entries()) {
      if (rec.resetAt <= now) {
        forgotPasswordIpRequests.delete(ip);
      }
    }
  }
}

function checkForgotIpRateLimit(ip: string, now: number): boolean {
  const existing = forgotPasswordIpRequests.get(ip);
  if (!existing || existing.resetAt <= now) {
    forgotPasswordIpRequests.set(ip, { count: 1, resetAt: now + FORGOT_IP_WINDOW_MS });
    return true;
  }
  if (existing.count >= MAX_FORGOT_REQUESTS_PER_IP) {
    return false;
  }
  existing.count += 1;
  return true;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function isEmailDeliveryConfigured(): boolean {
  const hasSmtp = Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim()
  );
  const hasResend = Boolean(process.env.RESEND_API_KEY?.trim());
  return hasSmtp || hasResend;
}

async function sendPasswordResetEmail(params: {
  to: string;
  name: string;
  username: string;
  code: string;
}): Promise<void> {
  const subject = 'Louvor+ — Código para redefinição de senha';
  const textBody = [
    `Olá, ${params.name}!`,
    '',
    `Recebemos uma solicitação para redefinir a senha da conta "${params.username}" no sistema Louvor+.`,
    '',
    `Seu código de verificação é: ${params.code}`,
    '',
    'Este código expira em 15 minutos.',
    'Se você não solicitou a redefinição de senha, ignore este e-mail.',
  ].join('\n');

  const htmlBody = `
    <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
      <h2 style="margin: 0 0 12px; font-size: 18px; color: #0f172a;">Redefinição de senha — Louvor+</h2>
      <p style="margin: 0 0 12px; font-size: 14px; line-height: 1.5;">
        Olá, <strong>${escapeHtml(params.name)}</strong>!
      </p>
      <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.5;">
        Recebemos uma solicitação para redefinir a senha do usuário <strong>${escapeHtml(params.username)}</strong>.
      </p>
      <div style="background: #eef2ff; border: 1px solid #c7d2fe; border-radius: 8px; padding: 16px; text-align: center; margin-bottom: 16px;">
        <div style="font-size: 12px; color: #4338ca; margin-bottom: 6px;">Seu código de verificação</div>
        <div style="font-size: 28px; font-weight: 700; letter-spacing: 6px; font-family: monospace; color: #312e81;">
          ${escapeHtml(params.code)}
        </div>
      </div>
      <p style="margin: 0; font-size: 12px; color: #64748b; line-height: 1.5;">
        Este código expira em 15 minutos. Se você não solicitou esta alteração, pode ignorar este e-mail.
      </p>
    </div>
  `.trim();

  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();

  if (smtpHost && smtpUser && smtpPass) {
    const parsedPort = Number.parseInt(process.env.SMTP_PORT || '587', 10);
    const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 587;
    const secure = process.env.SMTP_SECURE === 'true' || port === 465;
    const from = process.env.SMTP_FROM?.trim() || smtpUser;

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port,
      secure,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    await transporter.sendMail({
      from,
      to: params.to,
      subject,
      text: textBody,
      html: htmlBody,
    });
    return;
  }

  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    const from =
      process.env.RESEND_FROM?.trim() ||
      process.env.SMTP_FROM?.trim() ||
      'Louvor+ <onboarding@resend.dev>';

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject,
        text: textBody,
        html: htmlBody,
      }),
    });

    if (!response.ok) {
      throw new Error(`Resend HTTP ${response.status}`);
    }
    return;
  }

  throw new Error('Serviço de envio de e-mail não configurado.');
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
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
      if (!isSafeHttpUrl(rawUrl)) {
        return {
          ok: false,
          error: `URL inválida no link ${i + 1}. Informe um endereço começando com http:// ou https://.`,
        };
      }
      let linkType: SongLinkType = 'Outro';
      if (item.type !== undefined && item.type !== null && item.type !== '') {
        if (typeof item.type !== 'string' || !SONG_LINK_TYPES.includes(item.type as SongLinkType)) {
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
    if (!isSafeHttpUrl(rawLink)) {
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

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // =========================================================================
  // AUTH ROUTES
  // =========================================================================
  app.get('/api/auth/status', (req, res) => {
    const { token } = extractToken(req);
    const user = token ? getUserBySessionToken(token) : null;
    const hasActiveLeader = db.users.some((u) => u.role === 'lider' && u.status === 'ativo');
    res.json({
      hasUsers: db.users.length > 0,
      hasActiveLeader,
      authenticated: Boolean(user),
      user: user ? toPublicUser(user) : null,
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const username =
      typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!username || !password) {
      res.status(400).json({ error: 'Informe username e senha.' });
      return;
    }

    const user = db.users.find((u) => u.username.toLowerCase() === username);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Username ou senha inválidos.' });
      return;
    }

    if (user.status !== 'ativo') {
      res.status(403).json({
        error: 'Sua conta está inativa. Procure o líder do ministério para reativá-la.',
      });
      return;
    }

    const { rawToken } = createSessionForUser(user.id);
    setSessionCookie(req, res, rawToken);
    res.json({
      token: rawToken,
      user: toPublicUser(user),
    });
  });

  app.all('/api/reset-password', (req, res) => {
    void resetPasswordHandler(req, res);
  });

  app.post('/api/auth/forgot-password', async (req, res) => {
    const now = Date.now();
    cleanupPasswordResetMaps(now);

    if (!isEmailDeliveryConfigured()) {
      res.status(503).json({
        error:
          'O envio de e-mails de recuperação ainda não está configurado no servidor. Configure SMTP (SMTP_HOST, SMTP_USER, SMTP_PASS) ou RESEND_API_KEY nas variáveis de ambiente.',
      });
      return;
    }

    const clientIp = req.ip || 'unknown';
    if (!checkForgotIpRateLimit(clientIp, now)) {
      res.status(429).json({
        error: 'Muitas solicitações realizadas. Aguarde alguns minutos antes de tentar novamente.',
      });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email || !isValidEmail(email)) {
      res.status(400).json({ error: 'Informe um endereço de e-mail válido.' });
      return;
    }

    const neutralResponse = {
      ok: true,
      message:
        'Se este e-mail estiver cadastrado no sistema, um código de verificação foi enviado para ele.',
    };

    const user = db.users.find(
      (u) => u.email.trim().toLowerCase() === email && u.status === 'ativo'
    );
    if (!user) {
      res.json(neutralResponse);
      return;
    }

    const existing = passwordResetTokens.get(email);
    if (existing && now - existing.lastSentAt < RESET_RESEND_COOLDOWN_MS) {
      res.json(neutralResponse);
      return;
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = hashToken(`${user.id}:${code}`);
    passwordResetTokens.set(email, {
      userId: user.id,
      codeHash,
      expiresAt: now + RESET_CODE_TTL_MS,
      attempts: 0,
      lastSentAt: now,
    });

    try {
      await sendPasswordResetEmail({
        to: user.email,
        name: user.name,
        username: user.username,
        code,
      });
      res.json(neutralResponse);
    } catch {
      passwordResetTokens.delete(email);
      console.error('Falha ao enviar e-mail de recuperação de senha.');
      res.status(502).json({
        error: 'Não foi possível enviar o e-mail de verificação no momento. Tente novamente em instantes.',
      });
    }
  });

  app.post('/api/auth/verify-reset-code', (req, res) => {
    const now = Date.now();
    cleanupPasswordResetMaps(now);

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';

    if (!email || !isValidEmail(email)) {
      res.status(400).json({ error: 'Informe um endereço de e-mail válido.' });
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'Informe o código de verificação de 6 dígitos.' });
      return;
    }

    const entry = passwordResetTokens.get(email);
    if (!entry || !entry.codeHash || entry.expiresAt <= now) {
      if (entry && entry.expiresAt <= now && (!entry.verifiedExpiresAt || entry.verifiedExpiresAt <= now)) {
        passwordResetTokens.delete(email);
      }
      res.status(400).json({ error: 'Código inválido ou expirado. Solicite um novo código.' });
      return;
    }

    if (entry.attempts >= MAX_RESET_ATTEMPTS) {
      passwordResetTokens.delete(email);
      res.status(429).json({
        error: 'Limite de tentativas excedido. Solicite um novo código de verificação.',
      });
      return;
    }

    const user = db.users.find(
      (u) => u.id === entry.userId && u.email.trim().toLowerCase() === email && u.status === 'ativo'
    );
    if (!user) {
      passwordResetTokens.delete(email);
      res.status(400).json({ error: 'Código inválido ou expirado. Solicite um novo código.' });
      return;
    }

    const candidateBuf = Buffer.from(hashToken(`${user.id}:${code}`), 'hex');
    const expectedBuf = Buffer.from(entry.codeHash, 'hex');
    const isMatch =
      candidateBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(candidateBuf, expectedBuf);

    if (!isMatch) {
      entry.attempts += 1;
      if (entry.attempts >= MAX_RESET_ATTEMPTS) {
        passwordResetTokens.delete(email);
        res.status(429).json({
          error: 'Limite de tentativas excedido. Solicite um novo código de verificação.',
        });
        return;
      }
      res.status(400).json({
        error: 'Código inválido ou expirado. Verifique os dígitos e tente novamente.',
      });
      return;
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    entry.codeHash = '';
    entry.verifiedTicketHash = hashToken(`${user.id}:${resetToken}`);
    entry.verifiedExpiresAt = now + RESET_TICKET_TTL_MS;

    res.json({
      ok: true,
      resetToken,
      message: 'Código confirmado! Agora informe sua nova senha.',
    });
  });

  app.post('/api/auth/reset-password', (req, res) => {
    const now = Date.now();
    cleanupPasswordResetMaps(now);

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const resetToken =
      typeof req.body?.resetToken === 'string' ? req.body.resetToken.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (!email || !isValidEmail(email)) {
      res.status(400).json({ error: 'Informe um endereço de e-mail válido.' });
      return;
    }
    if (resetToken.length < 32) {
      res.status(400).json({
        error: 'Validação do código necessária antes de redefinir a senha.',
      });
      return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'A nova senha deve ter pelo menos 6 caracteres.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'A nova senha e a confirmação não conferem.' });
      return;
    }
    if (newPassword === '123456') {
      res.status(400).json({ error: 'Escolha uma senha diferente da senha inicial padrão.' });
      return;
    }

    const entry = passwordResetTokens.get(email);
    if (
      !entry ||
      !entry.verifiedTicketHash ||
      !entry.verifiedExpiresAt ||
      entry.verifiedExpiresAt <= now
    ) {
      if (entry) passwordResetTokens.delete(email);
      res.status(400).json({
        error: 'Sessão de confirmação expirada. Solicite e confirme um novo código.',
      });
      return;
    }

    const user = db.users.find(
      (u) => u.id === entry.userId && u.email.trim().toLowerCase() === email && u.status === 'ativo'
    );
    if (!user) {
      passwordResetTokens.delete(email);
      res.status(400).json({
        error: 'Sessão de confirmação inválida. Solicite um novo código.',
      });
      return;
    }

    const candidateBuf = Buffer.from(hashToken(`${user.id}:${resetToken}`), 'hex');
    const expectedBuf = Buffer.from(entry.verifiedTicketHash, 'hex');
    const isMatch =
      candidateBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(candidateBuf, expectedBuf);

    if (!isMatch) {
      res.status(400).json({
        error: 'Sessão de confirmação inválida. Solicite um novo código.',
      });
      return;
    }

    user.passwordHash = hashPassword(newPassword);
    user.mustChangePassword = false;
    passwordResetTokens.delete(email);
    revokeAllUserSessions(user.id);

    res.json({
      ok: true,
      message: 'Senha redefinida com sucesso! Entre com sua nova senha.',
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const { token } = extractToken(req);
    if (token) {
      revokeSessionToken(token);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth(true), (req: AuthenticatedRequest, res) => {
    res.json({ user: toPublicUser(req.authUser!) });
  });

  app.post('/api/auth/first-access-password', requireAuth(true), (req: AuthenticatedRequest, res) => {
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    const user = req.authUser!;
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'A nova senha deve ter pelo menos 6 caracteres.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'A nova senha e a confirmação não conferem.' });
      return;
    }
    if (newPassword === '123456' || verifyPassword(newPassword, user.passwordHash)) {
      res.status(400).json({ error: 'Escolha uma nova senha diferente da senha inicial padrão.' });
      return;
    }

    user.passwordHash = hashPassword(newPassword);
    user.mustChangePassword = false;
    saveDbToDisk(db);

    res.json({ ok: true, user: toPublicUser(user) });
  });

  app.post('/api/auth/change-password', requireAuth(false), (req: AuthenticatedRequest, res) => {
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    const user = req.authUser!;
    if (!verifyPassword(currentPassword, user.passwordHash)) {
      res.status(400).json({ error: 'Senha atual incorreta.' });
      return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'A nova senha deve ter pelo menos 6 caracteres.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'A nova senha e a confirmação não conferem.' });
      return;
    }
    if (currentPassword === newPassword) {
      res.status(400).json({ error: 'A nova senha deve ser diferente da senha atual.' });
      return;
    }

    user.passwordHash = hashPassword(newPassword);
    user.mustChangePassword = false;
    saveDbToDisk(db);

    res.json({ ok: true });
  });

  // =========================================================================
  // MINISTRY STATE (ROLE-SCOPED)
  // =========================================================================
  app.get('/api/ministry/state', requireAuth(false), (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role === 'lider') {
      res.json({
        people: db.people,
        functions: db.functions,
        unavailabilities: db.unavailabilities,
        songs: db.songs,
        scales: db.scales,
        settings: db.settings,
        users: db.users.map(toPublicUser),
      });
      return;
    }

    // Membro receives strictly scoped data
    const linkedPerson = getLinkedPersonForUser(user);
    const minimalPeople = db.people.map((p) => ({
      id: p.id,
      userId: linkedPerson && p.id === linkedPerson.id ? user.id : undefined,
      name: p.name,
      phone: '',
      email: '',
      functionIds: p.functionIds,
      status: p.status,
    }));
    const ownUnavailabilities = linkedPerson
      ? db.unavailabilities.filter((u) => u.personId === linkedPerson.id)
      : [];

    res.json({
      people: minimalPeople,
      functions: db.functions,
      unavailabilities: ownUnavailabilities,
      songs: db.songs,
      scales: db.scales,
      settings: {
        churchName: db.settings.churchName,
        ministryName: db.settings.ministryName,
        leaderName: db.settings.leaderName,
        leaderPhone: '',
      },
      users: [],
    });
  });

  // =========================================================================
  // USERS ADMINISTRATION (LÍDER ONLY)
  // =========================================================================
  app.get('/api/users', requireAuth(false), requireLeader, (_req, res) => {
    res.json({ users: db.users.map(toPublicUser) });
  });

  app.post('/api/users', requireAuth(false), requireLeader, (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    const phone = normalizePhoneDigits(rawPhone);

    if (!name || name.length < 2) {
      res.status(400).json({ error: 'Informe o nome completo do usuário.' });
      return;
    }
    if (!isValidUsername(username)) {
      res.status(400).json({ error: 'Username deve ter entre 3 e 32 caracteres (letras, números, ".", "_" ou "-").' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Informe um e-mail válido.' });
      return;
    }
    if (!isValidBrPhone(rawPhone)) {
      res.status(400).json({ error: 'Informe um telefone válido com DDD no formato (XX) XXXXX-XXXX ou (XX) XXXX-XXXX.' });
      return;
    }

    if (db.users.some((u) => u.username.toLowerCase() === username)) {
      res.status(409).json({ error: 'Já existe um usuário cadastrado com este username.' });
      return;
    }
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'Já existe um usuário cadastrado com este e-mail.' });
      return;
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
      passwordHash: hashPassword('123456'),
    };

    db.users.unshift(newUser);
    saveDbToDisk(db);

    res.status(201).json({
      user: toPublicUser(newUser),
      people: db.people,
    });
  });

  app.put('/api/users/:id', requireAuth(false), requireLeader, (req, res) => {
    const { id } = req.params;
    const user = db.users.find((u) => u.id === id);
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : user.phone || '';
    const phone = normalizePhoneDigits(rawPhone);

    if (!name || name.length < 2) {
      res.status(400).json({ error: 'Informe o nome completo.' });
      return;
    }
    if (!isValidUsername(username)) {
      res.status(400).json({ error: 'Username inválido (3 a 32 caracteres: letras, números, ".", "_" ou "-").' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Informe um e-mail válido.' });
      return;
    }
    if (!isValidBrPhone(rawPhone)) {
      res.status(400).json({ error: 'Informe um telefone válido com DDD no formato (XX) XXXXX-XXXX ou (XX) XXXX-XXXX.' });
      return;
    }

    if (db.users.some((u) => u.id !== id && u.username.toLowerCase() === username)) {
      res.status(409).json({ error: 'Já existe outro usuário com este username.' });
      return;
    }
    if (db.users.some((u) => u.id !== id && u.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'Já existe outro usuário com este e-mail.' });
      return;
    }

    user.name = name;
    user.username = username;
    user.email = email;
    user.phone = phone;

    const linkedPerson = db.people.find((p) => p.userId === user.id || (user.personId && p.id === user.personId));
    if (linkedPerson) {
      linkedPerson.name = name;
      linkedPerson.email = email;
      linkedPerson.phone = phone;
    }

    saveDbToDisk(db);
    res.json({ user: toPublicUser(user), people: db.people });
  });

  app.patch('/api/users/:id/status', requireAuth(false), requireLeader, (req: AuthenticatedRequest, res) => {
    const { id } = req.params;
    const user = db.users.find((u) => u.id === id);
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    if (user.id === req.authUser!.id) {
      res.status(400).json({ error: 'Você não pode inativar sua própria conta.' });
      return;
    }

    const nextStatus = user.status === 'ativo' ? 'inativo' : 'ativo';
    if (nextStatus === 'inativo' && user.role === 'lider') {
      const otherActiveLeaders = db.users.filter(
        (u) => u.id !== user.id && u.role === 'lider' && u.status === 'ativo'
      );
      if (otherActiveLeaders.length === 0) {
        res.status(400).json({ error: 'Não é possível inativar o único líder ativo do sistema.' });
        return;
      }
    }

    user.status = nextStatus;

    if (nextStatus === 'inativo') {
      revokeAllUserSessions(user.id);
    }

    saveDbToDisk(db);
    res.json({ user: toPublicUser(user), people: db.people });
  });

  app.patch('/api/users/:id/role', requireAuth(false), requireLeader, (req: AuthenticatedRequest, res) => {
    const { id } = req.params;
    const user = db.users.find((u) => u.id === id);
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    if (user.id === req.authUser!.id) {
      res.status(400).json({ error: 'Você não pode alterar seu próprio nível de acesso.' });
      return;
    }

    const nextRole = req.body?.role;
    if (nextRole !== 'lider' && nextRole !== 'membro') {
      res.status(400).json({ error: 'Perfil de acesso inválido.' });
      return;
    }

    if (user.role === 'lider' && nextRole === 'membro') {
      const otherActiveLeaders = db.users.filter(
        (u) => u.id !== user.id && u.role === 'lider' && u.status === 'ativo'
      );
      if (otherActiveLeaders.length === 0) {
        res.status(400).json({
          error: 'Não é possível rebaixar este usuário porque o sistema precisa manter ao menos um líder ativo.',
        });
        return;
      }
    }

    user.role = nextRole;
    saveDbToDisk(db);
    res.json({ user: toPublicUser(user), people: db.people });
  });

  // =========================================================================
  // PEOPLE / MUSICIANS ROUTES (LÍDER ONLY)
  // =========================================================================
  app.get('/api/people', requireAuth(false), requireLeader, (_req, res) => {
    res.json({ people: db.people });
  });

  app.post('/api/people', requireAuth(false), requireLeader, (req, res) => {
    const userId = typeof req.body?.userId === 'string' ? req.body.userId.trim() : '';
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() || undefined : undefined;
    const rawFnIds: unknown[] = Array.isArray(req.body?.functionIds) ? req.body.functionIds : [];
    const functionIds: string[] = Array.from(
      new Set<string>(
        rawFnIds.filter(
          (fid: unknown): fid is string =>
            typeof fid === 'string' && db.functions.some((f) => f.id === fid)
        )
      )
    );

    if (!userId) {
      res.status(400).json({ error: 'Selecione um usuário cadastrado para vincular ao músico.' });
      return;
    }

    if (pendingPersonUserLinks.has(userId)) {
      res.status(409).json({ error: 'Já existe um cadastro em andamento para este usuário.' });
      return;
    }

    pendingPersonUserLinks.add(userId);
    try {
      const linkedUser = db.users.find((u) => u.id === userId);
      if (!linkedUser) {
        res.status(400).json({ error: 'O usuário selecionado não foi encontrado no sistema.' });
        return;
      }
      if (linkedUser.status !== 'ativo') {
        res.status(400).json({ error: 'Apenas usuários ativos podem ser vinculados ao cadastro de músicos.' });
        return;
      }

      if (isUserLinkedToAnyPerson(userId)) {
        res.status(409).json({
          error: `O usuário "${linkedUser.name}" já possui um cadastro de músico vinculado.`,
        });
        return;
      }

      if (functionIds.length === 0) {
        res.status(400).json({ error: 'Selecione ao menos uma função para o músico.' });
        return;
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
      saveDbToDisk(db);
      res.status(201).json({ person: newPerson, people: db.people, users: db.users.map(toPublicUser) });
    } finally {
      pendingPersonUserLinks.delete(userId);
    }
  });

  app.put('/api/people/:id', requireAuth(false), requireLeader, (req, res) => {
    const { id } = req.params;
    const idx = db.people.findIndex((p) => p.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Músico não encontrado.' });
      return;
    }

    const existing = db.people[idx];
    const requestedUserId = typeof req.body?.userId === 'string' ? req.body.userId.trim() : existing.userId || '';
    const notes = req.body?.notes !== undefined
      ? typeof req.body.notes === 'string' ? req.body.notes.trim() || undefined : undefined
      : existing.notes;
    const functionIds: string[] = Array.isArray(req.body?.functionIds)
      ? Array.from(
          new Set<string>(
            (req.body.functionIds as unknown[]).filter(
              (fid: unknown): fid is string =>
                typeof fid === 'string' && db.functions.some((f) => f.id === fid)
            )
          )
        )
      : existing.functionIds;

    if (functionIds.length === 0) {
      res.status(400).json({ error: 'Selecione ao menos uma função para o músico.' });
      return;
    }

    if (requestedUserId) {
      if (pendingPersonUserLinks.has(requestedUserId)) {
        res.status(409).json({ error: 'Já existe uma atualização simultânea em andamento para este usuário.' });
        return;
      }
      pendingPersonUserLinks.add(requestedUserId);
    }

    try {
      let nextName = existing.name;
      let nextPhone = existing.phone;
      let nextEmail = existing.email;
      let nextUserId = existing.userId;

      if (requestedUserId) {
        const targetUser = db.users.find((u) => u.id === requestedUserId);
        if (!targetUser) {
          res.status(400).json({ error: 'O usuário selecionado não foi encontrado no sistema.' });
          return;
        }
        if (isUserLinkedToAnyPerson(requestedUserId, id)) {
          res.status(409).json({
            error: `O usuário "${targetUser.name}" já está vinculado a outro cadastro de músico.`,
          });
          return;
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
        res.status(400).json({ error: 'O músico deve permanecer vinculado a um usuário existente.' });
        return;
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

      saveDbToDisk(db);
      res.json({ person: db.people[idx], people: db.people, users: db.users.map(toPublicUser) });
    } finally {
      if (requestedUserId) {
        pendingPersonUserLinks.delete(requestedUserId);
      }
    }
  });

  // Status activation/inactivation is centralized in Usuários (/api/users/:id/status)

  app.delete('/api/people/:id', requireAuth(false), requireLeader, (req, res) => {
    const id = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const personIndex = db.people.findIndex((p) => p.id === id);
    if (personIndex === -1) {
      res.status(404).json({ error: 'Músico não encontrado.' });
      return;
    }

    const deletedPerson = db.people[personIndex];
    const deletedUnavails = db.unavailabilities.filter((u) => u.personId === id);
    const affectedScales = db.scales
      .filter((sc) => sc.participants.some((part) => part.personId === id))
      .map((sc) => ({
        scaleId: sc.id,
        removedParticipants: sc.participants.filter((part) => part.personId === id),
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

    // Clear link on user account, keep account active, and revert to common member role (protecting sole active leader)
    let previousUserRole: 'lider' | 'membro' | undefined;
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

    saveDbToDisk(db);
    res.json({
      people: db.people,
      unavailabilities: db.unavailabilities,
      scales: db.scales,
      users: db.users.map(toPublicUser),
      snapshot: { personIndex, deletedPerson, deletedUnavails, affectedScales, previousUserRole },
    });
  });

  app.post('/api/people/restore', requireAuth(false), requireLeader, (req, res) => {
    const { personIndex, deletedPerson, deletedUnavails, affectedScales, previousUserRole } = req.body ?? {};
    if (!deletedPerson || typeof deletedPerson.id !== 'string') {
      res.status(400).json({ error: 'Dados inválidos para restauração.' });
      return;
    }

    if (deletedPerson.userId && isUserLinkedToAnyPerson(deletedPerson.userId, deletedPerson.id)) {
      res.status(409).json({
        error: 'Não é possível restaurar porque o usuário vinculado já foi associado a outro músico.',
      });
      return;
    }

    if (!db.people.some((p) => p.id === deletedPerson.id)) {
      const idx = typeof personIndex === 'number' ? Math.max(0, Math.min(personIndex, db.people.length)) : 0;
      db.people.splice(idx, 0, deletedPerson);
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
          db.unavailabilities.unshift(u);
        }
      }
    }

    if (Array.isArray(affectedScales)) {
      db.scales = db.scales.map((sc) => {
        const match = affectedScales.find((a: { scaleId: string }) => a.scaleId === sc.id);
        if (!match || !Array.isArray(match.removedParticipants)) return sc;
        const existingPartIds = new Set(sc.participants.map((p) => p.id));
        const restored = match.removedParticipants.filter(
          (p: ScaleParticipant) => p && !existingPartIds.has(p.id)
        );
        if (restored.length === 0) return sc;
        const nextParticipants = [...sc.participants, ...restored];
        return {
          ...sc,
          participants: nextParticipants,
          status: computeScaleStatus(nextParticipants, sc.songs),
        };
      });
    }

    saveDbToDisk(db);
    res.json({
      people: db.people,
      unavailabilities: db.unavailabilities,
      scales: db.scales,
      users: db.users.map(toPublicUser),
    });
  });

  // =========================================================================
  // FUNCTIONS ROUTES (LÍDER ONLY FOR ADMIN / MUTATIONS)
  // =========================================================================
  app.get('/api/functions', requireAuth(false), requireLeader, (_req, res) => {
    res.json({ functions: db.functions });
  });

  app.post('/api/functions', requireAuth(false), requireLeader, (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category : 'Outro';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() || undefined : undefined;

    if (!name) {
      res.status(400).json({ error: 'Nome da função é obrigatório.' });
      return;
    }
    if (!FUNCTION_CATEGORIES.includes(category as FunctionCategory)) {
      res.status(400).json({ error: 'Categoria de função inválida.' });
      return;
    }

    const newFn: MinistryFunction = {
      id: `func-${Date.now()}`,
      name,
      category: category as FunctionCategory,
      description,
    };

    db.functions.push(newFn);
    saveDbToDisk(db);
    res.status(201).json({ fn: newFn, functions: db.functions });
  });

  app.put('/api/functions/:id', requireAuth(false), requireLeader, (req, res) => {
    const { id } = req.params;
    const idx = db.functions.findIndex((f) => f.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Função não encontrada.' });
      return;
    }

    const existing = db.functions[idx];
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : existing.name;
    const category = typeof req.body?.category === 'string' ? req.body.category : existing.category;
    const description = req.body?.description !== undefined
      ? typeof req.body.description === 'string' ? req.body.description.trim() || undefined : undefined
      : existing.description;

    if (!name) {
      res.status(400).json({ error: 'Nome da função é obrigatório.' });
      return;
    }
    if (!FUNCTION_CATEGORIES.includes(category as FunctionCategory)) {
      res.status(400).json({ error: 'Categoria de função inválida.' });
      return;
    }

    db.functions[idx] = {
      ...existing,
      name,
      category: category as FunctionCategory,
      description,
    };

    saveDbToDisk(db);
    res.json({ fn: db.functions[idx], functions: db.functions });
  });

  app.delete('/api/functions/:id', requireAuth(false), requireLeader, (req, res) => {
    const { id } = req.params;
    const funcIndex = db.functions.findIndex((f) => f.id === id);
    if (funcIndex === -1) {
      res.status(404).json({ error: 'Função não encontrada.' });
      return;
    }

    const deletedFunc = db.functions[funcIndex];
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

    saveDbToDisk(db);
    res.json({
      functions: db.functions,
      people: db.people,
      scales: db.scales,
      snapshot: { funcIndex, deletedFunc, affectedPersonIds, affectedScaleParticipants },
    });
  });

  app.post('/api/functions/restore', requireAuth(false), requireLeader, (req, res) => {
    const { funcIndex, deletedFunc, affectedPersonIds, affectedScaleParticipants } = req.body ?? {};
    if (!deletedFunc || typeof deletedFunc.id !== 'string') {
      res.status(400).json({ error: 'Dados inválidos para restauração.' });
      return;
    }

    if (!db.functions.some((f) => f.id === deletedFunc.id)) {
      const idx = typeof funcIndex === 'number' ? Math.max(0, Math.min(funcIndex, db.functions.length)) : db.functions.length;
      db.functions.splice(idx, 0, deletedFunc);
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
            .filter((a: { scaleId: string }) => a.scaleId === sc.id)
            .map((a: { participantId: string }) => a.participantId)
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

    saveDbToDisk(db);
    res.json({
      functions: db.functions,
      people: db.people,
      scales: db.scales,
    });
  });

  // =========================================================================
  // UNAVAILABILITIES ROUTES (LÍDER: ALL; MEMBRO: OWN ONLY)
  // =========================================================================
  app.get('/api/unavailabilities', requireAuth(false), (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role === 'lider') {
      res.json({ unavailabilities: db.unavailabilities });
      return;
    }
    const memberPersonId = getLinkedPersonForUser(user)?.id;
    res.json({
      unavailabilities: memberPersonId
        ? db.unavailabilities.filter((u) => u.personId === memberPersonId)
        : [],
    });
  });

  app.post('/api/unavailabilities', requireAuth(false), requireLinkedMemberOrLeader, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const memberPersonId = getLinkedPersonForUser(user)?.id;
    const requestedPersonId = typeof req.body?.personId === 'string' ? req.body.personId : '';
    const targetPersonId = user.role === 'lider' ? requestedPersonId : memberPersonId || '';

    if (user.role === 'membro' && requestedPersonId && requestedPersonId !== memberPersonId) {
      res.status(403).json({ error: 'Membros só podem registrar indisponibilidade para si mesmos.' });
      return;
    }
    if (!targetPersonId || !db.people.some((p) => p.id === targetPersonId)) {
      res.status(400).json({ error: 'Integrante inválido.' });
      return;
    }

    const type = req.body?.type === 'periodo' ? 'periodo' : 'dia_unico';
    const startDate = typeof req.body?.startDate === 'string' ? req.body.startDate : '';
    const endDate = type === 'dia_unico'
      ? startDate
      : typeof req.body?.endDate === 'string' ? req.body.endDate : '';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() || undefined : undefined;

    const todayStr = getTodayDateStr();
    if (!startDate || startDate < todayStr || !endDate || endDate < todayStr) {
      res.status(400).json({ error: 'Não é possível cadastrar indisponibilidade em datas que já passaram.' });
      return;
    }
    if (endDate < startDate) {
      res.status(400).json({ error: 'A data final não pode ser anterior à data inicial.' });
      return;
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
    saveDbToDisk(db);

    const visible = user.role === 'lider'
      ? db.unavailabilities
      : db.unavailabilities.filter((u) => u.personId === memberPersonId);
    res.status(201).json({ item: newItem, unavailabilities: visible });
  });

  app.put('/api/unavailabilities/:id', requireAuth(false), requireLinkedMemberOrLeader, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const memberPersonId = getLinkedPersonForUser(user)?.id;
    const { id } = req.params;
    const idx = db.unavailabilities.findIndex((u) => u.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Registro não encontrado.' });
      return;
    }

    const existing = db.unavailabilities[idx];
    if (user.role === 'membro' && (!memberPersonId || existing.personId !== memberPersonId)) {
      res.status(403).json({ error: 'Você não tem permissão para alterar indisponibilidades de outros integrantes.' });
      return;
    }

    const requestedPersonId = typeof req.body?.personId === 'string' ? req.body.personId : existing.personId;
    if (user.role === 'membro' && requestedPersonId !== memberPersonId) {
      res.status(403).json({ error: 'Membros não podem alterar o integrante da indisponibilidade.' });
      return;
    }

    const mergedType = req.body?.type === 'periodo'
      ? 'periodo'
      : req.body?.type === 'dia_unico'
      ? 'dia_unico'
      : existing.type;
    const mergedStart = typeof req.body?.startDate === 'string' ? req.body.startDate : existing.startDate;
    const rawEnd = typeof req.body?.endDate === 'string' ? req.body.endDate : existing.endDate;
    const mergedEnd = mergedType === 'dia_unico' ? mergedStart : rawEnd;
    const reason = req.body?.reason !== undefined
      ? typeof req.body.reason === 'string' ? req.body.reason.trim() || undefined : undefined
      : existing.reason;

    const todayStr = getTodayDateStr();
    if (!mergedStart || mergedStart < todayStr || !mergedEnd || mergedEnd < todayStr) {
      res.status(400).json({ error: 'Não é possível salvar indisponibilidade em datas que já passaram.' });
      return;
    }
    if (mergedEnd < mergedStart) {
      res.status(400).json({ error: 'A data final não pode ser anterior à data inicial.' });
      return;
    }

    db.unavailabilities[idx] = {
      ...existing,
      personId: user.role === 'lider' ? requestedPersonId : memberPersonId!,
      type: mergedType,
      startDate: mergedStart,
      endDate: mergedEnd,
      reason,
    };

    saveDbToDisk(db);
    const visible = user.role === 'lider'
      ? db.unavailabilities
      : db.unavailabilities.filter((u) => u.personId === memberPersonId);
    res.json({ item: db.unavailabilities[idx], unavailabilities: visible });
  });

  app.delete('/api/unavailabilities/:id', requireAuth(false), requireLinkedMemberOrLeader, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const memberPersonId = getLinkedPersonForUser(user)?.id;
    const { id } = req.params;
    const idx = db.unavailabilities.findIndex((u) => u.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Registro não encontrado.' });
      return;
    }
    const existing = db.unavailabilities[idx];
    if (user.role === 'membro' && (!memberPersonId || existing.personId !== memberPersonId)) {
      res.status(403).json({ error: 'Você não tem permissão para remover indisponibilidades de outros integrantes.' });
      return;
    }

    db.unavailabilities.splice(idx, 1);
    saveDbToDisk(db);

    const visible = user.role === 'lider'
      ? db.unavailabilities
      : db.unavailabilities.filter((u) => u.personId === memberPersonId);
    res.json({ unavailabilities: visible, snapshot: { idx, deletedItem: existing } });
  });

  app.post('/api/unavailabilities/restore', requireAuth(false), requireLinkedMemberOrLeader, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const memberPersonId = getLinkedPersonForUser(user)?.id;
    const { idx, deletedItem } = req.body ?? {};
    if (!deletedItem || typeof deletedItem.id !== 'string' || typeof deletedItem.personId !== 'string') {
      res.status(400).json({ error: 'Dados inválidos para restauração.' });
      return;
    }
    if (user.role === 'membro' && (!memberPersonId || deletedItem.personId !== memberPersonId)) {
      res.status(403).json({ error: 'Sem permissão para restaurar indisponibilidade de outro integrante.' });
      return;
    }

    if (!db.unavailabilities.some((u) => u.id === deletedItem.id)) {
      const insertAt = typeof idx === 'number' ? Math.max(0, Math.min(idx, db.unavailabilities.length)) : 0;
      db.unavailabilities.splice(insertAt, 0, deletedItem);
    }

    saveDbToDisk(db);
    const visible = user.role === 'lider'
      ? db.unavailabilities
      : db.unavailabilities.filter((u) => u.personId === memberPersonId);
    res.json({ unavailabilities: visible });
  });

  // =========================================================================
  // SONGS ROUTES (READ: ALL AUTH; WRITE: LÍDER & LINKED MEMBRO ONLY)
  // =========================================================================
  app.get('/api/songs', requireAuth(false), (_req, res) => {
    res.json({ songs: db.songs });
  });

  app.post('/api/songs', requireAuth(false), requireLinkedMemberOrLeader, (req, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const artist = typeof req.body?.artist === 'string' ? req.body.artist.trim() : '';
    const originalKey = typeof req.body?.originalKey === 'string' ? req.body.originalKey.trim() || 'C' : 'C';
    const churchKey = typeof req.body?.churchKey === 'string' ? req.body.churchKey.trim() || originalKey : originalKey;
    const bpm = typeof req.body?.bpm === 'number' && !Number.isNaN(req.body.bpm) ? req.body.bpm : undefined;
    const status = ['conhecida', 'nova', 'precisa_ensaio'].includes(req.body?.status)
      ? req.body.status
      : 'conhecida';
    const chords = typeof req.body?.chords === 'string' ? req.body.chords.trim() || undefined : undefined;
    const lyrics = typeof req.body?.lyrics === 'string' ? req.body.lyrics.trim() || undefined : undefined;
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() || undefined : undefined;

    if (!title || !artist) {
      res.status(400).json({ error: 'Nome da música e artista são obrigatórios.' });
      return;
    }

    const linksCheck = validateAndNormalizeSongLinks(req.body);
    if (!linksCheck.ok || !linksCheck.links) {
      res.status(400).json({ error: linksCheck.error || 'Links inválidos.' });
      return;
    }
    const links = linksCheck.links;

    const newSong: Song = {
      id: `song-${Date.now()}`,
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
    saveDbToDisk(db);
    res.status(201).json({ song: newSong, songs: db.songs });
  });

  app.put('/api/songs/:id', requireAuth(false), requireLinkedMemberOrLeader, (req, res) => {
    const { id } = req.params;
    const idx = db.songs.findIndex((s) => s.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Música não encontrada.' });
      return;
    }

    const existing = db.songs[idx];
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : existing.title;
    const artist = typeof req.body?.artist === 'string' ? req.body.artist.trim() : existing.artist;
    if (!title || !artist) {
      res.status(400).json({ error: 'Nome da música e artista são obrigatórios.' });
      return;
    }

    const linksCheck = validateAndNormalizeSongLinks(req.body, existing);
    if (!linksCheck.ok || !linksCheck.links) {
      res.status(400).json({ error: linksCheck.error || 'Links inválidos.' });
      return;
    }
    const links = linksCheck.links;

    db.songs[idx] = {
      ...existing,
      title,
      artist,
      originalKey: typeof req.body?.originalKey === 'string' ? req.body.originalKey.trim() || 'C' : existing.originalKey,
      churchKey: typeof req.body?.churchKey === 'string' ? req.body.churchKey.trim() || 'C' : existing.churchKey,
      bpm: typeof req.body?.bpm === 'number' && !Number.isNaN(req.body.bpm) ? req.body.bpm : undefined,
      links,
      linkUrl: links[0]?.url,
      linkType: links[0]?.type,
      status: ['conhecida', 'nova', 'precisa_ensaio'].includes(req.body?.status) ? req.body.status : existing.status,
      chords: typeof req.body?.chords === 'string' ? req.body.chords.trim() || undefined : undefined,
      lyrics: typeof req.body?.lyrics === 'string' ? req.body.lyrics.trim() || undefined : undefined,
      notes: typeof req.body?.notes === 'string' ? req.body.notes.trim() || undefined : undefined,
    };

    saveDbToDisk(db);
    res.json({ song: db.songs[idx], songs: db.songs });
  });

  app.delete('/api/songs/:id', requireAuth(false), requireLinkedMemberOrLeader, (req, res) => {
    const { id } = req.params;
    const songIndex = db.songs.findIndex((s) => s.id === id);
    if (songIndex === -1) {
      res.status(404).json({ error: 'Música não encontrada.' });
      return;
    }

    const deletedSong = db.songs[songIndex];
    const affectedScales = db.scales
      .filter((sc) => sc.songs.some((item) => item.songId === id))
      .map((sc) => ({
        scaleId: sc.id,
        previousSongs: sc.songs,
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

    saveDbToDisk(db);
    res.json({
      songs: db.songs,
      scales: db.scales,
      snapshot: { songIndex, deletedSong, affectedScales },
    });
  });

  app.post('/api/songs/restore', requireAuth(false), requireLinkedMemberOrLeader, (req, res) => {
    const { songIndex, deletedSong, affectedScales } = req.body ?? {};
    if (!deletedSong || typeof deletedSong.id !== 'string') {
      res.status(400).json({ error: 'Dados inválidos para restauração.' });
      return;
    }

    if (!db.songs.some((s) => s.id === deletedSong.id)) {
      const idx = typeof songIndex === 'number' ? Math.max(0, Math.min(songIndex, db.songs.length)) : 0;
      db.songs.splice(idx, 0, deletedSong);
    }

    if (Array.isArray(affectedScales)) {
      db.scales = db.scales.map((sc) => {
        const match = affectedScales.find((a: { scaleId: string }) => a.scaleId === sc.id);
        if (!match || !Array.isArray(match.previousSongs)) return sc;
        return {
          ...sc,
          songs: match.previousSongs,
          status: computeScaleStatus(sc.participants, match.previousSongs),
        };
      });
    }

    saveDbToDisk(db);
    res.json({ songs: db.songs, scales: db.scales });
  });

  // =========================================================================
  // SCALES ROUTES (READ: ALL; ADMIN MUTATIONS: LÍDER ONLY; ADD SONGS: ALL)
  // =========================================================================
  app.get('/api/scales', requireAuth(false), (_req, res) => {
    res.json({ scales: db.scales });
  });

  // Personal scales for the currently authenticated user (strictly server-derived linked musician)
  app.get('/api/my-scales', requireAuth(false), (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    // Never trust client query/body personId or userId; resolve strictly from authenticated user
    const linkedPerson = getLinkedPersonForUser(user);

    if (!linkedPerson) {
      res.json({
        linked: false,
        person: null,
        scales: [],
      });
      return;
    }

    const functionMap = new Map(db.functions.map((f) => [f.id, f]));
    const myScales = db.scales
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

    res.json({
      linked: true,
      person: {
        id: linkedPerson.id,
        name: linkedPerson.name,
      },
      scales: myScales,
    });
  });

  app.post('/api/scales', requireAuth(false), requireLeader, (req, res) => {
    const date = typeof req.body?.date === 'string' ? req.body.date : '';
    const occasion = req.body?.occasion;
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() || undefined : undefined;
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() || undefined : undefined;

    const todayStr = getTodayDateStr();
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < todayStr) {
      res.status(400).json({ error: 'Não é possível cadastrar uma escala para uma data que já passou.' });
      return;
    }

    if (!OCCASION_OPTIONS.includes(occasion)) {
      res.status(400).json({ error: 'Ocasião inválida.' });
      return;
    }
    if (!isOccasionAllowedForDate(date, occasion)) {
      res.status(400).json({
        error: getIncompatibleOccasionMessage(date, occasion),
        code: 'INCOMPATIBLE_OCCASION_FOR_DATE',
      });
      return;
    }
    if (occasion === 'Outra (evento especial)' && !title) {
      res.status(400).json({ error: 'Informe um título para identificar a ocasião especial.' });
      return;
    }

    if (findDuplicateOccasionScale(db.scales, date, occasion)) {
      res.status(409).json({
        error: getDuplicateOccasionMessage(date, occasion),
        code: 'DUPLICATE_OCCASION_ON_DATE',
      });
      return;
    }

    const partCheck = validateScaleParticipants(req.body?.participants ?? [], date);
    if (!partCheck.ok || !partCheck.cleaned) {
      res.status(400).json({ error: partCheck.error });
      return;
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
    saveDbToDisk(db);
    res.status(201).json({ scale: newScale, scales: db.scales });
  });

  app.put('/api/scales/:id', requireAuth(false), requireLeader, (req, res) => {
    const { id } = req.params;
    const idx = db.scales.findIndex((s) => s.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Escala não encontrada.' });
      return;
    }

    const existing = db.scales[idx];
    const date = typeof req.body?.date === 'string' ? req.body.date : existing.date;
    const occasion = req.body?.occasion ?? existing.occasion;
    const title = req.body?.title !== undefined
      ? typeof req.body.title === 'string' ? req.body.title.trim() || undefined : undefined
      : existing.title;
    const notes = req.body?.notes !== undefined
      ? typeof req.body.notes === 'string' ? req.body.notes.trim() || undefined : undefined
      : existing.notes;

    const todayStr = getTodayDateStr();
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < todayStr) {
      res.status(400).json({ error: 'Não é possível salvar ou alterar uma escala para uma data que já passou.' });
      return;
    }

    if (!OCCASION_OPTIONS.includes(occasion)) {
      res.status(400).json({ error: 'Ocasião inválida.' });
      return;
    }
    if (!isOccasionAllowedForDate(date, occasion)) {
      res.status(400).json({
        error: getIncompatibleOccasionMessage(date, occasion),
        code: 'INCOMPATIBLE_OCCASION_FOR_DATE',
      });
      return;
    }
    if (occasion === 'Outra (evento especial)' && !title) {
      res.status(400).json({ error: 'Informe um título para identificar a ocasião especial.' });
      return;
    }

    if (findDuplicateOccasionScale(db.scales, date, occasion, id)) {
      res.status(409).json({
        error: getDuplicateOccasionMessage(date, occasion),
        code: 'DUPLICATE_OCCASION_ON_DATE',
      });
      return;
    }

    const partCheck = validateScaleParticipants(req.body?.participants ?? existing.participants, date);
    if (!partCheck.ok || !partCheck.cleaned) {
      res.status(400).json({ error: partCheck.error });
      return;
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
    saveDbToDisk(db);
    res.json({ scale: updated, scales: db.scales });
  });

  app.delete('/api/scales/:id', requireAuth(false), requireLeader, (req, res) => {
    const { id } = req.params;
    const scaleIndex = db.scales.findIndex((s) => s.id === id);
    if (scaleIndex === -1) {
      res.status(404).json({ error: 'Escala não encontrada.' });
      return;
    }

    const deletedScale = db.scales[scaleIndex];
    db.scales.splice(scaleIndex, 1);
    saveDbToDisk(db);

    res.json({
      scales: db.scales,
      snapshot: { scaleIndex, deletedScale },
    });
  });

  app.post('/api/scales/restore', requireAuth(false), requireLeader, (req, res) => {
    const { scaleIndex, deletedScale } = req.body ?? {};
    if (!deletedScale || typeof deletedScale.id !== 'string') {
      res.status(400).json({ error: 'Dados inválidos para restauração.' });
      return;
    }

    if (!db.scales.some((s) => s.id === deletedScale.id)) {
      if (
        typeof deletedScale.date !== 'string' ||
        !OCCASION_OPTIONS.includes(deletedScale.occasion) ||
        !isOccasionAllowedForDate(deletedScale.date, deletedScale.occasion)
      ) {
        res.status(400).json({
          error:
            typeof deletedScale.date === 'string' && OCCASION_OPTIONS.includes(deletedScale.occasion)
              ? getIncompatibleOccasionMessage(deletedScale.date, deletedScale.occasion)
              : 'Dados inválidos para restauração.',
          code: 'INCOMPATIBLE_OCCASION_FOR_DATE',
        });
        return;
      }
      if (
        findDuplicateOccasionScale(db.scales, deletedScale.date, deletedScale.occasion, deletedScale.id)
      ) {
        res.status(409).json({
          error: getDuplicateOccasionMessage(deletedScale.date, deletedScale.occasion),
          code: 'DUPLICATE_OCCASION_ON_DATE',
        });
        return;
      }
      const idx = typeof scaleIndex === 'number' ? Math.max(0, Math.min(scaleIndex, db.scales.length)) : db.scales.length;
      db.scales.splice(idx, 0, deletedScale);
    }

    saveDbToDisk(db);
    res.json({ scales: db.scales });
  });

  // Update songs in scale repertoire (Líder & Linked Membro: add, delete, reorder; Unlinked user: blocked)
  app.put('/api/scales/:id/songs', requireAuth(false), requireLinkedMemberOrLeader, (req: AuthenticatedRequest, res) => {
    const { id } = req.params;
    const idx = db.scales.findIndex((s) => s.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Escala não encontrada.' });
      return;
    }

    const existing = db.scales[idx];
    const incoming = Array.isArray(req.body?.songs) ? req.body.songs : null;
    if (!incoming) {
      res.status(400).json({ error: 'Lista de músicas inválida.' });
      return;
    }

    const validSongSet = new Set(db.songs.map((s) => s.id));
    const cleanedSongs: ScaleSongItem[] = [];
    const seenIds = new Set<string>();
    for (const item of incoming) {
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

    saveDbToDisk(db);
    res.json({ scale: db.scales[idx], scales: db.scales });
  });

  // =========================================================================
  // SETTINGS ROUTES (LÍDER ONLY)
  // =========================================================================
  app.put('/api/settings', requireAuth(false), requireLeader, (req, res) => {
    const churchName = typeof req.body?.churchName === 'string' ? req.body.churchName.trim() : db.settings.churchName;
    const ministryName = typeof req.body?.ministryName === 'string' ? req.body.ministryName.trim() : db.settings.ministryName;
    const leaderName = typeof req.body?.leaderName === 'string' ? req.body.leaderName.trim() : db.settings.leaderName;
    const rawLeaderPhone = typeof req.body?.leaderPhone === 'string' ? req.body.leaderPhone.trim() : db.settings.leaderPhone;
    if (rawLeaderPhone && !isValidBrPhone(rawLeaderPhone)) {
      res.status(400).json({ error: 'Informe um telefone de contato válido com DDD.' });
      return;
    }
    const leaderPhone = rawLeaderPhone ? normalizePhoneDigits(rawLeaderPhone) : '';

    if (!churchName || !ministryName || !leaderName) {
      res.status(400).json({ error: 'Nome da igreja, ministério e líder são obrigatórios.' });
      return;
    }

    const updated: MinistrySettings = { churchName, ministryName, leaderName, leaderPhone };
    db.settings = updated;
    saveDbToDisk(db);
    res.json({ settings: updated });
  });

  app.post('/api/settings/reset', requireAuth(false), requireLeader, (_req, res) => {
    db.people = structuredClone(INITIAL_PEOPLE);
    db.functions = structuredClone(INITIAL_FUNCTIONS);
    db.unavailabilities = structuredClone(INITIAL_UNAVAILABILITIES);
    db.songs = structuredClone(INITIAL_SONGS).map((s) => ({
      ...s,
      links: getSongLinks(s),
    }));
    db.scales = structuredClone(INITIAL_SCALES);
    db.settings = structuredClone(INITIAL_SETTINGS);
    for (const u of db.users) {
      u.personId = undefined;
    }
    saveDbToDisk(db);
    res.json({
      people: db.people,
      functions: db.functions,
      unavailabilities: db.unavailabilities,
      songs: db.songs,
      scales: db.scales,
      settings: db.settings,
      users: db.users.map(toPublicUser),
    });
  });

  // Unknown API route returns JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint não encontrado.' });
  });

  // Ensure API errors always return JSON rather than Express default HTML
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (!req.path.startsWith('/api')) {
      next(err);
      return;
    }
    console.error('Unhandled API error:', err);
    const status =
      typeof (err as { status?: number })?.status === 'number'
        ? (err as { status: number }).status
        : 500;
    const message =
      status === 400
        ? 'Dados inválidos enviados na requisição.'
        : 'Erro interno ao processar a solicitação no servidor.';
    res.status(status).json({ error: message });
  });

  const httpServer = http.createServer(app);

  // Mount Vite middleware in dev, or serve dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Louvor+ server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

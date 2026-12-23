import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { getSetting, setSetting } from './db.js';

const COOKIE_NAME = 'spotilike_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function getSigningSecret(): string {
  let secret = getSetting('session_signing_secret');
  if (!secret) {
    secret = crypto.randomBytes(32).toString('hex');
    setSetting('session_signing_secret', secret);
  }
  return secret;
}

export function hashPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPasscode(passcode: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const actual = crypto.scryptSync(passcode, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export function isPasscodeEnabled(): boolean {
  return Boolean(getSetting('app_passcode_hash'));
}

export function setAppPasscode(passcode: string): void {
  const clean = passcode.trim();
  if (!clean) {
    setSetting('app_passcode_hash', '');
    return;
  }
  setSetting('app_passcode_hash', hashPasscode(clean));
}

export function createSessionCookieValue(): string {
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const payload = String(expiresAt);
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('hex');
  return `${payload}.${sig}`;
}

export function parseCookie(req: Request, name: string): string | null {
  const raw = req.headers.cookie;
  if (!raw) return null;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return null;
}

export function isRequestUnlocked(req: Request): boolean {
  if (!isPasscodeEnabled()) return true;
  const token = parseCookie(req, COOKIE_NAME);
  if (!token) return false;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  const expiresAt = Number(payload);
  if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) return false;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('hex');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function setSessionCookie(res: Response): void {
  const val = createSessionCookieValue();
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(val)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
  );
}

export function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
  );
}

export function requireUnlockedMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!isPasscodeEnabled()) return next();
  if (
    req.path === '/health' ||
    req.path === '/auth/callback' ||
    req.path.startsWith('/lock/')
  ) {
    return next();
  }
  if (isRequestUnlocked(req)) return next();
  res.status(401).json({ error: 'Spotilike is locked. Enter your passcode to continue.', locked: true });
}

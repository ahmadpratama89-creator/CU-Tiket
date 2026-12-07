import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import {
  checkSupabaseAdminProfile,
  claimAdminCredential,
  getAdminCredential,
  getStorageHealth,
  getSupabaseAuthClient,
  hasSupabaseProfilesTable,
  resolveSupabaseEnv,
} from './store.ts';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

// Rate limiting for admin login attempts
const loginAttempts = new Map<string, { count: number; lockedUntil: number }>();

function getSigningSecret(): string {
  const explicit = process.env.SESSION_SECRET?.trim();
  if (explicit) return explicit;
  const { serviceKey } = resolveSupabaseEnv();
  if (serviceKey) {
    return crypto
      .createHmac('sha256', 'funwalk-serverless-session-v1')
      .update(serviceKey)
      .digest('hex');
  }
  return EPHEMERAL_SECRET;
}

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasswordHash(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

interface AdminTokenPayload {
  sub: string;
  uid?: string;
  role: 'admin';
  iat: number;
  exp: number;
}

export function signAdminToken(
  username: string,
  uid?: string,
): { token: string; expiresAt: string } {
  const now = Date.now();
  const payload: AdminTokenPayload = {
    sub: username,
    uid,
    role: 'admin',
    iat: now,
    exp: now + TOKEN_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload)
    .digest('base64url');
  return {
    token: `${encodedPayload}.${sig}`,
    expiresAt: new Date(payload.exp).toISOString(),
  };
}

export function verifyAdminToken(token: string): AdminTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, sig] = parts;
  if (!encodedPayload || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload)
    .digest('base64url');

  if (!constantTimeEquals(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8'),
    ) as AdminTokenPayload;
    if (parsed.role !== 'admin' || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export interface AdminAuthRequest extends Request {
  adminUser?: string;
  adminUserId?: string;
}

export function requireAdminAuth(req: AdminAuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Sesi admin diperlukan. Silakan login terlebih dahulu.' });
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const verified = verifyAdminToken(token);
  if (!verified) {
    return res.status(401).json({ error: 'Sesi admin tidak valid atau sudah kedaluwarsa.' });
  }
  req.adminUser = verified.sub;
  req.adminUserId = verified.uid;
  next();
}

export async function getAdminAuthMode(): Promise<{
  mode: 'env' | 'supabase_auth' | 'claimed' | 'unclaimed';
  usernameHint?: string;
  supabaseConnected?: boolean;
  connectionHint?: string;
}> {
  const health = await getStorageHealth();
  const connectionHint =
    !health.connected || health.storage !== 'supabase'
      ? health.error ||
        'Koneksi ke database Supabase belum aktif di environment server. Pastikan SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, dan SUPABASE_ANON_KEY telah diatur di Environment Variables Vercel.'
      : undefined;

  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    return {
      mode: 'env',
      usernameHint: process.env.ADMIN_USERNAME?.trim() || 'admin',
      supabaseConnected: health.storage === 'supabase' && health.connected,
      connectionHint,
    };
  }
  const sbReady = await hasSupabaseProfilesTable();
  if (sbReady) {
    return { mode: 'supabase_auth', supabaseConnected: true };
  }
  const stored = await getAdminCredential();
  if (stored) {
    return {
      mode: 'claimed',
      usernameHint: stored.username,
      supabaseConnected: false,
      connectionHint,
    };
  }
  return {
    mode: 'unclaimed',
    supabaseConnected: false,
    connectionHint,
  };
}

export async function setupInitialAdmin(usernameInput: string, passwordInput: string) {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    return {
      status: 409,
      body: { error: 'Password admin sudah dikonfigurasi melalui pengaturan server.' },
    };
  }
  const sbReady = await hasSupabaseProfilesTable();
  if (sbReady) {
    return {
      status: 409,
      body: {
        error: 'Autentikasi admin terhubung ke akun Supabase terdaftar. Silakan login menggunakan email & password admin Supabase.',
      },
    };
  }

  const existing = await getAdminCredential();
  if (existing) {
    return {
      status: 409,
      body: { error: 'Akun admin sudah pernah dibuat. Silakan login menggunakan password admin.' },
    };
  }

  const username = usernameInput.trim() || 'admin';
  if (username.length < 3 || username.length > 40) {
    return { status: 400, body: { error: 'Username admin harus antara 3 hingga 40 karakter.' } };
  }
  if (passwordInput.length < 8 || passwordInput.length > 128) {
    return { status: 400, body: { error: 'Password admin minimal 8 karakter.' } };
  }

  const passwordHash = hashPassword(passwordInput);
  const claimed = await claimAdminCredential(username, passwordHash);
  if (!claimed) {
    return {
      status: 409,
      body: { error: 'Akun admin sudah diklaim terlebih dahulu. Silakan login.' },
    };
  }

  const session = signAdminToken(username);
  return {
    status: 201,
    body: {
      token: session.token,
      expiresAt: session.expiresAt,
      username,
    },
  };
}

export async function loginAdmin(
  clientIp: string,
  usernameInput: string,
  passwordInput: string,
) {
  const now = Date.now();
  const key = clientIp || 'default';
  const attempt = loginAttempts.get(key);
  if (attempt && attempt.lockedUntil > now) {
    const waitSec = Math.ceil((attempt.lockedUntil - now) / 1000);
    return {
      status: 429,
      body: {
        error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${waitSec} detik.`,
      },
    };
  }

  const envPass = process.env.ADMIN_PASSCODE?.trim();
  const username = usernameInput.trim() || 'admin';

  if (envPass) {
    const expectedUser = process.env.ADMIN_USERNAME?.trim() || 'admin';
    const userOk = constantTimeEquals(username.toLowerCase(), expectedUser.toLowerCase());
    const passOk = constantTimeEquals(passwordInput, envPass);
    if (!userOk || !passOk) {
      recordFailedLogin(key, attempt, now);
      return { status: 401, body: { error: 'Username atau password admin salah.' } };
    }
    loginAttempts.delete(key);
    const session = signAdminToken(expectedUser);
    return {
      status: 200,
      body: { token: session.token, expiresAt: session.expiresAt, username: expectedUser },
    };
  }

  const sbReady = await hasSupabaseProfilesTable();
  const sbAuth = getSupabaseAuthClient();
  if (sbReady && sbAuth) {
    if (!username.includes('@')) {
      return {
        status: 400,
        body: { error: 'Masukkan email akun admin Supabase yang terdaftar.' },
      };
    }
    const { data, error } = await sbAuth.auth.signInWithPassword({
      email: username,
      password: passwordInput,
    });
    if (error || !data.user) {
      recordFailedLogin(key, attempt, now);
      return {
        status: 401,
        body: { error: 'Email atau password admin Supabase tidak cocok.' },
      };
    }

    const roleCheck = await checkSupabaseAdminProfile(data.user.id);
    if (!roleCheck.allowed) {
      recordFailedLogin(key, attempt, now);
      return {
        status: 403,
        body: { error: 'Akun Anda tidak memiliki hak akses admin / operator event.' },
      };
    }

    loginAttempts.delete(key);
    const displayName = roleCheck.displayName || username;
    const session = signAdminToken(displayName, data.user.id);
    return {
      status: 200,
      body: {
        token: session.token,
        expiresAt: session.expiresAt,
        username: displayName,
      },
    };
  }

  const stored = await getAdminCredential();
  if (!stored) {
    return {
      status: 400,
      body: { error: 'Akun admin belum diaktivasi. Silakan buat password admin terlebih dahulu.' },
    };
  }

  const userOk = constantTimeEquals(username.toLowerCase(), stored.username.toLowerCase());
  const passOk = verifyPasswordHash(passwordInput, stored.passwordHash);
  if (!userOk || !passOk) {
    recordFailedLogin(key, attempt, now);
    return { status: 401, body: { error: 'Username atau password admin salah.' } };
  }

  loginAttempts.delete(key);
  const session = signAdminToken(stored.username);
  return {
    status: 200,
    body: { token: session.token, expiresAt: session.expiresAt, username: stored.username },
  };
}

function recordFailedLogin(
  key: string,
  attempt: { count: number; lockedUntil: number } | undefined,
  now: number,
) {
  const prevCount = attempt && attempt.lockedUntil <= now ? attempt.count : 0;
  const nextCount = prevCount + 1;
  loginAttempts.set(key, {
    count: nextCount,
    lockedUntil: nextCount >= 5 ? now + 10 * 60 * 1000 : 0,
  });
}

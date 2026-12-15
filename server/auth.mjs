import crypto from 'node:crypto';

const SESSION_COOKIE = 'mf_session';
const SESSION_TTL_DAYS = 30;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, storedHash) {
  const [salt, keyHex] = String(storedHash).split(':');
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

export function validateCredentials(username, password) {
  const trimmed = typeof username === 'string' ? username.trim() : '';
  if (!/^[a-zA-Z0-9._-]{3,32}$/.test(trimmed)) {
    return {
      ok: false,
      error: 'Username must be 3–32 characters (letters, numbers, ., _, -).',
    };
  }
  if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
    return {
      ok: false,
      error: 'Password must be at least 6 characters long.',
    };
  }
  return { ok: true, username: trimmed };
}

export function createSession(db, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  db.prepare(
    'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
  ).run(token, userId, now.toISOString(), expiresAt.toISOString());

  return { token, expiresAt };
}

export function parseSessionToken(req) {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }

  const cookieHeader = req.headers.cookie;
  if (typeof cookieHeader !== 'string') return null;

  for (const part of cookieHeader.split(';')) {
    const [rawName, ...rest] = part.trim().split('=');
    if (rawName === SESSION_COOKIE) {
      return decodeURIComponent(rest.join('='));
    }
  }
  return null;
}

export function buildSessionCookie(token, maxAgeSeconds = SESSION_TTL_DAYS * 24 * 60 * 60) {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}`;
}

export function clearSessionCookie() {
  return `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;
}

export function getAuthenticatedUser(db, req) {
  const token = parseSessionToken(req);
  if (!token) return null;

  const row = db
    .prepare(
      `SELECT u.id, u.username, u.email, u.display_name, u.avatar_url, u.google_sub, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`,
    )
    .get(token);

  if (!row) return null;

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }

  return {
    id: row.id,
    username: row.username,
    email: row.email ?? null,
    displayName: row.display_name ?? null,
    avatarUrl: row.avatar_url ?? null,
    authProvider: row.google_sub ? 'google' : 'password',
    token,
  };
}

export async function verifyGoogleIdToken(idToken, expectedClientId) {
  if (typeof idToken !== 'string' || !idToken.trim()) {
    throw new Error('Missing Google credential token.');
  }

  const url = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken.trim())}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('Google token verification failed.');
  }

  const payload = await response.json();
  if (expectedClientId && payload.aud !== expectedClientId) {
    throw new Error('Google token audience mismatch.');
  }
  if (payload.email_verified !== true && payload.email_verified !== 'true') {
    throw new Error('Google account email is not verified.');
  }
  if (!payload.sub) {
    throw new Error('Google token missing subject identifier.');
  }

  return {
    sub: String(payload.sub),
    email: typeof payload.email === 'string' ? payload.email : '',
    name: typeof payload.name === 'string' ? payload.name : '',
    picture: typeof payload.picture === 'string' ? payload.picture : '',
  };
}

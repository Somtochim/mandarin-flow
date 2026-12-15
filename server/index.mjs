import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildSessionCookie,
  clearSessionCookie,
  createSession,
  getAuthenticatedUser,
  hashPassword,
  parseSessionToken,
  validateCredentials,
  verifyGoogleIdToken,
  verifyPassword,
} from './auth.mjs';
import { openDatabase } from './db.mjs';
import { createDefaultProgress, mergeProgress, normalizeProgress } from './merge.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DIST_DIR = path.resolve(__dirname, '../dist');
const DEFAULT_DB_PATH = path.resolve(__dirname, '../data/mandarin-flow.db');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 512 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function getOrCreateUserProgress(db, userId) {
  const row = db.prepare('SELECT data_json, updated_at FROM progress WHERE user_id = ?').get(userId);
  if (row) {
    try {
      return {
        progress: normalizeProgress(JSON.parse(row.data_json)),
        updatedAt: row.updated_at,
      };
    } catch {
      // Fallback to default if corrupted
    }
  }
  const initial = createDefaultProgress();
  const updatedAt = new Date().toISOString();
  db.prepare(
    'INSERT OR REPLACE INTO progress (user_id, data_json, updated_at) VALUES (?, ?, ?)',
  ).run(userId, JSON.stringify(initial), updatedAt);
  return { progress: initial, updatedAt };
}

function saveUserProgress(db, userId, progressObj) {
  const normalized = normalizeProgress(progressObj);
  const updatedAt = new Date().toISOString();
  db.prepare(
    'INSERT OR REPLACE INTO progress (user_id, data_json, updated_at) VALUES (?, ?, ?)',
  ).run(userId, JSON.stringify(normalized), updatedAt);
  return { progress: normalized, updatedAt };
}

function serveStatic(req, res, distDir) {
  if (!fs.existsSync(distDir)) {
    sendJson(res, 404, { error: 'Frontend build not found. Run npm run build or use Vite dev server.' });
    return;
  }

  const reqPath = (req.url || '/').split('?')[0];
  const safeRelative = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(distDir, safeRelative === '/' ? 'index.html' : safeRelative);

  if (!filePath.startsWith(distDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(distDir, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': contentType });
  fs.createReadStream(filePath).pipe(res);
}

function generateUniqueUsername(db, email, name) {
  const rawBase = (email ? email.split('@')[0] : name || 'learner')
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  const base = rawBase.length >= 3 ? rawBase : `learner_${crypto.randomBytes(2).toString('hex')}`;

  if (!db.prepare('SELECT id FROM users WHERE username = ?').get(base)) {
    return base;
  }

  for (let i = 0; i < 10; i += 1) {
    const candidate = `${base.slice(0, 26)}_${crypto.randomInt(100, 9999)}`;
    if (!db.prepare('SELECT id FROM users WHERE username = ?').get(candidate)) {
      return candidate;
    }
  }
  return `user_${crypto.randomUUID().slice(0, 8)}`;
}

function serializeUser(row) {
  return {
    id: row.id,
    username: row.username,
    email: row.email ?? null,
    displayName: row.displayName ?? row.display_name ?? null,
    avatarUrl: row.avatarUrl ?? row.avatar_url ?? null,
    authProvider: row.authProvider ?? (row.google_sub ? 'google' : 'password'),
  };
}

export function createAppServer({
  dbPath = DEFAULT_DB_PATH,
  distDir = DEFAULT_DIST_DIR,
  googleClientId = process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || '',
  verifyGoogleToken = verifyGoogleIdToken,
} = {}) {
  const db = openDatabase(dbPath);

  const server = http.createServer(async (req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    const method = req.method || 'GET';

    try {
      if (urlPath === '/api/health' && method === 'GET') {
        sendJson(res, 200, { ok: true });
        return;
      }

      if (urlPath === '/api/auth/config' && method === 'GET') {
        sendJson(res, 200, { googleClientId });
        return;
      }

      if (urlPath === '/api/auth/google' && method === 'POST') {
        const body = await readJsonBody(req);
        let profile;
        try {
          profile = await verifyGoogleToken(body.credential, googleClientId || undefined);
        } catch (err) {
          sendJson(res, 401, {
            error: err instanceof Error ? err.message : 'Invalid Google credential.',
          });
          return;
        }

        let userRow = db
          .prepare(
            'SELECT id, username, email, display_name, avatar_url, google_sub FROM users WHERE google_sub = ?',
          )
          .get(profile.sub);

        if (!userRow && profile.email) {
          const byEmail = db
            .prepare(
              'SELECT id, username, email, display_name, avatar_url, google_sub FROM users WHERE email = ? COLLATE NOCASE',
            )
            .get(profile.email);
          if (byEmail) {
            db.prepare(
              'UPDATE users SET google_sub = ?, display_name = COALESCE(display_name, ?), avatar_url = COALESCE(avatar_url, ?) WHERE id = ?',
            ).run(profile.sub, profile.name || null, profile.picture || null, byEmail.id);
            userRow = {
              ...byEmail,
              google_sub: profile.sub,
              display_name: byEmail.display_name || profile.name || null,
              avatar_url: byEmail.avatar_url || profile.picture || null,
            };
          }
        }

        if (!userRow) {
          const userId = crypto.randomUUID();
          const username = generateUniqueUsername(db, profile.email, profile.name);
          const nowIso = new Date().toISOString();
          db.prepare(
            'INSERT INTO users (id, username, password_hash, google_sub, email, display_name, avatar_url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          ).run(
            userId,
            username,
            '!google-oauth',
            profile.sub,
            profile.email || null,
            profile.name || null,
            profile.picture || null,
            nowIso,
          );
          userRow = {
            id: userId,
            username,
            email: profile.email || null,
            display_name: profile.name || null,
            avatar_url: profile.picture || null,
            google_sub: profile.sub,
          };
          saveUserProgress(db, userId, createDefaultProgress());
        } else {
          db.prepare(
            'UPDATE users SET email = COALESCE(?, email), display_name = COALESCE(?, display_name), avatar_url = COALESCE(?, avatar_url) WHERE id = ?',
          ).run(profile.email || null, profile.name || null, profile.picture || null, userRow.id);
        }

        const existingState = getOrCreateUserProgress(db, userRow.id);
        let finalState = existingState;

        if (body.guestProgress && typeof body.guestProgress === 'object') {
          const guest = normalizeProgress(body.guestProgress);
          if (
            guest.totalXp > 0 ||
            guest.completedLessonIds.length > 0 ||
            Object.keys(guest.activityByDate).length > 0
          ) {
            const merged = mergeProgress(existingState.progress, guest, false);
            finalState = saveUserProgress(db, userRow.id, merged);
          }
        }

        const { token } = createSession(db, userRow.id);
        sendJson(
          res,
          200,
          {
            user: serializeUser(userRow),
            progress: finalState.progress,
            updatedAt: finalState.updatedAt,
          },
          { 'Set-Cookie': buildSessionCookie(token) },
        );
        return;
      }

      if (urlPath === '/api/auth/register' && method === 'POST') {
        const body = await readJsonBody(req);
        const validation = validateCredentials(body.username, body.password);
        if (!validation.ok) {
          sendJson(res, 400, { error: validation.error });
          return;
        }

        const existing = db
          .prepare('SELECT id FROM users WHERE username = ?')
          .get(validation.username);
        if (existing) {
          sendJson(res, 409, { error: 'That username is already taken. Try signing in instead.' });
          return;
        }

        const userId = crypto.randomUUID();
        const passwordHash = hashPassword(body.password);
        const nowIso = new Date().toISOString();

        db.prepare(
          'INSERT INTO users (id, username, password_hash, created_at) VALUES (?, ?, ?, ?)',
        ).run(userId, validation.username, passwordHash, nowIso);

        const { progress, updatedAt } = saveUserProgress(
          db,
          userId,
          body.initialProgress ?? createDefaultProgress(),
        );
        const { token } = createSession(db, userId);

        sendJson(
          res,
          201,
          { user: { id: userId, username: validation.username }, progress, updatedAt },
          { 'Set-Cookie': buildSessionCookie(token) },
        );
        return;
      }

      if (urlPath === '/api/auth/login' && method === 'POST') {
        const body = await readJsonBody(req);
        const username = typeof body.username === 'string' ? body.username.trim() : '';
        const password = typeof body.password === 'string' ? body.password : '';

        const userRow = db
          .prepare('SELECT id, username, password_hash FROM users WHERE username = ?')
          .get(username);

        if (!userRow || !verifyPassword(password, userRow.password_hash)) {
          sendJson(res, 401, { error: 'Invalid username or password.' });
          return;
        }

        const existingState = getOrCreateUserProgress(db, userRow.id);
        let finalState = existingState;

        // If the browser has guest progress (XP or completed lessons), merge it cleanly on sign-in
        if (body.guestProgress && typeof body.guestProgress === 'object') {
          const guest = normalizeProgress(body.guestProgress);
          if (guest.totalXp > 0 || guest.completedLessonIds.length > 0 || Object.keys(guest.activityByDate).length > 0) {
            const merged = mergeProgress(existingState.progress, guest, false);
            finalState = saveUserProgress(db, userRow.id, merged);
          }
        }

        const { token } = createSession(db, userRow.id);
        sendJson(
          res,
          200,
          {
            user: { id: userRow.id, username: userRow.username },
            progress: finalState.progress,
            updatedAt: finalState.updatedAt,
          },
          { 'Set-Cookie': buildSessionCookie(token) },
        );
        return;
      }

      if (urlPath === '/api/auth/logout' && method === 'POST') {
        const token = parseSessionToken(req);
        if (token) {
          db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
        }
        sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearSessionCookie() });
        return;
      }

      if (urlPath === '/api/auth/me' && method === 'GET') {
        const user = getAuthenticatedUser(db, req);
        if (!user) {
          sendJson(res, 401, { error: 'Not signed in' });
          return;
        }
        const { progress, updatedAt } = getOrCreateUserProgress(db, user.id);
        sendJson(res, 200, {
          user: serializeUser(user),
          progress,
          updatedAt,
        });
        return;
      }

      if (urlPath === '/api/progress' && method === 'GET') {
        const user = getAuthenticatedUser(db, req);
        if (!user) {
          sendJson(res, 401, { error: 'Authentication required' });
          return;
        }
        const { progress, updatedAt } = getOrCreateUserProgress(db, user.id);
        sendJson(res, 200, { progress, updatedAt });
        return;
      }

      if (urlPath === '/api/progress' && method === 'PUT') {
        const user = getAuthenticatedUser(db, req);
        if (!user) {
          sendJson(res, 401, { error: 'Authentication required' });
          return;
        }
        const body = await readJsonBody(req);
        if (!body.progress || typeof body.progress !== 'object') {
          sendJson(res, 400, { error: 'Missing progress payload' });
          return;
        }

        const current = getOrCreateUserProgress(db, user.id);
        const mode = body.mode === 'replace' ? 'replace' : 'merge';
        const nextProgress =
          mode === 'replace'
            ? normalizeProgress(body.progress)
            : mergeProgress(current.progress, body.progress, true);

        const saved = saveUserProgress(db, user.id, nextProgress);
        sendJson(res, 200, saved);
        return;
      }

      if (urlPath.startsWith('/api/')) {
        sendJson(res, 404, { error: 'API route not found' });
        return;
      }

      serveStatic(req, res, distDir);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Internal server error';
      const status = message === 'Invalid JSON body' || message === 'Payload too large' ? 400 : 500;
      sendJson(res, status, { error: message });
    }
  });

  server.on('close', () => {
    db.close();
  });

  return server;
}

function getLanUrls(port) {
  const urls = [];
  const interfaces = os.networkInterfaces();
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const iface of entries) {
      if (iface.family === 'IPv4' && !iface.internal) {
        urls.push(`http://${iface.address}:${port}`);
      }
    }
  }
  return urls;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const port = Number(process.env.PORT || 3001);
  const host = process.env.HOST || '0.0.0.0';
  const server = createAppServer();

  server.listen(port, host, () => {
    console.log(`Mandarin Flow sync server listening on http://127.0.0.1:${port}`);
    for (const lanUrl of getLanUrls(port)) {
      console.log(`  Cross-device LAN URL: ${lanUrl}`);
    }
  });
}

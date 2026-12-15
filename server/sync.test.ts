import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createAppServer } from './index.mjs';

function startTestServer(options: {
  googleClientId?: string;
  verifyGoogleToken?: (token: string) => Promise<{
    sub: string;
    email: string;
    name: string;
    picture: string;
  }>;
} = {}) {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mandarin-flow-test-'));
  const dbPath = path.join(tempDir, 'test.db');
  const server = createAppServer({ dbPath, ...options });

  return new Promise<{ baseUrl: string; close: () => Promise<void> }>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        close: () =>
          new Promise<void>((res) => {
            server.close(() => {
              fs.rmSync(tempDir, { recursive: true, force: true });
              res();
            });
          }),
      });
    });
  });
}

describe('cross-device auth and SQLite sync server', () => {
  let cleanup: (() => Promise<void>) | null = null;

  afterEach(async () => {
    if (cleanup) {
      await cleanup();
      cleanup = null;
    }
  });

  it('registers on Device A, signs in on Device B, and merges streaks without data loss', async () => {
    const srv = await startTestServer();
    cleanup = srv.close;

    // Device A registers with lesson basic-1 completed and 25 XP today
    const regRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'learner_a',
        password: 'password123',
        initialProgress: {
          totalXp: 25,
          dailyGoalXp: 40,
          streakFreezes: 1,
          completedLessonIds: ['basic-1'],
          lessonBestScores: { 'basic-1': 100 },
          activityByDate: {
            '2026-11-28': { date: '2026-11-28', xp: 40, lessonsCompleted: 1, reviewsCompleted: 0 },
          },
          srsCards: {
            'v-nihao': {
              vocabId: 'v-nihao',
              intervalDays: 1,
              easeFactor: 2.5,
              repetitions: 1,
              nextReviewDate: '2026-11-29',
              lastReviewedDate: '2026-11-28',
            },
          },
          showPinyin: true,
          autoPlayAudio: false,
        },
      }),
    });

    expect(regRes.status).toBe(201);
    const cookieA = regRes.headers.get('set-cookie')?.split(';')[0] ?? '';
    expect(cookieA).toContain('mf_session=');

    // Device B logs in with offline guest progress from another day & lesson
    const loginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'learner_a',
        password: 'password123',
        guestProgress: {
          totalXp: 30,
          dailyGoalXp: 40,
          streakFreezes: 1,
          completedLessonIds: ['basic-2'],
          lessonBestScores: { 'basic-2': 85 },
          activityByDate: {
            '2026-11-29': { date: '2026-11-29', xp: 45, lessonsCompleted: 1, reviewsCompleted: 1 },
          },
          srsCards: {},
          showPinyin: true,
          autoPlayAudio: false,
        },
      }),
    });

    expect(loginRes.status).toBe(200);
    const loginData = (await loginRes.json()) as {
      user: { username: string };
      progress: {
        totalXp: number;
        completedLessonIds: string[];
        activityByDate: Record<string, { xp: number }>;
      };
    };

    expect(loginData.user.username).toBe('learner_a');
    expect(loginData.progress.completedLessonIds).toEqual(['basic-1', 'basic-2']);
    expect(loginData.progress.activityByDate['2026-11-28'].xp).toBe(40);
    expect(loginData.progress.activityByDate['2026-11-29'].xp).toBe(45);
    expect(loginData.progress.totalXp).toBe(85);

    // Device A pulls latest synced progress and sees Device B's work
    const pullRes = await fetch(`${srv.baseUrl}/api/progress`, {
      headers: { Cookie: cookieA },
    });
    expect(pullRes.status).toBe(200);
    const pullData = (await pullRes.json()) as {
      progress: { completedLessonIds: string[]; totalXp: number };
    };
    expect(pullData.progress.completedLessonIds).toContain('basic-2');
    expect(pullData.progress.totalXp).toBe(85);
  });

  it('rejects bad passwords and unauthenticated progress writes', async () => {
    const srv = await startTestServer();
    cleanup = srv.close;

    await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'bob_test', password: 'secret99' }),
    });

    const badLogin = await fetch(`${srv.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'bob_test', password: 'wrongpassword' }),
    });
    expect(badLogin.status).toBe(401);

    const unauthPut = await fetch(`${srv.baseUrl}/api/progress`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ progress: { totalXp: 999 } }),
    });
    expect(unauthPut.status).toBe(401);
  });

  it('signs in with a verified Google account, merges guest progress, and exposes auth config', async () => {
    const srv = await startTestServer({
      googleClientId: 'test-client-id.apps.googleusercontent.com',
      verifyGoogleToken: async (token) => {
        if (token !== 'valid-google-jwt') {
          throw new Error('Invalid Google credential.');
        }
        return {
          sub: 'google-sub-12345',
          email: 'somto@example.com',
          name: 'Somto Learner',
          picture: 'https://example.com/avatar.png',
        };
      },
    });
    cleanup = srv.close;

    const cfgRes = await fetch(`${srv.baseUrl}/api/auth/config`);
    expect(cfgRes.status).toBe(200);
    const cfg = (await cfgRes.json()) as { googleClientId: string };
    expect(cfg.googleClientId).toBe('test-client-id.apps.googleusercontent.com');

    const badGoogle = await fetch(`${srv.baseUrl}/api/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: 'tampered-token' }),
    });
    expect(badGoogle.status).toBe(401);

    const googleRes = await fetch(`${srv.baseUrl}/api/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        credential: 'valid-google-jwt',
        guestProgress: {
          totalXp: 35,
          completedLessonIds: ['basic-1'],
          lessonBestScores: { 'basic-1': 90 },
          activityByDate: {
            '2026-12-01': { date: '2026-12-01', xp: 35, lessonsCompleted: 1, reviewsCompleted: 0 },
          },
        },
      }),
    });
    expect(googleRes.status).toBe(200);
    const cookie = googleRes.headers.get('set-cookie')?.split(';')[0] ?? '';
    expect(cookie).toContain('mf_session=');

    const data = (await googleRes.json()) as {
      user: { username: string; email: string; displayName: string; authProvider: string };
      progress: { totalXp: number; completedLessonIds: string[] };
    };
    expect(data.user.username).toBe('somto');
    expect(data.user.email).toBe('somto@example.com');
    expect(data.user.displayName).toBe('Somto Learner');
    expect(data.user.authProvider).toBe('google');
    expect(data.progress.totalXp).toBe(35);
    expect(data.progress.completedLessonIds).toEqual(['basic-1']);

    const meRes = await fetch(`${srv.baseUrl}/api/auth/me`, {
      headers: { Cookie: cookie },
    });
    expect(meRes.status).toBe(200);
    const meData = (await meRes.json()) as { user: { authProvider: string; email: string } };
    expect(meData.user.authProvider).toBe('google');
    expect(meData.user.email).toBe('somto@example.com');
  });
});

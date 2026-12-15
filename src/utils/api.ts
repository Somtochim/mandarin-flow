import { LearnerProgress } from '../types';

export interface SyncUser {
  id: string;
  username: string;
  email?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
  authProvider?: 'google' | 'password';
}

export interface AuthSessionResponse {
  user: SyncUser;
  progress: LearnerProgress;
  updatedAt: string;
}

export interface ProgressResponse {
  progress: LearnerProgress;
  updatedAt: string;
}

async function requestJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
    ...options,
  });

  const data = (await response.json().catch(() => ({}))) as { error?: string } & T;
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

export async function fetchSession(): Promise<AuthSessionResponse | null> {
  const response = await fetch('/api/auth/me', {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
  });
  if (response.status === 401) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`Sync check failed (${response.status})`);
  }
  return (await response.json()) as AuthSessionResponse;
}

export function registerAccount(
  username: string,
  password: string,
  initialProgress: LearnerProgress,
): Promise<AuthSessionResponse> {
  return requestJson<AuthSessionResponse>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ username, password, initialProgress }),
  });
}

export function loginAccount(
  username: string,
  password: string,
  guestProgress: LearnerProgress,
): Promise<AuthSessionResponse> {
  return requestJson<AuthSessionResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password, guestProgress }),
  });
}

export async function fetchAuthConfig(): Promise<{ googleClientId: string }> {
  return requestJson<{ googleClientId: string }>('/api/auth/config', {
    method: 'GET',
  });
}

export function loginWithGoogle(
  credential: string,
  guestProgress: LearnerProgress,
): Promise<AuthSessionResponse> {
  return requestJson<AuthSessionResponse>('/api/auth/google', {
    method: 'POST',
    body: JSON.stringify({ credential, guestProgress }),
  });
}

export function logoutAccount(): Promise<{ ok: boolean }> {
  return requestJson<{ ok: boolean }>('/api/auth/logout', {
    method: 'POST',
  });
}

export function pushProgress(
  progress: LearnerProgress,
  mode: 'merge' | 'replace' = 'merge',
): Promise<ProgressResponse> {
  return requestJson<ProgressResponse>('/api/progress', {
    method: 'PUT',
    body: JSON.stringify({ progress, mode }),
  });
}

export function pullProgress(): Promise<ProgressResponse> {
  return requestJson<ProgressResponse>('/api/progress', {
    method: 'GET',
  });
}

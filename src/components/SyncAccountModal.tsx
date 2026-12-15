import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  LogOut,
  RefreshCw,
  Smartphone,
  Upload,
  X,
} from 'lucide-react';
import { LearnerProgress } from '../types';
import { fetchAuthConfig, SyncUser } from '../utils/api';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (opts: {
            client_id: string;
            callback: (resp: { credential?: string }) => void;
          }) => void;
          renderButton: (
            el: HTMLElement,
            opts: {
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              width?: number;
              text?: 'signin_with' | 'signup_with' | 'continue_with';
              shape?: 'rectangular' | 'pill';
            },
          ) => void;
        };
      };
    };
  }
}

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'offline';

interface SyncAccountModalProps {
  isOpen: boolean;
  user: SyncUser | null;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  syncError: string | null;
  progress: LearnerProgress;
  onClose: () => void;
  onRegister: (username: string, password: string) => Promise<void>;
  onLogin: (username: string, password: string) => Promise<void>;
  onGoogleLogin: (credential: string) => Promise<void>;
  onLogout: () => Promise<void>;
  onSyncNow: () => Promise<void>;
  onImportProgress: (imported: LearnerProgress) => void;
}

export function SyncAccountModal({
  isOpen,
  user,
  syncStatus,
  lastSyncedAt,
  syncError,
  progress,
  onClose,
  onRegister,
  onLogin,
  onGoogleLogin,
  onLogout,
  onSyncNow,
  onImportProgress,
}: SyncAccountModalProps) {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('register');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [googleClientId, setGoogleClientId] = useState<string>(
    () => (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || '',
  );
  const [googleReady, setGoogleReady] = useState(false);
  const [showGoogleSetupHelp, setShowGoogleSetupHelp] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const googleBtnRef = useRef<HTMLDivElement>(null);
  const onGoogleLoginRef = useRef(onGoogleLogin);
  onGoogleLoginRef.current = onGoogleLogin;

  useEffect(() => {
    if (!isOpen || user) return;
    let active = true;
    fetchAuthConfig()
      .then((cfg) => {
        if (active && cfg.googleClientId) {
          setGoogleClientId(cfg.googleClientId);
        }
      })
      .catch(() => {
        // Ignore if offline or using VITE_GOOGLE_CLIENT_ID directly
      });
    return () => {
      active = false;
    };
  }, [isOpen, user]);

  useEffect(() => {
    if (!isOpen || user || !googleClientId) {
      setGoogleReady(false);
      return;
    }

    let cancelled = false;
    const tryRenderGoogleButton = () => {
      const gsi = window.google?.accounts?.id;
      const container = googleBtnRef.current;
      if (!gsi || !container || cancelled) return false;

      container.innerHTML = '';
      gsi.initialize({
        client_id: googleClientId,
        callback: async (response) => {
          if (!response.credential) {
            setFormError('Google sign-in did not return a credential.');
            return;
          }
          setFormError(null);
          setSubmitting(true);
          try {
            await onGoogleLoginRef.current(response.credential);
          } catch (err) {
            setFormError(err instanceof Error ? err.message : 'Google sign-in failed');
          } finally {
            setSubmitting(false);
          }
        },
      });
      gsi.renderButton(container, {
        theme: 'outline',
        size: 'large',
        width: 380,
        text: 'continue_with',
        shape: 'pill',
      });
      setGoogleReady(true);
      return true;
    };

    if (tryRenderGoogleButton()) return;

    const timer = window.setInterval(() => {
      if (tryRenderGoogleButton()) {
        window.clearInterval(timer);
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [isOpen, user, googleClientId]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      if (authMode === 'register') {
        await onRegister(username.trim(), password);
      } else {
        await onLogin(username.trim(), password);
      }
      setPassword('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(progress, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mandarin-flow-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    setImportNotice(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as LearnerProgress;
      if (!parsed || typeof parsed !== 'object' || typeof parsed.activityByDate !== 'object') {
        throw new Error('Invalid Mandarin Flow backup file.');
      }
      onImportProgress(parsed);
      setImportNotice('Backup imported and merged!');
    } catch (err) {
      setImportNotice(err instanceof Error ? err.message : 'Could not read backup file.');
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Cross-Device Sync">
      <div className="modal-card">
        <div className="row-between" style={{ marginBottom: 14 }}>
          <div className="row-gap">
            <Cloud size={20} color="var(--vermilion)" />
            <h2 style={{ margin: 0, fontSize: '1.18rem' }}>Cross-Device Sync &amp; Account</h2>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close modal">
            <X size={15} />
          </button>
        </div>

        {user ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className={`sync-status-card ${syncStatus === 'offline' ? 'offline' : ''}`}>
              <div className="row-between">
                <div className="row-gap">
                  {user.avatarUrl && (
                    <img
                      src={user.avatarUrl}
                      alt={user.displayName || user.username}
                      width={36}
                      height={36}
                      style={{ borderRadius: '50%', objectFit: 'cover' }}
                      referrerPolicy="no-referrer"
                    />
                  )}
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '1rem' }}>
                      {user.displayName ? `${user.displayName} (@${user.username})` : `Signed in as @${user.username}`}
                    </div>
                    {user.email && (
                      <div className="muted" style={{ fontSize: '0.78rem' }}>
                        {user.email} · Google Account
                      </div>
                    )}
                    <div className="muted" style={{ fontSize: '0.82rem' }}>
                      {syncStatus === 'syncing'
                        ? 'Syncing changes...'
                        : syncStatus === 'offline'
                          ? 'Server unreachable — changes saved locally and will merge automatically.'
                          : lastSyncedAt
                            ? `Last synced: ${new Date(lastSyncedAt).toLocaleTimeString()}`
                            : 'Connected to sync server'}
                    </div>
                  </div>
                </div>
                {syncStatus === 'offline' ? (
                  <CloudOff size={20} color="#c2410c" />
                ) : (
                  <CheckCircle2 size={20} color="var(--jade)" />
                )}
              </div>
              {syncError && (
                <div style={{ color: 'var(--vermilion)', fontSize: '0.82rem', marginTop: 6 }}>
                  {syncError}
                </div>
              )}
            </div>

            <div
              style={{
                padding: '12px 14px',
                borderRadius: 12,
                background: 'var(--surface-muted)',
                fontSize: '0.85rem',
                display: 'flex',
                gap: 10,
                alignItems: 'flex-start',
              }}
            >
              <Smartphone size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Use on phone, tablet, or another computer:</strong> Open this app&apos;s URL on any device and sign in with <code>@{user.username}</code>. Your daily streak, XP, completed lessons, and SRS flashcards merge automatically without losing offline progress.
              </div>
            </div>

            <div className="row-between">
              <button
                type="button"
                className="btn btn-dark"
                disabled={syncStatus === 'syncing'}
                onClick={() => void onSyncNow()}
              >
                <RefreshCw size={15} /> Sync Now
              </button>
              <button type="button" className="btn" onClick={() => void onLogout()}>
                <LogOut size={15} /> Sign Out
              </button>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <p className="muted" style={{ margin: 0, fontSize: '0.88rem' }}>
              Create an account or sign in to sync your daily streak, XP, and SRS review cards across your phone, tablet, and desktop. Your current local progress will be kept and merged automatically.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {googleClientId ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                  <div ref={googleBtnRef} />
                  {!googleReady && (
                    <span className="muted" style={{ fontSize: '0.8rem' }}>
                      Loading Google Sign-In...
                    </span>
                  )}
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn"
                    style={{ width: '100%', justifyContent: 'center' }}
                    onClick={() => setShowGoogleSetupHelp((prev) => !prev)}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                      />
                    </svg>
                    Continue with Google
                  </button>
                  {showGoogleSetupHelp && (
                    <div
                      style={{
                        padding: '10px 12px',
                        borderRadius: 10,
                        background: 'var(--freeze-bg)',
                        border: '1px solid var(--freeze-border)',
                        fontSize: '0.8rem',
                        color: 'var(--freeze-text)',
                      }}
                    >
                      To enable Google Sign-In, set <code>GOOGLE_CLIENT_ID</code> (from Google Cloud Console → OAuth 2.0 Web Client ID) in your environment and restart the sync server.
                    </div>
                  )}
                </>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.78rem' }} className="muted">
              <span style={{ flex: 1, height: 1, background: 'var(--border)' }} />
              <span>or use a Mandarin Flow username</span>
              <span style={{ flex: 1, height: 1, background: 'var(--border)' }} />
            </div>

            <div className="row-gap">
              <button
                type="button"
                className={`btn btn-sm ${authMode === 'register' ? 'btn-dark' : ''}`}
                onClick={() => {
                  setAuthMode('register');
                  setFormError(null);
                }}
              >
                Create Account
              </button>
              <button
                type="button"
                className={`btn btn-sm ${authMode === 'login' ? 'btn-dark' : ''}`}
                onClick={() => {
                  setAuthMode('login');
                  setFormError(null);
                }}
              >
                Sign In
              </button>
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.85rem', fontWeight: 600 }}>
                Username
                <input
                  className="text-input"
                  type="text"
                  required
                  minLength={3}
                  maxLength={32}
                  placeholder="e.g. somto_learner"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.85rem', fontWeight: 600 }}>
                Password
                <input
                  className="text-input"
                  type="password"
                  required
                  minLength={6}
                  placeholder="At least 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>

              {formError && (
                <div style={{ color: 'var(--vermilion)', fontSize: '0.84rem', fontWeight: 600 }}>
                  {formError}
                </div>
              )}

              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting
                  ? 'Connecting...'
                  : authMode === 'register'
                    ? 'Create Account & Sync Progress'
                    : 'Sign In & Sync Progress'}
              </button>
            </form>
          </div>
        )}

        <hr style={{ border: 0, borderTop: '1px solid var(--border)', margin: '18px 0 14px' }} />

        <div className="row-between" style={{ fontSize: '0.82rem' }}>
          <span className="muted">Manual JSON Backup</span>
          <div className="row-gap">
            <button type="button" className="btn btn-sm" onClick={handleExport}>
              <Download size={13} /> Export
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={13} /> Import
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              style={{ display: 'none' }}
              onChange={(e) => void handleImportFile(e.target.files?.[0])}
            />
          </div>
        </div>
        {importNotice && (
          <div className="muted" style={{ fontSize: '0.8rem', marginTop: 6, textAlign: 'right' }}>
            {importNotice}
          </div>
        )}
      </div>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CelebrationOverlay } from './components/CelebrationOverlay';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Cloud,
  CloudOff,
  Compass,
  Eye,
  EyeOff,
  Flame,
  Layers,
  Lock,
  Mic,
  Monitor,
  Moon,
  RotateCcw,
  Sparkles,
  Sun,
} from 'lucide-react';
import { LessonPlayer } from './components/LessonPlayer';
import { ReviewDeck } from './components/ReviewDeck';
import { StreakBanner } from './components/StreakBanner';
import { SyncAccountModal, SyncStatus } from './components/SyncAccountModal';
import { TierRevisionPlayer } from './components/TierRevisionPlayer';
import { TonesRadicalsLab } from './components/TonesRadicalsLab';
import { VoicePronunciationLab } from './components/VoicePronunciationLab';
import { LESSONS, MASTERY_TIERS } from './data/curriculum';
import { LearnerProgress, Lesson, MasteryTier, MasteryTierId } from './types';
import {
  fetchSession,
  loginAccount,
  loginWithGoogle,
  logoutAccount,
  pullProgress,
  pushProgress,
  registerAccount,
  SyncUser,
} from './utils/api';
import { mergeClientProgress } from './utils/mergeLocal';
import { clearProgress, loadProgress, saveProgress } from './utils/storage';
import {
  getTierUnlockStatus,
  isLessonPassed,
  isTierRevisionPassed,
  PASSING_SCORE_PERCENT,
  TIER_REVISION_QUESTION_COUNT,
} from './utils/progression';
import { buildTierRevisionQuiz } from './utils/quizBuilder';
import {
  applyThemeToDocument,
  loadThemePreference,
  nextThemePreference,
  saveThemePreference,
  ThemePreference,
} from './utils/theme';
import {
  applyStreakFreezeForYesterday,
  computeStreakSummary,
  getLocalDateKey,
  recordLearningActivity,
  reviewSrsCard,
} from './utils/streak';

type ActiveTab = 'path' | 'review' | 'voice' | 'lab';

export function App() {
  const [progress, setProgress] = useState<LearnerProgress>(() => loadProgress());
  const [activeTab, setActiveTab] = useState<ActiveTab>('path');
  const [selectedTier, setSelectedTier] = useState<MasteryTierId | 'all'>('all');
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [activeRevisionTierId, setActiveRevisionTierId] = useState<MasteryTierId | null>(null);
  const [themePref, setThemePref] = useState<ThemePreference>(() => loadThemePreference());

  const [syncUser, setSyncUser] = useState<SyncUser | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);

  // Celebration overlay state
  const [celebrationTrigger, setCelebrationTrigger] = useState(0);
  const [celebrationIntensity, setCelebrationIntensity] = useState<'small' | 'medium' | 'big'>('medium');

  const fireCelebration = useCallback((intensity: 'small' | 'medium' | 'big') => {
    setCelebrationIntensity(intensity);
    setCelebrationTrigger((prev) => prev + 1);
  }, []);

  // XP burst floating text state
  const [xpBurst, setXpBurst] = useState<{ amount: number; key: number } | null>(null);
  const xpBurstCounter = useRef(0);

  const showXpBurst = useCallback((amount: number) => {
    xpBurstCounter.current += 1;
    setXpBurst({ amount, key: xpBurstCounter.current });
    setTimeout(() => setXpBurst(null), 1200);
  }, []);

  const progressRef = useRef(progress);
  progressRef.current = progress;

  // Prevent pushing the snapshot we just pulled from the server
  const skipNextPushRef = useRef(false);

  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  useEffect(() => {
    saveThemePreference(themePref);
    applyThemeToDocument(themePref);

    if (themePref !== 'system' || typeof window.matchMedia !== 'function') {
      return;
    }

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyThemeToDocument('system');
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [themePref]);

  const applyServerSnapshot = useCallback((serverProgress: LearnerProgress, updatedAt: string) => {
    skipNextPushRef.current = true;
    setProgress(serverProgress);
    setLastSyncedAt(updatedAt);
    setSyncStatus('synced');
    setSyncError(null);
  }, []);

  // Check active session on mount and pull/merge any offline local edits
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const session = await fetchSession();
        if (!active || !session) return;
        setSyncUser(session.user);
        const local = progressRef.current;
        const hasLocalActivity =
          local.totalXp > 0 ||
          local.completedLessonIds.length > 0 ||
          Object.keys(local.activityByDate).length > 0;

        if (hasLocalActivity) {
          const pushed = await pushProgress(local, 'merge');
          if (active) applyServerSnapshot(pushed.progress, pushed.updatedAt);
        } else {
          applyServerSnapshot(session.progress, session.updatedAt);
        }
      } catch {
        // Running offline or without sync server reachable; remain in local-first mode
      }
    })();
    return () => {
      active = false;
    };
  }, [applyServerSnapshot]);

  // Push local changes to server whenever signed in
  useEffect(() => {
    if (!syncUser) return;
    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      return;
    }

    setSyncStatus('syncing');
    const timer = window.setTimeout(async () => {
      try {
        const res = await pushProgress(progress, 'merge');
        skipNextPushRef.current = true;
        setProgress(res.progress);
        setLastSyncedAt(res.updatedAt);
        setSyncStatus('synced');
        setSyncError(null);
      } catch (err) {
        setSyncStatus('offline');
        setSyncError(err instanceof Error ? err.message : 'Unable to reach sync server');
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [progress, syncUser]);

  const handleSyncNow = useCallback(async () => {
    if (!syncUser) return;
    setSyncStatus('syncing');
    try {
      const pushed = await pushProgress(progressRef.current, 'merge');
      applyServerSnapshot(pushed.progress, pushed.updatedAt);
    } catch (err) {
      setSyncStatus('offline');
      setSyncError(err instanceof Error ? err.message : 'Sync failed');
    }
  }, [applyServerSnapshot, syncUser]);

  // Refresh from server when switching back to this tab/device or coming back online
  useEffect(() => {
    if (!syncUser) return;
    const refreshFromServer = async () => {
      try {
        const remote = await pullProgress();
        const merged = mergeClientProgress(progressRef.current, remote.progress);
        skipNextPushRef.current = true;
        setProgress(merged);
        setLastSyncedAt(remote.updatedAt);
        setSyncStatus('synced');
        setSyncError(null);
      } catch {
        setSyncStatus('offline');
      }
    };

    window.addEventListener('focus', refreshFromServer);
    window.addEventListener('online', refreshFromServer);
    return () => {
      window.removeEventListener('focus', refreshFromServer);
      window.removeEventListener('online', refreshFromServer);
    };
  }, [syncUser]);

  const todayKey = getLocalDateKey(new Date());
  const streakSummary = useMemo(() => computeStreakSummary(progress, new Date()), [progress]);

  // Fire big celebration on streak milestones
  const prevStreakRef = useRef(streakSummary.currentStreak);
  useEffect(() => {
    const prev = prevStreakRef.current;
    const curr = streakSummary.currentStreak;
    prevStreakRef.current = curr;
    if (curr > prev && (curr === 7 || curr === 14 || curr === 30 || curr === 60 || curr === 100 || curr === 365)) {
      fireCelebration('big');
    }
  }, [streakSummary.currentStreak, fireCelebration]);

  const dueReviewsCount = useMemo(
    () =>
      Object.values(progress.srsCards).filter((card) => card.nextReviewDate <= todayKey).length,
    [progress.srsCards, todayKey],
  );

  const activeLesson = useMemo(
    () => LESSONS.find((lesson) => lesson.id === activeLessonId) ?? null,
    [activeLessonId],
  );

  const activeRevisionTier = useMemo(
    () => MASTERY_TIERS.find((tier) => tier.id === activeRevisionTierId) ?? null,
    [activeRevisionTierId],
  );

  const activeRevisionQuestions = useMemo(
    () =>
      activeRevisionTierId
        ? buildTierRevisionQuiz(activeRevisionTierId, LESSONS, TIER_REVISION_QUESTION_COUNT)
        : [],
    [activeRevisionTierId],
  );

  const visibleTiers = useMemo(
    () =>
      selectedTier === 'all'
        ? MASTERY_TIERS
        : MASTERY_TIERS.filter((tier) => tier.id === selectedTier),
    [selectedTier],
  );

  const handleCompleteLesson = (lesson: Lesson, scorePercent: number, earnedXp: number) => {
    setProgress((prev) =>
      recordLearningActivity(prev, earnedXp, {
        lessonId: lesson.id,
        quizScorePercent: scorePercent,
        vocabIdsUnlocked: lesson.vocab.map((v) => v.id),
      }),
    );
    if (scorePercent >= PASSING_SCORE_PERCENT) {
      fireCelebration('medium');
    }
    showXpBurst(earnedXp);
  };

  const handleCompleteTierRevision = (
    tier: MasteryTier,
    scorePercent: number,
    earnedXp: number,
  ) => {
    setProgress((prev) =>
      recordLearningActivity(prev, earnedXp, {
        tierRevisionId: tier.id,
        quizScorePercent: scorePercent,
      }),
    );
    if (scorePercent >= PASSING_SCORE_PERCENT) {
      fireCelebration('big');
    }
    showXpBurst(earnedXp);
  };

  const handleRateSrsCard = (vocabId: string, quality: 'again' | 'good' | 'easy') => {
    setProgress((prev) => {
      const card = prev.srsCards[vocabId];
      if (!card) return prev;
      const updatedCard = reviewSrsCard(card, quality);
      const withXp = recordLearningActivity(prev, 5, { reviewsCompleted: 1 });
      return {
        ...withXp,
        srsCards: {
          ...withXp.srsCards,
          [vocabId]: updatedCard,
        },
      };
    });
    if (quality !== 'again') {
      showXpBurst(5);
    }
  };

  const handlePassVoiceChallenge = (challengeId: string) => {
    setProgress((prev) => {
      const existingPassed = prev.passedVoiceIds ?? [];
      if (existingPassed.includes(challengeId)) {
        return prev;
      }
      const withXp = recordLearningActivity(prev, 10);
      return {
        ...withXp,
        passedVoiceIds: [...existingPassed, challengeId],
      };
    });
    fireCelebration('small');
    showXpBurst(10);
  };

  const handleRegister = async (username: string, password: string) => {
    const res = await registerAccount(username, password, progressRef.current);
    setSyncUser(res.user);
    applyServerSnapshot(res.progress, res.updatedAt);
  };

  const handleLogin = async (username: string, password: string) => {
    const res = await loginAccount(username, password, progressRef.current);
    setSyncUser(res.user);
    applyServerSnapshot(res.progress, res.updatedAt);
  };

  const handleGoogleLogin = async (credential: string) => {
    const res = await loginWithGoogle(credential, progressRef.current);
    setSyncUser(res.user);
    applyServerSnapshot(res.progress, res.updatedAt);
  };

  const handleLogout = async () => {
    await logoutAccount().catch(() => {});
    setSyncUser(null);
    setSyncStatus('local');
    setLastSyncedAt(null);
    setSyncError(null);
  };

  const handleImportProgress = (imported: LearnerProgress) => {
    setProgress((prev) => mergeClientProgress(prev, imported));
  };

  const handleReset = async () => {
    const message = syncUser
      ? `Reset all progress, streaks, and SRS cards for @${syncUser.username} across devices?`
      : 'Reset all local Mandarin progress, streaks, and SRS review cards?';
    if (!window.confirm(message)) return;

    const fresh = clearProgress();
    skipNextPushRef.current = true;
    setProgress(fresh);
    setActiveLessonId(null);

    if (syncUser) {
      try {
        const res = await pushProgress(fresh, 'replace');
        applyServerSnapshot(res.progress, res.updatedAt);
      } catch {
        setSyncStatus('offline');
      }
    }
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-seal hanzi-serif" aria-hidden="true">
            汉
          </div>
          <div>
            <div className="brand-title">Mandarin Flow · 汉语进阶</div>
            <div className="brand-sub">Structured Chinese mastery from Basic (HSK 1) to Pro (成语)</div>
          </div>
        </div>

        <div className="topbar-stats">
          <span className={`stat-pill ${streakSummary.currentStreak > 0 ? 'streak-active' : ''}`}>
            <Flame size={15} /> {streakSummary.currentStreak}d Streak
          </span>
          <span className="stat-pill xp-pill">
            <Sparkles size={15} /> {progress.totalXp} Total XP
          </span>
          <span className="stat-pill">
            <Award size={15} color="var(--vermilion)" /> {progress.completedLessonIds.length}/
            {LESSONS.length} Lessons
          </span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setProgress((prev) => ({ ...prev, showPinyin: !prev.showPinyin }))}
            title="Toggle Pinyin phonetic guides across cards"
          >
            {progress.showPinyin ? <Eye size={14} /> : <EyeOff size={14} />}
            {progress.showPinyin ? 'Pinyin On' : 'Hanzi Only'}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setThemePref((prev) => nextThemePreference(prev))}
            aria-label={`Theme: ${themePref}. Click to switch to ${nextThemePreference(themePref)}.`}
            title={`Theme: ${
              themePref === 'system' ? 'System default' : themePref === 'light' ? 'Light' : 'Dark'
            } (click to switch)`}
          >
            {themePref === 'system' ? (
              <Monitor size={14} />
            ) : themePref === 'light' ? (
              <Sun size={14} />
            ) : (
              <Moon size={14} />
            )}
            {themePref === 'system' ? 'System' : themePref === 'light' ? 'Light' : 'Dark'}
          </button>
          <button
            type="button"
            className={`btn btn-sm ${
              syncUser ? (syncStatus === 'offline' ? 'sync-pill offline' : 'sync-pill') : ''
            }`}
            onClick={() => setIsSyncModalOpen(true)}
            title="Manage cross-device sync account"
          >
            {syncStatus === 'offline' ? <CloudOff size={14} /> : <Cloud size={14} />}
            {syncUser
              ? `@${syncUser.username} · ${
                  syncStatus === 'syncing'
                    ? 'Syncing...'
                    : syncStatus === 'offline'
                      ? 'Offline'
                      : 'Synced'
                }`
              : 'Sync Across Devices'}
          </button>
        </div>
      </header>

      {activeLesson ? (
        <LessonPlayer
          lesson={activeLesson}
          showPinyin={progress.showPinyin}
          onBack={() => setActiveLessonId(null)}
          onComplete={handleCompleteLesson}
          onQuizCorrect={() => fireCelebration('small')}
        />
      ) : activeRevisionTier ? (
        <TierRevisionPlayer
          tier={activeRevisionTier}
          questions={activeRevisionQuestions}
          onBack={() => setActiveRevisionTierId(null)}
          onComplete={handleCompleteTierRevision}
          onQuizCorrect={() => fireCelebration('small')}
        />
      ) : (
        <>
          <StreakBanner
            progress={progress}
            onChangeDailyGoal={(xp) => setProgress((prev) => ({ ...prev, dailyGoalXp: xp }))}
            onUseFreezeForYesterday={() =>
              setProgress((prev) => applyStreakFreezeForYesterday(prev))
            }
          />

          <nav className="nav-tabs" aria-label="App sections">
            <button
              type="button"
              className={`nav-tab ${activeTab === 'path' ? 'active' : ''}`}
              onClick={() => setActiveTab('path')}
            >
              <Compass size={16} /> Basic-to-Pro Path
            </button>
            <button
              type="button"
              className={`nav-tab ${activeTab === 'review' ? 'active' : ''}`}
              onClick={() => setActiveTab('review')}
            >
              <Layers size={16} /> Daily SRS Review
              {dueReviewsCount > 0 && <span className="badge-count">{dueReviewsCount}</span>}
            </button>
            <button
              type="button"
              className={`nav-tab ${activeTab === 'voice' ? 'active' : ''}`}
              onClick={() => setActiveTab('voice')}
            >
              <Mic size={16} /> Voice Pronunciation
            </button>
            <button
              type="button"
              className={`nav-tab ${activeTab === 'lab' ? 'active' : ''}`}
              onClick={() => setActiveTab('lab')}
            >
              <BookOpen size={16} /> Tones &amp; Radicals Lab
            </button>
          </nav>

          {activeTab === 'path' && (
            <div>
              <div className="row-gap" style={{ marginBottom: 20 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${selectedTier === 'all' ? 'btn-dark' : ''}`}
                  onClick={() => setSelectedTier('all')}
                >
                  All Tiers ({LESSONS.length})
                </button>
                {MASTERY_TIERS.map((tier) => {
                  const tierLessons = LESSONS.filter((l) => l.tierId === tier.id);
                  const doneCount = tierLessons.filter((l) =>
                    isLessonPassed(l.id, progress),
                  ).length;
                  const { unlocked } = getTierUnlockStatus(
                    tier.id,
                    MASTERY_TIERS,
                    LESSONS,
                    progress,
                  );
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      className={`btn btn-sm ${selectedTier === tier.id ? 'btn-dark' : ''}`}
                      onClick={() => setSelectedTier(tier.id)}
                    >
                      {!unlocked && <Lock size={12} />}
                      {tier.hskLabel} · {doneCount}/{tierLessons.length}
                    </button>
                  );
                })}
              </div>

              {visibleTiers.map((tier) => {
                const tierLessons = LESSONS.filter((l) => l.tierId === tier.id);
                const unlockStatus = getTierUnlockStatus(
                  tier.id,
                  MASTERY_TIERS,
                  LESSONS,
                  progress,
                );
                return (
                  <section key={tier.id} className="tier-section">
                    <div className="tier-header">
                      <div>
                        <div className="row-gap" style={{ marginBottom: 4 }}>
                          <span className="tier-badge" style={{ background: tier.accentColor }}>
                            {tier.hskLabel}
                          </span>
                          <h2 style={{ margin: 0, fontSize: '1.22rem' }}>
                            {tier.name}{' '}
                            <span className="hanzi muted" style={{ fontWeight: 500 }}>
                              {tier.chineseName}
                            </span>
                          </h2>
                          {!unlockStatus.unlocked && unlockStatus.requiredTier && (
                            <span className="tone-pill tone-2">
                              <Lock size={12} /> Pass all {unlockStatus.requiredTier.hskLabel}{' '}
                              lessons ({unlockStatus.requiredPassedCount}/
                              {unlockStatus.requiredTotalCount}) +{' '}
                              {TIER_REVISION_QUESTION_COUNT}-Q Revision (≥{PASSING_SCORE_PERCENT}%)
                              to unlock
                            </span>
                          )}
                        </div>
                        <p className="muted" style={{ margin: 0, fontSize: '0.88rem' }}>
                          {tier.description}
                        </p>
                      </div>
                    </div>

                    <div className="lessons-grid stagger-children">
                      {tierLessons.map((lesson) => {
                        const isPassed = isLessonPassed(lesson.id, progress);
                        const bestScore = progress.lessonBestScores[lesson.id];
                        const hasAttempted = typeof bestScore === 'number';
                        const isLocked = !unlockStatus.unlocked;

                        return (
                          <article
                            key={lesson.id}
                            className={`lesson-card ${isPassed ? 'completed' : ''} ${
                              isLocked ? 'locked' : ''
                            }`}
                          >
                            <div>
                              <div className="row-between" style={{ marginBottom: 8 }}>
                                <span
                                  className="stat-pill"
                                  style={{ padding: '2px 9px', fontSize: '0.75rem' }}
                                >
                                  Lesson {lesson.order}
                                </span>
                                {isLocked ? (
                                  <span className="tone-pill tone-5">
                                    <Lock size={12} /> Locked
                                  </span>
                                ) : isPassed ? (
                                  <span className="tone-pill tone-3">
                                    <CheckCircle2 size={12} /> Best {bestScore ?? 100}%
                                  </span>
                                ) : hasAttempted ? (
                                  <span className="tone-pill tone-2">
                                    Best {bestScore}% · Need {PASSING_SCORE_PERCENT}%
                                  </span>
                                ) : (
                                  <span className="tone-pill tone-1">+{lesson.xpReward} XP</span>
                                )}
                              </div>

                              <h3 style={{ margin: '0 0 2px', fontSize: '1.05rem' }}>
                                {lesson.title}
                              </h3>
                              <div
                                className="hanzi"
                                style={{
                                  fontSize: '0.9rem',
                                  fontWeight: 600,
                                  color: tier.accentColor,
                                  marginBottom: 6,
                                }}
                              >
                                {lesson.chineseTitle}
                              </div>
                              <p className="muted" style={{ margin: 0, fontSize: '0.85rem' }}>
                                {lesson.subtitle}
                              </p>
                            </div>

                            <div className="row-between" style={{ paddingTop: 6 }}>
                              <span
                                className="muted"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 5,
                                  fontSize: '0.8rem',
                                }}
                              >
                                <Clock size={13} /> {lesson.estimatedMinutes} min ·{' '}
                                {lesson.vocab.length} terms
                              </span>
                              <button
                                type="button"
                                disabled={isLocked}
                                className={`btn btn-sm ${
                                  isLocked ? '' : isPassed ? '' : 'btn-primary'
                                }`}
                                onClick={() => {
                                  if (!isLocked) setActiveLessonId(lesson.id);
                                }}
                              >
                                {isLocked ? (
                                  <>
                                    <Lock size={13} /> Locked
                                  </>
                                ) : isPassed ? (
                                  'Practice Again'
                                ) : hasAttempted ? (
                                  'Retry Quiz'
                                ) : (
                                  'Start Lesson'
                                )}
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>

                    {(() => {
                      const allTierLessonsPassed = tierLessons.every((l) =>
                        isLessonPassed(l.id, progress),
                      );
                      const revisionUnlocked = unlockStatus.unlocked && allTierLessonsPassed;
                      const revisionPassed = isTierRevisionPassed(tier.id, progress);
                      const revisionBest = progress.tierRevisionBestScores?.[tier.id];
                      const hasAttemptedRevision = typeof revisionBest === 'number';

                      return (
                        <div
                          className={`card row-between ${
                            revisionPassed ? 'completed' : !revisionUnlocked ? 'locked' : ''
                          }`}
                          style={{
                            marginTop: 14,
                            padding: '16px 20px',
                            borderStyle: revisionUnlocked ? 'solid' : 'dashed',
                            opacity: revisionUnlocked ? 1 : 0.72,
                            background: revisionPassed
                              ? 'var(--completed-bg)'
                              : revisionUnlocked
                                ? 'var(--surface)'
                                : 'var(--surface-muted)',
                            borderColor: revisionPassed
                              ? 'var(--completed-border)'
                              : undefined,
                          }}
                        >
                          <div>
                            <div className="row-gap" style={{ marginBottom: 4 }}>
                              <span className="tone-pill tone-4">
                                Compulsory · {TIER_REVISION_QUESTION_COUNT} Questions
                              </span>
                              {revisionPassed ? (
                                <span className="tone-pill tone-3">
                                  <CheckCircle2 size={12} /> Passed · Best {revisionBest}%
                                </span>
                              ) : hasAttemptedRevision ? (
                                <span className="tone-pill tone-2">
                                  Best {revisionBest}% · Need {PASSING_SCORE_PERCENT}%
                                </span>
                              ) : !revisionUnlocked ? (
                                <span className="tone-pill tone-5">
                                  <Lock size={12} /> Complete all {tier.hskLabel} lessons (≥
                                  {PASSING_SCORE_PERCENT}%) first
                                </span>
                              ) : (
                                <span className="tone-pill tone-1">+50 XP · Required for next HSK</span>
                              )}
                            </div>
                            <div style={{ fontWeight: 800, fontSize: '1rem' }}>
                              {tier.hskLabel} Final Revision Exercise ({tier.chineseName} · 总复习)
                            </div>
                            <div className="muted" style={{ fontSize: '0.84rem' }}>
                              Test everything from {tier.hskLabel} across {TIER_REVISION_QUESTION_COUNT}{' '}
                              questions. Score at least {PASSING_SCORE_PERCENT}% to unlock the next HSK tier.
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={!revisionUnlocked}
                            className={`btn btn-sm ${
                              !revisionUnlocked ? '' : revisionPassed ? '' : 'btn-primary'
                            }`}
                            onClick={() => {
                              if (revisionUnlocked) setActiveRevisionTierId(tier.id);
                            }}
                          >
                            {!revisionUnlocked ? (
                              <>
                                <Lock size={13} /> Locked
                              </>
                            ) : revisionPassed ? (
                              'Practice Again'
                            ) : hasAttemptedRevision ? (
                              'Retry Revision'
                            ) : (
                              'Start 15-Q Revision'
                            )}
                          </button>
                        </div>
                      );
                    })()}
                  </section>
                );
              })}
            </div>
          )}

          {activeTab === 'review' && (
            <ReviewDeck
              progress={progress}
              showPinyin={progress.showPinyin}
              onRateCard={handleRateSrsCard}
              onGoToCurriculum={() => setActiveTab('path')}
            />
          )}

          {activeTab === 'voice' && (
            <VoicePronunciationLab
              showPinyin={progress.showPinyin}
              passedIds={progress.passedVoiceIds ?? []}
              onPassPronunciation={handlePassVoiceChallenge}
            />
          )}

          {activeTab === 'lab' && <TonesRadicalsLab />}

          <footer
            className="row-between"
            style={{
              marginTop: 36,
              paddingTop: 18,
              borderTop: '1px solid var(--border)',
              fontSize: '0.82rem',
            }}
          >
            <span className="muted">
              {syncUser
                ? `Signed in as @${syncUser.username} — streaks, XP, and SRS cards sync across devices.`
                : 'Local mode — sign in via "Sync Across Devices" to sync streaks across phone, tablet, and desktop.'}
            </span>
            <button type="button" className="btn btn-sm" onClick={() => void handleReset()}>
              <RotateCcw size={13} /> Reset Progress
            </button>
          </footer>
        </>
      )}

      <SyncAccountModal
        isOpen={isSyncModalOpen}
        user={syncUser}
        syncStatus={syncStatus}
        lastSyncedAt={lastSyncedAt}
        syncError={syncError}
        progress={progress}
        onClose={() => setIsSyncModalOpen(false)}
        onRegister={handleRegister}
        onLogin={handleLogin}
        onGoogleLogin={handleGoogleLogin}
        onLogout={handleLogout}
        onSyncNow={handleSyncNow}
        onImportProgress={handleImportProgress}
      />

      <CelebrationOverlay trigger={celebrationTrigger} intensity={celebrationIntensity} />

      {xpBurst && (
        <div
          key={xpBurst.key}
          className="xp-burst-float"
          aria-live="polite"
        >
          +{xpBurst.amount} XP ✨
        </div>
      )}
    </div>
  );
}
export default App;

import { DailyActivity, LearnerProgress, MasteryTierId, SrsCardProgress } from '../types';
import { PASSING_SCORE_PERCENT } from './progression';

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + deltaDays);
  return getLocalDateKey(date);
}

export function isGoalMet(activity: DailyActivity | undefined, dailyGoalXp: number): boolean {
  if (!activity) return false;
  return activity.xp >= dailyGoalXp || Boolean(activity.freezeUsed);
}

export interface StreakSummary {
  currentStreak: number;
  longestStreak: number;
  todayXp: number;
  todayGoalMet: boolean;
  activeDaysCount: number;
  atRiskToday: boolean;
}

/**
 * Computes current and longest streaks from daily activity logs.
 * A day counts toward the streak if XP >= dailyGoalXp or a streak freeze was applied.
 * If today has not met the goal yet, the streak stays alive based on yesterday.
 */
export function computeStreakSummary(
  progress: LearnerProgress,
  today: Date = new Date(),
): StreakSummary {
  const todayKey = getLocalDateKey(today);
  const yesterdayKey = addDaysToDateKey(todayKey, -1);
  const { activityByDate, dailyGoalXp } = progress;

  const todayActivity = activityByDate[todayKey];
  const todayXp = todayActivity?.xp ?? 0;
  const todayGoalMet = isGoalMet(todayActivity, dailyGoalXp);

  // Determine current streak starting from today if goal met, else from yesterday
  let currentStreak = 0;
  let cursor = todayGoalMet ? todayKey : yesterdayKey;
  while (isGoalMet(activityByDate[cursor], dailyGoalXp)) {
    currentStreak += 1;
    cursor = addDaysToDateKey(cursor, -1);
  }

  // Compute longest streak across all recorded qualifying dates
  const qualifyingDates = Object.values(activityByDate)
    .filter((entry) => isGoalMet(entry, dailyGoalXp))
    .map((entry) => entry.date)
    .sort();

  let longestStreak = 0;
  let running = 0;
  let prevDate: string | null = null;

  for (const dateKey of qualifyingDates) {
    if (prevDate && addDaysToDateKey(prevDate, 1) === dateKey) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > longestStreak) {
      longestStreak = running;
    }
    prevDate = dateKey;
  }

  const atRiskToday = !todayGoalMet && isGoalMet(activityByDate[yesterdayKey], dailyGoalXp);

  return {
    currentStreak,
    longestStreak: Math.max(longestStreak, currentStreak),
    todayXp,
    todayGoalMet,
    activeDaysCount: qualifyingDates.length,
    atRiskToday,
  };
}

/**
 * Applies earned XP to today's activity and unlocks a streak freeze on every 7-day milestone
 * (up to a cap of 3 held freezes).
 */
export function recordLearningActivity(
  progress: LearnerProgress,
  xpEarned: number,
  options: {
    lessonId?: string;
    tierRevisionId?: MasteryTierId;
    quizScorePercent?: number;
    vocabIdsUnlocked?: string[];
    reviewsCompleted?: number;
    today?: Date;
  } = {},
): LearnerProgress {
  const today = options.today ?? new Date();
  const todayKey = getLocalDateKey(today);

  const prevSummary = computeStreakSummary(progress, today);
  const existingToday = progress.activityByDate[todayKey] ?? {
    date: todayKey,
    xp: 0,
    lessonsCompleted: 0,
    reviewsCompleted: 0,
  };

  const nextToday: DailyActivity = {
    ...existingToday,
    xp: existingToday.xp + Math.max(0, xpEarned),
    lessonsCompleted: existingToday.lessonsCompleted + (options.lessonId ? 1 : 0),
    reviewsCompleted: existingToday.reviewsCompleted + (options.reviewsCompleted ?? 0),
  };

  const passedQuiz =
    options.quizScorePercent === undefined || options.quizScorePercent >= PASSING_SCORE_PERCENT;
  const completedLessonIds =
    options.lessonId && passedQuiz && !progress.completedLessonIds.includes(options.lessonId)
      ? [...progress.completedLessonIds, options.lessonId]
      : progress.completedLessonIds;

  const lessonBestScores = { ...progress.lessonBestScores };
  if (options.lessonId && typeof options.quizScorePercent === 'number') {
    const prevBest = lessonBestScores[options.lessonId] ?? 0;
    lessonBestScores[options.lessonId] = Math.max(prevBest, options.quizScorePercent);
  }

  const tierRevisionBestScores = { ...(progress.tierRevisionBestScores ?? {}) };
  if (options.tierRevisionId && typeof options.quizScorePercent === 'number') {
    const prevBest = tierRevisionBestScores[options.tierRevisionId] ?? 0;
    tierRevisionBestScores[options.tierRevisionId] = Math.max(prevBest, options.quizScorePercent);
  }

  const srsCards = { ...progress.srsCards };
  if (options.vocabIdsUnlocked) {
    for (const vocabId of options.vocabIdsUnlocked) {
      if (!srsCards[vocabId]) {
        srsCards[vocabId] = {
          vocabId,
          intervalDays: 1,
          easeFactor: 2.5,
          repetitions: 1,
          nextReviewDate: addDaysToDateKey(todayKey, 1),
          lastReviewedDate: todayKey,
        };
      }
    }
  }

  const updated: LearnerProgress = {
    ...progress,
    totalXp: progress.totalXp + Math.max(0, xpEarned),
    completedLessonIds,
    lessonBestScores,
    tierRevisionBestScores,
    activityByDate: {
      ...progress.activityByDate,
      [todayKey]: nextToday,
    },
    srsCards,
  };

  const nextSummary = computeStreakSummary(updated, today);
  if (
    !prevSummary.todayGoalMet &&
    nextSummary.todayGoalMet &&
    nextSummary.currentStreak > 0 &&
    nextSummary.currentStreak % 7 === 0
  ) {
    updated.streakFreezes = Math.min(3, updated.streakFreezes + 1);
  }

  return updated;
}

/**
 * Uses one streak freeze token to protect yesterday if the user missed yesterday
 * while holding an earlier streak.
 */
export function applyStreakFreezeForYesterday(
  progress: LearnerProgress,
  today: Date = new Date(),
): LearnerProgress {
  if (progress.streakFreezes <= 0) return progress;
  const todayKey = getLocalDateKey(today);
  const yesterdayKey = addDaysToDateKey(todayKey, -1);
  const twoDaysAgoKey = addDaysToDateKey(todayKey, -2);

  const yesterdayMet = isGoalMet(progress.activityByDate[yesterdayKey], progress.dailyGoalXp);
  const twoDaysAgoMet = isGoalMet(progress.activityByDate[twoDaysAgoKey], progress.dailyGoalXp);

  if (yesterdayMet || !twoDaysAgoMet) {
    return progress;
  }

  const existingYesterday = progress.activityByDate[yesterdayKey] ?? {
    date: yesterdayKey,
    xp: 0,
    lessonsCompleted: 0,
    reviewsCompleted: 0,
  };

  return {
    ...progress,
    streakFreezes: progress.streakFreezes - 1,
    activityByDate: {
      ...progress.activityByDate,
      [yesterdayKey]: {
        ...existingYesterday,
        freezeUsed: true,
      },
    },
  };
}

/**
 * Updates an SRS flashcard using a simplified SM-2 interval schedule.
 */
export function reviewSrsCard(
  card: SrsCardProgress,
  quality: 'again' | 'good' | 'easy',
  today: Date = new Date(),
): SrsCardProgress {
  const todayKey = getLocalDateKey(today);
  let intervalDays = card.intervalDays;
  let repetitions = card.repetitions;
  let easeFactor = card.easeFactor;

  if (quality === 'again') {
    repetitions = 0;
    intervalDays = 1;
    easeFactor = Math.max(1.3, easeFactor - 0.2);
  } else if (quality === 'good') {
    repetitions += 1;
    if (repetitions === 1) intervalDays = 1;
    else if (repetitions === 2) intervalDays = 3;
    else intervalDays = Math.round(intervalDays * easeFactor);
  } else {
    repetitions += 1;
    easeFactor = Math.min(2.8, easeFactor + 0.15);
    intervalDays = Math.max(3, Math.round(intervalDays * easeFactor * 1.3));
  }

  return {
    ...card,
    intervalDays,
    repetitions,
    easeFactor,
    lastReviewedDate: todayKey,
    nextReviewDate: addDaysToDateKey(todayKey, intervalDays),
  };
}

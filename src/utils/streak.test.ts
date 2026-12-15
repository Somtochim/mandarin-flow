import { describe, expect, it } from 'vitest';
import { createInitialProgress } from './storage';
import {
  addDaysToDateKey,
  applyStreakFreezeForYesterday,
  computeStreakSummary,
  getLocalDateKey,
  recordLearningActivity,
  reviewSrsCard,
} from './streak';

describe('streak and SRS logic', () => {
  it('computes current and longest streaks across consecutive qualifying days', () => {
    const today = new Date(2026, 10, 29);
    const todayKey = getLocalDateKey(today);
    const d1 = addDaysToDateKey(todayKey, -1);
    const d2 = addDaysToDateKey(todayKey, -2);
    const d5 = addDaysToDateKey(todayKey, -5);
    const d6 = addDaysToDateKey(todayKey, -6);
    const d7 = addDaysToDateKey(todayKey, -7);
    const d8 = addDaysToDateKey(todayKey, -8);

    const progress = createInitialProgress();
    progress.dailyGoalXp = 40;
    progress.activityByDate = {
      [d8]: { date: d8, xp: 40, lessonsCompleted: 1, reviewsCompleted: 0 },
      [d7]: { date: d7, xp: 50, lessonsCompleted: 1, reviewsCompleted: 0 },
      [d6]: { date: d6, xp: 45, lessonsCompleted: 1, reviewsCompleted: 0 },
      [d5]: { date: d5, xp: 40, lessonsCompleted: 1, reviewsCompleted: 0 },
      [d2]: { date: d2, xp: 60, lessonsCompleted: 2, reviewsCompleted: 0 },
      [d1]: { date: d1, xp: 40, lessonsCompleted: 1, reviewsCompleted: 0 },
    };

    const summary = computeStreakSummary(progress, today);
    expect(summary.currentStreak).toBe(2);
    expect(summary.longestStreak).toBe(4);
    expect(summary.todayGoalMet).toBe(false);
    expect(summary.atRiskToday).toBe(true);
  });

  it('awards a streak freeze on 7-day milestones and records lesson completion', () => {
    const today = new Date(2026, 10, 29);
    const todayKey = getLocalDateKey(today);
    let progress = createInitialProgress();
    progress.dailyGoalXp = 30;
    progress.streakFreezes = 1;

    for (let i = 1; i <= 6; i += 1) {
      const key = addDaysToDateKey(todayKey, -i);
      progress.activityByDate[key] = {
        date: key,
        xp: 35,
        lessonsCompleted: 1,
        reviewsCompleted: 0,
      };
    }

    progress = recordLearningActivity(progress, 30, {
      lessonId: 'basic-1',
      quizScorePercent: 100,
      vocabIdsUnlocked: ['v-nihao'],
      today,
    });

    const summary = computeStreakSummary(progress, today);
    expect(summary.currentStreak).toBe(7);
    expect(summary.todayGoalMet).toBe(true);
    expect(progress.streakFreezes).toBe(2);
    expect(progress.completedLessonIds).toContain('basic-1');
    expect(progress.srsCards['v-nihao']).toBeDefined();
  });

  it('applies a streak freeze to rescue a missed yesterday', () => {
    const today = new Date(2026, 10, 29);
    const todayKey = getLocalDateKey(today);
    const twoDaysAgo = addDaysToDateKey(todayKey, -2);
    const threeDaysAgo = addDaysToDateKey(todayKey, -3);

    let progress = createInitialProgress();
    progress.dailyGoalXp = 40;
    progress.streakFreezes = 1;
    progress.activityByDate = {
      [threeDaysAgo]: { date: threeDaysAgo, xp: 40, lessonsCompleted: 1, reviewsCompleted: 0 },
      [twoDaysAgo]: { date: twoDaysAgo, xp: 40, lessonsCompleted: 1, reviewsCompleted: 0 },
    };

    progress = applyStreakFreezeForYesterday(progress, today);
    const summary = computeStreakSummary(progress, today);
    expect(progress.streakFreezes).toBe(0);
    expect(summary.currentStreak).toBe(3);
  });

  it('resets or expands SRS intervals based on recall rating', () => {
    const today = new Date(2026, 10, 29);
    const initialCard = {
      vocabId: 'v-nihao',
      intervalDays: 3,
      easeFactor: 2.5,
      repetitions: 2,
      nextReviewDate: '2026-11-29',
      lastReviewedDate: '2026-11-26',
    };

    const easyCard = reviewSrsCard(initialCard, 'easy', today);
    expect(easyCard.intervalDays).toBeGreaterThan(3);

    const againCard = reviewSrsCard(initialCard, 'again', today);
    expect(againCard.repetitions).toBe(0);
    expect(againCard.intervalDays).toBe(1);
  });
});

import { describe, expect, it } from 'vitest';
import { LESSONS, MASTERY_TIERS } from '../data/curriculum';
import { buildTierRevisionQuiz } from './quizBuilder';
import { createInitialProgress } from './storage';
import { recordLearningActivity } from './streak';
import {
  getTierProgress,
  getTierUnlockStatus,
  isLessonPassed,
  isTierRevisionPassed,
  MIN_LESSON_QUESTIONS,
  PASSING_SCORE_PERCENT,
  TIER_REVISION_QUESTION_COUNT,
} from './progression';

describe('tier progression gating (10+ lesson questions, 15-Q revision, 70% threshold)', () => {
  it('ensures every lesson has at least 10 valid questions and every tier has a 15-question revision', () => {
    for (const lesson of LESSONS) {
      expect(lesson.quiz.length).toBeGreaterThanOrEqual(MIN_LESSON_QUESTIONS);
      for (const q of lesson.quiz) {
        expect(q.options.length).toBe(4);
        expect(new Set(q.options).size).toBe(4);
        expect(q.correctIndex).toBeGreaterThanOrEqual(0);
        expect(q.correctIndex).toBeLessThan(q.options.length);
      }
    }

    for (const tier of MASTERY_TIERS) {
      const revision = buildTierRevisionQuiz(tier.id, LESSONS, TIER_REVISION_QUESTION_COUNT);
      expect(revision.length).toBe(TIER_REVISION_QUESTION_COUNT);
    }
  });

  it('keeps HSK 1 unlocked and locks HSK 2+ initially', () => {
    const progress = createInitialProgress();
    const hsk1 = getTierUnlockStatus('basic', MASTERY_TIERS, LESSONS, progress);
    const hsk2 = getTierUnlockStatus('elementary', MASTERY_TIERS, LESSONS, progress);
    const hsk3 = getTierUnlockStatus('intermediate', MASTERY_TIERS, LESSONS, progress);

    expect(hsk1.unlocked).toBe(true);
    expect(hsk2.unlocked).toBe(false);
    expect(hsk2.requiredTier?.id).toBe('basic');
    expect(hsk2.requiredPassedCount).toBe(0);
    expect(hsk2.requiredTotalCount).toBe(3);
    expect(hsk2.requiredRevisionPassed).toBe(false);
    expect(hsk3.unlocked).toBe(false);
  });

  it('does not count a lesson as passed or unlock HSK 2 when score is below 70%', () => {
    let progress = createInitialProgress();
    const hsk1Lessons = LESSONS.filter((l) => l.tierId === 'basic');

    progress = recordLearningActivity(progress, 25, {
      lessonId: hsk1Lessons[0].id,
      quizScorePercent: 100,
    });
    progress = recordLearningActivity(progress, 25, {
      lessonId: hsk1Lessons[1].id,
      quizScorePercent: 80,
    });
    progress = recordLearningActivity(progress, 15, {
      lessonId: hsk1Lessons[2].id,
      quizScorePercent: 67,
    });

    expect(isLessonPassed(hsk1Lessons[2].id, progress)).toBe(false);
    expect(progress.completedLessonIds).not.toContain(hsk1Lessons[2].id);
    expect(progress.lessonBestScores[hsk1Lessons[2].id]).toBe(67);

    const hsk1Summary = getTierProgress('basic', LESSONS, progress);
    expect(hsk1Summary.passedCount).toBe(2);
    expect(hsk1Summary.isComplete).toBe(false);

    const hsk2Status = getTierUnlockStatus('elementary', MASTERY_TIERS, LESSONS, progress);
    expect(hsk2Status.unlocked).toBe(false);
    expect(hsk2Status.requiredPassedCount).toBe(2);
  });

  it('requires both all HSK 1 lessons >= 70% AND the 15-question revision >= 70% to unlock HSK 2', () => {
    let progress = createInitialProgress();
    const hsk1Lessons = LESSONS.filter((l) => l.tierId === 'basic');

    for (const lesson of hsk1Lessons) {
      progress = recordLearningActivity(progress, 20, {
        lessonId: lesson.id,
        quizScorePercent: PASSING_SCORE_PERCENT,
      });
    }

    // Lessons passed, but compulsory 15-Q revision not yet passed -> HSK 2 still locked
    let hsk2Status = getTierUnlockStatus('elementary', MASTERY_TIERS, LESSONS, progress);
    expect(hsk2Status.unlocked).toBe(false);
    expect(hsk2Status.requiredPassedCount).toBe(3);
    expect(hsk2Status.requiredRevisionPassed).toBe(false);

    // Attempt revision with 67% -> still locked
    progress = recordLearningActivity(progress, 25, {
      tierRevisionId: 'basic',
      quizScorePercent: 67,
    });
    expect(isTierRevisionPassed('basic', progress)).toBe(false);
    hsk2Status = getTierUnlockStatus('elementary', MASTERY_TIERS, LESSONS, progress);
    expect(hsk2Status.unlocked).toBe(false);

    // Pass revision with 73% -> HSK 2 unlocks!
    progress = recordLearningActivity(progress, 40, {
      tierRevisionId: 'basic',
      quizScorePercent: 73,
    });
    expect(isTierRevisionPassed('basic', progress)).toBe(true);
    hsk2Status = getTierUnlockStatus('elementary', MASTERY_TIERS, LESSONS, progress);
    expect(hsk2Status.unlocked).toBe(true);

    const hsk3Status = getTierUnlockStatus('intermediate', MASTERY_TIERS, LESSONS, progress);
    expect(hsk3Status.unlocked).toBe(false);
  });
});

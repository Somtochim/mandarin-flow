import { LearnerProgress, Lesson, MasteryTier, MasteryTierId } from '../types';

export const PASSING_SCORE_PERCENT = 70;
export const MIN_LESSON_QUESTIONS = 10;
export const TIER_REVISION_QUESTION_COUNT = 15;

export function isLessonPassed(lessonId: string, progress: LearnerProgress): boolean {
  const bestScore = progress.lessonBestScores[lessonId];
  if (typeof bestScore === 'number') {
    return bestScore >= PASSING_SCORE_PERCENT;
  }
  return progress.completedLessonIds.includes(lessonId);
}

export function isTierRevisionPassed(
  tierId: MasteryTierId,
  progress: LearnerProgress,
): boolean {
  const bestScore = progress.tierRevisionBestScores?.[tierId];
  return typeof bestScore === 'number' && bestScore >= PASSING_SCORE_PERCENT;
}

export interface TierProgressSummary {
  total: number;
  passedCount: number;
  isComplete: boolean;
  revisionPassed: boolean;
}

export function getTierProgress(
  tierId: MasteryTierId,
  lessons: Lesson[],
  progress: LearnerProgress,
): TierProgressSummary {
  const tierLessons = lessons.filter((lesson) => lesson.tierId === tierId);
  const passedCount = tierLessons.filter((lesson) => isLessonPassed(lesson.id, progress)).length;
  return {
    total: tierLessons.length,
    passedCount,
    isComplete: tierLessons.length > 0 && passedCount === tierLessons.length,
    revisionPassed: isTierRevisionPassed(tierId, progress),
  };
}

export interface TierUnlockStatus {
  unlocked: boolean;
  requiredTier?: MasteryTier;
  requiredPassedCount: number;
  requiredTotalCount: number;
  requiredRevisionPassed: boolean;
}

/**
 * Tier 0 (HSK 1 / Basic) is always unlocked.
 * Each subsequent tier unlocks once:
 * 1) Every lesson in the previous tier has been passed with >= 70%, AND
 * 2) The previous tier's compulsory 15-question revision exercise has been passed with >= 70%.
 */
export function getTierUnlockStatus(
  tierId: MasteryTierId,
  tiers: MasteryTier[],
  lessons: Lesson[],
  progress: LearnerProgress,
): TierUnlockStatus {
  const tierIndex = tiers.findIndex((t) => t.id === tierId);
  if (tierIndex <= 0) {
    return {
      unlocked: true,
      requiredPassedCount: 0,
      requiredTotalCount: 0,
      requiredRevisionPassed: true,
    };
  }

  const prevTier = tiers[tierIndex - 1];
  const prevProgress = getTierProgress(prevTier.id, lessons, progress);

  return {
    unlocked: prevProgress.isComplete && prevProgress.revisionPassed,
    requiredTier: prevTier,
    requiredPassedCount: prevProgress.passedCount,
    requiredTotalCount: prevProgress.total,
    requiredRevisionPassed: prevProgress.revisionPassed,
  };
}

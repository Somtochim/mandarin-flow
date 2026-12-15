import { LearnerProgress } from '../types';

export function mergeClientProgress(
  existing: LearnerProgress,
  incoming: LearnerProgress,
): LearnerProgress {
  const completedLessonIds = [
    ...new Set([...existing.completedLessonIds, ...incoming.completedLessonIds]),
  ];
  const passedVoiceIds = [
    ...new Set([...(existing.passedVoiceIds ?? []), ...(incoming.passedVoiceIds ?? [])]),
  ];

  const lessonBestScores: Record<string, number> = { ...existing.lessonBestScores };
  for (const [id, score] of Object.entries(incoming.lessonBestScores)) {
    lessonBestScores[id] = Math.max(lessonBestScores[id] ?? 0, score);
  }

  const tierRevisionBestScores: Record<string, number> = {
    ...(existing.tierRevisionBestScores ?? {}),
  };
  for (const [tierId, score] of Object.entries(incoming.tierRevisionBestScores ?? {})) {
    tierRevisionBestScores[tierId] = Math.max(tierRevisionBestScores[tierId] ?? 0, score);
  }

  const activityByDate: LearnerProgress['activityByDate'] = {};
  const allDates = new Set([
    ...Object.keys(existing.activityByDate),
    ...Object.keys(incoming.activityByDate),
  ]);
  for (const dateKey of allDates) {
    const a = existing.activityByDate[dateKey];
    const b = incoming.activityByDate[dateKey];
    if (a && !b) activityByDate[dateKey] = a;
    else if (!a && b) activityByDate[dateKey] = b;
    else if (a && b) {
      activityByDate[dateKey] = {
        date: dateKey,
        xp: Math.max(a.xp, b.xp),
        lessonsCompleted: Math.max(a.lessonsCompleted, b.lessonsCompleted),
        reviewsCompleted: Math.max(a.reviewsCompleted, b.reviewsCompleted),
        ...(a.freezeUsed || b.freezeUsed ? { freezeUsed: true } : {}),
      };
    }
  }

  const srsCards = { ...existing.srsCards };
  for (const [vocabId, cardB] of Object.entries(incoming.srsCards)) {
    const cardA = srsCards[vocabId];
    if (
      !cardA ||
      cardB.lastReviewedDate > cardA.lastReviewedDate ||
      (cardB.lastReviewedDate === cardA.lastReviewedDate && cardB.repetitions >= cardA.repetitions)
    ) {
      srsCards[vocabId] = cardB;
    }
  }

  const activityXpSum = Object.values(activityByDate).reduce((sum, entry) => sum + entry.xp, 0);

  return {
    ...existing,
    ...incoming,
    totalXp: Math.max(existing.totalXp, incoming.totalXp, activityXpSum),
    streakFreezes: Math.max(existing.streakFreezes, incoming.streakFreezes),
    completedLessonIds,
    passedVoiceIds,
    lessonBestScores,
    tierRevisionBestScores,
    activityByDate,
    srsCards,
  };
}

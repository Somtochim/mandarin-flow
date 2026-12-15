export function createDefaultProgress() {
  return {
    totalXp: 0,
    dailyGoalXp: 40,
    streakFreezes: 1,
    completedLessonIds: [],
    passedVoiceIds: [],
    lessonBestScores: {},
    tierRevisionBestScores: {},
    activityByDate: {},
    srsCards: {},
    showPinyin: true,
    autoPlayAudio: false,
  };
}

export function normalizeProgress(raw) {
  const base = createDefaultProgress();
  if (!raw || typeof raw !== 'object') return base;

  const dailyGoalXp =
    typeof raw.dailyGoalXp === 'number' && Number.isFinite(raw.dailyGoalXp) && raw.dailyGoalXp > 0
      ? Math.round(raw.dailyGoalXp)
      : base.dailyGoalXp;

  const streakFreezes =
    typeof raw.streakFreezes === 'number' && Number.isFinite(raw.streakFreezes) && raw.streakFreezes >= 0
      ? Math.min(10, Math.round(raw.streakFreezes))
      : base.streakFreezes;

  const completedLessonIds = Array.isArray(raw.completedLessonIds)
    ? [...new Set(raw.completedLessonIds.filter((id) => typeof id === 'string' && id.length > 0))]
    : [];

  const passedVoiceIds = Array.isArray(raw.passedVoiceIds)
    ? [...new Set(raw.passedVoiceIds.filter((id) => typeof id === 'string' && id.length > 0))]
    : [];

  const lessonBestScores = {};
  if (raw.lessonBestScores && typeof raw.lessonBestScores === 'object') {
    for (const [k, v] of Object.entries(raw.lessonBestScores)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        lessonBestScores[k] = Math.max(0, Math.min(100, Math.round(v)));
      }
    }
  }

  const tierRevisionBestScores = {};
  if (raw.tierRevisionBestScores && typeof raw.tierRevisionBestScores === 'object') {
    for (const [k, v] of Object.entries(raw.tierRevisionBestScores)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        tierRevisionBestScores[k] = Math.max(0, Math.min(100, Math.round(v)));
      }
    }
  }

  const activityByDate = {};
  if (raw.activityByDate && typeof raw.activityByDate === 'object') {
    for (const [dateKey, entry] of Object.entries(raw.activityByDate)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !entry || typeof entry !== 'object') continue;
      activityByDate[dateKey] = {
        date: dateKey,
        xp: typeof entry.xp === 'number' && Number.isFinite(entry.xp) ? Math.max(0, Math.round(entry.xp)) : 0,
        lessonsCompleted:
          typeof entry.lessonsCompleted === 'number' && Number.isFinite(entry.lessonsCompleted)
            ? Math.max(0, Math.round(entry.lessonsCompleted))
            : 0,
        reviewsCompleted:
          typeof entry.reviewsCompleted === 'number' && Number.isFinite(entry.reviewsCompleted)
            ? Math.max(0, Math.round(entry.reviewsCompleted))
            : 0,
        ...(entry.freezeUsed ? { freezeUsed: true } : {}),
      };
    }
  }

  const srsCards = {};
  if (raw.srsCards && typeof raw.srsCards === 'object') {
    for (const [vocabId, card] of Object.entries(raw.srsCards)) {
      if (!card || typeof card !== 'object') continue;
      if (typeof card.nextReviewDate !== 'string' || typeof card.lastReviewedDate !== 'string') continue;
      srsCards[vocabId] = {
        vocabId,
        intervalDays:
          typeof card.intervalDays === 'number' && Number.isFinite(card.intervalDays)
            ? Math.max(1, Math.round(card.intervalDays))
            : 1,
        easeFactor:
          typeof card.easeFactor === 'number' && Number.isFinite(card.easeFactor)
            ? Math.max(1.3, Math.min(3.0, Number(card.easeFactor.toFixed(2))))
            : 2.5,
        repetitions:
          typeof card.repetitions === 'number' && Number.isFinite(card.repetitions)
            ? Math.max(0, Math.round(card.repetitions))
            : 0,
        nextReviewDate: card.nextReviewDate,
        lastReviewedDate: card.lastReviewedDate,
      };
    }
  }

  const activityXpSum = Object.values(activityByDate).reduce((sum, item) => sum + item.xp, 0);
  const rawTotalXp =
    typeof raw.totalXp === 'number' && Number.isFinite(raw.totalXp)
      ? Math.max(0, Math.round(raw.totalXp))
      : 0;

  return {
    totalXp: Math.max(rawTotalXp, activityXpSum),
    dailyGoalXp,
    streakFreezes,
    completedLessonIds,
    passedVoiceIds,
    lessonBestScores,
    tierRevisionBestScores,
    activityByDate,
    srsCards,
    showPinyin: typeof raw.showPinyin === 'boolean' ? raw.showPinyin : base.showPinyin,
    autoPlayAudio: typeof raw.autoPlayAudio === 'boolean' ? raw.autoPlayAudio : base.autoPlayAudio,
  };
}

/**
 * Merges two LearnerProgress snapshots without losing completed lessons,
 * daily streak XP, streak freezes, or newer SRS reviews.
 * Preferences (dailyGoalXp, showPinyin, autoPlayAudio) prefer `preferred`.
 */
export function mergeProgress(existingRaw, incomingRaw, preferIncomingSettings = true) {
  const a = normalizeProgress(existingRaw);
  const b = normalizeProgress(incomingRaw);
  const settingsSource = preferIncomingSettings ? b : a;

  const completedLessonIds = [...new Set([...a.completedLessonIds, ...b.completedLessonIds])];
  const passedVoiceIds = [...new Set([...(a.passedVoiceIds ?? []), ...(b.passedVoiceIds ?? [])])];

  const lessonBestScores = { ...a.lessonBestScores };
  for (const [id, score] of Object.entries(b.lessonBestScores)) {
    lessonBestScores[id] = Math.max(lessonBestScores[id] ?? 0, score);
  }

  const tierRevisionBestScores = { ...(a.tierRevisionBestScores ?? {}) };
  for (const [id, score] of Object.entries(b.tierRevisionBestScores ?? {})) {
    tierRevisionBestScores[id] = Math.max(tierRevisionBestScores[id] ?? 0, score);
  }

  const activityByDate = {};
  const allDates = new Set([...Object.keys(a.activityByDate), ...Object.keys(b.activityByDate)]);
  for (const dateKey of allDates) {
    const ea = a.activityByDate[dateKey];
    const eb = b.activityByDate[dateKey];
    if (ea && !eb) {
      activityByDate[dateKey] = ea;
    } else if (!ea && eb) {
      activityByDate[dateKey] = eb;
    } else if (ea && eb) {
      activityByDate[dateKey] = {
        date: dateKey,
        xp: Math.max(ea.xp, eb.xp),
        lessonsCompleted: Math.max(ea.lessonsCompleted, eb.lessonsCompleted),
        reviewsCompleted: Math.max(ea.reviewsCompleted, eb.reviewsCompleted),
        ...(ea.freezeUsed || eb.freezeUsed ? { freezeUsed: true } : {}),
      };
    }
  }

  const srsCards = { ...a.srsCards };
  for (const [vocabId, cardB] of Object.entries(b.srsCards)) {
    const cardA = srsCards[vocabId];
    if (!cardA) {
      srsCards[vocabId] = cardB;
    } else if (
      cardB.lastReviewedDate > cardA.lastReviewedDate ||
      (cardB.lastReviewedDate === cardA.lastReviewedDate && cardB.repetitions >= cardA.repetitions)
    ) {
      srsCards[vocabId] = cardB;
    }
  }

  const activityXpSum = Object.values(activityByDate).reduce((sum, item) => sum + item.xp, 0);

  const freezesUsedA = Object.values(a.activityByDate).filter((e) => e.freezeUsed).length;
  const freezesUsedB = Object.values(b.activityByDate).filter((e) => e.freezeUsed).length;
  let mergedStreakFreezes = Math.max(a.streakFreezes, b.streakFreezes);
  if (freezesUsedB > freezesUsedA) {
    mergedStreakFreezes = b.streakFreezes;
  } else if (freezesUsedA > freezesUsedB) {
    mergedStreakFreezes = a.streakFreezes;
  }

  return {
    totalXp: Math.max(a.totalXp, b.totalXp, activityXpSum),
    dailyGoalXp: settingsSource.dailyGoalXp,
    streakFreezes: mergedStreakFreezes,
    completedLessonIds,
    passedVoiceIds,
    lessonBestScores,
    tierRevisionBestScores,
    activityByDate,
    srsCards,
    showPinyin: settingsSource.showPinyin,
    autoPlayAudio: settingsSource.autoPlayAudio,
  };
}

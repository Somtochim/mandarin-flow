import { LearnerProgress } from '../types';

const STORAGE_KEY = 'mandarin_flow_progress_v1';

export function createInitialProgress(): LearnerProgress {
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

export function loadProgress(): LearnerProgress {
  if (typeof window === 'undefined') return createInitialProgress();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialProgress();
    const parsed = JSON.parse(raw) as Partial<LearnerProgress>;
    return {
      ...createInitialProgress(),
      ...parsed,
      lessonBestScores: parsed.lessonBestScores ?? {},
      tierRevisionBestScores: parsed.tierRevisionBestScores ?? {},
      activityByDate: parsed.activityByDate ?? {},
      srsCards: parsed.srsCards ?? {},
      completedLessonIds: Array.isArray(parsed.completedLessonIds) ? parsed.completedLessonIds : [],
      passedVoiceIds: Array.isArray(parsed.passedVoiceIds) ? parsed.passedVoiceIds : [],
    };
  } catch {
    return createInitialProgress();
  }
}

export function saveProgress(progress: LearnerProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore quota or storage unavailability errors
  }
}

export function clearProgress(): LearnerProgress {
  const initial = createInitialProgress();
  saveProgress(initial);
  return initial;
}

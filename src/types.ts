export type MasteryTierId = 'basic' | 'elementary' | 'intermediate' | 'advanced' | 'pro';

export type ToneNumber = 1 | 2 | 3 | 4 | 5;

export interface VocabItem {
  id: string;
  hanzi: string;
  pinyin: string;
  tones: ToneNumber[];
  meaning: string;
  partOfSpeech: string;
  breakdown: string;
  exampleHanzi: string;
  examplePinyin: string;
  exampleEnglish: string;
}

export interface GrammarPoint {
  title: string;
  pattern: string;
  explanation: string;
  examples: Array<{
    hanzi: string;
    pinyin: string;
    english: string;
  }>;
}

export type QuizQuestionType = 'meaning' | 'pinyin' | 'sentence' | 'tone';

export interface QuizQuestion {
  id: string;
  type: QuizQuestionType;
  prompt: string;
  hanzi?: string;
  pinyinHint?: string;
  audioText?: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface Lesson {
  id: string;
  tierId: MasteryTierId;
  order: number;
  title: string;
  chineseTitle: string;
  subtitle: string;
  estimatedMinutes: number;
  xpReward: number;
  vocab: VocabItem[];
  grammar: GrammarPoint;
  quiz: QuizQuestion[];
}

export interface MasteryTier {
  id: MasteryTierId;
  name: string;
  chineseName: string;
  hskLabel: string;
  description: string;
  accentColor: string;
}

export interface DailyActivity {
  date: string; // YYYY-MM-DD in local time
  xp: number;
  lessonsCompleted: number;
  reviewsCompleted: number;
  freezeUsed?: boolean;
}

export interface SrsCardProgress {
  vocabId: string;
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  nextReviewDate: string; // YYYY-MM-DD
  lastReviewedDate: string;
}

export interface LearnerProgress {
  totalXp: number;
  dailyGoalXp: number;
  streakFreezes: number;
  completedLessonIds: string[];
  passedVoiceIds?: string[];
  lessonBestScores: Record<string, number>;
  tierRevisionBestScores?: Record<string, number>;
  activityByDate: Record<string, DailyActivity>;
  srsCards: Record<string, SrsCardProgress>;
  showPinyin: boolean;
  autoPlayAudio: boolean;
}

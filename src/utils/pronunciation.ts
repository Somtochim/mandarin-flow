export interface CharMatchResult {
  char: string;
  matched: boolean;
}

export interface PronunciationEvaluation {
  score: number; // 0..100
  passed: boolean;
  bestTranscript: string;
  normalizedTarget: string;
  normalizedTranscript: string;
  charResults: CharMatchResult[];
  feedback: string;
}

const DIGIT_TO_HANZI: Record<string, string> = {
  '0': '零',
  '1': '一',
  '2': '二',
  '3': '三',
  '4': '四',
  '5': '五',
  '6': '六',
  '7': '七',
  '8': '八',
  '9': '九',
};

export function normalizeChineseText(input: string): string {
  const stripped = input
    .trim()
    .replace(/[\s\p{P}\p{S}]/gu, '')
    .toLowerCase();

  // Convert standalone Arabic digits often emitted by zh-CN ASR (e.g., "123" -> "一二三", "10" -> "十")
  return stripped
    .replace(/10/g, '十')
    .replace(/[0-9]/g, (d) => DIGIT_TO_HANZI[d] ?? d);
}

function computeLcsMatchedIndices(targetChars: string[], spokenChars: string[]): Set<number> {
  const m = targetChars.length;
  const n = spokenChars.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      if (targetChars[i - 1] === spokenChars[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const matchedTargetIndices = new Set<number>();
  let i = m;
  let j = n;
  while (i > 0 && j > 0) {
    if (targetChars[i - 1] === spokenChars[j - 1]) {
      matchedTargetIndices.add(i - 1);
      i -= 1;
      j -= 1;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) {
      i -= 1;
    } else {
      j -= 1;
    }
  }

  return matchedTargetIndices;
}

export function evaluateMandarinPronunciation(
  targetHanzi: string,
  transcriptAlternatives: string[],
): PronunciationEvaluation {
  const normalizedTarget = normalizeChineseText(targetHanzi);
  const targetChars = [...normalizedTarget];

  if (targetChars.length === 0 || transcriptAlternatives.length === 0) {
    return {
      score: 0,
      passed: false,
      bestTranscript: '',
      normalizedTarget,
      normalizedTranscript: '',
      charResults: targetChars.map((char) => ({ char, matched: false })),
      feedback: 'No Mandarin speech detected. Try speaking clearly closer to the mic.',
    };
  }

  let bestScore = -1;
  let bestTranscript = transcriptAlternatives[0] ?? '';
  let bestNormalized = '';
  let bestMatchedSet = new Set<number>();

  for (const rawAlt of transcriptAlternatives) {
    const normalizedAlt = normalizeChineseText(rawAlt);
    const altChars = [...normalizedAlt];
    const matchedIndices = computeLcsMatchedIndices(targetChars, altChars);

    // Penalize extra unrelated words slightly while prioritizing matching all target chars
    const recall = matchedIndices.size / targetChars.length;
    const extraCount = Math.max(0, altChars.length - matchedIndices.size);
    const lengthPenalty = extraCount * 0.08;
    const rawScore = Math.max(0, Math.min(100, Math.round((recall - lengthPenalty) * 100)));

    if (rawScore > bestScore) {
      bestScore = rawScore;
      bestTranscript = rawAlt;
      bestNormalized = normalizedAlt;
      bestMatchedSet = matchedIndices;
    }
  }

  const score = Math.max(0, bestScore);
  const charResults = targetChars.map((char, idx) => ({
    char,
    matched: bestMatchedSet.has(idx),
  }));

  const passed = score >= 70;
  let feedback = '';
  if (score === 100) {
    feedback = 'Spot-on pronunciation! Every character was recognized cleanly.';
  } else if (score >= 70) {
    feedback = 'Great job! Your pronunciation passed — review any dimmed characters for even sharper tones.';
  } else if (score >= 35) {
    feedback = 'Partial match. Listen to the 0.6x slow model and exaggerate each tone contour.';
  } else {
    feedback = 'Could not match the target phrase yet. Play the audio model and try again slowly.';
  }

  return {
    score,
    passed,
    bestTranscript,
    normalizedTarget,
    normalizedTranscript: bestNormalized,
    charResults,
    feedback,
  };
}

export interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

export interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

export interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

export interface SpeechRecognitionInstanceLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike;

export function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

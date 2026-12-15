import { Lesson, MasteryTierId, QuizQuestion, VocabItem } from '../types';

function pickDistractors(
  correct: string,
  candidates: string[],
  seed: number,
  count = 3,
): string[] {
  const unique = [...new Set(candidates.filter((c) => c && c !== correct))];
  if (unique.length <= count) return unique;

  const picked: string[] = [];
  const step = Math.max(1, Math.floor(unique.length / count));
  let idx = seed % unique.length;
  while (picked.length < count) {
    const candidate = unique[idx % unique.length];
    if (!picked.includes(candidate)) {
      picked.push(candidate);
    }
    idx += step;
    if (idx > unique.length * 4) break;
  }
  for (const item of unique) {
    if (picked.length >= count) break;
    if (!picked.includes(item)) picked.push(item);
  }
  return picked.slice(0, count);
}

function buildOptions(
  correct: string,
  distractors: string[],
  seed: number,
): { options: string[]; correctIndex: number } {
  const cleanDistractors = distractors.filter((d) => d && d !== correct).slice(0, 3);
  const slot = seed % (cleanDistractors.length + 1);
  const options = [...cleanDistractors];
  options.splice(slot, 0, correct);
  return { options, correctIndex: slot };
}

function makeVocabCandidates(
  lesson: Lesson,
  allVocab: VocabItem[],
): QuizQuestion[] {
  const generated: QuizQuestion[] = [];
  const sameLessonVocab = lesson.vocab;
  const pool = [...sameLessonVocab, ...allVocab.filter((v) => !sameLessonVocab.some((s) => s.id === v.id))];

  const allMeanings = pool.map((v) => v.meaning);
  const allPinyins = pool.map((v) => v.pinyin);
  const allHanzis = pool.map((v) => v.hanzi);
  const allExampleEnglish = pool.map((v) => v.exampleEnglish);

  // 1. Meaning -> Hanzi
  lesson.vocab.forEach((item, idx) => {
    const seed = lesson.order * 13 + idx * 5 + 1;
    const distractors = pickDistractors(item.hanzi, allHanzis, seed);
    if (distractors.length < 3) return;
    const { options, correctIndex } = buildOptions(item.hanzi, distractors, seed);
    generated.push({
      id: `${lesson.id}-gen-hanzi-${item.id}`,
      type: 'meaning',
      prompt: `How do you write "${item.meaning}" in Chinese?`,
      options,
      correctIndex,
      explanation: `"${item.meaning}" is written ${item.hanzi} (${item.pinyin}). ${item.breakdown}`,
    });
  });

  // 2. Hanzi -> Pinyin
  lesson.vocab.forEach((item, idx) => {
    const seed = lesson.order * 17 + idx * 7 + 2;
    const distractors = pickDistractors(item.pinyin, allPinyins, seed);
    if (distractors.length < 3) return;
    const { options, correctIndex } = buildOptions(item.pinyin, distractors, seed);
    generated.push({
      id: `${lesson.id}-gen-pinyin-${item.id}`,
      type: 'tone',
      prompt: `Select the correct Pinyin and tone marks for ${item.hanzi}:`,
      hanzi: item.hanzi,
      audioText: item.hanzi,
      options,
      correctIndex,
      explanation: `${item.hanzi} is pronounced "${item.pinyin}" and means "${item.meaning}".`,
    });
  });

  // 3. Listening -> Meaning
  lesson.vocab.forEach((item, idx) => {
    const seed = lesson.order * 19 + idx * 11 + 3;
    const distractors = pickDistractors(item.meaning, allMeanings, seed);
    if (distractors.length < 3) return;
    const { options, correctIndex } = buildOptions(item.meaning, distractors, seed);
    generated.push({
      id: `${lesson.id}-gen-listen-${item.id}`,
      type: 'meaning',
      prompt: 'Listen to the Mandarin audio and choose its meaning:',
      audioText: item.hanzi,
      options,
      correctIndex,
      explanation: `The audio said ${item.hanzi} (${item.pinyin}), meaning "${item.meaning}".`,
    });
  });

  // 4. Example sentence comprehension
  lesson.vocab.forEach((item, idx) => {
    const seed = lesson.order * 23 + idx * 3 + 4;
    const distractors = pickDistractors(item.exampleEnglish, allExampleEnglish, seed);
    if (distractors.length < 3) return;
    const { options, correctIndex } = buildOptions(item.exampleEnglish, distractors, seed);
    generated.push({
      id: `${lesson.id}-gen-sent-${item.id}`,
      type: 'sentence',
      prompt: 'What does this sentence mean?',
      hanzi: item.exampleHanzi,
      audioText: item.exampleHanzi,
      options,
      correctIndex,
      explanation: `${item.exampleHanzi} (${item.examplePinyin}) means "${item.exampleEnglish}".`,
    });
  });

  return generated;
}

/**
 * Ensures every lesson has at least `minQuestions` (default 10) unique, valid questions.
 * Keeps all handcrafted questions first, then fills with deterministic vocab/grammar checks.
 */
export function expandLessonQuiz(
  lesson: Lesson,
  allLessons: Lesson[],
  minQuestions = 10,
): QuizQuestion[] {
  if (lesson.quiz.length >= minQuestions) {
    return lesson.quiz;
  }

  const allVocab = allLessons.flatMap((l) => l.vocab);
  const seenPrompts = new Set(lesson.quiz.map((q) => `${q.prompt}::${q.hanzi ?? ''}`));
  const result: QuizQuestion[] = [...lesson.quiz];

  for (const candidate of makeVocabCandidates(lesson, allVocab)) {
    if (result.length >= minQuestions) break;
    const key = `${candidate.prompt}::${candidate.hanzi ?? ''}`;
    if (seenPrompts.has(key)) continue;
    seenPrompts.add(key);
    result.push(candidate);
  }

  return result;
}

/**
 * Builds a compulsory 15-question revision exercise for a given HSK tier
 * by sampling evenly across all lessons in that tier.
 */
export function buildTierRevisionQuiz(
  tierId: MasteryTierId,
  allLessons: Lesson[],
  questionCount = 15,
): QuizQuestion[] {
  const tierLessons = allLessons
    .filter((l) => l.tierId === tierId)
    .sort((a, b) => a.order - b.order);

  if (tierLessons.length === 0) return [];

  const expandedQueues = tierLessons.map((lesson) => expandLessonQuiz(lesson, allLessons, 10));
  const picked: QuizQuestion[] = [];
  const seenIds = new Set<string>();

  let round = 0;
  while (picked.length < questionCount) {
    let addedInRound = false;
    for (const queue of expandedQueues) {
      if (picked.length >= questionCount) break;
      const q = queue[round];
      if (q && !seenIds.has(q.id)) {
        seenIds.add(q.id);
        picked.push({ ...q, id: `rev-${tierId}-${q.id}` });
        addedInRound = true;
      }
    }
    if (!addedInRound) break;
    round += 1;
  }

  return picked;
}

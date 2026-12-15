import { describe, expect, it } from 'vitest';
import { evaluateMandarinPronunciation, normalizeChineseText } from './pronunciation';

describe('Mandarin pronunciation scoring', () => {
  it('normalizes punctuation, whitespace, and ASR digits to Hanzi', () => {
    expect(normalizeChineseText('你好！ ')).toBe('你好');
    expect(normalizeChineseText('123')).toBe('一二三');
    expect(normalizeChineseText('10点')).toBe('十点');
  });

  it('scores an exact or alternative match at 100% and passes', () => {
    const result = evaluateMandarinPronunciation('对不起', ['对不齐', '对不起。']);
    expect(result.score).toBe(100);
    expect(result.passed).toBe(true);
    expect(result.bestTranscript).toBe('对不起。');
    expect(result.charResults.every((c) => c.matched)).toBe(true);
  });

  it('gives partial character-level breakdown for partial matches', () => {
    const result = evaluateMandarinPronunciation('画蛇添足', ['画蛇天足']);
    expect(result.score).toBe(67);
    expect(result.passed).toBe(false);
    expect(result.charResults).toEqual([
      { char: '画', matched: true },
      { char: '蛇', matched: true },
      { char: '添', matched: false },
      { char: '足', matched: true },
    ]);
  });

  it('handles empty speech gracefully', () => {
    const result = evaluateMandarinPronunciation('你好', []);
    expect(result.score).toBe(0);
    expect(result.passed).toBe(false);
  });
});

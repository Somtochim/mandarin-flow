import { useState } from 'react';
import { RotateCcw, Sparkles, Volume2 } from 'lucide-react';
import { ALL_VOCAB_MAP } from '../data/curriculum';
import { LearnerProgress } from '../types';
import { speakMandarin } from '../utils/speech';
import { getLocalDateKey } from '../utils/streak';

interface ReviewDeckProps {
  progress: LearnerProgress;
  showPinyin: boolean;
  onRateCard: (vocabId: string, quality: 'again' | 'good' | 'easy') => void;
  onGoToCurriculum: () => void;
}

export function ReviewDeck({
  progress,
  showPinyin,
  onRateCard,
  onGoToCurriculum,
}: ReviewDeckProps) {
  const [revealed, setRevealed] = useState(false);

  const todayKey = getLocalDateKey(new Date());
  const allCards = Object.values(progress.srsCards);
  const dueCards = allCards
    .filter((card) => card.nextReviewDate <= todayKey)
    .sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate));

  // If no cards are due today, allow practicing unlocked cards early
  const activeQueue = dueCards.length > 0 ? dueCards : allCards;
  const currentSrs = activeQueue[0];
  const vocab = currentSrs ? ALL_VOCAB_MAP[currentSrs.vocabId] : undefined;

  if (!vocab || !currentSrs) {
    return (
      <div className="card flashcard-stage">
        <h2 style={{ margin: '0 0 8px' }}>Your Review Deck is Empty</h2>
        <p className="muted" style={{ margin: '0 0 20px' }}>
          Complete any lesson from the Basic-to-Pro path to unlock vocabulary cards into your spaced repetition queue.
        </p>
        <button type="button" className="btn btn-primary" onClick={onGoToCurriculum}>
          Browse Lessons
        </button>
      </div>
    );
  }

  const handleRate = (quality: 'again' | 'good' | 'easy') => {
    setRevealed(false);
    onRateCard(vocab.id, quality);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card row-between">
        <div>
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Spaced Repetition Review (记忆复习)</h2>
          <div className="muted" style={{ fontSize: '0.85rem' }}>
            {dueCards.length > 0
              ? `${dueCards.length} card${dueCards.length === 1 ? '' : 's'} due today`
              : `All caught up! Bonus practice across ${allCards.length} unlocked words`}
          </div>
        </div>
        <span className="stat-pill xp-pill">
          <Sparkles size={14} /> +5 XP per review
        </span>
      </div>

      <div key={vocab.id} className="card flashcard-stage">
        <div className="row-between" style={{ marginBottom: 18 }}>
          <span className="stat-pill" style={{ fontSize: '0.76rem' }}>
            Interval: {currentSrs.intervalDays}d
          </span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => speakMandarin(vocab.hanzi, 0.85)}
          >
            <Volume2 size={14} /> Hear Word
          </button>
        </div>

        <div className="hanzi" style={{ fontSize: '3.2rem', fontWeight: 700, marginBottom: 8 }}>
          {vocab.hanzi}
        </div>

        {revealed ? (
          <div className="anim-fade-up" style={{ marginTop: 12 }}>
            {showPinyin && (
              <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--vermilion)' }}>
                {vocab.pinyin}
              </div>
            )}
            <div style={{ fontSize: '1.15rem', fontWeight: 700, marginTop: 4 }}>{vocab.meaning}</div>
            <p className="muted" style={{ fontSize: '0.86rem', margin: '8px 0 14px' }}>
              {vocab.breakdown}
            </p>
            <div
              style={{
                padding: '10px 14px',
                borderRadius: 12,
                background: 'var(--surface-muted)',
                fontSize: '0.88rem',
                marginBottom: 20,
                textAlign: 'left',
              }}
            >
              <div className="hanzi" style={{ fontWeight: 600 }}>
                {vocab.exampleHanzi}
              </div>
              {showPinyin && <div className="muted">{vocab.examplePinyin}</div>}
              <div>{vocab.exampleEnglish}</div>
            </div>

            <div className="row-gap" style={{ justifyContent: 'center' }}>
              <button type="button" className="btn" onClick={() => handleRate('again')}>
                <RotateCcw size={15} /> Again (1d)
              </button>
              <button type="button" className="btn btn-dark" onClick={() => handleRate('good')}>
                Good ({Math.max(1, currentSrs.repetitions === 0 ? 1 : currentSrs.repetitions === 1 ? 3 : Math.round(currentSrs.intervalDays * currentSrs.easeFactor))}d)
              </button>
              <button type="button" className="btn btn-primary" onClick={() => handleRate('easy')}>
                Easy ({Math.max(3, Math.round(currentSrs.intervalDays * currentSrs.easeFactor * 1.3))}d)
              </button>
            </div>
          </div>
        ) : (
          <div style={{ marginTop: 22 }}>
            <button type="button" className="btn btn-dark" onClick={() => setRevealed(true)}>
              Reveal Pinyin &amp; Meaning
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

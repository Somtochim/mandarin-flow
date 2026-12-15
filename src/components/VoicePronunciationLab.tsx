import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Award, Mic, Sparkles } from 'lucide-react';
import { LESSONS, MASTERY_TIERS } from '../data/curriculum';
import { MasteryTierId } from '../types';
import { VoiceTesterWidget } from './VoiceTesterWidget';

interface VoiceChallenge {
  id: string;
  tierId: MasteryTierId | 'tones';
  tierLabel: string;
  kind: 'word' | 'sentence' | 'tone-pair';
  hanzi: string;
  pinyin: string;
  english: string;
  tip: string;
}

const TONE_PAIR_CHALLENGES: VoiceChallenge[] = [
  {
    id: 'tp-ma',
    tierId: 'tones',
    tierLabel: 'Tone Drill',
    kind: 'tone-pair',
    hanzi: '妈妈骂马',
    pinyin: 'māma mà mǎ',
    english: 'Mom scolds the horse',
    tip: 'Classic 4-tone contour contrast on the syllable ma: high flat → falling → dipping.',
  },
  {
    id: 'tp-maimai',
    tierId: 'tones',
    tierLabel: 'Tone Drill',
    kind: 'tone-pair',
    hanzi: '买还是卖',
    pinyin: 'mǎi háishi mài',
    english: 'Buy or sell?',
    tip: 'Dipping 3rd tone (mǎi, buy) vs. sharp falling 4th tone (mài, sell).',
  },
  {
    id: 'tp-shui',
    tierId: 'tones',
    tierLabel: 'Tone Drill',
    kind: 'tone-pair',
    hanzi: '水饺和睡觉',
    pinyin: 'shuǐjiǎo hé shuìjiào',
    english: 'Dumplings and sleeping',
    tip: '3rd+3rd sandhi (shuíjiǎo, dumplings) vs. 4th+4th falling (shuìjiào, sleep).',
  },
];

interface VoicePronunciationLabProps {
  showPinyin: boolean;
  onPassPronunciation: (challengeId: string) => void;
  passedIds: string[];
}

export function VoicePronunciationLab({
  showPinyin,
  onPassPronunciation,
  passedIds,
}: VoicePronunciationLabProps) {
  const [filterTier, setFilterTier] = useState<MasteryTierId | 'tones' | 'all'>('all');
  const [filterKind, setFilterKind] = useState<'all' | 'word' | 'sentence' | 'tone-pair'>('all');
  const [activeIndex, setActiveIndex] = useState(0);

  const allChallenges = useMemo<VoiceChallenge[]>(() => {
    const items: VoiceChallenge[] = [...TONE_PAIR_CHALLENGES];
    for (const lesson of LESSONS) {
      const tier = MASTERY_TIERS.find((t) => t.id === lesson.tierId);
      const tierLabel = tier ? `${tier.hskLabel} · ${tier.name.split(' · ')[0]}` : lesson.tierId;
      for (const vocab of lesson.vocab) {
        items.push({
          id: `voice-word-${vocab.id}`,
          tierId: lesson.tierId,
          tierLabel,
          kind: 'word',
          hanzi: vocab.hanzi,
          pinyin: vocab.pinyin,
          english: vocab.meaning,
          tip: vocab.breakdown,
        });
        items.push({
          id: `voice-sent-${vocab.id}`,
          tierId: lesson.tierId,
          tierLabel,
          kind: 'sentence',
          hanzi: vocab.exampleHanzi,
          pinyin: vocab.examplePinyin,
          english: vocab.exampleEnglish,
          tip: `From Lesson ${lesson.order}: ${lesson.title}`,
        });
      }
    }
    return items;
  }, []);

  const filtered = useMemo(() => {
    return allChallenges.filter((item) => {
      if (filterTier !== 'all' && item.tierId !== filterTier) return false;
      if (filterKind !== 'all' && item.kind !== filterKind) return false;
      return true;
    });
  }, [allChallenges, filterKind, filterTier]);

  const safeIndex = filtered.length > 0 ? Math.min(activeIndex, filtered.length - 1) : 0;
  const current = filtered[safeIndex];

  const handleSelectFilterTier = (tier: MasteryTierId | 'tones' | 'all') => {
    setFilterTier(tier);
    setActiveIndex(0);
  };

  const handleSelectFilterKind = (kind: 'all' | 'word' | 'sentence' | 'tone-pair') => {
    setFilterKind(kind);
    setActiveIndex(0);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="card row-between">
        <div>
          <div className="row-gap" style={{ marginBottom: 4 }}>
            <Mic size={19} color="var(--vermilion)" />
            <h2 style={{ margin: 0, fontSize: '1.2rem' }}>Voice Pronunciation Lab (发音测试)</h2>
          </div>
          <div className="muted" style={{ fontSize: '0.88rem' }}>
            Speak Mandarin into your mic for real-time character recognition, tone comparison, and playback.
          </div>
        </div>
        <div className="row-gap">
          <span className="stat-pill xp-pill">
            <Sparkles size={14} /> +10 XP on first pass per card
          </span>
          <span className="stat-pill">
            <Award size={14} color="var(--jade)" /> {passedIds.length} Passed
          </span>
        </div>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="row-gap">
          <button
            type="button"
            className={`btn btn-sm ${filterTier === 'all' ? 'btn-dark' : ''}`}
            onClick={() => handleSelectFilterTier('all')}
          >
            All Levels
          </button>
          <button
            type="button"
            className={`btn btn-sm ${filterTier === 'tones' ? 'btn-dark' : ''}`}
            onClick={() => handleSelectFilterTier('tones')}
          >
            Tone Drills
          </button>
          {MASTERY_TIERS.map((tier) => (
            <button
              key={tier.id}
              type="button"
              className={`btn btn-sm ${filterTier === tier.id ? 'btn-dark' : ''}`}
              onClick={() => handleSelectFilterTier(tier.id)}
            >
              {tier.hskLabel}
            </button>
          ))}
        </div>

        <div className="row-gap">
          <span className="muted" style={{ fontSize: '0.82rem', fontWeight: 600 }}>
            Format:
          </span>
          {(['all', 'word', 'sentence', 'tone-pair'] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              className={`btn btn-sm ${filterKind === kind ? 'btn-primary' : ''}`}
              onClick={() => handleSelectFilterKind(kind)}
            >
              {kind === 'all'
                ? 'All'
                : kind === 'word'
                  ? 'Words & Idioms'
                  : kind === 'sentence'
                    ? 'Full Sentences'
                    : 'Tone Contrast'}
            </button>
          ))}
        </div>
      </div>

      {current ? (
        <div key={current.id} className="card anim-fade-up" style={{ maxWidth: 680, width: '100%', margin: '0 auto' }}>
          <div className="row-between" style={{ marginBottom: 12 }}>
            <div className="row-gap">
              <span className="tone-pill tone-4">{current.tierLabel}</span>
              <span className="stat-pill" style={{ padding: '2px 9px', fontSize: '0.74rem' }}>
                {current.kind === 'word'
                  ? 'Vocabulary'
                  : current.kind === 'sentence'
                    ? 'Sentence'
                    : 'Tone Contrast'}
              </span>
              {passedIds.includes(current.id) && (
                <span className="tone-pill tone-3">Passed ✓</span>
              )}
            </div>
            <span className="muted" style={{ fontSize: '0.84rem', fontWeight: 600 }}>
              {safeIndex + 1} / {filtered.length}
            </span>
          </div>

          <VoiceTesterWidget
            targetHanzi={current.hanzi}
            targetPinyin={current.pinyin}
            targetEnglish={current.english}
            showPinyin={showPinyin}
            onPass={() => onPassPronunciation(current.id)}
          />

          <div
            style={{
              marginTop: 14,
              padding: '10px 12px',
              borderRadius: 10,
              background: 'var(--surface-muted)',
              fontSize: '0.84rem',
            }}
          >
            <strong>Pronunciation Tip:</strong> <span className="muted">{current.tip}</span>
          </div>

          <div className="row-between" style={{ marginTop: 18 }}>
            <button
              type="button"
              className="btn btn-sm"
              disabled={safeIndex === 0}
              onClick={() => setActiveIndex((prev) => Math.max(0, prev - 1))}
            >
              <ArrowLeft size={14} /> Previous
            </button>
            <button
              type="button"
              className="btn btn-sm btn-dark"
              disabled={safeIndex >= filtered.length - 1}
              onClick={() => setActiveIndex((prev) => Math.min(filtered.length - 1, prev + 1))}
            >
              Next Prompt <ArrowRight size={14} />
            </button>
          </div>
        </div>
      ) : (
        <div className="card flashcard-stage">
          <p className="muted">No prompts match that level + format combination. Try &quot;All&quot;.</p>
        </div>
      )}
    </div>
  );
}

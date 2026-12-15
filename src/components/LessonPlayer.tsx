import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  Mic,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import { Lesson } from '../types';
import { PASSING_SCORE_PERCENT } from '../utils/progression';
import { speakMandarin } from '../utils/speech';
import { VoiceTesterWidget } from './VoiceTesterWidget';

interface LessonPlayerProps {
  lesson: Lesson;
  showPinyin: boolean;
  onBack: () => void;
  onComplete: (lesson: Lesson, scorePercent: number, earnedXp: number) => void;
  onQuizCorrect?: () => void;
}

export function LessonPlayer({
  lesson,
  showPinyin,
  onBack,
  onComplete,
  onQuizCorrect,
}: LessonPlayerProps) {
  const [stage, setStage] = useState<'study' | 'quiz' | 'summary'>('study');
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [activeVoiceVocabId, setActiveVoiceVocabId] = useState<string | null>(null);

  const currentQuestion = lesson.quiz[questionIndex];
  const isAnswered = selectedOption !== null;

  const handleSelectOption = (idx: number) => {
    if (isAnswered) return;
    setSelectedOption(idx);
    if (idx === currentQuestion.correctIndex) {
      setCorrectCount((prev) => prev + 1);
      onQuizCorrect?.();
    }
  };

  const handleNextQuestion = () => {
    if (questionIndex + 1 < lesson.quiz.length) {
      setQuestionIndex((prev) => prev + 1);
      setSelectedOption(null);
    } else {
      const finalScore = Math.round((correctCount / lesson.quiz.length) * 100);
      const earnedXp = Math.max(
        10,
        Math.round(lesson.xpReward * (0.5 + 0.5 * (correctCount / lesson.quiz.length))),
      );
      setStage('summary');
      onComplete(lesson, finalScore, earnedXp);
    }
  };

  const finalScore = Math.round((correctCount / lesson.quiz.length) * 100);
  const passedLesson = finalScore >= PASSING_SCORE_PERCENT;
  const earnedXp = Math.max(
    10,
    Math.round(lesson.xpReward * (0.5 + 0.5 * (correctCount / lesson.quiz.length))),
  );

  const handleRetryQuiz = () => {
    setQuestionIndex(0);
    setSelectedOption(null);
    setCorrectCount(0);
    setStage('quiz');
  };

  return (
    <div className="player-shell">
      <div className="card row-between anim-fade-up">
        <div className="row-gap">
          <button type="button" className="btn btn-sm" onClick={onBack}>
            <ArrowLeft size={15} /> Back to Path
          </button>
          <div>
            <div style={{ fontWeight: 800, fontSize: '1.05rem' }}>
              {lesson.title}{' '}
              <span className="hanzi muted" style={{ fontWeight: 500 }}>
                ({lesson.chineseTitle})
              </span>
            </div>
            <div className="muted" style={{ fontSize: '0.82rem' }}>
              {lesson.subtitle}
            </div>
          </div>
        </div>

        <div className="row-gap">
          <span className={`tone-pill ${stage === 'study' ? 'tone-1' : 'tone-3'}`}>
            {stage === 'study' ? '1. Study & Listen' : stage === 'quiz' ? '2. Practice Quiz' : 'Complete'}
          </span>
        </div>
      </div>

      {stage === 'study' && (
        <>
          <div className="vocab-grid stagger-children">
            {lesson.vocab.map((item) => (
              <div key={item.id} className="vocab-card">
                <div className="row-between">
                  <span className="stat-pill" style={{ padding: '2px 9px', fontSize: '0.74rem' }}>
                    {item.partOfSpeech}
                  </span>
                  <div className="row-gap" style={{ gap: 6 }}>
                    {item.tones.map((t, idx) => (
                      <span key={idx} className={`tone-pill tone-${t}`}>
                        T{t === 5 ? '·' : t}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="row-between" style={{ alignItems: 'flex-end' }}>
                  <div>
                    <div className="vocab-hanzi hanzi">{item.hanzi}</div>
                    {showPinyin && (
                      <div style={{ fontWeight: 700, color: 'var(--vermilion)', fontSize: '1rem' }}>
                        {item.pinyin}
                      </div>
                    )}
                  </div>
                  <div className="row-gap" style={{ gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => speakMandarin(item.hanzi, 0.9)}
                      title="Play natural speed"
                    >
                      <Volume2 size={14} /> Listen
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => speakMandarin(item.hanzi, 0.62)}
                      title="Play slow pronunciation"
                    >
                      0.6x
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${activeVoiceVocabId === item.id ? 'btn-dark' : ''}`}
                      onClick={() =>
                        setActiveVoiceVocabId((prev) => (prev === item.id ? null : item.id))
                      }
                      title="Test your pronunciation with mic"
                    >
                      <Mic size={13} /> Speak
                    </button>
                  </div>
                </div>

                {activeVoiceVocabId === item.id && (
                  <VoiceTesterWidget
                    targetHanzi={item.hanzi}
                    targetPinyin={item.pinyin}
                    targetEnglish={item.meaning}
                    showPinyin={showPinyin}
                    compact
                  />
                )}

                <div style={{ fontWeight: 700, fontSize: '1.02rem' }}>{item.meaning}</div>
                <div className="muted" style={{ fontSize: '0.83rem' }}>
                  {item.breakdown}
                </div>

                <div
                  style={{
                    marginTop: 'auto',
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'var(--surface-muted)',
                    fontSize: '0.86rem',
                  }}
                >
                  <div className="row-between" style={{ marginBottom: 2 }}>
                    <span className="hanzi" style={{ fontWeight: 600 }}>
                      {item.exampleHanzi}
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ padding: '3px 8px' }}
                      onClick={() => speakMandarin(item.exampleHanzi, 0.88)}
                      aria-label="Hear example sentence"
                    >
                      <Volume2 size={13} />
                    </button>
                  </div>
                  {showPinyin && <div className="muted">{item.examplePinyin}</div>}
                  <div>{item.exampleEnglish}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="grammar-box">
            <div className="row-gap" style={{ marginBottom: 6 }}>
              <BookOpen size={18} color="var(--vermilion)" />
              <h3 style={{ margin: 0, fontSize: '1.08rem' }}>{lesson.grammar.title}</h3>
            </div>
            <div className="grammar-pattern">{lesson.grammar.pattern}</div>
            <p style={{ margin: '0 0 12px', fontSize: '0.92rem' }}>{lesson.grammar.explanation}</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {lesson.grammar.examples.map((ex, i) => (
                <div key={i} className="row-between grammar-example-row">
                  <div>
                    <div className="hanzi" style={{ fontWeight: 700 }}>
                      {ex.hanzi}
                    </div>
                    {showPinyin && (
                      <div className="muted" style={{ fontSize: '0.84rem' }}>
                        {ex.pinyin}
                      </div>
                    )}
                    <div style={{ fontSize: '0.86rem' }}>{ex.english}</div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => speakMandarin(ex.hanzi, 0.85)}
                  >
                    <Volume2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="row-between">
            <span className="muted" style={{ fontSize: '0.88rem' }}>
              Ready to lock in these patterns and earn up to <strong>+{lesson.xpReward} XP</strong>?
            </span>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setStage('quiz')}
            >
              Start Practice Quiz ({lesson.quiz.length} questions) <ArrowRight size={16} />
            </button>
          </div>
        </>
      )}

      {stage === 'quiz' && currentQuestion && (
        <div className="card" style={{ maxWidth: 680, margin: '0 auto', width: '100%' }}>
          <div className="row-between" style={{ marginBottom: 14 }}>
            <span className="muted" style={{ fontSize: '0.85rem', fontWeight: 600 }}>
              Question {questionIndex + 1} of {lesson.quiz.length}
            </span>
            <span className="tone-pill tone-4" style={{ textTransform: 'capitalize' }}>
              {currentQuestion.type} check
            </span>
          </div>

          <div className="progress-track" style={{ marginBottom: 18, height: 7 }}>
            <div
              className="progress-fill"
              style={{ width: `${((questionIndex + (isAnswered ? 1 : 0)) / lesson.quiz.length) * 100}%` }}
            />
          </div>

          <h3 style={{ margin: '0 0 12px', fontSize: '1.15rem' }}>{currentQuestion.prompt}</h3>

          {currentQuestion.hanzi && (
            <div className="row-gap" style={{ marginBottom: 16 }}>
              <span className="hanzi" style={{ fontSize: '2.1rem', fontWeight: 700 }}>
                {currentQuestion.hanzi}
              </span>
              {currentQuestion.audioText && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => speakMandarin(currentQuestion.audioText!, 0.85)}
                >
                  <Volume2 size={14} /> Hear Audio
                </button>
              )}
            </div>
          )}

          {!currentQuestion.hanzi && currentQuestion.audioText && (
            <div style={{ marginBottom: 16 }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => speakMandarin(currentQuestion.audioText!, 0.85)}
              >
                <Volume2 size={14} /> Hear Mandarin Audio
              </button>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {currentQuestion.options.map((option, idx) => {
              let stateClass = '';
              if (isAnswered) {
                if (idx === currentQuestion.correctIndex) {
                  stateClass = 'selected-correct';
                } else if (idx === selectedOption) {
                  stateClass = 'selected-wrong';
                }
              }
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={isAnswered}
                  className={`quiz-option hanzi ${stateClass}`}
                  onClick={() => handleSelectOption(idx)}
                >
                  {option}
                </button>
              );
            })}
          </div>

          {isAnswered && (
            <div
              className={`quiz-feedback ${
                selectedOption === currentQuestion.correctIndex ? 'correct' : 'wrong'
              }`}
            >
              <div className="row-gap" style={{ fontWeight: 700, marginBottom: 4 }}>
                {selectedOption === currentQuestion.correctIndex ? (
                  <>
                    <CheckCircle2 size={18} color="var(--jade)" /> Correct!
                  </>
                ) : (
                  <>
                    <XCircle size={18} color="var(--vermilion)" /> Not quite
                  </>
                )}
              </div>
              <div style={{ fontSize: '0.9rem' }}>{currentQuestion.explanation}</div>
              <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-dark" onClick={handleNextQuestion}>
                  {questionIndex + 1 < lesson.quiz.length ? 'Next Question' : 'Finish Lesson'}{' '}
                  <ArrowRight size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {stage === 'summary' && (
        <div className="card flashcard-stage">
          <div className="summary-badge" style={!passedLesson ? { background: 'var(--vermilion-soft)', color: 'var(--vermilion)' } : undefined}>
            <GraduationCap size={30} />
          </div>
          <h2 style={{ margin: '0 0 6px' }}>
            {passedLesson ? 'Lesson Passed! 太棒了！' : 'Keep Practicing! 再接再厉！'}
          </h2>
          <p className="muted" style={{ margin: '0 0 18px' }}>
            You scored <strong>{finalScore}%</strong> ({correctCount}/{lesson.quiz.length}) on{' '}
            <strong>{lesson.title}</strong>.
            {!passedLesson && (
              <>
                {' '}Score at least <strong>{PASSING_SCORE_PERCENT}%</strong> to pass this lesson and count it toward unlocking the next tier.
              </>
            )}
          </p>

          <div className="row-gap" style={{ justifyContent: 'center', marginBottom: 22 }}>
            <span className="stat-pill xp-pill">
              <Sparkles size={15} /> +{earnedXp} XP added to today&apos;s streak
            </span>
            <span className="stat-pill">
              {lesson.vocab.length} words added to SRS Review Deck
            </span>
          </div>

          <div className="row-gap" style={{ justifyContent: 'center' }}>
            {!passedLesson && (
              <button type="button" className="btn btn-primary" onClick={handleRetryQuiz}>
                Retry Practice Quiz
              </button>
            )}
            <button
              type="button"
              className={passedLesson ? 'btn btn-primary' : 'btn'}
              onClick={onBack}
            >
              Continue Learning Path
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

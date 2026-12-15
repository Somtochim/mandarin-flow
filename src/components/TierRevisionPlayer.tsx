import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import { MasteryTier, QuizQuestion } from '../types';
import { PASSING_SCORE_PERCENT } from '../utils/progression';
import { speakMandarin } from '../utils/speech';

interface TierRevisionPlayerProps {
  tier: MasteryTier;
  questions: QuizQuestion[];
  onBack: () => void;
  onComplete: (tier: MasteryTier, scorePercent: number, earnedXp: number) => void;
  onQuizCorrect?: () => void;
}

const REVISION_XP_REWARD = 50;

export function TierRevisionPlayer({
  tier,
  questions,
  onBack,
  onComplete,
  onQuizCorrect,
}: TierRevisionPlayerProps) {
  const [stage, setStage] = useState<'quiz' | 'summary'>('quiz');
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);

  const currentQuestion = questions[questionIndex];
  const isAnswered = selectedOption !== null;

  const handleSelectOption = (idx: number) => {
    if (isAnswered || !currentQuestion) return;
    setSelectedOption(idx);
    if (idx === currentQuestion.correctIndex) {
      setCorrectCount((prev) => prev + 1);
      onQuizCorrect?.();
    }
  };

  const finalScore =
    questions.length > 0 ? Math.round((correctCount / questions.length) * 100) : 0;
  const passed = finalScore >= PASSING_SCORE_PERCENT;
  const earnedXp = Math.max(
    15,
    Math.round(REVISION_XP_REWARD * (0.4 + 0.6 * (correctCount / Math.max(1, questions.length)))),
  );

  const handleNextQuestion = () => {
    if (questionIndex + 1 < questions.length) {
      setQuestionIndex((prev) => prev + 1);
      setSelectedOption(null);
    } else {
      setStage('summary');
      onComplete(tier, finalScore, earnedXp);
    }
  };

  const handleRetry = () => {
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
              {tier.hskLabel} Compulsory Revision Exercise{' '}
              <span className="hanzi muted" style={{ fontWeight: 500 }}>
                ({tier.chineseName} · 总复习)
              </span>
            </div>
            <div className="muted" style={{ fontSize: '0.82rem' }}>
              Score at least {PASSING_SCORE_PERCENT}% across {questions.length} questions to unlock the next HSK level
            </div>
          </div>
        </div>

        <span className="tone-pill tone-2">
          {stage === 'quiz' ? `${questions.length} Questions` : 'Results'}
        </span>
      </div>

      {stage === 'quiz' && currentQuestion && (
        <div className="card" style={{ maxWidth: 680, margin: '0 auto', width: '100%' }}>
          <div className="row-between" style={{ marginBottom: 14 }}>
            <span className="muted" style={{ fontSize: '0.85rem', fontWeight: 600 }}>
              Question {questionIndex + 1} of {questions.length}
            </span>
            <span className="tone-pill tone-4" style={{ textTransform: 'capitalize' }}>
              {currentQuestion.type} revision
            </span>
          </div>

          <div className="progress-track" style={{ marginBottom: 18, height: 7 }}>
            <div
              className="progress-fill"
              style={{
                width: `${((questionIndex + (isAnswered ? 1 : 0)) / questions.length) * 100}%`,
              }}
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
                  {questionIndex + 1 < questions.length ? 'Next Question' : 'Finish Revision'}{' '}
                  <ArrowRight size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {stage === 'summary' && (
        <div className="card flashcard-stage">
          <div
            className="summary-badge"
            style={
              !passed
                ? { background: 'var(--vermilion-soft)', color: 'var(--vermilion)' }
                : undefined
            }
          >
            <Award size={30} />
          </div>
          <h2 style={{ margin: '0 0 6px' }}>
            {passed ? `${tier.hskLabel} Revision Passed! 恭喜通关！` : 'Keep Practicing! 再接再厉！'}
          </h2>
          <p className="muted" style={{ margin: '0 0 18px' }}>
            You scored <strong>{finalScore}%</strong> ({correctCount}/{questions.length}) on the{' '}
            <strong>{tier.hskLabel} Compulsory Revision Exercise</strong>.
            {passed
              ? ' The next HSK tier is now unlocked!'
              : ` Score at least ${PASSING_SCORE_PERCENT}% to unlock the next HSK tier.`}
          </p>

          <div className="row-gap" style={{ justifyContent: 'center', marginBottom: 22 }}>
            <span className="stat-pill xp-pill">
              <Sparkles size={15} /> +{earnedXp} XP added to today&apos;s streak
            </span>
          </div>

          <div className="row-gap" style={{ justifyContent: 'center' }}>
            {!passed && (
              <button type="button" className="btn btn-primary" onClick={handleRetry}>
                Retry 15-Question Revision
              </button>
            )}
            <button
              type="button"
              className={passed ? 'btn btn-primary' : 'btn'}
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

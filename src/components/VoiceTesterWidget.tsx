import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Mic,
  Play,
  RotateCcw,
  Square,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  evaluateMandarinPronunciation,
  getSpeechRecognitionCtor,
  PronunciationEvaluation,
  SpeechRecognitionInstanceLike,
} from '../utils/pronunciation';
import { speakMandarin } from '../utils/speech';

interface VoiceTesterWidgetProps {
  targetHanzi: string;
  targetPinyin?: string;
  targetEnglish?: string;
  showPinyin: boolean;
  compact?: boolean;
  onPass?: (score: number) => void;
}

export function VoiceTesterWidget({
  targetHanzi,
  targetPinyin,
  targetEnglish,
  showPinyin,
  compact = false,
  onPass,
}: VoiceTesterWidgetProps) {
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [micLevel, setMicLevel] = useState(0);
  const [evaluation, setEvaluation] = useState<PronunciationEvaluation | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const recordedUrlRef = useRef<string | null>(null);
  const hasFinalResultRef = useRef(false);

  const speechSupported = getSpeechRecognitionCtor() !== null;

  const stopMediaCapture = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setMicLevel(0);

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
    mediaRecorderRef.current = null;

    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }

    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
  }, []);

  const stopAll = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }
    stopMediaCapture();
    setIsListening(false);
  }, [stopMediaCapture]);

  // Reset state cleanly when target changes
  useEffect(() => {
    stopAll();
    setEvaluation(null);
    setInterimText('');
    setErrorMsg(null);
    if (recordedUrlRef.current) {
      URL.revokeObjectURL(recordedUrlRef.current);
      recordedUrlRef.current = null;
    }
    setRecordedUrl(null);
  }, [targetHanzi, stopAll]);

  useEffect(() => {
    return () => {
      stopAll();
      if (recordedUrlRef.current) {
        URL.revokeObjectURL(recordedUrlRef.current);
      }
    };
  }, [stopAll]);

  const startAudioMonitorAndRecorder = async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return;
    }

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaStreamRef.current = stream;

    // Live mic volume meter
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const updateLevel = () => {
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (let i = 0; i < data.length; i += 1) {
          const v = Math.abs(data[i] - 128) / 128;
          if (v > peak) peak = v;
        }
        setMicLevel(Math.min(100, Math.round(peak * 220)));
        rafRef.current = requestAnimationFrame(updateLevel);
      };
      updateLevel();
    }

    // Record user clip for playback comparison
    if (typeof MediaRecorder !== 'undefined') {
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        if (chunksRef.current.length === 0) return;
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (recordedUrlRef.current) {
          URL.revokeObjectURL(recordedUrlRef.current);
        }
        const url = URL.createObjectURL(blob);
        recordedUrlRef.current = url;
        setRecordedUrl(url);
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
    }
  };

  const handleStartTest = async () => {
    setErrorMsg(null);
    setEvaluation(null);
    setInterimText('');
    hasFinalResultRef.current = false;

    try {
      await startAudioMonitorAndRecorder();
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Microphone permission was denied. Allow mic access in your browser to test pronunciation.'
          : 'Could not access your microphone. Check that a mic is connected.';
      setErrorMsg(msg);
      stopMediaCapture();
      return;
    }

    const RecognitionCtor = getSpeechRecognitionCtor();
    if (!RecognitionCtor) {
      // Fallback: record-and-compare mode without automatic ASR scoring
      setIsListening(true);
      return;
    }

    const recognition = new RecognitionCtor();
    recognition.lang = 'zh-CN';
    recognition.interimResults = true;
    recognition.maxAlternatives = 5;
    recognition.continuous = false;

    recognition.onresult = (event) => {
      const lastIdx = event.results.length - 1;
      if (lastIdx < 0) return;
      const result = event.results[lastIdx];

      const alternatives: string[] = [];
      for (let i = 0; i < result.length; i += 1) {
        if (result[i]?.transcript) {
          alternatives.push(result[i].transcript);
        }
      }

      if (!result.isFinal) {
        setInterimText(alternatives[0] ?? '');
        return;
      }

      hasFinalResultRef.current = true;
      setInterimText('');
      const evalResult = evaluateMandarinPronunciation(targetHanzi, alternatives);
      setEvaluation(evalResult);
      if (evalResult.passed && onPass) {
        onPass(evalResult.score);
      }
      stopAll();
    };

    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setErrorMsg('Microphone permission denied by browser.');
      } else if (event.error === 'no-speech') {
        setErrorMsg('No speech heard — click Speak and say the phrase clearly.');
      } else if (event.error !== 'aborted') {
        setErrorMsg(`Speech recognition error (${event.error}). Try again or use playback comparison.`);
      }
      stopAll();
    };

    recognition.onend = () => {
      if (!hasFinalResultRef.current) {
        stopMediaCapture();
        setIsListening(false);
      }
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    try {
      recognition.start();
    } catch {
      setErrorMsg('Unable to start speech recognition. Please try again.');
      stopAll();
    }
  };

  const playRecordedVoice = () => {
    if (!recordedUrl) return;
    const audio = new Audio(recordedUrl);
    void audio.play().catch(() => {});
  };

  return (
    <div className={compact ? 'voice-box-compact' : 'voice-box'}>
      {!compact && (
        <div style={{ textAlign: 'center', marginBottom: 14 }}>
          <div className="hanzi" style={{ fontSize: '2.6rem', fontWeight: 700, lineHeight: 1.2 }}>
            {targetHanzi}
          </div>
          {showPinyin && targetPinyin && (
            <div style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--vermilion)', marginTop: 4 }}>
              {targetPinyin}
            </div>
          )}
          {targetEnglish && (
            <div className="muted" style={{ fontSize: '0.95rem', marginTop: 2 }}>
              {targetEnglish}
            </div>
          )}
        </div>
      )}

      <div className="row-gap" style={{ justifyContent: compact ? 'flex-start' : 'center', marginBottom: 10 }}>
        {!isListening ? (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleStartTest()}>
            <Mic size={14} /> {evaluation ? 'Try Again' : 'Test Pronunciation'}
          </button>
        ) : (
          <button type="button" className="btn btn-dark btn-sm mic-recording" onClick={stopAll}>
            <Square size={13} /> Stop Recording
          </button>
        )}

        <button
          type="button"
          className="btn btn-sm"
          onClick={() => speakMandarin(targetHanzi, 0.9)}
        >
          <Volume2 size={14} /> Model (1.0x)
        </button>

        <button
          type="button"
          className="btn btn-sm"
          onClick={() => speakMandarin(targetHanzi, 0.62)}
        >
          0.6x Slow
        </button>

        {recordedUrl && (
          <button type="button" className="btn btn-sm" onClick={playRecordedVoice}>
            <Play size={13} /> Play My Voice
          </button>
        )}
      </div>

      {isListening && (
        <div style={{ marginTop: 8 }}>
          <div className="row-between" style={{ fontSize: '0.8rem', marginBottom: 4 }}>
            <span style={{ color: 'var(--vermilion)', fontWeight: 700 }}>
              Listening for Mandarin (zh-CN)...
            </span>
            <span className="muted">{interimText ? `Hearing: "${interimText}"` : 'Speak clearly'}</span>
          </div>
          <div className="progress-track" style={{ height: 6 }}>
            <div
              className="progress-fill"
              style={{
                width: `${Math.max(8, micLevel)}%`,
                transition: 'width 60ms linear',
              }}
            />
          </div>
        </div>
      )}

      {!speechSupported && (
        <div className="muted" style={{ fontSize: '0.8rem', marginTop: 6 }}>
          Automatic Mandarin scoring requires Chrome, Edge, or Safari Web Speech API. You can still record with <strong>Test Pronunciation</strong>, play back your voice, and compare it against the native model!
          {recordedUrl && onPass && !evaluation && (
            <div style={{ marginTop: 8 }}>
              <button
                type="button"
                className="btn btn-sm btn-dark"
                onClick={() => {
                  const selfEval = evaluateMandarinPronunciation(targetHanzi, [targetHanzi]);
                  setEvaluation({
                    ...selfEval,
                    bestTranscript: '(Self-checked via audio playback)',
                    feedback: 'Recorded & compared with native Mandarin audio.',
                  });
                  onPass(100);
                }}
              >
                <CheckCircle2 size={13} /> Mark Self-Check Passed
              </button>
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <div style={{ color: 'var(--vermilion)', fontSize: '0.82rem', marginTop: 8, fontWeight: 600 }}>
          {errorMsg}
        </div>
      )}

      {evaluation && (
        <div
          className={`quiz-feedback ${evaluation.passed ? 'correct' : 'wrong'}`}
          style={{ marginTop: 10, padding: compact ? '10px 12px' : '14px 16px' }}
        >
          <div className="row-between" style={{ marginBottom: 6 }}>
            <span className="row-gap" style={{ fontWeight: 700, fontSize: '0.92rem' }}>
              {evaluation.passed ? (
                <>
                  <CheckCircle2 size={16} color="var(--jade)" /> {evaluation.score}% Match — Passed!
                </>
              ) : (
                <>
                  <XCircle size={16} color="var(--vermilion)" /> {evaluation.score}% Match — Keep Practicing
                </>
              )}
            </span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => void handleStartTest()}
              title="Retry pronunciation"
            >
              <RotateCcw size={12} /> Retry
            </button>
          </div>

          <div className="row-gap" style={{ marginBottom: 6 }}>
            {evaluation.charResults.map((ch, idx) => (
              <span
                key={idx}
                className={`hanzi char-chip ${ch.matched ? 'matched' : 'missed'}`}
                title={ch.matched ? 'Recognized clearly' : 'Needs clearer tone/articulation'}
              >
                {ch.char}
              </span>
            ))}
          </div>

          <div style={{ fontSize: '0.82rem' }}>
            <div>
              <strong>Recognized:</strong>{' '}
              <span className="hanzi">{evaluation.bestTranscript || '—'}</span>
            </div>
            <div className="muted" style={{ marginTop: 2 }}>
              {evaluation.feedback}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

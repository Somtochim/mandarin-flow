import { useCallback, useEffect, useRef, useState } from 'react';

const CONFETTI_COLORS = [
  '#4285f4', '#ea4335', '#fbbc04', '#34a853',
  '#1a73e8', '#f28b82', '#fdd663', '#81c995',
];

const CELEBRATION_EMOJIS = ['🎉', '🌟', '🏆', '🔥', '✨', '🎊', '🐉', '💪', '🀄', '👏'];

interface ConfettiPiece {
  id: number;
  left: number;
  color: string;
  rotation: number;
  fallDuration: number;
  delay: number;
  size: number;
}

interface EmojiPiece {
  id: number;
  left: number;
  emoji: string;
  fallDuration: number;
  delay: number;
}

interface CelebrationProps {
  trigger: number; // Increment to fire a celebration burst
  intensity?: 'small' | 'medium' | 'big'; // small = quiz correct, medium = lesson pass, big = milestone
}

export function CelebrationOverlay({ trigger, intensity = 'medium' }: CelebrationProps) {
  const [confetti, setConfetti] = useState<ConfettiPiece[]>([]);
  const [emojis, setEmojis] = useState<EmojiPiece[]>([]);
  const idCounter = useRef(0);
  const prevTrigger = useRef(trigger);

  const spawnCelebration = useCallback(() => {
    const confettiCount = intensity === 'big' ? 55 : intensity === 'medium' ? 30 : 14;
    const emojiCount = intensity === 'big' ? 10 : intensity === 'medium' ? 5 : 2;

    const newConfetti: ConfettiPiece[] = Array.from({ length: confettiCount }, () => {
      idCounter.current += 1;
      return {
        id: idCounter.current,
        left: Math.random() * 100,
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        rotation: Math.random() * 360,
        fallDuration: 1.8 + Math.random() * 1.8,
        delay: Math.random() * 0.5,
        size: 6 + Math.random() * 8,
      };
    });

    const newEmojis: EmojiPiece[] = Array.from({ length: emojiCount }, () => {
      idCounter.current += 1;
      return {
        id: idCounter.current,
        left: 10 + Math.random() * 80,
        emoji: CELEBRATION_EMOJIS[Math.floor(Math.random() * CELEBRATION_EMOJIS.length)],
        fallDuration: 2.2 + Math.random() * 1.5,
        delay: Math.random() * 0.4,
      };
    });

    setConfetti((prev) => [...prev, ...newConfetti]);
    setEmojis((prev) => [...prev, ...newEmojis]);

    const maxDuration = 4500;
    setTimeout(() => {
      setConfetti((prev) => prev.filter((p) => !newConfetti.includes(p)));
      setEmojis((prev) => prev.filter((p) => !newEmojis.includes(p)));
    }, maxDuration);
  }, [intensity]);

  useEffect(() => {
    if (trigger > 0 && trigger !== prevTrigger.current) {
      prevTrigger.current = trigger;
      spawnCelebration();
    }
  }, [trigger, spawnCelebration]);

  if (confetti.length === 0 && emojis.length === 0) return null;

  return (
    <div className="celebration-layer" aria-hidden="true">
      {confetti.map((piece) => (
        <div
          key={piece.id}
          className="confetti-piece"
          style={{
            left: `${piece.left}%`,
            backgroundColor: piece.color,
            width: piece.size,
            height: piece.size,
            transform: `rotate(${piece.rotation}deg)`,
            '--fall-duration': `${piece.fallDuration}s`,
            '--delay': `${piece.delay}s`,
          } as React.CSSProperties}
        />
      ))}
      {emojis.map((piece) => (
        <div
          key={piece.id}
          className="emoji-piece"
          style={{
            left: `${piece.left}%`,
            '--fall-duration': `${piece.fallDuration}s`,
            '--delay': `${piece.delay}s`,
          } as React.CSSProperties}
        >
          {piece.emoji}
        </div>
      ))}
    </div>
  );
}

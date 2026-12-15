import { Volume2 } from 'lucide-react';
import { CORE_RADICALS, MANDARIN_TONES } from '../data/tonesAndRadicals';
import { speakMandarin } from '../utils/speech';

export function TonesRadicalsLab() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <section className="card">
        <div style={{ marginBottom: 14 }}>
          <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Mandarin Tone Lab (四声 + 轻声)</h2>
          <p className="muted" style={{ margin: '4px 0 0', fontSize: '0.9rem' }}>
            Click any tone card to hear how pitch contour transforms the exact same syllable <strong>ma</strong>.
          </p>
        </div>

        <div
          className="stagger-children"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
            gap: 12,
          }}
        >
          {MANDARIN_TONES.map((item) => (
            <div
              key={item.tone}
              style={{
                border: '1px solid var(--border)',
                borderTop: `4px solid ${item.hex}`,
                borderRadius: 14,
                padding: 16,
                background: 'var(--surface)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div className="row-between">
                <span className={`tone-pill ${item.colorClass}`}>{item.contour}</span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => speakMandarin(item.exampleHanzi, 0.78)}
                  aria-label={`Listen to ${item.exampleHanzi}`}
                >
                  <Volume2 size={14} /> Hear
                </button>
              </div>
              <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{item.label}</div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                <span className="hanzi" style={{ fontSize: '2rem', fontWeight: 700, color: item.hex }}>
                  {item.exampleHanzi}
                </span>
                <div>
                  <div style={{ fontWeight: 700 }}>{item.exampleSyllable}</div>
                  <div className="muted" style={{ fontSize: '0.82rem' }}>
                    {item.exampleMeaning}
                  </div>
                </div>
              </div>
              <p className="muted" style={{ margin: 0, fontSize: '0.82rem' }}>
                {item.pitchDesc}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <div style={{ marginBottom: 14 }}>
          <h2 style={{ margin: 0, fontSize: '1.25rem' }}>High-Frequency Radicals (部首)</h2>
          <p className="muted" style={{ margin: '4px 0 0', fontSize: '0.9rem' }}>
            Radicals are semantic building blocks inside Hanzi. Recognizing these unlocks unfamiliar characters fast.
          </p>
        </div>

        <div
          className="stagger-children"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
            gap: 12,
          }}
        >
          {CORE_RADICALS.map((rad) => (
            <div
              key={rad.radical}
              style={{
                border: '1px solid var(--border)',
                borderRadius: 14,
                padding: 15,
                background: 'var(--bg)',
              }}
            >
              <div className="row-between" style={{ marginBottom: 6 }}>
                <span className="hanzi" style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--vermilion)' }}>
                  {rad.radical}
                </span>
                <span className="stat-pill" style={{ padding: '3px 9px', fontSize: '0.78rem' }}>
                  {rad.pinyin} · {rad.meaning}
                </span>
              </div>
              <div style={{ fontSize: '0.85rem', fontWeight: 600, marginBottom: 4 }}>
                Examples: <span className="hanzi">{rad.examples.join(' · ')}</span>
              </div>
              <div className="muted" style={{ fontSize: '0.82rem' }}>
                {rad.tip}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

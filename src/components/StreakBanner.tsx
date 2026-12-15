import { Flame, Shield, Snowflake, Sparkles, Trophy } from 'lucide-react';
import { LearnerProgress } from '../types';
import {
  addDaysToDateKey,
  computeStreakSummary,
  getLocalDateKey,
  isGoalMet,
} from '../utils/streak';

interface StreakBannerProps {
  progress: LearnerProgress;
  onChangeDailyGoal: (xp: number) => void;
  onUseFreezeForYesterday: () => void;
}

const DAILY_GOAL_OPTIONS = [
  { xp: 20, label: 'Casual (20 XP)' },
  { xp: 40, label: 'Regular (40 XP)' },
  { xp: 60, label: 'Serious (60 XP)' },
  { xp: 100, label: 'Pro (100 XP)' },
];

export function StreakBanner({
  progress,
  onChangeDailyGoal,
  onUseFreezeForYesterday,
}: StreakBannerProps) {
  const today = new Date();
  const todayKey = getLocalDateKey(today);
  const yesterdayKey = addDaysToDateKey(todayKey, -1);
  const twoDaysAgoKey = addDaysToDateKey(todayKey, -2);

  const summary = computeStreakSummary(progress, today);
  const goalPct = Math.min(100, Math.round((summary.todayXp / progress.dailyGoalXp) * 100));

  const canRescueYesterday =
    progress.streakFreezes > 0 &&
    !isGoalMet(progress.activityByDate[yesterdayKey], progress.dailyGoalXp) &&
    isGoalMet(progress.activityByDate[twoDaysAgoKey], progress.dailyGoalXp);

  // Build last 7 days strip
  const weekDays = Array.from({ length: 7 }, (_, index) => {
    const dateKey = addDaysToDateKey(todayKey, index - 6);
    const [y, m, d] = dateKey.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const label = dt.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2);
    const entry = progress.activityByDate[dateKey];
    const met = isGoalMet(entry, progress.dailyGoalXp);
    const froze = Boolean(entry?.freezeUsed);
    return {
      dateKey,
      label,
      met,
      froze,
      isToday: dateKey === todayKey,
    };
  });

  // Build 12 weeks x 7 days (84 days) heatmap columns
  const totalHeatmapDays = 84;
  const heatmapCells = Array.from({ length: totalHeatmapDays }, (_, idx) => {
    const dateKey = addDaysToDateKey(todayKey, idx - (totalHeatmapDays - 1));
    const entry = progress.activityByDate[dateKey];
    const xp = entry?.xp ?? 0;
    let levelClass = '';
    if (entry?.freezeUsed && xp < progress.dailyGoalXp) {
      levelClass = 'lvl-freeze';
    } else if (xp >= progress.dailyGoalXp * 1.75) {
      levelClass = 'lvl-4';
    } else if (xp >= progress.dailyGoalXp) {
      levelClass = 'lvl-3';
    } else if (xp >= Math.ceil(progress.dailyGoalXp * 0.5)) {
      levelClass = 'lvl-2';
    } else if (xp > 0) {
      levelClass = 'lvl-1';
    }
    return {
      dateKey,
      xp,
      levelClass,
      isToday: dateKey === todayKey,
      freezeUsed: Boolean(entry?.freezeUsed),
    };
  });

  const columns: typeof heatmapCells[] = [];
  for (let col = 0; col < 12; col += 1) {
    columns.push(heatmapCells.slice(col * 7, col * 7 + 7));
  }

  return (
    <section className="streak-grid" aria-label="Daily Streak Tracker">
      <div className="card streak-hero">
        <div className="streak-top">
          <div>
            <div className="row-gap" style={{ marginBottom: 6 }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontWeight: 700,
                  color: 'var(--streak-text)',
                  fontSize: '0.85rem',
                }}
              >
                <Flame size={17} /> DAILY STREAK TRACKER
              </span>
              {summary.atRiskToday && (
                <span className="tone-pill tone-2">Finish today&apos;s goal to keep streak!</span>
              )}
              {summary.todayGoalMet && (
                <span className="tone-pill tone-3">Today&apos;s goal complete</span>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
              <span className="streak-number">{summary.currentStreak}</span>
              <span style={{ fontWeight: 700, fontSize: '1.05rem' }}>
                {summary.currentStreak === 1 ? 'day' : 'days'} in a row
              </span>
            </div>
          </div>

          <div style={{ textAlign: 'right' }}>
            <div className="row-gap" style={{ justifyContent: 'flex-end' }}>
              <span className="stat-pill" title="Longest streak achieved">
                <Trophy size={14} color="var(--gold)" /> Best: {summary.longestStreak}d
              </span>
              <span
                className="stat-pill"
                title="Streak freezes protect your streak for 1 missed day. Earn +1 every 7-day milestone."
              >
                <Snowflake size={14} color="var(--indigo)" /> {progress.streakFreezes} freeze
                {progress.streakFreezes === 1 ? '' : 's'}
              </span>
            </div>
          </div>
        </div>

        <div>
          <div className="row-between" style={{ marginBottom: 6, fontSize: '0.86rem' }}>
            <span>
              <strong>Today&apos;s XP:</strong> {summary.todayXp} / {progress.dailyGoalXp} XP
            </span>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span className="muted">Daily goal:</span>
              <select
                aria-label="Daily XP goal"
                value={progress.dailyGoalXp}
                onChange={(e) => onChangeDailyGoal(Number(e.target.value))}
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  padding: '3px 8px',
                  background: 'var(--surface)',
                  color: 'var(--text)',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                }}
              >
                {DAILY_GOAL_OPTIONS.map((opt) => (
                  <option key={opt.xp} value={opt.xp}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="progress-track" role="progressbar" aria-valuenow={goalPct} aria-valuemin={0} aria-valuemax={100}>
            <div className="progress-fill" style={{ width: `${goalPct}%` }} />
          </div>
        </div>

        {canRescueYesterday && (
          <div className="freeze-banner anim-fade-up">
            <span className="freeze-banner-text">
              <Shield size={16} /> Missed yesterday? Use 1 Streak Freeze to restore your streak.
            </span>
            <button type="button" className="btn btn-sm btn-dark" onClick={onUseFreezeForYesterday}>
              Use Freeze
            </button>
          </div>
        )}

        <div className="week-strip" aria-label="Last 7 days">
          {weekDays.map((day) => (
            <div key={day.dateKey} className={`week-day ${day.isToday ? 'today' : ''}`}>
              <span>{day.label}</span>
              <div
                className={`week-dot ${day.froze ? 'freeze' : day.met ? 'done' : ''}`}
                title={`${day.dateKey}: ${progress.activityByDate[day.dateKey]?.xp ?? 0} XP`}
              >
                {day.froze ? '❄' : day.met ? '✓' : '·'}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="card heatmap-wrap">
        <div className="row-between">
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>12-Week Consistency Heatmap</div>
            <div className="muted" style={{ fontSize: '0.8rem' }}>
              {summary.activeDaysCount} qualifying study {summary.activeDaysCount === 1 ? 'day' : 'days'} logged
            </div>
          </div>
          <span className="tone-pill tone-1">
            <Sparkles size={12} /> +1 Freeze / 7d
          </span>
        </div>

        <div className="heatmap-grid" aria-label="84-day Mandarin practice heatmap">
          {columns.map((col, colIdx) => (
            <div key={colIdx} className="heatmap-col">
              {col.map((cell) => (
                <div
                  key={cell.dateKey}
                  className={`heat-cell ${cell.levelClass} ${cell.isToday ? 'is-today' : ''}`}
                  title={`${cell.dateKey}: ${cell.xp} XP${cell.freezeUsed ? ' (Freeze applied)' : ''}`}
                />
              ))}
            </div>
          ))}
        </div>

        <div className="row-between" style={{ fontSize: '0.76rem' }}>
          <span className="muted">12 weeks ago</span>
          <div className="row-gap" style={{ gap: 5 }}>
            <span className="muted">Less</span>
            <span className="heat-cell" style={{ width: 11, height: 11 }} />
            <span className="heat-cell lvl-1" style={{ width: 11, height: 11 }} />
            <span className="heat-cell lvl-2" style={{ width: 11, height: 11 }} />
            <span className="heat-cell lvl-3" style={{ width: 11, height: 11 }} />
            <span className="heat-cell lvl-4" style={{ width: 11, height: 11 }} />
            <span className="muted">More</span>
          </div>
          <span className="muted">Today</span>
        </div>
      </div>
    </section>
  );
}

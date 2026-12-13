import { BookOpen, CalendarDays, Compass, RotateCw, Sparkles, Star } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { HARDCORE_TRANSFORM_LABELS_ZH, type GameSessionResponse } from '@pokemon/shared';
import { getVisualModeLabel } from '../model/stagePresentation';

type PipState = 'wrong' | 'hint' | 'active' | 'open';

function resolvePipStates(session: GameSessionResponse): readonly PipState[] {
  return Array.from({ length: session.maxSteps }, (_, index) => {
    const stepNumber = index + 1;
    if (stepNumber < session.currentStep) {
      const record = session.guesses[index];
      return record?.action === 'guess' ? 'wrong' : 'hint';
    }
    if (stepNumber === session.currentStep) {
      return 'active';
    }
    return 'open';
  });
}

function formatShortDate(dateKey: string | null): string | null {
  if (!dateKey) return null;
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[1]}/${parts[2]}`;
}

export function StageHud({
  session: s,
  controls,
}: {
  readonly session: GameSessionResponse;
  readonly controls?: ReactNode;
}) {
  const finished = s.status !== 'playing';
  const shortDate = formatShortDate(s.dateKey);

  if (finished) {
    return (
      <div className="hud-band">
        <div className="celebrate-banner" role="status" data-outcome={s.status}>
          <span className="celebrate-tag">
            {s.status === 'won' ? (
              <Sparkles size={17} aria-hidden="true" />
            ) : (
              <BookOpen size={17} aria-hidden="true" />
            )}
            {s.status === 'won' ? '猜对了！' : '答案揭晓'}
          </span>
          <span className="celebrate-points">
            <b>{s.score}</b> 分
          </span>
          <span className="celebrate-note">
            {s.status === 'won' ? `第 ${s.currentStep} 回合命中` : '挑战结束'}
          </span>
        </div>
        {controls && <div className="hud-ribbon">{controls}</div>}
      </div>
    );
  }

  const pips = resolvePipStates(s);

  return (
    <div className="hud-band">
      <div className="hud-ribbon" role="status">
        {controls ? (
          controls
        ) : (
          <span className="hud-mode">
            {s.mode === 'daily' ? (
              <CalendarDays size={15} aria-hidden="true" />
            ) : (
              <Compass size={15} aria-hidden="true" />
            )}
            {s.mode === 'daily' ? '每日挑战' : '自由练习'}
            {shortDate && <small>{shortDate}</small>}
          </span>
        )}

        <span className="hud-divider" aria-hidden="true" />

        <span className="hud-score">
          <Star size={17} aria-hidden="true" />
          <b>{s.currentPotentialScore}</b>
          可得分
        </span>

        <span className="hud-divider" aria-hidden="true" />

        <span className="hud-tries">
          <span className="pip-track" aria-hidden="true">
            {pips.map((state, index) => (
              <i key={index} className="pip-dot" data-state={state} data-testid="step-pip" />
            ))}
          </span>
          <span className="hud-tries-text">剩余 {s.remainingTries} 次机会</span>
        </span>
      </div>

      {s.hardcoreTransform !== 'none' && (
        <div className="transform-badge">
          <RotateCw size={13} aria-hidden="true" />
          {HARDCORE_TRANSFORM_LABELS_ZH[s.hardcoreTransform]}
        </div>
      )}
    </div>
  );
}

export function WildStage({ session: s }: { readonly session: GameSessionResponse }) {
  const [failed, setFailed] = useState('');
  const [retry, setRetry] = useState(0);
  const finished = s.status !== 'playing';
  const url = finished && s.answer ? s.answer.revealImageUrl : s.imageUrl;
  const src = retry ? url + (url.includes('?') ? '&' : '?') + 'retry=' + retry : url;
  const visual = getVisualModeLabel(s.stagePlan[s.currentStep - 1]?.maskMode, finished);

  return (
    <div className="wild-stage" data-finished={finished ? 'true' : 'false'}>
      <div className="wild-halo" aria-hidden="true" />
      {finished && (
        <div className="reveal-sparkles" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </div>
      )}
      <div className="encounter-ring" aria-hidden="true" />
      <div className="wild-shadow" aria-hidden="true" />
      {failed === src ? (
        <button className="btn-soft" onClick={() => setRetry((n) => n + 1)}>
          影像加载失败 · 重试
        </button>
      ) : (
        <img
          className="wild-art"
          key={src}
          src={src}
          alt={finished ? (s.answer?.nameZhHans ?? visual) : visual}
          onError={() => setFailed(src)}
        />
      )}
    </div>
  );
}

export function SpecimenCanvas({
  session,
  controls,
}: {
  readonly session: GameSessionResponse;
  readonly controls?: ReactNode;
}) {
  return (
    <>
      <StageHud session={session} controls={controls} />
      <WildStage session={session} />
    </>
  );
}

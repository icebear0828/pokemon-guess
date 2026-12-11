import { useState } from 'react';
import {
  DIFFICULTY_META,
  HARDCORE_TRANSFORM_LABELS_ZH,
  type GameSessionResponse,
} from '@pokemon/shared';
import { Flame, RefreshCw, ShieldAlert, Sparkles } from 'lucide-react';
import { formatDexNumber } from '../../../shared/lib/format';
import { getVisualModeLabel } from '../model/stagePresentation';

interface SpecimenCanvasProps {
  readonly session: GameSessionResponse;
}

export function SpecimenCanvas({ session }: SpecimenCanvasProps) {
  const isFinished = session.status !== 'playing';
  const activeImageUrl =
    isFinished && session.answer ? session.answer.revealImageUrl : session.imageUrl;

  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [retryCounter, setRetryCounter] = useState(0);

  const imageSrc =
    retryCounter > 0
      ? `${activeImageUrl}${activeImageUrl.includes('?') ? '&' : '?'}retry=${retryCounter}`
      : activeImageUrl;

  const isLoaded = loadedUrl === imageSrc;
  const hasError = failedUrl === imageSrc;

  const currentPlanStep =
    session.stagePlan[Math.min(session.currentStep, session.stagePlan.length) - 1];
  const difficultyMeta = DIFFICULTY_META[session.difficulty];
  const visualModeLabel = getVisualModeLabel(currentPlanStep?.maskMode, isFinished);

  const plateClass = isFinished
    ? session.status === 'won'
      ? 'specimen-plate-won'
      : 'specimen-plate-lost'
    : 'specimen-plate';

  return (
    <section
      aria-label="图鉴标本展示台"
      className="editorial-card overflow-hidden rounded-2xl"
    >
      {/* Top Specimen Header Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2"
        style={{
          backgroundColor: 'var(--bg-card-subtle)',
          borderColor: 'var(--border-soft)',
        }}
      >
        <div className="flex items-center gap-2">
          <span
            className="font-mono text-xs font-black tracking-wider uppercase"
            style={{ color: 'var(--ink-primary)' }}
          >
            {isFinished && session.answer
              ? `NO. ${formatDexNumber(session.answer.dexNumber).slice(1)}`
              : 'SPECIMEN // ???'}
          </span>
          <span
            className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold"
            style={{
              backgroundColor: 'var(--bg-card)',
              color: 'var(--ink-secondary)',
              border: '1px solid var(--border-soft)',
            }}
          >
            {difficultyMeta.shortLabelZh}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <span
            className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
            style={
              isFinished
                ? {
                    backgroundColor: 'var(--accent-emerald-soft)',
                    color: 'var(--accent-emerald)',
                    border: '1px solid var(--accent-emerald-border)',
                  }
                : {
                    backgroundColor: 'var(--bg-card)',
                    color: 'var(--ink-primary)',
                    border: '1px solid var(--border-strong)',
                  }
            }
          >
            {visualModeLabel}
          </span>
        </div>
      </div>

      {/* Illuminated Archival Specimen Mounting Plate */}
      <div className="p-3">
        <div
          className={`relative flex h-[236px] w-full items-center justify-center overflow-hidden rounded-xl sm:h-[252px] ${plateClass}`}
          style={{ border: '1.5px solid var(--border-strong)' }}
        >
          {/* Archival Corner Crop Marks */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 border-t-2 border-l-2 border-[#1C1917]/45"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-2.5 right-2.5 h-3.5 w-3.5 border-t-2 border-r-2 border-[#1C1917]/45"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-2.5 left-2.5 h-3.5 w-3.5 border-b-2 border-l-2 border-[#1C1917]/45"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-2.5 bottom-2.5 h-3.5 w-3.5 border-r-2 border-b-2 border-[#1C1917]/45"
          />

          {/* Hardcore Transform Warning Stamp */}
          {!isFinished && session.hardcoreTransform !== 'none' && (
            <div
              className="absolute top-2.5 left-3 z-20 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-black shadow-sm"
              style={{
                backgroundColor: '#E3350D',
                color: '#FFFFFF',
                border: '1px solid #1C1917',
              }}
            >
              <ShieldAlert className="h-3 w-3" />
              <span>剪影变换：{HARDCORE_TRANSFORM_LABELS_ZH[session.hardcoreTransform]}</span>
            </div>
          )}

          {/* Mode Stamp Top Right */}
          {session.mode === 'daily' && session.dateKey && (
            <div className="absolute top-2.5 right-3 z-20 rounded border border-[#1C1917]/25 bg-[#FAF7F0]/90 px-2 py-0.5 font-mono text-[10px] font-bold text-[#1C1917]">
              {session.dateKey}
            </div>
          )}

          {/* Collector Verification Stamp on Finish */}
          {isFinished && (
            <div
              className="animate-stamp-press pointer-events-none absolute right-3 bottom-2.5 z-20 rounded-md px-2 py-0.5 font-mono text-[11px] font-black tracking-wider uppercase"
              style={
                session.status === 'won'
                  ? {
                      border: '2px solid #047857',
                      color: '#047857',
                      backgroundColor: 'rgba(209, 250, 229, 0.88)',
                    }
                  : {
                      border: '2px solid #E3350D',
                      color: '#E3350D',
                      backgroundColor: 'rgba(253, 236, 232, 0.88)',
                    }
              }
            >
              {session.status === 'won' ? '✓ VERIFIED' : '✕ ARCHIVED'}
            </div>
          )}

          {/* Loading Indicator */}
          {!isLoaded && !hasError && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-1.5 bg-[#FAF7F0]/45">
              <Sparkles className="h-6 w-6 animate-pulse text-[#57534E]" />
              <span className="font-mono text-[11px] font-bold text-[#57534E]">
                图鉴标本显影中...
              </span>
            </div>
          )}

          {hasError ? (
            <div className="relative z-10 flex flex-col items-center gap-2 p-4 text-center">
              <p className="text-xs font-bold text-[#991B1B]">标本影像加载失败</p>
              <button
                type="button"
                onClick={() => setRetryCounter((n) => n + 1)}
                className="editorial-button-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-bold"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                重新拉取
              </button>
            </div>
          ) : (
            <img
              key={imageSrc}
              src={imageSrc}
              alt={
                isFinished && session.answer
                  ? `${session.answer.nameZhHans} (${session.answer.nameEn}) 官方立绘`
                  : `猜图阶段 ${currentPlanStep?.label ?? `Lv${session.currentStep}`} 标本轮廓`
              }
              onLoad={() => setLoadedUrl(imageSrc)}
              onError={() => setFailedUrl(imageSrc)}
              className={`relative z-10 h-[86%] w-[86%] object-contain drop-shadow-[0_10px_14px_rgba(28,25,23,0.18)] transition-all duration-300 ${
                isLoaded ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
              } ${isFinished ? 'animate-specimen-reveal' : ''}`}
            />
          )}
        </div>
      </div>

      {/* Compact 6-Stage Stamp Rail + Telemetry Strip */}
      <div
        className="space-y-2 border-t px-3.5 py-2.5"
        style={{
          backgroundColor: 'var(--bg-card-subtle)',
          borderColor: 'var(--border-soft)',
        }}
      >
        <div
          className="grid gap-1.5"
          style={{ gridTemplateColumns: `repeat(${session.stagePlan.length}, minmax(0, 1fr))` }}
        >
          {session.stagePlan.map((stepObj, index) => {
            const guessAtStep = session.guesses[index];
            const isCurrent = !isFinished && stepObj.step === session.currentStep;

            let bg = 'var(--bg-card)';
            let fg = 'var(--ink-muted)';
            let border = 'var(--border-soft)';

            if (guessAtStep?.isCorrect) {
              bg = 'var(--accent-emerald-soft)';
              fg = 'var(--accent-emerald)';
              border = 'var(--accent-emerald-border)';
            } else if (guessAtStep?.action === 'hint') {
              bg = 'var(--accent-brass-soft)';
              fg = 'var(--accent-brass)';
              border = 'var(--accent-brass-border)';
            } else if (guessAtStep) {
              bg = 'var(--accent-vermilion-soft)';
              fg = 'var(--accent-vermilion)';
              border = 'var(--accent-vermilion-border)';
            } else if (isCurrent) {
              bg = 'var(--accent-vermilion)';
              fg = '#FFFFFF';
              border = '#1C1917';
            }

            return (
              <div
                key={stepObj.step}
                className="flex items-center justify-center rounded-md py-1 font-mono text-[11px] font-black transition-all"
                style={{
                  backgroundColor: bg,
                  color: fg,
                  border: `1.5px solid ${border}`,
                }}
              >
                {stepObj.label}
              </div>
            );
          })}
        </div>

        {/* Single-line crisp editorial telemetry */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-bold" style={{ color: 'var(--ink-primary)' }}>
              {currentPlanStep ? `${currentPlanStep.label} · ${currentPlanStep.titleZh}` : ''}
            </span>
          </div>

          <div className="flex items-center gap-3 font-mono text-xs font-bold tabular-nums">
            <span style={{ color: 'var(--ink-secondary)' }}>
              剩余 <strong style={{ color: 'var(--ink-primary)' }}>{session.remainingTries}</strong>/
              {session.maxSteps}
            </span>
            <span style={{ color: 'var(--accent-brass)' }}>
              {isFinished ? '得分' : '可得'}{' '}
              <strong className="text-sm">
                {isFinished ? session.score : session.currentPotentialScore}
              </strong>{' '}
              分
            </span>
            {session.streak !== undefined && session.streak > 0 && (
              <span
                className="inline-flex items-center gap-0.5"
                style={{ color: 'var(--accent-vermilion)' }}
              >
                <Flame className="h-3.5 w-3.5" />
                {session.streak}
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

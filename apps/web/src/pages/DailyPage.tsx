import type { PokemonSearchItem } from '@pokemon/shared';
import { AlertTriangle, CalendarDays, CheckCircle2, Clock, RefreshCw } from 'lucide-react';
import { GameSpread } from '../domains/game/components/GameSpread';
import { useDailySession } from '../domains/game/hooks/useGameSession';
import { getTodayShanghaiDateKey } from '../shared/lib/format';

interface DailyPageProps {
  readonly catalog: readonly PokemonSearchItem[];
  readonly isLoadingCatalog: boolean;
  readonly isGuest: boolean;
  readonly onGoEndless: () => void;
  readonly onPromptLogin: () => void;
  readonly onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void;
}

export function DailyPage({
  catalog,
  isLoadingCatalog,
  isGuest,
  onGoEndless,
  onPromptLogin,
  onNotify,
}: DailyPageProps) {
  const daily = useDailySession({
    onFinished: (updated) => {
      if (updated.status === 'won') {
        onNotify(`每日挑战鉴定成功！获得 ${updated.score} 分！`, 'success');
      }
    },
  });

  const session = daily.session;
  const displayDate = session?.dateKey ?? getTodayShanghaiDateKey();

  return (
    <div className="space-y-3.5">
      {/* Compact Single-Row Editorial Daily Masthead (keeps stage + composer above the fold on 1280x800) */}
      <section className="editorial-card-soft flex flex-wrap items-center justify-between gap-2.5 rounded-xl px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <CalendarDays className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-vermilion)' }} />
          <h2 className="text-sm font-black" style={{ color: 'var(--ink-primary)' }}>
            每日挑战
          </h2>
          <span
            className="rounded px-2 py-0.5 font-mono text-xs font-black"
            style={{
              backgroundColor: 'var(--bg-card-subtle)',
              color: 'var(--ink-primary)',
              border: '1px solid var(--border-soft)',
            }}
          >
            {displayDate}
          </span>
          <span className="hidden text-xs sm:inline" style={{ color: 'var(--ink-muted)' }}>
            锁定普通 1.0x · 全服同题 · 每日 00:00 (UTC+8) 刷新
          </span>
        </div>

        {session ? (
          session.status === 'playing' ? (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold"
              style={{
                backgroundColor: 'var(--accent-brass-soft)',
                color: 'var(--accent-brass)',
                border: '1px solid var(--accent-brass-border)',
              }}
            >
              <Clock className="h-3.5 w-3.5" />
              进行中 · 第 {session.currentStep}/{session.maxSteps} 步
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-black"
              style={
                session.status === 'won'
                  ? {
                      backgroundColor: 'var(--accent-emerald-soft)',
                      color: 'var(--accent-emerald)',
                      border: '1px solid var(--accent-emerald-border)',
                    }
                  : {
                      backgroundColor: 'var(--accent-vermilion-soft)',
                      color: 'var(--accent-vermilion)',
                      border: '1px solid var(--accent-vermilion-border)',
                    }
              }
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {session.status === 'won' ? `今日已猜中 · ${session.score} 分` : '今日已完成'}
            </span>
          )
        ) : null}
      </section>

      {daily.isLoading ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div
            className="h-[480px] animate-pulse rounded-2xl lg:col-span-5"
            style={{ backgroundColor: 'var(--bg-card-subtle)' }}
          />
          <div
            className="h-[360px] animate-pulse rounded-2xl lg:col-span-7"
            style={{ backgroundColor: 'var(--bg-card-subtle)' }}
          />
        </div>
      ) : daily.isError || !session ? (
        <div className="editorial-card flex flex-col items-center justify-center gap-3 rounded-2xl p-8 text-center">
          <AlertTriangle className="h-8 w-8" style={{ color: 'var(--accent-vermilion)' }} />
          <h3 className="text-base font-black" style={{ color: 'var(--ink-primary)' }}>
            无法加载今日每日挑战
          </h3>
          <p className="max-w-md text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
            {daily.error instanceof Error
              ? daily.error.message
              : '后端服务暂未响应或尚未同步图鉴数据，请确认服务已启动后重试。'}
          </p>
          <button
            type="button"
            onClick={() => void daily.refetch()}
            className="editorial-button-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            重新加载
          </button>
        </div>
      ) : (
        <GameSpread
          session={session}
          catalog={catalog}
          isLoadingCatalog={isLoadingCatalog}
          isSubmitting={daily.isSubmitting}
          actionError={daily.actionError}
          onSubmitGuess={(slug) => daily.submitGuess(session.id, slug)}
          onRequestHint={() => daily.requestHint(session.id)}
          onPlayAgain={onGoEndless}
          playAgainLabel="去自由练习继续刷题"
          onCopied={() => onNotify('Discord 战绩卡已复制到剪贴板！', 'success')}
          isGuest={isGuest}
          onPromptLogin={onPromptLogin}
        />
      )}
    </div>
  );
}

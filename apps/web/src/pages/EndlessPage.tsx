import type {
  Difficulty,
  GameSessionResponse,
  Generation,
  PokemonSearchItem,
} from '@pokemon/shared';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { EndlessControlStrip } from '../domains/game/components/EndlessControlStrip';
import { GameSpread } from '../domains/game/components/GameSpread';
import { useEndlessSession } from '../domains/game/hooks/useGameSession';

interface EndlessPageProps {
  readonly catalog: readonly PokemonSearchItem[];
  readonly isLoadingCatalog: boolean;
  readonly isGuest: boolean;
  readonly difficulty: Difficulty;
  readonly generations: readonly Generation[];
  readonly roundNonce: number;
  readonly localStreak: number;
  readonly onChangeDifficulty: (difficulty: Difficulty) => void;
  readonly onChangeGenerations: (generations: Generation[]) => void;
  readonly onStartNewRound: () => void;
  readonly onStreakChange: (nextStreak: number) => void;
  readonly onPromptLogin: () => void;
  readonly onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void;
}

export function EndlessPage({
  catalog,
  isLoadingCatalog,
  isGuest,
  difficulty,
  generations,
  roundNonce,
  localStreak,
  onChangeDifficulty,
  onChangeGenerations,
  onStartNewRound,
  onStreakChange,
  onPromptLogin,
  onNotify,
}: EndlessPageProps) {
  const endless = useEndlessSession(
    { roundNonce, difficulty, generations },
    {
      onFinished: (updated) => {
        if (updated.streak !== undefined) {
          onStreakChange(updated.streak);
        } else if (updated.status === 'won') {
          onStreakChange(localStreak + 1);
        } else {
          onStreakChange(0);
        }

        if (updated.status === 'won') {
          onNotify(`鉴定成功！获得 ${updated.score} 分！`, 'success');
        }
      },
    },
  );

  const session = endless.session;
  const effectiveStreak = session?.streak ?? localStreak;
  const displaySession: GameSessionResponse | undefined = session
    ? { ...session, streak: effectiveStreak }
    : undefined;

  return (
    <div className="space-y-3.5">
      <EndlessControlStrip
        difficulty={difficulty}
        generations={generations}
        streak={effectiveStreak}
        isStarting={endless.isFetching}
        onChangeDifficulty={(nextDifficulty) => {
          endless.clearError();
          onChangeDifficulty(nextDifficulty);
        }}
        onChangeGenerations={(nextGenerations) => {
          endless.clearError();
          onChangeGenerations(nextGenerations);
        }}
        onStartNewRound={() => {
          endless.clearError();
          onStartNewRound();
        }}
      />

      {endless.isLoading ? (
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
      ) : endless.isError || !displaySession ? (
        <div className="editorial-card flex flex-col items-center justify-center gap-3 rounded-2xl p-8 text-center">
          <AlertTriangle className="h-8 w-8" style={{ color: 'var(--accent-vermilion)' }} />
          <h3 className="text-base font-black" style={{ color: 'var(--ink-primary)' }}>
            无法开启自由练习对局
          </h3>
          <p className="max-w-md text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
            {endless.error instanceof Error
              ? endless.error.message
              : '当前所选世代可能尚未同步图鉴数据，尝试点击「全选」或重新抽题。'}
          </p>
          <button
            type="button"
            onClick={() => void endless.refetch()}
            className="editorial-button-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            重新抽题
          </button>
        </div>
      ) : (
        <GameSpread
          session={displaySession}
          catalog={catalog}
          isLoadingCatalog={isLoadingCatalog}
          isSubmitting={endless.isSubmitting}
          actionError={endless.actionError}
          onSubmitGuess={(slug) => endless.submitGuess(displaySession.id, slug)}
          onRequestHint={() => endless.requestHint(displaySession.id)}
          onPlayAgain={() => {
            endless.clearError();
            onStartNewRound();
          }}
          playAgainLabel="再来一局"
          onCopied={() => onNotify('Discord 战绩卡已复制到剪贴板！', 'success')}
          isGuest={isGuest}
          onPromptLogin={onPromptLogin}
        />
      )}
    </div>
  );
}

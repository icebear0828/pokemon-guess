import type { PokemonSearchItem } from '@pokemon/shared';
import { GameSpread } from '../domains/game/components/GameSpread';
import { useDailySession } from '../domains/game/hooks/useGameSession';

interface DailyPageProps {
  readonly catalog: readonly PokemonSearchItem[];
  readonly isLoadingCatalog: boolean;
  readonly isGuest: boolean;
  readonly onGoEndless: () => void;
  readonly onPromptLogin: () => void;
}

export function DailyPage({
  catalog,
  isLoadingCatalog,
  isGuest,
  onGoEndless,
  onPromptLogin,
}: DailyPageProps) {
  const daily = useDailySession();
  const active = daily.session;
  if (daily.isLoading) {
    return (
      <div role="status" className="loading-stage">
        正在进入原野…
      </div>
    );
  }
  if (daily.isError || !active) {
    return (
      <section className="game-card error-card">
        <h2 role="alert">无法载入每日挑战</h2>
        <button className="btn-soft" onClick={() => void daily.refetch()}>
          重新加载
        </button>
      </section>
    );
  }
  return (
    <GameSpread
      session={active}
      catalog={catalog}
      isLoadingCatalog={isLoadingCatalog}
      isSubmitting={daily.isSubmitting}
      actionError={daily.actionError}
      onSubmitGuess={(slug) => daily.submitGuess(active.id, slug)}
      onRequestHint={() => daily.requestHint(active.id)}
      onPlayAgain={onGoEndless}
      playAgainLabel="自由练习"
      isGuest={isGuest}
      onPromptLogin={onPromptLogin}
    />
  );
}

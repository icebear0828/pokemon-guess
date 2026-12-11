import { useMemo } from 'react';
import type { GameSessionResponse, PokemonSearchItem } from '@pokemon/shared';
import { AlertCircle } from 'lucide-react';
import { getHintActionMeta } from '../model/stagePresentation';
import { ClueDossier } from './ClueDossier';
import { GuessComposer } from './GuessComposer';
import { GuessStampStrip } from './GuessStampStrip';
import { SpecimenCanvas } from './SpecimenCanvas';
import { SpecimenUnveilCard } from './SpecimenUnveilCard';

interface GameSpreadProps {
  readonly session: GameSessionResponse;
  readonly catalog: readonly PokemonSearchItem[];
  readonly isLoadingCatalog: boolean;
  readonly isSubmitting: boolean;
  readonly actionError: string | null;
  readonly onSubmitGuess: (slug: string) => void;
  readonly onRequestHint: () => void;
  readonly onPlayAgain: () => void;
  readonly playAgainLabel?: string;
  readonly onCopied?: () => void;
  readonly isGuest: boolean;
  readonly onPromptLogin: () => void;
}

export function GameSpread({
  session,
  catalog,
  isLoadingCatalog,
  isSubmitting,
  actionError,
  onSubmitGuess,
  onRequestHint,
  onPlayAgain,
  playAgainLabel,
  onCopied,
  isGuest,
  onPromptLogin,
}: GameSpreadProps) {
  const excludedSlugs = useMemo(() => {
    const set = new Set<string>();
    for (const guess of session.guesses) {
      if (guess.guessedSlug) {
        set.add(guess.guessedSlug);
      }
    }
    return set;
  }, [session.guesses]);

  const isPlaying = session.status === 'playing';
  const hintMeta = getHintActionMeta(session.difficulty, session.stagePlan, session.currentStep);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
      {/* Left Spread: Specimen Plate + Inline Guess Composer + Stamp History */}
      <div className="space-y-3 lg:sticky lg:top-20 lg:col-span-5">
        <SpecimenCanvas session={session} />

        {isPlaying && (
          <GuessComposer
            catalog={catalog}
            excludedSlugs={excludedSlugs}
            allowedGenerations={session.mode === 'endless' ? session.generations : undefined}
            isLoadingCatalog={isLoadingCatalog}
            isSubmitting={isSubmitting}
            hintLabel={hintMeta.label}
            hintSubtext={hintMeta.subtext}
            onSubmitGuess={onSubmitGuess}
            onRequestHint={onRequestHint}
          />
        )}

        {actionError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold"
            style={{
              backgroundColor: 'var(--accent-vermilion-soft)',
              color: 'var(--accent-vermilion)',
              border: '1px solid var(--accent-vermilion-border)',
            }}
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        <GuessStampStrip guesses={session.guesses} stagePlan={session.stagePlan} />
      </div>

      {/* Right Spread: Specimen Unveil Card (when finished) + Field Dossier Clues */}
      <div className="space-y-4 lg:col-span-7">
        {!isPlaying && session.answer && (
          <SpecimenUnveilCard
            session={session}
            onPlayAgain={onPlayAgain}
            playAgainLabel={playAgainLabel}
            onCopied={onCopied}
            isGuest={isGuest}
            onPromptLogin={onPromptLogin}
          />
        )}

        <ClueDossier
          clues={session.clues}
          difficulty={session.difficulty}
          currentStep={session.currentStep}
          stagePlan={session.stagePlan}
          status={session.status}
        />
      </div>
    </div>
  );
}

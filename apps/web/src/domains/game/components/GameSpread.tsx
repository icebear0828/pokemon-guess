import { getPotentialScore } from '@pokemon/shared';
import type { ReactNode } from 'react';
import { useMemo } from 'react';
import type { GameSessionResponse, PokemonSearchItem } from '@pokemon/shared';
import { getHintActionMeta } from '../model/stagePresentation';
import { ClueDossier, hasAnyClue } from './ClueDossier';
import { GuessComposer } from './GuessComposer';
import { StageHud, WildStage } from './SpecimenCanvas';
import {
  SpecimenUnveilDock,
  SpecimenUnveilDossier,
  useRevealShare,
} from './SpecimenUnveilCard';

interface GameSpreadProps {
  readonly controls?: ReactNode;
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
  controls,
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

  const { shareCardText, copied, copyFailed, copy } = useRevealShare(session, onCopied);

  const isPlaying = session.status === 'playing';
  const hintMeta = getHintActionMeta(session.difficulty, session.stagePlan, session.currentStep);
  const hasWrongGuesses = session.guesses.some(
    (g) => g.action === 'guess' && !g.isCorrect && Boolean(g.guessedNameZh),
  );
  const hasObservation = !isPlaying || hasAnyClue(session.clues) || hasWrongGuesses;

  return (
    <div className="encounter" data-focus={hasObservation ? 'split' : 'center'}>
      <StageHud session={session} controls={controls} />

      <div className="stage-arena">
        <WildStage session={session} />
        {isPlaying ? (
          <ClueDossier
            clues={session.clues}
            guesses={session.guesses}
            currentStep={session.currentStep}
            status={session.status}
            difficulty={session.difficulty}
            stagePlan={session.stagePlan}
          />
        ) : (
          <SpecimenUnveilDossier
            session={session}
            shareCardText={shareCardText}
            copyFailed={copyFailed}
          />
        )}
      </div>

      <div className="dock-band">
        {actionError && (
          <p className="warning-pill" role="alert">
            {actionError}
          </p>
        )}
        {isPlaying ? (
          <GuessComposer
            catalog={catalog}
            excludedSlugs={excludedSlugs}
            allowedGenerations={session.mode === 'endless' ? session.generations : undefined}
            isLoadingCatalog={isLoadingCatalog}
            isSubmitting={isSubmitting}
            isFinalGiveUp={hintMeta.isFinalGiveUp}
            hintLabel={hintMeta.isFinalGiveUp ? hintMeta.label : '提示'}
            hintSubtext={
              hintMeta.isFinalGiveUp
                ? '0 分'
                : `−${session.currentPotentialScore - getPotentialScore(session.difficulty, session.currentStep + 1)} 分`
            }
            onSubmitGuess={onSubmitGuess}
            onRequestHint={onRequestHint}
          />
        ) : (
          <SpecimenUnveilDock
            session={session}
            copied={copied}
            onCopy={() => void copy()}
            onPlayAgain={onPlayAgain}
            playAgainLabel={playAgainLabel}
            isGuest={isGuest}
            onPromptLogin={onPromptLogin}
          />
        )}
      </div>
    </div>
  );
}

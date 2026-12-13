import { ArrowRight, Check, Copy } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  STAT_KEYS,
  STAT_LABELS_ZH,
  formatDiscordShareCard,
  type GameSessionResponse,
  type RevealedStat,
} from '@pokemon/shared';
import {
  copyTextToClipboard,
  formatDexNumber,
  formatGenerationRoman,
} from '../../../shared/lib/format';
import {
  MEDIA_TYPE_COLORS,
  MEDIA_TYPE_LABELS_ZH,
  POKEMON_TYPE_PALETTES,
} from '../../../shared/lib/pokemonStyles';
import { Row, Stats, Types } from './ClueDossier';

export interface SpecimenUnveilCardProps {
  readonly session: GameSessionResponse;
  readonly onPlayAgain: () => void;
  readonly playAgainLabel?: string;
  readonly onCopied?: () => void;
  readonly isGuest?: boolean;
  readonly onPromptLogin?: () => void;
}

export function useRevealShare(session: GameSessionResponse, onCopied?: () => void) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  const shareCardText = useMemo(() => {
    if (session.status === 'playing') {
      return '';
    }
    return formatDiscordShareCard({
      mode: session.mode,
      dateKey: session.dateKey,
      difficulty: session.difficulty,
      status: session.status,
      score: session.score,
      maxSteps: session.maxSteps,
      guesses: session.guesses,
      streak: session.streak,
    });
  }, [session]);

  async function copy() {
    const ok = await copyTextToClipboard(shareCardText);
    setCopyFailed(!ok);
    if (ok) {
      setCopied(true);
      onCopied?.();
      window.setTimeout(() => setCopied(false), 2400);
    }
  }

  return { shareCardText, copied, copyFailed, copy };
}

export function SpecimenUnveilDossier({
  session,
  shareCardText,
  copyFailed,
}: {
  readonly session: GameSessionResponse;
  readonly shareCardText: string;
  readonly copyFailed: boolean;
}) {
  const answer = session.answer;
  if (!answer || session.status === 'playing') {
    return null;
  }

  const primaryType = answer.types[0];
  const accentColor = primaryType ? POKEMON_TYPE_PALETTES[primaryType].bg : 'var(--color-forest)';
  const fullStats: RevealedStat[] = STAT_KEYS.map((key) => ({
    key,
    labelZh: STAT_LABELS_ZH[key],
    value: answer.stats[key],
  }));
  const wrongGuesses = session.guesses.filter(
    (g) => g.action === 'guess' && !g.isCorrect && Boolean(g.guessedNameZh),
  );

  return (
    <section className="field-card game-card dex-reveal" aria-label="完整图鉴档案">
      <div className="dex-accent-bar" style={{ backgroundColor: accentColor }} aria-hidden="true" />
      <div className="dex-header">
        <div className="dex-title-group">
          <div className="dex-number-row">
            <span className="dex-number">{formatDexNumber(answer.dexNumber)}</span>
            <span className="dex-region">
              GEN {formatGenerationRoman(answer.generation)} · {answer.regionZh}
            </span>
          </div>
          <h2 className="dex-name-zh">{answer.nameZhHans}</h2>
          <p className="dex-name-en">{answer.nameEn}</p>
        </div>
        <span className="field-badge">图鉴已收录</span>
      </div>

      <div className="field-body">
        {wrongGuesses.length > 0 && (
          <div className="excluded-strip">
            <div className="excluded-row">
              <span className="excluded-label">本局排除</span>
              {wrongGuesses.map((item) => (
                <span className="excluded-chip" key={`${item.step}-${item.guessedSlug ?? item.at}`}>
                  × {item.guessedNameZh}
                </span>
              ))}
            </div>
          </div>
        )}

        <Row name="属性" en="TYPE">
          <Types types={answer.types} names={answer.typesZh} genus={answer.genusZh} />
        </Row>

        <Row name="种族值" en="STATS">
          <Stats stats={fullStats} total={answer.stats.bst} />
        </Row>

        {(answer.flavorTextZh || answer.flavorTextEn) && (
          <Row name="描述" en="ENTRY">
            <div className="lore-quote">
              {answer.flavorTextZh && <p>{answer.flavorTextZh}</p>}
              {answer.flavorTextEn && <p className="english">{answer.flavorTextEn}</p>}
            </div>
          </Row>
        )}

        <Row name="特性" en="ABILITY">
          {answer.abilities.length > 0 && (
            <div className="ability-list">
              {answer.abilities.map((ab) => (
                <span className="ability-pill" key={ab}>
                  {ab}
                </span>
              ))}
            </div>
          )}
          <p>{answer.evolutionHintZh}</p>
        </Row>

        <Row name="出场" en="DEBUT">
          {answer.debutGames.length > 0 && <p>初登场 · {answer.debutGames.join(' / ')}</p>}
          {answer.mediaAppearances.map((m, i) => {
            const mediaPalette = MEDIA_TYPE_COLORS[m.type];
            return (
              <div className="media-item" key={i}>
                <span
                  className="media-tag"
                  style={{
                    backgroundColor: mediaPalette.bg,
                    color: mediaPalette.text,
                    borderColor: mediaPalette.border,
                  }}
                >
                  {MEDIA_TYPE_LABELS_ZH[m.type]}
                </span>
                <span>
                  <b>{m.title}</b> ({m.year}) {m.roleNote}
                </span>
              </div>
            );
          })}
        </Row>

        {copyFailed && (
          <div className="share-fallback" role="alert">
            复制失败，请手动复制战绩：
            {'\n'}
            {shareCardText}
          </div>
        )}
      </div>
    </section>
  );
}

export function SpecimenUnveilDock({
  session,
  copied,
  onCopy,
  onPlayAgain,
  playAgainLabel,
  isGuest = false,
  onPromptLogin,
}: {
  readonly session: GameSessionResponse;
  readonly copied: boolean;
  readonly onCopy: () => void;
  readonly onPlayAgain: () => void;
  readonly playAgainLabel?: string;
  readonly isGuest?: boolean;
  readonly onPromptLogin?: () => void;
}) {
  const answer = session.answer;
  if (!answer || session.status === 'playing') {
    return null;
  }

  return (
    <div className="dock outcome">
      <div className="outcome-summary">
        <h3>{answer.nameZhHans}</h3>
        <span>
          {formatDexNumber(answer.dexNumber)} · {answer.typesZh.join(' / ')}
        </span>
        {isGuest && onPromptLogin && (
          <button className="outcome-login-link" onClick={onPromptLogin}>
            登录保存战绩
          </button>
        )}
      </div>
      <div className="outcome-actions">
        <button
          className="btn-honey"
          aria-live="polite"
          aria-label={copied ? '已复制' : '复制 Discord 战绩卡'}
          onClick={onCopy}
        >
          {copied ? <Check size={17} /> : <Copy size={17} />}
          {copied ? '已复制' : '复制战绩'}
        </button>
        <button className="btn-primary" onClick={onPlayAgain}>
          {playAgainLabel ?? '再来一局'}
          <ArrowRight size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function SpecimenUnveilCard({
  session,
  onPlayAgain,
  playAgainLabel,
  onCopied,
  isGuest = false,
  onPromptLogin,
}: SpecimenUnveilCardProps) {
  const { shareCardText, copied, copyFailed, copy } = useRevealShare(session, onCopied);

  if (!session.answer || session.status === 'playing') {
    return null;
  }

  return (
    <>
      <SpecimenUnveilDossier
        session={session}
        shareCardText={shareCardText}
        copyFailed={copyFailed}
      />
      <SpecimenUnveilDock
        session={session}
        copied={copied}
        onCopy={() => void copy()}
        onPlayAgain={onPlayAgain}
        playAgainLabel={playAgainLabel}
        isGuest={isGuest}
        onPromptLogin={onPromptLogin}
      />
    </>
  );
}

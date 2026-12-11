import { useMemo, useState } from 'react';
import {
  DIFFICULTY_META,
  STAT_KEYS,
  STAT_LABELS_ZH,
  formatDiscordShareCard,
  type GameSessionResponse,
  type RevealedStat,
} from '@pokemon/shared';
import {
  ArrowRight,
  Award,
  Check,
  Copy,
  Film,
  Flame,
  RotateCcw,
  Share2,
  Ticket,
  Trophy,
} from 'lucide-react';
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
import { StatBarList } from './StatBarList';

interface SpecimenUnveilCardProps {
  readonly session: GameSessionResponse;
  readonly onPlayAgain: () => void;
  readonly playAgainLabel?: string;
  readonly onCopied?: () => void;
  readonly isGuest?: boolean;
  readonly onPromptLogin?: () => void;
}

export function SpecimenUnveilCard({
  session,
  onPlayAgain,
  playAgainLabel,
  onCopied,
  isGuest = false,
  onPromptLogin,
}: SpecimenUnveilCardProps) {
  const [copied, setCopied] = useState(false);

  const answer = session.answer;
  const isWon = session.status === 'won';
  const difficultyMeta = DIFFICULTY_META[session.difficulty];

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

  if (!answer || session.status === 'playing') {
    return null;
  }

  const winningGuess = session.guesses.find((g) => g.isCorrect);
  const winningStepObj = winningGuess ? session.stagePlan[winningGuess.step - 1] : undefined;

  const fullStats: RevealedStat[] = STAT_KEYS.map((key) => ({
    key,
    labelZh: STAT_LABELS_ZH[key],
    value: answer.stats[key],
  }));

  async function handleCopyShareCard() {
    const ok = await copyTextToClipboard(shareCardText);
    if (ok) {
      setCopied(true);
      onCopied?.();
      window.setTimeout(() => setCopied(false), 2400);
    }
  }

  return (
    <section
      aria-label="标本鉴定结果与图鉴揭晓"
      className="editorial-card animate-card-unfold overflow-hidden rounded-2xl"
    >
      {/* Top Stamp Banner */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5"
        style={{
          backgroundColor: isWon ? 'var(--accent-emerald-soft)' : 'var(--accent-vermilion-soft)',
          borderColor: 'var(--border-strong)',
        }}
      >
        <div className="flex items-center gap-3">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
            style={{
              backgroundColor: isWon ? 'var(--accent-emerald)' : 'var(--accent-vermilion)',
              border: '1.5px solid #1C1917',
            }}
          >
            {isWon ? <Trophy className="h-5 w-5" /> : <Award className="h-5 w-5" />}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-black" style={{ color: 'var(--ink-primary)' }}>
                {isWon ? '图鉴标本鉴定成功！' : '机会已耗尽 · 档案已揭晓'}
              </h2>
              {session.streak !== undefined && session.streak > 0 && (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-black"
                  style={{
                    backgroundColor: 'var(--accent-brass-soft)',
                    color: 'var(--accent-brass)',
                    border: '1px solid var(--accent-brass-border)',
                  }}
                >
                  <Flame className="h-3.5 w-3.5" />
                  连胜 {session.streak} {session.mode === 'daily' ? '天' : '局'}
                </span>
              )}
            </div>
            <p className="text-xs font-medium" style={{ color: 'var(--ink-secondary)' }}>
              {isWon && winningStepObj
                ? `${winningStepObj.label} 命中 · 基础 ${winningStepObj.baseScore} × ${difficultyMeta.multiplier.toFixed(1)}x (${difficultyMeta.labelZh})`
                : `本局未猜中 · 难度：${difficultyMeta.shortLabelZh}`}
            </p>
          </div>
        </div>

        <div
          className="rounded-xl px-3.5 py-1.5 text-right"
          style={{
            backgroundColor: 'var(--bg-card)',
            border: '1.5px solid var(--border-strong)',
            boxShadow: 'var(--shadow-editorial-sm)',
          }}
        >
          <div className="font-mono text-[10px] font-bold uppercase" style={{ color: 'var(--ink-muted)' }}>
            SCORE
          </div>
          <div
            className="font-mono text-lg font-black tabular-nums"
            style={{ color: 'var(--accent-brass)' }}
          >
            {session.score} 分
          </div>
        </div>
      </div>

      <div className="space-y-4 p-5">
        {/* Pokemon Identity Masthead */}
        <div
          className="flex flex-wrap items-start justify-between gap-3 rounded-xl p-4"
          style={{
            backgroundColor: 'var(--bg-card-subtle)',
            border: '1px solid var(--border-soft)',
          }}
        >
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-baseline gap-2">
              <span
                className="font-mono text-sm font-black"
                style={{ color: 'var(--accent-vermilion)' }}
              >
                {formatDexNumber(answer.dexNumber)}
              </span>
              <h3 className="text-2xl font-black" style={{ color: 'var(--ink-primary)' }}>
                {answer.nameZhHans}
              </h3>
              <span className="text-base font-bold" style={{ color: 'var(--ink-secondary)' }}>
                {answer.nameEn}
              </span>
              {answer.nameZhHant !== answer.nameZhHans && (
                <span
                  className="rounded px-2 py-0.5 text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    color: 'var(--ink-muted)',
                    border: '1px solid var(--border-soft)',
                  }}
                >
                  繁：{answer.nameZhHant}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span
                className="rounded px-2 py-0.5 font-bold"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  color: 'var(--ink-primary)',
                  border: '1px solid var(--border-soft)',
                }}
              >
                GEN {formatGenerationRoman(answer.generation)} · {answer.regionZh}
              </span>
              <span
                className="rounded px-2 py-0.5 font-semibold"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  color: 'var(--ink-secondary)',
                  border: '1px solid var(--border-soft)',
                }}
              >
                {answer.genusZh}
              </span>
              {answer.evolutionHintZh && (
                <span
                  className="rounded px-2 py-0.5 font-semibold"
                  style={{
                    backgroundColor: 'var(--accent-brass-soft)',
                    color: 'var(--accent-brass)',
                  }}
                >
                  {answer.evolutionHintZh}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {answer.types.map((typeKey, idx) => {
              const palette = POKEMON_TYPE_PALETTES[typeKey];
              return (
                <span
                  key={typeKey}
                  className="inline-flex items-center rounded-full px-3 py-1 text-xs font-black"
                  style={{
                    backgroundColor: palette.bg,
                    color: palette.text,
                    border: `1.5px solid ${palette.border}`,
                  }}
                >
                  {answer.typesZh[idx] ?? typeKey}
                </span>
              );
            })}
          </div>
        </div>

        {/* Discord Share Card Preview + Action Buttons */}
        <div
          className="rounded-xl p-4"
          style={{
            backgroundColor: 'var(--bg-card-subtle)',
            border: '1px dashed var(--border-strong)',
          }}
        >
          <div className="mb-2 flex items-center justify-between">
            <span
              className="flex items-center gap-1.5 text-xs font-black"
              style={{ color: 'var(--ink-primary)' }}
            >
              <Share2 className="h-3.5 w-3.5" style={{ color: 'var(--accent-vermilion)' }} />
              Discord 无剧透战绩卡
            </span>
            <span className="font-mono text-[10px] font-bold" style={{ color: 'var(--ink-muted)' }}>
              可直接粘贴至群聊
            </span>
          </div>

          <pre
            className="overflow-x-auto rounded-lg p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap"
            style={{
              backgroundColor: 'var(--bg-card)',
              color: 'var(--ink-primary)',
              border: '1px solid var(--border-soft)',
            }}
          >
            {shareCardText}
          </pre>

          <div className="mt-3 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleCopyShareCard}
              className="editorial-button-primary inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black sm:text-sm"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>已复制战绩卡</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>复制 Discord 战绩卡</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onPlayAgain}
              className="editorial-button-secondary inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black sm:text-sm"
            >
              {session.mode === 'endless' ? (
                <>
                  <RotateCcw className="h-4 w-4" />
                  <span>{playAgainLabel ?? '再来一局'}</span>
                </>
              ) : (
                <>
                  <span>{playAgainLabel ?? '去自由练习继续刷题'}</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </div>

        {/* Guest Prompt to Login */}
        {isGuest && onPromptLogin && (
          <div
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-xs"
            style={{
              backgroundColor: 'var(--bg-card-subtle)',
              border: '1px solid var(--border-soft)',
              color: 'var(--ink-secondary)',
            }}
          >
            <span>登录 Discord 即可永久同步连胜战绩并登上「群内榜」与「全服榜」</span>
            <button
              type="button"
              onClick={onPromptLogin}
              className="editorial-button-secondary rounded-lg px-3 py-1 text-xs font-bold"
            >
              Discord 登录
            </button>
          </div>
        )}

        {/* Full 6 Base Stats + Complete Lore */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="editorial-inset rounded-xl p-3.5">
            <h4
              className="mb-2.5 font-mono text-[11px] font-bold tracking-wider uppercase"
              style={{ color: 'var(--ink-muted)' }}
            >
              完整种族值
            </h4>
            <StatBarList stats={fullStats} bst={answer.stats.bst} />
          </div>

          <div className="editorial-inset space-y-2.5 rounded-xl p-3.5">
            <h4
              className="font-mono text-[11px] font-bold tracking-wider uppercase"
              style={{ color: 'var(--ink-muted)' }}
            >
              完整图鉴手记
            </h4>
            {answer.flavorTextZh && (
              <p className="text-xs leading-relaxed font-medium" style={{ color: 'var(--ink-primary)' }}>
                {answer.flavorTextZh}
              </p>
            )}
            {answer.flavorTextEn && (
              <p className="text-[11px] leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                {answer.flavorTextEn}
              </p>
            )}

            <div
              className="space-y-1.5 border-t pt-2 text-xs"
              style={{ borderColor: 'var(--border-soft)' }}
            >
              {answer.abilities.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-bold" style={{ color: 'var(--ink-muted)' }}>
                    特性：
                  </span>
                  {answer.abilities.map((ability) => (
                    <span
                      key={ability}
                      className="rounded px-2 py-0.5 font-bold"
                      style={{
                        backgroundColor: 'var(--accent-emerald-soft)',
                        color: 'var(--accent-emerald)',
                      }}
                    >
                      {ability}
                    </span>
                  ))}
                </div>
              )}
              {answer.debutGames.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-bold" style={{ color: 'var(--ink-muted)' }}>
                    初登场：
                  </span>
                  {answer.debutGames.map((game) => (
                    <span
                      key={game}
                      className="rounded px-2 py-0.5 font-bold"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        color: 'var(--ink-primary)',
                        border: '1px solid var(--border-soft)',
                      }}
                    >
                      {game}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Complete Filmography / Media Appearances */}
        {answer.mediaAppearances.length > 0 && (
          <div className="editorial-inset rounded-xl p-3.5">
            <h4
              className="mb-2.5 flex items-center gap-1.5 font-mono text-[11px] font-bold tracking-wider uppercase"
              style={{ color: 'var(--ink-muted)' }}
            >
              <Ticket className="h-3.5 w-3.5" style={{ color: 'var(--accent-vermilion)' }} />
              剧场版与影像作品记录
            </h4>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {answer.mediaAppearances.map((media, idx) => {
                const palette = MEDIA_TYPE_COLORS[media.type];
                return (
                  <div
                    key={`${media.title}-${idx}`}
                    className="cinema-stub rounded-lg p-2.5 text-xs"
                    style={{ backgroundColor: 'var(--bg-card)' }}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-black"
                        style={{ backgroundColor: palette.bg, color: palette.text }}
                      >
                        <Film className="h-2.5 w-2.5" />
                        {MEDIA_TYPE_LABELS_ZH[media.type]}
                      </span>
                      {media.year !== undefined && (
                        <span className="font-mono text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                          {media.year}
                        </span>
                      )}
                      <span className="font-black" style={{ color: 'var(--ink-primary)' }}>
                        {media.title}
                      </span>
                    </div>
                    {media.roleNote && (
                      <p className="mt-1 text-[11px] leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                        {media.roleNote}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

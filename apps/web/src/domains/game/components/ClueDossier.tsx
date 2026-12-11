import type {
  Difficulty,
  SessionClues,
  SessionStatus,
  StagePlanStep,
} from '@pokemon/shared';
import {
  BarChart3,
  BookOpen,
  Compass,
  Eye,
  Film,
  Lock,
  ShieldAlert,
  Tag,
  Ticket,
} from 'lucide-react';
import { formatGenerationRoman } from '../../../shared/lib/format';
import {
  MEDIA_TYPE_COLORS,
  MEDIA_TYPE_LABELS_ZH,
  POKEMON_TYPE_PALETTES,
} from '../../../shared/lib/pokemonStyles';
import {
  buildCharSlots,
  computeLockedStages,
  computePlannedLevelCount,
  computeUnlockedLevelSet,
  mergeRevealedStats,
} from '../model/stagePresentation';
import { RedactedText } from './RedactedText';
import { StatBarList } from './StatBarList';

interface ClueDossierProps {
  readonly clues: SessionClues;
  readonly difficulty: Difficulty;
  readonly currentStep: number;
  readonly stagePlan: readonly StagePlanStep[];
  readonly status: SessionStatus;
}

export function ClueDossier({
  clues,
  difficulty,
  currentStep,
  stagePlan,
  status,
}: ClueDossierProps) {
  const unlockedSet = computeUnlockedLevelSet(stagePlan, currentStep);
  const totalPlannedLevels = computePlannedLevelCount(stagePlan);
  const lockedStages = computeLockedStages(stagePlan, currentStep);
  const hasAnyTextClue = Boolean(clues.lv2 || clues.lv3 || clues.lv4 || clues.lv5 || clues.lv6);

  const { merged: combinedStats, newlyAddedKeys } = mergeRevealedStats(
    clues.lv3?.stats,
    clues.lv5?.extraStats,
  );

  return (
    <section aria-label="图鉴线索档案" className="editorial-card rounded-2xl p-4 sm:p-5">
      {/* Editorial Dossier Masthead */}
      <div
        className="mb-3.5 flex flex-wrap items-center justify-between gap-2 border-b pb-3"
        style={{ borderColor: 'var(--border-soft)' }}
      >
        <div>
          <span
            className="font-mono text-[10px] font-bold tracking-widest uppercase"
            style={{ color: 'var(--ink-muted)' }}
          >
            FIELD RESEARCH DOSSIER
          </span>
          <h2 className="text-base font-black leading-tight" style={{ color: 'var(--ink-primary)' }}>
            渐进式图鉴情报卡
          </h2>
        </div>

        <span
          className="rounded-lg px-2.5 py-1 font-mono text-xs font-black"
          style={{
            backgroundColor: 'var(--bg-card-subtle)',
            color: 'var(--ink-primary)',
            border: '1px solid var(--border-strong)',
          }}
        >
          已解锁 {unlockedSet.size} / {totalPlannedLevels} 级
        </span>
      </div>

      <div className="space-y-3">
        {/* Lv1 Reconnaissance Card */}
        {!hasAnyTextClue && (
          <div className="editorial-inset animate-card-unfold rounded-xl p-4">
            <div className="flex items-start gap-3">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                style={{
                  backgroundColor: 'var(--accent-vermilion-soft)',
                  color: 'var(--accent-vermilion)',
                  border: '1px solid var(--accent-vermilion-border)',
                }}
              >
                <Eye className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span
                    className="rounded px-1.5 py-0.5 font-mono text-[10px] font-black text-white"
                    style={{ backgroundColor: 'var(--accent-vermilion)' }}
                  >
                    Lv1
                  </span>
                  <h3 className="text-sm font-black" style={{ color: 'var(--ink-primary)' }}>
                    纯剪影轮廓观测
                  </h3>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                  当前处于最高悬赏阶段，请直接根据左侧标本剪影辨识身份。若暂不确定，提交猜测或点击「要提示」即可逐级展开文字与局部彩图线索。
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Lv2: Visual Character Slot Tiles + English Count + Generation/Region Stamp */}
        {clues.lv2 && (
          <article className="editorial-inset animate-card-unfold rounded-xl p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className="rounded px-1.5 py-0.5 font-mono text-[10px] font-black text-white"
                  style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--ink-inverse)' }}
                >
                  Lv2
                </span>
                <h3
                  className="flex items-center gap-1.5 text-sm font-black"
                  style={{ color: 'var(--ink-primary)' }}
                >
                  <Compass className="h-4 w-4" style={{ color: 'var(--accent-vermilion)' }} />
                  字数与时代出身
                </h3>
              </div>
              <span className="font-mono text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                基础形态
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Visual Chinese Character Slot Tiles */}
              <div className="flex items-center gap-1.5">
                {buildCharSlots(clues.lv2.zhCharCount).map((slotIdx) => (
                  <span
                    key={slotIdx}
                    data-testid="zh-char-slot"
                    className="flex h-8 w-8 items-center justify-center rounded-lg font-mono text-sm font-black"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      color: 'var(--accent-vermilion)',
                      border: '1.5px solid var(--border-strong)',
                      boxShadow: 'var(--shadow-editorial-sm)',
                    }}
                  >
                    ?
                  </span>
                ))}
                <span className="ml-1 text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
                  中文 {clues.lv2.zhCharCount} 字
                </span>
              </div>

              <span
                className="rounded-lg px-2.5 py-1 font-mono text-xs font-bold"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  color: 'var(--ink-primary)',
                  border: '1px solid var(--border-soft)',
                }}
              >
                英文 {clues.lv2.enCharCount} 字母
              </span>

              <span
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-black"
                style={{
                  backgroundColor: 'var(--accent-emerald-soft)',
                  color: 'var(--accent-emerald)',
                  border: '1px solid var(--accent-emerald-border)',
                }}
              >
                <span>
                  GEN {formatGenerationRoman(clues.lv2.generation)} · {clues.lv2.regionZh}
                </span>
                <span className="font-mono text-[10px] opacity-80">{clues.lv2.regionEn}</span>
              </span>
            </div>
          </article>
        )}

        {/* Lv3 + Lv5 Merged Base Stats Card */}
        {clues.lv3 && (
          <article className="editorial-inset animate-card-unfold rounded-xl p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className="rounded px-1.5 py-0.5 font-mono text-[10px] font-black"
                  style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--ink-inverse)' }}
                >
                  {clues.lv5 ? 'Lv3 + Lv5' : 'Lv3'}
                </span>
                <h3
                  className="flex items-center gap-1.5 text-sm font-black"
                  style={{ color: 'var(--ink-primary)' }}
                >
                  <BarChart3 className="h-4 w-4" style={{ color: 'var(--accent-brass)' }} />
                  种族值测量数据
                </h3>
              </div>
              <span className="font-mono text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>
                已揭示 {combinedStats.length} / 6 项
              </span>
            </div>

            <StatBarList
              stats={combinedStats}
              bst={clues.lv3.bst}
              highlightKeys={newlyAddedKeys}
            />
          </article>
        )}

        {/* Lv4: Official Type Pills + Genus Classification (or Hardcore skip stamp) */}
        {clues.lv4 ? (
          <article className="editorial-inset animate-card-unfold rounded-xl p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className="rounded px-1.5 py-0.5 font-mono text-[10px] font-black"
                  style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--ink-inverse)' }}
                >
                  Lv4
                </span>
                <h3
                  className="flex items-center gap-1.5 text-sm font-black"
                  style={{ color: 'var(--ink-primary)' }}
                >
                  <Tag className="h-4 w-4" style={{ color: 'var(--accent-vermilion)' }} />
                  属性与图鉴分类
                </h3>
              </div>
              <span className="font-mono text-[11px] font-bold" style={{ color: 'var(--accent-emerald)' }}>
                50% 局部彩图已显影
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {clues.lv4.types.map((typeKey, idx) => {
                const palette = POKEMON_TYPE_PALETTES[typeKey];
                const label = clues.lv4?.typesZh[idx] ?? typeKey;
                return (
                  <span
                    key={typeKey}
                    className="inline-flex items-center rounded-full px-3 py-1 text-xs font-black tracking-wide"
                    style={{
                      backgroundColor: palette.bg,
                      color: palette.text,
                      border: `1.5px solid ${palette.border}`,
                    }}
                  >
                    {label}
                  </span>
                );
              })}

              <span
                className="inline-flex items-baseline gap-1.5 rounded-lg px-3 py-1 text-xs"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  border: '1px solid var(--border-soft)',
                }}
              >
                <strong style={{ color: 'var(--ink-primary)' }}>{clues.lv4.genusZh}</strong>
                {clues.lv4.genusEn && (
                  <span style={{ color: 'var(--ink-muted)' }}>{clues.lv4.genusEn}</span>
                )}
              </span>
            </div>
          </article>
        ) : difficulty === 'hard' && clues.lv5 ? (
          <div
            className="flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold"
            style={{
              backgroundColor: 'var(--accent-vermilion-soft)',
              color: 'var(--accent-vermilion)',
              border: '1px solid var(--accent-vermilion-border)',
            }}
          >
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>硬核模式已跳过 Lv4（不解锁属性分类与 50% 深度露身体）</span>
          </div>
        ) : null}

        {/* Lv5: Classified Pokédex Quote Card with Blackout Ink Redaction */}
        {clues.lv5 && (
          <article className="editorial-inset animate-card-unfold rounded-xl p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className="rounded px-1.5 py-0.5 font-mono text-[10px] font-black"
                  style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--ink-inverse)' }}
                >
                  Lv5
                </span>
                <h3
                  className="flex items-center gap-1.5 text-sm font-black"
                  style={{ color: 'var(--ink-primary)' }}
                >
                  <BookOpen className="h-4 w-4" style={{ color: 'var(--accent-brass)' }} />
                  机密图鉴手记
                </h3>
              </div>
              <span
                className="rounded px-1.5 py-0.5 font-mono text-[10px] font-black"
                style={{
                  backgroundColor: 'var(--redacted-bg)',
                  color: 'var(--redacted-fg)',
                }}
              >
                CLASSIFIED // 已涂黑脱敏
              </span>
            </div>

            <div
              className="space-y-2 rounded-lg border-l-4 p-3"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-strong)',
              }}
            >
              {clues.lv5.flavorTextZh ? (
                <RedactedText
                  text={clues.lv5.flavorTextZh}
                  className="text-sm leading-relaxed font-medium"
                />
              ) : (
                <p className="text-xs italic" style={{ color: 'var(--ink-muted)' }}>
                  暂无中文图鉴记录
                </p>
              )}

              {clues.lv5.flavorTextEn && (
                <div
                  className="border-t pt-2 text-xs leading-relaxed"
                  style={{
                    borderColor: 'var(--border-muted)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  <RedactedText text={clues.lv5.flavorTextEn} />
                </div>
              )}
            </div>
          </article>
        )}

        {/* Lv6: Vintage Cinema Stubs OR Debut-Game/Ability Fallback + Ultimate Clues */}
        {clues.lv6 && (
          <article className="editorial-inset animate-card-unfold rounded-xl p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className="rounded px-1.5 py-0.5 font-mono text-[10px] font-black text-white"
                  style={{ backgroundColor: 'var(--accent-vermilion)' }}
                >
                  Lv6
                </span>
                <h3
                  className="flex items-center gap-1.5 text-sm font-black"
                  style={{ color: 'var(--ink-primary)' }}
                >
                  <Ticket className="h-4 w-4" style={{ color: 'var(--accent-vermilion)' }} />
                  {clues.lv6.hasMediaAppearances ? '剧场版与影像票根档案' : '初登场与生态兜底档案'}
                </h3>
              </div>
              <span className="font-mono text-[11px] font-bold" style={{ color: 'var(--accent-brass)' }}>
                终极线索
              </span>
            </div>

            {/* Ultimate Pills: English Initial Letterpress Tile + Evolution Stage */}
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5">
                <span className="text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
                  英文首字母
                </span>
                <span
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md font-mono text-sm font-black"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    color: 'var(--accent-vermilion)',
                    border: '1.5px solid var(--border-strong)',
                    boxShadow: 'var(--shadow-editorial-sm)',
                  }}
                >
                  {clues.lv6.enInitial}
                </span>
              </div>

              <span
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  color: 'var(--ink-primary)',
                  border: '1px solid var(--border-soft)',
                }}
              >
                <span style={{ color: 'var(--ink-muted)' }}>进化阶段：</span>
                <RedactedText as="span" text={clues.lv6.evolutionHintZh} />
              </span>
            </div>

            {clues.lv6.hasMediaAppearances && clues.lv6.mediaAppearances.length > 0 ? (
              <div className="space-y-2">
                {clues.lv6.mediaAppearances.map((media, idx) => {
                  const badgePalette = MEDIA_TYPE_COLORS[media.type];
                  return (
                    <div
                      key={`${media.title}-${idx}`}
                      className="cinema-stub rounded-lg p-3"
                      style={{ backgroundColor: 'var(--bg-card)' }}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-black"
                          style={{
                            backgroundColor: badgePalette.bg,
                            color: badgePalette.text,
                          }}
                        >
                          <Film className="h-2.5 w-2.5" />
                          {MEDIA_TYPE_LABELS_ZH[media.type]}
                        </span>
                        {media.year !== undefined && (
                          <span
                            className="font-mono text-xs font-bold"
                            style={{ color: 'var(--ink-muted)' }}
                          >
                            {media.year}
                          </span>
                        )}
                        <RedactedText
                          as="span"
                          text={media.title}
                          className="text-sm font-black"
                        />
                      </div>
                      {media.roleNote && (
                        <div className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                          <RedactedText text={media.roleNote} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : clues.lv6.fallback ? (
              <div
                className="space-y-2 rounded-lg p-3 text-xs"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  border: '1px solid var(--border-soft)',
                }}
              >
                {clues.lv6.fallback.debutGames.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold" style={{ color: 'var(--ink-muted)' }}>
                      初登场正作：
                    </span>
                    {clues.lv6.fallback.debutGames.map((game) => (
                      <span
                        key={game}
                        className="rounded px-2 py-0.5 font-bold"
                        style={{
                          backgroundColor: 'var(--bg-card-subtle)',
                          color: 'var(--ink-primary)',
                          border: '1px solid var(--border-soft)',
                        }}
                      >
                        {game}
                      </span>
                    ))}
                  </div>
                )}

                {clues.lv6.fallback.abilities.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold" style={{ color: 'var(--ink-muted)' }}>
                      持有特性：
                    </span>
                    {clues.lv6.fallback.abilities.map((ability) => (
                      <span
                        key={ability}
                        className="rounded px-2 py-0.5 font-bold"
                        style={{
                          backgroundColor: 'var(--accent-emerald-soft)',
                          color: 'var(--accent-emerald)',
                          border: '1px solid var(--accent-emerald-border)',
                        }}
                      >
                        {ability}
                      </span>
                    ))}
                  </div>
                )}

                <div style={{ color: 'var(--ink-secondary)' }}>
                  <span className="font-bold" style={{ color: 'var(--ink-muted)' }}>
                    进化线索：
                  </span>
                  <RedactedText as="span" text={clues.lv6.fallback.evolutionHintZh} />
                </div>
              </div>
            ) : null}

            {clues.lv6.extraHints && clues.lv6.extraHints.length > 0 && (
              <div
                className="mt-2.5 space-y-1 border-t pt-2 text-xs"
                style={{ borderColor: 'var(--border-muted)', color: 'var(--ink-secondary)' }}
              >
                {clues.lv6.extraHints.map((hint, idx) => (
                  <div key={idx}>
                    • <RedactedText as="span" text={hint} />
                  </div>
                ))}
              </div>
            )}
          </article>
        )}

        {/* Locked Stage Index Preview */}
        {status === 'playing' && lockedStages.length > 0 && (
          <div
            className="rounded-xl border border-dashed p-3"
            style={{
              borderColor: 'var(--border-soft)',
              backgroundColor: 'var(--bg-card-subtle)',
            }}
          >
            <div
              className="mb-2 flex items-center gap-1.5 font-mono text-[11px] font-bold tracking-wider uppercase"
              style={{ color: 'var(--ink-muted)' }}
            >
              <Lock className="h-3.5 w-3.5" />
              <span>待解锁线索索引</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {lockedStages.map((stage) => (
                <span
                  key={stage.level}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    color: 'var(--ink-secondary)',
                    border: '1px solid var(--border-soft)',
                  }}
                >
                  <strong className="font-mono" style={{ color: 'var(--ink-muted)' }}>
                    {stage.label}
                  </strong>
                  <span>{stage.titleZh}</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

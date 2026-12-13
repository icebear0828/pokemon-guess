import { Sheet } from '../../../shared/ui/Sheet';
import { ChevronRight, ClipboardList, Lightbulb } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import {
  STAT_KEYS,
  STAT_LABELS_ZH,
  type GameSessionResponse,
  type GuessRecord,
  type PokemonType,
  type RevealedStat,
  type SessionClues,
  type StagePlanStep,
} from '@pokemon/shared';
import { formatGenerationRoman } from '../../../shared/lib/format';
import {
  MEDIA_TYPE_COLORS,
  MEDIA_TYPE_LABELS_ZH,
  POKEMON_TYPE_PALETTES,
  STAT_BAR_HEX,
} from '../../../shared/lib/pokemonStyles';
import { buildCharSlots, mergeRevealedStats } from '../model/stagePresentation';
import { RedactedText } from './RedactedText';

export function hasAnyClue(clues: SessionClues): boolean {
  return Boolean(clues.lv2 || clues.lv3 || clues.lv4 || clues.lv5 || clues.lv6);
}

export function Row({ name, en, children }: { name: string; en: string; children: ReactNode }) {
  if (!children) return null;
  return (
    <div className="row">
      <div className="label">
        {name}
        <small aria-hidden="true">{en}</small>
      </div>
      <div className="value">{children}</div>
    </div>
  );
}

export function Stats({ stats, total }: { stats: readonly RevealedStat[]; total: number }) {
  return (
    <div className="stats">
      <div className="bst-col">
        <strong>{total}</strong>
        <small>总和</small>
      </div>
      {STAT_KEYS.map((key) => {
        const stat = stats.find((s) => s.key === key);
        const pct = stat ? Math.min(100, Math.round((stat.value / 255) * 100)) : 0;
        return (
          <div className="stat-col" key={key}>
            <span>{STAT_LABELS_ZH[key]}</span>
            <span className="stat-bar-track" aria-hidden="true">
              <span
                className="stat-bar-fill"
                style={{
                  width: `${pct}%`,
                  backgroundColor: stat ? STAT_BAR_HEX[key] : 'transparent',
                }}
              />
            </span>
            <b>{stat?.value ?? '–'}</b>
          </div>
        );
      })}
    </div>
  );
}

export function Types({
  types,
  names,
  genus,
}: {
  types: readonly PokemonType[];
  names: readonly string[];
  genus: string;
}) {
  return (
    <div className="type-list">
      {types.map((t, i) => {
        const palette = POKEMON_TYPE_PALETTES[t];
        return (
          <span
            className="type-badge"
            key={t}
            style={{
              backgroundColor: palette.bg,
              color: palette.text,
              borderColor: palette.border,
            }}
          >
            {names[i]}
          </span>
        );
      })}
      <span className="genus-tag">{genus}</span>
    </div>
  );
}

function ClueRows({ clues: { lv2, lv3, lv4, lv5, lv6 } }: { clues: SessionClues }) {
  return (
    <>
      <Row name="世代" en="GEN">
        {lv2 ? (
          <>
            <span>
              GEN {formatGenerationRoman(lv2.generation)} · {lv2.regionZh}
            </span>
            <div className="slots">
              {buildCharSlots(lv2.zhCharCount).map((i) => (
                <i key={i} data-testid="zh-char-slot" />
              ))}
              <span>
                {lv2.zhCharCount} 字 · {lv2.enCharCount} 字母
              </span>
            </div>
          </>
        ) : null}
      </Row>
      <Row name="种族值" en="STATS">
        {lv3 ? (
          <Stats stats={mergeRevealedStats(lv3.stats, lv5?.extraStats).merged} total={lv3.bst} />
        ) : null}
      </Row>
      <Row name="属性" en="TYPE">
        {lv4 ? <Types types={lv4.types} names={lv4.typesZh} genus={lv4.genusZh} /> : null}
      </Row>
      <Row name="描述" en="ENTRY">
        {lv5 ? (
          <div className="lore-quote">
            {lv5.flavorTextZh && <RedactedText text={lv5.flavorTextZh} />}
            {lv5.flavorTextEn && <RedactedText className="english" text={lv5.flavorTextEn} />}
          </div>
        ) : null}
      </Row>
      <Row name="出场" en="MEDIA">
        {lv6 ? (
          <>
            {lv6.mediaAppearances.map((m, i) => {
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
                    <RedactedText as="span" text={m.title} /> ({m.year}){' '}
                    {m.roleNote && <RedactedText as="span" text={m.roleNote} />}
                  </span>
                </div>
              );
            })}
            {lv6.fallback && (
              <p>
                初登场正作 · {lv6.fallback.debutGames.join(' / ')}
                {lv6.fallback.abilities.map((a) => (
                  <span key={a}>
                    {' · '}
                    <span>{a}</span>
                  </span>
                ))}
              </p>
            )}
            <p>
              英文首字母 <b>{lv6.enInitial}</b> · {lv6.evolutionHintZh}
            </p>
          </>
        ) : null}
      </Row>
    </>
  );
}

type Props = Pick<GameSessionResponse, 'clues' | 'currentStep' | 'status' | 'difficulty'> & {
  stagePlan: readonly StagePlanStep[];
  guesses?: readonly GuessRecord[];
};

export function ClueDossier({ clues, guesses = [] }: Props) {
  const [expanded, setExpanded] = useState(false);

  const wrongGuesses = guesses.filter(
    (g) => g.action === 'guess' && !g.isCorrect && Boolean(g.guessedNameZh),
  );
  const latestGuess = guesses.at(-1);
  const latestWrong =
    latestGuess?.action === 'guess' && !latestGuess.isCorrect ? latestGuess : null;

  const unlockedCount = [clues.lv2, clues.lv3, clues.lv4, clues.lv5, clues.lv6].filter(
    Boolean,
  ).length;

  const { lv2, lv3, lv4, lv5, lv6 } = clues;
  const summary = lv6
    ? '英文首字母 ' + lv6.enInitial + ' · ' + lv6.evolutionHintZh
    : lv5
      ? lv5.flavorTextZh || lv5.flavorTextEn || '新增两项种族值'
      : lv4
        ? lv4.typesZh.join(' / ') + ' · ' + lv4.genusZh
        : lv3
          ? ['种族值 ' + lv3.bst, ...lv3.stats.map((stat) => stat.labelZh + ' ' + stat.value)].join(
              ' · ',
            )
          : lv2
            ? `${lv2.regionZh} · 中文 ${lv2.zhCharCount} 字 · 英文 ${lv2.enCharCount} 字母`
            : latestWrong
              ? `${latestWrong.guessedNameZh} 不对，再试试`
              : null;

  if (unlockedCount === 0 && wrongGuesses.length === 0) {
    return null;
  }

  const excludedBlock =
    wrongGuesses.length > 0 ? (
      <div className="excluded-strip" role="status">
        {latestWrong && (
          <div className="excluded-feedback">{latestWrong.guessedNameZh} 不对，再试试</div>
        )}
        <div className="excluded-row">
          <span className="excluded-label">已排除</span>
          {wrongGuesses.map((item) => (
            <span className="excluded-chip" key={`${item.step}-${item.guessedSlug ?? item.at}`}>
              × {item.guessedNameZh}
            </span>
          ))}
        </div>
      </div>
    ) : null;

  return (
    <>
      <section className="field-card game-card field-card--desktop" aria-label="野外观察笔记">
        <div className="field-head">
          <div className="field-head-title">
            <ClipboardList size={18} aria-hidden="true" />
            <h2>野外观察笔记</h2>
          </div>
          <span className="field-badge">
            {unlockedCount > 0 ? `已解锁 ${unlockedCount} 项` : `已排除 ${wrongGuesses.length}`}
          </span>
        </div>
        <div className="field-body">
          {excludedBlock}
          <ClueRows clues={clues} />
        </div>
      </section>

      {summary && (
        <button
          className="field-mobile-bar"
          aria-haspopup="dialog"
          onClick={() => setExpanded(true)}
        >
          <span className="field-mobile-summary">
            <Lightbulb size={17} aria-hidden="true" />
            <span aria-live="polite">{summary}</span>
          </span>
          <span className="field-mobile-cta">
            全部线索
            <ChevronRight size={15} aria-hidden="true" />
          </span>
        </button>
      )}

      {expanded && (
        <Sheet title="野外观察笔记" close={() => setExpanded(false)}>
          {excludedBlock}
          <ClueRows clues={clues} />
        </Sheet>
      )}
    </>
  );
}

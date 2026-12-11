import {
  DIFFICULTY_META,
  type AuthUser,
  type RecentSessionItem,
  type UserStats,
} from '@pokemon/shared';
import { BookMarked, LogIn, ShieldCheck } from 'lucide-react';
import {
  getTrainerInitial,
  resolveTrainerAvatar,
  resolveTrainerDisplayName,
} from '../../identity/model/trainerProfile';

interface TrainerStatsCardProps {
  readonly user: AuthUser | null;
  readonly oauthConfigured: boolean;
  readonly stats: UserStats | undefined;
  readonly recentSessions: readonly RecentSessionItem[];
  readonly isLoadingStats: boolean;
  readonly onPromptLogin: () => void;
}

export function TrainerStatsCard({
  user,
  oauthConfigured,
  stats,
  recentSessions,
  isLoadingStats,
  onPromptLogin,
}: TrainerStatsCardProps) {
  if (!user) {
    return (
      <section className="editorial-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
        <div className="flex items-start gap-3">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
            style={{
              backgroundColor: 'var(--accent-vermilion-soft)',
              color: 'var(--accent-vermilion)',
              border: '1.5px solid var(--border-strong)',
            }}
          >
            <BookMarked className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-black" style={{ color: 'var(--ink-primary)' }}>
              游客档案模式
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
              使用 Discord 登录后，可自动同步服务器群昵称与头像、持久累计每日与无尽连胜，并登上「群内榜」与「全服榜」。
              {!oauthConfigured && '（当前服务端尚未配置 OAuth 密钥，仍可完整浏览榜单与游客游玩）'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onPromptLogin}
          className="editorial-button-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black"
        >
          <LogIn className="h-4 w-4" />
          <span>Discord 登录上榜</span>
        </button>
      </section>
    );
  }

  const displayName = resolveTrainerDisplayName(user);
  const avatarUrl = resolveTrainerAvatar(user);

  return (
    <section className="editorial-card space-y-4 rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={displayName}
              className="h-11 w-11 rounded-xl object-cover"
              style={{ border: '1.5px solid var(--border-strong)' }}
            />
          ) : (
            <div
              className="flex h-11 w-11 items-center justify-center rounded-xl text-base font-black text-white"
              style={{ backgroundColor: 'var(--accent-vermilion)' }}
            >
              {getTrainerInitial(displayName)}
            </div>
          )}

          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-black" style={{ color: 'var(--ink-primary)' }}>
                {displayName}
              </h2>
              {user.isGuildMember && (
                <span
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold"
                  style={{
                    backgroundColor: 'var(--accent-emerald-soft)',
                    color: 'var(--accent-emerald)',
                    border: '1px solid var(--accent-emerald-border)',
                  }}
                >
                  <ShieldCheck className="h-3 w-3" />
                  群内认证训练家
                </span>
              )}
            </div>
            <p className="font-mono text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              TRAINER FIELD RECORD // @{user.username}
            </p>
          </div>
        </div>
      </div>

      {isLoadingStats ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-20 animate-pulse rounded-xl"
              style={{ backgroundColor: 'var(--bg-card-subtle)' }}
            />
          ))}
        </div>
      ) : stats ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="editorial-inset rounded-xl p-3">
              <div className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>
                每日连胜 / 最高
              </div>
              <div
                className="mt-1 font-mono text-xl font-black tabular-nums"
                style={{ color: 'var(--accent-vermilion)' }}
              >
                {stats.dailyStreak}{' '}
                <span className="text-xs font-semibold" style={{ color: 'var(--ink-muted)' }}>
                  / {stats.dailyMaxStreak} 天
                </span>
              </div>
            </div>

            <div className="editorial-inset rounded-xl p-3">
              <div className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>
                无尽连胜 / 最高
              </div>
              <div
                className="mt-1 font-mono text-xl font-black tabular-nums"
                style={{ color: 'var(--ink-primary)' }}
              >
                {stats.endlessStreak}{' '}
                <span className="text-xs font-semibold" style={{ color: 'var(--ink-muted)' }}>
                  / {stats.endlessMaxStreak} 局
                </span>
              </div>
            </div>

            <div className="editorial-inset rounded-xl p-3">
              <div className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>
                累计总分 / 最高
              </div>
              <div
                className="mt-1 font-mono text-xl font-black tabular-nums"
                style={{ color: 'var(--accent-brass)' }}
              >
                {stats.totalScore.toLocaleString()}{' '}
                <span className="text-xs font-semibold" style={{ color: 'var(--ink-muted)' }}>
                  / {stats.bestScore}
                </span>
              </div>
            </div>

            <div className="editorial-inset rounded-xl p-3">
              <div className="text-[11px] font-bold" style={{ color: 'var(--ink-muted)' }}>
                总胜场 / 总对局
              </div>
              <div
                className="mt-1 font-mono text-xl font-black tabular-nums"
                style={{ color: 'var(--accent-emerald)' }}
              >
                {stats.dailyWon + stats.endlessWon}{' '}
                <span className="text-xs font-semibold" style={{ color: 'var(--ink-muted)' }}>
                  / {stats.dailyPlayed + stats.endlessPlayed} 局
                </span>
              </div>
            </div>
          </div>

          {recentSessions.length > 0 && (
            <div
              className="space-y-2 border-t pt-3"
              style={{ borderColor: 'var(--border-soft)' }}
            >
              <h3
                className="font-mono text-[11px] font-bold tracking-wider uppercase"
                style={{ color: 'var(--ink-muted)' }}
              >
                近期战绩摘录
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {recentSessions.slice(0, 6).map((item) => (
                  <div
                    key={item.id}
                    className="editorial-inset flex items-center justify-between rounded-xl px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold"
                          style={{
                            backgroundColor: 'var(--bg-card)',
                            color: 'var(--ink-secondary)',
                            border: '1px solid var(--border-soft)',
                          }}
                        >
                          {item.mode === 'daily'
                            ? `每日 ${item.dateKey ?? ''}`
                            : `自由 · ${DIFFICULTY_META[item.difficulty].labelZh}`}
                        </span>
                        {item.pokemonNameZh && (
                          <span className="truncate font-bold" style={{ color: 'var(--ink-primary)' }}>
                            {item.pokemonNameZh}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                        步数 {item.stepsUsed}/{item.maxSteps}
                      </div>
                    </div>
                    <span
                      className="font-mono text-xs font-black"
                      style={{
                        color:
                          item.status === 'won'
                            ? 'var(--accent-emerald)'
                            : 'var(--accent-vermilion)',
                      }}
                    >
                      {item.status === 'won' ? `+${item.score}` : '未中'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      ) : null}
    </section>
  );
}

import { IdCard, UserRound } from 'lucide-react';
import {
  DIFFICULTY_META,
  type AuthUser,
  type RecentSessionItem,
  type UserStats,
} from '@pokemon/shared';
import { resolveTrainerDisplayName } from '../../identity/model/trainerProfile';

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
  return (
    <aside className="game-card trainer-card">
      <div className="trainer-ribbon">
        <h2>
          <IdCard size={19} aria-hidden="true" />
          训练家证
        </h2>
        <span aria-hidden="true">TRAINER CARD</span>
      </div>
      <div className="trainer-card-body">
        <div className="profile-name">
          <div className="profile-avatar">
            {user?.displayAvatarUrl ? (
              <img alt="" src={user.displayAvatarUrl} />
            ) : (
              <UserRound size={26} aria-hidden="true" />
            )}
          </div>
          <div>
            <h3>{user ? resolveTrainerDisplayName(user) : '游客训练家'}</h3>
            <div className="profile-sub">
              {user ? (user.isGuildMember ? '群内登记训练家' : '全服观察员') : '原野自由探索中'}
            </div>
          </div>
        </div>
        {!user ? (
          <>
            <p>
              {oauthConfigured
                ? '绑定 Discord 账号即可保存个人连胜档案，并参与协会榜单排名。'
                : '当前可使用游客模式练习，成绩暂不计入排行榜。'}
            </p>
            {oauthConfigured && (
              <button className="discord-login-btn" onClick={onPromptLogin}>
                Discord 登录
              </button>
            )}
          </>
        ) : isLoadingStats ? (
          <p>正在载入档案…</p>
        ) : stats ? (
          <>
            <dl className="profile-stats-grid">
              {[
                ['每日连胜', `${stats.dailyStreak} / 最高 ${stats.dailyMaxStreak} 天`],
                ['练习连胜', `${stats.endlessStreak} / 最高 ${stats.endlessMaxStreak} 局`],
                ['累计得分', stats.totalScore.toLocaleString('en-US')],
                ['最高得分', stats.bestScore.toLocaleString('en-US')],
                [
                  '胜场 / 总场',
                  `${stats.dailyWon + stats.endlessWon} / ${stats.dailyPlayed + stats.endlessPlayed}`,
                ],
              ].map(([key, value]) => (
                <div className="profile-stat-tile" key={key}>
                  <dt>{key}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            {recentSessions.length > 0 && (
              <>
                <h3 className="recent-heading">最近观察记录</h3>
                <div className="recent-list">
                  {recentSessions.slice(0, 6).map((i) => (
                    <div className="recent-item" key={i.id}>
                      {i.mode === 'daily' ? i.dateKey : DIFFICULTY_META[i.difficulty].labelZh} ·{' '}
                      <b>{i.pokemonNameZh}</b> · {i.stepsUsed}/{i.maxSteps} 回合 · {i.score} 分
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        ) : (
          <p>暂无个人记录</p>
        )}
      </div>
    </aside>
  );
}

import type { AuthUser } from '@pokemon/shared';
import { Moon, Sun, CalendarDays, Gamepad2, Trophy } from 'lucide-react';
import { TrainerBadge } from '../../domains/identity/components/TrainerBadge';
import { useTheme } from '../theme/ThemeProvider';

export type NavTab = 'daily' | 'endless' | 'leaderboard';

interface EditorialHeaderProps {
  readonly activeTab: NavTab;
  readonly onSelectTab: (tab: NavTab) => void;
  readonly user: AuthUser | null;
  readonly oauthConfigured: boolean;
  readonly isLoadingAuth: boolean;
  readonly onLogout: () => void;
  readonly onNotify?: (message: string) => void;
}

const icons = { daily: CalendarDays, endless: Gamepad2, leaderboard: Trophy };
const tabs = { daily: '每日挑战', endless: '自由练习', leaderboard: '排行榜' } as const;

export function EditorialHeader({ activeTab, onSelectTab, ...trainer }: EditorialHeaderProps) {
  const { theme, toggleTheme } = useTheme();
  return (
    <header className="mast">
      <h1>
        <button className="brand" onClick={() => onSelectTab('daily')}>
          <img src="/quiz.svg" width="38" height="38" alt="" />
          宝可梦猜猜看
        </button>
      </h1>
      <nav aria-label="主导航" className="nav-island">
        {(Object.keys(tabs) as NavTab[]).map((id) => {
          const Icon = icons[id];
          return (
            <button
              key={id}
              aria-current={id === activeTab ? 'page' : undefined}
              onClick={() => onSelectTab(id)}
            >
              <Icon aria-hidden="true" size={17} />
              {tabs[id]}
            </button>
          );
        })}
      </nav>
      <div className="account">
        <button
          className="icon-pill"
          aria-label={theme === 'light' ? '切换至夜间模式' : '切换至日间模式'}
          onClick={toggleTheme}
        >
          {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
        </button>
        <TrainerBadge {...trainer} />
      </div>
    </header>
  );
}

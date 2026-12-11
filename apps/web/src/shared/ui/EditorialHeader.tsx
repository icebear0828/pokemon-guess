import type { AuthUser } from '@pokemon/shared';
import { CalendarDays, Infinity as InfinityIcon, Moon, Sun, Trophy } from 'lucide-react';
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

interface TabItem {
  readonly id: NavTab;
  readonly label: string;
  readonly icon: typeof CalendarDays;
}

const NAV_TABS: readonly TabItem[] = [
  { id: 'daily', label: '每日挑战', icon: CalendarDays },
  { id: 'endless', label: '自由练习', icon: InfinityIcon },
  { id: 'leaderboard', label: '排行榜', icon: Trophy },
] as const;

export function EditorialHeader({
  activeTab,
  onSelectTab,
  user,
  oauthConfigured,
  isLoadingAuth,
  onLogout,
  onNotify,
}: EditorialHeaderProps) {
  const { theme, toggleTheme } = useTheme();

  return (
    <header
      className="sticky top-0 z-40 border-b-2"
      style={{
        backgroundColor: 'var(--bg-header)',
        borderColor: 'var(--border-strong)',
      }}
    >
      {/* Signature Vermilion editorial top ribbon */}
      <div className="h-1 w-full" style={{ backgroundColor: 'var(--accent-vermilion)' }} />

      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 sm:px-6">
        {/* Left Collector Emblem + Wordmark */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onSelectTab('daily')}
            className="group flex items-center gap-2.5 text-left"
          >
            {/* Tactile Pokéball Monograph Seal */}
            <span
              className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full transition-transform group-hover:rotate-12"
              style={{
                border: '2px solid var(--border-strong)',
                backgroundColor: '#FAF7F0',
                boxShadow: 'var(--shadow-editorial-sm)',
              }}
              aria-hidden="true"
            >
              <span
                className="absolute inset-x-0 top-0 h-1/2"
                style={{ backgroundColor: 'var(--accent-vermilion)' }}
              />
              <span className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 bg-[#1C1917]" />
              <span className="relative z-10 h-3 w-3 rounded-full border-2 border-[#1C1917] bg-[#FAF7F0]" />
            </span>

            <div className="flex flex-col">
              <div className="flex items-center gap-1.5">
                <h1
                  className="text-base font-black leading-none tracking-tight sm:text-lg"
                  style={{ color: 'var(--ink-primary)' }}
                >
                  宝可梦猜猜看
                </h1>
                <span
                  className="hidden rounded px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-widest uppercase sm:inline-block"
                  style={{
                    backgroundColor: 'var(--accent-vermilion-soft)',
                    color: 'var(--accent-vermilion)',
                    border: '1px solid var(--accent-vermilion-border)',
                  }}
                >
                  FIELD GUIDE
                </span>
              </div>
              <span
                className="mt-0.5 hidden font-mono text-[10px] tracking-wider uppercase sm:block"
                style={{ color: 'var(--ink-muted)' }}
              >
                POKÉDEX ILLUSTRATED ARCHIVE · GEN I–IX
              </span>
            </div>
          </button>
        </div>

        {/* Center Index Tabs */}
        <nav
          aria-label="主模式导航"
          className="order-3 flex w-full items-center gap-1 rounded-xl p-1 md:order-2 md:w-auto"
          style={{
            backgroundColor: 'var(--bg-card-subtle)',
            border: '1px solid var(--border-soft)',
          }}
        >
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelectTab(tab.id)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition md:flex-initial"
                style={
                  isActive
                    ? {
                        backgroundColor: 'var(--accent-vermilion)',
                        color: '#FFFFFF',
                        border: '1px solid #1C1917',
                        boxShadow: '1.5px 1.5px 0px #1C1917',
                      }
                    : {
                        color: 'var(--ink-secondary)',
                        border: '1px solid transparent',
                      }
                }
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Controls: Theme Toggle + Trainer Identity */}
        <div className="order-2 flex items-center gap-2 md:order-3">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'light' ? '切换夜间典藏主题' : '切换日间画册主题'}
            title={theme === 'light' ? '切换夜间典藏主题' : '切换日间画册主题'}
            className="editorial-button-secondary inline-flex h-8 w-8 items-center justify-center rounded-lg"
          >
            {theme === 'light' ? (
              <Moon className="h-4 w-4" style={{ color: 'var(--ink-primary)' }} />
            ) : (
              <Sun className="h-4 w-4" style={{ color: 'var(--accent-brass)' }} />
            )}
          </button>

          <TrainerBadge
            user={user}
            oauthConfigured={oauthConfigured}
            isLoadingAuth={isLoadingAuth}
            onLogout={onLogout}
            onNotify={onNotify}
          />
        </div>
      </div>
    </header>
  );
}

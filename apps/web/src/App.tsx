import { useCallback, useRef, useState } from 'react';
import { ALL_GENERATIONS, type Difficulty, type Generation } from '@pokemon/shared';
import { useCatalogIndex } from './domains/catalog/hooks/useCatalogIndex';
import { useAuth } from './domains/identity/hooks/useAuth';
import { DailyPage } from './pages/DailyPage';
import { EndlessPage } from './pages/EndlessPage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { EditorialHeader, type NavTab } from './shared/ui/EditorialHeader';
import { ToastBanner, type ToastMessage } from './shared/ui/ToastBanner';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('daily');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Persist Endless mode configuration and active session across tab switches
  const [endlessDifficulty, setEndlessDifficulty] = useState<Difficulty>('normal');
  const [endlessGenerations, setEndlessGenerations] = useState<Generation[]>([...ALL_GENERATIONS]);
  const [endlessRoundNonce, setEndlessRoundNonce] = useState<number>(1);
  const [endlessLocalStreak, setEndlessLocalStreak] = useState<number>(0);

  const showToast = useCallback((text: string, tone: 'success' | 'info' | 'error' = 'info') => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), text, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3600);
  }, []);

  const auth = useAuth(
    () => showToast('已退出登录，切换回游客档案模式', 'info'),
    (msg) => showToast(msg, 'error'),
  );
  const catalogQuery = useCatalogIndex();
  const catalog = catalogQuery.data?.items ?? [];

  const handlePromptLogin = useCallback(() => {
    if (!auth.oauthConfigured) {
      showToast('Discord OAuth 密钥尚未配置，暂无法跳转登录；游客模式已完整开放游玩！', 'info');
      return;
    }
    window.location.href = '/api/auth/discord';
  }, [auth.oauthConfigured, showToast]);

  return (
    <div className="site" data-view={activeTab}>
      <EditorialHeader
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={auth.user}
        oauthConfigured={auth.oauthConfigured}
        isLoadingAuth={auth.isLoadingAuth}
        onLogout={auth.logout}
        onNotify={(msg) => showToast(msg, 'info')}
      />

      <main>
        {activeTab === 'daily' && (
          <DailyPage
            catalog={catalog}
            isLoadingCatalog={catalogQuery.isLoading}
            isGuest={auth.user === null}
            onGoEndless={() => setActiveTab('endless')}
            onPromptLogin={handlePromptLogin}
          />
        )}

        {activeTab === 'endless' && (
          <EndlessPage
            catalog={catalog}
            isLoadingCatalog={catalogQuery.isLoading}
            isGuest={auth.user === null}
            difficulty={endlessDifficulty}
            generations={endlessGenerations}
            roundNonce={endlessRoundNonce}
            localStreak={endlessLocalStreak}
            onChangeDifficulty={setEndlessDifficulty}
            onChangeGenerations={setEndlessGenerations}
            onStartNewRound={() => setEndlessRoundNonce((n) => n + 1)}
            onStreakChange={setEndlessLocalStreak}
            onPromptLogin={handlePromptLogin}
          />
        )}

        {activeTab === 'leaderboard' && (
          <LeaderboardPage
            user={auth.user}
            oauthConfigured={auth.oauthConfigured}
            onPromptLogin={handlePromptLogin}
          />
        )}
      </main>

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}

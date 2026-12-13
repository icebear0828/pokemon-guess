import { Sheet } from '../../../shared/ui/Sheet';
import { useState } from 'react';
import type { AuthUser } from '@pokemon/shared';
import { LogOut, UserRound } from 'lucide-react';
import { resolveTrainerAvatar, resolveTrainerDisplayName } from '../model/trainerProfile';

interface TrainerBadgeProps {
  readonly user: AuthUser | null;
  readonly oauthConfigured: boolean;
  readonly isLoadingAuth: boolean;
  readonly onLogout: () => void;
  readonly onNotify?: (message: string) => void;
}

export function TrainerBadge({
  user,
  oauthConfigured,
  isLoadingAuth,
  onLogout,
}: TrainerBadgeProps) {
  const [showOauthNotice, setShowOauthNotice] = useState(false);

  const displayName = user ? resolveTrainerDisplayName(user) : null;
  const avatarUrl = user ? resolveTrainerAvatar(user) : null;

  function handleLoginClick() {
    if (!oauthConfigured) {
      setShowOauthNotice(true);
      return;
    }
    window.location.href = '/api/auth/discord';
  }

  if (isLoadingAuth) {
    return (
      <span className="icon-pill" aria-label="载入账户">
        …
      </span>
    );
  }
  if (user) {
    return (
      <div className="trainer-pill">
        {avatarUrl && <img alt={displayName ?? ''} src={avatarUrl} />}
        <span className="hidden mid:block max-w-24 truncate">{displayName}</span>
        {user.isGuildMember && <span className="sr-only">群成员</span>}
        <button className="trainer-logout" aria-label="退出登录" onClick={onLogout}>
          <LogOut size={15} />
        </button>
      </div>
    );
  }
  return (
    <>
      <button className="login-pill" aria-label="Discord 登录" onClick={handleLoginClick}>
        <UserRound size={16} aria-hidden="true" />
        登录
      </button>
      {showOauthNotice && (
        <Sheet title="Discord OAuth 尚未配置" close={() => setShowOauthNotice(false)}>
          <p>游客模式已自动开启，你可以继续参与每日挑战和自由练习。</p>
        </Sheet>
      )}
    </>
  );
}

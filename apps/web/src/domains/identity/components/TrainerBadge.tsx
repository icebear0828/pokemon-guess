import { useState } from 'react';
import type { AuthUser } from '@pokemon/shared';
import { Info, LogIn, LogOut, ShieldCheck, X } from 'lucide-react';
import {
  getTrainerInitial,
  resolveTrainerAvatar,
  resolveTrainerDisplayName,
} from '../model/trainerProfile';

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
  onNotify,
}: TrainerBadgeProps) {
  const [showOauthNotice, setShowOauthNotice] = useState(false);

  const displayName = user ? resolveTrainerDisplayName(user) : null;
  const avatarUrl = user ? resolveTrainerAvatar(user) : null;

  function handleLoginClick() {
    if (!oauthConfigured) {
      setShowOauthNotice(true);
      onNotify?.('Discord OAuth 密钥尚未配置，当前已为您启用完整游客模式！');
      return;
    }
    window.location.href = '/api/auth/discord';
  }

  return (
    <div className="relative flex items-center">
      {isLoadingAuth ? (
        <div
          className="h-9 w-24 animate-pulse rounded-lg"
          style={{ backgroundColor: 'var(--bg-card-subtle)' }}
        />
      ) : user && displayName ? (
        <div
          className="flex items-center gap-2 rounded-lg px-2 py-1"
          style={{
            backgroundColor: 'var(--bg-card-subtle)',
            border: '1px solid var(--border-soft)',
          }}
        >
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={displayName}
              className="h-7 w-7 rounded-md object-cover"
              style={{ border: '1px solid var(--border-strong)' }}
            />
          ) : (
            <div
              className="flex h-7 w-7 items-center justify-center rounded-md text-xs font-black text-white"
              style={{ backgroundColor: 'var(--accent-vermilion)' }}
            >
              {getTrainerInitial(displayName)}
            </div>
          )}

          <div className="hidden flex-col sm:flex">
            <div className="flex items-center gap-1.5">
              <span
                className="max-w-[110px] truncate text-xs font-bold leading-tight"
                style={{ color: 'var(--ink-primary)' }}
              >
                {displayName}
              </span>
              {user.isGuildMember && (
                <span
                  className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold"
                  style={{
                    backgroundColor: 'var(--accent-emerald-soft)',
                    color: 'var(--accent-emerald)',
                  }}
                >
                  <ShieldCheck className="h-2.5 w-2.5" />
                  群成员
                </span>
              )}
            </div>
            <span className="font-mono text-[10px]" style={{ color: 'var(--ink-muted)' }}>
              @{user.username}
            </span>
          </div>

          <button
            type="button"
            onClick={onLogout}
            title="退出登录"
            className="ml-0.5 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition hover:opacity-80"
            style={{
              backgroundColor: 'var(--bg-card)',
              color: 'var(--ink-secondary)',
              border: '1px solid var(--border-soft)',
            }}
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden md:inline">退出</span>
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleLoginClick}
          className="editorial-button-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold"
        >
          <LogIn className="h-3.5 w-3.5" style={{ color: 'var(--accent-vermilion)' }} />
          <span>Discord 登录</span>
        </button>
      )}

      {showOauthNotice && !oauthConfigured && (
        <div
          role="dialog"
          aria-label="Discord 登录提示"
          className="editorial-card absolute top-11 right-0 z-50 w-80 rounded-xl p-4 text-left"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5" style={{ color: 'var(--accent-brass)' }}>
              <Info className="h-4 w-4 shrink-0" />
              <h3 className="text-xs font-black">Discord OAuth 尚未配置</h3>
            </div>
            <button
              type="button"
              aria-label="关闭提示"
              onClick={() => setShowOauthNotice(false)}
              className="rounded p-0.5 transition hover:opacity-70"
              style={{ color: 'var(--ink-muted)' }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
            服务端尚未配置{' '}
            <code
              className="rounded px-1 py-0.5 font-mono text-[11px]"
              style={{ backgroundColor: 'var(--bg-card-subtle)', color: 'var(--ink-primary)' }}
            >
              DISCORD_CLIENT_SECRET
            </code>
            ，暂无法跳转 Discord 授权登录。
          </p>
          <p
            className="mt-2 rounded-lg p-2.5 text-xs leading-relaxed font-medium"
            style={{
              backgroundColor: 'var(--accent-emerald-soft)',
              color: 'var(--accent-emerald)',
              border: '1px solid var(--accent-emerald-border)',
            }}
          >
            游客模式已自动开启：您现在即可完整体验「每日挑战」与「自由练习」，并一键复制无剧透战绩卡！
          </p>
        </div>
      )}
    </div>
  );
}

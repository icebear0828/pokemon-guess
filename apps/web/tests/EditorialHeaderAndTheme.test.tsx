import './setup';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '@pokemon/shared';
import { ThemeProvider } from '../src/shared/theme/ThemeProvider';
import { THEME_STORAGE_KEY } from '../src/shared/theme/themePreference';
import { EditorialHeader } from '../src/shared/ui/EditorialHeader';

describe('EditorialHeader & ThemeProvider', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.setAttribute('data-theme', 'light');
  });

  it('defaults to light archival ivory theme and toggles to dark folio with localStorage persistence', () => {
    render(
      <ThemeProvider>
        <EditorialHeader
          activeTab="daily"
          onSelectTab={vi.fn()}
          user={null}
          oauthConfigured={false}
          isLoadingAuth={false}
          onLogout={vi.fn()}
        />
      </ThemeProvider>,
    );

    expect(document.documentElement.getAttribute('data-theme')).toBe('light');

    expect(screen.getByText('每日挑战')).toBeInTheDocument();
    const toggleBtn = screen.getByRole('button', { name: /切换至夜间模式/ });
    fireEvent.click(toggleBtn);

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    const toggleBackBtn = screen.getByRole('button', { name: /切换至日间模式/ });
    fireEvent.click(toggleBackBtn);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('renders preferred guildNick/guildAvatarUrl and friendly notice when OAuth is unconfigured', () => {
    const user: AuthUser = {
      discordId: '100001',
      username: 'ash_trainer',
      globalName: 'Ash',
      guildNick: '真新镇小智',
      displayName: '真新镇小智',
      avatarUrl: 'https://example.com/global.png',
      guildAvatarUrl: 'https://example.com/guild.png',
      displayAvatarUrl: 'https://example.com/guild.png',
      isGuildMember: true,
      isAdmin: false,
    };

    const { rerender } = render(
      <ThemeProvider>
        <EditorialHeader
          activeTab="daily"
          onSelectTab={vi.fn()}
          user={user}
          oauthConfigured={true}
          isLoadingAuth={false}
          onLogout={vi.fn()}
        />
      </ThemeProvider>,
    );

    expect(screen.getByText('真新镇小智')).toBeInTheDocument();
    expect(screen.getByText('群成员')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '真新镇小智' })).toHaveAttribute(
      'src',
      'https://example.com/guild.png',
    );

    rerender(
      <ThemeProvider>
        <EditorialHeader
          activeTab="daily"
          onSelectTab={vi.fn()}
          user={null}
          oauthConfigured={false}
          isLoadingAuth={false}
          onLogout={vi.fn()}
        />
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Discord 登录/ }));
    expect(screen.getByRole('heading', { name: 'Discord OAuth 尚未配置' })).toBeInTheDocument();
    expect(screen.getByText(/游客模式已自动开启/)).toBeInTheDocument();
  });
});

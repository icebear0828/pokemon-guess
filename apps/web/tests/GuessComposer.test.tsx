import './setup';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PokemonSearchItem } from '@pokemon/shared';
import { GuessComposer } from '../src/domains/game/components/GuessComposer';

const CATALOG: readonly PokemonSearchItem[] = [
  {
    slug: 'bulbasaur',
    dexNumber: 1,
    nameZhHans: '妙蛙种子',
    nameZhHant: '妙蛙種子',
    nameEn: 'Bulbasaur',
    pinyin: 'miaowazhongzi',
    pinyinInitials: 'mwzz',
    generation: 1,
  },
  {
    slug: 'charizard',
    dexNumber: 6,
    nameZhHans: '喷火龙',
    nameZhHant: '噴火龍',
    nameEn: 'Charizard',
    pinyin: 'penhuolong',
    pinyinInitials: 'phl',
    generation: 1,
  },
  {
    slug: 'pikachu',
    dexNumber: 25,
    nameZhHans: '皮卡丘',
    nameZhHant: '皮卡丘',
    nameEn: 'Pikachu',
    pinyin: 'pikaqiu',
    pinyinInitials: 'pkq',
    generation: 1,
  },
];

describe('GuessComposer', () => {
  it('filters catalog by pinyin initials and submits on Enter', () => {
    const onSubmitGuess = vi.fn();
    const onRequestHint = vi.fn();

    render(
      <GuessComposer
        catalog={CATALOG}
        excludedSlugs={new Set()}
        isLoadingCatalog={false}
        isSubmitting={false}
        hintLabel="要提示"
        hintSubtext="Lv2 · 800 分"
        onSubmitGuess={onSubmitGuess}
        onRequestHint={onRequestHint}
      />,
    );

    const input = screen.getByRole('combobox');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'pkq' } });

    expect(screen.getByText('皮卡丘')).toBeInTheDocument();
    expect(screen.queryByText('喷火龙')).not.toBeInTheDocument();

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSubmitGuess).toHaveBeenCalledWith('pikachu');
  });

  it('supports keyboard ArrowDown navigation and excludes already-guessed slugs', () => {
    const onSubmitGuess = vi.fn();

    render(
      <GuessComposer
        catalog={CATALOG}
        excludedSlugs={new Set(['bulbasaur'])}
        isLoadingCatalog={false}
        isSubmitting={false}
        hintLabel="要提示"
        hintSubtext="Lv2 · 800 分"
        onSubmitGuess={onSubmitGuess}
        onRequestHint={vi.fn()}
      />,
    );

    const input = screen.getByRole('combobox');
    fireEvent.focus(input);

    expect(screen.queryByText('妙蛙种子')).not.toBeInTheDocument();
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onSubmitGuess).toHaveBeenCalledWith('pikachu');
  });

  it('calls onRequestHint when clicking the hint button', () => {
    const onRequestHint = vi.fn();

    render(
      <GuessComposer
        catalog={CATALOG}
        excludedSlugs={new Set()}
        isLoadingCatalog={false}
        isSubmitting={false}
        hintLabel="要提示"
        hintSubtext="Lv2 · 800 分"
        onSubmitGuess={vi.fn()}
        onRequestHint={onRequestHint}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /要提示/ }));
    expect(onRequestHint).toHaveBeenCalledTimes(1);
  });
});

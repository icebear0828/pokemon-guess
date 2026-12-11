import './setup';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ALL_GENERATIONS } from '@pokemon/shared';
import { EndlessControlStrip } from '../src/domains/game/components/EndlessControlStrip';

describe('EndlessControlStrip', () => {
  it('switches difficulty across easy, normal, and hard', () => {
    const onChangeDifficulty = vi.fn();

    render(
      <EndlessControlStrip
        difficulty="normal"
        generations={[...ALL_GENERATIONS]}
        streak={4}
        isStarting={false}
        onChangeDifficulty={onChangeDifficulty}
        onChangeGenerations={vi.fn()}
        onStartNewRound={vi.fn()}
      />,
    );

    expect(screen.getByText(/简单 0\.8x/)).toBeInTheDocument();
    expect(screen.getByText(/普通 1\.0x/)).toBeInTheDocument();
    expect(screen.getByText(/硬核 1\.5x/)).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /硬核 1\.5x/ }));
    expect(onChangeDifficulty).toHaveBeenCalledWith('hard');
  });

  it('toggles generations without allowing empty selection and supports select-all', () => {
    const onChangeGenerations = vi.fn();

    render(
      <EndlessControlStrip
        difficulty="normal"
        generations={[1]}
        streak={0}
        isStarting={false}
        onChangeDifficulty={vi.fn()}
        onChangeGenerations={onChangeGenerations}
        onStartNewRound={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /I 关都/ }));
    expect(onChangeGenerations).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /IV 神奥/ }));
    expect(onChangeGenerations).toHaveBeenCalledWith([1, 4]);

    fireEvent.click(screen.getByRole('button', { name: '全选' }));
    expect(onChangeGenerations).toHaveBeenCalledWith([...ALL_GENERATIONS]);
  });
});

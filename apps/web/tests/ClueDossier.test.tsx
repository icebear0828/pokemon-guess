import './setup';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { getStagePlan, type GuessRecord, type SessionClues } from '@pokemon/shared';
import { ClueDossier } from '../src/domains/game/components/ClueDossier';

describe('ClueDossier (persistent Field Observation Card)', () => {
  it('stays hidden on step 1 before any clue or wrong guess exists', () => {
    render(
      <ClueDossier
        clues={{}}
        guesses={[]}
        difficulty="normal"
        currentStep={1}
        stagePlan={getStagePlan('normal')}
        status="playing"
      />,
    );

    expect(screen.queryByLabelText('野外观察笔记')).not.toBeInTheDocument();
    expect(screen.queryByText('属性')).not.toBeInTheDocument();
  });

  it('renders all unlocked clues inline without requiring a modal click', () => {
    const fullClues: SessionClues = {
      lv2: {
        zhCharCount: 3,
        enCharCount: 7,
        generation: 1,
        regionZh: '关都地区',
        regionEn: 'Kanto',
      },
      lv3: {
        bst: 320,
        stats: [
          { key: 'spe', labelZh: '速度', value: 90 },
          { key: 'spa', labelZh: '特攻', value: 50 },
        ],
      },
      lv4: {
        types: ['electric'],
        typesZh: ['电'],
        genusZh: '鼠宝可梦',
        genusEn: 'Mouse Pokémon',
      },
      lv5: {
        flavorTextZh: '两颊储电的███遇到威胁时会放电。',
        flavorTextEn: 'When ███ gathers, lightning storms form.',
        extraStats: [
          { key: 'atk', labelZh: '攻击', value: 55 },
          { key: 'hp', labelZh: 'HP', value: 35 },
        ],
      },
      lv6: {
        hasMediaAppearances: true,
        mediaAppearances: [
          {
            type: 'movie',
            title: '名侦探███',
            year: 2019,
            roleNote: '与搭档破案的失忆███。',
          },
        ],
        fallback: null,
        enInitial: 'P',
        evolutionHintZh: '二阶进化链中段',
      },
    };

    render(
      <ClueDossier
        clues={fullClues}
        guesses={[]}
        difficulty="normal"
        currentStep={6}
        stagePlan={getStagePlan('normal')}
        status="playing"
      />,
    );

    // Inline observation card shows everything immediately without opening a dialog
    expect(screen.getByLabelText('野外观察笔记')).toBeInTheDocument();
    expect(screen.getAllByTestId('zh-char-slot')).toHaveLength(3);
    expect(screen.getByText(/7 字母/)).toBeInTheDocument();
    expect(screen.getByText(/GEN I · 关都地区/)).toBeInTheDocument();
    expect(screen.getByText('320')).toBeInTheDocument();
    expect(screen.getByText('电')).toBeInTheDocument();
    expect(screen.getByText('鼠宝可梦')).toBeInTheDocument();
    expect(screen.getAllByText('███').length).toBeGreaterThanOrEqual(4);
    expect(screen.getByText(/名侦探/)).toBeInTheDocument();
    expect(screen.getByText('P')).toBeInTheDocument();
  });

  it('displays excluded wrong guesses as chips and supports mobile summary drawer', () => {
    const guesses: readonly GuessRecord[] = [
      {
        step: 1,
        action: 'guess',
        guessedSlug: 'ivysaur',
        guessedNameZh: '妙蛙草',
        guessedNameEn: 'Ivysaur',
        guessedDexNumber: 2,
        isCorrect: false,
        at: '2026-12-12T10:00:00Z',
      },
    ];

    render(
      <ClueDossier
        difficulty="normal"
        status="playing"
        currentStep={2}
        stagePlan={getStagePlan('normal')}
        guesses={guesses}
        clues={{
          lv2: {
            zhCharCount: 3,
            enCharCount: 7,
            generation: 1,
            regionZh: '关都地区',
            regionEn: 'Kanto',
          },
        }}
      />,
    );

    expect(screen.getByText('已排除')).toBeInTheDocument();
    expect(screen.getAllByText(/妙蛙草/).length).toBeGreaterThanOrEqual(1);

    // Mobile compact trigger still opens the full observation drawer on demand
    fireEvent.click(screen.getByRole('button', { name: /全部线索/ }));
    expect(screen.getByRole('dialog')).toHaveTextContent('关都地区');
  });

  it('renders Lv6 debut-game fallback cleanly in hardcore mode without Lv4 types', () => {
    const hardcoreClues: SessionClues = {
      lv2: {
        zhCharCount: 4,
        enCharCount: 8,
        generation: 9,
        regionZh: '帕底亚地区',
        regionEn: 'Paldea',
      },
      lv3: {
        bst: 480,
        stats: [
          { key: 'hp', labelZh: 'HP', value: 70 },
          { key: 'def', labelZh: '防御', value: 90 },
        ],
      },
      lv5: {
        flavorTextZh: '栖息在洞穴的███。',
        flavorTextEn: null,
        extraStats: [{ key: 'spe', labelZh: '速度', value: 65 }],
      },
      lv6: {
        hasMediaAppearances: false,
        mediaAppearances: [],
        fallback: {
          debutGames: ['朱', '紫'],
          abilities: ['结实'],
          evolutionHintZh: '无进化链（单一形态）',
        },
        enInitial: 'K',
        evolutionHintZh: '无进化链（单一形态）',
      },
    };

    render(
      <ClueDossier
        clues={hardcoreClues}
        guesses={[]}
        difficulty="hard"
        currentStep={4}
        stagePlan={getStagePlan('hard')}
        status="playing"
      />,
    );

    expect(screen.queryByText('属性')).not.toBeInTheDocument();
    expect(screen.getByText(/初登场正作/)).toBeInTheDocument();
    expect(screen.getByText('结实')).toBeInTheDocument();
  });
});

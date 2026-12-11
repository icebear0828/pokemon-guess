import './setup';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { getStagePlan, type SessionClues } from '@pokemon/shared';
import { ClueDossier } from '../src/domains/game/components/ClueDossier';

describe('ClueDossier', () => {
  it('renders Lv1 silhouette reconnaissance card and locked stage index without spoiling clues', () => {
    render(
      <ClueDossier
        clues={{}}
        difficulty="normal"
        currentStep={1}
        stagePlan={getStagePlan('normal')}
        status="playing"
      />,
    );

    expect(screen.getByText(/纯剪影轮廓观测/)).toBeInTheDocument();
    expect(screen.getByText('待解锁线索索引')).toBeInTheDocument();
    expect(screen.queryByText('字数与时代出身')).not.toBeInTheDocument();
  });

  it('renders visual character slot tiles, stats, official types, blackout redaction, and cinema stubs', () => {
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
        difficulty="normal"
        currentStep={6}
        stagePlan={getStagePlan('normal')}
        status="playing"
      />,
    );

    // 3 visual character slots rendered for zhCharCount = 3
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

  it('renders Lv6 debut-game fallback and hardcore skipped-Lv4 notice cleanly', () => {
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
        difficulty="hard"
        currentStep={4}
        stagePlan={getStagePlan('hard')}
        status="playing"
      />,
    );

    expect(screen.getByText(/硬核模式已跳过 Lv4/)).toBeInTheDocument();
    expect(screen.getByText(/初登场正作/)).toBeInTheDocument();
    expect(screen.getByText('结实')).toBeInTheDocument();
  });
});

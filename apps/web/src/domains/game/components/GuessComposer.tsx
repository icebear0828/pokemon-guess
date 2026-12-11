import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { Generation, PokemonSearchItem } from '@pokemon/shared';
import { Lightbulb, Search, Send } from 'lucide-react';
import { filterPokemonCatalog } from '../../catalog/model/searchMatcher';
import { formatDexNumber, formatGenerationRoman } from '../../../shared/lib/format';

interface GuessComposerProps {
  readonly catalog: readonly PokemonSearchItem[];
  readonly excludedSlugs: ReadonlySet<string>;
  readonly allowedGenerations?: readonly Generation[];
  readonly isLoadingCatalog: boolean;
  readonly isSubmitting: boolean;
  readonly hintLabel: string;
  readonly hintSubtext?: string;
  readonly onSubmitGuess: (slug: string) => void;
  readonly onRequestHint: () => void;
}

export function GuessComposer({
  catalog,
  excludedSlugs,
  allowedGenerations,
  isLoadingCatalog,
  isSubmitting,
  hintLabel,
  hintSubtext,
  onSubmitGuess,
  onRequestHint,
}: GuessComposerProps) {
  const [query, setQuery] = useState('');
  const [selectedItem, setSelectedItem] = useState<PokemonSearchItem | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  const suggestions = useMemo(
    () =>
      filterPokemonCatalog(catalog, query, {
        excludedSlugs,
        generations: allowedGenerations,
        limit: 10,
      }),
    [catalog, query, excludedSlugs, allowedGenerations],
  );

  const clampedIndex =
    suggestions.length > 0 ? Math.min(highlightedIndex, suggestions.length - 1) : -1;

  function submitItem(item: PokemonSearchItem) {
    if (isSubmitting) {
      return;
    }
    setQuery('');
    setSelectedItem(null);
    setIsOpen(false);
    setHighlightedIndex(0);
    onSubmitGuess(item.slug);
  }

  function handlePickSuggestion(item: PokemonSearchItem) {
    setSelectedItem(item);
    setQuery(item.nameZhHans);
    setIsOpen(false);
    inputRef.current?.focus();
  }

  function handleManualSubmit() {
    if (isSubmitting) {
      return;
    }
    if (selectedItem && !excludedSlugs.has(selectedItem.slug)) {
      submitItem(selectedItem);
      return;
    }
    const candidate = clampedIndex >= 0 ? suggestions[clampedIndex] : suggestions[0];
    if (candidate) {
      submitItem(candidate);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        return;
      }
      if (suggestions.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % suggestions.length);
      }
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        return;
      }
      if (suggestions.length > 0) {
        setHighlightedIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
      }
      return;
    }

    if (event.key === 'Escape') {
      setIsOpen(false);
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      if (isOpen && clampedIndex >= 0) {
        const target = suggestions[clampedIndex];
        if (target) {
          submitItem(target);
          return;
        }
      }
      handleManualSubmit();
    }
  }

  const canSubmit =
    !isSubmitting &&
    !isLoadingCatalog &&
    Boolean(
      (selectedItem && !excludedSlugs.has(selectedItem.slug)) ||
        (query.trim().length > 0 && suggestions.length > 0),
    );

  return (
    <div className="editorial-card space-y-2.5 rounded-2xl p-3">
      <div className="relative">
        <div
          className="pointer-events-none absolute inset-y-0 left-3 flex items-center"
          style={{ color: 'var(--ink-muted)' }}
        >
          <Search className="h-4 w-4" />
        </div>
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label="搜索并猜测宝可梦"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={
            isOpen && clampedIndex >= 0 ? `${listboxId}-opt-${clampedIndex}` : undefined
          }
          value={query}
          disabled={isSubmitting || isLoadingCatalog}
          onFocus={() => setIsOpen(true)}
          onBlur={() => {
            window.setTimeout(() => setIsOpen(false), 120);
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setSelectedItem(null);
            setIsOpen(true);
            setHighlightedIndex(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder={
            isLoadingCatalog
              ? '正在同步全国图鉴索引...'
              : '输入中文 / 英文 / 拼音 / 首字母 / 编号（如 皮卡丘、pkq、25）'
          }
          className="w-full rounded-xl py-2.5 pr-3 pl-9 text-sm font-medium transition focus:outline-none disabled:opacity-60"
          style={{
            backgroundColor: 'var(--bg-card-subtle)',
            color: 'var(--ink-primary)',
            border: '1.5px solid var(--border-strong)',
          }}
        />

        {isOpen && !isLoadingCatalog && (
          <ul
            id={listboxId}
            role="listbox"
            className="editorial-card absolute z-30 mt-1.5 max-h-60 w-full overflow-y-auto rounded-xl p-1"
          >
            {suggestions.length === 0 ? (
              <li
                className="px-3 py-2.5 text-center text-xs font-medium"
                style={{ color: 'var(--ink-muted)' }}
              >
                没有匹配的未猜宝可梦，请尝试中文、拼音首字母或图鉴编号
              </li>
            ) : (
              suggestions.map((item, idx) => {
                const isActive = idx === clampedIndex;
                return (
                  <li
                    key={item.slug}
                    id={`${listboxId}-opt-${idx}`}
                    role="option"
                    aria-selected={isActive}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      handlePickSuggestion(item);
                    }}
                    className="flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-sm transition"
                    style={
                      isActive
                        ? {
                            backgroundColor: 'var(--accent-vermilion-soft)',
                            color: 'var(--ink-primary)',
                          }
                        : {
                            color: 'var(--ink-primary)',
                          }
                    }
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="font-mono text-xs font-bold"
                        style={{ color: 'var(--accent-vermilion)' }}
                      >
                        {formatDexNumber(item.dexNumber)}
                      </span>
                      <span className="font-bold">{item.nameZhHans}</span>
                      <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                        {item.nameEn}
                      </span>
                    </div>
                    <span
                      className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold"
                      style={{
                        backgroundColor: 'var(--bg-card-subtle)',
                        color: 'var(--ink-secondary)',
                        border: '1px solid var(--border-soft)',
                      }}
                    >
                      GEN {formatGenerationRoman(item.generation)}
                    </span>
                  </li>
                );
              })
            )}
          </ul>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={!canSubmit}
          onClick={handleManualSubmit}
          className="editorial-button-primary inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-black disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm"
        >
          <Send className="h-3.5 w-3.5" />
          <span>{isSubmitting ? '鉴定中...' : '提交猜测'}</span>
        </button>

        <button
          type="button"
          disabled={isSubmitting}
          onClick={onRequestHint}
          className="editorial-button-secondary inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Lightbulb className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-brass)' }} />
          <span>{hintLabel}</span>
          {hintSubtext && (
            <span
              className="rounded px-1.5 py-0.5 font-mono text-[10px] font-black"
              style={{
                backgroundColor: 'var(--accent-brass-soft)',
                color: 'var(--accent-brass)',
              }}
            >
              {hintSubtext}
            </span>
          )}
        </button>
      </div>
    </div>
  );
}

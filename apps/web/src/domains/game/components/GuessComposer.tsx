import { ArrowRight, Flag, Lightbulb, Search, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { Generation, PokemonSearchItem } from '@pokemon/shared';
import { filterPokemonCatalog } from '../../catalog/model/searchMatcher';
import { formatDexNumber, formatGenerationRoman } from '../../../shared/lib/format';

interface GuessComposerProps {
  readonly catalog: readonly PokemonSearchItem[];
  readonly excludedSlugs: ReadonlySet<string>;
  readonly allowedGenerations?: readonly Generation[];
  readonly isLoadingCatalog: boolean;
  readonly isSubmitting: boolean;
  readonly isFinalGiveUp?: boolean;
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
  isFinalGiveUp = false,
  hintLabel,
  hintSubtext,
  onSubmitGuess,
  onRequestHint,
}: GuessComposerProps) {
  const [query, setQuery] = useState('');
  const [selectedItem, setSelectedItem] = useState<PokemonSearchItem | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const navigated = useRef(false);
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
    navigated.current = false;
    setQuery('');
    setSelectedItem(null);
    setIsOpen(false);
    setHighlightedIndex(0);
    onSubmitGuess(item.slug);
  }

  function handlePickSuggestion(item: PokemonSearchItem) {
    navigated.current = false;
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
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!isOpen && query.trim()) {
        setIsOpen(true);
        return;
      }
      if (suggestions.length > 0) {
        setIsOpen(true);
        navigated.current = true;
        setHighlightedIndex((prev) => (prev + 1) % suggestions.length);
      }
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isOpen && query.trim()) {
        setIsOpen(true);
        return;
      }
      if (suggestions.length > 0) {
        setIsOpen(true);
        navigated.current = true;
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
      if (!query.trim() && !(isOpen && navigated.current)) return;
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

  const open = isOpen && !isLoadingCatalog;
  useEffect(() => {
    if (open && navigated.current) {
      document
        .getElementById(listboxId + '-' + clampedIndex)
        ?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [open, clampedIndex, listboxId]);

  return (
    <div className="dock">
      <div className="name-field">
        <Search size={20} aria-hidden="true" />
        <input
          ref={inputRef}
          id={listboxId + '-input'}
          role="combobox"
          aria-label="搜索并猜测宝可梦"
          aria-controls={open ? listboxId : undefined}
          aria-expanded={open}
          aria-autocomplete="list"
          aria-activedescendant={
            open && clampedIndex >= 0 ? listboxId + '-' + clampedIndex : undefined
          }
          autoComplete="off"
          value={query}
          disabled={isSubmitting || isLoadingCatalog}
          onFocus={() => {
            navigated.current = false;
            setIsOpen(Boolean(query.trim()) && !selectedItem);
          }}
          onBlur={() => setIsOpen(false)}
          onChange={(e) => {
            navigated.current = false;
            setQuery(e.target.value);
            setSelectedItem(null);
            setIsOpen(Boolean(e.target.value.trim()));
            setHighlightedIndex(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder={isLoadingCatalog ? '正在载入图鉴…' : '输入宝可梦名字、拼音或编号'}
        />
        {query && (
          <button
            className="clear"
            disabled={isSubmitting}
            aria-label="清空输入"
            onClick={() => {
              setQuery('');
              setSelectedItem(null);
              setHighlightedIndex(0);
              navigated.current = false;
              inputRef.current?.focus();
              setIsOpen(false);
            }}
          >
            <X size={15} />
          </button>
        )}
        {open && (
          <ul id={listboxId} role="listbox" aria-label="匹配的宝可梦" className="options">
            {!suggestions.length && (
              <li role="option" aria-disabled="true">
                没有匹配项，试试拼音或编号
              </li>
            )}
            {suggestions.map((item, i) => (
              <li
                key={item.slug}
                id={listboxId + '-' + i}
                role="option"
                aria-selected={i === clampedIndex}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handlePickSuggestion(item)}
              >
                <small>{formatDexNumber(item.dexNumber)}</small>
                {item.nameZhHans}
                <span>{item.nameEn}</span>
                <small>GEN {formatGenerationRoman(item.generation)}</small>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="actions">
        <button
          className={isFinalGiveUp ? 'btn-danger-soft' : 'btn-honey'}
          disabled={isSubmitting}
          onClick={onRequestHint}
        >
          {isFinalGiveUp ? (
            <Flag size={17} aria-hidden="true" />
          ) : (
            <Lightbulb size={18} aria-hidden="true" />
          )}
          {hintLabel}
          {hintSubtext && <small>{hintSubtext}</small>}
        </button>
        <button className="btn-primary" disabled={!canSubmit} onClick={handleManualSubmit}>
          {isSubmitting ? '提交中…' : '确认答案'}
          <ArrowRight size={19} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

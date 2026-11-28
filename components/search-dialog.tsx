'use client';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogShortcut,
  DialogTitle,
  DialogTrigger,
} from '@ui-sdk/react/dialog';
import './search-dialog.css';

export type SearchResult = {
  id: string;
  url: string;
  title: string;
  /** A snippet as HTML whose matches are wrapped in `<mark>`, as Pagefind returns it. */
  excerpt?: string;
  image?: string;
  /** Results group under this heading, in the order groups first appear. */
  group?: string;
};

/** Answers a query; an empty query warms the index and returns nothing. */
export type SearchSource = (query: string) => Promise<SearchResult[]>;

type Pagefind = {
  init?: () => Promise<void>;
  search: (query: string) => Promise<{
    results: { id: string; data: () => Promise<unknown> }[];
  } | null>;
};

type PagefindData = {
  url: string;
  excerpt?: string;
  meta?: Record<string, unknown>;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** Pagefind's data comes from a script loaded at runtime, so check it here. */
function parseData(value: unknown): PagefindData | null {
  if (!isRecord(value) || typeof value.url !== 'string') return null;
  return {
    url: value.url,
    ...(typeof value.excerpt === 'string' && { excerpt: value.excerpt }),
    ...(isRecord(value.meta) && { meta: value.meta }),
  };
}

/**
 * Searches the Pagefind index your build wrote under `bundlePath`. Pages
 * group by a `data-pagefind-meta` key (`group` by default), else "Pages".
 */
export function pagefindSource({
  bundlePath = '/pagefind/',
  limit = 12,
  groupMeta = 'group',
}: {
  bundlePath?: string;
  limit?: number;
  groupMeta?: string;
} = {}): SearchSource {
  let engine: Promise<Pagefind> | null = null;
  const load = () => {
    if (!engine) {
      // An absolute URL keeps bundlers from resolving the runtime script.
      const url = new URL(`${bundlePath}pagefind.js`, location.origin).href;
      engine = import(/* @vite-ignore */ /* webpackIgnore: true */ url).then(
        async (module: Pagefind) => {
          await module.init?.();
          return module;
        },
      );
      // A failed load is forgotten, so Retry starts over.
      engine.catch(() => {
        engine = null;
      });
    }
    return engine;
  };
  return async (query) => {
    const pagefind = await load();
    if (!query) return [];
    const search = await pagefind.search(query);
    const pages = await Promise.all(
      (search?.results ?? []).slice(0, limit).map(async (result) => {
        const data = parseData(await result.data());
        if (!data) return null;
        const meta = data.meta ?? {};
        const text = (key: string) =>
          typeof meta[key] === 'string' ? meta[key] : undefined;
        const page: SearchResult = {
          id: result.id,
          url: data.url,
          title: text('title') ?? data.url,
          group: text(groupMeta) ?? 'Pages',
        };
        if (data.excerpt) page.excerpt = data.excerpt;
        const image = text('image');
        if (image) page.image = image;
        return page;
      }),
    );
    return pages.filter((page) => page !== null);
  };
}

type SearchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; results: SearchResult[] };

type Answer = { term: string; attempt: number; results: SearchResult[] | null };

/** Debounced search that ignores answers a newer query has replaced. */
function useSearch(query: string, source: SearchSource, open: boolean) {
  const [answer, setAnswer] = useState<Answer>();
  const [attempt, setAttempt] = useState(0);
  const term = query.trim();
  useEffect(() => {
    if (!open) return;
    // An empty query warms the index as the dialog opens.
    if (!term) {
      source('').catch(() => {});
      return;
    }
    let current = true;
    const timer = setTimeout(() => {
      source(term).then(
        (results) => {
          if (current) setAnswer({ term, attempt, results });
        },
        () => {
          if (current) setAnswer({ term, attempt, results: null });
        },
      );
    }, 120);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [term, source, open, attempt]);
  let state: SearchState = { status: 'idle' };
  if (term) state = { status: 'loading' };
  if (term && answer?.term === term && answer.attempt === attempt)
    state = answer.results
      ? { status: 'ready', results: answer.results }
      : { status: 'error' };
  return { state, retry: () => setAttempt((value) => value + 1) };
}

const NO_RESULTS: SearchResult[] = [];

const KEY_SYMBOLS: Record<string, string> = { Shift: '⇧', Alt: '⌥' };

/**
 * One keycap per key of a formatted shortcut: `⌘⇧K` on Apple platforms,
 * `Ctrl+Shift+K` elsewhere, with Shift and Alt drawn as their symbols.
 */
function keysOf(text: string): string[] {
  if (!text) return [];
  if (text.includes('+') && text.length > 1)
    return text.split('+').map((key) => KEY_SYMBOLS[key] ?? key);
  const modifiers = /^[⌘⇧⌥⌃]*/.exec(text)?.[0] ?? '';
  const key = text.slice(modifiers.length);
  return [...modifiers, ...(key ? [key] : [])];
}

/**
 * A search button that opens a dialog, also with ⌘K or Ctrl+K. Results
 * group under headings; the arrow keys move through them and Enter opens
 * one. Searches your Pagefind index unless you pass another `source`.
 */
export function SearchDialog({
  source,
  label = 'Search',
  placeholder = 'Search the site…',
  description = 'Search every page on this site.',
  shortcut = 'mod+k',
  open: controlledOpen,
  onOpenChange,
}: {
  source?: SearchSource;
  /** The trigger's text and the dialog's title. */
  label?: string;
  placeholder?: string;
  description?: string;
  /** Opens the dialog from anywhere on the page. */
  shortcut?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [defaultSource] = useState(() => pagefindSource());
  const [ownOpen, setOwnOpen] = useState(false);
  const open = controlledOpen ?? ownOpen;
  const setOpen = (next: boolean) => {
    setOwnOpen(next);
    onOpenChange?.(next);
  };
  const input = useRef<HTMLInputElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const listId = useId();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const { state, retry } = useSearch(query, source ?? defaultSource, open);
  const results = state.status === 'ready' ? state.results : NO_RESULTS;
  const groups = new Map<string, SearchResult[]>();
  for (const result of results) {
    const group = result.group ?? 'Results';
    groups.set(group, [...(groups.get(group) ?? []), result]);
  }
  const ordered = [...groups.values()].flat();
  const active = ordered[Math.min(selected, ordered.length - 1)];

  const updateQuery = (value: string) => {
    setQuery(value);
    setSelected(0);
  };
  const optionId = (result: SearchResult) => `${listId}-${result.id}`;
  const keyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const next = Math.max(
        0,
        Math.min(
          ordered.length - 1,
          selected + (event.key === 'ArrowDown' ? 1 : -1),
        ),
      );
      setSelected(next);
      const target = ordered[next];
      if (target)
        document
          .getElementById(optionId(target))
          ?.scrollIntoView({ block: 'nearest' });
    }
    if (event.key === 'Enter' && active) {
      event.preventDefault();
      document.getElementById(optionId(active))?.click();
    }
  };

  let status = '';
  if (state.status === 'loading') status = 'Searching…';
  if (state.status === 'ready')
    status = `${ordered.length} ${ordered.length === 1 ? 'result' : 'results'}`;

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen) updateQuery('');
      }}
    >
      <DialogTrigger className="riff-search-trigger" shortcut={shortcut}>
        <SearchIcon />
        <span>{label}</span>
        <DialogShortcut className="riff-search-trigger-keys">
          {(shortcut) =>
            keysOf(shortcut.text).map((key) => <kbd key={key}>{key}</kbd>)
          }
        </DialogShortcut>
      </DialogTrigger>
      <DialogBackdrop className="riff-search-backdrop" />
      <DialogContent
        className="riff-search-panel"
        initialFocus={() => input.current}
      >
        <header className="riff-search-header">
          <DialogTitle className="riff-search-hidden">{label}</DialogTitle>
          <DialogDescription className="riff-search-hidden">
            {description}
          </DialogDescription>
          <div className="riff-search-field">
            <SearchIcon />
            <input
              ref={input}
              type="search"
              className="riff-search-input"
              role="combobox"
              aria-expanded={ordered.length > 0}
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={active ? optionId(active) : undefined}
              aria-label={label}
              placeholder={placeholder}
              value={query}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => updateQuery(event.target.value)}
              onKeyDown={keyDown}
            />
            <DialogClose className="riff-search-close" aria-label="Close">
              <kbd>esc</kbd>
            </DialogClose>
          </div>
        </header>
        <p className="riff-search-hidden" role="status">
          {status}
        </p>
        <div
          ref={scroller}
          className="riff-search-results"
          aria-busy={state.status === 'loading'}
        >
          {state.status === 'idle' && (
            <p className="riff-search-message">Type to search.</p>
          )}
          {state.status === 'loading' && (
            <p className="riff-search-message">Searching…</p>
          )}
          {state.status === 'error' && (
            <div className="riff-search-message" role="alert">
              <p>Search couldn’t load.</p>
              <button
                type="button"
                className="riff-search-retry"
                onClick={() => {
                  retry();
                  input.current?.focus();
                }}
              >
                Try again
              </button>
            </div>
          )}
          {state.status === 'ready' && !ordered.length && (
            <p className="riff-search-message">
              No results for “{query.trim()}”.
            </p>
          )}
          <div id={listId} role="listbox" aria-label="Results">
            {[...groups].map(([group, entries]) => (
              <div key={group} role="group" aria-label={group}>
                <p className="riff-search-group" aria-hidden="true">
                  {group}
                </p>
                {entries.map((result) => (
                  <a
                    key={result.id}
                    id={optionId(result)}
                    href={result.url}
                    role="option"
                    tabIndex={-1}
                    aria-selected={result === active}
                    className="riff-search-result"
                    onPointerMove={() => setSelected(ordered.indexOf(result))}
                    onClick={() => setOpen(false)}
                  >
                    {result.image && (
                      <img
                        className="riff-search-thumb"
                        src={result.image}
                        alt=""
                        loading="lazy"
                      />
                    )}
                    <span className="riff-search-text">
                      <span className="riff-search-title">{result.title}</span>
                      {result.excerpt && (
                        <span
                          className="riff-search-excerpt"
                          // Pagefind escapes page text and adds only <mark>.
                          // oxlint-disable-next-line react/no-danger
                          dangerouslySetInnerHTML={{ __html: result.excerpt }}
                        />
                      )}
                    </span>
                  </a>
                ))}
              </div>
            ))}
          </div>
        </div>
        <footer className="riff-search-footer" aria-hidden="true">
          <span>
            <kbd>↵</kbd> open
          </span>
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> move
          </span>
          <span>
            <kbd>esc</kbd> close
          </span>
          <span className="riff-search-count">{status}</span>
        </footer>
      </DialogContent>
    </Dialog>
  );
}

function SearchIcon() {
  return (
    <svg
      aria-hidden="true"
      className="riff-search-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

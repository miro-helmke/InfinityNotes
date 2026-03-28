import { Search } from 'lucide-react';

import { useI18n } from '@/lib/i18n';

type SearchResult = {
  id: string;
  subtitle: string;
  title: string;
  type: 'collection' | 'item';
};

interface CanvasSearchBarProps {
  onChange: (value: string) => void;
  onSelect: (result: SearchResult) => void;
  query: string;
  results: SearchResult[];
}

export const CanvasSearchBar = ({
  onChange,
  onSelect,
  query,
  results,
}: CanvasSearchBarProps) => {
  const { text } = useI18n();
  const showResults = query.trim().length > 0;

  return (
    <div className="absolute left-1/2 top-4 z-30 w-full max-w-[420px] -translate-x-1/2 px-4">
      <div className="rounded-[22px] border border-white/[0.08] bg-[#0f1319]/72 shadow-[0_18px_60px_-38px_rgba(0,0,0,0.95)] backdrop-blur-2xl">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={query}
            onChange={(event) => onChange(event.target.value)}
            placeholder={text.canvas.search.placeholder}
            className="sf-input h-11 w-full rounded-[22px] border-none bg-transparent pl-11 pr-4 text-sm shadow-none"
          />
        </label>

        {showResults ? (
          <div className="border-t border-white/[0.06] p-2">
            {results.length ? (
              <div className="space-y-1">
                {results.slice(0, 7).map((result) => (
                  <button
                    key={result.id}
                    type="button"
                    onClick={() => onSelect(result)}
                    className="flex w-full items-center justify-between rounded-[14px] px-3 py-2.5 text-left transition hover:bg-white/[0.05]"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm text-white">{result.title}</div>
                      <div className="truncate text-xs text-muted">{result.subtitle}</div>
                    </div>
                    <div className="ml-3 rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-1 text-[10px] uppercase tracking-[0.16em] text-muted">
                      {result.type}
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="px-3 py-3 text-sm text-muted">{text.canvas.search.noResults}</div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
};

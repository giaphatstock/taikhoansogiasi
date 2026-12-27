"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { memo, useEffect, useId, useRef, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { formatVND } from "@/lib/format";
import { ProductThumb } from "./product-thumb";

interface Result {
  slug: string;
  name: string;
  price: number;
  original: number;
  thumbnail_url?: string | null;
}

const SearchResultsPanel = memo(function SearchResultsPanel({
  id,
  open,
  loading,
  results,
  onSelect,
}: {
  id: string;
  open: boolean;
  loading: boolean;
  results: Result[];
  onSelect: () => void;
}) {
  return (
    <div
      id={id}
      role="listbox"
      aria-label="Gợi ý sản phẩm"
      aria-hidden={!open}
      inert={!open}
      className={`absolute left-0 right-0 top-full z-50 mt-2 origin-top overflow-hidden rounded-2xl border bg-card shadow-pop transition-[transform,opacity] duration-150 ${
        open ? "visible translate-y-0 opacity-100" : "pointer-events-none invisible -translate-y-1 opacity-0"
      }`}
    >
      {loading && results.length === 0 ? (
        <div className="space-y-2 p-3" role="status" aria-busy="true" aria-label="Đang tìm kiếm">
          <div className="skeleton h-10 rounded-lg" />
          <div className="skeleton h-10 rounded-lg" />
        </div>
      ) : results.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-muted-foreground">Không tìm thấy sản phẩm phù hợp</p>
      ) : (
        <ul className="max-h-96 overflow-y-auto py-1">
          {results.map((r) => (
            <li key={r.slug} role="option" aria-selected={false}>
              <Link
                href={`/san-pham/${r.slug}`}
                onClick={onSelect}
                className="flex items-center gap-3 px-3 py-2.5 hover:bg-brand-soft focus-visible:bg-brand-soft focus-visible:outline-none"
              >
                {r.thumbnail_url ? (
                  <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-card p-1 ring-1 ring-inset ring-border/70">
                    <ProductThumb
                      name={r.name}
                      seed={r.slug}
                      imageUrl={r.thumbnail_url}
                      fit="contain"
                      sizes="40px"
                      className="size-full"
                    />
                  </span>
                ) : (
                  <ProductThumb name={r.name} seed={r.slug} className="size-10 shrink-0 rounded-lg text-xs" />
                )}
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{r.name}</span>
                <span className="text-sm font-semibold text-brand tabular-nums">{formatVND(r.price)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
});

export function SearchBox({ className = "" }: { className?: string }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        const data = (await res.json()) as { results: Result[] };
        setResults(data.results);
        setOpen(true);
      } catch {
        /* aborted */
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const showList = open && query.trim().length > 0;

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (query.trim()) {
            setOpen(false);
            router.push(`/tim-kiem?q=${encodeURIComponent(query.trim())}`);
          }
        }}
        role="search"
      >
        <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input
          type="search"
          role="combobox"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!e.target.value.trim()) setResults([]);
          }}
          onFocus={() => setOpen(true)}
          placeholder="Tìm ChatGPT, Netflix, Canva..."
          aria-label="Tìm kiếm sản phẩm"
          aria-expanded={showList}
          aria-controls={listboxId}
          aria-autocomplete="list"
          className="h-11 w-full rounded-full border bg-muted/60 pl-11 pr-10 text-sm outline-none focus:border-brand focus:bg-card focus:ring-4 focus:ring-brand/10"
        />
        {loading && (
          <Loader2
            className="absolute right-4 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground"
            aria-hidden
          />
        )}
      </form>

      <SearchResultsPanel
        id={listboxId}
        open={showList}
        loading={loading}
        results={results}
        onSelect={() => setOpen(false)}
      />
    </div>
  );
}

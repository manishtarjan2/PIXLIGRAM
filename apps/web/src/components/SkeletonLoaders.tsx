import React, { useEffect, useRef } from 'react';

export function PortalSkeleton() {
  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6 animate-pulse">
      <div className="h-24 rounded-3xl bg-slate-900 border border-slate-800 p-6 flex items-center justify-between">
        <div className="space-y-2.5 w-2/3">
          <div className="h-3 w-28 rounded bg-slate-800" />
          <div className="h-6 w-64 max-w-full rounded-lg bg-slate-800" />
        </div>
        <div className="h-9 w-28 rounded-xl bg-slate-800 hidden sm:block" />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map(i => (
          <div key={i} className="h-24 rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2">
            <div className="h-3 w-20 rounded bg-slate-800" />
            <div className="h-6 w-16 rounded bg-slate-800" />
          </div>
        ))}
      </div>
      <MediaGridSkeleton count={8} />
    </div>
  );
}

export function SocialFeedSkeleton() {
  return (
    <div className="max-w-xl mx-auto space-y-5 animate-pulse">
      {/* Stories shimmer row */}
      <div className="flex items-center gap-3 overflow-hidden px-1 py-2">
        {[0, 1, 2, 3, 4, 5].map(i => (
          <div key={i} className="flex flex-col items-center gap-1.5 shrink-0">
            <div className="w-16 h-16 rounded-full bg-slate-800 ring-2 ring-slate-800" />
            <div className="h-2.5 w-12 rounded bg-slate-800" />
          </div>
        ))}
      </div>

      {/* 3 Feed post skeletons */}
      {[0, 1, 2].map(i => (
        <div key={i} className="rounded-3xl bg-slate-900 border border-slate-800 overflow-hidden shadow-xl">
          <div className="p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-slate-800" />
              <div className="space-y-1.5">
                <div className="h-3.5 w-28 rounded bg-slate-800" />
                <div className="h-2.5 w-20 rounded bg-slate-800" />
              </div>
            </div>
            <div className="h-6 w-16 rounded-lg bg-slate-800" />
          </div>
          <div className="aspect-[4/5] max-h-[420px] w-full bg-slate-950/80 border-y border-slate-800/60" />
          <div className="p-4 space-y-2.5">
            <div className="flex items-center gap-4">
              <div className="h-5 w-12 rounded bg-slate-800" />
              <div className="h-5 w-12 rounded bg-slate-800" />
              <div className="h-5 w-12 rounded bg-slate-800" />
            </div>
            <div className="h-3 w-3/4 rounded bg-slate-800" />
            <div className="h-3 w-1/2 rounded bg-slate-800" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function EventCardsSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
          <div className="flex justify-between">
            <div className="h-6 w-24 rounded-lg bg-slate-800" />
            <div className="h-6 w-20 rounded-lg bg-slate-800" />
          </div>
          <div className="flex items-center gap-3">
            <div className="w-16 h-20 rounded-xl bg-slate-800 shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-5 w-36 rounded bg-slate-800" />
              <div className="h-3 w-24 rounded bg-slate-800" />
              <div className="h-3 w-20 rounded bg-slate-800" />
            </div>
          </div>
          <div className="h-16 rounded-xl bg-slate-950 border border-slate-800 p-2.5 space-y-2">
            <div className="h-3 w-full rounded bg-slate-800" />
            <div className="h-1.5 w-full rounded bg-slate-800" />
          </div>
          <div className="h-8 rounded-xl bg-slate-800" />
        </div>
      ))}
    </div>
  );
}

export function MediaGridSkeleton({ count = 10 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4 animate-pulse">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-2xl overflow-hidden bg-slate-900 border border-slate-800">
          <div className="aspect-[4/3] bg-slate-800/70" />
          <div className="p-2.5 space-y-1.5">
            <div className="h-2.5 w-3/4 rounded bg-slate-800" />
            <div className="h-2 w-1/2 rounded bg-slate-800" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AdminDashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {[0, 1, 2, 3, 4, 5].map(i => (
          <div key={i} className="h-24 rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-2">
            <div className="h-3 w-28 rounded bg-slate-800" />
            <div className="h-7 w-24 rounded bg-slate-800" />
            <div className="h-2.5 w-36 rounded bg-slate-800" />
          </div>
        ))}
      </div>
      <div className="grid md:grid-cols-2 gap-6">
        {[0, 1].map(i => (
          <div key={i} className="h-52 rounded-3xl bg-slate-900 border border-slate-800 p-6 space-y-3">
            <div className="h-4 w-44 rounded bg-slate-800" />
            <div className="h-3 w-full rounded bg-slate-800" />
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="h-14 rounded-xl bg-slate-950 border border-slate-800" />
              <div className="h-14 rounded-xl bg-slate-950 border border-slate-800" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LazyLoadSentinel({
  hasMore,
  onLoadMore,
  label = 'Loading more items...'
}: {
  hasMore: boolean;
  onLoadMore: () => void;
  label?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!hasMore) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(e => e.isIntersecting)) {
          onLoadMore();
        }
      },
      { rootMargin: '320px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, onLoadMore]);

  if (!hasMore) return null;

  return (
    <div ref={ref} className="py-5 flex items-center justify-center">
      <button
        type="button"
        onClick={onLoadMore}
        className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-cyan-500/50 text-xs font-semibold text-slate-300 hover:text-white transition-colors"
      >
        {label}
      </button>
    </div>
  );
}

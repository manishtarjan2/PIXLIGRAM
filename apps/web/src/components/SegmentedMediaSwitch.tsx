import React, { useRef } from 'react';

export type MediaKind = 'all' | 'photo' | 'video';

interface SegmentedMediaSwitchProps {
  value: MediaKind;
  onChange: (next: MediaKind) => void;
  counts?: { all: number; photo: number; video: number };
  options?: readonly MediaKind[];
  compact?: boolean;
  videoLabel?: string;
}

export const SegmentedMediaSwitch: React.FC<SegmentedMediaSwitchProps> = ({
  value,
  onChange,
  counts,
  options = ['all', 'photo', 'video'],
  compact = false,
  videoLabel = '🎬 Videos'
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const pointerDownX = useRef<number | null>(null);

  const visibleOptions: readonly MediaKind[] = options.length > 0 ? options : ['all'];
  const activeIndex = Math.max(0, visibleOptions.indexOf(value));

  const pickByPointer = (clientX: number) => {
    const el = trackRef.current;
    if (!el || visibleOptions.length <= 1) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.min(0.9999, Math.max(0, (clientX - rect.left) / rect.width));
    const idx = Math.floor(ratio * visibleOptions.length);
    const chosen = visibleOptions[idx];
    if (chosen && chosen !== value) {
      onChange(chosen);
    }
  };

  return (
    <div
      ref={trackRef}
      onPointerDown={(e) => {
        pointerDownX.current = e.clientX;
      }}
      onPointerMove={(e) => {
        if (pointerDownX.current !== null && e.buttons === 1) {
          if (Math.abs(e.clientX - pointerDownX.current) > 8) {
            pickByPointer(e.clientX);
          }
        }
      }}
      onPointerUp={() => {
        pointerDownX.current = null;
      }}
      onPointerCancel={() => {
        pointerDownX.current = null;
      }}
      className="relative grid bg-slate-950 border border-slate-800 rounded-xl p-0.5 sm:p-1 overflow-hidden select-none flex-1 sm:flex-none sm:w-auto min-w-0"
      style={{ gridTemplateColumns: `repeat(${visibleOptions.length}, minmax(0, 1fr))` }}
    >
      {/* Sliding active background pill */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 sm:top-1 sm:bottom-1 sm:left-1 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-500 shadow-md shadow-cyan-500/25 transition-transform duration-300 ease-out"
        style={{
          width: `calc((100% - 4px) / ${visibleOptions.length})`,
          transform: `translateX(${activeIndex * 100}%)`
        }}
      />

      {visibleOptions.map((kind, idx) => {
        const isActive = kind === value;
        const count = counts ? counts[kind] : undefined;
        const label =
          kind === 'all'
            ? compact
              ? 'All'
              : 'All'
            : kind === 'photo'
            ? '📸 Photos'
            : videoLabel;

        return (
          <button
            key={kind}
            type="button"
            onClick={() => onChange(kind)}
            className={`relative z-10 px-1.5 sm:px-3.5 py-1.5 rounded-lg text-[10px] sm:text-xs font-semibold transition-colors duration-200 flex items-center justify-center gap-0.5 sm:gap-1 whitespace-nowrap ${
              idx > 0 && !isActive && visibleOptions[idx - 1] !== value
                ? 'border-l border-slate-800/80'
                : 'border-l border-transparent'
            } ${isActive ? 'text-slate-950 font-bold' : 'text-slate-300 hover:text-white'}`}
          >
            <span>{label}</span>
            {typeof count === 'number' && (
              <span className={`text-[9px] sm:text-[10px] font-mono ${isActive ? 'text-slate-900' : 'text-slate-500'}`}>
                ({count})
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

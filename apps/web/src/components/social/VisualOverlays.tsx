import React from 'react';
import { MapPin, Music } from 'lucide-react';
import { STORY_FONTS, StoryMentionTag, StoryMetaData } from './socialConstants';

export const VisualEffectsAndStickersLayer: React.FC<{
  effect?: string | null;
  stickers?: { id?: string; label: string; pos?: string }[] | null;
  editable?: boolean;
  onRemoveSticker?: (id: string) => void;
}> = ({ effect, stickers, editable = false, onRemoveSticker }) => {
  const eff = effect || 'none';
  const list = Array.isArray(stickers) ? stickers : [];
  if (eff === 'none' && list.length === 0) return null;

  const topStickers = list.filter(s => s.pos === 'top');
  const centerStickers = list.filter(s => s.pos === 'center');
  const bottomStickers = list.filter(s => !s.pos || s.pos === 'bottom');

  const renderStickerGroup = (items: { id?: string; label: string; pos?: string }[], posCls: string) => {
    if (items.length === 0) return null;
    return (
      <div className={`pointer-events-none absolute inset-x-3 z-20 flex flex-wrap items-center justify-center gap-1.5 ${posCls}`}>
        {items.map((st, idx) => {
          const isEmojiOnly = st.label.length <= 3 && !/[a-zA-Z0-9]/.test(st.label);
          return (
            <span
              key={st.id || `st_${idx}`}
              className={`${editable ? 'pointer-events-auto cursor-pointer hover:scale-105' : ''} inline-flex items-center gap-1 transition-transform ${isEmojiOnly
                ? 'text-2xl sm:text-3xl drop-shadow-[0_3px_10px_rgba(0,0,0,0.85)]'
                : 'px-2.5 py-1 rounded-full bg-black/75 backdrop-blur-md border border-white/25 text-white text-[11px] font-black tracking-wide shadow-lg'
                }`}
              onClick={e => {
                if (editable && onRemoveSticker && st.id) {
                  e.stopPropagation();
                  onRemoveSticker(st.id);
                }
              }}
              title={editable ? 'Tap to remove sticker' : undefined}
            >
              <span>{st.label}</span>
              {editable && (
                <span className="ml-0.5 w-3.5 h-3.5 rounded-full bg-rose-500 text-white text-[9px] flex items-center justify-center leading-none">×</span>
              )}
            </span>
          );
        })}
      </div>
    );
  };

  return (
    <>
      {eff === 'vignette' && (
        <div
          className="pointer-events-none absolute inset-0 z-10"
          style={{ background: 'radial-gradient(circle at center, transparent 48%, rgba(0,0,0,0.72) 100%)' }}
        />
      )}
      {eff === 'neon' && (
        <div
          className="pointer-events-none absolute inset-0 z-10 rounded-inherit"
          style={{ boxShadow: 'inset 0 0 22px rgba(34,211,238,0.65), inset 0 0 42px rgba(236,72,153,0.45)', border: '2px solid rgba(34,211,238,0.6)' }}
        />
      )}
      {eff === 'polaroid' && (
        <div
          className="pointer-events-none absolute inset-0 z-10"
          style={{ border: '10px solid rgba(255,255,255,0.92)', borderBottomWidth: '28px', boxShadow: 'inset 0 0 12px rgba(0,0,0,0.28)' }}
        />
      )}
      {eff === 'sparkle' && (
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          <span className="absolute top-5 left-6 text-xl animate-pulse drop-shadow-[0_0_8px_rgba(255,255,255,0.9)]">✨</span>
          <span className="absolute top-12 right-8 text-lg animate-pulse drop-shadow-[0_0_8px_rgba(251,191,36,0.9)]" style={{ animationDelay: '0.4s' }}>✦</span>
          <span className="absolute bottom-14 left-10 text-base animate-pulse drop-shadow-[0_0_8px_rgba(34,211,238,0.9)]" style={{ animationDelay: '0.8s' }}>✧</span>
          <span className="absolute bottom-10 right-6 text-xl animate-pulse drop-shadow-[0_0_8px_rgba(255,255,255,0.9)]" style={{ animationDelay: '0.2s' }}>✨</span>
        </div>
      )}
      {eff === 'bokeh' && (
        <div
          className="pointer-events-none absolute inset-0 z-10 mix-blend-screen opacity-75"
          style={{
            backgroundImage:
              'radial-gradient(circle at 18% 22%, rgba(251,191,36,0.45) 0 18px, transparent 22px), radial-gradient(circle at 82% 28%, rgba(34,211,238,0.42) 0 24px, transparent 30px), radial-gradient(circle at 26% 78%, rgba(236,72,153,0.38) 0 22px, transparent 28px), radial-gradient(circle at 76% 80%, rgba(250,204,21,0.4) 0 16px, transparent 20px)'
          }}
        />
      )}
      {eff === 'film-grain' && (
        <div
          className="pointer-events-none absolute inset-0 z-10"
          style={{
            background: 'linear-gradient(125deg, rgba(245,158,11,0.18) 0%, transparent 32%, transparent 72%, rgba(239,68,68,0.16) 100%)',
            boxShadow: 'inset 0 0 30px rgba(0,0,0,0.45)'
          }}
        />
      )}
      {eff === 'vhs' && (
        <div
          className="pointer-events-none absolute inset-0 z-10"
          style={{
            backgroundImage: 'repeating-linear-gradient(0deg, rgba(255,255,255,0.06) 0px, rgba(255,255,255,0.06) 1px, transparent 1px, transparent 3px)',
            boxShadow: 'inset 0 0 24px rgba(0,0,0,0.5)'
          }}
        >
          <span className="absolute top-3 right-3 px-2 py-0.5 rounded bg-black/70 text-[10px] font-mono font-bold text-rose-400 border border-rose-500/40">
            ● REC VHS
          </span>
        </div>
      )}
      {renderStickerGroup(topStickers, 'top-12')}
      {renderStickerGroup(centerStickers, 'top-1/2 -translate-y-1/2')}
      {renderStickerGroup(bottomStickers, 'bottom-12')}
    </>
  );
};

export const StoryOverlayLayer: React.FC<{
  meta?: StoryMetaData | null;
  compact?: boolean;
  onSelectMention?: (mention: StoryMentionTag) => void;
}> = ({ meta, compact = false, onSelectMention }) => {
  if (!meta) return null;
  const text = (meta.storyText || '').trim();
  const mentions = Array.isArray(meta.mentions) ? meta.mentions : [];
  const location = (meta.location || '').trim();
  const musicMood = (meta.musicMood || '').trim();
  if (!text && mentions.length === 0 && !location && !musicMood) return null;

  const fontCls = STORY_FONTS.find(f => f.id === meta.fontStyle)?.className || STORY_FONTS[0].className;
  const color = meta.textColor || '#ffffff';
  const bgMode = meta.textBg || 'pill';
  const isDarkInk = color.toLowerCase() === '#0f172a';
  const neonGlow = meta.fontStyle === 'neon' ? `0 0 14px ${color}, 0 2px 6px rgba(0,0,0,0.85)` : undefined;

  const textBoxCls =
    bgMode === 'pill'
      ? isDarkInk
        ? 'bg-white/95 px-3.5 py-1.5 rounded-2xl shadow-lg border border-black/10'
        : 'bg-black/65 backdrop-blur-md px-3.5 py-1.5 rounded-2xl shadow-lg border border-white/15'
      : bgMode === 'glass'
        ? 'bg-white/20 backdrop-blur-md px-3.5 py-1.5 rounded-2xl border border-white/30 shadow-lg'
        : 'px-2 py-1 [text-shadow:0_2px_12px_rgba(0,0,0,0.92)]';

  const posCls =
    meta.textPos === 'top'
      ? compact ? 'top-10 items-start' : 'top-20 items-start'
      : meta.textPos === 'bottom'
        ? compact ? 'bottom-16 items-end' : 'bottom-24 items-end'
        : 'inset-y-16 items-center';

  return (
    <>
      {text && (
        <div className={`absolute inset-x-3 ${posCls} flex justify-center pointer-events-none z-20`}>
          <div
            className={`${fontCls} ${textBoxCls} ${compact ? 'text-sm sm:text-base' : 'text-lg sm:text-xl'} text-center max-w-[88%] break-words leading-snug`}
            style={{ color, textShadow: neonGlow }}
          >
            {text}
          </div>
        </div>
      )}

      {(mentions.length > 0 || location || musicMood) && (
        <div
          className={`absolute ${compact ? 'bottom-2.5' : 'bottom-14'} inset-x-3 z-30 flex flex-wrap items-center justify-center gap-1.5 pointer-events-none`}
        >
          {musicMood && (
            <span className="px-2.5 py-1 rounded-full bg-black/75 backdrop-blur-md border border-fuchsia-400/40 text-[11px] font-bold text-fuchsia-200 inline-flex items-center gap-1 shadow-lg">
              <Music className="w-3 h-3 text-fuchsia-400" /> {musicMood}
            </span>
          )}
          {location && (
            <span className="px-2.5 py-1 rounded-full bg-white/95 text-slate-900 text-[11px] font-extrabold inline-flex items-center gap-1 shadow-lg">
              <MapPin className="w-3 h-3 text-rose-500" /> {location}
            </span>
          )}
          {mentions.map((mt, idx) => (
            <button
              key={`${mt.username}_${idx}`}
              type="button"
              onClick={e => {
                if (!onSelectMention) return;
                e.stopPropagation();
                onSelectMention(mt);
              }}
              className={`px-2.5 py-1 rounded-full bg-gradient-to-r from-amber-500/95 via-rose-500/95 to-fuchsia-600/95 text-white text-[11px] font-extrabold shadow-lg pointer-events-auto ${onSelectMention ? 'hover:scale-105 transition-transform cursor-pointer' : 'cursor-default'
                }`}
            >
              @{mt.username}
            </button>
          ))}
        </div>
      )}
    </>
  );
};

export type StoryLookId = 'natural' | 'warm' | 'cinema' | 'bw' | 'vivid' | 'vintage';
export type StoryFontId = 'classic' | 'serif' | 'neon' | 'script';
export type StoryTextBgId = 'pill' | 'glass' | 'clean';
export type StoryTextPosId = 'top' | 'center' | 'bottom';

export interface StoryMentionTag {
  profileKey?: string;
  username: string;
  displayName?: string;
}

export interface StoryMetaData {
  look?: StoryLookId;
  effect?: ComposerEffectId;
  stickers?: ComposerStickerItem[];
  storyText?: string;
  fontStyle?: StoryFontId;
  textColor?: string;
  textBg?: StoryTextBgId;
  textPos?: StoryTextPosId;
  mentions?: StoryMentionTag[];
  location?: string;
  musicMood?: string;
}

export const STORY_LOOK_FILTERS: { id: StoryLookId; label: string; filterCss: string }[] = [
  { id: 'natural', label: 'Natural', filterCss: 'none' },
  { id: 'warm', label: 'Warm', filterCss: 'sepia(0.24) saturate(1.28) contrast(1.06) brightness(1.03)' },
  { id: 'cinema', label: 'Cinema', filterCss: 'contrast(1.16) saturate(0.88) brightness(0.94)' },
  { id: 'bw', label: 'B&W', filterCss: 'grayscale(1) contrast(1.22)' },
  { id: 'vivid', label: 'Vivid', filterCss: 'saturate(1.42) contrast(1.1) brightness(1.04)' },
  { id: 'vintage', label: 'Vintage', filterCss: 'sepia(0.38) contrast(0.95) brightness(1.04) saturate(0.85)' }
];

export const STORY_FONTS: { id: StoryFontId; label: string; className: string }[] = [
  { id: 'classic', label: 'Classic', className: 'font-sans font-extrabold tracking-tight' },
  { id: 'serif', label: 'Serif', className: 'font-serif font-bold tracking-normal' },
  { id: 'neon', label: 'Neon', className: 'font-mono font-black tracking-wider uppercase' },
  { id: 'script', label: 'Script', className: 'font-serif italic font-semibold tracking-wide' }
];

export const STORY_TEXT_COLORS = ['#ffffff', '#fbbf24', '#fb7185', '#22d3ee', '#a855f7', '#4ade80', '#0f172a'];
export const STORY_MOOD_PRESETS = ['✨ Golden Hour', '💃 Sangeet Beats', '💍 Wedding Vibes', '🎧 Lo-Fi Chill', '🔥 Party Anthem'];

export type ComposerEffectId = 'none' | 'sparkle' | 'bokeh' | 'film-grain' | 'vhs' | 'polaroid' | 'neon' | 'vignette';

export interface ComposerStickerItem {
  id: string;
  label: string;
  pos: 'top' | 'center' | 'bottom';
}

export const BUILTIN_MUSIC_TRACKS: { id: string; title: string; subtitle: string; vibe: string }[] = [
  { id: 'golden-hour', title: 'Golden Hour Synth', subtitle: 'Pixligram Studio • 108 BPM', vibe: 'Dreamy' },
  { id: 'lofi-chill', title: 'Midnight Lo-Fi Beat', subtitle: 'Pixligram Chill • 85 BPM', vibe: 'Chill' },
  { id: 'party-bass', title: 'Club Pulse Drop', subtitle: 'Pixligram DJ • 124 BPM', vibe: 'Party' },
  { id: 'wedding-sangeet', title: 'Sangeet Celebration', subtitle: 'Pixligram Festive • 116 BPM', vibe: 'Wedding' },
  { id: 'acoustic-sunrise', title: 'Morning Breeze', subtitle: 'Pixligram Acoustic • 96 BPM', vibe: 'Calm' }
];

export const COMPOSER_EFFECTS: { id: ComposerEffectId; label: string; icon: string }[] = [
  { id: 'none', label: 'None', icon: '○' },
  { id: 'sparkle', label: 'Sparkle', icon: '✨' },
  { id: 'bokeh', label: 'Bokeh Glow', icon: '🪩' },
  { id: 'film-grain', label: '35mm Film', icon: '🎞️' },
  { id: 'vhs', label: 'Retro VHS', icon: '📼' },
  { id: 'polaroid', label: 'Studio Frame', icon: '🖼️' },
  { id: 'neon', label: 'Neon Rim', icon: '⚡' },
  { id: 'vignette', label: 'Spotlight', icon: '🎯' }
];

export const STICKER_BADGE_PRESETS = [
  '🔥 HOT FIT',
  'OOTD ✨',
  '💯 10/10',
  '💍 SANGEET NIGHT',
  '✨ GOLDEN HOUR',
  '📸 PIXLIGRAM',
  '🥂 CELEBRATE',
  '👑 VIP LOOK'
];

export const STICKER_EMOJI_PRESETS = ['❤️', '🔥', '✨', '😍', '👑', '🥂', '💃', '🎉', '💎', '🦋', '🌸', '💯'];

export type ProfileGridLayoutId =
  | 'grid-3'
  | 'portrait-3'
  | 'collage-hero'
  | 'collage-split'
  | 'collage-bento'
  | 'collage-masonry';

export const PROFILE_LAYOUT_PRESETS: { id: ProfileGridLayoutId; label: string; badge: string }[] = [
  { id: 'grid-3', label: '3-Col Square', badge: 'Grid' },
  { id: 'portrait-3', label: '4:5 Tall', badge: 'Grid' },
  { id: 'collage-hero', label: 'Hero Collage', badge: 'Collage' },
  { id: 'collage-split', label: 'Split Banner', badge: 'Collage' },
  { id: 'collage-bento', label: 'Bento Mosaic', badge: 'Collage' },
  { id: 'collage-masonry', label: 'Waterfall', badge: 'Collage' }
];

export type ProfileThemeId =
  | 'midnight'
  | 'pixligram'
  | 'aurora'
  | 'sunset'
  | 'royal'
  | 'sakura'
  | 'obsidian'
  | 'frost-light';

export const PROFILE_PAGE_THEMES: {
  id: ProfileThemeId;
  label: string;
  swatch: string;
  wrapperCls: string;
  cardCls: string;
  titleCls: string;
  subTextCls: string;
  statHoverCls: string;
  btnCls: string;
  isLight?: boolean;
}[] = [
  {
    id: 'midnight',
    label: 'Midnight',
    swatch: 'linear-gradient(135deg, #0f172a, #1e293b)',
    wrapperCls: '',
    cardCls: 'bg-slate-900 border-slate-800 shadow-2xl',
    titleCls: 'text-white',
    subTextCls: 'text-slate-300',
    statHoverCls: 'hover:bg-slate-950/60',
    btnCls: 'bg-slate-800 hover:bg-slate-700 text-white'
  },
  {
    id: 'pixligram',
    label: 'Pixligram Glow',
    swatch: 'linear-gradient(135deg, #22d3ee 0%, #6366f1 35%, #ec4899 70%, #f59e0b 100%)',
    wrapperCls: 'p-3 sm:p-4 rounded-[2rem] bg-gradient-to-br from-cyan-950/40 via-fuchsia-950/35 to-amber-950/30 border border-fuchsia-500/20',
    cardCls: 'bg-gradient-to-br from-slate-900/95 via-indigo-950/75 to-fuchsia-950/60 border-fuchsia-500/40 shadow-2xl shadow-fuchsia-950/40',
    titleCls: 'text-white',
    subTextCls: 'text-fuchsia-100/90',
    statHoverCls: 'hover:bg-white/10',
    btnCls: 'bg-slate-900/80 hover:bg-slate-800 text-white border border-fuchsia-500/30'
  },
  {
    id: 'aurora',
    label: 'Aurora Cyan',
    swatch: 'linear-gradient(135deg, #06b6d4 0%, #10b981 100%)',
    wrapperCls: 'p-3 sm:p-4 rounded-[2rem] bg-gradient-to-br from-cyan-950/45 via-slate-950 to-emerald-950/40 border border-cyan-500/20',
    cardCls: 'bg-gradient-to-br from-slate-900/95 via-cyan-950/70 to-emerald-950/55 border-cyan-500/40 shadow-2xl shadow-cyan-950/40',
    titleCls: 'text-white',
    subTextCls: 'text-cyan-100/90',
    statHoverCls: 'hover:bg-cyan-400/10',
    btnCls: 'bg-slate-900/80 hover:bg-slate-800 text-white border border-cyan-500/30'
  },
  {
    id: 'sunset',
    label: 'Sunset Rose',
    swatch: 'linear-gradient(135deg, #f59e0b 0%, #f43f5e 100%)',
    wrapperCls: 'p-3 sm:p-4 rounded-[2rem] bg-gradient-to-br from-amber-950/40 via-rose-950/40 to-slate-950 border border-rose-500/25',
    cardCls: 'bg-gradient-to-br from-slate-900/95 via-rose-950/70 to-amber-950/60 border-rose-400/40 shadow-2xl shadow-rose-950/40',
    titleCls: 'text-white',
    subTextCls: 'text-rose-100/90',
    statHoverCls: 'hover:bg-rose-400/10',
    btnCls: 'bg-slate-900/80 hover:bg-slate-800 text-white border border-rose-400/30'
  },
  {
    id: 'royal',
    label: 'Royal Gold',
    swatch: 'linear-gradient(135deg, #7c3aed 0%, #fbbf24 100%)',
    wrapperCls: 'p-3 sm:p-4 rounded-[2rem] bg-gradient-to-br from-violet-950/45 via-slate-950 to-amber-950/35 border border-amber-400/25',
    cardCls: 'bg-gradient-to-br from-violet-950/85 via-slate-900/95 to-amber-950/50 border-amber-400/40 shadow-2xl shadow-amber-950/30',
    titleCls: 'text-white',
    subTextCls: 'text-amber-100/90',
    statHoverCls: 'hover:bg-amber-400/10',
    btnCls: 'bg-slate-900/80 hover:bg-slate-800 text-amber-100 border border-amber-400/30'
  },
  {
    id: 'sakura',
    label: 'Sakura Velvet',
    swatch: 'linear-gradient(135deg, #ec4899 0%, #a855f7 100%)',
    wrapperCls: 'p-3 sm:p-4 rounded-[2rem] bg-gradient-to-br from-pink-950/45 via-slate-950 to-purple-950/45 border border-pink-500/25',
    cardCls: 'bg-gradient-to-br from-pink-950/75 via-slate-900/95 to-purple-950/70 border-pink-400/40 shadow-2xl shadow-pink-950/40',
    titleCls: 'text-white',
    subTextCls: 'text-pink-100/90',
    statHoverCls: 'hover:bg-pink-400/10',
    btnCls: 'bg-slate-900/80 hover:bg-slate-800 text-white border border-pink-400/30'
  },
  {
    id: 'obsidian',
    label: 'Obsidian Noir',
    swatch: 'linear-gradient(135deg, #000000 0%, #334155 100%)',
    wrapperCls: 'p-3 sm:p-4 rounded-[2rem] bg-black border border-white/15',
    cardCls: 'bg-black border-white/20 shadow-2xl',
    titleCls: 'text-white',
    subTextCls: 'text-slate-300',
    statHoverCls: 'hover:bg-white/10',
    btnCls: 'bg-neutral-900 hover:bg-neutral-800 text-white border border-white/15'
  },
  {
    id: 'frost-light',
    label: 'Light Pearl',
    swatch: 'linear-gradient(135deg, #ffffff 0%, #bae6fd 100%)',
    wrapperCls: 'p-3 sm:p-4 rounded-[2rem] bg-gradient-to-br from-slate-100 via-white to-cyan-50 border border-slate-200',
    cardCls: 'bg-white/95 border-slate-200 shadow-xl',
    titleCls: 'text-slate-900',
    subTextCls: 'text-slate-600',
    statHoverCls: 'hover:bg-slate-100',
    btnCls: 'bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-200',
    isLight: true
  }
];

export function getProfileGridContainerClass(layout: ProfileGridLayoutId, gap: 'spaced' | 'tight'): string {
  if (layout === 'collage-masonry') {
    return gap === 'tight'
      ? 'columns-2 sm:columns-3 gap-0.5 space-y-0.5'
      : 'columns-2 sm:columns-3 gap-1.5 sm:gap-2 space-y-1.5 sm:space-y-2';
  }
  const gapCls = gap === 'tight' ? 'gap-0.5' : 'gap-1.5 sm:gap-2';
  if (layout === 'collage-split') return `grid grid-cols-2 ${gapCls}`;
  if (layout === 'collage-bento') return `grid grid-cols-2 sm:grid-cols-4 grid-flow-dense ${gapCls}`;
  if (layout === 'collage-hero') return `grid grid-cols-3 grid-flow-dense ${gapCls}`;
  return `grid grid-cols-3 ${gapCls}`;
}

export function getProfileTileClass(layout: ProfileGridLayoutId, idx: number, gap: 'spaced' | 'tight'): string {
  const radiusCls = gap === 'tight' ? 'rounded-sm' : 'rounded-lg sm:rounded-xl';
  if (layout === 'portrait-3') return `aspect-[4/5] ${radiusCls}`;
  if (layout === 'collage-hero') {
    return `${idx % 7 === 0 ? 'col-span-2 row-span-2 aspect-square' : 'aspect-square'} ${radiusCls}`;
  }
  if (layout === 'collage-split') {
    return `${idx % 3 === 0 ? 'col-span-2 aspect-[16/9]' : 'aspect-square'} ${radiusCls}`;
  }
  if (layout === 'collage-bento') {
    if (idx % 5 === 0) return `col-span-2 row-span-2 aspect-square ${radiusCls}`;
    if (idx % 5 === 3) return `col-span-2 aspect-[2/1] ${radiusCls}`;
    return `aspect-square ${radiusCls}`;
  }
  if (layout === 'collage-masonry') {
    const ratio = idx % 3 === 0 ? 'aspect-[3/4]' : idx % 3 === 1 ? 'aspect-square' : 'aspect-[4/3]';
    return `w-full block break-inside-avoid ${ratio} ${radiusCls}`;
  }
  return `aspect-square ${radiusCls}`;
}

export function getStoryLookCss(look?: string): string {
  return STORY_LOOK_FILTERS.find(l => l.id === look)?.filterCss || 'none';
}

export const PING_EMOJI_GROUPS: { label: string; emojis: string[] }[] = [
  { label: 'Ping Vibes', emojis: ['⚡', '✨', '🔥', '🙌', '💯', '🤩', '😎', '🚀'] },
  { label: 'Love & Glow', emojis: ['❤️', '💖', '🫶', '😍', '🥰', '💕', '🤍', '💫'] },
  { label: 'Shots & Vybe', emojis: ['📸', '🎬', '🎥', '🌟', '🎞️', '🎉', '🥳', '🎂'] },
  { label: 'Quick Chat', emojis: ['👋', '😂', '👏', '👌', '🙏', '🤝', '💬', '☕'] }
];

export function generatePingEmojis(text: string, seed = 0): string[] {
  const q = text.toLowerCase();
  const pools: string[][] = [
    ['⚡', '✨', '🔥', '🙌'],
    ['📸', '🎬', '🌟', '💯'],
    ['🎉', '🥳', '❤️', '🚀'],
    ['👋', '😎', '🫶', '💫']
  ];
  if (/(love|heart|miss|cute|sweet|aww|couple|wedding|bride|groom|ring)/.test(q)) {
    return ['❤️', '💍', '🫶', '✨'];
  }
  if (/(cake|bday|birthday|party|congrats|celebrate|wish)/.test(q)) {
    return ['🎂', '🎉', '🥳', '🙌'];
  }
  if (/(photo|pic|shot|camera|reel|vybe|video|clip|wow|fire|sick|dope|cool)/.test(q)) {
    return ['📸', '🔥', '⚡', '💯'];
  }
  if (/(hi|hey|hello|yo|ping|sup|gm|gn|morning|night)/.test(q)) {
    return ['👋', '⚡', '✨', '😄'];
  }
  if (/(thank|thx|please|bro|friend|mate|boss|sir|mam)/.test(q)) {
    return ['🙏', '🤝', '🙌', '💙'];
  }
  return pools[Math.abs(seed) % pools.length];
}

export function getOrCreateLocalKey(storageKey: string, prefix: string): string {
  try {
    let existing = localStorage.getItem(storageKey);
    if (!existing) {
      existing = `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
      localStorage.setItem(storageKey, existing);
    }
    return existing;
  } catch {
    return `${prefix}_session`;
  }
}

export function formatTimeAgo(iso: string): string {
  if (!iso) return 'Just now';
  const raw = String(iso).trim();
  const normalized = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const ts = new Date(normalized).getTime();
  if (!Number.isFinite(ts)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 7 * 86400) return `${Math.floor(diffSec / 86400)}d ago`;
  const dt = new Date(ts);
  const sameYear = dt.getFullYear() === new Date().getFullYear();
  return dt.toLocaleDateString(undefined, sameYear
    ? { day: 'numeric', month: 'short' }
    : { day: 'numeric', month: 'short', year: 'numeric' });
}

import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft, ChevronRight, Heart, Loader2, RotateCcw,
  Send, Trash2, Volume2, VolumeX, X
} from 'lucide-react';
import { formatTimeAgo, getStoryLookCss } from './socialConstants';
import { StoryOverlayLayer } from './VisualOverlays';

interface MomentViewerModalProps {
  activeMomentGroup: any;
  activeMomentItem: any;
  momentViewerItemIndex: number;
  profilesList: any[];
  momentReplyText: string;
  sendingMomentReply: boolean;
  onClose: () => void;
  onOpenProfile: (profileKey: string, tab?: 'posts') => void;
  onSearchMention: (username: string) => void;
  onDeleteActiveMoment: (item: any) => void;
  onPrevMoment: () => void;
  onNextMoment: () => void;
  onAddMoment: () => void;
  onChangeReplyText: (text: string) => void;
  onSendMomentReply: (e: React.FormEvent, quickEmoji?: string) => void;
}

const PHOTO_STORY_MS = 6000;

export const MomentViewerModal: React.FC<MomentViewerModalProps> = ({
  activeMomentGroup,
  activeMomentItem,
  momentViewerItemIndex,
  profilesList,
  momentReplyText,
  sendingMomentReply,
  onClose,
  onOpenProfile,
  onSearchMention,
  onDeleteActiveMoment,
  onPrevMoment,
  onNextMoment,
  onAddMoment,
  onChangeReplyText,
  onSendMomentReply
}) => {
  const activeBarRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const onNextRef = useRef(onNextMoment);
  onNextRef.current = onNextMoment;

  const holdStateRef = useRef<{ downAt: number; startX: number; startY: number; pausedByHold: boolean }>({
    downAt: 0,
    startX: 0,
    startY: 0,
    pausedByHold: false
  });
  const photoTimerRef = useRef<{ elapsedMs: number; paused: boolean }>({ elapsedMs: 0, paused: false });

  const [muted, setMuted] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [videoError, setVideoError] = useState(false);

  // Reset per-story playback state smoothly when story changes
  useEffect(() => {
    if (!activeMomentItem) return;
    setIsPaused(false);
    setVideoError(false);
    setBuffering(activeMomentItem.type === 'video');
    photoTimerRef.current = { elapsedMs: 0, paused: false };
    if (activeBarRef.current) {
      activeBarRef.current.style.width = '0%';
    }
  }, [activeMomentItem?.id]);

  // Preload next photo or video story in the group/next group so tap-to-skip starts instantly
  const groupItems: any[] = activeMomentGroup?.items || [];
  const nextMomentItem = groupItems[momentViewerItemIndex + 1] || null;
  useEffect(() => {
    if (!nextMomentItem) return;
    if (nextMomentItem.type !== 'video') {
      const url = nextMomentItem.previewUrl || nextMomentItem.thumbnailUrl;
      if (url) {
        const img = new Image();
        img.src = url;
      }
    }
  }, [nextMomentItem?.id]);

  // 60fps DOM-only timer for photo stories (zero parent React re-renders)
  useEffect(() => {
    if (!activeMomentItem || activeMomentItem.type === 'video') return;
    let rafId = 0;
    let lastTick = performance.now();

    const step = (now: number) => {
      const dt = now - lastTick;
      lastTick = now;
      if (!photoTimerRef.current.paused) {
        photoTimerRef.current.elapsedMs += dt;
        const pct = Math.min(100, (photoTimerRef.current.elapsedMs / PHOTO_STORY_MS) * 100);
        if (activeBarRef.current) {
          activeBarRef.current.style.width = `${pct}%`;
        }
        if (pct >= 100) {
          onNextRef.current();
          return;
        }
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [activeMomentItem?.id, activeMomentItem?.type]);

  // Reliable video autoplay with silent fallback to muted if browser blocks unmuted
  useEffect(() => {
    if (!activeMomentItem || activeMomentItem.type !== 'video') return;
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = muted;
    const attempt = vid.play();
    if (attempt && typeof attempt.catch === 'function') {
      attempt.catch(() => {
        setMuted(true);
        if (videoRef.current) {
          videoRef.current.muted = true;
          videoRef.current.play().catch(() => { });
        }
      });
    }
  }, [activeMomentItem?.id]);

  // Keyboard shortcuts (Left/Right skip, Space pause, Esc close, M mute)
  useEffect(() => {
    if (!activeMomentItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        onNextMoment();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        onPrevMoment();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key.toLowerCase() === 'm' && activeMomentItem.type === 'video') {
        setMuted(prev => {
          const next = !prev;
          if (videoRef.current) videoRef.current.muted = next;
          return next;
        });
      } else if (e.key === ' ') {
        e.preventDefault();
        const nextPaused = !isPaused;
        setIsPaused(nextPaused);
        photoTimerRef.current.paused = nextPaused;
        if (videoRef.current) {
          if (nextPaused) videoRef.current.pause();
          else videoRef.current.play().catch(() => { });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeMomentItem, isPaused, onNextMoment, onPrevMoment, onClose]);

  if (!activeMomentGroup || !activeMomentItem) return null;

  const setStoryPaused = (paused: boolean) => {
    setIsPaused(paused);
    photoTimerRef.current.paused = paused;
    const vid = videoRef.current;
    if (vid) {
      if (paused && !vid.paused) vid.pause();
      else if (!paused && vid.paused) vid.play().catch(() => { });
    }
  };

  // Instagram Stories gesture: press-and-hold pauses, quick tap left 35% -> Prev, right 65% -> Next/Skip
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, a, input')) return;
    holdStateRef.current = {
      downAt: Date.now(),
      startX: e.clientX,
      startY: e.clientY,
      pausedByHold: true
    };
    setStoryPaused(true);
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = holdStateRef.current;
    if (!state.downAt) return;
    const elapsed = Date.now() - state.downAt;
    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    holdStateRef.current.downAt = 0;

    setStoryPaused(false);

    // Swipe left/right support on touch devices
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) onNextMoment();
      else onPrevMoment();
      return;
    }

    // Quick tap (<260ms without drag) skips prev/next story (works for BOTH photos & videos)
    if (elapsed < 260 && Math.hypot(dx, dy) < 16) {
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
      if (relX < 0.34) {
        onPrevMoment();
      } else {
        onNextMoment();
      }
    }
  };

  const handleStagePointerCancel = () => {
    if (holdStateRef.current.downAt) {
      holdStateRef.current.downAt = 0;
      setStoryPaused(false);
    }
  };

  return (
    <div data-keep-dark="true" className="fixed inset-0 z-50 bg-black/95 backdrop-blur-xl flex items-center justify-center sm:p-4">
      <div className="relative w-full h-full sm:h-[88vh] sm:max-w-md bg-slate-950 sm:rounded-3xl overflow-hidden flex flex-col border border-slate-800 shadow-2xl select-none">
        {/* Top Segmented Progress Bars & Creator Header */}
        <div className="absolute top-0 inset-x-0 z-30 p-3 space-y-2.5 bg-gradient-to-b from-black/85 via-black/45 to-transparent">
          <div className="flex items-center gap-1">
            {(activeMomentGroup.items || []).map((it: any, i: number) => (
              <div key={it.id} className="h-1 flex-1 rounded-full bg-white/25 overflow-hidden">
                {i < momentViewerItemIndex ? (
                  <div className="h-full bg-white w-full" />
                ) : i === momentViewerItemIndex ? (
                  <div
                    ref={activeBarRef}
                    className="h-full bg-white transition-none"
                    style={{ width: '0%' }}
                  />
                ) : (
                  <div className="h-full bg-white w-0" />
                )}
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenProfile(activeMomentItem.profileKey, 'posts');
              }}
              className="flex items-center gap-2.5 min-w-0 text-left"
            >
              <div className="w-8 h-8 rounded-full overflow-hidden bg-slate-800 border border-white/30 shrink-0 flex items-center justify-center text-xs font-bold text-white uppercase">
                {activeMomentGroup.author_avatar ? (
                  <img src={activeMomentGroup.author_avatar} alt={activeMomentItem.author_name} className="w-full h-full object-cover" />
                ) : (
                  String(activeMomentItem.author_name || 'PX').slice(0, 2)
                )}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                  <span className="truncate">{activeMomentItem.author_name}</span>
                  {(activeMomentGroup.items?.length || 0) > 1 && (
                    <span className="text-[10px] font-mono text-white/70">
                      {momentViewerItemIndex + 1}/{activeMomentGroup.items.length}
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-white/75">{formatTimeAgo(activeMomentItem.created_at)}</div>
              </div>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              {activeMomentItem.type === 'video' && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !muted;
                    setMuted(next);
                    if (videoRef.current) videoRef.current.muted = next;
                  }}
                  className="p-2 rounded-full bg-black/50 text-white hover:bg-black/80"
                  title={muted ? 'Unmute Story' : 'Mute Story'}
                >
                  {muted ? <VolumeX className="w-4 h-4 text-rose-300" /> : <Volume2 className="w-4 h-4 text-emerald-300" />}
                </button>
              )}
              {activeMomentItem.isOwn && (
                <button
                  type="button"
                  onClick={() => onDeleteActiveMoment(activeMomentItem)}
                  className="p-2 rounded-full bg-black/50 text-white hover:text-rose-400"
                  title="Delete Moment"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-full bg-black/50 text-white hover:bg-black/80"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Media Stage with Instagram Tap-to-Skip (Works for BOTH Photos & Videos) & Press-Hold Pause */}
        <div
          onPointerDown={handleStagePointerDown}
          onPointerUp={handleStagePointerUp}
          onPointerCancel={handleStagePointerCancel}
          className="relative flex-1 bg-black flex items-center justify-center overflow-hidden cursor-pointer touch-pan-y"
        >
          {activeMomentItem.type === 'video' ? (
            <video
              key={activeMomentItem.id}
              ref={videoRef}
              src={activeMomentItem.streamUrl}
              poster={activeMomentItem.previewUrl || activeMomentItem.thumbnailUrl || undefined}
              autoPlay
              playsInline
              muted={muted}
              preload="auto"
              onLoadStart={() => setBuffering(true)}
              onWaiting={() => setBuffering(true)}
              onCanPlay={() => setBuffering(false)}
              onPlaying={() => {
                setBuffering(false);
                setVideoError(false);
              }}
              onError={() => {
                setBuffering(false);
                setVideoError(true);
              }}
              onTimeUpdate={e => {
                const v = e.currentTarget;
                if (activeBarRef.current && v.duration > 0) {
                  activeBarRef.current.style.width = `${Math.min(100, (v.currentTime / v.duration) * 100)}%`;
                }
              }}
              onEnded={onNextMoment}
              style={{ filter: getStoryLookCss(activeMomentItem.storyMeta?.look) }}
              className="w-full h-full object-contain pointer-events-none"
            />
          ) : (
            <img
              key={activeMomentItem.id}
              src={activeMomentItem.previewUrl || activeMomentItem.thumbnailUrl}
              alt={activeMomentItem.caption || activeMomentItem.author_name}
              style={{ filter: getStoryLookCss(activeMomentItem.storyMeta?.look) }}
              className="w-full h-full object-contain pointer-events-none"
            />
          )}

          {/* Silent pre-buffer for the next video story so tapping Next plays instantaneously */}
          {nextMomentItem && nextMomentItem.type === 'video' && nextMomentItem.streamUrl && (
            <video
              key={`preload_${nextMomentItem.id}`}
              src={nextMomentItem.streamUrl}
              preload="auto"
              muted
              playsInline
              className="hidden"
            />
          )}

          <StoryOverlayLayer
            meta={activeMomentItem.storyMeta}
            onSelectMention={mt => {
              const found =
                mt.profileKey ||
                profilesList.find(
                  p => String(p.username || '').toLowerCase() === mt.username.toLowerCase()
                )?.profileKey;
              if (found) {
                onClose();
                onOpenProfile(found, 'posts');
              } else {
                onClose();
                onSearchMention(mt.username);
              }
            }}
          />

          {/* Buffering Spinner / Video Error Retry */}
          {videoError ? (
            <div className="absolute inset-0 z-25 flex items-center justify-center bg-black/60">
              <button
                type="button"
                onClick={() => {
                  setVideoError(false);
                  if (videoRef.current) {
                    videoRef.current.load();
                    videoRef.current.play().catch(() => { });
                  }
                }}
                className="px-4 py-2 rounded-full bg-black/85 border border-white/20 text-white text-xs font-bold inline-flex items-center gap-2 hover:bg-black"
              >
                <RotateCcw className="w-4 h-4 text-amber-400" /> Tap to Retry Story
              </button>
            </div>
          ) : buffering && !isPaused ? (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
              <div className="w-11 h-11 rounded-full bg-black/55 backdrop-blur-md border border-white/15 flex items-center justify-center text-white">
                <Loader2 className="w-5 h-5 animate-spin text-amber-400" />
              </div>
            </div>
          ) : null}

          {/* Subtle Desktop Prev / Next Navigation Buttons */}
          <button
            type="button"
            onClick={e => { e.stopPropagation(); onPrevMoment(); }}
            aria-label="Previous Story"
            className="hidden sm:flex absolute left-2 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-black/45 hover:bg-black/75 text-white/80 hover:text-white items-center justify-center backdrop-blur-sm border border-white/10 transition-all"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={e => { e.stopPropagation(); onNextMoment(); }}
            aria-label="Next Story"
            className="hidden sm:flex absolute right-2 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-black/45 hover:bg-black/75 text-white/80 hover:text-white items-center justify-center backdrop-blur-sm border border-white/10 transition-all"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          {activeMomentItem.caption && (
            <div className="absolute bottom-3 inset-x-4 z-30 px-3.5 py-2 rounded-2xl bg-black/65 backdrop-blur-md text-xs text-white text-center pointer-events-none">
              {activeMomentItem.caption}
            </div>
          )}
        </div>

        {/* Bottom Reply / Views Strip */}
        <div className="p-3 bg-slate-950 border-t border-slate-800">
          {activeMomentItem.isOwn ? (
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-semibold">
                👁️ {activeMomentItem.viewsCount || 0} {activeMomentItem.viewsCount === 1 ? 'view' : 'views'}
              </span>
              <button
                type="button"
                onClick={onAddMoment}
                className="px-3.5 py-1.5 rounded-full bg-cyan-500 text-slate-950 font-bold text-xs"
              >
                + Add Moment
              </button>
            </div>
          ) : (
            <form onSubmit={e => onSendMomentReply(e)} className="flex items-center gap-2">
              <input
                type="text"
                value={momentReplyText}
                onChange={e => onChangeReplyText(e.target.value)}
                placeholder={`Reply to ${activeMomentItem.author_name}...`}
                className="flex-1 px-4 py-2 rounded-full bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-fuchsia-500"
              />
              <button
                type="button"
                disabled={sendingMomentReply}
                onClick={e => onSendMomentReply(e as any, '❤️')}
                className="p-2 rounded-full bg-slate-900 border border-slate-700 text-rose-500 hover:scale-110 transition-transform"
                title="Send Heart"
              >
                <Heart className="w-4 h-4 fill-rose-500" />
              </button>
              <button
                type="submit"
                disabled={!momentReplyText.trim() || sendingMomentReply}
                className="p-2 rounded-full bg-cyan-500 text-slate-950 disabled:opacity-40"
                title="Send Reply"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

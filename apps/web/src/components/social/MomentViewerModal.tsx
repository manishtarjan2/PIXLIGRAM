import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft, ChevronRight, Heart, Loader2, Pause, Play,
  RotateCcw, Send, Trash2, Volume2, VolumeX, X
} from 'lucide-react';
import { formatTimeAgo, getStoryLookCss } from './socialConstants';
import { StoryOverlayLayer, VisualEffectsAndStickersLayer } from './VisualOverlays';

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
  onPrevGroup?: () => void;
  onNextGroup?: () => void;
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
  onPrevGroup,
  onNextGroup,
  onAddMoment,
  onChangeReplyText,
  onSendMomentReply
}) => {
  const activeBarRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const onNextRef = useRef(onNextMoment);
  onNextRef.current = onNextMoment;

  const holdStateRef = useRef<{
    downAt: number;
    startX: number;
    startY: number;
    wasPausedBeforeHold: boolean;
    holdTimer: number | null;
  }>({
    downAt: 0,
    startX: 0,
    startY: 0,
    wasPausedBeforeHold: false,
    holdTimer: null
  });
  const photoTimerRef = useRef<{ elapsedMs: number; paused: boolean }>({ elapsedMs: 0, paused: false });

  const [muted, setMuted] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isHoldingCleanView, setIsHoldingCleanView] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const autoRetryRef = useRef<{ itemId: string; count: number; timer: number | null }>({
    itemId: '',
    count: 0,
    timer: null
  });

  const groupItems: any[] = activeMomentGroup?.items || [];
  const nextMomentItem = groupItems[momentViewerItemIndex + 1] || null;

  const applyVideoPauseState = useCallback((paused: boolean) => {
    setIsPaused(paused);
    photoTimerRef.current.paused = paused;
    const vid = videoRef.current;
    if (vid) {
      if (paused && !vid.paused) vid.pause();
      else if (!paused && vid.paused) vid.play().catch(() => { });
    }
  }, []);

  // Reset auto-retry counter ONLY when switching to a different story item
  useEffect(() => {
    if (autoRetryRef.current.timer) {
      window.clearTimeout(autoRetryRef.current.timer);
      autoRetryRef.current.timer = null;
    }
    autoRetryRef.current = { itemId: String(activeMomentItem?.id || ''), count: 0, timer: null };
    return () => {
      if (autoRetryRef.current.timer) {
        window.clearTimeout(autoRetryRef.current.timer);
        autoRetryRef.current.timer = null;
      }
    };
  }, [activeMomentItem?.id]);

  // Reset per-story playback state smoothly when story item changes
  useEffect(() => {
    if (!activeMomentItem) return;
    if (holdStateRef.current.holdTimer) {
      window.clearTimeout(holdStateRef.current.holdTimer);
      holdStateRef.current.holdTimer = null;
    }
    holdStateRef.current.downAt = 0;
    setIsPaused(false);
    setIsHoldingCleanView(false);
    setVideoError(false);
    setImageError(false);
    setImageLoaded(activeMomentItem.type === 'video');
    setBuffering(activeMomentItem.type === 'video');
    photoTimerRef.current = { elapsedMs: 0, paused: false };
    if (activeBarRef.current) {
      activeBarRef.current.style.width = '0%';
    }
  }, [activeMomentItem?.id, retryNonce]);

  // Preload next photo or video story in the group so tap-to-skip starts instantaneously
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

  // 60fps smooth progress bar for Photo stories (starts only after photo renders!)
  useEffect(() => {
    if (!activeMomentItem || activeMomentItem.type === 'video') return;
    if (!imageLoaded || imageError) return;
    let rafId = 0;
    let lastTick = performance.now();

    const step = (now: number) => {
      const dt = Math.min(100, Math.max(0, now - lastTick));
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
  }, [activeMomentItem?.id, activeMomentItem?.type, imageLoaded, imageError]);

  // 60fps smooth progress bar sync for Video stories (no choppy 250ms onTimeUpdate jumps)
  useEffect(() => {
    if (!activeMomentItem || activeMomentItem.type !== 'video') return;
    let rafId = 0;

    const tickVideoProgress = () => {
      const vid = videoRef.current;
      if (vid && activeBarRef.current && Number.isFinite(vid.duration) && vid.duration > 0) {
        const pct = Math.min(100, Math.max(0, (vid.currentTime / vid.duration) * 100));
        activeBarRef.current.style.width = `${pct}%`;
      }
      rafId = requestAnimationFrame(tickVideoProgress);
    };

    rafId = requestAnimationFrame(tickVideoProgress);
    return () => cancelAnimationFrame(rafId);
  }, [activeMomentItem?.id, activeMomentItem?.type, retryNonce]);

  // Reliable video autoplay with silent fallback to muted if browser blocks unmuted autoplay
  useEffect(() => {
    if (!activeMomentItem || activeMomentItem.type !== 'video') return;
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = muted;
    vid.currentTime = 0;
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
  }, [activeMomentItem?.id, retryNonce]);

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
        applyVideoPauseState(!isPaused);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeMomentItem, isPaused, onNextMoment, onPrevMoment, onClose, applyVideoPauseState]);

  if (!activeMomentGroup || !activeMomentItem) return null;

  // Instagram Stories gestures:
  // - Press & hold pauses story and fades HUD overlays cleanly
  // - Quick tap (<260ms) Left 34% -> Prev Story, Right 66% -> Next Story
  // - Swipe Left/Right (>55px) -> Jump between Creator Story Groups
  // - Swipe Down (>90px) -> Close viewer
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, a, input, form')) return;
    if (holdStateRef.current.holdTimer) {
      window.clearTimeout(holdStateRef.current.holdTimer);
    }
    const wasPaused = isPaused;
    holdStateRef.current = {
      downAt: Date.now(),
      startX: e.clientX,
      startY: e.clientY,
      wasPausedBeforeHold: wasPaused,
      holdTimer: window.setTimeout(() => {
        setIsHoldingCleanView(true);
      }, 210)
    };
    applyVideoPauseState(true);
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = holdStateRef.current;
    if (!state.downAt) return;
    if (state.holdTimer) {
      window.clearTimeout(state.holdTimer);
      holdStateRef.current.holdTimer = null;
    }
    const elapsed = Date.now() - state.downAt;
    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    const wasPausedBefore = state.wasPausedBeforeHold;
    holdStateRef.current.downAt = 0;

    setIsHoldingCleanView(false);

    // Swipe down to close (like Instagram Stories)
    if (dy > 90 && Math.abs(dy) > Math.abs(dx) * 1.25) {
      onClose();
      return;
    }

    // Horizontal swipe switches Creator Story groups smoothly (or skips slide if no group handler)
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy)) {
      applyVideoPauseState(false);
      if (dx < 0) {
        if (onNextGroup) onNextGroup();
        else onNextMoment();
      } else {
        if (onPrevGroup) onPrevGroup();
        else onPrevMoment();
      }
      return;
    }

    // Quick tap (<260ms without drag) skips Prev / Next Story (and resumes if previously paused)
    if (elapsed < 260 && Math.hypot(dx, dy) < 16) {
      applyVideoPauseState(false);
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
      if (relX < 0.34) {
        onPrevMoment();
      } else {
        onNextMoment();
      }
      return;
    }

    // Released after holding >260ms -> resume unless user explicitly toggled Pause button beforehand
    applyVideoPauseState(wasPausedBefore);
  };

  const handleStagePointerCancel = () => {
    if (holdStateRef.current.holdTimer) {
      window.clearTimeout(holdStateRef.current.holdTimer);
      holdStateRef.current.holdTimer = null;
    }
    if (holdStateRef.current.downAt) {
      const wasPausedBefore = holdStateRef.current.wasPausedBeforeHold;
      holdStateRef.current.downAt = 0;
      setIsHoldingCleanView(false);
      applyVideoPauseState(wasPausedBefore);
    }
  };

  const streamSrc = retryNonce > 0
    ? `${activeMomentItem.streamUrl}${String(activeMomentItem.streamUrl).includes('?') ? '&' : '?'}r=${retryNonce}`
    : activeMomentItem.streamUrl;

  return (
    <div data-keep-dark="true" className="fixed inset-0 z-50 bg-black/95 backdrop-blur-xl flex items-center justify-center sm:p-4">
      <div className="relative w-full h-full sm:h-[min(88dvh,760px)] sm:max-h-[92dvh] sm:max-w-md bg-slate-950 sm:rounded-3xl overflow-hidden flex flex-col border border-slate-800 shadow-2xl select-none">
        {/* Top Segmented Progress Bars & Creator Header (fades cleanly during press-and-hold like Instagram) */}
        <div
          className={`absolute top-0 inset-x-0 z-30 p-3 space-y-2.5 bg-gradient-to-b from-black/85 via-black/45 to-transparent transition-opacity duration-150 ${
            isHoldingCleanView ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <div className="flex items-center gap-1">
            {groupItems.map((it: any, i: number) => (
              <div key={it.id} className="h-[3px] flex-1 rounded-full bg-white/25 overflow-hidden">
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
                  {groupItems.length > 1 && (
                    <span className="text-[10px] font-mono text-white/75">
                      {momentViewerItemIndex + 1}/{groupItems.length}
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-white/75 flex items-center gap-1.5">
                  <span>{formatTimeAgo(activeMomentItem.created_at)}</span>
                  {isPaused && <span className="px-1.5 py-0.5 rounded bg-white/15 text-[9px] font-bold text-white">Paused</span>}
                </div>
              </div>
            </button>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => applyVideoPauseState(!isPaused)}
                className="p-2 rounded-full bg-black/50 text-white hover:bg-black/80"
                title={isPaused ? 'Resume Story' : 'Pause Story'}
              >
                {isPaused ? <Play className="w-3.5 h-3.5 fill-white" /> : <Pause className="w-3.5 h-3.5" />}
              </button>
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

        {/* Media Stage with Instagram Tap-to-Skip, Press-Hold Pause, Swipe-Between-Creators & Swipe-Down Close */}
        <div
          onPointerDown={handleStagePointerDown}
          onPointerUp={handleStagePointerUp}
          onPointerCancel={handleStagePointerCancel}
          className="relative flex-1 min-h-0 bg-black flex items-center justify-center overflow-hidden cursor-pointer touch-none"
        >
          {activeMomentItem.type === 'video' ? (
            <video
              key={`${activeMomentItem.id}_${retryNonce}`}
              ref={videoRef}
              src={streamSrc}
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
                autoRetryRef.current.count = 0;
              }}
              onError={() => {
                const currId = String(activeMomentItem.id || '');
                if (autoRetryRef.current.itemId === currId && autoRetryRef.current.count < 2) {
                  autoRetryRef.current.count += 1;
                  setBuffering(true);
                  if (autoRetryRef.current.timer) window.clearTimeout(autoRetryRef.current.timer);
                  autoRetryRef.current.timer = window.setTimeout(() => {
                    setRetryNonce(n => n + 1);
                  }, 380);
                  return;
                }
                setBuffering(false);
                setVideoError(true);
              }}
              onEnded={onNextMoment}
              style={{ filter: getStoryLookCss(activeMomentItem.storyMeta?.look) }}
              className="w-full h-full object-contain pointer-events-none"
            />
          ) : (
            <img
              key={`${activeMomentItem.id}_${retryNonce}`}
              src={
                retryNonce > 0
                  ? `${activeMomentItem.previewUrl || activeMomentItem.thumbnailUrl}?r=${retryNonce}`
                  : activeMomentItem.previewUrl || activeMomentItem.thumbnailUrl
              }
              alt={activeMomentItem.caption || activeMomentItem.author_name}
              onLoad={() => {
                setImageLoaded(true);
                setImageError(false);
                setBuffering(false);
              }}
              onError={() => {
                setImageLoaded(false);
                setImageError(true);
                setBuffering(false);
              }}
              style={{ filter: getStoryLookCss(activeMomentItem.storyMeta?.look) }}
              className="w-full h-full object-contain pointer-events-none"
            />
          )}

          {/* Silent pre-buffer for the next story slide */}
          {nextMomentItem && nextMomentItem.type === 'video' && nextMomentItem.streamUrl && (
            <video
              key={`preload_${nextMomentItem.id}`}
              src={nextMomentItem.streamUrl}
              preload="metadata"
              muted
              playsInline
              className="hidden"
            />
          )}

          <VisualEffectsAndStickersLayer
            effect={activeMomentItem.storyMeta?.effect}
            stickers={activeMomentItem.storyMeta?.stickers}
          />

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

          {/* Tap to Unmute hint when browser blocked unmuted autoplay */}
          {activeMomentItem.type === 'video' && muted && !videoError && !isHoldingCleanView && (
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                setMuted(false);
                if (videoRef.current) videoRef.current.muted = false;
              }}
              className="absolute top-16 right-3 z-25 px-2.5 py-1 rounded-full bg-black/70 border border-white/20 text-[10px] font-bold text-white inline-flex items-center gap-1 hover:bg-black"
            >
              <VolumeX className="w-3 h-3 text-rose-300" /> Tap for sound
            </button>
          )}

          {/* Buffering Spinner / Media Retry */}
          {(videoError || imageError) ? (
            <div className="absolute inset-x-4 bottom-16 z-25 flex flex-col items-center gap-2 pointer-events-auto">
              <div className="px-4 py-2.5 rounded-2xl bg-black/85 backdrop-blur-md border border-white/20 text-center space-y-2 shadow-xl">
                <p className="text-[11px] text-slate-200 font-semibold">
                  {activeMomentItem.type === 'video' ? 'Could not stream story video' : 'Could not load story photo'}
                </p>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      setVideoError(false);
                      setImageError(false);
                      setRetryNonce(n => n + 1);
                    }}
                    className="px-3.5 py-1.5 rounded-full bg-amber-400 text-slate-950 text-[11px] font-bold inline-flex items-center gap-1.5 hover:brightness-110"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Retry
                  </button>
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      onNextMoment();
                    }}
                    className="px-3.5 py-1.5 rounded-full bg-slate-800 border border-slate-700 text-white text-[11px] font-bold hover:bg-slate-700"
                  >
                    Skip →
                  </button>
                </div>
              </div>
            </div>
          ) : ((activeMomentItem.type === 'video' && buffering && !isPaused) || (activeMomentItem.type !== 'video' && !imageLoaded)) ? (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
              <div className="w-11 h-11 rounded-full bg-black/55 backdrop-blur-md border border-white/15 flex items-center justify-center text-white">
                <Loader2 className="w-5 h-5 animate-spin text-amber-400" />
              </div>
            </div>
          ) : null}

          {/* Subtle Prev / Next Navigation Buttons */}
          <button
            type="button"
            onClick={e => { e.stopPropagation(); onPrevMoment(); }}
            aria-label="Previous Story"
            className={`hidden sm:flex absolute left-2 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-black/45 hover:bg-black/75 text-white/80 hover:text-white items-center justify-center backdrop-blur-sm border border-white/10 transition-opacity ${
              isHoldingCleanView ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={e => { e.stopPropagation(); onNextMoment(); }}
            aria-label="Next Story"
            className={`hidden sm:flex absolute right-2 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-black/45 hover:bg-black/75 text-white/80 hover:text-white items-center justify-center backdrop-blur-sm border border-white/10 transition-opacity ${
              isHoldingCleanView ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          {activeMomentItem.caption && !isHoldingCleanView && (
            <div className="absolute bottom-3 inset-x-4 z-30 px-3.5 py-2 rounded-2xl bg-black/65 backdrop-blur-md text-xs text-white text-center pointer-events-none">
              {activeMomentItem.caption}
            </div>
          )}
        </div>

        {/* Bottom Reply / Views Strip */}
        <div
          className={`p-3 bg-slate-950 border-t border-slate-800 transition-opacity duration-150 ${
            isHoldingCleanView ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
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

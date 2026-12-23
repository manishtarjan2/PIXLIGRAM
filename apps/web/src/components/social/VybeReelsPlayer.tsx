import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, Bookmark, ChevronDown, ChevronUp, Download,
  Heart, Loader2, MapPin, MessageCircle, MoreHorizontal, Music, Play, PlusSquare,
  RotateCcw, Send, Trash2, Volume2, VolumeX
} from 'lucide-react';
import { formatDuration } from '../../utils/mediaUpload';
import { VybeIcon, FusionIcon } from './SocialIcons';
import { getStoryLookCss, formatTimeAgo } from './socialConstants';
import { VisualEffectsAndStickersLayer } from './VisualOverlays';

interface VybeReelsPlayerProps {
  reels: any[];
  activeIndex: number;
  onChangeActiveIndex: (idx: number) => void;
  muted: boolean;
  onToggleMuted: () => void;
  myProfileKey: string;
  initialTargetPostId: string | null;
  onClearInitialTarget: () => void;
  canDeletePost: (post: any) => boolean;
  getMomentStatusForProfile: (profileKey: string) => { hasMoment: boolean };
  onBackToFeed: () => void;
  onCreateVybe: () => void;
  onOpenProfile: (profileKey: string, tab?: 'posts' | 'followers' | 'following') => void;
  onToggleLike: (post: any) => void;
  onToggleSave: (post: any) => void;
  onToggleFollow: (profileKey: string, authorName: string) => void;
  onOpenComments: (postId: string) => void;
  onOpenShareToFriends: (post: any) => void;
  onUseAudio: (post: any) => void;
  onDeletePost: (post: any) => void;
}

export const VybeReelsPlayer: React.FC<VybeReelsPlayerProps> = ({
  reels,
  activeIndex,
  onChangeActiveIndex,
  muted,
  onToggleMuted,
  myProfileKey,
  initialTargetPostId,
  onClearInitialTarget,
  canDeletePost,
  getMomentStatusForProfile,
  onBackToFeed,
  onCreateVybe,
  onOpenProfile,
  onToggleLike,
  onToggleSave,
  onToggleFollow,
  onOpenComments,
  onOpenShareToFriends,
  onUseAudio,
  onDeletePost
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const progressFillRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const lastTapRef = useRef<{ id: string; time: number }>({ id: '', time: 0 });
  const singleTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [pausedMap, setPausedMap] = useState<Record<string, boolean>>({});
  const [bufferingMap, setBufferingMap] = useState<Record<string, boolean>>({});
  const [errorMap, setErrorMap] = useState<Record<string, boolean>>({});
  const [retryNonceMap, setRetryNonceMap] = useState<Record<string, number>>({});
  const [expandedCaptionMap, setExpandedCaptionMap] = useState<Record<string, boolean>>({});
  const [openMenuPostId, setOpenMenuPostId] = useState<string | null>(null);
  const [doubleTapHeartId, setDoubleTapHeartId] = useState<string | null>(null);
  const [selectedQuality, setSelectedQuality] = useState<'Auto' | '1080p' | '720p' | '480p'>('Auto');
  const [adaptiveTierMap, setAdaptiveTierMap] = useState<Record<string, '1080p' | '720p' | '480p'>>({});
  const [activeReelReady, setActiveReelReady] = useState(false);
  const stallCountRef = useRef<Record<string, number>>({});
  const autoRetryCountRef = useRef<Record<string, number>>({});
  const autoRetryTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const resumeTimeRef = useRef<Record<string, number>>({});
  const prefetchedRangesRef = useRef<Set<string>>(new Set());
  const prevActiveIndexRef = useRef<number>(-1);
  const scrollSnapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      Object.values(autoRetryTimersRef.current).forEach(t => clearTimeout(t));
    };
  }, []);

  const pickNetworkTier = (post: any): '1080p' | '720p' | '480p' => {
    const conn = (navigator as any)?.connection;
    const avail: string[] = Array.isArray(post?.availableQualities) ? post.availableQualities : [];
    const has = (q: string) => avail.includes(q);
    if (conn?.saveData || conn?.effectiveType === '2g' || conn?.effectiveType === 'slow-2g') {
      return has('480p') ? '480p' : has('720p') ? '720p' : '1080p';
    }
    if (conn?.effectiveType === '3g' || (typeof conn?.downlink === 'number' && conn.downlink < 3.5)) {
      return has('720p') ? '720p' : has('480p') ? '480p' : '1080p';
    }
    return has('1080p') ? '1080p' : has('720p') ? '720p' : '480p';
  };

  const resolveStreamForPost = (post: any): { src: string; activeLabel: string } => {
    const urls: Record<string, string> = post?.streamUrlsByQuality || {};
    if (selectedQuality !== 'Auto') {
      return {
        src: urls[selectedQuality] || post.streamUrl,
        activeLabel: selectedQuality
      };
    }
    const tier = adaptiveTierMap[post.id] || pickNetworkTier(post);
    return {
      src: urls[tier] || urls.auto || post.streamUrl,
      activeLabel: tier
    };
  };

  const cycleQualityForPost = (post: any) => {
    const avail: string[] = Array.isArray(post?.availableQualities) && post.availableQualities.length > 0
      ? post.availableQualities
      : ['Auto', '1080p', '720p', '480p'];
    const order = avail.filter((q): q is 'Auto' | '1080p' | '720p' | '480p' =>
      q === 'Auto' || q === '1080p' || q === '720p' || q === '480p'
    );
    const list = order.length > 0 ? order : (['Auto', '1080p', '720p', '480p'] as const);
    const curIdx = list.indexOf(selectedQuality);
    const next = list[(curIdx + 1) % list.length];
    const vid = videoRefs.current[post.id];
    if (vid && vid.currentTime > 0.2) {
      resumeTimeRef.current[post.id] = vid.currentTime;
    }
    setSelectedQuality(next);
  };

  const safeActiveIndex = Math.max(0, Math.min(activeIndex, Math.max(0, reels.length - 1)));

  // Reset readiness flag when swiping to a new reel; fast 150ms fallback ensures pre-fetching starts immediately
  useEffect(() => {
    const active = reels[safeActiveIndex];
    const vid = active ? videoRefs.current[active.id] : null;
    if (vid && vid.readyState >= 2) {
      setActiveReelReady(true);
      return;
    }
    setActiveReelReady(false);
    const t = setTimeout(() => setActiveReelReady(true), 150);
    return () => clearTimeout(t);
  }, [safeActiveIndex, reels.length]);

  // Pre-buffer upcoming reels (N+1..N+3) & posters in advance so swiping plays instantly like Instagram
  useEffect(() => {
    if (!activeReelReady || reels.length === 0) return;
    const conn = (navigator as any)?.connection;
    if (conn?.saveData) return;

    const prefetchRange = (url: string | undefined, bytesEnd: number) => {
      if (!url) return;
      const cacheKey = `${url}::${bytesEnd}`;
      if (prefetchedRangesRef.current.has(cacheKey)) return;
      if (prefetchedRangesRef.current.size > 90) {
        const first = prefetchedRangesRef.current.values().next().value;
        if (first) prefetchedRangesRef.current.delete(first);
      }
      prefetchedRangesRef.current.add(cacheKey);
      fetch(url, { headers: { Range: `bytes=0-${bytesEnd}` } }).catch(() => { });
    };

    const preloadPoster = (post: any) => {
      const pUrl = post?.previewUrl || post?.thumbnailUrl;
      if (pUrl && !prefetchedRangesRef.current.has(`img::${pUrl}`)) {
        prefetchedRangesRef.current.add(`img::${pUrl}`);
        const img = new Image();
        img.decoding = 'async';
        img.src = pUrl;
      }
    };

    const next1 = reels[safeActiveIndex + 1];
    const next2 = reels[safeActiveIndex + 2];
    const next3 = reels[safeActiveIndex + 3];
    if (next1) {
      preloadPoster(next1);
      prefetchRange(resolveStreamForPost(next1).src, 3145727); // First ~3MB chunk into browser & CDN cache
    }
    const timer2 = setTimeout(() => {
      if (next2) {
        preloadPoster(next2);
        prefetchRange(resolveStreamForPost(next2).src, 1572863); // First ~1.5MB chunk for N+2
      }
      if (next3) {
        preloadPoster(next3);
        prefetchRange(resolveStreamForPost(next3).src, 524287); // Warm 512KB header + moov + keyframes for N+3
      }
    }, 100);

    return () => clearTimeout(timer2);
  }, [activeReelReady, safeActiveIndex, reels.length, selectedQuality]);

  // Scroll to initial deep-linked reel if opened from feed/profile/explore
  useEffect(() => {
    if (!initialTargetPostId || reels.length === 0) return;
    const idx = reels.findIndex(r => r.id === initialTargetPostId);
    if (idx < 0) return;
    onChangeActiveIndex(idx);
    setPausedMap(prev => ({ ...prev, [initialTargetPostId]: false }));
    const timer = setTimeout(() => {
      slideRefs.current[idx]?.scrollIntoView({ behavior: 'auto', block: 'start' });
      onClearInitialTarget();
    }, 40);
    return () => clearTimeout(timer);
  }, [initialTargetPostId, reels.length]);

  // Smooth IntersectionObserver + scroll-settle snap tracking so every swipe updates activeIndex reliably
  useEffect(() => {
    const root = containerRef.current;
    if (!root || reels.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        let bestIdx = -1;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio > bestRatio) {
            const idxAttr = entry.target.getAttribute('data-vybe-idx');
            const parsed = idxAttr ? parseInt(idxAttr, 10) : -1;
            if (!isNaN(parsed) && parsed >= 0) {
              bestRatio = entry.intersectionRatio;
              bestIdx = parsed;
            }
          }
        }
        if (bestIdx >= 0 && bestRatio >= 0.55) {
          onChangeActiveIndex(bestIdx);
        }
      },
      { root, threshold: [0.55, 0.75, 0.9] }
    );

    slideRefs.current.forEach((el, idx) => {
      if (el && idx < reels.length) observer.observe(el);
    });

    const handleScrollSettle = () => {
      if (scrollSnapTimerRef.current) clearTimeout(scrollSnapTimerRef.current);
      scrollSnapTimerRef.current = setTimeout(() => {
        const slideH = root.clientHeight;
        if (!slideH) return;
        const snappedIdx = Math.max(0, Math.min(reels.length - 1, Math.round(root.scrollTop / slideH)));
        onChangeActiveIndex(snappedIdx);
      }, 90);
    };
    root.addEventListener('scroll', handleScrollSettle, { passive: true });

    return () => {
      observer.disconnect();
      root.removeEventListener('scroll', handleScrollSettle);
      if (scrollSnapTimerRef.current) clearTimeout(scrollSnapTimerRef.current);
    };
  }, [reels.length, onChangeActiveIndex]);

  // Auto-unpause whenever the user scrolls to a new reel slide
  useEffect(() => {
    const activeReel = reels[safeActiveIndex];
    if (!activeReel) return;
    if (prevActiveIndexRef.current !== safeActiveIndex) {
      prevActiveIndexRef.current = safeActiveIndex;
      setPausedMap(prev => (prev[activeReel.id] ? { ...prev, [activeReel.id]: false } : prev));
    }
  }, [safeActiveIndex, reels]);

  const tryAutoPlayVideo = (vid: HTMLVideoElement | null, wantMuted: boolean) => {
    if (!vid) return;
    vid.muted = wantMuted;
    const playAttempt = vid.play();
    if (playAttempt && typeof playAttempt.catch === 'function') {
      playAttempt.catch((err: any) => {
        // Never poison pausedMap on AbortError/loading stall; only fall back to muted autoplay if audio policy blocked
        if (!vid.muted && (err?.name === 'NotAllowedError' || err?.name === 'SecurityError')) {
          vid.muted = true;
          vid.play().catch(() => { });
        }
      });
    }
  };

  // Play ONLY the active reel and cleanly pause all offscreen reels
  useEffect(() => {
    const activeReel = reels[safeActiveIndex];
    reels.forEach((post, idx) => {
      const vid = videoRefs.current[post.id];
      if (!vid) return;
      if (idx === safeActiveIndex) {
        vid.muted = muted;
        if (!pausedMap[post.id]) {
          tryAutoPlayVideo(vid, muted);
        } else if (!vid.paused) {
          vid.pause();
        }
      } else {
        if (!vid.paused) vid.pause();
        if (activeReel && post.id !== activeReel.id && vid.currentTime > 0 && Math.abs(idx - safeActiveIndex) > 1) {
          try { vid.currentTime = 0; } catch { }
        }
      }
    });
  }, [safeActiveIndex, reels, pausedMap, muted]);

  // Keyboard navigation on desktop (Up/Down arrows, Space play/pause, M mute)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const next = Math.min(reels.length - 1, safeActiveIndex + 1);
        slideRefs.current[next]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const prev = Math.max(0, safeActiveIndex - 1);
        slideRefs.current[prev]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (e.key === ' ') {
        e.preventDefault();
        const active = reels[safeActiveIndex];
        if (!active) return;
        const vid = videoRefs.current[active.id];
        if (!vid) return;
        if (vid.paused) {
          vid.play().catch(() => { });
          setPausedMap(p => ({ ...p, [active.id]: false }));
        } else {
          vid.pause();
          setPausedMap(p => ({ ...p, [active.id]: true }));
        }
      } else if (e.key.toLowerCase() === 'm') {
        onToggleMuted();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [safeActiveIndex, reels, onToggleMuted]);

  const togglePlayPause = (postId: string) => {
    const vid = videoRefs.current[postId];
    if (!vid) return;
    if (vid.paused) {
      vid.play().catch(() => { });
      setPausedMap(prev => ({ ...prev, [postId]: false }));
    } else {
      vid.pause();
      setPausedMap(prev => ({ ...prev, [postId]: true }));
    }
  };

  const handleStageTap = (post: any) => {
    const now = Date.now();
    if (lastTapRef.current.id === post.id && now - lastTapRef.current.time < 260) {
      if (singleTapTimerRef.current) {
        clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current = { id: '', time: 0 };
      if (!post.likedByMe) onToggleLike(post);
      setDoubleTapHeartId(post.id);
      setTimeout(() => setDoubleTapHeartId(curr => (curr === post.id ? null : curr)), 700);
      return;
    }
    lastTapRef.current = { id: post.id, time: now };
    if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
    singleTapTimerRef.current = setTimeout(() => {
      togglePlayPause(post.id);
      singleTapTimerRef.current = null;
    }, 220);
  };

  return (
    <div
      data-keep-dark="true"
      className="fixed inset-x-0 top-0 bottom-[58px] z-30 bg-black md:static md:inset-auto md:z-auto md:bg-transparent md:relative flex items-center justify-center md:gap-4"
    >
      <div
        ref={containerRef}
        className="w-full h-full md:max-w-[430px] md:h-[calc(100vh-28px)] overflow-y-scroll snap-y snap-mandatory no-scrollbar rounded-none md:rounded-3xl"
      >
        {reels.map((post, idx) => {
          const comments = post.comments || [];
          const isPaused = Boolean(pausedMap[post.id]);
          const isBuffering = Boolean(bufferingMap[post.id]) && idx === safeActiveIndex && !isPaused;
          const hasError = Boolean(errorMap[post.id]);
          const retryNonce = retryNonceMap[post.id] || 0;
          const shouldAttachMedia = idx >= safeActiveIndex - 1 && idx <= safeActiveIndex + 3;
          const preloadMode: 'auto' | 'metadata' | 'none' =
            idx === safeActiveIndex || idx === safeActiveIndex + 1
              ? 'auto'
              : idx === safeActiveIndex + 2 && activeReelReady
                ? 'auto'
                : idx === safeActiveIndex + 2 || idx === safeActiveIndex + 3 || idx === safeActiveIndex - 1
                  ? 'metadata'
                  : 'none';
          const filterCss = getStoryLookCss(post.visualMeta?.look);
          const vybeMoment = getMomentStatusForProfile(post.profileKey);
          const vybeRing = vybeMoment.hasMoment ? 'p-[2px] pixligram-ring' : 'p-[1.5px] bg-slate-700';
          const isCaptionExpanded = Boolean(expandedCaptionMap[post.id]);
          const streamInfo = resolveStreamForPost(post);

          return (
            <div
              key={post.id}
              data-vybe-idx={idx}
              ref={el => { slideRefs.current[idx] = el; }}
              style={{ contain: 'layout paint' }}
              className="w-full h-full snap-start snap-always flex items-center justify-center p-0 md:py-1"
            >
              <div className="relative w-full h-full md:max-w-[420px] rounded-none md:rounded-3xl bg-black border-0 md:border md:border-slate-800/90 shadow-2xl overflow-hidden select-none">
                {/* Video Stage (Tap = Play/Pause, Double-Tap = Like) */}
                {shouldAttachMedia ? (
                  <video
                    key={`${post.id}_${retryNonce}`}
                    ref={el => { videoRefs.current[post.id] = el; }}
                    src={retryNonce > 0 ? `${streamInfo.src}${streamInfo.src.includes('?') ? '&' : '?'}r=${retryNonce}` : streamInfo.src}
                    poster={post.previewUrl || post.thumbnailUrl || undefined}
                    autoPlay={idx === safeActiveIndex && !isPaused}
                    loop
                    playsInline
                    disablePictureInPicture
                    muted={muted}
                    preload={preloadMode}
                    style={filterCss !== 'none' ? { filter: filterCss } : undefined}
                    onLoadStart={() => {
                      setErrorMap(prev => (prev[post.id] ? { ...prev, [post.id]: false } : prev));
                      if (idx === safeActiveIndex) {
                        setBufferingMap(prev => ({ ...prev, [post.id]: true }));
                      }
                    }}
                    onLoadedData={e => {
                      if (idx === safeActiveIndex) setActiveReelReady(true);
                      setBufferingMap(prev => (prev[post.id] ? { ...prev, [post.id]: false } : prev));
                      if (idx === safeActiveIndex && !pausedMap[post.id] && e.currentTarget.paused) {
                        tryAutoPlayVideo(e.currentTarget, muted);
                      }
                    }}
                    onLoadedMetadata={e => {
                      const resumeAt = resumeTimeRef.current[post.id];
                      if (resumeAt && resumeAt > 0.2) {
                        try {
                          e.currentTarget.currentTime = resumeAt;
                        } catch { }
                        delete resumeTimeRef.current[post.id];
                        if (!pausedMap[post.id]) {
                          e.currentTarget.play().catch(() => { });
                        }
                      }
                    }}
                    onWaiting={() => {
                      setBufferingMap(prev => ({ ...prev, [post.id]: true }));
                      if (selectedQuality === 'Auto' && idx === safeActiveIndex) {
                        const stalls = (stallCountRef.current[post.id] || 0) + 1;
                        stallCountRef.current[post.id] = stalls;
                        if (stalls >= 3) {
                          stallCountRef.current[post.id] = 0;
                          const curTier = adaptiveTierMap[post.id] || pickNetworkTier(post);
                          const nextTier = curTier === '1080p' ? '720p' : curTier === '720p' ? '480p' : null;
                          if (nextTier && post?.streamUrlsByQuality?.[nextTier]) {
                            const vid = videoRefs.current[post.id];
                            if (vid && vid.currentTime > 0.2) resumeTimeRef.current[post.id] = vid.currentTime;
                            setAdaptiveTierMap(prev => ({ ...prev, [post.id]: nextTier }));
                          }
                        }
                      }
                    }}
                    onCanPlay={e => {
                      if (idx === safeActiveIndex) setActiveReelReady(true);
                      setBufferingMap(prev => (prev[post.id] ? { ...prev, [post.id]: false } : prev));
                      if (idx === safeActiveIndex && !pausedMap[post.id] && e.currentTarget.paused) {
                        tryAutoPlayVideo(e.currentTarget, muted);
                      }
                    }}
                    onCanPlayThrough={() => setBufferingMap(prev => (prev[post.id] ? { ...prev, [post.id]: false } : prev))}
                    onPlaying={() => {
                      if (idx === safeActiveIndex) setActiveReelReady(true);
                      autoRetryCountRef.current[post.id] = 0;
                      setBufferingMap(prev => (prev[post.id] ? { ...prev, [post.id]: false } : prev));
                      setErrorMap(prev => (prev[post.id] ? { ...prev, [post.id]: false } : prev));
                    }}
                    onError={() => {
                      const attempts = autoRetryCountRef.current[post.id] || 0;
                      if (attempts < 2) {
                        autoRetryCountRef.current[post.id] = attempts + 1;
                        setBufferingMap(prev => ({ ...prev, [post.id]: true }));
                        if (autoRetryTimersRef.current[post.id]) clearTimeout(autoRetryTimersRef.current[post.id]);
                        autoRetryTimersRef.current[post.id] = setTimeout(() => {
                          setRetryNonceMap(prev => ({ ...prev, [post.id]: (prev[post.id] || 0) + 1 }));
                        }, attempts === 0 ? 380 : 900);
                        return;
                      }
                      setBufferingMap(prev => ({ ...prev, [post.id]: false }));
                      setErrorMap(prev => ({ ...prev, [post.id]: true }));
                    }}
                    onTimeUpdate={e => {
                      const v = e.currentTarget;
                      const bar = progressFillRefs.current[post.id];
                      if (bar && v.duration > 0) {
                        bar.style.width = `${Math.min(100, (v.currentTime / v.duration) * 100)}%`;
                      }
                    }}
                    onClick={() => handleStageTap(post)}
                    className="w-full h-full object-cover cursor-pointer"
                  />
                ) : (
                  <img
                    src={post.previewUrl || post.thumbnailUrl || undefined}
                    alt={post.caption || post.author_name}
                    style={filterCss !== 'none' ? { filter: filterCss } : undefined}
                    className="w-full h-full object-cover"
                  />
                )}

                {/* Visual Effect & Stickers created in Vybe Composer */}
                <VisualEffectsAndStickersLayer
                  effect={post.visualMeta?.effect}
                  stickers={post.visualMeta?.stickers}
                />

                {/* Top Overlay: Back + Vybe Badge + Mute/Unmute + Create Reel */}
                <div className="absolute top-0 inset-x-0 p-3.5 bg-gradient-to-b from-black/75 via-black/25 to-transparent flex items-center justify-between gap-2 pointer-events-none z-20">
                  <div className="flex items-center gap-2 pointer-events-auto">
                    <button
                      type="button"
                      onClick={e => { e.stopPropagation(); onBackToFeed(); }}
                      className="p-2 rounded-full bg-black/65 border border-white/15 text-white hover:bg-black/80 transition-colors"
                      title="Back to Feed"
                      aria-label="Back to Feed"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/65 border border-white/10 text-[11px] font-extrabold text-amber-300">
                      <VybeIcon className="w-3.5 h-3.5" /> Vybe
                      {post.duration > 0 && (
                        <span className="text-[10px] font-mono text-white/75 ml-1">{formatDuration(post.duration)}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 pointer-events-auto">
                    <button
                      type="button"
                      onClick={e => { e.stopPropagation(); cycleQualityForPost(post); }}
                      className="px-2.5 py-1.5 rounded-full bg-black/65 border border-white/15 text-[10px] font-bold text-cyan-200 hover:bg-black/80 transition-colors"
                      title="Adaptive Streaming Quality (tap to switch Auto / 1080p / 720p / 480p)"
                    >
                      {selectedQuality === 'Auto' ? `Auto • ${streamInfo.activeLabel}` : selectedQuality}
                    </button>
                    <button
                      type="button"
                      onClick={e => { e.stopPropagation(); onToggleMuted(); }}
                      className="p-2 rounded-full bg-black/65 border border-white/15 text-white hover:bg-black/80 transition-colors"
                      title={muted ? 'Unmute Vybe' : 'Mute Vybe'}
                      aria-label={muted ? 'Unmute Vybe' : 'Mute Vybe'}
                    >
                      {muted ? <VolumeX className="w-4 h-4 text-rose-300" /> : <Volume2 className="w-4 h-4 text-emerald-300" />}
                    </button>
                    <button
                      type="button"
                      onClick={e => { e.stopPropagation(); onCreateVybe(); }}
                      className="p-2 rounded-full bg-amber-500 text-slate-950 hover:brightness-110 transition-all shadow"
                      title="Create Vybe Reel"
                    >
                      <PlusSquare className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Buffering Spinner / Network Error Retry */}
                {hasError ? (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/55 z-20">
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        autoRetryCountRef.current[post.id] = 0;
                        setErrorMap(prev => ({ ...prev, [post.id]: false }));
                        setBufferingMap(prev => ({ ...prev, [post.id]: true }));
                        setRetryNonceMap(prev => ({ ...prev, [post.id]: (prev[post.id] || 0) + 1 }));
                      }}
                      className="px-4 py-2 rounded-full bg-black/80 border border-white/20 text-white text-xs font-bold inline-flex items-center gap-2 hover:bg-black"
                    >
                      <RotateCcw className="w-4 h-4 text-amber-400" /> Tap to Retry Video
                    </button>
                  </div>
                ) : isBuffering ? (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10">
                    <div className="w-12 h-12 rounded-full bg-black/55 backdrop-blur-md border border-white/15 flex items-center justify-center text-white">
                      <Loader2 className="w-6 h-6 animate-spin text-amber-400" />
                    </div>
                  </div>
                ) : isPaused ? (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20 z-10">
                    <div className="w-14 h-14 rounded-full bg-black/65 backdrop-blur-md border border-white/20 flex items-center justify-center text-white">
                      <Play className="w-6 h-6 fill-white ml-0.5" />
                    </div>
                  </div>
                ) : null}

                {/* Double-Tap Heart Animation */}
                {doubleTapHeartId === post.id && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-20 animate-in zoom-in duration-150">
                    <Heart className="w-24 h-24 text-rose-500 fill-rose-500 drop-shadow-2xl" />
                  </div>
                )}

                {/* Right-Side Vertical Reels Action Rail (Like, Comment, Share to Friends, Save, Download, Delete) */}
                <div className="absolute right-2.5 bottom-14 flex flex-col items-center gap-3 z-20">
                  <button
                    type="button"
                    onClick={e => { e.stopPropagation(); onToggleLike(post); }}
                    className="flex flex-col items-center gap-0.5 group"
                  >
                    <div className="w-10 h-10 rounded-full bg-black/65 border border-white/15 flex items-center justify-center group-active:scale-125 transition-transform">
                      <Heart className={`w-5 h-5 ${post.likedByMe ? 'text-rose-500 fill-rose-500' : 'text-white'}`} />
                    </div>
                    <span className="text-[11px] font-bold text-white drop-shadow">{post.likes_count || 0}</span>
                  </button>

                  <button
                    type="button"
                    onClick={e => { e.stopPropagation(); onOpenComments(post.id); }}
                    className="flex flex-col items-center gap-0.5 group"
                  >
                    <div className="w-10 h-10 rounded-full bg-black/65 border border-white/15 flex items-center justify-center group-hover:border-cyan-400/60">
                      <MessageCircle className="w-5 h-5 text-white" />
                    </div>
                    <span className="text-[11px] font-bold text-white drop-shadow">{comments.length}</span>
                  </button>

                  <button
                    type="button"
                    onClick={e => { e.stopPropagation(); onOpenShareToFriends(post); }}
                    className="flex flex-col items-center gap-0.5 group"
                    title="Share to Friends"
                  >
                    <div className="w-10 h-10 rounded-full bg-black/65 border border-white/15 flex items-center justify-center text-white group-hover:border-cyan-400/60 group-active:scale-110 transition-transform">
                      <Send className="w-4 h-4 -rotate-12" />
                    </div>
                    <span className="text-[10px] font-semibold text-white/90 drop-shadow">Share</span>
                  </button>

                  <button
                    type="button"
                    onClick={e => { e.stopPropagation(); onToggleSave(post); }}
                    className="flex flex-col items-center gap-0.5 group"
                    title={post.savedByMe ? 'Saved' : 'Save Vybe'}
                  >
                    <div className="w-10 h-10 rounded-full bg-black/65 border border-white/15 flex items-center justify-center group-active:scale-110 transition-transform">
                      <Bookmark className={`w-5 h-5 ${post.savedByMe ? 'text-amber-400 fill-amber-400' : 'text-white'}`} />
                    </div>
                    <span className="text-[10px] font-semibold text-white/90 drop-shadow">
                      {post.savedByMe ? 'Saved' : (post.saves_count > 0 ? post.saves_count : 'Save')}
                    </span>
                  </button>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        setOpenMenuPostId(prev => (prev === post.id ? null : post.id));
                      }}
                      className="w-9 h-9 rounded-full bg-black/65 border border-white/15 flex items-center justify-center text-white hover:bg-black/85 transition-colors"
                      title="Vybe Options"
                      aria-label="Vybe Options"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                    {openMenuPostId === post.id && (
                      <>
                        <div className="fixed inset-0 z-30" onClick={e => { e.stopPropagation(); setOpenMenuPostId(null); }} />
                        <div
                          onClick={e => e.stopPropagation()}
                          className="absolute right-11 bottom-0 z-40 w-48 rounded-2xl bg-slate-950/95 backdrop-blur-xl border border-slate-800 shadow-2xl p-1.5 space-y-0.5 text-xs"
                        >
                          <button
                            type="button"
                            onClick={() => { setOpenMenuPostId(null); onToggleSave(post); }}
                            className="w-full px-3 py-2 rounded-xl text-left text-slate-200 hover:bg-slate-800/80 font-semibold flex items-center gap-2.5"
                          >
                            <Bookmark className={`w-3.5 h-3.5 text-amber-400 ${post.savedByMe ? 'fill-amber-400' : ''}`} />
                            {post.savedByMe ? 'Remove Saved' : 'Save Vybe'}
                          </button>
                          <button
                            type="button"
                            onClick={() => { setOpenMenuPostId(null); onOpenShareToFriends(post); }}
                            className="w-full px-3 py-2 rounded-xl text-left text-slate-200 hover:bg-slate-800/80 font-semibold flex items-center gap-2.5"
                          >
                            <Send className="w-3.5 h-3.5 text-emerald-400" />
                            Send in Ping
                          </button>
                          <button
                            type="button"
                            onClick={() => { setOpenMenuPostId(null); onUseAudio(post); }}
                            className="w-full px-3 py-2 rounded-xl text-left text-slate-200 hover:bg-slate-800/80 font-semibold flex items-center gap-2.5"
                          >
                            <Music className="w-3.5 h-3.5 text-fuchsia-400" />
                            Use Audio
                          </button>
                          <a
                            href={post.downloadUrl}
                            download
                            onClick={() => setOpenMenuPostId(null)}
                            className="w-full px-3 py-2 rounded-xl text-left text-slate-200 hover:bg-slate-800/80 font-semibold flex items-center gap-2.5"
                          >
                            <Download className="w-3.5 h-3.5 text-cyan-400" />
                            Download Reel
                          </a>
                          {canDeletePost(post) && (
                            <>
                              <div className="my-1 border-t border-slate-800/80" />
                              <button
                                type="button"
                                onClick={() => { setOpenMenuPostId(null); onDeletePost(post); }}
                                className="w-full px-3 py-2 rounded-xl text-left text-rose-400 hover:bg-rose-950/60 font-bold flex items-center gap-2.5"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete Vybe Reel
                              </button>
                            </>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Bottom-Left Creator, Follow & Caption Overlay */}
                <div className="absolute bottom-0 inset-x-0 px-4 pt-12 pb-4 bg-gradient-to-t from-black/90 via-black/55 to-transparent pr-16 space-y-2 pointer-events-none z-10">
                  <div className="flex items-center gap-2.5 pointer-events-auto flex-wrap">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(post.profileKey, 'posts')}
                      className="flex items-center gap-2 min-w-0"
                    >
                      <div className={`w-8 h-8 rounded-full shrink-0 ${vybeRing}`}>
                        <div className="w-full h-full rounded-full overflow-hidden bg-slate-950 flex items-center justify-center text-[10px] font-black text-white uppercase">
                          {post.author_avatar ? (
                            <img src={post.author_avatar} alt={post.author_name} className="w-full h-full object-cover" />
                          ) : (
                            String(post.author_name || 'PX').slice(0, 2)
                          )}
                        </div>
                      </div>
                      <span className="text-xs sm:text-sm font-extrabold text-white truncate drop-shadow">
                        {post.author_name}
                        {post.fusionPartners?.length > 0 && (
                          <span className="text-fuchsia-300 font-bold"> × {post.fusionPartners[0].displayName}</span>
                        )}
                      </span>
                    </button>
                    {post.fusionPartners?.length > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-cyan-500/25 to-fuchsia-500/25 border border-fuchsia-400/40 text-[10px] font-bold text-fuchsia-200 inline-flex items-center gap-1">
                        <FusionIcon className="w-3 h-3 text-cyan-300" /> Fusion
                      </span>
                    )}
                    {post.profileKey && post.profileKey !== myProfileKey && (
                      <button
                        type="button"
                        onClick={e => { e.stopPropagation(); onToggleFollow(post.profileKey, post.author_name); }}
                        className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold border transition-all shrink-0 ${post.isFollowingAuthor
                          ? 'bg-black/50 border-white/25 text-emerald-300'
                          : 'bg-white text-slate-950 border-white hover:bg-cyan-400 hover:border-cyan-400'
                          }`}
                      >
                        {post.isFollowingAuthor ? 'Following' : 'Follow'}
                      </button>
                    )}
                  </div>

                  {post.caption && (
                    <p
                      onClick={e => {
                        e.stopPropagation();
                        setExpandedCaptionMap(prev => ({ ...prev, [post.id]: !prev[post.id] }));
                      }}
                      className={`text-xs text-slate-100 leading-snug drop-shadow pointer-events-auto cursor-pointer ${isCaptionExpanded ? '' : 'line-clamp-2'}`}
                    >
                      {post.caption}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-300 pointer-events-auto">
                    <button
                      type="button"
                      onClick={e => { e.stopPropagation(); onUseAudio(post); }}
                      className="px-2.5 py-1 rounded-full bg-black/75 hover:bg-amber-400 hover:text-slate-950 backdrop-blur-md border border-amber-400/50 text-amber-200 font-bold inline-flex items-center gap-1.5 transition-colors shadow"
                      title="Use this video audio to create your own reel"
                    >
                      <Music className="w-3 h-3 animate-spin" style={{ animationDuration: '5s' }} />
                      <span className="truncate max-w-[165px]">{post.audio?.title || `Original Audio • ${post.author_name}`}</span>
                      <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-black text-[9px] uppercase">Use Audio</span>
                    </button>
                    {post.location && (
                      <span className="inline-flex items-center gap-0.5">
                        <MapPin className="w-3 h-3 text-rose-400" /> {post.location}
                      </span>
                    )}
                    <span className="text-slate-400">{formatTimeAgo(post.created_at)}</span>
                  </div>
                </div>

                {/* Scrubbable Live Progress Bar */}
                <div
                  onClick={e => {
                    e.stopPropagation();
                    const vid = videoRefs.current[post.id];
                    if (!vid || !vid.duration) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    vid.currentTime = ratio * vid.duration;
                    const bar = progressFillRefs.current[post.id];
                    if (bar) bar.style.width = `${ratio * 100}%`;
                  }}
                  className="absolute bottom-0 inset-x-0 h-2.5 flex items-end cursor-pointer z-20 group/seek"
                  title="Tap to seek"
                >
                  <div className="w-full h-[3px] group-hover/seek:h-[5px] transition-all bg-white/20">
                    <div
                      ref={el => { progressFillRefs.current[post.id] = el; }}
                      className="h-full bg-gradient-to-r from-amber-400 via-rose-500 to-fuchsia-500 transition-[width] duration-75"
                      style={{ width: '0%' }}
                    />
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Up/Down Vybe Navigation Chevrons */}
      {reels.length > 1 && (
        <div className="hidden md:flex flex-col gap-2 shrink-0">
          <button
            type="button"
            disabled={safeActiveIndex <= 0}
            onClick={() => {
              const target = Math.max(0, safeActiveIndex - 1);
              slideRefs.current[target]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className="w-10 h-10 rounded-full bg-slate-900 border border-slate-800 text-slate-200 hover:text-white hover:border-amber-400/50 disabled:opacity-30 flex items-center justify-center transition-all shadow-lg"
            title="Previous Vybe"
          >
            <ChevronUp className="w-5 h-5" />
          </button>
          <div className="text-[10px] text-center font-mono text-slate-400">
            {safeActiveIndex + 1}/{reels.length}
          </div>
          <button
            type="button"
            disabled={safeActiveIndex >= reels.length - 1}
            onClick={() => {
              const target = Math.min(reels.length - 1, safeActiveIndex + 1);
              slideRefs.current[target]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className="w-10 h-10 rounded-full bg-slate-900 border border-slate-800 text-slate-200 hover:text-white hover:border-amber-400/50 disabled:opacity-30 flex items-center justify-center transition-all shadow-lg"
            title="Next Vybe"
          >
            <ChevronDown className="w-5 h-5" />
          </button>
        </div>
      )}
    </div>
  );
};

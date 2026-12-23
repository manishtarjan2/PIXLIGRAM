import React, { useEffect, useRef } from 'react';
import { RefreshCw, ScanLine, Sparkles, User } from 'lucide-react';
import type { FaceNormBox, PersonCluster } from '../utils/faceMatcher';

interface FaceCropAvatarProps {
  src?: string | null;
  box?: FaceNormBox;
  alt: string;
  sizeClass?: string;
}

export const FaceCropAvatar: React.FC<FaceCropAvatarProps> = ({
  src,
  box,
  alt,
  sizeClass = 'w-12 h-12'
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !src || !box) return;
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled || !canvasRef.current) return;
      const ctx = canvasRef.current.getContext('2d');
      if (!ctx) return;
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      if (!iw || !ih) return;

      const [nx, ny, nw, nh] = box;
      // Square crop centered cleanly on the face box
      const cx = (nx + nw / 2) * iw;
      const cy = (ny + nh / 2) * ih;
      const side = Math.max(nw * iw, nh * ih, 20);
      const sx = Math.max(0, Math.min(iw - side, cx - side / 2));
      const sy = Math.max(0, Math.min(ih - side, cy - side / 2));
      const drawW = Math.min(side, iw - sx);
      const drawH = Math.min(side, ih - sy);

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, sx, sy, drawW, drawH, 0, 0, canvas.width, canvas.height);
    };
    img.src = src;
    return () => {
      cancelled = true;
    };
  }, [src, box?.[0], box?.[1], box?.[2], box?.[3]]);

  if (!src) {
    return (
      <div className={`${sizeClass} rounded-full bg-slate-800 flex items-center justify-center text-slate-400`}>
        <User className="w-5 h-5" />
      </div>
    );
  }

  if (box) {
    return (
      <canvas
        ref={canvasRef}
        width={96}
        height={96}
        aria-label={alt}
        className={`${sizeClass} rounded-full object-cover bg-slate-900`}
      />
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={`${sizeClass} rounded-full object-cover object-[50%_20%] bg-slate-900`}
    />
  );
};

interface PeopleClustersBarProps {
  clusters: PersonCluster[];
  totalPhotos: number;
  indexedCount: number;
  selectedClusterId: string | null;
  onSelectCluster: (clusterId: string | null) => void;
  getMediaThumbUrl: (mediaId: string) => string | null;
  indexing: boolean;
  progress?: { done: number; total: number } | null;
  onRunIndex: () => void;
  matchedMediaIdSet?: Set<string>;
  mySelfiePreviewUrl?: string | null;
  onOpenFindMyFace?: () => void;
  samePersonPrice?: number;
  otherPersonPrice?: number;
  isGuestPricingMode?: boolean;
}

export const PeopleClustersBar: React.FC<PeopleClustersBarProps> = ({
  clusters,
  totalPhotos,
  indexedCount,
  selectedClusterId,
  onSelectCluster,
  getMediaThumbUrl,
  indexing,
  progress,
  onRunIndex,
  matchedMediaIdSet,
  mySelfiePreviewUrl,
  onOpenFindMyFace,
  samePersonPrice = 3,
  otherPersonPrice = 50,
  isGuestPricingMode = false
}) => {
  const hasMatches = Boolean(matchedMediaIdSet && matchedMediaIdSet.size > 0);
  const unindexedCount = Math.max(0, totalPhotos - indexedCount);

  return (
    <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-900/95 border border-slate-800 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm font-bold text-white">People (Google Photos AI)</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-semibold">
                {indexedCount}/{totalPhotos} indexed
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              {isGuestPricingMode
                ? `Tap a face to browse, or verify your face to unlock your photos at ₹${samePersonPrice}/pic (others ₹${otherPersonPrice}/pic).`
                : 'Tap any face bubble to filter all solo and group photos of that person.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {unindexedCount > 0 && (
            <button
              type="button"
              disabled={indexing}
              onClick={onRunIndex}
              className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-60 border border-emerald-500/40 text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${indexing ? 'animate-spin' : ''}`} />
              <span>
                {indexing
                  ? `Grouping Faces ${progress?.done || 0}/${progress?.total || unindexedCount}...`
                  : clusters.length > 0
                    ? `Index ${unindexedCount} New`
                    : 'Scan & Group Faces'}
              </span>
            </button>
          )}
          {onOpenFindMyFace && (
            <button
              type="button"
              disabled={indexing}
              onClick={onOpenFindMyFace}
              className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 hover:brightness-110 disabled:opacity-60 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md shadow-cyan-500/20"
            >
              <ScanLine className="w-3.5 h-3.5" />
              <span>{hasMatches ? 'Rescan My Face' : `Find My Face (₹${samePersonPrice})`}</span>
            </button>
          )}
        </div>
      </div>

      {clusters.length > 0 && (
        <div className="flex items-start gap-3 overflow-x-auto no-scrollbar pt-1 pb-1">
          {/* All Photos Pill */}
          <button
            type="button"
            onClick={() => onSelectCluster(null)}
            className="flex flex-col items-center gap-1.5 shrink-0 group w-16"
          >
            <div
              className={`w-14 h-14 rounded-full border-2 flex items-center justify-center transition-all ${
                selectedClusterId === null
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300 shadow-lg shadow-cyan-500/20'
                  : 'border-slate-700 bg-slate-950 text-slate-400 group-hover:border-slate-500'
              }`}
            >
              <Sparkles className="w-5 h-5" />
            </div>
            <span className={`text-[11px] font-bold truncate max-w-full ${selectedClusterId === null ? 'text-cyan-300' : 'text-slate-300'}`}>
              All
            </span>
          </button>

          {/* Verified "You" Circle when guest scanned selfie */}
          {matchedMediaIdSet && matchedMediaIdSet.size > 0 && (
            <button
              type="button"
              onClick={() => onSelectCluster(selectedClusterId === '__ME__' ? null : '__ME__')}
              className="flex flex-col items-center gap-1.5 shrink-0 group w-16"
            >
              <div
                className={`relative p-0.5 rounded-full border-2 transition-all ${
                  selectedClusterId === '__ME__'
                    ? 'border-emerald-400 shadow-lg shadow-emerald-500/30 scale-105'
                    : 'border-emerald-500/60 group-hover:border-emerald-400'
                }`}
              >
                <FaceCropAvatar
                  src={mySelfiePreviewUrl || undefined}
                  alt="You"
                  sizeClass="w-13 h-13 w-[52px] h-[52px]"
                />
                <span className="absolute -bottom-1 -right-1 px-1.5 py-0.2 rounded-full bg-emerald-500 text-slate-950 text-[9px] font-black border border-slate-900">
                  {matchedMediaIdSet.size}
                </span>
              </div>
              <span className="text-[11px] font-extrabold text-emerald-300 truncate max-w-full">
                ✓ You • ₹{samePersonPrice}
              </span>
            </button>
          )}

          {/* Clustered Person Face Circles */}
          {clusters.slice(0, 24).map(cluster => {
            const thumb = getMediaThumbUrl(cluster.coverMediaId);
            const isActive = selectedClusterId === cluster.clusterId;
            const isMyCluster = Boolean(
              matchedMediaIdSet &&
              matchedMediaIdSet.size > 0 &&
              cluster.mediaIds.some(id => matchedMediaIdSet.has(id))
            );
            return (
              <button
                key={cluster.clusterId}
                type="button"
                onClick={() => onSelectCluster(isActive ? null : cluster.clusterId)}
                className="flex flex-col items-center gap-1.5 shrink-0 group w-16"
              >
                <div
                  className={`relative p-0.5 rounded-full border-2 transition-all ${
                    isActive
                      ? 'border-cyan-400 shadow-lg shadow-cyan-500/30 scale-105'
                      : isMyCluster
                        ? 'border-emerald-500/60 group-hover:border-emerald-400'
                        : 'border-slate-700 group-hover:border-slate-500'
                  }`}
                >
                  <FaceCropAvatar
                    src={thumb}
                    box={cluster.coverBox}
                    alt={cluster.label}
                    sizeClass="w-[52px] h-[52px]"
                  />
                  <span className="absolute -bottom-1 -right-1 px-1.5 py-0.2 rounded-full bg-slate-950 text-slate-200 text-[9px] font-bold border border-slate-700">
                    {cluster.photoCount}
                  </span>
                </div>
                <span className={`text-[11px] font-semibold truncate max-w-full ${isActive ? 'text-cyan-300' : 'text-slate-300'}`}>
                  {isMyCluster ? 'You' : cluster.label}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

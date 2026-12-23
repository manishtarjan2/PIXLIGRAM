import React, { useEffect, useRef, useState } from 'react';
import { Download, ChevronLeft, ChevronRight, Film, CreditCard, Lock, X, CheckCircle2 } from 'lucide-react';
import { formatDuration, formatFileSize } from '../utils/mediaUpload';
import { downloadMediaFile } from '../utils/mediaDownload';

interface MediaLightboxProps {
  items: any[];
  currentItem: any;
  onClose: () => void;
  onSelectItem: (item: any) => void;
  streamUrlFor: (item: any) => string;
  previewUrlFor: (item: any) => string;
  downloadUrlFor?: (item: any) => string | null;
  downloadLabel?: string;
  onPaidUnlock?: (item: any) => void;
  onDownloadError?: (msg: string) => void;
  canDownload?: boolean;
  purchasedIds?: string[];
  subtitle?: string;
}

export const MediaLightbox: React.FC<MediaLightboxProps> = ({
  items,
  currentItem,
  onClose,
  onSelectItem,
  streamUrlFor,
  previewUrlFor,
  downloadUrlFor,
  downloadLabel = 'Download Original',
  onPaidUnlock,
  onDownloadError,
  canDownload = true,
  purchasedIds = [],
  subtitle
}) => {
  const currentIndex = items.findIndex(i => i.id === currentItem.id);
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < items.length - 1;
  const dragStartX = useRef<number | null>(null);
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [videoError, setVideoError] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadPct, setDownloadPct] = useState<number | null>(null);
  const [downloadErr, setDownloadErr] = useState('');

  useEffect(() => {
    setVideoError(false);
    setDownloadErr('');
    setDownloadPct(null);
  }, [currentItem.id]);

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, video, a')) return;
    dragStartX.current = e.clientX;
    setDragOffsetX(0);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartX.current === null) return;
    setDragOffsetX(e.clientX - dragStartX.current);
  };

  const handleStagePointerEnd = () => {
    if (dragStartX.current === null) return;
    if (dragOffsetX <= -50 && hasNext) {
      onSelectItem(items[currentIndex + 1]);
    } else if (dragOffsetX >= 50 && hasPrev) {
      onSelectItem(items[currentIndex - 1]);
    }
    dragStartX.current = null;
    setDragOffsetX(0);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && hasPrev) onSelectItem(items[currentIndex - 1]);
      else if (e.key === 'ArrowRight' && hasNext) onSelectItem(items[currentIndex + 1]);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentIndex, hasPrev, hasNext, items, onClose, onSelectItem]);

  const filename = currentItem.original_filename || currentItem.name || 'Media File';
  const isVideo = currentItem.type === 'video';
  const isPurchased = purchasedIds.includes(currentItem.id);
  const dlUrl = downloadUrlFor ? downloadUrlFor(currentItem) : null;

  const handleDownloadClick = async () => {
    if (!dlUrl || downloading) return;
    setDownloading(true);
    setDownloadErr('');
    setDownloadPct(0);
    try {
      await downloadMediaFile(dlUrl, filename, {
        expectedSize: currentItem.size,
        onProgress: pct => setDownloadPct(pct)
      });
    } catch (err: any) {
      const msg = err?.message || 'Failed to download file. Please try again.';
      setDownloadErr(msg);
      onDownloadError?.(msg);
    } finally {
      setDownloading(false);
      setDownloadPct(null);
    }
  };

  return (
    <div
      data-keep-dark="true"
      className="fixed inset-0 z-50 bg-black/92 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="max-w-5xl w-full bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:px-6 border-b border-slate-800 flex items-center justify-between gap-4 bg-slate-950/60">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {isVideo && (
                <span className="px-2 py-0.5 rounded-md bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 text-[10px] font-bold uppercase flex items-center gap-1 shrink-0">
                  <Film className="w-3 h-3" /> Video
                </span>
              )}
              <h4 className="text-sm sm:text-base font-bold text-white truncate">{filename}</h4>
            </div>
            <p className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
              {currentItem.folder_name && (
                <span>Folder: <span className="text-cyan-400 font-semibold">{currentItem.folder_name}</span></span>
              )}
              {currentItem.size ? <span>• Orig: <strong className="text-slate-200">{formatFileSize(currentItem.size)}</strong></span> : null}
              {currentItem.previewSize && currentItem.size && currentItem.previewSize < currentItem.size ? (
                <span className="text-emerald-400 font-semibold">• Compressed Stream: {formatFileSize(currentItem.previewSize)}</span>
              ) : null}
              {currentItem.width && currentItem.height ? <span>• {currentItem.width}×{currentItem.height}</span> : null}
              {isVideo && currentItem.duration > 0 ? <span>• ⏱ {formatDuration(currentItem.duration)}</span> : null}
              {subtitle && <span className="text-slate-500">• {subtitle}</span>}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {currentIndex >= 0 && (
              <span className="hidden sm:inline-block text-xs text-slate-500 font-mono mr-1">
                {currentIndex + 1} / {items.length}
              </span>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
              title="Close (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Viewer Stage with Prev / Next arrows + Mouse & Touch Swipe Slide */}
        <div
          className="relative flex-1 bg-black/80 flex items-center justify-center p-3 sm:p-5 min-h-[260px] overflow-hidden select-none touch-pan-y cursor-grab active:cursor-grabbing"
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerEnd}
          onPointerCancel={handleStagePointerEnd}
        >
          {hasPrev && (
            <button
              onClick={() => onSelectItem(items[currentIndex - 1])}
              className="absolute left-3 z-10 p-2.5 rounded-full bg-slate-900/80 hover:bg-slate-800 border border-slate-700 text-white shadow-xl transition-all"
              title="Previous (Left Arrow)"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}

          {isVideo ? (
            videoError ? (
              <div className="max-w-md w-full p-6 rounded-2xl bg-slate-900 border border-slate-700 text-center space-y-3">
                <Film className="w-10 h-10 text-cyan-400 mx-auto" />
                <p className="text-sm font-bold text-white">Video preview could not be streamed in browser</p>
                <p className="text-xs text-slate-400">
                  This may be a large local studio video or a camera codec (such as HEVC/MOV) not supported by inline browser playback.
                </p>
                {canDownload && dlUrl && (
                  <button
                    type="button"
                    disabled={downloading}
                    onClick={handleDownloadClick}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs hover:brightness-110 disabled:opacity-60"
                  >
                    <Download className="w-4 h-4" />
                    {downloading ? `Downloading${downloadPct !== null ? ` (${downloadPct}%)` : '...'}` : 'Download Video File'}
                  </button>
                )}
              </div>
            ) : (
              <video
                key={currentItem.id}
                src={streamUrlFor(currentItem)}
                poster={currentItem.thumbnailUrl || currentItem.previewUrl || undefined}
                controls
                autoPlay
                playsInline
                preload="metadata"
                onError={() => setVideoError(true)}
                className="max-h-[64vh] max-w-full w-full rounded-xl bg-black shadow-2xl outline-none"
              />
            )
          ) : (
            <img
              key={currentItem.id}
              src={previewUrlFor(currentItem)}
              alt={filename}
              draggable={false}
              style={{ transform: dragOffsetX ? `translateX(${dragOffsetX * 0.35}px)` : undefined }}
              className="max-h-[64vh] max-w-full object-contain rounded-xl shadow-2xl transition-transform duration-75"
            />
          )}

          {hasNext && (
            <button
              onClick={() => onSelectItem(items[currentIndex + 1])}
              className="absolute right-3 z-10 p-2.5 rounded-full bg-slate-900/80 hover:bg-slate-800 border border-slate-700 text-white shadow-xl transition-all"
              title="Next (Right Arrow)"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Action Footer */}
        <div className="p-4 sm:px-6 bg-slate-950 border-t border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-400">
            {onPaidUnlock ? (
              canDownload ? (
                <span>
                  {isPurchased ? (
                    <span className="text-emerald-400 font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" /> Unlocked — Ready to save original {isVideo ? 'video' : 'photo'}
                    </span>
                  ) : (
                    <>Unlock full-quality original {isVideo ? 'video' : 'photo'} for <strong className="text-white">₹{currentItem.downloadPrice ?? 3}</strong></>
                  )}
                </span>
              ) : (
                <span className="text-amber-400 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" /> View-only invitation (Downloads disabled by host)
                </span>
              )
            ) : (
              <span>Master Access: Full-resolution {isVideo ? 'original video' : 'RAW/original capture'} ready to download</span>
            )}
          </div>

          <div className="flex flex-col items-end gap-1.5 w-full sm:w-auto">
            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              {dlUrl && (
                <button
                  type="button"
                  disabled={downloading}
                  onClick={handleDownloadClick}
                  className="px-5 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-bold hover:brightness-110 disabled:opacity-60 flex items-center gap-2 text-xs sm:text-sm shadow-lg shadow-cyan-500/20"
                >
                  <Download className="w-4 h-4" />
                  {downloading
                    ? `Downloading${downloadPct !== null ? ` (${downloadPct}%)` : '...'}`
                    : `${downloadLabel}${currentItem.size ? ` (${formatFileSize(currentItem.size)})` : ''}`}
                </button>
              )}
              {onPaidUnlock && canDownload && !dlUrl && (
                <button
                  onClick={() => onPaidUnlock(currentItem)}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-slate-950 font-black hover:brightness-110 shadow-lg shadow-emerald-500/20 flex items-center gap-2 text-xs sm:text-sm"
                >
                  <CreditCard className="w-4 h-4" /> Pay ₹{currentItem.downloadPrice ?? 3} & Instant Download
                </button>
              )}
            </div>
            {downloadErr && (
              <p className="text-[11px] text-rose-400 font-medium">{downloadErr}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

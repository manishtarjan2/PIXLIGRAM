// Client-side video thumbnail/poster extraction & real-time XHR upload queue

const VIDEO_EXTENSIONS = ['.mp4', '.mov', '.webm', '.mkv', '.m4v', '.avi', '.3gp', '.mpeg', '.mpg'];

export function isVideoFilename(name: string = '', mime: string = ''): boolean {
  if (mime && mime.toLowerCase().startsWith('video/')) return true;
  const lower = name.toLowerCase();
  return VIDEO_EXTENSIONS.some(ext => lower.endsWith(ext));
}

export function formatDuration(seconds?: number): string {
  if (!seconds || seconds <= 0 || !isFinite(seconds)) return '';
  const total = Math.round(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function isRemoteVercelHost(): boolean {
  if (typeof window === 'undefined') return false;
  return !['localhost', '127.0.0.1'].includes(window.location.hostname);
}

export async function compressImageForUpload(
  file: File,
  options: { maxEdge?: number; targetMaxBytes?: number; quality?: number; minQuality?: number } = {}
): Promise<File> {
  if (isVideoFilename(file.name, file.type)) return file;
  if (file.type === 'image/gif') return file;

  const maxEdge = options.maxEdge ?? 3840;
  const targetMaxBytes = options.targetMaxBytes ?? 3.1 * 1024 * 1024;
  const initialQuality = options.quality ?? 0.94;
  const minQuality = options.minQuality ?? 0.82;

  if (file.size <= targetMaxBytes) {
    return file;
  }

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';

  // Fast path: hardware-accelerated createImageBitmap + OffscreenCanvas
  if (typeof createImageBitmap === 'function' && typeof OffscreenCanvas !== 'undefined') {
    try {
      const bitmap = await createImageBitmap(file);
      const srcW = bitmap.width || 1920;
      const srcH = bitmap.height || 1080;
      const scale = Math.min(1, maxEdge / Math.max(srcW, srcH));
      const dstW = Math.max(1, Math.round(srcW * scale));
      const dstH = Math.max(1, Math.round(srcH * scale));

      const canvas = new OffscreenCanvas(dstW, dstH);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0, dstW, dstH);
        bitmap.close();

        let q = initialQuality;
        let outBlob = await canvas.convertToBlob({ type: 'image/jpeg', quality: q });
        while (outBlob.size > targetMaxBytes && q > minQuality) {
          q = Number(Math.max(minQuality, q - 0.06).toFixed(2));
          outBlob = await canvas.convertToBlob({ type: 'image/jpeg', quality: q });
          if (q <= minQuality) break;
        }
        if (outBlob && outBlob.size < file.size) {
          return new File([outBlob], `${baseName}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
        }
        return file;
      }
      bitmap.close();
    } catch {
      // Fall through to HTMLImageElement fallback
    }
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = async () => {
      try {
        const srcW = img.naturalWidth || img.width || 1920;
        const srcH = img.naturalHeight || img.height || 1080;
        const scale = Math.min(1, maxEdge / Math.max(srcW, srcH));
        const dstW = Math.max(1, Math.round(srcW * scale));
        const dstH = Math.max(1, Math.round(srcH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = dstW;
        canvas.height = dstH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          return resolve(file);
        }
        ctx.drawImage(img, 0, 0, dstW, dstH);

        const toJpegBlob = (q: number) =>
          new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', q));

        let q = initialQuality;
        let outBlob = await toJpegBlob(q);
        while (outBlob && outBlob.size > targetMaxBytes && q > minQuality) {
          q = Number(Math.max(minQuality, q - 0.06).toFixed(2));
          outBlob = await toJpegBlob(q);
          if (q <= minQuality) break;
        }

        URL.revokeObjectURL(objectUrl);
        if (!outBlob || outBlob.size >= file.size) {
          return resolve(file);
        }
        resolve(new File([outBlob], `${baseName}.jpg`, { type: 'image/jpeg', lastModified: Date.now() }));
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export interface VideoMetaResult {
  width: number;
  height: number;
  duration: number;
  posterBlob: Blob | null;
}

export function extractVideoMetadataAndPoster(file: File): Promise<VideoMetaResult> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    let finished = false;
    const cleanup = (result: VideoMetaResult) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      URL.revokeObjectURL(objectUrl);
      video.removeAttribute('src');
      video.load();
      resolve(result);
    };

    // Never hang on unsupported codecs (e.g. HEVC MOV in Chrome)
    const timer = setTimeout(() => {
      cleanup({
        width: video.videoWidth || 1920,
        height: video.videoHeight || 1080,
        duration: isFinite(video.duration) ? video.duration : 0,
        posterBlob: null
      });
    }, 4000);

    video.onloadedmetadata = () => {
      const targetTime = isFinite(video.duration) && video.duration > 0
        ? Math.min(1.0, Math.max(0.1, video.duration * 0.15))
        : 0.1;
      try {
        video.currentTime = targetTime;
      } catch {
        cleanup({
          width: video.videoWidth || 1920,
          height: video.videoHeight || 1080,
          duration: isFinite(video.duration) ? video.duration : 0,
          posterBlob: null
        });
      }
    };

    video.onseeked = () => {
      try {
        const vw = video.videoWidth || 1280;
        const vh = video.videoHeight || 720;
        const scale = Math.min(1, 960 / vw);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(vw * scale));
        canvas.height = Math.max(1, Math.round(vh * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          cleanup({ width: vw, height: vh, duration: isFinite(video.duration) ? video.duration : 0, posterBlob: null });
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            cleanup({
              width: vw,
              height: vh,
              duration: isFinite(video.duration) ? video.duration : 0,
              posterBlob: blob
            });
          },
          'image/jpeg',
          0.84
        );
      } catch {
        cleanup({
          width: video.videoWidth || 1920,
          height: video.videoHeight || 1080,
          duration: isFinite(video.duration) ? video.duration : 0,
          posterBlob: null
        });
      }
    };

    video.onerror = () => {
      cleanup({ width: 1920, height: 1080, duration: 0, posterBlob: null });
    };

    video.src = objectUrl;
  });
}

export interface UploadProgressState {
  percent: number;
  loadedBytes: number;
  totalBytes: number;
  speedMBps: number;
  currentFileLabel: string;
  completedFiles: number;
  totalFiles: number;
  skippedFiles?: number;
  phase: 'preparing' | 'compressing' | 'uploading' | 'processing';
}

function pickSupportedRecorderMime(): { mimeType: string; ext: string } | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    { mimeType: 'video/mp4;codecs=avc1.640028,mp4a.40.2', ext: '.mp4' },
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: '.mp4' },
    { mimeType: 'video/mp4', ext: '.mp4' },
    { mimeType: 'video/mp4;codecs=hvc1.1.6.L93.B0,mp4a.40.2', ext: '.mp4' },
    { mimeType: 'video/mp4;codecs=hev1.1.6.L93.B0,mp4a.40.2', ext: '.mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', ext: '.webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: '.webm' },
    { mimeType: 'video/webm', ext: '.webm' }
  ];
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
    } catch { }
  }
  return null;
}

export interface VybeBudget {
  tier: '720p' | '1080p';
  minBytes: number;
  maxBytes: number;
  maxShortEdge: number;
}

/**
 * Duration-scaled Vybe (Reel) size budget:
 * - 720p:  5–10 MB per 15s (30s: 10–20, 60s: 20–40, 90s: 30–60, 3m: 60–120 MB)
 * - 1080p: 10–20 MB per 15s (30s: 20–40, 60s: 40–80, 90s: 60–120, 3m: 120–240 MB)
 * Videos above 1080p or exceeding maxBytes are compressed; otherwise kept untouched.
 */
export function getVybeVideoBudget(durationSec: number, width: number, height: number): VybeBudget {
  const shortEdge = Math.min(width || 1080, height || 1920);
  const is1080Tier = shortEdge > 800;
  const effectiveSec = Math.max(15, Math.min(300, durationSec || 15));
  const multiplier = effectiveSec / 15;
  const minMB = (is1080Tier ? 10 : 5) * multiplier;
  const maxMB = (is1080Tier ? 20 : 10) * multiplier;
  return {
    tier: is1080Tier ? '1080p' : '720p',
    minBytes: Math.round(minMB * 1024 * 1024),
    maxBytes: Math.round(maxMB * 1024 * 1024),
    maxShortEdge: 1080
  };
}

export async function compressVideoForUpload(
  file: File,
  options: {
    targetMaxBytes?: number;
    maxShortEdge?: number;
    forceReencode?: boolean;
    preExtractedMeta?: VideoMetaResult;
    onProgress?: (pct: number) => void;
    signal?: AbortSignal;
  } = {}
): Promise<{ file: File; meta: VideoMetaResult; compressed: boolean }> {
  const targetMaxBytes = options.targetMaxBytes ?? 20 * 1024 * 1024;
  const fallbackMeta = options.preExtractedMeta || (await extractVideoMetadataAndPoster(file));
  const srcShort = Math.min(fallbackMeta.width || 1080, fallbackMeta.height || 1920);
  const maxShortEdge = Math.min(1080, options.maxShortEdge ?? 1080);
  const needsDownscale = srcShort > maxShortEdge;

  if (!options.forceReencode && !needsDownscale && file.size <= targetMaxBytes) {
    return { file, meta: fallbackMeta, compressed: false };
  }

  const mimeChoice = pickSupportedRecorderMime();
  if (!mimeChoice || typeof document === 'undefined') {
    return { file, meta: fallbackMeta, compressed: false };
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'auto';
    video.playsInline = true;
    video.muted = true; // start muted until AudioContext attaches (prevents audio playback out loud)

    let settled = false;
    let rafId = 0;
    let stallTimer: ReturnType<typeof setTimeout> | null = null;
    let recorder: MediaRecorder | null = null;
    let audioCtx: AudioContext | null = null;
    let destStream: MediaStream | null = null;

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (stallTimer) clearTimeout(stallTimer);
      try {
        if (recorder && recorder.state !== 'inactive') recorder.stop();
      } catch { }
      try {
        destStream?.getTracks().forEach(t => t.stop());
      } catch { }
      try {
        audioCtx?.close().catch(() => { });
      } catch { }
      try {
        video.pause();
        video.removeAttribute('src');
        video.load();
      } catch { }
      URL.revokeObjectURL(objectUrl);
      if (options.signal) options.signal.removeEventListener('abort', onAbort);
    };

    const finishFallback = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({ file, meta: fallbackMeta, compressed: false });
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Upload cancelled by user'));
    };

    if (options.signal) {
      if (options.signal.aborted) {
        onAbort();
        return;
      }
      options.signal.addEventListener('abort', onAbort, { once: true });
    }

    video.onerror = () => finishFallback();

    video.onloadedmetadata = async () => {
      try {
        const srcW = video.videoWidth || fallbackMeta.width || 1280;
        const srcH = video.videoHeight || fallbackMeta.height || 720;
        const duration = isFinite(video.duration) && video.duration > 0 ? video.duration : (fallbackMeta.duration || 0);

        // If duration cannot be determined, skip re-encoding safely
        if (!duration || duration <= 0) {
          return finishFallback();
        }

        // Target bitrate sized to duration table (1.4 - 8.0 Mbps) and cap upload at 1080p maximum
        const rawTargetBps = Math.floor(((targetMaxBytes * 8) / Math.max(duration, 1)) - 140_000);
        const videoBps = Math.max(1_400_000, Math.min(8_000_000, rawTargetBps));
        const allowedShort = Math.min(1080, options.maxShortEdge ?? (videoBps < 2_200_000 ? 720 : 1080));
        const curShort = Math.min(srcW, srcH);
        const scale = curShort > allowedShort ? allowedShort / curShort : 1;
        const dstW = Math.max(2, Math.floor((srcW * scale) / 2) * 2);
        const dstH = Math.max(2, Math.floor((srcH * scale) / 2) * 2);

        const canvas = document.createElement('canvas');
        canvas.width = dstW;
        canvas.height = dstH;
        const ctx = canvas.getContext('2d');
        if (!ctx || typeof canvas.captureStream !== 'function') {
          return finishFallback();
        }

        const stream = canvas.captureStream(30);
        // Capture audio silently via WebAudio without playing through device speakers
        try {
          const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
          if (AudioCtx) {
            audioCtx = new AudioCtx();
            video.muted = false;
            const source = audioCtx.createMediaElementSource(video);
            const dest = audioCtx.createMediaStreamDestination();
            source.connect(dest);
            dest.stream.getAudioTracks().forEach(track => stream.addTrack(track));
          }
        } catch {
          video.muted = true;
        }
        destStream = stream;

        const chunks: BlobPart[] = [];
        try {
          recorder = new MediaRecorder(stream, {
            mimeType: mimeChoice.mimeType,
            videoBitsPerSecond: videoBps,
            audioBitsPerSecond: 128_000
          });
        } catch {
          recorder = new MediaRecorder(stream, { mimeType: mimeChoice.mimeType });
        }

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };

        recorder.onstop = () => {
          if (settled) return;
          settled = true;
          const outBlob = new Blob(chunks, { type: mimeChoice.mimeType.split(';')[0] });
          cleanup();
          if (outBlob.size > 1024 && outBlob.size < file.size) {
            const baseName = file.name.replace(/\.[^.]+$/, '') || 'video';
            const outFile = new File([outBlob], `${baseName}${mimeChoice.ext}`, {
              type: mimeChoice.mimeType.split(';')[0],
              lastModified: Date.now()
            });
            options.onProgress?.(100);
            resolve({
              file: outFile,
              meta: {
                width: dstW,
                height: dstH,
                duration,
                posterBlob: fallbackMeta.posterBlob
              },
              compressed: true
            });
          } else {
            resolve({ file, meta: fallbackMeta, compressed: false });
          }
        };

        const renderLoop = () => {
          if (settled) return;
          if (!video.paused && !video.ended) {
            ctx.drawImage(video, 0, 0, dstW, dstH);
            if (duration > 0) {
              const pct = Math.min(99, Math.max(1, Math.round((video.currentTime / duration) * 100)));
              options.onProgress?.(pct);
            }
          }
          if (video.ended) {
            try {
              if (recorder && recorder.state !== 'inactive') recorder.stop();
            } catch {
              finishFallback();
            }
            return;
          }
          rafId = requestAnimationFrame(renderLoop);
        };

        video.onended = () => {
          if (settled) return;
          ctx.drawImage(video, 0, 0, dstW, dstH);
          try {
            if (recorder && recorder.state !== 'inactive') recorder.stop();
          } catch {
            finishFallback();
          }
        };

        stallTimer = setTimeout(() => {
          finishFallback();
        }, Math.max(40_000, Math.round(duration * 1000) + 20_000));

        ctx.drawImage(video, 0, 0, dstW, dstH);
        recorder.start(500);
        try {
          if (audioCtx && audioCtx.state === 'suspended') {
            await audioCtx.resume();
          }
          await video.play();
          rafId = requestAnimationFrame(renderLoop);
        } catch {
          finishFallback();
        }
      } catch {
        finishFallback();
      }
    };

    video.src = objectUrl;
  });
}

export interface UploadQueueResult {
  uploadedCount: number;
  skippedCount: number;
  failedCount: number;
  errors: string[];
}

export async function uploadMediaQueue(params: {
  eventId: string;
  token: string;
  files: File[];
  folder: string;
  skipDuplicates?: boolean;
  compressVideos?: boolean;
  onProgress: (state: UploadProgressState) => void;
  onBatchComplete?: (completedFiles: number, totalFiles: number) => void;
  signal?: AbortSignal;
}): Promise<UploadQueueResult> {
  const { eventId, token, files: selectedFiles, folder, skipDuplicates = true, compressVideos = true, onProgress, onBatchComplete, signal } = params;
  const isRemoteHost = isRemoteVercelHost();
  const targetFolder = (folder || 'All').trim() || 'All';
  const normFolder = targetFolder.toLowerCase();

  let files = selectedFiles;
  let skippedCount = 0;

  if (skipDuplicates && selectedFiles.length > 0) {
    onProgress({
      percent: 0,
      loadedBytes: 0,
      totalBytes: selectedFiles.reduce((s, f) => s + (f.size || 0), 0) || 1,
      speedMBps: 0,
      currentFileLabel: 'Checking already uploaded files...',
      completedFiles: 0,
      totalFiles: selectedFiles.length,
      skippedFiles: 0,
      phase: 'preparing'
    });
    try {
      const existingRes = await fetch(`/api/v1/events/${encodeURIComponent(eventId)}/media?fresh=1&_t=${Date.now()}`, {
        cache: 'no-store',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined
      });
      if (existingRes.ok) {
        const existingItems = await existingRes.json();
        if (Array.isArray(existingItems) && existingItems.length > 0) {
          const existingNames = new Set<string>();
          for (const it of existingItems) {
            const itFolder = String(it.folder_name || 'All').trim().toLowerCase();
            if (itFolder !== normFolder) continue;
            const rawName = String(it.original_filename || '').trim().toLowerCase();
            if (!rawName) continue;
            existingNames.add(rawName);
          }
          const filtered: File[] = [];
          const seenQueued = new Set<string>();
          for (const f of selectedFiles) {
            const lower = f.name.trim().toLowerCase();
            const exactSignature = `${lower}::${f.size || 0}::${f.lastModified || 0}`;
            if (existingNames.has(lower) || seenQueued.has(exactSignature)) {
              skippedCount++;
            } else {
              seenQueued.add(exactSignature);
              filtered.push(f);
            }
          }
          files = filtered;
        }
      }
    } catch { }
  }

  const totalFiles = files.length;
  if (totalFiles === 0) {
    onProgress({
      percent: 100,
      loadedBytes: 1,
      totalBytes: 1,
      speedMBps: 0,
      currentFileLabel: skippedCount > 0 ? `All ${skippedCount} file(s) already uploaded — skipped` : 'Nothing to upload',
      completedFiles: 0,
      totalFiles: 0,
      skippedFiles: skippedCount,
      phase: 'processing'
    });
    return { uploadedCount: 0, skippedCount, failedCount: 0, errors: [] };
  }

  const totalRawBytes = files.reduce((sum, f) => sum + (f.size || 0), 0) || 1;
  const rawNameMap = new WeakMap<File, string>();

  // Instant batch partitioning (zero upfront compression wait):
  // On Vercel, keep <= 2 photos and <= 2.6MB wire size per request to stay safely under 4.5MB body & 10s CPU limits
  const maxBatchCount = isRemoteHost ? 2 : 6;
  const maxRawBatchBytes = isRemoteHost ? 20 * 1024 * 1024 : 25 * 1024 * 1024;
  const batches: File[][] = [];
  let photoBatch: File[] = [];
  let photoBatchRawBytes = 0;

  for (const file of files) {
    const fSize = file.size || 0;
    if (isVideoFilename(file.name, file.type) || (!isRemoteHost && fSize > maxRawBatchBytes)) {
      if (photoBatch.length > 0) {
        batches.push(photoBatch);
        photoBatch = [];
        photoBatchRawBytes = 0;
      }
      batches.push([file]);
    } else {
      if (photoBatch.length > 0 && (photoBatch.length >= maxBatchCount || photoBatchRawBytes + fSize > maxRawBatchBytes)) {
        batches.push(photoBatch);
        photoBatch = [];
        photoBatchRawBytes = 0;
      }
      photoBatch.push(file);
      photoBatchRawBytes += fSize;
    }
  }
  if (photoBatch.length > 0) batches.push(photoBatch);

  let completedRawBytes = 0;
  let completedFiles = 0;
  let uploadedCount = 0;
  let failedCount = 0;
  const errors: string[] = [];
  const startTime = Date.now();
  const activeWorkerRawBytes = new Map<number, number>();
  let nextBatchIdx = 0;
  let lastLabel = files[0]?.name || 'Uploading...';
  let lastPhase: UploadProgressState['phase'] = 'preparing';

  const emitProgress = (label?: string, phase?: UploadProgressState['phase']) => {
    if (label) lastLabel = label;
    if (phase) lastPhase = phase;
    let inFlightBytes = 0;
    activeWorkerRawBytes.forEach(v => { inFlightBytes += v; });
    const loadedBytes = Math.min(totalRawBytes, completedRawBytes + inFlightBytes);
    const elapsedSec = Math.max(0.25, (Date.now() - startTime) / 1000);
    const speedMBps = loadedBytes / (1024 * 1024) / elapsedSec;
    const rawPct = (loadedBytes / totalRawBytes) * 100;
    const percent = Math.min(99, loadedBytes > 0 && rawPct < 1 ? 1 : Math.round(rawPct));
    onProgress({
      percent,
      loadedBytes,
      totalBytes: totalRawBytes,
      speedMBps,
      currentFileLabel: lastLabel,
      completedFiles,
      totalFiles,
      skippedFiles: skippedCount,
      phase: lastPhase
    });
  };

  const sendSubBatch = async (workerId: number, subFiles: File[], rawBytesWeight: number) => {
    if (signal?.aborted) throw new Error('Upload cancelled by user');
    const label = subFiles.length === 1 ? (rawNameMap.get(subFiles[0]) || subFiles[0].name) : `${subFiles.length} photos (${rawNameMap.get(subFiles[0]) || subFiles[0].name}...)`;
    emitProgress(label, 'uploading');

    const formData = new FormData();
    formData.append('folder', targetFolder);
    formData.append('skipDuplicates', skipDuplicates ? '1' : '0');

    const metadataList: Array<{ width?: number; height?: number; duration?: number; rawName?: string }> = [];
    for (let idx = 0; idx < subFiles.length; idx++) {
      const f = subFiles[idx];
      const rawName = rawNameMap.get(f) || f.name;
      formData.append('files', f);
      if (isVideoFilename(rawName, f.type)) {
        const meta = preExtractedVideoMeta.get(f) || await extractVideoMetadataAndPoster(f);
        metadataList.push({ width: meta.width, height: meta.height, duration: meta.duration, rawName });
        if (meta.posterBlob) {
          formData.append(`poster_${idx}`, meta.posterBlob, `poster_${idx}.jpg`);
        }
      } else {
        metadataList.push({ rawName });
      }
    }
    formData.append('metadata', JSON.stringify(metadataList));

    const wireBytes = subFiles.reduce((s, f) => s + (f.size || 0), 0) || 1;
    const batchResult = await new Promise<{ uploadedCount: number; skippedCount?: number; items: any[] }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `/api/v1/events/${eventId}/upload`, true);
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);

      const abortHandler = () => {
        xhr.abort();
        reject(new Error('Upload cancelled by user'));
      };
      if (signal) {
        if (signal.aborted) {
          abortHandler();
          return;
        }
        signal.addEventListener('abort', abortHandler, { once: true });
      }

      xhr.upload.onprogress = (evt) => {
        const ratio = evt.lengthComputable ? Math.min(1, evt.loaded / (evt.total || wireBytes)) : 0;
        activeWorkerRawBytes.set(workerId, Math.round(rawBytesWeight * ratio));
        emitProgress(label, ratio >= 0.99 ? 'processing' : 'uploading');
      };

      xhr.onload = () => {
        if (signal) signal.removeEventListener('abort', abortHandler);
        activeWorkerRawBytes.delete(workerId);
        try {
          const data = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(data);
          } else {
            reject(new Error(data.error || `Server error (${xhr.status})`));
          }
        } catch {
          if (xhr.status === 413) {
            reject(new Error('File exceeds cloud 4.5 MB request limit. Try smaller photos or videos.'));
          } else {
            reject(new Error(`Upload failed with status ${xhr.status}`));
          }
        }
      };

      xhr.onerror = () => {
        if (signal) signal.removeEventListener('abort', abortHandler);
        activeWorkerRawBytes.delete(workerId);
        reject(new Error('Network connection lost during upload'));
      };

      xhr.send(formData);
    });

    completedRawBytes += rawBytesWeight;
    completedFiles += subFiles.length;
    uploadedCount += batchResult.uploadedCount || 0;
    skippedCount += batchResult.skippedCount || 0;
    const failedItems = (batchResult.items || []).filter((it: any) => it.status === 'failed');
    failedCount += failedItems.length;
    for (const fi of failedItems) {
      errors.push(`${fi.filename}: ${fi.error || 'Processing failed'}`);
    }
    emitProgress(label, 'uploading');
    onBatchComplete?.(completedFiles, totalFiles);
  };

  const preExtractedVideoMeta = new WeakMap<File, VideoMetaResult>();

  const sendChunkedVideo = async (
    workerId: number,
    videoFile: File,
    rawName: string,
    meta: VideoMetaResult,
    rawBytesWeight: number
  ) => {
    if (signal?.aborted) throw new Error('Upload cancelled by user');
    // Exact integer multiple of 1024 (2.15 MiB) so slice boundaries match server offsets to the exact byte
    const CHUNK_SIZE = 2252800;
    const totalChunks = Math.ceil(videoFile.size / CHUNK_SIZE);
    const extMatch = videoFile.name.match(/(\.[^.]+)$/);
    const ext = extMatch ? extMatch[1].toLowerCase() : '.mp4';
    const randHex = Math.random().toString(16).slice(2, 10);
    const objectKey = `${Date.now()}_${randHex}_vid${ext}`;
    const contentType = videoFile.type || 'video/mp4';

    for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
      if (signal?.aborted) throw new Error('Upload cancelled by user');
      const start = chunkIndex * CHUNK_SIZE;
      const end = Math.min(videoFile.size, start + CHUNK_SIZE);
      const slice = videoFile.slice(start, end, contentType);
      const label = `${rawName} (part ${chunkIndex + 1}/${totalChunks})`;

      const form = new FormData();
      form.append('objectKey', objectKey);
      form.append('chunkIndex', String(chunkIndex));
      form.append('totalChunks', String(totalChunks));
      form.append('chunkSize', String(CHUNK_SIZE));
      form.append('totalSize', String(videoFile.size));
      form.append('contentType', contentType);
      form.append('chunk', slice, `chunk_${chunkIndex}${ext}`);

      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `/api/v1/events/${eventId}/upload-chunk`, true);
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);

        const abortHandler = () => {
          xhr.abort();
          reject(new Error('Upload cancelled by user'));
        };
        if (signal) {
          if (signal.aborted) {
            abortHandler();
            return;
          }
          signal.addEventListener('abort', abortHandler, { once: true });
        }

        xhr.upload.onprogress = (evt) => {
          const chunkRatio = evt.lengthComputable ? Math.min(1, evt.loaded / (evt.total || slice.size || 1)) : 0;
          const overallRatio = Math.min(1, (start + chunkRatio * (end - start)) / Math.max(1, videoFile.size));
          activeWorkerRawBytes.set(workerId, Math.round(rawBytesWeight * overallRatio));
          emitProgress(label, 'uploading');
        };

        xhr.onload = () => {
          if (signal) signal.removeEventListener('abort', abortHandler);
          try {
            const data = JSON.parse(xhr.responseText || '{}');
            if (xhr.status >= 200 && xhr.status < 300) resolve();
            else reject(new Error(data.error || `Chunk error (${xhr.status})`));
          } catch {
            reject(new Error(`Chunk upload failed with status ${xhr.status}`));
          }
        };

        xhr.onerror = () => {
          if (signal) signal.removeEventListener('abort', abortHandler);
          reject(new Error('Network connection lost during video chunk upload'));
        };

        xhr.send(form);
      });
    }

    emitProgress(`${rawName} (finalizing...)`, 'processing');
    const completeForm = new FormData();
    completeForm.append('objectKey', objectKey);
    completeForm.append('rawName', rawName);
    completeForm.append('folder', targetFolder);
    completeForm.append('skipDuplicates', skipDuplicates ? '1' : '0');
    completeForm.append('totalSize', String(videoFile.size));
    completeForm.append('mimeType', contentType);
    completeForm.append('width', String(meta.width || 1280));
    completeForm.append('height', String(meta.height || 720));
    completeForm.append('duration', String(meta.duration || 0));
    if (meta.posterBlob) {
      completeForm.append('poster', meta.posterBlob, 'poster.jpg');
    }

    const res = await fetch(`/api/v1/events/${eventId}/upload-chunk/complete`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: completeForm,
      signal
    });
    const completeData = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(completeData.error || `Failed to finalize video (${res.status})`);
    }
    activeWorkerRawBytes.delete(workerId);
    completedRawBytes += rawBytesWeight;
    completedFiles += 1;
    uploadedCount += completeData.uploadedCount || 0;
    skippedCount += completeData.skippedCount || 0;
    emitProgress(rawName, 'uploading');
    onBatchComplete?.(completedFiles, totalFiles);
  };

  const runWorker = async (workerId: number) => {
    while (true) {
      if (signal?.aborted) throw new Error('Upload cancelled by user');
      const idx = nextBatchIdx++;
      if (idx >= batches.length) return;
      const rawBatch = batches[idx];
      const rawWeight = rawBatch.reduce((s, f) => s + (f.size || 0), 0);

      // Single video path: compress first when needed, then upload directly (<=3.4MB) or chunked (>3.4MB on cloud)
      if (rawBatch.length === 1 && isVideoFilename(rawBatch[0].name, rawBatch[0].type)) {
        const origVideo = rawBatch[0];
        const origRawName = origVideo.name;
        try {
          let fileToSend = origVideo;
          let meta: VideoMetaResult;
          const shouldCompress = compressVideos && origVideo.size > 12 * 1024 * 1024;
          if (shouldCompress) {
            emitProgress(`${origRawName} (0%)`, 'compressing');
            const compRes = await compressVideoForUpload(origVideo, {
              targetMaxBytes: 12 * 1024 * 1024,
              signal,
              onProgress: (pct) => {
                activeWorkerRawBytes.set(workerId, Math.round(rawWeight * 0.25 * (pct / 100)));
                emitProgress(`${origRawName} (${pct}%)`, 'compressing');
              }
            });
            fileToSend = compRes.file;
            meta = compRes.meta;
            rawNameMap.set(fileToSend, origRawName);
          } else {
            meta = await extractVideoMetadataAndPoster(origVideo);
          }
          preExtractedVideoMeta.set(fileToSend, meta);

          if (isRemoteHost && fileToSend.size > 3.4 * 1024 * 1024) {
            await sendChunkedVideo(workerId, fileToSend, origRawName, meta, rawWeight);
          } else {
            await sendSubBatch(workerId, [fileToSend], rawWeight);
          }
        } catch (err: any) {
          if (signal?.aborted || err?.message === 'Upload cancelled by user') throw err;
          activeWorkerRawBytes.delete(workerId);
          completedRawBytes += rawWeight;
          completedFiles += 1;
          failedCount += 1;
          errors.push(`${origRawName}: ${err?.message || 'Video upload failed'}`);
          emitProgress(origRawName, 'uploading');
        }
        continue;
      }

      if (!isRemoteHost) {
        try {
          await sendSubBatch(workerId, rawBatch, rawWeight);
        } catch (err: any) {
          if (signal?.aborted || err?.message === 'Upload cancelled by user') throw err;
          activeWorkerRawBytes.delete(workerId);
          completedRawBytes += rawWeight;
          completedFiles += rawBatch.length;
          failedCount += rawBatch.length;
          errors.push(`${rawBatch[0]?.name || 'Batch'}: ${err?.message || 'Upload failed'}`);
          emitProgress(rawBatch[0]?.name, 'uploading');
        }
        continue;
      }

      // Preserve originals up to 2.2 MB; compress larger DSLR/phone photos to fit safely under Vercel payload & timeout limits
      const prepared: { file: File; rawSize: number }[] = [];
      for (const f of rawBatch) {
        if (!isVideoFilename(f.name, f.type) && f.size > 2.2 * 1024 * 1024) {
          let compressed = await compressImageForUpload(f, {
            maxEdge: 3840,
            targetMaxBytes: 2.0 * 1024 * 1024,
            quality: 0.92,
            minQuality: 0.80
          });
          if (compressed.size > 2.5 * 1024 * 1024) {
            compressed = await compressImageForUpload(compressed, {
              maxEdge: 2400,
              targetMaxBytes: 1.8 * 1024 * 1024,
              quality: 0.88,
              minQuality: 0.74
            });
          }
          rawNameMap.set(compressed, f.name);
          prepared.push({ file: compressed, rawSize: f.size });
        } else {
          prepared.push({ file: f, rawSize: f.size });
        }
      }

      const sendWithFallbackRetry = async (subFiles: File[], subRawBytes: number, origPerFileRaw: number[]) => {
        try {
          await sendSubBatch(workerId, subFiles, subRawBytes);
        } catch (err: any) {
          if (signal?.aborted || err?.message === 'Upload cancelled by user') throw err;
          activeWorkerRawBytes.delete(workerId);
          // If a multi-photo batch fails (timeout/413/glitch), retry each photo individually so nothing is silently lost
          if (subFiles.length > 1) {
            for (let fi = 0; fi < subFiles.length; fi++) {
              const single = subFiles[fi];
              const singleRaw = origPerFileRaw[fi] || single.size || 0;
              try {
                await sendSubBatch(workerId, [single], singleRaw);
              } catch (singleErr: any) {
                if (signal?.aborted || singleErr?.message === 'Upload cancelled by user') throw singleErr;
                activeWorkerRawBytes.delete(workerId);
                await new Promise(r => setTimeout(r, 600));
                try {
                  await sendSubBatch(workerId, [single], singleRaw);
                } catch (finalErr: any) {
                  if (signal?.aborted || finalErr?.message === 'Upload cancelled by user') throw finalErr;
                  activeWorkerRawBytes.delete(workerId);
                  completedRawBytes += singleRaw;
                  completedFiles += 1;
                  failedCount += 1;
                  errors.push(`${rawNameMap.get(single) || single.name}: ${finalErr?.message || 'Upload failed'}`);
                  emitProgress(rawNameMap.get(single) || single.name, 'uploading');
                }
              }
            }
          } else {
            await new Promise(r => setTimeout(r, 600));
            try {
              await sendSubBatch(workerId, subFiles, subRawBytes);
            } catch (retryErr: any) {
              if (signal?.aborted || retryErr?.message === 'Upload cancelled by user') throw retryErr;
              activeWorkerRawBytes.delete(workerId);
              completedRawBytes += subRawBytes;
              completedFiles += subFiles.length;
              failedCount += subFiles.length;
              errors.push(`${rawNameMap.get(subFiles[0]) || subFiles[0]?.name || 'File'}: ${retryErr?.message || 'Upload failed'}`);
              emitProgress(rawNameMap.get(subFiles[0]) || subFiles[0]?.name, 'uploading');
            }
          }
        }
      };

      // Guarantee every wire sub-batch is <= 2.6 MB
      let chunkFiles: File[] = [];
      let chunkRawSizes: number[] = [];
      let chunkWire = 0;
      let chunkRaw = 0;
      for (const item of prepared) {
        if (chunkFiles.length > 0 && chunkWire + item.file.size > 2.6 * 1024 * 1024) {
          await sendWithFallbackRetry(chunkFiles, chunkRaw, chunkRawSizes);
          chunkFiles = [];
          chunkRawSizes = [];
          chunkWire = 0;
          chunkRaw = 0;
        }
        chunkFiles.push(item.file);
        chunkRawSizes.push(item.rawSize);
        chunkWire += item.file.size;
        chunkRaw += item.rawSize;
      }
      if (chunkFiles.length > 0) {
        await sendWithFallbackRetry(chunkFiles, chunkRaw, chunkRawSizes);
      }
    }
  };

  const workerCount = Math.min(batches.length, isRemoteHost ? 3 : 4);
  await Promise.all(Array.from({ length: Math.max(1, workerCount) }, (_, i) => runWorker(i)));

  onProgress({
    percent: 100,
    loadedBytes: totalRawBytes,
    totalBytes: totalRawBytes,
    speedMBps: totalRawBytes / (1024 * 1024) / Math.max(0.25, (Date.now() - startTime) / 1000),
    currentFileLabel: 'Complete',
    completedFiles: totalFiles,
    totalFiles,
    skippedFiles: skippedCount,
    phase: 'processing'
  });

  return { uploadedCount, skippedCount, failedCount, errors };
}

export async function uploadSocialChunkedFile(
  file: File,
  token: string,
  onProgress?: (pct: number) => void
): Promise<string> {
  // Exact integer multiple of 1024 (~2.34 MiB, safely under Vercel's 4.5MB limit) so every chunk offset is exact
  const chunkSize = 2457600;
  const totalChunks = Math.max(1, Math.ceil(file.size / chunkSize));
  const dotIdx = file.name.lastIndexOf('.');
  const rawExt = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : '.mp4';
  const safeExt = /^[a-z0-9.]+$/i.test(rawExt) ? rawExt : '.mp4';
  const randHex = Array.from(crypto.getRandomValues(new Uint8Array(8)))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
  const objectKey = `${Date.now()}_${randHex}_soc${safeExt}`;

  const headers: Record<string, string> = {};
  if (token && token !== 'null' && token !== 'undefined') {
    headers.Authorization = `Bearer ${token}`;
  }

  let completed = 0;
  let nextIdx = 0;
  const concurrency = Math.min(3, totalChunks);

  const uploadOne = async (chunkIndex: number) => {
    const start = chunkIndex * chunkSize;
    const end = Math.min(file.size, start + chunkSize);
    const slice = file.slice(start, end);
    for (let attempt = 0; attempt < 2; attempt++) {
      const fd = new FormData();
      fd.append('chunk', slice, `chunk_${chunkIndex}${safeExt}`);
      fd.append('objectKey', objectKey);
      fd.append('chunkIndex', String(chunkIndex));
      fd.append('totalChunks', String(totalChunks));
      fd.append('chunkSize', String(chunkSize));
      fd.append('totalSize', String(file.size));
      fd.append('contentType', file.type || 'video/mp4');

      const res = await fetch('/api/v1/social/upload-chunk', { method: 'POST', headers, body: fd });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        completed += 1;
        onProgress?.(Math.min(99, Math.round((completed / totalChunks) * 100)));
        return;
      }
      if (attempt === 1) {
        throw new Error(data.error || `Chunk upload failed (HTTP ${res.status})`);
      }
    }
  };

  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (nextIdx < totalChunks) {
        const idx = nextIdx++;
        await uploadOne(idx);
      }
    })
  );
  return objectKey;
}

export async function stageSocialPhoto(file: File, token: string): Promise<any> {
  const fd = new FormData();
  fd.append('file', file, file.name);
  const headers: Record<string, string> = {};
  if (token && token !== 'null' && token !== 'undefined') {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch('/api/v1/social/stage-photo', { method: 'POST', headers, body: fd });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Photo staging failed (HTTP ${res.status})`);
  return data;
}

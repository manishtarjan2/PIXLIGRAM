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
  options: { maxEdge?: number; targetMaxBytes?: number; quality?: number } = {}
): Promise<File> {
  if (isVideoFilename(file.name, file.type)) return file;
  if (file.type === 'image/gif') return file;

  const maxEdge = options.maxEdge ?? 2048;
  const targetMaxBytes = options.targetMaxBytes ?? 1.5 * 1024 * 1024;
  const initialQuality = options.quality ?? 0.88;

  if (file.size <= targetMaxBytes) {
    return file;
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
        while (outBlob && outBlob.size > targetMaxBytes && q > 0.56) {
          q = Number((q - 0.1).toFixed(2));
          outBlob = await toJpegBlob(q);
        }

        URL.revokeObjectURL(objectUrl);
        if (!outBlob || outBlob.size >= file.size) {
          return resolve(file);
        }
        const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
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
  phase: 'preparing' | 'uploading' | 'processing';
}

export interface UploadQueueResult {
  uploadedCount: number;
  failedCount: number;
  errors: string[];
}

export async function uploadMediaQueue(params: {
  eventId: string;
  token: string;
  files: File[];
  folder: string;
  onProgress: (state: UploadProgressState) => void;
  signal?: AbortSignal;
}): Promise<UploadQueueResult> {
  const { eventId, token, files: rawFiles, folder, onProgress, signal } = params;
  const isRemoteHost = isRemoteVercelHost();

  const files: File[] = [];
  for (let i = 0; i < rawFiles.length; i++) {
    const f = rawFiles[i];
    if (isRemoteHost && !isVideoFilename(f.name, f.type) && f.size > 2.8 * 1024 * 1024) {
      onProgress({
        percent: 0,
        loadedBytes: 0,
        totalBytes: rawFiles.reduce((s, x) => s + (x.size || 0), 0) || 1,
        speedMBps: 0,
        currentFileLabel: `Optimizing ${f.name} for cloud upload...`,
        completedFiles: 0,
        totalFiles: rawFiles.length,
        phase: 'preparing'
      });
      files.push(await compressImageForUpload(f, { maxEdge: 2560, targetMaxBytes: 2.8 * 1024 * 1024, quality: 0.9 }));
    } else {
      files.push(f);
    }
  }

  const totalFiles = files.length;
  const totalBytes = files.reduce((sum, f) => sum + (f.size || 0), 0) || 1;

  // Group into smart batches: respect Vercel serverless ~4.5MB limit in deployed origins
  const maxBatchBytes = isRemoteHost ? 3.2 * 1024 * 1024 : 25 * 1024 * 1024;
  const maxBatchCount = isRemoteHost ? 4 : 5;
  const batches: File[][] = [];
  let photoBatch: File[] = [];
  let photoBatchBytes = 0;
  for (const file of files) {
    const fSize = file.size || 0;
    if (isVideoFilename(file.name, file.type) || fSize > maxBatchBytes) {
      if (photoBatch.length > 0) {
        batches.push(photoBatch);
        photoBatch = [];
        photoBatchBytes = 0;
      }
      batches.push([file]);
    } else {
      if (photoBatch.length > 0 && (photoBatch.length >= maxBatchCount || photoBatchBytes + fSize > maxBatchBytes)) {
        batches.push(photoBatch);
        photoBatch = [];
        photoBatchBytes = 0;
      }
      photoBatch.push(file);
      photoBatchBytes += fSize;
    }
  }
  if (photoBatch.length > 0) batches.push(photoBatch);

  let completedBytes = 0;
  let completedFiles = 0;
  let uploadedCount = 0;
  let failedCount = 0;
  const errors: string[] = [];
  const startTime = Date.now();

  for (const batch of batches) {
    if (signal?.aborted) {
      throw new Error('Upload cancelled by user');
    }

    const batchBytes = batch.reduce((s, f) => s + (f.size || 0), 0);
    const label = batch.length === 1 ? batch[0].name : `${batch.length} photos (${batch[0].name}...)`;

    onProgress({
      percent: Math.round((completedBytes / totalBytes) * 100),
      loadedBytes: completedBytes,
      totalBytes,
      speedMBps: 0,
      currentFileLabel: label,
      completedFiles,
      totalFiles,
      phase: 'preparing'
    });

    const formData = new FormData();
    formData.append('folder', folder || 'All');

    const metadataList: Array<{ width?: number; height?: number; duration?: number }> = [];
    for (let idx = 0; idx < batch.length; idx++) {
      const f = batch[idx];
      formData.append('files', f);
      if (isVideoFilename(f.name, f.type)) {
        const meta = await extractVideoMetadataAndPoster(f);
        metadataList.push({ width: meta.width, height: meta.height, duration: meta.duration });
        if (meta.posterBlob) {
          formData.append(`poster_${idx}`, meta.posterBlob, `poster_${idx}.jpg`);
        }
      } else {
        metadataList.push({});
      }
    }
    formData.append('metadata', JSON.stringify(metadataList));

    const batchResult = await new Promise<{ uploadedCount: number; items: any[] }>((resolve, reject) => {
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
        const currentLoaded = evt.lengthComputable
          ? Math.min(batchBytes, (evt.loaded / (evt.total || 1)) * batchBytes)
          : 0;
        const totalLoaded = completedBytes + currentLoaded;
        const elapsedSec = Math.max(0.2, (Date.now() - startTime) / 1000);
        const speedMBps = totalLoaded / (1024 * 1024) / elapsedSec;
        const isDoneSending = evt.lengthComputable && evt.loaded >= evt.total;

        onProgress({
          percent: Math.min(99, Math.round((totalLoaded / totalBytes) * 100)),
          loadedBytes: totalLoaded,
          totalBytes,
          speedMBps,
          currentFileLabel: label,
          completedFiles,
          totalFiles,
          phase: isDoneSending ? 'processing' : 'uploading'
        });
      };

      xhr.onload = () => {
        if (signal) signal.removeEventListener('abort', abortHandler);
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
        reject(new Error('Network connection lost during upload'));
      };

      xhr.send(formData);
    });

    completedBytes += batchBytes;
    completedFiles += batch.length;
    uploadedCount += batchResult.uploadedCount || 0;
    const failedItems = (batchResult.items || []).filter((it: any) => it.status === 'failed');
    failedCount += failedItems.length;
    for (const fi of failedItems) {
      errors.push(`${fi.filename}: ${fi.error || 'Processing failed'}`);
    }
  }

  onProgress({
    percent: 100,
    loadedBytes: totalBytes,
    totalBytes,
    speedMBps: totalBytes / (1024 * 1024) / Math.max(0.2, (Date.now() - startTime) / 1000),
    currentFileLabel: 'Complete',
    completedFiles: totalFiles,
    totalFiles,
    phase: 'processing'
  });

  return { uploadedCount, failedCount, errors };
}

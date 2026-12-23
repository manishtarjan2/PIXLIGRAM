export type FaceApiModule = typeof import('@vladmandic/face-api');

let faceApiPromise: Promise<FaceApiModule> | null = null;
let modelsLoadedPromise: Promise<FaceApiModule> | null = null;
let tinyLoadedPromise: Promise<void> | null = null;
let activeModelUri = '/face-models';

const LOCAL_MODEL_URI = '/face-models';
const CDN_MODEL_URI = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model';

async function getFaceApi(): Promise<FaceApiModule> {
  if (!faceApiPromise) {
    faceApiPromise = import('@vladmandic/face-api');
  }
  return faceApiPromise;
}

export async function loadFaceModels(): Promise<FaceApiModule> {
  if (modelsLoadedPromise) return modelsLoadedPromise;

  modelsLoadedPromise = (async () => {
    const faceapi = await getFaceApi();
    // @vladmandic/face-api registers 'wasm' at highest priority without shipping .wasm binaries in /face-models.
    // Explicitly initialize WebGL (or CPU fallback) before loading nets or running inference.
    const tf = (faceapi as any).tf;
    if (tf) {
      const current = typeof tf.getBackend === 'function' ? tf.getBackend() : '';
      if (!current || current === 'wasm') {
        let ok = false;
        try {
          ok = Boolean(await tf.setBackend('webgl'));
        } catch {
          ok = false;
        }
        if (!ok) {
          try {
            await tf.setBackend('cpu');
          } catch { }
        }
      }
      if (typeof tf.ready === 'function') {
        await tf.ready();
      }
    }

    const loadCore = async (uri: string) => {
      await Promise.all([
        faceapi.nets.ssdMobilenetv1.loadFromUri(uri),
        faceapi.nets.faceLandmark68Net.loadFromUri(uri),
        faceapi.nets.faceRecognitionNet.loadFromUri(uri)
      ]);
    };

    try {
      await loadCore(LOCAL_MODEL_URI);
      activeModelUri = LOCAL_MODEL_URI;
    } catch {
      await loadCore(CDN_MODEL_URI);
      activeModelUri = CDN_MODEL_URI;
    }
    return faceapi;
  })();

  try {
    return await modelsLoadedPromise;
  } catch (err) {
    modelsLoadedPromise = null;
    throw err;
  }
}

async function ensureTinyDetector(faceapi: FaceApiModule): Promise<void> {
  if (!tinyLoadedPromise) {
    tinyLoadedPromise = faceapi.nets.tinyFaceDetector
      .loadFromUri(activeModelUri)
      .catch(() => faceapi.nets.tinyFaceDetector.loadFromUri(CDN_MODEL_URI))
      .then(() => undefined);
  }
  return tinyLoadedPromise;
}

function l2NormalizeAndRound(vec: Float32Array | number[]): number[] {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) {
    sumSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(sumSq) || 1;
  const out = new Array<number>(vec.length);
  for (let i = 0; i < vec.length; i++) {
    out[i] = Math.round((vec[i] / norm) * 10000) / 10000;
  }
  return out;
}

export function euclideanDistance(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return Number.POSITIVE_INFINITY;
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

function loadImageElement(src: string, timeoutMs = 12000): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => {
      reject(new Error('Image load timeout'));
    }, timeoutMs);
    img.onload = async () => {
      window.clearTimeout(timer);
      try {
        if (typeof img.decode === 'function') await img.decode().catch(() => { });
      } catch { }
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('Failed to load image for face scan'));
    };
    img.src = src;
  });
}

function normalizeToCanvas(
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  maxEdge = 900
): HTMLCanvasElement {
  const rawW =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source instanceof HTMLImageElement
        ? source.naturalWidth || source.width
        : source.width;
  const rawH =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source instanceof HTMLImageElement
        ? source.naturalHeight || source.height
        : source.height;

  const w = Math.max(1, rawW || 640);
  const h = Math.max(1, rawH || 480);
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  const targetW = Math.max(1, Math.round(w * scale));
  const targetH = Math.max(1, Math.round(h * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.drawImage(source, 0, 0, targetW, targetH);
  }
  return canvas;
}

function flipCanvasHorizontally(src: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.translate(out.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(src, 0, 0);
  }
  return out;
}

export type FaceNormBox = [number, number, number, number]; // [x, y, w, h] in 0..1

function buildPaddedNormBox(
  box: { x: number; y: number; width: number; height: number },
  canvasW: number,
  canvasH: number
): FaceNormBox {
  const padX = box.width * 0.28;
  const padYTop = box.height * 0.34;
  const padYBottom = box.height * 0.24;
  const x = Math.max(0, box.x - padX);
  const y = Math.max(0, box.y - padYTop);
  const maxW = Math.min(canvasW - x, box.width + padX * 2);
  const maxH = Math.min(canvasH - y, box.height + padYTop + padYBottom);
  const r = (v: number) => Math.round(v * 1000) / 1000;
  return [
    r(x / Math.max(1, canvasW)),
    r(y / Math.max(1, canvasH)),
    r(maxW / Math.max(1, canvasW)),
    r(maxH / Math.max(1, canvasH))
  ];
}

export interface ExtractedFaceDetails {
  descriptors: number[][];
  boxes: FaceNormBox[];
}

export async function extractAllFacesDetailed(
  source: string | HTMLImageElement | HTMLVideoElement | HTMLCanvasElement
): Promise<ExtractedFaceDetails> {
  const faceapi = await loadFaceModels();
  const el = typeof source === 'string' ? await loadImageElement(source) : source;
  const canvas = normalizeToCanvas(el, 900);

  const detections = await faceapi
    .detectAllFaces(canvas, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.48, maxResults: 35 }))
    .withFaceLandmarks(false)
    .withFaceDescriptors();

  const valid = detections.filter(
    d => d.detection.score >= 0.50 && d.detection.box.width >= 28 && d.detection.box.height >= 28
  );

  return {
    descriptors: valid.map(d => l2NormalizeAndRound(d.descriptor)),
    boxes: valid.map(d => buildPaddedNormBox(d.detection.box, canvas.width, canvas.height))
  };
}

export async function extractAllFaceDescriptors(
  source: string | HTMLImageElement | HTMLVideoElement | HTMLCanvasElement
): Promise<number[][]> {
  const res = await extractAllFacesDetailed(source);
  return res.descriptors;
}

export async function extractSingleFaceDescriptors(
  source: string | HTMLImageElement | HTMLVideoElement | HTMLCanvasElement
): Promise<number[][]> {
  const faceapi = await loadFaceModels();
  const el = typeof source === 'string' ? await loadImageElement(source) : source;
  const canvas = normalizeToCanvas(el, 720);

  const detectBest = async (targetCanvas: HTMLCanvasElement) => {
    let dets = await faceapi
      .detectAllFaces(targetCanvas, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.35, maxResults: 10 }))
      .withFaceLandmarks(false)
      .withFaceDescriptors();

    if (dets.length === 0) {
      await ensureTinyDetector(faceapi);
      dets = await faceapi
        .detectAllFaces(targetCanvas, new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.35 }))
        .withFaceLandmarks(false)
        .withFaceDescriptors();
    }
    if (dets.length === 0) return null;

    let best = dets[0];
    let bestScore = best.detection.box.width * best.detection.box.height;
    for (let i = 1; i < dets.length; i++) {
      const area = dets[i].detection.box.width * dets[i].detection.box.height;
      if (area > bestScore) {
        best = dets[i];
        bestScore = area;
      }
    }
    return l2NormalizeAndRound(best.descriptor);
  };

  const primary = await detectBest(canvas);
  if (!primary) return [];

  const out: number[][] = [primary];
  try {
    const mirrored = await detectBest(flipCanvasHorizontally(canvas));
    if (mirrored) out.push(mirrored);
  } catch { }
  return out;
}

export async function extractSingleFaceDescriptor(
  source: string | HTMLImageElement | HTMLVideoElement | HTMLCanvasElement
): Promise<number[] | null> {
  const list = await extractSingleFaceDescriptors(source);
  return list[0] || null;
}

export interface BatchFaceIndexEntry {
  mediaId: string;
  descriptors: number[][];
  boxes: FaceNormBox[];
}

export async function indexEventFacesBatch(
  mediaIds: string[],
  resolveUrls: (mediaId: string) => { thumbUrl?: string | null; previewUrl?: string | null },
  onProgress?: (done: number, total: number) => void
): Promise<BatchFaceIndexEntry[]> {
  if (mediaIds.length === 0) return [];
  await loadFaceModels();

  const queue = [...mediaIds];
  const total = queue.length;
  let done = 0;
  onProgress?.(0, total);
  const results: BatchFaceIndexEntry[] = [];

  // Two parallel workers balance network image fetch with smooth WebGL execution
  const worker = async () => {
    while (queue.length > 0) {
      const mediaId = queue.shift();
      if (!mediaId) break;
      const { thumbUrl, previewUrl } = resolveUrls(mediaId);
      const primary = thumbUrl || previewUrl;
      if (primary) {
        try {
          let details = await extractAllFacesDetailed(primary);
          if (details.descriptors.length === 0 && previewUrl && previewUrl !== primary) {
            details = await extractAllFacesDetailed(previewUrl);
          }
          results.push({
            mediaId,
            descriptors: details.descriptors,
            boxes: details.boxes
          });
        } catch {
          // Leave failed network reads unindexed so they can retry cleanly next scan
        }
      }
      done += 1;
      onProgress?.(done, total);
    }
  };

  await Promise.all([worker(), worker()]);
  return results;
}

export interface PersonCluster {
  clusterId: string;
  label: string;
  representativeDescriptor: number[];
  mediaIds: string[];
  coverMediaId: string;
  coverBox?: FaceNormBox;
  photoCount: number;
}

export function clusterFacesByPerson(
  entries: Array<{ mediaId: string; descriptors: number[][]; boxes?: FaceNormBox[] }>,
  threshold = 0.38
): PersonCluster[] {
  const clusters: Array<{
    centroid: number[];
    vectors: number[][];
    mediaIdSet: Set<string>;
    coverMediaId: string;
    coverBox?: FaceNormBox;
    coverArea: number;
  }> = [];

  for (const entry of entries) {
    if (!entry.mediaId || !Array.isArray(entry.descriptors) || entry.descriptors.length === 0) continue;
    for (let fIdx = 0; fIdx < entry.descriptors.length; fIdx++) {
      const vec = entry.descriptors[fIdx];
      if (!Array.isArray(vec) || vec.length < 64) continue;
      const box = entry.boxes?.[fIdx];
      const boxArea = box ? box[2] * box[3] : 0;

      let bestIdx = -1;
      let bestDist = Number.POSITIVE_INFINITY;

      for (let i = 0; i < clusters.length; i++) {
        const centroidDist = euclideanDistance(vec, clusters[i].centroid);
        if (centroidDist > threshold + 0.04) continue;
        // Verify closeness to actual faces in the cluster to prevent drift/chaining
        let minMemberDist = centroidDist;
        for (const memberVec of clusters[i].vectors) {
          const d = euclideanDistance(vec, memberVec);
          if (d < minMemberDist) minMemberDist = d;
        }
        if (minMemberDist <= threshold && centroidDist <= threshold + 0.03 && minMemberDist < bestDist) {
          bestDist = minMemberDist;
          bestIdx = i;
        }
      }

      if (bestIdx >= 0) {
        const target = clusters[bestIdx];
        target.mediaIdSet.add(entry.mediaId);
        target.vectors.push(vec);
        const count = target.vectors.length;
        for (let d = 0; d < target.centroid.length; d++) {
          target.centroid[d] = (target.centroid[d] * (count - 1) + vec[d]) / count;
        }
        // Normalize running centroid to keep distances calibrated
        let normSq = 0;
        for (let d = 0; d < target.centroid.length; d++) normSq += target.centroid[d] * target.centroid[d];
        const norm = Math.sqrt(normSq) || 1;
        for (let d = 0; d < target.centroid.length; d++) target.centroid[d] /= norm;

        if (box && boxArea > target.coverArea) {
          target.coverMediaId = entry.mediaId;
          target.coverBox = box;
          target.coverArea = boxArea;
        }
      } else {
        clusters.push({
          centroid: [...vec],
          vectors: [vec],
          mediaIdSet: new Set([entry.mediaId]),
          coverMediaId: entry.mediaId,
          coverBox: box,
          coverArea: boxArea
        });
      }
    }
  }

  return clusters
    .map((c, idx) => ({
      clusterId: `person_${idx + 1}`,
      label: `Person ${idx + 1}`,
      representativeDescriptor: l2NormalizeAndRound(c.centroid),
      mediaIds: Array.from(c.mediaIdSet),
      coverMediaId: c.coverMediaId,
      coverBox: c.coverBox,
      photoCount: c.mediaIdSet.size
    }))
    .sort((a, b) => b.photoCount - a.photoCount)
    .map((c, idx) => ({
      ...c,
      label: `Person ${idx + 1}`
    }));
}

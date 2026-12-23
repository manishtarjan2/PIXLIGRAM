export type FaceApiModule = typeof import('@vladmandic/face-api');

let faceApiPromise: Promise<FaceApiModule> | null = null;
let modelsLoadedPromise: Promise<FaceApiModule> | null = null;
let ssdLoadedPromise: Promise<void> | null = null;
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
    const loadCore = async (uri: string) => {
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(uri),
        faceapi.nets.faceLandmark68TinyNet.loadFromUri(uri),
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

async function ensureSsdDetector(faceapi: FaceApiModule): Promise<void> {
  if (!ssdLoadedPromise) {
    ssdLoadedPromise = faceapi.nets.ssdMobilenetv1
      .loadFromUri(activeModelUri)
      .catch(() => faceapi.nets.ssdMobilenetv1.loadFromUri(CDN_MODEL_URI))
      .then(() => undefined);
  }
  return ssdLoadedPromise;
}

function roundDescriptor(vec: Float32Array | number[]): number[] {
  const out = new Array<number>(vec.length);
  for (let i = 0; i < vec.length; i++) {
    out[i] = Math.round(vec[i] * 10000) / 10000;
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
    img.onload = () => {
      window.clearTimeout(timer);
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
  maxEdge = 960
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

export async function extractAllFaceDescriptors(
  source: string | HTMLImageElement | HTMLVideoElement | HTMLCanvasElement
): Promise<number[][]> {
  const faceapi = await loadFaceModels();
  const el = typeof source === 'string' ? await loadImageElement(source) : source;
  const canvas = normalizeToCanvas(el, 512);

  const detections = await faceapi
    .detectAllFaces(canvas, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.36 }))
    .withFaceLandmarks(true)
    .withFaceDescriptors();

  return detections.map(d => roundDescriptor(d.descriptor));
}

export async function extractSingleFaceDescriptor(
  source: string | HTMLImageElement | HTMLVideoElement | HTMLCanvasElement
): Promise<number[] | null> {
  const faceapi = await loadFaceModels();
  const el = typeof source === 'string' ? await loadImageElement(source) : source;
  const canvas = normalizeToCanvas(el, 640);

  let detections = await faceapi
    .detectAllFaces(canvas, new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.3 }))
    .withFaceLandmarks(true)
    .withFaceDescriptors();

  if (detections.length === 0) {
    await ensureSsdDetector(faceapi);
    detections = await faceapi
      .detectAllFaces(canvas, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.38, maxResults: 10 }))
      .withFaceLandmarks(true)
      .withFaceDescriptors();
  }

  if (detections.length === 0) return null;

  // Prefer the most prominent face in the frame
  let best = detections[0];
  let bestArea = best.detection.box.width * best.detection.box.height;
  for (let i = 1; i < detections.length; i++) {
    const area = detections[i].detection.box.width * detections[i].detection.box.height;
    if (area > bestArea) {
      best = detections[i];
      bestArea = area;
    }
  }
  return roundDescriptor(best.descriptor);
}

export interface PersonCluster {
  clusterId: string;
  label: string;
  representativeDescriptor: number[];
  mediaIds: string[];
  coverMediaId: string;
  photoCount: number;
}

export function clusterFacesByPerson(
  entries: Array<{ mediaId: string; descriptors: number[][] }>,
  threshold = 0.54
): PersonCluster[] {
  const clusters: Array<{
    centroid: number[];
    count: number;
    mediaIdSet: Set<string>;
    coverMediaId: string;
  }> = [];

  for (const entry of entries) {
    if (!entry.mediaId || !Array.isArray(entry.descriptors) || entry.descriptors.length === 0) continue;
    for (const vec of entry.descriptors) {
      if (!Array.isArray(vec) || vec.length < 64) continue;
      let bestIdx = -1;
      let bestDist = Number.POSITIVE_INFINITY;

      for (let i = 0; i < clusters.length; i++) {
        const dist = euclideanDistance(vec, clusters[i].centroid);
        if (dist <= threshold && dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      }

      if (bestIdx >= 0) {
        const target = clusters[bestIdx];
        target.mediaIdSet.add(entry.mediaId);
        // Running mean keeps centroid accurate across angles/lighting
        const nextCount = target.count + 1;
        for (let d = 0; d < target.centroid.length; d++) {
          target.centroid[d] = (target.centroid[d] * target.count + vec[d]) / nextCount;
        }
        target.count = nextCount;
      } else {
        clusters.push({
          centroid: [...vec],
          count: 1,
          mediaIdSet: new Set([entry.mediaId]),
          coverMediaId: entry.mediaId
        });
      }
    }
  }

  return clusters
    .map((c, idx) => ({
      clusterId: `person_${idx + 1}`,
      label: `Person ${idx + 1}`,
      representativeDescriptor: roundDescriptor(c.centroid),
      mediaIds: Array.from(c.mediaIdSet),
      coverMediaId: c.coverMediaId,
      photoCount: c.mediaIdSet.size
    }))
    .sort((a, b) => b.photoCount - a.photoCount)
    .map((c, idx) => ({
      ...c,
      label: `Person ${idx + 1}`
    }));
}

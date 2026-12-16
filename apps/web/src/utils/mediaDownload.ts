const DOWNLOAD_CHUNK_BYTES = 2.5 * 1024 * 1024; // 2.5 MB stays safely under serverless 4.5 MB payload cap

function triggerBlobSave(blob: Blob, filename: string): void {
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filename || 'PixLix_download';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);
}

async function extractFetchErrorMessage(res: Response): Promise<string> {
  try {
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = await res.json();
      if (data?.error) return String(data.error);
      if (data?.message) return String(data.message);
    } else {
      const text = await res.text();
      if (text && text.length < 300) {
        try {
          const parsed = JSON.parse(text);
          if (parsed?.error) return String(parsed.error);
        } catch {
          return text;
        }
      }
    }
  } catch { }
  if (res.status === 401 || res.status === 403) {
    return 'Session expired or unauthorized for this download. Please sign in again.';
  }
  if (res.status === 404) {
    return 'Media file was not found on storage.';
  }
  if (res.status === 410) {
    return 'Download link expired. Please re-open the gallery or purchase receipt.';
  }
  return `Download failed (HTTP ${res.status})`;
}

function parseContentRangeHeader(headerVal: string | null): { start: number; end: number; total: number } | null {
  if (!headerVal) return null;
  const match = headerVal.match(/bytes\s+(\d+)-(\d+)\/(\d+|\*)/i);
  if (!match) return null;
  const start = Number(match[1]);
  const end = Number(match[2]);
  const total = match[3] === '*' ? 0 : Number(match[3]);
  if (!Number.isFinite(start) || !Number.isFinite(end) || !Number.isFinite(total) || total <= 0) {
    return null;
  }
  return { start, end, total };
}

export async function downloadMediaFile(
  url: string,
  filename: string,
  opts?: {
    expectedSize?: number;
    onProgress?: (pct: number) => void;
    headers?: Record<string, string>;
  }
): Promise<void> {
  if (!url) throw new Error('Download URL is missing');
  const cleanHeaders: Record<string, string> = { ...(opts?.headers || {}) };
  const chunkEnd = DOWNLOAD_CHUNK_BYTES - 1;

  // Always start with a Range request so large originals (>4.5 MB) stream seamlessly in chunks
  // while small files (<2.5 MB) finish in a single 206 or 200 response.
  const firstRes = await fetch(url, {
    headers: {
      ...cleanHeaders,
      Range: `bytes=0-${chunkEnd}`
    }
  });

  if (firstRes.status === 200) {
    const contentType = firstRes.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const errMsg = await extractFetchErrorMessage(firstRes);
      throw new Error(errMsg);
    }
    opts?.onProgress?.(100);
    const blob = await firstRes.blob();
    triggerBlobSave(blob, filename);
    return;
  }

  if (firstRes.status === 416) {
    const fallbackRes = await fetch(url, { headers: cleanHeaders });
    if (!fallbackRes.ok) {
      throw new Error(await extractFetchErrorMessage(fallbackRes));
    }
    opts?.onProgress?.(100);
    const blob = await fallbackRes.blob();
    triggerBlobSave(blob, filename);
    return;
  }

  if (!firstRes.ok) {
    throw new Error(await extractFetchErrorMessage(firstRes));
  }

  const contentType = firstRes.headers.get('content-type') || 'application/octet-stream';
  const rangeMeta = parseContentRangeHeader(firstRes.headers.get('content-range'));
  const firstChunk = await firstRes.arrayBuffer();

  if (!rangeMeta || rangeMeta.end + 1 >= rangeMeta.total) {
    opts?.onProgress?.(100);
    triggerBlobSave(new Blob([firstChunk], { type: contentType }), filename);
    return;
  }

  const totalBytes = rangeMeta.total;
  const parts: ArrayBuffer[] = [firstChunk];
  let offset = rangeMeta.end + 1;
  opts?.onProgress?.(Math.min(99, Math.round((offset / totalBytes) * 100)));

  while (offset < totalBytes) {
    const nextEnd = Math.min(totalBytes - 1, offset + DOWNLOAD_CHUNK_BYTES - 1);
    const chunkRes = await fetch(url, {
      headers: {
        ...cleanHeaders,
        Range: `bytes=${offset}-${nextEnd}`
      }
    });

    if (!chunkRes.ok) {
      throw new Error(await extractFetchErrorMessage(chunkRes));
    }

    const buf = await chunkRes.arrayBuffer();
    if (buf.byteLength === 0) break;
    parts.push(buf);
    offset += buf.byteLength;
    opts?.onProgress?.(Math.min(100, Math.round((offset / totalBytes) * 100)));
  }

  opts?.onProgress?.(100);
  triggerBlobSave(new Blob(parts, { type: contentType }), filename);
}

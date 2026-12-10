import LZString from 'lz-string';
import type { SharePayload } from '../types/acoustic';

export interface ShortShareResult {
  url: string;
  id: string;
  isShort: boolean;
}

const shortUrlCache = new Map<string, ShortShareResult>();

export function encodeSharePayload(payload: SharePayload): string {
  const json = JSON.stringify(payload);
  return LZString.compressToEncodedURIComponent(json);
}

export function decodeSharePayload(encoded: string): SharePayload | null {
  try {
    const json = LZString.decompressFromEncodedURIComponent(encoded);
    if (!json) return null;
    const parsed = JSON.parse(json) as SharePayload;
    if (!parsed || !parsed.room || !Array.isArray(parsed.speakers)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function buildShareUrl(payload: SharePayload): string {
  const encoded = encodeSharePayload(payload);
  const base = `${window.location.origin}/`;
  return `${base}#h5=${encoded}`;
}

export function parseShareFromLocation(): SharePayload | null {
  const hash = window.location.hash || '';
  const match = hash.match(/#h5=(.+)$/);
  if (!match) return null;
  return decodeSharePayload(match[1]);
}

export function parseShortIdFromLocation(): string | null {
  const pathname = window.location.pathname || '';
  const match = pathname.match(/^\/s\/([a-z0-9]{6,16})\/?$/i);
  return match ? match[1].toLowerCase() : null;
}

export async function createShortShareUrl(
  payload: SharePayload,
  signal?: AbortSignal
): Promise<ShortShareResult> {
  const canonical = JSON.stringify(payload);
  const cached = shortUrlCache.get(canonical);
  if (cached) return cached;

  try {
    const res = await fetch('/api/share', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: canonical,
      signal
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as { id?: string; shortPath?: string };
    if (!data?.id || !data?.shortPath) {
      throw new Error('Invalid share response');
    }
    const result: ShortShareResult = {
      url: `${window.location.origin}${data.shortPath}`,
      id: data.id,
      isShort: true
    };
    shortUrlCache.set(canonical, result);
    return result;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return {
      url: buildShareUrl(payload),
      id: '',
      isShort: false
    };
  }
}

export async function fetchShortSharePayload(
  id: string,
  signal?: AbortSignal
): Promise<SharePayload | null> {
  try {
    const res = await fetch(`/api/share/${encodeURIComponent(id)}`, { signal });
    if (!res.ok) return null;
    const parsed = (await res.json()) as SharePayload;
    if (!parsed || !parsed.room || !Array.isArray(parsed.speakers)) return null;
    return parsed;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return null;
  }
}

import LZString from 'lz-string';
import type { SharePayload } from '../types/acoustic';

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
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#h5=${encoded}`;
}

export function parseShareFromLocation(): SharePayload | null {
  const hash = window.location.hash || '';
  const match = hash.match(/#h5=(.+)$/);
  if (!match) return null;
  return decodeSharePayload(match[1]);
}

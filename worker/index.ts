interface KvPutOptions {
  expirationTtl?: number;
}

interface KvNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: KvPutOptions): Promise<void>;
}

interface FetcherLike {
  fetch(request: Request): Promise<Response>;
}

interface WorkerEnv {
  H5_SHARES: KvNamespaceLike;
  ASSETS: FetcherLike;
}

// Unambiguous lowercase alphanumeric alphabet (excludes 0, o, 1, l, i)
const ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';
const SHORT_ID_LEN = 7;
const MAX_PAYLOAD_BYTES = 256 * 1024;
const TTL_SECONDS = 60 * 60 * 24 * 180; // 180 days

async function hashToShortId(input: string, salt = ''): Promise<string> {
  const bytes = new TextEncoder().encode(salt ? `${salt}:${input}` : input);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  let out = '';
  for (let i = 0; i < SHORT_ID_LEN; i++) {
    out += ALPHABET[digest[i] % ALPHABET.length];
  }
  return out;
}

function jsonResponse(data: unknown, status = 200, cacheControl = 'no-store'): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': cacheControl
    }
  });
}

async function handleCreateShare(request: Request, env: WorkerEnv): Promise<Response> {
  if (!env.H5_SHARES) {
    return jsonResponse({ error: 'kv_not_configured' }, 503);
  }

  let rawBody = '';
  try {
    rawBody = await request.text();
  } catch {
    return jsonResponse({ error: 'invalid_body' }, 400);
  }

  if (!rawBody || rawBody.length > MAX_PAYLOAD_BYTES) {
    return jsonResponse({ error: 'payload_too_large' }, 413);
  }

  let parsed: { room?: unknown; speakers?: unknown } | null = null;
  try {
    parsed = JSON.parse(rawBody) as { room?: unknown; speakers?: unknown };
  } catch {
    return jsonResponse({ error: 'invalid_json' }, 400);
  }

  if (!parsed || typeof parsed !== 'object' || !parsed.room || !Array.isArray(parsed.speakers)) {
    return jsonResponse({ error: 'invalid_share_payload' }, 400);
  }

  const canonical = JSON.stringify(parsed);

  // Deterministic ID so identical designs reuse the same short link; re-salt only on rare hash collision
  let id = await hashToShortId(canonical);
  for (let attempt = 0; attempt < 4; attempt++) {
    const existing = await env.H5_SHARES.get(id);
    if (!existing || existing === canonical) {
      break;
    }
    id = await hashToShortId(canonical, `c${attempt + 1}`);
  }

  await env.H5_SHARES.put(id, canonical, { expirationTtl: TTL_SECONDS });

  return jsonResponse({
    id,
    shortPath: `/s/${id}`,
    ttlDays: 180
  });
}

async function handleGetShare(id: string, env: WorkerEnv): Promise<Response> {
  if (!env.H5_SHARES) {
    return jsonResponse({ error: 'kv_not_configured' }, 503);
  }

  const stored = await env.H5_SHARES.get(id);
  if (!stored) {
    return jsonResponse({ error: 'not_found' }, 404);
  }

  return new Response(stored, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600'
    }
  });
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === '/api/share' && request.method === 'POST') {
      return handleCreateShare(request, env);
    }

    const getMatch = pathname.match(/^\/api\/share\/([a-z0-9]{6,16})$/i);
    if (getMatch && request.method === 'GET') {
      return handleGetShare(getMatch[1].toLowerCase(), env);
    }

    if (pathname.startsWith('/api/')) {
      return jsonResponse({ error: 'not_found' }, 404);
    }

    return env.ASSETS.fetch(request);
  }
};

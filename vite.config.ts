import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';

const SHORT_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';

function hashShortId(input: string, salt = ''): string {
  const digest = crypto.createHash('sha256').update(salt ? `${salt}:${input}` : input).digest();
  let out = '';
  for (let i = 0; i < 7; i++) {
    out += SHORT_ALPHABET[digest[i] % SHORT_ALPHABET.length];
  }
  return out;
}

function localShareApiPlugin(): Plugin {
  const store = new Map<string, string>();

  const attachMiddleware = (
    middlewares: { use: (fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void }
  ) => {
    middlewares.use((req, res, next) => {
      const url = (req.url || '').split('?')[0];

      if (url === '/api/share' && req.method === 'POST') {
        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', () => {
          try {
            const raw = Buffer.concat(chunks).toString('utf8');
            const parsed = JSON.parse(raw) as { room?: unknown; speakers?: unknown };
            if (!parsed || !parsed.room || !Array.isArray(parsed.speakers)) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.end(JSON.stringify({ error: 'invalid_share_payload' }));
              return;
            }
            const canonical = JSON.stringify(parsed);
            let id = hashShortId(canonical);
            for (let i = 0; i < 4; i++) {
              const existing = store.get(id);
              if (!existing || existing === canonical) break;
              id = hashShortId(canonical, `c${i + 1}`);
            }
            store.set(id, canonical);
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ id, shortPath: `/s/${id}`, ttlDays: 180 }));
          } catch {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'invalid_json' }));
          }
        });
        return;
      }

      const getMatch = url.match(/^\/api\/share\/([a-z0-9]{6,16})$/i);
      if (getMatch && req.method === 'GET') {
        const id = getMatch[1].toLowerCase();
        const stored = store.get(id);
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        if (!stored) {
          res.statusCode = 404;
          res.end(JSON.stringify({ error: 'not_found' }));
        } else {
          res.statusCode = 200;
          res.end(stored);
        }
        return;
      }

      next();
    });
  };

  return {
    name: 'aura-local-share-api',
    configureServer(server) {
      attachMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares);
    }
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localShareApiPlugin()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-three',
              test: /node_modules[\\/]three[\\/]/,
              priority: 20
            },
            {
              name: 'vendor-react',
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 15
            },
            {
              name: 'vendor-icons',
              test: /node_modules[\\/]lucide-react[\\/]/,
              priority: 10
            },
            {
              name: 'vendor-share',
              test: /node_modules[\\/](qrcode|lz-string)[\\/]/,
              priority: 10
            }
          ]
        }
      }
    }
  }
});

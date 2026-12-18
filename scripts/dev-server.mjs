/* ===========================================
   Local dev server: tĩnh public/ + API Turso
   Dùng cho `npm run web` và Electron (main.cjs import startServer).
   =========================================== */
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleApi } from '../src/api.mjs';
import { loadLocalEnv } from '../src/env.mjs';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const PUBLIC_DIR = path.join(ROOT, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp'
};

export async function startServer({ port = 0, host = '127.0.0.1' } = {}) {
  const env = loadLocalEnv(ROOT);

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

      if (url.pathname.startsWith('/api/')) {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const raw = chunks.length ? Buffer.concat(chunks) : null;

        const headers = new Headers();
        for (const [key, value] of Object.entries(req.headers)) {
          if (value === undefined) continue;
          if (Array.isArray(value)) value.forEach(v => headers.append(key, String(v)));
          else headers.set(key, String(value));
        }

        const request = new Request(url.toString(), {
          method: req.method,
          headers,
          body: raw ? new Uint8Array(raw) : undefined
        });
        const response = await handleApi(request, env);
        res.writeHead(response.status, Object.fromEntries(response.headers.entries()));
        res.end(Buffer.from(await response.arrayBuffer()));
        return;
      }

      // Static assets + SPA fallback
      let filePath = path.join(PUBLIC_DIR, decodeURIComponent(url.pathname));
      if (!filePath.startsWith(PUBLIC_DIR)) {
        res.writeHead(403); res.end('Forbidden'); return;
      }
      try {
        const stat = await fs.stat(filePath);
        if (stat.isDirectory()) filePath = path.join(filePath, 'index.html');
      } catch {
        filePath = path.join(PUBLIC_DIR, 'index.html');
      }
      const data = await fs.readFile(filePath);
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-cache'
      });
      res.end(data);
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: e.message || 'Lỗi máy chủ' }));
    }
  });

  await new Promise(resolve => server.listen(port, host, resolve));
  const actualPort = server.address().port;
  return {
    server,
    port: actualPort,
    close: () => new Promise(resolve => server.close(resolve))
  };
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]).endsWith('dev-server.mjs');
if (invokedDirectly) {
  const { port } = await startServer({
    port: Number(process.env.PORT) || 8765,
    host: '0.0.0.0'
  });
  console.log(`FreeQuiz dang chay tai http://localhost:${port}`);
}

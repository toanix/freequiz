import { handleApi } from './api.mjs';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // API dùng chung (dữ liệu lưu trong Turso, secrets nằm ở Worker)
    if (url.pathname.startsWith('/api/')) {
      return handleApi(request, env, ctx);
    }

    // Serve static assets (Cloudflare Workers Assets binding)
    const res = await env.ASSETS.fetch(request);

    // SPA-friendly fallback (safe even with hash routing)
    if (res.status === 404 && request.method === 'GET') {
      const accept = request.headers.get('Accept') || '';
      if (accept.includes('text/html')) {
        const indexUrl = new URL('/index.html', url.origin);
        return env.ASSETS.fetch(new Request(indexUrl, request));
      }
    }

    return res;
  }
};

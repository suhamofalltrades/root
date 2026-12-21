/**
 * Tiny dependency-free static server with a live blog endpoint.
 *
 *   npm start            # http://localhost:8765
 *   PORT=8080 npm start  # custom port
 *
 * /api/blogs scans resources/blogs/*.html on every request, so new entries
 * appear without a rebuild. Static hosts should instead run:
 *   npm run index:blogs
 * which writes resources/blogs/manifest.json for the no-build blog page.
 */

import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { listBlogs } from './scripts/blog-parser.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)));
const port = Number.parseInt(process.env.PORT || '8765', 10);
const blogDir = path.join(root, 'resources/blogs');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: https:",
    "connect-src 'self' https://api.github.com",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
  ].join('; '),
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...SECURITY_HEADERS,
  });
  res.end(body);
}

function sendText(res, status, text, contentType = 'text/plain; charset=utf-8') {
  const body = String(text);
  res.writeHead(status, {
    'Content-Type': contentType,
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...SECURITY_HEADERS,
  });
  res.end(body);
}

function resolvePath(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const resolved = path.resolve(root, `.${decoded}`);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    return null;
  }
  return resolved;
}

function cacheHeaders(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (['.html', '.css', '.js', '.mjs', '.json'].includes(ext)) {
    return 'no-cache, must-revalidate';
  }
  if (['.svg', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.woff', '.woff2', '.ttf'].includes(ext)) {
    return 'public, max-age=86400';
  }
  return 'no-cache, must-revalidate';
}

async function serveFile(res, filePath, method) {
  let info;
  try {
    info = await stat(filePath);
  } catch {
    return false;
  }
  if (!info.isFile()) return false;

  const ext = path.extname(filePath).toLowerCase();
  const headers = {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': info.size,
    'Cache-Control': cacheHeaders(filePath),
    'Last-Modified': info.mtime.toUTCString(),
    ...SECURITY_HEADERS,
  };

  if (method === 'HEAD') {
    res.writeHead(200, headers);
    res.end();
    return true;
  }

  res.writeHead(200, headers);
  createReadStream(filePath).on('error', () => {
    if (!res.headersSent) res.destroy();
  }).pipe(res);
  return true;
}

async function handleApi(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  if (pathname === '/api/health') {
    sendJson(res, 200, { ok: true, uptime: Number(process.uptime().toFixed(2)) });
    return;
  }

  if (pathname === '/api/blogs') {
    try {
      const { posts, warnings } = await listBlogs(blogDir);
      sendJson(res, 200, {
        count: posts.length,
        generatedAt: new Date().toISOString(),
        posts,
        warnings,
      });
    } catch (error) {
      sendJson(res, 500, {
        error: 'Could not read blog index',
        message: error?.message || String(error),
      });
    }
    return;
  }

  sendJson(res, 404, { error: 'Not found' });
}

const server = createServer(async (req, res) => {
  try {
    const rawPath = (req.url || '/').split('?')[0];
    let decodedRaw = rawPath;
    try {
      decodedRaw = decodeURIComponent(rawPath);
    } catch {
      sendText(res, 403, 'Forbidden');
      return;
    }
    if (rawPath.split('/').includes('..') || decodedRaw.split('/').includes('..')) {
      sendText(res, 403, 'Forbidden');
      return;
    }

    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    if (pathname === '/api/blogs' || pathname === '/api/health') {
      await handleApi(req, res, pathname);
      return;
    }

    if (pathname === '/blog/') {
      res.writeHead(301, {
        Location: `/blog${url.search}`,
        'Cache-Control': 'no-cache',
        ...SECURITY_HEADERS,
      });
      res.end();
      return;
    }

    if (pathname === '/blog') {
      const served = await serveFile(res, path.join(root, 'blog.html'), req.method);
      if (served) return;
      res.writeHead(301, {
        Location: '/blog.html',
        'Cache-Control': 'public, max-age=3600',
        ...SECURITY_HEADERS,
      });
      res.end();
      return;
    }

    let filePath = resolvePath(pathname);
    if (!filePath) {
      sendText(res, 403, 'Forbidden');
      return;
    }

    if (pathname.endsWith('/')) {
      filePath = path.join(filePath, 'index.html');
    }

    const served = await serveFile(res, filePath, req.method);
    if (served) return;

    // Friendly directory fallback for /blog/ and similar.
    if (pathname.endsWith('/')) {
      const index = path.join(filePath, 'index.html');
      if (await serveFile(res, index, req.method)) return;
    }

    sendText(res, 404, 'Not found', 'text/html; charset=utf-8');
  } catch (error) {
    console.error('[server]', error);
    if (!res.headersSent) {
      sendText(res, 500, 'Internal server error', 'text/plain; charset=utf-8');
    } else {
      res.destroy();
    }
  }
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Portfolio running: http://localhost:${port}/blog`);
  console.log(`Blog endpoint:      http://localhost:${port}/api/blogs`);
  console.log(`Blog index:         http://localhost:${port}/blog.html`);
});
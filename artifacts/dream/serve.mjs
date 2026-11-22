import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./dist/public/', import.meta.url)).replace(/\/$/, '');
const port = Number(process.env.PORT);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('PORT must be a valid TCP port');
await stat(resolve(root, 'index.html'));

const mime = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.mjs':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.json':'application/json', '.map':'application/json',
  '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg',
  '.webp':'image/webp', '.avif':'image/avif', '.ico':'image/x-icon', '.gif':'image/gif',
  '.woff':'font/woff', '.woff2':'font/woff2', '.ttf':'font/ttf', '.mp4':'video/mp4',
  '.webm':'video/webm', '.pdf':'application/pdf', '.txt':'text/plain; charset=utf-8', '.xml':'application/xml',
};
// Vite uses its own /assets directory for content-fingerprinted filenames.
const hashedAsset = /^\/assets\/[^/]+-[A-Za-z0-9_-]{8}\.[a-z0-9]+$/i;
async function fileInfo(filename) {
  try {
    const info = await stat(filename);
    return info.isFile() ? info : null;
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
    throw error;
  }
}
function end(res, status) {
  res.writeHead(status, { 'Cache-Control':'no-cache' }).end();
}

createServer(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return end(res, 405);
  }
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://local').pathname);
  } catch {
    return end(res, 400);
  }
  const emailGate = pathname === '/auth/email' || pathname === '/auth/email/';
  let filename = resolve(root, `.${pathname}`);
  if ((filename !== root && !filename.startsWith(root + sep)) || /[\x00\\]/.test(pathname)) return end(res, 400);
  try {
    let info = await fileInfo(filename);
    // An unknown client route should load the fresh app. A missing file
    // should stay a 404, not return index.html as a script or stylesheet.
    if (!info) {
      if (extname(pathname) || pathname.startsWith('/assets/') || /^\/api(?:\/|$)/.test(pathname)) return end(res, 404);
      filename = resolve(root, 'index.html');
      info = await stat(filename);
      pathname = '/index.html';
    }
    const ext = extname(filename).toLowerCase();
    const cache = emailGate ? 'no-store' : ext !== '.html' && hashedAsset.test(pathname)
      ? 'public, max-age=31536000, immutable' : 'no-cache';
    const etag = `W/"${info.size.toString(16)}-${Math.trunc(info.mtimeMs).toString(16)}"`;
    res.setHeader('Cache-Control', cache);
    res.setHeader('ETag', etag);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (emailGate) {
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    }
    if (!emailGate && req.headers['if-none-match']?.split(',').some(value => value.trim() === etag || value.trim() === '*')) {
      return res.writeHead(304).end();
    }
    res.writeHead(200, { 'Content-Type':mime[ext] ?? 'application/octet-stream', 'Content-Length':info.size });
    if (req.method === 'HEAD') return res.end();
    createReadStream(filename).on('error', error => res.destroy(error)).pipe(res);
  } catch (error) {
    console.error('Unable to serve Dream web file', error.code ?? error.name);
    if (!res.headersSent) end(res, 500);
    else res.destroy();
  }
}).listen(port, '0.0.0.0', () => console.log(`Dream web listening on ${port}`));

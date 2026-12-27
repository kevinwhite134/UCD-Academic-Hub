// Local stand-in for Vercel: serves public/ and api/, storing data in web/.data.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
process.env.HUB_DATA_DIR ??= path.join(root, '.data');
const routes = {
  '/api/session': await import('./api/session.js'),
  '/api/sync': await import('./api/sync.js'),
};
const { headers: [{ headers }] } = JSON.parse(await readFile(path.join(root, 'vercel.json'), 'utf8'));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json',
};

async function respond(request) {
  const { pathname } = new URL(request.url);
  if (routes[pathname]) {
    return routes[pathname][request.method]?.(request) ?? new Response(null, { status: 405 });
  }
  const file = path.join(root, 'public', path.normalize(pathname === '/' ? '/index.html' : pathname));
  try {
    return new Response(await readFile(file), { headers: { 'Content-Type': TYPES[path.extname(file)] ?? 'text/plain' } });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}

const port = Number(process.env.PORT ?? 3000);
createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const response = await respond(new Request(`http://${req.headers.host}${req.url}`, {
    method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined,
  }));
  headers.forEach(({ key, value }) => res.setHeader(key, value));
  response.headers.forEach((value, key) => res.setHeader(key, value));
  res.writeHead(response.status).end(Buffer.from(await response.arrayBuffer()));
}).listen(port, () => console.log(`Academic Hub: http://localhost:${port}`));

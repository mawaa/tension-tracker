import http from 'node:http';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const types = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript',
  webmanifest: 'application/manifest+json', svg: 'image/svg+xml', png: 'image/png' };
const port = Number(process.env.TRACKER_PORT || 4173);

http.createServer(async (request, response) => {
  try {
    const { pathname } = new URL(request.url, 'http://localhost');
    const path = pathname.endsWith('/') ? pathname + 'index.html' : pathname;
    if (!/^\/(?:[\w-]+\/)*[\w-]+\.(html|css|js|webmanifest|svg|png)$/.test(path)) throw new Error();
    const data = await readFile(new URL('.' + path, root));
    response.writeHead(200, { 'Content-Type': types[path.split('.').pop()], 'Cache-Control': 'no-cache' });
    response.end(data);
  } catch {
    response.writeHead(404).end();
  }
}).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port));

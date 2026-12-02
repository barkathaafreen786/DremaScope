import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import analyze from '../api/analyze.js';
import status from '../api/status.js';

const root = new URL('../public/', import.meta.url).pathname.replace(/^\/(.:)/, '$1');
const port = Number(process.env.PORT || 4173);
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };

function adapter(response) {
  return {
    setHeader: (key, value) => response.setHeader(key, value),
    status(code) { response.statusCode = code; return this; },
    json(value) { response.setHeader('content-type', 'application/json; charset=utf-8'); response.end(JSON.stringify(value)); return this; }
  };
}

async function body(request) {
  const chunks = []; let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 1024 * 1024) throw new Error('Request body too large');
    chunks.push(chunk);
  }
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : null;
}

createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host}`);
    if (url.pathname === '/api/status') return status(request, adapter(response));
    if (url.pathname === '/api/analyze') {
      request.body = await body(request);
      return analyze(request, adapter(response));
    }
    const relative = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const file = normalize(join(root, relative));
    if (!file.startsWith(normalize(root))) { response.statusCode = 403; return response.end('Forbidden'); }
    const info = await stat(file);
    if (!info.isFile()) throw new Error('Not found');
    response.setHeader('content-type', types[extname(file)] || 'application/octet-stream');
    response.end(await readFile(file));
  } catch (error) {
    response.statusCode = error.message === 'Not found' ? 404 : 500;
    response.end(response.statusCode === 404 ? 'Not found' : 'Local server error');
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`DermaScope local preview: http://127.0.0.1:${port}`);
});

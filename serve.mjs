import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

createServer(async (request, response) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  } catch {
    response.writeHead(400).end('Bad request');
    return;
  }

  const requested = path.resolve(root, `.${pathname}`);
  const relative = path.relative(root, requested);
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    response.writeHead(403).end('Forbidden');
    return;
  }

  // Verzeichnis ohne abschließenden Slash: wie GitHub Pages auf die Slash-Variante umleiten.
  if (
    !pathname.endsWith('/') &&
    (await stat(requested).then(
      info => info.isDirectory(),
      () => false
    ))
  ) {
    response.writeHead(301, { Location: `${pathname}/` }).end();
    return;
  }

  const filename = pathname.endsWith('/') ? path.join(requested, 'index.html') : requested;
  try {
    const body = await readFile(filename);
    response.writeHead(200, {
      'Content-Type': types[path.extname(filename).toLowerCase()] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    response.end(body);
  } catch {
    response.writeHead(404).end('Not found');
  }
}).listen(8080, '127.0.0.1', () => {
  console.log('F-Gase Navigator: http://localhost:8080');
});

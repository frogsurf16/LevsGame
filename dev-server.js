// Simple dev server without deps. Serves static files from project root.
import http from 'http';
import { stat } from 'fs/promises';
import { createReadStream } from 'fs';
import path from 'path';
import url from 'url';

const preferredPort = process.env.PORT ? Number(process.env.PORT) : 5173;
const root = process.cwd();

// Minimal MIME map so the browser knows file types.
const MIME = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function guessContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME[ext] || 'application/octet-stream';
}

function resolvePath(requestUrl) {
  const { pathname } = url.parse(requestUrl);
  const safePath = pathname.replace(/\.\.|~|%7E/g, '');
  return path.join(root, safePath);
}

async function handleRequest(req, res) {
  const targetPath = resolvePath(req.url);
  let filePath = targetPath;

  try {
    const stats = await stat(filePath);
    if (stats.isDirectory()) {
      filePath = path.join(filePath, 'index.html');
    }
  } catch (err) {
    // If file missing, fall back to root index.html
    filePath = path.join(root, 'index.html');
  }

  try {
    const contentType = guessContentType(filePath);
    res.writeHead(200, { 'Content-Type': contentType });
    createReadStream(filePath).pipe(res);
  } catch (err) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  }
}

function startServer(port) {
  const server = http.createServer(handleRequest);

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      const nextPort = port === 0 ? 0 : port + 1;
      console.warn(`Port ${port} is busy, retrying on ${nextPort === 0 ? 'random port' : nextPort}...`);
      startServer(nextPort);
    } else {
      console.error('Server error:', err);
      process.exit(1);
    }
  });

  server.listen(port, () => {
    const address = server.address();
    const actualPort = typeof address === 'string' ? port : address.port;
    console.log(`Dev server running at http://localhost:${actualPort}`);
  });
}

startServer(preferredPort);

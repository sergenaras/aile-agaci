import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { exec } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, 'dist');
const DATA_DIR = path.join(__dirname, 'data');
const TREE_FILE = path.join(DATA_DIR, 'tree.json');
const ORG_FILE = path.join(DATA_DIR, 'org.json');

const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT) || 3456;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 30 * 1024 * 1024) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function openBrowser(url) {
  if (process.env.NO_OPEN === '1') return;
  const platform = process.platform;
  if (platform === 'darwin') {
    exec(`open "${url}"`);
  } else if (platform === 'win32') {
    exec(`cmd /c start "" "${url}"`);
  } else {
    exec(`xdg-open "${url}"`);
  }
}

if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
  console.error('Derlenmiş arayüz bulunamadı. Önce `npm run build` çalıştırın.');
  process.exit(1);
}

const server = http.createServer(async (req, res) => {
  const fullUrl = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  const urlPath = fullUrl.pathname;

  if (urlPath === '/api/tree') {
    const isOrg = fullUrl.searchParams.get('mode') === 'org';
    const dataFile = isOrg ? ORG_FILE : TREE_FILE;
    const tempFile = `${dataFile}.tmp`;

    if (req.method === 'GET') {
      try {
        if (!fs.existsSync(dataFile)) {
          sendJson(res, 200, { exists: false, data: null });
          return;
        }
        const raw = fs.readFileSync(dataFile, 'utf8');
        const data = JSON.parse(raw);
        sendJson(res, 200, { exists: true, data });
      } catch (err) {
        sendJson(res, 500, { error: 'Veri okunamadı' });
      }
      return;
    }

    if (req.method === 'PUT') {
      try {
        const raw = await readRequestBody(req);
        const parsed = JSON.parse(raw);
        const valid = isOrg
          ? parsed && Array.isArray(parsed.members)
          : parsed && Array.isArray(parsed.people);
        if (!valid) {
          sendJson(res, 400, { error: 'Geçersiz veri biçimi' });
          return;
        }
        fs.mkdirSync(DATA_DIR, { recursive: true });
        fs.writeFileSync(tempFile, JSON.stringify(parsed, null, 2), 'utf8');
        fs.renameSync(tempFile, dataFile);
        sendJson(res, 200, { ok: true });
      } catch (err) {
        sendJson(res, 400, { error: 'Veri kaydedilemedi' });
      }
      return;
    }

    sendJson(res, 405, { error: 'Desteklenmeyen yöntem' });
    return;
  }

  const safeRel = path.normalize(urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, ''));
  let filePath = path.join(DIST_DIR, safeRel);
  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  try {
    const content = fs.readFileSync(filePath);
    res.writeHead(200, { 'Content-Type': mime });
    res.end(content);
  } catch {
    res.writeHead(500);
    res.end('Sunucu hatası');
  }
});

server.listen(PORT, HOST, () => {
  const url = `http://${HOST}:${PORT}`;
  console.log(`Aile Ağacı çalışıyor: ${url}`);
  console.log(`Veri klasörü: ${DATA_DIR}`);
  openBrowser(url);
});

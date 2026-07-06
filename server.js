// FastDrop — instantly share files and live text between devices on your Wi-Fi.
// Zero dependencies (Node.js built-ins only). No accounts, no cloud — ephemeral by design.
// Run: node server.js
const http = require('http');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');

const PORT = process.env.PORT || 3210;
const PUBLIC_DIR = path.join(__dirname, 'public');
const UPLOAD_DIR = path.join(__dirname, '.uploads');

// Ephemeral: wipe uploads on every start (empty the folder, keep the folder)
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
for (const f of fs.readdirSync(UPLOAD_DIR)) {
  fs.rmSync(path.join(UPLOAD_DIR, f), { recursive: true, force: true });
}

// In-memory state (cleared on restart)
let sharedText = '';
const files = new Map();   // id -> { id, name, size, time }
const clients = new Set(); // SSE responses

const fileList = () => [...files.values()].sort((a, b) => b.time - a.time);

function broadcast(event, except) {
  const data = `data: ${JSON.stringify(event)}\n\n`;
  for (const res of clients) {
    if (res !== except) res.write(data);
  }
}

function json(res, obj, code = 200) {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(obj));
}

function readBody(req, limit = 300000) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', c => {
      body += c;
      if (body.length > limit) { req.destroy(); reject(new Error('too large')); }
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript',
  '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon'
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;

  try {
    // --- live updates (SSE) ---
    if (p === '/api/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive'
      });
      clients.add(res);
      res.write(`data: ${JSON.stringify({ type: 'init', text: sharedText, files: fileList(), peers: clients.size })}\n\n`);
      broadcast({ type: 'peers', peers: clients.size }, res);
      const ping = setInterval(() => res.write(': ping\n\n'), 25000);
      req.on('close', () => {
        clearInterval(ping);
        clients.delete(res);
        broadcast({ type: 'peers', peers: clients.size });
      });
      return;
    }

    // --- live text ---
    if (p === '/api/text' && req.method === 'POST') {
      const body = await readBody(req);
      const { text } = JSON.parse(body);
      if (typeof text === 'string') {
        sharedText = text.slice(0, 200000);
        broadcast({ type: 'text', text: sharedText, sender: url.searchParams.get('sid') });
      }
      return json(res, { ok: true });
    }

    // --- file upload (raw body, one file per request) ---
    if (p === '/api/upload' && req.method === 'PUT') {
      const name = decodeURIComponent(url.searchParams.get('name') || 'file');
      const id = crypto.randomUUID();
      const dest = fs.createWriteStream(path.join(UPLOAD_DIR, id));
      req.pipe(dest);
      dest.on('finish', () => {
        files.set(id, { id, name, size: dest.bytesWritten, time: Date.now() });
        broadcast({ type: 'files', files: fileList() });
        json(res, { ok: true, id });
      });
      dest.on('error', () => json(res, { ok: false }, 500));
      return;
    }

    if (p === '/api/files' && req.method === 'GET') return json(res, fileList());

    if (p.startsWith('/api/download/')) {
      const meta = files.get(p.slice('/api/download/'.length));
      if (!meta) return json(res, { error: 'not found' }, 404);
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': meta.size,
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(meta.name)}`
      });
      fs.createReadStream(path.join(UPLOAD_DIR, meta.id)).pipe(res);
      return;
    }

    if (p.startsWith('/api/files/') && req.method === 'DELETE') {
      const id = p.slice('/api/files/'.length);
      if (files.has(id)) {
        files.delete(id);
        fs.rm(path.join(UPLOAD_DIR, id), { force: true }, () => {});
        broadcast({ type: 'files', files: fileList() });
      }
      return json(res, { ok: true });
    }

    // --- static ---
    let file = p === '/' ? '/index.html' : p;
    const full = path.join(PUBLIC_DIR, path.normalize(file));
    if (!full.startsWith(PUBLIC_DIR)) return json(res, { error: 'forbidden' }, 403);
    fs.readFile(full, (err, data) => {
      if (err) return json(res, { error: 'not found' }, 404);
      res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream' });
      res.end(data);
    });
  } catch (e) {
    json(res, { error: 'bad request' }, 400);
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('\n  ⚡ FastDrop running (ephemeral — cleared on restart)\n');
  console.log(`  This device:   http://localhost:${PORT}`);
  for (const ifaces of Object.values(os.networkInterfaces())) {
    for (const i of ifaces || []) {
      if (i.family === 'IPv4' && !i.internal) {
        console.log(`  Other devices: http://${i.address}:${PORT}`);
      }
    }
  }
  console.log('');
});

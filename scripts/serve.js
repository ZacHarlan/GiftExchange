#!/usr/bin/env node
// Zero-dependency static dev server for the Gift Exchange app.
// Serves index.html / script.js / style.css from the repo root, plus GET /health.
// The app itself has no backend; this exists so agents, init.sh and Playwright
// have a real URL and health check instead of file:// paths.

// Local preview only: GitHub Pages serves the live site over HTTPS. This process
// binds to loopback and speaks HTTP so init.sh, Playwright and a browser can open
// http://localhost:8085 without a certificate.
const http = require('node:http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.mp3': 'audio/mpeg',
    '.mp4': 'video/mp4',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.ico': 'image/x-icon',
    '.webmanifest': 'application/manifest+json',
};
// Only app files are servable — never tests, configs, art sources, or node_modules.
const SERVABLE = new Set(['index.html', 'countdown.html', 'script.js', 'bad-santa.js', 'countdown.js', 'hanukkah.js', 'countdown-link.js', 'style.css',
    'sw.js', 'manifest.webmanifest', 'countdown.webmanifest']);
const ASSET = /^assets\/[a-z0-9-]+\.(webp|mp3|mp4|jpg|png)$/;

function resolveRequest(urlPath) {
    const clean = decodeURIComponent(urlPath.split('?')[0]).replace(/\0/g, '');
    const name = clean === '/' ? 'index.html' : clean.replace(/^\/+/, '');
    if (name.indexOf('..') !== -1) return null;
    if (!SERVABLE.has(name) && !ASSET.test(name)) return null;
    const file = path.resolve(ROOT, name);
    if (file !== ROOT && file.indexOf(ROOT + path.sep) !== 0) return null;
    return file;
}

function allowedHost(hostHeader) {
    const host = String(hostHeader || '').replace(/\0/g, '').split(':')[0].toLowerCase();
    return host === 'localhost' || host === '127.0.0.1';
}

function createServer() {
    return http.createServer((req, res) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
            res.writeHead(405).end();
            return;
        }
        if (!allowedHost(req.headers.host)) {
            res.writeHead(400, { 'Content-Type': 'text/plain' }).end('Bad host');
            return;
        }
        if (req.url === '/health') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ status: 'ok' }));
            return;
        }
        let file;
        try {
            file = resolveRequest(req.url);
        } catch {
            file = null;
        }
        if (!file) {
            res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
            return;
        }
        fs.readFile(file, (err, data) => {
            if (err) {
                res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
                return;
            }
            const type = MIME[path.extname(file)] || 'application/octet-stream';
            // A film player asks for a file in pieces ("Range: bytes=0-1023"); Safari will not
            // play one from a server that cannot answer that.
            const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
            if (range && (range[1] || range[2])) {
                const start = range[1] ? Number(range[1]) : Math.max(0, data.length - Number(range[2]));
                const end = range[1] && range[2] ? Math.min(Number(range[2]), data.length - 1) : data.length - 1;
                if (start > end || start >= data.length) {
                    res.writeHead(416, { 'Content-Range': `bytes */${data.length}` }).end();
                    return;
                }
                res.writeHead(206, { 'Content-Type': type, 'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${data.length}`, 'Content-Length': end - start + 1 });
                res.end(req.method === 'HEAD' ? undefined : data.subarray(start, end + 1));
                return;
            }
            // (Never kept by the browser: on a developer's machine the files change under it.)
            res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes', 'Content-Length': data.length });
            res.end(req.method === 'HEAD' ? undefined : data);
        });
    });
}

if (require.main === module) {
    const port = Number(process.env.PORT || 8085);
    createServer().listen(port, '127.0.0.1', () => {
        process.stdout.write(`Gift Exchange dev server: http://localhost:${port}\n`);
    });
}

module.exports = { createServer, resolveRequest, allowedHost, SERVABLE, ASSET };

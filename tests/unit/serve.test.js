/**
 * @jest-environment node
 */

const net = require('net');
const { createServer, resolveRequest, allowedHost } = require('../../scripts/serve.js');

function rawGet(port, host) {
    return new Promise((resolve, reject) => {
        const sock = net.connect(port, '127.0.0.1', () => {
            sock.write(`GET /health HTTP/1.1\r\nHost: ${host}\r\nConnection: close\r\n\r\n`);
        });
        let data = '';
        sock.on('data', chunk => { data += chunk; });
        sock.on('end', () => resolve(data));
        sock.on('error', reject);
    });
}

async function get(port, urlPath, method = 'GET') {
    const res = await fetch(`http://127.0.0.1:${port}${urlPath}`, { method, redirect: 'manual' });
    const body = method === 'HEAD' ? '' : await res.text();
    return { status: res.status, type: res.headers.get('content-type'), body };
}

describe('dev server (scripts/serve.js)', () => {
    let server;
    let port;

    beforeAll(done => {
        server = createServer().listen(0, '127.0.0.1', () => {
            port = server.address().port;
            done();
        });
    });

    afterAll(done => {
        server.closeAllConnections();
        server.close(() => done());
    });

    test('GET /health returns {status:"ok"}', async () => {
        const res = await get(port, '/health');
        expect(res.status).toBe(200);
        expect(JSON.parse(res.body)).toEqual({ status: 'ok' });
    });

    test('GET / serves index.html', async () => {
        const res = await get(port, '/');
        expect(res.status).toBe(200);
        expect(res.type).toMatch(/text\/html/);
        expect(res.body).toContain('<script src="script.js"></script>');
    });

    test('serves script.js, bad-santa.js and style.css with correct types', async () => {
        expect((await get(port, '/script.js')).type).toMatch(/javascript/);
        expect((await get(port, '/bad-santa.js')).type).toMatch(/javascript/);
        expect((await get(port, '/countdown.js')).type).toMatch(/javascript/);
        expect((await get(port, '/style.css')).type).toMatch(/text\/css/);
    });

    test('serves the shareable countdown page, its script and the link-preview pictures', async () => {
        const page = await get(port, '/countdown.html');
        expect(page.status).toBe(200);
        expect(page.type).toMatch(/text\/html/);
        expect(page.body).toContain('<script src="countdown-link.js"></script>');
        expect((await get(port, '/countdown-link.js')).type).toMatch(/javascript/);
        for (const name of ['share.jpg', 'share-countdown.jpg']) {
            const res = await get(port, `/assets/${name}`);
            expect([name, res.status, res.type]).toEqual([name, 200, 'image/jpeg']);
        }
    });

    test('answers a request for part of a file, as a film or music player makes', async () => {
        const part = async (range, method = 'GET') => {
            const headers = range ? { Range: range } : {};
            const res = await fetch(`http://127.0.0.1:${port}/assets/music-christmas.mp3`, { method, headers });
            const size = method === 'HEAD' ? 0 : (await res.arrayBuffer()).byteLength;
            return {
                status: res.status,
                headers: {
                    'accept-ranges': res.headers.get('accept-ranges'),
                    'content-length': res.headers.get('content-length'),
                    'content-range': res.headers.get('content-range'),
                },
                size,
            };
        };
        const whole = await part(null, 'HEAD');
        expect(whole.status).toBe(200);
        expect(whole.headers['accept-ranges']).toBe('bytes');
        const total = Number(whole.headers['content-length']);
        expect(total).toBeGreaterThan(100000);
        const first = await part('bytes=0-99');
        expect([first.status, first.size, first.headers['content-range']]).toEqual([206, 100, `bytes 0-99/${total}`]);
        const rest = await part(`bytes=${total - 50}-`);
        expect([rest.status, rest.size]).toEqual([206, 50]);
        const tail = await part('bytes=-10');
        expect([tail.status, tail.size, tail.headers['content-range']]).toEqual([206, 10, `bytes ${total - 10}-${total - 1}/${total}`]);
        expect((await part(`bytes=${total + 5}-`)).status).toBe(416);
    });

    test('serves the offline worker, both app manifests and the app icons', async () => {
        expect((await get(port, '/sw.js')).type).toMatch(/javascript/);
        for (const name of ['manifest.webmanifest', 'countdown.webmanifest']) {
            const res = await get(port, `/${name}`);
            expect([name, res.status, res.type]).toEqual([name, 200, 'application/manifest+json']);
            expect(JSON.parse(res.body).icons).toHaveLength(2);
        }
        for (const name of ['icon-192.png', 'icon-countdown-512.png']) {
            const res = await get(port, `/assets/${name}`);
            expect([name, res.status, res.type]).toEqual([name, 200, 'image/png']);
        }
    });

    test('serves rendered art from assets/ as image/webp', async () => {
        const res = await get(port, '/assets/gift.webp');
        expect(res.status).toBe(200);
        expect(res.type).toBe('image/webp');
    });

    test('serves background music from assets/ as audio/mpeg', async () => {
        const res = await get(port, '/assets/music-christmas.mp3');
        expect(res.status).toBe(200);
        expect(res.type).toBe('audio/mpeg');
    });

    test.each(['/assets/../package.json', '/assets/nope.png', '/assets/sub/x.webp', '/art/post.py'])(
        'refuses non-asset path %s',
        async urlPath => {
            expect((await get(port, urlPath)).status).toBe(404);
        }
    );

    test.each(['/package.json', '/scripts/serve.js', '/../etc/passwd', '/%2e%2e/package.json', '/.git/config', '/node_modules/jest/package.json'])(
        'refuses non-app path %s',
        async urlPath => {
            expect((await get(port, urlPath)).status).toBe(404);
        }
    );

    test('rejects non-GET methods', async () => {
        expect((await get(port, '/', 'POST')).status).toBe(405);
    });

    test('accepts only the local preview Host names', async () => {
        expect(allowedHost('localhost:8085')).toBe(true);
        expect(allowedHost('127.0.0.1:8085')).toBe(true);
        expect(allowedHost('evil.example')).toBe(false);
        expect(allowedHost('')).toBe(false);
        expect(await rawGet(port, 'evil.example')).toMatch(/^HTTP\/1\.1 400 /);
        expect(await rawGet(port, `127.0.0.1:${port}`)).toMatch(/^HTTP\/1\.1 200 /);
    });

    test('resolveRequest ignores query strings and rejects unknown files', () => {
        expect(resolveRequest('/index.html?x=1')).toMatch(/index\.html$/);
        expect(resolveRequest('/secret.txt')).toBeNull();
        expect(resolveRequest('/../package.json')).toBeNull();
    });
});

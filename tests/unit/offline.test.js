// The offline worker (sw.js) and the "Add to Home Screen" files, run here with stand-ins for
// the browser's cache and network.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { joinUnder } = require('../../scripts/safe-path.js');

const ROOT = path.resolve(__dirname, '../..');
const ORIGIN = 'https://example.test';

function worker({ online = true, missing = [] } = {}) {
    const handlers = {};
    const kept = new Map();                       // cache name -> Map(url -> reply)
    const calls = [];
    const absolute = url => new URL(url, `${ORIGIN}/app/`).href;
    const cache = name => {
        if (!kept.has(name)) kept.set(name, new Map());
        const store = kept.get(name);
        return {
            add: url => (missing.includes(url) ? Promise.reject(new Error('404')) : Promise.resolve(store.set(absolute(url), { status: 200, from: 'install' }))),
            put: (request, reply) => Promise.resolve(store.set(request.url, reply)),
        };
    };
    const sandbox = {
        URL,
        Promise,
        Response: { error: () => ({ status: 0, error: true }) },
        caches: {
            open: name => Promise.resolve(cache(name)),
            keys: () => Promise.resolve([...kept.keys()]),
            delete: name => Promise.resolve(kept.delete(name)),
            match: (request, options) => {
                const want = options && options.ignoreSearch ? request.url.split('?')[0] : request.url;
                for (const store of kept.values()) {
                    for (const [url, reply] of store) if (url === want) return Promise.resolve(reply);
                }
                return Promise.resolve(undefined);
            },
        },
        fetch: request => {
            calls.push(request);
            return online
                ? Promise.resolve({ status: 200, from: 'network', clone() { return { status: 200, from: 'copy' }; } })
                : Promise.reject(new Error('offline'));
        },
        self: {
            location: { origin: ORIGIN },
            addEventListener: (type, fn) => { handlers[type] = fn; },
            skipWaiting: jest.fn(() => Promise.resolve()),
            clients: { claim: jest.fn(() => Promise.resolve()) },
        },
    };
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), sandbox);
    const fire = async (type, extra = {}) => {
        let waited;
        let answer;
        handlers[type]({ waitUntil: p => { waited = p; }, respondWith: p => { answer = p; }, ...extra });
        await waited;
        return answer;
    };
    return { fire, kept, calls, sandbox, setOnline: on => { online = on; } };
}

const get = url => ({ method: 'GET', url: new URL(url, `${ORIGIN}/app/`).href });

describe('offline worker (sw.js)', () => {
    test('on install it keeps the page, its scripts and the countdown picture, and takes over at once', async () => {
        const sw = worker();
        await sw.fire('install');
        const urls = [...sw.kept.get('gift-exchange-v1').keys()];
        for (const file of ['', 'style.css', 'script.js', 'countdown.js', 'assets/countdown-land.webp', 'assets/countdown-near.webp']) {
            expect(urls).toContain(`${ORIGIN}/app/${file}`);
        }
        expect(sw.sandbox.self.skipWaiting).toHaveBeenCalled();
    });

    test('every file it means to keep exists', () => {
        const source = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
        const list = /const SHELL = \[([\s\S]*?)\];/.exec(source)[1].match(/'[^']+'/g).map(s => s.slice(1, -1));
        expect(list.length).toBeGreaterThan(8);
        for (const file of list) {
            expect([file, fs.existsSync(path.join(ROOT, file === './' ? 'index.html' : file))]).toEqual([file, true]);
        }
    });

    test('one missing file does not stop the rest from being kept', async () => {
        const sw = worker({ missing: ['script.js'] });
        await expect(sw.fire('install')).resolves.toBeUndefined();
        expect(sw.kept.get('gift-exchange-v1').size).toBeGreaterThan(5);
    });

    test('on activate it clears copies kept by an older version', async () => {
        const sw = worker();
        await sw.sandbox.caches.open('gift-exchange-v0');
        await sw.fire('install');
        await sw.fire('activate');
        expect([...sw.kept.keys()]).toEqual(['gift-exchange-v1']);
        expect(sw.sandbox.self.clients.claim).toHaveBeenCalled();
    });

    test('with a connection the network answers, as asked, and a copy of the reply is kept', async () => {
        const sw = worker();
        const request = get('script.js?v=2');
        const reply = await (await sw.fire('fetch', { request }));
        expect(reply.from).toBe('network');
        expect(sw.calls).toEqual([request]);                       // the browser's own request, untouched
        await Promise.resolve();
        await Promise.resolve();
        expect(sw.kept.get('gift-exchange-v1').get(request.url).from).toBe('copy');
    });

    test('without one, the kept copy answers (whatever is after the ?)', async () => {
        const sw = worker();
        await sw.fire('install');
        sw.setOnline(false);
        const reply = await (await sw.fire('fetch', { request: get('countdown.js?cachebust=1') }));
        expect(reply.from).toBe('install');
        const none = await (await sw.fire('fetch', { request: get('never-seen.js') }));
        expect(none.error).toBe(true);
    });

    test('it leaves alone anything that is not a plain request for the site\'s own files', async () => {
        const sw = worker();
        expect(await sw.fire('fetch', { request: { method: 'POST', url: `${ORIGIN}/app/` } })).toBeUndefined();
        expect(await sw.fire('fetch', { request: { method: 'GET', url: 'https://www.googletagmanager.com/gtag/js?id=x' } })).toBeUndefined();
        expect(await sw.fire('fetch', { request: { method: 'GET', url: 'https://fonts.googleapis.com/css2?family=x' } })).toBeUndefined();
        expect(sw.calls).toEqual([]);
    });
});

describe('Add to Home Screen', () => {
    const manifest = name => JSON.parse(fs.readFileSync(joinUnder(ROOT, name), 'utf8'));

    test.each([
        ['manifest.webmanifest', 'Holiday Gift Exchange', './'],
        ['countdown.webmanifest', 'Christmas Countdown', './#countdown'],
    ])('%s names the app, where it opens, and icons that exist', (file, name, start) => {
        const m = manifest(file);
        expect(m.name).toBe(name);
        expect(m.start_url).toBe(start);
        expect(m.scope).toBe('./');
        expect(m.icons.map(i => i.sizes)).toEqual(['192x192', '512x512']);
        for (const icon of m.icons) {
            const png = fs.readFileSync(joinUnder(ROOT, icon.src));
            expect(png.subarray(1, 4).toString()).toBe('PNG');
            expect(png.readUInt32BE(16)).toBe(Number(icon.sizes.split('x')[0]));       // really that wide
        }
    });

    test('index.html links the manifest and a home-screen icon, and both manifests are relative (the site lives in a folder)', () => {
        const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
        expect(html).toContain('<link rel="manifest" href="manifest.webmanifest">');
        expect(html).toContain('<link rel="apple-touch-icon" href="assets/icon-192.png">');
        for (const file of ['manifest.webmanifest', 'countdown.webmanifest']) {
            expect(JSON.stringify(manifest(file))).not.toMatch(/"\/|https?:/);
        }
    });
});

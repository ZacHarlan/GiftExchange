// The "new version is ready" banner, end to end, with a real offline worker: a copy of the
// site is served from a folder of its own, a "release" is made by changing that copy's sw.js
// (as scripts/release.js does), and an open page is watched.
const { test, expect } = require('@playwright/test');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { SERVABLE } = require('../../scripts/serve.js');
const { joinUnder } = require('../../scripts/safe-path.js');

const ROOT = path.resolve(__dirname, '../..');
let PORT;                                                // one copy, on its own port, per test worker
let BASE;
let dir;
let server;

test.beforeAll(async ({ }, workerInfo) => {
    PORT = 8097 + workerInfo.parallelIndex;
    BASE = `http://localhost:${PORT}/?sw=1`;              // ?sw=1: the worker is used on localhost too
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gift-release-'));
    fs.mkdirSync(path.join(dir, 'scripts'));
    fs.copyFileSync(joinUnder(ROOT, 'scripts/serve.js'), joinUnder(dir, 'scripts/serve.js'));
    SERVABLE.forEach(name => {
        const file = String(name).replace(/\0/g, '');
        if (file.indexOf('..') !== -1) throw new Error(`unexpected servable name: ${file}`);
        fs.copyFileSync(joinUnder(ROOT, file), joinUnder(dir, file));
    });
    fs.symlinkSync(path.join(ROOT, 'assets'), path.join(dir, 'assets'));
    server = spawn(process.execPath, [path.join(dir, 'scripts/serve.js')], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
    for (let i = 0; i < 50; i++) {
        try { if ((await fetch(`http://localhost:${PORT}/health`)).ok) return; } catch (_) { }
        await new Promise(r => setTimeout(r, 100));
    }
    throw new Error('copy of the site did not start');
});

test.afterAll(() => {
    if (server) server.kill();
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
});

let releases = 0;
function publishRelease() {
    const file = path.join(dir, 'sw.js');
    releases += 1;
    const text = fs.readFileSync(file, 'utf8').replace(/const RELEASE = '[0-9a-f]*';/, `const RELEASE = 'feed${String(releases).padStart(8, '0')}';`);
    fs.writeFileSync(file, text);
}

async function openPage(context) {
    const page = await context.newPage();
    await page.addInitScript(() => {
        localStorage.setItem('giftExchange.tourSeen', '1');
        window.swaps = 0;
        if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('controllerchange', () => { window.swaps += 1; });
    });
    await page.clock.install();
    await page.goto(BASE);
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15000 });
    return page;
}

test('a page left open hears about a release, and offers to reload onto it', async ({ browser }) => {
    const context = await browser.newContext();
    const page = await openPage(context);                // the first worker takes charge: no banner
    await page.waitForTimeout(1000);
    await expect(page.locator('#updateBanner')).toBeHidden();

    publishRelease();
    await page.clock.fastForward('01:01:00');            // an hour on: the page asks the browser to look again
    await expect(page.locator('#updateBanner')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('#updateBanner')).toContainText('A new version is ready');

    await page.click('#updateReload');
    await page.waitForLoadState('load');
    await page.waitForTimeout(1500);
    await expect(page.locator('#updateBanner')).toBeHidden();
    await context.close();
});

test('opening the page after a release shows no banner (the files are already the new ones)', async ({ browser }) => {
    const context = await browser.newContext();
    const first = await openPage(context);
    await first.close();

    publishRelease();
    const page = await openPage(context);
    await expect.poll(() => page.evaluate(() => window.swaps), { timeout: 15000 }).toBeGreaterThanOrEqual(1);   // the browser swapped workers as it opened
    await page.clock.fastForward('00:20:00');
    await page.waitForTimeout(1000);
    await expect(page.locator('#updateBanner')).toBeHidden();
    await context.close();
});

test('over the countdown, "not now" puts the banner away and leaves the countdown open', async ({ browser }) => {
    const context = await browser.newContext();
    const page = await openPage(context);
    await page.click('#countdownBtn');                   // its music and film stream through the worker
    await expect(page.locator('#countdownScreen')).toBeVisible();
    await page.waitForTimeout(2000);
    publishRelease();
    await page.clock.fastForward('01:01:00');
    const banner = page.locator('#updateBanner');
    await expect(banner).toBeVisible({ timeout: 15000 });
    const box = await banner.boundingBox();
    const calendar = await page.locator('#countdownCalendar').boundingBox();
    if (calendar) expect(box.y + box.height).toBeLessThanOrEqual(calendar.y);   // clear of the Advent calendar
    await page.click('#updateDismiss');
    await expect(banner).toBeHidden();
    await expect(page.locator('#countdownScreen')).toBeVisible();
    await context.close();
});

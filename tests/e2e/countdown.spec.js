const { test, expect } = require('@playwright/test');

test.describe('Countdown to Christmas', () => {
    test('opens from the main page, counts down over a drawn night scene, and closes', async ({ page }) => {
        await page.clock.install({ time: new Date(2026, 10, 28, 8, 17, 30) });
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        const land = page.waitForResponse(r => /assets\/countdown-land\.webp/.test(r.url()));
        await page.goto('/');
        expect((await land).status()).toBe(200);      // the rendered picture of Bethlehem and the Nativity
        await expect(page.locator('#countdownBtn')).toContainText('27 sleeps until Christmas');
        await expect(page.locator('#countdownScreen')).toBeHidden();

        await page.click('#countdownBtn');
        const screen = page.locator('#countdownScreen');
        await expect(screen).toBeVisible();
        await expect(page.locator('#countdownTitle')).toHaveText('Christmas is coming');
        await expect(page.locator('[data-unit="days"] .cd-digits')).toHaveAttribute('data-value', '26');
        await expect(page.locator('[data-unit="hours"] .cd-digits')).toHaveAttribute('data-value', '15');
        await expect(page.locator('#countdownSleeps')).toHaveText('27 sleeps to go');
        await expect(page.locator('#countdownVerse')).toContainText('Glory to God in the highest');
        await expect(page).toHaveURL(/#countdown$/);

        // The seconds really tick.
        const before = await page.locator('[data-unit="seconds"] .cd-digits').getAttribute('data-value');
        await page.clock.runFor(3000);
        await expect(page.locator('[data-unit="seconds"] .cd-digits')).not.toHaveAttribute('data-value', before);

        // The scene is actually painted: the sky canvas is not blank, and it fills the screen.
        const painted = await page.evaluate(() => {
            const c = document.getElementById('countdownSky');
            const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
            const colours = new Set();
            for (let i = 0; i < data.length; i += 4 * 997) colours.add(`${data[i] >> 4},${data[i + 1] >> 4},${data[i + 2] >> 4}`);
            return { colours: colours.size, width: c.clientWidth, height: c.clientHeight };
        });
        expect(painted.colours).toBeGreaterThan(12);
        expect(painted.width).toBe(page.viewportSize().width);
        expect(painted.height).toBe(page.viewportSize().height);

        await page.keyboard.press('Escape');
        await expect(screen).toBeHidden();
        await expect(page).not.toHaveURL(/#countdown/);
        expect(errors).toEqual([]);
    });

    test('the finale link runs the last seconds and arrives at Merry Christmas', async ({ page }) => {
        // The still scene: this test is about the clock, and fast-forwarding 22 seconds of
        // drawn frames is too slow on a machine without a graphics card.
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.clock.install({ time: new Date(2026, 10, 28, 8, 17, 30) });
        await page.goto('/#countdown=finale');
        await expect(page.locator('#countdownScreen')).toBeVisible();
        await page.clock.runFor(12000);
        await expect(page.locator('#countdownScreen')).toHaveClass(/final-ten/);
        await expect(page.locator('#countdownBig')).toBeVisible();
        await page.clock.runFor(10000);
        await expect(page.locator('#countdownTitle')).toHaveText('Merry Christmas!');
        await expect(page.locator('#countdownClock')).toBeHidden();
    });

    test('the picture follows the story: shepherds and the caravan move as Christmas nears, with the day’s verse', async ({ page }) => {
        await page.clock.install({ time: new Date(2026, 10, 28, 8, 17, 30) });
        const requested = [];
        page.on('response', r => { if (/assets\/countdown-(shepherds|magi)-/.test(r.url())) requested.push([r.url().split('/').pop(), r.status()]); });
        await page.goto('/#countdown=dec19');
        await expect(page.locator('#countdownVerse')).toContainText('Let us now go even unto Bethlehem');
        await expect(page.locator('#countdownVerse')).toContainText('Luke 2:15');
        await expect(page.locator('#countdownSleeps')).toHaveText('6 sleeps to go');
        await expect.poll(() => requested.map(r => r[0]).sort()).toEqual(['countdown-magi-mid.webp', 'countdown-shepherds-road.webp']);
        expect(requested.every(r => r[1] === 200)).toBe(true);

        // The patches are really painted: the shepherds' place on the road differs from the same place with them in the field.
        const sample = () => page.evaluate(() => {
            const c = document.getElementById('countdownSky');
            const d = c.getContext('2d').getImageData(Math.round(c.width * 0.3), Math.round(c.height * 0.64), 60, 60).data;
            let sum = 0;
            for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
            return sum;
        });
        await page.clock.runFor(1500);
        const road = await sample();
        await page.goto('about:blank');
        await page.goto('/#countdown=dec5');
        await expect(page.locator('#countdownVerse')).toContainText('Luke 2:1');
        await page.clock.runFor(1500);
        expect(Math.abs((await sample()) - road)).toBeGreaterThan(2000);
    });

    test('the music button plays the carol in place of the page’s music, and the link button copies a shareable address', async ({ page, context }) => {
        await context.grantPermissions(['clipboard-read', 'clipboard-write']);
        await page.goto('/');
        await page.click('#countdownBtn');
        const music = page.locator('#countdownMusic');
        await expect(music).toBeVisible();
        await expect(music).toHaveAttribute('aria-pressed', 'true');
        await music.click();
        await expect(music).toHaveAttribute('aria-pressed', 'false');
        expect(await page.evaluate(() => localStorage.getItem('giftExchange.music'))).toBe('off');
        await page.click('#countdownShare');
        await expect(page.locator('#countdownShare')).toHaveClass(/copied/);
        expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/countdown\.html$/);
        await page.keyboard.press('Escape');
        await expect(page.locator('#musicToggle')).toHaveAttribute('aria-pressed', 'false');     // one setting, both screens
    });

    test('countdown.html carries its own preview picture and forwards to the countdown', async ({ page, request }) => {
        const html = await (await request.get('/countdown.html')).text();
        expect(html).toMatch(/<meta property="og:image" content="https:\/\/zacharlan\.github\.io\/GiftExchange\/assets\/share-countdown\.jpg">/);
        expect(html).toMatch(/<meta property="og:title" content="Countdown to Christmas">/);
        const picture = await request.get('/assets/share-countdown.jpg');
        expect(picture.status()).toBe(200);
        expect(picture.headers()['content-type']).toBe('image/jpeg');
        await page.goto('/countdown.html');
        await expect(page).toHaveURL(/\/#countdown$/);
        await expect(page.locator('#countdownScreen')).toBeVisible();
    });

    test('snow falls behind the gift picker but not over Bethlehem', async ({ page }) => {
        await page.clock.install({ time: new Date(2026, 11, 20, 18, 0, 0) });
        await page.goto('/');
        await page.clock.runFor(500);
        const lit = await page.evaluate(() => {
            const c = document.getElementById('snowCanvas');
            const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
            let n = 0;
            for (let i = 3; i < data.length; i += 4) if (data[i] > 40) n++;
            return n / (c.width * c.height);
        });
        expect(lit).toBeGreaterThan(0.0005);              // it is snowing on the gift picker

        await page.click('#countdownBtn');
        await expect(page.locator('#countdownScreen')).toBeVisible();
        await expect(page.locator('#countdownScreen canvas')).toHaveCount(1);   // just the scene: no snow layer
        await expect(page.locator('#countdownSnow')).toHaveCount(0);
    });

    test('snow is heavier close to Christmas than a month before', async ({ browser }) => {
        const share = async when => {
            const page = await browser.newPage();
            await page.clock.install({ time: when });
            await page.goto('/');
            await page.clock.runFor(500);
            const n = await page.evaluate(() => {
                const c = document.getElementById('snowCanvas');
                const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
                let k = 0;
                for (let i = 3; i < data.length; i += 4) if (data[i] > 40) k++;
                return k;
            });
            await page.close();
            return n;
        };
        const november = await share(new Date(2026, 10, 20, 18, 0, 0));
        const midDecember = await share(new Date(2026, 11, 12, 18, 0, 0));
        const eve = await share(new Date(2026, 11, 24, 18, 0, 0));
        expect(midDecember).toBeGreaterThan(november * 1.5);
        expect(eve).toBeGreaterThan(midDecember * 1.3);
    });

    test('fits a phone screen without anything spilling off the side', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto('/#countdown');
        await expect(page.locator('#countdownClock')).toBeVisible();
        const box = await page.locator('#countdownClock').boundingBox();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(390);
        const title = await page.locator('#countdownTitle').boundingBox();
        expect(title.x + title.width).toBeLessThanOrEqual(390);
        // The top line sits below the row of round buttons, not under them.
        const eyebrow = await page.locator('.countdown-eyebrow').boundingBox();
        const buttons = await page.locator('.countdown-controls').boundingBox();
        expect(eyebrow.y).toBeGreaterThanOrEqual(buttons.y + buttons.height);
    });

    test('on a wide screen the clock keeps clear of the star', async ({ page }) => {
        await page.setViewportSize({ width: 1600, height: 900 });
        await page.goto('/#countdown');
        await expect(page.locator('#countdownClock')).toBeVisible();
        const content = await page.locator('.countdown-content').boundingBox();
        const title = await page.locator('#countdownTitle').boundingBox();
        const starX = 1600 * 0.705;                                     // over the shelter's roof
        expect(content.x + content.width).toBeLessThan(starX - 1600 * 0.13);    // beyond the reach of its side rays
        expect(title.x + title.width).toBeLessThan(starX - 1600 * 0.13);
    });
});

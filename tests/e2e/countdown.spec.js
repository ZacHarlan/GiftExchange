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
        await expect(page.locator('#countdownTitle')).toHaveText('Let’s celebrate Jesus’s birthday');
        await expect(page.locator('#countdownScreen [data-unit="days"] .cd-digits')).toHaveAttribute('data-value', '26');
        await expect(page.locator('#countdownScreen [data-unit="hours"] .cd-digits')).toHaveAttribute('data-value', '15');
        await expect(page.locator('#countdownSleeps')).toHaveText('27 sleeps to go');
        await expect(page.locator('#countdownVerse')).toContainText('Glory to God in the highest');
        await expect(page).toHaveURL(/#countdown$/);

        // The seconds really tick.
        const before = await page.locator('#countdownScreen [data-unit="seconds"] .cd-digits').getAttribute('data-value');
        await page.clock.runFor(3000);
        await expect(page.locator('#countdownScreen [data-unit="seconds"] .cd-digits')).not.toHaveAttribute('data-value', before);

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

    test('the finale link runs the last seconds and arrives at Happy birthday, Jesus', async ({ page }) => {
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
        await expect(page.locator('#countdownTitle')).toHaveText('Happy birthday, Jesus!');
        await expect(page.locator('#countdownClock')).toBeHidden();
    });

    test('the picture follows the story: shepherds and the caravan move as Christmas nears, with the day’s verse', async ({ page }) => {
        await page.clock.install({ time: new Date(2026, 10, 28, 23, 30, 0) });
        const requested = [];
        page.on('response', r => { if (/assets\/countdown-(shepherds|magi)-/.test(r.url())) requested.push([r.url().split('/').pop(), r.status()]); });
        await page.goto('/#countdown=dec24');                                // late on Christmas Eve, when they "went with haste"
        await expect(page.locator('#countdownVerse')).toContainText('For God so loved the world');
        await expect(page.locator('#countdownVerse')).toContainText('John 3:16, ESV');
        await expect(page.locator('#countdownSleeps')).toHaveText('Just 1 sleep to go — it’s Christmas Eve');
        await expect.poll(() => requested.map(r => r[0]).sort()).toEqual(['countdown-magi-near.webp', 'countdown-shepherds-road.webp']);
        expect(requested.every(r => r[1] === 200)).toBe(true);

        // The patches are really painted: the shepherds' place on the road differs from the same place, the same night, an
        // hour earlier, with them still in the field. (It is the dead of night, so the two are compared pixel by pixel: in
        // the dark, lighter and darker pixels would cancel out in a sum.)
        const sample = () => page.evaluate(() => {
            const c = document.getElementById('countdownSky');
            return Array.from(c.getContext('2d').getImageData(Math.round(c.width * 0.3), Math.round(c.height * 0.64), 60, 60).data);
        });
        const apart = (a, b) => {
            let sum = 0;
            for (let i = 0; i < a.length; i += 4) sum += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
            return sum;
        };
        await page.clock.runFor(1500);
        const road = await sample();
        await page.goto('about:blank');
        await page.clock.setSystemTime(new Date(2026, 10, 28, 22, 30, 0));
        await page.goto('/#countdown=dec24');
        await expect(page.locator('#countdownVerse')).toContainText('John 3:16, ESV');
        await page.clock.runFor(1500);
        expect(apart(road, await sample())).toBeGreaterThan(8000);         // ~19000; two loads at 22:30 differ by ~2000 (fire, stars)
    });

    test('the music button is the page’s own music switch, and the link button copies a shareable address', async ({ page, context }) => {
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
        await expect(page.locator('#countdownScreen canvas:not([data-part="flames"])')).toHaveCount(1);   // just the scene (and the Advent door's lamps): no snow layer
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
        const eyebrow = await page.locator('#countdownScreen .countdown-eyebrow').boundingBox();
        const buttons = await page.locator('#countdownScreen .countdown-controls').boundingBox();
        expect(eyebrow.y).toBeGreaterThanOrEqual(buttons.y + buttons.height);
    });

    test('on a wide screen the clock keeps clear of the star', async ({ page }) => {
        await page.setViewportSize({ width: 1600, height: 900 });
        await page.goto('/#countdown');
        await expect(page.locator('#countdownClock')).toBeVisible();
        const content = await page.locator('#countdownScreen .countdown-content').boundingBox();
        const title = await page.locator('#countdownTitle').boundingBox();
        const starX = 1600 * 0.705;                                     // over the shelter's roof
        expect(content.x + content.width).toBeLessThan(starX - 1600 * 0.13);    // beyond the reach of its side rays
        expect(title.x + title.width).toBeLessThan(starX - 1600 * 0.13);
    });

    test('the picture comes in two layers, far and near, and both are painted', async ({ page }) => {
        const seen = [];
        page.on('response', r => { if (/assets\/countdown-(land|near)\.webp/.test(r.url())) seen.push([r.url().split('/').pop(), r.status()]); });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto('/#countdown');
        await expect.poll(() => seen.map(r => r[0]).sort()).toEqual(['countdown-land.webp', 'countdown-near.webp']);
        expect(seen.every(r => r[1] === 200)).toBe(true);
        // The lit wall of the shelter (near layer) and the village (far layer) are both there.
        const bright = at => page.evaluate(([fx, fy]) => {
            const c = document.getElementById('countdownSky');
            const d = c.getContext('2d').getImageData(Math.round(c.width * fx) - 15, Math.round(c.height * fy) - 15, 30, 30).data;
            let sum = 0;
            for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
            return sum / (d.length / 4);
        }, at);
        await expect.poll(() => bright([0.66, 0.62])).toBeGreaterThan(250);
        await expect.poll(() => bright([0.4, 0.55])).toBeGreaterThan(60);
    });

    test('the Advent calendar: doors open up to today; behind one are that day’s verse and scene', async ({ page }) => {
        await page.clock.install({ time: new Date(2026, 11, 22, 20, 0, 0) });
        await page.goto('/#countdown');
        const doors = page.locator('#countdownCalendar .cd-door');
        await expect(doors).toHaveCount(25);
        await expect(page.locator('#countdownCalendar .cd-door.open')).toHaveCount(22);
        await expect(doors.nth(21)).toHaveClass(/today/);
        await expect(page.locator('#countdownVerse')).toContainText('Galatians 4:4–5, ESV');
        // The row sits at the foot of the screen, clear of the verse.
        const row = await page.locator('#countdownCalendar').boundingBox();
        const verse = await page.locator('#countdownVerse').boundingBox();
        expect(row.y + row.height).toBeLessThanOrEqual(720);
        expect(verse.y + verse.height).toBeLessThanOrEqual(row.y);

        await doors.nth(15).click();                                         // 16 December
        await expect(page.locator('#countdownVerse')).toContainText('Luke 2:4');
        // The door opens on the day's own picture, name and verse; the calendar stays in reach.
        const day = page.locator('#countdownDay');
        await expect(day).toBeVisible();
        await expect(day.locator('[data-part="date"]')).toHaveText('16 December');
        await expect(day.locator('[data-part="title"]')).toHaveText('The journey to Bethlehem');
        await expect(day.locator('[data-part="verse"]')).toContainText('And Joseph also went up from Galilee');
        await expect(day.locator('[data-part="verse"]')).toContainText('Luke 2:4, ESV');
        await expect(day.locator('[data-part="art"]')).toHaveAttribute('src', 'assets/advent-16.webp');
        await expect(day.locator('[data-part="art"]')).toBeVisible();
        // The whole reading is named and linked, and the ESV is credited; all of it inside the card
        const reading = day.locator('[data-part="reading"] a');
        await expect(reading).toHaveText('Luke 2:1–5');
        await expect(reading).toHaveAttribute('href', 'https://faiththroughtime.com/#/read/luke/2?v=1-5&study=4');
        const deeper = day.locator('[data-part="deeper"] a');
        await expect(deeper).toHaveCount(2);
        await expect(deeper.nth(1)).toHaveText('The birth of Jesus, on the timeline');
        await expect(deeper.nth(1)).toHaveAttribute('href', 'https://faiththroughtime.com/#/event/birth-of-jesus');
        await expect(day.locator('.cd-day-notice')).toContainText('ESV® Bible');
        const notice = await day.locator('.cd-day-notice').boundingBox();
        const card = await page.locator('.cd-day-frame').boundingBox();
        expect(notice.y + notice.height).toBeLessThanOrEqual(card.y + card.height);
        const frame = await page.locator('.cd-day-frame').boundingBox();
        expect(frame.y).toBeGreaterThanOrEqual(0);
        expect(frame.y + frame.height).toBeLessThanOrEqual((await page.locator('#countdownCalendar').boundingBox()).y);
        // The leaves cover the whole frame, words and all, so the words cannot cut across them as they swing
        const doors2 = await page.locator('.cd-day-doors').boundingBox();
        const words = await page.locator('.cd-day-words').boundingBox();
        expect(doors2.y + doors2.height).toBeGreaterThanOrEqual(words.y + words.height - 1);
        expect(await page.locator('.cd-day-picture .cd-day-leaf').count()).toBe(0);
        // Each leaf is the rendered gate: its own half of the picture, which the server really has
        for (const side of ['left', 'right']) {
            const image = await page.locator(`.cd-day-leaf.${side}`).evaluate(el => getComputedStyle(el).backgroundImage);
            expect(image).toContain(`assets/advent-door-${side}.webp`);
            expect((await page.request.get(`assets/advent-door-${side}.webp`)).status()).toBe(200);
        }
        await expect(page.locator('#countdownViewing')).toBeHidden();         // the door has its own way back
        await expect(page.locator('#countdownScreen [data-unit="days"] .cd-digits')).toHaveAttribute('data-value', '2');   // still today's count
        await doors.nth(8).click();                                           // another door, straight from this one
        await expect(day.locator('[data-part="title"]')).toHaveText('The promise of John the Baptist');
        await expect(day.locator('[data-part="art"]')).toHaveAttribute('src', 'assets/advent-09.webp');
        await expect(day.locator('[data-part="art"]')).toBeVisible();
        // The pictures are photographs: a lamp burns in the photograph itself, with no flame drawn over it
        await expect(day.locator('[data-part="flames"]')).toBeHidden();
        await doors.nth(2).click();                                           // 3 December: the scroll of Isaiah by lamplight
        await expect(day.locator('[data-part="title"]')).toHaveText('The promise of Immanuel');
        await expect(day.locator('[data-part="art"]')).toHaveAttribute('src', 'assets/advent-03.webp');
        await expect(day.locator('[data-part="art"]')).toBeVisible();
        await expect(day.locator('[data-part="flames"]')).toBeHidden();
        await expect(day.locator('[data-part="alive"]')).toBeHidden();        // no second take to fade in
        await expect(day).not.toHaveClass(/words-only/);
        await page.keyboard.press('Escape');                                  // shuts the door, not the screen
        await expect(day).toBeHidden();
        await expect(page.locator('#countdownScreen')).toBeVisible();
        await expect(page.locator('#countdownVerse')).toContainText('Galatians 4:4–5');
        await doors.nth(21).click();                                          // today's own door
        await expect(day.locator('[data-part="title"]')).toHaveText('God sent His Son to redeem us');
        await page.click('#countdownDayClose');
        await expect(day).toBeHidden();

        await doors.nth(23).click({ force: true });                          // Christmas Eve: not yet (it is marked disabled)
        await expect(page.locator('#countdownVerse')).toContainText('Galatians 4:4–5');
        await expect(page.locator('#countdownViewing')).toBeHidden();
    });

    test('on a phone the calendar scrolls within the screen, and dragging the picture turns the view to the fields', async ({ page }) => {
        await page.clock.install({ time: new Date(2026, 11, 22, 20, 0, 0) });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto('/#countdown');
        const row = await page.locator('#countdownCalendar').boundingBox();
        expect(row.x).toBeGreaterThanOrEqual(0);
        expect(row.x + row.width).toBeLessThanOrEqual(390);
        await expect(page.locator('#countdownCalendar .cd-door.today')).toBeInViewport();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

        const picture = () => page.evaluate(() => {
            const c = document.getElementById('countdownSky');
            const d = c.getContext('2d').getImageData(0, Math.round(c.height * 0.6), c.width, Math.round(c.height * 0.2)).data;
            let sum = 0;
            for (let i = 0; i < d.length; i += 16) sum += d[i] + d[i + 1] + d[i + 2];
            return sum;
        });
        await page.clock.runFor(1500);
        const shelter = await picture();                                     // the lit shelter fills the view
        await page.mouse.move(80, 560);
        await page.mouse.down();
        await page.mouse.move(330, 560, { steps: 6 });
        await page.mouse.up();
        const fields = await picture();                                      // now the dark fields and the village
        expect(fields).toBeLessThan(shelter * 0.88);
        await page.mouse.move(330, 560);
        await page.mouse.down();
        await page.mouse.move(40, 560, { steps: 6 });
        await page.mouse.up();
        expect(await picture()).toBeGreaterThan(fields * 1.12);              // and back
    });

    test('the twelve days: after Christmas the clock gives way to the day of Christmas, and on Epiphany the wise men arrive', async ({ page }) => {
        await page.clock.install({ time: new Date(2026, 10, 28, 8, 17, 30) });
        await page.goto('/#countdown=dec27');
        await expect(page.locator('#countdownTitle')).toHaveText('Happy birthday, Jesus');
        await expect(page.locator('#countdownSleeps')).toHaveText('The third day of Christmas');
        await expect(page.locator('#countdownDate')).toHaveText('The wise men are 10 days away');
        await expect(page.locator('#countdownClock')).toBeHidden();
        await expect(page.locator('#countdownVerse')).toContainText('Luke 2:14');    // the angels' news on 26-28 December, then the Magi
        await expect(page.locator('#countdownCalendar .cd-door.open')).toHaveCount(25);
        await page.goto('about:blank');
        await page.goto('/#countdown=dec29');
        await expect(page.locator('#countdownVerse')).toContainText('Matthew 2:1');

        const magi = page.waitForResponse(r => /countdown-magi-manger\.webp/.test(r.url()));
        await page.goto('about:blank');
        await page.goto('/#countdown=jan6');
        expect((await magi).status()).toBe(200);
        await expect(page.locator('#countdownSleeps')).toHaveText('Epiphany');
        await expect(page.locator('#countdownDate')).toHaveText('The wise men have come');
        await expect(page.locator('#countdownVerse')).toContainText('gold and frankincense and myrrh');
    });

    test('picture mode moves a small clock into the corner and leaves the scene the screen', async ({ page }) => {
        await page.setViewportSize({ width: 1600, height: 900 });
        await page.clock.install({ time: new Date(2026, 10, 28, 8, 17, 30) });   // a fixed day: the big clock's width depends on the count
        await page.goto('/#countdown');
        const big = await page.locator('#countdownClock').boundingBox();
        await page.click('#countdownLayout');
        await expect(page.locator('#countdownTitle')).toBeHidden();
        const small = await page.locator('#countdownClock').boundingBox();
        expect(small.width).toBeLessThan(big.width * 0.6);
        expect(small.x).toBeLessThan(80);
        expect(small.y).toBeLessThan(80);
        await expect(page.locator('#countdownSleeps')).toBeVisible();
        await page.keyboard.press('p');
        await expect(page.locator('#countdownTitle')).toBeVisible();
    });

    test('the sky follows the hour: paler towards morning than in the dead of night', async ({ browser }) => {
        const skyAt = async hour => {
            const page = await browser.newPage();
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await page.clock.install({ time: new Date(2026, 11, 10, hour, 0, 0) });
            await page.goto('/#countdown');
            await page.clock.runFor(1000);
            const sum = await page.evaluate(() => {
                const c = document.getElementById('countdownSky');
                const d = c.getContext('2d').getImageData(Math.round(c.width * 0.45), Math.round(c.height * 0.3), 80, 80).data;
                let total = 0;
                for (let i = 0; i < d.length; i += 4) total += d[i] + d[i + 1] + d[i + 2];
                return total;
            });
            await page.close();
            return sum;
        };
        const night = await skyAt(2);
        const morning = await skyAt(7);
        expect(morning).toBeGreaterThan(night * 1.4);
    });

    test('added to the home screen from the countdown, it is the countdown that installs', async ({ page }) => {
        await page.goto('/');
        await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', 'manifest.webmanifest');
        await page.click('#countdownBtn');
        await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', 'countdown.webmanifest');
        await page.keyboard.press('Escape');
        await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', 'manifest.webmanifest');
    });

    test('once visited, the page and the countdown open without a connection', async ({ browser }) => {
        const context = await browser.newContext();
        const page = await context.newPage();
        await page.goto('/?sw=1');
        await page.evaluate(() => navigator.serviceWorker.ready);
        await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
        await page.reload();                                      // a visit with the worker in charge: it keeps what is fetched
        await expect(page.locator('header h1')).toBeVisible();
        await context.setOffline(true);
        await page.reload();
        await expect(page.locator('header h1')).toHaveText('Holiday Gift Exchange');
        await page.click('#countdownBtn');
        await expect(page.locator('#countdownClock')).toBeVisible();
        const painted = await page.evaluate(() => new Promise(resolve => {
            const img = new Image();
            img.onload = () => resolve(img.naturalWidth);
            img.onerror = () => resolve(0);
            img.src = 'assets/countdown-near.webp';
        }));
        expect(painted).toBeGreaterThan(1000);                    // the picture too
        await context.close();
    });

    test('the shepherds’ watch fire burns: a small warm fire, alive, no taller than a man’s knee', async ({ page }) => {
        await page.setViewportSize({ width: 1600, height: 900 });
        await page.goto('/#countdown=dec10');
        await expect(page.locator('#countdownScreen')).toBeVisible();
        await page.waitForTimeout(2500);
        // The picture drifts a little, so the fire is looked for near where it should be: the
        // brightest warm point there, the light a little above it, and a mark of how it looks now.
        const look = () => page.evaluate(([fx, fy]) => {
            const c = document.getElementById('countdownSky');
            const k = c.width / c.clientWidth;
            const w = Math.round(120 * k), h = Math.round(80 * k);
            const x0 = Math.round(fx * c.width - w / 2), y0 = Math.round(fy * c.height - h / 2);
            const d = c.getContext('2d').getImageData(x0, y0, w, h).data;
            const at = (x, y) => { const i = (y * w + x) * 4; return [d[i], d[i + 1], d[i + 2]]; };
            let best = { red: 0, x: 0, y: 0 };
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
                const [r, , b] = at(x, y);
                if (r > best.red && r > b * 1.6) best = { red: r, x, y };
            }
            // How far up from the heart of the fire anything flame-bright reaches.
            let top = best.y;
            for (let y = best.y; y >= 0; y--) {
                let lit = false;
                for (let x = Math.max(0, best.x - Math.round(10 * k)); x < Math.min(w, best.x + Math.round(10 * k)); x++) {
                    const [r, g, b] = at(x, y);
                    if (r > 200 && g > 90 && r > b * 1.8) lit = true;
                }
                if (lit) top = y;
            }
            let mark = 0;
            for (let y = Math.max(0, best.y - 12); y < Math.min(h, best.y + 4); y++) for (let x = Math.max(0, best.x - 8); x < Math.min(w, best.x + 8); x++) mark = (mark * 31 + at(x, y)[0]) % 1000003;
            return { red: best.red, height: (best.y - top) / k, mark };
        }, [0.2133, 0.661]);
        const fire = await look();
        expect(fire.red).toBeGreaterThan(220);                       // bright and warm
        // On this screen a man by the fire stands about 45 pixels tall: the flames stay well under half of that.
        expect(fire.height).toBeLessThan(20);
        // It moves: it does not look the same from one moment to the next.
        const seen = new Set([fire.mark]);
        for (let i = 0; i < 6; i++) {
            await page.waitForTimeout(180);
            seen.add((await look()).mark);
        }
        expect(seen.size).toBeGreaterThan(2);
    });

    test('the title’s letters are whole: every stroke of the script, the J of Jesus too, lies inside its gold', async ({ browser }) => {
        // The gold is painted only inside the title's box (background-clip: text), so a stroke
        // that reaches past it is cut off. The ink of each line is measured with the title's own
        // font and set against where that line sits in the box.
        for (const [day, width, height] of [['dec7', 1440, 900], ['dec7', 390, 844], ['dec25', 1920, 1080], ['dec25', 390, 844], ['dec28', 844, 390]]) {
            const page = await browser.newPage({ viewport: { width, height } });
            await page.goto(`/#countdown=${day}`);
            await expect(page.locator('#countdownScreen')).toBeVisible();
            await page.evaluate(() => document.fonts.ready);
            await page.waitForTimeout(1900);           // Christmas Day's title has grown in (cdArrive)
            const lines = await page.evaluate(() => {
                const title = document.getElementById('countdownTitle');
                const box = title.getBoundingClientRect();
                const style = getComputedStyle(title);
                const pen = document.createElement('canvas').getContext('2d');
                pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
                // Each line's words and baseline: a word at a time, with a zero-height mark after it.
                const words = title.textContent.split(' ');
                title.textContent = '';
                const spans = words.map((word, i) => {
                    title.append(i ? ' ' + word : word);
                    const mark = document.createElement('span');
                    mark.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
                    title.append(mark);
                    return [word, mark];
                });
                const marks = spans.map(([word, mark]) => ({ word, base: mark.getBoundingClientRect().bottom }));
                const rows = [];
                marks.forEach(m => {
                    const row = rows.find(r => Math.abs(r.base - m.base) < 2);
                    if (row) row.text += ' ' + m.word; else rows.push({ base: m.base, text: m.word });
                });
                return rows.map(r => {
                    const ink = pen.measureText(r.text.replace(/ /g, ' '));
                    return { text: r.text, above: r.base - ink.actualBoundingBoxAscent - box.top, below: box.bottom - (r.base + ink.actualBoundingBoxDescent) };
                });
            });
            for (const line of lines) {
                expect(line.above, `${day} ${width}x${height} “${line.text}” top`).toBeGreaterThanOrEqual(0);
                expect(line.below, `${day} ${width}x${height} “${line.text}” bottom`).toBeGreaterThanOrEqual(0);
            }
            await page.close();
        }
    });

    test('under the living fire the pictures hold only stones and logs: no white-hot stub of rendered flame', async ({ page }) => {
        await page.goto('/');
        // The far layer and the shepherds' patch round the fire are read as they are, pixel by
        // pixel, about where the fire sits: nothing there is white-hot (every channel bright).
        const hot = await page.evaluate(async () => {
            const spots = [['assets/countdown-land.webp', [0, 0, 1, 1]], [COUNTDOWN_LAND.patches['shepherds-field'].src, COUNTDOWN_LAND.patches['shepherds-field'].box]];
            const [fx, fy] = COUNTDOWN_LAND.fire;
            const found = {};
            for (const [src, [x0, y0, x1, y1]] of spots) {
                const img = new Image();
                img.src = src;
                await img.decode();
                const c = document.createElement('canvas');
                c.width = img.naturalWidth;
                c.height = img.naturalHeight;
                const g = c.getContext('2d');
                g.drawImage(img, 0, 0);
                // The fire's place in this picture, and a box round it reaching from above the
                // flames' old tips down past the stones (in pixels of the whole 2560-wide scene).
                const sx = c.width / (x1 - x0), sy = c.height / (y1 - y0);
                const cx = (fx - x0) * sx, cy = (fy - y0) * sy, px = sx / 2560;
                const box = [cx - 22 * px, cy - 32 * px, 46 * px, 52 * px].map(Math.round);
                const d = g.getImageData(...box).data;
                let n = 0;
                for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128 && Math.min(d[i], d[i + 1], d[i + 2]) > 215) n++;
                found[src] = n;
            }
            return found;
        });
        for (const n of Object.values(hot)) expect(n).toBe(0);
    });

    test('the trees are in the picture, swaying, and still there (upright) when motion is unwelcome', async ({ page, browser }) => {
        const trees = page.waitForResponse(r => /assets\/countdown-trees\.webp/.test(r.url()));
        await page.goto('/#countdown=dec10');
        expect((await trees).status()).toBe(200);
        // The big olive over the shelter: its crown is dark against the sky beside it.
        const olive = async p => p.evaluate(() => {
            const c = document.getElementById('countdownSky');
            const s = CountdownScene.place(c.clientWidth, c.clientHeight, 0);
            const [x0, y0, x1, y1] = COUNTDOWN_LAND.trees.list.find(t => t.near && t.box[0] > 0.5).box;
            const k = c.width / c.clientWidth;
            const mean = (fx, fy) => {
                const x = Math.round((s.x + fx * s.dw) * k), y = Math.round((s.y + fy * s.dh) * k);
                const d = c.getContext('2d').getImageData(x - 10, y - 10, 20, 20).data;
                let t = 0;
                for (let i = 0; i < d.length; i += 4) t += d[i] + d[i + 1] + d[i + 2];
                return t / (d.length / 4);
            };
            return mean((x0 + x1) / 2, y0 + (y1 - y0) * 0.4) / mean(x0 - 0.04, y0 + (y1 - y0) * 0.2);
        });
        await page.waitForTimeout(1500);
        expect(await olive(page)).toBeLessThan(0.35);               // (without the trees: about 0.5)
        const calm = await browser.newContext({ reducedMotion: 'reduce' });
        const still = await calm.newPage();
        await still.goto('/#countdown=dec10');
        await still.waitForTimeout(1500);
        expect(await olive(still)).toBeLessThan(0.35);
        await calm.close();
    });

    test('the living field: the shepherds’ film while they keep watch, the flock’s once they have gone', async ({ page }) => {
        const asked = [];
        page.on('request', r => { if (/countdown-watch/.test(r.url())) asked.push(r.url().split('/').pop().split('?')[0]); });
        await page.goto('/#countdown=dec10');
        await expect(page.locator('#countdownScreen')).toBeVisible();
        await expect.poll(() => asked).toEqual(expect.arrayContaining(['countdown-watch-mask.webp', 'countdown-watch.mp4']));
        expect(asked).not.toContain('countdown-watch-flock.mp4');
        await page.goto('/#countdown=dec25');                                // Christmas Day: the shepherds have gone to the manger
        await page.reload();
        await expect.poll(() => asked).toContain('countdown-watch-flock.mp4');
    });

    test('the living shelter: its film is asked for with the story, and never when motion is unwelcome', async ({ page, browser }) => {
        // (The test browser cannot play this kind of film, so this checks what is asked for;
        // the still picture stays underneath whenever the film is not running.)
        const asked = [];
        page.on('request', r => { if (/countdown-alive/.test(r.url())) asked.push(r.url().split('/').pop().split('?')[0]); });
        await page.goto('/#countdown=dec10');
        await expect(page.locator('#countdownScreen')).toBeVisible();
        await expect.poll(() => asked).toEqual(expect.arrayContaining(['countdown-alive-mask.webp', 'countdown-alive.mp4']));
        expect(asked).not.toContain('countdown-alive-shepherds.mp4');
        // On the days the shepherds are at the manger, theirs.
        await page.goto('/#countdown=dec25');                                // Christmas Day: the shepherds have gone to the manger
        await page.reload();
        await expect.poll(() => asked).toContain('countdown-alive-shepherds.mp4');
        for (const name of ['countdown-alive.mp4', 'countdown-alive-shepherds.mp4', 'countdown-alive-magi.mp4', 'countdown-alive-mask.webp',
            'countdown-watch.mp4', 'countdown-watch-flock.mp4', 'countdown-watch-mask.webp']) {
            const res = await page.request.get(`/assets/${name}`, { headers: { Range: 'bytes=0-99' } });
            expect([name, res.status()]).toEqual([name, 206]);
        }

        const calm = await browser.newContext({ reducedMotion: 'reduce' });
        const still = await calm.newPage();
        const films = [];
        still.on('request', r => { if (/\.mp4/.test(r.url())) films.push(r.url()); });
        await still.goto('/#countdown=dec10');
        await expect(still.locator('#countdownScreen')).toBeVisible();
        await still.waitForTimeout(1500);
        expect(films).toEqual([]);
        await calm.close();
    });
});

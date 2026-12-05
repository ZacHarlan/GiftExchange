const { test, expect } = require('@playwright/test');

// The Hanukkah theme's countdown (hanukkah.js): a menorah in the window, a candle more each night.
test.describe('Countdown to Hanukkah', () => {
    const pictures = page => page.evaluate(() => performance.getEntriesByType('resource').map(r => r.name).filter(n => /hanukkah-\d\.webp/.test(n)).map(n => n.split('/').pop()));

    test('in the Hanukkah theme the button opens the menorah with a running clock, and Escape closes it', async ({ page }) => {
        await page.goto('/');
        await page.click('#toggleSettingsBtn');
        await page.selectOption('#themeSelect', 'hanukkah');
        await page.click('#saveCoreFamiliesBtn');
        const btn = page.locator('#hanukkahBtn');
        await expect(btn).toBeVisible();
        await expect(btn.locator('.countdown-btn-text')).toHaveText(/Hanukkah/);
        const strip = await btn.evaluate(el => getComputedStyle(el).backgroundImage);
        expect(strip).toContain('hanukkah-strip.webp');
        await btn.click();
        const screen = page.locator('#hanukkahScreen');
        await expect(screen).toBeVisible();
        await expect(page).toHaveURL(/#hanukkah$/);
        await expect(page.locator('#hanukkahTitle')).toHaveText(/Hanukkah/);
        await expect(page.locator('#hanukkahVerse')).not.toBeEmpty();
        await expect(page.locator('#countdownScreen')).toBeHidden();
        await page.keyboard.press('Escape');
        await expect(screen).toBeHidden();
        await expect(page).not.toHaveURL(/#hanukkah/);
    });

    test('a preview link shows a night of the festival: its picture, its candles, the time to the next', async ({ page }) => {
        await page.goto('/#hanukkah=night3');
        await expect(page.locator('#hanukkahScreen')).toBeVisible();
        await expect(page.locator('#hanukkahTitle')).toHaveText('Happy Hanukkah');
        await expect(page.locator('#hanukkahLine')).toHaveText('The third night of Hanukkah');
        await expect(page.locator('#hanukkahDetail')).toHaveText('Three candles and the shamash');
        await expect(page.locator('#hanukkahCaption')).toHaveText('The fourth candle is lit in');
        // The verse's reference opens its passage on Faith Through Time; the line under it, the day's prince.
        const ref = page.locator('#hanukkahVerse a');
        await expect(ref).toHaveText('Numbers 7:24');
        await expect(ref).toHaveAttribute('href', 'https://faiththroughtime.com/#/read/numbers/7?v=24-29&study=24');
        await expect(page.locator('#hanukkahDeeper')).toBeVisible();
        await expect(page.locator('#hanukkahDeeper a').first()).toHaveText('Eliab, prince of Zebulun');
        await expect(page.locator('#hanukkahDeeper a').first()).toHaveAttribute('href', 'https://faiththroughtime.com/#/person/eliab-son-of-helon');
        await expect(page.locator('#hanukkahClock [data-unit="days"]')).toBeHidden();
        await expect(page.locator('#hanukkahClock [data-unit="hours"] .cd-digits')).toHaveAttribute('data-value', '22');
        await expect.poll(() => pictures(page)).toEqual(['hanukkah-3.webp']);
        // The picture is on the canvas: where the shamash burns it is bright, the far corner dark.
        await page.waitForTimeout(3500);
        const lit = await page.evaluate(() => {
            const c = document.getElementById('hanukkahSky');
            const ctx = c.getContext('2d');
            const sum = (x, y) => { const d = ctx.getImageData(Math.round(x * c.width), Math.round(y * c.height), 4, 4).data; return d[0] + d[1] + d[2]; };
            return { flame: sum(0.5, 0.383), corner: sum(0.02, 0.05), wax: sum(0.5, 0.43), blue: (() => { const d = ctx.getImageData(Math.round(0.5 * c.width) - 1, Math.round(0.3985 * c.height), 3, 3).data; return [d[0], d[2]]; })() };
        });
        expect(lit.flame).toBeGreaterThan(450);
        expect(lit.corner).toBeLessThan(120);
        // A candle flame, not a blob: pale gold in its body, and blue at its foot about the wick.
        expect(lit.blue[1]).toBeGreaterThan(lit.blue[0] * 0.8);
    });

    test('on the eighth night every candle burns and there is no clock', async ({ page }) => {
        await page.goto('/#hanukkah=night8');
        await expect(page.locator('#hanukkahLine')).toHaveText('The eighth night of Hanukkah');
        await expect(page.locator('#hanukkahClock')).toBeHidden();
        await expect.poll(() => pictures(page)).toEqual(['hanukkah-8.webp']);
    });

    test('on a phone the words fit the screen and stay above the candles', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto('/#hanukkah=night5');
        await expect(page.locator('#hanukkahScreen')).toBeVisible();
        for (const id of ['hanukkahTitle', 'hanukkahClock', 'hanukkahLine', 'hanukkahDetail', 'hanukkahVerse']) {
            const box = await page.locator(`#${id}`).boundingBox();
            expect(box.x, id).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width, id).toBeLessThanOrEqual(390);
        }
        const detail = await page.locator('#hanukkahDetail').boundingBox();
        const shamash = await page.evaluate(() => 844 - (975 / (16 / 9)) * (1 - 0.3967));
        expect(detail.y + detail.height).toBeLessThan(shamash - 40);
    });
});

const { test, expect } = require('@playwright/test');

test.describe('Landing page', () => {
    test('opens on the tree and its presents above the title, on one line even on a phone', async ({ page }) => {
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        const picture = page.waitForResponse(r => /assets\/hero\.webp/.test(r.url()));
        await page.goto('/');
        expect((await picture).status()).toBe(200);
        const tree = page.locator('.hero-christmas');
        await expect(tree).toBeVisible();
        expect(await tree.evaluate(img => img.naturalWidth)).toBe(1000);
        const art = await tree.boundingBox();
        const card = await page.locator('.container').boundingBox();
        expect(art.x).toBeGreaterThanOrEqual(card.x);                         // inside the card, not across the page
        expect(art.x + art.width).toBeLessThanOrEqual(card.x + card.width);
        const title = await page.locator('header h1').boundingBox();
        expect(title.y).toBeGreaterThanOrEqual(art.y + art.height - 30);      // the title sits under the picture

        await page.setViewportSize({ width: 390, height: 844 });
        const lines = await page.locator('header h1').evaluate(h1 => {
            const range = document.createRange();
            range.selectNodeContents(h1);
            return new Set([...range.getClientRects()].map(r => Math.round(r.top))).size;
        });
        expect(lines).toBe(1);
        const small = await page.locator('header h1').boundingBox();
        expect(small.x).toBeGreaterThanOrEqual(-12);               // the script's flourishes may overhang a little
        expect(small.x + small.width).toBeLessThanOrEqual(402);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);   // nothing spills sideways
        expect(errors).toEqual([]);
    });

    test('“See a demo” draws names for a pretend family and saves none of it', async ({ page }) => {
        await page.goto('/');
        await expect(page.locator('#tourInvite')).toBeVisible();
        await page.click('#demoBtn');
        await expect(page.locator('#loadingOverlay')).toBeVisible();          // the gift-opening reveal plays
        await expect(page.locator('#resultsSection')).toBeVisible({ timeout: 15000 });
        await expect(page.locator('.result-card')).toHaveCount(8);
        await expect(page.locator('#demoNote')).toBeVisible();
        await expect(page.locator('#demoNote')).toContainText('demo');
        expect(await page.evaluate(() => [localStorage.getItem('giftExchange.participants'), Object.keys(localStorage).filter(k => /history|matches/i.test(k)).map(k => localStorage.getItem(k)).join('')]))
            .toEqual([null, '']);

        await page.click('#demoEndBtn');
        await expect(page.locator('#resultsSection')).toBeHidden();
        await expect(page.locator('#nameList li')).toHaveCount(0);
        await expect(page.locator('#firstNameInput')).toBeFocused();
        await page.reload();
        await expect(page.locator('#nameList li')).toHaveCount(0);
        await expect(page.locator('#tourInvite')).toBeHidden();               // seen it: not offered again
    });

    test('the name form starts with two boxes and a plain Add button; the optional ones open on request', async ({ page }) => {
        await page.goto('/');
        await expect(page.locator('#groupInput')).toBeHidden();
        await expect(page.locator('#wishlistInput')).toBeHidden();
        const add = await page.locator('#addBtn').boundingBox();
        const first = await page.locator('#firstNameInput').boundingBox();
        expect(add.height).toBeLessThanOrEqual(first.height + 2);             // no taller than the boxes beside it
        await expect(page.locator('#addBtn')).toContainText('Add');

        await page.fill('#firstNameInput', 'Sam');
        await page.fill('#lastNameInput', 'Example');
        await page.press('#lastNameInput', 'Enter');
        await expect(page.locator('#nameList li')).toHaveCount(1);
        await expect(page.locator('#emptyState')).toBeHidden();

        await page.click('#moreFieldsBtn');
        await expect(page.locator('#groupInput')).toBeFocused();
        await page.fill('#firstNameInput', 'Pat');
        await page.fill('#lastNameInput', 'Sample');
        await page.fill('#wishlistInput', 'Socks');
        await page.click('#addBtn');
        await page.reload();
        await expect(page.locator('#nameList li')).toHaveCount(2);
        await expect(page.locator('#wishlistInput')).toBeVisible();           // this list uses them, so they stay open
    });

    test('the countdown strip shows the Nativity, the sleeps left and a running clock', async ({ page }) => {
        await page.clock.install({ time: new Date(2026, 10, 28, 8, 17, 30) });
        const strip = page.waitForResponse(r => /assets\/countdown-strip\.webp/.test(r.url()));
        await page.goto('/');
        expect((await strip).status()).toBe(200);
        const btn = page.locator('#countdownBtn');
        await expect(btn).toContainText('27 sleeps until Christmas');
        await expect(btn.locator('.countdown-btn-clock')).toHaveText('26d 15h 42m 30s');
        await page.clock.runFor(2000);
        await expect(btn.locator('.countdown-btn-clock')).toHaveText('26d 15h 42m 28s');
        const box = await btn.boundingBox();
        const card = await page.locator('.container').boundingBox();
        expect(box.width).toBeGreaterThan(card.width * 0.8);                  // a strip, not a pill
        await btn.click();
        await expect(page.locator('#countdownScreen')).toBeVisible();
    });

    test('the lights are strung across the top of the card, and the audio buttons are drawn icons', async ({ page }) => {
        await page.goto('/');
        const lights = await page.locator('.lights').boundingBox();
        const card = await page.locator('.container').boundingBox();
        expect(Math.abs(lights.y - card.y)).toBeLessThan(20);
        await expect(page.locator('.lights span')).toHaveCount(14);
        await expect(page.locator('#musicToggle svg')).toBeVisible();
        await expect(page.locator('#soundToggle svg')).toBeVisible();
        await page.click('#soundToggle');
        await expect(page.locator('#soundToggle')).toHaveClass(/muted/);
        await expect(page.locator('#soundToggle svg')).toBeVisible();
    });

    test('a shared link has a title, a description and a picture', async ({ page, request }) => {
        await page.goto('/');
        const meta = name => page.locator(`meta[property="og:${name}"]`).getAttribute('content');
        expect(await meta('title')).toContain('Holiday Gift Exchange');
        expect(await meta('image')).toBe('https://zacharlan.github.io/GiftExchange/assets/share.jpg');
        expect((await meta('description')).length).toBeGreaterThan(40);
        const picture = await request.get('/assets/share.jpg');
        expect(picture.status()).toBe(200);
        expect(picture.headers()['content-type']).toBe('image/jpeg');
        expect((await picture.body()).length).toBeGreaterThan(20000);
    });

    test('the Christmas theme does not show the Hanukkah countdown', async ({ page }) => {
        await page.goto('/');
        await expect(page.locator('#countdownBtn')).toBeVisible();
        await expect(page.locator('#hanukkahBtn')).toBeHidden();
    });

    test('the Hanukkah theme keeps its menorah and has no Christmas tree or Christmas countdown', async ({ page }) => {
        await page.goto('/');
        await page.click('#toggleSettingsBtn');
        await page.selectOption('#themeSelect', 'hanukkah');
        await page.click('#saveCoreFamiliesBtn');
        await expect(page.locator('.hero-hanukkah')).toBeVisible();
        await expect(page.locator('.hero-christmas')).toBeHidden();
        await expect(page.locator('#countdownBtn')).toBeHidden();
        await expect(page.locator('#hanukkahBtn')).toBeVisible();          // it has a countdown of its own
        await expect(page.locator('header h1')).toBeVisible();
    });
});

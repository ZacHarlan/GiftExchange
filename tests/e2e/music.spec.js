const { test, expect } = require('@playwright/test');

test.describe('Background music', () => {
    test('starts quietly after the first click, and the 🎵 button turns it off and remembers', async ({ page }) => {
        await page.goto('/');
        const music = page.waitForRequest(/assets\/music-christmas\.mp3/);
        await page.click('#firstNameInput'); // any first interaction
        await music;
        await expect(page.locator('#musicToggle')).toHaveAttribute('aria-pressed', 'true');

        await page.click('#musicToggle');
        await expect(page.locator('#musicToggle')).toHaveAttribute('aria-pressed', 'false');
        await page.reload();
        await expect(page.locator('#musicToggle')).toHaveAttribute('aria-pressed', 'false');
        await expect(page.locator('#musicToggle')).toHaveClass(/muted/);
    });

    test('the countdown plays Silent Night, and the page music comes back on leaving it', async ({ page }) => {
        await page.goto('/');
        const carol = page.waitForRequest(/assets\/music-silent-night\.mp3/);
        await page.click('#countdownBtn');
        const reply = await (await carol).response();
        expect(reply.status()).toBeLessThan(400);
        const back = page.waitForRequest(/assets\/music-christmas\.mp3/);
        await page.click('#countdownClose');
        await back;
    });
});

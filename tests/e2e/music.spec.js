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
        // Every player the page makes is noted. (Watching the network is not enough: a browser
        // may play a file it already holds without asking for it again.)
        await page.addInitScript(() => {
            const Real = window.Audio;
            window.madeAudio = [];
            window.Audio = function (src) { window.madeAudio.push(src); return new Real(src); };
        });
        await page.goto('/');
        const carol = page.waitForRequest(/assets\/music-silent-night\.mp3/);
        await page.click('#countdownBtn');
        const reply = await (await carol).response();
        expect(reply.status()).toBeLessThan(400);
        await expect.poll(() => page.evaluate(() => window.madeAudio.at(-1))).toBe('assets/music-silent-night.mp3');
        await page.click('#countdownClose');
        await expect.poll(() => page.evaluate(() => window.madeAudio.at(-1))).toBe('assets/music-christmas.mp3');
    });

    // Notes every player the page makes, and keeps it, to see what is playing.
    const notePlayers = page => page.addInitScript(() => {
        const Real = window.Audio;
        window.madeAudio = [];
        window.players = [];
        window.Audio = function (src) { window.madeAudio.push(src); const a = new Real(src); window.players.push(a); return a; };
    });

    test('every piece to pick from is served as music', async ({ request }) => {
        for (const name of ['christmas', 'silent-night', 'silent-night-2', 'o-holy-night', 'o-holy-night-violin', 'god-rest-ye', 'en-attendant-noel']) {
            const reply = await request.get(`/assets/music-${name}.mp3`);
            expect(reply.status(), name).toBe(200);
            expect(reply.headers()['content-type'], name).toBe('audio/mpeg');
        }
    });

    test('a piece picked from the menu plays, and is remembered', async ({ page }) => {
        await notePlayers(page);
        await page.goto('/');
        await page.click('#musicPick');
        const menu = page.locator('#musicMenu');
        await expect(menu).toBeVisible();
        await expect(menu.locator('[role="menuitemradio"]')).toHaveCount(9);
        await expect(menu.locator('[aria-checked="true"]')).toContainText('Our pick for each screen');
        await menu.getByText('God Rest Ye Merry Gentlemen').click();
        await expect(menu).toBeHidden();
        await expect.poll(() => page.evaluate(() => window.madeAudio.at(-1))).toBe('assets/music-god-rest-ye.mp3');
        // It really plays: the time moves on.
        await expect.poll(() => page.evaluate(() => window.players.at(-1).currentTime), { timeout: 10000 }).toBeGreaterThan(0.5);
        expect(await page.evaluate(() => window.players.at(-1).paused)).toBe(false);

        await page.reload();
        await page.click('#musicPick');
        await expect(page.locator('#musicMenu [aria-checked="true"]')).toContainText('God Rest Ye Merry Gentlemen');
        await page.keyboard.press('Escape');
        await expect(page.locator('#musicMenu')).toBeHidden();
    });

    test('on the countdown a picked piece plays instead of Silent Night, and its own menu changes it', async ({ page }) => {
        await notePlayers(page);
        await page.addInitScript(() => localStorage.setItem('giftExchange.musicTrack', 'o-holy-night-violin'));
        await page.goto('/');
        await page.click('#countdownBtn');
        await expect.poll(() => page.evaluate(() => window.madeAudio.at(-1))).toBe('assets/music-o-holy-night-violin.mp3');
        expect(await page.evaluate(() => window.madeAudio)).not.toContain('assets/music-silent-night.mp3');

        await page.click('#countdownMusicPick');
        const menu = page.locator('#countdownMusicMenu');
        await expect(menu).toBeVisible();
        await page.keyboard.press('Escape');                 // shuts the menu, not the countdown
        await expect(menu).toBeHidden();
        await expect(page.locator('#countdownScreen')).toBeVisible();

        await page.click('#countdownMusicPick');
        await menu.getByText('Our pick for each screen').click();
        await expect.poll(() => page.evaluate(() => window.madeAudio.at(-1))).toBe('assets/music-silent-night.mp3');
        await page.click('#countdownClose');
        await expect.poll(() => page.evaluate(() => window.madeAudio.at(-1))).toBe('assets/music-christmas.mp3');
    });

    // The Advent doors' bells were written in C major and sounded sour over Silent Night,
    // which is in B flat. Every note the page plays is listened for.
    test('an Advent door’s sounds are in the key of the music, and in C with the music off', async ({ page }) => {
        await page.addInitScript(() => {
            window.notes = [];
            const make = BaseAudioContext.prototype.createOscillator;
            BaseAudioContext.prototype.createOscillator = function () {
                const osc = make.call(this);
                const set = osc.frequency.setValueAtTime.bind(osc.frequency);
                osc.frequency.setValueAtTime = (v, t) => { window.notes.push(v); return set(v, t); };
                return osc;
            };
        });
        await page.clock.install({ time: new Date(2026, 11, 7, 20, 0, 0) });
        await page.goto('/');
        await page.click('#countdownBtn');                   // the countdown's Silent Night, in B flat
        await expect(page.locator('#countdownMusic')).toHaveAttribute('aria-pressed', 'true');
        const near = (list, f) => list.some(v => Math.abs(v - f) < 0.5);
        const heard = () => page.evaluate(() => window.notes.splice(0));

        await heard();
        await page.locator('#countdownCalendar .cd-door').nth(3).click();      // 4 December: the harp
        await expect.poll(async () => near(await page.evaluate(() => window.notes), 587.33), { timeout: 8000 }).toBe(true);
        let notes = await heard();
        expect(near(notes, 698.46)).toBe(true);              // the door's bell: F, not G
        expect(near(notes, 783.99)).toBe(false);
        expect(near(notes, 659.25)).toBe(false);             // the harp's E is a D
        await page.click('#countdownDayClose');

        await page.click('#countdownMusic');                 // music off: the bells as written
        await expect(page.locator('#countdownMusic')).toHaveAttribute('aria-pressed', 'false');
        await page.locator('#countdownCalendar .cd-door').nth(4).click();      // 5 December: the lullaby
        await expect.poll(async () => near(await page.evaluate(() => window.notes), 1318.51), { timeout: 8000 }).toBe(true);
        notes = await heard();
        expect(near(notes, 783.99)).toBe(true);
    });

    test('a sheep’s door plays the recording of a real sheep, after the creak', async ({ page }) => {
        await notePlayers(page);
        await page.clock.install({ time: new Date(2026, 11, 7, 20, 0, 0) });
        await page.goto('/');
        await page.click('#countdownBtn');
        const asked = page.waitForResponse(r => /assets\/sound-sheep\.mp3/.test(r.url()));
        await page.locator('#countdownCalendar .cd-door').nth(6).click();      // 7 December
        const reply = await asked;                                             // fetched while the door creaks
        expect(reply.status()).toBeLessThan(400);
        expect(reply.headers()['content-type']).toBe('audio/mpeg');
        const sheep = () => page.evaluate(() => {
            const p = window.players.find(a => /sound-sheep\.mp3$/.test(a.src));
            return p ? { time: p.currentTime, paused: p.paused, length: p.duration } : null;
        });
        expect((await sheep()).time).toBe(0);                                  // not before the creak is done
        await expect.poll(async () => (await sheep()).time, { timeout: 10000 }).toBeGreaterThan(0.5);
        const heard = await sheep();
        expect(heard.length).toBeGreaterThan(3);
        expect(heard.length).toBeLessThan(4);
    });

    test('the Hanukkah countdown has the menu too, and picking there turns the music back on', async ({ page }) => {
        await notePlayers(page);
        await page.addInitScript(() => localStorage.setItem('giftExchange.music', 'off'));
        await page.goto('/#hanukkah=night3');
        await expect(page.locator('#hanukkahScreen')).toBeVisible();
        await expect(page.locator('#hanukkahMusic')).toHaveAttribute('aria-pressed', 'false');
        await page.click('#hanukkahMusicPick');
        await page.locator('#hanukkahMusicMenu').getByText('All of them, one after another').click();
        await expect(page.locator('#hanukkahMusic')).toHaveAttribute('aria-pressed', 'true');
        await expect.poll(() => page.evaluate(() => window.madeAudio.at(-1))).toBe('assets/music-christmas.mp3');
        expect(await page.evaluate(() => window.players.at(-1).loop)).toBe(false);   // moves on when it ends
    });
});

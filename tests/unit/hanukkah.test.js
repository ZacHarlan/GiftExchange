/**
 * @jest-environment jsdom
 */

const { FlipClock, paintFlame, ChristmasCountdown } = require('../../countdown.js');
global.FlipClock = FlipClock;
global.paintFlame = paintFlame;                       // in the page, countdown.js is loaded first
global.ChristmasCountdown = ChristmasCountdown;
const { HanukkahCalendar, HanukkahScene, HanukkahUI, HANUKKAH_ART, HANUKKAH_VERSES } = require('../../hanukkah.js');

const at = (...args) => HanukkahCalendar.at(new Date(...args));

describe('HanukkahCalendar', () => {
    test('works out when Hanukkah falls (25 Kislev) from the Hebrew calendar', () => {
        // The first day of Hanukkah; the first candle is lit the evening before.
        const known = {
            2023: [11, 8], 2024: [11, 26], 2025: [11, 15], 2026: [11, 5], 2027: [11, 25], 2028: [11, 13],
            2029: [11, 2], 2030: [11, 21], 2031: [11, 10], 2032: [10, 28], 2033: [11, 17], 2034: [11, 7], 2035: [11, 26],
        };
        for (const [year, [month, day]] of Object.entries(known)) {
            expect(HanukkahCalendar.firstDay(Number(year))).toEqual({ year: Number(year), month, day });
        }
        expect(HanukkahCalendar.lighting(2026, 1)).toEqual(new Date(2026, 11, 4, 17));
        expect(HanukkahCalendar.lighting(2026, 8)).toEqual(new Date(2026, 11, 11, 17));
    });

    test('before the first candle it counts the days, hours, minutes and seconds to it', () => {
        const s = at(2026, 10, 29, 10, 0, 0);
        expect(s).toMatchObject({ year: 2026, night: 0, next: 1, days: 5, hours: 7, minutes: 0, seconds: 0, sleeps: 5 });
        expect(s.target).toEqual(new Date(2026, 11, 4, 17));
        expect(HanukkahCalendar.line(s)).toBe('5 nights until the first candle');
        expect(HanukkahCalendar.detail(s)).toMatch(/2026.* · at sundown$/);
        expect(HanukkahCalendar.caption(s)).toBe('');
        expect(HanukkahCalendar.teaser(s)).toEqual(['5 nights until Hanukkah', '5d 07h 00m 00s']);
        expect(HanukkahCalendar.line(at(2026, 11, 3, 9))).toBe('The first candle is lit tomorrow night');
        expect(HanukkahCalendar.line(at(2026, 11, 4, 9))).toBe('The first candle is lit tonight');
        expect(HanukkahCalendar.teaser(at(2026, 11, 4, 9))[0]).toBe('Hanukkah begins tonight');
        expect(at(2026, 11, 4, 16, 59, 59, 400)).toMatchObject({ night: 0, totalSeconds: 1 });
    });

    test('each evening one more candle: the night, the candles, and the time to the next', () => {
        const first = at(2026, 11, 4, 17, 0, 0);
        expect(first).toMatchObject({ night: 1, next: 2, days: 1, hours: 0, minutes: 0, seconds: 0, totalSeconds: 86400 });
        expect(HanukkahCalendar.line(first)).toBe('The first night of Hanukkah');
        expect(HanukkahCalendar.detail(first)).toBe('One candle and the shamash');
        expect(HanukkahCalendar.caption(first)).toBe('The second candle is lit in');

        const third = at(2026, 11, 6, 18, 30, 0);
        expect(third).toMatchObject({ night: 3, next: 4, hours: 22, minutes: 30 });
        expect(HanukkahCalendar.line(third)).toBe('The third night of Hanukkah');
        expect(HanukkahCalendar.detail(third)).toBe('Three candles and the shamash');
        expect(HanukkahCalendar.teaser(third)).toEqual(['The third night of Hanukkah', 'Three candles and the shamash']);
        // The next morning it is still the third night's candles, until the fourth is lit.
        expect(at(2026, 11, 7, 9).night).toBe(3);
        expect(at(2026, 11, 7, 17).night).toBe(4);
    });

    test('the eighth night has nothing left to count; when it ends the count turns to next year', () => {
        const eighth = at(2026, 11, 11, 20, 0, 0);
        expect(eighth).toMatchObject({ night: 8, next: null, target: null, totalSeconds: 0 });
        expect(HanukkahCalendar.detail(eighth)).toBe('All eight candles and the shamash');
        expect(HanukkahCalendar.caption(eighth)).toBe('');
        expect(at(2026, 11, 12, 16, 59).night).toBe(8);
        const after = at(2026, 11, 12, 17, 0, 0);
        expect(after).toMatchObject({ night: 0, year: 2027 });
        expect(after.target).toEqual(new Date(2027, 11, 24, 17));
    });

    test('a Hanukkah that runs into January is still the same festival', () => {
        // 2027: first candle 24 December, eighth on 31 December, ending 1 January 2028.
        expect(at(2027, 11, 31, 18)).toMatchObject({ year: 2027, night: 8 });
        expect(at(2028, 0, 1, 9)).toMatchObject({ year: 2027, night: 8 });
        expect(at(2028, 0, 1, 18)).toMatchObject({ year: 2028, night: 0 });
        // 2024: first candle 25 December; the eighth burns on New Year's Day 2025.
        expect(at(2025, 0, 1, 20)).toMatchObject({ year: 2024, night: 8 });
    });

    test('each night has a verse of that day\u2019s Torah reading: the princes\u2019 offerings for the dedication of the altar', () => {
        expect(HANUKKAH_VERSES).toHaveLength(9);
        // Every one from the five books of Moses
        HANUKKAH_VERSES.forEach(v => {
            expect(v.ref).toMatch(/^(Genesis|Exodus|Leviticus|Numbers|Deuteronomy) \d+:\d+(–\d+)?$/);
            expect(v.text.length).toBeGreaterThan(10);
            // quotation marks inside a verse are opened and closed
            expect((v.text.match(/‘/g) || []).length).toBe((v.text.match(/’/g) || []).length);
        });
        expect(HanukkahCalendar.verse(at(2026, 10, 29, 10))).toEqual(expect.objectContaining({ ref: 'Exodus 27:20' }));   // waiting: the oil for the lamp
        expect(HanukkahCalendar.verse(at(2026, 10, 29, 10)).text).toMatch(/pure olive oil beaten for the light/);
        expect(HanukkahCalendar.verse(at(2026, 11, 4, 18)).ref).toBe('Numbers 7:11');               // the first night: each prince on his day
        expect(HANUKKAH_VERSES[1].text).toMatch(/each prince on his day, for the dedication of the altar/);
        // nights two to seven: the verse that opens that day's offering, the day named as the night is
        const nightVerse = {
            second: /^On the second day .+, prince of .+ …$/,
            third: /^On the third day .+, prince of .+ …$/,
            fourth: /^On the fourth day .+, prince of .+ …$/,
            fifth: /^On the fifth day .+, prince of .+ …$/,
            sixth: /^On the sixth day .+, prince of .+ …$/,
            seventh: /^On the seventh day .+, prince of .+ …$/,
        };
        ['second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'].forEach((nth, i) => {
            expect(HANUKKAH_VERSES[i + 2].ref).toBe(`Numbers 7:${18 + i * 6}`);
            expect(HANUKKAH_VERSES[i + 2].text).toMatch(nightVerse[nth]);
        });
        expect(HanukkahCalendar.verse(at(2026, 11, 11, 18)).ref).toBe('Numbers 8:2');               // the eighth night: when thou lightest the lamps
    });

    test('each night\u2019s verse leads to its passage on Faith Through Time, and to the people and the feast behind it', () => {
        const base = 'https://faiththroughtime.com/';
        const night = n => HanukkahCalendar.links({ night: n });
        // the passage the verse stands in, marked in its chapter, the study panel on the verse shown
        expect(night(0).reading.href).toBe(`${base}#/read/exodus/27?v=20-21&study=20`);
        expect(night(1).reading.href).toBe(`${base}#/read/numbers/7?v=1-17&study=11`);
        expect(night(3).reading.href).toBe(`${base}#/read/numbers/7?v=24-29&study=24`);
        expect(night(8).reading.href).toBe(`${base}#/read/numbers/8?v=1-4&study=2`);
        HANUKKAH_VERSES.forEach((v, n) => {
            const [, from, to, study] = night(n).reading.href.match(/\?v=(\d+)-(\d+)&study=(\d+)$/).map(Number);
            expect(study).toBeGreaterThanOrEqual(from);
            expect(study).toBeLessThanOrEqual(to);
            expect(night(n).deeper.length).toBeGreaterThanOrEqual(1);
            expect(night(n).deeper.length).toBeLessThanOrEqual(2);
            night(n).deeper.forEach(d => expect(d.href).toMatch(/^https:\/\/faiththroughtime\.com\/#\/(event|person)\/[a-z-]+$/));
        });
        // nights two to seven: that day's prince, the one the verse names
        ['nethaneel-son-of-zuar', 'eliab-son-of-helon', 'elizur-son-of-shedeur', 'shelumiel-son-of-zurishaddai',
            'eliasaph-son-of-deuel', 'elishama-son-of-ammihud'].forEach((slug, i) => {
            const prince = night(i + 2).deeper[0];
            expect(prince.href).toBe(`${base}#/person/${slug}`);
            expect(HANUKKAH_VERSES[i + 2].text).toContain(prince.text.split(',')[0]);
        });
        expect(night(1).deeper.map(d => d.href)).toContain(`${base}#/person/nahshon`);   // who gave first
        expect(night(8).deeper[0].href).toBe(`${base}#/person/aaron`);                     // who lit the lamps
        expect(night(0).deeper[0].href).toBe(`${base}#/event/rededication-of-the-temple`); // what the feast remembers
    });
});

describe('HanukkahScene', () => {
    test('the shamash and one candle for each night; nothing burns before the first', () => {
        expect(HanukkahScene.flamesLit(0)).toBe(0);
        expect(HanukkahScene.flamesLit(1)).toBe(2);
        expect(HanukkahScene.flamesLit(8)).toBe(9);
        expect(HANUKKAH_ART.flames).toHaveLength(9);
        // The shamash stands in the middle, higher; the candles are set in from the viewer's right.
        const [shamash, ...candles] = HANUKKAH_ART.flames;
        expect(shamash[0]).toBeCloseTo(0.5, 2);
        candles.forEach(c => expect(c[1]).toBeGreaterThan(shamash[1]));
        for (let i = 1; i < candles.length; i++) expect(candles[i][0]).toBeLessThan(candles[i - 1][0]);
    });

    test('the picture stands on the bottom of the screen, and a phone still sees the whole menorah', () => {
        const wide = HanukkahScene.place(1920, 1080);
        expect(wide).toMatchObject({ x: 0, y: 0, dw: 1920, dh: 1080 });
        const laptop = HanukkahScene.place(1280, 800);
        expect(laptop.dh).toBeCloseTo(800, 5);
        expect(laptop.x).toBeLessThan(0);                               // a little is cut from each side
        const phone = HanukkahScene.place(390, 844);
        expect(phone.y + phone.dh).toBeCloseTo(844, 5);
        expect(phone.dh).toBeLessThan(844);                             // the wall above is left dark
        const xs = phone.flames.map(f => f.x);
        expect(Math.min(...xs)).toBeGreaterThan(20);
        expect(Math.max(...xs)).toBeLessThan(370);
        // Wider than the picture: it keeps its shape, centred.
        const ultra = HanukkahScene.place(2560, 1080);
        expect(ultra.dw).toBeCloseTo(1920, 5);
        expect(ultra.x).toBeCloseTo(320, 5);
    });

    test('the flames only sway and breathe gently: no sudden movements', () => {
        // Record where each flame's tip is drawn, sixty times a second for two minutes.
        const tips = [];
        const b = new Proxy({}, {
            get: (target, key) => {
                if (key === 'createRadialGradient' || key === 'createLinearGradient') return () => ({ addColorStop() { } });
                if (key === 'bezierCurveTo') return (...args) => { if (tips.at(-1).length < 2) tips.at(-1).push([args[4], args[5]]); };
                if (key === 'beginPath') return () => { tips.push([]); };
                return typeof target[key] === 'undefined' ? () => { } : target[key];
            },
            set: (target, key, value) => { target[key] = value; return true; },
        });
        const scene = new HanukkahScene(null);
        const at = HanukkahScene.place(1920, 1080);
        const s = at.dw * 0.0029;                                   // half a flame's width
        let before = null;
        let fastest = 0;
        for (let frame = 0; frame < 60 * 120; frame++) {
            tips.length = 0;
            scene.drawFlames(b, frame / 60, at, 9, 1);
            const now = tips.filter((_, i) => i % 2 === 0).map(t => t[0]);   // each flame's body (its heart follows)
            if (before) now.forEach(([x, y], i) => { fastest = Math.max(fastest, Math.hypot(x - before[i][0], y - before[i][1]) * 60); });
            before = now;
        }
        expect(fastest).toBeGreaterThan(0);                         // they do move,
        expect(fastest).toBeLessThan(s * 3.2);                      // but a tip never travels more than a flame's width and a half in a second
    });

    test('asks for each night\'s picture once, and without a canvas does nothing', () => {
        const scene = new HanukkahScene(null);
        scene.setNight(3);
        scene.setNight(3);
        scene.setNight(12);
        expect(scene.night).toBe(8);
        expect(scene.ready()).toBe(false);
        expect(() => scene.draw(1)).not.toThrow();
        expect(HANUKKAH_ART.src(3)).toBe('assets/hanukkah-3.webp');
    });
});

describe('HanukkahUI', () => {
    const DOM = `
        <button id="hanukkahBtn"><span class="countdown-btn-text"></span><span class="countdown-btn-clock"></span></button>
        <section id="hanukkahScreen" class="countdown hanukkah-countdown hidden" tabindex="-1">
            <canvas id="hanukkahSky"></canvas>
            <span id="hanukkahEyebrow"></span><h2 id="hanukkahTitle"></h2><p id="hanukkahCaption"></p>
            <div id="hanukkahClock"></div><p id="hanukkahLine"></p><p id="hanukkahDetail"></p><p id="hanukkahVerse"></p><p id="hanukkahDeeper" hidden></p>
            <button id="hanukkahMusic"></button><button id="hanukkahShare"></button>
            <button id="hanukkahFullscreen"></button><button id="hanukkahClose"></button>
        </section>`;
    let clock;
    function make(start, extra = {}) {
        document.body.innerHTML = DOM;
        clock = new Date(...start);
        const sound = { play: jest.fn() };
        const onOpen = jest.fn();
        const ui = new HanukkahUI({
            root: document.getElementById('hanukkahScreen'),
            openers: [document.getElementById('hanukkahBtn')],
            sound, onOpen,
            now: () => new Date(clock.getTime()),
            ...extra,
        });
        return { ui, sound, onOpen, root: document.getElementById('hanukkahScreen'), btn: document.getElementById('hanukkahBtn') };
    }
    const advance = (ui, seconds) => { clock = new Date(clock.getTime() + seconds * 1000); ui.tick(false); };
    const shown = unit => document.querySelector(`[data-unit="${unit}"] .cd-digits`).dataset.value;
    const text = id => document.getElementById(id).textContent;

    beforeEach(() => {
        jest.useFakeTimers();
        window.history.replaceState(null, '', '/');
        document.body.className = '';
    });
    afterEach(() => jest.useRealTimers());

    test('the button says how long is left, and opens the screen with a running clock', () => {
        const { ui, btn, root, onOpen, sound } = make([2026, 10, 29, 10, 0, 0]);
        expect(btn.querySelector('.countdown-btn-text').textContent).toBe('5 nights until Hanukkah');
        expect(btn.querySelector('.countdown-btn-clock').textContent).toBe('5d 07h 00m 00s');
        expect(root.classList.contains('hidden')).toBe(true);
        btn.click();
        expect(root.classList.contains('hidden')).toBe(false);
        expect(document.body.classList.contains('countdown-open')).toBe(true);
        expect(window.location.hash).toBe('#hanukkah');
        expect(onOpen).toHaveBeenCalledTimes(1);
        expect(sound.play).toHaveBeenCalledWith('chime');
        expect(text('hanukkahTitle')).toBe('Hanukkah is coming');
        expect(text('hanukkahEyebrow')).toBe('Counting down to Hanukkah');
        expect(text('hanukkahLine')).toBe('5 nights until the first candle');
        expect(text('hanukkahVerse')).toMatch(/pure olive oil.*Exodus 27:20$/);
        expect([shown('days'), shown('hours'), shown('minutes'), shown('seconds')]).toEqual(['5', '07', '00', '00']);
        expect(ui.scene.night).toBe(0);
        advance(ui, 1);
        expect([shown('hours'), shown('minutes'), shown('seconds')]).toEqual(['06', '59', '59']);
        expect(root.classList.contains('is-festival')).toBe(false);
    });

    test('when the first candle is lit the screen turns to the festival, with bells', () => {
        const { ui, btn, root, sound } = make([2026, 11, 4, 16, 59, 57]);
        btn.click();
        sound.play.mockClear();
        advance(ui, 1);
        expect(sound.play).toHaveBeenLastCalledWith('tick');
        advance(ui, 2);
        expect(sound.play).toHaveBeenLastCalledWith('bells');
        expect(root.classList.contains('is-festival')).toBe(true);
        expect(text('hanukkahTitle')).toBe('Happy Hanukkah');
        expect(text('hanukkahEyebrow')).toBe('The Festival of Lights');
        expect(text('hanukkahLine')).toBe('The first night of Hanukkah');
        expect(text('hanukkahDetail')).toBe('One candle and the shamash');
        expect(text('hanukkahCaption')).toBe('The second candle is lit in');
        expect(text('hanukkahVerse')).toMatch(/each prince on his day.*Numbers 7:11$/);
        // its reference opens the passage on Faith Through Time; the line under it goes further
        const ref = document.querySelector('#hanukkahVerse a');
        expect(ref.textContent).toBe('Numbers 7:11');
        expect(ref.href).toBe('https://faiththroughtime.com/#/read/numbers/7?v=1-17&study=11');
        expect(ref.target).toBe('_blank');
        expect(ref.rel).toBe('noopener');
        expect(document.getElementById('hanukkahDeeper').hidden).toBe(false);
        expect(text('hanukkahDeeper')).toBe('Go deeper on Faith Through Time: The tabernacle and its altar, on the timeline · Nahshon, the prince who gave first');
        expect([...document.querySelectorAll('#hanukkahDeeper a')].map(a => a.getAttribute('href')))
            .toEqual(['https://faiththroughtime.com/#/event/tabernacle-completed', 'https://faiththroughtime.com/#/person/nahshon']);
        expect(ui.scene.night).toBe(1);
        // A whole day to the next candle. The days are hidden now, so the hours say all of it.
        expect([shown('hours'), shown('minutes'), shown('seconds')]).toEqual(['24', '00', '00']);
        advance(ui, 1);
        expect([shown('hours'), shown('minutes'), shown('seconds')]).toEqual(['23', '59', '59']);
    });

    test('each later candle chimes, and the eighth night has no clock to show', () => {
        const { ui, btn, root, sound } = make([2026, 11, 11, 16, 59, 59]);
        btn.click();
        expect(ui.scene.night).toBe(7);
        sound.play.mockClear();
        advance(ui, 1);
        expect(sound.play).toHaveBeenLastCalledWith('chime');
        expect(ui.scene.night).toBe(8);
        expect(root.classList.contains('is-eighth')).toBe(true);
        expect(text('hanukkahDetail')).toBe('All eight candles and the shamash');
        expect(text('hanukkahCaption')).toBe('');
    });

    test('Escape or the close button closes it and puts the address back', () => {
        const { btn, root } = make([2026, 10, 29, 10, 0, 0]);
        btn.click();
        root.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(root.classList.contains('hidden')).toBe(true);
        expect(document.body.classList.contains('countdown-open')).toBe(false);
        expect(window.location.hash).toBe('');
        btn.click();
        document.getElementById('hanukkahClose').click();
        expect(root.classList.contains('hidden')).toBe(true);
    });

    test('a link ending in #hanukkah opens straight onto the screen', () => {
        window.history.replaceState(null, '', '/#hanukkah');
        const { root } = make([2026, 10, 29, 10, 0, 0]);
        expect(root.classList.contains('hidden')).toBe(false);
    });

    test('the music button is the page\'s music switch', () => {
        let on = true;
        const music = { isOn: () => on, toggle: jest.fn(() => { on = !on; }) };
        const { btn } = make([2026, 10, 29, 10, 0, 0], { music });
        btn.click();
        const musicBtn = document.getElementById('hanukkahMusic');
        expect(musicBtn.getAttribute('aria-pressed')).toBe('true');
        musicBtn.click();
        expect(music.toggle).toHaveBeenCalledTimes(1);
        expect(musicBtn.getAttribute('aria-pressed')).toBe('false');
        expect(musicBtn.classList.contains('muted')).toBe(true);
    });

    test('the link button copies an address that opens this screen', async () => {
        const writeText = jest.fn(() => Promise.resolve());
        Object.defineProperty(window.navigator, 'clipboard', { value: { writeText }, configurable: true });
        const onShare = jest.fn();
        const { btn } = make([2026, 10, 29, 10, 0, 0], { onShare });
        btn.click();
        document.getElementById('hanukkahShare').click();
        expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/#hanukkah$/));
        expect(onShare).toHaveBeenCalledTimes(1);
        await Promise.resolve();
        expect(document.getElementById('hanukkahShare').classList.contains('copied')).toBe(true);
    });

    test('preview links: any night of the festival, or the last seconds before the first candle', () => {
        const real = () => new Date(2026, 10, 29, 10, 0, 0);
        expect(HanukkahUI.clockFor('', real)).toBe(real);
        expect(HanukkahUI.clockFor('#hanukkah', real)).toBe(real);
        expect(HanukkahCalendar.at(HanukkahUI.clockFor('#hanukkah=night3', real)()).night).toBe(3);
        expect(HanukkahCalendar.at(HanukkahUI.clockFor('#hanukkah=night8', real)()).night).toBe(8);
        expect(HanukkahUI.clockFor('#hanukkah=night9', real)).toBe(real);
        expect(HanukkahCalendar.at(HanukkahUI.clockFor('#hanukkah=finale', real)())).toMatchObject({ night: 0, totalSeconds: 20 });
        // During the festival the finale previews next year's first candle.
        const during = () => new Date(2026, 11, 6, 20, 0, 0);
        expect(HanukkahCalendar.at(HanukkahUI.clockFor('#hanukkah=finale', during)())).toMatchObject({ night: 0, year: 2027, totalSeconds: 20 });
    });
});

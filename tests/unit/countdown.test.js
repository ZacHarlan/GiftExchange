/**
 * @jest-environment jsdom
 */

const { ChristmasCountdown, CountdownScene, CarolPlayer, CountdownUI, COUNTDOWN_LAND } = require('../../countdown.js');

const at = (...args) => ChristmasCountdown.at(new Date(...args));

describe('ChristmasCountdown', () => {
    test('counts days, hours, minutes and seconds to midnight on 25 December', () => {
        const s = at(2026, 10, 28, 8, 17, 30);           // 28 Nov 2026, 08:17:30
        expect(s).toMatchObject({ christmas: false, year: 2026, days: 26, hours: 15, minutes: 42, seconds: 30, sleeps: 27 });
        expect(s.target).toEqual(new Date(2026, 11, 25));
    });

    test('the last second before Christmas still shows 1, never 0', () => {
        const s = at(2026, 11, 24, 23, 59, 59, 400);
        expect(s).toMatchObject({ christmas: false, totalSeconds: 1, days: 0, hours: 0, minutes: 0, seconds: 1 });
    });

    test('all of 25 December is Christmas', () => {
        expect(at(2026, 11, 25, 0, 0, 0).christmas).toBe(true);
        expect(at(2026, 11, 25, 23, 59, 59).christmas).toBe(true);
    });

    test('from 26 December it counts to next year', () => {
        const s = at(2026, 11, 26, 0, 0, 0);
        expect(s).toMatchObject({ christmas: false, year: 2027, days: 364, sleeps: 364 });
        expect(at(2027, 0, 1, 12, 0, 0).year).toBe(2027);
    });

    test('sleeps are whole nights, whatever the time of day', () => {
        expect(at(2026, 11, 23, 0, 0, 1).sleeps).toBe(2);
        expect(at(2026, 11, 23, 23, 59, 59).sleeps).toBe(2);
        expect(at(2026, 11, 24, 9, 0, 0).sleeps).toBe(1);
        expect(at(2026, 2, 1, 9, 0, 0).sleeps).toBe(299);   // across the clock change
    });

    test('the line under the clock', () => {
        expect(ChristmasCountdown.sleepsLine(at(2026, 10, 28, 8, 0, 0))).toBe('27 sleeps to go');
        expect(ChristmasCountdown.sleepsLine(at(2026, 11, 24, 8, 0, 0))).toBe('Just 1 sleep to go — it’s Christmas Eve');
        expect(ChristmasCountdown.sleepsLine(at(2026, 11, 25, 8, 0, 0))).toBe('Merry Christmas!');
    });

    test('snow gets steadily heavier over the last 30 days', () => {
        const level = (...args) => ChristmasCountdown.snowLevel(at(...args));
        expect(level(2026, 6, 4, 12, 0, 0)).toBe(0);                 // summer: the lightest fall
        expect(level(2026, 10, 25, 0, 0, 0)).toBe(0);                // exactly 30 days out
        expect(level(2026, 11, 10, 0, 0, 0)).toBeCloseTo(0.5, 5);    // 15 days out
        expect(level(2026, 11, 24, 23, 59, 59)).toBeGreaterThan(0.999);
        expect(level(2026, 11, 25, 9, 0, 0)).toBe(1);                // Christmas Day
        expect(level(2026, 11, 26, 9, 0, 0)).toBe(0);                // and back to light for next year
        const days = [28, 21, 14, 7, 3, 1].map(d => level(2026, 11, 25 - d, 12, 0, 0));
        expect([...days].sort((a, b) => a - b)).toEqual(days);       // every step closer is heavier
        expect(level(2026, 11, 24, 12, 0, 0)).toBeGreaterThan(level(2026, 11, 24, 11, 59, 59));   // even second by second
    });

    test('what a screen reader hears', () => {
        expect(ChristmasCountdown.spoken(at(2026, 11, 23, 22, 57, 30))).toBe('1 day, 1 hour and 2 minutes until Christmas');
        expect(ChristmasCountdown.spoken(at(2026, 11, 25, 8, 0, 0))).toBe('It is Christmas Day');
    });

    describe('the story through Advent', () => {
        const story = (...args) => ChristmasCountdown.story(new Date(...args));

        test('before December: one verse, shepherds in the field, no caravan yet', () => {
            const s = story(2026, 10, 28, 8, 0, 0);
            expect(s).toMatchObject({ shepherds: 'field', magi: null, host: false });
            expect(s.verse).toEqual({ ref: 'Luke 2:14', text: expect.stringMatching(/^Glory to God in the highest/) });
        });

        test('a new verse every day of December, ending with Luke 2:20 on Christmas Eve', () => {
            const refs = [];
            for (let day = 1; day <= 24; day++) refs.push(story(2026, 11, day, 12, 0, 0).verse.ref);
            expect(refs.slice(0, 4)).toEqual(['Isaiah 9:2', 'Isaiah 7:14', 'Micah 5:2', 'Luke 1:30–31']);
            expect(refs.slice(4)).toEqual(Array.from({ length: 20 }, (_, i) => `Luke 2:${i + 1}`));
            expect(story(2026, 11, 11, 0, 0, 0).verse.text).toMatch(/laid him in a manger/);
            expect(story(2026, 11, 25, 9, 0, 0).verse).toEqual({ ref: 'Isaiah 9:6', text: expect.stringMatching(/unto us a child is born/) });
            for (const v of ChristmasCountdown.VERSES) expect(v.text.length).toBeGreaterThan(20);
        });

        test('the shepherds keep watch, set out on the day they say "Let us now go", and are at the manger from the next', () => {
            expect(story(2026, 11, 1, 9, 0, 0).shepherds).toBe('field');
            expect(story(2026, 11, 18, 23, 59, 59).shepherds).toBe('field');
            expect(story(2026, 11, 19, 0, 0, 0)).toMatchObject({ shepherds: 'road', verse: { ref: 'Luke 2:15' } });
            expect(story(2026, 11, 20, 0, 0, 0)).toMatchObject({ shepherds: 'manger', verse: { ref: 'Luke 2:16' } });
            expect(story(2026, 11, 25, 12, 0, 0).shepherds).toBe('manger');
        });

        test('the heavenly host is over the field on the days its verses are read', () => {
            const days = [];
            for (let day = 1; day <= 25; day++) if (story(2026, 11, day, 12, 0, 0).host) days.push(day);
            expect(days).toEqual([13, 14, 15, 16, 17, 18]);          // Luke 2:9-14
        });

        test('the caravan draws nearer through December and is seen until Epiphany', () => {
            expect(story(2026, 10, 30, 12, 0, 0).magi).toBeNull();
            expect(story(2026, 11, 1, 12, 0, 0).magi).toBe('far');
            expect(story(2026, 11, 12, 12, 0, 0).magi).toBe('mid');
            expect(story(2026, 11, 21, 12, 0, 0).magi).toBe('near');
            expect(story(2026, 11, 25, 12, 0, 0).magi).toBe('near');
            expect(story(2027, 0, 6, 12, 0, 0)).toMatchObject({ magi: 'near', shepherds: 'manger' });
            expect(story(2027, 0, 7, 12, 0, 0)).toMatchObject({ magi: null, shepherds: 'field' });
        });

        test('the star grows brighter every day of the last month', () => {
            const levels = [20, 28, 35, 40, 48, 54].map(d => story(2026, 10, d, 12, 0, 0).star);   // 20 Nov .. 24 Dec
            expect(levels[0]).toBe(0);
            expect([...levels].sort((a, b) => a - b)).toEqual(levels);
            expect(new Set(levels).size).toBe(levels.length);
            expect(story(2026, 11, 25, 12, 0, 0).star).toBe(1);
        });
    });
});

describe('CountdownScene', () => {
    test('does nothing, safely, where there is no canvas to draw on', () => {
        const scene = new CountdownScene(null);
        scene.resize(800, 600, 2);
        scene.setGlory(true);
        expect(() => scene.draw(1)).not.toThrow();
        expect(scene.ready()).toBe(false);
        expect(CountdownScene.context({ getContext: () => { throw new Error('no canvas'); } })).toBeNull();
    });

    test('has no snow: Bethlehem is shown as it was', () => {
        const scene = new CountdownScene(null);
        expect(scene.snow).toBeUndefined();
        expect(scene.setSnow).toBeUndefined();
    });

    test('draws the figures the story calls for today, caravan first (it is furthest away)', () => {
        expect(CountdownScene.patchNames({ shepherds: 'field', magi: null })).toEqual(['shepherds-field']);
        expect(CountdownScene.patchNames({ shepherds: 'road', magi: 'mid' })).toEqual(['magi-mid', 'shepherds-road']);
        expect(CountdownScene.patchNames({ shepherds: 'manger', magi: 'near' })).toEqual(['magi-near', 'shepherds-manger']);
        expect(CountdownScene.patchNames({ shepherds: 'nowhere', magi: 'lost' })).toEqual([]);
    });

    test('every patch has a picture in assets/ and a place inside the main picture', () => {
        const fs = require('fs');
        const path = require('path');
        const { patches, fire } = COUNTDOWN_LAND;
        expect(Object.keys(patches).sort()).toEqual(['magi-far', 'magi-mid', 'magi-near', 'shepherds-field', 'shepherds-manger', 'shepherds-road']);
        for (const [name, patch] of Object.entries(patches)) {
            expect(fs.existsSync(path.join(__dirname, '../..', patch.src))).toBe(true);
            const [x0, y0, x1, y1] = patch.box;
            expect([name, x0 >= 0 && y0 >= 0 && x1 <= 1 && y1 <= 1 && x1 - x0 > 0.02 && y1 - y0 > 0.02]).toEqual([name, true]);
        }
        expect(fire[0]).toBeGreaterThan(0);
        expect(fire[0]).toBeLessThan(COUNTDOWN_LAND.roof[0]);       // the watch fire is out in the fields, left of the shelter
    });

    test('the celebration builds from the moment Christmas arrives; opened on the day it is already complete', () => {
        const scene = new CountdownScene(null);
        expect(scene.arrival(5, 9)).toBe(0);                        // not Christmas yet
        scene.setGlory(true);
        expect(scene.arrival(5, 9)).toBe(1);                        // opened on Christmas Day
        scene.lastT = 100;
        scene.celebrate();
        expect(scene.arrival(100, 9)).toBe(0);
        expect(scene.arrival(104.5, 9)).toBeCloseTo(0.5, 5);
        expect(scene.arrival(200, 9)).toBe(1);
    });

    test('on a wide screen the picture covers it and the star hangs high over the shelter', () => {
        const at = CountdownScene.place(1600, 900);
        expect(at).toMatchObject({ x: 0, y: 0, dw: 1600, dh: 900 });
        expect(at.roof.x).toBeCloseTo(0.705 * 1600, 0);
        expect(at.star.x).toBe(at.roof.x);                  // directly above the shelter
        expect(at.star.y).toBeLessThan(at.roof.y - 200);
        expect(at.star.y).toBeGreaterThan(900 * 0.12);      // never lost off the top
        expect(at.manger.y).toBeGreaterThan(at.roof.y);
    });

    test('on a phone the picture is smaller, the shelter is centred and the star sits just above it', () => {
        const at = CountdownScene.place(390, 844);
        expect(at.dh).toBeCloseTo(844 * 0.62, 3);           // leaves the top of the screen to the clock
        expect(at.y + at.dh).toBeCloseTo(844, 3);           // standing on the bottom edge
        expect(at.roof.x).toBeCloseTo(195, 3);
        expect(at.x).toBeLessThan(0);
        expect(at.x + at.dw).toBeGreaterThan(390);          // no gap at either side
        expect(at.star.y).toBeGreaterThan(844 * 0.5);       // below the clock
        expect(at.star.y).toBeLessThan(at.roof.y);
    });

    test('on a very wide screen the picture still spans the full width', () => {
        const at = CountdownScene.place(2560, 1080);
        expect(at.dw).toBe(2560);
        expect(at.y + at.dh).toBeCloseTo(1080, 3);
    });
});

describe('CarolPlayer', () => {
    const fakeSound = () => {
        const gain = { gain: { value: 1, setValueAtTime: jest.fn(), linearRampToValueAtTime: jest.fn(), cancelScheduledValues: jest.fn() }, connect: jest.fn(), disconnect: jest.fn() };
        const ctx = { currentTime: 10, state: 'running', createGain: () => gain };
        return { ctx, gain, context: () => ctx, bus: () => ({}), bell: jest.fn(), tone: jest.fn() };
    };

    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    test('the score is Silent Night: 24 bars of three, opening G A G E and ending on the home note', () => {
        expect(CarolPlayer.SCORE).toHaveLength(24);
        for (const [chord, tune] of CarolPlayer.SCORE.slice(0, 23)) {
            expect(['C', 'F', 'G']).toContain(chord);
            expect(tune.reduce((sum, [, beats]) => sum + beats, 0)).toBe(3);
        }
        const tune = CarolPlayer.events().filter(e => e.voice === 'tune');
        const N = CarolPlayer.NOTES;
        expect(tune.slice(0, 4).map(e => e.freq)).toEqual([N.G4, N.A4, N.G4, N.E4]);
        expect(tune[tune.length - 1]).toMatchObject({ freq: N.C4, beat: 66, beats: 3 });
        expect(Math.max(...tune.map(e => e.freq))).toBe(N.F5);       // "sleep in heavenly peace"
        expect(CarolPlayer.events().every(e => Number.isFinite(e.freq) && e.freq > 100)).toBe(true);
    });

    test('plays the tune on bells with a soft accompaniment, a second ahead, and comes round again', () => {
        const sound = fakeSound();
        const carol = new CarolPlayer(sound, window);
        carol.start();
        expect(carol.isPlaying()).toBe(true);
        expect(sound.bell).toHaveBeenCalledTimes(1);                 // only the first note is due yet
        expect(sound.bell.mock.calls[0][0]).toBeCloseTo(10.6, 5);
        expect(sound.bell.mock.calls[0][2].out).toBe(sound.gain);    // through its own fader
        expect(sound.tone).toHaveBeenCalledTimes(1);
        const pass = CarolPlayer.LENGTH * CarolPlayer.BEAT;
        for (let t = 0; t < pass + 3; t += 0.2) {
            sound.ctx.currentTime = 10 + t;
            jest.advanceTimersByTime(200);
        }
        const tuneNotes = CarolPlayer.events().filter(e => e.voice === 'tune').length;
        expect(sound.bell.mock.calls.length).toBeGreaterThan(tuneNotes);        // into the second time through
        expect(sound.bell.mock.calls[tuneNotes][0]).toBeCloseTo(10.6 + pass, 5);
        const times = sound.bell.mock.calls.map(c => c[0]);
        expect([...times].sort((a, b) => a - b)).toEqual(times);
    });

    test('waits for the browser to allow audio, and stops with a fade', () => {
        const sound = fakeSound();
        sound.ctx.state = 'suspended';
        const carol = new CarolPlayer(sound, window);
        carol.start();
        jest.advanceTimersByTime(1000);
        expect(sound.bell).not.toHaveBeenCalled();
        sound.ctx.state = 'running';
        jest.advanceTimersByTime(200);
        expect(sound.bell).toHaveBeenCalled();
        carol.stop();
        expect(carol.isPlaying()).toBe(false);
        expect(sound.gain.gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(0.0001, expect.any(Number));
        const calls = sound.bell.mock.calls.length;
        jest.advanceTimersByTime(5000);
        expect(sound.bell.mock.calls.length).toBe(calls);
        expect(sound.gain.disconnect).toHaveBeenCalled();
    });

    test('is silent, safely, without Web Audio', () => {
        const carol = new CarolPlayer({ context: () => null }, window);
        expect(() => { carol.start(); carol.stop(); }).not.toThrow();
        expect(carol.isPlaying()).toBe(false);
        expect(() => new CarolPlayer(null, window).start()).not.toThrow();
    });
});

describe('CountdownUI', () => {
    const DOM = `
        <button id="countdownBtn"><span class="countdown-btn-text"></span><span class="countdown-btn-clock"></span></button>
        <section id="countdownScreen" class="countdown hidden" tabindex="-1">
            <h2 id="countdownTitle"></h2>
            <div id="countdownClock"></div>
            <p id="countdownBig"></p>
            <p id="countdownSleeps"></p>
            <p id="countdownDate"></p>
            <p id="countdownVerse"></p>
            <button id="countdownMusic"></button>
            <button id="countdownShare"></button>
            <button id="countdownFullscreen"></button>
            <button id="countdownClose"></button>
        </section>`;

    let clock;
    function make(start, extra = {}) {
        document.body.innerHTML = DOM;
        clock = new Date(...start);
        const sound = { play: jest.fn() };
        const onSnowLevel = jest.fn();
        const onOpen = jest.fn();
        const ui = new CountdownUI({
            root: document.getElementById('countdownScreen'),
            openers: [document.getElementById('countdownBtn')],
            sound, onOpen, onSnowLevel,
            now: () => new Date(clock.getTime()),
            ...extra,
        });
        return { ui, sound, onOpen, onSnowLevel, root: document.getElementById('countdownScreen'), btn: document.getElementById('countdownBtn') };
    }
    const advance = (ui, seconds) => { clock = new Date(clock.getTime() + seconds * 1000); ui.tick(false); };
    const shown = unit => document.querySelector(`[data-unit="${unit}"] .cd-digits`).dataset.value;
    const cardText = unit => [...document.querySelectorAll(`[data-unit="${unit}"] .cd-card`)].map(c => c.children[0].textContent).join('');

    beforeEach(() => {
        jest.useFakeTimers();
        window.history.replaceState(null, '', '/');
    });
    afterEach(() => {
        document.getElementById('countdownClose')?.click();
        jest.useRealTimers();
    });

    test('the button on the main page says how many sleeps are left, and the gift picker is told how hard to snow', () => {
        const { btn, onSnowLevel } = make([2026, 10, 28, 8, 17, 30]);
        const text = b => b.querySelector('.countdown-btn-text').textContent;
        expect(text(btn)).toBe('27 sleeps until Christmas');
        expect(btn.querySelector('.countdown-btn-clock').textContent).toBe('26d 15h 42m 30s');
        expect(onSnowLevel).toHaveBeenLastCalledWith(expect.closeTo(1 - (26 * 86400 + 15 * 3600 + 42 * 60 + 30) / (30 * 86400), 6));
        clock = new Date(2026, 11, 20, 8, 0, 0);
        jest.advanceTimersByTime(1000);                  // a running clock: refreshed every second
        expect(text(btn)).toBe('5 sleeps until Christmas');
        expect(btn.querySelector('.countdown-btn-clock').textContent).toBe('4d 16h 00m 00s');
        expect(onSnowLevel).toHaveBeenLastCalledWith(expect.closeTo(1 - (4 * 86400 + 16 * 3600) / (30 * 86400), 6));
        expect(text(make([2026, 11, 24, 8, 0, 0]).btn)).toBe('1 sleep until Christmas');
        const day = make([2026, 11, 25, 8, 0, 0]).btn;
        expect(text(day)).toBe('Merry Christmas!');
        expect(day.querySelector('.countdown-btn-clock').textContent).toBe('');
    });

    test('opening shows the clock, rings a bell, reports the open and marks the address', () => {
        const { root, btn, sound, onOpen } = make([2026, 10, 28, 8, 17, 30]);
        expect(root.classList.contains('hidden')).toBe(true);
        btn.click();
        expect(root.classList.contains('hidden')).toBe(false);
        expect(document.body.classList.contains('countdown-open')).toBe(true);
        expect([shown('days'), shown('hours'), shown('minutes'), shown('seconds')]).toEqual(['26', '15', '42', '30']);
        expect(cardText('days')).toBe('26');
        expect(document.getElementById('countdownTitle').textContent).toBe('Christmas is coming');
        expect(document.getElementById('countdownSleeps').textContent).toBe('27 sleeps to go');
        expect(document.getElementById('countdownDate').textContent).toMatch(/2026/);
        expect(document.getElementById('countdownClock').getAttribute('aria-label')).toBe('26 days, 15 hours and 42 minutes until Christmas');
        expect(sound.play).toHaveBeenCalledWith('chime');
        expect(document.getElementById('countdownVerse').textContent).toMatch(/Glory to God in the highest.*Luke 2:14/);
        expect(onOpen).toHaveBeenCalledTimes(1);
        expect(window.location.hash).toBe('#countdown');
        expect(document.activeElement.id).toBe('countdownClose');
    });

    test('ticks down each second, flipping only the cards that change', () => {
        const { ui, btn } = make([2026, 10, 28, 8, 17, 30]);
        btn.click();
        const secondCards = document.querySelectorAll('[data-unit="seconds"] .cd-card');
        const tens = secondCards[0].className;
        advance(ui, 1);
        expect(shown('seconds')).toBe('29');
        expect(secondCards[1].className).toMatch(/flip-[ab]/);
        expect(secondCards[1].children[1].textContent).toBe('0');   // the old digit stays underneath while the new one folds over
        expect(secondCards[1].children[3].textContent).toBe('9');
        expect(secondCards[0].className).not.toBe(tens);            // 3 -> 2 flips too
        const before = secondCards[0].className;
        advance(ui, 1);
        expect(shown('seconds')).toBe('28');
        expect(secondCards[0].className).toBe(before);              // 2 stays put
        jest.advanceTimersByTime(1000);                             // the running timer finds nothing new
        expect(shown('seconds')).toBe('28');
    });

    test('labels are singular for 1, and the day cards shrink as days run out', () => {
        const { ui, btn } = make([2026, 11, 15, 0, 0, 0]);
        btn.click();
        expect(document.querySelectorAll('[data-unit="days"] .cd-card')).toHaveLength(2);
        clock = new Date(2026, 11, 23, 22, 58, 59);
        ui.tick(false);
        expect(document.querySelectorAll('[data-unit="days"] .cd-card')).toHaveLength(1);
        const labels = [...document.querySelectorAll('.cd-label')].map(l => l.textContent);
        expect(labels).toEqual(['day', 'hour', 'minute', 'second']);
    });

    test('chimes on the hour', () => {
        const { ui, btn, sound } = make([2026, 11, 1, 9, 59, 58]);
        btn.click();
        sound.play.mockClear();
        advance(ui, 1);
        expect(sound.play).not.toHaveBeenCalled();
        advance(ui, 1);     // 14:00:00 left on the clock
        expect(sound.play).toHaveBeenCalledWith('chime');
    });

    test('the last ten seconds become one big number, then Christmas arrives and the star shines its brightest', () => {
        const { ui, btn, sound, root } = make([2026, 11, 24, 23, 59, 48]);
        btn.click();
        expect(root.classList.contains('final-minute')).toBe(true);
        expect(root.classList.contains('final-ten')).toBe(false);
        sound.play.mockClear();
        advance(ui, 2);
        expect(root.classList.contains('final-ten')).toBe(true);
        expect(document.getElementById('countdownBig').textContent).toBe('10');
        expect(sound.play).toHaveBeenCalledWith('tick');
        advance(ui, 9);
        expect(document.getElementById('countdownBig').textContent).toBe('1');
        advance(ui, 1);
        expect(root.classList.contains('is-christmas')).toBe(true);
        expect(root.classList.contains('final-ten')).toBe(false);
        expect(document.getElementById('countdownTitle').textContent).toBe('Merry Christmas!');
        expect(document.getElementById('countdownBig').textContent).toBe('');
        expect(document.getElementById('countdownSleeps').textContent).toBe('Joy to the world, the Lord is come');
        expect(document.getElementById('countdownVerse').textContent).toMatch(/unto us a child is born.*Isaiah 9:6/);
        expect(ui.scene.glory).toBe(true);
        expect(sound.play).toHaveBeenCalledWith('bells');            // church bells ring it in
        expect(ui.scene.burstAt).not.toBeNull();                     // and the star flares
    });

    test('shows the verse and the figures for the day', () => {
        const { ui, btn } = make([2026, 11, 19, 20, 0, 0]);
        btn.click();
        const verse = document.getElementById('countdownVerse');
        expect(verse.textContent).toMatch(/^“And it came to pass, as the angels were gone away.*” — Luke 2:15$/);
        expect(verse.classList.contains('long')).toBe(true);
        expect(ui.scene.story).toMatchObject({ shepherds: 'road', magi: 'mid' });
        clock = new Date(2026, 11, 20, 0, 0, 0);                     // midnight: the next day's verse and scene
        ui.tick(false);
        expect(verse.textContent).toMatch(/Luke 2:16$/);
        expect(verse.classList.contains('long')).toBe(false);
        expect(ui.scene.story.shepherds).toBe('manger');
    });

    test('the carol follows the music setting, and the page’s own music is held while the screen is open', () => {
        let on = true;
        const music = { isOn: () => on, toggle: jest.fn(() => { on = !on; return on; }), hold: jest.fn() };
        const { ui, btn } = make([2026, 10, 28, 8, 17, 30], { music });
        ui.carol.start = jest.fn();
        ui.carol.stop = jest.fn();
        btn.click();
        expect(music.hold).toHaveBeenLastCalledWith(true);
        expect(ui.carol.start).toHaveBeenCalledTimes(1);
        const musicBtn = document.getElementById('countdownMusic');
        expect(musicBtn.getAttribute('aria-pressed')).toBe('true');
        musicBtn.click();
        expect(music.toggle).toHaveBeenCalledTimes(1);
        expect(ui.carol.stop).toHaveBeenCalledTimes(1);
        expect(musicBtn.getAttribute('aria-pressed')).toBe('false');
        expect(musicBtn.classList.contains('muted')).toBe(true);
        musicBtn.click();
        expect(ui.carol.start).toHaveBeenCalledTimes(2);
        document.getElementById('countdownClose').click();
        expect(ui.carol.stop).toHaveBeenCalledTimes(2);
        expect(music.hold).toHaveBeenLastCalledWith(false);
    });

    test('with the music off it opens silently; without a music setting there is no music button', () => {
        const music = { isOn: () => false, toggle: jest.fn(), hold: jest.fn() };
        const { ui, btn } = make([2026, 10, 28, 8, 17, 30], { music });
        ui.carol.start = jest.fn();
        btn.click();
        expect(ui.carol.start).not.toHaveBeenCalled();
        make([2026, 10, 28, 8, 17, 30]);
        expect(document.getElementById('countdownMusic').hidden).toBe(true);
    });

    test('the link button copies the address of the shareable countdown page', async () => {
        const writeText = jest.fn(() => Promise.resolve());
        Object.defineProperty(window.navigator, 'clipboard', { value: { writeText }, configurable: true });
        const onShare = jest.fn();
        const { btn } = make([2026, 10, 28, 8, 17, 30], { onShare });
        btn.click();
        const share = document.getElementById('countdownShare');
        share.click();
        expect(writeText).toHaveBeenCalledWith('http://localhost/countdown.html');
        expect(onShare).toHaveBeenCalledTimes(1);
        await Promise.resolve();
        expect(share.classList.contains('copied')).toBe(true);
        jest.advanceTimersByTime(3000);
        expect(share.classList.contains('copied')).toBe(false);
        delete window.navigator.clipboard;
        expect(() => share.click()).not.toThrow();                   // no clipboard: nothing breaks
    });

    test('opened on Christmas Day it says so straight away, without the fanfare', () => {
        const { btn, sound, root } = make([2026, 11, 25, 10, 0, 0]);
        btn.click();
        expect(root.classList.contains('is-christmas')).toBe(true);
        expect(document.getElementById('countdownSleeps').textContent).toMatch(/Joy to the world/);
        expect(sound.play).not.toHaveBeenCalledWith('tada');
    });

    test('Esc or ✕ closes it, stops the clock, clears the address and gives focus back', () => {
        const { ui, btn, root } = make([2026, 10, 28, 8, 17, 30]);
        btn.focus();
        btn.click();
        root.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(root.classList.contains('hidden')).toBe(true);
        expect(document.body.classList.contains('countdown-open')).toBe(false);
        expect(window.location.hash).toBe('');
        expect(document.activeElement).toBe(btn);
        expect(ui.timer).toBeNull();
        btn.click();
        document.getElementById('countdownClose').click();
        expect(ui.isOpen()).toBe(false);
    });

    test('a link ending in #countdown opens straight onto the screen', () => {
        window.history.replaceState(null, '', '/#countdown');
        const { root } = make([2026, 10, 28, 8, 17, 30]);
        expect(root.classList.contains('hidden')).toBe(false);
    });

    test('controls hide after a few still seconds and come back on movement', () => {
        const { btn, root } = make([2026, 10, 28, 8, 17, 30]);
        btn.click();
        expect(root.classList.contains('idle')).toBe(false);
        jest.advanceTimersByTime(4000);
        expect(root.classList.contains('idle')).toBe(true);
        root.dispatchEvent(new Event('pointermove'));
        expect(root.classList.contains('idle')).toBe(false);
    });

    test('the picture drifts slowly, except for visitors who ask for reduced motion', () => {
        const { ui } = make([2026, 10, 28, 8, 17, 30]);
        expect(ui.scene.drift).toBe(true);
        const calm = { ...window, matchMedia: () => ({ matches: true }), addEventListener() { }, setInterval: () => 0, location: window.location };
        const still = make([2026, 10, 28, 8, 17, 30], { view: calm });
        expect(still.ui.scene.drift).toBe(false);
    });

    test('full screen is asked for, and failures are ignored', () => {
        const { btn, root } = make([2026, 10, 28, 8, 17, 30]);
        btn.click();
        root.requestFullscreen = jest.fn(() => Promise.reject(new Error('denied')));
        document.getElementById('countdownFullscreen').click();
        root.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true }));
        expect(root.requestFullscreen).toHaveBeenCalledTimes(2);
    });

    test('keeps the display awake while open, where the browser can', async () => {
        const release = jest.fn(() => Promise.resolve());
        const request = jest.fn(() => Promise.resolve({ release }));
        Object.defineProperty(window.navigator, 'wakeLock', { value: { request }, configurable: true });
        const { btn } = make([2026, 10, 28, 8, 17, 30]);
        btn.click();
        expect(request).toHaveBeenCalledWith('screen');
        await Promise.resolve();
        document.getElementById('countdownClose').click();
        expect(release).toHaveBeenCalled();
        delete window.navigator.wakeLock;
    });

    test('the #countdown=finale link previews the last 20 seconds; any other link uses the real clock', () => {
        const real = () => new Date(2026, 6, 4, 12, 0, 0);
        expect(CountdownUI.clockFor('#countdown', real)).toBe(real);
        expect(CountdownUI.clockFor('', real)).toBe(real);
        const preview = CountdownUI.clockFor('#countdown=finale', real);
        expect(ChristmasCountdown.at(preview())).toMatchObject({ christmas: false, totalSeconds: 20 });
    });

    test('a #countdown=dec19 link previews that day of December at the present time of day', () => {
        const real = () => new Date(2026, 6, 4, 12, 30, 0);
        const day = CountdownUI.clockFor('#countdown=dec19', real)();
        expect([day.getMonth(), day.getDate(), day.getHours(), day.getMinutes()]).toEqual([11, 19, 12, 30]);
        expect(CountdownUI.clockFor('#countdown=Dec-3', real)().getDate()).toBe(3);
        expect(CountdownUI.clockFor('#countdown=dec40', real)).toBe(real);
        expect(CountdownUI.clockFor('#countdown=dec0', real)).toBe(real);
    });
});

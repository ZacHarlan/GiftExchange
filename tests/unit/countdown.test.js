/**
 * @jest-environment jsdom
 */

const { ChristmasCountdown, CountdownScene, CountdownUI, COUNTDOWN_LAND, ADVENT_DAYS, AdventDoor, paintFire } = require('../../countdown.js');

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
        expect(ChristmasCountdown.sleepsLine(at(2026, 11, 25, 8, 0, 0))).toBe('Happy birthday, Jesus!');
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

        test('each day of December has its reading, its theme and a verse of that reading, as the owner set them out', () => {
            const plan = [
                ['Genesis 3:15', 'God’s first promise of a Savior'], ['Genesis 12:1–3', 'All nations will be blessed'],
                ['Isaiah 7:14', 'The promise of Immanuel'], ['Isaiah 9:2', 'A light in the darkness'],
                ['Isaiah 9:6–7', 'Unto us a child is born'], ['Isaiah 11:1–5', 'A branch from the line of Jesse'],
                ['Micah 5:2–5', 'A Savior will come from Bethlehem'], ['Isaiah 40:3–5', 'Prepare the way of the Lord'],
                ['Luke 1:5–17', 'The promise of John the Baptist'], ['Luke 1:26–33', 'Gabriel visits Mary'],
                ['Luke 1:34–38', 'Mary’s faithful obedience'], ['Luke 1:39–45', 'Mary visits Elizabeth'],
                ['Luke 1:46–55', 'Mary’s song of praise'], ['Matthew 1:18–25', 'Joseph trusts God’s plan'],
                ['Luke 1:67–79', 'Zechariah’s prophecy'], ['Luke 2:1–5', 'The journey to Bethlehem'],
                ['Psalm 130:5–8', 'Waiting for the Lord'], ['Isaiah 52:7–10', 'Good news is on its way'],
                ['John 1:1–5', 'Jesus is the eternal Word'], ['Philippians 2:5–8', 'The King who made himself nothing'],
                ['Psalm 24:7–10', 'Make room for the King of glory'], ['Galatians 4:4–7', 'God sent His Son to redeem us'],
                ['John 1:9–14', 'The true light was coming'], ['John 3:16–17', 'God’s greatest gift'],
                ['Luke 2:1–20', 'Jesus is born'],
            ];
            const readings = ChristmasCountdown.READINGS;
            expect(readings).toHaveLength(26);
            expect(readings.slice(1).map(r => [r.reading, r.theme])).toEqual(plan);
            for (let day = 1; day <= 25; day++) {
                const { reading, ref, text } = readings[day];
                // The verse shown is one of the day's reading: same book and chapter, within its verses
                const [, book, from, to] = reading.match(/^(.+ \d+):(\d+)(?:–(\d+))?$/);
                const [, vbook, vfrom, vto] = ref.match(/^(.+ \d+):(\d+)(?:–(\d+))?$/);
                expect(vbook).toBe(book);
                expect(Number(vfrom)).toBeGreaterThanOrEqual(Number(from));
                expect(Number(vto || vfrom)).toBeLessThanOrEqual(Number(to || from));
                expect(text.length).toBeGreaterThan(20);
                expect(story(2026, 11, day, 12, 0, 0).verse).toEqual({ ref, text });
                expect(story(2031, 11, day, 0, 0, 0).verse.ref).toBe(ref);           // every year, from local midnight
            }
            expect(story(2026, 11, 1, 0, 0, 0).verse.ref).toBe('Genesis 3:15');
            expect(story(2026, 11, 25, 9, 0, 0).verse).toEqual({ ref: 'Luke 2:7', text: expect.stringMatching(/^And she gave birth to her firstborn son/) });
        });

        test('Jesus is born on Christmas Day, not a day before: nothing from the birth on is read in Advent (owner, 2026-12-17)', () => {
            const afterTheBirth = /^(Luke 2:(6|7|8|9|1\d|20)|Matthew 2)/;
            for (let day = 1; day <= 24; day++) {
                const { reading, ref, theme } = ChristmasCountdown.READINGS[day];
                expect(reading).not.toMatch(/^(Luke 2:([6-9]|1\d|20)|Matthew 2)/);
                expect(ref).not.toMatch(afterTheBirth);
                if (day >= 17) expect(theme).not.toMatch(/born|shepherd|wise men|angel/i);   // the last week waits for him
                expect(ADVENT_DAYS[day].title).toBe(theme);
            }
            expect(ChristmasCountdown.READINGS[25]).toMatchObject({ theme: 'Jesus is born', ref: 'Luke 2:7' });
            // and the night scene keeps the shepherds in the field and the sky empty of angels until Christmas Eve night
            for (let day = 1; day <= 24; day++) {
                expect(story(2026, 11, day, 12, 0, 0)).toMatchObject({ shepherds: 'field', host: false });
            }
        });

        test('the wording is the ESV\'s, not the King James\'s', () => {
            const all = [...ChristmasCountdown.VERSES, ...ChristmasCountdown.AFTER_VERSES].map(v => v.text).join(' ');
            expect(all).not.toMatch(/\b(unto them|thou|thee|hath|shalt|saith|ye|begotten|swaddling clothes|good will toward men)\b/i);
            expect(story(2026, 11, 25, 12, 0, 0).verse.text).toBe('And she gave birth to her firstborn son and wrapped him in swaddling cloths and laid him in a manger, because there was no place for them in the inn.');
            expect(story(2026, 11, 4, 12, 0, 0).verse.text).toBe('The people who walked in darkness have seen a great light; those who dwelt in a land of deep darkness, on them has light shone.');
            expect(ChristmasCountdown.VERSES[0].text).toBe('Glory to God in the highest, and on earth peace among those with whom he is pleased!');
        });

        test('a verse is set in quotation marks, with speech inside it in single ones', () => {
            expect(ChristmasCountdown.quoted('The light shines.')).toBe('“The light shines.”');
            expect(ChristmasCountdown.quoted('And Mary said, “Behold.” And the angel departed.')).toBe('“And Mary said, ‘Behold.’ And the angel departed.”');
            expect(ChristmasCountdown.quoted('A voice cries: “In the wilderness prepare the way.')).toBe('“A voice cries: ‘In the wilderness prepare the way.’”');
        });

        test('a day\u2019s reading opens in its chapter on Faith Through Time, its verses marked and the shown verse ready to study', () => {
            expect(ChristmasCountdown.readingLink('Luke 1:5–17', 'Luke 1:13')).toBe('https://faiththroughtime.com/#/read/luke/1?v=5-17&study=13');
            expect(ChristmasCountdown.readingLink('Genesis 3:15', 'Genesis 3:15')).toBe('https://faiththroughtime.com/#/read/genesis/3?v=15&study=15');
            expect(ChristmasCountdown.readingLink('Luke 1:30–31')).toBe('https://faiththroughtime.com/#/read/luke/1?v=30-31');
            expect(ChristmasCountdown.readingLink('1 John 1:5–7', 'John 3:16')).toBe('https://faiththroughtime.com/#/read/1-john/1?v=5-7');   // another book's verse: no study
            expect(ChristmasCountdown.readingLink('nonsense')).toBe('https://faiththroughtime.com/#/read');
            for (let day = 1; day <= 25; day++) {
                const info = ADVENT_DAYS[day];
                // every day's verse is inside its reading, so the study panel opens on it
                expect(info.readingLink).toMatch(/^https:\/\/faiththroughtime\.com\/#\/read\/[a-z0-9-]+\/\d+\?v=\d+(-\d+)?&study=\d+$/);
                const [, a, b, c] = /v=(\d+)(?:-(\d+))?&study=(\d+)/.exec(info.readingLink);
                const [from, to, study] = [Number(a), Number(b || a), Number(c)];
                expect(study).toBeGreaterThanOrEqual(from);
                expect(study).toBeLessThanOrEqual(to);
                // and further: one or two links on, each to a kind of page the site has
                expect(info.deeper.length).toBeGreaterThanOrEqual(1);
                expect(info.deeper.length).toBeLessThanOrEqual(2);
                for (const d of info.deeper) {
                    expect(d.href).toMatch(/^https:\/\/faiththroughtime\.com\/#\/(prophecy|event|person|family)\/[a-z0-9-]+$/);
                    expect(d.text.length).toBeGreaterThan(8);
                }
            }
            // A promise and its fulfilment lead to the same page: Isaiah 7:14 on the 3rd, Matthew 1 on the 14th
            const promise = day => ADVENT_DAYS[day].deeper.find(d => d.kind === 'prophecy').href;
            expect(promise(3)).toBe('https://faiththroughtime.com/#/prophecy/born-of-a-virgin');
            expect(promise(14)).toBe(promise(3));
            expect(promise(7)).toBe(promise(16));                                // Micah 5:2 and the journey to Bethlehem
            expect(promise(25)).toBe(promise(7));                                // and the birth there
            expect(ADVENT_DAYS[6].deeper[0].href).toBe('https://faiththroughtime.com/#/family/jesse');   // the stump of Jesse
        });

        test('the shepherds keep watch all Advent, go with haste late on Christmas Eve, and are at the manger on Christmas Day', () => {
            expect(story(2026, 11, 1, 9, 0, 0).shepherds).toBe('field');
            expect(story(2026, 11, 20, 12, 0, 0).shepherds).toBe('field');
            expect(story(2026, 11, 24, 22, 59, 59).shepherds).toBe('field');
            expect(story(2026, 11, 24, 23, 0, 0).shepherds).toBe('road');
            expect(story(2026, 11, 25, 0, 0, 0).shepherds).toBe('manger');
            expect(story(2026, 11, 25, 12, 0, 0).shepherds).toBe('manger');
        });

        test('the heavenly host is over the field on Christmas Eve night, the night Jesus is born', () => {
            const days = [];
            for (let day = 1; day <= 25; day++) if (story(2026, 11, day, 12, 0, 0).host) days.push(day);
            expect(days).toEqual([]);
            expect(story(2026, 11, 24, 20, 59, 59).host).toBe(false);
            expect(story(2026, 11, 24, 21, 0, 0).host).toBe(true);              // Luke 2:8-14
            expect(story(2026, 11, 25, 9, 0, 0).host).toBe(false);
        });

        test('the caravan draws nearer through December and arrives on Epiphany', () => {
            expect(story(2026, 10, 30, 12, 0, 0).magi).toBeNull();
            expect(story(2026, 11, 1, 12, 0, 0).magi).toBe('far');
            expect(story(2026, 11, 12, 12, 0, 0).magi).toBe('mid');
            expect(story(2026, 11, 21, 12, 0, 0).magi).toBe('near');
            expect(story(2026, 11, 25, 12, 0, 0).magi).toBe('near');
            expect(story(2027, 0, 5, 12, 0, 0).magi).toBe('near');
            expect(story(2027, 0, 6, 12, 0, 0).magi).toBe('manger');
            expect(story(2027, 0, 7, 12, 0, 0)).toMatchObject({ magi: null, shepherds: 'field' });
        });

        test('after Christmas the angels\' news and the shepherds are read, then the Magi\'s journey, a verse a day, to Epiphany', () => {
            const boxing = story(2026, 11, 26, 9, 0, 0);
            expect(boxing).toMatchObject({ shepherds: 'field', magi: 'near', star: 1, host: false });
            expect(boxing.verse.ref).toBe('Luke 2:10–11');
            const refs = [];
            for (let d = 26; d <= 31; d++) refs.push(story(2026, 11, d, 9, 0, 0).verse.ref);
            for (let d = 1; d <= 6; d++) refs.push(story(2027, 0, d, 9, 0, 0).verse.ref);
            expect(refs).toEqual(['Luke 2:10–11', 'Luke 2:14', 'Luke 2:16', 'Matthew 2:1', 'Matthew 2:2', 'Matthew 2:4',
                'Matthew 2:5', 'Matthew 2:6', 'Matthew 2:8', 'Matthew 2:9', 'Matthew 2:10', 'Matthew 2:11']);
            expect(story(2027, 0, 6, 9, 0, 0).verse.text).toMatch(/gold and frankincense and myrrh\.$/);
            expect(ChristmasCountdown.AFTER_VERSES).toHaveLength(12);
        });

        test('the season: Advent, Christmas Day, the twelve days, Epiphany, and the rest of the year', () => {
            const season = (...args) => ChristmasCountdown.season(new Date(...args));
            expect(season(2026, 10, 30)).toEqual({ name: null, day: 0 });
            expect(season(2026, 11, 1)).toEqual({ name: 'advent', day: 1 });
            expect(season(2026, 11, 24)).toEqual({ name: 'advent', day: 24 });
            expect(season(2026, 11, 25)).toEqual({ name: 'christmas', day: 1 });
            expect(season(2026, 11, 26)).toEqual({ name: 'twelve', day: 2 });
            expect(season(2026, 11, 31)).toEqual({ name: 'twelve', day: 7 });
            expect(season(2027, 0, 1)).toEqual({ name: 'twelve', day: 8 });
            expect(season(2027, 0, 5)).toEqual({ name: 'twelve', day: 12 });
            expect(season(2027, 0, 6)).toEqual({ name: 'epiphany', day: 13 });
            expect(season(2027, 0, 7)).toEqual({ name: null, day: 0 });
            expect(ChristmasCountdown.seasonLine(season(2026, 11, 27))).toBe('The third day of Christmas');
            expect(ChristmasCountdown.seasonLine(season(2027, 0, 5))).toBe('The twelfth day of Christmas');
            expect(ChristmasCountdown.seasonLine(season(2027, 0, 6))).toBe('Epiphany');
            expect(ChristmasCountdown.seasonLine(season(2026, 11, 10))).toBe('');
            expect(ChristmasCountdown.magiLine(season(2026, 11, 27))).toBe('The wise men are 10 days away');
            expect(ChristmasCountdown.magiLine(season(2027, 0, 5))).toBe('The wise men arrive tomorrow');
            expect(ChristmasCountdown.magiLine(season(2027, 0, 6))).toBe('The wise men have come');
            expect(ChristmasCountdown.magiLine(season(2026, 11, 10))).toBe('');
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

describe('the light of the hour', () => {
    const sky = (h, m = 0) => ChristmasCountdown.sky(new Date(2026, 11, 10, h, m, 0));

    test('deep night in the small hours and late evening', () => {
        expect(sky(0).light).toBe(0);
        expect(sky(4, 59).light).toBe(0);
        expect(sky(19).light).toBe(0);
        expect(sky(23, 30).light).toBe(0);
    });

    test('first light grows from five to half past seven, and is marked as dawn', () => {
        expect(sky(6, 15)).toEqual({ light: 0.5, dawn: true });
        expect(sky(7, 30).light).toBe(1);
        expect(sky(6).light).toBeLessThan(sky(7).light);
    });

    test('by day it holds as a long dusk, then fades between four and seven in the evening', () => {
        expect(sky(12)).toEqual({ light: 1, dawn: false });
        expect(sky(16).light).toBe(1);
        expect(sky(17, 30).light).toBeCloseTo(0.5, 6);
        expect(sky(18).light).toBeLessThan(sky(17).light);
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
        expect(CountdownScene.patchNames({ shepherds: 'field', magi: 'manger' })).toEqual(['magi-manger', 'shepherds-field']);
        expect(CountdownScene.patchNames({ shepherds: 'nowhere', magi: 'lost' })).toEqual([]);
    });

    test('every patch has a picture in assets/ and a place inside the main picture', () => {
        const fs = require('fs');
        const path = require('path');
        const { patches, fire } = COUNTDOWN_LAND;
        expect(Object.keys(patches).sort()).toEqual(['magi-far', 'magi-manger', 'magi-mid', 'magi-near', 'shepherds-field', 'shepherds-manger', 'shepherds-road']);
        // Those in the shelter ride on the near layer; those out in the country on the far one.
        expect(Object.keys(patches).filter(name => patches[name].near).sort()).toEqual(['magi-manger', 'shepherds-manger']);
        for (const [name, patch] of Object.entries(patches)) {
            expect(fs.existsSync(path.join(__dirname, '../..', patch.src))).toBe(true);
            const [x0, y0, x1, y1] = patch.box;
            expect([name, x0 >= 0 && y0 >= 0 && x1 <= 1 && y1 <= 1 && x1 - x0 > 0.02 && y1 - y0 > 0.02]).toEqual([name, true]);
        }
        expect(fire[0]).toBeGreaterThan(0);
        expect(fire[0]).toBeLessThan(COUNTDOWN_LAND.roof[0]);       // the watch fire is out in the fields, left of the shelter
    });

    test('the picture comes in two layers, with places marked for its lamps and village windows', () => {
        const fs = require('fs');
        const path = require('path');
        const inside = ([x, y]) => x > 0 && x < 1 && y > 0 && y < 1;
        for (const src of [COUNTDOWN_LAND.src, COUNTDOWN_LAND.near]) {
            expect(fs.existsSync(path.join(__dirname, '../..', src))).toBe(true);
        }
        expect(COUNTDOWN_LAND.lamps).toHaveLength(3);
        expect(COUNTDOWN_LAND.lamps.every(inside)).toBe(true);
        expect(COUNTDOWN_LAND.lamps.every(([x]) => x > 0.5)).toBe(true);                 // in the shelter
        expect(COUNTDOWN_LAND.windows.length).toBeGreaterThanOrEqual(4);
        expect(COUNTDOWN_LAND.windows.every(inside)).toBe(true);
        expect(COUNTDOWN_LAND.windows.every(([x]) => x < 0.52)).toBe(true);              // in the village, left of the shelter
        expect(COUNTDOWN_LAND.field).toBeGreaterThan(COUNTDOWN_LAND.fire[0]);
        expect(COUNTDOWN_LAND.field).toBeLessThan(COUNTDOWN_LAND.roof[0]);
    });

    test('where the screen is too narrow for the whole picture, the view can turn to the shepherds\' field', () => {
        const home = CountdownScene.place(390, 844, 0);
        const away = CountdownScene.place(390, 844, 1);
        expect(home.roof.x).toBeCloseTo(195, 3);                              // the shelter in the middle
        expect(away.x + COUNTDOWN_LAND.field * away.dw).toBeCloseTo(195, 3);  // the field in the middle
        expect(away.fire.x).toBeGreaterThan(0);
        expect(away.fire.x).toBeLessThan(390);                                // the watch fire is on the screen
        expect(home.fire.x).toBeLessThan(0);                                  // ...which it was not before
        expect(away.star.x).toBe(away.roof.x);                                // the star stays over the shelter
        expect(away.x).toBeLessThanOrEqual(0);
        expect(away.x + away.dw).toBeGreaterThanOrEqual(390);
        const half = CountdownScene.place(390, 844, 0.5);
        expect(half.x).toBeGreaterThan(home.x);
        expect(half.x).toBeLessThan(away.x);
        // A wide screen shows everything already: turning changes nothing.
        expect(CountdownScene.place(1600, 900, 1)).toEqual(CountdownScene.place(1600, 900, 0));
    });

    test('the view never jolts: it glides out and back slowly, and a turn gathers speed gradually', () => {
        const scene = new CountdownScene(null);
        const { rest, glide, stay } = CountdownScene.ROUND;
        // Its own round: no step between one frame and the next is more than a crawl.
        let worst = 0;
        for (let t = 0; t < (rest + glide + stay + glide) * 2; t += 1 / 60) {
            worst = Math.max(worst, Math.abs(scene.lookGoal(t + 1 / 60) - scene.lookGoal(t)) * 60);
        }
        expect(worst).toBeLessThan(0.05);                   // at most a twentieth of the way per second
        expect(glide).toBeGreaterThanOrEqual(40);

        // Told to look at the field: it starts from rest and gathers speed, with no first lurch.
        scene.lookTo(1, 60);
        scene.turn(1, 1 / 60);
        expect(scene.look).toBeLessThan(0.0001);
        let fastest = 0;
        for (let i = 0; i < 60 * 40; i++) {
            const before = scene.look;
            scene.turn(1, 1 / 60);
            fastest = Math.max(fastest, (scene.look - before) * 60);
        }
        expect(fastest).toBeLessThan(0.13);
        expect(scene.look).toBeGreaterThan(0.99);           // and it does arrive
        expect(scene.look).toBeLessThanOrEqual(1.0001);     // without swinging past

        // A drag is followed closely.
        scene.lookTo(0.2, 25, true);
        for (let i = 0; i < 30; i++) scene.turn(0.2, 1 / 60);
        expect(scene.look).toBeCloseTo(0.2, 1);

        // Where the picture only just overflows the screen, the whole turn is movement.
        const a = CountdownScene.place(1280, 800, 0).x;
        const b = CountdownScene.place(1280, 800, 0.5).x;
        const c = CountdownScene.place(1280, 800, 1).x;
        expect(b - a).toBeCloseTo(c - b, 5);
        expect(c).toBeGreaterThan(a);
    });

    test('the living shelter: one film for the family alone and one for each set of visitors', () => {
        expect(CountdownScene.aliveState({ shepherds: 'field', magi: null })).toBe('base');
        expect(CountdownScene.aliveState({ shepherds: 'road', magi: 'mid' })).toBe('base');
        expect(CountdownScene.aliveState({ shepherds: 'manger', magi: 'near' })).toBe('shepherds-manger');
        expect(CountdownScene.aliveState({ shepherds: 'field', magi: 'manger' })).toBe('magi-manger');
        const { box, films, mask } = COUNTDOWN_LAND.alive;
        expect(Object.keys(films).sort()).toEqual(['base', 'magi-manger', 'shepherds-manger']);
        Object.values(films).forEach(src => expect(src).toMatch(/^assets\/countdown-alive[a-z-]*\.mp4$/));
        expect(mask).toMatch(/\.webp$/);
        // The film covers the manger and the lamps of the shelter.
        const [mx, my] = COUNTDOWN_LAND.manger;
        expect(box[0]).toBeLessThan(mx);
        expect(box[2]).toBeGreaterThan(mx);
        expect(box[1]).toBeLessThan(my);
        expect(box[3]).toBeGreaterThan(my);
        // With nothing to draw on (or the screen shut) no film is ever made or played.
        const scene = new CountdownScene(null);
        scene.setStory({ shepherds: 'manger' });
        scene.wake();
        expect(scene.films).toEqual({});
        expect(scene.filmPicture()).toBeNull();
        scene.rest();
        expect(scene.showing).toBeNull();
    });

    test('the living field: the shepherds by their fire until they go to Bethlehem, then the flock alone', () => {
        expect(CountdownScene.watchState({ shepherds: 'field' })).toBe('shepherds');
        expect(CountdownScene.watchState({ shepherds: 'road' })).toBe('flock');
        expect(CountdownScene.watchState({ shepherds: 'manger' })).toBe('flock');
        const { box, films, mask } = COUNTDOWN_LAND.watch;
        expect(Object.keys(films).sort()).toEqual(['flock', 'shepherds']);
        Object.values(films).forEach(src => expect(src).toMatch(/^assets\/countdown-watch[a-z-]*\.mp4$/));
        expect(mask).toMatch(/\.webp$/);
        // It covers the fire and the shepherds' place beside it.
        const [fx, fy] = COUNTDOWN_LAND.fire;
        expect(box[0]).toBeLessThan(fx);
        expect(box[2]).toBeGreaterThan(fx);
        expect(box[1]).toBeLessThan(fy);
        expect(box[3]).toBeGreaterThan(fy);
        const [px0, py0, px1, py1] = COUNTDOWN_LAND.patches['shepherds-field'].box;
        expect(box[0]).toBeLessThan(px0 + 0.02);
        expect(box[2]).toBeGreaterThan(px1 - 0.02);
        // With nothing to draw on no film is made, here either.
        const scene = new CountdownScene(null);
        scene.wake();
        expect(scene.living.watch.films).toEqual({});
        expect(scene.filmPicture('watch')).toBeNull();
    });

    test('the trees sway a little in the wind: slowly, each its own way, from the foot, and not at all when motion is unwelcome', () => {
        // Their sprites lie in the sheet side by side and sit inside the picture.
        expect(COUNTDOWN_LAND.trees.list.length).toBeGreaterThan(0);
        for (const { at, box } of COUNTDOWN_LAND.trees.list) {
            expect(at[2]).toBeGreaterThan(0);
            expect(box[0]).toBeGreaterThanOrEqual(0);
            expect(box[2]).toBeLessThanOrEqual(1);
            expect(box[3]).toBeGreaterThan(box[1]);
        }
        let most = 0, quickest = 0;
        for (let t = 0; t < 120; t += 0.05) {
            const l = CountdownScene.lean(t, 0);
            most = Math.max(most, Math.abs(l));
            quickest = Math.max(quickest, Math.abs(CountdownScene.lean(t + 0.05, 0) - l) / 0.05);
        }
        expect(most).toBeGreaterThan(0.012);                                // it can be seen (owner asked for more, 2026-12-08)
        expect(most).toBeLessThan(0.0165);                                  // a 200-pixel tree moves about 3 pixels at most
        expect(quickest).toBeLessThan(0.011);                               // and slowly: never a jerk
        expect(CountdownScene.lean(10, 0)).not.toBeCloseTo(CountdownScene.lean(10, 1), 4);   // each its own way
        // Drawn leaning from its foot: the slant moves nothing on the line where it meets the picture.
        const calls = [];
        const ctx = new Proxy({}, { get: (_, name) => (...args) => { calls.push([name, args]); }, set: () => true });
        const scene = new CountdownScene(null);
        scene.treeSheet = {};
        scene.at = { x: 0, y: 0, dw: 1600, dh: 900 };
        const draw = drift => {
            calls.length = 0;
            scene.drift = drift;
            scene.drawTrees(ctx, 12.3, false, 0);
            scene.drawTrees(ctx, 12.3, true, 0);
            return calls.filter(c => c[0] === 'transform').map(c => c[1]);
        };
        const moving = draw(true);
        expect(moving).toHaveLength(COUNTDOWN_LAND.trees.list.length);
        COUNTDOWN_LAND.trees.list.forEach((tree, i) => {
            const [a, b, c, d, e] = moving[i];
            const foot = tree.box[3] * 900;
            expect([a, b, d]).toEqual([1, 0, 1]);
            expect(c * foot + e).toBeCloseTo(0, 6);                         // x' = x + c*y + e is x at the foot
        });
        expect(draw(false).every(([, , c]) => c === 0)).toBe(true);        // reduced motion: upright
    });

    test('left alone the view rests on the shelter and visits the fields every so often; a turn by hand holds for a while', () => {
        const scene = new CountdownScene(null);
        const { rest, glide, stay } = CountdownScene.ROUND;
        const round = rest + glide + stay + glide;
        expect(scene.lookGoal(5)).toBe(0);
        expect(scene.lookGoal(rest + glide + 1)).toBe(1);
        expect(scene.lookGoal(round - 0.001)).toBeCloseTo(0, 5);
        expect(scene.lookGoal(round + rest + glide + 1)).toBe(1);
        expect(scene.lookGoal(rest + glide / 2)).toBeCloseTo(0.5, 5);   // half way out, half way there
        scene.lastT = 10;
        scene.lookTo(0.7, 25);
        expect(scene.lookGoal(12)).toBe(0.7);
        expect(scene.lookGoal(34)).toBe(0.7);
        expect(scene.lookGoal(36)).toBe(0);                 // released: back to its own round
        scene.lookTo(5);
        expect(scene.lookGoal(11)).toBe(1);                 // never past the field
        scene.drift = false;                                // reduced motion: it does not travel by itself
        expect(scene.lookGoal(200)).toBe(0);
        expect(scene.canLook()).toBe(false);                // nothing to draw on, nowhere to look
    });

    test('takes the light of the hour, within bounds', () => {
        const scene = new CountdownScene(null);
        scene.setSky({ light: 0.4, dawn: true });
        expect([scene.light, scene.dawn]).toEqual([0.4, true]);
        scene.setSky({ light: 7 });
        expect([scene.light, scene.dawn]).toEqual([1, false]);
        scene.setSky(null);
        expect(scene.light).toBe(0);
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
        expect(at.roof.x).toBeCloseTo(0.7056 * 1600, 0);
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

describe('CountdownUI', () => {
    const DOM = `
        <button id="countdownBtn"><span class="countdown-btn-text"></span><span class="countdown-btn-clock"></span></button>
        <section id="countdownScreen" class="countdown hidden" tabindex="-1">
            <h2 id="countdownTitle"></h2>
            <div id="countdownClock"></div>
            <div id="countdownDay" hidden>
                <img data-part="art" hidden><img data-part="alive" hidden>
                <p data-part="date"></p><h3 data-part="title"></h3><p data-part="verse"></p><p data-part="reading"></p><p data-part="deeper"></p>
                <button id="countdownDayClose" type="button"></button>
            </div>
            <p id="countdownBig"></p>
            <p id="countdownSleeps"></p>
            <p id="countdownDate"></p>
            <p id="countdownVerse"></p>
            <span id="countdownEyebrow"></span>
            <p id="countdownViewing" hidden><span id="countdownViewingText"></span><button id="countdownToday"></button></p>
            <nav id="countdownCalendar" hidden></nav>
            <button id="countdownInstall" hidden></button>
            <button id="countdownLayout"></button>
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
        expect(text(day)).toBe('Happy birthday, Jesus!');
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
        expect(document.getElementById('countdownTitle').textContent).toBe('Let’s celebrate Jesus’s birthday');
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
        expect(document.getElementById('countdownTitle').textContent).toBe('Happy\u00a0birthday, Jesus!');   // breaks after the comma, never after "Happy"
        expect(document.getElementById('countdownBig').textContent).toBe('');
        expect(document.getElementById('countdownSleeps').textContent).toBe('Joy to the world, the Lord is come');
        expect(document.getElementById('countdownVerse').textContent).toMatch(/And she gave birth to her firstborn son.*Luke 2:7, ESV$/);
        expect(ui.scene.glory).toBe(true);
        expect(sound.play).toHaveBeenCalledWith('bells');            // church bells ring it in
        expect(ui.scene.burstAt).not.toBeNull();                     // and the star flares
    });

    test('shows the verse and the figures for the day', () => {
        const { ui, btn } = make([2026, 11, 18, 20, 0, 0]);
        btn.click();
        const verse = document.getElementById('countdownVerse');
        expect(verse.textContent).toMatch(/^“How beautiful upon the mountains .*‘Your God reigns\.’” — Isaiah 52:7, ESV$/);
        expect(verse.classList.contains('long')).toBe(true);
        expect(ui.scene.story).toMatchObject({ shepherds: 'field', magi: 'mid', host: false });
        clock = new Date(2026, 11, 24, 23, 0, 0);                    // late on Christmas Eve: the angels have been, and the shepherds go
        ui.tick(false);
        expect(verse.textContent).toMatch(/John 3:16, ESV$/);
        expect(ui.scene.story).toMatchObject({ shepherds: 'road', host: true });
    });

    test('the countdown asks for its own music while it is open, and gives it back on closing', () => {
        const music = { isOn: () => true, toggle: jest.fn(), scene: jest.fn() };
        const { btn } = make([2026, 10, 28, 8, 17, 30], { music });
        expect(music.scene).not.toHaveBeenCalled();
        btn.click();
        expect(music.scene).toHaveBeenLastCalledWith(true);
        document.getElementById('countdownClose').click();
        expect(music.scene).toHaveBeenLastCalledWith(false);
        expect(music.toggle).not.toHaveBeenCalled();
    });

    test('the music button is the music switch here too', () => {
        let on = true;
        const music = { isOn: () => on, toggle: jest.fn(() => { on = !on; return on; }) };
        const { btn } = make([2026, 10, 28, 8, 17, 30], { music });
        btn.click();
        const musicBtn = document.getElementById('countdownMusic');
        expect(musicBtn.getAttribute('aria-pressed')).toBe('true');
        expect(musicBtn.getAttribute('aria-label')).toMatch(/^Music playing/);
        expect(music.toggle).not.toHaveBeenCalled();                 // opening the screen does not touch the music
        musicBtn.click();
        expect(music.toggle).toHaveBeenCalledTimes(1);
        expect(musicBtn.getAttribute('aria-pressed')).toBe('false');
        expect(musicBtn.classList.contains('muted')).toBe(true);
        musicBtn.click();
        expect(musicBtn.getAttribute('aria-pressed')).toBe('true');
        document.getElementById('countdownClose').click();
        expect(music.toggle).toHaveBeenCalledTimes(2);               // nor does closing it
    });

    test('without a music setting there is no music button', () => {
        make([2026, 10, 28, 8, 17, 30]);
        expect(document.getElementById('countdownMusic').hidden).toBe(true);
    });

    describe('the Advent calendar', () => {
        const doors = () => [...document.querySelectorAll('#countdownCalendar .cd-door')];
        const open = () => doors().filter(d => d.classList.contains('open')).map(d => Number(d.dataset.day));

        test('twenty-five doors; those up to today are open, and today\'s is marked', () => {
            const { btn } = make([2026, 11, 12, 20, 0, 0]);
            btn.click();
            expect(document.getElementById('countdownCalendar').hidden).toBe(false);
            expect(doors()).toHaveLength(25);
            expect(open()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
            expect(doors()[11].classList.contains('today')).toBe(true);
            expect(doors()[11].getAttribute('aria-label')).toBe('12 December, today');
            expect(doors()[12].getAttribute('aria-disabled')).toBe('true');
            expect(doors()[12].title).toBe('Opens on 13 December');
        });

        test('behind an open door are that day\'s verse and scene; “Back to today” returns', () => {
            const { ui, btn, sound } = make([2026, 11, 22, 20, 0, 0]);
            btn.click();
            const verse = document.getElementById('countdownVerse');
            expect(verse.textContent).toMatch(/Galatians 4:4–5, ESV$/);
            expect(document.getElementById('countdownViewing').hidden).toBe(true);
            doors()[17].click();                                           // the 18th: good news on its way
            expect(verse.textContent).toMatch(/Isaiah 52:7, ESV$/);
            expect(ui.scene.story).toMatchObject({ shepherds: 'field', magi: 'mid', host: false });
            expect(document.getElementById('countdownViewing').hidden).toBe(false);
            expect(document.getElementById('countdownViewingText').textContent).toBe('18 December');
            expect(doors()[17].classList.contains('looking')).toBe(true);
            expect(ui.scene.lookTarget).toBe(1);                           // the view turns to the fields, where the shepherds keep watch
            expect(sound.play).toHaveBeenLastCalledWith('door');
            expect(shown('days')).toBe('2');                               // the clock still counts to this Christmas
            document.getElementById('countdownToday').click();
            expect(verse.textContent).toMatch(/Galatians 4:4–5, ESV$/);
            expect(ui.scene.story).toMatchObject({ shepherds: 'field', magi: 'near' });
            expect(document.getElementById('countdownViewing').hidden).toBe(true);
            doors()[4].click();
            doors()[4].click();                                            // the same door again closes it
            expect(verse.textContent).toMatch(/Galatians 4:4–5, ESV$/);
            doors()[4].click();
            doors()[21].click();                                           // today's own door is "today"
            expect(ui.viewDay).toBeNull();
        });

        test('opening a door gets its day’s recording ready while the door creaks, then plays it', () => {
            jest.useFakeTimers();
            try {
                const sound = { play: jest.fn(), prepare: jest.fn() };
                const { btn } = make([2026, 11, 7, 20, 0, 0], { sound });
                btn.click();
                doors()[1].click();                                        // 2 December: the sheep
                expect(sound.play).toHaveBeenLastCalledWith('door');
                expect(sound.prepare).toHaveBeenCalledWith('sheep');
                jest.advanceTimersByTime(3000);
                expect(sound.play).toHaveBeenLastCalledWith('sheep');
            } finally {
                jest.useRealTimers();
            }
        });

        test('a door opens on its own picture, name and verse, read a phrase at a time', () => {
            const { ui, btn } = make([2026, 11, 22, 20, 0, 0]);
            btn.click();
            const panel = document.getElementById('countdownDay');
            expect(panel.hidden).toBe(true);
            doors()[16].click();                                           // the 17th: waiting for the Lord, the watchman on the wall
            expect(panel.hidden).toBe(false);
            expect(panel.querySelector('[data-part="title"]').textContent).toBe('Waiting for the Lord');
            expect(panel.querySelector('[data-part="art"]').getAttribute('src')).toBe('assets/advent-17.webp');
            expect(panel.querySelector('[data-part="alive"]').hasAttribute('src')).toBe(false);   // the photographs have no second take
            expect(panel.classList.contains('words-only')).toBe(false);
            document.getElementById('countdownDayClose').click();
            clock = new Date(2026, 11, 25, 20, 0, 0);                     // Christmas night: every door is open
            ui.tick(false);
            doors()[24].click();                                           // the 25th: Jesus is born
            expect(panel.hidden).toBe(false);
            expect(panel.classList.contains('open')).toBe(true);
            expect(panel.querySelector('[data-part="date"]').textContent).toBe('25 December');
            expect(panel.querySelector('[data-part="title"]').textContent).toBe('Jesus is born');
            expect(panel.querySelector('[data-part="art"]').getAttribute('src')).toBe('assets/advent-25.webp');
            expect(panel.querySelector('[data-part="alive"]').hasAttribute('src')).toBe(false);
            const phrases = [...panel.querySelectorAll('.cd-day-phrase')];
            expect(phrases.length).toBeGreaterThanOrEqual(3);
            expect(phrases[0].textContent).toBe('\u201CAnd she gave birth to her firstborn son and wrapped him in swaddling cloths and laid him in a manger, ');
            expect(phrases[phrases.length - 1].textContent).toBe('\u2014 Luke 2:7, ESV');
            expect(phrases.map(p => p.style.getPropertyValue('--n'))).toEqual(phrases.map((_, i) => String(i)));
            expect(panel.textContent).toContain('because there was no place for them in the inn.\u201D');
            // The whole reading is named, with a way to read it
            const reading = panel.querySelector('[data-part="reading"]');
            expect(reading.textContent).toBe('Today\u2019s reading: Luke 2:1\u201320');
            const link = reading.querySelector('a');
            expect(link.getAttribute('href')).toBe('https://faiththroughtime.com/#/read/luke/2?v=1-20&study=7');
            expect(link.target).toBe('_blank');
            expect(link.rel).toBe('noopener');
            // and on to Faith Through Time: the promise kept, and the birth on the timeline
            const deeper = panel.querySelector('[data-part="deeper"]');
            expect(deeper.hidden).toBe(false);
            expect(deeper.textContent).toBe('Go deeper on Faith Through Time: Promise kept: born in Bethlehem \u00b7 The birth of Jesus, on the timeline');
            expect([...deeper.querySelectorAll('a')].map(a => [a.getAttribute('href'), a.target, a.rel])).toEqual([
                ['https://faiththroughtime.com/#/prophecy/born-in-bethlehem', '_blank', 'noopener'],
                ['https://faiththroughtime.com/#/event/birth-of-jesus', '_blank', 'noopener'],
            ]);
            doors()[10].click();                                           // the 11th: speech inside the verse
            expect(panel.textContent).toContain('\u201CAnd Mary said, \u2018Behold, I am the servant of the Lord; let it be to me according to your word.\u2019 And the angel departed from her.\u201D');
            // A day whose scene is not made yet shows its words alone (every day has one now: take one away)
            const made = { art: ADVENT_DAYS[9].art, alive: ADVENT_DAYS[9].alive };
            Object.assign(ADVENT_DAYS[9], { art: null, alive: null });
            doors()[8].click();
            Object.assign(ADVENT_DAYS[9], made);
            expect(panel.querySelector('[data-part="title"]').textContent).toBe('The promise of John the Baptist');
            expect(panel.querySelector('[data-part="art"]').hasAttribute('src')).toBe(false);
            expect(panel.classList.contains('words-only')).toBe(true);
            doors()[24].click();
            doors()[24].click();
            expect(panel.classList.contains('words-only')).toBe(false);
            document.getElementById('countdownDayClose').click();
            expect(panel.hidden).toBe(true);
            expect(document.getElementById('countdownViewing').hidden).toBe(true);
        });

        test('today\'s own door opens today\'s picture; Escape shuts the door before it closes the screen', () => {
            const { ui, btn, root } = make([2026, 11, 22, 20, 0, 0]);
            btn.click();
            doors()[21].click();
            const panel = document.getElementById('countdownDay');
            expect(panel.hidden).toBe(false);
            expect(ui.viewDay).toBeNull();
            expect(panel.querySelector('[data-part="title"]').textContent).toBe('God sent His Son to redeem us');
            root.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
            expect(panel.hidden).toBe(true);
            expect(ui.isOpen()).toBe(true);
            root.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
            expect(ui.isOpen()).toBe(false);
        });

        test('a picture that is missing leaves the words; one that loads is shown', () => {
            const { btn } = make([2026, 11, 22, 20, 0, 0]);
            btn.click();
            doors()[2].click();
            const art = document.querySelector('#countdownDay [data-part="art"]');
            expect(art.hidden).toBe(true);
            art.dispatchEvent(new Event('load'));
            expect(art.hidden).toBe(false);
            art.dispatchEvent(new Event('error'));
            expect(art.hidden).toBe(true);
        });

        test('the door creaks, then the day\'s own sound; late in Advent a carol, with the music stepping back', () => {
            const music = { isOn: jest.fn(() => true), toggle: jest.fn(), scene: jest.fn(), hush: jest.fn() };
            const { btn, sound } = make([2026, 11, 22, 20, 0, 0], { music });
            btn.click();
            doors()[11].click();                                           // the 12th: Mary at Elizabeth's door
            expect(sound.play).toHaveBeenLastCalledWith('door');
            jest.advanceTimersByTime(3200);
            expect(sound.play).toHaveBeenLastCalledWith('knock');
            jest.advanceTimersByTime(9000);
            expect(music.hush).not.toHaveBeenCalled();                     // no carol before the 20th
            doors()[19].click();                                           // the 20th
            jest.advanceTimersByTime(9500);
            expect(sound.play).toHaveBeenLastCalledWith('carol-town');
            expect(music.hush).toHaveBeenCalledTimes(1);
            music.isOn.mockReturnValue(false);
            doors()[20].click();
            jest.advanceTimersByTime(9500);
            expect(sound.play).toHaveBeenLastCalledWith('chime');          // music off: no carol
            doors()[19].click();
            doors()[19].click();                                           // shut again before its sounds
            sound.play.mockClear();
            jest.advanceTimersByTime(12000);
            expect(sound.play).not.toHaveBeenCalled();
        });

        test('every day has a name, a sound the sound service knows, and a picture; carols from the 20th', () => {
            const { SoundService } = require('../../script.js');
            const fs = require('fs');
            const path = require('path');
            expect(ADVENT_DAYS).toHaveLength(26);
            for (let day = 1; day <= 25; day++) {
                const info = ADVENT_DAYS[day];
                expect(info.title.length).toBeGreaterThan(3);
                expect(SoundService.EFFECTS[info.sound]).toBeInstanceOf(Function);
                expect(info.reading).toBe(ChristmasCountdown.READINGS[day].reading);
                // Every day has its own picture (never another day's), a photograph at the size the frame is made for
                expect(info.art).toBe(`assets/advent-${String(day).padStart(2, '0')}.webp`);
                const file = fs.readFileSync(path.join(__dirname, '../..', info.art));
                expect(file.toString('ascii', 0, 4) + file.toString('ascii', 8, 12)).toBe('RIFFWEBP');
                if (info.alive) {
                    expect(info.alive).toBe(`assets/advent-${String(day).padStart(2, '0')}b.webp`);
                    expect(fs.existsSync(path.join(__dirname, '../..', info.alive))).toBe(true);
                }
                expect(Boolean(info.carol)).toBe(day >= 20);
                if (info.carol) expect(SoundService.EFFECTS[info.carol]).toBeInstanceOf(Function);
            }
            expect(new Set(ADVENT_DAYS.slice(1).map(d => d.title)).size).toBe(25);
        });

        test('a lamp in a day\u2019s picture burns: its flame is drawn where the picture has the wick, and holds still on request', () => {
            // The picture covers its box, centred: a point keeps its place whatever the box's shape
            expect(AdventDoor.place(1600, 900, 0.25, 0.5)).toEqual({ x: 400, y: 450, width: 1600 });
            const tall = AdventDoor.place(900, 900, 0.5, 0.25);            // a square box: the sides are cut off
            expect(tall.width).toBe(1600);
            expect(tall.x).toBe(450);
            expect(tall.y).toBe(225);
            for (let day = 1; day <= 25; day++) {
                for (const [x, y, size] of ADVENT_DAYS[day].flames) {
                    expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(1);
                    expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(1);
                    expect(size).toBeGreaterThan(0.0005); expect(size).toBeLessThan(0.02);
                }
            }
            const calls = [];
            const ctx = new Proxy({}, {
                get: (_, name) => name === 'createRadialGradient' || name === 'createLinearGradient'
                    ? () => ({ addColorStop() {} })
                    : (...args) => { calls.push([name, args]); },
                set: () => true,
            });
            const root = document.createElement('div');
            root.innerHTML = '<img data-part="art"><canvas data-part="flames" hidden></canvas>';
            const canvas = root.querySelector('canvas');
            canvas.getContext = () => ctx;
            Object.defineProperty(root, 'clientWidth', { value: 800 });       // the picture's box: the canvas has no size while hidden
            Object.defineProperty(root, 'clientHeight', { value: 450 });
            const door = new AdventDoor(root);
            // No picture has a flame left out now (the photographs' lamps burn in them, 2026-12-17): place one for the test
            const lit = 3, dark = 4;
            const kept = ADVENT_DAYS[lit].flames;
            ADVENT_DAYS[lit].flames = [[0.808, 0.3559, 0.00855]];
            try {
            door.day = dark;
            door.draw(1, false);
            expect(canvas.hidden).toBe(true);                               // no lamp in that picture
            door.day = lit;
            const tips = still => {
                calls.length = 0;
                door.draw(2.2, still);
                return calls.filter(c => c[0] === 'bezierCurveTo').map(c => c[1][4]);
            };
            const moving = tips(false), held = tips(true);
            expect(canvas.hidden).toBe(false);
            expect(moving.length).toBeGreaterThan(0);
            const [fx] = ADVENT_DAYS[lit].flames[0];
            expect(held[0]).toBeCloseTo(fx * 800, 5);                       // upright over the wick
            expect(Math.abs(moving[0] - held[0])).toBeLessThan(0.02 * 800); // and never far from it
            } finally {
                ADVENT_DAYS[lit].flames = kept;
            }
        });

        test('a watch fire in a day’s picture burns alive, where the picture has its logs', () => {
            // No picture has one now (the shepherds' field was the old 18th's, 2026-12-17): place one for the test
            const kept = { fires: ADVENT_DAYS[18].fires, flames: ADVENT_DAYS[18].flames };
            Object.assign(ADVENT_DAYS[18], { fires: [[0.3375, 0.8833, 0.013]], flames: [] });
            try {
            for (let day = 1; day <= 25; day++) {
                for (const [x, y, u] of ADVENT_DAYS[day].fires) {
                    expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(1);
                    expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(1);
                    expect(u).toBeGreaterThan(0.002); expect(u).toBeLessThan(0.04);
                }
            }
            expect(ADVENT_DAYS[18].fires).toHaveLength(1);
            expect(ADVENT_DAYS[18].flames).toEqual([]);                     // a fire, not candles
            const calls = [];
            const ctx = new Proxy({}, {
                get: (_, name) => name === 'createRadialGradient' || name === 'createLinearGradient'
                    ? () => ({ addColorStop() {} })
                    : (...args) => { calls.push([name, args]); },
                set: () => true,
            });
            const getContext = HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext = () => ctx;              // jsdom draws nothing; count what is drawn
            try {
                const root = document.createElement('div');
                root.innerHTML = '<img data-part="art"><canvas data-part="flames" hidden></canvas>';
                const canvas = root.querySelector('canvas');
                Object.defineProperty(root, 'clientWidth', { value: 1600 });
                Object.defineProperty(root, 'clientHeight', { value: 900 });
                const door = new AdventDoor(root);
                door.day = 18;
                const bases = still => {
                    calls.length = 0;
                    door.draw(4.1, still);
                    return calls.filter(c => c[0] === 'moveTo').map(c => c[1]);   // where each tongue of flame starts
                };
                const moving = bases(false);
                expect(canvas.hidden).toBe(false);
                expect(moving.length).toBe(12);                             // the fire's three layers of tongues
                const [fx, fy, u] = ADVENT_DAYS[18].fires[0];
                for (const [x, y] of moving) {
                    expect(Math.abs(x - fx * 1600)).toBeLessThan(u * 1600 * 2.5);   // within the ring of stones
                    expect(y).toBeCloseTo(fy * 900, 5);                     // standing on the ground
                }
                expect(bases(true)).toEqual(bases(true));                   // held still on request
                expect(calls.filter(c => c[0] === 'drawImage').length).toBeGreaterThan(2);   // its light and sparks
                // Seen this close, the flames have no hard outline: they are painted small on a canvas of
                // their own and drawn up to the fire's size, which softens their edges
                const sheet = calls.find(c => c[0] === 'drawImage' && c[1].length === 5 && Math.abs(c[1][3] - u * 1600 * 9) < 1e-6);
                expect(sheet).toBeDefined();
                expect(sheet[1][0].width).toBeLessThan(sheet[1][3]);
                // The night scene's small fire is painted directly, as sharp as it ever was
                calls.length = 0;
                paintFire(ctx, 100, 100, 3, 1, document.createElement('canvas'), []);
                expect(calls.filter(c => c[0] === 'moveTo')).toHaveLength(12);
                expect(calls.some(c => c[0] === 'drawImage' && c[1].length === 5 && c[1][3] === 27)).toBe(false);
            } finally {
                HTMLCanvasElement.prototype.getContext = getContext;
            }
            } finally {
                Object.assign(ADVENT_DAYS[18], kept);
            }
        });

        test('the night scene’s watch fire burns on the logs in its ring of stones, not in the air above them', () => {
            const calls = [];
            const ctx = new Proxy({}, {
                get: (_, name) => name === 'createRadialGradient' || name === 'createLinearGradient'
                    ? () => ({ addColorStop() {} })
                    : (...args) => { calls.push([name, args]); },
                set: () => true,
            });
            const scene = new CountdownScene(null);
            scene.at = { fire: { x: 500, y: 400 }, dw: 1600 };
            scene.warm = document.createElement('canvas');
            scene.sparks = [];
            scene.drift = false;
            scene.drawFire(ctx, 0);
            const u = 1600 * 0.0021;                                         // half the fire's width
            const feet = calls.filter(c => c[0] === 'moveTo').map(c => c[1][1]);
            expect(feet).toHaveLength(12);
            // In the picture the logs (where the rendered flames stood) lie 2.7 of u below the
            // fire's mark, the ring's front stones about 4: the flames rise from between them.
            for (const y of feet) {
                expect(y - 400).toBeGreaterThan(2.6 * u);
                expect(y - 400).toBeLessThan(3.4 * u);
            }
        });

        test('one more window of the village is lit for each open door', () => {
            expect(COUNTDOWN_LAND.windows).toHaveLength(24);
            expect(ChristmasCountdown.story(new Date(2026, 10, 20)).doors).toBeNull();
            expect(ChristmasCountdown.story(new Date(2026, 11, 7)).doors).toBe(7);
            expect(ChristmasCountdown.story(new Date(2026, 11, 25)).doors).toBe(25);
            expect(ChristmasCountdown.story(new Date(2027, 0, 3)).doors).toBe(25);
            const scene = new CountdownScene(null);
            scene.drift = true;
            const wins = COUNTDOWN_LAND.windows.map(() => ({}));
            const lit = (doors, t) => wins.map((win, i) => scene.windowLight(win, i, doors, t));
            expect(lit(7, 0).filter(v => v === 1)).toHaveLength(7);        // as it stands when first seen
            expect(lit(7, 0).slice(7).every(v => v === 0)).toBe(true);
            expect(lit(8, 1)[7]).toBeCloseTo(0.25);                        // the eighth kindles over four seconds
            expect(lit(8, 5)[7]).toBe(1);
            expect(lit(7, 7)[7]).toBeCloseTo(0.5);                         // and dies as slowly
        });

        test('a door whose day has not come stays shut', () => {
            const { ui, btn } = make([2026, 11, 5, 20, 0, 0]);
            btn.click();
            const verse = document.getElementById('countdownVerse').textContent;
            doors()[9].click();
            expect(ui.viewDay).toBeNull();
            expect(document.getElementById('countdownVerse').textContent).toBe(verse);
            expect(doors()[9].classList.contains('rattle')).toBe(true);
        });

        test('a new door opens at midnight', () => {
            const { ui, btn } = make([2026, 11, 5, 23, 59, 58]);
            btn.click();
            expect(open()).toHaveLength(5);
            advance(ui, 3);
            expect(open()).toHaveLength(6);
            expect(doors()[5].classList.contains('today')).toBe(true);
        });

        test('in November it waits, all shut; every door is open from Christmas to Epiphany; then it is put away', () => {
            make([2026, 10, 28, 8, 0, 0]).btn.click();
            expect(document.getElementById('countdownCalendar').hidden).toBe(false);
            expect(open()).toEqual([]);
            document.getElementById('countdownClose').click();
            make([2026, 11, 25, 8, 0, 0]).btn.click();
            expect(open()).toHaveLength(25);
            expect(doors()[24].classList.contains('today')).toBe(true);
            document.getElementById('countdownClose').click();
            const { ui, btn } = make([2027, 0, 3, 8, 0, 0]);
            btn.click();
            expect(open()).toHaveLength(25);
            doors()[18].click();                                           // the December just gone
            expect(ui.storyDate().getFullYear()).toBe(2026);
            expect(document.getElementById('countdownVerse').textContent).toMatch(/John 1:5, ESV$/);
            document.getElementById('countdownClose').click();
            make([2027, 0, 7, 8, 0, 0]).btn.click();
            expect(document.getElementById('countdownCalendar').hidden).toBe(true);
            document.getElementById('countdownClose').click();
            make([2026, 6, 4, 8, 0, 0]).btn.click();
            expect(document.getElementById('countdownCalendar').hidden).toBe(true);
        });

        test('looking behind a door on Christmas Day sets the celebration aside until you come back', () => {
            const { ui, btn } = make([2026, 11, 25, 9, 0, 0]);
            btn.click();
            expect(ui.scene.glory).toBe(true);
            doors()[0].click();
            expect(ui.scene.glory).toBe(false);
            expect(document.getElementById('countdownVerse').textContent).toMatch(/Genesis 3:15, ESV$/);
            document.getElementById('countdownToday').click();
            expect(ui.scene.glory).toBe(true);
        });
    });

    describe('the twelve days of Christmas', () => {
        test('from 26 December the clock gives way to the day of Christmas and how far off the wise men are', () => {
            const { ui, btn, root } = make([2026, 11, 27, 10, 0, 0]);
            expect(btn.querySelector('.countdown-btn-text').textContent).toBe('The third day of Christmas');
            expect(btn.querySelector('.countdown-btn-clock').textContent).toBe('The wise men are 10 days away');
            btn.click();
            expect(root.classList.contains('is-after')).toBe(true);
            expect(root.classList.contains('is-christmas')).toBe(false);
            expect(document.getElementById('countdownEyebrow').textContent).toBe('The twelve days of Christmas');
            expect(document.getElementById('countdownTitle').textContent).toBe('Happy\u00a0birthday, Jesus');
            expect(document.getElementById('countdownSleeps').textContent).toBe('The third day of Christmas');
            expect(document.getElementById('countdownDate').textContent).toBe('The wise men are 10 days away');
            expect(document.getElementById('countdownVerse').textContent).toMatch(/Luke 2:14, ESV$/);
            expect(ui.scene.story).toMatchObject({ shepherds: 'field', magi: 'near' });
        });

        test('on Epiphany the wise men are at the manger; the day after, the count to next Christmas begins', () => {
            const { ui, btn, root } = make([2027, 0, 6, 10, 0, 0]);
            btn.click();
            expect(document.getElementById('countdownSleeps').textContent).toBe('Epiphany');
            expect(document.getElementById('countdownDate').textContent).toBe('The wise men have come');
            expect(ui.scene.story.magi).toBe('manger');
            clock = new Date(2027, 0, 7, 0, 0, 1);
            ui.tick(false);
            expect(root.classList.contains('is-after')).toBe(false);
            expect(document.getElementById('countdownEyebrow').textContent).toBe('Counting down to Christmas');
            expect(document.getElementById('countdownTitle').textContent).toBe('Let’s celebrate Jesus’s birthday');
            expect(document.getElementById('countdownSleeps').textContent).toBe('352 sleeps to go');
            expect(shown('days')).toBe('351');
        });

        test('no final-ten countdown or ticking during the twelve days', () => {
            const { ui, btn, root, sound } = make([2026, 11, 30, 23, 59, 55]);
            btn.click();
            sound.play.mockClear();
            advance(ui, 1);
            expect(root.classList.contains('final-ten')).toBe(false);
            expect(sound.play).not.toHaveBeenCalledWith('tick');
        });
    });

    test('picture mode puts the clock in a corner and back (button or P)', () => {
        const { btn, root } = make([2026, 11, 12, 20, 0, 0]);
        btn.click();
        const layout = document.getElementById('countdownLayout');
        layout.click();
        expect(root.classList.contains('picture-mode')).toBe(true);
        expect(layout.getAttribute('aria-pressed')).toBe('true');
        root.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', bubbles: true }));
        expect(root.classList.contains('picture-mode')).toBe(false);
        expect(layout.getAttribute('aria-pressed')).toBe('false');
    });

    test('the scene is told the light of the hour', () => {
        const { ui, btn } = make([2026, 11, 12, 6, 15, 0]);
        btn.click();
        expect([ui.scene.light, ui.scene.dawn]).toEqual([0.5, true]);
        clock = new Date(2026, 11, 12, 22, 0, 0);
        ui.tick(false);
        expect(ui.scene.light).toBe(0);
    });

    test('while open, the page installs as the Christmas Countdown; closed, as the gift exchange again', () => {
        const { btn } = make([2026, 11, 12, 20, 0, 0]);
        document.head.innerHTML = '<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="assets/icon-192.png"><meta name="apple-mobile-web-app-title" content="Gift Exchange">';
        const manifest = document.querySelector('link[rel="manifest"]');
        btn.click();
        expect(manifest.getAttribute('href')).toBe('countdown.webmanifest');
        expect(document.querySelector('link[rel="apple-touch-icon"]').getAttribute('href')).toBe('assets/icon-countdown-192.png');
        expect(document.querySelector('meta[name="apple-mobile-web-app-title"]').content).toBe('Christmas');
        document.getElementById('countdownClose').click();
        expect(manifest.getAttribute('href')).toBe('manifest.webmanifest');
        expect(document.querySelector('meta[name="apple-mobile-web-app-title"]').content).toBe('Gift Exchange');
        document.head.innerHTML = '';
    });

    test('the install button appears only when the browser offers, and asks once', () => {
        const { btn } = make([2026, 11, 12, 20, 0, 0]);
        btn.click();
        const install = document.getElementById('countdownInstall');
        expect(install.hidden).toBe(true);
        const offer = new Event('beforeinstallprompt', { cancelable: true });
        offer.prompt = jest.fn();
        window.dispatchEvent(offer);
        expect(offer.defaultPrevented).toBe(true);
        expect(install.hidden).toBe(false);
        install.click();
        expect(offer.prompt).toHaveBeenCalledTimes(1);
        expect(install.hidden).toBe(true);
        install.click();
        expect(offer.prompt).toHaveBeenCalledTimes(1);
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

    test('#countdown=dec27 and #countdown=jan6 preview the twelve days and Epiphany', () => {
        const real = () => new Date(2026, 10, 28, 12, 30, 0);
        const boxing = CountdownUI.clockFor('#countdown=dec27', real)();
        expect([boxing.getFullYear(), boxing.getMonth(), boxing.getDate()]).toEqual([2026, 11, 27]);
        const epiphany = CountdownUI.clockFor('#countdown=jan6', real)();
        expect([epiphany.getFullYear(), epiphany.getMonth(), epiphany.getDate(), epiphany.getHours()]).toEqual([2027, 0, 6, 12]);
        expect(CountdownUI.clockFor('#countdown=jan7', real)).toBe(real);
        const inJanuary = () => new Date(2027, 0, 2, 9, 0, 0);
        expect(CountdownUI.clockFor('#countdown=jan6', inJanuary)().getFullYear()).toBe(2027);
    });
});

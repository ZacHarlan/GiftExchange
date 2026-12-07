/**
 * @jest-environment jsdom
 */

const { SoundService, AnimationService, GiftExchangeService, UIManager } = require('../../script.js');

// Minimal fake Web Audio graph that records what was scheduled.
function fakeAudio() {
    const log = { oscillators: 0, noises: 0, created: 0 };
    const param = () => ({ setValueAtTime() { }, linearRampToValueAtTime() { }, exponentialRampToValueAtTime() { }, value: 0 });
    const node = () => ({ connect() { return this; }, gain: param(), frequency: param(), Q: param(), type: '' });
    const ctx = {
        currentTime: 0,
        sampleRate: 8000,
        state: 'running',
        resume: jest.fn(() => Promise.resolve()),
        destination: {},
        createGain: () => node(),
        createBiquadFilter: () => node(),
        createOscillator: () => ({ ...node(), start() { log.oscillators++; }, stop() { } }),
        createBuffer: (ch, len) => ({ getChannelData: () => new Float32Array(len) }),
        createBufferSource: () => ({ ...node(), buffer: null, start() { log.noises++; }, stop() { } }),
    };
    const factory = jest.fn(() => {
        log.created++;
        return ctx;
    });
    return { factory, log, ctx };
}

describe('SoundService', () => {
    test('pitch() names notes; tune() plays a score on bells and says how long it runs', () => {
        expect(SoundService.pitch('A4')).toBeCloseTo(440, 5);
        expect(SoundService.pitch('C5')).toBeCloseTo(523.25, 1);
        expect(SoundService.pitch('G#4')).toBeCloseTo(415.3, 1);
        expect(SoundService.pitch('H2')).toBe(0);
        const s = { bell: jest.fn() };
        expect(SoundService.tune(s, 10, 0.5, 'C5 1 E5 .5 G5 2')).toBeCloseTo(1.75, 5);
        expect(s.bell.mock.calls.map(c => c[0])).toEqual([10, 10.5, 10.75]);
        expect(s.bell.mock.calls[2][1]).toBeCloseTo(783.99, 1);
    });

    test('plays every named effect through Web Audio', () => {
        const { factory, log } = fakeAudio();
        const sound = new SoundService(factory);
        for (const name of ['jingle', 'whoosh', 'chime', 'sizzle', 'coins', 'tada', 'tick', 'drumroll']) {
            expect(() => sound.play(name)).not.toThrow();
        }
        expect(log.oscillators + log.noises).toBeGreaterThan(8);
        expect(factory).toHaveBeenCalledTimes(1); // one shared AudioContext, created lazily
    });

    test('church bells ring Christmas in: three rounds down the scale and a last deep stroke', () => {
        const { factory, log } = fakeAudio();
        const sound = new SoundService(factory);
        const struck = jest.spyOn(sound, 'churchBell');
        sound.play('bells');
        expect(struck).toHaveBeenCalledTimes(16);
        const rounds = struck.mock.calls.slice(0, 15).map(c => c[1]);
        expect(rounds.slice(0, 5)).toEqual([...rounds.slice(0, 5)].sort((a, b) => b - a));   // descending
        expect(struck.mock.calls[15][1]).toBeLessThan(140);                                   // the deep bell
        expect(log.oscillators).toBe(16 * 7);                                                 // each with its overtones
    });

    test('a note can be sent to its own output instead of the shared bus (the carol’s fader)', () => {
        const { factory } = fakeAudio();
        const sound = new SoundService(factory);
        sound.context();
        const out = { name: 'carol fader' };
        const seen = [];
        const real = sound.ctx.createOscillator;
        sound.ctx.createOscillator = () => ({ ...real(), connect(dest) { seen.push(dest); return this; } });
        sound.bell(0, 440, { out });
        expect(seen.filter(dest => dest === out)).toHaveLength(4);   // one per partial of the bell
        sound.bell(0, 440);
        expect(seen.filter(dest => dest === out)).toHaveLength(4);   // without `out`: the shared bus
    });

    // The effects are written in C major. Over music in another key (the countdown's Silent
    // Night is in B flat) their bells sounded sour, so they move into the key of the music.
    test('shift() is the nearest move from C to a key, in semitones; no key means no move', () => {
        expect(SoundService.shift('C')).toBe(0);
        expect(SoundService.shift('Bb')).toBe(-2);
        expect(SoundService.shift('A#')).toBe(-2);
        expect(SoundService.shift('D')).toBe(2);
        expect(SoundService.shift('F')).toBe(5);
        expect(SoundService.shift('G')).toBe(-5);
        expect(SoundService.shift('F#')).toBe(-6);
        expect(SoundService.shift(null)).toBe(0);
        expect(SoundService.shift('H')).toBe(0);
    });

    test('effects are played in the key of the music that is playing, and in C without music', () => {
        const { factory, ctx } = fakeAudio();
        const heard = [];
        const real = ctx.createOscillator;
        ctx.createOscillator = () => {
            const osc = real();
            osc.frequency = { ...osc.frequency, setValueAtTime(v) { heard.push(v); } };
            return osc;
        };
        let key = 'Bb';
        const sound = new SoundService(factory);
        sound.follow(() => key);
        sound.play('door');                        // its bell is a G
        expect(heard.some(f => Math.abs(f - 698.46) < 0.1)).toBe(true);     // F, a tone lower
        expect(heard.some(f => Math.abs(f - 783.99) < 0.1)).toBe(false);

        heard.length = 0;
        key = null;                                // the music is off
        sound.play('door');
        expect(heard.some(f => Math.abs(f - 783.99) < 0.1)).toBe(true);

        heard.length = 0;
        sound.follow(() => { throw new Error('no music'); });
        sound.play('door');
        expect(heard.some(f => Math.abs(f - 783.99) < 0.1)).toBe(true);
    });

    test('when disabled it does nothing (and never creates an AudioContext)', () => {
        const { factory } = fakeAudio();
        const sound = new SoundService(factory);
        sound.setEnabled(false);
        sound.play('jingle');
        expect(factory).not.toHaveBeenCalled();
        expect(sound.isEnabled()).toBe(false);
    });

    test('is silent and safe without Web Audio (old browsers, tests)', () => {
        expect(() => new SoundService(() => null).play('chime')).not.toThrow();
        expect(() => new SoundService(() => { throw new Error('no audio'); }).play('chime')).not.toThrow();
        expect(() => new SoundService().play('nope')).not.toThrow();
    });
});

describe('AnimationService plays sounds at each step', () => {
    function setupDOM() {
        document.body.innerHTML = `
            <div id="loadingOverlay" class="hidden">
                <img id="giftIcon"><img id="giftOpenIcon" class="hidden">
                <div id="hanukkahContainer" class="hidden">
                    <div id="hanukkahIcon"></div><div id="menorahIcon" class="hidden"><span class="menorah-flames hidden"></span></div>
                    <div id="latkeIcon" style="opacity:0"></div><div id="geltIcon" style="opacity:0"></div>
                </div>
                <p id="loadingText"></p>
            </div>`;
    }

    beforeEach(() => {
        jest.useFakeTimers();
        setupDOM();
    });
    afterEach(() => jest.useRealTimers());

    const run = (theme) => {
        const sound = { play: jest.fn() };
        new AnimationService(sound).play(theme, () => { });
        jest.advanceTimersByTime(800 * 4 + 500);
        return sound.play.mock.calls.map(c => c[0]);
    };

    test('christmas: bells, ticks, chime on opening, ta-da at the end', () => {
        expect(run('christmas')).toEqual(['jingle', 'tick', 'tick', 'chime', 'tada']);
    });

    test('hanukkah: whoosh, chime for the menorah, sizzle, coins, ta-da', () => {
        expect(run('hanukkah')).toEqual(['whoosh', 'chime', 'sizzle', 'coins', 'tada']);
    });

    test('works without a sound service (existing callers)', () => {
        expect(() => {
            new AnimationService().play('christmas', () => { });
            jest.advanceTimersByTime(800 * 4 + 500);
        }).not.toThrow();
    });
});

describe('UIManager sound toggle', () => {
    beforeEach(() => {
        localStorage.clear();
        document.body.innerHTML = `
            <div id="loadingOverlay" class="hidden"><div id="giftIcon"></div><p id="loadingText"></p></div>
            <button id="soundToggle" aria-pressed="true"></button>
            <input id="firstNameInput" /><input id="lastNameInput" /><input id="groupInput" /><input id="wishlistInput" />
            <button id="addBtn"></button><ul id="nameList"></ul>
            <button id="shuffleBtn"></button><button id="resetBtn" class="hidden"></button>
            <div id="resultsSection" class="hidden"></div><div id="resultsList"></div><p id="errorMsg"></p>`;
    });
    afterEach(() => localStorage.clear());

    const store = () => ({ load: () => [], save() { }, clear() { } });

    test('toggles sound, reflects it on the button, and remembers it', () => {
        const sound = new SoundService(() => null);
        new UIManager(new GiftExchangeService(), new AnimationService(sound), store(), undefined, sound);
        const btn = document.getElementById('soundToggle');
        expect(sound.isEnabled()).toBe(true);
        expect(btn.getAttribute('aria-pressed')).toBe('true');

        btn.click();
        expect(sound.isEnabled()).toBe(false);
        expect(btn.getAttribute('aria-pressed')).toBe('false');
        expect(localStorage.getItem('giftExchange.sound')).toBe('off');

        const sound2 = new SoundService(() => null);
        new UIManager(new GiftExchangeService(), new AnimationService(sound2), store(), undefined, sound2);
        expect(sound2.isEnabled()).toBe(false);
    });
});

/**
 * @jest-environment jsdom
 */

const fs = require('fs');
const path = require('path');
const { SoundService, MusicService, MusicMenu, AnimationService, GiftExchangeService, UIManager } = require('../../script.js');
const { joinUnder } = require('../../scripts/safe-path.js');

// Fake <audio> element factory that records what the player asked for.
function fakeAudio({ rejectPlay = false } = {}) {
    const made = [];
    const factory = jest.fn(src => {
        const listeners = {};
        const el = {
            src, loop: false, volume: 1, paused: true, preload: '',
            addEventListener: jest.fn((type, fn) => { (listeners[type] = listeners[type] || []).push(fn); }),
            end: () => { el.paused = true; (listeners.ended || []).forEach(fn => fn()); },
            play: jest.fn(() => { el.paused = false; return rejectPlay ? Promise.reject(new Error('blocked')) : Promise.resolve(); }),
            pause: jest.fn(() => { el.paused = true; }),
        };
        made.push(el);
        return el;
    });
    return { factory, made };
}

describe('MusicService', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    test('start() quietly loops the current theme track, fading in', () => {
        const { factory, made } = fakeAudio();
        const music = new MusicService(factory);
        music.start();
        expect(made).toHaveLength(1);
        expect(made[0].src).toBe('assets/music-christmas.mp3');
        expect(made[0].loop).toBe(true);
        expect(made[0].play).toHaveBeenCalled();
        expect(made[0].volume).toBeLessThan(0.05);
        jest.advanceTimersByTime(5000);
        expect(made[0].volume).toBeCloseTo(MusicService.VOLUME, 5);
        expect(MusicService.VOLUME).toBeLessThanOrEqual(0.3); // background, not foreground
    });

    test('duck() steps the music back for a while, then lets it return', () => {
        const { factory, made } = fakeAudio();
        const music = new MusicService(factory);
        music.start();
        jest.advanceTimersByTime(5000);
        music.duck(8000);
        jest.advanceTimersByTime(2000);
        expect(made[0].volume).toBeCloseTo(MusicService.VOLUME * 0.15, 5);
        expect(made[0].pause).not.toHaveBeenCalled();
        jest.advanceTimersByTime(6000 + 4500);
        expect(made[0].volume).toBeCloseTo(MusicService.VOLUME, 5);
        music.setEnabled(false);
        jest.advanceTimersByTime(3000);
        music.duck(1000);                                    // off: nothing to step back
        jest.advanceTimersByTime(8000);
        expect(made[0].volume).toBe(0);
    });

    test('both themes share the one calm track, so switching theme keeps it playing', () => {
        const { factory, made } = fakeAudio();
        const music = new MusicService(factory);
        music.start();
        music.setTheme('hanukkah');
        jest.advanceTimersByTime(5000);
        expect(factory).toHaveBeenCalledTimes(1);
        expect(made[0].paused).toBe(false);
    });

    test('the countdown has music of its own, and the page music returns on leaving it', () => {
        const { factory, made } = fakeAudio();
        const music = new MusicService(factory);
        expect(MusicService.TRACKS.countdown).toBe('assets/music-silent-night.mp3');
        music.start();
        music.setPlace('countdown');
        jest.advanceTimersByTime(5000);
        expect(made[0].paused).toBe(true);
        expect(made[1].src).toBe('assets/music-silent-night.mp3');
        expect(made[1].paused).toBe(false);
        music.setTheme('hanukkah');                          // the theme does not change it here
        expect(factory).toHaveBeenCalledTimes(2);
        music.setPlace(null);
        jest.advanceTimersByTime(5000);
        expect(made[1].paused).toBe(true);
        expect(made[2].src).toBe('assets/music-christmas.mp3');
    });

    test('opened straight on the countdown, the first music heard is the countdown\'s', () => {
        const { factory, made } = fakeAudio();
        const music = new MusicService(factory);
        music.setPlace('countdown');
        music.start();
        expect(made[0].src).toBe('assets/music-silent-night.mp3');
    });

    test('with a different track per theme, switching crossfades to the new one', () => {
        const { factory, made } = fakeAudio();
        const music = new MusicService(factory, { christmas: 'assets/a.mp3', hanukkah: 'assets/b.mp3' });
        music.start();
        music.setTheme('hanukkah');
        jest.advanceTimersByTime(5000);
        expect(made[0].paused).toBe(true);
        expect(made[made.length - 1].src).toBe('assets/b.mp3');
        expect(made[made.length - 1].paused).toBe(false);
    });

    test('setting the same theme again does not restart the song', () => {
        const { factory } = fakeAudio();
        const music = new MusicService(factory);
        music.start();
        music.setTheme('christmas');
        expect(factory).toHaveBeenCalledTimes(1);
    });

    test('disabled: never creates audio; turning off pauses, back on resumes', () => {
        const { factory, made } = fakeAudio();
        const music = new MusicService(factory);
        music.setEnabled(false);
        music.start();
        expect(factory).not.toHaveBeenCalled();

        music.setEnabled(true);
        music.start();
        expect(made[0].paused).toBe(false);
        music.setEnabled(false);
        jest.advanceTimersByTime(5000);
        expect(made[0].paused).toBe(true);
        expect(music.isEnabled()).toBe(false);
    });

    test('safe when the browser blocks playback, the file is missing, or audio is unsupported', () => {
        expect(() => new MusicService(fakeAudio({ rejectPlay: true }).factory).start()).not.toThrow();
        expect(() => new MusicService(() => null).start()).not.toThrow();
        expect(() => new MusicService(() => { throw new Error('no audio'); }).start()).not.toThrow();
    });
});

describe('MusicService: picking the music', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    test('there are seven pieces to pick from, each a file that is in assets and evened out in loudness', () => {
        const choices = MusicService.CHOICES;
        expect(choices).toHaveLength(7);
        expect(new Set(choices.map(c => c.id)).size).toBe(7);
        expect(new Set(choices.map(c => c.src)).size).toBe(7);
        choices.forEach(c => {
            expect(c.src).toMatch(/^assets\/music-[a-z0-9-]+\.mp3$/);
            expect(fs.existsSync(joinUnder(path.resolve(__dirname, '../..'), c.src))).toBe(true);
            expect(c.title.length).toBeGreaterThan(3);
            expect(c.note.length).toBeGreaterThan(3);
            expect(c.gain).toBeGreaterThan(0.5);
            expect(MusicService.VOLUME * c.gain).toBeLessThanOrEqual(0.3);     // still background
        });
        expect(choices.map(c => c.title)).toEqual(expect.arrayContaining(['Silent Night', 'O Holy Night', 'God Rest Ye Merry Gentlemen', 'En attendant Noël']));
        expect(choices.find(c => c.id === 'o-holy-night').gain).toBeLessThan(1);  // the loud recording is turned down
    });

    test('by default the theme and the countdown each have their own music, as before', () => {
        const music = new MusicService(fakeAudio().factory);
        expect(music.getChoice()).toBe('auto');
        expect(music.track()).toBe('assets/music-christmas.mp3');
        music.setPlace('countdown');
        expect(music.track()).toBe('assets/music-silent-night.mp3');
    });

    test('a piece picked plays everywhere, the countdown included, at its own evened-out level', () => {
        const { factory, made } = fakeAudio();
        const music = new MusicService(factory);
        music.start();
        music.setChoice('god-rest-ye');
        jest.advanceTimersByTime(5000);
        expect(made[0].paused).toBe(true);                   // the calm music faded out
        expect(made[1].src).toBe('assets/music-god-rest-ye.mp3');
        expect(made[1].loop).toBe(true);
        expect(made[1].volume).toBeCloseTo(MusicService.VOLUME * 1.1, 5);
        music.setPlace('countdown');                         // no Silent Night over it
        music.setTheme('hanukkah');
        expect(factory).toHaveBeenCalledTimes(2);
        music.setChoice('god-rest-ye');                      // picking it again does not restart it
        expect(factory).toHaveBeenCalledTimes(2);
        music.setChoice('auto');                             // back to our pick: the countdown's own
        expect(made[2].src).toBe('assets/music-silent-night.mp3');
    });

    test('anything unknown is our pick', () => {
        const music = new MusicService(fakeAudio().factory);
        music.setChoice('no-such-piece');
        expect(music.getChoice()).toBe('auto');
        music.setChoice(null);
        expect(music.getChoice()).toBe('auto');
    });

    test('all of them in turn: each piece plays once, then the next, round again after the last', () => {
        const { factory, made } = fakeAudio();
        const music = new MusicService(factory);
        music.setChoice('all');
        music.start();
        const order = MusicService.CHOICES.map(c => c.src);
        expect(made[0].src).toBe(order[0]);
        expect(made[0].loop).toBe(false);
        for (let i = 1; i <= order.length; i++) {
            made[i - 1].end();
            expect(made[i].src).toBe(order[i % order.length]);
            expect(made[i].play).toHaveBeenCalled();
        }
        music.setPlace('countdown');                         // the countdown keeps the turn going
        expect(factory).toHaveBeenCalledTimes(order.length + 1);
    });

    test('choosing all of them carries on from the piece already playing', () => {
        const { factory, made } = fakeAudio();
        const music = new MusicService(factory);
        music.setChoice('o-holy-night');
        music.start();
        music.setChoice('all');
        expect(factory).toHaveBeenCalledTimes(1);            // not restarted
        expect(made[0].loop).toBe(false);                    // but it now ends and moves on
        made[0].end();
        expect(made[1].src).toBe('assets/music-o-holy-night-violin.mp3');
    });

    test('a piece ending while music is off, or after another was picked, starts nothing', () => {
        const { factory, made } = fakeAudio();
        const music = new MusicService(factory);
        music.setChoice('all');
        music.start();
        music.setChoice('god-rest-ye');
        made[0].end();                                       // the old piece, fading out, ends
        expect(factory).toHaveBeenCalledTimes(2);
        expect(made[1].src).toBe('assets/music-god-rest-ye.mp3');

        music.setChoice('all');
        music.setEnabled(false);
        made[1].end();
        expect(factory).toHaveBeenCalledTimes(2);
    });

    // The sound effects follow the music's key (SoundService.follow), so each piece says its own.
    test('every piece says its key, as measured from the recording', () => {
        const keys = Object.fromEntries(MusicService.CHOICES.map(c => [c.id, c.key]));
        expect(keys).toEqual({
            calm: 'G', 'silent-night': 'Bb', 'silent-night-2': 'C', 'o-holy-night': 'C',
            'o-holy-night-violin': 'C', 'god-rest-ye': 'F', 'en-attendant-noel': 'D',
        });
    });

    test('key() is the key of the music playing now, and null when there is none', () => {
        const { factory } = fakeAudio();
        const music = new MusicService(factory);
        expect(music.key()).toBeNull();                      // not started yet
        music.start();
        expect(music.key()).toBe('G');                       // the calm track
        music.setPlace('countdown');
        expect(music.key()).toBe('Bb');                      // Silent Night
        music.setChoice('god-rest-ye');
        expect(music.key()).toBe('F');
        music.setEnabled(false);
        expect(music.key()).toBeNull();
    });
});

describe('MusicMenu', () => {
    let picked;
    const source = () => new MusicService(fakeAudio().factory);
    beforeEach(() => {
        picked = [];
        document.body.innerHTML = `<div id="screen"><button id="pick"></button><div id="menu" hidden></div></div><button id="elsewhere"></button>`;
    });
    const make = (music = source()) => new MusicMenu({
        button: document.getElementById('pick'), panel: document.getElementById('menu'), source: music, onPick: id => picked.push(id),
    });

    test('lists our pick, every piece and all of them in turn, with the current one marked', () => {
        const music = source();
        music.setChoice('en-attendant-noel');
        const menu = make(music);
        const btn = document.getElementById('pick');
        expect(btn.getAttribute('aria-haspopup')).toBe('menu');
        expect(btn.getAttribute('aria-controls')).toBe('menu');
        btn.click();
        expect(menu.isOpen()).toBe(true);
        expect(btn.getAttribute('aria-expanded')).toBe('true');
        const items = [...document.querySelectorAll('#menu [role="menuitemradio"]')];
        expect(items).toHaveLength(9);
        expect(items[0].dataset.choice).toBe('auto');
        expect(items[8].dataset.choice).toBe('all');
        expect(items[8].textContent).toContain('All 7 pieces');
        expect(items.map(i => i.dataset.choice).slice(1, 8)).toEqual(MusicService.CHOICES.map(c => c.id));
        const checked = items.filter(i => i.getAttribute('aria-checked') === 'true');
        expect(checked.map(i => i.dataset.choice)).toEqual(['en-attendant-noel']);
        expect(document.activeElement).toBe(checked[0]);
        expect(checked[0].textContent).toContain('Jean-Paul V');
    });

    test('picking calls back and closes; the button closes it too', () => {
        make();
        const btn = document.getElementById('pick');
        btn.click();
        document.querySelector('[data-choice="o-holy-night-violin"]').click();
        expect(picked).toEqual(['o-holy-night-violin']);
        expect(document.getElementById('menu').hidden).toBe(true);
        expect(btn.getAttribute('aria-expanded')).toBe('false');
        expect(document.activeElement).toBe(btn);
        btn.click();
        btn.click();
        expect(document.getElementById('menu').hidden).toBe(true);
    });

    test('Escape shuts the menu and nothing behind it hears the key', () => {
        make();
        const behind = jest.fn();
        document.getElementById('screen').addEventListener('keydown', behind);
        document.getElementById('pick').click();
        document.querySelector('[data-choice="calm"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(document.getElementById('menu').hidden).toBe(true);
        expect(behind).not.toHaveBeenCalled();
        document.getElementById('screen').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(behind).toHaveBeenCalledTimes(1);           // closed: Escape is the screen's again
    });

    test('a click elsewhere closes it; the arrow keys move through it', () => {
        make();
        document.getElementById('pick').click();
        const first = document.activeElement;
        first.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
        expect(document.activeElement.dataset.choice).toBe('calm');
        document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
        document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
        expect(document.activeElement.dataset.choice).toBe('all');
        document.getElementById('elsewhere').dispatchEvent(new Event('pointerdown', { bubbles: true }));
        expect(document.getElementById('menu').hidden).toBe(true);
    });
});

describe('SoundService mixing', () => {
    function fakeCtx({ convolver = true } = {}) {
        const toDestination = [];
        const param = () => ({ setValueAtTime() { }, linearRampToValueAtTime() { }, exponentialRampToValueAtTime() { }, setTargetAtTime() { }, value: 0 });
        const ctx = { currentTime: 0, sampleRate: 8000, state: 'running', destination: { name: 'destination' } };
        const node = kind => ({
            kind, gain: param(), frequency: param(), detune: param(), Q: param(), threshold: param(), ratio: param(), knee: param(), attack: param(), release: param(), type: '',
            connect(target) { if (target === ctx.destination) toDestination.push(kind); return target; },
            start() { }, stop() { },
        });
        Object.assign(ctx, {
            createGain: () => node('gain'),
            createBiquadFilter: () => node('filter'),
            createOscillator: () => node('osc'),
            createBufferSource: () => node('source'),
            createDynamicsCompressor: () => node('compressor'),
            createBuffer: (ch, len) => ({ getChannelData: () => new Float32Array(len) }),
        });
        if (convolver) ctx.createConvolver = () => ({ ...node('reverb'), buffer: null });
        return { ctx, toDestination };
    }

    test('every effect goes through one master bus (nothing hits the speakers directly)', () => {
        const { ctx, toDestination } = fakeCtx();
        const sound = new SoundService(() => ctx);
        Object.keys(SoundService.EFFECTS).forEach(n => sound.play(n));
        expect(toDestination).toEqual(['compressor']);
    });

    test('works without reverb support', () => {
        const { ctx } = fakeCtx({ convolver: false });
        const sound = new SoundService(() => ctx);
        expect(() => Object.keys(SoundService.EFFECTS).forEach(n => sound.play(n))).not.toThrow();
    });
});

describe('UIManager music toggle', () => {
    beforeEach(() => {
        localStorage.clear();
        document.body.innerHTML = `
            <div id="loadingOverlay" class="hidden"><div id="giftIcon"></div><p id="loadingText"></p></div>
            <button id="soundToggle"></button><button id="musicToggle" aria-pressed="true"></button>
            <button id="musicPick"></button><div id="musicMenu" hidden></div>
            <select id="themeSelect"><option value="christmas">c</option><option value="hanukkah">h</option></select>
            <input id="firstNameInput" /><input id="lastNameInput" /><input id="groupInput" /><input id="wishlistInput" />
            <button id="addBtn"></button><ul id="nameList"></ul>
            <button id="shuffleBtn"></button><button id="resetBtn" class="hidden"></button>
            <div id="resultsSection" class="hidden"></div><div id="resultsList"></div><p id="errorMsg"></p>`;
    });
    afterEach(() => localStorage.clear());

    const store = () => ({ load: () => [], save() { }, clear() { } });
    const make = music => {
        const sound = new SoundService(() => null);
        return new UIManager(new GiftExchangeService(), new AnimationService(sound), store(), undefined, sound, undefined, undefined, music);
    };

    test('music starts on the first click or key press (browsers block autoplay)', () => {
        const music = { start: jest.fn(), setTheme: jest.fn(), setEnabled: jest.fn(), isEnabled: () => true };
        make(music);
        expect(music.start).not.toHaveBeenCalled();
        document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        expect(music.start).toHaveBeenCalledTimes(1);
        document.body.dispatchEvent(new Event('keydown', { bubbles: true }));
        expect(music.start).toHaveBeenCalledTimes(1);
    });

    test('follows the theme picker', () => {
        const music = { start: jest.fn(), setTheme: jest.fn(), setEnabled: jest.fn(), isEnabled: () => true };
        make(music);
        expect(music.setTheme).toHaveBeenLastCalledWith('christmas');
        const sel = document.getElementById('themeSelect');
        sel.value = 'hanukkah';
        sel.dispatchEvent(new Event('change'));
        expect(music.setTheme).toHaveBeenLastCalledWith('hanukkah');
    });

    test('clicking the music button first does not start the music (it turns it off)', () => {
        const music = new MusicService(fakeAudio().factory);
        const start = jest.spyOn(music, 'start');
        make(music);
        const btn = document.getElementById('musicToggle');
        btn.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        btn.click();
        expect(start).not.toHaveBeenCalled();
        expect(music.isEnabled()).toBe(false);
    });

    test('turning music back on starts it', () => {
        localStorage.setItem('giftExchange.music', 'off');
        const music = new MusicService(fakeAudio().factory);
        const start = jest.spyOn(music, 'start');
        make(music);
        document.getElementById('musicToggle').click();
        expect(music.isEnabled()).toBe(true);
        expect(start).toHaveBeenCalled();
        expect(localStorage.getItem('giftExchange.music')).toBe('on');
    });

    test('toggle button turns music off and on, and remembers it', () => {
        const music = new MusicService(fakeAudio().factory);
        make(music);
        const btn = document.getElementById('musicToggle');
        expect(btn.getAttribute('aria-pressed')).toBe('true');
        btn.click();
        expect(music.isEnabled()).toBe(false);
        expect(btn.getAttribute('aria-pressed')).toBe('false');
        expect(localStorage.getItem('giftExchange.music')).toBe('off');

        const music2 = new MusicService(fakeAudio().factory);
        make(music2);
        expect(music2.isEnabled()).toBe(false);
    });

    test('the piece picked is played, remembered, and picked again next time', () => {
        const { factory, made } = fakeAudio();
        const music = new MusicService(factory);
        make(music);
        document.getElementById('musicPick').click();
        document.querySelector('#musicMenu [data-choice="silent-night-2"]').click();
        expect(made[made.length - 1].src).toBe('assets/music-silent-night-2.mp3');
        expect(localStorage.getItem('giftExchange.musicTrack')).toBe('silent-night-2');

        const music2 = new MusicService(fakeAudio().factory);
        make(music2);
        expect(music2.getChoice()).toBe('silent-night-2');
    });

    test('picking a piece while the music is off turns it on', () => {
        localStorage.setItem('giftExchange.music', 'off');
        const music = new MusicService(fakeAudio().factory);
        make(music);
        document.getElementById('musicPick').click();
        document.querySelector('#musicMenu [data-choice="all"]').click();
        expect(music.isEnabled()).toBe(true);
        expect(localStorage.getItem('giftExchange.music')).toBe('on');
        expect(document.getElementById('musicToggle').getAttribute('aria-pressed')).toBe('true');
    });

    test('opening the music menu is not the first interaction that starts the calm music', () => {
        const music = new MusicService(fakeAudio().factory);
        const start = jest.spyOn(music, 'start');
        make(music);
        const btn = document.getElementById('musicPick');
        btn.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        btn.click();
        expect(start).not.toHaveBeenCalled();
    });

    test('a saved pick that is no longer offered falls back to our pick', () => {
        localStorage.setItem('giftExchange.musicTrack', 'a-piece-since-removed');
        const music = new MusicService(fakeAudio().factory);
        make(music);
        expect(music.getChoice()).toBe('auto');
    });
});

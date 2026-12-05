// --- Countdown to Hanukkah ---
//
// The Hanukkah theme's own countdown: a full-screen menorah on a windowsill at night.
//   HanukkahCalendar  pure date maths: when Hanukkah falls (the Hebrew calendar, worked out,
//                     not looked up), which night it is, the time to the next candle, and the
//                     words for it.
//   HanukkahScene     draws one canvas: the rendered picture for tonight (assets/hanukkah-0.webp
//                     with no candles .. hanukkah-8.webp with all eight) and the living flames.
//   HanukkahUI        the screen: flip clock (FlipClock, from countdown.js), the night and its
//                     verse, music switch, copy-link, full screen, keeping the display awake.
// Opened by #hanukkahBtn (shown in the Hanukkah theme) or a link ending in #hanukkah.
// Previews: #hanukkah=night3 (any night 1-8), #hanukkah=finale (20 seconds before the first
// candle). Loaded after countdown.js; wired in script.js. Stores nothing.

const HANUKKAH_ORDINALS = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
const HANUKKAH_NUMBERS = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'];

// For each night, a verse of that day's Torah reading in synagogue, in the Jewish Publication
// Society translation of 1917 (Hebrew verse numbers). The readings for Hanukkah are Numbers 7:
// the princes of the twelve tribes bringing their offerings for the dedication (chanukat) of the
// altar, one prince on each day; so the first night has the LORD's word that sets them each on his
// day, nights two to seven the verse that opens that day's offering (it runs on into the list of
// what he gave, hence the ellipsis), and the eighth night the lighting of the lamps with which the
// eighth day's reading closes (8:2). While we wait: the pure olive oil, a lamp to burn continually.
// Each also links to Faith Through Time (the owner's Bible site, as the Advent doors do): `reading`
// is the passage the verse stands in, opened in its chapter with those verses marked and the study
// panel on the verse shown; `deeper` is [kind, slug, words] of up to two pages there (the day's
// prince, Aaron, the tabernacle, the Maccabees' rededication of the Temple on 25 Kislev that the
// festival remembers), slugs from that site's own dataset.
const HANUKKAH_VERSES = [
    { text: 'And thou shalt command the children of Israel, that they bring unto thee pure olive oil beaten for the light, to cause a lamp to burn continually.', ref: 'Exodus 27:20',
      reading: 'Exodus 27:20–21', deeper: [['event', 'rededication-of-the-temple', 'The rededication of the Temple, on the timeline'], ['person', 'judas-maccabeus', 'Judas Maccabeus']] },
    { text: 'And the LORD said unto Moses: ‘They shall present their offering each prince on his day, for the dedication of the altar.’', ref: 'Numbers 7:11',
      reading: 'Numbers 7:1–17', deeper: [['event', 'tabernacle-completed', 'The tabernacle and its altar, on the timeline'], ['person', 'nahshon', 'Nahshon, the prince who gave first']] },
    { text: 'On the second day Nethanel the son of Zuar, prince of Issachar, did offer …', ref: 'Numbers 7:18',
      reading: 'Numbers 7:18–23', deeper: [['person', 'nethaneel-son-of-zuar', 'Nethanel, prince of Issachar'], ['event', 'rededication-of-the-temple', 'The rededication of the Temple, on the timeline']] },
    { text: 'On the third day Eliab the son of Helon, prince of the children of Zebulun …', ref: 'Numbers 7:24',
      reading: 'Numbers 7:24–29', deeper: [['person', 'eliab-son-of-helon', 'Eliab, prince of Zebulun'], ['event', 'rededication-of-the-temple', 'The rededication of the Temple, on the timeline']] },
    { text: 'On the fourth day Elizur the son of Shedeur, prince of the children of Reuben …', ref: 'Numbers 7:30',
      reading: 'Numbers 7:30–35', deeper: [['person', 'elizur-son-of-shedeur', 'Elizur, prince of Reuben'], ['event', 'rededication-of-the-temple', 'The rededication of the Temple, on the timeline']] },
    { text: 'On the fifth day Shelumiel the son of Zurishaddai, prince of the children of Simeon …', ref: 'Numbers 7:36',
      reading: 'Numbers 7:36–41', deeper: [['person', 'shelumiel-son-of-zurishaddai', 'Shelumiel, prince of Simeon'], ['event', 'rededication-of-the-temple', 'The rededication of the Temple, on the timeline']] },
    { text: 'On the sixth day Eliasaph the son of Deuel, prince of the children of Gad …', ref: 'Numbers 7:42',
      reading: 'Numbers 7:42–47', deeper: [['person', 'eliasaph-son-of-deuel', 'Eliasaph, prince of Gad'], ['event', 'rededication-of-the-temple', 'The rededication of the Temple, on the timeline']] },
    { text: 'On the seventh day Elishama the son of Ammihud, prince of the children of Ephraim …', ref: 'Numbers 7:48',
      reading: 'Numbers 7:48–53', deeper: [['person', 'elishama-son-of-ammihud', 'Elishama, prince of Ephraim'], ['event', 'rededication-of-the-temple', 'The rededication of the Temple, on the timeline']] },
    { text: 'Speak unto Aaron, and say unto him: When thou lightest the lamps, the seven lamps shall give light in front of the candlestick.', ref: 'Numbers 8:2',
      reading: 'Numbers 8:1–4', deeper: [['person', 'aaron', 'Aaron, who lit the lamps'], ['event', 'rededication-of-the-temple', 'The rededication of the Temple, on the timeline']] },
];

class HanukkahCalendar {
    // Candles are lit at nightfall, which depends on where you are; this page does not know
    // (and does not ask), so it counts to five in the afternoon, local time.
    static get LIGHTING_HOUR() {
        return 17;
    }

    // Days from the start of the Hebrew calendar to the new year of Hebrew year `y` (the
    // standard arithmetic: 19-year cycle of months, then the rules that postpone the new year).
    static hebrewNewYear(y) {
        const elapsed = year => {
            const months = Math.floor((235 * year - 234) / 19);
            const parts = 12084 + 13753 * months;
            let days = 29 * months + Math.floor(parts / 25920);
            if ((3 * (days + 1)) % 7 < 3) days += 1;
            return days;
        };
        const [before, here, after] = [elapsed(y - 1), elapsed(y), elapsed(y + 1)];
        const delay = after - here === 356 ? 2 : here - before === 382 ? 1 : 0;
        return here + delay;
    }

    // The first day of Hanukkah (25 Kislev) that falls in the autumn or winter beginning in
    // the given civil year, as { year, month (0-11), day }.
    static firstDay(year) {
        const hebrewYear = year + 3761;
        const newYear = HanukkahCalendar.hebrewNewYear(hebrewYear);
        const length = HanukkahCalendar.hebrewNewYear(hebrewYear + 1) - newYear;
        const cheshvan = length % 10 === 5 ? 30 : 29;            // a "full" year has a long Cheshvan
        // 1 Tishrei of Hebrew year 1 is day -1373427 counting 1 January of year 1 as day 1;
        // 1 January 1970 is day 719163.
        const fixed = -1373427 + newYear + 30 + cheshvan + 24;
        const date = new Date(Date.UTC(1970, 0, 1 + fixed - 719163));
        return { year: date.getUTCFullYear(), month: date.getUTCMonth(), day: date.getUTCDate() };
    }

    // When candle `night` (1-8) of that year's Hanukkah is lit: the evening before the first
    // day, and each evening after. Night 9 is the evening the festival ends.
    static lighting(year, night = 1) {
        const first = HanukkahCalendar.firstDay(year);
        return new Date(first.year, first.month, first.day - 1 + (night - 1), HanukkahCalendar.LIGHTING_HOUR);
    }

    // The year of the Hanukkah that is on now, or else the next one. (It can run into January.)
    static festivalYear(now) {
        const year = now.getFullYear();
        if (now < HanukkahCalendar.lighting(year - 1, 9)) return year - 1;
        return now < HanukkahCalendar.lighting(year, 9) ? year : year + 1;
    }

    // Where things stand: night (0 before the first candle, else 1-8), target (when the next
    // candle is lit; null on the eighth night), next (which candle that is), the time left
    // (days, hours, minutes, seconds, totalSeconds) and sleeps (nights until the target's date).
    static at(now) {
        const year = HanukkahCalendar.festivalYear(now);
        let night = 0;
        for (let k = 1; k <= 8; k++) if (now >= HanukkahCalendar.lighting(year, k)) night = k;
        const target = night < 8 ? HanukkahCalendar.lighting(year, night + 1) : null;
        const totalSeconds = target ? Math.max(0, Math.ceil((target.getTime() - now.getTime()) / 1000)) : 0;
        const midnight = date => new Date(date.getFullYear(), date.getMonth(), date.getDate());
        return {
            year, night, target,
            next: night < 8 ? night + 1 : null,
            ends: HanukkahCalendar.lighting(year, 9),
            totalSeconds,
            days: Math.floor(totalSeconds / 86400),
            hours: Math.floor(totalSeconds / 3600) % 24,
            minutes: Math.floor(totalSeconds / 60) % 60,
            seconds: totalSeconds % 60,
            sleeps: target ? Math.round((midnight(target) - midnight(now)) / 86400000) : 0,
        };
    }

    static verse(state) {
        return HANUKKAH_VERSES[state.night];
    }

    // Where the night's verse leads on Faith Through Time: its passage, opened in the chapter
    // (the same reader links as the Advent doors, from countdown.js), and the pages further.
    static links(state) {
        const verse = HanukkahCalendar.verse(state);
        const base = ChristmasCountdown.FAITH_THROUGH_TIME;
        return {
            reading: { href: ChristmasCountdown.readingLink(verse.reading, verse.ref), text: verse.reading },
            deeper: verse.deeper.map(([kind, slug, text]) => ({ kind, text, href: `${base}#/${kind}/${slug}` })),
        };
    }

    // "5 nights until the first candle" / "The third night of Hanukkah"
    static line(state) {
        if (state.night > 0) return `The ${HANUKKAH_ORDINALS[state.night]} night of Hanukkah`;
        if (state.sleeps <= 0) return 'The first candle is lit tonight';
        if (state.sleeps === 1) return 'The first candle is lit tomorrow night';
        return `${state.sleeps} nights until the first candle`;
    }

    // Under the line: the date it begins, or how many candles are burning.
    static detail(state) {
        if (state.night === 0) {
            const day = state.target.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
            return `${day} · at sundown`;
        }
        if (state.night === 8) return 'All eight candles and the shamash';
        return `${HANUKKAH_NUMBERS[state.night]} ${state.night === 1 ? 'candle' : 'candles'} and the shamash`;
    }

    // Over the clock during the festival: what it is counting to.
    static caption(state) {
        return state.night > 0 && state.next ? `The ${HANUKKAH_ORDINALS[state.next]} candle is lit in` : '';
    }

    // For screen readers.
    static spoken(state) {
        if (!state.target) return 'The eighth night of Hanukkah';
        const what = state.night === 0 ? 'the first candle of Hanukkah' : `the ${HANUKKAH_ORDINALS[state.next]} candle`;
        return `${state.days} days, ${state.hours} hours, ${state.minutes} minutes until ${what}`;
    }

    // The words for the button on the page: [headline, small line].
    static teaser(state) {
        if (state.night > 0) return [HanukkahCalendar.line(state), HanukkahCalendar.detail(state)];
        const two = n => String(n).padStart(2, '0');
        const clock = `${state.days}d ${two(state.hours)}h ${two(state.minutes)}m ${two(state.seconds)}s`;
        if (state.sleeps <= 0) return ['Hanukkah begins tonight', clock];
        return [`${state.sleeps} ${state.sleeps === 1 ? 'night' : 'nights'} until Hanukkah`, clock];
    }
}

// --- The picture ---

// Where things are in the rendered picture, as fractions of its width and height (printed by
// art/hanukkah.py into art/build/hanukkah.json): the tip of each wick, the shamash first and
// then the candles from the viewer's right to left, the order they are set in. (The tip of each wick.)
const HANUKKAH_ART = {
    aspect: 16 / 9,
    src: night => `assets/hanukkah-${night}.webp`,
    flames: [[0.5, 0.3967], [0.6542, 0.4961], [0.6157, 0.4961], [0.5771, 0.4961], [0.5386, 0.4961],
        [0.4614, 0.4961], [0.4229, 0.4961], [0.3843, 0.4961], [0.3458, 0.4961]],
    foot: [0.5, 0.88],          // the menorah's foot: the picture breathes in and out about it
    fits: 2.5,                  // on a narrow screen the picture is at most this many screens wide
};

class HanukkahScene {
    constructor(canvas) {
        this.canvas = canvas || null;
        this.b = HanukkahScene.context(canvas);
        this.w = 0;
        this.h = 0;
        this.night = 0;
        this.drift = true;         // a very slow move in and out, and flames that waver
        this.pictures = {};        // night -> loaded picture (null while it is on its way)
        this.shown = null;         // the night whose picture is on the screen
        this.fadeFrom = null;      // the night it is fading from
        this.fadeAt = 0;
        this.lastT = 0;
        this.onReady = null;       // called when a picture arrives, so a still scene can repaint
    }

    static context(canvas) {
        try {
            return canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
        } catch (_) {
            return null;
        }
    }

    ready() {
        return Boolean(this.b && this.w > 0 && this.h > 0);
    }

    // Which night to show (0-8); fetches its picture if it has not been shown before.
    setNight(night) {
        this.night = Math.max(0, Math.min(8, Math.round(night) || 0));
        if (this.night in this.pictures) {
            this.arrive(this.night);
            return;
        }
        this.pictures[this.night] = null;
        if (!this.b || typeof Image === 'undefined') return;
        const wanted = this.night;
        const img = new Image();
        img.onload = () => {
            this.pictures[wanted] = img;
            this.arrive(wanted);
            if (this.onReady) this.onReady();
        };
        img.src = HANUKKAH_ART.src(wanted);
    }

    // A picture is ready: if it is tonight's, the screen fades over to it.
    arrive(night) {
        if (night !== this.night || !this.pictures[night] || this.shown === night) return;
        this.fadeFrom = this.shown;
        this.shown = night;
        this.fadeAt = this.lastT;
    }

    // How many flames are burning: the shamash and one candle for each night.
    static flamesLit(night) {
        return night > 0 ? night + 1 : 0;
    }

    // Where the picture is drawn. It stands on the bottom of the screen, centred, as tall as
    // the screen — except on a narrow screen, where that would show only a slice of it: there
    // it is kept small enough for the whole menorah to be seen, and the wall above is left dark.
    static place(w, h) {
        const dw = Math.min(h * HANUKKAH_ART.aspect, w * HANUKKAH_ART.fits);
        const dh = dw / HANUKKAH_ART.aspect;
        const x = (w - dw) / 2;
        const y = h - dh;
        return {
            x, y, dw, dh,
            flames: HANUKKAH_ART.flames.map(([fx, fy]) => ({ x: x + fx * dw, y: y + fy * dh })),
            foot: { x: x + HANUKKAH_ART.foot[0] * dw, y: y + HANUKKAH_ART.foot[1] * dh },
        };
    }

    resize(width, height, pixelRatio) {
        if (!this.b) return;
        const dpr = Math.min(2, Math.max(1, pixelRatio || 1));
        this.w = Math.max(1, Math.round(width));
        this.h = Math.max(1, Math.round(height));
        this.canvas.width = Math.round(this.w * dpr);
        this.canvas.height = Math.round(this.h * dpr);
        this.b.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.at = HanukkahScene.place(this.w, this.h);
    }

    draw(t) {
        if (!this.ready()) return;
        this.lastT = t;
        const { b, w, h } = this;
        const at = this.at = HanukkahScene.place(w, h);
        b.globalAlpha = 1;
        b.globalCompositeOperation = 'source-over';
        b.fillStyle = '#04060d';
        b.fillRect(0, 0, w, h);

        const zoom = this.drift ? 1.005 + 0.02 * (0.5 - 0.5 * Math.cos((t * 2 * Math.PI) / 90)) : 1;
        b.save();
        b.translate(at.foot.x, at.foot.y);
        b.scale(zoom, zoom);
        b.translate(-at.foot.x, -at.foot.y);
        const lay = (night, alpha) => {
            const img = night === null ? null : this.pictures[night];
            if (!img || alpha <= 0) return;
            b.globalAlpha = alpha;
            b.drawImage(img, at.x, at.y, at.dw, at.dh);
        };
        // One night gives way to the next over a few seconds.
        const fade = this.drift ? Math.max(0, Math.min(1, (t - this.fadeAt) / 3)) : 1;
        if (fade < 1) lay(this.fadeFrom, 1);
        lay(this.shown, this.fadeFrom === null && this.drift ? Math.max(fade, 0.001) : fade);
        b.globalAlpha = 1;
        if (this.shown !== null) this.drawFlames(b, t, at, HanukkahScene.flamesLit(this.shown), fade);
        b.restore();
    }

    // The flames. The picture has candles and wicks but no flame of its own: each is drawn
    // here, alive, as a candle flame really looks — a blue cup about the wick, a dim hollow
    // just above it, a long pale-gold body brightest at its heart, an amber tip that thins away
    // to nothing, and a soft glow on the air around. Each sways and breathes in its own time:
    // slowly and slightly, never a sudden movement (owner's wish, 2026-11-29).
    drawFlames(b, t, at, count, strength) {
        const s = at.dw * 0.0029;                   // half the flame's width at its widest
        b.save();
        for (let i = 0; i < count; i++) {
            const { x, y } = at.flames[i];          // the tip of the wick
            paintFlame(b, x, y, s, t, i * 2.39, strength, !this.drift);   // (from countdown.js; each in its own time)
        }
        b.restore();
    }
}

// --- The screen ---

class HanukkahUI {
    // options: root (the #hanukkahScreen element), openers (buttons that open it and carry the
    // "N nights until Hanukkah" teaser), sound (the app's SoundService), now (() => Date),
    // onOpen, onShare, music ({ isOn(), toggle() }: the page's own music and its switch),
    // view (window; injected in tests).
    constructor(options) {
        this.root = options.root;
        this.openers = options.openers || [];
        this.sound = options.sound || null;
        this.now = options.now || (() => new Date());
        this.onOpen = options.onOpen || (() => { });
        this.onShare = options.onShare || (() => { });
        this.music = options.music || null;
        this.view = options.view || (typeof window !== 'undefined' ? window : null);
        this.state = null;
        this.lastKey = '';
        this.timer = null;
        this.frame = null;
        this.idleTimer = null;
        this.wakeLock = null;
        this.returnFocus = null;

        const find = id => this.root.querySelector(`#${id}`);
        this.eyebrow = find('hanukkahEyebrow');
        this.title = find('hanukkahTitle');
        this.caption = find('hanukkahCaption');
        this.clockEl = find('hanukkahClock');
        this.line = find('hanukkahLine');
        this.detail = find('hanukkahDetail');
        this.verse = find('hanukkahVerse');
        this.deeper = find('hanukkahDeeper');
        this.shownVerse = null;
        this.closeBtn = find('hanukkahClose');
        this.fullBtn = find('hanukkahFullscreen');
        this.musicBtn = find('hanukkahMusic');
        this.shareBtn = find('hanukkahShare');
        this.clock = new FlipClock(this.clockEl);
        this.scene = new HanukkahScene(find('hanukkahSky'));
        this.scene.onReady = () => { if (this.isOpen() && this.stillScene()) this.scene.draw(30); };
        this.scene.drift = !this.stillScene();

        this.openers.forEach(btn => btn.addEventListener('click', () => this.open()));
        if (this.closeBtn) this.closeBtn.addEventListener('click', () => this.close());
        if (this.fullBtn) this.fullBtn.addEventListener('click', () => this.toggleFullscreen());
        if (this.musicBtn) this.musicBtn.addEventListener('click', () => this.toggleMusic());
        if (this.shareBtn) this.shareBtn.addEventListener('click', () => this.share());
        this.root.addEventListener('keydown', e => {
            if (e.key === 'Escape') this.close();
            if (e.key === 'f' || e.key === 'F') this.toggleFullscreen();
        });
        ['pointermove', 'pointerdown', 'keydown'].forEach(type => this.root.addEventListener(type, () => this.wake()));
        if (this.view) {
            this.view.addEventListener('resize', () => this.fit());
            this.view.addEventListener('hashchange', () => this.followHash());
        }

        this.updateTeaser();
        if (this.view) this.view.setInterval(() => this.updateTeaser(), 1000);
        this.renderMusic();
        this.followHash();
    }

    // The real clock — or a preview clock:
    //   #hanukkah=night3   shows the screen as it will be on that night (1-8), early in the evening
    //   #hanukkah=finale   starts 20 seconds before the first candle
    static clockFor(hash, realNow = () => new Date()) {
        const text = String(hash || '');
        const started = realNow();
        const year = HanukkahCalendar.at(started).year;
        const night = /^#hanukkah=night-?([1-8])\b/i.exec(text);
        let then = null;
        if (/^#hanukkah=finale\b/i.test(text)) {
            // The first candle still to come (this year's may already be burning).
            const first = HanukkahCalendar.lighting(year, 1);
            then = (started < first ? first : HanukkahCalendar.lighting(year + 1, 1)).getTime() - 20000;
        } else if (night) {
            then = HanukkahCalendar.lighting(year, Number(night[1])).getTime() + 90 * 60000;
        } else {
            return realNow;
        }
        const offset = then - started.getTime();
        return () => new Date(realNow().getTime() + offset);
    }

    // A link ending in #hanukkah opens straight onto this screen.
    followHash() {
        const hash = this.view && this.view.location ? this.view.location.hash : '';
        if (/^#hanukkah\b/.test(hash) && !this.isOpen()) this.open();
    }

    isOpen() {
        return !this.root.classList.contains('hidden');
    }

    open() {
        if (this.isOpen()) return;
        this.returnFocus = document.activeElement;
        this.root.classList.remove('hidden');
        document.body.classList.add('countdown-open');
        this.setHash(true);
        this.lastKey = '';
        this.tick(true);
        this.fit();
        if (this.view) {
            this.timer = this.view.setInterval(() => this.tick(false), 200);
            this.startScene();
        }
        this.keepAwake(true);
        this.wake();
        if (this.closeBtn) this.closeBtn.focus();
        if (this.sound) this.sound.play('chime');
        this.renderMusic();
        this.onOpen();
    }

    close() {
        if (!this.isOpen()) return;
        this.root.classList.add('hidden');
        document.body.classList.remove('countdown-open');
        this.setHash(false);
        if (this.view) {
            this.view.clearInterval(this.timer);
            this.view.clearTimeout(this.idleTimer);
            if (this.frame !== null && this.view.cancelAnimationFrame) this.view.cancelAnimationFrame(this.frame);
        }
        this.timer = null;
        this.frame = null;
        this.keepAwake(false);
        if (document.fullscreenElement && document.exitFullscreen) {
            Promise.resolve(document.exitFullscreen()).catch(() => { });
        }
        if (this.returnFocus && typeof this.returnFocus.focus === 'function') this.returnFocus.focus();
        this.updateTeaser();
    }

    setHash(on) {
        try {
            const { history, location } = this.view;
            if (on && !/^#hanukkah\b/.test(location.hash)) history.replaceState(null, '', '#hanukkah');
            if (!on && /^#hanukkah\b/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
        } catch (_) { }
    }

    // The ♪ button is the page's own music switch: the same music plays on this screen.
    toggleMusic() {
        if (!this.music) return;
        this.music.toggle();
        this.renderMusic();
    }

    renderMusic() {
        if (!this.musicBtn) return;
        const on = Boolean(this.music && this.music.isOn());
        this.musicBtn.hidden = !this.music;
        this.musicBtn.setAttribute('aria-pressed', String(on));
        this.musicBtn.setAttribute('aria-label', on ? 'Music playing — click to turn it off' : 'Music off — click to turn it on');
        this.musicBtn.title = on ? 'Music on' : 'Music off';
        this.musicBtn.classList.toggle('muted', !on);
    }

    // Copies a link that opens straight onto this screen.
    share() {
        if (!this.view || !this.shareBtn) return;
        const { location } = this.view;
        const url = `${location.origin}${location.pathname}#hanukkah`;
        const done = ok => {
            this.shareBtn.classList.toggle('copied', ok);
            this.shareBtn.title = ok ? 'Link copied' : 'Could not copy the link';
            this.shareBtn.setAttribute('aria-label', ok ? 'Link copied' : 'Could not copy the link');
            this.view.setTimeout(() => {
                this.shareBtn.classList.remove('copied');
                this.shareBtn.title = 'Copy link';
                this.shareBtn.setAttribute('aria-label', 'Copy a link to this countdown');
            }, 2500);
        };
        try {
            this.view.navigator.clipboard.writeText(url).then(() => done(true), () => done(false));
            this.onShare();
        } catch (_) {
            done(false);
        }
    }

    // Controls and the mouse pointer fade away after a few still seconds.
    wake() {
        this.root.classList.remove('idle');
        if (!this.view) return;
        this.view.clearTimeout(this.idleTimer);
        this.idleTimer = this.view.setTimeout(() => this.root.classList.add('idle'), 3500);
    }

    // Stops a TV or tablet from dimming while the screen is showing, where supported.
    keepAwake(on) {
        try {
            const nav = this.view && this.view.navigator;
            if (on && nav && nav.wakeLock) {
                nav.wakeLock.request('screen').then(lock => { this.wakeLock = lock; }).catch(() => { });
            } else if (!on && this.wakeLock) {
                this.wakeLock.release().catch(() => { });
                this.wakeLock = null;
            }
        } catch (_) { }
    }

    toggleFullscreen() {
        try {
            if (document.fullscreenElement) {
                Promise.resolve(document.exitFullscreen()).catch(() => { });
            } else if (this.root.requestFullscreen) {
                Promise.resolve(this.root.requestFullscreen()).catch(() => { });
            }
        } catch (_) { }
    }

    fit() {
        if (!this.isOpen() || !this.view) return;
        const box = this.root.getBoundingClientRect();
        this.scene.resize(box.width, box.height, this.view.devicePixelRatio);
        if (this.stillScene()) this.scene.draw(30);
    }

    stillScene() {
        try {
            return Boolean(this.view.matchMedia && this.view.matchMedia('(prefers-reduced-motion: reduce)').matches);
        } catch (_) {
            return false;
        }
    }

    startScene() {
        if (!this.view.requestAnimationFrame || this.stillScene()) return;
        const start = this.view.performance ? this.view.performance.now() : 0;
        const loop = ms => {
            if (!this.isOpen()) return;
            this.scene.draw((ms - start) / 1000);
            this.frame = this.view.requestAnimationFrame(loop);
        };
        this.frame = this.view.requestAnimationFrame(loop);
    }

    // Called five times a second; only does work when the second changes.
    tick(first) {
        const state = HanukkahCalendar.at(this.now());
        const key = `${state.year}/${state.night}/${state.totalSeconds}`;
        if (key === this.lastKey) return;
        const previous = this.state;
        this.lastKey = key;
        this.state = state;
        this.render(state);
        if (first || !this.sound || !previous) return;
        if (state.night !== previous.night && state.night > 0) {
            this.sound.play(state.night === 1 ? 'bells' : 'chime');     // a candle has just been lit
        } else if (state.target && state.totalSeconds <= 10) {
            this.sound.play('tick');
        }
    }

    render(state) {
        const festival = state.night > 0;
        this.root.classList.toggle('is-festival', festival);
        this.root.classList.toggle('is-eighth', state.night === 8);
        this.root.classList.toggle('final-minute', Boolean(state.target) && state.totalSeconds <= 60);
        this.scene.setNight(state.night);
        if (this.stillScene() && this.isOpen()) this.scene.draw(30);

        const set = (node, text) => { if (node && node.textContent !== text) node.textContent = text; };
        set(this.eyebrow, festival ? 'The Festival of Lights' : 'Counting down to Hanukkah');
        set(this.title, festival ? 'Happy Hanukkah' : 'Hanukkah is coming');
        set(this.caption, HanukkahCalendar.caption(state));
        set(this.line, HanukkahCalendar.line(state));
        set(this.detail, HanukkahCalendar.detail(state));
        this.showVerse(state);
        if (this.clockEl) this.clockEl.setAttribute('aria-label', HanukkahCalendar.spoken(state));
        if (!state.target) return;

        const two = n => String(n).padStart(2, '0');
        this.clock.set('days', String(state.days), state.days === 1 ? 'day' : 'days');
        // During the festival the days are not shown (the next candle is at most a day away),
        // so the hours carry the whole of it: "24 00 00" at the moment a candle is lit.
        const hours = festival ? state.days * 24 + state.hours : state.hours;
        this.clock.set('hours', two(hours), hours === 1 ? 'hour' : 'hours');
        this.clock.set('minutes', two(state.minutes), state.minutes === 1 ? 'minute' : 'minutes');
        this.clock.set('seconds', two(state.seconds), state.seconds === 1 ? 'second' : 'seconds');
    }

    // The night's verse, its reference a link to the passage on Faith Through Time, and under it
    // the pages there that go further. Built only when the night changes.
    showVerse(state) {
        const verse = HanukkahCalendar.verse(state);
        if (!this.verse || this.shownVerse === verse) return;
        this.shownVerse = verse;
        const doc = this.verse.ownerDocument;
        const links = HanukkahCalendar.links(state);
        const away = (href, text, title) => {
            const a = doc.createElement('a');
            a.href = href;
            a.target = '_blank';
            a.rel = 'noopener';
            a.textContent = text;
            if (title) a.title = title;
            return a;
        };
        this.verse.replaceChildren(`“${verse.text}” — `,
            away(links.reading.href, verse.ref, `Read ${links.reading.text} on Faith Through Time, with cross-references`));
        if (!this.deeper) return;
        this.deeper.replaceChildren();
        this.deeper.hidden = links.deeper.length === 0;
        if (this.deeper.hidden) return;
        this.deeper.append('Go deeper on Faith Through Time: ');
        links.deeper.forEach((link, i) => {
            if (i) this.deeper.append(' · ');
            this.deeper.append(away(link.href, link.text));
        });
    }

    // The words on the button that opens the screen, once a second.
    updateTeaser() {
        if (this.isOpen()) return;
        const [text, small] = HanukkahCalendar.teaser(HanukkahCalendar.at(this.now()));
        this.openers.forEach(btn => {
            const slot = btn.querySelector('.countdown-btn-text');
            if (slot && slot.textContent !== text) slot.textContent = text;
            const time = btn.querySelector('.countdown-btn-clock');
            if (time && time.textContent !== small) time.textContent = small;
        });
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { HanukkahCalendar, HanukkahScene, HanukkahUI, HANUKKAH_ART, HANUKKAH_VERSES };
}

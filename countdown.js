// Countdown to Christmas — the night of the Nativity, with a flip clock.
//
//   ChristmasCountdown  pure date maths (no browser APIs; held to the domain rules)
//                       and the Advent story: which verse is read today, where the shepherds
//                       and the Magi are, how bright the star is
//   CountdownScene      the night: a starry sky and the Star of Bethlehem, drawn live, over a
//                       rendered picture of Bethlehem — an animal shelter of stone and timber
//                       with Mary, Joseph and the child in a stone manger, and the village and
//                       Judean hills behind. The shepherds and the Magi's caravan are separate
//                       patches laid over it, so they can move as Christmas comes nearer.
//                       Sparks from the watch fire, valley mist, the host of angels as light.
//                       No snow falls here.
//   CarolPlayer         "Silent Night", played softly on the app's own bells
//   CountdownUI         the screen itself: flip clock, final-ten countdown, Christmas Day,
//                       open/close, full screen, music, link to share, keeping the display awake.
//
// Loaded after script.js, which wires it up (it shares the app's SoundService).

// --- Date maths ---

class ChristmasCountdown {
    // Where `now` stands relative to Christmas Day in the viewer's own time zone.
    // All of 25 December counts as Christmas; from the 26th the count is to next year's.
    static at(now) {
        const year = now.getFullYear();
        const isChristmas = now.getMonth() === 11 && now.getDate() === 25;
        const passed = now.getMonth() === 11 && now.getDate() > 25;
        const targetYear = passed ? year + 1 : year;
        const target = new Date(targetYear, 11, 25, 0, 0, 0, 0);
        if (isChristmas) {
            return { christmas: true, year, target, totalSeconds: 0, days: 0, hours: 0, minutes: 0, seconds: 0, sleeps: 0 };
        }
        const totalSeconds = Math.max(1, Math.ceil((target.getTime() - now.getTime()) / 1000));
        // Nights left: whole calendar days, so daylight-saving shifts cannot miscount.
        const sleeps = Math.round(
            (Date.UTC(targetYear, 11, 25) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000
        );
        return {
            christmas: false,
            year: targetYear,
            target,
            totalSeconds,
            days: Math.floor(totalSeconds / 86400),
            hours: Math.floor((totalSeconds % 86400) / 3600),
            minutes: Math.floor((totalSeconds % 3600) / 60),
            seconds: totalSeconds % 60,
            sleeps,
        };
    }

    // How hard it is snowing on the gift picker, 0 (a light fall, 30 days or more away) to 1
    // (Christmas Eve night and Christmas Day). It rises a little every second of the last 30 days.
    static snowLevel(state) {
        if (state.christmas) return 1;
        const span = 30 * 86400;
        return 1 - Math.min(state.totalSeconds, span) / span;
    }

    // "27 sleeps to go" — the line under the clock, and the button on the main page.
    static sleepsLine(state) {
        if (state.christmas) return 'Merry Christmas!';
        if (state.sleeps <= 0) return 'Christmas is tonight';
        if (state.sleeps === 1) return 'Just 1 sleep to go — it’s Christmas Eve';
        return `${state.sleeps} sleeps to go`;
    }

    // The Christmas story as it unfolds through December, for the date on `now`'s own calendar:
    //   verse      what is read under the picture today ({ text, ref }). From 1 December a new
    //              one each day: four of promise, then Luke 2:1-20, ending on Christmas Eve.
    //   shepherds  'field' (keeping watch by their fire), 'road' (the day they say "Let us now
    //              go even unto Bethlehem") or 'manger' (from the day they find the child)
    //   magi       null, or how near the caravan has come: 'far', 'mid', 'near'. They are still
    //              on the road at Christmas; they are seen until Epiphany, 6 January.
    //   host       true on the days the angel and the heavenly host appear to the shepherds
    //   star       0..1, how bright the star has grown (it grows through the last 30 days)
    static story(now) {
        const month = now.getMonth();
        const day = now.getDate();
        const state = ChristmasCountdown.at(now);
        const story = {
            verse: ChristmasCountdown.VERSES[0],
            shepherds: 'field',
            magi: null,
            host: false,
            star: ChristmasCountdown.snowLevel(state),
        };
        if (month === 0 && day <= 6) {
            return { ...story, shepherds: 'manger', magi: 'near', star: 1 };
        }
        if (month !== 11) return story;
        if (day >= 25) {
            return { ...story, verse: ChristmasCountdown.CHRISTMAS_VERSE, shepherds: 'manger', magi: 'near', star: 1 };
        }
        story.verse = ChristmasCountdown.VERSES[day];
        story.shepherds = day <= 18 ? 'field' : day === 19 ? 'road' : 'manger';
        story.magi = day <= 11 ? 'far' : day <= 20 ? 'mid' : 'near';
        story.host = day >= 13 && day <= 18;
        return story;
    }

    static get CHRISTMAS_VERSE() {
        return { text: 'For unto us a child is born, unto us a son is given.', ref: 'Isaiah 9:6' };
    }

    // King James Version (public domain). Index 0 is shown outside December; 1-24 on that day.
    static get VERSES() {
        const v = (ref, text) => ({ ref, text });
        return [
            v('Luke 2:14', 'Glory to God in the highest, and on earth peace, good will toward men.'),
            v('Isaiah 9:2', 'The people that walked in darkness have seen a great light: they that dwell in the land of the shadow of death, upon them hath the light shined.'),
            v('Isaiah 7:14', 'Therefore the Lord himself shall give you a sign; Behold, a virgin shall conceive, and bear a son, and shall call his name Immanuel.'),
            v('Micah 5:2', 'But thou, Bethlehem Ephratah, though thou be little among the thousands of Judah, yet out of thee shall he come forth unto me that is to be ruler in Israel; whose goings forth have been from of old, from everlasting.'),
            v('Luke 1:30–31', 'And the angel said unto her, Fear not, Mary: for thou hast found favour with God. And, behold, thou shalt conceive in thy womb, and bring forth a son, and shalt call his name JESUS.'),
            v('Luke 2:1', 'And it came to pass in those days, that there went out a decree from Caesar Augustus, that all the world should be taxed.'),
            v('Luke 2:2', '(And this taxing was first made when Cyrenius was governor of Syria.)'),
            v('Luke 2:3', 'And all went to be taxed, every one into his own city.'),
            v('Luke 2:4', 'And Joseph also went up from Galilee, out of the city of Nazareth, into Judaea, unto the city of David, which is called Bethlehem; (because he was of the house and lineage of David:)'),
            v('Luke 2:5', 'To be taxed with Mary his espoused wife, being great with child.'),
            v('Luke 2:6', 'And so it was, that, while they were there, the days were accomplished that she should be delivered.'),
            v('Luke 2:7', 'And she brought forth her firstborn son, and wrapped him in swaddling clothes, and laid him in a manger; because there was no room for them in the inn.'),
            v('Luke 2:8', 'And there were in the same country shepherds abiding in the field, keeping watch over their flock by night.'),
            v('Luke 2:9', 'And, lo, the angel of the Lord came upon them, and the glory of the Lord shone round about them: and they were sore afraid.'),
            v('Luke 2:10', 'And the angel said unto them, Fear not: for, behold, I bring you good tidings of great joy, which shall be to all people.'),
            v('Luke 2:11', 'For unto you is born this day in the city of David a Saviour, which is Christ the Lord.'),
            v('Luke 2:12', 'And this shall be a sign unto you; Ye shall find the babe wrapped in swaddling clothes, lying in a manger.'),
            v('Luke 2:13', 'And suddenly there was with the angel a multitude of the heavenly host praising God, and saying,'),
            v('Luke 2:14', 'Glory to God in the highest, and on earth peace, good will toward men.'),
            v('Luke 2:15', 'And it came to pass, as the angels were gone away from them into heaven, the shepherds said one to another, Let us now go even unto Bethlehem, and see this thing which is come to pass, which the Lord hath made known unto us.'),
            v('Luke 2:16', 'And they came with haste, and found Mary, and Joseph, and the babe lying in a manger.'),
            v('Luke 2:17', 'And when they had seen it, they made known abroad the saying which was told them concerning this child.'),
            v('Luke 2:18', 'And all they that heard it wondered at those things which were told them by the shepherds.'),
            v('Luke 2:19', 'But Mary kept all these things, and pondered them in her heart.'),
            v('Luke 2:20', 'And the shepherds returned, glorifying and praising God for all the things that they had heard and seen, as it was told unto them.'),
        ];
    }

    // What a screen reader hears instead of four flipping numbers.
    static spoken(state) {
        if (state.christmas) return 'It is Christmas Day';
        const part = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
        return `${part(state.days, 'day')}, ${part(state.hours, 'hour')} and ${part(state.minutes, 'minute')} until Christmas`;
    }
}

// --- The night scene ---

// Small seeded generator, so the sky is the same every time and at every size.
function countdownSeeded(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// The rendered scene (art/countdown.py -> assets/countdown-land.webp): a 16:9 picture with a
// transparent sky. `roof`, `manger` and `fire` are where the shelter's roof, the manger and the
// shepherds' watch fire sit in it, as fractions of its width and height — the script prints
// them; the star hangs above the roof. `patches` are the figures that come and go through
// Advent (see ChristmasCountdown.story): each is a small picture laid over its `box`
// (x0, y0, x1, y1, as fractions) — art/post.py prints the boxes.
const COUNTDOWN_LAND = {
    src: 'assets/countdown-land.webp',
    aspect: 16 / 9,
    roof: [0.7050, 0.4811],
    manger: [0.7142, 0.7259],
    fire: [0.2133, 0.6610],
    patches: {
        'shepherds-field': { src: 'assets/countdown-shepherds-field.webp', box: [0.1445, 0.5951, 0.2793, 0.7271] },
        'shepherds-road': { src: 'assets/countdown-shepherds-road.webp', box: [0.2469, 0.5424, 0.4762, 0.7528] },
        'shepherds-manger': { src: 'assets/countdown-shepherds-manger.webp', box: [0.5355, 0.5563, 0.8918, 0.8431] },
        'magi-far': { src: 'assets/countdown-magi-far.webp', box: [0.3832, 0.4799, 0.5652, 0.6403] },
        'magi-mid': { src: 'assets/countdown-magi-mid.webp', box: [0.3324, 0.5361, 0.5449, 0.6979] },
        'magi-near': { src: 'assets/countdown-magi-near.webp', box: [0.3063, 0.5618, 0.5359, 0.7368] },
    },
};

class CountdownScene {
    // Everything is drawn on one canvas: the sky, the star, then the picture of Bethlehem.
    constructor(canvas) {
        this.back = canvas || null;
        this.b = CountdownScene.context(this.back);
        this.w = 0;
        this.h = 0;
        this.glory = false;        // Christmas Day: the star at its brightest
        this.drift = true;         // a very slow move in and out, like a held camera shot
        this.land = null;
        this.lastT = 0;
        this.onReady = null;       // called when a picture arrives, so a still scene can repaint
        this.story = { shepherds: 'field', magi: null, host: false, star: 0 };
        this.patches = {};         // name -> loaded picture
        this.burstAt = null;       // when Christmas arrived while the screen was open (scene seconds)
        this.load(COUNTDOWN_LAND.src, img => { this.land = img; });
    }

    load(src, done) {
        if (!this.b || typeof Image === 'undefined') return;
        const img = new Image();
        img.onload = () => {
            done(img);
            if (this.onReady) this.onReady();
        };
        img.src = src;
    }

    // Which patches the story calls for today, in the order they are drawn (far to near).
    static patchNames(story) {
        const names = [];
        if (story.magi) names.push(`magi-${story.magi}`);
        if (story.shepherds) names.push(`shepherds-${story.shepherds}`);
        return names.filter(name => COUNTDOWN_LAND.patches[name]);
    }

    // Tells the scene where the story stands (ChristmasCountdown.story); fetches any picture
    // it has not shown before.
    setStory(story) {
        this.story = { ...this.story, ...story };
        for (const name of CountdownScene.patchNames(this.story)) {
            if (name in this.patches) continue;
            this.patches[name] = null;
            this.load(COUNTDOWN_LAND.patches[name].src, img => { this.patches[name] = img; });
        }
    }

    // Christmas has just arrived: the star flares and the heavenly host fills the sky.
    celebrate() {
        this.burstAt = this.lastT;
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

    setGlory(on) {
        this.glory = Boolean(on);
    }

    // Where the picture is drawn: it spans the screen and stands on its bottom edge. Its own
    // sky is transparent, so on a tall screen it is kept smaller and the shelter is centred,
    // leaving the top of the screen to the clock and the star.
    static place(w, h) {
        const { aspect, roof, manger } = COUNTDOWN_LAND;
        const wide = w / h >= 1.15;
        const dh = Math.max(w / aspect, h * (wide ? 1 : 0.62));   // drawn height
        const dw = dh * aspect;
        const x = Math.min(0, Math.max(w - dw, w / 2 - roof[0] * dw));
        const centred = x + roof[0] * dw;
        const y = h - dh;
        const roofY = y + roof[1] * dh;
        return {
            x, y, dw, dh,
            roof: { x: centred, y: roofY },
            manger: { x: x + manger[0] * dw, y: y + manger[1] * dh },
            fire: { x: x + COUNTDOWN_LAND.fire[0] * dw, y: y + COUNTDOWN_LAND.fire[1] * dh },
            // The star stands high over the shelter where there is open sky beside the clock,
            // and just above the roof on a tall screen, where the clock fills the top.
            star: { x: centred, y: wide ? Math.max(h * 0.13, roofY - h * 0.27) : roofY - h * 0.085 },
        };
    }

    resize(width, height, pixelRatio) {
        if (!this.b) return;
        const dpr = Math.min(2, Math.max(1, pixelRatio || 1));
        this.w = Math.max(1, Math.round(width));
        this.h = Math.max(1, Math.round(height));
        this.dpr = dpr;
        this.back.width = Math.round(this.w * dpr);
        this.back.height = Math.round(this.h * dpr);
        this.b.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.layout();
    }

    layout() {
        const { w, h } = this;
        const rnd = countdownSeeded(20261225);
        this.unit = Math.min(w, h * 1.7);
        this.at = CountdownScene.place(w, h);

        // The stars that twinkle: a few hundred, most of them faint, a handful bright.
        this.stars = [];
        const count = Math.round(Math.min(700, (w * h) / 3000));
        for (let i = 0; i < count; i++) {
            const size = Math.pow(rnd(), 5);                       // most stars are small
            this.stars.push({
                x: rnd() * w, y: Math.pow(rnd(), 1.2) * h * 0.72,
                r: 0.5 + size * 1.5,
                a: 0.35 + 0.65 * Math.pow(rnd(), 1.5) + size * 0.3,
                speed: 0.5 + rnd() * 1.9, phase: rnd() * Math.PI * 2,
                tint: rnd() < 0.2 ? '#ffe2bd' : rnd() < 0.3 ? '#c9dcff' : '#f4f7ff',
                festive: rnd() < 0.09,
            });
        }

        // The sky itself, painted once: deep blue overhead, paler towards the hills, thousands
        // of faint stars too small to twinkle, and the Milky Way arching across it.
        const sky = document.createElement('canvas');
        sky.width = Math.round(w * this.dpr);
        sky.height = Math.round(h * this.dpr);
        const c = sky.getContext('2d');
        c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        const g = c.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#01030c');
        g.addColorStop(0.28, '#040b20');
        g.addColorStop(0.48, '#0a1736');
        g.addColorStop(0.62, '#172a57');
        g.addColorStop(1, '#172a57');
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);

        const span = Math.hypot(w, h);
        const tilt = -0.5;
        const bandAt = d => ({ x: w * 0.34 + Math.cos(tilt) * d, y: h * 0.27 + Math.sin(tilt) * d });
        c.save();
        c.translate(w * 0.34, h * 0.27);
        c.rotate(tilt);
        for (const [height, alpha] of [[0.2, 0.1], [0.11, 0.1], [0.05, 0.09]]) {       // its soft glow, in layers
            c.save();
            c.scale(1, height);
            const band = c.createRadialGradient(0, 0, 0, 0, 0, span * 0.62);
            band.addColorStop(0, `rgba(170,190,255,${alpha})`);
            band.addColorStop(0.6, `rgba(130,160,245,${alpha * 0.4})`);
            band.addColorStop(1, 'rgba(120,150,240,0)');
            c.fillStyle = band;
            c.beginPath();
            c.arc(0, 0, span * 0.62, 0, Math.PI * 2);
            c.fill();
            c.restore();
        }
        c.restore();
        const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) / 2;                    // roughly bell-shaped, -1..1
        const dust = Math.round(Math.min(9000, (w * h) / 260));
        for (let i = 0; i < dust; i++) {
            let x, y;
            if (i % 5 < 3) {                                                             // three in five lie along the Milky Way
                const p = bandAt((rnd() - 0.5) * span * 1.2);
                const across = gauss() * h * 0.085;
                x = p.x - Math.sin(tilt) * across;
                y = p.y + Math.cos(tilt) * across;
            } else {
                x = rnd() * w;
                y = Math.pow(rnd(), 1.15) * h * 0.74;
            }
            const faint = Math.pow(rnd(), 2.2);
            c.globalAlpha = 0.12 + 0.5 * faint;
            c.fillStyle = rnd() < 0.15 ? '#ffe6c8' : '#e8eeff';
            const r = 0.25 + faint * 0.55;
            c.fillRect(x - r, y - r, r * 2, r * 2);
        }
        c.globalAlpha = 1;
        // Dark lanes of dust through the band.
        c.save();
        c.translate(w * 0.34, h * 0.27);
        c.rotate(tilt);
        c.globalCompositeOperation = 'multiply';
        for (let i = 0; i < 7; i++) {
            const lx = (rnd() - 0.5) * span * 0.9;
            const ly = (rnd() - 0.5) * h * 0.06;
            const rx = span * (0.05 + rnd() * 0.09);
            const lane = c.createRadialGradient(0, 0, 0, 0, 0, rx);
            lane.addColorStop(0, 'rgba(20,26,52,0.55)');
            lane.addColorStop(1, 'rgba(255,255,255,1)');
            c.save();
            c.translate(lx, ly);
            c.scale(1, 0.16 + rnd() * 0.12);
            c.fillStyle = lane;
            c.beginPath();
            c.arc(0, 0, rx, 0, Math.PI * 2);
            c.fill();
            c.restore();
        }
        c.restore();
        this.sky = sky;

        // Darkened corners, as a lens would give, to hold the eye on the light.
        const shade = document.createElement('canvas');
        shade.width = 256;
        shade.height = 256;
        const v = shade.getContext('2d');
        const corner = v.createRadialGradient(128, 128, 60, 128, 128, 182);
        corner.addColorStop(0, 'rgba(0,0,0,0)');
        corner.addColorStop(0.6, 'rgba(0,0,6,0.12)');
        corner.addColorStop(1, 'rgba(0,0,6,0.55)');
        v.fillStyle = corner;
        v.fillRect(0, 0, 256, 256);
        this.shade = shade;

        this.glow = CountdownScene.softDot(128, '255,240,205');
        this.warm = CountdownScene.softDot(96, '255,196,110');
        this.haze = CountdownScene.softDot(96, '178,196,235');

        // The heavenly host, as light: each one has a place in a wide arc above the hills.
        this.host = [];
        for (let i = 0; i < 140; i++) {
            const along = rnd();
            this.host.push({
                along,
                rise: rnd(),
                size: 0.5 + rnd() * 0.9,
                phase: rnd() * Math.PI * 2,
                speed: 0.4 + rnd() * 0.9,
                delay: rnd() * 5,
            });
        }
        // Sparks from the watch fire: each lives a few seconds, over and over.
        this.sparks = [];
        for (let i = 0; i < 16; i++) {
            this.sparks.push({ life: 2.2 + rnd() * 2.6, offset: rnd() * 5, sway: rnd() * Math.PI * 2, lean: rnd() - 0.5 });
        }
    }

    static softDot(size, rgb) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext('2d');
        const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
        g.addColorStop(0, `rgba(${rgb},1)`);
        g.addColorStop(0.18, `rgba(${rgb},0.55)`);
        g.addColorStop(0.5, `rgba(${rgb},0.13)`);
        g.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, size, size);
        return canvas;
    }

    draw(t) {
        if (!this.ready()) return;
        this.lastT = t;
        const { b, w, h, at } = this;
        b.globalAlpha = 1;
        b.globalCompositeOperation = 'source-over';
        b.drawImage(this.sky, 0, 0, w, h);
        this.drawStars(b, t);
        this.drawShootingStar(b, t);
        this.drawHost(b, t);
        // The star and the land drift in and out together, a few percent over a minute and a
        // half, centred on the manger — so the picture breathes without anyone noticing why.
        const zoom = this.drift ? 1 + 0.035 * (0.5 - 0.5 * Math.cos((t * 2 * Math.PI) / 90)) : 1;
        b.save();
        b.translate(at.manger.x, at.manger.y);
        b.scale(zoom, zoom);
        b.translate(-at.manger.x, -at.manger.y);
        this.drawStar(b, t);
        if (this.land) {
            b.drawImage(this.land, at.x, at.y, at.dw, at.dh);
            for (const name of CountdownScene.patchNames(this.story)) {
                const img = this.patches[name];
                const [x0, y0, x1, y1] = COUNTDOWN_LAND.patches[name].box;
                if (img && x1 > x0) b.drawImage(img, at.x + x0 * at.dw, at.y + y0 * at.dh, (x1 - x0) * at.dw, (y1 - y0) * at.dh);
            }
            this.drawMist(b, t);
            this.drawFieldGlory(b, t);
            this.drawFire(b, t);
            this.drawLamplight(b, t);
        }
        b.restore();
        b.drawImage(this.shade, 0, 0, w, h);
    }

    drawStars(ctx, t) {
        const quick = this.glory ? 1.6 : 1;
        for (const s of this.stars) {
            const twinkle = 0.6 + 0.4 * Math.sin(t * s.speed * quick + s.phase);
            const lift = this.glory && s.festive ? 1.8 : 1;
            ctx.globalAlpha = Math.min(1, s.a * twinkle * lift);
            ctx.fillStyle = this.glory && s.festive ? '#ffe6a8' : s.tint;
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.r * (lift > 1 ? 1.3 : 1), 0, Math.PI * 2);
            ctx.fill();
            if (s.r > 1.25) {                                      // the brightest have a soft halo
                const halo = s.r * 9;
                ctx.globalAlpha *= 0.35;
                ctx.drawImage(this.glow, s.x - halo / 2, s.y - halo / 2, halo, halo);
            }
        }
        ctx.globalAlpha = 1;
    }

    // One quiet streak every fourteen seconds or so, somewhere different each time.
    drawShootingStar(ctx, t) {
        const period = 14;
        const n = Math.floor(t / period);
        const p = (t - n * period - 5) / 0.9;
        if (p < 0 || p > 1) return;
        const rnd = countdownSeeded(n * 7919 + 13);
        const x0 = this.w * (0.08 + rnd() * 0.5);
        const y0 = this.h * (0.05 + rnd() * 0.22);
        const len = this.unit * 0.14;
        const x = x0 + p * len * 1.6;
        const y = y0 + p * len * 0.6;
        const g = ctx.createLinearGradient(x, y, x - len * 0.5, y - len * 0.19);
        const fade = Math.sin(p * Math.PI);
        g.addColorStop(0, `rgba(255,255,255,${0.85 * fade})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 1.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - len * 0.5, y - len * 0.19);
        ctx.stroke();
    }

    // The Star of Bethlehem: a white heart, a wide soft halo, long fine rays (the longest
    // reaching down towards the stable) and a faint fall of light onto its roof.
    drawStar(ctx, t) {
        const { x, y } = this.at.star;
        const roof = this.at.roof;
        const u = this.unit;
        const breathe = 1 + 0.06 * Math.sin(t * 0.9) + 0.025 * Math.sin(t * 2.3 + 1);
        // It grows from a clear, modest star a month out to its full size on Christmas Eve;
        // on Christmas Day it is brighter still, and at the very moment it flares.
        const grown = 0.7 + 0.3 * Math.max(0, Math.min(1, this.story.star || 0));
        const flare = this.burstAt === null ? 0 : Math.exp(-Math.max(0, t - this.burstAt) / 3.5);
        const size = (this.glory ? 1.4 + 1.1 * flare : grown) * breathe;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        // Light falling on the stable: a few overlapping shafts, so it has no hard edge.
        const reach = Math.max(1, roof.y - y);
        const foot = roof.y + reach * 0.12;
        const fall = ctx.createLinearGradient(0, y, 0, foot);
        fall.addColorStop(0, `rgba(255,238,200,${0.045 * size})`);
        fall.addColorStop(1, 'rgba(255,238,200,0)');
        ctx.fillStyle = fall;
        for (const spread of [0.03, 0.05, 0.075, 0.105]) {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + u * spread, foot);
            ctx.lineTo(x - u * spread, foot);
            ctx.closePath();
            ctx.fill();
        }

        // Halo.
        const halo = u * 0.5 * size;
        ctx.globalAlpha = 0.5;
        ctx.drawImage(this.glow, x - halo / 2, y - halo / 2, halo, halo);
        const inner = u * 0.13 * size;
        ctx.globalAlpha = 1;
        ctx.drawImage(this.glow, x - inner / 2, y - inner / 2, inner, inner);

        // Rays: [angle, length, width]. Straight down is the longest.
        const rays = [
            [Math.PI / 2, Math.min(reach * 0.92, u * 0.42), 0.0042], [-Math.PI / 2, 0.2, 0.0036],
            [0, 0.12, 0.0032], [Math.PI, 0.12, 0.0032],
            [Math.PI / 4, 0.065, 0.0022], [3 * Math.PI / 4, 0.065, 0.0022],
            [-Math.PI / 4, 0.065, 0.0022], [-3 * Math.PI / 4, 0.065, 0.0022],
        ];
        rays.forEach(([angle, length, width], i) => {
            const len = (length > 1 ? length : length * u) * size * (1 + 0.05 * Math.sin(t * 1.3 + i * 1.7));
            const half = width * u * size;
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(angle);
            const g = ctx.createLinearGradient(0, 0, len, 0);
            g.addColorStop(0, 'rgba(255,250,235,0.95)');
            g.addColorStop(0.25, 'rgba(255,240,205,0.45)');
            g.addColorStop(1, 'rgba(255,236,196,0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(0, -half);
            ctx.lineTo(len, 0);
            ctx.lineTo(0, half);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        });

        // The heart of the star.
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x, y, u * 0.0052 * size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    // How far the celebration has come: 0 before Christmas, rising to 1 over `seconds` once it
    // arrives (straight to 1 when the screen is opened on Christmas Day).
    arrival(t, seconds) {
        if (!this.glory) return 0;
        if (this.burstAt === null) return 1;
        return Math.max(0, Math.min(1, (t - this.burstAt) / seconds));
    }

    // One of the host: a fine point of light with a faint halo.
    drawLight(ctx, x, y, size, alpha) {
        ctx.globalAlpha = 0.95 * alpha;
        ctx.drawImage(this.glow, x - size / 2, y - size / 2, size, size);
        ctx.globalAlpha = 0.14 * alpha;
        ctx.drawImage(this.glow, x - size * 1.8, y - size * 1.8, size * 3.6, size * 3.6);
    }

    // "The glory of the Lord shone round about them": on the days the angel and the host
    // appear to the shepherds, a soft radiance stands over their field with a few lights in it.
    // (Drawn over the land: the field lies in front of the hills.)
    drawFieldGlory(ctx, t) {
        if (!this.story.host || this.glory) return;
        const { x, y } = this.at.fire;
        const s = this.at.dw;
        const pulse = 0.82 + 0.18 * Math.sin(t * 0.6);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.34 * pulse;
        ctx.drawImage(this.glow, x - s * 0.085, y - s * 0.15, s * 0.17, s * 0.17);
        ctx.globalAlpha = 0.12 * pulse;
        ctx.drawImage(this.glow, x - s * 0.17, y - s * 0.26, s * 0.34, s * 0.34);
        for (let i = 0; i < 12; i++) {
            const a = this.host[i];
            const lx = x + (a.along - 0.5) * s * 0.11 + Math.sin(t * 0.2 * a.speed + a.phase) * s * 0.004;
            const ly = y - s * (0.03 + 0.075 * a.rise) + Math.cos(t * 0.26 * a.speed + a.phase) * s * 0.003;
            this.drawLight(ctx, lx, ly, s * 0.0042 * a.size, 0.55 + 0.45 * Math.sin(t * a.speed * 1.7 + a.phase));
        }
        ctx.restore();
    }

    // "A multitude of the heavenly host": shown as light, not as figures. On Christmas Day
    // light breaks over the hills and the whole sky fills with slow, hovering lights.
    drawHost(ctx, t) {
        const day = this.arrival(t, 9);
        if (day <= 0) return;
        const { w, h, at } = this;
        const u = this.unit;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        // Light breaking behind the hills (the land is drawn over its lower half).
        const horizon = at.roof.y + (at.manger.y - at.roof.y) * 0.25;
        const rise = ctx.createLinearGradient(0, horizon - h * 0.42, 0, horizon);
        rise.addColorStop(0, 'rgba(255,200,120,0)');
        rise.addColorStop(0.6, `rgba(255,186,100,${0.1 * day})`);
        rise.addColorStop(1, `rgba(255,206,130,${0.4 * day})`);
        ctx.fillStyle = rise;
        ctx.fillRect(0, horizon - h * 0.42, w, h * 0.42);
        for (const a of this.host) {
            // They pour out from the star and settle into a wide arc across the sky: a sky
            // full of fine lights, not a cloud.
            const since = this.burstAt === null ? 99 : t - this.burstAt - a.delay * 0.9;
            const out = this.burstAt === null ? 1 : Math.max(0, Math.min(1, since / 6));
            const ease = 1 - Math.pow(1 - out, 3);
            const tx = w * (0.04 + 0.92 * a.along) + Math.sin(t * 0.11 * a.speed + a.phase) * u * 0.012;
            const arc = Math.sin(a.along * Math.PI);
            const ty = h * (0.47 - 0.3 * arc - 0.13 * a.rise * a.rise) + Math.cos(t * 0.17 * a.speed + a.phase) * u * 0.008;
            const x = at.star.x + (tx - at.star.x) * ease;
            const y = at.star.y + (ty - at.star.y) * ease;
            const twinkle = 0.55 + 0.45 * Math.sin(t * a.speed * 1.7 + a.phase);
            this.drawLight(ctx, x, y, u * 0.011 * a.size, twinkle * Math.min(1, out * 3));
        }
        ctx.restore();
    }

    // A thin night mist lying in the valley between the fields and the village, slowly drifting.
    drawMist(ctx, t) {
        const { at } = this;
        const y = at.fire.y + at.dh * 0.012;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (let i = 0; i < 7; i++) {
            const span = at.dw * (0.2 + 0.05 * (i % 3));
            const travel = at.dw * 0.62;
            const x = at.x - span * 0.3 + ((i * 0.157 + t * (0.0016 + 0.0004 * (i % 4))) % 1) * travel;
            const edge = Math.sin(Math.PI * Math.max(0, Math.min(1, (x - at.x + span * 0.3) / travel)));   // fades in and out at the ends
            ctx.globalAlpha = (0.05 + 0.02 * Math.sin(t * 0.13 + i)) * edge;
            ctx.drawImage(this.haze, x - span / 2, y - span * 0.07 + (i % 3) * at.dh * 0.008, span, span * 0.14);
        }
        ctx.restore();
    }

    // The shepherds' watch fire: its glow wavers, and now and then a spark climbs and dies.
    drawFire(ctx, t) {
        const { x, y } = this.at.fire;
        const s = this.at.dw;
        const flicker = 0.5 + 0.5 * Math.sin(t * 7.3) * Math.sin(t * 3.1 + 0.7);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const glow = s * 0.035;
        ctx.globalAlpha = 0.16 + 0.14 * flicker;
        ctx.drawImage(this.warm, x - glow / 2, y - glow * 0.6, glow, glow);
        for (const spark of this.sparks) {
            const p = ((t + spark.offset) % spark.life) / spark.life;
            const sx = x + (spark.lean * 0.006 + Math.sin(p * 5 + spark.sway) * 0.002 + p * 0.004) * s;
            const sy = y - p * s * 0.03;
            const size = s * 0.0026 * (1 - p * 0.5);
            ctx.globalAlpha = 0.9 * (1 - p) * (1 - p);
            ctx.drawImage(this.warm, sx - size, sy - size, size * 2, size * 2);
        }
        ctx.restore();
    }

    // The oil lamps breathe very slightly, like real flames.
    drawLamplight(ctx, t) {
        const { x, y } = this.at.manger;
        const flicker = 0.5 + 0.5 * Math.sin(t * 2.1) * Math.sin(t * 0.83 + 1.2);
        const size = this.at.dw * 0.16;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.05 + 0.06 * flicker + (this.glory ? 0.06 : 0);
        ctx.drawImage(this.warm, x - size / 2, y - size * 0.62, size, size);
        ctx.restore();
    }
}

// --- The carol ---

// "Silent Night" (Franz Gruber, 1818; public domain), played softly on SoundService's own
// music-box bells with a slow harp-like accompaniment — so there is no recording to download
// or license. Notes are scheduled a moment ahead on the audio clock and the tune comes round
// again after a pause. It follows the music button, not the sound-effects one.
class CarolPlayer {
    // sound: the app's SoundService; view: window (timers; injected in tests)
    constructor(sound, view) {
        this.sound = sound || null;
        this.view = view || (typeof window !== 'undefined' ? window : null);
        this.timer = null;
        this.out = null;
        this.startAt = null;       // audio-clock time at which the current pass began
        this.next = 0;             // index of the next event to schedule
        this.events = CarolPlayer.events();
    }

    static get BEAT() { return 0.95; }                 // seconds per beat: a lullaby's pace
    static get REST() { return 4; }                    // beats of silence before it comes round again

    // One bar per entry: the chord under it, then the tune as [note, beats] pairs.
    static get SCORE() {
        const lull = [['G4', 1.5], ['A4', 0.5], ['G4', 1]];
        const calm = [['A4', 2], ['A4', 1]];
        const bright = [['C5', 1.5], ['B4', 0.5], ['A4', 1]];
        return [
            ['C', lull], ['C', [['E4', 3]]], ['C', lull], ['C', [['E4', 3]]],
            ['G', [['D5', 2], ['D5', 1]]], ['G', [['B4', 3]]], ['C', [['C5', 2], ['C5', 1]]], ['C', [['G4', 3]]],
            ['F', calm], ['F', bright], ['C', lull], ['C', [['E4', 3]]],
            ['F', calm], ['F', bright], ['C', lull], ['C', [['E4', 3]]],
            ['G', [['D5', 2], ['D5', 1]]], ['G', [['F5', 1.5], ['D5', 0.5], ['B4', 1]]], ['C', [['C5', 3]]], ['C', [['E5', 3]]],
            ['C', [['C5', 1], ['G4', 1], ['E4', 1]]], ['G', [['G4', 1.5], ['F4', 0.5], ['D4', 1]]], ['C', [['C4', 3]]], ['C', []],
        ];
    }

    static get NOTES() {
        return {
            C3: 130.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94, C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23,
            G4: 392.0, A4: 440.0, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46,
        };
    }

    // The score flattened to [{ beat, freq, beats, voice }], in order of time.
    static events() {
        const chords = { C: ['C3', 'G3', 'E4'], G: ['G3', 'D4', 'B3'], F: ['F3', 'C4', 'A3'] };
        const N = CarolPlayer.NOTES;
        const events = [];
        CarolPlayer.SCORE.forEach(([chord, tune], bar) => {
            chords[chord].forEach((note, i) => events.push({ beat: bar * 3 + i, freq: N[note], beats: 3 - i, voice: 'harp' }));
            let beat = bar * 3;
            for (const [note, beats] of tune) {
                events.push({ beat, freq: N[note], beats, voice: 'tune' });
                beat += beats;
            }
        });
        return events.sort((a, b) => a.beat - b.beat);
    }

    static get LENGTH() { return CarolPlayer.SCORE.length * 3 + CarolPlayer.REST; }    // beats in one pass

    isPlaying() {
        return this.timer !== null;
    }

    start() {
        if (this.isPlaying() || !this.sound || !this.view) return;
        const ctx = this.sound.context();
        if (!ctx) return;
        try {
            this.out = ctx.createGain();
            this.out.gain.setValueAtTime(0.0001, ctx.currentTime);
            this.out.gain.linearRampToValueAtTime(1, ctx.currentTime + 2.5);
            this.out.connect(this.sound.bus());
        } catch (_) {
            this.out = null;
            return;
        }
        this.startAt = null;
        this.next = 0;
        this.timer = this.view.setInterval(() => this.schedule(), 200);
        this.schedule();
    }

    stop() {
        if (!this.isPlaying()) return;
        this.view.clearInterval(this.timer);
        this.timer = null;
        const out = this.out;
        this.out = null;
        try {
            const now = this.sound.ctx.currentTime;
            out.gain.cancelScheduledValues(now);
            out.gain.setValueAtTime(out.gain.value, now);
            out.gain.linearRampToValueAtTime(0.0001, now + 0.8);
            this.view.setTimeout(() => { try { out.disconnect(); } catch (_) { } }, 1200);
        } catch (_) { }
    }

    // Queues every note due in the next second. Does nothing until the browser lets audio run
    // (after the first click or key press).
    schedule() {
        const ctx = this.sound.context();
        if (!ctx || ctx.state === 'suspended' || !this.out) return;
        const beat = CarolPlayer.BEAT;
        const now = ctx.currentTime;
        if (this.startAt === null) this.startAt = now + 0.6;
        try {
            for (;;) {
                if (this.next >= this.events.length) {
                    this.startAt += CarolPlayer.LENGTH * beat;
                    this.next = 0;
                }
                const e = this.events[this.next];
                const at = this.startAt + e.beat * beat;
                if (at > now + 1) break;
                this.next++;
                if (at < now - 0.05) continue;                      // the tab was asleep: skip what was missed
                if (e.voice === 'tune') {
                    this.sound.bell(at, e.freq, { gain: 0.05, dur: e.beats * beat + 1.6, out: this.out });
                } else {
                    this.sound.tone(at, { freq: e.freq, dur: e.beats * beat + 1.2, gain: 0.02, attack: 0.03, out: this.out });
                }
            }
        } catch (_) { }
    }
}

// --- The screen ---

class CountdownUI {
    // options: root (the #countdownScreen element), openers (buttons that open it and show the
    // "N sleeps" teaser and a small running clock), sound (the app's SoundService), now
    // (() => Date), onOpen (called when opened), onSnowLevel (told how hard it should be snowing
    // on the gift picker behind; this screen itself has no snow), music ({ isOn(), toggle(),
    // hold(on) }: the page's music setting — the carol follows it, and the page's own music
    // is held while this screen is open), onShare (called when the link is copied), view
    // (window; injected in tests).
    constructor(options) {
        this.root = options.root;
        this.openers = options.openers || [];
        this.sound = options.sound || null;
        this.now = options.now || (() => new Date());
        this.onOpen = options.onOpen || (() => { });
        this.onSnowLevel = options.onSnowLevel || (() => { });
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
        this.flipTurn = 0;

        const find = id => this.root.querySelector(`#${id}`);
        this.clock = find('countdownClock');
        this.big = find('countdownBig');
        this.title = find('countdownTitle');
        this.sleeps = find('countdownSleeps');
        this.date = find('countdownDate');
        this.closeBtn = find('countdownClose');
        this.fullBtn = find('countdownFullscreen');
        this.verse = find('countdownVerse');
        this.musicBtn = find('countdownMusic');
        this.shareBtn = find('countdownShare');
        this.carol = new CarolPlayer(this.sound && typeof this.sound.context === 'function' ? this.sound : null, this.view);
        this.scene = new CountdownScene(find('countdownSky'));
        this.scene.onReady = () => { if (this.isOpen() && this.stillScene()) this.scene.draw(30); };
        this.scene.drift = !this.stillScene();

        this.units = {};
        this.buildClock();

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
    //   #countdown=finale   starts 20 seconds before Christmas, so the final countdown and
    //                       Christmas Day can be seen any day
    //   #countdown=dec19    shows the screen as it will be on that day of December (1-25),
    //                       at the present time of day
    static clockFor(hash, realNow = () => new Date()) {
        const text = String(hash || '');
        const started = realNow();
        let offset = 0;
        const day = /^#countdown=dec-?(\d{1,2})\b/i.exec(text);
        if (/^#countdown=finale\b/.test(text)) {
            offset = ChristmasCountdown.at(started).target.getTime() - 20000 - started.getTime();
        } else if (day && Number(day[1]) >= 1 && Number(day[1]) <= 25) {
            const then = new Date(started.getTime());
            then.setMonth(11, Number(day[1]));
            offset = then.getTime() - started.getTime();
        } else {
            return realNow;
        }
        return () => new Date(realNow().getTime() + offset);
    }

    // A link ending in #countdown opens straight onto this screen (handy for a TV).
    followHash() {
        const hash = this.view && this.view.location ? this.view.location.hash : '';
        if (/^#countdown\b/.test(hash) && !this.isOpen()) this.open();
    }

    buildClock() {
        if (!this.clock) return;
        const make = (tag, className, text) => {
            const node = document.createElement(tag);
            node.className = className;
            if (text !== undefined) node.textContent = text;
            return node;
        };
        this.clock.replaceChildren();
        for (const [unit, label] of [['days', 'days'], ['hours', 'hours'], ['minutes', 'minutes'], ['seconds', 'seconds']]) {
            const box = make('div', 'cd-unit');
            box.dataset.unit = unit;
            const digits = make('div', 'cd-digits');
            box.append(digits, make('span', 'cd-label', label));
            this.clock.append(box);
            this.units[unit] = { digits, label: box.lastChild, cards: [] };
        }
        this.makeCard = () => {
            const card = make('span', 'cd-card');
            card.append(
                make('span', 'cd-half cd-top'), make('span', 'cd-half cd-bottom'),
                make('span', 'cd-half cd-flap-top'), make('span', 'cd-half cd-flap-bottom')
            );
            return card;
        };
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
        if (this.music) {
            this.music.hold(true);
            if (this.music.isOn()) this.carol.start();
        }
        this.renderMusic();
        this.onOpen();
    }

    // The 🎵 button here is the page's music setting: on, the carol plays.
    toggleMusic() {
        if (!this.music) return;
        if (this.music.toggle()) this.carol.start();
        else this.carol.stop();
        this.renderMusic();
    }

    renderMusic() {
        if (!this.musicBtn) return;
        const on = Boolean(this.music && this.music.isOn());
        this.musicBtn.hidden = !this.music;
        this.musicBtn.setAttribute('aria-pressed', String(on));
        this.musicBtn.setAttribute('aria-label', on ? 'Carol playing — click to turn the music off' : 'Music off — click to hear the carol');
        this.musicBtn.title = on ? 'Music on' : 'Music off';
        this.musicBtn.classList.toggle('muted', !on);
    }

    // Copies a link that opens straight onto this screen. (countdown.html is a tiny page with
    // its own preview picture for messages and social posts; it forwards here.)
    share() {
        let url = 'countdown.html';
        try {
            url = new URL('countdown.html', this.view.location.href).href;
        } catch (_) { }
        const done = ok => {
            if (!this.shareBtn) return;
            this.shareBtn.classList.toggle('copied', ok);
            this.shareBtn.setAttribute('aria-label', ok ? 'Link copied' : 'Could not copy the link');
            this.shareBtn.title = ok ? 'Link copied' : 'Could not copy the link';
            if (this.view) {
                this.view.setTimeout(() => {
                    this.shareBtn.classList.remove('copied');
                    this.shareBtn.setAttribute('aria-label', 'Copy a link to this countdown');
                    this.shareBtn.title = 'Copy link';
                }, 2500);
            }
        };
        try {
            this.view.navigator.clipboard.writeText(url).then(() => done(true), () => done(false));
            this.onShare();
        } catch (_) {
            done(false);
        }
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
        this.carol.stop();
        if (this.music) this.music.hold(false);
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
            if (on && !/^#countdown\b/.test(location.hash)) history.replaceState(null, '', '#countdown');
            if (!on && /^#countdown\b/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
        } catch (_) { }
    }

    // Controls and the mouse pointer fade away after a few still seconds.
    wake() {
        this.root.classList.remove('idle');
        if (!this.view) return;
        this.view.clearTimeout(this.idleTimer);
        this.idleTimer = this.view.setTimeout(() => this.root.classList.add('idle'), 3500);
    }

    // Stops a TV or tablet from dimming while the countdown is showing, where supported.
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

    // Sizes the canvases to the screen.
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
        const state = ChristmasCountdown.at(this.now());
        const key = state.christmas ? 'christmas' : String(state.totalSeconds);
        if (key === this.lastKey) return;
        const previous = this.state;
        this.lastKey = key;
        this.state = state;
        this.render(state);

        if (first || !this.sound) {
            return;
        }
        if (state.christmas) {
            if (previous && !previous.christmas) {
                this.scene.celebrate();
                this.sound.play('bells');
            }
        } else if (state.totalSeconds <= 10) {
            this.sound.play('tick');
        } else if (state.minutes === 0 && state.seconds === 0) {
            this.sound.play('chime');           // on the hour
        }
    }

    render(state) {
        const finalTen = !state.christmas && state.totalSeconds <= 10;
        this.root.classList.toggle('is-christmas', state.christmas);
        this.root.classList.toggle('final-ten', finalTen);
        this.root.classList.toggle('final-minute', !state.christmas && state.totalSeconds <= 60);
        this.scene.setGlory(state.christmas);
        const story = ChristmasCountdown.story(this.now());
        this.scene.setStory(story);

        if (this.title) this.title.textContent = state.christmas ? 'Merry Christmas!' : 'Christmas is coming';
        if (this.sleeps) {
            this.sleeps.textContent = state.christmas ? 'Joy to the world, the Lord is come' : ChristmasCountdown.sleepsLine(state);
        }
        if (this.verse) {
            const text = `“${story.verse.text}” — ${story.verse.ref}`;
            if (this.verse.textContent !== text) this.verse.textContent = text;
            this.verse.classList.toggle('long', story.verse.text.length > 150);
        }
        if (this.date) {
            this.date.textContent = state.target.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
        }
        if (this.clock) this.clock.setAttribute('aria-label', ChristmasCountdown.spoken(state));

        if (this.big) {
            this.big.textContent = finalTen ? String(state.totalSeconds) : '';
            if (finalTen) {
                this.flipTurn++;
                this.big.classList.toggle('pop-a', this.flipTurn % 2 === 0);
                this.big.classList.toggle('pop-b', this.flipTurn % 2 === 1);
            }
        }
        if (state.christmas) return;

        this.setUnit('days', String(state.days), state.days === 1 ? 'day' : 'days');
        this.setUnit('hours', String(state.hours).padStart(2, '0'), state.hours === 1 ? 'hour' : 'hours');
        this.setUnit('minutes', String(state.minutes).padStart(2, '0'), state.minutes === 1 ? 'minute' : 'minutes');
        this.setUnit('seconds', String(state.seconds).padStart(2, '0'), state.seconds === 1 ? 'second' : 'seconds');
    }

    setUnit(name, text, label) {
        const unit = this.units[name];
        if (!unit) return;
        unit.label.textContent = label;
        while (unit.cards.length < text.length) {
            const card = this.makeCard();
            unit.cards.push(card);
            unit.digits.append(card);
        }
        while (unit.cards.length > text.length) unit.cards.shift().remove();
        unit.digits.dataset.value = text;
        [...text].forEach((digit, i) => this.flip(unit.cards[i], digit));
    }

    // Four pieces per card: the new top waits underneath, the old top folds down, the new
    // bottom folds into place over the old bottom. With animation off it simply shows the new digit.
    flip(card, digit) {
        const old = card.dataset.value;
        if (old === digit) return;
        const [top, bottom, flapTop, flapBottom] = card.children;
        top.textContent = digit;
        flapBottom.textContent = digit;
        bottom.textContent = old === undefined ? digit : old;
        flapTop.textContent = old === undefined ? digit : old;
        card.dataset.value = digit;
        if (old === undefined) return;
        const a = card.classList.contains('flip-a');
        card.classList.toggle('flip-a', !a);
        card.classList.toggle('flip-b', a);
    }

    // "27 sleeps until Christmas" and a small running clock ("26d 09h 18m 03s") on the buttons
    // that open the screen, once a second. The page behind is told how hard it is snowing at
    // the same moment.
    updateTeaser() {
        if (this.isOpen()) return;
        const state = ChristmasCountdown.at(this.now());
        this.onSnowLevel(ChristmasCountdown.snowLevel(state));
        let text = 'Merry Christmas!';
        let clock = '';
        if (!state.christmas) {
            text = state.sleeps <= 0 ? 'Christmas is tonight' : `${state.sleeps} ${state.sleeps === 1 ? 'sleep' : 'sleeps'} until Christmas`;
            const two = n => String(n).padStart(2, '0');
            clock = `${state.days}d ${two(state.hours)}h ${two(state.minutes)}m ${two(state.seconds)}s`;
        }
        this.openers.forEach(btn => {
            const slot = btn.querySelector('.countdown-btn-text');
            if (slot && slot.textContent !== text) slot.textContent = text;
            const time = btn.querySelector('.countdown-btn-clock');
            if (time) time.textContent = clock;
        });
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { ChristmasCountdown, CountdownScene, CarolPlayer, CountdownUI, COUNTDOWN_LAND };
}

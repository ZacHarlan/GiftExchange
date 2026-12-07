/**
 * Gift Exchange Application
 * Refactored to follow SOLID principles
 */

// --- Domain Models ---

class Person {
    constructor(firstName, lastName, familyGroup, wishlist) {
        const { surname, family } = Person.splitSurname(lastName);
        this.firstName = firstName.trim();
        this.lastName = surname;
        // Default familyGroup to the surname — or to "Harlan 1" when entered as "Harlan 1".
        this.familyGroup = (familyGroup && familyGroup.trim()) ? familyGroup.trim() : family;
        this.wishlist = wishlist ? wishlist.trim() : '';
    }

    // "Harlan 1" -> surname "Harlan", family "Harlan 1". A trailing number tells apart
    // households that share a surname. Anything else is left as typed.
    static splitSurname(lastName) {
        const typed = String(lastName).trim().replace(/\s+/g, ' ');
        const m = /^(.*\S)\s+(\d+)$/.exec(typed);
        return m ? { surname: m[1], family: typed } : { surname: typed, family: typed };
    }

    getFullName() {
        return `${this.firstName} ${this.lastName}`;
    }

    getDisplayGroup() {
        return `[${this.familyGroup}]`;
    }
}

// --- Services ---

class GiftExchangeService {
    constructor(coreFamilies) {
        this.names = [];
        this.excludedPairs = new Set();
        this.fixedPairs = [];
        this.setCoreFamilies(coreFamilies ?? []);
    }

    // Guaranteed matches ({giver, receiver} full names): the giver always buys for the
    // receiver. They win over the family-group and last-year rules. Names are checked
    // against the list at draw time, so the list can change after these are set.
    setFixedPairs(pairs) {
        this.fixedPairs = (Array.isArray(pairs) ? pairs : [])
            .filter(p => p && p.giver && p.receiver)
            .map(p => ({ giver: String(p.giver), receiver: String(p.receiver) }));
    }

    // Turns the guaranteed matches into people on the list, or explains what is wrong.
    _resolveFixedPairs() {
        const clean = name => String(name).trim().replace(/\s+/g, ' ').toLowerCase();
        const find = name => this.names.find(p => clean(p.getFullName()) === clean(name));
        const resolved = [];
        for (const pair of this.fixedPairs) {
            const giver = find(pair.giver);
            const receiver = find(pair.receiver);
            const missing = !giver ? pair.giver : !receiver ? pair.receiver : null;
            if (missing) {
                throw new Error(`Guaranteed match: “${missing.trim()}” isn’t on the list. Fix it in Settings.`);
            }
            if (giver === receiver) {
                throw new Error(`Guaranteed match: ${giver.getFullName()} can’t buy for themselves.`);
            }
            const same = resolved.some(r => r.giver === giver && r.receiver === receiver);
            if (same) continue;
            if (resolved.some(r => r.giver === giver)) {
                throw new Error(`Guaranteed match: ${giver.getFullName()} is set to buy for two people.`);
            }
            if (resolved.some(r => r.receiver === receiver)) {
                throw new Error(`Guaranteed match: two people are set to buy for ${receiver.getFullName()}.`);
            }
            if (this.isCoreLastName(giver.lastName) !== this.isCoreLastName(receiver.lastName)) {
                throw new Error(`Guaranteed match: ${giver.getFullName()} and ${receiver.getFullName()} can’t be matched because only one of them is in the Core families (${this.getCoreFamiliesDisplay()}).`);
            }
            resolved.push({ giver, receiver });
        }
        return resolved;
    }

    // Pairs ({giver, receiver} full names) that must not be drawn again, e.g. last year's.
    setExcludedPairs(pairs) {
        this.excludedPairs = new Set((Array.isArray(pairs) ? pairs : [])
            .filter(p => p && p.giver && p.receiver)
            .map(p => GiftExchangeService.pairKey(p.giver, p.receiver)));
    }

    static pairKey(giver, receiver) {
        return `${String(giver).trim().toLowerCase()}→${String(receiver).trim().toLowerCase()}`;
    }

    setCoreFamilies(coreFamilies) {
        const families = Array.isArray(coreFamilies) ? coreFamilies : [];
        const cleaned = families
            .map(f => (typeof f === 'string' ? f.trim() : ''))
            .filter(Boolean);

        // De-dupe (case-insensitive) but preserve first occurrence casing
        const seen = new Set();
        this.coreFamilies = [];
        for (const family of cleaned) {
            const key = family.toLowerCase();
            if (seen.has(key)) continue;
            seen.add(key);
            this.coreFamilies.push(family);
        }
        this.coreFamilySet = new Set(this.coreFamilies.map(f => f.toLowerCase()));
    }

    getCoreFamilies() {
        return [...this.coreFamilies];
    }

    getCoreFamiliesDisplay() {
        if (!this.coreFamilies || this.coreFamilies.length === 0) return 'None';
        return this.coreFamilies.join(', ');
    }

    isCoreLastName(lastName) {
        if (!lastName) return false;
        return this.coreFamilySet.has(String(lastName).toLowerCase());
    }

    addPerson(firstName, lastName, familyGroup, wishlist) {
        if (this.isNameTaken(firstName, lastName)) {
            throw new Error(`"${firstName} ${lastName}" is already on the list.`);
        }
        const person = new Person(firstName, lastName, familyGroup, wishlist);
        this.names.push(person);
        return person;
    }

    removePerson(index) {
        if (index >= 0 && index < this.names.length) {
            this.names.splice(index, 1);
        }
    }

    getPeople() {
        return [...this.names];
    }

    clearPeople() {
        this.names = [];
    }

    // Plain data for saving / sharing with other features (e.g. Bad Santa).
    toRecords() {
        return this.names.map(p => ({
            firstName: p.firstName,
            lastName: p.lastName,
            familyGroup: p.familyGroup,
            wishlist: p.wishlist
        }));
    }

    // Adds valid, non-duplicate records; returns how many were added.
    loadRecords(records) {
        let added = 0;
        for (const r of Array.isArray(records) ? records : []) {
            if (!r || typeof r.firstName !== 'string' || typeof r.lastName !== 'string') continue;
            if (!r.firstName.trim() || !r.lastName.trim()) continue;
            if (this.isNameTaken(r.firstName, r.lastName)) continue;
            const group = typeof r.familyGroup === 'string' ? r.familyGroup : '';
            const wishlist = typeof r.wishlist === 'string' ? r.wishlist : '';
            this.addPerson(r.firstName, r.lastName, group, wishlist);
            added++;
        }
        return added;
    }

    isNameTaken(first, last) {
        const surname = Person.splitSurname(last).surname.toLowerCase();
        return this.names.some(entry =>
            entry.firstName.toLowerCase() === first.trim().toLowerCase() &&
            entry.lastName.toLowerCase() === surname
        );
    }

    shuffleAndAssign() {
        if (this.names.length < 2) {
            throw new Error('Please add at least 2 people.');
        }

        const fixed = this._resolveFixedPairs();

        // Split into pools
        const corePool = this.names.filter(p => this.isCoreLastName(p.lastName));
        const otherPool = this.names.filter(p => !this.isCoreLastName(p.lastName));

        // Validate pools
        if (corePool.length === 1) {
            throw new Error(`Cannot match: Only 1 person in the Core families (${this.getCoreFamiliesDisplay()}).`);
        }
        if (otherPool.length === 1) {
            throw new Error('Cannot match: Only 1 person in the non-Core group.');
        }

        // Guaranteed matches are set aside; the draw fills in everyone else.
        const open = pool => ({
            givers: pool.filter(p => !fixed.some(f => f.giver === p)),
            receivers: pool.filter(p => !fixed.some(f => f.receiver === p)),
        });
        const coreOpen = open(corePool);
        const otherOpen = open(otherPool);

        // Check matchability (a pool with guaranteed matches is judged by the draw itself)
        if (coreOpen.givers.length === corePool.length && corePool.length > 0 && !this._isPoolMatchable(corePool)) {
            throw new Error('Cannot match Core families: All members are in the same family group. Please add people from different Core families.');
        }
        if (otherOpen.givers.length === otherPool.length && otherPool.length > 0 && !this._isPoolMatchable(otherPool)) {
            throw new Error('Cannot match non-Core group: All members are in the same family group. Please add people from different families.');
        }

        // Retry logic
        const maxRetries = 10;
        let drawn = null;

        for (let retry = 0; retry < maxRetries; retry++) {
            const coreAssignments = this._generateAssignments(coreOpen.givers, coreOpen.receivers);
            const otherAssignments = this._generateAssignments(otherOpen.givers, otherOpen.receivers);

            if (coreAssignments && otherAssignments) {
                drawn = [...coreAssignments, ...otherAssignments];
                break;
            }
        }

        if (!drawn) {
            if (fixed.length > 0) {
                throw new Error('Couldn’t finish the draw around your guaranteed matches. Remove one in Settings, or add more people.');
            }
            if (this.excludedPairs.size > 0) {
                throw new Error('Couldn’t avoid all of last year’s matches with this group. Turn off “Avoid last year’s matches” in Settings, or add more people.');
            }
            throw new Error('Could not find valid assignments after 10 attempts. Try adding more people or checking constraints.');
        }

        // Same order as before: Core families first, each in list order.
        const all = [...fixed, ...drawn];
        return [...corePool, ...otherPool].map(giver => all.find(a => a.giver === giver));
    }

    _isPoolMatchable(pool) {
        if (pool.length === 0) return true;
        if (pool.length === 1) return false;
        const uniqueGroups = new Set(pool.map(p => p.familyGroup.toLowerCase()));
        return uniqueGroups.size > 1;
    }

    // Pairs each giver with one of the receivers (same number of each).
    _generateAssignments(openGivers, openReceivers) {
        if (openGivers.length === 0) return [];

        let givers = [...openGivers];
        let receivers = [...openReceivers];
        let isValid = false;
        let attempts = 0;
        const maxAttempts = 2000;

        while (!isValid && attempts < maxAttempts) {
            // Fisher-Yates shuffle
            for (let i = receivers.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [receivers[i], receivers[j]] = [receivers[j], receivers[i]];
            }

            // Validation
            isValid = true;
            for (let i = 0; i < givers.length; i++) {
                const giver = givers[i];
                const receiver = receivers[i];

                if (giver.firstName === receiver.firstName && giver.lastName === receiver.lastName) {
                    isValid = false;
                    break;
                }
                if (giver.familyGroup.toLowerCase() === receiver.familyGroup.toLowerCase()) {
                    isValid = false;
                    break;
                }
                if (this.excludedPairs.has(GiftExchangeService.pairKey(giver.getFullName(), receiver.getFullName()))) {
                    isValid = false;
                    break;
                }
            }
            attempts++;
        }

        if (!isValid) return null;

        return givers.map((giver, i) => ({
            giver: giver,
            receiver: receivers[i]
        }));
    }
}

// --- Persistence ---

// Saves the participant list so it survives reloads. Storage is injected
// (window.localStorage in the app, a fake in tests); every call is failure-safe.
class ParticipantStore {
    static get KEY() {
        return 'giftExchange.participants';
    }

    constructor(storage) {
        this.storage = storage;
    }

    load() {
        try {
            const raw = this.storage && this.storage.getItem(ParticipantStore.KEY);
            if (!raw) return [];
            const parsed = JSON.parse(raw);
            return parsed && Array.isArray(parsed.participants) ? parsed.participants : [];
        } catch (_) {
            return [];
        }
    }

    save(records) {
        try {
            if (this.storage) {
                this.storage.setItem(ParticipantStore.KEY, JSON.stringify({ version: 1, participants: records }));
            }
        } catch (_) { }
    }

    clear() {
        try {
            if (this.storage) this.storage.removeItem(ParticipantStore.KEY);
        } catch (_) { }
    }
}

// Remembers who gave to whom each year, so next year can avoid repeats.
class MatchHistory {
    static get KEY() {
        return 'giftExchange.history';
    }

    constructor(storage) {
        this.storage = storage;
    }

    read() {
        try {
            const raw = this.storage && this.storage.getItem(MatchHistory.KEY);
            const parsed = raw ? JSON.parse(raw) : null;
            return parsed && parsed.years && typeof parsed.years === 'object' ? parsed : { version: 1, years: {} };
        } catch (_) {
            return { version: 1, years: {} };
        }
    }

    getYear(year) {
        const pairs = this.read().years[String(year)];
        return Array.isArray(pairs) ? pairs : [];
    }

    saveYear(year, pairs) {
        try {
            if (!this.storage) return;
            const data = this.read();
            data.years[String(year)] = pairs;
            this.storage.setItem(MatchHistory.KEY, JSON.stringify(data));
        } catch (_) { }
    }
}

// "Ann A -> Ben B" (also →, =>, ":" or "gives to"), one per line. A trailing "(…)" note is ignored.
function parseMatchLines(text) {
    const pairs = [];
    for (const raw of String(text || '').split(/\r?\n/)) {
        const line = raw.replace(/\(.*\)\s*$/, '').trim();
        const parts = line.split(/\s*(?:->|→|=>|:|\bgives to\b)\s*/i);
        if (parts.length === 2 && parts[0] && parts[1]) {
            pairs.push({ giver: parts[0].trim(), receiver: parts[1].trim() });
        }
    }
    return pairs;
}

// --- Sound ---

// Festive sound effects synthesised with Web Audio (no audio files to download).
// The AudioContext factory is injected so tests can use a fake; without Web Audio it's silent.
class SoundService {
    constructor(createContext, createAudio) {
        this.createContext = createContext || SoundService.browserContext;
        this.createAudio = createAudio || SoundService.browserAudio;
        this.samples = {};
        this.enabled = true;
        this.ctx = undefined;
        this.master = null;
        this.keyOf = null;
        this.ratio = 1;
    }

    static browserContext() {
        const Ctor = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
        return Ctor ? new Ctor() : null;
    }

    static browserAudio(src) {
        return typeof Audio === 'function' ? new Audio(src) : null;
    }

    // Effects that are recordings rather than made here: a real animal sounds like one.
    // `gain` sets it beside the made effects. Where a recording cannot play (no <audio>, no
    // Web Audio) the made effect of the same name is heard instead.
    static get SAMPLES() {
        return {
            // A ewe calling, and another answering further off: "Corner of a sheep field in
            // summer" by earthcalling (public domain, Wikimedia Commons), cut and cleaned by
            // art/sound_sheep.py.
            sheep: { src: 'assets/sound-sheep.mp3', gain: 0.16 },
        };
    }

    setEnabled(on) {
        this.enabled = Boolean(on);
    }

    isEnabled() {
        return this.enabled;
    }

    // The effects are written in C major. `keyOf()` names the key of the music playing (a
    // note such as 'Bb', or null when none is), and each effect is moved into it, so its bells
    // never sound sour over the music.
    follow(keyOf) {
        this.keyOf = typeof keyOf === 'function' ? keyOf : null;
    }

    // The nearest move from C to a key, in semitones (-6 to +5); 0 for no key or an unknown one.
    static shift(key) {
        const m = /^([A-G])([#b]?)$/.exec(key || '');
        if (!m) return 0;
        const n = ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
        return n >= 6 ? n - 12 : n;
    }

    context() {
        if (this.ctx === undefined) {
            try {
                this.ctx = this.createContext() || null;
            } catch (_) {
                this.ctx = null;
            }
        }
        if (this.ctx && this.ctx.state === 'suspended' && this.ctx.resume) {
            this.ctx.resume().catch(() => { });
        }
        return this.ctx;
    }

    // One shared mix bus: every effect -> master -> (soft room reverb) -> gentle
    // low-pass -> compressor -> speakers. Keeps effects warm and never harsh or loud.
    bus() {
        if (this.master) return this.master;
        const ctx = this.ctx;
        let out = ctx.destination;
        if (ctx.createDynamicsCompressor) {
            const comp = ctx.createDynamicsCompressor();
            const set = (param, v) => { if (param) param.value = v; };
            set(comp.threshold, -20);
            set(comp.knee, 14);
            set(comp.ratio, 3);
            set(comp.attack, 0.004);
            set(comp.release, 0.25);
            comp.connect(ctx.destination);
            out = comp;
        }
        const warm = ctx.createBiquadFilter();
        warm.type = 'lowpass';
        warm.frequency.value = 6500;
        warm.Q.value = 0.5;
        warm.connect(out);

        const master = ctx.createGain();
        master.gain.value = 0.9;
        master.connect(warm);
        if (ctx.createConvolver) {
            const room = ctx.createConvolver();
            room.buffer = this.roomImpulse(1.8);
            const send = ctx.createGain();
            send.gain.value = 0.22;
            master.connect(send);
            send.connect(room);
            room.connect(warm);
        }
        this.master = master;
        return master;
    }

    // A decaying stereo noise tail: a small, soft room.
    roomImpulse(seconds) {
        const ctx = this.ctx;
        const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
        const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
        for (let ch = 0; ch < 2; ch++) {
            const data = buffer.getChannelData(ch);
            for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3);
        }
        return buffer;
    }

    // Gets a recording ready before it is wanted (the Advent door does, while it creaks).
    prepare(name) {
        if (this.enabled && SoundService.SAMPLES[name]) this.sample(name);
    }

    // The player for a recording, made once and sent through the shared bus (so it has the
    // same room and limiter as everything else); null where that cannot be done.
    sample(name) {
        if (name in this.samples) return this.samples[name];
        const spec = SoundService.SAMPLES[name];
        let player = null;
        try {
            const ctx = this.context();
            const audio = ctx && ctx.createMediaElementSource ? this.createAudio(spec.src) : null;
            if (audio) {
                audio.preload = 'auto';
                // Not to be had (offline before it was ever kept): the made effect, from then on.
                if (typeof audio.addEventListener === 'function') audio.addEventListener('error', () => { this.samples[name] = null; });
                const level = ctx.createGain();
                level.gain.value = spec.gain;
                ctx.createMediaElementSource(audio).connect(level).connect(this.bus());
                player = audio;
            }
        } catch (_) {
            player = null;
        }
        this.samples[name] = player;
        return player;
    }

    play(name) {
        if (!this.enabled) return;
        const recording = SoundService.SAMPLES[name] ? this.sample(name) : null;
        if (recording) {
            try {
                recording.currentTime = 0;
                const playing = recording.play();
                if (playing && typeof playing.catch === 'function') playing.catch(() => { });
            } catch (_) { }
            return;
        }
        const effect = SoundService.EFFECTS[name];
        if (!effect) return;
        const ctx = this.context();
        if (!ctx) return;
        let key = null;
        try { key = this.keyOf ? this.keyOf() : null; } catch (_) { }
        this.ratio = Math.pow(2, SoundService.shift(key) / 12);
        try {
            this.bus();
            effect(this, ctx.currentTime);
        } catch (_) { }
    }

    // A single enveloped oscillator note with a soft attack.
    // `out` sends it somewhere other than the shared bus (the carol has its own fader).
    tone(t, { freq, endFreq, dur = 0.3, type = 'sine', gain = 0.1, attack = 0.012, out }) {
        const ctx = this.ctx;
        const osc = ctx.createOscillator();
        const amp = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq * this.ratio, t);
        if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq * this.ratio, t + dur);
        amp.gain.setValueAtTime(0.0001, t);
        amp.gain.linearRampToValueAtTime(gain, t + attack);
        amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(amp).connect(out || this.bus());
        osc.start(t);
        osc.stop(t + dur + 0.05);
    }

    // A soft glockenspiel / music-box bell: a few sine partials, the higher ones fading faster.
    bell(t, freq, { gain = 0.06, dur = 1.6, out } = {}) {
        [[1, 1, 1], [2, 0.3, 0.55], [3, 0.12, 0.35], [4.2, 0.05, 0.22]].forEach(([ratio, level, life]) =>
            this.tone(t, { freq: freq * ratio, dur: dur * life, gain: gain * level, attack: 0.006, out }));
    }

    // A church bell: a deep hum under the struck note, with the slightly sour overtones that
    // make a cast bell sound like one, ringing on for several seconds.
    churchBell(t, freq, gain = 0.07) {
        [[0.5, 0.5, 1], [1, 1, 0.8], [1.19, 0.45, 0.6], [1.5, 0.3, 0.45], [2, 0.5, 0.4], [2.51, 0.16, 0.25], [3.01, 0.12, 0.2]]
            .forEach(([ratio, level, life]) =>
                this.tone(t, { freq: freq * ratio, dur: 5.5 * life, gain: gain * level, attack: 0.004 }));
        this.noise(t, { dur: 0.05, gain: gain * 0.25, freq: 1800, q: 0.7, attack: 0.002 });
    }

    // Filtered white noise: bells' shimmer, sizzle, air, brushes.
    noise(t, { dur = 0.2, gain = 0.05, type = 'bandpass', freq = 4000, endFreq, q = 1, attack = 0.01 }) {
        const ctx = this.ctx;
        const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
        const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        const filter = ctx.createBiquadFilter();
        filter.type = type;
        filter.frequency.setValueAtTime(freq, t);
        if (endFreq) filter.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
        filter.Q.value = q;
        const amp = ctx.createGain();
        amp.gain.setValueAtTime(0.0001, t);
        amp.gain.linearRampToValueAtTime(gain, t + attack);
        amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(filter).connect(amp).connect(this.bus());
        src.start(t);
        src.stop(t + dur + 0.05);
    }

    // The pitch of a note by name: 'A4' is 440 Hz, 'G#4' the semitone below it.
    static pitch(name) {
        const m = /^([A-G])(#?)(\d)$/.exec(name);
        if (!m) return 0;
        const semis = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 }[m[1]] + (m[2] ? 1 : 0) + (Number(m[3]) - 4) * 12;
        return 440 * Math.pow(2, semis / 12);
    }

    // Plays a melody on music-box bells: `score` is 'note beats note beats …', `beat` seconds each.
    static tune(s, t, beat, score) {
        const parts = score.trim().split(/\s+/);
        let at = t;
        for (let i = 0; i + 1 < parts.length; i += 2) {
            const beats = Number(parts[i + 1]);
            s.bell(at, SoundService.pitch(parts[i]), { gain: 0.045, dur: Math.max(1.2, beats * beat * 2.2) });
            at += beats * beat;
        }
        return at - t;
    }

    static get EFFECTS() {
        // Notes (Hz) from C major. SoundService moves them into the key of the music playing
        // (follow, MusicService.key), so every effect sits nicely over it.
        const C5 = 523.25, E5 = 659.25, G5 = 783.99, C6 = 1046.5, D6 = 1174.66, E6 = 1318.51, G6 = 1567.98, C7 = 2093;
        return {
            // Sleigh bells: a light shimmer under a rising glockenspiel arpeggio.
            jingle: (s, t) => {
                for (let i = 0; i < 8; i++) {
                    s.noise(t + i * 0.12 + (i % 2) * 0.03, { dur: 0.08, gain: 0.018, freq: 6500, q: 1.6 });
                }
                [G5, C6, E6, G6].forEach((f, i) => s.bell(t + 0.05 + i * 0.15, f, { gain: 0.05, dur: 1.4 }));
            },
            // Spinning dreidel: a soft breath of air.
            whoosh: (s, t) => {
                s.noise(t, { dur: 0.8, gain: 0.05, freq: 300, endFreq: 1200, q: 0.8, attack: 0.25 });
            },
            // A warm two-note bell.
            chime: (s, t) => {
                s.bell(t, G5, { gain: 0.06, dur: 2.2 });
                s.bell(t + 0.12, D6, { gain: 0.035, dur: 2.0 });
            },
            // Latkes in the pan: a quiet, low sizzle.
            sizzle: (s, t) => {
                s.noise(t, { dur: 0.9, gain: 0.02, type: 'highpass', freq: 2500, attack: 0.15 });
                for (let i = 0; i < 5; i++) s.noise(t + 0.12 + i * 0.14, { dur: 0.03, gain: 0.012, freq: 4000, q: 2 });
            },
            // Gelt clinking: three small, rising bells.
            coins: (s, t) => {
                [C7, 2349.32, 2637.02].forEach((f, i) => s.bell(t + i * 0.11, f, { gain: 0.03, dur: 0.4 }));
            },
            // The reveal: a soft major chord that swells in, with a sparkle on top.
            tada: (s, t) => {
                [C5, E5, G5].forEach(f => s.tone(t, { freq: f, dur: 1.5, gain: 0.04, attack: 0.08 }));
                [C6, E6, G6, C7].forEach((f, i) => s.bell(t + 0.08 + i * 0.07, f, { gain: 0.03, dur: 1.2 }));
            },
            // Christmas has come: church bells ringing down the scale, three rounds, then one
            // last deep stroke.
            bells: (s, t) => {
                const peal = [392.0, 349.23, 329.63, 293.66, 261.63];           // G4 down to C4
                for (let round = 0; round < 3; round++) {
                    peal.forEach((f, i) => s.churchBell(t + round * 3.1 + i * 0.58, f, 0.05));
                }
                s.churchBell(t + 9.6, 130.81, 0.09);
            },
            // --- The Advent calendar (countdown.js, ADVENT_DAYS) ---
            // A door of the calendar: old hinges, the leaf coming to rest, a small bell.
            door: (s, t) => {
                s.noise(t, { dur: 1.1, gain: 0.03, freq: 170, endFreq: 420, q: 7, attack: 0.3 });
                s.tone(t + 1.0, { freq: 92, endFreq: 55, dur: 0.3, gain: 0.07, attack: 0.004 });
                s.bell(t + 1.25, G5, { gain: 0.035, dur: 2.4 });
            },
            // Night wind over the hills.
            wind: (s, t) => {
                s.noise(t, { dur: 4.2, gain: 0.035, freq: 360, endFreq: 820, q: 1.3, attack: 1.8 });
                s.noise(t + 1.6, { dur: 3.4, gain: 0.02, freq: 900, endFreq: 500, q: 2, attack: 1.4 });
            },
            // A ewe calling, and a lamb answering further off. (Made here only where the
            // recording in SAMPLES cannot play.)
            sheep: (s, t) => {
                const bleat = (at, freq, gain) => {
                    for (let i = 0; i < 9; i++) {
                        s.tone(at + i * 0.075, { freq: freq * (i % 2 ? 1.05 : 1), endFreq: freq * 0.92, dur: 0.11, type: 'sawtooth', gain: gain * (1 - i / 14), attack: 0.02 });
                    }
                };
                bleat(t, 330, 0.018);
                bleat(t + 1.5, 520, 0.01);
            },
            // A harp run rising: an angel's coming.
            harp: (s, t) => {
                s.noise(t, { dur: 2.6, gain: 0.012, type: 'highpass', freq: 5000, attack: 1.0 });
                [C5, E5, G5, C6, E6, G6, C7].forEach((f, i) => s.bell(t + 0.2 + i * 0.13, f, { gain: 0.04, dur: 2.6 }));
            },
            // Three knocks at a door.
            knock: (s, t) => {
                [0, 0.3, 0.6].forEach(at => {
                    s.tone(t + at, { freq: 170, endFreq: 110, dur: 0.1, gain: 0.09, attack: 0.003 });
                    s.noise(t + at, { dur: 0.04, gain: 0.03, freq: 900, q: 0.8, attack: 0.002 });
                });
            },
            // Feet on a dry road.
            footsteps: (s, t) => {
                [0, 0.55, 1.1, 1.65, 2.2].forEach((at, i) =>
                    s.noise(t + at, { dur: 0.13, gain: 0.03 - i * 0.003, type: 'lowpass', freq: 520, q: 0.7, attack: 0.01 }));
            },
            // A donkey's hooves on stone, unhurried.
            hooves: (s, t) => {
                [0, 0.22, 0.75, 0.97, 1.5, 1.72, 2.25, 2.47].forEach((at, i) => {
                    s.tone(t + at, { freq: i % 2 ? 620 : 760, endFreq: 300, dur: 0.06, gain: 0.035, attack: 0.002 });
                    s.noise(t + at, { dur: 0.03, gain: 0.015, freq: 1500, q: 1.2, attack: 0.002 });
                });
            },
            // The watch fire: a low breath and a few small cracks.
            fire: (s, t) => {
                s.noise(t, { dur: 3.6, gain: 0.02, type: 'lowpass', freq: 380, attack: 0.8 });
                [0.4, 0.9, 1.25, 1.9, 2.3, 2.95].forEach((at, i) =>
                    s.noise(t + at, { dur: 0.025, gain: 0.03, freq: 2400 + (i % 3) * 900, q: 3, attack: 0.001 }));
            },
            // Four notes falling, as for a child asleep.
            lullaby: (s, t) => {
                [E6, D6, C6, G5].forEach((f, i) => s.bell(t + i * 0.62, f, { gain: 0.04, dur: 2.6 }));
            },
            // The heavenly host: a chord that opens slowly, with bells above it.
            glory: (s, t) => {
                [C5, E5, G5, C6].forEach(f => s.tone(t, { freq: f, dur: 4.2, gain: 0.028, attack: 1.4 }));
                [G6, E6, C7, G6, C7].forEach((f, i) => s.bell(t + 0.9 + i * 0.3, f, { gain: 0.025, dur: 2.2 }));
            },
            // A few bars of a carol on music-box bells, behind the last doors of Advent.
            'carol-manger': (s, t) => SoundService.tune(s, t, 0.5,          // Away in a Manger
                'G5 1 G5 1.5 F5 .5 E5 1 E5 1 D5 1 C5 1 C5 1 B4 1 A4 1 G4 3'),
            'carol-noel': (s, t) => SoundService.tune(s, t, 0.5,            // The First Nowell
                'E5 .5 D5 .5 C5 1.5 D5 .5 E5 .5 F5 .5 G5 2 A5 .5 B5 .5 C6 1 B5 1 A5 1 G5 3'),
            'carol-child': (s, t) => SoundService.tune(s, t, 0.46,          // What Child Is This
                'A4 1 C5 2 D5 1 E5 1.5 F5 .5 E5 1 D5 2 B4 1 G4 1.5 A4 .5 B4 1 C5 2 A4 1 A4 1.5 G#4 .5 A4 1 B4 2 G#4 1 E4 3'),
            'carol-town': (s, t) => SoundService.tune(s, t, 0.55,           // O Little Town of Bethlehem
                'E5 1 E5 1 E5 1 D#5 1 E5 1 G5 1 F5 1 A4 1 D5 1 C5 1 B4 .5 C5 .5 D5 1 G4 3'),
            'carol-angels': (s, t) => SoundService.tune(s, t, 0.5,          // Angels We Have Heard on High
                'E5 1 E5 1 E5 1 G5 1 G5 1.5 F5 .5 E5 2 E5 1 D5 1 E5 1 G5 1 E5 1.5 D5 .5 C5 3'),
            'carol-joy': (s, t) => SoundService.tune(s, t, 0.5,             // Joy to the World
                'C6 1 B5 .75 A5 .25 G5 1.5 F5 .5 E5 1 D5 1 C5 1.5 G5 .5 A5 1.5 A5 .5 B5 1.5 B5 .5 C6 3'),
            // A gentle wooden tap for button clicks.
            tick: (s, t) => {
                s.tone(t, { freq: 880, dur: 0.07, gain: 0.05, attack: 0.003 });
            },
            // Brushes on a snare, swelling softly (before each party-mode reveal).
            drumroll: (s, t) => {
                for (let i = 0; i < 26; i++) {
                    s.noise(t + i * 0.045, { dur: 0.06, gain: 0.012 + i * 0.0016, freq: 900, q: 0.6 });
                }
            },
        };
    }
}

// Quiet looping background music (an <audio> element, created on first use).
// Browsers only allow playback after the visitor clicks or presses a key, so
// UIManager calls start() then. Fades in and out instead of cutting.
class MusicService {
    static get VOLUME() {
        return 0.16;
    }

    static get TRACKS() {
        // One calm track suits both themes; give Hanukkah its own file here to switch per theme.
        // `countdown` is the Christmas countdown's own music (Silent Night), see setPlace.
        return {
            christmas: 'assets/music-christmas.mp3',
            hanukkah: 'assets/music-christmas.mp3',
            countdown: 'assets/music-silent-night.mp3',
        };
    }

    // The music people can pick from (UIManager remembers the pick). `gain` evens out how loud
    // the recordings are: each was measured (average level, second by second) and brought
    // to that of the calm track, so changing the music never jumps in volume. `key` is the major
    // key the sound effects play in over it (SoundService.follow), measured from the recording
    // (its notes, and the chord it ends on): God Rest Ye is in D minor, and F major has its notes.
    static get CHOICES() {
        return [
            { id: 'calm', title: 'Calm Christmas music', note: 'Guitar, piano and bells', src: 'assets/music-christmas.mp3', gain: 1, key: 'G' },
            { id: 'silent-night', title: 'Silent Night', note: 'MarloweMusic', src: 'assets/music-silent-night.mp3', gain: 0.91, key: 'Bb' },
            { id: 'silent-night-2', title: 'Silent Night', note: 'MatthewMikeMusic', src: 'assets/music-silent-night-2.mp3', gain: 1.3, key: 'C' },
            { id: 'o-holy-night', title: 'O Holy Night', note: 'Music for Videos', src: 'assets/music-o-holy-night.mp3', gain: 0.67, key: 'C' },
            { id: 'o-holy-night-violin', title: 'O Holy Night', note: 'Violin and piano · Art Roseman', src: 'assets/music-o-holy-night-violin.mp3', gain: 1.15, key: 'C' },
            { id: 'god-rest-ye', title: 'God Rest Ye Merry Gentlemen', note: 'MatthewMikeMusic', src: 'assets/music-god-rest-ye.mp3', gain: 1.1, key: 'F' },
            { id: 'en-attendant-noel', title: 'En attendant Noël', note: 'Jean-Paul V', src: 'assets/music-en-attendant-noel.mp3', gain: 1.1, key: 'D' },
        ];
    }

    // 'auto' (the theme's music, and the countdown's own there), 'all' (every choice in turn,
    // everywhere), or one choice's id (that piece, everywhere).
    static get AUTO() { return 'auto'; }
    static get ALL() { return 'all'; }

    constructor(createAudio, tracks, choices) {
        this.createAudio = createAudio || MusicService.browserAudio;
        this.tracks = tracks || MusicService.TRACKS;
        this.list = choices || MusicService.CHOICES;
        this.choice = MusicService.AUTO;
        this.turn = 0;
        this.enabled = true;
        this.started = false;
        this.theme = 'christmas';
        this.place = null;
        this.audio = null;
        this.src = null;
        this.fades = new Map();
    }

    choices() {
        return this.list.slice();
    }

    getChoice() {
        return this.choice;
    }

    // Picks the music. Anything unknown means 'auto'. Choosing 'all' carries on from the piece
    // already playing, if it is one of them, rather than starting over.
    setChoice(id) {
        const known = id === MusicService.ALL || this.list.some(c => c.id === id);
        this.choice = known ? id : MusicService.AUTO;
        if (this.choice === MusicService.ALL) {
            const at = this.list.findIndex(c => c.src === this.src);
            this.turn = at >= 0 ? at : 0;
        }
        this.retune();
    }

    static browserAudio(src) {
        return typeof Audio === 'function' ? new Audio(src) : null;
    }

    isEnabled() {
        return this.enabled;
    }

    setEnabled(on) {
        this.enabled = Boolean(on);
        if (!this.enabled) this.fadeOut(this.audio);
        else if (this.started) this.play();
    }

    start() {
        this.started = true;
        if (this.enabled) this.play();
    }

    setTheme(theme) {
        this.theme = theme === 'hanukkah' ? 'hanukkah' : 'christmas';
        this.retune();
    }

    // A part of the page with music of its own ('countdown'); null goes back to the theme's.
    setPlace(place) {
        this.place = place || null;
        this.retune();
    }

    // The track that should be playing: the one picked; else the place's own if it has one,
    // else the theme's.
    track() {
        if (this.choice === MusicService.ALL && this.list.length) return this.list[this.turn % this.list.length].src;
        const picked = this.list.find(c => c.id === this.choice);
        if (picked) return picked.src;
        return (this.place && this.tracks[this.place]) || this.tracks[this.theme];
    }

    // The key of the music playing now (CHOICES' key), or null when none is.
    key() {
        if (!this.enabled || !this.audio) return null;
        const known = this.list.find(c => c.src === this.src);
        return (known && known.key) || null;
    }

    // How loud this track plays (see CHOICES' gain).
    level(src) {
        const known = this.list.find(c => c.src === src);
        return MusicService.VOLUME * (known ? known.gain : 1);
    }

    // Fades over to the right track if a different one is playing.
    retune() {
        if (!this.audio) return;
        if (this.src === this.track()) {
            this.audio.loop = this.choice !== MusicService.ALL;
            return;
        }
        this.fadeOut(this.audio);
        this.audio = null;
        if (this.started && this.enabled) this.play();
    }

    play() {
        const src = this.track();
        if (!this.audio) {
            try {
                this.audio = this.createAudio(src) || null;
            } catch (_) {
                this.audio = null;
            }
            if (!this.audio) return;
            this.src = src;
            this.audio.preload = 'auto';
            this.audio.volume = 0.01;
            const audio = this.audio;
            if (typeof audio.addEventListener === 'function') audio.addEventListener('ended', () => this.next(audio));
        }
        this.audio.loop = this.choice !== MusicService.ALL;
        try {
            const p = this.audio.play();
            if (p && typeof p.catch === 'function') p.catch(() => { });
        } catch (_) { }
        this.fade(this.audio, this.level(this.src), 3000);
    }

    // Playing them all in turn: when one piece ends, the next begins.
    next(audio) {
        if (audio !== this.audio || this.choice !== MusicService.ALL) return;
        clearInterval(this.fades.get(audio));
        this.fades.delete(audio);
        this.turn = (this.turn + 1) % Math.max(1, this.list.length);
        this.audio = null;
        if (this.started && this.enabled) this.play();
    }

    // Steps the music back for `ms` (a carol is being played over it), then lets it return.
    duck(ms) {
        const audio = this.audio;
        if (!audio || !this.enabled) return;
        this.fade(audio, this.level(this.src) * 0.15, 1500);
        clearTimeout(this.ducked);
        this.ducked = setTimeout(() => {
            if (this.enabled && this.audio === audio) this.fade(audio, this.level(this.src), 4000);
        }, ms);
    }

    fadeOut(audio) {
        if (audio) this.fade(audio, 0, 1200, () => audio.pause());
    }

    fade(audio, to, ms, done) {
        clearInterval(this.fades.get(audio));
        const from = audio.volume;
        const steps = Math.max(1, Math.round(ms / 100));
        let i = 0;
        const id = setInterval(() => {
            i++;
            audio.volume = Math.min(1, Math.max(0, from + (to - from) * (i / steps)));
            if (i >= steps) {
                clearInterval(id);
                this.fades.delete(audio);
                if (done) done();
            }
        }, 100);
        this.fades.set(audio, id);
    }
}

// --- Music menu ---

// The list of music to pick from, opened by a button beside a music switch (on the page and on
// each countdown). source: { choices(), getChoice() } (a MusicService); onPick(id) is called
// with the piece chosen. Built with createElement only. Stores nothing: whoever handles onPick
// remembers the choice.
class MusicMenu {
    static get AUTO_TEXT() {
        return { title: 'Our pick for each screen', note: 'Calm music, and Silent Night on the Christmas countdown' };
    }

    constructor({ button, panel, source, onPick, doc }) {
        this.button = button || null;
        this.panel = panel || null;
        this.source = source || null;
        this.onPick = typeof onPick === 'function' ? onPick : () => { };
        this.doc = doc || (typeof document !== 'undefined' ? document : null);
        if (!this.button || !this.panel || !this.source || !this.doc) return;
        this.panel.hidden = true;
        this.panel.setAttribute('role', 'menu');
        this.panel.setAttribute('aria-label', 'Choose the music');
        this.button.setAttribute('aria-haspopup', 'menu');
        this.button.setAttribute('aria-expanded', 'false');
        if (this.panel.id) this.button.setAttribute('aria-controls', this.panel.id);
        this.button.addEventListener('click', () => (this.isOpen() ? this.close(true) : this.open()));
        this.onOutside = e => {
            if (!this.panel.contains(e.target) && !this.button.contains(e.target)) this.close(false);
        };
        // Captured, so Escape shuts this menu and not the countdown screen behind it.
        this.onKey = e => {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                this.close(true);
            } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && this.panel.contains(e.target)) {
                e.preventDefault();
                this.step(e.key === 'ArrowDown' ? 1 : -1);
            }
        };
    }

    isOpen() {
        return Boolean(this.panel && !this.panel.hidden);
    }

    // Every way to pick: our pick, each piece, all of them in turn.
    entries() {
        const pieces = this.source.choices();
        return [
            { id: MusicService.AUTO, ...MusicMenu.AUTO_TEXT },
            ...pieces.map(c => ({ id: c.id, title: c.title, note: c.note })),
            { id: MusicService.ALL, title: 'All of them, one after another', note: `All ${pieces.length} pieces in turn` },
        ];
    }

    render() {
        const current = this.source.getChoice();
        this.panel.replaceChildren();
        const heading = this.doc.createElement('p');
        heading.className = 'music-menu-title';
        heading.textContent = 'Music';
        this.panel.appendChild(heading);
        this.entries().forEach(entry => {
            const item = this.doc.createElement('button');
            item.type = 'button';
            item.className = 'music-menu-item';
            item.dataset.choice = entry.id;
            item.setAttribute('role', 'menuitemradio');
            item.setAttribute('aria-checked', String(entry.id === current));
            const title = this.doc.createElement('span');
            title.className = 'music-menu-name';
            title.textContent = entry.title;
            const note = this.doc.createElement('span');
            note.className = 'music-menu-note';
            note.textContent = entry.note;
            item.append(title, note);
            item.addEventListener('click', () => {
                this.onPick(entry.id);
                this.close(true);
            });
            this.panel.appendChild(item);
        });
    }

    open() {
        this.render();
        this.panel.hidden = false;
        this.button.setAttribute('aria-expanded', 'true');
        this.doc.addEventListener('pointerdown', this.onOutside, true);
        this.doc.addEventListener('keydown', this.onKey, true);
        const checked = this.panel.querySelector('[aria-checked="true"]') || this.panel.querySelector('button');
        if (checked) checked.focus();
    }

    close(refocus) {
        if (!this.isOpen()) return;
        this.panel.hidden = true;
        this.button.setAttribute('aria-expanded', 'false');
        this.doc.removeEventListener('pointerdown', this.onOutside, true);
        this.doc.removeEventListener('keydown', this.onKey, true);
        if (refocus) this.button.focus();
    }

    step(by) {
        const items = Array.from(this.panel.querySelectorAll('button'));
        const at = items.indexOf(this.doc.activeElement);
        const next = items[(at + by + items.length) % items.length];
        if (next) next.focus();
    }
}

// --- New version banner ---

// Tells someone with the page open that a new version has been published, and offers to
// reload. Opening the page always gets the latest version (sw.js is network first), so this is
// for a page left open across a release, such as a countdown left running on a television.
//
// How it knows: every release changes sw.js (its RELEASE line, scripts/release.js). The browser
// is asked to look at sw.js again now and then (`registration.update()`: the site's own file,
// nothing sent); when it has changed, a new worker is installed and the page hears it
// (`updatefound`, then the new worker's state reaching `installed`). That is enough: the new
// worker may well have to wait before it takes over (it does while the countdown's film or
// music is still streaming through the old one), but reloading gets the new files regardless.
// Two new workers are not a new release:
//  - the first one ever, on a first visit (there was no worker before it);
//  - the one this page's own registration finds as it opens, for a release the page has just
//    loaded.
// GitHub Pages lets a browser reuse a file for 10 minutes, so the banner waits until the page
// has been open that long: a reload sooner could be handed the old files again.
class UpdateWatch {
    static get CHECK_EVERY() { return 60 * 60 * 1000; }   // an hour, while the page stays open
    static get MIN_GAP() { return 5 * 60 * 1000; }        // no closer together than this
    static get OPENING() { return 30 * 1000; }            // a new worker this soon is the page's own
    static get SETTLE() { return 10 * 60 * 1000; }        // GitHub Pages' cache time

    // banner: { root, reload, dismiss } elements; reload(): reloads the page; now(): the time
    // in ms; doc: the document.
    constructor({ banner, reload, now, doc } = {}) {
        this.banner = banner || {};
        this.reload = typeof reload === 'function' ? reload : () => { };
        this.now = typeof now === 'function' ? now : () => Date.now();
        this.doc = doc || (typeof document !== 'undefined' ? document : null);
        this.openedAt = this.now();
        this.registration = null;
        this.own = null;
        this.lastCheck = this.openedAt;
        this.showing = null;
        if (this.banner.reload) this.banner.reload.addEventListener('click', () => this.reload());
        if (this.banner.dismiss) this.banner.dismiss.addEventListener('click', () => this.hide());
    }

    // Called with the registration once sw.js is registered.
    watch(registration) {
        if (!registration || typeof registration.addEventListener !== 'function' || this.registration) return;
        this.registration = registration;
        this.own = registration.installing || registration.waiting || null;   // found as the page opened
        registration.addEventListener('updatefound', () => this.found(registration.installing, Boolean(registration.active)));
        setInterval(() => this.check(), UpdateWatch.CHECK_EVERY);
        if (this.doc) this.doc.addEventListener('visibilitychange', () => { if (!this.doc.hidden) this.check(); });
    }

    // Asks the browser to look at sw.js again (not more often than MIN_GAP).
    check() {
        if (!this.registration || this.now() - this.lastCheck < UpdateWatch.MIN_GAP) return;
        this.lastCheck = this.now();
        try {
            const p = this.registration.update();
            if (p && typeof p.catch === 'function') p.catch(() => { });
        } catch (_) { }
    }

    // A new worker is being installed. `replacing`: there was one before it.
    found(worker, replacing) {
        if (!worker || worker === this.own || !replacing) return;
        if (this.now() - this.openedAt < UpdateWatch.OPENING) return;
        const settled = () => ['installed', 'activating', 'activated'].includes(worker.state);
        if (settled()) {
            this.ready();
            return;
        }
        const onState = () => {
            if (settled()) {
                worker.removeEventListener('statechange', onState);
                this.ready();
            } else if (worker.state === 'redundant') {
                worker.removeEventListener('statechange', onState);   // it failed to install: nothing new
            }
        };
        worker.addEventListener('statechange', onState);
    }

    ready() {
        clearTimeout(this.showing);
        const wait = Math.max(0, this.openedAt + UpdateWatch.SETTLE - this.now());
        this.showing = setTimeout(() => this.show(), wait);
    }

    show() {
        if (this.banner.root) this.banner.root.hidden = false;
    }

    hide() {
        if (this.banner.root) this.banner.root.hidden = true;
    }
}

// --- Snow ---

// Falling snow behind the gift picker, drawn on a canvas: three depths of soft flakes drifting
// on a light wind. setLevel(0..1) says how hard it is snowing (see ChristmasCountdown.snowLevel
// in countdown.js: it grows steadily over the 30 days before Christmas). The Christmas
// countdown itself shows Bethlehem and has no snow.
class SnowField {
    constructor(canvas) {
        this.canvas = canvas || null;
        this.ctx = SnowField.context(this.canvas);
        this.level = 0;
        this.w = 0;
        this.h = 0;
        this.layers = [];
        this.sprite = null;
        this.frame = null;
    }

    static context(canvas) {
        try {
            return canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
        } catch (_) {
            return null;
        }
    }

    setLevel(level) {
        this.level = Math.min(1, Math.max(0, Number(level) || 0));
    }

    // How many of a layer's flakes fall at the current level: a quarter of them at the
    // lightest, all of them at the heaviest.
    falling(flakes) {
        return Math.round(flakes.length * (0.25 + 0.75 * this.level));
    }

    // Lays out enough flakes for the heaviest snowfall over a w x h area. The layout is the
    // same every time, so the snow does not jump when a window is resized.
    layout(width, height) {
        this.w = Math.max(1, Math.round(width));
        this.h = Math.max(1, Math.round(height));
        let seed = 20261225;
        const rnd = () => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return seed / 4294967296;
        };
        const area = Math.min(2.2, Math.max(0.35, (this.w * this.h) / (1280 * 720)));
        const make = (count, rMin, rMax, vMin, vMax, alpha) => ({
            alpha,
            flakes: Array.from({ length: Math.round(count * area) }, () => ({
                x: rnd() * this.w, y: rnd() * this.h,
                r: rMin + rnd() * (rMax - rMin),
                v: vMin + rnd() * (vMax - vMin),
                sway: 6 + rnd() * 22, f: 0.3 + rnd() * 0.9, phase: rnd() * Math.PI * 2,
            })),
        });
        this.layers = [
            make(440, 0.6, 1.3, 14, 28, 0.55),
            make(270, 1.3, 2.4, 32, 58, 0.8),
            make(95, 3, 6.5, 70, 125, 0.5),
        ];
    }

    softFlake() {
        if (this.sprite || typeof document === 'undefined') return this.sprite;
        const size = 32;
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = size;
        const ctx = SnowField.context(canvas);
        if (!ctx) return null;
        const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.25, 'rgba(255,255,255,0.75)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, size, size);
        this.sprite = canvas;
        return canvas;
    }

    // Paints the snow as it is `t` seconds in, onto any canvas context of the laid-out size.
    paint(ctx, t) {
        if (!ctx) return;
        const { w, h } = this;
        const sprite = this.softFlake();
        ctx.fillStyle = '#ffffff';
        this.layers.forEach((layer, depth) => {
            const soft = depth === 2 && sprite;
            const count = this.falling(layer.flakes);
            ctx.globalAlpha = layer.alpha;
            if (!soft) ctx.beginPath();
            for (let i = 0; i < count; i++) {
                const fl = layer.flakes[i];
                const y = (fl.y + t * fl.v) % (h + 20) - 10;
                const x = ((fl.x + Math.sin(t * fl.f + fl.phase) * fl.sway + t * fl.v * 0.12) % (w + 20) + w + 20) % (w + 20) - 10;
                if (soft) {
                    ctx.drawImage(sprite, x - fl.r * 2, y - fl.r * 2, fl.r * 4, fl.r * 4);
                } else {
                    ctx.moveTo(x + fl.r, y);
                    ctx.arc(x, y, fl.r, 0, Math.PI * 2);
                }
            }
            if (!soft) ctx.fill();
        });
        ctx.globalAlpha = 1;
    }

    // Sizes this field's own canvas to the window.
    fit(view) {
        if (!this.ctx) return;
        const dpr = Math.min(2, Math.max(1, view.devicePixelRatio || 1));
        const w = view.innerWidth;
        const h = view.innerHeight;
        this.canvas.width = Math.round(w * dpr);
        this.canvas.height = Math.round(h * dpr);
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.layout(w, h);
    }

    drawOwn(t) {
        if (!this.ctx) return;
        this.ctx.clearRect(0, 0, this.w, this.h);
        this.paint(this.ctx, t);
    }

    // Runs the snow behind the page. It rests while `paused()` is true (the countdown is
    // covering the page) and stands still for reduced-motion visitors.
    run(view, paused = () => false) {
        if (!this.ctx || !view || !view.requestAnimationFrame) return;
        this.fit(view);
        view.addEventListener('resize', () => {
            this.fit(view);
            this.drawOwn(30);
        });
        let still = false;
        try {
            still = Boolean(view.matchMedia && view.matchMedia('(prefers-reduced-motion: reduce)').matches);
        } catch (_) { }
        this.drawOwn(30);
        if (still) return;
        const loop = ms => {
            if (!paused()) this.drawOwn(ms / 1000);
            this.frame = view.requestAnimationFrame(loop);
        };
        this.frame = view.requestAnimationFrame(loop);
    }
}

// --- Analytics ---
// Google Analytics 4, on the live site only (owner decision 2026-11-17).
//
// This is the one place where third-party code is loaded and anything leaves the browser.
// Rules it keeps:
//   - Off unless GA_MEASUREMENT_ID is set AND the page is on GA_LIVE_HOST, so localhost,
//     file:// and test runs never load Google's script or reach the property.
//   - track() only sends events listed in EVENTS, with only the listed parameters, and each
//     value must be a number, a boolean or one of VALUES. Names, wishlists, family groups and
//     free text can therefore never be sent, whatever a caller passes.
//   - Every accepted event is also kept in `log` (newest last) so tests can read it.

// The site's Google tag. GTM-MF62QPXB is the tag Google issued for this site; it reports to the
// GA4 property G-PE51JMC1XH. Set to '' to switch analytics off. A plain G-XXXXXXXXXX id also works.
const GA_MEASUREMENT_ID = 'GTM-MF62QPXB';
const GA_LIVE_HOST = 'zacharlan.github.io';

class AnalyticsService {
    constructor(options = {}) {
        this.measurementId = options.measurementId !== undefined ? options.measurementId : GA_MEASUREMENT_ID;
        this.global = options.global || (typeof window !== 'undefined' ? window : null);
        const hostname = options.hostname !== undefined
            ? options.hostname
            : (this.global && this.global.location ? this.global.location.hostname : '');
        this.live = AnalyticsService.ID_FORMAT.test(this.measurementId) && hostname === GA_LIVE_HOST;
        this.loadScript = options.loadScript || AnalyticsService.appendScript;
        this.log = [];
        this.send = null;
    }

    // Loads gtag.js and sends the page view. Does nothing when not live.
    start() {
        if (!this.live || this.send) return;
        const queue = this.global.dataLayer = this.global.dataLayer || [];
        // gtag.js only accepts the `arguments` object itself, not an array copy.
        this.send = function gtag() { queue.push(arguments); };
        this.send('js', new Date());
        // A GTM- tag carries its own configuration (as in Google's install snippet); a G- id
        // needs the config command.
        const selfConfigured = this.measurementId.startsWith('GTM-');
        if (!selfConfigured) this.send('config', this.measurementId);
        this.loadScript(`https://www.googletagmanager.com/${selfConfigured ? 'gtm.js' : 'gtag/js'}?id=${this.measurementId}`);
    }

    track(name, params = {}) {
        const allowedKeys = AnalyticsService.EVENTS[name];
        if (!allowedKeys) return;
        const clean = {};
        for (const key of allowedKeys) {
            const value = params[key];
            const safe = (typeof value === 'number' && Number.isFinite(value))
                || typeof value === 'boolean'
                || AnalyticsService.VALUES.includes(value);
            if (safe) clean[key] = value;
        }
        this.log.push({ name, params: clean });
        if (this.log.length > 50) this.log.shift();
        if (this.send) this.send('event', name, clean);
    }

    static appendScript(src) {
        const script = document.createElement('script');
        script.async = true;
        script.src = src;
        document.head.appendChild(script);
    }
}

AnalyticsService.ID_FORMAT = /^(G|GTM)-[A-Z0-9]{6,}$/;
// Event name -> the only parameters it may carry.
AnalyticsService.EVENTS = {
    draw_names: ['participants', 'theme'],
    share: ['method'],
    tour_start: [],
    demo_start: [],
    countdown_open: [],
    theme_change: ['theme'],
};
// The only strings that may be sent as a parameter value.
AnalyticsService.VALUES = ['christmas', 'hanukkah', 'copy', 'email', 'print', 'link'];

class AnimationService {
    constructor(sound) {
        this.sound = sound || null;
        this.overlay = document.getElementById('loadingOverlay');
        this.loadingText = document.getElementById('loadingText');
        this.giftIcon = document.getElementById('giftIcon');
        this.giftOpenIcon = document.getElementById('giftOpenIcon');
        this.hanukkahContainer = document.getElementById('hanukkahContainer');
        this.hanukkahIcon = document.getElementById('hanukkahIcon');
        this.menorahIcon = document.getElementById('menorahIcon');
        this.menorahFlames = document.querySelector('.menorah-flames');
        this.latkeIcon = document.getElementById('latkeIcon');
        this.geltIcon = document.getElementById('geltIcon');
    }

    static get MESSAGES() {
        return {
            christmas: [
                'Checking the Naughty List...',
                'Checking it twice...',
                'Wrapping gifts...',
                'Here they come!'
            ],
            hanukkah: [
                'Spinning the Dreidel...',
                'Lighting the Menorah...',
                'Frying Latkes...',
                'Counting Gelt...'
            ]
        };
    }

    sfx(name) {
        if (this.sound) this.sound.play(name);
    }

    play(theme, callback) {
        const isHanukkah = theme === 'hanukkah';
        this.sfx(isHanukkah ? 'whoosh' : 'jingle');
        this.overlay.classList.remove('hidden');
        this.overlay.style.display = 'flex';

        this.resetChristmasState();
        this.resetHanukkahState();
        if (this.hanukkahContainer) this.hanukkahContainer.classList.remove('pop-out');

        if (isHanukkah) {
            this.giftIcon.classList.add('hidden');
            if (this.hanukkahContainer) this.hanukkahContainer.classList.remove('hidden');
            if (this.hanukkahIcon) this.hanukkahIcon.classList.add('spin');
        } else {
            if (this.hanukkahContainer) this.hanukkahContainer.classList.add('hidden');
            this.giftIcon.classList.remove('hidden');
        }

        const messages = AnimationService.MESSAGES[isHanukkah ? 'hanukkah' : 'christmas'];
        let step = 0;
        this.loadingText.textContent = messages[0];

        const interval = setInterval(() => {
            step++;
            if (step < messages.length) {
                this.loadingText.textContent = messages[step];
                if (isHanukkah) {
                    this.showHanukkahStep(step);
                    this.sfx(['', 'chime', 'sizzle', 'coins'][step]);
                } else if (step === messages.length - 1) {
                    this.openGift();
                    this.sfx('chime');
                } else {
                    this.sfx('tick');
                }
                return;
            }

            clearInterval(interval);
            this.sfx('tada');
            if (isHanukkah) {
                if (this.hanukkahContainer) this.hanukkahContainer.classList.add('pop-out');
            } else {
                this.giftIcon.classList.add('pop-out');
                if (this.giftOpenIcon) this.giftOpenIcon.classList.add('pop-out');
            }

            setTimeout(() => {
                this.overlay.classList.add('hidden');
                this.overlay.style.display = '';
                if (isHanukkah) this.resetHanukkahState();
                if (callback) callback();
            }, 500);
        }, 800);
    }

    openGift() {
        if (!this.giftOpenIcon) return;
        this.giftIcon.classList.add('hidden');
        this.giftOpenIcon.classList.remove('hidden');
    }

    showHanukkahStep(step) {
        if (step === 1) {
            if (this.hanukkahIcon) {
                this.hanukkahIcon.classList.add('hidden');
                this.hanukkahIcon.classList.remove('spin');
            }
            if (this.menorahIcon) this.menorahIcon.classList.remove('hidden');
            if (this.menorahFlames) this.menorahFlames.classList.remove('hidden');
        }
        if (step === 2) {
            if (this.menorahIcon) this.menorahIcon.classList.add('hidden');
            if (this.latkeIcon) {
                this.latkeIcon.style.opacity = '1';
                this.latkeIcon.classList.add('sizzle');
            }
        }
        if (step === 3) {
            if (this.latkeIcon) {
                this.latkeIcon.style.opacity = '0';
                this.latkeIcon.classList.remove('sizzle');
            }
            if (this.geltIcon) this.geltIcon.style.opacity = '1';
        }
    }

    resetChristmasState() {
        this.giftIcon.classList.remove('pop-out');
        if (this.giftOpenIcon) {
            this.giftOpenIcon.classList.remove('pop-out');
            this.giftOpenIcon.classList.add('hidden');
        }
    }

    resetHanukkahState() {
        if (this.latkeIcon) {
            this.latkeIcon.style.opacity = '0';
            this.latkeIcon.classList.remove('sizzle');
        }
        if (this.geltIcon) this.geltIcon.style.opacity = '0';
        if (this.menorahIcon) this.menorahIcon.classList.add('hidden');
        if (this.menorahFlames) this.menorahFlames.classList.add('hidden');
        if (this.hanukkahIcon) {
            this.hanukkahIcon.classList.remove('spin');
            this.hanukkahIcon.classList.remove('hidden');
        }
    }
}

// --- Event details (budget, date, countdown) ---

// Pure formatting helpers; "today" is always passed in so tests can pick the day.
class EventDetails {
    static formatBudget(raw) {
        const text = String(raw || '').trim();
        if (!text) return '';
        return /^\d+(\.\d+)?$/.test(text) ? `$${text}` : text;
    }

    static parseDate(iso) {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
        if (!m) return null;
        const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
        return Number.isNaN(d.getTime()) ? null : d;
    }

    static daysUntil(iso, today) {
        const target = EventDetails.parseDate(iso);
        if (!target) return null;
        const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
        return Math.round((target - start) / 86400000);
    }

    static formatDate(iso) {
        const d = EventDetails.parseDate(iso);
        return d ? d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : '';
    }

    static describe({ budget, date } = {}, today) {
        const budgetText = EventDetails.formatBudget(budget);
        const days = EventDetails.daysUntil(date, today);
        let countdown = '';
        if (days !== null && days >= 0) {
            countdown = days === 0 ? "Today's the day! 🎉" : days === 1 ? 'Tomorrow!' : `${days} days to go`;
        }
        return {
            budget: budgetText ? `${budgetText} limit` : '',
            date: EventDetails.formatDate(date),
            countdown,
        };
    }

    static summaryLine({ budget, date } = {}) {
        const parts = [];
        const b = EventDetails.formatBudget(budget);
        const d = EventDetails.formatDate(date);
        if (b) parts.push(`Budget: ${b}`);
        if (d) parts.push(`Exchange: ${d}`);
        return parts.join(' · ');
    }
}

// --- Bulk import parsing ---

// Turns pasted text into people. People are separated by commas or new lines.
// Each person is "First [Middle] Last" with an optional [Family Group] and {Wishlist}.
// A [group] or {wishlist} on its own (e.g. "Ann Frost, [Frost 1],") belongs to the
// person just before it. A trailing number stays with the surname ("Zac Harlan 1").
function parseBulkList(text) {
    const people = [];
    let last = null;
    for (const raw of String(text).split(/[,\n\r]+/)) {
        let segment = raw.trim();
        if (!segment) continue;

        let group = '';
        const groupMatch = segment.match(/\[(.*?)\]/);
        if (groupMatch) {
            group = groupMatch[1].trim();
            segment = segment.replace(groupMatch[0], ' ');
        }
        let wishlist = '';
        const wishMatch = segment.match(/\{(.*?)\}/);
        if (wishMatch) {
            wishlist = wishMatch[1].trim();
            segment = segment.replace(wishMatch[0], ' ');
        }

        const parts = segment.split(/\s+/).filter(Boolean);
        if (parts.length === 0) {
            // A stand-alone [group] / {wishlist} belongs to the previous person.
            if (last) {
                if (group && !last.group) last.group = group;
                if (wishlist && !last.wishlist) last.wishlist = wishlist;
            }
            continue;
        }
        if (parts.length < 2) {
            last = null; // not a full name, so a following [group] must not attach to someone else
            continue;
        }
        const takesNumber = parts.length >= 3 && /^\d+$/.test(parts[parts.length - 1]);
        const lastName = parts.splice(takesNumber ? -2 : -1).join(' ');
        last = { firstName: parts.join(' '), lastName, group, wishlist };
        people.push(last);
    }
    return people;
}

// --- Party reveal mode ---

// Full-screen, one-at-a-time reveal for showing on a TV at the party:
// giver -> drumroll while the gift shakes -> gift opens, receiver + confetti.
class PartyReveal {
    static get DRUMROLL_MS() {
        return 1300;
    }

    constructor(sound) {
        this.sound = sound || null;
        this.items = [];
        this.index = 0;
        this.revealed = false;
        this.finished = false;
        this.timer = null;
        const $ = (id) => document.getElementById(id);
        this.overlay = $('partyOverlay');
        if (!this.overlay) return;
        this.progress = $('partyProgress');
        this.card = $('partyCard');
        this.giver = $('partyGiver');
        this.giftClosed = $('partyGiftClosed');
        this.giftOpen = $('partyGiftOpen');
        this.receiver = $('partyReceiver');
        this.wishlist = $('partyWishlist');
        this.finale = $('partyFinale');
        this.confetti = $('partyConfetti');
        this.prevBtn = $('partyPrev');
        this.nextBtn = $('partyNext');
        this.closeBtn = $('partyClose');

        if (this.nextBtn) this.nextBtn.addEventListener('click', () => this.next());
        if (this.prevBtn) this.prevBtn.addEventListener('click', () => this.prev());
        if (this.closeBtn) this.closeBtn.addEventListener('click', () => this.close());
        document.addEventListener('keydown', (e) => this.onKey(e));
    }

    isOpen() {
        return Boolean(this.overlay) && !this.overlay.classList.contains('hidden');
    }

    sfx(name) {
        if (this.sound) this.sound.play(name);
    }

    open(assignments) {
        if (!this.overlay || !Array.isArray(assignments) || assignments.length === 0) return;
        this.items = [...assignments];
        this.overlay.classList.remove('hidden');
        document.body.classList.add('party-mode');
        this.show(0);
        if (this.nextBtn) this.nextBtn.focus();
    }

    close() {
        this.cancel();
        if (!this.overlay) return;
        this.overlay.classList.add('hidden');
        document.body.classList.remove('party-mode');
    }

    cancel() {
        if (this.timer) clearTimeout(this.timer);
        this.timer = null;
    }

    onKey(e) {
        if (!this.isOpen()) return;
        if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            this.next();
        } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            this.prev();
        } else if (e.key === 'Escape') {
            this.close();
        }
    }

    show(i, { alreadyRevealed = false } = {}) {
        this.cancel();
        this.index = i;
        this.revealed = false;
        this.finished = false;
        const pair = this.items[i];
        this.card.classList.remove('hidden');
        this.finale.classList.add('hidden');
        this.progress.textContent = `${i + 1} of ${this.items.length}`;
        this.giver.textContent = pair.giver.getFullName();
        this.receiver.classList.add('hidden');
        this.wishlist.classList.add('hidden');
        this.giftOpen.classList.add('hidden');
        this.giftClosed.classList.remove('hidden');
        this.confetti.replaceChildren();
        if (this.prevBtn) this.prevBtn.disabled = i === 0;
        if (this.nextBtn) this.nextBtn.textContent = 'Reveal ▶';

        if (alreadyRevealed) {
            this.reveal({ quiet: true });
            return;
        }
        this.sfx('drumroll');
        this.timer = setTimeout(() => this.reveal(), PartyReveal.DRUMROLL_MS);
    }

    reveal({ quiet = false } = {}) {
        this.cancel();
        this.revealed = true;
        const pair = this.items[this.index];
        this.receiver.textContent = pair.receiver.getFullName();
        this.receiver.classList.remove('hidden');
        if (pair.receiver.wishlist) {
            this.wishlist.textContent = `🎁 Wishlist: ${pair.receiver.wishlist}`;
            this.wishlist.classList.remove('hidden');
        }
        this.giftClosed.classList.add('hidden');
        this.giftOpen.classList.remove('hidden');
        if (this.nextBtn) this.nextBtn.textContent = this.index === this.items.length - 1 ? 'Finish 🎉' : 'Next ▶';
        if (!quiet) {
            this.sfx('tada');
            this.burstConfetti();
        }
    }

    next() {
        if (!this.isOpen()) return;
        if (this.finished) {
            this.close();
            return;
        }
        if (!this.revealed) {
            this.reveal();
        } else if (this.index < this.items.length - 1) {
            this.show(this.index + 1);
        } else {
            this.showFinale();
        }
    }

    prev() {
        if (!this.isOpen()) return;
        if (this.finished) {
            this.show(this.items.length - 1, { alreadyRevealed: true });
        } else if (this.index > 0) {
            this.show(this.index - 1, { alreadyRevealed: true });
        }
    }

    showFinale() {
        this.cancel();
        this.finished = true;
        this.card.classList.add('hidden');
        this.finale.classList.remove('hidden');
        this.progress.textContent = `All ${this.items.length} revealed`;
        if (this.prevBtn) this.prevBtn.disabled = false;
        if (this.nextBtn) this.nextBtn.textContent = 'Done';
        this.sfx('chime');
        this.burstConfetti(80);
    }

    burstConfetti(count = 48) {
        const colors = ['#ff4d5e', '#ffd166', '#3ddc84', '#5fb4ff', '#ffffff', '#f5c45a'];
        const pieces = [];
        for (let i = 0; i < count; i++) {
            const piece = el('i', 'confetti-piece');
            piece.style.setProperty('--x', `${Math.round(Math.random() * 100)}vw`);
            piece.style.setProperty('--drift', `${Math.round(Math.random() * 30 - 15)}vw`);
            piece.style.setProperty('--delay', `${(Math.random() * 0.4).toFixed(2)}s`);
            piece.style.setProperty('--spin', `${Math.round(Math.random() * 720 - 360)}deg`);
            piece.style.setProperty('--c', colors[i % colors.length]);
            pieces.push(piece);
        }
        this.confetti.replaceChildren(...pieces);
    }
}

// --- Guided tour ---

// The walkthrough shown by "How it works". A step without a target (or whose target
// is hidden right now) is shown as a centered card.
const TOUR_STEPS = [
    {
        title: 'Welcome! 🎄',
        text: 'This quick tour shows you how to run your gift exchange. It takes about a minute. Use Next and Back, or the arrow keys.'
    },
    {
        target: '.input-group',
        title: 'Add everyone',
        text: 'Type a first and last name, then press Add (or Enter). Family group and wishlist are optional: open them with “+ Family group or wishlist”.'
    },
    {
        target: '#groupInput',
        title: 'Keep families apart',
        text: 'People in the same family group never draw each other. Leave it blank and the last name is used. Two households with the same surname? Use “Smith 1” and “Smith 2”.'
    },
    {
        target: '#toggleBulkBtn',
        title: 'Got a long list?',
        text: 'Bulk import lets you paste everyone at once, one per line or separated by commas. Add [Family] or {wishlist} after a name.'
    },
    {
        target: '#toggleSettingsBtn',
        title: 'Settings',
        text: 'Pick a Christmas or Hanukkah theme, set a budget and exchange date (a countdown appears at the top), and avoid repeating last year’s matches.'
    },
    {
        target: '.list-section',
        title: 'Your list',
        text: 'Everyone you add appears here as a gift tag, coloured by family. Remove someone with ✕. The list is saved in this browser only, so names never leave your device.'
    },
    {
        target: '#shuffleBtn',
        title: 'Shuffle & assign',
        text: 'With at least two people on the list, press this. Everyone gets someone to buy for, never themselves or their own family.'
    },
    {
        target: '#resultsSection',
        title: 'Share the results',
        text: 'After the shuffle you can reveal matches one at a time on the TV (Party reveal), print gift tags, email or copy the list, or reshuffle.'
    },
    {
        target: '#modeSwitch',
        title: 'Playing white elephant?',
        text: 'Turn on “Show Bad Santa” in Settings and a switch appears here. In Bad Santa everyone draws a number, then opens a gift or steals one. The app keeps track of turns and steals.'
    },
    {
        target: '.audio-controls',
        title: 'Music & sound',
        text: 'Soft holiday music plays in the background, and gentle bells chime during the shuffle. Tap the note to turn the music off, or the bell to mute the sound effects.'
    },
    {
        title: 'You’re all set! 🎁',
        text: 'Start by adding the first name. You can replay this tour any time with “How it works” at the top of the page.'
    }
];

// The pretend family for "See a demo": invented names, never saved.
// [first name, last name, wishlist]
const DEMO_FAMILY = [
    ['Holly', 'Winter', 'Cosy socks'], ['Nick', 'Winter', 'A good book'],
    ['Joy', 'Frost', 'Hot chocolate'], ['Jack', 'Frost', ''],
    ['Carol', 'Bell', 'Candles'], ['Noel', 'Bell', 'A board game'],
    ['Ivy', 'Snow', ''], ['Robin', 'Snow', 'Chocolate'],
];

// Spotlight walkthrough: dims the page, highlights one element per step and shows a
// card with Back / Next / Skip. Knows nothing about people; UIManager owns "seen" state.
class GuidedTour {
    static get PAD() {
        return 8; // space between the target and the spotlight edge
    }

    constructor(steps) {
        this.steps = Array.isArray(steps) ? steps : TOUR_STEPS;
        this.index = 0;
        this.onClose = null;
        this.returnFocus = null;
        const $ = (id) => document.getElementById(id);
        this.overlay = $('tourOverlay');
        if (!this.overlay) return;
        this.spotlight = $('tourSpotlight');
        this.card = $('tourCard');
        this.progress = $('tourProgress');
        this.title = $('tourTitle');
        this.text = $('tourText');
        this.prevBtn = $('tourPrev');
        this.nextBtn = $('tourNext');
        this.skipBtn = $('tourSkip');

        this.nextBtn.addEventListener('click', () => this.next());
        this.prevBtn.addEventListener('click', () => this.prev());
        this.skipBtn.addEventListener('click', () => this.close());
        document.addEventListener('keydown', (e) => this.onKey(e));
        const reposition = () => {
            if (this.isOpen()) this.place();
        };
        window.addEventListener('resize', reposition);
        window.addEventListener('scroll', reposition, { passive: true });
    }

    isOpen() {
        return Boolean(this.overlay) && !this.overlay.classList.contains('hidden');
    }

    start() {
        if (!this.overlay || this.steps.length === 0) return;
        this.returnFocus = document.activeElement;
        this.overlay.classList.remove('hidden');
        document.body.classList.add('tour-open');
        this.show(0);
    }

    close() {
        if (!this.isOpen()) return;
        const completed = this.index === this.steps.length - 1;
        this.overlay.classList.add('hidden');
        document.body.classList.remove('tour-open');
        if (this.returnFocus && typeof this.returnFocus.focus === 'function') this.returnFocus.focus();
        if (this.onClose) this.onClose({ completed });
    }

    next() {
        if (!this.isOpen()) return;
        if (this.index < this.steps.length - 1) this.show(this.index + 1);
        else this.close();
    }

    prev() {
        if (this.isOpen() && this.index > 0) this.show(this.index - 1);
    }

    onKey(e) {
        if (!this.isOpen()) return;
        if (e.key === 'ArrowRight') {
            e.preventDefault();
            this.next();
        } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            this.prev();
        } else if (e.key === 'Escape') {
            this.close();
        } else if (e.key === 'Tab') {
            this.trapFocus(e);
        }
    }

    // Keep keyboard focus on the card's buttons while the page behind is dimmed.
    trapFocus(e) {
        const buttons = [this.skipBtn, this.prevBtn, this.nextBtn].filter(b => !b.disabled);
        const at = buttons.indexOf(document.activeElement);
        const step = e.shiftKey ? -1 : 1;
        e.preventDefault();
        buttons[(at + step + buttons.length) % buttons.length].focus();
    }

    show(i) {
        this.index = i;
        const step = this.steps[i];
        this.progress.textContent = `${i + 1} of ${this.steps.length}`;
        this.title.textContent = step.title;
        this.text.textContent = step.text;
        this.prevBtn.disabled = i === 0;
        this.nextBtn.textContent = i === this.steps.length - 1 ? 'Let’s go!' : 'Next';

        const target = this.targetFor(step);
        if (target && typeof target.scrollIntoView === 'function') {
            const reduce = typeof window.matchMedia === 'function' &&
                window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            target.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
        }
        this.place();
        this.nextBtn.focus();
    }

    // The step's element, if it is on the page and visible right now.
    targetFor(step) {
        if (!step.target) return null;
        const node = document.querySelector(step.target);
        if (!node) return null;
        const r = node.getBoundingClientRect();
        return r.width > 0 && r.height > 0 ? node : null;
    }

    place() {
        const target = this.targetFor(this.steps[this.index]);
        this.overlay.classList.toggle('tour-centered', !target);
        this.spotlight.classList.toggle('hidden', !target);
        if (!target) {
            this.card.style.top = '';
            this.card.style.left = '';
            return;
        }

        const pad = GuidedTour.PAD;
        const r = target.getBoundingClientRect();
        Object.assign(this.spotlight.style, {
            top: `${r.top - pad}px`,
            left: `${r.left - pad}px`,
            width: `${r.width + pad * 2}px`,
            height: `${r.height + pad * 2}px`
        });

        // Card goes below the spotlight if it fits, else above, else pinned to the bottom.
        const gap = 14;
        const margin = 12;
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const cardW = this.card.offsetWidth;
        const cardH = this.card.offsetHeight;
        const below = r.bottom + pad + gap;
        const above = r.top - pad - gap - cardH;
        let top;
        if (below + cardH <= vh - margin) top = below;
        else if (above >= margin) top = above;
        else top = vh - cardH - margin;
        const centre = r.left + r.width / 2 - cardW / 2;
        const left = Math.min(Math.max(centre, margin), Math.max(margin, vw - cardW - margin));
        this.card.style.top = `${Math.max(margin, top)}px`;
        this.card.style.left = `${left}px`;
    }
}

// Create an element with a class and (text-only) content.
function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

class UIManager {
    constructor(exchangeService, animationService, participantStore, matchHistory, soundService, partyReveal, guidedTour, musicService, analyticsService) {
        this.exchangeService = exchangeService;
        // Off by default: only the app wiring at the bottom of this file passes a live one.
        this.analytics = analyticsService || new AnalyticsService({ measurementId: '' });
        this.music = musicService || null;
        this.tour = guidedTour || new GuidedTour(TOUR_STEPS);
        this.sound = soundService || null;
        this.partyReveal = partyReveal || new PartyReveal(this.sound);
        this.print = () => window.print();
        this.lastAssignments = [];
        this.animationService = animationService;
        this.participantStore = participantStore || new ParticipantStore(UIManager.browserStorage());
        this.matchHistory = matchHistory || new MatchHistory(UIManager.browserStorage());
        this.confirm = (message) => window.confirm(message);

        this.STORAGE_KEY_CORE_FAMILIES = 'giftExchange.coreFamilies';
        this.STORAGE_KEY_THEME = 'giftExchange.theme';
        this.STORAGE_KEY_BUDGET = 'giftExchange.budget';
        this.STORAGE_KEY_DATE = 'giftExchange.date';
        this.STORAGE_KEY_AVOID_REPEATS = 'giftExchange.avoidRepeats';
        this.STORAGE_KEY_SOUND = 'giftExchange.sound';
        this.STORAGE_KEY_TOUR_SEEN = 'giftExchange.tourSeen';
        this.STORAGE_KEY_SHOW_BAD_SANTA = 'giftExchange.showBadSanta';
        this.STORAGE_KEY_MUSIC = 'giftExchange.music';
        this.STORAGE_KEY_MUSIC_TRACK = 'giftExchange.musicTrack';
        this.STORAGE_KEY_GUARANTEED = 'giftExchange.guaranteedMatches';
        this.now = () => new Date();

        // Elements
        this.firstNameInput = document.getElementById('firstNameInput');
        this.lastNameInput = document.getElementById('lastNameInput');
        this.groupInput = document.getElementById('groupInput');
        this.wishlistInput = document.getElementById('wishlistInput');
        this.addBtn = document.getElementById('addBtn');
        this.moreFields = document.getElementById('moreFields');
        this.moreFieldsBtn = document.getElementById('moreFieldsBtn');
        this.demoBtn = document.getElementById('demoBtn');
        this.demoNote = document.getElementById('demoNote');
        this.demoEndBtn = document.getElementById('demoEndBtn');
        this.demo = false;             // true while the pretend family is on screen
        this.tourSeen = false;
        this.nameList = document.getElementById('nameList');
        this.shuffleBtn = document.getElementById('shuffleBtn');
        this.resetBtn = document.getElementById('resetBtn');
        this.resultsSection = document.getElementById('resultsSection');
        this.resultsList = document.getElementById('resultsList');
        this.errorMsg = document.getElementById('errorMsg');

        // Bulk Import Elements
        this.toggleBulkBtn = document.getElementById('toggleBulkBtn');
        this.bulkSection = document.getElementById('bulkSection');
        this.bulkInput = document.getElementById('bulkInput');
        this.importBtn = document.getElementById('importBtn');

        // Settings Elements
        this.toggleSettingsBtn = document.getElementById('toggleSettingsBtn');
        this.settingsSection = document.getElementById('settingsSection');
        this.coreFamiliesInput = document.getElementById('coreFamiliesInput');
        this.saveCoreFamiliesBtn = document.getElementById('saveCoreFamiliesBtn');
        this.themeSelect = document.getElementById('themeSelect');
        this.budgetInput = document.getElementById('budgetInput');
        this.exchangeDateInput = document.getElementById('exchangeDateInput');
        this.eventBanner = document.getElementById('eventBanner');
        this.avoidRepeatsToggle = document.getElementById('avoidRepeatsToggle');
        this.showBadSantaToggle = document.getElementById('showBadSantaToggle');
        this.lastYearInput = document.getElementById('lastYearInput');
        this.repeatNote = document.getElementById('repeatNote');
        this.guaranteedInput = document.getElementById('guaranteedInput');
        this.soundToggle = document.getElementById('soundToggle');
        this.musicToggle = document.getElementById('musicToggle');
        this.musicPick = document.getElementById('musicPick');
        this.musicMenu = document.getElementById('musicMenu');
        this.partyBtn = document.getElementById('partyBtn');
        this.printBtn = document.getElementById('printBtn');
        this.printSheet = document.getElementById('printSheet');

        // List chrome (optional elements)
        this.nameCount = document.getElementById('nameCount');
        this.emptyState = document.getElementById('emptyState');
        this.clearListBtn = document.getElementById('clearListBtn');

        this.initSettings();

        // Extra Buttons
        this.reshuffleBtn = document.getElementById('reshuffleBtn');
        this.emailBtn = document.getElementById('emailBtn');
        this.copyBtn = document.getElementById('copyBtn');

        this.initEventListeners();
        this.initTour();
        this.initMusic();
        this.restoreParticipants();
        this.updateButtons();
        this.analytics.start();
    }

    // "How it works" walkthrough. First-time visitors get an invite (never an
    // uninvited pop-up); finishing, skipping or declining it hides the invite for good.
    initTour() {
        this.tourBtn = document.getElementById('tourBtn');
        this.tourInvite = document.getElementById('tourInvite');
        const inviteStart = document.getElementById('tourInviteStart');
        const inviteDismiss = document.getElementById('tourInviteDismiss');

        this.tour.onClose = () => this.markTourSeen();
        if (this.tourBtn) this.tourBtn.addEventListener('click', () => this.startTour());
        if (inviteStart) inviteStart.addEventListener('click', () => this.startTour());
        if (inviteDismiss) inviteDismiss.addEventListener('click', () => this.markTourSeen());

        try {
            this.tourSeen = localStorage.getItem(this.STORAGE_KEY_TOUR_SEEN) === '1';
        } catch (_) { }
        this.updateInvite();

        if (this.demoBtn) this.demoBtn.addEventListener('click', () => this.startDemo());
        if (this.demoEndBtn) this.demoEndBtn.addEventListener('click', () => this.endDemo());
    }

    // The "New here?" box (demo and tour) is for a first visit with an empty list.
    updateInvite() {
        if (!this.tourInvite) return;
        const empty = this.exchangeService.getPeople().length === 0;
        this.tourInvite.classList.toggle('hidden', this.tourSeen || this.demo || !empty);
    }

    // "See a demo": a pretend family is added and their names are drawn, so a first-time
    // visitor sees the reveal before typing anything. Nothing about it is saved — not the
    // names, not the matches — and "Start my own list" (or Start over) clears it away.
    startDemo() {
        if (this.demo || this.exchangeService.getPeople().length > 0) return;
        if (document.body.dataset.mode === 'bad-santa') {
            const back = document.querySelector('#modeSwitch [data-mode="secret-santa"]');
            if (back) back.click();
        }
        this.demo = true;
        for (const [first, last, wishlist] of DEMO_FAMILY) this.exchangeService.addPerson(first, last, '', wishlist);
        this.renderList();
        this.updateButtons();
        this.analytics.track('demo_start');
        this.handleShuffle();
    }

    endDemo() {
        if (!this.demo) return;
        this.demo = false;
        this.exchangeService.clearPeople();
        this.lastAssignments = [];
        this.resetView();
        this.renderList();
        this.updateButtons();
        this.markTourSeen();
        this.firstNameInput.focus();
    }

    // Family group and wishlist are optional, so they are tucked away until asked for.
    setMoreFields(open) {
        if (!this.moreFields) return;
        this.moreFields.classList.toggle('hidden', !open);
        if (this.moreFieldsBtn) {
            this.moreFieldsBtn.setAttribute('aria-expanded', String(open));
            this.moreFieldsBtn.textContent = open ? '− Hide family group and wishlist' : '+ Family group or wishlist';
        }
    }

    moreFieldsOpen() {
        return !this.moreFields || !this.moreFields.classList.contains('hidden');
    }

    startTour() {
        // The tour walks through Secret Santa, so leave Bad Santa mode first.
        if (document.body.dataset.mode === 'bad-santa') {
            const back = document.querySelector('#modeSwitch [data-mode="secret-santa"]');
            if (back) back.click();
        }
        if (this.tourInvite) this.tourInvite.classList.add('hidden');
        this.setMoreFields(true);          // the tour points at the family group box
        this.analytics.track('tour_start');
        this.tour.start();
    }

    markTourSeen() {
        this.tourSeen = true;
        if (this.tourInvite) this.tourInvite.classList.add('hidden');
        try {
            localStorage.setItem(this.STORAGE_KEY_TOUR_SEEN, '1');
        } catch (_) { }
    }

    static browserStorage() {
        try {
            return window.localStorage;
        } catch (_) {
            return null;
        }
    }

    restoreParticipants() {
        this.exchangeService.loadRecords(this.participantStore.load());
        // A list that already uses family groups or wishlists opens with those boxes showing.
        const used = this.exchangeService.getPeople().some(p =>
            p.wishlist || String(p.familyGroup || '').toLowerCase() !== String(p.lastName || '').toLowerCase());
        this.setMoreFields(used);
        this.renderList();
    }

    saveParticipants() {
        if (this.demo) return;             // the pretend family is never written to storage
        this.participantStore.save(this.exchangeService.toRecords());
    }

    handleClearList() {
        const count = this.exchangeService.getPeople().length;
        if (count === 0) return;
        if (!this.confirm(`Remove all ${count} people from the list?`)) return;
        this.exchangeService.clearPeople();
        this.participantStore.clear();
        this.resetView();
        this.renderList();
        this.updateButtons();
    }

    initEventListeners() {
        // Add Name
        this.addBtn.addEventListener('click', () => this.handleAddName());

        // Inputs Enter Key
        this.firstNameInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.lastNameInput.focus();
        });
        this.lastNameInput.addEventListener('keypress', (e) => {
            if (e.key !== 'Enter') return;
            if (this.moreFieldsOpen()) this.groupInput.focus();
            else this.handleAddName();
        });
        if (this.moreFieldsBtn) {
            this.moreFieldsBtn.addEventListener('click', () => {
                const open = !this.moreFieldsOpen();
                this.setMoreFields(open);
                if (open) this.groupInput.focus();
            });
        }
        this.groupInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.wishlistInput.focus();
        });
        this.wishlistInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.handleAddName();
        });

        // Shuffle
        this.shuffleBtn.addEventListener('click', () => this.handleShuffle());

        // Reset
        this.resetBtn.addEventListener('click', () => (this.demo ? this.endDemo() : this.resetView()));

        // Reshuffle
        if (this.reshuffleBtn) {
            this.reshuffleBtn.addEventListener('click', () => this.handleShuffle());
        }

        // Copy
        if (this.copyBtn) {
            this.copyBtn.addEventListener('click', () => this.handleCopy());
        }

        // Email
        if (this.emailBtn) {
            this.emailBtn.addEventListener('click', () => this.handleEmail());
        }

        // Bulk Import
        if (this.toggleBulkBtn) {
            this.toggleBulkBtn.addEventListener('click', () => {
                this.bulkSection.classList.toggle('hidden');
                if (!this.bulkSection.classList.contains('hidden')) {
                    this.bulkInput.focus();
                }
            });
        }
        if (this.importBtn) {
            this.importBtn.addEventListener('click', () => this.handleBulkImport());
        }

        // Settings
        if (this.toggleSettingsBtn) {
            this.toggleSettingsBtn.addEventListener('click', () => {
                this.settingsSection.classList.toggle('hidden');
                if (!this.settingsSection.classList.contains('hidden') && this.coreFamiliesInput) {
                    this.coreFamiliesInput.focus();
                }
            });
        }
        if (this.saveCoreFamiliesBtn) {
            this.saveCoreFamiliesBtn.addEventListener('click', () => this.handleSaveSettings());
        }

        if (this.clearListBtn) {
            this.clearListBtn.addEventListener('click', () => this.handleClearList());
        }

        if (this.printBtn) {
            this.printBtn.addEventListener('click', () => this.handlePrintTags());
        }

        if (this.partyBtn) {
            this.partyBtn.addEventListener('click', () => this.partyReveal.open(this.lastAssignments));
        }

        if (this.soundToggle && this.sound) {
            this.soundToggle.addEventListener('click', () => {
                this.sound.setEnabled(!this.sound.isEnabled());
                try {
                    localStorage.setItem(this.STORAGE_KEY_SOUND, this.sound.isEnabled() ? 'on' : 'off');
                } catch (_) { }
                this.renderSoundToggle();
                this.sound.play('tick');
            });
        }

        // Delete buttons (event delegation — no globals, no inline handlers)
        this.nameList.addEventListener('click', (e) => {
            const btn = e.target.closest('.delete-btn');
            if (btn && !btn.disabled) this.handleRemoveName(Number(btn.dataset.index));
        });

        // Show/hide Bad Santa applies (and saves) as soon as it's flipped
        if (this.showBadSantaToggle) {
            this.showBadSantaToggle.addEventListener('change', () => {
                const show = this.showBadSantaToggle.checked;
                this.applyBadSantaVisibility(show);
                try {
                    localStorage.setItem(this.STORAGE_KEY_SHOW_BAD_SANTA, show ? 'true' : 'false');
                } catch (_) { }
            });
        }

        // Theme applies as soon as it's picked
        if (this.themeSelect) {
            this.themeSelect.addEventListener('change', () => {
                this.applyTheme(this.themeSelect.value);
                this.analytics.track('theme_change', { theme: this.themeSelect.value });
                try {
                    localStorage.setItem(this.STORAGE_KEY_THEME, this.themeSelect.value);
                } catch (_) { }
            });
        }
    }

    applyTheme(theme) {
        document.body.dataset.theme = theme === 'hanukkah' ? 'hanukkah' : 'christmas';
        if (this.music) this.music.setTheme(document.body.dataset.theme);
    }

    initSettings() {
        // Load Core Families
        if (this.coreFamiliesInput) {
            let stored = null;
            try {
                stored = localStorage.getItem(this.STORAGE_KEY_CORE_FAMILIES);
            } catch (_) {
                stored = null;
            }

            if (stored) {
                const parsed = stored.split(',').map(s => s.trim()).filter(Boolean);
                this.exchangeService.setCoreFamilies(parsed);
            }

            this.coreFamiliesInput.value = this.exchangeService.getCoreFamilies().join(', ');
        }

        // Load Theme
        if (this.themeSelect) {
            try {
                const savedTheme = localStorage.getItem(this.STORAGE_KEY_THEME);
                if (savedTheme) {
                    this.themeSelect.value = savedTheme;
                }
            } catch (_) { }
            this.applyTheme(this.themeSelect.value);
        }

        // Load budget + exchange date
        try {
            if (this.budgetInput) this.budgetInput.value = localStorage.getItem(this.STORAGE_KEY_BUDGET) || '';
            if (this.exchangeDateInput) this.exchangeDateInput.value = localStorage.getItem(this.STORAGE_KEY_DATE) || '';
        } catch (_) { }
        this.renderEventBanner();

        // Sound on/off
        if (this.sound) {
            let saved = null;
            try { saved = localStorage.getItem(this.STORAGE_KEY_SOUND); } catch (_) { }
            this.sound.setEnabled(saved !== 'off');
        }
        this.renderSoundToggle();

        // Bad Santa is opt-in: hidden unless turned on in Settings.
        let showBadSanta = false;
        try { showBadSanta = localStorage.getItem(this.STORAGE_KEY_SHOW_BAD_SANTA) === 'true'; } catch (_) { }
        if (this.showBadSantaToggle) this.showBadSantaToggle.checked = showBadSanta;
        this.applyBadSantaVisibility(showBadSanta);

        // Last year's matches
        if (this.avoidRepeatsToggle) {
            let saved = null;
            try { saved = localStorage.getItem(this.STORAGE_KEY_AVOID_REPEATS); } catch (_) { }
            this.avoidRepeatsToggle.checked = saved !== 'false';
        }
        if (this.lastYearInput) {
            this.lastYearInput.value = this.matchHistory.getYear(this.exchangeYear() - 1)
                .map(p => `${p.giver} -> ${p.receiver}`).join('\n');
        }

        // Guaranteed matches: kept as typed, saved as soon as the box changes
        if (this.guaranteedInput) {
            try { this.guaranteedInput.value = localStorage.getItem(this.STORAGE_KEY_GUARANTEED) || ''; } catch (_) { }
            this.guaranteedInput.addEventListener('change', () => this.saveGuaranteedMatches());
        }
    }

    saveGuaranteedMatches() {
        if (!this.guaranteedInput) return;
        try {
            if (this.guaranteedInput.value.trim()) {
                localStorage.setItem(this.STORAGE_KEY_GUARANTEED, this.guaranteedInput.value);
            } else {
                localStorage.removeItem(this.STORAGE_KEY_GUARANTEED);
            }
        } catch (_) { }
    }

    // The guaranteed matches typed in Settings. A line that is not "Giver -> Receiver"
    // is an error, never skipped: a guarantee must not be dropped silently.
    guaranteedMatches() {
        const lines = (this.guaranteedInput ? this.guaranteedInput.value : '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        return lines.map(line => {
            const [pair] = parseMatchLines(line);
            if (!pair) throw new Error(`Guaranteed match not understood: “${line}”. Write it as Giver -> Receiver.`);
            return pair;
        });
    }

    // CSS hides the mode switch and the game while body has .bad-santa-off,
    // whatever mode bad-santa.js restores.
    applyBadSantaVisibility(show) {
        document.body.classList.toggle('bad-santa-off', !show);
        if (!show && document.body.dataset.mode === 'bad-santa') {
            const back = document.querySelector('#modeSwitch [data-mode="secret-santa"]');
            if (back) back.click();
        }
    }

    // Background music: remembered on/off, follows the theme, and starts on the first
    // click or key press (browsers block autoplay). A first click on the music button
    // itself is a request to turn it off, so it doesn't start the music.
    initMusic() {
        if (!this.music) return;
        let saved = null;
        try { saved = localStorage.getItem(this.STORAGE_KEY_MUSIC); } catch (_) { }
        this.music.setEnabled(saved !== 'off');
        if (typeof this.music.setChoice === 'function') {
            let track = null;
            try { track = localStorage.getItem(this.STORAGE_KEY_MUSIC_TRACK); } catch (_) { }
            if (track) this.music.setChoice(track);
            if (this.musicPick && this.musicMenu) {
                this.musicPickMenu = new MusicMenu({ button: this.musicPick, panel: this.musicMenu, source: this.music, onPick: id => this.pickMusic(id) });
            }
        } else if (this.musicPick) {
            this.musicPick.hidden = true;
        }
        this.music.setTheme(document.body.dataset.theme === 'hanukkah' ? 'hanukkah' : 'christmas');
        this.renderMusicToggle();

        // The music switch and its menu are not a first interaction: the switch's first click
        // turns music off, and picking a piece starts that piece.
        const events = ['pointerdown', 'keydown'];
        const firstInteraction = (e) => {
            if (e.target && typeof e.target.closest === 'function' && e.target.closest('#musicToggle, #musicPick, #musicMenu')) return;
            events.forEach(name => document.removeEventListener(name, firstInteraction, true));
            this.music.start();
        };
        events.forEach(name => document.addEventListener(name, firstInteraction, true));

        if (this.musicToggle) this.musicToggle.addEventListener('click', () => this.toggleMusic());
    }

    // Turns the music on or off and remembers it. Returns the new setting. (The Christmas
    // countdown's own music button calls this too.)
    toggleMusic() {
        if (!this.music) return false;
        const on = !this.music.isEnabled();
        this.music.setEnabled(on);
        if (on) this.music.start();
        try {
            localStorage.setItem(this.STORAGE_KEY_MUSIC, on ? 'on' : 'off');
        } catch (_) { }
        this.renderMusicToggle();
        return on;
    }

    // Picks the music (see MusicService.CHOICES), remembers it, and plays it: choosing a piece
    // turns the music on if it was off. (The countdowns' music menus call this too.)
    pickMusic(id) {
        if (!this.music || typeof this.music.setChoice !== 'function') return;
        this.music.setChoice(id);
        try {
            localStorage.setItem(this.STORAGE_KEY_MUSIC_TRACK, this.music.getChoice());
        } catch (_) { }
        if (!this.music.isEnabled()) {
            this.music.setEnabled(true);
            try {
                localStorage.setItem(this.STORAGE_KEY_MUSIC, 'on');
            } catch (_) { }
        }
        this.music.start();
        this.renderMusicToggle();
    }

    renderMusicToggle() {
        if (!this.musicToggle || !this.music) return;
        const on = this.music.isEnabled();
        this.musicToggle.setAttribute('aria-pressed', String(on));
        this.musicToggle.setAttribute('aria-label', on ? 'Music on — click to turn it off' : 'Music off — click to turn it on');
        this.musicToggle.classList.toggle('muted', !on);
    }

    renderSoundToggle() {
        if (!this.soundToggle) return;
        const on = Boolean(this.sound && this.sound.isEnabled());
        this.soundToggle.setAttribute('aria-pressed', String(on));
        this.soundToggle.setAttribute('aria-label', on ? 'Sound on — click to mute' : 'Sound off — click to unmute');
        this.soundToggle.classList.toggle('muted', !on);       // the bell is crossed out in CSS
    }

    // The year this exchange belongs to: the exchange date's year, else this year.
    exchangeYear() {
        const date = EventDetails.parseDate(this.exchangeDateInput ? this.exchangeDateInput.value : '');
        return (date || this.now()).getFullYear();
    }

    eventDetails() {
        return {
            budget: this.budgetInput ? this.budgetInput.value : '',
            date: this.exchangeDateInput ? this.exchangeDateInput.value : '',
        };
    }

    renderEventBanner() {
        const info = EventDetails.describe(this.eventDetails(), this.now());
        if (!this.eventBanner) return;
        const pieces = [['🎁', info.budget], ['📅', info.date], ['⏳', info.countdown]].filter(([, text]) => text);
        this.eventBanner.replaceChildren(...pieces.map(([icon, text]) => {
            const chip = el('span', 'event-chip');
            chip.append(el('span', 'event-icon', icon), document.createTextNode(` ${text}`));
            return chip;
        }));
        this.eventBanner.classList.toggle('hidden', pieces.length === 0);
    }

    handleSaveSettings() {
        // Save Core Families
        if (this.coreFamiliesInput) {
            const raw = this.coreFamiliesInput.value || '';
            const parsed = raw.split(',').map(s => s.trim()).filter(Boolean);

            this.exchangeService.setCoreFamilies(parsed);
            this.coreFamiliesInput.value = this.exchangeService.getCoreFamilies().join(', ');

            try {
                if (this.coreFamiliesInput.value.trim()) {
                    localStorage.setItem(this.STORAGE_KEY_CORE_FAMILIES, this.coreFamiliesInput.value);
                } else {
                    localStorage.removeItem(this.STORAGE_KEY_CORE_FAMILIES);
                }
            } catch (_) { }
        }

        this.saveGuaranteedMatches();

        // Save last year's matches + the avoid-repeats choice
        if (this.lastYearInput) {
            this.matchHistory.saveYear(this.exchangeYear() - 1, parseMatchLines(this.lastYearInput.value));
        }
        if (this.avoidRepeatsToggle) {
            try {
                localStorage.setItem(this.STORAGE_KEY_AVOID_REPEATS, this.avoidRepeatsToggle.checked ? 'true' : 'false');
            } catch (_) { }
        }

        // Save budget + exchange date
        try {
            const { budget, date } = this.eventDetails();
            if (budget.trim()) localStorage.setItem(this.STORAGE_KEY_BUDGET, budget.trim());
            else localStorage.removeItem(this.STORAGE_KEY_BUDGET);
            if (date) localStorage.setItem(this.STORAGE_KEY_DATE, date);
            else localStorage.removeItem(this.STORAGE_KEY_DATE);
        } catch (_) { }
        this.renderEventBanner();

        // Save Theme
        if (this.themeSelect) {
            this.applyTheme(this.themeSelect.value);
            try {
                localStorage.setItem(this.STORAGE_KEY_THEME, this.themeSelect.value);
            } catch (_) { }
        }

        this.showError('Settings saved!');
        if (this.settingsSection) {
            this.settingsSection.classList.add('hidden');
        }
    }

    handleAddName() {
        const firstName = this.firstNameInput.value.trim();
        const lastName = this.lastNameInput.value.trim();
        const group = this.groupInput.value.trim();
        const wishlist = this.wishlistInput.value.trim();

        if (!firstName || !lastName) {
            this.showError('Please enter both First Name and Last Name.');
            return;
        }

        try {
            this.exchangeService.addPerson(firstName, lastName, group, wishlist);
            this.saveParticipants();
            this.firstNameInput.value = '';
            this.lastNameInput.value = '';
            this.groupInput.value = '';
            this.wishlistInput.value = '';
            this.errorMsg.classList.remove('visible');
            this.renderList();
            this.updateButtons();
            this.firstNameInput.focus();
        } catch (err) {
            this.showError(err.message);
        }
    }

    handleRemoveName(index) {
        this.exchangeService.removePerson(index);
        this.saveParticipants();
        this.renderList();
        this.updateButtons();
        if (!this.resultsSection.classList.contains('hidden')) {
            this.resetView();
        }
    }

    handleShuffle() {
        try {
            // The demo ignores the visitor's own rules (last year, guaranteed matches) and
            // leaves no trace in their history.
            const demo = this.demo;
            const avoiding = !demo && (!this.avoidRepeatsToggle || this.avoidRepeatsToggle.checked)
                ? this.matchHistory.getYear(this.exchangeYear() - 1)
                : [];
            this.exchangeService.setExcludedPairs(avoiding);
            this.exchangeService.setFixedPairs(demo ? [] : this.guaranteedMatches());

            // Pre-calculate to catch errors early
            const assignments = this.exchangeService.shuffleAndAssign();

            const theme = this.themeSelect ? this.themeSelect.value : 'christmas';

            if (!demo) this.analytics.track('draw_names', { participants: assignments.length, theme });

            // If successful, play animation then show results
            this.animationService.play(theme, () => {
                if (demo !== this.demo) return;                 // the demo was closed mid-animation
                this.displayResults(assignments);
                if (!demo) {
                    this.matchHistory.saveYear(this.exchangeYear(), assignments.map(a => ({
                        giver: a.giver.getFullName(),
                        receiver: a.receiver.getFullName()
                    })));
                }
                if (this.repeatNote) this.repeatNote.classList.toggle('hidden', avoiding.length === 0);
                this.scrollToResults();
            });
        } catch (err) {
            if (this.demo) this.endDemo();
            this.showError(err.message);
        }
    }

    handleBulkImport() {
        const rawText = this.bulkInput.value.trim();
        if (!rawText) return;

        let addedCount = 0;
        for (const entry of parseBulkList(rawText)) {
            try {
                this.exchangeService.addPerson(entry.firstName, entry.lastName, entry.group, entry.wishlist);
                addedCount++;
            } catch (_) {
                // Duplicates are skipped silently in bulk import.
            }
        }

        if (addedCount > 0) {
            this.saveParticipants();
            this.bulkInput.value = '';
            this.bulkSection.classList.add('hidden');
            this.renderList();
            this.updateButtons();
            this.showError(`Successfully imported ${addedCount} names.`);
            setTimeout(() => this.errorMsg.classList.remove('visible'), 3000);
        } else {
            this.showError('No valid names found to import.');
        }
    }

    resultLines() {
        const lines = [];
        document.querySelectorAll('.result-card').forEach(card => {
            const giver = card.querySelector('.giver').textContent;
            const receiver = card.querySelector('.receiver').textContent;
            let line = `${giver} -> ${receiver}`;
            const noteEl = card.querySelector('.wishlist-note');
            if (noteEl) {
                line += ` (${noteEl.textContent.trim()})`;
            }
            lines.push(line);
        });
        return lines;
    }

    shareText() {
        const summary = EventDetails.summaryLine(this.eventDetails());
        const lines = this.resultLines();
        return (summary ? [summary, '', ...lines] : lines).join('\n');
    }

    handleCopy() {
        const results = this.resultLines();
        if (results.length === 0) return;
        const textToCopy = this.shareText();
        this.analytics.track('share', { method: 'copy' });
        navigator.clipboard.writeText(textToCopy).then(() => {
            const originalText = this.copyBtn.textContent;
            this.copyBtn.textContent = 'Copied!';
            setTimeout(() => {
                this.copyBtn.textContent = originalText;
            }, 2000);
        }).catch(err => {
            this.showError('Failed to copy results.');
            console.error('Copy failed:', err);
        });
    }

    handleEmail() {
        const results = this.resultLines();

        if (results.length === 0) return;

        const subject = encodeURIComponent("Gift Exchange Assignments");
        const bodyContent = "Here are the Gift Exchange assignments:\n\n" + this.shareText() + "\n\nGenerated by the Gift Exchange Helper.";
        const body = encodeURIComponent(bodyContent);

        this.analytics.track('share', { method: 'email' });
        window.location.href = `mailto:?subject=${subject}&body=${body}`;
    }

    renderList() {
        const people = this.exchangeService.getPeople();
        this.nameList.replaceChildren(...people.map((person, index) => this.buildNameItem(person, index)));

        if (this.nameCount) this.nameCount.textContent = String(people.length);
        if (this.emptyState) this.emptyState.classList.toggle('hidden', people.length > 0);
        if (this.clearListBtn) this.clearListBtn.classList.toggle('hidden', people.length === 0 || this.demo);
        if (this.demoNote) this.demoNote.classList.toggle('hidden', !this.demo);
        this.updateInvite();
    }

    buildNameItem(person, index) {
        const li = el('li', 'name-item');
        li.style.setProperty('--tag', UIManager.tagColor(person.familyGroup));

        const main = el('span', 'name-main');
        main.append(el('span', 'person-name', person.getFullName()), el('small', 'person-group', person.getDisplayGroup()));
        if (person.wishlist) {
            const wish = el('span', 'wish-icon', '🎁');
            wish.title = person.wishlist;
            main.append(wish);
        }

        const del = el('button', 'delete-btn');
        del.type = 'button';
        del.dataset.index = String(index);
        del.setAttribute('aria-label', `Remove ${person.getFullName()}`);
        del.append(UIManager.closeIcon());

        li.append(main, del);
        return li;
    }

    // Same family group -> same tag colour, so households are easy to spot.
    static tagColor(group) {
        let hash = 0;
        for (const ch of String(group).toLowerCase()) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
        return `hsl(${hash % 360} 75% 58%)`;
    }

    static closeIcon() {
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('width', '20');
        svg.setAttribute('height', '20');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        const path = document.createElementNS(ns, 'path');
        path.setAttribute('d', 'M18 6L6 18M6 6L18 18');
        path.setAttribute('stroke', 'currentColor');
        path.setAttribute('stroke-width', '2');
        path.setAttribute('stroke-linecap', 'round');
        svg.append(path);
        return svg;
    }

    displayResults(assignments) {
        this.lastAssignments = assignments;
        this.resultsList.replaceChildren(...assignments.map((pair, i) => {
            const card = el('div', 'result-card');
            card.style.setProperty('--i', String(i));
            card.append(
                el('span', 'giver', pair.giver.getFullName()),
                el('span', 'arrow', '→'),
                el('span', 'receiver', pair.receiver.getFullName())
            );
            if (pair.receiver.wishlist) {
                const note = el('div', 'wishlist-note');
                note.append(el('span', 'label', '🎁 Wishlist:'), document.createTextNode(` ${pair.receiver.wishlist}`));
                card.append(note);
            }
            return card;
        }));

        this.resultsSection.classList.remove('hidden');
        this.shuffleBtn.classList.add('hidden');
        this.resetBtn.classList.remove('hidden');

        this.setInputsDisabled(true);
    }

    // One gift tag per match. The stub names the giver so the host can hand tags
    // out privately; the giver tears it off and the tag goes on the present.
    handlePrintTags() {
        if (!this.printSheet || this.lastAssignments.length === 0) return;
        this.analytics.track('share', { method: 'print' });
        const details = EventDetails.summaryLine(this.eventDetails());
        this.printSheet.replaceChildren(...this.lastAssignments.map(({ giver, receiver }) => {
            const tag = el('article', 'gift-tag');
            const body = el('div', 'tag-body');
            body.append(
                el('p', 'tag-to', `To: ${receiver.getFullName()}`),
                el('p', 'tag-from', 'From: Your Secret Santa 🎅')
            );
            if (receiver.wishlist) body.append(el('p', 'tag-wishlist', `Wishlist: ${receiver.wishlist}`));
            if (details) body.append(el('p', 'tag-details', details));
            tag.append(body, el('p', 'tag-stub', `✂ for ${giver.getFullName()}`));
            return tag;
        }));
        this.print();
    }

    // Land on the reveal right after the animation — no manual scrolling.
    scrollToResults() {
        if (typeof this.resultsSection.scrollIntoView !== 'function') return;
        const reduce = typeof window.matchMedia === 'function' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.resultsSection.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    }

    resetView() {
        this.resultsSection.classList.add('hidden');
        this.shuffleBtn.classList.remove('hidden');
        this.resetBtn.classList.add('hidden');
        this.setInputsDisabled(false);
    }

    setInputsDisabled(disabled) {
        this.firstNameInput.disabled = disabled;
        this.lastNameInput.disabled = disabled;
        this.groupInput.disabled = disabled;
        this.addBtn.disabled = disabled;
        document.querySelectorAll('.delete-btn').forEach(btn => btn.disabled = disabled);
    }

    updateButtons() {
        const count = this.exchangeService.getPeople().length;
        this.shuffleBtn.disabled = count < 2;
    }

    showError(msg) {
        this.errorMsg.textContent = msg;
        this.errorMsg.classList.add('visible');
        setTimeout(() => {
            this.errorMsg.classList.remove('visible');
        }, 3000);
    }
}

// --- App Initialization ---

if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', () => {
        const exchangeService = new GiftExchangeService();
        const sound = new SoundService();
        const music = new MusicService();
        sound.follow(() => music.key());          // the effects play in the music's key
        const animationService = new AnimationService(sound);
        const ui = new UIManager(exchangeService, animationService, undefined, undefined, sound, undefined, undefined, music, new AnalyticsService());

        // Snow falls behind this page (not on the Christmas countdown, which shows Bethlehem).
        const pageSnow = new SnowField(document.getElementById('snowCanvas'));
        pageSnow.run(window, () => document.hidden || document.body.classList.contains('countdown-open'));

        // Countdown to Christmas (countdown.js, loaded after this file) shares the sound service.
        const countdownRoot = document.getElementById('countdownScreen');
        // Each countdown has its own music menu beside its ♪ switch; the pick is the page's.
        const musicMenu = (button, panel, screen) => {
            if (!ui.music || typeof ui.music.setChoice !== 'function' || !button || !panel) return;
            new MusicMenu({ button, panel, source: ui.music, onPick: id => { ui.pickMusic(id); screen.renderMusic(); } });
        };

        if (countdownRoot && typeof CountdownUI !== 'undefined') {
            const countdown = new CountdownUI({
                root: countdownRoot,
                openers: [document.getElementById('countdownBtn')].filter(Boolean),
                sound,
                now: CountdownUI.clockFor(window.location.hash),
                onOpen: () => ui.analytics.track('countdown_open'),
                onShare: () => ui.analytics.track('share', { method: 'link' }),
                music: ui.music ? {
                    isOn: () => ui.music.isEnabled(),
                    toggle: () => ui.toggleMusic(),
                    scene: on => ui.music.setPlace(on ? 'countdown' : null),
                    hush: seconds => ui.music.duck(seconds * 1000),
                } : null,
                onSnowLevel: level => pageSnow.setLevel(level),
            });
            musicMenu(document.getElementById('countdownMusicPick'), document.getElementById('countdownMusicMenu'), countdown);
        }

        // Countdown to Hanukkah (hanukkah.js): the Hanukkah theme's own, with the page's music.
        const hanukkahRoot = document.getElementById('hanukkahScreen');
        if (hanukkahRoot && typeof HanukkahUI !== 'undefined') {
            const hanukkah = new HanukkahUI({
                root: hanukkahRoot,
                openers: [document.getElementById('hanukkahBtn')].filter(Boolean),
                sound,
                now: HanukkahUI.clockFor(window.location.hash),
                onOpen: () => ui.analytics.track('countdown_open'),
                onShare: () => ui.analytics.track('share', { method: 'link' }),
                music: ui.music ? {
                    isOn: () => ui.music.isEnabled(),
                    toggle: () => ui.toggleMusic(),
                } : null,
            });
            musicMenu(document.getElementById('hanukkahMusicPick'), document.getElementById('hanukkahMusicMenu'), hanukkah);
        }

        // Offline: sw.js keeps a copy of the page so it opens without a connection once it has
        // been visited (and can be added to the home screen). Not on a developer's machine,
        // where a kept copy would hide fresh edits — unless the address asks for it with ?sw=1.
        const local = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
        if ('serviceWorker' in navigator && (!local || /[?&]sw=1\b/.test(window.location.search))) {
            const updates = new UpdateWatch({
                banner: {
                    root: document.getElementById('updateBanner'),
                    reload: document.getElementById('updateReload'),
                    dismiss: document.getElementById('updateDismiss'),
                },
                reload: () => window.location.reload(),
            });
            navigator.serviceWorker.register('sw.js').then(registration => updates.watch(registration)).catch(() => { });
        }
    });
}

// Export for testing
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        Person,
        GiftExchangeService,
        PartyReveal,
        MusicService,
        MusicMenu,
        UpdateWatch,
        AnalyticsService,
        SnowField,
        GuidedTour,
        TOUR_STEPS,
        SoundService,
        EventDetails,
        MatchHistory,
        parseMatchLines,
        parseBulkList,
        ParticipantStore,
        UIManager,
        AnimationService
    };
}

// The release fingerprint in sw.js (scripts/release.js): every release must change sw.js, or a
// page left open never hears about it (UpdateWatch in script.js).
const fs = require('fs');
const path = require('path');
const release = require('../../scripts/release.js');
const { joinUnder } = require('../../scripts/safe-path.js');

test('sw.js carries the fingerprint of the files the site serves now (run `npm run stamp` if not)', () => {
    expect(release.stamped()).toMatch(/^[0-9a-f]{12}$/);
    expect(release.stamped()).toBe(release.fingerprint());
});

test('the fingerprint covers every page, script, style, manifest and asset served, but not sw.js', () => {
    const files = release.files();
    ['index.html', 'countdown.html', 'script.js', 'countdown.js', 'hanukkah.js', 'bad-santa.js', 'style.css',
        'manifest.webmanifest', 'assets/music-god-rest-ye.mp3', 'assets/countdown-alive.mp4', 'assets/hero.webp']
        .forEach(name => expect(files).toContain(name));
    expect(files).not.toContain('sw.js');
    expect(files.some(name => /^(tests|art|scripts|node_modules)\//.test(name))).toBe(false);
    expect(files.some(name => /\.(md|txt|json)$/.test(name))).toBe(false);   // notes and docs are not a release
});

test('changing any served file changes the fingerprint', () => {
    const was = release.fingerprint();
    ['style.css', 'index.html', 'assets/hero.webp'].forEach(changed => {
        const read = name => {
            const bytes = fs.readFileSync(joinUnder(path.resolve(__dirname, '../..'), name));
            return name === changed ? Buffer.concat([bytes, Buffer.from(' ')]) : bytes;
        };
        expect(release.fingerprint(read)).not.toBe(was);
    });
});

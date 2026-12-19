#!/usr/bin/env node
// The release fingerprint written into sw.js.
//
// An open page learns that a new version is out when the browser finds sw.js changed (see
// UpdateWatch in script.js). sw.js itself rarely changes, so it carries RELEASE: a short hash of
// every other file the site serves (the same list scripts/serve.js serves: the pages, scripts,
// styles, manifests and the tracked files in assets/). Any release that changes what visitors
// get changes RELEASE, and so sw.js.
//
//   npm run stamp            writes the current fingerprint into sw.js
//   node scripts/release.js --check   exits 1 if sw.js is out of date
//
// tests/unit/release.test.js fails while it is out of date, so CI will not let a release through
// without it.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { SERVABLE, ASSET } = require('./serve.js');
const { joinUnder } = require('./safe-path.js');

const ROOT = path.resolve(__dirname, '..');
const SW = path.join(ROOT, 'sw.js');
const LINE = /const RELEASE = '[0-9a-f]*';/;

// Assets as git tracks them, so a stray file in a working copy cannot make the fingerprint
// differ from CI's. (Outside a git checkout: whatever is in assets/.)
function assets() {
    let names;
    try {
        names = execFileSync('git', ['ls-files', 'assets'], { cwd: ROOT, encoding: 'utf8' }).split('\n');
    } catch (_) {
        names = fs.readdirSync(path.join(ROOT, 'assets')).map(f => `assets/${f}`);
    }
    return names.filter(name => ASSET.test(name) && fs.existsSync(joinUnder(ROOT, name)));
}

function files() {
    return [...SERVABLE].filter(name => name !== 'sw.js').concat(assets()).sort();
}

// read(name) gives a file's contents (the tests hand in a changed one).
function fingerprint(read = name => fs.readFileSync(joinUnder(ROOT, name))) {
    const all = crypto.createHash('sha256');
    files().forEach(name => {
        const one = crypto.createHash('sha256').update(read(name)).digest('hex');
        all.update(`${name}\0${one}\n`);
    });
    return all.digest('hex').slice(0, 12);
}

function stamped() {
    const match = fs.readFileSync(SW, 'utf8').match(/const RELEASE = '([0-9a-f]*)';/);
    return match ? match[1] : null;
}

function stamp() {
    const text = fs.readFileSync(SW, 'utf8');
    if (!LINE.test(text)) throw new Error("sw.js has no `const RELEASE = '…';` line");
    const release = fingerprint();
    fs.writeFileSync(SW, text.replace(LINE, `const RELEASE = '${release}';`));
    return release;
}

if (require.main === module) {
    if (process.argv.includes('--check')) {
        const want = fingerprint();
        if (stamped() !== want) {
            process.stderr.write(`sw.js RELEASE is ${stamped()}, the files say ${want}: run npm run stamp\n`);
            process.exit(1);
        }
        process.stdout.write(`sw.js RELEASE ${want} is current\n`);
    } else {
        process.stdout.write(`sw.js RELEASE ${stamp()}\n`);
    }
}

module.exports = { files, fingerprint, stamped, stamp };

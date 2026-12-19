/**
 * @jest-environment node
 */

const path = require('path');
const { joinUnder } = require('../../scripts/safe-path.js');

const ROOT = path.resolve(__dirname, '../..');

test('joinUnder resolves a relative name inside the root', () => {
    expect(joinUnder(ROOT, 'index.html')).toBe(path.join(ROOT, 'index.html'));
    expect(joinUnder(ROOT, 'assets/gift.webp')).toBe(path.join(ROOT, 'assets/gift.webp'));
});

test('joinUnder refuses names that would leave the root', () => {
    expect(() => joinUnder(ROOT, '../package.json')).toThrow(/escapes root/);
    expect(() => joinUnder(ROOT, 'assets/../../etc/passwd')).toThrow(/escapes root/);
    expect(() => joinUnder(ROOT, '/etc/passwd')).toThrow(/escapes root/);
});

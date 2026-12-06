/**
 * @jest-environment jsdom
 */
// UpdateWatch: the "new version is ready" banner for a page left open across a release.
const { UpdateWatch } = require('../../script.js');

function worker(state = 'installing') {
    const listeners = [];
    return {
        state,
        addEventListener: (type, fn) => { if (type === 'statechange') listeners.push(fn); },
        removeEventListener: (type, fn) => { const k = listeners.indexOf(fn); if (k >= 0) listeners.splice(k, 1); },
        become(next) { this.state = next; listeners.slice().forEach(fn => fn()); },
        listeners,
    };
}

function setup({ active = true, installing = null } = {}) {
    document.body.innerHTML = `
        <div id="updateBanner" hidden><button id="updateReload"></button><button id="updateDismiss"></button></div>`;
    let clock = 1_000_000;
    const listeners = {};
    const registration = {
        active: active ? worker('activated') : null,
        installing,
        waiting: null,
        addEventListener: (type, fn) => { listeners[type] = fn; },
        update: jest.fn(() => Promise.resolve()),
    };
    const reload = jest.fn();
    const watch = new UpdateWatch({
        banner: {
            root: document.getElementById('updateBanner'),
            reload: document.getElementById('updateReload'),
            dismiss: document.getElementById('updateDismiss'),
        },
        reload,
        now: () => clock,
        doc: document,
    });
    const banner = () => !document.getElementById('updateBanner').hidden;
    const pass = ms => { clock += ms; jest.advanceTimersByTime(ms); };
    // The browser finds a changed sw.js and starts installing it.
    const release = () => {
        const w = worker('installing');
        registration.installing = w;
        listeners.updatefound();
        return w;
    };
    return { watch, registration, reload, banner, pass, release };
}

const MIN = 60 * 1000;

describe('UpdateWatch', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    test('a release while the page is open shows the banner once the new version is installed; Reload reloads', () => {
        const t = setup();
        t.watch.watch(t.registration);
        t.pass(20 * MIN);
        const w = t.release();
        jest.advanceTimersByTime(0);
        expect(t.banner()).toBe(false);                             // still downloading
        w.become('installed');
        jest.advanceTimersByTime(0);
        expect(t.banner()).toBe(true);
        expect(w.listeners).toHaveLength(0);
        document.getElementById('updateReload').click();
        expect(t.reload).toHaveBeenCalled();
    });

    test('it does not wait for the new version to take over (it waits while the countdown streams)', () => {
        const t = setup();
        t.watch.watch(t.registration);
        t.pass(20 * MIN);
        t.release().become('installed');                            // and stays waiting
        jest.advanceTimersByTime(0);
        expect(t.banner()).toBe(true);
    });

    test('a new version that fails to install is not offered', () => {
        const t = setup();
        t.watch.watch(t.registration);
        t.pass(20 * MIN);
        const w = t.release();
        w.become('redundant');
        jest.advanceTimersByTime(20 * MIN);
        expect(t.banner()).toBe(false);
        expect(w.listeners).toHaveLength(0);
    });

    test('"not now" puts it away', () => {
        const t = setup();
        t.watch.watch(t.registration);
        t.pass(20 * MIN);
        t.release().become('installed');
        jest.advanceTimersByTime(0);
        document.getElementById('updateDismiss').click();
        expect(t.banner()).toBe(false);
        expect(t.reload).not.toHaveBeenCalled();
    });

    test('the browser is asked to look again every hour, and when the page is looked at again', () => {
        const t = setup();
        t.watch.watch(t.registration);
        t.pass(59 * MIN);
        expect(t.registration.update).not.toHaveBeenCalled();
        t.pass(1 * MIN);
        expect(t.registration.update).toHaveBeenCalledTimes(1);
        t.pass(10 * MIN);
        document.dispatchEvent(new Event('visibilitychange'));
        expect(t.registration.update).toHaveBeenCalledTimes(2);
        t.pass(1 * MIN);
        document.dispatchEvent(new Event('visibilitychange'));     // not again so soon
        expect(t.registration.update).toHaveBeenCalledTimes(2);
    });

    test('a failed look (offline) is harmless', () => {
        const t = setup();
        t.registration.update = jest.fn(() => Promise.reject(new Error('offline')));
        t.watch.watch(t.registration);
        expect(() => t.pass(61 * MIN)).not.toThrow();
    });

    test('the first worker of a first visit is not a release', () => {
        const t = setup({ active: false });
        t.watch.watch(t.registration);
        t.pass(20 * MIN);
        t.release().become('installed');
        jest.advanceTimersByTime(20 * MIN);
        expect(t.banner()).toBe(false);
        t.registration.active = worker('activated');
        t.pass(60 * MIN);
        t.release().become('installed');                            // a real one, later
        jest.advanceTimersByTime(0);
        expect(t.banner()).toBe(true);
    });

    test('the new version found as the page opens, which it has already loaded, is not a release', () => {
        const opening = worker('installing');
        const t = setup({ installing: opening });                  // found by this page's registration
        t.watch.watch(t.registration);
        t.pass(40 * 1000);
        opening.become('installed');
        jest.advanceTimersByTime(20 * MIN);
        expect(t.banner()).toBe(false);

        const u = setup();                                          // or one found very soon after opening
        u.watch.watch(u.registration);
        u.pass(5 * 1000);
        u.release().become('installed');
        jest.advanceTimersByTime(20 * MIN);
        expect(u.banner()).toBe(false);
    });

    test('soon after opening, the banner waits until the old files can no longer be handed back', () => {
        const t = setup();
        t.watch.watch(t.registration);
        t.pass(2 * MIN);
        t.release().become('installed');
        t.pass(7 * MIN);
        expect(t.banner()).toBe(false);
        t.pass(1 * MIN + 1);
        expect(t.banner()).toBe(true);
    });

    test('safe without a registration or banner', () => {
        expect(() => new UpdateWatch().watch(null)).not.toThrow();
        expect(() => new UpdateWatch({}).watch({})).not.toThrow();
        expect(() => new UpdateWatch().show()).not.toThrow();
    });
});

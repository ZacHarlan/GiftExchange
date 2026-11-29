/**
 * @jest-environment jsdom
 */

// The landing page's first steps: "See a demo" (a pretend family, never saved) and the name
// form that keeps family group and wishlist out of the way until asked for.

const { GiftExchangeService, UIManager, AnalyticsService, MatchHistory, ParticipantStore } = require('../../script.js');

const DOM = `
    <div id="tourInvite" class="hidden">
        <button id="demoBtn"></button>
        <button id="tourInviteStart"></button>
        <button id="tourInviteDismiss"></button>
    </div>
    <div id="modeSwitch"><button data-mode="secret-santa"></button><button data-mode="bad-santa"></button></div>
    <div id="loadingOverlay" class="hidden"><div id="giftIcon"></div><div id="hanukkahContainer"></div><p id="loadingText"></p></div>
    <div class="input-group">
        <input id="firstNameInput"><input id="lastNameInput">
        <button id="addBtn"></button>
        <div id="moreFields" class="hidden"><input id="groupInput"><input id="wishlistInput"></div>
    </div>
    <button id="moreFieldsBtn" aria-expanded="false">+ Family group or wishlist</button>
    <h2><span id="nameCount"></span></h2><button id="clearListBtn" class="hidden"></button>
    <ul id="nameList"></ul><div id="emptyState"></div>
    <button id="shuffleBtn"></button><button id="resetBtn" class="hidden"></button>
    <div id="resultsSection" class="hidden">
        <p id="demoNote" class="hidden"><button id="demoEndBtn"></button></p>
        <p id="repeatNote" class="hidden"></p>
        <div id="resultsList"></div>
    </div>
    <p id="errorMsg"></p>
    <textarea id="lastYearInput"></textarea><textarea id="guaranteedInput"></textarea>
    <input type="checkbox" id="avoidRepeatsToggle" checked>`;

const $ = id => document.getElementById(id);
const hidden = id => $(id).classList.contains('hidden');
// Runs the reveal straight away, as the real animation does when it ends.
const instantAnimation = { play: (theme, done) => done() };

function makeUI() {
    const service = new GiftExchangeService();
    const analytics = new AnalyticsService({ measurementId: '' });
    const ui = new UIManager(service, instantAnimation, undefined, undefined, undefined, undefined, undefined, undefined, analytics);
    return { ui, service, analytics };
}

beforeEach(() => {
    document.body.innerHTML = DOM;
    document.body.removeAttribute('data-mode');
    localStorage.clear();
});

describe('See a demo', () => {
    test('a first-time visitor with an empty list is offered the demo', () => {
        makeUI();
        expect(hidden('tourInvite')).toBe(false);
        expect(hidden('demoNote')).toBe(true);
    });

    test('it adds a pretend family, draws their names and says plainly that it is a demo', () => {
        const { service, analytics } = makeUI();
        $('demoBtn').click();
        expect(service.getPeople()).toHaveLength(8);
        expect(document.querySelectorAll('.result-card')).toHaveLength(8);
        expect(hidden('resultsSection')).toBe(false);
        expect(hidden('demoNote')).toBe(false);
        expect(hidden('tourInvite')).toBe(true);
        expect(hidden('clearListBtn')).toBe(true);
        // Nobody draws themselves or their own household.
        for (const card of document.querySelectorAll('.result-card')) {
            const giver = card.querySelector('.giver').textContent.split(' ');
            const receiver = card.querySelector('.receiver').textContent.split(' ');
            expect(giver[1]).not.toBe(receiver[1]);
        }
        expect(document.querySelector('.wishlist-note')).not.toBeNull();     // wishlists show what they are for
        expect(analytics.log.map(e => e.name)).toEqual(['demo_start']);      // not counted as a real draw
    });

    test('nothing about the demo is saved: not the names, not the matches', () => {
        makeUI();
        $('demoBtn').click();
        expect(localStorage.getItem('giftExchange.participants')).toBeNull();
        expect(new ParticipantStore(localStorage).load()).toEqual([]);
        expect(new MatchHistory(localStorage).getYear(new Date().getFullYear())).toEqual([]);
        expect($('lastYearInput').value).toBe('');
    });

    test('the visitor’s own rules do not get in its way', () => {
        localStorage.setItem('giftExchange.guaranteedMatches', 'Holly Winter -> Nick Winter');
        const { ui } = makeUI();
        ui.exchangeService.setFixedPairs = jest.fn();
        $('demoBtn').click();
        expect(ui.exchangeService.setFixedPairs).toHaveBeenCalledWith([]);
        expect(document.querySelectorAll('.result-card')).toHaveLength(8);
    });

    test('“Start my own list” clears it away and does not offer it again', () => {
        const { service } = makeUI();
        $('demoBtn').click();
        $('demoEndBtn').click();
        expect(service.getPeople()).toHaveLength(0);
        expect(hidden('resultsSection')).toBe(true);
        expect(hidden('demoNote')).toBe(true);
        expect(hidden('tourInvite')).toBe(true);
        expect(localStorage.getItem('giftExchange.tourSeen')).toBe('1');
        expect(document.activeElement).toBe($('firstNameInput'));
        expect($('firstNameInput').disabled).toBe(false);

        // The visitor's own first name is saved as usual.
        $('firstNameInput').value = 'Sam';
        $('lastNameInput').value = 'Example';
        $('addBtn').click();
        expect(new ParticipantStore(localStorage).load()).toHaveLength(1);
    });

    test('“Start over” during the demo ends it too, so pretend names can never be saved', () => {
        const { service } = makeUI();
        $('demoBtn').click();
        $('resetBtn').click();
        expect(service.getPeople()).toHaveLength(0);
        expect(localStorage.getItem('giftExchange.participants')).toBeNull();
    });

    test('it is only offered while the list is empty, and never runs over a real list', () => {
        const { ui, service } = makeUI();
        $('firstNameInput').value = 'Sam';
        $('lastNameInput').value = 'Example';
        $('addBtn').click();
        expect(hidden('tourInvite')).toBe(true);
        ui.startDemo();
        expect(service.getPeople()).toHaveLength(1);
        expect(ui.demo).toBe(false);
    });

    test('from Bad Santa mode it switches back to Secret Santa first', () => {
        makeUI();
        const back = jest.fn();
        document.querySelector('[data-mode="secret-santa"]').addEventListener('click', back);
        document.body.dataset.mode = 'bad-santa';
        $('demoBtn').click();
        expect(back).toHaveBeenCalledTimes(1);
    });
});

describe('the name form', () => {
    const enter = id => $(id).dispatchEvent(new KeyboardEvent('keypress', { key: 'Enter', bubbles: true }));

    test('starts with just first and last name; Enter in the last name adds the person', () => {
        const { service } = makeUI();
        expect(hidden('moreFields')).toBe(true);
        $('firstNameInput').value = 'Sam';
        $('lastNameInput').value = 'Example';
        enter('lastNameInput');
        expect(service.getPeople().map(p => p.getFullName())).toEqual(['Sam Example']);
    });

    test('“+ Family group or wishlist” opens the optional boxes, and Enter then walks through them', () => {
        const { service } = makeUI();
        $('moreFieldsBtn').click();
        expect(hidden('moreFields')).toBe(false);
        expect($('moreFieldsBtn').getAttribute('aria-expanded')).toBe('true');
        expect(document.activeElement).toBe($('groupInput'));
        $('firstNameInput').value = 'Sam';
        $('lastNameInput').value = 'Example';
        enter('lastNameInput');
        expect(service.getPeople()).toHaveLength(0);                 // not added yet: on to the family group
        expect(document.activeElement).toBe($('groupInput'));
        $('groupInput').value = 'Household A';
        enter('groupInput');
        $('wishlistInput').value = 'Socks';
        enter('wishlistInput');
        expect(service.getPeople()[0]).toMatchObject({ familyGroup: 'Household A', wishlist: 'Socks' });
        $('moreFieldsBtn').click();
        expect(hidden('moreFields')).toBe(true);
        expect($('moreFieldsBtn').getAttribute('aria-expanded')).toBe('false');
    });

    test('a saved list that uses family groups or wishlists opens with those boxes showing', () => {
        new ParticipantStore(localStorage).save([{ firstName: 'Sam', lastName: 'Example', familyGroup: 'Example', wishlist: 'Socks' }]);
        makeUI();
        expect(hidden('moreFields')).toBe(false);

        document.body.innerHTML = DOM;
        localStorage.clear();
        new ParticipantStore(localStorage).save([{ firstName: 'Sam', lastName: 'Example', familyGroup: 'Example', wishlist: '' }]);
        makeUI();
        expect(hidden('moreFields')).toBe(true);
    });

    test('the tour opens the optional boxes, since it points at the family group', () => {
        const { ui } = makeUI();
        ui.tour.start = jest.fn();
        ui.startTour();
        expect(hidden('moreFields')).toBe(false);
    });
});

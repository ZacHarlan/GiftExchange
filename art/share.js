#!/usr/bin/env node
// Takes the pictures that are made from the running app rather than from Blender:
//
//   art/build/share.png            the top of the landing page   -> assets/share.jpg
//   art/build/share-countdown.png  the Christmas countdown       -> assets/share-countdown.jpg
//   art/build/countdown-strip.png  the Nativity, no words        -> assets/countdown-strip.webp
//
// share*.jpg are what a link looks like when it is texted or posted (the og:image of index.html
// and countdown.html); the strip is the background of the countdown button on the landing page.
// Needs the dev server (bash init.sh). Run by `bash art/render.sh share`, which then lets
// art/post.py turn the screenshots into the web files.
const path = require('path');
const { chromium } = require('@playwright/test');
const { joinUnder } = require('../scripts/safe-path.js');

const port = process.env.PORT || 8085;
const base = `http://localhost:${port}/`;
const BUILD = path.join(__dirname, 'build');
const SHOTS = new Set(['share.png', 'share-countdown.png', 'countdown-strip.png']);
const out = name => {
    const file = String(name).replace(/\0/g, '');
    if (file.indexOf('..') !== -1 || !SHOTS.has(file)) {
        throw new Error(`unexpected screenshot name: ${file}`);
    }
    return joinUnder(BUILD, file);
};

(async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 });
        await page.goto(base);
        await page.addStyleTag({ content: '.tour-btn, .audio-controls, .snow, #countdownBtn, #tourInvite { display: none !important; } body { zoom: 1.2; }' });
        await page.waitForFunction(() => document.querySelector('.hero-christmas').complete && document.fonts.status === 'loaded');
        await page.waitForTimeout(600);
        await page.screenshot({ path: out('share.png') });

        // The countdown as it looks close to Christmas: shepherds at the manger, the caravan near.
        const scene = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 });
        await scene.emulateMedia({ reducedMotion: 'reduce' });         // a still picture: no drift, no flip
        await scene.goto(`${base}#countdown=dec22`);
        await scene.addStyleTag({ content: '.countdown-controls, .countdown-clock, .countdown-when, .countdown-verse, .countdown-calendar, .countdown-viewing { display: none !important; } .countdown-content { padding-top: 90px !important; }' });
        await scene.waitForTimeout(2500);
        await scene.screenshot({ path: out('share-countdown.png') });

        await scene.setViewportSize({ width: 1600, height: 900 });
        await scene.addStyleTag({ content: '.countdown-content { display: none !important; }' });
        await scene.waitForTimeout(1500);
        await scene.screenshot({ path: out('countdown-strip.png') });
        process.stdout.write('[share] wrote share.png, share-countdown.png, countdown-strip.png\n');
    } finally {
        await browser.close();
    }
})().catch(err => {
    console.error(err);
    process.exit(1);
});

# 🎁 Gift Exchange Helper

A simple web application to randomly assign gift exchange partners while respecting family groups and matching rules.

## ✨ Features

- **Smart Matching**: Automatically prevents people from the same family from being matched together
- **Restricted Pools**: Core families are configurable (via **Settings**) and only match with each other; everyone else matches within their own group
- **Bulk Import**: Paste a list of names to quickly add multiple people
- **Fun Animation**: Enjoy a festive animation when shuffling assignments
- **Copy Results**: Easily copy the final assignments to share with participants
- **Music & Sound**: Soft background music after your first click, and gentle bells during the shuffle. The note and bell buttons (top right) turn each off. The list button beside the note picks the music: our pick for each screen (calm music, and Silent Night on the Christmas countdown), one of seven pieces (Silent Night twice, O Holy Night twice, God Rest Ye Merry Gentlemen, En attendant Noël, or the calm music), or all of them one after another. The pick is remembered, and the countdowns have the same list beside their ♪ button
- **Always up to date**: Opening the page always gets the newest version. If it is left open (a countdown on the television, say) while a new version is published, a small “A new version is ready · Reload” note appears; it can be put away with ✕
- **See a demo**: New here? **See a demo** draws names for a pretend family so you can watch the reveal before typing anything (nothing from it is saved). **How it works** (top left) is a one-minute walkthrough of the app
- **Countdown to Christmas**: A full-screen night scene of the Nativity in first-century Bethlehem — a stone-and-timber animal shelter lit by oil lamps, with Mary, Joseph and the child in a stone manger, under the Star of Bethlehem — with a flip clock counting the days, hours, minutes and seconds. The picture changes through Advent: a new verse of the Christmas story each day of December (Luke 2, ending on Christmas Eve), the star growing brighter, the shepherds keeping watch in the fields and then coming to the manger, and the Magi's caravan drawing nearer across the hills. An **Advent calendar** runs along the foot of the screen: a door opens each day of December, and behind every open door are that day's verse and the scene as it stood. The picture is alive: Mary bends over the child and lifts her head, Joseph looks from one to the other, the child breathes and the sheep stir; the shepherds' fire burns out in the fields; the view sways and drifts, the lamps and the watch fire waver, lamps come and go in the village windows, and the sky follows your own clock from dusk through deep night to first light. Silent Night plays while it is open (the ♪ button is the music switch), and at midnight on Christmas Eve church bells ring and the sky fills with light. After Christmas the story goes on through the **twelve days**: the shepherds return to their fields, the Magi's journey is read a verse a day (Matthew 2), and on Epiphany, 6 January, they kneel at the manger with their gifts. On a phone the view travels between the shelter and the fields by itself; drag the picture to look around. Open it from the strip at the top of the card, or add `#countdown` to the address to start on it (good for a TV); press **F** for full screen, **P** for picture mode (a small clock in the corner, for leaving on all evening; the screen is kept awake) and **Esc** to close. Use your browser's **Add to Home Screen** while the countdown is open to install it as its own app; it then opens without a connection. The link button copies an address to share. To see any day early, end the address with `#countdown=dec19` (any day of December), `#countdown=jan6` (Epiphany) or `#countdown=finale`. On the main page, the falling snow gets a little heavier every day of the last month before Christmas
- **Advent calendar**: From 1 December the countdown has a door for each day to Christmas. Behind each is the day's theme, a verse of the day's Scripture reading, a link to the whole reading on [Faith Through Time](https://faiththroughtime.com/) (in its chapter, with cross-references), and links to go deeper there: the promise and how it was kept, and where the day's events and people stand on the timeline. The readings follow God's promises in the Old Testament, the events around Jesus' birth, and what his coming means. Scripture quotations are from the ESV® Bible (The Holy Bible, English Standard Version®), © 2001 by Crossway, a publishing ministry of Good News Publishers. Used by permission. All rights reserved.
- **Countdown to Hanukkah**: With the Hanukkah theme chosen, the strip at the top of the card opens a full-screen menorah on a windowsill at night. A flip clock counts to the first candle; then, through the eight nights, the menorah holds one more burning candle each evening, with the night's name, a verse of that day's Torah reading (Numbers 7, the dedication of the altar; its reference opens the passage on Faith Through Time, with links under it to that day's prince and to the rededication of the Temple that Hanukkah remembers), and the time until the next candle. The dates are worked out from the Hebrew calendar, so it is right every year. Candle-lighting is counted to 5 pm by your own clock (the page does not know where you are, or your sunset). Add `#hanukkah` to the address to start on it; press **F** for full screen and **Esc** to close. To see a night early, end the address with `#hanukkah=night3` (any night 1–8).
- **Bad Santa** (optional): A white elephant game mode. Turn it on in **Settings → Show Bad Santa**; it's hidden until you do

---

## 🚀 Quick Start (No Installation Required!)

The easiest way to use this application is to simply open it in your web browser. **No installation or setup needed!**

### For Mac Users:

1. **Download the files**: Make sure you have all the files (`index.html`, `style.css`, `script.js`) in the same folder
2. **Open the app**:
   - Navigate to the folder in Finder where you saved the files
   - Right-click (or Control-click) on `index.html`
   - Select **"Open With"** → **"Safari"** (or Chrome, Firefox, etc.)
3. **That's it!** The app should now open in your browser

### For Windows Users:

1. **Download the files**: Make sure you have all the files (`index.html`, `style.css`, `script.js`) in the same folder
2. **Open the app**:
   - Navigate to the folder in File Explorer where you saved the files
   - Right-click on `index.html`
   - Select **"Open with"** → **"Microsoft Edge"** (or Chrome, Firefox, etc.)
3. **That's it!** The app should now open in your browser

> **💡 Tip**: You can bookmark the opened page in your browser for quick access next time!

---

## 📖 How to Use

> Tip: the **How it works** button at the top of the page walks you through every part of the app, step by step.

### Adding People

1. Enter the person's **First Name** and **Last Name**
2. (Optional) Enter a **Family Group** to manually group people (if blank, it defaults to their last name)
3. Click the **"Add to List"** button

### Bulk Import

1. Click the **"Bulk Import"** button
2. Paste your list in this format: `FirstName LastName [FamilyGroup]`
   - Example: `John Doe [Doe Family], Jane Smith [Smith Family]`
3. Click **"Import Names"**

### Shuffling

1. Once you have at least 2 people added, click **"Shuffle & Assign"**
2. Watch the fun animation! 🎁
3. View your gift exchange assignments
4. Click **"Copy Results"** to copy the list to your clipboard
5. Click **"Start Over"** to shuffle again or add more people

### Important Rules

- **Core Families** (configurable via **Settings**) will only be matched with each other
- **Everyone else** will only be matched within their own group
- **Family members** from the same family group will never be matched together
- **Guaranteed matches** (optional, in **Settings**): write one per line as `Sam Smith -> Jo Jones` and Sam will always buy for Jo. A guaranteed match wins over the family-group and last-year rules; everyone else is still drawn at random

---

## 🔧 Advanced: Running Tests (Optional)

If you're a developer or want to verify the app is working correctly, you can run automated tests.

### Prerequisites for Testing

You'll need to install **Node.js** first:

#### Mac:
1. Go to [nodejs.org](https://nodejs.org/)
2. Download the "LTS" version for macOS
3. Open the downloaded `.pkg` file and follow the installer
4. To verify it installed, open **Terminal** and type: `node --version`

#### Windows:
1. Go to [nodejs.org](https://nodejs.org/)
2. Download the "LTS" version for Windows
3. Open the downloaded `.msi` file and follow the installer
4. To verify it installed, open **Command Prompt** and type: `node --version`

### Running the Tests

Once Node.js is installed:

#### Mac:
1. Open **Terminal**
2. Navigate to the project folder:
   ```bash
   cd /path/to/BrothersHelper
   ```
3. Run unit tests:
   ```bash
   npx jest
   ```
4. Run UI tests:
   ```bash
   npx playwright test
   ```

#### Windows:
1. Open **Command Prompt** or **PowerShell**
2. Navigate to the project folder:
   ```cmd
   cd C:\path\to\BrothersHelper
   ```
3. Run unit tests:
   ```cmd
   npx jest
   ```
4. Run UI tests:
   ```cmd
   npx playwright test
   ```

---

## ❓ Troubleshooting

### The page looks broken or doesn't work
- Make sure all three files (`index.html`, `style.css`, `script.js`) are in the same folder
- Try using a different browser (Chrome, Firefox, Safari, or Edge)
- Make sure you're opening `index.html` and not one of the other files

### I can't add names
- Make sure you've entered both a first name and last name
- Check that the person isn't already in the list (duplicates aren't allowed)

### The shuffle button is disabled
- You need at least 2 people in the list to shuffle
- Make sure you don't have only 1 person in a pool (Core or Other)

### I get an error when shuffling
- Make sure people from at least 2 different family groups are in each pool
- If you only have 2 people, they must be from different family groups

---

## 📝 Need Help?

If you run into any issues or have questions, feel free to reach out!

---

## 🎄 Happy Gift Exchanging!

Enjoy your stress-free gift exchange planning! 🎁✨

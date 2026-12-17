// Countdown to Christmas — the night of the Nativity, with a flip clock.
//
//   ChristmasCountdown  pure date maths (no browser APIs; held to the domain rules)
//                       and the Advent story: which verse is read today, where the shepherds
//                       and the Magi are, how bright the star is
//   CountdownScene      the night: a sky drawn live (stars, the Star of Bethlehem, and the light
//                       of the hour: dusk, deep night, first light) over a rendered picture of
//                       Bethlehem in two layers — the village and hills behind, the shelter
//                       with Mary, Joseph and the child in front — which shift a little against
//                       each other as the view drifts. The shepherds and the Magi are separate
//                       patches laid over it, so they can move as the story goes on. Sparks
//                       from the watch fire, wavering lamps, windows that light and go dark,
//                       valley mist, the host of angels as light. On a screen too narrow for
//                       the whole picture the view travels between the shelter and the fields.
//                       No snow falls here.
//   CountdownUI         the screen itself: flip clock, final-ten countdown, Christmas Day, the
//                       twelve days to Epiphany, the Advent calendar, open/close, full screen,
//                       picture mode, music, link to share, keeping the display awake.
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
        if (state.christmas) return 'Happy birthday, Jesus!';
        if (state.sleeps <= 0) return 'Christmas is tonight';
        if (state.sleeps === 1) return 'Just 1 sleep to go — it’s Christmas Eve';
        return `${state.sleeps} sleeps to go`;
    }

    // Where `now` falls in the season, on its own calendar:
    //   advent     1-24 December (day = the date)
    //   christmas  25 December, the first day of Christmas
    //   twelve     26 December - 5 January (day = 2..12, as in "the twelve days of Christmas")
    //   epiphany   6 January, when the Magi arrive
    //   null       the rest of the year
    static season(now) {
        const month = now.getMonth();
        const day = now.getDate();
        if (month === 11 && day < 25) return { name: 'advent', day };
        if (month === 11 && day === 25) return { name: 'christmas', day: 1 };
        if (month === 11) return { name: 'twelve', day: day - 24 };
        if (month === 0 && day <= 5) return { name: 'twelve', day: day + 7 };
        if (month === 0 && day === 6) return { name: 'epiphany', day: 13 };
        return { name: null, day: 0 };
    }

    // The Christmas story as it unfolds, for the date on `now`'s own calendar:
    //   verse      what is read under the picture today ({ text, ref }): from 1 to 25 December
    //              a verse of that day's reading (READINGS). After Christmas: the angels and
    //              the shepherds (Luke 2), then the Magi's journey, Matthew 2:1-11.
    //   shepherds  'field' (keeping watch by their fire, all through Advent), 'road' (from 11
    //              on Christmas Eve night, when "they went with haste") or 'manger' (Christmas
    //              Day; then "the shepherds returned")
    //   magi       null, or how near the caravan has come: 'far', 'mid', 'near' — and 'manger'
    //              on Epiphany, 6 January, when they kneel with their gifts
    //   host       true while the angel and the heavenly host are over the shepherds' field:
    //              Christmas Eve from 9 at night (Luke 2:8-14), the night Jesus is born
    //   star       0..1, how bright the star has grown (it grows through the last 30 days)
//   doors      how many doors of the Advent calendar are open (null outside the season)
    //   season     see season()
    static story(now) {
        const season = ChristmasCountdown.season(now);
        const story = {
            verse: ChristmasCountdown.VERSES[0],
            shepherds: 'field',
            magi: null,
            host: false,
            // How many doors of the Advent calendar are open: one more window of the village
            // is lit for each (null outside the season, when the windows come and go).
            doors: season.name === 'advent' ? season.day : season.name ? 25 : null,
            star: ChristmasCountdown.snowLevel(ChristmasCountdown.at(now)),
            season,
        };
        if (season.name === 'christmas') {
            return { ...story, verse: ChristmasCountdown.VERSES[25], shepherds: 'manger', magi: 'near', star: 1 };
        }
        if (season.name === 'twelve' || season.name === 'epiphany') {
            return {
                ...story,
                verse: ChristmasCountdown.AFTER_VERSES[Math.min(season.day, 13) - 2],
                magi: season.name === 'epiphany' ? 'manger' : 'near',
                star: 1,
            };
        }
        if (season.name !== 'advent') return story;
        const day = season.day;
        story.verse = ChristmasCountdown.VERSES[day];
        const hour = now.getHours();
        story.shepherds = day === 24 && hour >= 23 ? 'road' : 'field';
        story.magi = day <= 11 ? 'far' : day <= 20 ? 'mid' : 'near';
        story.host = day === 24 && hour >= 21;
        return story;
    }

    // "The third day of Christmas" — the line shown from 26 December to Epiphany, and '' otherwise.
    static seasonLine(season) {
        const nth = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
        if (season.name === 'epiphany') return 'Epiphany';
        if (season.name === 'twelve' || season.name === 'christmas') return `The ${nth[season.day]} day of Christmas`;
        return '';
    }

    // How far off the Magi are, in the same days.
    static magiLine(season) {
        if (season.name === 'epiphany') return 'The wise men have come';
        if (season.name !== 'twelve') return '';
        const days = 13 - season.day;
        return days === 1 ? 'The wise men arrive tomorrow' : `The wise men are ${days} days away`;
    }

    // The light of the hour, by the viewer's own clock. It is always night in the picture, but
    // the sky is not always the same night: `light` is 0 in the small hours and rises to 1
    // through first light (5 to 7.30) — where it stays through the day, as a long blue dusk —
    // then falls away again from 4 to 7 in the evening. `dawn` says which end of the day it is.
    static sky(now) {
        const hour = now.getHours() + now.getMinutes() / 60;
        const ramp = (from, to) => Math.max(0, Math.min(1, (hour - from) / (to - from)));
        const light = hour < 12 ? ramp(5, 7.5) : 1 - ramp(16, 19);
        return { light, dawn: hour < 12 };
    }

    // Every verse on this screen is from the ESV (owner's wish, 2026-12-01), word for word; where
    // a verse is taken out of a longer speech, the quotation mark left hanging at its start or
    // end is not kept.
    // 26 December (index 0) to Epiphany, 6 January (index 11): the angels' news, the host and
    // the shepherds at the manger (26-28), then the Magi's journey, Matthew 2:1-11.
    static get AFTER_VERSES() {
        const v = (ref, text) => ({ ref, text });
        return [
            v('Luke 2:10–11', 'And the angel said to them, “Fear not, for behold, I bring you good news of great joy that will be for all the people. For unto you is born this day in the city of David a Savior, who is Christ the Lord.'),
            v('Luke 2:14', 'Glory to God in the highest, and on earth peace among those with whom he is pleased!'),
            v('Luke 2:16', 'And they went with haste and found Mary and Joseph, and the baby lying in a manger.'),
            v('Matthew 2:1', 'Now after Jesus was born in Bethlehem of Judea in the days of Herod the king, behold, wise men from the east came to Jerusalem,'),
            v('Matthew 2:2', 'saying, “Where is he who has been born king of the Jews? For we saw his star when it rose and have come to worship him.”'),
            v('Matthew 2:4', 'and assembling all the chief priests and scribes of the people, he inquired of them where the Christ was to be born.'),
            v('Matthew 2:5', 'They told him, “In Bethlehem of Judea, for so it is written by the prophet:'),
            v('Matthew 2:6', 'And you, O Bethlehem, in the land of Judah, are by no means least among the rulers of Judah; for from you shall come a ruler who will shepherd my people Israel.'),
            v('Matthew 2:8', 'And he sent them to Bethlehem, saying, “Go and search diligently for the child, and when you have found him, bring me word, that I too may come and worship him.”'),
            v('Matthew 2:9', 'After listening to the king, they went on their way. And behold, the star that they had seen when it rose went before them until it came to rest over the place where the child was.'),
            v('Matthew 2:10', 'When they saw the star, they rejoiced exceedingly with great joy.'),
            v('Matthew 2:11', 'And going into the house, they saw the child with Mary his mother, and they fell down and worshiped him. Then, opening their treasures, they offered him gifts, gold and frankincense and myrrh.'),
        ];
    }

    // The 25 days of Advent (index 0 is unused): the day's reading and its theme, as the owner
    // set them out on 2026-12-01 (the promise of a Savior, preparing the way, the birth of
    // Jesus, the gift of salvation), and one verse of that reading to show. Owner's rule,
    // 2026-12-17: Jesus is born on Christmas Day and not a day before, so nothing that happens
    // after the birth (the angels, the shepherds, the wise men) is read in Advent. The 17th to
    // the 24th wait for him; the 25th is the birth; the shepherds and the Magi follow after.
    static get READINGS() {
        const r = (reading, theme, ref, text) => ({ reading, theme, ref, text });
        return [null,
            r('Genesis 3:15', 'God’s first promise of a Savior', 'Genesis 3:15', 'I will put enmity between you and the woman, and between your offspring and her offspring; he shall bruise your head, and you shall bruise his heel.'),
            r('Genesis 12:1–3', 'All nations will be blessed', 'Genesis 12:3', 'I will bless those who bless you, and him who dishonors you I will curse, and in you all the families of the earth shall be blessed.'),
            r('Isaiah 7:14', 'The promise of Immanuel', 'Isaiah 7:14', 'Therefore the Lord himself will give you a sign. Behold, the virgin shall conceive and bear a son, and shall call his name Immanuel.'),
            r('Isaiah 9:2', 'A light in the darkness', 'Isaiah 9:2', 'The people who walked in darkness have seen a great light; those who dwelt in a land of deep darkness, on them has light shone.'),
            r('Isaiah 9:6–7', 'Unto us a child is born', 'Isaiah 9:6', 'For to us a child is born, to us a son is given; and the government shall be upon his shoulder, and his name shall be called Wonderful Counselor, Mighty God, Everlasting Father, Prince of Peace.'),
            r('Isaiah 11:1–5', 'A branch from the line of Jesse', 'Isaiah 11:1', 'There shall come forth a shoot from the stump of Jesse, and a branch from his roots shall bear fruit.'),
            r('Micah 5:2–5', 'A Savior will come from Bethlehem', 'Micah 5:2', 'But you, O Bethlehem Ephrathah, who are too little to be among the clans of Judah, from you shall come forth for me one who is to be ruler in Israel, whose coming forth is from of old, from ancient days.'),
            r('Isaiah 40:3–5', 'Prepare the way of the Lord', 'Isaiah 40:3', 'A voice cries: “In the wilderness prepare the way of the LORD; make straight in the desert a highway for our God.'),
            r('Luke 1:5–17', 'The promise of John the Baptist', 'Luke 1:13', 'But the angel said to him, “Do not be afraid, Zechariah, for your prayer has been heard, and your wife Elizabeth will bear you a son, and you shall call his name John.'),
            r('Luke 1:26–33', 'Gabriel visits Mary', 'Luke 1:30–31', 'And the angel said to her, “Do not be afraid, Mary, for you have found favor with God. And behold, you will conceive in your womb and bear a son, and you shall call his name Jesus.'),
            r('Luke 1:34–38', 'Mary’s faithful obedience', 'Luke 1:38', 'And Mary said, “Behold, I am the servant of the Lord; let it be to me according to your word.” And the angel departed from her.'),
            r('Luke 1:39–45', 'Mary visits Elizabeth', 'Luke 1:45', 'And blessed is she who believed that there would be a fulfillment of what was spoken to her from the Lord.'),
            r('Luke 1:46–55', 'Mary’s song of praise', 'Luke 1:46–47', 'And Mary said, “My soul magnifies the Lord, and my spirit rejoices in God my Savior,'),
            r('Matthew 1:18–25', 'Joseph trusts God’s plan', 'Matthew 1:21', 'She will bear a son, and you shall call his name Jesus, for he will save his people from their sins.'),
            r('Luke 1:67–79', 'Zechariah’s prophecy', 'Luke 1:78–79', 'because of the tender mercy of our God, whereby the sunrise shall visit us from on high to give light to those who sit in darkness and in the shadow of death, to guide our feet into the way of peace.'),
            r('Luke 2:1–5', 'The journey to Bethlehem', 'Luke 2:4', 'And Joseph also went up from Galilee, from the town of Nazareth, to Judea, to the city of David, which is called Bethlehem, because he was of the house and lineage of David,'),
            r('Psalm 130:5–8', 'Waiting for the Lord', 'Psalm 130:5–6', 'I wait for the LORD, my soul waits, and in his word I hope; my soul waits for the Lord more than watchmen for the morning, more than watchmen for the morning.'),
            r('Isaiah 52:7–10', 'Good news is on its way', 'Isaiah 52:7', 'How beautiful upon the mountains are the feet of him who brings good news, who publishes peace, who brings good news of happiness, who publishes salvation, who says to Zion, “Your God reigns.”'),
            r('John 1:1–5', 'Jesus is the eternal Word', 'John 1:5', 'The light shines in the darkness, and the darkness has not overcome it.'),
            r('Philippians 2:5–8', 'The King who made himself nothing', 'Philippians 2:7', 'but made himself nothing, taking the form of a servant, being born in the likeness of men.'),
            r('Psalm 24:7–10', 'Make room for the King of glory', 'Psalm 24:7', 'Lift up your heads, O gates! And be lifted up, O ancient doors, that the King of glory may come in.'),
            r('Galatians 4:4–7', 'God sent His Son to redeem us', 'Galatians 4:4–5', 'But when the fullness of time had come, God sent forth his Son, born of woman, born under the law, to redeem those who were under the law, so that we might receive adoption as sons.'),
            r('John 1:9–14', 'The true light was coming', 'John 1:9', 'The true light, which enlightens everyone, was coming into the world.'),
            r('John 3:16–17', 'God’s greatest gift', 'John 3:16', 'For God so loved the world, that he gave his only Son, that whoever believes in him should not perish but have eternal life.'),
            r('Luke 2:1–20', 'Jesus is born', 'Luke 2:7', 'And she gave birth to her firstborn son and wrapped him in swaddling cloths and laid him in a manger, because there was no place for them in the inn.'),
        ];
    }

    // The verse shown each day: index 0 outside December, 1-25 on that day of December.
    static get VERSES() {
        const days = ChristmasCountdown.READINGS.slice(1).map(({ ref, text }) => ({ ref, text }));
        return [{ ref: 'Luke 2:14', text: 'Glory to God in the highest, and on earth peace among those with whom he is pleased!' }, ...days];
    }

    // A verse as it is set on the screen, in quotation marks: speech inside it takes single
    // marks, and one left open where the verse breaks off is closed with it.
    static quoted(text) {
        let inner = String(text).replace(/“/g, '‘').replace(/”/g, '’');
        const open = (inner.match(/‘/g) || []).length;
        const shut = (text.match(/”/g) || []).length;
        if (open > shut) inner += '’';
        return `“${inner}”`;
    }

    // Faith Through Time (the owner's own site: the story of Scripture on one timeline). The
    // page only links to it.
    static get FAITH_THROUGH_TIME() {
        return 'https://faiththroughtime.com/';
    }

    // Where the whole of a day's reading can be read: its chapter in Faith Through Time's reader
    // (ESV unless the reader has chosen another there), the reading's verses marked, and the study
    // panel open on the verse this screen shows, with its cross-references and the prophecy it
    // foretells or fulfils. `shown` is that verse's reference ("Luke 1:30–31").
    static readingLink(reading, shown) {
        const parse = ref => /^(.+?) (\d+):(\d+)(?:[–-](\d+))?$/.exec(String(ref || '').trim());
        const m = parse(reading);
        if (!m) return `${ChristmasCountdown.FAITH_THROUGH_TIME}#/read`;
        const [, book, chapter, from, to] = m;
        const slug = book.toLowerCase().replace(/\s+/g, '-');
        let link = `${ChristmasCountdown.FAITH_THROUGH_TIME}#/read/${slug}/${chapter}?v=${to ? `${from}-${to}` : from}`;
        const verse = parse(shown);
        if (verse && verse[1] === book && verse[2] === chapter) link += `&study=${verse[3]}`;
        return link;
    }

    // What a screen reader hears instead of four flipping numbers.
    static spoken(state) {
        if (state.christmas) return 'It is Christmas Day';
        const part = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
        return `${part(state.days, 'day')}, ${part(state.hours, 'hour')} and ${part(state.minutes, 'minute')} until Christmas`;
    }
}

// --- The Advent calendar's days ---

// Where a lamp burns in a day's picture: [x, y, size] of each flame, as fractions of the
// picture's width, height and width (the wick's tip; half the flame's width). The renders
// have no flame of their own there: art/advent.py leaves it out and notes the place in
// art/build/advent.json.
const ADVENT_FLAMES = {
    2: [[0.4875, 0.8195, 0.0012]],
    3: [[0.808, 0.3559, 0.00855]],
    10: [[0.3324, 0.6903, 0.00214]],
    11: [[0.4019, 0.5501, 0.00144]],
    12: [[0.9777, 0.4163, 0.00163]],
    14: [[0.3318, 0.8185, 0.00215]],
    15: [[0.7282, 0.2471, 0.01156]],
};

// A watch fire in a day's picture (none now: the shepherds' was on the old 18th): [x, y, u], where it sits on the
// ground, as fractions of the picture's width and height, and half its width as a fraction of
// the picture's width. The render leaves only the ring of stones and the logs; the page lights it
// with paintFire, the night scene's own fire.
const ADVENT_FIRES = {};

// Further on Faith Through Time, for each day: [kind, slug, the words of the link]. `prophecy`
// opens the promise and its fulfilment side by side (the Old Testament promise on its own day,
// and again on the day its fulfilment is read); `event` and `person` open the sheet over the
// timeline (when it happened and who was there); `family` opens the family tree. The slugs are
// the site's own (its prophecy list and dataset).
const ADVENT_DEEPER = {
    1: [['event', 'the-fall', 'The Fall, on the timeline']],
    2: [['prophecy', 'seed-of-abraham', 'Promise kept: in thy seed shall all nations be blessed'], ['event', 'call-of-abraham', 'The call of Abraham, on the timeline']],
    3: [['prophecy', 'born-of-a-virgin', 'Promise kept: born of a virgin'], ['event', 'syro-ephraimite-war', 'King Ahaz besieged, when the sign was given']],
    4: [['prophecy', 'galilee-of-the-gentiles', 'Promise kept: a light in Galilee of the nations'], ['event', 'tiglath-pileser-takes-damascus-and-galilee', 'Galilee falls to Assyria: the darkness Isaiah spoke into']],
    5: [['prophecy', 'a-son-for-david', 'Promise kept: a son for David and his throne'], ['person', 'isaiah', 'Isaiah, on the timeline']],
    6: [['family', 'jesse', 'Jesse\u2019s family, on the line from Adam to Jesus'], ['person', 'isaiah', 'Isaiah, on the timeline']],
    7: [['prophecy', 'born-in-bethlehem', 'Promise kept: born in Bethlehem'], ['person', 'micah', 'Micah, on the timeline']],
    8: [['prophecy', 'voice-in-the-wilderness', 'Promise kept: the voice in the wilderness'], ['person', 'john-the-baptist', 'John the Baptist, on the timeline']],
    9: [['prophecy', 'elijah-to-come', 'Promise kept: Elijah before the day of the Lord'], ['event', 'birth-of-john-the-baptist', 'The birth of John the Baptist, on the timeline']],
    10: [['prophecy', 'a-son-for-david', 'Promise kept: a son for David and his throne'], ['event', 'annunciation-to-mary', 'The annunciation, on the timeline']],
    11: [['prophecy', 'born-of-a-virgin', 'Promise kept: born of a virgin'], ['person', 'mary-mother-of-jesus', 'Mary, on the timeline']],
    12: [['person', 'elizabeth', 'Elizabeth, on the timeline'], ['person', 'mary-mother-of-jesus', 'Mary, on the timeline']],
    13: [['person', 'mary-mother-of-jesus', 'Mary, on the timeline'], ['event', 'annunciation-to-mary', 'The annunciation, on the timeline']],
    14: [['prophecy', 'born-of-a-virgin', 'Promise kept: born of a virgin'], ['person', 'joseph-of-nazareth', 'Joseph, on the timeline']],
    15: [['event', 'birth-of-john-the-baptist', 'The birth of John the Baptist, on the timeline']],
    16: [['prophecy', 'born-in-bethlehem', 'Promise kept: born in Bethlehem'], ['event', 'birth-of-jesus', 'The birth of Jesus, on the timeline']],
    17: [['event', 'birth-of-jesus', 'What the watchmen waited for: the birth of Jesus, on the timeline']],
    18: [['person', 'isaiah', 'Isaiah, on the timeline']],
    19: [['event', 'john-written', 'When John wrote his Gospel, on the timeline']],
    20: [['person', 'paul', 'Paul, who wrote it, on the timeline']],
    21: [['person', 'david', 'David, whose psalm it is, on the timeline']],
    22: [['event', 'galatians-written', 'When Paul wrote to the Galatians, on the timeline']],
    23: [['person', 'jesus', 'Jesus, on the timeline']],
    24: [['event', 'john-written', 'When John wrote his Gospel, on the timeline']],
    25: [['prophecy', 'born-in-bethlehem', 'Promise kept: born in Bethlehem'], ['event', 'birth-of-jesus', 'The birth of Jesus, on the timeline']],
};

// What is behind each door, 1-25 (index 0 is unused): the day's reading and theme (see
// ChristmasCountdown.READINGS), its picture (assets/advent-NN.webp, rendered by
// art/advent.py; `alive` is the same picture a moment later, which fades slowly in and out
// over it so that one thing in the scene stirs; a day in NO_PICTURE_YET has none and shows
// its words alone), the sound heard as the door opens and, from the 20th, a few bars of a
// carol (both are effects of SoundService in script.js).
// 17-24: their old pictures showed the child, who is not born until the 25th (2026-12-17); new
// ones are to come.
const NO_PICTURE_YET = [17, 18, 19, 20, 21, 22, 23, 24];
const ADVENT_DAYS = [null,
    ['wind'], ['sheep'], ['chime'], ['harp'], ['lullaby'],
    ['chime'], ['sheep'], ['wind'], ['chime'], ['harp'],
    ['harp'], ['knock'], ['harp'], ['chime'], ['lullaby'],
    ['hooves'], ['wind'], ['harp'], ['chime'], ['harp', 'carol-town'],
    ['chime', 'carol-noel'], ['chime', 'carol-manger'], ['lullaby', 'carol-child'], ['glory', 'carol-angels'], ['glory', 'carol-joy'],
].map((entry, day) => entry && {
    day,
    title: ChristmasCountdown.READINGS[day].theme,
    reading: ChristmasCountdown.READINGS[day].reading,
    readingLink: ChristmasCountdown.readingLink(ChristmasCountdown.READINGS[day].reading, ChristmasCountdown.READINGS[day].ref),
    deeper: (ADVENT_DEEPER[day] || []).map(([kind, slug, text]) => ({ kind, text, href: `${ChristmasCountdown.FAITH_THROUGH_TIME}#/${kind}/${slug}` })),
    sound: entry[0],
    carol: entry[1] || null,
    art: NO_PICTURE_YET.includes(day) ? null : `assets/advent-${String(day).padStart(2, '0')}.webp`,
    alive: NO_PICTURE_YET.includes(day) ? null : `assets/advent-${String(day).padStart(2, '0')}b.webp`,
    flames: ADVENT_FLAMES[day] || [],
    fires: ADVENT_FIRES[day] || [],
});

// One living flame, as a candle or lamp flame really looks: a blue cup about the wick, a dim
// hollow just above it, a long pale-gold body brightest at its heart, an amber tip that thins
// away to nothing, and a soft glow on the air around. It sways and breathes slowly and
// slightly, never suddenly (owner's wish, 2026-11-29). (x, y) is the tip of the wick, s half
// the flame's width at its widest, a its own place in every rhythm; `still` holds it upright.
// The Hanukkah candles (hanukkah.js) and the lamps behind the Advent doors are both drawn by it.
function paintFlame(b, x, y, s, t, a, strength, still) {
    const lean = still ? 0 : s * (0.55 * Math.sin(t * 0.9 + a) + 0.25 * Math.sin(t * 2.3 + a * 1.9));
    const breath = still ? 1 : 1 + 0.05 * Math.sin(t * 2.9 + a * 3.1) + 0.03 * Math.sin(t * 6.7 + a);
    const tall = s * 6.4 * breath;
    const foot = y + s * 1.1;               // the flame sits down over the wick
    const tipX = x + lean;
    const tipY = foot - tall;
    const glow = (still ? 0.9 : 0.86 + 0.09 * Math.sin(t * 3.7 + a * 2.2)) * strength;

    // The glow on the air: wide and faint, then close and warm.
    b.globalCompositeOperation = 'lighter';
    b.globalAlpha = 1;
    const cy = foot - tall * 0.45;
    for (const [radius, inner, outer] of [[s * 26, 0.2, 0.05], [s * 9, 0.3, 0.1]]) {
        const halo = b.createRadialGradient(x, cy, 0, x, cy, radius);
        halo.addColorStop(0, `rgba(255, 196, 110, ${inner * glow})`);
        halo.addColorStop(0.35, `rgba(255, 160, 70, ${outer * glow})`);
        halo.addColorStop(1, 'rgba(255, 130, 40, 0)');
        b.fillStyle = halo;
        b.fillRect(x - radius, cy - radius, radius * 2, radius * 2);
    }

    // The body: widest low down, drawn out to a point that leans with the air.
    const body = (width, low, high, bend) => {
        const bx = x + lean * bend * 0.3;
        b.beginPath();
        b.moveTo(bx, low);
        b.bezierCurveTo(bx - width * 1.25, low - (low - high) * 0.04, bx - width * 1.0 + lean * bend * 0.35, low - (low - high) * 0.52, x + lean * bend, high);
        b.bezierCurveTo(bx + width * 1.0 + lean * bend * 0.35, low - (low - high) * 0.52, bx + width * 1.25, low - (low - high) * 0.04, bx, low);
        b.closePath();
        b.fill();
    };
    b.globalCompositeOperation = 'source-over';
    b.globalAlpha = strength;
    b.shadowColor = 'rgba(255, 150, 50, 0.75)';
    b.shadowBlur = s * 1.6;
    const fill = b.createLinearGradient(x, foot, tipX, tipY);
    fill.addColorStop(0, 'rgba(70, 120, 255, 0.5)');
    fill.addColorStop(0.1, 'rgba(120, 140, 230, 0.55)');
    fill.addColorStop(0.24, 'rgba(255, 190, 90, 0.9)');
    fill.addColorStop(0.5, 'rgba(255, 232, 160, 0.98)');
    fill.addColorStop(0.78, 'rgba(255, 196, 96, 0.9)');
    fill.addColorStop(1, 'rgba(255, 140, 40, 0)');
    b.fillStyle = fill;
    body(s, foot, tipY, 1);
    b.shadowBlur = 0;
    b.shadowColor = 'transparent';

    // The dim hollow about the wick, where the wax has not yet caught.
    const hollow = b.createRadialGradient(x, foot - tall * 0.2, 0, x, foot - tall * 0.2, s * 0.85);
    hollow.addColorStop(0, 'rgba(96, 60, 40, 0.5)');
    hollow.addColorStop(1, 'rgba(96, 60, 40, 0)');
    b.fillStyle = hollow;
    b.fillRect(x - s, foot - tall * 0.2 - s, s * 2, s * 2);

    // The bright heart, and the blue cup at the foot.
    b.globalCompositeOperation = 'lighter';
    b.globalAlpha = glow;
    const heart = b.createLinearGradient(x, foot - tall * 0.24, tipX, foot - tall * 0.86);
    heart.addColorStop(0, 'rgba(255, 244, 210, 0)');
    heart.addColorStop(0.3, 'rgba(255, 250, 228, 0.75)');
    heart.addColorStop(0.7, 'rgba(255, 236, 180, 0.5)');
    heart.addColorStop(1, 'rgba(255, 210, 120, 0)');
    b.fillStyle = heart;
    body(s * 0.6, foot - tall * 0.2, foot - tall * 0.88, 0.86);
    const cup = b.createRadialGradient(x, foot - s * 0.35, 0, x, foot - s * 0.35, s * 1.25);
    cup.addColorStop(0, 'rgba(90, 150, 255, 0.5)');
    cup.addColorStop(1, 'rgba(60, 110, 255, 0)');
    b.fillStyle = cup;
    b.fillRect(x - s * 1.3, foot - s * 1.7, s * 2.6, s * 2.6);
}

// The opened door: a picture of the day's moment in an arched frame, with its name and its
// verse. The two leaves swing slowly open on the picture and the verse arrives a phrase at a
// time (the motion is all in style.css, and is left out with reduced motion). A picture that
// is not there simply leaves the words.
// A watch fire, alive: a bed of embers, tongues of flame that rise, lean and fall each in their
// own time, the light they throw on the men and the ground, a thread of smoke, and sparks that
// climb and die. (x, foot) is where it sits on the ground, u half its width, live the time (one
// fixed moment where motion is unwelcome), warm a soft glow to paint light with, sparks a list
// of { life, offset, sway, lean }. The night scene's fire and the fire behind an Advent door
// (ADVENT_FIRES) are both drawn by it.
function paintFire(ctx, x, foot, u, live, warm, sparks) {
    // The fire's strength wanders: slow swells, quick flutters. 0..1.
    const power = 0.6 + 0.22 * Math.sin(live * 1.3) * Math.sin(live * 0.53 + 1) + 0.1 * Math.sin(live * 6.7 + 2) + 0.08 * Math.sin(live * 13.1);
    ctx.save();

    // Its light on the men, the sheep and the ground about it.
    ctx.globalCompositeOperation = 'lighter';
    const reach = u * 33.3;
    ctx.globalAlpha = 0.12 + 0.16 * power;
    ctx.drawImage(warm, x - reach / 2, foot - reach * 0.52, reach, reach * 0.8);
    const pool = u * 11.43;
    ctx.globalAlpha = 0.22 + 0.26 * power;
    ctx.drawImage(warm, x - pool / 2, foot - pool * 0.3, pool, pool * 0.42);

    // A thread of smoke, climbing and drifting off on the night air.
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 7; i++) {
        const p = ((live * 0.055 + i / 7) % 1);
        const sx = x + (p * p * 5.5 + Math.sin(live * 0.4 + i * 2.1 + p * 4) * 0.8 * p) * u;
        const sy = foot - u * (3 + p * 15);
        const r = u * (1.2 + p * 4.2);
        const smoke = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
        smoke.addColorStop(0, `rgba(150, 140, 135, ${0.085 * Math.sin(p * Math.PI)})`);
        smoke.addColorStop(1, 'rgba(150, 140, 135, 0)');
        ctx.fillStyle = smoke;
        ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
    }

    // The bed of embers, over the pale shape in the picture: an oval glow that fades out to nothing
    // all round (no outline, and no darker rim where it ends).
    ctx.save();
    ctx.translate(x, foot - u * 0.7);
    ctx.scale(1, 0.75);
    const reachBed = u * 2.3;
    const bed = ctx.createRadialGradient(0, 0, 0, 0, 0, reachBed);
    bed.addColorStop(0, 'rgba(255, 160, 60, 0.95)');
    bed.addColorStop(0.4, `rgba(${200 + 40 * power}, 78, 20, 0.75)`);
    bed.addColorStop(1, `rgba(${200 + 40 * power}, 78, 20, 0)`);
    ctx.fillStyle = bed;
    ctx.fillRect(-reachBed, -reachBed, reachBed * 2, reachBed * 2);
    ctx.restore();

    // The flames: dark red at the edges first, then orange, then the bright heart. A flame has no
    // outline, so where the fire is large enough to be seen closely (behind an Advent door) the
    // tongues are painted small on a canvas of their own and drawn up to size, which softens every
    // edge in proportion to the fire; the night scene's small fire is painted directly.
    const soft = u > 9 && typeof document !== 'undefined' ? Math.max(0.25, 9 / u) : 1;
    const left = x - u * 4.5, top = foot - u * 7, wide = u * 9, high = u * 8.2;
    let pen = ctx, sheet = null;
    if (soft < 1) {
        sheet = paintFire.sheet || (paintFire.sheet = document.createElement('canvas'));
        const sw = Math.ceil(wide * soft), sh = Math.ceil(high * soft);
        if (sheet.width !== sw || sheet.height !== sh) {
            sheet.width = sw;
            sheet.height = sh;
        }
        pen = sheet.getContext('2d');
        if (!pen) { pen = ctx; sheet = null; }
        else {
            pen.setTransform(1, 0, 0, 1, 0, 0);
            pen.clearRect(0, 0, sw, sh);
            pen.setTransform(soft, 0, 0, soft, -left * soft, -top * soft);
        }
    }
    const scale = sheet ? soft : 1;                // (shadows are measured in the canvas's own pixels)
    const tongue = (cx, width, height, lean) => {
        pen.beginPath();
        pen.moveTo(cx - width, foot);
        pen.bezierCurveTo(cx - width * 1.15, foot - height * 0.45, cx - width * 0.25 + lean * 0.5, foot - height * 0.7, cx + lean, foot - height);
        pen.bezierCurveTo(cx + width * 0.45 + lean * 0.5, foot - height * 0.62, cx + width * 1.15, foot - height * 0.4, cx + width, foot);
        pen.closePath();
        pen.fill();
    };
    const layers = [
        { n: 5, spread: 1.15, width: 0.62, height: 4.3, top: 'rgba(190, 40, 8, 0)', mid: 'rgba(235, 90, 20, 0.62)', low: 'rgba(250, 130, 30, 0.8)', base: 'rgba(250, 130, 30, 0)', mode: 'source-over' },
        { n: 4, spread: 0.8, width: 0.5, height: 3.4, top: 'rgba(255, 120, 20, 0)', mid: 'rgba(255, 165, 50, 0.85)', low: 'rgba(255, 205, 100, 0.95)', base: 'rgba(255, 205, 100, 0)', mode: 'source-over' },
        { n: 3, spread: 0.45, width: 0.34, height: 2.2, top: 'rgba(255, 210, 110, 0)', mid: 'rgba(255, 235, 170, 0.75)', low: 'rgba(255, 250, 225, 0.9)', base: 'rgba(255, 250, 225, 0)', mode: 'lighter' },
    ];
    pen.save();
    pen.shadowColor = 'rgba(255, 120, 30, 0.9)';
    pen.shadowBlur = u * (sheet ? 0.5 : 0.9) * scale;
    layers.forEach((layer, k) => {
        pen.globalCompositeOperation = layer.mode;
        pen.globalAlpha = 0.92;
        for (let i = 0; i < layer.n; i++) {
            const seed = k * 7.3 + i * 2.9;
            const place = layer.n === 1 ? 0 : (i / (layer.n - 1)) * 2 - 1;
            // Each tongue leaps and sinks on two rhythms of its own, and leans with the air.
            const leap = 0.5 + 0.5 * Math.sin(live * (3.1 + i * 0.7 + k) + seed) * Math.sin(live * (1.3 + i * 0.37) + seed * 1.7);
            const height = u * layer.height * (0.5 + 0.38 * leap + 0.3 * power) * (1 - 0.3 * Math.abs(place));
            const lean = u * (0.35 * Math.sin(live * 0.9 + 1) + 0.3 * Math.sin(live * (2.3 + i * 0.5) + seed)) + u * 0.25;
            const cx = x + place * u * layer.spread + u * 0.12 * Math.sin(live * 2.1 + seed);
            const fill = pen.createLinearGradient(0, foot, 0, foot - height);
            fill.addColorStop(0, layer.base);      // rising out of the embers, not standing on a line
            fill.addColorStop(0.18, layer.low);
            fill.addColorStop(0.5, layer.mid);
            fill.addColorStop(1, layer.top);
            pen.fillStyle = fill;
            tongue(cx, u * layer.width, height, lean);
        }
    });
    pen.restore();
    if (sheet) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(sheet, left, top, wide, high);
    }

    // Sparks: each climbs on the heat, wanders, and goes out.
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
    ctx.globalCompositeOperation = 'lighter';
    for (const spark of sparks) {
        const p = ((live + spark.offset) % spark.life) / spark.life;
        const sx = x + (spark.lean * 1.6 + Math.sin(p * 6 + spark.sway) * 0.7 * p + p * p * 1.6) * u;
        const sy = foot - u * (2.5 + p * 11);
        const size = u * 0.5 * (1 - p * 0.6);
        ctx.globalAlpha = 0.95 * Math.pow(1 - p, 1.6);
        ctx.drawImage(warm, sx - size, sy - size, size * 2, size * 2);
    }
    ctx.restore();
}

class AdventDoor {
    constructor(root) {
        this.root = root || null;
        this.day = null;
        if (!this.root) return;
        const find = name => this.root.querySelector(`[data-part="${name}"]`);
        this.art = find('art');
        this.alive = find('alive');
        this.date = find('date');
        this.title = find('title');
        this.verse = find('verse');
        this.reading = find('reading');
        this.deeper = find('deeper');              // links on to Faith Through Time
        this.flames = find('flames');              // a canvas over the picture: its lamps, alight
        for (const img of [this.art, this.alive]) {
            if (!img) continue;
            img.addEventListener('load', () => {
                img.hidden = false;
                if (this.onPicture) this.onPicture();
            });
            img.addEventListener('error', () => { img.hidden = true; });
        }
    }

    // The verse in the phrases it is read in: "And she brought forth her firstborn son," …
    static phrases(text) {
        return (String(text).match(/[^,;:.!?]+[,;:.!?)\u2018\u2019\u201C\u201D]*\s*/g) || [String(text)]).map(part => part.trim()).filter(Boolean);
    }

    isShowing() {
        return this.day !== null;
    }

    show(day, verse) {
        const info = ADVENT_DAYS[day];
        if (!info) return;
        this.day = day;
        if (!this.root) return;
        if (this.date) this.date.textContent = `${day} December`;
        if (this.title) this.title.textContent = info.title;
        if (this.verse) {
            const parts = AdventDoor.phrases(ChristmasCountdown.quoted(verse.text)).map((text, i) => {
                const span = document.createElement('span');
                span.className = 'cd-day-phrase';
                span.style.setProperty('--n', String(i));
                span.textContent = `${text} `;
                return span;
            });
            const ref = document.createElement('cite');
            ref.className = 'cd-day-phrase cd-day-ref';
            ref.style.setProperty('--n', String(parts.length));
            ref.textContent = `\u2014 ${verse.ref}, ESV`;
            this.verse.replaceChildren(...parts, ref);
        }
        const away = (href, text, title) => {
            const link = document.createElement('a');
            link.href = href;
            link.target = '_blank';
            link.rel = 'noopener';
            link.textContent = text;
            if (title) link.title = title;
            return link;
        };
        if (this.reading) {
            // The whole reading is a step away, in its chapter on Faith Through Time.
            this.reading.replaceChildren('Today\u2019s reading: ', away(info.readingLink, info.reading,
                `Read ${info.reading} on Faith Through Time, with cross-references`));
        }
        if (this.deeper) {
            // And further: the promise and its fulfilment, when it happened, who was there.
            const links = info.deeper.map(d => away(d.href, d.text));
            const parts = links.flatMap((link, i) => (i ? [' \u00b7 ', link] : [link]));
            this.deeper.replaceChildren(...(links.length ? ['Go deeper on Faith Through Time: ', ...parts] : []));
            this.deeper.hidden = !links.length;
        }
        for (const [img, src] of [[this.art, info.art], [this.alive, info.alive]]) {
            if (!img) continue;
            img.hidden = true;                     // until it has loaded
            if (src) img.setAttribute('src', src);
            else img.removeAttribute('src');
        }
        if (this.art) this.art.alt = info.title;
        // A day whose scene is still to be made: its words fill the frame, like an inscription.
        this.root.classList.toggle('words-only', !info.art);
        // Shut, then open: the leaves swing from the start each time.
        this.root.classList.remove('open');
        this.root.hidden = false;
        void this.root.offsetWidth;
        this.root.classList.add('open');
    }

    hide() {
        this.day = null;
        if (!this.root) return;
        this.root.classList.remove('open');
        this.root.hidden = true;
    }

    // Where a point of the picture (fractions of its width and height) falls in a box w by h
    // that the picture covers, as style.css lays it (object-fit: cover, centred).
    static place(w, h, fx, fy) {
        const scale = Math.max(w / 16, h / 9);
        return { x: w / 2 + (fx - 0.5) * 16 * scale, y: h / 2 + (fy - 0.5) * 9 * scale, width: 16 * scale };
    }

    // The day's lamps, burning: called every frame while a door is open (`still` once, upright,
    // where motion is unwelcome). The canvas lies exactly over the picture and drifts with it.
    draw(t, still, ratio = 1) {
        const canvas = this.flames;
        const info = ADVENT_DAYS[this.day];
        if (!canvas || !canvas.getContext) return;
        const shown = info && this.art && !this.art.hidden;
        const lit = shown ? info.flames : [];
        const fires = shown ? info.fires || [] : [];
        const box = canvas.parentNode || canvas;     // (the canvas itself has no size while it is hidden)
        const w = box.clientWidth, h = box.clientHeight;
        if ((!lit.length && !fires.length) || !w || !h) {
            canvas.hidden = true;
            return;
        }
        canvas.hidden = false;
        const k = Math.min(2, ratio || 1);
        if (canvas.width !== Math.round(w * k) || canvas.height !== Math.round(h * k)) {
            canvas.width = Math.round(w * k);
            canvas.height = Math.round(h * k);
        }
        const b = canvas.getContext('2d');
        if (!b) return;
        b.setTransform(k, 0, 0, k, 0, 0);
        b.clearRect(0, 0, w, h);
        lit.forEach(([fx, fy, size], i) => {
            const at = AdventDoor.place(w, h, fx, fy);
            b.save();
            paintFlame(b, at.x, at.y, size * at.width, t, i * 2.39 + this.day, 1, still);
            b.restore();
        });
        if (fires.length && !this.warm) {
            this.warm = CountdownScene.softDot(96, '255,196,110');
            const rnd = countdownSeeded(1218);
            this.sparks = Array.from({ length: 16 }, () => ({ life: 2.2 + rnd() * 2.6, offset: rnd() * 5, sway: rnd() * Math.PI * 2, lean: rnd() - 0.5 }));
        }
        for (const [fx, fy, u] of fires) {
            const at = AdventDoor.place(w, h, fx, fy);
            paintFire(b, at.x, at.y, u * at.width, still ? 3 : t, this.warm, this.sparks);
        }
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

// The rendered scene (art/countdown.py -> art/post.py), a 16:9 picture with a transparent sky,
// in two layers so that the near things can move a little against the far ones:
//   src    the village, the fields and the hills (what lies behind the shelter is filled in)
//   near   the shelter, the people in it and the ground at our feet
// `roof`, `manger`, `fire` and `lamps` are where the shelter's roof, the manger, the shepherds'
// watch fire and the three oil lamps sit, as fractions of the picture's width and height — the
// script prints them; the star hangs above the roof. `windows` are places in the village where
// a lamp is lit behind a window: through Advent one more for each door of the calendar that
// is open, in this order (24 of them, all lit from Christmas Eve); the rest of the year now one, now another. `field` is where the view rests when it travels
// out to the shepherds. `patches` are the figures that come and go with the story (see
// ChristmasCountdown.story): each is a small picture laid over its `box` (x0, y0, x1, y1, as
// fractions; art/post.py prints the boxes), on the `near` layer if it says so.
const COUNTDOWN_LAND = {
    src: 'assets/countdown-land.webp',
    near: 'assets/countdown-near.webp',
    aspect: 16 / 9,
    roof: [0.7056, 0.4811],
    manger: [0.7142, 0.7259],
    fire: [0.2133, 0.6610],
    field: 0.34,
    lamps: [[0.6525, 0.7838], [0.8486, 0.6470], [0.5863, 0.6710]],
    windows: [[0.3475, 0.5334], [0.0294, 0.5319], [0.2912, 0.5224], [0.3816, 0.489], [0.4575, 0.4945], [0.1476, 0.5394], [0.364, 0.5319], [0.2568, 0.5224],
        [0.4099, 0.4502], [0.31, 0.5558], [0.4662, 0.5224], [0.1162, 0.506], [0.3475, 0.5837], [0.4222, 0.4945], [0.2878, 0.5558], [0.3486, 0.4621],
        [0.1694, 0.5503], [0.3794, 0.5693], [0.4452, 0.5095], [0.2688, 0.5319], [0.3881, 0.4557], [0.3052, 0.5194], [0.1414, 0.5115], [0.3475, 0.5558]],
    patches: {
        'shepherds-field': { src: 'assets/countdown-shepherds-field.webp', box: [0.1449, 0.5951, 0.2793, 0.7285] },
        'shepherds-road': { src: 'assets/countdown-shepherds-road.webp', box: [0.2473, 0.5437, 0.4746, 0.7542] },
        'shepherds-manger': { src: 'assets/countdown-shepherds-manger.webp', box: [0.5367, 0.5590, 0.8914, 0.8486], near: true },
        'magi-far': { src: 'assets/countdown-magi-far.webp', box: [0.3832, 0.4799, 0.5652, 0.6403] },
        'magi-mid': { src: 'assets/countdown-magi-mid.webp', box: [0.3324, 0.5361, 0.5449, 0.6979] },
        'magi-near': { src: 'assets/countdown-magi-near.webp', box: [0.3063, 0.5618, 0.5359, 0.7368] },
        'magi-manger': { src: 'assets/countdown-magi-manger.webp', box: [0.5320, 0.5507, 0.8910, 0.8514], near: true },
    },
    // The living loop: a short silent film of the shelter in which Mary, Joseph, the child and
    // the sheep stir (art/countdown.py, ART_ALIVE), laid over that part of the near layer
    // through a soft-edged mask. One film for each state of the shelter.
    alive: {
        box: [0.3883, 0.5451, 1.0000, 0.8590],
        mask: 'assets/countdown-alive-mask.webp',
        films: {
            base: 'assets/countdown-alive.mp4',
            'shepherds-manger': 'assets/countdown-alive-shepherds.mp4',
            'magi-manger': 'assets/countdown-alive-magi.mp4',
        },
    },
    // The trees that sway in the wind (art/post.py, tree_sprites): each is cut out of the
    // picture into one sheet (`at`: x, y, width, height there) and drawn back at `box`, leaning
    // a little from the box's foot, where it stays still. `near` ones ride on the near layer.
    trees: {
        src: 'assets/countdown-trees.webp',
        list: [
            { at: [0, 0, 505, 70], box: [0.7570, 0.3493, 0.9543, 0.3979] },
            { at: [507, 0, 48, 73], box: [0.2941, 0.4056, 0.3129, 0.4562] },
            { at: [557, 0, 110, 90], box: [0.2426, 0.4000, 0.2855, 0.4625] },
            { at: [669, 0, 40, 79], box: [0.3574, 0.4146, 0.3730, 0.4694] },
            { at: [711, 0, 373, 126], box: [0.2129, 0.4458, 0.3586, 0.5333] },
            { at: [1086, 0, 175, 94], box: [0.2914, 0.4681, 0.3598, 0.5333] },
            { at: [1263, 0, 635, 116], box: [0.0000, 0.4604, 0.2480, 0.5410] },
            { at: [1900, 0, 342, 341], box: [0.8664, 0.1521, 1.0000, 0.3889], near: true },
            { at: [2244, 0, 426, 423], box: [0.0000, 0.2986, 0.1664, 0.5924], near: true },
        ],
    },
    // The shepherds' field alive too (art/countdown.py, ART_ALIVE_FIELD): the shepherds warm
    // themselves at the fire and look about, the sheep graze. Laid over the far layer, under the
    // fire (which is drawn live). `shepherds` with them there, `flock` the sheep alone.
    watch: {
        box: [0.1207, 0.6153, 0.3480, 0.7139],
        mask: 'assets/countdown-watch-mask.webp',
        films: {
            shepherds: 'assets/countdown-watch.mp4',
            flock: 'assets/countdown-watch-flock.mp4',
        },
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
        this.land = null;          // the far layer
        this.near = null;          // the near layer
        this.light = 0;            // the light of the hour (ChristmasCountdown.sky)
        this.dawn = false;
        this.look = 0;             // where the view rests: 0 the shelter .. 1 the shepherds' field
        this.lookTarget = null;    // set by a drag or a glance; null lets the view travel by itself
        this.lookUntil = 0;        // scene seconds until which lookTarget holds
        this.lookQuick = false;    // a drag: the view keeps up with the finger
        this.lookSpeed = 0;        // how fast the view is turning, so it never starts or stops with a jolt
        this.lastT = 0;
        this.onReady = null;       // called when a picture arrives, so a still scene can repaint
        this.story = { shepherds: 'field', magi: null, host: false, star: 0, doors: null };
        this.patches = {};         // name -> loaded picture
        this.burstAt = null;       // when Christmas arrived while the screen was open (scene seconds)
        // The living films, for each place that has them (the shelter: `alive`; the shepherds'
        // field: `watch`): films (state -> a <video>, never on the page), the mask, a small
        // canvas holding the film's current picture cut to the mask, the state showing, and
        // when (scene seconds) the film now showing first appeared.
        this.living = {};
        for (const place of CountdownScene.LIVING) this.living[place] = { films: {}, mask: null, frame: null, showing: null, since: null };
        this.awake = false;        // the screen is open and moving: films may play
        this.load(COUNTDOWN_LAND.src, img => { this.land = img; });
        this.load(COUNTDOWN_LAND.near, img => { this.near = img; });
        for (const place of CountdownScene.LIVING) this.load(COUNTDOWN_LAND[place].mask, img => { this.living[place].mask = img; });
        this.treeSheet = null;     // the trees that sway (COUNTDOWN_LAND.trees)
        if (COUNTDOWN_LAND.trees.list.length) this.load(COUNTDOWN_LAND.trees.src, img => { this.treeSheet = img; });
    }

    // How far tree i leans at scene time t: a slow sway in the wind, its own way, now and then a
    // little more in a gentle gust. A slant: how far its top moves for each unit of its height
    // (at most about 1/70: a tree on screen 200 pixels tall sways 3 pixels).
    static lean(t, i) {
        const gust = 0.55 + 0.45 * Math.sin((t * 2 * Math.PI) / 37 + i * 0.9);
        const sway = 0.65 * Math.sin((t * 2 * Math.PI) / 8.3 + i * 1.7) + 0.35 * Math.sin((t * 2 * Math.PI) / 4.9 + i * 2.6);
        return 0.009 * gust * (0.6 + sway);
    }

    // The trees of one layer, each leaning from its foot (where it meets the still picture).
    drawTrees(ctx, t, near, dx) {
        if (!this.treeSheet) return;
        const { at } = this;
        COUNTDOWN_LAND.trees.list.forEach((tree, i) => {
            if (!!tree.near !== near) return;
            const [sx, sy, sw, sh] = tree.at;
            const [x0, y0, x1, y1] = tree.box;
            const foot = at.y + y1 * at.dh;
            const slant = this.drift ? CountdownScene.lean(t, i) : 0;
            ctx.save();
            ctx.transform(1, 0, -slant, 1, slant * foot, 0);   // x moves by slant x the height above the foot
            ctx.drawImage(this.treeSheet, sx, sy, sw, sh, at.x + dx + x0 * at.dw, at.y + y0 * at.dh, (x1 - x0) * at.dw, (y1 - y0) * at.dh);
            ctx.restore();
        });
    }

    // The places in the picture that have living films.
    static get LIVING() { return ['alive', 'watch']; }

    // The shelter's films and the one showing (kept under their first names).
    get films() { return this.living.alive.films; }
    get showing() { return this.living.alive.showing; }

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
        this.playFilm();
    }

    // Which film of the shelter goes with the story: the family alone, or with their visitors.
    static aliveState(story) {
        if (story.magi === 'manger') return 'magi-manger';
        return story.shepherds === 'manger' ? 'shepherds-manger' : 'base';
    }

    // Which film of the field goes with the story: the shepherds by their fire, or (once they
    // have gone to Bethlehem) the sheep alone.
    static watchState(story) {
        return story.shepherds === 'field' ? 'shepherds' : 'flock';
    }

    // The film for a state of a place, made the first time it is wanted. (Silent, looping, never
    // added to the page: it is only a source of pictures for the canvas.)
    film(state, place = 'alive') {
        const films = this.living[place].films;
        if (state in films) return films[state];
        let video = null;
        try {
            video = document.createElement('video');
            video.muted = true;
            video.defaultMuted = true;
            video.loop = true;
            video.playsInline = true;
            video.setAttribute('muted', '');
            video.setAttribute('playsinline', '');
            video.preload = 'auto';
            video.src = COUNTDOWN_LAND[place].films[state];
        } catch (_) {
            video = null;
        }
        films[state] = video;
        return video;
    }

    // The screen has opened (wake) or closed (rest): films play only while it is open and moving.
    wake() {
        this.awake = true;
        this.playFilm();
    }

    rest() {
        this.awake = false;
        this.playFilm();
    }

    // Plays the films that go with the story, in each place, and stops the others.
    playFilm() {
        const moving = this.awake && this.drift && this.b;
        this.playPlace('alive', moving ? CountdownScene.aliveState(this.story) : null);
        this.playPlace('watch', moving ? CountdownScene.watchState(this.story) : null);
    }

    playPlace(place, wanted) {
        const living = this.living[place];
        if (wanted && !(wanted in living.films)) this.film(wanted, place);
        for (const [state, video] of Object.entries(living.films)) {
            if (!video) continue;
            try {
                if (state === wanted) {
                    const playing = video.play();
                    if (playing && typeof playing.catch === 'function') playing.catch(() => { });
                } else {
                    video.pause();
                }
            } catch (_) { }
        }
        if (living.showing !== wanted) living.since = null;
        living.showing = wanted;
    }

    // A place's film, as it is at this moment, cut to its soft-edged mask; null until it is running.
    filmPicture(place = 'alive') {
        const living = this.living[place];
        const video = living.showing ? living.films[living.showing] : null;
        if (!video || !living.mask || video.readyState < 2 || video.paused || !video.videoWidth) return null;
        if (!living.frame) living.frame = document.createElement('canvas');
        const c = living.frame;
        if (c.width !== video.videoWidth || c.height !== video.videoHeight) {
            c.width = video.videoWidth;
            c.height = video.videoHeight;
        }
        const g = c.getContext('2d');
        g.globalCompositeOperation = 'copy';
        g.drawImage(video, 0, 0, c.width, c.height);
        g.globalCompositeOperation = 'destination-in';
        g.drawImage(living.mask, 0, 0, c.width, c.height);
        return c;
    }

    // Lays a place's film over the picture, coming in gently when it is ready.
    layFilm(place, t, lay, dx) {
        const moving = this.filmPicture(place);
        if (!moving) return;
        const living = this.living[place];
        if (living.since === null) living.since = t;
        const was = this.b.globalAlpha;
        this.b.globalAlpha = Math.max(0, Math.min(1, (t - living.since) / 1.5));
        lay(moving, COUNTDOWN_LAND[place].box, dx);
        this.b.globalAlpha = was;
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

    // The light of the hour: { light: 0..1, dawn } from ChristmasCountdown.sky.
    setSky(sky) {
        this.light = Math.max(0, Math.min(1, Number(sky && sky.light) || 0));
        this.dawn = Boolean(sky && sky.dawn);
    }

    // True when the screen is too narrow to show the whole picture, so there is somewhere to look.
    canLook() {
        return this.ready() && this.at.dw > this.w * 1.04;
    }

    // Turns the view: 0 rests on the shelter, 1 on the shepherds' field. It stays there for
    // `seconds`, then goes back to travelling by itself. `quick` is for a drag, where the
    // view must keep up with the finger; otherwise it turns slowly.
    lookTo(look, seconds = 25, quick = false) {
        this.lookTarget = Math.max(0, Math.min(1, look));
        this.lookUntil = this.lastT + seconds;
        this.lookQuick = Boolean(quick);
    }

    // The view's own round, in seconds: it rests on the shelter, glides out to the fields,
    // stays a while, and glides back. The glides are long and ease in and out, so the picture
    // is never seen to start or stop.
    static get ROUND() {
        return { rest: 50, glide: 45, stay: 20 };
    }

    // Where the view should be heading at scene time t.
    lookGoal(t) {
        if (this.lookTarget !== null && t < this.lookUntil) return this.lookTarget;
        this.lookTarget = null;
        this.lookQuick = false;
        if (!this.drift) return 0;
        const { rest, glide, stay } = CountdownScene.ROUND;
        const phase = t % (rest + glide + stay + glide);
        const ease = p => p * p * p * (p * (p * 6 - 15) + 10);
        if (phase < rest) return 0;
        if (phase < rest + glide) return ease((phase - rest) / glide);
        if (phase < rest + glide + stay) return 1;
        return 1 - ease((phase - rest - glide - stay) / glide);
    }

    // Moves the view towards where it is heading, over dt seconds. It gathers and loses speed
    // gradually (a critically damped spring), so a change of mind is never a jolt.
    turn(goal, dt) {
        if (!this.drift) {
            this.look = goal;
            this.lookSpeed = 0;
            return;
        }
        const rate = this.lookQuick ? 14 : 0.32;
        const gap = this.look - goal;
        const step = (this.lookSpeed + rate * gap) * dt;
        const decay = Math.exp(-rate * dt);
        this.lookSpeed = (this.lookSpeed - rate * step) * decay;
        this.look = goal + (gap + step) * decay;
    }

    // Where the picture is drawn: it spans the screen and stands on its bottom edge. Its own
    // sky is transparent, so on a tall screen it is kept smaller, leaving the top of the screen
    // to the clock and the star. Where the screen is too narrow for all of it, `look` chooses
    // the part shown: 0 centres the shelter, 1 the shepherds' field.
    static place(w, h, look = 0) {
        const { aspect, roof, manger, field } = COUNTDOWN_LAND;
        const wide = w / h >= 1.15;
        const dh = Math.max(w / aspect, h * (wide ? 1 : 0.62));   // drawn height
        const dw = dh * aspect;
        // The two ends of the turn are worked out first and the view moves evenly between
        // them, so the whole of a turn is movement (none of it spent against the picture's edge).
        const edge = centre => Math.min(0, Math.max(w - dw, w / 2 - centre * dw));
        const x = edge(roof[0]) + (edge(field) - edge(roof[0])) * Math.max(0, Math.min(1, look));
        const roofX = x + roof[0] * dw;
        const y = h - dh;
        const roofY = y + roof[1] * dh;
        return {
            x, y, dw, dh,
            roof: { x: roofX, y: roofY },
            manger: { x: x + manger[0] * dw, y: y + manger[1] * dh },
            fire: { x: x + COUNTDOWN_LAND.fire[0] * dw, y: y + COUNTDOWN_LAND.fire[1] * dh },
            // The star stands high over the shelter where there is open sky beside the clock,
            // and just above the roof on a tall screen, where the clock fills the top.
            star: { x: roofX, y: wide ? Math.max(h * 0.13, roofY - h * 0.27) : roofY - h * 0.085 },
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
        this.at = CountdownScene.place(w, h, this.look);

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
        // Village windows: each is lit for part of a long, slow round of its own.
        this.windows = COUNTDOWN_LAND.windows.map(([x, y]) => ({ x, y, round: 80 + rnd() * 140, lit: 0.35 + rnd() * 0.4, offset: rnd() * 200 }));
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
        const dt = Math.max(0, Math.min(0.25, t - this.lastT));
        this.lastT = t;
        const { b, w, h } = this;
        // The view turns gently towards where it is heading (at once, when nothing moves).
        this.turn(this.lookGoal(t), dt);
        const at = this.at = CountdownScene.place(w, h, this.look);
        b.globalAlpha = 1;
        b.globalCompositeOperation = 'source-over';
        b.drawImage(this.sky, 0, 0, w, h);
        this.drawHour(b);
        this.drawStars(b, t);
        this.drawShootingStar(b, t);
        this.drawHost(b, t);
        // The star and the land drift in and out together, a few percent over a minute and a
        // half, centred on the manger — so the picture breathes without anyone noticing why.
        // And the view sways a hand's breadth from side to side: the shelter, being near,
        // moves more than the village behind it, and the star not at all.
        const zoom = this.drift ? 1.02 + 0.035 * (0.5 - 0.5 * Math.cos((t * 2 * Math.PI) / 90)) : 1;
        const sway = this.drift ? at.dw * 0.004 * Math.sin((t * 2 * Math.PI) / 64) : 0;
        const far = sway * 0.2;
        b.save();
        b.translate(at.manger.x, at.manger.y);
        b.scale(zoom, zoom);
        b.translate(-at.manger.x, -at.manger.y);
        this.drawStar(b, t);
        // (The trees are cut out of the two layers, so the picture waits for them too.)
        if (this.land && this.near && (this.treeSheet || !COUNTDOWN_LAND.trees.list.length)) {
            const patches = CountdownScene.patchNames(this.story).map(name => ({ ...COUNTDOWN_LAND.patches[name], img: this.patches[name] }));
            const lay = (img, box, dx) => {
                const [x0, y0, x1, y1] = box;
                if (img && x1 > x0) b.drawImage(img, at.x + dx + x0 * at.dw, at.y + y0 * at.dh, (x1 - x0) * at.dw, (y1 - y0) * at.dh);
            };
            const whole = [0, 0, 1, 1];
            lay(this.land, whole, far);
            patches.filter(p => !p.near).forEach(p => lay(p.img, p.box, far));
            this.layFilm('watch', t, lay, far);         // the shepherds and their sheep, alive, under the fire
            this.drawTrees(b, t, false, far);
            b.save();
            b.translate(far, 0);
            this.drawWindows(b, t);
            this.drawMist(b, t);
            this.drawFieldGlory(b, t);
            this.drawFire(b, t);
            b.restore();
            lay(this.near, whole, sway);
            patches.filter(p => p.near).forEach(p => lay(p.img, p.box, sway));
            // The living shelter, over the still one.
            this.layFilm('alive', t, lay, sway);
            this.drawTrees(b, t, true, sway);
            b.save();
            b.translate(sway, 0);
            this.drawLamplight(b, t);
            b.restore();
        }
        b.restore();
        b.drawImage(this.shade, 0, 0, w, h);
    }

    // The light of the hour, laid over the night sky: a paler blue climbing from the hills, and
    // low down the last warmth of the day gone or the first of the one coming.
    drawHour(ctx) {
        const light = this.glory ? Math.max(this.light, 0.4) : this.light;
        if (light <= 0) return;
        const { w, at } = this;
        const horizon = at.roof.y + (at.manger.y - at.roof.y) * 0.25;
        const warm = this.dawn ? '255,190,132' : '236,142,96';
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const g = ctx.createLinearGradient(0, 0, 0, horizon);
        g.addColorStop(0, `rgba(40,70,140,${0.16 * light})`);
        g.addColorStop(0.55, `rgba(66,104,176,${0.42 * light})`);
        g.addColorStop(0.86, `rgba(128,146,196,${0.55 * light})`);
        g.addColorStop(1, `rgba(${warm},${0.72 * light})`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, horizon);
        ctx.restore();
    }

    // Lamps behind village windows: now one is lit, now another goes dark.
    drawWindows(ctx, t) {
        const { at } = this;
        const size = at.dw * 0.0075;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const doors = this.story.doors;
        this.windows.forEach((win, i) => {
            const lit = this.windowLight(win, i, doors, t);
            if (lit <= 0) return;
            const x = at.x + win.x * at.dw;
            const y = at.y + win.y * at.dh;
            // A small lit opening in the wall, and the glow it throws round itself.
            const waver = 0.9 + 0.1 * Math.sin(t * 1.3 + win.offset);
            ctx.globalAlpha = 0.9 * lit * waver;
            ctx.fillStyle = '#ffcf85';
            ctx.fillRect(x - size * 0.16, y - size * 0.26, size * 0.32, size * 0.52);
            ctx.globalAlpha = 0.5 * lit * waver;
            ctx.drawImage(this.warm, x - size * 0.6, y - size * 0.6, size * 1.2, size * 1.2);
            ctx.globalAlpha = 0.14 * lit;
            ctx.drawImage(this.warm, x - size * 2, y - size * 2, size * 4, size * 4);
        });
        ctx.restore();
    }

    // How brightly window `i` is lit at time `t`, 0..1. In the season the first `doors` of
    // them are lit and stay lit, each taking four seconds to kindle or to die when the number
    // changes; outside it each is lit for the first part of a long round of its own.
    windowLight(win, i, doors, t) {
        if (doors === null || doors === undefined) {
            win.glow = undefined;
            const phase = ((t + win.offset) % win.round) / win.round;
            const edge = 4 / win.round;
            return Math.max(0, Math.min(1, phase / edge, (win.lit - phase) / edge));
        }
        const goal = i < doors ? 1 : 0;
        if (win.glow === undefined || !this.drift) win.glow = goal;       // as it stands, when first seen
        const step = Math.max(0, Math.min(1, (t - (win.seen === undefined ? t : win.seen)) / 4));
        win.seen = t;
        win.glow += Math.max(-step, Math.min(step, goal - win.glow));
        return win.glow;
    }

    drawStars(ctx, t) {
        const quick = this.glory ? 1.6 : 1;
        const veil = 1 - 0.5 * this.light;                         // fewer stars show in a paler sky
        for (const s of this.stars) {
            const twinkle = 0.6 + 0.4 * Math.sin(t * s.speed * quick + s.phase);
            const lift = this.glory && s.festive ? 1.8 : 1;
            ctx.globalAlpha = Math.min(1, s.a * twinkle * lift * veil);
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

    // The shepherds' watch fire. The rendered picture has only a pale shape where it burns;
    // the fire itself is drawn here, alive: a bed of embers, tongues of flame that rise, lean
    // and fall each in their own time, the light they throw on the men and the ground, a thread
    // of smoke, and sparks that climb and die.
    drawFire(ctx, t) {
        const { x, y } = this.at.fire;
        const u = this.at.dw * 0.0021;             // half the width of the fire: knee-high to the men beside it
        // It burns on the logs in the ring of stones, which lie 2.9 of u below the fire's mark in
        // the picture (once the rendered flames were painted out whole, a fire set any higher
        // hung in the air).
        paintFire(ctx, x, y + u * 2.9, u, this.drift ? t : 3, this.warm, this.sparks);   // a still scene shows one moment of it
    }

    // The oil lamps breathe very slightly, like real flames: the whole lit shelter with them,
    // and each small flame a little faster, in its own time.
    drawLamplight(ctx, t) {
        const { at } = this;
        const { x, y } = at.manger;
        const flicker = 0.5 + 0.5 * Math.sin(t * 2.1) * Math.sin(t * 0.83 + 1.2);
        const size = at.dw * 0.16;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.05 + 0.06 * flicker + (this.glory ? 0.06 : 0);
        ctx.drawImage(this.warm, x - size / 2, y - size * 0.62, size, size);
        COUNTDOWN_LAND.lamps.forEach(([lx, ly], i) => {
            const waver = 0.5 + 0.5 * Math.sin(t * (5.3 + i * 1.7) + i * 2.1) * Math.sin(t * (2.2 + i * 0.6) + i);
            const glow = at.dw * 0.022;
            ctx.globalAlpha = 0.1 + 0.2 * waver;
            ctx.drawImage(this.warm, at.x + lx * at.dw - glow / 2, at.y + ly * at.dh - glow * 0.56, glow, glow);
        });
        ctx.restore();
    }
}

// --- The flip clock ---

// Days, hours, minutes and seconds on split-flap cards, built inside `el`. (The Hanukkah
// countdown in hanukkah.js uses it too.)
class FlipClock {
    constructor(el) {
        this.el = el || null;
        this.units = {};
        if (!this.el) return;
        this.el.replaceChildren();
        for (const unit of ['days', 'hours', 'minutes', 'seconds']) {
            const box = FlipClock.make('div', 'cd-unit');
            box.dataset.unit = unit;
            const digits = FlipClock.make('div', 'cd-digits');
            box.append(digits, FlipClock.make('span', 'cd-label', unit));
            this.el.append(box);
            this.units[unit] = { digits, label: box.lastChild, cards: [] };
        }
    }

    static make(tag, className, text) {
        const node = document.createElement(tag);
        node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    static card() {
        const card = FlipClock.make('span', 'cd-card');
        card.append(
            FlipClock.make('span', 'cd-half cd-top'), FlipClock.make('span', 'cd-half cd-bottom'),
            FlipClock.make('span', 'cd-half cd-flap-top'), FlipClock.make('span', 'cd-half cd-flap-bottom')
        );
        return card;
    }

    // Shows `text` (digits) on one unit, with its label ("day" / "days").
    set(name, text, label) {
        const unit = this.units[name];
        if (!unit) return;
        unit.label.textContent = label;
        while (unit.cards.length < text.length) {
            const card = FlipClock.card();
            unit.cards.push(card);
            unit.digits.append(card);
        }
        while (unit.cards.length > text.length) unit.cards.shift().remove();
        unit.digits.dataset.value = text;
        [...text].forEach((digit, i) => FlipClock.flip(unit.cards[i], digit));
    }

    // Four pieces per card: the new top waits underneath, the old top folds down, the new
    // bottom folds into place over the old bottom. With animation off it simply shows the new digit.
    static flip(card, digit) {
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
}

// --- The screen ---

class CountdownUI {
    // options: root (the #countdownScreen element), openers (buttons that open it and show the
    // "N sleeps" teaser and a small running clock), sound (the app's SoundService), now
    // (() => Date), onOpen (called when opened), onSnowLevel (told how hard it should be snowing
    // on the gift picker behind; this screen itself has no snow), music ({ isOn(), toggle() }:
    // the page's own music, which plays on here; the ♪ button is its switch), onShare (called
    // when the link is copied), view (window; injected in tests).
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
        this.viewDay = null;       // a door of the Advent calendar being looked at (1-25), or null for today
        this.calendarKey = '';
        this.drag = null;
        this.installPrompt = null;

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
        this.eyebrow = find('countdownEyebrow');
        this.calendar = find('countdownCalendar');
        this.viewing = find('countdownViewing');
        this.viewingText = find('countdownViewingText');
        this.todayBtn = find('countdownToday');
        this.layoutBtn = find('countdownLayout');
        this.installBtn = find('countdownInstall');
        this.doors = [];
        this.door = new AdventDoor(find('countdownDay'));
        // Where the scene is held still the lamps are too: drawn once, upright, when the picture arrives.
        this.door.onPicture = () => { if (this.stillScene()) this.door.draw(30, true, this.view.devicePixelRatio); };
        this.doorTimers = [];
        const shut = find('countdownDayClose');
        if (shut) shut.addEventListener('click', () => this.showDay(null));
        this.scene = new CountdownScene(find('countdownSky'));
        this.scene.onReady = () => { if (this.isOpen() && this.stillScene()) this.scene.draw(30); };
        this.scene.drift = !this.stillScene();

        this.flipClock = new FlipClock(this.clock);
        this.buildCalendar();

        this.openers.forEach(btn => btn.addEventListener('click', () => this.open()));
        if (this.closeBtn) this.closeBtn.addEventListener('click', () => this.close());
        if (this.fullBtn) this.fullBtn.addEventListener('click', () => this.toggleFullscreen());
        if (this.musicBtn) this.musicBtn.addEventListener('click', () => this.toggleMusic());
        if (this.shareBtn) this.shareBtn.addEventListener('click', () => this.share());
        if (this.todayBtn) this.todayBtn.addEventListener('click', () => this.showDay(null));
        if (this.layoutBtn) this.layoutBtn.addEventListener('click', () => this.togglePictureMode());
        if (this.installBtn) this.installBtn.addEventListener('click', () => this.install());
        this.root.addEventListener('keydown', e => {
            if (e.key === 'Escape') {
                if (this.door.isShowing()) this.showDay(null);          // first the opened door, then the screen
                else this.close();
            }
            if (e.key === 'f' || e.key === 'F') this.toggleFullscreen();
            if (e.key === 'p' || e.key === 'P') this.togglePictureMode();
        });
        this.watchDrag();
        ['pointermove', 'pointerdown', 'keydown'].forEach(type => this.root.addEventListener(type, () => this.wake()));
        if (this.view) {
            this.view.addEventListener('resize', () => this.fit());
            this.view.addEventListener('hashchange', () => this.followHash());
            // Browsers that can install the page as an app say so; the button appears then.
            this.view.addEventListener('beforeinstallprompt', e => {
                e.preventDefault();
                this.installPrompt = e;
                if (this.installBtn) this.installBtn.hidden = false;
            });
        }

        this.updateTeaser();
        if (this.view) this.view.setInterval(() => this.updateTeaser(), 1000);
        this.renderMusic();
        this.followHash();
    }

    // The real clock — or a preview clock:
    //   #countdown=finale   starts 20 seconds before Christmas, so the final countdown and
    //                       Christmas Day can be seen any day
    //   #countdown=dec19    shows the screen as it will be on that day of December (1-31) or,
    //   #countdown=jan6     of the January after (1-6), at the present time of day
    static clockFor(hash, realNow = () => new Date()) {
        const text = String(hash || '');
        const started = realNow();
        let offset = 0;
        const day = /^#countdown=(dec|jan)-?(\d{1,2})\b/i.exec(text);
        const january = Boolean(day) && day[1].toLowerCase() === 'jan';
        const date = day ? Number(day[2]) : 0;
        if (/^#countdown=finale\b/.test(text)) {
            offset = ChristmasCountdown.at(started).target.getTime() - 20000 - started.getTime();
        } else if (day && date >= 1 && date <= (january ? 6 : 31)) {
            const then = new Date(started.getTime());
            // The January meant is the one that follows this Christmas.
            if (january) then.setFullYear(started.getFullYear() + (started.getMonth() === 0 ? 0 : 1), 0, date);
            else then.setMonth(11, date);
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

    // The Advent calendar: twenty-five doors along the foot of the screen. A door opens on its
    // day of December and stays open until Epiphany; behind it are that day's verse and the
    // scene as it stood.
    buildCalendar() {
        if (!this.calendar) return;
        this.calendar.replaceChildren();
        this.doors = [];
        for (let day = 1; day <= 25; day++) {
            const door = document.createElement('button');
            door.type = 'button';
            door.className = 'cd-door';
            door.dataset.day = String(day);
            door.textContent = String(day);
            door.addEventListener('click', () => this.pickDoor(day));
            this.calendar.append(door);
            this.doors.push(door);
        }
    }

    // How many doors are open on `now`'s date, and which one is today's (0 = none).
    static doorsOn(now) {
        const season = ChristmasCountdown.season(now);
        if (season.name === 'advent') return { open: season.day, today: season.day, shown: true };
        if (season.name) return { open: 25, today: season.name === 'christmas' ? 25 : 0, shown: true };
        return { open: 0, today: 0, shown: now.getMonth() === 10 };             // in November it waits, all shut
    }

    renderCalendar(now) {
        if (!this.calendar) return;
        const { open, today, shown } = CountdownUI.doorsOn(now);
        const key = `${open}/${today}/${shown}/${this.viewDay}`;
        if (key === this.calendarKey) return;
        const first = this.calendarKey === '';
        this.calendarKey = key;
        this.calendar.hidden = !shown;
        this.doors.forEach((door, i) => {
            const day = i + 1;
            const isOpen = day <= open;
            const looking = this.viewDay === day || (this.viewDay === null && day === today);
            door.classList.toggle('open', isOpen);
            door.classList.toggle('today', day === today);
            door.classList.toggle('looking', looking);
            door.setAttribute('aria-disabled', String(!isOpen));
            door.setAttribute('aria-pressed', String(looking));
            door.setAttribute('aria-label', isOpen ? `${day} December${day === today ? ', today' : ''}` : `${day} December, not open yet`);
            door.title = isOpen ? `${day} December` : `Opens on ${day} December`;
        });
        // On a narrow screen the row scrolls: start it on today's door.
        const focus = this.doors[(this.viewDay || today || 1) - 1];
        if (first && focus && typeof focus.scrollIntoView === 'function') {
            try { focus.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (_) { }
        }
    }

    pickDoor(day) {
        const { open, today } = CountdownUI.doorsOn(this.now());
        const door = this.doors[day - 1];
        if (day > open) {                                   // still shut: it rattles and stays shut
            if (door) {
                door.classList.remove('rattle');
                void door.offsetWidth;
                door.classList.add('rattle');
            }
            return;
        }
        if (this.door.day === day) {                        // the door that is open: shut it
            this.showDay(null);
            return;
        }
        this.showDay(day === today ? null : day, day);
    }

    // Looks behind a door (a day of December), or back at today with null. `opened` is the
    // door whose picture comes up (today's own door shows today's).
    showDay(day, opened = day) {
        this.viewDay = day;
        this.lastKey = '';
        this.tick(true);
        this.openDoor(opened);
        // Turn to where that day's story is: out in the fields, or at the manger.
        const story = ChristmasCountdown.story(this.storyDate());
        if (day !== null) this.scene.lookTo(story.shepherds === 'manger' ? 0 : 1, 40);
        else this.scene.lookTo(0, 1);
        if (this.stillScene()) this.scene.draw(30);
    }

    // Opens the picture behind a door (or shuts it, with null): the door creaks, then the
    // day's own sound is heard and, late in Advent, a few bars of a carol while the music
    // steps back. The carol keeps to the music switch.
    openDoor(day) {
        const view = this.view;
        this.doorTimers.forEach(id => view && view.clearTimeout(id));
        this.doorTimers = [];
        this.root.classList.toggle('door-open', Boolean(day));
        if (!day || !ADVENT_DAYS[day]) {
            this.door.hide();
            return;
        }
        const info = ADVENT_DAYS[day];
        const date = new Date(this.now().getFullYear(), 11, day, 12);
        this.door.show(day, ChristmasCountdown.story(date).verse);
        if (!this.sound || !view) return;
        this.sound.play('door');
        if (this.sound.prepare) this.sound.prepare(info.sound);   // a recording loads while the door creaks
        this.doorTimers.push(view.setTimeout(() => this.sound.play(info.sound), 3000));
        if (info.carol && this.music && this.music.isOn()) {
            this.doorTimers.push(view.setTimeout(() => {
                if (this.music.hush) this.music.hush(14);
                this.sound.play(info.carol);
            }, 9000));
        }
    }

    // The date whose story is on the screen: today's, or the calendar door being looked at.
    storyDate() {
        const now = this.now();
        if (this.viewDay === null) return now;
        // In January the doors belong to the December just gone.
        return new Date(now.getFullYear() - (now.getMonth() === 0 ? 1 : 0), 11, this.viewDay, now.getHours(), now.getMinutes());
    }

    // Picture mode: the clock steps back into a corner and the scene has the screen (P).
    togglePictureMode() {
        const on = this.root.classList.toggle('picture-mode');
        if (this.layoutBtn) {
            this.layoutBtn.setAttribute('aria-pressed', String(on));
            this.layoutBtn.title = on ? 'Show the big clock (P)' : 'Picture mode: small clock (P)';
        }
    }

    // Offers to add the page to the home screen, where the browser lets a page ask.
    install() {
        if (!this.installPrompt) return;
        try {
            this.installPrompt.prompt();
        } catch (_) { }
        this.installPrompt = null;
        if (this.installBtn) this.installBtn.hidden = true;
    }

    // While this screen is open the page installs as "Christmas Countdown", opening here.
    setAppIdentity(countdown) {
        const set = (selector, attr, value) => {
            const node = document.querySelector(selector);
            if (!node) return;
            if (!node.dataset.home) node.dataset.home = node.getAttribute(attr) || '';
            node.setAttribute(attr, countdown ? value : node.dataset.home);
        };
        set('link[rel="manifest"]', 'href', 'countdown.webmanifest');
        set('link[rel="apple-touch-icon"]', 'href', 'assets/icon-countdown-192.png');
        set('meta[name="apple-mobile-web-app-title"]', 'content', 'Christmas');
    }

    // Dragging the picture sideways turns the view between the shelter and the fields, where
    // the screen is too narrow to show both.
    watchDrag() {
        const end = () => { this.drag = null; this.root.classList.remove('dragging'); };
        this.root.addEventListener('pointerdown', e => {
            // Not from a button or the calendar; and only where there is somewhere to turn to.
            if (!this.scene.canLook() || (e.target && e.target.closest && e.target.closest('button, nav'))) return;
            this.drag = { x: e.clientX, look: this.scene.look };
            this.root.classList.add('dragging');
        });
        this.root.addEventListener('pointermove', e => {
            if (!this.drag) return;
            const span = this.scene.at.dw * (COUNTDOWN_LAND.roof[0] - COUNTDOWN_LAND.field);
            this.scene.lookTo(this.drag.look + (e.clientX - this.drag.x) / span, 25, true);
            if (this.stillScene()) this.scene.draw(30);
        });
        ['pointerup', 'pointercancel', 'pointerleave'].forEach(type => this.root.addEventListener(type, end));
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
        this.setAppIdentity(true);
        if (this.music && this.music.scene) this.music.scene(true);   // this screen has its own music
        this.renderMusic();
        this.onOpen();
    }

    // The ♪ button here is the page's own music switch: the same music plays on this screen.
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
        this.scene.rest();
        this.viewDay = null;
        this.openDoor(null);
        this.setAppIdentity(false);
        if (this.music && this.music.scene) this.music.scene(false);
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

    // Controls, the calendar and the mouse pointer fade away after a few still seconds.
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
            if (this.door.isShowing()) this.door.draw((ms - start) / 1000, false, this.view.devicePixelRatio);
            this.frame = this.view.requestAnimationFrame(loop);
        };
        this.frame = this.view.requestAnimationFrame(loop);
        this.scene.wake();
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
        const now = this.now();
        const today = ChristmasCountdown.season(now);
        const after = today.name === 'twelve' || today.name === 'epiphany';     // the twelve days: no clock
        const looking = this.viewDay !== null;
        const finalTen = !state.christmas && !after && state.totalSeconds <= 10;
        const glory = state.christmas && !looking;
        this.root.classList.toggle('is-christmas', state.christmas);
        this.root.classList.toggle('is-after', after);
        this.root.classList.toggle('final-ten', finalTen);
        this.root.classList.toggle('final-minute', !state.christmas && !after && state.totalSeconds <= 60);
        this.scene.setGlory(glory);
        this.scene.setSky(ChristmasCountdown.sky(now));
        const story = ChristmasCountdown.story(this.storyDate());
        this.scene.setStory(story);
        this.renderCalendar(now);
        if (this.viewing) {
            this.viewing.hidden = !looking;
            if (looking && this.viewingText) this.viewingText.textContent = `${this.viewDay} December`;
        }

        if (this.eyebrow) this.eyebrow.textContent = after ? 'The twelve days of Christmas' : 'Counting down to Christmas';
        if (this.title) {
            // "Happy birthday" is held together (a no-break space), so where the title takes two
            // lines it breaks after the comma: "Happy birthday, / Jesus!".
            this.title.textContent = state.christmas ? 'Happy\u00a0birthday, Jesus!' : after ? 'Happy\u00a0birthday, Jesus' : 'Let’s celebrate Jesus’s birthday';
        }
        if (this.sleeps) {
            this.sleeps.textContent = state.christmas ? 'Joy to the world, the Lord is come'
                : after ? ChristmasCountdown.seasonLine(today) : ChristmasCountdown.sleepsLine(state);
        }
        if (this.verse) {
            const text = `${ChristmasCountdown.quoted(story.verse.text)} — ${story.verse.ref}, ESV`;
            if (this.verse.textContent !== text) this.verse.textContent = text;
            this.verse.classList.toggle('long', story.verse.text.length > 150);
        }
        if (this.date) {
            this.date.textContent = after ? ChristmasCountdown.magiLine(today)
                : state.target.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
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

        this.flipClock.set('days', String(state.days), state.days === 1 ? 'day' : 'days');
        this.flipClock.set('hours', String(state.hours).padStart(2, '0'), state.hours === 1 ? 'hour' : 'hours');
        this.flipClock.set('minutes', String(state.minutes).padStart(2, '0'), state.minutes === 1 ? 'minute' : 'minutes');
        this.flipClock.set('seconds', String(state.seconds).padStart(2, '0'), state.seconds === 1 ? 'second' : 'seconds');
    }

    // "27 sleeps until Christmas" and a small running clock ("26d 09h 18m 03s") on the buttons
    // that open the screen, once a second. The page behind is told how hard it is snowing at
    // the same moment.
    updateTeaser() {
        if (this.isOpen()) return;
        const state = ChristmasCountdown.at(this.now());
        this.onSnowLevel(ChristmasCountdown.snowLevel(state));
        const season = ChristmasCountdown.season(this.now());
        let text = 'Happy birthday, Jesus!';
        let clock = '';
        if (season.name === 'twelve' || season.name === 'epiphany') {
            text = ChristmasCountdown.seasonLine(season);
            clock = ChristmasCountdown.magiLine(season);
        } else if (!state.christmas) {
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
    module.exports = { ChristmasCountdown, CountdownScene, CountdownUI, FlipClock, COUNTDOWN_LAND, ADVENT_DAYS, AdventDoor, paintFlame, paintFire };
}

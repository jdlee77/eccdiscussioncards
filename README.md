# ECC Discussion Cards

An animated web app version of the NCSWIC Planning, Training, and Exercise (PTE)
**Discussion Cards for Emergency Communications Centers**. The cards are short
discussion prompts for Emergency Communication Center staff, supervisors, and
administrators.

## Features

- **Pick topics:** choose one, several, or all of the 9 topic areas
  (SOPs, Plans, Personnel, GIS, Cybersecurity, Technology, Emergency
  Communications Ecosystems, Training & Exercises, Resources).
- **Random mode:** all 52 prompts in a surprise order, with a topic "roulette"
  before each card is revealed.
- **Animations:** the deck riffle-shuffles, cards deal from the draw pile, flip in 3D,
  and toss onto a discard pile. A confetti burst plays when you finish the deck.
- **Controls:** tap or press Space to flip; swipe, use the arrow buttons, or press ←/→ to move between cards.
  Press Esc to go back to topics.
- **Write your own cards:** add prompts for your center to any of the 9 topics, or to a
  separate **My Cards** topic. A live preview shows the card as you type, and cards can be
  edited or deleted later. Your cards are mixed into the deck for their topic (and into random mode),
  with a "Your card" badge. They are saved in the browser's local storage, so they stay on that
  device and browser only.
- **Export and import your cards:** share cards between people and devices.
  - **Export JSON:** an exact copy for moving cards to another browser.
  - **Export CSV:** opens in Excel or Google Sheets (columns: `topic`, `prompt`). Admins can write many cards
    in a spreadsheet and import them in one go. A CSV template is offered when you have no cards yet.
  - **Import:** pick a `.json` or `.csv` file, or drag it onto the card writer. Imported cards are
    added to yours; duplicates (same topic and text) are skipped and nothing is overwritten. Topics can be
    written as the full name, the short label (`GIS`, `SOPs`), or `My Cards`; unknown topics go to My Cards.
- **Discussion timer:** an optional 1, 2, 3, or 5 minute countdown for each card.
- Works on phones and desktops, and respects the "reduce motion" accessibility setting.

## Running it

**Easiest:** open `ecc-discussion-cards.html`. It is a single self-contained file (styles, scripts,
and images are all embedded), so you can double-click it, email it, or put it on a shared drive.
It works offline; with an internet connection it also loads the Libre Franklin web font.

**For development:** the source is plain HTML, CSS, and JS. Open `index.html` through any web server:

```sh
python3 -m http.server 8000
# then visit http://localhost:8000
```

It can also be hosted on GitHub Pages straight from the repository root.

After changing anything in `index.html`, `css/`, `js/`, or `assets/`, rebuild the single file:

```sh
node build.js
```

Cards people write are saved per browser **and per page address**. The single file opened from disk
and a hosted copy keep separate card lists; use Export and Import to move cards between them.

## Project layout

```
ecc-discussion-cards.html   single-file build (generated; do not edit by hand)
build.js            makes the single-file build: node build.js
index.html          page markup (topic picker and card table)
css/styles.css      styles and animations
js/cards.js         topics, colors, and prompt text
js/app.js           deck, animations, gestures, timer, card writer
js/cardio.js        JSON/CSV import and export of user cards
tests/              run with: node tests/cardio.test.js
assets/             card back, NCSWIC logo, topic icons (from the original PDF)
```

To change the built-in prompts, edit `js/cards.js`.

Source: [CISA.gov/NCSWIC](https://www.cisa.gov/safecom/training-and-exercises)

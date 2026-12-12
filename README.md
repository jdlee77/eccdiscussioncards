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
- **Timed discussions:** switch on "Timed discussions" on the home screen and pick 1, 2, 3, 5, or 10 minutes.
  The timer then starts by itself when each card is flipped face up and resets on the next card. When time is up
  the card glows red, with an optional chime. With timed mode off, tap the timer to start it yourself.
  The setting is remembered in the browser.
- Works on phones and desktops, and respects the "reduce motion" accessibility setting.

## Agency customization

Agencies can point staff to their own answers: SOPs, policies, maps, contact lists.
On the home screen, choose **Agency setup**:

1. **Name your agency.** It appears on the home screen and in the page title.
2. **Download the links spreadsheet** (`.csv`). Every card is a row with a `card_id`, `topic`, and `prompt`, plus
   columns for up to 3 links: `link_1_text` (what staff see) and `link_1_url` (where it goes), and so on.
3. **Fill it in and upload it** as Excel (`.xlsx`) or CSV. Links can be web or SharePoint addresses,
   shared-drive paths (`\\server\SOPs\radio.pdf`), or email addresses. Excel cells made with Insert > Link or
   `=HYPERLINK(...)` work too. Empty link cells remove a card's links. A row with a topic and prompt but no
   `card_id` adds a new agency card.
4. **Save customized app.** This downloads a copy of the single HTML file with the agency name, links,
   agency cards, cards written in this browser (optional), and the timer setting (optional) built in.
   Share that file with staff or host it on your intranet. Open it and use Agency setup again to make
   further changes.

Changes made in Agency setup show up right away so you can try them, but they are only kept in the
browser tab until you save the customized app. Links appear on the card front under "Where to find it"
and open in a new tab.

Card IDs for the printed cards are `<topic>-<number>` (for example `gis-3`), based on the order in
`js/cards.js`. Keep that order if you edit the built-in prompts, or links will move to other cards.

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
js/cardio.js        JSON/CSV import and export of user cards; agency links spreadsheet
js/sheet.js         reads .xlsx and .csv spreadsheets (no libraries)
tests/              run with: node tests/cardio.test.js && node tests/links.test.js
assets/             card back, NCSWIC logo, topic icons (from the original PDF)
```

To change the built-in prompts, edit `js/cards.js`.

Source: [CISA.gov/NCSWIC](https://www.cisa.gov/safecom/training-and-exercises)

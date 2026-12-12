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
  Press `i` to open a card's pop-up text, and Esc to go back to topics.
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
  the card glows red. With timed mode off, tap the timer to start it yourself.
- **Timer sounds** (on by default; switch them off on the home screen or with the speaker button next to the timer):
  a two-note chime when time is low (15 seconds left, or 30 for timers of 3 minutes or more), soft ticks for the last
  5 seconds, and a buzzer when time is up. The sounds are made in the browser, with no sound files. On iPhones and iPads
  they play even in silent mode (Safari 16.4 and later).
  The setting is remembered in the browser.
- **Copy link:** the button at the bottom of the home screen, under Setup, copies the address the cards are
  being viewed at right now, so it always matches wherever they are hosted (GitHub Pages, an agency
  server, or any other site). Anything after `?` or `#` is dropped, and `.../index.html` becomes the folder
  address. A copy opened from a file on the device has no web address, so the button explains how to put
  the cards online instead. On a locked staff copy it tells staff to ask their administrator.
- Works on phones and desktops, and respects the "reduce motion" accessibility setting.

## Agency setup: pop-up text and branding

Agencies can add their own answers to each card (the SOP number, where the binder is, who to call) as
**pop-up text**. Staff tap the **info button** on a flipped card (or press `i`) and the text opens in a
pop-up on top of the game board, so nobody leaves the game. Choose **Setup** on the home screen:

1. **Branding:** agency name, logo (PNG, JPG, or SVG; large images are shrunk automatically), and a brand
   color. The name and logo appear on the home screen, the game board, the cards, and the pop-ups.
2. **Pop-up text:** set the pop-up title (for example "Lakeside guidance"), then type free text for any card.
   Lines starting with `- ` or `* ` become bullets. Use **Preview pop-up** to see it. For lots of cards,
   **Download spreadsheet** (one row per card: `card_id`, `topic`, `prompt`, `popup_text`), fill it in, and
   **Upload spreadsheet** as `.xlsx` or `.csv`. Empty `popup_text` cells clear a card's text. A row with a topic
   and prompt but no `card_id` adds a new agency card.
3. **Save & share:**
   - **Save editable file:** your master copy. It keeps Setup, so you can open it later and keep editing.
   - **Staff version (locked):** has your branding and pop-up text but no Setup, so the pop-up text can't be
     changed. It can also include cards written in this browser as agency cards, and a default timer setting.
     - **Publish to GitHub Pages:** puts the staff version online at `https://<username>.github.io/<site-name>/`
       in one step. The user creates a GitHub access token (a link opens GitHub's token page with the `repo`
       box ticked), pastes it in, and names the site. The app then creates a public repository, uploads the
       website in one commit, turns on Pages, and waits until the site is live. It all runs in the browser:
       the token goes only to `api.github.com`, is used once, and is never saved. Publishing again with the
       same site name updates the site. An existing repository that wasn't published from this browser is
       only replaced after a second confirmation.
     - **Download website (.zip):** the staff version as a website to host on the agency's own web server or
       free GitHub Pages. Staff open a link, which is the only way it runs on iPads and phones (they can't run
       an `.html` file from the Files app). The zip holds `index.html`, a web app manifest and home-screen
       icons (so "Add to Home Screen" works), and `HOW-TO-HOST.html` with step-by-step instructions.
       The same instructions open from **How to host the website** in Setup.
     - **Single file for computers (.html):** one file to open from a shared drive or email. It won't run on iPads or phones.

Work in progress is kept in the browser until you save it into a file. When there are unsaved changes,
a dot appears on the Setup button, and leaving Setup or exporting a staff file prompts you to save the
editable file first. Saving the editable file again keeps it as the same file, so the browser draft follows it.

Card IDs for the printed cards are `<topic>-<number>` (for example `gis-3`), based on the order in
`js/cards.js`. Keep that order if you edit the built-in prompts, or pop-up text will move to other cards.

## Hosting the staff website

iPads and phones can't run the app from a downloaded file, so staff use it from a web link. There are two options,
both explained step by step in [HOW-TO-HOST.html](HOW-TO-HOST.html). The same instructions open from
**How to host the website** in Setup and are included in the website zip.

- **The agency's own web server:** download the website zip and give it to IT. It's a static site (HTML, a manifest,
  two icons) that runs on IIS, Apache, nginx, or any server that serves files, and it can stay on the internal network.
- **Free GitHub Pages:** click **Publish to GitHub Pages** in Setup and paste a GitHub access token, or upload the
  zip's files to a public repository by hand. GitHub Pages sites are public.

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
build.js            makes the single-file build and HOW-TO-HOST.html: node build.js
HOW-TO-HOST.html    hosting instructions (generated from js/hosting.js)
index.html          page markup (topic picker and card table)
css/styles.css      styles and animations
js/cards.js         topics, colors, and prompt text
js/app.js           deck, animations, gestures, timer, card writer, Setup, pop-ups
js/cardio.js        JSON/CSV import and export of user cards; pop-up text spreadsheet
js/sheet.js         reads .xlsx and .csv spreadsheets (no libraries)
js/zip.js           writes the website .zip (no libraries)
js/hosting.js       hosting instructions (Setup window and HOW-TO-HOST.html)
js/ghpublish.js     publishes the website to GitHub Pages through the GitHub REST API
tests/              run with: node tests/cardio.test.js && node tests/notes.test.js && node tests/zip.test.js && node tests/ghpublish.test.js
assets/             card back, NCSWIC logo, topic icons (from the original PDF)
```

To change the built-in prompts, edit `js/cards.js`.

Source: [CISA.gov/NCSWIC](https://www.cisa.gov/safecom/training-and-exercises)

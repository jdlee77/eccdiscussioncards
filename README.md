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
- **Discussion timer:** an optional 1, 2, 3, or 5 minute countdown for each card.
- Works on phones and desktops, and respects the "reduce motion" accessibility setting.

## Running it

It is a static site with no build step. Open `index.html` through any web server:

```sh
python3 -m http.server 8000
# then visit http://localhost:8000
```

It can also be hosted on GitHub Pages straight from the repository root.

## Project layout

```
index.html          page markup (topic picker and card table)
css/styles.css      styles and animations
js/cards.js         topics, colors, and prompt text
js/app.js           deck, animations, gestures, timer
assets/             card back, NCSWIC logo, topic icons (from the original PDF)
```

To add or edit prompts, change `js/cards.js`.

Source: [CISA.gov/NCSWIC](https://www.cisa.gov/safecom/training-and-exercises)

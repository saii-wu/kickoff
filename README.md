# SAII kick-off deck

The slides for the SAII kick-off on 12.12.2026 at WU Vienna. There is no screen in the room: everyone scans one QR code and swipes through the deck on their own phone while the presidents talk.

- Live: https://saii-wu.github.io/kickoff/
- A slide number in the address opens that slide: https://saii-wu.github.io/kickoff/#5
- QR code: `qr/kickoff.png`

## How it works

One static page in `site/`. No build step, no backend, no analytics.

- Every slide fills the screen and the deck snaps from one to the next (CSS scroll snap). The deck is pinned to the visible part of the screen, so browser bars never cut a slide.
- All content is plain HTML and reads without JavaScript. `deck.js` only adds the live counter and progress in the top bar, keeps the address in step with the slide and scrolls the rule list into view when it opens.
- "Read all 12 rules" is a `<details>` element. When open, the slide scrolls inside itself.
- Fonts (Geist, Geist Mono) are in `site/fonts`. Nothing loads from another server.
- Colours: Ink background, Indigo for the club and presidents, one team colour per team (Partners Sky, Labs Mint, Academy Amber, Studio Coral). Team colours are fills, dots and chips, text on them is Ink. Spark is used once, on "Apply now".

## Changing things

- Text and slides: `site/index.html`. Each slide is a `<section class="slide" id="N">`. If you add or remove one, renumber the ids and the static `NN / 15` lines, and update `TOTAL` and `TITLES` in `tests/deck.spec.ts`.
- Look: `site/styles.css`. Tokens are at the top.
- Photos: put the source files in `./photos` (`vladimir.jpg`, `dima.jpg`, `danya.jpg`, `artyom.jpg`, `sergey.jpg`, `talks.jpg`), set the crop in `scripts/photos.mjs` and run `node scripts/photos.mjs`. It writes small WebP files to `site/photos`. `./photos` is not committed. A person without a photo gets a circle with initials.
- QR code (Mac, no installs): `swift scripts/qr.swift "https://saii-wu.github.io/kickoff/" qr/kickoff.png 1200`

## Check before you push

```bash
npm install
npx playwright install chromium webkit   # once
npm test
```

The tests open every slide at 360×640, 390×844 and 430×932 in Chromium and WebKit and fail if anything is cut off, overlaps, scrolls sideways, is set below 16px or has a tap target under 44px. They also save a screenshot of every slide to `screenshots/`. To run the same checks against the live page: `DECK_URL=https://saii-wu.github.io/kickoff/ npm test`.

`npm run serve` shows the deck at http://127.0.0.1:4173.

Pushing to `main` publishes `site/` to GitHub Pages.

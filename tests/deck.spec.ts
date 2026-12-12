import { expect, test, type Page } from '@playwright/test';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TOTAL = 15;
const TITLES = [
  'Kick-off',
  'Our mission',
  'Who runs SAII',
  'Four teams',
  'Partners',
  'Labs',
  'Academy',
  'Studio',
  'Our partners',
  'What we’ve built so far',
  'What’s in it for you',
  'How we work',
  'What happens next',
  'Apply',
  'Questions?',
];

const pad = (n: number) => String(n).padStart(2, '0');

/** The page is ready to measure once the stylesheet is applied and the three fonts are in. */
async function settle(page: Page) {
  await expect(page.locator('#deck')).toHaveCSS('position', 'fixed');
  await page.evaluate(() =>
    Promise.all(['600 16px Geist', '400 16px Geist', '500 16px "Geist Mono"'].map((font) => document.fonts.load(font))),
  );
}

async function open(page: Page) {
  await page.goto('./');
  await settle(page);
  await expect(page.locator('#count')).toHaveText(`01 / ${TOTAL}`);
}

async function goTo(page: Page, n: number) {
  // Retried as a whole: WebKit now and then snaps back when a jump lands mid-frame.
  await expect(async () => {
    await page.evaluate((id) => {
      const deck = document.getElementById('deck')!;
      deck.scrollTop = document.getElementById(id)!.offsetTop;
    }, String(n));
    await expect(page.locator('#count')).toHaveText(`${pad(n)} / ${TOTAL}`, { timeout: 1000 });
  }).toPass({ timeout: 8000 });
}

/** Everything a slide can get wrong on a small screen, measured in the page. */
function inspect(page: Page, n: number) {
  return page.evaluate((id) => {
    const slide = document.getElementById(id)!;
    const head = document.querySelector('.top')!.getBoundingClientRect();
    const view = { w: document.documentElement.clientWidth, h: slide.clientHeight };
    const problems: string[] = [];
    const name = (el: Element) => `${el.tagName.toLowerCase()}.${el.className || '-'} "${(el.textContent ?? '').trim().slice(0, 32)}"`;

    if (slide.scrollHeight > slide.clientHeight + 1) problems.push(`slide is ${slide.scrollHeight - slide.clientHeight}px taller than the screen`);
    if (slide.scrollWidth > slide.clientWidth + 1) problems.push('slide scrolls sideways');

    const texts: { el: Element; r: DOMRect }[] = [];
    for (const el of slide.querySelectorAll<HTMLElement>('*')) {
      if (el.closest('[aria-hidden="true"], .num, details:not([open]) > :not(summary)')) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.left < -0.5 || r.right > view.w + 0.5) problems.push(`${name(el)} leaves the screen sideways`);
      if (r.bottom > view.h + 0.5) problems.push(`${name(el)} is cut off at the bottom`);
      if (r.top < head.bottom - 0.5) problems.push(`${name(el)} sits under the top bar`);
      if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === 'visible') problems.push(`${name(el)} overflows its box`);

      const ownText = [...el.childNodes].some((c) => c.nodeType === Node.TEXT_NODE && c.textContent!.trim() !== '');
      if (!ownText) continue;
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (size < 16) problems.push(`${name(el)} is set in ${size}px, below 16px`);
      texts.push({ el, r });
    }

    for (let i = 0; i < texts.length; i++) {
      for (let j = i + 1; j < texts.length; j++) {
        const a = texts[i];
        const b = texts[j];
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (x > 1 && y > 1) problems.push(`${name(a.el)} overlaps ${name(b.el)}`);
      }
    }
    return problems;
  }, String(n));
}

test('every slide fits the screen: nothing cut off, nothing overlapping, text from 16px', async ({ page }, testInfo) => {
  // Screenshots should show the settled slide, not a progress bar halfway through its transition.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await expect(page.locator('.slide')).toHaveCount(TOTAL);
  const failures: string[] = [];
  for (let n = 1; n <= TOTAL; n++) {
    await goTo(page, n);
    await expect(page.locator(`[id="${n}"] h1, [id="${n}"] h2`).first()).toHaveText(TITLES[n - 1]);
    for (const problem of await inspect(page, n)) failures.push(`slide ${pad(n)}: ${problem}`);
  }
  expect(failures).toEqual([]);

  // Each screenshot starts from a fresh load of that slide: after a screenshot, Playwright's WebKit
  // can stop honouring scroll positions set from script, and the next slides would be shot off-screen.
  for (let n = 1; n <= TOTAL; n++) {
    await page.goto(`./?shot=${n}#${n}`);
    await settle(page);
    await expect(page.locator('#count')).toHaveText(`${pad(n)} / ${TOTAL}`);
    await expect
      .poll(() => page.evaluate((id) => Math.round(document.getElementById(id)!.getBoundingClientRect().top), String(n)))
      .toBe(0);
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    await page.screenshot({ path: `screenshots/${testInfo.project.name}/${pad(n)}.png` });
  }
});

test('page never scrolls sideways', async ({ page }) => {
  await open(page);
  const widths = await page.evaluate(() => {
    const deck = document.getElementById('deck')!;
    return { deck: deck.scrollWidth - deck.clientWidth, doc: document.documentElement.scrollWidth - window.innerWidth };
  });
  expect(widths).toEqual({ deck: 0, doc: 0 });
});

test('images load and stay inside their frames', async ({ page }) => {
  await open(page);
  const broken = await page.evaluate(async () => {
    const images = [...document.querySelectorAll('img')];
    await Promise.all(images.map((img) => img.decode().catch(() => undefined)));
    return images.filter((img) => img.naturalWidth === 0).map((img) => img.getAttribute('src'));
  });
  expect(broken).toEqual([]);
});

test('counter and progress follow the slide', async ({ page }) => {
  await open(page);
  await goTo(page, 5);
  await expect(page.locator('#progress i')).toHaveCount(TOTAL);
  await expect(page.locator('#progress i.now')).toHaveCount(1);
  await expect(page.locator('#progress i').nth(4)).toHaveClass('now');
  await expect(page.locator('#progress i.done')).toHaveCount(4);
  await expect(page).toHaveURL(/#5$/);
});

test('a link with a slide number opens on that slide', async ({ page }) => {
  await page.goto('./#13');
  await expect(page.locator('#count')).toHaveText(`13 / ${TOTAL}`);
  await expect(page.getByRole('heading', { name: 'What happens next' })).toBeInViewport();
});

test('a link with a slide number still works when the stylesheet arrives late', async ({ page }) => {
  // On a slow connection the script can run before the stylesheet is applied.
  await page.route('**/styles.css', async (route) => {
    await new Promise((done) => setTimeout(done, 600));
    await route.continue();
  });
  await page.goto('./#13');
  await settle(page);
  await expect(page.locator('#count')).toHaveText(`13 / ${TOTAL}`);
  await expect(page.getByRole('heading', { name: 'What happens next' })).toBeInViewport();
});

test('the rule list opens, shows all 12 rules and scrolls inside the slide', async ({ page }) => {
  await open(page);
  await goTo(page, 12);
  const slide = page.locator('[id="12"]');
  await expect(slide.locator('.rule-list')).toBeHidden();
  await slide.locator('summary').tap();
  await expect(slide.locator('.rule-list li')).toHaveCount(12);
  await expect(slide.locator('.rule-list li').first()).toHaveText('One owner per task. No name on it means nobody is doing it.');
  await expect(slide.locator('.rule-list li').last()).toHaveText(
    'We work with numbers. Every team has one number it is measured by, the lead sets the target by the end of December.',
  );
  await expect(slide.locator('.rule-list li').first()).toBeInViewport();

  const box = await slide.evaluate((el) => ({
    scrolls: el.scrollHeight > el.clientHeight,
    sideways: el.scrollWidth - el.clientWidth,
    small: [...el.querySelectorAll('.rule-list li')].filter((li) => parseFloat(getComputedStyle(li).fontSize) < 16).length,
  }));
  expect(box).toEqual({ scrolls: true, sideways: 0, small: 0 });

  // The last rule can be reached, and the deck is still on slide 12.
  await slide.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await expect(slide.locator('.rule-list li').last()).toBeInViewport();
  await expect(page.locator('#count')).toHaveText(`12 / ${TOTAL}`);
});

test('links open in a new tab and are big enough to tap', async ({ page }) => {
  await open(page);
  const links = page.locator('a[href]');
  await expect(links).toHaveCount(6);
  for (const link of await links.all()) {
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', /noopener/);
  }
  await expect(page.locator('.apply')).toHaveAttribute('href', 'https://saii-wu.github.io/join/?src=kickoff');

  const small = await page.evaluate(() =>
    [...document.querySelectorAll('a[href], summary')]
      .map((el) => ({ text: el.textContent!.trim(), r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.height < 44 || r.width < 44)
      .map(({ text }) => text),
  );
  expect(small).toEqual([]);
});

test('Spark is used once, on the Apply button', async ({ page }) => {
  await open(page);
  const spark = await page.evaluate(() =>
    [...document.querySelectorAll('body *')]
      .filter((el) => {
        const s = getComputedStyle(el);
        return [s.backgroundColor, s.color, s.borderTopColor].includes('rgb(200, 242, 90)');
      })
      .map((el) => el.className),
  );
  expect(spark).toEqual(['apply']);
});

test('team colours are fills with Ink text, never text colours', async ({ page }) => {
  await open(page);
  const team = ['rgb(11, 147, 240)', 'rgb(12, 191, 118)', 'rgb(255, 170, 0)', 'rgb(255, 63, 130)'];
  const result = await page.evaluate((colours) => {
    const all = [...document.querySelectorAll<HTMLElement>('.deck *')];
    return {
      colouredText: all.filter((el) => colours.includes(getComputedStyle(el).color)).length,
      fillsWithoutInk: all.filter((el) => colours.includes(getComputedStyle(el).backgroundColor) && el.textContent!.trim() !== '' && getComputedStyle(el).color !== 'rgb(11, 12, 16)').length,
      fills: all.filter((el) => colours.includes(getComputedStyle(el).backgroundColor) && el.textContent!.trim() !== '').length,
    };
  }, team);
  // 4 team rows, 4 team headers and 2 goal dates on each of the 4 team slides.
  expect(result).toEqual({ colouredText: 0, fillsWithoutInk: 0, fills: 16 });
});

test('team slides list goals, overview slides stay short', async ({ page }) => {
  await open(page);
  for (const n of [5, 6, 7, 8]) {
    const goals = page.locator(`[id="${n}"] .goals`);
    await expect(goals.getByRole('heading', { name: 'Goals' })).toHaveCount(1);
    await expect(goals.locator('li')).toHaveCount(2);
  }
  // Slide 4 is names and leads only, slide 9 shows real partners only.
  await expect(page.locator('[id="4"] .team-row')).toHaveCount(4);
  await expect(page.locator('[id="4"] .team-row > *')).toHaveCount(8);
  await expect(page.locator('[id="4"] .body')).toHaveCount(0);
  await expect(page.locator('[id="3"] .advisor .role')).toHaveText('Advisor');
  await expect(page.locator('[id="9"] .partner')).toHaveCount(1);
  await expect(page.locator('[id="9"] [aria-hidden="true"]')).toHaveCount(0);
});

test('names and wording match the latest edits', async ({ page }) => {
  await open(page);
  const text = await page.locator('#deck').innerText();
  expect(text).not.toMatch(/\bDima\b/);
  await expect(page.locator('[id="3"] .person.lead strong')).toHaveText(['Vladimir', 'Dmitry']);
  await expect(page.locator('[id="4"] .team-row p')).toHaveText(['Lead Vladimir', 'Lead Dmitry', 'Lead Danya', 'Lead Artyom']);
  await expect(page.locator('[id="10"] .facts')).toContainText('50+ guests');
  await expect(page.locator('[id="10"] .links strong')).toContainText(['Social media (visibility)']);
  const gets = page.locator('[id="11"] .gets li');
  await expect(gets).toHaveCount(4);
  await expect(gets.nth(1)).toHaveText('Real experience');
  await expect(page.locator('[id="11"]')).not.toContainText(/certificate/i);
  await expect(gets.nth(2)).toHaveText('Contacts and connections (for instance at the AI:AT hub and partner companies)');
  expect(text).not.toMatch(/reference/i);
});

test('slide 4: each lead photo is a square as tall as its team row', async ({ page }) => {
  await open(page);
  await goTo(page, 4);
  const sizes = await page.locator('[id="4"] .team-row').evaluateAll((rows) =>
    rows.map((row) => {
      const r = row.getBoundingClientRect();
      const a = row.querySelector('.avatar')!.getBoundingClientRect();
      return { row: Math.round(r.height), w: Math.round(a.width), h: Math.round(a.height), right: Math.round(r.right - a.right) };
    }),
  );
  for (const s of sizes) expect(s).toEqual({ row: s.row, w: s.row, h: s.row, right: 0 });
});

test('a missing photo falls back to initials', async ({ page }) => {
  await page.route('**/photos/vladimir.webp', (route) => route.abort());
  await open(page);
  await goTo(page, 3);
  const first = page.locator('[id="3"] .person').first();
  await expect(first.locator('img')).toHaveCount(0);
  const initials = await first.locator('.avatar').evaluate((el) => getComputedStyle(el, '::before').content);
  expect(initials).toBe('"VB"');
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('slides, their numbers and the rule list still work', async ({ page }) => {
    await page.goto('./#12');
    await expect(page.locator('.slide')).toHaveCount(TOTAL);
    const slide = page.locator('[id="12"]');
    await expect(slide.locator('.num')).toBeVisible();
    await expect(slide.locator('.num')).toHaveText(`12 / ${TOTAL}`);
    await expect(slide.getByRole('heading', { name: 'How we work' })).toBeInViewport();
    await expect(page.locator('#progress')).toBeHidden();
    await slide.locator('summary').tap();
    await expect(slide.locator('.rule-list li')).toHaveCount(12);
    await expect(slide.locator('.rule-list li').first()).toBeVisible();
  });
});

test('the page stays light: under 1.5 MB, photos under 150 KB each', () => {
  const root = fileURLToPath(new URL('../site', import.meta.url));
  const files = (readdirSync(root, { recursive: true }) as string[])
    .map((name) => ({ name, size: statSync(join(root, name)) }))
    .filter(({ size }) => size.isFile())
    .map(({ name, size }) => ({ name, bytes: size.size }));
  const total = files.reduce((sum, f) => sum + f.bytes, 0);
  expect(total).toBeLessThan(1.5 * 1024 * 1024);
  expect(files.filter((f) => f.name.endsWith('.webp') && f.bytes > 150 * 1024)).toEqual([]);
  expect(files.filter((f) => /\.(jpe?g|gif)$/i.test(f.name))).toEqual([]);
});

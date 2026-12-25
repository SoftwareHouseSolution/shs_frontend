/* Behaviour gate for occasion themes (components/occasion/, content/occasions.ts).

     pnpm build && pnpm start -p 3311
     node tools/check-occasions.mjs

   Needs no theme switched on in the CMS: it opens the site as the admin's preview link does
   and answers the preview request itself, so every decoration is checked the same way each
   time. Screenshots go to tools/out/occasion-*.png. Runs its cases side by side (~40 s). */

import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const BASE = (process.env.PORT_URL ?? "http://localhost:3311/").replace(/\/$/, "");
const OUT = "tools/out";
await mkdir(OUT, { recursive: true });

const fails = [];
const rec = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? `  — ${extra}` : ""}`);
  if (!ok) fails.push(name);
};

const shades = (accent) => ({ accent, accent_hover: accent, fill: "#8a1c24", fill_hover: "#701218", soft: "#eed8d9", tint: "#f9f2f2", sage: "#ebd2d3" });
const theme = (over = {}) => ({
  key: "check:1", starts_at: null, ends_at: null, decoration: "christmas", effect: "snow",
  show_strip: true, show_characters: true, show_card: true, tint_site: true,
  palette: { light: shades("#8a1c24"), dark: shades("#f0a0a5") },
  greeting: "Merry Christmas", message: "Our office is closed on 7 January.",
  button: { label: "See our work", url: "/customers" }, strip_image: null, card_image: null, ...over,
});

const browser = await chromium.launch();
async function open(path, { over, preview = true, dead = false, clock = false, ...context } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, ...context });
  const page = await ctx.newPage();
  page.errors = [];
  page.assets = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  page.on("request", (r) => r.url().includes("/assets/occasions/") && page.assets.push(r.url()));
  page.on("response", (r) => r.status() >= 400 && r.url().includes("/assets/occasions/") && page.errors.push(`${r.status()} ${r.url()}`));
  await page.route("**/occasions/preview/**", (route) =>
    dead ? route.fulfill({ status: 404, headers: { "access-control-allow-origin": "*" }, json: { success: false, message: "Not found.", code: "NOT_FOUND", data: null, errors: null, meta: null } }) : route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: { success: true, message: "ok", code: "CONTENT_RETRIEVED", data: theme(over), errors: null, meta: null },
    }),
  );
  if (clock) await page.clock.install();
  await page.goto(`${BASE}${path}${preview ? "?occasion=check" : ""}`, { waitUntil: "load" });
  return page;
}
const accent = (page) => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim());
const count = (page, selector) => page.locator(selector).count();
const walkerX = (page) => page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector("[data-walker]")).transform).e);

const cases = {
  async "no preview link and no theme on: nothing is added"() {
    const page = await open("/en", { preview: false });
    await page.waitForTimeout(2500);
    if ((await count(page, ".swh-occ")) > 0) return console.log("SKIP  no-theme check: a theme is on in this CMS");
    rec("no theme: no decoration, no asset request", (await count(page, "[class*='swh-occ']")) === 0 && page.assets.length === 0);
    return page;
  },

  async "the visitor's switch"() {
    const page = await open("/en");
    await page.locator(".swh-occ-card:not([inert])").waitFor();
    rec("the card opens by itself on the home page", true);
    rec("…without taking focus", await page.evaluate(() => document.activeElement === document.body));
    rec("the site takes the theme's colour", (await accent(page)) === "#8a1c24", await accent(page));
    await page.getByRole("switch").click();
    rec("switched off: decorations and colour go", (await count(page, ".swh-occ-strip, .swh-occ-stage")) === 0 && (await accent(page)).toLowerCase() === "#4a6fa6");
    await page.locator(".swh-occ-card__close").click();
    rec("closing the card moves focus to the button", await page.evaluate(() => document.activeElement?.classList.contains("swh-occ-button")));
    await page.reload();
    await page.locator(".swh-occ-button").waitFor();
    await page.waitForTimeout(600);
    rec("still off after a reload", (await count(page, ".swh-occ-strip, .swh-occ-stage")) === 0);
    await page.locator(".swh-occ-button:not([inert])").focus();
    await page.keyboard.press("Enter");
    rec("the keyboard opens it, focus inside", await page.evaluate(() => document.activeElement?.classList.contains("swh-occ-card__close")));
    await page.getByRole("switch").click();
    rec("switched on again", (await count(page, ".swh-occ-strip")) === 1 && (await accent(page)) === "#8a1c24");
    await page.keyboard.press("Escape");
    rec("Escape closes the card", (await count(page, ".swh-occ-card[inert]")) === 1);
    return page;
  },

  async "ending the preview"() {
    const page = await open("/en");
    await page.locator(".swh-occ-card:not([inert])").waitFor();
    await page.locator(".swh-occ-card__end").click();
    await page.waitForTimeout(400);
    rec("End preview: the link and the preview are gone", !page.url().includes("occasion=") && (await count(page, ".swh-occ-card__end")) === 0);
    await page.reload();
    await page.waitForTimeout(1500);
    rec("…and do not come back on reload", (await count(page, ".swh-occ-card__end")) === 0);
    return page;
  },

  async "a preview link that expired"() {
    const page = await open("/en", { dead: true });
    await page.waitForTimeout(2500);
    rec("expired preview link: the site as it is", (await count(page, ".swh-occ-card__end")) === 0);
    return page;
  },

  async "moving between pages"() {
    const page = await open("/en");
    await page.locator("[data-walker]").first().waitFor({ state: "attached" });
    await page.locator('.swh-nav__list a[href="/en/news-events"]').click();
    await page.waitForURL(/news-events/);
    await page.locator(".swh-page-header .swh-occ-stage").waitFor({ state: "attached" });
    rec("the decorations follow to an interior page's header", (await count(page, ".swh-occ-stage")) === 1 && (await count(page, ".swh-occ-strip")) === 1);
    await page.waitForTimeout(2300);
    rec("the card does not open there", (await count(page, ".swh-occ-card[inert]")) === 1);
    return page;
  },

  async "motion"() {
    const page = await open("/en");
    await page.locator("[data-walker]").first().waitFor({ state: "attached" });
    await page.waitForTimeout(800);
    const [a, , b] = [await walkerX(page), await page.waitForTimeout(700), await walkerX(page)];
    rec("the characters walk", a !== b, `${a.toFixed(0)} → ${b.toFixed(0)}`);
    await page.evaluate(() => scrollTo({ top: 3000, behavior: "instant" }));
    await page.waitForTimeout(400);
    const [c, , d] = [await walkerX(page), await page.waitForTimeout(700), await walkerX(page)];
    rec("…and stop once the hero is scrolled past", c === d);
    return page;
  },

  /* The whole story takes over a minute, so the page's clock is run forward instead. */
  async "the snow builds up, holds them, and is cleared"() {
    const page = await open("/en", { clock: true });
    const state = () => page.locator(".swh-occ-stage").getAttribute("data-snow");
    await page.locator("[data-walker]").first().waitFor({ state: "attached" });
    await page.clock.runFor(500);
    const truckAtFirst = page.assets.some((url) => url.includes("snow-truck"));
    const until = async (wanted, seconds) => {
      for (let s = 0; s < seconds; s++) {
        if ((await state()) === wanted) return true;
        await page.clock.runFor(1000);
      }
      return false;
    };
    rec("snow: in the end they cannot walk", await until("stuck", 150));
    rec("snow: the truck's picture is fetched only when it is needed", !truckAtFirst && page.assets.some((url) => url.includes("snow-truck")));
    await page.clock.runFor(1500);
    const a = await walkerX(page);
    await page.clock.runFor(700);
    rec("snow: they stay where they are held", Math.abs((await walkerX(page)) - a) < 6);
    const clear = await page.evaluate(() => {
      const layers = [...document.querySelectorAll("canvas.swh-occ-snow")];
      return layers.length === 2 && layers.every((layer) => {
        const box = layer.getBoundingClientRect();
        const zoom = layer.width / box.width;
        const pen = layer.getContext("2d");
        return [...document.querySelectorAll(".hero-carousel__toggle, .hero-carousel__dot")].every((el) => {
          const c = el.getBoundingClientRect();
          return pen.getImageData((c.left - box.left) * zoom, (c.bottom + 1 - box.top) * zoom, Math.max(1, c.width * zoom), 1).data.every((v, i) => i % 4 !== 3 || v === 0);
        });
      });
    });
    rec("snow: at its deepest it stays below the slideshow's controls", clear);
    rec("snow: the truck comes", await until("clearing", 10));
    rec("snow: and leaves", await until("falling", 60));
    const b = await walkerX(page);
    await page.clock.runFor(4000);
    rec("snow: and they walk again", Math.abs((await walkerX(page)) - b) > 20 || (await count(page, '.swh-occ-say[data-on="true"]')) === 1);
    return page;
  },

  async "only Christmas has snow on the ground"() {
    const page = await open("/en", { over: { decoration: "adha", effect: "none" } });
    await page.locator(".swh-occ-ground").waitFor({ state: "attached" });
    rec("Eid al-Adha keeps its grass", (await count(page, ".swh-occ-snow, .swh-occ-truck")) === 0);
    return page;
  },

  async "reduced motion"() {
    const page = await open("/en", { reducedMotion: "reduce" });
    await page.locator("[data-walker]").first().waitFor({ state: "attached" });
    await page.waitForTimeout(500);
    const [a, , b] = [await walkerX(page), await page.waitForTimeout(700), await walkerX(page)];
    rec("reduced motion: they stand still, with the greeting", a === b && (await count(page, '.swh-occ-say[data-on="true"]')) === 1);
    rec("reduced motion: no snow, no sleigh", (await count(page, ".swh-occ-stage canvas, .swh-occ-flyer")) === 0);
    return page;
  },

  async "switches in the admin"() {
    const page = await open("/en", { over: { show_strip: false, show_characters: false, show_card: false, effect: "none", tint_site: false } });
    await page.locator(".swh-occ-button").waitFor();
    await page.waitForTimeout(2300);
    rec("everything off: only the button is left", (await count(page, ".swh-occ-strip, [data-walker], .swh-occ-stage canvas, .swh-occ-card:not([inert])")) === 0);
    rec("everything off: the site keeps its blue", (await accent(page)).toLowerCase() === "#4a6fa6");
    return page;
  },
};

const LOOKS = [
  ["christmas", "snow"], ["ramadan", "stars"], ["eid", "balloons"], ["adha", "none"], ["lights", "confetti"],
];
const VIEWS = [
  ["en", "light", 1366, 768], ["ar", "dark", 1440, 900], ["ar", "light", 390, 844],
];
for (const [decoration, effect] of LOOKS) {
  for (const [lang, scheme, width, height] of VIEWS) {
    const name = `${decoration} ${lang} ${scheme} ${width}`;
    cases[name] = async () => {
      const page = await open(`/${lang}`, {
        viewport: { width, height }, colorScheme: scheme,
        over: { key: `check:${decoration}`, decoration, effect, ...(lang === "ar" ? { greeting: "كل عام وأنتم بخير", message: "إجازة سعيدة لكم ولأسركم.", button: null } : {}) },
      });
      if (decoration !== "lights") {
        const say = page.locator('.swh-occ-say[data-on="true"]');
        await say.waitFor({ timeout: 15000 });
        await page.waitForTimeout(900); // the bubble has grown, and on a wide screen the card is open
        const seen = await page.evaluate(() => {
          const card = document.querySelector(".swh-occ-card:not([inert])")?.getBoundingClientRect();
          const clear = (el) => {
            const b = el.getBoundingClientRect();
            return b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight + 4 && !(card && b.left < card.right && card.left < b.right && b.top < card.bottom && card.top < b.bottom);
          };
          return { cardOpen: !!card, all: [...document.querySelectorAll("[data-walker]:not([hidden]), .swh-occ-say")].map(clear) };
        });
        rec(`${name}: the characters greet in plain view`, seen.all.length > 1 && seen.all.every(Boolean), JSON.stringify(seen));
        await page.screenshot({ path: `${OUT}/occasion-${decoration}-${lang}-${width}-greeting.png` });
      }
      await page.locator(".swh-occ-card:not([inert])").waitFor();
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${OUT}/occasion-${decoration}-${lang}-${width}.png` });
      const at = await page.evaluate(() => {
        const box = (s) => document.querySelector(s)?.getBoundingClientRect();
        const hit = (a, b) => a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        const card = box(".swh-occ-card");
        return {
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          rail: hit(card, box(".swh-rail__body")),
          copy: hit(card, box(".hero-carousel__actions a, .hero-carousel__actions button")),
          inside: card.left >= 0 && card.right <= innerWidth && card.bottom <= innerHeight,
        };
      });
      rec(`${name}: card clear of the rail and the hero's button, no sideways scroll`, !at.rail && !at.copy && at.inside && at.overflow === 0, JSON.stringify(at));
      return page;
    };
  }
}

// A few at a time: more than that and the animation frames starve each other.
const queue = Object.entries(cases);
await Promise.all(
  Array.from({ length: 5 }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [name, run] = next;
      try {
        const page = await run();
        if (page) {
          rec(`${name}: no page errors`, page.errors.length === 0, page.errors.join(" | "));
          await page.context().close();
        }
      } catch (error) {
        rec(name, false, String(error.message).split("\n")[0]);
      }
    }
  }),
);
await browser.close();
console.log(fails.length ? `\n${fails.length} FAILED` : "\nAll passed");
process.exit(fails.length ? 1 : 0);

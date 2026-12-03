/* Behaviour gate for the QR page (/[lang]/connect): a refused number stays on the page
   with its reason, an accepted one (Arabic digits included) moves on to the destination
   the API names. Screenshots at phone width in both languages, light and dark.

   Needs the API running with this origin allowed (CORS_ALLOWED_ORIGINS=http://localhost:3311)
   and the site on :3311. Each run stores a lead per language: +201001234560 / …561. */

import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const BASE = "http://localhost:3311";
const OUT = "tools/out";
await mkdir(OUT, { recursive: true });

const fails = [];
const rec = (n, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${n}${extra ? "  — " + extra : ""}`);
  if (!ok) fails.push(n);
};

const b = await chromium.launch();
for (const [i, lang] of ["en", "ar"].entries()) {
  for (const scheme of ["light", "dark"]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: scheme });
    const p = await ctx.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(`${BASE}/${lang}/connect?src=qr-check`, { waitUntil: "networkidle" });
    await p.waitForTimeout(1200); // the preloader
    await p.screenshot({ path: `${OUT}/connect-${lang}-${scheme}.png`, fullPage: true });

    const box = await p.locator(".swh-cx").boundingBox();
    rec(`${lang}/${scheme}: card fits the phone`, box && box.x >= 0 && box.x + box.width <= 390, JSON.stringify(box));
    rec(`${lang}/${scheme}: no page errors`, errors.length === 0, errors.join(" | "));
    if (scheme === "dark") {
      await ctx.close();
      continue;
    }

    const input = p.locator(".swh-cx__field input");
    await input.fill("call me maybe 123");
    await p.locator(".swh-cx__submit").click();
    await p.waitForTimeout(400);
    rec(`${lang}: a non-number is refused on the page`, (await p.locator(".swh-cx__error").innerText()).length > 0);

    await input.fill("12345678");
    await p.locator(".swh-cx__submit").click();
    await p.waitForTimeout(1200);
    const apiError = await p.locator(".swh-cx__error").innerText();
    rec(`${lang}: the API's reason is shown for a bad number`, apiError.length > 0 && p.url().includes("/connect"), apiError);
    await p.screenshot({ path: `${OUT}/connect-${lang}-error.png` });

    await input.fill(lang === "ar" ? `٠١٠٠١٢٣٤٥٦${"٠١"[i]}` : `0100123456${i}`);
    await Promise.all([p.waitForURL(/\/customers\/?$/, { timeout: 15000 }).catch(() => {}), p.locator(".swh-cx__submit").click()]);
    rec(`${lang}: an accepted number opens the customers page`, /\/(en|ar)\/customers\/?$/.test(p.url()), p.url());
    rec(`${lang}: …in the page's language`, p.url().includes(`/${lang}/customers`));
    await p.waitForTimeout(2500);
    await p.screenshot({ path: `${OUT}/connect-${lang}-landed.png` });
    await ctx.close();
  }
}
await b.close();
console.log(fails.length ? `\n${fails.length} failed` : "\nall passed");
process.exit(fails.length ? 1 : 0);

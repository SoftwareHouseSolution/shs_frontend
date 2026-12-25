/* Occasion themes (Admin → Site → Occasion themes): which one is on, the pre-paint script
   that colours the page, and the artwork behind each decoration.

   WHERE "IS IT ON?" IS DECIDED. In the visitor's browser, from the exact start and end the
   API sends. These pages are prerendered, so a decision taken on the server would be frozen
   into the HTML until the next render — a theme would arrive late and outstay its last day.

   NOTHING when no theme is on: the layout renders no script and no component, and every rule
   in app/occasions.css hangs off an attribute that is then never set. */

import type { Occasion } from "@/lib/api/types";

/** Set on <html> while a theme colours the site; app/occasions.css keys off it. */
export const TINT_ATTRIBUTE = "data-occasion-tint";
/** Holds the key of the theme a visitor turned off. The next occasion has another key. */
export const OFF_STORAGE_KEY = "swh:occasion-off";
/** Holds the key of the theme whose greeting card this browser has already opened. */
export const SEEN_STORAGE_KEY = "swh:occasion-seen";
/** The admin's preview token, kept for the tab so the preview survives moving between pages. */
export const PREVIEW_STORAGE_KEY = "swh:occasion-preview";
export const PREVIEW_PARAM = "occasion";

/** The first theme whose window includes `now`; the API sends them in winning order. */
export function currentOccasion(list: Occasion[], now: number): Occasion | null {
  return (
    list.find((o) => (!o.startsAt || Date.parse(o.startsAt) <= now) && (!o.endsAt || now < Date.parse(o.endsAt))) ?? null
  );
}

const SHADES = { accent: "accent", accentHover: "accent-hover", fill: "fill", fillHover: "fill-hover", soft: "soft", tint: "tint", sage: "sage" } as const;

/** The theme's colours as custom properties: --occ-light-accent, --occ-dark-soft, … */
export function occasionVariables(occasion: Occasion): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const mode of ["light", "dark"] as const) {
    for (const [key, name] of Object.entries(SHADES)) {
      vars[`--occ-${mode}-${name}`] = occasion.palette[mode][key as keyof typeof SHADES];
    }
  }
  return vars;
}

/* Runs while the HTML is parsed, before anything is painted, so a visitor never sees the
   page in blue and then in red. Plain ES5, like THEME_BOOTSTRAP. Only the colours: the
   decorations fade in after hydration, and need no script here. "<" is escaped because the
   data sits inside a <script>. */
export function occasionBootstrap(list: Occasion[]): string {
  const data = list
    .filter((o) => o.tintSite)
    .map((o) => ({ k: o.key, s: o.startsAt ? Date.parse(o.startsAt) : 0, e: o.endsAt ? Date.parse(o.endsAt) : 0, v: occasionVariables(o) }));
  /* Untinted themes still take their turn: one that is showing must stop a tinted one
     ranked below it from colouring the page. */
  const order = list.map((o) => ({ k: o.key, s: o.startsAt ? Date.parse(o.startsAt) : 0, e: o.endsAt ? Date.parse(o.endsAt) : 0 }));
  const json = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");
  return `(function(){
  var order = ${json(order)}, tinted = ${json(data)}, now = Date.now(), d = document.documentElement, i, k, key = null;
  for (i = 0; i < order.length && key === null; i++)
    if ((!order[i].s || order[i].s <= now) && (!order[i].e || now < order[i].e)) key = order[i].k;
  try { if (key === null || localStorage.getItem("${OFF_STORAGE_KEY}") === key) return; } catch (e) {}
  for (i = 0; i < tinted.length; i++) if (tinted[i].k === key) {
    for (k in tinted[i].v) d.style.setProperty(k, tinted[i].v[k]);
    d.setAttribute("${TINT_ATTRIBUTE}", "");
  }
})();`;
}

/* ── Artwork ───────────────────────────────────────────────────────────────────────────
   Characters are sheets of small pictures, 9 columns × 6 rows: 24 walking steps, 10 frames
   turning to greet, 20 frames of greeting on a loop. The numbers are measured from each
   sheet; `stride` is how far one walk cycle carries the feet, so they never slide. */

export type Walker = {
  sheet: string;
  width: number;
  height: number;
  stride: number;
  foot: number;
  beat: number;
  /** Where the feet fall, as fractions of the width, walking right. */
  feet: number[];
};
type Art = {
  strip: string;
  glow: [string, string];
  /** Card pictures, by colour theme. String lights have none: the card shows the colour. */
  scene: { day: string; night: string } | null;
  walkers: Walker[];
  ground?: { src: string; width: number; height: number };
  /** Set when the ground is snow that takes footprints and builds up (components/occasion/snow.ts):
      the picture of the truck that clears it. `ground` stands in where nothing may move. */
  snowTruck?: string;
  flyer?: string;
  icon: "tree" | "crescent" | "sparkle";
};

const file = (name: string) => `/assets/occasions/${name}`;
const glow = (key: string): [string, string] => [file(`${key}-glow-a.svg`), file(`${key}-glow-b.svg`)];
const scene = (key: string) => ({ day: file(`${key}-day.webp`), night: file(`${key}-night.webp`) });

export const ART: Record<string, Art> = {
  christmas: {
    strip: file("christmas-strip.webp"),
    glow: glow("christmas"),
    scene: scene("christmas"),
    walkers: [
      { sheet: file("walk-santa.webp"), width: 29.12, height: 50, stride: 15.389, foot: 1.42, beat: 2.0, feet: [0.5] },
      { sheet: file("walk-deer.webp"), width: 31.78, height: 49, stride: 14.822, foot: 1.24, beat: 2.6, feet: [0.2, 0.68] },
    ],
    ground: { src: file("christmas-snowbank.svg"), width: 320, height: 14 },
    snowTruck: file("snow-truck.webp"),
    flyer: file("christmas-sleigh.webp"),
    icon: "tree",
  },
  ramadan: {
    strip: file("ramadan-strip.webp"),
    glow: glow("ramadan"),
    scene: scene("ramadan"),
    walkers: [{ sheet: file("walk-mesaharati.webp"), width: 31.69, height: 53, stride: 18.217, foot: 0.96, beat: 1.6, feet: [0.5] }],
    icon: "crescent",
  },
  eid: {
    strip: file("eid-strip.webp"),
    glow: glow("eid"),
    scene: scene("eid"),
    walkers: [{ sheet: file("walk-kid.webp"), width: 29.68, height: 55, stride: 13.746, foot: 1.36, beat: 1.8, feet: [0.5] }],
    icon: "crescent",
  },
  adha: {
    strip: file("adha-strip.webp"),
    glow: glow("adha"),
    scene: scene("adha"),
    walkers: [
      { sheet: file("walk-ram.webp"), width: 41.02, height: 47, stride: 13.879, foot: 1.73, beat: 2.6, feet: [0.25, 0.7] },
      { sheet: file("walk-lamb.webp"), width: 28.88, height: 33, stride: 9.769, foot: 1.22, beat: 2.2, feet: [0.25, 0.7] },
    ],
    ground: { src: file("adha-ground.webp"), width: 160, height: 20 },
    icon: "crescent",
  },
  lights: { strip: file("lights-strip.svg"), glow: glow("lights"), scene: null, walkers: [], icon: "sparkle" },
};

/** A decoration added to the API before this build knows it falls back to the lights. */
export const artOf = (occasion: Occasion): Art => ART[occasion.decoration] ?? ART.lights;

/* The snow on the ground at Christmas: it takes footprints, rises while snow falls, slows the
   characters down, and in the end holds them until a truck clears the way.

   The ground is seen a little from above: a far crest, a surface the characters walk along, and
   a near bank in front of them. It is a row of narrow columns, each with a `level` (how much
   snow has settled, 0–1) and a `dent` (how far legs have pushed the near bank down, 0–1). Two
   layers are drawn: the surface behind the characters, with their footprints in it, and the
   bank in front, which climbs up their legs as the snow gets deeper.

   Everything moves from the stage's own frame loop, so it all stops with it. */

import type { Walker } from "@/content/occasions";

const COLUMN = 3; // px
const BANK = 8; // px of snow that is always there
/** The most a full column adds to its rise: the bank and the tallest drift. */
export const DRIFTS = BANK + 5;
const RISE_S = 60; // seconds of snowfall from bare to full
const START = 0.3;
const CLEARED = 0.06;
const FULL = 0.97;
const STRUGGLE_S = 3; // held before the truck sets off
const REFILL_S = 24; // for falling snow to soften a footprint

/* The truck's picture: 6 columns (the wheels turning, or the load growing) × 2 rows (truck, load).
   Positions are fractions of one cell, from its rear and its bottom. */
const TRUCK = { frames: 6, width: 145, ratio: 0.433, pace: 62, wheel: 10.6, blade: 0.93, bladeTop: 0.55, bed: 0.25, bedTop: 0.72 };

/** How deep the snow was when a page was left, so moving between pages does not start it over. */
let kept = START;

type Print = { x: number; near: boolean; size: number; deep: number; age: number; dir: 1 | -1 };
type Puff = { x: number; y: number; vx: number; vy: number; r: number; age: number };
type Truck = { dir: 1 | -1; run: number; end: number };

export type SnowParts = { back: HTMLCanvasElement; front: HTMLCanvasElement; truck: HTMLElement; body: HTMLElement; load: HTMLElement; image: string };
export type Snow = ReturnType<typeof createSnow>;

const clamp = (v: number, low: number, high: number) => Math.min(Math.max(v, low), high);

/** Uneven the way wind leaves it: smooth noise at a few sizes, never repeating. */
function drifts(count: number, sizes: [px: number, height: number][]): Float32Array {
  const out = new Float32Array(count);
  for (const [px, height] of sizes) {
    const knots = Array.from({ length: Math.ceil((count * COLUMN) / px) + 2 }, Math.random);
    for (let i = 0; i < count; i++) {
      const at = (i * COLUMN) / px;
      const k = Math.floor(at);
      const f = at - k;
      out[i] += height * (knots[k] + (knots[k + 1] - knots[k]) * f * f * (3 - 2 * f));
    }
  }
  return out;
}

/** What makes it snow and not paper: broad soft hollows, a fine grain and white crystals. Drawn
    once on a tile and laid over both layers. */
function grain(pen: CanvasRenderingContext2D): CanvasPattern | null {
  const tile = document.createElement("canvas");
  const [w, h] = [(tile.width = 720), (tile.height = 170)];
  const dot = tile.getContext("2d");
  if (!dot) return null;
  for (let i = 0; i < 46; i++) {
    const [x, y, r] = [Math.random() * w, Math.random() * h, 16 + Math.random() * 44];
    const light = Math.random() < 0.4;
    for (const wrap of [-w, 0, w]) {
      dot.save();
      dot.translate(x + wrap, y);
      dot.scale(1, 0.16);
      const soft = dot.createRadialGradient(0, 0, 0, 0, 0, r);
      soft.addColorStop(0, light ? "rgba(255,255,255,.55)" : "rgba(126,158,196,.24)");
      soft.addColorStop(1, light ? "rgba(255,255,255,0)" : "rgba(126,158,196,0)");
      dot.fillStyle = soft;
      dot.fillRect(-r, -r, r * 2, r * 2);
      dot.restore();
    }
  }
  for (let i = 0; i < 5200; i++) {
    const light = Math.random() < 0.55;
    dot.fillStyle = light ? `rgba(255,255,255,${0.35 + Math.random() * 0.6})` : `rgba(104,138,180,${0.06 + Math.random() * 0.16})`;
    const r = 0.35 + Math.random() * 0.55;
    dot.fillRect(Math.random() * w, Math.random() * h, r * 1.5, r);
  }
  return pen.createPattern(tile, "repeat");
}

/** `riseAt`: px the snow may climb above the bank, at each x. `falls`: false keeps it at a dusting. */
export function createSnow(parts: SnowParts, width: number, scale: number, riseAt: (x: number) => number, falls: boolean) {
  const count = Math.ceil(width / COLUMN) + 2;
  const level = new Float32Array(count).fill(falls ? kept : START);
  const dent = new Float32Array(count);
  const near = drifts(count, [[170, 3], [52, 1.6], [12, 0.9], [5, 0.6]]); // the front bank has its own shape
  const glints = Array.from({ length: Math.round(width / 26) }, () => ({ x: Math.random() * width, deep: Math.random(), phase: Math.random() * 6.3, pace: 0.7 + Math.random() * 1.6 }));
  const stands: { x: number; half: number }[] = [];
  const rise = Float32Array.from({ length: count }, (_, i) => riseAt(i * COLUMN));
  const highest = rise.reduce((a, b) => Math.max(a, b), 0);
  // Big drifts where there is room for them; everywhere, the small lumps that fluff the edge.
  const big = drifts(count, [[250, 6], [95, 2.6]]);
  const drift = drifts(count, [[34, 1], [11, 0.9], [5, 0.7]]).map((v, i) => v + big[i] * (rise[i] / highest));
  const prints: Print[] = [];
  const puffs: Puff[] = [];
  const spray: { age: number; life: number; lift: number; r: number }[] = [];
  const steps: number[] = [];
  const truckWidth = TRUCK.width * scale;
  const truckHeight = truckWidth * TRUCK.ratio;
  let mean = falls ? kept : START;
  let held = 0; // seconds the characters have been stuck
  let truck: Truck | null = null;
  let clock = 0;
  let tyres = 0; // how fresh the wheel marks are, 1–0
  let tyresFrom = 0;
  let tyresTo = 0;

  const pens = [parts.back, parts.front].map((canvas) => {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const h = canvas.clientHeight;
    canvas.width = width * ratio;
    canvas.height = h * ratio;
    const pen = canvas.getContext("2d");
    pen?.setTransform(ratio, 0, 0, ratio, 0, 0);
    return { pen, h, texture: pen && grain(pen) };
  });
  parts.body.style.backgroundImage = parts.load.style.backgroundImage = "";
  parts.truck.style.width = `${truckWidth}px`;
  parts.truck.style.height = `${truckHeight}px`;
  parts.truck.style.visibility = "hidden";

  const at = (x: number) => clamp(Math.round(x / COLUMN), 0, count - 1);
  const top = (i: number) => BANK + drift[i] + level[i] * rise[i];
  /** Where the characters walk: part way up the surface, sinking as it deepens. */
  const floor = (i: number) => 3 + (top(i) - 3) * (0.5 - 0.17 * level[i]);
  /** The near bank: at their soles on a dusting, up their legs in deep snow. */
  const bank = (i: number) => {
    const cover = clamp((level[i] - 0.3) / 0.7, 0, 1);
    const low = floor(i) - 5 + near[i];
    const y = low + (top(i) - 1 - low) * cover * 0.82;
    return Math.max(y - dent[i] * (y - floor(i)) * 0.3 * cover, 2);
  };
  const puff = (x: number, y: number, n: number, force: number) => {
    for (let k = 0; k < n && puffs.length < 90; k++) {
      puffs.push({ x: x + (Math.random() - 0.5) * 8 * scale, y, vx: (Math.random() - 0.5) * 34 * force, vy: (14 + Math.random() * 30) * force, r: 0.8 + Math.random() * 1.5, age: 0 });
    }
  };
  /** Legs wading through push the near bank down in one smooth furrow. */
  const tread = (x: number, half: number, amount: number) => {
    for (let i = at(x - half * 2.5); i <= at(x + half * 2.5); i++) {
      const d = (i * COLUMN - x) / half;
      dent[i] = Math.max(dent[i], Math.exp(-d * d) * amount);
    }
  };
  const bladeAt = () => (truck ? (truck.dir > 0 ? truck.run : width - truck.run) : 0);
  /** The heap the blade pushes along. */
  const heap = (x: number, i: number) => {
    if (!truck) return 0;
    const ahead = ((x - bladeAt()) * truck.dir) / scale;
    if (ahead < -8 || ahead > 44) return 0;
    const lumps = 1 + 0.13 * Math.sin(ahead * 0.9 + truck.run * 0.05) + 0.08 * Math.sin(ahead * 2.1 - truck.run * 0.09);
    return 10 * scale * Math.exp(-(((ahead - 7) / (ahead < 7 ? 9 : 14)) ** 2)) * clamp(level[i] * 1.5, 0.2, 1) * lumps;
  };

  /** Fills under `height` with lit snow: a soft crest, shade gathering below it, and the grain. */
  const fill = (which: 0 | 1, height: (i: number) => number, tall: number, colours: [string, string, string]) => {
    const { pen, h, texture } = pens[which];
    if (!pen) return;
    pen.beginPath();
    pen.moveTo(-8, h - height(0));
    for (let i = 0; i < count - 1; i++) {
      // Through the midpoints, so no column shows as a corner.
      const x = i * COLUMN;
      const y = h - height(i);
      pen.quadraticCurveTo(x, y, x + COLUMN / 2, (y + h - height(i + 1)) / 2);
    }
    pen.lineTo(width + 8, h + 4);
    pen.lineTo(-8, h + 4);
    pen.closePath();
    const shade = pen.createLinearGradient(0, h - tall, 0, h);
    shade.addColorStop(0, colours[0]);
    shade.addColorStop(0.45, colours[1]);
    shade.addColorStop(1, colours[2]);
    pen.fillStyle = shade;
    pen.fill();
    if (texture) {
      pen.fillStyle = texture;
      pen.fill();
    }
  };

  const drawSurface = () => {
    const { pen, h } = pens[0];
    if (!pen) return;
    pen.clearRect(0, 0, width, h);
    const tall = BANK + 5 + highest * mean;
    fill(0, (i) => top(i) + heap(i * COLUMN, i) * 0.8, tall, ["#ffffff", "#e3ecf6", "#bfd1e5"]);

    // The near bank throws a soft shade on the surface behind it; without it the two run together.
    pen.strokeStyle = "#6f92bb";
    pen.lineJoin = "round";
    for (const [thick, alpha] of [[9, 0.06], [5, 0.08], [2.5, 0.1]]) {
      pen.globalAlpha = alpha * (0.35 + 0.65 * mean);
      pen.lineWidth = thick;
      pen.beginPath();
      for (let i = 0; i < count; i += 2) pen.lineTo(i * COLUMN, h - bank(i) - heap(i * COLUMN, i) - 0.5);
      pen.stroke();
    }
    pen.globalAlpha = 1;

    if (tyres > 0.02) {
      pen.strokeStyle = "#86a3c2";
      pen.setLineDash([5, 2.5]);
      for (const side of [0.5, -3.5]) {
        pen.globalAlpha = tyres * (side > 0 ? 0.3 : 0.42);
        pen.lineWidth = side > 0 ? 1.4 : 2;
        pen.beginPath();
        for (let i = at(tyresFrom); i <= at(tyresTo); i++) pen.lineTo(i * COLUMN, h - floor(i) - side);
        pen.stroke();
      }
      pen.setLineDash([]);
    }

    for (const p of prints) {
      const i = at(p.x);
      const y = h - floor(i) - (p.near ? -1.2 : 2) * scale * 0.7;
      const grow = Math.min(1, p.age / 0.14); // it gives under the foot, not at once
      const fade = clamp((1 - p.age / REFILL_S) * 1.5, 0, 1) * grow;
      const w = p.size * scale * (1 + p.deep * 0.5);
      const tilt = p.dir * (p.near ? 0.1 : -0.1);
      // The hollow, darker under its far lip where the light does not reach, then the lit near lip.
      pen.globalAlpha = fade * 0.75;
      pen.fillStyle = "#fbfdff";
      pen.beginPath();
      pen.ellipse(p.x, y + 0.9, w * 1.16, w * 0.44, tilt, 0, 6.3);
      pen.fill();
      pen.globalAlpha = fade * (0.5 + p.deep * 0.25);
      pen.fillStyle = "#a3bcd6";
      pen.beginPath();
      pen.ellipse(p.x, y, w, w * 0.36, tilt, 0, 6.3);
      pen.fill();
      pen.globalAlpha = fade * 0.55;
      pen.fillStyle = "#7494b8";
      pen.beginPath();
      pen.ellipse(p.x, y - w * 0.1, w * 0.8, w * 0.19, tilt, 0, 6.3);
      pen.fill();
    }

    pen.fillStyle = "#5f7fa6";
    for (const s of stands) {
      const y = h - floor(at(s.x)) - 0.5;
      for (const [grow, alpha] of [[1.25, 0.12], [0.95, 0.15], [0.6, 0.18]]) {
        pen.globalAlpha = alpha;
        pen.beginPath();
        pen.ellipse(s.x, y, s.half * grow, 2.6 * scale * 0.7 * grow, 0, 0, 6.3);
        pen.fill();
      }
    }

    pen.fillStyle = "#ffffff";
    for (const g of glints) {
      const shine = Math.sin(clock * g.pace + g.phase);
      if (shine < 0.55) continue;
      const y = h - top(at(g.x)) * (0.35 + 0.55 * g.deep);
      const r = (shine - 0.55) * 4;
      pen.globalAlpha = (shine - 0.55) * 2;
      pen.fillRect(g.x - r, y - 0.35, r * 2, 0.7);
      pen.fillRect(g.x - 0.35, y - r, 0.7, r * 2);
    }
    pen.globalAlpha = 1;
  };

  const drawFront = () => {
    const { pen, h } = pens[1];
    if (!pen) return;
    pen.clearRect(0, 0, width, h);
    fill(1, (i) => bank(i) + heap(i * COLUMN, i), BANK + highest * mean, ["#ffffff", "#f3f7fc", "#cfdeed"]);
    pen.fillStyle = "#ffffff";
    for (const p of puffs) {
      pen.globalAlpha = 0.9 * (1 - p.age / 0.8);
      pen.beginPath();
      pen.arc(p.x, h - p.y, p.r * scale * 0.7, 0, 6.3);
      pen.fill();
    }
    if (truck) {
      const rear = bladeAt() - truck.dir * truckWidth * TRUCK.blade;
      for (const s of spray) {
        if (s.age < 0) continue;
        // From the top of the blade, over the cab, into the bed.
        const t = s.age / s.life;
        const from = TRUCK.bladeTop + (TRUCK.bedTop - TRUCK.bladeTop) * t;
        const x = rear + truck.dir * truckWidth * (TRUCK.blade + (TRUCK.bed - TRUCK.blade) * t);
        pen.globalAlpha = 0.95 * Math.min(1, (1 - t) * 6);
        pen.beginPath();
        pen.arc(x, h - truckHeight * (from + s.lift * 4 * t * (1 - t)) - 4, s.r * scale * 0.7, 0, 6.3);
        pen.fill();
      }
    }
    pen.globalAlpha = 1;
  };

  return {
    /** Puts a character on the ground, with its shadow; returns the height it stands at, px. */
    stand(index: number, middle: number, half: number) {
      stands[index] = { x: middle, half };
      return floor(at(middle));
    },

    /** How fast the characters get along here: 1 on a dusting, under half in deep snow. */
    pace: (x: number) => 1 - 0.58 * clamp((level[at(x)] - 0.4) / 0.6, 0, 1),

    /** Too deep to walk. The truck, once it is on its way, always sees the job through. */
    holds(front: number, dir: 1 | -1, inPlace: boolean): boolean {
      if (truck) {
        const reached = truck.dir > 0 ? truck.run : width - truck.run;
        return held > 0 && (reached - front) * dir < 6 * scale;
      }
      return held > 0 || (falls && inPlace && mean >= FULL);
    },

    /** One foot after another: a print each time a character has gone half a stride. */
    step(index: number, walker: Walker, left: number, travelled: number, dir: 1 | -1) {
      const w = walker.width * scale;
      const feet = walker.feet.map((f) => left + w * (dir > 0 ? f : 1 - f));
      if (feet.every((x) => x < -10 || x > width + 10)) return;
      const n = Math.floor(travelled / ((walker.stride * scale) / 2));
      if (steps[index] !== n) {
        steps[index] = n;
        for (const x of feet) {
          const i = at(x);
          prints.push({ x: x + (Math.random() - 0.5) * 2 * scale, near: n % 2 === 0, size: 3.1 + Math.random() * 0.5, deep: level[i], age: 0, dir });
          puff(x, floor(i) + 1, 3 + Math.round(level[i] * 4), 0.6 + level[i] * 0.5);
        }
      }
      // Deep snow is waded through, not stepped over: legs leave a furrow.
      const wade = clamp((level[at(left + w / 2)] - 0.35) * 0.8, 0, 0.5);
      if (wade > 0) for (const x of feet) tread(x, 9 * scale, wade * 2);
    },

    frame(dt: number, stuck: boolean, dir: 1 | -1, front: number) {
      clock += dt;
      tyres *= Math.exp(-dt / 14);
      if (falls) {
        let sum = 0;
        const soften = Math.exp(-dt / REFILL_S);
        for (let i = 0; i < count; i++) {
          if (!truck) level[i] = Math.min(1, level[i] + dt / RISE_S);
          dent[i] *= soften;
          sum += level[i];
        }
        mean = sum / count;
        kept = truck ? CLEARED : mean;
      } else for (let i = 0; i < count; i++) dent[i] *= Math.exp(-dt / REFILL_S);

      for (let k = prints.length - 1; k >= 0; k--) {
        prints[k].age += dt;
        if (prints[k].age > REFILL_S) prints.splice(k, 1);
      }
      for (let k = puffs.length - 1; k >= 0; k--) {
        const p = puffs[k];
        p.age += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy -= 90 * dt;
        if (p.age > 0.8 || p.y < 0) puffs.splice(k, 1);
      }

      // Fetched when it is about to be needed; most visits end before that.
      if (falls && mean > 0.6 && !parts.body.style.backgroundImage) parts.body.style.backgroundImage = parts.load.style.backgroundImage = `url("${parts.image}")`;

      if (stuck && !truck) {
        if (Math.floor(held / 0.7) !== Math.floor((held + dt) / 0.7)) puff(front - dir * 14 * scale, top(at(front)), 6, 1);
        held += dt;
        if (held > STRUGGLE_S) truck = { dir, run: -20, end: width + truckWidth + 30 };
      } else if (!stuck) held = 0;

      if (truck) {
        const before = truck.run;
        truck.run += TRUCK.pace * scale * dt;
        const [a, b] = truck.dir > 0 ? [before - COLUMN * 2, truck.run] : [width - truck.run, width - before + COLUMN * 2];
        if (b > 0 && a < width) {
          for (let i = at(a); i <= at(b); i++) {
            level[i] = CLEARED;
            dent[i] = 0;
          }
          for (let k = prints.length - 1; k >= 0; k--) if (prints[k].x >= a && prints[k].x <= b) prints.splice(k, 1);
          while (spray.length < 46) spray.push({ age: Math.random() * -0.9, life: 0.75 + Math.random() * 0.25, lift: 0.4 + Math.random() * 0.22, r: 1 + Math.random() * 2.1 });
        }
        for (let k = spray.length - 1; k >= 0; k--) if ((spray[k].age += dt) > spray[k].life) spray.splice(k, 1);

        const cab = bladeAt() - truck.dir * truckWidth * 0.3; // marks appear from under the wheels
        [tyresFrom, tyresTo] = truck.dir > 0 ? [0, clamp(cab, 0, width)] : [clamp(cab, 0, width), width];
        tyres = 1;
        const x = truck.dir > 0 ? truck.run - truckWidth * TRUCK.blade : width - truck.run - truckWidth * (1 - TRUCK.blade);
        const wheel = Math.floor(truck.run / ((TRUCK.wheel * scale) / TRUCK.frames)) % TRUCK.frames;
        const full = Math.floor(1 + clamp(truck.run / (width * 0.9), 0, 0.999) * (TRUCK.frames - 1));
        parts.truck.style.visibility = "visible";
        parts.truck.style.transform = `translate3d(${x}px,${-5 - Math.abs(Math.sin(truck.run / 9)) * 0.8}px,0) scaleX(${truck.dir})`;
        parts.body.style.backgroundPosition = `${((wheel + TRUCK.frames) % TRUCK.frames) * 20}% 0`;
        parts.load.style.backgroundPosition = `${full * 20}% 100%`;
        if (truck.run > truck.end) {
          truck = null;
          held = 0;
          spray.length = 0;
          parts.truck.style.visibility = "hidden";
        }
      }
      drawSurface();
      drawFront();
      return truck ? "clearing" : stuck ? "stuck" : "falling";
    },
  };
}

"use client";

/* The moving part of an occasion theme: the effect, the flyer and the walking characters.

   It lives INSIDE the page's top picture (the hero or the page header, [data-nav-hero]),
   above the photograph and below the words, and stops when that scrolls away. So nothing
   ever moves over text someone is reading, and a page costs nothing once you are past its
   top. Pages with no such picture — the QR form, the review form, legal text — stay still.

   Reduced motion: the characters stand still beside their greeting, the stars do not
   twinkle, and nothing falls or flies. */

import { useEffect, useRef } from "react";
import { useReducedMotion } from "@/components/chrome/useReducedMotion";
import { artOf } from "@/content/occasions";
import type { Occasion } from "@/lib/api/types";
import { createEffect } from "./effects";
import { createSnow, DRIFTS, type Snow } from "./snow";
import { COLUMNS, ROWS, arrival, frameOf, groupWidth, planCrossing, poseAt, positions, type Pose } from "./walk";

const WIDE = 800;
/** Seconds of walking before the first greeting. On a wide picture the walk from the edge takes
    twice this, and a visitor would have scrolled on: the first time, they fade in on the way. */
const FIRST_GREETING_S = 5;

export function OccasionStage({ occasion, rtl, compact }: { occasion: Occasion; rtl: boolean; compact: boolean }) {
  const art = artOf(occasion);
  const reduce = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const sayRef = useRef<HTMLParagraphElement>(null);
  const snowBackRef = useRef<HTMLCanvasElement>(null);
  const snowFrontRef = useRef<HTMLCanvasElement>(null);
  const truckRef = useRef<HTMLDivElement>(null);
  const hasWalkers = occasion.showCharacters && art.walkers.length > 0;
  const hasSnow = hasWalkers && Boolean(art.snowTruck) && !reduce;
  const hasEffect = occasion.effect !== "none" && !(reduce && occasion.effect !== "stars");

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const effect = canvasRef.current ? createEffect(occasion.effect, canvasRef.current) : null;
    const nodes = trackRef.current ? Array.from(trackRef.current.querySelectorAll<HTMLElement>("[data-walker]")) : [];
    const say = sayRef.current;

    let width = 0;
    let time = 0;
    let walked = 0; // the characters' own clock: deep snow slows it and can stop it
    let strain = 0; // 0–1, how hard they are pulling at the snow that holds them
    let snow: Snow | null = null;
    let zone = [0, 0]; // where they may get stuck, as fractions from the left
    let crossings: ReturnType<typeof planCrossing>[] = [];

    const layout = () => {
      width = root.clientWidth;
      if (!nodes.length || !width) return;
      const wide = width >= WIDE;
      const scale = compact ? (wide ? 0.85 : 0.7) : wide ? 1.7 : 1.25;
      const cast = art.walkers.slice(0, wide ? undefined : 1);
      /* Measured from the reading edge. A page header's words fill that side, so the greeting
         happens on the other. On the hero it keeps clear of the slideshow's controls in the
         middle and the greeting card in the far corner. */
      const fromStart = compact ? 0.76 : wide ? 0.63 : 0.13;
      const spot = rtl ? 1 - fromStart : fromStart;
      const near = spot < 0.5 ? 1 : -1; // enters from the edge nearest its spot, so the greeting comes soon
      crossings = [planCrossing(cast, near, width, scale, spot), planCrossing(cast, near > 0 ? -1 : 1, width, scale, spot)];
      const [back, front, truck] = [snowBackRef.current, snowFrontRef.current, truckRef.current];
      if (back && front && truck && art.snowTruck) {
        /* On the hero the snow drifts high at the sides and stays below the slideshow's controls
           in the middle, and the characters get stuck on the reading side, clear of those and of
           the card. A page header has neither the room nor the time: it keeps a dusting that
           takes footprints. */
        const box = root.getBoundingClientRect();
        const controls = Array.from(root.parentElement?.querySelectorAll(".hero-carousel__toggle, .hero-carousel__dots") ?? [], (el) => el.getBoundingClientRect());
        const from = Math.min(...controls.map((c) => c.left)) - box.left;
        const to = Math.max(...controls.map((c) => c.right)) - box.left;
        const low = Math.max(box.bottom - Math.max(...controls.map((c) => c.bottom)) - DRIFTS - 2, 4);
        const high = 18 * scale;
        const riseAt = (x: number) => {
          if (compact) return 6;
          const away = Math.min(Math.max((Math.max(from - x, x - to) - 14) / (wide ? 90 : 30), 0), 1);
          return low + (high - low) * away * away * (3 - 2 * away);
        };
        const [body, load] = Array.from(truck.children) as HTMLElement[];
        snow = createSnow({ back, front, truck, body, load, image: art.snowTruck }, width, scale, riseAt, !compact && occasion.effect === "snow");
        zone = wide ? [0.1, 0.36] : [0.05, 0.15];
        if (rtl) zone = [1 - zone[1], 1 - zone[0]];
      }
      nodes.forEach((node, i) => {
        const w = art.walkers[i];
        node.hidden = i >= cast.length;
        node.style.width = `${w.width * scale}px`;
        node.style.height = `${w.height * scale}px`;
        node.style.bottom = `${-w.foot * scale + (art.ground && !snow ? 4 : 0)}px`;
        node.style.backgroundSize = `${w.width * scale * COLUMNS}px ${w.height * scale * ROWS}px`;
      });
    };

    const place = (plan: (typeof crossings)[number], pose: Pose) => {
      const cast = art.walkers.slice(0, nodes.filter((n) => !n.hidden).length);
      positions(cast, pose, plan).forEach((x, i) => {
        const w = cast[i];
        // Held by the snow, the legs go on working while the body only rocks.
        const pull = pose.greeting === null && !pose.turn ? strain * Math.sin(time * 3.4 + i) : 0;
        const frame = frameOf(w, pull ? { ...pose, distance: pose.distance + pull * 5 * plan.scale } : pose, plan);
        const lift = snow ? snow.stand(i, x + (w.width * plan.scale) / 2, w.width * plan.scale * 0.42) : 0;
        nodes[i].style.transform = `translate3d(${x + pull * 1.3 * plan.scale}px,${-lift}px,0) scaleX(${plan.dir})`;
        nodes[i].style.backgroundPosition = `${-(frame % COLUMNS) * w.width * plan.scale}px ${-Math.floor(frame / COLUMNS) * w.height * plan.scale}px`;
      });
      if (!say) return;
      const speaking = pose.greeting !== null && pose.greeting < plan.greet - 0.3;
      say.dataset.on = String(speaking);
      if (speaking) {
        const group = groupWidth(cast, plan.scale);
        const middle = plan.dir > 0 ? plan.stop - group / 2 : plan.width - plan.stop + group / 2;
        const half = say.offsetWidth / 2;
        const x = Math.min(Math.max(middle, half + 12), plan.width - half - 12);
        say.style.left = `${x}px`;
        say.style.bottom = `${cast[0].height * plan.scale + 14}px`;
        say.style.setProperty("--tail", `${middle - x}px`);
      }
    };

    const still = () => {
      layout();
      effect?.(1, 0);
      if (crossings.length) place(crossings[0], { distance: crossings[0].stop, turn: 1, greeting: 0 });
    };

    let request = 0;
    let last = 0;
    const frame = (now: number) => {
      const dt = last ? Math.min((now - last) / 1000, 0.06) : 0;
      last = now;
      time += dt;
      if (root.clientWidth !== width) layout();
      effect?.(time, dt);
      if (crossings.length) {
        let t = walked % (crossings[0].length + crossings[1].length);
        const back = t >= crossings[0].length;
        if (back) t -= crossings[0].length;
        const plan = crossings[back ? 1 : 0];
        const pose = poseAt(plan, t);
        let pace = 1;
        if (snow) {
          const cast = art.walkers.slice(0, nodes.filter((n) => !n.hidden).length);
          const front = plan.dir > 0 ? pose.distance : width - pose.distance;
          const middle = (front - (plan.dir * groupWidth(cast, plan.scale)) / 2) / width;
          const walking = pose.greeting === null && pose.turn === 0;
          const stuck = walking && snow.holds(front, plan.dir, middle > zone[0] && middle < zone[1]);
          strain += ((stuck ? 1 : 0) - strain) * Math.min(1, dt * 3);
          if (walking && pose.distance < plan.end) {
            pace = stuck ? 0 : snow.pace(front);
            const lefts = positions(cast, pose, plan);
            for (let i = 0; i < cast.length; i++) snow.step(i, cast[i], lefts[i], pose.distance, plan.dir);
          }
          root.dataset.snow = snow.frame(dt, stuck, plan.dir, front);
        }
        walked += dt * pace;
        place(plan, pose);
      }
      request = requestAnimationFrame(frame);
    };

    if (reduce) {
      still();
      const watch = new ResizeObserver(still);
      watch.observe(root);
      return () => watch.disconnect();
    }

    /* rAF already sleeps in a hidden tab; this sleeps once the picture is scrolled past. */
    const io = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(request);
      last = 0;
      root.dataset.running = String(entry.isIntersecting);
      if (entry.isIntersecting) request = requestAnimationFrame(frame);
    });
    layout();
    if (crossings.length) walked = Math.max(0, arrival(crossings[0]) - FIRST_GREETING_S);
    io.observe(root);
    return () => {
      io.disconnect();
      cancelAnimationFrame(request);
    };
  }, [occasion, art, rtl, compact, reduce, hasWalkers, hasEffect, hasSnow]);

  return (
    <div ref={rootRef} className="swh-occ-stage" aria-hidden="true" data-compact={compact || undefined}>
      {hasEffect ? <canvas ref={canvasRef} data-effect={occasion.effect} /> : null}
      {hasWalkers && art.flyer && !reduce ? <img className="swh-occ-flyer" src={art.flyer} alt="" /> : null}
      {hasSnow ? <canvas ref={snowBackRef} className="swh-occ-snow" /> : null}
      {hasWalkers ? (
        <div ref={trackRef} className="swh-occ-track">
          {art.walkers.map((w) => (
            <div key={w.sheet} data-walker="" style={{ backgroundImage: `url("${w.sheet}")` }} />
          ))}
          {occasion.greeting ? (
            <p ref={sayRef} className="swh-occ-say" dir="auto">
              {occasion.greeting}
            </p>
          ) : null}
        </div>
      ) : null}
      {hasSnow ? (
        <>
          <div ref={truckRef} className="swh-occ-truck">
            <i />
            <i />
          </div>
          <canvas ref={snowFrontRef} className="swh-occ-snow" />
        </>
      ) : null}
      {hasWalkers && art.ground && !hasSnow ? (
        <div className="swh-occ-ground" style={{ backgroundImage: `url("${art.ground.src}")`, backgroundSize: `${art.ground.width}px ${art.ground.height}px`, height: art.ground.height }} />
      ) : null}
    </div>
  );
}

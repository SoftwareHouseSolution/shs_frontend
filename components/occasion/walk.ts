/* The walking characters: where they are and which picture of the sheet shows, at any
   moment. Pure functions of time, so the drawing code only copies numbers to the DOM.

   A crossing: walk in from one edge, stop, turn and greet, turn back, walk out the other
   side, rest, and come back the other way. The picture is chosen by the DISTANCE walked,
   never by the clock, so the feet stay planted. */

import type { Walker } from "@/content/occasions";

const STEPS = 24;
const TURN = 10;
const LOOP = 20;
export const COLUMNS = 9;
export const ROWS = 6;

const PACE = 26; // px per second at scale 1
const TURN_S = 0.6;
const REST_S = 6;
const BEHIND = 3; // gap between two characters

export type Plan = {
  dir: 1 | -1;
  width: number;
  scale: number;
  /** Distance covered by the leader when it stops to greet, and when everyone is gone. */
  stop: number;
  end: number;
  greet: number;
  length: number;
};

export function groupWidth(cast: Walker[], scale: number): number {
  return cast.reduce((sum, w) => sum + (w.width + BEHIND) * scale, -BEHIND * scale);
}

/** `spot` is where, from the left, the group stands while greeting (0–1 of the width). */
export function planCrossing(cast: Walker[], dir: 1 | -1, width: number, scale: number, spot: number): Plan {
  const group = groupWidth(cast, scale);
  const left = Math.min(Math.max(spot * width - group / 2, 12), width - group - 12);
  const stop = dir > 0 ? left + group : width - left;
  const end = width + group;
  const greet = Math.max(2, Math.round(5 / cast[0].beat)) * cast[0].beat;
  return { dir, width, scale, stop, end, greet, length: end / (PACE * scale) + TURN_S * 2 + greet + REST_S };
}

/** Seconds from the edge to the greeting spot. */
export const arrival = (plan: Plan): number => plan.stop / (PACE * plan.scale);

export type Pose = { distance: number; turn: number; greeting: number | null };

export function poseAt(plan: Plan, t: number): Pose {
  const speed = PACE * plan.scale;
  const arrive = arrival(plan);
  if (t < arrive) return { distance: t * speed, turn: 0, greeting: null };
  let rest = t - arrive;
  if (rest < TURN_S) return { distance: plan.stop, turn: rest / TURN_S, greeting: null };
  rest -= TURN_S;
  if (rest < plan.greet) return { distance: plan.stop, turn: 1, greeting: rest };
  rest -= plan.greet;
  if (rest < TURN_S) return { distance: plan.stop, turn: 1 - rest / TURN_S, greeting: null };
  return { distance: Math.min(plan.stop + (rest - TURN_S) * speed, plan.end), turn: 0, greeting: null };
}

export function frameOf(walker: Walker, pose: Pose, plan: Plan): number {
  if (pose.greeting !== null) return STEPS + TURN + (Math.floor((pose.greeting / walker.beat) * LOOP) % LOOP);
  if (pose.turn > 0) return STEPS + Math.min(TURN - 1, Math.floor(pose.turn * TURN));
  // Counted from the stop, so every walk ends on the standing step the turn begins with.
  const cycles = (pose.distance - plan.stop) / (walker.stride * plan.scale);
  return Math.floor((cycles - Math.floor(cycles)) * STEPS) % STEPS;
}

/** Left edge of each character, leader first. */
export function positions(cast: Walker[], pose: Pose, plan: Plan): number[] {
  let back = 0;
  return cast.map((w) => {
    const front = pose.distance - back;
    back += (w.width + BEHIND) * plan.scale;
    return plan.dir > 0 ? front - w.width * plan.scale : plan.width - front;
  });
}

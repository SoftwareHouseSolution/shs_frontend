/* Canvas effects over the page's top picture: snow, stars, confetti, balloons. Each is a
   `draw(pen, width, height, seconds, elapsed)`, made fresh whenever the canvas changes size. */

type Draw = (pen: CanvasRenderingContext2D, w: number, h: number, t: number, dt: number) => void;

const rand = (from: number, to: number) => from + Math.random() * (to - from);
const some = (w: number, h: number, per: number, most: number) => Math.min(most, Math.round((w * h) / per));
const make = <T,>(n: number, one: () => T) => Array.from({ length: n }, one);
const COLOURS = ["#ffd166", "#ff6b6b", "#4ecdc4", "#f4a3c1", "#8fb8ff", "#c792ea"];
const colour = () => COLOURS[Math.floor(Math.random() * COLOURS.length)];

function snow(w: number, h: number): Draw {
  // One soft flake drawn once and stamped: a blur per flake per frame is what makes snow slow.
  const flake = document.createElement("canvas");
  flake.width = flake.height = 32;
  const brush = flake.getContext("2d")!;
  const soft = brush.createRadialGradient(16, 16, 0, 16, 16, 16);
  soft.addColorStop(0, "rgba(255,255,255,1)");
  soft.addColorStop(0.4, "rgba(255,255,255,.9)");
  soft.addColorStop(1, "rgba(255,255,255,0)");
  brush.fillStyle = soft;
  brush.fillRect(0, 0, 32, 32);
  const flakes = make(some(w, h, 13000, 90), () => {
    const near = Math.random() ** 1.8;
    return { x: rand(0, w), y: rand(0, h), near, r: 1.1 + near * 3.4, fall: 14 + near * 34, sway: rand(6, 22), phase: rand(0, 6.3), pace: rand(0.3, 0.8) };
  });
  return (pen, _w, _h, t, dt) => {
    for (const f of flakes) {
      f.y += f.fall * dt;
      if (f.y > h + 8) Object.assign(f, { y: -8, x: rand(0, w) });
      pen.globalAlpha = 0.35 + 0.55 * f.near;
      pen.drawImage(flake, f.x + Math.sin(t * f.pace + f.phase) * f.sway - f.r, f.y - f.r, f.r * 2, f.r * 2);
    }
  };
}

function stars(w: number, h: number): Draw {
  const sky = make(some(w, h, 11000, 80), () => ({ x: rand(0, w), y: rand(0, h * 0.7), r: rand(0.6, 1.9), pace: rand(0.5, 1.4), phase: rand(0, 6.3), big: Math.random() < 0.18 }));
  return (pen, _w, _h, t) => {
    pen.fillStyle = pen.strokeStyle = "#fff4d6";
    for (const s of sky) {
      const glow = 0.5 + 0.5 * Math.sin(t * s.pace + s.phase);
      pen.globalAlpha = 0.2 + 0.7 * glow;
      pen.beginPath();
      pen.arc(s.x, s.y, s.r, 0, 6.3);
      pen.fill();
      if (!s.big) continue;
      const ray = s.r * (2.5 + 2.5 * glow);
      pen.lineWidth = 0.8;
      pen.beginPath();
      pen.moveTo(s.x - ray, s.y);
      pen.lineTo(s.x + ray, s.y);
      pen.moveTo(s.x, s.y - ray);
      pen.lineTo(s.x, s.y + ray);
      pen.stroke();
    }
  };
}

function confetti(w: number, h: number): Draw {
  const bits = make(some(w, h, 17000, 60), () => ({ x: rand(0, w), y: rand(0, h), w: rand(4, 8), h: rand(7, 12), fall: rand(22, 48), sway: rand(8, 26), spin: rand(0.6, 2.2), phase: rand(0, 6.3), colour: colour() }));
  return (pen, _w, _h, t, dt) => {
    for (const b of bits) {
      b.y += b.fall * dt;
      if (b.y > h + 14) Object.assign(b, { y: -14, x: rand(0, w) });
      pen.save();
      pen.translate(b.x + Math.sin(t * 0.7 + b.phase) * b.sway, b.y);
      pen.rotate(Math.sin(t * b.spin + b.phase) * 1.2);
      pen.scale(1, Math.cos(t * b.spin * 1.6 + b.phase)); // turning over as it falls
      pen.globalAlpha = 0.85;
      pen.fillStyle = b.colour;
      pen.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      pen.restore();
    }
  };
}

function balloons(w: number, h: number): Draw {
  const bunch = make(Math.max(4, some(w, h, 95000, 12)), () => ({ x: rand(0, w), y: rand(0, h * 1.2), r: rand(11, 21), rise: rand(12, 26), sway: rand(6, 16), phase: rand(0, 6.3), colour: colour() }));
  return (pen, _w, _h, t, dt) => {
    for (const b of bunch) {
      b.y -= b.rise * dt;
      if (b.y < -b.r * 4) Object.assign(b, { y: h + b.r * 2, x: rand(0, w) });
      const x = b.x + Math.sin(t * 0.5 + b.phase) * b.sway;
      pen.globalAlpha = 0.6;
      pen.strokeStyle = "#ffffff";
      pen.lineWidth = 0.8;
      pen.beginPath();
      pen.moveTo(x, b.y + b.r * 1.25);
      pen.quadraticCurveTo(x + Math.sin(t + b.phase) * 5, b.y + b.r * 2.2, x, b.y + b.r * 3.2);
      pen.stroke();
      pen.globalAlpha = 0.9;
      pen.fillStyle = b.colour;
      pen.beginPath();
      pen.ellipse(x, b.y, b.r, b.r * 1.2, 0, 0, 6.3);
      pen.fill();
      pen.globalAlpha = 0.55;
      pen.fillStyle = "#ffffff";
      pen.beginPath();
      pen.ellipse(x - b.r * 0.35, b.y - b.r * 0.5, b.r * 0.16, b.r * 0.28, 0.5, 0, 6.3);
      pen.fill();
    }
  };
}

const EFFECTS: Record<string, (w: number, h: number) => Draw> = { snow, stars, confetti, balloons };

/** Returns a frame function `(seconds, elapsed) => void`, or null for "none". */
export function createEffect(name: string, canvas: HTMLCanvasElement): ((t: number, dt: number) => void) | null {
  const build = EFFECTS[name];
  const pen = canvas.getContext("2d");
  if (!build || !pen) return null;
  let w = 0;
  let h = 0;
  let draw: Draw | null = null;
  return (t, dt) => {
    if (canvas.clientWidth !== w || canvas.clientHeight !== h) {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = w * ratio;
      canvas.height = h * ratio;
      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw = w && h ? build(w, h) : null;
    }
    pen.clearRect(0, 0, w, h);
    draw?.(pen, w, h, t, dt);
  };
}

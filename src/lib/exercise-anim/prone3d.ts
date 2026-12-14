// Two shoulder-blade drills from reel DYoDNjBNGQD, built in 3D rather than
// drawn flat: lying face down, the hands are the whole story (which way each
// palm faces shows how far the shoulder has turned), and a flat drawing can't
// show a palm turning over. solid.ts turns each frame into shapes; this file
// works out where the arms, hands and books are.
//
// Each arm is keyed as the reel shows it: the wrist's place, which way the
// elbow points, and the hand's frame (fingers `f`, palm `n`). An arm solves
// its elbow from those, so a hand meant to be flat on a book on the floor is
// exactly there. Keys are for the left arm; the right is its mirror image.

import { base } from "./kit";
import type { Spec } from "./render";
import { LEN, v } from "./rig";
import {
  add3,
  cross3,
  dot3,
  len3,
  mul3,
  norm3,
  PALM_HALF,
  SHOULDER_AT,
  solidSvg,
  sub3,
  type Arm,
  type Book,
  type P3,
  type SolidFrame,
  type SolidModel,
} from "./solid";
import { STAGES, type ProneStage } from "./three-d";

type Key = {
  s: number;
  // Left wrist, in world units.
  wr: P3;
  // Which way the elbow bends out toward.
  pole: P3;
  f: P3;
  // Out of the palm. Or `roll`: degrees the palm has turned from facing the
  // floor, about the fingers, positive toward the feet.
  n?: P3;
  roll?: number;
  curl?: number;
  spread?: number;
  // How far the shoulder blade tips off the ribs (hand behind the back).
  wing?: number;
  // Hands crossed: the right one sits this much lower, under the left.
  under?: number;
};

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const smooth = (t: number) => t * t * (3 - 2 * t);

// The palm turned `deg` about the fingers from facing the floor.
function rolled(f: P3, deg: number): P3 {
  const k = norm3(f);
  const down: P3 = [0, -1, 0];
  const ref = norm3(sub3(down, mul3(k, dot3(down, k))));
  const r = (deg * Math.PI) / 180;
  return norm3(add3(mul3(ref, Math.cos(r)), mul3(cross3(k, ref), Math.sin(r))));
}

// Catmull-Rom through the keys' values, so the hand moves in arcs rather
// than from corner to corner.
function through(keys: Key[], s: number, get: (k: Key) => number[]): number[] {
  let i = keys.findIndex((k, j) => j < keys.length - 1 && s <= keys[j + 1].s);
  if (i < 0) i = keys.length - 2;
  const k1 = keys[i];
  const k2 = keys[i + 1];
  const t = clamp((s - k1.s) / (k2.s - k1.s || 1), 0, 1);
  const p0 = get(keys[Math.max(0, i - 1)]);
  const p1 = get(k1);
  const p2 = get(k2);
  const p3 = get(keys[Math.min(keys.length - 1, i + 2)]);
  return p1.map((_, c) => {
    const a = p0[c];
    const b = p1[c];
    const d = p2[c];
    const e = p3[c];
    return 0.5 * (2 * b + (-a + d) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (-a + 3 * b - 3 * d + e) * t * t * t);
  });
}

// Elbow from shoulder, wrist and the way it should point.
function solve(sh: P3, wr: P3, pole: P3): { el: P3; wr: P3; short: number } {
  const a = LEN.upperArm;
  const b = LEN.forearm;
  let d = sub3(wr, sh);
  let dist = len3(d);
  const max = a + b - 0.4;
  let short = 0;
  if (dist > max) {
    short = dist - max;
    wr = add3(sh, mul3(norm3(d), max));
    d = sub3(wr, sh);
    dist = max;
  }
  const u = norm3(d);
  const A = Math.acos(clamp((a * a + dist * dist - b * b) / (2 * a * dist), -1, 1));
  let p = sub3(pole, mul3(u, dot3(pole, u)));
  if (len3(p) < 1e-3) p = [0, 1, 0];
  p = norm3(p);
  return { el: add3(sh, add3(mul3(u, a * Math.cos(A)), mul3(p, a * Math.sin(A)))), wr, short };
}

const mirror = (q: P3): P3 => [q[0], q[1], -q[2]];

// One arm at `s`: the left as keyed, or the right as its mirror.
function armAt(keys: Key[], s: number, side: "L" | "R"): Arm {
  const wr = through(keys, s, (k) => k.wr) as P3;
  const under = through(keys, s, (k) => [k.under ?? 0])[0];
  const pole = through(keys, s, (k) => k.pole) as P3;
  const f = norm3(through(keys, s, (k) => k.f) as P3);
  const n0 = norm3(through(keys, s, (k) => k.n ?? rolled(k.f, k.roll ?? 0)) as P3);
  const n = norm3(sub3(n0, mul3(f, dot3(n0, f))));
  const curl = clamp(through(keys, s, (k) => [k.curl ?? 0.12])[0], 0, 1);
  const spread = clamp(through(keys, s, (k) => [k.spread ?? 0.6])[0], 0, 1.2);
  const m = side === "R" ? mirror : (q: P3) => q;
  const sh = SHOULDER_AT(side === "R" ? 1 : -1);
  const target = m(side === "R" ? [wr[0], wr[1] - under, wr[2]] : wr);
  const arm = solve(sh, target, m(pole));
  if (arm.short > 0.5) throw new Error(`prone3d: the ${side} hand falls ${arm.short.toFixed(1)} short at s=${s.toFixed(2)}`);
  return { sh, el: arm.el, wr: arm.wr, f: m(f), n: m(n), curl, spread };
}

// The shoulder blade on the back of the ribs: it turns up as the arm rises
// overhead, draws in toward the spine as the arm lifts off the floor, and
// tips up off the ribs when the hand goes behind the back.
function scapula(arm: Arm, side: 1 | -1, wing: number): P3[] {
  const S = SHOULDER_AT(side);
  const u = norm3(sub3(arm.el, arm.sh));
  const elev = (Math.acos(clamp(-u[0], -1, 1)) * 180) / Math.PI;
  const up = clamp((elev - 25) / 140, 0, 1) * 46;
  const lift = clamp(u[1] * 1.5, 0, 1);
  const r = (up * Math.PI) / 180;
  // Corners as [along the body, in toward the spine] from the shoulder joint:
  // the socket, the top inner corner, the bottom tip.
  const corners: [number, number][] = [
    [-1.5, 3.8],
    [-1, 10.8],
    [-15.5, 8.6],
  ];
  const pivot = [-5, 7.5];
  return corners.map(([x, m], i) => {
    const dx = x - pivot[0];
    const dm = m - pivot[1];
    const X = pivot[0] + dx * Math.cos(r) - dm * Math.sin(r) + 2.2 * (up / 46);
    const M = pivot[1] + dx * Math.sin(r) + dm * Math.cos(r) + 1.6 * lift + 1.2 * wing;
    const z = S[2] - side * M;
    const y = 11.5 + Math.sqrt(Math.max(0, 12.4 * 12.4 - z * z)) + 0.7 + (i === 2 ? 3.4 : i === 1 ? 1.4 : 0) * wing;
    return [S[0] + X, y, z] as P3;
  });
}

// A paperback stuck flat to the palm, long side along the fingers.
function bookOn(arm: Arm, side: "L" | "R"): Book {
  const f = norm3(arm.f);
  const n = norm3(arm.n);
  const s = side === "R" ? cross3(f, n) : cross3(n, f);
  const palm = add3(add3(arm.wr, mul3(f, 4.8)), mul3(s, 0.2));
  return { c: add3(add3(palm, mul3(n, PALM_HALF + 1.1)), mul3(f, 0.8)), u: mul3(f, 10), v: mul3(s, 6.6), w: mul3(n, 1.1) };
}

// Hold a moment at each end of the rep.
const held = (p: number) => smooth(clamp((p - 0.06) / 0.88, 0, 1));
const FRAMES = 30;
const ON_BOOK = 2.2 + PALM_HALF; // the palm's middle, flat on a book on the floor

// --- Angel and Devil ---------------------------------------------------------------
// Face down, both arms together. Devil: hands crossed on the low back, backs
// of the hands on the back, palms up (the shoulder turned fully in). The arms
// straighten by the hips, sweep out to a T (palms turn down) and up into a Y,
// the elbows bend with the forearms up beside the head (palms toward the
// feet), and the hands cross over the back of the head, palms up again (the
// shoulder turned fully out). Arms stay just off the floor throughout.
const ANGEL_DEVIL: Key[] = [
  { s: 0, wr: [16, 26.7, -7], pole: [-0.1, 0.8, -1], f: [0.12, 0, 1], n: [0, 1, 0], curl: 0.15, spread: 0.4, wing: 1, under: 2.5 },
  { s: 0.11, wr: [8, 21.5, -22], pole: [-0.1, 1, -0.8], f: [-0.55, 0, 0.83], n: [0, 1, 0], curl: 0.12, spread: 0.7, wing: 0.75 },
  { s: 0.22, wr: [2, 15, -35], pole: [0, 1, -0.3], f: [-0.97, 0, -0.24], n: [0, 1, 0], curl: 0.08, spread: 0.95, wing: 0.25 },
  { s: 0.34, wr: [22, 12, -54], pole: [0, 1, 0], f: [-0.55, 0, -0.83], roll: 125, spread: 0.95 },
  { s: 0.46, wr: [54, 9.5, -70.5], pole: [0, 1, 0], f: [0.04, 0, -1], roll: 0, spread: 0.9 },
  { s: 0.62, wr: [90, 16, -50], pole: [0.1, 1, -0.2], f: [0.74, 0.16, -0.65], n: [-0.45, -0.7, -0.55], spread: 0.95 },
  { s: 0.8, wr: [78, 38, -30], pole: [0.3, -0.8, -0.6], f: [0.12, 0.97, 0.15], n: [-0.88, 0.15, 0.42], curl: 0.05, spread: 1.1 },
  { s: 0.91, wr: [73, 30, -17], pole: [0.4, 0.2, -1], f: [0.3, 0.3, 0.9], n: [-0.45, 0.85, 0.2], curl: 0.1, spread: 0.7 },
  { s: 1, wr: [70, 23.8, -11], pole: [0.35, 0.5, -1], f: [0.2, 0.08, 1], n: [0, 1, 0], curl: 0.2, spread: 0.45, under: 2.5 },
];

// --- Book Mobility -------------------------------------------------------------------
// Face down, forehead on a book, a paperback flat under each palm. The arms
// work in opposition: as one book goes from overhead to beside the hip, the
// other comes back. Each travels over the top: the elbow lifts toward the
// ceiling, the book comes up on edge above the shoulder blade, palm facing
// back toward the feet, and lands flat again on the far side, palm down. By
// the hip the elbow points up and the shoulder is turned fully in.
const BOOK: Key[] = [
  { s: 0, wr: [92, ON_BOOK, -36], pole: [0.15, 1, -0.45], f: [0.92, 0, -0.39], n: [0, -1, 0], curl: 0.06, spread: 0.55 },
  { s: 0.2, wr: [80, 21, -40], pole: [0, 1, -0.5], f: [0.62, 0.55, -0.56], n: [-0.45, -0.8, -0.3], curl: 0.1, spread: 0.45 },
  { s: 0.45, wr: [55, 40, -30], pole: [0, 1, -0.55], f: [0.15, 0.75, 0.6], n: [-0.88, 0.38, -0.2], curl: 0.12, spread: 0.4 },
  { s: 0.7, wr: [30, 30, -31], pole: [0.1, 1, -0.6], f: [-0.55, 0.25, -0.8], n: [-0.45, -0.62, -0.62], curl: 0.1, spread: 0.45, wing: 0.6 },
  { s: 1, wr: [18, ON_BOOK, -28], pole: [0.1, 1, -0.35], f: [-0.45, 0, -0.89], n: [0, -1, 0], curl: 0.06, spread: 0.55, wing: 1 },
];

function framesFor(keys: Key[], o: { opposed?: boolean; books?: boolean }): SolidFrame[] {
  const wingAt = (s: number) => clamp(through(keys, s, (k) => [k.wing ?? 0])[0], 0, 1);
  const out: SolidFrame[] = [];
  for (let i = 0; i <= FRAMES; i++) {
    const s = held(i / FRAMES);
    const sR = o.opposed ? 1 - s : s;
    const L = armAt(keys, s, "L");
    const R = armAt(keys, sR, "R");
    out.push({
      s: Math.round(s * 1000) / 1000,
      L,
      R,
      bookL: o.books ? bookOn(L, "L") : undefined,
      bookR: o.books ? bookOn(R, "R") : undefined,
      scapL: scapula(L, -1, wingAt(s)),
      scapR: scapula(R, 1, wingAt(sR)),
    });
  }
  return out;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const roundP = (q: P3): P3 => [r2(q[0]), r2(q[1]), r2(q[2])];
const roundArm = (a: Arm): Arm => ({
  sh: roundP(a.sh),
  el: roundP(a.el),
  wr: roundP(a.wr),
  f: roundP(a.f),
  n: roundP(a.n),
  curl: r2(a.curl),
  spread: r2(a.spread),
});
const roundBook = (b?: Book): Book | undefined => b && { c: roundP(b.c), u: roundP(b.u), v: roundP(b.v), w: roundP(b.w) };

const MODELS: Record<string, () => SolidModel> = {
  "angel-and-devil": () => ({ kind: "prone", mode: "alternate", seconds: 7, headBook: false, frames: framesFor(ANGEL_DEVIL, {}) }),
  "book-mobility": () => ({ kind: "prone", mode: "alternate", seconds: 4.4, headBook: true, frames: framesFor(BOOK, { opposed: true, books: true }) }),
};

const cache = new Map<string, SolidModel>();
export function proneModel(slug: string): SolidModel | null {
  const make = MODELS[slug];
  if (!make) return null;
  let m = cache.get(slug);
  if (!m) {
    m = make();
    cache.set(slug, m);
  }
  return m;
}

// The same model, rounded for sending to the browser.
export function proneModelJson(slug: string): SolidModel | null {
  const m = proneModel(slug);
  if (!m) return null;
  return {
    ...m,
    frames: m.frames.map((f) => ({
      s: f.s,
      L: roundArm(f.L),
      R: roundArm(f.R),
      bookL: roundBook(f.bookL),
      bookR: roundBook(f.bookR),
      scapL: f.scapL.map(roundP),
      scapR: f.scapR.map(roundP),
    })),
  };
}

function proneSpec(o: { slug: string; name: string; aka: string[]; primary: Spec["primary"]; secondary: Spec["secondary"]; still: number }): Spec {
  const stage = STAGES[o.slug] as ProneStage;
  const model = MODELS[o.slug]();
  return {
    name: o.name,
    aka: o.aka,
    mode: model.mode,
    seconds: model.seconds,
    primary: o.primary,
    secondary: o.secondary,
    still: o.still,
    // Never drawn: `svg` paints this one from its 3D model.
    motion: () => ({ pose: base(v(0, -10), { torso: -90, pelvis: -90, head: -90 }) }),
    svg: (opts) => solidSvg(proneModel(o.slug)!, stage.camera, { name: o.name, freezeAt: opts.freezeAt, still: o.still }),
  };
}

export const PRONE_3D: Spec[] = [
  proneSpec({
    slug: "angel-and-devil",
    name: "Angel and Devil",
    aka: ["Angel & Devil", "Angels and Devils", "Prone Angel and Devil"],
    primary: ["upper_back", "delts_rear"],
    secondary: ["traps", "delts_side", "lats"],
    still: 1,
  }),
  proneSpec({
    slug: "book-mobility",
    name: "Book Mobility",
    aka: ["Prone Book Mobility", "Book Shoulder Mobility", "Book Scapula Mobility", "Prone Book Pass"],
    primary: ["upper_back", "delts_rear"],
    secondary: ["traps", "delts_front", "lats", "forearms"],
    still: 0,
  }),
];

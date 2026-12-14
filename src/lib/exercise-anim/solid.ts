// Browser-safe: a body lying face down on the floor, built as solid 3D shapes
// (capsules, balls and flat faces) with hands that have a palm, a back, five
// fingers and nails, and the books they hold. One module draws it both ways:
// the turnable 3D view paints it on a canvas from any angle, and the server
// paints the same shapes from one fixed angle into the animated SVG.
//
// The server (prone3d.ts) works out where the arms, hands and books are in
// each frame; this file turns a frame into shapes and paints them back to
// front.
//
// Coordinates are drawing units (about centimetres): x along the body toward
// the head, y up off the floor (the floor at 0), z toward the person's right.

export type P3 = [number, number, number];

export const add3 = (a: P3, b: P3): P3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub3 = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul3 = (a: P3, k: number): P3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot3 = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len3 = (a: P3) => Math.hypot(a[0], a[1], a[2]);
export const cross3 = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm3 = (a: P3): P3 => {
  const l = len3(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const lerp3 = (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// a + b·k
const mad = (a: P3, b: P3, k: number): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

// --- What the server sends ---------------------------------------------------------

// One arm: shoulder, elbow and wrist, and the hand's frame. `f` points from
// the wrist along the fingers, `n` straight out of the palm; `curl` bends the
// fingers (0 flat, 1 a fist) and `spread` fans them.
export type Arm = { sh: P3; el: P3; wr: P3; f: P3; n: P3; curl: number; spread: number };
// A book: its centre and three half-axes (long side, short side, thickness).
export type Book = { c: P3; u: P3; v: P3; w: P3 };
// `s` is how far through the move this frame is, 0..1, which names its phase.
export type SolidFrame = { s: number; L: Arm; R: Arm; bookL?: Book; bookR?: Book; scapL: P3[]; scapR: P3[] };
export type SolidModel = {
  kind: "prone";
  mode: "alternate" | "loop";
  // One full rep; for "alternate", there and back.
  seconds: number;
  // Forehead on a book, as in the reel, rather than on the floor.
  headBook: boolean;
  frames: SolidFrame[];
};

export type Camera = { yaw: number; pitch: number };

// --- The body's fixed parts ---------------------------------------------------------

// Shoulder joints, and how thick the palm is (half of it), shared with the
// server so the hands land exactly on the books and the books on the floor.
export const SHOULDER_AT = (side: 1 | -1): P3 => [52, 12.5, 16 * side];
export const PALM_HALF = 1.25;

// Fixed colours, like the flat drawings' plate, so the figure reads the same
// in both themes. The palm is yellow and the back of the hand is skin with
// white nails, so which way a hand faces reads from any angle.
export const PAINT = {
  skin: "#cfd5d2",
  skinDark: "#b9c1bd",
  pants: "#5f6866",
  pantsDark: "#4f5856",
  hair: "#59615e",
  palm: "#f2bf2f",
  crease: "#b98c12",
  back: "#d7dcda",
  knuckle: "#aeb7b3",
  nail: "#ffffff",
  works: "#e2463b",
  book: "#2f4058",
  spine: "#3d5373",
  pages: "#f1e7cf",
  white: "#f7f6f1",
  whiteEdge: "#dcd7c9",
  bandL: "#2f8f7a",
  bandR: "#e07b39",
  mat: "#5c8f86",
  line: "#7a8481",
} as const;
export type Paint = keyof typeof PAINT;
const OUTLINE = "#4f5856";
const EDGE: Partial<Record<Paint, string>> = {
  palm: "#8a6a0c",
  nail: "#7a8481",
  works: "#a92a22",
  book: "#1b2534",
  spine: "#1b2534",
  pages: "#a8987a",
  white: "#a59f90",
  whiteEdge: "#a59f90",
  mat: "#3d6760",
};

type Cap = { k: "cap"; a: P3; b: P3; r: number; c: Paint; c2?: Paint; n?: P3; cull?: boolean; plain?: boolean };
type Ball = { k: "ball"; a: P3; r: number; c: Paint; n?: P3; cull?: boolean; plain?: boolean };
type Poly = { k: "poly"; p: P3[]; c: Paint; n?: P3; cull?: boolean };
type Shape = Cap | Ball | Poly;
// `side` places an item on one side of its group's split plane.
type Item = Shape & { side?: 1 | -1 };
type Group = { at: P3; items: Item[]; split?: { p: P3; n: P3 }; hand?: "L" | "R" };
export type Scene = { floor: Shape[]; shadows: Shape[]; groups: Group[] };

const cap = (a: P3, b: P3, r: number, c: Paint, more: Partial<Cap> = {}): Cap => ({ k: "cap", a, b, r, c, ...more });
const ball = (a: P3, r: number, c: Paint, more: Partial<Ball> = {}): Ball => ({ k: "ball", a, r, c, ...more });
const solo = (s: Shape): Group => ({ at: centre(s), items: [s] });

function centre(s: Shape): P3 {
  if (s.k === "cap") return lerp3(s.a, s.b, 0.5);
  if (s.k === "ball") return s.a;
  return mul3(s.p.reduce((m, q) => add3(m, q), [0, 0, 0] as P3), 1 / s.p.length);
}

// A box from its centre and half-axes: its six faces, each facing out.
function boxFaces(c: P3, u: P3, v: P3, w: P3, paints: { w: Paint; u: Paint; v: Paint; vBack: Paint }): Poly[] {
  const face = (axis: P3, sign: number, e1: P3, e2: P3, paint: Paint): Poly => {
    // Corners in order round the face, wound either way: culling uses `n`.
    const mid = add3(c, mul3(axis, sign));
    const p = [
      add3(add3(mid, e1), e2),
      add3(sub3(mid, e1), e2),
      sub3(sub3(mid, e1), e2),
      sub3(add3(mid, e1), e2),
    ];
    return { k: "poly", p, c: paint, n: norm3(mul3(axis, sign)), cull: true };
  };
  return [
    face(w, 1, u, v, paints.w),
    face(w, -1, u, v, paints.w),
    face(u, 1, v, w, paints.u),
    face(u, -1, v, w, paints.u),
    face(v, 1, u, w, paints.v),
    face(v, -1, u, w, paints.vBack),
  ];
}

// The hand: a palm with thickness, four fingers in two joints each, a thumb,
// nails and knuckles on the back, and creases on the palm.
function handItems(arm: Arm, side: "L" | "R"): { items: Item[]; palm: P3; outline: P3[] } {
  const f = norm3(arm.f);
  const n = norm3(sub3(arm.n, mul3(f, dot3(arm.n, f))));
  // Toward the thumb. With the palm down and the fingers pointing ahead, the
  // thumb is on the inside for both hands.
  const s = side === "R" ? cross3(f, n) : cross3(n, f);
  const W = arm.wr;
  const H = PALM_HALF;
  const at = (a: number, b: number, c = 0): P3 => add3(add3(add3(W, mul3(f, a)), mul3(s, b)), mul3(n, c));
  const items: Item[] = [];

  const rim: [number, number][] = [
    [0, 3.2],
    [4.4, 4.3],
    [9.1, 4.1],
    [9.6, 1.3],
    [9.6, -1.4],
    [9.0, -4.0],
    [4.4, -3.9],
    [0, -3.0],
  ];
  const palm = rim.map(([a, b]) => at(a, b, H));
  const back = rim.map(([a, b]) => at(a, b, -H));
  items.push({ k: "poly", p: palm, c: "palm", n, cull: true });
  items.push({ k: "poly", p: back, c: "back", n: mul3(n, -1), cull: true });
  // The palm's edges, so a hand seen side-on still has a body.
  for (let i = 0; i < rim.length; i++) {
    const j = (i + 1) % rim.length;
    const out = norm3(cross3(sub3(palm[j], palm[i]), n));
    const mid = lerp3(palm[i], palm[j], 0.5);
    const centreLine = at(4.8, 0.2, H);
    const outward = dot3(out, sub3(mid, centreLine)) > 0 ? out : mul3(out, -1);
    items.push({ k: "poly", p: [palm[i], palm[j], back[j], back[i]], c: "back", n: outward, cull: true });
  }
  // Creases on the palm: heart, head and life lines.
  const crease = (a: P3, b: P3) => items.push(cap(a, b, 0.24, "crease", { n, cull: true, plain: true }));
  crease(at(7.3, -3.7, H + 0.08), at(7.6, 1.9, H + 0.08));
  crease(at(5.9, 3.5, H + 0.08), at(5.3, -2.4, H + 0.08));
  crease(at(6.3, 3.9, H + 0.08), at(1.4, 1.6, H + 0.08));

  const bend = (d: P3, deg: number) => {
    const r = (deg * Math.PI) / 180;
    return norm3(add3(mul3(d, Math.cos(r)), mul3(n, -Math.sin(r))));
  };
  const nail = (tip: P3, dir: P3, r: number) => {
    const out = norm3(sub3(mul3(n, -1), mul3(dir, dot3(mul3(n, -1), dir))));
    const across = norm3(cross3(dir, out));
    const c = add3(mad(tip, dir, -0.9), mul3(out, r * 0.82));
    items.push({
      k: "poly",
      p: [mad(mad(c, dir, 0.7), across, 0.55), mad(mad(c, dir, 0.7), across, -0.55), mad(mad(c, dir, -0.8), across, -0.5), mad(mad(c, dir, -0.8), across, 0.5)],
      c: "nail",
      n: out,
      cull: true,
    });
  };

  const FINGERS = [
    { o: 3.0, l: 7.3, r: 0.98, a: 7 },
    { o: 1.0, l: 8.1, r: 1.02, a: 1.5 },
    { o: -1.05, l: 7.6, r: 0.98, a: -4 },
    { o: -3.0, l: 6.0, r: 0.88, a: -10 },
  ];
  for (const g of FINGERS) {
    const base = at(9.2, g.o);
    const a = (g.a * arm.spread * Math.PI) / 180;
    const d = norm3(add3(mul3(f, Math.cos(a)), mul3(s, Math.sin(a))));
    const d1 = bend(d, arm.curl * 55);
    const d2 = bend(d, arm.curl * 125);
    const j1 = mad(base, d1, g.l * 0.55);
    const tip = mad(j1, d2, g.l * 0.45);
    items.push(cap(base, j1, g.r, "palm", { c2: "back", n }));
    items.push(cap(j1, tip, g.r * 0.93, "palm", { c2: "back", n }));
    items.push(ball(at(9.0, g.o, -H + 0.2), 0.8, "knuckle", { n: mul3(n, -1), cull: true, plain: true }));
    nail(tip, d2, g.r * 0.93);
  }
  // The thumb comes off the side of the palm near the wrist.
  const tb = at(2.6, 3.0, -0.1);
  const t0 = norm3(add3(add3(mul3(f, 0.6), mul3(s, 0.78)), mul3(n, 0.12)));
  const t1 = norm3(add3(t0, mul3(f, 0.4 + arm.curl * 0.3)));
  const tj = mad(tb, t0, 4.9);
  const tt = mad(tj, t1, 3.6);
  items.push(cap(tb, tj, 1.3, "palm", { c2: "back", n }));
  items.push(cap(tj, tt, 1.12, "palm", { c2: "back", n }));
  nail(tt, t1, 1.12);

  return { items, palm: at(4.8, 0.2), outline: [...palm, ...back] };
}

function bookItems(b: Book): Poly[] {
  return boxFaces(b.c, b.u, b.v, b.w, { w: "book", u: "pages", v: "spine", vBack: "pages" });
}

// Scapula from its three corners, lying on the back.
function scapulaItem(p: P3[]): Item {
  return { k: "poly", p, c: "works", n: [0, 1, 0], cull: true };
}

// Everything in one frame: the floor (a mat), shadows on it, and the body,
// hands and books as groups to paint back to front.
export function sceneFor(model: SolidModel, f: SolidFrame): Scene {
  const headLift = model.headBook ? 3 : 0;
  const hip: P3 = [0, 9.5, 0];
  const lumbar: P3 = [12, 10.5, 0];
  const chest: P3 = [44, 11.5, 0];
  const neck: P3 = [57, 11.5 + headLift * 0.4, 0];
  const head: P3 = [68, 10 + headLift, 0];
  const groups: Group[] = [];
  const add = (s: Shape) => groups.push(solo(s));

  // Legs, long behind on the tops of the feet.
  for (const z of [-1, 1] as const) {
    const h: P3 = [0, 9.5, 8.5 * z];
    const knee: P3 = [-44, 6.8, 9.5 * z];
    const ankle: P3 = [-87, 4.6, 9 * z];
    const toe: P3 = [-101, 2.6, 9.5 * z];
    add(cap(h, knee, 7.6, "pants"));
    add(cap(knee, ankle, 5.4, "pants"));
    add(cap(ankle, toe, 3.4, "skin"));
  }
  add(cap([0, 9.5, -8.5], [0, 9.5, 8.5], 9.6, "pants"));
  add(cap(hip, lumbar, 11, "pants"));
  // Glutes, then the lats fanning from the waist up under the arms, so the
  // back has its V from above.
  add(cap([-4, 11.5, -6], [-4, 11.5, 6], 9, "pants"));
  for (const z of [-1, 1] as const) add(cap([18, 11, 7.5 * z], [44, 12.5, 12.5 * z], 9.4, "skin"));
  add(cap(lumbar, chest, 12.4, "skin"));
  add(cap(SHOULDER_AT(-1), SHOULDER_AT(1), 7.8, "skin"));
  add(cap(chest, [53, 11.5, 0], 11.2, "skin"));
  // The spine, a line down the middle of the back.
  add(cap([16, 21.7, 0], [52, 22.9, 0], 0.45, "line", { plain: true }));
  add(cap(neck, head, 5, "skin"));
  groups.push({ at: head, items: [ball(head, 10, "skin"), ball(add3(head, [0.5, 1.6, 0]), 9.3, "hair", { plain: true })] });
  groups.push(solo(scapulaItem(f.scapL)));
  groups.push(solo(scapulaItem(f.scapR)));

  const floor: Shape[] = [
    {
      k: "poly",
      p: [
        [-114, 0, -33],
        [112, 0, -33],
        [112, 0, 33],
        [-114, 0, 33],
      ],
      c: "mat",
    },
  ];
  if (model.headBook) {
    for (const q of boxFaces([69, 1.6, 0], [8.5, 0, 0], [0, 0, 11.5], [0, 1.6, 0], { w: "white", u: "whiteEdge", v: "whiteEdge", vBack: "whiteEdge" })) {
      add(q);
    }
  }

  const shadows: Shape[] = [];
  const flat = (q: P3): P3 => [q[0], 0.05, q[2]];
  for (const [arm, side, book] of [
    [f.L, "L", f.bookL],
    [f.R, "R", f.bookR],
  ] as const) {
    add(cap(arm.sh, arm.el, 5.1, "skin"));
    add(cap(arm.el, arm.wr, 4.2, "skin"));
    const along = norm3(sub3(arm.el, arm.wr));
    add(cap(mad(arm.wr, along, 2.2), mad(arm.wr, along, 4.6), 4.55, side === "L" ? "bandL" : "bandR"));
    const hand = handItems(arm, side);
    const g: Group = { at: hand.palm, items: hand.items.map((it) => ({ ...it, side: -1 as const })), hand: side };
    if (book) {
      g.items.push(...bookItems(book).map((it) => ({ ...it, side: 1 as const })));
      g.split = { p: mad(hand.palm, norm3(arm.n), PALM_HALF), n: norm3(arm.n) };
      shadows.push({ k: "poly", p: hull(bookCorners(book).map(flat)), c: "mat" });
    }
    groups.push(g);
    if (arm.el[1] > 6 || arm.wr[1] > 6) {
      shadows.push(cap(flat(arm.sh), flat(arm.el), 5.1, "mat"), cap(flat(arm.el), flat(arm.wr), 4.2, "mat"));
    }
    if (arm.wr[1] > 4.2 || !book) shadows.push({ k: "poly", p: hull(hand.outline.map(flat)), c: "mat" });
  }
  return { floor, shadows, groups };
}

function bookCorners(b: Book): P3[] {
  const out: P3[] = [];
  for (const a of [-1, 1]) for (const c of [-1, 1]) for (const d of [-1, 1]) out.push(add3(add3(add3(b.c, mul3(b.u, a)), mul3(b.v, c)), mul3(b.w, d)));
  return out;
}

// Convex hull of points on the floor (x, z), for shadows.
function hull(pts: P3[]): P3[] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[2] - b[2]);
  const crossZ = (o: P3, a: P3, b: P3) => (a[0] - o[0]) * (b[2] - o[2]) - (a[2] - o[2]) * (b[0] - o[0]);
  const lower: P3[] = [];
  for (const q of p) {
    while (lower.length >= 2 && crossZ(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: P3[] = [];
  for (const q of p.reverse()) {
    while (upper.length >= 2 && crossZ(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

// --- Between frames ------------------------------------------------------------

const lerpArm = (a: Arm, b: Arm, t: number): Arm => ({
  sh: lerp3(a.sh, b.sh, t),
  el: lerp3(a.el, b.el, t),
  wr: lerp3(a.wr, b.wr, t),
  f: norm3(lerp3(a.f, b.f, t)),
  n: norm3(lerp3(a.n, b.n, t)),
  curl: a.curl + (b.curl - a.curl) * t,
  spread: a.spread + (b.spread - a.spread) * t,
});
const lerpBook = (a: Book | undefined, b: Book | undefined, t: number): Book | undefined =>
  a && b ? { c: lerp3(a.c, b.c, t), u: lerp3(a.u, b.u, t), v: lerp3(a.v, b.v, t), w: lerp3(a.w, b.w, t) } : a;

export function frameAt(model: SolidModel, p: number): SolidFrame {
  const fr = model.frames;
  const at = Math.min(Math.max(p, 0), 1) * (fr.length - 1);
  const i = Math.min(Math.floor(at), fr.length - 2);
  const t = at - i;
  const a = fr[i];
  const b = fr[i + 1];
  return {
    s: a.s + (b.s - a.s) * t,
    L: lerpArm(a.L, b.L, t),
    R: lerpArm(a.R, b.R, t),
    bookL: lerpBook(a.bookL, b.bookL, t),
    bookR: lerpBook(a.bookR, b.bookR, t),
    scapL: a.scapL.map((q, k) => lerp3(q, b.scapL[k], t)),
    scapR: a.scapR.map((q, k) => lerp3(q, b.scapR[k], t)),
  };
}

// Phase of the motion (0..1 of the frames) at a time through one rep.
export function phaseAt(mode: SolidModel["mode"], u: number): number {
  if (mode === "loop") return u;
  return u < 0.5 ? u * 2 : 2 - u * 2;
}

// Which way a palm faces, in words, from the body's point of view.
export function palmWord(arm: Arm, side: "L" | "R"): string {
  const n = norm3(arm.n);
  const out = side === "R" ? n[2] : -n[2];
  const up = n[1] * 1.2;
  const cands: [number, string][] = [
    [up, "up"],
    [-up, "down"],
    [n[0], "toward the head"],
    [-n[0], "toward the feet"],
    [out, "out to the side"],
    [-out, "in toward the body"],
  ];
  cands.sort((a, b) => b[0] - a[0]);
  return cands[0][1];
}

// --- Painting ----------------------------------------------------------------------

export type View = { w: number; h: number; c: P3; scale: number; dist: number; cy: number; sy: number; cp: number; sp: number };

// A camera turned `yaw` about the vertical (0 looks at the person's right
// side; 90 looks up the body from the feet) and tipped `pitch` down from
// level, framing a ball of `radius` round `c`.
export function makeView(cam: Camera, c: P3, radius: number, w: number, h: number): View {
  const y = (cam.yaw * Math.PI) / 180;
  const p = (cam.pitch * Math.PI) / 180;
  return { w, h, c, scale: Math.min(w, h) / (2 * radius), dist: Math.max(radius * 5, 450), cy: Math.cos(y), sy: Math.sin(y), cp: Math.cos(p), sp: Math.sin(p) };
}

const turn = (v: View, d: P3): P3 => {
  const x1 = d[0] * v.cy + d[2] * v.sy;
  const z1 = -d[0] * v.sy + d[2] * v.cy;
  return [x1, d[1] * v.cp - z1 * v.sp, d[1] * v.sp + z1 * v.cp];
};
const toCam = (v: View, q: P3): P3 => turn(v, sub3(q, v.c));
const facing = (v: View, at: P3, n: P3) => {
  const q = toCam(v, at);
  const d = turn(v, n);
  return d[0] * -q[0] + d[1] * -q[1] + d[2] * (v.dist - q[2]) > 0;
};
// Camera-space point → screen x, y, size factor, and depth (larger is nearer).
function screen(v: View, q: P3): [number, number, number, number] {
  const c = toCam(v, q);
  const k = v.dist / (v.dist - c[2]);
  return [v.w / 2 + c[0] * k * v.scale, v.h / 2 - c[1] * k * v.scale, k * v.scale, c[2]];
}

export type XY = [number, number];
export type Op =
  | { t: "cap"; a: XY; b: XY; w: number; fill: string; edge: string | null }
  | { t: "dot"; c: XY; r: number; fill: string; edge: string | null }
  | { t: "poly"; p: XY[]; fill: string; edge: string | null };

function shapeOp(v: View, s: Shape): Op | null {
  if (s.k === "cap") {
    if (s.n && s.cull && !facing(v, lerp3(s.a, s.b, 0.5), s.n)) return null;
    const fill = s.n && s.c2 && !facing(v, lerp3(s.a, s.b, 0.5), s.n) ? s.c2 : s.c;
    const a = screen(v, s.a);
    const b = screen(v, s.b);
    return { t: "cap", a: [a[0], a[1]], b: [b[0], b[1]], w: s.r * (a[2] + b[2]), fill: PAINT[fill], edge: s.plain ? null : (EDGE[fill] ?? OUTLINE) };
  }
  if (s.k === "ball") {
    if (s.n && s.cull && !facing(v, s.a, s.n)) return null;
    const a = screen(v, s.a);
    return { t: "dot", c: [a[0], a[1]], r: s.r * a[2], fill: PAINT[s.c], edge: s.plain ? null : (EDGE[s.c] ?? OUTLINE) };
  }
  if (s.n && s.cull && !facing(v, centre(s), s.n)) return null;
  return { t: "poly", p: s.p.map((q) => screen(v, q)).map(([x, y]) => [x, y] as XY), fill: PAINT[s.c], edge: EDGE[s.c] ?? OUTLINE };
}

const depth = (v: View, s: Shape) => toCam(v, centre(s))[2];

// The whole frame as painting operations, back to front: the floor, then
// shadows (one flat colour, painted together so overlaps don't darken), then
// every group by depth. A hand and its book are one group, and which goes
// first depends on which side of the book the camera is.
export function paint(v: View, scene: Scene): { floor: Op[]; shadows: Op[]; body: Op[] } {
  const floor = scene.floor.map((s) => shapeOp(v, s)).filter((o): o is Op => o !== null);
  const shadows = scene.shadows.map((s) => shapeOp(v, s)).filter((o): o is Op => o !== null);
  const sorted = scene.groups.map((g) => ({ g, d: toCam(v, g.at)[2] })).sort((a, b) => a.d - b.d);
  const body: Op[] = [];
  for (const { g } of sorted) {
    let items = g.items.map((s) => ({ s, d: depth(v, s) }));
    items.sort((a, b) => a.d - b.d);
    if (g.split) {
      const camSide = facing(v, g.split.p, g.split.n) ? 1 : -1;
      items = [...items.filter((x) => (x.s.side ?? -1) !== camSide), ...items.filter((x) => (x.s.side ?? -1) === camSide)];
    }
    for (const { s } of items) {
      const op = shapeOp(v, s);
      if (op) body.push(op);
    }
  }
  return { floor, shadows, body };
}

// Every point the body and its props reach in a frame, for framing the view.
export function scenePoints(scene: Scene, only?: "L" | "R"): P3[] {
  const out: P3[] = [];
  for (const g of scene.groups) {
    if (only && g.hand !== only) continue;
    for (const s of g.items) {
      if (s.k === "poly") out.push(...s.p);
      else if (s.k === "cap") out.push(s.a, s.b);
      else out.push(s.a);
    }
  }
  return out;
}

export function handCentre(scene: Scene, side: "L" | "R"): P3 | null {
  return scene.groups.find((g) => g.hand === side)?.at ?? null;
}

// --- The animated SVG ------------------------------------------------------------

const f1 = (n: number) => {
  const s = (Math.round(n * 10) / 10).toFixed(1);
  const t = s.endsWith(".0") ? s.slice(0, -2) : s;
  return t === "-0" ? "0" : t;
};

function opSvg(o: Op, cls: (fill: string) => string): string {
  if (o.t === "cap") {
    const d = `M${f1(o.a[0])} ${f1(o.a[1])}L${f1(o.b[0])} ${f1(o.b[1])}`;
    const fill = `<path class="${cls(o.fill)}" stroke-width="${f1(o.w)}" d="${d}"/>`;
    return o.edge ? `<path class="${cls(o.edge)}" stroke-width="${f1(o.w + 0.9)}" d="${d}"/>${fill}` : fill;
  }
  if (o.t === "dot") {
    const c = `cx="${f1(o.c[0])}" cy="${f1(o.c[1])}"`;
    return o.edge
      ? `<circle class="f${cls(o.edge)}" ${c} r="${f1(o.r + 0.45)}"/><circle class="f${cls(o.fill)}" ${c} r="${f1(o.r)}"/>`
      : `<circle class="f${cls(o.fill)}" ${c} r="${f1(o.r)}"/>`;
  }
  const d = `M${o.p.map(([x, y]) => `${f1(x)} ${f1(y)}`).join("L")}Z`;
  return `<path class="f${cls(o.fill)}${o.edge ? ` s${cls(o.edge)}` : ""}" d="${d}"/>`;
}

// A flip-book: every frame painted from the same fixed camera, each shown in
// turn. Painting each frame whole (rather than moving parts about) keeps the
// back-to-front order right as hands pass over the body and books turn.
export function solidSvg(
  model: SolidModel,
  cam: Camera,
  o: { name: string; freezeAt?: number; still?: number },
): string {
  const SIZE = 300;
  // Frame the whole movement once, from this camera.
  const frames = model.frames;
  const probe = makeView(cam, [0, 0, 0], 120, SIZE, SIZE);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const fr of frames) {
    // The upper body: the legs run off the bottom, as in the reel, so the
    // hands get the room.
    for (const q of scenePoints(sceneFor(model, fr)).filter((q) => q[0] > -8)) {
      const [x, y] = screen(probe, q);
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  }
  const pad = 14;
  const side = Math.max(x1 - x0, y1 - y0) + pad * 2;
  const vx = (x0 + x1) / 2 - side / 2;
  const vy = (y0 + y1) / 2 - side / 2;

  // Colours as classes: "s" strokes (capsules), "f" fills.
  const palette = new Map<string, string>();
  const cls = (c: string) => {
    let k = palette.get(c);
    if (!k) {
      k = `c${palette.size}`;
      palette.set(c, k);
    }
    return k;
  };
  const paintFrame = (fr: SolidFrame) => {
    const p = paint(probe, sceneFor(model, fr));
    const sh = p.shadows.map((op) => opSvg({ ...op, edge: null, fill: "#000000" }, cls)).join("");
    return `${p.floor.map((op) => opSvg(op, cls)).join("")}<g opacity=".14">${sh}</g>${p.body.map((op) => opSvg(op, cls)).join("")}`;
  };

  const still = o.freezeAt ?? o.still ?? 0;
  let body: string;
  let style = "";
  if (o.freezeAt !== undefined) {
    body = paintFrame(frameAt(model, still));
  } else {
    // The order frames are shown in: there and back for "alternate".
    const order = frames.map((_, i) => i);
    if (model.mode === "alternate") for (let i = frames.length - 2; i >= 1; i--) order.push(i);
    const n = order.length;
    const dur = model.seconds;
    const defs = frames.map((fr, i) => `<g id="f${i}">${paintFrame(fr)}</g>`).join("");
    const stillIndex = Math.round(still * (frames.length - 1));
    const uses = order
      .map((i, k) => `<use href="#f${i}" class="fb${i === stillIndex && k < frames.length ? " st" : ""}" style="animation-delay:${Math.round(((k - n) / n) * dur * 1000) / 1000}s"/>`)
      .join("");
    body = `<defs>${defs}</defs>${uses}`;
    const pct = Math.round((100 / n) * 1000) / 1000;
    style =
      `.fb{visibility:hidden;animation:fb ${dur}s step-end infinite}` +
      `@keyframes fb{0%{visibility:visible}${pct}%{visibility:hidden}100%{visibility:hidden}}` +
      `@media (prefers-reduced-motion:reduce){.fb{animation:none}.st{visibility:visible}}`;
  }
  const colours = [...palette].map(([c, k]) => `.s${k}{stroke:${c}}.f${k}{fill:${c}}path.${k}{fill:none;stroke:${c};stroke-linecap:round}`).join("");
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f1(vx)} ${f1(vy)} ${f1(side)} ${f1(side)}" role="img" aria-label="${o.name.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}">`,
    `<style>path{stroke-linejoin:round}[class*=" s"]{stroke-width:.5}${colours}${style}</style>`,
    `<rect x="${f1(vx)}" y="${f1(vy)}" width="${f1(side)}" height="${f1(side)}" fill="#dfe4e2"/>`,
    body,
    `</svg>`,
  ].join("");
}

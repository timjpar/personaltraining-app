// Rows, pull-ups, pulldowns, and the arm work.

import {
  barbellFar,
  barbellNear,
  box,
  cable,
  cableBarEnd,
  cableTower,
  dumbbellEnd,
  dumbbellFromAbove,
  dumbbellShadowFromAbove,
  dumbbellSide,
  flatBench,
  matFromAbove,
  lightBarFar,
  lightBarNear,
  pullUpBar,
  pullUpBarAcross,
  pulldownBar,
  ring,
  seat,
  strap,
} from "./equipment";
import {
  add,
  at,
  base,
  dirAngle,
  frontJoints,
  gripArm,
  grips,
  hold,
  ik2,
  joints,
  kf,
  kfv,
  negative,
  LEN,
  lerp,
  lerpV,
  limb,
  line,
  mirror,
  onTrunk,
  palms,
  plant,
  plantLeg,
  rot,
  seated,
  shoulders,
  stand,
  STAND,
  sub,
  supine,
  turned,
  v,
  type Pose,
  type PropState,
  type Spec,
  type V,
} from "./kit";
import type { Prop } from "./render";
import { smooth } from "./rig";

const barbell = (): Prop[] => [
  { id: "bar", draw: barbellFar(), layer: "back" },
  { id: "bar", draw: barbellNear(), layer: "front" },
];
const lightBar = (): Prop[] => [
  { id: "bar", draw: lightBarFar(), layer: "back" },
  { id: "bar", draw: lightBarNear(), layer: "front" },
];

// --- Rows ------------------------------------------------------------------------

function barbellRow(o: { name: string; aka?: string[]; torso: number; fromFloor?: boolean; primary: Spec["primary"]; secondary?: Spec["secondary"] }): Spec {
  return {
    name: o.name,
    aka: o.aka,
    mode: "alternate",
    seconds: 2.6,
    hands: { N: "fist" },
    primary: o.primary,
    secondary: o.secondary,
    still: 0.85,
    props: barbell(),
    motion: (p) => {
      const probe = (pose: Pose) => shoulders(pose).N;
      let pose = stand(o.fromFloor ? -78 : -86, { torso: o.torso, pelvis: o.torso * 0.85, head: o.torso * 0.6 }, { probe, over: 14 });
      const s = shoulders(pose).N;
      const low = o.fromFloor ? v(s.x, -22) : add(s, v(0, 58));
      const high = onTrunk(pose, v(19, -12));
      const bar = v(lerp(low.x, high.x, p), lerp(low.y, high.y, p));
      pose = hold(pose, "side", bar, undefined, -1);
      return { pose, props: { bar: at(bar) } };
    },
  };
}

const dumbbellRow: Spec = {
  name: "Dumbbell Row",
  aka: ["Single-Arm Dumbbell Row"],
  mode: "alternate",
  seconds: 2.6,
  hands: { N: "fist", F: "palm" },
  primary: ["lats", "upper_back"],
  secondary: ["biceps", "delts_rear"],
  still: 0.9,
  scene: [{ draw: flatBench(-26, 54, -44), layer: "back" }],
  props: [{ id: "db", draw: dumbbellEnd(6.5), layer: "front" }],
  motion: (p) => {
    const hip = v(-8, -94);
    const torso = -84;
    let pose = base(hip, { torso, pelvis: -80, head: -72 });
    pose = { ...pose, legF: { ...plantLeg(hip, v(-50, -52), -180, 1) } };
    pose = { ...pose, legN: plantLeg(hip, v(-30, -8), 0, 1) };
    const s = shoulders(pose).N;
    const hang = add(s, v(1, 58));
    const top = onTrunk(pose, v(17, -6));
    const g = v(lerp(hang.x, top.x, p), lerp(hang.y, top.y, p));
    const near = hold(pose, "side", g, undefined, -1).armN;
    const far = palms(pose, "side", v(s.x + 2, -44)).armF;
    pose = { ...pose, armN: near, armF: far };
    return { pose, props: { db: at(g) } };
  },
};

const chestSupportedRow: Spec = {
  name: "Chest-Supported Row",
  mode: "alternate",
  seconds: 2.6,
  hands: { N: "fist" },
  primary: ["upper_back", "lats"],
  secondary: ["delts_rear", "biceps"],
  still: 0.9,
  props: [
    { id: "pad", draw: { svg: `<rect class="pad" x="-4" y="-44" width="8" height="84" rx="3.5"/><rect class="frame" x="-1.5" y="38" width="3" height="40"/>`, box: [-4, -44, 4, 78] }, layer: "back" },
    { id: "dbF", draw: dumbbellEnd(6.5), layer: "back" },
    { id: "dbN", draw: dumbbellEnd(6.5), layer: "front" },
  ],
  motion: (p) => {
    const torso = -52;
    let pose = base(v(-14, -88), { torso, pelvis: -40, head: -40 });
    pose = plant(pose, "side", v(-36, -8));
    const s = shoulders(pose).N;
    const hang = add(s, v(0, 58));
    const top = onTrunk(pose, v(20, -10));
    const g = v(lerp(hang.x, top.x, p), lerp(hang.y, top.y, p));
    pose = hold(pose, "side", g, undefined, -1);
    const gr = grips(pose);
    return {
      pose,
      props: { pad: turned(onTrunk(pose, v(19, -22)), torso), dbN: at(gr.N), dbF: at(add(gr.F, v(-2.2, -1))) },
    };
  },
};

const LOW_PULLEY = v(96, -30);
const seatedCableRow: Spec = {
  name: "Seated Cable Row",
  mode: "alternate",
  seconds: 2.8,
  hands: { N: "fist" },
  primary: ["upper_back", "lats"],
  secondary: ["biceps", "delts_rear", "lower_back"],
  still: 1,
  scene: [
    { draw: cableTower(LOW_PULLEY.x + 4, LOW_PULLEY), layer: "back" },
    { draw: box(-24, 18, -30, "pad"), layer: "back" },
    { draw: { svg: `<path class="frame" d="M66 -4L76 -40L80 -40L72 -4Z"/>`, box: [66, -40, 80, -4] }, layer: "back" },
  ],
  props: [
    { id: "c", draw: cable(), layer: "back" },
    { id: "h", draw: cableBarEnd(), layer: "front" },
  ],
  motion: (p) => {
    const torso = lerp(-18, 6, p);
    let pose = base(v(0, -42), { torso, pelvis: torso * 0.6, head: torso * 0.5 });
    pose = plant(pose, "side", v(70, -22), v(70, -22), { N: 60, F: 60 });
    const s = shoulders(pose).N;
    const reach = add(s, v(56, 10));
    const pulled = onTrunk(pose, v(20, -12));
    const g = v(lerp(reach.x, pulled.x, p), lerp(reach.y, pulled.y, p));
    pose = hold(pose, "side", g, undefined, -1);
    return { pose, props: { c: line(LOW_PULLEY, g), h: at(g) } };
  },
};

// Body straight from the heels, hanging under a bar or rings at `anchor`:
// solve the tilt that puts the shoulders `reach` from the hands.
function underBar(heel: V, grip: V, reach: number): Pose {
  let lo = 0;
  let hi = 80;
  const at1 = (t: number) => {
    const body = 90 - t;
    const hip = sub(heel, rot(v(0, 87), body));
    return { ...base(hip, { torso: body, pelvis: body, head: body + 4 }), legN: limb(body), legF: limb(body) };
  };
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    const s = shoulders(at1(mid)).N;
    if (Math.hypot(s.x - grip.x, s.y - grip.y) > reach) lo = mid;
    else hi = mid;
  }
  return at1((lo + hi) / 2);
}

function invertedRow(o: { name: string; rings?: boolean; primary: Spec["primary"]; secondary?: Spec["secondary"] }): Spec {
  const grip = o.rings ? v(-40, -112) : v(-44, -92);
  return {
    name: o.name,
    mode: "alternate",
    seconds: 2.6,
    hands: { N: "fist" },
    primary: o.primary,
    secondary: o.secondary,
    still: 0.9,
    scene: o.rings
      ? []
      : [{ draw: { svg: `<rect class="frame" x="-50" y="-170" width="5" height="170"/><circle class="steel" cx="${grip.x}" cy="${grip.y}" r="2.4"/>`, box: [-50, -170, -40, 0] }, layer: "back" }],
    props: o.rings
      ? [
          { id: "sN", draw: strap(), layer: "back" },
          { id: "rN", draw: ring(), layer: "front" },
        ]
      : [],
    motion: (p) => {
      const heel = v(62, -8);
      let pose = underBar(heel, grip, lerp(61, 16, p));
      pose = hold(pose, "side", grip, undefined, -1);
      const props: Record<string, PropState> = {};
      if (o.rings) {
        props.rN = at(grip);
        props.sN = line(v(grip.x, -250), grip);
      }
      return { pose, props };
    },
  };
}

// One ring in the far hand, a dumbbell in the near one: the far arm rows the
// body up to the ring while the near arm presses the dumbbell away from the
// chest, so the pull and the push finish together (judo / thrower push-pull).
const RING_PRESS_GRIP = v(-40, -112);
const ringRowPress: Spec = {
  name: "Single-Arm Ring Row with Dumbbell Press",
  aka: ["Ring Row Press", "Push-Pull Ring Row", "One-Arm Ring Row and Press"],
  mode: "alternate",
  seconds: 2.8,
  hands: { N: "fist" },
  primary: ["upper_back", "lats", "chest"],
  secondary: ["biceps", "triceps", "delts_front", "obliques", "abs"],
  still: 0.9,
  props: [
    { id: "sF", draw: strap(), layer: "back" },
    { id: "rF", draw: ring(), layer: "back" },
    { id: "db", draw: dumbbellEnd(8), layer: "front" },
  ],
  motion: (p) => {
    const grip = RING_PRESS_GRIP;
    let pose = underBar(v(62, -8), grip, lerp(61, 22, p));
    pose = hold(pose, "side", grip, undefined, -1);
    // Dumbbell from the chest to arm's length, square to the trunk.
    const s = shoulders(pose).N;
    const chest = onTrunk(pose, v(20.5, -28));
    const top = add(s, rot(v(1.5, -59.5), pose.torso - 88));
    const d = lerpV(chest, top, p);
    pose = { ...pose, armN: gripArm(s, d, -1) };
    return {
      pose,
      props: { rF: at(grip), sF: line(v(grip.x, -250), grip), db: at(grips(pose).N) },
    };
  },
};

// --- Vertical pulls -------------------------------------------------------------

const ACROSS = -238;

function pullUpBack(o: {
  name: string;
  aka?: string[];
  gripX?: number;
  plate?: boolean;
  // Knees bent and ankles crossed behind, as most people hang on a low bar.
  crossed?: boolean;
  primary: Spec["primary"];
  secondary?: Spec["secondary"];
}): Spec {
  const gx = o.gripX ?? 31;
  return {
    name: o.name,
    aka: o.aka,
    view: "back",
    mode: "alternate",
    seconds: 3,
    hands: { N: "fist" },
    primary: o.primary,
    secondary: o.secondary,
    still: 0.7,
    scene: [{ draw: pullUpBarAcross(ACROSS, Math.max(48, gx + 12)), layer: "back" }],
    props: o.plate
      ? [
          { id: "chain", draw: { svg: `<path d="M-6 0L0 22L6 0" fill="none" stroke="#5b6461" stroke-width="1"/><rect class="iron" x="-14" y="20" width="28" height="9" rx="2"/>`, box: [-14, 0, 14, 29] }, layer: "front" },
        ]
      : [],
    motion: (p) => {
      const hangY = ACROSS + Math.sqrt(61.6 ** 2 - (gx - 19) ** 2) - 0.2;
      const shoulderY = lerp(hangY, ACROSS + 9, p);
      const shrug = lerp(4, -2.5, p);
      const lumbar = v(0, shoulderY + 38 + shrug);
      const hip = v(0, lumbar.y + 11);
      const { upper, lower } = ik2(v(19, shoulderY), v(gx, ACROSS), LEN.upperArm, LEN.forearm + LEN.grip, -1);
      const arm = { upper, lower, end: lower };
      const leg = { upper: lerp(1, 3, p), lower: lerp(-1, -3, p), end: 0 };
      // Crossed: the shins point back at the viewer, so they shorten, and
      // they angle in until the ankles cross.
      const legN = o.crossed ? { upper: lerp(3, 5, p), lower: -16, end: -16, kl: 0.62, ke: 0.7 } : leg;
      const legF = o.crossed ? { upper: lerp(-3, -5, p), lower: 20, end: 20, kl: 0.58, ke: 0.7 } : mirror(leg);
      const pose: Pose = { ...STAND, hip, shrug, armN: arm, armF: mirror(arm), legN, legF };
      const props: Record<string, PropState> = {};
      if (o.plate) props.chain = at(add(hip, v(0, 6)));
      return { pose, props };
    },
  };
}

// Hang to rear support, from the reel DZK0jZqIymN (no settled name for it):
// from a wide dead hang, pitch the chest forward under the bar and press the
// bar down behind the body with straight arms, the arms swinging out through
// a T, until it sits behind the hips in rear support, the start of a Korean
// dip. Seen from behind, as in the reel. The bar passes in front of the back,
// so it is drawn over the trunk and under the arms; the forward pitch shows as
// the trunk shortening (bow). The arms stay straight: when the bar is level
// with the shoulders they reach back towards the viewer, which shows as the
// arm shortening, not as a bent elbow.
const REAR_GRIP = 50;
const hangToRearSupport: Spec = {
  name: "Hang to Rear Support",
  aka: ["Pull to Rear Support", "Behind-the-Bar Muscle-Up"],
  view: "back",
  mode: "alternate",
  seconds: 4.4,
  samples: 40,
  hands: { N: "fist" },
  primary: ["lats", "triceps"],
  secondary: ["delts_rear", "upper_back", "abs", "forearms"],
  still: 0.6,
  scene: [{ draw: pullUpBarAcross(ACROSS, 62), layer: "mid" }],
  motion: (p) => {
    const reach = LEN.upperArm + LEN.forearm + LEN.grip;
    const dx = REAR_GRIP - 19;
    const hangY = ACROSS + Math.sqrt(reach ** 2 - dx ** 2) - 0.3;
    const sy = kf(p, [[0, hangY], [0.25, hangY - 4], [0.55, ACROSS + 2], [0.78, ACROSS - 26], [1, ACROSS - 50]]);
    const bow = kf(p, [[0, 0], [0.25, 36], [0.55, 50], [0.78, 34], [1, 12]]);
    const shrug = kf(p, [[0, 4], [0.3, 1], [1, -3]]);
    const kt = Math.cos((bow * Math.PI) / 180);
    const lumbar = v(0, sy + (38 + shrug) * kt);
    const hip = v(0, lumbar.y + 11 * kt);
    // The legs trail back towards the viewer through the pitch, knees bent.
    const kThigh = kf(p, [[0, 1], [0.3, 0.8], [0.6, 0.7], [1, 0.92]]);
    const kShin = kf(p, [[0, 1], [0.3, 0.7], [0.6, 0.6], [1, 0.7]]);
    const leg = { upper: 3, lower: kf(p, [[0, 4], [0.5, -6], [1, -8]]), end: -8, ku: kThigh, kl: kShin, ke: 0.8 };
    let pose: Pose = { ...STAND, hip, shrug, bow, legN: leg, legF: mirror(leg) };
    const s = shoulders(pose, "back").N;
    const d = sub(v(REAR_GRIP, ACROSS), s);
    const ang = dirAngle(d);
    const k = Math.min(1, (Math.hypot(d.x, d.y) - LEN.grip) / (LEN.upperArm + LEN.forearm));
    const arm = { upper: ang, lower: ang, end: ang, ku: k, kl: k };
    pose = { ...pose, armN: arm, armF: mirror(arm) };
    return { pose };
  },
};

// Side-on pull-up for the grips that pull in the plane: chin-up and neutral.
const SIDE_BAR = v(6, -236);
function pullUpSide(o: {
  name: string;
  aka?: string[];
  // Pulled past the chin until the chest meets the bar, leaning back.
  chest?: boolean;
  // Pulled fast enough that the body keeps rising after the arms finish.
  explosive?: boolean;
  primary: Spec["primary"];
  secondary?: Spec["secondary"];
}): Spec {
  const high = o.chest || o.explosive;
  return {
    name: o.name,
    aka: o.aka,
    mode: "alternate",
    seconds: o.explosive ? 1.8 : 3,
    hands: { N: "fist" },
    primary: o.primary,
    secondary: o.secondary,
    still: 0.75,
    scene: [{ draw: pullUpBar(SIDE_BAR), layer: "back" }],
    motion: (q) => {
      // Explosive: most of the height in the first half of the pull.
      const p = o.explosive ? Math.sin((q * Math.PI) / 2) : q;
      const torso = lerp(2, high ? 26 : 14, p);
      const shoulder = add(SIDE_BAR, v(lerp(-2, high ? -18 : -12, p), lerp(61.4, high ? 1 : 12, p)));
      const lumbar = sub(shoulder, rot(v(0, -41), torso));
      const hip = sub(lumbar, rot(v(0, -11), torso));
      let pose = base(hip, { torso, pelvis: torso, head: torso - 10 });
      pose = { ...pose, legN: limb(lerp(4, 16, p), lerp(-2, -30, p), -20), legF: limb(lerp(0, 10, p), lerp(-8, -36, p), -24) };
      pose = hold(pose, "side", SIDE_BAR, undefined, 1);
      return { pose };
    },
  };
}

// Side-on: pull high with the chest to the bar, roll the shoulders over it,
// and press to straight arms on top. The elbows flip from behind the bar to
// above it in the transition, as they do on a real one.
const muscleUp: Spec = {
  name: "Muscle-Up",
  aka: ["Bar Muscle-Up"],
  mode: "alternate",
  seconds: 3.4,
  hands: { N: "fist" },
  primary: ["lats", "chest", "triceps"],
  secondary: ["biceps", "upper_back", "abs", "delts_front"],
  still: 1,
  // In front and without the post: once the body is over the bar, the bar at
  // the hips is the whole point, and a post would run up through the trunk.
  scene: [{ draw: { svg: `<circle class="steel" cx="${SIDE_BAR.x}" cy="${SIDE_BAR.y}" r="2.8"/>`, box: [SIDE_BAR.x - 3, SIDE_BAR.y - 3, SIDE_BAR.x + 3, SIDE_BAR.y + 3] }, layer: "front" }],
  motion: (p) => {
    const keys = (a: number, b: number, c: number, d: number, e: number): [number, number][] => [
      [0, a],
      [0.4, b],
      [0.55, c],
      [0.72, d],
      [1, e],
    ];
    const torso = kf(p, keys(2, 24, -30, -24, -8));
    const shoulder = add(SIDE_BAR, v(kf(p, keys(-2, -16, 2, 2, -1)), kf(p, keys(61.4, 4, -12, -32, -54))));
    const lumbar = sub(shoulder, rot(v(0, -41), torso));
    const hip = sub(lumbar, rot(v(0, -11), torso));
    let pose = base(hip, { torso, pelvis: torso, head: torso - 6 });
    const knee = kf(p, keys(-2, -24, -30, -10, 0));
    pose = { ...pose, legN: limb(kf(p, keys(4, 22, 30, 14, 10)), knee, knee + 20), legF: limb(kf(p, keys(0, 16, 24, 10, 6)), knee - 6, knee + 14) };
    pose = hold(pose, "side", SIDE_BAR, undefined, p < 0.5 ? 1 : -1);
    return { pose };
  },
};

// Muscle-down: start in support on top of the bar and lower all the way to
// a dead hang under control, with no jump up. It pauses at the bottom of the
// dip and again in the transition, where the elbows flip under the bar,
// because those are the two places people drop. The rise at the start of the
// loop is only the reset; the lowering is the rep.
const muscleDown: Spec = {
  ...muscleUp,
  name: "Muscle-Down",
  aka: ["Muscle Down", "Muscle-Up Lowering", "Controlled Muscle-Down"],
  mode: "loop",
  seconds: 9,
  samples: 60,
  primary: ["lats", "chest", "triceps"],
  secondary: ["biceps", "upper_back", "abs", "delts_front", "forearms"],
  still: 0.4,
  motion: (p) => {
    const ease = (t: number) => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, t)))) / 2;
    const span = (t: number, a: number, b: number) => (t - a) / (b - a);
    // Phases of the muscle-up: 1 is the support on top, 0.72 the bottom of
    // the dip, 0.55 the transition, 0 the dead hang.
    const phase =
      p < 0.08 ? ease(span(p, 0, 0.08))
      : p < 0.18 ? 1
      : p < 0.36 ? 1 - 0.28 * ease(span(p, 0.18, 0.36))
      : p < 0.44 ? 0.72
      : p < 0.56 ? 0.72 - 0.17 * ease(span(p, 0.44, 0.56))
      : p < 0.64 ? 0.55
      : p < 0.9 ? 0.55 * (1 - ease(span(p, 0.64, 0.9)))
      : 0;
    return muscleUp.motion(phase);
  },
};

// Side-on pullover, from the one-arm reel (DMD1DUDI4wk): from a nearly
// straight-arm hang, pike straight legs up to the bar, roll backwards until
// the hips reach the bar with the legs over it, then pivot on the hips until
// the trunk is upright in a support on top. Torso angles run
// past 180 on purpose: the body turns a full circle, and keeping the numbers
// continuous keeps the interpolation from spinning the wrong way.
function pullover(o: { name: string; aka?: string[]; oneArm?: boolean; primary: Spec["primary"]; secondary?: Spec["secondary"] }): Spec {
  const B = SIDE_BAR;
  return {
    name: o.name,
    aka: o.aka,
    mode: "alternate",
    seconds: 4,
    samples: 40,
    hands: o.oneArm ? { N: "fist", F: "hand" } : { N: "fist" },
    primary: o.primary,
    secondary: o.secondary,
    still: 1,
    scene: [{ draw: { svg: `<circle class="steel" cx="${B.x}" cy="${B.y}" r="2.8"/>`, box: [B.x - 3, B.y - 3, B.x + 3, B.y + 3] }, layer: "front" }],
    motion: (p) => {
      // The hips orbit the bar at this radius once they reach it.
      const R = 9;
      const pivot = (phi: number) => add(B, v(R * Math.cos((phi * Math.PI) / 180), -R * Math.sin((phi * Math.PI) / 180)));
      const torso = kf(p, [[0, 2], [0.15, 30], [0.28, 80], [0.42, 150], [0.55, 180], [0.78, 270], [1, 352]]);
      // Lift-off: the hanging arm stays nearly straight while straight legs
      // pike up to the bar, and only bends late to bring the hips in.
      const shoulderAt = (q: number) =>
        kfv(q, [[0, add(B, v(-2, 61.4))], [0.15, add(B, v(-4, 60))], [0.28, add(B, v(-10, 56))], [0.42, add(B, v(-24, 40))]]);
      const hipFrom = (q: number) => {
        const t = kf(q, [[0, 2], [0.15, 30], [0.28, 80], [0.42, 150]]);
        const lumbar = sub(shoulderAt(q), rot(v(0, -41), t));
        return sub(lumbar, rot(v(0, -11), t));
      };
      let hip: V;
      if (p <= 0.42) hip = hipFrom(p);
      else if (p < 0.55) hip = lerpV(hipFrom(0.42), pivot(0), smooth((p - 0.42) / 0.13));
      else {
        // Pivot: torso 180 → 360 carries the hips from the near side of the
        // bar, over the top, to the far side.
        hip = pivot(torso - 180);
        // Pressing out: the hips rise until the support arm is locked, the bar
        // at the top of the thighs.
        if (p > 0.8) hip = add(hip, v(0, -kf(p, [[0.8, 0], [1, 9]])));
      }
      let pose = base(hip, { torso, pelvis: torso, head: torso - kf(p, [[0, 6], [0.28, -10], [0.42, -20], [0.78, -20], [1, 10]]) });
      // Straight legs together the whole way: a pike, never a tuck.
      const flex = kf(p, [[0, 4], [0.15, 62], [0.28, 150], [0.42, 125], [0.55, 92], [0.78, 18], [1, 6]]);
      const knee = kf(p, [[0, 2], [0.28, 4], [0.55, 0], [1, 2]]);
      const thigh = torso + flex;
      pose = {
        ...pose,
        legN: limb(thigh, thigh - knee, thigh - knee + 24),
        legF: limb(thigh - 3, thigh - knee - 2, thigh - knee + 22),
      };
      // The grip turns over the bar as the body comes on top of it.
      pose = hold(pose, "side", B, undefined, p < 0.6 ? 1 : -1);
      if (o.oneArm) {
        // Flat stand-in for the free arm (the 3D view draws it properly): out
        // and up at lift-off, toward the floor while inverted, then across the
        // chest and up overhead at the finish.
        const a = kf(p, [[0, 14], [0.15, 100], [0.28, 60], [0.42, 10], [0.55, -10], [0.78, 20], [0.9, 110], [1, 160]]);
        const fore = kf(p, [[0, 14], [0.15, 170], [0.28, 90], [0.42, 10], [0.55, -10], [0.78, 20], [0.9, 190], [1, 165]]);
        pose = { ...pose, armF: limb(a, fore, fore) };
      }
      return { pose };
    },
  };
}
const barPullover = pullover({
  name: "Bar Pullover",
  aka: ["Pullover", "Hip Pullover", "Pull-Over"],
  primary: ["lats", "abs"],
  secondary: ["biceps", "hip_flexors", "forearms", "triceps"],
});
const oneArmPullover = pullover({
  name: "One-Arm Pullover",
  aka: ["One-Arm Bar Pullover", "Single-Arm Pullover", "One Arm Pull-Over"],
  oneArm: true,
  primary: ["lats", "abs", "obliques"],
  secondary: ["biceps", "forearms", "hip_flexors", "triceps"],
});

const latPulldown: Spec = {
  name: "Lat Pulldown",
  view: "back",
  mode: "alternate",
  seconds: 3,
  hands: { N: "fist" },
  primary: ["lats"],
  secondary: ["upper_back", "biceps", "delts_rear"],
  still: 0.85,
  scene: [
    { draw: { svg: `<rect class="frame" x="-4" y="-290" width="8" height="66"/><circle class="steel" cx="0" cy="-226" r="4"/><rect class="pad" x="-22" y="-60" width="44" height="7" rx="3"/>`, box: [-22, -290, 22, -53] }, layer: "back" },
    { draw: { svg: `<rect class="pad" x="-26" y="-100" width="52" height="7" rx="3.5"/>`, box: [-26, -100, 26, -93] }, layer: "back" },
  ],
  props: [
    { id: "c", draw: cable(), layer: "back" },
    { id: "bar", draw: pulldownBar(42), layer: "back" },
  ],
  motion: (p) => {
    let pose = base(v(0, -68));
    const thigh = { ...limb(178, 0, 0), ku: 0.32 };
    pose = { ...pose, legN: thigh, legF: mirror(thigh) };
    const s = shoulders(pose, "back");
    const barY = lerp(s.N.y - 58, s.N.y - 4, p);
    const gx = 33;
    const { upper, lower } = ik2(s.N, v(gx, barY), LEN.upperArm, LEN.forearm + LEN.grip, -1);
    const arm = { upper, lower, end: lower };
    pose = { ...pose, armN: arm, armF: mirror(arm) };
    return { pose, props: { bar: at(v(0, barY)), c: line(v(0, -226), v(0, barY)) } };
  },
};

// Behind-the-neck pulldown, from behind: a wider grip than the lat pulldown,
// trunk upright, and the bar comes down behind the head to the top of the
// traps instead of in front of the face to the chest. Seen from behind, the
// bar passes in front of the head, so it draws on top of the body.
const behindNeckPulldown: Spec = {
  name: "Behind-the-Neck Lat Pulldown",
  aka: [
    "Behind-the-Neck Pulldown",
    "Behind-the-Head Lat Pulldown",
    "Lat Pulldown Behind the Head",
    "Lat Pulldown Behind the Neck",
  ],
  view: "back",
  mode: "alternate",
  seconds: 3,
  hands: { N: "fist" },
  primary: ["lats", "upper_back"],
  secondary: ["delts_rear", "biceps", "traps"],
  still: 0.85,
  scene: latPulldown.scene,
  props: [
    { id: "c", draw: cable(), layer: "back" },
    { id: "bar", draw: pulldownBar(50), layer: "front" },
  ],
  motion: (p) => {
    let pose = base(v(0, -68));
    const thigh = { ...limb(178, 0, 0), ku: 0.32 };
    pose = { ...pose, legN: thigh, legF: mirror(thigh) };
    const s = shoulders(pose, "back");
    const barY = lerp(s.N.y - 60, s.N.y - 9, p);
    const gx = lerp(42, 40, p);
    const { upper, lower } = ik2(s.N, v(gx, barY), LEN.upperArm, LEN.forearm + LEN.grip, -1);
    const arm = { upper, lower, end: lower };
    pose = { ...pose, armN: arm, armF: mirror(arm) };
    return { pose, props: { bar: at(v(0, barY)), c: line(v(0, -226), v(0, barY)) } };
  },
};

const HIGH = v(70, -212);

const neutralPulldown: Spec = {
  name: "Neutral-Grip Pulldown",
  aka: ["Close-Grip Pulldown"],
  mode: "alternate",
  seconds: 3,
  hands: { N: "fist" },
  primary: ["lats"],
  secondary: ["biceps", "upper_back"],
  still: 0.85,
  scene: [
    { draw: cableTower(HIGH.x + 4, HIGH), layer: "back" },
    { draw: seat(-14, 22, -50), layer: "back" },
  ],
  props: [
    { id: "c", draw: cable(), layer: "back" },
    { id: "h", draw: cableBarEnd(), layer: "front" },
  ],
  motion: (p) => {
    let pose = seated(-50, 30, { torso: -8, head: -4 });
    const s = shoulders(pose).N;
    const top = add(s, v(14, -56));
    const chest = onTrunk(pose, v(22, -32));
    const g = v(lerp(top.x, chest.x, p), lerp(top.y, chest.y, p));
    pose = hold(pose, "side", g, undefined, -1);
    return { pose, props: { c: line(HIGH, g), h: at(g) } };
  },
};

const straightArmPulldown: Spec = {
  name: "Straight-Arm Pulldown",
  mode: "alternate",
  seconds: 2.8,
  hands: { N: "fist" },
  primary: ["lats"],
  secondary: ["triceps", "abs"],
  still: 1,
  scene: [{ draw: cableTower(HIGH.x + 4, HIGH), layer: "back" }],
  props: [
    { id: "c", draw: cable(), layer: "back" },
    { id: "h", draw: cableBarEnd(), layer: "front" },
  ],
  motion: (p) => {
    const probe = (pose: Pose) => shoulders(pose).N;
    let pose = stand(-92, { torso: -24, pelvis: -18, head: -12 }, { probe, over: 6, ankleN: v(-6, -8) });
    const a = lerp(146, 8, p);
    pose = { ...pose, armN: limb(a, a - 6, a - 6), armF: limb(a, a - 6, a - 6) };
    const g = grips(pose).N;
    return { pose, props: { c: line(HIGH, g), h: at(g) } };
  },
};

const dumbbellPullover: Spec = {
  name: "Dumbbell Pullover",
  mode: "alternate",
  seconds: 3.2,
  hands: { N: "fist" },
  primary: ["lats", "chest"],
  secondary: ["triceps", "abs"],
  still: 1,
  scene: [{ draw: flatBench(-108, 6, -44), layer: "back" }],
  props: [{ id: "db", draw: dumbbellSide(), layer: "front" }],
  motion: (p) => {
    let pose = supine(-44, 0, { torso: 88, pelvis: 90, head: 92 });
    pose = plant(pose, "side", v(46, -8));
    const a = lerp(178, 264, p);
    pose = { ...pose, armN: limb(a, a + 6, a + 6), armF: limb(a, a + 6, a + 6) };
    return { pose, props: { db: turned(grips(pose).N, a) } };
  },
};

// Face down on the floor with a dumbbell in each hand, seen from above with
// the head to the right: the arms reach out ahead in a Y, then pull the
// dumbbells back beside the shoulders with the elbows wide, like the top of a
// pull-up laid flat. The floor takes away the swing and the legs, so the
// shoulder blades have to start it: the shoulders drop away from the ears
// first, then the elbows pull. The dumbbells skim just off the floor through
// the middle of the pull. `alternate` works one arm at a time while the
// other waits with its dumbbell by the shoulder. From reel DdrWPKwMAH8.
const PP_HIP = v(-40, 0);
const PP_BODY = -90; // head to the right
// Light from the top left: a shadow falls this far per unit of height.
const PP_LIGHT = v(0.25, 0.4);
function pronePull(o: { name: string; aka?: string[]; alternate?: boolean }): Spec {
  // Near arm (bottom of the picture); the far arm is its reflection across the body.
  const deg = (x: number, y: number) => dirAngle(v(x, y));
  const reach = { upper: deg(0.93, 0.37), lower: deg(0.93, 0.37) };
  const pulled = { upper: deg(-0.12, 1), lower: deg(1, -0.1) };
  const armAt = (t: number, s: 1 | -1) => {
    // t: 0 reaching out ahead, 1 pulled in.
    const upper = lerp(reach.upper, pulled.upper, t);
    const lower = lerp(reach.lower, pulled.lower, smooth(t));
    return s === 1 ? limb(upper, lower, lower) : limb(180 - upper, 180 - lower, 180 - lower);
  };
  const props: Prop[] = ["N", "F"].flatMap((s) => [
    { id: `sh${s}`, draw: dumbbellShadowFromAbove(), layer: "back" as const },
    { id: `db${s}`, draw: dumbbellFromAbove(), layer: "back" as const },
  ]);
  return {
    name: o.name,
    aka: o.aka,
    view: "back",
    mode: "loop",
    seconds: o.alternate ? 4.4 : 2.8,
    samples: o.alternate ? 32 : 24,
    floor: false,
    backdrop: "#dfe4e2",
    hands: { N: "fist" },
    primary: ["lats", "upper_back"],
    secondary: ["traps", "delts_rear", "biceps"],
    still: 0,
    scene: [{ draw: matFromAbove(PP_HIP.x - 100, PP_HIP.y - 34, PP_HIP.x + 66, PP_HIP.y + 34), layer: "back" }],
    props,
    motion: (p) => {
      // Each stroke: reach out, pause, drop the shoulders, pull, pause.
      const stroke = (q: number) => kf(q, [[0, 1], [0.08, 1], [0.4, 0], [0.5, 0], [0.92, 1], [1, 1]]);
      let tN: number;
      let tF: number;
      let shrug: number;
      if (o.alternate) {
        const first = p < 0.5;
        const q = first ? p * 2 : p * 2 - 1;
        tN = first ? stroke(q) : 1;
        tF = first ? 1 : stroke(q);
        shrug = lerp(-2, 3, 1 - (first ? tN : tF));
      } else {
        // Both arms together, starting stretched out ahead.
        const q = (p + 0.5) % 1;
        tN = tF = stroke(q);
        // The shoulders leave the ears a beat before the elbows bend.
        shrug = kf(q, [[0, -3], [0.08, -3], [0.4, 4], [0.5, 4], [0.58, -3], [1, -3]]);
      }
      let pose = base(PP_HIP, { pelvis: PP_BODY, torso: PP_BODY, head: PP_BODY, shrug });
      pose = { ...pose, legN: limb(-87), legF: limb(-93), armN: armAt(tN, 1), armF: armAt(tF, -1) };
      const g = grips(pose, "back");
      // Off the floor through the middle of the pull, down at each end.
      const lift = (t: number) => 5 * Math.sin(Math.PI * t);
      const shadow = (q: V, up: number) => at(add(q, v(PP_LIGHT.x * up, PP_LIGHT.y * up + 2)));
      return {
        pose,
        props: {
          dbN: at(g.N),
          dbF: at(g.F),
          shN: shadow(g.N, lift(tN)),
          shF: shadow(g.F, lift(tF)),
        },
      };
    },
  };
}

const proneDumbbellPullUp = pronePull({
  name: "Prone Dumbbell Pull-Up",
  aka: ["Lying Dumbbell Pull-Up", "Floor Pull-Up", "Prone Floor Pull-Up", "Prone Pull-Up", "Dumbbell Floor Pull-Up"],
});
const alternatingProneDumbbellPullUp = pronePull({
  name: "Alternating Prone Dumbbell Pull-Up",
  aka: ["Single-Arm Prone Dumbbell Pull-Up", "One-Arm Prone Dumbbell Pull-Up", "Alternating Floor Pull-Up", "Alternating Lying Dumbbell Pull-Up"],
  alternate: true,
});

// --- Arms -------------------------------------------------------------------------

// Preacher curl, seated at the bench: the backs of the upper arms lie along a
// pad sloping down and away at about 45°, armpits over its top edge, so the
// upper arm stays put and only the forearm moves. The bar starts with the
// elbows nearly straight along the pad and curls until the forearms stand
// about upright; the pad takes the swing out of the top.
const PREACHER_UPPER = 42;
const preacherPose = (p: number): Pose => {
  const pose = seated(-50, 30, { torso: -12, pelvis: -8, head: -14 });
  const fore = PREACHER_UPPER + lerp(14, 128, p);
  const arm = limb(PREACHER_UPPER, fore, fore);
  return { ...pose, armN: arm, armF: { ...arm } };
};
const PREACHER_PAD = (() => {
  const j = joints(preacherPose(0));
  // The pad's top surface runs under the back of the upper arm, from just
  // below the armpit to past the elbow; its centre line sits under that.
  const under = rot(v(-10, 0), PREACHER_UPPER);
  return { top: add(add(j.shoulder, rot(v(0, 2), PREACHER_UPPER)), under), angle: PREACHER_UPPER };
})();
const preacherCurl: Spec = {
  name: "Preacher Curl",
  aka: [
    "Barbell Preacher Curl",
    "EZ-Bar Preacher Curl",
    "Preacher Bench Curl",
    "Scott Curl",
    "Preacher Curls",
  ],
  mode: "alternate",
  seconds: 2.8,
  hands: { N: "fist" },
  primary: ["biceps"],
  secondary: ["forearms"],
  still: 0.75,
  scene: [
    { draw: seat(-14, 14, -50), layer: "back" },
    {
      draw: (() => {
        // The upright from the floor to the underside of the pad.
        const foot = v(PREACHER_PAD.top.x + 10, 0);
        const head = add(PREACHER_PAD.top, rot(v(-5, 26), PREACHER_PAD.angle));
        return {
          svg: `<path class="frame" d="M${(foot.x - 2.5).toFixed(1)} 0L${(head.x - 2.5).toFixed(1)} ${head.y.toFixed(1)}L${(head.x + 2.5).toFixed(1)} ${head.y.toFixed(1)}L${(foot.x + 2.5).toFixed(1)} 0Z"/><rect class="frame" x="${(foot.x - 14).toFixed(1)}" y="-3" width="28" height="3" rx="1"/>`,
          box: [foot.x - 14, head.y, foot.x + 14, 0] as [number, number, number, number],
        };
      })(),
      layer: "back",
    },
  ],
  props: [
    // Between the trunk and the near arm, which lies on it.
    { id: "pad", draw: { svg: `<rect class="pad" x="-6" y="-2" width="12" height="42" rx="5"/>`, box: [-6, -2, 6, 40] }, layer: "mid" },
    ...lightBar(),
  ],
  motion: (p) => {
    const pose = preacherPose(p);
    const g = grips(pose);
    return { pose, props: { pad: turned(PREACHER_PAD.top, PREACHER_PAD.angle), bar: at(g.N) } };
  },
};

function curl(o: {
  name: string;
  aka?: string[];
  load: "barbell" | "dumbbells" | "hammer" | "cable";
  incline?: boolean;
  primary: Spec["primary"];
  secondary?: Spec["secondary"];
}): Spec {
  const pulley = v(44, -14);
  const props: Prop[] =
    o.load === "barbell"
      ? lightBar()
      : o.load === "dumbbells"
        ? [
            { id: "dbF", draw: dumbbellEnd(6), layer: "back" },
            { id: "dbN", draw: dumbbellEnd(6), layer: "front" },
          ]
        : o.load === "hammer"
          ? [
              { id: "dbF", draw: dumbbellSide(), layer: "back" },
              { id: "dbN", draw: dumbbellSide(), layer: "front" },
            ]
          : [
              { id: "c", draw: cable(), layer: "back" },
              { id: "bar", draw: cableBarEnd(), layer: "front" },
            ];
  return {
    name: o.name,
    aka: o.aka,
    mode: "alternate",
    seconds: 2.6,
    hands: { N: "fist" },
    primary: o.primary,
    secondary: o.secondary,
    still: 0.75,
    scene: [
      ...(o.load === "cable" ? [{ draw: cableTower(pulley.x + 4, pulley), layer: "back" as const }] : []),
      ...(o.incline ? [{ draw: seat(-30, 6, -50), layer: "back" as const }] : []),
    ],
    props: [
      ...(o.incline
        ? [{ id: "back", draw: { svg: `<rect class="pad" x="-4" y="-46" width="8" height="84" rx="3.5"/>`, box: [-4, -46, 4, 38] as [number, number, number, number] }, layer: "back" as const }]
        : []),
      ...props,
    ],
    motion: (p) => {
      let pose = o.incline
        ? seated(-50, 46, { torso: 40, pelvis: 30, head: 20 })
        : stand(-94.4, { torso: -2, head: 0 });
      const upper = o.incline ? lerp(0, -6, p) : lerp(-2, 10, p);
      const fore = upper + lerp(4, 142, p);
      const arm = limb(upper, fore, fore);
      pose = { ...pose, armN: arm, armF: { ...arm } };
      const g = grips(pose);
      const out: Record<string, PropState> = {};
      if (o.load === "barbell") out.bar = at(g.N);
      if (o.load === "dumbbells") {
        out.dbN = at(g.N);
        out.dbF = at(add(g.F, v(-2.2, -1)));
      }
      if (o.load === "hammer") {
        out.dbN = turned(g.N, fore);
        out.dbF = turned(add(g.F, v(-2.2, -1)), fore);
      }
      if (o.load === "cable") {
        out.c = line(pulley, g.N);
        out.bar = at(g.N);
      }
      if (o.incline) out.back = turned(onTrunk(pose, v(-19.5, -18)), pose.torso);
      return { pose, props: out };
    },
  };
}

// Back on an incline bench, dumbbells rising out in the scapular plane (about
// 30° in front of the sides) to a Y. From the side the arms swing toward the
// viewer, so they shorten as they rise; the top lands well past perpendicular
// to the reclined trunk.
const inclineYRaise: Spec = {
  name: "Incline Dumbbell Y Raise",
  aka: ["Incline Y Raise", "Seated Incline Y Raise"],
  mode: "alternate",
  seconds: 3,
  hands: { N: "fist" },
  primary: ["delts_side"],
  secondary: ["delts_front", "traps"],
  still: 0.85,
  scene: [{ draw: seat(-30, 6, -50), layer: "back" }],
  props: [
    { id: "back", draw: { svg: `<rect class="pad" x="-4" y="-46" width="8" height="84" rx="3.5"/>`, box: [-4, -46, 4, 38] }, layer: "back" },
    { id: "dbF", draw: dumbbellEnd(6.5), layer: "back" },
    { id: "dbN", draw: dumbbellEnd(6.5), layer: "front" },
  ],
  motion: (p) => {
    let pose = seated(-50, 46, { torso: 40, pelvis: 30, head: 20 });
    const upper = kf(p, [[0, 8], [0.5, 70], [1, 146]]);
    const ku = kf(p, [[0, 1], [0.5, 0.72], [1, 0.52]]);
    const arm = { ...limb(upper, upper - 6, upper - 6), ku, kl: ku };
    pose = { ...pose, armN: arm, armF: { ...arm } };
    const g = grips(pose);
    return {
      pose,
      props: {
        back: turned(onTrunk(pose, v(-19.5, -18)), pose.torso),
        dbN: at(g.N),
        dbF: at(add(g.F, v(-2.2, -1))),
      },
    };
  },
};

const skullcrusher: Spec = {
  name: "Dumbbell Skullcrusher",
  aka: ["Skullcrusher", "Barbell Lying Triceps Extension"],
  mode: "alternate",
  seconds: 2.8,
  hands: { N: "fist" },
  primary: ["triceps"],
  still: 1,
  scene: [{ draw: flatBench(-108, 6, -44), layer: "back" }],
  props: [
    { id: "dbF", draw: dumbbellEnd(6), layer: "back" },
    { id: "dbN", draw: dumbbellEnd(6), layer: "front" },
  ],
  motion: (p) => {
    let pose = supine(-44, 0, { torso: 88, pelvis: 90, head: 92 });
    pose = plant(pose, "side", v(46, -8));
    const fore = lerp(184, 262, p);
    const arm = limb(196, fore, fore);
    pose = { ...pose, armN: arm, armF: { ...arm } };
    const g = grips(pose);
    return { pose, props: { dbN: at(g.N), dbF: at(add(g.F, v(-2.2, -1))) } };
  },
};

const overheadTricepsExtension: Spec = {
  name: "Overhead Triceps Extension",
  mode: "alternate",
  seconds: 2.8,
  hands: { N: "fist" },
  primary: ["triceps"],
  secondary: ["abs"],
  still: 1,
  props: [{ id: "db", draw: dumbbellSide(), layer: "front" }],
  motion: (p) => {
    const pose0 = stand(-94.4, { torso: -2, head: 0 });
    const fore = lerp(186, 336, p);
    const arm = limb(172, fore, fore);
    const pose = { ...pose0, armN: arm, armF: { ...arm } };
    return { pose, props: { db: turned(grips(pose).N, fore + 90) } };
  },
};

// Facing away from a cable tower, the pulley about head height behind, a
// staggered stance and the trunk leaned well forward. The elbows stay up by
// the ears while the hands go from behind the head (long head on stretch) to
// straight out in line with the trunk.
const OH_TRI_PULLEY = v(-62, -150);
const cableOverheadTricepsExtension: Spec = {
  name: "Cable Overhead Triceps Extension",
  aka: ["Cable Overhead Extension", "Overhead Cable Triceps Extension", "Rope Overhead Triceps Extension"],
  mode: "alternate",
  seconds: 3,
  hands: { N: "fist" },
  primary: ["triceps"],
  secondary: ["abs", "lats"],
  still: 0,
  scene: [{ draw: cableTower(-74, OH_TRI_PULLEY), layer: "back" }],
  props: [
    { id: "cable", draw: cable(), layer: "back" },
    { id: "handle", draw: cableBarEnd(), layer: "front" },
  ],
  motion: (p) => {
    let pose = stand(-90, { torso: -34, pelvis: -24, head: -22 }, { ankleN: v(24, -8), ankleF: v(-26, -8), hipX: -2 });
    const upper = lerp(146, 154, p);
    const fore = lerp(150, 296, p);
    const arm = limb(upper, fore, fore);
    pose = { ...pose, armN: arm, armF: { ...arm } };
    const g = grips(pose).N;
    return { pose, props: { cable: line(OH_TRI_PULLEY, g), handle: at(g) } };
  },
};

const PUSHDOWN_PULLEY = v(36, -206);
const tricepsPushdown: Spec = {
  name: "Triceps Pushdown",
  aka: ["Cable Pushdown", "Rope Pushdown"],
  mode: "alternate",
  seconds: 2.6,
  hands: { N: "fist" },
  primary: ["triceps"],
  secondary: ["forearms"],
  still: 0.2,
  scene: [{ draw: cableTower(40, PUSHDOWN_PULLEY), layer: "back" }],
  props: [
    { id: "cable", draw: cable(), layer: "back" },
    { id: "handle", draw: cableBarEnd(), layer: "front" },
  ],
  motion: (p) => {
    let pose = stand(-93.4, { torso: -10, pelvis: -7, head: -4 }, { hipX: -3 });
    const fore = lerp(98, 4, p);
    const arm = limb(6, fore, fore);
    pose = { ...pose, armN: arm, armF: { ...arm } };
    const g = grips(pose).N;
    return { pose, props: { cable: line(PUSHDOWN_PULLEY, g), handle: at(g) } };
  },
};

// Forearms along the thighs, the hands hinging at the wrist over the knees.
// `palmUp` is the one-arm wrist curl from reel Dd6LG7mTsHN: the bell sits in
// the upturned palm, so it rides above the line of the hand, the hand drops
// toward the floor at the bottom and curls up past level at the top. The other
// forearm rests along its own thigh.
function wristWork(o: { name: string; aka?: string[]; band?: boolean; twist?: boolean; palmUp?: boolean; primary: Spec["primary"]; secondary?: Spec["secondary"] }): Spec {
  return {
    name: o.name,
    aka: o.aka,
    mode: "alternate",
    seconds: 2.2,
    hands: { N: "fist" },
    primary: o.primary,
    secondary: o.secondary,
    still: 1,
    scene: [{ draw: box(-24, 14, -50), layer: "back" }],
    props: o.band
      ? [{ id: "band", draw: { svg: `<path class="band" d="M0 0H1" style="vector-effect:non-scaling-stroke"/>`, box: [0, -1, 1, 1] }, layer: "front" }]
      : o.twist
        ? [{ id: "tool", draw: { svg: `<rect class="wood" x="-1.4" y="-2" width="2.8" height="24" rx="1"/><rect class="iron" x="-6" y="20" width="12" height="6" rx="1.5"/>`, box: [-6, -2, 6, 26] }, layer: "front" }]
        : [{ id: "db", draw: dumbbellEnd(5.5), layer: "front" }],
    motion: (p) => {
      let pose = seated(-50, 40, { torso: -26, pelvis: -10, head: -14 });
      const j = joints(pose);
      // Forearm resting along the top of the thigh, wrist just past the knee.
      const elbow = add(j.kneeN, v(-26, -9));
      const s = shoulders(pose).N;
      const up = ik2(s, elbow, LEN.upperArm, 0.01, -1);
      const hand = o.twist ? 90 : o.palmUp ? lerp(30, 140, p) : lerp(150, 50, p);
      pose = { ...pose, armN: limb(up.upper, 90, hand), armF: limb(up.upper, 90, o.palmUp ? 96 : hand) };
      const g = grips(pose).N;
      const props: Record<string, PropState> = {};
      if (o.palmUp) {
        // Square to the hand, on the palm side (toward the head when level).
        const a = (hand * Math.PI) / 180;
        props.db = at(add(g, v(Math.cos(a) * 2.6, -Math.sin(a) * 2.6)));
      } else if (o.band) props.band = line(v(j.ankleN.x + 6, -2), g);
      else if (o.twist) props.tool = { at: g, angle: 180, scaleX: 1 - 0.7 * p };
      else props.db = at(g);
      return { pose, props };
    },
  };
}

// Lateral Australian pull-up (reel DYdSfPhO1ol): one ring overhead, the body
// side-on to it and leaning away with the feet stacked out on the floor, the
// free hand on the hip. At the bottom the arm is long and the hips sag away
// from the ring, a stretch from the hip to the hand down the ring side; the
// pull drives the elbow down to the ribs and lifts the hips into a straight,
// side-plank line. Square-on, the ring on the left of the picture: with the
// trunk tipped that way the near arm is the top one.
const LAT_AUS_ANKLE = v(66, -8);
// Top: a straight line from the feet, the hand by the side of the head.
const LAT_AUS_TOP_TILT = 22;
// Bottom: hips sagged this far below the line.
const LAT_AUS_SAG = 20;

function latAusBody(legs: number, torso: number): Pose {
  const pose: Pose = {
    ...base(v(0, 0), { torso, pelvis: lerp(legs, torso, 0.5), head: torso - 8 }),
    legN: limb(legs - 2.5, legs - 2.5, legs + 80),
    legF: limb(legs + 2.5, legs + 2.5, legs + 80),
  };
  const j = frontJoints(pose);
  const feet = lerpV(j.ankleN, j.ankleF, 0.5);
  return { ...pose, hip: add(pose.hip, sub(LAT_AUS_ANKLE, feet)) };
}

function shouldersFront(pose: Pose) {
  const j = frontJoints(pose);
  return { N: j.shoulder, F: j.shoulderF };
}

// The ring hangs just above and outside the top shoulder at the top of the
// rep, the fist beside the head.
const LAT_AUS_RING = add(shouldersFront(latAusBody(LAT_AUS_TOP_TILT, LAT_AUS_TOP_TILT)).N, v(-2, -32));

// The bottom: the lean, with the hips sagged, at which the arm just reaches
// the ring straight.
const LAT_AUS_BOTTOM_TILT = (() => {
  const reach = LEN.upperArm + LEN.forearm + LEN.grip - 0.4;
  let lo = LAT_AUS_TOP_TILT;
  let hi = 80;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    const s = shouldersFront(latAusBody(mid + LAT_AUS_SAG / 2, mid - LAT_AUS_SAG / 2)).N;
    if (Math.hypot(LAT_AUS_RING.x - s.x, LAT_AUS_RING.y - s.y) < reach) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
})();

const lateralAustralianPullUp: Spec = {
  name: "Lateral Australian Pull-Up",
  aka: ["Lateral Ring Row", "Side-Lying Ring Pull-Up", "Lateral Inverted Row", "Single-Arm Lateral Ring Row"],
  view: "front",
  mode: "alternate",
  seconds: 3,
  hands: { N: "fist", F: "fist" },
  primary: ["lats", "obliques"],
  secondary: ["biceps", "upper_back", "delts_rear", "abs", "forearms"],
  still: 0.9,
  props: [
    { id: "sN", draw: strap(), layer: "back" },
    { id: "rN", draw: ring(), layer: "front" },
  ],
  motion: (p) => {
    const t = smooth(p);
    const tilt = lerp(LAT_AUS_BOTTOM_TILT, LAT_AUS_TOP_TILT, t);
    const sag = lerp(LAT_AUS_SAG, 0, t);
    let pose = latAusBody(tilt + sag / 2, tilt - sag / 2);
    const j = frontJoints(pose);
    const onHip = add(j.hipF, rot(v(-2, -9), pose.pelvis));
    pose = hold(pose, "front", LAT_AUS_RING, onHip, -1, -1);
    return { pose, props: { rN: at(LAT_AUS_RING), sN: line(v(LAT_AUS_RING.x, -250), LAT_AUS_RING) } };
  },
};

// Ring Y-pull (reel DfiL5UBuyAR): lean back under the rings with the heels
// planted, elbows bent and hands by the forehead, then pull the body up by
// driving the arms long overhead into a Y. Seen from the side the Y reads as
// arms straight overhead in line with the trunk. The rings swing on their
// straps through the rep (as in the reel), so the hands lead and the straps
// follow from a fixed anchor.
const Y_PULL_HEEL = v(40, -8);
const Y_PULL_ANCHOR = v(-62, -262);
function leanBack(t: number): Pose {
  const body = 90 - t;
  const hip = sub(Y_PULL_HEEL, rot(v(0, 87), body));
  return { ...base(hip, { torso: body, pelvis: body, head: body + 4 }), legN: limb(body), legF: limb(body) };
}
const ringYPull: Spec = {
  name: "Ring Y-Pull",
  aka: ["Ring Y Raise", "Ring Y", "TRX Y Pull", "TRX Y Raise", "Suspension Y Pull", "Y-Pull", "Ring Y Fly"],
  mode: "alternate",
  seconds: 2.8,
  hands: { N: "fist" },
  primary: ["delts_side", "delts_rear", "upper_back"],
  secondary: ["lats", "triceps", "abs", "glutes"],
  still: 0.9,
  props: [
    { id: "sN", draw: strap(), layer: "back" },
    { id: "rN", draw: ring(), layer: "front" },
  ],
  motion: (p) => {
    const t = smooth(p);
    let pose = leanBack(lerp(45, 70, t));
    const s = shoulders(pose).N;
    const up = rot(v(0, -1), pose.torso);
    const front = rot(v(0, -1), pose.torso - 90);
    // Bottom: hands just above and in front of the forehead, elbows bent.
    // Top: arm's length overhead, a touch in front of the trunk line.
    const bottom = add(add(s, v(up.x * 31, up.y * 31)), v(front.x * 13, front.y * 13));
    const reach = LEN.upperArm + LEN.forearm + LEN.grip - 1;
    const topDir = rot(v(0, -1), pose.torso - 8);
    const top = add(s, v(topDir.x * reach, topDir.y * reach));
    const g = lerpV(bottom, top, t);
    pose = hold(pose, "side", g, undefined, -1);
    const hand = grips(pose).N;
    return { pose, props: { rN: at(hand), sN: line(Y_PULL_ANCHOR, hand) } };
  },
};

export const PULL: Spec[] = [
  barbellRow({ name: "Barbell Row", aka: ["Bent-Over Row"], torso: -52, primary: ["lats", "upper_back"], secondary: ["biceps", "delts_rear", "lower_back"] }),
  barbellRow({ name: "Pendlay Row", torso: -82, fromFloor: true, primary: ["upper_back", "lats"], secondary: ["biceps", "delts_rear", "lower_back"] }),
  dumbbellRow,
  chestSupportedRow,
  seatedCableRow,
  invertedRow({ name: "Inverted Row", primary: ["upper_back", "lats"], secondary: ["biceps", "delts_rear"] }),
  invertedRow({ name: "Ring Row", rings: true, primary: ["upper_back", "lats"], secondary: ["biceps", "delts_rear", "abs"] }),
  lateralAustralianPullUp,
  ringYPull,
  ringRowPress,
  pullUpBack({ name: "Pull-Up", aka: ["Pull Up"], primary: ["lats", "upper_back"], secondary: ["biceps", "delts_rear", "forearms"] }),
  pullUpBack({ name: "Weighted Pull-Up", plate: true, primary: ["lats", "upper_back"], secondary: ["biceps", "forearms", "abs"] }),
  pullUpBack({ name: "Wide-Grip Pull-Up", aka: ["Wide Grip Pull-Up", "Wide Pull-Up"], gripX: 46, crossed: true, primary: ["lats", "upper_back"], secondary: ["delts_rear", "biceps", "forearms"] }),
  pullUpSide({ name: "Chin-Up", aka: ["Chin Up"], primary: ["lats", "biceps"], secondary: ["upper_back", "forearms"] }),
  pullUpSide({ name: "Chest-to-Bar Pull-Up", aka: ["Chest to Bar Pull-Up"], chest: true, primary: ["lats", "upper_back"], secondary: ["biceps", "delts_rear", "forearms"] }),
  pullUpSide({ name: "Explosive Pull-Up", explosive: true, primary: ["lats", "upper_back", "biceps"], secondary: ["delts_rear", "forearms", "abs"] }),
  negative(pullUpBack({ name: "Pull-Up", primary: ["lats", "upper_back"], secondary: ["biceps", "forearms"] }), "Negative Pull-Up", ["Pull-Up Negative"]),
  muscleUp,
  negative(muscleUp, "Negative Muscle-Up", ["Muscle-Up Negative"]),
  muscleDown,
  hangToRearSupport,
  barPullover,
  oneArmPullover,
  negative(oneArmPullover, "One-Arm Pullover Negative", ["Negative One-Arm Pullover"]),
  pullUpSide({ name: "Neutral-Grip Pull-Up", primary: ["lats", "biceps"], secondary: ["upper_back", "forearms"] }),
  latPulldown,
  behindNeckPulldown,
  neutralPulldown,
  straightArmPulldown,
  dumbbellPullover,
  proneDumbbellPullUp,
  alternatingProneDumbbellPullUp,
  curl({ name: "Barbell Curl", load: "barbell", primary: ["biceps"], secondary: ["forearms"] }),
  curl({ name: "Dumbbell Curl", aka: ["Bicep Curl", "Biceps Curl"], load: "dumbbells", primary: ["biceps"], secondary: ["forearms"] }),
  curl({ name: "Hammer Curl", load: "hammer", primary: ["biceps", "forearms"] }),
  preacherCurl,
  curl({ name: "Incline Curl", aka: ["Incline Dumbbell Curl"], load: "dumbbells", incline: true, primary: ["biceps"], secondary: ["forearms"] }),
  inclineYRaise,
  curl({ name: "Cable Curl", load: "cable", primary: ["biceps"], secondary: ["forearms"] }),
  skullcrusher,
  overheadTricepsExtension,
  cableOverheadTricepsExtension,
  tricepsPushdown,
  wristWork({ name: "Wrist Curl", aka: ["Dumbbell Wrist Curl", "Seated Wrist Curl", "Single-Arm Wrist Curl"], palmUp: true, primary: ["forearms"] }),
  wristWork({ name: "Reverse Wrist Curl", primary: ["forearms"] }),
  wristWork({ name: "Band Wrist Extension", band: true, primary: ["forearms"] }),
  wristWork({ name: "Pronator Twist", twist: true, primary: ["forearms"] }),
];


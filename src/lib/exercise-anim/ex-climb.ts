// Climbing: on the wall, on the hangboard, on the campus board, and the
// climbing-specific pulling and grip work.
//
// Wall climbing is drawn from behind with the holds scrolling past, so the
// climber climbs forever in place. Every limb grips a hold that moves with the
// wall, then reaches for the next one; the holds are laid out so the next one
// arrives exactly where the reach ends, and one loop moves the wall by exactly
// one repeat of its pattern.

import { box, flatBench, kettlebell, plateFace, pullUpBar, pullUpBarAcross } from "./equipment";
import {
  add,
  at,
  base,
  frontJoints,
  grips,
  hangSide,
  hold,
  ik2,
  kf,
  LEN,
  lerp,
  lerpV,
  limb,
  line,
  mirror,
  plantLeg,
  seq,
  shoulders,
  stand,
  STAND,
  sub,
  v,
  type Pose,
  type PropState,
  type Spec,
  type V,
} from "./kit";
import type { Drawing, Prop } from "./render";

const n1 = (x: number) => Math.round(x * 10) / 10;
const smooth = (t: number) => t * t * (3 - 2 * t);

// --- Holds -------------------------------------------------------------------------

const HOLD_COLORS = ["#e8a33a", "#3a8fd8", "#d9534f", "#5cb85c", "#9b59b6", "#f0c419"];

function holdShape(x: number, y: number, r: number, i: number): string {
  const c = HOLD_COLORS[i % HOLD_COLORS.length];
  return `<path d="M${n1(x - r)} ${n1(y)}C${n1(x - r)} ${n1(y - r * 0.9)} ${n1(x + r)} ${n1(y - r * 0.9)} ${n1(x + r)} ${n1(y)}C${n1(x + r * 0.7)} ${n1(y + r * 0.55)} ${n1(x - r * 0.7)} ${n1(y + r * 0.55)} ${n1(x - r)} ${n1(y)}Z" fill="${c}" stroke="rgba(0,0,0,.35)" stroke-width=".6"/>`;
}

// One limb's job on the wall: where its holds sit when grabbed (`lead`, in
// camera coordinates at the moment the reach ends) and when it reaches
// (`from` → `from + span` of the cycle).
type Lane = { lead: V; from: number; span: number; r: number };

// Scroll direction: holds move down (climbing up), up (down-climbing) or left
// (traversing right).
type Flow = "up" | "down" | "right";

const flowVec = (flow: Flow) => (flow === "up" ? v(0, 1) : flow === "down" ? v(0, -1) : v(-1, 0));

// The hold pattern for a set of lanes, as a prop that scrolls by one period
// per loop. Drawn for several periods either side so the viewport never sees
// an edge.
function holdPattern(lanes: Lane[], period: number, flow: Flow, extras: [number, number][]): Drawing {
  const d = flowVec(flow);
  const shapes: string[] = [];
  let i = 0;
  for (let k = -3; k <= 3; k++) {
    for (const lane of lanes) {
      // A hold grabbed at time t_end sits at lead - d * period * t_end in wall
      // coordinates.
      const end = lane.from + lane.span;
      const q = sub(lane.lead, v(d.x * period * (end - k), d.y * period * (end - k)));
      shapes.push(holdShape(q.x, q.y, lane.r, i++));
    }
    for (const [x, y] of extras) {
      shapes.push(holdShape(x - d.x * period * k, y - d.y * period * k, 4.2, i++ + 2));
    }
  }
  // A token box: the pattern scrolls under the climber and shouldn't steer the
  // framing.
  return { svg: shapes.join(""), box: [0, -120, 0, -120] };
}

// Where a limb is at phase p: on its hold (moving with the wall) or reaching
// for the next one along an arc.
function lanePos(lane: Lane, p: number, period: number, flow: Flow, arc: number): V {
  const d = flowVec(flow);
  const end = lane.from + lane.span;
  const since = (((p - end) % 1) + 1) % 1; // time since the last reach ended
  const gripping = since <= 1 - lane.span;
  const onHold = (t: number) => add(lane.lead, v(d.x * period * t, d.y * period * t));
  if (gripping) return onHold(since);
  const t = (since - (1 - lane.span)) / lane.span; // 0 → 1 through the reach
  const from = onHold(since);
  const to = onHold(since - 1);
  const s = smooth(t);
  const mid = Math.sin(Math.PI * t) * arc;
  return v(lerp(from.x, to.x, s) + (flow === "right" ? 0 : mid), lerp(from.y, to.y, s) + (flow === "right" ? -mid : 0));
}

type Climb = {
  name: string;
  aka?: string[];
  flow?: Flow;
  period?: number;
  seconds?: number;
  straightArms?: boolean;
  flag?: boolean;
  feetOff?: boolean;
  rope?: boolean;
  board?: "wall" | "campus" | "circuit";
  // Campus board only: feet on the kicker below the rungs.
  kicker?: boolean;
  primary?: Spec["primary"];
  secondary?: Spec["secondary"];
};

const WALL_FILL: Record<NonNullable<Climb["board"]>, string> = { wall: "#d9d2c5", campus: "#c99a62", circuit: "#5a6470" };

function climb(o: Climb): Spec {
  const flow = o.flow ?? "up";
  const period = o.period ?? (flow === "right" ? 40 : 44);
  const reach = o.straightArms ? -206 : -200;
  const lanes: Lane[] =
    flow === "right"
      ? [
          { lead: v(40, -168), from: 0, span: 0.22, r: 7.5 },
          { lead: v(26, -54), from: 0.25, span: 0.18, r: 5 },
          { lead: v(10, -176), from: 0.5, span: 0.22, r: 7.5 },
          { lead: v(-6, -50), from: 0.75, span: 0.18, r: 5 },
        ]
      : [
          { lead: v(26, reach), from: 0, span: 0.22, r: 7.5 },
          { lead: v(-16, -70), from: 0.25, span: 0.18, r: 5 },
          { lead: v(-26, reach + 8), from: 0.5, span: 0.22, r: 7.5 },
          { lead: v(16, -70), from: 0.75, span: 0.18, r: 5 },
        ];
  const campus = o.board === "campus";
  const board = o.board ?? "wall";
  const extras: [number, number][] = campus ? [] : [[-44, -140], [40, -110], [-8, -40], [46, -212], [-50, -230]];
  const pattern = campus
    ? (() => {
        const rungs: string[] = [];
        for (let k = -8; k <= 8; k++) rungs.push(`<rect class="wood" x="-44" y="${n1(-200 + k * 22)}" width="88" height="3.4" rx="1"/>`);
        return { svg: rungs.join(""), box: [0, -120, 0, -120] as [number, number, number, number] };
      })()
    : holdPattern(o.feetOff ? lanes.filter((_, i) => i % 2 === 0) : lanes, period, flow, extras);
  const props: Prop[] = [{ id: "holds", draw: pattern, layer: "back" }];
  // The kicker stays put while the rungs scroll past.
  const scene = campus && o.kicker ? [{ draw: { svg: `<rect fill="#8d6539" x="-50" y="-44" width="100" height="10" rx="2"/>`, box: [-50, -44, 50, -34] as [number, number, number, number] }, layer: "back" as const }] : undefined;
  if (o.rope) {
    props.push({ id: "rope", draw: { svg: `<path d="M0 0H1" fill="none" stroke="#2b6cb0" stroke-width="1.4" style="vector-effect:non-scaling-stroke"/>`, box: [0, -1, 1, 1] }, layer: "front" });
  }
  return {
    name: o.name,
    aka: o.aka,
    view: "back",
    mode: "loop",
    seconds: o.seconds ?? 4,
    samples: 40,
    hands: { N: "fist" },
    primary: o.primary ?? ["forearms", "lats"],
    secondary: o.secondary ?? ["biceps", "upper_back", "calves", "abs"],
    still: 0.1,
    backdrop: WALL_FILL[board],
    floor: false,
    scene,
    props,
    motion: (p) => {
      const pos = (i: number) => lanePos(lanes[i], p, period, flow, flow === "right" ? 6 : 8);
      const rh = pos(0);
      const lh = pos(2);
      // On the campus board the hands move rung to rung, which the hold
      // lanes already do; feet hang.
      const sway = Math.sin(2 * Math.PI * p) * 3;
      const hipY = o.straightArms ? -86 : campus ? -98 : -93;
      let pose = base(v(sway + (flow === "right" ? 12 : 0), hipY), { torso: -sway * 1.2, pelvis: -sway });
      const s = shoulders(pose, "back");
      const armN = ik2(s.N, rh, LEN.upperArm, LEN.forearm + LEN.grip, -1);
      const armF = ik2(s.F, lh, LEN.upperArm, LEN.forearm + LEN.grip, 1);
      pose = { ...pose, armN: { upper: armN.upper, lower: armN.lower, end: armN.lower }, armF: { upper: armF.upper, lower: armF.lower, end: armF.lower } };
      const j = frontJoints(pose);
      if (campus && o.kicker) {
        pose = { ...pose, legN: plantLeg(j.hip, v(14, -40), 0, 1), legF: plantLeg(j.hipF, v(-14, -40), 0, -1) };
      } else if (o.feetOff || campus) {
        const dangle = Math.sin(2 * Math.PI * p + 1) * 4;
        pose = { ...pose, legN: limb(4 + dangle, -6 + dangle, 0), legF: limb(-4 + dangle, 6 + dangle, 0) };
      } else {
        const rf = pos(3);
        const lf = pos(1);
        pose = {
          ...pose,
          legN: plantLeg(j.hip, add(rf, v(0, -6)), 0, 1),
          legF: o.flag ? limb(-74, -86, -90) : plantLeg(j.hipF, add(lf, v(0, -6)), 0, -1),
        };
      }
      const props2: Record<string, PropState> = {
        holds: at(flow === "right" ? v(-period * p, 0) : flow === "down" ? v(0, -period * p) : v(0, period * p)),
      };
      if (o.rope) props2.rope = line(v(0, -300), add(pose.hip, v(0, -4)));
      return { pose, props: props2 };
    },
  };
}

// A deadpoint: sink, then throw for a hold well above.
const limitBouldering: Spec = (() => {
  const base0 = climb({ name: "Limit Bouldering", period: 56, seconds: 3, primary: ["forearms", "lats", "biceps"], secondary: ["upper_back", "abs", "calves", "delts_rear"] });
  return {
    ...base0,
    motion: (p) => {
      const f = base0.motion(p);
      const sink = kf(p, [[0, 0], [0.12, 1], [0.2, -0.4], [0.3, 0], [1, 0]]);
      return { ...f, pose: { ...f.pose, hip: add(f.pose.hip, v(0, sink * 8)) } };
    },
  };
})();

// --- Hangboard ------------------------------------------------------------------

const BOARD_Y = -236;
const EDGE_X = 18;

function hangboard(): Drawing {
  return {
    svg:
      `<rect class="wall" x="-120" y="-300" width="240" height="44"/>` +
      `<rect class="wood" x="-46" y="${BOARD_Y - 16}" width="92" height="20" rx="3"/>` +
      `<rect fill="#8d6539" x="${-EDGE_X - 8}" y="${BOARD_Y - 4}" width="16" height="3" rx="1"/><rect fill="#8d6539" x="${EDGE_X - 8}" y="${BOARD_Y - 4}" width="16" height="3" rx="1"/>`,
    box: [-46, BOARD_Y - 16, 46, BOARD_Y + 4],
  };
}

function hangPose(lift = 0, shrug = 3): Pose {
  const shoulderY = BOARD_Y + Math.sqrt(61.4 ** 2 - (EDGE_X - 19) ** 2) - lift;
  const lumbar = v(0, shoulderY + 38 + shrug);
  const hip = v(0, lumbar.y + 11);
  const { upper, lower } = ik2(v(19, shoulderY), v(EDGE_X, BOARD_Y), LEN.upperArm, LEN.forearm + LEN.grip, -1);
  const arm = { upper, lower, end: lower };
  const leg = limb(2, 6, 0);
  return { ...STAND, hip, shrug, armN: arm, armF: mirror(arm), legN: leg, legF: mirror(leg) };
}

// The belt and its load seen face-on: straps from the hips to a ring, a chain
// down between the legs, and the plates on a loading pin, edges to the camera.
function beltStack(): Drawing {
  const edges = Array.from({ length: 9 }, (_, i) => `<path d="M${-16 + i * 4} 47V71" stroke="#232826" stroke-width=".6"/>`).join("");
  return {
    svg:
      `<path d="M-9 -4L0 4L9 -4" fill="none" stroke="#2b2f2d" stroke-width="2"/>` +
      `<circle cx="0" cy="5" r="2" fill="none" stroke="#5b6461" stroke-width="1"/>` +
      `<path d="M0 7V44" stroke="#5b6461" stroke-width="1.2" stroke-dasharray="2 1"/>` +
      `<rect class="iron" x="-19" y="45" width="38" height="28" rx="5"/>${edges}` +
      `<rect x="-23" y="57" width="46" height="3" rx="1" fill="#9aa3a0"/>`,
    box: [-23, -4, 23, 73],
  };
}

function hang(o: {
  name: string;
  aka?: string[];
  weight?: boolean;
  repeaters?: boolean;
  bar?: boolean;
  // Reel Dd6LG7mTsHN: a stack of plates on a hip belt, chained between the
  // legs, the knees bent and turned out so the feet clear it.
  belt?: boolean;
  primary?: Spec["primary"];
  secondary?: Spec["secondary"];
}): Spec {
  const props: Prop[] = o.weight
    ? [{ id: "w", draw: { svg: `<path d="M-6 0L0 22L6 0" fill="none" stroke="#5b6461" stroke-width="1"/><rect class="iron" x="-14" y="20" width="28" height="9" rx="2"/>`, box: [-14, 0, 14, 29] }, layer: "front" }]
    : o.belt
      ? [{ id: "w", draw: beltStack(), layer: "front" }]
      : [];
  return {
    name: o.name,
    aka: o.aka,
    view: "back",
    mode: "loop",
    seconds: o.repeaters ? 4 : 5,
    samples: 24,
    hands: { N: "fist" },
    primary: o.primary ?? ["forearms"],
    secondary: o.secondary ?? ["lats", "upper_back", "traps"],
    still: 0.25,
    scene: [
      { draw: o.bar ? pullUpBarAcross(BOARD_Y) : hangboard(), layer: "back" },
      ...(o.repeaters ? [{ draw: box(-20, 20, -14, "pad"), layer: "back" as const }] : []),
    ],
    props,
    motion: (p) => {
      let pose: Pose;
      if (o.repeaters) {
        // 7 on, 3 off: hang, then step down onto the block and let go.
        const off = kf(p, [[0, 0], [0.62, 0], [0.7, 1], [0.92, 1], [1, 0]]);
        const on = hangPose(0, 3);
        const rest: Pose = {
          ...on,
          hip: v(0, -14 - 94.4 + 8),
          shrug: 0,
          armN: limb(10, 20, 20),
          armF: mirror(limb(10, 20, 20)),
          legN: limb(0),
          legF: limb(0),
        };
        pose = seq(off, [[0, on], [1, rest]]);
      } else {
        const breath = (1 - Math.cos(2 * Math.PI * p)) / 2;
        pose = hangPose(breath * 1.2, 3 - breath);
        if (o.belt) {
          const leg = limb(40, -24, -30);
          pose = { ...pose, legN: leg, legF: mirror(leg) };
        }
      }
      const props2: Record<string, PropState> = {};
      if (o.weight || o.belt) props2.w = at(add(pose.hip, v(0, 6)));
      return { pose, props: props2 };
    },
  };
}

// --- Towels ------------------------------------------------------------------------

// Two hand towels thrown over the bar a little wider than the shoulders, each
// fist closed round both halves of one, a hand's width below the bar. The grip
// is neutral (palms facing) and the fabric gives the fingers nothing to hook,
// so the whole hand has to crush to hold on. Seen from behind: each towel
// folds over the bar (its near half hangs between the bar and the camera, so
// it is drawn over the bar), narrows into the fist, and its two ends hang out
// of the bottom of the fist on the inside of the forearm, where the palm is.
const TOWEL_BAR = -246;
const TOWEL_X = 22;
const TOWEL_DROP = 25; // bar to the middle of the fist
const TOWEL_GRIP_Y = TOWEL_BAR + TOWEL_DROP;
const TOWEL_REACH = LEN.upperArm + LEN.forearm + LEN.grip;
// Shoulders under the fists with the arms straight.
const TOWEL_HANG_Y = TOWEL_GRIP_Y + Math.sqrt(TOWEL_REACH ** 2 - (TOWEL_X - 19) ** 2) - 0.2;

function towels(): Drawing {
  const quad = (t: V, tw: number, b: V, bw: number) =>
    `M${n1(t.x - tw / 2)} ${n1(t.y)}L${n1(t.x + tw / 2)} ${n1(t.y)}L${n1(b.x + bw / 2)} ${n1(b.y)}L${n1(b.x - bw / 2)} ${n1(b.y)}Z`;
  const one = (s: 1 | -1) => {
    const x = s * TOWEL_X;
    const B = TOWEL_BAR;
    const G = TOWEL_GRIP_Y;
    // The ends hang straight down, peeking out from behind the forearm: the
    // far one a little longer and further in.
    const end = (dx: number, len: number) => {
      const t = v(x - s * (dx - 1.4), G + 3);
      const b = v(x - s * dx, G + len);
      const stripe = (k: number) => lerpV(t, b, k);
      return (
        `<path class="towel" d="${quad(t, 4.4, b, 5.8)}"/>` +
        `<path fill="#e3ebf4" d="${quad(stripe(0.78), 5.5, stripe(0.86), 5.6)}"/>`
      );
    };
    return (
      end(4.8, 21) +
      end(3.4, 19) +
      `<path class="towel" d="M${n1(x - 3.6)} ${B + 1}C${n1(x - 3.6)} ${B - 3.6} ${n1(x + 3.6)} ${B - 3.6} ${n1(x + 3.6)} ${B + 1}L${n1(x + 2.4)} ${G - 2.5}L${n1(x - 2.4)} ${G - 2.5}Z"/>` +
      `<path d="M${n1(x + 0.9 * s)} ${B + 1}L${n1(x + 0.5 * s)} ${G - 3}M${n1(x - 1.4 * s)} ${B + 3}L${n1(x - 0.9 * s)} ${G - 4}" stroke="#2f5f94" stroke-width=".5" fill="none"/>`
    );
  };
  return {
    svg: `<style>.towel{fill:#4f86c6;stroke:#2f5f94;stroke-width:.6;stroke-linejoin:round}</style>${one(1)}${one(-1)}`,
    box: [-TOWEL_X - 4, TOWEL_BAR - 4, TOWEL_X + 4, TOWEL_GRIP_Y + 21],
  };
}

// Shoulders at `shoulderY`, both fists on their towels. `ku`/`kl` foreshorten
// the arm as the elbows come forward on the neutral grip, so from behind they
// drop under the shoulders instead of flaring out as on a bar.
function towelPose(shoulderY: number, shrug: number, ku = 1, kl = 1): Pose {
  const lumbar = v(0, shoulderY + 38 + shrug);
  const hip = v(0, lumbar.y + 11);
  const { upper, lower } = ik2(v(19, shoulderY), v(TOWEL_X, TOWEL_GRIP_Y), LEN.upperArm * ku, LEN.forearm * kl + LEN.grip, -1);
  const arm = { upper, lower, end: lower, ku, kl };
  return { ...STAND, hip, shrug, armN: arm, armF: mirror(arm) };
}

const towelScene: Spec["scene"] = [
  { draw: pullUpBarAcross(TOWEL_BAR), layer: "back" },
  { draw: towels(), layer: "back" },
];

const towelDeadHang: Spec = {
  name: "Towel Dead Hang",
  aka: ["Towel Hang", "Towel Grip Hang", "Towel Grip Dead Hang", "Dead Hang on Towels"],
  view: "back",
  mode: "loop",
  seconds: 5,
  samples: 24,
  hands: { N: "fist" },
  primary: ["forearms"],
  secondary: ["lats", "upper_back", "traps"],
  still: 0.25,
  scene: towelScene,
  motion: (p) => {
    const breath = (1 - Math.cos(2 * Math.PI * p)) / 2;
    const leg = limb(2, 6, 0);
    return { pose: { ...towelPose(TOWEL_HANG_Y - breath * 1.2, 3 - breath), legN: leg, legF: mirror(leg) } };
  },
};

const towelPullUp: Spec = {
  name: "Towel Pull-Up",
  aka: ["Towel Pullup", "Towel Grip Pull-Up"],
  view: "back",
  mode: "alternate",
  seconds: 3.4,
  hands: { N: "fist" },
  primary: ["lats", "forearms"],
  secondary: ["biceps", "upper_back", "delts_rear"],
  still: 0.7,
  scene: towelScene,
  motion: (p) => {
    const pose = towelPose(lerp(TOWEL_HANG_Y, TOWEL_GRIP_Y + 16, p), lerp(4, -2.5, p), lerp(1, 0.64, p), lerp(1, 0.88, p));
    const leg = { upper: lerp(1, 3, p), lower: lerp(-1, -4, p), end: 0 };
    return { pose: { ...pose, legN: leg, legF: mirror(leg) } };
  },
};

// The assisted hang without the help: one arm, shoulder set, the free arm
// loose at the side.
const oneArmHang: Spec = {
  name: "One-Arm Hang",
  view: "back",
  mode: "loop",
  seconds: 5,
  samples: 20,
  hands: { N: "fist", F: "hand" },
  primary: ["forearms"],
  secondary: ["lats", "upper_back", "obliques"],
  still: 0.25,
  scene: [{ draw: hangboard(), layer: "back" }],
  motion: (p) => {
    const breath = (1 - Math.cos(2 * Math.PI * p)) / 2;
    const base0 = hangPose(breath, 3);
    const sway = Math.sin(2 * Math.PI * p) * 2;
    const pose = { ...base0, hip: add(base0.hip, v(10 + sway, 2)), torso: -6 - sway * 0.4, pelvis: -4 };
    return { pose: { ...pose, armF: mirror(limb(12, 16, 16)) } };
  },
};

const oneArmAssisted: Spec = {
  name: "One-Arm Assisted Hang",
  view: "back",
  mode: "loop",
  seconds: 5,
  samples: 20,
  hands: { N: "fist" },
  primary: ["forearms"],
  secondary: ["lats", "upper_back", "obliques"],
  still: 0.25,
  scene: [{ draw: hangboard(), layer: "back" }],
  props: [{ id: "cord", draw: { svg: `<path d="M0 0H1" fill="none" stroke="#2b6cb0" stroke-width="1.2" style="vector-effect:non-scaling-stroke"/>`, box: [0, -1, 1, 1] }, layer: "back" }],
  motion: (p) => {
    const breath = (1 - Math.cos(2 * Math.PI * p)) / 2;
    const base0 = hangPose(breath, 3);
    const pose = { ...base0, hip: add(base0.hip, v(8, 2)), torso: -6, pelvis: -4 };
    const s = shoulders(pose, "back");
    const hand = v(-34, -170);
    const armF = ik2(s.F, hand, LEN.upperArm, LEN.forearm + LEN.grip, 1);
    const posed = { ...pose, armF: { upper: armF.upper, lower: armF.lower, end: armF.lower } };
    return { pose: posed, props: { cord: line(v(-34, -300), grips(posed, "back").F) } };
  },
};

// Side-on: hanging from a board on the wall with the feet on a chair behind.
const HANG_RAMP_EDGE = v(18, -228);
const feetOnHangRamp: Spec = {
  name: "Feet-On Hang Ramp",
  mode: "loop",
  seconds: 6,
  samples: 24,
  hands: { N: "fist" },
  primary: ["forearms"],
  secondary: ["lats", "upper_back"],
  still: 0.5,
  scene: [
    { draw: { svg: `<rect class="wall" x="26" y="-300" width="40" height="300"/><rect class="wood" x="12" y="-240" width="14" height="16" rx="2"/>`, box: [12, -300, 66, 0] }, layer: "back" },
    { draw: { svg: `<rect class="pad" x="-90" y="-50" width="40" height="7" rx="3"/><rect class="frame" x="-84" y="-43" width="4" height="43"/><rect class="frame" x="-60" y="-43" width="4" height="43"/>`, box: [-90, -50, -50, 0] }, layer: "back" },
  ],
  motion: (p) => {
    // The ramp: each hang lets the hips sink a little more weight into the
    // hands, then off.
    const load = kf(p, [[0, 0.2], [0.2, 0.4], [0.4, 0.6], [0.6, 0.8], [0.8, 1], [1, 0.2]]);
    const pose0 = hangSide(HANG_RAMP_EDGE, { torso: lerp(16, 10, load), reach: lerp(172, 176, load) });
    const ankle = v(-70, -58);
    return { pose: { ...pose0, legN: plantLeg(pose0.hip, ankle, 30, 1), legF: plantLeg(pose0.hip, ankle, 30, 1) } };
  },
};

// --- Pulling power ------------------------------------------------------------------

const ACROSS = -238;

function backHang(shoulderY: number, shrug: number, gripN: V, gripF: V, hipX = 0): Pose {
  const lumbar = v(hipX, shoulderY + 38 + shrug);
  const hip = v(hipX, lumbar.y + 11);
  let pose: Pose = { ...STAND, hip, shrug, legN: limb(2, 4, 0), legF: mirror(limb(2, 4, 0)) };
  const s = shoulders(pose, "back");
  const aN = ik2(s.N, gripN, LEN.upperArm, LEN.forearm + LEN.grip, -1);
  const aF = ik2(s.F, gripF, LEN.upperArm, LEN.forearm + LEN.grip, 1);
  pose = { ...pose, armN: { upper: aN.upper, lower: aN.lower, end: aN.lower }, armF: { upper: aF.upper, lower: aF.lower, end: aF.lower } };
  return pose;
}

const HANG_Y = ACROSS + 60;
const TOP_Y = ACROSS + 9;

const offsetPullUp: Spec = {
  name: "Offset Pull-Up",
  view: "back",
  mode: "alternate",
  seconds: 3.2,
  hands: { N: "fist" },
  primary: ["lats", "biceps"],
  secondary: ["upper_back", "forearms", "obliques"],
  still: 0.75,
  scene: [
    { draw: pullUpBarAcross(ACROSS), layer: "back" },
    { draw: { svg: `<rect x="-30" y="${ACROSS}" width="5" height="44" fill="#e6e1d3" stroke="#a89d8c" stroke-width=".6"/>`, box: [-30, ACROSS, -25, ACROSS + 44] }, layer: "back" },
  ],
  motion: (p) => ({ pose: backHang(lerp(HANG_Y, TOP_Y + 6, p), lerp(4, -2, p), v(24, ACROSS), v(-27, ACROSS + 36), lerp(0, 6, p)) }),
};

const assistedOneArm: Spec = {
  name: "Assisted One-Arm Pull-Up",
  view: "back",
  mode: "alternate",
  seconds: 3.4,
  hands: { N: "fist" },
  primary: ["lats", "biceps"],
  secondary: ["forearms", "upper_back", "obliques"],
  still: 0.75,
  scene: [{ draw: pullUpBarAcross(ACROSS), layer: "back" }],
  props: [{ id: "band", draw: { svg: `<path class="band" d="M0 0H1" style="vector-effect:non-scaling-stroke"/>`, box: [0, -1, 1, 1] }, layer: "back" }],
  motion: (p) => {
    const pose = backHang(lerp(HANG_Y, TOP_Y + 4, p), lerp(4, -2, p), v(6, ACROSS), v(-30, lerp(ACROSS + 70, ACROSS + 40, p)), lerp(-6, 4, p));
    return { pose, props: { band: line(v(-30, ACROSS), grips(pose, "back").F) } };
  },
};

// One hand on the bar, the free arm loose at the side; the body shifts under
// the working hand as it pulls.
const oneArmPullUp: Spec = {
  name: "One-Arm Pull-Up",
  view: "back",
  mode: "alternate",
  seconds: 3.6,
  hands: { N: "fist", F: "hand" },
  primary: ["lats", "biceps"],
  secondary: ["forearms", "upper_back", "obliques", "abs"],
  still: 0.75,
  scene: [{ draw: pullUpBarAcross(ACROSS), layer: "back" }],
  motion: (p) => {
    const pose = backHang(lerp(HANG_Y, TOP_Y + 4, p), lerp(4, -2, p), v(6, ACROSS), v(-30, ACROSS + 60), lerp(-8, 2, p));
    return { pose: { ...pose, armF: mirror(limb(lerp(8, 12, p), lerp(12, 22, p), lerp(12, 22, p))) } };
  },
};

// Archer: a very wide overhand grip; the body pulls up beside one hand while
// the other arm straightens along the bar, then lowers to a dead hang and
// goes to the other side. The legs drift toward the straight arm.
const ARCHER_GRIP = 52;
const archerPullUp: Spec = {
  name: "Archer Pull-Up",
  view: "back",
  mode: "loop",
  seconds: 6,
  samples: 36,
  hands: { N: "fist" },
  primary: ["lats", "biceps"],
  secondary: ["upper_back", "forearms", "delts_rear", "obliques"],
  still: 0.25,
  scene: [{ draw: pullUpBarAcross(ACROSS, 60), layer: "back" }],
  motion: (p) => {
    const y = kf(p, [[0, HANG_Y], [0.25, TOP_Y + 18], [0.35, TOP_Y + 18], [0.5, HANG_Y], [0.75, TOP_Y + 18], [0.85, TOP_Y + 18], [1, HANG_Y]]);
    const x = kf(p, [[0, 0], [0.25, 22], [0.35, 22], [0.5, 0], [0.75, -22], [0.85, -22], [1, 0]]);
    const shrug = kf(p, [[0, 4], [0.25, -2], [0.35, -2], [0.5, 4], [0.75, -2], [0.85, -2], [1, 4]]);
    return { pose: backHang(y, shrug, v(ARCHER_GRIP, ACROSS), v(-ARCHER_GRIP, ACROSS), x) };
  },
};

const typewriter: Spec = {
  name: "Typewriter Pull-Up",
  view: "back",
  mode: "loop",
  seconds: 5,
  samples: 30,
  hands: { N: "fist" },
  primary: ["lats", "biceps"],
  secondary: ["upper_back", "forearms", "delts_rear"],
  still: 0.4,
  scene: [{ draw: pullUpBarAcross(ACROSS, 56), layer: "back" }],
  motion: (p) => {
    const y = kf(p, [[0, HANG_Y], [0.2, TOP_Y], [0.8, TOP_Y], [1, HANG_Y]]);
    const x = kf(p, [[0, 0], [0.2, 0], [0.4, 22], [0.6, -22], [0.8, 0], [1, 0]]);
    return { pose: backHang(y, kf(p, [[0, 4], [0.2, -2], [0.8, -2], [1, 4]]), v(38, ACROSS), v(-38, ACROSS), x) };
  },
};

function lockOff(o: { name: string; aka?: string[]; frenchies?: boolean }): Spec {
  return {
    name: o.name,
    aka: o.aka,
    view: "back",
    mode: "loop",
    seconds: o.frenchies ? 7 : 5,
    samples: 36,
    hands: { N: "fist" },
    primary: ["lats", "biceps"],
    secondary: ["upper_back", "forearms", "delts_rear"],
    still: 0.3,
    scene: [{ draw: pullUpBarAcross(ACROSS), layer: "back" }],
    motion: (p) => {
      // Shoulder height for a given elbow angle: top, 90°, 120°.
      const at90 = ACROSS + 30;
      const at120 = ACROSS + 44;
      const keys: [number, number][] = o.frenchies
        ? [[0, HANG_Y], [0.1, TOP_Y], [0.2, TOP_Y], [0.28, at90], [0.38, at90], [0.46, TOP_Y], [0.54, at120], [0.66, at120], [0.74, TOP_Y], [0.82, TOP_Y], [1, HANG_Y]]
        : [[0, HANG_Y], [0.15, at90], [0.45, at90], [0.55, at120], [0.85, at120], [1, HANG_Y]];
      const y = kf(p, keys);
      return { pose: backHang(y, y > ACROSS + 50 ? 3 : -2, v(28, ACROSS), v(-28, ACROSS)) };
    },
  };
}

// --- Tension board ------------------------------------------------------------------

// Side-on, a 30° board leaning over the climber.
const BOARD = { bottom: v(70, 0), lean: 30 };
const onBoard = (y: number) => v(BOARD.bottom.x + y * Math.tan((BOARD.lean * Math.PI) / 180), y);
const CUT_HAND = onBoard(-206);
const CUT_FOOT = onBoard(-62);

const cutLoose: Spec = (() => {
  const on = (() => {
    const pose0 = hangSide(CUT_HAND, { torso: 34, reach: 196 });
    return { ...pose0, legN: plantLeg(pose0.hip, add(CUT_FOOT, v(-6, -6)), 60, 1), legF: plantLeg(pose0.hip, add(CUT_FOOT, v(-6, 20)), 60, 1) };
  })();
  const off = (() => {
    const pose0 = hangSide(CUT_HAND, { torso: -6, reach: 176 });
    return { ...pose0, legN: limb(-14, -18, -10), legF: limb(-20, -24, -16) };
  })();
  const swing = (() => {
    const pose0 = hangSide(CUT_HAND, { torso: 12, reach: 186 });
    return { ...pose0, legN: limb(30, 10, 20), legF: limb(24, 4, 14) };
  })();
  return {
    name: "Tension Board Cut-Loose",
    aka: ["Cut-Loose"],
    mode: "loop",
    seconds: 3.4,
    samples: 30,
    hands: { N: "fist" },
    primary: ["abs", "lats", "forearms"],
    secondary: ["hip_flexors", "obliques", "upper_back"],
    still: 0,
    scene: [
      {
        draw: {
          svg: `<path d="M${BOARD.bottom.x + 8} 0L${n1(onBoard(-260).x + 8)} -260L${n1(onBoard(-260).x + 30)} -260L${BOARD.bottom.x + 30} 0Z" fill="#5a6470"/>${holdShape(CUT_HAND.x + 2, CUT_HAND.y + 2, 5.6, 0)}${holdShape(CUT_FOOT.x + 2, CUT_FOOT.y, 4, 2)}${holdShape(onBoard(-130).x + 2, -130, 4, 4)}`,
          box: [onBoard(-260).x - 4, -260, BOARD.bottom.x + 30, 0],
        },
        layer: "back",
      },
    ],
    motion: (p: number) => ({ pose: seq(p, [[0, on], [0.2, on], [0.4, off], [0.55, swing], [0.7, off], [0.88, on], [1, on]]) }),
  } satisfies Spec;
})();

// --- Grip tools ---------------------------------------------------------------------

const pinchBlockLift: Spec = {
  name: "Pinch Block Lift",
  mode: "alternate",
  seconds: 3,
  hands: { N: "fist" },
  primary: ["forearms"],
  secondary: ["traps", "obliques"],
  still: 1,
  props: [{ id: "block", draw: { svg: `<rect class="wood" x="-4" y="-5" width="8" height="12" rx="1.5"/><path d="M0 7V14" stroke="#5b6461" stroke-width="1"/><rect class="iron" x="-10" y="14" width="20" height="8" rx="2"/>`, box: [-10, -5, 10, 22] }, layer: "front" }],
  motion: (p) => {
    const torso = lerp(-58, -3, p);
    const probe = (pose: Pose) => shoulders(pose).N;
    let pose = stand(lerp(-84, -94.4, p), { torso, pelvis: torso * 0.9, head: torso * 0.5 }, { probe, over: lerp(12, 4, p) });
    pose = { ...pose, armN: limb(lerp(0, 4, p)), armF: limb(lerp(10, 14, p), lerp(30, 40, p)) };
    return { pose, props: { block: at(grips(pose).N) } };
  },
};

// The plate-loaded grip trainer (a "pinch grip strength trainer", from a
// product photo): a black steel frame, two telescoping posts on a flat base,
// a crossbar just under a top bar with a foam grip, and plates flat on a
// loading pin in the middle. The top bar rides on thin rods down to the
// bottom base plate, which stays put; the crossbar, the fat outer tubes, the
// top base plate, the pin and the plates are one carriage that slides up
// those rods. Standing still with the frame on a bench beside you, palm on
// the foam and fingers hooked under the crossbar, you squeeze the two bars
// together and the plates rise. Side-on, the frame is face-on in front of the
// near leg; the top bar stops either side of the fist so the hand reads as
// wrapped round it, and the crossbar passes over the curled fingers.
const GT_H = 52; // the top bar's centre to the bottom of the base
const GT_W = 17; // post centres either side of the grip
const GT_TOP = -3.5; // the top bar, from the centre of the fist
const GT_CROSS = 5.5; // the crossbar at rest; the squeeze closes it to 1
const GT_TRAVEL = 4.5;
const GT_FIST: [number, number] = [-3.4, 4.6]; // gap in the top bar
const GT_X = 5; // the frame sits over the middle of the foot
const GT_INK = `fill="#1d2120" stroke="#0c0e0e" stroke-width=".7"`;
function gtTube(x0: number, y0: number, x1: number, y1: number, r: number): string {
  const shine = `stroke="#59625f" stroke-width=".5" stroke-linecap="round"`;
  return x0 === x1
    ? `<rect ${GT_INK} x="${n1(x0 - r)}" y="${n1(y0)}" width="${n1(2 * r)}" height="${n1(y1 - y0)}" rx="${n1(r * 0.4)}"/><path d="M${n1(x0 - r * 0.45)} ${n1(y0 + 1)}V${n1(y1 - 1)}" ${shine}/>`
    : `<rect ${GT_INK} x="${n1(x0)}" y="${n1(y0 - r)}" width="${n1(x1 - x0)}" height="${n1(2 * r)}" rx="${n1(r)}"/><path d="M${n1(x0 + 1.2)} ${n1(y0 - r * 0.45)}H${n1(x1 - 1.2)}" ${shine}/>`;
}
const GT_FLOOR = GT_TOP + GT_H; // bottom of the base, from the fist
// What stays put: the bottom base plate and the rods up to the top bar.
const gripTrainerRods: Drawing = {
  svg:
    gtTube(-GT_W, GT_TOP, -GT_W, GT_FLOOR - 2, 1.1) +
    gtTube(GT_W, GT_TOP, GT_W, GT_FLOOR - 2, 1.1) +
    `<rect ${GT_INK} x="${-GT_W - 4}" y="${n1(GT_FLOOR - 2.2)}" width="${2 * GT_W + 8}" height="2.2" rx=".6"/>`,
  box: [-GT_W - 4, GT_TOP, GT_W + 4, GT_FLOOR],
};
// The carriage, drawn at rest: crossbar, outer tubes, top base plate, pin and
// plates.
const gripTrainerCarriage = ((): Drawing => {
  const slab = GT_FLOOR - 4.4;
  const tubeTop = GT_CROSS - 2.4;
  const pinTop = GT_TOP + GT_H * 0.36;
  const flange = slab - 1.6;
  const plates = [13, 11.2, 9.4]
    .map((r, i) => `<rect class="iron" x="${-r}" y="${n1(flange - 3.4 * (i + 1))}" width="${2 * r}" height="3.2" rx="1.2"/>`)
    .join("");
  return {
    svg:
      `<rect ${GT_INK} x="${-GT_W - 3}" y="${n1(slab)}" width="${2 * GT_W + 6}" height="2.3" rx=".6"/>` +
      gtTube(-GT_W, tubeTop, -GT_W, slab, 1.8) +
      gtTube(GT_W, tubeTop, GT_W, slab, 1.8) +
      `<rect ${GT_INK} x="-1.5" y="${n1(pinTop)}" width="3" height="${n1(flange - pinTop)}" rx=".8"/>` +
      `<rect ${GT_INK} x="-6" y="${n1(flange)}" width="12" height="1.6" rx=".5"/>` +
      plates +
      gtTube(-GT_W - 1, GT_CROSS, GT_W + 1, GT_CROSS, 1.25),
    box: [-GT_W - 3, GT_CROSS - 2.4, GT_W + 3, slab + 2.3],
  };
})();
// The top bar, with screw caps over the posts and the foam either side of
// the fist: rounded at its outer ends, cut square where it goes into the fist.
const gripTrainerTop = ((): Drawing => {
  const [g0, g1] = GT_FIST;
  const t = GT_TOP;
  const foam = (inner: number, outer: number) => {
    const s = Math.sign(outer - inner);
    const r = 2.5;
    const bend = n1(outer - s * 1.4);
    return (
      `<path fill="#141716" stroke="#050606" stroke-width=".6" d="M${inner} ${n1(t - r)}H${bend}Q${outer} ${n1(t - r)} ${outer} ${n1(t - 1)}V${n1(t + 1)}Q${outer} ${n1(t + r)} ${bend} ${n1(t + r)}H${inner}Z"/>` +
      `<path d="M${n1(inner + s * 0.8)} ${n1(t - 1.4)}H${n1(bend - s * 0.4)}" stroke="#3a4240" stroke-width=".5" stroke-linecap="round"/>`
    );
  };
  return {
    svg:
      gtTube(-GT_W - 2, t, g0, t, 1.6) +
      gtTube(g1, t, GT_W + 2, t, 1.6) +
      `<circle cx="${-GT_W}" cy="${n1(t - 1.7)}" r=".6" fill="#8c9693"/><circle cx="${GT_W}" cy="${n1(t - 1.7)}" r=".6" fill="#8c9693"/>` +
      foam(g0, -11.5) +
      foam(g1, 11.5),
    box: [-GT_W - 2, t - 2.5, GT_W + 2, t + 2.5],
  };
})();
const gripTrainerSqueeze: Spec = (() => {
  // Standing tall, arm hanging straight, the shoulder over the frame.
  const probe = (q: Pose) => shoulders(q).N;
  let pose = stand(-94.4, { torso: -2 }, { probe, over: GT_X });
  pose = { ...pose, armN: limb(0), armF: limb(5, 9) };
  const g = grips(pose).N;
  const benchTop = g.y + GT_FLOOR;
  return {
    name: "Grip Trainer Squeeze",
    aka: [
      "Grip Trainer Lift",
      "Pinch Grip Trainer Squeeze",
      "Pinch Grip Trainer Lift",
      "Plate-Loaded Grip Trainer",
      "Plate-Loaded Grip Trainer Lift",
      "Grip Machine Squeeze",
      "Grip Machine Lift",
      "Plate-Loaded Grip Machine Lift",
      "Forearm Trainer Lift",
      "Grip Trainer Hold",
    ],
    mode: "alternate",
    seconds: 3.6,
    samples: 12,
    hands: { N: "fist" },
    primary: ["forearms"],
    still: 1,
    scene: [{ draw: flatBench(g.x - 30, g.x + 30, n1(benchTop)), layer: "front" }],
    props: [
      { id: "rods", draw: gripTrainerRods, layer: "front" },
      { id: "carriage", draw: gripTrainerCarriage, layer: "front" },
      { id: "top", draw: gripTrainerTop, layer: "front" },
    ],
    // Only the hand works: the crossbar closes on the top bar and the plates
    // come up with it, a beat squeezed, then let down under control.
    motion: (p) => {
      const lift = kf(p, [[0, 0], [0.7, 1], [1, 1]]) * GT_TRAVEL;
      return { pose, props: { rods: at(g), carriage: at(v(g.x, g.y - lift)), top: at(g) } };
    },
  };
})();

// Standing, arms straight out at shoulder height, a plate hanging from a
// strap tied to the middle of a short stick. The wrists take turns rolling
// the stick over so the strap winds on and the plate climbs to the hands,
// then unroll it under control back down. As drilled by the soldiers in reel
// DdrWPKwMAH8.
const WR_PLATE = 9;
const wristRoller: Spec = {
  name: "Wrist Roller",
  aka: ["Standing Wrist Roller", "Forearm Roller", "Wrist Roller with Plate", "Forearm Wrist Roller"],
  mode: "alternate",
  seconds: 3.4,
  samples: 14,
  hands: { N: "fist" },
  primary: ["forearms"],
  secondary: ["delts_front"],
  still: 0.5,
  props: [
    { id: "roller", draw: { svg: `<circle class="wood" r="3.2"/>`, box: [-3.2, -3.2, 3.2, 3.2] }, layer: "front" },
    { id: "cord", draw: { svg: `<path d="M0 0H1" fill="none" stroke="#5b6461" stroke-width="1.6" style="vector-effect:non-scaling-stroke"/>`, box: [0, -1, 1, 1] }, layer: "front" },
    { id: "weight", draw: plateFace(WR_PLATE), layer: "front" },
  ],
  motion: (p) => {
    let pose = stand(-94.4, { torso: -2 });
    const roll = Math.sin(p * Math.PI * 6) * 24;
    pose = { ...pose, armN: limb(84, 88, 88 + roll), armF: limb(84, 88, 88 - roll) };
    const g = grips(pose).N;
    // The strap's end: the plate starts just off the floor and climbs until
    // its rim nearly meets the stick.
    const end = v(g.x, lerp(-2 * WR_PLATE - 3, g.y + 6, p));
    return { pose, props: { roller: at(g), cord: line(g, end), weight: at(add(end, v(0, WR_PLATE))) } };
  },
};

// The padded thick-bar roller (a FitBeast-style forearm trainer, from a
// product photo): a fat foam bar with two plastic discs at its middle, a
// webbing strap wound between them, and a D-handle at the strap's end with a
// kettlebell clipped on. Elbows tucked at the sides, forearms level, overhand.
// Seen from the side the bar is end-on; the strap leaves it on the far side,
// so winding up turns the top of the bar back toward the body (knuckles up,
// the wrist extensors), the hands taking turns while the other holds. The
// mark on the end cap shows the bar turning.
const TG_BAR = 4.2; // foam radius
const TG_DISC = 7.6; // the discs either side of the strap
const TG_CLIP = 8; // D-handle, strap end to where the kettlebell hangs
const TG_TURNS = 4; // wrist turns per hand on the way up
const thickGripWristRoller: Spec = {
  name: "Thick-Grip Wrist Roller",
  aka: ["Elbows-In Wrist Roller", "Bent-Arm Wrist Roller", "Kettlebell Wrist Roller", "Padded Wrist Roller"],
  mode: "alternate",
  seconds: 5,
  samples: 24,
  hands: { N: "fist" },
  primary: ["forearms"],
  secondary: ["biceps"],
  still: 0.5,
  props: [
    { id: "strap", draw: { svg: `<path d="M0 0H1" fill="none" stroke="#1f2423" stroke-width="2.4" style="vector-effect:non-scaling-stroke"/>`, box: [0, -1.2, 1, 1.2] }, layer: "mid" },
    {
      id: "load",
      draw: {
        svg:
          // The D-handle: sewn into the strap along its top, narrowing to
          // the rounded point the kettlebell's handle hangs from.
          `<path d="M-3.2 .2H3.2L.9 ${TG_CLIP - 1.4}Q0 ${TG_CLIP} -.9 ${TG_CLIP - 1.4}Z" fill="none" stroke="#1f2423" stroke-width="1.5" stroke-linejoin="round"/>` +
          `<g transform="translate(0 ${TG_CLIP + 5.4})">${kettlebell().svg}</g>`,
        box: [-8.2, -1, 8.2, TG_CLIP + 5.4 + 17.2],
      },
      layer: "mid",
    },
    {
      id: "disc",
      draw: { svg: `<circle r="${TG_DISC}" fill="#262b2a" stroke="#4d5654" stroke-width=".8"/>`, box: [-TG_DISC, -TG_DISC, TG_DISC, TG_DISC] },
      layer: "mid",
    },
    {
      id: "bar",
      draw: {
        svg:
          `<circle r="${TG_BAR}" fill="#323937" stroke="#151918" stroke-width=".8"/>` +
          `<circle r="${n1(TG_BAR * 0.62)}" fill="none" stroke="#5a6461" stroke-width=".5"/>` +
          `<path d="M0 -.9V${n1(-TG_BAR + 0.7)}" stroke="#c9d1ce" stroke-width=".9" stroke-linecap="round"/>`,
        box: [-TG_BAR, -TG_BAR, TG_BAR, TG_BAR],
      },
      layer: "front",
    },
  ],
  motion: (p) => {
    let pose = stand(-94.4, { torso: -2 });
    // Each wrist rolls the bar its way while the other holds, then they swap.
    const roll = Math.sin(p * Math.PI * 2 * TG_TURNS) * 22;
    pose = { ...pose, armN: limb(6, 92, 92 + roll), armF: limb(6, 92, 92 - roll) };
    const g = grips(pose).N;
    // The strap's end: the kettlebell starts just off the floor and climbs
    // until the D-handle meets the discs.
    const low = -(TG_CLIP + 5.4 + 17.2) - 2;
    const high = g.y + TG_DISC + 1;
    const end = v(g.x + TG_BAR, lerp(low, high, p));
    // Wound strap turns the bar by its length over the radius.
    const turned = ((end.y - low) / TG_BAR) * (180 / Math.PI);
    return {
      pose,
      props: {
        strap: line(v(g.x + TG_BAR, g.y), end),
        load: at(end),
        disc: at(g),
        bar: { at: g, angle: turned },
      },
    };
  },
};

// Reel Dd6LG7mTsHN: a tennis ball in one fist, squeezed hard and let go. The
// elbow is bent at the side so the forearm and ball point at the viewer's
// right; the ball flattens across the palm on each squeeze.
const tennisBallSqueeze: Spec = {
  name: "Tennis Ball Squeeze",
  aka: ["Ball Squeeze", "Grip Ball Squeeze", "Stress Ball Squeeze"],
  mode: "alternate",
  seconds: 1.4,
  hands: { N: "fist" },
  primary: ["forearms"],
  secondary: [],
  still: 1,
  props: [
    {
      id: "ball",
      draw: {
        svg: `<circle r="4.2" fill="#cfe03a" stroke="#8a9a1c" stroke-width=".7"/><path d="M-2.6 -3.2C-.6 -1 -.6 1 -2.6 3.2M2.6 -3.2C.6 -1 .6 1 2.6 3.2" fill="none" stroke="#f4f7e0" stroke-width=".6"/>`,
        box: [-4.2, -4.2, 4.2, 4.2],
      },
      layer: "front",
    },
  ],
  motion: (p) => {
    let pose = stand(-94.4, { torso: -2, pelvis: -2, head: -2 });
    pose = { ...pose, armN: limb(8, 92, 92 + 6 * p), armF: limb(4) };
    // Squeezed flat across the palm, the knuckles closing over it.
    return { pose, props: { ball: { at: add(grips(pose).N, v(0.6, -1.2)), angle: 90, scaleX: lerp(1, 0.7, p) } } };
  },
};

const riceBucket: Spec = {
  name: "Rice Bucket Dig",
  aka: ["Rice Bucket"],
  mode: "loop",
  seconds: 1.6,
  samples: 16,
  hands: { N: "hand" },
  primary: ["forearms"],
  secondary: [],
  still: 0.25,
  scene: [
    {
      draw: {
        svg: `<path d="M24 -46L60 -46L56 0L28 0Z" fill="#c9d3d9" stroke="#7c8b94" stroke-width=".8"/><path d="M26 -40H58" stroke="#e8dcc0" stroke-width="5"/>`,
        box: [24, -46, 60, 0],
      },
      layer: "front",
    },
  ],
  motion: (p) => {
    const probe = (pose: Pose) => shoulders(pose).N;
    let pose = stand(-90, { torso: -36, pelvis: -24, head: -20 }, { probe, over: 18, ankleN: v(-6, -8) });
    const twist = Math.sin(2 * Math.PI * p);
    pose = hold(pose, "side", v(42 + twist * 3, -30), v(40 - twist * 3, -30), -1);
    pose = { ...pose, armN: { ...pose.armN, end: pose.armN.end + twist * 30 }, armF: { ...pose.armF, end: pose.armF.end - twist * 30 } };
    return { pose };
  },
};

// The side-on scapular pull-up: arms straight, the shoulders draw down.
const SCAP_BAR = v(4, -236);
const scapularPullUp: Spec = {
  name: "Scapular Pull-Up",
  aka: ["Scap Pull-Up"],
  mode: "alternate",
  seconds: 2.4,
  hands: { N: "fist" },
  primary: ["lats", "traps", "upper_back"],
  secondary: ["forearms"],
  still: 1,
  scene: [{ draw: pullUpBar(SCAP_BAR), layer: "back" }],
  motion: (p) => {
    const pose = hangSide(SCAP_BAR, { torso: lerp(1, 9, p), shrug: lerp(4.5, -2.5, p), head: lerp(-3, 5, p), reach: lerp(180, 186, p) });
    return { pose: { ...pose, legN: limb(lerp(3, 10, p), lerp(-2, 2, p), -14), legF: limb(lerp(-3, 4, p), lerp(-6, -2, p), -18) } };
  },
};

const ON_WALL = { primary: ["forearms", "lats"] as Spec["primary"], secondary: ["biceps", "upper_back", "calves", "abs"] as Spec["secondary"] };

export const CLIMB: Spec[] = [
  climb({ name: "Boulder 4x4", seconds: 3.2, ...ON_WALL }),
  climb({ name: "Boulder Pyramid", seconds: 3.8, ...ON_WALL }),
  climb({ name: "Warm-Up Boulder Ladder", seconds: 4.4, ...ON_WALL }),
  climb({ name: "Silent Feet Drill", seconds: 5, ...ON_WALL, secondary: ["calves", "quads", "biceps", "abs"] }),
  climb({ name: "Straight-Arm Drill", seconds: 4.4, straightArms: true, ...ON_WALL, secondary: ["quads", "glutes", "calves"] }),
  climb({ name: "Flagging Drill", seconds: 4.4, flag: true, ...ON_WALL, secondary: ["obliques", "abductors", "biceps"] }),
  climb({ name: "Down-Climbing", aka: ["Downclimbing"], flow: "down", seconds: 4.4, ...ON_WALL, secondary: ["quads", "calves", "biceps"] }),
  climb({ name: "Boulder Traverse", flow: "right", seconds: 4.4, ...ON_WALL }),
  climb({ name: "Easy Traverse", flow: "right", seconds: 5, ...ON_WALL }),
  climb({ name: "ARC Training", aka: ["ARC"], flow: "right", seconds: 5.4, ...ON_WALL }),
  climb({ name: "Route Laps", rope: true, seconds: 4.4, ...ON_WALL }),
  climb({ name: "Route Intervals", rope: true, seconds: 3.8, ...ON_WALL }),
  climb({ name: "Circuit Board Laps", board: "circuit", seconds: 3.8, ...ON_WALL }),
  climb({ name: "Campus Board Ladder", board: "campus", period: 44, seconds: 2.6, primary: ["forearms", "lats", "biceps"], secondary: ["upper_back", "abs", "delts_rear"] }),
  climb({ name: "Foot-On Campusing", aka: ["Feet-On Campusing"], board: "campus", kicker: true, period: 44, seconds: 3, primary: ["forearms", "lats"], secondary: ["biceps", "upper_back", "calves"] }),
  climb({ name: "Campus Board Bumps", board: "campus", period: 24, seconds: 2.2, primary: ["forearms", "lats", "biceps"], secondary: ["upper_back", "abs"] }),
  limitBouldering,
  hang({ name: "Dead Hang", bar: true, primary: ["forearms"], secondary: ["lats", "upper_back", "traps"] }),
  hang({ name: "Belt-Weighted Dead Hang", aka: ["Weighted Dead Hang", "Weighted Hang"], bar: true, belt: true, primary: ["forearms"], secondary: ["lats", "upper_back", "traps"] }),
  towelDeadHang,
  towelPullUp,
  hang({ name: "Hangboard Max Hangs", aka: ["Max Hangs"], weight: true }),
  hang({ name: "Hangboard Repeaters", aka: ["Repeaters"], repeaters: true }),
  hang({ name: "Half-Crimp Hang", aka: ["Half Crimp Hang"] }),
  hang({ name: "Open-Hand Hang", aka: ["Open Hand Hang"] }),
  hang({ name: "Three-Finger Drag", aka: ["Three Finger Drag"] }),
  hang({ name: "Two-Finger Pocket Hang", aka: ["Two Finger Pocket Hang"] }),
  oneArmAssisted,
  oneArmHang,
  feetOnHangRamp,
  pinchBlockLift,
  gripTrainerSqueeze,
  wristRoller,
  thickGripWristRoller,
  tennisBallSqueeze,
  riceBucket,
  offsetPullUp,
  assistedOneArm,
  oneArmPullUp,
  archerPullUp,
  typewriter,
  lockOff({ name: "Lock-Off Hold", aka: ["Lock Off"] }),
  lockOff({ name: "Frenchies", frenchies: true }),
  cutLoose,
  scapularPullUp,
];


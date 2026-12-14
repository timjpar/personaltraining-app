// Browser-safe: which exercises also have a turnable 3D view, and how to stage
// it. The motion comes from the same spec as the flat drawing; model3d.ts
// builds the body in 3D from it, with the across-the-body form the drawing
// can't show.
//
// Only movements that turn the body over, where a fixed side view can't show
// which way it's going, are worth one. Each lists its own phases, named by the
// trunk angle the drawing reaches (0 upright, 180 upside down, 360 upright
// again after a full turn), so a negative that plays the move backwards still
// names each phase correctly.

import { ANIMATION_ALIASES } from "./index";
import type { Camera } from "./solid";
import { animationSlug } from "./slug";

export type BarStage = {
  kind?: "bar";
  // The bar, in drawing units (x forward, y down, the floor at 0).
  bar: { x: number; y: number };
  // One hand on the bar; the far arm swings free, out to the side.
  oneArm?: boolean;
  // Read in order: the first whose `below` is above the trunk angle names it.
  phases: { below: number; label: string }[];
};

// Face down on the floor, built as solid shapes with full hands (solid.ts).
// The phases are named by how far through the move a frame is, 0..1, and
// the camera is where both the view and the animated drawing start.
export type ProneStage = {
  kind: "prone";
  camera: Camera;
  phases: { below: number; label: string }[];
};

export type ThreeDStage = BarStage | ProneStage;

const PULLOVER_PHASES: ThreeDStage["phases"] = [
  { below: 20, label: "Hang from the bar" },
  { below: 100, label: "Lift straight legs up to the bar" },
  { below: 176, label: "Swing the legs sideways, turning round the arm" },
  { below: 200, label: "Hips on the bar, legs over it" },
  { below: 300, label: "Turn over the bar on the hips" },
  { below: Infinity, label: "Push up into support on top" },
];

const SIDE_BAR = { x: 6, y: -236 };

export const STAGES: Record<string, ThreeDStage> = {
  "bar-pullover": { bar: SIDE_BAR, phases: PULLOVER_PHASES },
  "one-arm-pullover": { bar: SIDE_BAR, oneArm: true, phases: PULLOVER_PHASES },
  "one-arm-pullover-negative": { bar: SIDE_BAR, oneArm: true, phases: PULLOVER_PHASES },
  // Reel DYoDNjBNGQD. Seen from behind the feet and above, as the reel films
  // it; the hands are the point, so the palms are yellow.
  "angel-and-devil": {
    kind: "prone",
    camera: { yaw: 90, pitch: 62 },
    phases: [
      { below: 0.1, label: "Devil: hands crossed on the low back, palms up" },
      { below: 0.3, label: "Arms long by the hips, palms still up" },
      { below: 0.52, label: "Sweep out to a T, palms turn down" },
      { below: 0.78, label: "Up into a Y, palms turn toward the feet" },
      { below: 0.93, label: "Elbows bend, forearms up beside the head" },
      { below: Infinity, label: "Angel: hands crossed over the head, palms up" },
    ],
  },
  "book-mobility": {
    kind: "prone",
    camera: { yaw: 135, pitch: 55 },
    phases: [
      { below: 0.1, label: "Left book overhead, right book by the hip, palms down" },
      { below: 0.38, label: "Elbows lift, the books come up on edge" },
      { below: 0.62, label: "The books pass over the shoulder blades" },
      { below: 0.9, label: "Down to the floor on the far side" },
      { below: Infinity, label: "Swapped: left book by the hip, right overhead, palms down" },
    ],
  },
};

// Bump when the 3D frames change, as ANIMATION_VERSION is for the drawings.
export const MODEL_VERSION = 5;

export function threeDFor(name: string): { slug: string; src: string; stage: ThreeDStage } | null {
  const asked = animationSlug(name);
  const slug = ANIMATION_ALIASES[asked] ?? asked;
  const stage = STAGES[slug];
  if (!stage) return null;
  return { slug, src: `/exercise-animations/${slug}.3d.json?v=${MODEL_VERSION}`, stage };
}

// The frames the server sends: every joint already placed in 3D (see
// model3d.ts), in drawing units: x forward, y down, z toward the person's
// right. "N" is the arm that holds the bar; on a one-arm move "F" is the free
// arm. Plus the trunk angle that names the phase.
export type ModelPoint = [number, number, number];
export type ModelFrame = {
  torso: number;
  shoulderN: ModelPoint;
  shoulderF: ModelPoint;
  hipN: ModelPoint;
  hipF: ModelPoint;
  hip: ModelPoint;
  lumbar: ModelPoint;
  neck: ModelPoint;
  head: ModelPoint;
  // A point on the front of the head, so the viewer can tell which way the
  // body faces.
  face: ModelPoint;
  elbowN: ModelPoint;
  wristN: ModelPoint;
  handN: ModelPoint;
  elbowF: ModelPoint;
  wristF: ModelPoint;
  handF: ModelPoint;
  kneeN: ModelPoint;
  ankleN: ModelPoint;
  toeN: ModelPoint;
  kneeF: ModelPoint;
  ankleF: ModelPoint;
  toeF: ModelPoint;
};
export type Model = {
  mode: "alternate" | "loop";
  // One full rep; for "alternate", there and back.
  seconds: number;
  frames: ModelFrame[];
};

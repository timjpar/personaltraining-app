"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ProneStage } from "@/lib/exercise-anim/three-d";
import {
  frameAt,
  handCentre,
  makeView,
  paint,
  PAINT,
  palmWord,
  phaseAt,
  sceneFor,
  scenePoints,
  type Op,
  type P3,
  type SolidModel,
} from "@/lib/exercise-anim/solid";
import { SpinWheel, Transport, wrap, type Speed } from "./ThreeDControls";

// A face-down movement in 3D, where the hands are the point: each has a
// yellow palm, a back with nails, and fingers, so which way it faces reads
// from any angle, and a line under the view says it in words. Turn it with
// the wheel or by dragging, follow one hand up close, slow it down, or scrub.

const PLATE = "#f4f6f5";
const GRID = "rgba(95,105,102,0.16)";

type Focus = "body" | "L" | "R";
const FOCUS: { k: Focus; label: string }[] = [
  { k: "body", label: "Whole body" },
  { k: "L", label: "Left hand" },
  { k: "R", label: "Right hand" },
];

function drawOps(ctx: CanvasRenderingContext2D, ops: Op[], solid?: string) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const o of ops) {
    if (o.t === "cap") {
      ctx.beginPath();
      ctx.moveTo(o.a[0], o.a[1]);
      ctx.lineTo(o.b[0], o.b[1]);
      if (o.edge && !solid) {
        ctx.strokeStyle = o.edge;
        ctx.lineWidth = o.w + 1.6;
        ctx.stroke();
      }
      ctx.strokeStyle = solid ?? o.fill;
      ctx.lineWidth = o.w;
      ctx.stroke();
    } else if (o.t === "dot") {
      if (o.edge && !solid) {
        ctx.fillStyle = o.edge;
        ctx.beginPath();
        ctx.arc(o.c[0], o.c[1], o.r + 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = solid ?? o.fill;
      ctx.beginPath();
      ctx.arc(o.c[0], o.c[1], Math.max(0.4, o.r), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      o.p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = solid ?? o.fill;
      ctx.fill();
      if (o.edge && !solid) {
        ctx.strokeStyle = o.edge;
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
    }
  }
}

export function ExerciseProne3D({ src, stage, name }: { src: string; stage: ProneStage; name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const shade = useRef<HTMLCanvasElement | null>(null);
  const [model, setModel] = useState<SolidModel | null>(null);
  const [failed, setFailed] = useState(false);
  // Opens where the reel's camera is.
  const [yaw, setYaw] = useState(stage.camera.yaw);
  const [pitch, setPitch] = useState(stage.camera.pitch);
  const [focus, setFocus] = useState<Focus>("body");
  // Respect a reader who asked for less motion: start paused. Only ever
  // rendered in the browser (inside an opened dialog).
  const [playing, setPlaying] = useState(
    () => typeof window === "undefined" || !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
  );
  const [speed, setSpeed] = useState<Speed>(0.5);
  // Time through one rep, 0..1.
  const [u, setU] = useState(0);

  useEffect(() => {
    let live = true;
    fetch(src)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((m: SolidModel) => live && setModel(m))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [src]);

  useEffect(() => {
    if (!playing || !model) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setU((x) => (x + (dt * speed) / model.seconds) % 1);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, model, speed]);

  // Frame the upper body over the whole rep once, so the camera doesn't
  // breathe as the arms move. The legs may run off the edge, as in the reel.
  const fit = useMemo(() => {
    if (!model) return null;
    const lo: P3 = [Infinity, Infinity, Infinity];
    const hi: P3 = [-Infinity, -Infinity, -Infinity];
    const pts: P3[] = [];
    for (const f of model.frames) {
      for (const q of scenePoints(sceneFor(model, f))) {
        if (q[0] < -8) continue;
        pts.push(q);
        for (let i = 0; i < 3; i++) {
          lo[i] = Math.min(lo[i], q[i]);
          hi[i] = Math.max(hi[i], q[i]);
        }
      }
    }
    const c: P3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
    let r = 0;
    for (const q of pts) r = Math.max(r, Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]));
    return { c, r: r * 1.02 };
  }, [model]);

  const frame = model ? frameAt(model, phaseAt(model.mode, u)) : null;

  const draw = useCallback(() => {
    const el = canvas.current;
    if (!el || !model || !fit || !frame) return;
    const dpr = window.devicePixelRatio || 1;
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (el.width !== Math.round(w * dpr)) el.width = Math.round(w * dpr);
    if (el.height !== Math.round(h * dpr)) el.height = Math.round(h * dpr);
    const ctx = el.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = PLATE;
    ctx.fillRect(0, 0, w, h);

    const scene = sceneFor(model, frame);
    const near = focus === "body" ? null : handCentre(scene, focus);
    const view = near ? makeView({ yaw, pitch }, near, 21, w, h) : makeView({ yaw, pitch }, fit.c, fit.r, w, h);
    const ops = paint(view, scene);

    // A floor grid round the mat, so the room stays put as the view turns.
    if (!near) {
      ctx.lineWidth = 1;
      ctx.strokeStyle = GRID;
      for (let i = -7; i <= 7; i++) {
        for (const [a, b] of [
          [
            [i * 20, 0, -140],
            [i * 20, 0, 140],
          ],
          [
            [-140, 0, i * 20],
            [140, 0, i * 20],
          ],
        ] as [P3, P3][]) {
          const pa = project(view, a);
          const pb = project(view, b);
          ctx.beginPath();
          ctx.moveTo(pa[0], pa[1]);
          ctx.lineTo(pb[0], pb[1]);
          ctx.stroke();
        }
      }
    }
    drawOps(ctx, ops.floor);

    // Shadows: painted solid on their own layer, then laid down faintly, so
    // where two overlap the floor doesn't go darker.
    if (!shade.current) shade.current = document.createElement("canvas");
    const sc = shade.current;
    if (sc.width !== el.width || sc.height !== el.height) {
      sc.width = el.width;
      sc.height = el.height;
    }
    const sx = sc.getContext("2d");
    if (sx) {
      sx.setTransform(1, 0, 0, 1, 0, 0);
      sx.clearRect(0, 0, sc.width, sc.height);
      sx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawOps(sx, ops.shadows, "#1c2422");
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 0.14;
      ctx.drawImage(sc, 0, 0);
      ctx.restore();
    }
    drawOps(ctx, ops.body);
  }, [model, fit, frame, focus, yaw, pitch]);

  useEffect(() => {
    draw();
  }, [draw]);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ro = new ResizeObserver(() => draw());
    ro.observe(el);
    return () => ro.disconnect();
  }, [draw]);

  // Drag the figure: across turns it, up and down tips the view (all the
  // way to looking straight down on the back).
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, yaw, pitch };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    setYaw(wrap(d.yaw + (e.clientX - d.x) * 0.6));
    setPitch(Math.max(-5, Math.min(88, d.pitch + (e.clientY - d.y) * 0.4)));
  };
  const onUp = () => {
    drag.current = null;
  };

  const phaseIndex = frame ? stage.phases.findIndex((ph) => frame.s < ph.below) : 0;
  const phase = stage.phases[Math.max(0, phaseIndex)];
  const palms = frame ? { L: palmWord(frame.L, "L"), R: palmWord(frame.R, "R") } : null;
  const books = Boolean(model?.frames[0]?.bookL);

  if (failed) {
    return <p className="px-1 py-8 text-center text-sm text-ink-soft">The 3D view didn&rsquo;t load. The drawing is still there under 2D.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <canvas
          ref={canvas}
          role="img"
          aria-label={`${name} in 3D. ${phase?.label ?? ""}${palms ? `. Left palm ${palms.L}, right palm ${palms.R}.` : ""}`}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          className="block aspect-square w-full cursor-grab touch-none rounded-[var(--radius-sm)] border border-line active:cursor-grabbing"
          style={{ background: PLATE }}
        />
        {!model && <p className="absolute inset-0 grid place-items-center text-sm text-ink-soft">Loading 3D…</p>}
        {model && (
          <p
            aria-live="polite"
            className="pointer-events-none absolute left-2 top-2 max-w-[84%] rounded-[var(--radius-sm)] bg-white/85 px-2 py-1 text-[13px] font-medium leading-snug text-[#1f2624] shadow-sm"
          >
            <span className="mr-1.5 tabular-nums text-[#5f6966]">
              {phaseIndex + 1}/{stage.phases.length}
            </span>
            {phase.label}
          </p>
        )}
        {palms && (
          <p className="pointer-events-none absolute inset-x-2 bottom-2 flex flex-wrap justify-center gap-x-3 gap-y-1 rounded-[var(--radius-sm)] bg-white/85 px-2 py-1 text-[13px] leading-snug text-[#1f2624] shadow-sm">
            <PalmChip band={PAINT.bandL} side="Left" word={palms.L} />
            <PalmChip band={PAINT.bandR} side="Right" word={palms.R} />
          </p>
        )}
      </div>

      <div role="group" aria-label="Follow" className="inline-flex self-start overflow-hidden rounded-[var(--radius-sm)] border border-line">
        {FOCUS.map(({ k, label }) => (
          <button
            key={k}
            type="button"
            aria-pressed={focus === k}
            onClick={() => setFocus(k)}
            className={
              "h-9 px-3 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-jade " +
              (focus === k ? "bg-jade/15 font-semibold text-ink" : "text-ink-soft hover:text-ink")
            }
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-3">
        <SpinWheel yaw={yaw} onYaw={setYaw} />
        <Transport playing={playing} onPlaying={setPlaying} speed={speed} onSpeed={setSpeed} u={u} onScrub={setU} />
      </div>

      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-soft">
        <Swatch fill={PAINT.palm} edge="#8a6a0c" label="Palm" />
        <Swatch fill={PAINT.back} edge="#5f6966" label="Back of the hand (nails)" nail />
        <Swatch fill={PAINT.works} edge="#a92a22" label="Shoulder blades" />
        {books && <Swatch fill={PAINT.book} edge="#1b2534" label="Book" />}
        <span>Drag the figure or turn the wheel to look around.</span>
      </p>
    </div>
  );
}

// World point → screen, for the floor grid.
function project(view: ReturnType<typeof makeView>, q: P3): [number, number] {
  const x = q[0] - view.c[0];
  const y = q[1] - view.c[1];
  const z = q[2] - view.c[2];
  const x1 = x * view.cy + z * view.sy;
  const z1 = -x * view.sy + z * view.cy;
  const y2 = y * view.cp - z1 * view.sp;
  const z2 = y * view.sp + z1 * view.cp;
  const k = view.dist / Math.max(1, view.dist - z2);
  return [view.w / 2 + x1 * k * view.scale, view.h / 2 - y2 * k * view.scale];
}

function PalmChip({ band, side, word }: { band: string; side: string; word: string }) {
  const up = word === "up";
  const down = word === "down";
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: band }} />
      <span>
        {side} palm{" "}
        <strong className="font-semibold" style={{ color: up ? "#8a6a0c" : down ? "#3f4644" : "#1f2624" }}>
          {word}
        </strong>
      </span>
    </span>
  );
}

function Swatch({ fill, edge, label, nail }: { fill: string; edge: string; label: string; nail?: boolean }) {
  return (
    <span className="flex items-center gap-1.5">
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
        <rect x="1" y="1" width="10" height="10" rx="2.5" fill={fill} stroke={edge} strokeWidth="1" />
        {nail && <rect x="4" y="2.6" width="4" height="3.4" rx="1.2" fill="#fff" stroke={edge} strokeWidth="0.6" />}
      </svg>
      {label}
    </span>
  );
}

"use client";

import { useRef } from "react";

// The controls every turnable 3D view shares: a dial to spin the camera, and
// play, speed and a scrubber for the rep.

export const SPEEDS = [1, 0.5, 0.25] as const;
export type Speed = (typeof SPEEDS)[number];

export const wrap = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;

const KNOB = "#2f8f7a";

// A dial for the camera: drag the knob round, or use the arrow keys. The top
// of the wheel is the flat side view the 2D drawing shows.
export function SpinWheel({ yaw, onYaw }: { yaw: number; onYaw: (deg: number) => void }) {
  const ref = useRef<SVGSVGElement>(null);
  const turning = useRef(false);
  const angleFrom = (e: React.PointerEvent) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return yaw;
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    return wrap((Math.atan2(dx, -dy) * 180) / Math.PI);
  };
  const knob = ((yaw - 90) * Math.PI) / 180;
  const R = 26;
  return (
    <svg
      ref={ref}
      width="72"
      height="72"
      viewBox="-36 -36 72 72"
      role="slider"
      tabIndex={0}
      aria-label="Spin the view"
      aria-valuemin={-180}
      aria-valuemax={180}
      aria-valuenow={Math.round(yaw)}
      aria-valuetext={`${Math.round(yaw)} degrees`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        turning.current = true;
        onYaw(angleFrom(e));
      }}
      onPointerMove={(e) => turning.current && onYaw(angleFrom(e))}
      onPointerUp={() => (turning.current = false)}
      onPointerCancel={() => (turning.current = false)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
          e.preventDefault();
          onYaw(wrap(yaw - 15));
        } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
          e.preventDefault();
          onYaw(wrap(yaw + 15));
        }
      }}
      className="shrink-0 cursor-grab touch-none rounded-full text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jade active:cursor-grabbing"
    >
      <circle r="33" fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="6" />
      {Array.from({ length: 24 }, (_, i) => {
        const a = (i * 15 * Math.PI) / 180;
        const long = i % 6 === 0;
        return (
          <line
            key={i}
            x1={Math.sin(a) * (long ? 22 : 24)}
            y1={-Math.cos(a) * (long ? 22 : 24)}
            x2={Math.sin(a) * 28}
            y2={-Math.cos(a) * 28}
            stroke="currentColor"
            strokeOpacity={long ? 0.5 : 0.25}
            strokeWidth={long ? 1.4 : 1}
          />
        );
      })}
      <circle cx={Math.cos(knob) * R} cy={Math.sin(knob) * R} r="6.5" fill={KNOB} stroke="#fff" strokeWidth="1.5" />
      <text y="4" textAnchor="middle" fontSize="10" fontWeight="600" fill="currentColor" fillOpacity="0.7">
        3D
      </text>
    </svg>
  );
}

// Play or pause, the speed, and a scrubber through one rep (0..1).
export function Transport({
  playing,
  onPlaying,
  speed,
  onSpeed,
  u,
  onScrub,
}: {
  playing: boolean;
  onPlaying: (play: boolean) => void;
  speed: Speed;
  onSpeed: (s: Speed) => void;
  u: number;
  onScrub: (u: number) => void;
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onPlaying(!playing)}
          aria-label={playing ? "Pause" : "Play"}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-sm)] border border-line text-ink transition-colors hover:border-jade/60 focus-visible:outline-2 focus-visible:outline-jade"
        >
          {playing ? (
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
              <rect x="2" y="1.5" width="2.8" height="9" rx="0.6" fill="currentColor" />
              <rect x="7.2" y="1.5" width="2.8" height="9" rx="0.6" fill="currentColor" />
            </svg>
          ) : (
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
              <path d="M3 1.5L10.5 6L3 10.5Z" fill="currentColor" />
            </svg>
          )}
        </button>
        <div role="group" aria-label="Speed" className="flex overflow-hidden rounded-[var(--radius-sm)] border border-line">
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={speed === s}
              onClick={() => onSpeed(s)}
              className={
                "h-9 px-2.5 text-xs tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-jade " +
                (speed === s ? "bg-jade/15 font-semibold text-ink" : "text-ink-soft hover:text-ink")
              }
            >
              {s === 1 ? "1×" : s === 0.5 ? "½×" : "¼×"}
            </button>
          ))}
        </div>
      </div>
      <input
        type="range"
        min={0}
        max={1000}
        value={Math.round(u * 1000)}
        onChange={(e) => {
          onPlaying(false);
          onScrub(Number(e.target.value) / 1000);
        }}
        aria-label="Scrub through the rep"
        className="w-full accent-[var(--color-jade,#2f8f7a)]"
      />
    </div>
  );
}

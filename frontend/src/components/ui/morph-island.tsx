"use client";

/*
 * Morph island (after the 21st.dev "morph-island"), reshaped as a MacBook
 * notch in UNZUR's colours: it hangs from the top edge (square top, rounded
 * bottom, little concave "ears" where it meets the edge), rests as the brand
 * eye, and springs open for whatever just happened on the site.
 */

import { AnimatePresence, motion, MotionConfig, type MotionValue } from "motion/react";
import { useEffect, useId, useState } from "react";
import { BALL, OPENING, PUPIL } from "@/components/brand/logo-paths";
import type { IslandEvent } from "@/components/island/island-context";
import { cn } from "@/lib/utils";

/* ---------- odometer ---------- */

function Reel({ digit, lh }: { digit: number; lh: number }) {
  return (
    <span className="inline-block overflow-hidden align-top" style={{ height: lh }}>
      <motion.span
        className="flex flex-col"
        initial={false}
        animate={{ y: -digit * lh }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      >
        {Array.from({ length: 10 }).map((_, d) => (
          <span key={d} className="block text-center" style={{ height: lh, lineHeight: `${lh}px` }}>
            {d}
          </span>
        ))}
      </motion.span>
    </span>
  );
}

export function Odometer({ value, size = 15 }: { value: number; size?: number }) {
  const lh = Math.round(size * 1.2);
  const chars = String(value).padStart(3, " ").split("");
  return (
    <span className="inline-flex tabular-nums" style={{ fontSize: size, height: lh }} role="img" aria-label={`${value}%`}>
      <span aria-hidden className="inline-flex select-none">
        {chars.map((c, i) =>
          c === " " ? (
            <span key={chars.length - i} className="inline-block w-[0.6em]" />
          ) : (
            <Reel key={chars.length - i} digit={Number(c)} lh={lh} />
          ),
        )}
        <span style={{ lineHeight: `${lh}px` }}>%</span>
      </span>
    </span>
  );
}

/* ---------- pieces ---------- */

/** The brand eye; its pupil follows `look` (-1 … 1), set by the pointer or the idle glance. */
function NotchEye({ look, className }: { look: MotionValue<number>; className?: string }) {
  const mask = `ne${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg viewBox="313 0 74 71" fill="currentColor" aria-hidden className={className}>
      <mask id={mask} maskUnits="userSpaceOnUse" x="300" y="0" width="100" height="72">
        <rect x="300" y="0" width="100" height="72" fill="#fff" />
        <motion.path
          d={OPENING}
          fill="#000"
          style={{ transformBox: "fill-box", transformOrigin: "center" }}
          animate={{ scaleY: [1, 1, 0.06, 1, 1] }}
          transition={{ duration: 6, times: [0, 0.86, 0.9, 0.94, 1], repeat: Infinity, ease: "easeInOut" }}
        />
      </mask>
      <path d={BALL} mask={`url(#${mask})`} />
      <motion.circle cx={PUPIL.x} cy={PUPIL.y} r="12" style={{ x: look }} />
    </svg>
  );
}

function Check({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
      <motion.path d="M5 12.5 10 17.5 19 7.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45, delay: 0.3, ease: "easeOut" }} />
    </svg>
  );
}

/** Pops in with a little overshoot, the way the island's badges do. */
function Badge({ tone, children }: { tone: "ok" | "out" | "error"; children: React.ReactNode }) {
  return (
    <motion.span
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-full",
        tone === "ok" && "bg-blue text-haze shadow-[0_0_24px_-4px_rgba(27,68,255,0.9)]",
        tone === "out" && "bg-haze/15 text-haze",
        tone === "error" && "bg-[#e5484d] text-white",
      )}
      initial={{ scale: 0 }}
      animate={{ scale: [0, 1.2, 1], transition: { duration: 0.5, delay: 0.15 } }}
    >
      {children}
    </motion.span>
  );
}

/** Counts up while working (it never claims 100% before the real answer arrives). */
function useFakeProgress(active: boolean) {
  const [p, setP] = useState(0);
  useEffect(() => {
    if (!active) return;
    const iv = window.setInterval(() => setP((v) => Math.min(94, v + Math.max(1, (94 - v) * 0.12))), 180);
    return () => {
      window.clearInterval(iv);
      setP(0);
    };
  }, [active]);
  return Math.round(p);
}

/* ---------- island ---------- */

type Shape = "hidden" | "idle" | "page" | "toast" | "result" | "progress";

const SIZES: Record<Shape, { width: number; height: number; radius: number }> = {
  hidden: { width: 128, height: 0, radius: 0 },
  idle: { width: 128, height: 34, radius: 17 },
  page: { width: 220, height: 38, radius: 19 },
  result: { width: 320, height: 54, radius: 24 },
  toast: { width: 372, height: 66, radius: 26 },
  progress: { width: 372, height: 66, radius: 26 },
};

const content = {
  initial: { opacity: 0, filter: "blur(6px)", scale: 0.96 },
  animate: { opacity: 1, filter: "blur(0px)", scale: 1, transition: { duration: 0.35, delay: 0.12 } },
  exit: { opacity: 0, filter: "blur(6px)", scale: 0.96, transition: { duration: 0.15 } },
};

export interface MorphIslandProps {
  /** What to show; null rests on the eye (or hides when `resting` is false). */
  event: (IslandEvent & { id: number }) | null;
  /** Show the resting eye when nothing is happening (off while the full header is on screen). */
  resting: boolean;
  /** Pupil position for the resting eye, -1 (left) … 1 (right), in logo units ×12. */
  look: MotionValue<number>;
  /** Tap on an open island (e.g. "Added to cart" opens the cart). */
  onPress?: () => void;
  /** Accessible label for the tap action. */
  pressLabel?: string;
  className?: string;
}

export function MorphIsland({ event, resting, look, onPress, pressLabel, className }: MorphIslandProps) {
  const shape: Shape = !event
    ? resting
      ? "idle"
      : "hidden"
    : event.kind === "added" || event.kind === "removed"
      ? "toast"
      : event.kind === "progress"
        ? "progress"
        : event.kind === "page"
          ? "page"
          : "result";
  const s = SIZES[shape];
  const progress = useFakeProgress(event?.kind === "progress");
  const pressable = !!onPress && !!event && event.kind !== "progress";

  return (
    <MotionConfig transition={{ type: "spring", bounce: 0.22, duration: 0.6 }}>
      <motion.div
        role="status"
        aria-live="polite"
        className={cn("relative max-w-[calc(100vw-24px)] bg-night text-haze shadow-[0_18px_40px_-18px_rgba(5,6,15,0.7)]", className)}
        initial={false}
        animate={{
          width: s.width,
          height: s.height,
          borderBottomLeftRadius: s.radius,
          borderBottomRightRadius: s.radius,
        }}
      >
        {/* The concave corners where the notch meets the top edge (hidden while folded away). */}
        <motion.span
          aria-hidden
          className="pointer-events-none absolute top-0 -left-3 size-3"
          style={{ background: "radial-gradient(circle at 0 100%, transparent 11.5px, var(--color-night) 12px)" }}
          animate={{ opacity: shape === "hidden" ? 0 : 1 }}
        />
        <motion.span
          aria-hidden
          className="pointer-events-none absolute top-0 -right-3 size-3"
          style={{ background: "radial-gradient(circle at 100% 100%, transparent 11.5px, var(--color-night) 12px)" }}
          animate={{ opacity: shape === "hidden" ? 0 : 1 }}
        />

        <div className="absolute inset-0 overflow-hidden" style={{ borderRadius: `0 0 ${s.radius}px ${s.radius}px` }}>
          {pressable && (
            <button type="button" onClick={onPress} aria-label={pressLabel} className="absolute inset-0 z-10 cursor-pointer" />
          )}
          <AnimatePresence initial={false} mode="popLayout">
            {shape === "idle" && (
              <motion.div key="idle" {...content} className="absolute inset-0 grid place-items-center">
                <NotchEye look={look} className="h-[15px] w-auto text-haze" />
              </motion.div>
            )}

            {event?.kind === "page" && (
              <motion.div key={`page-${event.id}`} {...content} className="absolute inset-0 flex items-center justify-center gap-2.5 px-4">
                <NotchEye look={look} className="h-3.5 w-auto shrink-0 text-pale" />
                <span className="truncate text-[13px] font-semibold tracking-wide text-haze/90">{event.title}</span>
              </motion.div>
            )}

            {(event?.kind === "added" || event?.kind === "removed") && (
              <motion.div key={`toast-${event.id}`} {...content} className="absolute inset-0 flex items-center gap-3 pr-4 pl-2.5">
                {event.image ? (
                  // eslint-disable-next-line @next/next/no-img-element -- tiny thumbnail of an already loaded product photo
                  <img src={event.image} alt="" className="size-[46px] shrink-0 rounded-[14px] bg-haze object-cover" />
                ) : (
                  <span className="grid size-[46px] shrink-0 place-items-center rounded-[14px] bg-haze/10">
                    <NotchEye look={look} className="h-4 w-auto text-haze" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold text-haze">{event.title}</p>
                  {event.detail && (
                    <p dir="auto" className="truncate text-[12.5px] text-haze/55">
                      {event.detail}
                    </p>
                  )}
                </div>
                <Badge tone={event.kind === "added" ? "ok" : "out"}>
                  {event.kind === "added" ? (
                    <Check className="size-4" />
                  ) : (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden className="size-4">
                      <path d="M6 12h12" />
                    </svg>
                  )}
                </Badge>
              </motion.div>
            )}

            {(event?.kind === "success" || event?.kind === "error") && (
              <motion.div key={`result-${event.id}`} {...content} className="absolute inset-0 flex items-center gap-3 pr-5 pl-2.5">
                <Badge tone={event.kind === "success" ? "ok" : "error"}>
                  {event.kind === "success" ? (
                    <Check className="size-4" />
                  ) : (
                    <span className="text-[15px] font-bold leading-none">!</span>
                  )}
                </Badge>
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-semibold text-haze">{event.title}</p>
                  {event.detail && (
                    <p dir="auto" className="truncate text-[12px] text-haze/55">
                      {event.detail}
                    </p>
                  )}
                </div>
              </motion.div>
            )}

            {event?.kind === "progress" && (
              <motion.div key={`progress-${event.id}`} {...content} className="absolute inset-0 flex items-center gap-3 px-3">
                <span className="grid size-[46px] shrink-0 place-items-center rounded-[14px] bg-blue/25">
                  <motion.span animate={{ scale: [1, 1.12, 1] }} transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}>
                    <NotchEye look={look} className="h-4 w-auto text-haze" />
                  </motion.span>
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-[14px] font-semibold text-haze/90">{event.title}</span>
                    <span className="shrink-0 text-haze/90">
                      <Odometer value={progress} size={14} />
                    </span>
                  </div>
                  <div className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-haze/15">
                    <motion.div
                      className="h-full origin-left rounded-full bg-blue"
                      animate={{ scaleX: progress / 100 }}
                      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                    />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </MotionConfig>
  );
}

export default MorphIsland;

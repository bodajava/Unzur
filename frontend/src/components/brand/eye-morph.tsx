"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useState } from "react";
import { BALL, LETTERS, LOGO_BOX, OPENING, PUPIL } from "./logo-paths";

/** The eye alone and the whole wordmark, as viewBoxes of the same drawing. */
const EYE_BOX = { x: 313, y: 0, w: 74, h: 71 };
const WORD_BOX = { x: 0, y: 0, w: LOGO_BOX.width, h: LOGO_BOX.height };
const box = (b: typeof EYE_BOX) => `${b.x} ${b.y} ${b.w} ${b.h}`;

/** One loop: look around as an eye, open into UNZUR, look again, fold back. */
const EYE_MS = 3400;
const WORD_MS = 3200;

const SPRING = { type: "spring", bounce: 0.18, duration: 0.8 } as const;

/** Glance left, then right, then back (pupil offsets in logo units). */
const LOOK = { x: [0, 0, -12, -12, 12, 12, 0], times: [0, 0.12, 0.28, 0.48, 0.64, 0.84, 1] };

/**
 * The brand eye that, every few seconds, opens into the full UNZUR wordmark
 * (the eye is the dot of its N) and folds back into the eye. Height comes
 * from `className` (e.g. h-6); the width follows the shape.
 */
export function EyeMorph({ className, title }: { className?: string; title?: string }) {
  const reduce = useReducedMotion();
  const [word, setWord] = useState(false);
  const [cycle, setCycle] = useState(0);
  const mask = `eye${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  useEffect(() => {
    if (reduce) return;
    const timer = window.setTimeout(
      () => {
        setWord((w) => !w);
        setCycle((c) => c + 1);
      },
      word ? WORD_MS : EYE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [word, reduce]);

  const current = word ? WORD_BOX : EYE_BOX;

  return (
    <motion.svg
      fill="currentColor"
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
      initial={false}
      animate={{ viewBox: box(current), aspectRatio: current.w / current.h }}
      transition={SPRING}
      style={{ width: "auto", overflow: "visible" }}
    >
      {LETTERS.map((d, i) => (
        <motion.path
          key={i}
          d={d}
          fillRule="evenodd"
          initial={false}
          animate={word ? { opacity: 1, y: 0, filter: "blur(0px)" } : { opacity: 0, y: 40, filter: "blur(6px)" }}
          transition={{ ...SPRING, delay: word ? 0.08 + i * 0.05 : (LETTERS.length - i) * 0.03 }}
        />
      ))}
      <mask id={mask} maskUnits="userSpaceOnUse" x="300" y="0" width="100" height="72">
        <rect x="300" y="0" width="100" height="72" fill="#fff" />
        <path d={OPENING} fill="#000" />
      </mask>
      <path d={BALL} mask={`url(#${mask})`} />
      <motion.circle
        key={cycle}
        cx={PUPIL.x}
        cy={PUPIL.y}
        r="12"
        initial={{ x: 0 }}
        animate={reduce ? { x: 0 } : { x: LOOK.x }}
        transition={{ duration: 2.6, times: LOOK.times, ease: "easeInOut", delay: word ? 0.9 : 0.2 }}
      />
    </motion.svg>
  );
}

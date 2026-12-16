"use client";

/*
 * Ticket confirmation (after the 21st.dev "ticket-confirmation-card"), in
 * UNZUR's colours: shown when a card payment goes through. A paper ticket
 * with punched sides, a dashed tear line, the order's details, a barcode
 * drawn from the order number, and a short burst of brand-coloured confetti.
 */

import { motion, useReducedMotion } from "motion/react";
import * as React from "react";
import { cn } from "@/lib/utils";

/* ---------- pieces ---------- */

function CheckIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <motion.path d="M5 12.5 10 17.5 19 7.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5, delay: 0.55, ease: "easeOut" }} />
    </svg>
  );
}

/** A plain card (no brand logo: we don't know the card's network). */
function CardIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="0 0 36 24" fill="none" aria-hidden>
      <rect x="0.75" y="0.75" width="34.5" height="22.5" rx="4" className="fill-blue" />
      <rect x="0.75" y="6" width="34.5" height="4" className="fill-night/70" />
      <rect x="5" y="15" width="10" height="3" rx="1.5" className="fill-haze/80" />
      <circle cx="26" cy="16.5" r="3" className="fill-pale" />
      <circle cx="29.5" cy="16.5" r="3" className="fill-haze/70" />
    </svg>
  );
}

function DashedLine() {
  return <div className="w-full border-t-2 border-dashed border-ink/15" aria-hidden="true" />;
}

function Barcode({ value }: { value: string }) {
  const bars = React.useMemo(() => {
    const seed = value.split("").reduce((a, ch) => ((a << 5) - a + ch.charCodeAt(0)) | 0, 0);
    const random = (n: number) => {
      const x = Math.sin(seed + n) * 10000;
      return x - Math.floor(x);
    };
    return Array.from({ length: 60 }, (_, i) => (random(i) > 0.7 ? 2.5 : 1.5));
  }, [value]);
  const spacing = 1.5;
  const total = bars.reduce((a, w) => a + w + spacing, 0) - spacing;
  const width = 250;
  let x = (width - total) / 2;
  return (
    <div className="flex flex-col items-center py-1">
      <svg width={width} height={64} viewBox={`0 0 ${width} 64`} aria-label={`Barcode ${value}`} className="max-w-full fill-current text-ink">
        {bars.map((w, i) => {
          const at = x;
          x += w + spacing;
          return <rect key={i} x={at} y="6" width={w} height="52" />;
        })}
      </svg>
      <p dir="ltr" className="mt-1 text-xs tracking-[0.3em] text-muted">
        {value}
      </p>
    </div>
  );
}

const CONFETTI = ["#1b44ff", "#a7b6ff", "#05060f", "#1236d9", "#232428", "#a7b6ff"];

/** Repeatable "random" in 0…1 (render must stay pure). */
const noise = (n: number) => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** Laid out once: where each piece starts, how it spins and falls. */
const PIECES = Array.from({ length: 90 }, (_, i) => ({
  left: noise(i) * 100,
  top: -20 + noise(i + 100) * 10,
  color: CONFETTI[i % CONFETTI.length],
  round: i % 3 === 0,
  rotate: noise(i + 200) * 360,
  duration: 2.5 + noise(i + 300) * 2.5,
  delay: noise(i + 400) * 1.6,
}));

/** A short burst from the top in brand colours, then it's gone (none with reduced motion). */
function Confetti() {
  const pieces = PIECES;
  return (
    <>
      <style>{`@keyframes ticket-fall{0%{transform:translateY(-10vh) rotate(0deg);opacity:1}100%{transform:translateY(110vh) rotate(720deg);opacity:0}}`}</style>
      <div className="pointer-events-none fixed inset-0 z-[60] overflow-hidden" aria-hidden="true">
        {pieces.map((p, i) => (
          <span
            key={i}
            className={cn("absolute h-4 w-2", p.round && "size-2.5 rounded-full")}
            style={{
              left: `${p.left}%`,
              top: `${p.top}%`,
              backgroundColor: p.color,
              transform: `rotate(${p.rotate}deg)`,
              animation: `ticket-fall ${p.duration}s ${p.delay}s linear forwards`,
            }}
          />
        ))}
      </div>
    </>
  );
}

/* ---------- ticket ---------- */

export interface TicketLabels {
  title: string;
  subtitle: string;
  order: string;
  amount: string;
  date: string;
  paidBy: string;
}

export interface TicketProps extends React.HTMLAttributes<HTMLDivElement> {
  /** The order number. */
  ticketId: string;
  /** Already formatted (e.g. "1,000 EGP"). */
  amount: string;
  date: Date;
  cardHolder: string;
  /** Under the name, e.g. "Card · Paymob". */
  method: string;
  barcodeValue: string;
  labels: TicketLabels;
  locale?: string;
}

export const AnimatedTicket = React.forwardRef<HTMLDivElement, TicketProps>(
  ({ className, ticketId, amount, date, cardHolder, method, barcodeValue, labels, locale = "en-GB", ...props }, ref) => {
    const reduce = useReducedMotion();
    const [confetti, setConfetti] = React.useState(false);

    React.useEffect(() => {
      if (reduce) return;
      const on = window.setTimeout(() => setConfetti(true), 150);
      const off = window.setTimeout(() => setConfetti(false), 6500);
      return () => {
        window.clearTimeout(on);
        window.clearTimeout(off);
      };
    }, [reduce]);

    const when = new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
      .format(date)
      .replace(",", " •");

    return (
      <>
        {confetti && <Confetti />}
        <motion.div
          ref={ref}
          initial={reduce ? false : { opacity: 0, scale: 0.92, y: 24 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: "spring", bounce: 0.28, duration: 0.8 }}
          className={cn(
            "relative z-10 w-full max-w-sm rounded-[1.75rem] bg-panel text-ink shadow-[0_30px_80px_-30px_rgba(27,68,255,0.45)] ring-1 ring-ink/8",
            className,
          )}
          {...(props as React.ComponentProps<typeof motion.div>)}
        >
          {/* Punched sides, in the page colour. */}
          <div className="absolute top-1/2 -left-4 size-8 -translate-y-1/2 rounded-full bg-canvas" />
          <div className="absolute top-1/2 -right-4 size-8 -translate-y-1/2 rounded-full bg-canvas" />

          <div className="flex flex-col items-center p-8 text-center">
            <motion.div
              initial={reduce ? false : { scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", bounce: 0.5, duration: 0.7, delay: 0.3 }}
              className="grid size-16 place-items-center rounded-full bg-blue text-haze shadow-[0_0_40px_-6px_rgba(27,68,255,0.9)]"
            >
              <CheckIcon className="size-8" />
            </motion.div>
            <h2 className="display mt-5 text-[2rem]">{labels.title}</h2>
            <p className="mt-1 text-sm text-muted">{labels.subtitle}</p>
          </div>

          <div className="space-y-6 px-8 pb-8">
            <DashedLine />
            <div className="grid grid-cols-2 gap-4 text-start">
              <div>
                <p className="eyebrow text-muted">{labels.order}</p>
                <p dir="ltr" className="mt-1 font-mono text-xs font-semibold whitespace-nowrap sm:text-[13px] rtl:text-right">
                  {ticketId}
                </p>
              </div>
              <div className="text-end">
                <p className="eyebrow text-muted">{labels.amount}</p>
                <p className="mt-1 text-lg font-semibold tabular-nums">{amount}</p>
              </div>
            </div>
            <div>
              <p className="eyebrow text-muted">{labels.date}</p>
              <p className="mt-1 text-sm font-semibold">{when}</p>
            </div>
            <div className="flex items-center gap-4 rounded-2xl bg-ink/[0.05] p-4">
              <CardIcon className="h-6 w-9 shrink-0" />
              <div className="min-w-0">
                <p className="eyebrow text-muted">{labels.paidBy}</p>
                <p dir="auto" className="truncate font-semibold">
                  {cardHolder}
                </p>
                <p className="text-xs text-muted">{method}</p>
              </div>
            </div>
            <DashedLine />
            <Barcode value={barcodeValue} />
          </div>
        </motion.div>
      </>
    );
  },
);

AnimatedTicket.displayName = "AnimatedTicket";

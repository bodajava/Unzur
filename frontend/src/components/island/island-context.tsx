"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

/** What the notch shows besides the resting eye. */
export type IslandEvent =
  /** Something went into the cart (photo, name, a check). */
  | { kind: "added"; title: string; detail?: string; image?: string | null }
  /** Something left the cart. */
  | { kind: "removed"; title: string; detail?: string; image?: string | null }
  /** Done: order placed, paid, coupon applied, subscribed… */
  | { kind: "success"; title: string; detail?: string }
  | { kind: "error"; title: string; detail?: string }
  /** Working on it (an odometer counts up until a result replaces it). */
  | { kind: "progress"; title: string; detail?: string }
  /** Going to another page. */
  | { kind: "page"; title: string };

type Shown = IslandEvent & { id: number };

interface IslandState {
  event: Shown | null;
  /** Show an event (replacing the current one). Progress stays until replaced; the rest leave by themselves. */
  show: (event: IslandEvent, ms?: number) => void;
  dismiss: () => void;
  /** The header has given way to the bottom dock: the notch rests at the top with its eye. */
  docked: boolean;
  setDocked: (docked: boolean) => void;
}

const DURATION: Record<IslandEvent["kind"], number> = {
  added: 3200,
  removed: 2400,
  success: 3600,
  error: 4200,
  progress: 20000,
  page: 1500,
};

const Ctx = createContext<IslandState>({
  event: null,
  show: () => {},
  dismiss: () => {},
  docked: false,
  setDocked: () => {},
});

export function IslandProvider({ children }: { children: ReactNode }) {
  const [event, setEvent] = useState<Shown | null>(null);
  const [docked, setDocked] = useState(false);
  const timer = useRef<number | null>(null);
  const seq = useRef(0);

  const dismiss = useCallback(() => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    setEvent(null);
  }, []);

  const show = useCallback(
    (next: IslandEvent, ms?: number) => {
      if (timer.current) window.clearTimeout(timer.current);
      const id = ++seq.current;
      setEvent({ ...next, id });
      timer.current = window.setTimeout(() => {
        timer.current = null;
        setEvent((e) => (e?.id === id ? null : e));
      }, ms ?? DURATION[next.kind]);
    },
    [],
  );

  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);

  const value = useMemo(() => ({ event, show, dismiss, docked, setDocked }), [event, show, dismiss, docked]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useIsland = () => useContext(Ctx);

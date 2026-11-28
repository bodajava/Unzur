"use client";

import { animate, useMotionValue, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { useCartDrawer } from "@/components/cart/cart-drawer-context";
import { MorphIsland } from "@/components/ui/morph-island";
import { useI18n } from "@/i18n/client";
import { useIsland } from "./island-context";

/** How far the pupil travels (logo units; the eye is 74 wide). */
const REACH = 12;

/**
 * The MacBook-style notch at the top of the store. Resting, it's the brand
 * eye: it follows the pointer, and when nobody moves it glances left and
 * right by itself. When something happens (added to cart, order placed,
 * payment received…) it springs open to say so; tap it to open the cart.
 */
export function Notch() {
  const { t } = useI18n();
  const { event, docked, dismiss } = useIsland();
  const { openCart } = useCartDrawer();
  const reduce = useReducedMotion();
  const look = useMotionValue(0);
  const lastMove = useRef(0);

  // Follow the pointer across the screen (desktop).
  useEffect(() => {
    if (reduce) return;
    let frame = 0;
    let x = 0;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      x = e.clientX;
      lastMove.current = performance.now();
      if (!frame) {
        frame = requestAnimationFrame(() => {
          frame = 0;
          const dx = (x - window.innerWidth / 2) / (window.innerWidth / 2);
          animate(look, Math.max(-1, Math.min(1, dx)) * REACH, { type: "spring", stiffness: 260, damping: 24 });
        });
      }
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
    };
  }, [look, reduce]);

  // Left alone, it looks around: left, right, back to the middle, every few seconds.
  useEffect(() => {
    if (reduce) return;
    const iv = window.setInterval(() => {
      if (performance.now() - lastMove.current < 2500) return;
      animate(look, [look.get(), -REACH, -REACH, REACH, REACH, 0], {
        duration: 2.4,
        times: [0, 0.18, 0.42, 0.6, 0.84, 1],
        ease: "easeInOut",
      });
    }, 5200);
    return () => window.clearInterval(iv);
  }, [look, reduce]);

  const cartEvent = event?.kind === "added" || event?.kind === "removed";

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[80] flex justify-center">
      <div className="pointer-events-auto">
        <MorphIsland
          event={event}
          resting={docked}
          look={look}
          onPress={() => {
            dismiss();
            if (cartEvent) openCart();
          }}
          pressLabel={cartEvent ? t.island.openCart : t.island.dismiss}
        />
      </div>
    </div>
  );
}

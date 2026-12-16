"use client";

import { usePathname } from "next/navigation";

const HOME_PATHS = new Set(["/", "/en", "/ar"]);

/**
 * Architectural corner square grids (top-right & bottom-left) floating weightlessly
 * in zero-gravity space across the entire storefront — strictly excluded from the Hero section.
 *
 * - `mode="global"` (mounted in `(store)/layout.tsx`): fixed viewport layer on all non-home pages
 *   (Product Details, Shop, Category, Cart, Checkout, About, Contact, Account, etc.).
 * - `mode="scoped"` (mounted inside the post-Hero wrapper on HomePage): sticky viewport layer
 *   starting strictly below the Hero section so Hero stays untouched.
 */
export function FloatingGrids({ mode = "global" }: { mode?: "global" | "scoped" }) {
  const pathname = usePathname();
  if (mode === "global" && pathname && HOME_PATHS.has(pathname)) {
    return null;
  }

  const containerClass =
    mode === "scoped"
      ? "pointer-events-none sticky top-0 -z-[1] -mb-[100svh] h-svh w-full overflow-hidden select-none"
      : "pointer-events-none fixed inset-0 -z-[1] overflow-hidden select-none";

  return (
    <div aria-hidden="true" className={containerClass}>
      {/* Top-Right floating architectural grid plane */}
      <div className="floating-grid-corner floating-grid-tr">
        <div className="floating-grid-mesh floating-grid-mesh-tr" />
        {/* Delicate detached blueprint squares drifting weightlessly */}
        <span className="floating-grid-tile floating-tile-1 right-[18%] top-[16%] size-[36px] sm:size-[42px]" />
        <span className="floating-grid-tile floating-tile-2 right-[34%] top-[28%] size-[36px] sm:size-[42px]" />
        <span className="floating-grid-tile floating-tile-3 right-[10%] top-[40%] size-[36px] sm:size-[42px]" />
      </div>

      {/* Bottom-Left floating architectural grid plane */}
      <div className="floating-grid-corner floating-grid-bl">
        <div className="floating-grid-mesh floating-grid-mesh-bl" />
        {/* Delicate detached blueprint squares drifting weightlessly */}
        <span className="floating-grid-tile floating-tile-2 bottom-[18%] left-[16%] size-[36px] sm:size-[42px]" />
        <span className="floating-grid-tile floating-tile-3 bottom-[32%] left-[30%] size-[36px] sm:size-[42px]" />
        <span className="floating-grid-tile floating-tile-1 bottom-[10%] left-[38%] size-[36px] sm:size-[42px]" />
      </div>
    </div>
  );
}

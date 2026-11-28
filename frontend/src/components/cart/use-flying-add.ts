"use client";

import { useCartDrawer } from "@/components/cart/cart-drawer-context";
import { useIsland } from "@/components/island/island-context";
import { useI18n } from "@/i18n/client";
import { errorMessage } from "@/lib/api/errors";
import { useAddToCart } from "@/lib/api/hooks";
import type { AddToCartInput } from "@/lib/api/types";
import { flyToCart } from "@/lib/motion/fly-to-cart";

interface FlyOptions {
  /** The photo that takes off (or an element with an image inside). */
  from: Element | null;
  /** Its URL when `from` has no image of its own (e.g. a size-chart choice). */
  image?: string | null;
  /** Shown in the notch under "Added to cart" (product name, version, choice). */
  name?: string;
  onDone?: () => void;
}

/**
 * Add to cart with the flight: the photo takes off for the cart while the
 * request runs. When it lands the notch says "Added to cart" (photo, name,
 * a check) and the cart opens. If the add fails the photo fades out mid-air
 * and the notch shows why.
 */
export function useFlyingAdd() {
  const { t } = useI18n();
  const add = useAddToCart();
  const { openCart } = useCartDrawer();
  const { show } = useIsland();

  const run = (input: AddToCartInput, { from, image, name, onDone }: FlyOptions) => {
    const img = from instanceof HTMLImageElement ? from : from?.querySelector("img");
    const photo = image ?? img?.currentSrc ?? img?.src ?? null;
    const flight = flyToCart(from, photo);
    add.mutate(input, {
      onSuccess: async () => {
        await flight.landed;
        show({ kind: "added", title: t.island.added, detail: name, image: photo });
        onDone?.();
        openCart();
      },
      onError: (error) => {
        flight.cancel();
        show({ kind: "error", title: t.island.failed, detail: errorMessage(error, t) });
      },
    });
  };

  return { add, run };
}

"use client";

import { createContext, useCallback, useContext, useState, useSyncExternalStore, type ReactNode } from "react";

interface Selection {
  /** The chosen version's own photo (attributes.imageId), or null for the main photo. */
  imageId: string | null;
  /** Monotonic counter incremented on every variant switch so Gallery always snaps to the new photo. */
  seq: number;
  setImageId: (id: string | null) => void;
}

const SelectionContext = createContext<Selection>({ imageId: null, seq: 0, setImageId: () => {} });

const noopSubscribe = () => () => {};
const hasCustomizeQuery = () =>
  typeof window !== "undefined" && new URLSearchParams(window.location.search).get("customize") === "1";

/**
 * Links the version picker and the gallery on a product page: choosing a
 * colour (or Customize) that has its own photo shows that photo immediately.
 */
export function ProductSelection({
  initialImageId,
  customImageId = null,
  children,
}: {
  initialImageId: string | null;
  customImageId?: string | null;
  children: ReactNode;
}) {
  const wantsCustomize = useSyncExternalStore(noopSubscribe, hasCustomizeQuery, () => false);
  const [picked, setPicked] = useState<{ imageId: string | null; seq: number } | null>(null);

  const setImageId = useCallback((id: string | null) => {
    setPicked((prev) => ({ imageId: id, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const imageId = picked ? picked.imageId : wantsCustomize ? (customImageId ?? initialImageId) : initialImageId;
  const seq = picked?.seq ?? 0;

  return <SelectionContext.Provider value={{ imageId, seq, setImageId }}>{children}</SelectionContext.Provider>;
}

export const useProductSelection = () => useContext(SelectionContext);

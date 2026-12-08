import { Banknote } from "lucide-react";
import type { PaymentMethod } from "@/lib/api/types";

/** A white acceptance-mark chip holding the brand's own logo. */
function Mark({ src, label, pad = "px-1.5 py-1", wide = false }: { src: string; label: string; pad?: string; wide?: boolean }) {
  return (
    <span className={`block h-[26px] ${wide ? "w-[58px]" : "w-[42px]"} shrink-0 overflow-hidden rounded-[5px] border border-black/10 bg-white ${pad}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- tiny static SVG marks */}
      <img src={src} alt={label} title={label} className="block size-full object-contain" loading="lazy" decoding="async" />
    </span>
  );
}

/** Acceptance marks at the end of each payment option. */
export function MethodMarks({ method }: { method: PaymentMethod }) {
  if (method === "COD") return <Banknote className="size-5 shrink-0 text-muted" aria-hidden />;
  return (
    <span className="flex shrink-0 items-center gap-1.5" dir="ltr">
      {method === "PAYMOB_CARD" ? (
        <>
          <Mark src="/payments/visa.svg" label="Visa" pad="px-1.5 py-1.5" />
          <Mark src="/payments/mastercard.svg" label="Mastercard" pad="px-1 py-0.5" />
          <span className="hidden sm:contents">
            <Mark src="/payments/meeza.svg" label="Meeza" pad="px-1 py-0.5" />
          </span>
        </>
      ) : (
        <>
          <Mark src="/payments/vodafone.svg" label="Vodafone Cash" pad="p-1" />
          <Mark src="/payments/etisalat.png" label="Etisalat Cash" pad="px-1 py-1" wide />
          <span className="hidden sm:contents">
            <Mark src="/payments/orange.png" label="Orange Cash" pad="px-1.5 py-1.5" wide />
          </span>
        </>
      )}
    </span>
  );
}

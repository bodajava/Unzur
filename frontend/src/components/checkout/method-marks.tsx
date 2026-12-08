import { Banknote } from "lucide-react";
import type { PaymentMethod } from "@/lib/api/types";

/** A white card-shaped chip, like the acceptance marks on a shop door. */
function Chip({ label, children, dark = false }: { label: string; children: React.ReactNode; dark?: boolean }) {
  return (
    <span
      role="img"
      aria-label={label}
      className={`grid h-6 w-10 place-items-center rounded-[5px] border ${
        dark ? "border-transparent bg-[#111]" : "border-black/10 bg-white"
      }`}
    >
      {children}
    </span>
  );
}

const Visa = () => (
  <Chip label="Visa">
    <span className="text-[10px] font-black italic leading-none tracking-tight text-[#1a1f71]">VISA</span>
  </Chip>
);

const Mastercard = () => (
  <Chip label="Mastercard" dark>
    <svg viewBox="0 0 24 16" className="h-3.5" aria-hidden>
      <circle cx="9" cy="8" r="6" fill="#eb001b" />
      <circle cx="15" cy="8" r="6" fill="#f79e1b" />
      <path d="M12 3.2a6 6 0 0 1 0 9.6 6 6 0 0 1 0-9.6Z" fill="#ff5f00" />
    </svg>
  </Chip>
);

const Meeza = () => (
  <Chip label="Meeza">
    <span className="text-[8.5px] font-extrabold leading-none text-[#0a7a3d]">meeza</span>
  </Chip>
);

const VodafoneCash = () => (
  <Chip label="Vodafone Cash">
    <span className="grid size-4 place-items-center rounded-full bg-[#e60000] text-[9px] font-bold leading-none text-white">v</span>
  </Chip>
);

const More = ({ n, label }: { n: number; label: string }) => (
  <Chip label={label}>
    <span className="text-[10px] font-semibold leading-none text-[#1b44ff]">+{n}</span>
  </Chip>
);

/** Acceptance marks shown at the end of each payment option. */
export function MethodMarks({ method }: { method: PaymentMethod }) {
  if (method === "COD") {
    return <Banknote className="size-5 shrink-0 text-muted" aria-hidden />;
  }
  return (
    <span className="flex shrink-0 items-center gap-1.5" dir="ltr">
      {method === "PAYMOB_CARD" ? (
        <>
          <Visa />
          <Mastercard />
          <span className="hidden sm:contents">
            <Meeza />
          </span>
        </>
      ) : (
        <>
          <VodafoneCash />
          <More n={3} label="Etisalat Cash, Orange Cash, WE Pay" />
        </>
      )}
    </span>
  );
}

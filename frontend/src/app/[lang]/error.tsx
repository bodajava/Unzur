"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useI18n } from "@/i18n/client";

export default function LangError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { lang, href } = useI18n();
  const isAr = lang === "ar";

  useEffect(() => {
    console.error("Page error:", error);
  }, [error]);

  return (
    <section className="grid min-h-svh place-items-center bg-page px-6 pt-32 pb-20 text-center text-ink">
      <div className="max-w-lg">
        <p className="eyebrow text-muted">UNZUR</p>
        <h1 className="display mt-4 text-[clamp(2rem,5vw,3.5rem)]">
          {isAr ? "حصل خطأ غير متوقع" : "Something went wrong"}
        </h1>
        <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-muted">
          {isAr
            ? "الصفحة واجهت مشكلة مؤقتة. جرّب إعادة التحميل أو ارجع للصفحة الرئيسية."
            : "This page hit a temporary snag. Try reloading or head back to the home page."}
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => reset()}
            className="rounded-full bg-ink px-6 py-2.5 text-sm font-semibold text-page transition-opacity hover:opacity-85"
          >
            {isAr ? "إعادة المحاولة" : "Try again"}
          </button>
          <Link
            href={href("/")}
            className="rounded-full border border-ink/25 px-6 py-2.5 text-sm font-semibold transition-colors hover:border-ink"
          >
            {isAr ? "الصفحة الرئيسية" : "Back home"}
          </Link>
        </div>
      </div>
    </section>
  );
}

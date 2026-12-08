import type { Metadata } from "next";
import { CheckoutForm } from "@/components/checkout/checkout-form";
import { getDictionary, getLang } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary();
  return { title: t.checkout.title, robots: { index: false, follow: false } };
}

export default async function CheckoutPage() {
  const t = await getDictionary(await getLang());
  return (
    <section className="bg-page pt-[5.5rem] sm:pt-24">
      <h1 className="sr-only">{t.checkout.title}</h1>
      <div className="border-t border-ink/10 dark:border-white/8">
        <CheckoutForm />
      </div>
    </section>
  );
}

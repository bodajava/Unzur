import type { Metadata } from "next";
import { VisitorsView } from "@/components/admin/visitors";
import { getDictionary } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary();
  return { title: t.admin.visitors.title };
}

export default function VisitorsPage() {
  return <VisitorsView />;
}

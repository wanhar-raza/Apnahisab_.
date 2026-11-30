import type { LucideIcon } from "lucide-react";
import { useT } from "@/lib/prefs";

export function ComingSoon({ icon: Icon }: { icon: LucideIcon }) {
  const t = useT();
  return (
    <div className="flex animate-fade-up flex-col items-center justify-center rounded-[20px] border border-border bg-card px-6 py-20 text-center shadow-card">
      <span className="inline-flex size-16 items-center justify-center rounded-full bg-accent text-forest dark:text-mint"><Icon className="size-8" /></span>
      <p className="mt-4 max-w-sm text-muted-foreground">{t("common.comingSoon")}</p>
    </div>
  );
}

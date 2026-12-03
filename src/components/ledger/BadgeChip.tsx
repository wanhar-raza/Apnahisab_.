import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useT } from "@/lib/prefs";
import type { BadgeInfo } from "@/lib/ledger";
import { cn } from "@/lib/utils";

const tones = {
  does_not_pay: "bg-destructive/12 text-destructive",
  late: "bg-warning/20 text-foreground",
  on_time: "bg-emerald/15 text-forest dark:text-mint",
  new: "bg-muted text-muted-foreground",
} as const;

/** Customer badge. It is worked out from the ledger and never set by hand; tapping it shows why. */
export function BadgeChip({ badge, className }: { badge: BadgeInfo; className?: string }) {
  const t = useT();
  const reason =
    badge.kind === "does_not_pay" ? t("badges.reason.does_not_pay", { days: badge.overdueDays })
    : badge.kind === "late" ? t("badges.reason.late", { late: badge.late, finished: badge.finished })
    : badge.kind === "on_time" ? t("badges.reason.on_time", { onTime: badge.finished - badge.late, finished: badge.finished })
    : t("badges.reason.new", { finished: badge.finished });
  return (
    <Popover>
      <PopoverTrigger className={cn("relative z-10 inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-semibold", tones[badge.kind], className)} aria-label={`${t(`badges.${badge.kind}`)}: ${reason}`}>
        {t(`badges.${badge.kind}`)}
      </PopoverTrigger>
      <PopoverContent className="w-64 rounded-xl text-sm">
        <p className="font-semibold">{t(`badges.${badge.kind}`)}</p>
        <p className="mt-1 text-muted-foreground">{reason}</p>
      </PopoverContent>
    </Popover>
  );
}

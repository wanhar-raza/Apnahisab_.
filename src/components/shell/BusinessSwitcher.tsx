import { Link } from "@tanstack/react-router";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useCurrentBusiness } from "@/lib/current-business";
import { usePrefs } from "@/lib/prefs";
import { BusinessAvatar } from "./BusinessAvatar";
import { cn } from "@/lib/utils";

export function BusinessSwitcher({ compact, onDark = true }: { compact?: boolean; onDark?: boolean }) {
  const { business, businesses, switchTo } = useCurrentBusiness();
  const { t, dir } = usePrefs();
  return (
    <DropdownMenu dir={dir}>
      <DropdownMenuTrigger
        aria-label={business.name}
        className={cn(
          "flex w-full items-center gap-3 rounded-xl p-2 text-start transition-colors",
          onDark ? "bg-white/5 hover:bg-white/10" : "border border-border bg-card hover:bg-accent",
          compact && "justify-center bg-transparent p-1",
        )}
      >
        <BusinessAvatar name={business.name} logoPath={business.logo_url} />
        {!compact && (
          <>
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{business.name}</span>
            <ChevronsUpDown className="size-4 shrink-0 opacity-60" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64 rounded-xl">
        <DropdownMenuLabel className="text-xs text-muted-foreground">{t("shell.businesses")}</DropdownMenuLabel>
        {businesses.map((b) => (
          <DropdownMenuItem key={b.id} onSelect={() => b.id !== business.id && switchTo(b.id)} className="gap-3 py-2">
            <BusinessAvatar name={b.name} logoPath={b.logo_url} className="size-7 rounded-lg text-xs" />
            <span className="min-w-0 flex-1 truncate">{b.name}</span>
            {b.id === business.id && <Check className="size-4 text-emerald" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="gap-3 py-2 font-medium text-forest dark:text-mint">
          <Link to="/onboarding"><Plus className="size-4" /> {t("shell.addBusiness")}</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

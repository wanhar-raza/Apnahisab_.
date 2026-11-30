import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/shell/AppShell";
import { businessesQuery, getStoredBusinessId, pickCurrent, profileQuery, rememberBusiness } from "@/lib/business";
import { CurrentBusinessContext } from "@/lib/current-business";
import { useT } from "@/lib/prefs";

export const Route = createFileRoute("/_authenticated/_app")({
  beforeLoad: async ({ context }) => {
    const list = await context.queryClient.ensureQueryData(businessesQuery);
    if (list.length === 0) throw redirect({ to: "/onboarding" });
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery),
  component: AppLayout,
});

function AppLayout() {
  const t = useT();
  const qc = useQueryClient();
  const { data: businesses } = useSuspenseQuery(businessesQuery);
  const { data: profile } = useSuspenseQuery(profileQuery);
  const [currentId, setCurrentId] = useState<string | null>(() => getStoredBusinessId());
  const business = pickCurrent(businesses, [currentId, profile?.last_business_id ?? null]);

  useEffect(() => {
    if (business && business.id !== getStoredBusinessId()) void rememberBusiness(business.id);
  }, [business]);

  const value = useMemo(() => {
    if (!business) return null;
    return {
      business,
      businesses,
      switchTo: (id: string) => {
        const next = businesses.find((b) => b.id === id);
        if (!next) return;
        setCurrentId(id);
        void rememberBusiness(id);
        // Drop every cached list of the old business so each screen reloads for the new one.
        qc.removeQueries({ predicate: (q) => q.queryKey[0] !== "businesses" && q.queryKey[0] !== "profile" && q.queryKey[0] !== "logo-url" });
        toast.success(t("shell.switched", { name: next.name }));
      },
    };
  }, [business, businesses, qc, t]);

  if (!value) return null;
  return (
    <CurrentBusinessContext.Provider value={value}>
      <AppShell>
        <Outlet />
      </AppShell>
    </CurrentBusinessContext.Provider>
  );
}

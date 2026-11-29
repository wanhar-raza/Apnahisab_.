import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { BrandBlobs, Logo } from "@/components/brand/Logo";
import { useT } from "@/lib/prefs";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ApnaHisab — Apna Hisab, Asaan Tareeqay Se" },
      { name: "description", content: "Simple business hisab-kitab for shops, sellers and freelancers in Pakistan." },
      { property: "og:title", content: "ApnaHisab" },
      { property: "og:description", content: "Apna Hisab, Asaan Tareeqay Se — income, expenses, udhar and cash in PKR." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Splash,
});

function Splash() {
  const navigate = useNavigate();
  const t = useT();
  const done = useRef(false);

  const go = useCallback(async () => {
    if (done.current) return;
    done.current = true;
    sessionStorage.setItem("ah.splashSeen", "1");
    const { data } = await supabase.auth.getSession();
    navigate({ to: data.session ? "/dashboard" : "/signup", replace: true });
  }, [navigate]);

  useEffect(() => {
    if (sessionStorage.getItem("ah.splashSeen")) {
      void go();
      return;
    }
    const id = setTimeout(() => void go(), 2500);
    return () => clearTimeout(id);
  }, [go]);

  return (
    <button
      type="button"
      onClick={() => void go()}
      aria-label={t("app.loading")}
      className="relative flex min-h-screen w-full cursor-default flex-col items-center justify-center overflow-hidden bg-background dark:bg-forest/40"
    >
      <BrandBlobs />
      <div className="relative z-[1] flex flex-col items-center" style={{ animation: "fade-up 500ms ease-out both" }}>
        <Logo className="w-[min(80vw,440px)]" />
        <div className="mt-6 h-1 w-40 overflow-hidden rounded-full bg-border">
          <div className="h-full w-full animate-load-bar rounded-full bg-gradient-primary" />
        </div>
      </div>
    </button>
  );
}

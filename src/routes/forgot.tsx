import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { AuthLayout } from "@/components/brand/AuthLayout";
import { Field, PrimaryButton } from "@/components/brand/Field";
import { useT } from "@/lib/prefs";
import { MailCheck } from "lucide-react";

export const Route = createFileRoute("/forgot")({
  head: () => ({
    meta: [
      { title: "Forgot password — ApnaHisab" },
      { name: "description", content: "Get a link to reset your ApnaHisab password." },
      { property: "og:title", content: "Forgot password — ApnaHisab" },
      { property: "og:description", content: "Get a link to reset your ApnaHisab password." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Forgot,
});

function Forgot() {
  const t = useT();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!z.string().trim().email().safeParse(email).success) {
      setError(t("auth.err.emailInvalid"));
      return;
    }
    setError(undefined);
    setBusy(true);
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset`,
    });
    setBusy(false);
    if (err) setError(t("common.error"));
    else setSent(true);
  }

  return (
    <AuthLayout title={t("auth.forgotTitle")} subtitle={sent ? undefined : t("auth.forgotSub")}>
      {sent ? (
        <div className="flex flex-col items-center gap-4 text-center">
          <span className="inline-flex size-14 items-center justify-center rounded-full bg-accent text-forest dark:text-mint"><MailCheck className="size-7" /></span>
          <p className="text-sm text-muted-foreground">{t("auth.linkSent", { email: email.trim() })}</p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label={t("auth.email")} type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} error={error} autoComplete="email" dir="ltr" />
          <PrimaryButton type="submit" loading={busy}>{t("auth.sendLink")}</PrimaryButton>
        </form>
      )}
      <p className="mt-6 text-center text-sm">
        <Link to="/login" className="font-semibold text-forest hover:underline dark:text-mint">{t("auth.backToLogin")}</Link>
      </p>
    </AuthLayout>
  );
}

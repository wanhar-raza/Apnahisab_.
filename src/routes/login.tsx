import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AuthLayout, OrDivider } from "@/components/brand/AuthLayout";
import { Field, PasswordField, PrimaryButton } from "@/components/brand/Field";
import { GoogleButton } from "@/components/brand/GoogleButton";
import { useT } from "@/lib/prefs";
import { homeAfterAuth } from "@/lib/business";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Log in — ApnaHisab" },
      { name: "description", content: "Log in to your ApnaHisab account." },
      { property: "og:title", content: "Log in — ApnaHisab" },
      { property: "og:description", content: "Log in to your ApnaHisab account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Login,
});

function Login() {
  const t = useT();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError(t("auth.err.wrongDetails"));
      return;
    }
    setBusy(true);
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (err) {
      setBusy(false);
      setError(/confirm/i.test(err.message) ? t("auth.err.notConfirmed") : t("auth.err.wrongDetails"));
      return;
    }
    navigate({ to: await homeAfterAuth() });
  }

  return (
    <AuthLayout title={t("auth.loginTitle")} subtitle={t("auth.loginSub")}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label={t("auth.email")} type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" dir="ltr" />
        <PasswordField label={t("auth.password")} value={password} onChange={setPassword} autoComplete="current-password" />
        <div className="flex justify-end">
          <Link to="/forgot" className="text-sm font-medium text-forest hover:underline dark:text-mint">{t("auth.forgot")}</Link>
        </div>
        {error && <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        <PrimaryButton type="submit" loading={busy}>{t("auth.login")}</PrimaryButton>
      </form>
      <OrDivider label={t("common.or")} />
      <GoogleButton onSignedIn={async () => navigate({ to: await homeAfterAuth() })} />
      <p className="mt-6 text-center text-sm text-muted-foreground">
        {t("auth.noAccount")}{" "}
        <Link to="/signup" className="font-semibold text-forest hover:underline dark:text-mint">{t("auth.createAccount")}</Link>
      </p>
    </AuthLayout>
  );
}

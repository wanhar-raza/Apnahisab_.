import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AuthLayout } from "@/components/brand/AuthLayout";
import { PasswordField, PrimaryButton } from "@/components/brand/Field";
import { useT } from "@/lib/prefs";

export const Route = createFileRoute("/reset")({
  head: () => ({
    meta: [
      { title: "Set a new password — ApnaHisab" },
      { name: "description", content: "Choose a new password for your ApnaHisab account." },
      { property: "og:title", content: "Set a new password — ApnaHisab" },
      { property: "og:description", content: "Choose a new password for your ApnaHisab account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Reset,
});

function Reset() {
  const t = useT();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<{ p?: string; c?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") setReady(true);
    });
    void supabase.auth.getSession().then(({ data: s }) => s.session && setReady(true));
    return () => data.subscription.unsubscribe();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const errs: typeof errors = {};
    if (password.length < 8) errs.p = t("auth.err.passwordShort");
    if (confirm !== password) errs.c = t("auth.err.passwordsDiffer");
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setBusy(false);
      setErrors({ form: ready ? t("common.error") : t("auth.err.invalidLink") });
      return;
    }
    await supabase.auth.signOut();
    toast.success(t("auth.passwordUpdated"));
    navigate({ to: "/login", replace: true });
  }

  return (
    <AuthLayout title={t("auth.resetTitle")}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <PasswordField label={t("auth.newPassword")} value={password} onChange={setPassword} error={errors.p} showStrength autoComplete="new-password" />
        <PasswordField label={t("auth.confirmPassword")} value={confirm} onChange={setConfirm} error={errors.c} autoComplete="new-password" />
        {errors.form && <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{errors.form}</p>}
        <PrimaryButton type="submit" loading={busy}>{t("auth.updatePassword")}</PrimaryButton>
      </form>
      <p className="mt-6 text-center text-sm">
        <Link to="/login" className="font-semibold text-forest hover:underline dark:text-mint">{t("auth.backToLogin")}</Link>
      </p>
    </AuthLayout>
  );
}

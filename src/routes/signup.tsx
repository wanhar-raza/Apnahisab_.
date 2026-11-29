import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { AuthLayout, OrDivider } from "@/components/brand/AuthLayout";
import { Field, PasswordField, PrimaryButton } from "@/components/brand/Field";
import { GoogleButton } from "@/components/brand/GoogleButton";
import { useT } from "@/lib/prefs";
import { homeAfterAuth } from "@/lib/business";
import { MailCheck } from "lucide-react";

export const Route = createFileRoute("/signup")({
  head: () => ({
    meta: [
      { title: "Create your account — ApnaHisab" },
      { name: "description", content: "Sign up free and start your business hisab in minutes." },
      { property: "og:title", content: "Create your account — ApnaHisab" },
      { property: "og:description", content: "Sign up free and start your business hisab in minutes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Signup,
});

type Errors = Partial<Record<"name" | "email" | "password" | "confirm" | "terms" | "form", string>>;

function Signup() {
  const t = useT();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Errors = {};
    if (!name.trim() || name.length > 100) errs.name = t("auth.err.nameRequired");
    if (!z.string().trim().email().max(255).safeParse(email).success) errs.email = t("auth.err.emailInvalid");
    if (password.length < 8) errs.password = t("auth.err.passwordShort");
    if (confirm !== password) errs.confirm = t("auth.err.passwordsDiffer");
    if (!terms) errs.terms = t("auth.err.termsRequired");
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: `${window.location.origin}/onboarding`, data: { full_name: name.trim() } },
    });
    setBusy(false);
    if (error) {
      setErrors({ form: /registered|exists/i.test(error.message) ? t("auth.err.emailUsed") : t("common.error") });
      return;
    }
    // Supabase returns a user with no identities when the email is already registered.
    if (data.user && data.user.identities?.length === 0) {
      setErrors({ email: t("auth.err.emailUsed") });
      return;
    }
    if (data.session) navigate({ to: "/onboarding" });
    else setSentTo(email.trim());
  }

  if (sentTo) {
    return (
      <AuthLayout title={t("auth.checkEmailTitle")}>
        <div className="flex flex-col items-center gap-4 text-center">
          <span className="inline-flex size-14 items-center justify-center rounded-full bg-accent text-forest dark:text-mint">
            <MailCheck className="size-7" />
          </span>
          <p className="text-sm text-muted-foreground">{t("auth.checkEmail", { email: sentTo })}</p>
          <Link to="/login" className="font-semibold text-forest underline-offset-4 hover:underline dark:text-mint">{t("auth.backToLogin")}</Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={t("auth.signupTitle")} subtitle={t("auth.signupSub")}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label={t("auth.fullName")} value={name} onChange={(e) => setName(e.target.value)} error={errors.name} autoComplete="name" maxLength={100} />
        <Field label={t("auth.email")} type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} autoComplete="email" dir="ltr" />
        <PasswordField label={t("auth.password")} value={password} onChange={setPassword} error={errors.password} showStrength autoComplete="new-password" />
        <PasswordField label={t("auth.confirmPassword")} value={confirm} onChange={setConfirm} error={errors.confirm} autoComplete="new-password" />
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} className="mt-0.5 size-5 accent-[var(--emerald)]" />
          <span>{t("auth.acceptTerms")}</span>
        </label>
        {errors.terms && <p className="text-sm text-destructive">{errors.terms}</p>}
        {errors.form && <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{errors.form}</p>}
        <PrimaryButton type="submit" loading={busy}>{t("auth.createAccount")}</PrimaryButton>
      </form>
      <OrDivider label={t("common.or")} />
      <GoogleButton onSignedIn={async () => navigate({ to: await homeAfterAuth() })} />
      <p className="mt-6 text-center text-sm text-muted-foreground">
        {t("auth.haveAccount")}{" "}
        <Link to="/login" className="font-semibold text-forest hover:underline dark:text-mint">{t("auth.login")}</Link>
      </p>
    </AuthLayout>
  );
}

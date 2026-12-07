import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Check, ImagePlus, ArrowLeft, ArrowRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Logo, BrandBlobs } from "@/components/brand/Logo";
import { LangToggle, ThemeToggle } from "@/components/brand/PrefToggles";
import { Field, PrimaryButton } from "@/components/brand/Field";
import { useT } from "@/lib/prefs";
import { formatPKR, parseAmount } from "@/lib/format";
import { rememberBusiness } from "@/lib/business";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/onboarding")({
  head: () => ({ meta: [
    { title: "Set up your business — ApnaHisab" },
    { name: "description", content: "Set up your business details and opening cash in ApnaHisab." },
    { name: "robots", content: "noindex" },
    { property: "og:title", content: "Set up your business — ApnaHisab" },
    { property: "og:description", content: "Set up your business details and opening cash in ApnaHisab." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Onboarding,
});

const TYPES = ["shop", "online", "services", "freelancer", "wholesale", "manufacturing", "food", "other"] as const;

function Onboarding() {
  const t = useT();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [step, setStep] = useState(1);
  const [name, setName] = useState("");
  const [type, setType] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [logo, setLogo] = useState<File | null>(null);
  const [cash, setCash] = useState("0");
  const [errors, setErrors] = useState<{ name?: string; cash?: string; logo?: string }>({});
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(false);

  function next() {
    if (step === 1) {
      if (!name.trim()) return setErrors({ name: t("onboarding.nameRequired") });
      setErrors({});
      setStep(2);
    }
  }

  async function create() {
    const amount = cash.trim() === "" ? 0 : parseAmount(cash, 0);
    if (amount === null) return setErrors({ cash: t("onboarding.amountInvalid") });
    setErrors({});
    setBusy(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("no user");
      let logoPath: string | null = null;
      if (logo) {
        const ext = logo.name.split(".").pop() ?? "png";
        logoPath = `${u.user.id}/logos/${crypto.randomUUID()}.${ext}`;
        const { error: upErr } = await supabase.storage.from("business-files").upload(logoPath, logo);
        if (upErr) logoPath = null;
      }
      const { data, error } = await supabase
        .from("businesses")
        .insert({
          owner_id: u.user.id,
          name: name.trim().slice(0, 120),
          business_type: type || null,
          phone: phone.trim() || null,
          city: city.trim() || null,
          address: address.trim() || null,
          logo_url: logoPath,
          opening_cash: amount,
        })
        .select("id")
        .single();
      if (error) throw error;
      await rememberBusiness(data.id);
      await qc.invalidateQueries({ queryKey: ["businesses"] });
      toast.success(t("onboarding.created"));
      setCreated(true);
      setStep(3);
    } catch {
      toast.error(t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  const steps = [t("onboarding.s1"), t("onboarding.s2"), t("onboarding.s3")];

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="relative hidden w-[400px] shrink-0 flex-col justify-between overflow-hidden bg-forest p-10 text-white lg:flex">
        <div aria-hidden className="blob -end-20 -top-20 size-72 bg-emerald opacity-30" />
        <Logo onDark className="relative w-60" />
        <div className="relative">
          <h2 className="font-display text-3xl font-semibold leading-tight">{t("onboarding.panelTitle")}</h2>
          <p className="mt-3 text-white/75">{t("onboarding.panelSub")}</p>
          <div className="mt-6 h-px w-16 bg-gold" />
        </div>
        <ol className="relative space-y-3">
          {steps.map((s, i) => (
            <li key={s} className="flex items-center gap-3 text-sm">
              <span className={cn("inline-flex size-7 items-center justify-center rounded-full border text-xs", i + 1 < step || created ? "border-mint bg-mint text-forest" : i + 1 === step ? "border-gold text-gold" : "border-white/30 text-white/60")}>
                {i + 1 < step || (created && i < 2) ? <Check className="size-4" /> : i + 1}
              </span>
              <span className={i + 1 === step ? "text-white" : "text-white/70"}>{s}</span>
            </li>
          ))}
        </ol>
      </aside>

      <main className="relative flex flex-1 flex-col overflow-hidden">
        <div className="lg:hidden"><BrandBlobs /></div>
        <header className="relative z-[1] flex items-center justify-between gap-2 p-4">
          <Logo className="w-36 lg:invisible" />
          <div className="flex items-center gap-2"><LangToggle /><ThemeToggle /></div>
        </header>
        <div className="relative z-[1] mx-auto w-full max-w-lg flex-1 px-4 pb-10 pt-4">
          <p className="text-sm font-medium text-muted-foreground">{t("onboarding.step", { n: step })}</p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step}>
            <div className="h-full rounded-full bg-gradient-primary transition-all duration-300" style={{ width: `${(step / 3) * 100}%` }} />
          </div>
          <h1 className="mt-6 text-2xl font-semibold text-forest dark:text-foreground">{steps[step - 1]}</h1>

          <div key={step} className="mt-6 animate-fade-up rounded-[20px] border border-border bg-card p-6 shadow-card">
            {step === 1 && (
              <div className="space-y-4">
                <Field label={t("onboarding.name")} placeholder={t("onboarding.namePh")} value={name} onChange={(e) => setName(e.target.value)} error={errors.name} maxLength={120} autoFocus />
                <div className="space-y-1.5">
                  <label htmlFor="btype" className="text-sm font-medium">{t("onboarding.type")} <span className="text-muted-foreground">({t("common.optional")})</span></label>
                  <select id="btype" value={type} onChange={(e) => setType(e.target.value)} className="h-12 w-full rounded-xl border border-input bg-card px-3 text-base outline-hidden focus:border-ring focus:ring-3 focus:ring-ring/25">
                    <option value="">{t("onboarding.typePh")}</option>
                    {TYPES.map((k) => <option key={k} value={k}>{t(`onboarding.types.${k}`)}</option>)}
                  </select>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t("onboarding.phone")} placeholder={t("onboarding.phonePh")} type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} dir="ltr" />
                  <Field label={t("onboarding.city")} placeholder={t("onboarding.cityPh")} value={city} onChange={(e) => setCity(e.target.value)} maxLength={60} />
                </div>
                <Field label={`${t("onboarding.address")} (${t("common.optional")})`} value={address} onChange={(e) => setAddress(e.target.value)} maxLength={200} />
                <div>
                  <span className="text-sm font-medium">{t("onboarding.logo")} <span className="text-muted-foreground">({t("common.optional")})</span></span>
                  <label className="mt-1.5 flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-gold/60 p-3 hover:bg-accent">
                    {logo ? <img src={URL.createObjectURL(logo)} alt="" className="size-12 rounded-xl object-cover" /> : <span className="inline-flex size-12 items-center justify-center rounded-xl bg-accent text-forest dark:text-mint"><ImagePlus className="size-5" /></span>}
                    <span className="text-sm font-medium">{logo ? t("onboarding.changeLogo") : t("onboarding.uploadLogo")}</span>
                    <input type="file" accept="image/*" className="sr-only" onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      if (!f.type.startsWith("image/") || f.size > 10 * 1024 * 1024) return setErrors({ logo: t("onboarding.logoTooBig") });
                      setErrors({});
                      setLogo(f);
                    }} />
                  </label>
                  {errors.logo && <p className="mt-1 text-sm text-destructive">{errors.logo}</p>}
                </div>
              </div>
            )}
            {step === 2 && (
              <div className="space-y-2">
                <label htmlFor="cash" className="text-sm font-medium">{t("onboarding.openingCash")}</label>
                <div className="flex h-16 items-center rounded-xl border border-input bg-card focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/25">
                  <span className="ps-4 text-lg font-semibold text-muted-foreground" dir="ltr">Rs</span>
                  <input id="cash" inputMode="decimal" value={cash} onChange={(e) => setCash(e.target.value)} dir="ltr" className="h-full flex-1 bg-transparent px-3 text-2xl font-semibold outline-hidden" autoFocus />
                </div>
                {errors.cash ? <p className="text-sm text-destructive">{errors.cash}</p> : <p className="text-xs text-muted-foreground">{t("onboarding.openingHint")}</p>}
              </div>
            )}
            {step === 3 && (
              <div className="space-y-4 text-center">
                <span className="mx-auto inline-flex size-14 items-center justify-center rounded-full bg-gradient-primary text-white"><Check className="size-7" /></span>
                <div>
                  <h2 className="text-xl font-semibold">{t("onboarding.readyTitle")}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">{t("onboarding.readySub")}</p>
                </div>
                <dl className="divide-y divide-border rounded-xl border border-gold/40 text-start text-sm">
                  {[
                    [t("onboarding.name"), name],
                    [t("onboarding.type"), type ? t(`onboarding.types.${type}`) : "—"],
                    [t("onboarding.city"), city || "—"],
                    [t("onboarding.openingCash"), formatPKR(parseAmount(cash, 0) ?? 0)],
                  ].map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-4 px-4 py-3"><dt className="text-muted-foreground">{k}</dt><dd className="font-medium">{v}</dd></div>
                  ))}
                </dl>
              </div>
            )}
          </div>

          <div className="mt-6 flex gap-3">
            {step === 2 && (
              <button type="button" onClick={() => setStep(1)} className="inline-flex h-12 items-center gap-2 rounded-xl border border-border bg-card px-5 font-medium hover:bg-accent">
                <ArrowLeft className="size-4 rtl:rotate-180" /> {t("common.back")}
              </button>
            )}
            {step === 1 && <PrimaryButton onClick={next}>{t("common.next")} <ArrowRight className="size-4 rtl:rotate-180" /></PrimaryButton>}
            {step === 2 && <PrimaryButton onClick={create} loading={busy} className="flex-1">{busy ? t("onboarding.creating") : t("onboarding.create")}</PrimaryButton>}
            {step === 3 && <PrimaryButton onClick={() => navigate({ to: "/dashboard" })}>{t("onboarding.goDashboard")}</PrimaryButton>}
          </div>
        </div>
      </main>
    </div>
  );
}

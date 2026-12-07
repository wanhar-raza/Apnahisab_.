import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { Building2, Download, ImagePlus, Languages, LogOut, Moon, Plus, Save, ShieldAlert, Sun, Tags, UserRound } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { businessesQuery, profileQuery } from "@/lib/business";
import { useCurrentBusiness } from "@/lib/current-business";
import { usePrefs, useT } from "@/lib/prefs";
import { useLedger } from "@/lib/ledger-data";
import { downloadCSV } from "@/lib/csv";
import type { Category } from "@/lib/ledger";
import { Btn, Chip, ListSkeleton, LoadError, SelectField, Toolbar } from "@/components/ledger/ui";
import { Field } from "@/components/brand/Field";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogCancel } from "@/components/ui/alert-dialog";

const SECTIONS = ["business", "categories", "preferences", "data", "account", "danger"] as const;
const TYPES = ["shop", "online", "services", "freelancer", "wholesale", "manufacturing", "food", "other"] as const;
const ICONS = { business: Building2, categories: Tags, preferences: Languages, data: Download, account: UserRound, danger: ShieldAlert };

export const Route = createFileRoute("/_authenticated/_app/settings")({
  validateSearch: (s: Record<string, unknown>): { tab?: string } => typeof s["tab"] === "string" ? { tab: s["tab"] } : {},
  head: () => ({ meta: [
    { title: "Settings — ApnaHisab" },
    { name: "description", content: "Your business and account settings in ApnaHisab." },
    { name: "robots", content: "noindex" },
    { property: "og:title", content: "Settings — ApnaHisab" },
    { property: "og:description", content: "Your business and account settings in ApnaHisab." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: SettingsPage,
});

function useSettingsWrite(task: () => Promise<void>, success = "settings.saved") {
  const t = useT();
  return useMutation({ mutationFn: task, onSuccess: () => toast.success(t(success)), onError: () => toast.error(t("settings.saveError")) });
}
function Card({ title, hint, children, danger = false }: { title: string; hint: string; children: ReactNode; danger?: boolean }) {
  return <section className={`rounded-[20px] border bg-card p-5 shadow-card sm:p-6 ${danger ? "border-destructive/30" : "border-border"}`}>
    <h2 className={`text-lg font-semibold ${danger ? "text-destructive" : "text-foreground"}`}>{title}</h2>
    <p className="mb-6 mt-1 text-sm text-muted-foreground">{hint}</p>{children}
  </section>;
}
function SettingsPage() {
  const { business } = useCurrentBusiness();
  const { dir } = usePrefs();
  const t = useT();
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const active = SECTIONS.find((s) => s === tab) ?? "business";
  return <div className="mx-auto max-w-5xl space-y-6">
    <header><h1 className="text-2xl font-semibold text-forest dark:text-foreground">{t("settings.title")}</h1><p className="mt-1 text-muted-foreground">{t("settings.subtitle")}</p></header>
    <Tabs value={active} dir={dir} onValueChange={(value) => void navigate({ search: { tab: value }, replace: true })} className="space-y-5">
      <TabsList className="hidden h-auto w-full flex-wrap justify-start gap-1 rounded-2xl border border-border bg-card p-2 md:flex">
        {SECTIONS.map((s) => { const Icon = ICONS[s]; return <TabsTrigger key={s} value={s} className="gap-2 rounded-xl px-4 py-3 data-[state=active]:bg-accent data-[state=active]:text-forest dark:data-[state=active]:text-mint"><Icon className="size-4" />{t(`settings.tabs.${s}`)}</TabsTrigger>; })}
      </TabsList>
      {SECTIONS.map((s) => <TabsContent forceMount key={s} value={s} className="mt-0 data-[state=inactive]:md:hidden">
        {s === "business" && <BusinessSettings key={business.id} />}
        {s === "categories" && <CategorySettings key={business.id} />}
        {s === "preferences" && <PreferencesSettings />}
        {s === "data" && <DataSettings />}
        {s === "account" && <AccountSettings />}
        {s === "danger" && <DangerSettings key={business.id} />}
      </TabsContent>)}
    </Tabs>
  </div>;
}

function BusinessSettings() {
  const { business } = useCurrentBusiness();
  const t = useT();
  const details = useQuery({ queryKey: ["settings", business.id, "business-profile"], queryFn: async () => {
    const { data, error } = await supabase.from("businesses").select("id,name,business_type,phone,city,address,ntn,logo_url").eq("id", business.id).is("deleted_at", null).single();
    if (error) throw error;
    return data;
  } });
  return <Card title={t("settings.tabs.business")} hint={t("settings.businessHint")}>
    {details.isPending ? <ListSkeleton rows={4} /> : details.isError ? <LoadError onRetry={() => void details.refetch()} /> : <BusinessForm key={details.data.id} details={details.data} />}
  </Card>;
}

type BusinessDetails = { id: string; name: string; business_type: string | null; phone: string | null; city: string | null; address: string | null; ntn: string | null; logo_url: string | null };
function BusinessForm({ details }: { details: BusinessDetails }) {
  const t = useT();
  const qc = useQueryClient();
  const [values, setValues] = useState({ name: details.name, business_type: details.business_type ?? "", phone: details.phone ?? "", city: details.city ?? "", address: details.address ?? "", ntn: details.ntn ?? "" });
  const [file, setFile] = useState<File | null>(null);
  const [remove, setRemove] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const logo = useQuery({ queryKey: ["settings", details.id, "logo", details.logo_url], enabled: !!details.logo_url, queryFn: async () => {
    const { data, error } = await supabase.storage.from("business-files").createSignedUrl(details.logo_url!, 3600);
    if (error) throw error;
    return data.signedUrl;
  }, staleTime: 3000_000 });
  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file); setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const save = useSettingsWrite(async () => {
    const { data: user, error: authError } = await supabase.auth.getUser();
    if (authError || !user.user) throw authError ?? new Error("Unauthenticated");
    let path = remove ? null : details.logo_url;
    let uploaded: string | null = null;
    if (file) {
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      uploaded = `${user.user.id}/logos/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("business-files").upload(uploaded, file, { contentType: file.type });
      if (error) throw error;
      path = uploaded;
    }
    const { error } = await supabase.from("businesses").update({ name: values.name.trim(), business_type: values.business_type || null, phone: values.phone.trim() || null, city: values.city.trim() || null, address: values.address.trim() || null, ntn: values.ntn.trim() || null, logo_url: path }).eq("id", details.id).eq("owner_id", user.user.id).is("deleted_at", null).select("id").single();
    if (error) {
      if (uploaded) await supabase.storage.from("business-files").remove([uploaded]);
      throw error;
    }
    if (details.logo_url && details.logo_url !== path && details.logo_url.startsWith(`${user.user.id}/`)) {
      const { error: cleanupError } = await supabase.storage.from("business-files").remove([details.logo_url]);
      if (cleanupError) toast.warning(t("settings.logoCleanupError"));
    }
    setFile(null); setRemove(false);
    await Promise.all([qc.invalidateQueries({ queryKey: businessesQuery.queryKey }), qc.invalidateQueries({ queryKey: ["settings", details.id] }), qc.invalidateQueries({ queryKey: ["logo-url"] })]);
  });
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!values.name.trim()) next["name"] = t("settings.required");
    if (values.phone.trim() && !/^\+?[\d\s()-]{7,20}$/.test(values.phone.trim())) next["phone"] = t("settings.phoneInvalid");
    if (values.ntn.trim() && !/^[\d-]{7,15}$/.test(values.ntn.trim())) next["ntn"] = t("settings.ntnInvalid");
    setErrors(next);
    if (!Object.keys(next).length) save.mutate();
  }
  const img = remove ? null : preview ?? logo.data;
  return <form onSubmit={submit} className="space-y-5">
    <fieldset disabled={save.isPending} className="space-y-5">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border bg-accent">
          {img ? <img src={img} alt={t("settings.logoPreview")} width={80} height={80} className="size-full object-cover" /> : <Building2 className="size-8 text-muted-foreground" />}
        </div>
        <div className="min-w-0 space-y-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-semibold focus-within:ring-3 focus-within:ring-ring/40">
            <ImagePlus className="size-4" />{t("settings.uploadLogo")}
            <input type="file" accept="image/png,image/jpeg,image/webp" aria-label={t("settings.uploadLogo")} className="sr-only" onChange={(e) => {
              const selected = e.target.files?.[0]; e.target.value = "";
              if (!selected) return;
              if (!["image/png", "image/jpeg", "image/webp"].includes(selected.type) || selected.size > 10 * 1024 * 1024) { setErrors((p) => ({ ...p, logo: t("settings.logoInvalid") })); return; }
              setFile(selected); setRemove(false); setErrors((p) => ({ ...p, logo: "" }));
            }} />
          </label>
          {(file || details.logo_url) && !remove && <Btn variant="ghost" onClick={() => { setFile(null); setRemove(true); }}>{t("settings.removeLogo")}</Btn>}
          {remove && <Btn variant="ghost" onClick={() => setRemove(false)}>{t("settings.undoLogo")}</Btn>}
          <p className="text-xs text-muted-foreground">{t("settings.logoHint")}</p>
        </div>
      </div>
      {errors["logo"] && <p role="alert" className="text-sm text-destructive">{errors["logo"]}</p>}
      {logo.isError && !file && !remove && <p role="alert" className="text-sm text-destructive">{t("settings.logoLoadError")} <Btn variant="ghost" onClick={() => void logo.refetch()}>{t("settings.retry")}</Btn></p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("settings.businessName")} value={values.name} maxLength={120} error={errors["name"]} onChange={(e) => setValues({ ...values, name: e.target.value })} />
        <SelectField label={t("settings.businessType")} value={values.business_type} onChange={(e) => setValues({ ...values, business_type: e.target.value })}><option value="">{t("settings.typePlaceholder")}</option>{TYPES.map((k) => <option key={k} value={k}>{t(`settings.types.${k}`)}</option>)}</SelectField>
        <Field label={t("settings.phone")} type="tel" dir="ltr" value={values.phone} maxLength={20} error={errors["phone"]} onChange={(e) => setValues({ ...values, phone: e.target.value })} />
        <Field label={t("settings.city")} value={values.city} maxLength={60} onChange={(e) => setValues({ ...values, city: e.target.value })} />
        <Field className="sm:col-span-2" label={t("settings.address")} value={values.address} maxLength={200} onChange={(e) => setValues({ ...values, address: e.target.value })} />
        <Field label={t("settings.ntn")} dir="ltr" value={values.ntn} maxLength={15} error={errors["ntn"]} onChange={(e) => setValues({ ...values, ntn: e.target.value })} />
      </div>
    </fieldset>
    {save.isError && <p role="alert" className="text-sm text-destructive">{t("settings.saveError")}</p>}
    <Btn type="submit" variant="primary" loading={save.isPending}><Save className="size-4" />{t("settings.save")}</Btn>
  </form>;
}

function CategorySettings() {
  const ledger = useLedger();
  const t = useT();
  return <Card title={t("settings.tabs.categories")} hint={t("settings.categoriesHint")}>
    {ledger.isLoading ? <ListSkeleton rows={4} /> : ledger.isError ? <LoadError onRetry={ledger.refetch} /> : <div className="grid gap-8 lg:grid-cols-2">{(["income", "expense"] as const).map((kind) => <CategoryList key={kind} kind={kind} categories={ledger.categories.filter((c) => c.kind === kind)} />)}</div>}
  </Card>;
}
function CategoryList({ kind, categories }: { kind: "income" | "expense"; categories: Category[] }) {
  const { business } = useCurrentBusiness();
  const qc = useQueryClient();
  const t = useT();
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const write = useMutation({ mutationFn: async ({ id, archived }: { id?: string; archived?: boolean }) => {
    if (archived !== undefined && id) {
      if (categories.find((c) => c.id === id)?.is_default) throw new Error("Default category protected");
      const { error } = await supabase.from("categories").update({ archived }).eq("id", id).eq("business_id", business.id).eq("is_default", false).is("deleted_at", null).select("id").single();
      if (error) throw error;
    } else if (id) {
      const { error } = await supabase.from("categories").update({ name: name.trim() }).eq("id", id).eq("business_id", business.id).is("deleted_at", null).select("id").single();
      if (error) throw error;
    } else {
      const { error } = await supabase.from("categories").insert({ business_id: business.id, kind, name: name.trim(), is_default: false });
      if (error) throw error;
    }
    await qc.invalidateQueries({ queryKey: ["ledger", business.id, "categories"] });
  }, onSuccess: (_, vars) => { if (vars.archived === undefined) { setName(""); setEditing(null); } toast.success(t("settings.saved")); }, onError: () => toast.error(t("settings.saveError")), onSettled: () => setBusyId(null) });
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) { setError(t("settings.required")); return; }
    if (categories.some((c) => c.id !== editing && c.name.trim().toLocaleLowerCase() === name.trim().toLocaleLowerCase())) { setError(t("settings.categoryDuplicate")); return; }
    setError(""); setBusyId(editing ?? "new"); write.mutate(editing ? { id: editing } : {});
  }
  const row = (c: Category) => <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border border-border p-3">
    <span className="min-w-0 break-words text-sm font-medium">{c.name}{c.is_default && <span className="ms-2 inline-block rounded-full bg-accent px-2 py-1 text-xs text-muted-foreground">{t("settings.default")}</span>}</span>
    <div className="flex flex-wrap justify-end gap-1">
      {!c.archived && <Btn variant="ghost" disabled={write.isPending} onClick={() => { setEditing(c.id); setName(c.name); setError(""); }}>{t("settings.rename")}</Btn>}
      {!c.is_default && <Btn variant="ghost" disabled={write.isPending} loading={write.isPending && busyId === c.id} onClick={() => { setBusyId(c.id); write.mutate({ id: c.id, archived: !c.archived }); }}>{t(c.archived ? "settings.restore" : "settings.archive")}</Btn>}
    </div>
  </li>;
  const archived = categories.filter((c) => c.archived);
  return <div className="space-y-4"><h3 className="font-semibold">{t(`settings.${kind}Categories`)}</h3>
    <form onSubmit={submit} className="space-y-3">
      <Field label={t(editing ? "settings.renameCategory" : "settings.newCategory")} value={name} maxLength={120} error={error || undefined} disabled={write.isPending} onChange={(e) => { setName(e.target.value); setError(""); }} />
      <div className="flex gap-2"><Btn type="submit" variant="primary" loading={write.isPending && busyId === (editing ?? "new")} disabled={write.isPending}><Plus className="size-4" />{t(editing ? "settings.save" : "settings.add")}</Btn>{editing && <Btn disabled={write.isPending} onClick={() => { setEditing(null); setName(""); setError(""); }}>{t("settings.cancel")}</Btn>}</div>
    </form>
    {write.isError && <p role="alert" className="text-sm text-destructive">{t("settings.saveError")}</p>}
    <ul className="space-y-2">{categories.filter((c) => !c.archived).map(row)}</ul>
    {!categories.some((c) => !c.archived) && <p className="text-sm text-muted-foreground">{t("settings.noCategories")}</p>}
    {archived.length > 0 && <details className="rounded-xl bg-muted/50 p-3"><summary className="cursor-pointer text-sm font-medium">{t("settings.archived", { count: archived.length })}</summary><ul className="mt-3 space-y-2">{archived.map(row)}</ul></details>}
  </div>;
}

function PreferencesSettings() {
  const { lang, theme, setLang, setTheme, t } = usePrefs();
  return <Card title={t("settings.tabs.preferences")} hint={t("settings.preferencesHint")}>
    <div className="grid gap-6 sm:grid-cols-2">
      <div><h3 className="mb-3 text-sm font-semibold">{t("settings.language")}</h3><div className="flex flex-wrap gap-2"><Chip active={lang === "en"} onClick={() => setLang("en")}>{t("settings.english")}</Chip><Chip active={lang === "ur"} onClick={() => setLang("ur")}>{t("settings.urdu")}</Chip></div></div>
      <div><h3 className="mb-3 text-sm font-semibold">{t("settings.theme")}</h3><div className="flex flex-wrap gap-2"><Chip active={theme === "light"} onClick={() => setTheme("light")}><span className="inline-flex items-center gap-2"><Sun className="size-4" />{t("settings.light")}</span></Chip><Chip active={theme === "dark"} onClick={() => setTheme("dark")}><span className="inline-flex items-center gap-2"><Moon className="size-4" />{t("settings.dark")}</span></Chip></div></div>
    </div>
  </Card>;
}

function DataSettings() {
  const ledger = useLedger();
  const { business } = useCurrentBusiness();
  const t = useT();
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState(false);
  const groups = ["income", "expenses", "customerPayments", "supplierPayments", "cashAdjustments", "customers", "suppliers"] as const;
  type Group = typeof groups[number];
  const customer = (id: string | null) => ledger.customers.find((c) => c.id === id)?.name ?? "";
  const supplier = (id: string | null) => ledger.suppliers.find((c) => c.id === id)?.name ?? "";
  const category = (id: string | null) => ledger.categories.find((c) => c.id === id)?.name ?? "";
  const header = (...keys: string[]) => keys.map((key) => t(`settings.columns.${key}`));
  function rows(group: Group): (string | number | null)[][] {
    if (group === "income") return [header("id", "date", "description", "category", "customer", "customerId", "status", "amount", "dueDate", "createdAt"), ...ledger.data.incomes.map((r) => [r.id, r.entry_date, r.description, category(r.category_id), customer(r.customer_id), r.customer_id, t(`settings.status.${r.status}`), r.amount, r.due_date, r.created_at])];
    if (group === "expenses") return [header("id", "date", "description", "category", "supplier", "supplierId", "status", "amount", "dueDate", "receipt", "createdAt"), ...ledger.data.expenses.map((r) => [r.id, r.entry_date, r.description, category(r.category_id), supplier(r.supplier_id), r.supplier_id, t(`settings.status.${r.status}`), r.amount, r.due_date, r.receipt_url, r.created_at])];
    if (group === "customerPayments" || group === "supplierPayments") {
      const isCustomer = group === "customerPayments";
      return [header("id", "date", isCustomer ? "customer" : "supplier", isCustomer ? "customerId" : "supplierId", "amount", "note", "createdAt"), ...(isCustomer ? ledger.data.customerPayments : ledger.data.supplierPayments).map((r) => [r.id, r.payment_date, isCustomer ? customer(r.party_id) : supplier(r.party_id), r.party_id, r.amount, r.note, r.created_at])];
    }
    if (group === "cashAdjustments") return [header("id", "date", "amount", "reason", "createdAt"), ...ledger.data.adjustments.map((r) => [r.id, r.adjustment_date, r.amount, r.reason, r.created_at])];
    return [header("id", "name", "phone", "address", "notes", "openingBalance", "createdAt"), ...(group === "customers" ? ledger.customers : ledger.suppliers).map((r) => [r.id, r.name, r.phone, r.address, r.notes, r.opening_balance, r.created_at])];
  }
  function exportOne(group: Group) { downloadCSV(`${business.name.replace(/[^\p{L}\p{N}_-]/gu, "_")}-${group}.csv`, rows(group)); }
  async function exportAll() {
    setExporting(true); setError(false);
    try {
      for (const group of groups) { exportOne(group); await new Promise<void>((resolve) => setTimeout(resolve, 300)); }
      toast.success(t("settings.exported"));
    } catch { setError(true); toast.error(t("settings.exportError")); }
    finally { setExporting(false); }
  }
  return <Card title={t("settings.tabs.data")} hint={t("settings.dataHint")}>
    {ledger.isLoading ? <ListSkeleton rows={4} /> : ledger.isError ? <LoadError onRetry={ledger.refetch} /> : <div className="space-y-4">
      <Toolbar hint={t("settings.downloadHint")}><Btn variant="primary" loading={exporting} onClick={() => void exportAll()}><Download className="size-4" />{t("settings.downloadAll")}</Btn></Toolbar>
      <div className="grid gap-3 sm:grid-cols-2">{groups.map((group) => <Btn key={group} className="h-auto min-h-12 justify-start whitespace-normal py-3 text-start" disabled={exporting} onClick={() => { setError(false); try { exportOne(group); toast.success(t("settings.exported")); } catch { setError(true); toast.error(t("settings.exportError")); } }}><Download className="size-4 shrink-0" />{t(`settings.exports.${group}`)}</Btn>)}</div>
      {error && <p role="alert" className="text-sm text-destructive">{t("settings.exportError")}</p>}
    </div>}
  </Card>;
}

function AccountSettings() {
  const profile = useQuery(profileQuery);
  const t = useT();
  return <Card title={t("settings.tabs.account")} hint={t("settings.accountHint")}>
    {profile.isPending ? <ListSkeleton rows={3} /> : profile.isError || !profile.data ? <LoadError onRetry={() => void profile.refetch()} /> : <AccountForm key={profile.data.id} profile={profile.data} />}
  </Card>;
}
function AccountForm({ profile }: { profile: { id: string; email: string; full_name: string } }) {
  const t = useT();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState(profile.full_name);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const saveName = useSettingsWrite(async () => {
    const { error } = await supabase.from("profiles").update({ full_name: name.trim() }).eq("id", profile.id).select("id").single();
    if (error) throw error;
    await qc.invalidateQueries({ queryKey: profileQuery.queryKey });
  });
  const savePassword = useSettingsWrite(async () => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
    setPassword(""); setConfirm("");
  }, "settings.passwordChanged");
  const logout = useMutation({ mutationFn: async () => {
    await qc.cancelQueries();
    qc.clear();
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    await navigate({ to: "/login", replace: true });
  }, onError: () => toast.error(t("settings.logoutError")) });
  return <div className="space-y-6">
    <div><p className="text-sm text-muted-foreground">{t("settings.email")}</p><p className="mt-1 break-all font-medium"><bdi>{profile.email}</bdi></p></div>
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) { setErrors((p) => ({ ...p, name: t("settings.required") })); return; } setErrors((p) => ({ ...p, name: "" })); saveName.mutate(); }}>
      <Field label={t("settings.fullName")} value={name} maxLength={120} disabled={saveName.isPending} error={errors["name"]} onChange={(e) => setName(e.target.value)} />
      {saveName.isError && <p role="alert" className="text-sm text-destructive">{t("settings.saveError")}</p>}
      <Btn type="submit" variant="primary" loading={saveName.isPending}>{t("settings.saveName")}</Btn>
    </form>
    <form className="space-y-4 border-t border-border pt-6" onSubmit={(e) => {
      e.preventDefault(); const next: Record<string, string> = {};
      if (password.length < 8) next["password"] = t("settings.passwordShort");
      if (!confirm || confirm !== password) next["confirm"] = t("settings.passwordMismatch");
      setErrors(next); if (!Object.keys(next).length) savePassword.mutate();
    }}>
      <h3 className="font-semibold">{t("settings.changePassword")}</h3>
      <div className="grid gap-4 sm:grid-cols-2"><Field label={t("settings.newPassword")} type="password" autoComplete="new-password" dir="ltr" value={password} disabled={savePassword.isPending} error={errors["password"]} onChange={(e) => setPassword(e.target.value)} /><Field label={t("settings.confirmPassword")} type="password" autoComplete="new-password" dir="ltr" value={confirm} disabled={savePassword.isPending} error={errors["confirm"]} onChange={(e) => setConfirm(e.target.value)} /></div>
      {savePassword.isError && <p role="alert" className="text-sm text-destructive">{t("settings.passwordError")}</p>}
      <Btn type="submit" loading={savePassword.isPending}>{t("settings.changePassword")}</Btn>
    </form>
    <div className="border-t border-border pt-5"><Btn loading={logout.isPending} onClick={() => logout.mutate()}><LogOut className="size-4" />{t("settings.logout")}</Btn>{logout.isError && <p role="alert" className="mt-2 text-sm text-destructive">{t("settings.logoutError")}</p>}</div>
  </div>;
}

function DangerSettings() {
  const { business, businesses, switchTo } = useCurrentBusiness();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { t, dir } = usePrefs();
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const deletion = useMutation({ mutationFn: async () => {
    if (confirmation !== business.name) throw new Error("Confirmation mismatch");
    const { error } = await supabase.from("businesses").update({ deleted_at: new Date().toISOString() }).eq("id", business.id).is("deleted_at", null).select("id").single();
    if (error) throw error;
    const next = businesses.find((b) => b.id !== business.id);
    setOpen(false);
    toast.success(t("settings.businessDeleted"));
    if (next) {
      switchTo(next.id);
      await qc.invalidateQueries({ queryKey: businessesQuery.queryKey });
    } else {
      await supabase.from("profiles").update({ last_business_id: null }).eq("last_business_id", business.id);
      qc.removeQueries({ queryKey: ["ledger", business.id] });
      await navigate({ to: "/onboarding", replace: true });
      await qc.invalidateQueries({ queryKey: businessesQuery.queryKey });
    }
    await qc.invalidateQueries({ queryKey: profileQuery.queryKey });
  }, onError: () => toast.error(t("settings.deleteError")) });
  return <Card title={t("settings.tabs.danger")} hint={t("settings.dangerHint")} danger>
    <Btn variant="danger" onClick={() => { setConfirmation(""); deletion.reset(); setOpen(true); }}><ShieldAlert className="size-4" />{t("settings.deleteBusiness")}</Btn>
    <AlertDialog open={open} onOpenChange={(value) => { if (!deletion.isPending) setOpen(value); }}>
      <AlertDialogContent dir={dir} className="max-h-[90vh] overflow-auto rounded-[20px]">
        <AlertDialogHeader><AlertDialogTitle>{t("settings.deleteBusiness")}</AlertDialogTitle><AlertDialogDescription>{t("settings.deleteDescription", { name: business.name })}</AlertDialogDescription></AlertDialogHeader>
        <p className="break-words rounded-xl border border-destructive/20 bg-destructive/5 p-3 font-semibold">{business.name}</p>
        <Field label={t("settings.typeBusinessName")} value={confirmation} disabled={deletion.isPending} onChange={(e) => setConfirmation(e.target.value)} error={confirmation && confirmation !== business.name ? t("settings.nameMismatch") : undefined} autoComplete="off" />
        {deletion.isError && <p role="alert" className="text-sm text-destructive">{t("settings.deleteError")}</p>}
        <AlertDialogFooter><AlertDialogCancel disabled={deletion.isPending}>{t("settings.cancel")}</AlertDialogCancel><Btn variant="danger" disabled={confirmation !== business.name} loading={deletion.isPending} onClick={() => deletion.mutate()}>{t("settings.deleteBusiness")}</Btn></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </Card>;
}

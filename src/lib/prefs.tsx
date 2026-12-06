import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import en from "@/i18n/en.json";
import ur from "@/i18n/ur.json";
import enParties from "@/i18n/parties.en.json";
import urParties from "@/i18n/parties.ur.json";

export type Lang = "en" | "ur";
export type Theme = "light" | "dark";
// The Customers and Suppliers screens keep their text in parties.*.json (namespace "parties") so edits to en.json and ur.json never collide.
const dicts: Record<Lang, unknown> = { en: { ...en, parties: enParties }, ur: { ...ur, parties: urParties } };

function lookup(dict: unknown, key: string): string | undefined {
  let cur: unknown = dict;
  for (const part of key.split(".")) {
    if (cur && typeof cur === "object" && part in cur) cur = (cur as Record<string, unknown>)[part];
    else return undefined;
  }
  return typeof cur === "string" ? cur : undefined;
}

type Ctx = {
  lang: Lang;
  theme: Theme;
  dir: "ltr" | "rtl";
  setLang: (l: Lang) => void;
  setTheme: (t: Theme) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
};
const PrefsContext = createContext<Ctx | null>(null);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");
  const [theme, setThemeState] = useState<Theme>("light");

  useEffect(() => {
    const l = localStorage.getItem("ah.lang");
    const th = localStorage.getItem("ah.theme");
    if (l === "ur" || l === "en") setLangState(l);
    if (th === "dark" || th === "light") setThemeState(th);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ur" ? "rtl" : "ltr";
  }, [lang]);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const setLang = useCallback((l: Lang) => {
    localStorage.setItem("ah.lang", l);
    setLangState(l);
  }, []);
  const setTheme = useCallback((t: Theme) => {
    localStorage.setItem("ah.theme", t);
    setThemeState(t);
  }, []);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      let s = lookup(dicts[lang], key) ?? lookup(dicts.en, key) ?? key;
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
      return s;
    },
    [lang],
  );

  const value = useMemo<Ctx>(
    () => ({ lang, theme, dir: lang === "ur" ? "rtl" : "ltr", setLang, setTheme, t }),
    [lang, theme, setLang, setTheme, t],
  );
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePrefs() {
  const ctx = useContext(PrefsContext);
  if (!ctx) throw new Error("usePrefs must be used inside PrefsProvider");
  return ctx;
}
export const useT = () => usePrefs().t;

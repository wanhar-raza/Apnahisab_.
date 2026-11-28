import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type Business = {
  id: string;
  name: string;
  business_type: string | null;
  city: string | null;
  phone: string | null;
  logo_url: string | null;
  opening_cash: number;
};

export const businessesQuery = queryOptions({
  queryKey: ["businesses"],
  queryFn: async (): Promise<Business[]> => {
    const { data, error } = await supabase
      .from("businesses")
      .select("id,name,business_type,city,phone,logo_url,opening_cash")
      .is("deleted_at", null)
      .order("created_at");
    if (error) throw error;
    return data;
  },
});

export const profileQuery = queryOptions({
  queryKey: ["profile"],
  queryFn: async () => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return null;
    const { data } = await supabase
      .from("profiles")
      .select("id,full_name,avatar_url,last_business_id")
      .eq("id", u.user.id)
      .maybeSingle();
    return {
      id: u.user.id,
      email: u.user.email ?? "",
      full_name: data?.full_name ?? (u.user.user_metadata["full_name"] as string | undefined) ?? "",
      avatar_url: data?.avatar_url ?? null,
      last_business_id: data?.last_business_id ?? null,
    };
  },
});

const KEY = "ah.currentBusiness";
export function getStoredBusinessId(): string | null {
  return typeof window === "undefined" ? null : localStorage.getItem(KEY);
}
export function storeBusinessId(id: string) {
  localStorage.setItem(KEY, id);
}

export function pickCurrent(list: Business[], preferred: (string | null)[]): Business | undefined {
  for (const id of preferred) {
    const b = id ? list.find((x) => x.id === id) : undefined;
    if (b) return b;
  }
  return list[0];
}

export async function rememberBusiness(id: string) {
  storeBusinessId(id);
  const { data: u } = await supabase.auth.getUser();
  if (u.user) await supabase.from("profiles").update({ last_business_id: id }).eq("id", u.user.id);
}

/** Where to send someone right after they sign in. */
export async function homeAfterAuth(): Promise<"/onboarding" | "/dashboard"> {
  const { count } = await supabase
    .from("businesses")
    .select("id", { count: "exact", head: true })
    .is("deleted_at", null);
  return count ? "/dashboard" : "/onboarding";
}

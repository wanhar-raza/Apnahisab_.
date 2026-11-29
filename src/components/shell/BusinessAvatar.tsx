import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

export function BusinessAvatar({ name, logoPath, className }: { name: string; logoPath: string | null; className?: string }) {
  const { data: url } = useQuery({
    queryKey: ["logo-url", logoPath],
    enabled: !!logoPath,
    staleTime: 50 * 60 * 1000,
    queryFn: async () => {
      const { data } = await supabase.storage.from("business-files").createSignedUrl(logoPath!, 3600);
      return data?.signedUrl ?? null;
    },
  });
  return (
    <span className={cn("inline-flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-gold/60 bg-forest text-sm font-semibold text-gold", className)}>
      {url ? <img src={url} alt="" className="size-full object-cover" /> : name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

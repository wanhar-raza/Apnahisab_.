import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Only these authenticated RPC declarations are reachable from browser code.
// Full validation and AI inference stay in handler-local server helpers.
export const transcribeAudio = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { base64: string; mimeType: string }) => input)
  .handler(async ({ data }) => {
    const { transcribeAudio } = await import("@/server/notebook");
    return transcribeAudio(data);
  });

export const extractEntries = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { text: string; today: string }) => input)
  .handler(async ({ data }) => {
    const { extractEntries } = await import("@/server/notebook");
    return extractEntries(data);
  });

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createHandler } from "./handler.ts";

function getKey(name: string, legacyName: string): string {
  const raw = Deno.env.get(name);
  if (raw) {
    try {
      const keys = JSON.parse(raw);
      if (typeof keys.default === "string") return keys.default;
    } catch { /* try legacy key */ }
  }
  return Deno.env.get(legacyName) || "";
}

Deno.serve(createHandler(
  {
    url: Deno.env.get("SUPABASE_URL") || "",
    publishableKey: getKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY"),
    secretKey: getKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY"),
  },
  { fetch: (...a) => fetch(...a), now: () => Date.now() },
));

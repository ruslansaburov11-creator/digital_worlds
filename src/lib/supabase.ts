// The browser talks to Supabase ONLY with the publishable key + the signed-in user's session.
// All access rules (who sees what, who has paid) are enforced on the server: RLS, has_module_access, the Edge Functions.
import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const backendConfigured = Boolean(url && key);

export const supabase = backendConfigured
  ? createClient(url as string, key as string, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null;

export const functionsBase = url ? `${url}/functions/v1` : "";

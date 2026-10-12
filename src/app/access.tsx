import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "../lib/auth";
import { callApi } from "../lib/api";

interface ModuleRow { module_id: string; name: string; sort_order: number; has_access: boolean }
interface Access {
  /** null while loading */
  has: Record<string, boolean> | null;
  isOwner: boolean;
  error: string | null;
  refresh(): void;
}
const Ctx = createContext<Access>({ has: null, isOwner: false, error: null, refresh: () => {} });
export const useAccess = () => useContext(Ctx);

/** what the signed-in person may open (from the server's entitlements) and whether they are the OWNER (admin link) */
export function AccessProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const [has, setHas] = useState<Record<string, boolean> | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);
  const uid = session?.user.id;

  useEffect(() => {
    if (!uid) { setHas(null); setIsOwner(false); return; }
    let alive = true;
    callApi<{ modules: ModuleRow[] }>("user-api", "GET", "/modules")
      .then((r) => { if (alive) { setHas(Object.fromEntries(r.modules.map((m) => [m.module_id, m.has_access]))); setError(null); } })
      .catch((e: Error) => { if (alive) { setHas({}); setError(e.message); } });
    // the admin API answers only the OWNER (re-checked in the database); anybody else gets a refusal and sees no admin link
    callApi("admin-api", "GET", "/users?limit=1").then(() => alive && setIsOwner(true)).catch(() => alive && setIsOwner(false));
    return () => { alive = false; };
  }, [uid, tick]);

  const value = useMemo(() => ({ has, isOwner, error, refresh }), [has, isOwner, error, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

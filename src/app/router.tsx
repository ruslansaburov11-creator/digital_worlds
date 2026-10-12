import { createContext, useContext, useEffect, useMemo, useState, type AnchorHTMLAttributes, type ReactNode } from "react";

// Tiny pathname router (no library): the app has a dozen fixed routes.
interface Nav { path: string; search: string; go(to: string, replace?: boolean): void }
const NavContext = createContext<Nav>({ path: "/", search: "", go: () => {} });

export function RouterProvider({ children }: { children: ReactNode }) {
  const [loc, setLoc] = useState({ path: window.location.pathname, search: window.location.search });
  useEffect(() => {
    const onPop = () => setLoc({ path: window.location.pathname, search: window.location.search });
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const value = useMemo<Nav>(() => ({
    path: loc.path.replace(/\/+$/, "") || "/",
    search: loc.search,
    go(to, replace) {
      if (/^https?:\/\//.test(to)) { window.location.assign(to); return; }
      if (replace) window.history.replaceState(null, "", to); else window.history.pushState(null, "", to);
      const u = new URL(to, window.location.origin);
      setLoc({ path: u.pathname, search: u.search });
      window.scrollTo(0, 0);
    },
  }), [loc]);
  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}

export const useNav = () => useContext(NavContext);

export function Link({ to, onClick, ...rest }: { to: string } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  const { go } = useNav();
  return (
    <a
      href={to}
      {...rest}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || rest.target === "_blank") return;
        e.preventDefault();
        go(to);
      }}
    />
  );
}

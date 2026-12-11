import { GlobalStars } from "./components/GlobalStars";
import { HomePage } from "./pages/HomePage";
import { FreeResourcePage } from "./pages/FreeResourcePage";
import { FreeLibraryPage } from "./pages/FreeLibraryPage";
import { LegalPage } from "./pages/LegalPage";
import { appUrl } from "./lib/surface";
import { captureFirstTouch } from "./lib/attribution";
import { useLenis } from "./hooks/useLenis";
import { useReducedMotion } from "./hooks/useReducedMotion";

// A single extra route (/free/:slug) doesn't warrant pulling in a router
// library — plain pathname matching keeps the bundle lean.
const LEGAL_PATH = /^\/legal\/(offer|privacy|consent)\/?$/;
const FREE_RESOURCE_PATH = /^\/free\/([a-zA-Z0-9-]+)\/?$/;
const FREE_LIBRARY_PATH = /^\/free\/?$/;

captureFirstTouch();

/** Account pages live on the app origin (app.ruslanvale.com); old links to them on the marketing site are forwarded there. */
const ACCOUNT_PATH = /^\/(login|register|app(\/.*)?|payment\/success)\/?$/;

function App() {
  const reducedMotion = useReducedMotion();
  const path = window.location.pathname;
  const forwarded = ACCOUNT_PATH.test(path);
  const legalMatch = path.match(LEGAL_PATH);
  useLenis(!reducedMotion && !forwarded && !legalMatch);
  if (forwarded) {
    const target = path.replace(/^\/app(?=\/|$)/, "") || "/";
    window.location.replace(appUrl(`${target}${window.location.search}${window.location.hash}`));
    return null;
  }

  // legal texts: a plain page without the 3D background
  if (legalMatch) return <LegalPage slug={legalMatch[1] as "offer" | "privacy" | "consent"} />;

  const freeResourceMatch = window.location.pathname.match(FREE_RESOURCE_PATH);
  const freeLibrary = FREE_LIBRARY_PATH.test(window.location.pathname);

  return (
    <>
      <GlobalStars />
      {freeResourceMatch ? <FreeResourcePage slug={freeResourceMatch[1]} /> : freeLibrary ? <FreeLibraryPage /> : <HomePage />}
    </>
  );
}

export default App;

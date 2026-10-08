import { GlobalStars } from "./components/GlobalStars";
import { HomePage } from "./pages/HomePage";
import { FreeResourcePage } from "./pages/FreeResourcePage";
import { AuthPage } from "./pages/AuthPage";
import { AppPage } from "./pages/AppPage";
import { HabitsPage } from "./pages/HabitsPage";
import { TasksPage } from "./pages/TasksPage";
import { TodayPage } from "./pages/TodayPage";
import { WeekPage } from "./pages/WeekPage";
import { FinancePage } from "./pages/FinancePage";
import { AnalyticsPage } from "./pages/AnalyticsPage";
import { PaymentSuccessPage } from "./pages/PaymentSuccessPage";
import { AuthProvider } from "./lib/auth";
import { captureFirstTouch } from "./lib/attribution";
import { useLenis } from "./hooks/useLenis";
import { useReducedMotion } from "./hooks/useReducedMotion";

// A single extra route (/free/:slug) doesn't warrant pulling in a router
// library — plain pathname matching keeps the bundle lean.
const FREE_RESOURCE_PATH = /^\/free\/([a-zA-Z0-9-]+)\/?$/;

captureFirstTouch();

/** Account area (login, cabinet, the habits module, payment success): same plain-pathname routing as above. */
function routeFor(path: string) {
  const p = path.replace(/\/+$/, "") || "/";
  if (p === "/login") return <AuthPage mode="login" />;
  if (p === "/register") return <AuthPage mode="register" />;
  if (p === "/app") return <AppPage />;
  if (p === "/app/habits") return <HabitsPage />;
  if (p === "/app/tasks") return <TasksPage />;
  if (p === "/app/today") return <TodayPage />;
  if (p === "/app/week") return <WeekPage />;
  if (p === "/app/finance") return <FinancePage />;
  if (p === "/app/analytics") return <AnalyticsPage />;
  if (p === "/payment/success") return <PaymentSuccessPage />;
  return null;
}

function App() {
  const reducedMotion = useReducedMotion();
  const accountPage = routeFor(window.location.pathname);
  // smooth scrolling is a landing-page effect; it fights with scrollable tables in the app
  useLenis(!reducedMotion && !accountPage);

  const freeResourceMatch = window.location.pathname.match(FREE_RESOURCE_PATH);

  return (
    <AuthProvider>
      <GlobalStars />
      {accountPage ?? (freeResourceMatch ? <FreeResourcePage slug={freeResourceMatch[1]} /> : <HomePage />)}
    </AuthProvider>
  );
}

export default App;

import { useEffect, type ReactNode } from "react";
import "./urlHash";
import "./pwa";
import "./keyboard";
import "./ld.css";
import "./ld-extra.css";
import { AuthProvider, useAuth } from "../lib/auth";
import { captureFirstTouch } from "../lib/attribution";
import { AccessProvider } from "./access";
import { NotifyProvider } from "./notify/context";
import { RouterProvider, useNav } from "./router";
import { applyTheme, storedTheme } from "./theme";
import { ToastProvider } from "./ui";
import { Shell } from "./Shell";
import { AuthPage } from "./pages/AuthPage";
import { ForgotPasswordPage, ResetPasswordPage } from "./pages/PasswordPages";
import { HabitsPage } from "./pages/HabitsPage";
import { TasksPage } from "./pages/TasksPage";
import { TodayPage } from "./pages/TodayPage";
import { WeekPage } from "./pages/WeekPage";
import { FinancePage } from "./pages/FinancePage";
import { AnalyticsPage } from "./pages/AnalyticsPage";
import { AdminPage } from "./pages/AdminPage";
import { AccountPage } from "./pages/AccountPage";
import { AboutPage } from "./pages/AboutPage";
import { BuyPage, PaymentSuccessPage } from "./pages/PaymentPages";
import { Skeleton } from "./ui";
import { bindBackButton, initTelegram } from "./telegram";

captureFirstTouch();
void initTelegram();
applyTheme(storedTheme());
document.title = "Life Dashboard";
// full-screen phones (notch / home indicator): the app draws under the system bars and pads them with env(safe-area-inset-*)
document.querySelector('meta[name="viewport"]')?.setAttribute("content", "width=device-width, initial-scale=1.0, viewport-fit=cover");
document.querySelector('meta[name="theme-color"]')?.setAttribute("content", "#F5F3FA");
// installable app (needed for notifications on iPhone): manifest and Home Screen icon, only on the app address
for (const [rel, href] of [["manifest", "/manifest.webmanifest"], ["apple-touch-icon", "/icons/apple-touch-icon.png"]] as const) {
  const l = document.createElement("link");
  l.rel = rel; l.href = href;
  document.head.appendChild(l);
}
for (const [name, content] of [["apple-mobile-web-app-capable", "yes"], ["apple-mobile-web-app-title", "Life Dashboard"], ["mobile-web-app-capable", "yes"]] as const) {
  const m = document.createElement("meta");
  m.name = name; m.content = content;
  document.head.appendChild(m);
}

/** routes of app.ruslanvale.com (old /app/... addresses keep working) */
function Routes(): ReactNode {
  const { path, go } = useNav();
  const p = path.replace(/^\/app(?=\/|$)/, "") || "/";
  useEffect(() => { if (p !== path) go(p + window.location.search, true); }, [p, path, go]);
  switch (p) {
    case "/login": return <AuthPage mode="login" />;
    case "/register": return <AuthPage mode="register" />;
    case "/forgot-password": return <ForgotPasswordPage />;
    case "/reset-password": return <ResetPasswordPage />;
    case "/tg": return <TelegramEntry />;
    case "/habits": return <HabitsPage />;
    case "/today": return <TodayPage />;
    case "/tasks": return <TasksPage />;
    case "/finance": return <FinancePage />;
    case "/week": return <WeekPage />;
    case "/analytics": return <AnalyticsPage />;
    case "/admin": return <AdminPage />;
    case "/account": return <AccountPage />;
    case "/about": return <AboutPage />;
    case "/payment/success": return <PaymentSuccessPage />;
    default:
      if (p.startsWith("/buy/")) return <BuyPage slug={p.slice(5)} />;
      return <Home />;
  }
}

/** inside Telegram: the native back button follows the app's own navigation */
const TOP_LEVEL = new Set(["/", "/habits", "/today", "/tasks", "/finance", "/week", "/analytics", "/login"]);
function TelegramBridge() {
  const { path, go } = useNav();
  useEffect(() => bindBackButton(!TOP_LEVEL.has(path), () => { if (window.history.length > 1) window.history.back(); else go("/habits"); }), [path, go]);
  return null;
}

/** the Mini App start address (/tg): the same app, opened on TODAY; whoever is not signed in gets the normal sign-in first */
function TelegramEntry() {
  const { session, loading } = useAuth();
  const { go } = useNav();
  useEffect(() => { if (!loading) go(session ? "/today" : "/login?next=/today", true); }, [loading, session, go]);
  return <Shell plain><Skeleton /></Shell>;
}

function Home() {
  const { session, loading } = useAuth();
  const { go } = useNav();
  useEffect(() => { if (!loading) go(session ? "/habits" : "/login", true); }, [loading, session, go]);
  return <Shell plain><Skeleton /></Shell>;
}

export function AppRoot() {
  return (
    <AuthProvider>
      <AccessProvider>
        <RouterProvider>
          <ToastProvider>
            <NotifyProvider>
              <TelegramBridge />
              <Routes />
            </NotifyProvider>
          </ToastProvider>
        </RouterProvider>
      </AccessProvider>
    </AuthProvider>
  );
}

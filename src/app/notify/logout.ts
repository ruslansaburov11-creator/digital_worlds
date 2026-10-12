import { disablePush } from "./push";

/** Signing out forgets this device on the server first: a shared phone or computer must never keep showing the previous person's reminders. */
export async function signOutApp(signOut: () => Promise<void>): Promise<void> {
  try { await disablePush(); } catch { /* signing out must always work */ }
  await signOut();
  window.location.assign("/login");
}

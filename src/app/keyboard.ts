// Phones: while a text field is focused the on-screen keyboard is up. The fixed bottom tab bar would ride on top of the keyboard and
// cover the field, so the page marks itself and the stylesheet hides the bar until the field loses focus (works in browsers, the
// installed app and Telegram's web view alike).
// The mark is always DERIVED from document.activeElement, never toggled by events alone: a field that disappears while focused (a closed
// dialog, a page change) may not fire focusout, and a stuck mark would hide the navigation for good.
const FIELD = "input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=range]), textarea, select";
const root = document.documentElement;
const sync = () => root.classList.toggle("kbd-open", document.activeElement instanceof HTMLElement && document.activeElement.matches(FIELD));

document.addEventListener("focusin", sync);
document.addEventListener("focusout", () => setTimeout(sync, 60));            // focus moving between two fields must not flicker the bar
document.addEventListener("pointerdown", () => setTimeout(sync, 0), true);     // any tap re-checks (a stale mark can survive at most until the next tap)
new MutationObserver(() => sync()).observe(document.body ?? root, { childList: true, subtree: true });

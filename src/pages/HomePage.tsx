import { useEffect } from "react";
import { Navbar } from "../components/Navbar";
import { Hero } from "../components/Hero";
import { Products } from "../components/Products";
import { Services } from "../components/Services";
import { About } from "../components/About";
import { Telegram } from "../components/Telegram";
import { ComingSoon } from "../components/ComingSoonSection";
import { Footer } from "../components/Footer";

// A link like /#products arrives from other pages as a full page load. The browser tries to jump to
// the section before React has drawn it (the element does not exist yet) and never tries again,
// so the visitor stays at the top. Scroll to the anchor ourselves once the page is rendered.
function useScrollToHash() {
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id) return;
    const go = () => document.getElementById(id)?.scrollIntoView();
    go();
    const y = window.scrollY;
    // once more after fonts / images settle, unless the visitor has already started scrolling
    const timer = window.setTimeout(() => {
      if (Math.abs(window.scrollY - y) < 8) go();
    }, 700);
    return () => window.clearTimeout(timer);
  }, []);
}

export function HomePage() {
  useScrollToHash();
  return (
    <>
      <Navbar />
      <main>
        <Hero />
        <Products />
        <Services />
        <About />
        <Telegram />
        <ComingSoon />
      </main>
      <Footer />
    </>
  );
}

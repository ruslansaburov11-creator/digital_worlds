import { GlobalStars } from "./components/GlobalStars";
import { Navbar } from "./components/Navbar";
import { Hero } from "./components/Hero";
import { Products } from "./components/Products";
import { Services } from "./components/Services";
import { About } from "./components/About";
import { Telegram } from "./components/Telegram";
import { ComingSoonSection } from "./components/ComingSoonSection";
import { Footer } from "./components/Footer";
import { siteConfig } from "./data/siteConfig";
import { useLenis } from "./hooks/useLenis";
import { useReducedMotion } from "./hooks/useReducedMotion";

function App() {
  const reducedMotion = useReducedMotion();
  useLenis(!reducedMotion);

  return (
    <>
      <GlobalStars />
      <Navbar />
      <main>
        <Hero />
        <Products />
        <Services />
        <About />
        <Telegram />
        <ComingSoonSection
          id="community"
          eyebrow={siteConfig.community.eyebrow}
          title={siteConfig.community.title}
          description={siteConfig.community.description}
          cta={siteConfig.community.cta}
        />
        <ComingSoonSection
          id="education"
          eyebrow={siteConfig.education.eyebrow}
          title={siteConfig.education.title}
          description={siteConfig.education.description}
          cta={siteConfig.education.cta}
        />
      </main>
      <Footer />
    </>
  );
}

export default App;

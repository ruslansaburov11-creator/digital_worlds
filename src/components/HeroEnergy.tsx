import { HeroPlasma } from "./HeroPlasma";
import "./HeroEnergy.css";

// Living effects drawn on top of the hero artwork, laid out in the picture's own coordinates
// (see .hero-art), so they stay on the orb at every screen size:
//  1. the violet cloud behind the orb (a violet-only cut-out of the artwork; the static cloud and the
//     removed from the hero image; the artwork's glass orb stays) slowly turns and breathes outward from the orb;
//  2. live plasma inside the artwork's orb: a living core and electric filaments (HeroPlasma).

export function HeroEnergy() {
  return (
    <>
      <div className="orb-cloud" aria-hidden="true">
        <img className="orb-cloud-spin" src="/images/orb-nebula.webp" alt="" />
        <img className="orb-cloud-flow" src="/images/orb-nebula.webp" alt="" />
        <img className="orb-cloud-flow b" src="/images/orb-nebula.webp" alt="" />
      </div>
      <HeroPlasma />
    </>
  );
}

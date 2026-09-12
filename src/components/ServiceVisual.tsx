import type { Service } from "../data/services";
import "./ServiceVisual.css";

type ServiceVisualType = Service["visual"];

export function ServiceVisual({ type }: { type: ServiceVisualType }) {
  switch (type) {
    // Digital Strategy: a radar ping sweeping outward toward a target.
    case "radar":
      return (
        <div className="sv sv-radar" aria-hidden="true">
          <span className="sv-radar-ring r1" />
          <span className="sv-radar-ring r2" />
          <span className="sv-radar-ring r3" />
          <span className="sv-radar-core" />
        </div>
      );
    // Content & AI: a small network of nodes with data flowing along the connections.
    case "network":
      return (
        <div className="sv sv-network" aria-hidden="true">
          <svg viewBox="0 0 120 90" className="sv-network-svg">
            <line x1="20" y1="65" x2="60" y2="20" className="sv-network-line" />
            <line x1="60" y1="20" x2="100" y2="55" className="sv-network-line" style={{ animationDelay: "0.3s" }} />
            <line x1="20" y1="65" x2="100" y2="55" className="sv-network-line" style={{ animationDelay: "0.6s" }} />
            <line x1="60" y1="20" x2="60" y2="55" className="sv-network-line" style={{ animationDelay: "0.9s" }} />
            <circle cx="20" cy="65" r="5" className="sv-network-node" />
            <circle cx="60" cy="20" r="5" className="sv-network-node" style={{ animationDelay: "0.4s" }} />
            <circle cx="100" cy="55" r="5" className="sv-network-node" style={{ animationDelay: "0.8s" }} />
            <circle cx="60" cy="55" r="4" className="sv-network-node" style={{ animationDelay: "1.2s" }} />
          </svg>
        </div>
      );
    // Web / Digital: a browser window and a phone screen, side by side.
    case "devices":
      return (
        <div className="sv sv-devices" aria-hidden="true">
          <div className="sv-devices-desktop">
            <span className="sv-devices-dot" />
            <span className="sv-devices-dot" />
            <span className="sv-devices-dot" />
            <span className="sv-devices-line l1" />
            <span className="sv-devices-line l2" />
          </div>
          <div className="sv-devices-phone">
            <span className="sv-devices-phone-glow" />
          </div>
        </div>
      );
    // Product Development: layers assembling into a finished stack.
    case "layers":
      return (
        <div className="sv sv-layers" aria-hidden="true">
          <span className="sv-layer l1" />
          <span className="sv-layer l2" />
          <span className="sv-layer l3" />
        </div>
      );
    default:
      return null;
  }
}

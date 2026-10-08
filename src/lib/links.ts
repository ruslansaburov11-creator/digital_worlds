// Section anchors ("#products") only exist on the landing page. Everywhere else (the free-material
// pages, ...) a bare "#products" would do nothing, so the link has to point at the landing page itself.
export function homeAnchor(hash: string): string {
  return window.location.pathname === "/" ? hash : `/${hash}`;
}

// Section anchors ("#products") only exist on the landing page. Everywhere else (the free-material
// pages, ...) a bare "#products" would do nothing, so the link has to point at the landing page itself.
export function homeAnchor(hash: string): string {
  // a page path (/free) is already absolute; only #anchors need the home page in front of them
  if (!hash.startsWith("#")) return hash;
  return window.location.pathname === "/" ? hash : `/${hash}`;
}

import { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import type { MutableRefObject } from "react";
import { Starfield } from "./Starfield";
import { useWebGLSupport } from "../../hooks/useWebGLSupport";

interface HeroSceneProps {
  parallax: MutableRefObject<{ x: number; y: number }>;
  scrollProgress: MutableRefObject<number>;
  reducedMotion: boolean;
  isMobile: boolean;
}

// The character artwork already contains its own halo ring and energy orb baked in,
// so the WebGL layer only adds the surrounding starfield — extending the cosmic depth
// into the rest of the viewport without duplicating what the image already shows.
export function HeroScene({ parallax, scrollProgress, reducedMotion, isMobile }: HeroSceneProps) {
  const webglSupported = useWebGLSupport();

  if (!webglSupported) {
    return <div className="hero-scene-fallback" aria-hidden="true" />;
  }

  return (
    <Canvas
      className="hero-scene-canvas"
      dpr={[1, isMobile ? 1.5 : 2]}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      camera={{ position: [0, 0, 6], fov: 45 }}
      aria-hidden="true"
    >
      <Suspense fallback={null}>
        <ambientLight intensity={0.3} />
        <Starfield parallax={parallax} scrollProgress={scrollProgress} reducedMotion={reducedMotion} />
      </Suspense>
    </Canvas>
  );
}

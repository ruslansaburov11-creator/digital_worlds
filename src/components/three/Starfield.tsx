import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { MutableRefObject } from "react";

// A soft circular sprite so stars render as glowing dots instead of the
// hard squares THREE.PointsMaterial draws by default with no texture.
let starTexture: THREE.Texture | null = null;
function getStarTexture(): THREE.Texture {
  if (starTexture) return starTexture;
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.35, "rgba(235,225,255,0.85)");
  gradient.addColorStop(1, "rgba(139,61,255,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  starTexture = new THREE.CanvasTexture(canvas);
  return starTexture;
}

interface StarLayerProps {
  count: number;
  radius: number;
  size: number;
  speed: number;
  parallax: MutableRefObject<{ x: number; y: number }>;
  parallaxStrength: number;
  opacity: number;
}

function StarLayer({ count, radius, size, speed, parallax, parallaxStrength, opacity }: StarLayerProps) {
  const ref = useRef<THREE.Points>(null);

  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = radius * (0.4 + Math.random() * 0.6);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 2 - 1);
      arr[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      arr[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.6;
      arr[i * 3 + 2] = r * Math.cos(phi) * 0.5 - radius * 0.3;
    }
    return arr;
  }, [count, radius]);

  useFrame((_, delta) => {
    if (!ref.current) return;
    ref.current.rotation.y += delta * speed;
    const { x, y } = parallax.current;
    ref.current.position.x = THREE.MathUtils.lerp(ref.current.position.x, x * parallaxStrength, 0.03);
    ref.current.position.y = THREE.MathUtils.lerp(ref.current.position.y, -y * parallaxStrength, 0.03);
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        map={getStarTexture()}
        size={size}
        color="#f5f3f8"
        transparent
        opacity={opacity}
        sizeAttenuation
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        userData={{ baseOpacity: opacity }}
      />
    </points>
  );
}

interface StarfieldProps {
  parallax: MutableRefObject<{ x: number; y: number }>;
  scrollProgress: MutableRefObject<number>;
  reducedMotion: boolean;
}

export function Starfield({ parallax, scrollProgress, reducedMotion }: StarfieldProps) {
  const group = useRef<THREE.Group>(null);

  useFrame(() => {
    if (!group.current) return;
    const scroll = scrollProgress.current;
    group.current.position.y = THREE.MathUtils.lerp(group.current.position.y, -scroll * 4, 0.04);
    group.current.traverse((child) => {
      if (child instanceof THREE.Points) {
        const mat = child.material as THREE.PointsMaterial;
        const base = mat.userData.baseOpacity ?? mat.opacity;
        mat.opacity = THREE.MathUtils.lerp(mat.opacity, base * (1 - scroll * 0.7), 0.05);
      }
    });
  });

  return (
    <group ref={group}>
      <StarLayer
        count={reducedMotion ? 200 : 600}
        radius={30}
        size={0.05}
        speed={reducedMotion ? 0 : 0.006}
        parallax={parallax}
        parallaxStrength={0.4}
        opacity={0.9}
      />
      <StarLayer
        count={reducedMotion ? 150 : 400}
        radius={45}
        size={0.08}
        speed={reducedMotion ? 0 : 0.003}
        parallax={parallax}
        parallaxStrength={0.9}
        opacity={0.55}
      />
      <StarLayer
        count={reducedMotion ? 80 : 250}
        radius={60}
        size={0.12}
        speed={reducedMotion ? 0 : 0.0015}
        parallax={parallax}
        parallaxStrength={1.6}
        opacity={0.3}
      />
    </group>
  );
}

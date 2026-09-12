import { useRef } from "react";
import type { ReactNode } from "react";
import { motion, useScroll, useTransform } from "framer-motion";

interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  /** "up" fades in while rising; "scale" fades in while growing from 0.9x. */
  variant?: "up" | "scale";
}

// Ties the reveal directly to scroll position (not a fixed-duration timer),
// so the animation always plays in step with the user's scroll — it can
// never finish "off camera" on a fast scroll and can never look static.
export function ScrollReveal({ children, className, variant = "up" }: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 95%", "start 55%"] });

  const opacity = useTransform(scrollYProgress, [0, 1], [0, 1]);
  const y = useTransform(scrollYProgress, [0, 1], variant === "up" ? [56, 0] : [0, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], variant === "scale" ? [0.9, 1] : [1, 1]);
  const blurValue = useTransform(scrollYProgress, [0, 1], [10, 0]);
  const filter = useTransform(blurValue, (v) => `blur(${v}px)`);

  return (
    <motion.div ref={ref} className={className} style={{ opacity, y, scale, filter }}>
      {children}
    </motion.div>
  );
}

import { motion } from "motion/react";
import { cx } from "@/utils/cx";

interface BlurTextProps {
  text: string;
  className?: string;
  delayStep?: number;
  initialDelay?: number;
}

/**
 * React Bits-inspired word-by-word blur-to-sharp display reveal.
 * Includes vertical descender padding so WebKit GPU filter layers never clip letters like y/g/ğ/p.
 */
export function BlurText({
  text,
  className,
  delayStep = 0.045,
  initialDelay = 0.04,
}: BlurTextProps) {
  const words = text.split(" ");
  return (
    <span className={cx("inline-flex flex-wrap justify-center gap-x-[0.24em]", className)}>
      {words.map((word, idx) => (
        <motion.span
          key={`${word}-${idx}`}
          initial={{ opacity: 0, y: 10, filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{
            duration: 0.45,
            delay: initialDelay + idx * delayStep,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="-mb-[0.14em] inline-block pb-[0.14em] will-change-transform"
        >
          {word}
        </motion.span>
      ))}
    </span>
  );
}

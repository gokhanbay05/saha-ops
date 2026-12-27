import { motion } from "motion/react";

/**
 * Hand-drawn curved arrow tucked gracefully beneath and slightly left of the
 * primary "Canlı Demoyu Başlat" button — zero horizontal collision with side cards.
 */
export function LeftButtonCallout() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-[calc(100%-4px)] -left-24 hidden w-[215px] select-none sm:block"
    >
      <div className="flex items-start justify-end gap-1">
        <motion.p
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.72 }}
          className="font-hand mt-4 -rotate-3 text-right text-[18px] leading-[1.06] font-medium text-tertiary"
        >
          Hazır veriyle tüm rolleri
          <br />
          rehberli turla keşfet
        </motion.p>

        <svg
          viewBox="0 0 64 56"
          fill="none"
          className="h-12 w-14 shrink-0 text-tertiary/85 dark:text-tertiary"
        >
          {/* Sweeping curve from handwritten note up-right into the primary button */}
          <motion.path
            d="M 8 44 C 28 44, 46 32, 52 10"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.48, ease: [0.22, 1, 0.36, 1] }}
          />
          <motion.path
            d="M 44 16 L 52 9 L 58 19"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.25, delay: 0.92, ease: "easeOut" }}
          />
        </svg>
      </div>
    </div>
  );
}

/**
 * Hand-drawn curved arrow tucked gracefully beneath and slightly right of the
 * secondary "Kendi Markanı Kur" button — zero horizontal collision with side cards.
 */
export function RightButtonCallout() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-[calc(100%-4px)] -right-24 hidden w-[215px] select-none sm:block"
    >
      <div className="flex items-start justify-start gap-1">
        <svg
          viewBox="0 0 64 56"
          fill="none"
          className="h-12 w-14 shrink-0 text-tertiary/85 dark:text-tertiary"
        >
          {/* Sweeping curve from handwritten note up-left into the secondary button */}
          <motion.path
            d="M 56 44 C 36 44, 18 32, 12 10"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.58, ease: [0.22, 1, 0.36, 1] }}
          />
          <motion.path
            d="M 6 19 L 12 9 L 20 16"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.25, delay: 1.02, ease: "easeOut" }}
          />
        </svg>

        <motion.p
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.82 }}
          className="font-hand mt-4 rotate-3 text-left text-[18px] leading-[1.06] font-medium text-tertiary"
        >
          Sıfırdan kendi restoran
          <br />
          ağını kur
        </motion.p>
      </div>
    </div>
  );
}

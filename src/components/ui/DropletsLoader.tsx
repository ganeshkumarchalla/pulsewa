"use client";

import * as React from "react";
import { motion } from "motion/react";

export function DropletsLoader({
  label = "Connecting your WhatsApp...",
}: {
  label?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-8">
      <div className="flex items-center gap-2.5" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="h-2.5 w-2.5 rounded-full bg-[#0F766E] dark:bg-teal-400"
            animate={{
              y: [0, -7, 0],
              scale: [0.85, 1.15, 0.85],
              opacity: [0.45, 1, 0.45],
            }}
            transition={{
              duration: 1.05,
              repeat: Infinity,
              ease: "easeInOut",
              delay: i * 0.16,
            }}
          />
        ))}
      </div>
      <p className="text-sm font-medium text-[var(--text-secondary)] tracking-tight">
        {label}
      </p>
    </div>
  );
}

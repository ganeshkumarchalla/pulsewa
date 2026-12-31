"use client";

import * as React from "react";
import { motion } from "motion/react";

export function Switch({
  checked,
  onCheckedChange,
  disabled = false,
  ariaLabel,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  return (
    <motion.button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      whileTap={{ scale: 0.94 }}
      onClick={() => onCheckedChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200 cursor-pointer disabled:opacity-50 px-0.5 ${
        checked
          ? "bg-teal-600 border-teal-500 justify-end"
          : "bg-zinc-200 dark:bg-white/15 border-zinc-300 dark:border-white/20 justify-start"
      }`}
    >
      <motion.span
        layout
        transition={{ type: "spring", bounce: 0.15, duration: 0.3 }}
        className="pointer-events-none inline-block h-4.5 w-4.5 rounded-full bg-white shadow-xs"
      />
    </motion.button>
  );
}

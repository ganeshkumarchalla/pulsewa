"use client";

import * as React from "react";
import { motion } from "motion/react";

interface CardProps {
  className?: string;
  staggerIndex?: number;
  children?: React.ReactNode;
}

export function Card({
  className = "",
  staggerIndex,
  children,
}: CardProps) {
  return (
    <motion.div
      initial={staggerIndex !== undefined ? { opacity: 0, y: 10 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        type: "spring",
        bounce: 0,
        duration: 0.4,
        delay: staggerIndex !== undefined ? staggerIndex * 0.055 : 0,
      }}
      className={`liquid-glass bg-white dark:bg-transparent border border-zinc-200/75 dark:border-white/[0.16] rounded-[26px] shadow-xs transition-colors ${className}`}
    >
      {children}
    </motion.div>
  );
}

export function CardHeader({
  className = "",
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`px-6 py-4 border-b border-zinc-100 dark:border-white/[0.1] flex items-center justify-between gap-3 ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardContent({
  className = "",
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`p-6 ${className}`} {...props}>
      {children}
    </div>
  );
}

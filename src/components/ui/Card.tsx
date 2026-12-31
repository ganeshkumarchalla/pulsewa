import * as React from "react";

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  staggerIndex?: number;
}

export function Card({
  className = "",
  staggerIndex,
  style,
  children,
  ...props
}: CardProps) {
  const staggerStyle =
    staggerIndex !== undefined
      ? ({ ...style, "--stagger": staggerIndex } as React.CSSProperties)
      : style;

  return (
    <div
      style={staggerStyle}
      className={`${
        staggerIndex !== undefined ? "stagger-in " : ""
      }liquid-glass bg-white dark:bg-transparent border border-zinc-200/75 dark:border-white/[0.16] rounded-[26px] shadow-xs transition-colors ${className}`}
      {...props}
    >
      {children}
    </div>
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

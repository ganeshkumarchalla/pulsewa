"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

export function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = (hhmm || "09:00").split(":");
  const h24 = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h24) || Number.isNaN(m)) return "9:00 AM";
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

function parseTime24(hhmm: string) {
  const [hStr, mStr] = (hhmm || "09:00").split(":");
  const h24 = Number(hStr);
  const m = Number(mStr);
  const validH = Number.isNaN(h24) ? 9 : Math.max(0, Math.min(23, h24));
  const validM = Number.isNaN(m) ? 0 : Math.max(0, Math.min(59, m));
  const period: "AM" | "PM" = validH >= 12 ? "PM" : "AM";
  const hour12 = validH % 12 === 0 ? 12 : validH % 12;
  return { hour12, minute: validM, period };
}

function toTime24(hour12: number, minute: number, period: "AM" | "PM"): string {
  let h24 = hour12 % 12;
  if (period === "PM") h24 += 12;
  return `${String(h24).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES = Array.from({ length: 60 }, (_, i) => i);
const PERIODS: ("AM" | "PM")[] = ["AM", "PM"];

function FrostedDropdown<T extends string | number>({
  value,
  options,
  formatOption,
  onSelect,
  ariaLabel,
  compact,
}: {
  value: T;
  options: T[];
  formatOption: (val: T) => string;
  onSelect: (val: T) => void;
  ariaLabel: string;
  compact: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [openUpward, setOpenUpward] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  const toggleOpen = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next && ref.current) {
        const rect = ref.current.getBoundingClientRect();
        setOpenUpward(window.innerHeight - rect.bottom < 240);
      }
      return next;
    });
  };

  React.useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={toggleOpen}
        className={`apple-press inline-flex items-center justify-between gap-1.5 font-mono tabular-nums text-[var(--text-primary)] border border-[var(--border)] bg-white/70 dark:bg-white/[0.06] backdrop-blur-xl hover:bg-white/95 dark:hover:bg-white/[0.1] transition-colors cursor-pointer ${
          compact
            ? "h-7 px-2.5 rounded-lg text-xs min-w-[54px]"
            : "h-10 px-3 rounded-xl text-sm min-w-[68px]"
        }`}
      >
        <span>{formatOption(value)}</span>
        <ChevronDown
          className={`h-3 w-3 text-[var(--text-muted)] transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: openUpward ? -4 : 4, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: openUpward ? -4 : 4, scale: 0.96 }}
            transition={{ type: "spring", bounce: 0, duration: 0.2 }}
            className={`absolute left-0 z-50 min-w-full max-h-52 overflow-y-auto rounded-xl border border-zinc-200/80 dark:border-white/[0.14] bg-white/85 dark:bg-[#141417]/85 backdrop-blur-2xl shadow-lg p-1 ${
              openUpward ? "bottom-full mb-1.5" : "top-full mt-1.5"
            }`}
          >
            {options.map((opt) => {
              const selected = opt === value;
              return (
                <button
                  key={String(opt)}
                  type="button"
                  onClick={() => {
                    onSelect(opt);
                    setOpen(false);
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-mono tabular-nums transition-colors cursor-pointer ${
                    selected
                      ? "bg-[var(--text-primary)] text-[var(--bg)] font-semibold"
                      : "text-[var(--text-primary)] hover:bg-zinc-900/5 dark:hover:bg-white/10"
                  }`}
                >
                  {formatOption(opt)}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function TimeSelect({
  value,
  onChange,
  compact = false,
}: {
  value: string;
  onChange: (nextHHMM: string) => void;
  compact?: boolean;
}) {
  const { hour12, minute, period } = parseTime24(value);

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <FrostedDropdown
        ariaLabel="Hour"
        compact={compact}
        value={hour12}
        options={HOURS}
        formatOption={(h) => String(h).padStart(2, "0")}
        onSelect={(h) => onChange(toTime24(h, minute, period))}
      />
      <span className="text-xs text-[var(--text-muted)] font-semibold">:</span>
      <FrostedDropdown
        ariaLabel="Minute"
        compact={compact}
        value={minute}
        options={MINUTES}
        formatOption={(m) => String(m).padStart(2, "0")}
        onSelect={(m) => onChange(toTime24(hour12, m, period))}
      />
      <FrostedDropdown
        ariaLabel="AM or PM"
        compact={compact}
        value={period}
        options={PERIODS}
        formatOption={(p) => p}
        onSelect={(p) => onChange(toTime24(hour12, minute, p))}
      />
    </div>
  );
}

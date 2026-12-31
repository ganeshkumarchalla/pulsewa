"use client";

import * as React from "react";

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

  const selectCls = compact
    ? "h-7 px-2 rounded-lg border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-[#1c1c21] text-xs font-mono tabular-nums text-[#09090B] dark:text-zinc-100 focus:outline-none cursor-pointer"
    : "h-10 px-3 rounded-xl border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-[#1c1c21] text-sm font-mono tabular-nums text-[#09090B] dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400/30 cursor-pointer";

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <select
        aria-label="Hour"
        value={hour12}
        onChange={(e) => onChange(toTime24(Number(e.target.value), minute, period))}
        className={selectCls}
      >
        {HOURS.map((h) => (
          <option key={h} value={h}>
            {String(h).padStart(2, "0")}
          </option>
        ))}
      </select>
      <span className="text-xs text-[#71717A] dark:text-zinc-400 font-semibold">:</span>
      <select
        aria-label="Minute"
        value={minute}
        onChange={(e) => onChange(toTime24(hour12, Number(e.target.value), period))}
        className={selectCls}
      >
        {MINUTES.map((m) => (
          <option key={m} value={m}>
            {String(m).padStart(2, "0")}
          </option>
        ))}
      </select>
      <select
        aria-label="AM or PM"
        value={period}
        onChange={(e) =>
          onChange(toTime24(hour12, minute, e.target.value as "AM" | "PM"))
        }
        className={selectCls}
      >
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </div>
  );
}

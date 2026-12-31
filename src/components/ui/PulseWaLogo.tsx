import * as React from "react";

export function PulseWaLogo({
  size = "sm",
  showWordmark = true,
}: {
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
}) {
  const sizeCls =
    size === "lg" ? "h-10 w-10" : size === "md" ? "h-8 w-8" : "h-7 w-7";

  return (
    <span className="inline-flex items-center gap-2.5 min-w-0">
      <svg
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${sizeCls} shrink-0 rounded-[9px] shadow-[0_1px_2px_rgba(37,211,102,0.28)]`}
        aria-hidden="true"
      >
        <rect width="32" height="32" rx="9" fill="#0F766E" />
        <rect
          x="0.5"
          y="0.5"
          width="31"
          height="31"
          rx="8.5"
          stroke="white"
          strokeOpacity="0.18"
        />
        <path
          d="M16 7.5C11.3 7.5 7.5 11.1 7.5 15.6C7.5 17.3 8.05 18.9 9 20.2L8 24.5L12.5 23.4C13.6 23.9 14.8 24.2 16 24.2C20.7 24.2 24.5 20.6 24.5 16.1C24.5 11.5 20.7 7.5 16 7.5Z"
          stroke="white"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M11.5 16H13.5L15 13L17 18.5L18.5 16H20.5"
          stroke="white"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showWordmark && (
        <span className="font-semibold text-sm tracking-[-0.02em] text-[#09090B] dark:text-[#eef4ff] truncate">
          PulseWA
        </span>
      )}
    </span>
  );
}

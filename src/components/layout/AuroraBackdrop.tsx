import * as React from "react";

export function AuroraBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden hidden dark:block"
    >
      <div
        className="absolute -top-36 -left-32 h-[520px] w-[520px] rounded-full blur-3xl opacity-70"
        style={{
          background:
            "radial-gradient(circle, rgba(56,189,248,0.22) 0%, rgba(45,212,191,0.08) 45%, transparent 72%)",
        }}
      />
      <div
        className="absolute -bottom-44 -right-28 h-[560px] w-[560px] rounded-full blur-3xl opacity-70"
        style={{
          background:
            "radial-gradient(circle, rgba(99,102,241,0.22) 0%, rgba(56,189,248,0.09) 48%, transparent 75%)",
        }}
      />
    </div>
  );
}

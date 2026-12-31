"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Clock,
  History,
  Settings,
  Moon,
  Sun,
} from "lucide-react";
import { motion } from "motion/react";
import { useWa } from "@/context/wa-context";
import { PulseWaLogo } from "@/components/ui/PulseWaLogo";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Composer", icon: LayoutDashboard },
  { href: "/automations", label: "Schedules", icon: Clock },
  { href: "/history", label: "Logs", icon: History },
  { href: "/settings", label: "Session", icon: Settings },
];

export default function AppShellLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { session, loadingSession, theme, toggleTheme } = useWa();

  const needsDeviceLink = Boolean(
    session?.connected &&
      session.workerConfigured &&
      session.workerStatus !== "connected" &&
      session.workerStatus !== "connecting"
  );

  React.useEffect(() => {
    if (!loadingSession && (!session?.connected || needsDeviceLink)) {
      router.replace("/");
    }
  }, [loadingSession, session?.connected, needsDeviceLink, router]);

  if (loadingSession || !session?.connected || needsDeviceLink) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-[var(--text-secondary)]">
        Opening PulseWA...
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text-primary)]">
      <header className="sticky top-0 z-20 h-14 border-b border-[var(--border)] apple-glass">
        <div className="max-w-5xl mx-auto px-4 sm:px-8 h-full flex items-center justify-between gap-4">
          <div className="flex items-center gap-8 h-full">
            <Link href="/dashboard">
              <PulseWaLogo size="sm" showWordmark />
            </Link>
            <nav className="hidden md:flex items-center gap-6 h-full">
              {NAV_ITEMS.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`relative h-full inline-flex items-center text-[13.5px] font-medium transition-colors whitespace-nowrap ${
                      active
                        ? "text-[var(--text-primary)]"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {item.label}
                    {active && (
                      <motion.span
                        layoutId="pulsewa-nav-underline"
                        transition={{ type: "spring", bounce: 0, duration: 0.34 }}
                        className="absolute bottom-0 left-0 right-0 h-[2px] bg-[var(--text-primary)]"
                      />
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3 min-w-0">
            <span className="text-[13px] font-medium text-[var(--text-secondary)] tabular-nums truncate max-w-[140px] sm:max-w-none">
              {session.displayName}
              {session.displayName !== session.phoneNumber && (
                <span className="hidden sm:inline text-[var(--text-muted)]">
                  {" "}
                  · {session.phoneNumber}
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="apple-press h-8 w-8 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-zinc-100 dark:hover:bg-white/[0.06] flex items-center justify-center cursor-pointer"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-8 py-8 pb-24 md:pb-14">
        <motion.div
          key={pathname}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", bounce: 0, duration: 0.32 }}
        >
          {children}
        </motion.div>
      </main>

      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-[var(--border)] apple-glass px-2 pt-1.5 pb-[calc(env(safe-area-inset-bottom)+0.375rem)] flex items-center justify-around">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 px-3 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                active
                  ? "text-[var(--text-primary)]"
                  : "text-[var(--text-muted)]"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

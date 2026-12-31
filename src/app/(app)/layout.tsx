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
      <div className="min-h-screen flex items-center justify-center text-xs text-[var(--text-secondary)]">
        Opening PulseWA...
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col text-[var(--text-primary)]">
      <header className="sticky top-0 z-20 h-15 border-b border-zinc-200/75 dark:border-white/[0.12] apple-glass">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-full flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link href="/dashboard">
              <PulseWaLogo size="sm" showWordmark />
            </Link>
            <nav className="hidden md:flex items-center gap-1">
              {NAV_ITEMS.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`relative px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? "text-white dark:text-[#080d1a]"
                        : "text-[#52525B] dark:text-zinc-400 hover:text-[#09090B] dark:hover:text-white"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="pulsewa-active-nav"
                        transition={{ type: "spring", bounce: 0, duration: 0.36 }}
                        className="absolute inset-0 rounded-full bg-[#09090B] dark:bg-white -z-10"
                      />
                    )}
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-xs font-medium text-[#52525B] dark:text-zinc-300 tabular-nums truncate max-w-[130px] sm:max-w-none">
              {session.displayName}
              <span className="hidden sm:inline"> • {session.phoneNumber}</span>
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="apple-press h-8 w-8 rounded-full border border-zinc-200/80 dark:border-white/[0.14] bg-white/80 dark:bg-white/[0.06] text-[#52525B] dark:text-[#a8bbe0] flex items-center justify-center cursor-pointer"
            >
              {theme === "dark" ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 pb-24 md:pb-10">
        <motion.div
          key={pathname}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", bounce: 0, duration: 0.36 }}
        >
          {children}
        </motion.div>
      </main>

      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-zinc-200/80 dark:border-white/[0.1] apple-glass px-2 pt-1.5 pb-[calc(env(safe-area-inset-bottom)+0.375rem)] flex items-center justify-around">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-xl text-[11px] font-medium whitespace-nowrap ${
                active
                  ? "text-teal-600 dark:text-[#8ed5ff]"
                  : "text-[#71717A] dark:text-[#a8bbe0]"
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

"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Moon, Sun, RefreshCw } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { PulseWaLogo } from "@/components/ui/PulseWaLogo";
import { Button } from "@/components/ui/Button";
import { useWa } from "@/context/wa-context";

export default function LandingPage() {
  const router = useRouter();
  const {
    theme,
    toggleTheme,
    session,
    loadingSession,
    connectWhatsApp,
    refreshSession,
    disconnectWhatsApp,
  } = useWa();
  const [phoneNumber, setPhoneNumber] = React.useState("");
  const [connecting, setConnecting] = React.useState(false);

  const needsDeviceLink = Boolean(
    session?.connected &&
      session.workerConfigured &&
      session.workerStatus !== "connected" &&
      session.workerStatus !== "connecting"
  );

  React.useEffect(() => {
    if (!loadingSession && session?.connected && !needsDeviceLink) {
      router.replace("/dashboard");
    }
  }, [loadingSession, session?.connected, needsDeviceLink, router]);

  React.useEffect(() => {
    if (!needsDeviceLink) return;
    const timer = setInterval(() => {
      refreshSession();
    }, 3000);
    return () => clearInterval(timer);
  }, [needsDeviceLink, refreshSession]);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setConnecting(true);
    await connectWhatsApp({
      phoneNumber,
    });
    setConnecting(false);
  };

  if (loadingSession || (session?.connected && !needsDeviceLink)) {
    return (
      <div className="min-h-screen flex items-center justify-center text-xs text-[var(--text-secondary)]">
        Opening PulseWA...
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col justify-between text-[var(--text-primary)]">
      <header className="sticky top-0 z-30 h-16 border-b border-zinc-200/75 dark:border-white/[0.14] apple-glass">
        <div className="max-w-5xl mx-auto px-5 sm:px-8 h-full flex items-center justify-between">
          <PulseWaLogo size="sm" showWordmark />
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
      </header>

      <main className="flex-1 flex items-center">
        <div className="max-w-5xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-10 lg:gap-14 items-center">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: "spring", bounce: 0, duration: 0.45 }}
              className="lg:col-span-6 space-y-2.5 sm:space-y-4"
            >
              <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.03em] leading-[1.08] text-[#09090B] dark:text-zinc-100">
                Automate every WhatsApp update.
              </h1>
              <p className="text-sm sm:text-base text-[#52525B] dark:text-zinc-400 leading-relaxed max-w-[46ch]">
                Connect your WhatsApp number once, type your message, attach your files, and send automatically every day at your chosen time.
              </p>
            </motion.div>

            <div className="lg:col-span-6 lg:max-w-[420px] lg:ml-auto w-full">
              <AnimatePresence mode="wait">
              {needsDeviceLink && session ? (
                <motion.div
                  key="pairing-card"
                  initial={{ opacity: 0, y: 12, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.985 }}
                  transition={{ type: "spring", bounce: 0, duration: 0.38 }}
                  className="liquid-glass bg-white dark:bg-transparent border border-zinc-200/80 dark:border-white/[0.17] rounded-[24px] sm:rounded-[28px] p-5 sm:p-8 shadow-xl space-y-4 sm:space-y-5"
                >
                  <div className="space-y-1">
                    <h2 className="text-lg font-semibold tracking-tight text-[#09090B] dark:text-zinc-100">
                      Link Your WhatsApp
                    </h2>
                    <p className="text-xs text-[#71717A] dark:text-zinc-400">
                      Open WhatsApp on your phone → <strong>Linked Devices → Link a Device → Link with phone number</strong>
                    </p>
                  </div>

                  {session.pairingCode && (
                    <div className="rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200/80 dark:border-white/[0.12] p-4 text-center space-y-1.5">
                      <span className="text-[11px] uppercase tracking-wider text-[#71717A] dark:text-zinc-400 block">
                        8-Digit Pairing Code
                      </span>
                      <code className="text-xl sm:text-2xl font-mono font-bold tracking-[0.16em] sm:tracking-[0.22em] text-[#09090B] dark:text-white">
                        {session.pairingCode}
                      </code>
                    </div>
                  )}

                  {session.qrDataUrl && (
                    <div className="flex flex-col items-center gap-2.5">
                      <div className="rounded-2xl border border-zinc-200 bg-white p-3 shadow-xs">
                        <img
                          src={session.qrDataUrl}
                          alt="WhatsApp Linked Device QR"
                          style={{ imageRendering: "pixelated" }}
                          className="h-52 w-52 sm:h-56 sm:w-56 block"
                        />
                      </div>
                      <span className="text-[11px] text-[#71717A] dark:text-zinc-400">
                        Scan directly in WhatsApp → Linked Devices
                      </span>
                    </div>
                  )}

                  {!session.pairingCode && !session.qrDataUrl && (
                    <p className="text-xs text-[#71717A] dark:text-zinc-400 text-center py-4">
                      Generating pairing code...
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={disconnectWhatsApp}
                    >
                      Change Number
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => refreshSession()}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Check Link</span>
                    </Button>
                  </div>
                </motion.div>
              ) : (
                <motion.form
                  key="connect-form"
                  initial={{ opacity: 0, y: 12, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.985 }}
                  transition={{ type: "spring", bounce: 0, duration: 0.38 }}
                  onSubmit={handleConnect}
                  className="liquid-glass bg-white dark:bg-transparent border border-zinc-200/80 dark:border-white/[0.17] rounded-[24px] sm:rounded-[28px] p-5 sm:p-8 shadow-xl space-y-4 sm:space-y-5"
                >
                  <div className="space-y-1">
                    <h2 className="text-lg font-semibold tracking-tight text-[#09090B] dark:text-zinc-100">
                      Connect WhatsApp
                    </h2>
                    <p className="text-xs text-[#71717A] dark:text-zinc-400">
                      Enter your mobile number to get started
                    </p>
                  </div>

                  <div className="space-y-3.5">
                    <div>
                      <label className="text-xs font-medium text-[#52525B] dark:text-zinc-400 block mb-1">
                        WhatsApp Mobile Number
                      </label>
                      <input
                        type="tel"
                        required
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full h-10 px-3.5 rounded-xl border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-white/[0.05] text-sm font-mono tabular-nums text-[#09090B] dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400/30"
                      />
                    </div>
                  </div>

                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    loading={connecting}
                    className="w-full"
                  >
                    <span>Connect WhatsApp</span>
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </motion.form>
              )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-zinc-200/75 dark:border-white/[0.12] py-4 text-center text-xs text-[#71717A] dark:text-zinc-500">
        PulseWA
      </footer>
    </div>
  );
}

"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Moon, Sun, RefreshCw } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { PulseWaLogo } from "@/components/ui/PulseWaLogo";
import { Button } from "@/components/ui/Button";
import { DropletsLoader } from "@/components/ui/DropletsLoader";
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
  const [requestingCode, setRequestingCode] = React.useState(false);

  const isLinkingHandshake = Boolean(
    session?.connected &&
      session.workerConfigured &&
      session.workerStatus === "connecting"
  );

  const needsDeviceLink = Boolean(
    session?.connected &&
      session.workerConfigured &&
      session.workerStatus !== "connected" &&
      session.workerStatus !== "connecting"
  );

  React.useEffect(() => {
    if (!loadingSession && session?.connected && !needsDeviceLink && !isLinkingHandshake) {
      router.replace("/dashboard");
    }
  }, [loadingSession, session?.connected, needsDeviceLink, isLinkingHandshake, router]);

  React.useEffect(() => {
    if ((!needsDeviceLink && !isLinkingHandshake) || requestingCode) return;
    const timer = setInterval(() => {
      refreshSession();
    }, 1000);
    return () => clearInterval(timer);
  }, [needsDeviceLink, isLinkingHandshake, requestingCode, refreshSession]);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setConnecting(true);
    try {
      await connectWhatsApp({ phoneNumber });
    } finally {
      setConnecting(false);
    }
  };

  if (loadingSession || (session?.connected && !needsDeviceLink && !isLinkingHandshake)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)]">
        <DropletsLoader label="Opening PulseWA..." />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[var(--bg)] text-[var(--text-primary)]">
      <header className="sticky top-0 z-30 h-14 border-b border-[var(--border)] apple-glass">
        <div className="max-w-5xl mx-auto px-5 sm:px-8 h-full flex items-center justify-between">
          <PulseWaLogo size="sm" showWordmark />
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
      </header>

      <main className="flex-1 flex items-center">
        <div className="max-w-5xl w-full mx-auto px-5 sm:px-8 py-12 sm:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: "spring", bounce: 0, duration: 0.4 }}
              className="lg:col-span-6 space-y-4"
            >
              <h1 className="text-4xl sm:text-[52px] font-semibold tracking-[-0.035em] leading-[1.06] text-[var(--text-primary)]">
                Daily WhatsApp messages, sent on schedule.
              </h1>
              <p className="text-base sm:text-[17px] text-[var(--text-secondary)] leading-relaxed max-w-[42ch]">
                Link your WhatsApp once, choose your groups or contacts, attach files, and deliver automatically every day at your chosen time.
              </p>
            </motion.div>

            <div className="lg:col-span-6 lg:border-l lg:border-[var(--border)] lg:pl-14 w-full max-w-md">
              <AnimatePresence mode="wait">
                {isLinkingHandshake ? (
                  <motion.div
                    key="connecting-droplets"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ type: "spring", bounce: 0, duration: 0.32 }}
                    className="py-6"
                  >
                    <DropletsLoader label="Connecting your WhatsApp..." />
                  </motion.div>
                ) : needsDeviceLink && session ? (
                  <motion.div
                    key="pairing"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ type: "spring", bounce: 0, duration: 0.35 }}
                    className="space-y-6"
                  >
                    <div className="space-y-1.5">
                      <h2 className="text-xl font-semibold text-[var(--text-primary)]">
                        Link your WhatsApp
                      </h2>
                      <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                        {session.pairingCode ? (
                          <>
                            On your phone, open <strong>WhatsApp → Linked Devices → Link a Device → Link with phone number instead</strong> and enter this code.
                          </>
                        ) : (
                          <>
                            On your phone, open <strong>WhatsApp → Linked Devices → Link a Device</strong> and scan the QR code below.
                          </>
                        )}
                      </p>
                    </div>

                    {session.pairingCode && (
                      <div className="py-4 border-y border-[var(--border)] space-y-1">
                        <span className="text-xs font-medium text-[var(--text-muted)] block">
                          8-Digit Pairing Code
                        </span>
                        <code className="text-3xl font-mono font-semibold tracking-[0.2em] text-[var(--text-primary)]">
                          {session.pairingCode.length === 8
                            ? `${session.pairingCode.slice(0, 4)}-${session.pairingCode.slice(4)}`
                            : session.pairingCode}
                        </code>
                      </div>
                    )}

                    {session.qrDataUrl && (
                      <div className="space-y-2">
                        <div className="inline-block bg-white p-3 rounded-xl border border-zinc-200">
                          <img
                            src={session.qrDataUrl}
                            alt="WhatsApp Linked Device QR"
                            style={{ imageRendering: "pixelated" }}
                            className="h-52 w-52 sm:h-56 sm:w-56 block"
                          />
                        </div>
                        <p className="text-xs text-[var(--text-muted)]">
                          Point your WhatsApp scanner at this QR code
                        </p>
                      </div>
                    )}

                    {!session.pairingCode && !session.qrDataUrl && (
                      <p className="text-sm text-[var(--text-secondary)] py-4">
                        Preparing pairing code...
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      {!session.pairingCode && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="md"
                          loading={requestingCode}
                          onClick={async () => {
                            if (
                              session.workerStatus === "connected" ||
                              session.workerStatus === "connecting"
                            ) {
                              return;
                            }
                            setRequestingCode(true);
                            try {
                              await connectWhatsApp({
                                phoneNumber: session.phoneNumber,
                                usePairingCode: true,
                              });
                            } finally {
                              setRequestingCode(false);
                            }
                          }}
                        >
                          <span>Use Phone Code Instead</span>
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="md"
                        onClick={() => refreshSession()}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Check Link</span>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="md"
                        onClick={disconnectWhatsApp}
                      >
                        Change Number
                      </Button>
                    </div>
                  </motion.div>
                ) : (
                  <motion.form
                    key="connect"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ type: "spring", bounce: 0, duration: 0.35 }}
                    onSubmit={handleConnect}
                    className="space-y-6"
                  >
                    <div className="space-y-1">
                      <h2 className="text-xl font-semibold text-[var(--text-primary)]">
                        Sign in with WhatsApp
                      </h2>
                      <p className="text-sm text-[var(--text-secondary)]">
                        Enter your mobile number to connect or resume your session.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <label className="text-sm font-medium text-[var(--text-primary)] block">
                        Mobile Number
                      </label>
                      <input
                        type="tel"
                        required
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full h-11 px-3.5 rounded-lg border border-[var(--border)] bg-transparent text-[15px] font-mono tabular-nums text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-zinc-900 dark:focus:border-white transition-colors"
                      />
                    </div>

                    <Button
                      type="submit"
                      variant="primary"
                      size="lg"
                      loading={connecting}
                      className="w-full"
                    >
                      <span>Continue</span>
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </motion.form>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-[var(--border)] py-4">
        <div className="max-w-5xl mx-auto px-5 sm:px-8 text-xs text-[var(--text-muted)]">
          PulseWA
        </div>
      </footer>
    </div>
  );
}

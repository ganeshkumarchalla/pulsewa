"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Moon, Sun } from "lucide-react";
import { PulseWaLogo } from "@/components/ui/PulseWaLogo";
import { Button } from "@/components/ui/Button";
import { useWa } from "@/context/wa-context";

export default function LandingPage() {
  const router = useRouter();
  const { theme, toggleTheme, session, connectWhatsApp } = useWa();
  const [phoneNumberId, setPhoneNumberId] = React.useState("");
  const [accessToken, setAccessToken] = React.useState("");
  const [displayName, setDisplayName] = React.useState("");
  const [connecting, setConnecting] = React.useState(false);

  React.useEffect(() => {
    if (session?.connected) {
      router.replace("/dashboard");
    }
  }, [session, router]);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setConnecting(true);
    const ok = await connectWhatsApp({
      phoneNumberId,
      accessToken,
      displayName,
    });
    setConnecting(false);
    if (ok) {
      router.push("/dashboard");
    }
  };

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
        <div className="max-w-5xl w-full mx-auto px-5 sm:px-8 py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div
              style={{ "--stagger": 0 } as React.CSSProperties}
              className="stagger-in lg:col-span-6 space-y-4"
            >
              <h1 className="text-4xl sm:text-5xl font-bold tracking-[-0.03em] leading-[1.08] text-[#09090B] dark:text-[#eef4ff]">
                Automate every WhatsApp update.
              </h1>
              <p className="text-[15px] sm:text-base text-[#52525B] dark:text-[#a8bbe0] leading-relaxed max-w-[46ch]">
                Connect your WhatsApp Business account once, type your message, attach your files, and send automatically every day at your chosen time.
              </p>
            </div>

            <div
              style={{ "--stagger": 1 } as React.CSSProperties}
              className="stagger-in lg:col-span-6 lg:max-w-[440px] lg:ml-auto w-full"
            >
              <form
                onSubmit={handleConnect}
                className="liquid-glass bg-white dark:bg-transparent border border-zinc-200/80 dark:border-white/[0.17] rounded-[28px] p-7 sm:p-8 shadow-xl space-y-4"
              >
                <div className="space-y-1">
                  <h2 className="text-lg font-semibold tracking-tight text-[#09090B] dark:text-[#eef4ff]">
                    Connect WhatsApp
                  </h2>
                  <p className="text-xs text-[#71717A] dark:text-[#a8bbe0]">
                    Encrypted session stored in Supabase
                  </p>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-medium text-[#52525B] dark:text-[#a8bbe0] block mb-1">
                      Account Name
                    </label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g., My Business"
                      className="w-full h-10 px-3.5 rounded-xl border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-white/[0.05] text-sm text-[#09090B] dark:text-[#eef4ff] focus:outline-none focus:ring-2 focus:ring-sky-400/30"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-medium text-[#52525B] dark:text-[#a8bbe0] block mb-1">
                      WhatsApp Phone Number ID
                    </label>
                    <input
                      type="text"
                      required
                      value={phoneNumberId}
                      onChange={(e) => setPhoneNumberId(e.target.value)}
                      placeholder="From Meta WhatsApp Cloud API"
                      className="w-full h-10 px-3.5 rounded-xl border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-white/[0.05] text-sm font-mono text-[#09090B] dark:text-[#eef4ff] focus:outline-none focus:ring-2 focus:ring-sky-400/30"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-medium text-[#52525B] dark:text-[#a8bbe0] block mb-1">
                      Permanent Access Token
                    </label>
                    <input
                      type="password"
                      required
                      value={accessToken}
                      onChange={(e) => setAccessToken(e.target.value)}
                      placeholder="EAAG..."
                      className="w-full h-10 px-3.5 rounded-xl border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-white/[0.05] text-sm font-mono text-[#09090B] dark:text-[#eef4ff] focus:outline-none focus:ring-2 focus:ring-sky-400/30"
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={connecting}
                  className="w-full mt-2"
                >
                  <span>Connect WhatsApp</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-zinc-200/75 dark:border-white/[0.12] py-4 text-center text-xs text-[#71717A] dark:text-[#6e85b0]">
        PulseWA • Encrypted WhatsApp Automation
      </footer>
    </div>
  );
}

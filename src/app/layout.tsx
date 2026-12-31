import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { WaProvider } from "@/context/wa-context";
import { AuroraBackdrop } from "@/components/layout/AuroraBackdrop";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "PulseWA — Automated Daily WhatsApp Message & File Scheduler",
  description:
    "Connect your WhatsApp Business account once to send scheduled daily messages and files at your chosen time.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable} dark h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="relative min-h-full bg-[var(--bg)] text-[var(--text-primary)]">
        <AuroraBackdrop />
        <div className="relative z-10 min-h-full">
          <WaProvider>{children}</WaProvider>
        </div>
      </body>
    </html>
  );
}

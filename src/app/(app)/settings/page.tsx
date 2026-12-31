"use client";

import * as React from "react";
import { ShieldCheck, Unplug } from "lucide-react";
import { useWa } from "@/context/wa-context";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

export default function SettingsPage() {
  const { session, disconnectWhatsApp } = useWa();

  if (!session) return null;

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-lg font-semibold text-[#09090B] dark:text-[#eef4ff] tracking-tight">
          WhatsApp Session
        </h1>
        <p className="text-xs text-[#71717A] dark:text-[#a8bbe0] mt-0.5">
          Manage your encrypted WhatsApp Business connection.
        </p>
      </div>

      <Card staggerIndex={0}>
        <CardHeader>
          <div>
            <h2 className="text-sm font-semibold text-[#09090B] dark:text-[#eef4ff]">
              {session.displayName}
            </h2>
            <p className="text-xs text-[#71717A] dark:text-[#a8bbe0]">
              {session.phoneNumber}
            </p>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-2xl bg-zinc-50/70 dark:bg-white/[0.04] border border-zinc-200/70 dark:border-white/[0.08] p-4 text-xs">
            <div>
              <span className="text-[#71717A] dark:text-[#a8bbe0] block">
                Connected Mobile Number
              </span>
              <code className="font-mono text-[#09090B] dark:text-[#eef4ff] mt-0.5 block">
                {session.phoneNumber}
              </code>
            </div>
            <div>
              <span className="text-[#71717A] dark:text-[#a8bbe0] block">
                Session Expires
              </span>
              <span className="font-semibold text-[#09090B] dark:text-[#eef4ff] tabular-nums mt-0.5 block">
                {new Date(session.expiresAt).toLocaleDateString()}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-[#52525B] dark:text-[#a8bbe0]">
              <ShieldCheck className="h-4 w-4 text-teal-600 dark:text-[#8ed5ff]" />
              <span>Encrypted in Supabase (automations &amp; logs preserved).</span>
            </div>
            <Button variant="danger" size="sm" onClick={disconnectWhatsApp}>
              <Unplug className="h-3.5 w-3.5" />
              <span>Disconnect</span>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

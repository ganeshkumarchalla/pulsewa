"use client";

import * as React from "react";
import { LogOut, Unplug } from "lucide-react";
import { useWa } from "@/context/wa-context";
import { Button } from "@/components/ui/Button";

export default function SettingsPage() {
  const { session, logoutBrowser, disconnectWhatsApp } = useWa();

  if (!session) return null;

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="border-b border-[var(--border)] pb-5">
        <h1 className="text-2xl sm:text-3xl font-semibold text-[var(--text-primary)]">
          Session
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Connected WhatsApp account details. Sessions stay active while messages are sent and expire after 5 days of inactivity.
        </p>
      </div>

      <dl className="divide-y divide-[var(--border)]">
        <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <dt className="text-sm text-[var(--text-secondary)]">Account Name</dt>
          <dd className="text-sm font-medium text-[var(--text-primary)]">
            {session.displayName}
          </dd>
        </div>
        <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <dt className="text-sm text-[var(--text-secondary)]">Mobile Number</dt>
          <dd className="text-sm font-mono tabular-nums text-[var(--text-primary)]">
            {session.phoneNumber}
          </dd>
        </div>
        <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <dt className="text-sm text-[var(--text-secondary)]">
            Expires if No Messages Sent
          </dt>
          <dd className="text-sm font-medium tabular-nums text-[var(--text-primary)]">
            {new Date(session.expiresAt).toLocaleDateString()}
          </dd>
        </div>
      </dl>

      <div className="pt-4 flex flex-wrap items-center gap-3">
        <Button variant="secondary" size="md" onClick={logoutBrowser}>
          <LogOut className="h-4 w-4" />
          <span>Log Out (Keep Schedules Active)</span>
        </Button>
        <Button variant="danger" size="md" onClick={disconnectWhatsApp}>
          <Unplug className="h-4 w-4" />
          <span>Disconnect WhatsApp</span>
        </Button>
      </div>
    </div>
  );
}

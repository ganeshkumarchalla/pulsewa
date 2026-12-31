"use client";

import * as React from "react";
import { Paperclip } from "lucide-react";
import { useWa } from "@/context/wa-context";

export default function HistoryPage() {
  const { logs } = useWa();

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="border-b border-[var(--border)] pb-5">
        <h1 className="text-2xl sm:text-3xl font-semibold text-[var(--text-primary)]">
          Logs
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Permanent delivery record of every WhatsApp message and file sent.
        </p>
      </div>

      {logs.length === 0 ? (
        <div className="py-12">
          <p className="text-sm font-medium text-[var(--text-primary)]">
            No messages sent yet
          </p>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Sent and scheduled deliveries will appear here.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border)]">
          {logs.map((log) => (
            <div
              key={log.id}
              className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-sm font-semibold text-[var(--text-primary)]">
                    {log.recipientName}
                  </span>
                  <span
                    className={`text-xs font-medium ${
                      log.status === "Delivered"
                        ? "text-teal-700 dark:text-teal-400"
                        : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {log.status}
                  </span>
                  {log.attachmentName && (
                    <span className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)]">
                      <Paperclip className="h-3 w-3" />
                      {log.attachmentName}
                    </span>
                  )}
                </div>
                <p className="text-sm text-[var(--text-secondary)] line-clamp-1">
                  {log.messagePreview}
                </p>
              </div>
              <span className="text-xs text-[var(--text-muted)] tabular-nums shrink-0">
                {new Date(log.sentAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

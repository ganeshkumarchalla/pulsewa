"use client";

import * as React from "react";
import { Paperclip } from "lucide-react";
import { useWa } from "@/context/wa-context";
import { Card, CardContent } from "@/components/ui/Card";

export default function HistoryPage() {
  const { logs } = useWa();

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-lg font-semibold text-[#09090B] dark:text-[#eef4ff] tracking-tight">
          Delivery Logs
        </h1>
        <p className="text-xs text-[#71717A] dark:text-[#a8bbe0] mt-0.5">
          Permanent record of every WhatsApp message &amp; file dispatched.
        </p>
      </div>

      {logs.length === 0 ? (
        <Card staggerIndex={0}>
          <CardContent className="p-10 text-center">
            <p className="text-sm font-medium text-[#09090B] dark:text-[#eef4ff]">
              No messages sent yet
            </p>
            <p className="text-xs text-[#71717A] dark:text-[#a8bbe0] mt-1">
              Sent and scheduled deliveries will appear here permanently.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card staggerIndex={0}>
          <div className="divide-y divide-zinc-100 dark:divide-white/[0.08]">
            {logs.map((log) => (
              <div
                key={log.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-[#09090B] dark:text-[#eef4ff]">
                      {log.recipientName}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                        log.status === "Delivered"
                          ? "bg-teal-50 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-500/25"
                          : "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/25"
                      }`}
                    >
                      {log.status}
                    </span>
                    {log.attachmentName && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-sky-600 dark:text-[#8ed5ff]">
                        <Paperclip className="h-3 w-3" />
                        {log.attachmentName}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#52525B] dark:text-[#a8bbe0] line-clamp-1">
                    {log.messagePreview}
                  </p>
                </div>
                <span className="text-[11px] text-[#71717A] dark:text-[#6e85b0] tabular-nums shrink-0">
                  {new Date(log.sentAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

"use client";

import * as React from "react";
import { Paperclip, RefreshCw } from "lucide-react";
import { useWa } from "@/context/wa-context";

export default function HistoryPage() {
  const { logs, refreshSession } = useWa();
  const [filter, setFilter] = React.useState<"All" | "Delivered" | "Failed">("All");
  const [query, setQuery] = React.useState("");
  const [refreshing, setRefreshing] = React.useState(false);

  React.useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((log) => {
      if (filter !== "All" && log.status !== filter) return false;
      if (!q) return true;
      return (
        log.recipientName.toLowerCase().includes(q) ||
        log.recipientPhone.toLowerCase().includes(q) ||
        log.messagePreview.toLowerCase().includes(q) ||
        (log.attachmentName || "").toLowerCase().includes(q)
      );
    });
  }, [logs, filter, query]);

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="border-b border-[var(--border)] pb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[var(--text-primary)]">
            Logs
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Permanent delivery record of every WhatsApp message and file sent.
          </p>
        </div>

        <button
          type="button"
          onClick={async () => {
            setRefreshing(true);
            await refreshSession();
            setRefreshing(false);
          }}
          className="apple-press h-8 px-3 rounded-full border border-[var(--border)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {logs.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            {(["All", "Delivered", "Failed"] as const).map((tab) => {
              const active = filter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`apple-press px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? "bg-[var(--text-primary)] text-[var(--bg)]"
                      : "bg-zinc-100 dark:bg-white/[0.06] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>

          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter logs"
            className="h-8 px-3 rounded-lg border border-[var(--border)] bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-zinc-900 dark:focus:border-white transition-colors w-full sm:w-56"
          />
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="py-12">
          <p className="text-sm font-medium text-[var(--text-primary)]">
            {logs.length === 0 ? "No messages sent yet" : "No matching logs"}
          </p>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {logs.length === 0
              ? "Sent and scheduled deliveries will appear here."
              : "Try another status filter or search term."}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border)]">
          {filtered.map((log) => (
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

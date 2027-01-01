"use client";

import * as React from "react";
import Link from "next/link";
import { Paperclip, Pencil, Send, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useWa } from "@/context/wa-context";
import { Switch } from "@/components/ui/Switch";
import { Button } from "@/components/ui/Button";
import { TimeSelect } from "@/components/ui/TimeSelect";

export default function AutomationsPage() {
  const { automations, saveAutomation, deleteAutomation, sendNow } = useWa();
  const [sendingId, setSendingId] = React.useState<string | null>(null);

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="border-b border-[var(--border)] pb-5">
        <h1 className="text-2xl sm:text-3xl font-semibold text-[var(--text-primary)]">
          Schedules
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Daily WhatsApp messages and files configured for your account.
        </p>
      </div>

      {automations.length === 0 ? (
        <div className="py-12">
          <p className="text-sm font-medium text-[var(--text-primary)]">
            No schedules yet
          </p>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Create your first daily schedule in Composer.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border)]">
          <AnimatePresence initial={false}>
            {automations.map((item) => (
              <motion.div
                key={item.id}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, height: 0, overflow: "hidden" }}
                transition={{ type: "spring", bounce: 0, duration: 0.25 }}
                className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                    {item.title}
                  </h2>
                  <TimeSelect
                    compact
                    value={item.scheduleTime}
                    onChange={(next) =>
                      saveAutomation({ ...item, scheduleTime: next })
                    }
                  />
                </div>
                <p className="text-sm text-[var(--text-secondary)]">
                  To {item.recipientName} · {item.activeDays.join(", ")}
                </p>
                <p className="text-sm text-[var(--text-muted)] line-clamp-1">
                  {item.messageText}
                </p>
                {item.attachmentName && (
                  <div className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                    <Paperclip className="h-3.5 w-3.5" />
                    <span>{item.attachmentName}</span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <Switch
                  checked={item.enabled}
                  ariaLabel={`Toggle ${item.title}`}
                  onCheckedChange={(enabled) =>
                    saveAutomation({ ...item, enabled })
                  }
                />
                <Button
                  variant="secondary"
                  size="sm"
                  loading={sendingId === item.id}
                  disabled={sendingId === item.id}
                  onClick={async () => {
                    if (sendingId) return;
                    setSendingId(item.id);
                    try {
                      await sendNow({
                        automationId: item.id,
                        recipientPhone: item.recipientPhone,
                        recipientName: item.recipientName,
                        targets: item.targets,
                        messageText: item.messageText,
                        attachmentName: item.attachmentName,
                        attachmentUrl: item.attachmentUrl,
                        attachmentType: item.attachmentType,
                      });
                    } finally {
                      setSendingId(null);
                    }
                  }}
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Send</span>
                </Button>
                <Link
                  href={`/dashboard?edit=${encodeURIComponent(item.id)}`}
                  aria-label={`Edit ${item.title}`}
                  className="apple-press h-8 w-8 rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-zinc-100 dark:hover:bg-white/[0.08] transition-colors"
                >
                  <Pencil className="h-4 w-4" />
                </Link>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => deleteAutomation(item.id)}
                  aria-label={`Delete ${item.title}`}
                >
                  <Trash2 className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                </Button>
              </div>
            </motion.div>
          ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

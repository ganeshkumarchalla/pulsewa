"use client";

import * as React from "react";
import { Paperclip, Send, Trash2 } from "lucide-react";
import { useWa } from "@/context/wa-context";
import { Card, CardContent } from "@/components/ui/Card";
import { Switch } from "@/components/ui/Switch";
import { Button } from "@/components/ui/Button";

export default function AutomationsPage() {
  const { automations, saveAutomation, deleteAutomation, sendNow } = useWa();

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-lg font-semibold text-[#09090B] dark:text-[#eef4ff] tracking-tight">
          Daily Schedules
        </h1>
        <p className="text-xs text-[#71717A] dark:text-[#a8bbe0] mt-0.5">
          Automated WhatsApp messages &amp; files dispatched at your chosen times.
        </p>
      </div>

      {automations.length === 0 ? (
        <Card staggerIndex={0}>
          <CardContent className="p-10 text-center">
            <p className="text-sm font-medium text-[#09090B] dark:text-[#eef4ff]">
              No daily schedules yet
            </p>
            <p className="text-xs text-[#71717A] dark:text-[#a8bbe0] mt-1">
              Create your first scheduled WhatsApp message in Composer.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {automations.map((item, idx) => (
            <Card key={item.id} staggerIndex={idx}>
              <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-sm font-semibold text-[#09090B] dark:text-[#eef4ff]">
                      {item.title}
                    </h2>
                    <input
                      type="time"
                      value={item.scheduleTime}
                      aria-label={`Schedule time for ${item.title}`}
                      onChange={(e) =>
                        saveAutomation({ ...item, scheduleTime: e.target.value })
                      }
                      className="h-7 px-2.5 rounded-full bg-zinc-100 dark:bg-white/[0.08] border border-zinc-200/80 dark:border-white/[0.14] text-xs font-mono tabular-nums text-[#09090B] dark:text-[#eef4ff] focus:outline-none focus:ring-2 focus:ring-sky-400/30"
                    />
                  </div>
                  <p className="text-xs text-[#52525B] dark:text-[#a8bbe0]">
                    To: {item.recipientName} ({item.recipientPhone}) •{" "}
                    {item.activeDays.join(", ")}
                  </p>
                  <p className="text-xs text-[#71717A] dark:text-[#6e85b0] line-clamp-1">
                    {item.messageText}
                  </p>
                  {item.attachmentName && (
                    <div className="inline-flex items-center gap-1 text-[11px] text-sky-600 dark:text-[#8ed5ff]">
                      <Paperclip className="h-3 w-3" />
                      <span>{item.attachmentName}</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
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
                    onClick={() =>
                      sendNow({
                        automationId: item.id,
                        recipientPhone: item.recipientPhone,
                        recipientName: item.recipientName,
                        messageText: item.messageText,
                        attachmentName: item.attachmentName,
                        attachmentUrl: item.attachmentUrl,
                        attachmentType: item.attachmentType,
                      })
                    }
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Send</span>
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => deleteAutomation(item.id)}
                    aria-label={`Delete ${item.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

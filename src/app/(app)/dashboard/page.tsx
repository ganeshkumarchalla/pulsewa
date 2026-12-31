"use client";

import * as React from "react";
import { CalendarClock, FileText, Paperclip, Send, X, CheckCheck } from "lucide-react";
import { useWa } from "@/context/wa-context";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { WeekDay } from "@/types/whatsapp";

const WEEK_DAYS: WeekDay[] = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function DashboardPage() {
  const { session, saveAutomation, sendNow, addToast } = useWa();

  const [title, setTitle] = React.useState("");
  const [recipientName, setRecipientName] = React.useState("");
  const [recipientPhone, setRecipientPhone] = React.useState("");
  const [messageText, setMessageText] = React.useState("");
  const [scheduleTime, setScheduleTime] = React.useState("09:00");
  const [activeDays, setActiveDays] = React.useState<WeekDay[]>(WEEK_DAYS);
  const [attachmentName, setAttachmentName] = React.useState<string | undefined>();
  const [attachmentUrl, setAttachmentUrl] = React.useState<string | undefined>();
  const [attachmentType, setAttachmentType] = React.useState<
    "image" | "document" | undefined
  >();
  const [uploading, setUploading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [sending, setSending] = React.useState(false);

  const toggleDay = (day: WeekDay) => {
    setActiveDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/files/upload", { method: "POST", body: form });
      const data = (await res.json()) as {
        ok: boolean;
        fileName?: string;
        url?: string;
        attachmentType?: "image" | "document";
        error?: string;
      };
      if (!res.ok || !data.ok || !data.url) {
        addToast({
          title: "File upload failed",
          description: data.error || "Please try another file.",
          variant: "error",
        });
        return;
      }
      setAttachmentName(data.fileName);
      setAttachmentUrl(data.url);
      setAttachmentType(data.attachmentType);
      addToast({
        title: "File attached",
        description: data.fileName,
        variant: "success",
      });
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleSaveSchedule = async () => {
    setSaving(true);
    await saveAutomation({
      title: title || `Daily to ${recipientName || recipientPhone}`,
      recipientName: recipientName || recipientPhone,
      recipientPhone,
      messageText,
      attachmentName,
      attachmentUrl,
      attachmentType,
      scheduleTime,
      activeDays,
      enabled: true,
    });
    setSaving(false);
  };

  const handleSendNow = async () => {
    setSending(true);
    await sendNow({
      recipientPhone,
      recipientName: recipientName || recipientPhone,
      messageText,
      attachmentName,
      attachmentUrl,
      attachmentType,
    });
    setSending(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Message, File & Schedule Composer */}
      <Card staggerIndex={0} className="lg:col-span-7">
        <CardHeader>
          <div>
            <h1 className="text-base font-semibold text-[#09090B] dark:text-[#eef4ff] tracking-tight">
              Daily WhatsApp Scheduler
            </h1>
            <p className="text-xs text-[#71717A] dark:text-[#a8bbe0] mt-0.5">
              Type your message, attach a file, and pick your daily time.
            </p>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-[#52525B] dark:text-[#a8bbe0] block mb-1">
                Recipient Name
              </label>
              <input
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="e.g., Team / Client Name"
                className="w-full h-10 px-3.5 rounded-xl border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-white/[0.05] text-sm text-[#09090B] dark:text-[#eef4ff] focus:outline-none focus:ring-2 focus:ring-sky-400/30"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-[#52525B] dark:text-[#a8bbe0] block mb-1">
                Recipient WhatsApp Number
              </label>
              <input
                type="tel"
                value={recipientPhone}
                onChange={(e) => setRecipientPhone(e.target.value)}
                placeholder="+919876543210"
                className="w-full h-10 px-3.5 rounded-xl border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-white/[0.05] text-sm font-mono text-[#09090B] dark:text-[#eef4ff] focus:outline-none focus:ring-2 focus:ring-sky-400/30"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-[#52525B] dark:text-[#a8bbe0] block mb-1">
              Schedule Label (optional)
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Morning Report"
              className="w-full h-10 px-3.5 rounded-xl border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-white/[0.05] text-sm text-[#09090B] dark:text-[#eef4ff] focus:outline-none focus:ring-2 focus:ring-sky-400/30"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-[#52525B] dark:text-[#a8bbe0] block mb-1">
              Message Text
            </label>
            <textarea
              rows={5}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder="Type the exact WhatsApp message to send daily..."
              className="w-full rounded-xl border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-white/[0.05] px-3.5 py-2.5 text-sm text-[#09090B] dark:text-[#eef4ff] focus:outline-none focus:ring-2 focus:ring-sky-400/30 resize-y"
            />
          </div>

          {/* File Attachment */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200/80 dark:border-white/[0.12] bg-zinc-50/70 dark:bg-white/[0.03] px-4 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Paperclip className="h-4 w-4 text-[#52525B] dark:text-[#8ed5ff] shrink-0" />
              {attachmentName ? (
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-medium text-[#09090B] dark:text-[#eef4ff] truncate">
                    {attachmentName}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAttachmentName(undefined);
                      setAttachmentUrl(undefined);
                      setAttachmentType(undefined);
                    }}
                    aria-label="Remove file"
                    className="text-zinc-400 hover:text-zinc-700 dark:hover:text-white cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <span className="text-xs text-[#71717A] dark:text-[#a8bbe0]">
                  Attach PDF, image, or document (optional)
                </span>
              )}
            </div>

            <label className="apple-press inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-white dark:bg-white/[0.08] border border-zinc-200 dark:border-white/[0.16] text-xs font-medium text-[#09090B] dark:text-[#eef4ff] cursor-pointer">
              <FileText className="h-3.5 w-3.5" />
              <span>{uploading ? "Uploading..." : "Attach File"}</span>
              <input
                type="file"
                onChange={handleFileUpload}
                disabled={uploading}
                className="hidden"
              />
            </label>
          </div>

          {/* Convenient Daily Time & Active Days */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <label className="text-xs font-medium text-[#52525B] dark:text-[#a8bbe0] block mb-1.5">
                Daily Send Time (IST)
              </label>
              <input
                type="time"
                value={scheduleTime}
                onChange={(e) => setScheduleTime(e.target.value)}
                className="h-10 px-3.5 rounded-xl border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-white/[0.05] text-sm font-mono tabular-nums text-[#09090B] dark:text-[#eef4ff] focus:outline-none focus:ring-2 focus:ring-sky-400/30"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-[#52525B] dark:text-[#a8bbe0] block mb-1.5">
                Repeat Days
              </label>
              <div className="flex flex-wrap gap-1.5">
                {WEEK_DAYS.map((day) => {
                  const active = activeDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(day)}
                      className={`apple-press h-8 px-2.5 rounded-full text-xs font-medium border cursor-pointer ${
                        active
                          ? "bg-[#09090B] dark:bg-white text-white dark:text-[#080d1a] border-transparent"
                          : "bg-white dark:bg-white/[0.05] text-[#52525B] dark:text-[#a8bbe0] border-zinc-200 dark:border-white/[0.14]"
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-zinc-100 dark:border-white/[0.08]">
            <Button
              variant="secondary"
              size="md"
              loading={sending}
              disabled={!recipientPhone || !messageText}
              onClick={handleSendNow}
            >
              <Send className="h-3.5 w-3.5" />
              <span>Send Now</span>
            </Button>
            <Button
              variant="primary"
              size="md"
              loading={saving}
              disabled={!recipientPhone || !messageText}
              onClick={handleSaveSchedule}
            >
              <CalendarClock className="h-3.5 w-3.5" />
              <span>Save Daily Schedule</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Right: Clean WhatsApp Message Preview */}
      <Card staggerIndex={1} className="lg:col-span-5">
        <CardHeader>
          <div>
            <h2 className="text-sm font-semibold text-[#09090B] dark:text-[#eef4ff]">
              WhatsApp Preview
            </h2>
            <p className="text-xs text-[#71717A] dark:text-[#a8bbe0] mt-0.5 tabular-nums">
              From {session?.displayName} • Daily at {scheduleTime} IST
            </p>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-2xl bg-[#efeae2] dark:bg-[#0b141a] border border-zinc-200/80 dark:border-white/[0.1] p-4 min-h-[260px] flex flex-col justify-end">
            <div className="ml-auto max-w-[90%] rounded-2xl rounded-tr-sm bg-[#d9fdd3] dark:bg-[#005c4b] px-3.5 py-2.5 text-[#111b21] dark:text-[#e9edef] shadow-xs space-y-2">
              {attachmentName && (
                <div className="flex items-center gap-2 rounded-xl bg-black/5 dark:bg-black/25 px-3 py-2 text-xs font-medium">
                  <FileText className="h-4 w-4 shrink-0" />
                  <span className="truncate">{attachmentName}</span>
                </div>
              )}
              <p className="text-[13.5px] leading-relaxed whitespace-pre-wrap break-words">
                {messageText || "Your typed WhatsApp message will appear here..."}
              </p>
              <div className="flex items-center justify-end gap-1 text-[10px] opacity-70 tabular-nums">
                <span>{scheduleTime}</span>
                <CheckCheck className="h-3.5 w-3.5 text-sky-500" />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

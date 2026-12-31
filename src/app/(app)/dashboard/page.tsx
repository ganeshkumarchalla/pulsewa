"use client";

import * as React from "react";
import {
  CalendarClock,
  FileText,
  Paperclip,
  Send,
  X,
  CheckCheck,
  Users,
  UserRound,
  Plus,
  RefreshCw,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useWa } from "@/context/wa-context";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { TimeSelect, formatTime12h } from "@/components/ui/TimeSelect";
import {
  WeekDay,
  WhatsAppContact,
  WhatsAppGroup,
  WhatsAppTarget,
} from "@/types/whatsapp";

const WEEK_DAYS: WeekDay[] = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function DashboardPage() {
  const { session, saveAutomation, sendNow, refreshSession, addToast } = useWa();
  const [syncingContacts, setSyncingContacts] = React.useState(false);

  const [title, setTitle] = React.useState("");
  const [recipientName, setRecipientName] = React.useState("");
  const [recipientPhone, setRecipientPhone] = React.useState("");
  const [selectedTargets, setSelectedTargets] = React.useState<WhatsAppTarget[]>([]);
  const [groupQuery, setGroupQuery] = React.useState("");
  const [contactQuery, setContactQuery] = React.useState("");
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

  React.useEffect(() => {
    if (session?.workerStatus !== "connecting") return;
    const timer = setInterval(() => {
      refreshSession();
    }, 2000);
    return () => clearInterval(timer);
  }, [session?.workerStatus, refreshSession]);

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

  const normalizeMobileDigits = (raw: string) => {
    const trimmed = raw.trim();
    const hasIntlPrefix = trimmed.startsWith("+") || trimmed.startsWith("00");
    let digits = trimmed.replace(/[^\d]/g, "");
    if (trimmed.startsWith("00") && digits.startsWith("00")) {
      digits = digits.slice(2);
    }
    if (!hasIntlPrefix) {
      if (digits.length === 11 && digits.startsWith("0")) {
        return `91${digits.slice(1)}`;
      }
      if (digits.length === 10) return `91${digits}`;
    }
    return digits;
  };

  const addNumberTarget = () => {
    const digits = normalizeMobileDigits(recipientPhone);
    if (digits.length < 10 || digits.length > 15) {
      addToast({
        title: "Enter a valid number",
        description: "Enter a 10-digit number or include country code, e.g. +91 98765 43210",
        variant: "error",
      });
      return;
    }
    const jid = `${digits}@s.whatsapp.net`;
    if (selectedTargets.some((t) => t.jid === jid)) return;
    setSelectedTargets((prev) => [
      ...prev,
      {
        id: `num_${digits}`,
        type: "number",
        name: recipientName.trim() || `+${digits}`,
        jid,
      },
    ]);
    setRecipientPhone("");
    setRecipientName("");
  };

  const toggleGroupTarget = (group: WhatsAppGroup) => {
    setSelectedTargets((prev) =>
      prev.some((t) => t.jid === group.jid)
        ? prev.filter((t) => t.jid !== group.jid)
        : [
            ...prev,
            {
              id: `grp_${group.jid}`,
              type: "group",
              name: group.name,
              jid: group.jid,
            },
          ]
    );
  };

  const toggleContactTarget = (contact: WhatsAppContact) => {
    setSelectedTargets((prev) =>
      prev.some((t) => t.jid === contact.jid)
        ? prev.filter((t) => t.jid !== contact.jid)
        : [
            ...prev,
            {
              id: `num_${contact.jid}`,
              type: "number",
              name: contact.name,
              jid: contact.jid,
            },
          ]
    );
  };

  const removeTarget = (jid: string) => {
    setSelectedTargets((prev) => prev.filter((t) => t.jid !== jid));
  };

  const buildEffectiveTargets = (): WhatsAppTarget[] => {
    if (selectedTargets.length > 0) return selectedTargets;
    const digits = normalizeMobileDigits(recipientPhone);
    if (digits.length >= 10 && digits.length <= 15) {
      return [
        {
          id: `num_${digits}`,
          type: "number",
          name: recipientName.trim() || `+${digits}`,
          jid: `${digits}@s.whatsapp.net`,
        },
      ];
    }
    return [];
  };

  const handleSaveSchedule = async () => {
    const targets = buildEffectiveTargets();
    if (targets.length === 0) return;
    setSaving(true);
    const summaryName =
      targets.length > 1
        ? `${targets[0].name} +${targets.length - 1} more`
        : targets[0].name;
    await saveAutomation({
      title: title || `Daily to ${summaryName}`,
      recipientName: summaryName,
      recipientPhone: targets.map((t) => t.name).join(", "),
      targets,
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
    const targets = buildEffectiveTargets();
    if (targets.length === 0) return;
    setSending(true);
    const summaryName =
      targets.length > 1
        ? `${targets[0].name} +${targets.length - 1} more`
        : targets[0].name;
    await sendNow({
      recipientPhone: targets.map((t) => t.name).join(", "),
      recipientName: summaryName,
      targets,
      messageText,
      attachmentName,
      attachmentUrl,
      attachmentType,
    });
    setSending(false);
  };

  const filteredGroups = (session?.groups || []).filter((g) =>
    g.name.toLowerCase().includes(groupQuery.trim().toLowerCase())
  );
  const filteredContacts = (session?.contacts || []).filter(
    (c) =>
      c.name.toLowerCase().includes(contactQuery.trim().toLowerCase()) ||
      c.phone.includes(contactQuery.trim())
  );
  const hasTargets =
    selectedTargets.length > 0 || normalizeMobileDigits(recipientPhone).length >= 10;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Message, File & Schedule Composer */}
      <Card staggerIndex={0} className="lg:col-span-7">
        <CardHeader>
          <div>
            <h1 className="text-base font-semibold text-[#09090B] dark:text-zinc-100 tracking-tight">
              Daily WhatsApp Scheduler
            </h1>
            <p className="text-xs text-[#71717A] dark:text-zinc-400 mt-0.5">
              Sending as {session?.displayName} • Choose groups or numbers, type your message, and set your daily time.
            </p>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Selected Targets Chips */}
          {selectedTargets.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <AnimatePresence mode="popLayout">
                {selectedTargets.map((t) => (
                  <motion.span
                    key={t.jid}
                    layout
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ type: "spring", bounce: 0, duration: 0.25 }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-zinc-100 dark:bg-white/[0.08] text-[#09090B] dark:text-zinc-100 border border-zinc-200/80 dark:border-white/[0.12]"
                  >
                    {t.type === "group" && <Users className="h-3 w-3 opacity-70" />}
                    <span>{t.name}</span>
                    <button
                      type="button"
                      onClick={() => removeTarget(t.jid)}
                      aria-label={`Remove ${t.name}`}
                      className="text-zinc-400 hover:text-zinc-700 dark:hover:text-white cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </motion.span>
                ))}
              </AnimatePresence>
            </div>
          )}

          {/* Add Phone Number Target */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-5">
              <label className="text-xs font-medium text-[#52525B] dark:text-zinc-400 block mb-1">
                Contact / Label
              </label>
              <input
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="e.g., Team Lead"
                className="w-full h-10 px-3.5 rounded-xl border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-white/[0.05] text-sm text-[#09090B] dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400/30"
              />
            </div>

            <div className="sm:col-span-5">
              <label className="text-xs font-medium text-[#52525B] dark:text-zinc-400 block mb-1">
                Phone Number
              </label>
              <input
                type="tel"
                value={recipientPhone}
                onChange={(e) => setRecipientPhone(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addNumberTarget();
                  }
                }}
                placeholder="+919876543210"
                className="w-full h-10 px-3.5 rounded-xl border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-white/[0.05] text-sm font-mono text-[#09090B] dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400/30"
              />
            </div>

            <div className="sm:col-span-2">
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={addNumberTarget}
                className="w-full h-10"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
              </Button>
            </div>
          </div>

          {/* WhatsApp Groups Selector */}
          <div className="rounded-2xl border border-zinc-200/80 dark:border-white/[0.12] bg-zinc-50/70 dark:bg-white/[0.03] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#09090B] dark:text-zinc-100">
                <Users className="h-3.5 w-3.5" />
                <span>WhatsApp Groups</span>
              </span>
              {(session?.groups?.length || 0) > 0 && (
                <input
                  type="text"
                  value={groupQuery}
                  onChange={(e) => setGroupQuery(e.target.value)}
                  placeholder="Filter groups..."
                  className="h-7 px-2.5 rounded-lg border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-white/[0.05] text-xs text-[#09090B] dark:text-zinc-100 focus:outline-none"
                />
              )}
            </div>
            {filteredGroups.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                {filteredGroups.map((g) => {
                  const active = selectedTargets.some((t) => t.jid === g.jid);
                  return (
                    <button
                      key={g.jid}
                      type="button"
                      onClick={() => toggleGroupTarget(g)}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                        active
                          ? "bg-[#09090B] text-white border-[#09090B] dark:bg-white dark:text-[#09090B] dark:border-white"
                          : "bg-white dark:bg-white/[0.05] text-[#52525B] dark:text-zinc-300 border-zinc-200 dark:border-white/[0.12]"
                      }`}
                    >
                      {g.name}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-[#71717A] dark:text-zinc-400">
                {session?.workerStatus === "connected"
                  ? "No groups found on this WhatsApp account yet."
                  : "Link your WhatsApp device to load your WhatsApp Groups automatically."}
              </p>
            )}
          </div>

          {/* Saved WhatsApp Contacts / Numbers */}
          <div className="rounded-2xl border border-zinc-200/80 dark:border-white/[0.12] bg-zinc-50/70 dark:bg-white/[0.03] p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#09090B] dark:text-zinc-100">
                <UserRound className="h-3.5 w-3.5" />
                <span>
                  Saved Contacts
                  {(session?.contacts?.length || 0) > 0
                    ? ` (${session?.contacts?.length})`
                    : ""}
                </span>
              </span>
              <div className="flex items-center gap-1.5">
                {(session?.contacts?.length || 0) > 0 && (
                  <input
                    type="text"
                    value={contactQuery}
                    onChange={(e) => setContactQuery(e.target.value)}
                    placeholder="Search saved contacts..."
                    className="h-7 px-2.5 rounded-lg border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-white/[0.05] text-xs text-[#09090B] dark:text-zinc-100 focus:outline-none"
                  />
                )}
                <button
                  type="button"
                  onClick={async () => {
                    setSyncingContacts(true);
                    await refreshSession();
                    setSyncingContacts(false);
                  }}
                  aria-label="Sync contacts"
                  className="h-7 px-2.5 rounded-lg border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-white/[0.05] text-xs text-[#52525B] dark:text-zinc-300 inline-flex items-center gap-1 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${syncingContacts ? "animate-spin" : ""}`}
                  />
                  <span>Sync</span>
                </button>
              </div>
            </div>
            {filteredContacts.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                {filteredContacts.map((c) => {
                  const active = selectedTargets.some((t) => t.jid === c.jid);
                  return (
                    <button
                      key={c.jid}
                      type="button"
                      onClick={() => toggleContactTarget(c)}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                        active
                          ? "bg-[#09090B] text-white border-[#09090B] dark:bg-white dark:text-[#09090B] dark:border-white"
                          : "bg-white dark:bg-white/[0.05] text-[#52525B] dark:text-zinc-300 border-zinc-200 dark:border-white/[0.12]"
                      }`}
                    >
                      {c.name !== c.phone ? `${c.name} (${c.phone})` : c.phone}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-[#71717A] dark:text-zinc-400">
                {(session?.contacts?.length || 0) > 0
                  ? "No saved contacts match your search."
                  : "Syncing saved WhatsApp contacts — tap Sync in a few seconds, or add any number above."}
              </p>
            )}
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
              <label className="text-xs font-medium text-[#52525B] dark:text-zinc-400 block mb-1.5">
                Daily Send Time (IST)
              </label>
              <TimeSelect value={scheduleTime} onChange={setScheduleTime} />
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

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-3 border-t border-zinc-100 dark:border-white/[0.08]">
            <Button
              variant="secondary"
              size="md"
              loading={sending}
              disabled={!hasTargets || !messageText}
              onClick={handleSendNow}
              className="w-full sm:w-auto"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Send Now</span>
            </Button>
            <Button
              variant="primary"
              size="md"
              loading={saving}
              disabled={!hasTargets || !messageText}
              onClick={handleSaveSchedule}
              className="w-full sm:w-auto"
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
            <p className="text-xs text-[#71717A] dark:text-zinc-400 mt-0.5 tabular-nums">
              From {session?.displayName} • Daily at {formatTime12h(scheduleTime)} IST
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
                <span>{formatTime12h(scheduleTime)}</span>
                <CheckCheck className="h-3.5 w-3.5 text-sky-500" />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
      </div>
    </div>
  );
}

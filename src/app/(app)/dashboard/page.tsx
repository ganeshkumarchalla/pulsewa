"use client";

import * as React from "react";
import {
  CalendarClock,
  FileText,
  Paperclip,
  Send,
  X,
  CheckCheck,
  Plus,
  RefreshCw,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useWa } from "@/context/wa-context";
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
  const {
    session,
    automations,
    saveAutomation,
    sendNow,
    refreshSession,
    addToast,
  } = useWa();
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [syncingGroups, setSyncingGroups] = React.useState(false);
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

  // Isolate composer state strictly per logged-in accountId
  const lastAccountIdRef = React.useRef<string | undefined>(session?.accountId);
  React.useEffect(() => {
    if (session?.accountId && lastAccountIdRef.current !== session.accountId) {
      lastAccountIdRef.current = session.accountId;
      setEditingId(null);
      setTitle("");
      setRecipientName("");
      setRecipientPhone("");
      setSelectedTargets([]);
      setGroupQuery("");
      setContactQuery("");
      setMessageText("");
      setAttachmentName(undefined);
      setAttachmentUrl(undefined);
      setAttachmentType(undefined);
    }
  }, [session?.accountId]);

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const editParam = params.get("edit");
    if (!editParam || editingId === editParam) return;
    const found = automations.find((a) => a.id === editParam);
    if (!found) return;
    setEditingId(found.id);
    setTitle(found.title || "");
    setMessageText(found.messageText || "");
    setScheduleTime(found.scheduleTime || "09:00");
    setActiveDays(found.activeDays?.length ? found.activeDays : WEEK_DAYS);
    setAttachmentName(found.attachmentName);
    setAttachmentUrl(found.attachmentUrl);
    setAttachmentType(found.attachmentType);
    if (found.targets && found.targets.length > 0) {
      setSelectedTargets(found.targets);
      setRecipientPhone("");
      setRecipientName("");
    } else if (found.recipientPhone) {
      setSelectedTargets([]);
      setRecipientPhone(found.recipientPhone);
      setRecipientName(found.recipientName || "");
    }
  }, [automations, editingId]);

  const cancelEdit = () => {
    setEditingId(null);
    setTitle("");
    setRecipientName("");
    setRecipientPhone("");
    setSelectedTargets([]);
    setMessageText("");
    setScheduleTime("09:00");
    setActiveDays(WEEK_DAYS);
    setAttachmentName(undefined);
    setAttachmentUrl(undefined);
    setAttachmentType(undefined);
    window.history.replaceState(null, "", "/dashboard");
  };

  React.useEffect(() => {
    if (!session?.connected) return;
    const intervalMs = session.workerStatus === "connecting" ? 2000 : 20000;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        refreshSession();
      }
    }, intervalMs);
    return () => clearInterval(timer);
  }, [session?.connected, session?.workerStatus, refreshSession]);

  const toggleDay = (day: WeekDay) => {
    setActiveDays((prev) => {
      if (prev.includes(day)) {
        // Always keep at least one repeat day selected
        return prev.length > 1 ? prev.filter((d) => d !== day) : prev;
      }
      return WEEK_DAYS.filter((d) => prev.includes(d) || d === day);
    });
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
    } catch {
      addToast({
        title: "File upload failed",
        description: "Network error while uploading. Please try again.",
        variant: "error",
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
    if (targets.length === 0 || !messageText.trim()) return;
    setSaving(true);
    try {
      const summaryName =
        targets.length > 1
          ? `${targets[0].name} +${targets.length - 1} more`
          : targets[0].name;
      const existingForEdit = editingId
        ? automations.find((a) => a.id === editingId)
        : undefined;
      const ok = await saveAutomation({
        ...(editingId ? { id: editingId } : {}),
        title: title || `Daily to ${summaryName}`,
        recipientName: summaryName,
        recipientPhone: targets.map((t) => t.name).join(", "),
        targets,
        messageText: messageText.trim(),
        attachmentName,
        attachmentUrl,
        attachmentType,
        scheduleTime,
        activeDays,
        enabled: existingForEdit ? existingForEdit.enabled : true,
      });
      if (ok && editingId) {
        cancelEdit();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSendNow = async () => {
    const targets = buildEffectiveTargets();
    if (targets.length === 0 || !messageText.trim()) return;
    setSending(true);
    try {
      const summaryName =
        targets.length > 1
          ? `${targets[0].name} +${targets.length - 1} more`
          : targets[0].name;
      await sendNow({
        recipientPhone: targets.map((t) => t.name).join(", "),
        recipientName: summaryName,
        targets,
        messageText: messageText.trim(),
        attachmentName,
        attachmentUrl,
        attachmentType,
      });
    } finally {
      setSending(false);
    }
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
    <div className="space-y-8">
      <div className="border-b border-[var(--border)] pb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[var(--text-primary)]">
            {editingId ? "Edit Schedule" : "Composer"}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {editingId
              ? "Update recipients, message, attachment, time, or repeat days."
              : `Sending as ${session?.displayName}. Choose recipients, write your message, and set your daily schedule.`}
          </p>
        </div>
        {editingId && (
          <Button type="button" variant="ghost" size="sm" onClick={cancelEdit}>
            Cancel Edit
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        {/* Left: Boxless Editorial Form */}
        <div className="lg:col-span-7 space-y-7">
          {/* Recipients Section */}
          <section className="space-y-4">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Recipients
            </h2>

            {selectedTargets.length > 0 && (
              <div className="flex flex-wrap gap-2">
                <AnimatePresence mode="popLayout">
                  {selectedTargets.map((t) => (
                    <motion.span
                      key={t.jid}
                      layout
                      initial={{ opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.92 }}
                      transition={{ type: "spring", bounce: 0, duration: 0.24 }}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-zinc-100 dark:bg-white/[0.08] text-[var(--text-primary)]"
                    >
                      <span>{t.name}</span>
                      <button
                        type="button"
                        onClick={() => removeTarget(t.jid)}
                        aria-label={`Remove ${t.name}`}
                        className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </motion.span>
                  ))}
                </AnimatePresence>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-5">
                <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
                  Contact Name (optional)
                </label>
                <input
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="e.g., Team Lead"
                  className="w-full h-10 px-3 rounded-lg border border-[var(--border)] bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-zinc-900 dark:focus:border-white transition-colors"
                />
              </div>
              <div className="sm:col-span-5">
                <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
                  Mobile Number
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
                  placeholder="+91 98765 43210"
                  className="w-full h-10 px-3 rounded-lg border border-[var(--border)] bg-transparent text-sm font-mono text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-zinc-900 dark:focus:border-white transition-colors"
                />
              </div>
              <div className="sm:col-span-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={addNumberTarget}
                  className="w-full h-10 rounded-lg"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add</span>
                </Button>
              </div>
            </div>

            {/* Groups Row */}
            <div className="pt-3 border-t border-[var(--border)] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  WhatsApp Groups
                  {(session?.groups?.length || 0) > 0
                    ? ` (${session?.groups?.length})`
                    : ""}
                </span>
                <div className="flex items-center gap-2">
                  {(session?.groups?.length || 0) > 0 && (
                    <input
                      type="text"
                      value={groupQuery}
                      onChange={(e) => setGroupQuery(e.target.value)}
                      placeholder="Filter groups"
                      className="h-7 px-2.5 rounded-md border border-[var(--border)] bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                    />
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      setSyncingGroups(true);
                      try {
                        await refreshSession(true);
                      } finally {
                        setSyncingGroups(false);
                      }
                    }}
                    className="h-7 px-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${syncingGroups ? "animate-spin" : ""}`}
                    />
                    <span>Sync</span>
                  </button>
                </div>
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
                        className={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? "bg-[var(--text-primary)] text-[var(--bg)]"
                            : "bg-zinc-100 dark:bg-white/[0.06] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {g.name}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">
                  No WhatsApp groups found on this account.
                </p>
              )}
            </div>

            {/* Account Contacts Row (strictly isolated to this WhatsApp account) */}
            <div className="pt-3 border-t border-[var(--border)] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Your Contacts
                  {(session?.contacts?.length || 0) > 0
                    ? ` (${session?.contacts?.length})`
                    : ""}
                </span>
                <div className="flex items-center gap-2">
                  {(session?.contacts?.length || 0) > 0 && (
                    <input
                      type="text"
                      value={contactQuery}
                      onChange={(e) => setContactQuery(e.target.value)}
                      placeholder="Filter contacts"
                      className="h-7 px-2.5 rounded-md border border-[var(--border)] bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                    />
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      setSyncingContacts(true);
                      try {
                        await refreshSession(true);
                      } finally {
                        setSyncingContacts(false);
                      }
                    }}
                    className="h-7 px-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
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
                        className={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? "bg-[var(--text-primary)] text-[var(--bg)]"
                            : "bg-zinc-100 dark:bg-white/[0.06] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {c.name !== c.phone ? `${c.name} (${c.phone})` : c.phone}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">
                  {(session?.contacts?.length || 0) > 0
                    ? "No contacts match your filter."
                    : "Your WhatsApp contacts appear here as they sync, or add any number above."}
                </p>
              )}
            </div>
          </section>

          {/* Message Section */}
          <section className="pt-6 border-t border-[var(--border)] space-y-4">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Message &amp; Attachment
            </h2>

            <div>
              <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
                Schedule Label (optional)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Morning Report"
                className="w-full h-10 px-3 rounded-lg border border-[var(--border)] bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-zinc-900 dark:focus:border-white transition-colors"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
                Message
              </label>
              <textarea
                rows={5}
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                placeholder="Write the exact message to send..."
                className="w-full rounded-lg border border-[var(--border)] bg-transparent px-3 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-zinc-900 dark:focus:border-white transition-colors resize-y"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 py-1">
              <div className="flex items-center gap-2 min-w-0">
                <Paperclip className="h-4 w-4 text-[var(--text-secondary)] shrink-0" />
                {attachmentName ? (
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm font-medium text-[var(--text-primary)] truncate">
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
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <span className="text-sm text-[var(--text-secondary)]">
                    Attach PDF, image, or document (optional)
                  </span>
                )}
              </div>

              <label className="apple-press inline-flex items-center h-8 px-3 rounded-full border border-[var(--border)] text-xs font-medium text-[var(--text-primary)] hover:bg-zinc-100 dark:hover:bg-white/[0.06] cursor-pointer">
                <span>{uploading ? "Uploading..." : "Choose File"}</span>
                <input
                  type="file"
                  accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt"
                  disabled={uploading}
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          </section>

          {/* Schedule Section */}
          <section className="pt-6 border-t border-[var(--border)] space-y-4">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Schedule
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="text-xs font-medium text-[var(--text-secondary)] block mb-2">
                  Daily Send Time (IST)
                </label>
                <TimeSelect value={scheduleTime} onChange={setScheduleTime} />
              </div>

              <div>
                <label className="text-xs font-medium text-[var(--text-secondary)] block mb-2">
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
                        className={`apple-press h-8 px-2.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? "bg-[var(--text-primary)] text-[var(--bg)]"
                            : "bg-zinc-100 dark:bg-white/[0.06] text-[var(--text-secondary)]"
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-4 border-t border-[var(--border)]">
            <Button
              variant="primary"
              size="md"
              loading={saving}
              disabled={!hasTargets || !messageText.trim()}
              onClick={handleSaveSchedule}
              className="w-full sm:w-auto"
            >
              <CalendarClock className="h-4 w-4" />
              <span>{editingId ? "Update Schedule" : "Save Daily Schedule"}</span>
            </Button>
            <Button
              variant="secondary"
              size="md"
              loading={sending}
              disabled={!hasTargets || !messageText.trim()}
              onClick={handleSendNow}
              className="w-full sm:w-auto"
            >
              <Send className="h-4 w-4" />
              <span>Send Now</span>
            </Button>
          </div>
        </div>

        {/* Right: Clean Preview Column */}
        <aside className="lg:col-span-5 lg:border-l lg:border-[var(--border)] lg:pl-10 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Preview
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
              From {session?.displayName} · Daily at {formatTime12h(scheduleTime)} IST
            </p>
          </div>

          <div className="rounded-2xl bg-[#efeae2] dark:bg-[#0b141a] p-5 min-h-[260px] flex flex-col justify-end">
            <div className="ml-auto max-w-[90%] rounded-2xl rounded-tr-sm bg-[#d9fdd3] dark:bg-[#005c4b] px-4 py-3 text-[#111b21] dark:text-[#e9edef] space-y-2">
              {attachmentName && (
                <div className="flex items-center gap-2 rounded-lg bg-black/5 dark:bg-black/25 px-3 py-2 text-xs font-medium">
                  <FileText className="h-4 w-4 shrink-0" />
                  <span className="truncate">{attachmentName}</span>
                </div>
              )}
              <p className="text-[14px] leading-relaxed whitespace-pre-wrap break-words">
                {messageText || "Your message preview appears here."}
              </p>
              <div className="flex items-center justify-end gap-1 text-[10px] opacity-70 tabular-nums">
                <span>{formatTime12h(scheduleTime)}</span>
                <CheckCheck className="h-3.5 w-3.5 text-sky-500" />
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

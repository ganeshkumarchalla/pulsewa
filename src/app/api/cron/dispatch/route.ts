import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  claimAutomationForToday,
  listDueAutomationsWithSessions,
  recordDeliveryLog,
  releaseAutomationClaim,
  touchWaSessionActivity,
} from "@/lib/supabase-wa";
import {
  buildEffectiveTargets,
  getIstDateString,
  sanitizeAttachmentUrl,
  timingSafeBearerMatch,
} from "@/lib/wa-helpers";
import { isWorkerConfigured, sendViaWorker } from "@/lib/wa-worker-client";
import { WeekDay } from "@/types/whatsapp";

function getIstNow() {
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  return new Date(utcMs + 5.5 * 3600 * 1000);
}

const DAY_NAMES: WeekDay[] = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function isWithin15MinWindow(scheduleHHMM: string, istNow: Date): boolean {
  const [hh, mm] = scheduleHHMM.split(":").map(Number);
  if (Number.isNaN(hh) || Number.isNaN(mm)) return false;
  const schedMins = hh * 60 + mm;
  const nowMins = istNow.getHours() * 60 + istNow.getMinutes();
  const diff = nowMins - schedMins;
  return diff >= 0 && diff < 15;
}

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  const authorized =
    timingSafeBearerMatch(authHeader, process.env.CRON_SECRET) ||
    timingSafeBearerMatch(authHeader, process.env.WA_WORKER_SECRET);
  if (!authorized) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  if (!isWorkerConfigured()) {
    return NextResponse.json(
      { ok: false, error: "WhatsApp worker service is not configured." },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(request.url);
  const exactWindowOnly = searchParams.get("window") === "15m";

  const istNow = getIstNow();
  const todayDay = DAY_NAMES[istNow.getDay()];
  const todayIstDate = getIstDateString(new Date());
  const istDayStartUtcIso = new Date(`${todayIstDate}T00:00:00+05:30`).toISOString();

  const items = await listDueAutomationsWithSessions();
  let dispatched = 0;
  const details: { id: string; scheduleTime: string; action: string; error?: string }[] = [];

  for (const { automation } of items) {
    if (!automation.activeDays.includes(todayDay)) {
      details.push({ id: automation.id, scheduleTime: automation.scheduleTime, action: "skipped_day" });
      continue;
    }
    if (
      exactWindowOnly &&
      !isWithin15MinWindow(automation.scheduleTime, istNow)
    ) {
      details.push({ id: automation.id, scheduleTime: automation.scheduleTime, action: "skipped_window" });
      continue;
    }
    if (
      automation.lastSentAt &&
      getIstDateString(new Date(automation.lastSentAt)) === todayIstDate
    ) {
      details.push({ id: automation.id, scheduleTime: automation.scheduleTime, action: "skipped_already_sent" });
      continue;
    }

    const claimed = await claimAutomationForToday(automation.id, istDayStartUtcIso);
    if (!claimed) {
      details.push({ id: automation.id, scheduleTime: automation.scheduleTime, action: "skipped_claimed" });
      continue;
    }

    const effectiveTargets = buildEffectiveTargets(
      automation.targets,
      automation.recipientPhone,
      automation.recipientName
    );
    if (effectiveTargets.length === 0) {
      await releaseAutomationClaim(automation.id, automation.lastSentAt);
      details.push({ id: automation.id, scheduleTime: automation.scheduleTime, action: "skipped_no_targets" });
      continue;
    }

    const safeAttachmentUrl = sanitizeAttachmentUrl(automation.attachmentUrl);

    const workerRes = await sendViaWorker({
      accountId: automation.accountId,
      targets: effectiveTargets,
      messageText: automation.messageText,
      attachmentUrl: safeAttachmentUrl,
      attachmentName: automation.attachmentName,
      attachmentType: automation.attachmentType,
    });

    await recordDeliveryLog({
      id: `log_${crypto.randomUUID()}`,
      accountId: automation.accountId,
      automationId: automation.id,
      recipientPhone: automation.recipientPhone,
      recipientName: automation.recipientName,
      messagePreview: automation.messageText.slice(0, 160),
      attachmentName: automation.attachmentName,
      status: workerRes.ok ? "Delivered" : "Failed",
      waMessageId: workerRes.results?.find((r) => r.messageId)?.messageId,
      sentAt: new Date().toISOString(),
    });

    if (workerRes.ok) {
      dispatched += 1;
      await touchWaSessionActivity(automation.accountId);
      details.push({ id: automation.id, scheduleTime: automation.scheduleTime, action: "dispatched" });
    } else {
      // Release claim on failure so the next 30s tick retries cleanly once worker reconnects
      await releaseAutomationClaim(automation.id, automation.lastSentAt);
      details.push({
        id: automation.id,
        scheduleTime: automation.scheduleTime,
        action: "failed_will_retry",
        error: workerRes.error || workerRes.results?.find((r) => !r.ok)?.error,
      });
    }
  }

  return NextResponse.json({
    ok: true,
    job: "pulsewa-dispatch",
    istTime: `${String(istNow.getHours()).padStart(2, "0")}:${String(
      istNow.getMinutes()
    ).padStart(2, "0")} IST`,
    checkedAutomations: items.length,
    dispatched,
    details,
  });
}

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

const VALID_DAYS: Set<WeekDay> = new Set([
  "Sun",
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
]);

function getIstParts(now = new Date()): {
  day: WeekDay;
  hour: number;
  minute: number;
  dateStr: string;
} {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const get = (type: string) => parts.find((p) => p.type === type)?.value || "";
  const rawDay = get("weekday").slice(0, 3) as WeekDay;
  const day: WeekDay = VALID_DAYS.has(rawDay) ? rawDay : "Mon";
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  const dateStr = `${get("year")}-${get("month")}-${get("day")}`;
  return { day, hour, minute, dateStr };
}

function isWithinScheduleWindow(
  scheduleHHMM: string,
  nowHour: number,
  nowMinute: number
): boolean {
  const [hh, mm] = scheduleHHMM.split(":").map(Number);
  if (Number.isNaN(hh) || Number.isNaN(mm)) return false;
  const schedMins = hh * 60 + mm;
  const nowMins = nowHour * 60 + nowMinute;
  const diff = (nowMins - schedMins + 1440) % 1440;
  return diff >= 0 && diff < 5;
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

  const ist = getIstParts();
  const todayDay = ist.day;
  const todayIstDate = ist.dateStr;
  const istDayStartUtcIso = new Date(`${todayIstDate}T00:00:00+05:30`).toISOString();

  const items = await listDueAutomationsWithSessions();
  let dispatched = 0;
  const details: { id: string; scheduleTime: string; action: string; error?: string }[] = [];

  for (const { automation } of items) {
    if (!automation.activeDays.includes(todayDay)) {
      details.push({ id: automation.id, scheduleTime: automation.scheduleTime, action: "skipped_day" });
      continue;
    }
    if (!isWithinScheduleWindow(automation.scheduleTime, ist.hour, ist.minute)) {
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

    const claimed = await claimAutomationForToday(
      automation.id,
      istDayStartUtcIso,
      automation.accountId
    );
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
      await releaseAutomationClaim(
        automation.id,
        automation.lastSentAt,
        automation.accountId
      );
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
    } else if (workerRes.timedOut) {
      // Do NOT release claim on timeout — worker may have already delivered the message
      details.push({
        id: automation.id,
        scheduleTime: automation.scheduleTime,
        action: "timed_out_claim_kept",
        error: workerRes.error,
      });
    } else {
      // Release claim on clear pre-send/non-delivery failure (e.g. 409 reconnecting) so next 30s tick retries
      await releaseAutomationClaim(
        automation.id,
        automation.lastSentAt,
        automation.accountId
      );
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
    istTime: `${String(ist.hour).padStart(2, "0")}:${String(
      ist.minute
    ).padStart(2, "0")} IST`,
    istDay: todayDay,
    checkedAutomations: items.length,
    dispatched,
    details,
  });
}

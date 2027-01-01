import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  deleteWaAutomation,
  listWaAutomations,
  upsertWaAutomation,
} from "@/lib/supabase-wa";
import {
  assertSameOrigin,
  buildEffectiveTargets,
  getAuthenticatedAccountId,
  MAX_MESSAGE_CHARS,
  sanitizeAttachmentUrl,
  summarizeTargets,
} from "@/lib/wa-helpers";
import { WeekDay, WhatsAppAutomation } from "@/types/whatsapp";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function GET() {
  const accountId = await getAuthenticatedAccountId();
  if (!accountId) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  const automations = await listWaAutomations(accountId);
  return NextResponse.json({ ok: true, automations });
}

export async function POST(request: Request) {
  try {
    if (!assertSameOrigin(request)) {
      return NextResponse.json({ ok: false, error: "Forbidden origin." }, { status: 403 });
    }

    const accountId = await getAuthenticatedAccountId();
    if (!accountId) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as Partial<WhatsAppAutomation>;
    const targets = buildEffectiveTargets(
      body.targets,
      body.recipientPhone,
      body.recipientName
    );
    const { recipientPhone, recipientName } = summarizeTargets(targets);
    const messageText = (body.messageText?.trim() || "").slice(0, MAX_MESSAGE_CHARS);
    const scheduleTime =
      body.scheduleTime && TIME_RE.test(body.scheduleTime)
        ? body.scheduleTime
        : "09:00";

    if (targets.length === 0 || !messageText) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Select at least one valid WhatsApp group or phone number and enter a message.",
        },
        { status: 400 }
      );
    }

    // Prevent IDOR: only reuse body.id if it already belongs to this account
    let safeId = `auto_${crypto.randomUUID()}`;
    let existingItem: WhatsAppAutomation | undefined;
    if (body.id) {
      const owned = await listWaAutomations(accountId);
      existingItem = owned.find((a) => a.id === body.id);
      if (existingItem) {
        safeId = existingItem.id;
      }
    }

    const VALID_WEEK_DAYS: WeekDay[] = [
      "Mon",
      "Tue",
      "Wed",
      "Thu",
      "Fri",
      "Sat",
      "Sun",
    ];
    const sanitizedDays = Array.isArray(body.activeDays)
      ? VALID_WEEK_DAYS.filter((d) => (body.activeDays as WeekDay[]).includes(d))
      : [];
    const activeDays: WeekDay[] =
      sanitizedDays.length > 0 ? sanitizedDays : VALID_WEEK_DAYS;

    // If schedule time or active days changed, reset lastSentAt so it fires at the new schedule
    const scheduleChanged = Boolean(
      existingItem &&
        (existingItem.scheduleTime !== scheduleTime ||
          existingItem.activeDays.join(",") !== activeDays.join(","))
    );
    const nextLastSentAt = scheduleChanged
      ? undefined
      : existingItem
      ? existingItem.lastSentAt
      : body.lastSentAt;

    const item: WhatsAppAutomation = {
      id: safeId,
      accountId,
      title: body.title?.trim() || `Daily Update to ${recipientName}`,
      recipientPhone,
      recipientName,
      targets,
      messageText,
      attachmentName: body.attachmentName,
      attachmentUrl: sanitizeAttachmentUrl(body.attachmentUrl),
      attachmentType: body.attachmentType,
      scheduleTime,
      timezone: "IST — Asia/Kolkata",
      activeDays,
      enabled: body.enabled ?? existingItem?.enabled ?? true,
      lastSentAt: nextLastSentAt,
      createdAt: existingItem?.createdAt || body.createdAt || new Date().toISOString(),
    };

    const ok = await upsertWaAutomation(item);
    if (!ok) {
      return NextResponse.json(
        { ok: false, error: "Failed to save automation." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, automation: item });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ ok: false, error: "Forbidden origin." }, { status: 403 });
  }
  const accountId = await getAuthenticatedAccountId();
  if (!accountId) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id") || "";
  if (!id) {
    return NextResponse.json({ ok: false, error: "Missing automation id." }, { status: 400 });
  }

  const deleted = await deleteWaAutomation(id, accountId);
  if (!deleted) {
    return NextResponse.json(
      { ok: false, error: "Failed to delete schedule." },
      { status: 500 }
    );
  }
  return NextResponse.json({ ok: true });
}

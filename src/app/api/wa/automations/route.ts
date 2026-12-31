import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  deleteWaAutomation,
  listWaAutomations,
  upsertWaAutomation,
  verifySessionCookie,
} from "@/lib/supabase-wa";
import { WeekDay, WhatsAppAutomation } from "@/types/whatsapp";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function GET() {
  const cookieStore = await cookies();
  const parsed = verifySessionCookie<{ accountId?: string }>(
    cookieStore.get("pulsewa_session")?.value
  );
  if (!parsed?.accountId) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  const automations = await listWaAutomations(parsed.accountId);
  return NextResponse.json({ ok: true, automations });
}

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const parsed = verifySessionCookie<{ accountId?: string }>(
      cookieStore.get("pulsewa_session")?.value
    );
    if (!parsed?.accountId) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as Partial<WhatsAppAutomation>;
    const targets = Array.isArray(body.targets) ? body.targets : [];
    const recipientPhone =
      body.recipientPhone?.trim() ||
      targets.map((t) => t.name).join(", ") ||
      "";
    const recipientName =
      body.recipientName?.trim() ||
      (targets.length > 1
        ? `${targets[0].name} +${targets.length - 1} more`
        : targets[0]?.name || recipientPhone);
    const messageText = body.messageText?.trim() || "";
    const scheduleTime =
      body.scheduleTime && TIME_RE.test(body.scheduleTime)
        ? body.scheduleTime
        : "09:00";

    if ((!recipientPhone && targets.length === 0) || !messageText) {
      return NextResponse.json(
        {
          ok: false,
          error: "Select at least one WhatsApp group or phone number and enter a message.",
        },
        { status: 400 }
      );
    }

    const item: WhatsAppAutomation = {
      id: body.id || `auto_${Date.now()}`,
      accountId: parsed.accountId,
      title: body.title?.trim() || `Daily Update to ${recipientName}`,
      recipientPhone,
      recipientName,
      targets,
      messageText,
      attachmentName: body.attachmentName,
      attachmentUrl:
        body.attachmentUrl && body.attachmentUrl.startsWith("https://")
          ? body.attachmentUrl
          : undefined,
      attachmentType: body.attachmentType,
      scheduleTime,
      timezone: "IST — Asia/Kolkata",
      activeDays:
        Array.isArray(body.activeDays) && body.activeDays.length > 0
          ? (body.activeDays as WeekDay[])
          : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
      enabled: body.enabled ?? true,
      lastSentAt: body.lastSentAt,
      createdAt: body.createdAt || new Date().toISOString(),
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
  const cookieStore = await cookies();
  const parsed = verifySessionCookie<{ accountId?: string }>(
    cookieStore.get("pulsewa_session")?.value
  );
  if (!parsed?.accountId) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id") || "";
  if (!id) {
    return NextResponse.json({ ok: false, error: "Missing automation id." }, { status: 400 });
  }

  await deleteWaAutomation(id, parsed.accountId);
  return NextResponse.json({ ok: true });
}

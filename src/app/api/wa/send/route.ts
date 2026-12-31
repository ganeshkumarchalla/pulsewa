import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  getWaSession,
  recordDeliveryLog,
  verifySessionCookie,
} from "@/lib/supabase-wa";
import { normalizePhone, sendWhatsAppMessage } from "@/lib/whatsapp-cloud";
import { isWorkerConfigured, sendViaWorker } from "@/lib/wa-worker-client";
import { WhatsAppTarget } from "@/types/whatsapp";

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const parsed = verifySessionCookie<{ accountId?: string }>(
      cookieStore.get("pulsewa_session")?.value
    );
    if (!parsed?.accountId) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const dbSession = await getWaSession(parsed.accountId);
    if (!dbSession || !dbSession.accessToken || dbSession.revoked_at) {
      return NextResponse.json(
        { ok: false, error: "WhatsApp session expired. Please reconnect." },
        { status: 401 }
      );
    }

    const body = (await request.json()) as {
      automationId?: string;
      recipientPhone?: string;
      recipientName?: string;
      targets?: WhatsAppTarget[];
      messageText?: string;
      attachmentName?: string;
      attachmentUrl?: string;
      attachmentType?: "image" | "document";
    };

    const recipientPhone = body.recipientPhone?.trim() || "";
    const messageText = body.messageText?.trim() || "";
    const targets: WhatsAppTarget[] = Array.isArray(body.targets)
      ? body.targets
      : [];

    if ((!recipientPhone && targets.length === 0) || !messageText) {
      return NextResponse.json(
        {
          ok: false,
          error: "Select at least one group or number and enter a message.",
        },
        { status: 400 }
      );
    }

    const safeAttachmentUrl =
      body.attachmentUrl && body.attachmentUrl.startsWith("https://")
        ? body.attachmentUrl
        : undefined;

    if (isWorkerConfigured()) {
      const effectiveTargets: WhatsAppTarget[] =
        targets.length > 0
          ? targets
          : [
              {
                id: `num_${normalizePhone(recipientPhone)}`,
                type: "number",
                name: body.recipientName?.trim() || recipientPhone,
                jid: `${normalizePhone(recipientPhone)}@s.whatsapp.net`,
              },
            ];

      const workerRes = await sendViaWorker({
        accountId: parsed.accountId,
        targets: effectiveTargets,
        messageText,
        attachmentUrl: safeAttachmentUrl,
        attachmentName: body.attachmentName,
        attachmentType: body.attachmentType,
      });

      const summaryName =
        effectiveTargets.length > 1
          ? `${effectiveTargets[0].name} +${effectiveTargets.length - 1} more`
          : effectiveTargets[0].name;

      const logEntry = {
        id: `log_${Date.now()}`,
        accountId: parsed.accountId,
        automationId: body.automationId,
        recipientPhone: effectiveTargets.map((t) => t.name).join(", "),
        recipientName: summaryName,
        messagePreview: messageText.slice(0, 160),
        attachmentName: body.attachmentName,
        status: workerRes.ok ? ("Delivered" as const) : ("Failed" as const),
        waMessageId: workerRes.results?.find((r) => r.messageId)?.messageId,
        sentAt: new Date().toISOString(),
      };

      await recordDeliveryLog(logEntry);

      if (!workerRes.ok) {
        return NextResponse.json(
          {
            ok: false,
            error: workerRes.error || "Failed to send via linked WhatsApp.",
            log: logEntry,
          },
          { status: 502 }
        );
      }

      return NextResponse.json({ ok: true, log: logEntry });
    }

    const phoneNumberId =
      process.env.META_WHATSAPP_PHONE_NUMBER_ID || dbSession.phone_number_id;
    const accessToken =
      process.env.META_WHATSAPP_ACCESS_TOKEN ||
      (dbSession.accessToken && !dbSession.accessToken.startsWith("mobile_")
        ? dbSession.accessToken
        : "");

    if (!accessToken || !phoneNumberId) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Platform WhatsApp gateway is not configured yet (META_WHATSAPP_PHONE_NUMBER_ID / META_WHATSAPP_ACCESS_TOKEN).",
        },
        { status: 503 }
      );
    }

    const res = await sendWhatsAppMessage({
      phoneNumberId,
      accessToken,
      recipientPhone,
      messageText,
      attachmentUrl:
        body.attachmentUrl && body.attachmentUrl.startsWith("https://")
          ? body.attachmentUrl
          : undefined,
      attachmentName: body.attachmentName,
      attachmentType: body.attachmentType,
    });

    const logEntry = {
      id: `log_${Date.now()}`,
      accountId: parsed.accountId,
      automationId: body.automationId,
      recipientPhone,
      recipientName: body.recipientName?.trim() || recipientPhone,
      messagePreview: messageText.slice(0, 160),
      attachmentName: body.attachmentName,
      status: res.ok ? ("Delivered" as const) : ("Failed" as const),
      waMessageId: res.waMessageId,
      sentAt: new Date().toISOString(),
    };

    await recordDeliveryLog(logEntry);

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: res.error || "Failed to send message.", log: logEntry },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true, log: logEntry });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400 }
    );
  }
}

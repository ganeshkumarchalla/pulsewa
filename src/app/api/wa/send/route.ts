import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  getWaSession,
  recordDeliveryLog,
  touchWaSessionActivity,
} from "@/lib/supabase-wa";
import {
  buildEffectiveTargets,
  getAuthenticatedAccountId,
  sanitizeAttachmentUrl,
  summarizeTargets,
} from "@/lib/wa-helpers";
import { isWorkerConfigured, sendViaWorker } from "@/lib/wa-worker-client";
import { sendWhatsAppMessage } from "@/lib/whatsapp-cloud";
import { WhatsAppTarget } from "@/types/whatsapp";

export async function POST(request: Request) {
  try {
    const accountId = await getAuthenticatedAccountId();
    if (!accountId) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const dbSession = await getWaSession(accountId);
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

    const messageText = body.messageText?.trim() || "";
    const effectiveTargets = buildEffectiveTargets(
      body.targets,
      body.recipientPhone,
      body.recipientName
    );

    if (effectiveTargets.length === 0 || !messageText) {
      return NextResponse.json(
        {
          ok: false,
          error: "Select at least one valid group or number and enter a message.",
        },
        { status: 400 }
      );
    }

    const safeAttachmentUrl = sanitizeAttachmentUrl(body.attachmentUrl);
    const { recipientPhone, recipientName } = summarizeTargets(effectiveTargets);

    if (isWorkerConfigured()) {
      const workerRes = await sendViaWorker({
        accountId,
        targets: effectiveTargets,
        messageText,
        attachmentUrl: safeAttachmentUrl,
        attachmentName: body.attachmentName,
        attachmentType: body.attachmentType,
      });

      const logEntry = {
        id: `log_${crypto.randomUUID()}`,
        accountId,
        automationId: body.automationId,
        recipientPhone,
        recipientName,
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
            error:
              workerRes.error ||
              workerRes.results?.find((r) => !r.ok)?.error ||
              "Failed to send via linked WhatsApp.",
            log: logEntry,
          },
          { status: 502 }
        );
      }

      await touchWaSessionActivity(accountId);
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
            "WhatsApp Linked-Devices worker is not configured yet (WA_WORKER_URL / WA_WORKER_SECRET).",
        },
        { status: 503 }
      );
    }

    const res = await sendWhatsAppMessage({
      phoneNumberId,
      accessToken,
      recipientPhone: body.recipientPhone?.trim() || recipientPhone,
      messageText,
      attachmentUrl: safeAttachmentUrl,
      attachmentName: body.attachmentName,
      attachmentType: body.attachmentType,
    });

    const logEntry = {
      id: `log_${crypto.randomUUID()}`,
      accountId,
      automationId: body.automationId,
      recipientPhone,
      recipientName,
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

    await touchWaSessionActivity(accountId);
    return NextResponse.json({ ok: true, log: logEntry });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400 }
    );
  }
}

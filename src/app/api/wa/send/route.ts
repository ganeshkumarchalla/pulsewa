import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  getWaSession,
  recordDeliveryLog,
  touchWaSessionActivity,
} from "@/lib/supabase-wa";
import {
  assertSameOrigin,
  buildEffectiveTargets,
  checkRateLimit,
  getAuthenticatedAccountId,
  MAX_MESSAGE_CHARS,
  sanitizeAttachmentUrl,
  summarizeTargets,
} from "@/lib/wa-helpers";
import { isWorkerConfigured, sendViaWorker } from "@/lib/wa-worker-client";
import { WhatsAppTarget } from "@/types/whatsapp";

export async function POST(request: Request) {
  try {
    if (!assertSameOrigin(request)) {
      return NextResponse.json({ ok: false, error: "Forbidden origin." }, { status: 403 });
    }

    const accountId = await getAuthenticatedAccountId();
    if (!accountId) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    if (!checkRateLimit(`send:${accountId}`, 30, 60_000)) {
      return NextResponse.json(
        { ok: false, error: "Rate limit exceeded. Please wait a moment." },
        { status: 429 }
      );
    }

    const dbSession = await getWaSession(accountId);
    if (!dbSession || dbSession.revoked_at) {
      return NextResponse.json(
        { ok: false, error: "WhatsApp session expired. Please reconnect." },
        { status: 401 }
      );
    }

    const expiresMs = new Date(dbSession.expires_at).getTime();
    if (!Number.isNaN(expiresMs) && Date.now() > expiresMs) {
      return NextResponse.json(
        { ok: false, error: "Session expired after 5 days of inactivity. Please reconnect." },
        { status: 401 }
      );
    }

    if (!isWorkerConfigured()) {
      return NextResponse.json(
        { ok: false, error: "WhatsApp worker service is not configured." },
        { status: 503 }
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

    const messageText = (body.messageText?.trim() || "").slice(0, MAX_MESSAGE_CHARS);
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

    const workerRes = await sendViaWorker({
      accountId,
      targets: effectiveTargets,
      messageText,
      attachmentUrl: safeAttachmentUrl,
      attachmentName: body.attachmentName?.slice(0, 180),
      attachmentType: body.attachmentType,
    });

    const logEntry = {
      id: `log_${crypto.randomUUID()}`,
      accountId,
      automationId: body.automationId,
      recipientPhone,
      recipientName,
      messagePreview: messageText.slice(0, 160),
      attachmentName: body.attachmentName?.slice(0, 180),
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
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400 }
    );
  }
}

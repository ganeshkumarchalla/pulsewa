import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  getWaSession,
  recordDeliveryLog,
  verifySessionCookie,
} from "@/lib/supabase-wa";
import { sendWhatsAppMessage } from "@/lib/whatsapp-cloud";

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
      messageText?: string;
      attachmentName?: string;
      attachmentUrl?: string;
      attachmentType?: "image" | "document";
    };

    const recipientPhone = body.recipientPhone?.trim() || "";
    const messageText = body.messageText?.trim() || "";

    if (!recipientPhone || !messageText) {
      return NextResponse.json(
        { ok: false, error: "Recipient phone and message text are required." },
        { status: 400 }
      );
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

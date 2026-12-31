import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  getWaSession,
  isSupabaseConfigured,
  listDeliveryLogs,
  listWaAutomations,
  signSessionCookie,
  upsertWaSession,
  verifySessionCookie,
} from "@/lib/supabase-wa";
import {
  connectWorkerSession,
  getWorkerSessionStatus,
  isWorkerConfigured,
} from "@/lib/wa-worker-client";
import { normalizePhone } from "@/lib/whatsapp-cloud";

export async function GET() {
  const cookieStore = await cookies();
  const raw = cookieStore.get("pulsewa_session")?.value;
  const parsed = verifySessionCookie<{ accountId?: string }>(raw);

  if (!parsed?.accountId) {
    return NextResponse.json({ authenticated: false });
  }

  let [dbSession, automations, logs, worker] = await Promise.all([
    getWaSession(parsed.accountId),
    listWaAutomations(parsed.accountId),
    listDeliveryLogs(parsed.accountId),
    getWorkerSessionStatus(parsed.accountId),
  ]);

  if (!dbSession || dbSession.revoked_at) {
    return NextResponse.json({ authenticated: false });
  }

  if (isWorkerConfigured() && (!worker || worker.status === "disconnected")) {
    worker = await connectWorkerSession({
      accountId: dbSession.account_id,
      phoneNumber: dbSession.phone_number_id || dbSession.phone_number,
      displayName: dbSession.display_name,
    });
  }

  if (worker?.waName && worker.waName !== dbSession.display_name) {
    upsertWaSession({
      accountId: dbSession.account_id,
      displayName: worker.waName,
      phoneNumber: dbSession.phone_number,
      phoneNumberId: dbSession.phone_number_id,
      accessToken: dbSession.accessToken || `mobile_${dbSession.phone_number_id}`,
      expiresAt: dbSession.expires_at,
    }).catch(() => null);
  }

  return NextResponse.json({
    authenticated: true,
    session: {
      accountId: dbSession.account_id,
      displayName: worker?.waName || dbSession.display_name,
      phoneNumber: dbSession.phone_number,
      phoneNumberId: dbSession.phone_number_id,
      connected: true,
      connectedAt: dbSession.connected_at,
      expiresAt: dbSession.expires_at,
      workerConfigured: isWorkerConfigured(),
      workerStatus: worker?.status || "disconnected",
      pairingCode: worker?.pairingCode,
      qrDataUrl: worker?.qrDataUrl,
      groups: worker?.groups || [],
    },
    automations,
    logs,
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      phoneNumber?: string;
      displayName?: string;
    };

    const rawPhone = body.phoneNumber?.trim() || "";
    const normalized = normalizePhone(rawPhone);
    if (normalized.length < 8 || normalized.length > 15) {
      return NextResponse.json(
        { ok: false, error: "Enter a valid mobile number with country code." },
        { status: 400 }
      );
    }

    const accountId = `wa_${normalized}`;
    const displayName = body.displayName?.trim() || rawPhone;
    const phoneNumberId =
      process.env.META_WHATSAPP_PHONE_NUMBER_ID || normalized;
    const platformToken =
      process.env.META_WHATSAPP_ACCESS_TOKEN || `mobile_${normalized}`;
    const expiresAt = new Date(
      Date.now() + 60 * 24 * 60 * 60 * 1000
    ).toISOString();

    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Supabase is not configured yet. Add SUPABASE_SERVICE_ROLE_KEY in Vercel Environment Variables.",
        },
        { status: 503 }
      );
    }

    const saved = await upsertWaSession({
      accountId,
      displayName,
      phoneNumber: rawPhone,
      phoneNumberId,
      accessToken: platformToken,
      expiresAt,
    });

    if (!saved) {
      return NextResponse.json(
        {
          ok: false,
          error: "Failed to persist WhatsApp session in Supabase.",
        },
        { status: 500 }
      );
    }

    const worker = await connectWorkerSession({
      accountId,
      phoneNumber: normalized,
      displayName,
    });

    const cookieStore = await cookies();
    cookieStore.set("pulsewa_session", signSessionCookie({ accountId }), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 24 * 60 * 60,
    });

    return NextResponse.json({
      ok: true,
      persistedInSupabase: saved,
      session: {
        accountId,
        displayName: worker?.waName || displayName,
        phoneNumber: rawPhone,
        phoneNumberId,
        connected: true,
        connectedAt: new Date().toISOString(),
        expiresAt,
        workerConfigured: isWorkerConfigured(),
        workerStatus: worker?.status || "disconnected",
        pairingCode: worker?.pairingCode,
        qrDataUrl: worker?.qrDataUrl,
        groups: worker?.groups || [],
      },
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400 }
    );
  }
}

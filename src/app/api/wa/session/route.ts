import crypto from "crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  getWaSession,
  isSupabaseConfigured,
  listDeliveryLogs,
  listWaAutomations,
  signSessionCookie,
  softRevokeWaSession,
  upsertWaSession,
} from "@/lib/supabase-wa";
import { getAuthenticatedAccountId } from "@/lib/wa-helpers";
import {
  connectWorkerSession,
  getWorkerSessionStatus,
  isWorkerConfigured,
} from "@/lib/wa-worker-client";
import { normalizePhone } from "@/lib/whatsapp-cloud";

export async function GET() {
  const accountId = await getAuthenticatedAccountId();

  if (!accountId) {
    return NextResponse.json({ authenticated: false });
  }

  let [dbSession, automations, logs, worker] = await Promise.all([
    getWaSession(accountId),
    listWaAutomations(accountId),
    listDeliveryLogs(accountId),
    getWorkerSessionStatus(accountId),
  ]);

  if (!dbSession || dbSession.revoked_at) {
    return NextResponse.json({ authenticated: false });
  }

  // Dissolve session only if automations are stopped/disabled for 5+ days
  const FIVE_DAYS_MS = 5 * 24 * 60 * 60 * 1000;
  const hasActiveAutomation = automations.some((a) => a.enabled);
  const lastActivityMs = new Date(
    dbSession.connected_at || Date.now()
  ).getTime();
  const inactiveOver5Days =
    Date.now() - new Date(dbSession.expires_at).getTime() > 0 &&
    Date.now() - lastActivityMs > FIVE_DAYS_MS;

  if (!hasActiveAutomation && inactiveOver5Days) {
    await softRevokeWaSession(accountId);
    return NextResponse.json({ authenticated: false });
  }

  if (isWorkerConfigured() && (!worker || worker.status === "disconnected")) {
    worker = await connectWorkerSession({
      accountId: dbSession.account_id,
      phoneNumber: dbSession.phone_number_id || dbSession.phone_number,
      displayName: dbSession.display_name,
    });
  }

  if (worker?.waName && worker.waName !== "~" && worker.waName !== dbSession.display_name) {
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
      contacts: worker?.contacts || [],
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

    const existingAccountId = await getAuthenticatedAccountId();
    const accountId =
      existingAccountId && existingAccountId.startsWith(`wa_${normalized}_`)
        ? existingAccountId
        : `wa_${normalized}_${crypto.randomBytes(6).toString("hex")}`;
    const displayName = body.displayName?.trim() || rawPhone;
    const phoneNumberId =
      process.env.META_WHATSAPP_PHONE_NUMBER_ID || normalized;
    const platformToken =
      process.env.META_WHATSAPP_ACCESS_TOKEN || `mobile_${normalized}`;
    const expiresAt = new Date(
      Date.now() + 5 * 24 * 60 * 60 * 1000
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
        contacts: worker?.contacts || [],
      },
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400 }
    );
  }
}

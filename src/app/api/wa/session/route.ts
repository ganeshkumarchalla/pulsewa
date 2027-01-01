import crypto from "crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  findActiveSessionsByPhone,
  getWaSession,
  isSupabaseConfigured,
  listDeliveryLogs,
  listWaAutomations,
  signSessionCookie,
  softRevokeWaSession,
  upsertWaSession,
} from "@/lib/supabase-wa";
import {
  assertSameOrigin,
  checkRateLimit,
  getAuthenticatedAccountId,
  normalizeWhatsAppDigits,
} from "@/lib/wa-helpers";
import {
  connectWorkerSession,
  disconnectWorkerSession,
  getWorkerSessionStatus,
  isWorkerConfigured,
} from "@/lib/wa-worker-client";

export async function GET(request: Request) {
  const accountId = await getAuthenticatedAccountId();

  if (!accountId) {
    return NextResponse.json({ authenticated: false });
  }

  const { searchParams } = new URL(request.url);
  const forceRefresh = searchParams.get("refresh") === "1";

  let [dbSession, automations, logs, worker] = await Promise.all([
    getWaSession(accountId),
    listWaAutomations(accountId),
    listDeliveryLogs(accountId),
    getWorkerSessionStatus(accountId, forceRefresh),
  ]);

  if (!dbSession || dbSession.revoked_at) {
    const cookieStore = await cookies();
    cookieStore.delete("pulsewa_session");
    return NextResponse.json({ authenticated: false });
  }

  // Dissolve session ONLY when no messages were sent from this webapp for 5+ days
  const expiresMs = new Date(dbSession.expires_at).getTime();
  if (!Number.isNaN(expiresMs) && Date.now() > expiresMs) {
    const cookieStore = await cookies();
    cookieStore.delete("pulsewa_session");
    await Promise.all([
      softRevokeWaSession(accountId),
      disconnectWorkerSession(accountId),
    ]);
    return NextResponse.json({ authenticated: false });
  }

  if (isWorkerConfigured() && (!worker || worker.status === "disconnected")) {
    worker = await connectWorkerSession({
      accountId: dbSession.account_id,
      phoneNumber: dbSession.phone_number_id || dbSession.phone_number,
      displayName: dbSession.display_name,
    });
  }

  const cleanWorkerName =
    worker?.waName && worker.waName !== "~" ? worker.waName : undefined;
  const cleanDbName =
    dbSession.display_name && dbSession.display_name !== "~"
      ? dbSession.display_name
      : undefined;
  const resolvedDisplayName =
    cleanWorkerName || cleanDbName || dbSession.phone_number;

  if (resolvedDisplayName !== dbSession.display_name) {
    upsertWaSession({
      accountId: dbSession.account_id,
      displayName: resolvedDisplayName,
      phoneNumber: dbSession.phone_number,
      phoneNumberId: dbSession.phone_number_id,
      accessToken: dbSession.accessToken || `mobile_${dbSession.phone_number_id}`,
      expiresAt: dbSession.expires_at,
    }).catch(() => null);
  }

  return NextResponse.json(
    {
      authenticated: true,
      session: {
        accountId: dbSession.account_id,
        displayName: resolvedDisplayName,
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
    },
    { headers: { "Cache-Control": "private, no-store, max-age=0" } }
  );
}

export async function POST(request: Request) {
  try {
    if (!assertSameOrigin(request)) {
      return NextResponse.json({ ok: false, error: "Forbidden origin." }, { status: 403 });
    }
    const clientIp =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!checkRateLimit(`session:${clientIp}`, 15, 60_000)) {
      return NextResponse.json(
        { ok: false, error: "Too many connection attempts. Please wait a minute." },
        { status: 429 }
      );
    }

    const body = (await request.json()) as {
      phoneNumber?: string;
      displayName?: string;
      usePairingCode?: boolean;
    };

    const rawPhone = body.phoneNumber?.trim() || "";
    const normalized = normalizeWhatsAppDigits(rawPhone);
    if (normalized.length < 10 || normalized.length > 15) {
      return NextResponse.json(
        { ok: false, error: "Enter a valid mobile number (e.g. +91 98765 43210)." },
        { status: 400 }
      );
    }

    const existingAccountId = await getAuthenticatedAccountId();
    let reusedSession = null;
    let existingWorker = null;

    // Skip candidate fan-out when explicitly switching an active pairing screen to phone code
    if (!body.usePairingCode) {
      const savedCandidates = await findActiveSessionsByPhone(normalized);
      const validCandidates = savedCandidates.filter((row) => {
        const savedExpiresMs = new Date(row.expires_at).getTime();
        return Number.isNaN(savedExpiresMs) || Date.now() <= savedExpiresMs;
      });

      if (validCandidates.length > 0) {
        const statuses = await Promise.all(
          validCandidates.map((row) => getWorkerSessionStatus(row.account_id))
        );
        const matchIdx = statuses.findIndex(
          (w) => w?.status === "connected" || w?.status === "connecting"
        );
        if (matchIdx >= 0) {
          reusedSession = validCandidates[matchIdx];
          existingWorker = statuses[matchIdx];
        }
      }
    }

    const accountId =
      reusedSession?.account_id ||
      (existingAccountId && existingAccountId.startsWith(`wa_${normalized}_`)
        ? existingAccountId
        : `wa_${normalized}_${crypto.randomBytes(6).toString("hex")}`);
    const displayName =
      body.displayName?.trim() ||
      (reusedSession && reusedSession.display_name !== "~"
        ? reusedSession.display_name
        : undefined) ||
      rawPhone;
    const phoneNumberId = normalized;
    const platformToken = `mobile_${normalized}`;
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

    const [saved, worker] = await Promise.all([
      upsertWaSession({
        accountId,
        displayName,
        phoneNumber: rawPhone,
        phoneNumberId,
        accessToken: platformToken,
        expiresAt,
      }),
      existingWorker
        ? Promise.resolve(existingWorker)
        : connectWorkerSession({
            accountId,
            phoneNumber: normalized,
            displayName,
            usePairingCode: Boolean(body.usePairingCode),
          }),
    ]);

    if (!saved) {
      return NextResponse.json(
        {
          ok: false,
          error: "Failed to persist WhatsApp session in Supabase.",
        },
        { status: 500 }
      );
    }

    const cookieStore = await cookies();
    cookieStore.set("pulsewa_session", signSessionCookie({ accountId }), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 365 * 24 * 60 * 60,
    });

    return NextResponse.json(
      {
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
      },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400 }
    );
  }
}

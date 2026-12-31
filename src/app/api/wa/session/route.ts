import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  getWaSession,
  listDeliveryLogs,
  listWaAutomations,
  signSessionCookie,
  upsertWaSession,
  verifySessionCookie,
} from "@/lib/supabase-wa";
import { verifyWhatsAppCloudCredentials } from "@/lib/whatsapp-cloud";

export async function GET() {
  const cookieStore = await cookies();
  const raw = cookieStore.get("pulsewa_session")?.value;
  const parsed = verifySessionCookie<{ accountId?: string }>(raw);

  if (!parsed?.accountId) {
    return NextResponse.json({ authenticated: false });
  }

  const [dbSession, automations, logs] = await Promise.all([
    getWaSession(parsed.accountId),
    listWaAutomations(parsed.accountId),
    listDeliveryLogs(parsed.accountId),
  ]);

  if (!dbSession || !dbSession.accessToken || dbSession.revoked_at) {
    return NextResponse.json({ authenticated: false });
  }

  return NextResponse.json({
    authenticated: true,
    session: {
      accountId: dbSession.account_id,
      displayName: dbSession.display_name,
      phoneNumber: dbSession.phone_number,
      phoneNumberId: dbSession.phone_number_id,
      wabaId: dbSession.waba_id || undefined,
      connected: true,
      connectedAt: dbSession.connected_at,
      expiresAt: dbSession.expires_at,
    },
    automations,
    logs,
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      phoneNumberId?: string;
      accessToken?: string;
      wabaId?: string;
      displayName?: string;
      phoneNumber?: string;
    };

    const phoneNumberId = body.phoneNumberId?.trim() || "";
    const accessToken = body.accessToken?.trim() || "";

    if (!phoneNumberId || !accessToken) {
      return NextResponse.json(
        { ok: false, error: "Phone Number ID and Access Token are required." },
        { status: 400 }
      );
    }

    const verified = await verifyWhatsAppCloudCredentials(
      phoneNumberId,
      accessToken
    );
    if (!verified.ok) {
      return NextResponse.json(
        { ok: false, error: verified.error || "Invalid WhatsApp credentials." },
        { status: 401 }
      );
    }

    const accountId = `wa_${phoneNumberId}`;
    const displayName =
      body.displayName?.trim() || verified.verifiedName || "WhatsApp Business";
    const phoneNumber =
      body.phoneNumber?.trim() || verified.displayPhone || phoneNumberId;
    const expiresAt = new Date(
      Date.now() + 60 * 24 * 60 * 60 * 1000
    ).toISOString();

    const saved = await upsertWaSession({
      accountId,
      displayName,
      phoneNumber,
      phoneNumberId,
      wabaId: body.wabaId?.trim(),
      accessToken,
      expiresAt,
    });

    if (!saved) {
      return NextResponse.json(
        {
          ok: false,
          error: "Database storage is not configured (SUPABASE_SERVICE_ROLE_KEY).",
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
      maxAge: 60 * 24 * 60 * 60,
    });

    return NextResponse.json({
      ok: true,
      session: {
        accountId,
        displayName,
        phoneNumber,
        phoneNumberId,
        wabaId: body.wabaId?.trim() || undefined,
        connected: true,
        connectedAt: new Date().toISOString(),
        expiresAt,
      },
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400 }
    );
  }
}

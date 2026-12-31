import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { softRevokeWaSession, verifySessionCookie } from "@/lib/supabase-wa";

export async function POST() {
  const cookieStore = await cookies();
  const raw = cookieStore.get("pulsewa_session")?.value;
  const parsed = verifySessionCookie<{ accountId?: string }>(raw);

  if (parsed?.accountId) {
    await softRevokeWaSession(parsed.accountId);
  }

  cookieStore.delete("pulsewa_session");
  return NextResponse.json({ ok: true });
}

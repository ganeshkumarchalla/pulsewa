import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { softRevokeWaSession, verifySessionCookie } from "@/lib/supabase-wa";
import { disconnectWorkerSession } from "@/lib/wa-worker-client";

export async function POST() {
  const cookieStore = await cookies();
  const raw = cookieStore.get("pulsewa_session")?.value;
  const parsed = verifySessionCookie<{ accountId?: string }>(raw);

  if (parsed?.accountId) {
    await Promise.all([
      softRevokeWaSession(parsed.accountId),
      disconnectWorkerSession(parsed.accountId),
    ]);
  }

  cookieStore.delete("pulsewa_session");
  return NextResponse.json({ ok: true });
}

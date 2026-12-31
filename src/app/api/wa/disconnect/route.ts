import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { softRevokeWaSession } from "@/lib/supabase-wa";
import { assertSameOrigin, getAuthenticatedAccountId } from "@/lib/wa-helpers";
import { disconnectWorkerSession } from "@/lib/wa-worker-client";

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ ok: false, error: "Forbidden origin." }, { status: 403 });
  }
  const accountId = await getAuthenticatedAccountId();

  if (accountId) {
    await Promise.all([
      softRevokeWaSession(accountId),
      disconnectWorkerSession(accountId),
    ]);
  }

  const cookieStore = await cookies();
  cookieStore.delete("pulsewa_session");
  return NextResponse.json({ ok: true });
}

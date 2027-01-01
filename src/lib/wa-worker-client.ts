import { WhatsAppContact, WhatsAppGroup, WhatsAppTarget } from "@/types/whatsapp";

const WA_WORKER_URL = (process.env.WA_WORKER_URL || "").replace(/\/+$/, "");
const WA_WORKER_SECRET = process.env.WA_WORKER_SECRET || "";

export function isWorkerConfigured(): boolean {
  return Boolean(WA_WORKER_URL && WA_WORKER_SECRET);
}

function workerHeaders() {
  return {
    Authorization: `Bearer ${WA_WORKER_SECRET}`,
    "Content-Type": "application/json",
  };
}

export interface WorkerStatusResponse {
  ok: boolean;
  status: "pairing" | "connecting" | "connected" | "disconnected";
  pairingCode?: string;
  qrDataUrl?: string;
  waName?: string;
  waJid?: string;
  groups?: WhatsAppGroup[];
  contacts?: WhatsAppContact[];
}

export async function connectWorkerSession(input: {
  accountId: string;
  phoneNumber: string;
  displayName: string;
  usePairingCode?: boolean;
}): Promise<WorkerStatusResponse | null> {
  if (!isWorkerConfigured()) return null;
  try {
    const res = await fetch(`${WA_WORKER_URL}/sessions/connect`, {
      method: "POST",
      headers: workerHeaders(),
      body: JSON.stringify(input),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    return (await res.json()) as WorkerStatusResponse;
  } catch {
    return null;
  }
}

export async function getWorkerSessionStatus(
  accountId: string,
  forceRefresh = false
): Promise<WorkerStatusResponse | null> {
  if (!isWorkerConfigured() || !accountId) return null;
  try {
    const query = forceRefresh ? "?refresh=1" : "";
    const res = await fetch(
      `${WA_WORKER_URL}/sessions/${encodeURIComponent(accountId)}/status${query}`,
      {
        headers: workerHeaders(),
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!res.ok) return null;
    return (await res.json()) as WorkerStatusResponse;
  } catch {
    return null;
  }
}

export async function disconnectWorkerSession(accountId: string): Promise<void> {
  if (!isWorkerConfigured() || !accountId) return;
  await fetch(
    `${WA_WORKER_URL}/sessions/${encodeURIComponent(accountId)}/disconnect`,
    {
      method: "POST",
      headers: workerHeaders(),
      signal: AbortSignal.timeout(8000),
    }
  ).catch(() => null);
}

export async function sendViaWorker(input: {
  accountId: string;
  targets: WhatsAppTarget[];
  messageText: string;
  attachmentUrl?: string;
  attachmentName?: string;
  attachmentType?: "image" | "document";
}): Promise<{
  ok: boolean;
  status?: number;
  timedOut?: boolean;
  results?: { jid: string; ok: boolean; messageId?: string; error?: string }[];
  error?: string;
}> {
  if (!isWorkerConfigured()) {
    return { ok: false, error: "WhatsApp Linked-Devices worker is not configured." };
  }
  try {
    const res = await fetch(
      `${WA_WORKER_URL}/sessions/${encodeURIComponent(input.accountId)}/send`,
      {
        method: "POST",
        headers: workerHeaders(),
        body: JSON.stringify({
          targets: input.targets,
          messageText: input.messageText,
          attachmentUrl: input.attachmentUrl,
          attachmentName: input.attachmentName,
          attachmentType: input.attachmentType,
        }),
        signal: AbortSignal.timeout(20000),
      }
    );
    const data = (await res.json()) as {
      ok: boolean;
      results?: { jid: string; ok: boolean; messageId?: string; error?: string }[];
      error?: string;
    };
    return { ...data, status: res.status };
  } catch (err) {
    const isTimeout =
      err instanceof Error &&
      (err.name === "TimeoutError" ||
        err.name === "AbortError" ||
        /timeout|aborted/i.test(err.message));
    return {
      ok: false,
      timedOut: isTimeout,
      error: err instanceof Error ? err.message : "Worker request failed.",
    };
  }
}

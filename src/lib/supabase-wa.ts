import crypto from "crypto";
import {
  DeliveryLog,
  WeekDay,
  WhatsAppAutomation,
  WhatsAppTarget,
} from "@/types/whatsapp";
import {
  getCachedValue,
  invalidateAccountCache,
  setCachedValue,
} from "@/lib/wa-cache";

const SUPABASE_URL =
  process.env.SUPABASE_URL || "https://yxelmlwtggjgbvjpkmrx.supabase.co";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

function getEncryptionKey(): Buffer {
  const secret = process.env.SESSION_ENCRYPTION_SECRET;
  if (!secret) {
    throw new Error("SESSION_ENCRYPTION_SECRET is not configured.");
  }
  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptSecret(plainText: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plainText, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}.${tag.toString("base64")}.${encrypted.toString(
    "base64"
  )}`;
}

export function decryptSecret(payload: string): string | null {
  try {
    const [ivB64, tagB64, encB64] = payload.split(".");
    if (!ivB64 || !tagB64 || !encB64) return null;
    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(ivB64, "base64")
    );
    decipher.setAuthTag(Buffer.from(tagB64, "base64"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(encB64, "base64")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}

export function signSessionCookie(payload: object): string {
  const data = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getEncryptionKey())
    .update(data)
    .digest("base64url");
  return `${data}.${sig}`;
}

export function verifySessionCookie<T>(raw?: string): T | null {
  if (!raw) return null;
  try {
    const [data, sig] = raw.split(".");
    if (!data || !sig) return null;
    const expected = crypto
      .createHmac("sha256", getEncryptionKey())
      .update(data)
      .digest();
    const actual = Buffer.from(sig, "base64url");
    if (
      expected.length !== actual.length ||
      !crypto.timingSafeEqual(expected, actual)
    ) {
      return null;
    }
    return JSON.parse(Buffer.from(data, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

function getHeaders() {
  return {
    apikey: SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
    "Content-Type": "application/json",
    Prefer: "return=representation",
  };
}

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);
}

export interface SupabaseWaSessionRow {
  account_id: string;
  display_name: string;
  phone_number: string;
  phone_number_id: string;
  waba_id: string | null;
  encrypted_access_token: string;
  connected_at: string;
  expires_at: string;
  revoked_at: string | null;
}

export async function upsertWaSession(input: {
  accountId: string;
  displayName: string;
  phoneNumber: string;
  phoneNumberId: string;
  wabaId?: string;
  accessToken: string;
  expiresAt: string;
}): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/pulsewa_sessions?on_conflict=account_id`,
    {
      method: "POST",
      headers: {
        ...getHeaders(),
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify({
        account_id: input.accountId,
        display_name: input.displayName,
        phone_number: input.phoneNumber,
        phone_number_id: input.phoneNumberId,
        waba_id: input.wabaId || null,
        encrypted_access_token: encryptSecret(input.accessToken),
        expires_at: input.expiresAt,
        revoked_at: null,
        updated_at: new Date().toISOString(),
      }),
    }
  );
  return res.ok;
}

export async function findActiveSessionsByPhone(
  normalizedDigits: string
): Promise<(SupabaseWaSessionRow & { accessToken: string | null })[]> {
  if (!isSupabaseConfigured() || !normalizedDigits) return [];
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/pulsewa_sessions?revoked_at=is.null&phone_number_id=eq.${encodeURIComponent(
      normalizedDigits
    )}&order=updated_at.desc&limit=10`,
    { headers: getHeaders(), cache: "no-store" }
  );
  if (!res.ok) return [];
  const rows = (await res.json()) as SupabaseWaSessionRow[];
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => ({
    ...row,
    accessToken: row.encrypted_access_token
      ? decryptSecret(row.encrypted_access_token)
      : null,
  }));
}

export async function getWaSession(
  accountId: string
): Promise<(SupabaseWaSessionRow & { accessToken: string | null }) | null> {
  if (!isSupabaseConfigured() || !accountId) return null;
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/pulsewa_sessions?account_id=eq.${encodeURIComponent(
      accountId
    )}&limit=1`,
    { headers: getHeaders(), cache: "no-store" }
  );
  if (!res.ok) return null;
  const rows = (await res.json()) as SupabaseWaSessionRow[];
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const row = rows[0];
  return {
    ...row,
    accessToken: row.encrypted_access_token
      ? decryptSecret(row.encrypted_access_token)
      : null,
  };
}

export async function touchWaSessionActivity(accountId: string): Promise<void> {
  if (!isSupabaseConfigured() || !accountId) return;
  const nextExpiry = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString();
  await fetch(
    `${SUPABASE_URL}/rest/v1/pulsewa_sessions?account_id=eq.${encodeURIComponent(
      accountId
    )}`,
    {
      method: "PATCH",
      headers: getHeaders(),
      body: JSON.stringify({
        expires_at: nextExpiry,
        updated_at: new Date().toISOString(),
      }),
    }
  ).catch(() => null);
}

export async function softRevokeWaSession(accountId: string): Promise<void> {
  if (!isSupabaseConfigured() || !accountId) return;
  await Promise.all([
    fetch(
      `${SUPABASE_URL}/rest/v1/pulsewa_sessions?account_id=eq.${encodeURIComponent(
        accountId
      )}`,
      {
        method: "PATCH",
        headers: getHeaders(),
        body: JSON.stringify({
          encrypted_access_token: "",
          revoked_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }),
      }
    ).catch(() => null),
    fetch(
      `${SUPABASE_URL}/rest/v1/pulsewa_automations?account_id=eq.${encodeURIComponent(
        accountId
      )}`,
      {
        method: "PATCH",
        headers: getHeaders(),
        body: JSON.stringify({
          enabled: false,
          updated_at: new Date().toISOString(),
        }),
      }
    ).catch(() => null),
  ]);
  await invalidateAccountCache(accountId);
}

interface AutomationRow {
  id: string;
  account_id: string;
  title: string;
  recipient_phone: string;
  recipient_name: string;
  targets?: WhatsAppTarget[];
  message_text: string;
  attachment_name: string | null;
  attachment_url: string | null;
  attachment_type: string | null;
  schedule_time: string;
  timezone: string;
  active_days: string[];
  enabled: boolean;
  last_sent_at: string | null;
  created_at: string;
}

function mapAutomationRow(r: AutomationRow): WhatsAppAutomation {
  return {
    id: r.id,
    accountId: r.account_id,
    title: r.title,
    recipientPhone: r.recipient_phone,
    recipientName: r.recipient_name,
    targets: Array.isArray(r.targets) ? r.targets : [],
    messageText: r.message_text,
    attachmentName: r.attachment_name || undefined,
    attachmentUrl: r.attachment_url || undefined,
    attachmentType:
      r.attachment_type === "image" || r.attachment_type === "document"
        ? r.attachment_type
        : undefined,
    scheduleTime: r.schedule_time,
    timezone: r.timezone,
    activeDays: (r.active_days as WeekDay[]) || [
      "Mon",
      "Tue",
      "Wed",
      "Thu",
      "Fri",
      "Sat",
      "Sun",
    ],
    enabled: r.enabled,
    lastSentAt: r.last_sent_at || undefined,
    createdAt: r.created_at,
  };
}

export async function listWaAutomations(
  accountId: string
): Promise<WhatsAppAutomation[]> {
  if (!isSupabaseConfigured() || !accountId) return [];
  const cacheKey = `automations:${accountId}`;
  const cached = await getCachedValue<WhatsAppAutomation[]>(cacheKey);
  if (cached) return cached;

  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/pulsewa_automations?account_id=eq.${encodeURIComponent(
      accountId
    )}&order=created_at.desc`,
    { headers: getHeaders(), cache: "no-store" }
  );
  if (!res.ok) return [];
  const rows = (await res.json()) as AutomationRow[];
  const mapped = Array.isArray(rows) ? rows.map(mapAutomationRow) : [];
  await setCachedValue(cacheKey, mapped, {
    ttl: 300,
    tags: [`wa:account:${accountId}`, `wa:automations:${accountId}`],
    name: "wa-automations",
  });
  return mapped;
}

export async function upsertWaAutomation(
  item: WhatsAppAutomation
): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/pulsewa_automations?on_conflict=id`,
    {
      method: "POST",
      headers: {
        ...getHeaders(),
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify({
        id: item.id,
        account_id: item.accountId,
        title: item.title,
        recipient_phone: item.recipientPhone,
        recipient_name: item.recipientName,
        targets: item.targets || [],
        message_text: item.messageText,
        attachment_name: item.attachmentName || null,
        attachment_url: item.attachmentUrl || null,
        attachment_type: item.attachmentType || null,
        schedule_time: item.scheduleTime,
        timezone: item.timezone,
        active_days: item.activeDays,
        enabled: item.enabled,
        last_sent_at: item.lastSentAt || null,
        updated_at: new Date().toISOString(),
      }),
    }
  );
  if (res.ok) {
    await invalidateAccountCache(item.accountId, "automations");
  }
  return res.ok;
}

export async function deleteWaAutomation(
  id: string,
  accountId: string
): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/pulsewa_automations?id=eq.${encodeURIComponent(
      id
    )}&account_id=eq.${encodeURIComponent(accountId)}`,
    { method: "DELETE", headers: getHeaders() }
  );
  if (res.ok) {
    await invalidateAccountCache(accountId, "automations");
  }
  return res.ok;
}

export async function releaseAutomationClaim(
  id: string,
  previousLastSentAt?: string,
  accountId?: string
): Promise<void> {
  if (!isSupabaseConfigured() || !id) return;
  await fetch(
    `${SUPABASE_URL}/rest/v1/pulsewa_automations?id=eq.${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: getHeaders(),
      body: JSON.stringify({
        last_sent_at: previousLastSentAt || null,
        updated_at: new Date().toISOString(),
      }),
    }
  ).catch(() => null);
  if (accountId) {
    await invalidateAccountCache(accountId, "automations");
  }
}

export async function claimAutomationForToday(
  id: string,
  istDayStartUtcIso: string,
  accountId?: string
): Promise<boolean> {
  if (!isSupabaseConfigured() || !id) return false;
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/pulsewa_automations?id=eq.${encodeURIComponent(
      id
    )}&enabled=eq.true&or=(last_sent_at.is.null,last_sent_at.lt.${encodeURIComponent(
      istDayStartUtcIso
    )})`,
    {
      method: "PATCH",
      headers: {
        ...getHeaders(),
        Prefer: "return=representation",
      },
      body: JSON.stringify({
        last_sent_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }),
    }
  );
  if (!res.ok) return false;
  const updated = (await res.json()) as unknown[];
  const claimed = Array.isArray(updated) && updated.length > 0;
  if (claimed && accountId) {
    await invalidateAccountCache(accountId, "automations");
  }
  return claimed;
}

export async function listDueAutomationsWithSessions(): Promise<
  {
    automation: WhatsAppAutomation;
    phoneNumberId: string;
    accessToken: string;
  }[]
> {
  if (!isSupabaseConfigured()) return [];
  const autoRes = await fetch(
    `${SUPABASE_URL}/rest/v1/pulsewa_automations?enabled=eq.true`,
    { headers: getHeaders(), cache: "no-store" }
  );
  if (!autoRes.ok) return [];
  const autoRows = (await autoRes.json()) as AutomationRow[];
  if (!Array.isArray(autoRows) || autoRows.length === 0) return [];

  const uniqueAccountIds = Array.from(new Set(autoRows.map((r) => r.account_id)));
  const sessionEntries = await Promise.all(
    uniqueAccountIds.map(async (accountId) => [accountId, await getWaSession(accountId)] as const)
  );
  const sessionMap = new Map(sessionEntries);

  const results: {
    automation: WhatsAppAutomation;
    phoneNumberId: string;
    accessToken: string;
  }[] = [];

  for (const row of autoRows) {
    const sess = sessionMap.get(row.account_id);
    if (!sess || !sess.accessToken || sess.revoked_at) continue;
    const expiresMs = new Date(sess.expires_at).getTime();
    if (!Number.isNaN(expiresMs) && Date.now() > expiresMs) continue;
    results.push({
      automation: mapAutomationRow(row),
      phoneNumberId: sess.phone_number_id,
      accessToken: sess.accessToken,
    });
  }
  return results;
}

interface LogRow {
  id: string;
  account_id: string;
  automation_id: string | null;
  recipient_phone: string;
  recipient_name: string;
  message_preview: string;
  attachment_name: string | null;
  status: string;
  wa_message_id: string | null;
  sent_at: string;
}

export async function listDeliveryLogs(accountId: string): Promise<DeliveryLog[]> {
  if (!isSupabaseConfigured() || !accountId) return [];
  const cacheKey = `logs:${accountId}`;
  const cached = await getCachedValue<DeliveryLog[]>(cacheKey);
  if (cached) return cached;

  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/pulsewa_delivery_logs?account_id=eq.${encodeURIComponent(
      accountId
    )}&order=sent_at.desc&limit=200`,
    { headers: getHeaders(), cache: "no-store" }
  );
  if (!res.ok) return [];
  const rows = (await res.json()) as LogRow[];
  if (!Array.isArray(rows)) return [];
  const mapped = rows.map((r) => ({
    id: r.id,
    accountId: r.account_id,
    automationId: r.automation_id || undefined,
    recipientPhone: r.recipient_phone,
    recipientName: r.recipient_name,
    messagePreview: r.message_preview,
    attachmentName: r.attachment_name || undefined,
    status: r.status === "Delivered" ? ("Delivered" as const) : ("Failed" as const),
    waMessageId: r.wa_message_id || undefined,
    sentAt: r.sent_at,
  }));
  await setCachedValue(cacheKey, mapped, {
    ttl: 300,
    tags: [`wa:account:${accountId}`, `wa:logs:${accountId}`],
    name: "wa-delivery-logs",
  });
  return mapped;
}

export async function recordDeliveryLog(log: DeliveryLog): Promise<void> {
  if (!isSupabaseConfigured()) return;
  await fetch(`${SUPABASE_URL}/rest/v1/pulsewa_delivery_logs`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify({
      id: log.id,
      account_id: log.accountId,
      automation_id: log.automationId || null,
      recipient_phone: log.recipientPhone,
      recipient_name: log.recipientName,
      message_preview: log.messagePreview,
      attachment_name: log.attachmentName || null,
      status: log.status,
      wa_message_id: log.waMessageId || null,
    }),
  }).catch(() => null);
  await invalidateAccountCache(log.accountId, "logs");
}

export async function uploadFileToSupabaseStorage(
  fileName: string,
  contentType: string,
  bytes: ArrayBuffer
): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;
  const safeName = `${Date.now()}-${fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const res = await fetch(
    `${SUPABASE_URL}/storage/v1/object/pulsewa-files/${encodeURIComponent(
      safeName
    )}`,
    {
      method: "POST",
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        "Content-Type": contentType || "application/octet-stream",
      },
      body: bytes,
    }
  );
  if (!res.ok) return null;
  return `${SUPABASE_URL}/storage/v1/object/public/pulsewa-files/${encodeURIComponent(
    safeName
  )}`;
}

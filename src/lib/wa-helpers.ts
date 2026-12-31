import crypto from "crypto";
import { cookies } from "next/headers";
import { verifySessionCookie } from "@/lib/supabase-wa";
import { normalizePhone } from "@/lib/whatsapp-cloud";
import { WhatsAppTarget } from "@/types/whatsapp";

const SUPABASE_URL = (
  process.env.SUPABASE_URL || "https://yxelmlwtggjgbvjpkmrx.supabase.co"
).replace(/\/+$/, "");

const ALLOWED_STORAGE_PREFIX = `${SUPABASE_URL}/storage/v1/object/public/pulsewa-files/`;
const VALID_GROUP_JID_RE = /^\d{10,25}(-\d+)?@g\.us$/;
const VALID_USER_JID_RE = /^(\d{8,15})@s\.whatsapp\.net$/;

export const INACTIVITY_EXPIRY_MS = 5 * 24 * 60 * 60 * 1000;

export function normalizeWhatsAppDigits(raw: string): string {
  const digits = normalizePhone(raw);
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return digits;
}

export async function getAuthenticatedAccountId(): Promise<string | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get("pulsewa_session")?.value;
  const parsed = verifySessionCookie<{ accountId?: string }>(raw);
  return parsed?.accountId || null;
}

export function sanitizeAttachmentUrl(url?: unknown): string | undefined {
  if (typeof url !== "string") return undefined;
  const trimmed = url.trim();
  if (!trimmed.startsWith(ALLOWED_STORAGE_PREFIX)) return undefined;
  return trimmed;
}

export function sanitizeTargets(raw: unknown): WhatsAppTarget[] {
  if (!Array.isArray(raw)) return [];
  const valid: WhatsAppTarget[] = [];
  const seen = new Set<string>();

  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const t = item as Partial<WhatsAppTarget>;
    if (typeof t.jid !== "string") continue;

    let jid = t.jid.trim();
    let type: "group" | "number";

    if (VALID_GROUP_JID_RE.test(jid)) {
      type = "group";
    } else {
      const userMatch = VALID_USER_JID_RE.exec(jid);
      if (!userMatch) continue;
      const normalizedDigits = normalizeWhatsAppDigits(userMatch[1]);
      if (normalizedDigits.length < 10 || normalizedDigits.length > 15) continue;
      jid = `${normalizedDigits}@s.whatsapp.net`;
      type = "number";
    }

    if (seen.has(jid)) continue;
    seen.add(jid);

    valid.push({
      id: typeof t.id === "string" && t.id ? t.id : `${type}_${jid}`,
      type,
      name: typeof t.name === "string" && t.name.trim() ? t.name.trim() : jid,
      jid,
    });
  }
  return valid;
}

export function buildEffectiveTargets(
  rawTargets: unknown,
  recipientPhone?: string,
  recipientName?: string
): WhatsAppTarget[] {
  const sanitized = sanitizeTargets(rawTargets);
  if (sanitized.length > 0) return sanitized;

  const digits = normalizeWhatsAppDigits(recipientPhone || "");
  if (digits.length >= 10 && digits.length <= 15) {
    return [
      {
        id: `num_${digits}`,
        type: "number",
        name: recipientName?.trim() || recipientPhone?.trim() || `+${digits}`,
        jid: `${digits}@s.whatsapp.net`,
      },
    ];
  }
  return [];
}

export function summarizeTargets(targets: WhatsAppTarget[]): {
  recipientPhone: string;
  recipientName: string;
} {
  if (targets.length === 0) {
    return { recipientPhone: "", recipientName: "" };
  }
  const recipientPhone = targets.map((t) => t.name).join(", ");
  const recipientName =
    targets.length > 1
      ? `${targets[0].name} +${targets.length - 1} more`
      : targets[0].name;
  return { recipientPhone, recipientName };
}

export function timingSafeBearerMatch(
  authHeader: string | null,
  expectedSecret: string | undefined
): boolean {
  if (!authHeader || !expectedSecret) return false;
  const expected = `Bearer ${expectedSecret}`;
  if (authHeader.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(authHeader), Buffer.from(expected));
}

export function getIstDateString(date: Date): string {
  const utcMs = date.getTime() + date.getTimezoneOffset() * 60000;
  const ist = new Date(utcMs + 5.5 * 3600 * 1000);
  return ist.toISOString().split("T")[0];
}

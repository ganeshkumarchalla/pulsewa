import crypto from "crypto";
import { cookies } from "next/headers";
import { verifySessionCookie } from "@/lib/supabase-wa";
import { WhatsAppTarget } from "@/types/whatsapp";

const SUPABASE_URL = (
  process.env.SUPABASE_URL || "https://yxelmlwtggjgbvjpkmrx.supabase.co"
).replace(/\/+$/, "");

const SUPABASE_ORIGIN = (() => {
  try {
    return new URL(SUPABASE_URL).origin;
  } catch {
    return "https://yxelmlwtggjgbvjpkmrx.supabase.co";
  }
})();
const ALLOWED_STORAGE_PATH = "/storage/v1/object/public/pulsewa-files/";
const VALID_GROUP_JID_RE = /^\d{10,25}(-\d+)?@g\.us$/;
const VALID_USER_JID_RE = /^(\d{8,15})@s\.whatsapp\.net$/;

export const INACTIVITY_EXPIRY_MS = 5 * 24 * 60 * 60 * 1000;
export const MAX_MESSAGE_CHARS = 4096;
export const MAX_TARGETS_PER_SEND = 50;

const rateLimitStore = new Map<string, number[]>();

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): boolean {
  const now = Date.now();
  const timestamps = (rateLimitStore.get(key) || []).filter(
    (t) => now - t < windowMs
  );
  if (timestamps.length >= maxRequests) {
    rateLimitStore.set(key, timestamps);
    return false;
  }
  timestamps.push(now);
  rateLimitStore.set(key, timestamps);
  return true;
}

export function assertSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // Non-browser / same-origin fetch without Origin header
  const host =
    request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (!host) return false;
  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.host === host;
  } catch {
    return false;
  }
}

export function normalizePhone(raw: string): string {
  return raw.replace(/[^\d]/g, "");
}

export function normalizeWhatsAppDigits(raw: string): string {
  const trimmed = raw.trim();
  const hasIntlPrefix = trimmed.startsWith("+") || trimmed.startsWith("00");
  let digits = normalizePhone(trimmed);
  if (trimmed.startsWith("00") && digits.startsWith("00")) {
    digits = digits.slice(2);
  }
  if (!hasIntlPrefix) {
    if (digits.length === 11 && digits.startsWith("0")) {
      return `91${digits.slice(1)}`;
    }
    if (digits.length === 10) {
      return `91${digits}`;
    }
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
  try {
    const parsed = new URL(url.trim());
    if (
      parsed.protocol !== "https:" ||
      parsed.origin !== SUPABASE_ORIGIN ||
      !parsed.pathname.startsWith(ALLOWED_STORAGE_PATH) ||
      parsed.pathname.includes("..")
    ) {
      return undefined;
    }
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export function sanitizeTargets(raw: unknown): WhatsAppTarget[] {
  if (!Array.isArray(raw)) return [];
  const valid: WhatsAppTarget[] = [];
  const seen = new Set<string>();

  for (const item of raw) {
    if (valid.length >= MAX_TARGETS_PER_SEND) break;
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
      id: typeof t.id === "string" && t.id ? t.id.slice(0, 80) : `${type}_${jid}`,
      type,
      name:
        typeof t.name === "string" && t.name.trim()
          ? t.name.trim().slice(0, 120)
          : jid,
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
        name: (recipientName?.trim() || recipientPhone?.trim() || `+${digits}`).slice(
          0,
          120
        ),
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
  const recipientPhone = targets.map((t) => t.name).join(", ").slice(0, 240);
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
  const bufA = Buffer.from(authHeader, "utf8");
  const bufB = Buffer.from(`Bearer ${expectedSecret}`, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function getIstDateString(date: Date): string {
  const utcMs = date.getTime() + date.getTimezoneOffset() * 60000;
  const ist = new Date(utcMs + 5.5 * 3600 * 1000);
  return ist.toISOString().split("T")[0];
}

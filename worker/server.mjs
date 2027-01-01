import crypto from "crypto";
import fs from "fs";
import path from "path";
import express from "express";
import pino from "pino";
import QRCode from "qrcode";
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
} from "@whiskeysockets/baileys";

const PORT = Number(process.env.PORT || 8080);
const WORKER_SECRET = process.env.WA_WORKER_SECRET || "";
const SUPABASE_URL = process.env.SUPABASE_URL || "";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const AUTH_ROOT = path.resolve(process.env.WA_AUTH_DIR || "./wa-auth");

fs.mkdirSync(AUTH_ROOT, { recursive: true });

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "256kb" }));
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  next();
});

const VALID_ACCOUNT_ID_RE = /^wa_[a-zA-Z0-9_-]{8,48}$/;

function resolveSafeAccountDir(accountId) {
  if (typeof accountId !== "string" || !VALID_ACCOUNT_ID_RE.test(accountId)) {
    return null;
  }
  const resolved = path.resolve(AUTH_ROOT, accountId);
  if (!resolved.startsWith(`${AUTH_ROOT}${path.sep}`)) {
    return null;
  }
  return resolved;
}

const logger = pino({ level: "warn" });
const sessions = new Map();
const startingSessions = new Map();

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

let cachedBaileysVersion = null;
let cachedVersionAt = 0;
async function getCachedBaileysVersion() {
  if (cachedBaileysVersion && Date.now() - cachedVersionAt < 6 * 60 * 60 * 1000) {
    return cachedBaileysVersion;
  }
  const { version } = await fetchLatestBaileysVersion();
  cachedBaileysVersion = version;
  cachedVersionAt = Date.now();
  return version;
}
// Warm Baileys version cache immediately on worker boot
getCachedBaileysVersion().catch(() => null);

function requireAuth(req, res, next) {
  if (!WORKER_SECRET) {
    return res.status(503).json({ ok: false, error: "WA_WORKER_SECRET not set" });
  }
  const bufA = Buffer.from(req.headers.authorization || "", "utf8");
  const bufB = Buffer.from(`Bearer ${WORKER_SECRET}`, "utf8");
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return res.status(401).json({ ok: false, error: "Unauthorized" });
  }
  next();
}

function supabaseHeaders() {
  return {
    apikey: SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
    "Content-Type": "application/json",
  };
}

async function syncAuthStatusToSupabase(accountId, state) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return;
  await fetch(`${SUPABASE_URL}/rest/v1/pulsewa_wa_auth?on_conflict=account_id`, {
    method: "POST",
    headers: {
      ...supabaseHeaders(),
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify({
      account_id: accountId,
      pairing_code: state.pairingCode || null,
      qr_data_url: state.qrDataUrl || null,
      worker_status: state.status || "disconnected",
      wa_jid: state.waJid || null,
      wa_name: state.waName || null,
      groups_cache: state.groups || [],
      updated_at: new Date().toISOString(),
    }),
  }).catch(() => null);
}

async function refreshGroups(entry) {
  if (!entry.sock || entry.status !== "connected") return [];
  try {
    const map = await entry.sock.groupFetchAllParticipating();
    const allGroups = Object.values(map);
    const groups = allGroups.map((g) => ({
      jid: g.id,
      name: g.subject || g.id,
      participantsCount: Array.isArray(g.participants) ? g.participants.length : undefined,
    }));
    groups.sort((a, b) => a.name.localeCompare(b.name));
    entry.groups = groups;

    await syncAuthStatusToSupabase(entry.accountId, entry);
    return groups;
  } catch {
    return entry.groups || [];
  }
}

async function startBaileysSession(accountId, phoneNumber, options = {}) {
  const { force = false } = options;
  const existing = sessions.get(accountId);
  if (
    !force &&
    existing &&
    existing.sock &&
    (existing.status === "connected" ||
      existing.status === "pairing" ||
      existing.status === "connecting")
  ) {
    return existing;
  }

  if (!force && startingSessions.has(accountId)) {
    return startingSessions.get(accountId);
  }

  const promise = _startBaileysSessionInner(accountId, phoneNumber, options).finally(() => {
    if (startingSessions.get(accountId) === promise) {
      startingSessions.delete(accountId);
    }
  });
  startingSessions.set(accountId, promise);
  return promise;
}

async function _startBaileysSessionInner(accountId, phoneNumber, options = {}) {
  const { force = false } = options;
  const existing = sessions.get(accountId);
  if (existing?.reconnectTimer) {
    clearTimeout(existing.reconnectTimer);
    existing.reconnectTimer = null;
  }

  const dir = resolveSafeAccountDir(accountId);
  if (!dir) {
    throw new Error("Invalid accountId");
  }
  if (force && existing?.sock) {
    try {
      existing.sock.end(undefined);
    } catch {
      // Ignore close error
    }
    if (options.usePairingCode && !existing.waJid) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
  fs.mkdirSync(dir, { recursive: true });

  const { state, saveCreds } = await useMultiFileAuthState(dir);
  const version = await getCachedBaileysVersion();

  const oldContactsFile = path.join(dir, "contacts.json");
  if (fs.existsSync(oldContactsFile)) {
    fs.rmSync(oldContactsFile, { force: true });
  }
  const contactsFile = path.join(dir, "saved-contacts.json");
  const initialContacts = new Map();
  try {
    if (fs.existsSync(contactsFile)) {
      const saved = JSON.parse(fs.readFileSync(contactsFile, "utf8"));
      if (Array.isArray(saved)) {
        for (const c of saved) {
          if (c?.jid && c?.phone && c?.name && c.name !== c.phone) {
            initialContacts.set(c.jid, c);
          }
        }
      }
    }
  } catch {
    // Ignore corrupted cache
  }

  const isPaired = Boolean(state.creds?.registered || state.creds?.me?.id);
  const initialName =
    state.creds?.me?.name && state.creds.me.name !== "~"
      ? state.creds.me.name
      : undefined;
  const entry = {
    accountId,
    phoneNumber,
    status: isPaired ? "connecting" : "pairing",
    pairingCode: undefined,
    qrDataUrl: undefined,
    waName: initialName,
    waJid: state.creds?.me?.id,
    groups: [],
    contactsMap: initialContacts,
    sock: null,
    reconnectTimer: null,
    reconnectAttempts: existing?.reconnectAttempts || 0,
  };
  sessions.set(accountId, entry);

  let saveContactsTimer = null;
  function persistContactsSoon() {
    if (saveContactsTimer) return;
    saveContactsTimer = setTimeout(() => {
      saveContactsTimer = null;
      try {
        const list = Array.from(entry.contactsMap.values()).slice(0, 1000);
        fs.writeFileSync(contactsFile, JSON.stringify(list), "utf8");
      } catch {
        // Ignore disk write error
      }
    }, 1000);
  }

  // ONLY accept contacts with a saved phonebook name (c.name) — never group members or unsaved numbers
  function addSavedContacts(list) {
    if (!Array.isArray(list)) return;
    let changed = false;
    for (const c of list) {
      const jid = c?.id || c?.jid;
      if (typeof jid !== "string" || !jid.endsWith("@s.whatsapp.net")) continue;
      const phone = jid.split("@")[0];
      if (!/^\d{8,15}$/.test(phone)) continue;
      const savedName = (c.name || "").trim();
      if (!savedName || savedName === `+${phone}` || savedName === phone) continue;
      const prev = entry.contactsMap.get(jid);
      if (!prev || prev.name !== savedName) {
        entry.contactsMap.set(jid, {
          jid,
          phone: `+${phone}`,
          name: savedName,
        });
        changed = true;
      }
    }
    if (changed) persistContactsSoon();
  }
  entry.addContacts = addSavedContacts;

  const sock = makeWASocket({
    version,
    logger,
    auth: state,
    printQRInTerminal: false,
    browser: options.usePairingCode
      ? Browsers.ubuntu("Chrome")
      : Browsers.appropriate("PulseWA"),
    syncFullHistory: false,
    markOnlineOnConnect: false,
  });
  entry.sock = sock;

  sock.ev.on("creds.update", async () => {
    await saveCreds();
    if (
      (sock.authState?.creds?.registered || sock.authState?.creds?.me?.id) &&
      entry.status === "pairing"
    ) {
      entry.status = "connecting";
      entry.pairingCode = undefined;
      entry.qrDataUrl = undefined;
    }
    const updatedName = sock.authState?.creds?.me?.name;
    if (updatedName && updatedName !== "~" && updatedName !== entry.waName) {
      entry.waName = updatedName;
      await syncAuthStatusToSupabase(accountId, entry);
    }
  });
  sock.ev.on("contacts.upsert", addSavedContacts);
  sock.ev.on("contacts.update", addSavedContacts);
  sock.ev.on("messaging-history.set", ({ contacts }) => {
    addSavedContacts(contacts);
  });
  sock.ev.on("groups.upsert", (newGroups) => {
    if (!Array.isArray(newGroups) || newGroups.length === 0) return;
    const byJid = new Map(entry.groups.map((g) => [g.jid, g]));
    for (const g of newGroups) {
      if (!g?.id) continue;
      byJid.set(g.id, {
        jid: g.id,
        name: g.subject || g.id,
        participantsCount: Array.isArray(g.participants)
          ? g.participants.length
          : undefined,
      });
    }
    entry.groups = Array.from(byJid.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    syncAuthStatusToSupabase(accountId, entry).catch(() => null);
  });

  sock.ev.on("groups.update", (updates) => {
    if (!Array.isArray(updates) || updates.length === 0) return;
    let changed = false;
    const byJid = new Map(entry.groups.map((g) => [g.jid, g]));
    for (const u of updates) {
      if (!u?.id) continue;
      const prev = byJid.get(u.id);
      if (prev && u.subject && u.subject !== prev.name) {
        byJid.set(u.id, { ...prev, name: u.subject });
        changed = true;
      } else if (!prev && u.subject) {
        byJid.set(u.id, { jid: u.id, name: u.subject });
        changed = true;
      }
    }
    if (changed) {
      entry.groups = Array.from(byJid.values()).sort((a, b) =>
        a.name.localeCompare(b.name)
      );
      syncAuthStatusToSupabase(accountId, entry).catch(() => null);
    }
  });

  sock.ev.on("group-participants.update", () => {
    refreshGroups(entry).catch(() => null);
  });

  let requestedPairingCode = false;
  let normalizedPairingDigits = "";
  if (!isPaired && phoneNumber && options.usePairingCode) {
    let digits = String(phoneNumber).replace(/[^\d]/g, "");
    if (digits.length === 10) digits = `91${digits}`;
    if (digits.length >= 11) {
      normalizedPairingDigits = digits;
    }
  }

  sock.ev.on("connection.update", async (update) => {
    if (sessions.get(accountId) !== entry) return;
    const { connection, lastDisconnect, qr } = update;
    if (qr) {
      if (normalizedPairingDigits && !requestedPairingCode) {
        requestedPairingCode = true;
        try {
          const code = await sock.requestPairingCode(normalizedPairingDigits);
          entry.pairingCode = code;
          entry.qrDataUrl = undefined;
          entry.status = "pairing";
          syncAuthStatusToSupabase(accountId, entry).catch(() => null);
        } catch (err) {
          console.error("Pairing code error:", err instanceof Error ? err.message : err);
          entry.qrDataUrl = await QRCode.toDataURL(qr, {
            width: 320,
            margin: 4,
            errorCorrectionLevel: "M",
            color: { dark: "#000000", light: "#FFFFFF" },
          }).catch(() => undefined);
          entry.status = "pairing";
        }
      } else if (!normalizedPairingDigits) {
        entry.qrDataUrl = await QRCode.toDataURL(qr, {
          width: 320,
          margin: 4,
          errorCorrectionLevel: "M",
          color: {
            dark: "#000000",
            light: "#FFFFFF",
          },
        }).catch(() => undefined);
        entry.status = "pairing";
        await syncAuthStatusToSupabase(accountId, entry);
      }
    }
    if (connection === "open") {
      const actualJid = sock.user?.id || entry.waJid || "";
      const actualDigits = actualJid.split(":")[0].split("@")[0].replace(/[^\d]/g, "");
      const accountMatch = /^wa_(\d{10,15})_/.exec(accountId);
      const expectedDigits = accountMatch ? accountMatch[1] : "";

      // Enforce strict 1:1 isolation: reject if scanned with a different WhatsApp phone
      if (expectedDigits && actualDigits && actualDigits !== expectedDigits) {
        console.warn(
          `Mismatched phone link for ${accountId}: expected ${expectedDigits}, got ${actualDigits}`
        );
        entry.status = "disconnected";
        entry.pairingCode = undefined;
        entry.qrDataUrl = undefined;
        await sock.logout().catch(() => null);
        fs.rmSync(dir, { recursive: true, force: true });
        sessions.delete(accountId);
        await syncAuthStatusToSupabase(accountId, entry);
        return;
      }

      const wasFirstLink = !isPaired && !entry.sentWelcomeConfirm;
      entry.status = "connected";
      entry.reconnectAttempts = 0;
      entry.pairingCode = undefined;
      entry.qrDataUrl = undefined;
      const rawName = sock.user?.name || sock.authState?.creds?.me?.name;
      if (rawName && rawName !== "~") {
        entry.waName = rawName;
      }
      entry.waJid = actualJid;
      if (wasFirstLink && entry.waJid) {
        entry.sentWelcomeConfirm = true;
        const selfJid = `${entry.waJid.split(":")[0].split("@")[0]}@s.whatsapp.net`;
        sock
          .sendMessage(selfJid, {
            text: "PulseWA connected. Your WhatsApp schedules and automations are now active.",
          })
          .catch(() => null);
      }
      refreshGroups(entry).catch(() => null);
    }
    if (connection === "close") {
      const code = lastDisconnect?.error?.output?.statusCode;
      if (code === DisconnectReason.loggedOut) {
        entry.status = "disconnected";
        if (entry.reconnectTimer) {
          clearTimeout(entry.reconnectTimer);
          entry.reconnectTimer = null;
        }
        fs.rmSync(dir, { recursive: true, force: true });
        sessions.delete(accountId);
        await syncAuthStatusToSupabase(accountId, entry);
      } else if (
        code === DisconnectReason.connectionReplaced ||
        code === DisconnectReason.badSession ||
        code === DisconnectReason.multideviceMismatch
      ) {
        entry.status = "disconnected";
        await syncAuthStatusToSupabase(accountId, entry);
      } else if (
        code === DisconnectReason.restartRequired ||
        sock.authState.creds.registered ||
        sock.authState.creds.me?.id
      ) {
        if (entry.reconnectAttempts >= 8) {
          entry.status = "disconnected";
          await syncAuthStatusToSupabase(accountId, entry);
          return;
        }
        entry.reconnectAttempts += 1;
        entry.status = "connecting";
        entry.pairingCode = undefined;
        entry.qrDataUrl = undefined;
        const delayMs =
          code === DisconnectReason.restartRequired
            ? 250
            : Math.min(30000, 1500 * Math.pow(2, entry.reconnectAttempts - 1));
        if (entry.reconnectTimer) clearTimeout(entry.reconnectTimer);
        entry.reconnectTimer = setTimeout(() => {
          entry.reconnectTimer = null;
          if (sessions.get(accountId) !== entry) return;
          startBaileysSession(accountId, phoneNumber, { force: true }).catch(() => null);
        }, delayMs);
      } else {
        // Keep the last code/QR visible without spamming new codes until user retries
        entry.status = "pairing";
      }
    }
  });

  return entry;
}

function inferMimeType(fileName) {
  const lower = String(fileName || "").toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".doc")) return "application/msword";
  if (lower.endsWith(".docx")) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (lower.endsWith(".xls")) return "application/vnd.ms-excel";
  if (lower.endsWith(".xlsx")) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  if (lower.endsWith(".csv")) return "text/csv";
  if (lower.endsWith(".txt")) return "text/plain";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  return "application/octet-stream";
}

async function resolveTargetJid(sock, rawJid) {
  if (typeof rawJid !== "string") return null;
  const trimmed = rawJid.trim();
  if (/^\d{10,25}(-\d+)?@g\.us$/.test(trimmed)) {
    return trimmed;
  }
  const userMatch = /^(\d{8,15})@s\.whatsapp\.net$/.exec(trimmed);
  if (!userMatch) return null;
  const digits = userMatch[1];
  try {
    const check = await sock.onWhatsApp(digits);
    const match = Array.isArray(check) ? check.find((c) => c?.exists && c?.jid) : null;
    if (match?.jid) return match.jid;
  } catch {
    // Fall back to direct JID below
  }
  return `${digits}@s.whatsapp.net`;
}

async function fetchAttachmentBuffer(url) {
  const resp = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!resp.ok) {
    throw new Error(`Failed to fetch attachment (HTTP ${resp.status})`);
  }
  const contentType = resp.headers.get("content-type") || undefined;
  const buffer = Buffer.from(await resp.arrayBuffer());
  return { buffer, contentType };
}

async function sendToTargets(entry, { targets, messageText, attachmentUrl, attachmentName, attachmentType }) {
  let safeAttachmentUrl;
  if (typeof attachmentUrl === "string" && SUPABASE_URL) {
    try {
      const parsed = new URL(attachmentUrl.trim());
      const expectedOrigin = new URL(SUPABASE_URL).origin;
      if (
        parsed.protocol === "https:" &&
        parsed.origin === expectedOrigin &&
        parsed.pathname.startsWith("/storage/v1/object/public/pulsewa-files/") &&
        !parsed.pathname.includes("..")
      ) {
        safeAttachmentUrl = parsed.toString();
      }
    } catch {
      safeAttachmentUrl = undefined;
    }
  }

  let mediaPayload = null;
  if (safeAttachmentUrl) {
    const { buffer, contentType } = await fetchAttachmentBuffer(safeAttachmentUrl);
    if (attachmentType === "image") {
      mediaPayload = { image: buffer, caption: messageText };
    } else {
      mediaPayload = {
        document: buffer,
        mimetype: contentType || inferMimeType(attachmentName),
        fileName: attachmentName || "attachment",
        caption: messageText,
      };
    }
  }

  const results = [];
  for (const target of targets) {
    try {
      const resolved = await resolveTargetJid(entry.sock, target.jid);
      if (!resolved || typeof resolved !== "string") {
        results.push({
          jid: target.jid,
          ok: false,
          error:
            (resolved && resolved.error) ||
            "Invalid WhatsApp number or group JID.",
        });
        continue;
      }

      const sent = await entry.sock.sendMessage(
        resolved,
        mediaPayload || { text: messageText }
      );
      results.push({ jid: resolved, ok: true, messageId: sent?.key?.id });
    } catch (err) {
      results.push({
        jid: target.jid,
        ok: false,
        error: err instanceof Error ? err.message : "Failed to send",
      });
    }
  }
  return results;
}

function getSortedContacts(entry) {
  if (!entry?.contactsMap) return [];
  const selfDigits = (entry.waJid || "").split(":")[0].split("@")[0];
  return Array.from(entry.contactsMap.values())
    .filter((c) => c.phone.replace(/[^\d]/g, "") !== selfDigits)
    .sort((a, b) => {
      const aNamed = a.name !== a.phone ? 0 : 1;
      const bNamed = b.name !== b.phone ? 0 : 1;
      if (aNamed !== bNamed) return aNamed - bNamed;
      return a.name.localeCompare(b.name);
    })
    .slice(0, 300);
}

app.get("/health", (_req, res) => res.json({ ok: true }));

app.post("/sessions/connect", requireAuth, asyncHandler(async (req, res) => {
  const { accountId, phoneNumber, usePairingCode } = req.body || {};
  if (!resolveSafeAccountDir(accountId)) {
    return res.status(400).json({ ok: false, error: "Invalid accountId" });
  }
  const existing = sessions.get(accountId);
  if (existing && (existing.status === "connected" || existing.status === "connecting")) {
    return res.json({
      ok: true,
      status: existing.status,
      waName: existing.waName,
      waJid: existing.waJid,
      groups: existing.groups,
      contacts: getSortedContacts(existing),
    });
  }
  const entry = await startBaileysSession(accountId, phoneNumber, {
    force: Boolean(usePairingCode),
    usePairingCode: Boolean(usePairingCode),
  });
  const deadline = Date.now() + (usePairingCode ? 5000 : 2500);
  while (
    Date.now() < deadline &&
    entry.status !== "connected" &&
    (usePairingCode ? !entry.pairingCode : !entry.qrDataUrl)
  ) {
    await new Promise((r) => setTimeout(r, 80));
  }
  res.json({
    ok: true,
    status: entry.status,
    pairingCode: entry.pairingCode,
    qrDataUrl: entry.qrDataUrl,
    waName: entry.waName,
    waJid: entry.waJid,
    groups: entry.groups,
    contacts: getSortedContacts(entry),
  });
}));

app.get("/sessions/:accountId/status", requireAuth, asyncHandler(async (req, res) => {
  const { accountId } = req.params;
  const dir = resolveSafeAccountDir(accountId);
  if (!dir) {
    return res.status(400).json({ ok: false, error: "Invalid accountId" });
  }
  let entry = sessions.get(accountId);
  if (!entry) {
    if (fs.existsSync(dir)) {
      entry = await startBaileysSession(accountId);
    }
  }
  if (!entry) {
    return res.json({ ok: true, status: "disconnected", groups: [], contacts: [] });
  }
  if (entry.status === "connecting") {
    const deadline = Date.now() + 2500;
    while (Date.now() < deadline && entry.status === "connecting") {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  const forceRefresh = req.query.refresh === "1";
  if (entry.status === "connected") {
    if (forceRefresh) {
      await refreshGroups(entry);
    } else if (entry.groups.length === 0 || entry.contactsMap.size === 0) {
      refreshGroups(entry).catch(() => null);
    }
  }
  res.json({
    ok: true,
    status: entry.status,
    pairingCode: entry.pairingCode,
    qrDataUrl: entry.qrDataUrl,
    waName: entry.waName,
    waJid: entry.waJid,
    groups: entry.groups,
    contacts: getSortedContacts(entry),
  });
}));

app.post("/sessions/:accountId/send", requireAuth, asyncHandler(async (req, res) => {
  const { accountId } = req.params;
  const dir = resolveSafeAccountDir(accountId);
  if (!dir) {
    return res.status(400).json({ ok: false, error: "Invalid accountId" });
  }
  let entry = sessions.get(accountId);
  if (!entry) {
    if (fs.existsSync(dir)) {
      entry = await startBaileysSession(accountId);
    }
  }
  if (entry && entry.status === "connecting") {
    const deadline = Date.now() + 6000;
    while (Date.now() < deadline && entry.status === "connecting") {
      await new Promise((r) => setTimeout(r, 150));
    }
  }
  if (!entry || !entry.sock || entry.status !== "connected") {
    return res.status(409).json({
      ok: false,
      error: "WhatsApp is still reconnecting. Please try again in a few seconds.",
    });
  }
  const { targets, messageText, attachmentUrl, attachmentName, attachmentType } =
    req.body || {};
  if (!Array.isArray(targets) || targets.length === 0 || !messageText) {
    return res.status(400).json({ ok: false, error: "targets and messageText required" });
  }
  const results = await sendToTargets(entry, {
    targets,
    messageText,
    attachmentUrl,
    attachmentName,
    attachmentType,
  });
  const anyOk = results.some((r) => r.ok);
  const allOk = results.length > 0 && results.every((r) => r.ok);
  const firstError = results.find((r) => !r.ok)?.error;
  res.json({
    ok: anyOk,
    anyOk,
    allOk,
    results,
    ...(firstError && !allOk ? { error: firstError } : {}),
  });
}));

app.post("/sessions/:accountId/disconnect", requireAuth, asyncHandler(async (req, res) => {
  const { accountId } = req.params;
  const dir = resolveSafeAccountDir(accountId);
  if (!dir) {
    return res.status(400).json({ ok: false, error: "Invalid accountId" });
  }
  const entry = sessions.get(accountId);
  if (entry?.reconnectTimer) {
    clearTimeout(entry.reconnectTimer);
    entry.reconnectTimer = null;
  }
  if (entry?.sock) {
    await entry.sock.logout().catch(() => null);
  }
  sessions.delete(accountId);
  fs.rmSync(dir, { recursive: true, force: true });
  await syncAuthStatusToSupabase(accountId, { status: "disconnected", groups: [] });
  res.json({ ok: true });
}));

app.use((err, _req, res, _next) => {
  console.error("Worker route error:", err instanceof Error ? err.message : err);
  if (res.headersSent) return;
  res.status(500).json({
    ok: false,
    error: err instanceof Error ? err.message : "Internal worker error",
  });
});

async function restoreSavedSessionsOnBoot() {
  try {
    const entries = fs.readdirSync(AUTH_ROOT, { withFileTypes: true });
    for (const dirent of entries) {
      if (!dirent.isDirectory()) continue;
      const credsPath = path.join(AUTH_ROOT, dirent.name, "creds.json");
      if (fs.existsSync(credsPath)) {
        startBaileysSession(dirent.name).catch(() => null);
      }
    }
  } catch {
    // Ignore boot scan error
  }
}

const APP_URL = (
  process.env.PULSEWA_APP_URL || "https://pulsewa-kohl.vercel.app"
).replace(/\/+$/, "");

let dispatchRunning = false;
async function triggerScheduledDispatch() {
  if (dispatchRunning || !WORKER_SECRET) return;
  dispatchRunning = true;
  try {
    await fetch(`${APP_URL}/api/cron/dispatch?window=15m`, {
      headers: { Authorization: `Bearer ${WORKER_SECRET}` },
      signal: AbortSignal.timeout(25000),
    });
  } catch {
    // Retry on next 60s tick
  } finally {
    dispatchRunning = false;
  }
}

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled rejection (kept alive):", reason instanceof Error ? reason.message : reason);
});

process.on("uncaughtException", (err) => {
  console.error("Uncaught exception (kept alive):", err instanceof Error ? err.message : err);
});

const server = app.listen(PORT, () => {
  console.log(`PulseWA Linked-Devices worker listening on :${PORT}`);
  restoreSavedSessionsOnBoot();
  // Run scheduled daily automation check every 30 seconds (atomic Postgres claim prevents duplicates)
  setTimeout(() => triggerScheduledDispatch(), 5000);
  setInterval(() => triggerScheduledDispatch(), 30 * 1000);
});

function gracefulShutdown(signal) {
  console.log(`Received ${signal}, shutting down cleanly...`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

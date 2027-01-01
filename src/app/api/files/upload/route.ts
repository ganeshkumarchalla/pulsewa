import { NextResponse } from "next/server";
import { uploadFileToSupabaseStorage } from "@/lib/supabase-wa";
import {
  assertSameOrigin,
  checkRateLimit,
  getAuthenticatedAccountId,
} from "@/lib/wa-helpers";

const MAX_BYTES = 4 * 1024 * 1024; // 4 MB (safely under Vercel's 4.5 MB serverless limit)

const ALLOWED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",
  "text/plain",
]);

const ALLOWED_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".pdf",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".csv",
  ".txt",
]);

export async function POST(request: Request) {
  try {
    if (!assertSameOrigin(request)) {
      return NextResponse.json({ ok: false, error: "Forbidden origin." }, { status: 403 });
    }

    const accountId = await getAuthenticatedAccountId();
    if (!accountId) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    if (!checkRateLimit(`upload:${accountId}`, 15, 60_000)) {
      return NextResponse.json(
        { ok: false, error: "Too many uploads. Please wait a minute." },
        { status: 429 }
      );
    }

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { ok: false, error: "No file provided." },
        { status: 400 }
      );
    }

    if (file.size === 0 || file.size > MAX_BYTES) {
      return NextResponse.json(
        { ok: false, error: "File must be between 1 byte and 4 MB." },
        { status: 400 }
      );
    }

    const dotIdx = file.name.lastIndexOf(".");
    const ext = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : "";
    if (!ALLOWED_EXTENSIONS.has(ext) || (file.type && !ALLOWED_MIME_TYPES.has(file.type))) {
      return NextResponse.json(
        {
          ok: false,
          error: "Unsupported file type. Allowed: PNG, JPG, WEBP, PDF, DOC/DOCX, XLS/XLSX, CSV, TXT.",
        },
        { status: 400 }
      );
    }

    const bytes = await file.arrayBuffer();
    const url = await uploadFileToSupabaseStorage(
      file.name,
      file.type || "application/octet-stream",
      bytes
    );

    if (!url) {
      return NextResponse.json(
        { ok: false, error: "Failed to upload file to storage." },
        { status: 500 }
      );
    }

    const attachmentType = file.type.startsWith("image/")
      ? ("image" as const)
      : ("document" as const);

    return NextResponse.json({
      ok: true,
      fileName: file.name,
      url,
      attachmentType,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Upload failed." },
      { status: 400 }
    );
  }
}

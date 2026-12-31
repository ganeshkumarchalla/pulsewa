import { NextResponse } from "next/server";
import { uploadFileToSupabaseStorage } from "@/lib/supabase-wa";
import { getAuthenticatedAccountId } from "@/lib/wa-helpers";

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

export async function POST(request: Request) {
  try {
    const accountId = await getAuthenticatedAccountId();
    if (!accountId) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { ok: false, error: "No file provided." },
        { status: 400 }
      );
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { ok: false, error: "File exceeds 10 MB limit." },
        { status: 400 }
      );
    }

    const bytes = await file.arrayBuffer();
    const url = await uploadFileToSupabaseStorage(
      file.name,
      file.type,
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

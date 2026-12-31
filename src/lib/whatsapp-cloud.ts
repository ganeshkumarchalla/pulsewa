export interface SendWhatsAppParams {
  phoneNumberId: string;
  accessToken: string;
  recipientPhone: string;
  messageText: string;
  attachmentUrl?: string;
  attachmentName?: string;
  attachmentType?: "image" | "document";
}

export function normalizePhone(phone: string): string {
  return phone.replace(/[^\d]/g, "");
}

export async function verifyWhatsAppCloudCredentials(
  phoneNumberId: string,
  accessToken: string
): Promise<{
  ok: boolean;
  verifiedName?: string;
  displayPhone?: string;
  error?: string;
}> {
  try {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(
        phoneNumberId
      )}?fields=verified_name,display_phone_number`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      }
    );
    if (!res.ok) {
      return {
        ok: false,
        error: `Meta Graph API returned HTTP ${res.status}. Check Phone Number ID & Token.`,
      };
    }
    const data = (await res.json()) as {
      verified_name?: string;
      display_phone_number?: string;
    };
    return {
      ok: true,
      verifiedName: data.verified_name,
      displayPhone: data.display_phone_number,
    };
  } catch {
    return { ok: false, error: "Unable to reach Meta WhatsApp Cloud API." };
  }
}

export async function sendWhatsAppMessage(params: SendWhatsAppParams): Promise<{
  ok: boolean;
  waMessageId?: string;
  error?: string;
}> {
  const to = normalizePhone(params.recipientPhone);
  if (to.length < 8) {
    return { ok: false, error: "Invalid recipient WhatsApp phone number." };
  }

  let body: Record<string, unknown>;

  if (params.attachmentUrl && params.attachmentType === "image") {
    body = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "image",
      image: {
        link: params.attachmentUrl,
        caption: params.messageText.slice(0, 1024),
      },
    };
  } else if (params.attachmentUrl) {
    body = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "document",
      document: {
        link: params.attachmentUrl,
        filename: params.attachmentName || "attachment.pdf",
        caption: params.messageText.slice(0, 1024),
      },
    };
  } else {
    body = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "text",
      text: {
        preview_url: true,
        body: params.messageText,
      },
    };
  }

  try {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(
        params.phoneNumberId
      )}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${params.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      }
    );

    if (!res.ok) {
      return {
        ok: false,
        error: `WhatsApp API error (HTTP ${res.status}).`,
      };
    }

    const data = (await res.json()) as {
      messages?: { id: string }[];
    };
    return {
      ok: true,
      waMessageId: data.messages?.[0]?.id,
    };
  } catch {
    return { ok: false, error: "Network error reaching WhatsApp Cloud API." };
  }
}

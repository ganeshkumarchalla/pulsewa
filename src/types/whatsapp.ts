export type WeekDay = "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat" | "Sun";

export interface WhatsAppGroup {
  jid: string;
  name: string;
  participantsCount?: number;
}

export interface WhatsAppContact {
  jid: string;
  name: string;
  phone: string;
}

export interface WhatsAppTarget {
  id: string;
  type: "group" | "number";
  name: string;
  jid: string;
}

export interface WhatsAppSession {
  accountId: string;
  displayName: string;
  phoneNumber: string;
  phoneNumberId: string;
  wabaId?: string;
  connected: boolean;
  connectedAt: string;
  expiresAt: string;
  workerConfigured?: boolean;
  workerStatus?: "pairing" | "connecting" | "connected" | "disconnected";
  pairingCode?: string;
  qrDataUrl?: string;
  groups?: WhatsAppGroup[];
  contacts?: WhatsAppContact[];
}

export interface WhatsAppAutomation {
  id: string;
  accountId: string;
  title: string;
  recipientPhone: string;
  recipientName: string;
  targets?: WhatsAppTarget[];
  messageText: string;
  attachmentName?: string;
  attachmentUrl?: string;
  attachmentType?: "image" | "document";
  scheduleTime: string; // HH:MM (24h, IST)
  timezone: string;
  activeDays: WeekDay[];
  enabled: boolean;
  lastSentAt?: string;
  createdAt: string;
}

export interface DeliveryLog {
  id: string;
  accountId: string;
  automationId?: string;
  recipientPhone: string;
  recipientName: string;
  messagePreview: string;
  attachmentName?: string;
  status: "Delivered" | "Failed";
  waMessageId?: string;
  sentAt: string;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: "success" | "error" | "info";
}

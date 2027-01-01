"use client";

import * as React from "react";
import { MotionConfig } from "motion/react";
import {
  DeliveryLog,
  ToastMessage,
  WhatsAppAutomation,
  WhatsAppSession,
  WhatsAppTarget,
} from "@/types/whatsapp";
import { ToastContainer } from "@/components/ui/Toast";

interface WaContextValue {
  theme: "dark" | "light";
  toggleTheme: () => void;
  session: WhatsAppSession | null;
  loadingSession: boolean;
  automations: WhatsAppAutomation[];
  logs: DeliveryLog[];
  connectWhatsApp: (input: {
    phoneNumber: string;
    displayName?: string;
    usePairingCode?: boolean;
  }) => Promise<boolean>;
  logoutBrowser: () => Promise<void>;
  disconnectWhatsApp: () => Promise<void>;
  saveAutomation: (item: Partial<WhatsAppAutomation>) => Promise<boolean>;
  deleteAutomation: (id: string) => Promise<void>;
  sendNow: (input: {
    automationId?: string;
    recipientPhone: string;
    recipientName?: string;
    targets?: WhatsAppTarget[];
    messageText: string;
    attachmentName?: string;
    attachmentUrl?: string;
    attachmentType?: "image" | "document";
  }) => Promise<boolean>;
  refreshSession: (forceRefresh?: boolean) => Promise<void>;
  addToast: (toast: Omit<ToastMessage, "id">) => void;
}

const WaContext = React.createContext<WaContextValue | null>(null);

export function WaProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = React.useState<"dark" | "light">("light");
  const [session, setSession] = React.useState<WhatsAppSession | null>(null);
  const [loadingSession, setLoadingSession] = React.useState(true);
  const [automations, setAutomations] = React.useState<WhatsAppAutomation[]>([]);
  const automationsRef = React.useRef<WhatsAppAutomation[]>([]);
  React.useEffect(() => {
    automationsRef.current = automations;
  }, [automations]);
  const [logs, setLogs] = React.useState<DeliveryLog[]>([]);
  const [toasts, setToasts] = React.useState<ToastMessage[]>([]);

  const dismissToast = React.useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = React.useCallback(
    (toast: Omit<ToastMessage, "id">) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { ...toast, id }]);
      setTimeout(() => dismissToast(id), 4000);
    },
    [dismissToast]
  );

  React.useEffect(() => {
    const saved = window.localStorage.getItem("pulsewa_theme");
    const initial = saved === "dark" ? "dark" : "light";
    setTheme(initial);
    document.documentElement.classList.toggle("dark", initial === "dark");

    try {
      const raw = window.sessionStorage.getItem("pulsewa_ui_snapshot");
      if (raw) {
        const snap = JSON.parse(raw) as {
          session?: WhatsAppSession;
          automations?: WhatsAppAutomation[];
          logs?: DeliveryLog[];
        };
        if (snap.session?.connected) {
          setSession(snap.session);
          setAutomations(snap.automations || []);
          setLogs(snap.logs || []);
          setLoadingSession(false);
        }
      }
    } catch {
      // Ignore invalid cache
    }
  }, []);

  const toggleTheme = React.useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      window.localStorage.setItem("pulsewa_theme", next);
      document.documentElement.classList.toggle("dark", next === "dark");
      return next;
    });
  }, []);

  const refreshAll = React.useCallback(async (forceRefresh = false) => {
    try {
      const url = forceRefresh ? "/api/wa/session?refresh=1" : "/api/wa/session";
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        authenticated: boolean;
        session?: WhatsAppSession;
        automations?: WhatsAppAutomation[];
        logs?: DeliveryLog[];
      };
      if (data.authenticated && data.session) {
        setSession(data.session);
        setAutomations(data.automations || []);
        setLogs(data.logs || []);
        try {
          window.sessionStorage.setItem(
            "pulsewa_ui_snapshot",
            JSON.stringify({
              session: data.session,
              automations: data.automations || [],
              logs: data.logs || [],
            })
          );
        } catch {
          // Ignore quota errors
        }
      } else {
        setSession(null);
        window.sessionStorage.removeItem("pulsewa_ui_snapshot");
      }
    } finally {
      setLoadingSession(false);
    }
  }, []);

  React.useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const connectWhatsApp = React.useCallback(
    async (input: {
      phoneNumber: string;
      displayName?: string;
      usePairingCode?: boolean;
    }) => {
      try {
        const res = await fetch("/api/wa/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        });
        const data = (await res.json()) as {
          ok: boolean;
          session?: WhatsAppSession;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.session) {
          addToast({
            title: "Connection failed",
            description: data.error || "Enter a valid WhatsApp mobile number.",
            variant: "error",
          });
          return false;
        }
        window.sessionStorage.removeItem("pulsewa_ui_snapshot");
        setAutomations([]);
        setLogs([]);
        setSession(data.session);
        if (
          !data.session.workerConfigured ||
          data.session.workerStatus === "connected"
        ) {
          refreshAll();
          addToast({
            title: "WhatsApp connected",
            description: `Connected ${data.session.displayName}.`,
            variant: "success",
          });
        }
        return true;
      } catch {
        addToast({
          title: "Connection failed",
          description: "Network error. Please check your connection and try again.",
          variant: "error",
        });
        return false;
      }
    },
    [addToast, refreshAll]
  );

  const logoutBrowser = React.useCallback(async () => {
    try {
      await fetch("/api/wa/disconnect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keepSessionActive: true }),
      });
    } catch {
      // Clear local session state regardless of transient network error
    }
    setSession(null);
    setAutomations([]);
    setLogs([]);
    window.sessionStorage.removeItem("pulsewa_ui_snapshot");
    addToast({
      title: "Logged out",
      description: "Your WhatsApp session and daily schedules remain active.",
      variant: "info",
    });
  }, [addToast]);

  const disconnectWhatsApp = React.useCallback(async () => {
    try {
      await fetch("/api/wa/disconnect", { method: "POST" });
    } catch {
      // Clear local session state regardless of transient network error
    }
    setSession(null);
    setAutomations([]);
    setLogs([]);
    window.sessionStorage.removeItem("pulsewa_ui_snapshot");
    addToast({
      title: "WhatsApp disconnected",
      description: "Device unlinked. Your delivery logs remain saved.",
      variant: "info",
    });
  }, [addToast]);

  const saveAutomation = React.useCallback(
    async (item: Partial<WhatsAppAutomation>) => {
      try {
        const res = await fetch("/api/wa/automations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(item),
        });
        const data = (await res.json()) as {
          ok: boolean;
          automation?: WhatsAppAutomation;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.automation) {
          addToast({
            title: "Could not save schedule",
            description: data.error || "Please check all fields.",
            variant: "error",
          });
          return false;
        }
        setAutomations((prev) => {
          const exists = prev.some((a) => a.id === data.automation!.id);
          const next = exists
            ? prev.map((a) => (a.id === data.automation!.id ? data.automation! : a))
            : [data.automation!, ...prev];
          try {
            const raw = window.sessionStorage.getItem("pulsewa_ui_snapshot");
            if (raw) {
              const snap = JSON.parse(raw);
              window.sessionStorage.setItem(
                "pulsewa_ui_snapshot",
                JSON.stringify({ ...snap, automations: next })
              );
            }
          } catch {
            // Ignore storage error
          }
          return next;
        });
        addToast({
          title: "Daily WhatsApp schedule saved",
          description: `Scheduled for ${data.automation.scheduleTime} IST.`,
          variant: "success",
        });
        return true;
      } catch {
        addToast({
          title: "Could not save schedule",
          description: "Network error. Please try again.",
          variant: "error",
        });
        return false;
      }
    },
    [addToast]
  );

  const deleteAutomation = React.useCallback(
    async (id: string) => {
      const previous = automationsRef.current;
      const syncSnapshot = (list: WhatsAppAutomation[]) => {
        try {
          const raw = window.sessionStorage.getItem("pulsewa_ui_snapshot");
          if (raw) {
            const snap = JSON.parse(raw);
            window.sessionStorage.setItem(
              "pulsewa_ui_snapshot",
              JSON.stringify({ ...snap, automations: list })
            );
          }
        } catch {
          // Ignore storage error
        }
      };

      setAutomations((prev) => {
        const next = prev.filter((a) => a.id !== id);
        syncSnapshot(next);
        return next;
      });

      try {
        const res = await fetch(`/api/wa/automations?id=${encodeURIComponent(id)}`, {
          method: "DELETE",
        });
        if (!res.ok) {
          setAutomations(previous);
          syncSnapshot(previous);
          addToast({
            title: "Could not delete schedule",
            variant: "error",
          });
          return;
        }
        addToast({
          title: "Schedule removed",
          variant: "info",
        });
      } catch {
        setAutomations(previous);
        syncSnapshot(previous);
        addToast({
          title: "Could not delete schedule",
          description: "Network error. Please try again.",
          variant: "error",
        });
      }
    },
    [addToast]
  );

  const sendNow = React.useCallback(
    async (input: {
      automationId?: string;
      recipientPhone: string;
      recipientName?: string;
      targets?: WhatsAppTarget[];
      messageText: string;
      attachmentName?: string;
      attachmentUrl?: string;
      attachmentType?: "image" | "document";
    }) => {
      try {
        const res = await fetch("/api/wa/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        });
        const data = (await res.json()) as {
          ok: boolean;
          log?: DeliveryLog;
          error?: string;
        };
        if (data.log) {
          setLogs((prev) => {
            const next = [data.log!, ...prev];
            try {
              const raw = window.sessionStorage.getItem("pulsewa_ui_snapshot");
              if (raw) {
                const snap = JSON.parse(raw);
                window.sessionStorage.setItem(
                  "pulsewa_ui_snapshot",
                  JSON.stringify({ ...snap, logs: next })
                );
              }
            } catch {
              // Ignore storage error
            }
            return next;
          });
        }
        if (!res.ok || !data.ok) {
          addToast({
            title: "Send failed",
            description: data.error || "WhatsApp API rejected the message.",
            variant: "error",
          });
          return false;
        }
        addToast({
          title: "WhatsApp message sent",
          description: `Delivered to ${input.recipientName || input.recipientPhone}.`,
          variant: "success",
        });
        return true;
      } catch {
        addToast({
          title: "Send failed",
          description: "Network error. Please try again.",
          variant: "error",
        });
        return false;
      }
    },
    [addToast]
  );

  return (
    <MotionConfig reducedMotion="user">
      <WaContext.Provider
        value={{
          theme,
          toggleTheme,
          session,
          loadingSession,
          automations,
          logs,
          connectWhatsApp,
          logoutBrowser,
          disconnectWhatsApp,
          saveAutomation,
          deleteAutomation,
          sendNow,
          refreshSession: refreshAll,
          addToast,
        }}
      >
        {children}
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </WaContext.Provider>
    </MotionConfig>
  );
}

export function useWa() {
  const ctx = React.useContext(WaContext);
  if (!ctx) throw new Error("useWa must be used within WaProvider");
  return ctx;
}

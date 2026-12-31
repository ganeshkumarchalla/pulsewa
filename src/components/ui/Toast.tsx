"use client";

import * as React from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import { ToastMessage } from "@/types/whatsapp";

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed left-4 right-4 sm:left-auto bottom-20 md:bottom-4 sm:right-4 z-50 flex flex-col gap-2 sm:max-w-sm sm:w-full pointer-events-none"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="stagger-in pointer-events-auto flex items-start gap-3 bg-white/95 dark:bg-[#081126]/95 backdrop-blur-xl border border-zinc-200/90 dark:border-white/15 rounded-2xl p-3.5 shadow-xl"
        >
          {toast.variant === "success" && (
            <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
          )}
          {toast.variant === "error" && (
            <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          )}
          {toast.variant === "info" && (
            <Info className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
          )}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-[#09090B] dark:text-[#eef4ff]">
              {toast.title}
            </p>
            {toast.description && (
              <p className="text-xs text-[#52525B] dark:text-[#a8bbe0] mt-0.5">
                {toast.description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            aria-label="Dismiss"
            className="text-zinc-400 hover:text-zinc-700 dark:hover:text-white p-0.5 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
